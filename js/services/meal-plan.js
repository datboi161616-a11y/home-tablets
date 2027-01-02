import { getRecipe, cachedRecipe, loadIndex, fmtQty, unitText, lastCooked } from './recipe-data.js';
import { productOf, needOf, nameOf, buy, inCupboard, round2 } from './grocery-prices.js';
import { lifeOf } from './food-life.js';

const PLAN_KEY = 'kitchen.plan.v1';
const LIST_KEY = 'kitchen.list.v1';
const FAV_KEY = 'kitchen.favorites.v1';
const SERVES_KEY = 'kitchen.servings.v1';
const RECENT_KEY = 'kitchen.listrecent.v1';
const SEEN_KEY = 'kitchen.listseen.v1';
const USE_KEY = 'kitchen.listuse.v1';

const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (e) { return d; } };
const write = (k, v) => {
  let ok = true;
  try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { ok = false; }
  window.dispatchEvent(new Event('kitchen-changed'));
  return ok;
};
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

export function onKitchenChanged(cb) {
  window.addEventListener('kitchen-changed', cb);
  return () => window.removeEventListener('kitchen-changed', cb);
}

const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function weekDays(from = new Date()) {
  const out = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i);
    out.push({
      key: dayKey(d), date: d,
      label: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : d.toLocaleDateString('en-US', { weekday: 'long' }),
      short: d.toLocaleDateString('en-US', { weekday: 'short' }),
      sub: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    });
  }
  return out;
}

export function planDays(week = 0) {
  const now = new Date();
  const out = [];
  for (let i = 0; i < 7; i++) {
    const n = week * 7 + i;
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + n);
    out.push({
      key: dayKey(d), date: d, n,
      label: n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : d.toLocaleDateString('en-US', { weekday: 'long' }),
      short: d.toLocaleDateString('en-US', { weekday: 'short' }),
      sub: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    });
  }
  return out;
}

export const MEALS = [['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['dinner', 'Dinner']];
const MEAL_IDS = MEALS.map((m) => m[0]);
const MAX_PER_MEAL = 3;
export const MAX_MEALS = MAX_PER_MEAL;
export const MARKS = [['leftovers', 'Leftovers'], ['out', 'Eating out'], ['none', 'Nothing planned']];
const MARK_IDS = MARKS.map((m) => m[0]);

export const defaultMeal = (section) => (section === 'breakfast' || section === 'lunch' ? section : 'dinner');

function cleanDay(d) {
  if (Array.isArray(d)) d = { dinner: d };
  if (!isObj(d)) return null;
  const day = {};
  MEAL_IDS.forEach((m) => {
    day[m] = Array.isArray(d[m]) ? d[m].filter((x, i, a) => typeof x === 'string' && x && a.indexOf(x) === i).slice(0, MAX_PER_MEAL) : [];
  });
  if (isObj(d.mark)) {
    MEAL_IDS.forEach((m) => {
      if (MARK_IDS.indexOf(d.mark[m]) >= 0 && !day[m].length) (day.mark || (day.mark = {}))[m] = d.mark[m];
    });
  }
  if (isObj(d.serves)) {
    Object.keys(d.serves).forEach((k) => {
      const n = Math.round(Number(d.serves[k]));
      const [m, id] = k.split('|');
      if (n >= 1 && n <= 24 && day[m] && day[m].indexOf(id) >= 0) (day.serves || (day.serves = {}))[k] = n;
    });
  }
  return day;
}
const dayEmpty = (d) => !d || (!MEAL_IDS.some((m) => d[m].length) && !d.mark);

export function getPlan() {
  let plan = read(PLAN_KEY, {});
  if (!isObj(plan)) plan = {};
  const cutoff = dayKey(new Date(Date.now() - 8 * 86400000));
  Object.keys(plan).forEach((k) => {
    const day = /^\d{4}-\d\d-\d\d$/.test(k) && k >= cutoff ? cleanDay(plan[k]) : null;
    if (dayEmpty(day)) delete plan[k]; else plan[k] = day;
  });
  return plan;
}
const emptyDay = () => ({ breakfast: [], lunch: [], dinner: [] });
export const plannedFor = (key, meal = 'dinner') => (getPlan()[key] || emptyDay())[meal];
export const dayIds = (plan, key) => { const d = plan[key] || emptyDay(); return [].concat(d.breakfast, d.lunch, d.dinner); };
const savePlan = (plan) => {
  Object.keys(plan).forEach((k) => { if (dayEmpty(plan[k])) delete plan[k]; });
  return write(PLAN_KEY, plan);
};

export function addToPlan(key, id, meal = 'dinner') {
  const plan = getPlan();
  const day = plan[key] || emptyDay();
  if (day[meal].indexOf(id) < 0 && day[meal].length < MAX_PER_MEAL) {
    day[meal].push(id);
    if (day.mark) { delete day.mark[meal]; if (!Object.keys(day.mark).length) delete day.mark; }
  }
  plan[key] = day;
  return savePlan(plan);
}
export function removeFromPlan(key, id, meal = 'dinner') {
  const plan = getPlan();
  const day = plan[key] || emptyDay();
  day[meal] = day[meal].filter((x) => x !== id);
  if (day.serves) delete day.serves[`${meal}|${id}`];
  plan[key] = day;
  savePlan(plan);
}

export function setMark(key, meal, mark) {
  const plan = getPlan();
  const day = plan[key] || emptyDay();
  if (mark && MARK_IDS.indexOf(mark) >= 0) {
    day[meal] = [];
    (day.mark || (day.mark = {}))[meal] = mark;
  } else if (day.mark) {
    delete day.mark[meal];
    if (!Object.keys(day.mark).length) delete day.mark;
  }
  plan[key] = day;
  savePlan(plan);
}
export const markFor = (plan, key, meal) => ((plan[key] || {}).mark || {})[meal] || '';

export function moveMeal(fromKey, fromMeal, id, toKey, toMeal = fromMeal) {
  const plan = getPlan();
  const from = plan[fromKey];
  if (!from || from[fromMeal].indexOf(id) < 0) return 'gone';
  if (fromKey === toKey && fromMeal === toMeal) return 'moved';
  const to = plan[toKey] || emptyDay();
  if (to[toMeal].indexOf(id) >= 0) return 'there';
  if (to[toMeal].length >= MAX_PER_MEAL) return 'full';
  const sk = `${fromMeal}|${id}`;
  const serves = from.serves && from.serves[sk];
  from[fromMeal] = from[fromMeal].filter((x) => x !== id);
  if (from.serves) delete from.serves[sk];
  to[toMeal].push(id);
  if (to.mark) { delete to.mark[toMeal]; if (!Object.keys(to.mark).length) delete to.mark; }
  if (serves) (to.serves || (to.serves = {}))[`${toMeal}|${id}`] = serves;
  plan[fromKey] = from;
  plan[toKey] = to;
  savePlan(plan);
  return 'moved';
}

export function swapDays(a, b) {
  if (a === b) return;
  const plan = getPlan();
  const da = plan[a], db = plan[b];
  if (db) plan[a] = db; else delete plan[a];
  if (da) plan[b] = da; else delete plan[b];
  savePlan(plan);
}

export function snapshotDays(keys) {
  const plan = getPlan();
  const out = {};
  keys.forEach((k) => { out[k] = plan[k] ? JSON.parse(JSON.stringify(plan[k])) : null; });
  return out;
}
export function restoreDays(snap) {
  const plan = getPlan();
  Object.keys(snap || {}).forEach((k) => { if (snap[k]) plan[k] = cleanDay(snap[k]); else delete plan[k]; });
  savePlan(plan);
}
export function clearDays(keys) {
  const plan = getPlan();
  keys.forEach((k) => { delete plan[k]; });
  savePlan(plan);
}
export function copyDays(fromKeys, toKeys) {
  const plan = getPlan();
  let n = 0;
  fromKeys.forEach((fk, i) => {
    const tk = toKeys[i];
    const f = plan[fk];
    if (!f || !tk) return;
    const t = plan[tk] || emptyDay();
    MEAL_IDS.forEach((m) => {
      if (t[m].length || (t.mark && t.mark[m])) return;
      if (f[m].length) {
        t[m] = f[m].slice();
        n += f[m].length;
        f[m].forEach((id) => { const s = f.serves && f.serves[`${m}|${id}`]; if (s) (t.serves || (t.serves = {}))[`${m}|${id}`] = s; });
      } else if (f.mark && f.mark[m]) (t.mark || (t.mark = {}))[m] = f.mark[m];
    });
    plan[tk] = t;
  });
  savePlan(plan);
  return n;
}

export function mealServings(plan, key, meal, id, r) {
  const own = ((plan[key] || {}).serves || {})[`${meal}|${id}`];
  if (own) return own;
  return r ? (read(SERVES_KEY, {})[id] || usualServes(r)) : 0;
}
export function setMealServings(key, meal, id, n) {
  const plan = getPlan();
  const day = plan[key];
  if (!day || day[meal].indexOf(id) < 0) return;
  n = Math.max(1, Math.min(24, Math.round(n)));
  (day.serves || (day.serves = {}))[`${meal}|${id}`] = n;
  savePlan(plan);
}
export function daysPlanned(id, meal = 'dinner') {
  const plan = getPlan();
  return weekDays().map((d) => d.key).filter((k) => plan[k] && plan[k][meal].indexOf(id) >= 0);
}
export function weekRecipeIds() {
  const plan = getPlan();
  const ids = [];
  weekDays().forEach((d) => dayIds(plan, d.key).forEach((id) => ids.push(id)));
  return ids;
}
export function nextWeekRecipeIds() {
  const plan = getPlan();
  const ids = [];
  planDays(1).forEach((d) => dayIds(plan, d.key).forEach((id) => ids.push(id)));
  return ids;
}
function listEntries(withNext, past = false) {
  const plan = getPlan();
  const out = [];
  (past ? planDays(-1) : planDays(0).concat(withNext ? planDays(1) : [])).forEach((d) => {
    const day = plan[d.key];
    if (day) MEAL_IDS.forEach((m) => day[m].forEach((id) => out.push({ id, key: d.key, meal: m, serves: (day.serves || {})[`${m}|${id}`] || 0 })));
  });
  return out;
}

export async function tonight() {
  const ids = plannedFor(dayKey(new Date()), 'dinner');
  const ix = await loadIndex();
  for (const id of ids) if (ix.byId[id]) return { entry: ix.byId[id], planned: true };
  const { dinnerIdea } = await import('./recipe-data.js');
  const e = await dinnerIdea();
  if (e) return { entry: e, planned: false };
  const meals = {};
  ix.cuisines.forEach((c) => { meals[c.id] = c.meal; });
  const fits = (r) => ['breakfast', 'lunch', 'dessert'].indexOf(r.c === 'mine' || r.c === 'web' ? r.ty : meals[r.c]) < 0;
  const own = ix.recipes.filter((r) => r.c === 'mine').concat(favorites().map((id) => ix.byId[id]))
    .filter((r, i, a) => r && a.indexOf(r) === i && fits(r));
  const now = new Date();
  const day = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
  return own.length ? { entry: own[(day * 37) % own.length], planned: false } : null;
}

const AISLES = [
  ['produce', 'Produce'], ['meat', 'Meat'], ['seafood', 'Seafood'], ['dairy', 'Dairy & eggs'],
  ['bakery', 'Bakery'], ['frozen', 'Frozen'], ['canned', 'Canned goods'], ['pantry', 'Pantry'],
  ['international', 'International'], ['spices', 'Spices & seasonings'], ['beverages', 'Drinks'],
];
const STAPLES = ['salt', 'black pepper', 'olive oil', 'vegetable oil', 'cooking spray', 'sugar', 'all-purpose flour'];
const SKIP = ['water', 'ice', 'hot water', 'cold water', 'warm water', 'boiling water', 'ice water'];

const VOL = { tsp: 1, tbsp: 3, cup: 48, pint: 96, quart: 192 };
const WT = { oz: 1, lb: 16 };

export const AISLE_NAMES = AISLES;

const GUESS = [
  ['pantry', 'peanut butter|almond butter|apple butter|buttermilk pancake mix|corn flakes|cornflakes|corn starch|cornstarch'],
  ['canned', 'canned [a-z ]+|tinned [a-z ]+|coconut milk|evaporated milk|condensed milk|tomato paste'],
  ['spices', 'black pepper|peppercorns|pepper flakes|garlic powder|onion powder|ground ginger'],
  ['other', 'toilet paper|paper towels?|dish soap|soap|shampoo|detergent|laundry [a-z ]+|toothpaste|tissues|foil|plastic wrap|trash bags|bin bags|batteries|light bulbs?|napkins|sponges?|diapers|wipes|dog food|cat food|cat litter'],
  ['frozen', 'frozen|ice cream|popsicles?|ice pops?|fish sticks|tater tots|frozen peas'],
  ['beverages', 'coffee|tea|tea bags|juice|soda|pop|water|sparkling water|seltzer|beer|wine|lemonade|cola|kombucha|drinks?'],
  ['dairy', 'milk|half and half|cream|butter|cheese|cheddar|mozzarella|parmesan|yogurt|yoghurt|eggs?|sour cream|cottage cheese|cream cheese|margarine'],
  ['bakery', 'bread|bagels?|buns?|rolls?|muffins?|croissants?|tortillas?|pita|cake|donuts?|english muffins'],
  ['meat', 'chicken|beef|pork|ham|bacon|sausages?|turkey|lamb|steak|mince|ground beef|hot dogs?|salami|deli meat|ribs'],
  ['seafood', 'fish|salmon|tuna steak|shrimp|prawns|cod|tilapia|crab|scallops|mussels'],
  ['produce', 'apples?|bananas?|oranges?|lemons?|limes?|grapes|berries|strawberries|blueberries|raspberries|pears?|peaches|plums|melon|watermelon|pineapple|mango|avocados?|tomato(es)?|potato(es)?|sweet potato(es)?|onions?|garlic|carrots?|celery|lettuce|salad|spinach|kale|broccoli|cauliflower|cucumbers?|peppers?|zucchini|mushrooms?|corn|green beans|cabbage|herbs|parsley|cilantro|basil|ginger|fruit|vegetables|veggies|squash'],
  ['canned', 'canned|beans|chickpeas|soup|broth|stock|tuna|tomato sauce|diced tomatoes|coconut milk'],
  ['spices', 'salt|pepper|spices?|cinnamon|paprika|cumin|oregano|chili powder|vanilla|seasoning'],
  ['pantry', 'rice|pasta|spaghetti|noodles|flour|sugar|oil|olive oil|vinegar|cereal|oats|oatmeal|peanut butter|jam|jelly|honey|syrup|ketchup|mustard|mayo|mayonnaise|crackers|chips|cookies|snacks|nuts|baking soda|baking powder'],
];
const GUESS_RE = GUESS.map(([aisle, words]) => [aisle, new RegExp(`(^|\\s)(${words})(\\s|$)`)]);
export function guessAisle(text) {
  const t = String(text || '').toLowerCase().replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
  for (const [aisle, re] of GUESS_RE) if (re.test(t)) return aisle;
  return 'other';
}

export const COMMON_ITEMS = ['Milk', 'Bread', 'Eggs', 'Bananas', 'Butter', 'Coffee', 'Cheese', 'Apples', 'Yogurt',
  'Chicken', 'Potatoes', 'Onions', 'Tomatoes', 'Orange juice', 'Toilet paper', 'Paper towels', 'Dish soap'];

const cleanExtra = (x, i) => {
  if (!isObj(x) || typeof x.text !== 'string' || !x.text.trim()) return null;
  const out = { id: String(x.id || `xo${i}`), text: x.text.trim().slice(0, 60), got: !!x.got };
  const q = Math.round(Number(x.qty));
  if (q > 1) out.qty = Math.min(99, q);
  return out;
};
export function getListState() {
  let s = read(LIST_KEY, {});
  if (!isObj(s)) s = {};
  const out = {
    have: isObj(s.have) ? s.have : {},
    got: isObj(s.got) ? s.got : {},
    extras: (Array.isArray(s.extras) ? s.extras : []).map(cleanExtra).filter(Boolean),
  };
  if (s.next) out.next = true;
  out.bought = isObj(s.bought) ? s.bought : {};
  if (isObj(s.eaten) && isObj(s.eaten.rows)) out.eaten = s.eaten;
  out.paid = isObj(s.paid) ? s.paid : {};
  if (s.used) out.used = String(s.used);
  return out;
}
const saveList = (s) => write(LIST_KEY, s);

const ALIASES = {
  scallions: 'green onions', scallion: 'green onions', 'green onion': 'green onions',
  'yellow onions': 'yellow onion', onion: 'yellow onion', onions: 'yellow onion',
  'large egg': 'large eggs', eggs: 'large eggs', egg: 'large eggs',
  'garlic cloves': 'garlic', 'cloves garlic': 'garlic', 'kosher salt': 'salt',
  'ground black pepper': 'black pepper', pepper: 'black pepper', butter: 'unsalted butter',
  milk: 'whole milk', 'flour': 'all-purpose flour', 'granulated sugar': 'sugar',
  'canola oil': 'vegetable oil', 'cilantro leaves': 'cilantro', 'fresh cilantro': 'cilantro',
  'limes': 'lime', 'lemons': 'lemon', 'fresh ginger': 'ginger',
  'garlic clove': 'garlic', 'clove garlic': 'garlic', 'cloves of garlic': 'garlic', 'garlic minced': 'garlic',
  'celery ribs': 'celery', 'celery stalks': 'celery', 'celery rib': 'celery', 'celery stalk': 'celery', 'ribs celery': 'celery',
  'feta cheese': 'feta', 'parmesan cheese': 'parmesan', 'cheddar cheese': 'cheddar', 'mozzarella cheese': 'mozzarella', 'ricotta cheese': 'ricotta',
  'extra-virgin olive oil': 'olive oil', 'extra virgin olive oil': 'olive oil', 'extra light olive oil': 'olive oil', 'light olive oil': 'olive oil',
  'cooking oil': 'vegetable oil', 'neutral oil': 'vegetable oil', 'sea salt': 'salt', 'fine sea salt': 'salt', 'table salt': 'salt',
  'cracked black pepper': 'black pepper', 'ground pepper': 'black pepper',
  carrot: 'carrots', mayo: 'mayonnaise', potato: 'potatoes', tomato: 'tomatoes', 'bell pepper': 'bell peppers', 'apple': 'apples', 'avocados': 'avocado',
};
const PREP_WORDS = '(?:roughly |finely |thinly |coarsely |freshly |lightly )?(?:diced|minced|chopped|sliced|divided|rinsed|drained|rinsed and drained|drained and rinsed|cubed|grated|shredded|peeled|halved|quartered|crumbled|softened|melted|beaten|packed|torn|trimmed|crushed|large dice|medium dice|small dice|at room temperature)';
const PREP_AFTER = new RegExp(`\\s+(?:${PREP_WORDS}|(?:trimmed|cut|sliced|chopped|peeled) .*)$`);
const PREP_BEFORE = /^(?:roughly |finely |thinly )?(?:halved|crumbled|chopped|minced|sliced|cubed|peeled|torn|softened|melted)\s+(?=\S)/;
const norm = (s) => {
  let k = String(s).toLowerCase().replace(/\s*\([^)]*\)/g, '').replace(/\*+/g, '').replace(/\s+/g, ' ').trim()
    .replace(/\s+(from|such as|plus more|for serving|for garnish|optional|to serve)\b.*$/, '')
    .replace(/^(?:\d+(?:\.\d+)? ?oz\.? )?(?:cans?|tins?|jars?|tubs?|packets?|packages?|bags?|loaf|loaves|boxes?) of /, '')
    .replace(/^\d+(?:\.\d+)? ?oz\.? (?:cans?|tins?|jars?|packages?) /, '');
  for (let n = 0; n < 3; n++) k = k.replace(PREP_AFTER, '').replace(PREP_BEFORE, '').trim();
  k = k.replace(/^(small|medium|large|extra.large|big|fresh|freshly)\s+(?=\S)/, '').trim();
  return ALIASES[k] || k;
};
const stapleSeen = {};
const isStapleKey = (k) => (k in stapleSeen ? stapleSeen[k]
  : (stapleSeen[k] = STAPLES.indexOf(k) >= 0 || inCupboard(k) || /^(?:.* )?(?:salt|olive oil|vegetable oil|canola oil|avocado oil|cooking spray|nonstick spray)$/.test(k)));
const DAY = 86400000;
const dayNum = (at) => Math.floor((at - new Date(at).getTimezoneOffset() * 60000) / DAY);
const keyNum = (key) => Math.round(Date.parse(`${key}T00:00Z`) / DAY);
// Days left to eat it: 0 = today is the last day
const daysLeft = (k, at, frozen) => (inCupboard(k) ? 365 : lifeOf(k)[frozen ? 1 : 0] || lifeOf(k)[0]) - (dayNum(Date.now()) - dayNum(at));
function haveNow(have, k) {
  const v = have[k];
  if (typeof v === 'number') return daysLeft(k, v) >= 0 ? true : isStapleKey(k);
  return k in have ? !!v : isStapleKey(k);
}
const ownKey = (i) => (/^(can|jar|pkg)$/.test(i.u) ? i.item.toLowerCase().trim() : norm(i.item));
// The store's name for it, so every recipe's parsley is one line on the list. '' = not a thing to buy ("For serving:").
export function itemKey(i) {
  const x = productOf(nameOf(i));
  if (!x) return '';
  return x.t ? x.key : norm(x.key) || ownKey(i);
}
// How much was bought is remembered (`paid`), and cooking the planned meals uses it up. So nobody has to type in
// what's in the house, and a meal swapped in after the shopping can't leave you short.
let lastBuy = {};
let planned = [];
const stamped = (st, k) => !!st.got[k] || typeof st.have[k] === 'number';
const paidFor = (st, k) => (stamped(st, k) && isObj(st.paid[k]) && daysLeft(k, st.paid[k].fz || st.paid[k].at, st.paid[k].fz) >= 0 ? st.paid[k] : null);
const inHouse = (st, k) => (isObj(st.paid[k]) && stamped(st, k) ? !!paidFor(st, k) : haveNow(st.have, k));
const addUp = (list) => {
  const out = {};
  list.forEach((x) => Object.keys(x.lbs).forEach((k) => { out[k] = (out[k] || 0) + x.lbs[k]; }));
  return out;
};
const ownScale = (x, r) => (x.serves && r.serves ? x.serves / r.serves : scaleFor(r));
function lbsOf(r, scale) {
  const out = {};
  (r.ingredients || []).forEach((i) => {
    const need = typeof i !== 'string' && needOf(i);
    const k = need && !need.staple && itemKey(i);
    if (k) out[k] = (out[k] || 0) + need.lb * scale;
  });
  return out;
}
// What this much of something still costs: nothing if it's in the house, only the rest if some is left over.
// `mine` are planned meals ({key, meal, id}) being chosen again, so what they use counts as free to use.
export function stillCosts(mine = []) {
  const st = getListState();
  const used = addUp(planned.filter((x) => !mine.some((y) => y.key === x.key && y.meal === x.meal && y.id === x.id)));
  return (k, lb) => {
    const paid = paidFor(st, k);
    if (!paid) return inHouse(st, k) ? 0 : buy(k, lb).cost;
    const left = Math.max(0, paid.lb - (used[k] || 0));
    return left > 0 && lb - left <= 0.05 * paid.lb ? 0 : buy(k, lb - left).cost;
  };
}
// Once a day: take off what the past days' meals used, and clear yesterday's ticks. A past meal only used food if someone
// said it was cooked, or everything for it was in the house that day: a recipe added just to try it uses nothing.
async function settle() {
  const was = getListState();
  const now = new Date();
  const today = dayKey(now);
  const last = dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  if (was.used >= last) return;
  const past = listEntries(false, true).filter((x) => !(was.used >= x.key)).sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  const recipes = Object.keys(was.paid).length ? await Promise.all(past.map((x) => getRecipe(x.id).catch(() => null))) : [];
  const st = getListState();
  if (st.used !== was.used) return;
  recipes.forEach((r, n) => {
    if (!r) return;
    const x = past[n];
    const lbs = lbsOf(r, ownScale(x, r));
    const there = (k) => st.paid[k] && x.key >= dayKey(new Date(st.paid[k].at)) && st.paid[k].lb > 0;
    const all = Object.keys(lbs).every((k) => (st.paid[k] ? there(k) && st.paid[k].lb >= lbs[k] * 0.95 : st.got[k] || inHouse(st, k)));
    if (!all && dayKey(new Date(lastCooked(x.id))) < x.key) return;
    const rows = {};
    Object.keys(lbs).forEach((k) => {
      if (!there(k)) return;
      const p = st.paid[k];
      rows[k] = { lb: Math.min(p.lb, lbs[k]), at: p.at };
      if (p.fz) rows[k].fz = p.fz;
      p.lb = Math.max(0, p.lb - lbs[k]);
    });
    if (x.key !== last || x.meal !== 'dinner') return;
    if (!st.eaten || st.eaten.key !== last) st.eaten = { key: x.key, id: x.id, title: r.title, rows };
    else Object.keys(rows).forEach((k) => { const e = st.eaten.rows[k]; if (e) e.lb += rows[k].lb; else st.eaten.rows[k] = rows[k]; });
  });
  if (st.eaten && st.eaten.key !== last) delete st.eaten;
  // Ticks from before the app kept track of amounts: the last few days' count as one pack, older ones as used up.
  if (!was.used) Object.keys(st.have).forEach((k) => {
    const at = st.have[k];
    if (typeof at !== 'number' || st.paid[k] || isStapleKey(k)) return;
    if (Date.now() - at >= 6 * DAY) delete st.have[k]; else st.paid[k] = { lb: packLb(k), at };
  });
  const still = {};
  listEntries(true).forEach((x) => { still[x.id] = 1; });
  Object.keys(st.bought).forEach((id) => { if (!still[id]) delete st.bought[id]; });
  Object.keys(st.got).forEach((k) => {
    const p = st.paid[k];
    if (p && dayKey(new Date(p.at)) >= today) return;
    if (st.got[k]) st.have[k] = p ? p.at : Date.now();
    delete st.got[k];
  });
  Object.keys(st.paid).forEach((k) => {
    const p = st.paid[k];
    if (p.lb > 0.05 * packLb(k) && daysLeft(k, p.fz || p.at, p.fz) > -14) return;
    delete st.paid[k];
    if (typeof st.have[k] === 'number') delete st.have[k];
  });
  st.extras = st.extras.filter((x) => !x.got);
  st.used = last;
  try { localStorage.setItem(LIST_KEY, JSON.stringify(st)); } catch (e) { }
}

// The things worth knowing about before planning. Flour, oil, spices and sauces are taken as always there.
const COMMON_FOOD = ['chicken breasts', 'chicken thighs', 'ground beef', 'ground turkey', 'steak', 'pork chops', 'bacon', 'sausage', 'ham', 'salmon', 'shrimp', 'canned tuna',
  'large eggs', 'whole milk', 'unsalted butter', 'cheddar', 'mozzarella', 'parmesan', 'cream cheese', 'sour cream', 'greek yogurt', 'heavy cream',
  'yellow onion', 'garlic', 'potatoes', 'carrots', 'celery', 'bell peppers', 'tomatoes', 'lettuce', 'spinach', 'broccoli', 'mushrooms', 'zucchini', 'cucumbers', 'avocado', 'lemon', 'lime',
  'frozen peas', 'frozen corn', 'white rice', 'spaghetti or other long pasta', 'penne or other short pasta', 'egg noodles', 'oats', 'black beans', 'chickpeas', 'diced tomatoes', 'tomato sauce', 'marinara sauce', 'salsa', 'chicken broth', 'coconut milk',
  'bread', 'flour tortillas', 'corn tortillas', 'burger buns', 'breadcrumbs', 'peanut butter'];
const packLb = (k) => {
  const p = (productOf(k) || {}).p;
  return !p ? 1 : p.aisle === 'produce' && p.unit === 'lb' && p.e >= 0.05 ? p.e * 3 : p.unit === 'each' && p.qty === 1 ? p.lb * 2 : p.lb;
};
export function inKitchen() {
  const st = getListState();
  const on = (k) => typeof st.have[k] === 'number' ? inHouse(st, k) : !!paidFor(st, k);
  return COMMON_FOOD.concat(Object.keys(st.paid).filter((k) => on(k) && COMMON_FOOD.indexOf(k) < 0).sort()).map((k) => ({ key: k, on: on(k) }));
}
// Everything bought and not used up yet: when it was bought, how many days are left, and what to do about it.
export function kitchenStock() {
  const st = getListState();
  return Object.keys(st.paid).filter((k) => stamped(st, k) && isObj(st.paid[k])).map((k) => {
    const p = st.paid[k];
    const left = daysLeft(k, p.fz || p.at, p.fz);
    const next = planned.filter((x) => k in x.lbs).map((x) => x.key).sort()[0] || '';
    const wait = next ? keyNum(next) - dayNum(Date.now()) : -1;
    const freeze = !p.fz && left >= 0 && wait > left && lifeOf(k)[1] > 0;
    return { key: k, at: p.at, frozen: !!p.fz, left, next, wait, packs: p.lb / packLb(k), state: left < 0 ? 'old' : freeze ? 'freeze' : left <= 1 ? 'soon' : 'ok' };
  }).sort((a, b) => a.left - b.left || a.key.localeCompare(b.key));
}

// What each planned meal still needs, once what's in the house is shared out: { 'day|meal|id': [{ k, short }] }.
// Meals someone said they have the food for get theirs first; a recipe that couldn't load is left out. Call buildShoppingList() before it.
export function mealNeeds(byDate = false) {
  const st = getListState();
  const left = {};
  Object.keys(st.paid).forEach((k) => { const p = paidFor(st, k); if (p) left[k] = p.lb; });
  const mine = (x) => (!byDate && st.bought[x.id] ? 0 : 1);
  const out = {};
  planned.filter((x) => x.known).sort((a, b) => mine(a) - mine(b) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)).forEach((x) => {
    out[`${x.key}|${x.meal}|${x.id}`] = Object.keys(x.lbs).filter((k) => {
      if (!(k in left)) return !(st.got[k] && !st.paid[k]) && !inHouse(st, k);
      const short = x.lbs[k] - left[k];
      x.short = Object.assign({}, x.short, { [k]: short });
      const miss = left[k] <= 0 || short > 0.05 * st.paid[k].lb;
      left[k] = Math.max(0, left[k] - x.lbs[k]);
      return miss;
    }).map((k) => ({ k, short: k in left ? Math.max(0, (x.short || {})[k]) : x.lbs[k] }));
  });
  return out;
}
// "We have this food": puts in the kitchen what this one meal is missing, and nothing for the others.
export function haveMeal(key, meal, id) {
  const need = mealNeeds(true)[`${key}|${meal}|${id}`] || [];
  const s = getListState();
  need.forEach(({ k, short }) => {
    const p = paidFor(s, k);
    const lb = buy(k, short).lb;
    if (lb > 0) s.paid[k] = { lb: (p ? p.lb : 0) + lb, at: Date.now() };
    if (!s.got[k]) s.have[k] = Date.now();
  });
  s.bought[id] = Date.now();
  saveList(s);
}
const dayFrom = (n) => { const d = new Date(); return dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };
// Last night's dinner, if its food was taken off without anyone saying they cooked it
export function lastNight() {
  const e = getListState().eaten;
  if (!e || e.key !== dayFrom(-1) || plannedFor(e.key).indexOf(e.id) < 0 || dayKey(new Date(lastCooked(e.id))) >= e.key) return null;
  return e;
}
export function ateIt() { const s = getListState(); delete s.eaten; saveList(s); }
export function putBack() {
  const s = getListState();
  if (!s.eaten) return;
  Object.keys(s.eaten.rows).forEach((k) => {
    const r = s.eaten.rows[k];
    if (s.paid[k]) { s.paid[k].lb += r.lb; return; }
    s.paid[k] = r;
    s.have[k] = r.at;
  });
  delete s.eaten;
  saveList(s);
}
// Not cooking that night: its dinner moves on a day and the later ones slide, up to the first empty night.
export function notCooking(key) {
  const plan = getPlan();
  const days = [key];
  for (let i = 0; i < 21; i++) if (dayFrom(i) > key) days.push(dayFrom(i));
  const chain = days.filter((k, i) => !i || !markFor(plan, k, 'dinner'));
  const free = chain.findIndex((k, i) => i && !plannedFor(k).length);
  for (let i = free - 1; i >= 0; i--) plannedFor(chain[i]).forEach((id) => moveMeal(chain[i], 'dinner', id, chain[i + 1]));
  setMark(key, 'dinner', 'out');
}
// Puts back what a change touched and leaves anything that happened since alone
function putBackRows(now, before, after) {
  const out = Object.assign({}, now);
  Object.keys(Object.assign({}, before, after)).forEach((k) => {
    if (JSON.stringify(before[k]) === JSON.stringify(after[k])) return;
    if (k in before) out[k] = before[k]; else delete out[k];
  });
  return out;
}
const byId = (list) => { const m = {}; list.forEach((x) => { m[x.id] = x; }); return m; };
// Runs a change and hands back the way to undo it
export async function act(fn) {
  const keys = [];
  for (let i = -1; i < 22; i++) keys.push(dayFrom(i));
  const look = () => { const s = getListState(); s.extras = byId(s.extras); return { days: snapshotDays(keys), list: s }; };
  const a = look();
  await fn();
  const b = look();
  return () => {
    const now = look().list;
    const list = putBackRows(now, a.list, b.list);
    ['have', 'got', 'paid', 'bought', 'extras'].forEach((k) => { list[k] = putBackRows(now[k], a.list[k], b.list[k]); });
    list.extras = Object.keys(list.extras).map((k) => list.extras[k]);
    restoreDays(putBackRows(snapshotDays(keys), a.days, b.days));
    restoreList(JSON.stringify(list));
  };
}
// Picked by a person: "New meals" leaves it alone, even if the tablet once picked the same one
export function byHand(id) {
  try { localStorage.setItem('meals.auto.v1', JSON.stringify((JSON.parse(localStorage.getItem('meals.auto.v1') || 'null') || []).filter((x) => x !== id))); } catch (e) { }
}
// This meal and nothing else: the shopping list must never buy a dinner nobody sees
export function planOnly(key, meal, id) {
  byHand(id);
  plannedFor(key, meal).forEach((x) => { if (x !== id) removeFromPlan(key, x, meal); });
  return addToPlan(key, id, meal);
}
// 'gone', 'less' (half of it), 'more' (another pack) or 'froze'
export function fixFood(k, what) {
  const s = getListState();
  const p = s.paid[k];
  if (what === 'gone' || !p) { setInKitchen(k, what === 'more'); return; }
  if (what === 'less') {
    p.lb /= 2;
    if (p.lb < 0.3 * packLb(k)) { setInKitchen(k, false); return; }
  } else if (what === 'more') {
    if (!paidFor(s, k)) { setInKitchen(k, true); return; }
    p.lb += packLb(k);
    p.at = Date.now();
    delete p.fz;
    if (!s.got[k]) s.have[k] = p.at;
  } else if (what === 'froze') p.fz = Date.now();
  saveList(s);
}
export function setInKitchen(k, on) {
  const s = getListState();
  delete s.got[k];
  if (on) { s.have[k] = Date.now(); s.paid[k] = { lb: packLb(k), at: Date.now() }; } else { delete s.have[k]; delete s.paid[k]; }
  saveList(s);
}

function amountText(parts) {
  const out = [];
  if (parts.vol) {
    const t = parts.vol;
    if (t >= 12) out.push(`${fmtQty(Math.round(t / 48 * 4) / 4)} ${t / 48 > 1 ? 'cups' : 'cup'}`);
    else if (t >= 3) out.push(`${fmtQty(Math.round(t / 3 * 2) / 2)} tbsp`);
    else out.push(`${fmtQty(t)} tsp`);
  }
  if (parts.wt) {
    const o = parts.wt;
    out.push(o >= 16 ? `${fmtQty(Math.round(o / 16 * 4) / 4)} lb` : `${fmtQty(Math.round(o * 2) / 2)} oz`);
  }
  Object.keys(parts.other).forEach((u) => {
    const q = parts.other[u];
    out.push(`${fmtQty(q)}${u ? ` ${unitText(u, q)}` : ''}`);
  });
  return out.join(' + ');
}

export async function buildShoppingList() {
  await settle();
  const st = getListState();
  const entries = listEntries(true);
  const ids = entries.map((x) => x.id);
  const items = {};
  let missing = 0;
  const recipes = await Promise.all(ids.map((id) => getRecipe(id).catch(() => null)));
  planned = entries.map((x, n) => ({ key: x.key, meal: x.meal, id: x.id, known: !!recipes[n], lbs: recipes[n] ? lbsOf(recipes[n], ownScale(x, recipes[n])) : {} }));
  recipes.forEach((r, n) => {
    if (!r) { if (!/^my-/.test(ids[n])) missing++; return; }
    const scale = ownScale(entries[n], r);
    (r.ingredients || []).forEach((i) => {
      if (typeof i === 'string') return;
      const key = itemKey(i);
      if (!key || SKIP.indexOf(key) >= 0) return;
      const it = items[key] || (items[key] = {
        key, name: key, aisle: i.aisle || 'pantry', from: [], lb: 0, spice: true,
        parts: { vol: 0, wt: 0, other: {} },
      });
      if (it.from.indexOf(r.title) < 0) it.from.push(r.title);
      const need = needOf(i);
      if (need && !need.staple) { it.spice = false; it.lb += need.lb * scale; }
      if (i.q == null) return;
      const q = i.q * scale;
      if (VOL[i.u]) it.parts.vol += q * VOL[i.u];
      else if (WT[i.u]) it.parts.wt += q * WT[i.u];
      else it.parts.other[i.u] = (it.parts.other[i.u] || 0) + q;
    });
  });

  lastBuy = {};
  const list = Object.keys(items).map((k) => {
    const it = items[k];
    const paid = !it.spice && paidFor(st, k);
    const short = paid ? it.lb - paid.lb : 0;
    const more = short > 0.05 * (paid ? paid.lb : 0);
    const have = more || st.got[k] ? false : it.spice && !(k in st.have) ? true : inHouse(st, k);
    const b = it.spice ? { cost: 0, text: '', lb: 0 } : buy(k, more ? short : it.lb - (paid && st.got[k] && isObj(paid.was) ? paid.was.lb : 0));
    lastBuy[k] = b.lb;
    if (more && b.text) b.text += ' more';
    const p = (productOf(k) || {}).p;
    return { key: k, name: it.name, aisle: /^frozen/.test(k) ? 'frozen' : (p && !it.spice && p.aisle) || it.aisle, amount: (!have && b.text) || amountText(it.parts), price: b.cost, from: it.from, got: !more && !!st.got[k], have };
  }).sort((a, b) => a.name.localeCompare(b.name));

  const sections = AISLES.map(([id, name]) => ({ id, name, items: list.filter((x) => !x.have && x.aisle === id) }))
    .filter((s) => s.items.length);
  const known = AISLES.map((a) => a[0]);
  const other = list.filter((x) => !x.have && known.indexOf(x.aisle) < 0);
  if (other.length) sections.push({ id: 'other', name: 'Other', items: other });
  return {
    sections, total: round2(list.reduce((n, x) => n + (x.have ? 0 : x.price), 0)), have: list.filter((x) => x.have), extras: st.extras, recipes: ids.length, missing,
    next: !!st.next, nextRecipes: nextWeekRecipeIds().length,
  };
}

export function setListNextWeek(on) {
  const s = getListState();
  if (on) s.next = true; else delete s.next;
  saveList(s);
}

export function listSeen() { const s = read(SEEN_KEY, null); return Array.isArray(s) ? s : null; }
export function setListSeen(keys) {
  try { localStorage.setItem(SEEN_KEY, JSON.stringify(keys.slice(0, 1000))); } catch (e) { }
}

let countWas = null;
let countAt = 0;
window.addEventListener('kitchen-changed', () => { countWas = null; });
export async function shoppingCount() {
  if (countWas && Date.now() - countAt < 60 * 1000) return countWas;
  countAt = Date.now();
  const asked = countWas = buildShoppingList().then((l) => l.sections.reduce((n, s) => n + s.items.filter((x) => !x.got).length, 0)
    + l.extras.filter((x) => !x.got).length);
  asked.catch(() => { if (countWas === asked) countWas = null; });
  return asked;
}

export function gotAll(items, extras) {
  items.forEach((x) => { if (!x.got) setGot(x.key, true); });
  extras.forEach((x) => { if (!x.got) setExtraGot(x.id, true); });
}
export function setHave(key, have) { const s = getListState(); s.have[key] = have; if (have) delete s.got[key]; saveList(s); }
export function setGot(key, got) {
  const s = getListState();
  const was = paidFor(s, key);
  if (got) {
    s.got[key] = true;
    if (lastBuy[key] > 0) s.paid[key] = { lb: (was ? was.lb : 0) + lastBuy[key], at: Date.now(), was: was ? { lb: was.lb, at: was.at, fz: was.fz } : 0 };
  } else {
    delete s.got[key];
    if (isObj(s.paid[key]) && isObj(s.paid[key].was)) s.paid[key] = s.paid[key].was; else delete s.paid[key];
  }
  saveList(s);
}

const MEASURE = /^(?:tsp|teaspoons?|tbsp|tablespoons?|cups?|oz|ounces?|lbs?|pounds?|g|grams?|kg|ml|l|lit(?:er|re)s?|pints?|quarts?|gallons?|fl|cans?|cloves?|sticks?|slices?|pieces?|bunch(?:es)?|heads?|sprigs?|stalks?|packages?|pkgs?|packs?|packets?|jars?|bottles?|bags?|box(?:es)?|dozen|pinch(?:es)?|dash(?:es)?|inch(?:es)?|cm)\b/i;

export function splitQty(text) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  let m = t.match(/^(\d{1,2})\s*(?:x|×|\*)\s*(\S.*)$/i);
  if (m && Number(m[1]) > 0) return { qty: Number(m[1]), text: m[2] };
  m = t.match(/^(\d{1,2})\s+(\S.*)$/);
  if (m && Number(m[1]) > 0 && !MEASURE.test(m[2]) && !/^[\d½⅓⅔¼¾⅛⅜⅝⅞]/.test(m[2])) return { qty: Number(m[1]), text: m[2] };
  m = t.match(/^(.*\S)\s*(?:x|×|\*)\s*(\d{1,2})$/i);
  if (m && Number(m[2]) > 0) return { qty: Number(m[2]), text: m[1] };
  return { qty: 0, text: t };
}

export function recentExtras() {
  const r = read(RECENT_KEY, []);
  return Array.isArray(r) ? r.filter((x) => typeof x === 'string' && x).slice(0, 12) : [];
}
function rememberExtra(text) {
  const k = norm(text);
  const r = [text].concat(recentExtras().filter((x) => norm(x) !== k)).slice(0, 12);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(r)); } catch (e) { }
  const u = read(USE_KEY, {});
  const use = isObj(u) ? u : {};
  const was = isObj(use[k]) ? use[k] : { n: 0 };
  delete use[k];
  use[k] = { t: String(text).slice(0, 60), n: Math.min(9999, (Number(was.n) || 0) + 1) };
  const keys = Object.keys(use);
  keys.slice(0, Math.max(0, keys.length - 60)).forEach((x) => { delete use[x]; });
  try { localStorage.setItem(USE_KEY, JSON.stringify(use)); } catch (e) { }
}
export function usedExtras() {
  const u = read(USE_KEY, {});
  if (!isObj(u)) return [];
  const out = [];
  Object.keys(u).forEach((k, i) => { const x = u[k]; if (isObj(x) && typeof x.t === 'string' && x.t) out.push({ text: x.t, n: Number(x.n) || 1, i }); });
  return out.sort((a, b) => b.n - a.n || b.i - a.i).map((x) => ({ text: x.text, n: x.n }));
}

export function addExtra(text) {
  const parts = splitQty(String(text || '').slice(0, 60));
  const t = parts.text.slice(0, 60);
  if (!t) return '';
  const s = getListState();
  const key = itemKey({ item: t }) || norm(t);
  const same = s.extras.filter((x) => norm(x.text) === norm(t))[0];
  rememberExtra(t);
  if (same) {
    if (!same.got) {
      if (!parts.qty) return 'there';
      same.qty = Math.min(99, (same.qty || 1) + parts.qty);
      saveList(s);
      return 'more';
    }
    same.got = false;
    if (parts.qty > 1) same.qty = parts.qty; else delete same.qty;
    saveList(s);
    return 'back';
  }
  if (plannedKeys().indexOf(key) >= 0) {
    const markedHave = key in s.have ? !!s.have[key] : isStapleKey(key);
    if (!markedHave && !s.got[key]) return 'there';
    s.have[key] = false;
    delete s.got[key];
    saveList(s);
    return 'back';
  }
  const x = { id: `x${Date.now()}${Math.random().toString(36).slice(2, 5)}`, text: t, got: false };
  if (parts.qty > 1) x.qty = Math.min(99, parts.qty);
  s.extras.push(x);
  return saveList(s) ? 'added' : 'unsaved';
}
export function setExtraQty(id, n) {
  const s = getListState();
  n = Math.max(1, Math.min(99, Math.round(n)));
  s.extras.forEach((x) => { if (x.id === id) { if (n > 1) x.qty = n; else delete x.qty; } });
  saveList(s);
}
export function retextExtras(texts) {
  const s = getListState();
  let changed = false;
  s.extras.forEach((x) => {
    if (!texts[x.id]) return;
    const p = splitQty(String(texts[x.id]).slice(0, 60));
    const qty = p.qty > 1 ? Math.min(99, p.qty) : 0;
    if (!p.text || (x.text === p.text && (x.qty || 0) === qty)) return;
    x.text = p.text;
    if (qty) x.qty = qty; else delete x.qty;
    changed = true;
  });
  if (changed) saveList(s);
}
export const extraText = (x) => (x.qty > 1 ? `${x.qty} × ${x.text}` : x.text);

export const listSnapshot = () => JSON.stringify(getListState());
export function restoreList(snap) {
  try { const s = JSON.parse(snap); if (isObj(s)) { localStorage.setItem(LIST_KEY, JSON.stringify(s)); } } catch (e) { }
  window.dispatchEvent(new Event('kitchen-changed'));
}
function plannedKeys() {
  const out = [];
  listEntries(true).forEach(({ id }) => {
    const r = cachedRecipe(id);
    ((r && r.ingredients) || []).forEach((i) => { if (typeof i !== 'string') out.push(itemKey(i)); });
  });
  return out;
}
export function setExtraGot(id, got) { const s = getListState(); s.extras.forEach((x) => { if (x.id === id) x.got = got; }); saveList(s); }
export function removeExtra(id) { const s = getListState(); s.extras = s.extras.filter((x) => x.id !== id); saveList(s); }

export function resetList() { saveList({ have: {}, got: {}, extras: [] }); }

const GOING_KEY = 'kitchen.listgoing.v1';
const GOING_MS = 18 * 60 * 60 * 1000;
export function getGoing() {
  const g = read(GOING_KEY, null);
  return isObj(g) && typeof g.name === 'string' && g.name && Date.now() - Number(g.at) < GOING_MS && Number(g.at) <= Date.now() + 60000
    ? { name: g.name.slice(0, 40), at: Number(g.at) } : null;
}
export function setGoing(name) {
  if (name) { write(GOING_KEY, { name: String(name).slice(0, 40), at: Date.now() }); return; }
  try { localStorage.removeItem(GOING_KEY); } catch (e) { }
  window.dispatchEvent(new Event('kitchen-changed'));
}

const phoneSubs = [];
export function onPhoneChange(cb) {
  phoneSubs.push(cb);
  return () => { const i = phoneSubs.indexOf(cb); if (i >= 0) phoneSubs.splice(i, 1); };
}

let syncTimer;
export function startShoppingSync() {
  const N = window.TabletNative;
  if (!N || !N.setShoppingList) return;
  const push = () => {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(async () => {
      try {
        const l = await buildShoppingList();
        N.setShoppingList(JSON.stringify({
          updated: Date.now(),
          recipes: l.recipes,
          sections: l.sections.map((s) => ({ name: s.name, items: s.items.map((x) => ({ key: x.key, name: x.name, amount: x.amount, got: x.got })) })),
          extras: l.extras.map((x) => ({ id: x.id, text: extraText(x), got: x.got })),
        }));
      } catch (e) { }
    }, 400);
  };
  onKitchenChanged(push);
  window.addEventListener('tablet-shopping', (e) => {
    const a = e.detail || {};
    const told = { act: a.act, kind: a.kind === 'extra' ? 'extra' : 'item', key: String(a.key || ''), got: !!a.got, name: '' };
    const extraNamed = (id) => (getListState().extras.filter((x) => x.id === id)[0] || {}).text || '';
    if (a.act === 'got') {
      told.name = a.kind === 'extra' ? extraNamed(a.key) : String(a.key || '');
      if (a.kind === 'extra') setExtraGot(a.key, !!a.got); else setGot(a.key, !!a.got);
    } else if (a.act === 'add') {
      const t = splitQty(String(a.text || '').slice(0, 60)).text;
      told.result = addExtra(a.text);
      const k = norm(t);
      const x = getListState().extras.filter((y) => norm(y.text) === k)[0];
      told.kind = x ? 'extra' : 'item';
      told.key = x ? x.id : k;
      told.name = t;
    } else if (a.act === 'remove') {
      told.kind = 'extra';
      told.name = extraNamed(a.key) || String(a.text || '');
      removeExtra(a.key);
    } else return;
    phoneSubs.forEach((cb) => { try { cb(told); } catch (err) { } });
  });
  push();
  setInterval(push, 60 * 60 * 1000);
}

export const favorites = () => read(FAV_KEY, []);
export const isFavorite = (id) => favorites().indexOf(id) >= 0;
export function toggleFavorite(id) {
  const f = favorites().filter((x) => x !== id);
  if (f.length === favorites().length) f.unshift(id);
  write(FAV_KEY, f.slice(0, 500));
  return f.indexOf(id) >= 0;
}

// How many you usually cook for (Settings, Recipes). 0 means as the recipe is written.
const HOME_SERVES_KEY = 'kitchen.homeserves.v1';
export const homeServes = () => { try { const v = localStorage.getItem(HOME_SERVES_KEY); return v == null ? 2 : +v || 0; } catch (e) { return 2; } };
export function setHomeServes(n) { return write(HOME_SERVES_KEY, n); }
// Baking is left as written: nobody can make two cookies' worth of dough.
const usualServes = (r) => (homeServes() && (r.type || r.ty) !== 'dessert' && !/(bread|biscuits|scones|buns)\b/i.test(r.title || r.t || '') ? homeServes() : r.serves || r.s || 0);
export function servingsFor(r) {
  const n = read(SERVES_KEY, {})[r.id];
  return n && n > 0 ? n : usualServes(r);
}
export const scaleFor = (r) => (r.serves ? servingsFor(r) / r.serves : 1);
export function setServings(r, n) {
  const all = read(SERVES_KEY, {});
  n = Math.max(1, Math.min(Math.max(24, r.serves || 0), Math.round(n)));
  if (n === usualServes(r)) delete all[r.id]; else all[r.id] = n;
  write(SERVES_KEY, all);
}
