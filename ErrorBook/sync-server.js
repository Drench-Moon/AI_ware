// 电脑端同步服务：账号登录 + 每个账号独立数据 + 手机图片/OCR 代理
// 只在本机运行，手机通过局域网 / ZeroTier 虚拟 IP 访问。
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');

const TOKEN_DAYS = 30;
const MAX_BODY = 80 * 1024 * 1024; // 带图片的整包数据可能较大

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    return fallback;
  }
}

function writeJsonAtomic(file, value) {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), salt, 64).toString('hex');
}

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function base64url(value) {
  return Buffer.from(value).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function passwordIssue(password) {
  const value = String(password || '');
  if (value.length < 8) return '密码至少 8 位';
  if (!/[a-z]/.test(value)) return '密码需要至少一个小写英文字母';
  if (!/[A-Z]/.test(value)) return '密码需要至少一个大写英文字母';
  if (!/[0-9]/.test(value)) return '密码需要至少一个数字';
  return '';
}

function emptyData() {
  return {
    settings: {},
    books: {
      gs: { id: 'gs', name: '高数错题集', short: '高数', questions: [], meas: [] },
      xd: { id: 'xd', name: '线代错题集', short: '线代', questions: [], meas: [] }
    },
    trash: []
  };
}

function lanAddresses() {
  const out = [];
  const interfaces = os.networkInterfaces();
  Object.keys(interfaces).forEach((name) => {
    // 跳过 VMware / VirtualBox / Hyper-V 等虚拟网卡，只保留手机真的能访问的地址
    if (/vmware|virtualbox|hyper-v|vethernet|wsl|loopback|bluetooth|docker/i.test(name)) return;
    (interfaces[name] || []).forEach((item) => {
      if (!item || item.family !== 'IPv4' || item.internal) return;
      if (/^169\.254\./.test(item.address)) return;
      out.push({ name, address: item.address, priority: /zerotier/i.test(name) ? 0 : /wi-?fi|wlan|ethernet|以太网/i.test(name) ? 1 : 2 });
    });
  });
  out.sort((a, b) => a.priority - b.priority);
  return out;
}

function createSyncServer(options) {
  const dataDir = options.dataDir;
  const imagesDir = options.imagesDir;
  const conflictsDir = path.join(dataDir, 'conflicts');
  const accountsDir = path.join(dataDir, 'accounts');
  const accountBackupsDir = path.join(accountsDir, 'backups');
  const authFile = path.join(dataDir, 'auth.json');
  const ocrRemote = options.ocrRemote || null;
  const onRemoteUpdate = options.onRemoteUpdate || (() => {});
  const onLog = options.onLog || (() => {});
  let port = Number(options.port) || 8787;
  let server = null;

  function authState() {
    let auth = readJson(authFile, null);
    if (!auth || typeof auth !== 'object') {
      auth = {
        version: 1,
        secret: crypto.randomBytes(32).toString('hex'),
        inviteCode: String(crypto.randomInt(100000, 999999)),
        users: [],
        createdAt: new Date().toISOString()
      };
      ensureDir(dataDir);
      writeJsonAtomic(authFile, auth);
    }
    if (!Array.isArray(auth.users)) auth.users = [];
    if (!auth.secret) auth.secret = crypto.randomBytes(32).toString('hex');
    if (!auth.inviteCode) auth.inviteCode = String(crypto.randomInt(100000, 999999));
    return auth;
  }

  function saveAuth(auth) {
    writeJsonAtomic(authFile, auth);
  }

  function makeToken(auth, user) {
    const payload = base64url(JSON.stringify({
      u: user.username,
      v: Number(user.tokenVersion) || 0,
      e: Date.now() + TOKEN_DAYS * 24 * 60 * 60 * 1000
    }));
    const sig = crypto.createHmac('sha256', auth.secret).update(payload).digest('hex');
    return `${payload}.${sig}`;
  }

  function verifyToken(auth, token) {
    const raw = String(token || '').trim();
    const dot = raw.lastIndexOf('.');
    if (dot <= 0) return null;
    const payload = raw.slice(0, dot);
    const sig = raw.slice(dot + 1);
    const expected = crypto.createHmac('sha256', auth.secret).update(payload).digest('hex');
    if (!safeEqual(sig, expected)) return null;
    let parsed = null;
    try {
      parsed = JSON.parse(Buffer.from(payload.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
    } catch (err) {
      return null;
    }
    if (!parsed || !parsed.u || !parsed.e || Date.now() > Number(parsed.e)) return null;
    const user = auth.users.find((item) => item.username.toLowerCase() === String(parsed.u).toLowerCase());
    if (!user) return null;
    if ((Number(parsed.v) || 0) !== (Number(user.tokenVersion) || 0)) return null;
    return user;
  }

  function accountKey(username) {
    return crypto.createHash('sha1').update(String(username).toLowerCase()).digest('hex');
  }

  function accountFile(username) {
    return path.join(accountsDir, `${accountKey(username)}.json`);
  }

  function readAccount(username) {
    const raw = readJson(accountFile(username), null);
    if (!raw || typeof raw !== 'object') {
      return { revision: 0, updatedAt: null, data: emptyData() };
    }
    return {
      revision: Number(raw.revision) || 0,
      updatedAt: raw.updatedAt || null,
      data: raw.data && typeof raw.data === 'object' ? raw.data : emptyData()
    };
  }

  function backupAccount(username, raw) {
    try {
      ensureDir(accountBackupsDir);
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const name = `${accountKey(username)}-${stamp}.json`;
      fs.writeFileSync(path.join(accountBackupsDir, name), JSON.stringify(raw, null, 2), 'utf8');
      const files = fs.readdirSync(accountBackupsDir).filter((item) => item.endsWith('.json')).sort();
      files.slice(0, Math.max(0, files.length - 30)).forEach((item) => {
        try { fs.unlinkSync(path.join(accountBackupsDir, item)); } catch (err) { /* ignore */ }
      });
    } catch (err) { /* 备份失败不阻塞同步 */ }
  }

  function writeAccount(username, data) {
    ensureDir(accountsDir);
    const previous = readJson(accountFile(username), null);
    if (previous) backupAccount(username, previous);
    const revision = (Number(previous && previous.revision) || 0) + 1;
    const updatedAt = new Date().toISOString();
    writeJsonAtomic(accountFile(username), {
      version: 1,
      username,
      revision,
      updatedAt,
      data
    });
    return { revision, updatedAt };
  }

  function send(res, status, payload) {
    const body = Buffer.from(JSON.stringify(payload), 'utf8');
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': body.length,
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Client-Id',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS'
    });
    res.end(body);
  }

  function readBody(req) {
    return new Promise((resolve, reject) => {
      let size = 0;
      const chunks = [];
      req.on('data', (chunk) => {
        size += chunk.length;
        if (size > MAX_BODY) {
          reject(Object.assign(new Error('上传数据太大（超过 80MB）'), { status: 413 }));
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => {
        if (!chunks.length) {
          resolve({});
          return;
        }
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
        } catch (err) {
          reject(Object.assign(new Error('请求内容不是合法 JSON'), { status: 400 }));
        }
      });
      req.on('error', reject);
    });
  }

  function requireUser(req, res, auth) {
    const header = String(req.headers.authorization || '');
    const token = /^Bearer\s+(.+)$/i.exec(header);
    const user = token ? verifyToken(auth, token[1]) : null;
    if (!user) {
      send(res, 401, { ok: false, error: '登录已过期，请重新登录', needLogin: true });
      return null;
    }
    return user;
  }

  function serveMedia(req, res, pathname) {
    let name = decodeURIComponent(pathname.replace(/^\/media\/?/, ''));
    name = name.replace(/^images\//, '');
    if (!name || name.includes('..') || name.includes('/') || name.includes('\\')) {
      send(res, 404, { ok: false, error: '图片不存在' });
      return;
    }
    const file = path.join(imagesDir, name);
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
      send(res, 404, { ok: false, error: '图片不存在' });
      return;
    }
    const ext = path.extname(file).toLowerCase();
    const type = {
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.webp': 'image/webp',
      '.gif': 'image/gif',
      '.bmp': 'image/bmp'
    }[ext] || 'application/octet-stream';
    const stat = fs.statSync(file);
    res.writeHead(200, {
      'Content-Type': type,
      'Content-Length': stat.size,
      'Cache-Control': 'public, max-age=86400',
      'Access-Control-Allow-Origin': '*'
    });
    fs.createReadStream(file).pipe(res);
  }

  async function handle(req, res) {
    const url = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`);
    const pathname = url.pathname;
    const method = req.method || 'GET';

    if (method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Client-Id',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
        'Access-Control-Max-Age': '86400'
      });
      res.end();
      return;
    }

    if (method === 'GET' && pathname.startsWith('/media/')) {
      serveMedia(req, res, pathname);
      return;
    }

    if (method === 'GET' && (pathname === '/api/status' || pathname === '/api/ping')) {
      const auth = authState();
      const remote = String(req.socket.remoteAddress || '');
      const isLocal = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
      send(res, 200, {
        ok: true,
        api: 1,
        initialized: auth.users.length > 0,
        users: auth.users.length,
        inviteCode: isLocal ? auth.inviteCode : '',
        addresses: lanAddresses(),
        port,
        ocr: !!ocrRemote,
        serverTime: Date.now()
      });
      return;
    }

    if (method === 'POST' && pathname === '/api/register') {
      const body = await readBody(req);
      const username = String(body.username || '').trim().replace(/\s+/g, ' ');
      const password = String(body.password || '');
      const inviteCode = String(body.inviteCode || '').trim();
      const auth = authState();
      if (auth.users.length && inviteCode !== auth.inviteCode) {
        send(res, 403, { ok: false, error: '邀请码不正确。仅首次创建账号可免邀请码。' });
        return;
      }
      if (!/^[\w\u4e00-\u9fff.\- ]{2,24}$/.test(username)) {
        send(res, 400, { ok: false, error: '用户名需 2–24 位，可用中文、字母、数字、空格、下划线、点或短横线' });
        return;
      }
      const issue = passwordIssue(password);
      if (issue) {
        send(res, 400, { ok: false, error: issue });
        return;
      }
      if (auth.users.some((user) => user.username.toLowerCase() === username.toLowerCase())) {
        send(res, 409, { ok: false, error: '这个用户名已经存在' });
        return;
      }
      const salt = crypto.randomBytes(16).toString('hex');
      const newUser = {
        username,
        salt,
        hash: hashPassword(password, salt),
        tokenVersion: 0,
        createdAt: new Date().toISOString()
      };
      auth.users.push(newUser);
      saveAuth(auth);
      const account = readAccount(username);
      send(res, 200, {
        ok: true,
        token: makeToken(auth, newUser),
        username,
        revision: account.revision,
        updatedAt: account.updatedAt
      });
      return;
    }

    if (method === 'POST' && pathname === '/api/login') {
      const body = await readBody(req);
      const username = String(body.username || '').trim();
      const password = String(body.password || '');
      const auth = authState();
      const user = auth.users.find((item) => item.username.toLowerCase() === username.toLowerCase());
      if (!user || !safeEqual(hashPassword(password, user.salt), user.hash)) {
        send(res, 401, { ok: false, error: '用户名或密码不正确' });
        return;
      }
      const account = readAccount(user.username);
      send(res, 200, {
        ok: true,
        token: makeToken(auth, user),
        username: user.username,
        revision: account.revision,
        updatedAt: account.updatedAt
      });
      return;
    }

    if (pathname === '/api/data') {
      const auth = authState();
      const user = requireUser(req, res, auth);
      if (!user) return;
      if (method === 'GET') {
        const account = readAccount(user.username);
        send(res, 200, {
          ok: true,
          username: user.username,
          legacy: user.tokenVersion == null,
          revision: account.revision,
          updatedAt: account.updatedAt,
          data: account.data
        });
        return;
      }
      if (method === 'PUT') {
        const body = await readBody(req);
        const incoming = body.data;
        if (!incoming || typeof incoming !== 'object' || !incoming.books) {
          send(res, 400, { ok: false, error: '同步数据格式不正确' });
          return;
        }
        const account = readAccount(user.username);
        const baseRevision = Number(body.baseRevision);
        const force = !!body.force;
        if (!force && baseRevision !== account.revision) {
          send(res, 409, {
            ok: false,
            conflict: true,
            error: '这个账号在另一台设备上已有更新的数据',
            revision: account.revision,
            updatedAt: account.updatedAt,
            data: account.data
          });
          return;
        }
        const saved = writeAccount(user.username, incoming);
        try {
          onRemoteUpdate({
            username: user.username,
            data: incoming,
            revision: saved.revision,
            updatedAt: saved.updatedAt,
            clientId: String(req.headers['x-client-id'] || '')
          });
        } catch (err) { /* ignore */ }
        send(res, 200, { ok: true, revision: saved.revision, updatedAt: saved.updatedAt });
        return;
      }
    }

    if (method === 'POST' && pathname === '/api/backup') {
      const auth = authState();
      const user = requireUser(req, res, auth);
      if (!user) return;
      const body = await readBody(req);
      if (!body.data) {
        send(res, 400, { ok: false, error: '没有要备份的数据' });
        return;
      }
      ensureDir(conflictsDir);
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const name = `${accountKey(user.username)}-${stamp}.json`;
      fs.writeFileSync(path.join(conflictsDir, name), JSON.stringify(body.data, null, 2), 'utf8');
      send(res, 200, { ok: true, name });
      return;
    }

    if (method === 'POST' && pathname === '/api/ocr') {
      const auth = authState();
      const user = requireUser(req, res, auth);
      if (!user) return;
      if (!ocrRemote) {
        send(res, 200, { ok: false, error: '电脑端没有可用的识别服务' });
        return;
      }
      const body = await readBody(req);
      const dataUrl = String(body.dataUrl || '');
      const match = /^data:(image\/(?:png|jpe?g|webp|bmp));base64,(.+)$/i.exec(dataUrl);
      if (!match) {
        send(res, 400, { ok: false, error: '图片格式不支持' });
        return;
      }
      const buffer = Buffer.from(match[2], 'base64');
      if (!buffer.length) {
        send(res, 400, { ok: false, error: '图片内容为空' });
        return;
      }
      if (buffer.length > 20 * 1024 * 1024) {
        send(res, 413, { ok: false, error: '图片太大（超过 20MB）' });
        return;
      }
      try {
        const result = await ocrRemote({ buffer, mime: match[1], mode: body.mode || 'photo' });
        send(res, 200, result);
      } catch (err) {
        send(res, 200, { ok: false, error: err.message || '识别失败' });
      }
      return;
    }

    send(res, 404, { ok: false, error: '接口不存在' });
  }

  server = http.createServer((req, res) => {
    handle(req, res).catch((err) => {
      send(res, err.status || 500, { ok: false, error: err.message || '服务器错误' });
    });
  });

  server.on('error', (err) => {
    if (err && err.code === 'EADDRINUSE') {
      onLog(`端口 ${port} 被占用，手机将无法同步`);
    } else {
      onLog('同步服务启动失败', err && err.message);
    }
  });

  function listen(targetPort) {
    return new Promise((resolve) => {
      port = Number(targetPort) || 8787;
      const onError = (err) => {
        server.removeListener('listening', onListening);
        if (err && err.code === 'EADDRINUSE' && port < 8797) {
          listen(port + 1).then(resolve);
          return;
        }
        onLog('同步服务端口绑定失败', err && err.message);
        resolve(false);
      };
      const onListening = () => {
        server.removeListener('error', onError);
        server.on('error', (err) => onLog('同步服务错误', err && err.message));
        onLog(`同步服务已启动：http://0.0.0.0:${port}`);
        resolve(true);
      };
      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(port, '0.0.0.0');
    });
  }

  return {
    listen,
    port: () => port,
    isRunning: () => !!(server && server.listening),
    info() {
      const auth = authState();
      return {
        running: !!(server && server.listening),
        port,
        addresses: lanAddresses(),
        initialized: auth.users.length > 0,
        users: auth.users.length,
        inviteCode: auth.inviteCode
      };
    }
  };
}

module.exports = { createSyncServer };
