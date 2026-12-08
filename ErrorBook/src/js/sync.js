(function () {
  'use strict';

  const KEY = 'meb.sync.v1';
  const isMobile = !window.api || window.api.platform === 'mobile';
  const state = {
    server: '',
    token: '',
    username: '',
    revision: 0,
    pending: false,
    lastSyncAt: 0,
    clientId: `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
  };
  let desktopPort = 8787;
  let desktopAddresses = [];
  let booted = false;
  let offlineOnce = false;
  let busy = false;
  let pushing = false;
  let pushTimer = null;
  let pollTimer = null;
  let queuedRemote = null;
  let uiBound = false;
  let activeMode = 'login';

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
      ['server', 'token', 'username'].forEach((key) => {
        if (typeof saved[key] === 'string') state[key] = saved[key];
      });
      state.revision = Number(saved.revision) || 0;
      state.pending = !!saved.pending;
      state.lastSyncAt = Number(saved.lastSyncAt) || 0;
    } catch (err) { /* ignore */ }
  }

  function persist() {
    try {
      localStorage.setItem(KEY, JSON.stringify({
        server: state.server,
        token: state.token,
        username: state.username,
        revision: state.revision,
        pending: state.pending,
        lastSyncAt: state.lastSyncAt
      }));
    } catch (err) { /* ignore */ }
  }

  function normalizeServer(value) {
    let text = String(value || '').trim();
    if (!text) return '';
    if (!/^https?:\/\//i.test(text)) text = `http://${text}`;
    try {
      const url = new URL(text);
      if (!url.port) url.port = String(desktopPort || 8787);
      return `${url.protocol}//${url.host}`;
    } catch (err) {
      return text.replace(/\/+$/, '');
    }
  }

  function currentServer() {
    const field = document.getElementById('auth-server');
    if (field && field.value.trim()) return normalizeServer(field.value);
    return state.server || (isMobile ? '' : `http://127.0.0.1:${desktopPort}`);
  }

  function friendlyError(err) {
    const message = String((err && err.message) || err || '同步失败');
    if (/Failed to fetch|NetworkError|fetch/i.test(message)) {
      return '连不上电脑端同步服务。请确认电脑开着、错题本正在运行，并检查 WiFi / ZeroTier 与地址端口。';
    }
    return message;
  }

  async function request(pathname, options = {}) {
    const server = (options.server || state.server || (isMobile ? '' : `http://127.0.0.1:${desktopPort}`)).replace(/\/+$/, '');
    if (!server) throw new Error('还没有填写电脑端地址');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeout || 20000);
    try {
      const headers = { 'Content-Type': 'application/json', 'X-Client-Id': state.clientId };
      if (options.auth !== false && state.token) headers.Authorization = `Bearer ${state.token}`;
      const response = await fetch(server + pathname, {
        method: options.method || 'GET',
        headers,
        body: options.body == null ? undefined : JSON.stringify(options.body),
        signal: controller.signal
      });
      let data = {};
      try { data = await response.json(); } catch (err) { data = {}; }
      if (response.status === 401) {
        state.token = '';
        state.username = '';
        state.revision = 0;
        state.pending = false;
        persist();
        updateUi('off');
        const authError = new Error(data.error || '登录已过期，请重新登录');
        authError.needLogin = true;
        throw authError;
      }
      if (!response.ok && !data.conflict) {
        throw new Error(data.error || `同步服务返回 HTTP ${response.status}`);
      }
      return { status: response.status, data, ok: response.ok };
    } finally {
      clearTimeout(timer);
    }
  }

  function hasLocalData() {
    if (!window.State || !window.State.books) return false;
    const books = window.State.books;
    const count = ['gs', 'xd'].reduce((sum, id) => {
      const book = books[id] || {};
      return sum + (book.questions || []).length + (book.meas || []).length;
    }, 0);
    return count > 0 || (window.State.trash || []).length > 0;
  }

  function localData() {
    return {
      settings: window.State ? window.State.settings : {},
      books: window.State ? window.State.books : {},
      trash: window.State ? window.State.trash : []
    };
  }

  function isEditing() {
    if (window.State && (window.State.editing || window.State.page === 'detail')) {
      const active = document.activeElement;
      if (active && (active.isContentEditable || active.closest && active.closest('.rich-editor'))) return true;
    }
    const editor = document.activeElement;
    if (editor && editor.isContentEditable) return true;
    return !!document.querySelector('#modal-root .modal-mask');
  }

  function applyRemote(remote) {
    if (!remote || !remote.data) return;
    state.revision = Number(remote.revision) || 0;
    state.pending = false;
    state.lastSyncAt = Date.now();
    if (window.State && window.State.applyRemote) window.State.applyRemote(remote.data);
    if (window.api && window.api.save && state.username) {
      try { window.api.save(remote.data, { account: state.username }); } catch (err) { /* ignore */ }
    }
    persist();
    updateUi('on');
  }

  function queueRemote(remote) {
    queuedRemote = remote;
    updateUi('pending');
    if (window.Toast) window.Toast.warn('收到另一台设备的更新，完成当前编辑后自动刷新');
  }

  function tryApplyQueued() {
    if (!queuedRemote || isEditing()) return;
    const remote = queuedRemote;
    queuedRemote = null;
    applyRemote(remote);
    if (window.Toast) window.Toast.ok('已同步另一台设备的最新数据');
  }

  async function backupLocalBefore(action) {
    try {
      const result = await request('/api/backup', { method: 'POST', body: { data: localData(), action } });
      return result.data && result.data.name;
    } catch (err) {
      return '';
    }
  }

  async function push(forceBaseRevision) {
    if (!state.token || !window.State) return false;
    if (pushing) return false;
    pushing = true;
    updateUi('busy');
    try {
      const baseRevision = Number.isFinite(forceBaseRevision) ? forceBaseRevision : state.revision;
      const result = await request('/api/data', {
        method: 'PUT',
        timeout: 120000,
        body: { baseRevision, data: localData(), force: forceBaseRevision < 0 }
      });
      if (result.status === 409) {
        pushing = false;
        await handleConflict(result.data);
        return false;
      }
      state.revision = Number(result.data.revision) || state.revision;
      state.pending = false;
      state.lastSyncAt = Date.now();
      persist();
      updateUi('on');
      return true;
    } catch (err) {
      state.pending = true;
      persist();
      updateUi('error');
      return false;
    } finally {
      pushing = false;
    }
  }

  async function pushForce(conflict) {
    if (!state.token) return false;
    if (pushing) return false;
    pushing = true;
    try {
      const result = await request('/api/data', {
        method: 'PUT',
        timeout: 120000,
        body: { baseRevision: conflict.revision, data: localData(), force: true }
      });
      state.revision = Number(result.data.revision) || state.revision;
      state.pending = false;
      state.lastSyncAt = Date.now();
      persist();
      updateUi('on');
      if (window.Toast) window.Toast.ok('已用本机版本覆盖电脑端数据（电脑端已自动备份）');
      return true;
    } catch (err) {
      updateUi('error');
      if (window.Toast) window.Toast.err(friendlyError(err));
      return false;
    } finally {
      pushing = false;
    }
  }

  function askConflict() {
    return new Promise((resolve) => {
      if (!window.Modal) {
        resolve('remote');
        return;
      }
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        resolve(value);
      };
      window.Modal.open({
        title: '同步冲突',
        size: 'sm',
        body: `<p style="margin:0 0 8px;font-size:13px;line-height:1.8;color:var(--ink-soft)">电脑端和本机都有修改，需要选择保留哪一份。选中的版本会覆盖另一份，被覆盖的数据会自动备份，不会直接丢失。</p>
          <p style="margin:0;font-size:11px;line-height:1.7;color:var(--ink-faint)">一般情况：如果刚在手机上录入，选「用本机覆盖」；如果刚在电脑上改过，选「用电脑版本」。</p>`,
        footer: `
          <div class="spacer"></div>
          <button class="btn btn-ghost" data-later>稍后处理</button>
          <button class="btn" data-remote>用电脑版本</button>
          <button class="btn btn-primary" data-local>用本机覆盖</button>`,
        onClose: () => finish('later'),
        onMount(mask, { close }) {
          mask.querySelector('[data-later]').addEventListener('click', () => { finish('later'); close(); });
          mask.querySelector('[data-remote]').addEventListener('click', () => { finish('remote'); close(); });
          mask.querySelector('[data-local]').addEventListener('click', () => { finish('local'); close(); });
        }
      });
    });
  }

  async function handleConflict(conflict) {
    updateUi('conflict');
    const choice = await askConflict();
    if (choice === 'later') {
      state.pending = true;
      persist();
      return;
    }
    if (choice === 'remote') {
      await backupLocalBefore('conflict-local');
      applyRemote(conflict);
      if (window.Toast) window.Toast.ok('已使用电脑端版本，本机修改已备份');
      return;
    }
    await pushForce(conflict);
  }

  async function pull() {
    if (!state.token || busy || !navigator.onLine) return false;
    if (state.pending) {
      schedulePush(400);
      return false;
    }
    busy = true;
    try {
      const result = await request('/api/data');
      const remote = result.data;
      if (Number(remote.revision) > state.revision) {
        if (isEditing()) queueRemote(remote);
        else {
          applyRemote(remote);
          if (window.Toast) window.Toast.ok('已从电脑端同步最新数据');
        }
      } else if (Number(remote.revision) < state.revision) {
        state.revision = Number(remote.revision) || 0;
        persist();
      }
      updateUi('on');
      return true;
    } catch (err) {
      if (err.needLogin) {
        if (isMobile) openAuth();
        if (window.Toast) window.Toast.warn('登录已过期，请重新登录');
      } else {
        updateUi('error');
      }
      return false;
    } finally {
      busy = false;
    }
  }

  function schedulePush(delay) {
    if (!state.token) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => { push(); }, delay == null ? 1200 : delay);
  }

  function onLocalChange() {
    if (!state.token) return;
    state.pending = true;
    persist();
    updateUi('pending');
    schedulePush();
  }

  function activeAccount() {
    return state.token ? state.username : '';
  }

  function countQuestions(data) {
    const books = (data && data.books) || {};
    return ['gs', 'xd'].reduce((sum, id) => sum + (((books[id] || {}).questions || []).length), 0);
  }

  function cacheHasData(data) {
    if (!data) return false;
    return countQuestions(data) > 0 || ((data.trash || []).length > 0);
  }

  async function switchAccountStorage(username) {
    if (window.api && window.api.setAccount) {
      try {
        return await window.api.setAccount(username || '');
      } catch (err) {
        return null;
      }
    }
    return null;
  }

  async function readDesktopAccountCache(username) {
    if (!window.api || !window.api.loadAccountCache) return null;
    try {
      const result = await window.api.loadAccountCache(username);
      return result && result.ok ? result.data : null;
    } catch (err) {
      return null;
    }
  }



  function startTimers() {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(() => {
      tryApplyQueued();
      if (state.pending) {
        if (!busy) push();
      } else {
        pull();
      }
    }, 15000);
  }

  function stopTimers() {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = null;
    clearTimeout(pushTimer);
    pushTimer = null;
  }

  async function backupData(data) {
    try {
      await request('/api/backup', { method: 'POST', body: { data } });
    } catch (err) { /* 备份失败不阻塞 */ }
  }

  async function afterLogin(knownRevision) {
    updateUi('busy');
    let remote = null;
    try {
      const result = await request('/api/data');
      remote = result.data;
    } catch (err) {
      updateUi('error');
      throw err;
    }
    const serverRevision = Number(remote.revision) || 0;
    const guestHadData = hasLocalData();
    const mobileCache = await switchAccountStorage(state.username);
    const accountCache = mobileCache || (window.api && window.api.setAccount ? null : await readDesktopAccountCache(state.username));
    const cacheUsable = cacheHasData(accountCache);

    if (cacheUsable && serverRevision <= Number(knownRevision || 0)) {
      // 本机这个账号有缓存，且电脑端没有更新的版本：以本机缓存为准并补传
      applyRemote({ data: accountCache, revision: serverRevision });
      await push(serverRevision);
    } else if (serverRevision === 0 && guestHadData) {
      // 账号在电脑上还没有题目：不再询问，直接把本机未登录题目转入这个账号
      const count = countQuestions({ books: window.State ? window.State.books : {} });
      const ok = await push(0);
      if (ok && window.Toast) {
        window.Toast.ok(`已把本机 ${count} 道题转入账号「${state.username}」`);
      }
    } else if (serverRevision > 0) {
      // 电脑端这个账号有数据：显示该账号的题目（别人的账号就是别人的题）
      if (cacheUsable) await backupData(accountCache);
      applyRemote(remote);
    } else {
      applyRemote(remote);
    }
    startTimers();
    updateUi('on');
  }

  async function login(server, username, password) {
    const target = normalizeServer(server);
    if (!target) throw new Error('请填写电脑端地址，例如 192.168.1.10:8787');
    const knownRevision = state.revision;
    if (!state.token && window.State) {
      try { window.State.saveSync(); } catch (err) { /* ignore */ }
    }
    state.server = target;
    const result = await request('/api/login', {
      method: 'POST',
      auth: false,
      server: target,
      body: { username, password }
    });
    state.token = result.data.token;
    state.username = result.data.username || username;
    state.revision = Number(result.data.revision) || 0;
    state.pending = false;
    persist();
    await afterLogin(knownRevision);
  }

  async function register(server, username, password, inviteCode) {
    const target = normalizeServer(server);
    if (!target) throw new Error('请填写电脑端地址，例如 192.168.1.10:8787');
    const knownRevision = state.revision;
    if (!state.token && window.State) {
      try { window.State.saveSync(); } catch (err) { /* ignore */ }
    }
    state.server = target;
    const result = await request('/api/register', {
      method: 'POST',
      auth: false,
      server: target,
      body: { username, password, inviteCode }
    });
    state.token = result.data.token;
    state.username = result.data.username || username;
    state.revision = Number(result.data.revision) || 0;
    state.pending = false;
    persist();
    await afterLogin(knownRevision);
  }

  function setMode(mode) {
    activeMode = mode === 'register' ? 'register' : 'login';
    document.querySelectorAll('[data-auth-tab]').forEach((tab) => {
      tab.classList.toggle('active', tab.dataset.authTab === activeMode);
    });
    const inviteWrap = document.getElementById('auth-invite-wrap');
    if (inviteWrap) inviteWrap.classList.toggle('hidden', activeMode !== 'register');
    const confirmWrap = document.getElementById('auth-confirm-wrap');
    if (confirmWrap) confirmWrap.classList.toggle('hidden', activeMode !== 'register');
    const passwordInput = document.getElementById('auth-password');
    if (passwordInput) passwordInput.setAttribute('autocomplete', activeMode === 'register' ? 'new-password' : 'current-password');
    const submit = document.getElementById('auth-submit');
    if (submit) submit.textContent = activeMode === 'register' ? '创建账号并登录' : '登录';
    const hint = document.getElementById('auth-hint');
    if (hint) {
      hint.textContent = activeMode === 'register'
        ? '第一次使用：在电脑上创建账号，用户名和密码手机电脑通用。密码至少 8 位，需包含大写字母、小写字母和数字。'
        : '登录后显示这个账号自己的题目；本机未登录的题目会保留，退出登录后可以继续看到。登录别人电脑上创建的账号时，把电脑端地址改成那台电脑显示的地址。';
    }
    const error = document.getElementById('auth-error');
    if (error) error.textContent = '';
  }

  function updateUi(status) {
    const dot = document.getElementById('sync-dot');
    const labels = {
      on: '已连接，自动同步',
      pending: '有修改待同步',
      busy: '正在同步…',
      conflict: '同步冲突，点此处理',
      error: '连不上电脑端，点此重试',
      off: '未登录，点此登录'
    };
    const value = status || (state.token ? 'on' : 'off');
    if (dot) {
      dot.className = `sync-dot ${value}`;
      dot.title = labels[value] || labels.off;
    }
    const button = document.getElementById('sync-btn');
    if (button) {
      const label = button.querySelector('.nav-label');
      if (label) label.textContent = state.token ? '同步' : '登录';
      button.title = labels[value] || '';
      button.classList.toggle('sync-warn', value === 'error' || value === 'conflict');
    }
    const statusEl = document.getElementById('auth-status');
    if (statusEl && !statusEl.dataset.busy) {
      statusEl.textContent = labels[value] || '';
      statusEl.className = `auth-status ${value}`;
    }
    const accountName = document.getElementById('auth-account-name');
    if (accountName) accountName.textContent = state.username || '未登录';
    const accountServer = document.getElementById('auth-account-server');
    if (accountServer) accountServer.textContent = state.server || '';
    const last = document.getElementById('auth-last-sync');
    if (last) {
      last.textContent = state.lastSyncAt
        ? `上次同步：${new Date(state.lastSyncAt).toLocaleString('zh-CN')}`
        : '还没有同步记录';
    }
  }

  function showForm(show) {
    const form = document.getElementById('auth-form');
    const account = document.getElementById('auth-account');
    const tabs = document.getElementById('auth-tabs');
    if (form) form.classList.toggle('hidden', !show);
    if (account) account.classList.toggle('hidden', show);
    if (tabs) tabs.classList.toggle('hidden', !show);
    const close = document.getElementById('auth-close');
    if (close) close.classList.remove('hidden');
  }

  function openAuth() {
    const screen = document.getElementById('auth-screen');
    if (!screen) return;
    screen.classList.remove('hidden');
    document.body.classList.add('auth-open');
    const serverField = document.getElementById('auth-server');
    if (serverField) {
      if (!serverField.value) {
        serverField.value = state.server || (isMobile ? '' : `http://127.0.0.1:${desktopPort}`);
      }
      serverField.readOnly = false;
    }
    const userField = document.getElementById('auth-username');
    if (userField && !userField.value) userField.value = state.username || '';
    showForm(!state.token);
    setMode(activeMode);
    updateUi(state.token ? (state.pending ? 'pending' : 'on') : 'off');
    refreshStatus();
  }

  function closeAuth() {
    const screen = document.getElementById('auth-screen');
    if (screen) screen.classList.add('hidden');
    document.body.classList.remove('auth-open');
    offlineOnce = true;
  }

  async function refreshStatus() {
    const statusEl = document.getElementById('auth-status');
    const addressEl = document.getElementById('auth-addresses');
    const server = currentServer();
    if (!server) {
      if (statusEl) {
        statusEl.textContent = '请填写电脑端地址（例如 192.168.1.10:8787）';
        statusEl.className = 'auth-status off';
      }
      return;
    }
    if (statusEl) {
      statusEl.dataset.busy = '1';
      statusEl.textContent = '正在连接电脑端…';
      statusEl.className = 'auth-status busy';
    }
    try {
      const result = await request('/api/status', { auth: false, server, timeout: 8000 });
      const info = result.data;
      const initialized = !!info.initialized;
      if (statusEl) {
        statusEl.textContent = initialized ? '电脑端已连接 · 账号已创建' : '电脑端已连接 · 还没有账号，请先创建';
        statusEl.className = 'auth-status on';
      }
      if (addressEl) {
        const list = Array.isArray(info.addresses) ? info.addresses : [];
        desktopAddresses = list;
        const preferred = list.filter((item) => /^10\./.test(item.address)).map((item) => item.address);
        const lan = list.filter((item) => /^192\.168\.|^172\.(1[6-9]|2\d|3[01])\./.test(item.address)).map((item) => item.address);
        const addresses = (preferred.length ? preferred : lan.length ? lan : list.map((item) => item.address));
        addressEl.innerHTML = (addresses.length
          ? `手机填写：${addresses.map((ip) => `<b>${ip}:${info.port || desktopPort}</b>`).join(' 或 ')}`
          : '手机需要用电脑的局域网 IP 或 ZeroTier IP 连接')
          + (initialized && info.inviteCode ? `<br>邀请码：<b>${info.inviteCode}</b>（创建第二个账号时用）` : '');
      }
      if (!initialized && activeMode !== 'register') setMode('register');
    } catch (err) {
      if (statusEl) {
        statusEl.textContent = friendlyError(err);
        statusEl.className = 'auth-status error';
      }
      if (addressEl) addressEl.textContent = '';
    } finally {
      if (statusEl) delete statusEl.dataset.busy;
    }
  }

  function setAuthError(message) {
    const error = document.getElementById('auth-error');
    if (error) error.textContent = message || '';
  }

  function setBusy(value) {
    const submit = document.getElementById('auth-submit');
    if (submit) {
      submit.disabled = !!value;
      submit.textContent = value ? '请稍候…' : (activeMode === 'register' ? '创建账号并登录' : '登录');
    }
  }

  async function submitAuth(event) {
    event.preventDefault();
    if (busy) return;
    const server = currentServer();
    const username = String((document.getElementById('auth-username') || {}).value || '').trim();
    const password = String((document.getElementById('auth-password') || {}).value || '');
    const confirm = String((document.getElementById('auth-confirm') || {}).value || '');
    const inviteCode = String((document.getElementById('auth-invite') || {}).value || '').trim();
    if (!username) { setAuthError('请填写用户名'); return; }
    if (!password) { setAuthError('请填写密码'); return; }
    if (activeMode === 'register') {
      if (password.length < 8) { setAuthError('密码至少 8 位'); return; }
      if (!/[a-z]/.test(password)) { setAuthError('密码需要至少一个小写英文字母'); return; }
      if (!/[A-Z]/.test(password)) { setAuthError('密码需要至少一个大写英文字母'); return; }
      if (!/[0-9]/.test(password)) { setAuthError('密码需要至少一个数字'); return; }
      if (password !== confirm) { setAuthError('两次输入的密码不一致'); return; }
    }
    setAuthError('');
    busy = true;
    setBusy(true);
    try {
      if (activeMode === 'register') await register(server, username, password, inviteCode);
      else await login(server, username, password);
      closeAuth();
      updateUi('on');
      if (window.Toast) window.Toast.ok('登录成功，已开始自动同步');
    } catch (err) {
      setAuthError(friendlyError(err));
    } finally {
      busy = false;
      setBusy(false);
    }
  }

  async function syncNow() {
    if (!state.token) {
      openAuth();
      return;
    }
    if (busy) return;
    if (state.pending) {
      const ok = await push();
      if (ok && window.Toast) window.Toast.ok('本机修改已同步到电脑');
    } else {
      const ok = await pull();
      if (ok && window.Toast) window.Toast.ok('已是最新数据');
    }
  }

  async function logout() {
    if (state.pending && window.Modal) {
      const ok = await window.Modal.confirm({
        title: '退出登录',
        message: '这个账号还有修改没有同步到电脑。退出后修改会保存在本机这个账号的缓存里，下次登录同一个账号时可以继续同步。确定退出吗？',
        danger: true,
        okText: '退出登录'
      });
      if (!ok) return;
    }
    // 退出前先把当前账号数据写进这个账号的本机缓存
    try { if (window.State) window.State.saveSync(); } catch (err) { /* ignore */ }
    const previous = state.username;
    state.token = '';
    state.username = '';
    state.revision = 0;
    state.pending = false;
    persist();
    stopTimers();
    queuedRemote = null;
    let guest = null;
    try {
      if (window.api && window.api.setAccount) guest = await window.api.setAccount('');
      else if (window.api && window.api.init) guest = await window.api.init();
    } catch (err) { guest = null; }
    if (guest && window.State && window.State.applyRemote) {
      window.State.applyRemote({ settings: guest.settings || {}, books: guest.books || {}, trash: guest.trash || [] });
    }
    updateUi('off');
    showForm(true);
    setMode('login');
    if (window.Toast) window.Toast.ok(previous ? '已退出登录，回到本机未登录题目' : '已退出登录');
  }

  function bindUi() {
    if (uiBound) return;
    uiBound = true;
    const screen = document.getElementById('auth-screen');
    if (!screen) return;
    document.getElementById('sync-btn')?.addEventListener('click', openAuth);
    document.getElementById('auth-close')?.addEventListener('click', closeAuth);
    document.getElementById('auth-offline')?.addEventListener('click', closeAuth);
    document.getElementById('auth-form')?.addEventListener('submit', submitAuth);
    document.getElementById('auth-sync-now')?.addEventListener('click', syncNow);
    document.getElementById('auth-logout')?.addEventListener('click', logout);
    document.getElementById('auth-refresh')?.addEventListener('click', refreshStatus);
    document.querySelectorAll('[data-auth-tab]').forEach((tab) => {
      tab.addEventListener('click', () => setMode(tab.dataset.authTab));
    });
    document.querySelectorAll('[data-password-eye]').forEach((button) => {
      button.addEventListener('click', () => {
        const input = document.getElementById(button.dataset.passwordEye);
        if (!input) return;
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        button.classList.toggle('on', show);
        button.setAttribute('aria-label', show ? '隐藏密码' : '显示密码');
      });
    });
    document.getElementById('auth-server')?.addEventListener('change', refreshStatus);
    window.addEventListener('online', () => {
      updateUi('pending');
      if (state.token) {
        if (state.pending) push();
        else pull();
      }
    });
    window.addEventListener('offline', () => updateUi('error'));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || !state.token) return;
      if (state.pending) push();
      else pull();
    });
    window.addEventListener('state-saved', tryApplyQueued);
  }

  function showAfterSplash() {
    if (state.token || offlineOnce) return;
    const splash = document.getElementById('splash');
    if (!splash) {
      openAuth();
      return;
    }
    const button = document.getElementById('splash-btn');
    const open = () => setTimeout(() => {
      if (!state.token && !offlineOnce) openAuth();
    }, 700);
    if (button) button.addEventListener('click', open);
    setTimeout(() => {
      if (!state.token && !offlineOnce && !document.getElementById('splash')) openAuth();
    }, 8000);
  }

  const Sync = {
    async boot() {
      if (booted) return;
      booted = true;
      load();
      bindUi();
      if (!isMobile && window.api && window.api.serverInfo) {
        window.api.serverInfo().then((info) => {
          desktopPort = Number(info && info.port) || 8787;
          desktopAddresses = (info && info.addresses) || [];
          if (!state.server || /^http:\/\/(127\.0\.0\.1|localhost):/i.test(state.server)) {
            state.server = `http://127.0.0.1:${desktopPort}`;
          }
          const field = document.getElementById('auth-server');
          if (field && !field.value) field.value = state.server;
          updateUi(state.token ? (state.pending ? 'pending' : 'on') : 'off');
          refreshStatus();
        }).catch(() => {});
        window.api.onRemoteUpdate((payload) => {
          if (!payload || !payload.data) return;
          if (payload.username && state.username && payload.username.toLowerCase() !== state.username.toLowerCase()) return;
          if (payload.clientId && payload.clientId === state.clientId) return;
          state.revision = Number(payload.revision) || state.revision;
          state.lastSyncAt = Date.now();
          persist();
          updateUi('on');
          if (isEditing()) {
            queuedRemote = payload;
            if (window.Toast) window.Toast.warn('已收到另一台设备的同步，完成当前编辑后自动刷新');
          } else {
            applyRemote(payload);
            if (window.Toast) window.Toast.ok('已接收另一台设备的同步');
          }
        });
      }
      if (!state.token) {
        updateUi('off');
        showAfterSplash();
        return;
      }
      updateUi(state.pending ? 'pending' : 'busy');
      let cacheLoaded = false;
      if (!isMobile) {
        const cache = await readDesktopAccountCache(state.username);
        if (cache) {
          applyRemote({ data: cache, revision: state.revision });
          cacheLoaded = true;
        }
      } else {
        const cache = await switchAccountStorage(state.username);
        if (cacheHasData(cache)) {
          applyRemote({ data: cache, revision: state.revision });
          cacheLoaded = true;
        }
      }
      try {
        const remote = (await request('/api/data')).data;
        const remoteRevision = Number(remote.revision) || 0;
        if (state.pending && cacheLoaded) {
          await push();
        } else if (!isMobile && remote.legacy && remoteRevision === 0 && !cacheLoaded && hasLocalData()) {
          // 旧版本创建的账号还没有独立题库：把本机未登录题目迁入当前账号
          await push(0);
          if (window.Toast) window.Toast.ok('已把本机未登录题目带入当前账号');
        } else if (!isMobile || remoteRevision > state.revision || !hasLocalData()) {
          applyRemote(remote);
        } else {
          state.revision = Number(remote.revision) || state.revision;
          persist();
          updateUi('on');
        }
        startTimers();
      } catch (err) {
        updateUi('error');
        if (err.needLogin) {
          showAfterSplash();
        } else {
          console.warn('[sync]', err.message);
        }
        if (cacheLoaded) startTimers();
      }
    },
    openAuth,
    closeAuth,
    onLocalChange,
    activeAccount,
    now: syncNow,
    logout
  };

  function rewriteImages(root) {
    if (!root || !window.api || !window.api.fileUrl) return;
    const list = [];
    if (root.nodeType === 1 && root.tagName === 'IMG') list.push(root);
    if (root.querySelectorAll) root.querySelectorAll('img[src]').forEach((img) => list.push(img));
    list.forEach((img) => {
      if (img.closest(' [contenteditable="true"]')) return;
      const src = img.getAttribute('src') || '';
      if (!src || /^(data:|blob:|https?:)/i.test(src)) return;
      const mapped = window.api.fileUrl(src);
      if (mapped && mapped !== src) img.setAttribute('src', mapped);
    });
  }

  function installImageRewrite() {
    const run = () => {
      rewriteImages(document.body);
      const observer = new MutationObserver((mutations) => {
        mutations.forEach((mutation) => {
          mutation.addedNodes.forEach((node) => {
            if (node.nodeType === 1) rewriteImages(node);
          });
        });
      });
      observer.observe(document.body, { childList: true, subtree: true });
    };
    if (document.body) run();
    else document.addEventListener('DOMContentLoaded', run);
  }

  installImageRewrite();
  window.Sync = Sync;
})();
