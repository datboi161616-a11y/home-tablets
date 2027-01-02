import { onKitchenChanged, kitchenStock, inKitchen, setInKitchen, fixFood, setMark, act, itemKey } from '../services/meal-plan.js';
import { planView, needText, toBuy, leftToPay, boughtAll, foodName, setup, needsWeek, fillWeek, dislike, clearMeals, SHOWN } from '../services/meals.js';
import { kindOf, kindName, sortOf } from '../services/budget-plan.js';
import { fmtMinutes } from '../services/recipe-data.js';
import { GROCERY_WORDS } from '../services/grocery-words.js';
import { esc, plateArt } from './kitchen-ui.js';
import { topBar } from './ui.js';
import { openMealSheet, sayUndo, saySaved, savedDay } from './meal-sheet.js';
import { openKeyboard, keyboardStyle } from './keyboard.js';

let off, hourTimer, kb = null;
const INK = '#23323A', CREAM = '#FFF8EE', AMBER = '#FFB86B', RUST = '#C2652D';
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const dayWord = (d) => (d.n === 0 ? 'Today' : d.n === 1 ? 'Tomorrow' : `${d.date.toLocaleDateString('en-US', { weekday: 'short' })} ${d.date.getDate()}`);
const lasts = (x) => (x.frozen ? 'Frozen' : x.left < 0 ? 'Expired' : x.left === 0 ? 'Expires today' : x.left === 1 ? 'Expires tomorrow' : x.left < 60 ? `Expires in ${x.left} days` : `Expires in ${Math.round(x.left / 30)} months`);
const tone = (x) => (x.frozen ? 'cold' : x.left <= 0 ? 'bad' : x.left <= 2 ? 'soon' : '');
// What there is not to like about a meal: the pork chops, the mashed potatoes, the green beans
const badParts = (e) => (e.sides ? [sortOf(e)].concat(e.sides) : [kindOf(e.t)].filter(Boolean));

const STYLE = `<style>
  .ml{position:absolute;left:0;top:0;width:100%;height:100%;overflow:hidden;color:#FFFFFF;font-family:Inter,system-ui,sans-serif;
    background:radial-gradient(ellipse at 70% 20%,#2E5A6B 0%,#183846 45%,#0E222C 100%)}
  .ml-wrap{position:relative;height:100%;box-sizing:border-box;padding:28px 40px 32px;display:flex;flex-direction:column;gap:18px}
  .ml .x-btn.amber{background:${AMBER};color:${INK}}
  .ml .x-btn.go{background:${RUST};color:#FFFFFF}
  .ml .x-btn.soft{background:#F1E4CF;color:${INK}}
  .ml-card{background:${CREAM};color:${INK};border-radius:28px;box-sizing:border-box;min-width:0}
  .ml-eye{font:700 15px Inter,sans-serif;letter-spacing:1px;text-transform:uppercase;color:#B5532F}
  .ml-days{flex:none;height:112px;display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:10px}
  .ml-day{border:0;border-radius:20px;background:rgba(255,248,238,.14);color:#FFFFFF;padding:10px 4px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;cursor:pointer;min-width:0;font:600 18px Inter,sans-serif}
  .ml-day.on{background:${CREAM};color:${INK}}
  .ml-day span{display:flex;gap:4px;height:42px}
  .ml-day i{width:40px;height:40px;border-radius:50%;box-sizing:border-box;border:2px dashed currentColor;opacity:.3}
  .ml-main{flex:1;min-height:0;display:flex;gap:16px}
  .ml-meal{position:relative;flex:1 1 0;padding:18px 20px;display:flex;flex-direction:column;align-items:center;text-align:center}
  .ml-meal.none{background:rgba(255,248,238,.14);color:#FFFFFF}
  .ml-meal.none .ml-eye{color:#FFD9B0}
  .ml-meal.none p{margin:auto 0;font:600 24px Outfit,sans-serif}
  .ml-x{position:absolute;right:10px;top:10px;width:56px;height:56px;border:0;border-radius:50%;background:#F1E4CF;color:${INK};font:600 22px Inter,sans-serif;cursor:pointer}
  .ml-pic{border:0;background:transparent;padding:0;margin:8px 0 8px;cursor:pointer;height:164px;flex:none}
  .ml-meal h2{margin:0;font:600 24px/1.16 Outfit,sans-serif;max-height:56px;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
  .ml-st{font:600 16px Inter,sans-serif;color:#8A4A12;margin-top:5px}
  .ml-st.ok{color:#1E6B3A}
  .ml-meal .bs{margin-top:auto;width:100%;display:flex;gap:8px}
  .ml-meal .bs .x-btn{flex:1 1 0;padding:0 4px;font-size:18px;min-height:60px}
  .ml-low{flex:none;height:92px;display:flex;gap:16px}
  .ml-low .ml-card{flex:1 1 0;padding:0 18px 0 24px;display:flex;align-items:center;gap:14px;border-radius:24px}
  .ml-low a:not(.x-btn){color:${INK};flex:1;min-width:0;min-height:72px;display:flex;flex-direction:column;justify-content:center}
  .ml-low b{font:600 21px/1.25 Inter,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .ml-l{flex:none;font:600 15px Inter,sans-serif;color:#1E6B3A}
  .ml-l.soon{color:#8A4A12}.ml-l.bad{color:#B3261E}.ml-l.cold{color:#2C6E8A}
  .ml-scroll{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding-bottom:90px}
  .ml-rows{display:flex;flex-direction:column;gap:10px}
  .ml-food{display:flex;align-items:center;width:100%;min-height:80px;box-sizing:border-box;border:0;border-radius:22px;background:${CREAM};color:${INK};padding:0 26px;font:600 24px Inter,sans-serif;text-align:left;cursor:pointer}
  .ml-food .ml-l{margin-left:auto;font-size:19px}
  .ml-pop{position:absolute;left:0;top:0;right:0;bottom:0;z-index:5;background:rgba(6,16,21,.6);display:flex;align-items:center;justify-content:center}
  .ml-pop>div{width:620px;box-sizing:border-box;background:${CREAM};color:${INK};border-radius:30px;padding:28px 30px}
  .ml-pop b{display:block;font:600 30px/1.2 Outfit,sans-serif}
  .ml-pop p{margin:6px 0 20px;font:500 18px Inter,sans-serif;color:#5B6B73}
  .ml-pop .bs{display:flex;flex-wrap:wrap;gap:10px}
  .ml-pop .x-btn{flex:1 1 40%;min-height:72px;padding:0}
  .ml-add{display:flex;flex-wrap:wrap;gap:10px}
  .ml-none{font-size:24px;color:#BFD6DE;margin:40px 0;text-align:center}
  .ml-type{position:absolute;left:50%;top:120px;margin-left:-320px;width:640px;box-sizing:border-box;z-index:6;background:${CREAM};color:${INK};border-radius:28px;padding:22px 26px;font:600 20px Inter,sans-serif}
  .ml-type div{margin-top:12px;min-height:64px;border-radius:999px;border:2px solid #D9C8AD;background:#FFFFFF;padding:0 24px;display:flex;align-items:center;font:500 22px Inter,sans-serif;box-sizing:border-box}
  .ml-wait{flex:1;display:flex;align-items:center;justify-content:center;font-size:20px;color:#BFD6DE}
  ${keyboardStyle({ panel: '#0E222C', key: CREAM, ink: INK, go: AMBER, goInk: INK })}
</style>`;
export function mount(el, { args = [] } = {}) {
  const foodPage = args[0] === 'food';
  el.innerHTML = `${STYLE}<div class="ml" data-root><div class="ml-wrap" data-wrap><div class="ml-wait">Loading…</div></div></div>`;
  const root = el.querySelector('[data-root]');
  const wrap = el.querySelector('[data-wrap]');
  let view = null;
  let stock = [];
  let filling = false;
  let mode = '';
  let pick = '';
  let day = -1;
  let busy = false;
  let clearing = false;
  let hate = '';
  root.style.setProperty('--say', '706px');

  function mealsHtml() {
    const now = view.days[day];
    const n = toBuy(view.list);
    const s = setup();
    const first = stock[0];
    const all = ['breakfast', 'lunch', 'dinner'];
    const card = (m) => {
      const x = now[m];
      if (!x.e) return `<div class="ml-card ml-meal none"><div class="ml-eye">${cap(m)}</div><p>${x.mark === 'leftovers' ? 'Leftovers' : x.mark === 'out' ? 'Not cooking' : filling ? 'Choosing…' : 'Nothing planned'}</p>
        <div class="bs"><button class="x-btn soft" data-meal="${m}">Add ${m}</button></div></div>`;
      return `<div class="ml-card ml-meal"><div class="ml-eye">${cap(m)}${x.e.m ? ` · ${esc(fmtMinutes(x.e.m))}` : ''}</div>
        ${x.cooked ? '' : `<button class="ml-x" data-remove="${m}" aria-label="Remove ${m}">✕</button>`}
        <button class="ml-pic" data-meal="${m}" aria-label="Change ${m}">${plateArt(x.e, 164)}</button>
        <h2>${esc(x.e.t)}</h2><div class="ml-st${x.need && x.need.length ? '' : ' ok'}">${esc(needText(x.need))}</div>
        <div class="bs"><a class="x-btn go" href="#/recipe/${encodeURIComponent(x.id)}">Cook</a><button class="x-btn soft" data-meal="${m}">Change</button><button class="x-btn soft" data-dislike="${m}">Don’t like</button></div></div>`;
    };
    const planned = view.days.some((d) => all.some((m) => d[m].id && !d[m].cooked));
    return `${topBar({ title: 'Meals', right: `${planned ? `<button class="x-btn glass" data-clear${clearing ? ' disabled' : ''}>${clearing ? 'Clearing…' : 'Clear meals'}</button>` : ''}<a href="#/budget" class="x-btn glass">Food settings</a>` })}
      <div class="ml-days">${view.days.slice(0, SHOWN).map((d, i) => `<button class="ml-day${i === day ? ' on' : ''}" data-day="${i}" aria-pressed="${i === day}">${esc(dayWord(d))}<span>${all.map((m) => (d[m].e ? plateArt(d[m].e, 42) : '<i></i>')).join('')}</span></button>`).join('')}</div>
      <div class="ml-main">${all.map(card).join('')}</div>
      <div class="ml-low">
        <div class="ml-card"><a href="${s.auto || n ? '#/shopping' : '#/budget'}"><div class="ml-eye">Shopping</div><b>${n ? `${n} item${n === 1 ? '' : 's'} · about $${Math.round(leftToPay(view.list))}${s.auto ? ` of $${s.budget}` : ''}` : 'Nothing to buy'}</b></a>
          ${n ? '<button class="x-btn amber" data-bought>Mark as bought</button>' : planned ? '' : '<a class="x-btn amber" href="#/budget">Pick meals</a>'}</div>
        <div class="ml-card"><a href="#/plan/food"><div class="ml-eye">Food</div><b>${first ? `${esc(cap(foodName(first.key)))} · <span class="ml-l ${tone(first)}" style="font-size:18px">${lasts(first)}</span>` : 'Empty'}</b></a>
          <a class="x-btn soft" href="#/plan/food">${first ? 'See food' : 'Add food'}</a></div>
      </div>${hate && now[hate].e ? `<div class="ml-pop" data-unpick><div role="dialog"><b>Don’t like</b><p>${esc(now[hate].e.t)}</p>
        <div class="bs">${badParts(now[hate].e).map((w, i) => `<button class="x-btn go" data-drop="${esc(w)}">${i || (now[hate].e.sides || []).length ? esc(cap(kindName(w))) : `All ${esc(kindName(w))}`}</button>`).join('')}<button class="x-btn soft" data-drop="">Just this one</button></div></div></div>` : ''}`;
  }
  const lately = () => stock.filter((x) => x.state !== 'ok' || (!x.frozen && x.left <= 3)).slice(0, 6);
  function foodHtml() {
    const chips = (list, attr) => `<div class="ml-add">${list.map((x) => `<button class="x-btn sm frost" ${attr}="${esc(x.key)}">${esc(cap(foodName(x.key)))}</button>`).join('')}</div>`;
    const byName = (a, b) => a.key.localeCompare(b.key);
    const page = mode === 'all' ? chips(stock.slice().sort(byName), 'data-food')
      : mode === 'add' ? `<button class="x-btn amber" data-type style="margin-bottom:16px">Type a food</button>${chips(inKitchen().filter((x) => !x.on), 'data-add')}`
        : lately().length ? `<div class="ml-rows">${lately().map((x) => `<button class="ml-food" data-food="${esc(x.key)}">${esc(cap(foodName(x.key)))}<span class="ml-l ${tone(x)}">${x.state === 'freeze' ? 'Freeze today' : lasts(x)}</span></button>`).join('')}</div>`
          : '<div class="ml-none">Nothing expiring soon</div>';
    const x = pick && stock.find((y) => y.key === pick);
    const btn = (fix, text, cls = 'soft') => `<button class="x-btn ${cls}" data-fix="${fix}" data-k="${esc(x.key)}">${text}</button>`;
    return `${topBar(mode ? { title: mode === 'all' ? 'All food' : 'Add food', back: 'history', backLabel: '← Food' }
      : { title: 'Expiring soon', back: '#/plan', backLabel: '← Meals', right: `${stock.length ? `<button class="x-btn glass" data-mode="all">All food</button>` : ''}<button class="x-btn amber" data-mode="add">+ Add</button>` })}
      <div class="ml-scroll">${page}</div>
      ${x ? `<div class="ml-pop" data-unpick><div role="dialog"><b>${esc(cap(foodName(x.key)))}</b><p>${lasts(x)} · bought ${new Date(x.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</p>
        <div class="bs">${btn('gone', 'Remove', 'go')}${btn('less', 'Used half')}${btn('more', 'Bought more')}${x.frozen || x.state !== 'freeze' ? '' : btn('froze', 'Mark frozen', 'amber')}</div></div></div>` : ''}`;
  }
  let shown = '';
  async function render() {
    const v = await planView();
    if (!el.isConnected) return;
    view = v;
    // Opens on the day just changed, else today, or tomorrow once it's evening and there's something on it
    if (day < 0) {
      day = v.days.slice(0, SHOWN).findIndex((d) => d.key === savedDay());
      if (day < 0) day = new Date().getHours() >= 20 && ['breakfast', 'lunch', 'dinner'].some((m) => v.days[1][m].id) ? 1 : 0;
    }
    stock = kitchenStock();
    const html = foodPage ? foodHtml() : mealsHtml();
    const plain = html.replace(/kph\d+/g, '');
    if (plain === shown) return;
    shown = plain;
    const was = (wrap.querySelector('.ml-scroll') || {}).scrollTop || 0;
    wrap.innerHTML = html;
    if (was) wrap.querySelector('.ml-scroll').scrollTop = was;
  }
  const pickMore = () => {
    if (filling || !needsWeek()) return;
    filling = true;
    render();
    fillWeek().then(() => { filling = false; if (el.isConnected) render(); });
  };
  const change = async (text, fn) => { const undo = await act(fn); if (el.isConnected) sayUndo(root, text, undo); };
  // The slower ones, one at a time: run() makes the change and hands back its undo
  const slow = async (text, run) => {
    if (busy) return;
    busy = true;
    // An older Undo would bring back what this takes away
    [].forEach.call(root.querySelectorAll('.ms-say'), (n) => n.remove());
    try { const undo = await run(); if (el.isConnected) sayUndo(root, text, undo); } finally { busy = false; }
  };
  function drop(m, kind) {
    const { key, id, e } = view.days[day][m];
    hate = '';
    filling = true;
    render();
    slow(kind ? `No more ${kindName(kind)}` : `Won’t suggest ${e.t.length > 30 ? `${e.t.slice(0, 29).trim()}…` : e.t} again`, () => dislike(key, m, id, kind))
      .catch((err) => console.error(err)).then(() => { filling = false; if (el.isConnected) render(); });
  }

  function typeFood() {
    const box = document.createElement('div');
    box.className = 'ml-type';
    box.innerHTML = 'Add food<div data-typed></div>';
    root.appendChild(box);
    kb = openKeyboard(root, {
      go: 'Add', max: 30, slots: 4,
      suggest: (t) => { const q = t.trim().toLowerCase(); return q ? GROCERY_WORDS.filter((w) => w.toLowerCase().indexOf(q) === 0).slice(0, 4) : []; },
      onChange: (t) => { box.querySelector('[data-typed]').textContent = t; },
      onGo: (pick, k) => {
        const item = (pick || k.text).trim().toLowerCase();
        const key = item && itemKey({ item, u: '' });
        k.close();
        if (key) change(`${cap(foodName(key))} added`, () => setInKitchen(key, true));
      },
      onClose: () => { kb = null; box.remove(); },
    });
  }

  root.addEventListener('click', (e) => {
    const t = (sel) => e.target.closest(sel);
    let x;
    if (!view || t('.ms-bg') || t('.ms-say')) return;
    if ((x = t('[data-day]'))) { day = +x.dataset.day; render(); return; }
    if (busy) return;
    if ((x = t('[data-meal]'))) openMealSheet(root, { key: view.days[day].key, meal: x.dataset.meal });
    else if ((x = t('[data-remove]'))) { const m = x.dataset.remove; change(`${cap(m)} removed`, () => setMark(view.days[day].key, m, 'none')); }
    else if ((x = t('[data-dislike]'))) {
      const m = x.dataset.dislike;
      const { e: meal } = view.days[day][m];
      const parts = badParts(meal);
      if (!parts.length || (parts.length === 1 && meal.name && parts[0] === meal.name.toLowerCase())) drop(m, parts[0] || ''); else { hate = m; render(); }
    } else if ((x = t('[data-drop]'))) drop(hate, x.dataset.drop);
    else if (t('[data-clear]')) {
      clearing = true;
      render();
      slow('Meals cleared', clearMeals).catch((err) => console.error(err)).then(() => { clearing = false; if (el.isConnected) render(); });
    }
    else if (t('[data-bought]')) change('Marked as bought', boughtAll);
    else if ((x = t('[data-fix]'))) {
      const { k, fix } = x.dataset;
      pick = '';
      const name = foodName(k);
      change({ gone: `${cap(name)} removed`, less: `${cap(name)}: half left`, more: `${cap(name)} added`, froze: `${cap(name)} frozen` }[fix], () => fixFood(k, fix));
    } else if ((x = t('[data-add]'))) change(`${cap(foodName(x.dataset.add))} added`, () => setInKitchen(x.dataset.add, true));
    else if (t('[data-type]') && !kb) typeFood();
    else if (t('[data-back]')) { mode = ''; render(); }
    else if ((x = t('[data-mode]'))) { mode = x.dataset.mode; render(); }
    else if ((x = t('[data-food]'))) { pick = x.dataset.food; render(); }
    else if (e.target.matches('[data-unpick]')) { pick = ''; hate = ''; render(); }
  });
  off = onKitchenChanged(() => { if (el.isConnected) render(); });
  hourTimer = setInterval(() => { render(); pickMore(); }, 600000);
  render().then(() => { if (el.isConnected) { saySaved(root); pickMore(); } }).catch((err) => {
    console.error(err);
    if (el.isConnected) wrap.innerHTML = `${topBar({ title: 'Meals' })}<div class="ml-wait">Couldn’t open your meals. Try again.</div>`;
  });
}

export function unmount() {
  off?.();
  clearInterval(hourTimer);
  if (kb) kb.close();
  kb = null;
}
