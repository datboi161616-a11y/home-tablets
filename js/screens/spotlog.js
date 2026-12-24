// Tom · Spotter's log: every kind of aircraft that has flown over the house, one at a time,
// with a photograph of the very plane that was seen. Turns to the next by itself; a tap on
// one of the small pictures goes to that one. `#/spotlog/<name>` opens at that kind.
import { logged, keepPhoto } from '../services/spotlog.js';
import { getAircraftInfo } from '../services/aircraft.js';
import { FRAME_CSS, frame, tickFrame } from '../services/deckframe.js';
import { esc } from './ui.js';

const TURN_MS = 15 * 1000;
const STRIP = 4;
const PLANE = '<svg viewBox="0 0 24 24" width="38%" style="opacity:.35"><path fill="#5CE1E6" d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"/></svg>';
const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? encodeURI(u).replace(/['()\\]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`) : '');
const day = (t) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toUpperCase();
const isToday = (t) => new Date(t).toDateString() === new Date().toDateString();

let timer = 0, onChange = null;

export function mount(el, { args = [] } = {}) {
  el.innerHTML = `
  <link rel="stylesheet" crossorigin href="https://fonts.googleapis.com/css2?family=Oxanium:wght@300;500;700&family=JetBrains+Mono:wght@400;600&display=swap">
  <style>${FRAME_CSS}
    .sl-pic{background:#0B1220 no-repeat center/cover;display:flex;align-items:center;justify-content:center;overflow:hidden}
    .sl-hero{position:absolute;left:90px;top:52px;width:700px;height:520px;border-radius:26px 0 0 0}
    .sl-strip{position:absolute;left:90px;top:582px;width:700px;height:166px;display:flex}
    .sl-strip button{position:relative;width:169px;height:166px;margin-right:8px;padding:0;border:0;cursor:pointer}
    .sl-strip button:last-child{margin-right:0}
    .sl-strip button.on{box-shadow:inset 0 0 0 4px #FFB547}
    .sl-strip span{position:absolute;left:0;right:0;bottom:0;padding:30px 10px 9px;text-align:left;font:700 14px/1.15 Oxanium,sans-serif;color:#fff;background:linear-gradient(rgba(0,0,0,0),rgba(0,0,0,.88))}
    .sl-side{position:absolute;left:800px;right:20px;top:52px;height:696px;box-sizing:border-box;padding:16px 24px 0 26px;border-left:2px solid #FFB547;display:flex;flex-direction:column;justify-content:center}
    .sl-kicker{font-size:17px;letter-spacing:5px;color:#5CE1E6;margin-bottom:12px}
    .sl-name{font-size:54px;line-height:1.05;font-weight:700;color:#FFB547}
    .sl-stats{margin-top:32px;display:flex}
    .sl-stats div{margin-right:44px}
    .sl-stats b{display:block;font-size:40px;font-weight:500;color:#D7E6F0;white-space:nowrap}
    .sl-stats small{font-size:14px;letter-spacing:3px;color:#6F8FA0}
    .sl-count{margin-top:52px;display:flex;align-items:center;color:#B8A1FF;font-size:18px;letter-spacing:4px;line-height:1.4}
    .sl-count b{font-size:92px;line-height:1;font-weight:700;letter-spacing:0;margin-right:20px}
  </style>
  <div class="dk">${frame('spotlog', 'SPOTTER’S LOG')}<div data-body></div></div>`;

  const body = el.querySelector('[data-body]');
  let list = [], at = 0, asked = {};

  // A picture of the plane itself, asked for once and then remembered with the kind.
  function photo(x) {
    if (x.photo || asked[x.name]) return;
    asked[x.name] = 1;
    getAircraftInfo(x.hex).then((info) => {
      if (!el.isConnected || !info || !safeUrl(info.photo)) return;
      keepPhoto(x.name, info.photo);
      x.photo = info.photo;
      draw();
    }).catch(() => { /* the silhouette stays */ });
  }
  const pic = (x) => (safeUrl(x.photo) ? ` style="background-image:url('${safeUrl(x.photo)}')"` : '');

  function draw() {
    if (!list.length) {
      body.innerHTML = `<div class="sl-pic sl-hero" style="height:696px">${PLANE}</div>
        <div class="sl-side"><div class="sl-kicker">WATCHING THE SKY</div><div class="sl-name">YOUR LOG IS OPEN</div>
        <div style="margin-top:20px;font-size:24px;line-height:1.35">The next plane over the house is your first find.</div></div>`;
      return;
    }
    const x = list[at];
    const from = Math.floor(at / STRIP) * STRIP;
    const strip = list.slice(from, from + STRIP);
    strip.forEach(photo);
    body.innerHTML = `
      <div class="sl-pic sl-hero"${pic(x)}>${x.photo ? '' : PLANE}</div>
      <div class="sl-strip">${strip.map((s, i) => `<button class="sl-pic${from + i === at ? ' on' : ''}" data-at="${from + i}"${pic(s)}>${s.photo ? '' : PLANE}<span>${esc(s.name)}</span></button>`).join('')}</div>
      <div class="sl-side">
        <div class="sl-kicker">${isToday(x.first) ? 'NEW TODAY' : esc(x.kind || 'IN YOUR LOG')}</div>
        <div class="sl-name">${esc(x.name)}</div>
        <div class="sl-stats"><div><b>${x.n}</b><small>${x.n === 1 ? 'TIME SEEN' : 'TIMES SEEN'}</small></div><div><b>${day(x.first)}</b><small>FIRST SPOTTED</small></div></div>
        <div class="sl-count"><b>${list.length}</b><span>${list.length === 1 ? 'KIND' : 'KINDS'}<br>SPOTTED</span></div>
      </div>`;
  }
  function turn(to) {
    at = list.length ? to % list.length : 0;
    draw();
    clearInterval(timer);
    timer = setInterval(() => { tickFrame(el); if (!document.hidden && list.length > 1) { at = (at + 1) % list.length; draw(); } }, TURN_MS);
  }
  // (Something new was logged: stay on the kind that is up.)
  onChange = () => {
    const name = list[at] && list[at].name;
    list = logged();
    at = Math.max(0, list.findIndex((x) => x.name === name));
    draw();
  };
  body.addEventListener('click', (e) => { const b = e.target.closest('[data-at]'); if (b) turn(Number(b.dataset.at)); });
  addEventListener('spotlog-changed', onChange);

  list = logged();
  turn(Math.max(0, list.findIndex((x) => x.name === args[0])));
}

export function unmount() {
  clearInterval(timer);
  removeEventListener('spotlog-changed', onChange);
}
