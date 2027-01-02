import { extraOn } from './extras.js';
import { feature } from './features.js';

const KEY = 'car.v1';

const N = () => (window.TabletNative && window.TabletNative.carStatus ? window.TabletNative : null);
export const canDrive = () => !window.TabletNative || !!N();
export const isPreview = () => !window.TabletNative;

function read() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || 'null') || {};
    return { car: d.car && d.car.address ? d.car : null };
  } catch (e) { return { car: null }; }
}
function write(d) {
  try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { }
  window.dispatchEvent(new Event('car-changed'));
}
export const load = read;
export const isSetUp = () => !!read().car;
export function setCar(device) { const d = read(); d.car = device ? { name: device.name, address: device.address } : null; write(d); }

export function status() {
  let s = null;
  if (N()) { try { s = JSON.parse(N().carStatus() || '{}'); } catch (e) { s = {}; } }
  else s = window.__carPreview || { bluetooth: 'on', playing: read().car ? [read().car] : [], paired: [{ name: 'My Car Stereo', address: 'AA:BB:CC:00:11:22', audio: true }, { name: 'Kitchen speaker', address: 'AA:BB:CC:00:11:33', audio: true }], gps: true, maps: true };
  let net = navigator.onLine ? 'online' : 'off';
  try { if (window.TabletNative && window.TabletNative.network) net = window.TabletNative.network(); } catch (e) { }
  return { bluetooth: s.bluetooth || 'none', playing: s.playing || [], paired: s.paired || [], gps: !!s.gps, maps: !!s.maps, online: net === 'online' };
}
export function connected(s = status()) {
  const car = read().car;
  return !!car && s.playing.some((p) => p.address === car.address);
}

export const bluetoothSettings = () => { if (N() && N().bluetoothSettings) N().bluetoothSettings(); };
export const wifiSettings = () => { if (window.TabletNative && window.TabletNative.wifiSettings) window.TabletNative.wifiSettings(); };

export function onChanged(cb) {
  window.addEventListener('tablet-car', cb);
  window.addEventListener('car-changed', cb);
  return () => { window.removeEventListener('tablet-car', cb); window.removeEventListener('car-changed', cb); };
}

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

const STAY = ['welcome', 'camera', 'recipe', 'myrecipe'];
let was = null;
export function watchCar() {
  if (!N()) return;
  was = connected();
  window.addEventListener('tablet-car', () => {
    const now = connected();
    if (now === was) return;
    was = now;
    const here = location.hash.replace(/^#\/?/, '').split('/')[0];
    let toured = true;
    try { toured = !!localStorage.getItem('welcome.done.v1'); } catch (e) { }
    const touring = !!document.querySelector('[data-tu-bub]');
    if (now && (!extraOn('car') || !feature('apps') || !toured || touring || STAY.indexOf(here) >= 0)) return;
    if (now && here !== 'car') location.hash = '#/car';
    else if (!now && here === 'car') location.hash = '#/home';
  });
}
