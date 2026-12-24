// First-start tour, on the REAL screens. It is not a list of features to click through (the
// first one was, and people were bored by it): on the kitchen screens the person DOES
// something and it becomes theirs. Their photo fills the screen, tonight's dinner is one they
// picked, the extras are the ones they chose. On Tom's deck each stop is something happening
// at that moment: the plane overhead, his sky, the next launch, the deck going red.
//
// A beat is one of:
//   { route: /regex/, go: 'route' | fn, say: () => ({ eye, title, line }) }   words across the
//       bottom of the real screen. Asked again five times a second, so they can be live.
//   { stage: () => html, ready: fn }   a full-screen page of the tour's own (data-tu buttons).
// and may have: go (the screen to be on), next: 'button text' (null = no button), wait: fn ->
// true when done by itself, skipIf: fn -> true to leave the beat out, leave: fn.
import { profile, settings } from '../config.js';
import { setWelcomeDone } from './welcome-state.js';
import { markSeen as newThingsSeen } from './whatsnew.js';
import { householdName } from './family.js';
import { getPhotos, uploadUrl } from './tablet-photos.js';
import { mealRecipes, loadWebRecipe, keepWebRecipe, entryOf } from './web-recipes.js';
import { addToPlan, dayKey } from './meal-plan.js';
import { getLocation } from './location.js';
import { getForecast, advice, deg } from './forecast-data.js';
import { EXTRAS, pickExtras } from './extras.js';
import { startTest, stopTest } from './skyalert.js';

let script = null, idx = 0, root = null, tick = null, goneFor = -1;
let lastTouch = 0;   // when the screen was last touched while the tour was up
let made = {};       // what this person has done so far: { photo, dish, picks }
export const tutorialRunning = () => !!script;
// Unwrapped, half-watched, then everybody went to dinner: after this long untouched the
// tour goes back to its first card and waits there for the next person.
const LEFT_ALONE_MS = 10 * 60 * 1000;
const touched = () => { lastTouch = Date.now(); };
const homeScreen = () => (profile === 'tom' ? 'bridge' : 'home');
const nightScreen = () => (profile === 'tom' ? 'viewscreen' : 'night');
const hash = () => location.hash.replace(/^#\/?/, '');
const textOf = (s) => { const e = document.querySelector('#screen ' + s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; };

const N = () => window.TabletNative;
function connected() {
  try { if (N() && N().network) return N().network() !== 'off'; } catch (e) { /* older app: ask the browser */ }
  return navigator.onLine !== false;
}
const canOpenWifi = () => { try { return !!(N() && N().wifiSettings); } catch (e) { return false; } };
// Tom's screens letter everything in capitals; in a sentence that is shouting.
const calm = (s) => s.split(' ').map((w) => (/\d/.test(w) ? w : w.charAt(0) + w.slice(1).toLowerCase())).join(' ');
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


// ---------------- What the kitchen tour gets ready while it runs ----------------
const newestPhoto = () => getPhotos().filter((p) => !p.video)[0] || null;
let photoBefore = null; // the newest photo's id when the phone beat began
function arrived() {
  const p = newestPhoto();
  if (!p || p.id === photoBefore) return false;
  if (!made.photo || made.photo.id !== p.id) made.photo = p;
  return true;
}

// Real dinners with real pictures: only those whose picture has already opened are offered.
let dinners = [], dinnerPage = 0, dinnersAsked = 0; // (asked: when)
// Still on their way: worth a few seconds' wait, not more.
const dinnersComing = () => dinners.length < 3 && dinnersAsked > 0 && Date.now() - dinnersAsked < 12000;
function fetchDinners() {
  if (dinnersAsked) return;
  dinnersAsked = Date.now();
  mealRecipes('dinner', { per: 8 }).then(({ list }) => {
    // One from each site in turn, so the three on show aren't three of a kind.
    const bySite = {};
    list.filter((r) => r.img).forEach((r) => { (bySite[r.site] = bySite[r.site] || []).push(r); });
    const mixed = [];
    for (let i = 0; i < 8; i++) Object.keys(bySite).forEach((s) => { if (bySite[s][i]) mixed.push(bySite[s][i]); });
    mixed.slice(0, 9).forEach((r) => {
      const img = new Image();
      img.onload = () => { if (dinners.length < 9) dinners.push(r); };
      img.onerror = () => { if (r.alt && img.src !== r.alt) img.src = r.alt; };
      img.src = r.img;
      r.pic = img;
    });
  }).catch(() => { /* no internet: the dinner beats are left out */ });
}
const threeDinners = () => [0, 1, 2].map((i) => dinners[(dinnerPage * 3 + i) % dinners.length]).filter(Boolean);
const late = () => new Date().getHours() >= 20; // dinner is over: it is for tomorrow
function pickDinner(id) {
  const r = dinners.find((x) => x.id === id);
  if (!r) return;
  made.dish = r;
  const d = new Date();
  if (late()) d.setDate(d.getDate() + 1);
  addToPlan(dayKey(d), r.id, 'dinner');
  loadWebRecipe(r.id).then((full) => { if (full) keepWebRecipe(entryOf(full)); }).catch(() => { /* its page asks again */ });
}

let outside = null, outsideAsked = false; // { place, f }: the weather where this screen is
function fetchOutside() {
  if (outsideAsked) return;
  outsideAsked = true;
  getLocation().then((loc) => getForecast(loc).then((f) => { outside = { place: loc.town || '', f }; })).catch(() => { /* the beat has plain words */ });
}

const WHY = {
  bills: 'Never miss a due date', chores: 'Whose turn is it? It knows', care: 'Who fed the dog? Who watered?',
  trips: 'Count down the days', datenight: 'Pull an idea out of the jar', question: 'A new one every evening',
  photoweek: 'Your best one, every week', manual: 'Wi-Fi, filters, paint colors',
};

// ---------------- The two tours ----------------
const KITCHEN = [
  { go: 'home', next: 'Let’s go',
    stage: () => page(hello(), 'Let’s make this screen yours. It takes about two minutes, and you’ll want your phone.') },
  { route: /^addphotos/, go: 'addphotos', next: 'I’ll do it later', quiet: true, low: true,
    skipIf: () => !uploadUrl(), enter: () => { const p = newestPhoto(); photoBefore = p ? p.id : null; made.photo = null; },
    wait: arrived,
    say: () => ({ eye: 'First, your photos', title: 'Send it a picture you love', line: 'Point your phone’s camera at the code and choose one. Then look up here.' }) },
  { skipIf: () => !made.photo, next: 'I love it',
    stage: () => `<div class="tu-photo" style="background-image:url('${encodeURI(made.photo.src)}')"></div><div class="tu-fade"></div>
      ${words({ eye: made.photo.name ? `From ${esc(made.photo.name)}` : 'Just now, from your phone', title: 'That’s your kitchen now', line: 'Send as many as you like, whenever you like. They take turns all day.' })}` },
  { skipIf: () => !dinners.length && !dinnersComing(), wait: () => !dinners.length && !dinnersComing(), next: null, more: true,
    stage: () => `<div class="tu-solid"></div><div class="tu-ask"><div class="tu-eye">${late() ? 'Tomorrow night' : 'Tonight'}</div><div class="tu-big">What sounds good?</div></div>
      <div class="tu-dishes">${dinnersComing() ? '<div class="tu-line">Finding something good…</div>' : threeDinners().map((r) => `<button class="tu-dish" data-tu="dish" data-id="${esc(r.id)}" style="background-image:url('${encodeURI(r.pic.src)}')"><span>${esc(r.title)}${r.minutes ? `<i>${r.minutes} min</i>` : ''}</span></button>`).join('')}</div>` },
  { route: /^dish\//, go: () => `dish/${made.dish.id}`, skipIf: () => !made.dish, next: 'Yum. What else?',
    say: () => ({ eye: 'Dinner is decided', title: `It’s on for ${late() ? 'tomorrow' : 'tonight'}`, line: 'It walks you through every step, starts the timers, and writes the shopping list for your phone. Thousands more where that came from.' }) },
  { route: /^forecast/, go: 'forecast', next: 'Handy',
    say: () => {
      const a = outside && advice(outside.f);
      return { eye: outside && outside.place ? `${esc(outside.place)}, right now` : 'Before you head out',
        title: a ? esc(a) : 'Do I need a jacket?', line: `${outside && outside.f.temp != null ? `${deg(outside.f.temp)} out there. ` : ''}Just look over on your way to the door.` };
    } },
  { next: () => ((made.picks || []).length ? `Add ${made.picks.length === 1 ? 'it' : `these ${made.picks.length}`}` : 'None of these'),
    leave: () => pickExtras(made.picks || []),
    stage: () => `<div class="tu-solid"></div><div class="tu-ask"><div class="tu-eye">Made for you</div><div class="tu-big">Tap anything you’d use</div></div>
      <div class="tu-picks">${EXTRAS.filter((x) => WHY[x.id]).map((x) => { const on = (made.picks || []).indexOf(x.id) >= 0;
    return `<button class="tu-pick${on ? ' on' : ''}" data-tu="pick" data-id="${x.id}" style="background:${x.bg};color:${x.ink}"><b>${esc(x.name)}</b><span style="color:${x.soft}">${WHY[x.id]}</span><i>${on ? '✓' : '+'}</i></button>`; }).join('')}</div>` },
  { route: /^home/, go: 'home', next: 'Start using it', last: true,
    say: () => {
      const did = [made.photo && 'your photo is up', made.dish && 'dinner is picked', (made.picks || []).length && 'your apps are in the Menu'].filter(Boolean);
      const list = did.length > 1 ? `${did.slice(0, -1).join(', ')} and ${did[did.length - 1]}` : did[0] || '';
      return { eye: 'All set', title: `It’s yours${who() ? `, ${who()}` : ''}`,
        line: `${list ? `${list.charAt(0).toUpperCase()}${list.slice(1)}. ` : ''}Touch the screen any time and the buttons appear. At night it dims to a soft clock by itself.` };
    } },
];

const TOM = [
  { go: 'bridge', next: 'Look up',
    stage: () => page('Welcome aboard, Captain Tom', 'Everything you’re about to see is real, and happening right now over your house.') },
  { route: /^overhead/, go: 'overhead', next: 'What else is up there?',
    say: () => {
      const flight = textOf('[data-flight]'), far = textOf('[data-dist]'), route = textOf('[data-route]');
      const live = /\d/.test(flight) && far && !/^SAMPLE/.test(textOf('[data-count]'));
      return { eye: 'Right now, over your house', title: live ? `${esc(flight)} is ${esc(far.replace(/ MI .*$/i, ''))} miles from you` : 'Every plane above you, live',
        line: `${live && /→/.test(route) ? `${esc(route)}. ` : ''}Hear one go over? Look here: who it is, where it’s headed, and a photo of that very plane.` };
    } },
  { route: /^dome/, go: 'dome', next: 'Keep going',
    say: () => {
      const name = textOf('[data-big]'), where = textOf('[data-where]');
      return { eye: 'Your sky, this minute', title: name ? `${esc(calm(name))}: ${esc(where.toLowerCase())}` : 'The sky above you',
        line: 'Every star and planet where it really is from your window. It turns as the night does.' };
    } },
  { route: /^missions/, go: 'missions', next: 'Next',
    say: () => {
      const count = textOf('[data-l-count]'), name = textOf('[data-l-name]'), live = /\d/.test(count) && !/EXAMPLE/.test(textOf('[data-l-label]'));
      return { eye: 'Somewhere on Earth, a rocket is ready', title: live ? `Liftoff in ${esc(count)}` : 'The next launch, to the second', line: live ? `${esc(calm(name))}. The clock runs all the way to zero.` : 'A real countdown to every launch.' };
    } },
  { route: /^deepimage/, go: 'deepimage', next: 'One more thing',
    say: () => ({ eye: 'From NASA, new every day', title: esc(textOf('[data-title]')) || 'Today’s picture of the universe', line: 'There’s a different one waiting every morning.' }) },
  { route: /^alert/, go: () => { startTest(); return 'alert'; }, next: 'Stand down',
    say: () => ({ eye: 'A drill', title: 'And when it’s worth running outside', line: 'The space station overhead, a rare plane, the northern lights: the whole deck goes red and tells you where to look.' }) },
  { route: /^bridge/, go: 'bridge', next: 'Take the deck', last: true,
    say: () => ({ eye: 'She’s all yours, Captain', title: 'Swipe sideways to change the view', line: 'It stays on whatever you leave it on, all day long.', swipe: true }) },
];

// A gift is set up in one house and unwrapped in another: the screen arrives knowing the
// wrong Wi-Fi, and nearly everything it is about to show off needs the right one. So when it
// starts without a connection, the very first card helps with that, and the tour proper
// begins by itself once it is connected.
const WIFI_FIRST = {
  wifi: true, next: 'Later: show me around first', quiet: true, wait: () => connected(),
  stage: () => page(profile === 'tom' ? 'First, the Wi-Fi' : 'First, let’s get it on your Wi-Fi',
    `${canOpenWifi() ? 'Tap the button and pick your Wi-Fi.' : 'Hold the top-left corner of the screen for 5 seconds and choose Wi-Fi settings.'} The rest starts by itself the moment it is connected.`),
};

// ---------------- Drawing ----------------
const tom = () => profile === 'tom';
const words = ({ eye, title, line, swipe }) => `<div class="tu-words"><div class="tu-eye">${eye}</div><div class="tu-title">${title}</div><div class="tu-line">${line}</div>${swipe ? '<div class="tu-swipe"><i></i></div>' : ''}</div>`;
const page = (title, line) => `<div class="tu-veil"></div><div class="tu-page"><div class="tu-huge">${title}</div><div class="tu-line">${line}</div></div>`;
function styles() {
  const t = tom();
  const head = t ? 'Oxanium,sans-serif' : 'Outfit,sans-serif';
  const hot = t ? '#FFB547' : '#FFC9A3';
  return `
  .tu{position:absolute;top:0;left:0;width:1280px;height:800px;z-index:50;overflow:hidden;color:#fff;font-family:${t ? 'Oxanium,sans-serif' : 'Inter,sans-serif'}}
  .tu>div{position:absolute;top:0;left:0;width:1280px;height:800px}
  .tu-veil,.tu-solid,.tu-photo,.tu-fade{position:absolute;top:0;left:0;width:1280px;height:800px}
  .tu-veil{background:${t ? 'rgba(2,4,10,.80)' : 'linear-gradient(120deg,rgba(24,20,40,.94),rgba(60,30,38,.80))'}}
  .tu-solid{background:linear-gradient(150deg,#1B2036,#2E1D26)}
  .tu-photo{background:#0B0E18 center/cover no-repeat;animation:tu-photo 9s ease-out both}
  @keyframes tu-photo{0%{opacity:0;transform:scale(1.08)}12%{opacity:1}100%{opacity:1;transform:scale(1)}}
  .tu-fade,.tu-band{background:linear-gradient(rgba(6,8,16,0),rgba(6,8,16,.95) 34%,rgba(6,8,16,.98))}
  .tu-fade{top:400px;height:400px}
  .tu-band{position:absolute;left:0;top:450px;width:1280px;height:350px}
  .tu-band.low{top:572px;height:228px}
  .tu-words{position:absolute;left:64px;bottom:46px;width:1152px}
  .tu-in{animation:tu-in .45s ease-out both}
  @keyframes tu-in{0%{opacity:0;transform:translate3d(0,20px,0)}100%{opacity:1;transform:translate3d(0,0,0)}}
  .tu-eye{font-size:18px;font-weight:600;letter-spacing:${t ? '3px' : '.5px'};${t ? 'text-transform:uppercase;' : ''}color:${hot}}
  .tu-title{font:500 48px/1.1 ${head};margin-top:8px}
  .tu-line{font-size:22px;line-height:1.4;margin-top:12px;color:rgba(255,255,255,.88);max-width:620px}
  .tu-page{position:absolute;left:120px;top:210px;width:980px}
  .tu-huge{font:${t ? 500 : 300} 84px/1.04 ${head};letter-spacing:-1px}
  .tu-words .tu-line{min-height:62px}
  .tu-page .tu-line{font-size:27px;margin-top:24px;max-width:820px}
  .tu-ask{position:absolute;left:64px;top:70px}
  .tu-big{font:500 60px/1.1 ${head};margin-top:6px}
  .tu-dishes{position:absolute;left:64px;top:200px;width:1152px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-gap:24px}
  .tu-dish{position:relative;height:430px;border:0;border-radius:28px;background:#2B2F45 center/cover no-repeat;overflow:hidden;padding:0;cursor:pointer}
  .tu-dish span{position:absolute;left:0;right:0;bottom:0;padding:70px 24px 22px;text-align:left;font:500 27px/1.2 ${head};color:#fff;background:linear-gradient(rgba(6,8,16,0),rgba(6,8,16,.88) 60%)}
  .tu-dish i{display:block;font:500 18px Inter,sans-serif;color:rgba(255,255,255,.82);margin-top:6px}
  .tu-picks{position:absolute;left:64px;top:200px;width:1152px;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));grid-gap:20px}
  .tu-pick{position:relative;height:205px;border:0;border-radius:26px;padding:24px;text-align:left;cursor:pointer;display:flex;flex-direction:column;justify-content:flex-end}
  .tu-pick b{font:500 27px/1.15 ${head}}
  .tu-pick span{font-size:18px;line-height:1.3;margin-top:6px}
  .tu-pick i{position:absolute;right:18px;top:18px;width:46px;height:46px;border-radius:23px;font:500 28px/46px Outfit,sans-serif;text-align:center;background:rgba(127,127,127,.28)}
  .tu-pick.on{box-shadow:0 0 0 5px #fff}
  .tu-pick.on i{background:#fff;color:#1D2430}
  .tu .tu-acts{top:auto;left:auto;right:64px;bottom:48px;width:auto;height:auto;display:flex;flex-direction:row-reverse;align-items:center}
  .tu .tu-acts.page{right:auto;left:120px;bottom:150px;flex-direction:row}
  .tu-btn{min-height:76px;padding:0 36px;border:0;border-radius:${t ? '6px' : '38px'};font:600 23px ${t ? head : 'Inter,sans-serif'};cursor:pointer;background:${t ? '#FFB547' : '#fff'};color:${t ? '#05070D' : '#1D2430'};white-space:nowrap}
  .tu-btn.quiet{background:rgba(255,255,255,.18);color:#fff}
  .tu-end{background:none;border:0;color:rgba(255,255,255,.72);font:500 18px ${t ? head : 'Inter,sans-serif'};min-height:60px;cursor:pointer;padding:0 20px}
  .tu .tu-bars{left:64px;top:780px;width:1152px;height:5px;display:flex}
  .tu-bars span{flex:1;height:5px;border-radius:3px;margin-right:8px;background:rgba(160,165,180,.42)}
  .tu-bars span.on{background:${t ? '#FFB547' : '#E2674A'}}
  .tu-swipe{position:absolute;left:860px;bottom:150px;width:290px;height:44px}
  .tu-swipe i{position:absolute;right:0;width:44px;height:44px;border-radius:22px;background:rgba(255,181,71,.9);animation:tu-swipe 2.2s ease-in-out infinite}
  @keyframes tu-swipe{0%{opacity:0;transform:translate3d(0,0,0)}20%{opacity:1}70%{opacity:1;transform:translate3d(-230px,0,0)}100%{opacity:0;transform:translate3d(-230px,0,0)}}
  @media (prefers-reduced-motion:reduce){.tu-in,.tu-photo,.tu-swipe i{animation:none}}`;
}

let drawnBody = '', drawnWords = '', drawnActs = '';
function ensureRoot() {
  const screen = document.getElementById('screen');
  if (!screen) return null;
  if (!root || !root.isConnected) {
    root = document.createElement('div');
    root.className = 'tu';
    root.innerHTML = `${tom() ? '<link rel="stylesheet" crossorigin href="https://fonts.googleapis.com/css2?family=Oxanium:wght@300;500;700&family=JetBrains+Mono:wght@400;600&display=swap">' : ''}<style>${styles()}</style><div data-tu-body></div><div class="tu-bars" data-tu-bars></div><div class="tu-acts" data-tu-acts></div>`;
    root.addEventListener('click', onClick);
    screen.appendChild(root);
    drawnBody = drawnWords = drawnActs = '';
  } else if (root !== screen.lastElementChild) {
    screen.appendChild(root); // stay on top of anything a screen adds later
  }
  return root;
}
const part = (s) => root.querySelector(`[data-tu-${s}]`);

// Looked at five times a second, written only when something changed: writing it again makes
// the tablet redraw the whole screen, for nothing.
function draw(step) {
  const key = `${idx}|${step.stage ? 'stage' : 'words'}`;
  if (step.stage) {
    const html = step.stage();
    if (drawnWords !== key + html) {
      const fresh = drawnBody !== key; // (a tick on a tile is not a new page: no slide-in again)
      part('body').innerHTML = `<div class="${fresh ? 'tu-in' : ''}">${html}</div>`;
      drawnBody = key; drawnWords = key + html;
    }
  } else {
    const html = words(step.say());
    if (drawnBody !== key) { part('body').innerHTML = `<div class="tu-band${step.low ? ' low' : ''}"></div><div class="tu-in" data-tu-words></div>`; drawnBody = key; drawnWords = ''; }
    if (drawnWords !== html) { part('words').innerHTML = html; drawnWords = html; }
  }
  const next = typeof step.next === 'function' ? step.next() : step.next;
  const first = idx === firstBeat();
  const acts = `${step.wifi && canOpenWifi() ? '<button class="tu-btn" data-tu="wifi">Wi-Fi settings</button>' : ''}
    ${next ? `<button class="tu-btn${step.quiet ? ' quiet' : ''}" data-tu="${step.last ? 'done' : 'next'}"${step.wifi && canOpenWifi() ? ' style="margin-left:16px"' : ''}>${next}</button>` : ''}
    ${step.more ? `${dinners.length > 3 ? '<button class="tu-btn quiet" data-tu="more">Show me others</button>' : ''}<button class="tu-end" data-tu="next">Not tonight</button>` : ''}
    ${step.last || step.wifi ? '' : `<button class="tu-end" data-tu="end">${first ? 'Not now' : 'Skip the tour'}</button>`}
    ${idx > firstBeat() + 1 && !step.last ? '<button class="tu-end" data-tu="back">Back</button>' : ''}`;
  if (acts !== drawnActs) {
    drawnActs = acts;
    part('acts').className = `tu-acts${first || step.wifi ? ' page' : ''}`;
    part('acts').innerHTML = acts;
    part('bars').innerHTML = first || step.wifi ? '' : script.slice(firstBeat() + 1).map((_, i) => `<span${i < idx - firstBeat() ? ' class="on"' : ''}></span>`).join('');
  }
}
const firstBeat = () => (script[0].wifi ? 1 : 0);

function onClick(e) {
  const b = e.target.closest('[data-tu]');
  if (!b) return;
  const a = b.dataset.tu;
  if (a === 'end' || a === 'done') { stop(true); const home = homeScreen(); if (hash() !== home) location.hash = `#/${home}`; return; }
  if (a === 'wifi') { try { window.TabletNative.wifiSettings(); } catch (err) { /* older app: the card says how */ } return; }
  if (a === 'dish') { pickDinner(b.dataset.id); move(1); }
  else if (a === 'more') dinnerPage++;
  else if (a === 'pick') {
    const id = b.dataset.id, have = made.picks || [];
    made.picks = have.indexOf(id) >= 0 ? have.filter((x) => x !== id) : have.concat(id);
  } else if (a === 'next') move(1);
  else if (a === 'back') move(-1);
  update();
}

/** On to the next beat (or back one), past those that have nothing to show here. */
function move(by) {
  const was = script[idx];
  if (by > 0 && was.leave) was.leave();
  if (tom()) stopTest(); // the drill ends with its beat
  let to = idx + by;
  while (script[to] && to > firstBeat() && script[to].skipIf && script[to].skipIf()) to += by;
  idx = Math.max(firstBeat(), to);
  goneFor = -1;
  if (idx >= script.length) { stop(true); return; }
  if (script[idx].enter) script[idx].enter();
}

function update() {
  if (!script || !ensureRoot()) return;
  // Left half-watched: back to the first card, on the home screen, for the next person.
  if (idx > 0 && Date.now() - lastTouch > LEFT_ALONE_MS) {
    idx = 0; goneFor = -1; made = {};
    if (tom()) stopTest();
    if (hash() !== homeScreen()) { location.hash = `#/${homeScreen()}`; return; }
  }
  const step = script[idx];
  if (step.go && goneFor !== idx) {
    goneFor = idx;
    const to = typeof step.go === 'function' ? step.go() : step.go;
    if (hash() !== to) { location.hash = `#/${to}`; return; }
  }
  // The night clock has taken over (nobody is here): the tour steps aside rather than sit
  // bright on top of it. Not finished, so Home offers it again in the morning.
  if (hash().split('/')[0] === nightScreen()) { stop(false); return; }
  if (step.wait && step.wait()) { move(1); update(); return; }
  // Something else opened a screen of its own (a timer, an address): back to where this happens.
  if (step.route && !step.route.test(decodeURIComponent(hash()))) { goneFor = -1; return; }
  draw(step);
}

/** Start from the beginning (the welcome route calls this). */
export function startTutorial() {
  script = tom() ? TOM : KITCHEN;
  if (!connected()) script = [WIFI_FIRST].concat(script);
  idx = 0;
  goneFor = -1;
 
  made = {};
  if (!tom()) { dinnersAsked = 0; dinners = []; dinnerPage = 0; }
  lastTouch = Date.now();
  removeEventListener('pointerdown', touched, true);
  addEventListener('pointerdown', touched, true);
  clearInterval(tick);
  tick = setInterval(() => { if (script && !tom() && idx >= firstBeat() && connected()) { fetchDinners(); fetchOutside(); } update(); }, 200);
  update();
}

export function stop(markDone) {
  // (Whoever has just had the tour doesn't need a "new things have arrived" on top of it.)
  if (markDone) { setWelcomeDone(true); newThingsSeen(); }
  if (tom()) stopTest();
  script = null;
  clearInterval(tick);
  removeEventListener('pointerdown', touched, true);
  if (root) root.remove();
  root = null;
}
