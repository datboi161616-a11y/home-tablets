import { getLocation } from './location.js';
import { getAircraft, typeName, kindOf, interest } from './aircraft.js';

const KEY = 'spotlog.v1';
const CHECK_MS = 5 * 60 * 1000;
const SETTLING_MS = 24 * 60 * 60 * 1000;
const CARD_MS = 10 * 60 * 1000;

function read() {
  try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (d && d.kinds) return d; } catch (e) { }
  return { since: Date.now(), kinds: {} };
}
const write = (d) => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { } };

export function logged() {
  const { kinds } = read();
  return Object.keys(kinds).map((name) => ({ name, ...kinds[name] })).sort((a, b) => b.first - a.first);
}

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
      if (!had.photo) had.hex = a.hex;
    } else {
      d.kinds[name] = { n: 1, first: now, last: now, hex: a.hex, kind: kindOf(a) };
      finds.push({ name, score: interest(a) });
    }
  }
  write(d);
  dispatchEvent(new Event('spotlog-changed'));
  if (finds.length && now - d.since > SETTLING_MS) announce(finds.sort((a, b) => b.score - a.score)[0].name);
}

export let card = null;
let route = '', found = '', hide = 0;
function render() {
  const on = !!found && ['bridge', 'overhead', 'dome', 'deepimage', 'missions'].includes(route);
  card.style.display = on ? 'block' : 'none';
  card.style.top = route === 'bridge' ? '84px' : '60px';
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
  const check = () => getLocation().then((loc) => getAircraft(loc)).catch(() => { });
  setInterval(check, CHECK_MS);
  setTimeout(check, 20 * 1000);
}
