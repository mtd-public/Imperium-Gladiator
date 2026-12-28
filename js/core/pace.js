// Keeps the fight smooth on a slow device: when most frames of the last second or two come late, the picture is drawn a
// step coarser. If that does not help, the picture was not the cause (a phone saving its battery shows 30 frames a second
// whatever is on them), so it goes back to how it was and is left alone.

import { gfx, resize } from './gfx.js';

export const STEPS = [1, 0.8, 0.66, 0.54];         // as in resize(), gfx.js
const SPAN = 90, LONG = 2000, FEW = 8, LATE = 23;  // frames looked at together, or as many as come in two seconds; ms: anything slower than about 45 a second
let ms = [], sum = 0, tried = null, settled = false, rest = 0;

const middle = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
function step(k) { gfx.strain = k; resize(); ms = []; sum = 0; rest = 3; }

export const Pace = {
  // the picture was changed in the settings, or the window: judge it afresh
  reset() { ms = []; sum = 0; tried = null; settled = false; rest = 10; if (gfx.strain) step(0); },
  // called once a frame while a round is on; t: how long the last one took
  tick(t) {
    if (settled || t > 1500) return;              // one long halt is a hitch, not a pace (and the middle one of many is not moved by a few)
    if (rest > 0) { rest--; return; }
    ms.push(t); sum += t;
    if (ms.length < SPAN && (sum < LONG || ms.length < FEW)) return;
    const now = middle(ms), k = gfx.strain || 0;
    ms = []; sum = 0;
    if (tried !== null) {
      const helped = now < tried * 0.92; tried = null;
      if (!helped) { settled = true; step(k - 1); return; }
    }
    if (now > LATE && k < STEPS.length - 1) { tried = now; step(k + 1); }
  },
};
