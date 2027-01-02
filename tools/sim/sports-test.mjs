import { readFileSync } from 'node:fs';

const store = {};
globalThis.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem(k, v) { store[k] = String(v); }, removeItem(k) { delete store[k]; } };
globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.dispatchEvent = () => {};
const s = await import(new URL('../../js/services/sports.js', import.meta.url));
const { TEAMS } = await import(new URL('../../js/services/sports-teams.js', import.meta.url));

let bad = 0;
let n = 0;
function check(name, got, want) {
  n++;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) { bad++; console.log(`FAIL  ${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); } else console.log(`ok    ${name}`);
}
const at = (d, h, min = 0) => new Date(2026, 11, d, h, min).getTime();
const NOW = at(30, 19, 42);
const event = (id, when, state, shortDetail, away, home) => ({
  id, date: new Date(when).toISOString(), status: { type: { state, shortDetail } },
  competitions: [{ competitors: [{ homeAway: 'home', score: '94', team: { id: String(home), abbreviation: 'HOM' } }, { homeAway: 'away', score: '88', team: { id: String(away), abbreviation: 'AWY' } }] }],
});
const nba = s.readGames('nba', { events: [
  event('1', at(30, 18), 'in', '6:18 - 4th', 4, 2), event('2', at(30, 21), 'pre', '12/30 - 9:00 PM EST', 13, 7),
  event('3', at(29, 21), 'post', 'Final', 4, 1), event('4', at(30, 18), 'post', 'Postponed', 8, 9),
] });
const nfl = s.readGames('nfl', { events: [event('5', new Date(2027, 0, 3, 13).getTime(), 'pre', '1/3 - 1:00 PM EST', 3, 9)] });
const mlb = s.readGames('mlb', { events: [event('6', new Date(2027, 1, 19, 13).getTime(), 'pre', 'TBD', 17, 5)] });
const all = nba.concat(nfl, mlb);
const ids = (mode, leagues = [], teams = [], list = all) => s.chooseGames(list, { mode, leagues, teams }, NOW).map((g) => g.id);

check('a postponed game is left out', nba.map((g) => g.id), ['nba:1', 'nba:2', 'nba:3']);
check('away and home are the right way round', [nba[0].away.id, nba[0].away.score, nba[0].home.id, nba[0].home.score], [4, '88', 2, '94']);
check('an empty answer is no games', s.readGames('nba', null), []);
check('on now: only live games', ids('live'), ['nba:1']);
check('nothing live: today’s next games, not next week’s or February’s', ids('live', [], [], all.slice(1)), ['nba:2']);
check('nothing live or coming today: the last finals', ids('live', [], [], all.slice(2)), ['nba:3']);
check('on now keeps to the picked sports', ids('live', ['nfl']), []);
check('my teams: live first, then coming, then finished', ids('mine', ['nba', 'nfl'], ['nfl:3', 'nba:4', 'nba:7']), ['nba:1', 'nba:2', 'nfl:5', 'nba:3']);
check('my teams: the same number in another league is another team', ids('mine', ['nba'], ['nba:3']), []);
check('a final more than a day old is gone', s.chooseGames(all.slice(2), { mode: 'live', leagues: [], teams: [] }, at(30, 22)), []);
check('off is off', ids('off'), []);
check('live words', s.gameWords(nba[0], NOW), ['4th', '6:18']);
check('coming today', s.gameWords(nba[1], NOW), ['Today', '9:00 PM']);
check('coming on Sunday', s.gameWords(nfl[0], NOW), ['Sun', '1:00 PM']);
check('finished', s.gameWords(nba[2], NOW), ['Final', '']);
check('live games are looked at every minute', s.nextLook(nba, NOW, false) - NOW, 60000);
check('and every ten on a hotspot', s.nextLook(nba, NOW, true) - NOW, 600000);
check('nothing for weeks: every half hour', s.nextLook(mlb, NOW, false) - NOW, 1800000);
check('about to start: looks when it starts', s.nextLook(nba.slice(1), at(30, 20, 50), false), at(30, 21));

check('starts on what’s playing, nobody asked yet', [s.sports(), s.sportsAsked()], [{ mode: 'live', leagues: [], teams: [] }, false]);
s.saveSports({ mode: 'mine', leagues: ['nba', 'nfl'], teams: ['nba:4'] });
s.setSportsAsked();
check('remembers the picks', [s.sports(), s.sportsAsked()], [{ mode: 'mine', leagues: ['nfl', 'nba'], teams: ['nba:4'] }, true]);
store['sports.v1'] = '{broken';
check('a broken save starts over', s.sports().mode, 'live');
for (const l of s.LEAGUES) check(`${l.name}: no team twice`, new Set(TEAMS[l.id].map((t) => t[0])).size, TEAMS[l.id].length);

const read = (p) => readFileSync(new URL(`../../js/${p}`, import.meta.url), 'utf8');
const app = read('app.js');
const names = (map) => new RegExp(`const ${map} = \\{([\\s\\S]*?)\\};`).exec(app)[1];
check('Sports is a kitchen screen only', ['FAMILY', 'TOM', 'BOTH'].map((m) => /\bsports:/.test(names(m))), [true, false, false]);
check('the flight deck turns #/sports away', /profile === 'tom' && \{[^}]*sports: homeRoute/.test(app), true);
check('the popup is never for the flight deck', /profile !== 'tom' && name === homeRoute[^\n]*name = 'sports'/.test(app), true);
check('no sports in the flight deck’s settings', /'sports'/.test(/const SECTIONS = DECK \? \[([\s\S]*?)\] : \[/.exec(read('screens/settings.js'))[1]), false);
for (const k of names('TOM').match(/[a-z]+(?=:)/g).filter((x) => x !== 'settings')) check(`no sports on the deck’s ${k}`, /sports/.test(read(`screens/${k}.js`)), false);

console.log(bad ? `\n${bad} of ${n} wrong` : `${n}/${n} right`);
process.exit(bad ? 1 : 0);
