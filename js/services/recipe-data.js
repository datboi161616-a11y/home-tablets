import { savedRecipes, toRecipe, parseStep, MEAL_NAMES } from './my-recipes.js';
import { isWebId, webEntries, loadWebRecipe, cachedWebRecipe, webIdeas } from './web-recipes.js';
import { plainRecipe, plainEntries } from './plain-meals.js';

const BASE = './data/recipes/';

export const CUISINE_COLORS = {
  american: '#35557F', italian: '#2E6B45', mexican: '#C2491F', chinese: '#A8322A',
  japanese: '#3F4F6B', thai: '#4F7A3A', indian: '#B5701A', mediterranean: '#2C6E8A',
  mine: '#1D2430', korean: '#8A3B5C', southern: '#7A4A2A', breakfast: '#C98A1E', lunch: '#3E7C6E', desserts: '#A84E73', weeknight: '#6B5B95',
};
export const cuisineColor = (id) => CUISINE_COLORS[id] || '#1D2430';

let indexP = null;
const cuisineP = {};
const byId = {};

async function getJson(name) {
  const res = await fetch(BASE + name, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`${name}: ${res.status}`);
  return res.json();
}

export function loadIndex() {
  if (!indexP) {
    indexP = getJson('index.json');
    indexP.catch(() => { indexP = null; });
  }
  return indexP.then(withMine);
}

export const loadKnown = () => loadIndex().catch(() => withMine({ cuisines: [], recipes: [] }));

function withMine(base) {
  const mine = savedRecipes().map(toRecipe);
  const types = Object.keys(MEAL_NAMES)
    .map((m) => ({ id: m, name: MEAL_NAMES[m], count: mine.filter((r) => r.type === m).length }))
    .filter((t) => t.count);
  const entries = mine.map((r) => ({ id: r.id, t: r.title, c: 'mine', ty: r.type, m: r.prep + r.cook, g: [], b: r.blurb, s: r.serves }));
  const ix = {
    cuisines: base.cuisines.concat([{ id: 'mine', name: 'My recipes', meal: 'mine', count: mine.length, types }]),
    recipes: base.recipes.concat(entries),
    byId: {},
  };
  webEntries().concat(plainEntries()).forEach((r) => { ix.byId[r.id] = r; });
  ix.recipes.forEach((r) => { ix.byId[r.id] = r; });
  return ix;
}

export function loadCuisine(id) {
  if (!cuisineP[id]) {
    cuisineP[id] = getJson(`${id}.json`).then((d) => {
      d.recipes.forEach((r) => { r.cuisine = d.id; byId[r.id] = r; });
      return d;
    });
    cuisineP[id].catch(() => { delete cuisineP[id]; });
  }
  return cuisineP[id];
}

export async function getRecipe(id) {
  if (!id) return null;
  if (/^my-/.test(id)) { const x = savedRecipes().find((r) => r.id === id); return x ? toRecipe(x) : null; }
  if (/^plain:/.test(id)) return plainRecipe(id);
  if (/^web:/.test(id)) return isWebId(id) ? loadWebRecipe(id) : null;
  if (byId[id]) return byId[id];
  const ix = await loadIndex();
  const e = ix.byId[id];
  if (!e) return null;
  await loadCuisine(e.c);
  return byId[id] || null;
}
export const cachedRecipe = (id) => byId[id] || (isWebId(id) ? cachedWebRecipe(id) : plainRecipe(id) || undefined);

export function withStepTimers(r) {
  if (!r || !r.steps || r.stepTimersAdded) return r;
  const steps = r.steps.map((s, n) => {
    if (s.timer || s.noTimer || typeof s.text !== 'string') return s;
    const p = parseStep(s.text);
    if (!p.timer || p.timer < 60) return s;
    return Object.assign({}, s, { timer: p.timer, timerLabel: p.timerLabel === 'Timer' ? `Step ${n + 1}` : p.timerLabel, guessed: true });
  });
  return Object.assign({}, r, { steps, stepTimersAdded: true });
}

const FRACS = [[0, ''], [0.125, '⅛'], [0.25, '¼'], [0.33, '⅓'], [0.5, '½'], [0.67, '⅔'], [0.75, '¾'], [1, '']];
export function fmtQty(q) {
  if (q == null) return '';
  let w = Math.floor(q);
  const f = q - w;
  let best = FRACS[0];
  FRACS.forEach((x) => { if (Math.abs(x[0] - f) < Math.abs(best[0] - f)) best = x; });
  if (best[0] === 1) { w += 1; best = FRACS[0]; }
  if (!w && !best[1]) return String(Math.round(q * 100) / 100);
  return `${w || ''}${best[1]}`;
}
const PLURAL = { clove: 'cloves', can: 'cans', jar: 'jars', pkg: 'pkgs', bunch: 'bunches', slice: 'slices',
  pinch: 'pinches', head: 'heads', stalk: 'stalks', sprig: 'sprigs', inch: 'inches', quart: 'quarts',
  pint: 'pints', dash: 'dashes', stick: 'sticks', piece: 'pieces', cup: 'cups' };
export const unitText = (u, q) => (q != null && q > 1 && PLURAL[u] ? PLURAL[u] : u);

const COUNTED = /^(|clove|can|jar|pkg|bunch|slice|head|stalk|sprig|stick|piece)$/;
export function scaledAmount(q, u, scale = 1) {
  if (q == null || scale === 1) return [q, u];
  let n = q * scale;
  if (COUNTED.test(u || '')) return [n < 3 ? Math.max(0.5, Math.round(n * 2) / 2) : Math.round(n), u];
  const even = (x, step) => Math.abs(x / step - Math.round(x / step)) < 0.04;
  if (u === 'tsp' && n >= 3 && even(n, 1.5)) { n /= 3; u = 'tbsp'; }
  if (u === 'tbsp' && n >= 4 && (even(n, 4) || n >= 12)) { n /= 16; u = 'cup'; }
  if (u === 'tbsp' && n < 1) { n *= 3; u = 'tsp'; }
  if (u === 'lb' && n < 0.25) { n *= 16; u = 'oz'; }
  if (u === 'oz' && n >= 16) { n /= 16; u = 'lb'; }
  return [n, u];
}

function countNoun(item, q, was) {
  const m = String(item).match(/^(.*?)([a-z]+)(\s*\(.*\))?$/i);
  if (!m) return item;
  let w = m[2];
  if (q <= 1 && was > 1) {
    if (/ies$/.test(w) && w.length > 4) w = `${w.slice(0, -3)}y`;
    else if (/(oes|ches|shes|xes)$/.test(w)) w = w.slice(0, -2);
    else if (/[^s]s$/.test(w)) w = w.slice(0, -1);
  } else if (q > 1 && was <= 1 && !/s$/.test(w)) {
    w = /[^aeiou]y$/.test(w) ? `${w.slice(0, -1)}ies` : /(o|ch|sh|x)$/.test(w) ? `${w}es` : `${w}s`;
  }
  return m[1] + w + (m[3] || '');
}

export function ingredientText(i, scale = 1) {
  if (typeof i === 'string') return i;
  const [q, u] = i.q == null ? [null, i.u] : scaledAmount(i.q, i.u, scale);
  const amt = q == null ? '' : `${fmtQty(q)} ${unitText(u, q)}`.trim();
  let item = i.item;
  if (q != null && !u && scale !== 1) item = countNoun(item, q, i.q);
  const base = amt ? `${amt} ${item}` : item.charAt(0).toUpperCase() + item.slice(1);
  return i.note ? `${base}, ${i.note}` : base;
}

export function fmtMinutes(m) {
  m = Math.round(+m || 0);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} hr ${r} min` : `${h} hr`;
}

export function metaLine(r, serves) {
  if (r.meta) return r.meta;
  return [`Serves ${serves || r.serves}`, r.prep ? `${fmtMinutes(r.prep)} prep` : '', r.cook ? `${fmtMinutes(r.cook)} cook` : '']
    .filter(Boolean).join(' · ');
}

const IDEA_KEY = 'recipes.idea.v1';
export async function dinnerIdea(date = new Date()) {
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  let kept = null;
  try { kept = JSON.parse(localStorage.getItem(IDEA_KEY) || 'null'); } catch (e) { kept = null; }
  if (kept && kept.day === day && kept.e && isWebId(kept.e.id)) return kept.e;
  const list = webIdeas('dinner');
  if (!list.length) return null;
  const e = list[(day * 37) % list.length];
  try { localStorage.setItem(IDEA_KEY, JSON.stringify({ day, e })); } catch (er) { }
  return e;
}

const COOKED_KEY = 'recipes.cooked.v1';
export function cookedList() {
  try { return (JSON.parse(localStorage.getItem(COOKED_KEY) || '[]') || []).filter((x) => x && x.id && x.at); } catch (e) { return []; }
}
export function markCooked(id) {
  if (!id) return;
  const list = cookedList().filter((x) => x.id !== id);
  list.unshift({ id, at: Date.now() });
  try { localStorage.setItem(COOKED_KEY, JSON.stringify(list.slice(0, 60))); } catch (e) { }
}
export const lastCooked = (id) => (cookedList().find((x) => x.id === id) || { at: 0 }).at;
export function cookedWhen(at, now = new Date()) {
  const d = new Date(at);
  const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 7) return `on ${d.toLocaleDateString('en-US', { weekday: 'long' })}`;
  return `on ${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
}

export function cookingProgress(id) {
  try {
    const s = JSON.parse(localStorage.getItem(`recipe.v1.${id}`) || 'null');
    if (!s) return null;
    const ticked = (s.checked || []).some(Boolean);
    return s.step > 0 || ticked ? { step: (s.step || 0) + 1, at: s.at || 0 } : null;
  } catch (e) { return null; }
}
export function cookingNow() {
  try {
    const id = localStorage.getItem('recipe.current');
    const p = id && cookingProgress(id);
    return p ? { id, step: p.step } : null;
  } catch (e) { return null; }
}

export async function prefetchAll() {
  const today = new Date().toDateString();
  try { if (localStorage.getItem('recipes.prefetched') === today) return; } catch (e) { return; }
  try {
    const ix = await loadIndex();
    for (const c of ix.cuisines) {
      if (c.id === 'mine') continue;
      await fetch(BASE + `${c.id}.json`, { signal: AbortSignal.timeout(30000) }).catch(() => null);
      await new Promise((r) => setTimeout(r, 1500));
    }
    localStorage.setItem('recipes.prefetched', today);
  } catch (e) { }
}

const LOVES_KEY = 'recipes.loves.v1';
function readLoves() {
  try { const all = JSON.parse(localStorage.getItem(LOVES_KEY) || '{}'); return all && typeof all === 'object' ? all : {}; } catch (e) { return {}; }
}
export const lovedBy = (id) => (readLoves()[id] || []).filter((n) => typeof n === 'string');
export function toggleLove(id, name) {
  const all = readLoves();
  const was = (all[id] || []).filter((n) => typeof n === 'string');
  const now = was.indexOf(name) >= 0 ? was.filter((n) => n !== name) : was.concat([name]);
  if (now.length) all[id] = now; else delete all[id];
  try { localStorage.setItem(LOVES_KEY, JSON.stringify(all)); } catch (e) { }
  return now;
}
export function clearLoves(id) {
  const all = readLoves();
  if (!all[id]) return;
  delete all[id];
  try { localStorage.setItem(LOVES_KEY, JSON.stringify(all)); } catch (e) { }
}
