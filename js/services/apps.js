const N = () => window.TabletNative;

export const hasApps = () => !!(N() && N().appList);
export const isPreview = () => !N();

const SAMPLE = [
  { pkg: 'com.google.android.youtube', label: 'YouTube', color: '#FF0033', icon: 'data/app-icons/youtube.png' },
  { pkg: 'com.spotify.music', label: 'Spotify', color: '#1DB954', icon: 'data/app-icons/spotify.png' },
  { pkg: 'com.netflix.mediaclient', label: 'Netflix', color: '#E50914', icon: 'data/app-icons/netflix.png' },
  { pkg: 'us.zoom.videomeetings', label: 'Zoom', color: '#0B5CFF', icon: 'data/app-icons/zoom.png' },
  { pkg: 'com.whatsapp', label: 'WhatsApp', color: '#25D366', icon: 'data/app-icons/whatsapp.png' },
];

function nameFromPkg(pkg) {
  const skip = ['com', 'org', 'net', 'us', 'tv', 'android', 'app', 'apps', 'mobile', 'client', 'mediaclient', 'music', 'google'];
  const parts = String(pkg || '').split('.').filter((x) => x && skip.indexOf(x) < 0);
  const w = parts[0] || String(pkg || 'App');
  return w.charAt(0).toUpperCase() + w.slice(1);
}

let kept = null;
let beenAway = false;
addEventListener('tablet-apps', () => { kept = null; });
document.addEventListener('visibilitychange', () => { if (document.hidden) beenAway = true; });

export function getApps(sure) {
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

export function openApp(pkg) {
  if (!hasApps()) return false;
  try { return !!N().openApp(pkg); } catch (e) { return false; }
}

export const canUpdateApps = () => !!(N() && N().updateApps);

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

const USE_KEY = 'apps.used.v1';
function readUse() {
  try {
    const u = JSON.parse(localStorage.getItem(USE_KEY) || '{}');
    return u && typeof u === 'object' && !Array.isArray(u) ? u : {};
  } catch (e) { return {}; }
}

export function noteOpened(pkg) {
  const u = readUse();
  u[pkg] = { n: ((u[pkg] && u[pkg].n) || 0) + 1, at: Date.now() };
  const keys = Object.keys(u);
  if (keys.length > 60) keys.sort((a, b) => (u[a].at || 0) - (u[b].at || 0)).slice(0, keys.length - 60).forEach((k) => { delete u[k]; });
  try { localStorage.setItem(USE_KEY, JSON.stringify(u)); } catch (e) { }
}

export function byUse(list) {
  const u = readUse();
  const n = (a) => (u[a.pkg] && u[a.pkg].n) || 0;
  return list.map((a, i) => ({ a, i })).sort((x, y) => n(y.a) - n(x.a) || x.i - y.i).map((x) => x.a);
}
