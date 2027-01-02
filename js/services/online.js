export function siteAnswers() {
  try {
    const signal = typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined;
    return fetch('./version.json', { method: 'HEAD', cache: 'no-store', signal }).then((res) => res.ok, () => false);
  } catch (err) {
    return Promise.resolve(false);
  }
}
