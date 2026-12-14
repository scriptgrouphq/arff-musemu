// Museum server (no dependencies): static files + local admin auth + music library.
//   npm start            → http://localhost:8080
// Admin credentials live ONLY in a local .env file (never committed). See .env.example and tools/set-admin.js.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = __dirname;

/* ── .env (tiny parser; real env vars win) ── */
try {
  for (const line of fs.readFileSync(path.join(root, '.env'), 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, '$2');
  }
} catch {}
const ADMINS = [];
// one admin from ADMIN_EMAIL / ADMIN_PASSWORD_HASH; more via ADMIN_2_EMAIL / ADMIN_2_PASSWORD_HASH …
for (let i = 1; i <= 9; i++) {
  const sfx = i === 1 ? '' : '_' + i;
  const email = process.env['ADMIN' + sfx + '_EMAIL'], hash = process.env['ADMIN' + sfx + '_PASSWORD_HASH'];
  if (email && hash) ADMINS.push({ email: email.trim().toLowerCase(), hash });
}
const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

let port = +process.env.PORT || 8080;
const fixed = !!process.env.PORT;
const types = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json; charset=utf-8', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.webp':'image/webp', '.avif':'image/avif', '.md':'text/markdown; charset=utf-8', '.woff2':'font/woff2', '.woff':'font/woff', '.ttf':'font/ttf', '.otf':'font/otf', '.txt':'text/plain; charset=utf-8', '.mp3':'audio/mpeg' };

/* what must never be served */
const HIDDEN = [/^\/\./, /^\/server\.js$/, /^\/package(-lock)?\.json$/, /^\/node_modules\//, /^\/tools\//, /^\/docs\/research\/[^/]+\/ocr\//, /^\/legacy\//];

/* ── password check (scrypt$N$salt$hash) ── */
function verify(password, stored) {
  const [alg, N, salt, hash] = String(stored).split('$');
  if (alg !== 'scrypt' || !N || !salt || !hash) return false;
  try {
    const want = Buffer.from(hash, 'hex');
    const got = crypto.scryptSync(String(password), Buffer.from(salt, 'hex'), want.length, { N: +N, r: 8, p: 1, maxmem: 128 * 1024 * 1024 });
    return got.length === want.length && crypto.timingSafeEqual(got, want);
  } catch { return false; }
}

/* ── sessions (in memory, 8 h) ── */
const sessions = new Map();
const sign = (t) => crypto.createHmac('sha256', SECRET).update(t).digest('hex').slice(0, 32);
function newSession(email) {
  const t = crypto.randomBytes(24).toString('hex');
  sessions.set(t, { email, exp: Date.now() + 8 * 3600e3 });
  return t + '.' + sign(t);
}
function sessionOf(req) {
  const m = /(?:^|;\s*)arf_sid=([a-f0-9]+)\.([a-f0-9]+)/.exec(req.headers.cookie || '');
  if (!m || sign(m[1]) !== m[2]) return null;
  const s = sessions.get(m[1]);
  if (!s || s.exp < Date.now()) { sessions.delete(m[1]); return null; }
  return { token: m[1], ...s };
}
const secureReq = (req) => req.headers['x-forwarded-proto'] === 'https';
const cookie = (req, v, maxAge) => `arf_sid=${v}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secureReq(req) ? '; Secure' : ''}`;

/* ── brute-force limiter: 6 failures / 10 min / IP ── */
const fails = new Map();
const ipOf = (req) => (req.socket.remoteAddress || '?');
function tooMany(ip) { const f = fails.get(ip); return f && f.n >= 6 && Date.now() - f.t < 600e3; }
function noteFail(ip) { const f = fails.get(ip); fails.set(ip, f && Date.now() - f.t < 600e3 ? { n: f.n + 1, t: Date.now() } : { n: 1, t: Date.now() }); }

const SEC = {
  'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};
function send(res, code, body, extra = {}) {
  const isObj = body && typeof body === 'object' && !Buffer.isBuffer(body);
  res.writeHead(code, { ...SEC, 'Cache-Control': 'no-store', ...(isObj ? { 'Content-Type': 'application/json; charset=utf-8' } : {}), ...extra });
  res.end(isObj ? JSON.stringify(body) : body);
}
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []; let n = 0;
    req.on('data', (c) => { n += c.length; if (n > limit) { reject(new Error('too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

/* ── music library (music.json + assets/music/*.mp3) ── */
const MUSIC_JSON = path.join(root, 'music.json'), MUSIC_DIR = path.join(root, 'assets', 'music');
const readMusic = () => { try { return JSON.parse(fs.readFileSync(MUSIC_JSON, 'utf8')); } catch { return []; } };
const writeMusic = (a) => fs.writeFileSync(MUSIC_JSON, JSON.stringify(a, null, 1));
const looksMp3 = (b) => b.length > 4 && ((b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0));
const clean = (v, n) => String(v || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);

async function api(req, res, p) {
  const sess = sessionOf(req);
  const admin = !!sess;
  const mutating = req.method !== 'GET' && req.method !== 'HEAD';
  if (mutating && req.headers['x-requested-with'] !== 'arf') return send(res, 403, { error: 'forbidden' });

  if (p === '/api/me') return send(res, 200, { admin, email: admin ? sess.email : null, authEnabled: ADMINS.length > 0 });

  if (p === '/api/login' && req.method === 'POST') {
    const ip = ipOf(req);
    if (tooMany(ip)) return send(res, 429, { error: 'too_many' });
    let b = {};
    try { b = JSON.parse((await readBody(req, 4096)).toString() || '{}'); } catch { return send(res, 400, { error: 'bad' }); }
    const email = clean(b.email, 200).toLowerCase();
    const a = ADMINS.find((x) => x.email === email);
    // always run one scrypt so timing does not reveal whether the e-mail exists
    const ok = verify(String(b.password || ''), a ? a.hash : 'scrypt$16384$00$00');
    if (!a || !ok) { noteFail(ip); return send(res, 401, { error: 'invalid' }); }
    fails.delete(ip);
    return send(res, 200, { admin: true, email }, { 'Set-Cookie': cookie(req, newSession(email), 8 * 3600) });
  }
  if (p === '/api/logout' && req.method === 'POST') {
    if (sess) sessions.delete(sess.token);
    return send(res, 200, { admin: false }, { 'Set-Cookie': cookie(req, '', 0) });
  }

  if (p === '/api/music' && req.method === 'GET') return send(res, 200, readMusic());
  if (p === '/api/music' && req.method === 'POST') {
    if (!admin) return send(res, 401, { error: 'auth' });
    let buf;
    try { buf = await readBody(req, 40 * 1024 * 1024); } catch { return send(res, 413, { error: 'too_large' }); }
    if (!looksMp3(buf)) return send(res, 415, { error: 'not_mp3' });
    let meta = {};
    try { meta = JSON.parse(Buffer.from(String(req.headers['x-meta'] || ''), 'base64').toString('utf8') || '{}'); } catch {}
    const title = clean(meta.title, 140);
    if (!title) return send(res, 400, { error: 'title' });
    const id = 'm' + Date.now().toString(36) + crypto.randomBytes(2).toString('hex');
    fs.mkdirSync(MUSIC_DIR, { recursive: true });
    fs.writeFileSync(path.join(MUSIC_DIR, id + '.mp3'), buf);
    const rec = { id, title, cat: clean(meta.cat, 60) || 'Այլ', author: clean(meta.author, 100), composer: clean(meta.composer, 100), year: clean(meta.year, 10), desc: clean(meta.desc, 300), lyrics: String(meta.lyrics || '').slice(0, 20000), audio: 'assets/music/' + id + '.mp3', server: 1 };
    const all = readMusic(); all.push(rec); writeMusic(all);
    return send(res, 200, rec);
  }
  const del = /^\/api\/music\/(m[a-z0-9]+)$/.exec(p);
  if (del && req.method === 'DELETE') {
    if (!admin) return send(res, 401, { error: 'auth' });
    const all = readMusic(), i = all.findIndex((x) => x.id === del[1]);
    if (i < 0) return send(res, 404, { error: 'none' });
    const [r] = all.splice(i, 1); writeMusic(all);
    try { fs.unlinkSync(path.join(MUSIC_DIR, path.basename(r.audio))); } catch {}
    return send(res, 200, { ok: true });
  }
  return send(res, 404, { error: 'none' });
}

const server = http.createServer(async (req, res) => {
  let p;
  try { p = decodeURIComponent(req.url.split('?')[0]); } catch { return send(res, 400, 'Bad request'); }
  try {
    if (p.startsWith('/api/')) return await api(req, res, p);
  } catch (e) { return send(res, 500, { error: 'server' }); }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, path.normalize(p));
  if (f !== root && !f.startsWith(root + path.sep)) return send(res, 403, 'Forbidden');
  if (HIDDEN.some((r) => r.test('/' + path.relative(root, f).split(path.sep).join('/')))) return send(res, 404, 'Not found');
  fs.stat(f, (e, s) => {
    if (e || !s.isFile()) return send(res, 404, 'Not found');
    const type = types[path.extname(f).toLowerCase()] || 'application/octet-stream';
    const head = { ...SEC, 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': /\.(json|html|js|css)$/.test(f) ? 'no-cache' : 'public, max-age=3600' };
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (m && (m[1] || m[2])) {
      let a = m[1] ? +m[1] : Math.max(0, s.size - +m[2]), b = m[2] && m[1] ? Math.min(+m[2], s.size - 1) : s.size - 1;
      if (a > b || a >= s.size) { res.writeHead(416, { 'Content-Range': `bytes */${s.size}` }); return res.end(); }
      res.writeHead(206, { ...head, 'Content-Range': `bytes ${a}-${b}/${s.size}`, 'Content-Length': b - a + 1 });
      return fs.createReadStream(f, { start: a, end: b }).pipe(res);
    }
    res.writeHead(200, { ...head, 'Content-Length': s.size });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(f).pipe(res);
  });
});
server.on('error', (e) => {
  if (e.code === 'EADDRINUSE' && !fixed && port < 8100) { console.log(`Port ${port} is busy, trying ${port + 1}…`); server.listen(++port); }
  else { console.error(e.message); process.exit(1); }
});
server.on('listening', () => console.log(`ARF museum running at http://localhost:${port}  (admin login: ${ADMINS.length ? 'enabled' : 'DISABLED – run: npm run set-admin'})`));
server.listen(port);
