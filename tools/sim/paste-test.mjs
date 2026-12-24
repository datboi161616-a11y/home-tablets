// Tests the phone page's two "paste" parsers: readEvent (an email / photo's words -> a
// calendar event) and splitRecipe (a pasted recipe -> name, ingredients, steps).
//
// It pulls the real code out of upload.html (between the // <paste-parse> markers) and runs
// it, so there is no second copy to drift. node tools/sim/paste-test.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(resolve(here, '../../android/app/src/main/assets/upload.html'), 'utf8');
const block = (html.match(/\/\/ <paste-parse>[^\n]*\n([\s\S]*?)\/\/ <\/paste-parse>/) || [])[1];
if (!block) { console.log('FAIL: could not find the <paste-parse> block in upload.html'); process.exit(1); }
// eslint-disable-next-line no-new-func
const { readEvent, splitRecipe } = new Function(block + '\nreturn { readEvent: readEvent, splitRecipe: splitRecipe };')();

let fails = 0;
function eq(got, want, msg) {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g !== w) { fails += 1; console.log('FAIL ' + msg + '\n  got  ' + g + '\n  want ' + w); }
}
const NOW = new Date(2026, 11, 22); // Tuesday 22 December 2026

// ---- readEvent ----
eq(readEvent('Dentist appointment Tuesday at 3pm', NOW), { title: 'Dentist appointment', date: '2026-12-29', time: '15:00', allDay: false }, 'weekday + pm');
eq(readEvent('Soccer practice 12/25 6:00 PM', NOW), { title: 'Soccer practice', date: '2026-12-25', time: '18:00', allDay: false }, 'numeric date + time');
eq(readEvent('Lunch with Sam tomorrow noon', NOW), { title: 'Lunch with Sam', date: '2026-12-23', time: '12:00', allDay: false }, 'tomorrow + noon');
eq(readEvent('Parent night Dec 25th 7pm', NOW), { title: 'Parent night', date: '2026-12-25', time: '19:00', allDay: false }, 'month name + th');
eq(readEvent('Trash day 2027-01-04', NOW), { title: 'Trash day', date: '2027-01-04', time: '', allDay: true }, 'ISO, all day');
eq(readEvent('Call Grandma today', NOW), { title: 'Call Grandma', date: '2026-12-22', time: '', allDay: true }, 'today, all day');
eq(readEvent('Jan 3 dentist', NOW).date, '2027-01-03', 'a past month rolls to next year');
eq(readEvent('Yoga 19:30', NOW).time, '19:30', '24-hour time');
eq(readEvent('25 Dec Christmas dinner 5pm', NOW).date, '2026-12-25', 'day before month');
eq(readEvent('Just a reminder with no date', NOW), { title: 'Just a reminder with no date', date: '', time: '', allDay: true }, 'no date: title kept, left for the person');
// A pasted email: the line with the date becomes the title.
eq(readEvent('Hi all,\nSwim meet is on Saturday at 9am.\nThanks', NOW), { title: 'Swim meet is', date: '2026-12-26', time: '09:00', allDay: false }, 'email: the date line wins');

// ---- splitRecipe ----
eq(splitRecipe('Grandma Pie\nIngredients\n2 cups flour\n1 egg\nInstructions\nMix it.\nBake 25 minutes.'),
  { title: 'Grandma Pie', ingredients: ['2 cups flour', '1 egg'], steps: ['Mix it.', 'Bake 25 minutes.'] }, 'recipe with headings');
eq(splitRecipe('Quick Salsa\n3 tomatoes\n1 onion, diced\nChop everything and stir together well until combined.').ingredients,
  ['3 tomatoes', '1 onion, diced'], 'no headings: ingredients guessed');
eq(splitRecipe('Quick Salsa\n3 tomatoes\n1 onion, diced\nChop everything and stir together well until combined.').title,
  'Quick Salsa', 'no headings: first line is the name');
eq(splitRecipe('Soup\nINGREDIENTS:\n• 2 carrots\n• 1 onion\nDIRECTIONS:\n1. Boil water.\n2. Add vegetables.'),
  { title: 'Soup', ingredients: ['2 carrots', '1 onion'], steps: ['Boil water.', 'Add vegetables.'] }, 'bullets and numbers tidied');

console.log(fails ? ('FAIL: ' + fails + ' case(s)') : 'paste: all ' + 'passed');
process.exit(fails ? 1 : 0);
