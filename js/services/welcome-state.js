const KEY = 'welcome.done.v1';

export function welcomeDone() {
  try { return localStorage.getItem(KEY) === '1'; } catch (e) { return true; }
}
export function setWelcomeDone(done) {
  try { if (done) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch (e) { }
}
