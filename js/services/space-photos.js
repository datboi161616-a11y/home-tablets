// New space photographs for the deck's resting picture, picked fresh from NASA's Image
// Library (images.nasa.gov: public domain, no key, open to pages) so they never settle
// into the same few. The library is also full of clean rooms, trucks, charts and artists'
// drawings: a picture has to come from a set that is mostly sky, say it shows some, and not
// say it is a drawing, a graph or a piece of equipment.
const SKY = ['hubble nebula', 'hubble galaxy', 'hubble star cluster', 'webb galaxy', 'spitzer nebula', 'spitzer galaxy',
  'spitzer star forming', 'wise nebula', 'wise galaxy', 'chandra nebula', 'chandra galaxy', 'galex galaxy', 'supernova remnant', 'spiral galaxy',
  'star forming region', 'star cluster', 'milky way', 'andromeda galaxy', 'orion nebula', 'juno jupiter clouds', 'jupiter juno swirls',
  'cassini saturn natural color'];
// Views out of the Space Station's windows: there are far more of them, so only one topic in five.
const STATION = ['aurora earth space station', 'aurora borealis space station', 'aurora australis space station', 'city lights space station',
  'earth at night space station', 'milky way space station', 'earth horizon airglow'];
// Looked at by eye and turned away: drawings, labels and split pictures the words don't give away.
const NO = new RegExp(`^(webb_telescope|PIA(${[
  '01775|02038|04214|04223|04282|04624|04925|05979|07220|07249|07250|07251|07909|07910|07911|08001|08654|08838|09100|09961',
  '10116|10227|11393|11805|11979|11986|12073|12074|12375|12376|12794|13239|13318|13335|13450|14090|14098|14406|14901|15412',
  '15424|15659|15812|16214|16699|17565|17837|17842|17847|17996|18851|18911|20865|21642|21968|22420|22968|26271',
].join('|')}))`);
const SETS = /^(PIA|GSFC_|iss0[3-9]|potw|heic|opo|hubble|webb)/i;
const GOOD = /nebula|galax|star|supernova|milky way|saturn|jupiter|jovian|aurora|airglow|city lights|at night|night ?time|horizon|andromeda|orion/i;
const NOT_TITLE = /model|test|launch|rocket|spacecraft|observatory|telescope|mirror|rover|route|atlas|names|measur|gravity|jets?\b|all.?sky|survey|two |three |four |views\b|mosaic|shuttle|before|smaller|treasure|finger|recipe|evolution|anatomy|zoom|distance|\bmap|locat|galaxy zoo|portrait gallery|infrared time|how |why |\bvs\b|compar|ssrms|soyuz|dragon|cygnus|progress|canadarm|module|solar (array|panel)|\d nm\b|microns?\b|radiation|magnet|great red spot|poles?\b/i;
const NOT_TEXT = /artist|illustrat|concept|animation|simulat|diagram|\bgraph|chart|\bplots?\b|spectrum|spectra\b|inset|label|annotat|arrows?\b|panels?\b|side.by.side|top row|bottom row|(left|right|top|bottom|upper|lower) (image|frame|picture|view)|image (at|on) (the )?(left|right|top|bottom)|(two|three|four|series of|pair of|set of|these|sequence of) (images|pictures|views|frames|photo)|black.and.white|clean ?room|technician|engineer|\bposes?\b|portrait|docked|docking|robotic arm|canadarm|soyuz|dragon|cygnus|spacewalk|solar arrays?|this map|all.sky|circles?\b|boxe?s?\b|outlined|movie|video|3-?d\b|stereo|white lines?|grid/i;

const RECENT_KEY = 'deck.photos.seen.v1'; // ids already shown, so none comes back until hundreds later
const RECENT_MAX = 400;
const seen = () => { try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); } catch (e) { return []; } };
export function markPhotoSeen(id) {
  const s = seen().filter((x) => x !== id);
  s.push(id);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(s.slice(-RECENT_MAX))); } catch (e) { /* storage full */ }
}

/** The library's own answer for a picture -> what the deck shows, or null when it isn't one for the deck. */
export function asPhoto(item) {
  const d = (item.data || [])[0];
  if (!d || !SETS.test(d.nasa_id) || NO.test(d.nasa_id) || !d.title) return null;
  const text = `${d.description || ''} ${(d.keywords || []).join(' ')}`;
  if (!GOOD.test(`${d.title} ${text.slice(0, 300)}`) || NOT_TITLE.test(d.title) || NOT_TEXT.test(`${d.title} ${text}`)) return null;
  const size = (item.links || []).find((l) => /~large\.jpg$/.test(l.href) && l.width >= 1400)
    || (item.links || []).find((l) => /~orig\.jpg$/.test(l.href) && l.width >= 1100 && l.width <= 2600);
  if (!size) return null;
  const shape = size.width / size.height;
  const station = /^iss/i.test(d.nasa_id);
  if (shape < (station ? 1.2 : 0.95) || shape > 2.3) return null; // it has to fill a wide screen
  const plain = station && /^(iss\d|earth obs|.*expedition|.*crew)/i.test(d.title);
  return {
    id: d.nasa_id,
    title: plain ? 'Earth from the Space Station' : d.title.replace(/â€™/g, '’').trim(),
    url: encodeURI(size.href.replace(/^http:/, 'https:')),
    credit: 'NASA IMAGE LIBRARY',
  };
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

const sizes = {}; // topic -> how many pages of answers it has, once asked
async function topic(q) {
  const page = 1 + Math.floor(Math.random() * Math.min(8, sizes[q] || 1));
  const res = await fetch(`https://images-api.nasa.gov/search?media_type=image&page_size=100&page=${page}&q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`nasa images ${res.status}`);
  const c = (await res.json()).collection;
  sizes[q] = Math.max(1, Math.ceil(((c.metadata || {}).total_hits || 0) / 100));
  return c.items.map(asPhoto).filter(Boolean);
}

/** A new handful of photographs: a few each from several topics, none shown lately. */
export async function freshPhotos(many = 12) {
  const ask = shuffle(SKY.slice()).slice(0, 4).concat(shuffle(STATION.slice()).slice(0, 1));
  const answers = await Promise.all(ask.map((q) => topic(q).catch(() => [])));
  const old = new Set(seen());
  const out = new Map();
  answers.forEach((list) => shuffle(list.filter((p) => !old.has(p.id))).slice(0, Math.ceil(many / 3)).forEach((p) => out.set(p.id, p)));
  // Everything on these topics has been up already: let them come round again.
  if (!out.size) answers.forEach((list) => shuffle(list).slice(0, 4).forEach((p) => out.set(p.id, p)));
  return shuffle([...out.values()]).slice(0, many);
}
export const PHOTO_TOPICS = SKY.concat(STATION);
