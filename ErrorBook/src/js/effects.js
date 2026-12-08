(function () {
  'use strict';

  const root = () => document.getElementById('particle-root');
  const esc = (s) => window.State.escapeHtml(s);

  const Effects = {
    init() {
      document.addEventListener('click', (event) => {
        const target = event.target.closest('.btn, .icon-btn, .f-btn, .nav-item, .book-btn, .star-btn, .tb-btn');
        if (!target || target.dataset.noFx !== undefined) return;
        if (target.classList.contains('star-btn')) return;
        this.burst(event.clientX, event.clientY, { count: 7, spread: 34, size: [2, 5], colors: ['--primary', '--primary-2'] });
      }, true);
    },

    themeColor(name, fallback) {
      const value = getComputedStyle(document.body).getPropertyValue(name).trim();
      return value || fallback;
    },

    burst(x, y, options = {}) {
      if (document.body.dataset.anim === 'off') return;
      const host = root();
      if (!host) return;
      const count = options.count || 8;
      const spread = options.spread || 42;
      const min = (options.size && options.size[0]) || 2;
      const max = (options.size && options.size[1]) || 6;
      const palette = (options.colors || ['--primary', '--primary-2']).map((name) => this.themeColor(name, '#2fc1a3'));
      for (let i = 0; i < count; i += 1) {
        const dot = document.createElement('span');
        dot.className = 'fx-particle';
        const size = min + Math.random() * (max - min);
        dot.style.width = `${size}px`;
        dot.style.height = `${size}px`;
        dot.style.left = `${x - size / 2}px`;
        dot.style.top = `${y - size / 2}px`;
        dot.style.background = palette[Math.floor(Math.random() * palette.length)];
        dot.style.boxShadow = `0 0 ${size * 2}px currentColor`;
        host.appendChild(dot);
        const angle = Math.random() * Math.PI * 2;
        const distance = spread * (0.35 + Math.random() * 0.9);
        const dx = Math.cos(angle) * distance;
        const dy = Math.sin(angle) * distance - 8;
        dot.animate(
          [
            { transform: 'translate(0,0) scale(1)', opacity: 1 },
            { transform: `translate(${dx}px, ${dy}px) scale(.15)`, opacity: 0 }
          ],
          { duration: 420 + Math.random() * 420, easing: 'cubic-bezier(.2,.7,.3,1)' }
        ).onfinish = () => dot.remove();
      }
    },

    starBurst(element) {
      if (!element) return;
      const rect = element.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      this.burst(x, y, {
        count: 16,
        spread: 58,
        size: [2, 7],
        colors: ['--star-color', '--star-color', '--primary-2']
      });
    }
  };

  const Toast = {
    show(message, type = 'info', duration = 2500) {
      const host = document.getElementById('toast-root');
      if (!host) return;
      const el = document.createElement('div');
      el.className = `toast ${type}`;
      el.textContent = message;
      host.appendChild(el);
      setTimeout(() => {
        el.animate([{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: 'translateY(8px)' }], { duration: 240, easing: 'ease', fill: 'forwards' }).onfinish = () => el.remove();
      }, duration);
      return el;
    },
    ok(message) { return this.show(message, 'ok'); },
    warn(message) { return this.show(message, 'warn'); },
    err(message) { return this.show(message, 'err', 3600); }
  };

  let activeModal = null;
  const modalStack = [];

  function closeModalMask(mask, result) {
    const index = modalStack.indexOf(mask);
    if (index < 0) return;
    modalStack.splice(index, 1);
    activeModal = modalStack[modalStack.length - 1] || null;
    mask.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'ease', fill: 'forwards' }).onfinish = () => mask.remove();
    // 窗口在后台时动画可能不触发 onfinish，兜底移除，避免遮罩卡住
    setTimeout(() => { if (mask.isConnected) mask.remove(); }, 260);
    if (typeof mask._onClose === 'function') {
      const onClose = mask._onClose;
      mask._onClose = null;
      onClose(result);
    }
  }

  const Modal = {
    open(options = {}) {
      const host = document.getElementById('modal-root');
      if (!host) return null;
      const mask = document.createElement('div');
      mask.className = 'modal-mask';
      mask.innerHTML = `
        <div class="modal ${options.size || ''}" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h3>${esc(options.title || '')}</h3>
            <div class="spacer"></div>
            <button class="icon-btn" data-close title="关闭">×</button>
          </div>
          <div class="modal-body">${options.body || ''}</div>
          ${options.footer ? `<div class="modal-foot">${options.footer}</div>` : ''}
        </div>`;
      host.appendChild(mask);
      modalStack.push(mask);
      activeModal = mask;
      mask._onClose = typeof options.onClose === 'function' ? options.onClose : null;
      let closePending = false;
      const requestClose = async (result) => {
        if (closePending) return;
        closePending = true;
        try {
          if (typeof options.beforeClose === 'function') {
            const allowed = await options.beforeClose();
            if (!allowed) {
              closePending = false;
              return;
            }
          }
          closeModalMask(mask, result);
        } catch (err) {
          closePending = false;
        }
      };
      const close = (result) => requestClose(result);
      mask.querySelector('[data-close]').addEventListener('click', () => close());
      if (options.closeOnMask !== false) {
        mask.addEventListener('mousedown', (event) => {
          if (event.target === mask) close();
        });
      }
      mask.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          close();
        }
      });
      if (typeof options.onMount === 'function') {
        options.onMount(mask, { close });
      }
      setTimeout(() => {
        const first = mask.querySelector('input, textarea, [contenteditable="true"], button.btn-primary');
        if (first) first.focus();
      }, 80);
      return { mask, close };
    },

    close(result) {
      const mask = modalStack[modalStack.length - 1];
      if (!mask) return;
      closeModalMask(mask, result);
    },

    closeAll() {
      while (modalStack.length) {
        const mask = modalStack.pop();
        if (typeof mask._onClose === 'function') {
          const onClose = mask._onClose;
          mask._onClose = null;
          onClose(false);
        }
        mask.remove();
      }
      activeModal = null;
    },

    confirm(options = {}) {
      return new Promise((resolve) => {
        let settled = false;
        const finish = (value) => {
          if (settled) return;
          settled = true;
          resolve(value);
        };
        Modal.open({
          title: options.title || '确认操作',
          size: 'sm',
          body: `<p style="margin:0;font-size:13px;line-height:1.8;color:var(--ink-soft)">${esc(options.message || '确定继续吗？')}</p>`,
          footer: `
            <div class="spacer"></div>
            <button class="btn btn-ghost" data-cancel>取消</button>
            <button class="btn ${options.danger ? 'btn-danger' : 'btn-primary'}" data-ok>${esc(options.okText || '确定')}</button>`,
          onClose: () => finish(false),
          onMount(mask, { close }) {
            mask.querySelector('[data-cancel]').addEventListener('click', () => {
              finish(false);
              close();
            });
            mask.querySelector('[data-ok]').addEventListener('click', () => {
              finish(true);
              close();
            });
          }
        });
      });
    }
  };

  let activePopover = null;

  const Popover = {
    show(anchor, html, options = {}) {
      this.close();
      if (!anchor) return null;
      const el = document.createElement('div');
      el.className = 'popover';
      el.innerHTML = html;
      document.body.appendChild(el);
      activePopover = el;
      const rect = anchor.getBoundingClientRect();
      const width = el.offsetWidth;
      const height = el.offsetHeight;
      let left = rect.left + rect.width / 2 - width / 2;
      left = Math.max(12, Math.min(left, window.innerWidth - width - 12));
      let top = rect.bottom + 8;
      if (top + height > window.innerHeight - 12) top = rect.top - height - 8;
      if (top < 12) top = 12;
      el.style.left = `${left}px`;
      el.style.top = `${top}px`;
      if (typeof options.onMount === 'function') options.onMount(el);
      const closer = (event) => {
        if (el.contains(event.target) || anchor.contains(event.target)) return;
        Popover.close();
      };
      setTimeout(() => document.addEventListener('mousedown', closer), 0);
      el._closer = closer;
      return el;
    },
    close() {
      if (!activePopover) return;
      document.removeEventListener('mousedown', activePopover._closer);
      activePopover.remove();
      activePopover = null;
    }
  };

  const ColorPalette = {
    colors: ['#17201d', '#d94b4b', '#2f6fbf', '#8a5a2b', '#2fc1a3', '#e0a800', '#7c4dff', '#e5488f', '#1b1b1b', '#ffffff'],
    open(anchor, onPick) {
      document.querySelectorAll('.color-pop').forEach((el) => el.remove());
      const pop = document.createElement('div');
      pop.className = 'color-pop';
      const rootStyle = getComputedStyle(document.body);
      const meaColor = (rootStyle.getPropertyValue('--mea') || '').trim() || '#d94b4b';
      const noteColor = (rootStyle.getPropertyValue('--note') || '').trim() || '#2f6fbf';
      const defaults = [
        { color: meaColor, label: '默认 MEA 红' },
        { color: noteColor, label: '默认笔记蓝' }
      ];
      pop.innerHTML = defaults.map((item) => `<button class="color-dot default" style="background:${item.color}" data-color="${item.color}" title="${item.label}"></button>`).join('') +
        this.colors.map((color) => `<button class="color-dot" style="background:${color}" data-color="${color}" title="${color}"></button>`).join('') +
        `<div class="color-custom"><input type="color" value="#2f6fbf"><span style="font-size:10px;color:var(--ink-faint)">自定义颜色</span></div>`;
      document.body.appendChild(pop);
      const rect = anchor.getBoundingClientRect();
      const width = pop.offsetWidth;
      let left = rect.left + rect.width / 2 - width / 2;
      left = Math.max(10, Math.min(left, window.innerWidth - width - 10));
      let top = rect.bottom + 6;
      if (top + pop.offsetHeight > window.innerHeight - 10) top = rect.top - pop.offsetHeight - 6;
      pop.style.left = `${left}px`;
      pop.style.top = `${top}px`;
      const close = () => pop.remove();
      pop.querySelectorAll('[data-color]').forEach((btn) => {
        btn.addEventListener('mousedown', (event) => event.preventDefault());
        btn.addEventListener('click', () => {
          onPick(btn.dataset.color);
          close();
        });
      });
      const input = pop.querySelector('input[type="color"]');
      input.addEventListener('input', () => onPick(input.value));
      input.addEventListener('change', () => close());
      setTimeout(() => {
        const outside = (event) => {
          if (!pop.contains(event.target) && !anchor.contains(event.target)) {
            close();
            document.removeEventListener('mousedown', outside);
          }
        };
        document.addEventListener('mousedown', outside);
      }, 0);
      return pop;
    }
  };

  window.Effects = Effects;
  window.Toast = Toast;
  window.Modal = Modal;
  window.Popover = Popover;
  window.ColorPalette = ColorPalette;
})();
