const N = () => window.TabletNative;
export const onTablet = () => !!(N() && N().familySettings);

const EMPTY = { familyName: '', people: [], dates: [], calendars: [], units: 'fahrenheit' };

const PREVIEW = {
  familyName: 'Alex & Jordan',
  people: ['Alex', 'Jordan'],
  dates: [
    { name: "Alex's birthday", month: 1, day: 14, kind: 'birthday', year: 1996 },
    { name: "Jordan's birthday", month: 3, day: 8, kind: 'birthday' },
    { name: 'Anniversary', month: 6, day: 20, kind: 'event' },
  ],
  calendars: [],
  units: 'fahrenheit',
};

let cached = null;
let preview = PREVIEW;

export function getFamily() {
  if (cached) return cached;
  let s = preview;
  if (onTablet()) {
    try { s = { ...EMPTY, ...JSON.parse(N().familySettings()) }; } catch { s = EMPTY; }
  }
  cached = { ...EMPTY, ...s };
  return cached;
}

export const householdName = () => String(getFamily().familyName || '').trim();
export const familyName = () => householdName() || 'Home';

export const canSaveFamily = () => !onTablet() || !!N().saveFamilySettings;

export function saveFamily(change) {
  if (onTablet()) {
    try { if (!N().saveFamilySettings || !N().saveFamilySettings(JSON.stringify(change))) return false; } catch { return false; }
    cached = null;
    return true;
  }
  preview = { ...preview, ...change };
  cached = null;
  window.dispatchEvent(new Event('tablet-family'));
  return true;
}

export function onFamilyChanged(cb) {
  const h = () => { cached = null; cb(getFamily()); };
  window.addEventListener('tablet-family', h);
  return () => window.removeEventListener('tablet-family', h);
}

export function fetchCalendarFeeds() {
  if (!onTablet() || !N().fetchCalendars) return Promise.resolve([]);
  return new Promise((resolve) => {
    const cb = `cal${Date.now()}${Math.random().toString(36).slice(2, 7)}`;
    const timer = setTimeout(() => { delete window[cb]; resolve([]); }, 45000);
    window[cb] = (feeds) => { clearTimeout(timer); delete window[cb]; resolve(Array.isArray(feeds) ? feeds : []); };
    N().fetchCalendars(cb);
  });
}

window.addEventListener('tablet-family', () => { cached = null; });
