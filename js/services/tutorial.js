// First-start showcase: a quick "look what it can do" on the REAL screens, the way you'd
// show off a gift. It hops between the best features, spotlights the good bit, and says
// one punchy line; the person just taps Next. Taps elsewhere are blocked so the demo
// doesn't wander off; "Skip the tour" is always there.
//
// A beat: { go: 'route' | fn (jump to that screen when the beat starts), route: /regex on the hash/,
//           target: 'css selector' | fn -> element (spotlight it) | corner: true (whole screen, caption in the corner)
//           | center: true (a card in the middle), say: 'html', wait: 'next' | fn -> true when done,
//           optional: true (skip the beat if its target never appears) }
import { profile, settings } from '../config.js';
import { setWelcomeDone } from './welcome-state.js';
import { markSeen as newThingsSeen } from './whatsnew.js';
import { householdName } from './family.js';

let script = null, idx = 0, root = null, tick = null, waitingSince = 0, goneFor = -1;
let wentTo = {};     // beat number -> the screen that beat went to (for Back and "Carry on")
let lastTouch = 0;   // when the screen was last touched while the tour was up
export const tutorialRunning = () => !!script;
// Unwrapped, half-watched, then everybody went to dinner: after this long untouched the
// tour goes back to its first card and waits there for the next person.
const LEFT_ALONE_MS = 10 * 60 * 1000;
const touched = () => { lastTouch = Date.now(); };
const homeScreen = () => (profile === 'tom' ? 'bridge' : 'home');
const nightScreen = () => (profile === 'tom' ? 'viewscreen' : 'night');
// The screen beat `i` happens on: where it (or the nearest beat before it) went.
function placeFor(i) {
  for (let j = i; j >= 0; j--) if (wentTo[j]) return wentTo[j];
  return homeScreen();
}

const hash = () => location.hash.replace(/^#\/?/, '');
const q = (s) => document.querySelector(s);
const visible = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2 ? el : null; };
const find = (t) => visible(typeof t === 'function' ? t() : q(t));

// ---------------- The showcase scripts ----------------
// Not a lesson: a quick "look what it can do" on the real screens. Each beat jumps to a
// screen (go), points at the best bit (target) or lets the whole screen show (corner),
// and says one punchy thing. The person just taps Next (or the thing itself).
const H = (title, line) => `<div class="tu-h">${title}</div><div class="tu-l">${line}</div>`;
// Cooking mode needs a recipe to show: tonight's from Home's dinner card (it links to the
// dish or straight to cooking), else one that is always there. (A brand-new screen's card
// has no recipe yet and links to Recipes; "recipes" never matched the beat, and the tour
// sat on "waiting for you" with no way on.)
const SHOW_RECIPE = 'pancakes';
const dinnerHref = () => {
  const d = q('[data-dinner]');
  const m = /^#\/(?:dish|recipe)\/(.+)$/.exec((d && d.getAttribute('href')) || '');
  return `recipe/${m ? m[1] : SHOW_RECIPE}`;
};

// The kitchen screens. (Most belong to a couple, one to a family of five: no beat assumes either.)
// Home is the photo frame now, so the tour starts there; the beats that point at one piece of
// Home are optional, so a Home without that piece simply doesn't get that beat.
const KITCHEN = [
  { center: true, wait: 'start',
    get say() { return H(hello(), 'Your new kitchen screen: your photos, the weather, recipes, the calendar and more, all in one place. Here’s what it can do.'); } },
  { route: /^home/, go: 'home', corner: true, wait: 'next',
    say: H('Home is your photos', 'Your pictures fill the whole screen, with the time on top. Leave it alone for a few seconds and the buttons slip away; one touch brings them back.') },
  { route: /^addphotos/, go: 'addphotos', target: '[data-qr]', optional: true, wait: 'next',
    say: H('No apps. No accounts.', 'Point any phone’s camera at this code and send. Anyone on your Wi-Fi can. Try it right now!') },
  { route: /^photos/, go: 'photos', corner: true, wait: 'next',
    say: H('The Gallery', 'Every picture in one place: look through them, add more, take some off, and choose which ones show on Home. The Camera takes new ones right here.') },
  { route: /^forecast/, go: 'forecast', corner: true, wait: 'next',
    say: H('Weather, at a glance', 'Live for your town, hour by hour, and it even tells you when to grab a jacket.') },
  { route: /^home/, go: 'home', target: '[data-dinner]', optional: true, wait: 'next',
    say: H('“What’s for dinner?” Solved.', 'A new idea every night, and a recipe for anything you can think of.') },
  { route: /^recipe\//, go: () => dinnerHref(), corner: true, optional: true, wait: 'next',
    say: H('Cooking mode', 'Big steps you can read from across the kitchen, and timers that ring on any screen.') },
  { route: /^timers/, go: 'timers', corner: true, wait: 'next',
    say: H('A timer for everything', 'Pasta, eggs, the oven: name each one with a tap. They ring on whatever screen is up.') },
  { route: /^recipes/, go: 'recipes', corner: true, wait: 'next',
    say: H('Plan the week, skip the list', 'Tap dinners onto the week and the shopping list writes itself, sorted by aisle. It even goes to the store with you on your phone.') },
  { route: /^calendar/, go: 'calendar', corner: true, wait: 'next',
    say: H('One calendar for the house', 'Birthdays, holidays and plans in one place. Google and iPhone calendars show up here too.') },
  { route: /^messages/, go: 'messages', corner: true, wait: 'next',
    say: H('Notes on the fridge, upgraded', 'Leave a message for whoever walks by next, from here or from any phone.') },
  { route: /^night/, go: 'night', corner: true, wait: 'next',
    say: H('Goodnight mode', 'At night it dims to a soft clock, then wakes up with you in the morning.') },
  { route: /^settings/, go: 'settings', corner: true, wait: 'next',
    say: H('Make it yours', 'Your town, your clock, your alarm sound, how long each photo stays on Home. It’s all in Settings.') },
  { center: true, go: 'home', wait: 'finish',
    get say() { return H('And it keeps getting better', `New features show up on their own, no updates to install. Enjoy${who() ? `, ${who()}` : ''}! (Settings can show this again.)`); } },
];

const TOM = [
  { center: true, wait: 'start',
    say: H('Welcome aboard, Captain Tom', 'This is your own flight deck: real planes, real rockets, the real night sky. Here’s what it can do.') },
  { route: /^bridge/, go: 'bridge', target: '.tbb [data-planes]', wait: 'next',
    say: H('Real planes. Right now.', 'Every plane flying over your house, live on the radar.') },
  { route: /^flights/, go: 'flights', corner: true, wait: 'next',
    say: H('Know every flight', 'The airline, where it came from, where it’s going, how high, and a photo of the actual plane.') },
  { route: /^bridge/, go: 'bridge', target: '.tbb a[href="#/missions"]', wait: 'next',
    say: H('Voyager 1, live', 'The farthest thing humans ever built, counting away from Earth as you watch.') },
  { route: /^sky/, go: 'sky', corner: true, wait: 'next',
    say: H('Tonight’s sky', 'The moon, the planets, and exactly when the space station flies over your house.') },
  { route: /^missions/, go: 'missions', corner: true, wait: 'next',
    say: H('Launch countdowns', 'Real rocket launches, counting down to liftoff.') },
  { route: /^trivia/, go: 'trivia', corner: true, wait: 'next',
    say: H('Earn your wings', 'Over 300 space and flight questions. How far can you get?') },
  { route: /^viewscreen/, go: 'viewscreen', corner: true, wait: 'next',
    say: H('Night watch', 'After dark, the deck turns into a drifting starfield.') },
  { route: /^settings/, go: 'settings', corner: true, wait: 'next',
    say: H('Set it up your way', 'Your town for the sky and the planes, the clock, how bright it is. SETTINGS on the deck.') },
  { center: true, go: 'bridge', wait: 'finish',
    say: H('All systems go', 'New missions show up on their own. Clear skies, Captain! (SETTINGS on the deck has this tour.)') },
];

// A gift is set up in one house and unwrapped in another: the screen arrives knowing the
// wrong Wi-Fi, and nearly everything it is about to show off (weather, photos from a
// phone, calendars) needs the right one. So when it starts without a connection, the very
// first card helps with that, and the tour proper begins by itself once it is connected.
const N = () => window.TabletNative;
function connected() {
  try { if (N() && N().network) return N().network() !== 'off'; } catch (e) { /* older app: ask the browser */ }
  return navigator.onLine !== false;
}
const canOpenWifi = () => { try { return !!(N() && N().wifiSettings); } catch (e) { return false; } };
const WIFI_FIRST = {
  center: true, wifi: true, wait: () => connected(),
  get say() {
    return H(profile === 'tom' ? 'First, the Wi-Fi' : 'First, let’s get it on your Wi-Fi',
      `This screen doesn’t know your home’s Wi-Fi yet, and the weather, photos from your phone and the calendar all come over it. ${canOpenWifi()
        ? 'Tap the button, type the PIN from the card that came with it, and pick your Wi-Fi.'
        : 'Hold the top-left corner of the screen for 5 seconds, type the PIN from the card that came with it, and choose Wi-Fi settings.'} The tour carries on by itself the moment it is connected.`);
  },
};

// The household's name, as typed on the first start ('' until it has one), ready to follow
// a comma: "the Parkers", "Alex &amp; Jordan".
const esc = (x) => String(x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function who() { return esc(householdName().replace(/^The\s/, 'the ')); }
function hello() {
  const d = new Date();
  const name = who();
  if (d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6)) return `Merry Christmas${name ? `, ${name}` : ''}!`;
  return name ? `Hello, ${name}` : 'Say hello to your kitchen screen';
}

// ---------------- Drawing ----------------
const tom = () => profile === 'tom';
function styles() {
  const t = tom();
  return `
  .tu{position:absolute;top:0;left:0;width:1280px;height:800px;z-index:50;pointer-events:none;font-family:${t ? "'JetBrains Mono',monospace" : 'Inter,sans-serif'}}
  .tu-dim{position:absolute;background:rgba(10,14,22,${t ? '.78' : '.62'});pointer-events:auto}
  .tu-ring{position:absolute;border:4px solid ${t ? '#5CE1E6' : '#FFFFFF'};border-radius:${t ? '4px' : '18px'};box-shadow:0 0 0 6px ${t ? 'rgba(92,225,230,.35)' : 'rgba(255,255,255,.35)'};pointer-events:none}
  /* The pulse: a second ring that grows and fades (transform and opacity, not a box-shadow redrawn every frame). */
  .tu-ring:after{content:'';position:absolute;top:-10px;right:-10px;bottom:-10px;left:-10px;border:6px solid ${t ? 'rgba(92,225,230,.35)' : 'rgba(255,255,255,.35)'};border-radius:${t ? '6px' : '24px'};animation:tu-pulse 1.6s ease-out infinite}
  @keyframes tu-pulse{0%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(1.04)}}
  .tu-bub{position:absolute;width:440px;box-sizing:border-box;padding:22px 24px;pointer-events:auto;
    background:${t ? '#0A1220' : '#FFFFFF'};color:${t ? '#D7E6F0' : '#1D2430'};border:${t ? '1px solid #5CE1E6' : '0'};border-radius:${t ? '2px' : '22px'};
    box-shadow:0 18px 50px rgba(0,0,0,.35);font-size:21px;line-height:1.45}
  .tu-bub.center{width:620px;left:330px;top:210px;font-size:22px;text-align:center;padding:36px 40px}
  .tu-row{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:16px}
  .tu-btn{min-height:56px;padding:0 26px;border:0;border-radius:${t ? '0' : '28px'};font:600 19px ${t ? 'Oxanium,sans-serif' : 'Inter,sans-serif'};cursor:pointer;
    background:${t ? '#5CE1E6' : settings.accent};color:${t ? '#05070D' : '#FFFFFF'};${t ? 'letter-spacing:2px;text-transform:uppercase;' : ''}}
  .tu-end{background:none;border:0;color:${t ? '#7FA6B8' : '#4A5363'};font-size:16px;min-height:44px;cursor:pointer;padding:0 6px;text-decoration:underline}
  .tu-step{font-size:14px;color:${t ? '#7FA6B8' : '#4A5363'};letter-spacing:1px}
  .tu-h{font:${t ? "500 30px Oxanium,sans-serif" : "500 30px Outfit,sans-serif"};line-height:1.15;color:${t ? '#5CE1E6' : '#1D2430'};margin-bottom:8px}
  .tu-bub.center .tu-h{font-size:40px}
  .tu-l{font-size:20px;line-height:1.45}
  .tu-bub.corner{left:auto;right:28px;top:auto;bottom:28px;width:460px}`;
}

function ensureRoot() {
  const screen = document.getElementById('screen');
  if (!screen) return null;
  if (!root || !root.isConnected) {
    root = document.createElement('div');
    root.className = 'tu';
    root.innerHTML = `<style>${styles()}</style><div data-tu-dims></div><div class="tu-ring" data-tu-ring style="display:none"></div><div class="tu-bub" data-tu-bub style="display:none"></div>`;
    root.addEventListener('click', onClick);
    screen.appendChild(root);
    lastKey = ''; // a fresh box: draw the bubble again
    dimsHtml = null; ringCss = null;
  } else if (root !== screen.lastElementChild) {
    screen.appendChild(root); // stay on top of anything a screen adds later
  }
  return root;
}

function rectOf(el) {
  const screen = document.getElementById('screen').getBoundingClientRect();
  const s = screen.width / 1280 || 1;
  const r = el.getBoundingClientRect();
  return { x: (r.left - screen.left) / s, y: (r.top - screen.top) / s, w: r.width / s, h: r.height / s };
}

// The dimming is looked at five times a second but only written when it changes: writing
// it again makes the tablet redraw the whole screen each time, for nothing.
let dimsHtml = null, ringCss = null;
function setDims(html) {
  if (html === dimsHtml) return;
  dimsHtml = html;
  root.querySelector('[data-tu-dims]').innerHTML = html;
}
function dims(hole) {
  if (!hole) { setDims('<div class="tu-dim" style="left:0;top:0;width:1280px;height:800px"></div>'); return; }
  const p = 10, x = Math.max(0, hole.x - p), y = Math.max(0, hole.y - p), r = Math.min(1280, hole.x + hole.w + p), b = Math.min(800, hole.y + hole.h + p);
  setDims(`<div class="tu-dim" style="left:0;top:0;width:1280px;height:${y}px"></div>
    <div class="tu-dim" style="left:0;top:${b}px;width:1280px;height:${800 - b}px"></div>
    <div class="tu-dim" style="left:0;top:${y}px;width:${x}px;height:${b - y}px"></div>
    <div class="tu-dim" style="left:${r}px;top:${y}px;width:${1280 - r}px;height:${b - y}px"></div>`);
  const css = `display:block;left:${x - 4}px;top:${y - 4}px;width:${r - x}px;height:${b - y}px`;
  if (css !== ringCss) { ringCss = css; root.querySelector('[data-tu-ring]').style.cssText = css; }
}
function hideRing() {
  if (ringCss === 'none') return;
  ringCss = 'none';
  root.querySelector('[data-tu-ring]').style.display = 'none';
}

let lastKey = '';
function bubble(step, hole, extra) {
  const bub = root.querySelector('[data-tu-bub]');
  const n = script.length;
  const showNext = extra === 'next';
  const key = `${idx}|${extra}|${hole ? [hole.x, hole.y, hole.w, hole.h].map(Math.round).join(',') : 'c'}`;
  if (key === lastKey) return;
  lastKey = key;
  const isStart = step.wait === 'start', isFinish = step.wait === 'finish';
  bub.className = `tu-bub${hole ? '' : ' center'}`;
  if (step.wifi) {
    bub.innerHTML = `<div>${step.say}</div>
      <div class="tu-row" style="justify-content:center;gap:24px">
        <button class="tu-end" data-tu="next">Later: show me around first</button>
        ${canOpenWifi() ? '<button class="tu-btn" data-tu="wifi">Wi-Fi settings</button>' : ''}
      </div>`;
    bub.style.display = 'block'; bub.style.left = ''; bub.style.top = '';
    return;
  }
  const lead = script[0].wifi ? 1 : 0; // the Wi-Fi card, when there is one, isn't a numbered stop
  bub.innerHTML = `${!isStart && !isFinish ? `<div class="tu-step">${idx - lead} / ${n - 2 - lead}</div>` : ''}
    <div style="margin-top:${isStart || isFinish ? 0 : 6}px">${step.say}</div>
    <div class="tu-row" style="${hole ? '' : 'justify-content:center;gap:24px'}">
      ${isFinish ? '' : `<span><button class="tu-end" data-tu="end">${isStart ? 'Skip for now' : 'Skip the tour'}</button>${!isStart && idx > 1 + lead ? '<button class="tu-end" data-tu="back" style="margin-left:10px">← Back</button>' : ''}</span>`}
      ${isStart ? '<button class="tu-btn" data-tu="next">Show me</button>' : isFinish ? '<button class="tu-btn" data-tu="done">Start using it</button>' : showNext ? '<button class="tu-btn" data-tu="next">Next →</button>' : '<span></span>'}
    </div>`;
  bub.style.display = 'block';
  if (!hole) { bub.style.left = ''; bub.style.top = ''; return; }
  // Beside the spotlight: below it if there's room, else above, else to the side.
  const W = 440, H = bub.offsetHeight || 190, gap = 26;
  let left = Math.min(1280 - W - 20, Math.max(20, hole.x + hole.w / 2 - W / 2)), top;
  if (hole.y + hole.h + gap + H < 790) top = hole.y + hole.h + gap;
  else if (hole.y - gap - H > 10) top = hole.y - gap - H;
  else {
    top = Math.min(800 - H - 20, Math.max(20, hole.y + hole.h / 2 - H / 2));
    left = hole.x + hole.w + gap + W < 1270 ? hole.x + hole.w + gap : Math.max(20, hole.x - gap - W);
  }
  bub.style.left = `${left}px`;
  bub.style.top = `${top}px`;
}

// A paused tutorial (they went somewhere else): a small bar to get back on track.
function paused(step) {
  setDims('');
  hideRing();
  const bub = root.querySelector('[data-tu-bub]');
  const key = `paused${idx}`;
  if (lastKey === key) return;
  lastKey = key;
  bub.className = 'tu-bub';
  bub.innerHTML = `<div>The tour is waiting for you.</div><div class="tu-row"><button class="tu-end" data-tu="end">End the tour</button><button class="tu-btn" data-tu="resume">Carry on</button></div>`;
  bub.style.display = 'block'; bub.style.left = '820px'; bub.style.top = '600px';
  bub.dataset.resume = step.resume || '';
}

function onClick(e) {
  const b = e.target.closest('[data-tu]');
  if (!b) return;
  const a = b.dataset.tu;
  if (a === 'end' || a === 'done') { stop(true); const home = homeScreen(); if (hash() !== home) location.hash = `#/${home}`; }
  else if (a === 'next') advance();
  else if (a === 'wifi') { try { N().wifiSettings(); } catch (err) { /* older app: the card says how */ } }
  else if (a === 'back' || a === 'resume') {
    // The beat before (tapped Next too fast), or back to where this beat happens.
    if (a === 'back') idx = Math.max(script[0].wifi ? 2 : 1, idx - 1);
    goneFor = idx;
    lastKey = '';
    waitingSince = Date.now();
    const to = placeFor(idx);
    if (hash() !== to) location.hash = `#/${to}`;
  }
}

function advance() {
  idx++;

  waitingSince = Date.now();
  lastKey = '';
  if (idx >= script.length) stop(true);
}

function update() {
  if (!script) return;
  if (!ensureRoot()) return;
  let step = script[idx];
  // Left half-watched: back to the first card, on the home screen, for the next person.
  if (idx > 0 && Date.now() - lastTouch > LEFT_ALONE_MS) {
    idx = 0; goneFor = -1; lastKey = ''; wentTo = {};
    step = script[0];
    if (hash() !== homeScreen()) { location.hash = `#/${homeScreen()}`; return; }
  }
  if (step.go && goneFor !== idx) {
    goneFor = idx;
    const to = wentTo[idx] || (typeof step.go === 'function' ? step.go() : step.go);
    wentTo[idx] = to;
    if (to && hash() !== to) { location.hash = `#/${to}`; return; }
  }
  // The night clock has taken over (nobody is here): the tour steps aside rather than sit
  // bright on top of it. Not finished, so Home offers it again in the morning.
  if (hash().split('/')[0] === nightScreen() && !(step.route && step.route.test(hash()))) { stop(false); return; }
  // The Wi-Fi card steps aside by itself as soon as the screen is connected.
  if (step.wifi && step.wait()) { advance(); update(); return; }
  if (step.center && !step.route) { dims(null); hideRing(); bubble(step, null); return; }
  // Done already? (A tap that opens another screen finishes its step before anything else.)
  if (typeof step.wait === 'function' && step.wait() === true) { advance(); update(); return; }
  if (step.route && !step.route.test(hash())) {
    // Optional steps for a screen we're not on are simply passed.
    if (step.optional) { advance(); return; }
    paused(step);
    return;
  }
  if (step.corner) {
    setDims('<div class="tu-dim" style="left:0;top:0;width:1280px;height:800px;background:transparent"></div>');
    hideRing();
    bubble(step, null, 'next');
    root.querySelector('[data-tu-bub]').className = 'tu-bub corner';
    return;
  }
  if (step.center) {
    dims(null); hideRing();
    bubble(step, null, step.wait === 'next' ? 'next' : '');
    if (typeof step.wait === 'function' && step.wait()) advance();
    return;
  }
  const el = find(step.target);
  if (!el) {
    if (step.optional && Date.now() - waitingSince > 3000) { advance(); return; }
    // The piece it points at isn't on this screen (the screen was redesigned, or is still
    // loading slowly): say it over the whole screen rather than leave the tour with nothing up.
    if (!step.optional && Date.now() - waitingSince > 2500) {
      setDims('<div class="tu-dim" style="left:0;top:0;width:1280px;height:800px;background:transparent"></div>');
      hideRing();
      bubble(step, null, 'next');
      root.querySelector('[data-tu-bub]').className = 'tu-bub corner';
      return;
    }
    setDims('');
    hideRing();
    root.querySelector('[data-tu-bub]').style.display = 'none';
    lastKey = '';
    return;
  }
  const hole = rectOf(el);
  dims(hole);
  let state = '';
  if (step.wait === 'next') state = 'next';
  else if (typeof step.wait === 'function') {
    const w = step.wait();
    if (w === true) { advance(); update(); return; }
    if (w === 'next') state = 'next';
  }
  bubble(step, hole, state);
}

/** Start from the beginning (the welcome route calls this). */
export function startTutorial() {
  script = tom() ? TOM : KITCHEN;
  if (!connected()) script = [WIFI_FIRST].concat(script);
  idx = 0;
  goneFor = -1;
  lastKey = '';
  wentTo = {};
  waitingSince = Date.now();
  lastTouch = Date.now();
  removeEventListener('pointerdown', touched, true);
  addEventListener('pointerdown', touched, true);
  clearInterval(tick);
  tick = setInterval(update, 200);
  update();
}

export function stop(markDone) {
  // (Whoever has just had the tour doesn't need a "new things have arrived" on top of it.)
  if (markDone) { setWelcomeDone(true); newThingsSeen(); }
  script = null;
  clearInterval(tick);
  removeEventListener('pointerdown', touched, true);
  if (root) root.remove();
  root = null;
}
