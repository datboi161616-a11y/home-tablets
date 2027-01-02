import { setRoute, chip } from '../services/timers.js';
import { esc } from './kitchen-ui.js';

let watch = null;
function chipMoves(up, panel) {
  if (watch) { watch.disconnect(); watch = null; }
  setRoute(location.hash.replace(/^#\/?/, '').split('/')[0] || 'home');
  window.dispatchEvent(new Event('timer-chip-changed'));
  if (!up || !chip) return;
  const top = () => {
    if (!panel.isConnected) { if (watch) { watch.disconnect(); watch = null; } return; }
    if (!chip.isConnected) return;
    if (chip.style.top !== '16px' || chip.style.left !== '50%') Object.assign(chip.style, { top: '16px', bottom: 'auto', left: '50%', right: 'auto', maxWidth: '440px' });
    const m = `${-Math.round(chip.offsetWidth / 2)}px`;
    if (chip.style.marginLeft !== m) chip.style.marginLeft = m;
  };
  top();
  if (typeof MutationObserver === 'function') {
    watch = new MutationObserver(top);
    watch.observe(chip, { attributes: true, attributeFilter: ['style'] });
  }
}

const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const NUMS = ['1234567890', '-/:;()$&@"', ".,?!'"];
const SYMS = ['[]{}#%^*+=', '_\\|~<>`€£×', ".,?!'"];

export function keyboardStyle({ panel = '#0E222C', key = '#FFF8EE', ink = '#23323A', fn = 'rgba(255,255,255,.16)', fnInk = '#FFFFFF',
  sug = 'rgba(255,255,255,.14)', sugInk = '#FFFFFF', go = '#FFB86B', goInk = '#23323A', space = '#5B6B73', line = 'rgba(255,255,255,.3)' } = {}) {
  return `
    .kb-panel{position:absolute;left:0;bottom:0;width:100%;z-index:7;background:${panel};box-shadow:0 -4px 14px rgba(0,0,0,.35);
      padding:14px 20px 16px;display:flex;flex-direction:column;gap:8px;animation:kb-up .18s ease-out both}
    .kb-sug{display:flex;gap:10px;height:76px;margin-bottom:4px}
    .kb-s{flex:1 1 0;min-width:0;border-radius:38px;border:0;background:${sug};color:${sugInk};font:600 20px/1.15 Inter,system-ui,sans-serif;
      padding:0 12px;overflow:hidden;cursor:pointer}
    .kb-s[hidden]{display:block;visibility:hidden}
    .kb-close{flex:none;width:150px;border-radius:999px;border:0;background:transparent;box-shadow:inset 0 0 0 2px ${line};color:${fnInk};
      font:600 21px Inter,system-ui,sans-serif;cursor:pointer}
    .kb-r{display:flex;gap:10px;justify-content:center}
    .kb-k{flex:none;width:114px;height:76px;border-radius:14px;border:0;background:${key};color:${ink};font:500 32px Inter,system-ui,sans-serif;
      cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0}
    .kb-panel.up .kb-k.l{text-transform:uppercase}
    .kb-k.fn{background:${fn};color:${fnInk};font-size:24px;font-weight:600}
    .kb-k.w2{width:238px}
    .kb-k.w15{width:160px}
    .kb-k.fn.on{background:${key};color:${ink}}
    .kb-k.fn.lock{box-shadow:inset 0 -6px 0 ${go}}
    .kb-k.sp{flex:1 1 0;width:auto;font-size:22px;color:${space}}
    .kb-k.go{width:300px;background:${go};color:${goInk};font-weight:700;font-size:28px}
    .kb-panel .num,.kb-panel .sym{display:none}
    .kb-panel.n .num,.kb-panel.s .sym{display:flex}
    .kb-panel.n .abc,.kb-panel.s .abc,.kb-panel.n .sy,.kb-panel.s .nm{display:none}
    @keyframes kb-up{0%{transform:translate3d(0,100%,0)}100%{transform:translate3d(0,0,0)}}
    @media (prefers-reduced-motion: reduce){.kb-panel{animation:none}}`;
}

const key = (c, letter) => `<button type="button" class="kb-k${letter ? ' l' : ''}" data-k="${esc(c)}">${esc(c)}</button>`;
const BACK = '<button type="button" class="kb-k fn w2" data-kback aria-label="Delete">⌫</button>';
const SHIFT = '<button type="button" class="kb-k fn w15" data-kshift aria-label="Capital">⇧</button>';
const OTHER = '<button type="button" class="kb-k fn w15" data-ksym><span class="nm">#+=</span><span class="sy">123</span></button>';
const signRows = (rows, cls) => rows.map((r, i) => `<div class="kb-r ${cls}">${i === 2 ? OTHER : ''}${r.split('').map((c) => key(c)).join('')}${i === 2 ? BACK : ''}</div>`).join('');

export function openKeyboard(host, opts = {}) {
  if (host.__kb) return host.__kb;
  const o = Object.assign({ go: 'Add', max: 60, slots: 6, text: '', suggest: () => [], onChange: () => {}, onGo: () => {}, onClose: () => {} }, opts);
  const panel = document.createElement('div');
  panel.className = 'kb-panel up';
  panel.setAttribute('data-kb', '');
  panel.innerHTML = `
    <div class="kb-sug">${Array.from({ length: o.slots }, () => '<button type="button" class="kb-s" data-s="" hidden></button>').join('')}
      <button type="button" class="kb-close" data-kclose>✕ Close</button></div>
    ${ROWS.map((r, i) => `<div class="kb-r abc">${i === 2 ? SHIFT : ''}${r.split('').map((c) => key(c, true)).join('')}${i === 2 ? BACK.replace('w2', 'w15') : ''}</div>`).join('')}
    ${signRows(NUMS, 'num')}
    ${signRows(SYMS, 'sym')}
    <div class="kb-r">
      <button type="button" class="kb-k fn w2" data-knum><span class="abc">123</span><span class="num sym">ABC</span></button>
      <button type="button" class="kb-k sp" data-k=" ">space</button>
      ${o.enter ? '<button type="button" class="kb-k fn w15" data-kenter style="font-size:21px">New line</button>' : ''}
      <button type="button" class="kb-k go" data-kgo>${esc(o.go)}</button>
    </div>`;
  let num = '';
  const setNum = (to) => { num = to; panel.classList.toggle('n', to === 'n'); panel.classList.toggle('s', to === 's'); };
  const caps = o.caps || 'auto';
  let shift = caps === 'lock' ? 2 : 0;
  let empty = false;
  let shiftAt = 0;
  const shiftKey = panel.querySelector('[data-kshift]');
  const kb = {
    el: panel,
    text: String(o.text || '').slice(0, o.max),
    open: true,
    set(t) { kb.text = String(t || '').slice(0, o.max); kb.refresh(); },
    refresh() {
      if (!kb.open) return;
      const now = !kb.text.trim();
      if ((caps === 'auto' || caps === 'words') && now && !empty && !shift) shift = 1;
      empty = now;
      panel.classList.toggle('up', shift > 0);
      shiftKey.classList.toggle('on', shift > 0);
      shiftKey.classList.toggle('lock', shift === 2);
      const list = o.suggest(kb.text) || [];
      const btns = panel.querySelectorAll('[data-s]');
      for (let i = 0; i < btns.length; i++) {
        const t = list[i] || '';
        if (btns[i].getAttribute('data-s') === t) continue;
        btns[i].setAttribute('data-s', t);
        btns[i].textContent = t;
        btns[i].hidden = !t;
      }
      o.onChange(kb.text);
    },
    close() {
      if (!kb.open) return;
      kb.open = false;
      stopHold();
      if (panel.parentNode) panel.parentNode.removeChild(panel);
      delete host.__kb;
      chipMoves(false);
      o.onClose(kb.text);
    },
  };
  panel.addEventListener('mousedown', (e) => e.preventDefault());
  panel.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t || !kb.open) return;
    const sug = t.getAttribute('data-s');
    if (t.dataset.k != null) {
      let c = t.dataset.k;
      if (c === ' ' && (!kb.text || /[ \n]$/.test(kb.text))) return;
      if (shift && /[a-z]/.test(c)) c = c.toUpperCase();
      if (o.pickWord && /^[,.;:!?)]$/.test(c) && / $/.test(kb.text)) kb.text = kb.text.slice(0, -1);
      if (c !== ' ' && shift === 1) shift = 0;
      if (kb.text.length < o.max) kb.text += c;
      if (c === ' ' && caps === 'words' && !shift) shift = 1;
      if (c === ' ' && num && o.page !== 'n') setNum('');
    } else if (t.hasAttribute('data-kshift')) {
      const quick = shift === 1 && Date.now() - shiftAt < 500;
      shift = quick ? 2 : shift ? 0 : 1;
      shiftAt = Date.now();
    } else if (t.hasAttribute('data-kback')) kb.text = kb.text.slice(0, -1);
    else if (t.hasAttribute('data-kenter')) {
      if (kb.text && !/\n\s*$/.test(kb.text) && kb.text.length < o.max) { kb.text = kb.text.replace(/ +$/, '') + '\n'; if (caps !== 'none' && !shift) shift = 1; }
      if (num) setNum('');
    }
    else if (t.hasAttribute('data-knum')) { setNum(num ? '' : 'n'); return; }
    else if (t.hasAttribute('data-ksym')) { setNum(num === 's' ? 'n' : 's'); return; }
    else if (sug && o.pickWord) {
      const base = kb.text.replace(/\S*$/, '');
      kb.text = `${/^°/.test(sug) ? base.replace(/ $/, '') : base}${sug} `.slice(0, o.max);
      if (shift === 1) shift = 0;
      if (num) setNum('');
    } else if (t.hasAttribute('data-kgo') || sug) {
      if (num) setNum('');
      o.onGo(sug || '', kb);
      if (!kb.open) return;
    } else if (t.hasAttribute('data-kclose')) { kb.close(); return; }
    kb.refresh();
  });
  let holdAt = 0;
  let holdEach = 0;
  const stopHold = () => { clearTimeout(holdAt); clearInterval(holdEach); };
  const startHold = (e) => {
    stopHold();
    if (!(e.target instanceof Element) || !e.target.closest('[data-kback]')) return;
    holdAt = setTimeout(() => {
      holdEach = setInterval(() => {
        if (!kb.open || !kb.text) { stopHold(); return; }
        kb.text = kb.text.slice(0, -1);
        kb.refresh();
      }, 90);
    }, 450);
  };
  panel.addEventListener('pointerdown', startHold);
  panel.addEventListener('pointerup', stopHold);
  panel.addEventListener('pointercancel', stopHold);
  panel.addEventListener('pointerleave', stopHold);
  if (o.page) setNum(o.page);
  host.appendChild(panel);
  host.__kb = kb;
  kb.refresh();
  chipMoves(true, panel);
  return kb;
}

export function keyFields(host, { room = null, look = {}, suggest = null } = {}) {
  if (!host.querySelector('style[data-kb-style]')) {
    const st = document.createElement('style');
    st.setAttribute('data-kb-style', '');
    st.textContent = `${keyboardStyle(look)}
    [data-kbf]{cursor:text;white-space:pre-wrap;word-wrap:break-word;overflow:hidden;-webkit-user-select:none;user-select:none}
    [data-kbf=text],[data-kbf=number]{display:flex;align-items:center;white-space:nowrap}
    [data-kbf=lines]{overflow-y:auto}
    [data-kbf]:empty::before{content:attr(data-ph);opacity:.55;font-weight:400}
    [data-kbf].kb-on::after{content:'';display:inline-block;width:2px;height:1.1em;margin-left:1px;vertical-align:-.15em;background:currentColor;flex:none}
    [data-kbf][disabled]{opacity:.5;cursor:default}`;
    host.appendChild(st);
  }
  let typing = null;
  let roomWas = null;
  const draw = (f) => {
    f.textContent = f.__v;
    if (f.getAttribute('data-kbf') === 'lines') f.scrollTop = f.scrollHeight;
  };
  const fire = (f, type) => f.dispatchEvent(new Event(type, { bubbles: true }));
  const shut = () => { if (host.__kb) host.__kb.close(); };
  function open(f) {
    if (f.hasAttribute('disabled')) return;
    if (typing === f && host.__kb) return;
    shut();
    const kind = f.getAttribute('data-kbf');
    typing = f;
    f.classList.add('kb-on');
    openKeyboard(host, {
      text: f.__v,
      max: +f.getAttribute('data-max') || (kind === 'lines' ? 2000 : 60),
      go: f.getAttribute('data-gokey') || 'Done',
      caps: f.getAttribute('data-caps') || (kind === 'number' ? 'none' : 'auto'),
      enter: kind === 'lines',
      page: kind === 'number' ? 'n' : '',
      suggest: suggest ? (t) => suggest(f, t) : () => [],
      pickWord: !!suggest,
      onChange: (t) => {
        const v = kind === 'number' ? t.replace(/\D/g, '') : t;
        if (v !== t && host.__kb) host.__kb.text = v;
        if (v === f.__v) return;
        f.__v = v;
        draw(f);
        fire(f, 'input');
      },
      onGo: (pick, kb) => {
        f.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        if (!f.isConnected || !f.hasAttribute('data-keep') || f.hasAttribute('disabled')) kb.close();
        else kb.set(f.__v);
      },
      onClose: () => {
        f.classList.remove('kb-on');
        if (room && roomWas != null) { room.style.paddingBottom = roomWas; roomWas = null; room.classList.remove('kb-typing'); }
        if (typing === f) typing = null;
        if (f.isConnected) fire(f, 'change');
      },
    });
    const panel = host.__kb && host.__kb.el;
    if (!panel) return;
    if (room && roomWas == null) { roomWas = room.style.paddingBottom; room.style.paddingBottom = `${panel.offsetHeight + 12}px`; room.classList.add('kb-typing'); }
    const over = f.getBoundingClientRect().bottom - panel.getBoundingClientRect().top + 12;
    if (over > 0) {
      for (let p = f.parentElement; p && p !== host; p = p.parentElement) {
        const oy = getComputedStyle(p).overflowY;
        if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight) { p.scrollTop += over; break; }
      }
    }
  }
  function wire(f) {
    if (f.__kbf) return;
    f.__kbf = true;
    f.__v = f.textContent;
    Object.defineProperty(f, 'value', { configurable: true, get: () => f.__v, set: (v) => { f.__v = String(v == null ? '' : v); draw(f); if (typing === f && host.__kb) host.__kb.text = f.__v; } });
    Object.defineProperty(f, 'disabled', { configurable: true, get: () => f.hasAttribute('disabled'), set: (d) => { if (d) { f.setAttribute('disabled', ''); if (typing === f) shut(); } else f.removeAttribute('disabled'); } });
    f.focus = () => open(f);
    f.blur = () => { if (typing === f) shut(); };
    f.setAttribute('role', 'textbox');
    draw(f);
  }
  const wireAll = () => host.querySelectorAll('[data-kbf]').forEach(wire);
  wireAll();
  const onTap = (e) => {
    const t = e.target instanceof Element ? e.target : null;
    if (!t) return;
    const f = t.closest('[data-kbf]');
    if (f && host.contains(f)) { wire(f); open(f); return; }
    if (host.__kb && !t.closest('[data-kb]')) shut();
  };
  host.addEventListener('click', onTap, true);
  const stop = () => { host.removeEventListener('click', onTap, true); shut(); };
  stop.rewire = wireAll;
  return stop;
}
