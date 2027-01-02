import { profile } from '../config.js';

const DECK = profile === 'tom';
let hub = DECK ? 'bridge' : 'home';

export function cameFrom(screen) {
  if (!DECK && (screen === 'home' || screen === 'launcher')) hub = screen;
}

export const backHref = () => `#/${hub}`;
export const backLabel = () => (DECK ? '← Flight deck' : hub === 'launcher' ? '← Menu' : '← Home');
