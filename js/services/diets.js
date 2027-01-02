// The Recipes tab and the budget planner share these, so "low fructose" means the same thing in both.
// Plain meals come with their real fructose. For recipe sites it's never more than total sugar. The ingredient check is there because some sites' numbers are wrong.
export const DIETS = [
  ['lowfructose', 'Low fructose', (r) => !!r.nu && (r.nu.fructose != null ? r.nu.fructose < 5 : r.nu.sugar != null && r.nu.sugar < 5 && r.nu.sweet === false)],
  ['gain', 'Weight gain', (r) => !!r.nu && r.nu.cal >= 600 && r.nu.protein >= 25],
  ['loss', 'Weight loss', (r) => !!r.nu && r.nu.cal <= 450 && r.nu.protein >= 20],
];
// Gaining and losing can't both be on.
export const flipDiet = (on, id) => (on.indexOf(id) >= 0 ? on.filter((d) => d !== id)
  : on.filter((d) => !(id === 'gain' && d === 'loss') && !(id === 'loss' && d === 'gain')).concat(id));
