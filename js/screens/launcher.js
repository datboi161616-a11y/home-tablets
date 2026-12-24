// Kitchen display · App menu: every app on one page.
//
// A grid of cards, all in view at once (no swiping): each is an app's picture (art.js,
// tileArt) on the app's own colour, with its name and one line of what it has right now (the temperature, the timer counting down, how much is
// on the shopping list, what's next on the calendar, tonight's dinner, the newest note). A
// tap opens the app. The extra apps the household kept on (Settings) each have a card too.
//
// The household arranges it like a phone's home screen: press and hold a card and it
// lifts; drag it to a new place, or onto another card to make a folder. "Done" (shown only
// while rearranging) or a tap on an empty spot finishes. A folder opens to its apps; while rearranging it can be renamed and apps taken
// back out. The arrangement is saved on this screen only (menu.layout.v1); an app added
// later goes to the end, one switched off drops out. Before anyone arranges it, the apps
// come sorted into four folders (DEFAULT_LAYOUT).
//
// The weak graphics chip: nothing here moves by itself except a running timer's time, once
// a second; while a card is dragged only that card is moved.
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
import { openKeyboard, keyboardStyle } from './keyboard.js';
import { extrasOn, picked } from '../services/extras.js';

let offExtras = [];
let timer, secTimer, offNotes, offPhotos, offKitchen, offTimers, onWake, onOnline, holdTimer, kb;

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

// ---- How the household arranged it: [appId | { f: folderId, name, apps: [appId] }] ----
const LAYOUT_KEY = 'menu.layout.v1';
const FOLDER_MAX = 12;
// Until a household arranges it themselves: the apps sorted into four folders, with the
// ones looked at all day left out on their own.
const DEFAULT_LAYOUT = [
  'weather',
  { f: 'f:kitchen', name: 'Kitchen', apps: ['recipes', 'plan', 'shopping', 'timers', 'convert'] },
  { f: 'f:family', name: 'Family', apps: ['calendar', 'messages', 'question', 'datenight', 'trips'] },
  { f: 'f:photos', name: 'Photos', apps: ['photos', 'camera', 'photoweek'] },
  { f: 'f:home', name: 'Home', apps: ['bills', 'chores', 'manual', 'care'] },
  'car', 'apps', 'settings',
];
function readLayout() {
  const fresh = picked().concat(DEFAULT_LAYOUT); // (the apps chosen in the first-start tour come first, out of their folders)
  try { const d = JSON.parse(localStorage.getItem(LAYOUT_KEY) || 'null'); return Array.isArray(d) ? d : fresh; } catch (e) { return fresh; }
}
function writeLayout(items) {
  try { localStorage.setItem(LAYOUT_KEY, JSON.stringify(items)); } catch (e) { /* storage full: this visit only */ }
}
// The saved arrangement with only the apps this screen has now (each once), and any new
// app at the end. A folder left with one app is that app again; an empty one is gone.
function arrange(saved, ids) {
  const left = ids.slice();
  const take = (id) => { const k = left.indexOf(id); if (k < 0) return false; left.splice(k, 1); return true; };
  const out = [];
  saved.forEach((it) => {
    if (typeof it === 'string') { if (take(it)) out.push(it); return; }
    if (!it || !Array.isArray(it.apps)) return;
    const apps = it.apps.filter((id) => typeof id === 'string' && take(id));
    // (A folder's id always starts "f:", so it can never be mistaken for an app's: the Photos
    // folder and the Gallery app were both "photos" for a day.)
    if (apps.length > 1) out.push({ f: `f:${String(it.f || out.length).replace(/^f:/, '')}`, name: String(it.name || 'Folder').slice(0, 18), apps });
    else if (apps.length) out.push(apps[0]);
  });
  // An app that wasn't there when this was saved (switched on since, or new in an update)
  // joins the folder it comes in, if the household still has that folder; else it goes last.
  left.slice().forEach((id) => {
    const home = DEFAULT_LAYOUT.filter((it) => typeof it !== 'string' && it.apps.indexOf(id) >= 0)[0];
    const there = home && out.filter((it) => typeof it !== 'string' && it.f === home.f)[0];
    if (there && there.apps.length < FOLDER_MAX) { there.apps.push(id); left.splice(left.indexOf(id), 1); }
  });
  return out.concat(left);
}
// The picture for an app's id (the shopping list's is the grocery bag).
const artOf = (id) => art(id === 'shopping' ? 'grocery' : id, ...(id === 'weather' ? ['sun'] : id === 'settings' ? ['#FFFFFF', '#66738C'] : []));

export function mount(el) {
  const c = clockParts();
  const apps = CARDS.filter((k) => !k.feature || feature(k.feature));
  // The extra apps the household kept switched on (Settings), just before Settings.
  const extras = extrasOn();
  apps.splice(apps.length - 1, 0, ...extras.map((x) => ({ id: x.id, href: `#/${x.id}`, bg: EXTRA_BG[x.id] || fade('#7E8CA6', '#4D5970') })));
  const byId = {};
  apps.forEach((a) => { byId[a.id] = a; });
  let items = arrange(readLayout(), apps.map((a) => a.id));
  let editing = false;
  let openId = '';   // the folder that is open
  let hint = '';
  const mods = {};   // the extra apps' own services, once loaded
  let sky = null;    // the weather as last shown: [w, more]

  el.innerHTML = `
  <style>
    .lc-root{position:absolute;top:0;right:0;bottom:0;left:0;color:#FFFFFF;display:flex;flex-direction:column;overflow:hidden;
      background:radial-gradient(1200px 700px at 50% 30%,#4A3A5E 0%,#231B30 70%);-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
    .lc-top{padding:26px 40px 0;flex:none}
    .lc-clock{text-align:right;flex:none;margin-left:16px}
    .lc-clock .d{font:500 16px Inter,sans-serif;color:#D9CDE8;white-space:nowrap}
    .lc-clock .t{font:500 30px/1.1 Outfit,sans-serif;white-space:nowrap}
    .lc-clock .t span+span{font-size:17px;margin-left:6px;color:#D9CDE8}
    .lg-edit{margin-left:auto;visibility:hidden}
    .lc-root.edit .lg-edit{visibility:visible}
    .lg-hint{flex:none;text-align:center;font:600 18px Inter,sans-serif;color:#FFE9A8;height:0;overflow:hidden}
    .lc-root.edit .lg-hint{height:26px;margin-top:8px}
    .lg-grid{flex:1;min-height:0;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));grid-auto-rows:minmax(0,1fr);grid-gap:14px;padding:18px 40px 34px}
    .lg-grid.six{grid-template-columns:repeat(6,minmax(0,1fr))}
    .lg-grid.four{grid-template-columns:repeat(4,minmax(0,1fr))}
    .lg-grid{touch-action:none}
    .lc-root.edit .lg-grid{padding-top:10px}
    .lg-card{border-radius:26px;position:relative;overflow:hidden;box-sizing:border-box;text-decoration:none;display:flex;flex-direction:column;border:0;padding:0;text-align:left;font-family:inherit;cursor:pointer;
      min-width:0;min-height:0;box-shadow:0 8px 16px rgba(0,0,0,.38),inset 0 1.5px 0 rgba(255,255,255,.32),inset 0 0 0 1.5px rgba(255,255,255,.1);color:#FFFFFF;-webkit-user-drag:none}
    .lg-card:active{transform:scale(.97)}
    .lc-root.edit .lg-card{transform:scale(.94);outline:2.5px dashed rgba(255,255,255,.55);outline-offset:3px}
    .lg-card.drag{z-index:6;pointer-events:none;opacity:.92;outline:0;box-shadow:0 18px 30px rgba(0,0,0,.55)}
    .lg-card.into{outline:5px solid #FFD60A;outline-offset:3px}
    .lg-card.before::before,.lg-card.after::before{content:'';position:absolute;top:8%;bottom:8%;width:8px;border-radius:4px;background:#FFD60A;z-index:3}
    .lg-card.before::before{left:2px}
    .lg-card.after::before{right:2px}
    /* (the picture, on a soft glow so it stands off the colour) */
    .lg-art{flex:1 1 0;min-height:0;padding:10px 6px 0;box-sizing:border-box;background:radial-gradient(circle at 50% 58%,rgba(255,255,255,.3) 0%,rgba(255,255,255,0) 62%);background-size:cover;background-position:center}
    .lg-art svg{width:100%;height:100%}
    .lg-cap{flex:none;padding:8px 14px 12px;background:linear-gradient(180deg,rgba(0,0,0,0) 0%,rgba(0,0,0,.22) 100%)}
    .lg-head{display:flex;align-items:baseline}
    .lg-name{font:700 22px/1.1 Outfit,sans-serif;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-shadow:0 1px 3px rgba(0,0,0,.35)}
    .lg-big{margin-left:auto;padding-left:8px;font:600 29px/1 Outfit,sans-serif;font-variant-numeric:tabular-nums;white-space:nowrap;text-shadow:0 1px 3px rgba(0,0,0,.35)}
    .lg-side{position:absolute;top:10px;right:10px;padding:4px 11px;border-radius:999px;background:#FFFFFF;color:#1D2430;font:700 13px Inter,sans-serif;white-space:nowrap;box-shadow:0 2px 5px rgba(0,0,0,.25)}
    .lg-line{font:500 15px/1.3 Inter,sans-serif;color:rgba(255,255,255,.88);margin-top:3px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .lg-line b{font-weight:700;color:#FFFFFF}
    .lg-line.warn{color:#FFFFFF;background:#C2331F;border-radius:8px;padding:1px 8px;display:inline-block;max-width:100%;box-sizing:border-box;font-weight:700}
    .lg-grid.six .lg-name{font-size:20px}
    .lg-grid.six .lg-big{font-size:26px}
    .lg-grid.six .lg-line{font-size:14px}
    /* a folder: its first four apps, small */
    .lg-folder{background:rgba(255,255,255,.14)}
    .lg-minis{flex:1 1 0;min-height:0;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;grid-gap:8px;padding:12px 14px 2px}
    .lg-minis span{border-radius:12px;min-height:0;overflow:hidden;display:block}
    .lg-minis svg{width:100%;height:100%}
    .lg-shade{position:absolute;top:0;right:0;bottom:0;left:0;background:rgba(10,6,18,.72);z-index:5;display:flex;align-items:center;justify-content:center}
    .lg-sheet{width:940px;max-height:660px;border-radius:34px;background:rgba(74,58,94,.96);box-shadow:0 20px 60px rgba(0,0,0,.55);padding:22px 26px 26px;display:flex;flex-direction:column}
    .lg-sheet-top{display:flex;align-items:center;margin-bottom:16px}
    .lg-fname{flex:1;font:600 32px Outfit,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .lg-sheet-top .x-btn{margin-left:10px}
    .lg-fgrid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));grid-auto-rows:170px;grid-gap:14px;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:4px}
    .lg-fcell{position:relative;display:flex;min-height:0}
    .lg-fcell .lg-card{flex:1}
    .lg-out{position:absolute;top:8px;left:8px;z-index:2;min-height:44px;padding:0 14px;border:0;border-radius:999px;background:#FFFFFF;color:#1D2430;font:700 15px Inter,sans-serif;cursor:pointer;box-shadow:0 2px 6px rgba(0,0,0,.35)}
    .lc-root.kb-up .lg-shade{align-items:flex-start;padding-top:20px}
    .lc-root.kb-up .lg-fgrid{display:none}
    ${keyboardStyle({ panel: '#231B30', go: '#FFD60A', goInk: '#1D2430' })}
  </style>
  <div class="lc-root" data-root>
    <div class="lc-top">${topBar({
    title: 'Menu', back: '#/home', backLabel: '← Home', tone: 'dark',
    right: `<button type="button" class="x-btn white sm lg-edit" data-edit>Done</button>
      <div class="lc-clock"><div class="d" data-date>${c.date}</div><div class="t"><span data-time>${c.time}</span><span data-ampm${c.ampm ? '' : ' style="display:none"'}>${c.ampm}</span></div></div>`,
  })}</div>
    <div class="lg-hint" data-hint></div>
    <div class="lg-grid" data-grid></div>
    <div data-folder></div>
  </div>`;

  const $ = (s) => el.querySelector(s);
  const root = $('[data-root]');
  const grid = $('[data-grid]');
  const card = (id) => $(`[data-card="${id}"]`);
  const fill = (id, html) => { const box = card(id); if (box) box.innerHTML = html; };
  const folderOf = (fid) => items.filter((it) => typeof it !== 'string' && it.f === fid)[0] || null;
  const keep = () => { items = arrange(items, apps.map((a) => a.id)); writeLayout(items); };

  // ---- drawing: the grid (apps and folders), and the folder that is open ----
  const cardHtml = (id) => `<a class="lg-card" draggable="false" data-card="${id}" data-key="${id}" href="${byId[id].href}" style="background:${byId[id].bg}"></a>`;
  const folderHtml = (f) => `<button type="button" class="lg-card lg-folder" data-key="${esc(f.f)}" data-fcard="${esc(f.f)}">
      <div class="lg-minis">${f.apps.slice(0, 4).map((id) => `<span style="background:${byId[id].bg}">${artOf(id)}</span>`).join('')}</div>
      <div class="lg-cap"><div class="lg-head"><span class="lg-name">${esc(f.name)}</span></div><div class="lg-line">${plural(f.apps.length, 'app', 'apps')}</div></div></button>`;
  // (Kept apart from draw(): a card being held must stay the same element while it is lifted.)
  function chrome() {
    root.classList.toggle('edit', editing);
    $('[data-hint]').textContent = editing ? hint || 'Drag it to move it. Drop it on another to make a folder.' : '';
  }
  function draw() {
    chrome();
    grid.classList.toggle('six', items.length > 15);
    grid.classList.toggle('four', items.length <= 8); // (a few big cards fill the page evenly)
    grid.innerHTML = items.map((it) => (typeof it === 'string' ? cardHtml(it) : folderHtml(it))).join('');
    const f = openId ? folderOf(openId) : null;
    if (!f) openId = '';
    $('[data-folder]').innerHTML = f ? `<div class="lg-shade" data-shade><div class="lg-sheet">
        <div class="lg-sheet-top"><div class="lg-fname" data-fname>${esc(f.name)}</div>
          ${editing ? '<button type="button" class="x-btn glass sm" data-rename>Rename</button>' : ''}<button type="button" class="x-btn white sm" data-fclose>Close</button></div>
        <div class="lg-fgrid">${f.apps.map((id) => `<div class="lg-fcell">${cardHtml(id)}${editing ? `<button type="button" class="lg-out" data-out="${id}">Take out</button>` : ''}</div>`).join('')}</div>
      </div></div>` : '';
    fillAll();
  }

  // ---- what the cards show (whichever of them are on screen now) ----
  function drawExtra(x) {
    const m = mods[x.id];
    const data = m && m.menuCard ? m.menuCard() : {};
    fill(x.id, tile({ name: esc(data.title || x.name), side: data.badge ? String(data.badge) : '', line: esc((data.lines || []).filter(Boolean).slice(0, 2).join(' · ')), art: art(x.id) }));
  }
  const showCalendar = () => fill('calendar', calendarTile());
  const showNotes = () => fill('messages', messagesTile());
  const showGallery = () => {
    const box = card('photos');
    if (!box) return;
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
  // Tonight's dinner and the shopping list take a moment to work out: asked for when the
  // Menu opens and when they change, and remembered, so drawing the grid again (a folder
  // opened, a card dropped) shows them at once instead of blank and then asking again.
  let dinnerHtml = tile({ name: 'Recipes', art: art('recipes') });
  let listHtml = tile({ name: 'Shopping list', art: art('grocery') });
  const showRecipes = () => tonight().catch(() => null).then((t) => { dinnerHtml = recipesTile(t); if (el.isConnected) fill('recipes', dinnerHtml); });
  const showShopping = () => buildShoppingList().then((l) => { listHtml = shoppingTile(l); if (el.isConnected) fill('shopping', listHtml); })
    .catch(() => { listHtml = tile({ name: 'Shopping list', line: 'The list is one tap away', art: art('grocery') }); if (el.isConnected) fill('shopping', listHtml); });
  let timerShape = '';
  const shapeNow = () => liveTimers().map((t) => `${t.id}:${timerSvc.state(t)}`).join(',');
  const showTimers = () => { timerShape = shapeNow(); fill('timers', timersTile()); };
  const showWeather = () => {
    const box = card('weather');
    if (!box) return;
    if (!sky) { box.innerHTML = tile({ name: 'Weather', line: 'Looking outside…', art: art('weather', 'cloud') }); return; }
    if (typeof sky === 'string') { box.innerHTML = tile({ name: 'Weather', line: sky, art: art('weather', 'cloud') }); return; }
    const k = weatherTile(sky[0], sky[1]);
    box.style.background = k.bg;
    box.innerHTML = k.html;
  };
  function fillAll() {
    apps.forEach((k) => { if (k.door) fill(k.id, k.door()); });
    extras.forEach(drawExtra);
    showCalendar();
    showNotes();
    showGallery();
    fill('recipes', dinnerHtml);
    fill('shopping', listHtml);
    showTimers();
    showWeather();
  }

  // ---- The extra apps: each one's own service says what its card shows ----
  offExtras = [];
  extras.forEach((x) => {
    x.load().then((m) => {
      if (!el.isConnected) return;
      mods[x.id] = m;
      drawExtra(x);
      if (m.onChanged) offExtras.push(m.onChanged(() => { if (el.isConnected) drawExtra(x); }));
    }).catch(() => {});
  });

  // ---- rearranging: press and hold a card to lift it, then drag ----
  // (Only an arrangement somebody changed is kept: a long press by accident, then Done, used
  // to fix the Menu as it stood that day, so an app switched on later no longer went into
  // its folder.)
  let changed = false;
  const finish = () => { editing = false; hint = ''; if (changed) keep(); changed = false; draw(); };
  $('[data-edit]').addEventListener('click', finish);
  let drag = null;       // { el, key, x, y, moved, scale, over, zone, held }
  let deafUntil = 0;     // taps are ignored until then (the click after a release that opened a folder)
  const clearMarks = () => { const m = grid.querySelectorAll('.into,.before,.after'); for (let k = 0; k < m.length; k++) m[k].classList.remove('into', 'before', 'after'); };
  const lift = (t, x, y, pointerId, held) => {
    drag = { el: t, key: t.getAttribute('data-key'), x, y, moved: false, scale: grid.getBoundingClientRect().width / grid.offsetWidth || 1, over: null, zone: '', held };
    try { grid.setPointerCapture(pointerId); } catch (err) { /* older engines: the grid still gets the moves over itself */ }
  };
  grid.addEventListener('pointerdown', (e) => {
    const t = e.target instanceof Element ? e.target.closest('.lg-card') : null;
    if (drag) return; // (a second finger: the card already in the hand stays the one being moved)
    if (!t || !grid.contains(t)) { if (editing && e.target === grid) finish(); return; } // a tap on an empty spot: done
    if (editing) { lift(t, e.clientX, e.clientY, e.pointerId, false); return; }
    // Held still for a moment: rearranging starts and this card is already in the hand.
    clearTimeout(holdTimer);
    const at = { x: e.clientX, y: e.clientY };
    grid.__hold = at;
    holdTimer = setTimeout(() => {
      if (!el.isConnected || at.live === false || !t.isConnected) return;
      editing = true;
      hint = '';
      chrome();
      lift(t, at.x, at.y, e.pointerId, true);
      t.classList.add('drag');
      t.style.transform = 'scale(1.05)';
    }, 650);
  });
  const stopHold = () => { if (grid.__hold) grid.__hold.live = false; clearTimeout(holdTimer); };
  grid.addEventListener('pointermove', (e) => {
    if (grid.__hold && !drag && Math.abs(e.clientX - grid.__hold.x) + Math.abs(e.clientY - grid.__hold.y) > 14) stopHold();
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 12) return;
    drag.moved = true;
    drag.el.classList.add('drag');
    drag.el.style.transform = `translate3d(${Math.round(dx / drag.scale)}px,${Math.round(dy / drag.scale)}px,0) scale(1.03)`;
    // What is under the finger: the middle of a card makes a folder with it, its edges a place beside it.
    const under = document.elementFromPoint(e.clientX, e.clientY);
    const over = under instanceof Element ? under.closest('.lg-card') : null;
    clearMarks();
    drag.over = null;
    if (!over || !grid.contains(over) || over === drag.el) return;
    const r = over.getBoundingClientRect();
    const where = (e.clientX - r.left) / r.width;
    const isFolder = (k) => !!folderOf(k);
    const target = over.getAttribute('data-key');
    const full = isFolder(target) && folderOf(target).apps.length >= FOLDER_MAX;
    const into = where > 0.34 && where < 0.66 && !isFolder(drag.key) && !full;
    drag.over = target;
    drag.zone = into ? 'into' : where < 0.5 ? 'before' : 'after';
    over.classList.add(drag.zone);
  });
  const drop = () => {
    stopHold();
    const d = drag;
    drag = null;
    if (!d) return;
    clearMarks();
    // Let go without moving: a tap while rearranging opens a folder (the hold that started it
    // just puts the card down). The click that follows this release is thrown away: it would
    // land on the folder's sheet that has just appeared under the finger (closing it at once,
    // or taking an app out).
    if (!d.moved) {
      if (!d.held && folderOf(d.key)) { openId = d.key; deafUntil = Date.now() + 500; }
      draw();
      return;
    }
    if (d.over) {
      const from = items.findIndex((it) => (typeof it === 'string' ? it : it.f) === d.key);
      const moved = items.splice(from, 1)[0];
      const to = items.findIndex((it) => (typeof it === 'string' ? it : it.f) === d.over);
      if (d.zone === 'into') {
        const target = items[to];
        if (typeof target === 'string') { items[to] = { f: `f:${Date.now().toString(36)}`, name: 'Folder', apps: [target, moved] }; hint = 'Folder made. Tap it to name it or take apps out.'; }
        else { target.apps.push(moved); hint = `Added to ${target.name}.`; }
      } else items.splice(d.zone === 'before' ? to : to + 1, 0, moved);
      changed = true;
      writeLayout(items);
    }
    draw();
  };
  grid.addEventListener('pointerup', drop);
  grid.addEventListener('pointercancel', () => { stopHold(); if (!drag) return; drag = null; clearMarks(); draw(); }); // (a palm, a system gesture: back where it was)
  grid.addEventListener('contextmenu', (e) => e.preventDefault());
  // While rearranging (and right after the long press that started it) a card doesn't open its app.
  root.addEventListener('click', (e) => {
    const t = e.target instanceof Element ? e.target : null;
    if (!t) return;
    if (Date.now() < deafUntil) { e.preventDefault(); e.stopPropagation(); return; }
    const c0 = t.closest('.lg-card');
    if (c0 && editing) e.preventDefault();
    const fc = t.closest('[data-fcard]');
    if (fc && !editing) { openId = fc.getAttribute('data-fcard'); draw(); return; }
    if (t.closest('[data-fclose]') || t.matches('[data-shade]')) { if (kb) kb.close(); openId = ''; draw(); return; }
    const out = t.closest('[data-out]');
    if (out) {
      const f = folderOf(openId);
      const id = out.getAttribute('data-out');
      if (f) { f.apps = f.apps.filter((x) => x !== id); items.splice(items.indexOf(f) + 1, 0, id); }
      changed = true;
      keep();
      draw();
      return;
    }
    if (t.closest('[data-rename]')) rename();
  }, true);

  // A folder's name, typed on the screen's own keyboard.
  function rename() {
    const f = folderOf(openId);
    if (!f || kb) return;
    root.classList.add('kb-up');
    kb = openKeyboard(root, {
      go: 'Done', max: 18, caps: 'words', text: f.name === 'Folder' ? '' : f.name,
      suggest: () => ['Kitchen', 'Home', 'Fun', 'Money', 'Family', 'Extras'],
      onChange: (text) => { const n = $('[data-fname]'); if (n) n.textContent = text || 'Folder'; },
      onGo: (pick, k) => { if (pick) k.set(pick); k.close(); },
      onClose: (text) => {
        kb = null;
        root.classList.remove('kb-up');
        f.name = String(text || '').trim().slice(0, 18) || 'Folder';
        changed = true;
        writeLayout(items);
        if (el.isConnected) draw();
      },
    });
  }

  draw();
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
  const second = () => {
    if (!el.isConnected || document.hidden || drag) return;
    if (shapeNow() !== timerShape) { showTimers(); return; } // one finished, or dropped off
    if (!timerShape) return;
    const box = card('timers');
    const left = box && box.querySelector('[data-left]');
    const t = liveTimers()[0];
    if (left && t && timerSvc.state(t) === 'running') left.textContent = timeLeft(t);
  };
  secTimer = setInterval(second, 1000);
  offTimers = timerSvc.onTimersChanged(() => { if (el.isConnected && !drag) showTimers(); });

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
  const early = savedWeather();
  if (early) { sky = [early]; showWeather(); }
  let loading = false;
  async function loadWeather() {
    if (loading) return;
    loading = true;
    try {
      const loc = await getLocation();
      const w = await getWeather(loc);
      if (!el.isConnected) return;
      sky = [w];
      showWeather();
      const alerts = await getAlerts(loc).catch(() => []);
      if (!el.isConnected) return;
      // A warning takes the words' place, in red: easy to spot from across the kitchen.
      if (alerts.length) { sky = [w, { alert: alerts[0].event }]; showWeather(); }
    } catch (err) {
      console.error(err);
      if (!el.isConnected) return;
      // No internet: today's last forecast beats an empty card (and says from when).
      const old = savedWeather();
      sky = old ? [old, { note: `from ${timeText(new Date(old.at))}` }] : 'No internet right now';
      showWeather();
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
  clearTimeout(holdTimer);
  clearInterval(secTimer);
  if (kb) { const k = kb; kb = null; k.close(); }
  offNotes?.();
  offPhotos?.();
  offKitchen?.();
  offTimers?.();
  offNotes = offPhotos = offKitchen = offTimers = null;
  if (onWake) document.removeEventListener('visibilitychange', onWake);
  if (onOnline) { window.removeEventListener('online', onOnline); window.removeEventListener('place-changed', onOnline); }
  onWake = onOnline = null;
}
