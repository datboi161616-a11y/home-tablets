import { parseIngredient } from './my-recipes.js';
import { favorites, getPlan } from './meal-plan.js';

// To drop a site, delete its line here. Its ids further down are then ignored.
export const SITES = {
  rte: { name: 'RecipeTin Eats', base: 'https://www.recipetineats.com' },
  bb: { name: 'Budget Bytes', base: 'https://www.budgetbytes.com' },
  nk: { name: 'Natasha’s Kitchen', base: 'https://natashaskitchen.com' },
  ll: { name: 'Love and Lemons', base: 'https://www.loveandlemons.com' },
  ouac: { name: 'Once Upon a Chef', base: 'https://www.onceuponachef.com' },
  trc: { name: 'The Recipe Critic', base: 'https://therecipecritic.com' },
  swp: { name: 'Spend With Pennies', base: 'https://www.spendwithpennies.com' },
  st: { name: 'Skinnytaste', base: 'https://www.skinnytaste.com' },
  mb: { name: 'Minimalist Baker', base: 'https://minimalistbaker.com' },
  wol: { name: 'The Woks of Life', base: 'https://thewoksoflife.com' },
  jc: { name: 'Jo Cooks', base: 'https://www.jocooks.com' },
  med: { name: 'The Mediterranean Dish', base: 'https://www.themediterraneandish.com' },
  ab: { name: 'Immaculate Bites', base: 'https://www.africanbites.com' },
  sl: { name: 'Salt & Lavender', base: 'https://www.saltandlavender.com' },
  ie: { name: 'Isabel Eats', base: 'https://www.isabeleats.com' },
  lil: { name: 'Lil’ Luna', base: 'https://lilluna.com' },
  sm: { name: 'The Seasoned Mom', base: 'https://www.theseasonedmom.com' },
  ihn: { name: 'I Heart Naptime', base: 'https://www.iheartnaptime.net' },
  hne: { name: 'House of Nash Eats', base: 'https://houseofnasheats.com' },
  mel: { name: 'Mel’s Kitchen Cafe', base: 'https://www.melskitchencafe.com' },
  ebf: { name: 'Eating Bird Food', base: 'https://www.eatingbirdfood.com' },
  lsk: { name: 'Little Sunny Kitchen', base: 'https://littlesunnykitchen.com' },
  fgf: { name: 'Feel Good Foodie', base: 'https://feelgoodfoodie.net' },
  cdc: { name: 'Creme de la Crumb', base: 'https://www.lecremedelacrumb.com' },
  wp: { name: 'Well Plated', base: 'https://www.wellplated.com' },
  sah: { name: 'The Stay At Home Chef', base: 'https://thestayathomechef.com' },
  rm: { name: 'Rasa Malaysia', base: 'https://rasamalaysia.com' },
  gws: { name: 'Gonna Want Seconds', base: 'https://www.gonnawantseconds.com' },
  daz: { name: 'Dinner at the Zoo', base: 'https://www.dinneratthezoo.com' },
  ak: { name: 'Ambitious Kitchen', base: 'https://www.ambitiouskitchen.com' },
  rr: { name: 'Recipe Runner', base: 'https://reciperunner.com' },
  mot: { name: 'Mom On Timeout', base: 'https://www.momontimeout.com' },
  tbs: { name: 'Tastes Better From Scratch', base: 'https://tastesbetterfromscratch.com' },
  cc: { name: 'The Chunky Chef', base: 'https://www.thechunkychef.com' },
  efr: { name: 'Easy Family Recipes', base: 'https://easyfamilyrecipes.com' },
  kk: { name: 'Kristine’s Kitchen', base: 'https://kristineskitchenblog.com' },
  jfs: { name: 'JoyFoodSunshine', base: 'https://joyfoodsunshine.com' },
  ds: { name: 'Downshiftology', base: 'https://downshiftology.com' },
  fvk: { name: 'Valerie’s Kitchen', base: 'https://www.fromvalerieskitchen.com' },
  cal: { name: 'Cooked & Loved', base: 'https://www.cookedandloved.com' },
  gc: { name: 'Grandbaby Cakes', base: 'https://grandbaby-cakes.com' },
  gd: { name: 'Gimme Delicious', base: 'https://www.gimmedelicious.com' },
  ige: { name: 'Iowa Girl Eats', base: 'https://iowagirleats.com' },
  cd: { name: 'Cafe Delites', base: 'https://cafedelites.com' },
  ntp: { name: 'Number 2 Pencil', base: 'https://www.number-2-pencil.com' },
  twd: { name: 'The Wholesome Dish', base: 'https://www.thewholesomedish.com' },
};
const SITE_IDS = Object.keys(SITES);
export const isWebId = (id) => /^web:[a-z]+:\d+$/.test(String(id || ''));
const API = '/wp-json/wp/v2/';
const LIST_FIELDS = '_fields=id,recipe.name,recipe.image_url,recipe.total_time,recipe.prep_time,recipe.cook_time,recipe.nutrition,recipe.ingredients_flat';
const FULL_FIELDS = '_fields=id,link,recipe.name,recipe.image_url,recipe.summary,recipe.servings,recipe.prep_time,recipe.cook_time,'
  + 'recipe.total_time,recipe.tags,recipe.ingredients_flat,recipe.instructions_flat,recipe.nutrition';
const PER_SITE = 6;
const SEARCH_MS = 9000;
const RECIPE_MS = 15000;

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', deg: '°',
  frac12: '½', frac14: '¼', frac34: '¾', frac13: '⅓', frac23: '⅔', frac18: '⅛', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“',
  eacute: 'é', egrave: 'è', ntilde: 'ñ', times: '×', reg: '®', trade: '™', copy: '©', bull: '•', middot: '·' };
const decode = (s) => String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z0-9]+);/gi, (m, e) => {
  if (e[0] === '#') {
    const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
  }
  return NAMED[e.toLowerCase()] != null ? NAMED[e.toLowerCase()] : m;
});
export function plainText(html) {
  return decode(String(html == null ? '' : html)
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' '))
    .replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
}
const noNotes = (s) => s.replace(/\(?\s*\b(see )?(the )?notes?( \d+(\s*(&|and|,)\s*\d+)*| below| above)?\s*\)/gi, ' ')
  .replace(/\(?\s*\b(see )?notes? \d+(\s*(&|and|,)\s*\d+)*\s*\)?/gi, ' ').replace(/\(\s*\)/g, ' ')
  .replace(/\s+([,.;:)])/g, '$1').replace(/\s+/g, ' ').trim();
const tidyTitle = (s) => plainText(s).replace(/\s+recipe(?=\s*(\(|$))/i, '').slice(0, 80);

function read(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem(key) || 'null'); return v == null ? fallback : v; } catch (e) { return fallback; }
}
function write(key, v) {
  try { localStorage.setItem(key, JSON.stringify(v)); return true; } catch (e) { return false; }
}
const online = () => !(typeof navigator !== 'undefined' && navigator.onLine === false);

async function getJson(url, ms, signal) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  const stop = () => ctl.abort();
  if (signal) { if (signal.aborted) ctl.abort(); else signal.addEventListener('abort', stop); }
  try {
    const res = await fetch(url, { signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!res.ok) throw new Error(String(res.status));
    return await res.json();
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', stop);
  }
}

function cleanImage(u) {
  u = String(u || '');
  return /^https:\/\/[a-z0-9.-]+\/[^\s"'<>()\\]+$/i.test(u) ? u : '';
}
export function thumbUrl(u) {
  u = cleanImage(u);
  if (!u) return '';
  if (/\/tachyon\//.test(u)) return `${u.replace(/\?.*$/, '')}?resize=400%2C400`;
  const p = u.replace(/\?.*$/, '').replace(/-scaled(\.[a-z]+)$/i, '$1');
  return /\.(jpe?g|png|webp)$/i.test(p) ? p.replace(/(-\d+x\d+)?\.(jpe?g|png|webp)$/i, '-500x500.$2') : u;
}
export function altThumb(u) {
  u = cleanImage(u);
  if (!u || /\/tachyon\//.test(u)) return '';
  return `https://i0.wp.com/${u.replace(/^https:\/\//, '').replace(/\?.*$/, '')}?resize=400%2C400`;
}
export function photoUrl(u) {
  u = cleanImage(u);
  if (!u) return '';
  if (/\/tachyon\//.test(u)) return `${u.replace(/\?.*$/, '')}?resize=800%2C800`;
  if (/-scaled\.[a-z]+$/i.test(u)) return `https://i0.wp.com/${u.replace(/^https:\/\//, '').replace(/\?.*$/, '')}?resize=800%2C800`;
  return u;
}

const KINDS = [
  ['indian', /indian|curry|masala|tikka|korma|dal\b|biryani|tandoori|naan|paneer/],
  ['thai', /thai|vietnam|pho\b|pad thai|banh mi|laksa/],
  ['chinese', /chinese|stir.?fry|lo mein|chow mein|dumpling|kung pao|szechuan|sichuan|wonton|fried rice/],
  ['japanese', /japanese|teriyaki|ramen|udon|sushi|katsu|miso|tempura/],
  ['korean', /korean|bulgogi|kimchi|gochujang|bibimbap/],
  ['mexican', /mexican|tex.?mex|taco|burrito|enchilada|quesadilla|fajita|salsa|carnitas|birria|tamale|nacho/],
  ['italian', /italian|pasta|lasagna|risotto|pizza|gnocchi|parmigiana|parmesan|carbonara|bolognese|spaghetti|penne/],
  ['mediterranean', /greek|mediterranean|middle eastern|lebanese|turkish|moroccan|israeli|souvlaki|gyro|falafel|hummus|shawarma|tzatziki/],
  ['southern', /southern|cajun|creole|bbq|barbecue|gumbo|jambalaya|cornbread|biscuits?\b/],
];
function kindOf(words, course) {
  if (/dessert|cake|cookie|baking|sweet|brownie|pie\b|tart\b|candy|cupcake|muffin/.test(course)) return { type: 'dessert', table: 'desserts' };
  if (/breakfast|brunch/.test(course)) return { type: 'breakfast', table: 'breakfast' };
  const k = KINDS.find(([, re]) => re.test(words));
  if (/lunch|sandwich|salad/.test(course) && !k) return { type: 'lunch', table: 'lunch' };
  return { type: 'dinner', table: k ? k[0] : 'american' };
}

const FRAC = { '½': 0.5, '⅓': 1 / 3, '⅔': 2 / 3, '¼': 0.25, '¾': 0.75, '⅛': 0.125, '⅜': 0.375, '⅝': 0.625, '⅞': 0.875 };
const NUM = '(\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d*\\.?\\d+\\s*[½⅓⅔¼¾⅛⅜⅝⅞]?|[½⅓⅔¼¾⅛⅜⅝⅞])';
const MEASURE = new RegExp(`${NUM}(?:\\s*(?:-|–|to)\\s*${NUM})?(?:\\s*-?\\s*)(fl\\.?\\s*oz|[a-zA-Z]+\\.?)?`, 'g');
function num(t) {
  t = String(t).trim();
  let m = t.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (m) return +m[1] + m[2] / m[3];
  m = t.match(/^(\d+)\/(\d+)$/);
  if (m) return m[2] > 0 ? m[1] / m[2] : 0;
  m = t.match(/^(\d*\.?\d+)?\s*([½⅓⅔¼¾⅛⅜⅝⅞])?$/);
  if (m) return (m[1] ? parseFloat(m[1]) : 0) + (m[2] ? FRAC[m[2]] : 0);
  return 0;
}
const US = { cup: 'cup', cups: 'cup', c: 'cup', tablespoon: 'tbsp', tablespoons: 'tbsp', tbsp: 'tbsp', tbs: 'tbsp', tbl: 'tbsp', tbsps: 'tbsp',
  teaspoon: 'tsp', teaspoons: 'tsp', tsp: 'tsp', tsps: 'tsp', pound: 'lb', pounds: 'lb', lb: 'lb', lbs: 'lb', ounce: 'oz', ounces: 'oz', oz: 'oz',
  quart: 'quart', quarts: 'quart', qt: 'quart', pint: 'pint', pints: 'pint', pt: 'pint' };
const METRIC = { g: 'g', gram: 'g', grams: 'g', gr: 'g', kg: 'kg', kilo: 'kg', kilos: 'kg', kilogram: 'kg', kilograms: 'kg',
  ml: 'ml', millilitre: 'ml', milliliter: 'ml', millilitres: 'ml', milliliters: 'ml', l: 'l', litre: 'l', liter: 'l', litres: 'l', liters: 'l' };
const round = (x, step) => Math.max(step, Math.round(x / step) * step);
function toUS(q, unit) {
  if (unit === 'kg') { q *= 1000; unit = 'g'; }
  if (unit === 'l') { q *= 1000; unit = 'ml'; }
  if (unit === 'g') { const oz = q / 28.35; return oz >= 16 ? [round(oz / 16, 0.25), 'lb'] : [round(oz, oz < 4 ? 0.5 : 1), 'oz']; }
  const tsp = q / 4.93;
  if (tsp < 3) return [round(tsp, 0.25), 'tsp'];
  if (tsp < 12) return [round(tsp / 3, 0.5), 'tbsp'];
  return [round(tsp / 48, 0.25), 'cup'];
}
function measureText(amount, unit) {
  const s = plainText(`${amount || ''} ${unit || ''}`).replace(/([a-z.])\s*\/\s*(?=\d)/gi, '$1 / ');
  const found = [];
  let m;
  MEASURE.lastIndex = 0;
  while ((m = MEASURE.exec(s))) {
    if (!m[0].trim()) { MEASURE.lastIndex++; continue; }
    const word = (m[3] || '').toLowerCase().replace(/\.$/, '').replace(/^fl\.?\s*oz$/, 'floz');
    found.push({ q: num(m[1]), word, at: m.index, len: m[0].length });
  }
  const us = found.find((f) => US[f.word] || f.word === 'floz');
  const metric = found.find((f) => METRIC[f.word]);
  let pick = us || metric || found[0];
  if (!pick || !(pick.q > 0)) return { text: '', rest: s };
  let qty = pick.q;
  let u = '';
  if (pick === us) {
    if (pick.word === 'floz') { [qty, u] = toUS(pick.q * 29.57, 'ml'); } else u = US[pick.word];
  } else if (pick === metric) [qty, u] = toUS(pick.q, METRIC[pick.word]);
  let rest = s;
  found.filter((f) => f === pick || f === us || f === metric).sort((a, b) => b.at - a.at).forEach((f) => {
    rest = rest.slice(0, f.at) + rest.slice(f.at + f.len);
  });
  rest = rest.replace(/^[\s/,]+|[\s/,]+$/g, '').replace(/\(\s*\)/g, '').trim();
  if (pick !== us && pick !== metric) { u = pick.word; pick = null; }
  const q = Math.round(qty * 1000) / 1000;
  const count = pick && found.find((f) => f !== us && f !== metric && (!f.word || f.word === 'x'));
  if (count && count.at < pick.at) rest = rest.replace(/^\s*x?\s*\d+(\.\d+)?\s*(x\s*)?/i, '').replace(/^[\s/,]+/, '').trim();
  const tin = rest.match(/^(?:x\s+)?(cans?|tins?|jars?)\b\s*/i);
  if (pick && tin) {
    return { text: `${count ? count.q : 1} (${q} ${u}) ${/^j/i.test(tin[1]) ? 'jar' : 'can'}`, rest: rest.slice(tin[0].length).trim() };
  }
  if (count && count.at < pick.at && count.q > 0) return { text: `${count.q} (${q} ${u})`, rest, sized: true };
  return { text: `${q} ${u}`.trim(), rest };
}

const MORE_AISLES = [
  ['international', /\b(soy sauce|fish sauce|oyster sauce|hoisin|sriracha|sesame oil|mirin|rice vinegar|curry paste|gochujang|miso|sambal|tahini|coconut aminos|rice noodles|nori|wonton wrappers?|kecap|shaoxing|chipotles? in adobo|harissa|panko)\b/],
  ['spices', /\b(turmeric|garam masala|curry powder|cardamom|cayenne|chilli powder|chili flakes|red pepper flakes|coriander seeds?|ground coriander|cumin|fennel seeds?|mustard seeds?|smoked paprika|italian seasoning|cajun seasoning|taco seasoning|bay leaf|bay leaves|dried \w+|star anise|cloves? ground|ground \w+|sesame seeds)\b/],
  ['dairy', /\b(yoghurt|ghee|heavy cream|thickened cream|creme fraiche|crème fraîche|ricotta|feta|halloumi|mascarpone|gruyere|egg yolks?|egg whites?)\b/],
  ['produce', /\b(shallots?|leeks?|scallions?|green onions?|spring onions?|eggplants?|aubergine|courgettes?|chillies|chiles|jalapeños?|coriander|cilantro|mint|dill|chives|thyme|rosemary|sage|lemongrass|bok choy|snow peas|sweet potato(es)?|pumpkin|beetroot|beets?|radish(es)?|asparagus|peas|corn on the cob|fresh \w+)\b/],
];
function aisleFor(item, guess, unit) {
  const t = String(item).toLowerCase();
  if (unit === 'can') return 'canned';
  if (/\b(water|ice)\b/.test(t) && !/watermelon|water chestnut/.test(t)) return 'pantry';
  if (/\b(stock|broth)\b/.test(t) && !/cube|powder/.test(t)) return 'canned';
  const hit = MORE_AISLES.find(([, re]) => re.test(t));
  return hit ? hit[0] : guess;
}

const PREP = /^((?:finely|roughly|coarsely|thinly|freshly|lightly|firmly)\s+)?(chopped|minced|diced|sliced|grated|crushed|shredded|peeled|packed|softened|melted|cubed|torn|ground(?= (?:black|white) pepper))(\s+and)?\s+/i;
function shortNote(t) {
  t = String(t || '').trim();
  if (t.length <= 60) return t;
  let cut = t.slice(0, 60);
  const at = Math.max(cut.lastIndexOf(','), cut.lastIndexOf(';'), cut.lastIndexOf(' ('), cut.lastIndexOf(' or '));
  cut = at > 20 ? cut.slice(0, at) : cut.replace(/\s+\S*$/, '');
  if ((cut.match(/\(/g) || []).length > (cut.match(/\)/g) || []).length) cut = cut.replace(/\s*\([^)]*$/, '');
  return cut.replace(/[\s,;:-]+$/, '');
}

export function webIngredient(x) {
  let name = noNotes(plainText(x.name));
  let notes = noNotes(plainText(x.notes).replace(/\$\s?\d+(\.\d+)?\s*\**/g, ' ').replace(/\*+/g, ' '))
    .replace(/^[\s,;:-]+|[\s,;:-]+$/g, '').replace(/^\(([^()]*)\)$/, '$1').trim();
  if (!name) return null;
  const prep = [];
  let p;
  while ((p = name.match(PREP)) && name.length > p[0].length && !/^tomato/i.test(name.slice(p[0].length))) {
    prep.push(p[0].replace(/\s+and\s*$/i, '').trim());
    name = name.slice(p[0].length);
  }
  const m = measureText(x.amount, x.unit);
  if (m.sized && /\b(one |a )?(can|tin)\b/i.test(notes)) {
    m.text += ' can';
    notes = notes.replace(/\b(one |a )?(can|tin)\b,?\s*/i, '').replace(/^[\s,;:-]+|[\s,;:-]+$/g, '');
  }
  const line = `${m.text} ${m.rest && !/^\(/.test(m.rest) ? `${m.rest} ` : ''}${name}`.trim();
  const out = parseIngredient(line.replace(/,/g, ' '));
  const extra = [prep.join(' and ').toLowerCase(), m.rest && /^\(/.test(m.rest) ? m.rest.replace(/^\(|\)$/g, '') : '', notes].filter(Boolean).join(', ');
  if (extra) out.note = shortNote(extra);
  out.item = String(out.item).toLowerCase().slice(0, 60);
  out.aisle = aisleFor(out.item, out.aisle, out.u);
  return out;
}

function splitStep(text) {
  if (text.length <= 230) return [text];
  const sentences = text.split(/(?<=[.!?;])\s+(?=[A-Z0-9(])/);
  const out = [];
  let cur = '';
  sentences.forEach((x) => {
    x = x.trim();
    if (!x) return;
    if (cur && (cur + ' ' + x).length > 200) { out.push(cur); cur = x; } else cur = cur ? `${cur} ${x}` : x;
  });
  if (cur) {
    if (out.length && cur.length < 60 && (out[out.length - 1] + ' ' + cur).length <= 250) out[out.length - 1] += ` ${cur}`;
    else out.push(cur);
  }
  return out.map((x) => x.slice(0, 600));
}

export function titleFit(title, q) {
  const words = String(q || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(' ').filter((w) => w.length > 1);
  if (!words.length) return 2;
  const t = ` ${String(title).toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;
  const stem = (w) => (w.length > 4 && /oes$/.test(w) ? w.slice(0, -2) : w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w);
  const whole = (w) => new RegExp(` ${stem(w)}(s|es)? `).test(t);
  const n = words.filter(whole).length;
  return n === words.length ? 2 : n ? 1 : 0;
}

// Some sites list 0 g of sugar for things like cinnamon rolls, so the ingredients get checked too.
const SWEET = /\b(sugars?|honey|syrups?|agave|molasses|treacle|nectar|sweetener|caramel|dulce de leche|condensed milk|marshmallows?|cand(y|ies)|frosting|icing|nutella|jam|jelly|preserves|marmalade|cola|coke|root beer|chocolate chips|cake mix|apples?|applesauce|pears?|mango(e?s)?|watermelon|grapes|cherries|dates|raisins|figs?|prunes|dried (cranberries|fruit|apricots)|(apple|pear|pineapple|orange|cranberry|cherry|grape|pomegranate) juice|ketchup|(bbq|barbecue|barbeque|teriyaki|hoisin|sweet chili) sauce|sweet relish)\b/i;
const NOT_SWEET = /sugar[- ]?snap|unsweetened|no[- ]sugar|sugar[- ]?free|without sugar|apple cider vinegar|watermelon radish/gi;
const hasSweet = (list) => !Array.isArray(list) || !list.length || list.some((i) => i && SWEET.test(plainText(i.name).replace(NOT_SWEET, ' ')));
function perServing(n, ingredients) {
  const num = (v) => (v == null || v === '' || !isFinite(v) ? null : Math.round(v * 10) / 10);
  return n && num(n.calories) ? { cal: num(n.calories), protein: num(n.protein), sugar: num(n.sugar), sweet: hasSweet(ingredients) } : null;
}

function toRecipe(site, data) {
  const R = data.recipe || {};
  const id = `web:${site}:${data.id}`;
  const title = tidyTitle(R.name) || 'Recipe';
  const names = (list) => (Array.isArray(list) ? list.map((t) => plainText(t && t.name)).join(' ') : '');
  const course = names((R.tags || {}).course).toLowerCase();
  const kind = kindOf(`${title} ${names((R.tags || {}).cuisine)} ${course}`.toLowerCase(), `${course} ${title.toLowerCase()}`);
  const prep = Math.max(0, Math.round(+R.prep_time || 0));
  const total = Math.max(0, Math.round(+R.total_time || 0));
  const cook = Math.max(Math.round(+R.cook_time || 0), total - prep, 0);
  const ingredients = [];
  (R.ingredients_flat || []).forEach((x) => {
    if (!x || x.type === 'group') return;
    const ing = webIngredient(x);
    if (ing) ingredients.push(ing);
  });
  const steps = [];
  let group = '';
  (R.instructions_flat || []).forEach((x) => {
    if (!x) return;
    if (x.type === 'group') { group = plainText(x.name).replace(/[:\s]+$/, ''); return; }
    const text = noNotes(plainText(x.text));
    if (!text) return;
    const first = group && !steps.some((s) => s.group === group);
    splitStep(first ? `${group}: ${text}` : text).forEach((t) => steps.push({ text: t, group }));
  });
  steps.forEach((s) => { delete s.group; });
  const blurb = plainText(R.summary).replace(/^recipe video (above|below)\.?\s*/i, '').split(/(?<=[.!?])\s/)[0] || '';
  const link = String(data.link || '');
  const r = {
    id, title, blurb: blurb.length <= 120 ? blurb : '', cuisine: 'web', type: kind.type, table: kind.table,
    serves: Math.min(200, Math.max(1, Math.round(parseFloat(R.servings) || 4))), prep, cook,
    tags: prep + cook > 0 && prep + cook <= 30 ? ['quick'] : [],
    nu: perServing(R.nutrition, R.ingredients_flat),
    ingredients, steps, web: true, site: SITES[site].name,
    source: { site: SITES[site].name, url: /^https:\/\//.test(link) ? link : SITES[site].base },
    thumb: thumbUrl(R.image_url), thumbAlt: altThumb(R.image_url), photo: photoUrl(R.image_url),
  };
  return r;
}
export const entryOf = (r) => ({ id: r.id, t: r.title, c: 'web', ty: r.type, m: (r.prep || 0) + (r.cook || 0), g: r.tags || [],
  nu: r.nu || null, b: '', s: r.serves, img: r.thumb, alt: r.thumbAlt || '', site: r.site, table: r.table });

const INDEX_KEY = 'web.index.v1';
const RECENT_MAX = 60;
const KEPT_MAX = 300;
let index = null;
const loadIndexList = () => {
  if (!index) index = (read(INDEX_KEY, []) || []).filter((x) => x && isWebId(x.id) && typeof x.t === 'string');
  return index;
};
const saveIndex = () => write(INDEX_KEY, index);
const memo = {};

let refsAt = 0;
let refs = {};
function references() {
  if (Date.now() - refsAt < 5000) return refs;
  refsAt = Date.now();
  refs = {};
  const add = (id) => { if (isWebId(id)) refs[id] = 1; };
  try { favorites().forEach(add); } catch (e) { }
  try { const plan = getPlan(); Object.keys(plan).forEach((k) => ['breakfast', 'lunch', 'dinner'].forEach((m) => (plan[k][m] || []).forEach(add))); } catch (e) { }
  (read('recipes.cooked.v1', []) || []).forEach((x) => add(x && x.id));
  try {
    for (let k = 0; k < localStorage.length; k++) {
      const key = localStorage.key(k);
      if (key && key.indexOf('recipe.v1.web:') === 0) add(key.slice(10));
    }
  } catch (e) { }
  return refs;
}
function tidy() {
  const list = loadIndexList();
  const now = references();
  let changed = false;
  list.forEach((x) => { if (now[x.id] && !x.keep) { x.keep = 1; changed = true; } });
  let recent = 0;
  let kept = 0;
  const out = list.filter((x) => {
    const stay = x.keep ? (++kept <= KEPT_MAX || now[x.id]) : ++recent <= RECENT_MAX;
    if (!stay) { try { localStorage.removeItem(`web.r.${x.id}`); } catch (e) { } delete memo[x.id]; changed = true; }
    return stay;
  });
  index = out;
  if (changed) saveIndex();
}
function remember(entry, full) {
  const list = loadIndexList().filter((x) => x.id !== entry.id);
  const old = loadIndexList().find((x) => x.id === entry.id);
  list.unshift(Object.assign({}, entry, { at: Date.now(), keep: (old && old.keep) || entry.keep || 0 }));
  index = list;
  if (full) {
    memo[entry.id] = full;
    if (!write(`web.r.${entry.id}`, full)) {
      index = list.filter((x, i) => {
        if (x.keep || i < 10) return true;
        try { localStorage.removeItem(`web.r.${x.id}`); } catch (e) { }
        return false;
      });
      write(`web.r.${entry.id}`, full);
    }
  }
  tidy();
  saveIndex();
}

export function webEntries() {
  tidy();
  return loadIndexList();
}
export function cachedWebRecipe(id) {
  if (memo[id]) return memo[id];
  const r = read(`web.r.${id}`, null);
  if (r && r.id === id && Array.isArray(r.ingredients)) { memo[id] = r; return r; }
  return undefined;
}

const loading = {};
export function loadWebRecipe(id) {
  const have = cachedWebRecipe(id);
  if (have) {
    const e = loadIndexList().find((x) => x.id === id);
    if (e && Date.now() - (e.at || 0) > 60000) remember(entryOf(have), null);
    return Promise.resolve(have);
  }
  const m = String(id).match(/^web:([a-z]+):(\d+)$/);
  if (!m || !SITES[m[1]]) return Promise.resolve(null);
  if (!loading[id]) {
    loading[id] = getJson(`${SITES[m[1]].base}${API}wprm_recipe/${m[2]}?${FULL_FIELDS}`, RECIPE_MS)
      .then((data) => {
        if (!data || !data.recipe) return null;
        const r = toRecipe(m[1], data);
        remember(entryOf(r), r);
        return r;
      })
      .finally(() => { delete loading[id]; });
  }
  return loading[id];
}

export function keepWebRecipe(entry) {
  if (!entry || !isWebId(entry.id)) return;
  const known = loadIndexList().find((x) => x.id === entry.id);
  if (!known) remember(Object.assign({}, entry, { keep: 1 }), null);
  else if (!known.keep) { known.keep = 1; saveIndex(); }
  if (!cachedWebRecipe(entry.id) && online()) loadWebRecipe(entry.id).catch(() => null);
}

const SEARCH_KEY = 'web.searches.v1';
const SEARCH_DAYS = 3;
const SEARCHES_KEPT = 15;
function searchCache() { const c = read(SEARCH_KEY, {}); return c && typeof c === 'object' ? c : {}; }
const cacheKey = (kind, q, page) => `${kind}3|${String(q).toLowerCase().trim()}|${page}`;
export function cachedWebSearch(kind, q, page = 1) {
  const hit = searchCache()[cacheKey(kind, q, page)];
  return hit && Date.now() - hit.at < SEARCH_DAYS * 86400000 && Array.isArray(hit.list) ? hit : null;
}
function keepSearch(key, list, more) {
  const c = searchCache();
  c[key] = { at: Date.now(), list, more };
  const keys = Object.keys(c).sort((a, b) => c[b].at - c[a].at);
  keys.slice(SEARCHES_KEPT).forEach((k) => { delete c[k]; });
  if (!write(SEARCH_KEY, c)) { try { localStorage.removeItem(SEARCH_KEY); } catch (e) { } }
}


function listEntry(site, x, fit, meal) {
  const R = (x && x.recipe) || {};
  const t = tidyTitle(R.name);
  if (!t || !x.id) return null;
  const total = Math.round(+R.total_time || 0) || (Math.round(+R.prep_time || 0) + Math.round(+R.cook_time || 0));
  const k = kindOf(t.toLowerCase(), `${meal || ''} ${t.toLowerCase()}`);
  return { id: `web:${site}:${x.id}`, t, f: titleFit(t, fit), c: 'web', ty: k.type, m: total > 0 && total < 2000 ? total : 0, g: total > 0 && total <= 30 ? ['quick'] : [],
    nu: perServing(R.nutrition, R.ingredients_flat), b: '', s: 0, img: thumbUrl(R.image_url), alt: altThumb(R.image_url), site: SITES[site].name, table: k.table };
}

const COURSE = {
  breakfast: { rte: [532, 3310], bb: [1065, 12092], nk: [13332, 14213], ll: [1002, 2615, 1778, 2616], ouac: [1440, 2906, 2589],
    trc: [575, 113729], swp: [3089], st: [281, 469], mb: [13236, 17258], wol: [240, 288], jc: [2719, 12741], med: [14189, 19676], ab: [168], sl: [195], ie: [172],
    sm: [1055, 1320], mel: [23457], mot: [697, 4503], ebf: [12423, 14413], gd: [402], cdc: [1111], cc: [938, 15041], ntp: [135, 2117],
    rr: [1142], twd: [505, 1361], lsk: [538], lil: [7256], hne: [1012, 2257], ihn: [3763], tbs: [773, 5542], sah: [13320, 17035],
    cd: [1537, 11182], kk: [655, 1942], jfs: [216, 870], gws: [6641], daz: [392, 521], fgf: [1808, 4368], gc: [2641], ige: [5036],
    ak: [1399, 2034], ds: [1998], fvk: [5834, 27371], efr: [2282, 3718], wp: [791, 6374], cal: [918, 3492] },
  lunch: { rte: [3738, 12818, 39555, 40104, 7289], bb: [12093, 12240], nk: [13338], ll: [1259], ouac: [3740, 2749],
    trc: [122923], swp: [6692, 54904], st: [366], mb: [15613], wol: [838], jc: [19485, 43003], med: [17142], ab: [23071], sl: [619],
    sm: [1794, 1333], ebf: [12585, 19271], gd: [1731, 3353], ntp: [1197], rr: [1916], twd: [544], lsk: [10141], lil: [93545],
    hne: [2071], tbs: [18003], sah: [16467, 14126], cd: [4617], kk: [960], jfs: [835], daz: [1171], fgf: [12819, 2082, 2498],
    ak: [1470, 2754], fvk: [19973, 23437], efr: [2303], wp: [13780], cal: [1320] },
  dinner: { rte: [569, 600, 623, 535], bb: [12094, 1068], nk: [13320, 13339], ll: [1048, 1005, 2218, 1629], ouac: [1443],
    trc: [7415, 578, 121160, 129386, 134793], swp: [3092, 3417, 5035], st: [365, 11378], mb: [13331, 15156, 13239], wol: [243, 321, 277, 337, 504, 1769, 1831, 1576, 875], jc: [29400, 2722], med: [15261, 16284, 14192, 16760], ab: [266, 24799, 171, 7997], sl: [198], ie: [468, 206, 175],
    sm: [1084, 1058, 1333], mel: [23986], mot: [996, 746, 997, 700, 1025], ebf: [12585, 13111, 19392], gd: [1742, 1696, 405], cdc: [1114], cc: [941, 1196], ntp: [912],
    rr: [1535, 1299, 1377, 1760], twd: [559, 658, 508, 532], lsk: [541, 638, 1223, 18149], lil: [7259], hne: [2225, 1015], ihn: [14927, 3766], tbs: [776], sah: [17656, 15413, 16682],
    cd: [3632, 1540, 3490, 19875, 4938, 4441, 3484], kk: [658, 1788, 1626], jfs: [219, 836], gws: [6644, 9651], daz: [685, 395, 1159], fgf: [1907, 1811, 3089, 12651], gc: [2644], ige: [5039, 5299],
    ak: [1450, 1738, 1495, 3289, 2819, 2926], ds: [22904, 2001, 14719], fvk: [5837, 20165, 19968], efr: [2715, 2285, 7091], wp: [794, 1019, 5726], rm: [55309, 55353, 55391, 55655, 55327, 55466], cal: [977, 4482, 2397, 921, 2556] },
  dessert: { rte: [538, 809, 962, 1049, 13980, 21185], bb: [1071], nk: [13325, 13330], ll: [1008], ouac: [1446, 1945, 1963, 1564, 2491, 2879],
    trc: [581, 120446, 127014], swp: [3095, 7092, 8001, 7227], st: [287], mb: [13242, 14634], wol: [631, 246], jc: [2725, 32057, 24544, 20258], med: [14195], ab: [174, 11277], sl: [201], ie: [178],
    sm: [1061, 1955], mel: [24777], mot: [703, 2088, 2103], ebf: [12429, 12857], gd: [408], cdc: [1117], cc: [944, 1231], ntp: [141, 1143, 2267],
    rr: [2021, 1959, 1739, 1711, 1437, 1148], twd: [511], lsk: [544, 823], lil: [7262], hne: [1018, 25761, 25632, 25608], ihn: [3769], tbs: [779], sah: [13326],
    cd: [1543, 3492, 4629, 4231], kk: [661], jfs: [222, 5080, 9861, 10596, 12775, 1651], gws: [6647], daz: [398], fgf: [1814], gc: [2647], ige: [5042],
    ak: [1405, 1714, 1883, 1854, 2345, 3437], ds: [2004], fvk: [5840, 26553, 25436], efr: [2288], wp: [797], rm: [17572, 55419, 55514], cal: [924, 2882] },
  snacks: { rte: [533, 570, 4126, 539, 2437, 14172, 680], bb: [1066, 1072, 12213], nk: [13329, 13331, 13334], ll: [1003, 1009], ouac: [1441, 1447, 3362],
    trc: [576, 582, 123374], swp: [3090, 3096, 3773, 6856], st: [282, 288, 8601], mb: [13243, 13237, 13731], wol: [241, 1898, 887, 585], jc: [2720, 2726], med: [14190, 14196, 15549, 18006], ab: [169, 175, 1021, 1263], sl: [196, 202], ie: [173, 179, 327],
    sm: [1056, 1062, 1416], mel: [24172, 23464], mot: [698, 704], ebf: [12430, 14413, 12424, 14489, 16629], gd: [403, 409], cdc: [1112, 1118], cc: [939, 2344, 945], ntp: [136],
    rr: [1323, 2089, 1143], twd: [506, 512], lsk: [539, 1089, 545], lil: [7257, 7263], hne: [1013, 1019], ihn: [3764, 3770, 19066], tbs: [774, 780], sah: [13321, 13327],
    cd: [1538, 1544, 3601], kk: [662, 656], jfs: [223, 217, 1544], gws: [6642, 6648, 8988], daz: [393, 399, 1441], fgf: [1809, 1815, 12476, 2957], gc: [2642, 2648], ige: [5037, 5043],
    ak: [1406, 1400, 2284, 3128, 3434], ds: [1999, 2005], fvk: [5835, 5841], efr: [2283, 2289], wp: [792, 798], rm: [17567], cal: [925, 8240, 8256, 1060, 919, 4037] },
  sides: { rte: [712, 536, 1522, 537, 20462], bb: [1069, 1070], nk: [13313, 13312, 15984], ll: [1006, 1007], ouac: [1444, 1631, 1445],
    trc: [579, 580], swp: [3093, 3094], st: [285, 286], mb: [13294, 13240, 13241], wol: [244, 245, 760], jc: [2723, 2724], med: [14193, 15516, 15067, 14194], ab: [172, 1255, 1053, 173], sl: [199, 200], ie: [422, 260, 176, 177],
    sm: [1059, 1060, 1176, 1309], mel: [25090, 23462], mot: [701, 1007, 702], ebf: [12428, 12603], gd: [406, 1731, 407], cdc: [1115, 1116], cc: [942, 943], ntp: [139],
    rr: [1243, 1221, 1147, 1146], twd: [509, 510], lsk: [542, 543, 9469], lil: [7260, 7261], hne: [1016, 1017], ihn: [3767, 3768], tbs: [777, 778, 5580], sah: [13324, 13325, 17657],
    cd: [1541, 1542, 4173], kk: [659, 660], jfs: [220, 221, 8430], gws: [6645, 6646], daz: [397, 396, 1345], fgf: [1812, 1813, 2439, 2181], gc: [2645, 2646], ige: [5040, 5041],
    ak: [1403, 1404], ds: [2002, 2003], fvk: [5838, 5839, 24623], efr: [2286, 2287], wp: [795, 796], rm: [55581, 17571, 55488], cal: [2940, 1863, 922, 923] },
  drinks: { rte: [32461], bb: [1073, 12096], nk: [13337, 13336], ll: [1287, 1619, 1996], ouac: [1448],
    trc: [120804, 583, 121504], swp: [5722, 8389, 3097], st: [289], mb: [13265, 13266, 18285], wol: [567], jc: [2727, 35954], med: [14197], ab: [176, 25642, 1611], sl: [339], ie: [180, 609],
    sm: [1063], mel: [23465], mot: [1442, 705, 2213, 5272], ebf: [13084, 12537, 12431, 14698, 12852, 16032, 16130], gd: [410], cdc: [1119], cc: [2083, 946], ntp: [958],
    rr: [1479], twd: [513], lsk: [546, 17185], lil: [7264], hne: [1020], ihn: [3771, 22788], tbs: [2581], sah: [13328],
    cd: [4920], kk: [2039, 663, 2010], jfs: [224, 2093, 11443], gws: [8464, 6649], daz: [792, 400], fgf: [2814, 2810], gc: [2882], ige: [5044],
    ak: [3070, 5988, 3069, 10194, 1407], ds: [2006, 15113], fvk: [20032], wp: [799, 6961], rm: [17574], cal: [926] },
};
const CUISINE = {
  american: { rte: [547, 963, 713, 8916, 3342], bb: [1080, 13928, 12110], nk: [13303], ll: [1017], ouac: [1455, 1884],
    trc: [590, 111454, 126492], swp: [3104], st: [296], mb: [13251, 14820], wol: [255], jc: [2734, 19484], med: [15137], ab: [183, 328], sl: [210, 829], ie: [187],
    sm: [1070, 1085, 7644, 7645], gd: [417, 2936], mot: [712], ntp: [150], twd: [520], cc: [953], cdc: [1126], mel: [23472],
    rr: [1157], cd: [1552], ebf: [12438], lsk: [553], lil: [7271], tbs: [788], kk: [670], jfs: [231],
    sah: [13335, 26448, 17003, 21541], ihn: [3778], ak: [1414], daz: [407, 939], hne: [1027, 1995], fgf: [1823], gws: [6656], ige: [5051],
    gc: [2656, 2694, 3448], ds: [2013, 24647], efr: [2297, 2412, 3414], fvk: [5849, 18957], wp: [806, 5683], rm: [55307], cal: [6334, 933] },
  italian: { rte: [542, 13090, 12613], bb: [1075], nk: [13302], ll: [1012], ouac: [1450],
    trc: [585, 10185, 125288], swp: [3099], st: [291, 11931, 12207], mb: [13332], wol: [250], jc: [2729], med: [14199, 16540], ab: [178], sl: [205, 221],
    sm: [1065], gd: [412], mot: [707], ntp: [145], twd: [515], cc: [948], cdc: [1121], mel: [23467],
    rr: [1152], cd: [1547], ebf: [12433], lsk: [548], lil: [7266], tbs: [783], kk: [665], jfs: [226],
    sah: [13330, 26448], ihn: [3773], ak: [1409], daz: [402], hne: [1022], fgf: [1818], gws: [6651], ige: [5046],
    gc: [2651], ds: [2008], efr: [2292, 3749], fvk: [5844], wp: [801], rm: [55375], cal: [2648, 6334, 928] },
  mexican: { rte: [548, 856, 12537], bb: [1081, 12280, 12105, 12753], nk: [13326, 13340], ll: [1018, 2379], ouac: [1456, 1867],
    trc: [591, 125240, 116175], swp: [3105, 3933], st: [297, 8779, 11849, 12997], mb: [13789], wol: [256], jc: [2735, 17611], ab: [184, 545], sl: [211, 257, 3052], ie: [188],
    sm: [1071, 4537], gd: [418, 1705], mot: [713], ntp: [151], twd: [521], cc: [954], cdc: [1127], mel: [23473],
    rr: [1158], cd: [1553], ebf: [12439], lsk: [554, 14352], lil: [7272], tbs: [789], kk: [671, 2771], jfs: [232],
    sah: [13336, 21552, 19470], ihn: [3779], ak: [1415], daz: [408], hne: [1028, 2360], fgf: [1824, 6483], gws: [6657, 9804], ige: [5052],
    gc: [2657], ds: [2014], efr: [2298, 3979], fvk: [5850, 17421], wp: [807], rm: [55463], cal: [2064, 934] },
  asian: { rte: [571, 545, 4471, 4917, 656, 978, 20944, 2438, 4477, 546, 3151, 11929], bb: [12106, 1078, 12273], nk: [13319, 13318], ll: [1016, 4405, 1015, 2051], ouac: [1552, 3982, 1453, 3301],
    trc: [122297, 8541, 588, 589, 110603, 120675, 126223], swp: [3494, 3102, 3103, 4215], st: [8582, 294, 295, 8602, 9018, 10562], mb: [13859, 30725, 30800, 13429, 18223, 14010], wol: [253, 397, 1107, 254, 497, 561, 1069, 1209], jc: [11672, 11677, 2732, 2733, 13277], ab: [766], sl: [379, 2858, 816],
    sm: [1228, 1068], gd: [3338, 415], mot: [4729], ntp: [1013], twd: [1377], cc: [1692, 951], cdc: [1614, 2054, 1124], mel: [30685, 30683],
    rr: [1401, 4857], cd: [3790, 1550, 3795, 1551], ebf: [12543, 12959, 12436], lsk: [1213, 10266, 551, 552], lil: [7269], tbs: [2815, 786, 3310, 787, 3261], kk: [2101, 668], jfs: [789],
    sah: [17337, 13664, 17190, 13333], ihn: [57430, 3776], ak: [1769, 1770], daz: [576], hne: [2101, 1025, 2188, 1026, 2167], fgf: [2241], gws: [10100, 6654], ige: [5091],
    ds: [13246, 2011], efr: [3944, 3776], fvk: [17122], wp: [5530, 804, 1621, 805], rm: [55339, 55308, 55303, 55305, 55347, 55461, 55390, 55318], cal: [1226, 2673, 6941, 1761, 3032, 931, 932, 2225] },
  chinese: { rte: [545, 4471], bb: [1078], nk: [13318], ll: [1015], ouac: [1453],
    trc: [588, 126223], swp: [3102], st: [294], mb: [30725], wol: [253, 1069, 309], jc: [2732],
    sm: [1068], gd: [415], cc: [951], cdc: [1124], cd: [1550], ebf: [12436], lsk: [551], lil: [7269],
    tbs: [786], kk: [668], sah: [17337, 13333], ihn: [3776], hne: [1025], gws: [6654], ds: [2011], wp: [804],
    rm: [55339], cal: [931] },
  thai: { rte: [978, 20944, 2438, 3151, 11929], bb: [12273], ll: [4405, 2051], ouac: [3982, 3301],
    trc: [110603], st: [8602, 10562], mb: [13429, 18223], wol: [1107, 561], jc: [11677], sl: [816],
    cdc: [2054], mel: [30683], rr: [4857], cd: [3795], ebf: [12959], lsk: [10266], tbs: [2815], sah: [17190],
    ak: [1770], hne: [2188], efr: [3776], wp: [1621], rm: [55305, 55390], cal: [1761, 2225] },
  indian: { rte: [544], bb: [1077], ll: [1014], ouac: [1452],
    trc: [587], swp: [3101], st: [293], mb: [13714], wol: [252], jc: [2731], ab: [180],
    gd: [414], cdc: [1123], mel: [23469], rr: [1154], cd: [1549], ebf: [12435], lsk: [550], tbs: [785],
    sah: [13332], ak: [1411], hne: [1024], fgf: [1820], ds: [2010], wp: [803], rm: [55306], cal: [2667, 930] },
  mediterranean: { rte: [543, 624, 8735], bb: [1076, 12261], nk: [13304, 13683], ll: [1013, 1699, 2733], ouac: [1451, 1965, 2478],
    trc: [586, 6504], swp: [3100, 8384], st: [292, 8845, 13986], mb: [13445, 14813], wol: [251], jc: [2730, 13057], med: [14200, 16370, 14276, 18042, 17510], ab: [179, 23868], sl: [206, 549],
    sm: [1066, 4593], gd: [413], cc: [5933], cdc: [1122, 1816], mel: [23468], rr: [1153, 1354], cd: [1548, 3792], ebf: [12434, 12598],
    lsk: [11636, 549], lil: [8417], tbs: [784, 3552], kk: [666, 3191], jfs: [227], sah: [13331], ihn: [3774, 65436], ak: [1410, 8078],
    daz: [403, 777], hne: [2057], fgf: [1819, 14702], gws: [6652, 9051], ige: [5047], ds: [2009, 14244], efr: [2754, 2293], fvk: [24060, 5845],
    wp: [802, 5849], rm: [55725], cal: [1247, 8402, 929] },
  middleeastern: { rte: [1523, 4114, 21155, 12031], bb: [12134], ll: [1444], ouac: [1854, 2981],
    trc: [111870], swp: [5862], st: [9933], mb: [30593, 14305], jc: [13275, 15942, 11678], med: [14278, 14281, 16413, 17691, 14280, 14279, 14277], ab: [25977],
    gd: [4091], cc: [2227], ebf: [13491], lsk: [626, 15317], ak: [7959], hne: [2058], fgf: [2351, 3138], ds: [13921],
    cal: [2830, 3001] },
  french: { rte: [541], bb: [1074], nk: [13333], ll: [1011], ouac: [1449],
    trc: [584, 127698], swp: [3098], st: [290], mb: [16670], wol: [249], jc: [2728], med: [14198], ab: [177],
    sm: [1064], mot: [706], twd: [514], cc: [947], cdc: [1120], mel: [23466], cd: [1546], lsk: [547],
    lil: [7265], tbs: [782], kk: [664], jfs: [225], sah: [13329, 25794], ihn: [3772], daz: [401], hne: [1021],
    fgf: [1817], gws: [6650], gc: [2650], ds: [2007], fvk: [5843], wp: [800], rm: [55571], cal: [927] },
};
const MEAT = /\b(beef|steak|chicken|pork|bacon|ham|sausage|turkey|lamb|shrimp|prawns?|salmon|fish|tuna|cod|meat|meatballs?|chorizo|prosciutto|pancetta|duck|crab|anchov\w*)\b/i;
const ANY = { id: 'any', name: 'Any' };
const DISHES = {
  beef: [['steak', 'Steak', ['steak']], ['burgers', 'Burgers', ['burger']], ['meatballs', 'Meatballs', ['meatball']], ['stew', 'Stew', ['beef stew', 'stroganoff']],
    ['stirfry', 'Stir-fry', ['beef stir', 'mongolian beef']], ['roast', 'Roast', ['roast beef', 'pot roast']], ['tacos', 'Tacos', ['beef taco', 'beef enchilada']],
    ['chili', 'Chili', ['chili']], ['meatloaf', 'Meatloaf', ['meatloaf']]],
  chicken: [['wings', 'Wings', ['chicken wings']], ['curry', 'Curry', ['chicken curry', 'tikka']], ['soup', 'Soup', ['chicken soup', 'chicken noodle']], ['salad', 'Salad', ['chicken salad']],
    ['breasts', 'Breasts', ['chicken breast']], ['thighs', 'Thighs', ['chicken thigh']], ['roast', 'Roast', ['roast chicken', 'whole chicken']], ['pasta', 'Pasta', ['chicken pasta']],
    ['stirfry', 'Stir-fry', ['chicken stir']], ['tacos', 'Tacos', ['chicken taco', 'chicken enchilada']]],
  pork: [['chops', 'Chops', ['pork chop']], ['ribs', 'Ribs', ['ribs']], ['pulled', 'Pulled pork', ['pulled pork', 'carnitas']], ['tenderloin', 'Tenderloin', ['pork tenderloin']],
    ['sausage', 'Sausage', ['sausage']], ['bacon', 'Bacon', ['bacon']]],
  seafood: [['salmon', 'Salmon', ['salmon']], ['shrimp', 'Shrimp', ['shrimp', 'prawn']], ['fish', 'White fish', ['fish', 'cod']], ['tuna', 'Tuna', ['tuna']], ['crab', 'Crab & scallops', ['crab', 'scallops']]],
  vegetarian: [['tofu', 'Tofu', ['tofu']], ['beans', 'Beans & lentils', ['lentil', 'bean']], ['chickpeas', 'Chickpeas', ['chickpea']], ['mushrooms', 'Mushrooms', ['mushroom']],
    ['eggplant', 'Eggplant', ['eggplant']], ['curry', 'Curry', ['curry']]],
  pasta: [['spaghetti', 'Spaghetti', ['spaghetti']], ['lasagna', 'Lasagna', ['lasagna']], ['mac', 'Mac & cheese', ['mac and cheese', 'macaroni']], ['penne', 'Penne', ['penne']],
    ['baked', 'Baked pasta', ['baked ziti', 'pasta bake']], ['noodles', 'Noodles', ['noodle']]],
};
const MAINS = [['beef', 'Beef', ['beef', 'steak'], { not: /\b(cauliflower|cabbage|mushroom|portobello|tuna|salmon|fish|chicken|turkey|pork|tofu|lamb|ham|fries)\b/i }], ['chicken', 'Chicken', ['chicken']], ['pork', 'Pork', ['pork']], ['seafood', 'Seafood', ['shrimp', 'salmon', 'fish']],
  ['vegetarian', 'Vegetarian', ['vegetarian', 'veggie'], { all: ['ll', 'mb'], not: MEAT }], ['pasta', 'Pasta', ['pasta', 'spaghetti']], ['soup', 'Soup', ['soup', 'stew']]];
const KINDS_OF = {
  breakfast: [['eggs', 'Eggs', ['egg', 'frittata', 'quiche']], ['pancakes', 'Pancakes & waffles', ['pancake', 'waffle']], ['frenchtoast', 'French toast', ['french toast']],
    ['oats', 'Oats & granola', ['oatmeal', 'oats', 'granola']], ['muffins', 'Muffins & scones', ['muffin', 'scone']], ['casserole', 'Casseroles', ['casserole']],
    ['burritos', 'Burritos & sandwiches', ['breakfast burrito', 'breakfast sandwich']], ['smoothies', 'Smoothies', ['smoothie']]],
  lunch: [['sandwiches', 'Sandwiches & wraps', ['sandwich', 'wrap']], ['salads', 'Salads', ['salad']], ['soups', 'Soups', ['soup']], ['bowls', 'Bowls', ['bowl']],
    ['quesadillas', 'Quesadillas & tacos', ['quesadilla', 'taco']], ['burgers', 'Burgers', ['burger']], ['pizza', 'Pizza & flatbread', ['pizza', 'flatbread']]],
  dessert: [['cakes', 'Cakes', ['cake']], ['cookies', 'Cookies', ['cookie']], ['pies', 'Pies & tarts', ['pie', 'tart']], ['brownies', 'Brownies & bars', ['brownie', 'bars']],
    ['cheesecake', 'Cheesecake', ['cheesecake']], ['icecream', 'Ice cream & pudding', ['ice cream', 'pudding']], ['fruit', 'Crisps & cobblers', ['crisp', 'cobbler']],
    ['cupcakes', 'Cupcakes', ['cupcake']]],
  snacks: [['dips', 'Dips', ['dip', 'hummus']], ['salsa', 'Salsa & guacamole', ['salsa', 'guacamole']], ['wings', 'Wings', ['wings']], ['bites', 'Bites', ['bites', 'balls']],
    ['bruschetta', 'Bruschetta & crostini', ['bruschetta', 'crostini']], ['eggs', 'Deviled eggs', ['deviled eggs']]],
  sides: [['potatoes', 'Potatoes', ['potato']], ['rice', 'Rice', ['rice']], ['salads', 'Salads', ['salad']], ['veg', 'Vegetables', ['roasted', 'green beans', 'broccoli']],
    ['bread', 'Bread & rolls', ['bread', 'rolls']], ['beans', 'Beans', ['beans']], ['slaw', 'Slaw', ['slaw', 'coleslaw']], ['corn', 'Corn', ['corn']]],
  drinks: [['cocktails', 'Cocktails', ['cocktail', 'margarita']], ['smoothies', 'Smoothies', ['smoothie']], ['lemonade', 'Lemonade', ['lemonade']],
    ['coffee', 'Coffee & tea', ['coffee', 'latte', 'tea']], ['cocoa', 'Hot chocolate', ['hot chocolate']]],
};
export const WEB_MEALS = [['dinner', 'Dinner'], ['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['dessert', 'Dessert'], ['snacks', 'Snacks'], ['sides', 'Sides'], ['drinks', 'Drinks']];
const CUISINES = [['american', 'American'], ['italian', 'Italian'], ['mexican', 'Mexican'], ['asian', 'Asian'], ['chinese', 'Chinese'], ['thai', 'Thai & Vietnamese'],
  ['indian', 'Indian'], ['mediterranean', 'Greek & Mediterranean'], ['middleeastern', 'Middle Eastern'], ['french', 'French']];
const choice = ([id, name, w, more]) => Object.assign({ id, name, w }, more || {});
const findChoice = (list, id) => (list || []).map(choice).find((c) => c.id === id);
const OLD = { desserts: ['dessert'], weeknight: ['dinner'], southern: ['dinner', 'american'], japanese: ['dinner', 'asian'], korean: ['dinner', 'asian'] };

export function browsePlace(args) {
  let a = (args || []).map((x) => String(x || '').toLowerCase()).filter(Boolean);
  if (OLD[a[0]]) a = OLD[a[0]].concat(a.slice(1));
  if (CUISINE[a[0]]) a = ['dinner'].concat(a);
  if (a[0] === 'all') return { path: ['all'], crumbs: [{ name: 'All recipes', path: ['all'] }], choices: null, meal: 'all', key: 'all' };
  const meal = WEB_MEALS.find((m) => m[0] === a[0]);
  if (!meal) return { path: [], crumbs: [], choices: WEB_MEALS.map(([id, name]) => ({ id, name })), meal: '', key: '' };
  const path = [meal[0]];
  const crumbs = [{ name: meal[1], path: path.slice() }];
  const levels = meal[0] === 'dinner'
    ? [() => CUISINES.map((c) => ({ id: c[0], name: c[1] })), () => MAINS.map(choice), (main) => (DISHES[main] || []).map(choice)]
    : [() => (KINDS_OF[meal[0]] || []).map(choice)];
  const anyNames = meal[0] === 'dinner' ? ['Any cuisine', 'Any kind', 'Any dish'] : ['All'];
  let choices = null;
  for (let n = 0; n < levels.length; n++) {
    const list = levels[n](path[path.length - 1]);
    if (!list.length) break;
    const pick = a[n + 1];
    const hit = pick === 'any' ? ANY : list.find((c) => c.id === pick);
    if (!hit) { choices = [ANY].concat(list); break; }
    path.push(hit.id);
    crumbs.push({ name: hit === ANY ? anyNames[n] : hit.name, path: path.slice() });
    if (hit === ANY && n > 0) break;
  }
  return { path, crumbs, choices, meal: meal[0], key: path.join('/') };
}

function placeAsks(path) {
  const [meal, x, y, z] = path;
  let cuisine = '';
  let words = null;
  let broad = null;
  if (meal === 'dinner') {
    cuisine = x && x !== 'any' ? x : '';
    const main = findChoice(MAINS, y);
    const dish = main && findChoice(DISHES[main.id], z);
    words = dish ? Object.assign({ not: main.not }, dish) : main || null;
    broad = dish ? main : null;
  } else words = findChoice(KINDS_OF[meal], x) || null;
  const build = (tag, course, cuis, wd) => {
    const out = [];
    SITE_IDS.forEach((site) => {
      const c = course ? (COURSE[course] || {})[site] : null;
      const k = cuis ? (CUISINE[cuis] || {})[site] : null;
      if ((course && !c) || (cuis && !k)) return;
      const tax = `${c ? `&wprm_course=${c.join(',')}` : ''}${k ? `&wprm_cuisine=${k.join(',')}` : ''}`;
      const list = !wd || (wd.all || []).indexOf(site) >= 0 ? [''] : wd.w;
      list.forEach((w) => out.push({ id: `${tag}${site}:${w}`, site, tax, w, not: wd && wd.not, fit: w, whole: !!w }));
    });
    return out;
  };
  if (meal === 'all') return [build('', '', '', null)];
  const steps = [build('', meal, cuisine, words)];
  if (words) steps.push(build('b1|', '', cuisine, words));
  if (cuisine) steps.push(build('b2|', words ? '' : meal, '', words));
  if (broad) steps.push(build('b3|', meal, cuisine, broad));
  return steps;
}

const JUNK = /^(easy )?how to\b|\b(marinade|seasoning|spice rub|dry rub)\b/i;
const PER_PAGE = 30;
async function askOne(a, page, per, meal, signal) {
  const words = a.w ? `&search=${encodeURIComponent(a.w)}&search_columns=post_title` : '';
  let raw = await getJson(`${SITES[a.site].base}${API}wprm_recipe?per_page=${per}&page=${page}&${LIST_FIELDS}${a.tax || ''}${words}`, SEARCH_MS, signal)
    .catch((e) => (/^400$/.test(e.message) ? [] : Promise.reject(e)));
  raw = Array.isArray(raw) ? raw : [];
  const list = raw.map((x) => listEntry(a.site, x, a.fit, meal))
    .filter((e) => e && (!a.whole || e.f === 2) && !JUNK.test(e.t) && !(a.not && a.not.test(e.t)));
  return { list, more: raw.length >= per };
}

let lastOk = 0;
let lastFail = 0;
export const webReachable = () => online() && !(lastFail > lastOk && Date.now() - lastFail < 120000);
export function webRetry() { lastFail = 0; }

async function askAll(asks, page, meal, onResults, signal, seen) {
  const per = Math.max(3, Math.min(12, Math.round(PER_PAGE / Math.max(1, asks.length))));
  const more = [];
  const all = [];
  let answered = 0;
  await Promise.all(asks.map((a) => askOne(a, page, per, meal, signal).then((res) => {
    answered++;
    lastOk = Date.now();
    if (res.more) more.push(a.id);
    const fresh = [];
    res.list.forEach((e, i) => {
      const same = e.t.toLowerCase().replace(/[^a-z0-9]+/g, '');
      if (seen[e.id] || seen[same]) return;
      seen[e.id] = 1;
      seen[same] = 1;
      e.n = (page - 1) * per + i;
      e.x = /^b\d\|/.test(a.id) ? Number(a.id[1]) : 0;
      fresh.push(e);
      all.push(e);
    });
    if (fresh.length && !(signal && signal.aborted)) onResults(fresh);
  }).catch(() => { if (!(signal && signal.aborted)) lastFail = Date.now(); })));
  return { list: all, more, answered };
}

const THIN = 14;
function fromCache(kind, q, page, onResults) {
  const hit = cachedWebSearch(kind, q, page);
  if (!hit) return null;
  const list = online() ? hit.list.slice() : hit.list.filter((e) => cachedWebRecipe(e.id));
  if (list.length) onResults(list);
  return { list, more: online() && Array.isArray(hit.more) ? hit.more : [] };
}
export async function browseWeb({ path = [], page = 1, sources = null, onResults = () => {}, signal } = {}) {
  const place = browsePlace(path);
  if (!place.meal) return { list: [], more: [] };
  const hit = fromCache('b', place.key, page, onResults);
  if (hit) return hit;
  if (!online()) return { list: [], more: [], failed: true };
  const seen = {};
  const all = [];
  const more = [];
  let answered = 0;
  const steps = placeAsks(place.path);
  for (let s = 0; s < steps.length; s++) {
    if ((signal && signal.aborted) || (page === 1 && s > 0 && all.length >= THIN)) break;
    const asks = sources ? steps[s].filter((a) => sources.indexOf(a.id) >= 0) : page === 1 ? steps[s] : [];
    if (!asks.length) continue;
    const res = await askAll(asks, page, place.meal, onResults, signal, seen);
    answered += res.answered;
    res.list.forEach((e) => all.push(e));
    res.more.forEach((id) => more.push(id));
  }
  if (answered && !(signal && signal.aborted)) keepSearch(cacheKey('b', place.key, page), all, more);
  return { list: all, more, failed: !answered && !(signal && signal.aborted) };
}

export async function searchWeb({ q = '', page = 1, sources = null, onResults = () => {}, signal } = {}) {
  q = String(q || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (!q) return { list: [], more: [] };
  const hit = fromCache('q', q, page, onResults);
  if (hit) return hit;
  if (!online()) return { list: [], more: [], failed: true };
  const seen = {};
  let asks = SITE_IDS.map((site) => ({ id: `${site}:${q}`, site, tax: '', w: q, fit: q }));
  if (sources) asks = asks.filter((a) => sources.indexOf(a.id) >= 0);
  const res = await askAll(asks, page, '', onResults, signal, seen);
  if (page === 1 && res.list.length < 6 && res.answered && !(signal && signal.aborted)) {
    const wide = SITE_IDS.map((site) => ({ id: `w|${site}`, site, tax: `&search=${encodeURIComponent(q)}`, w: '', fit: q, not: { test: (t) => titleFit(t, q) === 0 } }));
    const more = await askAll(wide, 1, '', (l) => { l.forEach((e) => { e.x = 1; }); onResults(l); }, signal, seen);
    more.list.forEach((e) => res.list.push(e));
  }
  if (res.answered && !(signal && signal.aborted)) keepSearch(cacheKey('q', q, page), res.list, res.more);
  return { list: res.list, more: res.more, failed: !res.answered && !(signal && signal.aborted) };
}

const PICS_KEY = 'web.pics.v1';
const PIC_DAYS = 21;
export function placePicture(key) {
  const p = (read(PICS_KEY, {}) || {})[key];
  return p && typeof p.img === 'string' && Date.now() - p.at < PIC_DAYS * 86400000 ? p.img : null;
}
export async function fetchPlacePicture(path, signal, avoid = []) {
  const place = browsePlace(path);
  if (!place.meal || !online()) return null;
  const tries = [];
  placeAsks(place.path).forEach((asks) => {
    const a = asks.find((x) => x.site === 'rte') || asks[0];
    if (a && tries.length < 3) tries.push(a);
  });
  let img = '';
  for (const a of tries) {
    let res;
    try { res = await askOne(a, 1, 6, place.meal, signal); lastOk = Date.now(); } catch (e) { if (!(signal && signal.aborted)) lastFail = Date.now(); return null; }
    const hit = res.list.find((e) => e.img && avoid.indexOf(e.img) < 0) || res.list.find((e) => e.img);
    if (hit) { img = hit.img; break; }
  }
  const all = read(PICS_KEY, {}) || {};
  all[place.key] = { img, at: Date.now() };
  write(PICS_KEY, all);
  return img;
}

const MEAL_FIELDS = '_fields=id,recipe.name,recipe.image_url,recipe.servings,recipe.cost,recipe.prep_time,recipe.cook_time,recipe.total_time,'
  + 'recipe.ingredients_flat,recipe.tags.cuisine,recipe.nutrition';
export async function mealRecipes(meal, { per = 24, page = 1, pages = null, search = '', sites = null, signal, onSite = () => {} } = {}) {
  const course = COURSE[meal];
  if (!course || !online()) return { list: [], answered: 0, full: {} };
  const list = [];
  const full = {};
  let answered = 0;
  const words = search ? `&search=${encodeURIComponent(search)}&search_columns=post_title` : '';
  await Promise.all(mealSites(meal).filter((site) => (!sites || sites.indexOf(site) >= 0)).map((site) => getJson(
    `${SITES[site].base}${API}wprm_recipe?per_page=${per}&page=${(pages && pages[site]) || page}&${MEAL_FIELDS}&wprm_course=${course[site].join(',')}${words}`, RECIPE_MS, signal,
  ).catch((e) => (/^400$/.test(e.message) ? [] : Promise.reject(e)))
    .then((raw) => {
      answered++;
      lastOk = Date.now();
      raw = Array.isArray(raw) ? raw : [];
      full[site] = raw.length >= per;
      const mine = [];
      raw.forEach((x) => {
        const R = (x && x.recipe) || {};
        const title = tidyTitle(R.name);
        if (!title || !x.id || JUNK.test(title)) return;
        const total = Math.round(+R.total_time || 0) || (Math.round(+R.prep_time || 0) + Math.round(+R.cook_time || 0));
        mine.push({
          id: `web:${site}:${x.id}`, site: SITES[site].name, title, img: thumbUrl(R.image_url), alt: altThumb(R.image_url),
          minutes: total > 0 && total < 2000 ? total : 0, serves: Math.min(24, Math.max(1, Math.round(parseFloat(R.servings) || 4))),
          cost: plainText(R.cost).slice(0, 80), cuisine: ((R.tags || {}).cuisine || []).map((t) => plainText(t && t.name)).join(' ').toLowerCase(),
          ingredients: Array.isArray(R.ingredients_flat) ? R.ingredients_flat : [], nu: perServing(R.nutrition, R.ingredients_flat),
        });
      });
      mine.forEach((r) => list.push(r));
      if (!(signal && signal.aborted)) onSite(site, mine, full[site]);
    }).catch(() => { if (!(signal && signal.aborted)) lastFail = Date.now(); })));
  return { list, answered, full };
}
const mealSites = (meal) => SITE_IDS.filter((site) => (COURSE[meal] || {})[site]);

export function webIdeas(meal = 'dinner') {
  const out = [];
  const seen = {};
  const put = (e) => { if (e && isWebId(e.id) && !seen[e.id] && (online() || cachedWebRecipe(e.id))) { seen[e.id] = 1; out.push(e); } };
  const fits = (e) => (meal === 'dinner' ? ['breakfast', 'lunch', 'dessert'].indexOf(e.ty) < 0 : e.ty === meal);
  loadIndexList().filter(fits).forEach(put);
  const c = searchCache();
  Object.keys(c).filter((k) => k.indexOf(`b|${meal}`) === 0).forEach((k) => (c[k].list || []).forEach(put));
  return out;
}
