const KEY = 'manual.v1';
const EVENT = 'manual-changed';
export const MAX_ENTRIES = 200;
export const MAX_PHOTOS = 2;

export const SECTIONS = [
  { id: 'shutoffs', title: 'Shut-offs' },
  { id: 'numbers', title: 'Numbers' },
  { id: 'appliances', title: 'Appliances' },
  { id: 'paint', title: 'Paint' },
  { id: 'filters', title: 'Filters' },
  { id: 'other', title: 'Other' },
];
const SECTION_IDS = SECTIONS.map((s) => s.id);
export const sectionTitle = (id) => (SECTIONS.find((s) => s.id === id) || { title: '' }).title;
export const FINISHES = ['Flat', 'Matte', 'Eggshell', 'Satin', 'Semi-gloss', 'High gloss'];
export const EVERY = [0, 1, 2, 3, 6, 12];
export const everyWords = (n) => (!n ? 'Never' : n === 12 ? '1 year' : n === 1 ? '1 month' : `${n} months`);

const pad = (n) => String(n).padStart(2, '0');
export const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const isIso = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
export const fromIso = (s) => { const p = String(s).split('-').map(Number); return new Date(p[0], (p[1] || 1) - 1, p[2] || 1); };
const asIso = (day) => (typeof day === 'string' ? day : isoDay(day || new Date()));
export function daysBetween(from, to) {
  return Math.round((fromIso(asIso(to)) - fromIso(asIso(from))) / 864e5);
}
export function addMonths(iso, n) {
  const d = fromIso(iso);
  const last = new Date(d.getFullYear(), d.getMonth() + n + 1, 0).getDate();
  return isoDay(new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), last)));
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function dayWords(iso, year = false) {
  if (!isIso(iso)) return '';
  const d = fromIso(iso);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}${year ? `, ${d.getFullYear()}` : ''}`;
}

export const wifiEscape = (s) => String(s == null ? '' : s).replace(/([\\;,:"])/g, '\\$1');
export function wifiText(wifi) {
  const ssid = String((wifi && wifi.ssid) || '');
  const password = String((wifi && wifi.password) || '');
  if (!ssid) return '';
  return password ? `WIFI:T:WPA;S:${wifiEscape(ssid)};P:${wifiEscape(password)};;` : `WIFI:T:nopass;S:${wifiEscape(ssid)};;`;
}

const text = (s, max) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, max);
export function cleanEntry(e) {
  if (!e) return null;
  const section = SECTION_IDS.indexOf(e.section) >= 0 ? e.section : 'other';
  const out = { id: String(e.id || ''), section, name: text(e.name, 40), note: text(e.note, 80), photos: [], updated: Number(e.updated) || 0 };
  if (section === 'shutoffs' || section === 'other' || section === 'paint') out.where = text(e.where, 60);
  if (section === 'shutoffs' || section === 'other' || section === 'appliances') {
    out.photos = (Array.isArray(e.photos) ? e.photos : []).map(String).filter(Boolean).slice(0, MAX_PHOTOS);
  }
  if (section === 'numbers') out.phone = text(e.phone, 24);
  if (section === 'appliances') { out.model = text(e.model, 40); out.warranty = isIso(e.warranty) ? e.warranty : ''; }
  if (section === 'paint') {
    out.color = /^#[0-9a-f]{6}$/i.test(e.color || '') ? e.color.toUpperCase() : '#DCD3C6';
    out.code = text(e.code, 20); out.finish = text(e.finish, 20); out.brand = text(e.brand, 30);
    if (!out.name) out.name = out.where;
  }
  if (section === 'filters') {
    out.size = text(e.size, 20);
    out.every = EVERY.indexOf(Number(e.every)) >= 0 ? Number(e.every) : 0;
    out.changed = isIso(e.changed) ? e.changed : '';
  }
  return out.name ? out : null;
}
function cleanWifi(w) {
  const ssid = String((w && w.ssid) || '').slice(0, 32);
  return ssid.trim() ? { ssid, password: String((w && w.password) || '').slice(0, 63) } : null;
}

let seen = { raw: null, state: { wifi: null, entries: [] } };
export function manual() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch (e) { }
  if (raw !== seen.raw || raw == null) {
    let state = { wifi: null, entries: [] };
    try {
      const j = JSON.parse(raw || '{}') || {};
      state = { wifi: cleanWifi(j.wifi), entries: (Array.isArray(j.entries) ? j.entries : []).map(cleanEntry).filter((e) => e && e.id).slice(0, MAX_ENTRIES) };
    } catch (e) { }
    seen = { raw, state };
  }
  return seen.state;
}
function write(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch (e) { throw new Error('No room left to save'); }
  window.dispatchEvent(new Event(EVENT));
}
export const entries = (section) => manual().entries.filter((e) => !section || e.section === section);
export const isEmpty = () => { const m = manual(); return !m.wifi && !m.entries.length; };

export function saveWifi(wifi) {
  const m = manual();
  write({ wifi: cleanWifi(wifi), entries: m.entries });
  return m.wifi;
}
export function saveEntry(e) {
  const m = manual();
  const id = e.id || `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const clean = cleanEntry(Object.assign({}, e, { id, updated: Date.now() }));
  if (!clean) throw new Error('Name it first');
  const list = m.entries.slice();
  const i = list.findIndex((x) => x.id === id);
  if (i >= 0) list[i] = clean;
  else {
    if (list.length >= MAX_ENTRIES) throw new Error('The manual is full');
    list.push(clean);
  }
  write({ wifi: m.wifi, entries: list });
  return clean;
}
export function removeEntry(id) {
  const m = manual();
  const index = m.entries.findIndex((x) => x.id === id);
  if (index < 0) return null;
  const entry = m.entries[index];
  write({ wifi: m.wifi, entries: m.entries.filter((x) => x.id !== id) });
  return { entry, index };
}
export function putBack(removed) {
  if (!removed || !removed.entry) return;
  const m = manual();
  const list = m.entries.filter((x) => x.id !== removed.entry.id);
  list.splice(Math.min(removed.index, list.length), 0, removed.entry);
  write({ wifi: m.wifi, entries: list });
}
export function markChanged(id, day) {
  const m = manual();
  const e = m.entries.find((x) => x.id === id);
  if (!e || e.section !== 'filters') return '';
  const before = e.changed || '';
  const changed = day === '' ? '' : asIso(day);
  write({ wifi: m.wifi, entries: m.entries.map((x) => (x.id === id ? Object.assign({}, x, { changed, updated: Date.now() }) : x)) });
  return before;
}

export function nextChange(e) {
  if (!e || e.section !== 'filters' || !e.every || !e.changed) return '';
  return addMonths(e.changed, e.every);
}
export function filterDates(list, today) {
  const now = asIso(today);
  return list.filter((e) => nextChange(e)).map((e) => ({ entry: e, next: nextChange(e), days: daysBetween(now, nextChange(e)) }))
    .sort((a, b) => a.days - b.days);
}
export function nextWarranty(list, today) {
  const now = asIso(today);
  const left = list.filter((e) => e.section === 'appliances' && e.warranty && e.warranty >= now)
    .map((e) => ({ entry: e, days: daysBetween(now, e.warranty) })).sort((a, b) => a.days - b.days);
  return left[0] || null;
}

const filterName = (name) => (/filter|batter|alarm/i.test(name) ? name : `${name} filter`);

export function homeLineFor(state, today) {
  const due = filterDates(state.entries, today).filter((f) => f.days <= 0)[0];
  if (due) {
    return { text: `Change ${filterName(due.entry.name)}`, href: '#/manual/filters', tone: due.days < 0 ? 'late' : 'due', id: due.entry.id };
  }
  const w = nextWarranty(state.entries, today);
  if (w && w.days <= 30) {
    return { text: `${w.entry.name} warranty ends ${dayWords(w.entry.warranty)}`, href: '#/manual/appliances', tone: 'info' };
  }
  return null;
}
export function homeLine(today) {
  const line = homeLineFor(manual(), today);
  if (!line) return null;
  const out = { text: line.text, href: line.href, tone: line.tone };
  if (line.id) out.done = () => { markChanged(line.id); };
  return out;
}

export function menuCardFor(state, today) {
  const list = state.entries;
  if (!state.wifi && !list.length) return { title: 'House manual', lines: [], badge: 0, action: { label: '+ Add', href: '#/manual/add' } };
  const lines = [];
  const dates = filterDates(list, today);
  const due = dates.filter((f) => f.days <= 0);
  if (due.length) lines.push(`Change ${filterName(due[0].entry.name)}`);
  const w = nextWarranty(list, today);
  if (w && w.days <= 30) lines.push(`${w.entry.name} warranty · ${dayWords(w.entry.warranty)}`);
  if (state.wifi) lines.push(`Wi-Fi · ${state.wifi.ssid}`);
  if (!due.length && dates.length) lines.push(`${filterName(dates[0].entry.name)} · ${dayWords(dates[0].next)}`);
  SECTIONS.forEach((s) => {
    const n = list.filter((e) => e.section === s.id).length;
    if (n && s.id !== 'filters') lines.push(`${s.title} · ${n}`);
  });
  return { title: 'House manual', lines: lines.slice(0, 4), badge: due.length };
}
export const menuCard = (today) => menuCardFor(manual(), today);

export function onChanged(cb) {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}
