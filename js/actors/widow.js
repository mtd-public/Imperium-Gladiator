// The Widow. Nothing about it is an animal. It walks on eight scythes. Where a face should be there is a black shield, blank but
// for some lights scattered over it in no order; it is made of three plates, and when it is hungry they open like a trap. Its
// belly is a claw of seven blades that do not touch, shut round a small burning core. Over its back hang three needles of light,
// held up by nothing, and wherever the gladiator goes they point at him.
//
// Local frame: +Z forward, +Y up. The legs are two bones each, solved in beasts.js (animSpider): `up` runs from the hip to
// the knee and `lo` from there to the ground, both along their own +Y, with +Z on the side the knee bends to.

import { THREE, Geo } from '../core/gfx.js';
import { ACCENT } from '../config.js';
import { clamp01, lerp, smooth, TAU } from '../core/util.js';
import { bakeModel } from './rig.js';

const PI = Math.PI;
export const L1 = 1.72, L2 = 2.3, W_BODY = 1.05;
export const LEG_ANG = [0.5, 1.12, 1.9, 2.6], LEG_R = [2.6, 2.4, 2.35, 2.7];
export const legHip = (i) => { const s = i < 4 ? 1 : -1, k = i % 4; return [s * 0.36, 0.0, 0.5 - k * 0.3]; };
const HEAD = [0, 1.52, 0.95], HUB = [0, 1.26, -0.62];
export const CORE = [0, 1.52, -1.62];
export const NEEDLES = [0.8, 1.0, 0.72];         // the needles of light over its back, and how long each of them is
const GLOW = ACCENT.brood;
const SHELL = 0.27, RIDGE = 0.52;                              // two greys of the dye `ichor`

// ---------------------------------------------------------------- the cage: seven blades on a ring round the line from the hub through the core
export const CAGE = [0, 1, 2, 3, 4, 5, 6].map((k) => ({ phi: PI / 2 + (k / 7) * TAU + 0.22, L: [2.35, 1.95, 2.2, 1.85, 1.9, 2.15, 2.0][k], R: [1.0, 0.92, 0.98, 0.9, 0.9, 0.96, 0.94][k], k }));
for (const c of CAGE) c.axis = new THREE.Vector3(Math.sin(c.phi), -Math.cos(c.phi), 0);              // turning about this opens it

// ---------------------------------------------------------------- the shield: three plates that meet in a Y
// its outline, as a distance from the middle at each angle (0 = the beast's left, 90 = up)
const RIM = [[-90, 1.06], [-68, 0.86], [-40, 0.62], [-10, 0.53], [24, 0.56], [52, 0.66], [74, 0.64], [90, 0.7]];
const rim = (deg) => { let d = ((deg + 90) % 360 + 360) % 360; if (d > 180) d = 360 - d; d -= 90; let k = 1; while (k < RIM.length - 1 && d > RIM[k][0]) k++; const a = RIM[k - 1], b = RIM[k]; return lerp(a[1], b[1], smooth(clamp01((d - a[0]) / (b[0] - a[0]))) * 0.5 + clamp01((d - a[0]) / (b[0] - a[0])) * 0.5); };
const face = (deg, q) => { const r = rim(deg) * q, a = deg * PI / 180; return [Math.cos(a) * r, Math.sin(a) * r, 0.4 * (1 - Math.pow(q, 1.5)) - 0.1 * q * q]; };
const PLATES = [['jT', 34, 146, 90], ['jL', -90, 34, -26], ['jR', 146, 270, 206]];        // which bone carries it, from where to where, and which way it opens
export const JAWS = PLATES.map(([n, , , m]) => { const a = m * PI / 180, r = rim(m) * 0.9; return { n, at: [Math.cos(a) * r, Math.sin(a) * r, -0.08], axis: new THREE.Vector3(Math.sin(a), -Math.cos(a), 0) }; });
function plate(g, a0, a1, o) {
  const nr = 7, na = 14, n = na + 1, N = n * (nr + 1), pos = new Float32Array(N * 6), idx = [], id = (i, j) => i * (nr + 1) + j;
  for (let i = 0; i <= na; i++) for (let j = 0; j <= nr; j++) {
    const q = lerp(0.03, 1, j / nr), gap = 2.2 / (0.25 + q), d = lerp(a0 + gap, a1 - gap, i / na), [x, y, z] = face(d, q), k = id(i, j);      // the gap keeps its width all the way out
    pos.set([x, y, z], k * 3); pos.set([x * 0.96, y * 0.96, z - 0.07], (N + k) * 3);
  }
  const quad = (a, b, c, d) => idx.push(a, d, c, a, c, b);
  for (let i = 0; i < na; i++) {
    for (let j = 0; j < nr; j++) { quad(id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)); quad(N + id(i, j), N + id(i, j + 1), N + id(i + 1, j + 1), N + id(i + 1, j)); }
    quad(id(i, 0), N + id(i, 0), N + id(i + 1, 0), id(i + 1, 0)); quad(id(i, nr), id(i + 1, nr), N + id(i + 1, nr), N + id(i, nr));
  }
  for (let j = 0; j < nr; j++) { quad(id(0, j), id(0, j + 1), N + id(0, j + 1), N + id(0, j)); quad(id(na, j), N + id(na, j), N + id(na, j + 1), id(na, j + 1)); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  g.add(geo, o);
}

let WG = null, SADDLE = null;
export function widowModel() {
  if (WG) return WG;
  const at = (o, p) => [o[0] + p[0], o[1] + p[1], o[2] + p[2]];
  const table = [
    ['body', null, 0, W_BODY, 0], ['neck', 'body', 0, 1.2, 0.5], ['head', 'neck', ...HEAD],
    ...JAWS.map((q) => [q.n, 'head', ...at(HEAD, q.at)]), ...JAWS.map((q) => ['e' + q.n, q.n, ...at(HEAD, q.at)]),
    ['seam', 'head', ...HEAD], ['abd', 'body', ...HUB], ['lamp', 'abd', ...CORE], ['brood', 'abd', ...CORE],
    ...CAGE.map((c) => ['c' + c.k, 'abd', HUB[0] + Math.cos(c.phi) * 0.16, HUB[1] + Math.sin(c.phi) * 0.16, HUB[2]]),
  ];
  NEEDLES.forEach((r, k) => table.push(['eye' + k, null, Math.cos(k * 1.26) * 1.3, 2.6, Math.sin(k * 1.26) * 1.3]));
  for (let i = 0; i < 8; i++) { const h = legHip(i); table.push(['up' + i, null, h[0], W_BODY + h[1], h[2]], ['lo' + i, null, h[0], W_BODY + h[1] + L1, h[2]]); }
  WG = bakeModel(table, 0.03, (g, I, B) => {
    const bow = (k = 0.8, a = 0.04) => (t) => Math.pow(Math.max(0, Math.sin(PI * (a + (1 - a) * t))), k);
    // ---- the trunk: a low hull of plates, each lying over the next, and light in the joints ----
    g.on(I.body, B.body, () => {
      g.loft([[0, 0.06, -0.72, 0.12, 1, 1], [0, 0.08, -0.45, 0.3, 0.8, 1.05], [0, 0.08, -0.05, 0.37, 0.72, 1.1], [0, 0.1, 0.32, 0.33, 0.8, 1.05], [0, 0.16, 0.62, 0.2, 1, 1]], { n: 13, sides: 12, v: 0.12, capA: true, capB: true, up: [0, 1, 0] });
      for (let k = 0; k < 4; k++) {                                       // four plates, like the lames of a gauntlet
        const z = 0.42 - k * 0.29, w = [0.36, 0.44, 0.43, 0.34][k], pts = [];
        for (let j = 0; j <= 10; j++) { const a = -0.2 + (j / 10) * (PI + 0.4); pts.push([Math.cos(a) * w, 0.07 + Math.sin(a) * w * 0.86, z - 0.1 * Math.abs(Math.cos(a))]); }
        g.sweep(pts, 1, { sides: 4, up: [0, 0, 1], flat: (t) => [0.17 * bow(0.5, 0.06)(t) + 0.01, 0.032], v: [SHELL, SHELL], sm: false });
        if (k < 3) g.sweep(pts.map(([x, y, q]) => [x * 0.93, 0.07 + (y - 0.07) * 0.93, q - 0.15]).slice(1, 10), (t) => 0.022 * bow()(t), { sides: 4, c: GLOW.mid, ink: 0 });
      }
      for (let i = 0; i < 8; i++) { const h = legHip(i); g.sph(0.14, 8, 6, { p: [h[0], h[1], h[2]], v: 0.1 }); }
    });
    // ---- the neck: a short thick stack ----
    {
      const P = []; for (let i = 0; i <= 8; i++) { const t = i / 8; P.push([0, lerp(1.16, 1.48, t) + 0.05 * Math.sin(PI * t), lerp(0.46, 0.84, t)]); }
      g.sweep(P, (t, i) => (0.2 - 0.05 * t) * (i % 2 ? 1.1 : 0.86), { sides: 9, v: 0.14, bones: (t) => (t < 0.2 ? I.body : t < 0.6 ? [I.body, I.neck, (t - 0.2) / 0.4] : [I.neck, I.head, (t - 0.6) / 0.4]) });
    }
    // ---- behind the shield: a long hood of a skull running back in one smooth line, and the furnace of its throat ----
    g.on(I.head, B.head, () => {
      g.loft([[0, -0.06, -0.06, 0.45, 1.5, 0.98], [0, 0.04, -0.2, 0.4, 1.3, 0.96], [0, 0.2, -0.42, 0.29, 1.1, 0.9], [0, 0.4, -0.7, 0.18, 0.95, 0.85], [0, 0.58, -0.98, 0.075, 0.9, 0.8], [0, 0.66, -1.12, 0.012]], { n: 14, sides: 14, v: SHELL, gloss: 1, up: [0, 1, 0], capB: true });
      for (const [r, hex, z] of [[1, GLOW.deep, -0.04], [0.8, GLOW.mid, -0.034], [0.56, GLOW.core, -0.028], [0.28, GLOW.hot, -0.022]]) g.cyl(r, r, 0.004, 20, { p: [0, 0, z], r: [PI / 2, 0, 0], s: [0.45, 1, 0.56], c: hex, ink: 0 });
      // the light in the seams, seen while it is shut
      for (const d of [34, 146, 270]) { const P = []; for (let k = 0; k <= 7; k++) { const p = face(d, lerp(0.0, 0.93, k / 7)); P.push([p[0], p[1], p[2] - 0.022]); } g.sweep(P, (t) => 0.034 * (1 - 0.55 * t), { sides: 5, c: [GLOW.hot, GLOW.mid], ink: 0, bone: I.seam }); }
      // needles all round the throat, pointing in: only an open trap shows them
      for (let k = 0; k < 15; k++) { const d = k * 24 + 9 * Math.sin(k * 2.3), L = [0.36, 0.2, 0.44, 0.27, 0.32][k % 5], a = face(d, 0.72), c = 1 - L * 1.5; g.sweep([[a[0], a[1], -0.03], [a[0] * 0.88, a[1] * 0.88, 0.09], [a[0] * c, a[1] * c, 0.1]], (t) => 0.03 * (1 - t) + 0.002, { sides: 4, v: 1, dye: 'bone', ink: 0.45 }); }
    });
    PLATES.forEach(([n, a0, a1], k) => g.on(I[n], B.head, () => {
      plate(g, a0, a1, { v: 0.2, gloss: 1, sm: true });
      // three long hooks on the inside of its lip
      const m = (a0 + a1) / 2; for (const [q, u, l] of [[0.3, 0, 0.3], [0.5, -0.24, 0.24], [0.5, 0.24, 0.2]]) { const p = face(m + u * (a1 - a0), q); g.sweep([[p[0], p[1], p[2] - 0.07], [p[0] * 0.9, p[1] * 0.9, p[2] - 0.07 - l * 0.6], [p[0] * 0.6, p[1] * 0.6, p[2] - 0.07 - l]], (t) => 0.034 * (1 - t) + 0.002, { sides: 5, v: 1, dye: 'bone', ink: 0.5 }); }
      // the lights: no two alike, and nothing that could be called a pair
      for (const [d, q, r, w] of [[[104, 0.42, 0.075, 1.5], [70, 0.62, 0.042, 1], [122, 0.74, 0.03, 1], [84, 0.84, 0.024, 1]], [[4, 0.5, 0.05, 1.7], [-34, 0.36, 0.034, 1], [-58, 0.6, 0.044, 1.3], [16, 0.8, 0.024, 1]], [[176, 0.62, 0.036, 1], [204, 0.4, 0.028, 1], [226, 0.66, 0.026, 1.4]]][k]) {
        const p = face(d, q), e = 0.02, u = face(d, q + e), t = face(d + 2, q), A = new THREE.Vector3(u[0] - p[0], u[1] - p[1], u[2] - p[2]), T = new THREE.Vector3(t[0] - p[0], t[1] - p[1], t[2] - p[2]), nn = T.cross(A).normalize(); if (nn.z < 0) nn.negate();
        const Q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), nn).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), d * 0.03));
        g.sph(r * 1.4, 9, 6, { p, q: Q, s: [w, 1, 0.3], v: 0.02, ink: 0 }); g.sph(r, 9, 6, { p: [p[0] + nn.x * r * 0.15, p[1] + nn.y * r * 0.15, p[2] + nn.z * r * 0.15], q: Q, s: [w, 1, 0.42], c: GLOW.core, ink: 0, bone: I['e' + n] });
        g.sph(r * 0.5, 7, 5, { p: [p[0] + nn.x * r * 0.32, p[1] + nn.y * r * 0.32, p[2] + nn.z * r * 0.32], q: Q, s: [w, 1, 0.5], c: GLOW.hot, ink: 0, bone: I['e' + n] });
      }
    }));
    // ---- the belly: a core that burns, dark splinters going round it, and the claw that holds it without touching it ----
    g.sph(0.36, 14, 10, { p: CORE, v: 0.1, bone: I.abd, ink: 0.7 });
    g.on(I.lamp, null, () => {
      g.sph(0.4, 18, 12, { p: CORE, c: [GLOW.mid, GLOW.core], ink: 0.8 });
      g.sph(0.41, 14, 10, { p: [CORE[0], CORE[1] + 0.045, CORE[2] + 0.02], s: 0.93, c: GLOW.core, ink: 0 });
      g.sph(0.3, 12, 8, { p: [CORE[0], CORE[1] + 0.17, CORE[2] + 0.03], c: GLOW.hot, ink: 0 });
    });
    g.on(I.brood, B.brood, () => {
      [[0.58, 0.2, 0.3], [0.62, 2.4, -0.5], [0.55, 4.2, 0.6], [0.66, 5.3, -0.2]].forEach(([R, a, y], k) => g.octa(0.09, { p: [Math.cos(a) * R, y * 0.6, Math.sin(a) * R], s: [0.6, 2.1 - k * 0.2, 0.6], r: [0.5 + k, 0, 0.7 * k], v: 0.05, sm: false }));
    });
    g.on(I.abd, null, () => {
      g.loft([[HUB[0], HUB[1] - 0.04, HUB[2] + 0.28, 0.14], [HUB[0], HUB[1], HUB[2] + 0.06, 0.24], [HUB[0], HUB[1] + 0.03, HUB[2] - 0.16, 0.2], [HUB[0], HUB[1] + 0.07, HUB[2] - 0.34, 0.06]], { n: 8, sides: 10, v: 0.13, capA: true, capB: true, up: [0, 1, 0] });
    });
    for (const c of CAGE) g.on(I['c' + c.k], HUB, () => {
      const cs = Math.cos(c.phi), sn = Math.sin(c.phi), D = c.L, dy = CORE[1] - HUB[1], line = (t) => [cs * 0.16, sn * 0.16, 0].map((q, i) => (i < 2 ? q : 0));
      const P = (t, off) => { const r = lerp(0.16, 0, 0) + (c.R - 0.16) * Math.pow(Math.sin(PI * Math.min(1, t * 1.02 + 0.0)), 0.72) * (t < 0.5 ? 1 : lerp(1, 1.06, (t - 0.5) * 2)) + (t > 0.85 ? (t - 0.85) * 0.5 : 0) + off, z = -D * t; return [cs * r, sn * r + dy * smooth(clamp01(t * 2.2)), z]; };
      const pts = [], in1 = []; for (let j = 0; j <= 14; j++) { pts.push(P(j / 14, 0)); if (j > 1 && j < 13) in1.push(P(j / 14, -0.035)); }
      const W = (t) => 0.27 * Math.pow(Math.max(0, Math.sin(PI * Math.pow(0.03 + 0.97 * t, 0.85))), 0.85) + 0.012;
      g.sweep(pts, 1, { sides: 6, up: [cs, sn, 0], flat: (t) => [0.05 * (1 - 0.6 * t), W(t)], v: [SHELL, 0.36] });
      g.sweep(pts.map((p, j) => [p[0] + cs * 0.04, p[1] + sn * 0.04, p[2]]).slice(1), (t) => 0.026 * (1 - t) + 0.006, { sides: 4, v: [RIDGE, 0.7], sm: false, ink: 0 });      // a ridge down the back of it
      g.sweep(in1, 1, { sides: 4, up: [cs, sn, 0], flat: (t) => [0.01, W(0.12 + 0.76 * t) * 0.72], c: [GLOW.mid, GLOW.deep], sm: false, ink: 0 });      // and the light of the core on the inside
    });
    // ---- the needles ----
    NEEDLES.forEach((L, k) => g.on(I['eye' + k], B['eye' + k], () => {
      g.sweep([[0, 0, -L * 0.5], [0, 0, -L * 0.3], [0, 0, -L * 0.1], [0, 0, L * 0.4], [0, 0, L * 1.1]], (t) => [0.004, 0.05, 0.075, 0.042, 0.004][Math.round(t * 4)], { sides: 4, c: [GLOW.mid, GLOW.core], sm: false, ink: 1 });
      g.octa(0.05, { p: [0, 0, -L * 0.1], s: [1, 1, 3.2], c: GLOW.hot, ink: 0 });
    }));
    // ---- eight scythes: a flat arm with an edge on top that runs on past the knee, and one long blade to stand on ----
    for (let i = 0; i < 8; i++) {
      const front = i % 4 === 0;
      g.on(I['up' + i], B['up' + i], () => {
        g.loft([[0, -0.05, 0, 0.1], [0, L1 * 0.14, 0.01, 0.105, 0.62, 1.2], [0, L1 * 0.5, 0.03, 0.082, 0.55, 1.35], [0, L1 * 0.86, 0.02, 0.09, 0.6, 1.2], [0, L1, 0.0, 0.1, 0.75, 1]], { n: 11, sides: 6, v: SHELL, up: [1, 0, 0], capB: true });
        g.sweep([[0, L1 * 0.12, 0.09], [0, L1 * 0.5, 0.14], [0, L1 * 0.9, 0.13], [0, L1 + 0.3, 0.17], [0, L1 + (front ? 0.92 : 0.66), 0.1]], 1, { sides: 4, up: [1, 0, 0], flat: (t) => [0.03 * (1 - t) + 0.006, 0.075 * Math.pow(Math.max(0, Math.sin(PI * (0.08 + 0.9 * t))), 0.7) + 0.005], v: [SHELL, 0.62], sm: false });      // the edge, and the spur it ends in
        g.sph(0.115, 8, 6, { p: [0, L1, 0], v: 0.1 });
for (const s of [1, -1]) g.sweep([[s * 0.056, L1 * 0.24, 0.01], [s * 0.05, L1 * 0.5, 0.05], [s * 0.054, L1 * 0.8, 0.03]], 1, { sides: 4, up: [1, 0, 0], flat: (t) => [0.012, 0.03 * bow(0.7)(t) + 0.002], c: GLOW.mid, ink: 0, sm: false });      // a slit of light along each flank
        g.torus(0.105, 0.03, 5, 12, { p: [0, L1 - 0.02, 0], r: [PI / 2, 0, 0], c: GLOW.core, ink: 0.5 });      // and a ring of it in the knee
      });
      g.on(I['lo' + i], B['lo' + i], () => {
        const P = [[0, -0.06, 0.02], [0, L2 * 0.12, 0.08], [0, L2 * 0.34, 0.15], [0, L2 * 0.6, 0.14], [0, L2 * 0.84, 0.06], [0, L2, 0]], n = 15, pts = [];
        for (let j = 0; j <= n; j++) { const f = (j / n) * 5, k = Math.min(4, Math.floor(f)), u = f - k, q = (a) => P[Math.max(0, Math.min(5, a))]; pts.push([0, 1, 2].map((d) => { const [a, b, c, e] = [q(k - 1)[d], q(k)[d], q(k + 1)[d], q(k + 2)[d]]; return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - e) * u * u + (3 * b - a - 3 * c + e) * u * u * u); })); }
        g.sweep(pts, 1, { sides: 4, up: [1, 0, 0], flat: (t) => [0.05 * (1 - 0.75 * t) + 0.004, (0.135 * (1 - t * 0.35)) * Math.pow(Math.max(0, 1 - t), 0.42) + 0.006], v: (t) => (t < 0.7 ? SHELL + 0.1 * t : lerp(0.7, 1.05, (t - 0.7) / 0.3)), dye: (v) => (v > 0.6 ? 'bone' : 'ichor'), sm: false });
      });
    }
  }, { hide: 0.08, dye: 'ichor', gloss: 0.85 });
  return WG;
}

// tack for the ones that are ridden: a cushion, a high back of brass, and a girth
export function widowSaddle() {
  if (SADDLE) return SADDLE;
  const g = new Geo({ ink: 0.026, dye: 'leather', smooth: true });
  g.sph(0.34, 10, 7, { p: [0, 0.56, -0.06], s: [0.95, 0.4, 1.15], v: 0.34, dye: 'saffron' });
  for (const [z, r, tilt] of [[0.28, 0.2, 0.3], [-0.38, 0.26, -0.3]]) g.torus(r, 0.05, 5, 12, { p: [0, 0.52, z], r: [tilt, 0, 0], s: [1, 1.25, 1], v: 0.72, dye: 'brass' }, PI);
  for (const s of [-1, 1]) {
    g.sweep([[s * 0.28, 0.54, -0.05], [s * 0.52, 0.3, -0.05], [s * 0.54, 0.02, -0.05], [s * 0.3, -0.26, -0.05]], 0.05, { sides: 4, flat: [0.35, 1.2], v: 0.34 });
    g.box(0.05, 0.2, 0.17, { p: [s * 0.545, 0.14, -0.05], v: 0.7, dye: 'brass', ink: 0.7 });
  }
  SADDLE = g.build();
  return SADDLE;
}
