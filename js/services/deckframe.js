// Tom's deck · the frame around the display views (Overhead, Sky now).
// A starship-console look of our own: a rounded rail down the left whose blocks are the
// views themselves (the lit one is up now; a tap goes to another), and a bar across the top
// with the view's name and the time. The views are also the order a sideways swipe moves
// through (js/app.js).
import { timeText } from './display.js';

export const VIEWS = [['bridge', 'DECK'], ['overhead', 'PLANES'], ['spotlog', 'LOG'], ['dome', 'SKY'], ['scrapbook', 'BOOK'], ['deepimage', 'IMAGE'], ['missions', 'SPACE'], ['viewscreen', 'STARS']];
const COLORS = ['#FFB547', '#F2A07B', '#FFD23F', '#B8A1FF', '#7CF29A', '#6FA8FF', '#F2A07B', '#5CE1E6'];

export const FRAME_CSS = `
  .dk{position:relative;width:1280px;height:800px;background:#000;color:#D7E6F0;overflow:hidden;font-family:Oxanium,system-ui,sans-serif}
  .dk-elbow{position:absolute;left:20px;width:150px;height:70px;background:#FFB547}
  .dk-elbow i{position:absolute;left:64px;right:-1px;height:45px;background:#000}
  .dk-elbow.top{top:20px;border-top-left-radius:46px}
  .dk-elbow.top i{bottom:-1px;border-top-left-radius:26px}
  .dk-elbow.bot{bottom:20px;border-bottom-left-radius:46px;background:#B8A1FF}
  .dk-elbow.bot i{top:-1px;border-bottom-left-radius:26px}
  .dk-bar{position:absolute;left:176px;right:20px;height:26px;display:flex;align-items:center}
  .dk-bar.top{top:20px}
  .dk-bar.bot{bottom:20px}
  .dk-bar b{height:26px;margin-right:6px}
  .dk-bar span{margin:0 14px 0 8px;font-size:24px;font-weight:700;letter-spacing:5px;color:#FFB547;white-space:nowrap}
  .dk-bar .dk-time{color:#B8A1FF;font-weight:500;letter-spacing:3px}
  .dk-rail{z-index:5;position:absolute;left:20px;top:96px;bottom:96px;width:64px;display:flex;flex-direction:column}
  .dk-rail a{flex:1;margin-bottom:6px;display:flex;align-items:flex-end;justify-content:flex-end;padding:0 7px 6px 0;
    font-size:13px;font-weight:700;letter-spacing:1px;color:#000;text-decoration:none;opacity:.45}
  .dk-rail a:last-child{margin-bottom:0}
  .dk-rail a.on{opacity:1}
`;

/** The frame's markup. `current` is the view that is up; `title` goes in the top bar. */
export function frame(current, title) {
  const rail = VIEWS.map(([route, label], i) => `<a href="#/${route}"${route === current ? ' class="on"' : ''} style="background:${COLORS[i]}">${label}</a>`).join('');
  return `
    <div class="dk-elbow top"><i></i></div>
    <div class="dk-bar top"><b style="width:90px;background:#F2A07B"></b><span>${title}</span><b style="flex:1;background:#6FA8FF"></b><span class="dk-time" data-dk-time>${timeText().toUpperCase()}</span><b style="width:44px;margin:0;background:#B8A1FF;border-radius:0 13px 13px 0"></b></div>
    <nav class="dk-rail">${rail}</nav>
    <div class="dk-elbow bot"><i></i></div>
    <div class="dk-bar bot"><b style="flex:1;background:#5CE1E6"></b><b style="width:220px;background:#F2A07B"></b><b style="width:44px;margin:0;background:#FFB547;border-radius:0 13px 13px 0"></b></div>`;
}

/** Keep the frame's clock right (call once a minute or so). */
export function tickFrame(el) {
  const t = el.querySelector('[data-dk-time]');
  const now = timeText().toUpperCase();
  if (t && t.textContent !== now) t.textContent = now;
}

/** A canvas the size of the screen, sharp on the tablet (never drawn above 1.5x). */
export function sharpCanvas(el, canvas) {
  const k = Math.min(1.5, Math.max(1, (el.getBoundingClientRect().width / 1280) * (window.devicePixelRatio || 1)));
  canvas.width = Math.round(1280 * k);
  canvas.height = Math.round(800 * k);
  const g = canvas.getContext('2d');
  g.setTransform(k, 0, 0, k, 0, 0);
  return g;
}
