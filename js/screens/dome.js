// Tom · Sky now: the sky above the house at this minute, as something to look at.
// A dome looking straight up (the middle is overhead, the edge is the horizon, north at the
// top, the same way round as the Tonight's sky page): the brightest real stars with a few
// famous patterns joined up, the planets, the Moon at its phase and, by day, the Sun, with
// the stars faint behind the blue. Beside it, in large type, the brightest thing up now.
//
// The stars themselves are a real picture of the whole sky (NASA's Deep Star Map, public
// domain), turned and wrapped onto the dome for this place and minute, so the Milky Way and
// every faint star sit where they really are. Until it arrives (or with no internet) the
// brightest stars are drawn as dots instead. Where things are is worked out on the screen
// (js/services/astro.js). Positions are worked out once a minute; the canvas is redrawn four times a
// second so the stars twinkle.
import { getLocation } from '../services/location.js';
import { position, sunAlt, moonPhase, altWords, gmst } from '../services/astro.js';
import { timeText } from '../services/display.js';
import { FRAME_CSS, frame, tickFrame, sharpCanvas } from '../services/deckframe.js';

const FRAME_MS = 250;
const CX = 440, CY = 400, R = 320;
// The whole sky as one picture: right ascension across (0h in the middle, growing leftwards),
// declination down. NASA's server hands out a copy this wide.
const STAR_MAP = 'https://assets.science.nasa.gov/dynamicimage/assets/science/cds/svs/a000000/a004800/a004851/starmap_2020_4k_print.jpg?w=2048';
const WRAP_MS = 3 * 60 * 1000; // the sky turns a quarter of a degree a minute: wrap it again this often
const POINTS = ['NORTH', 'NORTHEAST', 'EAST', 'SOUTHEAST', 'SOUTH', 'SOUTHWEST', 'WEST', 'NORTHWEST'];
const toward = (az) => POINTS[Math.round(az / 45) % 8];

// The brightest stars seen from the northern half of the world:
// name, right ascension (hours), declination (degrees), brightness (magnitude; lower = brighter).
const STARS = [
  ['Sirius', 6.752, -16.72, -1.46], ['Arcturus', 14.261, 19.18, -0.05], ['Vega', 18.616, 38.78, 0.03], ['Capella', 5.278, 46.0, 0.08],
  ['Rigel', 5.242, -8.2, 0.13], ['Procyon', 7.655, 5.22, 0.34], ['Betelgeuse', 5.919, 7.41, 0.5], ['Altair', 19.846, 8.87, 0.77],
  ['Aldebaran', 4.599, 16.51, 0.85], ['Antares', 16.49, -26.43, 1.0], ['Spica', 13.42, -11.16, 1.0], ['Pollux', 7.755, 28.03, 1.14],
  ['Fomalhaut', 22.961, -29.62, 1.16], ['Deneb', 20.69, 45.28, 1.25], ['Regulus', 10.139, 11.97, 1.35], ['Adhara', 6.977, -28.97, 1.5],
  ['Castor', 7.577, 31.89, 1.58], ['Shaula', 17.56, -37.1, 1.63], ['Bellatrix', 5.419, 6.35, 1.64], ['Elnath', 5.438, 28.61, 1.65],
  ['Alnilam', 5.604, -1.2, 1.69], ['Alnitak', 5.679, -1.94, 1.77], ['Mintaka', 5.533, -0.3, 2.23], ['Saiph', 5.796, -9.67, 2.06],
  ['Alioth', 12.9, 55.96, 1.77], ['Dubhe', 11.062, 61.75, 1.79], ['Mirfak', 3.405, 49.86, 1.8], ['Wezen', 7.14, -26.39, 1.84],
  ['Alkaid', 13.792, 49.31, 1.86], ['Menkalinan', 5.992, 44.95, 1.9], ['Alhena', 6.629, 16.4, 1.92], ['Polaris', 2.53, 89.26, 1.98],
  ['Mirzam', 6.378, -17.96, 1.98], ['Alphard', 9.46, -8.66, 1.98], ['Hamal', 2.12, 23.46, 2.0], ['Algieba', 10.333, 19.84, 2.1],
  ['Diphda', 0.726, -17.99, 2.02], ['Mizar', 13.399, 54.93, 2.2], ['Nunki', 18.921, -26.3, 2.05], ['Alpheratz', 0.14, 29.09, 2.06],
  ['Mirach', 1.163, 35.62, 2.05], ['Almach', 2.065, 42.33, 2.1], ['Kochab', 14.845, 74.16, 2.08], ['Rasalhague', 17.582, 12.56, 2.07],
  ['Algol', 3.136, 40.96, 2.1], ['Denebola', 11.818, 14.57, 2.13], ['Sadr', 20.37, 40.26, 2.2], ['Schedar', 0.675, 56.54, 2.23],
  ['Caph', 0.153, 59.15, 2.27], ['Navi', 0.945, 60.72, 2.4], ['Ruchbah', 1.43, 60.24, 2.68], ['Segin', 1.907, 63.67, 3.37],
  ['Merak', 11.031, 56.38, 2.37], ['Phecda', 11.897, 53.69, 2.44], ['Megrez', 12.257, 57.03, 3.31], ['Alphecca', 15.578, 26.71, 2.2],
  ['Eltanin', 17.943, 51.49, 2.23], ['Enif', 21.736, 9.88, 2.4], ['Scheat', 23.063, 28.08, 2.4], ['Markab', 23.079, 15.21, 2.5],
  ['Algenib', 0.221, 15.18, 2.83], ['Albireo', 19.512, 27.96, 3.1], ['Zubeneschamali', 15.283, -9.38, 2.6], ['Dschubba', 16.006, -22.62, 2.3],
  ['Sabik', 17.173, -15.72, 2.4], ['Kaus Australis', 18.403, -34.38, 1.85], ['Menkar', 3.038, 4.09, 2.5], ['Alcyone', 3.791, 24.11, 2.87],
  ['Vindemiatrix', 13.036, 10.96, 2.8], ['Izar', 14.75, 27.07, 2.4], ['Muphrid', 13.911, 18.4, 2.7], ['Tarazed', 19.771, 10.61, 2.7],
  ['Gienah', 20.77, 33.97, 2.5], ['Alderamin', 21.31, 62.59, 2.5], ['Cor Caroli', 12.934, 38.32, 2.9], ['Unukalhai', 15.738, 6.43, 2.6],
  ['Kornephoros', 16.504, 21.49, 2.8], ['Mebsuta', 6.732, 25.13, 3.0], ['Tejat', 6.383, 22.51, 2.9], ['Aludra', 7.402, -29.3, 2.45],
  ['Zosma', 11.235, 20.52, 2.56], ['Chertan', 11.237, 15.43, 3.3], ['Arneb', 5.545, -17.82, 2.6], ['Cursa', 5.131, -5.09, 2.8],
];
// Famous patterns: the stars joined up, and where the name goes (the first star listed).
const PATTERNS = [
  ['ORION', ['Betelgeuse', 'Bellatrix'], ['Betelgeuse', 'Alnitak'], ['Bellatrix', 'Mintaka'], ['Alnitak', 'Alnilam'], ['Alnilam', 'Mintaka'], ['Alnitak', 'Saiph'], ['Mintaka', 'Rigel'], ['Saiph', 'Rigel']],
  ['BIG DIPPER', ['Dubhe', 'Merak'], ['Merak', 'Phecda'], ['Phecda', 'Megrez'], ['Megrez', 'Dubhe'], ['Megrez', 'Alioth'], ['Alioth', 'Mizar'], ['Mizar', 'Alkaid']],
  ['CASSIOPEIA', ['Caph', 'Schedar'], ['Schedar', 'Navi'], ['Navi', 'Ruchbah'], ['Ruchbah', 'Segin']],
  ['SUMMER TRIANGLE', ['Vega', 'Deneb'], ['Deneb', 'Altair'], ['Altair', 'Vega']],
  ['PEGASUS', ['Alpheratz', 'Scheat'], ['Scheat', 'Markab'], ['Markab', 'Algenib'], ['Algenib', 'Alpheratz']],
  ['GEMINI', ['Castor', 'Pollux'], ['Castor', 'Mebsuta'], ['Mebsuta', 'Tejat'], ['Pollux', 'Alhena']],
  ['LEO', ['Regulus', 'Algieba'], ['Algieba', 'Zosma'], ['Zosma', 'Denebola'], ['Denebola', 'Chertan'], ['Chertan', 'Regulus']],
];
const PLANETS = [['venus', 'VENUS', '#FFF3D6', 7], ['jupiter', 'JUPITER', '#FFB547', 7], ['mars', 'MARS', '#FF8A65', 5], ['saturn', 'SATURN', '#E9E4D6', 5], ['mercury', 'MERCURY', '#C9C2B5', 4]];
// A real photograph of each, from NASA's Image Library (public domain), shown beside the dome.
const PICS = {
  sun: 'GSFC_20171208_Archive_e000759/GSFC_20171208_Archive_e000759~medium.jpg', moon: 'GSFC_20171208_Archive_e001861/GSFC_20171208_Archive_e001861~medium.jpg',
  venus: 'PIA00271/PIA00271~medium.jpg', jupiter: 'GSFC_20171208_Archive_e000103/GSFC_20171208_Archive_e000103~medium.jpg', mars: 'PIA00407/PIA00407~medium.jpg',
  saturn: 'PIA06193/PIA06193~medium.jpg',
};
// How tall each photograph is drawn on the dome (px). The pictures have black around them,
// which adds nothing to a dark sky, so they are simply laid over it.
const ON_DOME = { sun: 64, moon: 52, venus: 34, jupiter: 44, mars: 30, saturn: 40 };

let live = null;
let frameTimer = 0;

export function mount(el) {
  el.innerHTML = `
  <link rel="stylesheet" crossorigin href="https://fonts.googleapis.com/css2?family=Oxanium:wght@300;500;700&family=JetBrains+Mono:wght@400;600&display=swap">
  <style>${FRAME_CSS}
    .dm-side{position:absolute;left:800px;right:20px;top:52px;height:696px;box-sizing:border-box;padding:16px 24px 0 26px;
      background:rgba(0,0,0,.84);border-left:2px solid #FFB547;display:flex;flex-direction:column;justify-content:center}
    .dm-pic{height:236px;margin-bottom:24px;border-radius:30px 0 0 30px;background:#000 no-repeat center/contain;display:none}
    .dm-kicker{font-size:17px;letter-spacing:5px;color:#5CE1E6;margin-bottom:10px}
    .dm-big{font-size:72px;line-height:1;font-weight:700;color:#FFB547;white-space:nowrap}
    .dm-where{margin-top:16px;font-size:34px;line-height:1.15;font-weight:500;color:#fff;min-height:40px}
    .dm-also{margin-top:28px;min-height:76px}
    .dm-also div{font-size:22px;letter-spacing:2px;color:#8FB0C0;margin-bottom:12px;white-space:nowrap}
    .dm-also b{color:#D7E6F0;font-weight:500}
    .dm-foot{margin-top:26px;font-size:17px;letter-spacing:4px;color:#B8A1FF}
  </style>
  <div class="dk">
    <canvas data-dome aria-hidden="true" style="position:absolute;left:0;top:0;width:1280px;height:800px"></canvas>
    ${frame('dome', 'THE SKY ABOVE YOU')}
    <div class="dm-side" data-side>
      <div class="dm-pic" data-pic></div>
      <div class="dm-kicker" data-kicker>LOOKING UP</div>
      <div class="dm-big" data-big>· · ·</div>
      <div class="dm-where" data-where></div>
      <div class="dm-also" data-also></div>
      <div class="dm-foot" data-foot></div>
    </div>
  </div>`;

  const token = { el };
  live = token;
  const alive = () => live === token;
  const $ = (s) => el.querySelector(s);
  const g = sharpCanvas(el, $('[data-dome]'));
  let loc = null;
  // The real sky: the picture's pixels, and the dome made from them.
  let map = null, wrapped = null, wrappedAt = 0;
  const mapImg = new Image();
  mapImg.crossOrigin = 'anonymous';
  mapImg.onload = () => {
    if (!alive()) return;
    try {
      const c = document.createElement('canvas');
      c.width = 2048; c.height = 1024;
      const cg = c.getContext('2d');
      cg.drawImage(mapImg, 0, 0, 2048, 1024);
      map = cg.getImageData(0, 0, 2048, 1024).data;
    } catch (e) { map = null; }
  };
  mapImg.src = STAR_MAP;

  /** Wrap the sky picture onto the dome for this place and moment. */
  function wrap(now) {
    const D = Math.PI / 180, size = 2 * R;
    if (!wrapped) { wrapped = document.createElement('canvas'); wrapped.width = size; wrapped.height = size; }
    const wg = wrapped.getContext('2d');
    const out = wg.createImageData(size, size), px = out.data;
    const sl = Math.sin(loc.lat * D), cl = Math.cos(loc.lat * D);
    const lst = (gmst(now) + loc.lon) * D; // which way the sky is turned right now
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x - R + 0.5, dy = y - R + 0.5, r = Math.sqrt(dx * dx + dy * dy) / R;
        if (r > 1) continue;
        const alt = (1 - r) * Math.PI / 2, az = Math.atan2(dx, -dy);
        const sa = Math.sin(alt), ca = Math.cos(alt), cz = Math.cos(az);
        const dec = Math.asin(sl * sa + cl * ca * cz);
        const ra = lst - Math.atan2(-Math.sin(az) * ca, sa * cl - ca * sl * cz);
        let u = (0.5 - ra / (2 * Math.PI)) % 1; if (u < 0) u += 1;
        const i = 4 * (Math.min(1023, Math.floor(((Math.PI / 2 - dec) / Math.PI) * 1024)) * 2048 + Math.min(2047, Math.floor(u * 2048)));
        const o = 4 * (y * size + x);
        px[o] = Math.min(255, map[i] * 1.5); px[o + 1] = Math.min(255, map[i + 1] * 1.5); px[o + 2] = Math.min(255, map[i + 2] * 1.5); px[o + 3] = 255;
      }
    }
    wg.putImageData(out, 0, 0);
    wrappedAt = now.getTime();
  }
  // The photographs, fetched once; a body is a plain dot until its picture has arrived.
  const pics = {};
  for (const id in PICS) {
    const img = new Image();
    img.onload = () => { pics[id] = img; };
    img.src = `https://images-assets.nasa.gov/image/${PICS[id]}`;
  }
  // Lay a body's photograph on the dome, centred on x, y. False while it hasn't arrived.
  const paste = (id, x, y) => {
    const img = pics[id];
    if (!img) return false;
    const h = ON_DOME[id], w = (h * img.naturalWidth) / img.naturalHeight;
    g.globalCompositeOperation = 'lighter';
    g.drawImage(img, x - w / 2, y - h / 2, w, h);
    g.globalCompositeOperation = 'source-over';
    return true;
  };
  let sky = null;     // what was worked out this minute
  let skyAt = 0;


  // Altitude / direction -> a spot on the dome (overhead in the middle, north up, east right).
  const spot = (p) => {
    const r = (R * (90 - p.alt)) / 90, a = (p.az * Math.PI) / 180;
    return [CX + r * Math.sin(a), CY - r * Math.cos(a)];
  };

  /** When the sky is next dark (Sun 6° below the horizon), within a day. */
  function darkAt(now) {
    for (let m = 5; m <= 24 * 60; m += 5) {
      const t = new Date(now.getTime() + m * 60000);
      if (sunAlt(t, loc.lat, loc.lon) < -6) return t;
    }
    return null;
  }

  function work() {
    const now = new Date();
    skyAt = now.getTime();
    const at = (body) => position(body, now, loc.lat, loc.lon);
    const sun = at('sun');
    // 1 = fully dark, 0.12 = broad daylight (the stars are still there, behind the blue).
    const dark = sun.alt < -12 ? 1 : sun.alt > 0 ? 0.12 : 0.12 + 0.88 * (-sun.alt / 12);
    const stars = {};
    for (const [name, ra, dec, mag] of STARS) {
      const p = at({ ra: ra * 15, dec });
      if (p.alt > 0) stars[name] = { xy: spot(p), mag, p };
    }
    const moon = at('moon');
    const phase = moonPhase(now);
    const planets = PLANETS.map(([id, name, color, size]) => ({ id, name, color, size, p: at(id) })).filter((x) => x.p.alt > 3);
    sky = { sun, dark, stars, moon, phase, planets };

    // The words: the brightest thing up now first.
    const day = sun.alt > -6;
    const up = [];
    if (moon.alt > 3 && phase.fraction > 0.03) up.push({ id: 'moon', name: 'THE MOON', p: moon });
    planets.forEach((x) => up.push(x));
    if (!day) {
      Object.keys(stars).filter((n) => stars[n].mag < 1.3 && stars[n].p.alt > 10).sort((a, b) => stars[a].mag - stars[b].mag)
        .forEach((n) => up.push({ name: n.toUpperCase(), p: stars[n].p }));
    }
    const line = (x) => `${toward(x.p.az)} · ${altWords(x.p.alt)}`;
    const set = (sel, t) => { const n = $(sel); if (n.textContent !== t) n.textContent = t; };
    // The photograph of whatever is named in large type (a star has none: the words move up).
    const show = (id) => {
      const box = $('[data-pic]');
      if (box.dataset.id === (id || '')) return;
      box.dataset.id = id || '';
      box.style.display = 'none';
      if (!PICS[id]) return;
      box.style.backgroundImage = `url('https://images-assets.nasa.gov/image/${PICS[id]}')`;
      box.style.display = 'block';
    };
    if (day && sun.alt > -0.8) {
      const t = darkAt(now);
      set('[data-kicker]', 'DAYLIGHT');
      set('[data-big]', 'THE SUN');
      show('sun');
      set('[data-where]', line({ p: sun }));
      $('[data-also]').innerHTML = (t ? `<div>STARS OUT AT <b>${timeText(t).toUpperCase()}</b></div>` : '')
        + up.slice(0, 1).map((x) => `<div><b>${x.name}</b> · ${line(x)}</div>`).join('');
    } else {
      const first = up[0];
      set('[data-kicker]', day ? 'TWILIGHT · FIRST LIGHTS' : 'BRIGHTEST RIGHT NOW');
      set('[data-big]', first ? first.name : 'STARS');
      show(first && first.id);
      set('[data-where]', first ? line(first) : 'A dark sky tonight');
      $('[data-also]').innerHTML = up.slice(1, 3).map((x) => `<div><b>${x.name}</b> · ${line(x)}</div>`).join('');
    }
    set('[data-foot]', `MOON ${Math.round(phase.fraction * 100)}% LIT · ${phase.name.toUpperCase()}`);
  }

  function draw() {
    if (!alive()) return;
    frameTimer = setTimeout(draw, FRAME_MS);
    if (document.hidden || !loc) return;
    if (Date.now() - skyAt > 60000) work();
    if (map && Date.now() - wrappedAt > WRAP_MS) wrap(new Date());
    tickFrame(el);
    const { sun, dark, stars, moon, phase, planets } = sky;
    const tick = Math.floor(Date.now() / FRAME_MS);

    g.clearRect(0, 0, 1280, 800);
    // The sky itself: deep blue by day, near black at night.
    const d = 1 - (dark - 0.12) / 0.88; // 1 = day
    const bg = g.createRadialGradient(CX, CY, 0, CX, CY, R);
    bg.addColorStop(0, `rgb(${Math.round(6 + 20 * d)},${Math.round(12 + 62 * d)},${Math.round(30 + 110 * d)})`);
    bg.addColorStop(1, `rgb(${Math.round(2 + 14 * d)},${Math.round(4 + 38 * d)},${Math.round(12 + 76 * d)})`);
    g.fillStyle = bg;
    g.beginPath(); g.arc(CX, CY, R, 0, Math.PI * 2); g.fill();
    g.save();
    g.beginPath(); g.arc(CX, CY, R, 0, Math.PI * 2); g.clip();
    // The real stars, fading out as the day comes.
    if (wrapped) {
      g.globalAlpha = dark;
      g.globalCompositeOperation = 'lighter';
      g.drawImage(wrapped, CX - R, CY - R, 2 * R, 2 * R);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
    }

    // Patterns: thin lines between their stars, when both ends are up.
    g.lineWidth = 1;
    g.strokeStyle = `rgba(111,168,255,${0.5 * dark})`;
    g.font = "600 13px 'JetBrains Mono', monospace";
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const [name, ...lines] of PATTERNS) {
      let shown = 0;
      g.beginPath();
      for (const [a, b] of lines) {
        if (!stars[a] || !stars[b]) continue;
        g.moveTo(stars[a].xy[0], stars[a].xy[1]); g.lineTo(stars[b].xy[0], stars[b].xy[1]);
        shown++;
      }
      g.stroke();
      const anchor = stars[lines[0][0]];
      if (shown >= lines.length / 2 && anchor) {
        g.fillStyle = `rgba(111,168,255,${0.85 * dark})`;
        g.fillText(name, anchor.xy[0], anchor.xy[1] - 16);
      }
    }
    // Stars: brighter ones bigger; each flickers a little on its own beat.
    let i = 0;
    for (const name in stars) {
      const s = stars[name];
      if (wrapped && s.mag > 1.6) { i++; continue; } // the picture already shows it: only the brightest twinkle
      const size = Math.max(1, 3.6 - s.mag * 0.85);
      const flick = 0.78 + 0.22 * Math.sin(tick * 0.9 + i * 2.4);
      g.globalAlpha = Math.min(1, dark * flick * (s.mag < 1.5 ? 1 : 0.8));
      g.fillStyle = '#fff';
      g.beginPath(); g.arc(s.xy[0], s.xy[1], size, 0, Math.PI * 2); g.fill();
      i++;
    }
    g.globalAlpha = 1;
    // The Sun, by day.
    if (sun.alt > -0.8) {
      const [x, y] = spot(sun);
      const halo = g.createRadialGradient(x, y, 0, x, y, 70);
      halo.addColorStop(0, 'rgba(255,236,170,.9)');
      halo.addColorStop(1, 'rgba(255,236,170,0)');
      g.fillStyle = halo;
      g.beginPath(); g.arc(x, y, 70, 0, Math.PI * 2); g.fill();
      if (!paste('sun', x, y)) { g.fillStyle = '#FFF4C2'; g.beginPath(); g.arc(x, y, 14, 0, Math.PI * 2); g.fill(); }
    }
    g.font = "600 15px 'JetBrains Mono', monospace";
    // Planets: steady, coloured, named.
    for (const pl of planets) {
      const [x, y] = spot(pl.p);
      g.globalAlpha = Math.max(0.45, dark);
      g.fillStyle = pl.color;
      const drawn = paste(pl.id, x, y);
      if (!drawn) { g.beginPath(); g.arc(x, y, pl.size, 0, Math.PI * 2); g.fill(); }
      g.fillText(pl.name, x, y + (drawn ? ON_DOME[pl.id] / 2 : pl.size) + 12);
    }
    g.globalAlpha = 1;
    // The Moon, lit on the side facing the Sun.
    if (moon.alt > 0) {
      const [x, y] = spot(moon);
      const [sx, sy] = spot(sun);
      const f = phase.fraction, M = 21;
      const real = paste('moon', x, y);
      g.save();
      g.translate(x, y);
      g.rotate(Math.atan2(sy - y, sx - x));
      if (real) {
        // The photograph is a full Moon: shade the part that is dark tonight.
        g.fillStyle = 'rgba(3,6,16,.86)';
        g.beginPath();
        g.arc(0, 0, M + 1, Math.PI / 2, -Math.PI / 2);                                     // the far limb
        g.ellipse(0, 0, M * Math.abs(1 - 2 * f), M + 1, 0, -Math.PI / 2, Math.PI / 2, f > 0.5); // the edge of the shadow
        g.fill();
      } else {
        g.fillStyle = '#2A3140';
        g.beginPath(); g.arc(0, 0, M, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#F3EEDC';
        g.beginPath();
        g.arc(0, 0, M, -Math.PI / 2, Math.PI / 2);                                   // the lit limb, toward the Sun
        g.ellipse(0, 0, M * Math.abs(1 - 2 * f), M, 0, Math.PI / 2, -Math.PI / 2, f < 0.5); // the edge of the shadow
        g.fill();
      }
      g.restore();
      g.fillStyle = '#F3EEDC';
      g.fillText('MOON', x, y + M + 16);
    }
    g.restore();

    // The horizon ring and the compass points.
    g.lineWidth = 2;
    g.strokeStyle = '#5CE1E6';
    g.beginPath(); g.arc(CX, CY, R, 0, Math.PI * 2); g.stroke();
    g.font = "600 17px 'JetBrains Mono', monospace";
    g.fillStyle = '#5CE1E6';
    [['N', 0, -1], ['E', 1, 0], ['S', 0, 1], ['W', -1, 0]].forEach(([t, x, y]) => g.fillText(t, CX + x * (R + 18), CY + y * (R + 18)));
  }

  (async () => {
    try { loc = await getLocation(); } catch (e) { loc = { lat: 40.7128, lon: -74.006, town: 'New York', guessed: true }; }
  })();
  draw();
}

export function unmount() {
  clearTimeout(frameTimer);
  live = null;
}
