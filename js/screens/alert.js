// Tom · Sky alert (Alert.dc.html in the design)
// Shows the most important real sky event happening now (see services/skyalert.js).
// The Bridge jumps here automatically when a new one starts. With nothing going on
// it shows an "all clear" panel counting down to the next visible Space Station
// pass, plus a TEST ALERT button that plays the design's 3:00 example.
import { getLocation } from '../services/location.js';
import { nextVisiblePass, orbitStatus } from '../services/iss.js';
import { compass } from '../services/astro.js';
import { passDay } from '../services/space.js';
import { getAircraftInfo } from '../services/aircraft.js';
import { FRAME_CSS, frame, tickFrame } from '../services/deckframe.js';
import { checkAlerts, testAlert, startTest, stopTest, testActive, markSeen, dismiss, nextShower } from '../services/skyalert.js';

let timers = [];
let alive = false;

const pad = (n) => String(n).padStart(2, '0');
// Under an hour it ticks as 9:59; longer waits read "6 HR 01 MIN" so the
// countdown can't be mistaken for a clock time (it sits right above one).
function countdown(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h} HR ${pad(m)} MIN` : `${m}:${pad(s % 60)}`;
}
// The big line is sized to fit beside the picture on the right.
const bigSize = (text) => Math.min(230, Math.floor(660 / (Math.max(text.length, 1) * 0.58)));

// Every kind of alert has a chip, so the one going off lights up.
const CHIPS = [
  ['iss', 'STATION', '<path d="M2 8h6v8H2zM16 8h6v8h-6zM8 12h8M12 9v6"/>'],
  ['launch', 'ROCKET', '<path d="M12 2c3 3 4 7 4 12H8c0-5 1-9 4-12zM8 14l-3 4h3M16 14l3 4h-3M12 17v5"/>'],
  ['plane', 'PLANE', '<path d="M12 2v20M12 9l-10 5M12 9l10 5M12 19l-4 2M12 19l4 2"/>'],
  ['aurora', 'AURORA', '<path d="M3 20c2-6 2-10 4-16M10 20c1-5 2-9 3-13M17 20c1-4 2-8 4-14"/>'],
  ['meteor', 'METEORS', '<path d="M21 3L9 15M15 3l-5 5M21 9l-5 5"/><circle cx="6" cy="18" r="3"/>'],
];
const chipKind = (kind) => (kind === 'rare' || kind === 'overhead' ? 'plane' : kind);
const RED = '#FF5A4A';

export function mount(el) {
  alive = true;
  el.innerHTML = `
  <link rel="stylesheet" crossorigin href="https://fonts.googleapis.com/css2?family=Oxanium:wght@300;500;700&family=JetBrains+Mono:wght@400;600&display=swap">
  <style>${FRAME_CSS}
    @keyframes sa-pulse{0%{opacity:1}100%{opacity:.4}}
    @keyframes sa-spin{to{transform:rotate(360deg)}}
    .sa.red{background:#140404}
    .sa.red .dk-elbow,.sa.red .dk-bar b,.sa.red .dk-rail a{background:${RED} !important}
    .sa.red .dk-rail a:nth-child(even),.sa.red .dk-bar b:first-child{background:#A52A1E !important}
    .sa.red .dk-rail a{opacity:1}
    .sa.red .dk-elbow i{background:#140404}
    .sa.red .dk-bar span{color:${RED}}
    .sa.red .dk-bar,.sa.red .dk-elbow{animation:sa-pulse 1.6s steps(2) infinite}
    .sa-main{position:absolute;left:130px;top:70px;width:710px;height:570px;display:flex;flex-direction:column;justify-content:center}
    .sa-kicker{font-size:17px;letter-spacing:5px;color:#5CE1E6;margin-bottom:14px;white-space:nowrap}
    .sa-big{font-size:132px;line-height:1;font-weight:300;color:#D7E6F0;white-space:nowrap}
    .sa-line{margin-top:22px;font-size:30px;line-height:1.15;font-weight:500;color:#fff;min-height:36px}
    .sa-sub{margin-top:14px;font-size:19px;line-height:1.4;letter-spacing:1px;color:#8FB0C0;min-height:27px}
    .sa.red .sa-kicker{font-size:24px;font-weight:700;letter-spacing:6px;color:${RED}}
    .sa.red .sa-big{font-weight:700;color:#fff}
    .sa.red .sa-line{font-size:44px;font-weight:700;color:#FFD2CB}
    .sa.red .sa-sub{color:#D99A90}
    .sa-acts{margin-top:26px;display:none;align-items:center}
    .sa.red .sa-acts{display:flex}
    .sa-go{height:60px;padding:0 28px;margin-right:18px;display:flex;align-items:center;background:${RED};color:#000;border-radius:30px 0 0 30px;
      font-size:20px;font-weight:700;letter-spacing:3px;text-decoration:none;white-space:nowrap}
    .sa-quiet{height:60px;padding:0 20px 0 0;display:flex;align-items:center;font-size:16px;letter-spacing:4px;color:#D99A90;text-decoration:none;white-space:nowrap}
    .sa-scope{position:absolute;left:860px;top:175px;width:350px;height:350px;border-radius:50%;border:2px solid rgba(92,225,230,.5);box-sizing:border-box;overflow:hidden}
    .sa-scope i{position:absolute;border-radius:50%;border:1px solid rgba(92,225,230,.28)}
    .sa-scope i.r1{left:58px;top:58px;right:58px;bottom:58px}
    .sa-scope i.r2{left:116px;top:116px;right:116px;bottom:116px}
    .sa-scope i.h{left:0;right:0;top:173px;border-radius:0;border-width:1px 0 0}
    .sa-scope i.v{top:0;bottom:0;left:173px;border-radius:0;border-width:0 0 0 1px}
    .sa-scope b{position:absolute;left:0;top:0;right:0;bottom:0;border-radius:50%;
      background:conic-gradient(rgba(92,225,230,0) 0deg,rgba(92,225,230,0) 280deg,rgba(92,225,230,.5) 360deg);animation:sa-spin 9s steps(45) infinite}
    .sa-scope u{position:absolute;left:168px;top:168px;width:10px;height:10px;border-radius:50%;background:#5CE1E6}
    .sa.red .sa-scope{border-color:${RED}}
    .sa.red .sa-scope i{border-color:rgba(255,90,74,.45)}
    .sa.red .sa-scope b{background:conic-gradient(rgba(255,90,74,0) 0deg,rgba(255,90,74,0) 240deg,rgba(255,90,74,.7) 360deg);animation-duration:3s;animation-timing-function:steps(24)}
    .sa.red .sa-scope u{background:#fff;animation:sa-pulse .8s steps(2) infinite}
    .sa-photo{position:absolute;left:850px;top:190px;width:380px;display:none}
    .sa-pic{height:254px;border-radius:30px 0 0 30px;border:2px solid ${RED};box-sizing:border-box;background:#0B1220 no-repeat center/cover}
    .sa-reg{margin-top:10px;font-size:14px;letter-spacing:3px;color:#D99A90;white-space:nowrap;overflow:hidden}
    .sa.pic .sa-photo{display:block}
    .sa.pic .sa-scope{display:none}
    .sa-foot{position:absolute;left:130px;right:50px;top:672px;height:56px;display:flex;align-items:center}
    .sa-foot small{font-size:13px;letter-spacing:4px;color:#6F8FA0;margin-right:18px;white-space:nowrap}
    .sa-chip{height:40px;padding:0 14px 0 10px;margin-right:10px;display:flex;align-items:center;border:1px solid #1E3A4A;border-radius:20px;
      font-size:13px;font-weight:500;letter-spacing:2px;color:#8FB0C0;white-space:nowrap}
    .sa-chip svg{width:20px;height:20px;margin-right:8px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
    .sa.red .sa-foot small{color:#8A4A42}
    .sa.red .sa-chip{border-color:#5A1E18;color:#8A4A42}
    .sa.red .sa-chip.on{border-color:${RED};background:${RED};color:#000;font-weight:700}
    .sa-test{margin-left:auto;height:56px;padding:0 4px 0 20px;border:0;background:none;font:500 13px Oxanium,sans-serif;letter-spacing:4px;color:#6F8FA0;cursor:pointer}
  </style>
  <div class="dk sa">
    ${frame('alert', 'SKY ALERT')}
    <div class="sa-scope"><i class="r1"></i><i class="r2"></i><i class="h"></i><i class="v"></i><b></b><u></u></div>
    <div class="sa-photo"><div class="sa-pic" data-pic></div><div class="sa-reg" data-reg></div></div>
    <div class="sa-main">
      <div class="sa-kicker" data-label>CHECKING THE SKY</div>
      <div class="sa-big" data-big>STAND BY</div>
      <div class="sa-line" data-headline></div>
      <div class="sa-sub" data-sub></div>
      <div class="sa-acts">
        <a data-link href="#/bridge" class="sa-go" style="display: none"></a>
        <a data-dismiss href="#/bridge" class="sa-quiet">DISMISS ✕</a>
      </div>
    </div>
    <div class="sa-foot">
      <small>GOES RED FOR</small>
      ${CHIPS.map(([k, t, d]) => `<div class="sa-chip" data-chip="${k}"><svg viewBox="0 0 24 24">${d}</svg>${t}</div>`).join('')}
      <button data-test class="sa-test">TEST ALERT</button>
    </div>
  </div>`;

  const $ = (s) => el.querySelector(s);
  const root = $('.sa');
  const setText = (sel, t) => { const n = $(sel); if (n.textContent !== t) n.textContent = t; };
  let loc = null;
  let guessed = false; // the town isn't known yet: New York stands in, and the times say so
  let alert = null;   // active alert (real or test)
  let calm = null;    // { pass } when nothing is happening
  let picFor = null;  // the alert whose aircraft photo was asked for

  function setBig(text, size) {
    setText('[data-big]', text);
    $('[data-big]').style.fontSize = size ? size + 'px' : '';
  }

  // A plane alert shows a photograph of the actual aircraft, when the registry has one.
  function photo(a) {
    const id = a && (a.kind === 'rare' || a.kind === 'overhead') ? a.id : null;
    if (id === picFor) return;
    picFor = id;
    root.classList.remove('pic');
    if (!id) return;
    getAircraftInfo(id.slice(id.indexOf('-') + 1)).then((info) => {
      // Only a plain web address from the feed becomes a picture (never data: or javascript:).
      if (!alive || picFor !== id || !info || !/^https?:\/\//i.test(info.photo || '')) return;
      const img = new Image();
      img.onload = () => {
        if (!alive || picFor !== id) return;
        $('[data-pic]').style.backgroundImage = `url('${encodeURI(info.photo).replace(/['()\\]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}')`;
        setText('[data-reg]', ['THIS AIRCRAFT', info.reg, info.owner].filter(Boolean).join(' · ').toUpperCase());
        root.classList.add('pic');
      };
      img.src = info.photo;
    }).catch(() => { /* no photo: the words read fine without */ });
  }

  function tick() {
    if (!alive) return;
    tickFrame(el);
    const now = Date.now();
    if (alert) {
      root.classList.add('red');
      $('[data-test]').style.display = 'none';
      let label = alert.label, big = alert.big;
      if (alert.until) {
        if (alert.until > now) {
          big = countdown(alert.until - now);
        } else if (alert.ends > now) {
          label = alert.nowLabel || alert.label;
          big = 'NOW';
        } else if (alert.test) {
          startTest(); // loop the demo, like the design
          alert = testAlert();
          return tick();
        } else {
          alert = null;
          refresh();
          return;
        }
      }
      setText('[data-label]', (alert.test ? 'TEST · ' : '') + label);
      setBig(big, bigSize(big));
      setText('[data-headline]', alert.headline);
      setText('[data-sub]', alert.sub);
      setText('[data-dismiss]', alert.test ? 'END TEST ✕' : 'DISMISS ✕');
      el.querySelectorAll('[data-chip]').forEach((c) => c.classList.toggle('on', c.dataset.chip === chipKind(alert.kind)));
      photo(alert);
      // A way to the screen with more about it (launch details, the plane radar).
      const link = $('[data-link]');
      if (alert.link) {
        link.setAttribute('href', alert.link.href);
        setText('[data-link]', alert.link.label + ' ▸');
        link.style.display = '';
      } else {
        link.style.display = 'none';
      }
      return;
    }

    // Nothing happening: calm panel
    root.classList.remove('red');
    $('[data-test]').style.display = '';
    el.querySelectorAll('[data-chip]').forEach((c) => c.classList.remove('on'));
    photo(null);
    if (!calm) return; // still checking
    const p = calm.pass;
    if (p && p.visEnd < now) { calm = null; refresh(); return; }
    setText('[data-label]', 'NOTHING TO RUN OUTSIDE FOR');
    setBig('ALL CLEAR');
    if (p && p.visStart > now) {
      setText('[data-headline]', `Next: Space Station ${passDay(new Date(p.visStart)).toLowerCase().replace(/\b(am|pm)\b/, (m) => m.toUpperCase())}`);
      setText('[data-sub]', `In ${countdown(p.visStart - now).toLowerCase()} · look ${compass(p.visAz).toLowerCase()}`
        + (guessed ? ' · worked out for New York until the screen finds your town' : ''));
    } else {
      const sh = nextShower();
      setText('[data-headline]', sh ? `Next: ${sh.name.charAt(0)}${sh.name.slice(1).toLowerCase()} meteor shower, ${sh.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : '');
      // "None" and "we can't tell" are different things: say which.
      setText('[data-sub]', calm.orbitOk === false ? 'Space Station times unavailable right now' : 'No Space Station passes in the dark for 2 days');
    }
  }

  async function refresh() {
    if (testActive()) { alert = testAlert(); tick(); return; }
    if (!loc) return;
    try {
      const a = await checkAlerts(loc);
      if (!alive || testActive()) return;
      alert = a;
      if (a) markSeen(a.id);
      if (!a && !calm) calm = await calmInfo();
      if (!alive) return;
    } catch (e) {
      console.error(e);
      if (!calm) calm = { pass: null };
    }
    tick();
  }

  async function calmInfo() {
    const pass = await nextVisiblePass(loc);
    let orbitOk = true;
    try { orbitOk = (await orbitStatus()).ok; } catch (e) { /* keep true */ }
    return { pass, orbitOk };
  }

  $('[data-test]').addEventListener('click', () => {
    startTest();
    alert = testAlert();
    tick();
  });
  // Put a real alert away for good (until the next one): it won't come back here or on the deck.
  $('[data-dismiss]').addEventListener('click', () => {
    if (alert && !alert.test) { markSeen(alert.id); dismiss(alert.id); }
    stopTest();
  });
  if (testActive()) { alert = testAlert(); tick(); }
  timers.push(setInterval(tick, 1000));

  (async () => {
    try {
      loc = await getLocation();
    } catch (e) {
      console.warn('alert: no location yet', e);
      loc = { lat: 40.7128, lon: -74.006, town: '' };
      guessed = true;
    }
    if (!alive) return;
    await refresh();
    timers.push(setInterval(refresh, 30 * 1000));
    timers.push(setInterval(async () => {
      // Still standing in for the town: look for it again first.
      if (guessed) { try { loc = await getLocation(); guessed = false; } catch (e) { /* still not found */ } }
      if (loc && alive) { const c = await calmInfo(); if (alive) calm = c; }
    }, 15 * 60 * 1000));
  })();

  // The town changed in Settings: passes and night-time checks are for the new place.
  onPlace = async () => {
    try { loc = await getLocation(); } catch (e) { return; }
    if (!alive) return;
    guessed = false;
    calm = null;
    refresh();
  };
  window.addEventListener('place-changed', onPlace);
}

let onPlace = null;

export function unmount() {
  alive = false;
  // However the screen is left (not only by DECK), a test stops: otherwise it would stand in
  // for a real alert the next time the deck jumps here.
  stopTest();
  timers.forEach(clearInterval);
  timers = [];
  if (onPlace) window.removeEventListener('place-changed', onPlace);
  onPlace = null;
}
