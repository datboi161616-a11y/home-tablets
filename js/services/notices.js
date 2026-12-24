// A quiet word in the corner of whatever screen is up, for the two things that stop a
// kitchen screen working and that nobody would otherwise notice until too late:
//   - the charger has come out (it runs for a few hours on its battery, then goes dark), and
//   - the Wi-Fi or the internet has been gone for a while (weather and calendars go stale).
// No Wi-Fi at all gets more than a quiet word: it says that things won't work without it, and
// a tap opens the Wi-Fi settings. A screen that has had none since it was switched on (a gift
// unwrapped in another house, a new router) says so within seconds, not minutes.
// app.js puts `bar` back on the screen after each screen change, like the timer chip.
import { noteTrouble } from './trouble.js';
import { timeText } from './display.js';

const N = () => window.TabletNative;
const ON_A_SCREEN = /Android/.test(navigator.userAgent); // a laptop on its battery is not news
const UNPLUGGED_AFTER = 10 * 60 * 1000; // moved to another socket? no need to say anything yet
const OFFLINE_AFTER = 3 * 60 * 1000;    // routers restart; a short gap isn't worth a word
const NEVER_ON_AFTER = 20 * 1000;       // ...but none since it started (it joins by itself within seconds of switching on) is
const LOW = 0.2;
const QUIET_SCREENS = ['night', 'viewscreen', 'welcome']; // only a really low battery speaks up here ('photos' is the Gallery now, an ordinary screen)

// Worth a line in the screen's diary afterwards: "the weather was old all afternoon" and
// "it was dead this morning" both have their answer there for whoever looks after it.
const WORTH_NOTING = 10 * 60 * 1000;
const span = (ms) => { const m = Math.round(ms / 60000); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} hr${m % 60 ? ` ${m % 60} min` : ''}`; };
let lowest = 1; // how far the battery got down while unplugged

export let bar = null;
let route = '';
let battery = null;
let unpluggedAt = 0;
let offlineAt = 0;
let offlineKind = 'off';
let beenOnline = false; // since this page started
const canWifi = () => { try { return !!(N() && N().wifiSettings); } catch (e) { return false; } };
let hushedUntil = 0; // "I know" was tapped
let showing = '';

function what() {
  const now = Date.now();
  // (No Wi-Fi is said before "Not plugged in": a new screen unwrapped on its battery needs that first.)
  const noWifi = offlineAt && offlineKind !== 'connected' && now - offlineAt > (beenOnline ? OFFLINE_AFTER : NEVER_ON_AFTER);
  if (battery && !battery.charging && ON_A_SCREEN) {
    const pct = Math.round(battery.level * 100);
    if (battery.level <= LOW) return { kind: 'low', text: `Plug me in · ${pct}% left`, urgent: true };
    if (!noWifi && unpluggedAt && now - unpluggedAt > UNPLUGGED_AFTER && now > hushedUntil && !QUIET_SCREENS.includes(route)) {
      return { kind: 'unplugged', text: `Not plugged in · ${pct}% left` };
    }
  }
  if (offlineAt && now - offlineAt > (beenOnline ? OFFLINE_AFTER : NEVER_ON_AFTER) && !QUIET_SCREENS.includes(route)) {
    // (A network that is there but has no internet behind it: joining it again changes nothing.)
    if (offlineKind === 'connected') return now - offlineAt > OFFLINE_AFTER ? { kind: 'offline', text: 'The internet isn’t answering · showing what was saved' } : null;
    return { kind: 'nowifi', text: `Not on Wi-Fi: some things won’t work${canWifi() ? ' · Tap to connect' : ''}`, urgent: true };
  }
  return null;
}

function render() {
  if (!bar) return;
  const n = what();
  const key = n ? `${n.kind}|${n.text}` : '';
  if (key === showing) return;
  showing = key;
  bar.style.display = n ? 'inline-flex' : 'none';
  if (!n) { delete bar.dataset.kind; return; }
  bar.dataset.kind = n.kind;
  if (n.kind === 'nowifi') bar.style.visibility = ''; // (Home hides the others while it rests)
  bar.textContent = n.text;
  bar.style.background = n.urgent ? '#C2491F' : '#1D2430';
  bar.style.boxShadow = '0 2px 8px rgba(0,0,0,.18)';
  makeRoom();
}

// Where it sits: the bottom-left corner, unless one of the screen's own buttons is there (the
// Menu's bottom row, say) and the bottom-right corner is free: then there. (Not along the top:
// that is where a screen's title is.) Home keeps the bottom-left corner free for it (screens/home.js).
const SPOTS = [
  { left: '24px', right: 'auto', top: 'auto', bottom: '24px' },
  { left: 'auto', right: '24px', top: 'auto', bottom: '24px' },
];
function onAButton() {
  const r = bar.getBoundingClientRect();
  const els = bar.parentNode.querySelectorAll('button,a[href],input,select,textarea,[data-tap],[role="button"]');
  for (let i = 0; i < els.length; i++) {
    const b = els[i].getBoundingClientRect();
    if (els[i] === bar || !b.width || !b.height || els[i].hasAttribute('data-timer-chip')) continue;
    if (b.left < r.right - 4 && b.right > r.left + 4 && b.top < r.bottom - 4 && b.bottom > r.top + 4) return true;
  }
  return false;
}
// The timer chip sometimes sits in this corner too (it moves away from buttons): go above it.
// Tom's deck has its clock and a row of buttons along the bottom: there it sits at the top
// (clear of the corner that is held for the hidden menu, and of the title of its At a glance page).
function makeRoom() {
  if (!bar || bar.style.display === 'none') return;
  bar.style.zIndex = document.querySelector('#screen [data-kb]') ? '6' : '50'; // under the keys while somebody types
  if (document.querySelector('#screen .fd-dock')) { Object.assign(bar.style, { left: '240px', right: 'auto', top: '24px', bottom: 'auto' }); return; }
  Object.assign(bar.style, SPOTS[0]);
  if (route !== 'home' && bar.isConnected && onAButton()) {
    Object.assign(bar.style, SPOTS[1]);
    if (onAButton()) Object.assign(bar.style, SPOTS[0]); // (both taken: the usual corner)
  }
  const chip = document.querySelector('[data-timer-chip]');
  if (!chip || chip.style.display === 'none') return;
  const a = bar.getBoundingClientRect();
  const b = chip.getBoundingClientRect();
  if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) bar.style.bottom = '104px';
}

function lookAtNetwork() {
  let state = navigator.onLine === false ? 'off' : 'online';
  try { if (N() && N().network) state = N().network(); } catch (e) { /* keep the guess */ }
  if (state === 'online') {
    beenOnline = true;
    if (offlineAt && Date.now() - offlineAt > WORTH_NOTING) {
      noteTrouble(`${offlineKind === 'connected' ? 'The internet didn’t answer' : 'No Wi-Fi'} for ${span(Date.now() - offlineAt)}, from ${timeText(new Date(offlineAt))}. It is back.`, '');
    }
    offlineAt = 0;
  } else { offlineKind = state; if (!offlineAt) offlineAt = Date.now(); }
  render();
  makeRoom();
}

/** `settingsRoute`: where a tap on "No Wi-Fi" leads (the screen that shows the Wi-Fi), or '' for nowhere. */
export function startNotices({ settingsRoute = '' } = {}) {
  bar = document.createElement('button');
  bar.setAttribute('data-notice', '');
  bar.style.cssText = 'position:absolute;left:24px;bottom:24px;z-index:50;display:none;align-items:center;'
    + 'min-height:52px;padding:0 22px;border:none;border-radius:999px;font:600 18px Inter,sans-serif;color:#fff;'
    + 'cursor:pointer';
  bar.addEventListener('click', () => {
    if (bar.dataset.kind === 'nowifi' && canWifi()) {
      try { N().wifiSettings(); } catch (e) { /* older version of the screen */ }
    } else if ((bar.dataset.kind === 'offline' || bar.dataset.kind === 'nowifi') && settingsRoute) {
      try { sessionStorage.setItem('settings.section', 'about'); } catch (e) { /* storage off */ }
      location.hash = `#/${settingsRoute}`;
    } else if (bar.dataset.kind === 'unplugged') {
      hushedUntil = Date.now() + 60 * 60 * 1000; // seen: not again for an hour
      render();
    }
  });

  if (navigator.getBattery) {
    navigator.getBattery().then((b) => {
      battery = b;
      const plug = () => {
        if (b.charging) {
          if (ON_A_SCREEN && unpluggedAt && Date.now() - unpluggedAt > WORTH_NOTING) {
            noteTrouble(`Ran on its battery for ${span(Date.now() - unpluggedAt)}, from ${timeText(new Date(unpluggedAt))}, down to ${Math.round(Math.min(lowest, b.level) * 100)}%. It is plugged in again.`, '');
          }
          unpluggedAt = 0;
          lowest = 1;
        } else {
          unpluggedAt = unpluggedAt || Date.now();
          lowest = Math.min(lowest, b.level);
        }
        render();
      };
      b.addEventListener('chargingchange', plug);
      b.addEventListener('levelchange', () => { if (!b.charging) lowest = Math.min(lowest, b.level); render(); });
      plug();
    }).catch(() => { /* this engine doesn't say */ });
  }
  // The timer chip came or went (timers.js says so): step out of its way at once.
  addEventListener('timer-chip-changed', () => setTimeout(makeRoom, 80));
  addEventListener('online', lookAtNetwork);
  addEventListener('offline', lookAtNetwork);
  setInterval(lookAtNetwork, 60 * 1000);
  setTimeout(lookAtNetwork, NEVER_ON_AFTER + 1000);
  lookAtNetwork();
}

/** app.js tells us which screen is showing. */
export function setRoute(name) { route = name; render(); setTimeout(makeRoom, 0); setTimeout(makeRoom, 600); }

/** For Settings: { level: 0-1, charging } or null when the engine doesn't say. */
export const batteryNow = () => (battery ? { level: battery.level, charging: battery.charging } : null);
