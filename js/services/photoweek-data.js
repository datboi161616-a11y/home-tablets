import { display } from './display.js';
import { isTablet, getPhotos, thumbnail } from './tablet-photos.js';
import { photos as samplePhotos } from './family-sample.js';

const KEY = 'photoweek.v1';
const EVENT = 'photoweek-changed';
const KEEP = 160;

const two = (n) => String(n).padStart(2, '0');
const dayAt = (ms, plus = 0) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + plus); };

export function weekStartOf(ms, ws = 1) {
  const d = dayAt(ms);
  return dayAt(d, -((d.getDay() - ws + 7) % 7)).getTime();
}
export const dayKey = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
export const weekKey = (ms, ws = 1) => dayKey(weekStartOf(ms, ws));
export function keyStart(key) {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(String(key));
  return m ? new Date(+m[1], +m[2] - 1, +m[3]).getTime() : NaN;
}
export function weekInfo(start) {
  const mid = dayAt(start, 3);
  const dayOfYear = Math.round((mid - new Date(mid.getFullYear(), 0, 1)) / 864e5);
  return { year: mid.getFullYear(), week: Math.floor(dayOfYear / 7) + 1, month: mid.getMonth() };
}
export function weeksOfYear(year, ws = 1) {
  const out = [];
  let mid = new Date(year, 0, 1);
  while (mid.getDay() !== (ws + 3) % 7) mid = dayAt(mid, 1);
  for (; mid.getFullYear() === year; mid = dayAt(mid, 7)) {
    const start = dayAt(mid, -3).getTime();
    out.push({ key: dayKey(start), start, end: dayAt(start, 6).getTime(), week: out.length + 1, month: mid.getMonth() });
  }
  return out;
}
export function weekRange(start) {
  const a = new Date(start), b = dayAt(start, 6);
  const mon = (d) => d.toLocaleDateString('en-US', { month: 'short' });
  return a.getMonth() === b.getMonth() ? `${mon(a)} ${a.getDate()} – ${b.getDate()}` : `${mon(a)} ${a.getDate()} – ${mon(b)} ${b.getDate()}`;
}
export function askWeek(now, ws = 1) {
  const day = new Date(now).getDay();
  if (day > 1) return null;
  return weekKey(dayAt(now, -(day + 1)).getTime(), ws);
}
export function showYear(now) {
  const d = new Date(now);
  if (d.getMonth() === 11 && d.getDate() >= 28) return d.getFullYear();
  if (d.getMonth() === 0 && d.getDate() <= 7) return d.getFullYear() - 1;
  return null;
}
export function photosInWeek(album, start) {
  const end = dayAt(start, 7).getTime();
  return album.filter((p) => p.added >= start && p.added < end).sort((a, b) => b.added - a.added);
}
export function tidyPicks(raw, ws = 1) {
  const out = {};
  Object.keys(raw && typeof raw === 'object' ? raw : {}).sort().slice(-KEEP).forEach((k) => {
    const start = keyStart(k);
    const p = raw[k];
    if (isNaN(start) || !p || typeof p.id !== 'string' || !p.id) return;
    out[weekKey(start, ws)] = { id: p.id.slice(0, 300), at: +p.at || 0 };
  });
  return out;
}
export function yearSlots(year, ws, picks, album, now) {
  const byId = {};
  album.forEach((p) => { byId[p.id] = p; });
  const thisWeek = weekStartOf(now, ws);
  return weeksOfYear(year, ws).map((w) => {
    const pick = picks[w.key];
    const photo = (pick && byId[pick.id]) || null;
    const when = w.start === thisWeek ? 'now' : w.start < thisWeek ? 'past' : 'ahead';
    return { ...w, photo, when, open: !photo && when !== 'ahead' && photosInWeek(album, w.start).length > 0 };
  });
}

const ws = () => (display().weekStart === 0 ? 0 : 1);

export function album() {
  const list = isTablet()
    ? getPhotos().filter((p) => !p.video)
    : samplePhotos.filter((p) => !p.video).map((p) => ({ id: p.id, art: p.art, name: p.addedBy, added: p.added }));
  return list.sort((a, b) => (b.added || 0) - (a.added || 0));
}

function read() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    return tidyPicks(s && s.v === 1 ? s.picks : null, ws());
  } catch (e) { return {}; }
}
function write(picks) {
  try { localStorage.setItem(KEY, JSON.stringify({ v: 1, picks: tidyPicks(picks, ws()) })); } catch (e) { }
  window.dispatchEvent(new Event(EVENT));
}

export const picks = () => read();
export function setPick(key, id) {
  if (isNaN(keyStart(key)) || !id) return;
  const all = read();
  all[key] = { id: String(id), at: Date.now() };
  write(all);
}
export function clearPick(key) {
  const all = read();
  if (!all[key]) return;
  delete all[key];
  write(all);
}

export function thisWeek(now = Date.now()) {
  const start = weekStartOf(now, ws());
  return { key: dayKey(start), start, ...weekInfo(start) };
}
export function dueWeek(now = Date.now()) {
  const key = askWeek(now, ws());
  if (!key) return null;
  const slot = slotsFor(weekInfo(keyStart(key)).year, now).find((s) => s.key === key);
  return slot && slot.open ? slot : null;
}
export function slotsFor(year, now = Date.now()) {
  return yearSlots(year, ws(), read(), album(), now);
}
export const weekPhotos = (key) => photosInWeek(album(), keyStart(key));

export function homeLine(now = Date.now()) {
  const due = dueWeek(now);
  if (due) {
    return {
      text: 'Photo of the week',
      href: '#/photoweek',
      tone: new Date(now).getDay() === 0 ? 'due' : 'late',
      photos: photosInWeek(album(), due.start).slice(0, 3).map((p) => ({ src: p.src || '', art: p.art || '' })),
    };
  }
  const year = showYear(now);
  if (year && slotsFor(year, now).some((s) => s.photo)) return { text: `Our ${year}`, href: `#/photoweek/play/${year}`, tone: 'info' };
  return null;
}

export function menuCard(now = Date.now()) {
  const week = thisWeek(now);
  const slots = slotsFor(week.year, now);
  const done = slots.filter((s) => s.photo);
  const due = dueWeek(now);
  const here = slots.find((s) => s.key === week.key);
  const open = due || (here && here.open ? here : null);
  const shown = (here && here.photo) || (done.length ? done[done.length - 1].photo : null);
  const card = {
    title: 'Photo of the week',
    lines: [`Week ${week.week}`, `${done.length} of ${slots.length} weeks`],
    badge: due ? 1 : 0,
  };
  const last = showYear(now);
  if (open) card.action = { label: 'Pick one', href: '#/photoweek' };
  else if (done.length) card.action = { label: `Our ${week.year}`, href: '#/photoweek/year' };
  else if (last && last !== week.year && slotsFor(last, now).some((s) => s.photo)) card.action = { label: `Our ${last}`, href: `#/photoweek/play/${last}` };
  if (shown) card.photo = { src: shown.src || '', art: shown.art || '' };
  return card;
}

const escHtml = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function menuCardHtml(now = Date.now()) {
  const c = menuCard(now);
  const p = c.photo;
  const box = 'position:absolute;left:26px;right:26px;top:96px;bottom:100px;border-radius:18px;overflow:hidden;box-sizing:border-box';
  const pic = p
    ? `<div data-pw-card style="${box};background:${escHtml(p.art || '#E4DACB')};background-size:cover;background-position:center"></div>`
    : `<div style="${box};border:3px dashed #C9B8A4;display:flex;align-items:center;justify-content:center"><svg width="56" height="56" viewBox="0 0 24 24" fill="#E2683C" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.8-4.9 4.6 1.3 6.5L12 17.2 6.1 20.4l1.3-6.5L2.5 9.3l6.6-.8z"/></svg></div>`;
  if (p && p.src) {
    thumbnail(p.src, { w: 288, h: 304 }).then((url) => {
      const n = document.querySelector('[data-pw-card]');
      if (url && n) n.style.backgroundImage = `url("${url}")`;
    });
  }
  return `<div class="lc-head"><span class="lc-name">${escHtml(c.title)}</span></div>
    <div class="lc-sub">${escHtml(c.lines.join(' · '))}</div>${pic}
    ${c.action ? `<div class="lc-go" data-go="${escHtml(c.action.href)}" style="background:#E2683C;color:#fff;font-weight:700">${escHtml(c.action.label)}</div>` : ''}`;
}

export function onChanged(cb) {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}
