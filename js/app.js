import { installCompat, flushCompat } from './compat.js';
import { profile } from './config.js';
import { VIEWS } from './services/deckframe.js';
import * as placeholder from './screens/placeholder.js';
import { welcomeDone } from './services/welcome-state.js';
import { sportsAsked } from './services/sports.js';
import { tutorialRunning } from './services/tutorial.js';
import { siteAnswers } from './services/online.js';
import { BUILD } from './build.js';
import { cameFrom } from './services/nav.js';
import { display, isNightNow, dayBrightness, nightBrightness } from './services/display.js';
import * as notices from './services/notices.js';
import { noteTrouble, noteRecord } from './services/trouble.js';
import { wiping } from './services/wipe.js';
import { soften } from './services/soft-bg.js';
import { metered, watchMetered, keptAll, freshNext, versionIsCurrent } from './services/metered.js';
import { drainTabletEvents } from './services/my-events.js';

function softBg(host) { try { flushCompat(); soften(host); } catch (e) { } }

addEventListener('error', (e) => { if (e.message) noteTrouble(`${e.message}${e.filename ? ` (${String(e.filename).split('/').pop()}:${e.lineno})` : ''}`, location.hash.replace(/^#\/?/, '').split('/')[0]); });
addEventListener('unhandledrejection', (e) => { noteTrouble(`${(e.reason && (e.reason.message || e.reason)) || 'A request failed'}`, location.hash.replace(/^#\/?/, '').split('/')[0]); });

const startedWithCopies = !!(navigator.serviceWorker && navigator.serviceWorker.controller);

const screenEl = document.getElementById('screen');
installCompat(screenEl);

function fit() {
  const s = Math.min(innerWidth / 1280, innerHeight / 800);
  screenEl.style.transform = `scale(${s})`;
}
addEventListener('resize', fit);
fit();

const PRESS_MIN_MS = 180;
const PRESS_WAIT_MS = 70;
const TAP_MAX_MS = 1500;
const TAP_ROOM_PX = 24;
let pressed = null;
let pressedAt = 0;
let pressTimer = 0;
let finger = null;
let lastRealClick = 0;
let stoodIn = false;

function tappable(target) {
  let found = null;
  for (let el = target instanceof Element ? target : null; el && el !== screenEl && el !== document.body; el = el.parentElement) {
    if (el.matches('a[href], button, summary, label, select, [role="button"]')) { found = el; break; }
    if (getComputedStyle(el).cursor === 'pointer') found = el;
    else if (found) break;
  }
  if (!found || found.disabled || found.getAttribute('aria-disabled') === 'true') return null;
  const r = found.getBoundingClientRect();
  return r.width * r.height > innerWidth * innerHeight * 0.45 ? null : found;
}
function scrollersOf(el) {
  const list = [];
  for (let p = el.parentElement; p && p !== screenEl && p !== document.body; p = p.parentElement) {
    if (p.scrollHeight <= p.clientHeight + 4 && p.scrollWidth <= p.clientWidth + 4) continue;
    const style = getComputedStyle(p);
    if (/auto|scroll/.test(style.overflowY + style.overflowX)) list.push([p, p.scrollTop, p.scrollLeft]);
  }
  return list;
}
function isDark(color) {
  const m = /rgba?\((\d+), ?(\d+), ?(\d+)(?:, ?([\d.]+))?/.exec(color);
  if (!m || (m[4] !== undefined && +m[4] < 0.5)) return false;
  return 0.299 * m[1] + 0.587 * m[2] + 0.114 * m[3] < 90;
}
function showPress(el) {
  pressed = el;
  pressedAt = performance.now();
  const style = getComputedStyle(el);
  el.classList.add('is-pressed');
  if (isDark(style.backgroundColor)) el.classList.add('is-pressed-dark');
  if (style.transform === 'none') el.classList.add(Math.max(el.offsetWidth, el.offsetHeight) > 260 ? 'is-pressed-big' : 'is-pressed-small');
}
function endPress(atOnce) {
  clearTimeout(pressTimer);
  const el = pressed;
  pressed = null;
  if (!el) return;
  const off = () => el.classList.remove('is-pressed', 'is-pressed-dark', 'is-pressed-big', 'is-pressed-small');
  if (atOnce) off(); else setTimeout(off, Math.max(0, PRESS_MIN_MS - (performance.now() - pressedAt)));
}
function dropFinger() { finger = null; endPress(true); }
const QUIET = { capture: true, passive: true };

addEventListener('touchstart', (e) => {
  dropFinger();
  stoodIn = false;
  if (e.touches.length !== 1) return;
  const el = tappable(e.target);
  if (!el) return;
  const t = e.touches[0];
  const scrollers = scrollersOf(el);
  finger = { el, target: e.target, x: t.clientX, y: t.clientY, at: performance.now(), room: scrollers.length ? 8 : TAP_ROOM_PX, scrollers };
  if (!scrollers.length) showPress(el);
  else pressTimer = setTimeout(() => { if (finger && finger.el === el) showPress(el); }, PRESS_WAIT_MS);
}, QUIET);
addEventListener('touchmove', (e) => {
  if (!finger) return;
  const t = e.touches[0];
  if (e.touches.length !== 1 || Math.hypot(t.clientX - finger.x, t.clientY - finger.y) > finger.room) dropFinger();
}, QUIET);
addEventListener('touchend', (e) => {
  const f = finger;
  if (!f) return;
  finger = null;
  const t = e.changedTouches[0];
  const tap = e.touches.length === 0 && performance.now() - f.at <= TAP_MAX_MS
    && Math.hypot(t.clientX - f.x, t.clientY - f.y) <= f.room
    && f.scrollers.every(([list, top, left]) => list.scrollTop === top && list.scrollLeft === left);
  if (!tap) { endPress(true); return; }
  if (pressed !== f.el) showPress(f.el);
  endPress(false);
  setTimeout(() => {
    if (lastRealClick >= f.at || !f.target.isConnected) return;
    stoodIn = true;
    f.target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, clientX: f.x, clientY: f.y }));
  }, 80);
}, QUIET);
addEventListener('touchcancel', dropFinger, QUIET);
addEventListener('click', (e) => {
  if (!e.isTrusted) return;
  if (stoodIn) { stoodIn = false; e.preventDefault(); e.stopImmediatePropagation(); return; }
  lastRealClick = performance.now();
}, true);
addEventListener('contextmenu', (e) => { if (!(e.target instanceof Element && e.target.closest('input, textarea'))) e.preventDefault(); }, true);
addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'mouse' || e.button !== 0) return;
  endPress(true);
  const el = tappable(e.target);
  if (el) showPress(el);
}, true);
addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse') endPress(false); }, true);

const FAMILY = {
  home: 'Home', launcher: 'Menu', recipes: 'Recipes', calendar: 'Calendar', forecast: 'Weather',
  messages: 'Messages', shopping: 'Shopping list', timers: 'Timers', plan: 'Meals', dish: 'Recipe',
  recipe: 'Cooking mode', myrecipe: 'My recipe', night: 'Night clock', settings: 'Settings', convert: 'Conversions', budget: 'Food settings',
  bills: 'Bills', chores: 'Chores', manual: 'House manual', trips: 'Trips', datenight: 'Date night', question: 'Question of the day',
  photoweek: 'Photo of the week', care: 'Plants & pets', car: 'Car', sports: 'Sports',
};
const TOM = {
  bridge: 'Flight deck', departures: 'Departures', trivia: 'Trivia',
  alert: 'Sky alert', missions: 'Space missions',
  deepimage: 'Space image', viewscreen: 'Starfield', settings: 'Settings',
  overhead: 'Overhead now', spotlog: 'Spotter’s log', dome: 'Sky now', scrapbook: 'Astro scrapbook',
};
const BOTH = { photos: 'Gallery', apps: 'Apps', camera: 'Camera', addphotos: 'Add photos', welcome: 'Welcome' };
const SCREENS = { ...FAMILY, ...TOM, ...BOTH };
const TOM_VIEWS = profile === 'tom' ? VIEWS.map((v) => v[0]) : [];
const OWN_SCREENS = Object.keys({ ...(profile === 'tom' ? TOM : FAMILY), ...BOTH });

export const homeRoute = profile === 'tom' ? 'bridge' : 'home';

let current = null;
let shownName = null;
let navId = 0;
let spotSvc = null;
let viewDots = null;
let timerSvc = null;
let lastBrightness = null;

function setBacklight(name) {
  const nightScreen = name === (profile === 'tom' ? 'viewscreen' : 'night');
  let brightness = nightScreen ? nightBrightness() : dayBrightness();
  if (nightScreen && timerSvc && timerSvc.ringingNames().length) brightness = Math.max(0.3, brightness);
  if (brightness === lastBrightness) return;
  lastBrightness = brightness;
  try { window.TabletNative?.setBrightness?.(brightness); } catch { }
}
addEventListener('alarm-changed', () => setBacklight(location.hash.replace(/^#\/?/, '').split('/')[0] || homeRoute));

async function navigate() {
  const id = ++navId;
  const parts = location.hash.replace(/^#\/?/, '').split('/').map((x) => { try { return decodeURIComponent(x); } catch (e) { return x; } });
  let name = parts[0] || homeRoute;
  const moved = (profile === 'tom' && { flights: 'overhead', sky: 'dome', sports: homeRoute }[name]) || (name === 'whatsnew' && homeRoute);
  if (moved) { location.replace(`#/${[moved].concat(parts.slice(1)).join('/')}`); return; }
  if (name === homeRoute && !welcomeDone() && !tutorialRunning()) name = 'welcome';
  if (profile !== 'tom' && name === homeRoute && !sportsAsked() && !tutorialRunning()) name = 'sports';
  const args = parts.slice(1).filter(Boolean);
  let mod = placeholder;
  let failed = false;
  if (Object.prototype.hasOwnProperty.call(SCREENS, name)) {
    try { mod = await import(`./screens/${name}.js`); }
    catch (err) { console.error(`Screen "${name}" failed to load`, err); failed = true; noteTrouble(`The ${SCREENS[name]} screen couldn’t be fetched`, name); }
  } else await null;
  if (performance.now() - pressedAt < 50) {
    await new Promise((done) => {
      const giveUp = setTimeout(done, 80);
      requestAnimationFrame(() => setTimeout(() => { clearTimeout(giveUp); done(); }, 0));
    });
  }
  if (id !== navId) return;
  try { window.TabletNative?.screenChanged?.(name); } catch { }
  setBacklight(name);

  cameFrom(shownName);
  shownName = name;
  try { current?.unmount?.(); } catch (err) { console.error(err); }
  screenEl.innerHTML = '';
  lifted = 0;
  const host = document.createElement('div');
  host.style.cssText = 'position:absolute;top:0;right:0;bottom:0;left:0';
  screenEl.appendChild(host);
  if (timerSvc && timerSvc.chip) { timerSvc.setRoute(name); screenEl.appendChild(timerSvc.chip); }
  if (spotSvc) { spotSvc.setRoute(name); screenEl.appendChild(spotSvc.card); }
  if (notices.bar) { notices.setRoute(name); screenEl.appendChild(notices.bar); }
  if (viewDots) screenEl.appendChild(viewDots);
  current = mod;
  try {
    mod.mount(host, { name, args, title: SCREENS[name], homeRoute, failed });
    softBg(host);
    setTimeout(() => { if (host.isConnected) softBg(host); }, 400);
    holdStill(true);
  }
  catch (err) {
    console.error(err);
    noteTrouble(`The ${SCREENS[name] || name} screen stopped while opening: ${(err && err.message) || err}`, name);
    try { if (mod.unmount) mod.unmount(); } catch (e) { }
    current = placeholder;
    host.innerHTML = '';
    placeholder.mount(host, { name, title: SCREENS[name], homeRoute, broken: true });
  }
  if (current !== placeholder) { try { sessionStorage.removeItem('screen-retry'); } catch (e) { } }
}
addEventListener('hashchange', navigate);
navigate();

const KEYBOARD = /Android/.test(navigator.userAgent);
const KEYBOARD_CLEAR = 0.46;
let lifted = 0;
function placeForTyping() {
  const host = screenEl.firstElementChild;
  if (!host) return;
  const at = document.activeElement;
  const typingIn = KEYBOARD && at && host.contains(at)
    && (at.tagName === 'TEXTAREA' || (at.tagName === 'INPUT' && !/^(range|checkbox|radio|button|file)$/.test(at.type)));
  let want = 0;
  if (typingIn) {
    const scale = screenEl.getBoundingClientRect().height / 800 || 1;
    const box = at.getBoundingClientRect();
    const top = box.top / scale + lifted;
    const bottom = box.bottom / scale + lifted;
    const clear = (innerHeight * KEYBOARD_CLEAR) / scale;
    want = Math.max(0, Math.min(top - 12, bottom + 130 - clear));
  }
  if (Math.abs(want - lifted) < 1) return;
  lifted = want;
  host.style.transform = lifted ? `translateY(${-Math.round(lifted)}px)` : '';
}
addEventListener('focusin', placeForTyping);
addEventListener('focusout', () => setTimeout(placeForTyping, 80));

addEventListener('tablet-family', () => {
  if (!['welcome', 'sports'].includes(shownName) && ['home', 'launcher', 'forecast', 'photos'].includes(screenName())) setTimeout(navigate, 50);
});

{
  const takeEvents = () => { if (drainTabletEvents() && shownName !== 'sports' && ['home', 'launcher', 'calendar'].includes(screenName())) setTimeout(navigate, 50); };
  addEventListener('tablet-events', takeEvents);
  setTimeout(takeEvents, 1500);
}

notices.startNotices({ settingsRoute: 'settings' });
notices.setRoute(location.hash.replace(/^#\/?/, '').split('/')[0] || homeRoute);
screenEl.appendChild(notices.bar);

if (profile === 'tom') {
  import('./services/spotlog.js').then((m) => { m.startSpotting(); spotSvc = m; m.setRoute(shownName); screenEl.appendChild(m.card); }).catch((e) => console.error(e));
}

if (profile !== 'tom') {
  let unread = -1;
  const countUnread = () => import('./services/messages-data.js').then((m) => m.unreadCount()).catch(() => -1);
  countUnread().then((n) => { unread = n; });
  addEventListener('tablet-notes', () => {
    countUnread().then((n) => {
      const more = unread >= 0 && n > unread;
      unread = n;
      if (more && display().noteChime && !isNightNow() && timerSvc && timerSvc.softChime) timerSvc.softChime();
    });
  });
}

try {
  const was = localStorage.getItem('build.last');
  if (BUILD !== 'dev' && was !== BUILD) {
    if (was) noteRecord(`The screens updated themselves to version ${BUILD} (from ${was}).`);
    localStorage.setItem('build.last', BUILD);
  }
} catch (e) { }

import('./services/tidy.js').then((m) => m.startTidying()).catch(() => {});

if (profile !== 'tom') import('./services/car-data.js').then((m) => m.watchCar()).catch(() => {});

if (profile !== 'tom') import('./services/timers.js').then((m) => {
  m.startTimers();
  timerSvc = m;
  m.setRoute(screenName());
  screenEl.appendChild(m.chip);
}).catch(() => {});
if (profile !== 'tom') import('./services/meal-plan.js').then((m) => m.startShoppingSync()).catch(() => {});
if (profile !== 'tom') setTimeout(() => import('./services/recipe-data.js').then((m) => m.prefetchAll()).catch(() => {}), 60 * 1000);

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js');

let lastTouch = Date.now();
['pointerdown', 'touchstart', 'keydown'].forEach((t) => addEventListener(t, () => { lastTouch = Date.now(); }, true));
const idleFor = (ms) => Date.now() - lastTouch > ms;
document.addEventListener('visibilitychange', () => { if (!document.hidden) lastTouch = Date.now(); });

const STILL_AFTER_MS = 20 * 1000;
const alwaysStill = profile !== 'tom';
function holdStill(fresh) {
  const still = (alwaysStill || idleFor(STILL_AFTER_MS)) && !(timerSvc && timerSvc.ringing && timerSvc.ringing());
  if (!fresh && screenEl.classList.contains('x-still') === still) return;
  screenEl.classList.toggle('x-still', still);
  svgsHold(still);
}
function svgsHold(still) {
  const svgs = screenEl.getElementsByTagName('svg');
  for (let i = 0; i < svgs.length; i++) {
    try { if (still) svgs[i].pauseAnimations(); else svgs[i].unpauseAnimations(); } catch (e) { }
  }
}
['pointerdown', 'touchstart', 'keydown'].forEach((t) => addEventListener(t, () => {
  if (alwaysStill || !screenEl.classList.contains('x-still')) return;
  screenEl.classList.remove('x-still');
  svgsHold(false);
}, true));
setInterval(() => { if (!document.hidden) holdStill(alwaysStill); }, 2000);
holdStill();
const screenName = () => location.hash.replace(/^#\/?/, '').split('/')[0] || homeRoute;
const BUSY = ['camera', 'recipe', 'myrecipe', 'car'];

const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const LOOK_AGAIN_MS = 5 * 60 * 1000;

async function keepFirstFiles() {
  if (startedWithCopies || !window.caches || !navigator.serviceWorker || !navigator.serviceWorker.controller) return;
  const urls = [location.href.split('#')[0]];
  for (const entry of performance.getEntriesByType('resource')) urls.push(entry.name);
  for (const url of new Set(urls)) {
    try {
      const u = new URL(url);
      const ours = u.origin === location.origin ? !u.pathname.includes('/__tablet/') : u.host.includes('fonts.g');
      if (/^https?:$/.test(u.protocol) && ours && !(await caches.match(url))) await fetch(url, { signal: AbortSignal.timeout(20000) });
    } catch (err) { }
  }
}

async function keepScreens() {
  if (metered()) { setTimeout(keepScreens, LOOK_AGAIN_MS); return; }
  if (!(await siteAnswers())) { setTimeout(keepScreens, LOOK_AGAIN_MS); return; }
  await keepFirstFiles();
  for (const name of OWN_SCREENS) {
    while (!idleFor(4000) || document.hidden || metered()) await pause(2000);
    try { await import(`./screens/${name}.js`); }
    catch (err) {
      if (!(await siteAnswers())) { setTimeout(keepScreens, LOOK_AGAIN_MS); return; }
    }
    await pause(1500);
  }
  const fonts = new Set();
  for (const face of document.fonts) fonts.add(`${String(face.weight).split(' ')[0]} 16px "${face.family.replace(/["']/g, '')}"`);
  for (const font of fonts) { try { await document.fonts.load(font); } catch (err) { } }
  if (!updateWaiting) keptAll();
}
setTimeout(keepScreens, 20 * 1000);
watchMetered();

function keepForecast() {
  if (metered()) return;
  Promise.all([import('./services/location.js'), import('./services/forecast-data.js')])
    .then(([place, forecast]) => place.getLocation().then((loc) => forecast.getForecast(loc)))
    .catch(() => { });
}
if (profile !== 'tom') {
  setTimeout(keepForecast, 90 * 1000);
  setInterval(keepForecast, 3 * 60 * 60 * 1000);
}

const SETTLE_MS = 10 * 60 * 1000;
const TRIES_KEY = 'update-tries';
let updateWaiting = false;
let updateSeenAt = 0;
function updateTries() {
  try { return JSON.parse(sessionStorage.getItem(TRIES_KEY) || 'null') || { n: 0, at: 0 }; } catch (e) { return { n: 0, at: 0 }; }
}
async function checkForUpdate() {
  try {
    const live = JSON.parse(await (await fetch('./version.json', { cache: 'no-store', signal: AbortSignal.timeout(15000) })).text()).version;
    const newer = BUILD !== 'dev' && !!live && live !== BUILD;
    if (newer && !updateWaiting) updateSeenAt = Date.now();
    if (!newer) { try { sessionStorage.removeItem(TRIES_KEY); } catch (e) { } }
    updateWaiting = newer;
    versionIsCurrent(!newer);
  } catch { }
}
function applyUpdate(here) {
  if (!updateWaiting || Date.now() - updateSeenAt < SETTLE_MS || !idleFor(2 * 60 * 1000) || BUSY.includes(here)) return false;
  const tries = updateTries();
  if (tries.n >= 6 && Date.now() - tries.at < 6 * 60 * 60 * 1000) return false;
  try { sessionStorage.setItem(TRIES_KEY, JSON.stringify({ n: tries.n + 1, at: Date.now() })); } catch (e) { }
  freshNext().then(() => location.reload(), () => location.reload());
  return true;
}
checkForUpdate();
setInterval(checkForUpdate, 30 * 60 * 1000);

const nightRoute = profile === 'tom' ? 'viewscreen' : 'night';
let beforeNight = null;
try { beforeNight = sessionStorage.getItem('before-night'); } catch (e) { }
function rememberBeforeNight(name) {
  beforeNight = name;
  try { if (name) sessionStorage.setItem('before-night', name); else sessionStorage.removeItem('before-night'); } catch (e) { }
}

const pageStarted = Date.now();
const FRESH_KEY = 'fresh-start-day';
function freshStart(here) {
  const now = new Date();
  if (now.getHours() < 3 || now.getHours() >= 5) return false;
  if (Date.now() - pageStarted < 12 * 60 * 60 * 1000 || !idleFor(30 * 60 * 1000)) return false;
  if (![nightRoute, homeRoute, 'photos'].includes(here) || tutorialRunning() || wiping()) return false;
  if (timerSvc && (timerSvc.ringing() || timerSvc.timers().some((t) => timerSvc.state(t) === 'running'))) return false;
  const today = now.toDateString();
  try {
    if (sessionStorage.getItem(FRESH_KEY) === today) return false;
    sessionStorage.setItem(FRESH_KEY, today);
  } catch (e) { return false; }
  try { if (window.TabletNative && window.TabletNative.restartTablet && window.TabletNative.restartTablet()) return true; } catch (e) { }
  location.reload();
  return true;
}

function restingScreen() {
  return homeRoute;
}
const typing = () => {
  const at = document.activeElement;
  if (at && (at.tagName === 'INPUT' || at.tagName === 'TEXTAREA')) return true;
  return Array.from(screenEl.querySelectorAll('textarea, input[type="text"], input:not([type])')).some((box) => box.value.trim());
};
const FORMS = '[data-form], .bl-wz, .ch-nav, .cr-wz, [data-wz], [data-kb]';
const FORM_HOLD_MS = 30 * 60 * 1000;
const midForm = () => !!screenEl.querySelector(FORMS) && !idleFor(FORM_HOLD_MS);
const WANDERED = ['photos', 'launcher', 'calendar', 'forecast', 'messages', 'recipes', 'plan', 'shopping', 'apps', 'addphotos', 'settings', 'convert', 'budget', 'bills', 'chores', 'manual', 'trips', 'datenight', 'question', 'photoweek', 'care', 'sports'];

setInterval(() => {
  if (document.hidden) return;
  const here = screenName();
  if (applyUpdate(here)) return;
  if (wiping()) return;
  if (freshStart(here)) return;
  const night = isNightNow();
  if (night && here !== nightRoute && idleFor(5 * 60 * 1000) && !BUSY.includes(here) && !midForm()) {
    rememberBeforeNight(here);
    location.hash = `#/${nightRoute}`;
  } else if (!night && here === nightRoute && idleFor(5 * 60 * 1000)) {
    location.hash = `#/${TOM_VIEWS.includes(beforeNight) ? beforeNight : homeRoute}`;
    rememberBeforeNight(null);
  } else {
    const rest = restingScreen();
    const after = display().restMinutes * 60 * 1000;
    const wandered = WANDERED.includes(here) || (rest !== homeRoute && here === homeRoute);
    if (after > 0 && wandered && here !== rest && idleFor(after) && !tutorialRunning() && !typing() && !midForm()) location.hash = `#/${rest}`;
  }
}, 30 * 1000);

function watchViewSwipes() {
  const dots = document.createElement('div');
  dots.style.cssText = 'position:absolute;top:9px;left:0;right:0;z-index:40;display:flex;justify-content:center;pointer-events:none;opacity:0;transition:opacity .6s';
  dots.innerHTML = TOM_VIEWS.map(() => '<i style="width:7px;height:7px;margin:0 5px;border-radius:50%;background:#7FA6B8;opacity:.35"></i>').join('');
  screenEl.appendChild(dots);
  viewDots = dots;
  let hide = 0;
  const showDots = () => {
    const at = TOM_VIEWS.indexOf(screenName());
    clearTimeout(hide);
    if (at < 0 || tutorialRunning()) { dots.style.opacity = '0'; return; }
    [].forEach.call(dots.children, (d, i) => { d.style.opacity = i === at ? '1' : '.35'; d.style.background = i === at ? '#5FE3E8' : '#7FA6B8'; });
    dots.style.opacity = '1';
    hide = setTimeout(() => { dots.style.opacity = '0'; }, 4000);
  };
  addEventListener('hashchange', showDots);

  const scrollsSideways = (el) => {
    for (let n = el; n && n !== screenEl && n instanceof Element; n = n.parentElement) {
      if (n.scrollWidth > n.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(n).overflowX)) return true;
    }
    return false;
  };
  let from = null;
  addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    const el = e.target;
    from = e.touches.length === 1 && el instanceof Element && !el.closest('input, textarea') && !scrollsSideways(el)
      ? { x: t.clientX, y: t.clientY, at: performance.now() } : null;
  }, QUIET);
  addEventListener('touchend', (e) => {
    const f = from;
    from = null;
    if (!f || e.touches.length) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - f.x, dy = t.clientY - f.y;
    if (performance.now() - f.at > 800 || Math.abs(dx) < innerWidth / 8 || Math.abs(dx) < 2.2 * Math.abs(dy)) return;
    const at = TOM_VIEWS.indexOf(screenName());
    if (at < 0 || shownName === 'welcome' || tutorialRunning() || wiping()) return;
    location.hash = `#/${TOM_VIEWS[(at + (dx < 0 ? 1 : -1) + TOM_VIEWS.length) % TOM_VIEWS.length]}`;
  }, QUIET);
}
if (profile === 'tom') watchViewSwipes();

function applyDrawing() {
  try {
    const n = window.TabletNative;
    if (!n || !n.setRenderScale) return;
    const want = display().drawing === 'sharp' ? 1 : 1.5;
    if (Math.abs((+n.renderScale() || 1) - want) > 0.01) n.setRenderScale(want);
  } catch (e) { }
}
applyDrawing();
addEventListener('display-changed', applyDrawing);

addEventListener('display-changed', () => setBacklight(screenName()));
