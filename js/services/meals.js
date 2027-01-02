import { plainPools, choose, usable, dishOf, sortOf, plannedMeal, repeats, total, outTest, getSetup, saveSetup, shownLately, rememberShown, forgetSent } from './budget-plan.js';
import { plainEntry, plainRecipe } from './plain-meals.js';
import { loadKnown, cachedRecipe, lastCooked } from './recipe-data.js';
import { people } from '../screens/ui.js';
import {
  getPlan, planDays, markFor, addToPlan, removeFromPlan, moveMeal, setServings, buildShoppingList, stillCosts, mealNeeds, byHand, itemKey, setMark, clearDays, dayKey, kitchenStock, lastNight, getListState, gotAll, act,
} from './meal-plan.js';

// Dinners pick themselves: when two or fewer are left, the next seven are chosen. Nothing here ever counts as bought.
// Nothing is picked past the days the Meals page shows
export const SHOWN = 8;
const AUTO_KEY = 'meals.auto.v1';
const TRIED_KEY = 'meals.tried.v1';
const PLAIN_KEY = 'meals.plain.v1';
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (e) { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
export const setup = () => Object.assign(getSetup(people().length), { more: [] });
const days = () => planDays(0).concat(planDays(1));
// Cooked today: it stays on the plan, or its food would never be used up
const cookedToday = (key, id) => { const now = dayKey(new Date()); return key === now && dayKey(new Date(lastCooked(id))) === now; };
const dinners = (plan, k) => (plan[k] ? plan[k].dinner : []);

export function needsWeek() {
  if (!setup().auto || Date.now() - read(TRIED_KEY, 0) < 3600000) return false;
  if (!read(PLAIN_KEY, 0)) return true;
  const plan = getPlan();
  return days().slice(0, SHOWN).filter((d) => dinners(plan, d.key).length).length <= 2;
}
let filling = null;
export function fillWeek(dropped = [], only = false) {
  if (!filling) filling = fill(dropped, only).catch(() => false).then((ok) => { filling = null; write(TRIED_KEY, ok ? 0 : Date.now()); return ok; });
  return filling;
}
async function fill(dropped, only) {
  // Weeks picked before the plain meals came: what nobody has shopped for is picked again
  if (!read(PLAIN_KEY, 0)) {
    dropped = dropped.concat(await dropNew((e, need) => e && /^web:/.test(e.id) && !meatHere(e.id, need)));
    write(PLAIN_KEY, 1);
    try { localStorage.removeItem('budget.pool.v3'); } catch (e) { }
  }
  // A disliked lunch gets another lunch, even when lunches aren't picked by themselves
  const mine = () => {
    const s = setup();
    if (only) s.meals = ['breakfast', 'lunch', 'dinner'].filter((m) => dropped.some((x) => x.split('|')[1] === m));
    return s;
  };
  await buildShoppingList();
  const s = mine(); // read after the waiting: a food rule tapped meanwhile counts
  const plan = getPlan();
  const taken = {};
  days().forEach((d) => { const p = plan[d.key]; if (p) p.breakfast.concat(p.lunch, p.dinner).forEach((id) => { taken[id] = 1; }); });
  const ix = await loadKnown();
  const planned = plannedNow(plan, ix);
  const pools = {};
  const room = {};
  const every = plainPools(s.meals);
  s.meals.forEach((m) => every[m].forEach((c) => { if (taken[c.id]) taken[dishOf(c)] = 1; }));
  s.meals.forEach((m) => {
    pools[m] = every[m].filter((c) => !taken[c.id] && !taken[dishOf(c)]);
    room[m] = new Set(usable(pools[m], s).map(dishOf)).size;
  });
  const meals = s.meals.filter((m) => room[m]);
  const open = (k, m) => !((plan[k] || {})[m] || []).length && !markFor(plan, k, m);
  const from = new Date().getHours() < 16 ? 0 : 1;
  const nights = days().slice(from, SHOWN).filter((d) => open(d.key, 'dinner')).slice(0, 7);
  const want = {};
  if (!only) nights.forEach((d) => meals.forEach((m) => { want[`${d.key}|${m}`] = 1; }));
  dropped.forEach((x) => { want[x] = 1; });
  // Few meals left: some days stay empty, rather than the same dinner twice
  const slots = Object.keys(want).map((x) => x.split('|')).filter(([k, m]) => meals.indexOf(m) >= 0 && open(k, m))
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : meals.indexOf(a[1]) - meals.indexOf(b[1])))
    .filter(([, m]) => room[m]-- > 0).map(([key, meal]) => ({ key, meal }));
  if (!slots.length || (s.meals.indexOf('dinner') >= 0 && meals.indexOf('dinner') < 0)) return false;
  forgetSent();
  const count = {};
  slots.forEach((x) => { count[x.key] = 1; });
  const sized = Object.assign({}, s, { meals, budget: (s.budget * Object.keys(count).length) / 7 });
  // One meal swapped: it shares what the rest of the week buys, and the week stays in the budget
  const kept = !only ? [] : planned.filter((x) => x.id in taken && /^plain:/.test(x.id) && days().slice(0, SHOWN).some((d) => d.key === x.key)).map((x) => ({ key: x.key, meal: x.meal, id: x.id, keep: true }));
  if (kept.length) {
    const all = plainPools(['breakfast', 'lunch', 'dinner']);
    pools.kept = [].concat(all.breakfast, all.lunch, all.dinner).filter((c) => kept.some((x) => x.id === c.id));
    const now = {};
    pools.kept.forEach((c) => { now[c.id] = c; });
    kept.forEach((x) => { count[x.key] = 1; });
    sized.budget = Math.min((s.budget * Math.min(7, Object.keys(count).length)) / 7, total(kept, now, s.serves) + (s.budget * slots.length) / 7);
  }
  const week = choose(slots.concat(kept), pools, sized, Math.floor(Math.random() * 1e9), shownLately(), planned.filter((x) => !kept.some((k) => k.key === x.key && k.id === x.id))).slots.filter((x) => !x.keep);
  const byId = {};
  meals.forEach((m) => pools[m].forEach((c) => { byId[c.id] = c; }));
  week.forEach((x) => { if (byId[x.id]) put(x.key, x.meal, x.id, s); });
  write(AUTO_KEY, read(AUTO_KEY, []).concat(week.map((x) => x.id)).slice(-60));
  rememberShown([].concat(...week.map((x) => [x.id, `k:${sortOf(byId[x.id])}`])));
  await buildShoppingList();
  window.dispatchEvent(new Event('kitchen-changed'));
  return true;
}
const plannedNow = (plan, ix) => {
  const out = [];
  Object.keys(plan).forEach((key) => ['breakfast', 'lunch', 'dinner'].forEach((m) => plan[key][m].forEach((id) => { if (ix.byId[id]) out.push(Object.assign(plannedMeal(key, m, ix.byId[id]), { id })); })));
  return out;
};
function put(key, meal, id, s) {
  addToPlan(key, id, meal);
  setServings(plainEntry(plainRecipe(id)), s.serves);
}
// Fresh meals under the food rules now chosen. Meals someone picked by hand, or whose food is here, stay.
export async function newMeals() {
  let ok = false;
  if (filling) await filling;
  const undo = await act(async () => {
    const plan = getPlan();
    // Slots someone emptied with ✕ may be filled again
    const freed = [];
    days().slice(new Date().getHours() < 16 ? 0 : 1, SHOWN).forEach((d) => ['breakfast', 'lunch', 'dinner'].forEach((m) => { if (markFor(plan, d.key, m) === 'none') { setMark(d.key, m, ''); freed.push(`${d.key}|${m}`); } }));
    ok = await fillWeek((await dropNew()).concat(freed));
  });
  if (!ok) undo();
  return ok && undo;
}
// A clean slate: nothing planned, and nothing picked until someone asks again
export async function clearMeals() {
  const s = setup();
  const { auto } = s;
  delete s.auto;
  s.ruled = true;
  saveSetup(s);
  if (filling) await filling;
  const today = dayKey(new Date());
  const undo = await act(() => {
    clearDays(Object.keys(getPlan()).filter((k) => k > today));
    ['breakfast', 'lunch', 'dinner'].forEach((m) => {
      ((getPlan()[today] || {})[m] || []).filter((id) => !cookedToday(today, id)).forEach((id) => removeFromPlan(today, id, m));
      setMark(today, m, '');
    });
  });
  return () => { const n = setup(); if (auto) n.auto = true; saveSetup(n); undo(); };
}
// Its meat is already bought
const meatHere = (id, need) => ((cachedRecipe(id) || {}).ingredients || []).map(itemKey).some((k) => MEATY.test(k) && !/broth|stock/.test(k) && !need.some((x) => x.k === k));
async function dropNew(only = null) {
  await buildShoppingList();
  const ix = await loadKnown();
  const need = mealNeeds();
  const auto = read(AUTO_KEY, []);
  const st = getListState();
  const gone = [];
  Object.keys(need).forEach((x) => {
    const [key, meal, id] = x.split('|');
    if (!need[x].length || auto.indexOf(id) < 0 || st.bought[id] || cookedToday(key, id) || (only && !only(ix.byId[id], need[x]))) return;
    removeFromPlan(key, id, meal);
    gone.push(`${key}|${meal}`);
  });
  return gone;
}

// The next two weeks as the screens show them: each meal with its recipe and what it still needs
export async function planView() {
  const list = await buildShoppingList();
  const ix = await loadKnown();
  const plan = getPlan();
  const need = mealNeeds();
  const one = (key, meal) => {
    const id = ((plan[key] || {})[meal] || []).find((x) => ix.byId[x]) || '';
    return { key, meal, id, cooked: !!id && cookedToday(key, id), e: ix.byId[id] || null, need: need[`${key}|${meal}|${id}`], mark: markFor(plan, key, meal) };
  };
  return { list, days: days().map((d) => Object.assign({}, d, { breakfast: one(d.key, 'breakfast'), lunch: one(d.key, 'lunch'), dinner: one(d.key, 'dinner') })) };
}
export const needText = (need) => (!need ? '' : !need.length ? '✓ Have all ingredients' : `Missing ${need.length} ingredient${need.length > 1 ? 's' : ''}`);
// The next meal: breakfast in the morning, then lunch, then dinner, then tomorrow's
export function nextMeal(v) {
  const h = new Date().getHours();
  const [a, b] = v.days;
  const today = a.dinner;
  const next = h >= 20 ? [b.breakfast, b.lunch, b.dinner].find((x) => x.id) : [h < 10 && a.breakfast, h < 14 && a.lunch, a.dinner].find((x) => x && x.id);
  if (next) return Object.assign({ kind: h >= 20 ? 'tomorrow' : 'planned' }, next);
  return Object.assign({ kind: today.id ? 'planned' : today.mark && today.mark !== 'none' ? today.mark : setup().auto ? 'empty' : 'new' }, today);
}
export const toBuy = (list) => list.sections.reduce((a, x) => a + x.items.filter((i) => !i.got).length, 0) + list.extras.filter((x) => !x.got).length;
export async function boughtAll() {
  const list = await buildShoppingList();
  gotAll([].concat(...list.sections.map((s) => s.items)), list.extras);
}

// The meal that uses up a food: dinner if there is one, or lunch, or breakfast
export function mealWith(food) {
  const s = setup();
  return ['dinner', 'lunch', 'breakfast'].find((m) => usable(plainPools([m])[m], s).some((c) => c.n.some((x) => x[0] === food))) || 'dinner';
}
// Meals to have instead: at most one night to trade with whose food is here, then the ones needing the least shopping.
export async function picks(key, meal, { food = '', skip = {}, max = 4 } = {}) {
  await buildShoppingList();
  const s = setup();
  const plan = getPlan();
  const ix = await loadKnown();
  const need = mealNeeds();
  const pool = plainPools([meal])[meal];
  const now = (plan[key] || {})[meal] || [];
  const all = days().map((d) => d.key);
  const others = plannedNow(plan, ix).filter((x) => x.key !== key || x.meal !== meal);
  const today = {};
  others.forEach((x) => { if (x.kind && x.key === key) today[x.kind] = 1; });
  const used = {};
  all.forEach((k) => ((plan[k] || {})[meal] || []).forEach((id) => { used[id] = 1; }));
  const out = [];
  if (!food && now.length) {
    const other = all.filter((k) => k > key).map((k) => ({ k, id: ((plan[k] || {})[meal] || [])[0] }))
      .find((x) => x.id && ix.byId[x.id] && !skip[x.id] && !today[sortOf(ix.byId[x.id])] && (need[`${x.k}|${meal}|${x.id}`] || [1]).length === 0);
    if (other) out.push({ id: other.id, e: ix.byId[other.id], trade: other.k, missing: [] });
  }
  const cost = stillCosts(now.map((id) => ({ key, meal, id })));
  const list = usable(pool, s).filter((c) => !used[c.id] && !skip[c.id] && !today[sortOf(c)] && (!food || c.n.some((x) => x[0] === food))).map((c) => {
    const missing = [];
    let price = 0;
    c.n.forEach(([k, lb]) => { const p = cost(k, lb * s.serves); if (p > 0) { missing.push(k); price += p; } });
    return { id: c.id, e: ix.byId[c.id], c, missing, price };
  });
  const shown = shownLately();
  // Changing a meal or "Show more" means other meals, not the same ones with other sides
  const seen = {};
  Object.keys(skip).concat(((plan[key] || {})[meal]) || []).forEach((id) => { const r = ix.byId[id]; if (r) seen[r.name] = 1; });
  list.forEach((x) => { x.score = x.price + x.missing.length * 0.4 + Math.min(20, repeats(x.c, { key, meal }, others)) / 2 + (shown[x.id] ? 2 : 0) + (seen[x.e.name] ? 12 : 0) + Math.random() * 6; });
  list.sort((a, b) => a.score - b.score);
  const mains = {};
  [1, 9].forEach((most) => list.forEach((x) => {
    if (out.length >= max || out.indexOf(x) >= 0 || (mains[x.c.main] || 0) >= most) return;
    mains[x.c.main] = (mains[x.c.main] || 0) + 1;
    out.push(x);
  }));
  return out;
}
export async function useMeal(key, meal, x) {
  const s = setup();
  const now = ((getPlan()[key] || {})[meal] || []).slice();
  if (x.trade) {
    moveMeal(x.trade, meal, x.id, key);
    now.forEach((id) => moveMeal(key, meal, id, x.trade));
    return;
  }
  now.forEach((id) => removeFromPlan(key, id, meal));
  put(key, meal, x.id, s);
  byHand(x.id);
  rememberShown([x.id]);
}
// "Don't like": a whole sort of meal (every grilled cheese), or with no kind just this recipe. Another takes its place.
export async function dislike(key, meal, id, kind = '') {
  const s = setup();
  const list = kind ? 'out' : 'never';
  const word = kind ? kind.toLowerCase() : id;
  const had = s[list].indexOf(word) >= 0;
  if (!had) s[list].push(word);
  saveSetup(s);
  if (filling) await filling;
  const undo = await act(async () => {
    const bad = kind && outTest([kind]);
    const gone = await dropNew((e) => !!(bad && e && bad(` ${e.t.toLowerCase()} `)));
    if (!cookedToday(key, id)) {
      removeFromPlan(key, id, meal);
      if (gone.indexOf(`${key}|${meal}`) < 0) gone.push(`${key}|${meal}`);
    }
    await fillWeek(gone, true);
  });
  return () => {
    const n = setup();
    if (!had) n[list] = n[list].filter((x) => x !== word);
    saveSetup(n);
    undo();
  };
}

export const foodName = (k) => k.replace(/ or other .*/, '');
const MEATY = /chicken|turkey|beef|pork|steak|sausage|chorizo|bacon|ham|salmon|shrimp|tilapia|fish|lamb|brisket|ribs|crab|scallops|mussels/;
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
// The one food job worth showing on Home
export async function foodLine(list) {
  if (!list) list = await buildShoppingList();
  const e = new Date().getHours() < 16 && lastNight();
  if (e) return { kind: 'ate', id: e.id, key: e.key, small: 'Eaten last night?', text: e.title };
  const stock = kitchenStock();
  const old = stock.find((x) => x.state === 'old' && x.left >= -2);
  if (old) return { kind: 'old', k: old.key, small: 'Expired', text: cap(foodName(old.key)) };
  const fr = stock.find((x) => x.state === 'freeze' && x.left <= 1) || stock.find((x) => x.state === 'freeze' && MEATY.test(x.key));
  if (fr) return { kind: 'freeze', k: fr.key, small: 'Freeze today', text: cap(foodName(fr.key)) };
  const soon = stock.find((x) => x.state === 'soon' && (x.wait < 0 || x.wait > x.left));
  if (soon) return { kind: 'soon', k: soon.key, small: soon.left <= 0 ? 'Expires today' : 'Expires tomorrow', text: cap(foodName(soon.key)) };
  const n = toBuy(list);
  if (n) return { kind: 'buy', n, small: 'Shopping', text: `${n} item${n === 1 ? '' : 's'} · $${Math.round(leftToPay(list))}` };
  return { kind: 'ok' };
}
export const leftToPay = (list) => list.sections.reduce((a, x) => a + x.items.reduce((b, i) => b + (i.got ? 0 : i.price), 0), 0);
