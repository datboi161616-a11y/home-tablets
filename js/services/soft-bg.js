const MIN_AREA = 1280 * 800 * 0.1;
const W = 96;
const made = {};
let made_n = 0;

function splitTop(s) {
  const out = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (c === ',' && depth === 0) { out.push(s.slice(from, i).trim()); from = i + 1; }
  }
  out.push(s.slice(from).trim());
  return out.filter(Boolean);
}
const COLOR = /^(rgba?\([^)]*\)|transparent)\s*(.*)$/;
function readStop(part, length) {
  const m = COLOR.exec(part);
  if (!m) return null;
  const color = m[1] === 'transparent' ? 'rgba(0, 0, 0, 0)' : m[1];
  const pos = m[2].trim();
  if (!pos) return { color, at: null };
  if (/\s/.test(pos)) return false;
  if (/%$/.test(pos)) return { color, at: parseFloat(pos) / 100 };
  if (/px$/.test(pos)) return { color, at: parseFloat(pos) / length };
  return false;
}
function readStops(parts, length) {
  const stops = parts.map((p) => readStop(p, length));
  if (stops.some((s) => !s)) return null;
  if (stops[0].at == null) stops[0].at = 0;
  if (stops[stops.length - 1].at == null) stops[stops.length - 1].at = 1;
  for (let i = 1; i < stops.length - 1; i++) {
    if (stops[i].at != null) continue;
    let j = i;
    while (stops[j].at == null) j++;
    const a = stops[i - 1].at, b = stops[j].at, n = j - i + 1;
    for (let k = i; k < j; k++) stops[k].at = a + ((b - a) * (k - i + 1)) / n;
  }
  for (let i = 1; i < stops.length; i++) {
    if (stops[i].at < stops[i - 1].at) stops[i].at = stops[i - 1].at;
    if (stops[i].at - stops[i - 1].at < 0.004 && stops[i].color !== stops[i - 1].color) return null;
  }
  return stops;
}
const pctOrPx = (v, of) => (/%$/.test(v) ? (parseFloat(v) / 100) * of : /px$/.test(v) ? parseFloat(v) : NaN);
const KEYWORD = { left: '0%', center: '50%', right: '100%', top: '0%', bottom: '100%' };

function paint(g, css, w, h, sx, sy) {
  const lin = /^linear-gradient\((.*)\)$/.exec(css);
  const rad = /^radial-gradient\((.*)\)$/.exec(css);
  if (!lin && !rad) return false;
  const parts = splitTop((lin || rad)[1]);
  if (lin) {
    let angle = 180;
    if (!COLOR.test(parts[0])) {
      const a = parts.shift();
      const deg = /^(-?[\d.]+)deg$/.exec(a);
      const to = { 'to top': 0, 'to right': 90, 'to bottom': 180, 'to left': 270 }[a];
      if (deg) angle = parseFloat(deg[1]); else if (to != null) angle = to; else return false;
    }
    const r = (angle * Math.PI) / 180;
    const dx = Math.sin(r), dy = -Math.cos(r);
    const len = Math.abs(w * dx) + Math.abs(h * dy);
    const stops = readStops(parts, len);
    if (!stops) return false;
    const cx = w / 2, cy = h / 2;
    const grad = g.createLinearGradient((cx - (dx * len) / 2) * sx, (cy - (dy * len) / 2) * sy, (cx + (dx * len) / 2) * sx, (cy + (dy * len) / 2) * sy);
    stops.forEach((s) => grad.addColorStop(Math.max(0, Math.min(1, s.at)), s.color));
    g.fillStyle = grad;
    g.fillRect(0, 0, w * sx, h * sy);
    return true;
  }
  let shape = 'ellipse', rx = null, ry = null, px = w / 2, py = h / 2, extent = 'farthest-corner';
  if (!COLOR.test(parts[0])) {
    const head = parts.shift();
    const at = /\bat\s+(\S+)\s+(\S+)/.exec(head);
    if (at) {
      px = pctOrPx(KEYWORD[at[1]] || at[1], w);
      py = pctOrPx(KEYWORD[at[2]] || at[2], h);
      if (isNaN(px) || isNaN(py)) return false;
    }
    const size = head.replace(/\bat\s+\S+\s+\S+/, '').trim();
    if (/circle/.test(size)) shape = 'circle';
    const words = size.replace(/\b(circle|ellipse)\b/, '').trim();
    if (/^(closest|farthest)-(side|corner)$/.test(words)) extent = words;
    else if (words) {
      const v = words.split(/\s+/);
      rx = pctOrPx(v[0], w);
      ry = v[1] ? pctOrPx(v[1], h) : rx;
      if (isNaN(rx) || isNaN(ry)) return false;
    }
  }
  if (rx == null) {
    const sides = [px, w - px, py, h - py].map(Math.abs);
    const cl = { x: Math.min(sides[0], sides[1]), y: Math.min(sides[2], sides[3]) };
    const fa = { x: Math.max(sides[0], sides[1]), y: Math.max(sides[2], sides[3]) };
    const pick = extent.indexOf('closest') === 0 ? cl : fa;
    if (/side$/.test(extent)) { rx = pick.x; ry = pick.y; } else { rx = pick.x * Math.SQRT2; ry = pick.y * Math.SQRT2; }
    if (shape === 'circle') { const r = /side$/.test(extent) ? Math.min(pick.x, pick.y) : Math.hypot(pick.x, pick.y); rx = ry = r; }
  }
  if (!(rx > 0) || !(ry > 0)) return false;
  const stops = readStops(parts, rx);
  if (!stops) return false;
  g.save();
  g.setTransform(sx, 0, 0, sy * (ry / rx), 0, 0);
  const grad = g.createRadialGradient(px, py * (rx / ry), 0, px, py * (rx / ry), rx);
  stops.forEach((s) => grad.addColorStop(Math.max(0, Math.min(1, s.at)), s.color));
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h * (rx / ry));
  g.restore();
  return true;
}

function pictureFor(bgImage, bgColor, w, h) {
  const H = Math.max(8, Math.round((W * h) / w));
  const key = `${bgImage}|${bgColor}|${Math.round(w)}x${Math.round(h)}`;
  if (made[key] !== undefined) return made[key];
  let url = '';
  try {
    const layers = splitTop(bgImage);
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    if (bgColor && !/rgba\([^)]*,\s*0\)$/.test(bgColor)) { g.fillStyle = bgColor; g.fillRect(0, 0, W, H); }
    let ok = true;
    for (let i = layers.length - 1; i >= 0 && ok; i--) ok = paint(g, layers[i], w, h, W / w, H / h);
    url = ok ? c.toDataURL('image/png') : '';
  } catch (e) { url = ''; }
  if (made_n > 200) { Object.keys(made).forEach((k) => { delete made[k]; }); made_n = 0; }
  made[key] = url;
  made_n++;
  return url;
}

export function soften(host) {
  if (window.__noSoft) return;
  if (!host || !document.createElement('canvas').getContext) return;
  const scale = host.getBoundingClientRect().width / (host.offsetWidth || 1) || 1;
  const seen = [];
  const walk = (el, depth) => {
    for (let i = 0; i < el.children.length; i++) {
      const c = el.children[i];
      if (c.tagName === 'STYLE' || c.tagName === 'SCRIPT' || c.tagName === 'svg' || c.tagName === 'SVG') continue;
      seen.push(c);
      if (depth < 3) walk(c, depth + 1);
    }
  };
  walk(host, 0);
  const big = [];
  for (let i = 0; i < seen.length; i++) {
    const r = seen[i].getBoundingClientRect();
    const w = r.width / scale, h = r.height / scale;
    if (w * h >= MIN_AREA) big.push([seen[i], w, h]);
  }
  for (let i = 0; i < big.length; i++) {
    const [el, w, h] = big[i];
    const cs = getComputedStyle(el);
    const img = cs.backgroundImage;
    if (!img || img === 'none' || img.indexOf('gradient(') < 0 || img.indexOf('url(') >= 0) continue;
    if (/repeating-|conic-/.test(img)) continue;
    const sizes = splitTop(cs.backgroundSize);
    if (!sizes.every((z) => z === 'auto' || z === 'auto auto' || z === '100% 100%')) continue;
    if (!splitTop(cs.backgroundPosition).every((z) => z === '0% 0%')) continue;
    const url = pictureFor(img, cs.backgroundColor, w, h);
    if (!url) continue;
    el.style.backgroundImage = `url(${url})`;
    el.style.backgroundSize = '100% 100%';
    el.style.backgroundRepeat = 'no-repeat';
  }
}
