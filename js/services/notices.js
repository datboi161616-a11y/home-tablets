import { noteTrouble } from './trouble.js';
import { timeText } from './display.js';

const N = () => window.TabletNative;
const ON_A_SCREEN = /Android/.test(navigator.userAgent);
const UNPLUGGED_AFTER = 10 * 60 * 1000;
const OFFLINE_AFTER = 3 * 60 * 1000;
const NEVER_ON_AFTER = 20 * 1000;
const LOW = 0.2;
const QUIET_SCREENS = ['night', 'viewscreen', 'welcome'];

const WORTH_NOTING = 10 * 60 * 1000;
const span = (ms) => { const m = Math.round(ms / 60000); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} hr${m % 60 ? ` ${m % 60} min` : ''}`; };
let lowest = 1;

export let bar = null;
let route = '';
let battery = null;
let unpluggedAt = 0;
let offlineAt = 0;
let offlineKind = 'off';
let beenOnline = false;
const canWifi = () => { try { return !!(N() && N().wifiSettings); } catch (e) { return false; } };
let hushedUntil = 0;
let showing = '';

function what() {
  const now = Date.now();
  const noWifi = offlineAt && offlineKind !== 'connected' && now - offlineAt > (beenOnline ? OFFLINE_AFTER : NEVER_ON_AFTER);
  if (battery && !battery.charging && ON_A_SCREEN) {
    const pct = Math.round(battery.level * 100);
    if (battery.level <= LOW) return { kind: 'low', text: `Plug me in · ${pct}% left`, urgent: true };
    if (!noWifi && unpluggedAt && now - unpluggedAt > UNPLUGGED_AFTER && now > hushedUntil && !QUIET_SCREENS.includes(route)) {
      return { kind: 'unplugged', text: `Not plugged in · ${pct}% left` };
    }
  }
  if (offlineAt && now - offlineAt > (beenOnline ? OFFLINE_AFTER : NEVER_ON_AFTER) && !QUIET_SCREENS.includes(route)) {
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
  if (n.kind === 'nowifi') bar.style.visibility = '';
  bar.textContent = n.text;
  bar.style.background = n.urgent ? '#C2491F' : '#1D2430';
  bar.style.boxShadow = '0 2px 8px rgba(0,0,0,.18)';
  makeRoom();
}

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
function makeRoom() {
  if (!bar || bar.style.display === 'none') return;
  bar.style.zIndex = document.querySelector('#screen [data-kb]') ? '6' : '50';
  if (document.querySelector('#screen .fd-dock')) { Object.assign(bar.style, { left: '240px', right: 'auto', top: '24px', bottom: 'auto' }); return; }
  Object.assign(bar.style, SPOTS[0]);
  if (route !== 'home' && bar.isConnected && onAButton()) {
    Object.assign(bar.style, SPOTS[1]);
    if (onAButton()) Object.assign(bar.style, SPOTS[0]);
  }
  const chip = document.querySelector('[data-timer-chip]');
  if (!chip || chip.style.display === 'none') return;
  const a = bar.getBoundingClientRect();
  const b = chip.getBoundingClientRect();
  if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) bar.style.bottom = '104px';
}

function lookAtNetwork() {
  let state = navigator.onLine === false ? 'off' : 'online';
  try { if (N() && N().network) state = N().network(); } catch (e) { }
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

export function startNotices({ settingsRoute = '' } = {}) {
  bar = document.createElement('button');
  bar.setAttribute('data-notice', '');
  bar.style.cssText = 'position:absolute;left:24px;bottom:24px;z-index:50;display:none;align-items:center;'
    + 'min-height:52px;padding:0 22px;border:none;border-radius:999px;font:600 18px Inter,sans-serif;color:#fff;'
    + 'cursor:pointer';
  bar.addEventListener('click', () => {
    if (bar.dataset.kind === 'nowifi' && canWifi()) {
      try { N().wifiSettings(); } catch (e) { }
    } else if ((bar.dataset.kind === 'offline' || bar.dataset.kind === 'nowifi') && settingsRoute) {
      try { sessionStorage.setItem('settings.section', 'about'); } catch (e) { }
      location.hash = `#/${settingsRoute}`;
    } else if (bar.dataset.kind === 'unplugged') {
      hushedUntil = Date.now() + 60 * 60 * 1000;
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
    }).catch(() => { });
  }
  addEventListener('timer-chip-changed', () => setTimeout(makeRoom, 80));
  addEventListener('online', lookAtNetwork);
  addEventListener('offline', lookAtNetwork);
  setInterval(lookAtNetwork, 60 * 1000);
  setTimeout(lookAtNetwork, NEVER_ON_AFTER + 1000);
  lookAtNetwork();
}

export function setRoute(name) { route = name; render(); setTimeout(makeRoom, 0); setTimeout(makeRoom, 600); }

export const batteryNow = () => (battery ? { level: battery.level, charging: battery.charging } : null);
