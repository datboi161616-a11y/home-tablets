// node cameras/server/test.mjs : starts the server on a scratch folder and tries it out.
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const here = import.meta.dirname;
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cams-'));
const PORT = 18090, base = `http://127.0.0.1:${PORT}`;

async function boot() {
  const p = spawn(process.execPath, [path.join(here, 'server.mjs'), root, String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((ok, no) => { p.stdout.on('data', (d) => String(d).includes('Cameras:') && ok()); p.on('exit', () => no(new Error('server stopped'))); });
  return p;
}
const stop = (p) => new Promise((r) => { p.removeAllListeners('exit'); p.on('exit', r); p.kill(); });

let server = await boot();
try {
  const config = JSON.parse(fs.readFileSync(path.join(root, 'config.json'), 'utf8'));
  const now = Date.now(), old = now - 5 * 86400e3;
  const clip = Buffer.from(Array.from({ length: 5000 }, (_, i) => i % 251));
  const put = (where, key = config.uploadKey, body = clip) => fetch(`${base}/upload/${where}`, { method: 'PUT', headers: { 'X-Key': key }, body });

  // Uploads
  assert.equal((await put(`kitchen/front/${now}.mp4`, 'wrong')).status, 403);
  assert.equal((await put(`kitchen/front/${now}.mp4`, config.viewPassword)).status, 403);
  assert.equal((await put(`kitchen/side/${now}.mp4`)).status, 400);
  assert.equal((await put(`..%2F..%2Fx/front/${now}.mp4`)).status, 400);
  assert.equal((await put(`kitchen/front/${now}.exe`)).status, 400);
  assert.equal((await put(`kitchen/front/${now}.mp4`, config.uploadKey, Buffer.alloc(0))).status, 400);
  assert.equal((await put(`kitchen/front/${now}.mp4`)).status, 201);
  assert.equal((await put(`kitchen/front/${now}.mp4`)).status, 201, 'sent again after a lost reply');
  assert.equal((await put(`kitchen/back/${old}.mp4`)).status, 201);

  // A connection that drops halfway leaves nothing behind
  const cut = new AbortController();
  const half = fetch(`${base}/upload/kitchen/front/${now + 1}.mp4`, {
    method: 'PUT', headers: { 'X-Key': config.uploadKey }, duplex: 'half', signal: cut.signal,
    body: new ReadableStream({ start(c) { c.enqueue(clip); } }),
  }).catch(() => {});
  await new Promise((r) => setTimeout(r, 300)); cut.abort(); await half;
  await new Promise((r) => setTimeout(r, 300));
  const files = fs.readdirSync(root, { recursive: true }).filter((f) => /\.(mp4|part)/.test(f));
  assert.equal(files.length, 2, files.join());

  // Watching needs the password; the upload key is not enough
  for (const u of ['/api/cameras', `/video/kitchen/front/${now}.mp4`]) assert.equal((await fetch(base + u)).status, 401);
  assert.equal((await fetch(base + '/login', { method: 'POST', body: config.uploadKey })).status, 403);
  const login = await fetch(base + '/login', { method: 'POST', body: config.viewPassword });
  const Cookie = login.headers.get('set-cookie').split(';')[0];
  const get = (u, headers = {}) => fetch(base + u, { headers: { Cookie, ...headers } });

  const cams = await (await get('/api/cameras')).json();
  assert.deepEqual(cams.map((c) => c.camera), ['front', 'back']);
  assert.deepEqual(await (await get(`/api/clips/kitchen/front/${cams[0].days[0]}`)).json(), [now]);
  assert.deepEqual(Buffer.from(await (await get(`/video/kitchen/front/${now}.mp4`)).arrayBuffer()), clip);
  const mid = await get(`/video/kitchen/front/${now}.mp4`, { Range: 'bytes=100-199' });
  assert.equal(mid.status, 206);
  assert.deepEqual(Buffer.from(await mid.arrayBuffer()), clip.subarray(100, 200));
  const tail = await get(`/video/kitchen/front/${now}.mp4`, { Range: 'bytes=-50' });
  assert.deepEqual(Buffer.from(await tail.arrayBuffer()), clip.subarray(-50));
  assert.equal((await get(`/video/kitchen/front/${now}.mp4`, { Range: 'bytes=9999-' })).status, 416);
  assert.equal((await get('/video/%/front/x')).status, 400);

  // Live: a waiting tablet hears about the viewer at once, its picture arrives, and it is told to stop
  const Key = { 'X-Key': config.uploadKey };
  assert.equal((await fetch(`${base}/device/hall/wait?now`)).status, 403);
  assert.equal((await fetch(`${base}/live/hall/back`)).status, 401);
  assert.equal(await (await fetch(`${base}/device/hall/wait?now`, { headers: Key })).text(), '');
  const asked = fetch(`${base}/device/hall/wait`, { headers: Key }).then((r) => r.text());
  await new Promise((r) => setTimeout(r, 200));
  const leave = new AbortController();
  const t0 = Date.now();
  const stream = (await fetch(`${base}/live/hall/back`, { headers: { Cookie }, signal: leave.signal })).body.getReader();
  assert.equal(await asked, 'back');
  assert.ok(Date.now() - t0 < 1000);
  const show = (camera, text) => fetch(`${base}/live/hall/${camera}`, { method: 'PUT', headers: Key, body: text }).then((r) => r.text());
  assert.equal(await show('front', 'WRONG'), 'back');
  assert.equal(await show('back', 'PICTURE'), 'back');
  let got = '';
  while (!got.includes('PICTURE')) got += Buffer.from((await stream.read()).value).toString();
  assert.ok(!got.includes('WRONG'));
  assert.deepEqual((await (await get('/api/cameras')).json()).filter((c) => c.device === 'hall').map((c) => [c.camera, c.on]), [['front', true], ['back', true]]);
  leave.abort();
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(await show('back', 'LATE'), '');

  // A full disk: clips go, oldest first, only until there is room; other files stay
  const { bavail, bsize } = fs.statfsSync(root);
  await stop(server);
  fs.writeFileSync(path.join(root, 'keep-me.txt'), 'x');
  fs.writeFileSync(path.join(root, 'config.json'), JSON.stringify({ ...config, minFreeGB: (bavail * bsize - 150e6) / 1e9 }));
  const big = path.join(root, 'kitchen', 'back', cams[1].days[0], `${old}.mp4`);
  fs.writeFileSync(big, Buffer.alloc(400e6, 1)); // deleting this one alone makes the room
  server = await boot();
  assert.ok(!fs.existsSync(big));
  assert.deepEqual(await (await get(`/api/clips/kitchen/front/${cams[0].days[0]}`)).json(), [now]);
  assert.ok(fs.existsSync(path.join(root, 'keep-me.txt')));
  console.log('All camera server checks passed.');
} finally {
  await stop(server);
  fs.rmSync(root, { recursive: true, force: true });
}
