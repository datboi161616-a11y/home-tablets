import { getSetup, saveSetup, OUT_CHIPS, DISH_CHIPS } from '../services/budget-plan.js';
import { newMeals } from '../services/meals.js';
import { DIETS, flipDiet } from '../services/diets.js';
import { GROCERY_WORDS } from '../services/grocery-words.js';
import { esc } from './kitchen-ui.js';
import { openKeyboard, keyboardStyle } from './keyboard.js';
import { sayNext } from './meal-sheet.js';
import { topBar, people } from './ui.js';
import { chip, chipShowsOn } from '../services/timers.js';

let kbClose = null;

const MEAL_NAMES = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner' };
const whole = (x) => `$${Math.round(x)}`;
const chipRoom = () => (chipShowsOn('budget') && chip && chip.offsetWidth ? chip.offsetWidth + 8 : 0);

const STYLE = `
  <style>
    .bd{position:absolute;left:0;top:0;width:100%;height:100%;overflow:hidden;font-family:Inter,system-ui,sans-serif}
    .bd{color:#FFF4EA;background:radial-gradient(ellipse 1000px 620px at 22% -6%,#5B3320 0%,#2C1B14 52%,#1A110D 100%)}
    .bd-wrap{position:relative;height:100%;padding:28px 40px 20px;display:flex;flex-direction:column;gap:16px}
    .bd-cards{display:flex;gap:20px;flex:1 1 0;min-height:0}
    .bd-card{background:#FFF4EA;color:#3A1D10;border-radius:32px;padding:22px 30px;display:flex;flex-direction:column;min-width:0;min-height:0;overflow:hidden}
    .bd-l{font:700 15px Inter,sans-serif;letter-spacing:2px;color:#9A4A22;text-transform:uppercase;flex:none;display:flex;align-items:center}
    .bd-l.gap{margin-top:18px}
    .bd-l small{margin-left:auto;letter-spacing:0;text-transform:none;font:600 15px Inter,sans-serif;color:#9A7A66}
    .bd-sq{width:72px;height:72px;border-radius:20px;border:0;background:#F4DCCB;color:#5A2412;font:600 38px Inter,sans-serif;flex:none;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0}
    .bd-big{flex:1;text-align:center;font:700 60px/1 Outfit,sans-serif;color:#3A1D10}
    .bd-row{display:flex;gap:10px;margin-top:10px;flex:none}
    .bd-rules{flex-wrap:wrap}
    .bd-diet{flex:1 1 40%;min-height:64px;border-radius:18px;border:0;background:#F4DCCB;color:#5A2412;font:600 20px Inter,sans-serif;white-space:nowrap;cursor:pointer;padding:0 6px}
    .bd-diet.on{background:#5A2412;color:#FFF4EA}
    .bd-tabs{display:flex;align-items:center;gap:10px;flex:none;margin-top:-6px}
    .bd-tabs .bd-l{margin-right:auto}
    .bd-tabs .bd-diet{flex:none;width:130px;min-height:56px}
    .bd-foods{flex:1;min-height:0;margin-top:10px;display:grid;grid-template-columns:repeat(7,minmax(0,1fr));grid-auto-rows:minmax(56px,1fr);gap:6px;overflow-y:auto;-webkit-overflow-scrolling:touch}
    .bd-foods button{border:0;border-radius:16px;background:#F4DCCB;color:#5A2412;font:600 15px/1.15 Inter,sans-serif;padding:0 3px;cursor:pointer}
    .bd-foods .on{background:#5A2412;color:#FFD9C2}
    .bd-foods .on span{text-decoration:line-through}
    .bd-foods .add{background:transparent;box-shadow:inset 0 0 0 2px #D9B89E}
    .bd-foot{display:flex;align-items:center;gap:20px;flex:none;min-height:88px}
    .bd-sum{flex:1;min-width:0}
    .bd-sum b{display:block;font:600 22px Inter,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .bd-sum span{display:block;font:500 17px Inter,sans-serif;color:#D9C3B0;margin-top:4px}
    .bd-sum span.warn{color:#FFC9A8;font-weight:600}
    .bd-find{width:440px;min-height:84px;border-radius:24px;border:0;background:#FFD696;color:#3A1D10;font:700 28px Outfit,sans-serif;cursor:pointer;flex:none;position:relative;overflow:hidden}
    .bd-find[disabled]{opacity:.7;cursor:default}
    .bd-find .run{position:absolute;left:0;bottom:0;height:6px;width:30%;background:#B5532F;border-radius:3px;animation:bd-run 1.4s ease-in-out infinite}
    @keyframes bd-run{0%{transform:translate3d(-100%,0,0)}100%{transform:translate3d(340%,0,0)}}
    .bd-bg{position:absolute;left:0;top:0;right:0;bottom:0;z-index:5;background:rgba(6,16,21,.55);display:flex;align-items:flex-end}
    .bd-type{position:absolute;left:50%;top:166px;transform:translateX(-50%);width:640px;z-index:6;background:#FFF4EA;color:#3A1D10;border-radius:28px;padding:18px 24px 22px}
    .bd-type .hd{display:flex;align-items:center;justify-content:space-between;font:600 20px Inter,sans-serif}
    .bd-type .hd button{border:0;background:transparent;color:#7A5646;font:600 18px Inter,sans-serif;min-height:56px;padding:0 8px;cursor:pointer}
    .bd-box{margin-top:10px;min-height:64px;border-radius:999px;border:2px solid #E2C2A6;background:#FFFFFF;padding:0 24px;display:flex;align-items:center;font:500 22px Inter,sans-serif}
    .bd-box .car{display:inline-block;width:3px;height:28px;margin-left:2px;background:#9A4A22;border-radius:2px}
    @media (prefers-reduced-motion: reduce){.bd-find .run{animation:none}}
    ${keyboardStyle({ panel: '#1A110D', key: '#FFF4EA', ink: '#3A1D10', go: '#FFD696', goInk: '#3A1D10', space: '#7A5646',
    sug: 'rgba(255,244,234,.14)', sugInk: '#FFF4EA', fn: 'rgba(255,244,234,.16)', fnInk: '#FFF4EA', line: 'rgba(255,244,234,.3)' })}
  </style>`;

// What the tablet goes by when it picks meals. Everything saves as it's tapped.
export function mount(el) {
  const who = people().map((p) => p.name);
  const setup = Object.assign(getSetup(who.length), { more: [], addedMore: [] });
  let ruled = !!setup.auto || !!setup.ruled || setup.diet.length > 0;
  let typing = false;
  let tab = 'foods';
  let busy = false;
  let note = '';
  el.innerHTML = `${STYLE}<div class="bd" data-root></div>`;
  const root = el.querySelector('[data-root]');
  const save = () => saveSetup(setup);

  const known = OUT_CHIPS.concat(DISH_CHIPS);
  const foods = () => OUT_CHIPS.concat(setup.addedOut.concat(setup.out.filter((w) => setup.addedOut.indexOf(w) < 0)).filter((w) => !known.some((c) => c[0] === w)).map((w) => [w, w.charAt(0).toUpperCase() + w.slice(1)]));
  function setupHtml() {
    const ready = ruled && setup.meals.length;
    const warn = !setup.meals.length ? 'Pick a meal' : !ruled ? 'Pick a food rule' : note;
    return `
      <div class="bd-wrap">
        ${topBar({ title: 'Food settings', back: '#/plan', backLabel: '← Meals', tone: 'dark' })}
        <div class="bd-cards">
          <div class="bd-card" style="flex:0 0 420px;padding:22px 24px">
            <div class="bd-l">Food rules</div>
            <div class="bd-row bd-rules">${DIETS.map(([id, name]) => {
              const on = setup.diet.indexOf(id) >= 0;
              return `<button class="bd-diet${on ? ' on' : ''}" data-diet="${id}" aria-pressed="${on}">${on ? '✓ ' : ''}${name}</button>`;
            }).join('')}<button class="bd-diet${ruled && !setup.diet.length ? ' on' : ''}" data-norules aria-pressed="${ruled && !setup.diet.length}">${ruled && !setup.diet.length ? '✓ ' : ''}No rules</button></div>
            <div class="bd-l gap">Budget a week</div>
            <div style="display:flex;align-items:center;margin-top:8px">
              <button class="bd-sq" data-budget="-5" aria-label="$5 less">−</button><div class="bd-big">${whole(setup.budget)}</div><button class="bd-sq" data-budget="5" aria-label="$5 more">+</button></div>
            <div class="bd-l gap">Meals to plan</div>
            <div class="bd-row">${['breakfast', 'lunch', 'dinner'].map((m) => {
              const on = setup.meals.indexOf(m) >= 0;
              return `<button class="bd-diet${on ? ' on' : ''}" style="flex:1 1 0;font-size:18px" data-meal="${m}" aria-pressed="${on}">${MEAL_NAMES[m]}</button>`;
            }).join('')}</div>
            <div class="bd-l gap">People</div>
            <div class="bd-row" style="align-items:center"><button class="bd-sq" data-serves="-1" aria-label="Fewer people">−</button><div class="bd-big">${setup.serves}</div><button class="bd-sq" data-serves="1" aria-label="More people">+</button></div>
          </div>
          <div class="bd-card" style="flex:1 1 0;padding:22px 24px">
            <div class="bd-tabs"><div class="bd-l">Dislikes</div>${[['foods', 'Foods'], ['dishes', 'Meals']].map(([id, name]) => `<button class="bd-diet${tab === id ? ' on' : ''}" data-tab="${id}" aria-pressed="${tab === id}">${name}</button>`).join('')}</div>
            <div class="bd-foods">${(tab === 'foods' ? foods() : DISH_CHIPS).map(([id, name]) => {
              const on = setup.out.indexOf(id) >= 0;
              return `<button class="${on ? 'on' : ''}" data-food="${esc(id)}" aria-pressed="${on}"><span>${esc(name)}</span></button>`;
            }).join('')}<button class="add" data-type>+ Other</button></div>
          </div>
        </div>
        <div class="bd-foot">
          <div class="bd-sum"${chipRoom() ? ` style="padding-left:${chipRoom()}px"` : ''}><span class="warn">${esc(busy ? '' : warn)}</span></div>
          <button class="bd-find" data-find${!ready || busy ? ' disabled' : ''}>${busy ? 'Picking meals…<span class="run"></span>' : setup.auto ? 'Pick new meals' : 'Pick meals'}</button>
        </div>
      </div>`;
  }
  function typeSheet() {
    return `<div class="bd-bg" data-typebg style="align-items:flex-start"></div><div class="bd-type">
      <div class="hd"><button data-typecancel>Cancel</button><span>Add a dislike</span><span style="width:70px"></span></div>
      <div class="bd-box"><span></span><span class="car"></span></div>
    </div>`;
  }

  function render() {
    const scroll = (root.querySelector('.bd-foods') || {}).scrollTop || 0;
    root.innerHTML = setupHtml() + (typing ? typeSheet() : '');
    root.querySelector('.bd-foods').scrollTop = scroll;
    if (typing) openTyping();
  }
  function openTyping() {
    const pool = foods().concat(DISH_CHIPS).map((c) => c[1].toLowerCase()).concat(GROCERY_WORDS.map((w) => w.toLowerCase()));
    const kb = openKeyboard(root, {
      go: 'Add', max: 30, slots: 3,
      suggest: (tx) => {
        const q = tx.trim().toLowerCase();
        return !q ? [] : pool.filter((w, i, a) => a.indexOf(w) === i && w.indexOf(q) === 0).slice(0, 3).map((w) => w.charAt(0).toUpperCase() + w.slice(1));
      },
      onChange: (tx) => { const b = root.querySelector('.bd-box span'); if (b) b.textContent = tx; },
      onGo: (pick, k) => {
        const said = (pick || k.text).trim().toLowerCase();
        const w = said.replace(/[^a-z' -]/g, '').slice(0, 30);
        if (w) {
          const hit = foods().concat(DISH_CHIPS).find((c) => c[1].toLowerCase() === said || c[0] === w);
          const id = hit ? hit[0] : w;
          tab = DISH_CHIPS.some((c) => c[0] === id) ? 'dishes' : 'foods';
          if (setup.out.indexOf(id) < 0) setup.out.push(id);
          if (!hit && setup.addedOut.indexOf(id) < 0) setup.addedOut.push(id);
          save();
        }
        k.close();
      },
      onClose: () => { kbClose = null; typing = false; if (el.isConnected) render(); },
    });
    kbClose = () => { kbClose = null; kb.close(); };
  }

  async function find() {
    if (busy) return;
    const first = !setup.auto;
    busy = true;
    note = '';
    setup.auto = true;
    save();
    render();
    const undo = await newMeals().catch(() => null);
    busy = false;
    // Undoing the first pick turns the picking off too, or it would pick again at once
    if (undo) sayNext('New meals', !first ? undo : () => { const s = getSetup(who.length); delete s.auto; saveSetup(s); undo(); });
    if (!el.isConnected) return;
    if (undo) { location.hash = '#/plan'; return; }
    note = first ? 'No matches. Remove a dislike.' : 'No other meals found';
    render();
  }

  root.addEventListener('click', (e) => {
    const t = (sel) => e.target.closest(sel);
    let x;
    if (busy) return;
    if (typing) {
      if (t('[data-typecancel]') || t('[data-typebg]')) kbClose();
      return;
    }
    if ((x = t('[data-food]'))) {
      const id = x.dataset.food;
      setup.out = setup.out.indexOf(id) >= 0 ? setup.out.filter((y) => y !== id) : setup.out.concat(id);
    } else if ((x = t('[data-budget]'))) setup.budget = Math.max(10, Math.min(1000, setup.budget + Number(x.dataset.budget)));
    else if ((x = t('[data-diet]'))) { setup.diet = flipDiet(setup.diet, x.dataset.diet); ruled = !!setup.auto || !!setup.ruled || setup.diet.length > 0; }
    else if (t('[data-norules]')) { setup.diet = []; ruled = true; }
    else if ((x = t('[data-serves]'))) setup.serves = Math.max(1, Math.min(12, setup.serves + Number(x.dataset.serves)));
    else if ((x = t('[data-meal]'))) {
      const m = x.dataset.meal;
      setup.meals = ['breakfast', 'lunch', 'dinner'].filter((y) => (y === m ? setup.meals.indexOf(y) < 0 : setup.meals.indexOf(y) >= 0));
    } else if ((x = t('[data-tab]'))) tab = x.dataset.tab;
    else if (t('[data-type]')) typing = true;
    else if (t('[data-find]')) { find(); return; } else return;
    note = '';
    save();
    render();
  });
  root.addEventListener('mousedown', (e) => { if (e.target.closest('.bd-type')) e.preventDefault(); });
  render();
}

export function unmount() {
  if (kbClose) kbClose();
  kbClose = null;
}
