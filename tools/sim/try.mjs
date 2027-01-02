import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const ME = fileURLToPath(import.meta.url);

export default async function drive({ ev, shot, sleep, log }) {
  const phone = process.env.PHONE === '1';
  const route = process.env.TRY_ROUTE || 'home';
  const label = process.env.TRY_NAME || (phone ? 'phone' : route.replace(/[^a-z0-9]+/gi, '-'));
  if (!phone) await ev(`(location.hash = '#/' + ${JSON.stringify(route)}, 'ok')`);
  await sleep(Number(process.env.TRY_WAIT || (phone ? 800 : 1800)));
  const out = phone ? { page: 'phone' } : { screen: route };
  if (process.env.TRY_STEPS) {
    const body = readFileSync(process.env.TRY_STEPS, 'utf8');
    let wanted = null;
    await ev(`(window.sleep = (ms) => new Promise((r) => setTimeout(r, ms)), window.__shots = [], window.shot = (name) => new Promise((r) => window.__shots.push({ name: String(name), done: r })), 'ok')`);
    const pending = ev(`(async () => { ${body}\n })().then((v) => ({ value: v === undefined ? null : v }), (e) => ({ threw: String((e && e.stack) || e).slice(0, 600) }))`);
    let finished = false;
    pending.then(() => { finished = true; });
    while (!finished) {
      wanted = await ev(`(window.__shots[0] || {}).name || null`, 10000);
      if (typeof wanted === 'string') {
        await shot(`try-${label}-${wanted.replace(/[^a-z0-9]+/gi, '-')}`, { scale: 0.5 });
        await ev(`(window.__shots.shift().done(), 'ok')`);
      } else await sleep(100);
    }
    out.steps = await pending;
  }
  await sleep(400);
  out.says = await ev(`(document.querySelector('#screen') || document.body).innerText.replace(/\\s+/g, ' ').trim().slice(0, 900)`);
  out.hash = await ev(`location.hash`);
  out.pageErrors = await ev(`(window.__probe && window.__probe.errors) || []`);
  out.picture = await shot(`try-${label}`, { scale: 0.5 });
  log('done', route);
  return out;
}

if (process.argv[1] && resolve(process.argv[1]) === ME) {
  const args = process.argv.slice(2);
  const flags = args.filter((a) => a.startsWith('--'));
  const phonePage = (flags.find((x) => x.startsWith('--phone=')) || '').slice(8);
  const plain = args.filter((a) => !a.startsWith('--'));
  const [route = 'home', steps] = phonePage ? ['phone', plain[0]] : plain;
  const flag = (name) => { const f = flags.find((x) => x.startsWith(`--${name}=`)); return f ? f.slice(name.length + 3) : ''; };
  const tom = flags.includes('--tom');
  let init = `try{localStorage.setItem('welcome.done.v1','1');localStorage.setItem('sports.asked.v1','1');localStorage.setItem('profile','${tom ? 'tom' : 'family'}')}catch(e){}`;
  if (flag('stub')) init += `\n;${readFileSync(flag('stub'), 'utf8')}`;
  const site = (process.env.SITE || 'http://localhost:5173/') + phonePage;
  const run = spawnSync(process.execPath, [resolve(dirname(ME), 'site-drive.mjs'), site, ME], {
    encoding: 'utf8',
    env: Object.assign({}, process.env, {
      TRY_ROUTE: route, TRY_STEPS: steps ? resolve(steps) : '', TRY_NAME: flag('name'), TRY_WAIT: flag('wait'), INIT_SCRIPT: init,
    }, phonePage ? { PHONE: '1', READY: `document.readyState === 'complete'` } : {}),
  });
  let result;
  try { result = JSON.parse(run.stdout.trim().split('\n').pop()); } catch (e) { result = { ok: false, error: (run.stderr || run.stdout || '').slice(-600) }; }
  console.log(JSON.stringify(result, null, 1));
  process.exit(result.ok && !(result.consoleErrors || []).length && !(result.pageErrors || []).length && !(result.steps && result.steps.threw) ? 0 : 1);
}
