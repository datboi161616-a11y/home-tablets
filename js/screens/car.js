// Kitchen display · Car: the screen riding along in the car.
//   #/car          three big buttons (Where to? / music / Take me home) and saved places
//   #/car/setup    getting ready, one step at a time: internet from a phone's hotspot,
//                  pairing with the car's stereo, the home address, a last check
// The music and the map are the real apps (Spotify, Maps), opened from here; their sound
// goes wherever Android is playing, which is the car's stereo once it's paired. When the
// car's stereo connects, this screen opens by itself (car-data.js, watchCar).
import * as car from '../services/car-data.js';
import { getApps, openApp, noteOpened, canUpdateApps, updateApps } from '../services/apps.js';
import { topBar } from './ui.js';
import { esc } from './kitchen-ui.js';
import { keyFields } from './keyboard.js';

const MUSIC = ['com.spotify.music', 'com.google.android.apps.youtube.music', 'com.pandora.android', 'com.amazon.mp3', 'com.audible.application'];
const PLACE_NAMES = ['Work', 'Mom & Dad’s', 'The store', 'The gym', 'School', 'Church'];
const ICON = {
  pin: '<svg viewBox="0 0 64 64" width="96" height="96" aria-hidden="true"><path d="M32 6c-11 0-20 8.6-20 19.6C12 40 32 58 32 58s20-18 20-32.4C52 14.600 43 6 32 6z" fill="#FF7A59"/><circle cx="32" cy="26" r="8" fill="#FFF"/></svg>',
  note: '<svg viewBox="0 0 64 64" width="96" height="96" aria-hidden="true"><circle cx="32" cy="32" r="28" fill="#1DB954"/><path d="M27 44V22l18-4v20" stroke="#FFF" stroke-width="4" fill="none" stroke-linejoin="round" stroke-linecap="round"/><circle cx="23" cy="44" r="5" fill="#FFF"/><circle cx="41" cy="38" r="5" fill="#FFF"/></svg>',
  home: '<svg viewBox="0 0 64 64" width="96" height="96" aria-hidden="true"><path d="M8 30L32 9l24 21" stroke="#FFD27A" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M15 30v24h34V30" fill="#FFD27A"/><rect x="27" y="38" width="10" height="16" rx="2" fill="#12203A"/></svg>',
};

let stopKeys = null;
let offData = null;
let onBack = null;

export function mount(el, { args = [] } = {}) {
  let view = args[0] === 'setup' || !car.isSetUp() ? 'setup' : 'main';
  let step = 'net';          // setup: net → pair → home → ready
  let sheet = null;          // main: { kind: 'where' | 'place' | 'home', name?, step? }
  let note = '';

  el.innerHTML = `
  <style>
    .cv{height:100%;position:relative;overflow:hidden;color:#FFFFFF;font-family:Inter,system-ui,sans-serif;padding:28px 40px 32px;display:flex;flex-direction:column;gap:16px;
      background:radial-gradient(ellipse 900px 500px at 50% 112%,#2B4A7A 0%,#12203A 55%,#0A1222 100%)}
    .cv-pills{display:flex;gap:10px;flex-wrap:wrap}
    .cv-pill{min-height:44px;padding:0 18px;border-radius:999px;background:rgba(255,255,255,.1);font:600 18px Inter,sans-serif;display:inline-flex;align-items:center;gap:10px;color:#DCE6F5}
    .cv-pill i{width:12px;height:12px;border-radius:50%;background:#7C8AA3;flex:none}
    .cv-pill.ok i{background:#4ADE80}
    .cv-pill.bad{color:#FFD9A8}
    .cv-pill.bad i{background:#FFA94D}
    .cv-tiles{flex:1 1 0;min-height:0;display:grid;grid-template-columns:1fr 1fr 1fr;gap:20px}
    .cv-tile{border:0;border-radius:36px;background:rgba(255,255,255,.1);box-shadow:inset 0 0 0 2px rgba(255,255,255,.12);color:#FFFFFF;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:20px;min-width:0}
    .cv-tile:active,.cv-chip:active{transform:scale(.97)}
    .cv-tile b{font:600 40px/1.1 Outfit,sans-serif}
    .cv-tile span{font:500 20px/1.3 Inter,sans-serif;color:#B9C8E0;text-align:center;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .cv-tile img{width:96px;height:96px;border-radius:24px}
    .cv-row{display:flex;gap:10px;flex-wrap:wrap;align-items:center;min-height:64px}
    .cv-chip{min-height:64px;padding:0 26px;border-radius:999px;border:0;background:rgba(255,255,255,.14);color:#FFFFFF;font:600 22px Inter,sans-serif;cursor:pointer}
    .cv-chip.add{background:transparent;box-shadow:inset 0 0 0 2px rgba(255,255,255,.3);color:#DCE6F5}
    .cv-chip.on{background:#FFFFFF;color:#12203A}
    .cv-msg{font:600 19px Inter,sans-serif;color:#FFD9A8;min-height:24px}
    .cv-shade{position:absolute;left:0;top:0;width:100%;height:100%;background:rgba(5,10,20,.72);display:flex;align-items:flex-start;justify-content:center;padding-top:60px;z-index:5}
    .cv-sheet{width:860px;border-radius:32px;background:#16243F;box-shadow:0 20px 60px rgba(0,0,0,.5);padding:28px;display:flex;flex-direction:column;gap:16px}
    .cv-q{font:600 36px/1.15 Outfit,sans-serif}
    .cv-sub{font:500 21px/1.45 Inter,sans-serif;color:#B9C8E0}
    .cv-in{width:100%;min-height:68px;border-radius:18px;border:2px solid transparent;background:#FFFFFF;padding:0 20px;font:500 24px Inter,sans-serif;color:#12203A}
    .cv-in.kb-on{border-color:#FF7A59}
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
    .cv.kb-typing .cv-hide{display:none}
    .cv.kb-typing .cv-shade{padding-top:16px}
  </style>
  <div class="cv" data-root></div>`;
  const root = el.querySelector('[data-root]');
  const $ = (s) => el.querySelector(s);
  if (stopKeys) stopKeys();
  stopKeys = keyFields(el, { room: root, look: { panel: '#0E1830', go: '#FF7A59', goInk: '#FFFFFF' } });

  const musicApp = () => { const apps = getApps(); return MUSIC.map((p) => apps.find((a) => a.pkg === p)).filter(Boolean)[0] || null; };
  const say = (t) => { note = t; const m = $('[data-msg]'); if (m) m.textContent = t; };
  const pill = (ok, text, warn) => `<span class="cv-pill${ok ? ' ok' : warn ? ' bad' : ''}"><i></i>${esc(text)}</span>`;

  // ---- the Car screen ------------------------------------------------------------------
  function mainHtml() {
    const d = car.load();
    const s = car.status();
    const on = car.connected(s);
    const m = musicApp();
    return `${topBar({ title: 'Car', tone: 'dark', right: '<button data-setup class="x-btn glass sm" style="margin-left:auto">Set up</button>' })}
      <div class="cv-pills">
        ${pill(on, on ? `Playing through ${d.car.name}` : `Not connected to ${d.car ? d.car.name : 'the car'} yet`)}
        ${pill(s.online, s.online ? 'Internet is on' : 'No internet: turn on your phone’s hotspot', !s.online)}
        ${s.gps ? '' : pill(false, 'Location is off: the map can’t follow the road', true)}
      </div>
      <div class="cv-tiles">
        <button class="cv-tile" data-where>${ICON.pin}<b>Where to?</b><span>Directions on the map</span></button>
        <button class="cv-tile" data-music>${m && m.icon ? `<img src="${esc(m.icon)}" alt="">` : ICON.note}<b>${m ? esc(m.label) : 'Music'}</b><span>${m ? 'Plays through the car' : 'Get Spotify from the Play Store'}</span></button>
        <button class="cv-tile" data-home>${ICON.home}<b>${d.home ? 'Take me home' : 'Home'}</b><span>${d.home ? esc(d.home) : 'Tap to add your address'}</span></button>
      </div>
      <div class="cv-row">
        ${d.places.map((p) => `<button class="cv-chip" data-go="${esc(p.to)}">${esc(p.name)}</button>`).join('')}
        ${d.places.length < 8 ? '<button class="cv-chip add" data-addplace>+ Add a place</button>' : ''}
      </div>
      <div class="cv-msg" data-msg>${esc(note)}</div>
      ${sheet ? sheetHtml(d) : ''}`;
  }
  function sheetHtml(d) {
    const top = (q, sub) => `<div style="display:flex;align-items:flex-start;gap:16px"><div style="flex:1"><div class="cv-q">${q}</div>${sub ? `<div class="cv-sub cv-hide">${sub}</div>` : ''}</div><button data-shut class="x-btn glass sm">Cancel</button></div>`;
    let body = '';
    if (sheet.kind === 'where') {
      const quick = (d.home ? [['Home', d.home]] : []).concat(d.places.map((p) => [p.name, p.to]), d.recent.map((r) => [r, r]));
      body = `${top('Where to?')}
        ${quick.length ? `<div class="cv-row cv-hide">${quick.slice(0, 8).map(([n, to]) => `<button class="cv-chip" data-go="${esc(to)}">${esc(n)}</button>`).join('')}</div>` : ''}
        <div data-f="to" class="cv-in" data-kbf="text" data-max="120" data-caps="words" data-gokey="Go" data-ph="Type an address or a place’s name"></div>
        <div class="cv-row cv-hide"><button class="cv-chip add" data-go="">Just open the map</button></div>`;
    } else if (sheet.kind === 'home') {
      body = `${top('Where’s home?', 'The street address, so “Take me home” is one tap.')}
        <div data-f="home" class="cv-in" data-kbf="text" data-max="120" data-caps="words" data-gokey="Save" data-ph="12 Maple Street, Hartford">${esc(d.home)}</div>
        <div class="cv-row cv-hide"><button class="x-btn accent" data-savehome style="margin-left:auto">Save</button></div>`;
    } else if (sheet.step === 'name') {
      body = `${top('What do you call it?')}
        <div class="cv-row cv-hide">${PLACE_NAMES.map((n) => `<button class="cv-chip" data-pname="${esc(n)}">${esc(n)}</button>`).join('')}</div>
        <div data-f="pname" class="cv-in" data-kbf="text" data-max="24" data-caps="words" data-gokey="Next" data-ph="Something else? Type it here"></div>`;
    } else {
      body = `${top(`Where is ${esc(sheet.name)}?`, 'An address, or the name of the place and its town.')}
        <div data-f="pto" class="cv-in" data-kbf="text" data-max="120" data-caps="words" data-gokey="Save" data-ph="48 Elm Street, Hartford"></div>
        <div class="cv-row cv-hide"><button class="x-btn accent" data-saveplace style="margin-left:auto">Save</button></div>`;
    }
    return `<div class="cv-shade" data-shade><div class="cv-sheet">${body}</div></div>`;
  }

  // ---- getting ready, one step at a time -----------------------------------------------
  const STEPS = [['net', 'Internet'], ['pair', 'Your car'], ['home', 'Home'], ['ready', 'Ready']];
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
    } else if (step === 'home') {
      body = `<div class="cv-q">Where’s home?</div>
        <div class="cv-sub cv-hide">The street address, so “Take me home” is one tap. You can skip this.</div>
        <div data-f="home" class="cv-in" data-kbf="text" data-max="120" data-caps="words" data-gokey="Next" data-ph="12 Maple Street, Hartford">${esc(d.home)}</div>
        <div class="cv-nav cv-hide">${back}${next(d.home ? 'Next →' : 'Skip')}</div>`;
    } else {
      const m = musicApp();
      const line = (ok, yes, no, fix) => `<div class="cv-line${ok ? '' : ' no'}"><i>${ok ? '✓' : '!'}</i>${ok ? yes : no}${ok ? '' : fix || ''}</div>`;
      body = `<div class="cv-q">${d.car && s.maps && m ? 'You’re ready' : 'Nearly there'}</div>
        ${line(!!d.car, `Your car: ${esc(d.car ? d.car.name : '')}`, 'No car chosen yet', '<button data-step="pair" class="x-btn white sm">Choose it</button>')}
        ${line(s.maps, 'Maps is here for directions', 'Maps isn’t on this screen', canUpdateApps() ? '<button data-store class="x-btn white sm">Open the Play Store</button>' : '')}
        ${line(!!m, `${esc(m ? m.label : '')} is here for music`, 'No music app yet: get Spotify from the Play Store', canUpdateApps() ? '<button data-store class="x-btn white sm">Open the Play Store</button>' : '')}
        ${line(s.gps, 'The map can follow the road', 'Location is switched off on this screen')}
        ${line(!!d.home, `Home: ${esc(d.home)}`, 'No home address', '<button data-step="home" class="x-btn white sm">Add it</button>')}
        <div class="cv-sub">Next time the car is on, this screen connects to it and opens Car by itself.</div>
        <div class="cv-nav">${back}<button data-done class="x-btn accent" style="margin-left:auto">Done</button></div>`;
    }
    return `${topBar({ title: 'Getting ready for the car', tone: 'dark', right: dots })}<div class="cv-card">${body}</div>`;
  }

  function render() {
    root.innerHTML = view === 'setup' ? setupHtml() : mainHtml();
    if (stopKeys) stopKeys.rewire();
  }
  const go = (to) => {
    sheet = null;
    if (!car.openMaps(to)) { render(); say('Maps couldn’t open. Check it’s installed (Set up shows what’s missing).'); return; }
    render();
    if (car.isPreview()) say(to ? `(On a kitchen display, Maps opens with directions to ${to}.)` : '(On a kitchen display, Maps opens.)');
  };
  const typed = (f) => { const b = $(`[data-f="${f}"]`); return b ? String(b.value || '').trim() : ''; };
  const saveHome = () => { car.setHome(typed('home')); };

  el.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const f = e.target.dataset && e.target.dataset.f;
    setTimeout(() => {
      if (f === 'to' && typed('to')) go(typed('to'));
      else if (f === 'home' && view === 'setup') { saveHome(); step = 'ready'; render(); } else if (f === 'home') { saveHome(); sheet = null; render(); } else if (f === 'pname' && typed('pname')) { sheet = { kind: 'place', step: 'to', name: typed('pname') }; render(); } else if (f === 'pto' && typed('pto')) { car.addPlace(sheet.name, typed('pto')); sheet = null; render(); }
    }, 0);
  });
  el.addEventListener('input', (e) => {
    // (Setup's "Skip" becomes "Next" once an address is typed.)
    if (view === 'setup' && e.target.dataset && e.target.dataset.f === 'home') { const b = $('[data-next]'); if (b) b.textContent = typed('home') ? 'Next →' : 'Skip'; }
  });
  el.addEventListener('click', (e) => {
    const t = e.target instanceof Element ? e.target.closest('button, [data-shade]') : null;
    if (!t || t.closest('[data-kb]')) return;
    const d = t.dataset;
    if (t.matches('[data-shade]')) { if (e.target === t) { sheet = null; render(); } return; }
    note = '';
    if ('shut' in d) sheet = null;
    else if ('setup' in d) { view = 'setup'; step = 'net'; } else if ('where' in d) sheet = { kind: 'where' };
    else if ('go' in d) { go(d.go); return; } else if ('music' in d) {
      const m = musicApp();
      if (m) { if (openApp(m.pkg)) noteOpened(m.pkg); else note = car.isPreview() ? `(On a kitchen display, ${m.label} opens.)` : `${m.label} couldn’t open.`; } else if (canUpdateApps()) updateApps(); else note = 'No music app on this screen yet.';
    } else if ('home' in d) { const h = car.load().home; if (h) { go(h); return; } sheet = { kind: 'home' }; } else if ('addplace' in d) sheet = { kind: 'place', step: 'name' };
    else if ('pname' in d) sheet = { kind: 'place', step: 'to', name: d.pname };
    else if ('savehome' in d) { saveHome(); sheet = null; } else if ('saveplace' in d) { if (!typed('pto')) return; car.addPlace(sheet.name, typed('pto')); sheet = null; }
    // ---- setup
    else if ('wifi' in d) { car.wifiSettings(); return; } else if ('bt' in d) { car.bluetoothSettings(); return; } else if ('store' in d) { updateApps(); return; }
    else if ('dev' in d) { const p = car.status().paired.filter((x) => x.address === d.dev)[0]; if (p) car.setCar(p); step = 'home'; }
    else if ('next' in d) { if (step === 'home') saveHome(); step = STEPS[Math.min(STEPS.length - 1, STEPS.findIndex((x) => x[0] === step) + 1)][0]; }
    else if ('prev' in d) step = STEPS[Math.max(0, STEPS.findIndex((x) => x[0] === step) - 1)][0];
    else if ('step' in d) step = d.step;
    else if ('done' in d) { if (!car.isSetUp()) { step = 'pair'; } else { view = 'main'; history.replaceState(null, '', '#/car'); } } else return;
    render();
  });

  // The car connecting or dropping, a device paired, coming back from Android's settings:
  // draw what's true now (never under somebody's typing).
  const fresh = () => { if (el.isConnected && !el.querySelector('[data-kb]')) render(); };
  if (offData) offData();
  offData = car.onChanged(fresh);
  if (onBack) document.removeEventListener('visibilitychange', onBack);
  onBack = () => { if (!document.hidden) fresh(); };
  document.addEventListener('visibilitychange', onBack);
  render();
}

export function unmount() {
  if (stopKeys) { stopKeys(); stopKeys = null; }
  if (offData) { offData(); offData = null; }
  if (onBack) { document.removeEventListener('visibilitychange', onBack); onBack = null; }
}
