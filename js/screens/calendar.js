import { minutesText, timeText } from '../services/display.js';
import { settings } from '../config.js';
import { flushCompat } from '../compat.js';
import { getWeek, getDay, nextAfter, nextBigThing, calendarStatus, refreshCalendars, linkedCalendars, startOfWeek, weekdayNames, KINDS, BACK_WEEKS } from '../services/calendar-data.js';
import { eventIcon } from '../art.js';
import { saveMyEvent, removeMyEvent, getMyEvent, myEvents, isoDay, fromIso, restoreMyEvent, skipMyEventOn, endMyEventBefore, recentTitles } from '../services/my-events.js';
import { getPhotos, thumbnail, isTablet } from '../services/tablet-photos.js';
import { photos as samplePhotos } from '../services/family-sample.js';
import { topBar, esc, people, personColor, phoneCode, wirePhoneCodes, season, seasonLayer } from './ui.js';
import { backHref, backLabel } from '../services/nav.js';
import { openKeyboard, keyboardStyle } from './keyboard.js';
import { tripsBetween, getTrip, trips as tripsAhead, tripArt, daysBetween, town, onChanged as onTripsChanged } from '../services/trips-data.js';
import { extraOn } from '../services/extras.js';

let timer, onUpdate, onPhotos, undoTimer, stopCodes, stopTrips;
let view = 'month';
let weekOffset = 0;
let monthOffset = 0;
let form = null;
let sheet = '';
let stale = false;
let undo = null;
let checking = false;
let album = null;
const MAX_AHEAD = 52;
const MIN_WEEK = -BACK_WEEKS;
const MAX_MONTH = 12;
const DAY = 86400000;
const GOLD = '#FFCF7A';

const TAGS = {
  plan: { label: 'Plan', color: '#7A6CB8' },
  appointment: { label: 'Appointment', color: '#5B7FD6' },
  out: { label: 'Going out', short: 'Out', color: '#D05C8E' },
  trip: { label: 'Trip', color: '#3E9BC0' },
  birthday: { label: 'Birthday', color: '#C9892B' },
  reminder: { label: 'Reminder', color: '#8C7A6B' },
};
const colorOf = (kind) => (kind === 'family' ? settings.accent : kind === 'birthday' ? '#C9892B' : (KINDS[kind] && KINDS[kind].color) || '#2D5BA8');
function colorOfEvent(e) {
  if (e.kind !== 'tablet') return colorOf(e.kind);
  if (e.who && e.who.length === 1) return personColor(e.who[0]);
  return (TAGS[e.tag] || TAGS.plan).color;
}

const OCCASION = /christmas|xmas|eve|thanksgiving|labor day|birthday|bday|valentine|anniversar|wedding|mother|father|patrick|easter|halloween|independence|memorial|veteran|president|new year/i;
function iconFor(e, size) {
  if (e.kind === 'birthday') return eventIcon(OCCASION.test(e.title) ? e.title : 'birthday', size);
  if (e.kind === 'holiday' || OCCASION.test(e.title)) return eventIcon(e.title, size);
  return '';
}
const iconBadge = (e) => { const i = iconFor(e, 18); return i ? `<span class="kc-badge">${i}</span>` : ''; };

const midnightOf = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const shiftDay = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const dayDiff = (a, b) => Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / DAY);
const weekStart = () => shiftDay(startOfWeek(new Date()), weekOffset * 7);
const monthStart = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth() + monthOffset, 1); };
const monthsFromNow = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };
const thisYear = (d) => d.getFullYear() === new Date().getFullYear();

function photosByDay() {
  if (album) return album;
  let list;
  if (isTablet()) {
    list = getPhotos().filter((p) => !p.video).map((p) => ({ src: p.src, art: '', caption: p.caption || '', name: p.name || '', added: +p.added || 0 }));
  } else {
    const noon = midnightOf(new Date()).getTime() + 12 * 3600000;
    const back = [0, 1, 7, 20];
    list = samplePhotos.map((p, i) => ({ src: p.src || '', art: p.art || '', caption: p.title || p.caption || '', name: p.addedBy || '',
      added: +p.added || noon - (back[i % back.length] + Math.floor(i / back.length) * 31) * DAY }));
  }
  const byDay = {};
  let oldest = 0;
  list.forEach((p) => {
    if (!(p.added > 0)) return;
    const k = isoDay(new Date(p.added));
    (byDay[k] = byDay[k] || []).push(p);
    if (!oldest || p.added < oldest) oldest = p.added;
  });
  album = { byDay, oldest: oldest ? new Date(oldest) : null };
  return album;
}
const photosOn = (d) => photosByDay().byDay[isoDay(d)] || [];
function bestPhoto(d) {
  const list = photosOn(d);
  return list.filter((p) => p.caption)[0] || list[0] || null;
}
function photoBox(p, cls, w, h) {
  if (p.src) return `<div class="${cls}" data-thumb="${esc(p.src)}" data-tw="${w}" data-th="${h}"></div>`;
  return `<div class="${cls}" style="background:${esc(p.art)}"></div>`;
}
function loadThumbs(el) {
  el.querySelectorAll('[data-thumb]').forEach((node) => {
    const src = node.dataset.thumb;
    node.removeAttribute('data-thumb');
    thumbnail(src, { w: +node.dataset.tw || 200, h: +node.dataset.th || 160, wanted: () => node.isConnected }).then((url) => {
      if (!node.isConnected) return;
      if (url) { node.style.backgroundImage = `url(${url})`; node.classList.add('in'); } else if (url === '') {
        const cell = node.closest('.has-ph');
        if (cell) cell.classList.remove('has-ph');
      }
    });
  });
}
function minMonth() {
  const o = photosByDay().oldest;
  return Math.max(-24, Math.min(-1, o ? monthsFromNow(o) : -1));
}

function memory() {
  const t = midnightOf(new Date());
  const tries = [];
  for (let y = 1; y <= 10; y++) tries.push([new Date(t.getFullYear() - y, t.getMonth(), t.getDate()), `On this day, ${t.getFullYear() - y}`, true]);
  for (let m = 1; m <= 11; m++) tries.push([new Date(t.getFullYear(), t.getMonth() - m, t.getDate()), m === 1 ? 'A month ago today' : `${m} months ago today`, true]);
  for (let w = 1; w <= 3; w++) tries.push([shiftDay(t, -7 * w), w === 1 ? 'A week ago today' : `${w} weeks ago today`, false]);
  for (let i = 0; i < tries.length; i++) {
    const d = tries[i][0];
    if (tries[i][2] && d.getDate() !== t.getDate()) continue;
    const photo = bestPhoto(d);
    if (photo) return { photo, date: d, label: tries[i][1] };
  }
  return null;
}

const TRIP_INK = { cabin: ['#B86E86', '#2D2F63'], house: ['#3C5A8C', '#14244A'], ski: ['#3F86D6', '#2A5C9E'], beach: ['#1FB5C4', '#157F8C'] };
function tripsIn(from, to) {
  if (!extraOn('trips')) return [];
  const list = tripsBetween(from, to).map((t) => { const f = getTrip(t.id); return Object.assign({ art: f ? f.art : 'cabin', lane: 0 }, t); });
  list.forEach((t, i) => {
    const used = list.slice(0, i).filter((o) => o.end >= t.start && o.start <= t.end).map((o) => o.lane);
    while (used.indexOf(t.lane) >= 0) t.lane++;
  });
  return list;
}
const tripLanes = (list, iso) => list.reduce((m, t) => (t.start <= iso && t.end >= iso ? Math.max(m, t.lane + 1) : m), 0);
const tripHref = (t) => `#/trips/${encodeURIComponent(t.id)}`;
const tripInk = (t) => { const c = TRIP_INK[t.art] || TRIP_INK.cabin; return `linear-gradient(90deg,${c[0]},${c[1]})`; };
function tripBands(list, rowStart, lo, hi, place) {
  return list.map((t) => {
    const from = t.start > lo ? t.start : lo, to = t.end < hi ? t.end : hi;
    if (from > to) return '';
    const a = from === t.start, b = to === t.end;
    return `<a class="kc-trip${a ? ' a' : ''}${b ? ' b' : ''}" href="${tripHref(t)}" style="${place(t, dayDiff(rowStart, fromIso(from)), daysBetween(from, to) + 1, a, b)};background:${tripInk(t)}"><span class="kc-tart">${tripArt(t.art, 34, 22)}</span><span class="kc-cut">${esc(t.name)}</span></a>`;
  }).join('');
}

function whenSaved(at) {
  const day = at.toDateString() === new Date().toDateString() ? '' : `${at.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} at `;
  return `${day}${timeText(at)}`;
}

function linkNote() {
  const st = calendarStatus();
  if (!st.calendars) return { text: '', error: false, button: false };
  if (st.lastError) {
    const at = st.savedAt;
    if (!at) return { text: st.lastError, error: true, button: true };
    return { text: `${st.lastError} · showing what was saved ${at.toDateString() === new Date().toDateString() ? 'today at ' : ''}${whenSaved(at)}`, error: true, button: true };
  }
  return { text: st.savedAt ? `Updated ${whenSaved(st.savedAt)}` : '', error: false, button: true };
}

function fitDays(el, again) {
  if (again) flushCompat();
  el.querySelectorAll('.kc-wday').forEach((day) => {
    if (!day.clientHeight) return;
    if (again && day.scrollHeight <= day.clientHeight + 1) return;
    const evs = [...day.querySelectorAll('.kc-ev')];
    const old = day.querySelector('.kc-more');
    if (old) old.remove();
    evs.forEach((e) => { e.style.display = ''; });
    if (day.scrollHeight <= day.clientHeight + 1) return;
    const more = document.createElement('div');
    more.className = 'kc-more';
    day.appendChild(more);
    let hidden = 0;
    for (let i = evs.length - 1; i >= 0 && day.scrollHeight > day.clientHeight + 1; i--) {
      evs[i].style.display = 'none';
      hidden++;
      more.textContent = `+${hidden} more`;
    }
  });
}

function weekTitle(days) {
  if (weekOffset === 0) return 'This week';
  if (weekOffset === 1) return 'Next week';
  if (weekOffset === -1) return 'Last week';
  const d = days[0].date;
  return `Week of ${d.toLocaleDateString('en-US', thisYear(d) ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' })}`;
}

function weekRange(days) {
  const a = days[0].date, b = days[6].date;
  const md = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  if (a.getFullYear() !== b.getFullYear()) return `${md(a)}, ${a.getFullYear()} – ${md(b)}, ${b.getFullYear()}`;
  const range = a.getMonth() === b.getMonth() ? `${md(a)} – ${b.getDate()}` : `${md(a)} – ${md(b)}`;
  return thisYear(a) ? range : `${range}, ${a.getFullYear()}`;
}

const inDays = (n) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`);

function howFar(d) {
  const n = dayDiff(midnightOf(new Date()), d);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  return n > 0 ? `In ${n} days` : `${-n} days ago`;
}

const REPEAT_WORDS = { weekly: 'every week', fortnightly: 'every 2 weeks', monthly: 'every month', yearly: 'every year' };

function legend() {
  const links = linkedCalendars();
  const items = links.map((c) => [colorOf(c.kind), c.name]);
  items.push([TAGS.plan.color, 'Added on this screen']);
  people().slice(0, 6).forEach((p) => items.push([p.color, `For ${p.name}`]));
  items.push([colorOf('family'), 'Dates from Settings'], [colorOf('birthday'), KINDS.birthday.label], [colorOf('holiday'), KINDS.holiday.label]);
  return items.map(([c, label]) => `
    <div class="kc-key"><span class="kc-dot" style="background:${c}"></span><span class="kc-cut">${esc(label)}</span></div>`).join('');
}

function painting(month) {
  const s = month <= 1 || month === 11 ? 'winter' : month <= 4 ? 'spring' : month <= 7 ? 'summer' : 'autumn';
  const P = {
    winter: { sky: ['#52688C', '#A9B9CF', '#E3E9F1'], hills: ['#C9D5E3', '#9FB1C6', '#6F839C'], a: '#F4F7FB', b: '#3E5068' },
    spring: { sky: ['#6FA3C9', '#CFE3EC', '#F6DDE2'], hills: ['#9CC27A', '#6FA35A', '#47793F'], a: '#F7BCD0', b: '#FFFFFF' },
    summer: { sky: ['#3F8FCB', '#8FCBE6', '#F7E3A6'], hills: ['#7DB85A', '#4F9447', '#2F6B3A'], a: '#F6D24A', b: '#E8F3C0' },
    autumn: { sky: ['#6E86A8', '#D9B48A', '#E8C796'], hills: ['#B7793F', '#9B4F2A', '#6E3B22'], a: '#C9562C', b: '#E3A23A' },
  }[s];
  return `<svg class="kc-paint" viewBox="0 0 984 634" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="kcSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.sky[0]}"/><stop offset="0.45" stop-color="${P.sky[1]}"/><stop offset="1" stop-color="${P.sky[2]}"/></linearGradient></defs>
    <rect width="984" height="634" fill="url(#kcSky)"/>
    ${s === 'summer' ? `<circle cx="780" cy="120" r="54" fill="${P.a}"/>` : ''}
    <path d="M0 260 Q180 200 380 250 T760 230 T984 240 V634 H0Z" fill="${P.hills[0]}"/>
    <path d="M0 360 Q240 300 520 370 T984 340 V634 H0Z" fill="${P.hills[1]}"/>
    <path d="M0 470 Q300 420 640 480 T984 460 V634 H0Z" fill="${P.hills[2]}"/>
    <g fill="${P.a}"><circle cx="120" cy="330" r="34"/><circle cx="170" cy="345" r="24"/><circle cx="820" cy="310" r="30"/><circle cx="860" cy="325" r="22"/></g>
    <g fill="${P.b}"><circle cx="420" cy="420" r="30"/><circle cx="460" cy="432" r="20"/><circle cx="640" cy="450" r="26"/></g>
  </svg>`;
}

const STYLE = `
  <style>
    .kc { height:100%; box-sizing:border-box; padding:20px 24px; display:flex; flex-direction:column; gap:14px; background:#15121A; color:#fff; position:relative; overflow:hidden; font-family:Inter,system-ui,sans-serif; }
    .kc .x-btn.gold { background:${GOLD}; color:#15121A; }
    .kc .x-btn.danger { background:transparent; color:#FF9D94; box-shadow:inset 0 0 0 2px #FF9D94; }
    .kc .x-btn.danger.sure { background:#C9382E; color:#fff; box-shadow:none; }
    .kc-seg { display:flex; flex:none; border-radius:999px; padding:4px; background:rgba(255,255,255,.1); }
    .kc-seg button { min-height:56px; padding:0 22px; border:0; border-radius:999px; background:transparent; color:#fff; font:600 18px Inter,sans-serif; cursor:pointer; }
    .kc-seg button.on { background:#fff; color:#15121A; }
    .kc-body { flex:1; min-height:0; display:flex; gap:20px; }
    .kc-main { flex:1; min-width:0; display:flex; flex-direction:column; gap:8px; }
    .kc-dows { display:grid; grid-template-columns:repeat(7,minmax(0,1fr)); gap:6px; flex:none; }
    .kc-dow { font:600 15px Inter,sans-serif; letter-spacing:2px; text-transform:uppercase; color:#A89DB5; padding-left:8px; }
    .kc-dow.now { color:${GOLD}; }
    .kc-frame { flex:1; min-height:0; position:relative; }
    .kc-paint { position:absolute; left:0; top:0; width:100%; height:100%; display:block; border-radius:10px; }
    .kc-gap { position:absolute; background:#15121A; }
    .kc-grid { position:absolute; left:0; top:0; width:100%; height:100%; display:grid; grid-template-columns:repeat(7,minmax(0,1fr)); gap:6px; }
    .kc-cell { position:relative; min-width:0; min-height:0; cursor:pointer; background:rgba(21,18,26,.62); }
    .kc-cell.past { background:rgba(21,18,26,.38); }
    .kc-cell.out { background:#15121A; pointer-events:none; }
    .kc-cell.out > * { display:none !important; }
    .kc-phw { position:absolute; left:0; top:0; width:100%; height:100%; overflow:hidden; display:none; }
    .has-ph > .kc-phw { display:block; }
    .kc-ph { position:absolute; left:0; top:0; width:100%; height:100%; background-size:cover; background-position:center; }
    .kc-ph[data-tw] { opacity:0; }
    .kc-ph.in { opacity:1; }
    .kc-shade { position:absolute; left:0; top:0; width:100%; height:100%; background:linear-gradient(180deg,rgba(10,8,14,.62) 0%,rgba(10,8,14,0) 34%,rgba(10,8,14,0) 46%,rgba(10,8,14,.78) 100%); }
    .kc-cell.out.has-ph > .kc-phw { opacity:.45; }
    .kc-num { position:absolute; left:9px; top:5px; font:600 21px Outfit,sans-serif; display:flex; align-items:baseline; gap:6px; }
    .has-ph > .kc-num, .has-ph > .kc-dow { text-shadow:0 1px 3px rgba(0,0,0,.6); }
    .kc-cell.out .kc-num { color:#A89DB5; }
    .kc-num small { font:600 15px Inter,sans-serif; letter-spacing:1.5px; text-transform:uppercase; }
    .kc-cell.today { z-index:2; box-shadow:inset 0 0 0 3px ${GOLD}; }
    .kc-cell.today .kc-num { color:${GOLD}; }
    .kc-ring { position:absolute; left:-5px; top:-5px; right:-5px; bottom:-5px; border:4px solid ${GOLD}; border-radius:9px; pointer-events:none; animation:kc-pulse 3s ease-in-out infinite; }
    .kc-chips { position:absolute; left:6px; right:6px; bottom:6px; display:flex; flex-direction:column; gap:3px; }
    .kc-chip { height:23px; line-height:23px; border-radius:6px; padding:0 7px; font:600 15px/23px Inter,sans-serif; color:#fff; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .kc-chip.more { background:rgba(255,255,255,.2); }
    .kc-cut { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .kc-dot { width:12px; height:12px; border-radius:50%; flex:none; display:inline-block; }
    .kc-trip { position:absolute; z-index:3; height:28px; box-sizing:border-box; display:flex; align-items:center; padding:0 8px 0 4px; color:#fff; font:600 15px Inter,sans-serif; text-decoration:none; overflow:hidden; }
    .kc-trip.a { border-top-left-radius:8px; border-bottom-left-radius:8px; }
    .kc-trip.b { border-top-right-radius:8px; border-bottom-right-radius:8px; }
    .kc-tart { flex:none; width:34px; height:22px; border-radius:5px; overflow:hidden; margin-right:7px; }
    @keyframes kc-pulse { 0%,100% { opacity:.25; } 50% { opacity:.95; } }
    @keyframes kc-up { from { transform:translateY(36px); opacity:0; } to { transform:none; opacity:1; } }

    .kc-title { flex:none; display:flex; align-items:center; min-height:60px; }
    .kc-title .x-btn { margin-right:16px; font-size:30px; }
    .kc-big { font:700 46px/1 Outfit,sans-serif; letter-spacing:-.5px; }
    .kc-small { font:500 20px Inter,sans-serif; color:#A89DB5; margin-left:14px; align-self:flex-end; padding-bottom:6px; }
    .kc-link { flex:none; min-height:48px; border:0; background:none; color:#A89DB5; font:500 17px Inter,sans-serif; text-align:left; padding:0 4px; cursor:pointer; }
    .kc-side { width:250px; flex:none; display:flex; flex-direction:column; gap:12px; min-height:0; overflow:hidden; }
    .kc-eye { font:600 15px Inter,sans-serif; letter-spacing:2px; text-transform:uppercase; color:${GOLD}; }
    .kc-card { border-radius:16px; background:rgba(255,255,255,.08); padding:12px; cursor:pointer; flex:none; }
    .kc-mem { position:relative; height:150px; border-radius:10px; overflow:hidden; margin-top:8px; background:rgba(255,255,255,.06); }
    .kc-row { display:flex; align-items:center; gap:12px; min-height:58px; padding:0 12px; border-radius:14px; background:rgba(255,255,255,.06); cursor:pointer; flex:none; }
    .kc-warn { font:500 15px/1.35 Inter,sans-serif; color:#FFB4A8; }

    .kc-week { flex:1; min-height:0; position:relative; display:grid; grid-template-columns:repeat(7,minmax(0,1fr)); gap:8px; }
    .kc-wday { border-radius:16px; background:rgba(255,255,255,.07); display:flex; flex-direction:column; gap:8px; min-height:0; overflow:hidden; cursor:pointer; padding-bottom:10px; }
    .kc-wday.past { opacity:.6; }
    .kc-wday.today { box-shadow:inset 0 0 0 3px ${GOLD}; }
    .kc-wday.today .kc-num { color:${GOLD}; }
    .kc-whead { position:relative; flex:none; height:84px; }
    .kc-whead .kc-num { font-size:38px; font-weight:500; top:30px; left:12px; }
    .kc-whead .kc-dow { position:absolute; left:12px; top:10px; padding:0; }
    .has-ph > .kc-dow { color:#fff; }
    .kc-ev { color:#fff; border-radius:10px; padding:8px 7px; margin:0 5px; display:flex; flex-direction:column; gap:2px; flex:none; min-width:0; }
    .kc-ev.over { opacity:.5; }
    .kc-ev-top { display:flex; align-items:center; gap:6px; min-width:0; }
    .kc-badge { flex:none; width:24px; height:24px; border-radius:12px; background:#fff; display:flex; align-items:center; justify-content:center; }
    .kc-ev-time { font-size:15px; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .kc-ev-title { font-size:16px; line-height:1.25; overflow-wrap:anywhere; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; }
    .kc-more { font-size:15px; font-weight:600; opacity:.75; flex:none; margin:0 12px; }
    .kc-quiet { position:absolute; left:50%; bottom:24px; transform:translateX(-50%); width:640px; background:#2A2334; border-radius:24px; padding:16px 16px 16px 26px;
      display:flex; align-items:center; gap:16px; box-shadow:0 12px 36px rgba(0,0,0,.4); }

    .kc-over { display:none; position:absolute; left:0; top:0; width:100%; height:100%; z-index:5; background:rgba(8,6,12,.72); align-items:center; justify-content:center; }
    .kc-sheet { background:#221C2B; border-radius:28px; box-sizing:border-box; display:flex; flex-direction:column; box-shadow:0 20px 60px rgba(0,0,0,.5); }
    .kc-sheet.kc-in { animation:kc-up .28s ease-out both; }
    .kc-key { display:flex; align-items:center; gap:9px; font:500 18px Inter,sans-serif; max-width:260px; min-height:28px; }
    .kc-h { font:500 36px/1.1 Outfit,sans-serif; }
    .kc-soft { color:#CFC6D8; }
    .kc-item { flex:none; display:flex; gap:14px; align-items:flex-start; padding:14px 12px; border-radius:16px; background:rgba(255,255,255,.06); min-height:64px; box-sizing:border-box; }
    .kc-item.mine { cursor:pointer; }
    .kc-bar { width:6px; align-self:stretch; border-radius:3px; flex:none; }
    .kc-tile { position:relative; width:168px; height:126px; border-radius:12px; overflow:hidden; background:rgba(255,255,255,.06); flex:none; }

    ${keyboardStyle({ panel: '#1B1622', key: '#F4EEFA', ink: '#221C2B', go: GOLD, goInk: '#15121A' })}
    .kf-sheet { width:780px; max-height:740px; padding:0; overflow:hidden; }
    .kf-top { flex:none; display:flex; align-items:center; min-height:76px; padding:0 14px; border-bottom:1px solid rgba(255,255,255,.08); }
    .kf-head { flex:1; text-align:center; font:600 22px Inter,sans-serif; }
    .kf-plain { min-height:56px; min-width:110px; padding:0 14px; border:0; background:none; color:#D9CDE8; font:500 20px Inter,sans-serif; cursor:pointer; }
    .kf-plain.kf-save { color:${GOLD}; font-weight:700; }
    .kf-body { flex:1; min-height:0; overflow-y:auto; -webkit-overflow-scrolling:touch; padding:18px 22px 22px; display:flex; flex-direction:column; }
    .kf-body > * + * { margin-top:16px; }
    .kf-title { width:100%; min-height:72px; border:0; border-radius:18px; background:rgba(255,255,255,.08); color:#fff; text-align:left; padding:0 22px;
      font:500 26px Inter,sans-serif; cursor:pointer; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; flex:none; }
    .kf-title.empty { color:#8E84A0; }
    .kf-title.typing { box-shadow:inset 0 0 0 2px ${GOLD}; }
    .kf-list { border-radius:18px; background:rgba(255,255,255,.06); overflow:hidden; flex:none; }
    .kf-item { width:100%; display:flex; align-items:center; min-height:66px; padding:0 18px 0 22px; border:0; background:transparent; color:#fff;
      font:500 20px Inter,sans-serif; cursor:pointer; text-align:left; position:relative; }
    .kf-item + .kf-item::before, .kf-more + .kf-item::before { content:""; position:absolute; top:0; left:22px; right:0; height:1px; background:rgba(255,255,255,.08); }
    .kf-name { flex:1; }
    .kf-now { color:#D9CDE8; display:inline-flex; align-items:center; max-width:420px; white-space:nowrap; overflow:hidden; }
    .kf-now .kc-dot { margin-right:8px; }
    .kf-item.open .kf-now { color:${GOLD}; }
    .kf-chev { width:10px; height:10px; border-right:2.5px solid #8E84A0; border-bottom:2.5px solid #8E84A0; transform:rotate(-45deg); margin-left:16px; flex:none; }
    .kf-item.open .kf-chev { transform:rotate(45deg); margin-top:-6px; }
    .kf-more { padding:4px 18px 18px 22px; }
    .kf-opts { display:flex; align-items:center; flex-wrap:wrap; }
    .kf-opts > * { margin:5px 10px 5px 0; }
    .kf-del { color:#FF8A80; justify-content:center; }
    .kf-red { color:#FF8A80; }
    .kf-label { font:600 15px Inter,sans-serif; letter-spacing:1.5px; text-transform:uppercase; color:#A89DB5; width:92px; flex:none; }
    .kf-line { display:flex; align-items:center; gap:10px; min-width:0; min-height:56px; }
    .kf-row { display:flex; align-items:center; gap:8px; flex-wrap:wrap; height:56px; overflow:hidden; min-width:0; flex:1; }
    .kf-row.tight { gap:6px; }
    .kf-chip { min-height:56px; padding:0 17px; border-radius:28px; border:0; background:rgba(255,255,255,.1); color:#fff; font:600 18px Inter,sans-serif; cursor:pointer; flex:none; white-space:nowrap; display:inline-flex; align-items:center; gap:8px; max-width:190px; }
    .kf-chip.on { background:${GOLD}; color:#15121A; }
    .kf-step { width:60px; height:56px; border-radius:28px; border:0; background:rgba(255,255,255,.1); color:#fff; font:600 19px Inter,sans-serif; cursor:pointer; flex:none; }
    .kf-val { min-width:128px; text-align:center; font:500 26px Outfit,sans-serif; flex:none; }
    .kf-in { flex:1; min-width:0; height:64px; box-sizing:border-box; border:2px solid rgba(255,255,255,.24); border-radius:18px; padding:0 20px; background:rgba(255,255,255,.07); font:500 24px Inter,sans-serif; color:#fff; outline:none; user-select:text; -webkit-user-select:text; }
    .kf-in::placeholder { color:#A89DB5; }
    .kf-in:focus { border-color:${GOLD}; }
    .kf-cal { display:grid; grid-template-columns:repeat(7,56px); grid-auto-rows:56px; }
    .kf-d { position:relative; border:0; background:transparent; color:#fff; font:500 21px Outfit,sans-serif; cursor:pointer; border-radius:28px; padding:0; }
    .kf-d.out { color:#7F7590; }
    .kf-q { font:500 32px/1.15 Outfit,sans-serif; color:#fff; }
    .kf-nav { display:flex; align-items:center; gap:12px; margin-top:auto !important; padding-top:12px; }
    .kf-go { min-height:64px; padding:0 30px; border-radius:32px; border:0; background:${GOLD}; color:#15121A; font:700 21px Inter,sans-serif; cursor:pointer; margin-left:auto; }
    .kf-d[disabled] { color:#5A5166; cursor:default; }
    .kf-d.now { box-shadow:inset 0 0 0 2px ${GOLD}; color:${GOLD}; }
    .kf-d.on { background:${GOLD}; color:#15121A; font-weight:700; }
    .kf-d i { position:absolute; left:50%; bottom:7px; width:6px; height:6px; margin-left:-3px; border-radius:3px; background:#D05C8E; }
    .kf-d.on i { background:#15121A; }
    .kc [data-step][disabled] { opacity:.3; }
    .kc-undo { position:absolute; left:50%; bottom:28px; transform:translateX(-50%); z-index:6; background:#fff; color:#15121A; border-radius:32px;
      padding:6px 6px 6px 26px; display:flex; align-items:center; gap:16px; font:500 19px Inter,sans-serif; box-shadow:0 12px 36px rgba(0,0,0,.45); max-width:900px; }
    .kc-undo span { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    @media (prefers-reduced-motion: reduce) { .kc-ring, .kc-sheet.kc-in { animation:none; } .kc-ring { opacity:.6; } }
    #screen.x-still .kc-ring { animation:none; }
    #screen.x-still .kc .x-season { display:none; }
  </style>`;

function monthGrid(today) {
  const first = monthStart();
  const gridStart = startOfWeek(first);
  const dim = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const rows = Math.ceil((dayDiff(gridStart, first) + dim) / 7);
  const fits = rows > 5 ? 2 : 3;
  const firstIso = isoDay(first), lastIso = isoDay(new Date(first.getFullYear(), first.getMonth(), dim));
  const trips = tripsIn(firstIso, lastIso);
  const cells = [];
  for (let i = 0; i < rows * 7; i++) {
    const d = getDay(shiftDay(gridStart, i));
    const out = d.date.getMonth() !== first.getMonth();
    const lanes = out ? 0 : tripLanes(trips, isoDay(d.date));
    const lines = Math.max(0, fits - lanes);
    const shown = lines ? d.events.slice(0, d.events.length > lines ? lines - 1 : lines) : [];
    const more = d.events.length - shown.length;
    const photo = bestPhoto(d.date);
    cells.push(`
      <div class="kc-cell${d.isToday ? ' today' : ''}${out ? ' out' : ''}${!d.isToday && d.date < today ? ' past' : ''}${photo ? ' has-ph' : ''}" data-day="${isoDay(d.date)}">
        ${photo ? `<div class="kc-phw">${photoBox(photo, 'kc-ph', 200, 160)}<div class="kc-shade"></div></div>` : ''}
        ${d.isToday ? '<div class="kc-ring"></div>' : ''}
        <div class="kc-num">${d.num}${d.isToday ? '<small>Today</small>' : d.num === 1 && out ? `<small>${d.date.toLocaleDateString('en-US', { month: 'short' })}</small>` : ''}${!lines && more ? `<small>+${more}</small>` : ''}</div>
        <div class="kc-chips"${lanes ? ` style="bottom:${6 + lanes * 32}px"` : ''}>
          ${shown.map((e) => `<div class="kc-chip" style="background:${colorOfEvent(e)}">${esc(e.title)}</div>`).join('')}
          ${lines && more > 0 ? `<div class="kc-chip more">+${more} more</div>` : ''}
        </div>
      </div>`);
  }
  let gaps = '';
  for (let i = 1; i < 7; i++) gaps += `<div class="kc-gap" style="top:0;height:100%;width:6px;left:calc(${i} * (100% + 6px) / 7 - 6px)"></div>`;
  for (let i = 1; i < rows; i++) gaps += `<div class="kc-gap" style="left:0;width:100%;height:6px;top:calc(${i} * (100% + 6px) / ${rows} - 6px)"></div>`;
  let bands = '';
  for (let r = 0; trips.length && r < rows; r++) {
    const rowStart = shiftDay(gridStart, r * 7);
    const lo = isoDay(rowStart) > firstIso ? isoDay(rowStart) : firstIso;
    const hi = isoDay(shiftDay(rowStart, 6)) < lastIso ? isoDay(shiftDay(rowStart, 6)) : lastIso;
    bands += tripBands(trips, rowStart, lo, hi, (t, c0, n, a, b) =>
      `left:calc(${c0} * (100% + 6px) / 7 + ${a ? 5 : 0}px);width:calc(${n} * (100% + 6px) / 7 - ${6 + (a ? 5 : 0) + (b ? 5 : 0)}px);top:calc(${r + 1} * (100% + 6px) / ${rows} - ${40 + t.lane * 32}px)`);
  }
  const todayDow = monthOffset === 0 ? dayDiff(startOfWeek(today), today) : -1;
  return `
    <div class="kc-dows">${weekdayNames().map((x, i) => `<div class="kc-dow${i === todayDow ? ' now' : ''}">${x}</div>`).join('')}</div>
    <div class="kc-frame">
      ${painting(first.getMonth())}${gaps}
      <div class="kc-grid" style="grid-template-rows:repeat(${rows},minmax(0,1fr))">${cells.join('')}</div>
      ${bands}
    </div>`;
}

function weekGrid(days, today) {
  const lo = isoDay(days[0].date), hi = isoDay(days[6].date);
  const trips = tripsIn(lo, hi);
  const lanes = trips.reduce((m, t) => Math.max(m, t.lane + 1), 0);
  const bands = tripBands(trips, days[0].date, lo, hi, (t, c0, n, a, b) =>
    `left:calc(${c0} * (100% + 8px) / 7 + ${a ? 5 : 0}px);width:calc(${n} * (100% + 8px) / 7 - ${8 + (a ? 5 : 0) + (b ? 5 : 0)}px);top:${92 + t.lane * 36}px`);
  const quiet = !trips.length && days.every((d) => !d.events.length);
  const next = quiet ? nextAfter(days[6].date) : null;
  return `
    <div class="kc-week">
      ${bands}
      ${days.map((d, i) => {
        const photo = bestPhoto(d.date);
        return `
        <div class="kc-wday${d.isToday ? ' today' : ''}${!d.isToday && d.date < today ? ' past' : ''}" data-day="${isoDay(d.date)}">
          <div class="kc-whead${photo ? ' has-ph' : ''}">
            ${photo ? `<div class="kc-phw">${photoBox(photo, 'kc-ph', 200, 130)}<div class="kc-shade"></div></div>` : ''}
            <div class="kc-dow${d.isToday ? ' now' : ''}">${d.dow}</div>
            <div class="kc-num">${d.num}${d.isToday ? '<small>Today</small>' : d.num === 1 || i === 0 ? `<small>${d.date.toLocaleDateString('en-US', { month: 'short' })}</small>` : ''}</div>
          </div>
          ${lanes ? `<div style="flex:none;height:${lanes * 36 - 6}px"></div>` : ''}
          ${d.events.map((e) => `
            <div class="kc-ev${d.isToday && e.over ? ' over' : ''}" style="background:${colorOfEvent(e)}">
              <div class="kc-ev-top">${iconBadge(e)}<div class="kc-ev-time">${esc(e.ofDays ? `${e.time} · ${e.dayOf}/${e.ofDays}` : e.time)}</div></div>
              <div class="kc-ev-title">${esc(e.title)}</div>
            </div>`).join('')}
        </div>`;
      }).join('')}
      ${quiet ? `
        <div class="kc-quiet">
          <div style="display:flex;flex-direction:column;gap:4px;min-width:0;flex:1">
            <div class="kc-h" style="font-size:28px">A quiet week</div>
            ${next ? `<div class="kc-soft kc-cut" style="font-size:18px">Next: ${esc(next.name)}${next.turns ? ` · turns ${next.turns}` : ''} · ${next.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}${next.days > 0 ? `, in ${next.days} days` : ''}</div>` : ''}
          </div>
          ${next && dayDiff(startOfWeek(new Date()), next.date) <= MAX_AHEAD * 7 + 6 ? `<button data-jump="${isoDay(next.date)}" class="x-btn sm gold">Show me</button>` : ''}
        </div>` : ''}
    </div>`;
}

function nextTrip() {
  if (!extraOn('trips')) return '';
  const today = isoDay(new Date());
  const t = tripsAhead(today)[0];
  if (!t) return '';
  const n = daysBetween(today, t.start);
  const when = n >= 0 ? inDays(n) : `day ${1 - n} of ${daysBetween(t.start, t.end) + 1}`;
  return `
      <a class="kc-card" href="${tripHref(t)}" style="padding:0;overflow:hidden;color:#fff;text-decoration:none;display:block">
        <div style="height:64px">${tripArt(t.art, '100%', 64)}</div>
        <div style="padding:8px 12px 10px">
          <div class="kc-cut" style="font:700 20px Outfit,sans-serif">${esc(t.name)}</div>
          <div class="kc-cut" style="font:500 16px Inter,sans-serif;color:#B7AEC6">${esc([when, town(t.where)].filter(Boolean).join(' · '))}</div>
        </div>
      </a>`;
}

function sidePanel(month, atStart, atEnd, away) {
  const mem = memory();
  const note = linkNote();
  return `
    <div class="kc-side">
      ${mem ? `
      <div class="kc-card" data-jump="${isoDay(mem.date)}" data-any>
        <div class="kc-cut" style="font:500 16px Inter,sans-serif;color:#D9CDE8">${esc(mem.label)}</div>
        <div class="kc-mem">${photoBox(mem.photo, 'kc-ph', 340, 200)}</div>
        ${mem.photo.caption || mem.photo.name ? `<div class="kc-cut" style="font:600 16px Inter,sans-serif;margin-top:8px">${esc(mem.photo.caption || mem.photo.name)}</div>` : ''}
      </div>` : ''}
      ${nextTrip()}
      <button data-cals class="kc-link">${calendarStatus().calendars ? 'Linked calendars' : 'Link a calendar'}</button>
      <div style="flex:1;min-height:0"></div>
      ${note.error ? `<button data-cals class="kc-warn" style="flex:none;max-height:62px;overflow:hidden;background:none;border:0;text-align:left;padding:0;cursor:pointer">${esc(note.text)}</button>` : ''}
      <div style="display:flex;gap:10px;flex:none">
        <button data-step="-1" class="x-btn sm frost" style="flex:1"${atStart ? ' disabled' : ''} aria-label="${month ? 'Earlier month' : 'Earlier week'}">‹</button>
        ${away ? '<button data-step="0" class="x-btn sm frost" style="flex:2">Today</button>' : ''}
        <button data-step="1" class="x-btn sm frost" style="flex:1"${atEnd ? ' disabled' : ''} aria-label="${month ? 'Later month' : 'Later week'}">›</button>
      </div>
      <button data-view="${month ? 'week' : 'month'}" class="x-btn sm frost" style="flex:none;width:100%">${month ? 'Week' : 'Month'}</button>
      <button data-add class="x-btn gold" style="flex:none;width:100%">+ Add event</button>
    </div>`;
}

function render(el) {
  const today = midnightOf(new Date());
  const month = view === 'month';
  const days = month ? null : getWeek(weekStart());
  const first = monthStart();
  const atStart = month ? monthOffset <= minMonth() : weekOffset <= MIN_WEEK;
  const atEnd = month ? monthOffset >= MAX_MONTH : weekOffset >= MAX_AHEAD;
  const away = month ? monthOffset !== 0 : weekOffset !== 0;
  const big = month ? first.toLocaleDateString('en-US', { month: 'long' }) : weekTitle(days);
  const small = month ? `${first.getFullYear()}` : weekRange(days);

  let sheetTag = el.firstElementChild;
  if (!(sheetTag && sheetTag.__kc)) { el.innerHTML = STYLE; sheetTag = el.firstElementChild; sheetTag.__kc = 1; }
  while (sheetTag.nextSibling) el.removeChild(sheetTag.nextSibling);
  sheetTag.insertAdjacentHTML('afterend', `
  <div class="kc">
    ${seasonLayer(season(), { quiet: true })}
    <div class="kc-title">
      <a href="${backHref()}" class="x-btn glass round sm" aria-label="${esc(backLabel())}">‹</a>
      <span class="kc-big">${esc(big)}</span><span class="kc-small">${esc(small)}</span>
    </div>
    <div class="kc-body">
      <div class="kc-main">${month ? monthGrid(today) : weekGrid(days, today)}</div>
      ${sidePanel(month, atStart, atEnd, away)}
    </div>
    <div data-detail class="kc-over"></div>
    ${undo ? `<div class="kc-undo" data-undo-bar><span>${esc(undo.text)}</span><button data-undo class="x-btn sm ink">Undo</button></div>` : ''}
  </div>`);
}

function draw(el) {
  stale = false;
  sheet = '';
  render(el);
  loadThumbs(el);
  if (view !== 'week') return;
  fitDays(el);
  requestAnimationFrame(() => setTimeout(() => { if (el.isConnected) fitDays(el, true); }, 50));
}

function canAddOn(d) {
  const n = dayDiff(startOfWeek(new Date()), d);
  return n >= 0 && n <= MAX_AHEAD * 7 + 6;
}

function openSheet(el, kind, html) {
  const box = el.querySelector('[data-detail]');
  box.innerHTML = html;
  box.style.display = 'flex';
  if (sheet !== kind && box.firstElementChild) box.firstElementChild.classList.add('kc-in');
  sheet = kind;
  loadThumbs(box);
  return box;
}
function closeSheet(el) {
  sheet = '';
  if (stopCodes) { stopCodes(); stopCodes = null; }
  const box = el.querySelector('[data-detail]');
  if (box) { box.style.display = 'none'; box.innerHTML = ''; }
  if (stale) draw(el);
}

function showDay(el, d) {
  const title = d.date.toLocaleDateString('en-US', thisYear(d.date) ? { weekday: 'long', month: 'long', day: 'numeric' } : { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const pics = photosOn(d.date);
  const shown = pics.slice(0, 6);
  const past = d.date <= midnightOf(new Date());
  const side = pics.length > 0;
  const iso = isoDay(d.date);
  const trips = tripsIn(iso, iso);
  const manyCals = linkedCalendars().length > 1;
  openSheet(el, 'day', `
    <div class="kc-sheet" data-day-box="${isoDay(d.date)}" style="width:${side ? 1060 : 760}px;max-height:700px;padding:26px 30px;gap:18px">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:16px;flex:none">
        <div style="min-width:0">
          <div class="kc-eye">${howFar(d.date)}</div>
          <div class="kc-h kc-cut" style="margin-top:4px">${esc(title)}</div>
        </div>
        <div style="display:flex;gap:12px;flex:none">
          ${canAddOn(d.date) ? `<button data-add="${isoDay(d.date)}" class="x-btn gold">+ Add</button>` : ''}
          <button data-close class="x-btn frost">Close</button>
        </div>
      </div>
      <div style="display:flex;gap:24px;min-height:0;flex:1">
        <div class="x-scroll" style="flex:1;min-width:0;display:flex;flex-direction:column;gap:10px">
          ${trips.map((t) => `
            <a href="${tripHref(t)}" class="kc-item" style="color:#fff;text-decoration:none;align-items:center">
              <span class="kc-bar" style="background:${tripInk(t)}"></span>
              <div style="width:128px;height:44px;flex:none;border-radius:8px;overflow:hidden">${tripArt(t.art, 128, 44)}</div>
              <div class="kc-cut" style="min-width:0;flex:1;font:500 21px Inter,sans-serif">${esc(t.name)}<span class="kc-soft"> · day ${daysBetween(t.start, iso) + 1} of ${daysBetween(t.start, t.end) + 1}</span></div>
            </a>`).join('')}
          ${d.events.length || trips.length ? d.events.map((e) => `
            <div${e.id ? ` data-edit="${esc(e.id)}"${e.start < d.date ? ` data-starts="${isoDay(e.start)}"` : ''}` : ''} class="kc-item${e.id ? ' mine' : ''}"${d.isToday && e.over ? ' style="opacity:.55"' : ''}>
              <span class="kc-bar" style="background:${colorOfEvent(e)}"></span>
              <div style="width:128px;flex:none;font:600 18px Inter,sans-serif">${esc(e.time)}${e.endTime && !(e.start < d.date) ? `<div class="kc-soft" style="font-weight:500;font-size:15px">to ${esc(e.endTime)}</div>` : ''}${e.ofDays ? `<div class="kc-soft" style="font-weight:500;font-size:15px">day ${e.dayOf} of ${e.ofDays}</div>` : ''}</div>
              <div style="min-width:0;flex:1"><div style="font:500 21px/1.25 Inter,sans-serif;overflow-wrap:anywhere;display:flex;align-items:center;gap:8px">${iconFor(e, 24)}<span style="min-width:0">${esc(e.title)}</span></div>
                ${e.location ? `<div class="kc-soft" style="font-size:16px;margin-top:3px;overflow-wrap:anywhere">${esc(e.location)}</div>` : ''}
                ${e.calendar && manyCals ? `<div class="kc-soft" style="font-size:16px;margin-top:3px">From ${esc(e.calendar)}</div>` : ''}
                ${e.id && (e.who && e.who.length || (e.tag && e.tag !== 'plan' && TAGS[e.tag]) || REPEAT_WORDS[e.repeat]) ? `<div class="kc-soft" style="font-size:16px;margin-top:3px">${esc([e.who && e.who.length ? `For ${e.who.join(' and ')}` : '', e.tag && e.tag !== 'plan' && TAGS[e.tag] ? TAGS[e.tag].label : '', REPEAT_WORDS[e.repeat] || ''].filter(Boolean).join(' · '))}</div>` : ''}</div>
            </div>`).join('') : `
            <div style="display:flex;flex-direction:column;justify-content:center;gap:8px;padding:26px 12px">
              <div class="x-serif" style="font-size:28px">${past && !d.isToday ? 'Nothing was planned.' : 'Nothing planned yet.'}</div>
            </div>`}
        </div>
        ${side ? `
        <div style="width:348px;flex:none;display:flex;flex-direction:column;gap:12px;min-height:0">
          <div class="kc-eye" style="color:#A89DB5">${pics.length} photo${pics.length === 1 ? '' : 's'}</div>
          <div style="display:flex;flex-wrap:wrap;gap:12px;overflow:hidden">
            ${shown.map((p) => `<div class="kc-tile">${photoBox(p, 'kc-ph', 252, 190)}</div>`).join('')}
          </div>
          <div style="flex:1"></div>
          ${pics.length > shown.length ? '<a href="#/photos" class="x-btn sm frost" style="flex:none">Open the gallery</a>' : ''}
        </div>` : ''}
      </div>
    </div>`);
}

function showDayOn(el, d) {
  showDay(el, getDay(d));
}

function showCals(el) {
  const note = linkNote();
  const links = linkedCalendars();
  openSheet(el, 'cals', `
    <div class="kc-sheet" style="width:980px;max-height:700px;padding:26px 30px;gap:18px">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:16px;flex:none">
        <div class="kc-h">Calendars</div>
        <button data-close class="x-btn frost">Close</button>
      </div>
      <div style="display:flex;gap:28px;min-height:0">
        <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:14px">
          <div class="kc-eye" style="color:#A89DB5">${links.length ? `${links.length} linked` : 'Colours'}</div>
          <div style="display:flex;flex-wrap:wrap;gap:10px 22px">${legend()}</div>
          ${note.text ? `<div class="${note.error ? 'kc-warn' : 'kc-soft'}" style="font:${note.error ? 500 : 400} 18px/1.4 Inter,sans-serif;margin-top:6px">${esc(note.text)}</div>` : ''}
          ${note.button ? `<div><button data-check class="x-btn sm white"${checking ? ' disabled' : ''}>${checking ? 'Checking…' : note.error ? 'Try again' : 'Check now'}</button></div>` : ''}
        </div>
        <div style="width:330px;flex:none">${phoneCode({ tab: 'settings', title: 'Link a calendar', sub: 'Google, iPhone or birthdays.', column: true, size: 170 })}</div>
      </div>
    </div>`);
  if (stopCodes) stopCodes();
  stopCodes = wirePhoneCodes(el);
}

const fmtMin = (m) => minutesText(m);
const LENGTHS = [[30, '30 min'], [60, '1 hr'], [90, '1½ hr'], [120, '2 hr'], [180, '3 hr'], [240, '4 hr'], [360, '6 hr']];
const REPEATS = [['none', 'Just once'], ['weekly', 'Weekly'], ['fortnightly', 'Every 2 weeks'], ['monthly', 'Monthly'], ['yearly', 'Yearly']];
const SUGGEST = [
  { t: 'Dinner out', tag: 'out', at: 19 * 60, len: 120 },
  { t: 'Date night', tag: 'out', at: 19 * 60, len: 180 },
  { t: 'Dentist', tag: 'appointment', len: 60 },
  { t: 'Trip', tag: 'trip', allDay: true },
  { t: 'Birthday', tag: 'birthday', allDay: true, repeat: 'yearly' },
  { t: 'Friends over', tag: 'plan', at: 18 * 60, len: 180 },
  { t: 'Doctor', tag: 'appointment', len: 60 },
  { t: 'Haircut', tag: 'appointment', len: 60 },
];


function showForm(el, { date, id, back, on }) {
  const saved = id ? getMyEvent(id) : null;
  if (id && !saved) return;
  const now = new Date();
  const day = midnightOf(saved ? fromIso(saved.date) : date || now);
  const start = day.getTime() === midnightOf(now).getTime() ? Math.min(23, now.getHours() + 1) * 60 : 9 * 60;
  let mins = start;
  if (saved) { const t = saved.time.split(':').map(Number); mins = t[0] * 60 + t[1]; }
  const cal = new Date(day.getFullYear(), day.getMonth(), 1);
  form = saved
    ? { id: saved.id, title: saved.title, date: day, cal, allDay: saved.allDay, mins, minutes: saved.minutes, repeat: saved.repeat || 'none',
      who: Array.isArray(saved.who) ? saved.who.slice() : [], tag: TAGS[saved.tag] ? saved.tag : 'plan', back, on: on || back || day, confirm: false, error: '' }
    : { id: '', title: '', date: day, cal, allDay: false, mins, minutes: 60, repeat: 'none', who: [], tag: 'plan', back, confirm: false, error: '',
      wiz: true, step: 'what', reviewed: false };
  drawForm(el);
}

function pickMonth(f) {
  const first = f.cal;
  const gridStart = startOfWeek(first);
  const todayIso = isoDay(new Date());
  const chosen = isoDay(f.date);
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const d = shiftDay(gridStart, i);
    const iso = isoDay(d);
    const out = d.getMonth() !== first.getMonth();
    const busy = !out && getDay(d).events.length > 0;
    cells += `<button data-f="pick:${iso}" class="kf-d${out ? ' out' : ''}${iso === todayIso ? ' now' : ''}${iso === chosen ? ' on' : ''}"${canAddOn(d) ? '' : ' disabled'}>${d.getDate()}${busy ? '<i></i>' : ''}</button>`;
  }
  const prevOk = canAddOn(new Date(first.getFullYear(), first.getMonth(), 0));
  const nextOk = canAddOn(new Date(first.getFullYear(), first.getMonth() + 1, 1));
  return `
    <div style="width:392px;flex:none;display:flex;flex-direction:column;gap:6px">
      <div style="display:flex;align-items:center;gap:8px">
        <button data-f="cal-1" class="kf-step" aria-label="Earlier month"${prevOk ? '' : ' disabled style="opacity:.3"'}>‹</button>
        <div style="flex:1;text-align:center;font:500 24px Outfit,sans-serif">${first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</div>
        <button data-f="cal+1" class="kf-step" aria-label="Later month"${nextOk ? '' : ' disabled style="opacity:.3"'}>›</button>
      </div>
      <div class="kf-cal" style="grid-auto-rows:24px">${weekdayNames().map((x) => `<div style="text-align:center;font:600 15px Inter,sans-serif;color:#A89DB5">${x.slice(0, 2)}</div>`).join('')}</div>
      <div class="kf-cal">${cells}</div>
    </div>`;
}

let fkb = null;
let wzQuiet = 0;

function rowValue(f, key) {
  if (key === 'date') return esc(f.date.toLocaleDateString('en-US', thisYear(f.date) ? { weekday: 'short', month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' }));
  if (key === 'time') return f.allDay ? 'All day' : esc(fmtMin(f.mins));
  if (key === 'len') { const l = LENGTHS.filter((x) => x[0] === f.minutes)[0]; return l ? l[1] : `${f.minutes} min`; }
  if (key === 'rep') return (REPEATS.filter((x) => x[0] === f.repeat)[0] || REPEATS[0])[1];
  if (key === 'who') return f.who.length ? esc(f.who.join(', ')) : 'Everyone';
  if (key === 'tag') return `<span class="kc-dot" style="background:${TAGS[f.tag].color}"></span>${esc(TAGS[f.tag].label)}`;
  return '';
}

const WZ_TIMES = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20].map((h) => h * 60);
const wzSteps = (f) => ['what', 'day', 'time'].concat(f.allDay ? [] : ['len'], ['rep'], people().length ? ['who'] : [], ['check']);
function wzAdvance(f) {
  if (f.reviewed && f.step === 'time' && f.askLen && !f.allDay) { f.askLen = false; f.step = 'len'; return; }
  const steps = wzSteps(f);
  f.step = f.reviewed ? 'check' : steps[Math.min(steps.length - 1, steps.indexOf(f.step) + 1)];
  if (f.step === 'check') f.reviewed = true;
}
function drawWizard(el) {
  const f = form;
  const chip = (act, on, label) => `<button data-f="${act}" class="kf-chip${on ? ' on' : ''}">${label}</button>`;
  const back = f.step !== 'what' && !f.reviewed ? '<button data-f="w:back" class="kf-plain" style="min-width:0">← Back</button>' : '';
  const nav = (go) => `<div class="kf-nav">${back}${go || ''}</div>`;
  const next = '<button data-f="w:next" class="kf-go">Next →</button>';
  const warn = f.error ? `<div class="kc-warn" style="font-size:18px;font-weight:600;padding:0 6px">${esc(f.error)}</div>` : '';
  let body = '';
  if (f.step === 'what') {
    const seen = {};
    const pool = recentTitles(6).concat(SUGGEST.map((x) => x.t)).filter((t) => { const k = t.toLowerCase(); if (seen[k]) return false; seen[k] = true; return true; }).slice(0, 12);
    const own = f.title && pool.indexOf(f.title) < 0;
    body = `<div class="kf-q">What’s on?</div>
      <div class="kf-opts">${pool.map((t) => `<button data-f="title" data-title-chip="${esc(t)}" class="kf-chip${f.title === t ? ' on' : ''}">${esc(t)}</button>`).join('')}</div>
      <button data-f="type" class="kf-title${own ? '' : ' empty'}" data-title-box>${esc(own ? f.title : 'Something else? Type it here')}</button>
      ${warn}${nav(f.title ? next : '')}`;
  } else if (f.step === 'day') {
    body = `<div class="kf-q">Which day?</div><div style="display:flex;justify-content:center">${pickMonth(f)}</div>${nav(next)}`;
  } else if (f.step === 'time') {
    body = `<div class="kf-q">What time?</div>
      <div class="kf-opts">${chip('allday', f.allDay, 'All day')}${WZ_TIMES.map((m) => chip(`at:${m}`, !f.allDay && f.mins === m, fmtMin(m))).join('')}</div>
      ${f.allDay ? '' : `<div class="kf-opts"><span style="font:500 18px Inter,sans-serif;color:#A89DB5">Or exactly:</span>
        <button data-f="t-15" class="kf-step" aria-label="15 minutes earlier">−</button><div class="kf-val">${fmtMin(f.mins)}</div>
        <button data-f="t+15" class="kf-step" aria-label="15 minutes later">+</button></div>`}
      ${nav(next)}`;
  } else if (f.step === 'len') {
    body = `<div class="kf-q">How long will it take?</div><div class="kf-opts">${LENGTHS.map(([m, t]) => chip(`len:${m}`, f.minutes === m, t)).join('')}</div>${nav(next)}`;
  } else if (f.step === 'rep') {
    body = `<div class="kf-q">Does it happen again?</div><div class="kf-opts">${REPEATS.map(([k, t]) => chip(`rep:${k}`, f.repeat === k, t)).join('')}</div>${nav(next)}`;
  } else if (f.step === 'who') {
    body = `<div class="kf-q">Who’s it for?</div>
      <div class="kf-opts">${chip('who:', !f.who.length, 'Everyone')}${people().map((p) => chip(`who:${esc(p.name)}`, f.who.indexOf(p.name) >= 0, `<span class="kc-dot" style="background:${p.color}"></span><span class="kc-cut">${esc(p.name)}</span>`)).join('')}</div>
      ${nav(next)}`;
  } else {
    const line = (label, value, step) => `<div class="kf-item" style="cursor:default"><span class="kf-name">${label}</span><span class="kf-now">${value}</span>
        <button data-f="w:go:${step}" class="kf-chip" style="margin-left:14px;min-height:48px">Change</button></div>`;
    body = `<div class="kf-q">Does this look right?</div>
      <div class="kf-list">
        ${line('What', esc(f.title), 'what')}
        ${line('Day', rowValue(f, 'date'), 'day')}
        ${line('Time', rowValue(f, 'time'), 'time')}
        ${f.allDay ? '' : line('Lasts', rowValue(f, 'len'), 'len')}
        ${line('Repeats', rowValue(f, 'rep'), 'rep')}
        ${people().length ? line('Who', rowValue(f, 'who'), 'who') : ''}
      </div>
      ${warn}${nav('<button data-f="save" class="kf-go">Add to calendar</button>')}`;
  }
  const box = openSheet(el, 'form', `
    <div data-form class="kc-sheet kf-sheet">
      <div class="kf-top"><button data-f="cancel" class="kf-plain">Cancel</button><div class="kf-head">New event</div><span class="kf-plain"></span></div>
      <div class="kf-body" style="min-height:560px">${body}</div>
    </div>`);
  if (fkb) { const b = box.querySelector('[data-title-box]'); if (b) b.classList.add('typing'); }
}

function drawForm(el) {
  const f = form;
  if (f.wiz) { drawWizard(el); return; }
  const was = f.id ? getMyEvent(f.id) || {} : {};
  const repeating = was.repeat && was.repeat !== 'none';
  const onLabel = f.on ? f.on.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : '';
  const names = people();
  f.who.forEach((n) => { if (!names.some((p) => p.name === n)) names.push({ name: n, color: personColor(n) }); });
  const open = f.open || '';
  const chip = (act, on, label) => `<button data-f="${act}" class="kf-chip${on ? ' on' : ''}">${label}</button>`;
  const choices = {
    date: () => `<div style="display:flex;justify-content:center">${pickMonth(f)}</div>`,
    time: () => `<div class="kf-opts">
        ${chip('allday', f.allDay, 'All day')}${chip('timed', !f.allDay, 'At a time')}
        ${f.allDay ? '' : `<span style="flex:1"></span>
        <button data-f="t-60" class="kf-step" aria-label="1 hour earlier">−1h</button>
        <button data-f="t-15" class="kf-step" aria-label="15 minutes earlier">−</button>
        <div class="kf-val">${fmtMin(f.mins)}</div>
        <button data-f="t+15" class="kf-step" aria-label="15 minutes later">+</button>
        <button data-f="t+60" class="kf-step" aria-label="1 hour later">+1h</button>`}</div>`,
    len: () => `<div class="kf-opts">${LENGTHS.map(([m, t]) => chip(`len:${m}`, f.minutes === m, t)).join('')}</div>`,
    rep: () => `<div class="kf-opts">${REPEATS.map(([k, t]) => chip(`rep:${k}`, f.repeat === k, t)).join('')}</div>`,
    who: () => `<div class="kf-opts">${chip('who:', !f.who.length, 'Everyone')}${names.map((p) => chip(`who:${esc(p.name)}`, f.who.indexOf(p.name) >= 0, `<span class="kc-dot" style="background:${p.color}"></span><span class="kc-cut">${esc(p.name)}</span>`)).join('')}</div>`,
    tag: () => `<div class="kf-opts">${Object.keys(TAGS).map((k) => chip(`tag:${k}`, f.tag === k, `<span class="kc-dot" style="background:${TAGS[k].color}"></span>${esc(TAGS[k].short || TAGS[k].label)}`)).join('')}</div>`,
  };
  const rows = [['date', 'Date'], ['time', 'Time']].concat(f.allDay ? [] : [['len', 'Lasts']], [['rep', 'Repeats']], names.length ? [['who', 'Who']] : [], [['tag', 'Kind']]);
  const box = openSheet(el, 'form', `
    <div data-form class="kc-sheet kf-sheet">
      <div class="kf-top">
        <button data-f="cancel" class="kf-plain">Cancel</button>
        <div class="kf-head">${f.id ? 'Event' : 'New event'}</div>
        <button data-f="save" class="kf-plain kf-save">${f.id ? 'Save' : 'Add'}</button>
      </div>
      <div class="kf-body">
        ${repeating ? '<div class="kc-soft" style="font:500 16px Inter,sans-serif;text-align:right;padding:0 6px;flex:none">Changes every one</div>' : '' }
        <button data-f="type" class="kf-title${f.title ? '' : ' empty'}" data-title-box>${esc(f.title || 'What’s on?')}</button>
        ${f.error ? `<div class="kc-warn" style="font-size:18px;font-weight:600;padding:0 6px">${esc(f.error)}</div>` : ''}
        <div class="kf-list">
          ${rows.map(([k, label]) => `
            <button data-f="open:${k}" class="kf-item${open === k ? ' open' : ''}"><span class="kf-name">${label}</span><span class="kf-now">${rowValue(f, k)}</span><span class="kf-chev"></span></button>
            ${open === k ? `<div class="kf-more">${choices[k]()}</div>` : ''}`).join('')}
        </div>
        ${f.id ? `<div class="kf-list">${f.confirm && repeating ? `
            <div class="kf-opts" style="padding:14px 16px">
              <button data-f="del:one" class="kf-chip">Just ${esc(onLabel)}</button>
              <button data-f="del:later" class="kf-chip">This and later</button>
              <button data-f="del:all" class="kf-chip kf-red">Every one</button>
              <button data-f="keep" class="kf-chip">Keep it</button>
            </div>` : `<button data-f="delete" class="kf-item kf-del">${f.confirm ? 'Tap again to remove' : 'Remove event'}</button>`}</div>` : ''}
      </div>
    </div>`);
  if (fkb) { const b = box.querySelector('[data-title-box]'); if (b) b.classList.add('typing'); }
}

function typeTitle(el) {
  const f = form;
  if (!f || fkb) return;
  const host = el.querySelector('[data-detail]');
  const drawBox = () => {
    const b = el.querySelector('[data-title-box]');
    if (!b) return;
    b.textContent = f.title || 'What’s on?';
    b.classList.toggle('empty', !f.title);
  };
  const pool = () => {
    const seen = {};
    return recentTitles(6).concat(SUGGEST.map((x) => x.t)).filter((t) => { const k = t.toLowerCase(); if (seen[k]) return false; seen[k] = true; return true; });
  };
  fkb = openKeyboard(host, {
    go: 'Done', slots: 5, text: f.title,
    suggest: (t) => { const q = t.trim().toLowerCase(); return pool().filter((x) => !q || x.toLowerCase().indexOf(q) === 0 || x.toLowerCase().indexOf(` ${q}`) >= 0).slice(0, 5); },
    onChange: (t) => { f.title = t ? t.charAt(0).toUpperCase() + t.slice(1) : t; drawBox(); },
    onGo: (pick, k) => {
      if (pick) {
        f.title = pick;
        const sug = f.id ? null : SUGGEST.filter((x) => x.t === pick)[0];
        if (sug && f.reviewed) f.tag = sug.tag;
        else if (sug) { f.tag = sug.tag; f.allDay = !!sug.allDay; if (sug.at != null) f.mins = sug.at; if (sug.len) f.minutes = sug.len; f.repeat = sug.repeat || 'none'; }
      }
      if (f.wiz && f.step === 'what' && f.title.trim()) { f.error = ''; wzAdvance(f); }
      k.close();
    },
    onClose: () => { fkb = null; if (form) drawForm(el); },
  });
  const b = el.querySelector('[data-title-box]');
  if (b) b.classList.add('typing');
}

function closeForm(el) {
  if (fkb) { const k = fkb; fkb = null; k.close(); }
  const back = form && form.back;
  form = null;
  closeSheet(el);
  return back;
}

function clampDay(d) {
  const first = startOfWeek(new Date());
  const last = shiftDay(first, MAX_AHEAD * 7 + 6);
  return d < first ? first : d > last ? last : d;
}

function goToWeekOf(d) {
  const weeks = Math.floor(dayDiff(startOfWeek(new Date()), midnightOf(d)) / 7);
  weekOffset = Math.max(MIN_WEEK, Math.min(MAX_AHEAD, weeks));
  monthOffset = Math.max(minMonth(), Math.min(MAX_MONTH, monthsFromNow(d)));
}

function offerUndo(el, text, restore) {
  undo = { text, restore };
  clearTimeout(undoTimer);
  undoTimer = setTimeout(() => {
    undo = null;
    const bar = el.querySelector('[data-undo-bar]');
    if (bar) bar.remove();
  }, 10000);
}

function formAction(el, act, btn) {
  const f = form;
  if (!f) return;
  if (f.wiz && Date.now() < wzQuiet) return;
  if (act === 'type') { typeTitle(el); return; }
  if (fkb) { fkb.close(); return; }
  if (act.indexOf('open:') === 0) { const k = act.slice(5); f.open = f.open === k ? '' : k; drawForm(el); return; }
  if (act === 'w:next') {
    if (f.step === 'what' && !f.title.trim()) { f.error = 'Tap one, or type what it is'; drawForm(el); return; }
    f.error = '';
    wzAdvance(f);
    drawForm(el);
    return;
  }
  if (act === 'w:back') { const steps = wzSteps(f); f.step = steps[Math.max(0, steps.indexOf(f.step) - 1)]; f.error = ''; drawForm(el); return; }
  if (act.indexOf('w:go:') === 0) { f.step = act.slice(5); f.askLen = f.step === 'time' && f.allDay; f.error = ''; drawForm(el); return; }
  if (act !== 'delete') f.confirm = false;
  f.error = '';
  if (act === 'cancel') {
    const back = closeForm(el);
    if (back) showDayOn(el, back);
    return;
  }
  if (act === 'save') {
    const was = f.id ? getMyEvent(f.id) : null;
    try {
      saveMyEvent({ id: f.id, title: f.title, date: isoDay(f.date), allDay: f.allDay,
        time: `${String(Math.floor(f.mins / 60)).padStart(2, '0')}:${String(f.mins % 60).padStart(2, '0')}`, minutes: f.minutes, repeat: f.repeat,
        who: f.who, tag: f.tag });
    } catch (err) { f.error = err.message || 'Couldn’t save'; drawForm(el); return; }
    const d = was && f.on && was.date === isoDay(f.date) && getDay(f.on).events.some((e) => e.id === f.id && !(e.start < f.on)) ? f.on : f.date;
    form = null;
    goToWeekOf(d);
    draw(el);
    showDayOn(el, d);
    return;
  }
  if (act === 'delete' || act.indexOf('del:') === 0) {
    const was = getMyEvent(f.id);
    if (!was) { form = null; draw(el); return; }
    const repeating = was.repeat && was.repeat !== 'none';
    if (act === 'delete' && !f.confirm) { f.confirm = true; drawForm(el); return; }
    const on = f.on || f.date;
    let text = `Removed “${was.title}”`;
    if (act === 'del:one') { skipMyEventOn(f.id, on); text = `Removed “${was.title}” on ${on.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}`; }
    else if (act === 'del:later') { endMyEventBefore(f.id, on); text = `“${was.title}” stops before ${on.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`; }
    else if (act === 'del:all' || !repeating) removeMyEvent(f.id);
    else return;
    const back = f.back || on;
    form = null;
    offerUndo(el, text, () => restoreMyEvent(was));
    draw(el);
    showDayOn(el, back);
    return;
  }
  if (act === 'keep') { drawForm(el); return; }
  if (act === 'title') {
    f.title = btn ? btn.dataset.titleChip : f.title;
    const s = f.id ? null : SUGGEST.filter((x) => x.t === f.title)[0];
    if (s && f.reviewed) f.tag = s.tag;
    else if (s) {
      f.tag = s.tag;
      f.allDay = !!s.allDay;
      if (s.at != null) f.mins = s.at;
      if (s.len) f.minutes = s.len;
      f.repeat = s.repeat || 'none';
    }
    if (f.wiz) wzAdvance(f);
    drawForm(el);
    if (f.wiz) wzQuiet = Date.now() + 450;
    return;
  }
  const setDay = (d) => { f.date = clampDay(d); f.cal = new Date(f.date.getFullYear(), f.date.getMonth(), 1); };
  if (act.indexOf('pick:') === 0) { const d = fromIso(act.slice(5)); if (canAddOn(d)) setDay(d); }
  else if (act.indexOf('cal') === 0) {
    const to = new Date(f.cal.getFullYear(), f.cal.getMonth() + +act.slice(3), 1);
    if (canAddOn(to) || canAddOn(new Date(to.getFullYear(), to.getMonth() + 1, 0))) f.cal = to;
  }
  else if (act === 'allday') f.allDay = true;
  else if (act.indexOf('at:') === 0) { f.allDay = false; f.mins = +act.slice(3); }
  else if (act === 'timed') f.allDay = false;
  else if (act.indexOf('len:') === 0) f.minutes = +act.slice(4);
  else if (act.indexOf('rep:') === 0) f.repeat = act.slice(4);
  else if (act.indexOf('tag:') === 0) f.tag = TAGS[act.slice(4)] ? act.slice(4) : 'plan';
  else if (act.indexOf('who:') === 0) {
    const n = act.slice(4);
    if (!n) f.who = [];
    else if (f.who.indexOf(n) >= 0) f.who = f.who.filter((x) => x !== n);
    else f.who = f.who.concat([n]);
  }
  else if (act[0] === 't') f.mins = (f.mins + +act.slice(1) + 1440) % 1440;
  const moved = f.wiz && /^(pick:|at:|allday$|len:|rep:)/.test(act);
  if (moved) wzAdvance(f);
  drawForm(el);
  if (moved) wzQuiet = Date.now() + 450;
}

export function mount(el) {
  view = 'month';
  weekOffset = 0;
  monthOffset = 0;
  form = null;
  sheet = '';
  undo = null;
  checking = false;
  album = null;
  draw(el);
  const step = (n) => {
    if (view === 'month') monthOffset = n === 0 ? 0 : Math.max(minMonth(), Math.min(MAX_MONTH, monthOffset + n));
    else weekOffset = n === 0 ? 0 : Math.max(MIN_WEEK, Math.min(MAX_AHEAD, weekOffset + n));
  };
  let touch = null, swipedAt = 0;
  el.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    touch = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
  }, { passive: true });
  el.addEventListener('touchend', (e) => {
    const t = e.changedTouches[0];
    if (!touch || !t || sheet || form) { touch = null; return; }
    const dx = t.clientX - touch.x, dy = t.clientY - touch.y;
    touch = null;
    if (Math.abs(dx) < 80 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const before = view === 'month' ? monthOffset : weekOffset;
    step(dx < 0 ? 1 : -1);
    swipedAt = Date.now();
    if ((view === 'month' ? monthOffset : weekOffset) !== before) draw(el);
  });
  el.addEventListener('click', (e) => {
    if (Date.now() - swipedAt < 500) return;
    const box = el.querySelector('[data-detail]');
    if (e.target.closest('[data-undo]') && undo) {
      try { undo.restore(); } catch (err) { }
      undo = null;
      clearTimeout(undoTimer);
      const open = sheet === 'day' ? el.querySelector('[data-day-box]') : null;
      const day = open ? fromIso(open.dataset.dayBox) : null;
      draw(el);
      if (day) showDayOn(el, day);
      return;
    }
    if (form) {
      const fb = e.target.closest('[data-f]');
      if (fb && !fb.disabled) formAction(el, fb.dataset.f, fb);
      return;
    }
    const add = e.target.closest('[data-add]');
    if (add) {
      const back = add.dataset.add ? fromIso(add.dataset.add) : null;
      const first = view === 'month' ? monthStart() : weekStart();
      const shown = (view === 'month' ? monthOffset : weekOffset) !== 0 && first > new Date() ? first : new Date();
      showForm(el, { date: back || clampDay(midnightOf(shown)), back });
      return;
    }
    if (sheet) {
      const ed = e.target.closest('[data-edit]');
      if (ed) {
        const shown = el.querySelector('[data-day-box]');
        const on = shown ? fromIso(shown.dataset.dayBox) : null;
        showForm(el, { id: ed.dataset.edit, back: on, on: ed.dataset.starts ? fromIso(ed.dataset.starts) : on });
        return;
      }
      const check = e.target.closest('[data-check]');
      if (check && !checking) {
        checking = true;
        showCals(el);
        refreshCalendars(true).then(() => {
          checking = false;
          if (!el.isConnected) return;
          if (sheet === 'cals') { stale = true; showCals(el); } else onUpdate();
        });
        return;
      }
      if (e.target === box || e.target.closest('[data-close]')) closeSheet(el);
      return;
    }
    if (e.target.closest('[data-cals]')) { showCals(el); return; }
    const jump = e.target.closest('[data-jump]');
    if (jump) {
      const d = fromIso(jump.dataset.jump);
      if (!jump.hasAttribute('data-any')) { goToWeekOf(d); draw(el); }
      showDayOn(el, d);
      return;
    }
    const v = e.target.closest('[data-view]');
    if (v) {
      if (v.dataset.view === view) return;
      if (v.dataset.view === 'month') goToWeekOf(weekOffset === 0 ? new Date() : shiftDay(weekStart(), 3));
      else goToWeekOf(monthOffset === 0 ? new Date() : monthStart());
      view = v.dataset.view;
      draw(el);
      return;
    }
    const day = e.target.closest('[data-day]');
    if (day) { showDayOn(el, fromIso(day.dataset.day)); return; }
    const b = e.target.closest('[data-step]');
    if (!b || b.disabled) return;
    step(+b.dataset.step);
    draw(el);
  });
  onUpdate = () => {
    if (!el.isConnected) return;
    if (form || sheet) { stale = true; return; }
    draw(el);
  };
  window.addEventListener('calendar-updated', onUpdate);
  onPhotos = () => { album = null; onUpdate(); };
  window.addEventListener('tablet-photos', onPhotos);
  stopTrips = onTripsChanged(onUpdate);
  window.addEventListener('extras-changed', onUpdate);
  refreshCalendars();
  let day = new Date().toDateString();
  timer = setInterval(() => {
    const now = new Date().toDateString();
    if (now !== day) { day = now; album = null; onUpdate(); }
  }, 60000);
}

export function unmount() {
  form = null;
  if (fkb) { const k = fkb; fkb = null; k.close(); }
  sheet = '';
  undo = null;
  album = null;
  if (stopCodes) { stopCodes(); stopCodes = null; }
  clearInterval(timer);
  clearTimeout(undoTimer);
  window.removeEventListener('calendar-updated', onUpdate);
  window.removeEventListener('tablet-photos', onPhotos);
  window.removeEventListener('extras-changed', onUpdate);
  if (stopTrips) { stopTrips(); stopTrips = null; }
}
