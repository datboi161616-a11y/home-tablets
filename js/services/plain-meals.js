import { findPrice, isStaple, needOf } from './grocery-prices.js';
import { MORE_SIDES, MORE_BREAKFASTS, MORE_LUNCHES, MORE_DINNERS, MORE_FOOD } from './plain-more.js';

// Normal meals: a main and its sides, cooked the plain way. Mains and sides mix, so a short list makes hundreds of plates.
// Every amount is for 2 people. '1 lb potatoes; salt' is how an ingredient list is written here.

// name, minutes, ingredients, how to start it, how to finish it
export const SIDES = {
  mash: ['mashed potatoes', 25, '1 lb potatoes; 0.25 cup whole milk; 2 tbsp unsalted butter; salt',
    'Peel the potatoes and cut them in chunks. Boil in salted water for 15 minutes, until soft.', 'Drain the potatoes. Mash with ¼ cup of milk and 2 tbsp of butter, and salt to taste.'],
  baked: ['baked potatoes', 60, '1 lb potatoes; 2 tbsp unsalted butter; 0.25 cup sour cream; salt',
    'Heat the oven to 400°F. Poke the potatoes with a fork and bake for 55 minutes, until soft.', 'Split the potatoes and top with butter, sour cream and salt.'],
  roasted: ['roasted potatoes', 45, '1 lb potatoes; 2 tbsp olive oil; 0.5 tsp garlic powder; salt',
    'Heat the oven to 400°F. Cut the potatoes in chunks and toss with the oil, garlic powder and salt. Roast for 38 minutes, turning once.'],
  fries: ['fries', 25, '12 oz french fries; salt', 'Bake the fries on a sheet pan the way the bag says, about 20 minutes. Salt them.'],
  rice: ['rice', 22, '0.75 cup white rice; 1 tbsp unsalted butter; salt',
    'Put the rice in a pot with 1½ cups of water and a pinch of salt. Bring to a boil, cover, and cook on low for 18 minutes.', 'Stir the butter into the rice.'],
  noodles: ['buttered noodles', 15, '6 oz egg noodles; 2 tbsp unsalted butter; salt', 'Boil the noodles in salted water for 8 minutes, or as long as the bag says. Drain and stir in 2 tbsp of butter.'],
  mac: ['mac and cheese', 20, '6 oz elbow macaroni; 1 tbsp unsalted butter; 1 tbsp all-purpose flour; 0.75 cup whole milk; 4 oz cheddar; salt',
    'Boil the macaroni in salted water for 8 minutes. Drain.', 'Melt 1 tbsp of butter in the pot and stir in the flour, then ¾ cup of milk, until it thickens. Stir in 4 oz of cheddar and the macaroni.'],
  garlicbread: ['garlic bread', 12, '4 slice bread; 2 tbsp unsalted butter; 0.5 tsp garlic powder', 'Heat the oven to 400°F. Butter the bread, sprinkle on the garlic powder and bake for 8 minutes.'],
  rolls: ['dinner rolls', 8, '2 dinner rolls; 1 tbsp unsalted butter', 'Heat the oven to 400°F. Warm the rolls in it for 3 minutes. Serve with butter.'],
  greenbeans: ['green beans', 12, '0.5 lb green beans; 1 tbsp unsalted butter; salt', 'Trim the green beans. Boil in salted water for 6 minutes, drain, and toss with butter.'],
  broccoli: ['broccoli', 10, '0.75 lb broccoli; 1 tbsp unsalted butter; salt', 'Cut up the broccoli. Steam or boil for 5 minutes, drain, and toss with butter and salt.'],
  corn: ['corn', 8, '1.5 cup frozen corn; 1 tbsp unsalted butter; salt', 'Boil the corn for 4 minutes. Drain and stir in the butter and salt.'],
  peas: ['peas', 8, '1.5 cup frozen peas; 1 tbsp unsalted butter; salt', 'Boil the peas for 3 minutes. Drain and stir in the butter and salt.'],
  carrots: ['carrots', 15, '0.5 lb carrots; 1 tbsp unsalted butter; salt', 'Peel and slice the carrots. Boil for 9 minutes, drain, and toss with butter and salt.'],
  asparagus: ['asparagus', 12, '0.5 lb asparagus; 1 tbsp olive oil; salt', 'Snap the tough ends off the asparagus. Cook in a hot pan with the oil and salt for 6 minutes.'],
  salad: ['side salad', 8, '0.33 lettuce; 0.5 cucumbers; 2 tbsp ranch dressing', 'Chop the lettuce and cucumber. Top with the dressing.'],
  beans: ['refried beans', 6, '1 can refried beans (16 oz); 1 oz cheddar', 'Heat the beans in a small pot for 5 minutes and top with the cheese.'],
  chips: ['chips', 1, '2 oz potato chips', ''],
  tomatosoup: ['tomato soup', 15, '1 can tomato sauce (15 oz); 0.5 cup chicken broth; 0.25 cup heavy cream; 1 tbsp unsalted butter; salt',
    'Simmer the tomato sauce, broth and butter for 10 minutes. Stir in the cream and salt to taste.'],
  toast: ['toast', 4, '4 slice bread; 1 tbsp unsalted butter', 'Toast the bread and butter it.'],
  hashbrowns: ['hash browns', 14, '8 oz frozen hash browns; 1 tbsp vegetable oil; salt', 'Fry the hash browns in the oil for 12 minutes, turning once, until crisp. Salt them.'],
  muffin: ['English muffins', 4, '2 english muffins; 1 tbsp unsalted butter', 'Toast the English muffins and butter them.'],
};
const POTATO = ['mash', 'baked', 'roasted', 'fries'];
const STARCH = POTATO.concat(['rice', 'noodles', 'mac']);
const VEG = ['greenbeans', 'broccoli', 'corn', 'peas', 'carrots', 'asparagus', 'salad'];
const MILD = ['greenbeans', 'broccoli', 'corn', 'peas', 'carrots', 'salad'];

// name, what the week counts it as, minutes, ingredients, steps, side choices (one list per side)
export const DINNERS = {
  steak: ['Steak', 'steak', 15, '1 lb sirloin steak; 1 tbsp vegetable oil; 1 tbsp unsalted butter; salt; black pepper',
    ['Salt and pepper the steak. Cook in a hot pan with the oil for 4 minutes a side, or until it’s done the way you like.', 'Put 1 tbsp of butter on the steak and let it rest for 5 minutes.'], [POTATO, VEG]],
  porkchops: ['Pork chops', 'pork', 15, '1 lb pork chops; 1 tbsp vegetable oil; 0.5 tsp garlic powder; salt; black pepper',
    ['Season the pork chops with the garlic powder, salt and pepper. Cook in a hot pan with the oil for 5 minutes a side, to 145°F inside. Rest for 3 minutes.'], [STARCH, MILD]],
  breadedpork: ['Breaded pork chops', 'pork', 19, '1 lb pork chops; 0.5 cup breadcrumbs; 1 large egg; 0.25 cup vegetable oil; salt; black pepper',
    ['Salt and pepper the pork chops. Dip in the beaten egg, then the breadcrumbs. Fry in the oil for 5 minutes a side, to 145°F inside. Rest for 3 minutes.'], [['mash', 'roasted', 'mac', 'noodles'], MILD]],
  bakedchicken: ['Baked chicken', 'chicken', 30, '1 lb chicken breasts; 1 tbsp olive oil; 0.5 tsp garlic powder; 0.5 tsp paprika; salt; black pepper',
    ['Heat the oven to 400°F. Rub the chicken with the oil, garlic powder, paprika, salt and pepper. Bake for 23 minutes, to 165°F inside.'], [STARCH, MILD]],
  breadedchicken: ['Breaded chicken', 'chicken', 19, '1 lb chicken breasts; 0.5 cup breadcrumbs; 1 large egg; 0.25 cup vegetable oil; salt; black pepper',
    ['Slice the chicken breasts in half so they’re thin, and salt them. Dip in the beaten egg, then the breadcrumbs. Fry in the oil for 4 minutes a side, to 165°F inside.'], [['mash', 'fries', 'mac', 'noodles'], MILD]],
  meatloaf: ['Meatloaf', 'ground beef', 55, '1 lb ground beef; 0.33 cup breadcrumbs; 1 large egg; 0.25 cup whole milk; 0.5 tsp onion powder; 0.5 tsp garlic powder; salt; black pepper',
    ['Heat the oven to 400°F. Mix the beef, breadcrumbs, egg, ¼ cup of milk, onion powder, garlic powder, salt and pepper, shape it into a small loaf on a pan and bake for 40 minutes, to 160°F inside.', 'Let the meatloaf rest for 5 minutes, then slice.'], [['mash', 'baked', 'mac'], MILD]],
  hamburgersteak: ['Hamburger steak and gravy', 'ground beef', 20, '1 lb ground beef; 2 tbsp unsalted butter; 2 tbsp all-purpose flour; 1 cup beef broth; 0.5 tsp onion powder; salt; black pepper',
    ['Season the beef with the onion powder, salt and pepper and shape 2 patties. Cook for 5 minutes a side, to 160°F inside, and take them out.', 'Melt 2 tbsp of butter in the same pan, stir in the flour, then the broth. Simmer for 3 minutes and pour over the patties.'], [['mash', 'rice', 'noodles'], MILD]],
  hamsteak: ['Ham steak', 'ham', 10, '1 lb ham steak; 1 tbsp unsalted butter', ['Cook the ham in the butter for 3 minutes a side, until browned.'], [['mash', 'baked', 'roasted', 'mac'], MILD]],
  smokedsausage: ['Smoked sausage', 'sausage', 12, '14 oz smoked sausage; 1 tbsp vegetable oil', ['Slice the sausage and brown it in the oil for 8 minutes.'], [['mash', 'roasted', 'rice', 'mac'], MILD]],
  porkroast: ['Roast pork tenderloin', 'pork', 35, '1 lb pork tenderloin; 1 tbsp olive oil; 0.5 tsp garlic powder; salt; black pepper',
    ['Heat the oven to 400°F. Rub the pork with the oil, garlic powder, salt and pepper. Roast for 25 minutes, to 145°F inside.', 'Rest the pork for 5 minutes, then slice.'], [['mash', 'roasted', 'rice', 'noodles'], MILD]],
  salmon: ['Salmon', 'fish', 18, '0.75 lb salmon; 1 tbsp olive oil; 0.5 lemon; salt; black pepper',
    ['Heat the oven to 400°F. Rub the salmon with the oil, salt and pepper. Bake for 13 minutes, until it flakes. Squeeze the lemon over it.'], [['rice', 'mash', 'roasted'], VEG]],
  fish: ['Breaded fish', 'fish', 14, '0.75 lb tilapia; 0.5 cup breadcrumbs; 1 large egg; 0.25 cup vegetable oil; salt', ['Dip the fish in the beaten egg, then the breadcrumbs. Fry in the oil for 4 minutes a side, until it flakes. Salt it.'], [['fries', 'mash', 'rice', 'mac'], MILD]],
  shrimp: ['Garlic butter shrimp', 'fish', 10, '0.75 lb shrimp; 2 tbsp unsalted butter; 2 clove garlic; salt', ['Melt 2 tbsp of butter and cook the garlic for 30 seconds. Add the peeled shrimp and cook for 4 minutes, until pink.'], [['rice', 'noodles'], ['broccoli', 'greenbeans', 'asparagus', 'salad']]],
  potroast: ['Pot roast', 'beef', 210, '1.5 lb beef chuck roast; 1 lb potatoes; 0.25 lb carrots; 2 cup beef broth; 1 tbsp vegetable oil; 0.5 tsp onion powder; salt; black pepper',
    ['Heat the oven to 325°F. Salt and pepper the roast and brown it in the oil in a big pot.', 'Add the broth and onion powder, cover, and bake for 2 hours.', 'Add the potatoes and carrots in chunks, cover, and bake for 1 hour 15 minutes, until it falls apart.'], [['rolls']]],
  burgers: ['Cheeseburgers', 'ground beef', 15, '0.75 lb ground beef; 2 hamburger buns; 2 oz cheddar; 0.25 lettuce; salt; black pepper',
    ['Shape 2 patties, and salt and pepper them. Cook for 4 minutes a side, to 160°F inside. Put the cheese on for the last minute.', 'Toast the buns and put the burgers together with the lettuce.'], [['fries', 'chips', 'roasted', 'mac'], ['corn', 'salad', 'greenbeans']]],
  tacos: ['Ground beef tacos', 'ground beef', 20, '0.75 lb ground beef; 6 hard taco shells; 1.5 tbsp taco seasoning; 2 oz cheddar; 0.25 lettuce; 0.25 cup sour cream',
    ['Brown the beef for 8 minutes and drain. Stir in the taco seasoning and a splash of water.', 'Fill the taco shells with the beef, cheese, lettuce and sour cream.'], [['rice', 'beans', 'corn']]],
  chickentacos: ['Chicken tacos', 'chicken', 20, '0.75 lb chicken breasts; 6 flour tortillas; 1.5 tbsp taco seasoning; 1 tbsp vegetable oil; 2 oz cheddar; 0.25 lettuce; 0.25 cup sour cream',
    ['Cut the chicken small and toss with the taco seasoning. Cook in the oil for 8 minutes, to 165°F inside.', 'Fill the tortillas with the chicken, cheese, lettuce and sour cream.'], [['rice', 'beans', 'corn']]],
  quesadillas: ['Chicken quesadillas', 'chicken', 20, '0.5 lb chicken breasts; 4 flour tortillas; 4 oz cheddar; 1 tbsp vegetable oil; 0.25 cup sour cream; salt',
    ['Cut the chicken small, salt it, and cook in the oil for 7 minutes, to 165°F inside.', 'Fold the chicken and cheese into the tortillas. Cook in a dry pan for 2 minutes a side. Serve with sour cream.'], [['rice', 'beans', 'corn', 'salad']]],
  burritos: ['Beef and bean burritos', 'ground beef', 20, '0.5 lb ground beef; 1 can refried beans (16 oz); 4 flour tortillas; 1 tbsp taco seasoning; 3 oz cheddar; 0.25 cup sour cream',
    ['Brown the beef for 8 minutes and drain. Stir in the taco seasoning and beans until hot.', 'Roll it up in the tortillas with the cheese and sour cream.'], [['rice', 'corn', 'salad']]],
  nachos: ['Nachos', 'ground beef', 18, '0.5 lb ground beef; 6 oz tortilla chips; 1 tbsp taco seasoning; 4 oz cheddar; 0.25 cup sour cream', ['Heat the oven to 400°F. Brown the beef for 8 minutes and drain. Stir in the taco seasoning and a splash of water.', 'Spread the chips on a pan, top with the beef and cheese, and bake at 400°F for 5 minutes. Serve with sour cream.'], []],
  spaghetti: ['Spaghetti with meat sauce', 'ground beef', 25, '6 oz spaghetti; 0.5 lb ground beef; 0.75 cup no sugar added pasta sauce; 1 oz parmesan; salt',
    ['Brown the beef for 8 minutes and drain. Add the sauce and ¼ cup of water and simmer for 10 minutes.', 'Boil the spaghetti in salted water for 9 minutes. Drain, and top with the sauce and parmesan.'], [['garlicbread', 'salad', 'broccoli', 'greenbeans']]],
  meatballs: ['Spaghetti and meatballs', 'ground beef', 30, '6 oz spaghetti; 0.75 lb frozen meatballs; 1 cup no sugar added pasta sauce; 1 oz parmesan; salt',
    ['Simmer the meatballs in the sauce and a splash of water, covered, for 20 minutes, until hot through.', 'Boil the spaghetti in salted water for 9 minutes. Drain, and top with the meatballs and parmesan.'], [['garlicbread', 'salad', 'broccoli', 'greenbeans']]],
  ziti: ['Baked ziti', 'pasta', 40, '6 oz ziti; 0.75 cup no sugar added pasta sauce; 0.5 cup ricotta; 4 oz mozzarella; salt', ['Heat the oven to 400°F. Boil the ziti in salted water for 8 minutes and drain.', 'Stir in the sauce, ricotta and ¼ cup of water, put it in a baking dish, top with the mozzarella and bake for 20 minutes.'], [['garlicbread', 'salad', 'broccoli', 'greenbeans']]],
  alfredo: ['Chicken alfredo', 'chicken', 25, '8 oz fettuccine; 0.5 lb chicken breasts; 0.75 cup heavy cream; 2 tbsp unsalted butter; 2 oz parmesan; 1 clove garlic; salt; black pepper',
    ['Boil the pasta in salted water for 10 minutes and drain.', 'Cut the chicken small and cook in the butter with the garlic for 7 minutes, to 165°F inside.', 'Add the cream and parmesan and simmer for 3 minutes. Toss with the pasta.'], [['broccoli', 'garlicbread', 'salad', 'peas']]],
  noalfredo: ['Fettuccine alfredo', 'pasta', 20, '8 oz fettuccine; 0.75 cup heavy cream; 2 tbsp unsalted butter; 2 oz parmesan; 1 clove garlic; salt; black pepper',
    ['Boil the pasta in salted water for 10 minutes and drain.', 'Melt the butter with the garlic, add the cream and parmesan and simmer for 3 minutes. Toss with the pasta.'], [['broccoli', 'peas'], ['garlicbread']]],
  chili: ['Chili', 'ground beef', 45, '0.75 lb ground beef; 1 can kidney beans (15 oz); 1 can diced tomatoes (15 oz); 0.5 cup beef broth; 1 tbsp chili powder; 0.5 tsp cumin; 2 oz cheddar; salt',
    ['Brown the beef for 8 minutes and drain.', 'Add everything but the cheese and simmer for 30 minutes. Top with the cheese.'], [['rolls', 'baked']]],
  stew: ['Beef stew', 'beef', 120, '1 lb stew meat; 0.75 lb potatoes; 0.25 lb carrots; 3 cup beef broth; 2 tbsp all-purpose flour; 1 tbsp vegetable oil; 0.5 tsp onion powder; salt; black pepper',
    ['Toss the beef with the flour, salt and pepper and brown it in the oil.', 'Add the broth and onion powder, cover, and simmer for 1 hour.', 'Add the potatoes and carrots in chunks and simmer for 40 minutes, until everything is soft.'], [['rolls']]],
  chickensoup: ['Chicken noodle soup', 'chicken', 35, '0.75 lb chicken breasts; 4 oz egg noodles; 4 cup chicken broth; 0.33 lb carrots; 2 celery stalks; 1 tbsp unsalted butter; salt; black pepper',
    ['Slice the carrots and celery and cook in the butter for 5 minutes. Add the broth and chicken and simmer for 15 minutes, to 165°F inside.', 'Take out the chicken and shred it. Boil the noodles in the soup for 7 minutes, then put the chicken back.'], [['rolls', 'salad']]],
  potatosoup: ['Potato soup', 'soup', 35, '1.5 lb potatoes; 2 cup chicken broth; 1 cup whole milk; 4 slice bacon; 2 oz cheddar; 2 tbsp unsalted butter; salt; black pepper',
    ['Peel and cube the potatoes. Simmer in the broth for 15 minutes, until soft. Fry the bacon while they cook.', 'Mash about half the potatoes in the pot. Stir in the milk and butter until hot. Top with the bacon and cheese.'], [['rolls', 'salad']]],
  grilledcheese: ['Grilled cheese', 'cheese', 12, '4 slice bread; 4 oz cheddar; 2 tbsp unsalted butter', ['Butter the outside of the bread, put the cheese inside and cook on medium-low for 3 minutes a side.'], [['tomatosoup', 'fries']]],
  hotdogs: ['Hot dogs', 'hot dogs', 10, '4 hot dogs; 4 hot dog buns; 1 tbsp yellow mustard', ['Cook the hot dogs in a pan for 6 minutes, turning them. Serve in the buns with mustard.'], [['fries', 'chips', 'mac'], ['corn', 'salad', 'greenbeans']]],
  pizza: ['Pepperoni pizza', 'pizza', 25, '1 pizza dough; 0.5 cup no sugar added pasta sauce; 5 oz mozzarella; 2 oz pepperoni; 1 tbsp olive oil', ['Heat the oven to 475°F. Stretch the dough on an oiled pan.', 'Top with the sauce, cheese and pepperoni and bake for 13 minutes.'], [['salad']]],
  cheesesteaks: ['Philly cheesesteaks', 'steak', 20, '0.75 lb sirloin steak; 2 hoagie rolls; 3 oz provolone; 1 tbsp vegetable oil; salt; black pepper',
    ['Slice the steak as thin as you can. Cook in a hot pan with the oil, salt and pepper for 4 minutes.', 'Put the cheese on the steak until it melts, then fill the rolls.'], [['fries', 'chips', 'salad']]],
  meatballsubs: ['Meatball subs', 'ground beef', 24, '0.75 lb frozen meatballs; 2 hoagie rolls; 0.75 cup no sugar added pasta sauce; 3 oz mozzarella', ['Heat the oven to 400°F. Simmer the meatballs in the sauce and a splash of water, covered, for 20 minutes, until hot through.', 'Fill the rolls, top with the cheese and bake at 400°F for 3 minutes.'], [['fries', 'chips', 'salad']]],
  beefnoodles: ['Beef and noodles', 'ground beef', 25, '0.75 lb ground beef; 6 oz egg noodles; 1.5 cup beef broth; 2 tbsp all-purpose flour; 0.25 cup sour cream; 0.5 tsp onion powder; salt; black pepper',
    ['Boil the noodles in salted water for 8 minutes and drain.', 'Brown the beef for 8 minutes. Stir in the flour, onion powder, salt and pepper, then the broth, and simmer for 5 minutes. Stir in the sour cream and noodles.'], [MILD]],
  chickenrice: ['Chicken and rice', 'chicken', 35, '0.75 lb chicken breasts; 0.75 cup white rice; 1.75 cup chicken broth; 2 tbsp unsalted butter; 0.5 tsp garlic powder; salt; black pepper',
    ['Cut the chicken in chunks and season with the garlic powder, salt and pepper. Brown in the butter for 5 minutes.', 'Add the rice and broth, bring to a boil, cover, and cook on low for 20 minutes.'], [MILD]],
  sausagepasta: ['Sausage pasta', 'sausage', 25, '6 oz penne; 0.5 lb italian sausage; 0.75 cup no sugar added pasta sauce; 1 oz parmesan; salt', ['Brown the sausage for 8 minutes, breaking it up. Add the sauce and ¼ cup of water and simmer for 10 minutes.', 'Boil the penne in salted water for 10 minutes. Drain and stir into the sauce. Top with parmesan.'], [['garlicbread', 'salad', 'broccoli', 'greenbeans']]],
  macham: ['Mac and cheese with ham', 'ham', 25, '8 oz elbow macaroni; 0.5 lb ham; 2 tbsp unsalted butter; 2 tbsp all-purpose flour; 1.25 cup whole milk; 5 oz cheddar; salt',
    ['Boil the macaroni in salted water for 8 minutes and drain.', 'Melt the butter in the pot and stir in the flour, then the milk, until it thickens. Stir in the cheese, macaroni and diced ham until hot.'], [MILD]],
  shepherds: ['Shepherd’s pie', 'ground beef', 50, '0.75 lb ground beef; 1.25 lb potatoes; 0.75 cup frozen peas; 0.5 cup beef broth; 1 tbsp all-purpose flour; 0.25 cup whole milk; 2 tbsp unsalted butter; salt; black pepper',
    ['Peel and cube the potatoes. Boil for 15 minutes, drain, and mash with the milk and butter.', 'Brown the beef for 8 minutes and drain. Stir in the flour, then the broth and peas, and salt and pepper.', 'Put the beef in a baking dish, spread the potatoes on top and bake at 400°F for 20 minutes.'], [['rolls', 'salad']]],
  drumsticks: ['Baked chicken drumsticks', 'chicken', 50, '2 lb chicken drumsticks; 1 tbsp olive oil; 0.5 tsp garlic powder; 0.5 tsp paprika; salt; black pepper',
    ['Heat the oven to 400°F. Rub the drumsticks with the oil, garlic powder, paprika, salt and pepper. Bake for 42 minutes, turning once, to 165°F inside.'], [['mash', 'baked', 'mac', 'rice'], MILD]],
  chickensandwich: ['Crispy chicken sandwiches', 'chicken', 19, '0.75 lb chicken breasts; 2 hamburger buns; 0.5 cup breadcrumbs; 1 large egg; 0.25 cup vegetable oil; 2 tbsp mayonnaise; 0.12 lettuce; salt; black pepper',
    ['Slice the chicken breasts in half so they’re thin, and salt and pepper them. Dip in the beaten egg, then the breadcrumbs. Fry in the oil for 4 minutes a side, to 165°F inside.', 'Toast the buns, spread on the mayo, and stack on the chicken and lettuce.'], [['fries', 'chips', 'mac']]],
  sloppyjoes: ['Sloppy joes', 'ground beef', 20, '0.75 lb ground beef; 2 hamburger buns; 1 can tomato sauce (8 oz); 1 tbsp yellow mustard; 0.5 tsp onion powder; 0.5 tsp garlic powder; salt; black pepper',
    ['Brown the beef for 8 minutes and drain. Stir in the tomato sauce, mustard, onion powder, garlic powder, salt and pepper and simmer for 8 minutes, until thick.', 'Toast the buns and fill them with the beef.'], [['fries', 'chips', 'mac'], ['corn', 'salad', 'greenbeans']]],
  pattymelts: ['Patty melts', 'ground beef', 20, '0.75 lb ground beef; 4 slice bread; 3 oz cheddar; 2 tbsp unsalted butter; salt; black pepper',
    ['Shape 2 thin patties, and salt and pepper them. Cook for 4 minutes a side, to 160°F inside.', 'Butter the outside of the bread and put the patties and cheese inside. Cook on medium-low for 3 minutes a side.'], [['fries', 'chips', 'salad']]],
  brinner: ['Bacon and eggs', 'eggs', 18, '6 slice bacon; 4 large eggs; 1 tbsp unsalted butter; salt', ['Fry the bacon for 8 minutes, until crisp.', 'Cook the eggs in the butter the way you like them.'], [['hashbrowns', 'roasted'], ['toast']]],
  pancakedinner: ['Pancakes and sausage', 'eggs', 25, '1 cup all-purpose flour; 2 tsp baking powder; 0.75 cup whole milk; 1 large egg; 2 tbsp unsalted butter; 0.5 lb breakfast sausage; salt',
    ['Cook the sausage for 12 minutes, to 160°F inside.', 'Mix the flour, baking powder, milk, egg, a pinch of salt and half the butter, melted. Cook the pancakes for 2 minutes a side. Top with the rest of the butter.'], []],
};
const EGG_SIDES = [['toast', 'hashbrowns', 'muffin']];
export const BREAKFASTS = {
  baconeggs: ['Bacon and eggs', 'eggs', 15, '4 slice bacon; 4 large eggs; 1 tbsp unsalted butter; salt', ['Fry the bacon for 8 minutes, until crisp.', 'Cook the eggs in the butter the way you like them.'], EGG_SIDES],
  sausageeggs: ['Sausage and eggs', 'eggs', 15, '0.5 lb breakfast sausage; 4 large eggs; 1 tbsp unsalted butter; salt', ['Cook the sausage for 12 minutes, to 160°F inside.', 'Cook the eggs in the butter the way you like them.'], EGG_SIDES],
  hameggs: ['Ham and eggs', 'eggs', 12, '0.33 lb ham; 4 large eggs; 1 tbsp unsalted butter; salt', ['Brown the ham in the butter for 4 minutes.', 'Cook the eggs in the same pan the way you like them.'], EGG_SIDES],
  scrambled: ['Scrambled eggs', 'eggs', 8, '5 large eggs; 2 tbsp whole milk; 1 tbsp unsalted butter; salt', ['Beat the eggs with the milk and salt. Cook slowly in the butter, stirring, for 4 minutes.'], EGG_SIDES],
  bacontoast: ['Bacon, egg and cheese sandwiches', 'sandwich', 15, '4 slice bacon; 2 large eggs; 2 english muffins; 2 oz cheddar; 1 tbsp unsalted butter', ['Fry the bacon for 8 minutes, until crisp.', 'Fry the eggs in the butter. Stack the eggs, cheese and bacon on toasted English muffins.'], []],
  sausagesandwich: ['Sausage, egg and cheese sandwiches', 'sandwich', 18, '0.5 lb breakfast sausage; 2 large eggs; 2 english muffins; 2 oz cheddar; 1 tbsp unsalted butter', ['Shape the sausage into 2 patties and cook for 12 minutes, to 160°F inside.', 'Fry the eggs in the butter. Stack the eggs, cheese and sausage on toasted English muffins.'], []],
  hambagel: ['Ham, egg and cheese bagels', 'sandwich', 12, '0.25 lb ham; 2 large eggs; 2 bagels; 2 oz cheddar; 1 tbsp unsalted butter', ['Warm the ham and fry the eggs in the butter for 4 minutes.', 'Stack the ham, eggs and cheese on toasted bagels.'], []],
  burrito: ['Breakfast burritos', 'burrito', 18, '0.33 lb breakfast sausage; 4 large eggs; 2 flour tortillas; 2 oz cheddar; salt', ['Brown the sausage for 8 minutes. Add the beaten eggs and stir until cooked.', 'Roll up in the tortillas with the cheese.'], []],
  pancakes: ['Pancakes', 'pancakes', 20, '1 cup all-purpose flour; 2 tsp baking powder; 0.75 cup whole milk; 1 large egg; 3 tbsp unsalted butter; salt', ['Mix the flour, baking powder, milk, egg, a pinch of salt and 2 tbsp of the butter, melted.', 'Cook on a buttered pan for 2 minutes a side. Top with the rest of the butter.'], [['bacon', 'sausage']]],
  frenchtoast: ['French toast', 'french toast', 15, '4 slice bread; 2 large eggs; 0.33 cup whole milk; 0.5 tsp cinnamon; 2 tbsp unsalted butter', ['Beat the eggs, milk and cinnamon. Soak the bread in it.', 'Cook in the butter for 3 minutes a side.'], [['bacon', 'sausage']]],
  oatmeal: ['Oatmeal with peanut butter', 'oatmeal', 8, '1 cup oats; 2 cup whole milk; 4 tbsp peanut butter; salt', ['Simmer the oats in the milk with a pinch of salt for 5 minutes, stirring.', 'Stir in the peanut butter.'], []],
  oatmealberry: ['Oatmeal with strawberries', 'oatmeal', 8, '1 cup oats; 2 cup whole milk; 0.25 lb strawberries; 1 tbsp unsalted butter; salt', ['Simmer the oats in the milk with a pinch of salt for 5 minutes, stirring.', 'Stir in the butter and top with sliced strawberries.'], []],
  bagel: ['Bagels with cream cheese', 'bagel', 5, '2 bagels; 3 oz cream cheese', ['Toast the bagels and spread on the cream cheese.'], [['bacon', 'sausage']]],
  pbtoast: ['Peanut butter toast', 'toast', 5, '4 slice bread; 4 tbsp peanut butter; 2 cup whole milk', ['Toast the bread and spread on the peanut butter. Serve with a glass of milk.'], []],
  biscuits: ['Biscuits and gravy', 'biscuits', 25, '0.5 can refrigerated biscuits; 0.5 lb breakfast sausage; 2 tbsp all-purpose flour; 1.5 cup whole milk; salt; black pepper', ['Bake the biscuits the way the can says, about 14 minutes.', 'Brown the sausage for 8 minutes. Stir in the flour, then the milk, and simmer for 4 minutes until thick. Add pepper and pour over the biscuits.'], []],
  eggquesadilla: ['Egg and cheese quesadillas', 'quesadilla', 12, '4 large eggs; 2 flour tortillas; 3 oz cheddar; 1 tbsp unsalted butter; salt', ['Scramble the eggs in the butter.', 'Fold the eggs and cheese into the tortillas and cook for 2 minutes a side.'], []],
};
SIDES.bacon = ['bacon', 10, '4 slice bacon', 'Fry the bacon for 8 minutes, until crisp.'];
SIDES.sausage = ['sausage', 13, '0.5 lb breakfast sausage', 'Cook the sausage for 12 minutes, to 160°F inside.'];
const LUNCH_SIDE = [['chips', 'salad', 'fries']];
export const LUNCHES = {
  turkey: ['Turkey and cheese sandwiches', 'turkey', 5, '6 oz deli turkey; 4 slice bread; 2 oz provolone; 0.12 lettuce; 1 tbsp mayonnaise', ['Spread the mayo on the bread and stack on the turkey, cheese and lettuce.'], LUNCH_SIDE],
  ham: ['Ham and cheese sandwiches', 'ham', 5, '6 oz ham; 4 slice bread; 2 oz provolone; 0.12 lettuce; 1 tbsp yellow mustard', ['Spread the mustard on the bread and stack on the ham, cheese and lettuce.'], LUNCH_SIDE],
  hamhot: ['Hot ham and cheese', 'ham', 12, '6 oz ham; 4 slice bread; 3 oz cheddar; 2 tbsp unsalted butter', ['Butter the outside of the bread and put the ham and cheese inside. Cook on medium-low for 4 minutes a side.'], LUNCH_SIDE],
  blt: ['BLTs', 'bacon', 12, '8 slice bacon; 4 slice bread; 4 slice tomatoes; 0.12 lettuce; 2 tbsp mayonnaise', ['Fry the bacon for 8 minutes, until crisp.', 'Toast the bread, spread on the mayo, and stack on the bacon, lettuce and tomato.'], LUNCH_SIDE],
  tuna: ['Tuna sandwiches', 'fish', 8, '2 can canned tuna (5 oz); 4 slice bread; 3 tbsp mayonnaise; 0.12 lettuce; salt; black pepper', ['Drain the tuna and mix with the mayo, salt and pepper.', 'Put it on the bread with the lettuce.'], LUNCH_SIDE],
  eggsalad: ['Egg salad sandwiches', 'eggs', 18, '4 large eggs; 4 slice bread; 3 tbsp mayonnaise; 1 tsp yellow mustard; salt', ['Boil the eggs for 11 minutes, cool under cold water, and peel.', 'Mash with the mayo, mustard and salt and put it on the bread.'], LUNCH_SIDE],
  turkeywrap: ['Turkey wraps', 'turkey', 6, '6 oz deli turkey; 2 flour tortillas; 2 oz cheddar; 0.25 lettuce; 2 tbsp ranch dressing', ['Lay the turkey, cheese and lettuce on the tortillas, add the ranch, and roll up.'], [['chips', 'fries']]],
  gc: ['Grilled cheese', 'cheese', 12, '4 slice bread; 4 oz cheddar; 2 tbsp unsalted butter', ['Butter the outside of the bread, put the cheese inside and cook on medium-low for 3 minutes a side.'], [['tomatosoup', 'chips', 'salad']]],
  cheesequesadilla: ['Cheese quesadillas', 'cheese', 10, '4 flour tortillas; 5 oz cheddar; 0.25 cup sour cream', ['Fold the cheese into the tortillas and cook in a dry pan for 2 minutes a side. Serve with sour cream.'], [['beans', 'corn', 'salad']]],
  beanburrito: ['Bean and cheese burritos', 'beans', 10, '1 can refried beans (16 oz); 4 flour tortillas; 3 oz cheddar; 0.25 cup sour cream', ['Heat the beans in a small pot for 4 minutes.', 'Roll up the beans, cheese and sour cream in the tortillas.'], [['corn', 'salad']]],
  hotdog: ['Hot dogs', 'hot dogs', 10, '4 hot dogs; 4 hot dog buns; 1 tbsp yellow mustard', ['Cook the hot dogs in a pan for 6 minutes, turning them. Serve in the buns with mustard.'], [['chips', 'fries']]],
  macaroni: ['Mac and cheese', 'pasta', 20, '8 oz elbow macaroni; 2 tbsp unsalted butter; 2 tbsp all-purpose flour; 1.25 cup whole milk; 5 oz cheddar; salt', ['Boil the macaroni in salted water for 8 minutes and drain.', 'Melt the butter in the pot and stir in the flour, then the milk, until it thickens. Stir in the cheese and macaroni.'], [['broccoli', 'peas', 'greenbeans']]],
  loadedpotato: ['Loaded baked potatoes', 'potato', 60, '1.5 lb potatoes; 4 slice bacon; 3 oz cheddar; 0.25 cup sour cream; 2 tbsp unsalted butter; salt', ['Heat the oven to 400°F. Poke the potatoes with a fork and bake for 55 minutes, until soft.', 'Fry the bacon for 8 minutes. Split the potatoes and top with the butter, cheese, bacon and sour cream.'], [['broccoli', 'salad']]],
  soup: ['Chicken noodle soup', 'chicken', 35, '0.5 lb chicken breasts; 3 oz egg noodles; 4 cup chicken broth; 0.25 lb carrots; 2 celery stalks; salt; black pepper', ['Slice the carrots and celery. Simmer in the broth with the chicken for 15 minutes, to 165°F inside.', 'Take out the chicken and shred it. Boil the noodles in the soup for 7 minutes, then put the chicken back.'], [['rolls']]],
  chefsalad: ['Chef salad', 'salad', 12, '0.5 lettuce; 4 oz ham; 4 oz deli turkey; 2 large eggs; 2 oz cheddar; 0.5 cucumbers; 4 tbsp ranch dressing', ['Boil the eggs for 11 minutes, cool under cold water, and peel.', 'Chop everything and toss with the dressing.'], [['rolls']]],
  minipizzas: ['English muffin pizzas', 'pizza', 12, '4 english muffins; 0.5 cup no sugar added pasta sauce; 4 oz mozzarella; 1 oz pepperoni', ['Split the English muffins and top with the sauce, cheese and pepperoni. Bake at 425°F for 8 minutes.'], [['salad']]],
  butternoodles: ['Buttered noodles with parmesan', 'pasta', 12, '8 oz spaghetti; 3 tbsp unsalted butter; 2 oz parmesan; salt; black pepper', ['Boil the spaghetti in salted water for 9 minutes and drain.', 'Toss with the butter, parmesan and pepper.'], [['peas', 'broccoli', 'salad']]],
};

// Calories, protein, sugar and fructose (free fructose plus half the table sugar) in 100 g, from USDA's food tables
export const FOOD = {
  'sirloin steak': [201, 20.3, 0, 0], 'pork chops': [170, 20.7, 0, 0], 'pork tenderloin': [120, 20.6, 0, 0], 'chicken breasts': [120, 22.5, 0, 0], 'chicken drumsticks': [113, 12.6, 0, 0], 'ground beef': [254, 17.2, 0, 0], 'beef chuck roast': [230, 18.6, 0, 0],
  'stew meat': [150, 21, 0, 0], ham: [145, 18, 1, 0.5], 'ham steak': [122, 19.5, 1, 0.5], bacon: [417, 12.6, 1, 0.5], 'breakfast sausage': [288, 15, 1, 0.5], 'italian sausage': [320, 14.3, 0.5, 0.25], 'smoked sausage': [320, 12, 2, 0.8],
  'deli turkey': [106, 15, 3.5, 1.5], pepperoni: [504, 19, 0.5, 0.2], 'hot dogs': [305, 11, 1.5, 0.6], 'frozen meatballs': [286, 14, 2, 0.8], salmon: [208, 20.4, 0, 0], tilapia: [96, 20, 0, 0], shrimp: [85, 20, 0, 0], 'canned tuna': [116, 25, 0, 0],
  'large egg': [143, 12.6, 0.4, 0], 'whole milk': [61, 3.2, 5, 0], 'unsalted butter': [717, 0.9, 0.1, 0], cheddar: [403, 23, 0.5, 0], provolone: [351, 25.6, 0.6, 0], mozzarella: [299, 22, 1, 0], parmesan: [420, 29, 1, 0], ricotta: [150, 7.5, 0.3, 0],
  'sour cream': [198, 2.4, 3.4, 0], 'heavy cream': [340, 2.8, 2.9, 0], 'cream cheese': [350, 6.2, 3.8, 0], potatoes: [77, 2, 0.8, 0.4], 'french fries': [150, 2.2, 0.3, 0.2], 'frozen hash browns': [82, 2, 0.3, 0.2],
  'green beans': [31, 1.8, 3.3, 1.6], broccoli: [34, 2.8, 1.7, 0.8], 'frozen corn': [88, 3, 2.5, 1.2], 'frozen peas': [77, 5.2, 5, 2.4], carrots: [41, 0.9, 4.7, 2.4], asparagus: [20, 2.2, 1.9, 1.1], lettuce: [14, 0.9, 2, 1.03], cucumbers: [15, 0.7, 1.7, 0.9],
  'celery stalks': [14, 0.7, 1.3, 0.4], tomatoes: [18, 0.9, 2.6, 1.4], strawberries: [32, 0.7, 4.9, 2.7], garlic: [149, 6.4, 1, 0.5], lemon: [29, 1.1, 2.5, 0.8], 'white rice': [365, 7.1, 0.1, 0], 'egg noodles': [384, 14, 1.9, 0.4],
  'elbow macaroni': [371, 13, 2.7, 0.5], spaghetti: [371, 13, 2.7, 0.5], ziti: [371, 13, 2.7, 0.5], penne: [371, 13, 2.7, 0.5], fettuccine: [371, 13, 2.7, 0.5], oats: [379, 13.2, 1, 0.4], 'all-purpose flour': [364, 10.3, 0.3, 0.1], breadcrumbs: [395, 13.4, 6.2, 2.8],
  bread: [266, 8.9, 5.7, 2.6], 'hamburger buns': [279, 9.8, 6.5, 3], 'hot dog buns': [279, 9.8, 6.5, 3], 'hoagie rolls': [279, 9.8, 5, 2.3], 'dinner rolls': [310, 10.9, 5.6, 2.6], 'english muffins': [227, 8.9, 3.5, 0.7], bagels: [264, 10.6, 5.3, 2.5],
  'flour tortillas': [306, 8.2, 3.7, 0.6], 'hard taco shells': [476, 6.9, 1.3, 0.5], 'tortilla chips': [489, 7, 1, 0.4], 'potato chips': [536, 7, 0.4, 0.2], 'pizza dough': [260, 8, 3.5, 1.5], 'refrigerated biscuits': [310, 6, 7.4, 3.7],
  'no sugar added pasta sauce': [50, 1.4, 5.5, 2.8], 'tomato sauce': [24, 1.2, 3.6, 1.8], 'diced tomatoes': [21, 0.9, 2.6, 1.4], 'kidney beans': [81, 5.2, 2.2, 1.15], 'refried beans': [90, 5, 0.6, 0.2], 'chicken broth': [6, 0.6, 0.2, 0.1], 'beef broth': [7, 1.1, 0.1, 0],
  mayonnaise: [680, 1, 0.6, 0.3], 'ranch dressing': [430, 1.3, 4.7, 2.2], 'yellow mustard': [60, 3.7, 0.9, 0.4], 'peanut butter': [598, 22, 10.5, 5],
};
const OIL_TBSP = 119;

const LINE = /^([\d.]+) (?:(lb|oz|cup|tbsp|tsp|can|slice|clove) )?(.+)$/;
const lines = {};
const lineOf = (text) => Object.assign({}, lines[text] || (lines[text] = readLine(text)));
function readLine(text) {
  const m = LINE.exec(text);
  const item = m ? m[3] : text;
  const p = findPrice(item);
  return { q: m ? +m[1] : null, u: (m && m[2]) || '', item, aisle: isStaple({ item }) || !p ? 'spices' : p.aisle };
}
// The same thing in the main and a side is one line
function linesOf(texts) {
  const out = [];
  texts.forEach((t) => t.split('; ').forEach((x) => {
    const line = lineOf(x);
    const same = out.find((y) => y.item === line.item && y.u === line.u);
    if (same) { if (line.q != null) same.q = Math.round((same.q + line.q) * 100) / 100; } else out.push(line);
  }));
  return out;
}
const pounds = {};
const lbOf = (i) => { const k = `${i.q}|${i.u}|${i.item}`; return k in pounds ? pounds[k] : (pounds[k] = needOf(i).lb); };
const tenth = (x) => Math.round(x * 10) / 10;
function nutrition(lines) {
  const sum = [0, 0, 0, 0];
  lines.forEach((i) => {
    if (i.u && /oil$/.test(i.item)) { sum[0] += OIL_TBSP * i.q * (i.u === 'cup' ? 4 : 1); return; } // a quarter of frying oil soaks in
    const food = FOOD[i.item.replace(/ \([^)]*\)/, '').replace(/eggs$/, 'egg')];
    if (food) food.forEach((x, n) => { sum[n] += (x * lbOf(i) * 453.6) / 100; });
  });
  return { cal: Math.round(sum[0] / 2), protein: tenth(sum[1] / 2), sugar: tenth(sum[2] / 2), fructose: tenth(sum[3] / 2), sweet: false };
}

Object.assign(SIDES, MORE_SIDES);
Object.assign(BREAKFASTS, MORE_BREAKFASTS);
Object.assign(LUNCHES, MORE_LUNCHES);
Object.assign(DINNERS, MORE_DINNERS);
Object.assign(FOOD, MORE_FOOD);
const MEALS = { breakfast: BREAKFASTS, lunch: LUNCHES, dinner: DINNERS };
const SHORT = { breakfast: 'b', lunch: 'l', dinner: 'd' };
// Slow to cook, so eggs and pancakes don't go cold waiting for them
const FIRST = ['bacon', 'sausage', 'hash browns'];
// Resting and putting together wait until the sides are on
const LATE = /^(Let the|Rest the|Slice the|Toast the|Fill the|Shred the|Stack)/;
const made = {};
const byMeal = {};
function build(meal, id, parts) {
  const [name, main, mins, food, how] = MEALS[meal][parts[0]];
  const sides = parts.slice(1).map((s) => SIDES[s]);
  const ingredients = linesOf([food].concat(sides.map((s) => s[2])));
  // The slowest thing goes first, and what's quick to finish comes last
  const late = how.length > 1 && LATE.test(how[how.length - 1]) ? how.slice(-1) : [];
  const jobs = [{ m: mins, s: how.slice(0, how.length - late.length) }].concat(sides.map((s) => ({ m: s[1], k: s[0], s: s[3] ? [s[3]] : [] }))).sort((a, b) => (mins <= 30 ? FIRST.includes(b.k) - FIRST.includes(a.k) : 0) || b.m - a.m);
  const steps = [].concat(...jobs.map((j) => j.s), late, sides.map((s) => s[4]).filter(Boolean));
  const all = Math.max(...jobs.map((j) => j.m));
  return {
    id, title: [name].concat(sides.map((s) => s[0])).join(', '), blurb: '', type: meal, table: meal === 'dinner' ? 'american' : meal, serves: 2, prep: 0, cook: all, tags: all <= 30 ? ['quick'] : [],
    ingredients, steps: steps.map((text) => ({ text })), nu: nutrition(ingredients), plain: true, main, name, sides: sides.map((s) => s[0]), parts,
  };
}
function all(meal) {
  if (!byMeal[meal]) {
    byMeal[meal] = [];
    Object.keys(MEALS[meal]).forEach((key) => {
      MEALS[meal][key][5].reduce((sets, list) => [].concat(...sets.map((s) => list.map((x) => s.concat(x)))), [[key]]).forEach((parts) => {
        const id = `plain:${SHORT[meal]}.${parts.join('.')}`;
        byMeal[meal].push(made[id] = build(meal, id, parts));
      });
    });
  }
  return byMeal[meal];
}
export const plainMeals = (meal) => all(meal);
export function plainRecipe(id) {
  const m = /^plain:([bld])\./.exec(String(id));
  if (!m) return null;
  all(Object.keys(SHORT).find((k) => SHORT[k] === m[1]));
  return made[id] || null;
}
// What lists and cards show
export const plainEntry = (r) => ({ id: r.id, t: r.title, c: 'web', ty: r.type, m: r.cook, g: r.tags, nu: r.nu, b: '', s: r.serves, img: '', alt: '', site: '', table: r.table, main: r.main, name: r.name, sides: r.sides, parts: r.parts });
let entries = null;
export function plainEntries() {
  if (!entries) entries = [].concat(...Object.keys(MEALS).map(all)).map(plainEntry);
  return entries;
}
