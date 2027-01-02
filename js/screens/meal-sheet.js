import { act, haveMeal, notCooking } from '../services/meal-plan.js';
import { planView, needText, picks, useMeal, foodName } from '../services/meals.js';
import { fmtMinutes } from '../services/recipe-data.js';
import { esc, plateArt } from './kitchen-ui.js';
import { ADD_DAY_KEY } from './dish.js';

const STYLE = `<style>
  .ms-bg{position:absolute;left:0;top:0;right:0;bottom:0;z-index:50;background:rgba(6,16,21,.72);display:flex;align-items:center;justify-content:center;font-family:Inter,system-ui,sans-serif}
  .ms{width:1160px;height:704px;box-sizing:border-box;background:#FFF8EE;color:#23323A;border-radius:32px;padding:26px 32px;display:flex;flex-direction:column}
  .ms-top{display:flex;align-items:center;gap:20px}
  .ms-top .w{flex:1;min-width:0}
  .ms-day{font:700 16px Inter,sans-serif;letter-spacing:1px;text-transform:uppercase;color:#B5532F}
  .ms-name{font:600 31px/1.15 Outfit,sans-serif;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .ms-need{font:500 18px Inter,sans-serif;color:#5B6B73;margin-top:5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .ms-need.ok{color:#1E6B3A;font-weight:600}
  .ms-row{display:flex;gap:12px;margin-top:18px;flex:none}
  .ms .x-btn.soft{background:#F1E4CF;color:#23323A}
  .ms .x-btn.go{background:#C2652D;color:#FFFFFF}
  .ms-h{font:600 23px Outfit,sans-serif;margin:22px 0 12px}
  .ms-cards{flex:1;min-height:0;display:flex;gap:14px}
  .ms-card{flex:1 1 0;min-width:0;max-width:264px;border:0;border-radius:24px;background:#F3E7D3;color:#23323A;padding:16px 12px 12px;display:flex;flex-direction:column;align-items:center;text-align:center;cursor:pointer;font-family:Inter,system-ui,sans-serif}
  .ms-card b{font:600 19px/1.2 Inter,sans-serif;margin-top:10px;height:46px;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
  .ms-card i{font:500 15px Inter,sans-serif;font-style:normal;color:#5B6B73;margin-top:4px}
  .ms-card span{width:100%;box-sizing:border-box;margin-top:auto;padding:9px 8px;border-radius:14px;background:#FFE6C9;color:#8A4A12;font:600 16px/1.2 Inter,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .ms-card span.free{background:#DDF1E2;color:#1E6B3A}
  .ms-wait{margin:auto;font-size:20px;color:#5B6B73;text-align:center}
</style>`;
const DAY_WORD = (d) => (d.n === 0 ? 'Tonight' : d.n === 1 ? 'Tomorrow' : d.date.toLocaleDateString('en-US', { weekday: 'long' }));
const MEAL = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner' };
const listed = (keys, n) => `${keys.slice(0, n).map(foodName).join(', ')}${keys.length > n ? ` +${keys.length - n}` : ''}`;
const short = (t, n = 34) => (t.length > n ? `${t.slice(0, n - 1).trim()}…` : t);

// One meal: cook it, skip it, or have something else. Every tap saves at once and offers Undo.
export function openMealSheet(host, { key, meal = 'dinner', food = '' }) {
  if (host.querySelector('.ms-bg')) return;
  const bg = document.createElement('div');
  bg.className = 'ms-bg';
  bg.innerHTML = `${STYLE}<div class="ms" role="dialog"><div class="ms-wait">Loading…</div></div>`;
  host.appendChild(bg);
  const box = bg.querySelector('.ms');
  let left = 0;
  const stay = () => { clearTimeout(left); left = setTimeout(() => bg.remove(), 120000); };
  bg.addEventListener('pointerdown', stay);
  stay();
  let view = null;
  let day = null;
  let now = null;
  let list = null;
  let skip = {};
  let asked = 0;

  function draw() {
    const when = meal === 'dinner' ? DAY_WORD(day) : `${day.n === 0 ? 'Today' : DAY_WORD(day)} · ${MEAL[meal]}`;
    const need = now.need || [];
    box.innerHTML = `
      <div class="ms-top">${now.e && !food ? plateArt(now.e, 104) : ''}
        <div class="w"><div class="ms-day">${esc(when)}</div>
          <div class="ms-name">${esc(food ? `Meals with ${foodName(food)}` : now.e ? now.e.t : 'Nothing planned')}</div>
          ${now.e && !food ? `<div class="ms-need${need.length ? '' : ' ok'}">${esc(need.length ? `${needText(need)}: ${listed(need.map((x) => x.k), 5)}` : needText(now.need))}</div>` : ''}</div>
        <a class="x-btn soft" href="#/plan" data-week>Full week</a><button class="x-btn ink" data-shut>Close</button></div>
      ${now.e && !food ? `<div class="ms-row">
        <a class="x-btn go" href="#/recipe/${encodeURIComponent(now.id)}">Cook</a>
        ${meal === 'dinner' ? '<button class="x-btn soft" data-skip>Move to next day</button>' : ''}
        ${need.length ? '<button class="x-btn soft" data-have>Already have ingredients</button>' : ''}
        <a class="x-btn soft" href="#/dish/${encodeURIComponent(now.id)}">Recipe</a></div>` : ''}
      <div class="ms-h">${now.e && !food ? 'Change meal' : 'Choose a meal'}</div>
      <div class="ms-cards">${!list ? '<div class="ms-wait">Finding meals…</div>' : list.length ? list.map((x, i) => `
        <button class="ms-card" data-pick="${i}">${plateArt(x.e, 168)}<b>${esc(x.e.t)}</b><i>${x.e.m ? esc(fmtMinutes(x.e.m)) : ''}</i>
          <span class="${x.missing.length ? '' : 'free'}">${esc(x.trade ? `Swap with ${DAY_WORD(view.days.find((d) => d.key === x.trade))}` : x.missing.length ? `Buy ${listed(x.missing, 2)}` : 'Have all ingredients')}</span></button>`).join('')
        : `<div class="ms-wait">${Object.keys(skip).length ? 'No more meals' : food ? `No meals with ${esc(foodName(food))}` : 'No meals match your food settings'}</div>`}</div>
      <div class="ms-row"><button class="x-btn soft" data-more${list && list.length ? '' : ' disabled'}>Show more</button><button class="x-btn soft" data-all>All recipes</button></div>`;
  }
  async function look() {
    list = null;
    draw();
    const n = ++asked;
    const got = await picks(key, meal, { food, skip });
    if (n !== asked || !bg.isConnected) return;
    list = got;
    draw();
  }
  async function load() {
    view = await planView();
    day = view.days.find((d) => d.key === key);
    if (!bg.isConnected || !day) { bg.remove(); return; }
    now = day[meal];
    await look();
  }
  const fail = (e) => { console.error(e); if (bg.isConnected) box.innerHTML = '<div class="ms-wait">Something went wrong.<br><br><button class="x-btn ink" data-shut>Close</button></div>'; };
  let busy = false;
  async function change(text, fn) {
    if (busy) return;
    busy = true;
    const undo = await act(fn);
    clearTimeout(left);
    bg.remove();
    if (host.isConnected) sayUndo(host, text, undo);
  }
  bg.addEventListener('click', (e) => {
    const t = (sel) => e.target.closest(sel);
    let x;
    if (e.target === bg || t('[data-shut]') || t('[data-week]')) { clearTimeout(left); bg.remove(); return; }
    if (t('[data-more]')) { list.forEach((y) => { skip[y.id] = 1; }); look().catch(fail); return; }
    if (t('[data-all]')) {
      try { sessionStorage.setItem(ADD_DAY_KEY, `${key}|${meal}|${Date.now()}`); } catch (er) { }
      location.hash = '#/recipes';
      return;
    }
    if (t('[data-skip]')) { change('Moved to the next day', () => notCooking(key)).catch(fail); return; }
    if (t('[data-have]')) { change('Ingredients added', () => haveMeal(key, meal, now.id)).catch(fail); return; }
    if ((x = t('[data-pick]')) && list) {
      const p = list[+x.dataset.pick];
      change(`${meal === 'dinner' ? DAY_WORD(day) : MEAL[meal]}: ${short(p.e.t)}`, () => useMeal(key, meal, p)).catch(fail);
    }
  });
  load().catch(fail);
}

let sayTimer = 0;
export function sayUndo(host, text, undo) {
  clearTimeout(sayTimer);
  [].forEach.call(document.querySelectorAll('.ms-say'), (n) => n.remove());
  const p = document.createElement('div');
  p.className = 'ms-say';
  p.setAttribute('data-awake', '');
  p.style.cssText = 'position:absolute;left:50%;bottom:var(--say,26px);transform:translateX(-50%);z-index:40;display:flex;align-items:center;gap:12px;max-width:1160px;min-height:72px;padding:8px 8px 8px 28px;'
    + 'border-radius:999px;background:#23323A;color:#FFFFFF;font:500 19px Inter,system-ui,sans-serif;white-space:nowrap;box-shadow:0 10px 24px rgba(0,0,0,.4),inset 0 0 0 2px #FFB86B';
  p.innerHTML = `<span>${esc(text)}</span>${undo ? '<button class="x-btn sm white" data-undo>Undo</button>' : ''}`;
  p.addEventListener('click', (e) => {
    if (e.target.closest('[data-undo]')) { p.remove(); undo(); }
  });
  host.appendChild(p);
  sayTimer = setTimeout(() => p.remove(), undo ? 10000 : 4000);
}
// Said by the next screen, when the tap that caused it left this one
let waiting = null;
export const sayNext = (text, undo, key = '') => { waiting = { text, undo, key, at: Date.now() }; };
// The day it was about, if any
export const savedDay = () => (waiting && Date.now() - waiting.at < 8000 ? waiting.key : '');
export function saySaved(host) {
  if (waiting && Date.now() - waiting.at < 8000) sayUndo(host, waiting.text, waiting.undo);
  waiting = null;
}
