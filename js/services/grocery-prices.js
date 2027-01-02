// Aldi US prices and pack sizes, December 2026: seen on aldi.us or from published price lists. Where Aldi's price wasn't
// published (fresh herbs, ricotta, buttermilk, eggplant, cod...) it is a typical US store's. Stores differ by a few cents.
const T = [
  'meat',
  ['turkey sausage|turkey breakfast sausage', 3.49, 1, 'lb', 0.1, 0.5, 'turkey sausage', 'pack'],
  ['cubed? steaks?', 7.49, 1, 'lb', 0.3, 0, 'cubed steak'],
  ['deli roast beef|sliced roast beef|roast beef', 3.45, 6, 'oz', 0.06, 0, 'deli roast beef'],
  ['deli bologna|bologna', 2.99, 12, 'oz', 0.06, 0, 'deli bologna'],
  ['bratwursts?|brats', 3.89, 19, 'oz', 0.2375, 0, 'bratwurst', 'pack'],
  ['frozen chicken nuggets|chicken nuggets', 5.89, 29, 'oz', 0.04, 0, 'frozen chicken nuggets', 'bag'],
  ['corned beef|corned beef brisket', 5.49, 1, 'lb', 3, 0, 'corned beef brisket'],
  ['chicken breasts?|chicken breast fillets?|chicken tenders|chicken tenderloins?|chicken cutlets?', 3.29, 1, 'lb', 0.5, 0.3, 'chicken breasts'],
  ['chicken thighs?|boneless skinless chicken thighs?', 3.59, 1, 'lb', 0.3, 0.3, 'chicken thighs'],
  ['bone-in(?: skin-on)? chicken thighs?|bone in chicken thighs?|skin-on chicken thighs?', 1.55, 1, 'lb', 0.4, 0, 'bone-in chicken thighs'],
  ['chicken drumsticks?|drumsticks?|chicken legs?|chicken leg quarters?', 1.79, 1, 'lb', 0.3, 0, 'chicken drumsticks'],
  ['chicken wings?|wings', 2.49, 1, 'lb', 0.1, 0, 'chicken wings'],
  ['whole chicken|chicken \\(whole\\)', 1.79, 1, 'lb', 4.5, 0, 'whole chicken'],
  ['ground chicken', 4.49, 1, 'lb', 1, 0.5],
  ['chicken', 3.29, 1, 'lb', 0.5, 0.3, 'chicken'],
  ['rotisserie chicken', 7.99, 1, 'each', 2.5, 0.3],
  ['cooked chicken|shredded chicken|leftover chicken', 5.99, 1, 'lb', 0.5, 0.3, 'cooked chicken'],
  ['ground beef|lean ground beef|beef mince|minced beef|ground chuck', 4.99, 1, 'lb', 1, 0.5, 'ground beef'],
  ['steaks?|sirloin|sirloin steak|strip steak|new york strip', 9.99, 1, 'lb', 0.6, 0.4, 'steak'],
  ['flank steak|skirt steak|flat iron steak', 10.99, 1, 'lb', 1.5, 0.4, 'flank steak'],
  ['ribeye|rib-eye|prime rib|rib roast|filet mignon|beef tenderloin', 12.99, 1, 'lb', 0.75, 0, '*'],
  ['beef chuck|chuck roast|stew meat|beef stew meat|pot roast|beef roast|chuck', 7.89, 1, 'lb', 3, 0.4, 'beef chuck roast'],
  ['brisket|short ribs|beef short ribs', 7.99, 1, 'lb', 1, 0, '*'],
  ['beef', 6.99, 1, 'lb', 1, 0.4, 'beef'],
  ['ground turkey', 3.65, 1, 'lb', 1, 0.5],
  ['turkey breast|turkey', 4.03, 1, 'lb', 1, 0.3, 'turkey breast'],
  ['deli turkey|sliced turkey', 3.75, 9, 'oz', 0.06],
  ['pork chops?|pork steaks?|pork steaks? or chops?|pork cutlets?', 3.39, 1, 'lb', 0.45, 0, 'pork chops'],
  ['pork tenderloin', 3.79, 1, 'lb', 1.25],
  ['pork shoulder|pork butt|boston butt|pork roast|pork loin', 2.39, 1, 'lb', 3, 0, '*'],
  ['ground pork', 3.65, 1, 'lb', 1, 0.5],
  ['pork ribs|baby back ribs|spare ribs|ribs', 4.39, 1, 'lb', 3, 0, 'pork ribs'],
  ['pork', 3.39, 1, 'lb', 1, 0.4, 'pork'],
  ['bacon|bacon slices|bacon strips', 5.8, 1, 'lb', 0.0625, 0.3, 'bacon', 'pack'],
  ['ham|cooked ham|diced ham|ham steak', 2.19, 1, 'lb', 0.06, 0.33, 'ham'],
  ['sausages?|sausage links?|breakfast sausage|pork sausage|italian sausage', 2.89, 1, 'lb', 0.25, 0.5, 'sausage', 'pack'],
  ['andouille|andouille sausage|kielbasa|smoked sausage|polish sausage', 2.99, 14, 'oz', 0.5, 0.3, 'smoked sausage', 'pack'],
  ['chorizo', 5.49, 1, 'lb', 0.25, 0.5, 'chorizo', 'pack'],
  ['pepperoni', 7.99, 1, 'lb', 0.005, 0.25, 'pepperoni'],
  ['salami|deli ham', 5.99, 12, 'oz', 0.03, 0, '*'],
  ['prosciutto', 4.0, 4, 'oz', 0.03],
  ['pancetta', 13.99, 1, 'lb', 0.03, 0.33],
  ['hot dogs?|frankfurters?', 4.95, 15, 'oz', 0.1, 0, 'hot dogs', 'pack'],
  ['lamb|lamb chops?|ground lamb|leg of lamb', 9.99, 1, 'lb', 0.3, 0.5, 'lamb'],
  ['meatballs|frozen meatballs', 6.99, 2, 'lb', 0.06, 0, 'frozen meatballs', 'pack'],
  'seafood',
  ['frozen fish sticks|fish sticks', 4.49, 24, 'oz', 0.06, 0, 'frozen fish sticks', 'box'],
  ['frozen popcorn shrimp|popcorn shrimp', 5.99, 18, 'oz', 0.02, 0, 'frozen popcorn shrimp', 'box'],
  ['salmon|salmon fillets?', 9.99, 1, 'lb', 0.4, 0.4, 'salmon'],
  ['smoked salmon', 17.99, 1, 'lb', 0.06],
  ['shrimp|prawns?|jumbo shrimp|large shrimp', 9.49, 1, 'lb', 0.04, 0.4, 'shrimp'],
  ['tilapia|swai|pollock', 6.79, 1, 'lb', 0.35, 0, 'tilapia'],
  ['cod|cod fillets?|white fish|whitefish|haddock|halibut|mahi mahi|fish fillets?|fish', 9.99, 1, 'lb', 0.4, 0, 'white fish fillets'],
  ['tuna|canned tuna|tuna in water|tuna in oil', 0.99, 5, 'oz', 0.3125, 0.5, 'canned tuna', 'can'],
  ['tuna steaks?|ahi tuna', 12.99, 1, 'lb', 0.4, 0, 'tuna steak'],
  ['canned salmon', 3.99, 14.75, 'oz', 0.9, 0, 'canned salmon', 'can'],
  ['crab|crab meat|lump crab', 15.99, 1, 'lb', 0.5, 0.5, 'crab meat'],
  ['lobster|lobster tails?|lobster meat', 24.99, 1, 'lb', 0.3, 0.5, 'lobster'],
  ['scallops?|sea scallops', 19.99, 1, 'lb', 0.06, 0, 'scallops'],
  ['mussels|clams', 6.99, 1, 'lb', 0.05, 0, '*'],
  ['anchov(?:y|ies)|anchovy fillets', 2.99, 2, 'oz', 0.01, 0, 'anchovies', 'tin'],
  'dairy',
  ['frozen mozzarella sticks|mozzarella sticks', 3.29, 11, 'oz', 0.06, 0, 'frozen mozzarella sticks', 'box'],
  ['eggs?|large eggs?|egg whites?|egg yolks?|whole eggs?', 1.96, 12, 'each', 0.11, 0.53, 'large eggs', 'dozen'],
  ['milk|whole milk|2% milk|skim milk|low-fat milk', 2.05, 0.5, 'gal', 0, 0.54, 'whole milk'],
  ['evaporated milk|sweetened condensed milk|condensed milk', 1.05, 12, 'oz', 0, 0.55, '*', 'can'],
  ['buttermilk', 2.49, 1, 'qt', 0, 0.54],
  ['cream|heavy cream|heavy whipping cream|whipping cream|double cream|thickened cream', 5.05, 1, 'qt', 0, 0.5, 'heavy cream'],
  ['half and half|half-and-half|half & half', 2.65, 1, 'qt', 0, 0.53, 'half and half'],
  ['almond milk|oat milk|soy milk', 2.45, 0.5, 'gal', 0, 0.53, '*'],
  ['butter|unsalted butter|salted butter', 2.35, 1, 'lb', 0.5, 0.5, 'unsalted butter'],
  ['cream cheese', 1.65, 8, 'oz', 0.5, 0.5],
  ['sour cream', 1.79, 16, 'oz', 0, 0.53],
  ['yogurt|plain yogurt|yoghurt', 2.85, 32, 'oz', 0.375, 0.53, 'yogurt'],
  ['greek yogurt|plain greek yogurt|greek yoghurt', 3.49, 32, 'oz', 0.33, 0.53, 'greek yogurt'],
  ['cheddar|cheddar cheese|sharp cheddar|shredded cheddar|colby jack|monterey jack|pepper jack|jack cheese|shredded cheese|mexican blend cheese|mexican cheese|cheese', 1.95, 8, 'oz', 0.06, 0.25, '*'],
  ['mozzarella|mozzarella cheese|shredded mozzarella|fresh mozzarella', 1.95, 8, 'oz', 0.06, 0.25, 'mozzarella'],
  ['parmesan|parmesan cheese|parmigiano reggiano|parmigiano|pecorino|romano|grated parmesan', 4.39, 8, 'oz', 0.02, 0.2, 'parmesan'],
  ['feta|feta cheese|crumbled feta', 1.95, 4, 'oz', 0, 0.33, 'feta'],
  ['ricotta|ricotta cheese', 3.99, 15, 'oz', 0, 0.55, 'ricotta'],
  ['cottage cheese', 2.95, 24, 'oz', 0, 0.5],
  ['swiss cheese|provolone|gouda|havarti|muenster', 1.65, 7.5, 'oz', 0.05, 0.25, '*'],
  ['american cheese', 2.0, 12, 'oz', 0.05],
  ['goat cheese|blue cheese|gorgonzola|gruyere|brie|halloumi', 2.49, 4, 'oz', 0.02, 0.3, '*'],
  ['mascarpone|creme fraiche|crème fraîche', 4.99, 8, 'oz', 0, 0.5, '*'],
  ['ghee', 8.99, 13, 'oz', 0, 0.45],
  'produce',
  ['onions?|yellow onions?|brown onions?|white onions?|sweet onions?|vidalia onions?', 2.19, 3, 'lb', 0.5, 0.35, 'yellow onion', 'bag'],
  ['red onions?|purple onions?', 2.45, 2, 'lb', 0.5, 0.35, 'red onion', 'bag'],
  ['green onions?|scallions?|spring onions?', 0.95, 8, 'each', 0.033, 0.22, 'green onions', 'bunch'],
  ['shallots?', 3.99, 1, 'lb', 0.08, 0.35, 'shallots'],
  ['leeks?', 1.49, 1, 'each', 0.5, 0.2, 'leeks'],
  ['garlic|garlic cloves?|cloves garlic|cloves of garlic|minced garlic', 1.99, 27, 'each', 0.011, 0.3, 'garlic', 'pack'],
  ['ginger|fresh ginger|ginger root|grated ginger', 3.99, 1, 'lb', 0.06, 0.4, 'ginger'],
  ['carrots?|baby carrots', 1.69, 2, 'lb', 0.14, 0.28, 'carrots', 'bag'],
  ['celery|celery stalks?|celery ribs?|ribs celery|stalks celery', 1.49, 1.5, 'lb', 0.1, 0.25, 'celery', 'bunch'],
  ['potato(?:es)?|russet potato(?:es)?|baking potato(?:es)?', 4.09, 5, 'lb', 0.5, 0.33, 'potatoes', 'bag'],
  ['red potato(?:es)?|yukon gold potato(?:es)?|gold potato(?:es)?|baby potato(?:es)?|new potato(?:es)?|small potato(?:es)?', 1.49, 1, 'lb', 0.2, 0.33, 'small potatoes'],
  ['sweet potato(?:es)?|yams?', 2.19, 3, 'lb', 0.6, 0.3, 'sweet potatoes', 'bag'],
  ['bell peppers?|red bell peppers?|green bell peppers?|yellow bell peppers?|orange bell peppers?|red peppers?|green peppers?|capsicums?|sweet peppers?', 1.99, 3, 'each', 0.4, 0.33, 'bell peppers'],
  ['jalape(?:ñ|n)os?|serrano peppers?|serranos?|chil(?:i|e|li)(?: peppers?)?|fresno chil(?:i|e)s?|poblano peppers?|poblanos?|thai chil(?:i|e)s?', 0.25, 1, 'each', 0.05, 0.3, '*'],
  ['tomato(?:es)?|roma tomato(?:es)?|plum tomato(?:es)?|ripe tomato(?:es)?', 1.29, 1, 'lb', 0.3, 0.4, 'tomatoes'],
  ['cherry tomato(?:es)?|grape tomato(?:es)?', 2.55, 1, 'pint', 0.03, 0.33, 'cherry tomatoes'],
  ['lettuce|romaine|romaine lettuce|iceberg lettuce|butter lettuce|romaine hearts?', 1.95, 1, 'each', 1.2, 0.1, 'lettuce', 'head'],
  ['spinach|baby spinach', 2.09, 8, 'oz', 0, 0.07, 'spinach'],
  ['kale|lacinato kale|tuscan kale', 1.99, 1, 'each', 0.5, 0.15, 'kale', 'bunch'],
  ['arugula|rocket|mixed greens|salad greens|spring mix|salad mix', 2.59, 5, 'oz', 0, 0.05, '*'],
  ['cabbage|green cabbage|red cabbage|napa cabbage|coleslaw mix', 1.99, 1, 'each', 2, 0.2, '*'],
  ['bok choy|baby bok choy|pak choy', 2.49, 1, 'lb', 0.3, 0.15, 'bok choy'],
  ['broccoli|broccoli florets|broccoli crowns?', 1.79, 1, 'lb', 1, 0.2, 'broccoli'],
  ['cauliflower|cauliflower florets', 2.79, 1, 'each', 2, 0.25, 'cauliflower'],
  ['brussels sprouts', 2.79, 1, 'lb', 0.04, 0.2],
  ['zucchini|zucchinis|courgettes?|yellow squash|summer squash', 1.19, 1, 'lb', 0.45, 0.3, 'zucchini'],
  ['butternut squash|acorn squash|spaghetti squash|winter squash|pumpkin', 1.49, 1, 'lb', 2.5, 0.3, '*'],
  ['cucumbers?|english cucumbers?|persian cucumbers?', 0.75, 1, 'each', 0.6, 0.3, 'cucumbers'],
  ['mushrooms?|cremini mushrooms?|white mushrooms?|button mushrooms?|baby bella mushrooms?|portobello mushrooms?|shiitake mushrooms?', 2.09, 8, 'oz', 0.04, 0.17, 'mushrooms'],
  ['eggplants?|aubergines?', 1.99, 1, 'lb', 1.25, 0.18, 'eggplant'],
  ['asparagus', 2.85, 1, 'lb', 1, 0.3],
  ['green beans|string beans|haricots verts', 2.49, 1, 'lb', 0.01, 0.25, 'green beans'],
  ['corn|corn kernels|sweet corn|corn on the cob|ears? of corn', 0.6, 1, 'each', 0.4, 0.35, 'corn'],
  ['frozen corn', 1.09, 12, 'oz', 0, 0.35, 'frozen corn', 'bag'],
  ['peas|frozen peas|green peas|snow peas|sugar snap peas', 0.97, 12, 'oz', 0, 0.33, '*', 'bag'],
  ['frozen mixed vegetables|mixed vegetables|frozen vegetables|stir fry vegetables', 1.09, 12, 'oz', 0, 0.33, 'frozen mixed vegetables', 'bag'],
  ['frozen spinach', 1.79, 16, 'oz', 0, 0.4],
  ['avocados?', 0.79, 1, 'each', 0.4, 0.5, 'avocado'],
  ['lemons?', 2.89, 8, 'each', 0.25, 0.5, 'lemon', 'bag'],
  ['lemon juice|fresh lemon juice|juice of (?:a |one |1 )?lemon', 0.36, 3, 'tbsp-juice', 0, 0.5, '>lemon'],
  ['limes?', 2.75, 7, 'each', 0.15, 0.5, 'lime', 'bag'],
  ['lime juice|fresh lime juice', 0.39, 2, 'tbsp-juice', 0, 0.5, '>lime'],
  ['lemon zest|lime zest|orange zest', 0.1, 1, 'tsp-zest', 0, 0.2, '>*'],
  ['cilantro|fresh cilantro|coriander leaves|parsley|fresh parsley|flat-leaf parsley|italian parsley', 0.89, 1, 'each', 0.12, 0.035, '*', 'bunch'],
  ['basil|fresh basil|basil leaves|mint|fresh mint|mint leaves|dill|fresh dill|chives|fresh chives', 1.99, 1, 'each', 0.15, 0.06, '*', 'bunch'],
  ['thyme|fresh thyme|rosemary|fresh rosemary|sage|fresh sage|oregano leaves|fresh oregano|thyme sprigs?|rosemary sprigs?', 2.49, 0.75, 'oz', 0.003, 0.05, '*'],
  ['apples?|granny smith apples?|honeycrisp apples?', 2.99, 3, 'lb', 0.4, 0.27, 'apples', 'bag'],
  ['bananas?|ripe bananas?', 0.49, 1, 'lb', 0.3, 0.5, 'bananas'],
  ['blueberries|fresh blueberries', 2.99, 1, 'pint', 0.003, 0.33, 'blueberries'],
  ['strawberries', 3.29, 1, 'lb', 0.04, 0.33],
  ['raspberries|blackberries', 2.99, 6, 'oz', 0.01, 0.28, '*'],
  ['berries|mixed berries|frozen berries|frozen blueberries|frozen strawberries|frozen mixed berries', 7.89, 2, 'lb', 0.01, 0.33, 'frozen berries', 'bag'],
  ['oranges?|navel oranges?|clementines?', 2.69, 4, 'lb', 0.4, 0.4, 'oranges', 'bag'],
  ['orange juice', 3.85, 52, 'floz', 0, 0.54],
  ['mangos?|mangoes|frozen mango', 1.05, 1, 'each', 0.75, 0.36, 'mango'],
  ['pineapple|pineapple chunks', 1.79, 1, 'each', 3.5, 0.36, 'pineapple'],
  ['peach(?:es)?|nectarines?|pears?|plums?', 1.99, 1, 'lb', 0.33, 0.36, '*'],
  ['grapes', 1.69, 1, 'lb', 0.01, 0.33],
  ['radish(?:es)?|beets?|turnips?|parsnips?', 1.99, 1, 'lb', 0.25, 0.3, '*'],
  'canned',
  ['corned beef hash|canned corned beef hash', 2.49, 15, 'oz', 0, 0.5, 'corned beef hash', 'can'],
  ['canned chili|chili with beans', 2.19, 15, 'oz', 0, 0.55, 'canned chili', 'can'],
  ['black beans|kidney beans|red kidney beans|pinto beans|cannellini beans|white beans|great northern beans|navy beans|chickpeas|garbanzo beans|butter beans|lima beans|beans', 0.85, 15, 'oz', 0, 0.55, '*', 'can'],
  ['dried(?: \\w+){0,2} beans|dry(?: \\w+){0,2} beans|dried chickpeas', 1.95, 2, 'lb', 0, 0.42, 'dried beans', 'bag'],
  ['lentils|red lentils|green lentils|brown lentils|french lentils|split peas', 1.39, 1, 'lb', 0, 0.42, '*'],
  ['(?:condensed )?cream of (?:chicken|mushroom|celery|broccoli)(?: soup)?|condensed soup|tomato soup', 0.75, 10.5, 'oz', 0, 0.55, '*', 'can'],
  ['water chestnuts|bamboo shoots', 1.49, 8, 'oz', 0, 0.35, '*', 'can'],
  ['refried beans', 0.99, 16, 'oz', 0, 0.55, 'refried beans', 'can'],
  ['diced tomato(?:es)?|ro-?tel(?: tomato(?:es)?)?|crushed tomato(?:es)?|whole tomato(?:es)?|canned tomato(?:es)?|whole peeled tomato(?:es)?|fire-roasted tomato(?:es)?|san marzano tomato(?:es)?|stewed tomato(?:es)?|petite diced tomato(?:es)?', 0.96, 14.5, 'oz', 0, 0.55, '*', 'can'],
  ['tomato paste', 0.89, 6, 'oz', 0, 0.55, 'tomato paste', 'can'],
  ['tomato sauce|passata|tomato puree', 0.52, 8, 'oz', 0, 0.55, 'tomato sauce', 'can'],
  ['marinara|marinara sauce|pasta sauce|spaghetti sauce|pizza sauce', 1.89, 24, 'oz', 0, 0.55, 'marinara sauce', 'jar'],
  ['no sugar added pasta sauce', 2.49, 24, 'oz', 0, 0.55, 'no sugar added pasta sauce', 'jar'],
  ['salsa|salsa verde|pico de gallo', 2.59, 24, 'oz', 0, 0.55, 'salsa', 'jar'],
  ['enchilada sauce|red enchilada sauce|green enchilada sauce', 1.79, 10, 'oz', 0, 0.55, 'enchilada sauce', 'can'],
  ['green chil(?:i|e)s|diced green chil(?:i|e)s|canned green chil(?:i|e)s', 0.85, 4, 'oz', 0, 0.5, 'canned green chiles', 'can'],
  ['chipotles? in adobo|chipotle peppers in adobo|adobo sauce', 1.69, 7, 'oz', 0.03, 0.55, 'chipotles in adobo', 'can'],
  ['coconut milk|light coconut milk|coconut cream', 1.79, 13.5, 'oz', 0, 0.53, 'coconut milk', 'can'],
  ['chicken broth|chicken stock|beef broth|beef stock|vegetable broth|vegetable stock|broth|stock|bone broth|low-sodium chicken broth', 1.39, 32, 'floz', 0, 0.53, '*', 'carton'],
  ['bouillon|bouillon cubes?|stock cubes?|better than bouillon|chicken bouillon|bouillon powder', 0.1, 1, 'each', 0.01, 0.5, '*'],
  ['pumpkin puree|canned pumpkin', 1.59, 15, 'oz', 0, 0.55, 'pumpkin puree', 'can'],
  'pantry',
  ['cheerios|toasted oat cereal', 1.85, 12, 'oz', 0, 0.062, 'cheerios', 'box'],
  ['corn flakes|cornflakes', 1.99, 18, 'oz', 0, 0.062, 'corn flakes', 'box'],
  ['rice krispies|crisp rice cereal', 2.15, 12, 'oz', 0, 0.058, 'rice krispies', 'box'],
  ['cream of wheat|farina', 4.99, 28, 'oz', 0, 0.39, 'cream of wheat', 'box'],
  ['frozen waffles?|waffles?', 2.39, 10, 'each', 0.077, 0, 'frozen waffles', 'box'],
  ['frozen pierogies|pierogies|pierogi', 2.55, 16, 'oz', 0.08, 0, 'frozen pierogies', 'box'],
  ['frozen pizza rolls|pizza rolls', 5.99, 45, 'oz', 0.03, 0, 'frozen pizza rolls', 'bag'],
  ['jumbo pasta shells|jumbo shells', 1.89, 12, 'oz', 0, 0.2, 'jumbo pasta shells', 'box'],
  ['pasta|spaghetti|penne|rigatoni|fettuccine|linguine|macaroni|elbow macaroni|rotini|fusilli|farfalle|orzo|ziti|shells|lasagna noodles|lasagne sheets|ditalini|bucatini|egg noodles|noodles', 0.98, 1, 'lb', 0, 0.25, '*'],
  ['gnocchi|tortellini|cheese tortellini|ravioli|cheese ravioli', 5.99, 20, 'oz', 0, 0.35, '*'],
  ['rice noodles|ramen noodles|udon noodles|soba noodles|lo mein noodles|ramen', 2.49, 1, 'lb', 0.2, 0.25, '*'],
  ['rice|white rice|long-grain rice|long grain white rice|jasmine rice|basmati rice|brown rice|arborio rice|sushi rice', 2.65, 3, 'lb', 0, 0.44, '*', 'bag'],
  ['cooked(?: \\w+){0,2} rice|cooked rice|cooked white rice|cooked brown rice|leftover rice|day-old rice', 0.88, 1, 'lb', 0, 0.15, '>white rice'],
  ['quinoa', 3.35, 1, 'lb', 0, 0.38],
  ['couscous|bulgur|farro|barley', 2.99, 1, 'lb', 0, 0.38, '*'],
  ['oats|rolled oats|old-fashioned oats|old fashioned oats|quick oats|oatmeal|steel cut oats', 3.99, 42, 'oz', 0, 0.2, 'oats'],
  ['granola', 2.99, 11.5, 'oz', 0, 0.25],
  ['all-purpose flour|flour|plain flour|whole wheat flour|bread flour|self-rising flour', 0.43, 1, 'lb', 0, 0.28, '*'],
  ['cornmeal|polenta|masa harina|grits', 1.99, 1, 'lb', 0, 0.35, '*'],
  ['sugar|granulated sugar|white sugar|caster sugar', 0.77, 1, 'lb', 0, 0.44, 'sugar'],
  ['brown sugar|light brown sugar|dark brown sugar|packed brown sugar', 1.5, 1, 'lb', 0, 0.48, 'brown sugar'],
  ['powdered sugar|confectioners sugar|icing sugar', 1.5, 1, 'lb', 0, 0.26, 'powdered sugar'],
  ['honey', 4.99, 24, 'oz', 0, 0.75],
  ['maple syrup|pure maple syrup', 5.85, 12.5, 'floz', 0, 0.7],
  ['pancake syrup|syrup', 2.99, 24, 'floz', 0, 0.7, 'pancake syrup'],
  ['molasses|corn syrup', 3.99, 12, 'floz', 0, 0.75, '*'],
  ['peanut butter|almond butter|creamy peanut butter', 1.75, 18, 'oz', 0, 0.56, '*'],
  ['jam|jelly|preserves|fruit spread', 2.69, 30, 'oz', 0, 0.7, 'jam'],
  ['chocolate chips|semi-sweet chocolate chips|chocolate|dark chocolate|chocolate chunks', 3.65, 12, 'oz', 0, 0.37, 'chocolate chips'],
  ['cocoa powder|unsweetened cocoa|cocoa', 3.99, 8, 'oz', 0, 0.19, 'cocoa powder'],
  ['vanilla|vanilla extract|pure vanilla extract', 7.99, 2, 'floz', 0, 0.53, 'vanilla extract'],
  ['baking powder|baking soda|bicarbonate of soda|cream of tartar', 1.99, 1, 'lb', 0, 0.5, '*'],
  ['yeast|active dry yeast|instant yeast', 1.49, 0.75, 'oz', 0, 0.3, 'yeast'],
  ['cornstarch|corn starch|cornflour|arrowroot', 1.99, 1, 'lb', 0, 0.28, 'cornstarch'],
  ['breadcrumbs|bread crumbs', 1.85, 15, 'oz', 0, 0.24, 'breadcrumbs'],
  ['panko|panko breadcrumbs|panko bread crumbs', 1.85, 15, 'oz', 0, 0.12, 'panko breadcrumbs'],
  ['walnuts|pecans|almonds|sliced almonds|slivered almonds|cashews|pistachios|hazelnuts|pine nuts|nuts|mixed nuts', 2.79, 8, 'oz', 0, 0.27, '*'],
  ['peanuts|roasted peanuts', 2.29, 1, 'lb', 0, 0.32, 'peanuts'],
  ['sesame seeds|chia seeds|flax seeds|ground flaxseed|sunflower seeds|pumpkin seeds|pepitas|hemp seeds', 5.99, 1, 'lb', 0, 0.3, '*'],
  ['raisins|dried cranberries|craisins|dried fruit|dates|medjool dates|dried apricots', 3.99, 20, 'oz', 0.02, 0.36, '*'],
  ['shredded coconut|coconut flakes|unsweetened coconut', 2.99, 7, 'oz', 0, 0.2, 'shredded coconut'],
  ['soy sauce|low-sodium soy sauce|tamari|coconut aminos|light soy sauce|dark soy sauce', 1.65, 15, 'floz', 0, 0.53, 'soy sauce'],
  ['fish sauce|oyster sauce|hoisin sauce|hoisin|teriyaki sauce|sweet chili sauce|sweet chilli sauce', 3.49, 10, 'floz', 0, 0.6, '*'],
  ['sriracha|hot sauce|chili garlic sauce|sambal oelek|gochujang|chili paste|harissa|buffalo sauce|tabasco', 3.49, 12, 'floz', 0, 0.55, '*'],
  ['curry paste|red curry paste|green curry paste|yellow curry paste|thai curry paste|miso|miso paste|white miso', 3.49, 4, 'oz', 0, 0.55, '*'],
  ['vinegar|white vinegar|apple cider vinegar|cider vinegar|red wine vinegar|white wine vinegar|distilled vinegar', 1.99, 32, 'floz', 0, 0.53, '*'],
  ['balsamic vinegar|balsamic|balsamic glaze|rice vinegar|rice wine vinegar|sherry vinegar|mirin|shaoxing wine|rice wine', 3.49, 12, 'floz', 0, 0.55, '*'],
  ['worcestershire sauce|worcestershire', 2.49, 10, 'floz', 0, 0.55],
  ['mustard|yellow mustard|dijon mustard|dijon|whole grain mustard|grainy mustard|dry mustard', 0.99, 20, 'oz', 0, 0.55, '*'],
  ['ketchup|tomato ketchup', 1.95, 38, 'oz', 0, 0.6],
  ['mayonnaise|mayo|light mayonnaise', 2.89, 30, 'floz', 0, 0.5],
  ['bbq sauce|barbecue sauce', 1.69, 18, 'oz', 0, 0.6],
  ['ranch dressing|ranch|salad dressing|italian dressing|caesar dressing', 3.79, 36, 'floz', 0, 0.53, '*'],
  ['tahini', 5.99, 16, 'oz', 0, 0.56],
  ['olives|kalamata olives|black olives|green olives', 1.75, 6, 'oz', 0.01, 0.3, 'olives', 'jar'],
  ['capers', 2.49, 3.5, 'oz', 0, 0.3, 'capers', 'jar'],
  ['pickles|dill pickles|pickle relish|relish', 2.89, 32, 'oz', 0.08, 0.5, 'pickles', 'jar'],
  ['sun-dried tomato(?:es)?|sundried tomato(?:es)?|sun dried tomato(?:es)?', 3.79, 8, 'oz', 0.01, 0.25, 'sun-dried tomatoes', 'jar'],
  ['roasted red peppers|jarred roasted red peppers|artichoke hearts|marinated artichokes', 3.49, 12, 'oz', 0.06, 0.4, '*', 'jar'],
  ['pesto|basil pesto', 2.45, 6.7, 'oz', 0, 0.55, 'pesto', 'jar'],
  ['white wine|dry white wine|red wine|dry red wine|cooking wine|sherry|dry sherry|marsala|marsala wine', 6.99, 750, 'ml', 0, 0.53, '*'],
  ['beer|lager', 1.5, 12, 'floz', 0, 0.53],
  'produce',
  ['tofu|firm tofu|extra-firm tofu|extra firm tofu|silken tofu', 1.75, 14, 'oz', 0.875, 0.5, 'tofu'],
  ['hummus|guacamole|tzatziki|tzatziki sauce', 2.85, 10, 'oz', 0, 0.55, '*'],
  ['edamame|shelled edamame|frozen edamame', 2.49, 12, 'oz', 0, 0.33, 'frozen edamame', 'bag'],
  ['tempeh', 3.49, 8, 'oz', 0.5, 0.4],
  'bakery',
  ['refrigerated biscuits?|biscuit dough', 2.19, 1, 'each', 1, 0, 'refrigerated biscuits', 'can'],
  ['refrigerated crescent rolls|crescent rolls', 1.89, 8, 'oz', 0.0625, 0, 'refrigerated crescent rolls', 'can'],
  ['refrigerated pie crusts?|pie crusts?', 2.15, 14.1, 'oz', 0.88, 0, 'pie crust', 'pack'],
  ['flour tortillas?|tortillas?|burrito tortillas?|wraps?', 2.15, 10, 'each', 0.1, 0, 'flour tortillas'],
  ['corn tortillas?|tostadas?', 1.95, 30, 'each', 0.06, 0, '*'],
  ['taco shells?|hard taco shells?', 1.95, 12, 'each', 0.024, 0, 'hard taco shells'],
  ['tortilla chips|chips', 1.95, 13, 'oz', 0, 0.06, 'tortilla chips'],
  ['potato chips', 2.19, 10, 'oz', 0, 0.06],
  ['bread|sandwich bread|white bread|whole wheat bread|sourdough|sourdough bread|bread slices|slices bread|toast|texas toast|brioche|challah', 1.45, 20, 'each', 0.06, 0.1, 'bread', 'loaf'],
  ['french bread|baguette|ciabatta|italian bread|loaf', 1.85, 1, 'each', 0.75, 0.1, 'baguette'],
  ['hamburger buns?|burger buns?|buns?|hot dog buns?|slider buns|brioche buns?|rolls|dinner rolls', 1.65, 8, 'each', 0.12, 0, '*'],
  ['hoagie rolls?|sub rolls?', 2.49, 6, 'each', 0.17, 0, 'hoagie rolls'],
  ['croutons|stuffing mix', 1.99, 5, 'oz', 0, 0.09, '*'],
  ['english muffins?', 1.59, 6, 'each', 0.13],
  ['bagels?', 1.99, 6, 'each', 0.25],
  ['pita|pita bread|pitas|naan|naan bread|flatbreads?', 2.99, 5, 'each', 0.15, 0, '*'],
  ['croissants?', 3.85, 6, 'each', 0.12],
  ['pizza dough|refrigerated pizza dough|pizza crust', 1.29, 1, 'each', 1, 0, 'pizza dough'],
  ['puff pastry|pie crust|pie crusts|refrigerated pie crust|crescent rolls|biscuit dough|refrigerated biscuits|phyllo dough|wonton wrappers|egg roll wrappers|dumpling wrappers', 3.99, 1, 'each', 1, 0, '*'],
  'pantry',
  ['crackers|graham crackers|saltines', 2.19, 1, 'each', 0.6, 0.15, 'crackers', 'box'],
  ['hash browns|frozen hash browns|shredded hash browns|tater tots|frozen potatoes|french fries', 2.49, 2, 'lb', 0, 0.25, '*'],
];

const DEFAULT = 0.75;
const UNKNOWN_LB = 4.99;
const UNKNOWN_PACK = 2.99;
const SMALL = { leaf: 0.02, leaves: 0.02, sprig: 0.003, sprigs: 0.003, slice: 0.05, slices: 0.05, piece: 0.06, pieces: 0.06, wedge: 0.06, wedges: 0.06, handful: 0.06, strip: 0.06, strips: 0.06 };
const MAX_LINE = 30;

function unitLb(u, e, c) {
  switch (u) {
    case 'lb': return 1;
    case 'oz': return 1 / 16;
    case 'each': return e;
    case 'cup': return c;
    case 'pint': return 2 * c;
    case 'qt': return 4 * c;
    case 'gal': return 16 * c;
    case 'floz': return c / 8;
    case 'ml': return c / 236.6;
    case 'tbsp-juice': return c / 16;
    case 'tsp-zest': return c / 48;
    default: return 0;
  }
}
// 'chicken breasts?|...' -> 'chicken breasts'
const alts = (w) => { const out = ['']; let d = 0; w.split('').forEach((ch) => { if (ch === '(') d++; if (ch === ')') d--; if (ch === '|' && !d) out.push(''); else out[out.length - 1] += ch; }); return out; };
const firstWord = (w) => w.replace(/\(\?:es\)\?/g, 'es').split('|')[0].replace(/\?/g, '');
let aisle = '';
const TABLE = T.map((row) => {
  if (typeof row === 'string') { aisle = row; return null; }
  const [w, price, qty, unit, e = 0, c = 0, name = firstWord(w), noun = ''] = row;
  const lb = unitLb(unit, e, c || 0.5) * qty;
  return { re: new RegExp(`(?:^|[^a-z])(?:${alts(w).sort((x, y) => y.length - x.length).join('|')})(?![a-z])`), perLb: lb > 0 ? price / lb : 0, e, c: c || 0.5, each: unit === 'each' ? price / qty : 0,
    price, qty, unit, lb, name, noun, aisle };
}).filter(Boolean);

const STAPLE_RE = new RegExp('(?:^|[^a-z])(?:'
  + 'salt|kosher salt|sea salt|table salt|flaky salt|salt and pepper|black pepper|white pepper|ground pepper|cracked pepper|peppercorns?'
  + '|oil|olive oil|extra-virgin olive oil|extra virgin olive oil|vegetable oil|canola oil|cooking oil|neutral oil|avocado oil|coconut oil|sesame oil|toasted sesame oil|peanut oil|frying oil'
  + '|cooking spray|nonstick spray|non-stick spray|water|hot water|cold water|warm water|boiling water|ice water|ice|ice cubes'
  + '|cumin|ground cumin|paprika|smoked paprika|sweet paprika|chil(?:i|li) powder|cayenne|cayenne pepper|garlic powder|onion powder|garlic salt|onion salt'
  + '|cinnamon|ground cinnamon|nutmeg|ground nutmeg|turmeric|ground turmeric|curry powder|garam masala|ground ginger|ground cloves|whole cloves|ground coriander'
  + '|allspice|ground allspice|cardamom|ground cardamom|italian seasoning|cajun seasoning|creole seasoning|taco seasoning|fajita seasoning|old bay|old bay seasoning'
  + '|bay leaf|bay leaves|red pepper flakes|crushed red pepper|crushed red pepper flakes|chil(?:i|li) flakes|chipotle powder|ancho chile powder|mustard powder'
  + '|seasoned salt|seasoning salt|herbes de provence|za.atar|sumac|star anise|five spice|chinese five spice|everything bagel seasoning|poultry seasoning'
  + '|dried (?:oregano|thyme|basil|rosemary|parsley|dill|sage|marjoram|tarragon|mint|chives|herbs|italian herbs)|oregano|cumin seeds?|coriander seeds?|mustard seeds?|fennel seeds?'
  + ')(?![a-z])');
const DRY_HERB = /(?:^|[^a-z])(thyme|rosemary|basil|sage|dill|tarragon|marjoram|mint)(?![a-z])/;

const ADJ = /^(?:vegetable|olive|canola|avocado|peanut|sesame|coconut|neutral|kosher|sea|table|flaky|black|white|smoked|sweet|hot|ground|dried|garlic|onion)$/;
export function isStaple(ing) {
  let t = clean(ing && ing.item).replace(/ (?:packed )?in (?:spring |olive )?(?:water|oil)\b.*/, '');
  // "butter or olive oil" is butter, but "olive or vegetable oil" is oil
  const first = t.split(/,? or /)[0].trim();
  if (first && !ADJ.test(first)) t = first;
  if (!t || NOT_STAPLE.test(t)) return false;
  if (STAPLE_RE.test(t) || /^(?:freshly )?(?:ground |cracked )?pepper(?: to taste)?$/.test(t)) return true;
  return /^(tsp|pinch|dash)$/.test(ing.u || '') && DRY_HERB.test(t) && !/fresh|sprig|leaves/.test(t);
}
const NOT_STAPLE = /cinnamon (?:rolls?|raisin|bread|toast)|mayo|sun.?dried|water chestnut|ice cream|oil.packed|packed in oil|in oil/;

const clean = (s) => String(s || '').toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();

export function findPrice(name) {
  const t = ` ${clean(name)} `;
  let best = null;
  let len = 0;
  TABLE.forEach((p) => {
    const m = p.re.exec(t);
    if (m && m[0].length > len) { best = p; len = m[0].length; }
  });
  return best;
}

const sizeLb = (item) => {
  const m = /\((\d+(?:\.\d+)?)\s*(oz|lb|g)\)/.exec(String(item));
  return m ? (m[2] === 'lb' ? +m[1] : m[2] === 'g' ? +m[1] / 453.6 : +m[1] / 16) : 0;
};
const VOL = { tsp: 1 / 48, tbsp: 1 / 16, cup: 1, pint: 2, quart: 4 };
const NO_AMOUNT = /^(pinch|dash|drizzle|splash|sprinkle|to taste)$/;
export function ingredientCost(ing) {
  if (!ing || typeof ing !== 'object' || isStaple(ing)) return 0;
  const p = findPrice(ing.item);
  const u = String(ing.u || '');
  const q = Number(ing.q);
  if (NO_AMOUNT.test(u)) return p ? 0.1 : 0;
  if (!p) return (u === 'lb' || u === 'oz') && q > 0 ? Math.min(MAX_LINE, round2((u === 'lb' ? q : q / 16) * UNKNOWN_LB)) : q > 0 ? DEFAULT : 0.25;
  if (!(q > 0)) return round2(Math.min(DEFAULT, p.each || DEFAULT));
  const word = (/\b(leaf|leaves|sprigs?|slices?|wedges?|handful|strips?|pieces?)\b/.exec(`${u} ${clean(ing.item)}`) || [''])[0];
  const bit = SMALL[word] && (/^(slices?|strips?)$/.test(word) && p.e && p.e < 0.1 ? p.e : SMALL[word]);
  const inName = !u && /\b(cups?|tablespoons?|tbsp|teaspoons?|tsp)\b/.exec(clean(ing.item));
  let lb = 0;
  if (bit && !/^(lb|oz|can|jar)$/.test(u) && !VOL[u]) lb = q * bit;
  else if (inName) lb = q * VOL[/^c/.test(inName[1]) ? 'cup' : /^(tablespoon|tbsp)/.test(inName[1]) ? 'tbsp' : 'tsp'] * p.c;
  else if (u === 'lb') lb = q;
  else if (u === 'oz') lb = q / 16;
  else if (VOL[u]) lb = q * VOL[u] * p.c;
  else if (u === 'can' || u === 'jar' || (!u && sizeLb(ing.item))) {
    lb = q * (sizeLb(ing.item) || 15 / 16);
  } else if (p.each && /^(|clove|slice|piece|large|medium|small|whole|head|bunch|stalk|rib|sprig|leaf|ear|fillet|link|breast|thigh|strip|sheet|each)$/.test(u)) {
    return Math.min(MAX_LINE, round2(q * p.each));
  } else if (p.e) lb = q * p.e;
  else return DEFAULT;
  return Math.min(MAX_LINE, round2(lb * p.perLb));
}

export const round2 = (x) => Math.round(x * 100) / 100;

// What a recipe line means at the store: "2 tbsp parsley, chopped" is parsley, and you buy the bunch.
const PLAIN = new RegExp('\\b(?:center[ -]cut|bone[ -]in|percent|frenched|optional|plus more|full[ -]fat|filets?|steamed|sturdy|gold|boneless|skinless|skin-on|skin on|bone-in|fresh|freshly|frozen|canned|jarred|raw|uncooked|dried|dry|ripe|organic|large|medium|small|big|baby|jumbo|thick|thin|thinly|thick-cut|lean|extra|extra-large'
  + '|all purpose|flat leaf|green|half-pound|bulk|good|old-fashioned|old fashioned|rolled|quick|quick-cooking|steel cut|steel-cut|instant|unsweetened|mini|wide|long grain|long-grain|light|squeezed|heavy/whipping|choice|english|persian|crusty|pasta|crumbles|blend|mexican|seedless|tart|creamy|vine|on the vine|low-sodium|low sodium|reduced-sodium|reduced sodium|no-salt-added|no salt added|unsalted|salted|low-fat|low fat|reduced-fat|reduced fat|full-fat|full fat|nonfat|fat-free|whole|plain|regular|pure|good quality|quality|store-bought|store bought|homemade'
  + '|chopped|diced|minced|sliced|grated|shredded|crumbled|crushed|peeled|cubed|halved|quartered|torn|packed|softened|melted|cooled|cooked|cold|warm|hot|rinsed|drained|deveined|trimmed|beaten|toasted|roasted|pitted|seeded|juiced|zested|soft-boiled|hard-boiled|hard boiled|fried|poached|leftover|day-old|finely|roughly|coarsely|lightly|firmly|loosely'
  + '|pieces?|cubes?|chunks?|strips?|slices?|leaf|leaves|cloves?|heads?|bunch(?:es)?|stalks?|ribs?|sprigs?|fillets?|florets?|kernels?|cans?|jars?|tins?|bags?|box(?:es)?|package|packages|packet|handfuls?|sticks?|wedges?|rings?|cups?|tablespoons?|teaspoons?|tbsp|tsp|grams?|ounces?|pounds?|lbs?|oz|inch'
  + '|cheese|juice|zest|yolks?|whites?|of|a|an|the|and|into|in|with|each|about|your|favorite|if|to|taste|white and green parts|light and dark green parts|green parts|room temperature|at|cut|adjustable)\\b', 'g');
const AS = {
  onion: 'yellow onion', cheese: 'cheddar', 'cheddar cheese': 'cheddar', 'sharp cheddar': 'cheddar', 'shredded cheddar': 'cheddar', 'shredded cheese': 'cheddar', 'colby jack': 'cheddar', 'mexican blend cheese': 'cheddar', 'mexican cheese': 'cheddar', 'jack cheese': 'monterey jack',
  'fresh coriander': 'cilantro', 'fresh basil': 'basil', 'fresh mint': 'mint', 'fresh dill': 'dill', 'fresh chives': 'chives', 'coriander leaves': 'cilantro', 'fresh cilantro': 'cilantro', 'fresh parsley': 'parsley', 'flat-leaf parsley': 'parsley', 'italian parsley': 'parsley',
  'basil leaves': 'basil', 'mint leaves': 'mint', 'thyme sprigs': 'thyme', 'rosemary sprigs': 'rosemary', 'oregano leaves': 'fresh oregano', thyme: 'fresh thyme', rosemary: 'fresh rosemary', sage: 'fresh sage',
  'jalapeno': 'jalapeños', 'jalapenos': 'jalapeños', 'jalapeño': 'jalapeños', 'serrano': 'serrano peppers', serranos: 'serrano peppers', poblanos: 'poblano peppers', poblano: 'poblano peppers',
  'garbanzo beans': 'chickpeas', 'white beans': 'cannellini beans', 'great northern beans': 'cannellini beans', 'navy beans': 'cannellini beans', 'red kidney beans': 'kidney beans', beans: 'canned beans',
  'canned tomatoes': 'diced tomatoes', 'petite diced tomatoes': 'diced tomatoes', 'stewed tomatoes': 'diced tomatoes', 'fire-roasted tomatoes': 'diced tomatoes', 'whole peeled tomatoes': 'whole tomatoes', 'san marzano tomatoes': 'whole tomatoes',
  'chicken stock': 'chicken broth', broth: 'chicken broth', stock: 'chicken broth', 'bone broth': 'chicken broth', 'low-sodium chicken broth': 'chicken broth', 'beef stock': 'beef broth', 'vegetable stock': 'vegetable broth',
  pasta: 'penne or other short pasta', penne: 'penne or other short pasta', rigatoni: 'penne or other short pasta', rotini: 'penne or other short pasta', fusilli: 'penne or other short pasta', farfalle: 'penne or other short pasta', ziti: 'penne or other short pasta', shells: 'penne or other short pasta',
  spaghetti: 'spaghetti or other long pasta', fettuccine: 'spaghetti or other long pasta', linguine: 'spaghetti or other long pasta', bucatini: 'spaghetti or other long pasta', noodles: 'egg noodles', macaroni: 'elbow macaroni', 'lasagne sheets': 'lasagna noodles',
  rice: 'white rice', 'long-grain rice': 'white rice', 'long grain white rice': 'white rice', 'jasmine rice': 'white rice', 'basmati rice': 'white rice', ramen: 'ramen noodles',
  flour: 'all-purpose flour', 'plain flour': 'all-purpose flour', 'bicarbonate of soda': 'baking soda', 'whole wheat flour': 'whole wheat flour',
  vinegar: 'white vinegar', 'distilled vinegar': 'white vinegar', 'cider vinegar': 'apple cider vinegar', balsamic: 'balsamic vinegar', 'rice wine vinegar': 'rice vinegar', hoisin: 'hoisin sauce', 'sweet chilli sauce': 'sweet chili sauce',
  mustard: 'yellow mustard', dijon: 'dijon mustard', 'miso paste': 'miso', 'white miso': 'miso', 'red curry paste': 'red curry paste', 'thai curry paste': 'curry paste', 'dry white wine': 'white wine', 'dry red wine': 'red wine', 'dry sherry': 'sherry', 'marsala wine': 'marsala', 'tzatziki sauce': 'tzatziki', 'condensed cream of chicken soup': 'cream of chicken soup', 'condensed cream of mushroom soup': 'cream of mushroom soup', 'cream of chicken': 'cream of chicken soup', 'cream of mushroom': 'cream of mushroom soup', 'condensed milk': 'sweetened condensed milk', tortellini: 'cheese tortellini', ravioli: 'cheese ravioli',
  'almond butter': 'almond butter', 'creamy peanut butter': 'peanut butter', 'sliced almonds': 'almonds', 'slivered almonds': 'almonds', craisins: 'dried cranberries', 'medjool dates': 'dates', pepitas: 'pumpkin seeds', 'ground flaxseed': 'flax seeds',
  'red lentils': 'red lentils', 'green lentils': 'lentils', 'brown lentils': 'lentils', 'french lentils': 'lentils', 'pita bread': 'pita', 'naan bread': 'naan', buns: 'burger buns', 'hamburger buns': 'burger buns', 'brioche buns': 'burger buns', rolls: 'dinner rolls', 'sub rolls': 'hoagie rolls',
  'frozen peas': 'frozen peas', peas: 'frozen peas', 'green peas': 'frozen peas', 'green cabbage': 'cabbage', 'salad greens': 'mixed greens', 'spring mix': 'mixed greens', 'salad mix': 'mixed greens', rocket: 'arugula',
  'hash browns': 'frozen hash browns', 'shredded hash browns': 'frozen hash browns', 'refrigerated pie crust': 'pie crust', 'pie crusts': 'pie crust', 'taco shells': 'hard taco shells', 'crème fraîche': 'creme fraiche', gorgonzola: 'blue cheese',
  'swiss': 'swiss cheese', bouillon: 'bouillon cubes', 'chicken bouillon': 'bouillon cubes', 'stock cubes': 'bouillon cubes', 'bouillon powder': 'bouillon cubes', 'pumpkin': 'pumpkin', salami: 'salami',
};
// Bought every few months, not every trip. The list asks you to check the cupboard for these.
const CUPBOARD = new RegExp('^(?:.*flour|cornmeal|.*sugar|.*seasoning|.*spice|.*extract|.*bouillon.*|poppy seeds|flaxseed meal|flaxseeds?|ground flax.*|hemp.*|liquid smoke|aleppo pepper|coriander|chili crisp|dry mustard|ground mustard|balsamic glaze|shaoxing wine|sriracha.*|.*curry paste|almond extract|jam|jelly|unsweetened cocoa.*|honey|maple syrup|pancake syrup|molasses|corn syrup|peanut butter|almond butter|jam|cocoa powder|vanilla extract|baking powder|baking soda|cream of tartar|yeast|cornstarch|(?:panko )?breadcrumbs'
  + '|sesame seeds|chia seeds|flax seeds|.*soy sauce|.*starch|lemon pepper.*|nutritional yeast|vanilla.*|.*hot sauce|tabasco.*|tamari|coconut aminos|fish sauce|oyster sauce|hoisin sauce|teriyaki sauce|sweet chili sauce|sriracha|hot sauce|tabasco|chili garlic sauce|sambal oelek|buffalo sauce|gochujang|miso|.*vinegar|mirin'
  + '|worcestershire sauce|.*mustard|ketchup|mayonnaise|bbq sauce|tahini|bouillon cubes|ghee|coconut oil|salad dressing)$');
export const inCupboard = (key) => CUPBOARD.test(key);
const JUNK_LINE = /^(?:for |to (?:garnish|serve|taste)|optional|toppings?\b|mix-ins|(?:wet|dry) ingredients|handful|serving|garnish|water|ice|filling|dough|sauce|dressing|marinade)(?:[^a-z]*$| .*:$)|^(?:for|to garnish|optional|toppings) |:$/;
const plural = (w) => (TABLE_WORDS[w] ? w : TABLE_WORDS[`${w}s`] ? `${w}s` : TABLE_WORDS[`${w}es`] ? `${w}es` : w);
const TABLE_WORDS = {};
T.forEach((row) => { if (typeof row !== 'string') row[0].replace(/\(\?:es\)\?/g, 'es').split('|').forEach((w) => { TABLE_WORDS[w.replace(/\?/g, '')] = 1; }); });

// "white or yellow onion" is an onion, "sour cream or yogurt" is sour cream
const oneOf = (t) => {
  const parts = t.split(/ (?:and\/)?or /);
  if (parts.length < 2) return t;
  // "chicken or vegetable broth" is chicken broth, not chicken
  const end = parts[parts.length - 1].split(' ');
  for (let n = Math.min(2, end.length - 1); n > 0; n--) {
    const noun = end.slice(-n).join(' ');
    const both = `${parts[0]} ${noun}`;
    const p = findPrice(both);
    const m = p && p.re.exec(` ${both} `);
    if (m && m[0].indexOf(noun) > 0 && m[0].trim() !== noun) return both;
  }
  return parts.find((x) => findPrice(x)) || t;
};
const products = {};
// { key, p, as }: the name on the list, its price row, and the row it was written as (lemon juice is bought as lemons)
export function productOf(name) {
  if (name in products) return products[name];
  const raw = clean(name);
  if (raw in products) return products[raw];
  let t = raw.replace(/\[[^\]]*\]/g, ' ').replace(/[*†]+/g, ' ').replace(/^ *or (?:\d+ )?/, '').replace(/ (?:packed )?in (?:spring |olive )?(?:water|oil|brine|juice)\b.*/, '').split(/,| - | – |;| such as | plus | for (?=serving|garnish)/)[0].replace(/\s+/g, ' ').trim();
  let out = null;
  if (t && !JUNK_LINE.test(raw) && !/^(?:water|ice)$|\b(?:hot|warm|cold|boiling|ice) water$/.test(t)) {
    t = oneOf(t);
    const p = findPrice(t);
    const m = p && p.re.exec(` ${t} `);
    const hit = m ? m[0].replace(/^[^a-z]/, '') : '';
    const rest = m ? ` ${t} `.replace(m[0], ' ').replace(PLAIN, ' ').replace(/[^a-z]+/g, '') : 'x';
    if (p && (!rest || p.name[0] === '>')) {
      let key = p.name.replace('>', '');
      if (p.name === '>*') key = /lime/.test(hit) ? 'lime' : /orange/.test(hit) ? 'oranges' : 'lemon';
      else if (key === '*') key = AS[plural(hit)] || AS[hit] || plural(hit);
      const row = p.name[0] === '>' ? findPrice(key) : p;
      out = { key, p: row || p, as: p, t };
    } else out = { key: t, p, as: p };
  }
  products[raw] = out;
  return out;
}
// Some sites file "boneless, skinless chicken breasts" as "boneless" with the rest in the note.
const BARE = /^(?:\d+ )?(?:(?:extra|boneless|bone-in|bone in|skinless|skin-on|skin on|large|medium|small|fresh|lean|raw|cooked|dry|dried|ripe|thick|thin|whole|good quality|frozen|packed|firm)[\s-]*)+$/i;
export function nameOf(ing) {
  const item = String((ing && ing.item) || '');
  if (!BARE.test(item.replace(/\([^)]*\)/g, ' ').trim()) || !ing.note) return item;
  const rest = String(ing.note).split(/[,;]/).find((x) => findPrice(x));
  return rest ? `${item} ${rest.trim()}` : item;
}
const linePounds = (ing, p) => {
  const c = ingredientCost(ing);
  return p && p.perLb ? c / p.perLb : 0;
};
// How much of a product one recipe line uses, in pounds (0 = "some")
export function needOf(ing) {
  if (!ing || typeof ing !== 'object') return null;
  const name = nameOf(ing);
  const x = productOf(name);
  if (!x) return null;
  if (isStaple(ing)) return { key: x.key, lb: 0, staple: true };
  if (!x.p || !(Number(ing.q) > 0)) return { key: x.key, lb: 0 };
  const size = /\(\d[^)]*\)/.exec(name);
  const lb = linePounds(x.t ? Object.assign({}, ing, { item: `${x.t} ${size ? size[0] : ''}` }) : ing, x.as);
  return { key: x.key, lb: x.as === x.p ? lb : (/zest/.test(name) ? 1 / 3 : lb / x.as.lb) * (x.p.lb / x.p.qty) };
}

const frac = (n) => `${Math.floor(n) || ''}${n % 1 ? { 0.25: '¼', 0.5: '½', 0.75: '¾' }[n % 1] : ''}`;
const many = (n, noun) => (noun === 'dozen' ? (n > 1 ? `${n} dozen` : '1 dozen') : `${n} ${noun}${n > 1 ? (/ch$|x$/.test(noun) ? 'es' : 's') : ''}`);
// What you pay for this much of it, and how the store sells it
export function buy(key, lb) {
  const x = productOf(key);
  const p = x && x.p;
  if (!p) return { cost: UNKNOWN_PACK, text: '', lb: 0 };
  const up = (n) => Math.max(1, Math.ceil(n - 0.05));
  if (p.unit === 'lb' && p.qty === 1 && !p.noun && /^(produce|meat|seafood)$/.test(p.aisle)) {
    if (p.aisle === 'produce' && p.e >= 0.05) { const n = up(lb / p.e); return { cost: round2(n * p.e * p.price), text: String(n), lb: n * p.e }; }
    const step = p.price > 10 ? 0.25 : 0.5;
    const n = up(lb / step) * step;
    return { cost: round2(n * p.price), text: `${frac(n)} lb`, lb: n };
  }
  const n = up(lb / p.lb);
  const size = { floz: 'oz', gal: 'gallon', qt: 'quart' }[p.unit] || p.unit;
  const text = p.noun ? many(n, p.noun) : p.unit === 'each' ? (p.qty > 1 ? `${n > 1 ? `${n} packs` : '1 pack'} of ${p.qty}` : String(n))
    : `${n > 1 ? `${n} × ` : ''}${p.unit === 'gal' && p.qty === 0.5 ? 'half gallon' : `${p.qty} ${size}`}`;
  return { cost: round2(n * p.price), text, lb: n * p.lb };
}
