// The Devourer's young: what the great worm looks like before its hide has closed. Flesh as soft as dough; the black plates that
// will one day be a skin as dark as space lie along its back one by one, each with two ribs that do not meet yet. Blisters of
// what it was bred in sit down its sides, gills stand out from its neck, and its head is a bud of four lips set with teeth.
// The eldest of them is nearly grown: its ribs have met, and on its neck stands a comb of thorns, with the poison's own light in
// the skin between them.

import { THREE } from '../core/gfx.js';
import { bakeModel } from './rig.js';
import { lerp, smooth, TAU } from '../core/util.js';

const PI = Math.PI;
export const YN = 10, YSP = 0.5, YPET = 4;                                // parts of the body, how far apart, and lips
export const yr = (i) => lerp(0.47, 0.2, Math.pow(i / (YN - 1), 1.3));     // how thick it is there
export const petAng = (k) => (k / YPET) * TAU + PI / 4;
const yz = (i) => -(i + 1) * YSP, made = {};

export function youngModel(eldest) {
  const key = eldest ? 'eldest' : 'young'; if (made[key]) return made[key];
  const table = [['head', null, 0, 0, 0]];
  for (let k = 0; k < YPET; k++) table.push(['pet' + k, 'head', Math.cos(petAng(k)) * 0.4, Math.sin(petAng(k)) * 0.4, 0.24]);
  for (const s of [1, -1]) table.push([s > 0 ? 'gilL' : 'gilR', 'head', s * 0.36, 0.14, -0.04]);
  for (let i = 0; i < YN; i++) table.push(['seg' + i, null, 0, 0, yz(i)]);
  let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;      // the same stars every time
  const FLESH = eldest ? 0.5 : 0.68, BELLY = eldest ? 0.8 : 0.93;
  return (made[key] = bakeModel(table, 0.03, (g, I, B) => {
    // ---- the flesh, in one piece from the neck to the tail, in soft rolls ----
    const keys = [[0.26, 0.39], [0.06, 0.45]];
    for (let i = 0; i < YN; i++) { const r = yr(i), z = yz(i); keys.push([z + YSP * 0.5, r * 0.88], [z + YSP * 0.2, r], [z - YSP * 0.2, r * 0.98]); }
    keys.push([yz(YN - 1) - 0.4, 0.08]);
    const at = (p) => { const f = -p[2] / YSP - 1, i = Math.floor(f), u = smooth(f - i), b = (k) => (k < 0 ? I.head : I['seg' + Math.min(YN - 1, k)]); return i >= YN - 1 ? b(YN - 1) : [b(i), b(i + 1), u]; }, m0 = g.count;
    g.loft(keys.map(([z, r]) => [0, 0, z, r]), { n: 47, sides: 12, v: FLESH, dye: 'gum', capB: true, up: [0, 1, 0], bones: at });
    g.paint((x, y, z, nx, ny) => (ny < -0.42 ? [BELLY, 'gum'] : ny > 0.5 ? [FLESH * 0.62, 'gum'] : undefined), m0);
    for (let i = 0; i < YN; i++) {
      const r = yr(i);
      g.on(I['seg' + i], B['seg' + i], () => {
        // a plate, pointed at both ends, that covers no more than the back
        const over = (z, rr, w, th, span, v, dye) => { const pts = []; for (let j = -4; j <= 4; j++) { const a = (j / 4) * span; pts.push([Math.sin(a) * rr, Math.cos(a) * rr, z - 0.07 * Math.abs(Math.sin(a))]); } g.sweep(pts, (t) => 0.012 + w * Math.pow(1 - Math.abs(t * 2 - 1), 0.55), { sides: 6, flat: [th, 1], v, dye, up: [0, -1, 0], ink: 0.8 }); };
        over(0.02, r * 1.01, 0.225, 0.22, eldest ? 1.32 : 1.08, 0.12, 'abyss');
        if (eldest) over(-0.12, r * 1.06, 0.055, 1, 1.62, 0.9, 'bone');
        else for (const s of [-1, 1]) { const pts = [0.42, 0.72, 1.02, 1.36].map((a) => [s * Math.sin(a) * r * 1.07, Math.cos(a) * r * 1.07, -0.1 - 0.06 * a]); g.sweep(pts, (t) => 0.052 * r * 2.1 * (1 - 0.8 * t) + 0.006, { sides: 5, v: [0.72, 0.94], dye: 'bone', capA: true, ink: 0.7 }); }
        for (let k = 0; k < 3; k++) { const a = (rnd() - 0.5) * 1.7, z = 0.02 + (rnd() - 0.5) * 0.24, q = 0.012 + rnd() * rnd() * 0.026; g.octa(q, { p: [Math.sin(a) * r * 1.13, Math.cos(a) * r * 1.13, z], v: 2.4, dye: k % 3 ? 'chill' : 'window', ink: 0, sm: false }); }
        // blisters full of light, big behind the neck and dwindling
        if (i < YN - 1) for (const s of [-1, 1]) {
          const a = eldest ? 1.72 : 1.6, c = [s * Math.sin(a) * r * 0.97, Math.cos(a) * r * 0.97, 0.02], q = r * (0.36 - 0.012 * i);
          g.sph(q * 1.16, 7, 5, { p: [c[0] * 0.95, c[1], c[2]], s: [0.42, 1, 0.94], v: 0.22, dye: 'ichor', ink: 0.7 });
          g.sph(q, 8, 6, { p: c, s: [0.56, 0.94, 0.86], v: [0.62, 0.94], dye: 'fume', ink: 0 });
          g.octa(q * 0.34, { p: [c[0] + s * q * 0.42, c[1] + q * 0.42, c[2] + q * 0.2], s: [0.6, 1, 1], v: 1.05, dye: 'fume', ink: 0 });
        }
        // what will be thorns
        if (!eldest || i > 4) g.sweep([[0, r * 1.02, 0.08], [0, r * 1.02 + 0.09, 0.0], [0, r * 1.02 + (eldest ? 0.26 : 0.15), -0.14]], (t) => (eldest ? 0.07 : 0.05) * (1 - t) + 0.006, { sides: 5, v: [0.5, 0.95], dye: 'bone', ink: 0.7 });
      });
    }
    // ---- the tail ends in two soft tips ----
    g.on(I['seg' + (YN - 1)], B['seg' + (YN - 1)], () => { for (const s of [-1, 1]) g.sweep([[s * 0.05, 0.0, -0.22], [s * 0.15, 0.02, -0.48], [s * 0.23, 0.12, -0.7], [s * 0.24, 0.26, -0.86]], (t) => 0.095 * (1 - t) ** 0.8 + 0.012, { sides: 6, v: (t) => 0.62 + 0.3 * t, dye: (v) => (v > 0.8 ? 'fume' : 'gum') }); });
    // ---- the head: a throat full of light, and four lips that close over it ----
    g.on(I.head, null, () => {
      g.torus(0.385, 0.085, 6, 18, { p: [0, 0, 0.25], v: 0.5, dye: 'maw' });
      g.cyl(0.4, 0.4, 0.03, 18, { p: [0, 0, 0.25], r: [PI / 2, 0, 0], v: 0.12, dye: 'maw', ink: 0 });
      for (const [r, v, z] of [[0.27, 0.46, 0.272], [0.195, 0.74, 0.28], [0.11, 1.0, 0.288]]) g.cyl(r, r, 0.02, 16, { p: [0, 0, z], r: [PI / 2, 0, 0], v, dye: 'fume', ink: 0 });
      for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU, c = Math.cos(a), q = Math.sin(a), l = k % 2 ? 0.14 : 0.22; g.sweep([[c * 0.36, q * 0.36, 0.27], [c * 0.34, q * 0.34, 0.27 + l * 0.6], [c * 0.25, q * 0.25, 0.27 + l]], (t) => 0.04 * (1 - t) + 0.004, { sides: 4, v: 0.97, dye: 'bone', ink: 0.5 }); }
    });
    for (let k = 0; k < YPET; k++) {          // modelled closed
      const a = petAng(k), c = Math.cos(a), q = Math.sin(a), bn = I['pet' + k], P = (r, z, tan = 0) => [c * r - q * tan, q * r + c * tan, z], m1 = g.count;
      const path = [[0.4, 0.22], [0.5, 0.36], [0.52, 0.56], [0.45, 0.8], [0.31, 1.02], [0.15, 1.18], [0.05, 1.26]], half = [0.3, 0.41, 0.44, 0.38, 0.25, 0.11, 0.02];
      g.loft(path.map(([r, z], j) => [...P(r, z), 1, 0.085 - j * 0.009, half[j]]), { n: 13, sides: 9, v: FLESH + 0.04, dye: 'gum', capA: true, capB: true, up: [c, q, 0], bone: bn, sq: 0.9, tol: 0.07 });
      g.paint((x, y, z, nx, ny) => { const out = nx * c + ny * q; return out < -0.12 ? [z > 0.95 ? 0.42 : 0.3, 'maw'] : z > 1.06 ? [0.9, 'bone'] : undefined; }, m1);          // raw within, and a tip of horn
      // down the outside of it a black plate with two thorns, laid back
      g.loft([[0.47, 0.2], [0.59, 0.36], [0.615, 0.56], [0.545, 0.8], [0.42, 0.98], [0.3, 1.1]].map(([r, z], j) => [...P(r, z), 1, 0.04, [0.05, eldest ? 0.31 : 0.24, eldest ? 0.35 : 0.27, 0.23, 0.12, 0.015][j]]), { n: 11, sides: 7, v: 0.13, dye: 'abyss', capA: true, capB: true, up: [c, q, 0], bone: bn, tol: 0.09, ink: 0.7 });
      for (const [z, r, l] of [[0.42, 0.66, 0.26], [0.7, 0.6, 0.2]]) g.sweep([P(r - 0.05, z - 0.02), P(r + 0.07, z - 0.05), P(r + 0.1, z - l)], (t) => 0.055 * (1 - t) + 0.005, { sides: 5, v: [0.6, 0.96], dye: 'bone', bone: bn, ink: 0.6 });
      g.sweep([P(0.12, 1.2), P(0.05, 1.33), P(-0.06, 1.42)], (t) => 0.05 * (1 - t) + 0.005, { sides: 5, v: 0.98, dye: 'bone', bone: bn });
      for (const s of [-1, 1]) for (let j = 0; j < 5; j++) { const u = j / 4, r = lerp(0.46, 0.24, u * u), z = lerp(0.38, 1.05, u), w = s * lerp(0.36, 0.15, u), l = 0.17 - 0.07 * u; g.sweep([P(r - 0.02, z, w), P(r - l * 0.6, z + 0.03, w * 0.86), P(r - l, z + 0.07, w * 0.66)], (t) => 0.036 * (1 - t) + 0.003, { sides: 3, v: 0.97, dye: 'bone', bone: bn, ink: 0.5 }); }
      for (let j = 0; j < 3; j++) { const z = 0.46 + j * 0.2, r = 0.46 - j * 0.09; g.sweep([P(r, z), P(r - 0.09, z + 0.01), P(r - 0.15, z - 0.05)], (t) => 0.034 * (1 - t) + 0.003, { sides: 3, v: 0.95, dye: 'bone', bone: bn, ink: 0.5 }); }
    }
    // ---- gills ----
    for (const s of [1, -1]) { const n = s > 0 ? 'gilL' : 'gilR', o = B[n]; g.on(I[n], o, () => {
      for (let k = 0; k < 3; k++) {
        const th = 0.72 + k * 0.52, ux = s * Math.sin(th), uy = Math.cos(th), l = (eldest ? 1.25 : 1) * (0.62 - 0.07 * k), base = [ux * 0.4 - o[0], uy * 0.4 - o[1], 0.04 - 0.05 * k], pt = (d, z) => [base[0] + ux * d, base[1] + uy * d + 0.06 * d, base[2] + z], line = [pt(0, 0), pt(l * 0.34, -0.05), pt(l * 0.68, -0.2), pt(l * 0.86, -0.46)];
        g.sweep(line, (t) => 0.052 * (1 - 0.72 * t), { sides: 5, v: [0.42, 0.62], dye: eldest ? 'ichor' : 'maw' }); g.sph(0.052, 7, 5, { p: line[3], v: 0.96, dye: 'fume', ink: 0.4 });
        for (let j = 1; j <= 4; j++) { const t = j / 5, i = Math.min(2, Math.floor(t * 3)), f = t * 3 - i, m = line[i].map((v, q) => v + (line[i + 1][q] - v) * f), h = 0.2 - 0.022 * j; g.sweep([m, [m[0] + s * 0.03, m[1] - h * 0.5, m[2] - h * 0.42], [m[0] + s * 0.02, m[1] - h, m[2] - h * 0.95]], (u) => 0.024 * (1 - 0.6 * u), { sides: 3, v: [0.5, 0.86], dye: eldest ? 'ichor' : 'maw', ink: 0.4 }); }
      }
    }); }
    if (!eldest) return;
    // ---- the comb of the eldest ----
    const comb = (bone, o, r, h) => g.on(bone, o, () => {
      const thorn = [[0, r * 0.86, 0.16], [0, r + h * 0.42, 0.12], [0, r + h * 0.8, -0.02], [0, r + h, -0.26]], rear = [[0, r * 0.86, -0.4], [0, r + h * 0.26, -0.43], [0, r + h * 0.52, -0.47], [0, r + h * 0.74, -0.42]];
      g.sweep(thorn, (t) => 0.082 * (1 - t) ** 0.8 + 0.01, { sides: 6, flat: [0.8, 1], v: [0.55, 0.99], dye: 'bone' });
      const web = (A, Q, C, v) => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([...A, ...Q, ...C, ...A, ...C, ...Q]), 3)); geo.computeVertexNormals(); g.add(geo, { v, dye: 'fume', ink: 0, sm: false }); };
      for (let j = 0; j < 3; j++) { const v = 0.42 + j * 0.16; web(thorn[j], rear[j], thorn[j + 1], v); web(rear[j], rear[j + 1], thorn[j + 1], v + 0.07); }
      g.sweep([rear[0], rear[1], rear[2], rear[3], thorn[3]], () => 0.016, { sides: 4, v: 0.98, dye: 'fume', ink: 0.6 });
    });
    comb(I.head, null, 0.42, 0.62); [1.0, 1.16, 1.02, 0.76, 0.48].forEach((h, i) => comb(I['seg' + i], B['seg' + i], yr(i), h));
  }, { hide: 0.62, dye: 'gum', gloss: (v) => (v < 0.3 ? 0.9 : 0.55) }));
}
