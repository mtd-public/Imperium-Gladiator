// The Gatebreaker: bred in the dark for one thing. It has never needed eyes and has none, only a shield of bone where a face
// should be, two horns that close round it, and whiskers with which it feels the ground. Its hide is the colour of tallow,
// thin enough for the veins to show; when it is about to run, the blood behind its gills lights up through the skin.
// It belongs to somebody: there is an iron collar on it, and three bars of paint on each flank.
//
// Local frame: +Z forward, +Y up, as for every beast.

import { Geo } from '../core/gfx.js';
import { ACCENT } from '../config.js';
import { clamp01, lerp, TAU } from '../core/util.js';
import { bakeModel } from './rig.js';
import { cr, ringAt, pw } from './tiger.js';

const PI = Math.PI, HALF = PI / 2, RAD = PI / 180, LIT = ACCENT.vita;
export const R_BODY = 1.42;
const HEAD = [0, 1.42, 1.2];
// key rings of the trunk: z, centre height, half width, height above and depth below the centre
const TRUNK = [
  [-1.66, 1.02, 0.04, 0.04, 0.04], [-1.5, 1.08, 0.33, 0.29, 0.36], [-1.12, 1.17, 0.55, 0.48, 0.53], [-0.66, 1.24, 0.6, 0.56, 0.56], [-0.16, 1.36, 0.76, 0.76, 0.64],
  [0.3, 1.48, 0.95, 1.05, 0.74], [0.7, 1.52, 0.98, 1.02, 0.78], [1.04, 1.44, 0.8, 0.74, 0.72], [1.3, 1.36, 0.5, 0.42, 0.5], [1.42, 1.32, 0.06, 0.06, 0.06],
];
const trunk = (z, a) => { const [cy, w, t, b] = ringAt(TRUNK, z), c = Math.cos(a), s = Math.sin(a); return [w * pw(c, 0.92), cy + (s > 0 ? t * pw(s, 1.06) : b * pw(s, 0.9)), z]; };
// a smooth line through a few points
const along = (K, n) => Array.from({ length: n + 1 }, (_, i) => { const f = (i / n) * (K.length - 1), k = Math.min(K.length - 2, Math.floor(f)), u = f - k, at = (q) => K[Math.max(0, Math.min(K.length - 1, q))]; return [0, 1, 2].map((q) => cr(at(k - 1)[q], at(k)[q], at(k + 1)[q], at(k + 2)[q], u)); });

// Its skull, alive or on a wall. o: { plate, horn: dyes; v: how light; lit: what add() takes for the slits, if something shines in them }
const FACE = [[-0.66, 0.42, 0.3, 0.26, 0.24], [-0.46, 0.42, 0.62, 0.5, 0.42], [-0.1, 0.34, 0.86, 0.64, 0.56], [0.3, 0.2, 0.94, 0.66, 0.62], [0.68, 0.0, 0.88, 0.62, 0.56], [0.96, -0.2, 0.7, 0.5, 0.42], [1.12, -0.34, 0.44, 0.32, 0.26], [1.17, -0.4, 0.04, 0.04, 0.04]];
const face = (z, a) => { const [cy, w, t, b] = ringAt(FACE, z), c = Math.cos(a), s = Math.sin(a); return [w * pw(c, 0.72), cy + (s > 0 ? t * pw(s, 0.86) : b * pw(s, 0.8)), z]; };
export function ramSkull(g, o = {}) {
  const plate = o.plate || 'chalk', horn = o.horn || 'bone', v = o.v ?? 0.66, hv = o.hv ?? v - 0.2, zs = []; for (let i = 0; i <= 20; i++) zs.push(lerp(-0.66, 1.17, i / 20));
  g.shell(face, zs, 24, { v, dye: plate });
  // ridges, the middle one like the ram of a ship
  g.sweep(along([[0, 0.9, -0.52], [0, 1.08, -0.1], [0, 0.98, 0.34], [0, 0.66, 0.76], [0, 0.16, 1.1], [0, -0.34, 1.24]], 16), (t) => 0.15 * (1 - 0.3 * t), { sides: 6, flat: [1.1, 0.72], v: v + 0.1, dye: plate, sm: false, capA: true, capB: true });
  for (const s of [-1, 1]) {
    g.sweep(along([[s * 0.56, 0.78, -0.4], [s * 0.64, 0.86, 0.0], [s * 0.62, 0.72, 0.42], [s * 0.5, 0.36, 0.82], [s * 0.3, -0.06, 1.06]], 12), (t) => 0.1 * Math.sin(PI * (0.14 + 0.78 * t)) + 0.01, { sides: 5, flat: [1, 0.8], v: v + 0.05, dye: plate, sm: false, capA: true, capB: true });
    // slits, where a face has eyes and a mouth: it breathes through all of them
    for (let k = 0; k < 4; k++) {
      const P = [[0.16 + k * 0.2, 34 - k * 3], [0.24 + k * 0.2, 14 - k * 3], [0.26 + k * 0.2, -10 - k * 2]].map(([z, d]) => [z, (s > 0 ? d : 180 - d) * RAD]), h = 0.062 - k * 0.006, H = (t) => h * Math.pow(Math.max(0, Math.sin(PI * t)), 0.6);
      g.ribbon(face, P, (t) => H(t) + 0.022 * Math.min(1, H(t) * 60), { v: 0.04, dye: 'maw', n: 9, lift: 0.008, ink: 0 });
      if (o.lit) { g.ribbon(face, P, (t) => H(t) * 0.8, { c: LIT.mid, n: 9, lift: 0.018, ink: 0, ...o.lit }); g.ribbon(face, P, (t) => H(t) * 0.38, { c: LIT.hot, n: 9, lift: 0.026, ink: 0, ...o.lit }); }
    }
    // the horns come out behind it, go wide, and close in front of it like the arms of a wrestler
    const H = along([[s * 0.6, 0.5, -0.36], [s * 1.12, 0.74, -0.4], [s * 1.62, 0.66, -0.02], [s * 1.78, 0.34, 0.58], [s * 1.6, 0.0, 1.16], [s * 1.16, -0.16, 1.6], [s * 0.74, -0.1, 1.76]], 26);
    g.sweep(H, (t, i) => (0.33 * Math.pow(1 - t, 0.62) + 0.012) * (i % 2 && t < 0.72 ? 1.07 : 1), { sides: 9, v: (t) => hv + 0.36 * t * t, dye: horn, capA: true, capB: true });
    g.sph(0.3, 9, 7, { p: [s * 0.62, 0.5, -0.36], s: [1, 1, 0.9], v: v - 0.1, dye: plate });
    // the hinge of the jaw, and the hook on it
    g.sweep(along([[s * 0.66, -0.1, -0.1], [s * 0.62, -0.46, 0.24], [s * 0.46, -0.72, 0.7], [s * 0.3, -0.72, 1.06]], 10), (t) => 0.17 * (1 - 0.7 * t), { sides: 7, flat: [1, 0.7], v: v - 0.06, dye: plate, capA: true, capB: true });
  }
  // what it has run into
  for (const [z, d, l, r] of [[0.5, 78, 0.2, 0.6], [0.74, 62, 0.16, -0.5], [0.4, 108, 0.17, -0.8], [0.84, 104, 0.14, 0.3], [0.62, 128, 0.18, 0.9], [0.2, 66, 0.16, 0.2]]) g.ribbon(face, [[z - l * Math.cos(r) * 0.5, (d - l * Math.sin(r) * 60) * RAD], [z + l * Math.cos(r) * 0.5, (d + l * Math.sin(r) * 60) * RAD]], (t) => 0.02 * Math.sin(PI * t) + 0.002, { v: v - 0.34, dye: plate, n: 5, lift: 0.006, ink: 0 });
}

let RG = null, SADDLE = null;
export function ramModel() {
  if (RG) return RG;
  const at = (o, p) => [o[0] + p[0], o[1] + p[1], o[2] + p[2]];
  const table = [
    ['body', null, 0, R_BODY, 0], ['fore', 'body', 0, R_BODY, 0], ['hind', 'body', 0, R_BODY, 0], ['gill', 'fore', 0, R_BODY, 0],      // gill and slit: the light in it. Drawn in a little, it has gone out
    ['head', 'fore', ...HEAD], ['slit', 'head', ...HEAD], ['wL', 'head', ...at(HEAD, [0.3, -0.5, 0.8])], ['wR', 'head', ...at(HEAD, [-0.3, -0.5, 0.8])], ['chain', 'fore', 0, 0.78, 1.04],
    ['FLh', 'fore', 0.74, 1.46, 0.68], ['FLk', 'FLh', 0.92, 0.76, 0.74], ['FRh', 'fore', -0.74, 1.46, 0.68], ['FRk', 'FRh', -0.92, 0.76, 0.74],
    ['HLh', 'hind', 0.44, 1.16, -1.02], ['HLk', 'HLh', 0.52, 0.64, -0.88], ['HRh', 'hind', -0.44, 1.16, -1.02], ['HRk', 'HRh', -0.52, 0.64, -0.88],
    ['tail0', 'hind', 0, 1.2, -1.5], ['tail1', 'tail0', 0, 1.0, -1.96],
  ];
  RG = bakeModel(table, 0.036, (g, I, B) => {
    const HIDE = 0.7, FOLD = 0.46;
    const mix = (x, y, z) => (z < -0.3 ? [I.hind, I.hind, 0] : z > 0.3 ? [I.fore, I.fore, 0] : [I.hind, I.fore, (z + 0.3) / 0.6]), skin = { bw: mix };
    const swell = (h, k = 0.7) => (t) => h * Math.pow(Math.max(0, Math.sin(PI * t)), k);
    const both = (list, fn) => { for (const s of [1, -1]) fn(list.map(([z, d]) => [z, (s > 0 ? d : 180 - d) * RAD]), s); };
    // ---- the trunk: all of it stands behind the shoulders, and pushes ----
    const zs = []; for (let i = 0; i <= 32; i++) zs.push(lerp(-1.66, 1.42, i / 32));
    const m0 = g.count; g.shell(trunk, zs, 22, { v: HIDE, ...skin });
    g.paint((x, y, z, nx, ny) => (ny < -0.55 ? [0.5, 'gum'] : undefined), m0);
    // folds where the hide is too big for it
    for (const [z, d0, d1, w] of [[1.0, 74, -50, 0.05], [0.12, 80, -30, 0.045], [-0.1, 70, -46, 0.035], [-0.98, 76, -40, 0.045], [-1.18, 60, -30, 0.032]]) both([[z + 0.05, d0], [z, lerp(d0, d1, 0.4)], [z + 0.02, lerp(d0, d1, 0.7)], [z + 0.1, d1]], (P) => { g.ribbon(trunk, P, swell(w), { v: FOLD, n: 12, lift: 0.008, ...skin }); g.ribbon(trunk, P.map(([q, a]) => [q - 0.05, a]), swell(w * 0.5), { v: HIDE + 0.12, n: 12, lift: 0.012, ink: 0, ...skin }); });
    // veins
    both([[-0.2, 58], [-0.42, 30], [-0.6, 8], [-0.92, -8]], (P) => g.ribbon(trunk, P, (t) => 0.02 * (1 - t) + 0.006, { v: 0.36, dye: 'tyrian', n: 12, lift: 0.01, ink: 0, ...skin }));
    both([[-0.42, 30], [-0.4, 12], [-0.52, -14]], (P) => g.ribbon(trunk, P, (t) => 0.014 * (1 - t) + 0.005, { v: 0.36, dye: 'tyrian', n: 8, lift: 0.01, ink: 0, ...skin }));
    both([[-0.6, 8], [-0.78, 20], [-0.98, 26]], (P) => g.ribbon(trunk, P, (t) => 0.014 * (1 - t) + 0.005, { v: 0.36, dye: 'tyrian', n: 8, lift: 0.01, ink: 0, ...skin }));
    // whose it is: three bars across the flank, painted with the flat of a hand
    for (let k = 0; k < 3; k++) both([[-0.36 - k * 0.27, 66 - k * 4], [-0.42 - k * 0.27, 40], [-0.4 - k * 0.27, 16 - k * 6]], (P) => { const bar = (lift) => g.ribbon(trunk, P, (t) => 0.075 * Math.pow(Math.max(0, Math.sin(PI * (0.08 + 0.84 * t))), 0.3), { v: 0.5, dye: 'fuchsia', n: 9, across: 2, lift, ink: 0, ...skin }); g.fine(() => bar(0.016)); g.coarse(() => bar(0.055)); });
    // the gills behind the shoulder
    for (let k = 0; k < 5; k++) both([[0.02 - k * 0.12, -2], [-0.05 - k * 0.12, -18], [-0.02 - k * 0.12, -36]], (P) => { const H = swell(0.034 - k * 0.003, 0.6); g.ribbon(trunk, P, (t) => H(t) + 0.018 * Math.min(1, H(t) * 80), { v: 0.06, dye: 'maw', n: 9, lift: 0.012, ink: 0, ...skin }); g.ribbon(trunk, P, H, { c: LIT.mid, n: 9, lift: 0.02, ink: 0, bone: I.gill }); });
    // scutes along the back, laid like tiles, the greatest over the shoulders
    for (let k = 0; k < 10; k++) { const z = lerp(1.0, -1.36, k / 9), p = trunk(z, HALF), h = 0.15 + 0.15 * Math.sin(PI * Math.min(1, (k + 1.6) / 9)); g.cone(h * 0.95, h * 1.5, 4, { p: [0, p[1] + h * 0.18, z - 0.06], r: [-0.95, PI / 4, 0], s: [1, 1, 0.8], v: [0.2, 0.42], dye: 'husk', sm: false, bw: mix, ink: 0.8 }); }
    // two hoses from the nape to the hips, that something is pumped through
    for (const s of [1, -1]) { const P = along([1.14, 0.8, 0.3, -0.2, -0.7, -1.2].map((z, i) => { const q = trunk(z, (90 - s * [30, 26, 25, 27, 30, 40][i]) * RAD), k = [1.0, 1.05, 1.05, 1.05, 1.05, 0.98][i]; return [q[0] * k, 1.4 + (q[1] - 1.4) * k, z]; }), 30); g.sweep(P, (t, i) => (i % 2 ? 0.085 : 0.062), { sides: 7, v: (t, i) => (i % 2 ? 0.44 : 0.3), dye: 'gum', ink: 0.7, bones: (t, i) => mix(0, 0, P[i][2]), capA: true, capB: true }); }
    // ---- collar, ring and the end of a chain ----
    g.on(I.fore, null, () => {
      g.torus(0.74, 0.1, 7, 30, { p: [0, 1.36, 1.1], r: [0.12, 0, 0], s: [1.02, 1.06, 1.3], v: 0.42, dye: 'iron' });
      for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.35; g.cone(0.07, 0.24, 5, { p: [Math.cos(a) * 0.86, 1.36 + Math.sin(a) * 0.9, 1.1], r: [0, 0, a - HALF], v: 0.6, dye: 'iron' }); }
    });
    g.on(I.chain, B.chain, () => { for (let i = 0; i < 4; i++) g.torus(0.085, 0.03, 5, 11, { p: [0, -0.1 - i * 0.155, 0], r: [0, i % 2 ? HALF : 0, 0], s: [0.85, 1.25, 1], v: 0.5, dye: 'iron', ink: 0.6 }); });
    // ---- the head ----
    g.on(I.head, B.head, () => {
      g.loft([[0, 0.02, -0.5, 0.62, 1.05, 1], [0, 0.04, -0.2, 0.66, 1.05, 0.95], [0, 0, 0.16, 0.5, 1.05, 0.95]], { n: 6, sides: 14, v: FOLD, dye: 'gum', up: [0, 1, 0] });
      ramSkull(g, { plate: 'chalk', horn: 'husk', v: 0.8, hv: 0.5, lit: { bone: I.slit } });
      g.sph(0.44, 12, 8, { p: [0, -0.42, 0.44], s: [1.05, 0.6, 1.35], v: 0.34, dye: 'gum' });        // the soft of the mouth, under the shield
    });
    // whiskers: three to a side, down to the ground and forward
    for (const s of [1, -1]) g.on(I[s > 0 ? 'wL' : 'wR'], B.head, () => { for (let k = 0; k < 3; k++) { const x = s * (0.16 + k * 0.17), z = 0.86 - k * 0.12; g.sweep(along([[x, -0.52, z], [x + s * 0.12, -0.82, z + 0.26], [x + s * (0.24 + k * 0.1), -1.1, z + 0.52 - k * 0.1], [x + s * (0.42 + k * 0.16), -1.24, z + 0.86 - k * 0.26]], 10), (t) => 0.045 * (1 - t) + 0.008, { sides: 5, v: [0.5, 0.24], dye: 'gum', ink: 0.6, capB: true }); } });
    // ---- the legs: two gateposts in front, and behind them what does the pushing ----
    const hingeY = (a, b, y0, h = 0.12) => (p) => { const w = clamp01((y0 + h - p[1]) / (2 * h)); return w <= 0 ? a : w >= 1 ? b : [a, b, w]; };
    const nails = (bone, x, z, r, s) => { for (const q of [-0.62, 0, 0.62]) { const a = q + s * 0.12; g.sph(r * 0.42, 8, 6, { p: [x + Math.sin(a) * r * 0.92, 0.12, z + Math.cos(a) * r * 0.92], s: [1, 0.85, 0.8], v: 0.2, dye: 'husk', bone, ink: 0.8 }); } };
    for (const s of [1, -1]) {
      const n = s > 0 ? 'L' : 'R', fh = B['F' + n + 'h'], fk = B['F' + n + 'k'], hh = B['H' + n + 'h'], hk = B['H' + n + 'k'];
      g.loft([[s * 0.56, 1.86, 0.62, 0.3, 0.8, 1.1], [s * 0.76, 1.56, 0.66, 0.46, 0.82, 1.08], [s * 0.9, 1.18, 0.7, 0.4, 0.86, 1.06], [fk[0], fk[1] + 0.06, fk[2], 0.29], [fk[0] + s * 0.02, 0.46, fk[2] + 0.03, 0.27], [fk[0] + s * 0.03, 0.2, fk[2] + 0.05, 0.31], [fk[0] + s * 0.03, 0.03, fk[2] + 0.06, 0.35]], { n: 19, sides: 11, v: HIDE, capA: true, capB: true, bones: hingeY(I['F' + n + 'h'], I['F' + n + 'k'], fk[1]) });
      for (const [y, r] of [[fk[1] + 0.02, 0.3], [fk[1] - 0.13, 0.285]]) g.torus(r, 0.035, 5, 16, { p: [fk[0] + s * 0.01, y, fk[2]], r: [HALF, 0, 0], v: FOLD, bone: I['F' + n + 'k'], ink: 0.5 });
      nails(I['F' + n + 'k'], fk[0] + s * 0.03, fk[2] + 0.08, 0.34, s);
      // a plate on the shoulder, with a ring through it
      g.on(I['F' + n + 'h'], null, () => { g.sph(0.44, 12, 8, { p: [s * 0.95, 1.66, 0.66], s: [0.42, 0.86, 1.05], r: [0, 0, s * 0.28], v: [0.2, 0.44], dye: 'husk' }); g.torus(0.12, 0.034, 5, 12, { p: [s * 1.16, 1.5, 0.72], r: [0.2, HALF, 0], v: 0.6, dye: 'iron', ink: 0.6 }); });
      g.loft([[s * 0.34, 1.46, -0.98, 0.24, 0.8, 1.1], [s * 0.44, 1.2, -1.02, 0.36, 0.82, 1.12], [s * 0.5, 0.9, -0.94, 0.29, 0.86, 1.1], [hk[0], hk[1], hk[2], 0.2], [hk[0], 0.4, hk[2] - 0.12, 0.165], [hk[0] + s * 0.01, 0.18, hk[2] - 0.1, 0.21], [hk[0] + s * 0.01, 0.03, hk[2] - 0.08, 0.24]], { n: 19, sides: 10, v: HIDE, capA: true, capB: true, bones: hingeY(I['H' + n + 'h'], I['H' + n + 'k'], hk[1]) });
      nails(I['H' + n + 'k'], hk[0] + s * 0.01, hk[2] - 0.06, 0.235, s);
    }
    // ---- the tail: a rope with a knot at the end ----
    const tp = along([[0, 1.24, -1.4], [0, 1.16, -1.66], [0, 0.98, -1.98], [0, 0.72, -2.2], [0, 0.5, -2.28]], 14);
    g.sweep(tp, (t) => 0.13 * (1 - t) + 0.05, { sides: 7, v: HIDE - 0.08, bones: (t) => (t < 0.42 ? I.tail0 : t > 0.6 ? I.tail1 : [I.tail0, I.tail1, (t - 0.42) / 0.18]) });
    g.sph(0.15, 9, 7, { p: [0, 0.44, -2.29], s: [0.9, 1.3, 0.9], v: 0.3, dye: 'husk', bone: I.tail1 });
  }, { hide: 0.3, dye: 'pallor', gloss: 0.35 });
  return RG;
}

// tack for one that is waiting to be ridden, and for the one its master rides (body-bone space)
export function ramSaddle() {
  if (SADDLE) return SADDLE;
  const g = new Geo({ ink: 0.03, smooth: true, dye: 'leather' }), y = 1.06;
  for (const z of [0.36, -0.12]) g.torus(1, 0.045, 4, 26, { p: [0, z > 0 ? 0.1 : -0.02, z], s: [z > 0 ? 1.0 : 0.82, z > 0 ? 0.95 : 0.78, 1.6], v: 0.14, ink: 0.6 });
  g.loft([[0, 0.12, 0.62, 1.02, 1.01, 1.0], [0, 0.1, 0.36, 1.0, 1.02, 1.01], [0, 0.04, 0.06, 0.92, 1.0, 1.0], [0, -0.02, -0.2, 0.8, 1.02, 1.0]], { n: 9, sides: 18, v: 0.34, dye: 'fuchsia', up: [0, 1, 0] });
  g.sph(0.36, 12, 7, { p: [0, y + 0.02, 0.2], s: [0.95, 0.42, 1.2], v: 0.4 });
  g.torus(0.22, 0.055, 6, 14, { p: [0, y + 0.08, 0.6], r: [0.3, 0, 0], v: 0.66, dye: 'brass' }, PI); g.torus(0.26, 0.06, 6, 14, { p: [0, y + 0.06, -0.2], r: [-0.34, 0, 0], v: 0.66, dye: 'brass' }, PI);
  for (const s of [-1, 1]) { g.sweep([[s * 0.4, y - 0.1, 0.24], [s * 0.78, y - 0.36, 0.26], [s * 1.0, y - 0.72, 0.26]], 0.03, { sides: 4, v: 0.12, ink: 0.5 }); g.torus(0.1, 0.022, 4, 10, { p: [s * 1.02, y - 0.84, 0.26], r: [0, HALF, 0], v: 0.7, dye: 'brass', ink: 0.5 }); }
  SADDLE = g.build();
  return SADDLE;
}
