import { productOf } from './grocery-prices.js';

// Days food keeps at home after buying: [fridge or shelf, frozen (0 = don't)]. From the FDA storage chart and the USDA
// FoodKeeper figures. Raw poultry, ground meat, sausage and fish can be unsafe while they still look and smell fine,
// so go by the days and never by the smell.
const LIFE = {
  bacon: [7, 30], ham: [4, 60], steak: [5, 365], 'pork chops': [5, 180], 'beef chuck roast': [5, 180], 'pork tenderloin': [5, 180], shrimp: [2, 180], 'ground beef': [2, 120], sausage: [2, 60],
  'large eggs': [35, 0], 'unsalted butter': [60, 270], cheddar: [28, 180], mozzarella: [14, 120], parmesan: [28, 180], 'cream cheese': [14, 0], 'sour cream': [14, 0], yogurt: [14, 0], 'greek yogurt': [14, 0], 'heavy cream': [10, 120],
  'yellow onion': [30, 0], 'red onion': [30, 0], shallots: [30, 0], garlic: [30, 0], potatoes: [30, 0], 'sweet potatoes': [14, 0], 'small potatoes': [21, 0], carrots: [21, 0], celery: [14, 0], 'bell peppers': [14, 240], tomatoes: [7, 0], lettuce: [7, 0],
  spinach: [5, 365], broccoli: [5, 365], mushrooms: [7, 0], zucchini: [5, 0], cucumbers: [6, 0], cabbage: [14, 0], lemon: [21, 0], lime: [21, 0], apples: [21, 0], oranges: [14, 0],
  bread: [14, 150], 'burger buns': [14, 150], 'hot dog buns': [14, 150], 'hoagie rolls': [7, 150], 'dinner rolls': [7, 150], bagels: [14, 150], 'english muffins': [14, 150],
  'potato chips': [60, 0], 'tortilla chips': [60, 0], 'hard taco shells': [180, 0], 'refrigerated biscuits': [14, 0],
  'turkey sausage': [2, 60], 'cottage cheese': [7, 0], blueberries: [7, 365], bananas: [5, 60], 'tater tots': [365, 365], 'pizza dough': [7, 60], croutons: [60, 0], 'refrigerated crescent rolls': [21, 0], 'cheese ravioli': [7, 60], 'cheese tortellini': [7, 60], bratwurst: [2, 60], provolone: [21, 180], 'american cheese': [28, 180], pickles: [90, 0], 'ranch dressing': [60, 0], baguette: [3, 90], 'deli bologna': [5, 60], 'stuffing mix': [180, 0], 'corned beef brisket': [7, 60], 'pie crust': [14, 60], 'flour tortillas': [90, 180], 'corn tortillas': [25, 0], 'peanut butter': [90, 0],
};
const KINDS = [
  [/^frozen/, [365, 365]],
  [/^canned|^smoked salmon|anchov/, [365, 0]],
  [/deli|salami|pepperoni|prosciutto|pancetta|hot dogs/, [5, 60]],
  [/berries/, [3, 365]],
  [/roast|tenderloin|ribs|chops|steak|lamb/, [4, 180]],
];
const AISLE = { meat: [2, 120], seafood: [2, 90], dairy: [7, 0], produce: [4, 0], bakery: [5, 90], canned: [365, 0], pantry: [180, 0] };
export function lifeOf(k) {
  if (LIFE[k]) return LIFE[k];
  const hit = KINDS.find((x) => x[0].test(k));
  if (hit) return hit[1];
  const p = (productOf(k) || {}).p;
  return AISLE[p && p.aisle] || AISLE.produce;
}
