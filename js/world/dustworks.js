// The Dust Works: where the Imperium makes its Worm Dust. A desert under the ground: the sand came in long ago, over the sandstone that was cut
// here before there was an Imperium, and nobody sweeps it out. In it stand copper and glass, and everything overflows with amber.
// Sand is pale and matt; Worm Dust is deep amber, and glitters. gyre.js lays it all out; what it is laid out from is here, and so are the walls that are not there.

import { THREE, Geo } from '../core/gfx.js';
import { ACCENT, DUSTY, HIGH } from '../config.js';
import { clamp01, lerp, makeRng, smooth, TAU } from '../core/util.js';
import { Pens } from './floortex.js';
import { lensShape } from './arena.js';
import { DUST, DREAMS, DRIFTS, VENTS, BELLS, FLOORS, floorAt, groundAt } from './gyremap.js';

const PI = Math.PI, HALF = PI / 2;

// ================================================================== the ground
// Sand, combed by a wind that never quite stops, and the old flags where it has cleared them. T: how many metres it covers; a square of it fits onto itself
const STONES = [['#cf9a62', 0.72], ['#c08656', 0.78], ['#dcb27c', 0.66], ['#b87c5c', 0.7]];
// a flag of sandstone from (a, c) to (b, d), its edges worn
const flag = (rng, a, b, c, d) => { const w = () => rng.range(-0.045, 0.045), k = () => rng.range(0.05, 0.2), j = 0.045, P = []; const [x0, x1, y0, y1] = [a + j, b - j, c + j, d - j]; P.push([x0 + k(), y0 + w()], [(x0 + x1) / 2, y0 + w()], [x1 - k(), y0 + w()], [x1 + w(), y0 + k()], [x1 + w(), (y0 + y1) / 2], [x1 + w(), y1 - k()], [x1 - k(), y1 + w()], [(x0 + x1) / 2, y1 + w()], [x0 + k(), y1 + w()], [x0 + w(), y1 - k()], [x0 + w(), y0 + k()]); return P; };
export function desert(g, rng, T, wrap) {
  const { g8, hued, soft, stone } = Pens, k = TAU / T, blot = (n, r0, r1, col) => { for (let i = 0; i < n; i++) { const x = rng() * T, y = rng() * T, r = rng.range(r0, r1), [v, h, a] = col(i); wrap((dx, dy) => soft(g, x + dx, y + dy, r, hued(v, h, a, 0.75), hued(v, h, 0, 0.75))); } };
  blot(30, 1.4, 4.4, (i) => (i % 3 ? [0.86, ['#ead0a8', '#f0d9b4'][i % 2], 0.4] : [0.54, '#a87c7c', 0.28]));
  // where the wind has cleared it: [x, y, how wide]
  const bare = [[3.1, 3.4, 1.9], [10.6, 1.6, 1.3], [13.3, 7.4, 2.1], [6.6, 9.2, 1.5], [1.8, 12.4, 1.4], [10.2, 13.2, 1.8]].map(([x, y, r]) => { const p = rng() * 9; return { x, y, r, edge: (a) => r * (1 + 0.2 * Math.sin(a * 3 + p) + 0.12 * Math.sin(a * 5 - p) + 0.05 * Math.sin(a * 11 + p)) }; });
  const near = (x, y) => { let m = 9; for (const b of bare) { const dx = ((x - b.x + T * 1.5) % T) - T / 2, dy = ((y - b.y + T * 1.5) % T) - T / 2; m = Math.min(m, Math.hypot(dx, dy) - b.edge(Math.atan2(dy, dx))); } return m; };
  for (const b of bare) {
    const seed = rng.int(1, 1e9), trace = (q) => { g.beginPath(); for (let i = 0; i <= 44; i++) { const a = (i / 44) * TAU, e = b.edge(a) + q; g.lineTo(b.x + Math.cos(a) * e, b.y + Math.sin(a) * e); } };
    wrap((dx, dy) => {
      if (b.x + dx < -b.r * 1.5 || b.x + dx > T + b.r * 1.5 || b.y + dy < -b.r * 1.5 || b.y + dy > T + b.r * 1.5) return; const q = makeRng(seed);
      g.save(); g.translate(dx, dy); trace(0.09); g.fillStyle = hued(0.82, '#f6dcae', 0.8, 0.7); g.fill(); trace(0); g.fillStyle = hued(0.2, '#5a3438', 1, 0.8); g.fill(); trace(0); g.clip();          // the lit lip of the sand, and the hollow
      for (let i = -3; i < 3; i++) { let u = -3.2 + q.range(0, 0.6); while (u < 3) { const l = q.range(0.8, 1.35); stone(g, q, flag(q, b.x + u, b.x + u + l, b.y + i * 0.86, b.y + (i + 1) * 0.86), 0.5 * q.range(0.86, 1.14), STONES[q.int(0, 3)], 1); u += l; } }
      for (let i = 0; i < 16; i++) { const a = q() * TAU, e = b.edge(a) * q.range(0.75, 1.05); soft(g, b.x + Math.cos(a) * e, b.y + Math.sin(a) * e, q.range(0.3, 0.75), hued(0.74, '#e2c298', 0.85, 0.55), hued(0.74, '#e2c298', 0, 0.55)); }
      g.restore();
    });
  }
  // the ripples: long, close, now and then running together, and none where the stone lies bare
  const N = 34, way = (x, c) => c + 0.42 * Math.sin(x * k + c * k * 2) + 0.16 * Math.sin(x * k * 3 - c * k * 3 + 1.1) + 0.05 * Math.sin(x * k * 8 + c * k * 5), calm = (x, y) => clamp01(0.62 + 0.6 * Math.sin(x * k * 2 + y * k + 0.7) * Math.cos(y * k * 2 - x * k)) * clamp01(near(x, y) * 1.6);
  for (let i = 0; i < N; i++) for (const [o, v, h, a, w] of [[0.11, 0.46, '#a07068', 0.5, 0.14], [-0.03, 0.97, '#fff0d0', 0.6, 0.075]]) { let last = null; for (let x = -0.2; x <= T + 0.2; x += 0.2) { const c = (i / N) * T, p = [x, way(x, c) + o], q = calm(x, ((p[1] % T) + T) % T); if (last && q > 0.06) for (const d of [0, T, -T]) { g.strokeStyle = hued(v, h, a * q, 0.62); g.lineWidth = w * (0.4 + 0.6 * q); g.beginPath(); g.moveTo(last[0], last[1] + d); g.lineTo(p[0], p[1] + d); g.stroke(); } last = p; } }
  for (let i = 0; i < 90; i++) { const x = rng() * T, y = rng() * T, r = rng.range(0.03, 0.11), a = rng() * 3, h = ['#d8a874', '#b47c58', '#f0e0bc'][i % 3]; wrap((dx, dy) => { g.fillStyle = g8(0.2, 0.5); g.beginPath(); g.ellipse(x + dx + r * 0.8, y + dy + r * 0.5, r, r * 0.7, 0, 0, TAU); g.fill(); g.fillStyle = hued(i % 3 === 1 ? 0.42 : 0.78, h, 1, 0.8); g.beginPath(); g.ellipse(x + dx, y + dy, r * 1.15, r * 0.7, a, 0, TAU); g.fill(); }); }
  spilled(g, rng, 11, () => [rng() * T, rng() * T], wrap);
}
export function spilled(g, rng, n, at, wrap = (fn) => fn(0, 0)) {
  const { hued, soft } = Pens;
  for (let i = 0; i < n; i++) {
    const [x, y] = at(), r = rng.range(0.4, 1.7), bits = Array.from({ length: 10 }, () => [rng() * TAU, r * rng.range(0.3, 1.2), rng.range(0.6, 0.9), rng.range(0.02, 0.06)]);
    wrap((dx, dy) => { soft(g, x + dx, y + dy, r, hued(0.5, '#e07c1c', 0.6, 1.25), hued(0.5, '#e07c1c', 0, 1.25)); for (const [b, e, v, q] of bits) { g.fillStyle = hued(v, '#ffc860', 1, 1.2); g.beginPath(); g.arc(x + dx + Math.cos(b) * e, y + dy + Math.sin(b) * e, q, 0, TAU); g.fill(); } });
  }
}
// The Retort: a gutter that winds in to the drain. Whatever is spilt goes round again
export function retortFloor(g, rng) {
  const { hued, g8, soft, stone, block, GOLD } = Pens; g.fillStyle = hued(0.2, '#5a3438', 1, 0.8); g.fillRect(-15, -15, 30, 30);
  for (const [r0, r1, n] of [[2.0, 4.1, 9], [4.1, 6.2, 14], [6.2, 8.3, 18], [8.3, 10.5, 22], [10.5, 12.7, 26], [12.7, 15, 30]]) { const o = rng() * TAU; for (let i = 0; i < n; i++) stone(g, rng, block(rng, r0, r1, o + (i / n) * TAU, o + ((i + 1) / n) * TAU, 0.05), 0.47 * rng.range(0.88, 1.12), [STONES[rng.int(0, 3)][0], 0.34], 1); }          // paler and cooler than the walls: whatever warns of a blow has to show on it
  for (let i = 0; i < 70; i++) { const a = rng() * TAU, q = 3 + 11.6 * Math.sqrt(rng()), r = rng.range(0.4, 1.9) * (q > 11 ? 1.4 : 1); soft(g, Math.cos(a) * q, Math.sin(a) * q, r, hued(0.62, '#dcc4a0', 0.7, 0.36), hued(0.62, '#dcc4a0', 0, 0.36)); }          // sand in every hollow of it, and deepest along the wall
  const ring = (r, w, v, hex = GOLD) => { g.strokeStyle = g8(0.05, 0.9); g.lineWidth = w + 0.14; g.beginPath(); g.arc(0.03, 0.04, r, 0, TAU); g.stroke(); g.strokeStyle = hued(v, hex, 1, 1.15); g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); };
  for (const [w, v, h] of [[0.96, 0.06, '#1c1020'], [0.8, 0.44, GOLD], [0.58, 0.16, '#3c2418'], [0.4, 0.6, '#f0a03c']]) { g.strokeStyle = hued(v, h, 1, 1.2); g.lineWidth = w; g.beginPath(); for (let i = 0; i <= 320; i++) { const t = i / 320, a = t * TAU * 1.75 + 0.4, r = 12.9 - 11 * t; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.stroke(); }
  g.fillStyle = hued(0.06, '#1c1020'); g.beginPath(); g.arc(0, 0, 2.1, 0, TAU); g.fill(); ring(2.05, 0.2, 0.55); ring(1.35, 0.08, 0.5);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.strokeStyle = hued(0.45, GOLD, 1, 1.1); g.lineWidth = 0.11; g.beginPath(); g.moveTo(Math.cos(a) * 0.4, Math.sin(a) * 0.4); g.lineTo(Math.cos(a) * 1.95, Math.sin(a) * 1.95); g.stroke(); }
  spilled(g, rng, 7, () => { const a = rng() * TAU, q = Math.sqrt(rng()) * 13.6; return [Math.cos(a) * q, Math.sin(a) * q]; });
}

// ================================================================== the walls
const jar = (g, x, y, z, k = 1, full = true) => { g.cyl(0.16 * k, 0.18 * k, 0.4 * k, 9, { p: [x, y + 0.2 * k, z], c: full ? [DUSTY.deep, DUSTY.core] : [0x24405c, 0x6c9ca4] }); g.cyl(0.12 * k, 0.12 * k, 0.08 * k, 7, { p: [x, y + 0.44 * k, z], v: 0.66, dye: 'brass' }); };
export const LOW = 2.2;                                                 // so that one can look over the next wall, but not over the one after it
const SAND = 'sandstone';
// Courses of cut sandstone, W wide, from y0 up: rows of [how high]. No two stones stand out equally far, or have been bleached alike. gap: [x0, x1, from which row on]
function courses(g, rng, W, y0, rows, z, o = {}) {
  let y = y0; const dim = o.dim ?? (() => 1);
  rows.forEach((h, r) => {
    let u = -W / 2; const first = r % 2 ? 0.55 : 1;
    while (u < W / 2 - 0.02) {
      let l = rng.range(1.05, 1.75) * (u === -W / 2 ? first : 1); if (W / 2 - u - l < 0.5) l = W / 2 - u; const m = u + l / 2, q = rng();
      if (!(o.gap && r >= o.gap[2] && m > o.gap[0] && m < o.gap[1])) { const v = (0.7 + 0.2 * q) * dim(y), out = rng.range(-0.03, 0.05); g.box(l - 0.045, h - 0.04, (o.deep ?? 0.42) + out, { p: [m, y + h / 2, z + out / 2], r: [0, 0, q < 0.14 ? 0.016 : 0], v: [v * 0.8, v], dye: SAND }); }
      u += l;
    }
    y += h;
  });
  return y;
}
// sand that has blown up against something. Matt, and without a single grain in it that shines
const bank = (g, x, y, z, r, h, deep = 0.62) => g.shell((u, a) => { const q = r * (1 - u) * (1 + 0.14 * Math.sin(a * 3 + x * 2) + 0.06 * Math.sin(a * 7)); return [x + Math.sin(a) * q, y + h * hump(u), z + Math.cos(a) * q * deep]; }, [0, 0.2, 0.45, 0.75, 1], 14, { v: [0.5, 0.66], dye: 'sand', tex: 'sand', sm: true });
// k: 0 glass full of it, set into the rock, 1 shelves cut out of it, 2 a mouth, carved by whoever was here first; 3, 4 and 5: the low walls between the passages
export function dustBay(g, rng, k, small, W = 5) {
  if (k > 2) {
    const rows = [0.72, 0.66, 0.6], gap = k === 5 ? [-1.1 + rng.range(-0.4, 0.4), 1.2, 1] : null, top = gap ? 0.7 : LOW - 0.24; g.box(W, top, 0.36, { p: [0, top / 2, -0.24], v: [0.24, 0.4], dye: SAND, ink: 0 });
    for (const [a, b] of gap ? [[-W / 2, gap[0]], [gap[1], W / 2]] : [[-W / 2, W / 2]]) g.box(b - a - 0.02, 0.24, 0.62, { p: [(a + b) / 2, LOW - 0.12, -0.23], v: [0.72, 0.9], dye: SAND }); courses(g, rng, W, 0, rows, -0.21, { gap });
    if (k === 3) {                       // a niche with jars in it
      const s = rng.range(-1.1, 0.9); g.box(1.5, 0.66, 0.06, { p: [s, 1.42, 0.03], v: 0.16, dye: SAND, ink: 0 }); for (const [w, h, y] of [[1.72, 0.12, 1.06], [1.72, 0.14, 1.8]]) g.box(w, h, 0.3, { p: [s, y, 0.09], v: [0.66, 0.92], dye: SAND }); for (const q of [-1, 1]) g.box(0.13, 0.66, 0.24, { p: [s + q * 0.79, 1.43, 0.07], v: 0.8, dye: SAND }); for (let i = 0; i < 3; i++) jar(g, s - 0.42 + i * 0.42, 1.12, 0.12, 0.95, i !== 1);
    } else if (k === 4) {                // a worm, cut into it from one end to the other
      const n = 26, P = Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [lerp(-1.95, 1.75, t), 1.06 + 0.34 * Math.sin(t * 9.2 + 0.4) * (1 - 0.3 * t), 0.02]; }); g.sweep(P, (t, i) => (0.07 + 0.1 * Math.sin(PI * (0.15 + 0.8 * t))) * (i % 2 ? 1 : 0.8), { sides: 6, v: (t, i) => (i % 2 ? 0.96 : 0.46), dye: SAND, capA: true, capB: true }); const [x, y] = P[n]; for (let i = 0; i < 5; i++) { const a = -0.9 + i * 0.45; g.seg([x + 0.02, y, 0.06], [x + 0.32 * Math.cos(a), y + 0.32 * Math.sin(a), 0.09], 0.05, 0.012, 5, { v: 0.94, dye: SAND }); }
    } else { bank(g, 0.2, 0, 0.0, 1.15, 0.78); g.at([1.5, 0.16, 0.34], [0.2, 0.5, 0.12], (g) => g.box(0.72, 0.4, 0.46, { v: [0.52, 0.82], dye: SAND })); g.at([-1.2, 0.1, 0.42], [0.1, -0.4, -0.2], (g) => g.box(0.46, 0.3, 0.36, { v: [0.5, 0.78], dye: SAND })); }          // fallen in, and the sand has come through
    return;
  }
  // The great walls: built up to twice the height of a man, and living rock above that, in layers that run back into the dark
  const dim = (y) => 1 - 0.86 * clamp01((y - 1.5) / 7.2); g.box(W, 9.4, 0.4, { p: [0, 4.7, -0.62], v: [0.16, 0.02], dye: SAND, ink: 0 });
  let y = courses(g, rng, W, 0, [0.7, 0.62, 0.62, 0.56, 0.6, 0.52], -0.36, { dim, deep: 0.5 }); g.box(W + 0.02, 0.2, 0.74, { p: [0, y + 0.1, -0.3], v: 0.88 * dim(y), dye: SAND }); y += 0.2;
  while (y < 9.2) { const h = rng.range(0.3, 0.95), v = rng.range(0.6, 0.88) * dim(y), out = rng.range(-0.12, 0.16), s = rng.range(-0.8, 0.8); g.box(W / 2 + s, h - 0.03, 0.6 + out, { p: [-W / 4 + s / 2, y + h / 2, -0.42 + out / 2], v: [v * 0.6, v], dye: SAND }); const p = out + rng.range(-0.09, 0.09); g.box(W / 2 - s, h - 0.03, 0.6 + p, { p: [W / 4 + s / 2, y + h / 2, -0.42 + p / 2], v: [v * 0.64, v * 1.06], dye: SAND }); y += h; }
  if (k === 0) {
    g.box(3.5, 5.6, 0.1, { p: [0, 3.3, -0.06], v: 0.04, dye: SAND, ink: 0 }); for (const s of [-1, 1]) g.box(0.34, 5.7, 0.62, { p: [s * 1.86, 2.85, 0.02], v: [0.8, 0.36], dye: SAND }); g.box(4.4, 0.44, 0.74, { p: [0, 5.92, 0.02], v: 0.3, dye: SAND }); g.box(3.9, 0.34, 0.66, { p: [0, 6.3, 0.0], v: 0.24, dye: SAND }); g.box(4.0, 0.4, 0.8, { p: [0, 0.2, 0.06], v: [0.5, 0.8], dye: SAND });
    for (const x of [-1.05, 0, 1.05]) { g.cyl(0.4, 0.4, 5.1, 13, { p: [x, 3.0, 0.26], c: [DUSTY.core, x ? DUSTY.deep : DUSTY.mid] }); for (const q of [0.62, 2.3, 4.0, 5.4]) g.cyl(0.48, 0.48, 0.15, 13, { p: [x, q, 0.26], v: 0.66 - q * 0.06, dye: 'brass' }); g.box(0.08, 4.4, 0.05, { p: [x - 0.18, 3.0, 0.64], c: DUSTY.hot, ink: 0 }); }
  } else if (k === 1) for (let r = 0; r < 3; r++) {
    const Y = 1.5 + r * 1.32, v = 0.84 - r * 0.17; g.box(3.9, 0.96, 0.08, { p: [0, Y + 0.5, -0.05], v: 0.05, dye: SAND, ink: 0 }); g.box(4.2, 0.17, 0.62, { p: [0, Y - 0.06, 0.12], v: [v * 0.7, v], dye: SAND }); for (const x of [-2.02, 0, 2.02]) g.box(0.22, 1.0, 0.4, { p: [x, Y + 0.52, 0.02], v: v * 0.9, dye: SAND }); if (r === 2) g.box(4.3, 0.24, 0.6, { p: [0, Y + 1.14, 0.08], v: v * 0.9, dye: SAND }); for (let c = 0; c < 8; c++) if ((r * 5 + c * 3 + 30) % 6) jar(g, -1.7 + c * 0.44 + (c > 3 ? 0.32 : 0), Y + 0.03, 0.16, 1.12, (r + c * 2) % 5 > 0);
  } else {
    g.cyl(1.72, 1.72, 0.2, 30, { p: [0, 3.0, -0.02], r: [HALF, 0, 0], v: 0.42, dye: SAND }); for (const [R, t, z, v] of [[1.72, 0.2, 0.1, 0.84], [1.3, 0.15, 0.06, 0.7], [0.94, 0.12, 0.02, 0.58]]) g.torus(R, t, 6, 30, { p: [0, 3.0, z], v, dye: SAND }); g.cyl(0.86, 0.86, 0.08, 22, { p: [0, 3.0, 0.08], r: [HALF, 0, 0], v: 0.03, dye: SAND, ink: 0 });
    for (const [n, R, l, w] of [[18, 1.5, 0.42, 0.1], [13, 1.08, 0.4, 0.085]]) for (let i = 0; i < n; i++) { const a = ((i + (n > 14 ? 0 : 0.5)) / n) * TAU; g.seg([Math.cos(a) * R, 3.0 + Math.sin(a) * R, 0.16], [Math.cos(a) * (R - l), 3.0 + Math.sin(a) * (R - l), 0.26], w, 0.012, 5, { v: 0.72, dye: SAND }); } g.sph(0.3, 12, 8, { p: [0, 3.0, 0.1], c: [DUSTY.mid, DUSTY.hot], ink: 0.6 });
    for (const s of [-1, 1]) g.extrude(lensShape(1.1, 0.3), 0.1, { p: [s * 2.02, 4.5, -0.02], r: [0, 0, s * 0.5], v: 0.5, dye: SAND }, 'dwL');
  }
  if (small) return;
  for (const s of [-1, 1]) { g.cyl(0.24, 0.46, 8.8, 4, { p: [s * (W / 2 - 0.02), 4.4, 0.04], r: [0, PI / 4, 0], v: [0.86, 0.06], dye: SAND }); for (const [q, w] of [[0.24, 0.98], [3.7, 0.74]]) g.box(w, 0.26, w * 0.86, { p: [s * (W / 2 - 0.02), q, 0.04], v: 0.9 * dim(q), dye: SAND }); }
}
export function dustKerb(g, rng, W) {
  let u = -W / 2; while (u < W / 2 - 0.02) { let l = rng.range(0.7, 1.4); if (W / 2 - u - l < 0.5) l = W / 2 - u; const q = rng(), h = 0.34 + q * 0.1; g.box(l - 0.05, h, 0.44, { p: [u + l / 2, h / 2, -0.2], r: [0, 0, q < 0.2 ? 0.03 : 0], v: [0.56, 0.78 + q * 0.12], dye: SAND }); u += l; }
  if (rng.chance(0.5)) { const x = rng.range(-1.4, 1.4); g.cyl(0.13, 0.19, 0.34, 4, { p: [x, 0.56, -0.2], r: [0, PI / 4, 0], v: 0.6, dye: SAND }); g.sph(0.15, 8, 6, { p: [x, 0.84, -0.2], c: [DUSTY.mid, DUSTY.hot], ink: 0.5 }); } else bank(g, rng.range(-1, 1), 0.26, -0.24, 0.8, 0.26, 0.42);
}
// Where a hall begins: two pylons, narrower towards the top, and a globe of it on either
export function dustDoor(g, w) { for (const s of [-1, 1]) { const x = s * (w / 2 + 0.05); g.cyl(0.3, 0.46, 2.6, 4, { p: [x, 1.3, 0.1], r: [0, PI / 4, 0], v: [0.56, 0.86], dye: SAND }); for (const [y, q] of [[0.16, 0.74], [1.5, 0.56]]) g.box(q, 0.2, q, { p: [x, y, 0.1], v: 0.88, dye: SAND }); g.cyl(0.42, 0.26, 0.3, 4, { p: [x, 2.72, 0.1], r: [0, PI / 4, 0], v: [0.6, 0.94], dye: SAND }); g.sph(0.27, 11, 8, { p: [x, 3.08, 0.1], c: [DUSTY.mid, DUSTY.hot], ink: 0.6 }); } }
export const dustColumn = (g, r) => { g.cyl(r * 1.1, r * 1.25, 0.4, 14, { p: [0, 0.2, 0], v: [0.3, 0.54], dye: SAND }); for (let i = 0; i < 6; i++) g.cyl(r * (0.92 - i * 0.02), r * (0.96 - i * 0.02), 0.7, 14, { p: [0, 0.76 + i * 0.72, 0], v: [0.4, 0.58], dye: SAND }); g.torus(r * 0.9, 0.12, 6, 18, { p: [0, 2.6, 0], r: [HALF, 0, 0], c: [DUSTY.deep, DUSTY.core] }); g.cyl(r * 1.3, r * 0.9, 0.5, 14, { p: [0, 5.1, 0], v: [0.4, 0.66], dye: SAND }); };

// ================================================================== what stands there
// a still: an onion of copper on a brick stove, its neck bent over into a jar as tall as a man
export function alembic(g, o = {}) {
  g.cyl(1.1, 1.25, 1.0, 14, { p: [0, 0.5, 0], v: [0.32, 0.54], dye: SAND }); g.box(0.7, 0.42, 0.2, { p: [0, 0.42, 1.12], c: [ACCENT.fire.deep, DUSTY.core] }); g.torus(1.12, 0.09, 6, 22, { p: [0, 1.02, 0], r: [HALF, 0, 0], v: 0.7, dye: 'brass' });
  g.shell((u, a) => { const q = u < 0.45 ? 1.0 + 0.36 * Math.sin((u / 0.45) * PI * 0.62) : 0.2 + 1.14 * Math.pow(Math.max(0, 1 - (u - 0.45) / 0.55), 0.85); return [Math.sin(a) * q, 1.0 + u * 2.7, Math.cos(a) * q]; }, [0, 0.1, 0.22, 0.34, 0.45, 0.56, 0.68, 0.8, 0.92, 1], 22, { v: [0.34, 0.68], dye: 'sienna', tex: 'iron' });
  g.torus(1.36, 0.07, 6, 24, { p: [0, 2.0, 0], r: [HALF, 0, 0], v: 0.72, dye: 'brass' }); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.sph(0.06, 6, 4, { p: [Math.sin(a) * 1.4, 2.0, Math.cos(a) * 1.4], v: 0.8, dye: 'brass' }); }
  g.at([0, 1.86, 1.3], [-0.1, 0, 0], (g) => { g.cyl(0.42, 0.42, 0.12, 16, { r: [HALF, 0, 0], v: 0.66, dye: 'brass' }); g.cyl(0.32, 0.32, 0.14, 16, { r: [HALF, 0, 0], c: [DUSTY.mid, DUSTY.core] }); g.sph(0.07, 6, 5, { p: [-0.1, 0.1, 0.08], c: 0xffffff }); });
  if (o.neck !== false) { g.sweep([[0, 3.6, 0], [0, 4.3, 0], [0.3, 4.9, 0], [1.0, 5.0, 0], [1.7, 4.5, 0], [2.0, 3.4, 0], [2.0, 2.2, 0]], (t) => 0.24 - 0.11 * t, { sides: 9, v: [0.42, 0.62], dye: 'sienna', tex: 'iron' }); g.cyl(0.42, 0.42, 1.9, 14, { p: [2.0, 1.4, 0], c: [DUSTY.deep, DUSTY.core] }); for (const y of [0.45, 1.4, 2.35]) g.cyl(0.48, 0.48, 0.12, 14, { p: [2.0, y, 0], v: 0.68, dye: 'brass' }); g.cyl(0.5, 0.56, 0.4, 12, { p: [2.0, 0.2, 0], v: 0.34, dye: 'verdigris' }); }
}
const hump = (u) => u * u * (3 - 2 * u) * 0.62 + 0.38 * Math.sin(u * HALF);
// a heap of it, against a wall or where it was tipped out
function drift(g, x, y, z, r, h) {
  const ph = x * 1.7 + z, big = r > 1.2;
  g.shell((u, a) => { const q = r * (1 - u) * (1 + 0.16 * Math.sin(a * 3 + ph) + 0.08 * Math.sin(a * 7 + ph * 2)); return [x + Math.sin(a) * q, y + h * hump(u) * (1 + 0.12 * Math.sin(a * 5 + ph) * (1 - u)), z + Math.cos(a) * q]; }, big ? [0, 0.12, 0.3, 0.5, 0.7, 0.88, 1] : [0, 0.2, 0.5, 0.8, 1], big ? 20 : 14, { v: [0.44, 0.74], tex: 'sand', dye: 'amber', sm: true });
  for (let i = 0; i < r * 11; i++) { const a = i * 2.4 + ph, q = r * Math.sqrt(((i * 7) % 11) / 11) * 1.12, u = Math.max(0, 1 - q / r); g.octa(i % 4 ? 0.045 : 0.075, { p: [x + Math.sin(a) * q, y + h * hump(u) + 0.03, z + Math.cos(a) * q], c: i % 3 ? DUSTY.core : DUSTY.hot, ink: 0 }); }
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
// Sheets of sand, painted like the ground (gyre.js, grounds), so that no seam shows where one becomes the other. They are gathered here, by the piece
let sheets = null;
export const T_SAND = 16;
function sheet([a, b, c, d], cell, up, grey, to = sheets, at = (x, z) => [x, z]) {
  const nx = Math.max(2, Math.round((b - a) / cell)), nz = Math.max(2, Math.round((d - c) / cell)), key = Math.floor((a + b) / 48) + '|' + Math.floor((c + d) / 48); let S = to.get(key); if (!S) to.set(key, (S = { P: [], T: [], K: [], I: [] })); const o = S.P.length / 3, H = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = lerp(a, b, i / nx), z = lerp(c, d, j / nz), y = up(x, z), [X, Z] = at(x, z), k = grey(x, z, y ?? 0); H.push(y); S.P.push(x, y ?? -9, z); S.T.push(X / T_SAND, 1 - Z / T_SAND); S.K.push(k, k, k); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * (nx + 1) + i, q = [k, k + nx + 1, k + 1, k + nx + 2]; if (q.some((n) => H[n] === null)) continue; for (const n of (i + j) % 2 ? [0, 1, 2, 2, 1, 3] : [0, 1, 3, 0, 3, 2]) S.I.push(o + q[n]); }
}
export function sheetMeshes(list, mat) { return [...list.values()].filter((S) => S.I.length).map((S) => { const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(S.P, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(S.T, 2)); G.setAttribute('color', new THREE.Float32BufferAttribute(S.K, 3)); G.setIndex(S.I); G.computeVertexNormals(); const m = new THREE.Mesh(G, mat); m.receiveShadow = true; return m; }); }
const roll = (x, z) => 0.5 + 0.3 * Math.sin(x * 0.55 + z * 0.35 + 0.6 * Math.sin(z * 0.31)) + 0.2 * Math.sin(x * 0.27 - z * 0.71 + 1.3);
const TOP = 0.36;
// Whoever walks behind a dune must be seen: it is level with the kerb there, and rises no faster than the eye looks down over it, up to the back of the next wall
const rise = (x, z) => { let s = 0; while (s < 3.4 && !floorAt(x - s - 0.05, z) && !floorAt(x, z - s - 0.05) && !floorAt(x - s - 0.05, z - s - 0.05)) s += 0.3; return TOP + Math.min(1.5, s * 0.5) * (0.45 + 0.6 * roll(x, z)); };
const thorn = (g, x, y, z, k, rng) => { for (let i = 0; i < 7; i++) { const a = i * 0.9 + rng(), l = k * rng.range(0.6, 1.1), p = [x + Math.cos(a) * l * 0.35, y + l * 0.62, z + Math.sin(a) * l * 0.35], e = [x + Math.cos(a + 0.4) * l * 0.8, y + l * rng.range(0.7, 1.05), z + Math.sin(a + 0.4) * l * 0.8]; g.seg([x, y - 0.05, z], p, 0.035, 0.022, 4, { v: 0.34, dye: 'wood' }); g.seg(p, e, 0.022, 0.006, 4, { v: 0.44, dye: 'wood' }); } };
const ribs = (g, x, y, z, k, a) => g.at([x, y, z], [0, a, 0], (g) => { for (let i = 0; i < 4; i++) { const u = (i - 1.5) * 0.42 * k, h = (0.95 - 0.12 * Math.abs(i - 1.2)) * k; for (const s of [-1, 1]) g.sweep([[u, -0.1, s * 0.5 * k], [u + 0.04, h * 0.55, s * 0.56 * k], [u + 0.1, h * 0.92, s * 0.34 * k], [u + 0.13, h, s * 0.1 * k]], (t) => 0.06 * k * (1 - 0.7 * t), { sides: 5, v: 0.72, dye: 'bone', capB: true }); } });
const rubble = (g, x, y, z, k, rng) => { for (let i = 0; i < 4; i++) { const a = i * 1.9 + rng(), q = i ? k * 0.75 : 0, r = k * (i ? rng.range(0.2, 0.36) : 0.5); g.ico(r, 0, { p: [x + Math.cos(a) * q, y + r * 0.25, z + Math.sin(a) * q], r: [rng() * 6, rng() * 6, 0], s: [1.25, 0.72, 1], v: [0.5, 0.78], dye: SAND }); } };
// a main that comes out of the sand, and goes back into it: the works are still under there
const main = (g, x, y, z, l, along) => { const e = (u, h) => (along ? [x + u, y + h, z] : [x, y + h, z + u]); g.sweep([e(-l, -0.5), e(-l * 0.72, 0.02), e(-l * 0.3, 0.2), e(l * 0.3, 0.2), e(l * 0.72, 0.02), e(l, -0.5)], 0.23, { sides: 8, v: [0.34, 0.56], dye: 'sienna', tex: 'iron' }); for (const u of [-0.42, 0.42]) g.cyl(0.31, 0.31, 0.15, 10, { p: e(u * l, 0.17), r: along ? [0, 0, HALF] : [HALF, 0, 0], v: 0.62, dye: 'brass' }); };
function mass(g, rng, [a, b, c, d], up = rise) {
  const w = b - a, l = d - c, x = (a + b) / 2, z = (c + d) / 2, along = w > l, L = Math.max(w, l), S = Math.min(w, l);
  g.box(w, TOP + 0.24, l, { p: [x, (TOP - 0.36) / 2, z], v: [0.1, 0.34], dye: SAND, ink: 0 }); if (up === rise) sheet([a, b, c, d], 0.75, up, (x, z, y) => 0.72 + 0.34 * clamp01((y - TOP) / 1.2) + 0.12 * (roll(x * 2, z * 2) - 0.5)); if (S < 1.6 || L < 4) return;
  for (let u = rng.range(1.2, 2.4); u < L - 1.2; u += rng.range(2.4, 4.4)) {
    const o = rng.range(-0.15, 0.55), X = along ? a + u : x + o, Z = along ? z + o : c + u, y = up(X, Z), q = rng.int(0, 9);
    if (q < 3) rubble(g, X, y, Z, rng.range(0.5, 0.8), rng); else if (q < 5) thorn(g, X, y, Z, rng.range(0.6, 0.95), rng); else if (q === 5) ribs(g, X, y, Z, rng.range(0.7, 0.95), rng() * 3); else if (q === 6) { g.cyl(0.3, 0.34, 1.0, 9, { p: [X, y + 0.2, Z], r: [0.1, 0, 0.13], v: [0.56, 0.84], dye: SAND }); g.cyl(0.36, 0.36, 0.14, 9, { p: [X - 0.06, y + 0.5, Z + 0.05], r: [0.1, 0, 0.13], v: 0.6, dye: SAND }); } else if (q === 7) drift(g, X, y - 0.06, Z, rng.range(0.45, 0.7), 0.42); else if (u < L - 2.4 && u > 2.2) main(g, X, y, Z, 1.7, along);
  }
}
// Beyond the last kerb the sand goes on, down and away into the dark. Nobody has walked there and come back
function waste(S, rng) {
  const E = CX[CX.length - 1], F = CZ[CZ.length - 1], own = FLOORS.filter((f) => f.area === DUST), out = (x, z) => Math.hypot(Math.max(0, x - E), Math.max(0, z - F));
  const up = (x, z) => {
    if (x < E - 0.01 && z < F - 0.01) return null; const d = out(x, z); let y = 0.1 - 3.6 * smooth(clamp01(d / 5)) - 0.06 * d + 2.6 * (roll(x * 0.7, z * 0.7) - 0.5) * clamp01(d / 6);
    for (const f of own) { const R = f.R || [f.D[0] - f.D[2], f.D[0] + f.D[2], f.D[1] - f.D[2], f.D[1] + f.D[2]]; if (x < R[0] - 7 || x > R[1] + 7 || z < R[2] - 7 || z > R[3] + 7) continue; const e = f.D ? Math.hypot(x - f.D[0], z - f.D[1]) - f.D[2] : Math.hypot(Math.max(R[0] - x, 0, x - R[1]), Math.max(R[2] - z, 0, z - R[3])), low = f.stair ? Math.min(groundAt(clampTo(x, R[0], R[1]), clampTo(z, R[2], R[3])), 0) : f.y; if (e < 6) y = Math.min(y, low - 0.7 + 0.34 * Math.max(0, e)); }
    return y;
  };
  // lit along the crests, dim in the troughs, and gone within a stone's throw: nobody should take it for a way
  const far = (x, z) => { const d = out(x, z), y = up(x, z) ?? 0, s = (y - (up(x + 0.9, z + 0.9) ?? y)) * 0.55; return Math.max(0.012, (0.34 + 0.3 * clamp01(0.5 - s * 1.6) * roll(x * 0.7, z * 0.7)) * (1 - 0.35 * smooth(clamp01(d / 2.5))) * (1 - smooth(clamp01((d - 3) / 17)))); };
  const X = [CX[0], 22, 40, 58, 75, E, 104, 118], Z = [CZ[0], 204, 222, 239, F, 270, 285];
  for (let i = 0; i < X.length - 1; i++) for (let j = 0; j < Z.length - 1; j++) if ((X[i] >= E || Z[j] >= F) && out(X[i], Z[j]) < 26) sheet([X[i], X[i + 1], Z[j], Z[j + 1]], 1.2, up, far);
  for (let i = 0; i < 26; i++) { const x = rng.range(8, 114), z = rng.range(190, 284); const d = out(x, z), y = up(x, z); if (y === null || d < 2.5 || d > 15 || floorAt(x, z) || floorAt(x - 2, z - 2) || floorAt(x + 1.5, z + 1.5) || floorAt(x - 3.5, z) || floorAt(x, z - 3.5)) continue; const g = S.to(x, z); if (i % 3 === 0) ribs(g, x, y - 0.1, z, 1.5, i); else if (i % 3 === 1) rubble(g, x, y, z, 1.1, rng); else thorn(g, x, y, z, 1.0, rng); }
}
const clampTo = (v, a, b) => Math.min(b, Math.max(a, v));
const beds = (g, x, z, n) => { for (let i = 0; i < n; i++) g.at([x + i * 1.9, 0, z], [0, 0, 0], (g) => { for (const y of [0.42, 1.5]) { g.box(1.7, 0.12, 1.2, { p: [0, y, 0], v: 0.36, dye: 'iron' }); g.box(1.56, 0.16, 1.06, { p: [0, y + 0.13, 0], v: 0.6, dye: 'wrap' }); g.box(0.36, 0.16, 0.8, { p: [-0.55, y + 0.26, 0], v: 0.72, dye: 'chalk' }); if ((i + (y > 1)) % 2) g.box(0.9, 0.12, 1.1, { p: [0.3, y + 0.23, 0.04], r: [0, 0.1, 0.03], v: 0.4, dye: 'tyrian' }); } for (const s of [-1, 1]) for (const q of [-1, 1]) g.cyl(0.05, 0.05, 2.1, 6, { p: [s * 0.82, 1.05, q * 0.55], v: 0.4, dye: 'iron' }); }); };
// Everything there is only once, and the dust. S: a Sheaf (gyrethings.js). Gives back what shines, and what falls out of the pipes
export function dustThings(S, B) {
  sheets = new Map();
  const rng = makeRng(43), glow = (x, y, z, r = 7, power = 1, color = DUSTY.mid) => B.glows.push({ x, y, z, r, power, color });
  for (const q of masses()) mass(S.to((q[0] + q[1]) / 2, (q[2] + q[3]) / 2), rng, q); waste(S, makeRng(77)); for (const m of sheetMeshes(sheets, B.sand)) B.group.add(m); sheets = null;
  DRIFTS.forEach(([x, z, r], i) => { const F = floorAt(x, z), y = F ? F.y : 0; drift(S.to(x, z), x, y, z, r, r * (0.36 + 0.4 * rng())); if (r > 1.15 && i % 2 === 0) glow(x + 0.3, y + 1.1, z + 0.3, 5.5, 0.7); });
  // the Weighing Hall: a pair of scales as tall as three men, that has never once hung level
  S.at([23, 0, 190.2], [0, 0.5, 0], (g) => { g.cyl(1.0, 1.2, 0.4, 16, { p: [0, 0.2, 0], v: [0.32, 0.56], dye: SAND }); g.cyl(0.18, 0.3, 4.2, 10, { p: [0, 2.4, 0], v: 0.6, dye: 'brass' }); g.sph(0.36, 12, 9, { p: [0, 4.6, 0], v: 0.72, dye: 'brass' }); g.at([0, 4.5, 0], [0, 0, 0.2], (g) => { g.seg([-1.9, 0, 0], [1.9, 0, 0], 0.09, 0.09, 8, { v: 0.66, dye: 'brass' }); }); for (const s of [-1, 1]) { const X = s * 1.86, Y = 4.5 + s * 0.38, D = Y - 2.2; for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; g.seg([X, Y, 0], [X + Math.cos(a) * 0.66, D, Math.sin(a) * 0.66], 0.03, 0.03, 4, { v: 0.5, dye: 'brass' }); } g.cyl(0.78, 0.5, 0.2, 18, { p: [X, D, 0], v: [0.4, 0.66], dye: 'brass' }); if (s < 0) drift(g, X, D + 0.08, 0, 0.7, 0.66); else for (let i = 0; i < 3; i++) g.cyl(0.24 - i * 0.05, 0.26 - i * 0.05, 0.24, 10, { p: [X, D + 0.2 + i * 0.24, 0], v: 0.4, dye: 'iron' }); } });
  // the Great Still: everything runs from it, and back to it
  S.at([51, 0, 217.5], [0, PI / 4, 0], (g) => { alembic(g, { neck: false }); for (let i = 0; i < 4; i++) g.at([0, 0, 0], [0, i * HALF, 0], (g) => { g.cyl(0.3, 0.3, 1.5, 12, { p: [0, 1.0, 1.62], c: [DUSTY.deep, DUSTY.core] }); for (const y of [0.28, 1.0, 1.72]) g.cyl(0.35, 0.35, 0.1, 12, { p: [0, y, 1.62], v: 0.68, dye: 'brass' }); g.sweep([[0, 1.8, 1.62], [0, 2.3, 1.5], [0, 2.5, 1.0], [0, 2.7, 0.7]], 0.12, { sides: 8, v: 0.52, dye: 'sienna', tex: 'iron' }); }); g.sph(0.34, 12, 8, { p: [0, 3.8, 0], v: 0.6, dye: 'brass' }); }, 1.75);
  glow(53.4, 2.4, 219.9, 11, 1.6);
  // the Worm Pits: a well with a rail, and it is not empty
  S.at([75.5, 0, 200], null, (g) => { g.cyl(2.0, 2.0, 0.05, 28, { p: [0, 0.03, 0], v: 0.01, dye: 'ink', ink: 0 }); g.torus(2.05, 0.2, 7, 32, { p: [0, 0.14, 0], r: [HALF, 0, 0], v: 0.56, dye: SAND }); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.cyl(0.05, 0.06, 1.0, 6, { p: [Math.cos(a) * 2.05, 0.6, Math.sin(a) * 2.05], v: 0.5, dye: 'iron' }); } for (const y of [0.66, 1.06]) g.torus(2.05, 0.05, 5, 32, { p: [0, y, 0], r: [HALF, 0, 0], v: 0.62, dye: 'brass' }, PI * 1.6); for (let i = 0; i < 9; i++) { const a = i * 2.4, q = 0.3 + 0.15 * i; g.sph(0.07, 6, 5, { p: [Math.cos(a) * q, 0.09, Math.sin(a) * q], c: i % 2 ? HIGH.core : DUSTY.core, ink: 0 }); } });
  beds(S.to(20, 216.3), 17.9, 216.3, 4);
  // the Masters' Table: laid for six, and every plate is heaped with it
  S.at([30, 0, 242], null, (g) => { g.box(6, 0.16, 1.6, { p: [0, 0.98, 0], v: [0.3, 0.52], dye: 'wood' }); g.box(6.04, 0.06, 0.9, { p: [0, 1.07, 0], v: 0.5, dye: 'tyrian' }); for (const s of [-1, 1]) for (const q of [-1, 1]) g.sweep([[s * 2.6, 0, q * 0.6], [s * 2.5, 0.5, q * 0.5], [s * 2.7, 0.95, q * 0.6]], 0.11, { sides: 7, v: 0.5, dye: 'bone' }); for (let i = 0; i < 6; i++) { const x = -2.4 + i * 0.96, z = i % 2 ? 0.44 : -0.44; g.cyl(0.3, 0.22, 0.06, 14, { p: [x, 1.12, z], v: 0.7, dye: 'brass' }); drift(g, x, 1.14, z, 0.24, 0.22); } for (const x of [-1.4, 1.5]) { g.cyl(0.1, 0.18, 0.7, 8, { p: [x, 1.42, 0], v: 0.6, dye: 'brass' }); g.sph(0.16, 9, 7, { p: [x, 1.86, 0], c: [DUSTY.mid, DUSTY.hot], ink: 0.5 }); } });
  glow(30, 2.4, 243, 8, 1.1);
  // the Packing Floor: crates of jars, to the ceiling
  for (let i = 0; i < 6; i++) for (let r = 0; r < (i % 3 ? 2 : 3); r++) S.at([63.8 + i * 0.98, 0, 237.3], null, (g) => { const y = 0.38 + r * 0.78; g.box(0.92, 0.72, 1.1, { p: [0, y, 0], r: [0, (i * 7 + r * 3) % 5 * 0.03 - 0.06, 0], v: [0.46, 0.72], dye: 'leather' }); g.box(0.96, 0.08, 1.14, { p: [0, y + 0.22, 0], v: 0.6, dye: 'brass' }); g.cyl(0.2, 0.2, 0.04, 12, { p: [0, y, 0.57], r: [HALF, 0, 0], c: [DUSTY.mid, DUSTY.core], ink: 0.5 }); });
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
export function makeDream(x, z, axis, stuff, sand) {
  const own = stuff.clone(); own.onBeforeCompile = stuff.onBeforeCompile; own.customProgramCacheKey = () => 'dream'; own.transparent = false; const g = new Geo({ dye: 'wall' }), rng = makeRng(Math.round(x * 7 + z)), W = 4.2;
  g.at([0, 0, 1.4], null, (g) => dustBay(g, rng, 3, true, W)); g.at([0, 0, -1.4], null, (g) => dustKerb(g, rng, W)); const turn = (a, b) => (axis === 'x' ? [x + b, z - a] : [x + a, z + b]), up = (a, b) => TOP + Math.min(1.5, (b + 1.4) * 0.5) * (0.45 + 0.6 * roll(...turn(a, b))); mass(g, rng, [-2.1, 2.1, -1.4, 1.0], up);
  const bed = new Map(), worn = sand.clone(); worn.onBeforeCompile = sand.onBeforeCompile; worn.customProgramCacheKey = () => 'dreamsand'; sheet([-2.1, 2.1, -1.4, 1.0], 0.75, up, (a, b) => 0.72 + 0.34 * clamp01((up(a, b) - TOP) / 1.2) + 0.12 * (roll(...turn(a, b).map((q) => q * 2)) - 0.5), bed, turn);
  const root = g.mesh(own); root.position.set(x, 0, z); root.rotation.y = axis === 'x' ? HALF : 0; root.receiveShadow = true; for (const m of sheetMeshes(bed, worn)) root.add(m);
  // thin: how much of it is left to be seen through
  return { x, z, axis, half: 2.3, thick: 1.4, root, k: 0, thin: 0, set(k) { this.k = k; this.show(); }, show() { const o = lerp(1, 0.42, clamp01(this.thin)) * (1 - smooth(clamp01(this.k))); root.visible = o > 0.02; for (const m of [own, worn]) { m.transparent = o < 0.99; m.opacity = o; m.depthWrite = o > 0.6; } root.castShadow = o > 0.9; } };
}
export const inDust = (x, z) => { const F = floorAt(x, z); return !!F && F.area === DUST; };
