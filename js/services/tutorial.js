// First-start tour, on the REAL screens. It is not a list of features to click through (the
// first one was, and people were bored by it): on the kitchen screens the person DOES
// something and it becomes theirs. Their photo fills the screen, tonight's dinner is one they
// picked, the extras are the ones they chose. On Tom's deck each stop is something happening
// at that moment: the plane overhead, his sky, the next launch, the deck going red.
//
// A beat is one of:
//   { route: /regex/, go: 'route' | fn, say: () => ({ eye, title, line }) }   words in
//       the panel under the real screen, which is shown smaller, in a frame, so that what can be
//       tapped (one big coloured button) is never mixed up with what is being shown. Asked again five times a second, so they can be live.
//   { stage: () => html, ready: fn }   a full-screen page of the tour's own (data-tu buttons).
// Nothing here fades or slides in. The kitchen screens hold every animation at its first frame
// (app.js, "Nothing moves while nobody is looking"), so what faded in from invisible stayed
// invisible on a real screen: the words and whole pages of this tour, with only its buttons
// left floating over the screens (December 2026). tools/sim/tap-test.mjs plays the tour for that.
// and may have: go (the screen to be on), next: 'button text' (null = no button), wait: fn ->
// true when done by itself, quiet: the button is only a way past (the thing to do is on the
// screen: `spot` [left, top, width, height] draws a frame around it), skipIf: fn -> true to leave the beat out, leave: fn.
import { profile, settings } from '../config.js';
import { setWelcomeDone } from './welcome-state.js';
import { householdName } from './family.js';
import { getPhotos, uploadUrl } from './tablet-photos.js';
import { mealRecipes, loadWebRecipe, keepWebRecipe, entryOf } from './web-recipes.js';
import { addToPlan, removeFromPlan, dayKey } from './meal-plan.js';
import { getLocation } from './location.js';
import { getForecast, advice, deg } from './forecast-data.js';
import { EXTRAS, pickExtras } from './extras.js';
import { startTest, stopTest } from './skyalert.js';

let script = null, idx = 0, root = null, tick = null, goneFor = -1;
let watching = null; // (see startTutorial)
let movedAt = 0;     // when the tour last changed step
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
const threeDinners = () => [0, 1, 2].map((i) => dinners[(dinnerPage * 3 + i) % dinners.length]).filter((r, i, all) => r && all.indexOf(r) === i);
const late = () => new Date().getHours() >= 20; // dinner is over: it is for tomorrow
function pickDinner(id) {
  const r = dinners.find((x) => x.id === id);
  if (!r) return;
  const d = new Date();
  if (late()) d.setDate(d.getDate() + 1);
  if (made.dish && made.dish.id !== r.id) removeFromPlan(dayKey(d), made.dish.id, 'dinner'); // (went Back and chose another)
  made.dish = r;
  addToPlan(dayKey(d), r.id, 'dinner');
  loadWebRecipe(r.id).then((full) => { if (full) keepWebRecipe(entryOf(full)); }).catch(() => { /* its page asks again */ });
}

let outside = null, outsideAsked = false, outsideFailed = false; // { place, f }: the weather where this screen is
function fetchOutside() {
  if (outsideAsked) return;
  outsideAsked = true;
  getLocation().then((loc) => getForecast(loc).then((f) => { outside = { place: loc.town || '', f }; })).catch(() => { outsideFailed = true; /* the beat is left out */ });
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
  { route: /^addphotos/, go: 'addphotos', next: 'Skip this step', quiet: true, spot: [40, 108, 480, 666],
    skipIf: () => !uploadUrl(), enter: () => { const p = newestPhoto(); photoBefore = p ? p.id : null; made.photo = null; },
    wait: arrived,
    say: () => ({ eye: 'First, your photos', title: 'Send it a picture you love', line: 'Point your phone’s camera at the code in the frame, and choose one. Then look up here.' }) },
  { skipIf: () => !made.photo, next: 'I love it',
    stage: () => `<div class="tu-photo" style="background-image:url('${encodeURI(made.photo.src)}')"></div><div class="tu-panel"></div>
      ${words({ eye: made.photo.name ? `From ${esc(made.photo.name)}` : 'Just now, from your phone', title: 'That’s your kitchen now', line: 'Send as many as you like, whenever you like. They take turns all day.' })}` },
  { skipIf: () => !dinners.length && !dinnersComing(), wait: () => !dinners.length && !dinnersComing(), next: null, more: true,
    stage: () => `<div class="tu-solid"></div><div class="tu-ask"><div class="tu-eye">${late() ? 'Tomorrow night' : 'Tonight'}</div><div class="tu-big">Tap the one that sounds good</div></div>
      <div class="tu-dishes">${dinnersComing() ? '<div class="tu-line">Finding something good…</div>' : threeDinners().map((r) => `<button class="tu-dish" data-tu="dish" data-id="${esc(r.id)}" style="background-image:url('${encodeURI(r.pic.src)}')"><span>${esc(r.title)}${r.minutes ? `<i>${r.minutes} min</i>` : ''}<b>Make this</b></span></button>`).join('')}</div>` },
  { route: /^dish\//, go: () => `dish/${made.dish.id}`, skipIf: () => !made.dish, next: 'Yum. What else?',
    say: () => ({ eye: 'Dinner is decided', title: `It’s on for ${late() ? 'tomorrow' : 'tonight'}`, line: 'It walks you through every step, times it, and sends the shopping list to your phone.' }) },
  { route: /^forecast/, go: 'forecast', next: 'Handy', skipIf: () => !outside && (outsideFailed || !connected()),
    say: () => {
      // (The headline is one row: the advice's last sentence starts the line below instead.)
      const a = outside && advice(outside.f), cut = a ? a.lastIndexOf('. ') : -1;
      return { eye: outside && outside.place ? `${esc(outside.place)}, right now` : 'Before you head out',
        title: a ? esc(cut < 0 ? a : a.slice(0, cut + 1)) : 'Do I need a jacket?', line: `${cut < 0 ? '' : `${esc(a.slice(cut + 2))} `}${outside && outside.f.temp != null ? `${deg(outside.f.temp)} out there. ` : ''}Just look over on your way to the door.` };
    } },
  { next: () => ((made.picks || []).length ? `Add ${made.picks.length === 1 ? 'it' : `these ${made.picks.length}`}` : 'None of these'),
    leave: () => pickExtras(made.picks || []),
    stage: () => `<div class="tu-solid"></div><div class="tu-ask"><div class="tu-eye">Made for you</div><div class="tu-big">Tap everything you’d use</div></div>
      <div class="tu-picks">${EXTRAS.filter((x) => WHY[x.id]).map((x) => { const on = (made.picks || []).indexOf(x.id) >= 0;
    return `<button class="tu-pick${on ? ' on' : ''}" data-tu="pick" data-id="${x.id}" style="background:${x.bg};color:${x.ink}"><b>${esc(x.name)}</b><span style="color:${x.soft}">${WHY[x.id]}</span><i>${on ? '✓' : '+'}</i></button>`; }).join('')}</div>` },
  { route: /^home/, go: 'home', next: 'Start using it', last: true,
    say: () => {
      const did = [made.photo && 'your photo is up', made.dish && 'dinner is picked', (made.picks || []).length && 'your apps are in the Menu'].filter(Boolean);
      const list = did.length > 1 ? `${did.slice(0, -1).join(', ')} and ${did[did.length - 1]}` : did[0] || '';
      return { eye: 'All set', title: `It’s yours${who() && householdName().length <= 30 ? `, ${who()}` : ''}`,
        line: `${list ? `${list.charAt(0).toUpperCase()}${list.slice(1)}. ` : ''}Touch the screen any time and the buttons appear.` };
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
        line: `${live && /→/.test(route) ? `${esc(route)}. ` : ''}Hear one go over? Look here. Every new kind goes in your log.` };
    } },
  { route: /^dome/, go: 'dome', next: 'Keep going',
    say: () => {
      const name = textOf('[data-big]'), where = textOf('[data-where]');
      return { eye: 'Your sky, this minute', title: name ? `${esc(calm(name))}: ${esc(where.toLowerCase())}` : 'The sky above you',
        line: 'Every star and planet where it really is from your window. It turns as the night does.' };
    } },
  { route: /^missions/, go: 'missions', next: 'Next',
    say: () => {
      const count = textOf('[data-l-count]'), name = textOf('[data-l-name]'), live = /\d:\d/.test(count) && !/EXAMPLE/.test(textOf('[data-l-label]'));
      return { eye: 'Somewhere on Earth, a rocket is ready', title: live ? `Liftoff in ${esc(count)}` : 'The next launch, to the second', line: live ? `${esc(calm(name))}. The clock runs all the way to zero.` : 'A real countdown to every launch.' };
    } },
  { route: /^deepimage/, go: 'deepimage', next: 'One more thing',
    say: () => ({ eye: 'From NASA, new every day', title: (textOf('[data-title]').length <= 34 && esc(textOf('[data-title]'))) || 'Today’s picture of the universe', line: 'There’s a different one waiting every morning.' }) },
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
  stage: () => page(profile === 'tom' ? 'First, the Wi-Fi' : 'First, let’s get it on your <span style="white-space:nowrap">Wi-Fi</span>',
    `${profile === 'tom' ? 'The planes overhead, the rockets and each day’s picture all arrive over it.' : 'The weather, dinner ideas and photos from your phone won’t work without it.'} ${canOpenWifi() ? 'Tap the button and pick your Wi-Fi.' : 'Hold the top-left corner of the screen for 5 seconds and choose Wi-Fi settings.'} The rest starts by itself the moment it is connected.`),
};

// ---------------- Drawing ----------------
const tom = () => profile === 'tom';
// Where the real screen is shown while the tour talks about it: smaller, above the panel.
const SHOW = { k: 0.72, left: 179, top: 16 };
const words = ({ eye, title, line, swipe }) => `<div class="tu-words"><div class="tu-eye">${eye}</div><div class="tu-title">${title}</div><div class="tu-line">${line}</div>${swipe ? '<div class="tu-swipe"><i></i></div>' : ''}</div>`;
const page = (title, line) => `<div class="tu-veil"></div><div class="tu-page"><div class="tu-huge">${title}</div><div class="tu-line">${line}</div></div>`;
function styles() {
  const t = tom();
  const head = t ? 'Oxanium,sans-serif' : 'Outfit,sans-serif';
  const hot = t ? '#FFB547' : '#FF9466';
  const quiet = t ? '#16233D' : '#2B3154'; // the smaller buttons: solid, so they show on a photo as on the dark
  return `
  .tu{position:absolute;top:0;left:0;width:1280px;height:800px;z-index:50;overflow:hidden;color:#fff;font-family:${t ? 'Oxanium,sans-serif' : 'Inter,sans-serif'}}
  .tu>div{position:absolute;top:0;left:0;width:1280px;height:800px}
  .tu-veil,.tu-solid{position:absolute;top:0;left:0;width:1280px;height:800px;background:${t ? '#04060C' : 'linear-gradient(150deg,#1B2036,#2E1D26)'}}
  .tu-photo{position:absolute;top:0;left:0;width:1280px;height:608px;background:#0B0E18 center/cover no-repeat}
  .tu-panel{position:absolute;left:0;top:608px;width:1280px;height:192px;background:${t ? '#0B1322' : '#232842'}}
  .tu-frame{position:absolute;left:${SHOW.left - 4}px;top:${SHOW.top - 4}px;width:${1280 * SHOW.k}px;height:${800 * SHOW.k}px;border:4px solid rgba(255,255,255,.30);border-radius:18px;box-sizing:content-box}
  .tu-spot{position:absolute;border:7px solid ${hot};border-radius:26px;box-sizing:border-box}
  .tu-words{position:absolute;left:64px;top:622px;width:760px}
  .tu-eye{font-size:18px;font-weight:600;letter-spacing:${t ? '3px' : '.5px'};${t ? 'text-transform:uppercase;' : ''}color:${hot}}
  .tu-title{font:500 38px/1.12 ${head};margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .tu-line{font-size:21px;line-height:1.35;margin-top:7px;color:rgba(255,255,255,.88)}
  .tu-page{position:absolute;left:120px;top:210px;width:980px;max-height:328px;display:flex;flex-direction:column;justify-content:flex-end}
  .tu-huge{font:${t ? 500 : 300} 84px/1.04 ${head};letter-spacing:-1px}
  .tu-page .tu-line{font-size:27px;margin-top:24px;max-width:820px}
  .tu-ask{position:absolute;left:64px;top:94px}
  .tu-big{font:500 50px/1.1 ${head};margin-top:6px}
  .tu-dishes{position:absolute;left:64px;top:200px;width:1152px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-gap:24px}
  .tu-dish{position:relative;height:430px;border:0;border-radius:28px;background:#2B2F45 center/cover no-repeat;overflow:hidden;padding:0;cursor:pointer}
  .tu-dish span{position:absolute;left:0;right:0;bottom:0;padding:70px 24px 22px;text-align:left;font:500 27px/1.2 ${head};color:#fff;background:linear-gradient(rgba(6,8,16,0),rgba(6,8,16,.88) 60%)}
  .tu-dish i{display:block;font:500 18px Inter,sans-serif;color:rgba(255,255,255,.82);margin-top:6px}
  .tu-dish b{display:block;margin-top:16px;height:60px;border-radius:30px;font:600 21px/60px Inter,sans-serif;text-align:center;background:${hot};color:#1D1420}
  .tu-picks{position:absolute;left:64px;top:200px;width:1152px;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));grid-gap:20px}
  .tu-pick{position:relative;height:205px;border:0;border-radius:26px;padding:24px;text-align:left;cursor:pointer;display:flex;flex-direction:column;justify-content:flex-end}
  .tu-pick b{font:500 27px/1.15 ${head}}
  .tu-pick span{font-size:18px;line-height:1.3;margin-top:6px}
  .tu-pick i{position:absolute;right:18px;top:18px;width:46px;height:46px;border-radius:23px;font:500 28px/46px Outfit,sans-serif;text-align:center;background:${hot};color:#1D1420}
  .tu-pick.on{box-shadow:0 0 0 5px #fff}
  .tu-pick.on i{background:#fff;color:#1D2430}
  .tu .tu-acts{top:auto;left:auto;right:64px;bottom:58px;width:auto;height:auto;display:flex;flex-direction:row-reverse;align-items:center}
  .tu .tu-acts.page{right:auto;left:120px;bottom:150px;flex-direction:row}
  .tu-btn{min-width:240px;min-height:88px;padding:0 38px;border:0;border-radius:${t ? '8px' : '44px'};font:700 26px ${t ? head : 'Inter,sans-serif'};cursor:pointer;background:${hot};color:#1D1420;white-space:nowrap}
  .tu-btn.quiet{min-width:0;min-height:68px;background:${quiet};box-shadow:inset 0 0 0 2px rgba(255,255,255,.6);color:#fff;font-size:20px;font-weight:600;padding:0 30px;margin:0 16px}
  .tu-end{position:absolute;top:24px;width:140px;min-height:64px;border:0;border-radius:${t ? '8px' : '32px'};background:${quiet};box-shadow:inset 0 0 0 2px rgba(255,255,255,.6);color:#fff;font:600 19px ${t ? head : 'Inter,sans-serif'};cursor:pointer}
  .tu .tu-sides{height:0}
  .tu .tu-bars{left:64px;top:782px;width:1152px;height:5px;display:flex}
  .tu-bars span{flex:1;height:5px;border-radius:3px;margin-right:8px;background:rgba(160,165,180,.42)}
  .tu-bars span.on{background:${t ? '#FFB547' : '#E2674A'}}
  .tu-swipe{position:absolute;left:431px;top:-300px;width:290px;height:44px}
  .tu-swipe i{position:absolute;right:0;width:44px;height:44px;border-radius:22px;background:rgba(255,181,71,.9);animation:tu-swipe 2.2s ease-in-out infinite}
  @keyframes tu-swipe{0%{opacity:.4;transform:translate3d(0,0,0)}20%{opacity:1}70%{opacity:1;transform:translate3d(-230px,0,0)}100%{opacity:.4;transform:translate3d(-230px,0,0)}}
  #screen.x-still .tu-swipe{display:none}
  @media (prefers-reduced-motion:reduce){.tu-swipe i{animation:none}}`;
}

let drawnBody = '', drawnWords = '', drawnActs = '', drawnIdx = -1;
// The screens themselves are put away and rebuilt as the tour goes: this rule outlives them.
function shrink(on) {
  const screen = document.getElementById('screen');
  if (!screen) return;
  if (on && !document.getElementById('tu-show')) {
    const st = document.createElement('style');
    st.id = 'tu-show';
    st.textContent = `#screen.touring{background:${tom() ? '#04060C' : '#151827'}}#screen.touring>div:first-child{transform:translate(${SHOW.left}px,${SHOW.top}px) scale(${SHOW.k});transform-origin:0 0;border-radius:20px;overflow:hidden}#screen.touring>[data-notice],#screen.touring>[data-spotted]{display:none!important}`;
    document.head.appendChild(st);
  }
  screen.classList.toggle('touring', on);
}
function ensureRoot() {
  const screen = document.getElementById('screen');
  if (!screen) return null;
  if (!root || !root.isConnected) {
    root = document.createElement('div');
    root.className = 'tu';
    root.innerHTML = `${tom() ? '<link rel="stylesheet" crossorigin href="https://fonts.googleapis.com/css2?family=Oxanium:wght@300;500;700&family=JetBrains+Mono:wght@400;600&display=swap">' : ''}<style>${styles()}</style><div data-tu-body></div><div class="tu-bars" data-tu-bars></div><div class="tu-acts" data-tu-acts></div><div class="tu-sides" data-tu-sides></div>`;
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
  shrink(!step.stage);
  if (drawnIdx !== idx) { drawnIdx = idx; movedAt = Date.now(); } // (a tap counts again 0.7 s after the step is up)
  const key = `${idx}|${step.stage ? 'stage' : 'words'}`;
  if (step.stage) {
    const html = step.stage();
    if (drawnWords !== key + html) {
      part('body').innerHTML = `<div>${html}</div>`;
      drawnBody = key; drawnWords = key + html;
    }
  } else {
    const html = words(step.say());
    if (drawnBody !== key) { const p = step.spot;
      part('body').innerHTML = `<div class="tu-frame"></div>${p ? `<div class="tu-spot" style="left:${SHOW.left + p[0] * SHOW.k - 8}px;top:${SHOW.top + p[1] * SHOW.k - 8}px;width:${p[2] * SHOW.k + 16}px;height:${p[3] * SHOW.k + 8}px"></div>` : ''}<div class="tu-panel"></div><div data-tu-words></div>`; drawnBody = key; drawnWords = ''; }
    if (drawnWords !== html) { part('words').innerHTML = html; drawnWords = html; }
  }
  const next = typeof step.next === 'function' ? step.next() : step.next;
  const first = idx === firstBeat();
  const acts = `${step.wifi && canOpenWifi() ? '<button class="tu-btn" data-tu="wifi">Wi-Fi settings</button>' : ''}
    ${next ? `<button class="tu-btn${step.quiet || (step.stage && next === 'None of these') ? ' quiet' : ''}" data-tu="${step.last ? 'done' : 'next'}">${next}${step.quiet || next === 'None of these' ? '' : ' →'}</button>` : ''}
    ${step.more ? `<button class="tu-btn quiet" data-tu="next">Not tonight</button>${dinners.length > 3 ? '<button class="tu-btn quiet" data-tu="more">Show me others</button>' : ''}` : ''}
    ${first && !step.wifi ? '<button class="tu-btn quiet" data-tu="end">Not now</button>' : ''}`;
  // Leaving and going back sit out at the top corners, away from the one button that goes on.
  const sides = `${idx > firstBeat() + 1 ? '<button class="tu-end" style="left:24px" data-tu="back">← Back</button>' : ''}
    ${first || step.wifi || step.last ? '' : '<button class="tu-end" style="right:24px" data-tu="end">Skip tour</button>'}`;
  if (acts !== drawnActs) {
    drawnActs = acts;
    part('acts').className = `tu-acts${first || step.wifi ? ' page' : ''}`;
    part('acts').innerHTML = acts;
    part('sides').innerHTML = sides;
    part('bars').innerHTML = first || step.wifi ? '' : script.slice(firstBeat() + 1).map((_, i) => `<span${i < idx - firstBeat() ? ' class="on"' : ''}></span>`).join('');
  }
}
const firstBeat = () => (script[0].wifi ? 1 : 0);

function onClick(e) {
  const b = e.target.closest('[data-tu]');
  if (!b) return;
  const a = b.dataset.tu;
  // These screens take a third of a second to answer a tap, so people tap again: the next
  // step's button is already under the finger then, and must not be pressed by that tap.
  if ((a === 'dish' || a === 'next' || a === 'back' || a === 'done') && Date.now() - movedAt < 700) return;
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
  movedAt = Date.now();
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
  drawnIdx = -1;
  goneFor = -1;
 
  made = {};
  if (!tom()) { dinnersAsked = 0; dinners = []; dinnerPage = 0; }
  lastTouch = Date.now();
  removeEventListener('pointerdown', touched, true);
  addEventListener('pointerdown', touched, true);
  if (watching) watching.disconnect();
  // Every change of screen empties #screen, the tour with it: put it back before the next
  // picture is drawn, not at the next look (the bare screen and its live buttons showed between).
  watching = new MutationObserver(() => { if (script && root && !root.isConnected) update(); });
  watching.observe(document.getElementById('screen'), { childList: true });
  clearInterval(tick);
  tick = setInterval(() => { if (script && !tom() && idx >= firstBeat() && connected()) { fetchDinners(); fetchOutside(); } update(); }, 200);
  update();
}

export function stop(markDone) {
  if (markDone) setWelcomeDone(true);
  if (tom()) stopTest();
  script = null;
  if (watching) { watching.disconnect(); watching = null; }
  clearInterval(tick);
  removeEventListener('pointerdown', touched, true);
  if (root) root.remove();
  root = null;
  shrink(false);
}
