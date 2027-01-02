import { display } from './services/display.js';

if (typeof AbortSignal !== 'undefined' && !AbortSignal.timeout) {
  AbortSignal.timeout = (ms) => {
    const ctl = new AbortController();
    setTimeout(() => ctl.abort(), ms);
    return ctl.signal;
  };
}

(() => {
  if (typeof Intl === 'undefined' || !Intl.DateTimeFormat) return;
  const kept = new Map();
  const DATE = ['weekday', 'year', 'month', 'day'];
  const TIME = ['hour', 'minute', 'second', 'dayPeriod', 'fractionalSecondDigits'];
  const has = (o, fields) => fields.some((k) => o[k] !== undefined);
  function formatter(kind, locales, options) {
    if (locales !== undefined && typeof locales !== 'string') return null;
    if (options !== undefined && (options === null || typeof options !== 'object')) return null;
    const clock24 = display().clock24;
    const key = `${kind}|${locales || ''}|${clock24 ? 24 : 12}|${JSON.stringify(options || {})}`;
    let f = kept.get(key);
    if (!f) {
      const o = Object.assign({}, options);
      if (o.dateStyle === undefined && o.timeStyle === undefined) {
        const all = { year: 'numeric', month: 'numeric', day: 'numeric' };
        const clock = { hour: 'numeric', minute: 'numeric', second: 'numeric' };
        if (kind === 'date' && !has(o, DATE)) Object.assign(o, all);
        if (kind === 'time' && !has(o, TIME)) Object.assign(o, clock);
        if (kind === 'any' && !has(o, DATE) && !has(o, TIME)) Object.assign(o, all, clock);
      }
      if (clock24 && o.hour12 === undefined && o.hourCycle === undefined && (o.hour !== undefined || o.timeStyle !== undefined)) {
        o.hourCycle = 'h23';
        if (o.hour !== undefined && o.minute === undefined) o.minute = '2-digit';
      }
      f = new Intl.DateTimeFormat(locales, o);
      kept.set(key, f);
    }
    return f;
  }
  [['toLocaleDateString', 'date'], ['toLocaleTimeString', 'time'], ['toLocaleString', 'any']].forEach(([name, kind]) => {
    const builtIn = Date.prototype[name];
    Date.prototype[name] = function (locales, options) {
      let f = null;
      try { f = formatter(kind, locales, options); } catch (e) { f = null; }
      return f && !isNaN(this) ? f.format(this) : builtIn.call(this, locales, options);
    };
  });
})();

function flexGapSupported() {
  const d = document.createElement('div');
  d.style.cssText = 'display:flex;flex-direction:column;row-gap:1px;position:absolute;visibility:hidden';
  d.appendChild(document.createElement('div'));
  d.appendChild(document.createElement('div'));
  document.body.appendChild(d);
  const ok = d.scrollHeight === 1;
  d.remove();
  return ok;
}

const rulesWithGap = new WeakMap();
const GAP = /(?:^|[{;\s])(?:row-|column-|grid-)?gap\s*:/;
function gapSelectors() {
  const list = [];
  for (const sheet of document.styleSheets) {
    let found = rulesWithGap.get(sheet);
    if (!found) {
      found = [];
      try {
        for (const rule of sheet.cssRules) {
          if (!rule.selectorText || !GAP.test(rule.cssText)) continue;
          try { document.querySelector(rule.selectorText); found.push(rule.selectorText); } catch (e) { }
        }
      } catch (e) { }
      rulesWithGap.set(sheet, found);
    }
    for (const s of found) list.push(s);
  }
  return list.concat('[style*="gap"]').join(',');
}

function gapCandidates(el, deep, selector, into) {
  try {
    if (el.matches(selector)) into.add(el);
    if (deep) el.querySelectorAll(selector).forEach((x) => into.add(x));
  } catch (e) { }
}

const CSS_NAME = { marginLeft: 'margin-left', marginRight: 'margin-right', marginTop: 'margin-top', marginBottom: 'margin-bottom' };
function marginPx(k, prop) {
  try {
    const v = k.computedStyleMap && k.computedStyleMap().get(CSS_NAME[prop]);
    if (v && v.unit === 'px') return v.value;
  } catch (e) { }
  return parseFloat(getComputedStyle(k)[prop]) || 0;
}

function shimFlexGap(targets) {
  const selector = gapSelectors();
  const containers = new Set();
  for (const [el, deep] of targets) if (el.isConnected) gapCandidates(el, deep, selector, containers);

  const todo = [];
  for (const el of containers) {
    const cs = getComputedStyle(el);
    if (cs.display !== 'flex' && cs.display !== 'inline-flex') continue;
    const col = cs.flexDirection.startsWith('column');
    const gap = parseFloat(col ? cs.rowGap : cs.columnGap) || 0;
    const wrapGap = cs.flexWrap !== 'nowrap' ? (parseFloat(col ? cs.columnGap : cs.rowGap) || 0) : 0;
    if (!gap && !wrapGap) continue;
    const rev = cs.flexDirection.endsWith('reverse');
    const main = col ? (rev ? 'marginBottom' : 'marginTop') : (rev ? 'marginRight' : 'marginLeft');
    const cross = col ? 'marginRight' : 'marginBottom';
    let i = 0;
    for (const k of el.children) {
      if (k.dataset.gapShim) { i++; continue; }
      const ks = getComputedStyle(k);
      if (ks.position === 'absolute' || ks.position === 'fixed' || ks.display === 'none') continue;
      const m = i > 0 && gap && k.style[main] !== 'auto' ? main : null;
      todo.push([k, m, m ? marginPx(k, main) + gap : 0, wrapGap ? cross : null, wrapGap ? marginPx(k, cross) + wrapGap : 0]);
      i++;
    }
  }
  for (const [k, main, mainPx, cross, crossPx] of todo) {
    k.dataset.gapShim = '1';
    if (main) k.style[main] = `${mainPx}px`;
    if (cross) k.style[cross] = `${crossPx}px`;
  }
}

let observer = null;
let onChanges = null;
export function flushCompat() {
  if (observer && onChanges) { const muts = observer.takeRecords(); if (muts.length) onChanges(muts); }
}

export function installCompat(screenEl) {
  if (flexGapSupported() && !window.__gapShim) return;
  document.documentElement.classList.add('no-flex-gap');
  onChanges = (muts) => {
    const targets = [];
    for (const m of muts) {
      if (m.type === 'attributes') {
        const t = m.target;
        if (t !== screenEl && !t.dataset.gapShim && t.parentElement) targets.push([t.parentElement, false]);
        continue;
      }
      for (const n of m.addedNodes) {
        if (n.nodeType !== 1) continue;
        targets.push([n, true]);
        if (m.target.nodeType === 1) targets.push([m.target, false]);
      }
    }
    if (targets.length) shimFlexGap(targets);
  };
  observer = new MutationObserver(onChanges);
  observer.observe(screenEl, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class', 'hidden'] });
  shimFlexGap([[screenEl, true]]);
}
