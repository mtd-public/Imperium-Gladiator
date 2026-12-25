// The Void Tiger's head: a broad cat's skull sculpted as one form, with everything that makes the
// face (sockets, eyes, stripes, lips) drawn onto that form as inked marks, so the lines follow its
// planes from every side. Brows, ruff, ears, fangs and the jaw are separate pieces.
//
// Local frame: origin at the head bone, +Z out through the nose, +Y up. On the skull a point is
// named by (z, angle): 0 = the beast's left side, 90 = the top, 180 = its right side, 270 = underneath.

import { ACCENT } from '../config.js';
import { clamp01, lerp, smooth } from '../core/util.js';

const PI = Math.PI, RAD = PI / 180;
const SCALE = 1.3;                       // how large the head is worn on the body
export const TONE = { PALE: 0.7, WHITE: 0.97, DARK: 0.045, GUM: 0.2 };

// key rings of the skull: z, centre height, half width, height above and depth below the centre
const SKULL = [
  [-0.16, 0.02, 0.2, 0.19, 0.17], [-0.05, 0.03, 0.3, 0.27, 0.22], [0.08, 0.04, 0.375, 0.315, 0.25], [0.2, 0.04, 0.42, 0.335, 0.25],
  [0.32, 0.03, 0.43, 0.325, 0.235], [0.42, 0.02, 0.385, 0.29, 0.22], [0.485, 0.0, 0.325, 0.245, 0.21], [0.545, -0.025, 0.262, 0.18, 0.2],
  [0.605, -0.045, 0.232, 0.138, 0.195], [0.69, -0.058, 0.222, 0.122, 0.195], [0.775, -0.064, 0.22, 0.12, 0.195], [0.85, -0.07, 0.2, 0.11, 0.18],
  [0.905, -0.078, 0.15, 0.085, 0.14], [0.935, -0.082, 0.07, 0.042, 0.07], [0.94, -0.082, 0.014, 0.01, 0.014],
];
const JAW = [
  [-0.07, -0.02, 0.17, 0.05, 0.1], [0.05, -0.045, 0.235, 0.055, 0.13], [0.2, -0.085, 0.225, 0.05, 0.13], [0.36, -0.125, 0.175, 0.045, 0.115],
  [0.5, -0.15, 0.145, 0.045, 0.115], [0.6, -0.155, 0.125, 0.04, 0.12], [0.665, -0.16, 0.08, 0.03, 0.08], [0.685, -0.16, 0.012, 0.008, 0.012],
];
const cr = (a, b, c, d, u) => 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u);
function ringAt(K, z) {
  let k = 0;
  while (k < K.length - 2 && z > K[k + 1][0]) k++;
  const u = clamp01((z - K[k][0]) / (K[k + 1][0] - K[k][0])), at = (i) => K[Math.max(0, Math.min(K.length - 1, i))];
  return [1, 2, 3, 4].map((q) => cr(at(k - 1)[q], at(k)[q], at(k + 1)[q], at(k + 2)[q], u));
}
const pw = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p);
// raised or sunken places, the same on both sides: z, angle, reach in z, reach in angle, how much
const BUMPS = [
  [0.34, 4, 0.11, 24, 0.09],              // cheekbones
  [0.8, -22, 0.08, 38, 0.2],              // whisker pads
  [0.49, 50, 0.055, 17, -0.13],           // eye sockets
  [0.425, 62, 0.045, 22, 0.075],          // the bone over the eyes
  [0.27, 40, 0.06, 18, -0.05],            // temples
  [0.64, 40, 0.07, 18, -0.09],            // the pinch beside the bridge of the nose
  [0.44, 90, 0.12, 9, -0.05],             // a furrow up the brow
];
const wrap = (d) => { d %= 360; return d > 180 ? d - 360 : d < -180 ? d + 360 : d; };
export function skull(z, a) {
  const [cy, w, t, b] = ringAt(SKULL, z), c = Math.cos(a), s = Math.sin(a), deg = a / RAD;
  let k = 1;
  for (const [z0, a0, sz, sa, h] of BUMPS) {
    const q = Math.exp(-(((z - z0) / sz) ** 2)); if (q < 0.01) continue;
    const l = Math.exp(-((wrap(deg - a0) / sa) ** 2)), r = a0 === 90 ? 0 : Math.exp(-((wrap(180 - deg - a0) / sa) ** 2));
    k += h * q * Math.max(l, r);
  }
  // the underside of the muzzle is cut flat, so that the lips hang at its edges
  const flat = s < 0 ? lerp(0.95, 0.62, clamp01((z - 0.3) / 0.25)) : 0.94;
  return [w * pw(c, s < 0 ? lerp(0.92, 0.7, clamp01((z - 0.3) / 0.25)) : 0.92) * k, cy + (s > 0 ? t : b) * pw(s, flat) * k, z];
}
function jawForm(z, a) {
  const [cy, w, t, b] = ringAt(JAW, z), c = Math.cos(a), s = Math.sin(a);
  return [w * pw(c, 0.8), cy + (s > 0 ? t : b) * pw(s, s > 0 ? 0.6 : 0.85), z];
}

// the middle of the left eye and the way it looks, seen from the `eyes` bone (for the halo it wears)
export function eyeSpot() {
  const e = 2e-3, z = 0.5, a = 47.5 * RAD, p = skull(z, a), U = skull(z + e, a), V = skull(z, a + e), u = [0, 1, 2].map((i) => U[i] - p[i]), v = [0, 1, 2].map((i) => V[i] - p[i]);
  const n = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]], l = Math.hypot(...n) || 1;
  return { p: p.map((q, i) => (q - EYES[i]) * SCALE), n: n.map((q) => q / l) };
}

// ---------------------------------------------------------------- bones
const HINGE = [0, -0.13, 0.17], EAR = [0.27, 0.235, 0.075], EYES = [0, 0.165, 0.46];
// rows for the creature's bone table; `h` is where the head bone sits in the model
export function headBones(h, parent) {
  const at = (p) => [h[0] + p[0] * SCALE, h[1] + p[1] * SCALE, h[2] + p[2] * SCALE];
  return [
    ['head', parent, ...h], ['jaw', 'head', ...at(HINGE)],
    ['earL', 'head', ...at(EAR)], ['earR', 'head', ...at([-EAR[0], EAR[1], EAR[2]])],
    ['eyes', 'head', ...at(EYES)],        // squeezed in height it squints and blinks; at nothing, the light is out
  ];
}

export function tigerHead(g, I, B) {
  const { PALE, WHITE, DARK, GUM } = TONE;
  const S = (z, deg, lift = 0) => {       // a point on the skull, or `lift` above it
    const p = skull(z, deg * RAD);
    if (!lift) return p;
    const e = 1e-3, a = deg * RAD, u0 = skull(z - e, a), u1 = skull(z + e, a), a0 = skull(z, a - e), a1 = skull(z, a + e);
    const U = [0, 1, 2].map((i) => u1[i] - u0[i]), A = [0, 1, 2].map((i) => a1[i] - a0[i]);
    const n = [A[1] * U[2] - A[2] * U[1], A[2] * U[0] - A[0] * U[2], A[0] * U[1] - A[1] * U[0]], l = Math.hypot(...n) || 1;
    return p.map((v, i) => v + (n[i] / l) * lift);
  };
  const swell = (h, k = 0.7) => (t) => h * Math.pow(Math.max(0, Math.sin(PI * t)), k);
  // both sides at once: path points are [z, degrees] on the left side
  const mark = (path, half, o) => { for (const s of [1, -1]) g.ribbon(skull, path.map(([z, d]) => [z, (s > 0 ? d : 180 - d) * RAD]), half, o); };

  g.on(I.head, B.head, () => g.at([0, 0, 0], null, () => {
    // ---- the skull ----
    const zs = [-0.16, -0.1, -0.03, 0.05, 0.12, 0.19, 0.25, 0.31, 0.36, 0.41, 0.45, 0.49, 0.53, 0.57, 0.61, 0.66, 0.71, 0.76, 0.81, 0.855, 0.89, 0.915, 0.932, 0.94];
    const m0 = g.count;
    g.shell(skull, zs, 28, { v: PALE });
    g.paint((x, y, z, nx, ny) => {
      const lz = (z - B.head[2]) / SCALE, ly = (y - B.head[1]) / SCALE;
      if (ny < -0.6 && lz > 0.36 && ly < -0.16) return [GUM * 0.4, 'gum'];                                    // the roof of the mouth
      const ang = Math.atan2(ly, Math.abs(x) / SCALE) / RAD;
      if (lz > 0.57 && ang < 26) return WHITE;                                                          // pale muzzle
      if (lz <= 0.57 && ang < -4) return WHITE;                                                         // and throat
      return undefined;
    }, m0);
    // ---- stripes ----
    const ink = { v: DARK, n: 12 };
    g.ribbon(skull, [[0.54, PI / 2], [0.3, PI / 2], [0.0, PI / 2]], (t) => 0.032 * Math.sin(PI * (0.12 + 0.8 * t)), ink);         // up the middle of the brow
    mark([[0.435, 84], [0.375, 76], [0.33, 64], [0.33, 52]], swell(0.026), ink);
    mark([[0.31, 84], [0.245, 72], [0.215, 58], [0.23, 44]], swell(0.029), ink);
    mark([[0.18, 84], [0.115, 70], [0.09, 54], [0.1, 40]], swell(0.03), ink);
    mark([[0.05, 84], [-0.01, 70], [-0.03, 52], [0.0, 34]], swell(0.028), ink);
    mark([[0.385, 24], [0.32, 14], [0.285, -4], [0.3, -26], [0.36, -44]], swell(0.028), ink);                                       // round the cheek
    mark([[0.29, 30], [0.21, 14], [0.17, -8], [0.19, -34]], swell(0.032), ink);
    mark([[0.17, 32], [0.09, 14], [0.05, -10]], swell(0.032), ink);
    for (let k = 0; k < 3; k++) mark([[0.745 - k * 0.05, 34], [0.725 - k * 0.05, 58], [0.748 - k * 0.05, 82]], swell(0.0105), { v: DARK, n: 8 });      // the wrinkles of a snarl
    // ---- the eyes: a black socket that runs down beside the nose, and a slanted light in it ----
    mark([[0.755, 50], [0.665, 60], [0.585, 58.5], [0.5, 50.5], [0.42, 42], [0.355, 41]], (t) => (t < 0.32 ? 0.024 * Math.sqrt(t / 0.32) + 0.06 * smooth((t - 0.1) / 0.22) : 0.084 * Math.pow(Math.max(0, Math.cos(((t - 0.52) / 0.48) * (PI / 2))), t < 0.52 ? 0.12 : 0.85)), { v: 0.012, n: 22, across: 3, lift: 0.007 });
    g.on(I.eyes, null, () => {
      mark([[0.588, 57], [0.545, 52], [0.49, 45.5], [0.42, 41.5]], (t) => 0.054 * Math.pow(Math.max(0, Math.sin(PI * Math.pow(t, 0.8))), 0.72), { c: ACCENT.eye.core, n: 14, across: 2, lift: 0.013 });
      mark([[0.565, 53.5], [0.525, 48.5], [0.475, 43.5]], (t) => 0.024 * Math.pow(Math.max(0, Math.sin(PI * t)), 0.8), { c: ACCENT.eye.hot, n: 8, lift: 0.0155 });      // hottest in the middle
      mark([[0.537, 42], [0.513, 48.5], [0.486, 55.5]], swell(0.0105, 0.8), { v: 0, n: 6, lift: 0.019 });                              // slit pupils
    });
    for (const s of [1, -1]) {
      const X = (p) => [p[0] * s, p[1], p[2]], on = (z, d, l) => X(S(z, d, l));
      // the brow: heavy, low over the nose, flying up into a spike of fur
      const b3 = on(0.345, 57, 0.05);
      g.sweep([on(0.63, 76, 0.0), on(0.572, 73, 0.014), on(0.5, 68, 0.024), on(0.42, 62, 0.034), b3, [b3[0] + s * 0.05, b3[1] + 0.035, b3[2] - 0.08], [b3[0] + s * 0.075, b3[1] + 0.08, b3[2] - 0.14]],
        (t) => (t < 0.45 ? lerp(0.012, 0.037, smooth(t / 0.45)) : lerp(0.037, 0.004, (t - 0.45) / 0.55)), { sides: 6, flat: [0.75, 1], v: PALE + 0.12, ink: 0.8 });
      // whiskers: out of the pads, drooping
      for (let k = 0; k < 4; k++) {
        const w0 = on(0.79 - k * 0.022, -6 - k * 10, -0.01), L = 0.47 - k * 0.045, up = 0.1 - k * 0.07, pts = [];
        for (let i = 0; i <= 6; i++) { const u = i / 6; pts.push([w0[0] + s * L * u, w0[1] + up * Math.sin(u * 2.2) - 0.09 * u * u, w0[2] + 0.05 * Math.sin(u * PI) - 0.2 * u * u]); }
        g.sweep(pts, (t) => 0.0075 * (1 - t) + 0.0015, { sides: 3, v: 1.1, ink: 0 });
      }
      for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) g.octa(0.011, { p: on(0.74 + k * 0.034, 6 - r * 17 - k * 3, 0.002), v: DARK, ink: 0, sm: false });
      // the ruff: layered blades of fur, sweeping back from the cheek to the throat
      const tuft = (z, d, dir, L, r, v, curl = 0.02) => {
        const p = on(z, d, -0.03), l = Math.hypot(...dir), u = dir.map((q) => (q / l) * L);
        g.sweep([p, [p[0] + s * u[0] * 0.35, p[1] + u[1] * 0.4, p[2] + u[2] * 0.3], [p[0] + s * u[0] * 0.72, p[1] + u[1] * 0.75, p[2] + u[2] * 0.68], [p[0] + s * u[0], p[1] + u[1] + curl * L, p[2] + u[2]]],
          (t) => r * (1 - t) * (0.75 + 0.9 * t) + 0.004, { sides: 5, flat: [1, 0.42], up: [0, 1, 0], v, sm: false, ink: 0.8 });
      };
      for (let k = 0; k < 7; k++) {          // from under the ear down to the throat
        const u = k / 6, d = 26 - u * 92, dir = [lerp(0.8, 0.55, u), lerp(0.22, -0.95, u), lerp(-0.8, -0.35, u)];
        tuft(0.08 + 0.17 * u + (k % 2) * 0.03, d, dir, 0.3 - 0.04 * Math.abs(u - 0.45), 0.075, DARK, 0.1);
        if (k < 6) tuft(0.17 + 0.17 * u, d - 9, dir, (k % 2 ? 0.25 : 0.29) - 0.05 * u, 0.078, WHITE, 0.12);
      }
      // sabres, out from under the pads, and the lesser teeth behind them
      g.sweep([[s * 0.14, -0.17, 0.79], [s * 0.166, -0.29, 0.845], [s * 0.166, -0.42, 0.85], [s * 0.152, -0.54, 0.805], [s * 0.134, -0.63, 0.72]], (t) => 0.052 * Math.pow(1 - t, 0.75) + 0.003, { sides: 7, flat: [1, 0.8], v: [1.0, 1.25], dye: 'bone', ink: 0.8 });
      for (let k = 0; k < 4; k++) g.cone(0.03 - k * 0.003, 0.12 - k * 0.012, 4, { p: [s * (0.165 + k * 0.012), -0.245 + k * 0.012, 0.67 - k * 0.075], r: [PI, 0, 0], v: 1, dye: 'bone', sm: false, ink: 0.5 });
    }
    for (let k = -1.5; k <= 1.5; k++) g.cone(0.02, 0.07, 4, { p: [k * 0.042, -0.225, 0.86 - Math.abs(k) * 0.008], r: [PI, 0, 0], v: 1, dye: 'bone', sm: false, ink: 0.4 });
    // ---- nose, the line down from it, and the lips ----
    g.loft([[0, -0.105, 0.944, 0.012, 1, 0.8], [0, -0.07, 0.946, 0.045, 1, 0.5], [0, -0.03, 0.936, 0.08, 1, 0.34], [0, 0.008, 0.912, 0.096, 1, 0.32], [0, 0.028, 0.886, 0.074, 1, 0.4], [0, 0.04, 0.862, 0.02, 1, 0.6]],
      { n: 11, sides: 10, up: [1, 0, 0], v: [0.24, 0.42], dye: 'gum', ink: 0.75 });
    for (const s of [1, -1]) g.sweep([[s * 0.088, -0.018, 0.944], [s * 0.062, -0.045, 0.966], [s * 0.034, -0.034, 0.97]], (t) => 0.019 * Math.sin(PI * (0.2 + 0.7 * t)), { sides: 5, v: 0, ink: 0 });      // nostrils
    g.sweep([[0, -0.11, 0.945], [0, -0.16, 0.942], [0, -0.215, 0.915]], (t) => 0.011 + 0.007 * t, { sides: 4, v: 0.01, ink: 0 });
    mark([[0.915, -80], [0.87, -64], [0.77, -53], [0.63, -48], [0.48, -42], [0.375, -26], [0.345, -10]], (t) => 0.018 * Math.pow(Math.sin(PI * (0.12 + 0.86 * t)), 0.5), { v: 0.01, n: 18 });
  }, SCALE));

  // ---- ears: short, cupped, black-backed with a pale spot, torn at the edge ----
  for (const s of [1, -1]) {
    const E = I[s > 0 ? 'earL' : 'earR'], P = B[s > 0 ? 'earL' : 'earR'];
    g.on(E, P, () => g.at([0, 0, 0], [0.05, s * 0.5, -s * 0.42], () => {
      g.loft([[0, -0.07, 0, 0.15, 1, 0.5], [0, 0.05, 0, 0.165, 1, 0.4], [s * 0.004, 0.15, -0.012, 0.142, 1, 0.34], [s * 0.012, 0.235, -0.036, 0.085, 1, 0.34], [s * 0.018, 0.285, -0.055, 0.016, 1, 0.5]], { n: 11, sides: 8, v: DARK, up: [1, 0, 0] });
      g.loft([[0, -0.05, 0.055, 0.118, 1, 0.3], [0, 0.06, 0.06, 0.13, 1, 0.24], [s * 0.004, 0.15, 0.043, 0.102, 1, 0.2], [s * 0.01, 0.225, 0.008, 0.034, 1, 0.3]], { n: 8, sides: 8, v: [WHITE, PALE + 0.1], up: [1, 0, 0], ink: 0 });
      g.loft([[0, -0.05, 0.088, 0.068, 1, 0.2], [0, 0.045, 0.091, 0.074, 1, 0.16], [s * 0.004, 0.145, 0.064, 0.02, 1, 0.3]], { n: 6, sides: 6, v: 0.02, up: [1, 0, 0], ink: 0 });
      g.sph(0.06, 7, 5, { p: [0, 0.09, -0.06], s: [1.1, 0.95, 0.3], v: WHITE, ink: 0 });
      g.sweep([[s * 0.014, 0.265, -0.05], [s * 0.035, 0.325, -0.08], [s * 0.07, 0.355, -0.13]], (t) => 0.02 * (1 - t) + 0.003, { sides: 4, v: DARK, sm: false });
    }, SCALE));
  }

  // ---- the lower jaw, hinged under the ears ----
  g.on(I.jaw, B.jaw, () => g.at([0, 0, 0], null, () => {
    const m1 = g.count, Hy = B.jaw[1];
    g.shell(jawForm, [-0.07, -0.02, 0.05, 0.13, 0.21, 0.29, 0.37, 0.45, 0.52, 0.58, 0.63, 0.665, 0.685], 20, { v: WHITE });
    g.paint((x, y, z, nx, ny) => (ny > 0.55 ? [GUM * 0.35, 'gum'] : y - Hy > 0.02 ? PALE : undefined), m1);
    // tongue
    g.sweep([[0, -0.03, 0.05], [0, -0.045, 0.2], [0, -0.055, 0.36], [0, -0.07, 0.49], [0, -0.055, 0.57]], (t) => 0.095 * Math.pow(1 - t * 0.72, 0.6), { sides: 8, flat: [0.34, 1], up: [0, 1, 0], v: 0.46, dye: 'gum', ink: 0.5, capB: true });
    g.sweep([[0, -0.006, 0.12], [0, -0.018, 0.34], [0, -0.034, 0.5]], (t) => 0.012 * (1 - t) + 0.003, { sides: 4, v: 0.12, dye: 'gum', ink: 0 });
    for (const s of [-1, 1]) {
      g.sweep([[s * 0.092, -0.14, 0.585], [s * 0.1, -0.02, 0.61], [s * 0.092, 0.09, 0.585]], (t) => 0.036 * Math.pow(1 - t, 0.8) + 0.003, { sides: 6, v: [1, 1.25], dye: 'bone', ink: 0.7 });
      for (let k = 0; k < 4; k++) g.cone(0.028, 0.11 - k * 0.008, 4, { p: [s * (0.128 + k * 0.016), -0.075 + k * 0.012, 0.48 - k * 0.075], v: 1, dye: 'bone', sm: false, ink: 0.5 });
      // the lip along the jaw, and tufts of beard
      g.ribbon(jawForm, [[0.655, s > 0 ? 18 * RAD : PI - 18 * RAD], [0.5, s > 0 ? 16 * RAD : PI - 16 * RAD], [0.25, s > 0 ? 14 * RAD : PI - 14 * RAD]], (t) => 0.018 * (1 - t * 0.6), { v: 0.01, n: 10 });
      g.sweep([[s * 0.07, -0.24, 0.5], [s * 0.085, -0.34, 0.47], [s * 0.1, -0.44, 0.38]], (t) => 0.045 * (1 - t) + 0.004, { sides: 5, flat: [1, 0.55], v: WHITE, sm: false, ink: 0.8 });
    }
    for (let k = -1; k <= 1; k++) g.cone(0.017, 0.06, 4, { p: [k * 0.042, -0.095, 0.655], v: 1, dye: 'bone', sm: false, ink: 0.4 });
    g.sweep([[0, -0.25, 0.56], [0, -0.36, 0.55], [0, -0.45, 0.47], [0, -0.49, 0.37]], (t) => 0.055 * (1 - t) + 0.004, { sides: 5, flat: [1, 0.6], v: WHITE, sm: false, ink: 0.8 });
  }, SCALE));
}
