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

const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&#8217;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').replace(/ ([.,;:)])/g, '$1').trim();
async function apodPages() {
  const res = await fetch('https://science.nasa.gov/apod/', { signal: AbortSignal.timeout(25000) });
  if (!res.ok) throw new Error(`page ${res.status}`);
  const all = await res.text();
  const html = all.slice(Math.max(0, all.indexOf('Discover the cosmos')));
  const day = /date=(\d\d)(\d\d)(\d\d)"/.exec(all);
  const img = /https:\/\/assets\.science\.nasa\.gov\/dynamicimage\/assets\/science\/cds\/apod\/apod\/[^"?\s]+\.(?:jpe?g|png)/i.exec(html);
  const title = /<h\d[^>]*class="[^"]*display-48[^"]*"[^>]*>([\s\S]*?)<\/h\d>/i.exec(html);
  const why = /Explanation:([\s\S]*?)<\/div>/i.exec(html);
  if (!day || !img || !title || !why || text(why[1]).length < 80) throw new Error('page not understood');
  return [{ date: `20${day[1]}-${day[2]}-${day[3]}`, title: text(title[1]), explanation: text(why[1]).replace(/\s*Tomorrow's (image|picture).*$/i, ''), url: `${img[0]}?w=1920`, media_type: 'image' }];
}
FEEDS[1].spare = apodPages;

mkdirSync(`${out}/data/live`, { recursive: true });
for (const f of FEEDS) {
  let copy = null;
  try {
    let data;
    try { data = await getJSON(f.url); } catch (err) { if (!f.spare) throw err; console.log(`${f.name}: the feed refused (${err.message}); reading its pages`); data = await f.spare(); }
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
