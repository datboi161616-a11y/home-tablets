// Kitchen display · App menu: every app on one page.
//
// A grid of cards, all in view at once (no swiping): each is an app's picture (art.js,
// tileArt) on the app's own colour, with its name and one line of what it has right now (the temperature, the timer counting down, how much is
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
import { tileArt } from '../art.js';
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

// ---- What each card shows: its picture, its name, a word in the corner, one line (and for two, a big number) ----
const tile = ({ name, side = '', big = '', line = '', art = '', warn = false }) => `<div class="lg-art">${art}</div>
  ${side ? `<span class="lg-side">${side}</span>` : ''}
  <div class="lg-cap"><div class="lg-head"><span class="lg-name">${name}</span>${big ? `<span class="lg-big">${big}</span>` : ''}</div>
    ${line ? `<div class="lg-line${warn ? ' warn' : ''}">${line}</div>` : ''}</div>`;
const bare = (svg) => String(svg).replace(/<rect width="285" height="170" fill="[^"]*"\/>/, '');
const art = (k, ...how) => (tileArt[k] ? bare(tileArt[k](...how)) : '');
const fade = (top, bottom) => `linear-gradient(180deg,${top} 0%,${bottom} 100%)`;

function calendarTile() {
  const week = thisWeekCount();
  const next = upcoming(1)[0];
  return tile({ name: 'Calendar', side: week ? `${week} this week` : '', line: next ? `<b>${esc(whenWords(next))}</b> · ${esc(next.name)}` : 'Nothing coming up yet', art: art('calendar') });
}

// The sky the weather card is painted in.
const WX_BG = { sun: fade('#3F9BEA', '#8CC8F5'), partly: fade('#4F8FCC', '#9CC3E6'), cloud: fade('#5E6E88', '#93A2B6'), fog: fade('#6E7C90', '#A3AFBE'),
  rain: fade('#4A5F80', '#7C90AC'), snow: fade('#6F86A6', '#B4C4D6'), storm: fade('#3A4358', '#646F86') };
// w: a weather result; note: a word after it ("from 3:40 PM"); alert: a warning's name.
function weatherTile(w, { note = '', alert = '' } = {}) {
  const kind = describe(w.code).icon;
  const night = isNight();
  return {
    html: tile({ name: 'Weather', big: `${esc(w.temp)}°`, line: alert ? `⚠ ${esc(alert)}` : `${esc(weatherLine(w))}${note ? ` · ${esc(note)}` : ''}`, warn: !!alert, art: art('weather', kind, night) }),
    bg: night ? fade('#2B3558', '#1A2140') : WX_BG[kind] || WX_BG.cloud,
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
  if (!list.length) return tile({ name: 'Timers', line: 'Nothing ticking right now', art: art('timers') });
  const t = list[0];
  const st = timerSvc.state(t);
  const ringing = list.filter((x) => timerSvc.state(x) === 'done').length;
  return tile({ name: 'Timers', side: ringing ? 'Time’s up!' : st === 'paused' ? 'Paused' : '', big: `<span data-left>${timeLeft(t)}</span>`,
    line: `${esc(t.label || 'Timer')}${list.length > 1 ? ` · and ${list.length - 1} more` : ''}`, art: art('timers') });
}

function shoppingTile(l) {
  const items = l.extras.filter((x) => !x.got).map((x) => extraText(x));
  l.sections.forEach((s) => s.items.forEach((x) => { if (!x.got) items.push(x.name); }));
  const got = l.extras.filter((x) => x.got).length + l.sections.reduce((n, s) => n + s.items.filter((x) => x.got).length, 0);
  if (!items.length) return tile({ name: 'Shopping list', line: got ? 'Everything is ticked off' : 'Nothing on the list yet', art: art('grocery') });
  const cap = (t) => String(t).charAt(0).toUpperCase() + String(t).slice(1);
  return tile({ name: 'Shopping list', side: `${items.length} to get`, line: `${items.slice(0, 2).map((t) => esc(cap(t))).join(', ')}${items.length > 2 ? ` and ${items.length - 2} more` : ''}`, art: art('grocery') });
}

// t: what tonight() found (or null).
function recipesTile(t) {
  const mark = markFor(getPlan(), dayKey(new Date()), 'dinner');
  const line = t && t.planned ? `<b>Tonight</b> · ${esc(t.entry.t)}` : mark === 'out' ? '<b>Tonight</b> · Eating out' : mark === 'leftovers' ? '<b>Tonight</b> · Leftovers'
    : t ? `<b>An idea</b> · ${esc(t.entry.t)}` : 'What’s for dinner?';
  return tile({ name: 'Recipes', line, art: art('recipes') });
}

function messagesTile() {
  const list = loadMessages();
  if (!list.length) return tile({ name: 'Messages', line: 'No notes yet', art: art('messages') });
  const unread = list.filter((m) => !m.seen).length;
  const m = list[0];
  const text = String(m.text || '').trim() || (m.photo ? 'Sent a photo' : '');
  return tile({ name: 'Messages', side: unread ? `${unread} new` : '', line: `${m.who ? `<b>${esc(m.who)}</b> · ` : ''}${esc(text)}`, art: art('messages') });
}

// With no photos yet, the card goes where they are added rather than to an empty Gallery.
const galleryHref = () => (isTablet() && !getPhotos().length ? '#/addphotos' : '#/photos');
function galleryTile() {
  if (!isTablet()) return tile({ name: 'Gallery', side: plural(samplePhotos.length, 'photo', 'photos'), line: 'Sample pictures (preview on a computer)', art: art('photos') });
  const all = getPhotos();
  if (!all.length) return tile({ name: 'Gallery', line: 'Add photos from your phone', art: art('photos') });
  return tile({ name: 'Gallery', side: plural(all.length, 'photo', 'photos'), line: `Newest: ${esc(all[0].caption || `added ${String(all[0].day || '').toLowerCase()}`)}`, art: art('photos') });
}

function appsSub() {
  const apps = getApps();
  if (!apps.length) return 'YouTube, Spotify & more';
  const names = apps.slice(0, 2).map((a) => a.label).join(', ');
  return apps.length > 2 ? `${names} & ${apps.length - 2} more` : names;
}
function planLine() {
  const n = weekRecipeIds().length;
  return n ? plural(n, 'meal planned this week', 'meals planned this week') : 'Plan the week’s meals';
}
const CARDS = [
  { id: 'calendar', href: '#/calendar', bg: fade('#7F62DC', '#4A389E') },
  { id: 'weather', href: '#/forecast', bg: fade('#5E6E88', '#93A2B6') },
  { id: 'shopping', href: '#/shopping', bg: fade('#41AD70', '#1F7247') },
  { id: 'timers', href: '#/timers', bg: fade('#30417A', '#161E42') },
  { id: 'recipes', href: '#/recipes', bg: fade('#F28C3E', '#C2461A') },
  { id: 'messages', href: '#/messages', bg: fade('#22A8A6', '#0D6B76') },
  { id: 'photos', href: '#/photos', bg: fade('#F06F8E', '#B8365E') },
  { id: 'plan', href: '#/plan', bg: fade('#5DBB8E', '#2C7A58'), door: () => tile({ name: 'Week plan', line: esc(planLine()), art: art('plan') }) },
  { id: 'camera', href: '#/camera', bg: fade('#FFCB52', '#EE8A22'), feature: 'camera', door: () => tile({ name: 'Camera', line: 'Photos and group shots', art: art('camera') }) },
  { id: 'convert', href: '#/convert', bg: fade('#7170DE', '#3E3D9C'), door: () => tile({ name: 'Conversions', line: 'Cups, grams, oven', art: art('convert') }) },
  { id: 'apps', href: '#/apps', bg: fade('#454B66', '#1D2031'), feature: 'apps', door: () => tile({ name: 'Apps', line: esc(appsSub()), art: art('apps') }) },
  { id: 'settings', href: '#/settings', bg: fade('#7E8CA6', '#4D5970'), door: () => tile({ name: 'Settings', art: art('settings', '#FFFFFF', '#66738C') }) },
];
const EXTRA_BG = { bills: fade('#2584A6', '#12495F'), chores: fade('#4F90F2', '#2857BA'), care: fade('#F6BC62', '#DE8436'), trips: fade('#2BB9A8', '#127672'),
  datenight: fade('#E25A9E', '#9C2868'), question: fade('#8D60F2', '#5630B4'), photoweek: fade('#FF8E60', '#DD4C38'), manual: fade('#5AC6BA', '#278A82'), car: fade('#3F86DD', '#74ACEA') };

export function mount(el) {
  const c = clockParts();
  const shown = CARDS.filter((k) => !k.feature || feature(k.feature));
  // The extra apps the household kept switched on (Settings), just before Settings.
  const extras = extrasOn();
  shown.splice(shown.length - 1, 0, ...extras.map((x) => ({ id: x.id, href: `#/${x.id}`, bg: EXTRA_BG[x.id] || fade('#7E8CA6', '#4D5970') })));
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
    .lg-card{border-radius:26px;position:relative;overflow:hidden;box-sizing:border-box;text-decoration:none;display:flex;flex-direction:column;
      min-width:0;min-height:0;box-shadow:0 8px 16px rgba(0,0,0,.38),inset 0 1.5px 0 rgba(255,255,255,.32),inset 0 0 0 1.5px rgba(255,255,255,.1);color:#FFFFFF}
    .lg-card:active{transform:scale(.97)}
    /* (the picture, on a soft glow so it stands off the colour) */
    .lg-art{flex:1 1 0;min-height:0;padding:10px 6px 0;box-sizing:border-box;background:radial-gradient(circle at 50% 58%,rgba(255,255,255,.3) 0%,rgba(255,255,255,0) 62%);background-size:cover;background-position:center}
    .lg-art svg{width:100%;height:100%}
    .lg-cap{flex:none;padding:8px 14px 12px;background:linear-gradient(180deg,rgba(0,0,0,0) 0%,rgba(0,0,0,.22) 100%)}
    .lg-head{display:flex;align-items:baseline}
    .lg-name{font:700 ${cols > 5 ? 20 : 22}px/1.1 Outfit,sans-serif;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-shadow:0 1px 3px rgba(0,0,0,.35)}
    .lg-big{margin-left:auto;padding-left:8px;font:600 ${cols > 5 ? 26 : 29}px/1 Outfit,sans-serif;font-variant-numeric:tabular-nums;white-space:nowrap;text-shadow:0 1px 3px rgba(0,0,0,.35)}
    .lg-side{position:absolute;top:10px;right:10px;padding:4px 11px;border-radius:999px;background:#FFFFFF;color:#1D2430;font:700 13px Inter,sans-serif;white-space:nowrap;box-shadow:0 2px 5px rgba(0,0,0,.25)}
    .lg-line{font:500 ${cols > 5 ? 14 : 15}px/1.3 Inter,sans-serif;color:rgba(255,255,255,.88);margin-top:3px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .lg-line b{font-weight:700;color:#FFFFFF}
    .lg-line.warn{color:#FFFFFF;background:#C2331F;border-radius:8px;padding:1px 8px;display:inline-block;max-width:100%;box-sizing:border-box;font-weight:700}
  </style>
  <div class="lc-root">
    <div class="lc-top">${topBar({
    title: 'Menu', back: '#/home', backLabel: '← Home', tone: 'dark',
    right: `<div class="lc-clock"><div class="d" data-date>${c.date}</div><div class="t"><span data-time>${c.time}</span><span data-ampm${c.ampm ? '' : ' style="display:none"'}>${c.ampm}</span></div></div>`,
  })}</div>
    <div class="lg-grid">
      ${shown.map((k) => `<a class="lg-card" data-card="${k.id}" href="${k.href}" style="background:${k.bg}"></a>`).join('')}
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
    fill(x.id, tile({ name: esc(x.name), art: art(x.id) }));
    x.load().then((m) => {
      if (!el.isConnected) return;
      const draw = () => {
        const box = card(x.id);
        if (!box) return;
        const data = m.menuCard ? m.menuCard() : {};
        box.innerHTML = tile({ name: esc(data.title || x.name), side: data.badge ? String(data.badge) : '', line: esc((data.lines || []).filter(Boolean).slice(0, 2).join(' · ')), art: art(x.id) });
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
    // The newest photo is the card's picture, as a small copy (the full picture is far too big for a card).
    const newest = isTablet() ? getPhotos().filter((x) => !x.video)[0] : null;
    if (newest) {
      thumbnail(newest.src, { w: 260, h: 160, wanted: () => el.isConnected && box.isConnected }).then((url) => {
        const pic = box.querySelector('.lg-art');
        if (url && pic) { pic.innerHTML = ''; pic.style.padding = '0'; pic.style.backgroundImage = `url("${url}")`; }
      }).catch(() => {});
    }
  };
  showCalendar();
  showNotes();
  showGallery();

  // ---- Recipes and the shopping list ----
  const showRecipes = () => tonight().catch(() => null).then((t) => { if (el.isConnected) fill('recipes', recipesTile(t)); });
  const showShopping = () => buildShoppingList().then((l) => { if (el.isConnected) fill('shopping', shoppingTile(l)); })
    .catch(() => { if (el.isConnected) fill('shopping', tile({ name: 'Shopping list', line: 'The list is one tap away', art: art('grocery') })); });
  fill('recipes', tile({ name: 'Recipes', art: art('recipes') }));
  fill('shopping', tile({ name: 'Shopping list', art: art('grocery') }));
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
    card('weather').style.background = k.bg;
    card('weather').innerHTML = k.html;
  };
  const early = savedWeather();
  if (early) showWeather(early);
  else fill('weather', tile({ name: 'Weather', line: 'Looking outside…', art: art('weather', 'cloud') }));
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
      else fill('weather', tile({ name: 'Weather', line: 'No internet right now', art: art('weather', 'cloud') }));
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
