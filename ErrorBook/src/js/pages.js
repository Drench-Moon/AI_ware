(function () {
  'use strict';

  const S = () => window.State;
  const esc = (value) => window.State.escapeHtml(value);
  const icon = (name) => window.State.Icons[name] || '';
  let searchTimer = null;

  function pageScrollTop() {
    const page = document.getElementById('page-container');
    return page ? page.scrollTop : 0;
  }

  function restoreScroll(top) {
    const page = document.getElementById('page-container');
    if (page) page.scrollTop = top;
  }

  function bookName(bookId) {
    return S().book(bookId).name;
  }

  function chapterList(q) {
    return q && Array.isArray(q.chapters) ? q.chapters : [];
  }

  function chapterText(q) {
    const list = chapterList(q);
    return list.length ? list.join(' / ') : '未分类';
  }

  function chapterTags(q) {
    const list = chapterList(q);
    if (!list.length) return '<span class="q-chapter">未分类</span>';
    return list.map((ch) => `<span class="q-chapter">${esc(ch)}</span>`).join('');
  }

  function chapterFilterLabel(selected) {
    if (!selected || !selected.length) return '全部章节';
    if (selected.length === 1) return selected[0] === '__none__' ? '未分类' : selected[0];
    return `已选 ${selected.length} 个章节`;
  }

  function starButton(starred, target, questionId, itemId, extraClass) {
    return `<button class="star-btn ${starred ? 'on' : ''} ${extraClass || ''}" data-star-target="${target}" data-qid="${questionId}" ${itemId ? `data-item-id="${itemId}"` : ''} title="重点标记">${icon('star')}</button>`;
  }

  function meaChip(meaId, bookId) {
    const mea = S().findMea(meaId, bookId);
    if (!mea) return `<span class="chip chip-missing">M.? 已删除</span>`;
    const label = S().meaLabel(mea);
    const text = window.State.stripHtml(mea.content);
    return `<span class="chip chip-mea ${mea.repeatIndex > 1 ? 'chip-mea-repeat' : ''}" data-mea-id="${meaId}" data-book="${bookId}" title="${esc(text || '空条目')}">${label}${text ? ` ${esc(window.State.truncate(text, 10))}` : ''}</span>`;
  }

  function questionChip(q, bookId) {
    const index = S().questionGlobalIndex(q.id, bookId);
    return `<span class="chip chip-q" data-qchip-id="${q.id}" data-book="${bookId}" title="跳转到这道题">Q.${index} · ${esc(q.date.slice(5))} 第${q.seq}题</span>`;
  }

  function meaCount(q) {
    let count = q.meaLinks.length;
    q.options.forEach((item) => { count += item.meaLinks.length; });
    q.subs.forEach((item) => { count += item.meaLinks.length; });
    return count;
  }

  function itemStarred(q) {
    return q.starred || q.options.some((o) => o.starred) || q.subs.some((s) => s.starred);
  }

  function answerLabel(q) {
    const count = S().writtenSolutionCount(q);
    if (!count) return '未上传解答';
    return count > 1 ? `${count} 个解法` : '已上传解答';
  }

  function toolsHtml(type) {
    return `<div class="block-tools">
      <button class="icon-btn" data-tool="formula" title="公式键盘">∑</button>
      <button class="icon-btn" data-tool="color" title="文字颜色">${icon('color')}</button>
      <button class="icon-btn" data-tool="image" title="上传图片并识别">${icon('image')}</button>
      <button class="icon-btn" data-tool="handwriting" title="手写识别">${icon('pen')}</button>
    </div>`;
  }

  function emptyState(title, text, action) {
    return `<div class="empty-state">
      <div class="empty-art">${icon('book')}</div>
      <h3>${esc(title)}</h3>
      <p>${text}</p>
      ${action || ''}
    </div>`;
  }

  function showUnsavedGuard(mask, { title, message, onDiscard, onSave }) {
    if (!mask || mask.querySelector('.unsaved-guard')) return;
    const guard = document.createElement('div');
    guard.className = 'unsaved-guard';
    guard.innerHTML = `
      <div class="unsaved-card">
        <div class="unsaved-kicker">未保存</div>
        <div class="unsaved-title">${esc(title)}</div>
        <p>${esc(message)}</p>
        <div class="unsaved-actions">
          <button class="btn btn-sm" data-unsaved-stay>继续编辑</button>
          <button class="btn btn-sm btn-danger" data-unsaved-discard>放弃修改并退出</button>
          ${onSave ? '<button class="btn btn-sm btn-primary" data-unsaved-save>保存并退出</button>' : ''}
        </div>
      </div>`;
    mask.appendChild(guard);
    const remove = () => guard.remove();
    guard.querySelector('[data-unsaved-stay]').addEventListener('click', remove);
    guard.querySelector('[data-unsaved-discard]').addEventListener('click', () => {
      remove();
      if (onDiscard) onDiscard();
    });
    guard.querySelector('[data-unsaved-save]')?.addEventListener('click', () => {
      remove();
      if (onSave) onSave();
    });
    guard.addEventListener('mousedown', (event) => event.stopPropagation());
    guard.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        remove();
      }
    });
    guard.querySelector('[data-unsaved-stay]').focus();
  }

  function filteredQuestions() {
    const f = S().filters;
    let list = S().questions().slice();
    const query = (f.query || '').trim().toLowerCase();
    if (query) {
      list = list.filter((q) => {
        const hay = [
          window.State.stripHtml(q.stem),
          ...chapterList(q),
          q.date,
          ...q.options.map((o) => window.State.stripHtml(o.html)),
          ...q.subs.map((s) => window.State.stripHtml(s.html)),
          ...q.solutions.map((solution) => window.State.stripHtml(solution.html)),
          ...q.solutions.flatMap((solution) => Object.values(solution.subAnswers || {}).map((html) => window.State.stripHtml(html))),
          ...q.solutions.map((solution) => window.State.stripHtml(solution.generalNote || ''))
        ].join(' ').toLowerCase();
        return hay.includes(query);
      });
    }
    const chapterFilters = f.chapters || [];
    if (chapterFilters.length) {
      list = list.filter((q) => {
        if (chapterFilters.includes('__none__') && !chapterList(q).length) return true;
        return chapterList(q).some((ch) => chapterFilters.includes(ch));
      });
    }
    if (f.date) list = list.filter((q) => q.date === f.date);
    if (f.status === 'starred') list = list.filter((q) => itemStarred(q));
    if (f.status === 'mea') list = list.filter((q) => meaCount(q) > 0);
    if (f.status === 'noanswer') list = list.filter((q) => !S().hasAnswer(q));
    const sort = f.sort || 'new';
    list.sort((a, b) => {
      if (S().settings.starPin) {
        const diff = (b.starred ? 1 : 0) - (a.starred ? 1 : 0);
        if (diff) return diff;
      }
      if (sort === 'old') return (a.createdAt || 0) - (b.createdAt || 0);
      if (sort === 'seq') {
        if (a.date !== b.date) return a.date < b.date ? 1 : -1;
        return b.seq - a.seq;
      }
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
    return list;
  }

  function updateListSummary(list) {
    const summary = document.getElementById('list-summary');
    if (!summary) return;
    const all = S().questions();
    const starred = all.filter(itemStarred).length;
    const noAnswer = all.filter((q) => !S().hasAnswer(q)).length;
    const shown = list ? list.length : filteredQuestions().length;
    summary.textContent = `共 ${all.length} 道 · 重点 ${starred} 道 · 待补解答 ${noAnswer} 道 · 当前显示 ${shown} 道`;
  }

  function renderListCards() {
    const list = filteredQuestions();
    const host = document.getElementById('list-results');
    if (!host) return;
    updateListSummary(list);
    if (!list.length) {
      host.innerHTML = emptyState(
        S().questions().length ? '没有符合条件的题目' : '这个错题集还是空的',
        S().questions().length ? '换一个筛选条件，或者清空搜索关键词。' : '点右上角“录入新题”，把第一道错题收进星图。',
        S().questions().length ? '' : `<button class="btn btn-primary" data-add-question>${icon('plus')} 录入第一道题</button>`
      );
      return;
    }
    host.innerHTML = list.map((q) => {
      const index = S().questionGlobalIndex(q.id);
      const chips = q.meaLinks.slice(0, 2).map((id) => meaChip(id, S().activeBook)).join('');
      const more = q.meaLinks.length > 2 ? `<span class="stat-pill">+${q.meaLinks.length - 2}</span>` : '';
      const noteCount = q.notes.lineNotes.length + q.solutions.filter((solution) => window.State.stripHtml(solution.generalNote || '')).length;
      const typeLabel = q.options.length ? `选项 ${q.options.length}` : (q.subs.length ? `小问 ${q.subs.length}` : '普通题');
      return `<article class="q-card ${q.starred ? 'starred' : ''}" data-open-q="${q.id}">
        <div class="q-card-head">
          <span class="q-date">${esc(q.date)}</span>
          <span class="q-seq">第 ${q.seq} 题</span>
          <span class="q-chapter">${esc(chapterText(q))}</span>
          <span class="q-global">Q.${index}</span>
          <span style="flex:1"></span>
          ${starButton(q.starred, 'question', q.id, '', '')}
        </div>
        <div class="q-stem-preview">${window.State.stripHtml(q.stem) ? window.State.sanitizeHtml(q.stem) : '（未填写题目）'}</div>
        ${q.subs.length ? `<div class="q-subs-preview">
          ${q.subs.slice(0, 3).map((sub) => `<div class="q-sub-preview"><span class="q-sub-label">${esc(sub.label || '')}</span><span class="q-sub-text">${window.State.stripHtml(sub.html) ? window.State.sanitizeHtml(sub.html) : '（未填写）'}</span></div>`).join('')}
          ${q.subs.length > 3 ? `<div class="q-sub-more">还有 ${q.subs.length - 3} 个小问…</div>` : ''}
        </div>` : ''}
        <div class="q-card-foot">
          ${chips}${more}
          <span class="stat-pill ${S().hasAnswer(q) ? 'ok' : 'warn'}">${answerLabel(q)}</span>
          ${noteCount ? `<span class="stat-pill">${icon('note')} 笔记 ${noteCount}</span>` : ''}
          <span class="spacer"></span>
          <span class="stat-pill ${q.starred ? 'star-pill' : ''}" data-question-type>${q.starred ? '重点题' : typeLabel}</span>
        </div>
      </article>`;
    }).join('');
  }

  const Pages = {
    render() {
      const page = S().page;
      if (page === 'list') this.renderList();
      else if (page === 'detail') this.renderDetail();
      else if (page === 'mea') this.renderMea();
      else if (page === 'review') this.renderReview();
      else if (page === 'search') this.renderSearch();
      else if (page === 'stats') this.renderStats();
      else if (page === 'calendar') this.renderCalendar();
      else if (page === 'trash') this.renderTrash();
      else if (page === 'settings') this.renderSettings();
      this.renderDock();
    },

    refresh() {
      if (window.App) window.App.render();
    },

    refreshListSummary() {
      updateListSummary();
    },

    /* ================= list ================= */
    renderList() {
      const book = S().book();
      const chapters = Array.from(new Set([...(S().CHAPTERS[book.id] || []), ...book.questions.flatMap((q) => chapterList(q))]));
      const filters = S().filters;
      const selectedChapters = filters.chapters || [];
      const chapterTitle = selectedChapters.length
        ? selectedChapters.map((ch) => (ch === '__none__' ? '未分类' : ch)).join('、')
        : '全部章节';
      const statuses = [
        ['all', '全部'],
        ['starred', '重点'],
        ['mea', '有 MEA'],
        ['noanswer', '待补解答']
      ];
      document.getElementById('page-container').innerHTML = `<div class="page page-wide">
        <div class="page-head">
          <div>
            <h1>${esc(book.name)}</h1>
            <p class="sub">有刷一道题的时间，我都刷两道题了！ · 手动录入日期与当天题号</p>
          </div>
          <div class="spacer"></div>
          <button class="btn btn-primary" data-add-question>${icon('plus')} 录入新题</button>
        </div>
        <div class="list-toolbar">
          <div class="segmented" id="list-status">
            ${statuses.map(([key, label]) => `<button data-status="${key}" class="${filters.status === key ? 'active' : ''}">${label}</button>`).join('')}
          </div>
          <div class="quick-search">
            ${icon('search')}
            <input id="list-search" placeholder="搜索题目、答案、笔记…" value="${esc(filters.query || '')}">
          </div>
          <button class="btn btn-sm" id="list-chapter-btn" title="章节筛选：${esc(chapterTitle)}">${icon('folder')} <span id="list-chapter-label">${esc(chapterFilterLabel(selectedChapters))}</span></button>
          <select class="select input-sm" id="list-sort">
            <option value="new" ${filters.sort === 'new' ? 'selected' : ''}>最新录入</option>
            <option value="old" ${filters.sort === 'old' ? 'selected' : ''}>最早录入</option>
            <option value="seq" ${filters.sort === 'seq' ? 'selected' : ''}>按日期题号</option>
          </select>
          <button class="btn btn-sm ${S().settings.starPin ? 'btn-primary' : ''}" id="star-pin">${icon('star')} 重点置顶</button>
          ${filters.date ? `<span class="date-filter-chip">${esc(filters.date)} <button id="clear-date" title="清除日期筛选">×</button></span>` : ''}
        </div>
        <div id="list-summary" class="muted" style="font-size:11px;margin:-6px 0 12px"></div>
        <div id="list-results" class="q-grid"></div>
      </div>`;

      renderListCards();
      const bind = (id, event, handler) => {
        const el = document.getElementById(id);
        if (el) el.addEventListener(event, handler);
      };
      bind('list-search', 'input', (event) => {
        S().filters.query = event.target.value;
        clearTimeout(searchTimer);
        searchTimer = setTimeout(renderListCards, 120);
      });
      const chapterBtn = document.getElementById('list-chapter-btn');
      chapterBtn?.addEventListener('click', () => {
        const selected = new Set(S().filters.chapters || []);
        window.Popover.show(chapterBtn, `
          <div class="chapter-filter">
            <div class="chapter-filter-head"><span>按章节筛选 <b>可多选</b></span><button class="btn btn-xs" data-chapter-clear>清空</button></div>
            <div class="chapter-filter-list">
              ${chapters.map((ch) => `<label class="chapter-filter-row"><input type="checkbox" data-chapter-value="${esc(ch)}" ${selected.has(ch) ? 'checked' : ''}> <span>${esc(ch)}</span></label>`).join('')}
              <label class="chapter-filter-row"><input type="checkbox" data-chapter-value="__none__" ${selected.has('__none__') ? 'checked' : ''}> <span>未分类</span></label>
            </div>
          </div>`, {
          onMount(el) {
            const sync = () => {
              S().filters.chapters = Array.from(el.querySelectorAll('[data-chapter-value]:checked')).map((input) => input.dataset.chapterValue);
              const label = document.getElementById('list-chapter-label');
              if (label) label.textContent = chapterFilterLabel(S().filters.chapters);
              renderListCards();
            };
            el.querySelectorAll('[data-chapter-value]').forEach((input) => input.addEventListener('change', sync));
            el.querySelector('[data-chapter-clear]')?.addEventListener('click', () => {
              el.querySelectorAll('[data-chapter-value]').forEach((input) => { input.checked = false; });
              sync();
            });
          }
        });
      });
      bind('list-sort', 'change', (event) => {
        S().filters.sort = event.target.value;
        renderListCards();
      });
      bind('star-pin', 'click', () => {
        S().settings.starPin = !S().settings.starPin;
        S().save();
        this.renderList();
      });
      bind('clear-date', 'click', () => {
        S().filters.date = '';
        this.renderList();
      });
      const statusHost = document.getElementById('list-status');
      if (statusHost) {
        statusHost.addEventListener('click', (event) => {
          const btn = event.target.closest('[data-status]');
          if (!btn) return;
          S().filters.status = btn.dataset.status;
          statusHost.querySelectorAll('button').forEach((el) => el.classList.toggle('active', el === btn));
          renderListCards();
        });
      }
    },

    /* ================= detail ================= */
    renderDetail() {
      const q = S().currentQuestion();
      if (!q) {
        if (window.App) window.App.go('list');
        return;
      }
      const book = S().book();
      const index = S().questionGlobalIndex(q.id);
      const editing = S().editing;
      const chapters = S().CHAPTERS[book.id] || [];
      const otherChapters = Array.from(new Set(book.questions.flatMap((item) => chapterList(item))));
      const allChapters = Array.from(new Set([...chapters, ...otherChapters]));
      const optionsHtml = (q.options.length || (editing && q.type === 'choice')) ? `
        <div class="block-card">
          <div class="block-label"><span class="dot"></span>选项</div>
          <div class="options-list">
            ${q.options.map((option) => this.optionRow(q, option, editing)).join('')}
          </div>
          ${editing ? `<button class="btn btn-sm" style="margin-top:9px" data-add-option>${icon('plus')} 添加选项</button>` : ''}
        </div>` : (editing ? `<div class="block-card"><button class="btn btn-sm" data-add-option>${icon('plus')} 添加选项（选择题）</button></div>` : '');

      const subsHtml = (q.subs.length || editing) ? `
        <div class="block-card">
          <div class="block-label"><span class="dot"></span>小问</div>
          <div class="subs-list">
            ${q.subs.map((sub) => this.subRow(q, sub, editing)).join('')}
            ${!q.subs.length ? '<div class="muted" style="font-size:11px">还没有小问，点下面按钮添加。</div>' : ''}
          </div>
          ${editing ? `<button class="btn btn-sm" style="margin-top:9px" data-add-sub>${icon('plus')} 添加小问</button>` : ''}
        </div>` : '';

      const related = q.related.map((id) => S().findQuestion(id)).filter(Boolean)
        .map((item) => questionChip(item, book.id)).join('') || '<span class="muted" style="font-size:11px">还没有关联的相似题。</span>';
      const meas = q.meaLinks.map((id) => meaChip(id, book.id)).join('') || '<span class="muted" style="font-size:11px">还没有关联 MEA。</span>';

      document.getElementById('page-container').innerHTML = `<div class="page">
        <div class="detail-top">
          <div class="detail-top-inner">
            <button class="icon-btn" data-back-list title="返回错题本">${icon('back')}</button>
            <div class="detail-meta">
              <span class="detail-date-pill">${icon('calendar')} <b>${esc(q.date)}</b> · 第 ${q.seq} 题</span>
              <span class="q-global">Q.${index}</span>
              ${q.chapters.length ? `<span class="detail-chapter-tags" id="detail-chapter-tags">${chapterTags(q)}</span>` : '<span class="detail-chapter-tags" id="detail-chapter-tags"></span>'}
              ${starButton(q.starred, 'question', q.id)}
            </div>
            <div class="spacer"></div>
            ${editing
              ? `<button class="btn btn-sm" data-done-edit>${icon('check')} 完成编辑</button>`
              : `<button class="btn btn-sm" data-start-edit>${icon('edit')} 编辑</button>`}
            <button class="icon-btn" data-prev-question title="上一题">${icon('back')}</button>
            <button class="icon-btn" data-next-question title="下一题">${icon('right')}</button>
          </div>
        </div>

        <div class="detail-body">
          ${editing ? `<div class="block-card">
            <div class="block-label"><span class="dot"></span>录入信息</div>
            <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end">
              <div class="field"><label>日期</label>
                <div style="display:flex;gap:4px;align-items:center">
                  <input class="input input-sm" id="q-date-input" style="width:112px" value="${esc(q.date)}" placeholder="YYYY-MM-DD">
                  <button class="icon-btn" id="q-date-pick" title="打开日历">${icon('calendar')}</button>
                  <input type="date" id="q-date-native" value="${esc(q.date)}" style="width:0;height:0;opacity:0;position:absolute">
                  <button class="btn btn-xs" id="q-today">今天</button>
                </div>
              </div>
              <div class="field"><label>当天第几题 <span id="q-seq-hint" class="muted">${q.seqManual ? '手动' : '自动'}</span></label>
                <div style="display:flex;gap:4px;align-items:center">
                  <input type="number" min="1" class="input input-sm" id="q-seq-input" style="width:74px" value="${q.seq}">
                  <button class="btn btn-xs" id="q-seq-auto">自动编号</button>
                </div>
              </div>
              <div class="field" style="flex:1;min-width:260px"><label>章节 <span class="muted">可多选</span></label>
                <div class="chapter-selected" id="q-chapter-selected">
                  ${q.chapters.length
                    ? q.chapters.map((ch) => `<span class="chapter-chip">${esc(ch)}<button type="button" data-chapter-remove="${esc(ch)}" title="移除">×</button></span>`).join('')
                    : '<span class="chapter-none">未选择章节</span>'}
                </div>
                <div class="chapter-add">
                  <input class="input input-sm" id="q-chapter-input" list="chapter-options" placeholder="输入自定义章节，按 Enter 添加">
                  <button class="btn btn-xs" id="q-chapter-add">添加</button>
                </div>
                <datalist id="chapter-options">${allChapters.map((ch) => `<option value="${esc(ch)}"></option>`).join('')}</datalist>
              </div>
            </div>
            <div class="chapter-suggest">
              ${chapters.map((ch) => `<button data-chapter="${esc(ch)}" class="${q.chapters.includes(ch) ? 'active' : ''}">${q.chapters.includes(ch) ? '✓ ' : ''}${esc(ch)}</button>`).join('')}
            </div>
          </div>` : ''}

          <div class="block-card" data-block="stem">
            <div class="block-label"><span class="dot"></span>题目</div>
            ${editing ? toolsHtml() : ''}
            <div class="rich-editor rich-question" contenteditable="${editing}" data-field="stem" data-placeholder="在这里输入题目，支持公式键盘、图片识别和 \\[[M.12]] 跳转…">${editing ? q.stem : window.RichEditor.renderJumps(q.stem, book.id)}</div>
          </div>

          ${optionsHtml}
          ${subsHtml}

          <div class="block-card">
            <div class="block-label"><span class="dot"></span>关联 MEA</div>
            <div class="row-chips">${meas}</div>
            ${editing ? `<button class="btn btn-sm" style="margin-top:9px" data-attach-mea="question">${icon('plus')} 关联 MEA 条目</button>` : ''}
          </div>

          <div class="block-card">
            <div class="block-label"><span class="dot"></span>相似 / 关联题目</div>
            <div class="row-chips">${related}</div>
            ${editing ? `<button class="btn btn-sm" style="margin-top:9px" data-attach-related>${icon('link')} 关联相似题</button>` : ''}
          </div>

          ${editing
            ? `<div class="block-card" style="border-style:dashed"><div class="block-label"><span class="dot"></span>解答</div><div class="muted" style="font-size:11.5px;line-height:1.8">解答在右侧答案栏中编辑。按 <kbd>A</kbd> 打开答案栏，录入或修改解答；答案不会遮挡题目。答案栏里点“＋ 解法”可以添加解法2、解法3。</div><button class="btn btn-sm" style="margin-top:9px" data-open-answer>${icon('answer')} 打开答案栏编辑解答</button></div>`
            : `<div class="answer-hidden-banner" data-open-answer>${icon('eyeOff')} <span>${S().hasAnswer(q) ? '解答已隐藏 · 按 A 揭晓答案' : '该题目尚未上传解答 · 按 A 查看提示并录入'}</span></div>`}

          <div class="detail-footer-bar">
            <span class="key-hint" data-open-answer><kbd>A</kbd> 答案</span>
            <span class="key-hint" data-open-notes><kbd>N</kbd> 笔记</span>
            <span class="key-hint" data-go-mea><kbd>M</kbd> 去 MEA</span>
            <span class="spacer"></span>
            <span>提示：<code>\\[[26.11.8 -- 2\\]]</code> 跳 26年11月8日第2题；<code>\\[[M.12]]</code> 跳 MEA</span>
          </div>
        </div>

        ${editing ? `<div class="save-bar">
          <span class="muted" style="font-size:11px">${icon('check')} 修改会自动保存</span>
          <span class="spacer"></span>
          <button class="btn btn-danger" data-delete-question>${icon('trash')} 删除此题</button>
          <button class="btn btn-primary" data-done-edit>${icon('check')} 完成编辑</button>
        </div>` : ''}
      </div>`;

      this.bindDetail(q, editing);
    },

    optionRow(q, option, editing) {
      return `<div class="option-row" data-item-id="${option.id}">
        <div class="option-label">${editing ? `<input class="input input-sm" style="width:38px;padding:4px 3px;text-align:center" data-label-target="option" data-item-id="${option.id}" value="${esc(option.label)}">` : esc(option.label)}</div>
        <div class="row-content">
          <div class="rich-editor" contenteditable="${editing}" data-field="option" data-item-id="${option.id}" data-placeholder="选项内容…">${editing ? option.html : window.RichEditor.renderJumps(option.html, S().activeBook)}</div>
          ${option.meaLinks.length ? `<div class="row-chips">${option.meaLinks.map((id) => meaChip(id, S().activeBook)).join('')}</div>` : ''}
          ${editing ? `<div class="inline-tools">
            <button class="btn btn-xs" data-tool="formula" data-scope="option" data-item-id="${option.id}">∑ 公式</button>
            <button class="btn btn-xs" data-tool="color" data-scope="option" data-item-id="${option.id}">${icon('color')} 颜色</button>
            <button class="btn btn-xs" data-tool="handwriting" data-scope="option" data-item-id="${option.id}">${icon('pen')} 手写</button>
            <button class="btn btn-xs" data-attach-mea="option" data-item-id="${option.id}">${icon('link')} MEA</button>
            <button class="btn btn-xs btn-danger" data-delete-item="option" data-item-id="${option.id}">${icon('trash')} 删除</button>
          </div>` : ''}
        </div>
        <div class="row-side">${starButton(option.starred, 'option', q.id, option.id)}</div>
      </div>`;
    },

    subRow(q, sub, editing) {
      return `<div class="sub-row" data-item-id="${sub.id}">
        <div class="sub-label">${editing ? `<input class="input input-sm" style="width:46px;padding:4px 3px;text-align:center" data-label-target="sub" data-item-id="${sub.id}" value="${esc(sub.label)}">` : esc(sub.label)}</div>
        <div class="row-content">
          <div class="rich-editor" contenteditable="${editing}" data-field="sub" data-item-id="${sub.id}" data-placeholder="小问内容…">${editing ? sub.html : window.RichEditor.renderJumps(sub.html, S().activeBook)}</div>
          ${sub.meaLinks.length ? `<div class="row-chips">${sub.meaLinks.map((id) => meaChip(id, S().activeBook)).join('')}</div>` : ''}
          ${editing ? `<div class="inline-tools">
            <button class="btn btn-xs" data-tool="formula" data-scope="sub" data-item-id="${sub.id}">∑ 公式</button>
            <button class="btn btn-xs" data-tool="color" data-scope="sub" data-item-id="${sub.id}">${icon('color')} 颜色</button>
            <button class="btn btn-xs" data-tool="handwriting" data-scope="sub" data-item-id="${sub.id}">${icon('pen')} 手写</button>
            <button class="btn btn-xs" data-attach-mea="sub" data-item-id="${sub.id}">${icon('link')} MEA</button>
            <button class="btn btn-xs btn-danger" data-delete-item="sub" data-item-id="${sub.id}">${icon('trash')} 删除</button>
          </div>` : ''}
        </div>
        <div class="row-side">${starButton(sub.starred, 'sub', q.id, sub.id)}</div>
      </div>`;
    },

    bindDetail(q, editing) {
      const container = document.getElementById('page-container');
      const rerender = () => {
        const top = pageScrollTop();
        this.renderDetail();
        restoreScroll(top);
      };

      container.querySelector('[data-back-list]')?.addEventListener('click', () => window.App.go('list'));
      container.querySelectorAll('[data-start-edit]').forEach((el) => el.addEventListener('click', () => {
        S().editing = true;
        this.renderDetail();
        this.renderDock();
      }));
      container.querySelectorAll('[data-done-edit]').forEach((el) => el.addEventListener('click', () => {
        this.commitAnswerEditor(q);
        S().editing = false;
        S().save();
        this.renderDetail();
        this.renderDock();
      }));
      container.querySelectorAll('[data-prev-question]').forEach((el) => el.addEventListener('click', () => this.moveQuestion(-1)));
      container.querySelectorAll('[data-next-question]').forEach((el) => el.addEventListener('click', () => this.moveQuestion(1)));
      container.querySelectorAll('[data-open-answer]').forEach((el) => el.addEventListener('click', () => {
        window.App.openDock('answer');
      }));
      container.querySelectorAll('[data-open-notes]').forEach((el) => el.addEventListener('click', () => window.App.openDock('notes')));
      container.querySelectorAll('[data-go-mea]').forEach((el) => el.addEventListener('click', () => window.App.go('mea')));
      container.querySelectorAll('[data-add-option]').forEach((el) => el.addEventListener('click', () => {
        S().addOption(q);
        rerender();
      }));
      container.querySelectorAll('[data-add-sub]').forEach((el) => el.addEventListener('click', () => {
        S().addSub(q);
        rerender();
      }));
      container.querySelectorAll('[data-delete-item]').forEach((el) => el.addEventListener('click', async () => {
        const type = el.dataset.deleteItem;
        const id = el.dataset.itemId;
        const label = type === 'option' ? '这个选项' : '这个小问';
        const ok = await window.Modal.confirm({ title: '删除确认', message: `确定删除${label}吗？关联的星标和 MEA 也会一并移除。`, danger: true, okText: '删除' });
        if (!ok) return;
        if (type === 'option') q.options = q.options.filter((item) => item.id !== id);
        else q.subs = q.subs.filter((item) => item.id !== id);
        S().syncAllMeaLinks(S().activeBook);
        S().touchQuestion(q);
        rerender();
      }));
      container.querySelectorAll('[data-delete-question]').forEach((el) => el.addEventListener('click', async () => {
        const ok = await window.Modal.confirm({
          title: '删除整道题',
          message: `确定删除“${q.date} 第 ${q.seq} 题”吗？题目、解答、笔记和它与其他题目的关联都会一并移除，MEA 条目本身会保留。删除后会移入「最近删除」，保留 14 天，期间可以恢复。`,
          danger: true,
          okText: '移入最近删除'
        });
        if (!ok) return;
        S().deleteQuestion(q.id);
        S().editing = false;
        S().dock = null;
        document.body.classList.remove('dock-open');
        window.App.go('list');
        window.Toast.ok('题目已移入最近删除，14 天内可恢复');
      }));

      if (!editing) return;

      container.querySelectorAll('.rich-editor[contenteditable="true"]').forEach((editor) => {
        const field = editor.dataset.field;
        if (!field) return;
        const commit = () => {
          if (field === 'stem') q.stem = editor.innerHTML;
          else if (field === 'option') {
            const option = q.options.find((item) => item.id === editor.dataset.itemId);
            if (option) option.html = editor.innerHTML;
          } else if (field === 'sub') {
            const sub = q.subs.find((item) => item.id === editor.dataset.itemId);
            if (sub) sub.html = editor.innerHTML;
          }
          S().touchQuestion(q);
        };
        editor.addEventListener('input', commit);
        editor.addEventListener('blur', commit);
      });

      container.querySelectorAll('[data-tool]').forEach((btn) => {
        btn.addEventListener('mousedown', (event) => {
          event.preventDefault();
          const holder = btn.closest('.block-card, .option-row, .sub-row');
          const editor = holder && holder.querySelector('.rich-editor');
          if (editor) {
            window.RichEditor.active = editor;
            window.RichEditor.saveSelection();
          }
        });
        btn.addEventListener('click', () => {
          const tool = btn.dataset.tool;
          if (tool === 'formula') window.RichEditor.openPad();
          else if (tool === 'color') window.RichEditor.openColor(btn);
          else if (tool === 'image') window.RichEditor.insertImage({ copy: true, prefix: btn.dataset.scope || 'question' });
          else if (tool === 'handwriting') window.RichEditor.openHandwriting();
        });
      });

      container.querySelectorAll('[data-label-target]').forEach((input) => {
        input.addEventListener('input', () => {
          const type = input.dataset.labelTarget;
          const id = input.dataset.itemId;
          const target = type === 'option' ? q.options.find((item) => item.id === id) : q.subs.find((item) => item.id === id);
          if (target) {
            target.label = input.value;
            S().touchQuestion(q);
          }
        });
      });

      container.querySelectorAll('[data-attach-mea]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const targetType = btn.dataset.attachMea;
          const itemId = btn.dataset.itemId;
          let target = q;
          if (targetType === 'option') target = q.options.find((item) => item.id === itemId);
          if (targetType === 'sub') target = q.subs.find((item) => item.id === itemId);
          if (target) this.openMeaPicker(q, target, targetType, rerender);
        });
      });

      container.querySelector('[data-attach-related]')?.addEventListener('click', () => this.openRelatedPicker(q, rerender));

      const dateInput = document.getElementById('q-date-input');
      const dateNative = document.getElementById('q-date-native');
      const seqInput = document.getElementById('q-seq-input');
      const seqHint = document.getElementById('q-seq-hint');
      const chapterInput = document.getElementById('q-chapter-input');
      const updateHeaderMeta = () => {
        const pill = document.querySelector('.detail-date-pill');
        if (pill) pill.innerHTML = `${icon('calendar')} <b>${esc(q.date)}</b> · 第 ${q.seq} 题`;
      };
      const applyDate = (value) => {
        if (!S().isDateStr(value)) {
          dateInput.style.borderColor = 'var(--danger)';
          return;
        }
        dateInput.style.borderColor = '';
        q.date = value;
        if (!q.seqManual) {
          q.seq = S().nextSeq(value, q.id);
          if (seqInput) seqInput.value = String(q.seq);
        }
        updateHeaderMeta();
        S().touchQuestion(q);
      };
      if (dateInput) {
        dateInput.addEventListener('change', () => applyDate(dateInput.value.trim()));
        dateInput.addEventListener('input', () => {
          if (S().isDateStr(dateInput.value.trim())) applyDate(dateInput.value.trim());
        });
      }
      document.getElementById('q-date-pick')?.addEventListener('click', () => {
        if (dateNative && dateNative.showPicker) dateNative.showPicker();
        else if (dateNative) dateNative.click();
      });
      if (dateNative) {
        dateNative.addEventListener('change', () => {
          dateInput.value = dateNative.value;
          applyDate(dateNative.value);
        });
      }
      document.getElementById('q-today')?.addEventListener('click', () => {
        const today = S().todayStr();
        dateInput.value = today;
        if (dateNative) dateNative.value = today;
        applyDate(today);
      });
      if (seqInput) {
        seqInput.addEventListener('change', () => {
          const value = Math.max(1, parseInt(seqInput.value, 10) || 1);
          q.seq = value;
          q.seqManual = true;
          seqInput.value = String(value);
          if (seqHint) seqHint.textContent = '手动';
          updateHeaderMeta();
          S().touchQuestion(q);
        });
      }
      document.getElementById('q-seq-auto')?.addEventListener('click', () => {
        q.seqManual = false;
        q.seq = S().nextSeq(q.date, q.id);
        if (seqInput) seqInput.value = String(q.seq);
        if (seqHint) seqHint.textContent = '自动';
        updateHeaderMeta();
        S().touchQuestion(q);
      });
      const chapterSelected = document.getElementById('q-chapter-selected');
      const renderChapterEditor = () => {
        if (!chapterSelected) return;
        chapterSelected.innerHTML = q.chapters.length
          ? q.chapters.map((ch) => `<span class="chapter-chip">${esc(ch)}<button type="button" data-chapter-remove="${esc(ch)}" title="移除">×</button></span>`).join('')
          : '<span class="chapter-none">未选择章节</span>';
        container.querySelectorAll('[data-chapter]').forEach((btn) => {
          const active = q.chapters.includes(btn.dataset.chapter);
          btn.classList.toggle('active', active);
          btn.textContent = `${active ? '✓ ' : ''}${btn.dataset.chapter}`;
        });
        const tagsHost = document.getElementById('detail-chapter-tags');
        if (tagsHost) tagsHost.innerHTML = q.chapters.length ? chapterTags(q) : '';
      };
      const toggleChapter = (name) => {
        const value = String(name || '').trim();
        if (!value) return;
        const index = q.chapters.indexOf(value);
        if (index >= 0) q.chapters.splice(index, 1);
        else q.chapters.push(value);
        S().touchQuestion(q);
        renderChapterEditor();
      };
      const addChapter = () => {
        if (!chapterInput) return;
        const value = chapterInput.value.trim();
        if (!value) return;
        if (!q.chapters.includes(value)) {
          q.chapters.push(value);
          S().touchQuestion(q);
        }
        chapterInput.value = '';
        renderChapterEditor();
      };
      if (chapterInput) {
        chapterInput.addEventListener('keydown', (event) => {
          if (event.key !== 'Enter') return;
          event.preventDefault();
          event.stopPropagation();
          addChapter();
        });
      }
      document.getElementById('q-chapter-add')?.addEventListener('click', addChapter);
      chapterSelected?.addEventListener('click', (event) => {
        const btn = event.target.closest('[data-chapter-remove]');
        if (btn) toggleChapter(btn.dataset.chapterRemove);
      });
      container.querySelectorAll('[data-chapter]').forEach((btn) => {
        btn.addEventListener('click', () => toggleChapter(btn.dataset.chapter));
      });

      document.getElementById('q-date-input')?.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') event.target.blur();
      });
    },

    moveQuestion(direction) {
      const list = S().questions();
      const index = list.findIndex((q) => q.id === S().currentQuestionId);
      if (index < 0) return;
      const next = list[index + direction];
      if (!next) {
        window.Toast.warn(direction < 0 ? '已经是第一题' : '已经是最后一题');
        return;
      }
      window.App.openQuestion(next.id);
    },

    openMeaPicker(q, target, targetType, done) {
      const book = S().book();
      const selected = new Set(target.meaLinks || []);
      const initialChecked = Array.from(selected).sort().join('|');
      let allowClose = false;
      let maskRef = null;
      let saveAllHandler = null;
      const label = targetType === 'option' ? `选项 ${target.label}` : (targetType === 'sub' ? `小问 ${target.label}` : '整题');
      const modal = window.Modal.open({
        title: `关联 MEA · ${label}`,
        body: `
          <div class="field"><label>勾选这道题要关联的 MEA（可多选）</label>
            <div class="picker-list" id="mea-pick-list">
              ${book.meas.map((mea, index) => `<label class="picker-row">
                <input type="checkbox" value="${mea.id}" ${selected.has(mea.id) ? 'checked' : ''}>
                <div class="picker-main"><div class="picker-title">${S().meaLabel(mea)} · ${esc(window.State.truncate(window.State.stripHtml(mea.content), 50) || '空条目')}</div>
                <div class="picker-sub">${esc(window.State.truncate(window.State.stripHtml(mea.content), 100))}</div></div>
              </label>`).join('') || '<div class="mea-empty">还没有 MEA 条目</div>'}
            </div>
          </div>
          <div class="mea-quick-add">
            <div class="rich-editor rich-mea" contenteditable="true" id="mea-quick-input" data-placeholder="快速新建一条 MEA，可用公式键盘、改色、图片识别"></div>
            <div class="inline-tools" style="opacity:1;position:static;margin-top:0">
              <button class="btn btn-xs" data-quick-tool="formula">∑ 公式</button>
              <button class="btn btn-xs" data-quick-tool="image">${icon('image')} 图片识别</button>
              <button class="btn btn-xs" data-quick-tool="color">${icon('color')} 颜色</button>
              <button class="btn btn-xs" data-quick-tool="handwriting">${icon('pen')} 手写</button>
              <span style="flex:1"></span>
              <button class="btn btn-sm" id="mea-quick-add">新建并关联</button>
            </div>
          </div>`,
        footer: `<div class="spacer"></div><button class="btn btn-ghost" data-cancel>取消</button><button class="btn btn-primary" data-save>保存关联</button>`,
        beforeClose() {
          if (allowClose || !maskRef) return true;
          const editor = maskRef.querySelector('#mea-quick-input');
          const pending = !!(editor && window.State.stripHtml(editor.innerHTML));
          const checked = Array.from(maskRef.querySelectorAll('#mea-pick-list input:checked'))
            .map((el) => el.value).sort().join('|');
          if (!pending && checked === initialChecked) return true;
          showUnsavedGuard(maskRef, {
            title: 'MEA 关联尚未保存',
            message: '快速新建的 MEA 或勾选变化还没有保存。可以继续编辑后手动保存，或直接保存并退出。',
            onDiscard() {
              allowClose = true;
              window.Modal.close();
            },
            onSave() {
              if (saveAllHandler) saveAllHandler();
            }
          });
          return false;
        },
        onMount(mask, { close }) {
          maskRef = mask;
          const list = mask.querySelector('#mea-pick-list');
          const editor = mask.querySelector('#mea-quick-input');
          const syncSaveLabel = () => {
            const btn = mask.querySelector('[data-save]');
            if (!btn) return;
            btn.textContent = editor && window.State.stripHtml(editor.innerHTML) ? '保存新 MEA 并勾选' : '保存关联';
          };
          editor?.addEventListener('input', syncSaveLabel);
          syncSaveLabel();
          mask.querySelectorAll('[data-quick-tool]').forEach((btn) => {
            btn.addEventListener('mousedown', (event) => {
              event.preventDefault();
              window.RichEditor.active = editor;
              window.RichEditor.saveSelection();
            });
            btn.addEventListener('click', () => {
              const tool = btn.dataset.quickTool;
              if (tool === 'formula') window.RichEditor.openPad();
              else if (tool === 'image') window.RichEditor.insertImage({ copy: true, prefix: 'mea' });
              else if (tool === 'color') window.RichEditor.openColor(btn);
              else if (tool === 'handwriting') window.RichEditor.openHandwriting();
            });
          });
          const create = (silent) => {
            const html = window.State.sanitizeHtml(editor.innerHTML);
            const content = window.State.stripHtml(html);
            if (!content) return null;
            const mea = S().createMea(book.id);
            mea.content = html;
            S().save();
            const label = S().meaLabel(mea);
            const row = document.createElement('label');
            row.className = 'picker-row';
            row.innerHTML = `<input type="checkbox" value="${mea.id}" checked><div class="picker-main"><div class="picker-title">${label} · ${esc(window.State.truncate(content, 50))}</div><div class="picker-sub">${esc(window.State.truncate(content, 100))}</div></div>`;
            list.appendChild(row);
            editor.innerHTML = '';
            window.RichEditor.normalizeEditorFormatting(editor);
            syncSaveLabel();
            if (!silent) {
              editor.focus();
              window.Toast.ok(`已新建 ${label}`);
            }
            return mea;
          };
          mask.querySelector('#mea-quick-add')?.addEventListener('click', () => create(false));
          editor?.addEventListener('keydown', (event) => {
            if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
              event.preventDefault();
              create(false);
            }
          });
          mask.querySelector('[data-cancel]')?.addEventListener('click', () => close());
          const saveAssociations = () => {
            const ids = Array.from(mask.querySelectorAll('#mea-pick-list input:checked')).map((el) => el.value);
            target.meaLinks = ids;
            book.meas.forEach((item) => S().syncMeaLinks(book.id, item.id));
            S().touchQuestion(q);
            allowClose = true;
            close();
            if (done) done();
            window.Toast.ok(ids.length ? 'MEA 关联已保存' : '没有勾选任何 MEA');
          };
          saveAllHandler = () => {
            if (editor && window.State.stripHtml(editor.innerHTML) && !create(true)) return;
            saveAssociations();
          };
          mask.querySelector('[data-save]')?.addEventListener('click', () => {
            // 第一次点击：保存并勾选新 MEA，停留在关联页面继续选择；
            // 第二次点击：保存勾选结果并关闭
            if (editor && window.State.stripHtml(editor.innerHTML)) {
              const mea = create(true);
              if (!mea) return;
              window.Toast.ok(`已保存 ${S().meaLabel(mea)} 并勾选；可继续选择其他 MEA，再点一次「保存关联」`);
              return;
            }
            saveAssociations();
          });
        }
      });
      return modal;
    },

    openRelatedPicker(q, done) {
      const book = S().book();
      const selected = new Set(q.related || []);
      window.Modal.open({
        title: '关联相似 / 相关题目',
        body: `<div class="field"><label>勾选要互相跳转的题目</label>
          <div class="picker-list">
            ${book.questions.filter((item) => item.id !== q.id).map((item) => `<label class="picker-row">
              <input type="checkbox" value="${item.id}" ${selected.has(item.id) ? 'checked' : ''}>
              <div class="picker-main"><div class="picker-title">Q.${S().questionGlobalIndex(item.id, book.id)} · ${esc(item.date)} 第${item.seq}题</div>
              <div class="picker-sub">${esc(window.State.truncate(window.State.stripHtml(item.stem) || '（未填写题目）', 70))}</div></div>
            </label>`).join('') || '<div class="mea-empty">当前错题集只有这一道题</div>'}
          </div></div>`,
        footer: `<div class="spacer"></div><button class="btn btn-ghost" data-cancel>取消</button><button class="btn btn-primary" data-save>保存关联</button>`,
        onMount(mask, { close }) {
          mask.querySelector('[data-cancel]')?.addEventListener('click', close);
          mask.querySelector('[data-save]')?.addEventListener('click', () => {
            q.related = Array.from(mask.querySelectorAll('input:checked')).map((el) => el.value);
            S().touchQuestion(q);
            close();
            if (done) done();
            window.Toast.ok('相似题关联已保存');
          });
        }
      });
    },

    /* ================= dock ================= */
    renderDock() {
      const dock = document.getElementById('dock');
      if (!dock) return;
      const q = S().activeQuestion();
      if (!S().dock || !q) {
        document.body.classList.remove('dock-open');
        S().dock = null;
        return;
      }
      document.body.classList.add('dock-open');
      dock.querySelectorAll('.dock-tab').forEach((tab) => tab.classList.toggle('active', tab.dataset.dock === S().dock));
      dock.querySelectorAll('.dock-panel').forEach((panel) => panel.classList.remove('active'));
      const panel = document.getElementById(S().dock === 'answer' ? 'dock-answer' : 'dock-notes');
      if (panel) panel.classList.add('active');
      if (S().dock === 'answer') this.renderAnswerPanel();
      else this.renderNotesPanel();
      const banner = document.querySelector('.answer-hidden-banner');
      if (banner) {
        const open = S().dock === 'answer';
        banner.innerHTML = `${icon(open ? 'eye' : 'eyeOff')} <span>${open ? '答案已在右侧展开 · 按 A 收起' : (S().hasAnswer(q) ? '解答已隐藏 · 按 A 揭晓答案' : '该题目尚未上传解答 · 按 A 查看提示并录入')}</span>`;
      }
    },

    getActiveSolution(q) {
      return S().getSolution(q, S().answerSolutionId) || (q && q.solutions && q.solutions[0]) || null;
    },

    commitAnswerEditor(q) {
      if (!q) return;
      const editor = document.querySelector('#dock-answer .rich-editor[data-field="solution"]');
      const titleInput = document.querySelector('#dock-answer [data-solution-title]');
      // 以编辑器上标记的解法为准，避免 answerSolutionId 被其他操作改动后写错解法
      const displayedId = (editor && editor.dataset.solutionId)
        || (titleInput && titleInput.dataset.solutionId)
        || S().answerSolutionId;
      const displayedSubId = (editor && editor.dataset.subId)
        || (titleInput && titleInput.dataset.subId)
        || S().answerSubId
        || '';
      const solution = q.solutions.find((item) => item.id === displayedId) || this.getActiveSolution(q);
      if (!solution) return;
      if (editor && editor.isConnected) {
        const html = window.State.sanitizeHtml(editor.innerHTML);
        if (displayedSubId) {
          if (!solution.subAnswers) solution.subAnswers = {};
          solution.subAnswers[displayedSubId] = html;
        } else {
          solution.html = html;
        }
      }
      if (titleInput) {
        const title = titleInput.value.trim();
        if (title) solution.title = title;
      }
      S().answerSolutionId = solution.id;
      S().answerSubId = displayedSubId || null;
      S().touchQuestion(q);
    },

    solutionTabsHtml(q, active) {
      const tabs = q.solutions.map((solution) => `<button class="solution-tab ${solution.id === active.id ? 'active' : ''}" data-solution-id="${solution.id}" title="${esc(solution.title)}">${esc(solution.title)}</button>`).join('');
      const add = S().page === 'detail' ? '<button class="solution-tab add" data-add-solution>＋ 解法</button>' : '';
      return tabs + add;
    },

    subTabsHtml(q, activeSubId) {
      if (!q.subs.length) return '';
      const tabs = q.subs.map((sub) => `<button class="sub-tab ${sub.id === activeSubId ? 'active' : ''}" data-sub-tab="${sub.id}">${esc(sub.label || '')}</button>`);
      return `<div class="sub-tabs">${tabs.join('')}</div>`;
    },

    addSolution(q) {
      if (!q || S().page !== 'detail') return;
      this.commitAnswerEditor(q);
      const solution = {
        id: window.State.uid('sol'),
        title: `解法${q.solutions.length + 1}`,
        html: '',
        subAnswers: {}
      };
      q.solutions.push(solution);
      S().answerSolutionId = solution.id;
      S().editing = true;
      S().touchQuestion(q);
      this.renderDetail();
      this.renderDock();
      setTimeout(() => {
        const editor = document.querySelector('#dock-answer .rich-editor[data-field="solution"]');
        if (editor) editor.focus();
      }, 100);
    },

    async deleteSolution(q) {
      const solution = this.getActiveSolution(q);
      if (!q || !solution) return;
      if (q.solutions.length <= 1) {
        window.Toast.warn('至少保留一个解法');
        return;
      }
      const ok = await window.Modal.confirm({
        title: '删除解法',
        message: `确定删除“${solution.title}”吗？这个解法里的内容和蓝色行内注释都会删除。`,
        danger: true,
        okText: '删除解法'
      });
      if (!ok) return;
      q.solutions = q.solutions.filter((item) => item.id !== solution.id);
      q.notes.lineNotes = q.notes.lineNotes.filter((note) => note.solutionId !== solution.id);
      S().answerSolutionId = q.solutions[0].id;
      S().answerSubId = null;
      if (S().noteSolutionId === solution.id) S().noteSolutionId = q.solutions[0].id;
      S().touchQuestion(q);
      this.renderDetail();
      this.renderDock();
      window.Toast.ok('解法已删除');
    },

    reanchorLineNotes(q, solution, subId) {
      if (!q || !solution) return;
      const html = subId ? ((solution.subAnswers || {})[subId] || '') : solution.html;
      const lines = window.RichEditor.splitLines(html);
      const texts = lines.map((line) => line.text);
      q.notes.lineNotes.forEach((note) => {
        if ((note.solutionId || q.solutions[0].id) !== solution.id) return;
        if ((note.subId || '') !== (subId || '')) return;
        if (texts[note.lineIndex] === note.lineText) return;
        let best = -1;
        texts.forEach((text, index) => {
          if (text !== note.lineText) return;
          if (best < 0 || Math.abs(index - note.lineIndex) < Math.abs(best - note.lineIndex)) best = index;
        });
        if (best >= 0) note.lineIndex = best;
      });
    },

    renderAnswerPanel() {
      const q = S().activeQuestion();
      const panel = document.getElementById('dock-answer');
      if (!q || !panel) return;
      const active = this.getActiveSolution(q);
      if (!active) return;
      S().answerSolutionId = active.id;
      let activeSub = q.subs.find((sub) => sub.id === S().answerSubId) || null;
      if (!activeSub && q.subs.length) activeSub = q.subs[0];
      if (S().answerSubId !== (activeSub ? activeSub.id : null)) {
        S().answerSubId = activeSub ? activeSub.id : null;
      }
      const activeSubId = activeSub ? activeSub.id : '';
      const activeHtml = activeSub ? ((active.subAnswers || {})[activeSub.id] || '') : active.html;
      const activeLabel = activeSub ? (activeSub.label || '小问') : active.title;
      const canEdit = S().page === 'detail';
      const writtenCount = S().writtenSolutionCount(q);
      panel.innerHTML = `<div class="answer-head">
        <h2 class="answer-title">${icon('answer')} 解答 <span class="badge">${writtenCount ? `${writtenCount} 个解法` : '答案'}</span></h2>
        <div class="spacer"></div>
        ${canEdit ? `<button class="icon-btn" data-answer-edit title="编辑解答">${icon('edit')}</button>` : ''}
      </div>
      <p class="answer-sub">先自己回忆思路，再揭晓答案。按 A 可以开关这个侧栏，题目不会被遮挡。</p>
      <div class="solution-tabs">${this.solutionTabsHtml(q, active)}</div>
      ${this.subTabsHtml(q, activeSubId)}
      <div id="answer-content"></div>`;
      panel.querySelector('[data-answer-edit]')?.addEventListener('click', () => {
        this.commitAnswerEditor(q);
        S().editing = true;
        this.renderDetail();
        this.renderDock();
      });
      panel.querySelectorAll('[data-solution-id]').forEach((tab) => {
        tab.addEventListener('click', () => {
          if (tab.dataset.solutionId === active.id) return;
          if (S().editing) this.commitAnswerEditor(q);
          S().answerSolutionId = tab.dataset.solutionId;
          this.renderAnswerPanel();
        });
      });
      panel.querySelectorAll('[data-sub-tab]').forEach((tab) => {
        tab.addEventListener('click', () => {
          if ((tab.dataset.subTab || '') === activeSubId) return;
          if (S().editing) this.commitAnswerEditor(q);
          S().answerSubId = tab.dataset.subTab || null;
          this.renderAnswerPanel();
        });
      });
      panel.querySelector('[data-add-solution]')?.addEventListener('click', () => this.addSolution(q));
      const host = panel.querySelector('#answer-content');

      if (S().editing) {
        host.innerHTML = `
          <div class="field solution-title-field">
            <label>解法名称</label>
            <input class="input input-sm" data-solution-title data-solution-id="${active.id}" data-sub-id="${activeSubId}" value="${esc(active.title)}" placeholder="如：解法2 · 构造函数法">
          </div>
          <div class="answer-editor-wrap">
            <div class="rich-editor rich-answer" contenteditable="true" data-field="solution" data-solution-id="${active.id}" data-sub-id="${activeSubId}" data-placeholder="录入${esc(activeLabel)}，支持公式键盘和图片识别…">${activeHtml}</div>
          </div>
          <div class="inline-tools" style="opacity:1;position:static;margin-top:8px">
            <button class="btn btn-xs" data-tool="formula" data-scope="answer">∑ 公式</button>
            <button class="btn btn-xs" data-tool="color" data-scope="answer">${icon('color')} 颜色</button>
            <button class="btn btn-xs" data-tool="image" data-scope="answer">${icon('image')} 图片识别</button>
            <button class="btn btn-xs" data-tool="handwriting" data-scope="answer">${icon('pen')} 手写</button>
            ${q.solutions.length > 1 ? `<button class="btn btn-xs btn-danger" data-delete-solution>${icon('trash')} 删除本解法</button>` : ''}
            <span style="flex:1"></span>
            <button class="btn btn-xs btn-primary" data-answer-done>${icon('check')} 完成</button>
          </div>`;
        const titleInput = host.querySelector('[data-solution-title]');
        titleInput?.addEventListener('input', () => {
          const title = titleInput.value.trim();
          if (title) active.title = title;
          const tab = panel.querySelector(`[data-solution-id="${active.id}"]`);
          if (tab) tab.textContent = title || active.title;
          S().touchQuestion(q);
        });
        titleInput?.addEventListener('blur', () => {
          if (!titleInput.value.trim()) titleInput.value = active.title;
        });
        const editor = host.querySelector('.rich-editor');
        const commit = () => {
          if (!editor || !editor.isConnected) return;
          if (activeSubId) {
            if (!active.subAnswers) active.subAnswers = {};
            active.subAnswers[activeSubId] = editor.innerHTML;
          } else {
            active.html = editor.innerHTML;
          }
          S().touchQuestion(q);
        };
        editor?.addEventListener('input', commit);
        editor?.addEventListener('blur', commit);
        host.querySelectorAll('[data-tool]').forEach((btn) => {
          btn.addEventListener('mousedown', (event) => {
            event.preventDefault();
            if (editor) {
              window.RichEditor.active = editor;
              window.RichEditor.saveSelection();
            }
          });
          btn.addEventListener('click', () => {
            const tool = btn.dataset.tool;
            if (tool === 'formula') window.RichEditor.openPad();
            else if (tool === 'color') window.RichEditor.openColor(btn);
            else if (tool === 'image') window.RichEditor.insertImage({ copy: true, prefix: 'answer' });
            else if (tool === 'handwriting') window.RichEditor.openHandwriting();
          });
        });
        host.querySelector('[data-delete-solution]')?.addEventListener('click', () => this.deleteSolution(q));
        host.querySelector('[data-answer-done]')?.addEventListener('click', () => {
          commit();
          S().editing = false;
          S().save();
          this.renderDetail();
          this.renderDock();
        });
        return;
      }

      if (!S().hasAnswer(q)) {
        host.innerHTML = `<div class="answer-empty">
          <div class="empty-icon">${icon('answer')}</div>
          <h3>该题目尚未上传解答</h3>
          <p>点下面按钮录入解答，或上传解答图片自动识别文字。<br>也可以点上方“＋ 解法”添加解法2、解法3。</p>
          <button class="btn btn-primary" data-upload-answer>${icon('edit')} 录入解答</button>
        </div>`;
        host.querySelector('[data-upload-answer]')?.addEventListener('click', () => {
          if (S().page === 'review') {
            window.App.openQuestion(q.id, S().activeBook);
            setTimeout(() => window.App.openDock('answer'), 120);
            return;
          }
          S().answerSolutionId = active.id;
          S().editing = true;
          this.renderDetail();
          this.renderDock();
        });
        return;
      }

      if (!window.State.stripHtml(activeHtml)) {
        host.innerHTML = `<div class="answer-empty">
          <div class="empty-icon">${icon('answer')}</div>
          <h3>“${esc(activeLabel)}”还没有内容</h3>
          <p>${activeSub ? '这个解法下这个小问还没有解答。' : '这道题已经有其他解法。可以继续录入当前解法，或切换上面的解法标签。'}</p>
          ${canEdit ? `<button class="btn btn-primary" data-upload-answer>${icon('edit')} 录入 ${esc(activeLabel)}</button>` : ''}
        </div>`;
        host.querySelector('[data-upload-answer]')?.addEventListener('click', () => {
          S().answerSolutionId = active.id;
          S().answerSubId = activeSubId || null;
          S().editing = true;
          this.renderDetail();
          this.renderDock();
        });
        return;
      }

      const lines = window.RichEditor.splitLines(activeHtml);
      this.reanchorLineNotes(q, active, activeSubId);
      const notes = q.notes.lineNotes.filter((note) => (note.solutionId || q.solutions[0].id) === active.id && (note.subId || '') === activeSubId);
      host.innerHTML = `<div class="answer-body reveal">${lines.map((line, index) => {
        const above = notes.filter((note) => note.lineIndex === index && note.position === 'above');
        const below = notes.filter((note) => note.lineIndex === index && note.position === 'below');
        return `<div class="answer-line${line.text.trim() ? '' : ' answer-line-blank'}" data-line="${index}">
          <div class="line-tools">
            <button data-add-line-note="above" title="在这一行上方加注释">↑</button>
            <button data-add-line-note="below" title="在这一行下方加注释">↓</button>
          </div>
          ${above.map((note) => this.lineNoteHtml(note)).join('')}
          <div class="line-content">${window.RichEditor.renderJumps(line.html, S().activeBook)}</div>
          ${below.map((note) => this.lineNoteHtml(note)).join('')}
        </div>`;
      }).join('')}</div>
      <p class="answer-sub" style="margin-top:14px">悬停某一行，点 ↑ / ↓ 可以在该行上方或下方添加蓝色注释。</p>`;
      this.bindAnswerNotes(host, q, active, activeSubId);
    },

    lineNoteHtml(note) {
      return `<div class="line-note" data-note-id="${note.id}" data-note-position="${note.position}">
        <span class="note-tag">${icon('note')} 笔记 · ${note.position === 'above' ? '上方' : '下方'}</span>
        <span class="note-body">${window.RichEditor.renderJumps(note.html, S().activeBook)}</span>
        <span class="note-actions">
          <button data-edit-note="${note.id}" title="编辑">${icon('edit')}</button>
          <button data-delete-note="${note.id}" title="删除">${icon('trash')}</button>
        </span>
      </div>`;
    },

    bindAnswerNotes(host, q, solution, subId) {
      host.querySelectorAll('[data-add-line-note]').forEach((btn) => {
        btn.addEventListener('click', (event) => {
          event.stopPropagation();
          const line = btn.closest('.answer-line');
          this.openInlineNote(q, Number(line.dataset.line), btn.dataset.addLineNote, null, solution.id, subId);
        });
      });
      host.querySelectorAll('.line-note').forEach((noteEl) => {
        const note = q.notes.lineNotes.find((item) => item.id === noteEl.dataset.noteId);
        if (!note) return;
        noteEl.querySelector('.note-body')?.addEventListener('click', () => {
          this.openInlineNote(q, note.lineIndex, note.position, note, note.solutionId, note.subId || '');
        });
        noteEl.querySelector('[data-edit-note]')?.addEventListener('click', (event) => {
          event.stopPropagation();
          this.openInlineNote(q, note.lineIndex, note.position, note, note.solutionId, note.subId || '');
        });
        noteEl.querySelector('[data-delete-note]')?.addEventListener('click', async (event) => {
          event.stopPropagation();
          const ok = await window.Modal.confirm({ title: '删除注释', message: '确定删除这条蓝色行内注释吗？', danger: true, okText: '删除' });
          if (!ok) return;
          q.notes.lineNotes = q.notes.lineNotes.filter((item) => item.id !== note.id);
          S().touchQuestion(q);
          this.renderDock();
        });
      });
    },

    openInlineNote(q, lineIndex, position, existing, solutionId, subId) {
      const line = document.querySelector(`.answer-line[data-line="${lineIndex}"]`);
      if (!line) return;
      line.querySelectorAll('.inline-note-editor').forEach((el) => el.remove());
      const box = document.createElement('div');
      box.className = 'inline-note-editor';
      box.innerHTML = `
        <div class="rich-editor rich-note" contenteditable="true" data-placeholder="写下这一步的想法、易错点或思路…">${existing ? existing.html : ''}</div>
        <div class="note-edit-actions">
          <button class="btn btn-xs" data-note-tool="formula">∑ 公式</button>
          <button class="btn btn-xs" data-note-tool="image">${icon('image')} 图片识别</button>
          <button class="btn btn-xs" data-note-tool="color">${icon('color')} 颜色</button>
          <button class="btn btn-xs" data-note-tool="handwriting">${icon('pen')} 手写</button>
          <span style="flex:1"></span>
          <button class="btn btn-xs btn-ghost" data-note-cancel>取消</button>
          <button class="btn btn-xs btn-primary" data-note-save>${icon('check')} 保存</button>
        </div>`;
      const content = line.querySelector('.line-content');
      if (position === 'above') line.insertBefore(box, content);
      else line.insertBefore(box, content.nextSibling);
      const editor = box.querySelector('.rich-editor');
      editor.focus();
      window.RichEditor.active = editor;
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
      selection.removeAllRanges();
      selection.addRange(range);
      box.querySelectorAll('[data-note-tool]').forEach((btn) => {
        btn.addEventListener('mousedown', (event) => {
          event.preventDefault();
          window.RichEditor.active = editor;
          window.RichEditor.saveSelection();
        });
        btn.addEventListener('click', () => {
          const tool = btn.dataset.noteTool;
          if (tool === 'formula') window.RichEditor.openPad();
          else if (tool === 'color') window.RichEditor.openColor(btn);
          else if (tool === 'image') window.RichEditor.insertImage({ copy: false, prefix: 'note' });
          else if (tool === 'handwriting') window.RichEditor.openHandwriting();
        });
      });
      box.querySelector('[data-note-cancel]')?.addEventListener('click', () => box.remove());
      box.querySelector('[data-note-save]')?.addEventListener('click', () => {
        const html = window.State.sanitizeHtml(editor.innerHTML);
        if (!window.State.stripHtml(html)) {
          if (existing) {
            q.notes.lineNotes = q.notes.lineNotes.filter((item) => item.id !== existing.id);
            S().touchQuestion(q);
            this.renderDock();
          } else {
            box.remove();
          }
          return;
        }
        const lineText = window.State.stripHtml(line.querySelector('.line-content')?.innerHTML || '');
        const targetSolutionId = existing && existing.solutionId
          ? existing.solutionId
          : (solutionId || S().answerSolutionId || (q.solutions[0] && q.solutions[0].id) || '');
        const targetSubId = existing ? (existing.subId || '') : (subId || S().answerSubId || '');
        if (existing) {
          existing.html = html;
          existing.position = position;
          existing.lineText = lineText;
          existing.lineIndex = lineIndex;
          existing.solutionId = targetSolutionId;
          existing.subId = targetSubId;
        } else {
          q.notes.lineNotes.push({
            id: window.State.uid('ln'),
            solutionId: targetSolutionId,
            subId: targetSubId,
            lineIndex,
            lineText,
            position,
            html,
            createdAt: Date.now()
          });
        }
        S().touchQuestion(q);
        this.renderDock();
        window.Toast.ok('注释已保存');
      });
    },

    renderNotesPanel() {
      const q = S().activeQuestion();
      const panel = document.getElementById('dock-notes');
      if (!q || !panel) return;
      q.solutions.forEach((solution) => {
        this.reanchorLineNotes(q, solution, '');
        q.subs.forEach((sub) => this.reanchorLineNotes(q, solution, sub.id));
      });
      const noteSolution = q.solutions.find((solution) => solution.id === S().noteSolutionId)
        || q.solutions.find((solution) => solution.id === S().answerSolutionId)
        || q.solutions[0];
      S().noteSolutionId = noteSolution.id;
      const notes = q.notes.lineNotes.filter((note) => (note.solutionId || q.solutions[0].id) === noteSolution.id);
      const subIndex = (subId) => {
        if (!subId) return -1;
        const index = q.subs.findIndex((sub) => sub.id === subId);
        return index < 0 ? q.subs.length : index;
      };
      const sortedNotes = notes.slice().sort((a, b) => subIndex(a.subId) - subIndex(b.subId) || a.lineIndex - b.lineIndex);
      panel.innerHTML = `<div class="answer-head">
        <h2 class="answer-title">${icon('note')} 笔记 <span class="badge">N</span></h2>
        <div class="spacer"></div>
      </div>
      <p class="answer-sub">笔记按解法分开；切换下面的解法，只看这个解法的总笔记和行内注释。</p>
      <div class="solution-tabs">${q.solutions.map((solution) => `<button class="solution-tab ${solution.id === noteSolution.id ? 'active' : ''}" data-note-solution-id="${solution.id}">${esc(solution.title)}</button>`).join('')}</div>
      <div class="note-section">
        <div class="note-section-title">总笔记 · ${esc(noteSolution.title)} <span class="line"></span></div>
        <div class="note-editor-wrap">
          <div class="rich-editor rich-note" contenteditable="true" data-field="general-note" data-placeholder="这个解法的整体思路、易错点、下次怎么想…">${noteSolution.generalNote || ''}</div>
        </div>
        <div class="inline-tools" style="opacity:1;position:static;margin-top:6px">
          <button class="btn btn-xs" data-note-panel-tool="formula">∑ 公式</button>
          <button class="btn btn-xs" data-note-panel-tool="image">${icon('image')} 图片识别</button>
          <button class="btn btn-xs" data-note-panel-tool="color">${icon('color')} 颜色</button>
          <button class="btn btn-xs" data-note-panel-tool="handwriting">${icon('pen')} 手写</button>
        </div>
      </div>
      <div class="note-section">
        <div class="note-section-title">行内注释 · ${esc(noteSolution.title)} <span class="line"></span><span class="muted" style="font-size:9px">${notes.length} 条</span></div>
        <div class="note-line-list">
          ${sortedNotes.length ? sortedNotes.map((note) => {
            const sub = q.subs.find((item) => item.id === note.subId);
            return `<div class="note-line-item" data-goto-note="${note.id}">
              <div class="where">${icon('note')} ${esc(noteSolution.title)}${sub ? ` · ${esc(sub.label || '')}` : ''} · 第 ${note.lineIndex + 1} 行 · ${note.position === 'above' ? '上方' : '下方'}</div>
              <div class="excerpt">${esc(window.State.truncate(note.lineText || '（空行）', 42))}</div>
              <div class="content">${window.RichEditor.renderJumps(note.html, S().activeBook)}</div>
            </div>`;
          }).join('') : '<div class="note-empty">这个解法还没有行内注释。按 A 打开答案，把鼠标移到某一行，点 ↑ 或 ↓。</div>'}
        </div>
      </div>`;
      const editor = panel.querySelector('[data-field="general-note"]');
      const commitNote = () => {
        if (!editor) return;
        noteSolution.generalNote = editor.innerHTML;
        S().touchQuestion(q);
      };
      editor?.addEventListener('input', commitNote);
      editor?.addEventListener('blur', commitNote);
      panel.querySelectorAll('[data-note-solution-id]').forEach((tab) => {
        tab.addEventListener('click', () => {
          if (tab.dataset.noteSolutionId === noteSolution.id) return;
          commitNote();
          S().noteSolutionId = tab.dataset.noteSolutionId;
          this.renderDock();
        });
      });
      panel.querySelectorAll('[data-note-panel-tool]').forEach((btn) => {
        btn.addEventListener('mousedown', (event) => {
          event.preventDefault();
          if (editor) { window.RichEditor.active = editor; window.RichEditor.saveSelection(); }
        });
        btn.addEventListener('click', () => {
          const tool = btn.dataset.notePanelTool;
          if (tool === 'formula') window.RichEditor.openPad();
          else if (tool === 'color') window.RichEditor.openColor(btn);
          else if (tool === 'image') window.RichEditor.insertImage({ copy: false, prefix: 'note' });
          else if (tool === 'handwriting') window.RichEditor.openHandwriting();
        });
      });
      panel.querySelectorAll('[data-goto-note]').forEach((el) => {
        el.addEventListener('click', () => {
          const note = notes.find((item) => item.id === el.dataset.gotoNote);
          if (!note) return;
          S().answerSolutionId = note.solutionId || (q.solutions[0] && q.solutions[0].id);
          S().answerSubId = note.subId || null;
          S().noteSolutionId = S().answerSolutionId;
          window.App.openDock('answer');
          setTimeout(() => {
            const line = document.querySelector(`.answer-line[data-line="${note.lineIndex}"]`);
            if (line) {
              line.scrollIntoView({ block: 'center', behavior: 'smooth' });
              line.animate([{ background: 'color-mix(in srgb, var(--note) 22%, transparent)' }, { background: 'transparent' }], { duration: 1400 });
            }
          }, 80);
        });
      });
    },

    /* ================= MEA ================= */
    renderMea() {
      document.getElementById('page-container').innerHTML = `<div class="page page-wide">
        <div class="page-head">
          <div>
            <h1>MEA · Mustn't Error Again</h1>
            <p class="sub">记录“绝不能再错”的小知识点和错误点，按高数 / 线代分组显示。</p>
          </div>
          <div class="spacer"></div>
          <button class="btn btn-primary" data-add-mea>${icon('plus')} 新增 MEA</button>
        </div>
        <div class="quick-search" style="max-width:420px;margin-bottom:16px">
          ${icon('search')}<input id="mea-search" placeholder="搜索 MEA 内容或关联题目…" value="${esc(S().meaQuery || '')}">
        </div>
        <div id="mea-sections"></div>
      </div>`;
      const renderSections = () => {
        const host = document.getElementById('mea-sections');
        if (!host) return;
        const query = (S().meaQuery || '').trim().toLowerCase();
        host.innerHTML = ['gs', 'xd'].map((bookId) => {
          const book = S().book(bookId);
          let items = book.meas.slice().sort((a, b) => (a.number - b.number) || ((Number(a.repeatIndex) || 1) - (Number(b.repeatIndex) || 1)));
          if (query) {
            items = items.filter((mea) => {
              const hay = [window.State.stripHtml(mea.content), ...mea.links.map((id) => {
                const q = S().findQuestion(id, bookId);
                return q ? window.State.stripHtml(q.stem) : '';
              })].join(' ').toLowerCase();
              return hay.includes(query);
            });
          }
          return `<section class="mea-book-section">
            <div class="mea-book-head">
              <h2>${esc(book.name)}</h2>
              <span class="count">${book.meas.length} 条</span>
              <span class="line"></span>
              <button class="btn btn-sm" data-add-mea-book="${bookId}">${icon('plus')} 新增</button>
            </div>
            <div class="mea-list">
              ${items.length ? items.map((mea) => {
                const links = mea.links.map((id) => S().findQuestion(id, bookId)).filter(Boolean).map((q) => questionChip(q, bookId)).join('');
                const repeat = Number(mea.repeatIndex) > 1;
                return `<div class="mea-row ${repeat ? 'mea-repeat' : ''}" data-mea-row="${mea.id}" data-book="${bookId}">
                  <div class="num">${mea.number}<small>${S().meaLabel(mea)}</small></div>
                  <div>
                    <div class="mea-content">${window.RichEditor.renderJumps(mea.content || '<span style="color:var(--ink-faint)">（空条目，点右侧编辑）</span>', bookId)}</div>
                    ${links ? `<div class="mea-links">${links}</div>` : '<div class="mea-links"><span class="muted" style="font-size:10px">还没有关联例题</span></div>'}
                  </div>
                  <div class="mea-side">
                    <button class="icon-btn" data-repeat-mea="${mea.id}" data-book="${bookId}" title="又错了一次 · 新增重复记录">${icon('repeat')}</button>
                    <button class="icon-btn" data-edit-mea="${mea.id}" data-book="${bookId}" title="编辑">${icon('edit')}</button>
                    <button class="icon-btn danger" data-delete-mea="${mea.id}" data-book="${bookId}" title="删除">${icon('trash')}</button>
                  </div>
                </div>`;
              }).join('') : '<div class="mea-empty">这里还没有 MEA 条目</div>'}
            </div>
          </section>`;
        }).join('');
      };
      renderSections();
      document.getElementById('mea-search')?.addEventListener('input', (event) => {
        S().meaQuery = event.target.value;
        clearTimeout(searchTimer);
        searchTimer = setTimeout(renderSections, 120);
      });
    },

    openMeaEditor(mea, bookId, options = {}) {
      const book = S().book(bookId);
      const isNew = options.isNew !== undefined ? !!options.isNew : !mea;
      const draft = mea || {
        id: window.State.uid('mea'),
        number: S().nextMeaNumber(bookId),
        repeatIndex: 1,
        content: '',
        links: [],
        createdAt: Date.now(),
        updatedAt: Date.now()
      };
      const repeat = Number(draft.repeatIndex) > 1;
      const label = S().meaLabel(draft);
      let allowClose = false;
      let maskRef = null;
      let initialContent = '';
      let initialLinks = '';
      let saveHandler = null;
      window.Modal.open({
        title: options.repeat ? `重复 MEA · ${label}` : (isNew ? `新增 MEA · ${label}` : `编辑 MEA · ${label}`),
        size: 'lg',
        body: `
          ${repeat ? `<div class="mea-repeat-banner">第 ${draft.repeatIndex} 次重复 · 编号仍为 M.${draft.number} · 保存后显示为蓝色</div>` : ''}
          <div class="field" style="margin-bottom:12px"><label>MEA 内容（${repeat ? '重复记录 · 蓝色显示' : '默认红色，可手动改色'}）</label>
            <div class="note-editor-wrap"><div class="rich-editor rich-mea mea-edit-content ${repeat ? 'mea-repeat-editor' : ''}" contenteditable="true" id="mea-edit-content" data-placeholder="例如：移项一定要变号，从左边移到右边，加变减、减变加。">${draft.content}</div></div>
            <div class="inline-tools" style="opacity:1;position:static;margin-top:6px">
              <button class="btn btn-xs" data-mea-tool="formula">∑ 公式</button>
              <button class="btn btn-xs" data-mea-tool="image">${icon('image')} 图片识别</button>
              <button class="btn btn-xs" data-mea-tool="color">${icon('color')} 颜色</button>
              <button class="btn btn-xs" data-mea-tool="handwriting">${icon('pen')} 手写</button>
            </div>
          </div>
          <div class="field"><label>关联例题（手动选择）</label>
            <input class="input input-sm" id="mea-link-search" placeholder="搜索题目…" style="margin-bottom:6px">
            <div class="picker-list" id="mea-link-list">
              ${book.questions.map((q) => `<label class="picker-row" data-search="${esc((window.State.stripHtml(q.stem) + q.chapters.join(' ') + q.date).toLowerCase())}">
                <input type="checkbox" value="${q.id}" ${draft.links.includes(q.id) ? 'checked' : ''}>
                <div class="picker-main"><div class="picker-title">Q.${S().questionGlobalIndex(q.id, bookId)} · ${esc(q.date)} 第${q.seq}题</div>
                <div class="picker-sub">${esc(window.State.truncate(window.State.stripHtml(q.stem) || '（未填写题目）', 90))}</div></div>
              </label>`).join('') || '<div class="mea-empty">当前错题集还没有题目</div>'}
            </div>
          </div>`,
        footer: `${isNew ? '' : `<button class="btn btn-danger" data-delete>${icon('trash')} 删除本条</button>`}<div class="spacer"></div><button class="btn btn-ghost" data-cancel>取消</button><button class="btn btn-primary" data-save>${icon('check')} 保存</button>`,
        beforeClose() {
          if (allowClose || !maskRef) return true;
          const editor = maskRef.querySelector('#mea-edit-content');
          const content = window.State.sanitizeHtml(editor ? editor.innerHTML : '');
          const links = Array.from(maskRef.querySelectorAll('#mea-link-list input:checked'))
            .map((el) => el.value).sort().join('|');
          if (content === initialContent && links === initialLinks) return true;
          showUnsavedGuard(maskRef, {
            title: '当前 MEA 尚未保存',
            message: '直接退出会丢失刚才编辑的内容。可以继续编辑后手动保存，或直接保存并退出。',
            onDiscard() {
              allowClose = true;
              window.Modal.close();
            },
            onSave() {
              if (saveHandler) saveHandler();
            }
          });
          return false;
        },
        onMount(mask, { close }) {
          maskRef = mask;
          const editor = mask.querySelector('#mea-edit-content');
          initialContent = window.State.sanitizeHtml(editor.innerHTML);
          initialLinks = Array.from(mask.querySelectorAll('#mea-link-list input:checked')).map((el) => el.value).sort().join('|');
          mask.querySelectorAll('[data-mea-tool]').forEach((btn) => {
            btn.addEventListener('mousedown', (event) => {
              event.preventDefault();
              window.RichEditor.active = editor;
              window.RichEditor.saveSelection();
            });
            btn.addEventListener('click', () => {
              const tool = btn.dataset.meaTool;
              if (tool === 'formula') window.RichEditor.openPad();
              else if (tool === 'image') window.RichEditor.insertImage({ copy: true, prefix: 'mea' });
              else if (tool === 'handwriting') window.RichEditor.openHandwriting();
              else window.RichEditor.openColor(btn);
            });
          });
          mask.querySelector('#mea-link-search')?.addEventListener('input', (event) => {
            const q = event.target.value.trim().toLowerCase();
            mask.querySelectorAll('#mea-link-list .picker-row').forEach((row) => {
              row.style.display = !q || (row.dataset.search || '').includes(q) ? '' : 'none';
            });
          });
          mask.querySelector('[data-cancel]')?.addEventListener('click', () => close());
          mask.querySelector('[data-delete]')?.addEventListener('click', async () => {
            const ok = await window.Modal.confirm({ title: '删除 MEA', message: '删除后，所有题目里对这条 MEA 的引用也会一并移除。', danger: true, okText: '删除' });
            if (!ok) return;
            S().deleteMea(draft.id, bookId);
            allowClose = true;
            close();
            window.App.render();
            window.Toast.ok('MEA 已删除');
          });
          const saveMea = () => {
            draft.content = window.State.sanitizeHtml(editor.innerHTML);
            draft.links = Array.from(mask.querySelectorAll('#mea-link-list input:checked')).map((el) => el.value);
            draft.updatedAt = Date.now();
            if (isNew) book.meas.push(draft);
            book.questions.forEach((question) => {
              const has = draft.links.includes(question.id);
              const index = question.meaLinks.indexOf(draft.id);
              if (has && index < 0) question.meaLinks.push(draft.id);
              if (!has && index >= 0) question.meaLinks.splice(index, 1);
            });
            S().syncMeaLinks(bookId, draft.id);
            S().save();
            allowClose = true;
            close();
            window.App.render();
            window.Toast.ok(isNew ? `已新增 ${S().meaLabel(draft)}` : `MEA ${S().meaLabel(draft)} 已保存`);
          };
          saveHandler = saveMea;
          mask.querySelector('[data-save]')?.addEventListener('click', saveMea);
        }
      });
    },

    openMeaRepeat(source, bookId) {
      if (!source) return;
      const book = S().book(bookId);
      const group = book.meas.filter((mea) => mea.number === source.number);
      const repeatIndex = group.reduce((max, mea) => Math.max(max, Number(mea.repeatIndex) || 1), 1) + 1;
      const draft = {
        id: window.State.uid('mea'),
        number: source.number,
        repeatIndex,
        content: source.content,
        links: (source.links || []).slice(),
        createdAt: Date.now(),
        updatedAt: Date.now()
      };
      this.openMeaEditor(draft, bookId, { isNew: true, repeat: true });
    },

    showMeaByNumber(anchor, num, bookId) {
      const mea = S().findMeaByNumber(num, bookId);
      if (!mea) {
        window.Toast.warn(`没有找到 M.${num}`);
        return;
      }
      this.showMeaPopover(anchor, mea, bookId);
    },

    showMeaPopover(anchor, mea, bookId) {
      const label = S().meaLabel(mea);
      const links = mea.links.map((id) => S().findQuestion(id, bookId)).filter(Boolean);
      const pop = window.Popover.show(anchor, `
        <div class="pop-title">${icon('target')} MEA · ${label}</div>
        <div class="pop-content">${window.RichEditor.renderJumps(mea.content || '<span class="muted">（空条目）</span>', bookId)}</div>
        ${links.length ? `<div style="margin-top:8px;display:flex;gap:4px;flex-wrap:wrap">${links.map((q) => questionChip(q, bookId)).join('')}</div>` : ''}
        <div class="pop-foot"><button class="btn btn-xs" data-open-mea-page="${mea.id}" data-book="${bookId}">打开完整条目</button></div>
      `, {
        onMount(el) {
          el.querySelector('[data-open-mea-page]')?.addEventListener('click', () => {
            window.Popover.close();
            window.App.go('mea');
            setTimeout(() => Pages.highlightMea(mea.id), 120);
          });
        }
      });
      return pop;
    },

    highlightMea(meaId) {
      const row = document.querySelector(`[data-mea-row="${meaId}"]`);
      if (!row) return;
      row.scrollIntoView({ block: 'center', behavior: 'smooth' });
      row.classList.add('highlight');
      setTimeout(() => row.classList.remove('highlight'), 2200);
    },

    openQuestionByNumber(num, bookId) {
      const q = S().findQuestionByNumber(num, bookId);
      if (!q) {
        window.Toast.warn(`没有找到 Q.${num}`);
        return;
      }
      window.App.openQuestion(q.id, bookId);
    },

    openQuestionByDateSeq(date, seq, bookId) {
      const q = S().findQuestionByDateSeq(date, seq, bookId);
      if (!q) {
        window.Toast.warn(`没有找到 ${date} 第${seq}题`);
        return;
      }
      window.App.openQuestion(q.id, bookId);
    },

    /* ================= review ================= */
    renderReview() {
      const list = S().questions();
      if (!list.length) {
        document.getElementById('page-container').innerHTML = `<div class="page">${emptyState('还没有可复习的题', '先去错题本录入几道题，再回来随机抽题。', `<button class="btn btn-primary" data-go-list>去录入</button>`)}</div>`;
        document.querySelector('[data-go-list]')?.addEventListener('click', () => window.App.go('list'));
        return;
      }
      if (!S().reviewQuestionId || !list.some((q) => q.id === S().reviewQuestionId)) {
        S().reviewQuestionId = list[Math.floor(Math.random() * list.length)].id;
      }
      const q = list.find((item) => item.id === S().reviewQuestionId);
      const index = S().questionGlobalIndex(q.id);
      document.getElementById('page-container').innerHTML = `<div class="page">
        <div class="page-head">
          <div><h1>随机复习 · ${esc(S().book().name)}</h1><p class="sub">答案默认隐藏。先自己回想，再按 A 揭晓。</p></div>
          <div class="spacer"></div>
          <button class="btn" data-review-next>${icon('shuffle')} 换一题</button>
          ${starButton(q.starred, 'question', q.id)}
        </div>
        <div class="block-card" style="margin-bottom:12px">
          <div class="block-label"><span class="dot"></span>题目 · Q.${index} · ${esc(q.date)} 第${q.seq}题 ${q.chapters.length ? `· ${esc(q.chapters.join(' / '))}` : ''}</div>
          <div class="rich-editor rich-question" contenteditable="false">${window.RichEditor.renderJumps(q.stem, S().activeBook)}</div>
          ${q.options.length ? `<div class="options-list" style="margin-top:10px">${q.options.map((o) => `<div class="option-row"><div class="option-label">${esc(o.label)}</div><div class="row-content"><div class="rich-editor" contenteditable="false">${window.RichEditor.renderJumps(o.html, S().activeBook)}</div>${o.meaLinks.length ? `<div class="row-chips">${o.meaLinks.map((id) => meaChip(id, S().activeBook)).join('')}</div>` : ''}</div><div class="row-side">${starButton(o.starred, 'option', q.id, o.id)}</div></div>`).join('')}</div>` : ''}
          ${q.subs.length ? `<div class="subs-list" style="margin-top:10px">${q.subs.map((s) => `<div class="sub-row"><div class="sub-label">${esc(s.label)}</div><div class="row-content"><div class="rich-editor" contenteditable="false">${window.RichEditor.renderJumps(s.html, S().activeBook)}</div>${s.meaLinks.length ? `<div class="row-chips">${s.meaLinks.map((id) => meaChip(id, S().activeBook)).join('')}</div>` : ''}</div><div class="row-side">${starButton(s.starred, 'sub', q.id, s.id)}</div></div>`).join('')}</div>` : ''}
          ${q.meaLinks.length ? `<div class="row-chips" style="margin-top:10px">${q.meaLinks.map((id) => meaChip(id, S().activeBook)).join('')}</div>` : ''}
        </div>
        <div class="answer-hidden-banner" data-open-answer>${icon('eyeOff')} <span>${S().hasAnswer(q) ? '答案已隐藏 · 按 A 或点这里揭晓' : '该题目尚未上传解答 · 按 A 查看'}</span></div>
      </div>`;
      document.querySelector('[data-review-next]')?.addEventListener('click', () => {
        let next = q;
        if (list.length > 1) {
          do { next = list[Math.floor(Math.random() * list.length)]; } while (next.id === q.id);
        }
        S().reviewQuestionId = next.id;
        S().answerSolutionId = null;
        S().dock = null;
        document.body.classList.remove('dock-open');
        this.renderReview();
        if (window.App) window.App.updateNav();
      });
      document.querySelector('[data-open-answer]')?.addEventListener('click', () => window.App.openDock('answer'));
    },

    /* ================= search ================= */
    renderSearch() {
      document.getElementById('page-container').innerHTML = `<div class="page page-wide">
        <div class="page-head">
          <div><h1>全局搜索</h1><p class="sub">搜索题目、章节、答案、笔记、MEA 内容；支持当前错题集或全部错题集。</p></div>
          <div class="spacer"></div>
          <div class="segmented" id="search-scope">
            <button data-scope="current" class="${S().searchScope === 'current' ? 'active' : ''}">当前错题集</button>
            <button data-scope="all" class="${S().searchScope === 'all' ? 'active' : ''}">全部</button>
          </div>
        </div>
        <div class="search-hero">
          <div class="quick-search">${icon('search')}<input id="search-input" placeholder="输入关键词，例如：变号、罗尔、矩阵…" value="${esc(S().searchQuery || '')}"></div>
          <button class="btn btn-primary" id="search-btn">${icon('search')} 搜索</button>
        </div>
        <div id="search-results"></div>
      </div>`;
      const results = document.getElementById('search-results');
      const run = () => {
        const query = (S().searchQuery || '').trim();
        if (!query) {
          results.innerHTML = `<div class="empty-state"><div class="empty-art">${icon('search')}</div><h3>输入关键词开始搜索</h3><p>题目、章节、解答、整题笔记、行内注释、MEA 都会被搜索。</p></div>`;
          return;
        }
        const ids = S().searchScope === 'all' ? ['gs', 'xd'] : [S().activeBook];
        const lower = query.toLowerCase();
        const found = [];
        ids.forEach((bookId) => {
          const book = S().book(bookId);
          book.questions.forEach((q) => {
            const idx = S().questionGlobalIndex(q.id, bookId);
            const push = (type, text, extra) => {
              if (!text) return;
              if (text.toLowerCase().includes(lower)) found.push({ type, bookId, qid: q.id, index: idx, text, q, ...(extra || {}) });
            };
            const stemText = window.State.stripHtml(q.stem);
            const chapterMatch = q.chapters.some((ch) => ch.toLowerCase().includes(lower));
            if (chapterMatch && !stemText.toLowerCase().includes(lower)) {
              push('question', `章节：${q.chapters.join(' / ')}`);
            }
            push('question', stemText);
            q.options.forEach((o) => push('question', window.State.stripHtml(o.html)));
            q.subs.forEach((s) => push('question', window.State.stripHtml(s.html)));
            q.solutions.forEach((solution) => {
              push('answer', window.State.stripHtml(solution.html), { solutionId: solution.id, solutionTitle: solution.title });
              q.subs.forEach((sub) => {
                const subHtml = (solution.subAnswers || {})[sub.id];
                push('answer', window.State.stripHtml(subHtml || ''), {
                  solutionId: solution.id,
                  solutionTitle: `${solution.title} · ${sub.label || ''}`,
                  subId: sub.id
                });
              });
            });
            q.solutions.forEach((solution) => {
              push('note', window.State.stripHtml(solution.generalNote || ''), { solutionId: solution.id, solutionTitle: solution.title });
            });
            q.notes.lineNotes.forEach((note) => {
              const solution = q.solutions.find((item) => item.id === note.solutionId) || q.solutions[0];
              push('note', window.State.stripHtml(note.html), { solutionId: note.solutionId, solutionTitle: solution ? solution.title : '' });
            });
          });
          book.meas.forEach((mea, index) => {
            const text = window.State.stripHtml(mea.content);
            if (text.toLowerCase().includes(lower)) found.push({ type: 'mea', bookId, meaId: mea.id, index: mea.number, label: S().meaLabel(mea), text, q: null });
          });
        });
        if (!found.length) {
          results.innerHTML = `<div class="empty-state"><div class="empty-art">${icon('search')}</div><h3>没有找到相关内容</h3><p>换个关键词，或把范围切换到“全部”。</p></div>`;
          return;
        }
        results.innerHTML = found.slice(0, 120).map((item) => {
          const typeLabel = { question: '题目', answer: '解答', note: '笔记', mea: 'MEA' }[item.type];
          const suffix = item.solutionTitle ? ` · ${esc(item.solutionTitle)}` : '';
          const title = item.type === 'mea'
            ? `MEA · ${esc(item.label || `M.${item.index}`)} · ${esc(bookName(item.bookId))}`
            : `Q.${item.index} · ${esc(item.q.date)} 第${item.q.seq}题 · ${esc(bookName(item.bookId))}${suffix}`;
          return `<div class="search-result" data-result-type="${item.type}" data-result-book="${item.bookId}" ${item.qid ? `data-result-qid="${item.qid}"` : ''} ${item.meaId ? `data-result-mea="${item.meaId}"` : ''} ${item.solutionId ? `data-result-solution="${item.solutionId}"` : ''} ${item.subId ? `data-result-sub="${item.subId}"` : ''}>
            <span class="result-type ${item.type}">${typeLabel}</span>
            <div class="result-main">
              <div class="result-title">${title}</div>
              <div class="result-snippet">${this.highlight(item.text, query)}</div>
              <div class="result-book">${esc(bookName(item.bookId))}</div>
            </div>
          </div>`;
        }).join('');
      };
      run();
      document.getElementById('search-input')?.addEventListener('input', (event) => {
        S().searchQuery = event.target.value;
        clearTimeout(searchTimer);
        searchTimer = setTimeout(run, 140);
      });
      document.getElementById('search-btn')?.addEventListener('click', run);
      document.getElementById('search-scope')?.addEventListener('click', (event) => {
        const btn = event.target.closest('[data-scope]');
        if (!btn) return;
        S().searchScope = btn.dataset.scope;
        document.querySelectorAll('#search-scope button').forEach((el) => el.classList.toggle('active', el === btn));
        run();
      });
      results.addEventListener('click', (event) => {
        const item = event.target.closest('[data-result-type]');
        if (!item) return;
        const type = item.dataset.resultType;
        const bookId = item.dataset.resultBook;
        if (type === 'mea') {
          window.App.go('mea');
          setTimeout(() => this.highlightMea(item.dataset.resultMea), 120);
          return;
        }
        window.App.openQuestion(item.dataset.resultQid, bookId);
        if (type === 'answer') {
          if (item.dataset.resultSolution) S().answerSolutionId = item.dataset.resultSolution;
          S().answerSubId = item.dataset.resultSub || null;
          setTimeout(() => window.App.openDock('answer'), 180);
        }
        if (type === 'note') setTimeout(() => window.App.openDock('notes'), 180);
      });
    },

    highlight(text, query) {
      const source = esc(text || '');
      const needle = String(query || '').trim();
      if (!needle) return source;
      const regex = new RegExp(`(${needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'ig');
      const pos = String(text).toLowerCase().indexOf(needle.toLowerCase());
      let start = 0;
      let value = source;
      if (pos > 42) {
        const slice = String(text).slice(Math.max(0, pos - 28), pos + 90);
        value = `${pos > 28 ? '…' : ''}${esc(slice)}${String(text).length > pos + 90 ? '…' : ''}`;
        return value.replace(regex, '<mark>$1</mark>');
      }
      if (String(text).length > 150) value = `${esc(String(text).slice(0, 150))}…`;
      return value.replace(regex, '<mark>$1</mark>');
    },

    /* ================= stats ================= */
    renderStats() {
      const books = ['gs', 'xd'];
      const total = S().books.gs.questions.length + S().books.xd.questions.length;
      const stars = S().starCount();
      const meas = S().books.gs.meas.length + S().books.xd.meas.length;
      const missing = [...S().books.gs.questions, ...S().books.xd.questions].filter((q) => !S().hasAnswer(q)).length;
      const chapterPanels = books.map((bookId) => {
        const book = S().book(bookId);
        const counts = {};
        book.questions.forEach((q) => {
          if (!q.chapters.length) {
            counts['未分类'] = (counts['未分类'] || 0) + 1;
            return;
          }
          q.chapters.forEach((ch) => {
            counts[ch] = (counts[ch] || 0) + 1;
          });
        });
        const rows = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 8);
        const max = Math.max(1, ...rows.map(([, value]) => value));
        return `<div class="panel" style="margin-bottom:12px">
          <h2>${esc(book.name)} · 章节分布</h2>
          ${rows.length ? rows.map(([name, value]) => `<div class="bar-row">
            <div class="bar-label"><span>${esc(name)}</span><span>${value}</span></div>
            <div class="bar-track"><div class="bar-fill" style="width:${Math.round(value / max * 100)}%"></div></div>
          </div>`).join('') : '<div class="muted" style="font-size:11px">还没有题目</div>'}
        </div>`;
      }).join('');
      const meaRank = [];
      books.forEach((bookId) => {
        S().book(bookId).meas.forEach((mea, index) => {
          if (mea.links.length) meaRank.push({ bookId, mea, number: mea.number, count: mea.links.length });
        });
      });
      meaRank.sort((a, b) => b.count - a.count);
      const starred = [...S().books.gs.questions.map((q) => ({ q, bookId: 'gs' })), ...S().books.xd.questions.map((q) => ({ q, bookId: 'xd' }))]
        .filter(({ q }) => itemStarred(q))
        .sort((a, b) => (b.q.createdAt || 0) - (a.q.createdAt || 0))
        .slice(0, 10);
      document.getElementById('page-container').innerHTML = `<div class="page page-wide">
        <div class="page-head"><div><h1>统计报告</h1><p class="sub">看清楚自己最容易错的地方，比多刷十道题更有用。</p></div></div>
        <div class="stat-grid">
          <div class="stat-card"><div class="label">错题总数</div><div class="value">${total}<span class="unit">道</span></div></div>
          <div class="stat-card"><div class="label">重点标记</div><div class="value">${stars}<span class="unit">处</span></div></div>
          <div class="stat-card"><div class="label">MEA 条目</div><div class="value">${meas}<span class="unit">条</span></div></div>
          <div class="stat-card"><div class="label">待补解答</div><div class="value">${missing}<span class="unit">道</span></div></div>
        </div>
        <div class="stats-two">
          <div>${chapterPanels}</div>
          <div>
            <div class="panel" style="margin-bottom:12px">
              <h2>MEA 命中排行</h2>
              ${meaRank.length ? meaRank.slice(0, 8).map((item, i) => `
                <div class="rank-row" data-mea-id="${item.mea.id}" data-book="${item.bookId}" style="cursor:pointer">
                  <span class="rank-num">${i + 1}</span>
                  <div class="rank-main"><div class="rank-title">${S().meaLabel(item.mea)} · ${esc(window.State.truncate(window.State.stripHtml(item.mea.content), 38) || '空条目')}</div><div class="rank-sub">${esc(bookName(item.bookId))}</div></div>
                  <span class="rank-value">${item.count} 次</span>
                </div>`).join('') : '<div class="muted" style="font-size:11px">还没有关联题目的 MEA</div>'}
            </div>
            <div class="panel">
              <h2>重点题清单</h2>
              <div class="stars-list">
                ${starred.length ? starred.map(({ q, bookId }) => `<div class="star-q-row" data-open-q="${q.id}" data-book="${bookId}">
                  <span class="dot"></span><span class="txt">${esc(window.State.truncate(window.State.stripHtml(q.stem) || '（未填写题目）', 46))}</span>
                  <span class="muted" style="font-size:9px">Q.${S().questionGlobalIndex(q.id, bookId)}</span>
                </div>`).join('') : '<div class="muted" style="font-size:11px">还没有重点题</div>'}
              </div>
            </div>
          </div>
        </div>
      </div>`;
    },

    /* ================= calendar ================= */
    renderCalendar() {
      const month = S().calendarMonth || new Date(new Date().getFullYear(), new Date().getMonth(), 1);
      const year = month.getFullYear();
      const monthIndex = month.getMonth();
      const first = new Date(year, monthIndex, 1);
      const startOffset = (first.getDay() + 6) % 7;
      const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
      const today = S().todayStr();
      const counts = {};
      const stars = {};
      S().questions().forEach((q) => {
        counts[q.date] = (counts[q.date] || 0) + 1;
        if (itemStarred(q)) stars[q.date] = (stars[q.date] || 0) + 1;
      });
      let cells = '';
      for (let i = 0; i < startOffset; i += 1) cells += '<div class="cal-day other"></div>';
      for (let day = 1; day <= daysInMonth; day += 1) {
        const date = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const count = counts[date] || 0;
        cells += `<div class="cal-day ${date === today ? 'today' : ''}" data-cal-date="${date}" data-count="${count}">
          <div class="dnum">${day}</div>
          ${count ? `<div class="count">${icon('book')} ${count} 题</div>` : ''}
          ${stars[date] ? `<div class="dot-row">${Array.from({ length: Math.min(6, stars[date]) }, () => '<i></i>').join('')}</div>` : ''}
        </div>`;
      }
      document.getElementById('page-container').innerHTML = `<div class="page">
        <div class="page-head"><div><h1>学习日历</h1><p class="sub">看看哪一天录得多、哪一天全是重点题。点击有题目的日期可筛选错题。</p></div></div>
        <div class="calendar-head">
          <button class="icon-btn" data-cal-prev>${icon('back')}</button>
          <h2>${year} 年 ${monthIndex + 1} 月</h2>
          <button class="icon-btn" data-cal-next>${icon('right')}</button>
          <div class="spacer" style="flex:1"></div>
          <button class="btn btn-sm" data-cal-today>回到本月</button>
        </div>
        <div class="calendar">
          <div class="cal-week"><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span></div>
          <div class="cal-grid">${cells}</div>
        </div>
        <div class="cal-legend"><span>${icon('book')} 当天录入题数</span><span style="color:var(--star-color)">● 当天重点题</span></div>
      </div>`;
      const move = (delta) => {
        S().calendarMonth = new Date(year, monthIndex + delta, 1);
        this.renderCalendar();
      };
      document.querySelector('[data-cal-prev]')?.addEventListener('click', () => move(-1));
      document.querySelector('[data-cal-next]')?.addEventListener('click', () => move(1));
      document.querySelector('[data-cal-today]')?.addEventListener('click', () => {
        S().calendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
        this.renderCalendar();
      });
      document.querySelectorAll('[data-cal-date]').forEach((cell) => {
        cell.addEventListener('click', () => {
          const count = Number(cell.dataset.count);
          if (!count) {
            window.Toast.show('这一天没有错题');
            return;
          }
          S().filters.date = cell.dataset.calDate;
          S().filters.status = 'all';
          S().filters.query = '';
          window.App.go('list');
        });
      });
    },

    /* ================= trash ================= */
    renderTrash() {
      S().purgeExpiredTrash(false);
      const ttl = 14 * 24 * 60 * 60 * 1000;
      const now = Date.now();
      const items = [...S().trash].sort((a, b) => b.deletedAt - a.deletedAt);
      const remainDays = (deletedAt) => Math.max(0, Math.ceil((deletedAt + ttl - now) / (24 * 60 * 60 * 1000)));
      const timeLabel = (ts) => {
        const d = new Date(ts);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      };
      const rows = items.map((item) => {
        const data = item.data || {};
        let kind = '错题';
        let title = '';
        let preview = '';
        let tag = '';
        if (item.type === 'question') {
          title = `${data.date || '未知日期'} 第 ${data.seq || '?'} 题`;
          preview = window.State.stripHtml(data.stem || '') || '（未填写题目）';
          tag = (data.chapters || []).join(' / ');
        } else {
          kind = 'MEA';
          title = S().meaLabel(data);
          preview = window.State.stripHtml(data.content || '') || '（空条目）';
          tag = item.refs && item.refs.length ? `关联 ${item.refs.length} 处` : '未关联题目';
        }
        return `<div class="trash-item" data-trash-item data-trash-id="${item.id}">
          <div class="trash-badge ${item.type === 'mea' ? 'mea' : ''}">${kind}</div>
          <div class="trash-main">
            <div class="trash-title">
              <span class="trash-title-text">${esc(title)}</span>
              <span class="trash-book">${esc(bookName(item.bookId))}</span>
              ${tag ? `<span class="trash-tag">${esc(tag)}</span>` : ''}
            </div>
            <div class="trash-preview">${esc(window.State.truncate(preview, 96))}</div>
            <div class="trash-meta">删除于 ${timeLabel(item.deletedAt)} · 剩余 <b>${remainDays(item.deletedAt)}</b> 天${item.type === 'mea' ? ' · 恢复时会挂回原来的题目和位置' : ' · 恢复时题号冲突会自动顺延'}</div>
          </div>
          <div class="trash-actions">
            <button class="btn btn-sm btn-primary" data-trash-restore="${item.id}">${icon('arrowUp')} 恢复</button>
            <button class="btn btn-sm btn-danger" data-trash-purge="${item.id}">彻底删除</button>
          </div>
        </div>`;
      }).join('');
      document.getElementById('page-container').innerHTML = `<div class="page page-wide">
        <div class="page-head">
          <div><h1>最近删除</h1><p class="sub">误删的题目和 MEA 会先放到这里，保留 14 天，过期自动彻底清理。</p></div>
          <div class="spacer"></div>
          ${items.length ? `<button class="btn btn-sm btn-danger" data-empty-trash>${icon('trash')} 清空最近删除</button>` : ''}
        </div>
        ${items.length ? `<div class="trash-list">${rows}</div>` : `<div class="panel trash-empty">
          <div class="trash-empty-icon">${icon('trash')}</div>
          <div class="trash-empty-title">最近删除是空的</div>
          <p>删除题目或 MEA 后，会先保留在这里，14 天内都能恢复。</p>
        </div>`}
        <p class="trash-hint">提示：彻底删除后无法恢复；重要数据建议先在设置里做一次备份。</p>
      </div>`;

      document.querySelectorAll('[data-trash-restore]').forEach((el) => el.addEventListener('click', () => {
        const id = el.dataset.trashRestore;
        const item = S().trash.find((entry) => entry.id === id);
        if (!item) return;
        const label = item.type === 'mea' ? `MEA ${S().meaLabel(item.data)}` : '这道题';
        if (!S().restoreTrashItem(id)) {
          window.Toast.err('恢复失败，记录可能已被清理');
          this.renderTrash();
          return;
        }
        window.Toast.ok(`${label} 已恢复`);
        this.renderTrash();
      }));
      document.querySelectorAll('[data-trash-purge]').forEach((el) => el.addEventListener('click', async () => {
        const id = el.dataset.trashPurge;
        const ok = await window.Modal.confirm({
          title: '彻底删除',
          message: '彻底删除后将无法恢复，确定继续吗？',
          danger: true,
          okText: '彻底删除'
        });
        if (!ok) return;
        S().purgeTrashItem(id);
        window.Toast.ok('已彻底删除');
        this.renderTrash();
      }));
      document.querySelector('[data-empty-trash]')?.addEventListener('click', async () => {
        const ok = await window.Modal.confirm({
          title: '清空最近删除',
          message: `将彻底删除 ${S().trash.length} 条记录，且无法恢复，确定继续吗？`,
          danger: true,
          okText: '全部清空'
        });
        if (!ok) return;
        S().emptyTrash();
        window.Toast.ok('最近删除已清空');
        this.renderTrash();
      });
    },

    /* ================= settings ================= */
    renderSettings() {
      const s = S().settings;
      const subThemes = S().subThemesFor(s.theme);
      const themes = [
        { id: 'mint', name: '青春纯色', desc: '薄荷青 × 柠檬黄 · 漂浮几何，默认主题', preview: 'mint' },
        { id: 'dark', name: '黑暗猎奇', desc: '坟墓 / 血月 / 医院 / 深渊，四套细化场景', preview: 'dark' },
        { id: 'medieval', name: '中世纪蒸汽', desc: '贵族齿轮 / 骑士纹章 / 炼金术阵', preview: 'medieval' },
        { id: 'cyber', name: '赛博朋克', desc: '霓虹故障 / 机甲 HUD，两套细化场景', preview: 'cyber' }
      ];
      document.getElementById('page-container').innerHTML = `<div class="page page-wide">
        <div class="page-head"><div><h1>设置</h1><p class="sub">主题、动画、保存位置、备份与导出。所有数据都在 D 盘。</p></div></div>
        <div class="settings-grid">
          <div>
            <div class="panel" style="margin-bottom:12px">
              <h2>主题风格</h2>
              <div class="theme-cards">
                ${themes.map((theme) => `<div class="theme-card ${s.theme === theme.id ? 'active' : ''}" data-theme-card="${theme.id}">
                  <div class="theme-preview ${theme.preview}"></div>
                  <div class="name">${theme.name}</div><div class="desc">${theme.desc}</div>
                </div>`).join('')}
              </div>
              <div style="margin-top:14px">
                <div class="note-section-title">细化主题 <span class="line"></span></div>
                <div class="subtheme-list">
                  ${subThemes.map((sub) => `<button class="subtheme-chip ${s.subTheme[s.theme] === sub ? 'active' : ''}" data-subtheme="${sub}">${esc(S().subThemeLabel(s.theme, sub))}</button>`).join('')}
                </div>
              </div>
            </div>

            <div class="panel" style="margin-bottom:12px">
              <h2>外观与动画</h2>
              <div class="setting-row">
                <div class="text"><b>重点星标颜色</b><span>默认跟随主题主色，也可以固定红/金</span></div>
                <div class="control segmented" id="star-color">
                  ${[['theme', '跟随主题'], ['red', '正红'], ['gold', '金色']].map(([key, label]) => `<button data-star-value="${key}" class="${s.starColor === key ? 'active' : ''}">${label}</button>`).join('')}
                </div>
              </div>
              <div class="setting-row">
                <div class="text"><b>动画强度</b><span>关闭后仍保留界面反馈，只停止背景大动画</span></div>
                <div class="control segmented" id="anim-level">
                  ${[['full', '全量'], ['soft', '柔和'], ['off', '关闭']].map(([key, label]) => `<button data-anim-value="${key}" class="${s.animation === key ? 'active' : ''}">${label}</button>`).join('')}
                </div>
              </div>
              <div class="setting-row">
                <div class="text"><b>半透明亚克力窗口</b><span>让窗口透出桌面模糊背景；低配电脑可能掉帧</span></div>
                <label class="switch"><input type="checkbox" id="acrylic-toggle" ${s.acrylic ? 'checked' : ''}><span></span></label>
              </div>
            </div>

            <div class="panel" style="margin-bottom:12px">
              <h2>本地 AI 手写识别</h2>
              <div class="setting-row">
                <div class="text"><b>优先使用本地 AI 识别图片</b><span>Qwen2.5-VL 7B · 离线运行 · 手写推荐开启；纯印刷体可关闭以加速</span></div>
                <label class="switch"><input type="checkbox" id="local-ai-toggle" ${s.localAI && s.localAI.enabled !== false ? 'checked' : ''}><span></span></label>
              </div>
              <div class="setting-row">
                <div class="text"><b>服务与模型状态</b><span id="local-ai-status">检测中…</span></div>
                <button class="btn btn-sm" id="local-ai-check">重新检测</button>
              </div>
              <div class="data-path" id="local-ai-path">D:\MathErrorBook\ollama-models</div>
              <p class="panel-hint" style="margin:9px 0 0">本地 AI 首次识别需要加载模型，可能等待 1–2 分钟；识别结果仍需检查。服务或模型不可用时会自动回退 Windows 离线 OCR。</p>
            </div>

            <div class="panel">
              <h2>数据与备份</h2>
              <div class="data-path">${esc(S().paths.dataDir || 'D:\\MathErrorBook\\data')}</div>
              <div style="display:flex;gap:7px;flex-wrap:wrap;margin-top:10px">
                <button class="btn btn-sm" data-open-folder>${icon('folder')} 打开数据文件夹</button>
                <button class="btn btn-sm" data-backup-now>${icon('download')} 立即备份</button>
                <button class="btn btn-sm" data-restore>${icon('arrowUp')} 从备份恢复</button>
              </div>
              <p class="panel-hint" style="margin:10px 0 0">每次启动自动备份，保留最近 20 份；上传的图片会复制到数据目录的 images 文件夹。</p>
            </div>
          </div>

          <div>
            <div class="panel" style="margin-bottom:12px">
              <h2>导出与打印</h2>
              <div style="display:flex;gap:7px;flex-wrap:wrap">
                <button class="btn btn-sm" data-export-json>${icon('download')} JSON 完整备份</button>
                <button class="btn btn-sm" data-export-md>${icon('download')} Markdown</button>
                <button class="btn btn-sm" data-export-pdf>${icon('print')} PDF 错题本</button>
                <button class="btn btn-sm" data-export-print>${icon('print')} 打印排版</button>
              </div>
              <p class="panel-hint" style="margin:10px 0 0">PDF 和打印会包含题目、选项/小问、解答、行内注释和 MEA 附录。</p>
            </div>

            <div class="panel" style="margin-bottom:12px">
              <h2>快捷键</h2>
              <div class="shortcut-list">
                <div class="shortcut-row"><span>开关答案侧栏</span><span class="keys"><kbd>A</kbd></span></div>
                <div class="shortcut-row"><span>开关笔记侧栏</span><span class="keys"><kbd>N</kbd></span></div>
                <div class="shortcut-row"><span>跳转到 MEA</span><span class="keys"><kbd>M</kbd></span></div>
                <div class="shortcut-row"><span>返回错题本</span><span class="keys"><kbd>L</kbd></span></div>
                <div class="shortcut-row"><span>全局搜索</span><span class="keys"><kbd>/</kbd></span></div>
                <div class="shortcut-row"><span>统计报告</span><span class="keys"><kbd>T</kbd></span></div>
                <div class="shortcut-row"><span>学习日历</span><span class="keys"><kbd>C</kbd></span></div>
                <div class="shortcut-row"><span>最近删除</span><span class="keys"><kbd>D</kbd></span></div>
                <div class="shortcut-row"><span>保存当前编辑</span><span class="keys"><kbd>Ctrl</kbd><kbd>S</kbd></span></div>
              </div>
            </div>

            <div class="panel">
              <div class="about-box">
                <div class="big-name">有刷一道题的时间我都刷两道题了！</div>
                <div class="ver">MATH ERROR BOOK · v${esc(S().version)}</div>
                <p class="panel-hint" style="text-align:left;margin-top:12px">高数 / 线代双错题集 · 每日题号 · 重点星标 · MEA 双向链接 · 行内蓝色注释 · 公式键盘 · Windows 离线 OCR · 四套动态主题。</p>
                <p class="panel-hint" style="text-align:left">启动警告：本内容可能包含恐怖、惊悚、血腥画面，成年大学生请在辅导员陪同下观看。</p>
              </div>
            </div>
          </div>
        </div>
      </div>`;

      const rerender = () => {
        const top = pageScrollTop();
        this.renderSettings();
        restoreScroll(top);
      };
      document.querySelectorAll('[data-theme-card]').forEach((card) => {
        card.addEventListener('click', () => {
          S().setSetting('theme', card.dataset.themeCard);
          rerender();
        });
      });
      document.querySelectorAll('.subtheme-chip[data-subtheme]').forEach((btn) => {
        btn.addEventListener('click', () => {
          S().setSubTheme(S().settings.theme, btn.dataset.subtheme);
          rerender();
        });
      });
      document.querySelectorAll('[data-star-value]').forEach((btn) => {
        btn.addEventListener('click', () => {
          S().setSetting('starColor', btn.dataset.starValue);
          rerender();
        });
      });
      document.querySelectorAll('[data-anim-value]').forEach((btn) => {
        btn.addEventListener('click', () => {
          S().setSetting('animation', btn.dataset.animValue);
          window.Backgrounds.forceApply(S().settings.theme, S().settings.subTheme[S().settings.theme]);
          rerender();
        });
      });
      document.getElementById('acrylic-toggle')?.addEventListener('change', async (event) => {
        const enabled = event.target.checked;
        const result = await window.api.setAcrylic(enabled);
        if (!result || !result.ok) {
          event.target.checked = false;
          window.Toast.err((result && result.error) || '当前系统不支持亚克力效果');
          return;
        }
        S().settings.acrylic = enabled;
        S().save();
        S().applyDomSettings();
        window.Toast.ok(enabled ? '已开启亚克力窗口' : '已关闭亚克力窗口');
      });
      document.querySelector('[data-open-folder]')?.addEventListener('click', () => window.api.openDataFolder());
      document.querySelector('[data-backup-now]')?.addEventListener('click', async () => {
        const result = await window.api.backupNow();
        if (result && result.ok) window.Toast.ok(`已备份：${result.name}`);
        else window.Toast.err((result && result.error) || '备份失败');
      });
      document.querySelector('[data-restore]')?.addEventListener('click', async () => {
        const ok = await window.Modal.confirm({ title: '从备份恢复', message: '恢复会覆盖当前数据。恢复前会先自动备份当前数据。确定继续吗？', danger: true, okText: '选择备份并恢复' });
        if (!ok) return;
        const result = await window.api.restoreBackup();
        if (!result || !result.ok) {
          if (result && result.canceled) return;
          window.Toast.err((result && result.error) || '恢复失败');
          return;
        }
        S().replaceAll(result.settings, result.books);
        window.App.go('list');
        window.Toast.ok('已从备份恢复');
      });
      document.querySelector('[data-export-json]')?.addEventListener('click', () => this.exportJson());
      document.querySelector('[data-export-md]')?.addEventListener('click', () => this.exportMarkdown());
      document.querySelector('[data-export-pdf]')?.addEventListener('click', () => this.exportPdf());
      document.querySelector('[data-export-print]')?.addEventListener('click', () => this.exportPrint());

      document.getElementById('local-ai-toggle')?.addEventListener('change', (event) => {
        S().settings.localAI.enabled = event.target.checked;
        S().save();
        window.Toast.ok(event.target.checked ? '已开启本地 AI 识别' : '已关闭本地 AI 识别');
      });
      const refreshAIStatus = async (showToast) => {
        const statusEl = document.getElementById('local-ai-status');
        if (statusEl) {
          statusEl.textContent = '检测中…';
          statusEl.style.color = '';
        }
        try {
          const info = await window.api.aiStatus();
          if (!statusEl) return;
          const models = info && Array.isArray(info.models) ? info.models : [];
          const model = (info && info.model) || (S().settings.localAI && S().settings.localAI.model) || 'qwen2.5vl:7b';
          const hasModel = models.some((name) => name === model || name.startsWith(`${model}:`));
          if (info && info.ok && hasModel) {
            statusEl.textContent = `已就绪 · ${model}`;
            statusEl.style.color = 'var(--primary)';
          } else if (info && info.ok) {
            statusEl.textContent = `服务已启动，但模型未下载（${model}）`;
            statusEl.style.color = 'var(--danger)';
          } else {
            statusEl.textContent = `未就绪：${(info && info.error) || '本地服务不可用'}`;
            statusEl.style.color = 'var(--danger)';
          }
          const pathEl = document.getElementById('local-ai-path');
          if (pathEl && info && info.modelsDir) pathEl.textContent = info.modelsDir;
          if (showToast) window.Toast.ok(hasModel ? '本地 AI 已就绪' : '本地 AI 尚未就绪');
        } catch (err) {
          if (statusEl) {
            statusEl.textContent = `检测失败：${err.message}`;
            statusEl.style.color = 'var(--danger)';
          }
        }
      };
      refreshAIStatus(false);
      document.getElementById('local-ai-check')?.addEventListener('click', () => refreshAIStatus(true));
    },

    /* ================= export ================= */
    async exportJson() {
      const payload = {
        exportedAt: new Date().toISOString(),
        app: '有刷一道题的时间我都刷两道题了！',
        version: S().version,
        settings: S().settings,
        books: S().books
      };
      const result = await window.api.exportJson({
        content: JSON.stringify(payload, null, 2),
        defaultName: `错题本完整备份-${S().todayStr()}.json`
      });
      if (result && result.ok) window.Toast.ok(`已导出到 ${result.path}`);
      else if (result && !result.canceled) window.Toast.err(result.error || '导出失败');
    },

    buildMarkdown() {
      const lines = [];
      lines.push('# 有刷一道题的时间我都刷两道题了！', '');
      lines.push(`> 高数 / 线代错题本 · 导出时间 ${new Date().toLocaleString('zh-CN')}`, '');
      const mdText = (html) => {
        const div = document.createElement('div');
        div.innerHTML = window.State.sanitizeHtml(html || '');
        div.querySelectorAll('img').forEach((img) => {
          img.replaceWith(document.createTextNode(`![图片](${img.getAttribute('src') || ''})`));
        });
        div.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
        div.querySelectorAll('p,div,li,h1,h2,h3,h4').forEach((el) => el.insertAdjacentText('afterend', '\n'));
        return (div.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
      };
      ['gs', 'xd'].forEach((bookId) => {
        const book = S().book(bookId);
        lines.push(`# ${book.name}`, '');
        book.questions.forEach((q, index) => {
          lines.push(`## ${q.date} · 第 ${q.seq} 题 · Q.${S().questionGlobalIndex(q.id, bookId)}${q.starred ? ' ⭐' : ''}`, '');
          if (q.chapters.length) lines.push(`**章节：** ${q.chapters.join(' / ')}`, '');
          lines.push('**题目**', '', mdText(q.stem), '');
          q.options.forEach((o) => lines.push(`- ${o.label}. ${mdText(o.html)}`));
          if (q.options.length) lines.push('');
          q.subs.forEach((s) => lines.push(`- ${s.label} ${mdText(s.html)}`));
          if (q.subs.length) lines.push('');
          lines.push('**解答**', '');
          const writtenSolutions = q.solutions.filter((solution) => window.State.stripHtml(solution.html)
            || Object.values(solution.subAnswers || {}).some((html) => window.State.stripHtml(html)));
          if (writtenSolutions.length) {
            writtenSolutions.forEach((solution, solutionIndex) => {
              const title = solution.title || `解法${solutionIndex + 1}`;
              if (window.State.stripHtml(solution.html)) lines.push(`**${title}**`, '', mdText(solution.html), '');
              q.subs.forEach((sub) => {
                const subHtml = (solution.subAnswers || {})[sub.id];
                if (window.State.stripHtml(subHtml || '')) lines.push(`**${title} · ${sub.label || ''}**`, '', mdText(subHtml), '');
              });
              if (window.State.stripHtml(solution.generalNote || '')) lines.push(`**${title} 的总笔记**`, '', mdText(solution.generalNote), '');
              const solutionNotes = q.notes.lineNotes.filter((note) => (note.solutionId || q.solutions[0].id) === solution.id);
              if (solutionNotes.length) {
                lines.push(`*${title} 的行内注释*`, '');
                solutionNotes.forEach((note) => {
                  const sub = q.subs.find((item) => item.id === note.subId);
                  lines.push(`- ${sub ? `${sub.label} ` : ''}第 ${note.lineIndex + 1} 行（${note.position === 'above' ? '上方' : '下方'}）：${mdText(note.html)}`);
                });
                lines.push('');
              }
            });
          } else {
            lines.push('该题目尚未上传解答', '');
          }
          if (q.meaLinks.length) {
            lines.push('**关联 MEA**', '');
            q.meaLinks.forEach((id) => {
              const mea = S().findMea(id, bookId);
              if (mea) lines.push(`- ${S().meaLabel(mea)} ${mdText(mea.content)}`);
            });
            lines.push('');
          }

          lines.push('---', '');
        });
        if (book.meas.length) {
          lines.push(`# ${book.name} · MEA 附录`, '');
          book.meas.forEach((mea, index) => {
            lines.push(`## ${S().meaLabel(mea)}`, '', mdText(mea.content), '');
            if (mea.links.length) {
              mea.links.forEach((id) => {
                const q = S().findQuestion(id, bookId);
                if (q) lines.push(`- 关联：${q.date} 第${q.seq}题 · Q.${S().questionGlobalIndex(q.id, bookId)}`);
              });
              lines.push('');
            }
          });
        }
      });
      return lines.join('\n');
    },

    async exportMarkdown() {
      const result = await window.api.exportMarkdown({
        content: this.buildMarkdown(),
        defaultName: `错题本-${S().todayStr()}.md`
      });
      if (result && result.ok) window.Toast.ok(`已导出到 ${result.path}`);
      else if (result && !result.canceled) window.Toast.err(result.error || '导出失败');
    },

    absolutizeImages(html) {
      const div = document.createElement('div');
      div.innerHTML = html || '';
      div.querySelectorAll('img').forEach((img) => {
        const src = img.getAttribute('src') || '';
        if (src && !/^(file:|data:|https?:)/i.test(src)) img.setAttribute('src', window.api.fileUrl(src));
      });
      return div.innerHTML;
    },

    buildPrintBody() {
      const wrap = (html) => this.absolutizeImages(html);
      const mdText = (html) => window.State.stripHtml(html || '');
      const parts = [];
      parts.push('<h1>有刷一道题的时间我都刷两道题了！</h1>');
      parts.push(`<div class="muted">高数 / 线代错题本 · 导出于 ${new Date().toLocaleString('zh-CN')}</div>`);
      ['gs', 'xd'].forEach((bookId) => {
        const book = S().book(bookId);
        parts.push(`<h2>${esc(book.name)}</h2>`);
        if (!book.questions.length) parts.push('<div class="muted">（暂无错题）</div>');
        book.questions.forEach((q, index) => {
          parts.push(`<div class="q">
            <div class="q-head"><span>${esc(q.date)} · 第 ${q.seq} 题 · Q.${S().questionGlobalIndex(q.id, bookId)}</span><span>${esc(q.chapters.join(' / ') || '未分类')} ${q.starred ? '<span class="star">★ 重点</span>' : ''}</span></div>
            <div>${wrap(q.stem)}</div>`);
          if (q.options.length) {
            parts.push('<div style="margin-top:8px">');
            parts.push(q.options.map((o) => `<div style="margin:3px 0"><b>${esc(o.label)}.</b> ${wrap(o.html)} ${o.starred ? '<span class="star">★</span>' : ''}</div>`).join(''));
            parts.push('</div>');
          }
          if (q.subs.length) {
            parts.push('<div style="margin-top:8px">');
            parts.push(q.subs.map((s) => `<div style="margin:3px 0"><b>${esc(s.label)}</b> ${wrap(s.html)} ${s.starred ? '<span class="star">★</span>' : ''}</div>`).join(''));
            parts.push('</div>');
          }
          parts.push('<div class="answer"><div class="answer-title">解答</div>');
          const writtenSolutions = q.solutions.filter((solution) => window.State.stripHtml(solution.html)
            || Object.values(solution.subAnswers || {}).some((html) => window.State.stripHtml(html)));
          if (writtenSolutions.length) {
            const renderBlock = (solution, html, label, subId) => {
              parts.push(`<div class="answer-title" style="margin-top:12px">${esc(label)}</div>`);
              const blockLines = window.RichEditor.splitLines(html);
              parts.push(blockLines.map((line, lineIndex) => {
                const notes = q.notes.lineNotes.filter((note) => (note.solutionId || q.solutions[0].id) === solution.id
                  && (note.subId || '') === (subId || '') && note.lineIndex === lineIndex);
                const above = notes.filter((n) => n.position === 'above').map((n) => `<div class="line-note">笔记：${wrap(n.html)}</div>`).join('');
                const below = notes.filter((n) => n.position === 'below').map((n) => `<div class="line-note">笔记：${wrap(n.html)}</div>`).join('');
                return `${above}<div class="answer-line">${wrap(line.html)}</div>${below}`;
              }).join(''));
            };
            writtenSolutions.forEach((solution) => {
              if (window.State.stripHtml(solution.html)) renderBlock(solution, solution.html, solution.title, '');
              q.subs.forEach((sub) => {
                const subHtml = (solution.subAnswers || {})[sub.id];
                if (window.State.stripHtml(subHtml || '')) renderBlock(solution, subHtml, `${solution.title} · ${sub.label || ''}`, sub.id);
              });
              if (window.State.stripHtml(solution.generalNote || '')) {
                parts.push(`<div class="line-note" style="margin-top:8px">${esc(solution.title)} 的总笔记：${wrap(solution.generalNote)}</div>`);
              }
            });
          } else {
            parts.push('<div class="muted">该题目尚未上传解答</div>');
          }
          parts.push('</div>');
          if (q.meaLinks.length) {
            parts.push('<div style="margin-top:6px;font-size:12px">' + q.meaLinks.map((id) => {
              const mea = S().findMea(id, bookId);
              return mea ? `<span class="chip q-mea">${S().meaLabel(mea)}</span>` : '';
            }).join('') + '</div>');
          }

          parts.push('</div>');
        });
        if (book.meas.length) {
          parts.push(`<h2>${esc(book.name)} · MEA 附录</h2>`);
          book.meas.forEach((mea, index) => {
            parts.push(`<div class="mea-item"><b>${S().meaLabel(mea)}</b> ${wrap(mea.content)}</div>`);
          });
        }
      });
      return parts.join('');
    },

    async exportPdf() {
      const body = `<div class="print-toolbar"><button onclick="window.print()" class="primary">打印</button><button onclick="window.close()">关闭</button></div>${this.buildPrintBody()}`;
      const html = await window.api.makeHtmlDoc({ body, title: '错题本 PDF', css: '' });
      const result = await window.api.exportPdf({ html, defaultName: `错题本-${S().todayStr()}.pdf` });
      if (result && result.ok) window.Toast.ok(`PDF 已导出到 ${result.path}`);
      else if (result && !result.canceled) window.Toast.err(result.error || 'PDF 导出失败');
    },

    async exportPrint() {
      const body = `<div class="print-toolbar"><button onclick="window.print()" class="primary">打印</button><button onclick="window.close()">关闭</button></div>${this.buildPrintBody()}`;
      const html = await window.api.makeHtmlDoc({ body, title: '打印预览', css: '' });
      const result = await window.api.exportPrint({ html });
      if (result && !result.ok) window.Toast.err(result.error || '打开打印预览失败');
    }
  };

  window.Pages = Pages;
})();
