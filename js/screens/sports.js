import { LEAGUES, leagueLogo, teamLogo, sports, saveSports, sportsAsked, setSportsAsked } from '../services/sports.js';
import { TEAMS } from '../services/sports-teams.js';

const MATCHUP_MS = 5500;
const SHOW_MS = 2 * 60 * 1000;
const FIGHTS = [
  ['nfl', 'Bears', 'Packers', '#0F2A5C', '#1F6B3A'],
  ['nba', 'Lakers', 'Celtics', '#5B2A91', '#00662F'],
  ['mlb', 'Yankees', 'Red Sox', '#16305F', '#A3222D'],
  ['nhl', 'Canadiens', 'Bruins', '#A3122A', '#A87400'],
];

let fightTimer = null;
let quietTimer = null;

const BOLT = [[752, 0], [682, 168], [730, 156], [592, 448], [640, 436], [528, 800]];
const PTS = BOLT.map((p) => p.join(',')).join(' ');
const edge = BOLT.map(([x, y]) => `${x}px ${y}px`).join(',');

const STYLE = `
  .sp-pop,.sp-pop .f{position:absolute;top:0;left:0;width:1280px;height:800px}
  .sp-pop{overflow:hidden;background:#080B16;color:#fff}
  .sp-pop svg{position:absolute;top:0;left:0}
  .sp-stage{z-index:0}
  .sp-left{clip-path:polygon(0 0,${edge},0 800px)}
  .sp-right{clip-path:polygon(${edge},1280px 800px,1280px 0)}
  .sp-hero{position:absolute;width:340px;height:340px;background:url(data/sports/hero.png) 0 0/1360px 680px no-repeat}
  .sp-hero.a{left:140px;top:102px}
  .sp-hero.b{left:836px;top:98px}
  .sp-solid{filter:drop-shadow(14px 16px 0 rgba(0,0,0,.32))}
  .sp-ghost{opacity:0}
  .sp-name{position:absolute;width:500px;text-align:center;font:700 58px/1 Outfit,sans-serif;letter-spacing:1px;text-transform:uppercase}
  .sp-name.a{left:60px;top:480px}
  .sp-name.b{left:756px;top:460px}
  .sp-name span{display:inline-block;transform:skewX(-8deg)}
  .sp-spark{position:absolute;opacity:.75;transform:rotate(45deg)}
  .sp-shard{position:absolute;opacity:0;clip-path:polygon(50% 0,100% 80%,0 100%)}
  .sp-vs{position:absolute;left:545px;top:237px;width:230px;height:130px;font:700 104px/130px Outfit,sans-serif;letter-spacing:-3px;text-align:center;color:#080B16}
  .sp-vs i{position:absolute;top:0;left:0;width:230px;height:130px;background:#fff;transform:skewX(-18deg)}
  .sp-vs i:first-child{left:10px;top:12px;background:rgba(0,0,0,.4)}
  .sp-vs b{position:absolute;top:0;left:0;width:230px;transform:skewX(-10deg)}
  .sp-flash{background:#fff;opacity:0}
  .sp-floor{background:#080B16;clip-path:polygon(0 596px,1280px 536px,1280px 800px,0 800px)}
  .sp-rim{background:#FFD36B;clip-path:polygon(0 588px,1280px 528px,1280px 536px,0 596px)}
  .sp-on{position:absolute;left:60px;top:608px;margin:0;font:700 116px/1 Outfit,sans-serif;letter-spacing:-3px;white-space:nowrap;transform:skewX(-8deg)}
  .sp-on span{display:inline-block}
  .sp-shine{color:transparent;background:linear-gradient(100deg,rgba(255,211,107,0) 42%,#FFB52E 50%,rgba(255,211,107,0) 58%) 100% 0/300% 100% no-repeat;-webkit-background-clip:text;background-clip:text;opacity:0}
  .sp-say{position:absolute;left:60px;top:734px;font:500 21px/1.4 Inter,sans-serif;color:rgba(255,255,255,.88)}
  .sp-later{position:absolute;right:60px;top:738px;font:400 17px Inter,sans-serif;color:rgba(255,255,255,.76)}
  .sp-acts{position:absolute;right:60px;top:628px;display:flex}
  .sp-acts .x-btn{position:relative;min-height:88px;padding:0 38px;font-size:23px}
  .sp-acts .sp-add{margin-right:14px;padding:0 44px;background:#FFD36B;color:#080B16;font:700 28px Outfit,sans-serif}
  .sp-add i{position:absolute;top:0;right:0;bottom:0;left:0;border-radius:44px;border:4px solid #FFD36B;opacity:0}
  .sp-new{position:absolute;left:40px;top:32px;height:48px;padding:0 22px;border-radius:24px;background:#080B16;font:600 18px/48px Inter,sans-serif}
  .sp-which{position:absolute;right:40px;top:24px;height:64px;padding:0 11px;border-radius:32px;background:#080B16;display:flex;align-items:center}
  .sp-which span{display:flex;margin:0 5px;opacity:.4;transform:scale(.9);transition:transform .4s ease}
  .sp-which span.on{opacity:1;transform:scale(1.1)}

  .sp-inL{animation:sp-inL .3s cubic-bezier(.6,0,1,.7) backwards}
  .sp-inR{animation:sp-inR .3s cubic-bezier(.6,0,1,.7) backwards}
  .sp-shake{animation:sp-shake .5s ease-out .26s}
  .sp-thud{animation:sp-thud .35s ease-out .98s}
  .sp-lights{animation:sp-fade .4s ease-out .3s backwards}
  .sp-sway{transform-origin:340px 620px;animation:sp-sway 5s ease-in-out infinite alternate}
  .sp-sway.r{transform-origin:940px 620px;animation-direction:alternate-reverse}
  .sp-fly.a{animation:sp-flyA .55s cubic-bezier(.12,.9,.25,1) .4s backwards}
  .sp-fly.b{animation:sp-flyB .55s cubic-bezier(.12,.9,.25,1) .4s backwards}
  .sp-float{animation:sp-float 2.6s ease-in-out 1.7s infinite alternate}
  .sp-ghost.a{animation:sp-ghostA .5s cubic-bezier(.12,.9,.25,1)}
  .sp-ghost.b{animation:sp-ghostB .5s cubic-bezier(.12,.9,.25,1)}
  .sp-name.a{animation:sp-nameA .45s cubic-bezier(.12,.9,.25,1) 1.05s backwards}
  .sp-name.b{animation:sp-nameB .45s cubic-bezier(.12,.9,.25,1) 1.05s backwards}
  .sp-spark{animation:sp-ember 4s linear infinite}
  .sp-bolt{animation:sp-bolt .5s linear .24s backwards}
  .sp-arc{opacity:0;animation:sp-arc 2.4s linear infinite}
  .sp-vs{animation:sp-punch .42s cubic-bezier(.5,0,.6,1) .72s backwards}
  .sp-shard{animation:sp-burst .8s cubic-bezier(.1,.7,.3,1) .98s}
  .sp-flash{animation:sp-flash .45s ease-out .27s}
  .sp-rise{animation:sp-rise .5s cubic-bezier(.12,.9,.25,1) backwards}
  .sp-letter{animation:sp-letter .4s cubic-bezier(.2,1.3,.4,1) backwards}
  .sp-shine{animation:sp-shine 1s ease-in-out 2.1s}
  .sp-add i{animation:sp-pulse 2s ease-out 2.2s infinite}
  @keyframes sp-inL{from{transform:translateX(-800px)}}
  @keyframes sp-inR{from{transform:translateX(800px)}}
  @keyframes sp-fade{from{opacity:0}}
  @keyframes sp-shake{15%{transform:translate(-16px,8px) scale(1.035)}35%{transform:translate(13px,-7px) scale(1.03)}55%{transform:translate(-8px,4px) scale(1.02)}75%{transform:translate(4px,-2px) scale(1.01)}}
  @keyframes sp-thud{25%{transform:translateY(10px) scale(1.035)}60%{transform:translateY(-4px) scale(1.015)}}
  @keyframes sp-sway{from{transform:rotate(-5deg)}to{transform:rotate(5deg)}}
  @keyframes sp-flyA{0%{transform:translate(-700px,160px) rotate(-30deg) scale(2.2)}70%{transform:translate(16px,-4px) rotate(3deg) scale(1.05)}}
  @keyframes sp-flyB{0%{transform:translate(700px,160px) rotate(30deg) scale(2.2)}70%{transform:translate(-16px,-4px) rotate(-3deg) scale(1.05)}}
  @keyframes sp-ghostA{0%{transform:translate(-700px,160px) rotate(-30deg) scale(2.2);opacity:.25}80%{opacity:.25}to{transform:none;opacity:0}}
  @keyframes sp-ghostB{0%{transform:translate(700px,160px) rotate(30deg) scale(2.2);opacity:.25}80%{opacity:.25}to{transform:none;opacity:0}}
  @keyframes sp-float{to{transform:translateY(-10px)}}
  @keyframes sp-nameA{from{transform:translateX(-620px)}}
  @keyframes sp-nameB{from{transform:translateX(620px)}}
  @keyframes sp-ember{from{transform:translateY(120px) rotate(45deg);opacity:0}30%{opacity:.8}to{transform:translateY(-260px) rotate(225deg);opacity:0}}
  @keyframes sp-bolt{0%{clip-path:inset(0 0 100% 0);opacity:1}28%{clip-path:inset(0 0 0 0);opacity:1}45%{opacity:.35}60%{opacity:1}}
  @keyframes sp-arc{0%{opacity:1}4%{opacity:.2}8%{opacity:.9}14%,to{opacity:0}}
  @keyframes sp-punch{0%{transform:scale(5) rotate(-24deg);opacity:0}30%{opacity:1}62%{transform:scale(.86)}82%{transform:scale(1.08)}}
  @keyframes sp-burst{0%{transform:none;opacity:1}65%{opacity:1}to{transform:translate(var(--x),var(--y)) rotate(var(--r));opacity:0}}
  @keyframes sp-flash{from{opacity:.6}to{opacity:0}}
  @keyframes sp-rise{from{transform:translateY(280px)}}
  @keyframes sp-letter{0%{transform:translateY(-70px) scale(2.4);opacity:0}}
  @keyframes sp-shine{from{opacity:1;background-position:100% 0}to{opacity:1;background-position:0 0}}
  @keyframes sp-pulse{0%{transform:none;opacity:.8}60%,to{transform:scale(1.16,1.36);opacity:0}}
  @media (prefers-reduced-motion:reduce){.sp-pop *{animation:none!important}}

  .sp{position:absolute;top:0;left:0;width:1280px;height:800px;padding:44px 64px 128px;display:flex;flex-direction:column;overflow:hidden;color:#fff;background:linear-gradient(160deg,#1B2036,#251C2E 60%,#2E1D26)}
  .sp h1{margin:10px 0 0;font:300 46px/1.12 Outfit,sans-serif}
  .sp .x-eyebrow{color:rgba(255,255,255,.76)}
  .sp-pick{border:0;padding:0 14px;color:#fff;cursor:pointer;background:rgba(255,255,255,.07);box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.22);display:flex;align-items:center;text-align:left;font:600 18px Inter,sans-serif}
  .sp-pick.on{background:rgba(255,255,255,.24);box-shadow:inset 0 0 0 3px #fff}
  .sp-pick b{flex:1;min-width:0;margin:0 0 0 12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .sp-pick u{display:none;flex:none;margin-left:6px;text-decoration:none;font-size:20px}
  .sp-pick.on u{display:block}
  .sp-sports{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-gap:16px;margin-top:32px}
  .sp-sports .sp-pick{position:relative;height:128px;padding:0 20px 0 24px;border-radius:26px}
  .sp-sports .sp-pick u{position:absolute;right:18px;top:8px}
  .sp-sports .sp-pick b{margin-left:20px;font:500 27px Outfit,sans-serif}
  .sp-sports .sp-pick small{display:block;margin-top:4px;font:400 17px Inter,sans-serif}
  .sp-tabs{display:flex;flex:none;margin:20px -64px 0;padding:0 52px;overflow-x:auto}
  .sp-tabs .sp-pick{flex:none;min-height:56px;margin:0 0 0 12px;padding:0 26px 0 20px;border-radius:28px;font-size:20px}
  .sp-tabs .sp-pick span{margin-left:10px}
  .sp-letters{display:flex;flex:none;margin:12px 0 0}
  .sp-letters button{flex:1;min-width:0;height:48px;padding:0;border:0;background:none;color:#fff;font:600 20px Inter,sans-serif;cursor:pointer}
  .sp-list{flex:1;margin:14px -64px 0;padding:4px 64px}
  .sp-teams{position:relative;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));grid-gap:8px}
  .sp-teams .sp-pick{height:54px;border-radius:18px;font-size:17px}
  .sp-foot{position:absolute;left:64px;right:64px;bottom:36px;display:flex;align-items:center}
  .sp-foot .x-btn{margin-right:16px}
  .sp-foot span{margin-left:auto;font:500 20px Inter,sans-serif;color:rgba(255,255,255,.84)}
  .sp-foot .sp-none{margin:0 0 0 auto}`;

const hero = (n, cls, style = '') => `<div class="sp-hero ${n % 2 ? 'b' : 'a'} ${cls}" style="background-position:${-340 * (n % 4)}px ${-340 * Math.floor(n / 4)}px;${style}"></div>`;
const beams = (side) => `<svg class="sp-sway${side ? ' r' : ''}" width="1280" height="800"><g fill="#fff" fill-opacity=".08"${side ? ' transform="translate(1280 0) scale(-1 1)"' : ''}><path d="M-40-60H60L620 620H330Z"/><path d="M150-60H210L560 620H440Z"/></g></svg>`;
const dots = Array.from({ length: 13 }, (_, r) => [[-10 + r * 11, 520 - r * 14], [1290 - r * 11, 780 + r * 14]].map(([a, b]) => `<line x1="${a}" y1="${590 - r * 22}" x2="${b}" y2="${590 - r * 22}" stroke-width="${(17 - r * 1.25).toFixed(1)}"/>`).join('')).join('');
const sparks = Array.from({ length: 10 }, (_, k) => `<i class="sp-spark" style="left:${40 + ((k * 397) % 1200)}px;top:${60 + ((k * 211) % 500)}px;width:${4 + (k % 4) * 2}px;height:${4 + (k % 4) * 2}px;background:${k % 3 ? '#FFD36B' : '#fff'};animation-delay:-${(k % 7) * 0.6}s"></i>`).join('');
const shards = Array.from({ length: 18 }, (_, k) => {
  const turn = ((k * 20 + (k % 3) * 7) * Math.PI) / 180;
  const far = 260 + ((k * 97) % 260);
  const size = 14 + ((k * 7) % 26);
  return `<i class="sp-shard" style="left:${660 - size / 2}px;top:${302 - size / 2}px;width:${size}px;height:${size}px;background:${['#fff', '#FFD36B', '#FF7A3D'][k % 3]};--x:${Math.round(Math.cos(turn) * far)}px;--y:${Math.round(Math.sin(turn) * far * 0.75)}px;--r:${k % 2 ? 420 : -380}deg"></i>`;
}).join('');
const arcs = ['700,120 640,150 662,176 596,214', '668,190 742,214 722,240 800,262', '604,430 540,440 560,470 492,500', '600,520 664,540 642,566 712,590']
  .map((p, k) => `<polyline class="sp-arc" points="${p}" stroke="#fff" stroke-width="5" style="animation-delay:${1.8 + k * 0.6}s"/>`).join('');

function fightHtml(i) {
  const [, a, b, left, right] = FIGHTS[i];
  return `<div class="f sp-shake"><div class="f sp-thud">
    <div class="f sp-inR"><div class="f sp-right" style="background:${right}"></div></div>
    <div class="f sp-inL"><div class="f sp-left" style="background:${left}"></div></div>
    <div class="f sp-lights">${beams(0)}${beams(1)}<svg width="1280" height="800" stroke="#fff" stroke-opacity=".13" stroke-linecap="round" stroke-dasharray="0 22">${dots}</svg></div>
    ${[i * 2, i * 2 + 1].map((n) => `${hero(n, 'sp-ghost', 'animation-delay:.56s')}${hero(n, 'sp-ghost', 'animation-delay:.48s')}<div class="f sp-fly ${n % 2 ? 'b' : 'a'}"><div class="f sp-float">${hero(n, 'sp-solid')}</div></div>`).join('')}
    <div class="sp-name a"><span>${a}</span></div><div class="sp-name b"><span>${b}</span></div>
    ${sparks}
    <div class="f sp-bolt"><svg width="1280" height="800" fill="none" stroke-miterlimit="8"><polyline points="${PTS}" stroke="#FFD36B" stroke-opacity=".3" stroke-width="56"/><polyline points="${PTS}" stroke="#FFD36B" stroke-width="30"/><polyline points="${PTS}" stroke="#fff" stroke-width="15"/>${arcs}</svg></div>
    ${shards}
    <div class="sp-vs"><i></i><i></i><b>VS</b></div>
    <div class="f sp-flash"></div>
  </div></div>`;
}

function showPopup(el, start) {
  const letters = (moving) => [...'GAME ON'].map((c, k) => (c === ' ' ? '<span style="width:30px"></span>' : `<span${moving ? ` class="sp-letter" style="animation-delay:${(1.25 + k * 0.08).toFixed(2)}s"` : ''}>${c}</span>`)).join('');
  el.innerHTML = `<style>${STYLE}</style>
  <div class="sp-pop sp-go">
    <div class="f sp-stage" data-stage aria-hidden="true"></div>
    <div class="f sp-rise">
      <div class="f sp-floor"></div><div class="f sp-rim"></div>
      <h1 class="sp-on" aria-label="Game on">${letters(true)}</h1><div class="sp-on sp-shine" aria-hidden="true">${letters(false)}</div>
      <div class="sp-say">Pick your teams, or skip for whatever is playing now.</div>
      <div class="sp-acts"><button class="x-btn sp-add" data-add><i></i>Add my teams</button><button class="x-btn frost" data-skip>Skip</button></div>
      <div class="sp-later">Change it any time in Settings → Sports.</div>
    </div>
    <div class="sp-new">New on Home: live scores</div>
    <div class="sp-which" aria-hidden="true">${FIGHTS.map((f) => `<span data-which>${leagueLogo(f[0], 48)}</span>`).join('')}</div>
  </div>`;
  const stage = el.querySelector('[data-stage]');
  const which = el.querySelectorAll('[data-which]');
  let at = -1;
  const next = () => {
    at = (at + 1) % FIGHTS.length;
    while (stage.children.length > 1) stage.firstElementChild.remove();
    stage.insertAdjacentHTML('beforeend', fightHtml(at));
    which.forEach((w, i) => w.classList.toggle('on', i === at));
  };
  next();
  fightTimer = setInterval(() => { if (!document.hidden) next(); }, MATCHUP_MS);
  quietTimer = setTimeout(() => { clearInterval(fightTimer); el.firstElementChild.nextElementSibling.classList.remove('sp-go'); }, SHOW_MS);
  el.querySelector('[data-add]').addEventListener('click', () => { stopShow(); start(); });
  el.querySelector('[data-skip]').addEventListener('click', leave);
}

function stopShow() {
  clearInterval(fightTimer);
  clearTimeout(quietTimer);
}

const fromSettings = () => /^#\/?sports/.test(location.hash);
function leave() {
  setSportsAsked();
  if (fromSettings()) location.hash = '#/settings';
  else window.dispatchEvent(new Event('hashchange'));
}

export function mount(el) {
  const now = sports();
  const draft = { leagues: now.leagues, teams: now.teams };
  let tab = '';

  const showSports = () => {
    el.innerHTML = `<style>${STYLE}</style>
    <div class="sp" data-form>
      <div class="x-eyebrow">Sports · step 1 of 2</div>
      <h1>Which sports do you follow?</h1>
      <div class="sp-sports">${LEAGUES.map((l) => `<button class="sp-pick${draft.leagues.includes(l.id) ? ' on' : ''}" data-league="${l.id}">${leagueLogo(l.id, 84)}<b>${l.name}<small>${l.what}</small></b><u>✓</u></button>`).join('')}</div>
      <div class="sp-foot"><button class="x-btn lg white" data-next>Next: pick teams</button><button class="x-btn lg frost" data-skip>${fromSettings() ? 'Cancel' : 'Skip'}</button><button class="x-btn lg frost sp-none" data-none>None, hide scores</button></div>
    </div>`;
    const go = el.querySelector('[data-next]');
    go.disabled = !draft.leagues.length;
    el.querySelectorAll('[data-league]').forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.league;
      const on = b.classList.toggle('on');
      draft.leagues = LEAGUES.map((l) => l.id).filter((x) => (x === id ? on : draft.leagues.includes(x)));
      if (!on) draft.teams = draft.teams.filter((t) => t.split(':')[0] !== id);
      go.disabled = !draft.leagues.length;
    }));
    go.addEventListener('click', () => { tab = draft.leagues[0]; showTeams(); });
    el.querySelector('[data-skip]').addEventListener('click', leave);
    el.querySelector('[data-none]').addEventListener('click', () => { saveSports({ mode: 'off', leagues: [], teams: [] }); leave(); });
  };

  const showTeams = () => {
    const list = TEAMS[tab];
    const letter = (t) => t[1].charAt(0).toUpperCase();
    const letters = list.length > 60 ? list.map(letter).filter((c, i, all) => all.indexOf(c) === i) : [];
    const count = () => (draft.teams.length === 1 ? '1 team picked' : `${draft.teams.length} teams picked`);
    el.innerHTML = `<style>${STYLE}</style>
    <div class="sp" data-form>
      <div class="x-eyebrow">Sports · step 2 of 2</div>
      <h1>Now tap your teams</h1>
      <div class="sp-tabs">${LEAGUES.filter((l) => draft.leagues.includes(l.id)).map((l) => `<button class="sp-pick${l.id === tab ? ' on' : ''}" data-tab="${l.id}">${leagueLogo(l.id, 38)}<span>${l.name}</span></button>`).join('')}</div>
      ${letters.length ? `<div class="sp-letters">${letters.map((c) => `<button data-letter="${c}">${c}</button>`).join('')}</div>` : ''}
      <div class="sp-list x-scroll" data-list><div class="sp-teams">${list.map((t) => `<button class="sp-pick${draft.teams.includes(`${tab}:${t[0]}`) ? ' on' : ''}" data-team="${tab}:${t[0]}" data-first="${letter(t)}">${teamLogo(tab, t[0], 40)}<b>${t[1]}</b><u>✓</u></button>`).join('')}</div></div>
      <div class="sp-foot"><button class="x-btn lg white" data-done>Done</button><button class="x-btn lg frost" data-back>Back</button><span data-count>${count()}</span></div>
    </div>`;
    const on = el.querySelector('.sp-tabs .on');
    el.querySelector('.sp-tabs').scrollLeft = on.offsetLeft - 400;
    el.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { if (b.dataset.tab !== tab) { tab = b.dataset.tab; showTeams(); } }));
    el.querySelectorAll('[data-letter]').forEach((b) => b.addEventListener('click', () => {
      el.querySelector('[data-list]').scrollTop = el.querySelector(`[data-first="${b.dataset.letter}"]`).offsetTop;
    }));
    el.querySelector('.sp-teams').addEventListener('click', (e) => {
      const b = e.target.closest('[data-team]');
      if (!b) return;
      const id = b.dataset.team;
      draft.teams = draft.teams.filter((t) => t !== id);
      if (b.classList.toggle('on')) draft.teams.push(id);
      el.querySelector('[data-count]').textContent = count();
    });
    el.querySelector('[data-back]').addEventListener('click', showSports);
    el.querySelector('[data-done]').addEventListener('click', () => { saveSports({ mode: draft.teams.length ? 'mine' : 'live', leagues: draft.leagues, teams: draft.teams }); leave(); });
  };

  if (fromSettings() || sportsAsked()) showSports(); else showPopup(el, showSports);
}

export function unmount() {
  stopShow();
}
