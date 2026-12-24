// Tablet admin hub for the camera server. No dependencies: only node: builtins.
//
// To plug it into server.mjs:
//   import { adminHub } from './admin.mjs';
//   const admin = adminHub(ROOT);                // the data folder, e.g. /var/lib/cameras
//   if (admin.http(req, res)) return;            // first line of answer(req, res)
//   server.on('upgrade', admin.upgrade);         // after the https server is created
// Put dashboard.html next to this file and add "adminPassword" to config.json.
//
// Serves GET /admin, POST /admin/login, and the WebSockets /ws/admin and /ws/device.
// Control never moves what's on a tablet's own screen. It drives the hidden copy inside the tablet
// app (the "ghost" in MainActivity.java), whose pictures arrive marked mode "control". Commands
// that would change the real screen are refused. To switch control off altogether, use
// adminHub(ROOT, { backgroundControl: false }).
// Tablets find this through remote.json: { "hub": "wss://<this server>:<port>/ws/device" }
//
// Approved tablets are kept in devices.json. Pictures of their screens are only ever in memory.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TOKEN_MS = 7 * 86400000;
const MAX_WAITING = 10;               // tablets asking to join at once; anyone on the internet can ask
const BIG = 4 << 20, SMALL = 256 << 10; // largest message from an approved tablet / from anyone else
const SLOW = 1.5 * (1 << 20);         // unsent bytes before a dashboard starts missing pictures

// Health checks, plus the three asked for by name (update, restart, reload).
const ANYTIME = new Set(['status', 'shot', 'update', 'restart', 'reload']);
// The ones MainActivity.java runs on the hidden copy. They need that dashboard to be in background
// control of that tablet. Everything else it knows (home, show, openApp, camera, playStore,
// profile, ...) acts on the real screen, so it is always refused.
const HIDDEN = new Set(['tap', 'swipe', 'nav', 'back', 'type']);

// What the hub says to a tablet, in the words RemoteLink.java listens for.
const toTablet = {
  welcome: (d) => ({ type: 'welcome', approved: d.approved, name: d.name }), // it sends no pictures until approved is true
  cmd: (cmd, args) => ({ type: 'cmd', cmd, args: args ?? {} }),
  stream: (mode) => ({ type: 'stream', on: !!mode, control: mode === 'control' || mode === 'both', mirror: mode === 'mirror' || mode === 'both' }),
};
const GO_AWAY = 4003; // RemoteLink waits 6 hours after this one; after any other it retries within seconds

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const same = (a, b) => crypto.timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)));

export function adminHub(root, { backgroundControl = true } = {}) {
  const file = path.join(root, 'devices.json');
  let saved = [];
  try { if (fs.existsSync(file)) saved = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { // never stop the cameras over this; set the file aside and let tablets ask again
    console.error('admin: devices.json is damaged, starting a new list:', e.message);
    fs.renameSync(file, file + '.damaged');
  }
  const devices = new Map(saved.map((d) => [d.id, { ...d, approved: true, peer: null, shot: null, shotAt: null }]));
  const dashboards = new Set(); // { peer, watching, mode }

  const password = () => { try { return JSON.parse(fs.readFileSync(path.join(root, 'config.json'), 'utf8')).adminPassword || ''; } catch { return ''; } };

  /* ---------- keeping the list ---------- */
  let saving = 0;
  function save() {
    clearTimeout(saving);
    saving = setTimeout(() => {
      const keep = [...devices.values()].filter((d) => d.approved).map(({ id, secretHash, name, created, lastSeen, status }) => ({ id, secretHash, name, created, lastSeen, status }));
      try {
        fs.writeFileSync(file + '.new', JSON.stringify(keep, null, 1), { mode: 0o600 });
        fs.renameSync(file + '.new', file);
      } catch (e) { console.error('admin: could not save devices.json:', e.message); }
    }, 500);
  }
  const card = (d) => ({ id: d.id, name: d.name, approved: d.approved, online: !!d.peer, lastSeen: d.lastSeen, created: d.created, status: d.status, shot: d.shot, shotAt: d.shotAt });
  const tell = (msg) => { for (const b of dashboards) b.peer.send(msg); };
  const tellOne = (d) => tell({ type: 'device', device: card(d) });
  const tellAll = (to) => { const msg = { type: 'devices', control: backgroundControl, devices: [...devices.values()].map(card) }; to ? to.peer.send(msg) : tell(msg); };

  /* ---------- tablets ---------- */
  function tablet(peer, q) {
    const id = q.get('id') || '', secret = q.get('secret') || '', name = clean(q.get('name'));
    if (!/^[\w.:-]{1,80}$/.test(id) || secret.length < 8 || secret.length > 256) return peer.close(1008, 'bad id or secret');
    let d = devices.get(id);
    if (d && !same(d.secretHash, sha(secret))) return peer.close(GO_AWAY, 'wrong secret');
    if (!d) {
      if ([...devices.values()].filter((x) => !x.approved).length >= MAX_WAITING) return peer.close(1013, 'too many tablets waiting');
      d = { id, secretHash: sha(secret), name: name || 'tablet', approved: false, created: Date.now(), status: {}, shot: null, shotAt: null };
      devices.set(id, d);
    }
    const old = d.peer;
    d.peer = peer; d.lastSeen = Date.now(); d.asked = '';
    if (old) old.end();
    if (d.approved) { peer.limit = BIG; save(); }
    peer.send(toTablet.welcome(d));
    tellOne(d); setWatch(d);

    peer.onText = (text) => {
      if (devices.get(id) !== d || d.peer !== peer) return;
      d.lastSeen = Date.now();
      if (text === 'ping') return peer.sendText('pong');
      const m = JSON.parse(text);
      if (m.type === 'ping') return peer.send({ type: 'pong' });
      if (m.type === 'status') {
        const { type, status, ...flat } = m;
        d.status = status && typeof status === 'object' ? status : flat;
        if (d.approved) save();
        return tellOne(d);
      }
      if (!d.approved) return;
      if (m.type === 'result') return tell({ type: 'result', id, cmd: m.cmd, ok: m.ok !== false, message: m.message });
      if (m.type !== 'frame' && m.type !== 'shot') return;
      if (typeof m.data !== 'string' || !/^[A-Za-z0-9+/=\s]*$/.test(m.data)) return;
      if (m.type === 'shot') { d.shot = m.data; d.shotAt = Date.now(); return tellOne(d); }
      const watchers = [...dashboards].filter((b) => b.watching === id);
      if (!watchers.length) { d.asked = null; return setWatch(d); } // still sending after everyone left: say stop again
      const hidden = m.mode === 'control';
      if (!hidden) { d.shot = m.data; d.shotAt = Date.now(); } // the last picture is always of the real screen
      for (const b of watchers) if ((b.mode === 'both' || (b.mode === 'control') === hidden) && b.peer.backlog() < SLOW) b.peer.send({ type: 'frame', id, mode: m.mode, data: m.data, hd: !!m.hd });
    };
    peer.onClose = () => {
      if (d.peer !== peer) return; // it already reconnected
      d.peer = null; d.lastSeen = Date.now();
      if (devices.get(id) !== d) return;
      if (!d.approved) { devices.delete(id); return tellAll(); } // it asks again by itself
      save(); tellOne(d);
    };
  }

  // Ask a tablet for its screen only while someone is looking, and only as much as they need.
  function setWatch(d) {
    if (!d || !d.peer || !d.approved) return;
    const modes = new Set([...dashboards].filter((b) => b.watching === d.id).map((b) => b.mode));
    const want = modes.size > 1 ? 'both' : [...modes][0] || '';
    if (want === d.asked) return;
    d.asked = want;
    d.peer.send(toTablet.stream(want));
  }

  /* ---------- dashboards ---------- */
  function dashboard(peer, q) {
    if (!goodToken(q.get('token') || '')) return peer.close(4401, 'sign in');
    const b = { peer, watching: null, mode: '' };
    dashboards.add(b);
    peer.onClose = () => { dashboards.delete(b); setWatch(devices.get(b.watching)); };
    peer.onText = (text) => {
      const m = JSON.parse(text), d = devices.get(m.id);
      if (m.type === 'list') return tellAll(b);
      if (m.type === 'watch') {
        const before = devices.get(b.watching);
        const on = d && d.approved && (m.mode === 'mirror' || (backgroundControl && ['control', 'both'].includes(m.mode)));
        b.watching = on ? d.id : null; b.mode = on ? m.mode : '';
        if (before !== d) setWatch(before);
        return setWatch(d);
      }
      const no = (message) => peer.send({ type: 'result', id: m.id, cmd: m.cmd || m.type, ok: false, message });
      if (!d) return no('That tablet isn’t on the list any more.');
      if (m.type === 'approve') {
        if (!d.peer) return no('That tablet has disconnected. It will ask again by itself.');
        d.approved = true; d.name = clean(m.name) || d.name; d.peer.limit = BIG;
        d.peer.send(toTablet.welcome(d));
        save(); tellOne(d); return setWatch(d);
      }
      if (m.type === 'rename') {
        if (!clean(m.name)) return no('Give it a name.');
        d.name = clean(m.name);
        if (d.approved) save();
        return tellOne(d);
      }
      if (m.type === 'remove') {
        devices.delete(d.id); save();
        if (d.peer) d.peer.close(GO_AWAY, 'removed');
        return tellAll();
      }
      if (m.type === 'cmd') {
        if (typeof m.cmd !== 'string') return no('No command given.');
        if (!d.approved) return no(d.name + ' hasn’t been approved yet.');
        if (!d.peer) return no(d.name + ' is offline.');
        if (!ANYTIME.has(m.cmd) && !HIDDEN.has(m.cmd)) return no('That would change what’s on the tablet’s own screen, so it isn’t allowed.');
        if (HIDDEN.has(m.cmd) && !(b.watching === d.id && b.mode !== 'mirror')) return no(backgroundControl ? 'Switch to background control first.' : 'Control is switched off on the server.');
        d.peer.send(toTablet.cmd(m.cmd, m.args));
      }
    };
    tellAll(b);
  }

  /* ---------- signing in ---------- */
  const sign = (until) => crypto.createHmac('sha256', password()).update('tablet-admin.' + until).digest('hex');
  function goodToken(token) {
    const [until, mac = ''] = token.split('.');
    return !!password() && Number(until) > Date.now() && same(mac, sign(until));
  }
  const misses = new Map(); // address → { count, until }
  function login(req, res) {
    const who = req.socket.remoteAddress, now = Date.now();
    for (const [k, v] of misses) if (v.until < now) misses.delete(k);
    if ((misses.get(who)?.count || 0) >= 5) return reply(res, 429, { error: 'Too many tries. Wait 15 minutes and try again.' });
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (c) => { body += c; if (body.length > 4096) req.destroy(); });
    req.on('end', () => {
      let given = ''; try { given = String(JSON.parse(body).password ?? ''); } catch { /* not JSON: a wrong password */ }
      if (!password()) return reply(res, 503, { error: 'Add "adminPassword" to config.json on the server first.' });
      if (!same(given, password())) {
        misses.set(who, { count: (misses.get(who)?.count || 0) + 1, until: now + 15 * 60000 });
        return reply(res, 401, { error: 'That password isn’t right.' });
      }
      misses.delete(who);
      const until = now + TOKEN_MS;
      reply(res, 200, { token: until + '.' + sign(until) });
    });
  }
  function reply(res, code, obj) {
    res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(obj));
  }

  /* ---------- the two ways in ---------- */
  function http(req, res) { // true when the request was for the admin tool
    const at = req.url.split('?')[0];
    if (at === '/admin/login' && req.method === 'POST') { login(req, res); return true; }
    if (at !== '/admin' || req.method !== 'GET') return false;
    fs.readFile(path.join(HERE, 'dashboard.html'), (e, page) => {
      if (e) { res.writeHead(500); return res.end('dashboard.html is missing next to admin.mjs'); }
      res.writeHead(200, {
        'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer',
        'content-security-policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'self' wss:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      });
      res.end(page);
    });
    return true;
  }
  const peers = new Set();
  function upgrade(req, socket, head) {
    socket.on('error', () => socket.destroy());
    const [at, query = ''] = req.url.split('?');
    const role = { '/ws/device': tablet, '/ws/admin': dashboard }[at], wsKey = req.headers['sec-websocket-key'];
    if (!role || !wsKey || req.headers['sec-websocket-version'] !== '13') return socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
    const accept = crypto.createHash('sha1').update(wsKey + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    const peer = webSocket(socket);
    peers.add(peer); socket.on('close', () => peers.delete(peer));
    role(peer, new URLSearchParams(query));
    if (head.length) socket.unshift(head);
  }
  // Tablets ping every 30 s. Anything silent for three of those is gone, even if the network never said so.
  setInterval(() => { for (const p of peers) Date.now() - p.heard > 95000 ? p.end() : p.ping(); }, 30000).unref();

  return { http, upgrade };
}

const clean = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 40);

/* ---------- the small part of WebSocket this needs: text, ping, pong, close ---------- */
function webSocket(socket) {
  socket.setTimeout(0); socket.setNoDelay(true);
  const frame = (op, data) => {
    if (socket.destroyed || socket.writableEnded) return;
    const n = data.length, h = Buffer.alloc(n < 126 ? 2 : n < 65536 ? 4 : 10);
    h[0] = 0x80 | op;
    if (n < 126) h[1] = n; else if (n < 65536) { h[1] = 126; h.writeUInt16BE(n, 2); } else { h[1] = 127; h.writeBigUInt64BE(BigInt(n), 2); }
    socket.cork(); socket.write(h); socket.write(data); socket.uncork();
  };
  const peer = {
    heard: Date.now(), limit: SMALL, onText: () => {}, onClose: () => {},
    sendText: (t) => frame(1, Buffer.from(t)),
    send: (obj) => frame(1, Buffer.from(JSON.stringify(obj))),
    ping: () => frame(9, Buffer.alloc(0)),
    backlog: () => socket.writableLength,
    close(code, why) {
      const b = Buffer.alloc(2 + Buffer.byteLength(why)); b.writeUInt16BE(code); b.write(why, 2);
      frame(8, b); peer.onText = () => {}; socket.end();
      setTimeout(() => socket.destroy(), 2000).unref();
    },
    end: () => socket.destroy(),
  };

  let parts = [], have = 0, need = 2, message = []; // message: the pieces of one split across frames
  socket.on('data', (chunk) => {
    peer.heard = Date.now();
    parts.push(chunk); have += chunk.length;
    if (have < need) return;
    let b = parts.length > 1 ? Buffer.concat(parts) : parts[0];
    need = 2;
    while (b.length >= 2 && !socket.writableEnded) {
      const op = b[0] & 15, fin = b[0] & 128;
      let n = b[1] & 127, i = 2;
      if (!(b[1] & 128) || (b[0] & 0x70)) return peer.close(1002, 'bad frame');
      if (n > 125) {
        i = n === 126 ? 4 : 10;
        if (b.length < i) { need = i; break; }
        n = n === 126 ? b.readUInt16BE(2) : Number(b.readBigUInt64BE(2));
      }
      if (n + message.reduce((s, p) => s + p.length, 0) > peer.limit) return peer.close(1009, 'too big');
      if (b.length < i + 4 + n) { need = i + 4 + n; break; }
      const mask = b.subarray(i, i + 4), data = Buffer.from(b.subarray(i + 4, i + 4 + n));
      for (let k = 0; k < n; k++) data[k] ^= mask[k & 3];
      b = b.subarray(i + 4 + n);
      if (op === 8) { frame(8, data.subarray(0, 2)); socket.end(); return; }
      if (op === 9) { frame(10, data); continue; }
      if (op === 10) continue;
      if (op > 1) return peer.close(1003, 'text only');
      message.push(data);
      if (!fin) continue;
      const text = Buffer.concat(message).toString('utf8'); message = [];
      // A bad message must never take the camera server down with it.
      try { peer.onText(text); } catch (e) { console.error('admin: ignored a message:', e.message); }
    }
    parts = b.length ? [b] : []; have = b.length;
  });
  socket.on('end', () => socket.destroy()); // http servers leave a hung-up connection half open otherwise
  socket.on('close', () => { try { peer.onClose(); } catch (e) { console.error('admin:', e.message); } });
  return peer;
}
