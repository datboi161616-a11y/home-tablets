// The Car screen's data: which paired Bluetooth stereo is the household's car, the home
// address and a few saved places, and what the Android app says right now (Car.java):
// is the car's stereo connected, is there internet (the phone's hotspot), GPS, Maps.
// Saved on this screen only, like everything else.
const KEY = 'car.v1'; // { car: { name, address }, home: '', places: [{ name, to }], recent: [to] }
const MAX_PLACES = 8;
const MAX_RECENT = 5;

const N = () => (window.TabletNative && window.TabletNative.carStatus ? window.TabletNative : null);
/** On a kitchen display whose app is new enough (or the PC preview, with made-up answers). */
export const canDrive = () => !window.TabletNative || !!N();
export const isPreview = () => !window.TabletNative;

function read() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || 'null') || {};
    return { car: d.car && d.car.address ? d.car : null, home: String(d.home || ''), places: Array.isArray(d.places) ? d.places : [], recent: Array.isArray(d.recent) ? d.recent : [] };
  } catch (e) { return { car: null, home: '', places: [], recent: [] }; }
}
function write(d) {
  try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* storage full */ }
  window.dispatchEvent(new Event('car-changed'));
}
export const load = read;
export const isSetUp = () => !!read().car;
export function setCar(device) { const d = read(); d.car = device ? { name: device.name, address: device.address } : null; write(d); }
export function setHome(address) { const d = read(); d.home = String(address || '').trim().slice(0, 120); write(d); }
export function addPlace(name, to) {
  const d = read();
  const n = String(name || '').trim().slice(0, 24);
  const t = String(to || '').trim().slice(0, 120);
  if (!n || !t || d.places.length >= MAX_PLACES) return false;
  d.places = d.places.filter((p) => p.name.toLowerCase() !== n.toLowerCase()).concat([{ name: n, to: t }]);
  write(d);
  return true;
}
export function removePlace(name) { const d = read(); d.places = d.places.filter((p) => p.name !== name); write(d); }

/** What Android says now: { bluetooth, playing: [{name, address}], paired: [{name, address, audio}], gps, maps, online }. */
export function status() {
  let s = null;
  if (N()) { try { s = JSON.parse(N().carStatus() || '{}'); } catch (e) { s = {}; } }
  // The PC preview: a car that's paired (and connected once it's been chosen), so the screens can be seen.
  else s = window.__carPreview || { bluetooth: 'on', playing: read().car ? [read().car] : [], paired: [{ name: 'My Car Stereo', address: 'AA:BB:CC:00:11:22', audio: true }, { name: 'Kitchen speaker', address: 'AA:BB:CC:00:11:33', audio: true }], gps: true, maps: true };
  let net = navigator.onLine ? 'online' : 'off';
  try { if (window.TabletNative && window.TabletNative.network) net = window.TabletNative.network(); } catch (e) { /* older app */ }
  return { bluetooth: s.bluetooth || 'none', playing: s.playing || [], paired: s.paired || [], gps: !!s.gps, maps: !!s.maps, online: net === 'online' };
}
/** Is the household's car the speaker right now? */
export function connected(s = status()) {
  const car = read().car;
  return !!car && s.playing.some((p) => p.address === car.address);
}

/** Directions to an address or place ("" = just the map). False when Maps can't open. */
export function openMaps(to) {
  const t = String(to || '').trim();
  if (t) { const d = read(); d.recent = [t].concat(d.recent.filter((x) => x.toLowerCase() !== t.toLowerCase())).slice(0, MAX_RECENT); write(d); }
  if (!N() || !N().openMaps) return isPreview();
  try { return !!N().openMaps(t); } catch (e) { return false; }
}
export const bluetoothSettings = () => { if (N() && N().bluetoothSettings) N().bluetoothSettings(); };
export const wifiSettings = () => { if (window.TabletNative && window.TabletNative.wifiSettings) window.TabletNative.wifiSettings(); };

export function onChanged(cb) {
  window.addEventListener('tablet-car', cb);
  window.addEventListener('car-changed', cb);
  return () => { window.removeEventListener('tablet-car', cb); window.removeEventListener('car-changed', cb); };
}

// ---- the Menu ------------------------------------------------------------------------------
export function menuCard() {
  const car = read().car;
  return {
    title: 'Car',
    lines: [!car ? 'Maps and music on the road' : connected() ? `Connected to ${car.name}` : `Ready for ${car.name}`],
    badge: 0,
    action: car ? { label: 'Open', href: '#/car' } : { label: 'Set it up', href: '#/car/setup' },
  };
}
export const menuCardLook = { bg: 'linear-gradient(180deg,#1B2B45 0%,#0E1626 100%)', ink: '#FFFFFF', soft: '#B9C8E0' };
export const homeLine = () => null;

// ---- getting in the car ----------------------------------------------------------------------
// The car's stereo connecting opens the Car screen by itself; it dropping (the car switched
// off) goes back Home. Only for the household's own car, and only on a change.
let was = null;
export function watchCar() {
  if (!N()) return;
  was = connected();
  window.addEventListener('tablet-car', () => {
    const now = connected();
    if (now === was) return;
    was = now;
    const here = location.hash.replace(/^#\/?/, '').split('/')[0];
    if (now && here !== 'car') location.hash = '#/car';
    else if (!now && here === 'car') location.hash = '#/home';
  });
}
