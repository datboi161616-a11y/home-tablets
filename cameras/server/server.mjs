// Security camera server: takes clips from the tablets, keeps them on disk, shows them in a
// browser. Node only, nothing to install.
//
//   node server.mjs <folder> <port>      (install.sh sets it up on the Lightsail server)
//
// The folder gets a config.json on the first start: `uploadKey` (tablets may only add clips),
// `viewPassword` (for the web page) and `minFreeGB`. When the disk has less free than that,
// the oldest clips are deleted. With tls.crt and tls.key in the folder it serves https to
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
  fs.writeFileSync(configFile, JSON.stringify({ uploadKey: key(), viewPassword: key(), minFreeGB: 15 }, null, 2), { mode: 0o600 });
}
const config = JSON.parse(fs.readFileSync(configFile, 'utf8'));
const tls = fs.existsSync(path.join(ROOT, 'tls.crt'))
  ? { cert: fs.readFileSync(path.join(ROOT, 'tls.crt')), key: fs.readFileSync(path.join(ROOT, 'tls.key')) } : null;
const session = crypto.createHmac('sha256', config.viewPassword).update('viewer').digest('hex');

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

// PUT /upload/<device>/<front|back>/<start, ms>.mp4
async function upload(req, res, [device, camera, file]) {
  if (!same(req.headers['x-key'] || '', config.uploadKey)) return send(res, 403, 'wrong key');
  if (!DEVICE.test(device) || !CAMERA.test(camera) || !CLIP.test(file)) return send(res, 400, 'bad name');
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
// Each tablet keeps one question open: "does anybody want to watch?" (GET /device/<name>/wait).
// When somebody does, it sends pictures (PUT /live/<name>/<camera>) and they are passed on to
// the viewers; every answer says which camera is wanted now, so it stops when nobody looks.
const tablets = new Map(); // name -> { seen, viewers: [{ camera, res }], waiting: Set of functions }
const tablet = (name) => {
  if (!tablets.has(name)) tablets.set(name, { seen: 0, viewers: [], waiting: new Set() });
  return tablets.get(name);
};
const wanted = (t) => t.viewers.at(-1)?.camera || ''; // the latest viewer chooses

async function wait(req, res, device, now) {
  if (!same(req.headers['x-key'] || '', config.uploadKey)) return send(res, 403, 'wrong key');
  if (!DEVICE.test(device)) return send(res, 400, 'bad name');
  const t = tablet(device);
  t.seen = Date.now();
  if (!wanted(t) && !now) {
    await new Promise((done) => {
      const end = () => { clearTimeout(timer); t.waiting.delete(end); done(); };
      const timer = setTimeout(end, 25000);
      t.waiting.add(end);
      res.on('close', end);
    });
    t.seen = Date.now();
  }
  if (!res.destroyed) send(res, 200, wanted(t));
}

async function picture(req, res, [device, camera]) {
  if (!same(req.headers['x-key'] || '', config.uploadKey)) return send(res, 403, 'wrong key');
  if (!DEVICE.test(device) || !CAMERA.test(camera)) return send(res, 400, 'bad name');
  const parts = [];
  let size = 0;
  for await (const c of req) { size += c.length; if (size > 1e6) return send(res, 413, 'too big'); parts.push(c); }
  const t = tablet(device);
  t.seen = Date.now();
  for (const v of t.viewers) {
    if (v.camera !== camera || v.res.writableNeedDrain) continue; // (a slow viewer skips pictures)
    v.res.write(Buffer.concat([Buffer.from(`Content-Type: image/jpeg\r\nContent-Length: ${size}\r\n\r\n`), ...parts, Buffer.from('\r\n--next\r\n')]));
  }
  send(res, 200, wanted(t));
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

async function cameras() {
  const out = [];
  for (const device of await list(ROOT, DEVICE)) {
    for (const camera of await list(path.join(ROOT, device), CAMERA)) {
      out.push({ device, camera, days: await list(path.join(ROOT, device, camera), DAY) });
    }
  }
  return out;
}

/** The cameras with footage, and both cameras of every tablet that is on now. */
async function overview() {
  const out = await cameras();
  const on = (name) => Date.now() - (tablets.get(name)?.seen || 0) < 60000;
  for (const device of tablets.keys()) {
    for (const camera of ['front', 'back']) {
      if (on(device) && !out.some((c) => c.device === device && c.camera === camera)) out.push({ device, camera, days: [] });
    }
  }
  return out.map((c) => ({ ...c, on: on(c.device) }))
    .sort((a, b) => a.device.localeCompare(b.device) || b.camera.localeCompare(a.camera));
}

const answer = async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    const [, what, ...rest] = url.pathname.split('/').map(decodeURIComponent);
    if (req.method === 'PUT' && what === 'upload' && rest.length === 3) return await upload(req, res, rest);
    if (req.method === 'PUT' && what === 'live' && rest.length === 2) return await picture(req, res, rest);
    if (req.method === 'GET' && what === 'device' && rest.length === 2 && rest[1] === 'wait') return await wait(req, res, rest[0], url.searchParams.has('now'));
    if (req.method === 'POST' && what === 'login') return await login(req, res);
    if (req.method !== 'GET') return send(res, 405, 'no');
    if (url.pathname === '/') return send(res, 200, await fsp.readFile(PAGE, 'utf8'), { 'Content-Type': 'text/html; charset=utf-8' });

    // Everything below shows footage: signed in only.
    const cookie = /(?:^|;\s*)homecam=([^;]*)/.exec(req.headers.cookie || '');
    if (!cookie || !same(cookie[1], session)) return send(res, 401, 'sign in');
    if (url.pathname === '/api/cameras') return send(res, 200, await overview());
    if (what === 'api' && rest[0] === 'clips' && rest.length === 4) {
      const [, device, camera, day] = rest;
      if (!DEVICE.test(device) || !CAMERA.test(camera) || !DAY.test(day)) return send(res, 400, 'bad name');
      return send(res, 200, (await list(path.join(ROOT, device, camera, day), CLIP)).map((n) => parseInt(n, 10)));
    }
    if (what === 'live' && rest.length === 2) return watch(res, rest);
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
const tidy = () => makeRoom().catch((err) => console.error('Making room failed:', err.message));
await tidy();
setInterval(tidy, 10 * 60 * 1000);

const server = tls ? https.createServer(tls, answer) : http.createServer(answer);
server.listen(PORT, tls ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(`Cameras: ${tls ? 'https' : 'http'} on port ${PORT}  (password and upload key: ${configFile})`);
});
