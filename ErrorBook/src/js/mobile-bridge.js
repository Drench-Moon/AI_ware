// 手机端（Capacitor WebView）的 window.api 适配层。
// 电脑端由 preload.js 注入 window.api，这里会自动跳过。
(function () {
  'use strict';
  if (window.api) return;

  const DB_NAME = 'math-error-book';
  const STORE = 'kv';
  const DATA_KEY = 'notebook-data';
  const ACTIVE_KEY = 'meb.mobile.account';
  const VERSION = '1.0.0';
  let activeAccount = '';
  try { activeAccount = localStorage.getItem(ACTIVE_KEY) || ''; } catch (err) { activeAccount = ''; }

  function dataKey() {
    return activeAccount ? `account:${activeAccount.toLowerCase()}` : DATA_KEY;
  }

  function openDb() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('本地存储不可用'));
    });
  }

  async function idbGet(key) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const request = tx.objectStore(STORE).get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function idbSet(key, value) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(value, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  function readSyncState() {
    try {
      return JSON.parse(localStorage.getItem('meb.sync.v1') || '{}');
    } catch (err) {
      return {};
    }
  }

  function serverBase() {
    return String(readSyncState().server || '').replace(/\/+$/, '');
  }

  function authHeaders() {
    const token = readSyncState().token;
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('读取图片失败'));
      reader.readAsDataURL(file);
    });
  }

  function loadImage(dataUrl) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('图片预览失败'));
      image.src = dataUrl;
    });
  }

  async function compressImage(dataUrl, maxSize, quality) {
    if (!/^data:image\//i.test(dataUrl)) return dataUrl;
    try {
      const image = await loadImage(dataUrl);
      const limit = maxSize || 1400;
      const scale = Math.min(1, limit / Math.max(image.naturalWidth || 1, image.naturalHeight || 1));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round((image.naturalWidth || 1) * scale));
      canvas.height = Math.max(1, Math.round((image.naturalHeight || 1) * scale));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', quality || 0.82);
    } catch (err) {
      return dataUrl;
    }
  }

  async function rotateDataUrl(dataUrl, rotation) {
    const angle = ((Number(rotation) || 0) % 360 + 360) % 360;
    if (!angle) return dataUrl;
    const image = await loadImage(dataUrl);
    const canvas = document.createElement('canvas');
    const swapped = angle % 180 !== 0;
    canvas.width = swapped ? image.naturalHeight : image.naturalWidth;
    canvas.height = swapped ? image.naturalWidth : image.naturalHeight;
    const ctx = canvas.getContext('2d');
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((angle * Math.PI) / 180);
    ctx.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2);
    return canvas.toDataURL('image/jpeg', 0.9);
  }

  async function postOcr(dataUrl, mode) {
    const server = serverBase();
    if (!server) return { ok: false, error: '还没有登录电脑端，无法识别' };
    if (!readSyncState().token) return { ok: false, error: '登录已过期，请重新登录后再识别' };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 180000);
    try {
      const response = await fetch(`${server}/api/ocr`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ dataUrl, mode: mode || 'photo' }),
        signal: controller.signal
      });
      let data = {};
      try { data = await response.json(); } catch (err) { data = {}; }
      if (!response.ok) {
        return { ok: false, error: data.error || `识别服务返回 HTTP ${response.status}` };
      }
      return data;
    } catch (err) {
      return { ok: false, error: err.name === 'AbortError' ? '识别超时，请重试' : '连不上电脑端识别服务' };
    } finally {
      clearTimeout(timer);
    }
  }

  function pickImage() {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.style.position = 'fixed';
      input.style.left = '-9999px';
      document.body.appendChild(input);
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        try { input.remove(); } catch (err) { /* ignore */ }
        resolve(value);
      };
      input.addEventListener('change', async () => {
        const file = input.files && input.files[0];
        if (!file) { finish(null); return; }
        try {
          const raw = await readFileAsDataUrl(file);
          const compressed = await compressImage(raw, 1500, 0.84);
          finish(compressed);
        } catch (err) {
          finish(null);
        }
      });
      input.addEventListener('cancel', () => finish(null));
      input.click();
    });
  }

  function downloadBlob(content, name, type) {
    try {
      const blob = new Blob([content], { type: type || 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = name || 'download';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      return { ok: true, path: `已保存到手机下载目录：${name}` };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  const emptyData = { settings: {}, books: {}, trash: [] };

  const api = {
    platform: 'mobile',
    async init() {
      let data = null;
      try { data = await idbGet(dataKey()); } catch (err) { data = null; }
      if (!data && !activeAccount) {
        try {
          const legacy = JSON.parse(localStorage.getItem('meb.mobile.data') || 'null');
          if (legacy) data = legacy;
        } catch (err) { data = null; }
      }
      const payload = data && typeof data === 'object' ? data : emptyData;
      return {
        settings: payload.settings || {},
        books: payload.books || {},
        trash: Array.isArray(payload.trash) ? payload.trash : [],
        version: VERSION,
        paths: {}
      };
    },
    async save(data) {
      try {
        await idbSet(dataKey(), data);
        return { ok: true };
      } catch (err) {
        try {
          localStorage.setItem('meb.mobile.data', JSON.stringify(data));
          return { ok: true, fallback: true };
        } catch (err2) {
          return { ok: false, error: err2.message || '本机保存失败' };
        }
      }
    },
    saveSync(data) {
      idbSet(dataKey(), data).catch(() => {
        if (!activeAccount) {
          try { localStorage.setItem('meb.mobile.data', JSON.stringify(data)); } catch (err) { /* ignore */ }
        }
      });
      return true;
    },
    async setAccount(username) {
      activeAccount = String(username || '').trim();
      try { localStorage.setItem(ACTIVE_KEY, activeAccount); } catch (err) { /* ignore */ }
      let data = null;
      try { data = await idbGet(dataKey()); } catch (err) { data = null; }
      return data || { settings: {}, books: {}, trash: [] };
    },
    minimize() {},
    maximize() {},
    close() {},
    setAcrylic() { return { ok: false }; },
    onMaximized() {},
    async serverInfo() {
      return { running: false, port: 8787, addresses: [], initialized: false, inviteCode: '' };
    },
    onRemoteUpdate() { return () => {}; },
    async pickImage() {
      return pickImage();
    },
    async savePastedImage(payload) {
      const dataUrl = String((payload && payload.dataUrl) || '');
      if (!/^data:image\//i.test(dataUrl)) return { ok: false, error: '没有可用的图片' };
      const compressed = await compressImage(dataUrl, 1500, 0.84);
      return { ok: true, filePath: compressed };
    },
    async ocrImage(payload) {
      const dataUrl = String((payload && payload.filePath) || '');
      if (!/^data:image\//i.test(dataUrl)) return { ok: false, error: '图片文件不存在' };
      let prepared = dataUrl;
      try {
        prepared = await rotateDataUrl(dataUrl, payload && payload.rotation);
      } catch (err) { /* 旋转失败就按原图识别 */ }
      const result = await postOcr(prepared, 'photo');
      if (!result.ok) return result;
      return {
        ...result,
        url: prepared,
        aiOk: result.engine !== 'windows',
        ocrOk: true
      };
    },
    async aiStatus() {
      return { ok: false, error: '手机端使用电脑上的识别服务' };
    },
    async recognizeHandwriting(payload) {
      const dataUrl = String((payload && payload.dataUrl) || '');
      if (!/^data:image\//i.test(dataUrl)) return { ok: false, error: '没有可识别的手写内容' };
      return postOcr(dataUrl, 'handwriting');
    },
    async exportJson(payload) {
      return downloadBlob((payload && payload.content) || '{}', (payload && payload.defaultName) || '错题本备份.json', 'application/json');
    },
    async exportMarkdown(payload) {
      return downloadBlob((payload && payload.content) || '', (payload && payload.defaultName) || '错题本.md', 'text/markdown');
    },
    async exportPdf() {
      return { ok: false, error: '手机端暂不支持直接导出 PDF，可先导出 JSON 备份' };
    },
    async exportPrint() {
      return { ok: false, error: '手机端暂不支持打印预览' };
    },
    async backupNow() {
      return { ok: true, name: '已保存在手机本机' };
    },
    async listBackups() {
      return [];
    },
    async restoreBackup() {
      return { ok: false, error: '手机端请在电脑上恢复备份' };
    },
    openDataFolder() {
      return { ok: false, error: '手机端没有数据文件夹' };
    },
    openBackupFolder() {
      return { ok: false, error: '手机端没有备份文件夹' };
    },
    async version() {
      return VERSION;
    },
    async makeHtmlDoc(payload) {
      return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${(payload && payload.title) || '错题本'}</title></head><body>${(payload && payload.body) || ''}</body></html>`;
    },
    fileUrl(value) {
      if (!value) return '';
      const text = String(value);
      if (/^(data:|blob:|https?:)/i.test(text)) return text;
      const server = serverBase();
      if (!server) return text;
      let name = text;
      const fileMatch = /\/images\/([^/\\]+)$/.exec(text);
      if (fileMatch) name = fileMatch[1];
      else if (/^file:/i.test(text)) return text;
      name = name.replace(/^\.?\//, '').replace(/^images\//, '');
      return `${server}/media/${encodeURIComponent(name)}`;
    }
  };

  window.api = api;
  window.__MOBILE__ = true;
})();
