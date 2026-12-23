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
  const Tablet = (n) => ({ 'X-Tablet': String(n).repeat(16), 'X-Key': String(n).repeat(48) });
  const put = (where, body = clip, headers = Tablet(1)) => fetch(`${base}/upload/${where}`, { method: 'PUT', headers, body });
  const ask = (n, have = '') => fetch(`${base}/wait?have=${have}`, { headers: Tablet(n) }).then((r) => r.text());
  const login = await fetch(base + '/login', { method: 'POST', body: config.viewPassword });
  const Cookie = login.headers.get('set-cookie').split(';')[0];
  const get = (u, headers = {}) => fetch(base + u, { headers: { Cookie, ...headers } });
  const set = (who, change, headers = { Cookie }) => fetch(`${base}/api/tablet/${who}`, { method: 'POST', headers, body: JSON.stringify(change) }).then((r) => r.status);

  // A tablet shows up by itself, can do nothing until it is allowed, and hears that at once
  assert.equal((await fetch(`${base}/wait`)).status, 403);
  assert.equal((await put(`front/${now}.mp4`)).status, 403);
  assert.equal(await ask(1), 'pending');
  assert.equal((await put(`front/${now}.mp4`)).status, 403);
  assert.equal((await fetch(`${base}/live/front`, { method: 'PUT', headers: Tablet(1), body: 'x' })).status, 403);
  assert.equal((await fetch(`${base}/api/waiting`)).status, 401);
  assert.deepEqual(await (await get('/api/waiting')).json(), ['1'.repeat(16)]);
  assert.equal(await set('1'.repeat(16), { name: 'kitchen', which: 'front' }, {}), 401);
  assert.equal(await set('1'.repeat(16), { name: '../x', which: 'front' }), 400);
  assert.equal(await set('9'.repeat(16), { name: 'hall', which: 'front' }), 404);
  const told = ask(1, 'pending');
  await new Promise((r) => setTimeout(r, 200));
  const t1 = Date.now();
  assert.equal(await set('1'.repeat(16), { name: 'kitchen', which: 'front' }), 200);
  assert.equal(await told, 'front,');
  assert.ok(Date.now() - t1 < 1000);
  assert.deepEqual(await (await get('/api/waiting')).json(), []);
  assert.equal(await ask(2), 'pending');
  assert.equal(await set('2'.repeat(16), { name: 'kitchen', which: 'front' }), 409);
  assert.equal(await set('2'.repeat(16), { name: 'hall', which: 'front' }), 200);
  assert.equal((await fetch(`${base}/wait`, { headers: { ...Tablet(1), 'X-Key': '2'.repeat(48) } })).status, 403);

  // Uploads
  assert.equal((await put(`front/${now}.mp4`, clip, { ...Tablet(1), 'X-Key': '3'.repeat(48) })).status, 403);
  assert.equal((await put(`side/${now}.mp4`)).status, 400);
  assert.equal((await put(`..%2F..%2Fx/${now}.mp4`)).status, 400);
  assert.equal((await put(`front/${now}.exe`)).status, 400);
  assert.equal((await put(`front/${now}.mp4`, Buffer.alloc(0))).status, 400);
  assert.equal((await put(`front/${now}.mp4`)).status, 201);
  assert.equal((await put(`front/${now}.mp4`)).status, 201, 'sent again after a lost reply');
  assert.equal((await put(`back/${old}.mp4`)).status, 201);

  // A connection that drops halfway leaves nothing behind
  const cut = new AbortController();
  const half = fetch(`${base}/upload/front/${now + 1}.mp4`, {
    method: 'PUT', headers: Tablet(1), duplex: 'half', signal: cut.signal,
    body: new ReadableStream({ start(c) { c.enqueue(clip); } }),
  }).catch(() => {});
  await new Promise((r) => setTimeout(r, 300)); cut.abort(); await half;
  await new Promise((r) => setTimeout(r, 300));
  const files = fs.readdirSync(root, { recursive: true }).filter((f) => /\.(mp4|part)/.test(f));
  assert.equal(files.length, 2, files.join());

  // A clip can be deleted, signed in only; a throwaway one, so the checks below still see `now`
  const delMs = now + 2;
  assert.equal((await put(`front/${delMs}.mp4`)).status, 201);
  assert.equal((await fetch(`${base}/video/kitchen/front/${delMs}.mp4`, { method: 'DELETE' })).status, 401);
  assert.equal((await fetch(`${base}/video/kitchen/front/${delMs}.mp4`, { method: 'DELETE', headers: { Cookie } })).status, 200);
  assert.equal((await get(`/video/kitchen/front/${delMs}.mp4`)).status, 404);

  // Watching needs the password
  for (const u of ['/api/cameras', `/video/kitchen/front/${now}.mp4`]) assert.equal((await fetch(base + u)).status, 401);
  assert.equal((await fetch(base + '/login', { method: 'POST', body: 'wrong' })).status, 403);
  const cams = await (await get('/api/cameras')).json();
  assert.deepEqual(cams.map((c) => `${c.device} ${c.camera} ${c.which}`), ['hall front front', 'hall back front', 'kitchen front front', 'kitchen back front']);
  const [kitchenFront, kitchenBack] = cams.slice(2);
  assert.deepEqual(await (await get(`/api/clips/kitchen/front/${kitchenFront.days[0]}`)).json(), [now]);
  assert.deepEqual(Buffer.from(await (await get(`/video/kitchen/front/${now}.mp4`)).arrayBuffer()), clip);
  const mid = await get(`/video/kitchen/front/${now}.mp4`, { Range: 'bytes=100-199' });
  assert.equal(mid.status, 206);
  assert.deepEqual(Buffer.from(await mid.arrayBuffer()), clip.subarray(100, 200));
  const tail = await get(`/video/kitchen/front/${now}.mp4`, { Range: 'bytes=-50' });
  assert.deepEqual(Buffer.from(await tail.arrayBuffer()), clip.subarray(-50));
  assert.equal((await get(`/video/kitchen/front/${now}.mp4`, { Range: 'bytes=9999-' })).status, 416);
  assert.equal((await get('/video/%/front/x')).status, 400);

  // Live: a waiting tablet hears about the viewer at once, its picture arrives, and it is told to stop
  assert.equal((await fetch(`${base}/live/hall/back`)).status, 401);
  const asked = ask(2, 'front,');
  await new Promise((r) => setTimeout(r, 200));
  const leave = new AbortController();
  const t0 = Date.now();
  const stream = (await fetch(`${base}/live/hall/back`, { headers: { Cookie }, signal: leave.signal })).body.getReader();
  assert.equal(await asked, 'front,back');
  assert.ok(Date.now() - t0 < 1000);
  const show = (camera, text) => fetch(`${base}/live/${camera}`, { method: 'PUT', headers: Tablet(2), body: text }).then((r) => r.text());
  assert.equal(await show('front', 'WRONG'), 'front,back');
  assert.equal(await show('back', 'PICTURE'), 'front,back');
  let got = '';
  while (!got.includes('PICTURE')) got += Buffer.from((await stream.read()).value).toString();
  assert.ok(!got.includes('WRONG'));
  assert.deepEqual((await (await get('/api/cameras')).json()).filter((c) => c.device === 'hall').map((c) => [c.camera, c.on]), [['front', true], ['back', true]]);
  leave.abort();
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(await show('back', 'LATE'), 'front,');

  // Live sound: a proto-3 tablet is told when somebody is listening (and only then), and the PCM
  // it sends reaches that listener. Needs a watcher first, so the orders name a camera.
  const V3 = { 'X-Cam-Proto': '3' };
  const ask3 = (n, have = '') => fetch(`${base}/wait?have=${have}`, { headers: { ...Tablet(n), ...V3 } }).then((r) => r.text());
  assert.equal((await fetch(`${base}/live-audio/hall/back`)).status, 401);
  const look = new AbortController();
  (await fetch(`${base}/live/hall/back`, { headers: { Cookie }, signal: look.signal })).body.getReader();
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(await ask3(2), 'front,back,low,0', 'watched, but nobody listening');
  const ear = new AbortController();
  const sound = (await fetch(`${base}/live-audio/hall/back`, { headers: { Cookie }, signal: ear.signal })).body.getReader();
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(await ask3(2), 'front,back,low,1', 'now a listener wants sound');
  const pcm = Buffer.from([1, 2, 3, 4]);
  assert.equal((await fetch(`${base}/live-audio/back`, { method: 'PUT', headers: Tablet(2), body: pcm })).status, 200);
  assert.deepEqual(Buffer.from((await sound.read()).value), pcm, 'the sound reaches the listener');
  ear.abort();
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(await ask3(2), 'front,back,low,0', 'the listener left');
  look.abort();
  await new Promise((r) => setTimeout(r, 100));

  // Switched off on the page: the tablet hears it at once
  const off = ask(2, 'front,');
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(await set('hall', { which: 'off' }), 200);
  assert.equal(await off, 'off,');

  // Resolution: a new app (X-Cam-Proto: 2) hears a third field; the page sets it; an old app still gets two
  const V2 = { 'X-Cam-Proto': '2' };
  const ask2 = (n, have = '') => fetch(`${base}/wait?have=${have}`, { headers: { ...Tablet(n), ...V2 } }).then((r) => r.text());
  assert.equal(await ask2(1), 'front,,low');
  assert.equal(await set('kitchen', { which: 'front', quality: 'high' }), 200);
  assert.equal(await ask2(1), 'front,,high');
  assert.equal(await ask(1), 'front,', 'an old app still gets the two-field answer');
  assert.equal(await set('kitchen', { which: 'front', quality: 'ultra' }), 400);
  assert.equal((await (await get('/api/cameras')).json()).find((c) => c.device === 'kitchen' && c.camera === 'front').quality, 'high');

  // A new name takes the footage along; one already in use is refused
  assert.equal(await set('kitchen', { name: 'hall', which: 'front' }), 409);
  assert.equal(await set('kitchen', { name: '..', which: 'front' }), 400);
  assert.equal(await set('kitchen', { name: 'porch', which: 'front' }), 200);
  assert.deepEqual(await (await get(`/api/clips/porch/front/${kitchenFront.days[0]}`)).json(), [now]);
  assert.equal(await set('porch', { name: 'kitchen', which: 'front' }), 200);

  // A full disk: clips go, oldest first, only until there is room; other files stay
  const { bavail, bsize } = fs.statfsSync(root);
  await stop(server);
  fs.writeFileSync(path.join(root, 'keep-me.txt'), 'x');
  fs.writeFileSync(path.join(root, 'config.json'), JSON.stringify({ ...config, minFreeGB: (bavail * bsize - 150e6) / 1e9 }));
  const big = path.join(root, 'kitchen', 'back', kitchenBack.days[0], `${old}.mp4`);
  fs.writeFileSync(big, Buffer.alloc(400e6, 1)); // deleting this one alone makes the room
  server = await boot();
  assert.ok(!fs.existsSync(big));
  assert.deepEqual(await (await get(`/api/clips/kitchen/front/${kitchenFront.days[0]}`)).json(), [now]);
  assert.ok(fs.existsSync(path.join(root, 'keep-me.txt')));
  assert.equal(await ask(2), 'off,', 'allowed tablets are kept across a restart');
  assert.equal(await ask2(1), 'front,,high', 'the chosen resolution is kept across a restart');

  // Deleting a camera forgets it and takes its footage; only signed in; a bad name is refused; a real tablet comes back as new
  assert.equal((await fetch(`${base}/api/tablet/kitchen`, { method: 'DELETE' })).status, 401);
  assert.equal((await fetch(`${base}/api/tablet/a.b`, { method: 'DELETE', headers: { Cookie } })).status, 400);
  assert.equal((await fetch(`${base}/api/tablet/nope`, { method: 'DELETE', headers: { Cookie } })).status, 404);
  assert.ok(fs.existsSync(path.join(root, 'kitchen')));
  assert.equal((await fetch(`${base}/api/tablet/kitchen`, { method: 'DELETE', headers: { Cookie } })).status, 200);
  assert.ok(!fs.existsSync(path.join(root, 'kitchen')), 'its footage is gone');
  assert.deepEqual((await (await get('/api/cameras')).json()).filter((c) => c.device === 'kitchen'), []);
  assert.equal(await ask(1), 'pending', 'the deleted tablet comes back as a new one waiting');
  console.log('All camera server checks passed.');
} finally {
  await stop(server);
  fs.rmSync(root, { recursive: true, force: true });
}
