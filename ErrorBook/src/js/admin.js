// 电脑端本地管理员面板：查看账号、重置密码、强制下线、删除账号。
// 密码以哈希保存，本面板无法查看原密码。
(function () {
  'use strict';

  const api = window.api;
  const available = !!(api && api.platform === 'desktop' && typeof api.adminStatus === 'function');
  let board = null;
  let currentAccounts = [];

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtDate(value) {
    if (!value) return '还没有同步';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('zh-CN');
  }

  function passwordIssue(value) {
    const password = String(value || '');
    if (password.length < 8) return '密码至少 8 位';
    if (!/[a-z]/.test(password)) return '密码需要至少一个小写英文字母';
    if (!/[A-Z]/.test(password)) return '密码需要至少一个大写英文字母';
    if (!/[0-9]/.test(password)) return '密码需要至少一个数字';
    return '';
  }

  function el(id) {
    return document.getElementById(id);
  }

  function showGate(which) {
    el('admin-setup-form')?.classList.toggle('hidden', which !== 'setup');
    el('admin-login-form')?.classList.toggle('hidden', which !== 'login');
    el('admin-main')?.classList.toggle('hidden', which !== 'main');
  }

  function setGateText(text, kind) {
    const status = el('admin-gate-status');
    if (!status) return;
    status.textContent = text || '';
    status.className = `auth-status ${kind || ''}`;
  }

  function setError(id, message) {
    const node = el(id);
    if (node) node.textContent = message || '';
  }

  async function refreshStatus() {
    if (!available) return;
    showGate('none');
    setGateText('正在检查管理员密码…', 'busy');
    try {
      const status = await api.adminStatus();
      if (status && status.unlocked) {
        setGateText('管理员已解锁', 'on');
        showGate('main');
        loadAccounts();
        return;
      }
      if (status && status.configured) {
        setGateText('请输入管理员密码；管理员密码只保存在这台电脑上。', '');
        showGate('login');
        setTimeout(() => el('admin-login-password')?.focus(), 80);
      } else {
        setGateText('第一次使用：先设置一个管理员密码。它只保存在这台电脑上，不会同步到手机。', '');
        showGate('setup');
        setTimeout(() => el('admin-setup-password')?.focus(), 80);
      }
    } catch (err) {
      setGateText(err.message || '无法读取管理员状态', 'error');
    }
  }

  async function loadAccounts() {
    try {
      const result = await api.adminList();
      if (!result || !result.ok) {
        if (result && result.locked) {
          showGate('login');
          setGateText('管理员登录已失效，请重新输入密码。', 'error');
          return;
        }
        throw new Error((result && result.error) || '读取账号失败');
      }
      currentAccounts = result.accounts || [];
      renderAccounts();
    } catch (err) {
      const list = el('admin-list');
      if (list) list.innerHTML = `<p class="danger" style="font-size:12px">${esc(err.message)}</p>`;
    }
  }

  function renderAccounts() {
    const list = el('admin-list');
    const count = el('admin-count');
    if (count) count.textContent = `共 ${currentAccounts.length} 个账号`;
    if (!list) return;
    if (!currentAccounts.length) {
      list.innerHTML = '<div class="admin-empty">还没有账号。在登录页创建账号后，会出现在这里。</div>';
      return;
    }
    list.innerHTML = currentAccounts.map((account) => `
      <div class="admin-row" data-account="${esc(account.username)}">
        <div class="admin-user">
          <b>${esc(account.username)}</b>
          <span>注册：${esc(fmtDate(account.createdAt))}</span>
        </div>
        <div class="admin-meta">
          <span>题目：${Number(account.questions) || 0} 道</span>
          <span>最后同步：${esc(fmtDate(account.updatedAt))}</span>
        </div>
        <div class="admin-actions">
          <button class="btn btn-sm btn-primary" data-action="reset">重置密码</button>
          <button class="btn btn-sm" data-action="logout">强制下线</button>
          <button class="btn btn-sm btn-ghost danger" data-action="delete">删除账号</button>
        </div>
      </div>`).join('');
  }

  function openReset(username) {
    if (!window.Modal) return;
    window.Modal.open({
      title: '重置密码',
      size: 'sm',
      body: `
        <p style="margin:0 0 10px;font-size:12px;line-height:1.8;color:var(--ink-soft)">
          给账号 <b>${esc(username)}</b> 设置一个新密码。重置后，这个账号在所有手机和电脑上的登录都会失效，需要用新密码重新登录。
        </p>
        <label class="auth-field"><span>新密码</span>
          <div class="auth-password-wrap">
            <input class="input" id="admin-reset-password" type="password" placeholder="至少 8 位，含大写、小写字母和数字" autocomplete="new-password">
            <button class="auth-eye" type="button" data-password-eye="admin-reset-password" aria-label="显示密码" title="显示密码">
              <svg class="eye-open" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="2.6"/></svg>
              <svg class="eye-off" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18"/><path d="M10.6 6.2A10.7 10.7 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-3 3.6M6.1 6.4A17.6 17.6 0 0 0 2.5 12s3.5 6 9.5 6c1.5 0 2.8-.4 4-1"/></svg>
            </button>
          </div>
        </label>
        <label class="auth-field"><span>再输一次新密码</span>
          <div class="auth-password-wrap">
            <input class="input" id="admin-reset-confirm" type="password" placeholder="两次密码要一致" autocomplete="new-password">
            <button class="auth-eye" type="button" data-password-eye="admin-reset-confirm" aria-label="显示密码" title="显示密码">
              <svg class="eye-open" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="2.6"/></svg>
              <svg class="eye-off" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18"/><path d="M10.6 6.2A10.7 10.7 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-3 3.6M6.1 6.4A17.6 17.6 0 0 0 2.5 12s3.5 6 9.5 6c1.5 0 2.8-.4 4-1"/></svg>
            </button>
          </div>
        </label>
        <div class="auth-error" id="admin-reset-error"></div>`,
      footer: '<div class="spacer"></div><button class="btn btn-ghost" data-cancel>取消</button><button class="btn btn-primary" data-ok>确认重置</button>',
      onMount(mask, { close }) {
        const eyes = mask.querySelectorAll('[data-password-eye]');
        eyes.forEach((button) => {
          button.addEventListener('click', () => {
            const input = mask.querySelector(`#${button.dataset.passwordEye}`);
            if (!input) return;
            const show = input.type === 'password';
            input.type = show ? 'text' : 'password';
            button.classList.toggle('on', show);
          });
        });
        mask.querySelector('[data-cancel]').addEventListener('click', close);
        mask.querySelector('[data-ok]').addEventListener('click', async () => {
          const password = String((mask.querySelector('#admin-reset-password') || {}).value || '');
          const confirm = String((mask.querySelector('#admin-reset-confirm') || {}).value || '');
          const issue = passwordIssue(password);
          const error = mask.querySelector('#admin-reset-error');
          if (issue) { error.textContent = issue; return; }
          if (password !== confirm) { error.textContent = '两次输入的密码不一致'; return; }
          error.textContent = '';
          const button = mask.querySelector('[data-ok]');
          button.disabled = true;
          button.textContent = '正在重置…';
          try {
            const result = await api.adminResetPassword({ username, newPassword: password });
            if (!result || !result.ok) throw new Error((result && result.error) || '重置失败');
            close();
            if (window.Toast) window.Toast.ok(`已重置「${username}」的密码，旧登录已全部失效`);
            loadAccounts();
          } catch (err) {
            error.textContent = err.message;
            button.disabled = false;
            button.textContent = '确认重置';
          }
        });
      }
    });
  }

  async function forceLogout(username) {
    if (!window.Modal) return;
    const ok = await window.Modal.confirm({
      title: '强制下线',
      message: `让「${username}」在所有手机和电脑上退出登录。对方需要重新输入密码才能继续同步，题目数据不会丢失。`,
      danger: true,
      okText: '强制下线'
    });
    if (!ok) return;
    try {
      const result = await api.adminForceLogout(username);
      if (!result || !result.ok) throw new Error((result && result.error) || '操作失败');
      if (window.Toast) window.Toast.ok(`已让「${username}」下线`);
    } catch (err) {
      if (window.Toast) window.Toast.err(err.message);
    }
  }

  async function deleteAccount(username) {
    if (!window.Modal) return;
    const ok = await window.Modal.confirm({
      title: '删除账号',
      message: `确定删除账号「${username}」吗？账号会从列表消失，它的题库会移到电脑上的 deleted 备份目录，不会直接永久删除。`,
      danger: true,
      okText: '删除账号'
    });
    if (!ok) return;
    try {
      const result = await api.adminDelete(username);
      if (!result || !result.ok) throw new Error((result && result.error) || '删除失败');
      if (window.Toast) window.Toast.ok(`已删除账号「${username}」`);
      loadAccounts();
    } catch (err) {
      if (window.Toast) window.Toast.err(err.message);
    }
  }

  function bind() {
    if (board) return;
    board = el('admin-screen');
    if (!board) return;
    el('auth-admin-link')?.addEventListener('click', open);
    el('admin-close')?.addEventListener('click', close);
    el('admin-refresh')?.addEventListener('click', loadAccounts);
    el('admin-lock')?.addEventListener('click', async () => {
      try { await api.adminLock(); } catch (err) { /* ignore */ }
      currentAccounts = [];
      showGate('login');
      setGateText('已锁定管理员面板，请重新输入管理员密码。', '');
      const field = el('admin-login-password');
      if (field) field.value = '';
    });

    el('admin-setup-form')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const password = String((el('admin-setup-password') || {}).value || '');
      const confirm = String((el('admin-setup-confirm') || {}).value || '');
      const issue = passwordIssue(password);
      if (issue) { setError('admin-setup-error', issue); return; }
      if (password !== confirm) { setError('admin-setup-error', '两次输入的密码不一致'); return; }
      setError('admin-setup-error', '');
      const button = el('admin-setup-submit');
      if (button) { button.disabled = true; button.textContent = '正在设置…'; }
      try {
        const result = await api.adminSetup(password);
        if (!result || !result.ok) throw new Error((result && result.error) || '设置失败');
        if (window.Toast) window.Toast.ok('管理员密码已设置');
        showGate('main');
        setGateText('管理员已解锁', 'on');
        loadAccounts();
      } catch (err) {
        setError('admin-setup-error', err.message);
      } finally {
        if (button) { button.disabled = false; button.textContent = '设置并进入'; }
      }
    });

    el('admin-login-form')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const password = String((el('admin-login-password') || {}).value || '');
      if (!password) { setError('admin-login-error', '请输入管理员密码'); return; }
      setError('admin-login-error', '');
      const button = el('admin-login-submit');
      if (button) { button.disabled = true; button.textContent = '正在解锁…'; }
      try {
        const result = await api.adminLogin(password);
        if (!result || !result.ok) throw new Error((result && result.error) || '管理员密码不正确');
        showGate('main');
        setGateText('管理员已解锁', 'on');
        loadAccounts();
      } catch (err) {
        setError('admin-login-error', err.message);
      } finally {
        if (button) { button.disabled = false; button.textContent = '解锁管理员面板'; }
      }
    });

    el('admin-list')?.addEventListener('click', (event) => {
      const button = event.target.closest('[data-action]');
      if (!button) return;
      const row = button.closest('[data-account]');
      if (!row) return;
      const username = row.dataset.account;
      if (button.dataset.action === 'reset') openReset(username);
      else if (button.dataset.action === 'logout') forceLogout(username);
      else if (button.dataset.action === 'delete') deleteAccount(username);
    });
  }

  function open() {
    if (!available) return;
    bind();
    const screen = el('admin-screen');
    if (!screen) return;
    screen.classList.remove('hidden');
    document.body.classList.add('auth-open');
    showGate('none');
    setGateText('正在检查管理员密码…', 'busy');
    refreshStatus();
  }

  function close() {
    const screen = el('admin-screen');
    if (screen) screen.classList.add('hidden');
    if (available) api.adminLock().catch(() => {});
    const auth = el('auth-screen');
    if (!auth || auth.classList.contains('hidden')) document.body.classList.remove('auth-open');
  }

  if (available) {
    bind();
  }
  window.Admin = { open, close };
})();
