import { getFamily, familyName } from './family.js';
import { getPhotos } from './tablet-photos.js';

const N = () => window.TabletNative;
const onTablet = () => !!(N() && N().notes);

const KEY = 'messages.v1';
const META_KEY = 'messages.meta.v1';
const DRAFT_KEY = 'messages.draft.v1';
const MAX = 60;
const MIN = 60 * 1000, HOUR = 60 * MIN, DAY = 24 * HOUR;

export const MAXLEN = 500;
export const ARCHIVE_DAYS = 14;

export const QUICK_NOTES = [
  'Back soon', 'Back at 6', 'Dinner’s in the oven', 'Call me', 'Walked the dog',
  'Dog has been fed', 'Gone to the shop', 'Love you!',
];

export function members() {
  const people = getFamily().people;
  return people.length ? people : ['Me'];
}

export const noMembers = () => !getFamily().people.length;

export const household = () => familyName();

function readMeta() {
  try {
    const m = JSON.parse(localStorage.getItem(META_KEY) || '{}');
    return m && typeof m === 'object' && !Array.isArray(m) ? m : {};
  } catch { return {}; }
}
function writeMeta(m) {
  try { localStorage.setItem(META_KEY, JSON.stringify(m)); } catch { }
}
function patchMeta(id, patch) {
  const all = readMeta();
  const m = { ...(all[id] || {}) };
  Object.keys(patch).forEach((k) => { if (patch[k] === undefined || patch[k] === null || patch[k] === false) delete m[k]; else m[k] = patch[k]; });
  if (Object.keys(m).length) all[id] = m; else delete all[id];
  writeMeta(all);
}
function pruneMeta(ids) {
  const all = readMeta();
  let changed = false;
  Object.keys(all).forEach((id) => { if (!ids.has(id)) { delete all[id]; changed = true; } });
  if (changed) writeMeta(all);
}

export const REACTIONS = [
  { key: 'love', label: 'Love it' },
  { key: 'doing', label: 'I’ll do it' },
  { key: 'thanks', label: 'Thank you' },
];
const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
const names = (list) => (Array.isArray(list) ? list.filter((n) => typeof n === 'string').slice(0, 12) : []);
function cleanReactions(re) {
  const out = {};
  REACTIONS.forEach((r) => { out[r.key] = names(re && re[r.key]); });
  return out;
}
function flip(list, who, on) {
  const has = list.some((n) => same(n, who));
  const want = on === undefined ? !has : !!on;
  if (want === has) return list;
  return want ? list.concat([String(who)]) : list.filter((n) => !same(n, who));
}

function fromNative(n) {
  const photos = n.photo ? getPhotos() : [];
  const p = n.photo ? photos.find((x) => x.id === n.photo) : null;
  const text = n.photo && !p && !String(n.text || '').trim() ? '(the photo was removed)' : n.text;
  return {
    id: n.id, who: n.who, household: household(), text, at: n.at,
    photo: p ? p.src : null, replyTo: n.replyTo || null,
    loved: (n.love || 0) > 0, seen: !!n.read,
  };
}

function seed() {
  const now = Date.now();
  return [
    { who: 'Alex', at: now - 20 * MIN, text: 'Turkey is ordered! Pick up Wed after 3' },
    { who: 'Jordan', at: now - 2 * HOUR, text: 'Running late, start dinner without me' },
    { who: 'Alex', at: now - 1 * DAY - 3 * HOUR, text: 'Out of milk + eggs!!' },
    { who: 'Jordan', at: now - 3 * DAY, text: 'Plumber is coming Thursday morning. Someone needs to be home by 9.' },
  ].map((m, i) => ({ id: `seed-${i}`, household: household(), photo: null, loved: false, seen: i > 0, ...m }));
}

function saveLocal(list) {
  list = list.slice(0, MAX);
  for (;;) {
    try { localStorage.setItem(KEY, JSON.stringify(list)); return true; }
    catch (err) {
      const withPhoto = [...list].reverse().find((m) => m.photo);
      if (withPhoto) withPhoto.photo = null;
      else if (list.length > 1) list.pop();
      else return false;
    }
  }
}

function loadLocal() {
  let list = null;
  try { list = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { list = null; }
  if (!Array.isArray(list)) { list = seed(); saveLocal(list); }
  return list.filter((m) => m && m.id);
}

function loadBase() {
  if (onTablet()) {
    try { return JSON.parse(N().notes()).map(fromNative); } catch { return null; }
  }
  return loadLocal();
}

export function loadMessages() {
  const base = loadBase();
  if (!base) return [];
  const meta = readMeta();
  const list = base.map((m) => {
    const x = meta[m.id] || {};
    return {
      ...m,
      seen: !!(m.seen || x.seen),
      loved: x.lv ? cleanReactions(x.re).love.length > 0 : !!m.loved,
      pinned: !!x.pinned,
      done: x.done || null,
      for: x.for || m.for || null,
      reactions: cleanReactions(x.re),
      seenBy: names(x.saw),
    };
  });
  pruneMeta(new Set(list.map((m) => m.id)));
  return list.sort((a, b) => b.at - a.at);
}

export function postMessage({ who, text, photo = null, replyTo = null, forWho = null, replyToId = null }) {
  if (replyToId && !noMembers()) updateMessage(replyToId, { sawBy: { who, on: true } });
  text = String(text || '').slice(0, MAXLEN);
  if (onTablet()) {
    let id = '';
    try { id = N().addNote(who, text, photo || '', replyTo || ''); } catch { id = ''; }
    if (!id) return null;
    patchMeta(id, { seen: 1, for: forWho || null });
    return loadMessages().find((m) => m.id === id) || null;
  }
  const list = loadLocal();
  const msg = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    who, household: household(), text, photo, replyTo, at: Date.now(), loved: false, seen: true,
  };
  list.unshift(msg);
  saveLocal(list);
  if (forWho) patchMeta(msg.id, { for: forWho });
  return loadMessages().find((m) => m.id === msg.id) || msg;
}

export function updateMessage(id, patch) {
  const extra = {};
  const was = readMeta()[id] || {};
  if (patch.react && REACTIONS.some((r) => r.key === patch.react.kind)) {
    const re = cleanReactions(was.re);
    const before = re[patch.react.kind].length;
    re[patch.react.kind] = flip(re[patch.react.kind], patch.react.who || '', patch.react.on);
    extra.re = REACTIONS.some((r) => re[r.key].length) ? re : null;
    if (patch.react.kind === 'love') extra.lv = 1;
    if (patch.react.kind === 'love' && !before && re.love.length) patch = Object.assign({}, patch, { loved: true });
  }
  if (patch.sawBy && patch.sawBy.who) {
    const saw = flip(names(was.saw), patch.sawBy.who, patch.sawBy.on);
    extra.saw = saw.length ? saw : null;
  }
  if (patch.seen) extra.seen = 1;
  if ('pinned' in patch) extra.pinned = patch.pinned ? 1 : null;
  if ('done' in patch) extra.done = patch.done ? Date.now() : null;
  if (Object.keys(extra).length) patchMeta(id, extra);
  if (onTablet()) {
    try { if (patch.loved) N().loveNote(id); } catch { }
    if (patch.seen && !loadMessages().some((m) => !m.seen)) { try { N().markNotesRead(); } catch { } }
    return loadMessages().find((m) => m.id === id);
  }
  const list = loadLocal();
  const m = list.find((x) => x.id === id);
  if (m) {
    if (patch.loved) m.loved = true;
    if (patch.seen) m.seen = true;
    saveLocal(list);
  }
  return loadMessages().find((x) => x.id === id);
}

export function deleteMessage(id) {
  let gone = false;
  if (onTablet()) {
    if (!N().deleteNote) return false;
    try { gone = !!N().deleteNote(id); } catch (e) { gone = false; }
  } else {
    const list = loadLocal();
    const left = list.filter((m) => m.id !== id);
    gone = left.length !== list.length && saveLocal(left);
  }
  if (gone) patchMeta(id, { seen: null, pinned: null, done: null, for: null, re: null, saw: null, lv: null });
  return gone;
}

export const canDelete = () => !onTablet() || !!N().deleteNote;

export function unreadCount() {
  return loadMessages().filter((m) => !m.seen).length;
}

export function onMessagesChanged(cb) {
  window.addEventListener('tablet-notes', cb);
  return () => window.removeEventListener('tablet-notes', cb);
}

export const isOld = (m, now = Date.now()) => m.seen && !m.pinned && now - m.at > ARCHIVE_DAYS * DAY;

export function loadDraft() {
  try { const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); return d && typeof d.text === 'string' ? d : null; } catch { return null; }
}
export function saveDraft(d) {
  try {
    if (d && d.text && d.text.trim()) localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    else localStorage.removeItem(DRAFT_KEY);
  } catch { }
}

const clock = (d) => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

export function when(at) {
  const diff = Date.now() - at;
  if (diff < MIN) return 'Just now';
  if (diff < HOUR) return `${Math.floor(diff / MIN)} min ago`;
  const d = new Date(at), today = new Date(); today.setHours(0, 0, 0, 0);
  const days = Math.round((today - new Date(d).setHours(0, 0, 0, 0)) / DAY);
  if (days <= 0) return `Today · ${clock(d)}`;
  if (days === 1) return `Yesterday · ${clock(d)}`;
  if (days < 7) return `${d.toLocaleDateString('en-US', { weekday: 'long' })} · ${clock(d)}`;
  const opts = { month: 'short', day: 'numeric' };
  if (d.getFullYear() !== today.getFullYear()) opts.year = 'numeric';
  return d.toLocaleDateString('en-US', opts);
}

export function fullWhen(at) {
  const d = new Date(at);
  const opts = { weekday: 'long', month: 'short', day: 'numeric' };
  if (d.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric';
  return `${d.toLocaleDateString('en-US', opts)} · ${clock(d)}`;
}

let emojiRe = null;
try { emojiRe = new RegExp('^(?:\\p{Extended_Pictographic}|\\p{Emoji_Modifier}|\\p{Regional_Indicator}|\\u200d|\\ufe0f|\\s)+$', 'u'); } catch { emojiRe = null; }
export const emojiOnly = (text) => {
  const t = String(text || '').trim();
  return !!(emojiRe && t && t.length <= 24 && emojiRe.test(t) && /[^\s‍️]/.test(t));
};

export function shrinkPhoto(file, max = 1600) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}
