// Fetches the feeds that limit how often one home may ask (the rocket launch schedule: 15
// times an hour; NASA's picture of the day: 50 a day) ONCE, here, when the site is published,
// and puts the answers in the site itself (data/live/*.json). The tablets read that copy
// first (js/services/space.js), so several tablets behind one Wi-Fi never use the allowance
// up and end with example data. The publish runs every hour (deploy.yml).
//   node tools/live-data.mjs <folder to write into> <address of the published site>
// A feed that doesn't answer keeps the copy that is already published. Never fails the publish.
import { mkdirSync, writeFileSync } from 'node:fs';

const [out, site] = process.argv.slice(2);
const key = process.env.NASA_API_KEY || 'DEMO_KEY';
const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
const FEEDS = [
  { name: 'launches', url: 'https://ll.thespacedevs.com/2.3.0/launches/upcoming/?limit=10&mode=normal',
    ok: (d) => d && Array.isArray(d.results) && d.results.length > 0 },
  { name: 'apod', url: `https://api.nasa.gov/planetary/apod?api_key=${key}&start_date=${weekAgo}&thumbs=true`,
    ok: (d) => Array.isArray(d) && d.length > 0 && d.every((x) => x.date && x.title) },
];

const getJSON = async (url) => {
  const res = await fetch(url, { signal: AbortSignal.timeout(25000) });
  if (!res.ok) throw new Error(`${res.status}`);
  return res.json();
};

mkdirSync(`${out}/data/live`, { recursive: true });
for (const f of FEEDS) {
  let copy = null;
  try {
    const data = await getJSON(f.url);
    if (!f.ok(data)) throw new Error('not the answer expected');
    copy = { at: Date.now(), data };
    console.log(`${f.name}: fresh`);
  } catch (err) {
    console.log(`::warning::${f.name} didn't answer (${err.message}); keeping the published copy`);
    try {
      const old = await getJSON(`${site.replace(/\/$/, '')}/data/live/${f.name}.json`);
      if (old && old.at && f.ok(old.data)) copy = old;
    } catch (e) { console.log(`${f.name}: no published copy either (${e.message})`); }
  }
  if (copy) writeFileSync(`${out}/data/live/${f.name}.json`, JSON.stringify(copy));
}
