// Kitchen display · App menu: every app on one page.
//
// A grid of cards, all in view at once (no swiping): each is an app in its own colour with
// one line of what it has right now (the temperature, the timer counting down, how much is
// on the shopping list, what's next on the calendar, tonight's dinner, the newest note). A
// tap opens the app. The extra apps the household kept on (Settings) each have a card too.
//
// The weak graphics chip: nothing here moves; the only thing that changes by itself is a
// running timer's time, once a second.
import { hourText, clockTime, clockAmPm, timeText } from '../services/display.js';
import { settings } from '../config.js';
import { getLocation, manualPlace, knownPlace } from '../services/location.js';
import { getWeather, describe } from '../services/weather.js';
import { getAlerts } from '../services/weather-alerts.js';
import { photos as samplePhotos } from '../services/family-sample.js';
import { thisWeekCount, upcoming } from '../services/calendar-data.js';
import { loadMessages, onMessagesChanged } from '../services/messages-data.js';
import { tonight, weekRecipeIds, buildShoppingList, extraText, getPlan, markFor, dayKey, onKitchenChanged } from '../services/meal-plan.js';
import { isTablet, getPhotos, onPhotosChanged, thumbnail } from '../services/tablet-photos.js';
import { getApps } from '../services/apps.js';
import { feature } from '../services/features.js';
import * as timerSvc from '../services/timers.js';
import { wxIcon } from '../art.js';
import { topBar, esc } from './ui.js';
import { extrasOn } from '../services/extras.js';

let offExtras = [];
let timer, secTimer, offNotes, offPhotos, offKitchen, offTimers, onWake, onOnline;

function clockParts() {
  const now = new Date();
  return {
    time: clockTime(now),
    ampm: clockAmPm(now),
    date: now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }),
  };
}

// Is it dark out? Today's sunrise/sunset from the Weather screen's saved forecast
// when there is one, otherwise a rough guess from the clock.
function isNight() {
  const now = Date.now();
  try {
    const f = JSON.parse(localStorage.getItem('forecast.v2') || 'null');
    if (f && f.sunrise && f.sunset && new Date(f.sunset).toDateString() === new Date().toDateString()) {
      return now < new Date(f.sunrise).getTime() || now > new Date(f.sunset).getTime();
    }
  } catch (e) { /* no saved forecast */ }
  const h = new Date().getHours();
  return h < 6 || h >= 18;
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// When something is: "Now", "Today 3 PM", "Tomorrow 9 AM", "Thursday", "In 8 days".
function whenWords(e) {
  const d = e.date instanceof Date ? e.date : new Date(e.date);
  const timed = d.getHours() || d.getMinutes();
  const at = () => (d.getMinutes() ? timeText(d) : hourText(d.getHours()));
  if (e.days === 0) return timed ? (d.getTime() <= Date.now() ? 'Now' : `Today ${at()}`) : 'Today';
  if (e.days === 1) return timed ? `Tomorrow ${at()}` : 'Tomorrow';
  if (e.days < 7) return `${d.toLocaleDateString('en-US', { weekday: 'long' })}${timed ? ` ${at()}` : ''}`;
  return `In ${e.days} days`;
}

// The last weather downloaded today (for when the Wi-Fi is down), or null. Only in the
// degrees chosen in Settings, and for the place the weather is for now.
function savedWeather() {
  try {
    const w = JSON.parse(localStorage.getItem('weather.v1') || 'null');
    if (!w || !w.at || new Date(w.at).toDateString() !== new Date().toDateString()) return null;
    if (w.units && w.units !== settings.units) return null;
    const place = manualPlace() || knownPlace();
    if (place && typeof place.lat === 'number' && typeof w.lat === 'number' && Math.abs(place.lat - w.lat) > 0.05) return null;
    return w;
  } catch (e) { return null; }
}

// e.g. "Cloudy · rain later": say what's coming if it differs from now.
function weatherLine(w) {
  const now = describe(w.code);
  const later = (w.hours || []).filter((h) => new Date(h.time).getTime() > Date.now())
    .map((h) => describe(h.code)).find((d) => d.label !== now.label);
  return later && later.icon !== now.icon ? `${now.label} · ${later.label.toLowerCase()} later` : now.label;
}

// ---- What each card shows: its name, a word beside it, one line (and for two, a big number) ----
const tile = ({ name, side = '', big = '', line = '', icon = '', warn = false }) => `<div class="lg-head"><span class="lg-name">${name}</span>${side ? `<span class="lg-side">${side}</span>` : ''}</div>
  ${big ? `<div class="lg-big">${big}</div>` : ''}
  ${line ? `<div class="lg-line${warn ? ' warn' : ''}">${line}</div>` : ''}
  ${icon ? `<div class="lg-icon">${icon}</div>` : ''}`;
const glyph = (k) => `<svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;

function calendarTile() {
  const week = thisWeekCount();
  const next = upcoming(1)[0];
  return tile({ name: 'Calendar', side: week ? `${week} this week` : '', line: next ? `<b>${esc(whenWords(next))}</b> · ${esc(next.name)}` : 'Nothing coming up yet', icon: glyph('calendar') });
}

// The sky behind the weather card, and whether its text is dark or light.
function weatherLook(kind, night) {
  if (night) return { bg: 'linear-gradient(180deg,#232C48 0%,#3A4668 100%)', ink: '#FFFFFF', soft: '#C9D2E8' };
  switch (kind) {
    case 'sun': return { bg: 'linear-gradient(180deg,#5FA8E0 0%,#A9D3F0 70%,#DDEEF8 100%)', ink: '#FFFFFF', soft: '#F0F8FF' };
    case 'partly': return { bg: 'linear-gradient(180deg,#6C9FCB 0%,#A8C8E2 70%,#D5E3EE 100%)', ink: '#FFFFFF', soft: '#F0F6FB' };
    case 'snow': return { bg: 'linear-gradient(180deg,#7C8FA8 0%,#AEBDCE 60%,#DCE4EC 100%)', ink: '#FFFFFF', soft: '#EEF3F8' };
    case 'storm': return { bg: 'linear-gradient(180deg,#444E62 0%,#6C778A 100%)', ink: '#FFFFFF', soft: '#D5DBE5' };
    default: return { bg: 'linear-gradient(180deg,#5E6E88 0%,#93A2B6 60%,#B9C4D2 100%)', ink: '#FFFFFF', soft: '#E8EDF3' };
  }
}
// w: a weather result; note: a word after it ("from 3:40 PM"); alert: a warning's name.
function weatherTile(w, { note = '', alert = '' } = {}) {
  const kind = describe(w.code).icon;
  const night = isNight();
  return {
    look: weatherLook(kind, night),
    html: tile({ name: 'Weather', big: `${esc(w.temp)}°`, line: alert ? `⚠ ${esc(alert)}` : `${esc(weatherLine(w))}${note ? ` · ${esc(note)}` : ''}`, warn: !!alert, icon: wxIcon(kind, 64, night) }),
  };
}

// The timers worth showing: ringing first, then the ones still going.
function liveTimers() {
  const rank = { done: 0, running: 1, paused: 2 };
  return timerSvc.timers().filter((t) => timerSvc.state(t) !== 'stopped' && !timerSvc.missed(t))
    .sort((a, b) => (rank[timerSvc.state(a)] - rank[timerSvc.state(b)]) || (timerSvc.left(a) - timerSvc.left(b)));
}
const timeLeft = (t) => (timerSvc.state(t) === 'done' ? 'Done' : timerSvc.fmt(timerSvc.left(t)));
function timersTile() {
  const list = liveTimers();
  if (!list.length) return tile({ name: 'Timers', line: 'Nothing ticking right now', icon: glyph('timer') });
  const t = list[0];
  const st = timerSvc.state(t);
  const ringing = list.filter((x) => timerSvc.state(x) === 'done').length;
  return tile({ name: 'Timers', side: ringing ? 'Time’s up!' : st === 'paused' ? 'Paused' : '', big: `<span data-left>${timeLeft(t)}</span>`,
    line: `${esc(t.label || 'Timer')}${list.length > 1 ? ` · and ${list.length - 1} more` : ''}`, icon: glyph('timer') });
}

function shoppingTile(l) {
  const items = l.extras.filter((x) => !x.got).map((x) => extraText(x));
  l.sections.forEach((s) => s.items.forEach((x) => { if (!x.got) items.push(x.name); }));
  const got = l.extras.filter((x) => x.got).length + l.sections.reduce((n, s) => n + s.items.filter((x) => x.got).length, 0);
  if (!items.length) return tile({ name: 'Shopping list', line: got ? 'Everything is ticked off' : 'Nothing on the list yet', icon: glyph('list') });
  const cap = (t) => String(t).charAt(0).toUpperCase() + String(t).slice(1);
  return tile({ name: 'Shopping list', side: `${items.length} to get`, line: `${items.slice(0, 2).map((t) => esc(cap(t))).join(', ')}${items.length > 2 ? ` and ${items.length - 2} more` : ''}`, icon: glyph('list') });
}

// t: what tonight() found (or null).
function recipesTile(t) {
  const mark = markFor(getPlan(), dayKey(new Date()), 'dinner');
  const line = t && t.planned ? `<b>Tonight</b> · ${esc(t.entry.t)}` : mark === 'out' ? '<b>Tonight</b> · Eating out' : mark === 'leftovers' ? '<b>Tonight</b> · Leftovers'
    : t ? `<b>An idea</b> · ${esc(t.entry.t)}` : 'What’s for dinner?';
  return tile({ name: 'Recipes', line, icon: glyph('pot') });
}

function messagesTile() {
  const list = loadMessages();
  if (!list.length) return tile({ name: 'Messages', line: 'No notes yet', icon: glyph('note') });
  const unread = list.filter((m) => !m.seen).length;
  const m = list[0];
  const text = String(m.text || '').trim() || (m.photo ? 'Sent a photo' : '');
  return tile({ name: 'Messages', side: unread ? `${unread} new` : '', line: `${m.who ? `<b>${esc(m.who)}</b> · ` : ''}${esc(text)}`, icon: glyph('note') });
}

// With no photos yet, the card goes where they are added rather than to an empty Gallery.
const galleryHref = () => (isTablet() && !getPhotos().length ? '#/addphotos' : '#/photos');
function galleryTile() {
  if (!isTablet()) return tile({ name: 'Gallery', side: plural(samplePhotos.length, 'photo', 'photos'), line: 'Sample pictures (preview on a computer)', icon: glyph('photo') });
  const all = getPhotos();
  if (!all.length) return tile({ name: 'Gallery', line: 'Add photos from your phone', icon: glyph('photo') });
  return tile({ name: 'Gallery', side: plural(all.length, 'photo', 'photos'), line: `Newest: ${esc(all[0].caption || `added ${String(all[0].day || '').toLowerCase()}`)}`, icon: glyph('photo') });
}

function appsSub() {
  const apps = getApps();
  if (!apps.length) return 'YouTube, Spotify & more';
  const names = apps.slice(0, 2).map((a) => a.label).join(', ');
  return apps.length > 2 ? `${names} & ${apps.length - 2} more` : names;
}
const ICON = {
  plan: '<rect x="3.5" y="4" width="17" height="16" rx="3"/><path d="M3.5 9h17M9 9v11M15 9v11"/>',
  camera: '<path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  convert: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
  apps: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
};
Object.assign(ICON, {
  timer: '<circle cx="12" cy="13.500" r="7.500"/><path d="M12 9.500v4l2.500 2M9.500 2.500h5"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>',
  pot: '<path d="M4 10h16v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M2 10h20M9 6.500c0-1.500 1-1.500 1-3M14 6.500c0-1.500 1-1.500 1-3"/>',
  note: '<path d="M5 4h14v11l-5 5H5z"/><path d="M14 20v-5h5"/>',
  photo: '<rect x="3.500" y="5" width="17" height="14" rx="2.500"/><circle cx="9" cy="10" r="1.800"/><path d="M4 17l5-4 4 3 3-2 4 3"/>',
  calendar: '<rect x="3.500" y="5" width="17" height="15" rx="2.500"/><path d="M3.500 10h17M8 3v4M16 3v4"/>',
  bills: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  chores: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.500 12l2.500 2.500L15.500 9.500"/>',
  care: '<path d="M12 20v-8M8 20h8"/><path d="M12 12c0-4 3-6 7-6 0 4-3 6-7 6z"/><path d="M12 15c0-3-2-5-6-5 0 3 2 5 6 5z"/>',
  trips: '<rect x="4" y="8" width="16" height="12" rx="2.500"/><path d="M9 8V5.500h6V8M4 13h16"/>',
  datenight: '<path d="M12 20s-7-4.500-7-10a4 4 0 0 1 7-2.500A4 4 0 0 1 19 10c0 5.500-7 10-7 10z"/>',
  question: '<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.700.400-1 1-1 1.700M12 17h.01"/>',
  photoweek: '<path d="M12 3.500l2.600 5.400 5.900.800-4.300 4.100 1.100 5.800L12 16.800l-5.300 2.800 1.100-5.800-4.300-4.100 5.900-.800z"/>',
  manual: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11"/>',
  car: '<path d="M4 16v-3l2-5h12l2 5v3z"/><path d="M4 13h16"/><circle cx="7.500" cy="16.500" r="1.500"/><circle cx="16.500" cy="16.500" r="1.500"/>',
});
function planLine() {
  const n = weekRecipeIds().length;
  return n ? plural(n, 'meal planned this week', 'meals planned this week') : 'Plan the week’s meals';
}
const CARDS = [
  { id: 'calendar', href: '#/calendar', bg: '#F4F0FA', ink: '#2A2440', soft: '#6A5E86' },
  { id: 'weather', href: '#/forecast', bg: 'linear-gradient(180deg,#5E6E88 0%,#93A2B6 60%,#B9C4D2 100%)', ink: '#FFFFFF', soft: '#E8EDF3' },
  { id: 'shopping', href: '#/shopping', bg: '#FFFDF6', ink: '#23301E', soft: '#5E7A4E' },
  { id: 'timers', href: '#/timers', bg: 'linear-gradient(180deg,#3A2A2A,#24181A)', ink: '#FFFFFF', soft: '#E8C8B8' },
  { id: 'recipes', href: '#/recipes', bg: 'linear-gradient(180deg,#E2703A,#A8401E)', ink: '#FFFFFF', soft: '#FFE2C8' },
  { id: 'messages', href: '#/messages', bg: '#FCEBB0', ink: '#3A2E10', soft: '#7A6222' },
  { id: 'photos', href: '#/photos', bg: '#15171E', ink: '#FFFFFF', soft: '#C9CFD6' },
  { id: 'plan', href: '#/plan', bg: '#2F6B4F', ink: '#FFFFFF', soft: '#CDE8D8', door: () => tile({ name: 'Week plan', line: esc(planLine()), icon: glyph('plan') }) },
  { id: 'camera', href: '#/camera', bg: '#2C2C30', ink: '#FFFFFF', soft: '#C9C9CF', feature: 'camera', door: () => tile({ name: 'Camera', line: 'Photos and group shots', icon: glyph('camera') }) },
  { id: 'convert', href: '#/convert', bg: '#4B4A9E', ink: '#FFFFFF', soft: '#D8D7F5', door: () => tile({ name: 'Conversions', line: 'Cups, grams, oven', icon: glyph('convert') }) },
  { id: 'apps', href: '#/apps', bg: '#1E1E22', ink: '#FFFFFF', soft: '#C9C9CF', feature: 'apps', door: () => tile({ name: 'Apps', line: esc(appsSub()), icon: glyph('apps') }) },
  { id: 'settings', href: '#/settings', bg: '#E9E9EE', ink: '#1C1C1E', soft: '#6E6E73', door: () => tile({ name: 'Settings', icon: glyph('settings') }) },
];

export function mount(el) {
  const c = clockParts();
  const shown = CARDS.filter((k) => !k.feature || feature(k.feature));
  // The extra apps the household kept switched on (Settings), just before Settings.
  const extras = extrasOn();
  shown.splice(shown.length - 1, 0, ...extras.map((x) => ({ id: x.id, href: `#/${x.id}`, bg: x.bg, ink: x.ink, soft: x.soft })));
  const cols = shown.length > 15 ? 6 : 5;

  el.innerHTML = `
  <style>
    .lc-root{position:absolute;top:0;right:0;bottom:0;left:0;color:#FFFFFF;display:flex;flex-direction:column;
      background:radial-gradient(1200px 700px at 50% 30%,#4A3A5E 0%,#231B30 70%)}
    .lc-top{padding:26px 40px 0;flex:none}
    .lc-clock{text-align:right;flex:none;margin-left:10px}
    .lc-clock .d{font:500 16px Inter,sans-serif;color:#D9CDE8;white-space:nowrap}
    .lc-clock .t{font:500 30px/1.1 Outfit,sans-serif;white-space:nowrap}
    .lc-clock .t span+span{font-size:17px;margin-left:6px;color:#D9CDE8}
    .lg-grid{flex:1;min-height:0;display:grid;grid-template-columns:repeat(${cols},minmax(0,1fr));grid-auto-rows:minmax(0,1fr);grid-gap:14px;padding:18px 40px 34px}
    .lg-card{border-radius:24px;position:relative;overflow:hidden;box-sizing:border-box;padding:16px 18px;text-decoration:none;display:flex;flex-direction:column;
      min-width:0;min-height:0;box-shadow:0 3px 8px rgba(0,0,0,.25);background-size:cover;background-position:center}
    .lg-card:active{transform:scale(.97)}
    .lg-head{display:flex;align-items:baseline;flex:none}
    .lg-name{font:700 ${cols > 5 ? 20 : 22}px/1.1 Outfit,sans-serif;min-width:0;overflow-wrap:anywhere}
    .lg-side{margin-left:auto;padding-left:8px;font:600 14px Inter,sans-serif;color:var(--soft);white-space:nowrap}
    .lg-big{font:400 ${cols > 5 ? 40 : 46}px/1 Outfit,sans-serif;margin-top:8px;flex:none;font-variant-numeric:tabular-nums}
    .lg-line{font:500 ${cols > 5 ? 15 : 16}px/1.3 Inter,sans-serif;color:var(--soft);margin-top:6px;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow-wrap:anywhere}
    .lg-big + .lg-line{max-width:calc(100% - 56px)}
    .lg-line b{font-weight:700;color:inherit}
    .lg-line.warn{color:#FFFFFF;background:#C2331F;border-radius:10px;padding:4px 8px;align-self:flex-start;font-weight:600}
    .lg-icon{position:absolute;right:12px;bottom:10px;opacity:.55;line-height:0}
    .lg-card.pic .lg-head,.lg-card.pic .lg-line{text-shadow:0 1px 4px rgba(0,0,0,.8)}
  </style>
  <div class="lc-root">
    <div class="lc-top">${topBar({
    title: 'Menu', back: '#/home', backLabel: '← Home', tone: 'dark',
    right: `<div class="lc-clock"><div class="d" data-date>${c.date}</div><div class="t"><span data-time>${c.time}</span><span data-ampm${c.ampm ? '' : ' style="display:none"'}>${c.ampm}</span></div></div>`,
  })}</div>
    <div class="lg-grid">
      ${shown.map((k) => `<a class="lg-card" data-card="${k.id}" href="${k.href}" style="background:${k.bg};color:${k.ink};--soft:${k.soft}"></a>`).join('')}
    </div>
  </div>`;

  const $ = (s) => el.querySelector(s);
  const card = (id) => $(`[data-card="${id}"]`);
  const fill = (id, html) => { const box = card(id); if (box) box.innerHTML = html; };

  // The cards that are only a door are drawn once.
  shown.forEach((k) => { if (k.door) fill(k.id, k.door()); });

  // ---- The extra apps: each one's own service says what its card shows ----
  offExtras = [];
  extras.forEach((x) => {
    fill(x.id, tile({ name: esc(x.name), icon: ICON[x.id] ? glyph(x.id) : '' }));
    x.load().then((m) => {
      if (!el.isConnected) return;
      const draw = () => {
        const box = card(x.id);
        if (!box) return;
        const look = (typeof m.menuCardLook === 'function' ? m.menuCardLook() : m.menuCardLook) || {};
        const data = m.menuCard ? m.menuCard() : {};
        const bg = look.bg || m.menuCardBg || data.bg;
        if (bg) box.style.background = bg;
        if (look.ink || data.ink) box.style.color = look.ink || data.ink;
        if (look.soft || data.soft) box.style.setProperty('--soft', look.soft || data.soft);
        box.innerHTML = tile({ name: esc(data.title || x.name), side: data.badge ? String(data.badge) : '', line: esc((data.lines || []).filter(Boolean).slice(0, 2).join(' · ')), icon: ICON[x.id] ? glyph(x.id) : '' });
      };
      draw();
      if (m.onChanged) offExtras.push(m.onChanged(() => { if (el.isConnected) draw(); }));
    }).catch(() => {});
  });

  // ---- Calendar, notes, photos: read straight from this screen's own storage ----
  const showCalendar = () => fill('calendar', calendarTile());
  const showNotes = () => fill('messages', messagesTile());
  const showGallery = () => {
    const box = card('photos');
    box.innerHTML = galleryTile();
    box.setAttribute('href', galleryHref());
    // The newest photo behind the words, as a small copy (the full picture is far too big for a card).
    const newest = isTablet() ? getPhotos().filter((x) => !x.video)[0] : null;
    if (!isTablet() && samplePhotos[0]) { box.style.background = samplePhotos[0].art; box.classList.add('pic'); }
    if (newest) {
      thumbnail(newest.src, { w: 260, h: 200, wanted: () => el.isConnected && box.isConnected }).then((url) => {
        if (url && box.isConnected) { box.style.backgroundImage = `linear-gradient(180deg,rgba(0,0,0,.55) 0%,rgba(0,0,0,.1) 60%),url("${url}")`; box.classList.add('pic'); }
      }).catch(() => {});
    }
  };
  showCalendar();
  showNotes();
  showGallery();

  // ---- Recipes and the shopping list ----
  const showRecipes = () => tonight().catch(() => null).then((t) => { if (el.isConnected) fill('recipes', recipesTile(t)); });
  const showShopping = () => buildShoppingList().then((l) => { if (el.isConnected) fill('shopping', shoppingTile(l)); })
    .catch(() => { if (el.isConnected) fill('shopping', tile({ name: 'Shopping list', line: 'The list is one tap away', icon: glyph('list') })); });
  fill('recipes', tile({ name: 'Recipes', icon: glyph('pot') }));
  fill('shopping', tile({ name: 'Shopping list', icon: glyph('list') }));
  showRecipes();
  showShopping();
  // Something was added from a phone while the menu is open: the cards follow.
  // (A few changes in a row are counted once.)
  let kitchenWait = 0;
  const offChanges = onKitchenChanged(() => {
    clearTimeout(kitchenWait);
    kitchenWait = setTimeout(() => { if (el.isConnected) { showShopping(); showRecipes(); } }, 300);
  });
  offKitchen = () => { clearTimeout(kitchenWait); offChanges(); };

  // ---- Timers: the time counts down once a second, only while something is going ----
  let timerShape = '';
  const shapeNow = () => liveTimers().map((t) => `${t.id}:${timerSvc.state(t)}`).join(',');
  const showTimers = () => { timerShape = shapeNow(); fill('timers', timersTile()); };
  const second = () => {
    if (!el.isConnected || document.hidden) return;
    if (shapeNow() !== timerShape) { showTimers(); return; } // one finished, or dropped off
    if (!timerShape) return;
    const left = card('timers').querySelector('[data-left]');
    const t = liveTimers()[0];
    if (left && t && timerSvc.state(t) === 'running') left.textContent = timeLeft(t);
  };
  showTimers();
  secTimer = setInterval(second, 1000);
  offTimers = timerSvc.onTimersChanged(() => { if (el.isConnected) showTimers(); });

  // ---- The clock turns over exactly on the minute. At midnight the date and the cards
  // (what's next on the calendar, tonight's dinner) move on too. ----
  let day = new Date().toDateString();
  const tick = () => {
    clearTimeout(timer);
    if (!el.isConnected) return;
    const n = clockParts();
    const ampm = $('[data-ampm]');
    $('[data-time]').textContent = n.time;
    ampm.textContent = n.ampm;
    ampm.style.display = n.ampm ? '' : 'none'; // 24-hour clock: no empty gap after the time
    $('[data-date]').textContent = n.date;
    if (new Date().toDateString() !== day) {
      day = new Date().toDateString();
      showCalendar();
      showNotes();
      showRecipes();
      showShopping();
    }
    timer = setTimeout(tick, 60000 - (Date.now() % 60000) + 30);
  };
  timer = setTimeout(tick, 60000 - (Date.now() % 60000) + 30);
  onWake = () => { if (!document.hidden) { tick(); second(); } };
  document.addEventListener('visibilitychange', onWake);

  // Notes and photos arrive from phones while the menu is open: keep the cards current.
  offNotes = onMessagesChanged(() => { if (el.isConnected) showNotes(); });
  offPhotos = onPhotosChanged(() => { if (el.isConnected) showGallery(); });

  // ---- Weather: today's saved one at once, the fresh one when it arrives ----
  const showWeather = (w, more) => {
    const k = weatherTile(w, more);
    const box = card('weather');
    box.style.background = k.look.bg;
    box.style.color = k.look.ink;
    box.style.setProperty('--soft', k.look.soft);
    box.innerHTML = k.html;
  };
  const early = savedWeather();
  if (early) showWeather(early);
  else fill('weather', tile({ name: 'Weather', line: 'Looking outside…', icon: wxIcon('cloud', 64) }));
  let loading = false;
  async function loadWeather() {
    if (loading) return;
    loading = true;
    try {
      const loc = await getLocation();
      const w = await getWeather(loc);
      if (!el.isConnected) return;
      showWeather(w);
      const alerts = await getAlerts(loc).catch(() => []);
      if (!el.isConnected) return;
      // A warning takes the words' place, in red: easy to spot from across the kitchen.
      if (alerts.length) showWeather(w, { alert: alerts[0].event });
    } catch (err) {
      console.error(err);
      if (!el.isConnected) return;
      // No internet: today's last forecast beats an empty card (and says from when).
      const old = savedWeather();
      if (old) showWeather(old, { note: `from ${timeText(new Date(old.at))}` });
      else fill('weather', tile({ name: 'Weather', line: 'No internet right now', icon: wxIcon('cloud', 64) }));
    } finally {
      loading = false;
    }
  }
  loadWeather();
  // The Wi-Fi came back (or another town was chosen): try again at once.
  onOnline = () => { if (el.isConnected) loadWeather(); };
  window.addEventListener('online', onOnline);
  window.addEventListener('place-changed', onOnline);
}

export function unmount() {
  offExtras.forEach((off) => { try { if (off) off(); } catch (e) { /* already gone */ } });
  offExtras = [];
  clearTimeout(timer);
  clearInterval(secTimer);
  offNotes?.();
  offPhotos?.();
  offKitchen?.();
  offTimers?.();
  offNotes = offPhotos = offKitchen = offTimers = null;
  if (onWake) document.removeEventListener('visibilitychange', onWake);
  if (onOnline) { window.removeEventListener('online', onOnline); window.removeEventListener('place-changed', onOnline); }
  onWake = onOnline = null;
}
