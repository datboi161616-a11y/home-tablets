import { TEAMS } from './sports-teams.js';
import { metered } from './metered.js';
import { timeText } from './display.js';

const KEY = 'sports.v1';
const ASKED_KEY = 'sports.asked.v1';
const FEED = 'https://site.api.espn.com/apis/site/v2/sports/';
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

export const LEAGUES = [
  { id: 'nfl', name: 'NFL', what: 'Football', path: 'football/nfl' },
  { id: 'nba', name: 'NBA', what: 'Basketball', path: 'basketball/nba' },
  { id: 'mlb', name: 'MLB', what: 'Baseball', path: 'baseball/mlb' },
  { id: 'nhl', name: 'NHL', what: 'Hockey', path: 'hockey/nhl' },
  { id: 'cfb', name: 'College football', what: 'NCAA', path: 'football/college-football' },
  { id: 'cbb', name: 'College basketball', what: 'NCAA men', path: 'basketball/mens-college-basketball' },
  { id: 'wnba', name: 'WNBA', what: 'Basketball', path: 'basketball/wnba' },
  { id: 'mls', name: 'MLS', what: 'Soccer', path: 'soccer/usa.1' },
  { id: 'epl', name: 'Premier League', what: 'Soccer', path: 'soccer/eng.1' },
];
const COLLEGE = ['cfb', 'cbb'];

export const leagueLogo = (id, size) => `<i class="sp-logo" aria-hidden="true" style="width:${size}px;height:${size}px;background-image:url(data/sports/leagues.png);background-size:${size * 9}px ${size}px;background-position:${-size * LEAGUES.findIndex((l) => l.id === id)}px 0"></i>`;
export function teamLogo(league, team, size) {
  const at = COLLEGE.includes(league) ? -1 : TEAMS[league].findIndex((t) => t[0] === team);
  if (at < 0) {
    return COLLEGE.includes(league)
      ? `<img class="sp-logo" alt="" loading="lazy" width="${size}" height="${size}" src="https://a.espncdn.com/combiner/i?img=/i/teamlogos/ncaa/500-dark/${team}.png&amp;w=96&amp;h=96&amp;transparent=true">`
      : leagueLogo(league, size);
  }
  return `<i class="sp-logo" aria-hidden="true" style="width:${size}px;height:${size}px;background-image:url(data/sports/${league}.png);background-size:${size * 8}px auto;background-position:${-size * (at % 8)}px ${-size * Math.floor(at / 8)}px"></i>`;
}

export function sports() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { }
  s = s || {};
  return {
    mode: ['mine', 'off'].includes(s.mode) ? s.mode : 'live',
    leagues: LEAGUES.map((l) => l.id).filter((id) => (s.leagues || []).includes(id)),
    teams: (s.teams || []).filter((t) => TEAMS[String(t).split(':')[0]]),
  };
}
export function saveSports(change) {
  try { localStorage.setItem(KEY, JSON.stringify(Object.assign(sports(), change))); } catch (e) { }
}
export function sportsAsked() {
  try { return localStorage.getItem(ASKED_KEY) === '1'; } catch (e) { return true; }
}
export function setSportsAsked() {
  try { localStorage.setItem(ASKED_KEY, '1'); } catch (e) { }
}

export function readGames(league, feed) {
  return ((feed && feed.events) || []).map((e) => {
    const c = (e.competitions && e.competitions[0]) || {};
    const type = (e.status && e.status.type) || {};
    const side = (which) => {
      const t = (c.competitors || []).find((x) => x.homeAway === which);
      return t && t.team ? { id: +t.team.id, ab: String(t.team.abbreviation || t.team.shortDisplayName || ''), score: String(t.score == null ? '' : t.score) } : null;
    };
    return { id: `${league}:${e.id}`, league, at: new Date(e.date).getTime(), state: type.state, detail: String(type.shortDetail || ''), away: side('away'), home: side('home') };
  }).filter((g) => g.away && g.home && g.at && ['pre', 'in', 'post'].includes(g.state) && !/postponed|cancel/i.test(g.detail));
}

const byTime = (a, b) => a.at - b.at;
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
export function chooseGames(all, s, now = Date.now()) {
  if (s.mode === 'off') return [];
  if (s.mode === 'mine') {
    const mine = (g) => s.teams.includes(`${g.league}:${g.away.id}`) || s.teams.includes(`${g.league}:${g.home.id}`);
    const rank = { in: 0, pre: 1, post: 2 };
    return all.filter((g) => mine(g) && (g.state === 'in' || (g.state === 'pre' ? g.at < now + 7 * 24 * HOUR : g.at > now - 24 * HOUR)))
      .sort((a, b) => rank[a.state] - rank[b.state] || byTime(a, b));
  }
  const ours = all.filter((g) => !s.leagues.length || s.leagues.includes(g.league));
  const live = ours.filter((g) => g.state === 'in');
  if (live.length) return live;
  const next = ours.filter((g) => g.state === 'pre' && g.at > now - HOUR && sameDay(g.at, now)).sort(byTime);
  return next.length ? next : ours.filter((g) => g.state === 'post' && g.at > now - 24 * HOUR).sort(byTime);
}

export function gameWords(g, now = Date.now()) {
  if (g.state === 'pre') {
    const d = new Date(g.at);
    return [sameDay(g.at, now) ? 'Today' : d.toLocaleDateString('en-US', { weekday: 'short' }), timeText(d)];
  }
  const parts = g.detail.split(' - ');
  return g.state === 'in' && parts.length === 2 ? [parts[1], parts[0]] : [g.detail, ''];
}

const kept = {};
export function nextLook(games, now, slow) {
  if (games.some((g) => g.state === 'in')) return now + (slow ? 10 : 1) * MINUTE;
  const starts = games.filter((g) => g.state === 'pre' && g.at > now - HOUR).map((g) => g.at);
  return Math.max(now + (slow ? 10 : 2) * MINUTE, Math.min(now + 30 * MINUTE, ...starts));
}
async function look(league) {
  try {
    const res = await fetch(`${FEED}${league.path}/scoreboard`, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error('scores failed');
    const games = readGames(league.id, await res.json());
    kept[league.id] = { at: Date.now(), next: nextLook(games, Date.now(), metered()), games };
  } catch (e) {
    kept[league.id] = Object.assign({ at: 0, games: [] }, kept[league.id], { next: Date.now() + 3 * MINUTE });
  }
}

export function watchGames(show) {
  let on = true;
  let busy = false;
  const s = sports();
  const wanted = LEAGUES.filter((l) => (s.mode === 'mine' ? s.teams.some((t) => t.split(':')[0] === l.id) : s.mode === 'live' && (!s.leagues.length || s.leagues.includes(l.id))));
  const tell = () => {
    const now = Date.now();
    const all = wanted.reduce((list, l) => {
      const k = kept[l.id];
      return k ? list.concat(k.games.filter((g) => g.state !== 'in' || now - k.at < 15 * MINUTE)) : list;
    }, []);
    show(chooseGames(all, s, now));
  };
  const round = async () => {
    if (busy || !on || document.hidden) return;
    busy = true;
    for (const l of wanted) {
      if (!on) break;
      if (!kept[l.id] || kept[l.id].next <= Date.now()) await look(l);
    }
    busy = false;
    if (on) tell();
  };
  tell();
  round();
  const timer = setInterval(round, 20 * 1000);
  return () => { on = false; clearInterval(timer); };
}
