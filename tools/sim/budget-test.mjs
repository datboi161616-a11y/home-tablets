globalThis.location = { search: '', hash: '' };
const store = {};
globalThis.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem(k, v) { store[k] = String(v); }, removeItem(k) { delete store[k]; }, key: () => null, length: 0 };
globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.dispatchEvent = () => {};
const gp = await import(new URL('../../js/services/grocery-prices.js', import.meta.url));
const bp = await import(new URL('../../js/services/budget-plan.js', import.meta.url));
const { webIngredient } = await import(new URL('../../js/services/web-recipes.js', import.meta.url));

let bad = 0;
let n = 0;
const near = (a, b) => Math.abs(a - b) < 0.011;
function check(name, got, want) {
  n++;
  const ok = typeof want === 'number' ? near(got, want) : JSON.stringify(got) === JSON.stringify(want);
  if (!ok) { bad++; console.log(`FAIL  ${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); } else console.log(`ok    ${name}`);
}
const cost = (amount, unit, name) => gp.ingredientCost(webIngredient({ amount, unit, name }));

check('1 lb ground beef ($4.99/lb)', cost('1', 'lb', 'ground beef'), 4.99);
check('8 oz ground beef = half of $4.99', cost('8', 'oz', 'ground beef'), 2.5);
check('2 tbsp butter = 1/16 lb of $2.35', cost('2', 'tablespoons', 'unsalted butter'), 0.15);
check('3 cloves garlic (3 heads of 9 cloves, $1.99)', cost('3', 'cloves', 'garlic, minced'), 0.22);
check('2 large eggs ($1.96 a dozen)', cost('2', '', 'large eggs'), 0.33);
check('1 cup milk ($2.05 a half gallon of 8 cups)', cost('1', 'cup', 'whole milk'), 0.25);
check('1 (15 oz) can black beans ($0.85)', cost('1', '15 oz can', 'black beans, drained'), 0.85);
check('2 medium carrots (0.14 lb each at $1.69 for 2 lb)', cost('2', '', 'medium carrots, diced'), 0.24);
check('1 red bell pepper ($1.99 for 3)', cost('1', '', 'red bell pepper, sliced'), 0.66);
check('400 g chicken thighs (made into 14 oz) at $3.59/lb', cost('400', 'g', 'boneless skinless chicken thighs'), 3.14);
check('something nobody listed: $0.75 a line', cost('2', 'tbsp', 'yuzu kosho'), 0.75);
check('something nobody listed, weighed: $4.99/lb', cost('1', 'lb', 'rabbit legs'), 4.99);
check('6 leaves lettuce is not 6 heads', cost('6', '', 'leaves romaine lettuce') < 0.5, true);
check('6 small romaine lettuce leaves is not 6 heads', cost('6', '', 'small romaine lettuce leaves') < 0.5, true);
check('8 pieces butter lettuce is not 8 heads', cost('8', 'pieces', 'butter lettuce') < 1.5, true);
check('4 pork steaks or chops are pork (0.45 lb each at $3.39/lb), not beef steak', cost('4', '', 'pork steaks or chops'), 6.1);
check('2 x 400 g cans butter beans are beans, not butter', cost('2 x 400g/14oz', 'cans', 'butter beans') < 2.5, true);
check('"5 tightly packed cups kale": cups, not 5 bunches', cost('5', 'tightly packed cups', 'kale leaves') < 2, true);
check('1 (3 lb) chicken counted by its size: 3 lb at $1.79', cost('1', '(3 lb)', 'whole chicken'), 5.37);

const staple = (name, unit = 'tsp') => gp.isStaple(webIngredient({ amount: '1', unit, name }));
['salt', 'kosher salt', 'black pepper', 'freshly ground black pepper', 'olive oil', 'extra-virgin olive oil', 'vegetable oil', 'water',
  'ground cumin', 'smoked paprika', 'dried oregano', 'garlic powder', 'red pepper flakes', 'bay leaves', 'cooking spray']
  .forEach((s) => check(`staple: ${s}`, staple(s), true));
['red bell pepper', 'garlic cloves', 'chicken thighs', 'sun-dried tomatoes', 'jalapeño pepper', 'salted butter', 'water chestnuts', 'fresh thyme', 'cayenne pepper']
  .forEach((s) => check(`not a staple: ${s}`, staple(s, s === 'fresh thyme' ? 'tbsp' : ''), s === 'cayenne pepper'));
check('a staple costs $0', cost('2', 'tbsp', 'olive oil'), 0);

// The plain meals
const pm = await import(new URL('../../js/services/plain-meals.js', import.meta.url));
const every = ['breakfast', 'lunch', 'dinner'];
const plainAll = [].concat(...every.map((m) => pm.plainMeals(m)));
check('at least 100 different breakfasts, lunches and dinners', every.map((m) => new Set(pm.plainMeals(m).map((r) => r.name)).size >= 100), [true, true, true]);
check('Weight loss: at least 10 sorts of light breakfast, lunch and dinner', every.map((m) => new Set(pm.plainMeals(m).filter((r) => r.nu.cal <= 450 && r.nu.protein >= 20 && r.nu.fructose < 5).map((r) => r.name)).size >= 10), [true, true, true]);
check('every meal has its own id, opened again by that id', [new Set(plainAll.map((r) => r.id)).size, plainAll.every((r) => pm.plainRecipe(r.id) === r)], [plainAll.length, true]);
const odd = {};
plainAll.forEach((r) => r.ingredients.forEach((i) => {
  if (gp.isStaple(i) || i.item === 'baking powder') return;
  if (!gp.findPrice(i.item) || !(gp.needOf(i).lb > 0) || !pm.FOOD[i.item.replace(/ \([^)]*\)/, '').replace(/eggs$/, 'egg')]) odd[i.item] = 1;
}));
check('every ingredient has a price, a weight and its fructose', Object.keys(odd), []);
check('no added sugar in any of them', plainAll.filter((r) => r.ingredients.some((i) => /sugar$|syrup|honey|jam|jelly|ketchup|bbq/.test(i.item))).length, 0);
const mash = pm.plainRecipe('plain:d.steak.mash.asparagus');
check('steak, mashed potatoes, asparagus', mash.title, 'Steak, mashed potatoes, asparagus');
check('...the butter for all three is one line', mash.ingredients.filter((i) => /butter/.test(i.item)).map((i) => i.q), [3]);
const plainPools = bp.plainPools(every);
const plainBy = {};
every.forEach((m) => plainPools[m].forEach((c) => { plainBy[c.id] = c; }));
const low = (c) => bp.usable([c], { diet: ['lowfructose'], out: [], never: [] }).length === 1;
check('low fructose: 5 grams of real fructose or more is out', plainPools.dinner.every((c) => low(c) === (c.nu.fructose < 5)), true);
const left = (out) => plainPools.dinner.concat(plainPools.breakfast).filter((c) => bp.usable([c], { diet: [], out, never: [] }).length).map((c) => c.t);
check('no toast on the side: French toast stays', [left(['toast']).some((t) => /, toast/.test(t)), left(['toast']).some((t) => /^French toast/.test(t))], [false, true]);
check('no steak: ham steak and hamburger steak stay', [left(['steak']).some((t) => /^Steak/.test(t)), left(['steak']).some((t) => /^Ham steak/.test(t)), left(['steak']).some((t) => /^Hamburger steak/.test(t))], [false, true, true]);
check('no corn: tortillas and tacos stay', [left(['corn']).some((t) => /\bcorn\b(?! flakes)/i.test(t)), left(['corn']).some((t) => /tacos/.test(t))], [false, true]);
const gone = (word) => plainPools.dinner.concat(plainPools.breakfast, plainPools.lunch).filter((c) => !bp.usable([c], { diet: [], out: [word], never: [] }).length).map((c) => c.name);
check('no burgers: hamburger steak stays; no rice: Rice Krispies stay; no steak: chicken fried steak stays', [gone('burgers').indexOf('Hamburger steak and gravy'), gone('rice').indexOf('Rice Krispies'), gone('steak').indexOf('Chicken fried steak with gravy')], [-1, -1, -1]);
const stepOf = (id, re) => pm.plainRecipe(id).steps.findIndex((s) => re.test(s.text));
check('long sides start before the meat is sliced or the bread filled', ['plain:d.pulledpork.fries.corn|Shred|Bake the fries', 'plain:d.roastbeefgravy.greenbeans.mash|slice thin|Peel the potatoes', 'plain:d.chickenstirfry.rice|Cut the chicken|Put the rice'].map((x) => { const [id, late, side] = x.split('|'); return stepOf(id, new RegExp(late)) > stepOf(id, new RegExp(side)); }), [true, true, true]);
check('meatloaf with mac and cheese is meatloaf', bp.kindOf('Meatloaf, mac and cheese, corn'), 'meatloaf');
const sevenDays = Array.from({ length: 7 }, (_, i) => `2027-01-0${i + 1}`);
const plainSlots = [].concat(...sevenDays.map((key) => every.map((meal) => ({ key, meal }))));
const plainSetup = { budget: 100, serves: 2, meals: every, diet: ['lowfructose'], more: [], out: [], never: [] };
const plainWeeks = Array.from({ length: 40 }, (_, i) => bp.choose(plainSlots, plainPools, plainSetup, i + 1).slots);
const most = (w, f1) => { const c = {}; w.forEach((x) => { const k = f1(plainBy[x.id]); c[k] = (c[k] || 0) + 1; }); return Math.max(...Object.keys(c).map((k) => c[k])); };
const suppers = (w) => w.filter((x) => x.meal === 'dinner');
check('40 weeks: every slot filled, never over $100', plainWeeks.every((w) => w.every((x) => x.id) && bp.total(w, plainBy, 2) <= 100), true);
check('...no meat at more than 2 of the 14 lunches and dinners', Math.max(...plainWeeks.map((w) => most(w.filter((x) => x.meal !== 'breakfast'), (c) => c.main))) <= 2, true);
check('...no more than 2 breakfasts of a kind, peanut butter included', Math.max(...plainWeeks.map((w) => most(w.filter((x) => x.meal === 'breakfast'), (c) => c.main))) <= 2, true);
check('...never the same meat two nights in a row', plainWeeks.some((w) => suppers(w).some((x, i, l) => i && plainBy[l[i - 1].id].main === plainBy[x.id].main)), false);
check('...never the same sort of dinner twice', Math.max(...plainWeeks.map((w) => most(suppers(w), bp.sortOf))), 1);
check('...a steak, roast or fish night in each', plainWeeks.every((w) => suppers(w).some((x) => /^(steak|beef|fish)$/.test(plainBy[x.id].main))), true);
// Every day of two months, refilled the way the tablet does it
const nth = (n) => new Date(Date.UTC(2027, 0, 1 + n)).toISOString().slice(0, 10);
let months = [];
for (let w = 0; w < 8; w++) {
  const seven = [].concat(...[0, 1, 2, 3, 4, 5, 6].map((n) => every.map((meal) => ({ key: nth(w * 7 + n), meal }))));
  months = months.concat(bp.choose(seven, plainPools, plainSetup, w + 77, {}, months.slice(-21).map((x) => bp.plannedMeal(x.key, x.meal, plainBy[x.id]))).slots);
}
const sup = suppers(months).map((x) => plainBy[x.id]);
check('8 weeks in a row: never the same meat two nights running', sup.some((c, i) => i && c.main === sup[i - 1].main), false);
let mostIn7 = 0;
for (let n = 0; n < 50; n++) mostIn7 = Math.max(mostIn7, most(months.slice(n * 3, n * 3 + 21).filter((x) => x.meal !== 'breakfast'), (c) => c.main));
check('...no meat more than twice in any seven days', mostIn7 <= 2, true);
check('...a steak, roast or fish night nearly every week', [0, 1, 2, 3, 4, 5, 6, 7].filter((w) => sup.slice(w * 7, w * 7 + 7).some((c) => /^(steak|beef|fish)$/.test(c.main))).length >= 6, true);
const webChicken = bp.plannedMeal('2027-01-02', 'dinner', { t: 'Garlic Chicken Skillet', id: 'web:x' });
check('chicken from a recipe site counts as chicken', [webChicken.main, bp.repeats(plainPools.dinner.find((c) => c.main === 'chicken'), { key: '2027-01-03', meal: 'dinner' }, [webChicken]) > 0], ['chicken', true]);
const packs = plainBy['plain:d.hamsteak.mash.peas'].n.reduce((a, x) => a + gp.buy(x[0], x[1] * 2).cost, 0);
check('one meal on its own costs whole packs', bp.total([{ key: 'a', meal: 'dinner', id: 'plain:d.hamsteak.mash.peas' }], plainBy, 2), packs);

let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const MAINS = ['chicken', 'beef', 'beans', 'pasta', 'pork', 'eggs', 'fish', 'tofu'];
const FOOD = { chicken: 'chicken breasts', beef: 'ground beef', beans: 'black beans', pasta: 'penne or other short pasta', pork: 'pork chops', eggs: 'large eggs', fish: 'salmon', tofu: 'tofu' };
const EXTRA = ['yellow onion', 'cheddar', 'bell peppers', 'spinach', 'sour cream', 'diced tomatoes', 'mushrooms', 'carrots', 'white rice', 'parmesan', 'whole milk', 'frozen peas'];
const pool = (meal, count, lo, hi) => Array.from({ length: count }, (x, i) => {
  const main = MAINS[i % MAINS.length];
  const mush = i % 5 === 0;
  return { id: `web:t:${meal}${i}`, t: `${meal} ${main} ${i}${mush ? ' with mushrooms' : ''}`, meal, m: 20 + (i % 4) * 15, s: 4, p1: Math.round((lo + rnd() * (hi - lo)) * 100) / 100,
    n: [[FOOD[main], main === 'eggs' ? 0.25 : 0.3 + rnd() * 0.3], [EXTRA[Math.floor(rnd() * EXTRA.length)], 0.1 + rnd() * 0.2], [EXTRA[i % EXTRA.length], 0.1]], w: ` ${meal} ${main} ${mush ? 'mushrooms' : ''} `, main, cu: '' };
});
const pools = { breakfast: pool('breakfast', 30, 0.4, 2.5), dinner: pool('dinner', 40, 1, 6) };
const setup = { budget: 60, days: 'next', picked: [], serves: 2, meals: ['breakfast', 'dinner'], more: [], out: ['mushrooms'], addedMore: [], addedOut: [] };
const slots = bp.setupSlots(setup);
check('next week, breakfast and dinner: 14 meals', slots.length, 14);
const byId = {};
Object.keys(pools).forEach((m) => pools[m].forEach((c) => { byId[c.id] = c; }));
const week = bp.choose(slots, pools, setup, 3).slots;
const sum = bp.total(week, byId, 2);
check(`the week ($${sum}) stays under $60`, sum <= 60, true);
check('every meal has a recipe of its own meal', week.every((x) => byId[x.id] && byId[x.id].meal === x.meal), true);
check('no repeats', new Set(week.map((x) => x.id)).size, 14);
check('nothing with mushrooms', week.some((x) => /mushroom/.test(byId[x.id].w)), false);
check('the leave-out word covers its family ("seafood" finds shrimp)', bp.wordsRe(['seafood']).test(' garlic shrimp '), true);
check('"egg" is not "eggplant"', bp.wordsRe(['eggs']).test(' roasted eggplant '), false);
week[0].keep = true;
week[5].keep = true;
const again = bp.choose(week, pools, setup, 99).slots;
check('kept meals stay on shuffle', [again[0].id, again[5].id], [week[0].id, week[5].id]);
check('shuffle changes the others', again.filter((x, i) => !x.keep && x.id !== week[i].id).length > 4, true);
const big = { breakfast: pool('breakfast', 120, 0.4, 2.5), dinner: pool('dinner', 200, 1, 6) };
const bigById = {};
Object.keys(big).forEach((m) => big[m].forEach((c) => { bigById[c.id] = c; }));
const roomy = Object.assign({}, setup, { budget: 120 });
const counts = (s, test, runs = 40) => Array.from({ length: runs }, (x, r) => bp.choose(slots, big, s, 100 + r).slots.filter((y) => y.meal === 'dinner' && test(bigById[y.id])).length);
const pasta = counts(Object.assign({}, roomy, { more: ['pasta'] }), (c) => c.main === 'pasta');
check(`"more pasta": 2–3 pasta dinners of 7 in each of 40 weeks (got ${Math.min(...pasta)}–${Math.max(...pasta)})`, pasta.every((k) => k >= 2 && k <= 3), true);
const none = counts(roomy, (c) => c.main === 'pasta');
check(`...and without it, pasta only now and then (got ${Math.min(...none)}–${Math.max(...none)})`, Math.max(...none) <= 2, true);
const three = Array.from({ length: 30 }, (x, r) => bp.choose(slots, big, Object.assign({}, roomy, { more: ['pasta', 'chicken', 'beef'] }), 300 + r).slots.filter((y) => y.meal === 'dinner').map((y) => bigById[y.id].main));
check('three likes: each comes at least once in every week', three.every((w) => ['pasta', 'chicken', 'beef'].every((m) => w.indexOf(m) >= 0)), true);
check('three likes: still at least 2 other dinners in every week', three.every((w) => w.filter((m) => ['pasta', 'chicken', 'beef'].indexOf(m) < 0).length >= 2), true);
const clash = Object.assign({}, roomy, { more: ['tofu dish'], out: ['mushrooms'] });
check('a like nothing matches is reported', bp.unmatchedLikes(big, clash), ['tofu dish']);
check('...and the week is still made', bp.choose(slots, big, clash, 1).slots.every((x) => x.id), true);
let shown = {};
let prev = bp.choose(slots, big, roomy, 7, shown).slots;
const overlaps = [];
for (let r = 0; r < 5; r++) {
  prev.forEach((x) => { shown[x.id] = Date.now(); });
  const next = bp.choose(slots, big, roomy, 1000 + r, shown).slots;
  overlaps.push(next.filter((x) => prev.some((y) => y.id === x.id)).length);
  prev = next;
}
check(`five shuffles in a row: next to nothing repeats (overlaps ${overlaps.join(', ')} of 14)`, overlaps.every((k) => k <= 1), true);
shown = {};

const out = (ids, text) => !!bp.outTest(ids)(` ${text} `);
check('dairy: cheddar is out', out(['dairy'], 'sharp cheddar'), true);
check('dairy: peanut butter is not dairy', out(['dairy'], 'peanut butter · honey'), false);
check('dairy: coconut milk is not dairy', out(['dairy'], 'coconut milk curry'), false);
check('gluten: soy sauce is out', out(['gluten'], 'soy sauce'), true);
check('gluten: rice noodles are fine', out(['gluten'], 'rice noodles · lime'), false);
check('eggs: eggplant is fine', out(['eggs'], 'roasted eggplant'), false);
check('beans: green beans are fine', out(['beans'], 'green beans almondine'), false);
check('beans: chickpeas are out', out(['beans'], 'chickpeas'), true);
check('onions: onion powder is fine', out(['onions'], 'onion powder'), false);
check('pork: turkey bacon is fine', out(['pork'], 'turkey bacon'), false);
check('seafood covers shrimp', out(['seafood'], 'garlic shrimp'), true);
check('your own word: "kale" finds kale', out(['kale'], 'kale salad'), true);
check('beans: peas are fine', out(['beans'], 'frozen peas'), false);
check('cottage cheese is its own dislike', [out(['cottage cheese'], 'cottage cheese'), out(['cottage cheese'], 'sharp cheddar cheese')], [true, false]);
const dish = (t) => bp.dishOf({ id: t, t });
check('one dish, two titles', dish('Cacio e Pepe') === dish('Easy Cacio e Pepe Pasta'), true);
check('creamy and crispy chicken are two dishes', dish('Creamy Chicken') === dish('Crispy Chicken'), false);
const kinds = (list) => list.map((t) => bp.kindOf(t));
check('titles told by the sort of meal', kinds(['Air Fryer Grilled Cheese', 'French Onion Grilled Cheese', 'Chicken Tacos', 'Cheese Omelette', 'Chicken Fingers', 'Air Fryer Hash Browns', 'Cacio e Pepe']),
  ['grilled cheese', 'grilled cheese', 'tacos', 'omelets', 'chicken tenders', '', '']);
check('...and the trickier ones', kinds(['Chicken and Rice Soup', 'Taco Soup', 'Lasagna Soup', 'Taco Salad', 'Grilled Cheese and Tomato Soup', 'Chili-Lime Grilled Shrimp', 'Chilli Con Carne', 'Instant Pot Roast Chicken', 'Mississippi Pot Roast', 'Pork Chops with Apple Salad']),
  ['soup', 'soup', 'soup', 'salad', 'grilled cheese', '', 'chili', 'roast chicken', 'pot roast', 'pork chops']);
bp.saveSetup(Object.assign({}, setup, { out: Array.from({ length: 60 }, (_, i) => `food ${i}`) }));
check('60 dislikes are all kept', bp.getSetup(2).out.length, 60);
const noGc = bp.outTest(['grilled cheese']);
check('no grilled cheese: other cheese meals stay, and so does a recipe that only lists it', [' best grilled cheese · bread · cheddar ', ' mac and cheese · cheddar ', ' tomato soup · grilled cheese croutons '].map((w) => noGc(w)), [true, false, false]);
const gcRow = (meal, t, i) => ({ id: `${meal}${i}`, t, meal, s: 2, m: 10, p1: 1, w: ` ${t.toLowerCase()} `, main: t, cu: '', nu: null, n: [[`food${meal}${i}`, 0.5]] });
const gcPools = { lunch: ['Grilled Cheese', 'Pizza Grilled Cheese', 'Egg Salad'].map((t, i) => gcRow('lunch', t, i)), dinner: ['Best Grilled Cheese', 'Fajita Grilled Cheese', 'Beef Tacos', 'Meatloaf'].map((t, i) => gcRow('dinner', t, i)) };
const gcAll = {};
gcPools.lunch.concat(gcPools.dinner).forEach((c) => { gcAll[c.id] = c; });
const gcDays = ['2027-01-01', '2027-01-02'];
const gcSlots = [].concat(...gcDays.map((key) => ['lunch', 'dinner'].map((meal) => ({ key, meal }))));
const plenty = { lunch: gcPools.lunch.concat(gcRow('lunch', 'Turkey Wrap', 9)), dinner: gcPools.dinner };
gcAll.lunch9 = plenty.lunch[3];
const gcRun = (from, seed) => {
  const got = bp.choose(gcSlots, from, Object.assign({}, setup, { meals: ['lunch', 'dinner'], diet: [], out: [], budget: 100 }), seed).slots.filter((x) => x.id && bp.kindOf(gcAll[x.id].t) === 'grilled cheese');
  return [got.length > 1, gcDays.some((k) => got.filter((x) => x.key === k).length > 1)];
};
const seeds = Array.from({ length: 200 }, (_, i) => i + 1);
check('200 plans: never two grilled cheeses in a week', seeds.filter((x) => gcRun(plenty, x)[0]).length, 0);
check('...and with too few lunches to manage that, still never two in a day', seeds.filter((x) => gcRun(gcPools, x)[1]).length, 0);
const tight = Object.assign({}, setup, { budget: 10 });
const cheap = bp.choose(slots, pools, tight, 3).slots;
const pickAny = (meal) => { const l = bp.usable(pools[meal], tight).slice(); const o = []; while (o.length < 7) o.push(l.splice(Math.floor(rnd() * l.length), 1)[0]); return o; };
let luckiest = 1e9;
for (let r = 0; r < 2000; r++) {
  const b = pickAny('breakfast');
  const d = pickAny('dinner');
  luckiest = Math.min(luckiest, bp.total(slots.map((x) => ({ key: x.key, meal: x.meal, id: (x.meal === 'breakfast' ? b : d).pop().id })), byId, 2));
}
check(`too little money: cheaper ($${bp.total(cheap, byId, 2)}) than the best of 2,000 random weeks ($${luckiest})`, bp.total(cheap, byId, 2) < luckiest, true);
const hand = bp.choose(slots, pools, setup, 3).slots;
const with1 = (c) => bp.total(hand.map((x, i) => (i === 1 ? { key: x.key, meal: x.meal, id: c.id } : x)), byId, 2);
const priciest = bp.usable(pools.dinner, setup).filter((c) => !hand.some((x) => x.id === c.id)).sort((a, b) => with1(b) - with1(a))[0];
hand[1].id = priciest.id;
const tight2 = Object.assign({}, setup, { budget: Math.floor(bp.total(hand, byId, 2)) - 1 });
const sw = bp.overSwaps(hand, pools, tight2);
check('over budget: a swap is offered', sw.length > 0, true);
sw.forEach((s) => { hand[s.i].id = s.to; });
check('...and making it brings the week under', bp.total(hand, byId, 2) <= tight2.budget, true);

console.log(bad ? `\n${bad} of ${n} FAILED` : `${n}/${n} budget sums right`);
process.exit(bad ? 1 : 0);
