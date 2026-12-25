// node tools/sim/scrapbook-test.mjs
//
// Checks what Tom's astro scrapbook says about when to photograph things
// (js/services/scrapbook.js). Two kinds of check:
//  - the rules, tested from outside: at the "best" moment of every chance it offers, on a
//    spread of dates, the Sun really is far enough down, the thing really is high enough,
//    and for the faint ones the Moon really is down or thin (worked out here straight from
//    js/services/astro.js, which has its own test against published figures);
//  - known answers: dates every almanac lists (oppositions, a full Moon, eclipses from
//    NASA's tables, meteor shower peaks) and what any stargazer knows (Orion is a winter
//    sight, the Lagoon a summer one, a bright Moon hides galaxies).
// Then the slots themselves: photos go in and come out, and rubbish in storage does no harm.
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';

process.env.TZ = 'America/New_York';
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); } };
const A = await import(pathToFileURL(resolve(ROOT, 'js/services/astro.js')).href);
const S = await import(pathToFileURL(resolve(ROOT, 'js/services/scrapbook.js')).href);

let fails = 0, count = 0;
function check(name, ok, detail) {
  count++;
  if (!ok) { fails++; console.log(`FAIL  ${name}${detail ? '  (' + detail + ')' : ''}`); }
}
const D = (s) => new Date(s);
const days = (a, b) => (a - b) / 86400000;
const NY = { lat: 40.7128, lon: -74.006 };
const T = (id) => S.target(id);

// ---- every slot is whole
{
  const ids = new Set();
  for (const t of S.TARGETS) {
    check(`${t.id} has a name, a group, a line on what it is and a tip`, !!(t.name && t.what && t.tip && t.gear && S.GROUPS.some(([g]) => g === t.group)));
    check(`${t.id} is listed once`, !ids.has(t.id)); ids.add(t.id);
    if (t.kind === 'deep') check(`${t.id} has a place in the sky`, t.ra >= 0 && t.ra < 360 && t.dec >= -90 && t.dec <= 90 && typeof t.faint === 'boolean', `${t.ra}, ${t.dec}`);
  }
  check('every group has slots', S.GROUPS.every(([g]) => S.TARGETS.some((t) => t.group === g)));
  check('an unknown slot is nobody', S.target('constructor') === null && S.target('') === null && S.target('m31').name === 'Andromeda Galaxy');
}

// ---- the rules hold at the best moment of every chance, on a spread of dates and places
for (const loc of [NY, { lat: 41.58, lon: -73.41 }, { lat: 43.4, lon: -86.0 }]) {
  for (const from of ['2026-12-25T16:30:00-05:00', '2027-03-10T03:00:00-05:00', '2027-06-21T12:00:00-04:00', '2027-09-15T22:30:00-04:00']) {
    const now = D(from);
    for (const t of S.TARGETS) {
      if (t.kind === 'iss') continue;
      const c = S.outlook(t, loc, now);
      const where = `${t.id} from ${from.slice(0, 10)} at ${loc.lat}`;
      if (!c) { check(`${where}: has a chance`, t.kind === 'solareclipse' || t.kind === 'lunareclipse', 'none found'); continue; }
      if (c.never) { check(`${where}: can be seen from here`, false, 'never'); continue; }
      check(`${where}: is still to come and in order`, c.end > now && c.start < c.end && c.best >= c.start && c.best <= c.end, `${c.start.toISOString()} .. ${c.end.toISOString()}`);
      const sun = A.sunAlt(c.best, loc.lat, loc.lon);
      if (t.kind === 'deep') {
        const alt = A.position({ ra: t.ra, dec: t.dec }, c.best, loc.lat, loc.lon).alt;
        const moon = A.position('moon', c.best, loc.lat, loc.lon).alt;
        const lit = A.moonPhase(c.best).fraction;
        check(`${where}: the sky is dark`, sun < (t.faint ? -17.9 : -11.9), `Sun ${sun.toFixed(1)}°`);
        check(`${where}: it is high enough`, alt >= S.minAltFor(t, loc) - 0.01, `${alt.toFixed(1)}°`);
        if (t.faint) check(`${where}: the Moon is out of the way`, moon < 0.5 || lit < 0.27, `Moon ${moon.toFixed(1)}° up, ${Math.round(lit * 100)}% lit`);
        check(`${where}: lasts three quarters of an hour or more`, c.minutes >= 45, `${c.minutes} min`);
      } else if (t.kind === 'planet') {
        const alt = A.position(t.body, c.best, loc.lat, loc.lon).alt;
        check(`${where}: the Sun is down and it is up`, sun < -4.4 && alt >= (t.body === 'mercury' ? 5 : 12) - 0.01, `Sun ${sun.toFixed(1)}°, planet ${alt.toFixed(1)}°`);
      } else if (t.kind === 'moon' || t.kind === 'crescent') {
        const alt = A.position('moon', c.best, loc.lat, loc.lon).alt;
        check(`${where}: the Moon is up in a dark enough sky`, sun < -3.9 && alt > 5.9, `Sun ${sun.toFixed(1)}°, Moon ${alt.toFixed(1)}°`);
        if (t.kind === 'crescent') check(`${where}: it is a thin crescent`, c.moonLit > 0.015 && c.moonLit < 0.23, `${Math.round(c.moonLit * 100)}% lit`);
      } else if (t.kind === 'sun') {
        check(`${where}: the Sun is up`, sun > 9.9, `${sun.toFixed(1)}°`);
      }
    }
  }
}

// ---- known answers
{
  // A bright Moon hides galaxies: full Moon was 2026-12-24 01:28 UTC, up all night.
  const c = S.outlook(T('m31'), NY, D('2026-12-23T16:30:00-05:00'));
  check('Andromeda waits for the full Moon of 24 Dec 2026 to get out of the way', c && c.start > D('2026-12-25T12:00:00-05:00') && c.start < D('2026-12-29T12:00:00-05:00'), c && c.start.toISOString());
  // ...and at new Moon in autumn it is up for hours, almost overhead.
  const d = S.outlook(T('m31'), NY, D('2026-10-10T15:00:00-04:00'));
  check('Andromeda at the October new Moon: that night, for hours, nearly overhead', d && days(d.start, D('2026-10-10T15:00:00-04:00')) < 0.5 && d.minutes >= 300 && d.alt > 85, d && `${d.start.toISOString()}, ${d.minutes} min, ${d.alt.toFixed(0)}°`);
}
{
  // Orion is a winter sight: from midsummer the first dark-sky view is before dawn in early autumn.
  const c = S.outlook(T('m42'), NY, D('2027-06-21T12:00:00-04:00'));
  check('the Orion Nebula comes back before dawn in late summer or early autumn', c && c.start > D('2027-08-15') && c.start < D('2027-10-10') && c.start.getHours() < 7, c && c.start.toString());
  const w = S.outlook(T('m42'), NY, D('2027-01-08T15:00:00-05:00'));
  check('the Orion Nebula in January: that evening', w && days(w.start, D('2027-01-08T15:00:00-05:00')) < 0.5 && w.start.getHours() >= 17, w && w.start.toString());
}
{
  // The Lagoon is a summer sight, and low: never much above 25° from New York.
  const c = S.outlook(T('m8'), NY, D('2026-12-25T16:30:00-05:00'));
  check('the Lagoon Nebula is months away in December (spring mornings)', c && c.start > D('2027-03-01') && c.start < D('2027-05-15'), c && c.start.toString());
  const s = S.outlook(T('m8'), NY, D('2027-07-04T15:00:00-04:00'));
  check('the Lagoon Nebula on a moonless July night: that night, low in the south', s && days(s.start, D('2027-07-04T15:00:00-04:00')) < 0.6 && s.alt < 26 && s.az > 150 && s.az < 210, s && `${s.start.toString()} ${s.alt.toFixed(0)}° az ${s.az.toFixed(0)}`);
  check('something far in the southern sky never rises here', S.outlook({ id: 'x', kind: 'deep', faint: true, ra: 80, dec: -70 }, NY, D('2027-01-01')).never === true);
  check('the Pole Star turns all night, all year', S.outlook(T('startrails'), NY, D('2027-06-21T12:00:00-04:00')).minutes >= 240);
}
{
  // The Sun.
  const noon = D('2026-12-25T12:00:00-05:00');
  const c = S.outlook(T('sun'), NY, noon);
  check('the Sun at noon: now, until mid-afternoon', c && c.start.getTime() === noon.getTime() && c.end.getHours() >= 15 && c.end.getHours() <= 16, c && c.end.toString());
  const n = S.outlook(T('sun'), NY, D('2026-12-25T02:00:00-05:00'));
  check('the Sun at 2 AM: this morning', n && n.start.getDate() === 25 && n.start.getHours() >= 8 && n.start.getHours() <= 9, n && n.start.toString());
}
{
  // Full Moon 2027-01-22 12:17 UTC; it rises full on the evening of the 21st in New York.
  const c = S.outlook(T('fullmoon'), NY, D('2026-12-25T16:30:00-05:00'));
  check('the next full Moon after Christmas 2026 is 22 Jan 2027 12:17 UTC', c && Math.abs(c.instant - D('2027-01-22T12:17Z')) < 150 * 60000, c && c.instant.toISOString());
  check('...rising on the evening of the 21st', c && c.start.getDate() === 21 && c.start.getHours() >= 15 && c.start.getHours() <= 17, c && c.start.toString());
  const on = S.outlook(T('fullmoon'), NY, D('2027-01-21T22:00:00-05:00'));
  check('on that night it is "now"', on && on.start <= D('2027-01-21T22:00:00-05:00') && Math.abs(on.instant - c.instant) < 120000, on && `${on.start} ${on.instant.toISOString()}`);
}
{
  // Eclipses (NASA): the lunar ones are seen wherever the Moon is up.
  const ny = S.outlook(T('lunareclipse'), NY, D('2026-12-25T16:30:00-05:00'));
  check('next lunar eclipse from New York: 12 Jan 2028 04:13 UTC (the evening of the 11th)', ny && ny.best.toISOString().slice(0, 16) === '2028-01-12T04:13' && ny.best.getDate() === 11, ny && ny.best.toISOString());
  const after = S.outlook(T('lunareclipse'), NY, D('2028-02-01'));
  check('...and the one after that seen from New York is the total eclipse of 26 Jun 2029', after && after.best.toISOString().slice(0, 10) === '2029-06-26' && after.eclipse === 'TOTAL', after && after.best.toISOString());
  const syd = S.outlook(T('lunareclipse'), { lat: -33.87, lon: 151.21 }, D('2028-02-01'));
  check('from Sydney it is the one of 6 Jul 2028, which New York misses', syd && syd.best.toISOString().slice(0, 10) === '2028-07-06', syd && syd.best.toISOString());
  const sol = S.outlook(T('solareclipse'), NY, D('2026-12-25T16:30:00-05:00'));
  check('next solar eclipse from New York: the partial one of 26 Jan 2028', sol && sol.best.toISOString().slice(0, 10) === '2028-01-26' && sol.eclipse === 'PARTIAL');
  check('nothing is claimed for a place the table does not cover', S.outlook(T('solareclipse'), { lat: 51.5, lon: -0.1 }, D('2026-12-25')) === null);
}
{
  // Planets at their best (the dates every almanac lists).
  const near = (got, want, tol) => got && Math.abs(days(got.date, D(want))) <= tol;
  const now = D('2026-12-25T16:30:00-05:00');
  const mars = S.planetBest('mars', now), jup = S.planetBest('jupiter', now), ven = S.planetBest('venus', now);
  check('Mars at opposition 19 Feb 2027', near(mars, '2027-02-19T12:00Z', 1.5) && mars.kind === 'opposition', mars && mars.date.toISOString());
  check('Jupiter at opposition 10-11 Feb 2027', near(jup, '2027-02-11T00:00Z', 1.5) && jup.kind === 'opposition', jup && jup.date.toISOString());
  check('Venus widest in the morning sky 3 Jan 2027', near(ven, '2027-01-03T12:00Z', 3) && ven.kind === 'elongation' && ven.evening === false, ven && ven.date.toISOString());
  const sat = S.planetBest('saturn', D('2026-06-01'));
  check('Saturn at opposition 4 Oct 2026', near(sat, '2026-10-04T12:00Z', 1.5), sat && sat.date.toISOString());
  // In the weeks around opposition a planet is up most of the night.
  const j = S.outlook(T('jupiter'), NY, D('2027-02-10T15:00:00-05:00'));
  check('Jupiter at opposition is up most of the night', j && j.minutes >= 540, j && `${j.minutes} min`);
}
{
  // Meteor showers.
  const q = S.outlook(T('meteors'), NY, D('2026-12-25T16:30:00-05:00'));
  check('after Christmas the next shower is the Quadrantids, night of 3 Jan', q && q.shower === 'QUADRANTIDS' && q.start.getMonth() === 0 && q.start.getDate() === 3, q && `${q.shower} ${q.start}`);
  const p = S.outlook(T('meteors'), NY, D('2027-08-01T12:00:00-04:00'));
  check('in August it is the Perseids, night of the 12th', p && p.shower === 'PERSEIDS' && p.start.getDate() === 12 && p.rate === 100);
  const on = S.outlook(T('meteors'), NY, D('2027-08-13T02:00:00-04:00'));
  check('at 2 AM on the 13th it is still the Perseids', on && on.shower === 'PERSEIDS' && on.start <= D('2027-08-13T02:00:00-04:00'));
}
{
  // Tonight's dark hours agree with astro.js's own twilight times.
  const now = D('2026-12-25T16:30:00-05:00');
  const t = S.tonight(NY, now);
  const dusk = A.sunTimes(now, NY.lat, NY.lon).darkStart;
  const dawn = A.sunTimes(D('2026-12-26T12:00:00-05:00'), NY.lat, NY.lon).darkEnd;
  check('tonight is dark from the end of twilight', t && Math.abs(t.start - dusk) <= 16 * 60000, t && `${t.start} vs ${dusk}`);
  check('...to its start again in the morning', t && Math.abs(t.end - dawn) <= 16 * 60000, t && `${t.end} vs ${dawn}`);
  check('the Moon that night is nearly full and comes up after dark', t && t.moonLit > 0.9 && t.moon === 'rises', t && `${t.moonLit} ${t.moon}`);
  const late = S.tonight(NY, D('2026-12-26T08:00:00-05:00'));
  check('after sunrise "tonight" is the coming night', late && late.start > D('2026-12-26T12:00:00-05:00'));
  const best = S.bestNight(T('m31'), NY, now);
  check('the best night for Andromeda in the month ahead is a longer, later one', best && best.minutes > S.outlook(T('m31'), NY, now).minutes, best && `${best.start} ${best.minutes}`);
}
{
  // Clouds.
  const t0 = D('2027-01-01T00:00Z').getTime();
  const c = { time: Array.from({ length: 48 }, (_, i) => t0 + i * 3600000), cloud: Array.from({ length: 48 }, (_, i) => (i < 24 ? 10 : 90)) };
  check('the cloud for a stretch is the average of its hours', Math.round(S.cloudsBetween(c, new Date(t0 + 2 * 3600000), new Date(t0 + 6 * 3600000))) === 10
    && Math.round(S.cloudsBetween(c, new Date(t0 + 30 * 3600000), new Date(t0 + 33 * 3600000))) === 90);
  check('beyond the forecast there is no answer', S.cloudsBetween(c, new Date(t0 + 60 * 3600000), new Date(t0 + 62 * 3600000)) === null && S.cloudsBetween(null, new Date(t0), new Date(t0)) === null);
  check('cloud in words', S.cloudWords(5) === 'CLEAR' && S.cloudWords(30) === 'MOSTLY CLEAR' && S.cloudWords(60) === 'PARTLY CLOUDY' && S.cloudWords(90) === 'CLOUDY');
}
{
  // The slots.
  check('an empty book', S.shots('m31').length === 0 && Object.keys(S.allShots()).length === 0);
  check('a photo goes in', S.addShot('m31', 'a') && S.shots('m31').length === 1 && S.shots('m31')[0].p === 'a');
  S.addShot('m31', 'b');
  check('the newest is first', S.shots('m31').map((s) => s.p).join() === 'b,a');
  S.addShot('m31', 'a');
  check('the same photo is not in a slot twice', S.shots('m31').map((s) => s.p).join() === 'a,b');
  check('no slot, no photo', !S.addShot('nope', 'a') && !S.addShot('m31', '') && !S.addShot('constructor', 'a') && !S.addShot('m31', 7));
  S.addShot('jupiter', 'a');
  check('one photo can sit in two slots', Object.keys(S.allShots()).sort().join() === 'jupiter,m31');
  S.removeShot('m31', 'a');
  check('a photo comes out', S.shots('m31').map((s) => s.p).join() === 'b' && S.shots('jupiter').length === 1);
  S.removeShot('m31', 'b');
  check('an emptied slot is empty', S.shots('m31').length === 0 && !('m31' in S.allShots()));
  for (let i = 0; i < 20; i++) S.addShot('moon', `p${i}`);
  check('a slot holds twelve at most, the newest', S.shots('moon').length === 12 && S.shots('moon')[0].p === 'p19');
  for (const junk of ['not json', '{"shots":7}', '{"shots":{"m31":"x","moon":[null,{"p":5},{"p":"ok"}]}}', 'null', '[]']) {
    store.set('scrapbook.v1', junk);
    let ok = true;
    try { ok = Array.isArray(S.shots('m31')) && S.shots('m31').length === 0 && S.shots('moon').every((s) => typeof s.p === 'string') && typeof S.allShots() === 'object'; } catch (e) { ok = false; }
    check(`rubbish in storage does no harm: ${junk.slice(0, 20)}`, ok);
  }
}

console.log(fails ? `\n${fails} of ${count} failed` : `all ${count} scrapbook checks pass`);
process.exit(fails ? 1 : 0);
