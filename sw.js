const CACHE = 'tablet-v2';
const PATIENCE_MS = 4000;
const CODE_PATIENCE_MS = 25000;
const loads = new Map();
function noteLoad(id, how) {
  if (!id) return;
  loads.set(id, how);
  if (loads.size > 12) loads.delete(loads.keys().next().value);
}
const PICTURES = 'pictures-v1';
const FLAGS = 'flags-v1';
const FLAG_URL = () => new URL('./__flags/metered', self.registration.scope).href;

async function keptIsCurrent() {
  try {
    const res = await fetch(new URL('./version.json', self.registration.scope).href, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    const live = JSON.parse(await res.text()).version;
    const kept = await caches.match(new URL('./js/build.js', self.registration.scope).href);
    const m = kept && /BUILD = '([^']+)'/.exec(await kept.text());
    if (!live || !m || m[1] === 'dev' || m[1] === live) return;
    await (await caches.open(FLAGS)).put(FLAG_URL(), new Response('0'));
    for (const c of await self.clients.matchAll({ type: 'window' })) {
      if (c.visibilityState === 'hidden') { try { await c.navigate(c.url); } catch (e) { } }
    }
  } catch (e) { }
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
  if (res.ok || res.type === 'opaque') {
    await cache.put(req.url, res.clone());
    const keys = await cache.keys();
    for (let i = 0; i < keys.length - PICTURES_KEPT; i++) await cache.delete(keys[i]);
  }
  return res;
}

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE && k !== PICTURES && k !== FLAGS) await caches.delete(k);
  await self.clients.claim();
  if (await onHotspot()) await keptIsCurrent();
})()));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.pathname.includes('/__tablet/')) return;
  if (PICTURE_HOSTS.indexOf(url.host) >= 0 && req.destination === 'image') { e.respondWith(picture(req)); return; }
  const own = url.origin === location.origin;
  if (!own && !url.host.includes('fonts.g')) return;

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
    e.respondWith(onHotspot().then((hot) => (hot ? caches.match(req) : null)).then((hit) => {
      if (hit) { noteLoad(e.resultingClientId || e.clientId, 'saved'); e.waitUntil(keptIsCurrent()); return hit; }
      return fresh();
    }));
    return;
  }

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
