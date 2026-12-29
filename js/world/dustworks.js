// The Dust Works: where the Imperium makes its Worm Dust. White tile, green to the hip, copper and glass, and everything overflowing with
// amber. gyre.js lays it out; what it is laid out from is here, and so are the walls that are not there.

import { THREE, Geo } from '../core/gfx.js';
import { ACCENT, DUSTY, HIGH } from '../config.js';
import { clamp01, lerp, makeRng, smooth, TAU } from '../core/util.js';
import { Pens } from './floortex.js';
import { DUST, DREAMS, DRIFTS, VENTS, BELLS, floorAt } from './gyremap.js';

const PI = Math.PI, HALF = PI / 2;

// ================================================================== the ground
// White tile, cracked and stained, and trodden with amber. T: how many metres it covers; a square of it fits onto itself
export function tiles(g, rng, T, s = 0.8, round = 0) {
  const { hued, g8 } = Pens, n = Math.round(T / s), o = round ? -T / 2 : 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = o + i * s, y = o + j * s; if (round && Math.hypot(x + s / 2, y + s / 2) > round + s) continue;
    const green = (i + j * 2) % 5 === 0, v = (green ? 0.46 : 0.8) * rng.range(0.86, 1.08), d = 0.03, hex = green ? '#5c9088' : ['#cfd0c0', '#c4ccc4', '#d6ccb8'][rng.int(0, 2)];
    g.fillStyle = hued(v * 1.2, hex, 1, 0.9); g.fillRect(x + d, y + d, s - d * 2, s - d * 2); g.fillStyle = hued(v * 0.8, hex, 1, 0.9); g.fillRect(x + d + 0.05, y + d + 0.05, s - d * 2 - 0.05, s - d * 2 - 0.05); g.fillStyle = hued(v, hex, 1, 0.9); g.fillRect(x + d + 0.05, y + d + 0.05, s - d * 2 - 0.1, s - d * 2 - 0.1);
    if (rng.chance(0.1)) { g.strokeStyle = g8(0.12, 0.8); g.lineWidth = 0.035; g.beginPath(); g.moveTo(x + rng() * s, y + d); g.lineTo(x + s * rng.range(0.3, 0.7), y + s * 0.5); g.lineTo(x + rng() * s, y + s - d); g.stroke(); }
    if (rng.chance(0.03)) { g.fillStyle = hued(0.16, '#4a3440'); g.fillRect(x + d, y + d, s - d * 2, s - d * 2); }
  }
}
export function spilled(g, rng, n, at, wrap = (fn) => fn(0, 0)) {
  const { hued, soft } = Pens;
  for (let i = 0; i < n; i++) {
    const [x, y] = at(), r = rng.range(0.4, 1.7), bits = Array.from({ length: 10 }, () => [rng() * TAU, r * rng.range(0.3, 1.2), rng.range(0.6, 0.9), rng.range(0.02, 0.06)]);
    wrap((dx, dy) => { soft(g, x + dx, y + dy, r, hued(0.55, '#e09030', 0.62, 1.2), hued(0.55, '#e09030', 0, 1.2)); for (const [b, e, v, q] of bits) { g.fillStyle = hued(v, '#ffc860', 1, 1.2); g.beginPath(); g.arc(x + dx + Math.cos(b) * e, y + dy + Math.sin(b) * e, q, 0, TAU); g.fill(); } });
  }
}
// The Retort: a gutter that winds in to the drain. Whatever is spilt goes round again
export function retortFloor(g, rng) {
  const { hued, g8, GOLD } = Pens; tiles(g, rng, 31.2, 0.8, 14.6);
  const ring = (r, w, v, hex = GOLD) => { g.strokeStyle = g8(0.05, 0.9); g.lineWidth = w + 0.14; g.beginPath(); g.arc(0.03, 0.04, r, 0, TAU); g.stroke(); g.strokeStyle = hued(v, hex, 1, 1.15); g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); };
  for (const [w, v, h] of [[0.96, 0.06, '#1c1020'], [0.8, 0.44, GOLD], [0.58, 0.16, '#3c2418'], [0.4, 0.6, '#f0a03c']]) { g.strokeStyle = hued(v, h, 1, 1.2); g.lineWidth = w; g.beginPath(); for (let i = 0; i <= 320; i++) { const t = i / 320, a = t * TAU * 1.75 + 0.4, r = 12.9 - 11 * t; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.stroke(); }
  g.fillStyle = hued(0.06, '#1c1020'); g.beginPath(); g.arc(0, 0, 2.1, 0, TAU); g.fill(); ring(2.05, 0.2, 0.55); ring(1.35, 0.08, 0.5);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.strokeStyle = hued(0.45, GOLD, 1, 1.1); g.lineWidth = 0.11; g.beginPath(); g.moveTo(Math.cos(a) * 0.4, Math.sin(a) * 0.4); g.lineTo(Math.cos(a) * 1.95, Math.sin(a) * 1.95); g.stroke(); }
  spilled(g, rng, 46, () => { const a = rng() * TAU, q = Math.sqrt(rng()) * 13.6; return [Math.cos(a) * q, Math.sin(a) * q]; });
}

// ================================================================== the walls
const jar = (g, x, y, z, k = 1, full = true) => { g.cyl(0.16 * k, 0.18 * k, 0.4 * k, 9, { p: [x, y + 0.2 * k, z], c: full ? [DUSTY.deep, DUSTY.core] : [0x24405c, 0x6c9ca4] }); g.cyl(0.12 * k, 0.12 * k, 0.08 * k, 7, { p: [x, y + 0.44 * k, z], v: 0.66, dye: 'brass' }); };
export const LOW = 2.2;                                                 // so that one can look over the next wall, but not over the one after it
// k: 0 glass full of it, 1 shelves, 2 valves; 3 and 4: the low ones between the passages
export function dustBay(g, rng, k, small, W = 5) {
  if (k > 2) {
    g.box(W, LOW, 0.42, { p: [0, LOW / 2, -0.21], v: [0.36, 0.62], dye: 'chalk' }); g.box(W + 0.02, 0.92, 0.5, { p: [0, 0.46, -0.21], v: [0.2, 0.36], dye: 'verdigris' }); g.box(W + 0.02, 0.07, 0.56, { p: [0, 0.95, -0.21], v: 0.56, dye: 'brass' }); g.box(W + 0.02, 0.13, 0.58, { p: [0, LOW, -0.21], v: 0.62, dye: 'brass' });
    for (let i = 0; i < 6; i++) g.box(0.035, LOW - 1.1, 0.03, { p: [(i + 0.5) / 6 * W - W / 2, (LOW + 0.98) / 2, 0.005], v: 0.26, dye: 'verdigris', ink: 0 }); g.box(W, 0.035, 0.03, { p: [0, 1.56, 0.005], v: 0.26, dye: 'verdigris', ink: 0 });
    if (k === 4) { const s = rng.range(-1.3, 1.3); g.cyl(0.13, 0.13, LOW + 0.7, 8, { p: [s, (LOW + 0.7) / 2, 0.14], v: [0.3, 0.56], dye: 'sienna', tex: 'iron' }); for (const y of [0.5, 1.5, LOW + 0.5]) g.torus(0.18, 0.05, 5, 10, { p: [s, y, 0.14], r: [HALF, 0, 0], v: 0.7, dye: 'brass' }); g.torus(0.2, 0.04, 5, 14, { p: [s, 1.02, 0.34], v: 0.6, dye: 'crimson' }); g.box(0.34, 0.04, 0.03, { p: [s, 1.02, 0.34], v: 0.5, dye: 'crimson', ink: 0 }); g.box(0.04, 0.34, 0.03, { p: [s, 1.02, 0.34], v: 0.5, dye: 'crimson', ink: 0 }); }
    else { const s = rng.range(-1.2, 0.8); g.box(1.5, 0.07, 0.3, { p: [s, 1.5, 0.12], v: 0.46, dye: 'wood' }); for (let i = 0; i < 4; i++) if (i !== 2) jar(g, s - 0.54 + i * 0.36, 1.53, 0.12, 0.86, i !== 0); }
    return;
  }
  g.box(W, 9, 0.6, { p: [0, 4.5, -0.5], v: [0.44, 0.06], dye: 'chalk' }); g.box(W, 1.9, 0.24, { p: [0, 0.95, -0.1], v: [0.2, 0.36], dye: 'verdigris' }); g.box(W, 0.12, 0.34, { p: [0, 1.95, -0.1], v: 0.6, dye: 'brass' });
  for (let i = 0; i < 7; i++) g.box(0.04, 5.6, 0.05, { p: [((i + 0.5) / 7 - 0.5) * W, 4.8, -0.19], v: (0.24), dye: 'verdigris', ink: 0 }); for (let i = 0; i < 6; i++) g.box(W, 0.04, 0.05, { p: [0, 2.6 + i * 0.8, -0.19], v: 0.24 * (1 - i / 8), dye: 'verdigris', ink: 0 });
  if (k === 0) { for (const x of [-1.35, 0, 1.35]) { g.cyl(0.46, 0.46, 5.2, 13, { p: [x, 3.5, 0.3], c: [DUSTY.core, x ? DUSTY.deep : DUSTY.mid] }); for (const y of [0.8, 2.6, 4.6, 6.2]) g.cyl(0.54, 0.54, 0.16, 13, { p: [x, y, 0.3], v: 0.66 - y * 0.05, dye: 'brass' }); g.cyl(0.3, 0.56, 0.7, 12, { p: [x, 0.42, 0.3], v: 0.4, dye: 'verdigris' }); g.box(0.09, 4.2, 0.05, { p: [x - 0.2, 3.5, 0.74], c: DUSTY.hot, ink: 0 }); } g.sweep([[-1.35, 6.2, 0.3], [-1.35, 7.2, 0.3], [0, 7.6, 0.3], [1.35, 7.2, 0.3], [1.35, 6.2, 0.3]], 0.17, { sides: 7, v: 0.4, dye: 'sienna', tex: 'iron' }); }
  else if (k === 1) for (let r = 0; r < 4; r++) { g.box(W - 0.6, 0.1, 0.7, { p: [0, 2.4 + r * 1.05, 0.2], v: 0.42, dye: 'wood' }); for (let c = 0; c < 9; c++) if ((r * 5 + c * 3 + 30) % 6) jar(g, -1.92 + c * 0.48, 2.45 + r * 1.05, 0.26, 1.15, (r + c * 2) % 5 > 0); }
  else { g.box(2.6, 2.6, 0.3, { p: [0, 3.6, -0.05], v: [0.2, 0.42], dye: 'iron' }); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const x = -0.8 + i * 0.8, y = 3.1 + j * 1.0; g.cyl(0.3, 0.3, 0.1, 14, { p: [x, y, 0.14], r: [HALF, 0, 0], v: 0.86, dye: 'chalk' }); g.torus(0.3, 0.05, 5, 16, { p: [x, y, 0.18], v: 0.64, dye: 'brass' }); g.box(0.04, 0.24, 0.03, { p: [x + 0.05, y + 0.06, 0.21], r: [0, 0, -0.7 + i * 0.9 - j], v: 0.4, dye: 'crimson', ink: 0 }); } for (const s of [-1, 1]) g.sweep([[s * 1.9, 0.1, 0.24], [s * 1.9, 3.6, 0.24], [s * 1.6, 5.2, 0.24], [s * 0.6, 6.2, 0.2], [s * 0.5, 8.6, 0.2]], 0.24, { sides: 8, v: (t) => 0.56 * (1 - 0.7 * t), dye: 'sienna', tex: 'iron' }); for (const s of [-1, 1]) for (const y of [0.9, 2.9]) g.torus(0.3, 0.08, 6, 14, { p: [s * 1.9, y, 0.24], r: [HALF, 0, 0], v: 0.68, dye: 'brass' }); }
  if (small) return;
  for (const s of [-1, 1]) { g.cyl(0.24, 0.28, 8.6, 8, { p: [s * (W / 2 - 0.02), 4.3, 0.1], v: [0.5, 0.06], dye: 'verdigris' }); for (const y of [0.4, 3.2, 6.0]) g.cyl(0.36, 0.36, 0.18, 8, { p: [s * (W / 2 - 0.02), y, 0.1], v: 0.62 - y * 0.05, dye: 'brass' }); }
}
export function dustKerb(g, rng, W) {
  g.box(W, 0.36, 0.4, { p: [0, 0.18, -0.2], v: [0.24, 0.42], dye: 'verdigris' }); g.box(W, 0.08, 0.48, { p: [0, 0.4, -0.2], v: 0.6, dye: 'brass' }); if (rng.chance(0.5)) { const x = rng.range(-1.4, 1.4); g.cyl(0.13, 0.13, 0.3, 8, { p: [x, 0.52, -0.2], v: 0.7, dye: 'brass' }); g.sph(0.15, 8, 6, { p: [x, 0.7, -0.2], c: [DUSTY.mid, DUSTY.hot], ink: 0.5 }); }
}
// Where a hall begins: two posts, and a globe of it on either
export function dustDoor(g, w) { for (const s of [-1, 1]) { const x = s * (w / 2 + 0.05); g.box(0.5, 2.7, 0.5, { p: [x, 1.35, 0.1], v: [0.24, 0.5], dye: 'verdigris' }); for (const y of [0.3, 1.5, 2.7]) g.box(0.6, 0.14, 0.6, { p: [x, y, 0.1], v: 0.62, dye: 'brass' }); g.cyl(0.2, 0.26, 0.2, 10, { p: [x, 2.86, 0.1], v: 0.5, dye: 'brass' }); g.sph(0.27, 11, 8, { p: [x, 3.12, 0.1], c: [DUSTY.mid, DUSTY.hot], ink: 0.6 }); } }
export const dustColumn = (g, r) => { g.cyl(r * 1.1, r * 1.2, 0.4, 14, { p: [0, 0.2, 0], v: [0.2, 0.44], dye: 'verdigris' }); g.cyl(r * 0.8, r * 0.8, 4.4, 14, { p: [0, 2.6, 0], c: [DUSTY.core, DUSTY.deep] }); for (const y of [0.5, 2.2, 3.9]) g.torus(r * 0.86, 0.1, 6, 18, { p: [0, y, 0], r: [HALF, 0, 0], v: 0.62, dye: 'brass' }); };

// ================================================================== what stands there
// a still: an onion of copper on a brick stove, its neck bent over into a jar as tall as a man
export function alembic(g, o = {}) {
  g.cyl(1.1, 1.25, 1.0, 14, { p: [0, 0.5, 0], v: [0.26, 0.44], dye: 'rust' }); g.box(0.7, 0.42, 0.2, { p: [0, 0.42, 1.12], c: [ACCENT.fire.deep, DUSTY.core] }); g.torus(1.12, 0.09, 6, 22, { p: [0, 1.02, 0], r: [HALF, 0, 0], v: 0.7, dye: 'brass' });
  g.shell((u, a) => { const q = u < 0.45 ? 1.0 + 0.36 * Math.sin((u / 0.45) * PI * 0.62) : 0.2 + 1.14 * Math.pow(Math.max(0, 1 - (u - 0.45) / 0.55), 0.85); return [Math.sin(a) * q, 1.0 + u * 2.7, Math.cos(a) * q]; }, [0, 0.1, 0.22, 0.34, 0.45, 0.56, 0.68, 0.8, 0.92, 1], 22, { v: [0.34, 0.68], dye: 'sienna', tex: 'iron' });
  g.torus(1.36, 0.07, 6, 24, { p: [0, 2.0, 0], r: [HALF, 0, 0], v: 0.72, dye: 'brass' }); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.sph(0.06, 6, 4, { p: [Math.sin(a) * 1.4, 2.0, Math.cos(a) * 1.4], v: 0.8, dye: 'brass' }); }
  g.at([0, 1.86, 1.3], [-0.1, 0, 0], (g) => { g.cyl(0.42, 0.42, 0.12, 16, { r: [HALF, 0, 0], v: 0.66, dye: 'brass' }); g.cyl(0.32, 0.32, 0.14, 16, { r: [HALF, 0, 0], c: [DUSTY.mid, DUSTY.core] }); g.sph(0.07, 6, 5, { p: [-0.1, 0.1, 0.08], c: 0xffffff }); });
  if (o.neck !== false) { g.sweep([[0, 3.6, 0], [0, 4.3, 0], [0.3, 4.9, 0], [1.0, 5.0, 0], [1.7, 4.5, 0], [2.0, 3.4, 0], [2.0, 2.2, 0]], (t) => 0.24 - 0.11 * t, { sides: 9, v: [0.42, 0.62], dye: 'sienna', tex: 'iron' }); g.cyl(0.42, 0.42, 1.9, 14, { p: [2.0, 1.4, 0], c: [DUSTY.deep, DUSTY.core] }); for (const y of [0.45, 1.4, 2.35]) g.cyl(0.48, 0.48, 0.12, 14, { p: [2.0, y, 0], v: 0.68, dye: 'brass' }); g.cyl(0.5, 0.56, 0.4, 12, { p: [2.0, 0.2, 0], v: 0.34, dye: 'verdigris' }); }
}
const hump = (u) => u * u * (3 - 2 * u) * 0.62 + 0.38 * Math.sin(u * HALF);
// a heap of it, against a wall or where it was tipped out
function drift(g, x, y, z, r, h) {
  const ph = x * 1.7 + z, big = r > 1.2;
  g.shell((u, a) => { const q = r * (1 - u) * (1 + 0.16 * Math.sin(a * 3 + ph) + 0.08 * Math.sin(a * 7 + ph * 2)); return [x + Math.sin(a) * q, y + h * hump(u) * (1 + 0.12 * Math.sin(a * 5 + ph) * (1 - u)), z + Math.cos(a) * q]; }, big ? [0, 0.12, 0.3, 0.5, 0.7, 0.88, 1] : [0, 0.2, 0.5, 0.8, 1], big ? 20 : 14, { v: [0.34, 0.62], tex: 'sand', dye: 'saffron', sm: true });
  for (let i = 0; i < r * 7; i++) { const a = i * 2.4 + ph, q = r * Math.sqrt(((i * 7) % 11) / 11) * 1.12, u = Math.max(0, 1 - q / r); g.octa(0.045, { p: [x + Math.sin(a) * q, y + h * hump(u) + 0.03, z + Math.cos(a) * q], c: i % 3 ? DUSTY.core : DUSTY.hot, ink: 0 }); }
}
// where the labyrinth's own lines run: seven metres apart, and every way four and a bit wide
const cuts = (o, n) => Array.from({ length: n * 2 }, (_, i) => o + 7 * (i >> 1) + (i % 2 ? 2.1 : -2.1)), CX = [5.7, ...cuts(9, 12), 89.3], CZ = [186.2, ...cuts(189.5, 10), 255.8];
// What lies between the ways: the mains, on a bed of brick. As few pieces as will do
function masses() {
  const W = CX.length - 1, H = CZ.length - 1, solid = new Uint8Array(W * H), out = [], mid = (A, i) => (A[i] + A[i + 1]) / 2;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const F = floorAt(mid(CX, i), mid(CZ, j)); solid[j * W + i] = F ? 0 : 1; }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    if (!solid[j * W + i]) continue; let w = 1, h = 1; while (i + w < W && solid[j * W + i + w]) w++;
    down: while (j + h < H) { for (let k = 0; k < w; k++) if (!solid[(j + h) * W + i + k]) break down; h++; }
    for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) solid[(j + b) * W + i + a] = 0; out.push([CX[i], CX[i + w], CZ[j], CZ[j + h]]);
  }
  return out;
}
const TOP = 0.4;
function mass(g, rng, [a, b, c, d]) {
  const w = b - a, l = d - c, x = (a + b) / 2, z = (c + d) / 2, along = w > l, L = Math.max(w, l), S = Math.min(w, l);
  g.box(w, TOP + 0.3, l, { p: [x, (TOP - 0.3) / 2, z], v: [0.06, 0.2], dye: 'rust', ink: 0 }); if (S < 1.6 || L < 4) return;
  for (const [o, r, y] of [[-0.62, 0.3, 0.3], [0.16, 0.2, 0.2], [0.72, 0.14, 0.14]]) { const A = along ? [a + 0.05, TOP + y, z + o] : [x + o, TOP + y, c + 0.05], E = along ? [b - 0.05, TOP + y, z + o] : [x + o, TOP + y, d - 0.05]; g.seg(A, E, r, r, 8, { v: [0.3, 0.52], dye: r > 0.25 ? 'sienna' : r > 0.18 ? 'verdigris' : 'iron', tex: 'iron' }); for (let u = 1.2; u < L - 0.5; u += 2.6) g.cyl(r * 1.3, r * 1.3, 0.16, 9, { p: along ? [a + u, TOP + y, z + o] : [x + o, TOP + y, c + u], r: along ? [0, 0, HALF] : [HALF, 0, 0], v: 0.6, dye: 'brass' }); }
  for (let u = 2; u < L - 1.5; u += rng.range(3, 6)) { const r = rng.range(0.4, 0.8), o = rng.range(-0.3, 0.5); drift(g, along ? a + u : x + o, TOP, along ? z + o : c + u, r, r * 0.7); }
}
const beds = (g, x, z, n) => { for (let i = 0; i < n; i++) g.at([x + i * 1.9, 0, z], [0, 0, 0], (g) => { for (const y of [0.42, 1.5]) { g.box(1.7, 0.12, 1.2, { p: [0, y, 0], v: 0.36, dye: 'iron' }); g.box(1.56, 0.16, 1.06, { p: [0, y + 0.13, 0], v: 0.6, dye: 'wrap' }); g.box(0.36, 0.16, 0.8, { p: [-0.55, y + 0.26, 0], v: 0.72, dye: 'chalk' }); if ((i + (y > 1)) % 2) g.box(0.9, 0.12, 1.1, { p: [0.3, y + 0.23, 0.04], r: [0, 0.1, 0.03], v: 0.4, dye: 'tyrian' }); } for (const s of [-1, 1]) for (const q of [-1, 1]) g.cyl(0.05, 0.05, 2.1, 6, { p: [s * 0.82, 1.05, q * 0.55], v: 0.4, dye: 'iron' }); }); };
// Everything there is only once, and the dust. S: a Sheaf (gyrethings.js). Gives back what shines, and what falls out of the pipes
export function dustThings(S, B) {
  const rng = makeRng(43), glow = (x, y, z, r = 7, power = 1, color = DUSTY.mid) => B.glows.push({ x, y, z, r, power, color });
  for (const q of masses()) mass(S.to((q[0] + q[1]) / 2, (q[2] + q[3]) / 2), rng, q);
  DRIFTS.forEach(([x, z, r], i) => { const F = floorAt(x, z), y = F ? F.y : 0; drift(S.to(x, z), x, y, z, r, r * (0.36 + 0.4 * rng())); if (r > 1.15 && i % 2 === 0) glow(x + 0.3, y + 1.1, z + 0.3, 5.5, 0.7); });
  // the Weighing Hall: a pair of scales as tall as three men, that has never once hung level
  S.at([23, 0, 190.2], [0, 0.5, 0], (g) => { g.cyl(1.0, 1.2, 0.4, 16, { p: [0, 0.2, 0], v: [0.2, 0.44], dye: 'verdigris' }); g.cyl(0.18, 0.3, 4.2, 10, { p: [0, 2.4, 0], v: 0.6, dye: 'brass' }); g.sph(0.36, 12, 9, { p: [0, 4.6, 0], v: 0.72, dye: 'brass' }); g.at([0, 4.5, 0], [0, 0, 0.2], (g) => { g.seg([-1.9, 0, 0], [1.9, 0, 0], 0.09, 0.09, 8, { v: 0.66, dye: 'brass' }); }); for (const s of [-1, 1]) { const X = s * 1.86, Y = 4.5 + s * 0.38, D = Y - 2.2; for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; g.seg([X, Y, 0], [X + Math.cos(a) * 0.66, D, Math.sin(a) * 0.66], 0.03, 0.03, 4, { v: 0.5, dye: 'brass' }); } g.cyl(0.78, 0.5, 0.2, 18, { p: [X, D, 0], v: [0.4, 0.66], dye: 'brass' }); if (s < 0) drift(g, X, D + 0.08, 0, 0.7, 0.66); else for (let i = 0; i < 3; i++) g.cyl(0.24 - i * 0.05, 0.26 - i * 0.05, 0.24, 10, { p: [X, D + 0.2 + i * 0.24, 0], v: 0.4, dye: 'iron' }); } });
  // the Great Still: everything runs from it, and back to it
  S.at([51, 0, 217.5], [0, PI / 4, 0], (g) => { alembic(g, { neck: false }); for (let i = 0; i < 4; i++) g.at([0, 0, 0], [0, i * HALF, 0], (g) => { g.cyl(0.3, 0.3, 1.5, 12, { p: [0, 1.0, 1.62], c: [DUSTY.deep, DUSTY.core] }); for (const y of [0.28, 1.0, 1.72]) g.cyl(0.35, 0.35, 0.1, 12, { p: [0, y, 1.62], v: 0.68, dye: 'brass' }); g.sweep([[0, 1.8, 1.62], [0, 2.3, 1.5], [0, 2.5, 1.0], [0, 2.7, 0.7]], 0.12, { sides: 8, v: 0.52, dye: 'sienna', tex: 'iron' }); }); g.sph(0.34, 12, 8, { p: [0, 3.8, 0], v: 0.6, dye: 'brass' }); }, 1.75);
  glow(53.4, 2.4, 219.9, 11, 1.6);
  // the Worm Pits: a well with a rail, and it is not empty
  S.at([75.5, 0, 200], null, (g) => { g.cyl(2.0, 2.0, 0.05, 28, { p: [0, 0.03, 0], v: 0.01, dye: 'ink', ink: 0 }); g.torus(2.05, 0.2, 7, 32, { p: [0, 0.14, 0], r: [HALF, 0, 0], v: 0.44, dye: 'verdigris' }); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.cyl(0.05, 0.06, 1.0, 6, { p: [Math.cos(a) * 2.05, 0.6, Math.sin(a) * 2.05], v: 0.5, dye: 'iron' }); } for (const y of [0.66, 1.06]) g.torus(2.05, 0.05, 5, 32, { p: [0, y, 0], r: [HALF, 0, 0], v: 0.62, dye: 'brass' }, PI * 1.6); for (let i = 0; i < 9; i++) { const a = i * 2.4, q = 0.3 + 0.15 * i; g.sph(0.07, 6, 5, { p: [Math.cos(a) * q, 0.09, Math.sin(a) * q], c: i % 2 ? HIGH.core : DUSTY.core, ink: 0 }); } });
  beds(S.to(20, 216.3), 17.9, 216.3, 4);
  // the Masters' Table: laid for six, and every plate is heaped with it
  S.at([30, 0, 242], null, (g) => { g.box(6, 0.16, 1.6, { p: [0, 0.98, 0], v: [0.3, 0.52], dye: 'wood' }); g.box(6.04, 0.06, 0.9, { p: [0, 1.07, 0], v: 0.5, dye: 'tyrian' }); for (const s of [-1, 1]) for (const q of [-1, 1]) g.sweep([[s * 2.6, 0, q * 0.6], [s * 2.5, 0.5, q * 0.5], [s * 2.7, 0.95, q * 0.6]], 0.11, { sides: 7, v: 0.5, dye: 'bone' }); for (let i = 0; i < 6; i++) { const x = -2.4 + i * 0.96, z = i % 2 ? 0.44 : -0.44; g.cyl(0.3, 0.22, 0.06, 14, { p: [x, 1.12, z], v: 0.7, dye: 'brass' }); drift(g, x, 1.14, z, 0.24, 0.22); } for (const x of [-1.4, 1.5]) { g.cyl(0.1, 0.18, 0.7, 8, { p: [x, 1.42, 0], v: 0.6, dye: 'brass' }); g.sph(0.16, 9, 7, { p: [x, 1.86, 0], c: [DUSTY.mid, DUSTY.hot], ink: 0.5 }); } });
  glow(30, 2.4, 243, 8, 1.1);
  // the Packing Floor: crates of jars, to the ceiling
  for (let i = 0; i < 6; i++) for (let r = 0; r < (i % 3 ? 2 : 3); r++) S.at([63.8 + i * 0.98, 0, 237.3], null, (g) => { const y = 0.38 + r * 0.78; g.box(0.92, 0.72, 1.1, { p: [0, y, 0], r: [0, (i * 7 + r * 3) % 5 * 0.03 - 0.06, 0], v: [0.32, 0.54], dye: 'wood' }); g.box(0.96, 0.08, 1.14, { p: [0, y + 0.22, 0], v: 0.6, dye: 'brass' }); g.cyl(0.2, 0.2, 0.04, 12, { p: [0, y, 0.57], r: [HALF, 0, 0], c: [DUSTY.mid, DUSTY.core], ink: 0.5 }); });
  // two stills in the Retort, that have not gone out since it was built
  for (const [x, z, a] of [[67.8, 271.6, 1.35], [72.2, 266.2, 0.35]]) { S.at([x, -3, z], [0, a, 0], (g) => alembic(g), 1.15); glow(x + 1, -1.2, z + 1.2, 8, 1.2); }
  // grates that clean air comes up through; and bells, for whoever sees somebody they do not know
  for (const [x, z] of VENTS) { const F = floorAt(x, z), y = F.y; S.at([x, y, z], null, (g) => { g.cyl(1.25, 1.3, 0.08, 26, { p: [0, 0.03, 0], v: [0.1, 0.3], dye: 'spire' }); g.torus(1.22, 0.1, 6, 30, { p: [0, 0.09, 0], r: [HALF, 0, 0], v: 0.66, dye: 'iron' }); for (let i = -4; i <= 4; i++) g.box(0.09, 0.06, 2 * Math.sqrt(1.4 - (i * 0.25) ** 2), { p: [i * 0.25, 0.1, 0], v: 0.6, dye: 'iron', ink: 0.5 }); for (let i = -4; i < 4; i++) g.box(0.13, 0.03, 1.8 * Math.sqrt(1.3 - ((i + 0.5) * 0.25) ** 2), { p: [(i + 0.5) * 0.25, 0.075, 0], c: [0x2c7c9c, 0xb4f0f4], ink: 0 }); }); glow(x, y + 1.2, z, 6, 0.9, 0x9cdcec); }
  for (const [x, z] of BELLS) S.at([x, 0, z], [0, 0.78, 0], (g) => { g.cyl(0.3, 0.4, 0.2, 10, { p: [0, 0.1, 0], v: 0.36, dye: 'verdigris' }); g.sweep([[0, 0.1, 0], [0, 2.2, 0], [0.1, 2.7, 0], [0.5, 2.8, 0]], 0.08, { sides: 7, v: 0.5, dye: 'iron' }); g.sweep([[0.5, 2.7, 0], [0.5, 2.5, 0], [0.5, 2.2, 0], [0.5, 2.05, 0]], (t) => 0.1 + 0.2 * t + 0.08 * t ** 4, { sides: 12, v: 0.68, dye: 'brass', capA: true }); g.sph(0.08, 7, 5, { p: [0.5, 1.98, 0], v: 0.5, dye: 'iron' }); });
  // what gave them away, whoever it was: steps that go up to a wall, and through it
  for (const q of DREAMS) for (let i = 0; i < 7; i++) { const u = 5.2 - i * 0.62, s = i % 2 ? 0.17 : -0.17, X = q.axis === 'x' ? q.x + u : q.x + s, Z = q.axis === 'x' ? q.z + s : q.z + u; if (floorAt(X, Z)) S.box(q.axis === 'x' ? 0.36 : 0.16, 0.02, q.axis === 'x' ? 0.16 : 0.36, { p: [X, 0.035, Z], c: HIGH.mid, ink: 0 }); }
}
// ================================================================== the walls that are not there
// Four of them. Whoever is sober walks into one like into any other; to whoever has breathed enough of it (game/haze.js) it thins out, and is gone.
export function makeDream(x, z, axis, stuff) {
  const own = stuff.clone(); own.onBeforeCompile = stuff.onBeforeCompile; own.customProgramCacheKey = () => 'dream'; own.transparent = false; const g = new Geo({ dye: 'wall' }), rng = makeRng(Math.round(x * 7 + z)), W = 4.2;
  g.at([0, 0, 1.4], null, (g) => dustBay(g, rng, 3, true, W)); g.at([0, 0, -1.4], null, (g) => dustKerb(g, rng, W)); mass(g, rng, [-2.1, 2.1, -1.4, 1.0]);
  const root = g.mesh(own); root.position.set(x, 0, z); root.rotation.y = axis === 'x' ? HALF : 0; root.receiveShadow = true;
  // thin: how much of it is left to be seen through
  return { x, z, axis, half: 2.3, thick: 1.4, root, k: 0, thin: 0, set(k) { this.k = k; this.show(); }, show() { const o = lerp(1, 0.42, clamp01(this.thin)) * (1 - smooth(clamp01(this.k))); root.visible = o > 0.02; own.transparent = o < 0.99; own.opacity = o; own.depthWrite = o > 0.6; root.castShadow = o > 0.9; } };
}
export const inDust = (x, z) => { const F = floorAt(x, z); return !!F && F.area === DUST; };
