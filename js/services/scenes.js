// The flight deck's two space scenes: tonight's Moon, and the planets around the Sun.
// Both start from real NASA pictures (public domain) kept with the site in data/scenes,
// and the sunlight is worked out here, so the Moon has tonight's real phase and every
// planet is lit from where the Sun really is.
//   moon.jpg         the near side seen straight on (Lunar Reconnaissance Orbiter)
//   moon-relief.jpg  the lean of the ground from the same spacecraft's height map:
//                    to the right in the top half, upwards in the bottom half (128 = level)
//   planets.webp     six globes 168 px wide with their own sunlight taken out, in the
//                    order of PLANETS, and under them Saturn's rings
// Each is drawn once and then stands still: nothing here costs the tablet anything after that.
import { moonPhase, planetEcliptic, sunEcliptic } from './astro.js';

const RAD = Math.PI / 180;
const K = 1.5; // the tablets' real pixels per page pixel
// The same "random" numbers every time, so the stars are where they were yesterday.
const rnd = (i, salt) => { const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453; return x - Math.floor(x); };

const pictures = {};
function picture(name) {
  if (!pictures[name]) {
    pictures[name] = new Promise((done, fail) => {
      const img = new Image();
      img.onload = () => done(img);
      img.onerror = () => { delete pictures[name]; fail(new Error(`scene picture ${name}`)); };
      img.src = `data/scenes/${name}`;
    });
  }
  return pictures[name];
}

/** Fetch the pictures ahead of time, so the scenes are there when the Wi-Fi isn't. */
export function warmScenes() {
  ['moon.jpg', 'moon-relief.jpg', 'planets.webp'].forEach((n) => picture(n).catch(() => { /* asked for again when it is needed */ }));
}

function newCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

/** A few stars of varied brightness; six of them breathe slowly. Their own <svg>, so a
 *  twinkle repaints only the stars, not the Moon or the planets drawn over them. */
function starSky(n, salt) {
  let out = '';
  for (let i = 0; i < n; i++) {
    const x = (rnd(i, salt) * 1280).toFixed(1);
    const y = (rnd(i, salt + 1) * 800).toFixed(1);
    const b = rnd(i, salt + 2);
    const r = (b > 0.93 ? 1.5 : b > 0.7 ? 1 : 0.65).toFixed(2);
    const a = (0.16 + b * b * 0.7).toFixed(2);
    const tint = rnd(i, salt + 3) > 0.85 ? '#FFE9CF' : rnd(i, salt + 3) < 0.15 ? '#CFE0FF' : '#FFFFFF';
    out += `<circle cx="${x}" cy="${y}" r="${r}" fill="${tint}" opacity="${a}"${i < 6 ? ` class="fd-tw" style="animation-delay:-${i * 3}s"` : ''}/>`;
  }
  return `<svg viewBox="0 0 1280 800" width="1280" height="800" style="position:absolute;left:0;top:0" aria-hidden="true">${out}</svg>`;
}

// ---------------------------------------------------------------------------------------
// The Moon
// ---------------------------------------------------------------------------------------
const MOON = 864; // px across, as in the pictures
let moonDrawn = null; // { key, canvas } the last one, kept for the next visit

function pixels(img, w, h) {
  const g = newCanvas(w, h).getContext('2d');
  g.drawImage(img, 0, 0, w, h);
  return g.getImageData(0, 0, w, h).data;
}

/** The Moon with the Sun `elongation` degrees round from it (0 new, 90 first quarter, 180 full). */
async function drawMoon(elongation) {
  const key = Math.round(elongation * 2);
  if (moonDrawn && moonDrawn.key === key) return moonDrawn.canvas;
  const [face, relief] = await Promise.all([picture('moon.jpg'), picture('moon-relief.jpg')]);
  const N = MOON, R = N / 2;
  const col = pixels(face, N, N), lean = pixels(relief, N, N * 2);
  const canvas = newCanvas(N, N);
  const g = canvas.getContext('2d');
  const lx = Math.sin(elongation * RAD), lz = -Math.cos(elongation * RAD);
  const earth = 0.05 * (1 + Math.cos(elongation * RAD)) / 2; // earthlight on the dark part
  const ROWS = 72;
  for (let top = 0; top < N; top += ROWS) {
    const out = g.createImageData(N, ROWS);
    for (let j = 0; j < ROWS; j++) {
      const y = 1 - (top + j + 0.5) / R;
      for (let i = 0; i < N; i++) {
        const x = (i + 0.5) / R - 1;
        const r2 = x * x + y * y;
        if (r2 >= 1) continue;
        const p = ((top + j) * N + i) * 4, o = (j * N + i) * 4;
        const z = Math.sqrt(1 - r2);
        const deep = Math.min(1, z * 2) / 150; // (hills seen edge-on at the rim would only be specks)
        const dx = (lean[p] - 128) * deep, dy = (lean[p + N * N * 4] - 128) * deep;
        const nx = x + dx, ny = y + dy, nz = z - (dx * x + dy * y) / Math.max(z, 0.25);
        let sun = 0;
        if (x * lx + z * lz > -0.06) {
          const m = (nx * lx + nz * lz) / Math.sqrt(nx * nx + ny * ny + nz * nz);
          // Moon dust sends light back the way it came: a full Moon is bright right to its edge.
          if (m > 0) sun = Math.sqrt(Math.min(1.25, 2 * m / (m + z)));
        }
        const edge = Math.min(1, (1 - Math.sqrt(r2)) * R);
        for (let c = 0; c < 3; c++) {
          const a = col[p + c];
          out.data[o + c] = a * (0.36 + a * 0.0048) * (sun + earth * (c === 2 ? 1.5 : 1));
        }
        out.data[o + 3] = 255 * edge;
      }
    }
    g.putImageData(out, 0, top);
    await new Promise((r) => setTimeout(r, 0)); // in slices, so a tap is never kept waiting
  }
  moonDrawn = { key, canvas };
  return canvas;
}

/** Tonight's Moon at its real phase. south: seen from the southern half of the world. */
export async function moonScene(el, date, south) {
  const ph = moonPhase(date);
  const halo = 0.05 + 0.11 * ph.fraction;
  el.innerHTML = `<div style="position:absolute;left:420px;top:-68px;width:880px;height:880px;background:radial-gradient(circle,rgba(196,208,232,${halo.toFixed(3)}) 0,rgba(196,208,232,${(halo * 0.45).toFixed(3)}) 38%,rgba(196,208,232,0) 68%)"></div>
  ${starSky(70, 3)}
  <div data-moon-disc style="position:absolute;left:572px;top:84px;width:576px;height:576px;border-radius:50%;background:#05060B;transform:rotate(${south ? 180 : -8}deg)"></div>`;
  const disc = el.querySelector('[data-moon-disc]');
  const canvas = await drawMoon(ph.elongation);
  if (!disc.isConnected) return; // another scene was picked meanwhile
  canvas.style.cssText = 'display:block;width:576px;height:576px';
  disc.appendChild(canvas);
}

// ---------------------------------------------------------------------------------------
// The planets
// ---------------------------------------------------------------------------------------
// [name, orbit on screen (px), radius on screen (px), colour of its path, label]
const PLANETS = [['mercury', 78, 10, '214,204,190', 'Mercury'], ['venus', 124, 17, '244,226,186', 'Venus'],
  ['earth', 178, 18, '140,190,255', 'Earth'], ['mars', 232, 14, '240,150,100', 'Mars'],
  ['jupiter', 318, 46, '236,208,170', 'Jupiter'], ['saturn', 392, 33, '240,220,170', 'Saturn']];
const GLOBE = 168;                // px, one globe in planets.webp
const RING_W = 600, RING_OUT = 2.29; // the rings: px across, and how far out they reach (Saturn = 1)
const CX = 780, CY = 372, TILT = 0.5; // the Sun on screen, and how far from edge-on we look

/** Which way each planet is from the Sun today (radians, anticlockwise seen from the north). */
function directions(date) {
  const sun = sunEcliptic(date);
  const eLon = (sun.lon + 180) * RAD;
  const ex = sun.au * Math.cos(eLon), ey = sun.au * Math.sin(eLon);
  return PLANETS.map(([name]) => {
    if (name === 'earth') return eLon;
    const p = planetEcliptic(name, date);
    const d = p.au * Math.cos(p.lat * RAD);
    return Math.atan2(ey + d * Math.sin(p.lon * RAD), ex + d * Math.cos(p.lon * RAD));
  });
}

/** One globe, `size` px across, lit from the Sun (`lon`: its direction from the Sun). */
function globe(sheet, i, size, lon) {
  const canvas = newCanvas(size, size);
  const g = canvas.getContext('2d');
  g.drawImage(sheet, i * GLOBE, 0, GLOBE, GLOBE, 0, 0, size, size);
  const im = g.getImageData(0, 0, size, size), d = im.data;
  // (A little light is let round to our side, or the near planets would only show their night.)
  let lx = -Math.cos(lon), ly = -Math.sin(lon) * TILT, lz = Math.sin(lon) * Math.sqrt(1 - TILT * TILT) + 0.85;
  const len = Math.hypot(lx, ly, lz);
  lx /= len; ly /= len; lz /= len;
  for (let j = 0; j < size; j++) {
    for (let k = 0; k < size; k++) {
      const x = (k + 0.5) / size * 2 - 1, y = 1 - (j + 0.5) / size * 2, r2 = x * x + y * y, o = (j * size + k) * 4;
      if (r2 >= 1) { d[o + 3] = 0; continue; }
      const z = Math.sqrt(1 - r2);
      const m = Math.max(0, x * lx + y * ly + z * lz + 0.06);
      const s = 0.05 + 1.12 * Math.sqrt(m) * (0.72 + 0.28 * z);
      d[o] *= s; d[o + 1] *= s; d[o + 2] *= s;
      d[o + 3] = 255 * Math.min(1, (1 - Math.sqrt(r2)) * size / 2);
    }
  }
  g.putImageData(im, 0, 0);
  return canvas;
}

/** Saturn's rings with the planet's own shadow across them. rs: Saturn's radius in px. */
function rings(sheet, rs, lon) {
  const w = Math.round(rs * RING_OUT * 2), h = Math.round(w * GLOBE / RING_W);
  const canvas = newCanvas(w, h);
  const g = canvas.getContext('2d');
  g.drawImage(sheet, 0, GLOBE, RING_W, GLOBE, 0, 0, w, h);
  g.globalCompositeOperation = 'source-atop';
  g.translate(w / 2, h / 2);
  g.scale(1, 0.27);
  g.rotate(-lon);
  g.fillStyle = 'rgba(2,3,8,.82)';
  g.fillRect(0, -rs, w, rs * 2);
  return canvas;
}

function glowAt(g, x, y, r, stops) {
  const f = g.createRadialGradient(x, y, 0, x, y, r);
  stops.forEach(([at, c]) => f.addColorStop(at, c));
  g.fillStyle = f;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}

/** The faint band of the Milky Way, corner to corner. */
function milkyWay(g) {
  const at = (t) => [t * 1400 - 60, 760 - t * 720 + Math.sin(t * 5) * 30];
  for (let i = 0; i < 26; i++) {
    const [x, y] = at(i / 25);
    const a = 0.045 + rnd(i, 41) * 0.06;
    const c = rnd(i, 42) > 0.5 ? '120,140,200' : '170,140,150';
    glowAt(g, x + (rnd(i, 43) - 0.5) * 60, y + (rnd(i, 44) - 0.5) * 70, 110 + rnd(i, 45) * 110, [[0, `rgba(${c},${a.toFixed(3)})`], [1, `rgba(${c},0)`]]);
  }
  for (let i = 0; i < 1500; i++) {
    const inBand = i < 1050;
    const [bx, by] = at(rnd(i, 51));
    const off = (rnd(i, 52) + rnd(i, 53) + rnd(i, 54) - 1.5) * 190;
    const x = inBand ? bx + off * 0.45 : rnd(i, 55) * 1280, y = inBand ? by + off : rnd(i, 56) * 800;
    const b = rnd(i, 57);
    g.fillStyle = `rgba(${b > 0.8 ? '255,232,210' : '214,226,255'},${(0.14 + b * b * b * 0.6).toFixed(2)})`;
    const s = b > 0.97 ? 1.6 : b > 0.7 ? 1 : 0.7;
    g.fillRect(x, y, s, s);
  }
}

/** The planets where they are around the Sun today (their real directions; sizes and spacing are not to scale). */
export async function orbitsScene(el, date) {
  const lons = directions(date);
  const where = PLANETS.map(([, r, size], i) => {
    const near = 1 - 0.16 * Math.sin(lons[i]); // the ones on our side of the Sun are a little bigger
    return { x: CX + r * Math.cos(lons[i]), y: CY - r * TILT * Math.sin(lons[i]), size: size * near };
  });
  const names = PLANETS.map(([, , , , label], i) => {
    const p = where[i];
    return `<text x="${p.x.toFixed(0)}" y="${(p.y + p.size + 22).toFixed(0)}">${label}</text>`;
  }).join('');
  el.innerHTML = `<canvas width="${1280 * K}" height="${800 * K}" style="position:absolute;left:0;top:0;width:1280px;height:800px"></canvas>
  ${starSky(40, 11)}
  <svg viewBox="0 0 1280 800" width="1280" height="800" style="position:absolute;left:0;top:0" aria-hidden="true">
    <g class="x-chrome" fill="#FFFFFF" fill-opacity=".72" font-family="Inter,sans-serif" font-size="15" letter-spacing="1.5" text-anchor="middle">${names}</g>
  </svg>`;
  const canvas = el.querySelector('canvas');
  const sheet = await picture('planets.webp');
  if (!canvas.isConnected) return; // another scene was picked meanwhile
  const g = canvas.getContext('2d');
  g.scale(K, K);
  milkyWay(g);

  // The asteroid belt, between Mars and Jupiter.
  for (let i = 0; i < 520; i++) {
    const a = rnd(i, 61) * Math.PI * 2, r = 256 + (rnd(i, 62) + rnd(i, 63)) * 14;
    g.fillStyle = `rgba(214,200,180,${(0.1 + rnd(i, 64) * 0.32).toFixed(2)})`;
    const s = 0.6 + rnd(i, 65) * 0.8;
    g.fillRect(CX + r * Math.cos(a), CY - r * TILT * Math.sin(a), s, s);
  }

  // Each path is brightest just behind its planet and fades away round the circle.
  g.lineWidth = 1.3;
  PLANETS.forEach(([, r, , colour], i) => {
    const STEPS = 160, step = Math.PI * 2 / STEPS;
    for (let k = 0; k < STEPS; k++) {
      const a = lons[i] - k * step;
      g.strokeStyle = `rgba(${colour},${(0.13 + 0.62 * Math.pow(1 - k / STEPS, 3)).toFixed(3)})`;
      g.beginPath();
      g.moveTo(CX + r * Math.cos(a), CY - r * TILT * Math.sin(a));
      g.lineTo(CX + r * Math.cos(a - step), CY - r * TILT * Math.sin(a - step));
      g.stroke();
    }
  });

  g.globalCompositeOperation = 'lighter';
  glowAt(g, CX, CY, 330, [[0, 'rgba(255,176,84,.30)'], [0.25, 'rgba(255,150,64,.11)'], [0.6, 'rgba(255,130,60,.03)'], [1, 'rgba(255,130,60,0)']]);
  glowAt(g, CX, CY, 88, [[0, 'rgba(255,226,160,.95)'], [0.3, 'rgba(255,190,96,.55)'], [0.6, 'rgba(255,150,60,.16)'], [1, 'rgba(255,140,50,0)']]);
  g.globalCompositeOperation = 'source-over';
  const drawSun = () => glowAt(g, CX, CY, 28, [[0, '#FFFFFF'], [0.55, '#FFF8E2'], [0.86, '#FFE2A0'], [1, 'rgba(255,206,120,0)']]);

  // Farthest first, so a nearer one passes in front.
  let sunDrawn = false;
  PLANETS.map((_, i) => i).sort((a, b) => where[a].y - where[b].y).forEach((i) => {
    const { x, y, size } = where[i];
    if (!sunDrawn && y > CY) { drawSun(); sunDrawn = true; }
    const ball = globe(sheet, i, Math.round(size * 2 * K), lons[i]);
    g.save();
    g.translate(x, y);
    if (PLANETS[i][0] === 'saturn') {
      const ring = rings(sheet, size * K, lons[i]);
      const w = ring.width / K, h = ring.height / K, half = ring.height / 2;
      g.rotate(-14 * RAD);
      g.drawImage(ring, 0, 0, ring.width, half, -w / 2, -h / 2, w, h / 2);
      g.rotate(14 * RAD);
      g.drawImage(ball, -size, -size, size * 2, size * 2);
      g.rotate(-14 * RAD);
      g.drawImage(ring, 0, half, ring.width, half, -w / 2, 0, w, h / 2);
    } else g.drawImage(ball, -size, -size, size * 2, size * 2);
    g.restore();
  });
  if (!sunDrawn) drawSun();
}
