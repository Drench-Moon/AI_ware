/* OJ 助手 · 剪贴板突破模块（MAIN world 注入）
   必须在 document_start 运行，先于网站脚本：
   1) 保存原生 API 引用（网站后来 hook 也没用，我们手里有原版）
   2) hook 网站的 addEventListener，跟踪它的 copy/paste handler
   3) 捕获阶段监听 copy/paste/keydown/beforeinput
   4) 复制时多路径写入（ClipboardItem 多 MIME / execCommand 中转）
   5) 粘贴被拦时直接注入编辑器（绕过 paste 事件，计数器不可见）
   与 isolated world 的 content.js 通过随机 CustomEvent channel 通信。
   本文件自包含，不能使用任何 chrome.* API。 */
(() => {
  'use strict';
  // 防重复注入（热重载时 background 会先清掉这个标记）
  // 注意：跨 world 的 expando 属性不共享，必须用 DOM attribute
  const DE = document.documentElement;
  if (!DE || DE.hasAttribute('data-ojh-bypass')) return;
  try { DE.setAttribute('data-ojh-bypass', '1'); } catch (_) {}

  /* ===== 随机通信 channel：防止网站监听固定事件名伪造响应 =====
      isolated world 与 MAIN world 之间只有 DOM attribute 是共享的，
      所以 channel 名通过 attribute 传递（expando 会被 world 隔离） */
  const CH = '__ojh_' + Math.random().toString(36).slice(2) + '_' + Date.now().toString(36);
  const NONCE = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  try { DE.setAttribute('data-ojh-ch', CH); DE.setAttribute('data-ojh-nc', NONCE); } catch (_) {}

  /* ===== 0. 保存原生引用（document_start 时网站还没碰过它们） ===== */
  const _clipboard = navigator.clipboard;
  const _origWrite = _clipboard && _clipboard.write ? _clipboard.write.bind(_clipboard) : null;
  const _origWriteText = _clipboard && _clipboard.writeText ? _clipboard.writeText.bind(_clipboard) : null;
  const _origAddEvent = EventTarget.prototype.addEventListener;
  const _execCommand = document.execCommand ? document.execCommand.bind(document) : null;
  // React 之后会用自己的 value tracker 覆盖 setter——趁现在扣下原生 setter
  const NATIVE_SETTERS = {};
  try { NATIVE_SETTERS['TEXTAREA'] = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; } catch (_) {}
  try { NATIVE_SETTERS['INPUT'] = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; } catch (_) {}

  /* ===== 1. 状态仓库 ===== */
  const TOKENS = {};          // 网站自定义 MIME 令牌: { 'application/x-xxx': '值' }
  let TOKEN_TS = 0;           // 令牌捕获时间
  const TOKEN_MAX_AGE = 10 * 60 * 1000;
  let SITE_WATERMARK = '';    // 网站 copy 时追加的零宽水印
  let LAST_WRITE = null;      // 我们写入剪贴板的代码 {text, time}
  let LAST_REAL_COPY = 0;     // 网站/用户真实 copy 的时间（判断剪贴板是否被覆盖）
  let OURS = false;           // 标记"这次 copy 事件是我们触发的"
  let LAST_INPUT_AT = 0;      // 最近一次 input 事件时间
  const SITE_COPY_HANDLERS = [];   // 网站注册的 copy handler（hook addEventListener 拿到的真引用）

  /* ===== 1b. 反切屏防护 =====
     拦截网站注册的 visibilitychange / blur / focus / pagehide / pageshow / beforeunload / focusout 监听，
     代理 document.hidden / visibilityState getter 让网站永远读到 visible。
     注意：不覆盖 window.onblur / window.onfocus 的直接赋值（addEventListener 已经能拦住绝大多数情况，
     但网站也可能用 window.onblur = fn 的属性方式 —— 这个稍后单独 hook）。 */
  const VIS_BLOCK_EVENTS = new Set([
    'visibilitychange', 'blur', 'focus', 'focusout', 'focusin',
    'pagehide', 'pageshow', 'beforeunload', 'unload'
  ]);
  const SITE_VIS_HANDLERS = [];   // 被我们吞掉的切屏相关 handler（可用于调试/白名单）
  let VIS_GUARD_ENABLED = true;   // 总开关，将来可通过通信 action 切换
  let VIS_GUARD_CAUGHT = 0;       // 被拦截次数（status 里返回）
  let _origDocHiddenDesc = null;  // 保存原始 getter/setter，cleanup 时恢复
  let _origDocVisDesc = null;

  function validTokens() {
    return (TOKEN_TS && Date.now() - TOKEN_TS <= TOKEN_MAX_AGE) ? TOKENS : {};
  }

  /* ===== 2. Hook clipboard.write：捕获网站写入时的自定义令牌 ===== */
  if (_origWrite && _clipboard) {
    try {
      _clipboard.write = async function (items) {
        try {
          for (const item of items) {
            for (const type of item.types) {
              if (/^text\/(plain|html|rtf|uri-list)$/i.test(type)) continue;
              if (/^application\/(json|xml|xhtml\+xml|pdf|zip|octet-stream|javascript|msword|vnd\.)/i.test(type)) continue;
              try {
                const blob = await item.getType(type);
                if (blob) { TOKENS[type] = await blob.text(); TOKEN_TS = Date.now(); }
              } catch (_) {}
            }
          }
        } catch (_) {}
        return _origWrite(items);
      };
    } catch (_) {}
  }

  /* ===== 3. Hook addEventListener：跟踪网站的 copy handler + 拦截切屏相关监听 ===== */
  try {
    EventTarget.prototype.addEventListener = function (type, handler, options) {
      try {
        if (type === 'copy' && typeof handler === 'function') {
          SITE_COPY_HANDLERS.push({ target: this, handler, options });
        }
        // 切屏相关事件：记录但不转发 → 网站 handler 永远收不到 visibilitychange/blur 等事件
        if (VIS_GUARD_ENABLED && VIS_BLOCK_EVENTS.has(type) && typeof handler === 'function') {
          SITE_VIS_HANDLERS.push({ target: this, type, handler, options });
          VIS_GUARD_CAUGHT++;
          // 关键：这里不调用 _origAddEvent → handler 不会被注册，也就永远收不到事件
          return undefined;
        }
      } catch (_) {}
      return _origAddEvent.call(this, type, handler, options);
    };
    // removeEventListener 也需要 hook：网站可能注册后又移除，如果我们不处理会导致 remove 匹配不上
    // 但我们的拦截逻辑是"不注册"，所以网站的 remove 调用找不到目标也不会报错
  } catch (_) {}

  /* ===== 3b. 代理 document.hidden / document.visibilityState getter =====
     网站可能不注册事件而是定时轮询读这两个属性（比事件监听更狠）。
     我们在 document_start 时劫持 getter，让任何读取都返回 visible。 */
  try {
    const docProto = Document.prototype;
    _origDocHiddenDesc = Object.getOwnPropertyDescriptor(docProto, 'hidden');
    _origDocVisDesc = Object.getOwnPropertyDescriptor(docProto, 'visibilityState');
    if (_origDocHiddenDesc && _origDocHiddenDesc.get) {
      Object.defineProperty(docProto, 'hidden', {
        configurable: true,
        enumerable: _origDocHiddenDesc.enumerable,
        get: function () { return false; },
        set: _origDocHiddenDesc.set
      });
    }
    if (_origDocVisDesc && _origDocVisDesc.get) {
      Object.defineProperty(docProto, 'visibilityState', {
        configurable: true,
        enumerable: _origDocVisDesc.enumerable,
        get: function () { return 'visible'; },
        set: _origDocVisDesc.set
      });
    }
  } catch (_) {}

  /* ===== 3c. 代理 window.onblur / window.onfocus 属性 =====
     网站可能用 window.onblur = fn 的属性方式绕过 addEventListener hook。
     这里代理 setter：允许赋值但不真正挂到 onblur 上，存到一个私有属性里就行。
     （onblur 这类属性本质是用 addEventListener('blur', fn, {once:false}) 实现的，
      我们的 addEventListener hook 已经过滤了 blur 事件，所以属性赋值的 handler 也不会收到调用。） */
  try {
    const _origOnBlurDesc = Object.getOwnPropertyDescriptor(window, 'onblur');
    if (_origOnBlurDesc && _origOnBlurDesc.set) {
      Object.defineProperty(window, 'onblur', {
        configurable: true, enumerable: _origOnBlurDesc.enumerable,
        get: _origOnBlurDesc.get,
        set: function () { /* 吞掉，不触发原始 setter */ }
      });
    }
    const _origOnVisDesc = Object.getOwnPropertyDescriptor(window, 'onvisibilitychange');
    if (_origOnVisDesc && _origOnVisDesc.set) {
      Object.defineProperty(window, 'onvisibilitychange', {
        configurable: true, enumerable: _origOnVisDesc.enumerable,
        get: _origOnVisDesc.get,
        set: function () { /* 吞掉 */ }
      });
    }
  } catch (_) {}

  /* ===== 4. 自身监听器注册表：热重载时由 background 的清理函数全部移除 ===== */
  const _listeners = [];
  function reg(target, type, fn, capture) {
    _origAddEvent.call(target, type, fn, capture);
    _listeners.push({ target: target, type: type, fn: fn, capture: capture });
  }
  // 暴露给 background 的热重载清理（MAIN world func 调用）。
  try {
    window.__ojhBypassCleanup = function () {
      try {
        for (const l of _listeners) {
          try { l.target.removeEventListener(l.type, l.fn, l.capture); } catch (_) {}
        }
        _listeners.length = 0;
        try {
          DE.removeAttribute('data-ojh-bypass');
          DE.removeAttribute('data-ojh-ch');
          DE.removeAttribute('data-ojh-nc');
        } catch (_) {}
        // 恢复我们代理过的 getter（clipboard/addEventListener hook 残留无害，不恢复）
        try {
          if (_origDocHiddenDesc) Object.defineProperty(Document.prototype, 'hidden', _origDocHiddenDesc);
          if (_origDocVisDesc) Object.defineProperty(Document.prototype, 'visibilityState', _origDocVisDesc);
        } catch (_) {}
      } catch (_) {}
    };
  } catch (_) {}

  /* ===== 5. 捕获阶段 copy 监听：抓令牌 / 水印 / 真实复制时间 =====
     注意：必须用 reg()（内部走 _origAddEvent），否则会被上面的 hook 记录进
     SITE_COPY_HANDLERS，syncSiteCache 调用时会误调自己、污染 LAST_REAL_COPY */
  try {
    reg(document, 'copy', function (e) {
      if (OURS) { OURS = false; return; }   // 我们触发的复制不算"真实复制"
      LAST_REAL_COPY = Date.now();
      if (!e.clipboardData) return;
      try {
        for (let i = 0; i < e.clipboardData.types.length; i++) {
          const t = e.clipboardData.types[i];
          if (/^text\//i.test(t)) continue;
          const v = e.clipboardData.getData(t);
          if (v !== '' && v !== null && v !== undefined) { TOKENS[t] = v; TOKEN_TS = Date.now(); }
        }
        const text = e.clipboardData.getData('text/plain');
        if (text) {
          const wm = text.match(/([\u200B\u200C\u200D\uFEFF\u2060\u2061\u2062\u2063\u2064]+)$/);
          if (wm) SITE_WATERMARK = wm[1];
        }
      } catch (_) {}
    }, true);
  } catch (_) {}

  /* ===== 6. input 事件时间戳（判断粘贴是否真的发生了插入） ===== */
  try { reg(document, 'input', function () { LAST_INPUT_AT = Date.now(); }, true); } catch (_) {}

  /* ===== 7. 编辑器目标识别 ===== */
  function editableFrom(t) {
    if (!t || t.nodeType !== 1) return null;
    if (t.closest && t.closest('.CodeMirror')) return { kind: 'cm5', el: t.closest('.CodeMirror') };
    if (t.closest && t.closest('.ace_editor')) return { kind: 'ace', el: t.closest('.ace_editor') };
    if (t.closest && t.closest('.monaco-editor')) return { kind: 'monaco', el: t.closest('.monaco-editor') };
    if (t.closest && t.closest('.cm-editor')) return { kind: 'cm6', el: t.closest('.cm-editor') };
    const tag = (t.tagName || '').toLowerCase();
    if (tag === 'textarea' || tag === 'input') return { kind: 'field', el: t };
    if (t.isContentEditable) return { kind: 'ce', el: t };
    return null;
  }
  function activeEditable() {
    const ae = document.activeElement;
    if (!ae || ae === document.body || ae === document.documentElement) return null;
    return editableFrom(ae);
  }

  /* ===== 8. 内容快照（检测网站是否放行粘贴） ===== */
  function snapshotOf(t) {
    try {
      switch (t.kind) {
        case 'field': return t.el.value || '';
        case 'ce': case 'cm6': return t.el.textContent || '';
        case 'cm5': return t.el.CodeMirror ? (t.el.CodeMirror.getValue() || '') : (t.el.textContent || '');
        case 'ace': return (t.el.env && t.el.env.editor) ? (t.el.env.editor.getValue() || '') : (t.el.textContent || '');
        case 'monaco': {
          const eds = (window.monaco && window.monaco.editor && window.monaco.editor.getEditors) ? window.monaco.editor.getEditors() : [];
          for (const ed of eds) { try { if (ed.getDomNode() === t.el || t.el.contains(ed.getDomNode())) return ed.getValue() || ''; } catch (_) {} }
          return t.el.textContent || '';
        }
      }
    } catch (_) {}
    return '';
  }

  /* ===== 9. 注入核心：绕过 paste 事件，直接写入编辑器 =====
      targetEl 可选：兜底场景（paste/keydown 代理）焦点可能已移动，显式传目标更稳 */
  function injectText(text, targetEl) {
    const t = targetEl ? editableFrom(targetEl) : activeEditable();
    if (!t) return { ok: false, why: 'no-target' };
    try {
      switch (t.kind) {
        case 'cm5': {
          const cm = t.el.CodeMirror;
          if (cm) {
            if (cm.somethingSelected && cm.somethingSelected()) cm.replaceSelection(text);
            else cm.replaceRange(text, cm.getCursor());
            cm.focus(); break;
          }
          t.el.focus();
          if (_execCommand) _execCommand('insertText', false, text);
          break;
        }
        case 'ace': {
          const ed = t.el.env && t.el.env.editor;
          if (ed) { ed.session.insert(ed.getCursorPosition(), text); ed.focus(); break; }
          t.el.focus();
          if (_execCommand) _execCommand('insertText', false, text);
          break;
        }
        case 'monaco': {
          const eds = (window.monaco && window.monaco.editor && window.monaco.editor.getEditors) ? window.monaco.editor.getEditors() : [];
          let ed = null;
          for (const e of eds) { try { if (e.getDomNode() === t.el || t.el.contains(e.getDomNode())) { ed = e; break; } } catch (_) {} }
          if (ed) {
            const sel = ed.getSelection();
            ed.executeEdits('ojh', [{ range: sel, text: text, forceMoveMarkers: true }]);
            ed.focus();
            break;
          }
          // 没有实例：Monaco 焦点在隐藏 textarea.input 上，用原生 setter + input 事件注入
          const fe = document.activeElement;
          if (fe && (fe.tagName === 'TEXTAREA' || fe.tagName === 'INPUT') && NATIVE_SETTERS[fe.tagName]) {
            NATIVE_SETTERS[fe.tagName].call(fe, text);
            fe.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
            break;
          }
          break;
        }
        case 'cm6': {
          t.el.focus();
          try {
            if (_execCommand && _execCommand('insertText', false, text)) break;
          } catch (_) {}
          // 兜底：Selection API
          const sel = window.getSelection();
          if (sel && sel.rangeCount) {
            const r = sel.getRangeAt(0);
            r.deleteContents();
            const node = document.createTextNode(text);
            r.insertNode(node);
            r.setStartAfter(node); r.collapse(true);
            sel.removeAllRanges(); sel.addRange(r);
          }
          t.el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
          break;
        }
        case 'ce': {
          t.el.focus();
          let ok = false;
          try { if (_execCommand) ok = _execCommand('insertText', false, text); } catch (_) {}
          if (!ok) {
            const sel = window.getSelection();
            if (sel && sel.rangeCount) {
              const r = sel.getRangeAt(0);
              r.deleteContents();
              const node = document.createTextNode(text);
              r.insertNode(node);
              r.setStartAfter(node); r.collapse(true);
              sel.removeAllRanges(); sel.addRange(r);
            }
          }
          t.el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
          break;
        }
        case 'field': {
          // React/Vue 受控组件：原生 setter 绕过框架的 value tracker + input 事件同步状态
          const setter = NATIVE_SETTERS[t.el.tagName];
          if (setter) setter.call(t.el, t.el.value + text);
          else t.el.value = t.el.value + text;
          t.el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
          t.el.dispatchEvent(new Event('change', { bubbles: true }));
          break;
        }
      }
      LAST_INPUT_AT = Date.now();
      return { ok: true, kind: t.kind };
    } catch (err) {
      return { ok: false, why: String(err && err.message || err) };
    }
  }

  /* ===== 9b. 分块注入：对抗「输入速度行为分析」
      网站可能监测 input 事件频率 / 单次插入字符量，整块 1ms 插入会被判异常。
      分块后每块 200~400 字符、间隔 40~90ms 随机，input 事件分散到多个宏任务，
      MutationObserver 的突变批次也随之变小，接近正常编辑节奏 */
  function chunkOf(text) {
    const lines = String(text || '').split('\n');
    const chunks = [];
    let cur = '';
    for (const ln of lines) {
      if (cur && cur.length + ln.length + 1 > 350) { chunks.push(cur); cur = ln; }
      else cur = cur ? cur + '\n' + ln : ln;
      if (cur.length > 600) { chunks.push(cur); cur = ''; }   // 超长单行硬切
    }
    if (cur) chunks.push(cur);
    return chunks;
  }
  function injectChunked(text, targetEl, baseDelay) {
    return new Promise(res => {
      const chunks = chunkOf(text);
      if (!chunks.length) { res({ ok: false, why: 'empty' }); return; }
      let i = 0;
      const step = () => {
        if (i >= chunks.length) { res({ ok: true, chunks: chunks.length }); return; }
        const r = injectText(chunks[i], targetEl);
        i++;
        if (!r.ok) { res(r); return; }
        const delay = (baseDelay || 60) + Math.floor(Math.random() * 40);
        setTimeout(step, delay);
      };
      step();
    });
  }

  /* ===== 9c. 回滚守卫注入：先快速注入，被网站回滚/拒绝时自动分块重试 ===== */
  async function injectGuarded(text, targetEl) {
    const t0 = targetEl ? editableFrom(targetEl) : activeEditable();
    if (!t0) return { ok: false, why: 'no-target' };
    const fast = injectText(text, targetEl);
    if (!fast.ok) return fast;
    await new Promise(r => setTimeout(r, 300));
    let cur = targetEl ? editableFrom(targetEl) : activeEditable();
    if (cur && snapshotOf(cur).indexOf(text) !== -1) {
      return { ok: true, mode: 'fast', kind: t0.kind };
    }
    // 快照里找不到我们的内容：网站回滚了（行为分析/突变监控触发）→ 分块模拟打字重试
    const slow = await injectChunked(text, targetEl, 60);
    if (!slow.ok) return slow;
    await new Promise(r => setTimeout(r, 400));
    cur = targetEl ? editableFrom(targetEl) : activeEditable();
    if (cur && snapshotOf(cur).indexOf(text) !== -1) {
      return { ok: true, mode: 'chunked', chunks: slow.chunks };
    }
    return { ok: false, why: 'rollback-detected' };
  }

  /* ===== 10. 复制核心：4 路径 ===== */
  async function doCopy(text) {
    OURS = false;   // 复位：防止上一次 execCommand 异常导致标记残留
    const clean = String(text || '').replace(/[\u200B\u200C\u200D\uFEFF\u2060\u2061\u2062\u2063\u2064]+$/g, '');
    if (!clean) return { ok: false, why: 'empty' };
    LAST_WRITE = { text: clean, time: Date.now() };
    const tokens = validTokens();
    const tokenTypes = Object.keys(tokens);
    // 内容哈希类令牌：旧哈希是对旧内容算的，重放必失败——
    // 必须让网站自己的 copy handler 基于真实选区（我们的代码）重算，即路径 B 优先
    const hasHashToken = tokenTypes.some(t => /hash|digest|checksum|fingerprint|signature/i.test(t));

    /* 路径 B 实现：execCommand('copy') 中转 —— 触发网站自己的 copy handler，
       它会在真实 copy 事件里自己附加令牌/水印/内容哈希，并把选区文本存进内存缓存 */
    const tryPathB = () => {
      if (!_execCommand) return null;
      try {
        const ta = document.createElement('textarea');
        ta.value = clean;
        ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;width:1px;height:1px;z-index:-1;pointer-events:none';
        ta.setAttribute('readonly', '');
        document.body.appendChild(ta);
        ta.focus(); ta.select();
        try { ta.setSelectionRange(0, clean.length); } catch (_) {}
        OURS = true;   // 标记：copy 监听里跳过 LAST_REAL_COPY 更新
        const ok = _execCommand('copy');
        OURS = false;  // 立即复位：execCommand 抛异常/未触发事件时不留残留标记
        document.body.removeChild(ta);
        if (ok) { syncSiteCache(clean); return { ok: true, path: 'B', tokenAttached: false }; }
      } catch (_) { OURS = false; }
      return null;
    };

    // 哈希类令牌存在时：B 优先（让网站对真实选区重算哈希），失败再退回 A 写旧令牌兜底
    if (hasHashToken) {
      const b = tryPathB();
      if (b) return b;
    }

    /* 路径 A：ClipboardItem 多 MIME（代码 + 捕获到的令牌）
       不追加水印：内存比对型网站做"剪贴板文本 vs 站内缓存"精确比对，
       水印会造成不匹配；水印检测型网站由路径 B 的网站 handler 自行附加 */
    if (_clipboard && _clipboard.write) {
      try {
        const parts = { 'text/plain': new Blob([clean], { type: 'text/plain' }) };
        for (const type of tokenTypes) parts[type] = new Blob([tokens[type]], { type: type });
        await _clipboard.write([new ClipboardItem(parts)]);
        syncSiteCache(clean);
        return { ok: true, path: 'A', tokenAttached: tokenTypes.length > 0 };
      } catch (_) {}
    }

    // 非哈希类令牌：A 之后走 B（execCommand 触发网站 handler 附加令牌）
    if (!hasHashToken) {
      const b = tryPathB();
      if (b) return b;
    }

    /* 路径 C：writeText 纯文本 */
    if (_origWriteText) {
      try { await _origWriteText(clean); syncSiteCache(clean); return { ok: true, path: 'C', tokenAttached: false }; } catch (_) {}
    }

    /* 路径 D：execCommand 纯兜底 */
    if (_execCommand) {
      try {
        const ta = document.createElement('textarea');
        ta.value = clean;
        ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
        document.body.appendChild(ta);
        ta.focus(); ta.select();
        OURS = true;
        const ok = _execCommand('copy');
        OURS = false;  // 立即复位
        document.body.removeChild(ta);
        if (ok) { syncSiteCache(clean); return { ok: true, path: 'D', tokenAttached: false }; }
      } catch (_) { OURS = false; }
    }
    return { ok: false, why: 'all-paths-failed' };
  }

  /* ===== 11. 同步网站内存缓存：选中我们的代码 → 调用网站 copy handler，
      让它的 __lastCopy / 内部状态变成我们的代码（内存比对型防护直接放行） ===== */
  function syncSiteCache(text) {
    if (!SITE_COPY_HANDLERS.length) return false;
    let ran = false;
    try {
      // 让真实选区指向我们的代码（网站 handler 里 getSelection().toString() 会拿到它）
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;width:1px;height:1px;z-index:-1;pointer-events:none';
      document.body.appendChild(ta);
      ta.focus(); ta.select();
      try { ta.setSelectionRange(0, text.length); } catch (_) {}

      const fake = {
        type: 'copy',
        bubbles: true, cancelable: true, composed: true,
        defaultPrevented: false,
        preventDefault() { this.defaultPrevented = true; },
        stopPropagation() {}, stopImmediatePropagation() {},
        clipboardData: {
          _d: { 'text/plain': text },
          setData(t, v) { this._d[t] = v; },
          getData(t) { return t === 'text/plain' ? text : (this._d[t] || ''); },
          types: ['text/plain'],
          items: { length: 0, add() {}, remove() {}, clear() {} }
        }
      };
      for (const entry of SITE_COPY_HANDLERS) {
        try {
          if (entry.target !== document && entry.target !== window) continue;
          entry.handler.call(entry.target, fake);
          ran = true;
        } catch (_) {}
      }
      document.body.removeChild(ta);
    } catch (_) {}
    return ran;
  }

  /* ===== 12. 捕获阶段 paste 监听：网站拒绝插入时兜底注入 ===== */
  try {
    reg(document, 'paste', function (e) {
      let text = '';
      try { if (e.clipboardData) text = e.clipboardData.getData('text/plain'); } catch (_) {}
      if (!text) return;
      const t = editableFrom(e.target);
      if (!t) return;
      const at = Date.now();
      const snap = snapshotOf(t);
      const targetEl = e.target;   // 显式传目标：400ms 内焦点可能移动
      setTimeout(function () {
        try {
          const cur = editableFrom(targetEl);
          if (!cur) return;
          if (snapshotOf(cur) !== snap) return;   // 内容变了：网站放行了
          if (LAST_INPUT_AT > at) return;         // 期间有过输入：放行
          injectGuarded(text, targetEl);             // 被拦截：回滚守卫注入（行为分析防护自动分块重试）
        } catch (_) {}
      }, 400);
    }, true);
  } catch (_) {}

  /* ===== 13. 捕获阶段 keydown：Ctrl+V 代理（网站 keydown 拦掉 Ctrl+V 时兜底） ===== */
  try {
    reg(document, 'keydown', function (e) {
      if (!e.ctrlKey || e.altKey || e.shiftKey || e.metaKey) return;
      const k = (e.key || '').toLowerCase();
      if (k !== 'v') return;
      // 只有剪贴板里是我们写入的代码时才介入，绝不干扰用户正常粘贴
      if (!LAST_WRITE || Date.now() - LAST_WRITE.time > 5 * 60 * 1000) return;
      if (LAST_REAL_COPY > LAST_WRITE.time) return;   // 用户后来又复制了别的东西
      const t = editableFrom(e.target);
      if (!t) return;
      const at = Date.now();
      const snap = snapshotOf(t);
      const text = LAST_WRITE.text;
      const targetEl = e.target;
      setTimeout(function () {
        try {
          const cur = editableFrom(targetEl);
          if (!cur) return;
          if (snapshotOf(cur) !== snap) return;   // 网站放行了（或 paste 事件正常插入）
          if (LAST_INPUT_AT > at) return;
          // 注入前核对剪贴板实际内容：用户可能从其它窗口复制了新内容
          // （其它窗口的复制不会触发本页 copy 事件，LAST_REAL_COPY 感知不到）
          const doInject = function () {
            try {
              // 二次检查：readText 异步期间 paste 兜底可能已注入，避免双份
              const cur2 = editableFrom(targetEl);
              if (!cur2) return;
              if (snapshotOf(cur2) !== snap) return;
              if (LAST_INPUT_AT > at) return;
              injectGuarded(text, targetEl);
            } catch (_) {}
          };
          try {
            if (_clipboard && _clipboard.readText) {
              _clipboard.readText().then(function (clip) {
                if (clip !== text) return;   // 剪贴板已变，不注入旧代码
                doInject();
              }).catch(doInject);
              return;
            }
          } catch (_) {}
          doInject();                          // 被 keydown 拦截：直接注入
        } catch (_) {}
      }, 350);
    }, true);
  } catch (_) {}

  /* ===== 14. 通信：响应 content.js 的请求 ===== */
  try {
    reg(document, CH, async function (ev) {
      const d = ev.detail || {};
      if (!d || !d.id) return;
      if (d.nonce !== NONCE) return;   // nonce 校验：防伪造请求
      let out;
      try {
        switch (d.action) {
          case 'copy': out = await doCopy(d.payload || ''); break;
          case 'inject': out = injectText(d.payload || ''); break;
          case 'inject_guarded': out = await injectGuarded(d.payload || '', null); break;
          case 'sync': out = { ok: syncSiteCache(d.payload || '') }; break;
          case 'status':
            out = {
              ok: true,
              tokenCount: Object.keys(validTokens()).length,
              hasWatermark: !!SITE_WATERMARK,
              siteCopyHandlers: SITE_COPY_HANDLERS.length,
              lastWriteAge: LAST_WRITE ? Math.round((Date.now() - LAST_WRITE.time) / 1000) : -1,
              hasNativeSetters: !!(NATIVE_SETTERS['TEXTAREA'] && NATIVE_SETTERS['INPUT']),
              // 反切屏防护状态
              visGuard: {
                enabled: VIS_GUARD_ENABLED,
                interceptedEvents: SITE_VIS_HANDLERS.length,   // 被拦截的 handler 数量
                totalBlockedCalls: VIS_GUARD_CAUGHT,          // 累计拦截次数（含重复注册）
                hiddenProxy: !!_origDocHiddenDesc,             // getter 代理是否生效
                visStateProxy: !!_origDocVisDesc
              }
            };
            break;
          default: out = { ok: false, why: 'unknown-action' };
        }
      } catch (err) { out = { ok: false, why: String(err && err.message || err) }; }
      try {
        document.dispatchEvent(new CustomEvent(CH + '_r', { detail: Object.assign({ id: d.id, nonce: NONCE }, out) }));
      } catch (_) {}
    });
  } catch (_) {}
})();
