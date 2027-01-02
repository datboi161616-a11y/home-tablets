const KEY = 'display.v1';
const DEFAULTS = {
  brightness: null,
  clock24: false,
  night: true,
  nightFrom: 22,
  nightTo: 6,
  nightDim: 0.05,
  nightStyle: 'full',
  weekStart: 1,
  restMinutes: 10,
  restScreen: 'home',
  homeHideSecs: 10,
  drawing: 'fast',
  holiday: true,
  slideSecs: 60,
  photoZoom: true,
  photoCaptions: true,
  photoShuffle: false,
  photoClock: true,
  photoWeather: true,
  alarmSound: 'beeps',
  alarmMinutes: 2,
  alarmInsist: true,
  alarmHeadsUp: false,
  noteChime: true,
};

let now = null;

export function display() {
  if (!now) {
    try { now = Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { now = Object.assign({}, DEFAULTS); }
  }
  return now;
}

export function setDisplay(change) {
  now = Object.assign({}, display(), change);
  try { localStorage.setItem(KEY, JSON.stringify(now)); } catch (e) { }
  window.dispatchEvent(new Event('display-changed'));
  return now;
}

export function isNightNow(at = new Date()) {
  const s = display();
  if (!s.night) return false;
  const h = at.getHours();
  return s.nightFrom > s.nightTo ? (h >= s.nightFrom || h < s.nightTo) : (h >= s.nightFrom && h < s.nightTo);
}

const two = (n) => String(n).padStart(2, '0');
export function clockTime(d = new Date()) {
  const h = d.getHours();
  return display().clock24 ? `${two(h)}:${two(d.getMinutes())}` : `${((h + 11) % 12) + 1}:${two(d.getMinutes())}`;
}
export const clockAmPm = (d = new Date()) => (display().clock24 ? '' : d.getHours() < 12 ? 'AM' : 'PM');
export const timeText = (d = new Date()) => (display().clock24 ? clockTime(d) : `${clockTime(d)} ${clockAmPm(d)}`);
export const hourText = (h) => (display().clock24 ? `${two(h % 24)}:00` : `${((h + 11) % 12) + 1} ${h % 24 < 12 ? 'AM' : 'PM'}`);
export const minutesText = (m) => { const d = new Date(2000, 0, 1, Math.floor(m / 60), m % 60); return timeText(d); };

export function dayBrightness() {
  const b = display().brightness;
  return typeof b === 'number' ? Math.max(0.05, Math.min(1, b)) : -1;
}
export const nightBrightness = () => Math.max(0.01, Math.min(0.3, +display().nightDim || 0.05));
