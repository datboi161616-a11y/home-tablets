import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PER_SCREEN = Number(process.env.TAPS || 14);

function routes() {
  if (process.env.ROUTES !== undefined) return process.env.ROUTES.split(',').filter(Boolean);
  const app = readFileSync(resolve(ROOT, 'js/app.js'), 'utf8');
  const keys = (map) => { const m = new RegExp(`const ${map} = \\{([\\s\\S]*?)\\};`).exec(app); return m ? [...m[1].matchAll(/(?:^|[\s,{])([a-z][a-z0-9]*)\s*:/gi)].map((k) => k[1]) : []; };
  return keys('FAMILY').concat(keys('BOTH')).filter((r) => !['welcome', 'viewscreen', 'camera', 'night', 'home'].includes(r));
}

const stuckIn = (where) => `(() => { const out = {};
  for (const el of document.querySelectorAll('${where} *')) {
    for (const pseudo of ['', '::before', '::after']) {
      const cs = getComputedStyle(el, pseudo || null);
      if (!cs.animationName || cs.animationName === 'none') continue;
      const names = cs.animationName.split(', '), counts = cs.animationIterationCount.split(', '), states = cs.animationPlayState.split(', ');
      names.forEach((n, i) => {
        if ((counts[i] || counts[0]) === 'infinite' || (states[i] || states[0]) !== 'paused') return;
        const cls = String(el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className).slice(0, 40);
        out[n] = cls + pseudo;
      });
    }
  }
  return out; })()`;
const STUCK = stuckIn('#screen');

const TOUR = `(() => { const tu = document.querySelector('#screen .tu'); if (!tu) return null;
  const box = document.getElementById('screen').getBoundingClientRect(), bad = [];
  const shows = (el) => { let o = 1; for (let e = el; e && e !== document.body; e = e.parentElement) o *= Number(getComputedStyle(e).opacity); return o > 0.99; };
  const name = (el) => '"' + el.textContent.trim().replace(/\\s+/g, ' ').slice(0, 24) + '"';
  const says = [...tu.querySelectorAll('button, .tu-eye, .tu-title, .tu-line, .tu-huge, .tu-big')].filter((e) => e.textContent.trim());
  if (!says.some((e) => e.tagName !== 'BUTTON')) bad.push('no words');
  for (const e of says) if (!shows(e)) bad.push(name(e) + ' does not show');
  const btns = [...tu.querySelectorAll('button')].map((b) => ({ b, r: b.getBoundingClientRect() }));
  for (const { b, r } of btns) {
    if (r.left < box.left - 1 || r.top < box.top - 1 || r.right > box.right + 1 || r.bottom > box.bottom + 1) bad.push(name(b) + ' is partly off the screen');
    const top = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
    if (!top || !b.contains(top)) bad.push(name(b) + ' is covered');
  }
  for (let i = 0; i < btns.length; i++) for (let j = i + 1; j < btns.length; j++) { const a = btns[i].r, z = btns[j].r;
    if (a.left < z.right - 1 && z.left < a.right - 1 && a.top < z.bottom - 1 && z.top < a.bottom - 1) bad.push(name(btns[i].b) + ' is on top of ' + name(btns[j].b)); }
  const head = tu.querySelector('.tu-title, .tu-huge, .tu-big');
  return { step: head ? head.textContent.trim().slice(0, 30) : '(no heading)', bad }; })()`;
const TOUR_ON = `(() => { const tu = document.querySelector('#screen .tu'); if (!tu) return null;
  const b = (!tu.querySelector('.tu-pick.on') && tu.querySelector('[data-tu=pick]')) || tu.querySelector('[data-tu=dish]') || tu.querySelector('[data-tu=next],[data-tu=done]');
  if (b) b.click(); return b ? b.dataset.tu : null; })()`;

export default async ({ ev, sleep, log, shot }) => {
  const found = {};
  const note = (where, stuck, after) => { for (const [anim, cls] of Object.entries(stuck || {})) found[`${where}: ${anim}`] = found[`${where}: ${anim}`] || `.${cls} (after ${after})`; };

  const unusable = [];
  const was = await ev(`localStorage.getItem('profile')`);
  for (const kind of ['family', 'tom', 'family, no Wi-Fi']) {
    await ev(`localStorage.removeItem('welcome.done.v1'), localStorage.setItem('profile', '${kind.split(',')[0]}'), location.hash = '#/welcome', location.reload(), 1`);
    await sleep(4000);
    if (kind.includes('no Wi-Fi')) await ev(`(window.TabletNative = { network: () => 'off', wifiSettings() {} }, 1)`);
    note(`${kind} welcome`, await ev(STUCK), 'opening it');
    await ev(`(() => { const b = document.querySelector('#screen [data-skip]'); if (b) b.click(); return 1; })()`);
    await sleep(1500);
    if (kind.includes('no Wi-Fi') && !(await ev(`!!document.querySelector('#screen .tu [data-tu=wifi]')`))) unusable.push(`${kind} tour: the Wi-Fi page did not open`);
    let steps = 0;
    for (; steps < 16; steps++) {
      let at = await ev(`(document.getElementById('screen').classList.add('x-still'), ${TOUR})`);
      if (!at) { await sleep(400); at = await ev(TOUR); }
      if (!at) break;
      if (process.env.TOUR_SHOTS) await shot(`tour-${kind}-${steps + 1}`);
      note(`${kind} tour, "${at.step}"`, await ev(kind === 'tom' ? stuckIn('#screen .tu') : STUCK), 'reaching it');
      for (const b of at.bad) unusable.push(`${kind} tour, "${at.step}": ${b}`);
      if (!(await ev(TOUR_ON))) { unusable.push(`${kind} tour, "${at.step}": no button to go on`); break; }
      await sleep(kind === 'tom' ? 2600 : 1800);
    }
    await ev('(delete window.TabletNative, 1)');
    if ((await ev(`localStorage.getItem('welcome.done.v1')`)) !== '1') unusable.push(`${kind} tour: never reached its last step (${steps} seen)`);
    if (steps < 3) unusable.push(`${kind} tour: only ${steps} step(s) appeared`);
    log(kind, 'tour', steps, 'steps');
  }
  await ev(`(${JSON.stringify(was)} === null ? localStorage.removeItem('profile') : localStorage.setItem('profile', ${JSON.stringify(was)}), localStorage.setItem('welcome.done.v1', '1'), localStorage.setItem('sports.asked.v1', '1'), location.hash = '#/home', location.reload(), 1)`);
  await sleep(4000);

  for (const r of routes()) {
    await ev(`location.hash = '#/${r}', 1`);
    await sleep(700);
    note(r, await ev(STUCK), 'opening it');
    for (let i = 0; i < PER_SCREEN; i++) {
      if (i > 0) { await ev(`location.hash = '#/home', 1`); await sleep(150); await ev(`location.hash = '#/${r}', 1`); await sleep(450); }
      const label = await ev(`(() => { const b = [...document.querySelectorAll('#screen button:not([disabled])')].filter((x) => x.offsetParent)[${i}];
        if (!b) return null;
        const l = b.getAttributeNames().filter((n) => n.startsWith('data-')).join(',') + ' "' + b.textContent.trim().replace(/\\s+/g, ' ').slice(0, 20) + '"';
        b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); b.click(); return l; })()`);
      if (!label) break;
      await sleep(450);
      note(r, await ev(STUCK), `tapping ${label}`);
    }
    log(r, 'done');
  }
  const stuck = Object.keys(found).length;
  if (stuck || unusable.length) throw new Error(`${stuck ? `Stuck half-way, so not showing (${stuck}):\n${Object.entries(found).map(([k, v]) => `  ${k}  ${v}`).join('\n')}\n` : ''}${unusable.length ? `The tour can't be used (${unusable.length}):\n  ${unusable.join('\n  ')}` : ''}`);
  return { stuck: 0, screens: routes().length };
};
