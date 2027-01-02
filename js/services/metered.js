import { BUILD } from '../build.js';

export const FLAGS_CACHE = 'flags-v1';
const SEEN_KEY = 'unmetered-at';
const SEEN_MS = 3 * 24 * 60 * 60 * 1000;
const KEPT_KEY = 'kept-all';
let seenWritten = 0;
let current = null;
let lookNow = () => {};
const FLAG_URL = './__flags/metered';

let last = null;

function onMetered() {
  try {
    const n = window.TabletNative;
    return !!(n && n.metered && n.metered());
  } catch (e) {
    return false;
  }
}

export function metered() {
  const now = Date.now();
  if (!onMetered()) {
    if (now - seenWritten > 60 * 1000) { seenWritten = now; try { localStorage.setItem(SEEN_KEY, String(now)); } catch (e) { } }
    return false;
  }
  let at = 0;
  try { at = Number(localStorage.getItem(SEEN_KEY)) || 0; } catch (e) { }
  return now - at < SEEN_MS;
}

export function keptAll() {
  try { localStorage.setItem(KEPT_KEY, BUILD); } catch (e) { }
}
const allKept = () => { try { return localStorage.getItem(KEPT_KEY) === BUILD; } catch (e) { return false; } };

async function writeFlag(on) {
  if (on === last || !window.caches) return;
  last = on;
  try {
    const cache = await caches.open(FLAGS_CACHE);
    await cache.put(new URL(FLAG_URL, location.href).href, new Response(on ? '1' : '0'));
  } catch (e) { }
}

export function versionIsCurrent(yes) {
  current = !!yes;
  lookNow();
}

export async function freshNext() {
  last = null;
  try { await (await caches.open(FLAGS_CACHE)).put(new URL(FLAG_URL, location.href).href, new Response('0')); } catch (e) { }
}

export function watchMetered() {
  const look = () => { if (current === null) return; writeFlag(current && metered() && allKept()); };
  lookNow = look;
  look();
  setInterval(look, 60 * 1000);
}
