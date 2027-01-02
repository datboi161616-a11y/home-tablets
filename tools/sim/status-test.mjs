import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'status-'));
const app = 'status/server.mjs';
let good = 0, bad = 0;
const is = (what, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) good++;
  else { bad++; console.log(`FAIL ${what}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`); }
};
let proc, base;
const start = () => new Promise((done) => {
  proc = spawn(process.execPath, [app, dir, '0']);
  proc.stdout.on('data', (d) => { base = `http://127.0.0.1:${/\d+/.exec(d)[0]}`; done(); });
  proc.stderr.on('data', (d) => process.stdout.write(d));
});
const stop = () => new Promise((done) => { proc.on('exit', done); proc.kill(); });
const setPassword = (input) => spawnSync(process.execPath, [app, dir, 'password'], { input }).status;
const id = (n) => n.toString(16).padStart(16, '0'), KEY = 'a'.repeat(48);
const checkin = async (tablet, key = KEY) => (await fetch(`${base}/checkin`, { method: 'POST', headers: { 'X-Tablet': tablet, 'X-Key': key } })).status;
let cookie = '';
const post = (url, data) => fetch(base + url, { method: 'POST', headers: { cookie }, body: JSON.stringify(data) });
const list = async () => (await (await fetch(`${base}/tablets`, { headers: { cookie } })).json()).tablets;
const age = (tablet, ms) => {
  const f = path.join(dir, 'tablets.json'), all = JSON.parse(fs.readFileSync(f, 'utf8'));
  all[tablet].seen -= ms;
  fs.writeFileSync(f, JSON.stringify(all));
};

try {
  await start();
  is('the page opens', (await fetch(base)).status, 200);
  is('no password set: nobody gets in', (await post('/signin', { password: '' })).status, 403);
  is('a short password is refused', setPassword('short'), 1);
  is('a password is saved', setPassword('right password\n'), 0);
  is('the password itself is not stored', fs.readFileSync(path.join(dir, 'password.json'), 'utf8').includes('right'), false);
  is('list needs signing in', (await fetch(`${base}/tablets`)).status, 401);
  is('naming needs signing in', (await post('/name', { id: id(1), name: 'x' })).status, 401);
  is('wrong password', (await post('/signin', { password: 'wrong' })).status, 403);
  const r = await post('/signin', { password: 'right password' });
  is('right password', r.status, 204);
  cookie = r.headers.get('set-cookie').split(';')[0];

  is('no tablets yet', await list(), []);
  is('a tablet checks in', await checkin(id(1)), 204);
  is('someone else using its id', await checkin(id(1), 'b'.repeat(48)), 403);
  is('a nonsense id', await checkin('../etc'), 400);
  is('it is on the list, just now', (await list()).map((t) => [t.id, t.name, Date.now() - t.seen < 5000]), [[id(1), '', true]]);
  is('name it', (await post('/name', { id: id(1), name: ' Kitchen ' })).status, 204);
  is('a tablet that is not there', (await post('/name', { id: id(9), name: 'x' })).status, 404);
  is('checking in keeps the name', [await checkin(id(1)), (await list())[0].name], [204, 'Kitchen']);

  await checkin(id(2));
  await stop(); age(id(1), 3 * 86400000); age(id(2), 2 * 3600000); await start();
  is('after a restart: named stays, an old unnamed one goes', (await list()).map((t) => t.name), ['Kitchen']);
  is('still signed in after a restart', (await fetch(`${base}/tablets`, { headers: { cookie } })).status, 200);

  for (let i = 10; i < 30; i++) await checkin(id(i));
  is('strangers cannot pile up', await checkin(id(30)), 429);
  is('a known tablet still gets through', await checkin(id(1)), 204);

  is('a huge message', (await post('/signin', { password: 'x'.repeat(5000) })).status, 400);
  for (let i = 0; i < 10; i++) await post('/signin', { password: 'wrong' });
  is('too many tries', (await post('/signin', { password: 'right password' })).status, 429);
  setPassword('another password');
  is('a new password signs everyone out', (await fetch(`${base}/tablets`, { headers: { cookie } })).status, 401);
} finally {
  await stop();
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(`${good} good, ${bad} bad`);
process.exit(bad ? 1 : 0);
