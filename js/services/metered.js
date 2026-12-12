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

export const FLAGS_CACHE = 'flags-v1';
const FLAG_URL = './__flags/metered';

let last = null;

export function metered() {
  try {
    const n = window.TabletNative;
    return !!(n && n.metered && n.metered());
  } catch (e) {
    return false;
  }
}

/** Write the flag for sw.js (only when it changes). */
async function writeFlag(on) {
  if (on === last || !window.caches) return;
  last = on;
  try {
    const cache = await caches.open(FLAGS_CACHE);
    await cache.put(new URL(FLAG_URL, location.href).href, new Response(on ? '1' : '0'));
  } catch (e) { /* storage off: the screens ask the site first, as before */ }
}

/** Keep the flag up to date (every minute: joining the hotspot happens while the page runs). */
export function watchMetered() {
  const look = () => writeFlag(metered());
  look();
  setInterval(look, 60 * 1000);
}
