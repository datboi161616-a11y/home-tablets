// Tom's spotter's log: every kind of aircraft that has passed within 25 miles of the house,
// kept on this screen only. aircraft.js says what is up there now ('planes-seen', from
// the live feed only); here each aircraft is counted once a day, by its kind. A kind never logged
// before gets a card on whatever view is up, and the log itself is js/screens/spotlog.js.
import { getLocation } from './location.js';
import { getAircraft, typeName, kindOf, interest } from './aircraft.js';

// { since, day, today: [hex], kinds: { 'AIRBUS A380': { n, first, last, hex, kind, photo } } }
const KEY = 'spotlog.v1';
const CHECK_MS = 5 * 60 * 1000;          // a plane takes about that long to cross the circle
const SETTLING_MS = 24 * 60 * 60 * 1000; // on the first day everything is new: no cards yet
const CARD_MS = 10 * 60 * 1000;

function read() {
  try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (d && d.kinds) return d; } catch (e) { /* start again */ }
  return { since: Date.now(), kinds: {} };
}
const write = (d) => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* storage full or off */ } };

/** Every kind logged, the newest find first: [{ name, n, first, last, hex, kind, photo }]. */
export function logged() {
  const { kinds } = read();
  return Object.keys(kinds).map((name) => ({ name, ...kinds[name] })).sort((a, b) => b.first - a.first);
}

/** The photograph found for a kind, so it is looked up only once. */
export function keepPhoto(name, photo) {
  const d = read();
  if (d.kinds[name]) { d.kinds[name].photo = photo; write(d); }
}

function note(planes) {
  const d = read(), now = Date.now(), day = new Date().toDateString(), finds = [];
  if (d.day !== day) { d.day = day; d.today = []; }
  const before = new Set(d.today);
  const fresh = planes.filter((a) => !before.has(a.hex));
  if (!fresh.length) return;
  for (const a of fresh) {
    d.today.push(a.hex);
    const name = a.type ? typeName(a) : '';
    if (!name || /^UN(KNOWN|LISTED)/.test(name)) continue;
    const had = d.kinds[name];
    if (had) {
      had.n += 1; had.last = now;
      if (!had.photo) had.hex = a.hex; // that one had no picture: maybe this one has
    } else {
      d.kinds[name] = { n: 1, first: now, last: now, hex: a.hex, kind: kindOf(a) };
      finds.push({ name, score: interest(a) });
    }
  }
  write(d);
  dispatchEvent(new Event('spotlog-changed'));
  if (finds.length && now - d.since > SETTLING_MS) announce(finds.sort((a, b) => b.score - a.score)[0].name);
}

// ---- "New in your log" ----
export let card = null; // app.js puts it back on the screen after each screen change
let route = '', found = '', hide = 0;
function render() {
  const on = !!found && ['bridge', 'overhead', 'dome', 'deepimage', 'missions'].includes(route);
  card.style.display = on ? 'block' : 'none';
  card.style.top = route === 'bridge' ? '84px' : '60px'; // (on the deck the corner notice sits above it: notices.js)
}
function announce(name) {
  found = name;
  card.lastElementChild.textContent = name;
  clearTimeout(hide);
  hide = setTimeout(() => { found = ''; render(); }, CARD_MS);
  render();
}
export function setRoute(name) { route = name; if (name === 'spotlog') found = ''; render(); }

export function startSpotting() {
  card = document.createElement('button');
  card.setAttribute('data-spotted', '');
  card.style.cssText = 'position:absolute;left:390px;top:60px;width:500px;z-index:30;display:none;padding:14px 24px 16px;border:0;border-radius:0 0 30px 30px;'
    + 'background:#FFB547;color:#05070D;font-family:Oxanium,sans-serif;text-align:center;cursor:pointer';
  card.innerHTML = '<div style="font-size:16px;font-weight:700;letter-spacing:4px">NEW IN YOUR LOG</div><div style="font-size:32px;line-height:1.15;font-weight:700;margin-top:4px"></div>';
  card.addEventListener('click', () => { location.hash = `#/spotlog/${encodeURIComponent(found)}`; });
  addEventListener('planes-seen', (e) => note(e.detail));
  // The Planes view asks once a minute; on every other view this keeps the log going.
  const check = () => getLocation().then((loc) => getAircraft(loc)).catch(() => { /* next time */ });
  setInterval(check, CHECK_MS);
  setTimeout(check, 20 * 1000);
}
