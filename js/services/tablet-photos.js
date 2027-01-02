import qrcode from '../vendor/qrcode.js';

const N = () => window.TabletNative;

export const isTablet = () => !!(N() && N().photoList);

function fmtDay(ms) {
  const d = new Date(ms);
  const midnight = new Date(); midnight.setHours(0, 0, 0, 0);
  if (d >= midnight) return 'today';
  if (d >= midnight - 864e5) return 'yesterday';
  const opts = { month: 'short', day: 'numeric' };
  if (d.getFullYear() !== midnight.getFullYear()) opts.year = 'numeric';
  return d.toLocaleDateString('en-US', opts);
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

let album = null;
let albumAt = 0;
window.addEventListener('tablet-photos', () => { album = null; });

export function getPhotos() {
  if (!isTablet()) return [];
  if (album && Date.now() - albumAt < 30000) return album.slice();
  try {
    const base = N().photoBase();
    album = JSON.parse(N().photoList()).map((p) => ({
      id: p.id,
      src: base + p.id,
      video: !!p.video,
      pic: p.video ? (p.still ? `${base}${p.id}/still` : '') : base + p.id,
      name: p.name,
      added: p.added,
      caption: p.caption || '',
      day: cap(fmtDay(p.added)),
      title: p.caption || `Added ${fmtDay(p.added)}`,
      line: [p.name && `Added by ${p.name}`, p.caption && cap(fmtDay(p.added))].filter(Boolean).join(' · '),
    }));
    albumAt = Date.now();
    return album.slice();
  } catch (err) {
    console.error(err);
    return [];
  }
}

export function uploadUrl() {
  return isTablet() ? N().uploadUrl() : null;
}

export function savePhoto(jpeg, caption = 'Camera') {
  if (!isTablet() || !N().savePhoto) return false;
  const base64 = String(jpeg).replace(/^data:[^,]+,/, '');
  album = null;
  try { return N().savePhoto(base64, caption); } catch { return false; }
}

export function saveVideo(base64, caption = 'Video') {
  if (!isTablet() || !N().saveVideo) return false;
  album = null;
  try { return N().saveVideo(String(base64).replace(/^data:[^,]+,/, ''), caption); } catch { return false; }
}

export const canRemovePhotos = () => !!(isTablet() && N().deletePhoto);

export function removePhoto(id) {
  if (!canRemovePhotos()) return false;
  let gone = false;
  try { gone = !!N().deletePhoto(id); } catch { gone = false; }
  if (gone) window.dispatchEvent(new Event('tablet-photos'));
  return gone;
}

export function removePhotos(ids) {
  if (!canRemovePhotos()) return 0;
  let gone = 0;
  (ids || []).forEach((id) => { try { if (N().deletePhoto(id)) gone++; } catch { } });
  if (gone) { album = null; window.dispatchEvent(new Event('tablet-photos')); }
  return gone;
}

export const ALBUM_MAX = 500;
export const albumFull = () => isTablet() && getPhotos().length >= ALBUM_MAX;

const thumbs = {};
let thumbCount = 0;
const thumbQueue = [];
let thumbBusy = false;

function nextThumb() {
  if (thumbBusy) return;
  const job = thumbQueue.shift();
  if (!job) return;
  if (job.wanted && !job.wanted()) { job.done(null); nextThumb(); return; }
  if (job.key in thumbs) { job.done(thumbs[job.key]); nextThumb(); return; }
  thumbBusy = true;
  const img = new Image();
  const finish = (url) => {
    img.onload = img.onerror = null;
    if (thumbCount > 800) { Object.keys(thumbs).slice(0, 200).forEach((k) => { delete thumbs[k]; thumbCount--; }); }
    if (!(job.key in thumbs)) thumbCount++;
    thumbs[job.key] = url;
    job.done(url);
    thumbBusy = false;
    setTimeout(nextThumb, 0);
  };
  img.onload = () => {
    try {
      const c = document.createElement('canvas');
      c.width = job.w; c.height = job.h;
      const s = Math.max(job.w / img.naturalWidth, job.h / img.naturalHeight);
      const w = img.naturalWidth * s, h = img.naturalHeight * s;
      c.getContext('2d').drawImage(img, (job.w - w) / 2, (job.h - h) / 2, w, h);
      finish(c.toDataURL('image/jpeg', 0.72));
    } catch (err) { finish(''); }
  };
  img.onerror = () => finish('');
  img.src = encodeURI(job.src);
}

export function thumbnail(src, { w = 240, h = 180, wanted = null } = {}) {
  const key = `${w}x${h} ${src}`;
  if (key in thumbs) return Promise.resolve(thumbs[key]);
  return new Promise((done) => {
    thumbQueue.push({ key, src, w, h, wanted, done });
    nextThumb();
  });
}

export function onPhotosChanged(cb) {
  window.addEventListener('tablet-photos', cb);
  return () => window.removeEventListener('tablet-photos', cb);
}

const qrMade = {};
export function qrSvg(text, size = 360) {
  const key = `${size}|${text}`;
  if (qrMade[key]) return qrMade[key];
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const quiet = 4;
  const total = n + quiet * 2;
  let html = '';
  try {
    const k = Math.max(1, Math.ceil(size / total));
    const c = document.createElement('canvas');
    c.width = c.height = total * k;
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#000';
    for (let r = 0; r < n; r++) {
      for (let col = 0; col < n; col++) if (qr.isDark(r, col)) g.fillRect((col + quiet) * k, (r + quiet) * k, k, k);
    }
    html = `<img src="${c.toDataURL('image/png')}" width="${size}" height="${size}" alt="QR code" style="display:block;image-rendering:pixelated">`;
  } catch (e) {
    let d = '';
    for (let r = 0; r < n; r++) {
      for (let col = 0; col < n; col++) if (qr.isDark(r, col)) d += `M${col + quiet} ${r + quiet}h1v1h-1z`;
    }
    html = `<svg width="${size}" height="${size}" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges" aria-label="QR code">
    <rect width="${total}" height="${total}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
  }
  if (Object.keys(qrMade).length > 20) Object.keys(qrMade).forEach((x) => { delete qrMade[x]; });
  qrMade[key] = html;
  return html;
}
