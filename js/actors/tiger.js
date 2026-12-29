// The Void Tiger: a tiger in negative. The body is as black as the space between two stars, and its stripes are slits
// that something burns behind. It has no face, only a long blank blade of a skull with three pairs of the same slits in it;
// the jaw underneath comes apart down the middle. Behind the skull float eight loose blades, joined to nothing: they lie
// along the neck while it stalks, and open like a hand, bright on the inside, before it springs.
//
// Local frame: +Z forward, +Y up. On a form a point is named by (z, angle): 0 = the beast's left side, 90 = the top.

import { THREE, Geo } from '../core/gfx.js';
import { ACCENT } from '../config.js';
import { clamp01, lerp, smooth } from '../core/util.js';
import { bakeModel } from './rig.js';

const PI = Math.PI, RAD = PI / 180;
const GLOW = ACCENT.eye;
export const T_BODY = 1.33;
const HEAD = [0, 1.52, 1.3], EYES = [0, 0.1, 0.45], HINGE = [0, -0.06, 0.02];
const HIDE = 0.25, EDGE = 0.5;                      // two greys of the dye `umbra`

// ---------------------------------------------------------------- forms
export const cr = (a, b, c, d, u) => 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u);
export function ringAt(K, z) {
  let k = 0;
  while (k < K.length - 2 && z > K[k + 1][0]) k++;
  const u = clamp01((z - K[k][0]) / (K[k + 1][0] - K[k][0])), at = (i) => K[Math.max(0, Math.min(K.length - 1, i))];
  return [1, 2, 3, 4].map((q) => Math.max(q === 1 ? -9 : 0.004, cr(at(k - 1)[q], at(k)[q], at(k + 1)[q], at(k + 2)[q], u)));
}
export const pw = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p);
// key rings: z, centre height, half width, height above and depth below the centre
const TRUNK = [
  [-1.3, 1.16, 0.05, 0.05, 0.05], [-1.12, 1.2, 0.2, 0.2, 0.2], [-0.82, 1.24, 0.28, 0.29, 0.3], [-0.42, 1.27, 0.21, 0.25, 0.22], [-0.05, 1.3, 0.165, 0.25, 0.17],
  [0.32, 1.35, 0.29, 0.38, 0.32], [0.68, 1.41, 0.43, 0.5, 0.42], [0.98, 1.43, 0.4, 0.43, 0.4], [1.24, 1.44, 0.25, 0.26, 0.27], [1.36, 1.46, 0.16, 0.16, 0.17],
];
const SKULL = [
  [-0.74, 0.5, 0.012, 0.012, 0.012], [-0.56, 0.43, 0.075, 0.05, 0.07], [-0.32, 0.33, 0.165, 0.11, 0.15], [-0.05, 0.21, 0.245, 0.16, 0.2], [0.22, 0.11, 0.28, 0.175, 0.19],
  [0.48, 0.02, 0.25, 0.15, 0.15], [0.74, -0.07, 0.185, 0.115, 0.11], [0.98, -0.16, 0.115, 0.08, 0.075], [1.16, -0.245, 0.055, 0.045, 0.045], [1.26, -0.31, 0.008, 0.01, 0.01],
];
const trunk = (z, a) => { const [cy, w, t, b] = ringAt(TRUNK, z), c = Math.cos(a), s = Math.sin(a); return [w * pw(c, 0.95), cy + (s > 0 ? t * pw(s, 1.12) : b * pw(s, 0.92)), z]; };
// a keel along the top, flat underneath
export const skull = (z, a) => { const [cy, w, t, b] = ringAt(SKULL, z), c = Math.cos(a), s = Math.sin(a); return [w * pw(c, s > 0 ? 0.92 : 0.6), cy + (s > 0 ? t * pw(s, 1.35) : b * pw(s, 0.62)), z]; };
function lifted(fn, z, deg, lift) {
  const e = 2e-3, a = deg * RAD, p = fn(z, a), U = fn(z + e, a).map((v, i) => v - fn(z - e, a)[i]), A = fn(z, a + e).map((v, i) => v - fn(z, a - e)[i]);
  const n = [A[1] * U[2] - A[2] * U[1], A[2] * U[0] - A[0] * U[2], A[0] * U[1] - A[1] * U[0]], l = Math.hypot(...n) || 1;
  return { p: p.map((v, i) => v + (n[i] / l) * lift), n: n.map((q) => q / l) };
}
// the middle of the left eye and the way it looks, seen from the bone `eyes` (for the halo it wears)
export function eyeSpot() { const { p, n } = lifted(skull, 0.56, 42, 0); return { p: p.map((q, i) => q - EYES[i]), n }; }

// ---------------------------------------------------------------- the mane
// eight blades on a ring round the neck, none of them touching it. phi: where on the ring; L: how long
export const MANE = [26, 54, 84, 114].flatMap((d, k) => [1, -1].map((s) => ({ phi: (90 - s * d) * RAD, L: [0.8, 0.66, 0.72, 0.5][k] * (s > 0 ? 1 : 0.9), s, k })));
const maneAt = (m) => [Math.cos(m.phi) * 0.36, 1.54 + Math.sin(m.phi) * 0.36, 1.2];
for (const m of MANE) m.axis = new THREE.Vector3(Math.sin(m.phi), -Math.cos(m.phi), 0);          // turning about this opens it: 0 lies straight back, a quarter turn stands straight out

let TG = null, SADDLE = null;
export function tigerModel() {
  if (TG) return TG;
  const at = (o, p) => [o[0] + p[0], o[1] + p[1], o[2] + p[2]];
  const table = [
    ['body', null, 0, T_BODY, 0], ['fore', 'body', 0, T_BODY, 0], ['hind', 'body', 0, T_BODY, 0], ['gF', 'fore', 0, T_BODY, 0], ['gH', 'hind', 0, T_BODY, 0],      // gF, gH, eyes and whatever else begins with g: the light in the slits. A little narrower, and it has gone out
    ['head', 'fore', ...HEAD], ['jaw', 'head', ...at(HEAD, HINGE)], ['mL', 'jaw', ...at(HEAD, [0.2, -0.1, 0.02])], ['mR', 'jaw', ...at(HEAD, [-0.2, -0.1, 0.02])], ['eyes', 'head', ...at(HEAD, EYES)],
    ['scL', 'fore', 0.27, 1.62, 0.74], ['scR', 'fore', -0.27, 1.62, 0.74],
    ['FLh', 'fore', 0.38, 1.27, 0.76], ['FLk', 'FLh', 0.38, 0.63, 0.7], ['FRh', 'fore', -0.38, 1.27, 0.76], ['FRk', 'FRh', -0.38, 0.63, 0.7],
    ['HLh', 'hind', 0.27, 1.2, -0.86], ['HLk', 'HLh', 0.27, 0.68, -0.8], ['HRh', 'hind', -0.27, 1.2, -0.86], ['HRk', 'HRh', -0.27, 0.68, -0.8],
    ['tail0', 'hind', 0, 1.22, -1.16], ['tail1', 'tail0', 0, 1.22, -1.66], ['tail2', 'tail1', 0, 1.22, -2.16], ['tail3', 'tail2', 0, 1.22, -2.66],
    ...MANE.map((m, i) => ['m' + i, 'fore', ...maneAt(m)]),
    ['gfl', 'FLh', 0.38, 1.27, 0.76], ['gfr', 'FRh', -0.38, 1.27, 0.76], ['ghl', 'HLh', 0.27, 1.2, -0.86], ['ghr', 'HRh', -0.27, 1.2, -0.86],      // the light in the legs, and in the tail
    ...[0, 1, 2, 3].map((k) => ['gt' + k, 'tail' + k, 0, 1.22, -1.16 - k * 0.5]),
  ];
  TG = bakeModel(table, 0.03, (g, I, B) => {
    const swell = (h, k = 0.7) => (t) => h * Math.pow(Math.max(0, Math.sin(PI * t)), k);
    const blend = (a, b) => (x, y, z) => (z < -0.26 ? [a, a, 0] : z > 0.26 ? [b, b, 0] : [a, b, (z + 0.26) / 0.52]);
    // a slit, on both sides: a cut in the hide, and light in the cut, hottest along the middle
    const slit = (fn, path, half, n, dark, light) => {
      for (const s of [1, -1]) {
        const P = path.map(([z, d]) => [z, (s > 0 ? d : 180 - d) * RAD]);
        g.ribbon(fn, P, (t) => half(t) + 0.016 * Math.min(1, half(t) * 90), { v: 0.0, n, across: 1, lift: 0.005, ...dark });
        g.ribbon(fn, P, half, { c: GLOW.mid, n, across: 1, lift: 0.012, ...light });
        g.ribbon(fn, P, (t) => half(t) * 0.5, { c: GLOW.core, n, lift: 0.017, ...light });
      }
    };
    // ---- the trunk: all shoulder, a waist one could close a hand round ----
    const zs = []; for (let i = 0; i <= 30; i++) zs.push(lerp(-1.3, 1.36, i / 30));
    g.shell(trunk, zs, 18, { v: HIDE, bw: blend(I.hind, I.fore) });
    const D = { bw: blend(I.hind, I.fore) }, L = { bw: blend(I.gH, I.gF) };
    [[1.02, 0.05, 0.05], [0.84, 0.0, 0.06], [0.63, -0.03, 0.062], [0.44, -0.04, 0.05], [0.27, -0.02, 0.036], [-0.32, 0.05, 0.034], [-0.5, 0.06, 0.046], [-0.68, 0.06, 0.052], [-0.87, 0.05, 0.044], [-1.04, 0.03, 0.03]].forEach(([z, lean, h], k) => {
      const top = 85 - (k % 3) * 5, low = -34 + ((k * 7) % 3) * 13;                 // no two of them end at the same height
      slit(trunk, [[z + lean + 0.03, top], [z + lean, lerp(top, low, 0.34)], [z - 0.05, lerp(top, low, 0.7)], [z - 0.17, low]], swell(h, 0.62), 12, D, L);
    });
    // a keel of short shards down the back, set close, all leaning the same way
    for (let k = 0; k < 9; k++) {
      const z = -1.02 + k * 0.095 + (k > 3 ? 0.02 : 0), h = 0.13 + 0.05 * Math.sin(k * 0.8), p = trunk(z, PI / 2);
      g.cone(0.05, h * 1.6, 4, { p: [0, p[1] + h * 0.35, z - 0.05], r: [-1.05, 0, 0], s: [0.45, 1, 1], v: [HIDE, EDGE], sm: false, bw: blend(I.hind, I.fore), ink: 0.7 });
    }
    // the shoulder blades: they stand out of the back, and pump as it walks
    for (const s of [1, -1]) g.on(I[s > 0 ? 'scL' : 'scR'], null, () => {
      g.sweep([[s * 0.25, 1.52, 0.96], [s * 0.27, 1.8, 0.86], [s * 0.25, 2.02, 0.66], [s * 0.2, 2.13, 0.4], [s * 0.15, 2.14, 0.14]], 1,
        { sides: 4, phase: 0.5, up: [1, 0, 0], flat: (t) => [0.055 * (1 - t) + 0.012, 0.21 * Math.pow(1 - t, 0.8) + 0.008], v: [HIDE, EDGE], sm: false });
    });
    // ---- the neck, and two hoses that run from the chest up into the skull ----
    const nb = (p) => (p[2] < 1.12 ? I.fore : p[2] > 1.42 ? I.head : [I.fore, I.head, (p[2] - 1.12) / 0.3]);
    g.loft([[0, 1.42, 1.0, 0.3, 1.1, 0.95], [0, 1.47, 1.2, 0.225, 1.1, 0.95], [0, 1.53, 1.42, 0.2, 1, 1.0], [0, 1.56, 1.6, 0.16, 1, 1]], { n: 9, sides: 10, v: 0.12, up: [0, 1, 0], bones: nb });
    for (const s of [1, -1]) {
      const pts = [[s * 0.2, 1.12, 1.04], [s * 0.27, 1.2, 1.24], [s * 0.26, 1.36, 1.4], [s * 0.18, 1.5, 1.46]], P = [];
      for (let i = 0; i <= 14; i++) { const f = (i / 14) * 3, k = Math.min(2, Math.floor(f)), u = f - k; P.push([0, 1, 2].map((q) => cr(pts[Math.max(0, k - 1)][q], pts[k][q], pts[k + 1][q], pts[Math.min(3, k + 2)][q], u))); }
      g.sweep(P, (t, i) => (i % 2 ? 0.05 : 0.036), { sides: 6, v: 0.3, dye: 'gum', ink: 0.6, bones: (t, i) => nb(P[i]) });
    }
    // ---- the skull ----
    g.on(I.head, B.head, () => {
      const K = []; for (let i = 0; i <= 26; i++) K.push(lerp(-0.74, 1.26, Math.pow(i / 26, 0.95)));
      const m0 = g.count;
      g.shell(skull, K, 20, { v: 0.28, gloss: 1 });
      g.paint((x, y, z, nx, ny) => (ny < -0.7 && z - HEAD[2] > 0.0 ? [0.16, 'maw'] : undefined), m0);              // the roof of the mouth
      const eye = (path, half, n = 12) => slit(skull, path, half, n, {}, { bone: I.eyes });
      eye([[0.92, 24], [0.76, 35], [0.55, 43], [0.33, 46]], (t) => 0.054 * Math.pow(Math.max(0, Math.sin(PI * Math.pow(t, 0.72))), 0.75), 14);        // the eyes
      for (const s of [1, -1]) g.ribbon(skull, [[0.76, 34], [0.6, 41], [0.45, 44.5]].map(([z, d]) => [z, (s > 0 ? d : 180 - d) * RAD]), swell(0.024), { c: GLOW.hot, n: 8, lift: 0.022, bone: I.eyes });
      eye([[0.27, 38], [0.17, 45], [0.06, 48]], swell(0.036));                                                    // and the others: are they eyes, or the first of its stripes?
      eye([[-0.02, 40], [-0.1, 47], [-0.19, 50]], swell(0.029), 8);
      eye([[-0.27, 40], [-0.34, 47], [-0.41, 50]], swell(0.021), 6);
      // needles of glass along the lip, no two alike, worn outside the mouth
      for (const s of [1, -1]) [[0.2, 0.1], [0.31, 0.17], [0.41, 0.12], [0.51, 0.23], [0.61, 0.14], [0.71, 0.27], [0.8, 0.16], [0.89, 0.24], [0.97, 0.13], [1.05, 0.2], [1.13, 0.1]].forEach(([z, l], k) => {
        const p = skull(z, -16 * RAD), out = 0.03 + (k % 3) * 0.012;
        g.sweep([[s * (p[0] - 0.012), p[1] + 0.02, z], [s * (p[0] + out * 0.7), p[1] - l * 0.5, z + 0.015], [s * (p[0] + out * 0.4), p[1] - l, z - 0.05]], (t) => 0.021 * (1 - t) + 0.002, { sides: 4, v: [1, 1.2], dye: 'bone', ink: 0.55 });
      });
      // what burns in its throat: seen when the jaw is open, and only then
      g.sph(0.1, 10, 7, { p: [0, -0.06, 0.34], s: [1.25, 0.75, 3.6], c: [GLOW.deep, GLOW.mid], ink: 0 });
    });
    // ---- the lower jaw: two hooks, each on a hinge of its own ----
    for (const s of [1, -1]) g.on(I[s > 0 ? 'mL' : 'mR'], B.head, () => {
      const J = [[s * 0.2, -0.1, -0.06], [s * 0.26, -0.13, 0.14], [s * 0.245, -0.215, 0.42], [s * 0.18, -0.3, 0.7], [s * 0.105, -0.37, 0.94], [s * 0.035, -0.4, 1.13]];
      g.loft(J.map(([x, y, z], i) => [x, y, z, [0.07, 0.09, 0.078, 0.062, 0.048, 0.016][i], 1.15, 0.7]), { n: 14, sides: 7, v: [0.16, 0.3], up: [0, 1, 0], capA: true, capB: true });
      g.sweep([[s * 0.05, -0.39, 1.08], [s * 0.07, -0.27, 1.19], [s * 0.066, -0.1, 1.2], [s * 0.05, 0.03, 1.12]], (t) => 0.034 * (1 - t) + 0.003, { sides: 5, v: [1, 1.22], dye: 'bone', ink: 0.7 });      // the hook it closes with
      for (let k = 0; k < 6; k++) { const z = 0.3 + k * 0.125, y = -0.17 - k * 0.037, x = 0.225 - k * 0.028; g.sweep([[s * x, y, z], [s * (x + 0.012), y + 0.07, z + 0.02], [s * x, y + 0.13 + (k % 2) * 0.05, z]], (t) => 0.018 * (1 - t) + 0.002, { sides: 4, v: 1, dye: 'bone', ink: 0.5 }); }
    });
    // ---- the mane ----
    MANE.forEach((m, i) => g.on(I['m' + i], B['m' + i], () => {
      const c = Math.cos(m.phi), q = Math.sin(m.phi), pts = [], in1 = [];
      for (let j = 0; j <= 7; j++) { const t = j / 7, z = 0.1 - (m.L + 0.1) * t, h = 0.09 * Math.sin(t * PI * 0.9) + 0.05 * t * t; pts.push([c * h, q * h, z]); in1.push([c * (h - 0.026), q * (h - 0.026), lerp(0.02, -m.L * 0.9, t)]); }
      const W = (t) => 0.115 * Math.pow(Math.max(0, Math.sin(PI * Math.pow(0.04 + 0.96 * t, 0.7))), 0.85) + 0.004;
      g.sweep(pts, 1, { sides: 4, up: [c, q, 0], flat: (t) => [0.022, W(t)], v: [HIDE, EDGE], sm: false });
      g.sweep(in1, 1, { sides: 4, up: [c, q, 0], flat: (t) => [0.008, W(t) * 0.5], c: [GLOW.core, GLOW.deep], sm: false, ink: 0 });
    }));
    // ---- the legs: a slab of muscle, then a shin like the back of a knife, and three hooks to stand on ----
    const hingeY = (a, b, y0, h = 0.08) => (p) => { const w = clamp01((y0 + h - p[1]) / (2 * h)); return w <= 0 ? a : w >= 1 ? b : [a, b, w]; };
    const hooks = (bone, x, z, s, sc) => {
      g.sph(0.1 * sc, 7, 5, { p: [x, 0.13, z], s: [1.05, 0.9, 1.25], v: 0.12, bone });
      for (const [q, l] of [[-0.42, 0.36], [0.04, 0.44], [0.5, 0.36]]) {
        const a = q * s, c = Math.cos(a), n = Math.sin(a), P = (d, y) => [x + n * d * sc, y, z + c * d * sc];
        g.sweep([P(0.03, 0.14), P(l * 0.38, 0.25 * sc), P(l * 0.72, 0.19 * sc), P(l, 0.01)], (t) => (t < 0.4 ? 0.05 : 0.05 * (1 - (t - 0.4) / 0.6)) * sc + 0.003, { sides: 5, band: (i) => (i ? 1.0 : 0.2), dye: (v) => (v > 0.5 ? 'bone' : 'umbra'), bone, ink: 0.8 });
      }
    };
    // a form for the ribbons to lie on, from the same key rings the leg is lofted through: u runs down it, 0 = outward, 90 = forward
    const limb = (K, s) => (u, a) => { const m = K.length - 1, f = clamp01(u) * m, k = Math.min(m - 1, Math.floor(f)), v = f - k, q = (i) => cr((K[k - 1] || K[0])[i] ?? 1, K[k][i] ?? 1, K[k + 1][i] ?? 1, (K[k + 2] || K[m])[i] ?? 1, v), r = q(3); return [q(0) + Math.cos(a) * r * q(4), q(1), q(2) + Math.sin(a) * r * q(5)]; };
    const cuts = (K, s, bone, dark, list) => { const F = limb(K, s); for (const [u, h, a0, a1] of list) { const P = [[u - 0.05, a0], [u, lerp(a0, a1, 0.35)], [u + 0.01, lerp(a0, a1, 0.7)], [u - 0.025, a1]].map(([w, d]) => [w, (s > 0 ? d : 180 - d) * RAD]), H = swell(h, 0.6);
      g.ribbon(F, P, (t) => H(t) + 0.015 * Math.min(1, H(t) * 90), { v: 0, n: 9, lift: 0.006, bone: dark }); g.ribbon(F, P, H, { c: GLOW.mid, n: 9, lift: 0.013, bone }); g.ribbon(F, P, (t) => H(t) * 0.5, { c: GLOW.core, n: 9, lift: 0.018, bone }); } };
    for (const s of [1, -1]) {
      const n = s > 0 ? 'L' : 'R', fh = B['F' + n + 'h'], fk = B['F' + n + 'k'], FH = I['F' + n + 'h'], FK = I['F' + n + 'k'];
      const FL = [[fh[0] - s * 0.05, fh[1] + 0.22, fh[2] + 0.02, 0.13, 0.9, 1.2], [fh[0], fh[1] + 0.02, fh[2], 0.2, 0.85, 1.25], [fh[0] + s * 0.02, fh[1] - 0.26, fh[2] - 0.02, 0.165, 0.85, 1.15], [fk[0], fk[1] + 0.05, fk[2] - 0.02, 0.105, 0.95, 1.1],
        [fk[0], fk[1] - 0.16, fk[2] + 0.03, 0.1, 0.7, 1.15], [fk[0], fk[1] - 0.34, fk[2] + 0.07, 0.075, 0.75, 1.1], [fk[0], fk[1] - 0.5, fk[2] + 0.08, 0.06]];
      g.loft(FL, { n: 17, sides: 8, v: HIDE, capA: true, capB: true, bones: hingeY(FH, FK, fk[1]) });
      cuts(FL, s, I[s > 0 ? 'gfl' : 'gfr'], FH, [[0.2, 0.03, 80, -70], [0.32, 0.034, 62, -84], [0.44, 0.024, 76, -50]]);
      g.sweep([[fk[0], fk[1] + 0.05, fk[2] - 0.05], [fk[0] + s * 0.01, fk[1] + 0.12, fk[2] - 0.24], [fk[0] + s * 0.02, fk[1] + 0.26, fk[2] - 0.42], [fk[0] + s * 0.02, fk[1] + 0.44, fk[2] - 0.52]], 1, { sides: 4, up: [1, 0, 0], flat: (t) => [0.03 * (1 - t) + 0.006, 0.085 * (1 - t) + 0.005], v: [HIDE, EDGE], sm: false, bone: FK });      // a blade off the elbow
      hooks(FK, fk[0], fk[2] + 0.09, s, 1.1);
      const hh = B['H' + n + 'h'], hk = B['H' + n + 'k'], HH = I['H' + n + 'h'], HK = I['H' + n + 'k'];
      const HL = [[hh[0] - s * 0.04, hh[1] + 0.2, hh[2], 0.13, 0.8, 1.25], [hh[0], hh[1], hh[2], 0.21, 0.72, 1.3], [hh[0] + s * 0.01, hh[1] - 0.28, hh[2] + 0.05, 0.15, 0.75, 1.2], [hk[0], hk[1], hk[2], 0.095],
        [hk[0], hk[1] - 0.24, hk[2] - 0.2, 0.075, 0.75, 1.1], [hk[0], hk[1] - 0.4, hk[2] - 0.2, 0.062], [hk[0], hk[1] - 0.56, hk[2] - 0.12, 0.052]];
      g.loft(HL, { n: 17, sides: 8, v: HIDE, capA: true, capB: true, bones: hingeY(HH, HK, hk[1]) });
      cuts(HL, s, I[s > 0 ? 'ghl' : 'ghr'], HH, [[0.16, 0.03, 70, -80], [0.28, 0.034, 84, -60], [0.4, 0.024, 60, -72]]);
      g.sweep([[hk[0], hk[1] - 0.3, hk[2] - 0.2], [hk[0], hk[1] - 0.24, hk[2] - 0.38], [hk[0], hk[1] - 0.1, hk[2] - 0.5]], 1, { sides: 4, up: [1, 0, 0], flat: (t) => [0.024 * (1 - t) + 0.005, 0.06 * (1 - t) + 0.005], v: [HIDE, EDGE], sm: false, bone: HK });      // and off the hock
      hooks(HK, hk[0], hk[2] - 0.12, s, 0.92);
    }
    // ---- the tail: one long whip, that ends in two blades with a light between them ----
    const J = [-1.16, -1.66, -2.16, -2.66], N = [I.hind, I.tail0, I.tail1, I.tail2, I.tail3];
    const tb = (z) => { for (let k = 3; k >= 0; k--) { if (z <= J[k] - 0.1) return N[k + 1]; if (z < J[k] + 0.1) return [N[k], N[k + 1], (J[k] + 0.1 - z) / 0.2]; } return N[0]; };
    const tp = []; for (let i = 0; i <= 18; i++) tp.push([0, 1.22 - 0.02 * Math.max(0, 1 - i / 3), -1.02 - i * 0.115]);
    g.sweep(tp, (t) => 0.13 * Math.pow(1 - t, 0.7) + 0.038, { sides: 7, flat: [1.15, 0.9], up: [0, 1, 0], v: HIDE, bones: (t, i) => tb(tp[i][2]) });
    const tailForm = (z, a) => { const t = clamp01((-1.02 - z) / 2.07), r = 0.13 * Math.pow(1 - t, 0.7) + 0.038; return [r * 0.9 * Math.cos(a), 1.22 + r * 1.15 * Math.sin(a), z]; };
    for (let k = 0; k < 11; k++) { const z = -1.3 - k * 0.148, sg = [0, 1, 2, 3].find((q) => z > J[q] - 0.5) ?? 3, h = 0.034 - k * 0.0017; if (Math.abs(z - J[Math.min(3, sg + 1)]) < 0.07) continue;
      for (const s of [1, -1]) { const P = [[z + 0.03, 88], [z, 50], [z - 0.02, 5], [z - 0.05, -34]].map(([w, d]) => [w, (s > 0 ? d : 180 - d) * RAD]), H = (t) => h * Math.pow(Math.max(0, Math.cos(t * PI / 2)), 0.6);
        g.ribbon(tailForm, P, (t) => H(t) + 0.012 * Math.min(1, H(t) * 90), { v: 0, n: 7, lift: 0.005, bone: I['tail' + sg] }); g.ribbon(tailForm, P, H, { c: k % 2 ? GLOW.mid : GLOW.core, n: 7, lift: 0.012, bone: I['gt' + sg] }); } }
    g.on(I.tail3, [0, 1.22, -3.02], () => {
      for (const s of [1, -1]) g.sweep([[0, 0, 0.1], [0, s * 0.11, -0.1], [0, s * 0.18 + 0.04, -0.36], [0, s * 0.13 + 0.12, -0.66], [0, s * 0.04 + 0.24, s > 0 ? -0.98 : -0.86]], 1, { sides: 4, up: [1, 0, 0], flat: (t) => [0.026 * (1 - t) + 0.006, 0.07 * Math.pow(Math.max(0, Math.sin(PI * (0.12 + 0.86 * t))), 0.8) + 0.004], v: [HIDE, 0.6], sm: false });
      g.sweep([[0, 0.0, 0.0], [0, 0.03, -0.24], [0, 0.09, -0.48], [0, 0.17, -0.7]], (t) => 0.034 * Math.sin(PI * (0.1 + 0.85 * t)) + 0.003, { sides: 5, c: [GLOW.core, GLOW.deep], ink: 0, bone: I.gt3 });
    });
  }, { hide: 0.12, dye: 'umbra', gloss: 0.8 });
  return TG;
}

// tack for one the pit has broken in: blanket, girth, seat with a high pommel and cantle (body-bone space)
export function tigerSaddle() {
  if (SADDLE) return SADDLE;
  const g = new Geo({ ink: 0.026, smooth: true, dye: 'leather' });
  for (const z of [0.3, -0.14]) g.torus(1, 0.05, 4, 16, { p: [0, 0.02, z], s: [z > 0 ? 0.32 : 0.23, z > 0 ? 0.42 : 0.33, 1], v: 0.12, ink: 0.6 });                 // girths
  g.loft([[0, 0.06, 0.46, 0.42, 1.12, 0.92], [0, 0.04, 0.26, 0.35, 1.16, 0.95], [0, 0.0, 0.02, 0.27, 1.24, 0.95], [0, 0.0, -0.24, 0.31, 1.1, 0.95]], { n: 9, sides: 12, v: 0.26, dye: 'tyrian', capA: false, capB: false, up: [0, 1, 0] });     // blanket
  g.sph(0.24, 10, 6, { p: [0, 0.36, 0.1], s: [0.95, 0.42, 1.35], v: 0.42 });
  g.torus(0.17, 0.045, 5, 12, { p: [0, 0.4, 0.4], r: [0.25, 0, 0], s: [1, 1.05, 1], v: 0.7, dye: 'brass' }, PI);
  g.torus(0.2, 0.05, 5, 12, { p: [0, 0.38, -0.2], r: [-0.3, 0, 0], s: [1, 1.15, 1], v: 0.7, dye: 'brass' }, PI);
  for (const s of [-1, 1]) {
    g.sweep([[s * 0.3, 0.1, 0.14], [s * 0.37, -0.12, 0.16], [s * 0.38, -0.34, 0.16]], 0.022, { sides: 4, v: 0.1, ink: 0.5 });
    g.torus(0.075, 0.016, 4, 9, { p: [s * 0.385, -0.42, 0.16], r: [0, PI / 2, 0], v: 0.8, dye: 'brass', ink: 0.5 });      // stirrups
  }
  SADDLE = g.build();
  return SADDLE;
}
