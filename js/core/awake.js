// Keeps the screen on while someone plays. A phone or tablet counts touches: to it, a gamepad is nobody at all,
// and it would go dark in the middle of a fight. Left alone, the game lets it sleep.

import { G } from '../state.js';
import { Input } from './input.js';

const FIGHT = 600e3, MENU = 180e3;       // how long after the last button, key or touch
let lock = null, asking = false, next = 0;

export const Awake = {
  get on() { return !!lock; },
  // once a frame; now: also when a hand is on the screen, for browsers that listen only then
  tick(now = false) {
    if (!navigator.wakeLock || asking) return;
    const t = performance.now(), want = !document.hidden && t - Input.used < ((G.state === 'play' || G.state === 'rest') && !G.paused ? FIGHT : MENU);
    if (!want) { if (lock) { const l = lock; lock = null; l.release().catch(() => {}); } return; }
    if (lock || (t < next && !now)) return;
    asking = true; next = t + 5000;
    navigator.wakeLock.request('screen').then((l) => {
      lock = l;
      l.addEventListener('release', () => { if (lock === l) lock = null; });       // the browser takes it back whenever the page is hidden
    }, () => { /* low battery, or not allowed here: asked again later */ }).then(() => { asking = false; });
  },
};
