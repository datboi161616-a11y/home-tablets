import { metered } from './metered.js';
import { timeText, display } from './display.js';
import { events as holidays } from '../config.js';
import { getFamily, fetchCalendarFeeds } from './family.js';
import { expandEvents, calendarName } from './ics.js';
import { myEventsOn } from './my-events.js';

export const KINDS = {
  family: { label: 'Calendar' },
  house: { label: 'Other calendars', color: '#2D5BA8' },
  cal3: { label: 'Calendar 3', color: '#7B4FA0' },
  cal4: { label: 'Calendar 4', color: '#2F7484' },
  cal5: { label: 'Calendar 5', color: '#9A5B13' },
  cal6: { label: 'Calendar 6', color: '#A63A5E' },
  tablet: { label: 'Added here', color: '#3E7D6E' },
  birthday: { label: 'Birthdays', color: '#1D2430' },
  holiday: { label: 'Holidays', color: '#7A8594' },
};
const LINK_KINDS = ['family', 'house', 'cal3', 'cal4', 'cal5', 'cal6'];

const CACHE_KEY = 'calendar-cache-v1';
const REFRESH_MS = 30 * 60 * 1000;
export const BACK_WEEKS = 4;
const AHEAD_DAYS = 53 * 7;
const MAX_SAVED = 5000;
const DAY = 86400000;

const midnight = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const dayDiff = (a, b) => Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / DAY);
const keyOf = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const loose = (s) => String(s).toLowerCase().replace(/\(observed\)/g, '').replace(/[’'`.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().replace(/ (day|sunday)$/, '');
const sameName = (a, b) => loose(a) === loose(b);

export function fmtTime(d) {
  return timeText(d);
}

export function startOfWeek(date = new Date()) {
  const d = midnight(date);
  const first = display().weekStart === 0 ? 0 : 1;
  d.setDate(d.getDate() - ((d.getDay() - first + 7) % 7));
  return d;
}

export function weekdayNames() {
  const start = startOfWeek(new Date());
  const out = [];
  for (let i = 0; i < 7; i++) out.push(addDays(start, i).toLocaleDateString('en-US', { weekday: 'short' }));
  return out;
}

export function ordinal(n) {
  const t = n % 100;
  const end = t >= 11 && t <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' })[n % 10] || 'th';
  return `${n}${end}`;
}

let cache = null;
function readCache() {
  if (cache) return cache;
  try { cache = JSON.parse(localStorage.getItem(CACHE_KEY)) || null; } catch (e) { cache = null; }
  if (!cache || !Array.isArray(cache.events)) cache = { at: 0, sig: '', error: '', events: [] };
  return cache;
}
function writeCache(c) {
  cache = c;
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(c)); } catch (e) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(Object.assign({}, c, { events: c.events.slice(0, Math.ceil(c.events.length / 2)) }))); } catch (e2) { }
  }
}

const calendarsOf = (fam) => (fam.calendars || []).filter((c) => c && c.url);
const signature = (fam) => JSON.stringify(calendarsOf(fam).map((c) => [c.name || '', c.url]));

let memo = { from: null, sig: '', list: [], byDay: {} };
function feedIndex() {
  const c = readCache();
  const sig = signature(getFamily());
  if (memo.from === c && memo.sig === sig) return memo;
  const list = c.sig !== sig ? [] : c.events.map((x) => ({ title: x.t, start: new Date(x.s), end: new Date(x.e), allDay: !!x.a, location: x.l || '', kind: x.k || 'family', calendar: x.f || '' }));
  const byDay = {};
  list.forEach((e) => {
    let d = midnight(e.start);
    for (let n = 0; n < 62 && (d < e.end || n === 0); n++, d = addDays(d, 1)) (byDay[keyOf(d)] = byDay[keyOf(d)] || []).push(e);
  });
  memo = { from: c, sig, list, byDay };
  return memo;
}

function feedEvents() {
  return feedIndex().list;
}

function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return [month, day];
}
function holidayOn(h, d) {
  const m = d.getMonth() + 1, day = d.getDate();
  if (h.easter != null) {
    const [em, ed] = easter(d.getFullYear());
    const e = new Date(d.getFullYear(), em - 1, ed + h.easter);
    return e.getMonth() + 1 === m && e.getDate() === day;
  }
  if (h.month !== m) return false;
  if (h.weekday == null) return h.day === day;
  if (d.getDay() !== h.weekday) return false;
  const nth = Math.floor((day - 1) / 7) + 1;
  if (h.nth > 0) return nth === h.nth;
  return day + 7 > new Date(d.getFullYear(), m, 0).getDate();
}

function datedOn(d, feedTitles) {
  const m = d.getMonth() + 1, day = d.getDate();
  const leapless = m === 2 && day === 28 && new Date(d.getFullYear(), 1, 29).getMonth() !== 1;
  const out = [];
  (getFamily().dates || []).forEach((x) => {
    if (!x.name || +x.month !== m) return;
    if (+x.day === day || (leapless && +x.day === 29)) {
      const age = x.kind === 'birthday' && +x.year >= 1900 ? d.getFullYear() - x.year : 0;
      out.push({ title: x.name, kind: x.kind === 'birthday' ? 'birthday' : 'event', turns: age > 0 && age < 130 ? age : 0 });
    }
  });
  holidays.forEach((h) => {
    if (holidayOn(h, d) && !feedTitles.some((t) => sameName(t, h.name)) && !out.some((o) => sameName(o.title, h.name))) {
      out.push({ title: h.name, kind: 'holiday' });
    }
  });
  return out;
}

const KIND_ORDER = { holiday: 0, birthday: 1, event: 2 };

function daysTouched(e) {
  const lastMoment = e.allDay ? new Date(e.end.getTime() - 1) : new Date(Math.max(e.start.getTime(), e.end.getTime() - 1));
  return Math.max(1, dayDiff(e.start, lastMoment) + 1);
}

function itemsOn(d) {
  const dayStart = midnight(d), dayEnd = addDays(dayStart, 1);
  const list = [];
  (feedIndex().byDay[keyOf(dayStart)] || []).forEach((e) => {
    if (!(e.start < dayEnd && (e.end > dayStart || (e.end - e.start === 0 && e.start >= dayStart)))) return;
    if (list.some((o) => o.start - e.start === 0 && sameName(o.title, e.title))) return;
    let time, sort;
    if (e.allDay) { time = 'All day'; sort = -1; } else if (e.start >= dayStart) {
      time = fmtTime(e.start); sort = e.start.getHours() * 60 + e.start.getMinutes();
    } else if (e.end >= dayEnd) { time = 'All day'; sort = -1; } else { time = `Until ${fmtTime(e.end)}`; sort = -0.5; }
    const span = daysTouched(e);
    list.push({ title: e.title, time, kind: e.kind, sort, start: e.start, end: e.end, allDay: time === 'All day', location: e.location || '',
      calendar: e.calendar || '', dayOf: span > 1 ? dayDiff(e.start, dayStart) + 1 : 0, ofDays: span > 1 ? span : 0,
      endTime: !e.allDay && e.end > e.start && e.end <= dayEnd ? fmtTime(e.end) : '' });
  });
  myEventsOn(dayStart).forEach((e) => {
    list.push({ id: e.id, title: e.title, time: e.allDay ? 'All day' : fmtTime(e.start), kind: 'tablet',
      sort: e.allDay ? -1 : e.start.getHours() * 60 + e.start.getMinutes(), start: e.start, end: e.end, allDay: e.allDay, location: '',
      repeat: e.repeat || 'none', endTime: e.allDay ? '' : fmtTime(e.end), who: e.who || [], tag: e.tag || 'plan' });
  });
  myEventsOn(addDays(dayStart, -1)).forEach((e) => {
    if (e.allDay || e.end <= dayStart) return;
    const whole = e.end >= dayEnd;
    list.push({ id: e.id, title: e.title, time: whole ? 'All day' : `Until ${fmtTime(e.end)}`, kind: 'tablet', sort: whole ? -1 : -0.5,
      start: e.start, end: e.end, allDay: whole, location: '', repeat: e.repeat || 'none', endTime: '', who: e.who || [], tag: e.tag || 'plan' });
  });
  datedOn(d, list.map((x) => x.title)).forEach((x) => {
    list.push({ title: x.title, time: x.turns ? `Turns ${x.turns}` : 'All day', kind: x.kind, sort: -1, start: dayStart, end: dayEnd, allDay: true, turns: x.turns || 0 });
  });
  const rank = (x) => (x.kind in KIND_ORDER ? KIND_ORDER[x.kind] : 3);
  return list.sort((a, b) => a.sort - b.sort || (a.sort === -1 ? rank(a) - rank(b) : 0));
}

export function getWeek(date = new Date()) {
  const start = startOfWeek(date);
  const out = [];
  for (let i = 0; i < 7; i++) out.push(getDay(addDays(start, i)));
  return out;
}

export function getDay(date) {
  const d = midnight(date);
  const now = new Date();
  return {
    date: d,
    dow: d.toLocaleDateString('en-US', { weekday: 'short' }),
    num: d.getDate(),
    isToday: d.getTime() === midnight(now).getTime(),
    events: itemsOn(d).map((e) => ({ id: e.id || '', time: e.time, endTime: e.endTime || '', title: e.title, location: e.location || '',
      kind: e.kind === 'event' ? 'family' : e.kind, allDay: !!e.allDay, calendar: e.calendar || '', dayOf: e.dayOf || 0, ofDays: e.ofDays || 0,
      repeat: e.repeat || '', over: !e.allDay && !!e.end && e.end <= now && e.end > e.start, start: e.start, end: e.end, turns: e.turns || 0,
      who: e.who || [], tag: e.tag || '' })),
  };
}

export function nextAfter(date) {
  const today = midnight(new Date());
  const from = addDays(midnight(date), 1);
  for (let i = 0; i < 366; i++) {
    const d = addDays(from, i);
    const e = itemsOn(d).filter((x) => !(x.start < d))[0];
    if (e) return { name: e.title, date: d, days: dayDiff(today, d), turns: e.turns || 0 };
  }
  return null;
}

export function linkedCalendars() {
  const fam = getFamily();
  const c = readCache();
  const names = c.sig === signature(fam) && Array.isArray(c.names) ? c.names : [];
  return calendarsOf(fam).slice(0, LINK_KINDS.length).map((x, i) => ({ name: names[i] || x.name || `Calendar ${i + 1}`, kind: LINK_KINDS[i] }));
}

export function upcoming(n = 3) {
  const now = new Date();
  const today = midnight(now);
  const feeds = feedEvents();
  const out = [];
  for (let i = 0; i < 366 && out.length < n; i++) {
    const d = addDays(today, i);
    itemsOn(d, feeds).forEach((e) => {
      if (e.end && e.end <= now && !(e.allDay && i === 0)) return;
      if (e.start < d && i > 0) return;
      if (out.some((o) => o.days === i && sameName(o.name, e.title))) return;
      out.push({ name: e.title, date: e.start < d ? d : e.start, days: i, kind: e.kind, turns: e.turns || 0, allDay: !!e.allDay, who: e.who || [], tag: e.tag || '' });
    });
  }
  return out.slice(0, n);
}

export function nextBigThing() {
  const today = midnight(new Date());
  for (let i = 0; i < 367; i++) {
    const d = addDays(today, i);
    const x = datedOn(d, [])[0];
    if (x) {
      return { name: x.title, where: '', label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), days: i, date: d, turns: x.turns || 0 };
    }
  }
  return null;
}

export function thisWeekCount() {
  const today = midnight(new Date());
  const end = addDays(startOfWeek(today), 7);
  let count = 0;
  for (let d = today; d < end; d = addDays(d, 1)) {
    count += itemsOn(d).filter((e) => d.getTime() === today.getTime() || !(e.start < d)).length;
  }
  return count;
}

export function firstTomorrow() {
  const items = itemsOn(addDays(midnight(new Date()), 1), feedEvents());
  const timed = items.filter((e) => !e.allDay);
  const e = timed[0] || items[0];
  return e ? { title: e.title, time: e.time } : null;
}

export function calendarStatus() {
  const fam = getFamily();
  const c = readCache();
  const links = calendarsOf(fam).length;
  const current = c.sig === signature(fam);
  return {
    configured: links > 0 || (fam.dates || []).length > 0,
    calendars: links,
    lastError: links && current ? c.error || '' : '',
    updatedAt: c.at ? new Date(c.at) : null,
    savedAt: links && current && c.okAt ? new Date(c.okAt) : null,
    checking: !!inFlight,
  };
}

function problemWords(name, error) {
  const e = String(error || '');
  if (/HTTP (401|403|404|410)/.test(e)) return `The link for ${name} has stopped working. Make a new one on the phone page`;
  if (/isn.?t a calendar/i.test(e)) return `The link for ${name} isn’t a calendar link`;
  if (/too large/i.test(e)) return `${name} is too big to show`;
  return `Couldn’t reach ${name}`;
}

let inFlight = null;

export function refreshCalendars(force = false) {
  if (inFlight) return inFlight;
  const fam = getFamily();
  const sig = signature(fam);
  const old = readCache();
  if (!force && old.sig === sig && Date.now() - old.at < REFRESH_MS) return Promise.resolve();

  const links = calendarsOf(fam);
  if (!links.length) {
    if (old.sig === sig && !old.events.length && !old.error) { writeCache(Object.assign(old, { at: Date.now() })); return Promise.resolve(); }
    writeCache({ at: Date.now(), sig, error: '', events: [] });
    window.dispatchEvent(new Event('calendar-updated'));
    return Promise.resolve();
  }

  let same = false;
  inFlight = fetchCalendarFeeds()
    .then((feeds) => {
      const today = midnight(new Date());
      const from = addDays(startOfWeek(today), -7 * BACK_WEEKS);
      const to = addDays(today, AHEAD_DAYS);
      const sameLinks = old.sig === sig;
      const events = [];
      const problems = [];
      const names = [];
      if (!feeds.length) problems.push(links.length > 1 ? 'Couldn’t reach your calendars' : 'Couldn’t reach your calendar');
      feeds.forEach((f, i) => {
        const set = (links[i] && links[i].name) || f.name || '';
        const own = typeof f.ics === 'string' ? calendarName(f.ics) : '';
        const name = (!set || /^calendar\s*\d*$/i.test(set)) && own && own.indexOf('@') < 0 ? own.slice(0, 30) : set || `Calendar ${i + 1}`;
        names[i] = name;
        const kind = LINK_KINDS[i] || 'house';
        let list = null;
        if (typeof f.ics === 'string' && /BEGIN:VCALENDAR/i.test(f.ics)) {
          try {
            list = expandEvents(f.ics, from, to).map((e) => ({ t: e.title, s: e.start.getTime(), e: e.end.getTime(), a: e.allDay ? 1 : 0, l: e.location || '', f: name, i, k: kind }));
          } catch (err) { console.error('calendar', name, err); }
        }
        if (f.ok === false || !list) problems.push(problemWords(name, f.error));
        if (!list) {
          list = sameLinks ? old.events.filter((x) => (x.i != null ? x.i === i : x.f === name)).map((x) => Object.assign({}, x, { f: name, i, k: kind })) : [];
        }
        events.push.apply(events, list);
      });
      if (!feeds.length && sameLinks) events.push.apply(events, old.events);
      events.sort((a, b) => a.s - b.s);
      const kept = events.length > MAX_SAVED ? events.filter((x) => x.e >= today.getTime()).slice(0, MAX_SAVED) : events;
      const error = problems.join(' · ');
      const okAt = problems.length ? (sameLinks ? old.okAt || 0 : 0) : Date.now();
      const at = problems.length ? Date.now() - REFRESH_MS + 5 * 60 * 1000 : Date.now();
      const keptNames = names.length ? names : (sameLinks && old.names) || [];
      same = sameLinks && error === (old.error || '') && okAt === (old.okAt || 0)
        && JSON.stringify(keptNames) === JSON.stringify(old.names || []) && JSON.stringify(kept) === JSON.stringify(old.events);
      if (same) writeCache(Object.assign(old, { at }));
      else writeCache({ at, sig, error, events: kept, okAt, names: keptNames });
    })
    .catch((err) => { console.error('calendar refresh', err); })
    .then(() => {
      inFlight = null;
      if (!same) window.dispatchEvent(new Event('calendar-updated'));
    });
  return inFlight;
}

setTimeout(() => refreshCalendars(), 0);
setInterval(() => { if (!metered()) refreshCalendars(); }, 5 * 60 * 1000);
window.addEventListener('tablet-family', () => { setTimeout(() => refreshCalendars(true), 0); });
