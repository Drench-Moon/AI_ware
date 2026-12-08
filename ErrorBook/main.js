const { app, BrowserWindow, ipcMain, dialog, shell, Menu, screen } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { execFile, spawn } = require('child_process');
const { pathToFileURL } = require('url');
const { createSyncServer } = require('./sync-server');

const ROOT = __dirname;
const DATA_DIR = process.env.MEB_DATA_DIR || 'D:\\MathErrorBook\\data';
const IMAGES_DIR = path.join(DATA_DIR, 'images');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const EXPORT_DIR = path.join(DATA_DIR, 'exports');
const TMP_DIR = path.join(DATA_DIR, 'tmp');
const ACCOUNT_CACHE_DIR = path.join(DATA_DIR, 'account-cache');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
const NOTEBOOKS_FILE = path.join(DATA_DIR, 'notebooks.json');
const AUTH_FILE = path.join(DATA_DIR, 'auth.json');
const ADMIN_FILE = path.join(DATA_DIR, 'admin.json');
const ACCOUNTS_DIR = path.join(DATA_DIR, 'accounts');
const DELETED_ACCOUNTS_DIR = path.join(ACCOUNTS_DIR, 'deleted');
const OCR_SCRIPT = path.join(ROOT, 'tools', 'ocr.ps1');
const ROTATE_SCRIPT = path.join(ROOT, 'tools', 'rotate-image.ps1');
const OLLAMA_DIR = path.join(path.dirname(DATA_DIR), 'ollama');
const OLLAMA_MODELS_DIR = path.join(path.dirname(DATA_DIR), 'ollama-models');
const OLLAMA_HOST = '127.0.0.1:11434';
const OLLAMA_BASE = `http://${OLLAMA_HOST}`;
const OLLAMA_MODEL = 'qwen2.5vl:7b';

let mainWindow = null;
let syncServer = null;
let ollamaChild = null;
let ollamaStartPromise = null;
const DEBUG_LOG = path.join(DATA_DIR, 'capture.log');

function debugLog(...args) {
  if (!process.env.MEB_CAPTURE) return;
  try { fs.appendFileSync(DEBUG_LOG, `${new Date().toISOString()} ${args.join(' ')}\n`, 'utf8'); } catch (err) { /* ignore */ }
}

process.on('uncaughtException', (err) => {
  debugLog('MAIN UNCAUGHT:', err && err.stack || String(err));
});

const DEFAULT_SETTINGS = {
  theme: 'mint',
  subTheme: {
    mint: 'mint-geo',
    dark: 'dark-grave',
    medieval: 'medieval-steam',
    cyber: 'cyber-neon'
  },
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
    model: OLLAMA_MODEL
  }
};

function defaultBooks() {
  return {
    gs: { id: 'gs', name: '高数错题集', short: '高数', questions: [], meas: [] },
    xd: { id: 'xd', name: '线代错题集', short: '线代', questions: [], meas: [] }
  };
}

function ensureDirs() {
  [DATA_DIR, IMAGES_DIR, BACKUP_DIR, EXPORT_DIR, TMP_DIR, ACCOUNT_CACHE_DIR, ACCOUNTS_DIR].forEach((dir) => {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  });
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    return fallback;
  }
}

function writeAtomic(file, content) {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, content, 'utf8');
  fs.renameSync(tmp, file);
}

function stamp(date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}`;
}

function mergeSettings(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  return {
    ...DEFAULT_SETTINGS,
    ...source,
    subTheme: { ...DEFAULT_SETTINGS.subTheme, ...(source.subTheme || {}) },
    localAI: { ...DEFAULT_SETTINGS.localAI, ...(source.localAI || {}) }
  };
}

function normalizeBooks(raw) {
  const defaults = defaultBooks();
  const source = raw && typeof raw === 'object' ? raw : {};
  const books = source.books && typeof source.books === 'object' ? source.books : source;
  const out = {};
  ['gs', 'xd'].forEach((id) => {
    const base = defaults[id];
    const item = books[id] || {};
    out[id] = {
      ...base,
      ...item,
      id,
      questions: Array.isArray(item.questions) ? item.questions : [],
      meas: Array.isArray(item.meas) ? item.meas : []
    };
  });
  return out;
}

function loadAll() {
  ensureDirs();
  const settings = mergeSettings(readJson(SETTINGS_FILE, {}));
  const notebooksRaw = readJson(NOTEBOOKS_FILE, {});
  const books = normalizeBooks(notebooksRaw);
  const trash = Array.isArray(notebooksRaw.trash) ? notebooksRaw.trash : [];
  return { settings, books, trash };
}

function saveAll(data) {
  ensureDirs();
  const settings = mergeSettings(data && data.settings);
  const books = normalizeBooks(data && data.books ? { books: data.books } : {});
  const trash = Array.isArray(data && data.trash) ? data.trash : [];
  writeAtomic(SETTINGS_FILE, JSON.stringify(settings, null, 2));
  writeAtomic(NOTEBOOKS_FILE, JSON.stringify({ version: 1, books, trash }, null, 2));
  return { settings, books, trash };
}

function accountCacheFile(username) {
  const key = crypto.createHash('sha1').update(String(username).toLowerCase()).digest('hex');
  return path.join(ACCOUNT_CACHE_DIR, `${key}.json`);
}

function loadAccountCache(username) {
  if (!username) return null;
  const raw = readJson(accountCacheFile(username), null);
  if (!raw || !raw.books) return null;
  return {
    settings: mergeSettings(raw.settings),
    books: normalizeBooks({ books: raw.books }),
    trash: Array.isArray(raw.trash) ? raw.trash : []
  };
}

function saveAccountCache(username, data) {
  if (!username) return null;
  ensureDirs();
  const settings = mergeSettings(data && data.settings);
  const books = normalizeBooks(data && data.books ? { books: data.books } : {});
  const trash = Array.isArray(data && data.trash) ? data.trash : [];
  writeAtomic(accountCacheFile(username), JSON.stringify({ settings, books, trash }, null, 2));
  return { settings, books, trash };
}

let adminUnlocked = false;

function passwordStrengthIssue(value) {
  const password = String(value || '');
  if (password.length < 8) return '密码至少 8 位';
  if (!/[a-z]/.test(password)) return '密码需要至少一个小写英文字母';
  if (!/[A-Z]/.test(password)) return '密码需要至少一个大写英文字母';
  if (!/[0-9]/.test(password)) return '密码需要至少一个数字';
  return '';
}

function adminHash(password, salt) {
  return crypto.scryptSync(String(password), salt, 64).toString('hex');
}

function safeCompare(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function authSnapshot() {
  const auth = readJson(AUTH_FILE, null);
  if (!auth || !Array.isArray(auth.users)) return { version: 1, users: [] };
  return auth;
}

function saveAuthSnapshot(auth) {
  ensureDirs();
  writeAtomic(AUTH_FILE, JSON.stringify(auth, null, 2));
}

function accountHash(username) {
  return crypto.createHash('sha1').update(String(username).toLowerCase()).digest('hex');
}

function serverAccountFile(username) {
  return path.join(ACCOUNTS_DIR, `${accountHash(username)}.json`);
}

function accountStats(username) {
  const raw = readJson(serverAccountFile(username), null);
  if (!raw || !raw.data) return { questions: 0, revision: 0, updatedAt: null };
  const books = raw.data.books || {};
  const questions = ['gs', 'xd'].reduce((sum, id) => sum + ((((books[id] || {}).questions) || []).length), 0);
  return { questions, revision: Number(raw.revision) || 0, updatedAt: raw.updatedAt || null };
}

function adminAccountList() {
  return authSnapshot().users.map((user) => {
    const stats = accountStats(user.username);
    return {
      username: user.username,
      createdAt: user.createdAt || null,
      tokenVersion: Number(user.tokenVersion) || 0,
      questions: stats.questions,
      revision: stats.revision,
      updatedAt: stats.updatedAt
    };
  }).sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
}

function findAuthUser(auth, username) {
  const target = String(username || '').toLowerCase();
  return auth.users.find((user) => user.username.toLowerCase() === target) || null;
}

function listBackupFiles() {
  ensureDirs();
  return fs.readdirSync(BACKUP_DIR)
    .filter((name) => /^backup-.*\.json$/.test(name))
    .sort()
    .reverse();
}

function pruneBackups(keep = 20) {
  const files = listBackupFiles();
  files.slice(keep).forEach((name) => {
    try { fs.unlinkSync(path.join(BACKUP_DIR, name)); } catch (err) { /* ignore */ }
  });
}

function backupNow(reason = 'auto') {
  ensureDirs();
  if (!fs.existsSync(NOTEBOOKS_FILE)) return null;
  const createdAt = new Date();
  const name = `backup-${stamp(createdAt)}${reason === 'manual' ? '-manual' : ''}.json`;
  const payload = {
    createdAt: createdAt.toISOString(),
    reason,
    settings: readJson(SETTINGS_FILE, {}),
    books: normalizeBooks(readJson(NOTEBOOKS_FILE, {}))
  };
  fs.writeFileSync(path.join(BACKUP_DIR, name), JSON.stringify(payload, null, 2), 'utf8');
  pruneBackups(20);
  return name;
}

function cleanOcrText(text) {
  let out = String(text || '').replace(/\r/g, '');
  for (let i = 0; i < 4; i += 1) {
    out = out.replace(/([\u4e00-\u9fff])\s+(?=[\u4e00-\u9fff])/g, '$1');
    out = out.replace(/([\u4e00-\u9fff])\s+(?=[，。；：、！？）】」』])/g, '$1');
    out = out.replace(/([（【「『])\s+(?=[\u4e00-\u9fff])/g, '$1');
  }
  return out.trim();
}

function runOcr(imagePath) {
  return new Promise((resolve) => {
    if (!fs.existsSync(OCR_SCRIPT)) {
      resolve({ ok: false, text: '', error: '缺少 OCR 脚本' });
      return;
    }
    const normalizedPath = path.normalize(imagePath);
    execFile(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', OCR_SCRIPT, '-Path', normalizedPath],
      { encoding: 'buffer', maxBuffer: 24 * 1024 * 1024, windowsHide: true },
      (err, stdout) => {
        if (err) {
          resolve({ ok: false, text: '', error: err.message });
          return;
        }
        try {
          const raw = Buffer.from(stdout).toString('utf8').replace(/^\uFEFF/, '').trim();
          const start = raw.indexOf('{');
          const end = raw.lastIndexOf('}');
          if (start < 0 || end < 0) throw new Error('OCR 未返回 JSON');
          const json = JSON.parse(raw.slice(start, end + 1));
          resolve({
            ok: !!json.ok,
            text: cleanOcrText(json.text),
            lang: json.lang || '',
            error: json.error || ''
          });
        } catch (err2) {
          resolve({ ok: false, text: '', error: `OCR 结果解析失败：${err2.message}` });
        }
      }
    );
  });
}

function resolveOllamaExe() {
  const direct = path.join(OLLAMA_DIR, 'ollama.exe');
  if (fs.existsSync(direct)) return direct;
  try {
    const entries = fs.readdirSync(OLLAMA_DIR, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const candidate = path.join(OLLAMA_DIR, entry.name, 'ollama.exe');
      if (fs.existsSync(candidate)) return candidate;
    }
  } catch (err) { /* ignore */ }
  return direct;
}

async function httpJson(url, options = {}, timeout = 3000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    const raw = await response.text();
    let data = {};
    try { data = raw ? JSON.parse(raw) : {}; } catch (err) { data = { raw }; }
    if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
    return data;
  } finally {
    clearTimeout(timer);
  }
}

async function ollamaTags(timeout = 1800) {
  try {
    return await httpJson(`${OLLAMA_BASE}/api/tags`, {}, timeout);
  } catch (err) {
    return null;
  }
}

function ensureOllamaModelsDir() {
  if (!fs.existsSync(OLLAMA_MODELS_DIR)) fs.mkdirSync(OLLAMA_MODELS_DIR, { recursive: true });
}

async function ensureOllamaServer() {
  if (await ollamaTags()) return { ok: true, running: true };
  const exe = resolveOllamaExe();
  if (!fs.existsSync(exe)) return { ok: false, error: '未安装本地识别组件（D:\\MathErrorBook\\ollama）' };
  if (ollamaStartPromise) return ollamaStartPromise;
  ollamaStartPromise = (async () => {
    ensureOllamaModelsDir();
    let logFd = null;
    try { logFd = fs.openSync(path.join(OLLAMA_DIR, 'ollama.log'), 'a'); } catch (err) { logFd = null; }
    try {
      ollamaChild = spawn(exe, ['serve'], {
        cwd: path.dirname(exe),
        env: {
          ...process.env,
          OLLAMA_HOST,
          OLLAMA_MODELS: OLLAMA_MODELS_DIR,
          OLLAMA_KEEP_ALIVE: '10m',
          OLLAMA_NUM_PARALLEL: '1'
        },
        windowsHide: true,
        stdio: ['ignore', logFd == null ? 'ignore' : logFd, logFd == null ? 'ignore' : logFd]
      });
      ollamaChild.on('exit', () => { ollamaChild = null; });
      ollamaChild.on('error', () => { ollamaChild = null; });
    } catch (err) {
      return { ok: false, error: `本地识别服务启动失败：${err.message}` };
    }
    for (let i = 0; i < 40; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      if (await ollamaTags(1000)) return { ok: true, running: true };
    }
    return { ok: false, error: '本地识别服务启动超时' };
  })();
  try {
    return await ollamaStartPromise;
  } finally {
    ollamaStartPromise = null;
  }
}

function stopOllamaServer() {
  if (!ollamaChild || !ollamaChild.pid) return;
  const pid = ollamaChild.pid;
  ollamaChild = null;
  try { execFile('taskkill', ['/PID', String(pid), '/T', '/F']); } catch (err) { /* ignore */ }
}

async function getOllamaStatus() {
  const start = await ensureOllamaServer();
  const tags = start.ok ? await ollamaTags(2500) : null;
  const models = tags && Array.isArray(tags.models) ? tags.models.map((item) => item.name) : [];
  return {
    ok: !!start.ok,
    server: !!tags,
    models,
    model: OLLAMA_MODEL,
    exe: resolveOllamaExe(),
    modelsDir: OLLAMA_MODELS_DIR,
    error: start.ok ? '' : (start.error || '本地识别服务未启动')
  };
}

function rotateImage(imagePath, rotation) {
  return new Promise((resolve, reject) => {
    const angle = ((Number(rotation) || 0) % 360 + 360) % 360;
    if (!angle) { resolve(imagePath); return; }
    if (!fs.existsSync(ROTATE_SCRIPT)) { reject(new Error('缺少图片旋转脚本')); return; }
    ensureDirs();
    const out = path.join(TMP_DIR, `rot-${Date.now()}-${crypto.randomBytes(3).toString('hex')}.png`);
    execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ROTATE_SCRIPT, '-Path', imagePath, '-Angle', String(angle), '-Out', out], { windowsHide: true }, (err) => {
      if (err) reject(new Error(`图片旋转失败：${err.message}`));
      else resolve(out);
    });
  });
}

async function runOllamaOcr(imagePath, modelName, promptOverride) {
  const start = await ensureOllamaServer();
  if (!start.ok) return { ok: false, error: start.error };
  let imageData;
  try {
    imageData = fs.readFileSync(imagePath).toString('base64');
  } catch (err) {
    return { ok: false, error: `读取图片失败：${err.message}` };
  }
  const prompt = promptOverride || [
    '请把图片中的内容完整转写为可编辑文字。',
    '若内容是数学解答，请完整保留中文、数字、英文和所有数学符号；分式必须完整保留分子和分母，例如 f(0)/(1-k) 不能漏写成 f(0)+1；上角标写成 x^{2} 或 x^2，下角标写成 x_{1} 或 x_1，下角标必须带下划线，不能写成 x1；按原顺序分行。',
    '不要用 $$、$、\\( \\)、\\[ \\] 包裹公式；∀、∃、∈、≤、≥、α 等符号直接写 Unicode 字符；分数写成 a/b 或 \\frac{分子}{分母}，但不要加 $$；极限写成 lim_{n→∞}，n→∞ 要放在下标里。函数名 sin、cos、tan、ln、log 必须原样写出，不能遗漏；积分号 ∫ 必须保留（写成 ∫ 或 \\int），定积分上下限写成 \\int_{a}^{b}；∑、∏ 也要保留；分段函数的大括号必须保留，用 { 和 } 表示，不要省略。',
    '图片可能被旋转过，请按内容正确方向阅读。',
    '不要总结、不要解释、不要使用 Markdown 或 LaTeX 代码块，只输出转写内容。'
  ].join('');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 600000);
  try {
    const response = await fetch(`${OLLAMA_BASE}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: modelName || OLLAMA_MODEL,
        prompt,
        images: [imageData],
        stream: false,
        options: { temperature: 0, num_ctx: 8192, num_predict: 2048 }
      }),
      signal: controller.signal
    });
    const raw = await response.text();
    let data = {};
    try { data = raw ? JSON.parse(raw) : {}; } catch (err) { data = { response: raw }; }
    if (!response.ok) return { ok: false, error: data.error || `本地 AI 返回 HTTP ${response.status}` };
    let text = String(data.response || '').trim();
    text = text.replace(/^```[a-zA-Z0-9_-]*\s*/, '').replace(/\s*```$/, '').trim();
    if (!text) return { ok: false, error: '本地 AI 没有返回文字' };
    return { ok: true, text, model: modelName || OLLAMA_MODEL };
  } catch (err) {
    return { ok: false, error: err.name === 'AbortError' ? '本地 AI 识别超时（10 分钟）' : `本地 AI 识别失败：${err.message}` };
  } finally {
    clearTimeout(timer);
  }
}

const PHONE_OCR_PROMPT = [
  '请识别这张图片里的数学题目或手写解答，完整转写为可编辑文字。',
  '保留中文、数字、英文和所有数学符号；分式必须保留分子和分母，写成 a/b 或 \\frac{分子}{分母}；',
  '上角标写成 x^{2} 或 x^2，下角标写成 x_{1} 或 x_1，下角标必须带下划线；',
  '积分号写成 ∫，定积分上下限写成 \\int_{a}^{b}；∑、∏ 要保留；极限写成 lim_{n→∞}；',
  'sin、cos、tan、ln、log 等函数名原样写出；分段函数的大括号保留；',
  '∀、∃、∈、≤、≥、α 等符号直接写 Unicode 字符；按原有布局分行。',
  '不要使用 $$、$、\\( \\)、\\[ \\]、\\text{}；不要解释、不要总结，只输出识别结果。'
].join('');

function readZhipuKey() {
  if (process.env.ZHIPU_API_KEY && process.env.ZHIPU_API_KEY.trim()) return process.env.ZHIPU_API_KEY.trim();
  const candidates = [
    path.join(path.dirname(DATA_DIR), 'server', '.env'),
    path.join(ROOT, 'server', '.env'),
    path.join(DATA_DIR, 'zhipu-key.txt')
  ];
  for (const file of candidates) {
    try {
      const raw = fs.readFileSync(file, 'utf8');
      if (/\.env$/i.test(file)) {
        const line = raw.split(/\r?\n/).find((item) => /^\s*ZHIPU_API_KEY\s*=/.test(item));
        if (line) {
          const value = line.replace(/^\s*ZHIPU_API_KEY\s*=\s*/, '').trim().replace(/^["']|["']$/g, '');
          if (value) return value;
        }
      } else {
        const value = raw.trim();
        if (value) return value;
      }
    } catch (err) { /* 继续找下一个位置 */ }
  }
  return '';
}

async function callZhipuOcr(buffer, mime, prompt) {
  const key = readZhipuKey();
  if (!key) return { ok: false, error: '电脑端还没有配置智谱 API Key' };
  const base64 = buffer.toString('base64');
  const request = async (imageValue) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 90000);
    try {
      const response = await fetch('https://open.bigmodel.cn/api/paas/v4/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${key}`
        },
        body: JSON.stringify({
          model: 'glm-4v-flash',
          temperature: 0.01,
          messages: [{
            role: 'user',
            content: [
              { type: 'image_url', image_url: { url: imageValue } },
              { type: 'text', text: prompt }
            ]
          }]
        }),
        signal: controller.signal
      });
      const raw = await response.text();
      let data = {};
      try { data = raw ? JSON.parse(raw) : {}; } catch (err) { data = { raw }; }
      if (!response.ok) {
        const message = (data.error && (data.error.message || data.error.code)) || data.message || `HTTP ${response.status}`;
        return { ok: false, error: `智谱识别失败：${message}` };
      }
      const content = data.choices && data.choices[0] && data.choices[0].message
        ? data.choices[0].message.content
        : '';
      const text = (Array.isArray(content) ? content.map((part) => part.text || '').join('') : String(content || '')).trim();
      if (!text) return { ok: false, error: '智谱没有返回识别文字' };
      return { ok: true, text, engine: 'zhipu', model: 'glm-4v-flash' };
    } catch (err) {
      return { ok: false, error: err.name === 'AbortError' ? '智谱识别超时' : `智谱识别失败：${err.message}` };
    } finally {
      clearTimeout(timer);
    }
  };
  const first = await request(`data:${mime};base64,${base64}`);
  if (first.ok) return first;
  if (/image|图片|url|格式/i.test(first.error || '')) {
    const second = await request(base64);
    if (second.ok) return second;
  }
  return first;
}

async function recognizeForPhone({ buffer, mime }) {
  ensureDirs();
  const ext = /png/i.test(mime) ? 'png' : /webp/i.test(mime) ? 'webp' : /bmp/i.test(mime) ? 'bmp' : 'jpg';
  const file = path.join(TMP_DIR, `phone-ocr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}.${ext}`);
  fs.writeFileSync(file, buffer);
  try {
    let localAIError = '';
    const zhipu = await callZhipuOcr(buffer, mime, PHONE_OCR_PROMPT);
    if (zhipu.ok) return zhipu;
    localAIError = zhipu.error || '';
    try {
      const settings = mergeSettings(readJson(SETTINGS_FILE, {}));
      if (!settings.localAI || settings.localAI.enabled !== false) {
        const local = await runOllamaOcr(file, (settings.localAI && settings.localAI.model) || OLLAMA_MODEL, PHONE_OCR_PROMPT);
        if (local.ok && local.text) {
          return { ok: true, text: local.text, engine: 'local-ai', model: local.model };
        }
        if (local.error) localAIError = local.error;
      }
    } catch (err) { /* 本地识别失败后继续尝试 Windows OCR */ }
    const ocr = await runOcr(file);
    return {
      ok: true,
      text: ocr.text || '',
      engine: 'windows',
      ocrOk: !!ocr.ok,
      ocrError: ocr.error || '',
      aiError: localAIError
    };
  } finally {
    try { fs.unlinkSync(file); } catch (err) { /* ignore */ }
  }
}

function createWindow() {
  const { settings } = loadAll();
  const area = screen.getPrimaryDisplay().workAreaSize;
  const width = Math.min(1500, Math.max(1000, area.width - 80));
  const height = Math.min(940, Math.max(640, area.height - 80));
  const options = {
    width,
    height,
    minWidth: 1000,
    minHeight: 640,
    center: true,
    frame: false,
    show: false,
    backgroundColor: settings.theme === 'mint' || settings.theme === 'medieval' ? '#F3FBF7' : '#090A0F',
    icon: path.join(ROOT, 'assets', 'icon.ico'),
    webPreferences: {
      preload: path.join(ROOT, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false
    }
  };
  mainWindow = new BrowserWindow(options);
  if (process.env.MEB_CAPTURE) {
    mainWindow.webContents.on('console-message', (event, level, message, line, sourceId) => {
      debugLog(`CONSOLE[${level}] ${message} @ ${sourceId}:${line}`);
    });
    mainWindow.webContents.on('preload-error', (event, preloadPath, error) => {
      debugLog('PRELOAD ERROR:', error && error.stack || String(error));
    });
    mainWindow.webContents.on('render-process-gone', (event, details) => {
      debugLog('RENDER GONE:', JSON.stringify(details));
    });
  }
  mainWindow.loadFile(path.join(ROOT, 'src', 'index.html'));
  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.on('maximize', () => mainWindow.webContents.send('win:maximized', true));
  mainWindow.on('unmaximize', () => mainWindow.webContents.send('win:maximized', false));
  mainWindow.on('closed', () => { mainWindow = null; });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file://')) event.preventDefault();
  });
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.key === 'F12' && input.type === 'keyDown') {
      mainWindow.webContents.toggleDevTools();
      event.preventDefault();
    }
  });

  const state = loadAll();
  if (state.settings.acrylic) {
    try { mainWindow.setBackgroundMaterial('acrylic'); } catch (err) { /* ignore */ }
  }

  if (process.env.MEB_CAPTURE) {
    scheduleCapture(mainWindow);
  }
}

function winFrom(event) {
  return BrowserWindow.fromWebContents(event.sender) || mainWindow;
}

async function saveDialog(event, options) {
  return dialog.showSaveDialog(winFrom(event), options);
}

function htmlDocument(body, title, extraCss = '') {
  return `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>${title}</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; padding: 32px 40px; font-family: "Microsoft YaHei UI", "Segoe UI", sans-serif; color: #1b1b1b; background: #fff; line-height: 1.75; }
  h1 { font-size: 26px; margin: 0 0 6px; }
  h2 { font-size: 19px; margin: 30px 0 12px; padding-bottom: 6px; border-bottom: 2px solid #2fc1a3; }
  h3 { font-size: 16px; margin: 22px 0 8px; }
  .muted { color: #777; font-size: 12px; }
  .q { border: 1px solid #e3e8e6; border-radius: 12px; padding: 18px 20px; margin: 16px 0; page-break-inside: avoid; }
  .q-head { display: flex; justify-content: space-between; font-size: 13px; color: #666; margin-bottom: 10px; }
  .star { color: #e5484d; }
  .answer { margin-top: 14px; padding-top: 12px; border-top: 1px dashed #ccc; }
  .answer-title { font-weight: 700; color: #2b7a68; margin-bottom: 6px; }
  .mea-item { border-left: 4px solid #d94b4b; padding: 8px 14px; margin: 12px 0; background: #fff7f7; page-break-inside: avoid; }
  .mea-list { margin: 0; padding-left: 22px; }
  .chip { display: inline-block; border: 1px solid #ddd; border-radius: 999px; padding: 1px 8px; margin: 2px 4px 2px 0; font-size: 12px; color: #333; }
  .q-mea { color: #d94b4b; }
  .q-note { color: #2f6fbf; }
  .answer-line { margin: 2px 0; }
  .line-note { color: #2f6fbf; background: #f2f7ff; border-left: 3px solid #7aaef0; padding: 4px 10px; margin: 4px 0 8px; font-size: 13px; border-radius: 4px; }
  .frac { display: inline-flex; flex-direction: column; vertical-align: middle; text-align: center; line-height: 1.1; margin: 0 2px; }
  .frac .num { border-bottom: 1px solid currentColor; padding: 0 3px; }
  .sqrt { border-top: 1px solid currentColor; padding: 0 2px; }
  .sqrt::before { content: "√"; }
  .matrix { display: inline-flex; vertical-align: middle; align-items: center; }
  .m-grid { display: inline-grid; gap: 2px 10px; padding: 2px 6px; }
  .m-cell { text-align: center; min-width: 18px; }
  .comb { display: inline-flex; flex-direction: column; vertical-align: middle; font-size: .72em; line-height: 1; text-align: center; }
  sup, sub { font-size: .72em; }
  .print-toolbar { position: sticky; top: 0; display: flex; gap: 10px; justify-content: flex-end; background: #fff; padding: 8px 0 16px; border-bottom: 1px solid #eee; margin-bottom: 18px; }
  .print-toolbar button { font: inherit; padding: 7px 18px; border-radius: 8px; border: 1px solid #ccc; background: #f7f7f7; cursor: pointer; }
  .print-toolbar button.primary { background: #2fc1a3; border-color: #2fc1a3; color: #fff; }
  @media print { .print-toolbar { display: none !important; } body { padding: 0; } }
  ${extraCss}
</style></head><body>${body}</body></html>`;
}

function openPrintWindow(event, html) {
  ensureDirs();
  const file = path.join(TMP_DIR, `print-${Date.now()}.html`);
  fs.writeFileSync(file, html, 'utf8');
  const printWin = new BrowserWindow({
    width: 1040,
    height: 820,
    title: '打印预览',
    parent: winFrom(event),
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false }
  });
  printWin.loadFile(file);
  printWin.on('closed', () => {
    try { fs.unlinkSync(file); } catch (err) { /* ignore */ }
  });
  return { ok: true };
}

async function makePdf(event, html, defaultName) {
  const result = await saveDialog(event, {
    title: '导出 PDF 错题本',
    defaultPath: path.join(EXPORT_DIR, defaultName || '错题本.pdf'),
    filters: [{ name: 'PDF', extensions: ['pdf'] }]
  });
  if (result.canceled || !result.filePath) return { ok: false, canceled: true };
  ensureDirs();
  const file = path.join(TMP_DIR, `pdf-${Date.now()}.html`);
  fs.writeFileSync(file, html, 'utf8');
  const win = new BrowserWindow({ show: false, webPreferences: { contextIsolation: true, nodeIntegration: false } });
  try {
    await win.loadFile(file);
    await new Promise((resolve) => setTimeout(resolve, 450));
    const pdf = await win.webContents.printToPDF({
      printBackground: true,
      pageSize: 'A4',
      margins: { marginType: 'custom', top: 0.4, bottom: 0.4, left: 0.4, right: 0.4 }
    });
    fs.writeFileSync(result.filePath, pdf);
    return { ok: true, path: result.filePath };
  } catch (err) {
    return { ok: false, error: err.message };
  } finally {
    try { win.destroy(); } catch (err) { /* ignore */ }
    try { fs.unlinkSync(file); } catch (err) { /* ignore */ }
  }
}

function scheduleCapture(win) {
  const shotsDir = path.join(ROOT, 'shots');
  if (!fs.existsSync(shotsDir)) fs.mkdirSync(shotsDir, { recursive: true });
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const shot = async (name) => {
    const image = await win.webContents.capturePage();
    fs.writeFileSync(path.join(shotsDir, `${name}.png`), image.toPNG());
  };
  win.webContents.once('did-finish-load', async () => {
    try {
      await wait(900);
      for (let i = 0; i < 50; i += 1) {
        const ready = await win.webContents.executeJavaScript(`!!(document.getElementById('splash-btn') && !document.getElementById('splash-btn').disabled)`);
        if (ready) break;
        await wait(200);
      }
      const diag = await win.webContents.executeJavaScript(`({ state: typeof window.State, app: typeof window.App, api: typeof window.api, btn: document.getElementById('splash-btn') && document.getElementById('splash-btn').disabled, status: document.getElementById('splash-status') && document.getElementById('splash-status').textContent })`);
      debugLog('CAPTURE DIAG:', JSON.stringify(diag));
      await shot('01-splash');
      await win.webContents.executeJavaScript(`document.getElementById('splash-btn') && document.getElementById('splash-btn').click(); true;`);
      await wait(1200);
      await shot('02-list-empty');
      await win.webContents.executeJavaScript(`window.__seedDemo && window.__seedDemo(); true;`);
      await wait(1200);
      const starLabelCheck = await win.webContents.executeJavaScript(`(function(){
        const card = document.querySelector('.q-card');
        const button = card && card.querySelector('[data-star-target="question"]');
        const pill = card && card.querySelector('[data-question-type]');
        if (!button || !pill) return 'missing';
        const summary = document.getElementById('list-summary');
        const before = pill.textContent;
        const summaryBefore = summary ? summary.textContent : '';
        button.click();
        const after = pill.textContent;
        const summaryAfter = summary ? summary.textContent : '';
        button.click();
        const back = pill.textContent;
        const summaryBack = summary ? summary.textContent : '';
        return JSON.stringify({ before, after, back, summaryBefore, summaryAfter, summaryBack });
      })()`);
      debugLog('STAR LABEL CHECK:', starLabelCheck);
      const subsPreviewCheck = await win.webContents.executeJavaScript(`(function(){
        const q = window.State.questions()[0];
        q.subs.push({ id: 'sub_test1', label: '(1)', html: '<p>测试小问一</p>', starred: false, meaLinks: [] });
        q.subs.push({ id: 'sub_test2', label: '(2)', html: '<p>测试小问二</p>', starred: false, meaLinks: [] });
        window.State.touchQuestion(q);
        window.App.render();
        const preview = document.querySelector('.q-subs-preview');
        return JSON.stringify({
          count: document.querySelectorAll('.q-sub-preview').length,
          text: preview ? preview.textContent.replace(/\\s+/g, ' ').trim() : ''
        });
      })()`);
      debugLog('SUBS PREVIEW CHECK:', subsPreviewCheck);
      const supPreviewCheck = await win.webContents.executeJavaScript(`(function(){
        const q = window.State.questions()[0];
        q.stem = '<p>设 0&lt;α&lt;1 证明: lim<sub>n→∞</sub> [(n+1)<sup>α</sup> - n<sup>α</sup>] = 0</p>';
        window.State.touchQuestion(q);
        window.App.render();
        const card = document.querySelector('.q-card');
        const sups = card ? Array.from(card.querySelectorAll('.q-stem-preview sup')).map((el) => el.textContent) : [];
        return JSON.stringify({ sups });
      })()`);
      debugLog('SUP PREVIEW CHECK:', supPreviewCheck);
      await win.webContents.executeJavaScript(`(function(){
        const q = window.State.questions()[0];
        q.subs = q.subs.filter((sub) => !String(sub.id).startsWith('sub_test'));
        window.State.touchQuestion(q);
        window.App.render();
        return true;
      })()`);
      await wait(300);
      await shot('03-list');
      await win.webContents.executeJavaScript(`window.__openDemoQuestion && window.__openDemoQuestion(); true;`);
      await wait(900);
      await shot('04-detail');
      await win.webContents.executeJavaScript(`document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'a',bubbles:true})); true;`);
      await wait(700);
      await shot('05-answer');
      const splitCheck = await win.webContents.executeJavaScript(`JSON.stringify(window.RichEditor.splitLines('证明：令g(x) = f(x) - x.<div><br></div>'))`);
      debugLog('SPLIT CHECK:', splitCheck);
      const brSplitCheck = await win.webContents.executeJavaScript(`JSON.stringify(window.RichEditor.splitLines('<p>若 f(0) = 0<br>若 f(0) &gt; 0</p>'))`);
      debugLog('BR SPLIT CHECK:', brSplitCheck);
      const nestedSplitCheck = await win.webContents.executeJavaScript(`JSON.stringify(window.RichEditor.splitLines('证明:<div><p>line1</p><p>line2</p><div><br></div></div>'))`);
      debugLog('NESTED SPLIT CHECK:', nestedSplitCheck);
      const solutionsCheck = await win.webContents.executeJavaScript(`JSON.stringify({count:window.State.questions()[0].solutions.length, titles:window.State.questions()[0].solutions.map(s=>s.title), written:window.State.writtenSolutionCount(window.State.questions()[0])})`);
      debugLog('SOLUTIONS CHECK:', solutionsCheck);
      await win.webContents.executeJavaScript(`document.querySelector('[data-add-solution]') && document.querySelector('[data-add-solution]').click(); true;`);
      await wait(500);
      await shot('05b-add-solution');
      const addSolutionCheck = await win.webContents.executeJavaScript(`JSON.stringify({count:window.State.questions()[0].solutions.length, titles:window.State.questions()[0].solutions.map(s=>s.title), active:window.State.answerSolutionId})`);
      debugLog('ADD SOLUTION CHECK:', addSolutionCheck);
      const commitTargetCheck = await win.webContents.executeJavaScript(`(function(){
        const q = window.State.questions()[0];
        const ed = document.querySelector('#dock-answer .rich-editor[data-field="solution"]');
        if (!ed || q.solutions.length < 2) return 'missing';
        const first = q.solutions[0];
        const second = q.solutions[q.solutions.length - 1];
        const firstBefore = first.html;
        ed.innerHTML = '<p>SECOND SOLUTION ONLY</p>';
        window.State.answerSolutionId = first.id;
        window.Pages.commitAnswerEditor(q);
        return JSON.stringify({
          secondHas: second.html.includes('SECOND SOLUTION ONLY'),
          firstUnchanged: first.html === firstBefore,
          activeSynced: window.State.answerSolutionId === second.id,
          diag: {
            qid: q.id,
            current: window.State.currentQuestionId,
            subs: q.subs.length,
            connected: ed.isConnected,
            edSol: ed.dataset.solutionId,
            edSub: ed.dataset.subId,
            ansSub: window.State.answerSubId,
            ansSol: window.State.answerSolutionId,
            firstId: first.id,
            secondId: second.id,
            firstSubs: JSON.stringify(Object.keys(first.subAnswers || {})),
            secondSubs: JSON.stringify(Object.keys(second.subAnswers || {}))
          }
        });
      })()`);
      debugLog('COMMIT TARGET CHECK:', commitTargetCheck);
      await win.webContents.executeJavaScript(`document.querySelector('[data-answer-done]') && document.querySelector('[data-answer-done]').click(); true;`);
      await wait(500);
      await shot('05c-new-solution-view');
      const answerSpacingCheck = await win.webContents.executeJavaScript(`(function(){
        const body = document.querySelector('.answer-body');
        const line = document.querySelector('.answer-line');
        return JSON.stringify({
          body: body ? getComputedStyle(body).lineHeight : '',
          line: line ? getComputedStyle(line).lineHeight : ''
        });
      })()`);
      debugLog('ANSWER SPACING CHECK:', answerSpacingCheck);
      const subAnswerCheck = await win.webContents.executeJavaScript(`(function(){
        const q = window.State.questions()[0];
        q.subs = [
          { id: 'sub_t1', label: '(1)', html: '<p>小问一</p>', starred: false, meaLinks: [] },
          { id: 'sub_t2', label: '(2)', html: '<p>小问二</p>', starred: false, meaLinks: [] }
        ];
        window.State.answerSubId = null;
        window.State.editing = false;
        window.Pages.renderDetail();
        window.Pages.renderDock();
        const tabs = document.querySelectorAll('.sub-tab').length;
        document.querySelector('[data-sub-tab="sub_t1"]').click();
        window.State.editing = true;
        window.Pages.renderDock();
        const ed = document.querySelector('.rich-answer');
        if (!ed) return JSON.stringify({ tabs, error: 'no editor' });
        ed.innerHTML = '<p>(1) 的独立解答测试</p>';
        ed.dispatchEvent(new Event('input', { bubbles: true }));
        const sol = q.solutions.find((s) => s.id === window.State.answerSolutionId);
        const saved = (sol && sol.subAnswers && sol.subAnswers['sub_t1']) || '';
        window.State.editing = false;
        window.Pages.renderDock();
        const shown = document.querySelector('.answer-body') ? document.querySelector('.answer-body').textContent : '';
        return JSON.stringify({
          tabs,
          saved: saved.indexOf('独立解答测试') >= 0,
          shown: shown.indexOf('独立解答测试') >= 0,
          wholeKept: !!(sol && sol.html && sol.html.indexOf('SECOND SOLUTION ONLY') >= 0)
        });
      })()`);
      debugLog('SUB ANSWER CHECK:', subAnswerCheck);
      const notesPanelCheck = await win.webContents.executeJavaScript(`(function(){
        const q = window.State.questions()[0];
        const sol1 = q.solutions[0];
        const sol2 = q.solutions[1];
        const migrated = (sol1.generalNote || '').indexOf('分部积分') >= 0;
        sol1.generalNote = '<p>解法一总笔记TEST1</p>';
        sol2.generalNote = '<p>解法二总笔记TEST2</p>';
        q.notes.lineNotes.push({
          id: 'ln_test_note2', solutionId: sol2.id, subId: '', lineIndex: 0,
          lineText: '测试', position: 'below', html: '<p>解法二行内注释TEST2</p>', createdAt: Date.now()
        });
        window.State.noteSolutionId = sol1.id;
        window.State.dock = 'notes';
        window.Pages.renderNotesPanel();
        const read = () => {
          const ed = document.querySelector('#dock-notes [data-field="general-note"]');
          const where = document.querySelector('#dock-notes .where');
          return { general: ed ? ed.textContent : '', where: where ? where.textContent : '' };
        };
        const tabs = document.querySelectorAll('#dock-notes [data-note-solution-id]').length;
        const first = read();
        document.querySelector('#dock-notes [data-note-solution-id="' + sol2.id + '"]').click();
        const second = read();
        window.State.dock = null;
        window.Pages.renderDock();
        return JSON.stringify({ tabs, migrated, first, second });
      })()`);
      debugLog('NOTES PANEL CHECK:', notesPanelCheck);
      await win.webContents.executeJavaScript(`document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'n',bubbles:true})); true;`);
      await wait(500);
      await shot('06-notes');
      await win.webContents.executeJavaScript(`window.App && window.App.go('mea'); true;`);
      await wait(700);
      await shot('07-mea');
      await win.webContents.executeJavaScript(`window.App && window.App.go('settings'); true;`);
      await wait(700);
      await shot('08-settings');
      const js = (code) => win.webContents.executeJavaScript(code);
      await js(`window.State.setSubTheme('dark','dark-grave'); window.App.setTheme('dark'); window.App.go('list'); true;`);
      await wait(900);
      await shot('09-theme-dark-grave');
      await js(`window.State.setSubTheme('dark','dark-moon'); window.App.setTheme('dark'); true;`);
      await wait(800);
      await shot('10-theme-dark-moon');
      await js(`window.State.setSubTheme('dark','dark-hospital'); window.App.setTheme('dark'); true;`);
      await wait(800);
      await shot('11-theme-dark-hospital');
      await js(`window.State.setSubTheme('dark','dark-abyss'); window.App.setTheme('dark'); true;`);
      await wait(800);
      await shot('12-theme-dark-abyss');
      await js(`window.State.setSubTheme('medieval','medieval-steam'); window.App.setTheme('medieval'); true;`);
      await wait(800);
      await shot('13-theme-medieval-steam');
      await js(`window.State.setSubTheme('medieval','medieval-knight'); window.App.setTheme('medieval'); true;`);
      await wait(800);
      await shot('14-theme-medieval-knight');
      await js(`window.State.setSubTheme('medieval','medieval-alchemy'); window.App.setTheme('medieval'); true;`);
      await wait(800);
      await shot('15-theme-medieval-alchemy');
      await js(`window.State.setSubTheme('cyber','cyber-neon'); window.App.setTheme('cyber'); true;`);
      await wait(800);
      await shot('16-theme-cyber-neon');
      await js(`window.State.setSubTheme('cyber','cyber-mecha'); window.App.setTheme('cyber'); true;`);
      await wait(900);
      await shot('17-theme-cyber-mecha');
      const themeObjectsCheck = await js(`(function(){
        const count = (sel) => document.querySelectorAll(sel).length;
        const result = {};
        window.State.setSubTheme('medieval','medieval-steam'); window.App.setTheme('medieval');
        result.steam = { lantern: count('.scene-medieval .lantern'), embers: count('.scene-medieval .embers i') };
        window.State.setSubTheme('medieval','medieval-knight'); window.App.setTheme('medieval');
        result.knight = { sword: count('.scene-medieval .sword'), banner: count('.scene-medieval .banner') };
        window.State.setSubTheme('medieval','medieval-alchemy'); window.App.setTheme('medieval');
        result.alchemy = { flask: count('.scene-medieval .flask') };
        window.State.setSubTheme('dark','dark-grave'); window.App.setTheme('dark');
        result.grave = { bats: count('.scene-grave .bats span'), fireflies: count('.scene-grave .fireflies i'), ghost: count('.scene-grave .ghost') };
        window.State.setSubTheme('cyber','cyber-neon'); window.App.setTheme('cyber');
        result.neon = { glitch: count('.scene-cyber .glitch-bars i'), wires: count('.scene-cyber .wire'), glyphs: count('.scene-cyber .glyphs span'), particles: count('.scene-cyber .cyber-particles i') };
        window.App.setTheme('mint');
        return JSON.stringify(result);
      })()`);
      debugLog('THEME OBJECTS CHECK:', themeObjectsCheck);

      await js(`window.App.setTheme('mint'); window.App.go('list'); true;`);
      await wait(600);
      await js(`(function(){
        if (window.__debugPatched) return true;
        window.__debugPatched = true;
        document.addEventListener('click', function(e){ console.log('CLICK '+(e.target.outerHTML||'').slice(0,120).replace(/\\s+/g,' ')); }, true);
        var rs = window.Pages.renderSettings.bind(window.Pages);
        window.Pages.renderSettings = function(){ console.log('RENDER_SETTINGS', new Error().stack); return rs.apply(null, arguments); };
        var go = window.App.go.bind(window.App);
        window.App.go = function(p){ console.log('APP_GO '+p, new Error().stack); return go.apply(null, arguments); };
        new MutationObserver(function(){ console.log('PAGE_MUTATION h1='+((document.querySelector('#page-container h1')||{}).textContent||'none')+' page='+window.State.page); }).observe(document.getElementById('page-container'), { childList: true });
        return true;
      })(); true;`);
      await js(`document.querySelector('[data-add-question]') && document.querySelector('[data-add-question]').click(); true;`);
      await wait(600);
      await shot('18-edit-mode');
      debugLog('DIAG AFTER EDIT:', JSON.stringify(await js(`({page:window.State.page, header:(document.querySelector('#page-container h1')||{}).textContent, active:Array.from(document.querySelectorAll('.nav-item.active')).map(x=>x.dataset.page), pages:document.querySelectorAll('#page-container .page').length})`)));
      await js(`(function(){ const ed=document.querySelector('.rich-editor[data-field="stem"]'); if(ed){ ed.focus(); window.RichEditor.active=ed; const r=document.createRange(); r.selectNodeContents(ed); r.collapse(false); const s=getSelection(); s.removeAllRanges(); s.addRange(r); window.RichEditor.lastRange=r.cloneRange(); } return true; })()`);
      await wait(200);
      debugLog('DIAG AFTER FOCUS:', JSON.stringify(await js(`({page:window.State.page, header:(document.querySelector('#page-container h1')||{}).textContent, active:Array.from(document.querySelectorAll('.nav-item.active')).map(x=>x.dataset.page), pages:document.querySelectorAll('#page-container .page').length})`)));
      await js(`document.querySelector('[data-tool="formula"]') && document.querySelector('[data-tool="formula"]').click(); true;`);
      await wait(500);
      debugLog('DIAG AFTER PAD:', JSON.stringify(await js(`({page:window.State.page, header:(document.querySelector('#page-container h1')||{}).textContent, active:Array.from(document.querySelectorAll('.nav-item.active')).map(x=>x.dataset.page), pages:document.querySelectorAll('#page-container .page').length})`)));
      await shot('19-formula-pad');
      await js(`document.querySelector('.f-btn[title="分数"]') && document.querySelector('.f-btn[title="分数"]').click(); true;`);
      await wait(300);
      const formulaCheck = await js(`(document.querySelector('.rich-editor[data-field="stem"]')||{}).innerHTML && document.querySelector('.rich-editor[data-field="stem"]').innerHTML.includes('frac')`);
      debugLog('FORMULA CHECK:', formulaCheck);
      const fracInlineCheck = await js(`(function(){
        const ed = document.querySelector('.rich-editor[data-field="stem"]');
        const btn = Array.from(document.querySelectorAll('.f-btn')).find(b => b.title === '分数');
        if (!ed || !btn) return 'missing';
        const runCase = (html, place) => {
          ed.innerHTML = html;
          ed.focus();
          const sel = getSelection();
          const range = document.createRange();
          place(range);
          sel.removeAllRanges(); sel.addRange(range);
          window.RichEditor.active = ed;
          window.RichEditor.lastRange = range.cloneRange();
          btn.click();
          return { blocks: ed.querySelectorAll('p').length, fracInP: !!ed.querySelector('p .frac'), html: ed.innerHTML };
        };
        const insideFont = runCase('<div><p>line1</p><p><font color="#ffffff">综上, ∃c 使 f(c) = c</font></p></div>', (range) => {
          const text = ed.querySelector('font').firstChild;
          range.setStart(text, text.textContent.length);
          range.collapse(true);
        });
        const rootEnd = runCase('<p>line1</p><p>last</p>', (range) => {
          range.selectNodeContents(ed);
          range.collapse(false);
        });
        return JSON.stringify({ insideFont, rootEnd });
      })()`);
      debugLog('FRAC INLINE CHECK:', fracInlineCheck);
      const slotClickCheck = await js(`(function(){
        const ed = document.querySelector('.rich-editor[data-field="stem"]');
        if (!ed) return 'no editor';
        ed.innerHTML = '<p>x<span class="frac"><span class="num slot">□</span><span class="den slot">□</span></span></p>';
        ed.focus();
        const num = ed.querySelector('.frac .num');
        const den = ed.querySelector('.frac .den');
        window.RichEditor.handleSlotClick({ target: den });
        const sel = getSelection();
        const selected = sel.rangeCount ? sel.getRangeAt(0).toString() : '';
        document.execCommand('insertText', false, '2');
        return JSON.stringify({
          selected,
          denAfter: den.textContent,
          radius: getComputedStyle(num).borderRadius
        });
      })()`);
      debugLog('SLOT CLICK CHECK:', slotClickCheck);
      const fracExitCheck = await js(`(function(){
        const ed = document.querySelector('.rich-editor[data-field="stem"]');
        ed.innerHTML = '<p>y = <span class="frac"><span class="num slot">1</span><span class="den slot">n</span></span></p>';
        const den = ed.querySelector('.den');
        const text = den.firstChild;
        ed.focus();
        const range = document.createRange(); range.setStart(text, text.length); range.collapse(true);
        const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
        window.RichEditor.active = ed;
        window.RichEditor.handleSlotKeydown({ target: ed, key: 'ArrowRight', code: 'ArrowRight', preventDefault() {} });
        const after = getSelection();
        const node = after.anchorNode;
        const el = node && (node.nodeType === 1 ? node : node.parentElement);
        return JSON.stringify({
          inSlot: !!(el && el.closest('.slot')),
          inFrac: !!(el && el.closest('.frac')),
          html: ed.innerHTML
        });
      })()`);
      debugLog('FRAC EXIT CHECK:', fracExitCheck);
      const fracSpaceEndCheck = await js(`(function(){
        const ed = document.querySelector('.rich-editor[data-field="stem"]');
        ed.innerHTML = '<p><span class="frac"><span class="num slot">1</span><span class="den slot">sin</span></span></p>';
        const den = ed.querySelector('.den');
        const text = den.firstChild;
        ed.focus();
        const range = document.createRange(); range.setStart(text, text.length); range.collapse(true);
        const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
        window.RichEditor.active = ed;
        let prevented = false;
        window.RichEditor.handleSlotKeydown({ target: ed, key: ' ', code: 'Space', preventDefault(){ prevented = true; } });
        if (!prevented) document.execCommand('insertText', false, ' ');
        const after = getSelection();
        const el = after.anchorNode && (after.anchorNode.nodeType === 1 ? after.anchorNode : after.anchorNode.parentElement);
        return JSON.stringify({ prevented, inDen: !!(el && el.closest('.den')), text: den.textContent });
      })()`);
      debugLog('FRAC SPACE END CHECK:', fracSpaceEndCheck);
      const fracEmptySpaceCheck = await js(`(function(){
        const ed = document.querySelector('.rich-editor[data-field="stem"]');
        ed.innerHTML = '<p><span class="frac"><span class="num slot">1</span><span class="den slot">□</span></span></p>';
        const den = ed.querySelector('.den');
        const text = den.firstChild;
        ed.focus();
        const range = document.createRange(); range.setStart(text, text.length); range.collapse(true);
        const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
        window.RichEditor.active = ed;
        let prevented = false;
        window.RichEditor.handleSlotKeydown({ target: ed, key: ' ', code: 'Space', preventDefault(){ prevented = true; } });
        const after = getSelection();
        const node = after.anchorNode;
        const el = node && (node.nodeType === 1 ? node : node.parentElement);
        return JSON.stringify({ prevented, inFrac: !!(el && el.closest('.frac')), html: ed.innerHTML });
      })()`);
      debugLog('FRAC EMPTY SPACE CHECK:', fracEmptySpaceCheck);
      const fracInnerSpaceCheck = await js(`(function(){
        const ed = document.querySelector('.rich-editor[data-field="stem"]');
        ed.innerHTML = '<p><span class="frac"><span class="num slot">1</span><span class="den slot">1+sinx</span></span></p>';
        const den = ed.querySelector('.den');
        const text = den.firstChild;
        ed.focus();
        const at = text.data.indexOf('x');
        const range = document.createRange(); range.setStart(text, at); range.collapse(true);
        const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
        window.RichEditor.active = ed;
        let prevented = false;
        window.RichEditor.handleSlotKeydown({ target: ed, key: ' ', code: 'Space', preventDefault(){ prevented = true; } });
        if (!prevented) document.execCommand('insertText', false, ' ');
        const after = getSelection();
        const el = after.anchorNode && (after.anchorNode.nodeType === 1 ? after.anchorNode : after.anchorNode.parentElement);
        return JSON.stringify({ prevented, inDen: !!(el && el.closest('.den')), text: den.textContent });
      })()`);
      debugLog('FRAC INNER SPACE CHECK:', fracInnerSpaceCheck);
      const fracLeftExitCheck = await js(`(function(){
        const ed = document.querySelector('.rich-editor[data-field="stem"]');
        ed.innerHTML = '<p><span class="frac"><span class="num slot">1</span><span class="den slot">1+sinx</span></span></p>';
        const num = ed.querySelector('.num');
        const text = num.firstChild;
        ed.focus();
        const range = document.createRange(); range.setStart(text, 0); range.collapse(true);
        const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
        window.RichEditor.active = ed;
        let prevented = false;
        window.RichEditor.handleSlotKeydown({ target: ed, key: 'ArrowLeft', code: 'ArrowLeft', preventDefault(){ prevented = true; } });
        const after = getSelection();
        const r = after.getRangeAt(0);
        const beforeFrac = !!(r.startContainer === ed.querySelector('p') && r.startOffset === 0);
        window.RichEditor.insertHtml('∫');
        const html = ed.innerHTML;
        return JSON.stringify({ prevented, beforeFrac, integralBeforeFrac: html.indexOf('∫') > -1 && html.indexOf('∫') < html.indexOf('frac'), html });
      })()`);
      debugLog('FRAC LEFT EXIT CHECK:', fracLeftExitCheck);
      const fracLeftNoSlotCheck = await js(`(function(){
        const ed = document.querySelector('.rich-editor[data-field="stem"]');
        ed.innerHTML = '<p><span class="frac"><span class="num">1</span><span class="den">1+sinx</span></span></p>';
        const num = ed.querySelector('.num');
        const text = num.firstChild;
        ed.focus();
        const range = document.createRange(); range.setStart(text, 0); range.collapse(true);
        const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
        window.RichEditor.active = ed;
        let prevented = false;
        window.RichEditor.handleSlotKeydown({ target: ed, key: 'ArrowLeft', code: 'ArrowLeft', preventDefault(){ prevented = true; } });
        const after = getSelection();
        const r = after.getRangeAt(0);
        return JSON.stringify({ prevented, beforeFrac: !!(r.startContainer === ed.querySelector('p') && r.startOffset === 0) });
      })()`);
      debugLog('FRAC LEFT NOSLOT CHECK:', fracLeftNoSlotCheck);
      const spaceBeforeFracCheck = await js(`(function(){
        const ed = document.querySelector('.rich-editor[data-field="stem"]');
        ed.innerHTML = '<p><span class="frac"><span class="num slot">1</span><span class="den slot">2</span></span></p>';
        const num = ed.querySelector('.num');
        const text = num.firstChild;
        ed.focus();
        const range = document.createRange(); range.setStart(text, 0); range.collapse(true);
        const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
        window.RichEditor.active = ed;
        window.RichEditor.lastRange = range.cloneRange();
        ed.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', code: 'ArrowLeft', bubbles: true, cancelable: true }));
        const ev = new InputEvent('beforeinput', { inputType: 'insertText', data: ' ', bubbles: true, cancelable: true });
        ed.dispatchEvent(ev);
        if (!ev.defaultPrevented) document.execCommand('insertText', false, ' ');
        return JSON.stringify({ num: ed.querySelector('.num').textContent, startsSpace: /^\\s/.test(ed.textContent), html: ed.innerHTML });
      })()`);
      debugLog('SPACE BEFORE FRAC CHECK:', spaceBeforeFracCheck);
      const fracLeftInsertCheck = await js(`(function(){
        const ed = document.querySelector('.rich-editor[data-field="stem"]');
        ed.innerHTML = '<p><span class="frac"><span class="num slot">1</span><span class="den slot">2</span></span></p>';
        const num = ed.querySelector('.num');
        const text = num.firstChild;
        ed.focus();
        const range = document.createRange(); range.setStart(text, 0); range.collapse(true);
        const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
        window.RichEditor.active = ed;
        window.RichEditor.lastRange = range.cloneRange();
        ed.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', code: 'ArrowLeft', bubbles: true, cancelable: true }));
        window.RichEditor.insertHtml('<span class="frac"><span class="num slot">□</span><span class="den slot">□</span></span>');
        const fracs = ed.querySelectorAll('.frac');
        return JSON.stringify({
          count: fracs.length,
          firstNum: fracs[0] ? fracs[0].querySelector('.num').textContent : '',
          oldNum: fracs[1] ? fracs[1].querySelector('.num').textContent : '',
          html: ed.innerHTML
        });
      })()`);
      debugLog('FRAC LEFT INSERT CHECK:', fracLeftInsertCheck);
      const fracRealArrowCheck = await js(`(function(){
        const ed = document.querySelector('.rich-editor[data-field="stem"]');
        ed.innerHTML = '<p><span class="frac"><span class="num slot">1</span><span class="den slot">1+sin x</span></span></p>';
        const num = ed.querySelector('.num');
        const text = num.firstChild;
        ed.focus();
        const range = document.createRange(); range.setStart(text, 0); range.collapse(true);
        const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
        window.RichEditor.active = ed;
        window.RichEditor.lastRange = range.cloneRange();
        const ev = new KeyboardEvent('keydown', { key: 'ArrowLeft', code: 'ArrowLeft', bubbles: true, cancelable: true });
        ed.dispatchEvent(ev);
        const after = getSelection();
        const r = after.getRangeAt(0);
        return JSON.stringify({
          prevented: ev.defaultPrevented,
          beforeFrac: !!(r.startContainer === ed.querySelector('p') && r.startOffset === 0),
          container: r.startContainer.nodeName,
          offset: r.startOffset
        });
      })()`);
      debugLog('FRAC REAL ARROW CHECK:', fracRealArrowCheck);
      const fracTypeBeforeCheck = await js(`(function(){
        const ed = document.querySelector('.rich-editor[data-field="stem"]');
        ed.innerHTML = '<p><span class="frac"><span class="num slot">1</span><span class="den slot">1+sin x</span></span></p>';
        const num = ed.querySelector('.num');
        const text = num.firstChild;
        ed.focus();
        const range = document.createRange(); range.setStart(text, 0); range.collapse(true);
        const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
        window.RichEditor.active = ed;
        window.RichEditor.lastRange = range.cloneRange();
        ed.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', code: 'ArrowLeft', bubbles: true, cancelable: true }));
        const type = (data) => {
          const ev = new InputEvent('beforeinput', { inputType: 'insertText', data, bubbles: true, cancelable: true });
          ed.dispatchEvent(ev);
        };
        type('2');
        type('3');
        const html = ed.innerHTML;
        return JSON.stringify({ beforeFrac: html.indexOf('23') > -1 && html.indexOf('23') < html.indexOf('frac'), html });
      })()`);
      debugLog('FRAC TYPE BEFORE CHECK:', fracTypeBeforeCheck);
      const fracRightTypeCheck = await js(`(function(){
        const ed = document.querySelector('.rich-editor[data-field="stem"]');
        ed.innerHTML = '<p><span class="frac"><span class="num slot">1</span><span class="den slot">2</span></span></p>';
        const den = ed.querySelector('.den');
        const text = den.firstChild;
        ed.focus();
        const range = document.createRange(); range.setStart(text, text.length); range.collapse(true);
        const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
        window.RichEditor.active = ed;
        window.RichEditor.lastRange = range.cloneRange();
        ed.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', bubbles: true, cancelable: true }));
        ed.dispatchEvent(new InputEvent('beforeinput', { inputType: 'insertText', data: '3', bubbles: true, cancelable: true }));
        const html = ed.innerHTML;
        return JSON.stringify({ denAfter: ed.querySelector('.den').textContent, afterFrac: html.indexOf('</span></span>3') > -1, html });
      })()`);
      debugLog('FRAC RIGHT TYPE CHECK:', fracRightTypeCheck);
      const spaceAfterRightCheck = await js(`(function(){
        const ed = document.querySelector('.rich-editor[data-field="stem"]');
        ed.innerHTML = '<p><span class="frac"><span class="num slot">1</span><span class="den slot">2</span></span></p>';
        const den = ed.querySelector('.den');
        const text = den.firstChild;
        ed.focus();
        const range = document.createRange(); range.setStart(text, text.length); range.collapse(true);
        const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
        window.RichEditor.active = ed;
        window.RichEditor.lastRange = range.cloneRange();
        ed.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', bubbles: true, cancelable: true }));
        const ev = new InputEvent('beforeinput', { inputType: 'insertText', data: ' ', bubbles: true, cancelable: true });
        ed.dispatchEvent(ev);
        if (!ev.defaultPrevented) document.execCommand('insertText', false, ' ');
        const html = ed.innerHTML;
        return JSON.stringify({ denAfter: ed.querySelector('.den').textContent, textEndsSpace: /\\s$/.test(ed.textContent), html });
      })()`);
      debugLog('SPACE AFTER RIGHT CHECK:', spaceAfterRightCheck);
      const staleSlotCleanCheck = await js(`(function(){
        const ed = document.querySelector('.rich-editor[data-field="stem"]');
        if (!ed) return 'no editor';
        let html = '';
        ['gs', 'xd'].forEach((bookId) => {
          const book = window.State.book(bookId);
          book.questions.forEach((q) => {
            (q.solutions || []).forEach((sol) => {
              if (!html && (sol.html || '').indexOf('arctan t') > -1) html = sol.html;
            });
          });
        });
        if (!html) return 'no solution';
        ed.innerHTML = html;
        const nested = (slot) => {
          const outer = slot.parentElement && slot.parentElement.closest('.slot');
          return !!(outer && !slot.closest('.num, .den, .m-cell, .top, .bottom, sub, sup'));
        };
        const beforeNested = Array.from(ed.querySelectorAll('.slot')).filter(nested).length;
        const line = Array.from(ed.querySelectorAll('div')).filter((d) => d.textContent.indexOf('arctan t + C') > -1).pop();
        let inLine = false;
        if (line) {
          ed.focus();
          const range = document.createRange(); range.selectNodeContents(line); range.collapse(false);
          const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
          window.RichEditor.active = ed; window.RichEditor.lastRange = range.cloneRange();
          window.RichEditor.insertHtml('<span class="frac"><span class="num slot">□</span><span class="den slot">□</span></span>');
          const fracs = line.querySelectorAll('.frac');
          const last = fracs[fracs.length - 1];
          inLine = !!(last && last.querySelector('.num') && last.querySelector('.num').textContent.indexOf('□') > -1);
        }
        const afterNested = Array.from(ed.querySelectorAll('.slot')).filter(nested).length;
        const brInFrac = ed.querySelectorAll('.frac .num br, .frac .den br').length;
        return JSON.stringify({ beforeNested, afterNested, brInFrac, inLine, slots: ed.querySelectorAll('.slot').length });
      })()`);
      debugLog('STALE SLOT CLEAN CHECK:', staleSlotCleanCheck);
      const fracRightSpaceExitCheck = await js(`(function(){
        const ed = document.querySelector('.rich-editor[data-field="stem"]');
        ed.innerHTML = '<p><span class="frac"><span class="num">1</span><span class="den">2&nbsp;</span></span></p>';
        const den = ed.querySelector('.den');
        const text = den.firstChild;
        ed.focus();
        const range = document.createRange(); range.setStart(text, 1); range.collapse(true);
        const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
        window.RichEditor.active = ed;
        window.RichEditor.lastRange = range.cloneRange();
        let prevented = false;
        window.RichEditor.handleSlotKeydown({ target: ed, key: 'ArrowRight', code: 'ArrowRight', preventDefault(){ prevented = true; } });
        const after = getSelection();
        const node = after.anchorNode;
        const el = node && (node.nodeType === 1 ? node : node.parentElement);
        return JSON.stringify({ prevented, inFrac: !!(el && el.closest('.frac')) });
      })()`);
      debugLog('FRAC RIGHT SPACE EXIT CHECK:', fracRightSpaceExitCheck);
      const enterInSlotCheck = await js(`(function(){
        const ed = document.querySelector('.rich-editor[data-field="stem"]');
        ed.innerHTML = '<p>公式 <span class="slot">x + C</span></p>';
        const slot = ed.querySelector('.slot');
        const text = slot.firstChild;
        ed.focus();
        const range = document.createRange(); range.setStart(text, text.length); range.collapse(true);
        const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
        window.RichEditor.active = ed;
        window.RichEditor.lastRange = range.cloneRange();
        let prevented = false;
        window.RichEditor.handleSlotKeydown({ target: ed, key: 'Enter', code: 'Enter', preventDefault(){ prevented = true; } });
        const after = getSelection();
        const node = after.anchorNode;
        const el = node && (node.nodeType === 1 ? node : node.parentElement);
        return JSON.stringify({
          prevented,
          inSlot: !!(el && el.closest('.slot')),
          blocks: ed.querySelectorAll('p,div').length,
          text: ed.textContent,
          html: ed.innerHTML
        });
      })()`);
      debugLog('ENTER IN SLOT CHECK:', enterInSlotCheck);
      const enterRootSlotCheck = await js(`(function(){
        const ed = document.querySelector('.rich-editor[data-field="stem"]');
        ed.innerHTML = '∫ <span class="slot">x + C</span><div></div><div></div>';
        const slot = ed.querySelector('.slot');
        const text = slot.firstChild;
        ed.focus();
        const range = document.createRange(); range.setStart(text, text.length); range.collapse(true);
        const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
        window.RichEditor.active = ed;
        window.RichEditor.lastRange = range.cloneRange();
        let prevented = false;
        window.RichEditor.handleSlotKeydown({ target: ed, key: 'Enter', code: 'Enter', preventDefault(){ prevented = true; } });
        const after = getSelection();
        const node = after.anchorNode;
        const el = node && (node.nodeType === 1 ? node : node.parentElement);
        return JSON.stringify({
          prevented,
          inSlot: !!(el && el.closest('.slot')),
          blocks: ed.querySelectorAll('div').length,
          text: ed.textContent,
          html: ed.innerHTML
        });
      })()`);
      debugLog('ENTER ROOT SLOT CHECK:', enterRootSlotCheck);
      await js(`(function(){
        const ed = document.querySelector('.rich-editor[data-field="stem"]');
        if (!ed) return false;
        ed.innerHTML = '<p>简单根号：<span class="sqrt"><span class="slot">x - a</span></span> dx</p><p>分数根号：<span class="sqrt"><span class="frac"><span class="num">1</span><span class="den">2</span></span></span> + C</p>';
        window.RichEditor.normalizeEditorFormatting(ed);
        return true;
      })()`);
      await wait(300);
      await shot('38-sqrt-style');
      const pasteApiCheck = await js(`window.api.savePastedImage({dataUrl:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='}).then((r)=>JSON.stringify(r))`);
      debugLog('PASTE API CHECK:', pasteApiCheck);
      await js(`(function(){
        const ed = document.querySelector('.rich-editor[data-field="stem"]');
        if (!ed) return false;
        ed.focus();
        const bin = atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==');
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
        const file = new File([bytes], 'paste.png', { type: 'image/png' });
        const dt = new DataTransfer();
        dt.items.add(file);
        ed.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
        return true;
      })()`);
      await wait(900);
      const pasteModalCheck = await js(`JSON.stringify({ modal: !!document.querySelector('#modal-root .modal-mask'), title: (document.querySelector('#modal-root .modal-head h3') || {}).textContent || '' })`);
      debugLog('PASTE MODAL CHECK:', pasteModalCheck);
      await js(`document.querySelector('#modal-root [data-close]') && document.querySelector('#modal-root [data-close]').click(); true;`);
      await wait(250);
      const superscriptButtonCheck = await js(`(function(){
        const ed = document.querySelector('.rich-editor[data-field="stem"]');
        if (!ed) return 'no editor';
        ed.innerHTML = '<p>x</p>';
        const p = ed.querySelector('p');
        const r = document.createRange(); r.selectNodeContents(p); r.collapse(false);
        const s = getSelection(); s.removeAllRanges(); s.addRange(r);
        window.RichEditor.active = ed; window.RichEditor.lastRange = r.cloneRange();
        document.querySelector('.fp-tab[data-tab="scripts"]').click();
        const btn = Array.from(document.querySelectorAll('.f-btn')).find(b => b.title === '通用上角标');
        if (!btn) return JSON.stringify({ missing: true, titles: Array.from(document.querySelectorAll('.f-btn')).map(b => b.title) });
        btn.click();
        return JSON.stringify({ hasSup: !!ed.querySelector('sup.slot'), html: ed.innerHTML });
      })()`);
      debugLog('SUPERSCRIPT BUTTON CHECK:', superscriptButtonCheck);
      const indentCheck = await js(`(function(){
        const ed = document.querySelector('.rich-editor[data-field="stem"]');
        if (!ed) return 'no editor';
        ed.innerHTML = '<p>line1</p><div style="text-align:center;margin-left:40px;text-indent:20px">&nbsp;&nbsp;从而由于lim测试</div>';
        window.RichEditor.normalizeEditorFormatting(ed);
        const block = ed.querySelector('div');
        const guard = document.createElement('div');
        guard.className = 'rich-editor';
        guard.innerHTML = '<div style="text-align:center">x</div>';
        document.body.appendChild(guard);
        const guardAlign = getComputedStyle(guard.firstChild).textAlign;
        guard.remove();
        return JSON.stringify({
          style: block.getAttribute('style') || '',
          textPrefix: block.textContent.slice(0, 6),
          align: getComputedStyle(block).textAlign,
          cssGuard: guardAlign
        });
      })()`);
      debugLog('INDENT CHECK:', indentCheck);
      const mathTextCheck = await js(`window.RichEditor.mathTextToHtml('x_1 + x^2 + x_{n+1}')`);
      debugLog('MATH TEXT CHECK:', mathTextCheck);
      const fracCheck = await js(`JSON.stringify({
        simple: window.RichEditor.mathTextToHtml('= ' + String.fromCharCode(92) + 'frac{1 - k^{m-n}}{1 - k} |x_1 - x_0|'),
        nested: window.RichEditor.mathTextToHtml(String.fromCharCode(92) + 'frac{1}{' + String.fromCharCode(92) + 'frac{a}{b}}')
      })`);
      debugLog('FRAC CHECK:', fracCheck);
      const latexCheck = await js(`(function(){
        const bs = String.fromCharCode(92);
        const sample = '$$' + bs + 'forall x0' + bs + 'in(n,n+1),' + bs + 'text{则}$$';
        const sample2 = bs + 'nexists ' + bs + 'alpha ' + bs + 'leqslant 0';
        return JSON.stringify({
          s1: window.RichEditor.mathTextToHtml(sample),
          s2: window.RichEditor.mathTextToHtml(sample2),
          s3: window.RichEditor.mathTextToHtml('lim n→∞ x_n = c'),
          s4: window.RichEditor.mathTextToHtml('limn → ∞ x_n = c'),
          s5: window.RichEditor.mathTextToHtml('n^α + (n+1)^(α-1) + ξ^(α-1) + x^{α-1}'),
          s6: window.RichEditor.mathTextToHtml('令 ' + bs + '( x_0 = 1 ' + bs + '), 由 ' + bs + '( n < 1 ' + bs + ')'),
          s7: window.RichEditor.mathTextToHtml(bs + 'sin x + ' + bs + 'cos x'),
          s8: window.RichEditor.mathTextToHtml('f(x)=' + bs + 'begin{cases} x, & x>0 ' + bs + bs + ' -x, & x' + bs + 'le 0 ' + bs + 'end{cases}'),
          s9: window.RichEditor.mathTextToHtml(bs + 'left' + bs + '{ x ' + bs + 'right' + bs + '}')
        });
      })()`);
      debugLog('LATEX CLEAN CHECK:', latexCheck);
      const integralCheck = await js(`(function(){
        const bs = String.fromCharCode(92);
        return JSON.stringify({
          a: window.RichEditor.mathTextToHtml(bs + 'int_{a}^{b} f(x) dx'),
          b: window.RichEditor.mathTextToHtml('∫_{a}^{b} f(x) dx'),
          c: window.RichEditor.mathTextToHtml(bs + 'iint_D f(x,y) dxdy'),
          d: window.RichEditor.mathTextToHtml(bs + 'sum_{n=1}^{∞} a_n')
        });
      })()`);
      debugLog('INTEGRAL CHECK:', integralCheck);
      const opLimitsCheck = await js(`(function(){
        const once = window.State.sanitizeHtml('∫<sub>a</sub><sup>b</sup> f(x) dx');
        const sum = window.State.sanitizeHtml('∑<sub>n=1</sub><sup>∞</sup> a_n');
        const intSingle = window.State.sanitizeHtml('∫<sub>a</sub> f(x) dx');
        const sumSingle = window.State.sanitizeHtml('∑<sub>n=1</sub> a_n');
        const twice = window.State.sanitizeHtml(once);
        return JSON.stringify({
          int: once,
          intOrder: once.indexOf('<sup>b</sup>') > -1 && once.indexOf('<sup>b</sup>') < once.indexOf('<sub>a</sub>'),
          sum,
          sumOrder: sum.indexOf('<sup>∞</sup>') > -1 && sum.indexOf('<sup>∞</sup>') < sum.indexOf('<span class="op">∑</span>') && sum.indexOf('<span class="op">∑</span>') < sum.indexOf('<sub>n=1</sub>'),
          intSingleHasLimits: intSingle.indexOf('op-limits') > -1,
          sumSingleHasStack: sumSingle.indexOf('op-limits-stack') > -1,
          twiceCount: (twice.match(/op-limits-int/g) || []).length
        });
      })()`);
      debugLog('OP LIMITS CHECK:', opLimitsCheck);
      await js(`(function(){
        const ed = document.querySelector('.rich-editor[data-field="stem"]');
        if (!ed) return false;
        ed.innerHTML = window.State.sanitizeHtml('∫<sub>a</sub><sup>b</sup> g(x)h(x) dx = g(ξ) ∫<sub>a</sub><sup>b</sup> h(x) dx<br>∑<sub>n=1</sub><sup>∞</sup> a_n + x<sub>1</sub><sup>2</sup>');
        return true;
      })()`);
      await wait(300);
      await shot('39-op-limits');
      await js(`document.querySelector('.fp-tab[data-tab="scripts"]') && document.querySelector('.fp-tab[data-tab="scripts"]').click(); true;`);
      await wait(300);
      const subscriptCheck = await js(`(function(){
        const btn=Array.from(document.querySelectorAll('.f-btn')).find(b=>b.title && b.title.includes('下标'));
        if(!btn) return 'no subscript button';
        btn.click();
        const ed=document.querySelector('.rich-editor[data-field="stem"]');
        return ed ? ed.innerHTML.includes('<sub') : 'no editor';
      })()`);
      debugLog('SUBSCRIPT CHECK:', subscriptCheck);
      await js(`document.execCommand('insertText', false, '1'); true;`);
      await wait(250);
      const subscriptExitCheck = await js(`(function(){
        const ed=document.querySelector('.rich-editor[data-field="stem"]');
        if(!ed) return 'no editor';
        const sel=getSelection();
        const node=sel && sel.anchorNode;
        const el=node && (node.nodeType===1?node:node.parentElement);
        const slot=ed.querySelector('sub.slot');
        return JSON.stringify({
          insideSub: !!(el && el.closest('sub,sup')),
          slotColor: slot ? getComputedStyle(slot).color : '',
          editorColor: getComputedStyle(ed).color
        });
      })()`);
      debugLog('SUBSCRIPT EXIT:', subscriptExitCheck);
      const subLeftExitCheck = await js(`(function(){
        const ed = document.querySelector('.rich-editor[data-field="stem"]');
        if (!ed) return 'no editor';
        const sub = ed.querySelector('sub');
        if (!sub) return 'no sub';
        const text = sub.firstChild && sub.firstChild.nodeType === 3 ? sub.firstChild : null;
        ed.focus();
        const range = document.createRange();
        if (text) range.setStart(text, 0);
        else range.setStart(sub, 0);
        range.collapse(true);
        const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
        window.RichEditor.active = ed;
        window.RichEditor.lastRange = range.cloneRange();
        ed.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', code: 'ArrowLeft', bubbles: true, cancelable: true }));
        const after = getSelection();
        const node = after.anchorNode;
        const el = node && (node.nodeType === 1 ? node : node.parentElement);
        return JSON.stringify({
          afterInside: !!(el && el.closest('sub,sup')),
          html: ed.innerHTML
        });
      })()`);
      debugLog('SUB LEFT EXIT CHECK:', subLeftExitCheck);
      const subscriptCleanupCheck = await js(`(function(){
        const ed=document.querySelector('.rich-editor[data-field="stem"]');
        const sub=ed && ed.querySelector('sub.slot');
        if(!sub) return 'no sub';
        sub.textContent='';
        ed.dispatchEvent(new Event('input',{bubbles:true}));
        return JSON.stringify({ subs: ed.querySelectorAll('sub').length, align: getComputedStyle(ed).textAlign, html: ed.innerHTML.slice(-120) });
      })()`);
      debugLog('SUBSCRIPT CLEANUP:', subscriptCleanupCheck);
      await js(`(function(){
        const ed=document.querySelector('.rich-editor[data-field="stem"]');
        if(!ed) return false;
        ed.innerHTML='<p>x</p>';
        const p=ed.querySelector('p');
        const text=p.firstChild;
        ed.focus();
        const range=document.createRange(); range.setStart(text, text.textContent.length); range.collapse(true);
        const sel=getSelection(); sel.removeAllRanges(); sel.addRange(range);
        window.RichEditor.active=ed; window.RichEditor.lastRange=range.cloneRange();
        window.RichEditor.handleBeforeInput({ target: ed, data: '_', inputType: 'insertText', preventDefault() {} });
        document.execCommand('insertText', false, '2');
        return true;
      })()`);
      await wait(300);
      const underscoreExitCheck = await js(`(function(){
        const ed=document.querySelector('.rich-editor[data-field="stem"]');
        const sel=getSelection();
        const node=sel && sel.anchorNode;
        const el=node && (node.nodeType===1?node:node.parentElement);
        return JSON.stringify({ insideSub: !!(el && el.closest('sub,sup')), hasSub: !!(ed && ed.querySelector('sub')), html: ed?ed.innerHTML.slice(-160):'' });
      })()`);
      debugLog('UNDERSCORE EXIT:', underscoreExitCheck);
      const spaceExitCheck = await js(`(function(){
        const ed=document.querySelector('.rich-editor[data-field="stem"]');
        if(!ed) return 'no editor';
        ed.innerHTML='<p>x<sub>1</sub></p>';
        const sub=ed.querySelector('sub');
        const text=sub.firstChild;
        ed.focus();
        const range=document.createRange(); range.setStart(text, 1); range.collapse(true);
        const sel=getSelection(); sel.removeAllRanges(); sel.addRange(range);
        window.RichEditor.active=ed; window.RichEditor.lastRange=range.cloneRange();
        window.RichEditor.handleScriptKeydown({ target: ed, key: ' ', code: 'Space', preventDefault() {} });
        const after=getSelection();
        const node=after.anchorNode;
        const el=node && (node.nodeType===1?node:node.parentElement);
        return JSON.stringify({ insideSub: !!(el && el.closest('sub,sup')), html: ed.innerHTML });
      })()`);
      debugLog('SPACE EXIT:', spaceExitCheck);
      await js(`(function(){
        const ed=document.querySelector('.rich-editor[data-field="stem"]');
        if(!ed) return false;
        ed.innerHTML='<p>x<sub>1</sub></p>';
        const sub=ed.querySelector('sub');
        const text=sub.firstChild;
        ed.focus();
        const range=document.createRange(); range.setStart(text, 1); range.collapse(true);
        const sel=getSelection(); sel.removeAllRanges(); sel.addRange(range);
        window.RichEditor.active=ed; window.RichEditor.lastRange=range.cloneRange();
        window.RichEditor.handleCompositionEnd({ target: ed });
        return true;
      })()`);
      await wait(250);
      const compositionExitCheck = await js(`(function(){
        const ed=document.querySelector('.rich-editor[data-field="stem"]');
        const sel=getSelection();
        const node=sel && sel.anchorNode;
        const el=node && (node.nodeType===1?node:node.parentElement);
        return JSON.stringify({ insideSub: !!(el && el.closest('sub,sup')), html: ed?ed.innerHTML:'' });
      })()`);
      debugLog('COMPOSITION EXIT:', compositionExitCheck);
      await js(`(function(){
        const ed=document.querySelector('.rich-editor[data-field="stem"]');
        if(!ed) return false;
        ed.innerHTML='<p>x<sub>1&nbsp;</sub></p>';
        const sub=ed.querySelector('sub');
        const text=sub.firstChild;
        ed.focus();
        const range=document.createRange(); range.setStart(text, text.length); range.collapse(true);
        const sel=getSelection(); sel.removeAllRanges(); sel.addRange(range);
        window.RichEditor.active=ed; window.RichEditor.lastRange=range.cloneRange();
        ed.dispatchEvent(new Event('input',{bubbles:true}));
        return true;
      })()`);
      await wait(250);
      const nbspExitCheck = await js(`(function(){
        const ed=document.querySelector('.rich-editor[data-field="stem"]');
        const sel=getSelection();
        const node=sel && sel.anchorNode;
        const el=node && (node.nodeType===1?node:node.parentElement);
        return JSON.stringify({ insideSub: !!(el && el.closest('sub,sup')), html: ed?ed.innerHTML:'' });
      })()`);
      debugLog('NBSP EXIT:', nbspExitCheck);
      await shot('20b-subscript');
      await js(`window.RichEditor.closePad(); document.querySelector('[data-add-option]') && document.querySelector('[data-add-option]').click(); true;`);
      await wait(500);
      await shot('21-use-after-edit');
      await js(`window.App.go('mea'); true;`);
      await wait(400);
      await js(`document.querySelector('[data-edit-mea]') && document.querySelector('[data-edit-mea]').click(); true;`);
      await wait(500);
      await shot('22-mea-editor');
      const meaToolsCheck = await js(`JSON.stringify({
        editor: !!document.querySelector('#mea-edit-content[contenteditable="true"]'),
        formula: !!document.querySelector('[data-mea-tool="formula"]'),
        image: !!document.querySelector('[data-mea-tool="image"]'),
        color: !!document.querySelector('[data-mea-tool="color"]'),
        handwriting: !!document.querySelector('[data-mea-tool="handwriting"]')
      })`);
      debugLog('MEA TOOLS CHECK:', meaToolsCheck);
      const meaColorCheck = await js(`(function(){
        const ed = document.querySelector('#mea-edit-content');
        if (!ed) return 'no editor';
        ed.focus();
        document.execCommand('insertText', false, '颜色测试');
        document.querySelector('[data-mea-tool="color"]').click();
        const defaults = Array.from(document.querySelectorAll('.color-dot.default')).map((el) => ({ color: el.dataset.color, title: el.title }));
        document.querySelectorAll('.color-pop').forEach((el) => el.remove());
        return JSON.stringify({
          color: getComputedStyle(ed).color,
          varMea: getComputedStyle(document.body).getPropertyValue('--mea').trim(),
          defaults,
          html: ed.innerHTML
        });
      })()`);
      debugLog('MEA COLOR CHECK:', meaColorCheck);
      await js(`document.querySelector('#modal-root [data-close]') && document.querySelector('#modal-root [data-close]').click(); true;`);
      await wait(300);
      const meaUnsavedGuardCheck = await js(`JSON.stringify({ guard: !!document.querySelector('.unsaved-guard'), modal: !!document.querySelector('#modal-root .modal-mask'), title: (document.querySelector('.unsaved-title') || {}).textContent || '', hasSave: !!document.querySelector('[data-unsaved-save]') })`);
      debugLog('MEA UNSAVED GUARD CHECK:', meaUnsavedGuardCheck);
      await shot('22b-mea-unsaved-guard');
      await js(`document.querySelector('[data-unsaved-stay]') && document.querySelector('[data-unsaved-stay]').click(); true;`);
      await wait(200);
      await js(`(function(){ const mask = document.querySelector('#modal-root .modal-mask'); if (mask) mask.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })); return true; })()`);
      await wait(250);
      const meaMaskGuardCheck = await js(`JSON.stringify({ guard: !!document.querySelector('.unsaved-guard'), modal: !!document.querySelector('#modal-root .modal-mask'), hasSave: !!document.querySelector('[data-unsaved-save]') })`);
      debugLog('MEA MASK GUARD CHECK:', meaMaskGuardCheck);
      await js(`document.querySelector('[data-unsaved-save]') && document.querySelector('[data-unsaved-save]').click(); true;`);
      await wait(450);
      const meaSaveAfterGuardCheck = await js(`JSON.stringify({ modal: !!document.querySelector('#modal-root .modal-mask'), saved: window.State.book().meas.some((m) => window.State.stripHtml(m.content).indexOf('颜色测试') >= 0) })`);
      debugLog('MEA SAVE AFTER GUARD CHECK:', meaSaveAfterGuardCheck);
      const meaQuickOpen = await js(`(function(){
        const q = window.State.questions()[0];
        if (!q) return 'no question';
        window.Pages.openMeaPicker(q, q, 'question');
        const editor = document.querySelector('#mea-quick-input');
        if (!editor) return 'no editor';
        const tools = ['formula','image','color','handwriting'].every((t) => !!document.querySelector('[data-quick-tool="' + t + '"]'));
        document.querySelector('[data-quick-tool="formula"]').click();
        return JSON.stringify({ editor: true, tools });
      })()`);
      debugLog('MEA QUICK OPEN:', meaQuickOpen);
      await wait(350);
      const meaPadCheck = await js(`(function(){
        const pad = document.getElementById('formula-pad');
        const mask = document.querySelector('#modal-root .modal-mask');
        if (!pad || pad.classList.contains('hidden')) return 'no pad';
        const btn = pad.querySelector('.f-btn');
        const rect = btn.getBoundingClientRect();
        const top = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        return JSON.stringify({
          padZ: getComputedStyle(pad).zIndex,
          maskZ: mask ? getComputedStyle(mask).zIndex : '',
          clickable: !!(top && pad.contains(top))
        });
      })()`);
      debugLog('MEA PAD CHECK:', meaPadCheck);
      await js(`window.RichEditor.closePad(); true;`);
      const meaQuickCheck = await js(`(function(){
        const editor = document.querySelector('#mea-quick-input');
        if (!editor) return 'no editor';
        editor.innerHTML = '<p>测试 MEA 公式 x_1</p>';
        document.querySelector('#mea-quick-add').click();
        return JSON.stringify({
          created: window.State.book().meas.some((m) => m.content.includes('测试 MEA 公式'))
        });
      })()`);
      debugLog('MEA QUICK CHECK:', meaQuickCheck);
      await js(`document.querySelector('#modal-root [data-close]') && document.querySelector('#modal-root [data-close]').click(); true;`);
      await wait(300);
      const meaPickerGuardCheck = await js(`JSON.stringify({ guard: !!document.querySelector('.unsaved-guard'), modal: !!document.querySelector('#modal-root .modal-mask'), hasSave: !!document.querySelector('[data-unsaved-save]') })`);
      debugLog('MEA PICKER GUARD CHECK:', meaPickerGuardCheck);
      await shot('22c-mea-picker-guard');
      await js(`document.querySelector('[data-unsaved-discard]') && document.querySelector('[data-unsaved-discard]').click(); true;`);
      await wait(300);
      const meaSaveFirstCheck = await js(`(function(){
        const q = window.State.questions()[0];
        if (!q) return 'no question';
        window.Pages.openMeaPicker(q, q, 'question');
        const editor = document.querySelector('#mea-quick-input');
        if (!editor) return 'no editor';
        editor.innerHTML = '<p>保存时自动创建的 MEA TEST</p>';
        editor.dispatchEvent(new Event('input', { bubbles: true }));
        const saveBtn = document.querySelector('#modal-root [data-save]');
        const firstLabel = saveBtn.textContent.trim();
        saveBtn.click();
        const mea = window.State.book().meas.find((m) => window.State.stripHtml(m.content).indexOf('保存时自动创建的 MEA TEST') >= 0);
        return JSON.stringify({
          created: !!mea,
          checked: !!(mea && document.querySelector('#mea-pick-list input[value="' + mea.id + '"]:checked')),
          open: !!document.querySelector('#modal-root .modal-mask'),
          firstLabel,
          secondLabel: (document.querySelector('#modal-root [data-save]') || {}).textContent
        });
      })()`);
      debugLog('MEA SAVE FIRST CHECK:', meaSaveFirstCheck);
      const meaSaveSecondCheck = await js(`(function(){
        const q = window.State.questions()[0];
        const mea = window.State.book().meas.find((m) => window.State.stripHtml(m.content).indexOf('保存时自动创建的 MEA TEST') >= 0);
        document.querySelector('#modal-root [data-save]').click();
        return JSON.stringify({ linked: !!(mea && q.meaLinks.indexOf(mea.id) >= 0) });
      })()`);
      debugLog('MEA SAVE SECOND CHECK:', meaSaveSecondCheck);
      await wait(400);
      const meaSaveClosedCheck = await js(`JSON.stringify({ modalClosed: !document.querySelector('#modal-root .modal-mask') })`);
      debugLog('MEA SAVE CLOSED CHECK:', meaSaveClosedCheck);
      const meaLabelCheck = await js(`JSON.stringify({ first: window.State.meaLabel({ number: 13, repeatIndex: 1 }), second: window.State.meaLabel({ number: 13, repeatIndex: 2 }), legacy: window.State.meaLabel({ number: 13 }) })`);
      debugLog('MEA LABEL CHECK:', meaLabelCheck);
      const meaRepeatCheck = await js(`(function(){
        window.App.go('mea');
        const book = window.State.book('gs');
        const source = book.meas.find((m) => (Number(m.repeatIndex) || 1) === 1);
        if (!source) return 'no mea';
        const groupBefore = book.meas.filter((m) => m.number === source.number);
        const maxBefore = groupBefore.reduce((max, m) => Math.max(max, Number(m.repeatIndex) || 1), 1);
        window.Pages.openMeaRepeat(source, 'gs');
        const title = (document.querySelector('#modal-root .modal-head h3') || {}).textContent || '';
        const editor = document.querySelector('#mea-edit-content');
        const banner = !!document.querySelector('.mea-repeat-banner');
        const prefilled = !!(editor && window.State.stripHtml(editor.innerHTML) === window.State.stripHtml(source.content));
        document.querySelector('#modal-root [data-save]').click();
        const groupAfter = window.State.book('gs').meas.filter((m) => m.number === source.number).sort((a, b) => (Number(a.repeatIndex) || 1) - (Number(b.repeatIndex) || 1));
        return JSON.stringify({
          expected: maxBefore + 1,
          title,
          banner,
          prefilled,
          indexes: groupAfter.map((m) => m.repeatIndex),
          labels: groupAfter.map((m) => window.State.meaLabel(m))
        });
      })()`);
      debugLog('MEA REPEAT CHECK:', meaRepeatCheck);
      await wait(500);
      const meaRepeatUiCheck = await js(`(function(){
        const row = document.querySelector('.mea-row.mea-repeat');
        return JSON.stringify({
          rows: document.querySelectorAll('.mea-row.mea-repeat').length,
          label: row ? row.querySelector('.num small').textContent : '',
          contentColor: row && row.querySelector('.mea-content') ? getComputedStyle(row.querySelector('.mea-content')).color : ''
        });
      })()`);
      debugLog('MEA REPEAT UI CHECK:', meaRepeatUiCheck);
      await shot('22d-mea-repeat');
      const meaRepeatThirdCheck = await js(`(function(){
        window.App.go('mea');
        const btn = document.querySelector('[data-repeat-mea]');
        if (!btn) return 'no button';
        btn.click();
        const title = (document.querySelector('#modal-root .modal-head h3') || {}).textContent || '';
        document.querySelector('#modal-root [data-save]').click();
        const book = window.State.book('gs');
        const source = book.meas.find((m) => (Number(m.repeatIndex) || 1) === 1);
        const group = book.meas.filter((m) => m.number === source.number).sort((a, b) => (Number(a.repeatIndex) || 1) - (Number(b.repeatIndex) || 1));
        return JSON.stringify({ title, indexes: group.map((m) => m.repeatIndex), labels: group.map((m) => window.State.meaLabel(m)) });
      })()`);
      debugLog('MEA REPEAT THIRD CHECK:', meaRepeatThirdCheck);
      await wait(500);
      await shot('22e-mea-repeat-third');
      await js(`window.App.go('search'); true;`);
      await wait(300);
      await js(`(function(){ const i=document.getElementById('search-input'); if(i){ i.value='变号'; i.dispatchEvent(new Event('input',{bubbles:true})); } return true; })()`);
      await wait(500);
      await shot('23-search');
      await js(`window.App.go('stats'); true;`);
      await wait(500);
      await shot('24-stats');
      await js(`window.App.go('calendar'); true;`);
      await wait(500);
      await shot('25-calendar');
      await js(`window.App.go('review'); true;`);
      await wait(400);
      await js(`document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'a',bubbles:true})); true;`);
      await wait(600);
      await shot('26-review-answer');

      const ocrJson = await js(`window.api.ocrImage({filePath:'D:/MathErrorBook/tools/ocr-test.png', copy:true, prefix:'test'}).then(r=>JSON.stringify(r))`);
      debugLog('OCR IPC:', ocrJson);

      await js(`window.App.go('list'); true;`);
      await wait(300);
      await js(`(function(){ const q=window.State.questions()[0]; q.stem='<p>跳转测试：\\\\[[M.1]] 和 \\\\[[Q.1]]；日期 \\\\[[26.12.3 -- 2]]</p>'; q.answer='<p>这是解答第一行。</p><p>这是第二行。</p>'; window.State.touchQuestion(q); window.App.openQuestion(q.id,'gs'); return true; })()`);
      await wait(500);
      await shot('27-jump-chips');
      const dateJumpCheck = await js(`JSON.stringify({found:!!window.State.findQuestionByDateSeq('2026-12-03',2,'gs'), html:window.RichEditor.renderJumps('\\\\[[26.12.3 -- 2\\\\]]','gs')})`);
      debugLog('DATE JUMP CHECK:', dateJumpCheck);
      await js(`document.querySelector('.jump-chip[data-jump="M"]') && document.querySelector('.jump-chip[data-jump="M"]').click(); true;`);
      await wait(400);
      await shot('28-mea-popover');
      await js(`window.Popover.close(); window.Popover.close(); document.querySelector('.dock-tab[data-dock="answer"]') && document.querySelector('.dock-tab[data-dock="answer"]').click(); true;`);
      await wait(500);
      await js(`document.querySelector('[data-add-line-note="below"]') && document.querySelector('[data-add-line-note="below"]').click(); true;`);
      await wait(350);
      await shot('29-inline-note-editor');
      await js(`(function(){ const ed=document.querySelector('.inline-note-editor .rich-editor'); if(ed){ ed.innerHTML='<p>这是通过自动化添加的蓝色注释。</p>'; const b=document.querySelector('.inline-note-editor [data-note-save]'); if(b) b.click(); } return true; })()`);
      await wait(500);
      await shot('30-inline-note-saved');

      await js(`document.querySelector('[data-start-edit]') && document.querySelector('[data-start-edit]').click(); true;`);
      await wait(400);
      const colorCheck = await js(`(function(){
        const ed=document.querySelector('.rich-editor[data-field="stem"]');
        if(!ed) return 'no editor';
        ed.focus();
        const p=ed.querySelector('p');
        const tn=p && p.firstChild;
        if(!tn) return 'no text';
        const r=document.createRange(); r.setStart(tn,0); r.setEnd(tn,Math.min(3,tn.nodeValue.length));
        const s=getSelection(); s.removeAllRanges(); s.addRange(r);
        window.RichEditor.active=ed; window.RichEditor.lastRange=r.cloneRange();
        window.RichEditor.applyColor('#d94b4b');
        return ed.innerHTML.includes('d94b4b') ? 'ok' : ed.innerHTML.slice(0,120);
      })()`);
      debugLog('COLOR CHECK:', colorCheck);
      await shot('31-color');

      await js(`document.querySelector('[data-start-edit]') && document.querySelector('[data-start-edit]').click(); true;`);
      await wait(400);
      const dateCheck = await js(`(function(){
        const d=document.getElementById('q-date-input');
        if(!d) return 'no date input';
        d.value='2026-11-30';
        d.dispatchEvent(new Event('change',{bubbles:true}));
        const q=window.State.currentQuestion();
        return JSON.stringify({date:q.date, seq:q.seq, manual:q.seqManual});
      })()`);
      debugLog('DATE CHECK:', dateCheck);
      const seqCheck = await js(`(function(){
        const s=document.getElementById('q-seq-input');
        if(!s) return 'no seq input';
        s.value='7';
        s.dispatchEvent(new Event('change',{bubbles:true}));
        const q=window.State.currentQuestion();
        return JSON.stringify({date:q.date, seq:q.seq, manual:q.seqManual});
      })()`);
      debugLog('SEQ CHECK:', seqCheck);
      await wait(300);
      await shot('32-date-seq');

      const chapterCheck = await js(`(function(){
        const quick = Array.from(document.querySelectorAll('.chapter-suggest [data-chapter]')).find((btn) => !btn.classList.contains('active'));
        if (quick) quick.click();
        const input = document.getElementById('q-chapter-input');
        if (input) {
          input.value = '综合测试章节';
          input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
        }
        const q = window.State.currentQuestion();
        const chips = document.querySelectorAll('#q-chapter-selected .chapter-chip').length;
        const active = document.querySelectorAll('.chapter-suggest button.active').length;
        return JSON.stringify({chapters:q.chapters,chips,active});
      })()`);
      debugLog('CHAPTER CHECK:', chapterCheck);
      await wait(300);
      await shot('32b-chapters');

      const acrylic = await js(`window.api.setAcrylic(true).then(r=>JSON.stringify(r))`);
      debugLog('ACRYLIC:', acrylic);
      await js(`window.api.setAcrylic(false); true;`);

      await js(`document.querySelector('[data-delete-question]') && document.querySelector('[data-delete-question]').click(); true;`);
      await wait(500);
      await shot('33-delete-confirm');
      const beforeDelete = await js(`window.State.questions().length`);
      await js(`document.querySelector('#modal-root [data-ok]') && document.querySelector('#modal-root [data-ok]').click(); true;`);
      await wait(700);
      const deleteCheck = await js(`JSON.stringify({count:window.State.questions().length,page:window.State.page,editing:window.State.editing,dock:window.State.dock})`);
      debugLog('DELETE CHECK before=' + beforeDelete + ' after=' + deleteCheck);
      const deleteRenumberCheck = await js(`(function(){
        const nums = window.State.questions().map((q) => q.globalNo).sort((a, b) => a - b);
        return JSON.stringify({ nums, contiguous: nums.every((n, i) => n === i + 1) });
      })()`);
      debugLog('DELETE RENUMBER CHECK:', deleteRenumberCheck);
      await shot('34-after-delete');

      await js(`window.App.go('trash'); true;`);
      await wait(400);
      await shot('34b-trash-page');
      const trashPageCheck = await js(`JSON.stringify({items:document.querySelectorAll('[data-trash-item]').length,nav:!!document.querySelector('#nav-list [data-page="trash"]'),trash:window.State.trash.length})`);
      debugLog('TRASH PAGE CHECK:', trashPageCheck);
      const trashBeforeRestore = await js(`JSON.stringify({trash:window.State.trash.length,questions:window.State.questions().length})`);
      await js(`document.querySelector('[data-trash-restore]') && document.querySelector('[data-trash-restore]').click(); true;`);
      await wait(600);
      const trashRestoreCheck = await js(`JSON.stringify({trash:window.State.trash.length,questions:window.State.questions().length})`);
      debugLog('TRASH RESTORE CHECK before=' + trashBeforeRestore + ' after=' + trashRestoreCheck);
      const trashExpireCheck = await js(`(function(){
        const sample = window.State.questions()[0];
        window.State.trash.push({id:'trash-expire-test',type:'question',bookId:'gs',deletedAt:Date.now()-15*86400000,data:JSON.parse(JSON.stringify(sample||{})),refs:[]});
        const before = window.State.trash.length;
        window.State.purgeExpiredTrash(false);
        return JSON.stringify({before,after:window.State.trash.length,expiredGone:!window.State.trash.some((i)=>i.id==='trash-expire-test')});
      })()`);
      debugLog('TRASH EXPIRE CHECK:', trashExpireCheck);
      await shot('34c-trash-restored');

      await js(`window.App.go('list'); true;`);
      await wait(300);
      const chapterFilterCheck = await js(`(function(){
        const q = window.State.questions().find((item) => item.chapters && item.chapters.length > 1);
        if (!q) return 'no multi-chapter question';
        const probe = q.chapters[q.chapters.length - 1];
        window.State.filters.chapters = [probe];
        window.App.render();
        const cards = document.querySelectorAll('#list-results .q-card').length;
        const matched = window.State.questions().filter((item) => item.chapters.includes(probe)).length;
        const btn = document.getElementById('list-chapter-btn');
        if (btn) btn.click();
        const pop = document.querySelector('.popover .chapter-filter');
        const uiRows = pop ? pop.querySelectorAll('[data-chapter-value]').length : 0;
        window.Popover.close();
        window.State.filters.chapters = [];
        window.App.render();
        return JSON.stringify({probe,cards,matched,uiRows});
      })()`);
      debugLog('CHAPTER FILTER CHECK:', chapterFilterCheck);
      await js(`document.getElementById('list-chapter-btn') && document.getElementById('list-chapter-btn').click(); true;`);
      await wait(300);
      await shot('34d-chapter-filter');
      await js(`window.Popover.close(); true;`);
      const appAiCheck = await js(`window.api.ocrImage({filePath:'e:/Desktop/Pictures Delivery/IMG_20261203_150425.jpg', copy:false, rotation:270}).then(r=>JSON.stringify({ok:r.ok, engine:r.engine, text:(r.text||'').slice(0,300), aiError:r.aiError}))`);
      debugLog('APP AI CHECK:', appAiCheck);

      await js(`(function(){ const q=window.State.questions()[0]; if(q) window.App.openQuestion(q.id,'gs'); return true; })()`);
      await wait(500);
      await js(`document.querySelector('[data-start-edit]') && document.querySelector('[data-start-edit]').click(); true;`);
      await wait(500);
      await js(`(function(){
        const ed=document.querySelector('.rich-editor[data-field="stem"]');
        if(ed){
          ed.focus(); window.RichEditor.active=ed;
          const r=document.createRange(); r.selectNodeContents(ed); r.collapse(false);
          const s=getSelection(); s.removeAllRanges(); s.addRange(r); window.RichEditor.lastRange=r.cloneRange();
        }
        document.querySelector('[data-tool="handwriting"]') && document.querySelector('[data-tool="handwriting"]').click();
        return true;
      })()`);
      await wait(500);
      await js(`(function(){
        const c=document.querySelector('#hw-canvas');
        if(!c) return false;
        const ctx=c.getContext('2d');
        ctx.fillStyle='#111'; ctx.font='120px "Comic Sans MS", sans-serif';
        ctx.fillText('x² + 1', 160, 330);
        return true;
      })()`);
      await wait(300);
      await shot('35-handwriting-canvas');
      await js(`document.querySelector('[data-hw-recognize]') && document.querySelector('[data-hw-recognize]').click(); true;`);
      for (let i = 0; i < 24; i += 1) {
        await wait(5000);
        const ready = await js(`(function(){ const el=document.querySelector('#hw-text'); return !!(el && el.value); })()`);
        if (ready) break;
      }
      const hwCheck = await js(`(function(){ const el=document.querySelector('#hw-text'); return JSON.stringify({ text: el ? el.value : '', visible: !!(el && el.offsetParent) }); })()`);
      debugLog('HANDWRITING CHECK:', hwCheck);
      await shot('36-handwriting-result');
      await js(`document.querySelector('[data-hw-insert]') && document.querySelector('[data-hw-insert]').click(); true;`);
      await wait(500);
      const hwInsert = await js(`(function(){ const q=window.State.questions()[0]; return q ? (q.stem || '').slice(0,200) : 'no question'; })()`);
      debugLog('HANDWRITING INSERT:', hwInsert);
      await shot('37-handwriting-inserted');
    } catch (err) {
      fs.writeFileSync(path.join(shotsDir, 'capture-error.txt'), String(err && err.stack || err), 'utf8');
    } finally {
      app.quit();
    }
  });
}

ipcMain.handle('app:init', () => {
  try {
    const state = loadAll();
    debugLog('app:init ok', JSON.stringify({ settings: state.settings, books: Object.keys(state.books) }));
    return {
      ...state,
      version: app.getVersion(),
      paths: { dataDir: DATA_DIR, imagesDir: IMAGES_DIR, backupDir: BACKUP_DIR, exportDir: EXPORT_DIR }
    };
  } catch (err) {
    debugLog('app:init ERROR:', err && err.stack || String(err));
    throw err;
  }
});

ipcMain.handle('ai:status', () => getOllamaStatus());

ipcMain.handle('handwriting:recognize', async (event, payload) => {
  const dataUrl = payload && payload.dataUrl;
  if (!dataUrl || !/^data:image\/(png|jpeg);base64,/i.test(dataUrl)) {
    return { ok: false, error: '没有可识别的手写内容' };
  }
  ensureDirs();
  const file = path.join(TMP_DIR, `handwriting-${Date.now()}-${crypto.randomBytes(3).toString('hex')}.png`);
  try {
    const base64 = dataUrl.replace(/^data:image\/[a-z]+;base64,/i, '');
    fs.writeFileSync(file, Buffer.from(base64, 'base64'));
    const settings = mergeSettings(readJson(SETTINGS_FILE, {}));
    const result = await runOllamaOcr(
      file,
      (settings.localAI && settings.localAI.model) || OLLAMA_MODEL,
      '请识别画布中的手写内容，可以是数学公式、数字、英文字母、中文或符号。用可编辑的普通文本输出：分式写成 a/b 或 \\frac{分子}{分母}；上角标写成 x^{2} 或 x^2；下角标写成 x_{1} 或 x_1，下角标必须带下划线，不能写成 x1；极限写成 lim_{n→∞}，n→∞ 要放在下标里；根号写成 √(...)，积分写成 ∫，希腊字母用对应 Unicode 字符；按原有布局分行。不要使用 $$、$、\\( \\)、\\[ \\]、\\text{}、\\quad、\\forall、\\in、\\alpha 这类 LaTeX 命令；sin、cos、tan、ln、log 等函数名要原样写出，分段函数的大括号要保留；∀、∃、∈、≤、≥、α 等符号直接写 Unicode 字符。不要解释、不要总结，只输出识别结果。'
    );
    if (result.ok) return { ok: true, text: result.text, engine: 'local-ai', model: result.model };
    return { ok: false, error: result.error || '本地 AI 识别失败' };
  } catch (err) {
    return { ok: false, error: err.message };
  } finally {
    try { fs.unlinkSync(file); } catch (err) { /* ignore */ }
  }
});

ipcMain.handle('data:save', (event, data, options) => {
  try {
    if (options && options.account) {
      saveAccountCache(options.account, data);
      return { ok: true, account: options.account };
    }
    saveAll(data);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.on('data:save-sync', (event, data, options) => {
  try {
    if (options && options.account) saveAccountCache(options.account, data);
    else saveAll(data);
    event.returnValue = { ok: true };
  } catch (err) {
    event.returnValue = { ok: false, error: err.message };
  }
});

ipcMain.handle('account:cache-load', (event, username) => {
  try {
    return { ok: true, data: loadAccountCache(username) };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('sync:server-info', () => {
  if (!syncServer) {
    return { running: false, port: 8787, addresses: [], initialized: false, inviteCode: '' };
  }
  return syncServer.info();
});

ipcMain.handle('admin:status', () => ({
  ok: true,
  configured: fs.existsSync(ADMIN_FILE),
  unlocked: adminUnlocked
}));

ipcMain.handle('admin:setup', (event, password) => {
  try {
    if (fs.existsSync(ADMIN_FILE)) return { ok: false, error: '管理员密码已经设置过了' };
    const issue = passwordStrengthIssue(password);
    if (issue) return { ok: false, error: issue };
    ensureDirs();
    const salt = crypto.randomBytes(16).toString('hex');
    writeAtomic(ADMIN_FILE, JSON.stringify({
      version: 1,
      salt,
      hash: adminHash(password, salt),
      createdAt: new Date().toISOString()
    }, null, 2));
    adminUnlocked = true;
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('admin:login', (event, password) => {
  try {
    const admin = readJson(ADMIN_FILE, null);
    if (!admin || !admin.salt || !admin.hash) {
      return { ok: false, error: '还没有设置管理员密码' };
    }
    if (!safeCompare(adminHash(password, admin.salt), admin.hash)) {
      return { ok: false, error: '管理员密码不正确' };
    }
    adminUnlocked = true;
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('admin:lock', () => {
  adminUnlocked = false;
  return { ok: true };
});

ipcMain.handle('admin:list', () => {
  if (!adminUnlocked) return { ok: false, error: '请先解锁管理员面板', locked: true };
  try {
    return { ok: true, accounts: adminAccountList() };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('admin:reset-password', (event, payload) => {
  if (!adminUnlocked) return { ok: false, error: '请先解锁管理员面板', locked: true };
  try {
    const username = String((payload && payload.username) || '').trim();
    const newPassword = String((payload && payload.newPassword) || '');
    const issue = passwordStrengthIssue(newPassword);
    if (issue) return { ok: false, error: issue };
    const auth = authSnapshot();
    const user = findAuthUser(auth, username);
    if (!user) return { ok: false, error: '没有找到这个账号' };
    const salt = crypto.randomBytes(16).toString('hex');
    user.salt = salt;
    user.hash = adminHash(newPassword, salt);
    user.tokenVersion = (Number(user.tokenVersion) || 0) + 1;
    saveAuthSnapshot(auth);
    return { ok: true, username: user.username };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('admin:force-logout', (event, username) => {
  if (!adminUnlocked) return { ok: false, error: '请先解锁管理员面板', locked: true };
  try {
    const auth = authSnapshot();
    const user = findAuthUser(auth, username);
    if (!user) return { ok: false, error: '没有找到这个账号' };
    user.tokenVersion = (Number(user.tokenVersion) || 0) + 1;
    saveAuthSnapshot(auth);
    return { ok: true, username: user.username };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('admin:delete', (event, username) => {
  if (!adminUnlocked) return { ok: false, error: '请先解锁管理员面板', locked: true };
  try {
    const auth = authSnapshot();
    const user = findAuthUser(auth, username);
    if (!user) return { ok: false, error: '没有找到这个账号' };
    auth.users = auth.users.filter((item) => item.username.toLowerCase() !== user.username.toLowerCase());
    saveAuthSnapshot(auth);
    const accountFile = serverAccountFile(user.username);
    if (fs.existsSync(accountFile)) {
      fs.mkdirSync(DELETED_ACCOUNTS_DIR, { recursive: true });
      const target = path.join(DELETED_ACCOUNTS_DIR, `${accountHash(user.username)}-${stamp()}.json`);
      try {
        fs.renameSync(accountFile, target);
      } catch (err) {
        fs.copyFileSync(accountFile, target);
        fs.unlinkSync(accountFile);
      }
    }
    const cacheFile = accountCacheFile(user.username);
    if (fs.existsSync(cacheFile)) {
      try { fs.unlinkSync(cacheFile); } catch (err) { /* ignore */ }
    }
    return { ok: true, username: user.username };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('win:minimize', (event) => {
  const win = winFrom(event);
  if (win) win.minimize();
});

ipcMain.handle('win:maximize', (event) => {
  const win = winFrom(event);
  if (!win) return false;
  if (win.isMaximized()) win.unmaximize();
  else win.maximize();
  return win.isMaximized();
});

ipcMain.handle('win:close', (event) => {
  const win = winFrom(event);
  if (win) win.close();
});

ipcMain.handle('win:acrylic', (event, enabled) => {
  const win = winFrom(event);
  if (!win) return { ok: false, error: '窗口不存在' };
  try {
    if (typeof win.setBackgroundMaterial !== 'function') {
      return { ok: false, error: '当前系统不支持亚克力效果' };
    }
    win.setBackgroundMaterial(enabled ? 'acrylic' : 'none');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('image:save-pasted', async (event, payload) => {
  const dataUrl = payload && payload.dataUrl;
  const match = /^data:image\/(png|jpe?g|webp|gif);base64,(.+)$/i.exec(String(dataUrl || ''));
  if (!match) return { ok: false, error: '剪贴板里没有可识别的图片' };
  ensureDirs();
  const rawExt = match[1].toLowerCase();
  const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
  const filePath = path.join(TMP_DIR, `paste-${Date.now()}-${crypto.randomBytes(3).toString('hex')}.${ext}`);
  try {
    const buffer = Buffer.from(match[2], 'base64');
    if (!buffer.length) return { ok: false, error: '图片内容为空' };
    if (buffer.length > 30 * 1024 * 1024) return { ok: false, error: '图片太大（超过 30MB）' };
    fs.writeFileSync(filePath, buffer);
    return { ok: true, filePath };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('dialog:pick-image', async (event) => {
  const result = await dialog.showOpenDialog(winFrom(event), {
    title: '选择图片',
    properties: ['openFile'],
    filters: [{ name: '图片', extensions: ['png', 'jpg', 'jpeg', 'bmp', 'webp', 'gif', 'tif', 'tiff'] }]
  });
  if (result.canceled || !result.filePaths.length) return null;
  return result.filePaths[0];
});

ipcMain.handle('ocr:image', async (event, payload) => {
  const filePath = payload && payload.filePath;
  if (!filePath || !fs.existsSync(filePath)) return { ok: false, error: '图片文件不存在' };
  let preparedPath = filePath;
  let tempPath = null;
  try {
    const rotation = Number(payload && payload.rotation) || 0;
    if (rotation % 360 !== 0) {
      tempPath = await rotateImage(filePath, rotation);
      preparedPath = tempPath;
    }
    let stored = null;
    let url = null;
    if (payload.copy) {
      ensureDirs();
      const ext = (path.extname(preparedPath) || '.png').toLowerCase();
      const name = `${payload.prefix || 'img'}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}${ext}`;
      const dest = path.join(IMAGES_DIR, name);
      fs.copyFileSync(preparedPath, dest);
      stored = `images/${name}`;
      url = pathToFileURL(dest).href;
    }
    const settings = mergeSettings(readJson(SETTINGS_FILE, {}));
    const aiSettings = settings.localAI || {};
    let aiResult = null;
    if (aiSettings.enabled !== false) {
      aiResult = await runOllamaOcr(preparedPath, aiSettings.model || OLLAMA_MODEL);
      if (aiResult.ok && aiResult.text) {
        return {
          ok: true,
          text: aiResult.text,
          engine: 'local-ai',
          model: aiResult.model,
          aiOk: true,
          ocrOk: true,
          file: stored,
          url
        };
      }
    }
    const ocr = await runOcr(preparedPath);
    return {
      ok: true,
      text: ocr.text || '',
      engine: 'windows',
      ocrOk: !!ocr.ok,
      ocrError: ocr.error || '',
      aiOk: false,
      aiError: aiResult ? aiResult.error : (aiSettings.enabled === false ? '本地 AI 识别已关闭' : ''),
      file: stored,
      url
    };
  } catch (err) {
    return { ok: false, error: err.message };
  } finally {
    if (tempPath && tempPath !== filePath) {
      try { fs.unlinkSync(tempPath); } catch (err) { /* ignore */ }
    }
  }
});

ipcMain.handle('export:json', async (event, payload) => {
  const result = await saveDialog(event, {
    title: '导出 JSON 完整备份',
    defaultPath: path.join(EXPORT_DIR, payload.defaultName || '错题本备份.json'),
    filters: [{ name: 'JSON', extensions: ['json'] }]
  });
  if (result.canceled || !result.filePath) return { ok: false, canceled: true };
  try {
    fs.writeFileSync(result.filePath, payload.content, 'utf8');
    return { ok: true, path: result.filePath };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('export:markdown', async (event, payload) => {
  const result = await saveDialog(event, {
    title: '导出 Markdown',
    defaultPath: path.join(EXPORT_DIR, payload.defaultName || '错题本.md'),
    filters: [{ name: 'Markdown', extensions: ['md'] }]
  });
  if (result.canceled || !result.filePath) return { ok: false, canceled: true };
  try {
    fs.writeFileSync(result.filePath, payload.content, 'utf8');
    return { ok: true, path: result.filePath };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('export:pdf', async (event, payload) => {
  try {
    return await makePdf(event, payload.html, payload.defaultName);
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('export:print', (event, payload) => {
  try {
    return openPrintWindow(event, payload.html);
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('backup:now', () => {
  try {
    const name = backupNow('manual');
    return { ok: true, name };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('backup:list', () => listBackupFiles());

ipcMain.handle('backup:restore', async (event) => {
  const result = await dialog.showOpenDialog(winFrom(event), {
    title: '选择备份文件',
    defaultPath: BACKUP_DIR,
    properties: ['openFile'],
    filters: [{ name: 'JSON 备份', extensions: ['json'] }]
  });
  if (result.canceled || !result.filePaths.length) return { ok: false, canceled: true };
  try {
    const raw = readJson(result.filePaths[0], null);
    if (!raw || !raw.books) return { ok: false, error: '备份文件格式不正确' };
    backupNow('manual');
    const saved = saveAll({ settings: raw.settings || {}, books: raw.books });
    return { ok: true, ...saved };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('shell:data-folder', () => {
  ensureDirs();
  shell.openPath(DATA_DIR);
  return { ok: true };
});

ipcMain.handle('shell:backup-folder', () => {
  ensureDirs();
  shell.openPath(BACKUP_DIR);
  return { ok: true };
});

ipcMain.handle('app:version', () => app.getVersion());

ipcMain.handle('app:html-doc', (event, payload) => {
  return htmlDocument(payload.body, payload.title || '错题本', payload.css || '');
});

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    ensureDirs();
    try { backupNow('auto'); } catch (err) { /* ignore */ }
    syncServer = createSyncServer({
      dataDir: DATA_DIR,
      imagesDir: IMAGES_DIR,
      port: 8787,
      ocrRemote: recognizeForPhone,
      onRemoteUpdate: (payload) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('sync:remote-update', payload);
        }
      },
      onLog: (...args) => {
        console.log('[sync]', ...args);
        debugLog('[sync]', ...args);
      }
    });
    syncServer.listen(8787);
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
    setTimeout(() => {
      try {
        const settings = mergeSettings(readJson(SETTINGS_FILE, {}));
        if (!settings.localAI || settings.localAI.enabled !== false) ensureOllamaServer().catch(() => {});
      } catch (err) { /* ignore */ }
    }, 2500);
  });

  app.on('before-quit', () => {
    stopOllamaServer();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
