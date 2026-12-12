// Is this screen on a hotspot (a phone's data, in the car) or another metered connection?
// The tablet app knows (Android marks phone hotspots itself, and any Wi-Fi can be marked
// "metered" in its settings); in a browser on a PC, never.
//
// While it is:
//   - the screens start straight from the copy kept on the tablet, instead of asking the
//     site for every file first and waiting up to 4-25 seconds on a slow hotspot for each
//     (sw.js reads the flag written here, before any code of the page has run);
//   - nothing is downloaded in the background (screens for later, calendars, the forecast),
//     and a published update waits for home Wi-Fi (app.js);
//   - the tablet app waits for home Wi-Fi with its own updates too (Updater.java).

import { BUILD } from '../build.js';

export const FLAGS_CACHE = 'flags-v1';
// A household whose only internet is a phone's hotspot would never get anything new if this
// held back for good: it holds back only on a screen that was on an ordinary (unmetered)
// connection in the last three days, i.e. one that will be home on Wi-Fi again soon.
const SEEN_KEY = 'unmetered-at';
const SEEN_MS = 3 * 24 * 60 * 60 * 1000;
// Every screen's code of this version is kept on the tablet (app.js, keepScreens).
const KEPT_KEY = 'kept-all';
let seenWritten = 0;
// The site said this version is the newest (app.js, checkForUpdate): true, false, or null
// before it has answered. The kept copy is only started from when it is the newest: a page
// that set the flag without knowing undid sw.js marking the kept copy out of date, and the
// tablet stayed on the old version (found testing, 12 December 2026).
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

/** On a hotspot, and back on ordinary Wi-Fi soon (see SEEN_KEY): wait for that. */
export function metered() {
  const now = Date.now();
  if (!onMetered()) {
    if (now - seenWritten > 60 * 1000) { seenWritten = now; try { localStorage.setItem(SEEN_KEY, String(now)); } catch (e) { /* storage off */ } }
    return false;
  }
  let at = 0;
  try { at = Number(localStorage.getItem(SEEN_KEY)) || 0; } catch (e) { /* storage off */ }
  return now - at < SEEN_MS;
}

/** Every screen of the running version is now kept on the tablet (app.js, keepScreens). */
export function keptAll() {
  try { localStorage.setItem(KEPT_KEY, BUILD); } catch (e) { /* storage off */ }
}
const allKept = () => { try { return localStorage.getItem(KEPT_KEY) === BUILD; } catch (e) { return false; } };

/** Write the flag for sw.js (only when it changes). */
async function writeFlag(on) {
  if (on === last || !window.caches) return;
  last = on;
  try {
    const cache = await caches.open(FLAGS_CACHE);
    await cache.put(new URL(FLAG_URL, location.href).href, new Response(on ? '1' : '0'));
  } catch (e) { /* storage off: the screens ask the site first, as before */ }
}

/** What the site said about the version running here (app.js, after each look at version.json). */
export function versionIsCurrent(yes) {
  current = !!yes;
  lookNow();
}

/** The next start fetches everything fresh (starting over for a published update). */
export async function freshNext() {
  last = null;
  try { await (await caches.open(FLAGS_CACHE)).put(new URL(FLAG_URL, location.href).href, new Response('0')); } catch (e) { /* storage off */ }
}

/** Keep the flag up to date (every minute: joining the hotspot happens while the page runs). */
export function watchMetered() {
  // Starting from the kept copy only once ALL of this version is kept: a tablet that left
  // the Wi-Fi half-way through keeping a new version would otherwise start with some
  // screens new and some old. Until then it asks the site, as before.
  const look = () => { if (current === null) return; writeFlag(current && metered() && allKept()); };
  lookNow = look;
  look();
  setInterval(look, 60 * 1000);
}
