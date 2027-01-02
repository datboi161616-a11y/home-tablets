import { noteTrouble, storageUsed } from './trouble.js';

const MONTH = 30 * 24 * 60 * 60 * 1000;
const NEARLY_FULL = 3.5 * 1024 * 1024 * 2;
const RETIRED = ['trivia.today.v1', 'forecast.v1'];

export function tidyStorage(now = Date.now()) {
  let gone = 0;
  try {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i));
    keys.forEach((key) => {
      if (!key) return;
      if (RETIRED.indexOf(key) >= 0) { localStorage.removeItem(key); gone++; return; }
      if (key.indexOf('recipe.v1.') === 0) {
        let saved = null;
        try { saved = JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { saved = null; }
        if (!saved || typeof saved !== 'object') { localStorage.removeItem(key); gone++; return; }
        const timers = saved.timers || {};
        const running = Object.keys(timers).some((k) => timers[k] && timers[k].end > now && !timers[k].ack);
        if (saved.at && now - saved.at > MONTH && !running) { localStorage.removeItem(key); gone++; }
      }
    });
    if (storageUsed() > NEARLY_FULL) noteTrouble('The screen’s own storage is getting full (over two thirds used). Notes, lists and settings may stop saving if it fills.', '');
  } catch (e) { }
  return gone;
}

export function startTidying() {
  setTimeout(tidyStorage, 3 * 60 * 1000);
  setInterval(tidyStorage, 24 * 60 * 60 * 1000);
}
