// Security camera server: takes clips from the tablets, keeps them on disk, shows them in a
// browser. Node only, nothing to install.
//
//   node server.mjs <folder> <port>      (install.sh sets it up on the Lightsail server)
//
// The folder gets a config.json on the first start: `viewPassword` (for the web page) and
// `minFreeGB`. When the disk has less free than that, the oldest clips are deleted.
// tablets.json holds the tablets allowed on the web page. With tls.crt and tls.key in the folder it serves https to
// everyone; without them only this computer can reach it.
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { adminHub } from './admin.mjs';

if (!process.argv[3]) { console.error('node server.mjs <folder> <port>'); process.exit(1); }
const ROOT = path.resolve(process.argv[2]);
const PORT = Number(process.argv[3]);
const PAGE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'viewer.html');
const MAX_CLIP = 200 * 1024 * 1024;

const DEVICE = /^[\w-]{1,40}$/;
const CAMERA = /^(front|back)$/;
const DAY = /^\d{4}-\d\d-\d\d$/;
const CLIP = /^\d{13}\.mp4$/;

fs.mkdirSync(ROOT, { recursive: true });
const configFile = path.join(ROOT, 'config.json');
if (!fs.existsSync(configFile)) {
  const key = () => crypto.randomBytes(12).toString('base64url');
  fs.writeFileSync(configFile, JSON.stringify({ viewPassword: key(), minFreeGB: 15 }, null, 2), { mode: 0o600 });
}
const config = JSON.parse(fs.readFileSync(configFile, 'utf8'));
const tls = fs.existsSync(path.join(ROOT, 'tls.crt'))
  ? { cert: fs.readFileSync(path.join(ROOT, 'tls.crt')), key: fs.readFileSync(path.join(ROOT, 'tls.key')) } : null;
const session = crypto.createHmac('sha256', config.viewPassword).update('viewer').digest('hex');
const admin = adminHub(ROOT); // tablet admin / monitoring hub: serves /admin, /ws/admin, /ws/device

const hash = (s) => crypto.createHash('sha256').update(String(s)).digest();
const same = (a, b) => crypto.timingSafeEqual(hash(a), hash(b));
const dayOf = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const list = async (dir, pattern) => (await fsp.readdir(dir).catch(() => [])).filter((n) => pattern.test(n)).sort();

function send(res, status, body, headers = {}) {
  const json = typeof body !== 'string';
  res.writeHead(status, { 'Content-Type': json ? 'application/json' : 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(json ? JSON.stringify(body) : body);
}

// ---- Which tablets may send ----
// Every tablet makes its own id and key and shows up by itself (X-Tablet, X-Key). It can do
// nothing until somebody signed in allows it. The signed-in page shows every tablet that is
// waiting (so tablets on mobile data, not just the home Wi-Fi, can be added) — allow only
// those whose id you recognise.
const tabletsFile = path.join(ROOT, 'tablets.json');
const allowed = fs.existsSync(tabletsFile) ? JSON.parse(fs.readFileSync(tabletsFile, 'utf8')) : {}; // id -> { name, key (hashed), which }
const pending = new Map(); // id -> { key (hashed), from, seen }
const WHICH = /^(front|back|off)$/;
const QUAL = /^(low|medium|high)$/;
const from = (req) => req.socket.remoteAddress;
const keep = () => {
  fs.writeFileSync(`${tabletsFile}.new`, JSON.stringify(allowed, null, 2), { mode: 0o600 });
  fs.renameSync(`${tabletsFile}.new`, tabletsFile);
};

/** Who sent this: { tablet } (allowed), { id } (waiting to be allowed) or { bad }. */
function sender(req) {
  const id = String(req.headers['x-tablet'] || ''), key = String(req.headers['x-key'] || '');
  if (!/^[0-9a-f]{16}$/.test(id) || !/^[0-9a-f]{48}$/.test(key)) return { bad: true };
  const known = Object.hasOwn(allowed, id) ? allowed[id] : null;
  const hashed = hash(key).toString('hex');
  if (known) return same(hashed, known.key) ? { tablet: known } : { bad: true };
  for (const [k, p] of pending) if (Date.now() - p.seen > 60000) pending.delete(k);
  const p = pending.get(id);
  if (p ? p.key !== hashed : [...pending.values()].filter((x) => x.from === from(req)).length >= 20 || pending.size >= 1000) return { bad: true };
  pending.set(id, { key: hashed, from: from(req), seen: Date.now() });
  return { id };
}

const waitingNow = () => [...pending].filter(([, p]) => Date.now() - p.seen < 60000).map(([id]) => id);

/** POST /api/tablet/<id or name> { name, which }: allow a waiting tablet, or change an allowed one's name or camera. */
async function setTablet(req, res, who) {
  let body = '';
  for await (const c of req) { body += c; if (body.length > 1000) return send(res, 400, 'too long'); }
  let { name, which, quality } = {};
  try { ({ name, which, quality } = JSON.parse(body)); } catch { return send(res, 400, 'bad request'); }
  if (!WHICH.test(which)) return send(res, 400, 'bad camera');
  if (quality !== undefined && !QUAL.test(quality)) return send(res, 400, 'bad resolution');
  const known = Object.values(allowed).find((t) => t.name === who);
  if (known) {
    if (name !== undefined && name !== who) {
      if (!DEVICE.test(name)) return send(res, 400, 'Use letters, numbers, - and _ for the name.');
      if (Object.values(allowed).some((t) => t.name === name) || fs.existsSync(path.join(ROOT, name))) return send(res, 409, 'There is already a camera with that name.');
      if (fs.existsSync(path.join(ROOT, who))) fs.renameSync(path.join(ROOT, who), path.join(ROOT, name)); // its footage goes along
      known.name = name;
    }
    known.which = which;
    if (quality !== undefined) known.quality = quality;
  } else {
    if (!waitingNow().includes(who)) return send(res, 404, 'That tablet isn’t waiting any more.');
    if (!DEVICE.test(name)) return send(res, 400, 'Use letters, numbers, - and _ for the name.');
    if (Object.values(allowed).some((t) => t.name === name)) return send(res, 409, 'There is already a camera with that name.');
    allowed[who] = { name, key: pending.get(who).key, which, quality: quality || 'low' };
    pending.delete(who);
  }
  keep();
  for (const t of tablets.values()) for (const go of [...t.waiting]) go();
  send(res, 200, 'ok');
}

// PUT /upload/<front|back>/<start, ms>.mp4
async function upload(req, res, [camera, file]) {
  const { tablet: by } = sender(req);
  if (!by) return send(res, 403, 'not allowed');
  const device = by.name;
  if (!CAMERA.test(camera) || !CLIP.test(file)) return send(res, 400, 'bad name');
  const dir = path.join(ROOT, device, camera, dayOf(parseInt(file, 10)));
  await fsp.mkdir(dir, { recursive: true });
  const part = path.join(dir, `${file}.${crypto.randomUUID()}.part`);
  let size = 0;
  const limit = new Transform({
    transform(chunk, _, done) { size += chunk.length; done(size > MAX_CLIP ? new Error('too big') : null, chunk); },
  });
  try {
    await pipeline(req, limit, fs.createWriteStream(part));
    if (!size) throw new Error('empty');
    await fsp.rename(part, path.join(dir, file)); // whole clips only: never a half-sent one
  } catch (err) {
    await fsp.rm(part, { force: true });
    if (!res.headersSent && !res.destroyed) send(res, 400, err.message);
    return;
  }
  send(res, 201, 'ok');
}

/** DELETE /api/tablet/<name>: forget a camera and delete its footage (signed in only). */
async function removeTablet(req, res, who) {
  if (!DEVICE.test(who)) return send(res, 400, 'bad name');
  const ids = Object.entries(allowed).filter(([, t]) => t.name === who).map(([id]) => id);
  if (!ids.length && !fs.existsSync(path.join(ROOT, who))) return send(res, 404, 'no such camera');
  for (const id of ids) delete allowed[id];
  keep();
  await fsp.rm(path.join(ROOT, who), { recursive: true, force: true }); // its footage goes too
  for (const t of tablets.values()) for (const go of [...t.waiting]) go(); // a real tablet's open /wait now hears "not allowed"
  send(res, 200, 'ok');
}

/** DELETE /video/<device>/<camera>/<ms>.mp4: remove one clip (signed in only). */
async function removeClip(req, res, [device, camera, file]) {
  if (!DEVICE.test(device) || !CAMERA.test(camera) || !CLIP.test(file)) return send(res, 400, 'bad name');
  const dir = path.join(ROOT, device, camera, dayOf(parseInt(file, 10)));
  await fsp.rm(path.join(dir, file), { force: true });
  await fsp.rmdir(dir).catch(() => {}); // gone if that was the day's last clip
  send(res, 200, 'ok');
}

async function video(req, res, [device, camera, file]) {
  if (!DEVICE.test(device) || !CAMERA.test(camera) || !CLIP.test(file)) return send(res, 400, 'bad name');
  const full = path.join(ROOT, device, camera, dayOf(parseInt(file, 10)), file);
  const stat = await fsp.stat(full).catch(() => null);
  if (!stat) return send(res, 404, 'not found');
  let start = 0, end = stat.size - 1, status = 200;
  const headers = { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=3600' };
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (range && (range[1] || range[2])) {
    if (range[1]) { start = Number(range[1]); if (range[2]) end = Math.min(end, Number(range[2])); }
    else start = Math.max(0, stat.size - Number(range[2]));
    if (start > end) return send(res, 416, 'bad range', { 'Content-Range': `bytes */${stat.size}` });
    status = 206;
    headers['Content-Range'] = `bytes ${start}-${end}/${stat.size}`;
  }
  headers['Content-Length'] = end - start + 1;
  res.writeHead(status, headers);
  await pipeline(fs.createReadStream(full, { start, end }), res).catch(() => {}); // (the viewer skipped on)
}

async function login(req, res) {
  let body = '';
  for await (const c of req) { body += c; if (body.length > 1000) return send(res, 400, 'too long'); }
  if (!same(body, config.viewPassword)) {
    await new Promise((r) => setTimeout(r, 1000)); // slows down guessing
    return send(res, 403, 'wrong password');
  }
  send(res, 200, 'ok', { 'Set-Cookie': `homecam=${session}; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000${tls ? '; Secure' : ''}` });
}

// ---- Live view ----
// Each tablet keeps one question open (GET /wait?have=<its last answer>): "which camera, and
// does anybody want to watch?" The answer "front,back" means: use the front one, somebody
// watches the back one. When somebody does, it sends pictures (PUT /live/<camera>), which are
// passed on to the viewers; every reply is that same answer, so it stops when nobody looks.
const tablets = new Map(); // name, or the id of one not allowed yet -> { seen, viewers, listeners, waiting }
const tablet = (name) => {
  if (!tablets.has(name)) tablets.set(name, { seen: 0, viewers: [], listeners: [], waiting: new Set() });
  return tablets.get(name);
};
// The answer grows with the app's protocol (X-Cam-Proto): 1 -> "which,watch"; 2 -> adds the
// resolution; 3 -> adds "1"/"0" for whether a viewer is listening, so the tablet sends live sound
// only when somebody will hear it.
const orders = (by, proto) => {
  const t = tablet(by.name);
  const cam = by.which === 'off' ? '' : t.viewers.at(-1)?.camera || ''; // the latest viewer chooses
  if (proto < 2) return `${by.which},${cam}`;
  const base = `${by.which},${cam},${by.quality || 'low'}`;
  if (proto < 3) return base;
  return `${base},${cam && t.listeners.some((l) => l.camera === cam) ? '1' : '0'}`;
};
const protoOf = (req) => parseInt(req.headers['x-cam-proto'], 10) || 1;

async function wait(req, res, have) {
  const proto = protoOf(req);
  const now = () => { const s = sender(req); return s.bad ? '' : s.tablet ? orders(s.tablet, proto) : 'pending'; };
  const s = sender(req);
  if (s.bad) return send(res, 403, 'not allowed');
  const name = s.tablet?.name || s.id, t = tablet(name);
  t.seen = Date.now();
  if (now() === have) {
    await new Promise((done) => {
      const end = () => { clearTimeout(timer); t.waiting.delete(end); done(); };
      const timer = setTimeout(end, 25000);
      t.waiting.add(end);
      res.on('close', end);
    });
    t.seen = Date.now();
  }
  if (!s.tablet && !t.waiting.size) tablets.delete(name);
  if (!res.destroyed) send(res, 200, now());
}

async function picture(req, res, camera) {
  const { tablet: by } = sender(req);
  if (!by) return send(res, 403, 'not allowed');
  if (!CAMERA.test(camera)) return send(res, 400, 'bad name');
  const parts = [];
  let size = 0;
  for await (const c of req) { size += c.length; if (size > 1e6) return send(res, 413, 'too big'); parts.push(c); }
  const t = tablet(by.name);
  t.seen = Date.now();
  for (const v of t.viewers) {
    if (v.camera !== camera || v.res.writableNeedDrain) continue; // (a slow viewer skips pictures)
    v.res.write(Buffer.concat([Buffer.from(`Content-Type: image/jpeg\r\nContent-Length: ${size}\r\n\r\n`), ...parts, Buffer.from('\r\n--next\r\n')]));
  }
  send(res, 200, orders(by, protoOf(req)));
}

function watch(res, [device, camera]) {
  if (!DEVICE.test(device) || !CAMERA.test(camera)) return send(res, 400, 'bad name');
  const t = tablet(device), viewer = { camera, res };
  res.writeHead(200, { 'Content-Type': 'multipart/x-mixed-replace; boundary=next', 'Cache-Control': 'no-store' });
  res.write('--next\r\n');
  t.viewers.push(viewer);
  res.on('close', () => { t.viewers.splice(t.viewers.indexOf(viewer), 1); });
  for (const go of [...t.waiting]) go();
}

/** PUT /live-audio/<camera>: a batch of the tablet's live sound, passed on to anyone listening. */
async function liveAudio(req, res, camera) {
  const { tablet: by } = sender(req);
  if (!by) return send(res, 403, 'not allowed');
  if (!CAMERA.test(camera)) return send(res, 400, 'bad name');
  const parts = [];
  let size = 0;
  for await (const c of req) { size += c.length; if (size > 1e6) return send(res, 413, 'too big'); parts.push(c); }
  const t = tablet(by.name);
  t.seen = Date.now();
  const sound = Buffer.concat(parts);
  for (const l of t.listeners) if (l.camera === camera && !l.res.writableNeedDrain) l.res.write(sound);
  send(res, 200, 'ok');
}

/** GET /live-audio/<device>/<camera>: the raw PCM stream to a listening viewer (signed in only). */
function watchAudio(res, [device, camera]) {
  if (!DEVICE.test(device) || !CAMERA.test(camera)) return send(res, 400, 'bad name');
  const t = tablet(device), listener = { camera, res };
  res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.flushHeaders(); // start the response now, before any sound, so the viewer connects right away
  t.listeners.push(listener);
  const leave = () => { const i = t.listeners.indexOf(listener); if (i >= 0) t.listeners.splice(i, 1); for (const go of [...t.waiting]) go(); };
  res.on('close', leave);
  for (const go of [...t.waiting]) go(); // wake the tablet so it starts (or, on close, stops) sending sound
}

async function cameras() {
  const out = [];
  for (const device of await list(ROOT, DEVICE)) {
    for (const camera of await list(path.join(ROOT, device), CAMERA)) {
      out.push({ device, camera, days: await list(path.join(ROOT, device, camera), DAY) });
    }
  }
  return out;
}

/** The cameras with footage, and both cameras of every allowed tablet. */
async function overview() {
  const out = await cameras();
  const on = (name) => Date.now() - (tablets.get(name)?.seen || 0) < 60000;
  const which = Object.fromEntries(Object.values(allowed).map((t) => [t.name, t.which]));
  const quals = Object.fromEntries(Object.values(allowed).map((t) => [t.name, t.quality || 'low']));
  for (const device of Object.keys(which)) {
    for (const camera of ['front', 'back']) {
      if (!out.some((c) => c.device === device && c.camera === camera)) out.push({ device, camera, days: [] });
    }
  }
  return out.map((c) => ({ ...c, on: on(c.device), which: which[c.device] || 'off', quality: quals[c.device] || 'low' }))
    .sort((a, b) => a.device.localeCompare(b.device) || b.camera.localeCompare(a.camera));
}

const answer = async (req, res) => {
  try {
    if (admin.http(req, res)) return; // /admin, /admin/login
    const url = new URL(req.url, 'http://x');
    const [, what, ...rest] = url.pathname.split('/').map(decodeURIComponent);
    if (req.method === 'PUT' && what === 'upload' && rest.length === 2) return await upload(req, res, rest);
    if (req.method === 'PUT' && what === 'live' && rest.length === 1) return await picture(req, res, rest[0]);
    if (req.method === 'PUT' && what === 'live-audio' && rest.length === 1) return await liveAudio(req, res, rest[0]);
    if (req.method === 'GET' && url.pathname === '/wait') return await wait(req, res, url.searchParams.get('have') || '');
    if (req.method === 'POST' && what === 'login') return await login(req, res);
    if (req.method === 'GET' && url.pathname === '/') return send(res, 200, await fsp.readFile(PAGE, 'utf8'), { 'Content-Type': 'text/html; charset=utf-8' });

    // Everything below shows footage: signed in only.
    const cookie = /(?:^|;\s*)homecam=([^;]*)/.exec(req.headers.cookie || '');
    if (!cookie || !same(cookie[1], session)) return send(res, 401, 'sign in');
    if (req.method === 'POST' && what === 'api' && rest[0] === 'tablet' && rest.length === 2) return await setTablet(req, res, rest[1]);
    if (req.method === 'DELETE' && what === 'api' && rest[0] === 'tablet' && rest.length === 2) return await removeTablet(req, res, rest[1]);
    if (req.method === 'DELETE' && what === 'video' && rest.length === 3) return await removeClip(req, res, rest);
    if (req.method !== 'GET') return send(res, 405, 'no');
    if (url.pathname === '/api/cameras') return send(res, 200, await overview());
    if (url.pathname === '/api/waiting') return send(res, 200, waitingNow());
    if (what === 'api' && rest[0] === 'clips' && rest.length === 4) {
      const [, device, camera, day] = rest;
      if (!DEVICE.test(device) || !CAMERA.test(camera) || !DAY.test(day)) return send(res, 400, 'bad name');
      return send(res, 200, (await list(path.join(ROOT, device, camera, day), CLIP)).map((n) => parseInt(n, 10)));
    }
    if (what === 'live' && rest.length === 2) return watch(res, rest);
    if (what === 'live-audio' && rest.length === 2) return watchAudio(res, rest);
    if (what === 'video' && rest.length === 3) return await video(req, res, rest);
    send(res, 404, 'not found');
  } catch (err) {
    if (err instanceof URIError || err.code === 'ERR_INVALID_URL') return send(res, 400, 'bad address');
    console.error(err);
    if (!res.headersSent) send(res, 500, 'error');
  }
};

// Makes room: while the disk is too full, the oldest clips of all cameras go, 100 at a time.
async function makeRoom() {
  for (;;) {
    const disk = await fsp.statfs(ROOT);
    if (disk.bavail * disk.bsize >= config.minFreeGB * 1e9) return;
    const days = (await cameras()).flatMap((c) => c.days.map((day) => ({ day, dir: path.join(ROOT, c.device, c.camera, day) })));
    const oldest = days.map((d) => d.day).sort()[0];
    if (!oldest) return console.warn('Disk nearly full, and no footage left to delete.');
    const clips = [];
    for (const d of days.filter((x) => x.day === oldest)) {
      const names = await list(d.dir, CLIP);
      if (!names.length) await fsp.rm(d.dir, { recursive: true });
      clips.push(...names.map((name) => ({ name, dir: d.dir })));
    }
    clips.sort((a, b) => a.name.localeCompare(b.name));
    for (const c of clips.slice(0, 100)) await fsp.rm(path.join(c.dir, c.name), { force: true });
    if (clips.length) console.log(`Disk nearly full: deleted ${Math.min(100, clips.length)} of the oldest clips (${oldest}).`);
  }
}
// Keeps the last 12 hours you can rewind to; older footage goes. (makeRoom is the disk safety net.)
const KEEP_MS = 12 * 60 * 60 * 1000;
async function dropOld() {
  const cutoff = Date.now() - KEEP_MS;
  for (const c of await cameras()) {
    for (const day of c.days) {
      const dir = path.join(ROOT, c.device, c.camera, day);
      let left = 0;
      for (const name of await list(dir, CLIP)) {
        if (parseInt(name, 10) < cutoff) await fsp.rm(path.join(dir, name), { force: true });
        else left++;
      }
      if (!left) await fsp.rmdir(dir).catch(() => {}); // the day's last piece is gone
    }
  }
}
const tidy = () => dropOld().then(makeRoom).catch((err) => console.error('Tidy failed:', err.message));
await tidy();
setInterval(tidy, 10 * 60 * 1000);

const server = tls ? https.createServer(tls, answer) : http.createServer(answer);
server.on('upgrade', admin.upgrade); // /ws/admin (dashboards) and /ws/device (tablets)
server.listen(PORT, tls ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(`Cameras: ${tls ? 'https' : 'http'} on port ${PORT}  (password: ${configFile})`);
});
