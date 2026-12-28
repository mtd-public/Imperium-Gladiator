// Keeps the fight smooth on a slow device: when most frames of the last second and a half come late, the picture is drawn a
// step coarser. If that does not help, the picture was not the cause (a phone saving its battery shows 30 frames a second
// whatever is on them), so it goes back to how it was and is left alone.

import { gfx, resize } from './gfx.js';

export const STEPS = [1, 0.8, 0.66, 0.54];         // as in resize(), gfx.js
const SPAN = 90, LATE = 23;                       // frames looked at together; ms: anything slower than about 45 a second
let ms = [], tried = null, settled = false, rest = 0;

const middle = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
function step(k) { gfx.strain = k; resize(); ms = []; rest = 20; }

export const Pace = {
  // the picture was changed in the settings, or the window: judge it afresh
  reset() { ms = []; tried = null; settled = false; rest = 60; if (gfx.strain) step(0); },
  // called once a frame while a fight is on; t: how long the last one took
  tick(t) {
    if (settled || t > 250) return;               // one long halt is a hitch, not a pace
    if (rest > 0) { rest--; return; }
    ms.push(t);
    if (ms.length < SPAN) return;
    const now = middle(ms), k = gfx.strain || 0;
    ms = [];
    if (tried !== null) {
      const helped = now < tried * 0.92; tried = null;
      if (!helped) { settled = true; step(k - 1); return; }
    }
    if (now > LATE && k < STEPS.length - 1) { tried = now; step(k + 1); }
  },
};
