// Tom · Astro scrapbook: a slot for each thing in the sky he photographs, and for each one
// a countdown to the next time it can be photographed from the house.
//
//   #/scrapbook           the book: tonight's sky in one line, then the slots, a page for
//                         each kind (Sun & Moon, planets, galaxies, nebulae, clusters, wide sky)
//   #/scrapbook/<slot>    one slot: his photos of it, the next chance (when, how high, where
//                         to look, the Moon, the cloud forecast), the best night coming, a tip
//
// A photo gets into a slot from the tablet's own album: "Add photo" shows what is there and
// a code to scan, so a picture sent from a phone on the Wi-Fi turns up to be picked. Only
// which photo sits in which slot is kept here (js/services/scrapbook.js); taking one out of
// a slot leaves the picture in the album.
import { getLocation } from '../services/location.js';
import {
  GROUPS, TARGETS, target, outlook, bestNight, planetBest, tonight, getClouds, cloudsBetween, cloudWords,
  shots, allShots, addShot, removeShot,
} from '../services/scrapbook.js';
import { isTablet, getPhotos, thumbnail, onPhotosChanged } from '../services/tablet-photos.js';
import { nextVisiblePass, orbitStatus, brightnessWords } from '../services/iss.js';
import { compass } from '../services/astro.js';
import { timeText } from '../services/display.js';
import { FRAME_CSS, frame, tickFrame } from '../services/deckframe.js';
import { esc, phoneCode, wirePhoneCodes } from './ui.js';

const NYC = { lat: 40.7128, lon: -74.006, town: 'New York', guessed: true };
const TAB_KEY = 'scrapbook.tab';
const DAY = 86400000;

// What an empty slot shows, by kind: a faint drawing of the thing that belongs there.
const GLYPH = {
  sunmoon: '<circle cx="50" cy="50" r="26"/><path d="M58 28a26 26 0 0 0 0 44a34 34 0 0 1 0-44z"/>',
  planets: '<circle cx="50" cy="50" r="18"/><ellipse cx="50" cy="50" rx="38" ry="10" transform="rotate(-18 50 50)"/>',
  galaxies: '<ellipse cx="50" cy="50" rx="36" ry="14" transform="rotate(-24 50 50)"/><ellipse cx="50" cy="50" rx="20" ry="7" transform="rotate(-24 50 50)"/><circle cx="50" cy="50" r="3"/>',
  nebulae: '<path d="M22 56c-6-12 6-24 18-20c4-12 24-12 28 0c12-2 18 14 8 22c4 12-12 18-20 10c-8 8-22 4-22-6c-6 0-10-2-12-6z"/><circle cx="46" cy="50" r="2"/><circle cx="58" cy="44" r="2"/>',
  clusters: '<circle cx="50" cy="50" r="3"/><circle cx="38" cy="42" r="2"/><circle cx="62" cy="40" r="2.5"/><circle cx="60" cy="60" r="2"/><circle cx="40" cy="62" r="2.5"/><circle cx="50" cy="32" r="1.5"/><circle cx="70" cy="52" r="1.5"/><circle cx="30" cy="52" r="1.5"/><circle cx="50" cy="70" r="1.5"/>',
  wide: '<path d="M10 72c14-10 26-10 40 0s26 10 40 0"/><path d="M30 30l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/><circle cx="62" cy="26" r="2"/><circle cx="74" cy="44" r="1.5"/><circle cx="48" cy="48" r="1.5"/>',
};
const glyph = (group, size) => `<svg viewBox="0 0 100 100" width="${size}" height="${size}" fill="none" stroke="#2F6278" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GLYPH[group] || GLYPH.wide}</svg>`;

// ---- words
const clock = (d) => timeText(d).toUpperCase();
const eveningOf = (d) => { const e = new Date(d.getFullYear(), d.getMonth(), d.getDate()); if (d.getHours() < 12) e.setDate(e.getDate() - 1); return e; };
const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
function dateWords(d, now) {
  // The year only when it is most of a year away; otherwise the weekday helps more.
  const far = Math.abs(d - now) > 300 * DAY;
  const opts = far ? { month: 'short', day: 'numeric', year: 'numeric' } : { weekday: 'short', month: 'short', day: 'numeric' };
  const words = d.toLocaleDateString('en-US', opts).toUpperCase();
  return far ? words : words.replace(',', '');
}
// Which day a chance falls on: TONIGHT, TOMORROW NIGHT, or the date it starts.
function dayWords(c, now) {
  if (c.day) {
    if (sameDay(c.start, now)) return 'TODAY';
    if (sameDay(c.start, new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1))) return 'TOMORROW';
    return dateWords(c.start, now);
  }
  const nights = Math.round((eveningOf(c.start) - eveningOf(now)) / DAY);
  // (Seen from the evening, something that starts after midnight is still part of tonight.)
  if (nights <= 0) return c.start.getHours() < 12 && now.getHours() >= 12 ? 'LATE TONIGHT' : 'TONIGHT';
  if (nights === 1 && c.start.getHours() >= 12) return 'TOMORROW NIGHT';
  return dateWords(c.start, now);
}
// How long until it starts, as a countdown.
function countdown(c, now) {
  const ms = c.start - now;
  if (ms <= 0) return 'NOW';
  const min = Math.round(ms / 60000);
  if (min < 60) return `IN ${Math.max(1, min)} MIN`;
  if (min < 24 * 60) return `IN ${Math.floor(min / 60)} H ${min % 60} MIN`;
  const days = Math.floor(min / 1440), hours = Math.floor((min % 1440) / 60);
  if (days < 14) return `IN ${days} D ${hours} H`;
  return `IN ${days} DAYS`;
}
// One short line for a slot's card.
function cardLine(c, now) {
  if (c.start <= now) return `NOW · UNTIL ${clock(c.end)}`;
  const day = dayWords(c, now);
  if (day === 'TONIGHT' || day === 'LATE TONIGHT') return `TONIGHT ${clock(c.start)}`; // (the hour says how late)
  if (day === 'TODAY' || day === 'TOMORROW') return `${day} ${clock(c.start)}`;
  if (day === 'TOMORROW NIGHT') return `TOMORROW ${clock(c.start)}`;
  const days = Math.max(1, Math.round((c.start - now) / DAY));
  return days > 300 ? day : `${day} · IN ${days} ${days === 1 ? 'DAY' : 'DAYS'}`;
}
const pct = (x) => `${Math.round(x * 100)}%`;
const span = (min) => (min < 90 ? `${min} MIN` : `${Math.round(min / 30) / 2} HOURS`);

let stop = () => {};

export function mount(el, { args = [] } = {}) {
  stop();
  const tg = target(args[0] || '');
  let alive = true;
  let loc = null, clouds = null;
  let pass;               // the Space Station's next visible pass (undefined: not asked yet; null: none; false: can't tell)
  let picking = false, sel = '';
  let stopCodes = () => {};
  const waits = [];
  const later = (fn, ms) => { waits.push(setTimeout(() => { if (alive && el.isConnected) fn(); }, ms)); };
  const kept = {}; // id -> the chance last worked out for it

  el.innerHTML = `
  <link rel="stylesheet" crossorigin href="https://fonts.googleapis.com/css2?family=Oxanium:wght@300;500;700&family=JetBrains+Mono:wght@400;600&display=swap">
  <style>${FRAME_CSS}
    .sb{position:absolute;left:100px;top:56px;width:1156px;height:688px;font-family:Oxanium,system-ui,sans-serif}
    .sb a{color:inherit;text-decoration:none}
    .sb-k{font-size:14px;font-weight:700;letter-spacing:3px;color:#6F8FA0;white-space:nowrap}
    .sb-mono{font-family:'JetBrains Mono',monospace}
    .sb-btn{display:inline-flex;align-items:center;justify-content:center;min-height:56px;padding:0 22px;box-sizing:border-box;border:0;border-radius:0;background:#FFB547;color:#05070D;
      font:700 15px Oxanium,sans-serif;letter-spacing:3px;cursor:pointer;white-space:nowrap}
    .sb-btn.dim{background:#12202C;color:#5CE1E6;box-shadow:inset 0 0 0 1px #1E3A4A}
    /* ---- the book ---- */
    .sb-now{height:104px;display:flex;align-items:stretch;background:#0B1220;border-left:4px solid #FFB547}
    .sb-now>div{padding:14px 16px 0;border-right:2px solid #000;box-sizing:border-box;min-width:0}
    .sb-now .sb-k{overflow:hidden;text-overflow:ellipsis}
    .sb-now b{display:block;margin-top:8px;font-size:21px;font-weight:700;color:#D7E6F0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .sb-now small{display:block;margin-top:4px;font-size:15px;letter-spacing:1px;color:#8FB0C0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .sb-tabs{display:flex;height:56px;margin-top:10px}
    .sb-tabs button{flex:1 1 0;min-width:0;margin-right:6px;border:0;border-radius:0;background:#12202C;color:#8FB0C0;font:700 15px Oxanium,sans-serif;letter-spacing:2px;cursor:pointer;white-space:nowrap}
    .sb-tabs button:last-child{margin-right:0}
    .sb-tabs button.on{background:#FFB547;color:#05070D}
    .sb-tabs i{font-style:normal;font-weight:500;opacity:.75;margin-left:8px;letter-spacing:0}
    .sb-grid{position:absolute;left:0;right:-12px;top:180px;bottom:0;overflow-y:auto;overflow-x:hidden}
    .sb-card{float:left;width:280px;height:242px;margin:0 12px 12px 0;background:#0B1220;display:block;cursor:pointer;overflow:hidden}
    .sb-ph{position:relative;height:150px;background:#06101A no-repeat center/cover;display:flex;align-items:center;justify-content:center}
    .sb-ph.none{box-shadow:inset 0 0 0 2px #17303E}
    .sb-n{position:absolute;right:0;top:0;padding:5px 10px;background:#FFB547;color:#05070D;font-size:13px;font-weight:700;letter-spacing:2px;font-style:normal}
    .sb-ph.none .sb-n{background:none;color:#4F7386}
    .sb-nm{margin:12px 14px 0;font-size:19px;font-weight:700;color:#FFB547;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .sb-st{margin:9px 14px 0;display:flex;align-items:center;font:600 14px 'JetBrains Mono',monospace;color:#8FB0C0;white-space:nowrap;overflow:hidden}
    .sb-st i{flex:none;width:9px;height:9px;border-radius:50%;margin-right:9px;background:#35566A}
    .sb-st.soon i{background:#FFB547}
    .sb-st.go{color:#7CF29A}
    .sb-st.go i{background:#7CF29A}
    /* ---- one slot ---- */
    .sb-hero{position:absolute;left:0;top:0;width:690px;height:468px;background:#06101A;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;overflow:hidden}
    .sb-hero.none{box-shadow:inset 0 0 0 2px #17303E}
    .sb-hero img{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:contain;background:#000}
    .sb-cap{position:absolute;left:0;right:0;bottom:0;padding:34px 18px 12px;text-align:left;font-size:16px;letter-spacing:1px;color:#fff;background:linear-gradient(rgba(0,0,0,0),rgba(0,0,0,.86));white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .sb-strip{position:absolute;left:0;top:478px;width:690px;height:124px;display:flex;overflow:hidden}
    .sb-strip button{flex:none;width:130px;height:124px;margin-right:8px;padding:0;border:0;border-radius:0;background:#06101A no-repeat center/cover;cursor:pointer}
    .sb-strip button.on{box-shadow:inset 0 0 0 4px #FFB547}
    .sb-acts{position:absolute;left:0;top:616px;width:690px;height:56px;display:flex}
    .sb-acts>*{margin-right:10px}
    .sb-side{position:absolute;left:712px;top:0;width:444px;height:688px;box-sizing:border-box;padding:2px 0 0 24px;border-left:2px solid #FFB547;overflow:hidden}
    .sb-name{margin-top:8px;font-size:40px;line-height:1.05;font-weight:700;color:#FFB547;text-transform:uppercase}
    .sb-what{margin-top:12px;font-size:18px;line-height:1.35;color:#D7E6F0}
    .sb-big{margin-top:6px;font-size:52px;line-height:1;font-weight:700;color:#fff;white-space:nowrap}
    .sb-big.go{color:#7CF29A}
    .sb-lines{margin-top:12px;font:600 16px/1.5 'JetBrains Mono',monospace;color:#B9D2DE}
    .sb-lines div{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .sb-lines .warn{color:#FFB547}
    .sb-lines .good{color:#7CF29A}
    .sb-tip{position:absolute;left:24px;right:0;bottom:0;font-size:16px;line-height:1.35;color:#B8A1FF}
    /* ---- choosing a photo ---- */
    .sb-pick{position:absolute;left:100px;top:56px;width:1156px;height:688px;background:#000;z-index:6;font-family:Oxanium,system-ui,sans-serif}
    .sb-pick-grid{position:absolute;left:0;top:76px;width:780px;bottom:0;overflow-y:auto;overflow-x:hidden}
    .sb-pick-grid button{float:left;width:182px;height:138px;margin:0 12px 12px 0;padding:0;border:0;border-radius:0;background:#06101A no-repeat center/cover;position:relative;cursor:pointer}
    .sb-pick-grid button span{position:absolute;left:0;right:0;bottom:0;padding:20px 8px 6px;text-align:left;font:700 12px Oxanium,sans-serif;letter-spacing:1px;color:#fff;background:linear-gradient(rgba(0,0,0,0),rgba(0,0,0,.85));white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .sb-pick-side{position:absolute;left:806px;right:0;top:76px;bottom:0}
    .sb-none{padding:40px 30px 0 0;font-size:22px;line-height:1.4;color:#B9D2DE}
  </style>
  <div class="dk">${frame('scrapbook', 'ASTRO SCRAPBOOK')}<div class="sb" data-body></div><div class="sb-pick" data-pick style="display:none"></div></div>`;

  const body = el.querySelector('[data-body]');
  const pick = el.querySelector('[data-pick]');

  // ---- the tablet's photos
  const album = () => { const map = {}; getPhotos().forEach((p) => { if (!p.video) map[p.id] = p; }); return map; };
  // The photos in a slot that are still in the album: [{ p (id), at, photo }].
  const inSlot = (id, map) => shots(id).map((s) => Object.assign({ photo: map[s.p] }, s)).filter((s) => s.photo);
  // Small copies, one at a time (services/tablet-photos.js), onto whatever asked for one.
  function fillThumbs(root, w, h) {
    [].forEach.call(root.querySelectorAll('[data-th]'), (box) => {
      const src = box.getAttribute('data-th');
      box.removeAttribute('data-th');
      thumbnail(src, { w, h, wanted: () => box.isConnected }).then((url) => { if (url && box.isConnected) box.style.backgroundImage = `url(${url})`; });
    });
  }

  // ---- the next chance for a slot (worked out again once it has passed, or after ten minutes)
  function chanceFor(t, now) {
    const had = kept[t.id];
    if (had && now - had.at < 10 * 60000 && !(had.c && had.c.end && had.c.end <= now)) return had.c;
    let c = null;
    if (t.kind === 'iss') {
      c = pass ? { start: new Date(pass.visStart), end: new Date(pass.visEnd), best: new Date(pass.visStart), pass } : null;
    } else {
      try { c = outlook(t, loc, now); } catch (e) { console.error(e); c = null; }
    }
    kept[t.id] = { at: now.getTime(), c };
    return c;
  }
  const cloudFor = (c) => (c && c.start && !c.rough ? cloudsBetween(clouds, c.start, c.end) : null);

  // =============================================================== The book
  let tab = GROUPS[0][0];
  try { const t = localStorage.getItem(TAB_KEY); if (GROUPS.some(([g]) => g === t)) tab = t; } catch (e) { /* storage off */ }

  function drawBook() {
    const map = album();
    const all = allShots();
    const have = (t) => (all[t.id] || []).filter((s) => map[s.p]);
    const done = TARGETS.filter((t) => have(t).length).length;
    const list = TARGETS.filter((t) => t.group === tab);
    body.innerHTML = `
      <div class="sb-now">
        <div style="flex:1.5"><div class="sb-k" data-town>TONIGHT</div><b data-verdict style="font-size:23px;color:#FFB547">· · ·</b><small data-verdict-sub>&nbsp;</small></div>
        <div style="flex:1.25"><div class="sb-k">DARK SKY</div><b data-dark>· · ·</b><small data-dark-sub>&nbsp;</small></div>
        <div style="flex:1"><div class="sb-k">MOON</div><b data-moon>· · ·</b><small data-moon-sub>&nbsp;</small></div>
        <div style="flex:1"><div class="sb-k">CLOUDS</div><b data-cloud>· · ·</b><small data-cloud-sub>&nbsp;</small></div>
        <div style="flex:.75;border-right:0"><div class="sb-k">CAPTURED</div><b style="font-size:30px;margin-top:4px;color:#5CE1E6">${done}<span style="font-size:17px;color:#6F8FA0"> OF ${TARGETS.length}</span></b></div>
      </div>
      <div class="sb-tabs">${GROUPS.map(([g, label]) => {
    const mine = TARGETS.filter((t) => t.group === g);
    return `<button data-tab="${g}"${g === tab ? ' class="on"' : ''}>${label}<i>${mine.filter((t) => have(t).length).length}/${mine.length}</i></button>`;
  }).join('')}</div>
      <div class="sb-grid">${list.map((t) => {
    const mine = have(t);
    return `<a class="sb-card" href="#/scrapbook/${t.id}">
          <div class="sb-ph${mine.length ? '' : ' none'}"${mine.length ? ` data-th="${esc(mine[0] && map[mine[0].p].pic)}"` : ''}>${mine.length ? '' : glyph(t.group, 84)}<i class="sb-n">${mine.length ? `${mine.length} ${mine.length === 1 ? 'PHOTO' : 'PHOTOS'}` : 'EMPTY SLOT'}</i></div>
          <div class="sb-nm">${esc(t.name)}</div>
          <div class="sb-st" data-st="${t.id}"><i></i><span>· · ·</span></div>
        </a>`;
  }).join('')}</div>`;
    fillThumbs(body, 280, 150);
    later(paintBook, 30); // the sums after the slots are on the screen
  }

  function paintBook() {
    if (tg || !loc) return;
    const now = new Date();
    const set = (sel2, text) => { const n = body.querySelector(sel2); if (n && n.textContent !== text) n.textContent = text; };
    // ---- tonight, in one line
    let night = null;
    try { night = tonight(loc, now); } catch (e) { console.error(e); }
    set('[data-town]', `TONIGHT${loc.town ? ` · ${String(loc.town).toUpperCase()}` : ''}`);
    let cover = null;
    if (night) {
      cover = cloudsBetween(clouds, night.start, night.end);
      set('[data-dark]', `${clock(night.start)} – ${clock(night.end)}`);
      set('[data-dark-sub]', `${span(Math.round((night.end - night.start) / 60000))} OF DARK`);
      set('[data-moon]', `${pct(night.moonLit)} LIT`);
      set('[data-moon-sub]', night.moon === 'up' ? 'UP ALL NIGHT' : night.moon === 'down' ? 'DOWN ALL NIGHT' : `${night.moon === 'sets' ? 'SETS' : 'RISES'} ${clock(night.moonAt)}`);
      const bright = night.moonLit > 0.5 && night.moon !== 'down';
      if (cover != null && cover >= 75) { set('[data-verdict]', 'CLOUDED OUT'); set('[data-verdict-sub]', 'SEE WHAT COMES NEXT BELOW'); }
      else if (bright) { set('[data-verdict]', 'A MOONLIT NIGHT'); set('[data-verdict-sub]', 'MOON, PLANETS AND CLUSTERS'); }
      else { set('[data-verdict]', 'A DARK NIGHT'); set('[data-verdict-sub]', 'GALAXIES AND NEBULAE'); }
    } else {
      set('[data-verdict]', 'NO DARK SKY'); set('[data-verdict-sub]', 'THE NIGHTS ARE TOO SHORT NOW');
      set('[data-dark]', 'NONE'); set('[data-moon]', '–');
    }
    set('[data-cloud]', cover == null ? 'NO FORECAST' : cloudWords(cover));
    set('[data-cloud-sub]', cover == null ? (clouds ? ' ' : 'NO INTERNET') : `${Math.round(cover)}% CLOUD`);
    // ---- each slot's countdown
    [].forEach.call(body.querySelectorAll('[data-st]'), (row) => {
      const t = target(row.getAttribute('data-st'));
      if (!t) return;
      const c = chanceFor(t, now);
      let text, cls = '';
      if (t.kind === 'iss' && pass === undefined) text = 'LOOKING…';
      else if (!c) text = t.kind === 'iss' ? (pass === false ? 'NEEDS THE INTERNET' : 'NO PASS IN 3 DAYS') : 'NOTHING SOON';
      else if (c.never) text = 'TOO LOW FROM HERE';
      else {
        text = cardLine(c, now);
        const cl = cloudFor(c);
        if (c.start <= now || c.start - now < 18 * 3600000) cls = cl != null && cl >= 75 ? 'soon' : 'go';
        else if (c.start - now < 7 * DAY) cls = 'soon';
        if (cl != null && cl >= 75 && c.start - now < 7 * DAY) text += ' · CLOUDY';
      }
      row.className = `sb-st ${cls}`;
      if (row.lastElementChild.textContent !== text) row.lastElementChild.textContent = text;
    });
  }

  // =============================================================== One slot
  function drawSlot() {
    const map = album();
    const mine = inSlot(tg.id, map);
    if (!mine.some((s) => s.p === sel)) sel = mine.length ? mine[0].p : '';
    const shown = mine.filter((s) => s.p === sel)[0];
    const group = (GROUPS.filter(([g]) => g === tg.group)[0] || ['', ''])[1];
    const added = shown && new Date(shown.photo.added).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase();
    body.innerHTML = `
      <div class="sb-hero${shown ? '' : ' none'}">${shown
    ? `<img alt="" decoding="async" src="${esc(encodeURI(shown.photo.src))}"><div class="sb-cap">${esc([shown.photo.caption, added && `ADDED ${added}`, shown.photo.name && `BY ${String(shown.photo.name).toUpperCase()}`].filter(Boolean).join(' · '))}</div>`
    : `${glyph(tg.group, 150)}<div style="margin-top:14px;font-size:26px;font-weight:700;letter-spacing:3px;color:#5CE1E6">THIS SLOT IS EMPTY</div>
           <div style="margin:10px 0 22px;font-size:18px;color:#8FB0C0">Photograph it, then put your picture here.</div>
           <button class="sb-btn" data-add>+ ADD YOUR PHOTO</button>`}</div>
      <div class="sb-strip">${mine.slice(0, 5).map((s) => `<button data-shot="${esc(s.p)}"${s.p === sel ? ' class="on"' : ''} data-th="${esc(s.photo.pic)}" aria-label="Show this photo"></button>`).join('')}</div>
      <div class="sb-acts">
        <a class="sb-btn dim" href="#/scrapbook">◂ THE BOOK</a>
        ${shown ? '<button class="sb-btn" data-add>+ ADD PHOTO</button><button class="sb-btn dim" data-out>TAKE THIS ONE OUT</button>' : ''}
      </div>
      <div class="sb-side">
        <div class="sb-k" style="color:#5CE1E6">${esc(group)}${tg.cat ? ` · ${esc(tg.cat)}` : ''} · ${esc(tg.gear)}</div>
        <div class="sb-name">${esc(tg.name)}</div>
        <div class="sb-what">${esc(tg.what)}</div>
        <div class="sb-k" style="margin-top:24px">NEXT CHANCE</div>
        <div class="sb-big" data-big>· · ·</div>
        <div class="sb-lines" data-lines></div>
        <div class="sb-tip"><span class="sb-k" style="color:#B8A1FF">TIP&nbsp;&nbsp;</span>${esc(tg.tip)}</div>
      </div>`;
    fillThumbs(body, 130, 124);
    later(paintSlot, 30);
  }

  function paintSlot() {
    if (!tg || !loc) return;
    const now = new Date();
    const big = body.querySelector('[data-big]'), box = body.querySelector('[data-lines]');
    if (!big || !box) return;
    const c = chanceFor(tg, now);
    const lines = []; // [text, class]
    let head = '', go = false;
    if (tg.kind === 'iss' && pass === undefined) head = 'LOOKING…';
    else if (!c) {
      head = 'NOT YET';
      lines.push([tg.kind === 'iss' ? (pass === null ? 'NO BRIGHT PASS IN THE NEXT 3 DAYS' : 'PASS TIMES NEED THE INTERNET')
        : tg.kind === 'lunareclipse' || tg.kind === 'solareclipse' ? 'NONE SEEN FROM HERE IN THE YEARS LISTED' : 'NOTHING IN THE MONTHS AHEAD']);
    } else if (c.never) {
      head = 'TOO LOW';
      lines.push(['IT NEVER CLIMBS CLEAR OF THE HORIZON FROM HERE']);
    } else {
      head = countdown(c, now);
      go = c.start <= now;
      const day = dayWords(c, now);
      const up = (p) => (p.alt >= 80 ? 'NEARLY OVERHEAD' : `${Math.round(p.alt)}° UP IN THE ${compass(p.az)}`);
      if (tg.kind === 'iss') {
        lines.push([`${day} · ${clock(c.start)} – ${clock(c.end)}`]);
        lines.push([`CLIMBS TO ${Math.round(c.pass.visMaxEl)}° · ${brightnessWords(c.pass)}`]);
        lines.push([`FROM THE ${compass(c.pass.visAz)} TO THE ${compass(c.pass.visEndAz)}`]);
      } else if (tg.kind === 'solareclipse') {
        lines.push([`${dateWords(c.best, now)} · ${c.when}`]);
        lines.push([`${c.eclipse} ECLIPSE FROM THIS PART OF THE WORLD`]);
        lines.push(['LOOK UP THE TIMES FOR YOUR TOWN NEARER THE DAY', 'warn']);
      } else if (tg.kind === 'lunareclipse') {
        lines.push([`${day} · ${c.eclipse} ECLIPSE`]);
        lines.push([`DEEPEST ABOUT ${clock(c.best)}`]);
        lines.push([`THE MOON ${up(c)}`]);
      } else if (tg.kind === 'fullmoon') {
        lines.push([`${day} · RISES ${clock(c.start)}`]);
        lines.push([`EXACTLY FULL ${dateWords(c.instant, now)} ${clock(c.instant)}`]);
        lines.push([`UP UNTIL ${clock(c.end)}`]);
      } else if (tg.kind === 'shower') {
        lines.push([`${c.shower} · PEAK NIGHT ${dateWords(eveningOf(c.start), now)}`]);
        lines.push([`${clock(c.start)} – ${clock(c.end)} · UP TO ${c.rate} AN HOUR`]);
        lines.push(c.moonLit < 0.3 ? ['A DARK SKY FOR IT THIS YEAR', 'good'] : [`MOON ${pct(c.moonLit)} LIT HIDES THE FAINT ONES`, 'warn']);
      } else {
        lines.push([`${day} · ${clock(c.start)} – ${clock(c.end)}`]);
        if (tg.kind === 'sun') lines.push([`HIGHEST ${clock(c.best)} · ${up(c)}`]);
        else lines.push([`BEST ${clock(c.best)} · ${up(c)}`]);
        if (tg.kind === 'moon' || tg.kind === 'crescent') lines.push([`${String(c.phase).toUpperCase()} · ${pct(c.moonLit)} LIT`]);
        else if (tg.kind === 'deep') lines.push([c.moonUp ? `MOON ${pct(c.moonLit)} LIT, UP` : 'MOON DOWN: A DARK SKY', c.moonUp ? '' : 'good']);
        else if (tg.kind === 'planet') lines.push([c.moonUp ? `MOON ${pct(c.moonLit)} LIT (NO MATTER FOR A PLANET)` : 'MOON DOWN']);
      }
      // The cloud forecast, when it reaches that far; if it is cloudy, the next clear chance.
      const cover = cloudFor(c);
      if (cover != null) {
        lines.push([`FORECAST: ${cloudWords(cover)} (${Math.round(cover)}% CLOUD)`, cover >= 75 ? 'warn' : cover < 45 ? 'good' : '']);
        if (cover >= 75 && tg.kind !== 'iss') {
          let next = c;
          for (let i = 0; i < 7 && next; i++) {
            try { next = outlook(tg, loc, new Date(next.end.getTime() + 60000)); } catch (e) { next = null; }
            const cl = next && !next.never && next.start ? cloudFor(next) : null;
            if (!next || next.never || cl == null) break;
            if (cl < 45) { lines.push([`NEXT CLEAR: ${dayWords(next, now)} ${clock(next.start)}`, 'good']); break; }
          }
        }
      }
      // The best night of the next month, and when a planet is at its best.
      let best = null;
      try { best = bestNight(tg, loc, now); } catch (e) { console.error(e); }
      if (best) lines.push([`BEST NIGHT COMING: ${dayWords(best, now)} · ${span(best.minutes)}`]);
      if (tg.kind === 'planet') {
        let top = null;
        try { top = planetBest(tg.body, now); } catch (e) { console.error(e); }
        if (top) {
          const when = top.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase();
          lines.push([top.kind === 'opposition' ? `CLOSEST AND BRIGHTEST: ${when}` : `WIDEST FROM THE SUN: ${when} (${top.evening ? 'EVENING' : 'MORNING'})`]);
        }
      }
    }
    if (big.textContent !== head) big.textContent = head;
    big.className = `sb-big${go ? ' go' : ''}`;
    const html = lines.map(([text, cls]) => `<div${cls ? ` class="${cls}"` : ''}>${esc(text)}</div>`).join('');
    if (box.innerHTML !== html) box.innerHTML = html;
  }

  // =============================================================== Choosing a photo
  function drawPicker() {
    const map = album();
    const list = Object.keys(map).map((id) => map[id]).sort((a, b) => b.added - a.added).slice(0, 80);
    const where = {}; // photo id -> the slot it is already in
    const all = allShots();
    Object.keys(all).forEach((id) => all[id].forEach((s) => { if (!where[s.p]) where[s.p] = target(id).name; }));
    const empty = !isTablet()
      ? 'Photos sent from a phone appear here on the tablet itself.'
      : 'No photos on this tablet yet. Scan the code with your phone and send one: it appears here by itself.';
    pick.innerHTML = `
      <div style="height:56px;display:flex;align-items:center">
        <div style="flex:1;min-width:0;font-size:24px;font-weight:700;letter-spacing:3px;color:#FFB547;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-transform:uppercase">YOUR PHOTO OF ${esc(tg.name)}</div>
        <button class="sb-btn dim" data-cancel>CANCEL</button>
      </div>
      <div class="sb-pick-grid">${list.length
    ? list.map((p) => `<button data-photo="${esc(p.id)}" data-th="${esc(p.pic)}" aria-label="Use this photo">${where[p.id] ? `<span>IN: ${esc(where[p.id].toUpperCase())}</span>` : `<span>${esc(String(p.day).toUpperCase())}</span>`}</button>`).join('')
    : `<div class="sb-none">${empty}</div>`}</div>
      <div class="sb-pick-side">
        <div class="sb-k" style="color:#5CE1E6;margin-bottom:12px">STRAIGHT FROM YOUR PHONE</div>
        ${phoneCode({ tab: 'photos', size: 230, column: true, title: 'Scan to send a photo', sub: 'On the same Wi-Fi as this screen. Tap the picture when it appears on the left.' })}
      </div>`;
    fillThumbs(pick, 182, 138);
    stopCodes();
    stopCodes = wirePhoneCodes(pick);
  }
  function openPicker(open) {
    picking = open;
    pick.style.display = open ? 'block' : 'none';
    if (open) drawPicker(); else { stopCodes(); stopCodes = () => {}; pick.innerHTML = ''; }
  }

  // =============================================================== Taps
  body.addEventListener('click', (e) => {
    const t = e.target instanceof Element ? e.target : null;
    if (!t) return;
    const tabBtn = t.closest('[data-tab]');
    if (tabBtn) {
      tab = tabBtn.getAttribute('data-tab');
      try { localStorage.setItem(TAB_KEY, tab); } catch (err) { /* storage off */ }
      drawBook();
      return;
    }
    if (!tg) return;
    if (t.closest('[data-add]')) { openPicker(true); return; }
    const shot = t.closest('[data-shot]');
    if (shot) { sel = shot.getAttribute('data-shot'); drawSlot(); return; }
    if (t.closest('[data-out]') && sel) { removeShot(tg.id, sel); sel = ''; drawSlot(); }
  });
  pick.addEventListener('click', (e) => {
    const t = e.target instanceof Element ? e.target : null;
    if (!t) return;
    if (t.closest('[data-cancel]')) { openPicker(false); return; }
    const p = t.closest('[data-photo]');
    if (p && tg) {
      const id = p.getAttribute('data-photo');
      if (addShot(tg.id, id)) sel = id;
      openPicker(false);
      drawSlot();
    }
  });

  // A photo arrived from a phone (or one was removed): show it where it belongs.
  const offPhotos = onPhotosChanged(() => {
    if (!alive || !el.isConnected) return;
    if (picking) drawPicker(); else if (tg) drawSlot(); else drawBook();
  });

  const draw = () => (tg ? drawSlot() : drawBook());
  const paint = () => (tg ? paintSlot() : paintBook());
  draw();

  // Where the house is, then the cloud forecast and the Space Station, each when it answers.
  getLocation().catch(() => NYC).then((place) => {
    if (!alive) return;
    loc = place && typeof place.lat === 'number' && typeof place.lon === 'number' ? place : NYC;
    paint();
    getClouds(loc).then((c) => { if (alive && c) { clouds = c; paint(); } }).catch(() => { /* no forecast */ });
    if (!tg || tg.kind === 'iss') {
      // (No pass found from an orbit too old to trust means "can't tell", not "none".)
      nextVisiblePass(loc, 72).then((p) => p || orbitStatus().then((o) => (o.ok ? null : false)))
        .then((p) => { pass = p; }, () => { pass = false; })
        .then(() => { if (alive) { delete kept.iss; paint(); } });
    }
  });

  const tick = setInterval(() => { tickFrame(el); if (!document.hidden) paint(); }, 30000);

  stop = () => {
    alive = false;
    clearInterval(tick);
    waits.forEach(clearTimeout);
    offPhotos();
    stopCodes();
  };
}

export function unmount() {
  stop();
  stop = () => {};
}
