// node tools/sim/site-drive.mjs http://localhost:5173/ tools/sim/leak-test.mjs
//
// Does the page grow the longer it runs? Opens every kitchen screen in turn, ROUNDS times
// (default 8), and after each round collects garbage and notes the script heap, how many
// page elements and listeners are alive, and how many repeating timers are running. A screen
// that leaves something behind when it is left shows as a number that climbs every round.
// ROUTES=home,calendar for only some screens; LEAK_PROFILE=tom for Tom's deck.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ROUNDS = Number(process.env.ROUNDS || 8);

function routes() {
  if (process.env.ROUTES) return process.env.ROUTES.split(',');
  const app = readFileSync(resolve(ROOT, 'js/app.js'), 'utf8');
  const keys = (map) => { const m = new RegExp(`const ${map} = \\{([\\s\\S]*?)\\};`).exec(app); return m ? [...m[1].matchAll(/(?:^|[\s,{])([a-z][a-z0-9]*)\s*:/gi)].map((k) => k[1]) : []; };
  const own = keys(process.env.LEAK_PROFILE === 'tom' ? 'TOM' : 'FAMILY').concat(keys('BOTH'));
  // (The tour, the camera and the night clock change what happens next; left out.)
  return own.filter((r) => !['welcome', 'camera', 'night', 'viewscreen'].includes(r));
}

export default async ({ ev, sleep, log, counters }) => {
  await ev(`localStorage.setItem('welcome.done.v1', '1'), 1`);
  const list = routes();
  const intervals = () => ev(`(() => { const P = window.__probe; if (!P) return {}; const by = {}; for (const v of P.intervals.values()) { const k = (v.from || '').split(' < ')[0]; by[k] = (by[k] || 0) + 1; } return { count: P.intervals.size, by }; })()`);
  const rows = [];
  for (let round = 0; round <= ROUNDS; round++) {
    if (round > 0) {
      for (const r of list) {
        await ev(`location.hash = '#/${r}', 1`);
        await sleep(700);
      }
      await ev(`location.hash = '#/home', 1`);
      await sleep(1500);
    }
    const c = await counters();
    const iv = await intervals();
    const row = { round, ...c, intervals: iv.count };
    rows.push(row);
    log(JSON.stringify(row));
    if (round === ROUNDS) row.intervalsBy = iv.by;
  }
  const first = rows[1], last = rows[rows.length - 1];
  const per = (k) => +((last[k] - first[k]) / (ROUNDS - 1)).toFixed(2);
  return { screens: list.length, rows, growthPerRound: { heapMB: per('heapMB'), nodes: per('nodes'), listeners: per('listeners'), intervals: per('intervals') } };
};
