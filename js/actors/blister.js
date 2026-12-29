// The Blister: a sac of poison, as clear as an egg, held in a hand of black bone and carried about on three stilts. Things hang
// in it that are not finished. It has no eyes and no front; what it does have is a mouth on top, drawn shut, and it will not hold for ever.
//
// Local frame: +Z forward, +Y up. About a metre and a quarter high.

import { clamp01, lerp } from '../core/util.js';
import { bakeModel } from './rig.js';

const PI = Math.PI;
export const BL_BODY = 0.62;
export const BL_LEGS = [PI / 2 - 1.05, PI / 2 + 1.05, -PI / 2].map((a) => ({ a, c: Math.cos(a), s: Math.sin(a) }));
const wide = (u) => 0.385 * Math.pow(Math.sin(PI * Math.pow(clamp01(0.05 + 0.9 * u), 0.86)), 0.62) + 0.012;
const sac = (u, a) => { const r = wide(u) * (1 + 0.045 * Math.cos(6 * a + 0.5) * Math.sin(PI * u)); return [Math.sin(a) * r, 0.46 + 0.78 * u, Math.cos(a) * r]; };

let BM = null;
export function blisterModel() {
  if (BM) return BM;
  const table = [['body', null, 0, BL_BODY, 0], ['sac', 'body', 0, 0.7, 0], ['lip', 'sac', 0, 1.2, 0]];
  BL_LEGS.forEach((l, i) => table.push(['u' + i, 'body', l.c * 0.2, 0.58, l.s * 0.2], ['l' + i, 'u' + i, l.c * 0.6, 0.99, l.s * 0.6]));
  BM = bakeModel(table, 0.022, (g, I) => {
    g.on(I.sac, null, () => {
      g.shell(sac, [0, 0.05, 0.12, 0.22, 0.34, 0.46, 0.58, 0.7, 0.8, 0.88, 0.95, 1], 20, { v: [0.98, 0.56], dye: 'fume', tol: 0.03 });
      // what is growing in it
      // what is growing in it: curled up, head to tail, with one spot that is going to be an eye
      for (const [u0, a0, k, way] of [[0.5, 0.42, 1, 1], [0.56, 2.45, 0.92, -1], [0.48, 4.5, 1, 1]]) {
        const P = [0, 0.7, 1.4, 2.1, 2.8, 3.5, 4.2].map((q) => { const r = 0.155 * k * (1 - q * 0.04), u = u0 + (Math.sin(q + 0.9) * r) / 0.8; return [u, a0 + (way * Math.cos(q + 0.9) * r) / wide(u)]; });
        g.ribbon(sac, P, (t) => k * (0.062 * Math.pow(Math.sin(PI * (0.03 + 0.95 * Math.pow(t, 0.72))), 0.7) * (1 - 0.72 * t) + 0.005), { n: 20, across: 2, v: 0.1, dye: 'fume', lift: 0.008, ink: 0 });
        const [u, a] = P[0]; g.ribbon(sac, [[u - 0.01, a - 0.03 * way], [u + 0.035, a - 0.1 * way]], (t) => 0.017 * Math.sin(PI * (0.12 + 0.76 * t)), { n: 5, v: 1, dye: 'fume', lift: 0.016, ink: 0 });
      }
      // veins
      for (let i = 0; i < 5; i++) { const a = i * 1.257 + 1.15; g.ribbon(sac, [[0.1, a], [0.32, a + 0.16], [0.54, a - 0.1], [0.78, a + 0.12]], (t) => 0.014 * (1 - 0.7 * t), { n: 12, v: 0.4, dye: 'fume', lift: 0.007, ink: 0 }); }
      // wet: light on the side it comes from
      for (const a of [-1.2, 0.9, 3.0]) g.ribbon(sac, [[0.7, a - 0.25], [0.79, a], [0.84, a + 0.4]], (t) => 0.017 * Math.sin(PI * (0.06 + 0.88 * t)), { n: 9, v: 1, dye: 'fume', lift: 0.012, ink: 0 });
    });
    g.on(I.lip, null, () => {
      g.torus(0.082, 0.036, 7, 16, { p: [0, 1.225, 0], r: [PI / 2, 0, 0], v: 0.46, dye: 'gum' }); g.cyl(0.07, 0.07, 0.02, 12, { p: [0, 1.232, 0], v: 0.05, dye: 'ichor', ink: 0 });
      for (let k = 0; k < 6; k++) { const a = (k / 6) * PI * 2, c = Math.cos(a), s = Math.sin(a); g.sweep([[c * 0.1, 1.23, s * 0.1], [c * 0.075, 1.29, s * 0.075], [c * 0.014, 1.305, s * 0.014]], (t) => 0.024 * (1 - t) + 0.006, { sides: 5, v: [0.5, 0.95], dye: 'bone', ink: 0.6 }); }
    });
    // the hand that holds it
    g.on(I.body, null, () => {
      g.shell((u, a) => { const r = lerp(0.05, 0.285, Math.pow(u, 0.6)); return [Math.sin(a) * r, 0.37 + 0.27 * u, Math.cos(a) * r]; }, [0, 0.1, 0.3, 0.6, 1], 14, { v: 0.24, dye: 'ichor' });
      g.sph(0.1, 9, 7, { p: [0, 0.4, 0], s: [1, 1.3, 1], v: 0.3, dye: 'ichor' });
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * PI * 2 + 0.26, c = Math.cos(a), s = Math.sin(a), hi = k % 2 ? 1 : 0.86, P = (r, y) => [c * r, y, s * r];
        g.sweep([P(0.2, 0.5), P(0.35, 0.62), P(0.415, 0.8), P(0.405, 0.98 * hi), P(0.3, 1.13 * hi), P(0.2, 1.2 * hi)], (t) => 0.05 * (1 - t) ** 0.8 + 0.011, { sides: 6, v: [0.26, 0.62], dye: 'ichor', gloss: 0.6 });
        for (const [r, y] of [[0.415, 0.8], [0.4, 0.99 * hi]]) g.sph(0.045, 7, 5, { p: P(r, y), v: 0.5, dye: 'ichor', ink: 0.6 });
      }
    });
    // three stilts: up to the knee, and down to a point
    BL_LEGS.forEach((l, i) => {
      const P = (r, y) => [l.c * r, y, l.s * r];
      g.on(I['u' + i], null, () => {
        g.sph(0.082, 8, 6, { p: P(0.23, 0.57), v: 0.34, dye: 'ichor' }); g.sweep([P(0.2, 0.55), P(0.36, 0.77), P(0.5, 0.93), P(0.6, 0.99)], (t) => 0.066 - 0.016 * t, { sides: 7, v: [0.24, 0.44], dye: 'ichor', gloss: 0.6 });
      });
      g.on(I['l' + i], null, () => {
        g.sph(0.074, 8, 6, { p: P(0.6, 0.99), s: [1, 1.15, 1], v: 0.62, dye: 'gum' });
        g.sweep([P(0.6, 0.99), P(0.69, 0.74), P(0.7, 0.42), P(0.73, 0.02)], (t) => 0.054 * (1 - t) ** 0.7 + 0.008, { sides: 6, v: [0.9, 0.24], dye: 'ichor', gloss: 0.6 });
        g.sweep([P(0.655, 0.93), P(0.75, 0.86), P(0.79, 0.74)], (t) => 0.026 * (1 - t) + 0.006, { sides: 5, v: 0.8, dye: 'bone', ink: 0.6 });          // a spur behind the knee
      });
    });
  }, { hide: 0.04 });
  return BM;
}
