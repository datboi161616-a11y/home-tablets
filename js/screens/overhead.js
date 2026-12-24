// Tom · Overhead: the planes above the house right now, on a live map.
// A dark map centred on the house, a plane on it for every aircraft within 25 miles,
// pointing the way it is flying, and one of them called out beside the map with its real
// photograph, route and height (the most interesting one in range, else the closest; a tap
// on another plane picks that one instead). `#/overhead/<hex>` opens with that aircraft picked.
//
// Cheap to leave on: the map is a handful of still pictures (OpenStreetMap's own map tiles, credited on
// the map, turned dark on the screen); only the planes are redrawn, on one canvas,
// twice a second with plain timers. The feed is asked once a minute, like the Planes page.
import { getLocation } from '../services/location.js';
import {
  getAircraft, getRoutes, advance, flightLabel, typeName, airlineOf, routeText, fmtAlt, fmtMiles,
  compassShort, interest, RADIUS_NM, getAircraftInfo,
} from '../services/aircraft.js';
import { FRAME_CSS, frame, tickFrame, sharpCanvas } from '../services/deckframe.js';

const FRAME_MS = 500;
const POLL_MS = 60 * 1000;
const MAP = { left: 90, top: 52, width: 1170, height: 696 }; // the map's window on the screen
const CX = 440, CY = 400, R = 300;                           // the house, and 25 miles from it, on the screen
const PLANE = 'M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z'; // 24 x 24, nose up

// Web Mercator: a place -> its pixel on the whole-world map at zoom z.
const worldX = (lon, z) => ((lon + 180) / 360) * 256 * 2 ** z;
const worldY = (lat, z) => {
  const s = Math.sin((lat * Math.PI) / 180);
  return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256 * 2 ** z;
};

let live = null;
let frameTimer = 0;
let pollTimer = 0;

export function mount(el, ctx = {}) {
  el.innerHTML = `
  <link rel="stylesheet" crossorigin href="https://fonts.googleapis.com/css2?family=Oxanium:wght@300;500;700&family=JetBrains+Mono:wght@400;600&display=swap">
  <style>${FRAME_CSS}
    .oh-map{position:absolute;left:${MAP.left}px;top:${MAP.top}px;width:${MAP.width}px;height:${MAP.height}px;overflow:hidden;border-radius:26px 0 0 26px;background:#0B0F14}
    .oh-map div{position:absolute;left:0;top:0;right:0;bottom:0;filter:invert(1) hue-rotate(180deg) saturate(.5) brightness(.95) contrast(1.05)}
    .oh-map img{position:absolute;max-width:none}
    .oh-credit{position:absolute;padding:2px 6px;background:rgba(0,0,0,.6);left:${MAP.left + 14}px;top:${MAP.top + MAP.height - 24}px;font:11px 'JetBrains Mono',monospace;color:#7A8894}
    .oh-side{position:absolute;left:800px;right:20px;top:${MAP.top}px;height:${MAP.height}px;box-sizing:border-box;padding:16px 24px 0 26px;
      background:rgba(0,0,0,.84);border-left:2px solid #FFB547;display:flex;flex-direction:column;justify-content:center}
    .oh-pic{height:236px;margin-bottom:8px;border-radius:30px 0 0 30px;background:#0B1220 no-repeat center/cover;display:none}
    .oh-reg{font-size:14px;letter-spacing:3px;color:#6F8FA0;min-height:18px;margin-bottom:16px;white-space:nowrap;overflow:hidden}
    .oh-kicker{font-size:17px;letter-spacing:5px;color:#5CE1E6;margin-bottom:10px}
    .oh-flight{font-size:68px;line-height:1;font-weight:700;color:#FFB547;white-space:nowrap}
    .oh-what{margin-top:12px;font-size:21px;letter-spacing:2px;color:#8FB0C0;min-height:28px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .oh-route{margin-top:14px;font-size:30px;line-height:1.15;font-weight:500;color:#fff;min-height:36px}
    .oh-stats{margin-top:20px;display:flex}
    .oh-stats div{margin-right:40px}
    .oh-stats b{display:block;font-size:40px;font-weight:500;color:#D7E6F0;white-space:nowrap}
    .oh-stats small{font-size:14px;letter-spacing:3px;color:#6F8FA0}
    .oh-count{margin-top:24px;font-size:16px;letter-spacing:4px;color:#B8A1FF}
  </style>
  <div class="dk">
    ${frame('overhead', 'OVERHEAD NOW')}
    <div class="oh-map"><div data-map></div></div>
    <canvas data-planes style="position:absolute;left:0;top:0;width:1280px;height:800px"></canvas>
    <div class="oh-credit">© OpenStreetMap contributors</div>
    <div class="oh-side" data-side>
      <div class="oh-pic" data-pic></div>
      <div class="oh-reg" data-reg></div>
      <div class="oh-kicker" data-kicker>SCANNING</div>
      <div class="oh-flight" data-flight>· · ·</div>
      <div class="oh-what" data-what></div>
      <div class="oh-route" data-route></div>
      <div class="oh-stats">
        <div><b data-alt></b><small>ALTITUDE</small></div>
        <div><b data-dist></b><small>AWAY</small></div>
      </div>
      <div class="oh-count" data-count></div>
    </div>
  </div>`;

  const token = { el };
  live = token;
  const alive = () => live === token;
  const $ = (s) => el.querySelector(s);
  const setText = (node, t) => { if (node && node.textContent !== t) node.textContent = t; };
  const canvas = $('[data-planes]');
  const g = sharpCanvas(el, canvas);
  const plane = new Path2D(PLANE);
  let loc = null, data = null, picked = null;
  let chosen = (ctx.args && ctx.args[0]) || null; // a plane he tapped (or arrived for): it stays picked while it is in range
  let shown = [];    // the planes drawn last, with where: [{ hex, x, y }]
  let place = null;  // lat, lon -> a spot on the screen (set once the house is known)
  const routes = {};

  // A tap on a plane picks it.
  canvas.addEventListener('click', (e) => {
    const box = canvas.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * 1280, y = ((e.clientY - box.top) / box.height) * 800;
    let best = null, near = 48;
    for (const p of shown) { const d = Math.hypot(p.x - x, p.y - y); if (d < near) { near = d; best = p; } }
    if (best) { chosen = best.hex; draw(true); }
  });

  /** Lay the map: the tiles around the house, sized so 25 miles is R pixels. */
  function layMap() {
    const metres = (RADIUS_NM * 1852) / R; // metres to a pixel on the screen
    const zf = Math.log2((156543.03 * Math.cos((loc.lat * Math.PI) / 180)) / metres);
    const z = Math.max(3, Math.min(12, Math.ceil(zf)));
    const k = 2 ** (zf - z);               // tiles are drawn this much smaller than their 256 px
    const hx = worldX(loc.lon, z), hy = worldY(loc.lat, z);
    place = (lat, lon) => [CX + (worldX(lon, z) - hx) * k, CY + (worldY(lat, z) - hy) * k];
    const side = 256 * k, n = 2 ** z;
    const x0 = Math.floor((hx - (CX - MAP.left) / k) / 256), x1 = Math.floor((hx + (MAP.left + MAP.width - CX) / k) / 256);
    const y0 = Math.floor((hy - (CY - MAP.top) / k) / 256), y1 = Math.floor((hy + (MAP.top + MAP.height - CY) / k) / 256);
    let html = '';
    for (let ty = Math.max(0, y0); ty <= Math.min(n - 1, y1); ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const left = CX - MAP.left + (tx * 256 - hx) * k, top = CY - MAP.top + (ty * 256 - hy) * k;
        html += `<img alt="" src="https://tile.openstreetmap.org/${z}/${((tx % n) + n) % n}/${ty}.png" style="left:${left.toFixed(1)}px;top:${top.toFixed(1)}px;width:${(side + 0.6).toFixed(1)}px;height:${(side + 0.6).toFixed(1)}px">`;
      }
    }
    $('[data-map]').innerHTML = html;
  }

  const current = () => {
    if (!data || !loc) return [];
    const dt = Math.min(600, Math.max(0, (Date.now() - data.at) / 1000));
    return data.list.filter((a) => !a.onGround).map((a) => advance(a, loc, dt)).sort((a, b) => a.dst - b.dst);
  };
  const pick = (list) => {
    const his = chosen && list.find((a) => a.hex === chosen);
    if (his) return his;
    if (data) chosen = null;
    const near = list.filter((a) => a.dst <= RADIUS_NM);
    let best = near[0] || null, score = best ? interest(best) : 0;
    for (const a of near) { const s = interest(a); if (s > score) { best = a; score = s; } }
    return best;
  };

  // A photograph of the actual aircraft, when the registry has one.
  function photo(hex) {
    const box = $('[data-pic]');
    box.style.display = 'none';
    setText($('[data-reg]'), '');
    if (!hex) return;
    getAircraftInfo(hex).then((info) => {
      // Only a plain web address from the feed becomes a picture (never data: or javascript:).
      if (!alive() || picked !== hex || !info || !/^https?:\/\//i.test(info.photo || '')) return;
      const img = new Image();
      img.onload = () => {
        if (!alive() || picked !== hex) return;
        box.style.backgroundImage = `url('${encodeURI(info.photo).replace(/['()\\]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}')`;
        setText($('[data-reg]'), ['THIS AIRCRAFT', info.reg, info.owner].filter(Boolean).join(' · ').toUpperCase());
        box.style.display = 'block';
      };
      img.src = info.photo;
    }).catch(() => { /* no photo: the words read fine without */ });
  }

  function words(list, best) {
    const was = picked;
    picked = best ? best.hex : null;
    if (picked !== was) {
      photo(picked);
      if (best && !data.sample && best.callsign && !routes[best.callsign]) {
        getRoutes([best], 1).then((got) => { if (alive() && got[best.callsign]) routes[best.callsign] = got[best.callsign]; }).catch(() => {});
      }
    }
    if (!data) return;
    if (!best) {
      setText($('[data-kicker]'), 'ALL QUIET');
      setText($('[data-flight]'), 'CLEAR SKY');
      setText($('[data-what]'), '');
      setText($('[data-route]'), 'Nothing flying within 25 miles');
      ['alt', 'dist'].forEach((k) => setText($(`[data-${k}]`), '—'));
    } else {
      const r = routes[best.callsign];
      const type = typeName(best);
      setText($('[data-kicker]'), chosen ? 'YOU PICKED' : interest(best) > 0 ? 'WORTH A LOOK' : best.dst < 3 ? 'RIGHT ABOVE YOU' : 'NEAREST TO YOU');
      setText($('[data-flight]'), flightLabel(best, r));
      setText($('[data-what]'), [airlineOf(best), /^UN(KNOWN|LISTED)/.test(type) ? '' : type].filter(Boolean).join(' · '));
      setText($('[data-route]'), routeText(best, r));
      setText($('[data-alt]'), fmtAlt(best));
      setText($('[data-dist]'), `${fmtMiles(best.dst)} ${compassShort(best.dir)}`);
    }
    setText($('[data-count]'), data.sample ? 'SAMPLE TRAFFIC · NO LIVE FEED'
      : `${list.filter((a) => a.dst <= RADIUS_NM).length} AIRCRAFT WITHIN 25 MILES`);
  }

  function draw(once) {
    if (!alive()) return;
    if (once !== true) frameTimer = setTimeout(draw, FRAME_MS);
    if (document.hidden || !place) return;
    const list = current();
    const best = pick(list);
    words(list, best);
    tickFrame(el);

    g.clearRect(0, 0, 1280, 800);
    g.save();
    g.beginPath(); g.rect(MAP.left, MAP.top, MAP.width, MAP.height); g.clip();
    // 25 miles around the house, and the house.
    g.setLineDash([6, 8]);
    g.lineWidth = 1.5;
    g.strokeStyle = 'rgba(92,225,230,.45)';
    g.beginPath(); g.arc(CX, CY, R, 0, Math.PI * 2); g.stroke();
    g.setLineDash([]);
    g.fillStyle = 'rgba(92,225,230,.25)';
    g.beginPath(); g.arc(CX, CY, 13, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#5CE1E6';
    g.beginPath(); g.arc(CX, CY, 5, 0, Math.PI * 2); g.fill();
    g.font = "600 13px 'JetBrains Mono', monospace";
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('HOME', CX, CY + 24);

    shown = [];
    for (const a of list.slice(0, 30)) {
      const [x, y] = place(a.lat, a.lon);
      if (x < MAP.left - 20 || x > 790 || y < MAP.top - 20 || y > MAP.top + MAP.height + 20) continue;
      const mine = best && a.hex === best.hex;
      shown.push({ hex: a.hex, x, y });
      // Where the picked one has been: a line back along its track.
      if (mine) {
        const back = advance(a, loc, -150);
        const [bx, by] = place(back.lat, back.lon);
        const trail = g.createLinearGradient(x, y, bx, by);
        trail.addColorStop(0, 'rgba(255,107,74,.9)');
        trail.addColorStop(1, 'rgba(255,107,74,0)');
        g.strokeStyle = trail; g.lineWidth = 3;
        g.beginPath(); g.moveTo(x, y); g.lineTo(bx, by); g.stroke();
      }
      const s = mine ? 1.9 : 1.35;
      g.save();
      g.translate(x, y);
      g.rotate(((a.track || 0) * Math.PI) / 180);
      g.scale(s, s);
      g.translate(-11.5, -12.5);
      g.lineWidth = 1.6 / s;
      g.strokeStyle = '#0B0F14';
      g.stroke(plane);
      g.fillStyle = mine ? '#FF6B4A' : '#FFD23F';
      g.fill(plane);
      g.restore();
      const label = flightLabel(a, routes[a.callsign]);
      g.font = `600 ${mine ? 15 : 12}px 'JetBrains Mono', monospace`;
      const w = g.measureText(label).width + 10, ly = y + (mine ? 34 : 25);
      g.fillStyle = mine ? '#FF6B4A' : 'rgba(11,15,20,.78)';
      g.fillRect(x - w / 2, ly - 9, w, 18);
      g.fillStyle = mine ? '#000' : '#FFD23F';
      g.fillText(label, x, ly + 1);
    }
    g.restore();
  }

  async function poll() {
    try {
      const d = await getAircraft(loc);
      if (!alive()) return;
      data = d;
      draw(true);
    } catch (e) {
      console.error(e);
      if (alive() && !data) setText($('[data-count]'), 'RADAR NOT ANSWERING · TRYING AGAIN SHORTLY');
    } finally {
      if (alive()) pollTimer = setTimeout(poll, POLL_MS);
    }
  }

  (async () => {
    try { loc = await getLocation(); } catch (e) { loc = { lat: 40.7128, lon: -74.006, town: 'New York', guessed: true }; }
    if (!alive()) return;
    layMap();
    poll();
  })();
  draw();
}

export function unmount() {
  clearTimeout(frameTimer);
  clearTimeout(pollTimer);
  live = null;
}
