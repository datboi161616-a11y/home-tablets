// Kitchen display · Car: the screen riding along in the car, laid out like a car's own
// screen: a dock down the left (the time, the car and internet lights, the three apps used
// most, the way back to the kitchen Home) and big app icons. Every icon opens the real app
// full screen (Maps, Spotify, Stremio…). Their sound
// goes wherever Android is playing, which is the car's stereo once it's paired.
//   #/car          the icons
//   #/car/setup    getting ready, one step at a time: internet from a phone's hotspot,
//                  pairing with the car's stereo, a last check
//   #/car/health   how the tablet is doing: memory, storage, battery, heat, internet, GPS,
//                  how often Android closed the screens today (when Maps or Spotify is slow)
// When the car's stereo connects, this screen opens by itself (car-data.js, watchCar).
import * as car from '../services/car-data.js';
import { getApps, openApp, noteOpened, byUse, canUpdateApps, updateApps } from '../services/apps.js';
import { topBar } from './ui.js';
import { esc } from './kitchen-ui.js';
import { clockTime } from '../services/display.js';

const MUSIC = ['com.spotify.music', 'com.google.android.apps.youtube.music', 'com.pandora.android', 'com.amazon.mp3', 'com.audible.application'];
const MAPS = 'com.google.android.apps.maps';
const STREMIO = 'com.stremio.one';
// The icons, in order: these first (shown even before they're installed, to fetch them), then every other allowed app.
// (the last of each: the app's own icon, for before it is installed; Android supplies the real one after)
const FIRST = [[MAPS, 'Maps', '#34A853', 'data/app-icons/maps.png'], ['com.spotify.music', 'Spotify', '#1DB954', 'data/app-icons/spotify.png'], [STREMIO, 'Stremio', '#7B5BF5', 'data/app-icons/stremio.png']];
const GLYPH = {
  gear: '<svg viewBox="0 0 64 64" width="80" height="80" aria-hidden="true"><circle cx="32" cy="32" r="11" fill="none" stroke="#FFF" stroke-width="6"/><path d="M32 6v10M32 48v10M6 32h10M48 32h10M13.600 13.600l7 7M43.400 43.400l7 7M13.600 50.400l7-7M43.400 20.600l7-7" stroke="#FFF" stroke-width="6" stroke-linecap="round"/></svg>',
  pulse: '<svg viewBox="0 0 64 64" width="80" height="80" aria-hidden="true"><path d="M6 34h12l6-14 10 28 8-20 4 6h12" fill="none" stroke="#FFF" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  grid: '<svg viewBox="0 0 48 48" width="44" height="44" aria-hidden="true"><g fill="#FFF"><rect x="4" y="4" width="11" height="11" rx="3"/><rect x="18.500" y="4" width="11" height="11" rx="3"/><rect x="33" y="4" width="11" height="11" rx="3"/><rect x="4" y="18.500" width="11" height="11" rx="3"/><rect x="18.500" y="18.500" width="11" height="11" rx="3"/><rect x="33" y="18.500" width="11" height="11" rx="3"/><rect x="4" y="33" width="11" height="11" rx="3"/><rect x="18.500" y="33" width="11" height="11" rx="3"/><rect x="33" y="33" width="11" height="11" rx="3"/></g></svg>',
};

let offData = null;
let onBack = null;
let offBehind = null;
let openCheck = 0;
let wentBehindAt = 0;
let tick = 0;
let healthTick = 0;

// The tablet app's health readout (MainActivity.health); null in a browser or an older app.
function readHealth() {
  try { const n = window.TabletNative; return n && n.health ? JSON.parse(n.health() || 'null') : null; } catch (e) { return null; }
}
const gb = (mb) => `${(mb / 1024).toFixed(1)} GB`;

export function mount(el, { args = [] } = {}) {
  let view = args[0] === 'health' ? 'health' : args[0] === 'setup' || !car.isSetUp() ? 'setup' : 'main';
  let speed = null; // the internet's answer time (s), or 'none', or null while it's being timed
  let step = 'net';          // setup: net → pair → ready
  let note = '';

  el.innerHTML = `
  <style>
    .cv{height:100%;position:relative;overflow:hidden;color:#FFFFFF;font-family:Inter,system-ui,sans-serif;padding:28px 40px 32px;display:flex;flex-direction:column;gap:16px;
      background:radial-gradient(ellipse 900px 500px at 50% 112%,#2B4A7A 0%,#12203A 55%,#0A1222 100%)}
    .cv.car{flex-direction:row;gap:24px;padding:24px;
      background:radial-gradient(ellipse 700px 600px at 12% 8%,#7A2E6E 0%,rgba(122,46,110,0) 70%),radial-gradient(ellipse 800px 700px at 92% 96%,#1F5F8B 0%,rgba(31,95,139,0) 70%),linear-gradient(135deg,#3A1F5C 0%,#1B2440 55%,#0F2B3A 100%)}
    .cv-dock{width:132px;flex:none;border-radius:36px;background:rgba(10,12,24,.55);display:flex;flex-direction:column;align-items:center;gap:16px;padding:20px 0}
    .cv-time{font:600 30px/1 Outfit,sans-serif;letter-spacing:.5px}
    .cv-lights{display:flex;gap:8px;align-items:center;font:600 13px Inter,sans-serif;color:#C9D4EA}
    .cv-lights i{width:10px;height:10px;border-radius:50%;background:#6B7690}
    .cv-lights i.ok{background:#4ADE80}
    .cv-di{width:92px;height:92px;border-radius:24px;border:0;padding:0;background:transparent;cursor:pointer;flex:none}
    .cv-di .cv-pic{width:92px;height:92px;border-radius:24px;font-size:40px}
    .cv-grow{flex:1 1 0}
    .cv-homebtn{width:92px;height:92px;border-radius:24px;border:0;background:rgba(255,255,255,.16);cursor:pointer;display:flex;align-items:center;justify-content:center}
    .cv-main{flex:1 1 0;min-width:0;display:flex;flex-direction:column;gap:12px}
    .cv-grid{flex:1 1 0;min-height:0;display:grid;grid-template-columns:repeat(4,1fr);grid-auto-rows:minmax(0,1fr);align-items:center;justify-items:center;padding:12px 8px}
    .cv-app{border:0;background:transparent;color:#FFFFFF;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:14px;padding:0;width:230px}
    .cv-app:active .cv-pic,.cv-di:active .cv-pic,.cv-homebtn:active{transform:scale(.94)}
    .cv-pic{width:168px;height:168px;border-radius:40px;display:flex;align-items:center;justify-content:center;overflow:hidden;font:700 76px Outfit,sans-serif;color:#FFFFFF;box-shadow:0 6px 16px rgba(0,0,0,.3)}
    .cv-pic img{width:100%;height:100%;display:block}
    .cv-app>span:last-child{font:600 23px/1.2 Inter,sans-serif;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .cv-app.get .cv-pic{opacity:.45}
    .cv-msg{font:600 20px Inter,sans-serif;color:#FFD9A8;min-height:26px;text-align:center}
    .cv-q{font:600 36px/1.15 Outfit,sans-serif}
    .cv-sub{font:500 21px/1.45 Inter,sans-serif;color:#B9C8E0}
    .cv-card{flex:1 1 0;min-height:0;border-radius:32px;background:rgba(255,255,255,.08);box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.1);padding:36px 48px;display:flex;flex-direction:column;gap:16px}
    .cv-nav{display:flex;gap:12px;align-items:center;margin-top:auto}
    .cv-dev{width:100%;min-height:72px;border:0;border-radius:20px;background:rgba(255,255,255,.12);color:#FFFFFF;font:600 24px Inter,sans-serif;text-align:left;padding:0 24px;cursor:pointer;display:flex;align-items:center;gap:14px}
    .cv-dev.on{background:#FFFFFF;color:#12203A}
    .cv-dev small{margin-left:auto;font:500 17px Inter,sans-serif;opacity:.7}
    .cv-line{display:flex;align-items:center;gap:14px;font:500 23px/1.3 Inter,sans-serif;min-height:56px}
    .cv-line i{width:36px;height:36px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;font:700 20px Inter,sans-serif;font-style:normal;background:#4ADE80;color:#0A1222}
    .cv-line.no i{background:#FFA94D}
    .cv-line .x-btn{margin-left:auto}
    .cv-steps{display:flex;gap:6px;margin-left:auto}
    .cv-steps span{padding:8px 14px;border-radius:999px;font:600 15px Inter,sans-serif;color:#8FA2C2}
    .cv-steps span.on{background:rgba(255,255,255,.16);color:#FFFFFF}
  </style>
  <div class="cv" data-root></div>`;
  const root = el.querySelector('[data-root]');
  const $ = (s) => el.querySelector(s);

  const musicApp = () => { const apps = getApps(); return MUSIC.map((p) => apps.find((a) => a.pkg === p)).filter(Boolean)[0] || null; };
  const say = (t) => { note = t; const m = $('[data-msg]'); if (m) m.textContent = t; };
  // An app's own icon (Android's, on a kitchen display; a saved copy until it's installed), or a coloured tile with its first letter.
  const pic = (a) => `<span class="cv-pic" style="background:${a.icon ? 'transparent' : a.color || '#4B5568'}">${a.icon ? `<img src="${esc(a.icon)}" alt="">` : a.glyph || esc(a.label.charAt(0))}</span>`;

  // ---- the Car screen: a dock and big icons -------------------------------------------
  function icons() {
    const have = getApps();
    const first = FIRST.map(([pkg, label, color, icon]) => { const a = have.find((x) => x.pkg === pkg); return a ? Object.assign({ color }, a) : { pkg, label, color, icon, get: true }; });
    const rest = have.filter((a) => !FIRST.some((f) => f[0] === a.pkg));
    return { first, rest, have };
  }
  function mainHtml() {
    const d = car.load();
    const s = car.status();
    const on = car.connected(s);
    const { first, rest, have } = icons();
    const tiles = first.map((a) => `<button class="cv-app${a.get ? ' get' : ''}" data-app="${esc(a.pkg)}"${a.get ? ' data-get' : ''}>${pic(a)}<span>${esc(a.label)}</span></button>`)
      .concat(rest.slice(0, 4).map((a) => `<button class="cv-app" data-app="${esc(a.pkg)}">${pic(a)}<span>${esc(a.label)}</span></button>`),
        [`<button class="cv-app" data-setup>${pic({ label: 'Set up', color: '#5B6478', glyph: GLYPH.gear })}<span>Set up</span></button>`,
          `<button class="cv-app" data-health>${pic({ label: 'Health', color: '#2F7D5B', glyph: GLYPH.pulse })}<span>Tablet health</span></button>`]);
    const dock = byUse(have).slice(0, 3);
    const trouble = !s.online ? 'No internet: turn on your phone’s hotspot' : !on ? `Not connected to ${d.car ? d.car.name : 'the car'} yet` : !s.gps ? 'Location is off: the map can’t follow the road' : '';
    return `<div class="cv-dock">
        <div class="cv-time" data-clock>${esc(clockTime(new Date()))}</div>
        <div class="cv-lights" title="The car, the internet"><i class="${on ? 'ok' : ''}"></i>Car<i class="${s.online ? 'ok' : ''}" style="margin-left:6px"></i>Net</div>
        ${dock.map((a) => `<button class="cv-di" data-app="${esc(a.pkg)}" aria-label="${esc(a.label)}">${pic(a)}</button>`).join('')}
        <div class="cv-grow"></div>
        <a class="cv-homebtn" href="#/home" aria-label="Back to the kitchen Home">${GLYPH.grid}</a>
      </div>
      <div class="cv-main">
        <div class="cv-grid">${tiles.join('')}</div>
        <div class="cv-msg" data-msg>${esc(note || trouble)}</div>
      </div>`;
  }

  // ---- getting ready, one step at a time -----------------------------------------------
  const STEPS = [['net', 'Internet'], ['pair', 'Your car'], ['ready', 'Ready']];
  function setupHtml() {
    const d = car.load();
    const s = car.status();
    const dots = `<div class="cv-steps">${STEPS.map(([k, n]) => `<span class="${k === step ? 'on' : ''}">${n}</span>`).join('')}</div>`;
    const back = step !== 'net' ? '<button data-prev class="x-btn glass">← Back</button>' : '';
    const next = (label = 'Next →') => `<button data-next class="x-btn accent" style="margin-left:auto">${label}</button>`;
    let body = '';
    if (!car.canDrive()) {
      body = `<div class="cv-q">Almost ready</div><div class="cv-sub">This screen is fetching an update that Car needs. It installs by itself: look again in a few hours.</div>`;
    } else if (step === 'net') {
      body = `<div class="cv-q">First, internet for the road</div>
        <div class="cv-sub">In the car, this screen gets its internet from a phone. Do this once:</div>
        <div class="cv-line"><i>1</i>On the phone, switch on <b>Hotspot</b> (in its Settings, under Network or Connections).</div>
        <div class="cv-line"><i>2</i>Here, open Wi-Fi settings and tap the phone’s name. Type the hotspot’s password.<button data-wifi class="x-btn white">Open Wi-Fi settings</button></div>
        <div class="cv-sub">After this once, this screen joins the phone by itself whenever the hotspot is on.</div>
        <div class="cv-nav">${next('I’ve done this →')}</div>`;
    } else if (step === 'pair') {
      const list = s.paired.slice().sort((a, b) => (b.audio ? 1 : 0) - (a.audio ? 1 : 0));
      body = `<div class="cv-q">${list.length ? 'Which one is your car?' : 'Now pair with your car'}</div>
        <div class="cv-sub">${s.bluetooth === 'on' || s.bluetooth === 'none' ? 'Put the car’s stereo in Bluetooth pairing mode (its “add a phone” or “add a device” choice), then open Bluetooth settings here and tap the car’s name.' : 'Bluetooth is switched off on this screen. Switch it on in Bluetooth settings first.'}</div>
        <div class="cv-line" style="min-height:0"><button data-bt class="x-btn white" style="margin-left:0">Open Bluetooth settings</button></div>
        <div style="display:flex;flex-direction:column;gap:8px;overflow-y:auto;min-height:0">
          ${list.map((p) => `<button class="cv-dev${d.car && d.car.address === p.address ? ' on' : ''}" data-dev="${esc(p.address)}">${esc(p.name)}<small>${s.playing.some((x) => x.address === p.address) ? 'connected now' : p.audio ? 'paired' : 'paired · not a stereo'}</small></button>`).join('')}
        </div>
        <div class="cv-sub">A car plays from one device at a time: when you want the music from this screen, switch Bluetooth off on your phone.</div>
        <div class="cv-nav">${back}${d.car ? next() : ''}</div>`;
    } else {
      const m = musicApp();
      const line = (ok, yes, no, fix) => `<div class="cv-line${ok ? '' : ' no'}"><i>${ok ? '✓' : '!'}</i>${ok ? yes : no}${ok ? '' : fix || ''}</div>`;
      body = `<div class="cv-q">${d.car && s.maps && m ? 'You’re ready' : 'Nearly there'}</div>
        ${line(!!d.car, `Your car: ${esc(d.car ? d.car.name : '')}`, 'No car chosen yet', '<button data-step="pair" class="x-btn white sm">Choose it</button>')}
        ${line(getApps().some((a) => a.pkg === MAPS), 'Maps is here for directions', 'Maps isn’t on this screen', canUpdateApps() ? `<button data-store="${MAPS}" class="x-btn white sm">Get Maps</button>` : '')}
        ${line(!!m, `${esc(m ? m.label : '')} is here for music`, 'No music app yet', canUpdateApps() ? '<button data-store="com.spotify.music" class="x-btn white sm">Get Spotify</button>' : '')}
        ${line(s.gps, 'The map can follow the road', 'Location is switched off on this screen')}
        <div class="cv-sub">Next time the car is on, this screen connects to it and opens Car by itself.</div>
        <div class="cv-nav">${back}<button data-done class="x-btn accent" style="margin-left:auto">Done</button></div>`;
    }
    return `${topBar({ title: 'Getting ready for the car', tone: 'dark', right: dots })}<div class="cv-card">${body}</div>`;
  }

  // ---- how the tablet is doing -------------------------------------------------------
  // Everything that makes Maps or Spotify slow on this tablet, in one place, so it can be
  // read off instead of guessed: it has 2 GB of memory and a phone's hotspot for internet.
  function healthHtml() {
    const h = readHealth();
    const line = (ok, text, why) => `<div class="cv-line${ok ? '' : ' no'}"><i>${ok ? '✓' : '!'}</i><span>${text}${!ok && why ? `<br><small style="opacity:.75;font-size:18px">${why}</small>` : ''}</span></div>`;
    let body;
    if (!h) {
      body = `<div class="cv-sub">${car.isPreview() ? '(On a kitchen display, the tablet’s memory, storage, battery and internet show here.)' : 'This screen’s app is too old to show this: it updates itself at night on home Wi-Fi.'}</div>`;
    } else {
      const net = !h.online ? 'No internet' : h.metered ? 'Internet from a hotspot (metered)' : h.wifi ? 'Internet on Wi-Fi' : 'Internet';
      const answer = speed === null ? 'timing…' : speed === 'none' ? 'the site doesn’t answer' : `the site answers in ${Math.max(0.1, speed).toFixed(1)} s`;
      body = [
        line(true, `App ${h.app} · Android ${h.android} · up ${h.upHours} h`),
        line(!h.memLow && h.memFreeMb > 350, `Memory: ${h.memFreeMb} MB free of ${gb(h.memTotalMb)}`,
          'Short of memory: Android closes apps in the background to make room, and they start over (slowly) when you go back. Fewer apps open at once helps.'),
        line(h.closedToday < 3, `Android closed these screens ${h.closedToday} time${h.closedToday === 1 ? '' : 's'} today`,
          'Each time, they start over when you come back. A sign that memory runs short with Maps and music open.'),
        line(h.storageFreeMb > 2048, `Storage: ${gb(h.storageFreeMb)} free of ${gb(h.storageTotalMb)}`,
          'Nearly full: apps slow down and can’t save maps or music for offline. Remove apps or downloads you don’t use.'),
        line(!h.batterySaver && (h.charging || h.battery >= 30), `Battery: ${h.battery}%${h.charging ? ', charging' : ', not charging'}${h.batterySaver ? ', Battery Saver on' : ''}`,
          h.batterySaver ? 'Battery Saver slows the tablet down and can make the map lag behind the car.' : 'Not charging: check the car charger and cable (this tablet takes up to 10 W).'),
        line(h.heat < 2, h.heat >= 2 ? 'The tablet is hot' : 'Temperature: fine', 'It slows itself down to cool off. Keep it out of the sun and away from the heater vents.'),
        line(h.online && speed !== 'none' && (speed === null || speed < 2.5), `${net}: ${answer}`,
          !h.online ? 'Turn on the phone’s hotspot.' : 'Slow internet: Maps and music take a long time to load. Save maps and playlists for offline at home.'),
        line(h.gps !== false, h.gps === false ? 'Location is off' : 'Location is on: the map can follow the car', 'Switch Location on in Android settings, or the map can’t follow the road.'),
      ].join('');
    }
    return `${topBar({ title: 'Tablet health', tone: 'dark', right: '<button data-main class="x-btn glass">← Car</button>' })}<div class="cv-card" style="overflow-y:auto;gap:6px">${body}</div>`;
  }

  async function timeInternet() {
    speed = null;
    const t0 = performance.now();
    try {
      const r = await fetch(`./version.json?health=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
      await r.text();
      speed = (performance.now() - t0) / 1000;
    } catch (e) { speed = 'none'; }
    if (view === 'health' && el.isConnected) render();
  }

  function render() {
    root.className = view === 'main' ? 'cv car' : 'cv';
    root.innerHTML = view === 'setup' ? setupHtml() : view === 'health' ? healthHtml() : mainHtml();
    clearInterval(healthTick);
    // (Memory and battery change by the second: read again while it's showing.)
    if (view === 'health') healthTick = setInterval(() => { if (el.isConnected && !document.hidden) render(); }, 5000);
  }
  el.addEventListener('click', (e) => {
    const t = e.target instanceof Element ? e.target.closest('button') : null;
    if (!t) return;
    const d = t.dataset;
    note = '';
    if ('app' in d) {
      const label = t.getAttribute('aria-label') || t.lastElementChild.textContent.trim();
      if ('get' in d) { if (canUpdateApps()) updateApps(d.app); else say(car.isPreview() ? `(On a kitchen display, the Play Store opens to get ${label}.)` : `${label} isn’t on this screen yet.`); return; }
      if (!openApp(d.app)) { say(car.isPreview() ? `(On a kitchen display, ${label} opens.)` : `${label} couldn’t open.`); return; }
      // Android says "opened" as soon as it has asked for the app. If this screen is still in
      // front a while later (it never went behind anything), the app didn't come up.
      const askedAt = Date.now();
      clearTimeout(openCheck);
      openCheck = setTimeout(() => {
        if (!el.isConnected) return;
        if (wentBehindAt >= askedAt) noteOpened(d.app); else say(`${label} didn’t open. Try again, or look in Set up.`);
      }, 7000);
      return;
    }
    if ('setup' in d) { view = 'setup'; step = 'net'; }
    else if ('health' in d) { view = 'health'; history.replaceState(null, '', '#/car/health'); timeInternet(); }
    else if ('main' in d) { view = 'main'; history.replaceState(null, '', '#/car'); }
    // ---- setup
    else if ('wifi' in d) { car.wifiSettings(); return; } else if ('bt' in d) { car.bluetoothSettings(); return; } else if ('store' in d) { updateApps(d.store); return; }
    else if ('dev' in d) { const p = car.status().paired.filter((x) => x.address === d.dev)[0]; if (p) car.setCar(p); step = 'ready'; }
    else if ('next' in d) { step = STEPS[Math.min(STEPS.length - 1, STEPS.findIndex((x) => x[0] === step) + 1)][0]; }
    else if ('prev' in d) step = STEPS[Math.max(0, STEPS.findIndex((x) => x[0] === step) - 1)][0];
    else if ('step' in d) step = d.step;
    else if ('done' in d) { if (!car.isSetUp()) { step = 'pair'; } else { view = 'main'; history.replaceState(null, '', '#/car'); } } else return;
    render();
  });

  // Did this screen go behind another app? (When: to tell an app that opened from one that didn't.)
  const behind = () => { if (document.hidden || !document.hasFocus()) wentBehindAt = Date.now(); };
  if (offBehind) offBehind();
  document.addEventListener('visibilitychange', behind);
  window.addEventListener('blur', behind);
  window.addEventListener('pagehide', behind);
  offBehind = () => { document.removeEventListener('visibilitychange', behind); window.removeEventListener('blur', behind); window.removeEventListener('pagehide', behind); };

  // The car connecting or dropping, a device paired, coming back from Android's settings:
  // draw what's true now.
  const fresh = () => { if (el.isConnected) render(); };
  if (offData) offData();
  offData = car.onChanged(fresh);
  if (onBack) document.removeEventListener('visibilitychange', onBack);
  onBack = () => { if (!document.hidden) fresh(); };
  document.addEventListener('visibilitychange', onBack);
  clearInterval(tick);
  tick = setInterval(() => { const c = $('[data-clock]'); const now = clockTime(new Date()); if (c && c.textContent !== now) c.textContent = now; }, 5000);
  render();
  if (view === 'health') timeInternet();
}

export function unmount() {
  clearInterval(tick);
  clearInterval(healthTick);
  clearTimeout(openCheck);
  if (offBehind) { offBehind(); offBehind = null; }
  if (offData) { offData(); offData = null; }
  if (onBack) { document.removeEventListener('visibilitychange', onBack); onBack = null; }
}
