import { display, timeText } from './display.js';

const KEY = 'kitchen.timers.v1';
const ringMs = () => Math.max(1, +display().alarmMinutes || 2) * 60 * 1000;
export const MAX = 8;
const KEEP_STOPPED = 3 * 60 * 1000;
const KEEP_MISSED = 12 * 60 * 60 * 1000;

let readRaw = null;
let readList = [];
const read = () => {
  try {
    const raw = localStorage.getItem(KEY) || '[]';
    if (raw !== readRaw) { readList = JSON.parse(raw) || []; readRaw = raw; }
    return readList;
  } catch (e) { return []; }
};
function write(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) { }
  window.dispatchEvent(new Event('timers-changed'));
}

export function onTimersChanged(cb) {
  window.addEventListener('timers-changed', cb);
  return () => window.removeEventListener('timers-changed', cb);
}

export function timers() {
  const now = Date.now();
  let fixed = false;
  const list = read().filter((t) => t && t.id && !(t.ack && now - Math.max(t.end || 0, t.ackAt || 0) > KEEP_STOPPED)
    && !(!t.ack && t.end != null && now - t.end > KEEP_MISSED))
    .map((t) => {
      if (t.end != null && t.end - now > (t.secs || 0) * 1000 + 5000) { fixed = true; return Object.assign({}, t, { end: now + t.secs * 1000 }); }
      return t;
    });
  if (fixed) { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) { } }
  return list;
}
export const left = (t) => (t.end != null ? Math.max(0, t.end - Date.now()) : t.left);
export const state = (t) => (t.end == null ? 'paused' : t.end <= Date.now() ? (t.ack ? 'stopped' : 'done') : 'running');
export const missed = (t) => state(t) === 'done' && Date.now() - t.end >= ringMs();
const ringingNow = () => timers().filter((t) => state(t) === 'done' && Date.now() - t.end < ringMs());
export const ringing = () => ringingNow().length > 0;
export const ringingTimers = ringingNow;

export function minutesText(m) {
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} hr ${r} min` : `${h} hr`;
}
export const labelFor = (secs) => `${minutesText(Math.round(secs / 60))} timer`;

export function whenText(ms) {
  const d = new Date(ms);
  const today = new Date();
  const days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(today.getFullYear(), today.getMonth(), today.getDate())) / 864e5);
  if (days === 0) return timeText(d);
  if (days === 1) return `tomorrow ${timeText(d)}`;
  if (days === -1) return `yesterday ${timeText(d)}`;
  return `${d.toLocaleDateString('en-US', { weekday: 'short' })} ${timeText(d)}`;
}
export function agoText(ms) {
  const m = Math.floor((Date.now() - ms) / 60000);
  return m < 1 ? 'just now' : `${minutesText(m)} ago`;
}

let fullUntil = 0;
export function addTimer(secs, label) {
  const list = timers();
  while (list.length >= MAX) {
    let i = list.findIndex((t) => state(t) === 'stopped');
    if (i < 0) i = list.findIndex((t) => missed(t));
    if (i < 0) {
      fullUntil = Date.now() + 6000;
      window.dispatchEvent(new Event('timers-changed'));
      return false;
    }
    list.splice(i, 1);
  }
  const t = { id: `t${Date.now()}${Math.floor(Math.random() * 1000)}`, label: label || labelFor(secs), secs, end: Date.now() + secs * 1000 };
  if (label) t.named = true;
  list.push(t);
  write(list);
  return true;
}
export const room = () => MAX - timers().filter((t) => state(t) !== 'stopped' && !missed(t)).length;

const base = (t) => (t.named ? { id: t.id, label: t.label, secs: t.secs, named: true } : { id: t.id, label: t.label, secs: t.secs });
function change(id, fn) { write(timers().map((t) => (t.id === id ? fn(Object.assign({}, t)) : t))); }
export const pauseTimer = (id) => change(id, (t) => (state(t) === 'running' ? Object.assign(base(t), { left: left(t) }) : t));
export const resumeTimer = (id) => change(id, (t) => (t.end == null ? Object.assign(base(t), { end: Date.now() + t.left }) : t));
export const pauseAll = () => write(timers().map((t) => (state(t) === 'running' ? Object.assign(base(t), { left: left(t) }) : t)));
export const resumeAll = () => write(timers().map((t) => (t.end == null ? Object.assign(base(t), { end: Date.now() + t.left }) : t)));
export const addMinute = (id) => change(id, (t) => (t.end != null
  ? Object.assign(base(t), { secs: Math.max(t.secs, Math.ceil(left(t) / 1000)) + 60, end: Math.max(t.end, Date.now()) + 60000 })
  : Object.assign(t, { left: t.left + 60000, secs: t.secs + 60 })));
export const restartTimer = (id) => change(id, (t) => Object.assign(base(t), { end: Date.now() + t.secs * 1000 }));

let removed = [];
let removedAt = 0;
const UNDO_MS = 10000;
export const removeTimer = (id) => {
  const list = timers();
  const gone = list.filter((t) => t.id === id);
  if (gone.length) { removed = gone; removedAt = Date.now(); }
  write(list.filter((t) => t.id !== id));
};
export function clearFinished() {
  const list = timers();
  const gone = list.filter((t) => state(t) === 'done' || state(t) === 'stopped');
  if (!gone.length) return 0;
  removed = gone.map((t) => (state(t) === 'done' ? Object.assign({}, t, { ack: true, ackAt: Date.now() }) : t));
  removedAt = Date.now();
  write(list.filter((t) => gone.indexOf(t) < 0));
  return gone.length;
}
export const undoable = () => (Date.now() - removedAt < UNDO_MS ? removed : []);
export function undoRemove() {
  const back = undoable();
  if (!back.length) return false;
  const list = timers();
  back.forEach((t) => { if (list.length < MAX && !list.some((x) => x.id === t.id)) list.push(t); });
  removed = [];
  removedAt = 0;
  write(list);
  return true;
}

export function stopRinging(id) {
  const now = Date.now();
  write(timers().map((t) => (state(t) === 'done' && (id == null || t.id === id) ? Object.assign(t, { ack: true, ackAt: now }) : t)));
}

export function fmt(ms) {
  const total = Math.ceil(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

let audio;
const QUIET_AFTER = 4000;
let quietTimer = 0;
function ensureAudio() {
  try {
    if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
    const p = audio.resume();
    if (p && p.catch) p.catch(() => {});
    clearTimeout(quietTimer);
    quietTimer = setTimeout(() => {
      try { const q = audio.suspend(); if (q && q.catch) q.catch(() => {}); } catch (e) { }
    }, QUIET_AFTER);
  } catch (e) { }
}
function note(at, hz, len, peak) {
  const o = audio.createOscillator();
  const g = audio.createGain();
  o.type = 'sine';
  o.frequency.value = hz;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  o.connect(g);
  g.connect(audio.destination);
  o.start(at);
  o.stop(at + len + 0.02);
}
const SOUNDS = {
  beeps: (t0) => [0, 0.22, 0.44, 0.9, 1.12, 1.34].forEach((d) => note(t0 + d, 988, 0.16, 0.45)),
  chime: (t0) => [[0, 784], [0.26, 988], [0.52, 1175], [1.1, 784], [1.36, 988], [1.62, 1175]].forEach(([d, hz]) => note(t0 + d, hz, 0.5, 0.36)),
  bell: (t0) => [0, 1.05].forEach((d) => { note(t0 + d, 660, 1.0, 0.4); note(t0 + d, 1320, 0.7, 0.16); note(t0 + d, 1980, 0.4, 0.08); }),
};
function beep(sound) {
  ensureAudio();
  if (!audio) return;
  try { (SOUNDS[sound || display().alarmSound] || SOUNDS.beeps)(audio.currentTime); } catch (e) { }
}

export function softChime() {
  ensureAudio();
  if (!audio) return;
  try {
    const t0 = audio.currentTime;
    note(t0, 880, 0.35, 0.2);
    note(t0 + 0.18, 1175, 0.55, 0.18);
  } catch (e) { }
}
const headsUpGiven = {};

export function testBeep(sound) { beep(sound); }
export function alarmBeep() { beep(); }

const COOK_KEY = 'recipe.v1.';
let cook = [];
let cookAt = 0;
function cookingTimers() {
  if (Date.now() - cookAt < 1000) return cook;
  cookAt = Date.now();
  cook = [];
  try {
    for (let k = 0; k < localStorage.length; k++) {
      const key = localStorage.key(k);
      if (!key || key.indexOf(COOK_KEY) !== 0) continue;
      const saved = JSON.parse(localStorage.getItem(key) || 'null');
      const steps = (saved && saved.timers) || {};
      Object.keys(steps).forEach((i) => {
        const t = steps[i];
        if (t && t.end != null && !t.ack) cook.push({ recipe: key.slice(COOK_KEY.length), step: i, end: t.end, label: t.label || 'Cooking timer' });
      });
    }
  } catch (e) { cook = []; }
  return cook;
}
function stopCooking() {
  try {
    cook.filter((c) => c.end <= Date.now()).forEach((c) => {
      const saved = JSON.parse(localStorage.getItem(COOK_KEY + c.recipe) || 'null');
      if (!saved || !saved.timers || !saved.timers[c.step]) return;
      saved.timers[c.step].ack = true;
      localStorage.setItem(COOK_KEY + c.recipe, JSON.stringify(saved));
    });
  } catch (e) { }
  cookAt = 0;
}

export let chip = null;
let lastBeep = 0;
let route = '';
let placeTimer = 0;
let lateTimer = 0;
let wasHidden = true;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function namesText(names) {
  if (names.length <= 1) return names[0] || '';
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names[0]}, ${names[1]} and ${names.length - 2} more`;
}

const SPOTS = [
  { right: '24px', left: 'auto', bottom: '24px', top: 'auto', maxWidth: '620px' },
  { right: 'auto', left: '24px', bottom: '24px', top: 'auto', maxWidth: '620px' },
  { right: '24px', left: 'auto', bottom: 'auto', top: '24px', maxWidth: '620px' },
];
const NARROW = '440px';
const TOP_MIDDLE = { right: 'auto', left: '50%', bottom: 'auto', top: '16px', maxWidth: NARROW };
const GALLERY_SPOT = { right: 'auto', left: '325px', bottom: 'auto', top: '24px', maxWidth: '390px' };
const HOME_SPOT = { right: 'auto', left: '40px', bottom: '40px', top: 'auto', maxWidth: '588px' };
function covers(r) {
  const host = chip && chip.parentNode;
  if (!host) return false;
  const els = host.querySelectorAll('button,a[href],input,select,textarea,[data-tap],[role="button"],[data-day],.lc-clock');
  for (let i = 0; i < els.length; i++) {
    const e = els[i];
    if (e === chip || chip.contains(e) || e.hasAttribute('data-notice')) continue;
    const b = e.getBoundingClientRect();
    if (!b.width || !b.height) continue;
    if (b.left < r.right - 4 && b.right > r.left + 4 && b.top < r.bottom - 4 && b.bottom > r.top + 4) return true;
  }
  return false;
}
function place() {
  if (!chip || chip.style.display === 'none' || !chip.isConnected) return;
  find();
  window.dispatchEvent(new Event('timer-chip-changed'));
}
function find() {
  const order = route === 'timers' ? [SPOTS[1], SPOTS[0], SPOTS[2]] : route === 'home' ? [HOME_SPOT].concat(SPOTS)
    : route === 'photos' ? [GALLERY_SPOT].concat(SPOTS) : SPOTS;
  chip.style.marginLeft = '';
  for (let narrow = 0; narrow < 2; narrow++) {
    for (let i = 0; i < order.length; i++) {
      Object.assign(chip.style, order[i]);
      if (narrow) chip.style.maxWidth = NARROW;
      if (!covers(chip.getBoundingClientRect())) return;
    }
  }
  Object.assign(chip.style, TOP_MIDDLE);
  chip.style.marginLeft = `${-Math.round(chip.offsetWidth / 2)}px`;
  if (!covers(chip.getBoundingClientRect())) return;
  chip.style.marginLeft = '';
  Object.assign(chip.style, order[0]);
}
function placeSoon(ms) { clearTimeout(placeTimer); placeTimer = setTimeout(place, ms); }

function cookingNow(on = route) {
  const now = Date.now();
  return on === 'recipe' ? [] : cookingTimers().filter((c) => c.end > now || now - c.end < ringMs());
}
const chipTimers = (now) => timers().filter((t) => state(t) !== 'stopped' && !(missed(t) && now - t.end > 60 * 60 * 1000));
function chipHidden(on) {
  const now = Date.now();
  const cooks = cookingNow(on);
  const ring = ringingNow().length > 0 || cooks.some((c) => c.end <= now);
  const full = now < fullUntil && on !== 'timers';
  const count = chipTimers(now).length + cooks.length;
  if (on === 'night') return true;
  return !full && (!count || (on === 'recipe' && !ring) || (on === 'timers' && !cooks.length));
}
export const chipShowsOn = (name) => !chipHidden(name);
export function onChipChanged(cb) {
  window.addEventListener('timer-chip-changed', cb);
  return () => window.removeEventListener('timer-chip-changed', cb);
}
export function ringingNames() {
  const now = Date.now();
  return ringingNow().map((t) => t.label).concat(cookingNow().filter((c) => c.end <= now).map((c) => c.label));
}
export const ringingText = () => namesText(ringingNames());
export function stopAllRinging() { stopRinging(); stopCooking(); }

let wasRinging = false;

let keptRunning = null;
function keepRunning(on) {
  if (on === keptRunning) return;
  keptRunning = on;
  try { if (window.TabletNative && window.TabletNative.keepRunning) window.TabletNative.keepRunning(on); } catch (e) { }
}

const RING_GAP = 2500, RING_GAP_INSISTENT = 1500, INSIST_AFTER = 30 * 1000;
function ringGap(rung, cookDone) {
  if (!display().alarmInsist) return RING_GAP;
  const ends = rung.map((t) => t.end).concat(cookDone.map((c) => c.end));
  const first = ends.length ? Math.min.apply(null, ends) : Date.now();
  return Date.now() - first >= INSIST_AFTER ? RING_GAP_INSISTENT : RING_GAP;
}

export function startTimers() {
  chip = document.createElement('button');
  chip.setAttribute('data-timer-chip', '');
  chip.style.cssText = 'position:absolute;right:24px;bottom:24px;z-index:50;display:none;align-items:center;gap:12px;'
    + 'min-height:64px;max-width:620px;padding:0 26px;border:none;border-radius:999px;font:600 22px Inter,sans-serif;cursor:pointer;'
    + 'box-shadow:0 6px 20px rgba(0,0,0,.18);font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden';
  const cooking = cookingNow;
  chip.addEventListener('click', () => {
    ensureAudio();
    const cooks = cooking();
    const cookRing = cooks.some((c) => c.end <= Date.now());
    if (ringing() || cookRing) { stopRinging(); stopCooking(); }
    else if (timers().some((t) => state(t) !== 'stopped') || Date.now() < fullUntil) location.hash = '#/timers';
    else if (cooks.length) location.hash = `#/recipe/${encodeURIComponent(cooks[0].recipe)}`;
  });
  addEventListener('pointerdown', ensureAudio, true);

  const big = (s) => `<span style="font-size:28px;font-weight:700">${s}</span>`;
  const small = (s) => `<span style="opacity:.85;overflow:hidden;text-overflow:ellipsis">${esc(s)}</span>`;
  const tick = () => {
    if (keptRunning === false && document.hidden) return;
    const now = Date.now();
    const list = chipTimers(now);
    const cooks = cooking();
    const cookDone = cooks.filter((c) => c.end <= now);
    const rung = ringingNow();
    const ring = rung.length > 0 || cookDone.length > 0;
    if (display().alarmHeadsUp && !ring) {
      list.forEach((t) => {
        const togo = t.end - now;
        const key = `${t.id}:${t.end}`;
        if (state(t) === 'running' && t.secs >= 300 && togo <= 60000 && togo > 40000 && !headsUpGiven[key]) { headsUpGiven[key] = 1; softChime(); }
      });
    }
    const full = now < fullUntil && route !== 'timers';
    const count = list.length + cooks.length;
    const hide = chipHidden(route);
    chip.style.display = hide ? 'none' : 'inline-flex';
    if (hide !== wasHidden) window.dispatchEvent(new Event('timer-chip-changed'));
    if (!hide) {
      if (wasHidden) placeSoon(0);
      const running = list.filter((t) => state(t) === 'running').map((t) => ({ end: t.end, label: t.named ? t.label : '' }))
        .concat(cooks.filter((c) => c.end > now).map((c) => ({ end: c.end, label: c.label }))).sort((a, b) => a.end - b.end);
      const paused = list.filter((t) => state(t) === 'paused');
      const done = list.filter((t) => state(t) === 'done');
      const more = (n) => (n > 0 ? `<span style="opacity:.85;flex:none">· ${n} more</span>` : '');
      let html;
      if (ring) {
        const names = rung.map((t) => t.label).concat(cookDone.map((c) => c.label));
        html = `<span>⏰ Time’s up!</span>${small(namesText(names))}<span>· Tap to stop</span>`;
      } else if (full) {
        html = `<span>All ${MAX} timers are in use.</span>${small('Tap to see them')}`;
      } else if (running.length) {
        html = `<span>⏱</span>${big(fmt(running[0].end - now))}${running[0].label ? small(running[0].label) : ''}${more(count - 1)}`;
      } else if (paused.length) {
        html = `<span>⏸</span>${big(fmt(left(paused[0])))}${small(paused[0].named ? `${paused[0].label} · paused` : 'paused')}${more(count - 1)}`;
      } else if (done.length) {
        html = `<span>✓</span>${small(done[0].named ? done[0].label : 'Timer')}<span>finished at ${esc(whenText(done[0].end))}</span>${more(count - 1)}`;
      } else html = '';
      const BIG = /(<span style="font-size:28px;font-weight:700">)([^<]*)/;
      const digits = BIG.exec(html);
      const sameShape = digits && chip.__html && html.replace(BIG, '$1') === chip.__html.replace(BIG, '$1');
      const digitsEl = sameShape && chip.querySelector('span[style*="font-size:28px"]');
      if (chip.__html !== html && digitsEl) {
        chip.__html = html;
        digitsEl.textContent = digits[2];
      } else if (chip.__html !== html) {
        const longer = !chip.__html || html.length !== chip.__html.length;
        chip.__html = html;
        chip.innerHTML = html;
        if (longer && !/^<span>⏱/.test(html)) placeSoon(50);
      }
      const dim = route === 'night' && !ring && !full;
      chip.style.background = ring || full ? 'var(--accent)' : dim ? '#231B12' : '#1D2430';
      chip.style.color = dim ? '#D2B48C' : '#FFFFFF';
      chip.style.boxShadow = dim ? 'none' : '0 6px 20px rgba(0,0,0,.18)';
      chip.style.opacity = ring && Math.floor(Date.now() / 500) % 2 ? '.75' : '1';
    }
    wasHidden = hide;
    keepRunning(ring || cooks.length > 0 || list.some((t) => state(t) === 'running'));
    if (ring !== wasRinging) { wasRinging = ring; window.dispatchEvent(new Event('alarm-changed')); }
    if (ring && Date.now() - lastBeep > ringGap(rung, cookDone)) { lastBeep = Date.now(); beep(); }
  };
  setInterval(tick, 250);
  onTimersChanged(tick);
  tick();
}
export function setRoute(name) {
  route = name;
  placeSoon(500);
  clearTimeout(lateTimer);
  lateTimer = setTimeout(place, 3000);
}
