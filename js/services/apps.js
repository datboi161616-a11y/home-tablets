// Regular Android apps (YouTube, Spotify, ...) that you've allowed for this
// tablet in your dashboard, shown as tiles inside our system.
const N = () => window.TabletNative;

export const hasApps = () => !!(N() && N().appList);
/** A normal browser on a PC, not the kitchen screen: the screen shows a made-up list. */
export const isPreview = () => !N();

// Shown when previewing in a normal browser (no tablet), so the screen can be designed.
// The icons are the apps' own (from their Google Play pages), saved in data/app-icons/.
// On a tablet, Android supplies each installed app's real icon instead.
const SAMPLE = [
  { pkg: 'com.google.android.youtube', label: 'YouTube', color: '#FF0033', icon: 'data/app-icons/youtube.png' },
  { pkg: 'com.spotify.music', label: 'Spotify', color: '#1DB954', icon: 'data/app-icons/spotify.png' },
  { pkg: 'com.netflix.mediaclient', label: 'Netflix', color: '#E50914', icon: 'data/app-icons/netflix.png' },
  { pkg: 'us.zoom.videomeetings', label: 'Zoom', color: '#0B5CFF', icon: 'data/app-icons/zoom.png' },
  { pkg: 'com.whatsapp', label: 'WhatsApp', color: '#25D366', icon: 'data/app-icons/whatsapp.png' },
];

// An app that was allowed but later uninstalled comes back with no name (and no icon).
// Give it a readable name from its package ("com.spotify.music" -> "Spotify") instead of "undefined".
function nameFromPkg(pkg) {
  const skip = ['com', 'org', 'net', 'us', 'tv', 'android', 'app', 'apps', 'mobile', 'client', 'mediaclient', 'music', 'google'];
  const parts = String(pkg || '').split('.').filter((x) => x && skip.indexOf(x) < 0);
  const w = parts[0] || String(pkg || 'App');
  return w.charAt(0).toUpperCase() + w.slice(1);
}

// Asking Android for the list is slow, and the page can do nothing else meanwhile: measured
// on a kitchen screen with a Google account on it (December 2026), 0.1 to 0.35 s each time
// and over a second when the tablet is busy. The Menu asked every time it opened, just to
// name two apps on its Apps card. So the list is read once and kept until Android says the
// apps changed (one added, removed, updated, switched on or off).
// The Apps screen is more careful (`sure`): once another app has been in front (the Play
// Store, where apps are added) it reads the list again, in case that message never came.
let kept = null;
let beenAway = false;
addEventListener('tablet-apps', () => { kept = null; });
document.addEventListener('visibilitychange', () => { if (document.hidden) beenAway = true; });

/** [{ pkg, label, icon? , color?, missing? }] */
export function getApps(sure) {
  // A real screen whose Android side is too old to list its apps shows none, not made-up ones.
  if (!hasApps()) return isPreview() ? SAMPLE : [];
  if (kept && !(sure && beenAway)) return kept.slice();
  try {
    const list = JSON.parse(N().appList());
    kept = (Array.isArray(list) ? list : []).filter((a) => a && a.pkg).map((a) => (
      a.label ? a : Object.assign({}, a, { label: nameFromPkg(a.pkg), missing: true })));
    beenAway = false;
    return kept.slice();
  } catch (e) { return []; }
}

/** Opens the app. True if Android took the request; false if it isn't installed (or, in a browser, never). */
export function openApp(pkg) {
  if (!hasApps()) return false;
  try { return !!N().openApp(pkg); } catch (e) { return false; }
}

/** Can the Play Store be opened from here to update apps? (Needs a recent launcher app.) */
export const canUpdateApps = () => !!(N() && N().updateApps);

/** Opens the Play Store: on `pkg`'s own page where the app on this screen can (version 1.37
 *  and later), otherwise on its list of this screen's apps. */
export function updateApps(pkg) {
  try {
    if (pkg && N().openStore) N().openStore(pkg); else N().updateApps();
    return true;
  } catch (e) { return false; }
}

export function onAppsChanged(cb) {
  window.addEventListener('tablet-apps', cb);
  return () => window.removeEventListener('tablet-apps', cb);
}

// ---- Which apps get used: counted on this screen only, so the favourites come first ----
const USE_KEY = 'apps.used.v1';
function readUse() {
  try {
    const u = JSON.parse(localStorage.getItem(USE_KEY) || '{}');
    return u && typeof u === 'object' && !Array.isArray(u) ? u : {};
  } catch (e) { return {}; }
}

/** Count one more opening of `pkg`. */
export function noteOpened(pkg) {
  const u = readUse();
  u[pkg] = { n: ((u[pkg] && u[pkg].n) || 0) + 1, at: Date.now() };
  // Apps that were taken off long ago don't pile up for ever.
  const keys = Object.keys(u);
  if (keys.length > 60) keys.sort((a, b) => (u[a].at || 0) - (u[b].at || 0)).slice(0, keys.length - 60).forEach((k) => { delete u[k]; });
  try { localStorage.setItem(USE_KEY, JSON.stringify(u)); } catch (e) { /* storage off: order stays as it was */ }
}

/** The same apps, most-opened first; ties keep Android's order. */
export function byUse(list) {
  const u = readUse();
  const n = (a) => (u[a.pkg] && u[a.pkg].n) || 0;
  return list.map((a, i) => ({ a, i })).sort((x, y) => n(y.a) - n(x.a) || x.i - y.i).map((x) => x.a);
}
