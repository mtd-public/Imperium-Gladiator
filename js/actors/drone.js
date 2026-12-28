// What the Eye keeps in the air over the pit. All of them are one machine: a black lacquered pod in a brass collar, carried on
// four thin blades that beat too fast to see, with three hooks underneath for whatever it was sent to bring.
//   help    pale shell, sea-green light: fuel, arms, a surge
//   harm    dark red shell, magenta light: somebody in a cocoon
//   watch   small, with one long glass: it only looks (world/jumbotron.js)
//
// Local frame: +Z forward, +Y up; the origin is the middle of the pod.

import { ACCENT } from '../config.js';
import { clamp01, lerp } from '../core/util.js';
import { bakeModel } from './rig.js';

const PI = Math.PI, MODELS = {};
const LOOK = {
  help:  { dye: 'bone', v: 0.66, dark: 0.36, trim: 'brass', glow: ACCENT.boon },
  harm:  { dye: 'crimson', v: 0.4, dark: 0.2, trim: 'iron', glow: ACCENT.foe },
  watch: { dye: 'iron', v: 0.3, dark: 0.18, trim: 'brass', glow: ACCENT.vita },
};
export const WINGS = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
export const HOOKS = [0.5, 2.6, 4.71];

export function droneModel(look) {
  if (MODELS[look]) return MODELS[look];
  const L = LOOK[look], W = L.glow, watch = look === 'watch';
  const table = [
    ['body', null, 0, 0, 0], ['light', 'body', 0, 0, 0], ...WINGS.map(([s, f], i) => ['w' + i, 'body', s * 0.2, 0.2, f * 0.2]),
    ...HOOKS.map((a, i) => ['h' + i, 'body', Math.cos(a) * 0.26, -0.2, Math.sin(a) * 0.26]),
    ['tank', 'body', 0, -0.34, 0], ['cage', 'body', 0, -0.4, 0], ['glass', 'body', 0, -0.02, 0.5],
  ];
  return (MODELS[look] = bakeModel(table, 0.026, (g, I, B) => {
    g.on(I.body, null, () => {
      g.loft([[0, 0.02, -0.92, 0.012], [0, 0.03, -0.7, 0.07], [0, 0.04, -0.36, 0.2, 0.9, 1], [0, 0.03, 0.05, 0.31, 0.86, 1.06], [0, 0, 0.36, 0.26, 0.9, 1.05], [0, -0.03, 0.56, 0.15], [0, -0.04, 0.64, 0.06]], { n: 15, sides: 12, v: (t) => (t < 0.45 ? L.dark : L.v), capB: true });
      for (const [z, r] of [[-0.3, 0.24], [0.16, 0.325], [0.42, 0.25]]) g.torus(r, 0.035, 5, 16, { p: [0, 0.03, z], s: [1.02, 0.88, 1], v: 0.62, dye: L.trim });
      g.sweep([[0, 0.3, 0.3], [0, 0.42, 0.02], [0, 0.4, -0.3], [0, 0.2, -0.75]], 1, { sides: 4, up: [1, 0, 0], flat: (t) => [0.025, 0.07 * Math.sin(PI * clamp01(0.12 + t * 0.88)) + 0.004], v: 0.56, dye: L.trim, sm: false });      // a keel along the back
      g.sweep([[0, 0.02, -0.86], [0, 0.1, -1.06], [0, 0.24, -1.24]], 1, { sides: 4, up: [1, 0, 0], flat: (t) => [0.02, 0.05 + 0.12 * t], v: L.v, sm: false });                       // and a tail to steer by
      for (const [s, f] of WINGS) g.sph(0.075, 7, 5, { p: [s * 0.21, 0.19, f * 0.2], v: 0.6, dye: L.trim });
    });
    g.on(I.light, null, () => {
      for (const s of [1, -1]) g.sweep([[s * 0.3, 0.0, 0.32], [s * 0.345, 0.02, 0.1], [s * 0.3, 0.05, -0.18], [s * 0.18, 0.06, -0.42]], (t) => 0.034 * Math.sin(PI * clamp01(0.1 + t * 0.86)) + 0.004, { sides: 4, c: W.core, sm: false, ink: 0.5 });
      if (!watch) g.sph(0.1, 9, 6, { p: [0, -0.045, 0.6], s: [1.15, 0.8, 0.7], c: W.hot, ink: 0.6 });
    });
    // the blades: long, thin, and never seen at rest
    WINGS.forEach(([s, f], i) => g.on(I['w' + i], B['w' + i], () => {
      const l = watch ? 0.95 : 1.25, P = (r, y = 0) => [s * r * 0.95, y, f * r * 0.32];
      g.sweep([P(0), P(l * 0.25, 0.02), P(l * 0.6, 0.02), P(l * 0.9), P(l)], 1, { sides: 4, up: [0, 1, 0], flat: (t) => [0.012, (0.05 + 0.075 * Math.sin(PI * clamp01(t))) * (t > 0.9 ? 0.4 : 1)], v: [0.5, 0.95], dye: 'bone', sm: false, ink: 0.7 });
    }));
    if (watch) {
      // one long glass, and a small red light that says it is on
      g.on(I.glass, B.glass, () => {
        g.cyl(0.15, 0.12, 0.26, 12, { p: [0, 0, 0.12], r: [PI / 2, 0, 0], v: 0.16 }); g.torus(0.15, 0.03, 5, 14, { p: [0, 0, 0.25], v: 0.7, dye: 'brass' });
        g.cyl(0.115, 0.115, 0.03, 12, { p: [0, 0, 0.245], r: [PI / 2, 0, 0], c: ACCENT.las.deep, ink: 0 }); g.sph(0.045, 6, 5, { p: [0.04, 0.045, 0.262], s: [1, 1, 0.3], c: ACCENT.las.hot, ink: 0 });
        g.sph(0.045, 6, 5, { p: [0, 0.2, 0.06], c: ACCENT.vita.core, ink: 0.6 });
      });
      return;
    }
    HOOKS.forEach((a, i) => g.on(I['h' + i], null, () => {
      const c = Math.cos(a), s = Math.sin(a), P = (r, y) => [c * r, y, s * r];
      g.sweep([P(0.24, -0.18), P(0.4, -0.32), P(0.42, -0.52), P(0.3, -0.68), P(0.16, -0.72)], 1, { sides: 4, up: [0, 1, 0], flat: (t) => [0.05 * (1 - t) + 0.008, 0.045 * (1 - t) + 0.008], v: 0.56, dye: L.trim, sm: false });
    }));
    if (look === 'help') g.on(I.tank, B.tank, () => {              // fuel, in a flask one can see the level of
      g.cyl(0.2, 0.16, 0.44, 12, { p: [0, -0.24, 0], c: [W.mid, W.core] }); g.sph(0.2, 10, 6, { p: [0, -0.02, 0], s: [1, 0.4, 1], c: W.hot, ink: 0.5 });
      for (const y of [-0.02, -0.46]) g.torus(0.2, 0.035, 5, 14, { p: [0, y, 0], r: [PI / 2, 0, 0], v: 0.6, dye: 'brass' });
      g.cone(0.08, 0.2, 8, { p: [0, -0.56, 0], r: [PI, 0, 0], v: 0.6, dye: 'brass' });
    });
    if (look === 'harm') g.on(I.cage, B.cage, () => {               // someone is in there
      g.loft([[0, 0.06, 0, 0.1], [0, -0.16, 0, 0.34], [0, -0.62, 0, 0.44], [0, -1.12, 0, 0.36], [0, -1.42, 0, 0.12], [0, -1.5, 0, 0.02]], { n: 11, sides: 12, v: 0.12, dye: 'resin' });
      for (let k = 0; k < 6; k++) { const a = (k / 6) * 2 * PI + 0.3, c = Math.cos(a), s = Math.sin(a); g.sweep([[c * 0.12, 0.05, s * 0.12], [c * 0.38, -0.2, s * 0.38], [c * 0.48, -0.62, s * 0.48], [c * 0.4, -1.12, s * 0.4], [c * 0.13, -1.45, s * 0.13]], (t) => 0.045 * lerp(1, 0.4, t), { sides: 5, v: 0.34, dye: 'crimson' }); }
      for (const [a, y, h] of [[0.75, -0.6, 0.34], [2.9, -0.8, 0.28], [4.9, -0.5, 0.3]]) { const c = Math.cos(a), s = Math.sin(a); g.sweep([[c * 0.37, y + h, s * 0.37], [c * 0.445, y, s * 0.445], [c * 0.38, y - h, s * 0.38]], (t) => 0.06 * Math.sin(PI * t) + 0.004, { sides: 4, c: W.core, ink: 0, sm: false }); }
    });
  }, { hide: 0, dye: L.dye, gloss: 0.7 }));
}
// the blades beat
export function flap(J, t, k = 1) { WINGS.forEach(([s], i) => { J['w' + i].rotation.z = s * (0.22 + 0.62 * Math.sin(t * 58 + (i > 1 ? 2.2 : 0))) * k; }); }
