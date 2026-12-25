// Tom's astro scrapbook: the things in the sky he photographs, one slot each, and for each
// one the next time it can be photographed from this house.
//
//  - TARGETS / GROUPS: what has a slot (the Sun and Moon, the planets, galaxies, nebulae,
//    star clusters, wide views of the sky).
//  - outlook(target, loc, now): the next chance. For something far away and faint that is
//    the next stretch of the night when the sky is fully dark, the thing is high enough to
//    be clear of the murk near the horizon, and the Moon is down or thin. Worked out here
//    from js/services/astro.js on a 15-minute grid, so times are to the quarter hour.
//  - bestNight(): of the next month's chances, the one with the longest, darkest, highest view.
//  - getClouds() / cloudsBetween(): the cloud forecast for the coming week (Open-Meteo).
//  - shots()/addShot()/removeShot(): which of the tablet's photos sit in which slot. Only
//    the photo's id is kept here; the picture itself stays in the tablet's album.
import { position, moonPhase, nextMoonPhase, crossings, sunDistance, planetEcliptic, sunEcliptic } from './astro.js';

const H = 15; // hours of right ascension -> degrees

export const GROUPS = [
  ['sunmoon', 'SUN & MOON'], ['planets', 'PLANETS'], ['galaxies', 'GALAXIES'],
  ['nebulae', 'NEBULAE'], ['clusters', 'CLUSTERS'], ['wide', 'WIDE SKY'],
];

// kind: how its next chance is worked out. faint: needs a fully dark, moonless sky.
// gear: the least that shows it well. what: one line on what it is. tip: one on taking it.
export const TARGETS = [
  // ---- Sun & Moon
  { id: 'sun', group: 'sunmoon', kind: 'sun', name: 'The Sun', gear: 'SOLAR FILTER',
    what: 'Our own star. Sunspots drift across its face from day to day.',
    tip: 'Only ever through a certified solar filter over the front of the lens or telescope. Never without one.' },
  { id: 'moon', group: 'sunmoon', kind: 'moon', name: 'The Moon', gear: 'ANY CAMERA',
    what: 'Craters, mountains and dark lava plains, a quarter of a million miles away.',
    tip: 'It is brighter than it looks: a fast shutter and low ISO. Craters stand out best along the line between light and dark.' },
  { id: 'fullmoon', group: 'sunmoon', kind: 'fullmoon', name: 'Full Moon', gear: 'ANY CAMERA',
    what: 'The whole face lit. It rises as the Sun sets and stays up all night.',
    tip: 'Catch it just after it rises, low and golden, with trees or a roofline in the frame.' },
  { id: 'crescent', group: 'sunmoon', kind: 'crescent', name: 'Crescent & earthshine', gear: 'ANY CAMERA',
    what: 'A thin crescent with the rest of the Moon glowing faintly, lit by sunlight bounced off the Earth.',
    tip: 'A second or two on a tripod in deep twilight brings out the dark side.' },
  { id: 'lunareclipse', group: 'sunmoon', kind: 'lunareclipse', name: 'Lunar eclipse', gear: 'ANY CAMERA',
    what: 'The Moon slides through the Earth’s shadow and turns copper red.',
    tip: 'It dims a great deal at the middle: lengthen the exposure as the shadow crosses.' },
  { id: 'solareclipse', group: 'sunmoon', kind: 'solareclipse', name: 'Solar eclipse', gear: 'SOLAR FILTER',
    what: 'The Moon crosses in front of the Sun and takes a bite out of it.',
    tip: 'A certified solar filter the whole time during a partial eclipse.' },
  // ---- Planets
  { id: 'mercury', group: 'planets', kind: 'planet', body: 'mercury', name: 'Mercury', gear: 'TELEPHOTO',
    what: 'The closest planet to the Sun, only ever seen low in the twilight.',
    tip: 'A clear, flat horizon. It is gone within the hour.' },
  { id: 'venus', group: 'planets', kind: 'planet', body: 'venus', name: 'Venus', gear: 'TELEPHOTO',
    what: 'The brightest planet. Through a telescope it shows phases like the Moon.',
    tip: 'Easiest in twilight, before the sky is so dark that it glares.' },
  { id: 'mars', group: 'planets', kind: 'planet', body: 'mars', name: 'Mars', gear: 'TELESCOPE',
    what: 'The red planet. Near its closest, a telescope shows its polar cap and dark markings.',
    tip: 'Take a short video and stack the sharpest frames.' },
  { id: 'jupiter', group: 'planets', kind: 'planet', body: 'jupiter', name: 'Jupiter', gear: 'TELESCOPE',
    what: 'Cloud bands, the Great Red Spot and four moons that change places every night.',
    tip: 'Even a telephoto lens catches the four moons in a row.' },
  { id: 'saturn', group: 'planets', kind: 'planet', body: 'saturn', name: 'Saturn', gear: 'TELESCOPE',
    what: 'The ringed planet. The rings show in any small telescope.',
    tip: 'Wait until it is at its highest: the air is steadier up there.' },
  // ---- Galaxies
  { id: 'm31', group: 'galaxies', kind: 'deep', faint: true, ra: 0.712 * H, dec: 41.27, name: 'Andromeda Galaxy', cat: 'M31', gear: 'TELEPHOTO',
    what: 'The nearest big galaxy, 2.5 million light-years away and six Moons wide.',
    tip: 'Bigger than it looks: a 135 to 300 mm lens on a tracking mount frames it well.' },
  { id: 'm33', group: 'galaxies', kind: 'deep', faint: true, ra: 1.564 * H, dec: 30.66, name: 'Triangulum Galaxy', cat: 'M33', gear: 'TELESCOPE',
    what: 'A face-on spiral, the third largest galaxy in our neighbourhood.',
    tip: 'Faint and spread out: it needs the darkest night you get.' },
  { id: 'm81', group: 'galaxies', kind: 'deep', faint: true, ra: 9.926 * H, dec: 69.07, name: 'Bode’s & Cigar Galaxies', cat: 'M81 · M82', gear: 'TELESCOPE',
    what: 'A grand spiral and a thin, ragged starburst galaxy, side by side in one frame.',
    tip: 'They circle the Pole Star, so they never set from here.' },
  { id: 'm51', group: 'galaxies', kind: 'deep', faint: true, ra: 13.498 * H, dec: 47.2, name: 'Whirlpool Galaxy', cat: 'M51', gear: 'TELESCOPE',
    what: 'A spiral pulling a smaller galaxy along on one of its arms.',
    tip: 'Just under the end of the Big Dipper’s handle.' },
  { id: 'm101', group: 'galaxies', kind: 'deep', faint: true, ra: 14.053 * H, dec: 54.35, name: 'Pinwheel Galaxy', cat: 'M101', gear: 'TELESCOPE',
    what: 'A wide, face-on spiral above the Big Dipper’s handle.',
    tip: 'Low in contrast: plenty of long exposures, stacked.' },
  { id: 'leotriplet', group: 'galaxies', kind: 'deep', faint: true, ra: 11.3 * H, dec: 13.2, name: 'Leo Triplet', cat: 'M65 · M66', gear: 'TELESCOPE',
    what: 'Three galaxies in one field, each tilted a different way.',
    tip: 'A spring target, under the hindquarters of Leo.' },
  { id: 'm104', group: 'galaxies', kind: 'deep', faint: true, ra: 12.666 * H, dec: -11.62, name: 'Sombrero Galaxy', cat: 'M104', gear: 'TELESCOPE',
    what: 'An edge-on galaxy with a dark lane of dust across its bright middle.',
    tip: 'It stays fairly low here, so pick a night with a clean southern sky.' },
  // ---- Nebulae
  { id: 'm42', group: 'nebulae', kind: 'deep', faint: true, ra: 5.588 * H, dec: -5.39, name: 'Orion Nebula', cat: 'M42', gear: 'TELEPHOTO',
    what: 'A glowing cloud where stars are being born, in the sword under Orion’s belt.',
    tip: 'The best first nebula: bright enough for a few seconds on a tripod.' },
  { id: 'horsehead', group: 'nebulae', kind: 'deep', faint: true, ra: 5.683 * H, dec: -2.46, name: 'Horsehead & Flame', cat: 'IC 434', gear: 'TELESCOPE',
    what: 'A dark horse’s head against red gas, beside the left star of Orion’s belt.',
    tip: 'Faint: long exposures, and keep the bright belt star just out of frame.' },
  { id: 'rosette', group: 'nebulae', kind: 'deep', faint: true, ra: 6.532 * H, dec: 4.94, name: 'Rosette Nebula', cat: 'NGC 2244', gear: 'TELEPHOTO',
    what: 'A ring of red gas around a small cluster of young stars.',
    tip: 'Large and faint: a telephoto lens rather than a telescope.' },
  { id: 'm1', group: 'nebulae', kind: 'deep', faint: true, ra: 5.575 * H, dec: 22.01, name: 'Crab Nebula', cat: 'M1', gear: 'TELESCOPE',
    what: 'What is left of a star seen to explode in the year 1054.',
    tip: 'Small: it wants a telescope and a steady night.' },
  { id: 'm57', group: 'nebulae', kind: 'deep', faint: true, ra: 18.893 * H, dec: 33.03, name: 'Ring Nebula', cat: 'M57', gear: 'TELESCOPE',
    what: 'A smoke ring puffed off by a dying star, in Lyra.',
    tip: 'Tiny but bright: short exposures at high magnification.' },
  { id: 'm27', group: 'nebulae', kind: 'deep', faint: true, ra: 19.993 * H, dec: 22.72, name: 'Dumbbell Nebula', cat: 'M27', gear: 'TELESCOPE',
    what: 'A bright, apple-core cloud thrown off by a dying star.',
    tip: 'One of the easier nebulae: it shows colour quickly.' },
  { id: 'm8', group: 'nebulae', kind: 'deep', faint: true, ra: 18.061 * H, dec: -24.38, name: 'Lagoon Nebula', cat: 'M8', gear: 'TELEPHOTO',
    what: 'A big pink cloud in the thick of the summer Milky Way.',
    tip: 'Low in the south from here: a short summer window.' },
  { id: 'm16', group: 'nebulae', kind: 'deep', faint: true, ra: 18.313 * H, dec: -13.8, name: 'Eagle Nebula', cat: 'M16', gear: 'TELESCOPE',
    what: 'Home of the “Pillars of Creation”.',
    tip: 'The pillars are small in the middle: use the telescope.' },
  { id: 'ngc7000', group: 'nebulae', kind: 'deep', faint: true, ra: 20.98 * H, dec: 44.33, name: 'North America Nebula', cat: 'NGC 7000', gear: 'TELEPHOTO',
    what: 'A cloud of red gas shaped like the continent, beside the star Deneb.',
    tip: 'Four Moons wide: an 85 to 200 mm lens.' },
  { id: 'veil', group: 'nebulae', kind: 'deep', faint: true, ra: 20.85 * H, dec: 30.72, name: 'Veil Nebula', cat: 'NGC 6960', gear: 'TELEPHOTO',
    what: 'Wisps left by a star that exploded about ten thousand years ago.',
    tip: 'Delicate: many long exposures, stacked.' },
  // ---- Star clusters and double stars
  { id: 'm45', group: 'clusters', kind: 'deep', faint: false, ra: 3.783 * H, dec: 24.12, name: 'Pleiades', cat: 'M45', gear: 'ANY CAMERA',
    what: 'The Seven Sisters: a clump of young blue stars.',
    tip: 'Long exposures on a dark night bring out the blue haze around them.' },
  { id: 'doublecluster', group: 'clusters', kind: 'deep', faint: false, ra: 2.33 * H, dec: 57.13, name: 'Double Cluster', cat: 'NGC 869 · 884', gear: 'TELEPHOTO',
    what: 'Two clusters of stars side by side, between Perseus and Cassiopeia.',
    tip: 'A telephoto lens fits both with room to spare.' },
  { id: 'm44', group: 'clusters', kind: 'deep', faint: false, ra: 8.673 * H, dec: 19.67, name: 'Beehive Cluster', cat: 'M44', gear: 'TELEPHOTO',
    what: 'A loose swarm of stars in the middle of Cancer.',
    tip: 'Sometimes a planet passes by: worth a wide frame.' },
  { id: 'm13', group: 'clusters', kind: 'deep', faint: false, ra: 16.695 * H, dec: 36.46, name: 'Hercules Cluster', cat: 'M13', gear: 'TELESCOPE',
    what: 'A ball of several hundred thousand very old stars.',
    tip: 'Short exposures keep the middle from burning out.' },
  { id: 'm3', group: 'clusters', kind: 'deep', faint: false, ra: 13.703 * H, dec: 28.38, name: 'Globular Cluster M3', cat: 'M3', gear: 'TELESCOPE',
    what: 'Half a million stars in one tight ball, high in the spring sky.',
    tip: 'About halfway between the stars Arcturus and Cor Caroli.' },
  { id: 'm11', group: 'clusters', kind: 'deep', faint: false, ra: 18.851 * H, dec: -6.27, name: 'Wild Duck Cluster', cat: 'M11', gear: 'TELESCOPE',
    what: 'A rich, tight cluster in the summer Milky Way.',
    tip: 'Dense star fields all around make a fine wide frame too.' },
  { id: 'albireo', group: 'clusters', kind: 'deep', faint: false, ra: 19.512 * H, dec: 27.96, name: 'Albireo', cat: 'DOUBLE STAR', gear: 'TELESCOPE',
    what: 'A gold star and a blue star close together, at the head of the Swan.',
    tip: 'Very slightly out of focus shows the two colours best.' },
  { id: 'mizar', group: 'clusters', kind: 'deep', faint: false, ra: 13.399 * H, dec: 54.93, name: 'Mizar & Alcor', cat: 'DOUBLE STAR', gear: 'ANY CAMERA',
    what: 'The middle of the Big Dipper’s handle is two stars. A telescope splits Mizar again.',
    tip: 'An old test of eyesight. Up all year from here.' },
  // ---- Wide views
  { id: 'milkyway', group: 'wide', kind: 'deep', faint: true, ra: 17.76 * H, dec: -29, name: 'Milky Way core', gear: 'WIDE LENS',
    what: 'The bright middle of our own galaxy, rising like steam out of Sagittarius.',
    tip: 'A wide lens wide open, 15 to 20 seconds, high ISO, far from town lights.' },
  { id: 'orion', group: 'wide', kind: 'deep', faint: false, ra: 5.59 * H, dec: -1, name: 'Orion', gear: 'ANY CAMERA',
    what: 'The hunter: three belt stars, red Betelgeuse and blue Rigel.',
    tip: 'A 35 to 50 mm lens takes in the whole figure.' },
  { id: 'bigdipper', group: 'wide', kind: 'deep', faint: false, ra: 12.3 * H, dec: 56, name: 'Big Dipper', gear: 'ANY CAMERA',
    what: 'Seven stars in the shape of a ladle. The two at the end point to the Pole Star.',
    tip: 'Up all night, all year: good for practising.' },
  { id: 'cassiopeia', group: 'wide', kind: 'deep', faint: false, ra: 1 * H, dec: 60, name: 'Cassiopeia', gear: 'ANY CAMERA',
    what: 'Five stars in a W, sitting on the Milky Way.',
    tip: 'A dark night shows the Milky Way running through it.' },
  { id: 'summertriangle', group: 'wide', kind: 'deep', faint: false, ra: 19.7 * H, dec: 30, name: 'Summer Triangle', gear: 'WIDE LENS',
    what: 'Vega, Deneb and Altair, with the Milky Way flowing between them.',
    tip: 'A wide lens. It is high overhead on summer evenings.' },
  { id: 'startrails', group: 'wide', kind: 'deep', faint: false, ra: 2.53 * H, dec: 89.26, name: 'Star trails', gear: 'WIDE LENS',
    what: 'Leave the shutter open and the stars draw circles round the Pole Star.',
    tip: 'Point north. Many 30-second frames, stacked, over an hour or more.' },
  { id: 'meteors', group: 'wide', kind: 'shower', name: 'Meteor shower', gear: 'WIDE LENS',
    what: 'Shooting stars: dust from a comet burning up as the Earth runs through it.',
    tip: 'A wide lens, frame after frame, all night. Most come after midnight.' },
  { id: 'iss', group: 'wide', kind: 'iss', name: 'Space Station pass', gear: 'ANY CAMERA',
    what: 'The Space Station crossing the sky as a bright, steady light.',
    tip: 'A tripod and a 10 to 30 second exposure draws its path as a streak.' },
];

const BY_ID = {};
TARGETS.forEach((t) => { BY_ID[t.id] = t; });
/** The target with this id, or null. */
export const target = (id) => (Object.prototype.hasOwnProperty.call(BY_ID, id) ? BY_ID[id] : null);

// ---------------------------------------------------------------- Nights
const STEP = 15 * 60000;
const SAMPLES = 96; // local noon to the next local noon
const nights = new Map();

// One night at one place: the Sun's and the Moon's height every 15 minutes from local noon
// on the given day to noon on the next, and how much of the Moon is lit. Worked out once
// and shared by every target.
function night(loc, y, m, d) {
  const t0 = new Date(y, m, d, 12).getTime();
  const key = `${loc.lat.toFixed(2)},${loc.lon.toFixed(2)},${t0}`;
  let n = nights.get(key);
  if (n) return n;
  const sun = [], moon = [];
  let minSun = 90;
  for (let k = 0; k <= SAMPLES; k++) {
    const t = new Date(t0 + k * STEP);
    const s = position('sun', t, loc.lat, loc.lon).alt;
    sun.push(s);
    if (s < minSun) minSun = s;
    moon.push(s < 0 ? position('moon', t, loc.lat, loc.lon).alt : null); // (only needed once the Sun is down)
  }
  n = { t0, sun, moon, minSun, frac: moonPhase(new Date(t0 + 12 * 3600000)).fraction };
  if (nights.size > 430) nights.clear();
  nights.set(key, n);
  return n;
}
const at = (n, k) => new Date(n.t0 + k * STEP);

// The longest unbroken stretch of the night for which ok(k) holds, at least `minLen`
// samples long: { a, b, len, peak (sample), alt, az } or null.
function longestRun(n, ok, where, minLen) {
  let best = null, start = -1;
  for (let k = 0; k <= SAMPLES + 1; k++) {
    const good = k <= SAMPLES && ok(k);
    if (good && start < 0) start = k;
    if (!good && start >= 0) {
      const len = k - start;
      if (len >= minLen && (!best || len > best.len)) best = { a: start, b: k - 1, len };
      start = -1;
    }
  }
  if (!best) return null;
  let peak = best.a, top = -99;
  for (let k = best.a; k <= best.b; k++) { const p = where(k); if (p.alt > top) { top = p.alt; peak = k; } }
  const p = where(peak);
  best.peak = peak; best.alt = p.alt; best.az = p.az;
  return best;
}

// A night's chance as the screens use it.
function chance(n, run, more) {
  let moonUp = false;
  for (let k = run.a; k <= run.b; k++) if (n.moon[k] != null && n.moon[k] > 0) moonUp = true;
  return Object.assign({
    start: at(n, run.a), end: new Date(n.t0 + run.b * STEP + STEP), best: at(n, run.peak),
    alt: run.alt, az: run.az, minutes: run.len * 15, moonLit: n.frac, moonUp,
  }, more || {});
}

// ---- something far away (a fixed place among the stars)
// How high it must be: 30° is clear of the haze, but something that never gets that high
// from here (the Lagoon, the Milky Way's middle) is taken when it is near its own highest.
export function minAltFor(tg, loc) {
  const top = 90 - Math.abs(loc.lat - tg.dec);
  return top < 12 ? null : Math.min(30, top - 6);
}
function deepChance(tg, loc, n) {
  const minAlt = minAltFor(tg, loc);
  if (minAlt == null) return null;
  // Fully dark for the faint ones (Sun 18° down); where summer nights never get that dark,
  // and for bright clusters and constellations, the Sun 12° down will do.
  let dark = tg.faint ? -18 : -12;
  if (n.minSun > dark) dark = -12;
  if (n.minSun > dark) return null;
  const memo = [];
  const where = (k) => memo[k] || (memo[k] = position({ ra: tg.ra, dec: tg.dec }, at(n, k), loc.lat, loc.lon));
  const moonOk = (k) => !tg.faint || n.frac < 0.25 || n.moon[k] == null || n.moon[k] < 0;
  const run = longestRun(n, (k) => n.sun[k] < dark && moonOk(k) && where(k).alt >= minAlt, where, 3);
  return run ? chance(n, run) : null;
}

// ---- a planet: bright enough for twilight, but it must be clear of the horizon
function planetChance(tg, loc, n) {
  const mercury = tg.body === 'mercury';
  const sunDown = mercury ? -4.5 : -6, minAlt = mercury ? 5 : 12;
  if (n.minSun > sunDown) return null;
  const memo = [];
  const where = (k) => memo[k] || (memo[k] = position(tg.body, at(n, k), loc.lat, loc.lon));
  const run = longestRun(n, (k) => n.sun[k] < sunDown && where(k).alt >= minAlt, where, mercury ? 1 : 2);
  return run ? chance(n, run) : null;
}

// ---- the Moon, at any phase: up, with the Sun down
function moonChance(loc, n) {
  const memo = [];
  const where = (k) => memo[k] || (memo[k] = position('moon', at(n, k), loc.lat, loc.lon));
  const run = longestRun(n, (k) => n.sun[k] < -4 && n.moon[k] != null && n.moon[k] > 10, where, 2);
  if (!run) return null;
  const ph = moonPhase(at(n, run.peak));
  return chance(n, run, { phase: ph.name, moonLit: ph.fraction });
}

// ---- a thin crescent in twilight (the dark side lit by the Earth)
function crescentChance(loc, n) {
  if (n.frac > 0.3) return null;
  const memo = [], lit = [];
  const where = (k) => memo[k] || (memo[k] = position('moon', at(n, k), loc.lat, loc.lon));
  const frac = (k) => (lit[k] != null ? lit[k] : (lit[k] = moonPhase(at(n, k)).fraction));
  const run = longestRun(n, (k) => n.sun[k] < -5 && n.moon[k] != null && n.moon[k] > 6 && frac(k) > 0.02 && frac(k) < 0.22, where, 2);
  if (!run) return null;
  const ph = moonPhase(at(n, run.peak));
  return chance(n, run, { phase: ph.name, moonLit: ph.fraction, evening: ph.waxing });
}

// The evening a moment belongs to: before noon it is still last night.
function eveningOf(now) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (now.getHours() < 12) d.setDate(d.getDate() - 1);
  return d;
}
// The first night from `now` on (looking `most` nights ahead) that `fn(night)` has a chance.
function firstNight(loc, now, most, fn) {
  const eve = eveningOf(now);
  for (let i = 0; i < most; i++) {
    const c = fn(night(loc, eve.getFullYear(), eve.getMonth(), eve.getDate() + i));
    if (c && c.end > now) return c;
  }
  return null;
}

/**
 * The night that is coming (or under way): when the sky is dark, and what the Moon does
 * meanwhile. { start, end, moonLit (0-1), phase, moon: 'up' | 'down' | 'sets' | 'rises',
 * moonAt (when it sets or rises) }, or null where the night never gets dark.
 */
export function tonight(loc, now = new Date()) {
  const eve = eveningOf(now);
  for (let i = 0; i < 2; i++) {
    const n = night(loc, eve.getFullYear(), eve.getMonth(), eve.getDate() + i);
    const dark = n.minSun < -18 ? -18 : n.minSun < -12 ? -12 : null;
    if (dark == null) return null;
    const run = longestRun(n, (k) => n.sun[k] < dark, (k) => ({ alt: -n.sun[k], az: 0 }), 1);
    if (!run) return null;
    const end = new Date(n.t0 + run.b * STEP + STEP);
    if (end <= now) continue; // that night is over: the next one
    const up = (k) => n.moon[k] != null && n.moon[k] > 0;
    let change = -1;
    for (let k = run.a + 1; k <= run.b; k++) if (up(k) !== up(run.a)) { change = k; break; }
    const ph = moonPhase(at(n, run.peak));
    return {
      start: at(n, run.a), end, moonLit: ph.fraction, phase: ph.name,
      moon: change < 0 ? (up(run.a) ? 'up' : 'down') : (up(run.a) ? 'sets' : 'rises'),
      moonAt: change < 0 ? null : at(n, change),
    };
  }
  return null;
}

// ---- the Sun: high enough to be clear of the trees
function sunChance(loc, now) {
  const xs = crossings('sun', now, new Date(now.getTime() + 48 * 3600000), loc.lat, loc.lon, 10);
  const up = position('sun', now, loc.lat, loc.lon).alt > 10;
  const start = up ? now : (xs.find((x) => x.up) || {}).t;
  if (!start) return null;
  const end = (xs.find((x) => !x.up && x.t > start) || {}).t || new Date(start.getTime() + 6 * 3600000);
  // Its highest: the middle of the time it spends up (near enough, and cheap).
  const rise = up ? (crossings('sun', new Date(now.getTime() - 16 * 3600000), now, loc.lat, loc.lon, 10).filter((x) => x.up).pop() || {}).t || now : start;
  const best = new Date((rise.getTime() + end.getTime()) / 2);
  const p = position('sun', best, loc.lat, loc.lon);
  return { start, end, best, alt: p.alt, az: p.az, minutes: Math.round((end - start) / 60000), day: true };
}

// ---- full Moon: the evening it rises full
function fullMoonChance(loc, now) {
  const forInstant = (t) => {
    const eve = eveningOf(t);
    const noon = new Date(eve.getFullYear(), eve.getMonth(), eve.getDate(), 12);
    const rise = (crossings('moon', noon, new Date(noon.getTime() + 24 * 3600000), loc.lat, loc.lon).find((x) => x.up) || {}).t
      || new Date(t.getTime() - 6 * 3600000);
    const set = (crossings('moon', rise, new Date(rise.getTime() + 20 * 3600000), loc.lat, loc.lon).find((x) => !x.up) || {}).t
      || new Date(rise.getTime() + 12 * 3600000);
    return { start: rise, end: set, best: rise, instant: t, moonLit: 1, phase: 'Full moon' };
  };
  let t = nextMoonPhase('full', new Date(now.getTime() - 20 * 3600000));
  let c = t && forInstant(t);
  if (c && c.end <= now) { t = nextMoonPhase('full', now); c = t && forInstant(t); }
  return c || null;
}

// ---- eclipses: from the published tables (NASA's eclipse pages), to the minute in UTC.
// Lunar: [greatest eclipse, kind]. It is seen from wherever the Moon is up at the time.
const LUNAR = [
  ['2028-01-12T04:13Z', 'PARTIAL'], ['2028-07-06T18:20Z', 'PARTIAL'], ['2028-12-31T16:52Z', 'TOTAL'],
  ['2029-06-26T03:22Z', 'TOTAL'], ['2029-12-20T22:42Z', 'TOTAL'], ['2030-06-15T18:33Z', 'PARTIAL'],
  ['2032-04-25T15:14Z', 'TOTAL'], ['2032-10-18T19:03Z', 'TOTAL'], ['2033-04-14T19:13Z', 'TOTAL'], ['2033-10-08T10:55Z', 'TOTAL'],
];
function lunarEclipseChance(loc, now) {
  for (const [iso, kind] of LUNAR) {
    const t = new Date(iso);
    if (t.getTime() + 90 * 60000 < now.getTime()) continue;
    const p = position('moon', t, loc.lat, loc.lon);
    if (p.alt < 4) continue; // the Moon is down here at the time: somebody else's eclipse
    return { start: new Date(t.getTime() - 90 * 60000), end: new Date(t.getTime() + 90 * 60000), best: t, alt: p.alt, az: p.az, eclipse: kind, moonLit: 1 };
  }
  return null;
}
// Solar: where a partial eclipse is seen depends on the place, so each carries the part of
// the world it reaches (a rough box: [south, north, west, east]) and no local clock times.
const SOLAR = [
  ['2028-01-26T15:08Z', 'PARTIAL', [24, 50, -92, -60], 'IN THE MORNING'],
  ['2029-01-14T17:14Z', 'PARTIAL', [18, 62, -130, -58], 'AROUND MIDDAY'],
];
function solarEclipseChance(loc, now) {
  for (const [iso, kind, box, when] of SOLAR) {
    const t = new Date(iso);
    if (t.getTime() + 3 * 3600000 < now.getTime()) continue;
    if (loc.lat < box[0] || loc.lat > box[1] || loc.lon < box[2] || loc.lon > box[3]) continue;
    return { start: new Date(t.getTime() - 2 * 3600000), end: new Date(t.getTime() + 2 * 3600000), best: t, eclipse: kind, when, day: true, rough: true };
  }
  return null;
}

// ---- meteor showers: [name, month, the evening of the peak night, meteors an hour at best]
const SHOWERS = [
  ['QUADRANTIDS', 1, 3, 80], ['LYRIDS', 4, 22, 18], ['ETA AQUARIIDS', 5, 5, 40], ['PERSEIDS', 8, 12, 100],
  ['ORIONIDS', 10, 21, 20], ['LEONIDS', 11, 17, 15], ['GEMINIDS', 12, 13, 120], ['URSIDS', 12, 22, 10],
];
function showerChance(loc, now) {
  const eve = eveningOf(now);
  for (const year of [eve.getFullYear(), eve.getFullYear() + 1]) {
    for (const [name, m, d, rate] of SHOWERS) {
      if (new Date(year, m - 1, d) < eve) continue;
      const n = night(loc, year, m - 1, d);
      const dark = n.minSun < -18 ? -18 : -12;
      const where = (k) => ({ alt: -n.sun[k], az: 0 }); // "best" = the darkest moment, the small hours
      const run = longestRun(n, (k) => n.sun[k] < dark, where, 2);
      if (!run) continue;
      const c = chance(n, run, { shower: name, rate });
      if (c.end > now) return c;
    }
  }
  return null;
}

/**
 * The next chance to photograph `tg` from `loc` ({lat, lon}), looking ahead from `now`:
 *   { start, end, best (Dates), alt, az (at its best), minutes, moonLit (0-1), moonUp, ... }
 * or null when there is none in the time looked at (and for the Space Station, whose passes
 * come from its own service). `never: true` on the answer means it never clears the horizon here.
 */
export function outlook(tg, loc, now = new Date()) {
  switch (tg.kind) {
    case 'sun': return sunChance(loc, now);
    case 'moon': return firstNight(loc, now, 40, (n) => moonChance(loc, n));
    case 'fullmoon': return fullMoonChance(loc, now);
    case 'crescent': return firstNight(loc, now, 45, (n) => crescentChance(loc, n));
    case 'lunareclipse': return lunarEclipseChance(loc, now);
    case 'solareclipse': return solarEclipseChance(loc, now);
    case 'planet': return firstNight(loc, now, 500, (n) => planetChance(tg, loc, n));
    case 'shower': return showerChance(loc, now);
    case 'deep':
      if (minAltFor(tg, loc) == null) return { never: true };
      return firstNight(loc, now, 400, (n) => deepChance(tg, loc, n));
    default: return null;
  }
}

/**
 * Of the chances in the `span` nights from the next one on, the best: the longest dark,
 * moonless stretch with the thing highest. Only for the stars and planets (everything else
 * has one moment). null when there is nothing to choose between.
 */
export function bestNight(tg, loc, now = new Date(), span = 30) {
  if (tg.kind !== 'deep' && tg.kind !== 'planet') return null;
  const first = outlook(tg, loc, now);
  if (!first || first.never) return null;
  const eve = eveningOf(first.start);
  let best = null, top = -1;
  for (let i = 0; i < span; i++) {
    const n = night(loc, eve.getFullYear(), eve.getMonth(), eve.getDate() + i);
    const c = tg.kind === 'deep' ? deepChance(tg, loc, n) : planetChance(tg, loc, n);
    if (!c || c.end <= now) continue;
    const score = Math.min(c.minutes, 300) / 3 + c.alt + (c.moonUp ? 0 : 20) - c.moonLit * 20;
    if (score > top + 0.5) { top = score; best = c; }
  }
  return best && Math.abs(best.start - first.start) > 6 * 3600000 ? best : null;
}

/**
 * When a planet is next at its best: an outer planet opposite the Sun (closest, brightest,
 * up all night), an inner one at its widest from the Sun. { date, kind: 'opposition' |
 * 'elongation', evening } or null. Looked for day by day, up to 800 days ahead.
 */
export function planetBest(body, now = new Date()) {
  const inner = body === 'mercury' || body === 'venus';
  const day = (i) => new Date(now.getTime() + i * 86400000);
  let a = sunDistance(body, day(0)), b = sunDistance(body, day(1));
  for (let i = 2; i < 800; i++) {
    const c = sunDistance(body, day(i));
    if (b >= a && b > c && (inner ? b > 15 : b > 150)) {
      const date = day(i - 1);
      const east = ((planetEcliptic(body, date).lon - sunEcliptic(date).lon) % 360 + 360) % 360 < 180;
      return { date, kind: inner ? 'elongation' : 'opposition', evening: east };
    }
    a = b; b = c;
  }
  return null;
}

// ---------------------------------------------------------------- Clouds
const CLOUD_KEY = 'scrapbook.clouds.v1';
const HOUR = 3600000;
/**
 * The cloud forecast for the coming week, hour by hour: { time: [ms], cloud: [%], at } or
 * null. Asked for at most every two hours; with the internet away the last one is used
 * for as long as it still reaches ahead.
 */
export async function getClouds(loc) {
  let kept = null;
  try { kept = JSON.parse(localStorage.getItem(CLOUD_KEY) || 'null'); } catch (e) { kept = null; }
  if (kept && !(kept.lat === loc.lat && kept.lon === loc.lon && Array.isArray(kept.time) && Array.isArray(kept.cloud))) kept = null;
  if (kept && Date.now() - kept.at < 2 * HOUR) return kept;
  try {
    const url = new URL('https://api.open-meteo.com/v1/forecast');
    url.search = new URLSearchParams({ latitude: loc.lat, longitude: loc.lon, timezone: 'UTC', hourly: 'cloud_cover', forecast_days: 8 });
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error('clouds');
    const d = await res.json();
    const data = { lat: loc.lat, lon: loc.lon, at: Date.now(), time: d.hourly.time.map((t) => new Date(`${t}Z`).getTime()), cloud: d.hourly.cloud_cover.map(Number) };
    if (!data.time.length || data.time.some((t) => !isFinite(t))) throw new Error('clouds');
    try { localStorage.setItem(CLOUD_KEY, JSON.stringify(data)); } catch (e) { /* storage full */ }
    return data;
  } catch (e) {
    return kept || null;
  }
}
/** The average cloud (0-100) the forecast gives between two moments, or null when it doesn't reach. */
export function cloudsBetween(c, start, end) {
  if (!c || !c.time || !c.time.length) return null;
  const a = start.getTime() - HOUR / 2, b = end.getTime() + HOUR / 2;
  if (b > c.time[c.time.length - 1] + HOUR || a < c.time[0] - HOUR) return null;
  let sum = 0, n = 0;
  for (let i = 0; i < c.time.length; i++) {
    if (c.time[i] >= a && c.time[i] <= b && isFinite(c.cloud[i])) { sum += c.cloud[i]; n++; }
  }
  return n ? sum / n : null;
}
/** A cloud percentage in words. */
export const cloudWords = (pct) => (pct < 20 ? 'CLEAR' : pct < 45 ? 'MOSTLY CLEAR' : pct < 75 ? 'PARTLY CLOUDY' : 'CLOUDY');

// ---------------------------------------------------------------- The slots
// { shots: { m31: [{ p: '<photo id>', at: <when it was put in> }] } }, the newest first.
const KEY = 'scrapbook.v1';
const MOST = 12; // photos in one slot

function read() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (d && d.shots && typeof d.shots === 'object') return d;
  } catch (e) { /* start again */ }
  return { shots: {} };
}
function write(d) {
  let ok = true;
  try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { ok = false; }
  try { dispatchEvent(new Event('scrapbook-changed')); } catch (e) { /* not in a browser */ }
  return ok;
}
const clean = (list) => (Array.isArray(list) ? list.filter((s) => s && typeof s.p === 'string' && s.p) : []);

/** The photos in a slot, the newest first: [{ p: photo id, at }]. */
export const shots = (id) => (target(id) ? clean(read().shots[id]) : []);
/** Every slot that has something in it: { id: [{ p, at }] }. */
export function allShots() {
  const all = read().shots, out = {};
  TARGETS.forEach((t) => { const list = clean(all[t.id]); if (list.length) out[t.id] = list; });
  return out;
}
/** Put a photo in a slot (it goes to the front). False when it couldn't be saved. */
export function addShot(id, photoId) {
  if (!target(id) || typeof photoId !== 'string' || !photoId) return false;
  const d = read();
  d.shots[id] = [{ p: photoId, at: Date.now() }].concat(clean(d.shots[id]).filter((s) => s.p !== photoId)).slice(0, MOST);
  return write(d);
}
/** Take a photo out of a slot (the picture stays in the tablet's album). */
export function removeShot(id, photoId) {
  const d = read();
  if (!target(id) || !d.shots[id]) return false;
  d.shots[id] = clean(d.shots[id]).filter((s) => s.p !== photoId);
  if (!d.shots[id].length) delete d.shots[id];
  return write(d);
}
