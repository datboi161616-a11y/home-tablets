import { profile } from '../config.js';

const DEFAULTS = {
  family: { apps: true, camera: true },
  tom: { apps: false, camera: false },
};

let cached = null;

function asSwitch(v) {
  if (typeof v === 'boolean') return v;
  if (v === 1 || v === 0) return !!v;
  if (typeof v === 'string') {
    const s = v.trim().toLowerCase();
    if (s === 'true' || s === 'on' || s === '1') return true;
    if (s === 'false' || s === 'off' || s === '0') return false;
  }
  return undefined;
}

function load() {
  const out = Object.assign({}, DEFAULTS[profile] || DEFAULTS.family);
  const n = window.TabletNative;
  try {
    if (n && n.features) {
      const saved = JSON.parse(n.features());
      if (saved && typeof saved === 'object') {
        Object.keys(saved).forEach((k) => { const v = asSwitch(saved[k]); if (v !== undefined) out[k] = v; });
      }
    }
  } catch (e) { }
  if (n && !n.appList) out.apps = false;
  return out;
}

export function feature(name) {
  if (!cached) cached = load();
  return !!cached[name];
}
