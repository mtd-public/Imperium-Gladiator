// The Goo Scarab: two blades of black glass, shut like a pod over something that glows. No eyes and no face: a blank wedge,
// a pair of sickles under it, and light that leaks from every seam. What is inside has no shape of its own; the shell is all
// that holds it together, and when the shell breaks it runs out.
//
// Local frame: +Z forward, +Y up. About a metre long, so it is modelled plainly: a swarm is thirty of them.

import { ACCENT } from '../config.js';
import { clamp01, lerp } from '../core/util.js';
import { bakeModel } from './rig.js';

const PI = Math.PI, GLOW = ACCENT.acid;
const SHELL = 0.13;
export const SC_BODY = 0.27;
export const SC_LEGS = [[0.3, 0.24, 0.75], [0.36, -0.02, 0.0], [0.3, -0.27, -0.75]].flatMap(([x, z, yaw]) => [1, -1].map((s) => ({ s, x: x * s, z, yaw })));

// one half of the pod. u: along it, 0 at the hinge, 1 at the point; a: once round a thin crescent, outside then inside
const half = (s) => (u, a) => {
  if (s > 0) a = 2 * PI - a;                       // the left one is the right one's mirror, so it runs round the other way
  const w = 0.45 * Math.pow(Math.sin(PI * Math.pow(clamp01(u * 0.9 + 0.09), 0.8)), 0.62) + 0.004, h = 0.42 * Math.pow(Math.sin(PI * Math.pow(clamp01(u * 0.9 + 0.09), 0.68)), 0.7) + 0.004;
  const out = a < PI, t = out ? a / PI : 2 - a / PI, th = lerp(-0.12, 1.42, t), k = out ? 1 : 0.85;
  return [s * w * Math.pow(Math.cos(th), 0.85) * k, 0.24 + h * Math.sin(th) * k - 0.07 * u * u, 0.2 - u * 0.88];
};
let SG = null;
export function scarabModel() {
  if (SG) return SG;
  const table = [
    ['body', null, 0, SC_BODY, 0], ['sac', 'body', 0, 0.3, -0.18], ['wL', 'body', 0.05, 0.42, 0.18], ['wR', 'body', -0.05, 0.42, 0.18],
    ['head', 'body', 0, 0.28, 0.24], ['jL', 'head', 0.13, 0.18, 0.44], ['jR', 'head', -0.13, 0.18, 0.44],
    ...SC_LEGS.map((l, i) => ['l' + i, 'body', l.x, 0.24, l.z]),
  ];
  SG = bakeModel(table, 0.026, (g, I, B) => {
    // what is inside
    g.on(I.sac, B.sac, () => {
      g.sph(0.3, 10, 8, { p: [0, 0, -0.08], s: [1.12, 0.94, 1.4], c: [GLOW.mid, GLOW.core], ink: 0.8 });
      g.sph(0.17, 8, 6, { p: [0, 0.155, -0.06], s: [1, 0.86, 1.7], c: GLOW.hot, ink: 0 });
      g.sph(0.1, 7, 5, { p: [0.09, -0.16, -0.42], s: [1, 1.5, 1], c: [GLOW.deep, GLOW.mid], ink: 0.6 });      // and what hangs out of it
    });
    // the pod: a hard bright edge along the seam, a ridge out along the shoulder
    for (const s of [1, -1]) g.on(I[s > 0 ? 'wL' : 'wR'], null, () => {
      const us = [0, 0.05, 0.14, 0.27, 0.42, 0.58, 0.74, 0.88, 0.96, 1], fn = half(s);
      g.shell(fn, us, 12, { v: SHELL });
      const line = (t, k) => us.map((u) => { const q = fn(u, s > 0 ? (2 - t) * PI : t * PI); return [q[0] * k, q[1] + 0.008, q[2]]; });
      g.sweep(line(0.94, 1), (t) => 0.017 * Math.sin(PI * clamp01(t * 0.95 + 0.04)) + 0.003, { sides: 4, v: 0.62, sm: false, ink: 0 });
      for (const [th, w] of [[0.3, 0.024], [0.6, 0.02]]) g.sweep(line(th, 1.015), (t) => w * Math.sin(PI * clamp01(t * 0.96 + 0.03)) + 0.003, { sides: 4, v: 0.36, sm: false, ink: 0 });      // two grooves down it
    });
    // the wedge
    g.on(I.head, null, () => {
      g.loft([[0, 0.31, 0.14, 0.24, 0.85, 1.5], [0, 0.31, 0.28, 0.25, 0.72, 1.5], [0, 0.25, 0.44, 0.19, 0.5, 1.55], [0, 0.19, 0.57, 0.07, 0.4, 2.6], [0, 0.17, 0.63, 0.012, 0.5, 9]], { n: 9, sides: 10, v: SHELL + 0.05, capA: true });
      g.sweep([[0, 0.51, 0.18], [0, 0.49, 0.32], [0, 0.35, 0.46], [0, 0.22, 0.58]], (t) => 0.026 * (1 - t) + 0.005, { sides: 4, v: 0.66, sm: false, ink: 0 });
      for (const s of [1, -1]) g.sweep([[s * 0.36, 0.33, 0.2], [s * 0.35, 0.29, 0.34], [s * 0.27, 0.235, 0.46], [s * 0.15, 0.2, 0.55]], (t) => 0.026 * Math.sin(PI * clamp01(0.15 + t * 0.85)) + 0.004, { sides: 4, c: GLOW.core, sm: false, ink: 0.5 });      // light in the seam between the wedge and what it covers
    });
    for (const s of [1, -1]) g.on(I[s > 0 ? 'jL' : 'jR'], null, () => {
      g.sweep([[s * 0.13, 0.17, 0.44], [s * 0.25, 0.14, 0.56], [s * 0.25, 0.13, 0.7], [s * 0.14, 0.12, 0.83], [s * 0.02, 0.12, 0.88]], 1, { sides: 4, up: [0, 1, 0], flat: (t) => [0.03 * (1 - t) + 0.006, 0.055 * Math.pow(1 - t, 0.6) + 0.005], v: [0.16, 0.86], sm: false });
    });
    // six blades to run on
    SC_LEGS.forEach((l, i) => g.on(I['l' + i], B['l' + i], () => {
      const c = Math.cos(l.yaw), n = Math.sin(l.yaw), P = (r, y) => [l.s * r * c, y, r * n];
      g.sweep([P(0, 0), P(0.13, 0.05), P(0.24, 0.03), P(0.31, -0.1), P(0.37, -0.25)], 1, { sides: 4, up: [0, 1, 0], flat: (t) => [0.055 * (1 - t) + 0.008, 0.045 * (1 - t) + 0.008], v: (t) => (t < 0.6 ? SHELL : 0.75), sm: false });
    }));
  }, { hide: 0.05, dye: 'resin', gloss: 0.9 });
  return SG;
}
