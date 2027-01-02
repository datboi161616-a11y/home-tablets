import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(process.argv[2]);
const PAGE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'page.html');
const file = (name) => path.join(ROOT, name);
const read = (name) => { try { return JSON.parse(fs.readFileSync(file(name), 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };
const write = (name, data) => {
  fs.writeFileSync(file(`${name}.new`), JSON.stringify(data, null, 2), { mode: 0o600 });
  fs.renameSync(file(`${name}.new`), file(name));
};
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const scrypt = (password, salt) => crypto.scryptSync(password, salt, 32).toString('hex');

if (process.argv[3] === 'password') {
  const password = fs.readFileSync(0, 'utf8').replace(/\r?\n$/, '');
  if (password.length < 8) { console.error('Use at least 8 characters.'); process.exit(1); }
  const salt = crypto.randomBytes(16).toString('hex');
  write('password.json', { salt, hash: scrypt(password, salt) });
  process.exit(0);
}

const NEW_MS = 60 * 60 * 1000;
const MAX_NEW = 20;
const MAX_TRIES = 10;
const TRIES_MS = 15 * 60 * 1000;

const tablets = new Map(Object.entries(read('tablets.json') || {}));
const save = () => write('tablets.json', Object.fromEntries(tablets));
const forgetOld = () => {
  for (const [id, t] of tablets) if (!t.name && Date.now() - t.seen > NEW_MS) tablets.delete(id);
};

function checkIn(req) {
  const id = String(req.headers['x-tablet'] || ''), key = String(req.headers['x-key'] || '');
  if (!/^[0-9a-f]{16}$/.test(id) || !/^[0-9a-f]{48}$/.test(key)) return 400;
  const hash = crypto.createHash('sha256').update(key).digest('hex');
  forgetOld();
  const known = tablets.get(id);
  if (known && !same(known.key, hash)) return 403;
  if (!known && [...tablets.values()].filter((t) => !t.name).length >= MAX_NEW) return 429;
  tablets.set(id, { name: '', key: hash, ...known, seen: Date.now() });
  save();
  return 204;
}

const session = (p) => crypto.createHmac('sha256', p.hash).update('tablets page').digest('hex');
const signedIn = (req) => {
  const p = read('password.json');
  const got = /(?:^|; )s=([0-9a-f]{64})(?:;|$)/.exec(req.headers.cookie || '');
  return !!(p && got && same(got[1], session(p)));
};

const tries = new Map();
function signIn(req, res, password) {
  const from = req.socket.remoteAddress;
  for (const [k, t] of tries) if (Date.now() - t.first > TRIES_MS) tries.delete(k);
  const t = tries.get(from) || { first: Date.now(), count: 0 };
  if (t.count >= MAX_TRIES) return send(res, 429);
  const p = read('password.json');
  if (!p || !same(scrypt(String(password), p.salt), p.hash)) {
    tries.set(from, { ...t, count: t.count + 1 });
    return send(res, 403);
  }
  tries.delete(from);
  send(res, 204, null, { 'Set-Cookie': `s=${session(p)}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Strict` });
}

function send(res, status, body, headers) {
  res.writeHead(status, { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...(body && { 'Content-Type': 'application/json' }), ...headers });
  res.end(body ? JSON.stringify(body) : undefined);
}

async function bodyOf(req) {
  let text = '';
  for await (const c of req) { text += c; if (text.length > 2000) throw new Error('too long'); }
  return JSON.parse(text);
}

async function answer(req, res) {
  const what = `${req.method} ${req.url}`;
  if (what === 'GET /') {
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; img-src data:",
    });
    return res.end(fs.readFileSync(PAGE));
  }
  if (what === 'POST /checkin') return send(res, checkIn(req));
  if (what === 'POST /signin') return signIn(req, res, (await bodyOf(req)).password);
  if (!signedIn(req)) return send(res, 401);
  if (what === 'GET /tablets') {
    forgetOld();
    return send(res, 200, { now: Date.now(), tablets: [...tablets].map(([id, t]) => ({ id, name: t.name, seen: t.seen })) });
  }
  if (what === 'POST /name') {
    const { id, name } = await bodyOf(req);
    const t = tablets.get(id);
    if (!t) return send(res, 404);
    t.name = String(name).trim().slice(0, 30);
    save();
    return send(res, 204);
  }
  send(res, 404);
}

const handler = (req, res) => answer(req, res).catch(() => { if (!res.headersSent) send(res, 400); else res.destroy(); });
const port = Number(process.argv[3]);
const server = fs.existsSync(file('tls.crt'))
  ? https.createServer({ cert: fs.readFileSync(file('tls.crt')), key: fs.readFileSync(file('tls.key')) }, handler)
  : http.createServer(handler);
server.listen(port, () => console.log(`Listening on ${server.address().port}`));
