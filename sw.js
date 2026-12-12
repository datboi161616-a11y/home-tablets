// Offline support. Strategy: network first, cache as backup.
// When online, tablets always get your latest pushed version.
// When the Wi-Fi drops, they keep running from the last copy they saw.
const CACHE = 'tablet-v2';
// A sick connection (Wi-Fi up, internet half dead) neither answers nor fails for a minute
// or more, and every screen change would wait on it. After this long, the saved copy is
// used instead; the answer, if it ever comes, still replaces the saved copy for next time.
const PATIENCE_MS = 4000;
// The screen's own code must all come from one version. Each time the page itself is
// loaded, how it arrived decides how its scripts and styles are fetched from then on:
//   'fresh' (the page came from the server): the code waits much longer for the server
//     before falling back, because a saved copy of one file among new ones can stop the
//     screen starting at all (slow Wi-Fi during an update used to mix them after 4 s);
//   'saved' (the page came from the saved copy: no internet, or a sick one): all the code
//     comes from the saved copies too, the set that was saved together.
// (Forgotten if the browser restarts this worker: then it is the plain rule above.)
const CODE_PATIENCE_MS = 25000;
const loads = new Map(); // the page's client id -> 'fresh' | 'saved'
function noteLoad(id, how) {
  if (!id) return;
  loads.set(id, how);
  if (loads.size > 12) loads.delete(loads.keys().next().value);
}
// NASA's photographs (the flight deck's resting picture, the Space image page): a picture
// never changes, so the copy is used first and kept through updates. The newest few only:
// each one is counted as several megabytes by the browser.
const PICTURES = 'pictures-v1';
// Written by the page (js/services/metered.js): '1' while the screen is on a hotspot or other
// metered connection. The page then starts from the copy kept here at once, with no waiting
// on the hotspot for each file; it is fetched fresh again back on home Wi-Fi.
const FLAGS = 'flags-v1';
const FLAG_URL = () => new URL('./__flags/metered', self.registration.scope).href;

// Is the kept copy the version the site has now? (12 December 2026: a tablet on a hotspot
// started from its kept copy every time and never fetched anything new, so the morning's
// version, without the keyboard fix, stayed on it.) When it isn't: no more starting from the
// kept copy (the flag goes to '0'), so the next start fetches the new version; a page that is
// behind another app right now (Maps, Spotify) is started again at once, unseen.
async function keptIsCurrent() {
  try {
    const res = await fetch(new URL('./version.json', self.registration.scope).href, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    const live = JSON.parse(await res.text()).version;
    const kept = await caches.match(new URL('./js/build.js', self.registration.scope).href);
    const m = kept && /BUILD = '([^']+)'/.exec(await kept.text());
    if (!live || !m || m[1] === 'dev' || m[1] === live) return;
    await (await caches.open(FLAGS)).put(FLAG_URL(), new Response('0'));
    for (const c of await self.clients.matchAll({ type: 'window' })) {
      if (c.visibilityState === 'hidden') { try { await c.navigate(c.url); } catch (e) { /* it gets it at its next start */ } }
    }
  } catch (e) { /* no answer: look again at the next start */ }
}

async function onHotspot() {
  try {
    const hit = await (await caches.open(FLAGS)).match(FLAG_URL());
    return !!hit && (await hit.text()) === '1';
  } catch (e) {
    return false;
  }
}
const PICTURE_HOSTS = ['images-assets.nasa.gov', 'apod.nasa.gov'];
const PICTURES_KEPT = 14;
async function picture(req) {
  const cache = await caches.open(PICTURES);
  const hit = await cache.match(req.url);
  if (hit) return hit;
  const res = await fetch(req);
  // (A picture fetched for an <img> comes back "opaque": it can be kept, not looked into.)
  if (res.ok || res.type === 'opaque') {
    await cache.put(req.url, res.clone());
    const keys = await cache.keys();
    for (let i = 0; i < keys.length - PICTURES_KEPT; i++) await cache.delete(keys[i]);
  }
  return res;
}

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  // Drop caches from older versions of this file.
  for (const k of await caches.keys()) if (k !== CACHE && k !== PICTURES && k !== FLAGS) await caches.delete(k);
  await self.clients.claim();
  // (A tablet stuck on an old kept copy gets out of it as soon as this version of sw.js is in.)
  if (await onHotspot()) await keptIsCurrent();
})()));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // This tablet's own photos are served by the Android app, never cached here.
  if (url.pathname.includes('/__tablet/')) return;
  if (PICTURE_HOSTS.indexOf(url.host) >= 0 && req.destination === 'image') { e.respondWith(picture(req)); return; }
  // Only cache our own files and fonts; live data APIs handle their own caching.
  const own = url.origin === location.origin;
  if (!own && !url.host.includes('fonts.g')) return;

  // Our own files: always ask the server whether they changed ("no-cache" = revalidate,
  // a quick not-modified answer when nothing changed). Without this, the browser can
  // reuse files for up to 10 minutes after an update and mix old and new pieces.
  const askServer = () => (own
    ? fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
    : fetch(req))
    .then((res) => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
      }
      return res;
    });
  const page = req.mode === 'navigate';
  const code = own && (req.destination === 'script' || req.destination === 'style');
  const how = code ? loads.get(e.clientId) : '';

  if (page && own) {
    // On the hotspot: the kept page at once (and so its code too: see noteLoad), if there is one.
    e.respondWith(onHotspot().then((hot) => (hot ? caches.match(req) : null)).then((hit) => {
      if (hit) { noteLoad(e.resultingClientId || e.clientId, 'saved'); e.waitUntil(keptIsCurrent()); return hit; }
      return fresh();
    }));
    return;
  }

  // A page that started from the saved copy: its code from the saved copies as well (and
  // the server only for a file that was never saved).
  if (how === 'saved') {
    e.respondWith(caches.match(req).then((hit) => hit || askServer().catch(() => Response.error())));
    return;
  }

  e.respondWith(fresh());

  function fresh() {
  return new Promise((resolve) => {
    let answered = false;
    const answer = (res, from) => {
      if (answered || !res) return;
      answered = true;
      if (page) noteLoad(e.resultingClientId || e.clientId, from);
      resolve(res);
    };
    // Waited long enough: the saved copy of this very file, if there is one. (With none,
    // keep waiting: there is nothing better to give.)
    const patience = setTimeout(() => caches.match(req).then((hit) => answer(hit, 'saved')), how === 'fresh' ? CODE_PATIENCE_MS : PATIENCE_MS);
    askServer().then((res) => { clearTimeout(patience); answer(res, 'fresh'); }, () => {
      clearTimeout(patience);
      caches.match(req).then((hit) => hit || caches.match('./index.html')).then((res) => {
        if (!answered) { answered = true; if (page) noteLoad(e.resultingClientId || e.clientId, 'saved'); resolve(res || Response.error()); }
      });
    });
  });
  }
});
