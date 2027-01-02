const KEY = 'trouble.v1';
const MAX = 30;
const startedAt = Date.now();

const read = () => { try { const l = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(l) ? l.filter((x) => x && x.what) : []; } catch (e) { return []; } };

function add(what, screen, record) {
  try {
    const text = String(what || 'Something went wrong').slice(0, 220);
    const list = read();
    const last = list[list.length - 1];
    if (last && last.what === text && last.screen === (screen || '')) { last.times = (last.times || 1) + 1; last.at = Date.now(); }
    else {
      const line = { at: Date.now(), screen: screen || '', what: text };
      if (record) line.info = true;
      list.push(line);
    }
    localStorage.setItem(KEY, JSON.stringify(list.slice(-MAX)));
  } catch (e) { }
}

export function noteTrouble(what, screen) { add(what, screen, false); }

export function noteRecord(what) { add(what, '', true); }

export const trouble = () => read().reverse();
export const troubleCount = () => read().filter((x) => !x.info).length;
export function clearTrouble() { try { localStorage.removeItem(KEY); } catch (e) { } }

export const runningSince = () => startedAt;

export function storageUsed() {
  let n = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      n += k.length + (localStorage.getItem(k) || '').length;
    }
  } catch (e) { }
  return n * 2;
}
