import { feature } from './features.js';

const KEY = 'extras.v1';
const PICKED_KEY = 'extras.picked.v1';

export const EXTRAS = [
  { id: 'bills', name: 'Bills', bg: '#1F4D3A', ink: '#FFFFFF', soft: '#CDE8D8', load: () => import('./bills-data.js') },
  { id: 'chores', name: 'Chores', bg: '#2C3E63', ink: '#FFFFFF', soft: '#CFD9F0', load: () => import('./chores-data.js') },
  { id: 'care', name: 'Plants & pets', bg: '#FFF8EC', ink: '#1E3A26', soft: '#5E7A4E', load: () => import('./care-data.js') },
  { id: 'trips', name: 'Trips', bg: '#1F2A44', ink: '#FFFFFF', soft: '#D8DEEE', load: () => import('./trips-data.js') },
  { id: 'datenight', name: 'Date night', bg: '#4A1F35', ink: '#FFF3EC', soft: '#F0BFCB', load: () => import('./datenight-data.js') },
  { id: 'question', name: 'Question of the day', bg: '#1B2440', ink: '#FFFFFF', soft: '#CFD6EE', load: () => import('./question-data.js') },
  { id: 'photoweek', name: 'Photo of the week', bg: '#F6F1E9', ink: '#22303F', soft: '#6E6A60', load: () => import('./photoweek-data.js') },
  { id: 'manual', name: 'House manual', bg: '#1E3A5F', ink: '#FFFFFF', soft: '#CFE0F2', load: () => import('./manual-data.js') },
  { id: 'car', name: 'Car', bg: '#12203A', ink: '#FFFFFF', soft: '#B9C8E0', needs: 'carStatus', load: () => import('./car-data.js') },
];

function offList() {
  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); return s && Array.isArray(s.off) ? s.off : []; } catch (e) { return []; }
}
export const extraOn = (id) => offList().indexOf(id) < 0;
export function setExtra(id, on) {
  const off = offList().filter((x) => x !== id);
  if (!on) off.push(id);
  try { localStorage.setItem(KEY, JSON.stringify({ off })); } catch (e) { }
  window.dispatchEvent(new Event('extras-changed'));
}
export const picked = () => { try { const p = JSON.parse(localStorage.getItem(PICKED_KEY) || '[]'); return Array.isArray(p) ? p : []; } catch (e) { return []; } };
export function pickExtras(ids) {
  if (!ids.length) return;
  try { localStorage.setItem(PICKED_KEY, JSON.stringify(picked().filter((x) => ids.indexOf(x) < 0).concat(ids))); } catch (e) { }
  ids.forEach((id) => setExtra(id, true));
}
const USED = {
  bills: (d) => d.bills && d.bills.length,
  chores: (d) => d.chores && d.chores.length,
  manual: (d) => d.wifi || (d.entries && d.entries.length),
  trips: (d) => d.trips && d.trips.length,
  datenight: (d) => (d.plans && d.plans.length) || (d.mine && d.mine.length),
  question: (d) => d.days && Object.keys(d.days).length,
  photoweek: (d) => d.picks && Object.keys(d.picks).length,
  care: (d) => d.items && d.items.length,
  car: (d) => d.car && d.car.address,
};
export function extraUsed(id) {
  try {
    const d = JSON.parse(localStorage.getItem(`${id}.v1`) || 'null');
    return !!(d && USED[id] && USED[id](d));
  } catch (e) { return false; }
}

export const extrasOn = () => EXTRAS.filter((x) => extraOn(x.id) && (!x.needs || !window.TabletNative || window.TabletNative[x.needs])
  && (x.id !== 'car' || feature('apps')));

const TONE = { late: 0, due: 1, info: 2 };
export async function topHomeLine() {
  const lines = await Promise.all(extrasOn().map((x) => x.load().then((m) => {
    const l = m.homeLine ? m.homeLine() : null;
    return l && l.text ? Object.assign({ id: x.id }, l) : null;
  }).catch(() => null)));
  const have = lines.filter(Boolean).sort((a, b) => (TONE[a.tone] == null ? 3 : TONE[a.tone]) - (TONE[b.tone] == null ? 3 : TONE[b.tone]));
  if (have[0]) return have[0];
  const waiting = extrasOn().filter((x) => picked().indexOf(x.id) >= 0 && !extraUsed(x.id));
  const x = waiting[new Date().getDate() % (waiting.length || 1)];
  return x ? { id: x.id, text: `Ready when you are: ${x.name}`, href: `#/${x.id}`, tone: 'info' } : null;
}
