/* OJ 助手 · 扩展 content script */
(function(){if(window.__ojhGuard)return;window.__ojhGuard=true;
  if (window.__ojhInjected) { console.log('[OJ] 已注入，跳过'); return; }
  window.__ojhInjected = true;

  // ================================================================
  // 剪贴板突破通信层：与 MAIN world 的 bypass.js 通过 CustomEvent 通信
  // bypass.js 负责真正的 hook（isolated world 的 hook 对页面脚本无效）
  // channel 名走 DOM attribute（跨 world 唯一共享通道），延迟读取
  // ================================================================
  const bypassCh=()=>{try{return(document.documentElement&&document.documentElement.getAttribute('data-ojh-ch'))||null}catch(_){return null}};
  const bypassNonce=()=>{try{return(document.documentElement&&document.documentElement.getAttribute('data-ojh-nc'))||''}catch(_){return ''}};
  function sendBypass(action, payload, timeoutMs){
    return new Promise(res=>{
      const CH=bypassCh();
      if(!CH){res({ok:false,why:'no-bypass'});return}
      const id='ojh_'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
      const nc=bypassNonce();
      let done=false;
      const finish=v=>{if(done)return;done=true;clearTimeout(timer);document.removeEventListener(CH+'_r',onR);res(v)};
      const onR=ev=>{if(!ev.detail||ev.detail.id!==id||ev.detail.nonce!==nc)return;finish(ev.detail)};
      document.addEventListener(CH+'_r',onR);
      const timer=setTimeout(()=>finish({ok:false,why:'timeout'}),timeoutMs||3000);
      try{document.dispatchEvent(new CustomEvent(CH,{detail:{id,nonce:nc,action,payload}}))}catch(e){finish({ok:false,why:String(e)})}
    });
  }

  // iframe 子 frame：只注册键盘监听，快捷键时 postMessage 给顶层 frame
  // 这样刷题网站 iframe 全屏模式下快捷键依然有效
  // run_at: document_start 保证在网站脚本之前绑定，避免 stopImmediatePropagation 拦截
  const IS_TOP = window === window.top;
  const combo=(e,hk)=>{
    if(!hk||!hk.key||hk.key==='none')return false;
    let k=(e.key||'').toLowerCase();
    // 输入法/特殊键盘布局下 e.key 可能不是字母，退回物理键位 e.code
    if(k.length!==1&&e.code&&/^Key[A-Z]$/.test(e.code))k=e.code.slice(3).toLowerCase();
    if(k!==hk.key)return false;
    return e.altKey===!!hk.alt&&e.ctrlKey===!!hk.ctrl&&e.shiftKey===!!hk.shift;
  };
  function topFire(action){try{window.top.postMessage({type:'__ojh_hotkey',action},'*')}catch(_){}}
  if(!IS_TOP){
    // 键位先用默认值同步绑定，保证沙箱 iframe 里 chrome.storage 不可用时快捷键依然生效
    let hk={alt:true,key:'g'}, thk={alt:true,key:'s'}, chk={alt:true,key:'c'}, rhk={alt:true,shift:true,key:'r'};
    const dispatch=(e)=>{
      if(e.__ojhHandled)return;   // document / window 两处都绑了，同一事件只转发一次
      e.__ojhHandled=true;
      if(e.repeat)return;
      if(combo(e,hk)){e.preventDefault();e.stopPropagation();topFire('generate')}
      else if(combo(e,chk)){e.preventDefault();e.stopPropagation();topFire('copysilent')}
      else if(combo(e,thk)){e.preventDefault();e.stopPropagation();topFire('toggle')}
      else if(rhk.key!=='none'&&combo(e,rhk)){e.preventDefault();e.stopPropagation();topFire('reset')}
      else if(e.altKey&&!e.ctrlKey&&!e.shiftKey&&(e.key||'').toLowerCase()==='v'){
        // Alt+V：子 frame 本地注入（焦点就在本 frame 的编辑器里），先向顶层要最近复制的代码
        e.preventDefault();e.stopPropagation();
        topFire('getlast');
      }
    };
    // 收到顶层下发的最近复制文本 → 注入本 frame 的焦点编辑器
    window.addEventListener('message',ev=>{
      if(ev.data&&ev.data.type==='__ojh_last'&&typeof ev.data.text==='string'&&ev.data.text){
        sendBypass('inject',ev.data.text,3000).then(r=>{
          try{window.top.postMessage({type:'__ojh_inject_done',ok:!!(r&&r.ok)},'*')}catch(_){}
        });
      }
    });
    // 绑定到 document 和 window（捕获阶段，且早于编辑器脚本注册）
    document.addEventListener('keydown',dispatch,true);
    window.addEventListener('keydown',dispatch,true);
    // 编辑器可能把焦点放进它自己的全屏元素或 shadow 容器
    const rebindSubFs=()=>{
      const fe=document.fullscreenElement;
      if(fe&&fe!==window.__ojhSubFs){fe.addEventListener('keydown',dispatch,true);window.__ojhSubFs=fe}
    };
    document.addEventListener('fullscreenchange',rebindSubFs);
    setTimeout(rebindSubFs,300); setTimeout(rebindSubFs,1200);
    // 异步读取用户自定义键位，读不到就保持默认
    try{
      chrome.storage.local.get(['hotkey','toggleHotkey','copyHotkey','resetHotkey'],cfg=>{
        hk=cfg.hotkey||hk; thk=cfg.toggleHotkey||thk; chk=cfg.copyHotkey||chk; rhk=cfg.resetHotkey||rhk;
      });
    }catch(_){}
    // 热重载探活：应答 background 的 ping，证明本帧脚本仍然可用
    try{
      chrome.runtime.onMessage.addListener((m,s,sendResponse)=>{
        if(m&&m.type==='__ojh_ping'){try{sendResponse({ok:true})}catch(_){};return true}
      });
    }catch(_){}
    return; // 子 frame 到此结束，不创建 UI、不调模型
  }

  // 所有网站都注入；悬浮球默认显示，用 显示/隐藏 快捷键切换（默认 Alt+S），生成快捷键 Alt+G 与之互不影响
  const OJ_HOSTS = /(^|\.)(acm\.tju\.edu\.cn|leetcode\.(cn|com)|luogu\.(com\.cn|com)|codeforces\.(com|ml)|lanqiao\.cn|pintia\.cn|pta\.cn|nowcoder\.com|acwing\.com|atcoder\.jp|vjudge\.net)$/i;
  const isOJ = OJ_HOSTS.test(location.hostname);

  const HISTORY_KEY = 'oj_helper_history_v1';
  const MAX_HISTORY = 50;

  const style = document.createElement('style');
  style.textContent = `
    #ojh-fab{position:fixed;left:16px;bottom:76px;z-index:2147483647;width:52px;height:52px;border-radius:50%;background:linear-gradient(135deg,var(--ojh-c1,#2563eb),var(--ojh-c2,#1d4ed8));color:var(--ojh-fg,#fff);font-size:20px;font-weight:700;display:flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 0 0 1.5px var(--ojh-ring,rgba(255,255,255,.4)),0 4px 16px rgba(0,0,0,.35);user-select:none;font-family:system-ui;touch-action:none}
    #ojh-fab:hover{transform:scale(1.06)}
    #ojh-drawer{position:fixed;top:0;left:0;width:min(380px,70vw);height:min(380px,70vh);z-index:2147483647;background:#fff;color:#0f172a;box-shadow:4px 0 24px rgba(0,0,0,.2);transform:translateX(-102%);transition:transform .25s;display:flex;flex-direction:column;font-family:system-ui,'Microsoft YaHei',sans-serif;font-size:14px;min-width:280px;min-height:280px}
    #ojh-drawer.ojh-open{transform:translate3d(var(--ojh-x,0),var(--ojh-y,0),0) !important;transition:none}
    #ojh-drawer.ojh-open.from-left{transform:translate3d(0,0,0)}
    #ojh-resize{position:absolute;right:0;bottom:0;width:24px;height:24px;cursor:nwse-resize;background:linear-gradient(135deg,transparent 50%,var(--ojh-c1,#2563eb) 50%,var(--ojh-c1,#2563eb) 60%,transparent 60%,transparent 70%,var(--ojh-c1,#2563eb) 70%,var(--ojh-c1,#2563eb) 80%,transparent 80%);z-index:2}
    #ojh-hd{cursor:move;user-select:none}
    #ojh-drawer.ojh-minimized .ojh-body{display:none}
    #ojh-drawer.ojh-minimized{height:auto;transform:translate3d(var(--ojh-x,0),var(--ojh-miny,calc(100vh - 42px)),0) !important}
    #ojh-drawer *{box-sizing:border-box}
    .ojh-hd{background:linear-gradient(135deg,var(--ojh-c2,#1e40af),var(--ojh-c1,#2563eb));color:var(--ojh-fg,#fff);padding:12px 16px;display:flex;align-items:center;justify-content:space-between}
    .ojh-hd h3{margin:0;font-size:15px}
    .ojh-body{flex:1;overflow-y:auto;padding:14px}
    .ojh-close{background:rgba(255,255,255,.15);border:none;color:var(--ojh-fg,#fff);width:28px;height:28px;border-radius:6px;cursor:pointer;font-size:16px}
    .ojh-field{margin-bottom:10px}
    .ojh-field label{display:block;font-size:12px;color:#64748b;margin-bottom:3px}
    .ojh-field input,.ojh-field select,.ojh-field textarea{width:100%;padding:7px 9px;border:1px solid #e2e8f0;border-radius:6px;font:inherit;background:#fff}
    .ojh-field textarea{min-height:200px;resize:vertical;font-family:ui-monospace,Consolas,monospace;font-size:12px;line-height:1.5}
    .ojh-row{display:grid;grid-template-columns:1fr 1fr;gap:8px}
    .ojh-actions{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
    .ojh-btn{padding:7px 12px;border-radius:6px;border:1px solid #e2e8f0;background:#fff;cursor:pointer;font-size:12px;font-weight:500}
    .ojh-btn.primary{background:var(--ojh-c1,#2563eb);color:#fff;border-color:var(--ojh-c1,#2563eb)}
    .ojh-btn.primary:hover{background:var(--ojh-c2,#1d4ed8)}
    .ojh-btn.danger{color:#dc2626;border-color:#fecaca}
    .ojh-hint{background:#eff6ff;border-left:3px solid var(--ojh-c1,#2563eb);color:var(--ojh-c2,#1e40af);padding:8px 10px;border-radius:4px;font-size:12px;margin:10px 0}
    .ojh-result{margin-top:12px;border:1px dashed #e2e8f0;border-radius:6px;padding:10px;background:#fafbfc;font-size:12px;max-height:40vh;overflow-y:auto}
    .ojh-tabs{display:flex;border-bottom:1px solid #e2e8f0;margin-bottom:10px}
    .ojh-tab{padding:7px 14px;cursor:pointer;font-size:13px;color:#64748b;border-bottom:2px solid transparent}
    .ojh-tab.active{color:var(--ojh-c1,#2563eb);border-bottom-color:var(--ojh-c1,#2563eb);font-weight:600}
    .ojh-pane{display:none}.ojh-pane.active{display:block}
    .ojh-hist{border-bottom:1px solid #e2e8f0;padding:8px 4px;cursor:pointer}
    .ojh-hist:hover{background:#f8fafc}
    .ojh-hist-t{font-size:13px;font-weight:600}
    .ojh-hist-m{font-size:11px;color:#64748b;margin-top:2px}
    .ojh-pill{position:fixed;top:8px;left:8px;z-index:2147483646;background:#22c55e;color:#fff;font-size:11px;padding:3px 10px;border-radius:10px;font-family:ui-monospace,monospace;box-shadow:0 1px 3px rgba(0,0,0,.2);pointer-events:none}
    #ojh-toast{position:fixed;top:20px;left:50%;transform:translateX(-50%) translateY(-10px);background:#0f172a;color:#fff;padding:9px 18px;border-radius:6px;font-size:13px;opacity:0;transition:.25s;z-index:2147483647;pointer-events:none}
    #ojh-toast.show{opacity:1;transform:translateX(-50%) translateY(0)}
    #ojh-update-banner{display:flex;align-items:center;justify-content:space-between;gap:8px;background:linear-gradient(90deg,#f59e0b,#f97316);color:#fff;padding:8px 14px;font-size:12px;font-weight:600;cursor:pointer;flex-shrink:0}
    #ojh-update-banner:hover{filter:brightness(1.07)}
    #ojh-update-banner .ojh-up-btn{background:#fff;color:#b45309;border-radius:6px;padding:3px 12px;font-weight:700;white-space:nowrap;cursor:pointer;flex-shrink:0}
    #ojh-update-banner .ojh-up-btn:hover{background:#fff7ed}
    #ojh-fab .ojh-dot{position:absolute;top:-2px;right:-2px;width:14px;height:14px;background:#ef4444;border:2px solid #fff;border-radius:50%;pointer-events:none}
    #ojh-menu{position:fixed;z-index:2147483647;background:#fff;border:1px solid #e2e8f0;border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.18);padding:6px;min-width:190px;font-family:system-ui;font-size:13px;color:#0f172a}
    .ojh-mi{padding:7px 10px;border-radius:6px;cursor:pointer;white-space:nowrap}
    .ojh-mi:hover{background:#eff6ff}
    .ojh-msep{font-size:11px;color:#94a3b8;padding:6px 10px 2px}
    .ojh-mrow{display:flex;gap:8px;padding:6px 10px 4px}
    .ojh-swatch{width:22px;height:22px;border-radius:50%;cursor:pointer;border:2px solid transparent;flex-shrink:0}
    .ojh-swatch.on{border-color:#0f172a}
    #ojh-hkdialog{position:fixed;z-index:2147483647;background:#fff;border:1px solid #e2e8f0;border-radius:10px;box-shadow:0 12px 32px rgba(0,0,0,.22);width:310px;font-family:system-ui;font-size:13px;color:#0f172a;overflow:hidden}
    .ojh-hkhd{background:linear-gradient(135deg,var(--ojh-c2,#1e40af),var(--ojh-c1,#2563eb));color:var(--ojh-fg,#fff);padding:10px 14px;display:flex;justify-content:space-between;align-items:center;font-weight:600}
    .ojh-hkclose{cursor:pointer;opacity:.85;font-weight:400;padding:2px 6px;border-radius:4px}
    .ojh-hkclose:hover{opacity:1;background:rgba(255,255,255,.18)}
    .ojh-hkrow{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:11px 14px;border-bottom:1px solid #f1f5f9}
    .ojh-hkl{font-weight:600;word-break:break-all}
    .ojh-hkl.ojh-capturing{color:var(--ojh-c1,#2563eb);font-weight:500}
    .ojh-hkl.ojh-hkerr{color:#dc2626;font-weight:500}
    .ojh-hkd{font-size:11px;color:#94a3b8;margin-top:2px}
    .ojh-hkbtn{padding:5px 14px;border-radius:6px;border:1px solid var(--ojh-c1,#2563eb);background:#fff;color:var(--ojh-c1,#2563eb);cursor:pointer;font-size:12px;flex-shrink:0}
    .ojh-hkbtn:hover{background:var(--ojh-c1,#2563eb);color:#fff}
    .ojh-hktip{font-size:11px;color:#94a3b8;padding:8px 14px 10px}
    .ojh-msub{position:relative;display:flex;justify-content:space-between;align-items:center;gap:10px}
    .ojh-arrow{color:#94a3b8;font-weight:700;margin-left:auto}
    .ojh-submenu{position:absolute;left:calc(100% - 4px);top:-7px;background:#fff;border:1px solid #e2e8f0;border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.18);padding:6px;min-width:250px;display:none;z-index:2}
    .ojh-msub:hover .ojh-submenu{display:block}
    .ojh-prefbody{padding:10px 14px}
    .ojh-prefdesc{font-size:11px;color:#64748b;margin-bottom:8px}
    .ojh-prefbody textarea{width:100%;height:110px;resize:vertical;border:1px solid #e2e8f0;border-radius:6px;padding:8px;font:12px/1.5 system-ui;box-sizing:border-box}
    .ojh-prefbody textarea:focus{outline:none;border-color:var(--ojh-c1,#2563eb)}
    .ojh-prefbtns{display:flex;gap:8px;align-items:center;margin-top:8px}
    #ojh-colordialog{position:fixed;z-index:2147483647;background:#fff;border:1px solid #e2e8f0;border-radius:10px;box-shadow:0 12px 32px rgba(0,0,0,.22);width:280px;font-family:system-ui;font-size:13px;color:#0f172a;overflow:hidden;left:50%;top:50%;transform:translate(-50%,-50%);max-height:80vh;overflow-y:auto}
    #ojh-colordialog .ojh-colorgrid{display:grid;grid-template-columns:repeat(6,1fr);gap:6px;padding:14px}
    /* 隔离宿主页面样式：部分考试/后台系统有全局 input/select/textarea 深色规则，会把文字变成白色看不见 */
    #ojh-drawer input,#ojh-drawer select,#ojh-drawer textarea{
      color:#0f172a !important;background:#fff !important;background-color:#fff !important;
      -webkit-text-fill-color:#0f172a !important;opacity:1 !important;
      border:1px solid #e2e8f0 !important;border-radius:6px !important;
      font-family:inherit !important;font-size:13px !important;line-height:1.5 !important;
      text-shadow:none !important;box-shadow:none !important;
    }
    #ojh-drawer input::placeholder,#ojh-drawer textarea::placeholder{
      color:#94a3b8 !important;-webkit-text-fill-color:#94a3b8 !important;opacity:1 !important;
    }
    #ojh-drawer select option{color:#0f172a !important;background:#fff !important}
    #ojh-drawer input:focus,#ojh-drawer select:focus,#ojh-drawer textarea:focus{
      outline:none !important;border-color:var(--ojh-c1,#2563eb) !important;box-shadow:none !important;
    }
    #ojh-drawer,#ojh-drawer *{-webkit-text-fill-color:currentColor}
  `;
  (document.head||document.documentElement).appendChild(style);

  const fab = document.createElement('div');
  fab.id = 'ojh-fab'; fab.textContent = 'OJ'; fab.title = 'OJ 助手 (Alt+G)';
  fab.style.display = 'none';   // 默认隐藏，等设置读取后再由 applySettings 决定是否显示
  document.documentElement.appendChild(fab);

  const drawer = document.createElement('div');
  drawer.id = 'ojh-drawer';
  drawer.innerHTML = `
    <div class="ojh-hd"><h3>OJ 助手 · 注入版</h3><button class="ojh-close" id="ojh-close">✕</button></div>
    <div class="ojh-body">
      <div class="ojh-tabs">
        <div class="ojh-tab active" data-pane="gen">抓题生成</div>
        <div class="ojh-tab" data-pane="hist">历史记录</div>
      </div>
      <div class="ojh-pane active" id="ojh-pane-gen">
        <div class="ojh-field"><label>题目名称</label><input id="ojh-title" placeholder="可选"></div>
        <div class="ojh-row">
          <div class="ojh-field"><label>语言</label><select id="ojh-lang"><option>C++17</option><option>C++20</option><option>Python3</option><option>Java</option><option>Go</option><option>Rust</option></select></div>
          <div class="ojh-field"><label>模式</label><select id="ojh-mode"><option value="study">先思路后代码</option><option value="code">只要代码</option><option value="hint">只给提示</option></select></div>
        </div>
        <div class="ojh-field"><label>题目描述（自动抓取，可编辑）</label><textarea id="ojh-problem"></textarea></div>
        <div class="ojh-actions">
          <button class="ojh-btn primary" id="ojh-auto">🚀 直接生成（不切屏）</button>
          <button class="ojh-btn" id="ojh-gen">只复制 Prompt</button>
          <button class="ojh-btn" id="ojh-refetch">重新抓取</button>
        </div>
        <div class="ojh-hint" id="ojh-hint" style="display:none"><b>已复制！</b><br>如果走本地 API，答案会直接在下方面板生成；如果切到其他 AI 对话框，粘 Prompt 拿回答后粘回下方点"确认保存"。</div>
        <div class="ojh-field" style="margin-top:12px"><label>AI 返回的回答</label><textarea id="ojh-answer" style="min-height:140px"></textarea></div>
        <div class="ojh-actions">
          <button class="ojh-btn primary" id="ojh-save">确认保存并渲染</button>
          <button class="ojh-btn" id="ojh-skip">跳过</button>
        </div>
        <div class="ojh-result" id="ojh-result">还没有结果。</div>
      </div>
      <div class="ojh-pane" id="ojh-pane-hist">
        <input id="ojh-hq" placeholder="搜索" style="width:100%;padding:6px 8px;border:1px solid #e2e8f0;border-radius:6px;margin-bottom:8px">
        <div id="ojh-histlist"></div>
        <button class="ojh-btn danger" id="ojh-ch" style="margin-top:8px">清空历史</button>
      </div>
    </div>
    <div id="ojh-resize" title="拖动调整大小"></div>
  `;
  document.documentElement.appendChild(drawer);

  const toast = document.createElement('div'); toast.id = 'ojh-toast';
  document.documentElement.appendChild(toast);

  // 页面进入全屏（F11 或 requestFullscreen）时，把扩展 UI 移入全屏容器，否则会被浏览器隐藏
  const ojhHome = [];
  function mountOjhUI() {
    const fe = document.fullscreenElement;
    if (fe) {
      Array.from(document.documentElement.children).forEach(el => {
        if (el.id && el.id.indexOf('ojh-') === 0 && el.parentElement !== fe) { ojhHome.push(el); fe.appendChild(el); }
      });
    } else {
      ojhHome.forEach(el => document.documentElement.appendChild(el));
      ojhHome.length = 0;
    }
  }
  document.addEventListener('fullscreenchange', mountOjhUI);
  // 后创建的 UI（右键菜单、设置弹窗）直接挂到全屏容器里
  function attachOjh(el) {
    const fe = document.fullscreenElement;
    if (fe) { ojhHome.push(el); fe.appendChild(el); }
    else { document.documentElement.appendChild(el); }
  }
  // 注入时页面已经处于全屏（先开全屏再点「在当前网页启用」），立即挂载一次
  mountOjhUI();
  // 部分系统用 iframe/容器全屏或监听 media query，兜底再挂载一次
  setTimeout(mountOjhUI, 800);

  // ===== 新版本检查：有更新时 OJ 按钮加红点 + 面板顶部显示横幅（注入时 + 每次打开面板时都会查）=====
  function checkUpdate(){
    if(!chrome.runtime||!chrome.runtime.sendMessage) return;
    try{
      chrome.runtime.sendMessage({type:'OJ_UPDATE_INFO'}, r=>{
        const le=chrome.runtime.lastError; if(le||!r||!r.ok||!r.info||!r.info.hasUpdate) return;
        const info=r.info;
        if(!fab.querySelector('.ojh-dot')){const dot=document.createElement('span');dot.className='ojh-dot';fab.appendChild(dot)}
        fab.title='发现新版本 v'+info.latest+'，点击查看';
        if(drawer.querySelector('#ojh-update-banner')) return;
        const b=document.createElement('div');
        b.id='ojh-update-banner';
        b.innerHTML='<span>🎉 新版本 v'+esc(info.latest)+' 已发布（当前 v'+esc(info.local)+'）</span><span class="ojh-up-btn">点此更新</span>';
        b.onclick=()=>window.open(info.url||'https://github.com/Drench-Moon/OJ_helper/releases/tag/v1.11.26','_blank');
        drawer.insertBefore(b,drawer.firstChild);
      });
    }catch(_){}
  }
  // 仅在支持的 OJ 站点自动检查更新，避免在任意网页上反复请求 GitHub
  if(isOJ)checkUpdate();

  function showToast(m){toast.textContent=m;toast.classList.add('show');clearTimeout(toast._t);toast._t=setTimeout(()=>toast.classList.remove('show'),2200)}
  let __ojhLastCopied='';   // 最近一次复制的代码（Alt+V 强制粘贴用）
  async function copyText(t){
    // 优先走 MAIN world 的 bypass.js（能附加网站令牌、同步内存缓存）
    const r=await sendBypass('copy',t,4000);
    if(r&&r.ok){
      __ojhLastCopied=t;
      showToast('已复制'+(r.tokenAttached?' ✓ 令牌已附加':''));
      return true;
    }
    // bypass 不可用（如 about:blank）时本地兜底
    const ok=await fallbackCopy(t);
    if(ok){__ojhLastCopied=t;showToast('已复制');return true}
    showToast('复制失败，请手动复制');return false;
  }
  function fallbackCopy(t){
    return new Promise(r=>{
      const a=document.createElement('textarea');
      a.value=t;
      a.style.cssText='position:fixed;left:-9999px;top:0;opacity:0';
      a.setAttribute('readonly','');
      document.body.appendChild(a);
      try{
        a.focus(); a.select(); a.setSelectionRange(0,t.length);
        r(document.execCommand('copy'));
      }catch(e){r(false)}
      document.body.removeChild(a);
    });
  }
  // Alt+V：强制粘贴——回滚守卫注入（先快速注入，被网站回滚时自动分块模拟打字重试）
  async function forcePaste(){
    if(!__ojhLastCopied){showToast('还没有可粘贴的代码，请先 Alt+C 生成');return}
    showToast('正在注入代码…');
    const r=await sendBypass('inject_guarded',__ojhLastCopied,30000);
    if(r&&r.ok){showToast(r.mode==='chunked'?'已注入（分块模式，绕过行为分析）':'已注入编辑器（绕过粘贴检测）');return}
    showToast(r&&r.why==='rollback-detected'?'注入被网站回滚，请手动粘贴':'注入失败：请先点一下代码编辑器再按 Alt+V');
  }
  function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}
  // 给单语句控制体补大括号（跳过字符串/字符/注释/预处理行）
  function forceBraces(src){
    const n=src.length,edits=[];
    const lineStartOf=i=>src.lastIndexOf('\n',i-1)+1;
    const indentOf=i=>{const m=src.slice(lineStartOf(i),i).match(/^[ \t]*/);return m?m[0]:''};
    function skipWs(p){while(p<n&&/\s/.test(src[p]))p++;return p}
    function skipNoise(p){for(;;){
      if(src[p]==='/'&&src[p+1]==='/'){while(p<n&&src[p]!=='\n')p++;continue}
      if(src[p]==='/'&&src[p+1]==='*'){const e=src.indexOf('*/',p+2);p=e<0?n:e+2;continue}
      break}
      return p}
    function skipWsN(p){for(;;){const q=skipWs(p),r=skipNoise(q);if(r===q)return q;p=r}}
    function skipStr(p){const q=src[p];p++;
      while(p<n){if(src[p]==='\\'){p+=2;continue}if(src[p]===q)return p;if(src[p]==='\n')return p;p++}
      return n-1}
    function matchParen(p){let d=0;
      for(;p<n;p++){const c=src[p];
        if(c==='"'||c==="'"){p=skipStr(p);continue}
        if(c==='/'&&(src[p+1]==='/'||src[p+1]==='*')){p=skipNoise(p)-1;continue}
        if(c==='(')d++;else if(c===')'){d--;if(d===0)return p}}
      return -1}
    function matchBrace(p){let d=0;
      for(;p<n;p++){const c=src[p];
        if(c==='"'||c==="'"){p=skipStr(p);continue}
        if(c==='/'&&(src[p+1]==='/'||src[p+1]==='*')){p=skipNoise(p)-1;continue}
        if(c==='{')d++;else if(c==='}'){d--;if(d===0)return p}}
      return n-1}
    // 一条完整语句的结束位置（不含）
    function stmtEnd(p){
      p=skipWsN(p);if(p>=n)return -1;
      if(src[p]==='{')return matchBrace(p)+1;
      if(src[p]===';')return p+1;
      const kw=/^(if|for|while|switch|do|else)\b/.exec(src.slice(p,p+8));
      if(kw){const k=kw[1];
        if(k==='if'||k==='for'||k==='while'||k==='switch'){
          let q=skipWsN(p+k.length);
          while(q<n&&src[q]!=='('){if(src[q]===';')return q+1;q++}
          if(q>=n)return -1;
          const e=matchParen(q);if(e<0)return -1;
          const b=skipWsN(e+1);if(b>=n)return -1;
          if(src[b]==='{')return matchBrace(b)+1;
          if(src[b]===';')return b+1;
          const end=stmtEnd(b);if(end<0)return -1;
          if(k==='if'){const t=skipWsN(end);
            if(src.startsWith('else',t)){
              const tb=skipWsN(t+4);
              if(src.startsWith('if',tb)){const e2=stmtEnd(tb);return e2<0?-1:e2}
              if(tb<n&&src[tb]==='{')return matchBrace(tb)+1;
              const e3=stmtEnd(tb);return e3<0?-1:e3}}
          return end}
        if(k==='do'){
          const b=skipWsN(p+2);
          const end=src[b]==='{'?matchBrace(b)+1:stmtEnd(b);
          if(end<0)return -1;
          const t=skipWsN(end);
          if(src.startsWith('while',t)){
            let q=t+5;while(q<n&&src[q]!=='(')q++;
            const e=matchParen(q);if(e<0)return -1;
            const s=skipWsN(e+1);return (s<n&&src[s]===';')?s+1:e+1}
          return end}
        if(k==='else'){
          const tb=skipWsN(p+4);
          if(src.startsWith('if',tb))return stmtEnd(tb);
          if(tb<n&&src[tb]==='{')return matchBrace(tb)+1;
          return stmtEnd(tb)}}
      let d=0;
      for(let q=p;q<n;q++){const ch=src[q];
        if(ch==='"'||ch==="'"){q=skipStr(q);continue}
        if(ch==='/'&&(src[q+1]==='/'||src[q+1]==='*')){q=skipNoise(q)-1;continue}
        if(ch==='('||ch==='[')d++;
        else if(ch===')'||ch===']')d--;
        else if(ch===';'&&d<=0)return q+1;
        else if(ch==='}')return q}
      return -1}
    function wrap(hdrEnd,be,headerIndent){
      const bs=skipWsN(hdrEnd);
      if(bs>=n)return;
      if(src[bs]==='{'||src[bs]===';')return;
      if(be<0||be<=bs)return;
      if(!src.slice(hdrEnd,bs).includes('\n')){
        edits.push({start:hdrEnd,end:bs,text:' { '});
        edits.push({start:be,end:be,text:' }'});
      }else{
        edits.push({start:hdrEnd,end:hdrEnd,text:' {'});
        edits.push({start:be,end:be,text:'\n'+headerIndent+'}'});
      }
    }
    for(let i=0;i<n;i++){
      const c=src[i];
      if(c==='"'||c==="'"){i=skipStr(i);continue}
      if(c==='/'&&(src[i+1]==='/'||src[i+1]==='*')){i=skipNoise(i)-1;continue}
      if(c==='#'&&/^[ \t]*$/.test(src.slice(lineStartOf(i),i))){
        for(;;){while(i<n&&src[i]!=='\n')i++;
          if(i<n&&src[i]==='\n'&&src[i-1]==='\\'){i++;continue}
          break}
        continue}
      if(!/[a-z]/.test(c))continue;
      if(i>0&&/[\w$]/.test(src[i-1]))continue;
      const kw=/^(if|for|while|else|do)\b/.exec(src.slice(i,i+6));
      if(!kw)continue;
      const k=kw[1],ind=indentOf(i);
      if(k==='else'){
        const tb=skipWsN(i+4);
        if(src.startsWith('if',tb))continue;
        if(tb<n&&src[tb]==='{')continue;
        wrap(i+4,stmtEnd(tb),ind);continue}
      if(k==='do'){
        const b=skipWsN(i+2);
        if(src[b]==='{')continue;
        wrap(i+2,stmtEnd(b),ind);continue}
      let q=i+k.length;
      while(q<n&&src[q]!=='('){if(src[q]===';'){q=-1;break}q++}
      if(q<0||q>=n)continue;
      const e=matchParen(q);if(e<0)continue;
      const bs=skipWsN(e+1);
      if(bs>=n||src[bs]==='{'||src[bs]===';')continue;
      wrap(e+1,stmtEnd(bs),ind);
    }
    if(!edits.length)return src;
    edits.sort((a,b)=>b.start-a.start||b.end-a.end);
    let out=src;
    for(const ed of edits)out=out.slice(0,ed.start)+ed.text+out.slice(ed.end);
    return out;
  }
  async function loadH(){try{return JSON.parse((await chrome.storage.local.get(HISTORY_KEY))[HISTORY_KEY]||'[]')}catch(_){return[]}}
  function noCommentPref(){
    const t=(settings&&settings.codePrefs)||'';
    return !!(settings&&settings.noComments)||/不要.{0,4}注释|不加注释|无需注释|无注释|去掉注释|删除注释|注释.{0,4}(不要|删)|no\s*comments?/i.test(t);
  }
  // 兜底：模型不听话时，直接从生成结果里删掉注释
  function stripComments(code,lang){
    const s=String(code||'');
    const py=/python|py3/i.test(lang||'');
    let out='';
    if(py){
      out=s.split('\n').map(line=>{
        let q=null,esc=false;
        for(let i=0;i<line.length;i++){
          const c=line[i];
          if(esc){esc=false;continue}
          if(c==='\\'){esc=true;continue}
          if(q){if(c===q)q=null;continue}
          if(c==='"'||c==="'"){q=c;continue}
          if(c==='#')return line.slice(0,i);
        }
        return line;
      }).join('\n');
    }else{
      let i=0,q=null,esc=false,block=false;
      while(i<s.length){
        const c=s[i],n=s[i+1];
        if(block){if(c==='*'&&n==='/'){block=false;i+=2;continue}i++;continue}
        if(esc){out+=c;esc=false;i++;continue}
        if(q){out+=c;if(c==='\\')esc=true;else if(c===q)q=null;i++;continue}
        if(c==='"'||c==="'"||c==='`'){q=c;out+=c;i++;continue}
        if(c==='/'&&n==='/'){while(i<s.length&&s[i]!=='\n')i++;continue}
        if(c==='/'&&n==='*'){block=true;i+=2;continue}
        out+=c;i++;
      }
    }
    const lines=out.split('\n').map(l=>l.replace(/[ \t]+$/,''));
    const kept=[];
    for(let i=0;i<lines.length;i++){
      if(lines[i].trim()===''&&(i===0||kept[kept.length-1].trim()===''))continue;
      kept.push(lines[i]);
    }
    return kept.join('\n').trim();
  }
  function postProcess(raw, p){
    let fixedAnswer = raw;
    if(!(p.language||'').startsWith('C++')){
      if(noCommentPref()) fixedAnswer = stripComments(fixedAnswer, p.language);
      return fixedAnswer;
    }
        // 用户代码偏好里要求 '\n'（且未提 endl）时，换行保留 '\n'（大量输出更快），否则统一 endl
        const prefNl = !!(settings && settings.codePrefs && /\\n/.test(settings.codePrefs) && !/endl/i.test(settings.codePrefs));
        const nlT = prefNl ? ' << "\\n"' : ' << endl';
        // 先记录 printf 里用到的最高精度（%.Nf），后面统一加 setprecision
        let maxPrec = 0;
        (fixedAnswer.match(/%\.\d+f/g)||[]).forEach(m=>{const v=parseInt(m.slice(2,-1)); if(v>maxPrec) maxPrec=v;});
        fixedAnswer = fixedAnswer
          .replace(/#include\s*<stdio\.h>/g,'#include <iostream>')
          .replace(/#include\s*<cstdio>/g,'#include <iostream>')
          // 处理带精度的 printf("%.7f\n", x) → cout << fixed << setprecision(7) << x << "\n"
          .replace(/\bprintf\s*\(\s*"([^"]*%\.\d+f[^"]*)"\s*,\s*([^)]+)\)/g,(m,fmt,args)=>{
            const precM = fmt.match(/%\.(\d+)f/);
            const prec = precM ? precM[1] : '6';
            const argList = args.split(',').map(s=>s.trim()).filter(s=>s);
            const mainArg = argList[0]||'ans';
            let out = 'cout << fixed << setprecision(' + prec + ') << ' + mainArg;
            if(fmt.includes('\\n')) out += nlT;
            else if(fmt.includes(' ')) out += ' << " "';
            return out;
          })
          // 普通 scanf → cin
          .replace(/\bscanf\s*\(\s*"([^"]*)"\s*,\s*&?(\w+)\s*\)/g,'cin >> $2')
          // 普通 printf（无精度）→ cout
          .replace(/\bprintf\s*\(\s*"([^"]*%[dfsu][^"]*)"\s*,\s*([^)]+)\)/g,(m,fmt,args)=>{
            const argList = args.split(',').map(s=>s.trim()).filter(s=>s);
            if(argList.length===0) return m;
            let out = 'cout';
            // 把格式串拆成文本段 + %x 占位
            const segs = fmt.split(/%[dfsu]/);
            let ai = 0;
            for(let i=0;i<segs.length;i++){
              const seg = segs[i].replace(/\\n/g,'').trim();
              if(seg) out += ' << "' + seg + '"';
              if(ai < argList.length){ out += ' << ' + argList[ai]; ai++; }
            }
            if(fmt.includes('\\n')) out += nlT;
            return out;
          })
          // 纯文本 printf("hello\n") → cout << "hello" << endl
          .replace(/\bprintf\s*\(\s*"([^"%]*)"\s*\)/g,(m,s)=>{const t=s.replace(/\\n$/,'');return 'cout << "'+t+'"'+(s.endsWith('\\n')?nlT:'')})
          .replace(/\bputs\s*\(\s*(\w+)\s*\)/g,(m,a)=>'cout << '+a+nlT)
          .replace(/\bputchar\s*\(\s*(['\w][^)]*)\s*\)/g,'cout << $1');
        // '\n' → endl（换行统一用 endl，模型不听话时兜底）；用户偏好 '\n' 时跳过
        if(!prefNl) fixedAnswer = fixedAnswer.replace(/<<\s*'\\n'/g,'<< endl').replace(/<<\s*"\\n"/g,'<< endl');
        // 单语句控制体强制补大括号（模型经常省略）
        fixedAnswer = fixedAnswer.replace(/```([^\n]*)\n([\s\S]*?)```/g,(m,info,code)=>{
          const isCpp = /cpp|c\+\+/i.test(info) || (!info.trim() && p.language.startsWith('C++'));
          return isCpp ? ('```'+info+'\n'+forceBraces(code)+'```') : m;
        });
        // 头文件使用检测只看代码块内容（避免「思路」文字里提到 sqrt/sort 等词导致误判为使用中）
        const codeBodies=[];
        fixedAnswer.replace(/```[^\n]*\n([\s\S]*?)```/g,(m,c)=>{codeBodies.push(c);return m});
        let codeBody=codeBodies.join('\n');
        if(!codeBody.trim()) codeBody=fixedAnswer.replace(/^\s*#include.*$/gm,'');
        // bits/stdc++.h 万能头 → 按需拆解成用到的头文件
        if(/bits\/stdc\+\+\.h/.test(fixedAnswer)){
          const body=codeBody;
          const hs=new Set(['iostream']);
          if(/\bvector\s*</.test(body))hs.add('vector');
          if(/\bstring\b/.test(body))hs.add('string');
          if(/\b(sort|min|max|reverse|find|count|lower_bound|upper_bound|unique|fill|fill_n|binary_search|merge|stable_sort|nth_element|next_permutation|prev_permutation|swap|transform|for_each)\b/.test(body))hs.add('algorithm');
          if(/\bmap\s*</.test(body))hs.add('map');
          if(/\bset\s*</.test(body))hs.add('set');
          if(/\bunordered_map\s*</.test(body))hs.add('unordered_map');
          if(/\bunordered_set\s*</.test(body))hs.add('unordered_set');
          if(/\b(priority_queue|queue)\s*</.test(body))hs.add('queue');
          if(/\bstack\s*</.test(body))hs.add('stack');
          if(/\bdeque\s*</.test(body))hs.add('deque');
          if(/\bpair\s*</.test(body)||/\bmake_pair\b/.test(body))hs.add('utility');
          if(/\b(accumulate|iota|partial_sum)\b/.test(body))hs.add('numeric');
          if(/\b(sqrt|pow|fabs|floor|ceil|round|fmod|sin|cos|tan|log|log2|exp|atan2)\b/.test(body))hs.add('cmath');
          if(/\b(INT_MAX|INT_MIN|LLONG_MAX|LLONG_MIN|ULLONG_MAX)\b/.test(body))hs.add('climits');
          if(/\b(function|greater|less)\s*</.test(body))hs.add('functional');
          if(/\b(setprecision|setw)\b/.test(body))hs.add('iomanip');
          if(/\b(isdigit|isalpha|isalnum|isupper|islower|isspace|tolower|toupper)\b/.test(body))hs.add('cctype');
          if(/\b(stringstream|istringstream|ostringstream)\b/.test(body))hs.add('sstream');
          const inc=[...hs].map(h=>'#include <'+h+'>').join('\n');
          fixedAnswer=fixedAnswer.replace(/#include\s*<bits\/stdc\+\+\.h>[^\n]*\n?/,inc+'\n');
        }
        // 删除代码中未使用的 #include（按符号检测，只看代码块内容；宁少删不误删，不在检测表内的头保留）
        {
          const lines=fixedAnswer.split('\n');
          const USE={
            iostream:/\b(cin|cout|cerr|endl|istream|ostream)\b/,
            vector:/\bvector\s*</,
            string:/\bstring\b/,
            algorithm:/\b(sort|min|max|reverse|find|count|lower_bound|upper_bound|unique|fill|fill_n|binary_search|merge|stable_sort|nth_element|next_permutation|prev_permutation|swap|transform|for_each)\b/,
            map:/\bmap\s*</, set:/\bset\s*</,
            unordered_map:/\bunordered_map\s*</, unordered_set:/\bunordered_set\s*</,
            queue:/\b(priority_queue|queue)\s*</, stack:/\bstack\s*</, deque:/\bdeque\s*</,
            utility:/\bpair\s*<|\bmake_pair\b/,
            numeric:/\b(accumulate|iota|partial_sum)\b/,
            cmath:/\b(sqrt|pow|fabs|floor|ceil|round|fmod|sin|cos|tan|asin|acos|atan|atan2|log|log2|log10|exp)\b/,
            climits:/\b(INT_MAX|INT_MIN|LLONG_MAX|LLONG_MIN|ULLONG_MAX)\b/,
            cctype:/\b(isdigit|isalpha|isalnum|isupper|islower|isspace|tolower|toupper)\b/,
            cstring:/\b(strlen|strcpy|strcmp|strcat|memset|memcpy)\b/,
            cstdio:/\b(printf|scanf|sprintf|fgets|puts)\b/,
            functional:/\b(greater|less)\s*<|\bfunction\s*</,
            iomanip:/\b(setprecision|setw)\b/,
            sstream:/\b(stringstream|istringstream|ostringstream)\b/
          };
          fixedAnswer=lines.filter(l=>{
            const m=l.match(/^\s*#include\s*[<"]([^>"]+)[>"]/);
            if(!m)return true;
            const chk=USE[m[1]];
            if(!chk)return true;
            return chk.test(codeBody);
          }).join('\n');
        }
        // 如果用到 setprecision 但没 iomanip，自动补 include
        if(fixedAnswer.includes('setprecision') && !fixedAnswer.includes('iomanip')){
          fixedAnswer = fixedAnswer.replace(/(#include\s*<iostream>)/,'$1\n#include <iomanip>');
        }
        // 去重重复的 #include（如 bits 拆解后与模型自带的重复）
        {const seen=new Set();fixedAnswer=fixedAnswer.split('\n').filter(line=>{const mm=line.match(/^\s*#include\s*[<"]([^>"]+)[>"]/);if(!mm)return true;if(seen.has(mm[1]))return false;seen.add(mm[1]);return true}).join('\n')}
        // 去重 using namespace std;（模型有时会输出多份）
        {let seenUns=false;fixedAnswer=fixedAnswer.replace(/^[ \t]*using namespace std;[ \t]*\r?\n?/gm,m=>{if(seenUns)return '';seenUns=true;return m})}
        // 完全没有任何 include 且有 main 时，前置兜底（不与上面的删除逻辑打架）
        const FNmode=/class\s+Solution\b|def\s+\w+\s*\(\s*self\b/.test(p.problem||'');
        if(!FNmode && !/#include\b/.test(fixedAnswer) && fixedAnswer.includes('int main')){
          fixedAnswer = '#include <iostream>\nusing namespace std;\n'+fixedAnswer;
        }
        // 提示用户做了替换
        if(fixedAnswer !== raw){
          showToast('已自动把 printf/scanf 转成 cin/cout');
        }
    if(noCommentPref()) fixedAnswer = stripComments(fixedAnswer, p.language);
    // 变量名扰动（对抗 AST 相似度重查）：全局一致重命名，跳过关键字/库符号/类名/模板参数
    // 用代码本身判断函数式题目（class Solution 的方法签名不可改），避免抽屉复制路径 problem 为空时误判
    if(settings&&settings.perturb&&(p.language||'').startsWith('C++')&&!/class\s+Solution\b|def\s+\w+\s*\(\s*self\b/.test(fixedAnswer||'')){
      const pr=perturbCode(fixedAnswer);
      if(pr!==fixedAnswer){fixedAnswer=pr;showToast('已扰动变量命名（降低代码雷同风险）')}
    }
    return fixedAnswer;
  }
  // ===== 语义保持的代码风格扰动：变量一致重命名 + 格式风格化，破坏 AST 比对的特征指纹 =====
  function perturbCode(code){
    const s=String(code||'');
    if(s.length<10||/#define\b/.test(s))return s;   // 含宏定义时保守跳过（宏名展开无法追踪）
    const KW=new Set(('alignas alignof and asm auto bool break case catch char class const constexpr continue default delete do double else enum explicit export extern false float for friend goto if inline int long mutable namespace new noexcept nullptr operator private protected public register reinterpret_cast return short signed sizeof static struct switch template this thread_local throw true try typedef typeid typename union unsigned using virtual void volatile wchar_t while const_cast static_cast dynamic_cast').split(' '));
    const LIB=new Set(('std cin cout cerr endl string vector map set queue stack deque pair tuple array list bitset ios sync_with_stdio main size length push_back pop_back begin end empty clear front back top insert erase emplace_back first second swap min max sort reverse find count lower_bound upper_bound unique fill accumulate iota pair make_pair greater less function Solution').split(' '));
    const renames={};let seq=0;
    const newName=w=>{if(renames[w])return renames[w];const nn='v'+(seq++);renames[w]=nn;return nn};
    let out='',i=0;
    while(i<s.length){
      const c=s[i];
      // 预处理行整体保留
      if(c==='#'){
        let j=i;while(j>0&&s[j-1]!=='\n')j--;let k=j;while(k<s.length&&(s[k]===' '||s[k]==='\t'))k++;
        if(s[k]==='#'){while(i<s.length&&s[i]!=='\n'){out+=s[i];i++}continue}
      }
      // 字符串/字符字面量原样保留（含转义）
      if(c==='"'||c==="'"){
        const q=c;out+=c;i++;
        while(i<s.length){out+=s[i];if(s[i]==='\\'){i++;if(i<s.length)out+=s[i];i++;continue}if(s[i]===q){i++;break}i++}
        continue;
      }
      // 注释原样保留
      if(c==='/'&&s[i+1]==='/'){while(i<s.length&&s[i]!=='\n'){out+=s[i];i++}continue}
      if(c==='/'&&s[i+1]==='*'){out+='/*';i+=2;while(i<s.length){out+=s[i];if(s[i]==='*'&&s[i+1]==='/'){out+='/';i+=2;break}i++}continue}
      // 标识符
      if(/[A-Za-z_]/.test(c)){
        let j=i;
        while(j<s.length&&/[A-Za-z0-9_]/.test(s[j]))j++;
        const w=s.slice(i,j);
        const prev=s.slice(Math.max(0,i-30),i);
        // 跳过：关键字 / 库符号 / 单大写字母（模板参数 T/U/V）/ 声明位与成员访问位（类名、方法、std::x、a.x）
        const isCtx=/::\s*$|\.\s*$|->\s*$|(class|struct|enum|union|namespace|typename|using)\s+$/.test(prev);
        if(KW.has(w)||LIB.has(w)||/^[A-Z]$/.test(w)||isCtx){out+=w}
        else out+=newName(w);
        i=j;
        // 风格化：if/for/while/switch 后吞掉空白直接贴 '('（if ( → if(，改变风格指纹）
        if(w==='if'||w==='for'||w==='while'||w==='switch'){
          let k=i;while(k<s.length&&(s[k]===' '||s[k]==='\t'))k++;
          if(s[k]==='(')i=k;
        }
        // else/do 后吞掉空白贴 '{'（else { → else{）
        if(w==='else'||w==='do'){
          let k=i;while(k<s.length&&(s[k]===' '||s[k]==='\t'))k++;
          if(s[k]==='{')i=k;
        }
        continue;
      }
      // 风格化：) { → ){（可逆、语义等价）
      if(c===')'){
        out+=')';i++;
        let k=i;while(k<s.length&&(s[k]===' '||s[k]==='\t'))k++;
        if(s[k]==='{'){i=k;out+='{';i++;continue}
        continue;
      }
      out+=c;i++;
    }
    return out;
  }
  function extractCodeBlock(answer){
    const m=answer.match(/```[^\n]*\n([\s\S]*?)```/);
    if(m&&m[1].trim())return m[1].trim();
    // 没有代码围栏时：从第一条 #include / using namespace / int main 开始取，避免把"思路"文字带进去
    const t=answer.trim();
    const i=t.search(/^(\s*#include|\s*using\s+namespace|\s*int\s+main|\s*class\s+Solution)/m);
    return i>=0?t.slice(i).trim():t;
  }

  async function saveH(h){await chrome.storage.local.set({[HISTORY_KEY]: JSON.stringify(h)}).catch(()=>{})}

  const WEAK=/^(输入描述|输入格式|输出描述|输出格式|样例输入\s*\d*|样例输出\s*\d*|示例\s*\d*|Input|Output|Sample Input\s*\d*|Sample Output\s*\d*|Examples?|Notes?|Constraints?|数据范围)$/i;
  const STRONG=/^(题目描述|题目背景|Problem Statement|Description)$/i;
  function tx(el){return (el.innerText||el.textContent||'').replace(/\s+/g,' ').trim()}
  function gather(doc){
    const a=[];
    let root, walker;
    try{
      if(doc && typeof doc.createTreeWalker==='function'){
        root=doc.body||doc;
        walker=doc.createTreeWalker(root,NodeFilter.SHOW_ELEMENT);
      }else if(doc && doc.nodeType===1){
        root=doc;
        walker=document.createTreeWalker(root,NodeFilter.SHOW_ELEMENT);
      }else{return a}
    }catch(e){return a}
    let n;
    while(n=walker.nextNode()){
      const t=n.tagName;if(!t)continue;
      if(/^(H[1-6]|STRONG|B|TH|TD|SPAN|DIV|P|LABEL|DT)$/.test(t)){
        const s=tx(n);if(!s)continue;
        if(STRONG.test(s)){a.push({el:n,strong:true});continue}
        if(WEAK.test(s))a.push({el:n,strong:false})
      }
    }
    return a
  }
  function lca(a,b){const s=new Set();let x=a;while(x){s.add(x);x=x.parentElement}let y=b;while(y){if(s.has(y))return y;y=y.parentElement}return null}
  function expand(n){let c=n;for(let i=0;i<6;i++){if(!c.parentElement)break;if(tx(c).length>=150&&c.parentElement)break;const a=gather(c);let w=0,s=0;a.forEach(x=>{if(x.strong)s++;else w++});if((w>=2||s>=1)&&tx(c).length>=150)break;c=c.parentElement}return c}
  function extractTitle(d){for(let i=1;i<=5;i++){const h=d.querySelector('h'+i);if(h&&tx(h))return tx(h)}return d.title}
  function extractLeetCode(){try{if(!/leetcode\.(cn|com)$/.test(location.hostname))return null;let text='';const desc=document.querySelector('[data-track-load="description_content"]');if(desc&&tx(desc).length>60)text=tx(desc);if(!text){const d=document.querySelector('div[data-cy="description-content"]');if(d&&tx(d).length>60)text=tx(d)}let sig='';const vl=document.querySelector('.monaco-editor .view-lines');if(vl)sig=(vl.innerText||'').replace(/\u00a0/g,' ').split('\n').filter(s=>s.trim()).slice(0,40).join('\n').trim();if(!text&&!sig)return null;let out=text;if(sig)out+=(out?'\n\n':'')+'【代码模板/函数签名】\n'+sig;return {title:extractTitle(document),text:out}}catch(_){return null}}
  function extract(){const lc=extractLeetCode();if(lc&&lc.text&&lc.text.length>=60)return lc;const docs=[document];document.querySelectorAll('iframe').forEach(f=>{try{if(f.contentDocument && typeof f.contentDocument.createTreeWalker==='function')docs.push(f.contentDocument)}catch(_){}});let best=null,bs=0;docs.forEach(doc=>{const a=gather(doc);if(!a.length)return;const st=a.filter(x=>x.strong),wk=a.filter(x=>!x.strong);let r;if(wk.length>=2){r=wk[0].el;for(let i=1;i<wk.length;i++)r=lca(r,wk[i].el)}else if(st.length)r=st[0].el;else r=a[0].el;if(!r)return;r=expand(r);const t=tx(r);if(t.length<80)return;const ag=gather(r);let s=0,w=0;ag.forEach(x=>{if(x.strong)s++;else w++});const sc=t.length+s*50+w*30;if(sc>bs){bs=sc;best={title:extractTitle(doc),text:t}}});if(best)return best;let f=null,fl=0;document.querySelectorAll('main,article,section,[role=main],.problem,.content,.description').forEach(e=>{const t=tx(e);if(t.length>fl){fl=t.length;f=e}});if(f)return{title:extractTitle(document),text:tx(f)};return{title:document.title,text:document.body.innerText}}
  function buildPrompt(p){const noCmt=noCommentPref();const m={study:'先给「## 思路」（关键观察、算法、正确性、复杂度），再给「## 代码」（完整可提交'+(noCmt?'，不要任何注释':'，带中文注释')+'），最后给「## 边界与易错点」（3~5 条）。',code:'直接给完整可提交的代码'+(noCmt?'，不要任何注释':'，带必要中文注释')+'，不要解释。',hint:'只给分步提示（每步一句话），不要给完整代码。'}[p.mode]||'';const isCpp=p.language.startsWith('C++');const FN=/class\s+Solution\b|def\s+\w+\s*\(\s*self\b/.test(p.problem||'');const langRule=isCpp?(FN?`这是「函数式题目」（LeetCode 风格）。必须用 ${p.language} 标准 C++ 语法：只给出完整的 class Solution 类并保持函数签名、方法名、参数、返回类型完全不变；不要写 main 函数；不要任何 cin/cout/printf/scanf 输入输出；不要自行构造测试数据；禁止 #include <bits/stdc++.h>，通常不需要任何 #include（平台已有默认环境）。`:`必须严格遵守 ${p.language} 现代 C++ 风格：

【输入输出模板】（必须照这个写，禁止 printf/scanf/puts/gets）
\`\`\`cpp
#include <iostream>   // 只引入你实际用到的头文件，示例仅示意
#include <vector>
using namespace std;

int main(){
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    cin >> n;            // 读取整数
    vector<int> a(n);
    for(int i=0;i<n;i++) cin >> a[i];  // 读取数组
    cout << ans << endl;   // 输出答案
    return 0;
}
\`\`\`

【禁止清单】出现以下任意一个都算错误答案：
- printf / scanf / puts / gets / getchar
- #include <stdio.h> / #include <cstdio>
- %d %lld %s 等 C 风格格式符

【必须使用】cin、cout、std::string、std::vector、std::map、std::set 等 C++ STL

【头文件】禁止 #include <bits/stdc++.h> 万能头（编译很慢）。写完代码后逐个检查 include：只保留代码里真正用到的，没用到的一律删掉——没用 sort/min/max 就不许写 <algorithm>，没用 string 就不许写 <string>。对照表：vector→<vector>，string→<string>，sort/min/max/reverse/find→<algorithm>，map/set→<map>/<set>，unordered_map→<unordered_map>，queue/stack→<queue>/<stack>，pair→<utility>，sqrt/pow/floor→<cmath>，isdigit/tolower→<cctype>，INT_MAX→<climits>，accumulate→<numeric>，setprecision→<iomanip>

【精度控制】需要保留 N 位小数时，必须 #include <iomanip>，然后写：
    cout << fixed << setprecision(N) << x << endl;
禁止用 printf("%.Nf", x) 这种 C 风格精度控制

【换行】${(settings&&settings.codePrefs&&/\\n/.test(settings.codePrefs)&&!/endl/i.test(settings.codePrefs))?'遵循下方【用户代码偏好】，用户未另行说明的部分仍用 endl':'输出换行必须用 endl，禁止在字符串里写 "\\n" 换行'}，【大括号】if/else、for、while、do-while、switch、函数、结构体、类等所有语句块，执行体即使只有一行也必须用大括号 {} 包裹，禁止省略，方便后续修改`):(FN?`使用 ${p.language} 标准语法，只给出完整的类/函数实现（保持函数签名不变），不要 main 函数，不要读输入输出。`:`必须使用 ${p.language} 标准语法。`);let prefText=(settings&&settings.codePrefs?settings.codePrefs:'').trim();if(settings&&settings.noComments){prefText=(prefText?prefText+'\n':'')+'代码中不要出现任何注释（不要 //、/* */、# 注释，也不要 TODO 之类说明文字）'}const prefsLine=prefText?'\n\n【用户代码偏好｜最高优先级】（与下面任何默认要求冲突时一律以本段为准，例如下面若要求「带中文注释」，按本段执行）：\n'+prefText:'';return `你是一名算法竞赛教练。请根据下面的题目，用${p.language}给出解答。${prefsLine}\n\n${langRule}\n\n${m}\n\n要求：写完代码后必须自查一遍——逐个确认每个 #include 都被代码真正用到（没用的删掉）、没有多余变量和死代码、没有编译错误，确保提交即可通过编译；${FN?'代码只包含类定义（不要 main 函数、不要读输入输出），平台会自动调用它评测；':'代码必须能直接提交评测，用标准输入输出；'}不要读写文件，不要执行命令，不要调用工具；用 Markdown 格式回答。${prefsLine}\n\n【题目】${p.title||'(未命名)'}\n\n${p.problem}`}

  const $=id=>drawer.querySelector(id);
  const title=$('#ojh-title'),lang=$('#ojh-lang'),mode=$('#ojh-mode'),problem=$('#ojh-problem'),answer=$('#ojh-answer'),result=$('#ojh-result'),hint=$('#ojh-hint');
  function refetch(){
    const e=extract();
    const fresh=(e.text||'').trim(), old=problem.value.trim();
    // 陌生平台可能只抓到导航/页脚，若没抓到有效题面且用户已手动粘贴，则保留原内容，避免被覆盖
    if(fresh.length<20 && old.length>=20){showToast('未抓到新题面，已保留当前内容');return}
    title.value=e.title||title.value||'';
    problem.value=e.text||'';
    showToast('已抓取 '+problem.value.length+' 字');
  }
  $('#ojh-refetch').onclick=refetch;
  async function generate(){refetch();await new Promise(r=>setTimeout(r,300));if(problem.value.length<20){showToast('题目太短，请先抓取');return}const p={title:title.value.trim(),language:lang.value,mode:mode.value,problem:problem.value.trim()};window.__ojhCur=p;await copyText(buildPrompt(p));hint.style.display='block';answer.value=''}
  $('#ojh-gen').onclick=generate;
  $('#ojh-auto').onclick=async()=>{
    if(window.__ojhBusy){showToast('正在生成中，请稍候');return}
    const btn=$('#ojh-auto');
    refetch();
    const p={title:title.value.trim(),language:lang.value,mode:mode.value,problem:problem.value.trim()};
    // 先校验再进入「生成中」状态，避免题面为空时按钮永久卡在生成中
    if(p.problem.length<20){showToast('没抓到题面，请在下方手动粘贴题目后重试');problem.focus();return}
    window.__ojhBusy=true;window.__ojhCur=p;
    btn.disabled=true;btn.textContent='生成中…';hint.style.display='block';
    hint.innerHTML='<b>正在调用模型…</b><br>结果会直接显示在下方，全程不用切窗口。';
    try{
      const d=await (async ()=>{
  for(let attempt=0; attempt<3; attempt++){
    try{
      if(!chrome.runtime||!chrome.runtime.id||!chrome.runtime.sendMessage) throw new Error('EXT_RELOAD');
      return await new Promise((res,rej)=>{
        try{chrome.runtime.sendMessage({type:'OJ_CHAT',payload:p},r=>{const le=chrome.runtime.lastError; if(le) rej(new Error(le.message)); else res(r||{});});}catch(e){rej(e);}
      });
    }catch(e){
      const isConnectErr = (e.message||'').includes('Receiving end')||(e.message||'').includes('Could not establish');
      if(isConnectErr && attempt<2){ await new Promise(r=>setTimeout(r,600)); continue; }
      if(e.message==='EXT_RELOAD'||/Extension context invalidated/i.test(e.message||'')){ showToast('扩展已更新，请按 F5 刷新答题页'); throw new Error('扩展已更新，请按 F5 刷新页面后重试'); }
      throw e;
    }
  }
})();
      if(!d.ok)throw new Error(d.error||'未知错误');
      // 强制把 C 风格 IO 转成 C++ 风格（模型不听话时兜底）
      let fixedAnswer = postProcess(d.answer, p);
      answer.value=fixedAnswer;result.innerHTML=renderMd(fixedAnswer);
      const h=await loadH();if(Array.isArray(h)){h.unshift({id:Date.now().toString(36),time:Date.now(),...p,result:fixedAnswer});while(h.length>MAX_HISTORY)h.pop();saveH(h)}
      hint.innerHTML='<b>生成完成 ✅</b><br>代码块右上角有「复制」，复制后粘到右侧编辑器提交即可。';
      showToast('生成完成');
    }catch(e){hint.innerHTML='<b>生成失败：</b>'+esc(e.message); showToast('生成失败：'+e.message.slice(0,30))}
    finally{btn.disabled=false;btn.textContent='🚀 直接生成（不切屏）';window.__ojhBusy=false}
  };
  const btnCopy=drawer.querySelector('#ojh-copy');if(btnCopy)btnCopy.onclick=async()=>{refetch();await new Promise(r=>setTimeout(r,300));if(problem.value.length<20){showToast('题目太短');return}const p={title:title.value.trim(),language:lang.value,mode:mode.value,problem:problem.value.trim()};await copyText(buildPrompt(p))};
  $('#ojh-save').onclick=async ()=>{const t=answer.value.trim();if(t.length<30){showToast('回答太短');return}if(!window.__ojhCur){showToast('先生成 Prompt');return}const h=await loadH();if(Array.isArray(h)){h.unshift({id:Date.now().toString(36),time:Date.now(),...window.__ojhCur,result:t});while(h.length>MAX_HISTORY)h.pop();saveH(h)}result.innerHTML=renderMd(t);showToast('已保存并渲染');renderHist()};
  $('#ojh-skip').onclick=()=>{answer.value='';hint.style.display='none';showToast('已跳过')};
  $('#ojh-close').onclick=()=>drawer.classList.remove('ojh-open');
  const storage={get:async k=>{try{return(await chrome.storage.local.get(k))[k]}catch(_){return null}},set:async(k,v)=>{try{await chrome.storage.local.set({[k]:v})}catch(_){}}};
  // ===== 右键菜单设置：显示开关 / 自定义快捷键 / 主题色 =====
  const SETTINGS_KEY='ojh_settings_v1';
  const THEMES={blue:['#2563eb','#1d4ed8'],purple:['#7c3aed','#5b21b6'],green:['#059669','#047857'],orange:['#ea580c','#c2410c'],dark:['#334155','#0f172a']};
  // 颜色工具：解析 #rgb / #rrggbb / rgb() / rgba()，透明色视为无效
  function parseColor(c){
    if(!c)return null;
    c=String(c).trim();
    let m=c.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if(m){let v=m[1];if(v.length===3)v=v[0]+v[0]+v[1]+v[1]+v[2]+v[2];return {r:parseInt(v.slice(0,2),16),g:parseInt(v.slice(2,4),16),b:parseInt(v.slice(4,6),16)}}
    m=c.match(/^rgba?\(([^)]+)\)/i);
    if(m){const p=m[1].split(',').map(x=>parseFloat(x));if(p.length>=3&&(p[3]===undefined||p[3]>0.05))return {r:p[0],g:p[1],b:p[2]}}
    return null;
  }
  // 相对亮度 0~1，用来判断颜色是深还是浅
  function lumOf(c){const p=parseColor(c);if(!p)return null;const f=v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)};return 0.2126*f(p.r)+0.7152*f(p.g)+0.0722*f(p.b)}
  function mixWhite(c,p){const q=parseColor(c);if(!q)return c;const r=Math.round(q.r+(255-q.r)*p),g=Math.round(q.g+(255-q.g)*p),b=Math.round(q.b+(255-q.b)*p);return 'rgb('+r+','+g+','+b+')'}
  function mixBlack(c,p){const q=parseColor(c);if(!q)return c;const r=Math.round(q.r*(1-p)),g=Math.round(q.g*(1-p)),b=Math.round(q.b*(1-p));return 'rgb('+r+','+g+','+b+')'}
  // 深色背景几乎不提亮（保持和页面同色），靠一圈描边区分；接近纯白的底色略压暗
  function adaptColor(c){
    const lum=lumOf(c);if(lum===null)return '#2563eb';
    if(lum<0.18)return mixWhite(c,0.10);
    if(lum>0.88)return mixBlack(c,0.10);
    return c;
  }
  // 背景是浅色时自动换成深色文字，避免"白球+白字"看不清
  function fgOf(c){const lum=lumOf(c);return (lum!==null&&lum>0.55)?'#0f172a':'#ffffff'}
  // 从当前页面提取主题色：先取真实页面底色（body 向上找第一个不透明背景），
  // meta theme-color 常常是品牌蓝、和页面深浅无关，所以放到后面当备选
  function detectSiteTheme(){
    try{
      let el=document.body;
      while(el&&el!==document){
        const bg=getComputedStyle(el).backgroundColor;
        if(parseColor(bg))return bg;
        if(el===document.documentElement)break;
        el=el.parentElement;
      }
      const meta=document.querySelector('meta[name="theme-color"]');
      if(meta&&meta.content&&parseColor(meta.content))return meta.content.trim();
      const header=document.querySelector('header,.header,.navbar,.nav,.top-bar,[class*="header"],[class*="nav"]');
      if(header){const c=getComputedStyle(header).backgroundColor;if(parseColor(c))return c}
      // 兜底：找占比最大的一块不透明容器（很多 SPA 把底色画在 #app / #root / main 这类节点上）
      const area=window.innerWidth*window.innerHeight;
      for(const s of ['#app','#root','#main','main','.main','.container','body>div']){
        const n=document.querySelector(s);
        if(!n)continue;
        const r=n.getBoundingClientRect();
        if(r.width*r.height<area*0.3)continue;
        const c=getComputedStyle(n).backgroundColor;
        if(parseColor(c))return c;
      }
    }catch(_){}
    return '#2563eb';
  }
  let settings={visible:true,hotkey:{alt:true,ctrl:false,shift:false,key:'g'},toggleHotkey:{alt:true,ctrl:false,shift:false,key:'s'},copyHotkey:{alt:true,ctrl:false,shift:false,key:'c'},resetHotkey:{alt:true,ctrl:false,shift:true,key:'r'},theme:'site',codePrefs:'',noComments:false,perturb:false};
  function saveSettings(){storage.set(SETTINGS_KEY,settings)}
  function hkTextOf(hk){if(hk.key==='none')return '无';return (hk.ctrl?'Ctrl+':'')+(hk.alt?'Alt+':'')+(hk.shift?'Shift+':'')+hk.key.toUpperCase()}
  function hkText(){return hkTextOf(settings.hotkey)}
  function clampFab(){const r=fab.getBoundingClientRect();if(r.left>window.innerWidth-10||r.top>window.innerHeight-10){fab.style.left=Math.max(0,window.innerWidth-72)+'px';fab.style.top=Math.max(0,window.innerHeight-72)+'px';fab.style.bottom='auto'}}
  function applySettings(){fab.style.setProperty('display',settings.visible?'flex':'none','important');if(settings.visible)clampFab()}
  // 以「实际显示状态」为准取反：避免 settings.visible 与真实 DOM 状态不同步时，连按都只走"显示"分支
  function fabShown(){try{return fab.style.display!=='none'&&getComputedStyle(fab).display!=='none'}catch(_){return !!settings.visible}}
  function setThemeVars(c1,c2){
    document.documentElement.style.setProperty('--ojh-c1',c1);
    document.documentElement.style.setProperty('--ojh-c2',c2);
    document.documentElement.style.setProperty('--ojh-fg',fgOf(c1));
    // 球和页面同色时靠这圈描边区分，深色球用亮描边、浅色球用暗描边
    const lum=lumOf(c1);
    document.documentElement.style.setProperty('--ojh-ring',lum!==null&&lum>0.55?'rgba(0,0,0,.35)':'rgba(255,255,255,.45)');
  }
  function applyTheme(){
    let c1,c2;
    if(settings.theme==='site'){
      c1=adaptColor(detectSiteTheme());c2=c1;
      window.__ojhThemeC=c1;
      // 页面底色/标题栏常常在加载后才确定，多测几次，变了就实时换
      const re=()=>{
        try{
          const nc=adaptColor(detectSiteTheme());
          if(nc!==window.__ojhThemeC){window.__ojhThemeC=nc;setThemeVars(nc,nc)}
        }catch(_){}
      };
      setTimeout(re,500);setTimeout(re,1500);setTimeout(re,3000);
    }
    else if(settings.theme==='custom'){c1=settings.customColor||'#2563eb';c2=c1}
    else{const t=THEMES[settings.theme]||THEMES.blue;c1=t[0];c2=t[1]}
    setThemeVars(c1,c2);
  }
  function toggleFab(){settings.visible=!fabShown();window.__ojhUserToggled=true;applySettings();saveSettings();showToast(settings.visible?'悬浮球已显示':'悬浮球已隐藏，按 '+hkTextOf(settings.toggleHotkey)+' 可再次显示')}
  // ===== 快捷键设置弹窗：设置过程中弹窗保持打开，行内实时反馈 =====
  let hkDialog=null,hkCapture=null;
  function cancelHkCapture(){
    if(hkCapture){
      document.removeEventListener('keydown',hkCapture.kd,true);
      // 取消时把标签还原成「真实键位」，否则下次点「修改」会把 "⌨ 当前：" 叠加下去
      const lab=hkCapture.lab;
      if(lab){lab.classList.remove('ojh-capturing','ojh-hkerr');lab.textContent=hkCapture.orig}
      hkCapture=null;
    }
    window.__ojhCapturing=false;
  }
  function closeHkDialog(){cancelHkCapture();if(hkDialog){hkDialog.remove();hkDialog=null}}
  function hkLabel(field){if(field==='hotkey')return hkTextOf(settings.hotkey);if(field==='toggleHotkey')return hkTextOf(settings.toggleHotkey||{alt:true,ctrl:false,shift:false,key:'s'});if(field==='copyHotkey')return hkTextOf(settings.copyHotkey||{alt:true,ctrl:false,shift:false,key:'c'});return settings.resetHotkey?hkTextOf(settings.resetHotkey):'Alt+Shift+R（默认）'}
  function startHkCapture(field,btn){
    cancelHkCapture();
    const lab=btn.closest('.ojh-hkrow').querySelector('.ojh-hkl');
    // 始终以设置里的真实键位为基准，而不是读取可能已被装饰过的标签文本
    const oldText=hkLabel(field);
    lab.classList.remove('ojh-hkerr');
    lab.classList.add('ojh-capturing');
    lab.textContent='⌨ 当前：'+oldText+' ｜ 请按新组合键…（Esc 取消）';
    const done=()=>{document.removeEventListener('keydown',kd,true);hkCapture=null;window.__ojhCapturing=false};
    const apply=(hk)=>{
      settings[field]=hk;saveSettings();done();lab.classList.remove('ojh-capturing','ojh-hkerr');lab.textContent=hkLabel(field);if(field==='hotkey')fab.title='OJ 助手 ('+hkText()+')';
      // 提示与其他动作重复：重复的键只会触发排在前面的那个，看起来就像"没反应"
      const names=[['hotkey','生成'],['copyHotkey','静默复制'],['toggleHotkey','显示/隐藏'],['resetHotkey','复位']];
      const dup=names.filter(x=>x[0]!==field).find(x=>{const o=settings[x[0]];return o&&o.key!=='none'&&hkTextOf(o)===hkTextOf(hk)});
      if(dup)showToast('⚠ 与「'+dup[1]+'」快捷键重复，重复时只会触发先生效的那个');
    };
    const kd=e=>{
      if(e.target&&e.target.closest&&e.target.closest('textarea,input'))return;
      e.preventDefault();e.stopPropagation();
      if(e.key==='Escape'){done();lab.classList.remove('ojh-capturing','ojh-hkerr');lab.textContent=oldText;return}
      const k=e.key.toLowerCase();
      if(['control','alt','shift','meta'].includes(k)){
        const pre=(e.ctrlKey?'Ctrl+':'')+(e.altKey?'Alt+':'')+(e.shiftKey?'Shift+':'');
        lab.textContent=pre?'⌨ 当前：'+oldText+' ｜ '+pre+'…（继续按主键）':'⌨ 当前：'+oldText+' ｜ 请按新组合键…（Esc 取消）';
        return;
      }
      if(!(e.ctrlKey||e.altKey||e.shiftKey)){lab.classList.add('ojh-hkerr');lab.textContent='⚠ 纯字母/数字键在打字时会误触发，请至少带上 Ctrl/Alt/Shift（当前：'+oldText+'）';return}
      apply({alt:e.altKey,ctrl:e.ctrlKey,shift:e.shiftKey,key:k});
    };
    hkCapture={kd,lab,orig:oldText};
    window.__ojhCapturing=true;
    setTimeout(()=>{document.addEventListener('keydown',kd,true)},50);
  }
  // 弹窗定位：悬浮球右下方，绝不遮挡悬浮球；溢出时镜像到左侧/上方
  function makeDraggable(dlg){
    const bar=dlg.querySelector('.ojh-hkhd');
    if(!bar)return;
    bar.style.cursor='move';bar.style.userSelect='none';
    bar.addEventListener('pointerdown',e=>{
      if(e.target.closest('.ojh-hkclose'))return;
      e.preventDefault();
      const sx=e.clientX-dlg.offsetLeft,sy=e.clientY-dlg.offsetTop;
      bar.setPointerCapture(e.pointerId);
      const mv=ev=>{dlg.style.left=Math.max(0,Math.min(ev.clientX-sx,window.innerWidth-dlg.offsetWidth))+'px';dlg.style.top=Math.max(0,Math.min(ev.clientY-sy,window.innerHeight-dlg.offsetHeight))+'px'};
      const up=()=>{bar.removeEventListener('pointermove',mv);bar.removeEventListener('pointerup',up)};
      bar.addEventListener('pointermove',mv);bar.addEventListener('pointerup',up);
    });
  }
  function placeDialog(dlg){
    const fr=fab.getBoundingClientRect();
    const w=dlg.offsetWidth,h=dlg.offsetHeight;
    let x=fr.right+12,y=fr.bottom+12;
    if(x+w>window.innerWidth-8)x=Math.max(8,fr.left-w-12);
    if(y+h>window.innerHeight-8)y=Math.max(8,fr.top-h-12);
    dlg.style.left=x+'px';dlg.style.top=y+'px';
  }
  function openHkDialog(){
    closeMenu();closeHkDialog();closePrefDialog();
    hkDialog=document.createElement('div');
    hkDialog.id='ojh-hkdialog';
    hkDialog.innerHTML=`
      <div class="ojh-hkhd"><span>⌨ 快捷键设置</span><span class="ojh-hkclose" id="ojh-hkclose">✕</span></div>
      <div class="ojh-hkrow"><div><div class="ojh-hkl">${hkLabel('hotkey')}</div><div class="ojh-hkd">按此键直接抓取当前题目并生成解答</div></div><button class="ojh-hkbtn" data-f="hotkey">修改</button></div>
      <div class="ojh-hkrow"><div><div class="ojh-hkl">${hkLabel('copyHotkey')}</div><div class="ojh-hkd">静默生成并复制代码到剪贴板（不显示面板）</div></div><button class="ojh-hkbtn" data-f="copyHotkey">修改</button></div>
      <div class="ojh-hkrow"><div><div class="ojh-hkl">${hkLabel('toggleHotkey')}</div><div class="ojh-hkd">显示/隐藏悬浮球：按一次隐藏，再按一次显示</div></div><button class="ojh-hkbtn" data-f="toggleHotkey">修改</button></div>
      <div class="ojh-hkrow"><div><div class="ojh-hkl">${hkLabel('resetHotkey')}</div><div class="ojh-hkd">恢复悬浮球与面板的默认位置</div></div><div style="display:flex;gap:6px;flex-shrink:0"><button class="ojh-hkbtn" data-f="resetHotkey">修改</button><button class="ojh-hkbtn" id="ojh-hknone">设为无</button></div></div>
      <div class="ojh-hkrow" style="border-top:1px solid #e2e8f0"><div><div class="ojh-hkl">恢复默认快捷键</div><div class="ojh-hkd">Alt+G 生成 / Alt+C 静默复制 / Alt+S 显隐 / Alt+Shift+R 复位</div></div><button class="ojh-hkbtn" id="ojh-hkreset">恢复默认</button></div>
      <div class="ojh-hktip">点「修改」后按键盘组合即可（需含 Ctrl/Alt/Shift 至少一个，Esc 取消）；复位快捷键可「设为无」彻底禁用。生成快捷键与显示/隐藏快捷键互相独立：悬浮球隐藏时生成快捷键仍能生成代码，但不会把悬浮球带出来。<br>若某个键怎么按都没反应，多半被显卡驱动 / 游戏平台 / 输入法做了全局热键（页面根本收不到），换一个组合即可，扩展本身没有问题。</div>`;
    attachOjh(hkDialog);
    placeDialog(hkDialog);makeDraggable(hkDialog);
    hkDialog.querySelector('#ojh-hkclose').onclick=closeHkDialog;
    hkDialog.querySelector('#ojh-hknone').onclick=()=>{cancelHkCapture();settings.resetHotkey={key:'none'};saveSettings();const lab=hkDialog.querySelectorAll('.ojh-hkl')[3];lab.classList.remove('ojh-capturing','ojh-hkerr');lab.textContent='无';showToast('复位快捷键已设为无')};
    hkDialog.querySelectorAll('.ojh-hkbtn[data-f]').forEach(btn=>btn.onclick=()=>startHkCapture(btn.dataset.f,btn));
    hkDialog.querySelector('#ojh-hkreset').onclick=()=>{
      cancelHkCapture();
      settings.hotkey={alt:true,ctrl:false,shift:false,key:'g'};
      settings.copyHotkey={alt:true,ctrl:false,shift:false,key:'c'};
      settings.toggleHotkey={alt:true,ctrl:false,shift:false,key:'s'};
      settings.resetHotkey={alt:true,ctrl:false,shift:true,key:'r'};
      saveSettings();
      const fields=['hotkey','copyHotkey','toggleHotkey','resetHotkey'];
      hkDialog.querySelectorAll('.ojh-hkl').forEach((lab,i)=>{lab.classList.remove('ojh-capturing','ojh-hkerr');lab.textContent=hkLabel(fields[i]||'resetHotkey')});
      fab.title='OJ 助手 ('+hkText()+')';
      showToast('快捷键已恢复默认：Alt+G / Alt+C / Alt+S / Alt+Shift+R');
    };
    setTimeout(()=>document.addEventListener('pointerdown',function h(ev){if(hkDialog&&!hkDialog.contains(ev.target)){closeHkDialog();document.removeEventListener('pointerdown',h,true)}},true),0);
  }
  // ===== 代码偏好弹窗：自定义输出偏好，AI 自主理解并遵守 =====
  let prefDialog=null;
  function closePrefDialog(){if(prefDialog){prefDialog.remove();prefDialog=null}}
  function openPrefsDialog(){
    closeMenu();closeHkDialog();closePrefDialog();
    prefDialog=document.createElement('div');
    prefDialog.id='ojh-hkdialog';
    prefDialog.innerHTML=`
      <div class="ojh-hkhd"><span>✏ 代码偏好</span><span class="ojh-hkclose" id="ojh-prefclose">✕</span></div>
      <div class="ojh-prefbody">
        <div class="ojh-prefdesc">写下你对生成代码的偏好，AI 会自主理解并遵守；与默认规则冲突时以这里为准。默认规则：换行统一 endl、所有语句块（if/for/while/函数/结构体等）单行也加大括号。留空使用默认。</div>
        <label style="display:flex;align-items:center;gap:6px;margin:6px 0 8px;font-size:12px;color:#0f172a;cursor:pointer"><input type="checkbox" id="ojh-nocomment" style="margin:0;cursor:pointer"> 生成代码不要任何注释（勾选后自动删除注释）</label>
        <label style="display:flex;align-items:center;gap:6px;margin:6px 0 8px;font-size:12px;color:#0f172a;cursor:pointer"><input type="checkbox" id="ojh-perturb" style="margin:0;cursor:pointer"> 扰动变量命名（降低代码雷同/查重风险，仅 C++ 非函数式题目）</label>
        <textarea id="ojh-preftext" placeholder="例如：&#10;· 数据量大时输出换行用 '\\n'，比 endl 快（endl 每次都刷新缓冲区）&#10;· 多组数据大量输出时务必用 '\\n'&#10;· 语句块不需要加大括号（覆盖默认规则）&#10;· 不要 ios::sync_with_stdio(false)"></textarea>
        <div class="ojh-prefbtns"><button class="ojh-hkbtn" id="ojh-prefsave">保存偏好</button><button class="ojh-hkbtn" id="ojh-prefclear">清空恢复默认</button><span id="ojh-prefst" style="font-size:11px;color:#059669"></span></div>
      </div>`;
    attachOjh(prefDialog);
    placeDialog(prefDialog);makeDraggable(prefDialog);
    prefDialog.querySelector('#ojh-preftext').value=settings.codePrefs||'';
    prefDialog.querySelector('#ojh-nocomment').checked=!!settings.noComments;
    prefDialog.querySelector('#ojh-perturb').checked=!!settings.perturb;
    prefDialog.querySelector('#ojh-prefclose').onclick=closePrefDialog;
    prefDialog.querySelector('#ojh-prefsave').onclick=()=>{settings.codePrefs=prefDialog.querySelector('#ojh-preftext').value;settings.noComments=prefDialog.querySelector('#ojh-nocomment').checked;settings.perturb=prefDialog.querySelector('#ojh-perturb').checked;saveSettings();prefDialog.querySelector('#ojh-prefst').textContent='✓ 已保存，下次生成生效';};
    prefDialog.querySelector('#ojh-prefclear').onclick=()=>{prefDialog.querySelector('#ojh-preftext').value='';settings.codePrefs='';settings.noComments=false;settings.perturb=false;prefDialog.querySelector('#ojh-nocomment').checked=false;prefDialog.querySelector('#ojh-perturb').checked=false;saveSettings();prefDialog.querySelector('#ojh-prefst').textContent='已清空，恢复默认规则';};
    setTimeout(()=>document.addEventListener('pointerdown',function h(ev){if(prefDialog&&!prefDialog.contains(ev.target)){closePrefDialog();document.removeEventListener('pointerdown',h,true)}},true),0);
  }
  // 全色卡选择器
  let colorDialog=null;
  function openColorPicker(){
    if(colorDialog)closeColorPicker();
    colorDialog=document.createElement('div');
    colorDialog.id='ojh-colordialog';
    colorDialog.innerHTML=`
      <div class="ojh-hkhd"><span>选择主题颜色</span><span class="ojh-hkclose" id="ojh-colorclose">✕</span></div>
      <div style="padding:14px">
        <div class="ojh-colorgrid" id="ojh-colorgrid"></div>
        <div style="margin-top:10px;display:flex;gap:8px;align-items:center">
          <span style="font-size:12px;color:#64748b">自定义:</span>
          <input type="color" id="ojh-colorinput" value="${settings.customColor||'#2563eb'}" style="width:40px;height:28px;border:none;cursor:pointer">
          <span id="ojh-colorhex" style="font-size:12px;font-family:monospace">${settings.customColor||'#2563eb'}</span>
        </div>
      </div>`;
    attachOjh(colorDialog);
    const grid=colorDialog.querySelector('#ojh-colorgrid');
    const colors=[];
    for(let h=0;h<360;h+=45)for(let s=40;s<=100;s+=30)for(let l=30;l<=70;l+=20)colors.push(`hsl(${h},${s}%,${l}%)`);
    colors.forEach(c=>{
      const d=document.createElement('div');
      d.style.cssText=`width:28px;height:28px;border-radius:4px;background:${c};cursor:pointer;border:2px solid transparent`;
      d.onclick=()=>{
        const hex=hslToHex(c);
        settings.theme='custom';settings.customColor=hex;saveSettings();applyTheme();
        colorDialog.querySelectorAll('div').forEach(x=>x.style.borderColor='transparent');
        d.style.borderColor='#0f172a';
        colorDialog.querySelector('#ojh-colorhex').textContent=hex;
        colorDialog.querySelector('#ojh-colorinput').value=hex;
        showToast('颜色已设置 '+hex);
      };
      grid.appendChild(d);
    });
    const input=colorDialog.querySelector('#ojh-colorinput');
    input.oninput=()=>{
      settings.theme='custom';settings.customColor=input.value;saveSettings();applyTheme();
      colorDialog.querySelector('#ojh-colorhex').textContent=input.value;
    };
    colorDialog.querySelector('#ojh-colorclose').onclick=closeColorPicker;
    setTimeout(()=>document.addEventListener('pointerdown',function h(ev){if(colorDialog&&!colorDialog.contains(ev.target)){closeColorPicker();document.removeEventListener('pointerdown',h,true)}},true),0);
  }
  function closeColorPicker(){if(colorDialog){colorDialog.remove();colorDialog=null}}
  function hslToHex(hsl){
    const m=hsl.match(/hsl\((\d+),(\d+)%,(\d+)%\)/);
    if(!m)return '#2563eb';
    const h=parseInt(m[1]),s=parseInt(m[2])/100,l=parseInt(m[3])/100;
    const a=s*Math.min(l,1-l);
    const f=n=>{const k=(n+h/30)%12;return l-a*Math.max(-1,Math.min(k-3,9-k,1))};
    return '#'+[f(0),f(8),f(4)].map(x=>Math.round(x*255).toString(16).padStart(2,'0')).join('');
  }

  function resetFab(){drawer.style.removeProperty('--ojh-x');drawer.style.removeProperty('--ojh-y');drawer.style.removeProperty('--ojh-miny');drawer.classList.remove('ojh-minimized','ojh-open');savePos({});fab.style.removeProperty('left');fab.style.removeProperty('top');fab.style.removeProperty('bottom');storage.set(FAB_POS_KEY,null).catch(()=>{});showToast('已重置位置')}
  let fabMenu=null;
  function closeMenu(){if(fabMenu){fabMenu.remove();fabMenu=null}}
  fab.addEventListener('contextmenu',e=>{
    e.preventDefault();closeMenu();
    fabMenu=document.createElement('div');
    fabMenu.id='ojh-menu';
    fabMenu.innerHTML=`
      <div class="ojh-mi" data-a="toggle">${settings.visible?'隐藏悬浮球':'显示悬浮球'}</div>
      <div class="ojh-mi ojh-msub">⌨ 快捷键<span class="ojh-arrow">›</span>
        <div class="ojh-submenu">
          <div class="ojh-mi" data-a="hotkey">生成快捷键：${hkText()}</div>
          <div class="ojh-mi" data-a="copyhotkey">静默复制快捷键：${hkLabel('copyHotkey')}</div>
          <div class="ojh-mi" data-a="reshotkey">复位快捷键：${hkLabel('resetHotkey')}</div>
          <div class="ojh-mi" data-a="togglehotkey">显示/隐藏快捷键：${hkLabel('toggleHotkey')}</div>
        </div>
      </div>
      <div class="ojh-mi" data-a="prefs">✏ 代码偏好${settings.codePrefs?'（已设置）':''}</div>
      <div class="ojh-mi" data-a="reset">重置位置</div>
      <div class="ojh-msep">主题颜色</div>
      <div class="ojh-mrow">${Object.keys(THEMES).map(t=>`<span class="ojh-swatch${t===settings.theme?' on':''}" data-t="${t}" style="background:${THEMES[t][0]}" title="${t}"></span>`).join('')}
        <span class="ojh-swatch${settings.theme==='site'?' on':''}" data-t="site" style="background:linear-gradient(135deg,#f59e0b,#ef4444)" title="当前网址主题"></span>
        <span class="ojh-swatch${settings.theme==='custom'?' on':''}" data-t="custom" style="background:conic-gradient(red,yellow,green,cyan,blue,magenta,red)" title="更多颜色"></span>
      </div>`;
    attachOjh(fabMenu);
    fabMenu.style.left=Math.min(e.clientX,window.innerWidth-fabMenu.offsetWidth-8)+'px';
    fabMenu.style.top=Math.min(e.clientY,window.innerHeight-fabMenu.offsetHeight-8)+'px';
    const sub=fabMenu.querySelector('.ojh-msub');
    sub.addEventListener('mouseenter',()=>{const sm=sub.querySelector('.ojh-submenu');requestAnimationFrame(()=>{const r=sm.getBoundingClientRect();if(r.right>window.innerWidth-8){sm.style.left='auto';sm.style.right='4px'}else{sm.style.left='calc(100% - 4px)';sm.style.right='auto'}})});
    fabMenu.querySelectorAll('.ojh-mi[data-a]').forEach(mi=>mi.onclick=()=>{const a=mi.dataset.a;closeMenu();if(a==='toggle')toggleFab();else if(a==='hotkey'||a==='reshotkey'||a==='togglehotkey'||a==='copyhotkey'){const map={hotkey:'hotkey',reshotkey:'resetHotkey',togglehotkey:'toggleHotkey',copyhotkey:'copyHotkey'};const f=map[a];openHkDialog();const btn=hkDialog.querySelector('.ojh-hkbtn[data-f="'+f+'"]');if(btn)startHkCapture(f,btn)}else if(a==='prefs')openPrefsDialog();else if(a==='reset'){resetFab()}});
    fabMenu.querySelectorAll('.ojh-swatch').forEach(sw=>sw.onclick=()=>{
      const t=sw.dataset.t;
      if(t==='custom'){
        closeMenu();
        openColorPicker();
        return;
      }
      settings.theme=t;saveSettings();applyTheme();closeMenu();showToast('主题已切换');
    });
    setTimeout(()=>document.addEventListener('pointerdown',function h(ev){if(fabMenu&&!fabMenu.contains(ev.target)){closeMenu();document.removeEventListener('pointerdown',h,true)}},true),0);
  });
  storage.get(SETTINGS_KEY).then(v=>{
    if(v&&typeof v==='object'){
      // 旧版复位键依次是 Ctrl+Alt+R、Alt+R（前者浏览器不允许，后者与 AMD 性能浮层冲突），统一迁移到 Alt+Shift+R
      const rh=v.resetHotkey;
      const isOldReset=rh&&rh.key==='r'&&!rh.shift&&((rh.ctrl&&rh.alt)||(rh.alt&&!rh.ctrl));
      if(!rh||isOldReset)v.resetHotkey={alt:true,ctrl:false,shift:true,key:'r'};
      // 旧版默认显示/隐藏键依次是 Ctrl+Alt+S、Alt+H，升级后统一迁移到新的默认 Alt+S（用户自定义过的键位保持不变）
      const th=v.toggleHotkey;
      const isOldDefault=th&&!th.shift&&((th.key==='s'&&th.ctrl&&th.alt)||(th.key==='h'&&th.alt&&!th.ctrl));
      if(!th||isOldDefault)v.toggleHotkey={alt:true,ctrl:false,shift:false,key:'s'};
      // 老用户默认一直是 blue，没做「当前网址主题」的迁移；统一切到跟随页面（只迁一次，之后手动改的不动）
      if(!v.themeSiteMigrated){if(!v.theme||v.theme==='blue')v.theme='site';v.themeSiteMigrated=true}
      // 用户已经按过显隐键：别让这次迟到的读取把刚切换的显示状态覆盖回去
      if(window.__ojhUserToggled)delete v.visible;
      settings=Object.assign(settings,v);
    }
    // 首次安装 storage 里没有设置时也要执行：否则悬浮球永远卡在初始 display:none
    applySettings();applyTheme();fab.title='OJ 助手 ('+hkText()+')';
  }).catch(()=>{});
  chrome.storage.onChanged.addListener((ch,area)=>{if(area==='local'&&ch[SETTINGS_KEY]&&ch[SETTINGS_KEY].newValue){settings=Object.assign(settings,ch[SETTINGS_KEY].newValue);applySettings();applyTheme()}});
  // 工具栏弹窗点「在当前网页启用」时，让非 OJ 站点也把悬浮球召唤出来
  chrome.runtime.onMessage.addListener(m=>{if(m&&m.type==='OJ_SUMMON'){settings.visible=true;applySettings();saveSettings()}});
  window.addEventListener('resize',()=>{if(!settings.visible)return;const r=fab.getBoundingClientRect();if(r.right>window.innerWidth||r.bottom>window.innerHeight||r.left<0||r.top<0){fab.style.left=Math.max(0,Math.min(window.innerWidth-56,r.left))+'px';fab.style.top=Math.max(0,Math.min(window.innerHeight-56,r.top))+'px';fab.style.bottom='auto'}});
  fab.onclick=e=>{if(e.shiftKey)return;if(fabMoved){fabMoved=false;return}const wasOpen=drawer.classList.contains('ojh-open'); if(wasOpen){drawer.classList.remove('ojh-open')} else {applyOpen(); refetch(); checkUpdate()}};
  // ===== OJ 按钮可拖动（位置自动保存，Alt+Shift+R 复位）=====
  const FAB_POS_KEY='ojh_fab_pos_v1';
  storage.get(FAB_POS_KEY).then(p=>{if(p&&typeof p.x==='number'&&isFinite(p.x)){const x=Math.max(0,Math.min(window.innerWidth-56,p.x));const y=Math.max(0,Math.min(window.innerHeight-56,p.y));fab.style.left=x+'px';fab.style.top=y+'px';fab.style.bottom='auto'}}).catch(()=>{});
  let fabDrag=null,fabMoved=false;
  fab.addEventListener('pointerdown',e=>{fabDrag={mx:e.clientX,my:e.clientY,x:fab.getBoundingClientRect().left,y:fab.getBoundingClientRect().top};fab.setPointerCapture(e.pointerId)});
  fab.addEventListener('pointermove',e=>{
    if(!fabDrag)return;
    const dx=e.clientX-fabDrag.mx,dy=e.clientY-fabDrag.my;
    if(!fabMoved&&Math.abs(dx)+Math.abs(dy)<6)return;
    fabMoved=true;
    const x=Math.max(0,Math.min(window.innerWidth-fab.offsetWidth,fabDrag.x+dx));
    const y=Math.max(0,Math.min(window.innerHeight-fab.offsetHeight,fabDrag.y+dy));
    fab.style.left=x+'px';fab.style.top=y+'px';fab.style.bottom='auto';
  });
  fab.addEventListener('pointerup',()=>{if(fabDrag&&fabMoved)storage.set(FAB_POS_KEY,{x:parseFloat(fab.style.left)||0,y:parseFloat(fab.style.top)||0}).catch(()=>{});fabDrag=null});
  drawer.querySelectorAll('.ojh-tab').forEach(t=>{t.onclick=()=>{drawer.querySelectorAll('.ojh-tab').forEach(x=>x.classList.remove('active'));drawer.querySelectorAll('.ojh-pane').forEach(x=>x.classList.remove('active'));t.classList.add('active');$('#ojh-pane-'+t.dataset.pane).classList.add('active');if(t.dataset.pane==='hist')renderHist()}});
  $('#ojh-hq').oninput=renderHist;
  $('#ojh-ch').onclick=async ()=>{if(confirm('清空全部历史？')){await chrome.storage.local.remove(HISTORY_KEY);renderHist()}};
  async function renderHist(){let list=await loadH();if(!Array.isArray(list))list=[];const q=$('#ojh-hq').value.trim().toLowerCase();const f=q?list.filter(h=>(h.title||'').toLowerCase().includes(q)||(h.result||'').toLowerCase().includes(q)):list;const c=$('#ojh-histlist');if(!f.length){c.innerHTML='<div style="text-align:center;color:#94a3b8;padding:20px;font-size:12px">暂无历史</div>';return}c.innerHTML=f.map(h=>{const p=esc((h.result||'').slice(0,100).replace(/[`*_#-]/g,'').replace(/\n/g,' '));const d=new Date(h.time);const ts=(d.getMonth()+1)+'/'+d.getDate()+' '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');return `<div class="ojh-hist" data-id="${h.id}"><div class="ojh-hist-t">${esc((h.title||'(无标题)').slice(0,30))}</div><div class="ojh-hist-m">${ts} · ${p.slice(0,50)}</div></div>`}).join('');c.querySelectorAll('.ojh-hist').forEach(el=>{el.onclick=()=>{const h=list.find(x=>x.id===el.dataset.id);if(!h)return;title.value=h.title||'';lang.value=h.language||'C++17';mode.value=h.mode||'study';problem.value=h.problem||'';window.__ojhCur={title:h.title,language:h.language,mode:h.mode,problem:h.problem};result.innerHTML=renderMd(h.result||'');drawer.querySelector('[data-pane="gen"]').click()}})}

  function renderMd(md){const lines=md.replace(/\r\n?/g,'\n').split('\n');let out='';let inCode=false,buf=[],inList=false,lt='';const cl=()=>{if(inList){out+='</'+lt+'>';inList=false}};const cc=()=>{if(!inCode)return;out+='<div style="position:relative"><button class="ojh-cp" data-code="'+encodeURIComponent(buf.join('\n'))+'" style="position:absolute;top:6px;right:6px;background:#334155;color:#fff;border:none;border-radius:4px;padding:2px 8px;font-size:11px;cursor:pointer">复制</button><pre style="background:#1e293b;color:#e2e8f0;padding:10px;border-radius:6px;overflow-x:auto;font-size:12px;margin:6px 0"><code>'+esc(buf.join('\n'))+'</code></pre></div>';inCode=false;buf=[]};lines.forEach(ln=>{if(ln.startsWith('```')){cl();if(!inCode){inCode=true;buf=[]}else cc();return}if(inCode){buf.push(ln);return}if(/^\d+\.\s+/.test(ln)){if(!inList||lt!=='ol'){cl();out+='<ol>';inList=true;lt='ol'}out+='<li>'+inline(esc(ln.replace(/^\d+\.\s+/,'')))+'</li>';return}if(/^[-*]\s+/.test(ln)){if(!inList||lt!=='ul'){cl();out+='<ul>';inList=true;lt='ul'}out+='<li>'+inline(esc(ln.replace(/^[-*]\s+/,'')))+'</li>';return}cl();if(ln.startsWith('#')){const m=ln.match(/^(#{1,3})\s+(.+)/);const l=m?m[1].length:1;const tx2=m?m[2]:ln.replace(/^#+\s*/,'');out+='<h'+l+' style="margin:12px 0 6px;font-size:'+(18-l*2)+'px">'+esc(tx2)+'</h'+l+'>';return}if(ln.trim()==='')return;out+='<p style="margin:4px 0">'+inline(esc(ln))+'</p>'});cc();cl();return out}
  function inline(s){return s.replace(/`([^`]+)`/g,'<code style="background:#f1f5f9;padding:1px 4px;border-radius:3px;font-family:monospace;font-size:11px">$1</code>').replace(/\*\*([^*]+)\*\*/g,'<b>$1</b>')}

    /* ==== 拖动 + 缩放 + 持久化 ==== */
  const STORAGE_KEY = 'ojh_pos_v1';
  async function loadPos(){try{return await storage.get(STORAGE_KEY)||null}catch(_){return null}}
  async function savePos(pos){try{await storage.set(STORAGE_KEY, pos)}catch(_){}}

  // 打开时：如果有保存的位置就用保存位置，否则保持从左边滑出
  function applyOpen(){
    drawer.classList.remove('ojh-open'); void drawer.offsetHeight;
    drawer.classList.add('ojh-open','from-left');
    loadPos().then(pos=>{
      if(!pos) return;
      if(pos.x!==undefined){drawer.style.setProperty('--ojh-x', pos.x+'px')}
      if(pos.y!==undefined){drawer.style.setProperty('--ojh-y', pos.y+'px')}
      if(pos.w) drawer.style.width = pos.w+'px';
      if(pos.h) drawer.style.height = pos.h+'px';
      drawer.classList.remove('from-left');
    });
  }

  let dragState=null;
  const hdDrag=drawer.querySelector('.ojh-hd'); if(hdDrag) hdDrag.addEventListener('pointerdown', e=>{
    if(e.target.closest('#ojh-close')) return;
    if(e.detail===2){ // 双击标题栏 = 最小化/还原
      if(drawer.classList.contains('ojh-minimized')){drawer.classList.remove('ojh-minimized');savePos({x:parseFloat(drawer.style.getPropertyValue('--ojh-x'))||0,y:parseFloat(drawer.style.getPropertyValue('--ojh-y'))||0,w:drawer.offsetWidth,h:drawer.offsetHeight})}
      else{drawer.classList.add('ojh-minimized');const y=parseFloat(drawer.style.getPropertyValue('--ojh-y'))||0;drawer.style.setProperty('--ojh-miny', Math.min(y, window.innerHeight-40)+'px');savePos({x:parseFloat(drawer.style.getPropertyValue('--ojh-x'))||0,y:y,w:drawer.offsetWidth,h:40})}
      return;
    }
    const r=drawer.getBoundingClientRect();
    const tx=parseFloat(drawer.style.getPropertyValue('--ojh-x'))||0;
    const ty=parseFloat(drawer.style.getPropertyValue('--ojh-y'))||0;
    dragState={type:'drag', mx:e.clientX, my:e.clientY, tx, ty, rect:r};
    drawer.style.transition='none';
    e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId);
  });

  let resizeState=null;
  const rs=drawer.querySelector('#ojh-resize'); if(rs) rs.addEventListener('pointerdown', e=>{
    const r=drawer.getBoundingClientRect();
    resizeState={type:'resize', mx:e.clientX, my:e.clientY, w:r.width, h:r.height};
    drawer.style.transition='none';
    e.preventDefault(); e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId);
  });

  document.addEventListener('pointermove', e=>{
    if(dragState){
      const dx=e.clientX-dragState.mx, dy=e.clientY-dragState.my;
      let x=dragState.tx+dx, y=dragState.ty+dy;
      // 夹边界：不能出屏幕
      const r=drawer.getBoundingClientRect();
      const w=Math.max(320, r.width), h=Math.max(300, r.height);
      x=Math.max(-w+60, Math.min(window.innerWidth-30, x));
      y=Math.max(0, Math.min(window.innerHeight-30, y));
      drawer.style.setProperty('--ojh-x', x+'px');
      drawer.style.setProperty('--ojh-y', y+'px');
    }
    if(resizeState){
      const dx=e.clientX-resizeState.mx, dy=e.clientY-resizeState.my;
      const w=Math.max(320, Math.min(window.innerWidth, resizeState.w+dx));
      const h=Math.max(300, Math.min(window.innerHeight, resizeState.h+dy));
      drawer.style.width=w+'px';
      drawer.style.height=h+'px';
    }
  });

  document.addEventListener('pointerup', ()=>{
    if(dragState||resizeState){
      savePos({
        x:parseFloat(drawer.style.getPropertyValue('--ojh-x'))||0,
        y:parseFloat(drawer.style.getPropertyValue('--ojh-y'))||0,
        w:drawer.offsetWidth,
        h:drawer.offsetHeight
      });
      dragState=null; resizeState=null;
    }
  });

  function matchHotkey(e){return combo(e,settings.hotkey)}
  // 统一键盘事件分发：4 个快捷键用同一套 dispatch，绑到 document 和 window 双保险
  function topDispatch(e){
    if(e.__ojhHandled)return;         // document / window 两处都绑了，同一事件只处理一次
    e.__ojhHandled=true;
    if(window.__ojhCapturing)return;   // 正在设置快捷键时不要把按键当成动作
    if(e.repeat)return;
    const rhk=settings.resetHotkey;
    if(rhk&&rhk.key!=='none'&&combo(e,rhk)){e.preventDefault();resetFab();return}
    if(matchHotkey(e)){e.preventDefault();applyOpen();refetch();$('#ojh-auto').click();return}
    const chk=settings.copyHotkey;
    if(chk&&chk.key!=='none'&&combo(e,chk)){
      e.preventDefault();
      if(drawer.classList.contains('ojh-open')){
        const t=answer.value.trim();
        if(!t){showToast('还没有可复制的内容');return}
        const processed=postProcess(t,{language:settings.language||'C++17',problem:''});
        const code=extractCodeBlock(processed);
        copyText(code);
        showToast('已复制代码到剪贴板');
        return;
      }
      if(window.__ojhBusy){showToast('正在生成中，请稍候');return}
      refetch();
      const p={title:title.value.trim(),language:lang.value,mode:mode.value,problem:problem.value.trim()};
      if(p.problem.length<20){showToast('没抓到题面，请手动粘贴题目后再按 '+hkTextOf(chk));return}
      window.__ojhBusy=true;showToast('正在静默生成…');
      (async()=>{
        try{
          const d=await new Promise((res,rej)=>{
            try{chrome.runtime.sendMessage({type:'OJ_CHAT',payload:p},r=>{const le=chrome.runtime.lastError;if(le)rej(new Error(le.message));else res(r||{});});}catch(err){rej(err);}
          });
          if(!d.ok)throw new Error(d.error||'未知错误');
          const fixedAnswer=postProcess(d.answer,p);
          const code=extractCodeBlock(fixedAnswer);
          await copyText(code);
          showToast('代码已复制到剪贴板');
        }catch(err){showToast('生成失败：'+err.message.slice(0,30))}
        finally{window.__ojhBusy=false}
      })();
      return;
    }
    const thk=settings.toggleHotkey;
    if(thk&&thk.key!=='none'&&combo(e,thk)){e.preventDefault();toggleFab();return}
    // Alt+V：强制粘贴——绕过网站粘贴检测，直接把最近复制的代码注入焦点编辑器
    if(e.altKey&&!e.ctrlKey&&!e.shiftKey&&(e.key||'').toLowerCase()==='v'){
      e.preventDefault();forcePaste();return
    }
    // 按的是默认键、但该动作已被改到别的键：给出提示，避免"按了没反应"
    if(e.altKey&&!e.ctrlKey&&!e.shiftKey){
      const k=(e.key||'').toLowerCase();
      const DEF={g:['hotkey','抓题生成'],c:['copyHotkey','静默复制'],s:['toggleHotkey','显隐悬浮球']};
      const d=DEF[k];
      if(d){
        const cur=settings[d[0]];
        if(cur&&cur.key!=='none'&&hkTextOf(cur)!==('Alt+'+k.toUpperCase())){
          const now=Date.now();
          if(!window.__ojhHintAt||now-window.__ojhHintAt>4000){
            window.__ojhHintAt=now;
            showToast('「'+d[1]+'」的快捷键已改成 '+hkTextOf(cur)+'，右键悬浮球 → 快捷键设置 可改回');
          }
        }
      }
    }
  }
  // document_start 时 content script 就运行，绑在网站脚本之前，stopImmediatePropagation 拦不住
  document.addEventListener('keydown',topDispatch,true);
  window.addEventListener('keydown',topDispatch,true);
  fab.ondblclick=e=>{showToast('复位快捷键：'+hkLabel('resetHotkey')+'（右键悬浮球可修改）')};
  drawer.addEventListener('click',e=>{const b=e.target.closest('.ojh-cp');if(b)copyText(decodeURIComponent(b.dataset.code))});

  if(isOJ){const pill=document.createElement('div');pill.className='ojh-pill';pill.textContent='OJ 注入 OK';document.documentElement.appendChild(pill);setTimeout(()=>pill.remove(),3000);}
  // 根据用户配置的 API 更新标签（默认"AI 返回的回答"）
  (async ()=>{
    try{
      const cfg = await chrome.storage.local.get(['model','baseUrl']);
      const lbls = document.querySelectorAll('label');
      for(const l of lbls){
        if(l.textContent.includes('AI 返回的回答')){
          l.textContent = cfg.model ? (cfg.model + ' 返回的回答') : 'AI 返回的回答';
          break;
        }
      }
    }catch(_){}
  })();
    console.log('[OJ] 注入成功。点击左下角 OJ 按钮或按 Alt+G。');
  showToast('OJ 助手已就绪，按 Alt+G 使用');

  window.addEventListener('resize', ()=>{
    const r=drawer.getBoundingClientRect();
    let x=parseFloat(drawer.style.getPropertyValue('--ojh-x'))||0;
    let y=parseFloat(drawer.style.getPropertyValue('--ojh-y'))||0;
    const w=drawer.offsetWidth, h=drawer.offsetHeight;
    if(r.right>window.innerWidth) x=window.innerWidth-w;
    if(r.bottom>window.innerHeight) y=window.innerHeight-h;
    if(r.left<0) x=-Math.min(30, w);
    if(r.top<0) y=0;
    if(x!==parseFloat(drawer.style.getPropertyValue('--ojh-x'))||y!==parseFloat(drawer.style.getPropertyValue('--ojh-y'))){
      drawer.style.setProperty('--ojh-x', x+'px');
      drawer.style.setProperty('--ojh-y', y+'px');
      savePos({x,y,w,h});
    }
  });

  // === 顶层 frame：接收 iframe 子 frame 转发 + 扩展 commands API 的快捷键 ===
  const fire=(action)=>{
    try{
      if(action==='generate'){applyOpen();refetch();$('#ojh-auto').click()}
      else if(action==='toggle'){toggleFab()}
      else if(action==='reset'){resetFab()}
      else if(action==='getlast'){
        // 子 frame 请求最近复制的代码（用于子 frame 里的 Alt+V 注入）
        try{window.postMessage({type:'__ojh_last',text:__ojhLastCopied||''},'*')}catch(_){}
      }
      else if(action==='pasteforce'){forcePaste()}
      else if(action==='copysilent'){
        if(drawer.classList.contains('ojh-open')){
          const t=answer.value.trim();
          if(!t){showToast('还没有可复制的内容');return}
          const processed=postProcess(t,{language:settings.language||'C++17',problem:''});
          const code=extractCodeBlock(processed);
          copyText(code);
          showToast('已复制代码到剪贴板');
          return;
        }
        if(window.__ojhBusy){showToast('正在生成中，请稍候');return}
        refetch();
        const p={title:title.value.trim(),language:lang.value,mode:mode.value,problem:problem.value.trim()};
        if(p.problem.length<20){showToast('没抓到题面，请手动粘贴题目后再按 '+hkTextOf(settings.copyHotkey));return}
        window.__ojhBusy=true;showToast('正在静默生成…');
        (async()=>{
          try{
            const d=await new Promise((res,rej)=>{
              try{chrome.runtime.sendMessage({type:'OJ_CHAT',payload:p},r=>{const le=chrome.runtime.lastError;if(le)rej(new Error(le.message));else res(r||{});});}catch(err){rej(err);}
            });
            if(!d.ok)throw new Error(d.error||'未知错误');
            const fixedAnswer=postProcess(d.answer,p);
            const code=extractCodeBlock(fixedAnswer);
            await copyText(code);
            showToast('代码已复制到剪贴板');
          }catch(err){showToast('生成失败：'+err.message.slice(0,30))}
          finally{window.__ojhBusy=false}
        })();
      }
    }catch(e){console.error('[OJ] action error',e)}
  };
  // 接收 iframe 子 frame postMessage 转发
  window.addEventListener('message',ev=>{
    if(ev.source===window)return;
    if(ev.data&&ev.data.type==='__ojh_hotkey'){fire(ev.data.action)}
    if(ev.data&&ev.data.type==='__ojh_inject_done'){
      showToast(ev.data.ok?'已注入编辑器（绕过粘贴检测）':'注入失败：请先点一下代码编辑器再按 Alt+V');
    }
  });
  // 接收 background 消息：__ojh_cmds_action = 扩展级快捷键；__ojh_ping = 热重载探活
  try{
    chrome.runtime.onMessage.addListener((msg,sender,sendResponse)=>{
      if(msg&&msg.type==='__ojh_ping'){try{sendResponse({ok:true})}catch(_){};return true}
      if(msg&&msg.type==='__ojh_cmds_action'&&sender&&sender.tab){fire(msg.action)}
    });
  }catch(_){}

  // === requestFullscreen 全屏元素也绑定 keydown ===
  // 有些网站用 requestFullscreen() 让 iframe 全屏，键盘事件只发给全屏元素
  // 再给 window 也绑一份，双重保险
  function rebindFullscreen(){
    const fe=document.fullscreenElement;
    if(!fe)return;
    if(window.__ojhFsEl){try{window.__ojhFsEl.removeEventListener('keydown',window.__ojhFsKd,true)}catch(_){}}
    function fsKd(e){topDispatch(e)} // 直接复用 topDispatch，逻辑完全一致
    fe.addEventListener('keydown',fsKd,true);
    window.__ojhFsEl=fe; window.__ojhFsKd=fsKd;
  }
  document.addEventListener('fullscreenchange',rebindFullscreen);
  // 初始尝试 + 300ms/800ms/1500ms 再试 —— 网站的全屏初始化可能晚于 content script
  setTimeout(rebindFullscreen,300);
  setTimeout(rebindFullscreen,800);
  setTimeout(rebindFullscreen,1500);
  // 再用 setInterval 兜底，持续尝试 10 秒后停（有些网站切题后才进入全屏）
  const _fsInterval=setInterval(()=>{rebindFullscreen()},2000);
  setTimeout(()=>clearInterval(_fsInterval),12000);
})();
