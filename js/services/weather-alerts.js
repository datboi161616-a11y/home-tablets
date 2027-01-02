const CACHE_KEY = 'weather.alerts.v1';
const MAX_AGE = 10 * 60 * 1000;
const RANK = { Extreme: 0, Severe: 1, Moderate: 2, Minor: 3, Unknown: 4 };

function what(desc, headline) {
  const m = String(desc || '').match(/\*\s*WHAT\.\.\.([\s\S]*?)(?:\n\s*\n|\*\s*[A-Z ]+\.\.\.|$)/);
  let text = (m ? m[1] : String(desc || '').split(/\n\s*\n/)[0]).replace(/\s+/g, ' ').trim();
  if (!text) text = String(headline || '').replace(/\s+/g, ' ').trim();
  return text.length > 220 ? `${text.slice(0, 217)}…` : text;
}

const live = (list, now) => (list || []).filter((a) => !a.until || a.until > now);

export async function getAlertsInfo(loc) {
  if (!loc || typeof loc.lat !== 'number' || typeof loc.lon !== 'number') return { list: [], covered: null, ok: false };
  const key = `${loc.lat.toFixed(2)},${loc.lon.toFixed(2)}`;
  let cached = null;
  try { cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch (e) { cached = null; }
  const now = Date.now();
  const mine = cached && cached.key === key ? cached : null;
  if (mine && mine.covered === false && now - mine.at < 24 * 3600 * 1000) return { list: [], covered: false, ok: true };
  if (mine && now - mine.at < MAX_AGE) return { list: live(mine.list, now), covered: mine.covered !== false, ok: true };
  const save = (v) => { try { localStorage.setItem(CACHE_KEY, JSON.stringify(v)); } catch (e) { } };
  try {
    const res = await fetch(`https://api.weather.gov/alerts/active?point=${key}`, {
      headers: { Accept: 'application/geo+json' }, signal: AbortSignal.timeout(10000),
    });
    if (res.status === 400) {
      save({ at: now, key, list: [], covered: false });
      return { list: [], covered: false, ok: true };
    }
    if (!res.ok) throw new Error(`alerts ${res.status}`);
    const d = await res.json();
    const seen = {};
    const list = (d.features || []).map((f) => f.properties || {})
      .filter((p) => p.status === 'Actual' && p.messageType !== 'Cancel' && p.event)
      .map((p) => ({
        event: p.event,
        severity: p.severity || 'Unknown',
        from: Date.parse(p.onset || p.effective) || null,
        until: Date.parse(p.ends || p.expires) || null,
        what: what(p.description, p.headline),
        todo: String(p.instruction || '').replace(/\s+/g, ' ').trim().slice(0, 220),
      }))
      .filter((a) => !a.until || a.until > now)
      .sort((a, b) => (RANK[a.severity] ?? 4) - (RANK[b.severity] ?? 4))
      .filter((a) => (seen[a.event] ? false : (seen[a.event] = true)));
    save({ at: now, key, list, covered: true });
    return { list, covered: true, ok: true };
  } catch (e) {
    if (mine && now - mine.at < 6 * 3600 * 1000) return { list: live(mine.list, now), covered: mine.covered !== false, ok: false };
    return { list: [], covered: mine ? mine.covered !== false : null, ok: false };
  }
}

export async function getAlerts(loc) {
  return (await getAlertsInfo(loc)).list;
}

const dayAndTime = (ms) => {
  const d = new Date(ms);
  const now = new Date();
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: d.getMinutes() ? '2-digit' : undefined });
  if (d.toDateString() === now.toDateString()) return time;
  if (d.toDateString() === tomorrow.toDateString()) return `tomorrow ${time}`;
  return `${d.toLocaleDateString('en-US', { weekday: 'short' })} ${time}`;
};

export function untilText(ms) {
  if (!ms) return '';
  return `until ${dayAndTime(ms)}`;
}

export function whenText(a) {
  const starts = a && a.from && a.from > Date.now() + 5 * 60 * 1000;
  return [starts ? `from ${dayAndTime(a.from)}` : '', untilText(a && a.until)].filter(Boolean).join(' ');
}

export function kindText(a) {
  const e = String((a && a.event) || '');
  if (/warning/i.test(e)) return 'A warning: it is happening or about to. Take care now.';
  if (/watch/i.test(e)) return 'A watch: it could happen. Be ready.';
  if (/advisory/i.test(e)) return 'An advisory: not dangerous, but take care.';
  return '';
}

export const alertColor = (a) => {
  const e = String((a && a.event) || '');
  if (a && a.severity === 'Extreme') return '#7F1D1D';
  if (/warning/i.test(e) || (a && a.severity === 'Severe')) return '#B3261E';
  if (/watch/i.test(e)) return '#A25E12';
  if (/advisory|statement/i.test(e)) return '#4D5B70';
  return a && a.severity === 'Moderate' ? '#A25E12' : '#4D5B70';
};
