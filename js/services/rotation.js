const KEY = 'photos.rotation.v1';
let state = null;
function read() {
  if (!state) {
    try { state = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { state = null; }
    if (!state || !Array.isArray(state.off)) state = { off: [] };
  }
  return state;
}
function write() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { }
  window.dispatchEvent(new Event('rotation-changed'));
}

export const inRotation = (id) => read().off.indexOf(id) < 0;

export function setRotation(ids, on) {
  const list = Array.isArray(ids) ? ids : [ids];
  const off = read().off.filter((id) => list.indexOf(id) < 0);
  state = { off: on ? off : off.concat(list) };
  write();
}

export const rotationOf = (album) => album.filter((p) => inRotation(p.id));

export function tidyRotation(ids) {
  const have = new Set(ids);
  const off = read().off.filter((id) => have.has(id));
  if (off.length !== read().off.length) { state = { off }; write(); }
}

export function onRotationChanged(cb) {
  window.addEventListener('rotation-changed', cb);
  return () => window.removeEventListener('rotation-changed', cb);
}
