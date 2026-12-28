// The exo-skeleton: a black iron frame with a reactor on its spine, that closes round whoever steps into it. It is bound to
// the same bones as the gladiator (humanoid.js), so every blow, roll and saddle works in it unchanged. Three layers, each one
// mesh, torn off one after another as it is hurt:
//   0 frame    spine, reactor, struts, fists and feet: goes last
//   1 limbs    plates on forearm, thigh and shin
//   2 trunk    breastplate and the great shoulders: goes first

import { Geo } from '../core/gfx.js';
import { ACCENT } from '../config.js';
import { lerp } from '../core/util.js';
import { boneIndex, bonePos, brawn } from './rig.js';

const PI = Math.PI, L = ACCENT.las;
const cache = new WeakMap();

// the three layers for a body, given its bone table (cached with the table)
export function exoLayers(table) {
  let M = cache.get(table);
  if (!M) { const I = boneIndex(table), B = bonePos(table); M = [frame, limbs, trunk].map((fn) => { const g = new Geo({ ink: 0.024, smooth: true, skin: true, gloss: 0.8, dye: 'iron' }); fn(g, I, B); return brawn(g, table).build(); }); cache.set(table, M); }
  return M;
}
const PLATE = { dye: 'hero', v: 0.62 }, EDGE = { dye: 'bone', v: 0.86 }, IRON = { dye: 'iron', v: 0.26 }, BRASS = { dye: 'brass', v: 0.62 };

function frame(g, I, B) {
  // a spine of plates down the back, and the reactor on it, burning in the gladiator's own colour
  g.on(I.chest, B.chest, () => {
    for (let k = 0; k < 4; k++) g.box(0.15 - k * 0.014, 0.085, 0.1, { p: [0, 0.27 - k * 0.1, -0.215 + Math.abs(k - 1) * 0.012], ...IRON, sm: false });
    g.box(0.52, 0.085, 0.11, { p: [0, 0.25, -0.2], ...IRON, sm: false });
    g.cyl(0.15, 0.17, 0.17, 12, { p: [0, 0.12, -0.32], r: [PI / 2, 0, 0], ...IRON });
    g.torus(0.145, 0.032, 6, 16, { p: [0, 0.12, -0.405], ...BRASS });
    g.sph(0.115, 10, 7, { p: [0, 0.12, -0.4], s: [1, 1, 0.45], c: [L.mid, L.hot], ink: 0 });
    for (const s of [-1, 1]) {      // two jets, that push a roll along
      g.cyl(0.075, 0.055, 0.2, 10, { p: [s * 0.2, 0.06, -0.31], r: [-0.55, 0, s * 0.2], ...IRON });
      g.cyl(0.085, 0.085, 0.045, 10, { p: [s * 0.222, -0.045, -0.365], r: [-0.55, 0, s * 0.2], ...BRASS });
      g.sph(0.055, 7, 5, { p: [s * 0.226, -0.068, -0.38], s: [1, 0.5, 1], c: [L.mid, L.core], ink: 0 });
      g.sweep([[s * 0.2, 0.13, -0.3], [s * 0.29, 0.25, -0.24], [s * 0.3, 0.29, -0.06]], 0.024, { sides: 6, band: (i) => (i % 2 ? 0.2 : 0.45), dye: 'iron' });       // hoses to the shoulders
    }
    // the collar that holds the head up
    g.sweep([[-0.2, 0.31, 0.06], [-0.2, 0.36, -0.08], [-0.1, 0.42, -0.17], [0.1, 0.42, -0.17], [0.2, 0.36, -0.08], [0.2, 0.31, 0.06]], 0.036, { sides: 5, ...IRON });
  });
  g.on(I.head, B.head, () => {      // one band of glass across the eyes
    g.sweep([[-0.158, 0.15, -0.02], [-0.142, 0.15, 0.12], [0, 0.148, 0.195], [0.142, 0.15, 0.12], [0.158, 0.15, -0.02]], 1, { sides: 4, up: [0, 1, 0], flat: () => [0.042, 0.02], c: [L.core, L.hot], ink: 0.8, sm: false });
    for (const s of [-1, 1]) g.cyl(0.058, 0.058, 0.05, 9, { p: [s * 0.168, 0.145, -0.03], r: [0, 0, PI / 2], ...IRON });
  });
  g.on(I.pelvis, B.pelvis, () => { g.torus(0.235, 0.042, 6, 16, { p: [0, 0.07, -0.01], r: [PI / 2, 0, 0], s: [1, 0.8, 1], ...IRON }); g.box(0.16, 0.12, 0.09, { p: [0, 0.07, -0.19], ...IRON, sm: false }); });
  for (const s of [-1, 1]) {
    const S = s < 0 ? 'R' : 'L', arm = I['arm' + S], fore = I['fore' + S], hand = I['hand' + S], th = I['thigh' + S], sh = I['shin' + S], ft = I['foot' + S];
    const a = B['arm' + S], e = B['fore' + S], w = B['hand' + S], h = B['thigh' + S], k = B['shin' + S], f = B['foot' + S], ox = s * 0.135;
    // struts down the outside of every limb, a wheel at each joint, and a piston behind it
    const strut = (bone, p, q, x, z) => { g.seg([p[0] + x, p[1] - 0.02, p[2] + z], [q[0] + x, q[1] + 0.02, q[2] + z], 0.032, 0.028, 6, { ...IRON, bone }); };
    const wheel = (bone, p, x, r) => { g.cyl(r, r, 0.075, 12, { p: [p[0] + x, p[1], p[2]], r: [0, 0, PI / 2], ...IRON, bone }); g.cyl(r * 0.52, r * 0.52, 0.095, 10, { p: [p[0] + x * 1.04, p[1], p[2]], r: [0, 0, PI / 2], ...BRASS, bone }); };
    const piston = (bone, p, q, x, z) => { const u = (n) => [lerp(p[0], q[0], n) + x, lerp(p[1], q[1], n), lerp(p[2], q[2], n) + z]; g.seg(u(0.1), u(0.6), 0.034, 0.034, 7, { ...IRON, bone }); g.seg(u(0.55), u(0.95), 0.018, 0.018, 6, { ...EDGE, bone }); };
    strut(arm, a, e, s * 0.1, -0.02); wheel(fore, e, s * 0.1, 0.07); strut(fore, e, w, s * 0.085, -0.01); piston(fore, e, w, 0, -0.09);
    strut(th, h, k, ox, 0); wheel(th, h, ox, 0.085); wheel(sh, k, s * 0.112, 0.08); strut(sh, k, f, s * 0.1, -0.02); piston(sh, k, f, 0, -0.125); piston(th, h, k, 0, -0.14);
    // a fist the size of a head, and a foot to go with it
    g.on(hand, w, () => {
      g.box(0.15, 0.17, 0.2, { p: [s * 0.022, -0.055, 0.0], ...IRON, sm: false }); g.box(0.075, 0.16, 0.215, { p: [s * 0.092, -0.062, 0.002], ...PLATE, sm: false });
      for (let n = -1; n <= 1; n++) g.box(0.13, 0.06, 0.054, { p: [s * 0.02, -0.16, n * 0.066], ...EDGE, sm: false });
      g.torus(0.082, 0.026, 5, 12, { p: [0, 0.05, 0], r: [PI / 2, 0, 0], ...BRASS });
    });
    g.on(ft, f, () => {
      g.at([0, 0, 0], [0, s * 0.16, 0], () => {
        g.loft([[0, -0.01, -0.13, 0.075, 1.05, 0.9], [0, -0.012, 0.0, 0.095, 1.08, 0.82], [0, -0.032, 0.14, 0.092, 1.05, 0.6], [0, -0.048, 0.27, 0.07, 1.05, 0.44]], { n: 9, sides: 9, v: 0.26, dye: 'iron', capA: true, capB: true });
        for (const t of [-1, 1]) g.box(0.075, 0.05, 0.13, { p: [t * 0.048, -0.056, 0.29], r: [0, t * 0.12, 0], ...EDGE, sm: false });
        g.box(0.085, 0.05, 0.1, { p: [0, -0.056, -0.17], ...EDGE, sm: false });
        g.torus(0.085, 0.024, 5, 12, { p: [0, 0.055, -0.01], r: [PI / 2, 0, 0], ...BRASS });
      });
    });
  }
}
function limbs(g, I, B) {
  for (const s of [-1, 1]) {
    const S = s < 0 ? 'R' : 'L', e = B['fore' + S], w = B['hand' + S], h = B['thigh' + S], k = B['shin' + S], f = B['foot' + S];
    const at = (p, q, n, x = 0, z = 0) => [lerp(p[0], q[0], n) + x, lerp(p[1], q[1], n), lerp(p[2], q[2], n) + z];
    // forearm: a sleeve that flares to the fist, with a line of light down it
    g.loft([[...at(e, w, 0.06), 0.09], [...at(e, w, 0.4), 0.122], [...at(e, w, 0.85), 0.112]], { n: 5, sides: 10, ...PLATE, bone: I['fore' + S], capA: true, capB: true });
    g.torus(0.114, 0.022, 5, 14, { p: at(e, w, 0.84), r: [PI / 2, 0, 0], ...EDGE, bone: I['fore' + S] });
    g.seg(at(e, w, 0.2, s * 0.115, 0.03), at(e, w, 0.72, s * 0.128, 0.03), 0.018, 0.018, 5, { c: L.core, ink: 0.5, bone: I['fore' + S] });
    // thigh: a plate to the front and the outside
    g.loft([[...at(h, k, 0.12, s * 0.012, 0.03), 0.135, 1, 0.95], [...at(h, k, 0.45, s * 0.012, 0.03), 0.132, 1, 0.95], [...at(h, k, 0.76, s * 0.008, 0.025), 0.104, 1, 0.95]], { n: 6, sides: 10, ...PLATE, bone: I['thigh' + S], capA: true, capB: true });
    g.torus(0.107, 0.02, 5, 14, { p: at(h, k, 0.76, s * 0.008, 0.025), r: [PI / 2, 0, 0], ...EDGE, bone: I['thigh' + S] });
    // knee and shin: a prow
    g.octa(0.1, { p: [k[0], k[1] + 0.02, k[2] + 0.09], s: [0.95, 1.2, 0.75], ...EDGE, bone: I['shin' + S], sm: false });
    g.loft([[...at(k, f, 0.14, 0, 0.02), 0.1], [...at(k, f, 0.4, 0, 0.012), 0.122, 1, 1.1], [...at(k, f, 0.86, 0, 0.005), 0.1, 1, 1.05]], { n: 6, sides: 10, ...PLATE, bone: I['shin' + S], capA: true, capB: true });
    g.sweep([at(k, f, 0.18, 0, 0.125), at(k, f, 0.42, 0, 0.16), at(k, f, 0.84, 0, 0.115)], 0.022, { sides: 4, ...EDGE, bone: I['shin' + S], sm: false });
  }
}
function trunk(g, I, B) {
  g.on(I.chest, B.chest, () => {
    // the breastplate: two slabs either side of a lit keel
    g.loft([[0, -0.07, 0.03, 1, 0.215, 0.165], [0, 0.04, 0.045, 1, 0.255, 0.195], [0, 0.17, 0.04, 1, 0.285, 0.205], [0, 0.27, 0.015, 1, 0.26, 0.17], [0, 0.32, 0.0, 1, 0.19, 0.13]], { n: 9, sides: 16, sq: 0.8, ...PLATE, capA: true, capB: true });
    for (const s of [-1, 1]) g.sweep([[s * 0.24, 0.27, 0.115], [s * 0.15, 0.2, 0.235], [s * 0.075, 0.08, 0.25], [s * 0.06, -0.06, 0.2]], 0.021, { sides: 4, ...EDGE, sm: false });
    g.octa(0.085, { p: [0, 0.17, 0.235], s: [0.8, 1.15, 0.5], c: [L.mid, L.hot], ink: 0.7, sm: false });
  });
  g.on(I.spine, B.spine, () => { for (const y of [0.09, 0.02]) g.torus(0.185, 0.035, 5, 14, { p: [0, y, 0.01], r: [PI / 2, 0, 0], s: [1, 0.78, 1], v: 0.34, dye: 'iron' }); });
  for (const s of [-1, 1]) {
    const S = s < 0 ? 'R' : 'L', a = B['arm' + S], bw = () => [I.chest, I['arm' + S], 0.6];
    // the shoulders: a slab as broad as a shield, rimmed in ivory, a second under it
    g.loft([[a[0] - s * 0.09, a[1] + 0.14, 0, 0.1, 0.6, 1.3], [a[0] + s * 0.03, a[1] + 0.13, 0, 0.17, 0.62, 1.12], [a[0] + s * 0.13, a[1] + 0.05, 0, 0.175, 0.6, 1.06], [a[0] + s * 0.17, a[1] - 0.05, 0, 0.12, 0.5, 1.2]], { n: 9, sides: 12, ...PLATE, bw, capA: true, capB: true });
    g.sweep([-1, -0.5, 0, 0.5, 1].map((t) => [a[0] + s * (0.2 - 0.05 * t * t), a[1] - 0.055 + 0.05 * t * t, t * 0.17]), 0.03, { sides: 5, ...EDGE, bw });
    g.cyl(0.048, 0.048, 0.05, 9, { p: [a[0] + s * 0.05, a[1] + 0.235, 0], r: [0, 0, -s * 0.35], c: [L.mid, L.core], ink: 0.8, bw });
    g.loft([[a[0] + s * 0.05, a[1] - 0.03, 0, 0.115, 1, 1.1], [a[0] + s * 0.06, a[1] - 0.13, 0, 0.122, 1, 1.05], [a[0] + s * 0.05, a[1] - 0.2, 0, 0.1, 1, 1.05]], { n: 4, sides: 10, v: 0.5, dye: 'hero', bone: I['arm' + S], capA: true, capB: true });
  }
}
