import { getLaunches, nextLaunch, passDay, fmtTime } from '../services/space.js';
import { getCrew } from '../services/iss.js';
import { FRAME_CSS, frame, tickFrame } from '../services/deckframe.js';

let live = null;
let tick = 0, reload = 0, rotate = 0;

const AU = 149597870.7;
const KM_PER_MI = 1.609344;
const LIGHT_KMS = 299792.458;
const REF = Date.UTC(2025, 0, 1);
const YEAR = 365.25 * 86400000;
const HOUR = 3600000;
const CRAFT_MS = 20000;
const PIC_KEY = 'missions.pic.v1';

const PROBES = { voyager2: [138.8, 3.25], newHorizons: [61.5, 2.9] };
const probeKm = ([d0, v]) => (d0 + (v * (Date.now() - REF)) / YEAR) * AU;
const VGR1_LIGHT_DAY = Date.UTC(2026, 10, 18, 6, 16, 7);
const voyager1FromEarthKm = () => 86400 * LIGHT_KMS + ((Date.now() - VGR1_LIGHT_DAY) / 1000) * 17;
const billions = (km) => (km / KM_PER_MI / 1e9).toFixed(1);

function signalTime(km) {
  const min = Math.round(km / LIGHT_KMS / 60);
  if (min >= 24 * 60 && min < 24 * 60 + 5) return 'Messages take a full day';
  return `Messages take ${Math.floor(min / 60)} hr ${min % 60} min`;
}

function crafts(crew) {
  const v1 = voyager1FromEarthKm(), v2 = probeKm(PROBES.voyager2), nh = probeKm(PROBES.newHorizons);
  return [
    { kicker: 'INTERSTELLAR SPACE', name: 'VOYAGER 1', num: billions(v1), unit: 'BILLION MILES AWAY', line: signalTime(v1), foot: 'LAUNCHED 1977', au: v1 / AU },
    { kicker: 'INTERSTELLAR SPACE', name: 'VOYAGER 2', num: billions(v2), unit: 'BILLION MILES AWAY', line: signalTime(v2), foot: 'LAUNCHED 1977', au: v2 / AU },
    { kicker: 'KUIPER BELT', name: 'NEW HORIZONS', num: billions(nh), unit: 'BILLION MILES AWAY', line: 'Flew past Pluto in 2015', foot: 'LAUNCHED 2006', au: nh / AU },
    { kicker: 'SPACE TELESCOPE', name: 'WEBB', num: '1', unit: 'MILLION MILES AWAY', line: 'Looking back at the first galaxies', foot: 'LAUNCHED 2021', au: 1.01 },
    { kicker: 'SUN PROBE', name: 'PARKER', num: '430,000', unit: 'MPH AT ITS FASTEST', line: 'Fastest thing humans have built', foot: 'LAUNCHED 2018', au: 0.046 },
    crew ? { kicker: 'ORBITING EARTH', name: 'SPACE STATION', num: String(crew), unit: 'PEOPLE ABOARD', line: 'Circles Earth every 90 minutes', foot: 'CREWED SINCE 2000', au: 1 }
      : { kicker: 'ORBITING EARTH', name: 'SPACE STATION', num: '17,500', unit: 'MILES PER HOUR', line: 'Circles Earth every 90 minutes', foot: 'CREWED SINCE 2000', au: 1 },
  ];
}

const pad = (n) => String(n).padStart(2, '0');
const shortDate = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toUpperCase();
const exact = (x) => ['MIN', 'SEC', 'HR'].includes(x.precision);

function whenChecked(at) {
  const t = new Date(at);
  const day = t.toDateString() === new Date().toDateString() ? '' : t.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase() + ' ';
  return `${day}${fmtTime(t)}`;
}

function updatedText(source, at) {
  if (source === 'sample') return 'NO SCHEDULE YET · SAMPLE LAUNCH';
  if (!at) return '';
  return `${source === 'stale' ? 'OFFLINE · ' : ''}SCHEDULE AS OF ${whenChecked(at)}`;
}

function statusWords(l) {
  switch ((l.statusAbbrev || '').toLowerCase()) {
    case 'go': return 'GO FOR LAUNCH';
    case 'tbc': return 'DATE NOT CONFIRMED';
    case 'tbd': return 'DATE NOT FIRM YET';
    case 'hold': return 'ON HOLD';
    case 'in flight': return 'IN FLIGHT NOW';
    case 'success': return 'LAUNCHED SUCCESSFULLY';
    case 'failure': return 'LAUNCH FAILED';
    case 'partial failure': return 'PARTLY FAILED';
    default: return (l.status || '').toUpperCase();
  }
}

const missionName = (l) => (/^unknown payload$/i.test(l.name || '') ? 'Secret payload' : l.name || '').toUpperCase();

export function mount(el) {
  el.innerHTML = `
  <link rel="stylesheet" crossorigin href="https://fonts.googleapis.com/css2?family=Oxanium:wght@300;500;700&family=JetBrains+Mono:wght@400;600&display=swap">
  <style>${FRAME_CSS}
    .ms-hero{position:absolute;left:90px;top:52px;width:710px;height:696px;overflow:hidden;border-radius:26px 0 0 26px;background:#070B14}
    .ms-pic{position:absolute;left:0;top:0;right:0;bottom:0;background:no-repeat center/cover;display:none}
    .ms-shade{position:absolute;left:0;top:0;right:0;bottom:0;background:linear-gradient(to top,rgba(0,0,0,.94) 0,rgba(0,0,0,.72) 38%,rgba(0,0,0,0) 72%);display:none}
    .ms-credit{position:absolute;right:14px;top:12px;padding:2px 6px;background:rgba(0,0,0,.6);font:11px 'JetBrains Mono',monospace;color:#7A8894}
    .ms-text{position:absolute;left:36px;right:28px;bottom:30px}
    .ms-hero.plain .ms-text{bottom:auto;top:50%;transform:translateY(-50%)}
    .ms-kicker{font-size:17px;letter-spacing:5px;color:#5CE1E6;margin-bottom:10px;white-space:nowrap}
    .ms-name{font-size:42px;line-height:1.08;font-weight:700;color:#fff;max-height:92px;overflow:hidden}
    .ms-count{margin-top:6px;font-size:96px;line-height:1.05;font-weight:700;color:#FFB547;white-space:nowrap;font-variant-numeric:tabular-nums}
    .ms-where{margin-top:8px;font-size:22px;letter-spacing:2px;color:#D7E6F0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-height:28px}
    .ms-foot{margin-top:16px;font-size:16px;letter-spacing:4px;color:#B8A1FF;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-height:20px}
    .ms-side{position:absolute;left:800px;right:20px;top:52px;height:696px;box-sizing:border-box;padding:16px 24px 0 26px;
      background:#000;border-left:2px solid #FFB547;display:flex;flex-direction:column;justify-content:center}
    .ms-side canvas{width:410px;height:250px;margin-bottom:22px}
    .ms-craft{font-size:68px;line-height:1;font-weight:700;color:#FFB547;white-space:nowrap;height:68px;display:flex;align-items:center}
    .ms-craft.long{font-size:46px}
    .ms-stat{margin-top:18px;white-space:nowrap}
    .ms-stat b{font-size:56px;font-weight:500;color:#fff;margin-right:12px}
    .ms-stat small{font-size:15px;letter-spacing:3px;color:#8FB0C0}
    .ms-line{margin-top:10px;font-size:24px;line-height:1.2;font-weight:500;color:#D7E6F0;min-height:58px}
  </style>
  <div class="dk">
    ${frame('missions', 'SPACE MISSIONS')}
    <div class="ms-hero plain" data-hero>
      <div class="ms-pic" data-pic></div>
      <div class="ms-shade" data-shade></div>
      <div class="ms-credit" data-credit style="display:none"></div>
      <div class="ms-text">
        <div class="ms-kicker" data-l-label>NEXT ROCKET LAUNCH</div>
        <div class="ms-name" data-l-name>· · ·</div>
        <div class="ms-count" data-l-count>--:--:--</div>
        <div class="ms-where" data-l-where></div>
        <div class="ms-foot" data-l-foot></div>
      </div>
    </div>
    <div class="ms-side">
      <canvas data-scale width="820" height="500"></canvas>
      <div class="ms-kicker" data-c-kicker></div>
      <div class="ms-craft" data-c-name></div>
      <div class="ms-stat"><b data-c-num></b><small data-c-unit></small></div>
      <div class="ms-line" data-c-line></div>
      <div class="ms-foot" data-c-foot></div>
    </div>
  </div>`;

  const token = { el };
  live = token;
  const alive = () => live === token;
  const $ = (s) => el.querySelector(s);
  const setText = (node, t) => { if (node && node.textContent !== t) node.textContent = t; };
  let launches = [], shown, source = null, at = null;
  let crew = 0, craftAt = 0, picFor = null;

  function photo(l) {
    const id = l && !l.sample ? l.id : null;
    if (id === picFor) return;
    picFor = id;
    $('[data-pic]').style.display = 'none';
    $('[data-shade]').style.display = 'none';
    $('[data-credit]').style.display = 'none';
    $('[data-hero]').classList.add('plain');
    if (!id) return;
    const show = (p) => {
      if (!alive() || picFor !== id || !p || !/^https?:\/\//i.test(p.url || '')) return;
      const img = new Image();
      img.onload = () => {
        if (!alive() || picFor !== id) return;
        $('[data-pic]').style.backgroundImage = `url('${encodeURI(p.url).replace(/['()\\]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}')`;
        $('[data-pic]').style.display = 'block';
        $('[data-shade]').style.display = 'block';
        $('[data-hero]').classList.remove('plain');
        if (p.credit) { setText($('[data-credit]'), `PHOTO: ${String(p.credit).toUpperCase().slice(0, 40)}`); $('[data-credit]').style.display = ''; }
      };
      img.src = p.url;
    };
    if (l.image) { show({ url: l.image, credit: l.imageCredit }); return; }
    let kept = null;
    try { kept = JSON.parse(localStorage.getItem(PIC_KEY) || 'null'); } catch (e) { kept = null; }
    if (kept && kept.id === id) { show(kept); return; }
    fetch(`https://ll.thespacedevs.com/2.3.0/launches/${encodeURIComponent(id)}/?mode=list`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        const p = { id, url: (d.image && d.image.image_url) || '', credit: (d.image && d.image.credit) || '' };
        try { localStorage.setItem(PIC_KEY, JSON.stringify(p)); } catch (e) { }
        show(p);
      })
      .catch(() => { });
  }

  function showLaunch() {
    const l = nextLaunch(launches);
    shown = l;
    photo(l);
    setText($('[data-l-foot]'), updatedText(source, at));
    if (!l) {
      setText($('[data-l-label]'), 'NEXT ROCKET LAUNCH');
      setText($('[data-l-name]'), 'NOTHING SCHEDULED');
      setText($('[data-l-count]'), '--:--:--');
      setText($('[data-l-where]'), 'CHECK BACK SOON');
      return;
    }
    setText($('[data-l-name]'), [missionName(l), l.rocket && l.rocket.toUpperCase() !== missionName(l) ? l.rocket.toUpperCase() : '', l.crewed ? 'CREWED' : ''].filter(Boolean).join(' · '));
    setText($('[data-l-where]'), [exact(l) ? passDay(new Date(l.net)) : '', statusWords(l), l.site].filter(Boolean).join(' · ').toUpperCase());
    countdown();
  }

  function countdown() {
    const l = shown;
    if (!l) return;
    const set = (a, b) => { setText($('[data-l-label]'), `NEXT ROCKET LAUNCH · ${a}`); setText($('[data-l-count]'), b); };
    const net = new Date(l.net);
    const ms = net - Date.now();
    const st = (l.statusAbbrev || '').toLowerCase();
    if (l.sample) {
      set('EXAMPLE ONLY', 'NO CLOCK');
    } else if (!exact(l)) {
      set('NO EXACT TIME YET', l.precision === 'MONTH' ? net.toLocaleDateString('en-US', { month: 'short' }).toUpperCase() : shortDate(net));
    } else if (st === 'hold' && ms > 0) {
      set('COUNTDOWN', 'ON HOLD');
    } else if (ms <= 0) {
      if (st === 'success' || st === 'in flight') set('T-PLUS', 'LIFTOFF!');
      else if (st === 'failure' || st === 'partial failure') set('RESULT', 'FAILED');
      else set('T-0 PASSED', 'NO NEWS YET');
    } else {
      const t = Math.floor(ms / 1000);
      const d = Math.floor(t / 86400);
      const hms = `${pad(Math.floor((t % 86400) / 3600))}:${pad(Math.floor((t % 3600) / 60))}:${pad(t % 60)}`;
      set('T-MINUS', d > 0 ? `${d}D ${hms}` : hms);
    }
  }

  async function loadLaunches() {
    try {
      const soon = launches.some((l) => Math.abs(new Date(l.net) - Date.now()) < HOUR && exact(l));
      const r = await getLaunches(soon ? { maxAge: 10 * 60000 } : undefined);
      if (!alive()) return;
      launches = r.launches;
      source = r.source; at = r.at;
      showLaunch();
    } catch (e) {
      console.warn(e);
    }
  }

  const g = $('[data-scale]').getContext('2d');
  g.setTransform(2, 0, 0, 2, 0, 0);
  const SX = 14, SY = 222;
  const radius = (au) => 30 + 92 * Math.log10(au / 0.04);

  function drawScale(c) {
    g.clearRect(0, 0, 410, 250);
    g.lineWidth = 1.5;
    g.font = "600 11px 'JetBrains Mono', monospace";
    g.textAlign = 'center'; g.textBaseline = 'middle';
    [['EARTH', 1, '#6FA8FF'], ['JUPITER', 5.2, '#F2A07B'], ['NEPTUNE', 30.1, '#5CE1E6']].forEach(([name, au, color]) => {
      g.strokeStyle = color; g.globalAlpha = 0.5;
      g.beginPath(); g.arc(SX, SY, radius(au), -Math.PI / 2, 0); g.stroke();
      g.globalAlpha = 1; g.fillStyle = color;
      g.fillText(name, SX + radius(au), SY + 16);
    });
    const sun = g.createRadialGradient(SX, SY, 0, SX, SY, 26);
    sun.addColorStop(0, '#FFF3D6'); sun.addColorStop(0.35, '#FFB547'); sun.addColorStop(1, 'rgba(255,181,71,0)');
    g.fillStyle = sun;
    g.beginPath(); g.arc(SX, SY, 26, 0, Math.PI * 2); g.fill();
    const r = radius(c.au), a = (24 * Math.PI) / 180;
    const x = SX + r * Math.cos(a), y = SY - r * Math.sin(a);
    const trail = g.createLinearGradient(SX, SY, x, y);
    trail.addColorStop(0, 'rgba(255,181,71,0)'); trail.addColorStop(1, 'rgba(255,181,71,.9)');
    g.strokeStyle = trail; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(SX, SY); g.lineTo(x, y); g.stroke();
    g.fillStyle = 'rgba(255,181,71,.25)';
    g.beginPath(); g.arc(x, y, 13, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill();
  }

  function showCraft() {
    const list = crafts(crew);
    const c = list[craftAt % list.length];
    setText($('[data-c-kicker]'), c.kicker);
    setText($('[data-c-name]'), c.name);
    $('[data-c-name]').classList.toggle('long', c.name.length > 9);
    setText($('[data-c-num]'), c.num);
    setText($('[data-c-unit]'), c.unit);
    setText($('[data-c-line]'), c.line);
    setText($('[data-c-foot]'), c.foot);
    drawScale(c);
  }

  showCraft();
  rotate = setInterval(() => { if (!document.hidden) { craftAt++; showCraft(); } }, CRAFT_MS);
  getCrew().then((c) => { if (alive() && c && c.onIss) crew = c.onIss; }).catch(() => {});

  loadLaunches();
  reload = setInterval(loadLaunches, 15 * 60 * 1000);
  tick = setInterval(() => {
    if (document.hidden) return;
    if (nextLaunch(launches) !== shown) showLaunch(); else countdown();
    tickFrame(el);
  }, 1000);
}

export function unmount() {
  clearInterval(tick);
  clearInterval(reload);
  clearInterval(rotate);
  live = null;
}
