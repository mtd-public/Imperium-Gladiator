// How a Dust Addict walks (dustfolk.js). They are not on their way to anywhere. Every now and then something happens to the way they
// are going: a new one, none at all, a lurch, a full turn as if somebody had called; and under all of it the way drifts, so that no
// path is ever straight. Nothing here knows of the picture or of the pit: tools/check.mjs walks it for a minute, fifty times over.

import { TAU, angDiff, clamp } from '../core/util.js';

const D = Math.PI / 180;
export const DRIFT = 25 * D, PULL = 0.55, HOME = 8;           // radians a second; how far from where they began they may be before it draws them back

export const newWalk = (rng, ang = rng() * TAU) => ({ ang, mode: 'walk', t: rng.range(0.2, 1), spin: 0, bump: 0, time: 0, n: rng() * 100, tilt: 0, on: 0 });

// One step of it. wall: something is in the way. pull: { ang, k }, where something draws them, and how much.
// Gives back how fast they go, as so many times their pace.
export function stray(w, dt, rng, wall = false, pull = null) {
  w.time += dt; w.bump -= dt;
  if (wall && w.bump <= 0) { w.ang += (rng.chance(0.5) ? 1 : -1) * rng.range(80, 200) * D; w.bump = 0.3; w.mode = 'walk'; w.t = rng.range(0.4, 1.1); w.on = 0; }          // never as a ball would come off it
  if ((w.t -= dt) <= 0) {
    const r = rng(); w.t = rng.range(0.4, 1.6);
    if (r < 0.45) { w.mode = 'walk'; w.ang += rng.range(18, 70) * D * (rng.chance(0.5) ? 1 : -1); }
    else if (r < 0.65) { w.mode = 'stop'; w.tilt = rng.chance(0.5) ? 1 : -1; }
    else if (r < 0.85) { w.mode = 'lurch'; w.t = 0.5; w.ang += rng.range(-35, 35) * D; }
    else { w.mode = 'turn'; w.t = rng.range(0.7, 1.2); w.spin = ((rng.chance(0.5) ? 1 : -1) * TAU) / w.t; }
  }
  if (w.mode === 'turn') w.ang += w.spin * dt;
  w.ang += DRIFT * (0.75 * Math.sin(w.time * 1.1 + w.n) + 0.5 * Math.sin(w.time * 0.43 + w.n * 1.7)) * dt;
  if (pull && w.mode !== 'turn') w.ang += clamp(angDiff(w.ang, pull.ang), -1, 1) * PULL * pull.k * dt;
  return w.mode === 'stop' ? 0 : w.mode === 'lurch' ? 3.1 : w.mode === 'turn' ? 0.35 : 1;
}
