(function () {
  'use strict';

  const S = () => window.State;

  const App = {
    ready: false,

    init() {
      window.Effects.init();
      window.RichEditor.init();
      window.addEventListener('app-error', (event) => {
        window.Toast.err(event.detail || '操作失败，请重试');
      });
      this.bindShell();
      this.bindGlobal();
      this.bindShortcuts();
      this.bindDock();
      this.bindTitlebar();
      this.boot();
    },

    async boot() {
      let failed = false;
      try {
        await S().init();
      } catch (err) {
        failed = true;
        console.error(err);
        S().applyDomSettings();
      }
      this.updateNav();
      this.setSplashReady(failed);
      if (window.Sync) window.Sync.boot();
      this.ready = true;
      window.__seedDemo = () => {
        S().seedDemo();
        this.go('list');
      };
      window.__openDemoQuestion = () => {
        const q = S().books.gs.questions[0];
        if (q) this.openQuestion(q.id, 'gs');
      };
    },

    setSplashReady(failed) {
      const status = document.getElementById('splash-status');
      const button = document.getElementById('splash-btn');
      if (status) status.textContent = failed ? '数据加载异常 · 将使用空白档案' : '错题档案已就绪 · 请阅读上方警告';
      if (!button) return;
      button.disabled = false;
      button.textContent = '我已知悉，继续';
      button.onclick = () => {
        const splash = document.getElementById('splash');
        const app = document.getElementById('app');
        if (splash) splash.classList.add('splash-out');
        if (app) {
          app.classList.remove('app-loading');
          app.classList.add('app-ready');
        }
        setTimeout(() => splash && splash.remove(), 620);
        this.go('list');
        setTimeout(() => {
          window.Toast.show('N 打开笔记 · A 揭晓答案 · M 跳到 MEA', 'ok', 3200);
        }, 500);
        if (failed) setTimeout(() => window.Toast.err('初始化失败，已使用空白数据，请检查 D 盘数据目录'), 900);
      };
    },

    render() {
      if (S().page === 'detail' && !S().currentQuestion()) {
        S().page = 'list';
        S().currentQuestionId = null;
        S().editing = false;
        S().dock = null;
      }
      window.Pages.render();
      this.updateNav();
    },

    updateNav() {
      const page = S().page === 'detail' ? 'list' : S().page;
      document.querySelectorAll('#nav-list [data-page], .side-bottom [data-page]').forEach((item) => {
        item.classList.toggle('active', item.dataset.page === page);
      });
      document.querySelectorAll('#book-switch .book-btn').forEach((item) => {
        item.classList.toggle('active', item.dataset.book === S().activeBook);
      });
      document.body.classList.toggle('sidebar-collapsed', !!S().settings.sidebarCollapsed);
    },

    setTheme(theme) {
      S().setSetting('theme', theme);
      this.render();
    },

    go(page) {
      if (window.Modal) (window.Modal.closeAll ? window.Modal.closeAll() : window.Modal.close());
      if (window.Popover) window.Popover.close();
      if (window.RichEditor && window.RichEditor.padOpen) window.RichEditor.closePad();
      S().page = page;
      if (page !== 'detail') {
        S().currentQuestionId = null;
        S().editing = false;
      }
      if (page !== 'detail' && page !== 'review') {
        S().dock = null;
      }
      if (page === 'review') {
        S().reviewQuestionId = null;
        S().answerSolutionId = null;
        S().answerSubId = null;
        S().noteSolutionId = null;
        S().editing = false;
        S().dock = null;
      }
      document.body.classList.toggle('dock-open', !!S().dock);
      this.render();
      const container = document.getElementById('page-container');
      if (container) container.scrollTop = 0;
    },

    openQuestion(questionId, bookId) {
      const actualBook = bookId || S().bookOfQuestion(questionId);
      if (!actualBook) {
        window.Toast.err('没有找到这道题');
        return;
      }
      if (actualBook !== S().activeBook) S().setActiveBook(actualBook);
      if (!S().findQuestion(questionId, actualBook)) {
        window.Toast.err('没有找到这道题');
        return;
      }
      if (window.Popover) window.Popover.close();
      if (window.Modal) (window.Modal.closeAll ? window.Modal.closeAll() : window.Modal.close());
      S().currentQuestionId = questionId;
      S().answerSolutionId = null;
      S().answerSubId = null;
      S().noteSolutionId = null;
      S().page = 'detail';
      S().editing = false;
      S().dock = null;
      document.body.classList.remove('dock-open');
      this.render();
      const container = document.getElementById('page-container');
      if (container) container.scrollTop = 0;
    },

    newQuestion() {
      if (window.RichEditor && window.RichEditor.padOpen) window.RichEditor.closePad();
      const q = S().createQuestion({ date: S().todayStr() });
      S().currentQuestionId = q.id;
      S().answerSolutionId = null;
      S().answerSubId = null;
      S().noteSolutionId = null;
      S().page = 'detail';
      S().editing = true;
      S().dock = null;
      document.body.classList.remove('dock-open');
      this.render();
      const container = document.getElementById('page-container');
      if (container) container.scrollTop = 0;
      window.Toast.ok(`已创建 ${q.date} 第 ${q.seq} 题，直接开始录入`);
      setTimeout(() => {
        const editor = document.querySelector('.rich-editor[data-field="stem"]');
        if (editor) editor.focus();
      }, 140);
    },

    openDock(mode) {
      const q = S().activeQuestion();
      if (!q || (S().page !== 'detail' && S().page !== 'review')) {
        window.Toast.warn('先打开一道题');
        return;
      }
      if (S().dock === mode) S().dock = null;
      else S().dock = mode;
      window.Pages.renderDock();
      const panel = document.getElementById(S().dock === 'answer' ? 'dock-answer' : 'dock-notes');
      if (panel) panel.scrollTop = 0;
    },

    toggleStar(button) {
      const qid = button.dataset.qid;
      const target = button.dataset.starTarget;
      const itemId = button.dataset.itemId;
      const bookId = S().bookOfQuestion(qid) || S().activeBook;
      const q = S().findQuestion(qid, bookId);
      if (!q) return;
      let object = q;
      if (target === 'option') object = q.options.find((item) => item.id === itemId);
      if (target === 'sub') object = q.subs.find((item) => item.id === itemId);
      if (!object) return;
      object.starred = !object.starred;
      button.classList.toggle('on', object.starred);
      button.classList.remove('burst');
      void button.offsetWidth;
      button.classList.add('burst');
      setTimeout(() => button.classList.remove('burst'), 620);
      if (object.starred) window.Effects.starBurst(button);
      if (target === 'question') {
        const card = button.closest('.q-card');
        if (card) {
          card.classList.toggle('starred', object.starred);
          const typePill = card.querySelector('[data-question-type]');
          if (typePill) {
            const typeLabel = q.options.length ? `选项 ${q.options.length}` : (q.subs.length ? `小问 ${q.subs.length}` : '普通题');
            typePill.textContent = object.starred ? '重点题' : typeLabel;
            typePill.classList.toggle('star-pill', object.starred);
          }
        }
      }
      S().touchQuestion(q);
      if (window.Pages && window.Pages.refreshListSummary) window.Pages.refreshListSummary();
    },

    bindGlobal() {
      document.addEventListener('click', async (event) => {
        const star = event.target.closest('[data-star-target]');
        if (star) {
          event.preventDefault();
          event.stopPropagation();
          this.toggleStar(star);
          return;
        }

        const addQuestion = event.target.closest('[data-add-question]');
        if (addQuestion) {
          event.preventDefault();
          this.newQuestion();
          return;
        }

        const addMea = event.target.closest('[data-add-mea]');
        if (addMea) {
          event.preventDefault();
          window.Pages.openMeaEditor(null, S().activeBook);
          return;
        }
        const addMeaBook = event.target.closest('[data-add-mea-book]');
        if (addMeaBook) {
          event.preventDefault();
          window.Pages.openMeaEditor(null, addMeaBook.dataset.addMeaBook);
          return;
        }
        const repeatMea = event.target.closest('[data-repeat-mea]');
        if (repeatMea) {
          event.preventDefault();
          event.stopPropagation();
          const mea = S().findMea(repeatMea.dataset.repeatMea, repeatMea.dataset.book);
          if (mea) window.Pages.openMeaRepeat(mea, repeatMea.dataset.book);
          return;
        }
        const editMea = event.target.closest('[data-edit-mea]');
        if (editMea) {
          event.preventDefault();
          event.stopPropagation();
          const mea = S().findMea(editMea.dataset.editMea, editMea.dataset.book);
          if (mea) window.Pages.openMeaEditor(mea, editMea.dataset.book);
          return;
        }
        const deleteMea = event.target.closest('[data-delete-mea]');
        if (deleteMea) {
          event.preventDefault();
          event.stopPropagation();
          const meaId = deleteMea.dataset.deleteMea;
          const bookId = deleteMea.dataset.book;
          const ok = await window.Modal.confirm({
            title: '删除 MEA',
            message: '删除后，所有题目里对这条 MEA 的引用也会一并移除。MEA 会移入「最近删除」保留 14 天，期间可以恢复（关联会一并还原）。',
            danger: true,
            okText: '移入最近删除'
          });
          if (!ok) return;
          S().deleteMea(meaId, bookId);
          this.render();
          window.Toast.ok('MEA 已移入最近删除，14 天内可恢复');
          return;
        }

        const meaChip = event.target.closest('[data-mea-id]');
        if (meaChip) {
          event.preventDefault();
          event.stopPropagation();
          const bookId = meaChip.dataset.book || S().activeBook;
          const mea = S().findMea(meaChip.dataset.meaId, bookId);
          if (mea) window.Pages.showMeaPopover(meaChip, mea, bookId);
          return;
        }

        const qChip = event.target.closest('[data-qchip-id]');
        if (qChip) {
          event.preventDefault();
          event.stopPropagation();
          this.openQuestion(qChip.dataset.qchipId, qChip.dataset.book || S().activeBook);
          return;
        }

        const openCard = event.target.closest('[data-open-q]');
        if (openCard) {
          event.preventDefault();
          this.openQuestion(openCard.dataset.openQ, openCard.dataset.book || S().activeBook);
        }
      });
    },

    bindShell() {
      document.querySelectorAll('#nav-list [data-page], .side-bottom [data-page]').forEach((item) => {
        item.addEventListener('click', () => this.go(item.dataset.page));
      });
      document.getElementById('book-switch')?.addEventListener('click', (event) => {
        const button = event.target.closest('[data-book]');
        if (!button) return;
        S().setActiveBook(button.dataset.book);
        this.go('list');
      });
      document.getElementById('collapse-btn')?.addEventListener('click', () => {
        S().settings.sidebarCollapsed = !S().settings.sidebarCollapsed;
        S().save();
        S().applyDomSettings();
        this.updateNav();
      });
      document.getElementById('theme-quick')?.addEventListener('click', () => {
        const theme = S().cycleTheme();
        const labels = { mint: '青春纯色', dark: '黑暗猎奇', medieval: '中世纪蒸汽', cyber: '赛博朋克' };
        window.Toast.ok(`已切换到：${labels[theme] || theme}`);
        if (S().page === 'settings') this.render();
      });
    },

    bindDock() {
      document.querySelectorAll('.dock-tab').forEach((tab) => {
        tab.addEventListener('click', () => {
          if (!S().activeQuestion()) return;
          S().dock = tab.dataset.dock;
          window.Pages.renderDock();
        });
      });
      document.getElementById('dock-close')?.addEventListener('click', () => {
        S().dock = null;
        window.Pages.renderDock();
      });
      const dock = document.getElementById('dock');
      const resizer = document.getElementById('dock-resizer');
      if (!dock || !resizer) return;
      resizer.addEventListener('pointerdown', (event) => {
        if (!document.body.classList.contains('dock-open')) return;
        const startX = event.clientX;
        const startWidth = S().settings.dockWidth || 420;
        dock.style.transition = 'none';
        resizer.setPointerCapture(event.pointerId);
        const move = (moveEvent) => {
          const width = Math.max(320, Math.min(760, startWidth + (startX - moveEvent.clientX)));
          S().settings.dockWidth = width;
          document.documentElement.style.setProperty('--dock-w', `${width}px`);
        };
        const up = () => {
          dock.style.transition = '';
          resizer.removeEventListener('pointermove', move);
          resizer.removeEventListener('pointerup', up);
          S().save();
        };
        resizer.addEventListener('pointermove', move);
        resizer.addEventListener('pointerup', up);
      });
    },

    bindTitlebar() {
      document.getElementById('win-min')?.addEventListener('click', () => window.api.minimize());
      document.getElementById('win-max')?.addEventListener('click', () => window.api.maximize());
      document.getElementById('win-close')?.addEventListener('click', () => {
        S().saveSync();
        window.api.close();
      });
      document.querySelector('.tb-brand')?.addEventListener('dblclick', () => window.api && window.api.maximize());
      if (!window.api) return;
      window.api.onMaximized((maximized) => {
        const button = document.getElementById('win-max');
        if (!button) return;
        button.innerHTML = maximized
          ? '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.2"><rect x="2.4" y="4" width="5.6" height="5.6" rx="1"/><path d="M4.4 4V2.4h5.2V7.6H8"/></svg>'
          : '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.2"><rect x="2.4" y="2.4" width="7.2" height="7.2" rx="1"/></svg>';
      });
    },

    bindShortcuts() {
      document.addEventListener('keydown', (event) => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
          event.preventDefault();
          S().saveSync();
          window.Toast.ok('已保存');
          return;
        }
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.key === 'Escape') {
          if (window.RichEditor && window.RichEditor.padOpen) {
            window.RichEditor.closePad();
            return;
          }
          if (window.Popover) window.Popover.close();
          if (S().dock) {
            S().dock = null;
            window.Pages.renderDock();
          }
          return;
        }
        const target = event.target;
        const typing = target && (target.closest && target.closest('input, textarea, select, [contenteditable="true"]'));
        if (typing) return;
        if (document.querySelector('#modal-root .modal-mask')) return;
        const key = event.key.toLowerCase();
        if (key === 'a') {
          if (S().page === 'detail' || S().page === 'review') this.openDock('answer');
        } else if (key === 'n') {
          if (S().page === 'detail' || S().page === 'review') this.openDock('notes');
        } else if (key === 'm') {
          this.go('mea');
        } else if (key === 'l') {
          this.go('list');
        } else if (key === 'r') {
          this.go('review');
        } else if (key === 't') {
          this.go('stats');
        } else if (key === 'c') {
          this.go('calendar');
        } else if (key === 'd') {
          this.go('trash');
        } else if (key === 's') {
          this.go('settings');
        } else if (key === '/') {
          event.preventDefault();
          this.go('search');
          setTimeout(() => document.getElementById('search-input')?.focus(), 120);
        }
      });
    }
  };

  window.App = App;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => App.init());
  } else {
    App.init();
  }
})();
