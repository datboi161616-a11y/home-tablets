import { keepWebRecipe, loadWebRecipe } from './web-recipes.js';
import { plainMeals } from './plain-meals.js';
import { needOf, round2 } from './grocery-prices.js';
import { DIETS } from './diets.js';
import {
  itemKey, getPlan, planDays, addToPlan, removeFromPlan, setMealServings, snapshotDays, getListState, setListNextWeek, buildShoppingList, stillCosts,
} from './meal-plan.js';

const SHOWN_KEY = 'budget.shown.v1';
const SETUP_KEY = 'budget.setup.v1';
const SENT_KEY = 'budget.sent.v1';

const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };

const MEAT = /(?:^|[^a-z])(meat|beef|steak|chicken|pork|bacon|ham|sausages?|turkey|lamb|chorizo|prosciutto|pancetta|salami|pepperoni|meatballs?|brisket|duck|veal|shrimp|prawns?|salmon|tuna|cod|tilapia|fish|crab|lobster|scallops?|mussels?|clams?|anchov\w*|sardines?|halibut)(?![a-z])/;
const SEAFOOD = 'seafood|fish|shrimp|prawns?|salmon|tuna|cod|tilapia|halibut|haddock|crab|lobster|scallops?|mussels?|clams?|oysters?|anchov\\w*|sardines?|mahi|calamari|squid|swai|pollock|trout|shellfish';
const t = (re) => (c, tl) => re.test(tl);
export const LIKES = [
  ['chicken', 'Chicken', t(/[^a-z]chicken[^a-z]/), ['chicken']],
  ['beef', 'Beef', (c, tl) => /[^a-z](beef|steak|brisket|meatballs?|meatloaf|burgers?|sirloin|short ribs?|bulgogi|stroganoff|bolognese|cheesesteaks?|pot roast|sloppy joes?)[^a-z]/.test(tl)
    && !/turkey|chicken|veggie|vegetarian|bean|salmon|tuna|lentil|tofu|portobello|mushroom burger|cauliflower|vegan/.test(tl), ['beef', 'steak']],
  ['pork', 'Pork', t(/[^a-z](pork|bacon|ham|sausages?|chorizo|carnitas|prosciutto|pancetta|ribs|porchetta|kielbasa)[^a-z]/), ['pork', 'sausage']],
  ['seafood', 'Seafood', t(new RegExp(`[^a-z](${SEAFOOD})[^a-z]`)), ['shrimp', 'salmon', 'fish']],
  ['pasta', 'Pasta', t(/[^a-z](pasta|spaghetti|penne|noodles?|macaroni|mac and cheese|mac n cheese|lasagna|lasagne|gnocchi|orzo|linguine|fettuccine|ziti|rigatoni|tortellini|ravioli|carbonara|alfredo|bolognese|lo mein|pad thai|cacio e pepe|bucatini|pappardelle|tetrazzini)[^a-z]/), ['pasta', 'spaghetti']],
  ['rice', 'Rice', t(/[^a-z](rice|risotto|paella|jambalaya|biryani|pilaf|burrito bowls?|congee|nasi goreng)[^a-z]/), ['rice']],
  ['vegetarian', 'Vegetarian', (c) => !MEAT.test(c.w), ['vegetarian', 'vegetable']],
  ['soup', 'Soup & stew', t(/[^a-z](soups?|stews?|chili|chowder|bisque|pho|ramen|gumbo|minestrone|pozole)[^a-z]/), ['soup', 'stew']],
  ['salad', 'Salads', t(/[^a-z](salads?|slaw)[^a-z]/), ['salad']],
  ['mexican', 'Mexican', (c, tl) => /mexican|tex-mex/.test(c.cu) || /[^a-z](tacos?|burritos?|enchiladas?|quesadillas?|fajitas?|nachos|tamales?|carnitas|tostadas?|chilaquiles|huevos|mexican|taquitos|pozole|birria|chimichangas?|elote)[^a-z]/.test(tl), ['taco', 'enchilada']],
  ['italian', 'Italian', (c, tl) => /italian/.test(c.cu) || /[^a-z](italian|lasagna|parmesan|parmigiana|marsala|piccata|cacciatore|risotto|gnocchi|carbonara|bolognese|pizza|calzone|stromboli|ziti|alfredo|tuscan|caprese|minestrone|puttanesca|arrabbiata)[^a-z]/.test(tl), ['italian', 'parmesan']],
  ['asian', 'Asian', (c, tl) => /chinese|japanese|thai|korean|vietnamese|asian|indian|indonesian/.test(c.cu) || /[^a-z](stir.?fry|teriyaki|lo mein|fried rice|pad thai|ramen|bulgogi|kung pao|orange chicken|sesame|general tso|curry|katsu|pho|banh mi|bibimbap|dumplings?|potstickers|satay|mapo|udon|miso|tikka|masala|korma|dal|tandoori|laksa|larb|egg rolls?|hoisin|mongolian|thai|chinese|korean|japanese|vietnamese)[^a-z]/.test(tl), ['stir fry', 'curry']],
  ['slow cooker', 'Slow cooker', t(/slow cooker|crock ?pot|crockpot/), ['slow cooker', 'crockpot']],
  ['one pot', 'One pot', t(/one.?pot|one.?pan|skillet/), ['one pot', 'skillet']],
  ['sheet pan', 'Sheet pan', t(/sheet.?pan|tray ?bake/), ['sheet pan']],
  ['quick', 'Quick · under 30 min', (c) => c.m > 0 && c.m <= 30, ['easy', 'quick']],
  ['kid', 'Kid-friendly', t(/[^a-z](mac and cheese|pizzas?|nuggets?|tenders|grilled cheese|sloppy joes?|tacos?|meatballs?|quesadillas?|pancakes?|waffles?|burgers?|spaghetti|french toast|sliders|hot dogs?|corn dogs?|chicken fingers|fish sticks|tater tots?|cheesy)[^a-z]/), ['cheesy', 'pizza']],
  ['healthy', 'Healthy & light', t(/[^a-z](healthy|light|skinny|lean|salads?|bowls?|quinoa|lentils?|veggie|vegetables?|grilled|zucchini noodles|zoodles|cauliflower rice|power|protein)[^a-z]/), ['healthy', 'bowl']],
  ['comfort', 'Comfort food', t(/[^a-z](casseroles?|pot pie|mac and cheese|meatloaf|stews?|chili|lasagna|shepherd.?s pie|cottage pie|dumplings|mashed|stroganoff|pot roast|chicken and rice|bake|biscuits and gravy|gravy|grilled cheese|chowder|cheesy|creamy|smothered)[^a-z]/), ['casserole', 'creamy']],
  ['grill', 'Grill & BBQ', t(/[^a-z](grill|grilled|bbq|barbecue|kebabs?|kabobs?|skewers|smoked|pulled)[^a-z]/), ['grilled', 'bbq']],
  ['eggs', 'Eggs', t(/[^a-z](eggs?|frittata|quiche|omelets?|omelettes?|shakshuka|scramble|benedict|strata)[^a-z]/), ['egg', 'frittata']],
  ['pancakes', 'Pancakes & waffles', t(/[^a-z](pancakes?|waffles?|french toast|crepes?)[^a-z]/), ['pancake', 'waffle']],
  ['oats', 'Oats & granola', t(/[^a-z](oats|oatmeal|granola|porridge|muesli|chia pudding|overnight)[^a-z]/), ['oat']],
  ['sandwich', 'Sandwiches & wraps', t(/[^a-z](sandwich(es)?|wraps?|melts?|subs?|paninis?|sliders|burgers?|grilled cheese|banh mi|pitas?|hoagies?)[^a-z]/), ['sandwich', 'wrap']],
];
const LIKE_BY = {};
LIKES.forEach((l) => { LIKE_BY[l[0]] = l; });
export const DISLIKES = [
  ['rice', 'Rice', 'rice', 'rice krispies'],
  ['mushrooms', 'Mushrooms', 'mushrooms?|portobellos?|shiitakes?|creminis?|porcini|chanterelles?'],
  ['seafood', 'Seafood', SEAFOOD],
  ['shellfish', 'Shellfish', 'shellfish|shrimp|prawns?|crab|lobster|scallops?|mussels?|clams?|oysters?|calamari|squid'],
  ['fish', 'Fish', 'fish|salmon|tuna|cod|tilapia|halibut|haddock|anchov\\w*|sardines?|mahi|swai|pollock|trout|fish sauce'],
  ['pork', 'Pork', 'pork|bacon|ham|sausages?|chorizo|prosciutto|pancetta|salami|pepperoni|andouille|kielbasa|carnitas|hot dogs?|lard|porchetta', 'chicken sausage|turkey sausage|turkey bacon|veggie sausage|vegan sausage'],
  ['beef', 'Beef', 'beef|steaks?|brisket|sirloin|ribeye|chuck|short ribs?|ground beef|veal|oxtail', 'beefsteak tomato|beef stock cube|cauliflower steak'],
  ['chicken', 'Chicken', 'chicken', 'chicken of the woods'],
  ['lamb', 'Lamb', 'lamb|mutton'],
  ['spicy', 'Spicy food', 'spicy|jalape\\w*|chipotles?|sriracha|cayenne|hot sauce|chil(?:i|li) flakes|red pepper flakes|crushed red pepper|gochujang|habaneros?|sambal|buffalo|serranos?|harissa|cajun|thai chil\\w*|chili garlic|hot peppers?|bird.?s eye'],
  ['cilantro', 'Cilantro', 'cilantro|coriander leaves|fresh coriander'],
  ['olives', 'Olives', 'olives?|tapenade', 'olive oil'],
  ['onions', 'Onions', 'onions?|shallots?|scallions?|leeks?|green onions?|spring onions?|chives', 'onion powder'],
  ['tomatoes', 'Tomatoes', 'tomato(?:es)?|marinara|passata|pasta sauce|pizza sauce|salsa|ketchup|bolognese|tomatillos?'],
  ['eggs', 'Eggs', 'eggs?|egg yolks?|egg whites?|frittata|quiche|omelets?|mayonnaise|mayo|aioli', 'eggplants?'],
  ['dairy', 'Dairy', 'milk|cheese|cream|butter|yogurt|yoghurt|parmesan|parmigiano|mozzarella|cheddar|feta|ricotta|ghee|buttermilk|half and half|sour cream|cream cheese|mascarpone|gruyere|halloumi|queso|paneer|alfredo',
    'peanut butter|almond butter|cashew butter|nut butter|coconut milk|coconut cream|almond milk|oat milk|soy milk|cream of tartar|butternut|butter beans|apple butter|cocoa butter|vegan butter|vegan cheese|ice cream maker'],
  ['cheese', 'Cheese', 'cheese|cheesy|parmesan|parmigiano|mozzarella|cheddar|feta|ricotta|gouda|brie|provolone|gruyere|pecorino|queso|halloumi|mascarpone|cotija|monterey jack|colby|paneer|burrata', 'vegan cheese'],
  ['nuts', 'Nuts', 'nuts|almonds?|walnuts?|pecans?|cashews?|pistachios?|hazelnuts?|pine nuts|macadamias?|peanuts?|peanut butter|almond butter|almond milk|almond flour|pesto|praline|satay'],
  ['peanuts', 'Peanuts', 'peanuts?|peanut butter|peanut sauce|satay'],
  ['gluten', 'Gluten (wheat)', 'flour|bread|breadcrumbs?|panko|pasta|noodles?|spaghetti|penne|macaroni|lasagna|tortillas?|soy sauce|wheat|barley|couscous|buns?|rolls|pizza|pie crust|puff pastry|biscuits?|crackers?|croutons|beer|pitas?|naan|bagels?|orzo|ramen|udon|seitan|dumplings?|gnocchi|wraps?|sandwich(?:es)?|baguette|brioche|crumbs|farro|bulgur|semolina|graham'
    + '|fettuccine|linguine|tortellini|pastina|ditalini|orecchiette|alphabet pasta|ravioli|rigatoni|ziti|fusilli|farfalle|rotini|shells|bucatini|pappardelle|tagliatelle|vermicelli|lo mein|sourdough|ciabatta|focaccia|croissants?|english muffins?|sliders|hoagies?|subs|stuffing|batter|breaded|tempura|pastry|pie|cake|cookies?|muffins?|pancakes?|waffles?|french toast|crepes?|scones?|stromboli|calzone|panini|toast|biscuit|roux|gravy',
    'gluten.free|rice noodles|corn tortillas?|rice flour|almond flour|coconut flour|tamari|cauliflower rice|rice paper|tortilla chips'],
  ['beans', 'Beans & lentils', 'beans?|chickpeas?|garbanzos?|lentils?|black.eyed peas|edamame|refried|hummus|cannellini|pintos?|falafel|dal', 'green beans?|string beans|vanilla beans?|coffee beans?|jelly beans'],
  ['eggplant', 'Eggplant', 'eggplants?|aubergines?|baba ganoush|moussaka'],
  ['coconut', 'Coconut', 'coconut'],
  ['mayo', 'Mayo', 'mayo|mayonnaise|aioli|miracle whip'],
  ['tofu', 'Tofu', 'tofu|tempeh|seitan'],
  ['peppers', 'Bell peppers', 'bell peppers?|red peppers?|green peppers?|yellow peppers?|capsicums?|sweet peppers?|roasted red peppers?|fajitas?', 'red pepper flakes'],
  ['avocado', 'Avocado', 'avocados?|guacamole'],
  ['pineapple', 'Pineapple', 'pineapples?'],
  ['raisins', 'Raisins', 'raisins?|currants?|sultanas?'],
  ['broccoli', 'Broccoli', 'broccoli|broccolini'],
  ['cauliflower', 'Cauliflower', 'cauliflower'],
  ['brussels sprouts', 'Brussels sprouts', 'brussels? sprouts?'],
  ['cabbage', 'Cabbage', 'cabbages?|coleslaw|slaw|sauerkraut|kimchi|bok choy'],
  ['spinach', 'Spinach', 'spinach|florentine'],
  ['kale', 'Kale', 'kale'],
  ['zucchini', 'Zucchini', 'zucchinis?|courgettes?|zoodles'],
  ['squash', 'Squash', 'squash|butternut|pumpkin', 'pumpkin seeds?'],
  ['asparagus', 'Asparagus', 'asparagus'],
  ['peas', 'Peas', 'peas?', 'black.eyed peas?'],
  ['green beans', 'Green beans', 'green beans?|string beans?|haricots? verts?'],
  ['celery', 'Celery', 'celery', 'celery (?:salt|seeds?)'],
  ['sweet potatoes', 'Sweet potatoes', 'sweet potato(?:es)?|yams?'],
  ['pickles', 'Pickles', 'pickles?|gherkins?|relish'],
  ['cottage cheese', 'Cottage cheese', 'cottage cheese'],
  ['sour cream', 'Sour cream', 'sour cream'],
  ['cream cheese', 'Cream cheese', 'cream cheese'],
  ['blue cheese', 'Blue cheese', 'blue cheese|gorgonzola|roquefort|stilton'],
  ['feta', 'Feta & goat cheese', 'feta|goat.?s? cheese|chevre'],
  ['yogurt', 'Yogurt', 'yogurt|yoghurt|tzatziki'],
  ['mustard', 'Mustard', 'mustard|dijon', 'mustard (?:greens|powder|seeds?)|(?:dry|ground) mustard'],
  ['tuna', 'Tuna', 'tuna'],
  ['sausage', 'Sausage', 'sausages?|chorizo|kielbasa|andouille|bratwurst|brats'],
];
// The ones on the settings page, picked for what people really skip. The rest above still work when typed or saved.
const COMMON_DISLIKES = ['mushrooms', 'onions', 'tomatoes', 'peppers', 'broccoli', 'cauliflower', 'brussels sprouts', 'cabbage', 'spinach', 'kale', 'zucchini', 'squash',
  'eggplant', 'asparagus', 'peas', 'green beans', 'beans', 'celery', 'sweet potatoes', 'olives', 'pickles', 'avocado', 'cilantro', 'spicy',
  'cottage cheese', 'sour cream', 'cream cheese', 'blue cheese', 'feta', 'yogurt', 'mayo', 'mustard', 'eggs', 'tofu', 'fish', 'tuna',
  'shellfish', 'pork', 'sausage', 'beef', 'coconut', 'nuts'];
// Whole meals, told by the title alone. The first that fits is what a recipe is, so narrower ones come first.
const DISHES = [
  ['grilled cheese', 'Grilled cheese', 'grilled cheese(?:s|es)?'],
  ['soup', 'Soup', 'soups?|chowders?|bisque|pho|ramen', 'with .*soups?|grilled cheese (?:and|&) .*soups?'],
  ['stew', 'Stew', 'stews?|gumbo'],
  ['tuna salad', 'Tuna salad', 'tuna salad|tuna melts?'],
  ['egg salad', 'Egg salad', 'egg salad'],
  ['chicken salad', 'Chicken salad', 'chicken salad', 'grilled chicken salad'],
  ['salad', 'Salad', 'salads?', 'with .*salads?'],
  ['sloppy joes', 'Sloppy joes', 'sloppy joes?'],
  ['mac and cheese', 'Mac & cheese', 'mac(?:aroni)? ?(?:and|n|&|.n.?) ?cheese|macaroni', 'macaroni salad'],
  ['lasagna', 'Lasagna', 'lasagna|lasagne'],
  ['spaghetti', 'Spaghetti', 'spaghetti', 'spaghetti squash'],
  ['alfredo', 'Alfredo', 'alfredo'],
  ['pizza', 'Pizza', 'pizzas?|calzones?|stromboli'],
  ['burgers', 'Burgers', '(?:cheese|ham)?burgers?|sliders?', 'hamburger (?:steaks?|patties|gravy)|ham and cheese sliders?'],
  ['hot dogs', 'Hot dogs', 'hot dogs?|corn dogs?'],
  ['tacos', 'Tacos', 'tacos?|taquitos?|tostadas?'],
  ['burritos', 'Burritos', 'burritos?|chimichangas?'],
  ['enchiladas', 'Enchiladas', 'enchiladas?'],
  ['quesadillas', 'Quesadillas', 'quesadillas?'],
  ['fajitas', 'Fajitas', 'fajitas?'],
  ['nachos', 'Nachos', 'nachos?'],
  ['meatballs', 'Meatballs', 'meatballs?'],
  ['meatloaf', 'Meatloaf', 'meat ?loa(?:f|ves)'],
  ['pot pie', 'Pot pie', 'pot pies?'],
  ['pot roast', 'Pot roast', 'pot roasts?', 'pot roast(?:ed)? (?:chicken|turkey|pork)'],
  ['stuffed peppers', 'Stuffed peppers', 'stuffed (?:bell |green |red )?peppers?'],
  ['casserole', 'Casserole', 'casseroles?|strata'],
  ['chili', 'Chili', 'chill?i', 'chill?i[ -](?:powder|crisp|oil|garlic|lime)|(?:sweet|thai)[ -]chill?i|green[ -]chill?i (?:chicken|pork|beef|shrimp)'],
  ['stir fry', 'Stir fry', 'stir.?fr(?:y|ied|ies)'],
  ['fried rice', 'Fried rice', 'fried rice'],
  ['curry', 'Curry', 'curry|curries|curried|masala|korma'],
  ['ribs', 'Ribs', '(?:spare)?ribs'],
  ['wings', 'Wings', 'wings?'],
  ['sandwiches', 'Sandwiches', 'sandwich(?:es)?|paninis?|hoagies?|subs?|melts?'],
  ['wraps', 'Wraps', 'wraps?'],
  ['chicken tenders', 'Chicken tenders', 'chicken (?:tenders?|fingers?|nuggets?|strips?|schnitzel)'],
  ['chicken thighs', 'Chicken thighs & drumsticks', 'chicken (?:thighs?|legs?|drumsticks?)'],
  ['roast chicken', 'Roast chicken', 'whole chicken|(?:roast|roasted|rotisserie) chicken'],
  ['pork chops', 'Pork chops', 'pork chops?'],
  ['oatmeal', 'Oatmeal', 'oatmeal|oats|porridge'],
  ['pancakes', 'Pancakes', 'pancakes?', 'potato pancakes?'],
  ['waffles', 'Waffles', 'waffles?'],
  ['french toast', 'French toast', 'french toast'],
  ['omelets', 'Omelets', 'omelet(?:te)?s?'],
  ['quiche', 'Quiche & frittata', 'quiches?|frittatas?'],
  ['hash', 'Hash', 'hash', 'hash ?browns?'],
  ['smoothies', 'Smoothies', 'smoothies?'],
  ['muffins', 'Muffins', 'muffins?', 'english muffins?'],
];
const DIS_BY = {};
DISLIKES.forEach((d) => { DIS_BY[d[0]] = d; });
// Parts of a plain meal, told by the title too, so no toast on the side still leaves French toast
const PARTS = [
  ['steak', 'Steak', 'steaks?', '(?:ham|hamburger|cheese|cubed?|fried) ?steaks?'],
  ['corn', 'Corn', 'corn', 'corn flakes'],
  ['chips', 'Chips', 'chips'],
  ['toast', 'Toast', 'toast', '(?:french|peanut butter) toast'],
];
DISHES.concat(PARTS).forEach((d) => { DIS_BY[d[0]] = [d[0], d[1], d[2], d[3], true]; });
const reEsc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordRe = (src) => new RegExp(`(?:^|[^a-z])(?:${src})(?:s|es)?(?![a-z])`);
const outRes = {};
export function outTest(list) {
  const tests = (list || []).map((w) => {
    w = String(w || '').toLowerCase().trim();
    if (!w) return null;
    const d = DIS_BY[w];
    if (d) {
      const key = `d:${w}`;
      if (!outRes[key]) outRes[key] = { re: wordRe(d[2]), unless: d[3] ? new RegExp(`(?:${d[3]})`, 'g') : null, dish: d[4] };
      return outRes[key];
    }
    const one = w.length > 3 ? w.replace(/(es|s)$/, '') : w;
    return { re: wordRe(reEsc(one)), unless: null };
  }).filter(Boolean);
  return tests.length ? (all) => tests.some((x) => { const text = x.dish ? all.split(' · ')[0] : all; return x.re.test(x.unless ? text.replace(x.unless, ' ') : text); }) : null;
}
// What sort of meal a title is: 'grilled cheese', 'tacos'... or '' when it's none of them
const kindSeen = {};
export function kindOf(title) {
  const of = (t) => (DISHES.concat([PARTS[0]]).find((d) => outTest([d[0]])(` ${t.toLowerCase().replace(/ · /g, ' ')} `)) || [''])[0];
  // "Meatloaf, mac and cheese, corn" is meatloaf
  if (!(title in kindSeen)) kindSeen[title] = of(title.split(', ')[0]) || of(title);
  return kindSeen[title];
}
export const kindName = (kind) => (DIS_BY[kind] ? DIS_BY[kind][1].toLowerCase() : kind);
export const DISH_CHIPS = DISHES.map((d) => [d[0], d[1]]);
export function wordsRe(list) {
  const parts = (list || []).map((w) => { w = String(w || '').toLowerCase().trim(); const d = DIS_BY[w]; return d ? d[2] : w ? reEsc(w.length > 3 ? w.replace(/(es|s)$/, '') : w) : ''; }).filter(Boolean);
  return parts.length ? wordRe(parts.join('|')) : null;
}
function likeTest(id) {
  if (LIKE_BY[id]) return LIKE_BY[id][2];
  const re = wordRe(reEsc(id.length > 3 ? id.replace(/(es|s)$/, '') : id));
  return (c, tl) => re.test(tl);
}

export const OUT_CHIPS = COMMON_DISLIKES.map((id) => [id, DIS_BY[id][1]]);
const OLD_IDS = { 'vegetarian nights': 'vegetarian' };
const DEFAULT_SETUP = { budget: 100, days: 'next', picked: [], serves: 2, meals: ['breakfast', 'dinner'], diet: [], more: [], out: [], addedMore: [], addedOut: [], never: [] };
const words = (a) => (Array.isArray(a) ? a.filter((x) => typeof x === 'string' && x.trim()).map((x) => OLD_IDS[x.trim().toLowerCase()] || x.trim().toLowerCase().slice(0, 60))
  .filter((x, i, l) => l.indexOf(x) === i).slice(0, 200) : []);
export function getSetup(people = 2) {
  const s = read(SETUP_KEY, null);
  const out = Object.assign({}, DEFAULT_SETUP, { serves: Math.max(1, Math.min(12, people || 2)) });
  if (!s || typeof s !== 'object') return out;
  if (s.budget >= 10 && s.budget <= 1000) out.budget = Math.round(s.budget);
  if (['next', 'weekdays', 'pick'].indexOf(s.days) >= 0) out.days = s.days;
  out.picked = Array.isArray(s.picked) ? s.picked.filter((k) => /^\d{4}-\d\d-\d\d$/.test(k)) : [];
  if (s.serves >= 1 && s.serves <= 12) out.serves = Math.round(s.serves);
  const meals = Array.isArray(s.meals) ? s.meals.filter((m) => ['breakfast', 'lunch', 'dinner'].indexOf(m) >= 0) : [];
  if (meals.length) out.meals = ['breakfast', 'lunch', 'dinner'].filter((m) => meals.indexOf(m) >= 0);
  ['more', 'out', 'addedMore', 'addedOut'].forEach((k) => { out[k] = words(s[k]); });
  out.diet = DIETS.map((d) => d[0]).filter((d) => Array.isArray(s.diet) && s.diet.indexOf(d) >= 0);
  out.never = Array.isArray(s.never) ? s.never.filter((x) => typeof x === 'string').slice(-500) : [];
  const keys = planDays(0).concat(planDays(1)).map((d) => d.key);
  out.picked = out.picked.filter((k) => keys.indexOf(k) >= 0);
  if (out.days === 'pick' && !out.picked.length) out.days = 'next';
  if (s.auto) out.auto = true;
  if (s.ruled) out.ruled = true;
  return out;
}
// Set up since the filters came: it can go straight to a week.
export const isSetUp = () => { const s = read(SETUP_KEY, null); return !!s && Array.isArray(s.diet); };
export const saveSetup = (s) => write(SETUP_KEY, s);

export function setupDays(s) {
  const next = planDays(1);
  if (s.days === 'next') return next;
  if (s.days === 'weekdays') return next.filter((d) => d.date.getDay() > 0 && d.date.getDay() < 6);
  const all = planDays(0).concat(next);
  return all.filter((d) => s.picked.indexOf(d.key) >= 0);
}
export const setupSlots = (s) => {
  const out = [];
  setupDays(s).forEach((d) => s.meals.forEach((meal) => out.push({ key: d.key, meal })));
  return out;
};

// Peanut butter on toast, waffles or a bagel is still peanut butter
const mainFor = (x) => (/peanut butter/i.test(x.name || '') ? 'peanut butter' : x.main);
// The plain meals as the planner weighs them
const candidate = (r) => {
  const uses = {};
  r.ingredients.forEach((i) => { const x = needOf(i); if (!x.staple) { const key = itemKey(i); uses[key] = (uses[key] || 0) + x.lb / r.serves; } });
  return {
    id: r.id, t: r.title, m: r.cook, s: r.serves, meal: r.type, main: mainFor(r), name: r.name, sides: r.sides,
    w: ` ${r.title.toLowerCase()} · ${r.ingredients.map((i) => i.item).join(' · ')} `, nu: r.nu, n: Object.keys(uses).map((k) => [k, Math.round(uses[k] * 10000) / 10000]),
  };
};
const plainPool = {};
export function plainPools(meals) {
  const out = {};
  meals.forEach((m) => { out[m] = plainPool[m] || (plainPool[m] = plainMeals(m).map(candidate)); });
  return out;
}
// What a week has only one of: one spaghetti, one turkey sandwich
export function sortOf(x) {
  if (!x.name) return kindOf(x.t);
  const kind = kindOf(x.name);
  return kind && !/^(sandwiches|salad)$/.test(kind) ? kind : x.name.toLowerCase();
}

// What a set of meals costs at the store: whole packs, shared between the meals, nothing you already have.
function basket(slots, byId, serves) {
  const lbs = {};
  slots.forEach((x) => { const c = byId[x.id]; if (c) c.n.forEach(([k, lb]) => { lbs[k] = (lbs[k] || 0) + lb * serves; }); });
  return lbs;
}
// Food bought for the budget week being changed is free for whatever replaces it
const priced = (slots) => {
  const rec = read(SENT_KEY, null);
  return stillCosts(((rec && Array.isArray(rec.slots)) ? rec.slots : []).filter((x) => x && slots.some((y) => y.key === x.key)).concat(slots.filter((x) => x.keep)));
};
const costs = (lbs, cost) => Object.keys(lbs).reduce((n, k) => n + cost(k, lbs[k]), 0);
// What one more meal adds to the bill
const adds = (lbs, c, serves, cost) => c.n.reduce((n, [k, lb]) => n + cost(k, (lbs[k] || 0) + lb * serves) - (k in lbs ? cost(k, lbs[k]) : 0), 0);
const without = (slots, i) => slots.filter((x, j) => j !== i);
// Each meal's part of the bill: a pack two meals use is split between them. Adds up to the total.
export function shares(slots, byId, serves) {
  const lbs = basket(slots, byId, serves);
  const users = {};
  slots.forEach((x) => { const c = byId[x.id]; if (c) c.n.forEach(([k]) => { users[k] = (users[k] || 0) + 1; }); });
  const cost = priced(slots);
  return slots.map((x) => {
    const c = byId[x.id];
    return c ? round2(c.n.reduce((n, [k, lb]) => n + cost(k, lbs[k]) * (lbs[k] > 0 ? (lb * serves) / lbs[k] : 1 / users[k]), 0)) : 0;
  });
}

const SHOWN_DAYS = 21;
export function shownLately() {
  const s = read(SHOWN_KEY, {});
  return s && typeof s === 'object' ? s : {};
}
export function rememberShown(ids) {
  const s = shownLately();
  const now = Date.now();
  ids.forEach((id) => { if (id) s[id] = now; });
  const keys = Object.keys(s).filter((k) => now - s[k] < SHOWN_DAYS * 86400000).sort((a, b) => s[b] - s[a]).slice(0, 1500);
  const out = {};
  keys.forEach((k) => { out[k] = s[k]; });
  write(SHOWN_KEY, out);
}

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
const FITS = {};
DIETS.forEach(([id, , test]) => { FITS[id] = test; });
const GOAL_MIN = 20;
const wants = (s, id) => (s.diet || []).indexOf(id) >= 0;
export const goalOf = (s) => (wants(s, 'gain') ? 'gain' : wants(s, 'loss') ? 'loss' : '');
const tlOf = (c) => ` ${c.t.toLowerCase()} `;
export function usable(pool, s) {
  const out = outTest(s.out);
  const never = {};
  (s.never || []).forEach((id) => { never[id] = 1; });
  const list = (pool || []).filter((c) => !never[c.id] && !(out && out(c.w)) && (!wants(s, 'lowfructose') || FITS.lowfructose(c)));
  const goal = goalOf(s);
  if (!goal) return list;
  const fit = list.filter(FITS[goal]);
  const sorts = {};
  fit.forEach((c) => { sorts[sortOf(c)] = 1; });
  let n = Object.keys(sorts).length;
  if (n >= GOAL_MIN) return fit;
  // Hardly any breakfast has 600 calories, so take the nearest there are. Low fructose never bends like this.
  const up = goal === 'gain' ? 1 : -1;
  return fit.concat(list.filter((c) => c.nu && !FITS[goal](c) && (goal === 'gain' || c.nu.protein >= 15)).sort((a, b) => (b.nu.cal - a.nu.cal) * up)
    .filter((c) => { const k = sortOf(c); if (n >= GOAL_MIN || sorts[k] > 4) return false; if (!sorts[k]) n++; sorts[k] = (sorts[k] || 0) + 1; return true; }));
}
export const leftOutCount = (pool, s) => { const out = outTest(s.out); return out ? (pool || []).filter((c) => out(c.w)).length : 0; };
export function likesOf(c, more) {
  const tl = tlOf(c);
  return (more || []).filter((id) => likeTest(id)(c, tl));
}
export function unmatchedLikes(pools, s) {
  return (s.more || []).filter((id) => !s.meals.some((m) => usable(pools[m], s).some((c) => likeTest(id)(c, tlOf(c)))));
}

// "Cacio e Pepe" and "Easy Cacio e Pepe Pasta" are one dish, so a week never holds both.
const FILLER = /\b(?:\d+ (?:minute|min|ingredient)s?|the|a|an|and|with|my|our|easy|best|ever|quick|simple|classic|perfect|homemade|healthy|juicy|authentic|traditional|recipe|pasta|one|pan|pot|minute|skillet)\b/g;
const dishes = {};
export const dishOf = (c) => dishes[c.id] || (dishes[c.id] = c.t.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').replace(FILLER, ' ').split(' ').filter(Boolean).map((w) => w.replace(/s$/, '')).sort().join(' ') || c.id);
// How much a meal here would repeat the days around it. Nothing twice in a day or a week, no meat (or fish, or pasta) at more than
// two lunches and dinners a week, and never on two nights in a row. Breakfasts go by the same rule among themselves.
const apart = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400000;
const WEEK = [0, 1, 2, 3, 4, 5, 6];
export function repeats(c, x, others) {
  const kind = sortOf(c);
  let bad = 0;
  const same = [];
  others.forEach((o) => {
    const far = apart(o.key, x.key);
    if (far > 6) return;
    if (kind && o.kind === kind) bad += far ? 10 : 100;
    if (!c.sides || (x.meal === 'breakfast') !== (o.meal === 'breakfast') || o.main !== c.main) return;
    same.push(Math.round((Date.parse(o.key) - Date.parse(x.key)) / 86400000));
    if (!far || (far === 1 && o.meal === x.meal)) bad += 8;
  });
  // The fullest seven days this one would be part of
  const most = Math.max(...WEEK.map((n) => same.filter((d) => d >= n - 6 && d <= n).length));
  return bad + (most > 1 ? 7 * (most - 1) : 0);
}
const nicer = (x) => /^(steak|beef|fish)$/.test(x.main) && !/tuna|hash|fish sticks|sandwich|soup|casserole/.test(x.kind || sortOf(x));
// Recipes from the web and your own don't say what meat they are, so the title does
const MAIN_WORDS = [['chicken', /chicken/], ['turkey', /turkey/], ['ground beef', /ground beef|meatballs?|meatloaf|burgers?\b|tacos?\b|chili|sloppy joe/], ['steak', /steak/], ['beef', /beef|pot roast|brisket/], ['sausage', /sausage|bratwurst|kielbasa/],
  ['pork', /pork|carnitas/], ['ham', /\bham\b/], ['fish', /fish|salmon|tuna|shrimp|\bcod\b|tilapia/], ['pasta', /pasta|spaghetti|noodles?\b|lasagna|ziti|alfredo|macaroni/]];
const mainOf = (t) => (MAIN_WORDS.find((x) => x[1].test(String(t).toLowerCase())) || [])[0];
export const plannedMeal = (key, meal, x) => ({ key, meal, kind: sortOf(x), main: mainFor(x) || mainOf(x.t), sides: x.sides || [] });
// `planned` are the meals already on the plan, as plannedMeal() makes them
export function choose(slots, pools, s, seed = 1, avoid = {}, planned = []) {
  const rand = rng(seed);
  const use = {};
  const byId = {};
  Object.keys(pools).forEach((m) => { use[m] = usable(pools[m], s); pools[m].forEach((c) => { byId[c.id] = c; }); });
  const missing = s.meals.filter((m) => !(use[m] || []).length);
  const out = slots.map((x) => ({ key: x.key, meal: x.meal, id: x.keep && byId[x.id] ? x.id : '', keep: !!(x.keep && byId[x.id]), want: '' }));
  if (missing.length) return { slots: out, missing };
  const likesBy = {};
  const likeOf = (c) => likesBy[c.id] || (likesBy[c.id] = likesOf(c, s.more));
  s.meals.forEach((m) => {
    const open = out.filter((x) => x.meal === m && !x.keep);
    const likes = (s.more || []).filter((id) => use[m].some((c) => likeOf(c).indexOf(id) >= 0));
    if (!likes.length || !open.length) return;
    const all = out.filter((x) => x.meal === m).length;
    const share = Math.min(0.6, 0.35 + 0.1 * (likes.length - 1));
    const keptLiked = out.filter((x) => x.meal === m && x.keep && likeOf(byId[x.id]).length).length;
    let n = Math.round(all * share + (rand() - 0.5) * 0.9) - keptLiked;
    n = Math.max(Math.min(likes.length, open.length, all >= 2 ? 1 : 0), Math.min(n, open.length));
    const order = likes.slice().sort(() => rand() - 0.5);
    const step = open.length / n;
    const start = rand() * step;
    for (let k = 0; k < n; k++) open[Math.min(open.length - 1, Math.floor(start + k * step))].want = order[k % order.length];
  });
  const cost = priced(slots);
  const lbs = basket(out, byId, s.serves);
  let left = s.budget - costs(lbs, cost);
  let open = out.filter((x) => !x.keep).length;
  const used = {};
  const mains = {};
  out.forEach((x) => { if (x.keep) { used[dishOf(byId[x.id])] = 1; const c = byId[x.id]; mains[c.main] = (mains[c.main] || 0) + 1; } });
  const prevMain = (i) => { for (let j = i - 1; j >= 0; j--) if (out[j].meal === out[i].meal && out[j].id) return byId[out[j].id].main; return ''; };
  const now = Date.now();
  // Cheap dinners would win every night, so a week has one steak, roast or fish night. It only goes when nothing else gets under the budget.
  const nights = out.filter((x) => x.meal === 'dinner' && !x.keep);
  const far = nights.filter((x) => !planned.some((o) => o.meal === 'dinner' && nicer(o) && apart(o.key, x.key) <= 3));
  const nice = nights.length > 4 && far.length ? far[Math.floor(rand() * far.length)] : null;
  const kindOk = (x, c) => (x.want ? likeOf(c).indexOf(x.want) >= 0 : !likeOf(c).length);
  out.forEach((x, i) => {
    if (x.keep) return;
    const target = Math.max(1, left / open);
    let list = use[x.meal].filter((c) => !used[dishOf(c)] && kindOk(x, c));
    if (list.length < 2) list = use[x.meal].filter((c) => !used[dishOf(c)] && (!x.want || likeOf(c).indexOf(x.want) >= 0));
    if (!list.length) list = use[x.meal].filter((c) => !used[dishOf(c)]);
    if (!list.length) list = use[x.meal];
    if (x === nice && list.some(nicer)) list = list.filter(nicer);
    const others = planned.concat(out.filter((o) => o.id).map((o) => plannedMeal(o.key, o.meal, byId[o.id])));
    const bad = list.map((c) => repeats(c, x, others));
    const least = Math.min(...bad);
    list = list.filter((c, n) => bad[n] === least);
    const fresh = list.filter((c) => !avoid[c.id]);
    if (fresh.length >= 2) list = fresh;
    const pm = prevMain(i);
    let best = null;
    let bestScore = -1e9;
    // Luck goes by the sort of meal: 40 ways to have pork chops don't make pork chops 40 times as likely
    const luck = {};
    const sided = (c) => (c.sides || []).reduce((n, side) => n + others.reduce((k, o) => k + (o.sides.indexOf(side) < 0 && o.kind !== side ? 0 : apart(o.key, x.key) <= 1 ? 2 : 1), 0), 0);
    list.forEach((c) => {
      const price = adds(lbs, c, s.serves, cost);
      const kind = sortOf(c) || c.id;
      if (!(kind in luck)) luck[kind] = rand() * 2 - (avoid[`k:${kind}`] ? Math.max(0, 1 - (now - avoid[`k:${kind}`]) / (14 * 86400000)) * 1.5 : 0);
      const age = avoid[c.id] ? Math.min(1, (now - avoid[c.id]) / (14 * 86400000)) : 1;
      const more = c.n.reduce((n, x) => n + (lbs[x[0]] ? 0 : 1), 0);
      const score = luck[kind] + rand() * 0.6 - sided(c) - price / target - (1 - age) * 2 - more * 0.15
        - (mains[c.main] || 0) * 0.6 - (c.main === pm && c.main !== 'other' ? 1 : 0);
      if (score > bestScore) { bestScore = score; best = c; }
    });
    x.id = best.id;
    left -= adds(lbs, best, s.serves, cost);
    open--;
    best.n.forEach(([k, lb]) => { lbs[k] = (lbs[k] || 0) + lb * s.serves; });
    used[dishOf(best)] = 1;
    mains[best.main] = (mains[best.main] || 0) + 1;
  });
  const kinds = { kindOk, avoid, planned };
  for (let n = 0; n < 40 && total(out, byId, s.serves) > s.budget; n++) {
    const sw = cheaperSwaps(out.map((x) => (x === nice ? Object.assign({}, x, { keep: true }) : x)), use, byId, s, 1, kinds)[0] || cheaperSwaps(out, use, byId, s, 1, kinds)[0];
    if (!sw) break;
    out[sw.i].id = sw.to;
  }
  return { slots: out, missing: [] };
}

export function total(slots, byId, serves) {
  return round2(costs(basket(slots, byId, serves), priced(slots)));
}
function cheaperSwaps(slots, use, byId, s, max, kinds = {}) {
  const inWeek = {};
  slots.forEach((x) => { if (byId[x.id]) inWeek[dishOf(byId[x.id])] = 1; });
  const costOf = priced(slots);
  const mains = {};
  slots.forEach((x) => { const c = byId[x.id]; if (c) mains[c.main] = (mains[c.main] || 0) + 1; });
  const out = [];
  slots.forEach((x, i) => {
    const c = byId[x.id];
    if (x.keep || !c) return;
    const rest = basket(without(slots, i), byId, s.serves);
    const now = adds(rest, c, s.serves, costOf);
    const others = (kinds.planned || []).concat(slots.filter((o, j) => j !== i && byId[o.id]).map((o) => plannedMeal(o.key, o.meal, byId[o.id])));
    const bad = repeats(c, x, others);
    let best = null;
    let bestCost = 0;
    let price = 0;
    (use[x.meal] || []).forEach((o) => {
      if (inWeek[dishOf(o)] || (kinds.kindOk && !kinds.kindOk(x, o))) return;
      const p = adds(rest, o, s.serves, costOf);
      if (p > now - 0.01) return;
      const cost = p + (kinds.avoid && kinds.avoid[o.id] ? 1.5 : 0) + (o.main !== c.main && mains[o.main] > 2 ? 1 : 0);
      if ((!best || cost < bestCost) && repeats(o, x, others) <= bad) { best = o; bestCost = cost; price = p; }
    });
    if (best) out.push({ i, from: c.id, to: best.id, save: round2(now - price) });
  });
  return out.sort((a, b) => b.save - a.save).slice(0, max);
}
// Up to three swaps that bring the week down to the budget (or to `goal`)
export function overSwaps(slots, pools, s, goal = s.budget) {
  const use = {};
  const byId = {};
  Object.keys(pools).forEach((m) => { use[m] = usable(pools[m], s); pools[m].forEach((c) => { byId[c.id] = c; }); });
  const week = slots.map((x) => Object.assign({}, x));
  const out = [];
  while (out.length < 3 && total(week, byId, s.serves) > goal) {
    const sw = cheaperSwaps(week.map((x, i) => (out.some((o) => o.i === i) ? Object.assign({}, x, { keep: true }) : x)), use, byId, s, 1)[0];
    if (!sw) break;
    out.push(sw);
    week[sw.i].id = sw.to;
  }
  return out;
}
export function alternatives(slots, i, pools, s, max = 5, skip = {}) {
  const x = slots[i];
  const byId = {};
  Object.keys(pools).forEach((m) => pools[m].forEach((c) => { byId[c.id] = c; }));
  const cost = priced(slots);
  const rest = basket(without(slots, i), byId, s.serves);
  const price = {};
  const add = (c) => (c.id in price ? price[c.id] : (price[c.id] = adds(rest, c, s.serves, cost)));
  const now = byId[x.id];
  const others = {};
  slots.forEach((y, j) => { if (j !== i) others[y.id] = 1; });
  const list = usable(pools[x.meal], s).filter((c) => c.id !== x.id && !others[c.id] && !skip[c.id]).sort((a, b) => add(a) - add(b));
  const cheaper = list.filter((c) => !now || add(c) < add(now));
  const dearer = list.filter((c) => now && add(c) >= add(now));
  const nDear = Math.min(dearer.length, Math.max(2, max - cheaper.length));
  return cheaper.slice(0, max - nDear).concat(dearer.slice(0, nDear)).map((c) => ({
    c, diff: round2(add(c) - (now ? add(now) : 0)),
    // What you'd have to buy that nothing else this week needs
    extra: c.n.filter(([k, lb]) => !(k in rest) && cost(k, lb * s.serves) > 0).map((x1) => x1[0]),
  }));
}

export const entryOf = (c) => ({ id: c.id, t: c.t, c: 'web', ty: c.meal, m: c.m, g: c.m > 0 && c.m <= 30 ? ['quick'] : [], b: '', s: c.s, img: c.img, alt: c.alt || '', site: c.site, table: c.meal === 'breakfast' ? 'breakfast' : c.meal === 'lunch' ? 'lunch' : 'american' });

export async function sendToPlan(slots, byId, s, label) {
  const keys = slots.map((x) => x.key).filter((k, i, a) => a.indexOf(k) === i);
  const snap = snapshotDays(keys);
  const wasNext = !!getListState().next;
  const nextKeys = planDays(1).map((d) => d.key);
  const before = read(SENT_KEY, null);
  let replaced = 0;
  if (before && Array.isArray(before.slots)) {
    const plan0 = getPlan();
    before.slots.forEach((x) => {
      if (x && keys.indexOf(x.key) >= 0 && ((plan0[x.key] || {})[x.meal] || []).indexOf(x.id) >= 0) { removeFromPlan(x.key, x.id, x.meal); replaced++; }
    });
  }
  const plan = getPlan();
  const sent = [];
  let kept = 0;
  slots.forEach((x) => {
    const c = byId[x.id];
    const day = plan[x.key];
    if (!c) return;
    if (day && (day[x.meal].length || (day.mark && day.mark[x.meal]))) { kept++; return; }
    keepWebRecipe(entryOf(c));
    addToPlan(x.key, c.id, x.meal);
    setMealServings(x.key, x.meal, c.id, s.serves);
    sent.push({ key: x.key, meal: x.meal, id: c.id });
  });
  const next = sent.some((x) => nextKeys.indexOf(x.key) >= 0);
  if (next && !wasNext) setListNextWeek(true);
  await Promise.all(sent.map((x) => loadWebRecipe(x.id).catch(() => null)));
  write(SENT_KEY, { at: Date.now(), budget: s.budget, label, slots: sent, c: sent.map((x) => byId[x.id]) });
  let things = 0;
  let bill = 0;
  try {
    const list = await buildShoppingList();
    things = list.sections.reduce((n, sec) => n + sec.items.length, 0);
    bill = list.total;
  } catch (e) { }
  return { added: sent.length, kept, replaced, total: bill, things, snap, wasNext, next, before };
}
// The week already in use, while it covers the days being planned: open that one, so a meal can still be swapped.
export function weekInUse(s) {
  const rec = read(SENT_KEY, null);
  if (!rec || !Array.isArray(rec.slots) || !Array.isArray(rec.c)) return null;
  const plan = getPlan();
  const today = planDays(0)[0].key;
  const days = setupDays(s).map((d) => d.key);
  const slots = rec.slots.filter((x) => x && x.key >= today && ((plan[x.key] || {})[x.meal] || []).indexOf(x.id) >= 0);
  const list = rec.c.filter((c) => c && Array.isArray(c.n) && slots.some((x) => x.id === c.id));
  if (!slots.some((x) => days.indexOf(x.key) >= 0) || !slots.every((x) => list.some((c) => c.id === x.id))) return null;
  return { slots: slots.map((x) => ({ key: x.key, meal: x.meal, id: x.id, keep: false, want: '' })), list };
}
export const forgetSent = () => { try { localStorage.removeItem(SENT_KEY); } catch (e) { } };
export function undoSend(wasNext, before) {
  setListNextWeek(!!wasNext);
  if (before && Array.isArray(before.slots)) write(SENT_KEY, before);
  else { try { localStorage.removeItem(SENT_KEY); } catch (e) { } }
}

export function budgetOnList() {
  const rec = read(SENT_KEY, null);
  if (!rec || !Array.isArray(rec.slots)) return null;
  const plan = getPlan();
  const days = planDays(0).concat(getListState().next ? planDays(1) : []).map((d) => d.key);
  const live = rec.slots.filter((x) => x && days.indexOf(x.key) >= 0 && ((plan[x.key] || {})[x.meal] || []).indexOf(x.id) >= 0);
  if (!live.length) return null;
  return { label: String(rec.label || ''), meals: live.length, budget: +rec.budget || 0 };
}
