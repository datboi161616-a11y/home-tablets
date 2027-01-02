import { profile } from '../config.js';
import { savePhoto, saveVideo, isTablet, albumFull, ALBUM_MAX } from '../services/tablet-photos.js';
import { C } from '../art.js';
import { timeText } from '../services/display.js';
import { backHref } from '../services/nav.js';

const camArt = () => `<svg viewBox="0 0 240 170" aria-hidden="true" focusable="false" style="display:block;width:240px;height:170px">
  <circle cx="120" cy="88" r="78" fill="#161B23"/>
  <path d="M90 52l9-15h42l9 15z" fill="${C.ink3}"/><rect x="52" y="50" width="136" height="90" rx="18" fill="${C.ink3}"/>
  <circle cx="120" cy="95" r="31" fill="${C.ink}"/><circle cx="120" cy="95" r="21" fill="#5B6FA8"/><circle cx="112" cy="87" r="7" fill="#C9D3F0"/>
  <circle cx="168" cy="68" r="6" fill="${C.accent}"/><rect x="66" y="62" width="18" height="8" rx="4" fill="${C.cloudDark}"/>
</svg>`;

const MAX_VIDEO_MS = 60 * 1000;
const IDLE_MS = 3 * 60 * 1000;
const IDLE_WARN_S = 10;

let visit = null;
let beepCtx;
let beepQuiet = 0;

const log = (m) => {
  console.log('[camera] ' + m);
  try { window.TabletNative && window.TabletNative.log && window.TabletNative.log(m); } catch { }
};
const stamp = (d = new Date()) => `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${timeText(d)}`;

function shutterSound() {
  try {
    beepCtx = beepCtx || new (window.AudioContext || window.webkitAudioContext)();
    const p = beepCtx.resume();
    if (p && p.catch) p.catch(() => {});
    clearTimeout(beepQuiet);
    beepQuiet = setTimeout(() => { try { const q = beepCtx.suspend(); if (q && q.catch) q.catch(() => {}); } catch { } }, 3000);
    const o = beepCtx.createOscillator(), g = beepCtx.createGain();
    o.connect(g); g.connect(beepCtx.destination);
    o.frequency.setValueAtTime(900, beepCtx.currentTime);
    o.frequency.exponentialRampToValueAtTime(300, beepCtx.currentTime + 0.08);
    g.gain.setValueAtTime(0.3, beepCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, beepCtx.currentTime + 0.12);
    o.start(); o.stop(beepCtx.currentTime + 0.12);
  } catch { }
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).replace(/^data:[^,]+,/, ''));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

const FACING_KEY = 'camera.facing';

const RETURNS = { gallery: '#/photos', manual: '#/manual', care: '#/care' };

export function mount(el, { args = [] } = {}) {
  const from = profile !== 'tom' && RETURNS[args[0]] ? args[0] : '';
  const back = () => (from ? RETURNS[from] + args.slice(1).map((a) => '/' + encodeURIComponent(a)).join('') : backHref());
  const returnAfterSave = from && from !== 'gallery';
  el.innerHTML = `
  <style>
    .cam-root{position:absolute;top:0;right:0;bottom:0;left:0;background:#000;color:#fff;overflow:hidden;font-family:Inter,system-ui,sans-serif}
    .cam-video{position:absolute;top:0;right:0;bottom:0;left:0;width:100%;height:100%;object-fit:cover}
    .cam-video.mirror{transform:scaleX(-1)}
    .cam-x{position:absolute;top:24px;left:24px;width:64px;height:64px;border-radius:50%;background:rgba(0,0,0,.45);color:#fff;text-decoration:none;display:flex;align-items:center;justify-content:center;font-size:28px;line-height:1}
    .cam-dot{position:absolute;top:50px;left:104px;width:12px;height:12px;border-radius:50%;background:#34C759}
    .cam-bar{position:absolute;top:0;right:0;bottom:0;width:168px;background:rgba(0,0,0,.42);display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:32px 0;box-sizing:border-box}
    .cam-round{width:72px;height:72px;border-radius:50%;border:0;background:rgba(255,255,255,.16);color:#fff;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0}
    .cam-mid{display:flex;flex-direction:column;align-items:center}
    .cam-mode{display:flex;flex-direction:column;align-items:center}
    .cam-mode button{border:0;background:transparent;color:#fff;font:700 17px Inter,sans-serif;letter-spacing:1.5px;min-height:56px;min-width:120px;cursor:pointer;opacity:.75}
    .cam-mode button.on{color:#FFD60A;opacity:1}
    .cam-shutter{width:100px;height:100px;border-radius:50%;background:transparent;border:6px solid #fff;cursor:pointer;position:relative;padding:0;margin:10px 0}
    .cam-shutter::after{content:'';position:absolute;top:50%;left:50%;width:78px;height:78px;margin:-39px 0 0 -39px;border-radius:50%;background:#fff}
    .cam-shutter:active::after{transform:scale(.9)}
    .cam-shutter.vid::after{background:#FF3B30}
    .cam-shutter.rec::after{width:38px;height:38px;margin:-19px 0 0 -19px;border-radius:9px;background:#FF3B30}
    .cam-shutter.wait{opacity:.4;pointer-events:none}
    .cam-shutter.busy{opacity:.55}
    .cam-last{width:84px;height:84px;border-radius:16px;border:2px solid rgba(255,255,255,.7);background:rgba(255,255,255,.1) center / cover no-repeat;display:block;box-sizing:border-box}
    .cam-last.none{border-color:transparent;background:transparent;pointer-events:none}
    .cam-time{position:absolute;left:50%;top:28px;margin-left:-84px;transform:translateX(-50%);background:#FF3B30;padding:8px 18px;border-radius:999px;font:700 20px Inter,sans-serif;font-variant-numeric:tabular-nums;display:none;white-space:nowrap}
    .cam-flash{position:absolute;top:0;right:0;bottom:0;left:0;background:#fff;opacity:0;pointer-events:none}
    .cam-flash.go{animation:cam-flash .3s ease-out}
    @keyframes cam-flash{0%{opacity:.85}100%{opacity:0}}
    .cam-toast{position:absolute;left:50%;bottom:36px;margin-left:-84px;transform:translateX(-50%);background:rgba(0,0,0,.78);color:#fff;text-decoration:none;border-radius:999px;padding:0 26px;min-height:60px;display:none;align-items:center;gap:14px;font:600 20px Inter,sans-serif;white-space:nowrap}
    .cam-toast b{text-decoration:underline}
    .cam-wait{position:absolute;top:50%;left:50%;margin-left:-84px;transform:translate(-50%,-50%);background:rgba(0,0,0,.55);padding:14px 26px;border-radius:999px;font-size:22px;font-weight:600}
    .cam-art{position:absolute;left:50%;top:50%;margin:-215px 0 0 -204px;pointer-events:none}
    .cam-msg{position:absolute;top:0;right:0;bottom:0;left:0;display:none;flex-direction:column;align-items:center;justify-content:center;gap:16px;text-align:center;padding:40px;background:#000}
  </style>
  <div class="cam-root">
    <video class="cam-video mirror" data-video autoplay playsinline muted poster="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"></video>
    <a class="cam-x" href="${back()}" aria-label="Close the camera">✕</a>
    <span class="cam-dot" title="The camera is on"></span>
    <div class="cam-time" data-time>0:00</div>
    <div class="cam-flash" data-flash></div>
    <div class="cam-art" data-wait-art>${camArt()}</div>
    <div class="cam-wait" data-wait>Starting camera…</div>
    <a class="cam-toast" data-toast></a>
    <div class="cam-bar">
      <button class="cam-round" data-flip aria-label="Switch between the front and back camera"><svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-2.500h6L17 8h3v11H4z"/><path d="M9.500 12.500a2.800 2.800 0 0 1 5-1M14.500 14.500a2.800 2.800 0 0 1-5 1"/><path d="M14.700 9.800v1.900h-1.900M9.300 17.200v-1.900h1.900"/></svg></button>
      <div class="cam-mid">
        <div class="cam-mode"><button data-m="video">VIDEO</button></div>
        <button class="cam-shutter wait" data-shutter aria-label="Take photo"></button>
        <div class="cam-mode"><button data-m="photo" class="on">PHOTO</button></div>
      </div>
      <a class="cam-last none" data-last href="#/photos/show/newest" aria-label="See the last one in the Gallery"></a>
    </div>
    <div class="cam-msg" data-msg></div>
  </div>`;

  const $ = (s) => el.querySelector(s);
  const video = $('[data-video]');
  const v = visit = {
    stream: null, ready: false, saving: false, mode: 'photo',
    recorder: null, recTimer: 0, recStart: 0, timers: [], still: null,
  };
  const live = () => visit === v;
  const later = (fn, ms) => { v.timers.push(setTimeout(() => { if (live()) fn(); }, ms)); };

  let toastTimer = 0;
  function toast(text, link, stay) {
    const box = $('[data-toast]');
    box.innerHTML = `<span>${text}</span>${link ? `<b>${link.label}</b>` : ''}`;
    if (link) box.setAttribute('href', link.href); else box.removeAttribute('href');
    box.style.pointerEvents = link ? '' : 'none';
    box.style.display = text ? 'flex' : 'none';
    clearTimeout(toastTimer);
    if (!stay) { toastTimer = setTimeout(() => { if (live()) box.style.display = 'none'; }, 6000); v.timers.push(toastTimer); }
  }
  const FULL_TEXT = `The Gallery is full (${ALBUM_MAX})`;
  const MAKE_ROOM = { href: '#/photos/choose', label: 'Make room ›' };

  function showLast() {
    try {
      const c = document.createElement('canvas');
      c.width = 168; c.height = 168;
      const g = c.getContext('2d');
      const side = Math.min(video.videoWidth, video.videoHeight);
      if (facing === 'user') { g.translate(c.width, 0); g.scale(-1, 1); }
      g.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, c.width, c.height);
      const box = $('[data-last]');
      box.style.backgroundImage = `url("${c.toDataURL('image/jpeg', 0.7)}")`;
      box.classList.remove('none');
      if (returnAfterSave) box.style.pointerEvents = 'none';
    } catch (err) { log('thumbnail failed ' + err); }
  }

  function setWaiting(on) {
    $('[data-wait]').style.display = on ? '' : 'none';
    $('[data-wait-art]').style.display = on ? '' : 'none';
    $('[data-shutter]').classList.toggle('wait', on);
  }

  function showProblem(text, title = 'The camera isn’t working') {
    setWaiting(false);
    const msg = $('[data-msg]');
    msg.style.display = 'flex';
    msg.innerHTML = `${camArt()}
      <div style="font-size:32px;font-weight:600">${title}</div>
      <div style="font-size:20px;color:#ccc;max-width:720px;line-height:1.4">${text}</div>
      <div style="display:flex;gap:16px;margin-top:8px">
        ${isTablet() ? '<button class="x-btn white" data-retry>Try again</button>' : ''}
        <a class="x-btn frost" href="${back()}">Back</a>
      </div>`;
    const retry = msg.querySelector('[data-retry]');
    if (retry) retry.onclick = () => startCamera();
  }

  let facing = (() => { try { return localStorage.getItem(FACING_KEY) === 'environment' ? 'environment' : 'user'; } catch (e) { return 'user'; } })();
  const withTimeout = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
  let starts = 0;
  async function startCamera() {
    const mine = ++starts;
    log('opening camera (' + facing + ')');
    $('[data-msg]').style.display = 'none';
    setWaiting(true);
    if (v.stream) { v.stream.getTracks().forEach((t) => t.stop()); v.stream = null; v.ready = false; v.still = null; }
    video.classList.toggle('mirror', facing === 'user');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      if (!live() || mine !== starts) { stream.getTracks().forEach((t) => t.stop()); return; }
      $('[data-msg]').style.display = 'none';
      v.stream = stream;
      video.srcObject = stream;
      if (video.play) video.play().catch(() => {});
      log('camera stream started');
      try { v.still = window.ImageCapture ? new window.ImageCapture(stream.getVideoTracks()[0]) : null; } catch (err) { v.still = null; }
      const started = Date.now();
      const poll = setInterval(() => {
        if (!live() || v.stream !== stream) { clearInterval(poll); return; }
        if (video.videoWidth > 0) {
          clearInterval(poll);
          v.ready = true;
          setWaiting(false);
          log('camera ready ' + video.videoWidth + 'x' + video.videoHeight + (v.still ? ' (photo mode)' : ' (no photo mode)'));
        } else if (Date.now() - started > 15000) {
          clearInterval(poll);
          log('camera picture never arrived');
          stream.getTracks().forEach((t) => t.stop());
          v.stream = null;
          showProblem('It didn’t start.');
        }
      }, 200);
      v.timers.push(poll);
    } catch (err) {
      if (!live() || mine !== starts) return;
      const why = (err && err.name) || '';
      log('camera unavailable: ' + why);
      if (facing === 'environment' && /NotFound|DevicesNotFound|Overconstrained/.test(why)) {
        facing = 'user';
        try { localStorage.setItem(FACING_KEY, facing); } catch (e) { }
        toast('This screen has one camera');
        startCamera();
        return;
      }
      if (!isTablet()) showProblem('Open this on the kitchen screen to use its camera.', 'No camera here');
      else if (/NotAllowed|Security|PermissionDenied/.test(why)) showProblem('The screen hasn’t been allowed to use its camera. Switch the screen off and on again and choose “Allow” when it asks.', 'The camera isn’t allowed');
      else if (/NotFound|DevicesNotFound|Overconstrained/.test(why)) showProblem('If Try again doesn’t help, restart the screen.', 'Camera not found');
      else if (/NotReadable|TrackStart|Abort/.test(why)) showProblem('Something else is using it, such as a video call.', 'The camera is busy');
      else showProblem('It may be in use. Try again in a moment.');
    }
  }
  startCamera();
  $('[data-flip]').onclick = () => {
    if (!v.ready || v.recorder || v.saving) return;
    facing = facing === 'user' ? 'environment' : 'user';
    try { localStorage.setItem(FACING_KEY, facing); } catch (e) { }
    startCamera();
  };

  let idleAt = Date.now();
  let idleShown = false;
  const touched = () => { idleAt = Date.now(); if (idleShown) { idleShown = false; toast(''); } };
  el.addEventListener('pointerdown', touched, true);
  el.addEventListener('touchstart', touched, true);
  const idlePoll = setInterval(() => {
    if (!live()) return;
    if (v.recorder) { idleAt = Date.now(); return; }
    const left = Math.ceil((idleAt + IDLE_MS - Date.now()) / 1000);
    if (left <= 0) { log('switched off: not used'); location.hash = back(); }
    else if (left <= IDLE_WARN_S && v.stream) { idleShown = true; toast(`Camera turning off in ${left}… tap to keep it on`, null, true); }
  }, 1000);
  v.timers.push(idlePoll);

  async function still() {
    if (v.still) {
      try {
        const blob = await withTimeout(v.still.takePhoto(), 6000);
        if (blob && blob.size && /jpe?g/i.test(blob.type || 'image/jpeg')) return { jpeg: await blobToBase64(blob), how: 'photo mode ' + Math.round(blob.size / 1024) + ' KB' };
      } catch (err) {
        log('photo mode failed (' + (err && (err.name || err.message)) + '): using the live picture from now on');
        v.still = null;
      }
    }
    const c = document.createElement('canvas');
    c.width = video.videoWidth; c.height = video.videoHeight;
    c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
    return { jpeg: c.toDataURL('image/jpeg', 0.92), how: 'live picture ' + c.width + 'x' + c.height };
  }
  async function capture() {
    if (!v.ready || !video.videoWidth || v.saving) { log('capture skipped: camera not ready'); return; }
    if (albumFull()) { toast(FULL_TEXT, MAKE_ROOM); return; }
    v.saving = true;
    $('[data-shutter]').classList.add('busy');
    $('[data-last]').style.pointerEvents = 'none';
    shutterSound();
    const flash = $('[data-flash]');
    flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go');
    showLast();
    let ok = false;
    try {
      const shot = await still();
      ok = savePhoto(shot.jpeg, `Photo · ${stamp()}`) || !isTablet();
      log('photo (' + shot.how + ') saved=' + ok);
    } catch (err) { log('capture failed ' + err); }
    v.saving = false;
    if (!live()) return;
    $('[data-shutter]').classList.remove('busy');
    if (!returnAfterSave) $('[data-last]').style.pointerEvents = '';
    if (ok) { if (returnAfterSave) later(() => { location.hash = back(); }, 900); return; }
    $('[data-last]').classList.add('none');
    if (albumFull()) toast(FULL_TEXT, MAKE_ROOM); else toast('That one wasn’t saved. Please try again');
  }

  const fmt = (ms) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

  async function startRec() {
    if (!v.ready || v.recorder || v.starting) return;
    const type = ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']
      .find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t));
    if (!type) { toast('Video isn’t supported on this screen'); return; }
    if (albumFull()) { toast(FULL_TEXT, MAKE_ROOM); return; }
    v.starting = true;
    const mic = navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    let audio = null;
    try { audio = await withTimeout(mic, 4000); }
    catch (err) {
      log('recording without sound (' + (err && (err.name || err.message)) + ')');
      mic.then((late) => late.getTracks().forEach((t) => t.stop())).catch(() => {});
    }
    v.starting = false;
    if (!live() || !v.ready) { if (audio) audio.getTracks().forEach((t) => t.stop()); return; }
    v.mic = audio;
    const source = new MediaStream([...v.stream.getVideoTracks(), ...(audio ? audio.getAudioTracks() : [])]);
    const chunks = [];
    const rec = new MediaRecorder(source, { mimeType: type, videoBitsPerSecond: 2500000 });
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = async () => {
      if (live()) toast('Saving the video…', null, true);
      try {
        const b64 = await blobToBase64(new Blob(chunks, { type }));
        const ok = saveVideo(b64, `Video · ${stamp()}`);
        log('video ' + Math.round(b64.length * 0.75 / 1024) + ' KB saved=' + ok);
        if (!live()) return;
        if (ok || !isTablet()) toast('');
        else { $('[data-last]').classList.add('none'); toast(albumFull() ? FULL_TEXT : 'The video wasn’t saved. It may be too long: try a shorter one', albumFull() ? MAKE_ROOM : null); }
      } catch (err) {
        log('video save failed ' + err);
        if (live()) { $('[data-last]').classList.add('none'); toast('The video wasn’t saved. Please try again'); }
      }
    };
    rec.start(1000);
    v.recorder = rec;
    v.recStart = Date.now();
    shutterSound();
    $('[data-shutter]').classList.add('rec');
    $('[data-time]').textContent = '0:00';
    $('[data-time]').style.display = 'block';
    v.recTimer = setInterval(() => {
      if (!live()) return;
      const took = Date.now() - v.recStart;
      const left = Math.ceil((MAX_VIDEO_MS - took) / 1000);
      $('[data-time]').textContent = left <= 10 ? `${fmt(took)} · stops in ${Math.max(0, left)}` : fmt(took);
      if (took >= MAX_VIDEO_MS) stopRec();
    }, 250);
  }

  function stopRec() {
    if (!v.recorder) return;
    clearInterval(v.recTimer);
    showLast();
    try { v.recorder.stop(); } catch { }
    v.recorder = null;
    if (v.mic) { v.mic.getTracks().forEach((t) => t.stop()); v.mic = null; }
    $('[data-shutter]').classList.remove('rec');
    $('[data-time]').style.display = 'none';
  }

  function setMode(m) {
    if (v.recorder) stopRec();
    v.mode = m;
    el.querySelectorAll('[data-m]').forEach((b) => b.classList.toggle('on', b.dataset.m === m));
    const btn = $('[data-shutter]');
    btn.classList.toggle('vid', m === 'video');
    btn.setAttribute('aria-label', m === 'video' ? 'Start recording' : 'Take photo');
  }

  $('[data-shutter]').onclick = () => {
    if (v.mode === 'photo') capture();
    else if (v.recorder) stopRec();
    else startRec();
  };
  el.querySelectorAll('[data-m]').forEach((b) => { b.onclick = () => setMode(b.dataset.m); });
}

export function unmount() {
  const v = visit;
  visit = null;
  if (!v) return;
  v.timers.forEach((t) => { clearTimeout(t); clearInterval(t); });
  clearInterval(v.recTimer);
  if (v.recorder) { try { v.recorder.stop(); } catch { } }
  if (v.mic) v.mic.getTracks().forEach((t) => t.stop());
  if (v.stream) v.stream.getTracks().forEach((t) => t.stop());
}
