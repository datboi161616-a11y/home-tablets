// node tools/sim/site-drive.mjs http://localhost:5173/ tools/sim/tap-test.mjs
//
// Opening every screen (smoke.mjs) doesn't show whether tapping things works. On 12 December
// 2026 the keyboard, the "Add" sheets and the welcome tour all stopped appearing: the kitchen
// screens hold everything still (app.js, css/base.css), and that froze what slides or fades
// in at its first frame, off the screen or invisible, while every screen still opened.
//
// This opens each kitchen screen and taps its buttons one at a time (a real touch, as on the
// tablet), then looks for anything that should have played once to appear but is stuck at
// its start. It also opens the welcome tour. Anything found fails the run (exit code 1).
// ROUTES=shopping,question for only some screens.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PER_SCREEN = Number(process.env.TAPS || 14);

function routes() {
  if (process.env.ROUTES) return process.env.ROUTES.split(',');
  const app = readFileSync(resolve(ROOT, 'js/app.js'), 'utf8');
  const keys = (map) => { const m = new RegExp(`const ${map} = \\{([\\s\\S]*?)\\};`).exec(app); return m ? [...m[1].matchAll(/(?:^|[\s,{])([a-z][a-z0-9]*)\s*:/gi)].map((k) => k[1]) : []; };
  // (The camera needs a camera; the night clock and the tour change what happens next.)
  return keys('FAMILY').concat(keys('BOTH')).filter((r) => !['welcome', 'viewscreen', 'camera', 'night', 'home'].includes(r));
}

// Something that plays once (not a looping decoration) and is paused: stuck half-way.
const STUCK = `(() => { const out = {};
  for (const el of document.querySelectorAll('#screen *')) {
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

export default async ({ ev, sleep, log }) => {
  const found = {};
  const note = (where, stuck, after) => { for (const [anim, cls] of Object.entries(stuck || {})) found[`${where}: ${anim}`] = found[`${where}: ${anim}`] || `.${cls} (after ${after})`; };

  // The welcome tour, as a new owner sees it.
  await ev(`localStorage.removeItem('welcome.done.v1'), location.hash = '#/welcome', location.reload(), 1`);
  await sleep(4000);
  note('welcome', await ev(STUCK), 'opening it');
  await ev(`localStorage.setItem('welcome.done.v1', '1'), location.hash = '#/home', 1`);
  await sleep(800);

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
  if (stuck) throw new Error(`Stuck half-way, so not showing (${stuck}):\n${Object.entries(found).map(([k, v]) => `  ${k}  ${v}`).join('\n')}`);
  return { stuck: 0, screens: routes().length };
};
