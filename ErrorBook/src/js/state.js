(function () {
  'use strict';

  const Icons = {
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M12 3.4l2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17.3 6.6 20.2l1-6.1-4.4-4.3 6.1-.9z"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10z"/><path d="M13.5 5.5l3 3"/></svg>',
    pen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l1-4 11-11a2.2 2.2 0 0 1 3.1 3.1L8 19z"/><path d="M13.4 5.6l3 3"/><path d="M4 20l4-1"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l5-4 4 3 3-2 4 3"/></svg>',
    formula: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M18 5h-6l-3 7 3 7h6"/><path d="M8 12h9"/></svg>',
    color: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a9 9 0 1 0 0 18h1.5a2 2 0 0 0 0-4H13a2 2 0 0 1 0-4h4.5A3.5 3.5 0 0 0 21 9.5 9 9 0 0 0 12 3z"/><circle cx="7.5" cy="10" r="1" fill="currentColor" stroke="none"/><circle cx="11" cy="6.8" r="1" fill="currentColor" stroke="none"/><circle cx="15.5" cy="7.4" r="1" fill="currentColor" stroke="none"/></svg>',
    note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h14v11l-5 5H5z"/><path d="M14 20v-5h5M8 8h8M8 11.5h5"/></svg>',
    answer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16v11H8l-4 4z"/><path d="M8 9h8M8 12h5"/></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="2.6"/></svg>',
    eyeOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18"/><path d="M10.6 6.2A10.7 10.7 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-3 3.6M6.1 6.4A17.6 17.6 0 0 0 2.5 12s3.5 6 9.5 6c1.5 0 2.8-.4 4-1"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 14.5l5-5"/><path d="M7.8 17.8l-1.4 1.4a3.4 3.4 0 0 1-4.8-4.8l3.2-3.2a3.4 3.4 0 0 1 4.8 0"/><path d="M16.2 6.2l1.4-1.4a3.4 3.4 0 1 1 4.8 4.8l-3.2 3.2a3.4 3.4 0 0 1-4.8 0"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>',
    calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/></svg>',
    down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
    right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>',
    arrowUp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
    arrowDown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
    target: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.4"/></svg>',
    book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19V6.5A2.5 2.5 0 0 1 6.5 4H20v13H6.5A2.5 2.5 0 0 0 4 19z"/><path d="M4 19a2 2 0 0 0 2 2h14"/></svg>',
    shuffle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h3l10 10h3M4 17h3L17 7h3"/><path d="M18 4l3 3-3 3M18 14l3 3-3 3"/></svg>',
    repeat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 10l5 5 5-5M4 20h16"/></svg>',
    print: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M7 8V3h10v5"/><rect x="4" y="8" width="16" height="8" rx="2"/><path d="M7 14h10v7H7z"/></svg>',
    settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2.1-1.2L14 3h-4l-.4 2.6a7 7 0 0 0-2.1 1.2l-2.4-1-2 3.4 2 1.6A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2.1 1.2L10 21h4l.4-2.6a7 7 0 0 0 2.1-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z"/></svg>',
    folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 6.5h6l2 2h9v10a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 2.5 18.5z"/></svg>',
    spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8"/></svg>'
  };

  const CHAPTERS = {
    gs: ['函数与极限', '导数与微分', '微分中值定理', '不定积分', '定积分', '微分方程', '多元函数', '无穷级数'],
    xd: ['行列式', '矩阵', '向量与线性方程组', '特征值与特征向量', '二次型', '线性空间']
  };

  const DEFAULT_SETTINGS = {
    theme: 'mint',
    subTheme: { mint: 'mint-geo', dark: 'dark-grave', medieval: 'medieval-steam', cyber: 'cyber-neon' },
    acrylic: false,
    starColor: 'theme',
    animation: 'full',
    starPin: true,
    dockWidth: 420,
    sidebarCollapsed: false,
    activeNotebook: 'gs',
    lastPage: 'list',
    localAI: {
      enabled: true,
      model: 'qwen2.5vl:7b'
    }
  };

  function uid(prefix) {
    return `${prefix || 'id'}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const OP_LIMIT_CHARS = '∫∬∭∮∑∏∐ΣΠ';
  const INTEGRAL_OPS = '∫∬∭∮';
  const STACK_OPS = '∑∏∐ΣΠ';

  function nextMeaningfulSibling(node) {
    let next = node.nextSibling;
    while (next && next.nodeType === 3 && !next.nodeValue.trim()) next = next.nextSibling;
    return next;
  }

  function formatOperatorLimits(root) {
    // 把 ∫/∑ 等大运算符后面的上、下标改成上下限排版：
    // 积分上下限在符号右侧上下对齐，求和/连乘上下限在符号正上方和正下方
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    while (walker.nextNode()) textNodes.push(walker.currentNode);
    textNodes.forEach((textNode) => {
      if (!textNode.nodeValue || !root.contains(textNode)) return;
      const parentEl = textNode.parentElement;
      if (parentEl && parentEl.closest('.op-limits, sub, sup')) return;
      const value = textNode.nodeValue;
      const match = value.match(new RegExp('([' + OP_LIMIT_CHARS + '])(\\s*)$'));
      if (!match) return;
      const opChar = match[1];
      const first = nextMeaningfulSibling(textNode);
      if (!first || (first.tagName !== 'SUB' && first.tagName !== 'SUP')) return;
      let sub = null;
      let sup = null;
      const second = nextMeaningfulSibling(first);
      if (second && (second.tagName === 'SUB' || second.tagName === 'SUP') && second.tagName !== first.tagName) {
        sub = first.tagName === 'SUB' ? first : second;
        sup = first.tagName === 'SUP' ? first : second;
      } else if (STACK_OPS.includes(opChar)) {
        if (first.tagName === 'SUB') sub = first;
        else sup = first;
      }
      if (INTEGRAL_OPS.includes(opChar) && (!sub || !sup)) return;
      if (!sub && !sup) return;
      const op = document.createElement('span');
      op.className = 'op';
      op.textContent = opChar;
      textNode.nodeValue = value.slice(0, match.index);
      textNode.parentNode.insertBefore(op, textNode.nextSibling);
      if (!textNode.nodeValue) textNode.remove();
      const wrapper = document.createElement('span');
      wrapper.className = 'op-limits ' + (INTEGRAL_OPS.includes(opChar) ? 'op-limits-int' : 'op-limits-stack');
      const parent = op.parentNode;
      parent.insertBefore(wrapper, op);
      if (INTEGRAL_OPS.includes(opChar)) {
        const lims = document.createElement('span');
        lims.className = 'lims';
        if (sup) lims.appendChild(sup);
        if (sub) lims.appendChild(sub);
        wrapper.appendChild(op);
        wrapper.appendChild(lims);
      } else {
        if (sup) wrapper.appendChild(sup);
        wrapper.appendChild(op);
        if (sub) wrapper.appendChild(sub);
      }
    });
  }

  function sanitizeHtml(html) {
    const tpl = document.createElement('template');
    tpl.innerHTML = String(html || '');
    tpl.content.querySelectorAll('script,style,iframe,object,embed,link,meta').forEach((node) => node.remove());
    tpl.content.querySelectorAll('*').forEach((el) => {
      Array.from(el.attributes).forEach((attr) => {
        const name = attr.name.toLowerCase();
        if (name.startsWith('on')) el.removeAttribute(attr.name);
        if ((name === 'href' || name === 'src') && /^\s*javascript:/i.test(attr.value)) el.removeAttribute(attr.name);
      });
    });
    if (/[∫∬∭∮∑∏∐ΣΠ]/.test(tpl.innerHTML)) formatOperatorLimits(tpl.content);
    return tpl.innerHTML;
  }

  function stripHtml(html) {
    const div = document.createElement('div');
    div.innerHTML = String(html || '');
    return (div.textContent || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function truncate(text, max) {
    const value = String(text || '');
    return value.length > max ? `${value.slice(0, max)}…` : value;
  }

  function todayStr() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  function isDateStr(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false;
    const [y, m, d] = value.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
  }

  function formatDateCN(value) {
    if (!isDateStr(value)) return value || '';
    const [y, m, d] = value.split('-');
    return `${y}年${Number(m)}月${Number(d)}日`;
  }

  function normalizeSolutions(rawSolutions, legacyAnswer) {
    const list = Array.isArray(rawSolutions) ? rawSolutions : [];
    const out = list.map((solution, index) => {
      const subAnswers = {};
      if (solution && solution.subAnswers && typeof solution.subAnswers === 'object') {
        Object.keys(solution.subAnswers).forEach((key) => {
          subAnswers[key] = sanitizeHtml(solution.subAnswers[key] || '');
        });
      }
      return {
        id: solution && solution.id ? solution.id : uid('sol'),
        title: String((solution && solution.title) || `解法${index + 1}`),
        html: sanitizeHtml((solution && solution.html) || ''),
        subAnswers,
        generalNote: sanitizeHtml((solution && solution.generalNote) || '')
      };
    });
    if (!out.length) {
      out.push({
        id: uid('sol'),
        title: '解法1',
        html: sanitizeHtml(legacyAnswer || ''),
        subAnswers: {},
        generalNote: ''
      });
    } else if (out.length === 1 && !stripHtml(out[0].html) && legacyAnswer && stripHtml(legacyAnswer)) {
      out[0].html = sanitizeHtml(legacyAnswer);
    }
    const used = new Set();
    out.forEach((solution, index) => {
      if (used.has(solution.id)) solution.id = uid('sol');
      used.add(solution.id);
      if (!solution.title) solution.title = `解法${index + 1}`;
    });
    return out;
  }

  function normalizeLineNotes(list, defaultSolutionId, validSolutionIds) {
    return (Array.isArray(list) ? list : []).map((note) => {
      let solutionId = note.solutionId || defaultSolutionId;
      if (validSolutionIds && !validSolutionIds.has(solutionId)) solutionId = defaultSolutionId;
      return {
        id: note.id || uid('ln'),
        solutionId,
        subId: String(note.subId || ''),
        lineIndex: Number.isFinite(note.lineIndex) ? note.lineIndex : 0,
        lineText: String(note.lineText || ''),
        position: note.position === 'above' ? 'above' : 'below',
        html: sanitizeHtml(note.html || ''),
        createdAt: note.createdAt || Date.now()
      };
    });
  }

  function normalizeQuestion(raw) {
    const q = raw && typeof raw === 'object' ? raw : {};
    const options = (Array.isArray(q.options) ? q.options : []).map((item, index) => ({
      id: item.id || uid('opt'),
      label: item.label || String.fromCharCode(65 + index),
      html: sanitizeHtml(item.html || ''),
      starred: !!item.starred,
      meaLinks: Array.isArray(item.meaLinks) ? item.meaLinks.slice() : []
    }));
    const subs = (Array.isArray(q.subs) ? q.subs : []).map((item, index) => ({
      id: item.id || uid('sub'),
      label: item.label || `(${index + 1})`,
      html: sanitizeHtml(item.html || ''),
      starred: !!item.starred,
      meaLinks: Array.isArray(item.meaLinks) ? item.meaLinks.slice() : []
    }));
    const notes = q.notes && typeof q.notes === 'object' ? q.notes : {};
    const solutions = normalizeSolutions(q.solutions, q.answer);
    const solutionIds = new Set(solutions.map((solution) => solution.id));
    const legacyGeneral = sanitizeHtml(notes.general || '');
    if (stripHtml(legacyGeneral) && solutions.length && !stripHtml(solutions[0].generalNote)) {
      solutions[0].generalNote = legacyGeneral;
    }
    const chapters = Array.from(new Set(
      (Array.isArray(q.chapters) ? q.chapters : (q.chapter ? [q.chapter] : []))
        .map((value) => String(value || '').trim())
        .filter(Boolean)
    ));
    return {
      id: q.id || uid('q'),
      globalNo: Number.isFinite(q.globalNo) && q.globalNo > 0 ? q.globalNo : 0,
      date: isDateStr(q.date) ? q.date : todayStr(),
      seq: Number.isFinite(q.seq) && q.seq > 0 ? q.seq : 1,
      seqManual: !!q.seqManual,
      chapters,
      type: q.type === 'choice' ? 'choice' : 'normal',
      stem: sanitizeHtml(q.stem || ''),
      solutions,
      stemImages: Array.isArray(q.stemImages) ? q.stemImages.slice() : [],
      answerImages: Array.isArray(q.answerImages) ? q.answerImages.slice() : [],
      options,
      subs,
      meaLinks: Array.isArray(q.meaLinks) ? q.meaLinks.slice() : [],
      related: Array.isArray(q.related) ? q.related.slice() : [],
      starred: !!q.starred,
      notes: {
        general: '',
        lineNotes: normalizeLineNotes(notes.lineNotes, solutions[0].id, solutionIds)
      },
      createdAt: q.createdAt || Date.now(),
      updatedAt: q.updatedAt || Date.now()
    };
  }

  function normalizeMea(raw) {
    const item = raw && typeof raw === 'object' ? raw : {};
    return {
      id: item.id || uid('mea'),
      number: Number.isFinite(item.number) && item.number > 0 ? item.number : 0,
      repeatIndex: Number.isInteger(item.repeatIndex) && item.repeatIndex > 0 ? item.repeatIndex : 1,
      content: sanitizeHtml(item.content || ''),
      links: Array.isArray(item.links) ? item.links.map((x) => (typeof x === 'string' ? x : x && x.id)).filter(Boolean) : [],
      createdAt: item.createdAt || Date.now(),
      updatedAt: item.updatedAt || Date.now()
    };
  }

  function normalizeTrashItem(raw) {
    const item = raw && typeof raw === 'object' ? raw : {};
    if (item.type !== 'question' && item.type !== 'mea') return null;
    const data = item.data || (item.type === 'question' ? item.question : item.mea);
    if (!data || typeof data !== 'object') return null;
    return {
      id: item.id || uid('trash'),
      type: item.type,
      bookId: item.bookId === 'xd' ? 'xd' : 'gs',
      deletedAt: Number(item.deletedAt) || Date.now(),
      data: item.type === 'question' ? normalizeQuestion(data) : normalizeMea(data),
      refs: Array.isArray(item.refs) ? item.refs.filter((ref) => ref && ref.qid).map((ref) => ({
        qid: ref.qid,
        target: ref.target || 'root',
        targetId: ref.targetId || ''
      })) : []
    };
  }

  function ensureNumbers(items, key) {
    const used = new Set();
    let max = 0;
    items.forEach((item) => {
      const value = Number(item[key]);
      if (Number.isInteger(value) && value > 0 && !used.has(value)) {
        used.add(value);
        max = Math.max(max, value);
      } else {
        item[key] = 0;
      }
    });
    let next = max + 1;
    items.forEach((item) => {
      if (item[key]) return;
      while (used.has(next)) next += 1;
      item[key] = next;
      used.add(next);
      next += 1;
    });
  }

  function ensureMeaNumbers(items) {
    // MEA 允许同一个编号存在多条记录（重复犯错），用 repeatIndex 区分第几次
    let max = 0;
    items.forEach((item) => {
      const value = Number(item.number);
      if (Number.isInteger(value) && value > 0) max = Math.max(max, value);
    });
    let next = max + 1;
    const used = new Map();
    items.forEach((item) => {
      const value = Number(item.number);
      if (Number.isInteger(value) && value > 0) {
        item.number = value;
      } else {
        item.number = next;
        next += 1;
      }
      if (!used.has(item.number)) used.set(item.number, new Set());
      const indexes = used.get(item.number);
      let index = Number.isInteger(item.repeatIndex) && item.repeatIndex > 0 ? item.repeatIndex : 1;
      while (indexes.has(index)) index += 1;
      indexes.add(index);
      item.repeatIndex = index;
    });
  }

  function renumberQuestionsInBook(book) {
    // 删除中间题目后保持 Q 编号连续，避免出现 Q9 直接跳到 Q11
    const sorted = book.questions.slice().sort((a, b) => (Number(a.globalNo) || 0) - (Number(b.globalNo) || 0));
    sorted.forEach((q, index) => { q.globalNo = index + 1; });
  }

  function normalizeBooks(raw) {
    const books = raw && typeof raw === 'object' ? raw : {};
    const out = {};
    [['gs', '高数错题集', '高数'], ['xd', '线代错题集', '线代']].forEach(([id, name, short]) => {
      const b = books[id] || {};
      out[id] = {
        id,
        name: b.name || name,
        short: b.short || short,
        questions: (Array.isArray(b.questions) ? b.questions : []).map(normalizeQuestion),
        meas: (Array.isArray(b.meas) ? b.meas : []).map(normalizeMea)
      };
      ensureNumbers(out[id].questions, 'globalNo');
      renumberQuestionsInBook(out[id]);
      ensureMeaNumbers(out[id].meas);
    });
    return out;
  }

  const State = {
    Icons,
    CHAPTERS,
    settings: { ...DEFAULT_SETTINGS, subTheme: { ...DEFAULT_SETTINGS.subTheme } },
    books: normalizeBooks({}),
    trash: [],
    version: '',
    paths: {},
    activeBook: 'gs',
    page: 'list',
    currentQuestionId: null,
    answerSolutionId: null,
    answerSubId: null,
    noteSolutionId: null,
    editing: false,
    dock: null,
    filters: { status: 'all', sort: 'new', chapters: [], date: '', query: '' },
    reviewQuestionId: null,
    calendarMonth: null,
    searchQuery: '',
    searchScope: 'current',
    meaQuery: '',
    saveTimer: null,
    dirty: false,

    async init() {
      const data = await window.api.init();
      this.settings = {
        ...DEFAULT_SETTINGS,
        ...(data.settings || {}),
        subTheme: { ...DEFAULT_SETTINGS.subTheme, ...((data.settings || {}).subTheme || {}) },
        localAI: { ...DEFAULT_SETTINGS.localAI, ...((data.settings || {}).localAI || {}) }
      };
      this.books = normalizeBooks(data.books || {});
      this.trash = (Array.isArray(data.trash) ? data.trash : []).map(normalizeTrashItem).filter(Boolean);
      this.purgeExpiredTrash(false);
      this.reconcileMeaLinks();
      this.version = data.version || '1.0.0';
      this.paths = data.paths || {};
      this.activeBook = this.isBook(this.settings.activeNotebook) ? this.settings.activeNotebook : 'gs';
      this.calendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
      this.applyDomSettings();
      window.addEventListener('beforeunload', () => this.saveSync());
      return this;
    },

    isBook(id) {
      return id === 'gs' || id === 'xd';
    },

    book(id) {
      return this.books[id || this.activeBook] || this.books.gs;
    },

    questions(bookId) {
      return this.book(bookId).questions;
    },

    meas(bookId) {
      return this.book(bookId).meas;
    },

    bookOfQuestion(questionId) {
      for (const id of ['gs', 'xd']) {
        if (this.books[id].questions.some((q) => q.id === questionId)) return id;
      }
      return null;
    },

    bookOfMea(meaId) {
      for (const id of ['gs', 'xd']) {
        if (this.books[id].meas.some((m) => m.id === meaId)) return id;
      }
      return null;
    },

    findQuestion(questionId, bookId) {
      const list = bookId ? this.books[bookId].questions : this.questions();
      return list.find((q) => q.id === questionId) || null;
    },

    findMea(meaId, bookId) {
      const list = bookId ? this.books[bookId].meas : this.meas();
      return list.find((m) => m.id === meaId) || null;
    },

    currentQuestion() {
      return this.currentQuestionId ? this.findQuestion(this.currentQuestionId, this.activeBook) : null;
    },

    activeQuestion() {
      if (this.page === 'review' && this.reviewQuestionId) {
        return this.findQuestion(this.reviewQuestionId, this.activeBook);
      }
      return this.currentQuestion();
    },

    questionGlobalIndex(questionId, bookId) {
      const list = this.questions(bookId || this.activeBook);
      const q = list.find((item) => item.id === questionId);
      return q && q.globalNo ? q.globalNo : list.findIndex((item) => item.id === questionId) + 1;
    },

    meaNumber(meaId, bookId) {
      const list = this.meas(bookId || this.activeBook);
      const mea = list.find((item) => item.id === meaId);
      return mea && mea.number ? mea.number : list.findIndex((item) => item.id === meaId) + 1;
    },

    meaLabel(mea) {
      if (!mea) return 'M.?';
      const index = Number(mea.repeatIndex) || 1;
      return `M.${mea.number}${index > 1 ? `（${index}）` : ''}`;
    },

    meaLabelById(meaId, bookId) {
      return this.meaLabel(this.findMea(meaId, bookId));
    },

    nextQuestionNumber(bookId) {
      return this.questions(bookId).reduce((max, q) => Math.max(max, q.globalNo || 0), 0) + 1;
    },

    nextMeaNumber(bookId) {
      return this.meas(bookId).reduce((max, mea) => Math.max(max, mea.number || 0), 0) + 1;
    },

    findQuestionByNumber(number, bookId) {
      return this.questions(bookId).find((q) => q.globalNo === Number(number)) || null;
    },

    findQuestionByDateSeq(date, seq, bookId) {
      const targetDate = String(date || '');
      const targetSeq = Number(seq);
      return this.questions(bookId).find((q) => q.date === targetDate && Number(q.seq) === targetSeq) || null;
    },

    findMeaByNumber(number, bookId) {
      return this.meas(bookId)
        .filter((mea) => mea.number === Number(number))
        .sort((a, b) => (Number(a.repeatIndex) || 1) - (Number(b.repeatIndex) || 1))[0] || null;
    },

    nextSeq(date, excludeId) {
      const target = isDateStr(date) ? date : todayStr();
      const nums = this.questions()
        .filter((q) => q.date === target && q.id !== excludeId)
        .map((q) => Number(q.seq) || 0);
      return (nums.length ? Math.max(...nums) : 0) + 1;
    },

    createQuestion(payload) {
      const date = payload && isDateStr(payload.date) ? payload.date : todayStr();
      const seq = payload && Number.isFinite(payload.seq) && payload.seq > 0 ? payload.seq : this.nextSeq(date);
      const q = normalizeQuestion({
        id: uid('q'),
        globalNo: this.nextQuestionNumber(),
        date,
        seq,
        seqManual: !!(payload && payload.seqManual),
        createdAt: Date.now(),
        updatedAt: Date.now()
      });
      this.questions().push(q);
      this.save();
      return q;
    },

    deleteQuestion(questionId) {
      const book = this.book();
      const target = book.questions.find((q) => q.id === questionId);
      if (target) {
        this.trash.unshift({
          id: uid('trash'),
          type: 'question',
          bookId: book.id,
          deletedAt: Date.now(),
          data: JSON.parse(JSON.stringify(target)),
          refs: []
        });
        this.purgeExpiredTrash(false);
      }
      book.questions = book.questions.filter((q) => q.id !== questionId);
      book.questions.forEach((q) => {
        q.related = q.related.filter((id) => id !== questionId);
      });
      book.meas.forEach((m) => {
        m.links = m.links.filter((id) => id !== questionId);
      });
      if (this.currentQuestionId === questionId) this.currentQuestionId = null;
      if (this.reviewQuestionId === questionId) this.reviewQuestionId = null;
      this.renumberQuestions(book.id);
      this.save();
    },

    renumberQuestions(bookId) {
      renumberQuestionsInBook(this.book(bookId || this.activeBook));
    },

    createMea(bookId) {
      const actualBook = bookId || this.activeBook;
      const mea = normalizeMea({
        id: uid('mea'),
        number: this.nextMeaNumber(actualBook),
        repeatIndex: 1,
        createdAt: Date.now(),
        updatedAt: Date.now()
      });
      this.books[actualBook].meas.push(mea);
      this.save();
      return mea;
    },

    deleteMea(meaId, bookId) {
      const book = this.book(bookId);
      const target = book.meas.find((m) => m.id === meaId);
      if (target) {
        const refs = [];
        book.questions.forEach((q) => {
          if (q.meaLinks.includes(meaId)) refs.push({ qid: q.id, target: 'root' });
          q.options.forEach((o) => {
            if (o.meaLinks.includes(meaId)) refs.push({ qid: q.id, target: 'option', targetId: o.id });
          });
          q.subs.forEach((s) => {
            if (s.meaLinks.includes(meaId)) refs.push({ qid: q.id, target: 'sub', targetId: s.id });
          });
        });
        this.trash.unshift({
          id: uid('trash'),
          type: 'mea',
          bookId: book.id,
          deletedAt: Date.now(),
          data: JSON.parse(JSON.stringify(target)),
          refs
        });
        this.purgeExpiredTrash(false);
      }
      book.meas = book.meas.filter((m) => m.id !== meaId);
      book.questions.forEach((q) => {
        q.meaLinks = q.meaLinks.filter((id) => id !== meaId);
        q.options.forEach((o) => { o.meaLinks = o.meaLinks.filter((id) => id !== meaId); });
        q.subs.forEach((s) => { s.meaLinks = s.meaLinks.filter((id) => id !== meaId); });
      });
      this.save();
    },

    purgeExpiredTrash(doSave = true) {
      const cutoff = Date.now() - 14 * 24 * 60 * 60 * 1000;
      const before = this.trash.length;
      this.trash = this.trash.filter((item) => item.deletedAt >= cutoff);
      const removed = before - this.trash.length;
      if (removed && doSave) this.save();
      return removed;
    },

    restoreTrashItem(trashId) {
      const item = this.trash.find((entry) => entry.id === trashId);
      if (!item) return false;
      const book = this.book(item.bookId);
      if (item.type === 'question') {
        const q = normalizeQuestion(JSON.parse(JSON.stringify(item.data)));
        if (book.questions.some((old) => old.id === q.id)) q.id = uid('q');
        if (book.questions.some((old) => old.globalNo === q.globalNo)) {
          q.globalNo = Math.max(0, ...book.questions.map((old) => Number(old.globalNo) || 0)) + 1;
        }
        book.questions.push(q);
        this.syncAllMeaLinks(book.id);
      } else {
        const mea = normalizeMea(JSON.parse(JSON.stringify(item.data)));
        if (book.meas.some((old) => old.id === mea.id)) mea.id = uid('mea');
        const group = book.meas.filter((old) => old.number === mea.number);
        if (mea.repeatIndex > 1) {
          if (!group.length) {
            mea.repeatIndex = 1;
          } else if (group.some((old) => old.repeatIndex === mea.repeatIndex)) {
            mea.repeatIndex = group.reduce((max, old) => Math.max(max, Number(old.repeatIndex) || 1), 1) + 1;
          }
        } else if (group.length) {
          mea.number = this.nextMeaNumber(book.id);
        }
        book.meas.push(mea);
        item.refs.forEach((ref) => {
          const q = book.questions.find((old) => old.id === ref.qid);
          if (!q) return;
          if (ref.target === 'option') {
            const option = q.options.find((o) => o.id === ref.targetId);
            if (option && !option.meaLinks.includes(mea.id)) option.meaLinks.push(mea.id);
          } else if (ref.target === 'sub') {
            const sub = q.subs.find((s) => s.id === ref.targetId);
            if (sub && !sub.meaLinks.includes(mea.id)) sub.meaLinks.push(mea.id);
          } else if (!q.meaLinks.includes(mea.id)) {
            q.meaLinks.push(mea.id);
          }
        });
        this.syncMeaLinks(book.id, mea.id);
      }
      this.trash = this.trash.filter((entry) => entry.id !== trashId);
      this.save();
      return true;
    },

    purgeTrashItem(trashId) {
      const before = this.trash.length;
      this.trash = this.trash.filter((entry) => entry.id !== trashId);
      if (this.trash.length !== before) this.save();
      return this.trash.length !== before;
    },

    emptyTrash() {
      if (!this.trash.length) return;
      this.trash = [];
      this.save();
    },

    syncMeaLinks(bookId, meaId) {
      const book = this.book(bookId);
      const mea = book.meas.find((m) => m.id === meaId);
      if (!mea) return;
      mea.links = book.questions
        .filter((q) => q.meaLinks.includes(meaId)
          || q.options.some((o) => o.meaLinks.includes(meaId))
          || q.subs.some((s) => s.meaLinks.includes(meaId)))
        .map((q) => q.id);
    },

    syncAllMeaLinks(bookId) {
      const book = this.book(bookId);
      book.meas.forEach((mea) => this.syncMeaLinks(bookId, mea.id));
    },

    reconcileMeaLinks() {
      ['gs', 'xd'].forEach((bookId) => {
        const book = this.books[bookId];
        book.meas.forEach((mea) => {
          (mea.links || []).forEach((qid) => {
            const q = book.questions.find((item) => item.id === qid);
            if (q && !q.meaLinks.includes(mea.id)) q.meaLinks.push(mea.id);
          });
        });
        book.meas.forEach((mea) => this.syncMeaLinks(bookId, mea.id));
      });
    },

    touchQuestion(q) {
      if (!q) return;
      q.updatedAt = Date.now();
      this.save();
    },

    hasAnswer(q) {
      if (!q) return false;
      const solutions = Array.isArray(q.solutions) ? q.solutions : [];
      if (solutions.some((solution) => (solution.html && stripHtml(solution.html))
        || Object.values(solution.subAnswers || {}).some((html) => html && stripHtml(html)))) return true;
      if (q.answer && stripHtml(q.answer)) return true;
      return !!(q.answerImages && q.answerImages.length);
    },

    getSolution(q, solutionId) {
      if (!q || !Array.isArray(q.solutions) || !q.solutions.length) return null;
      return q.solutions.find((solution) => solution.id === solutionId) || q.solutions[0];
    },

    writtenSolutionCount(q) {
      if (!q || !Array.isArray(q.solutions)) return 0;
      return q.solutions.filter((solution) => (solution.html && stripHtml(solution.html))
        || Object.values(solution.subAnswers || {}).some((html) => html && stripHtml(html))).length;
    },

    questionTitle(q) {
      const text = stripHtml(q.stem);
      if (text) return truncate(text, 60);
      if (q.options && q.options.length) {
        const opt = q.options.find((o) => stripHtml(o.html));
        if (opt) return truncate(stripHtml(opt.html), 60);
      }
      return `第 ${q.seq} 题`;
    },

    starCount() {
      let count = 0;
      this.books.gs.questions.concat(this.books.xd.questions).forEach((q) => {
        if (q.starred) count += 1;
        q.options.forEach((o) => { if (o.starred) count += 1; });
        q.subs.forEach((s) => { if (s.starred) count += 1; });
      });
      return count;
    },

    save() {
      if (!this.settings) return;
      this.dirty = true;
      if (window.Sync && !this._applyingRemote) window.Sync.onLocalChange();
      clearTimeout(this.saveTimer);
      this.saveTimer = setTimeout(() => this.flushSave(), 260);
    },

    async flushSave() {
      if (!this.dirty) return;
      this.dirty = false;
      try {
        const account = window.Sync ? window.Sync.activeAccount() : '';
        const result = await window.api.save(
          { settings: this.settings, books: this.books, trash: this.trash },
          { account }
        );
        if (!result || !result.ok) throw new Error((result && result.error) || '保存失败');
        window.dispatchEvent(new CustomEvent('state-saved'));
      } catch (err) {
        this.dirty = true;
        window.dispatchEvent(new CustomEvent('app-error', { detail: `保存失败：${err.message}` }));
      }
    },

    saveSync() {
      if (!this.settings) return;
      clearTimeout(this.saveTimer);
      try {
        const account = window.Sync ? window.Sync.activeAccount() : '';
        window.api.saveSync({ settings: this.settings, books: this.books, trash: this.trash }, { account });
        this.dirty = false;
      } catch (err) { /* ignore */ }
    },

    setActiveBook(id) {
      if (!this.isBook(id) || this.activeBook === id) return;
      this.activeBook = id;
      this.settings.activeNotebook = id;
      this.currentQuestionId = null;
      this.answerSolutionId = null;
      this.answerSubId = null;
      this.noteSolutionId = null;
      this.reviewQuestionId = null;
      this.editing = false;
      this.dock = null;
      this.filters = { status: 'all', sort: this.filters.sort || 'new', chapters: [], date: '', query: '' };
      this.save();
    },

    replaceAll(settings, books) {
      this.settings = {
        ...DEFAULT_SETTINGS,
        ...(settings || {}),
        subTheme: { ...DEFAULT_SETTINGS.subTheme, ...((settings || {}).subTheme || {}) },
        localAI: { ...DEFAULT_SETTINGS.localAI, ...((settings || {}).localAI || {}) }
      };
      this.books = normalizeBooks(books || {});
      this.reconcileMeaLinks();
      this.activeBook = this.isBook(this.settings.activeNotebook) ? this.settings.activeNotebook : 'gs';
      this.currentQuestionId = null;
      this.answerSolutionId = null;
      this.answerSubId = null;
      this.noteSolutionId = null;
      this.reviewQuestionId = null;
      this.editing = false;
      this.dock = null;
      this.applyDomSettings();
      this.save();
    },

    applyRemote(data) {
      // 用电脑/手机同步下来的数据刷新界面，不触发本地保存，也不推回服务器
      if (!data || typeof data !== 'object') return false;
      const previous = {
        bookId: this.activeBook,
        questionId: this.currentQuestionId,
        reviewId: this.reviewQuestionId,
        page: this.page
      };
      this.settings = {
        ...DEFAULT_SETTINGS,
        ...(data.settings || {}),
        subTheme: { ...DEFAULT_SETTINGS.subTheme, ...((data.settings || {}).subTheme || {}) },
        localAI: { ...DEFAULT_SETTINGS.localAI, ...((data.settings || {}).localAI || {}) }
      };
      this.books = normalizeBooks(data.books || {});
      this.trash = (Array.isArray(data.trash) ? data.trash : []).map(normalizeTrashItem).filter(Boolean);
      this.purgeExpiredTrash(false);
      this.reconcileMeaLinks();
      this.activeBook = this.isBook(this.settings.activeNotebook) ? this.settings.activeNotebook : previous.bookId;
      const keepsQuestion = previous.questionId && this.findQuestion(previous.questionId, this.activeBook);
      this.currentQuestionId = keepsQuestion ? previous.questionId : null;
      this.reviewQuestionId = previous.reviewId && this.findQuestion(previous.reviewId, this.activeBook) ? previous.reviewId : null;
      if (!keepsQuestion && previous.page === 'detail') {
        this.page = 'list';
        this.editing = false;
        this.dock = null;
      }
      this.answerSolutionId = null;
      this.answerSubId = null;
      this.noteSolutionId = null;
      this.applyDomSettings();
      this._applyingRemote = true;
      try {
        if (window.App) window.App.render();
        else if (window.Pages) window.Pages.render();
      } finally {
        this._applyingRemote = false;
      }
      return true;
    },

    setSetting(key, value) {
      this.settings[key] = value;
      this.save();
      this.applyDomSettings();
    },

    setSubTheme(theme, value) {
      this.settings.subTheme[theme] = value;
      this.save();
      this.applyDomSettings();
    },

    applyDomSettings() {
      const s = this.settings;
      document.body.dataset.theme = s.theme;
      document.body.dataset.subtheme = s.subTheme[s.theme] || '';
      document.body.dataset.star = s.starColor || 'theme';
      document.body.dataset.anim = s.animation || 'full';
      document.body.classList.toggle('sidebar-collapsed', !!s.sidebarCollapsed);
      document.body.classList.toggle('acrylic', !!s.acrylic);
      document.documentElement.style.setProperty('--dock-w', `${s.dockWidth || 420}px`);
      document.body.dataset.starColor = s.starColor || 'theme';
      if (window.Backgrounds) window.Backgrounds.apply(s.theme, s.subTheme[s.theme]);
    },

    themeOrder: ['mint', 'dark', 'medieval', 'cyber'],

    themeLabel(theme) {
      return { mint: '青春纯色', dark: '黑暗猎奇', medieval: '中世纪蒸汽', cyber: '赛博朋克' }[theme] || theme;
    },

    subThemeLabel(theme, sub) {
      const map = {
        'mint-geo': '薄荷青 × 柠檬黄 · 漂浮几何',
        'dark-grave': '坟墓 · 棺材 · 骷髅 · 丧尸',
        'dark-moon': '血月 · 枯树 · 乌鸦',
        'dark-hospital': '废弃医院 · 心电图 · 病历',
        'dark-abyss': '深渊 · 触手 · 眼球',
        'medieval-steam': '贵族 · 齿轮 · 蒸汽',
        'medieval-knight': '骑士纹章 · 锁链',
        'medieval-alchemy': '炼金术阵 · 星盘',
        'cyber-neon': '霓虹紫青 · 扫描线 · 故障字',
        'cyber-mecha': '机甲 HUD · 数据流'
      };
      return map[sub] || sub;
    },

    subThemesFor(theme) {
      return {
        mint: ['mint-geo'],
        dark: ['dark-grave', 'dark-moon', 'dark-hospital', 'dark-abyss'],
        medieval: ['medieval-steam', 'medieval-knight', 'medieval-alchemy'],
        cyber: ['cyber-neon', 'cyber-mecha']
      }[theme] || [];
    },

    cycleTheme() {
      const index = this.themeOrder.indexOf(this.settings.theme);
      const next = this.themeOrder[(index + 1) % this.themeOrder.length];
      this.setSetting('theme', next);
      return next;
    },

    addOption(q) {
      if (!q) return;
      const labels = 'ABCDEFGH';
      q.options.push({
        id: uid('opt'),
        label: labels[q.options.length] || String(q.options.length + 1),
        html: '',
        starred: false,
        meaLinks: []
      });
      q.type = 'choice';
      this.touchQuestion(q);
    },

    addSub(q) {
      if (!q) return;
      q.subs.push({
        id: uid('sub'),
        label: `(${q.subs.length + 1})`,
        html: '',
        starred: false,
        meaLinks: []
      });
      this.touchQuestion(q);
    },

    escapeHtml,
    sanitizeHtml,
    stripHtml,
    truncate,
    todayStr,
    isDateStr,
    formatDateCN,
    uid,
    normalizeBooks,

    seedDemo() {
      const book = this.books.gs;
      if (book.questions.length || book.meas.length) return;
      const mea1 = normalizeMea({
        id: uid('mea'),
        number: 1,
        content: '移项一定要变号：从等号左边移到右边，加变减、减变加。',
        createdAt: Date.now()
      });
      const mea2 = normalizeMea({
        id: uid('mea'),
        number: 2,
        content: '求导时别忘了链式法则，外层函数与内层函数都要处理。',
        createdAt: Date.now()
      });
      const mea3 = normalizeMea({
        id: uid('mea'),
        number: 1,
        content: '矩阵乘法不满足交换律，AB 与 BA 不一定相等。',
        createdAt: Date.now()
      });
      book.meas.push(mea1, mea2);
      this.books.xd.meas.push(mea3);

      const q1 = normalizeQuestion({
        id: uid('q'),
        globalNo: 1,
        date: todayStr(),
        seq: 1,
        chapters: ['不定积分'],
        stem: '<p>求不定积分 <span class="math">∫ x·e<sup>x</sup> dx</span>。</p>',
        answer: '<p>使用分部积分：令 u = x，dv = e<sup>x</sup> dx。</p><p>则 du = dx，v = e<sup>x</sup>。</p><p>所以原式 = x·e<sup>x</sup> − ∫ e<sup>x</sup> dx = x·e<sup>x</sup> − e<sup>x</sup> + C。</p>',
        meaLinks: [mea1.id],
        starred: true,
        notes: {
          general: '<p>分部积分的口诀：反对幂指三，谁在前面谁当 u。</p>',
          lineNotes: [
            { lineIndex: 0, lineText: '使用分部积分', position: 'below', html: '<p>这里先选 u 和 dv，选错会越算越复杂。</p>' }
          ]
        }
      });
      q1.solutions.push({
        id: uid('sol'),
        title: '解法2 · 换元',
        html: '<p>令 t = e<sup>x</sup>，则 dt = e<sup>x</sup> dx，原式化为 ∫ ln t dt = t ln t − t + C。</p>'
      });
      const q2 = normalizeQuestion({
        id: uid('q'),
        globalNo: 2,
        date: todayStr(),
        seq: 2,
        chapters: ['微分中值定理'],
        stem: '<p>设 f(x) 在 [0,1] 上连续，在 (0,1) 内可导，且 f(0)=f(1)=0。证明：存在 ξ∈(0,1)，使 f′(ξ)=0。</p>',
        answer: '<p>由罗尔定理，f 在闭区间连续、开区间可导且端点函数值相等，因此存在 ξ∈(0,1)，使 f′(ξ)=0。</p>',
        meaLinks: [mea2.id],
        starred: false
      });
      const q3 = normalizeQuestion({
        id: uid('q'),
        globalNo: 3,
        date: todayStr(),
        seq: 3,
        chapters: ['导数与微分'],
        type: 'choice',
        stem: '<p>下列函数中，在 x=0 处不可导的是（ ）</p>',
        options: [
          { id: uid('opt'), label: 'A', html: '<p>y = x<sup>2</sup></p>', starred: false, meaLinks: [] },
          { id: uid('opt'), label: 'B', html: '<p>y = |x|</p>', starred: true, meaLinks: [mea2.id] },
          { id: uid('opt'), label: 'C', html: '<p>y = sin x</p>', starred: false, meaLinks: [] },
          { id: uid('opt'), label: 'D', html: '<p>y = e<sup>x</sup></p>', starred: false, meaLinks: [] }
        ],
        answer: '<p>答案：B。y=|x| 在 x=0 处左右导数不相等，因此不可导。</p>',
        starred: false
      });
      const xq = normalizeQuestion({
        id: uid('q'),
        globalNo: 1,
        date: todayStr(),
        seq: 1,
        chapters: ['矩阵'],
        stem: '<p>已知 A、B 均为 n 阶方阵，判断 AB = BA 是否一定成立，并说明理由。</p>',
        answer: '<p>不一定。矩阵乘法一般不满足交换律，例如取特定的 2×2 矩阵即可验证。</p>',
        meaLinks: [mea3.id],
        starred: true
      });
      book.questions.push(q1, q2, q3);
      this.books.xd.questions.push(xq);
      mea1.links = [q1.id];
      mea2.links = [q2.id, q3.id];
      mea3.links = [xq.id];
      this.save();
    }
  };

  window.State = State;
})();
