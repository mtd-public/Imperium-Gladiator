// The Dust Works, and the Most High. Worm Dust is what the Imperium runs on: scraped off the young of the great worm, boiled down
// in copper, put up in jars. It is the largest place in the Gyre and the last, a labyrinth of white tile, and it is overflowing.
import { scene, P, PI, TAU, FRONT, Pens, ACCENT, THREE, Geo, MAT, makeRng, lampPost } from '../stage.js';
import { around } from './lens.js';
import { addict, assistant, dustMaster, straggler, drift, haze, DUST, HIGH } from './folk.js';
import { MOODS } from '../../../js/palette.js';
import { overlay } from '../../../js/core/gfx.js';

Object.assign(MOODS, {
  dust: { shade: 0x34145c, light: 0xffeab4, k: 0.42, sky: 0x05030a, far: 0xe8b060, land: 0x5a4458, haze: 0x3c2450, rim: 0xffeebc },             // amber light, violet shade
  high: { shade: 0x4c0c8c, light: 0xa8ffe4, k: 0.86, sky: 0x12021e, far: 0xff7ad0, land: 0x50308c, haze: 0x6420a0, rim: 0xffc8ff },             // the same place, to whoever has breathed it
});
const { hued, g8, GOLD, soft } = Pens, gfxLow = () => window.__ig.gfx.low;

// White tile, once: cracked, stained, and trodden with amber.
export function tiles(g, rng, R, s = 0.8) {
  for (let i = Math.floor(-R / s); i < R / s; i++) for (let j = Math.floor(-R / s); j < R / s; j++) {
    const x = i * s, y = j * s, far = Math.hypot(x + s / 2, y + s / 2); if (far > R + s) continue; const green = (i + j * 2) % 5 === 0, v = (green ? 0.42 : 0.66) * rng.range(0.86, 1.08), d = 0.03, hex = green ? '#5c9088' : ['#cfd0c0', '#c4ccc4', '#d6ccb8'][rng.int(0, 2)];
    g.fillStyle = hued(v * 1.2, hex, 1, 0.9); g.fillRect(x + d, y + d, s - d * 2, s - d * 2); g.fillStyle = hued(v * 0.8, hex, 1, 0.9); g.fillRect(x + d + 0.05, y + d + 0.05, s - d * 2 - 0.05, s - d * 2 - 0.05); g.fillStyle = hued(v, hex, 1, 0.9); g.fillRect(x + d + 0.05, y + d + 0.05, s - d * 2 - 0.1, s - d * 2 - 0.1);
    if (rng.chance(0.1)) { g.strokeStyle = g8(0.12, 0.8); g.lineWidth = 0.035; g.beginPath(); g.moveTo(x + rng() * s, y + d); g.lineTo(x + s * rng.range(0.3, 0.7), y + s * 0.5); g.lineTo(x + rng() * s, y + s - d); g.stroke(); } if (rng.chance(0.03)) { g.fillStyle = hued(0.16, '#4a3440'); g.fillRect(x + d, y + d, s - d * 2, s - d * 2); }
  }
}
export function spilled(g, rng, R, n) { for (let i = 0; i < n; i++) { const a = rng() * TAU, q = Math.sqrt(rng()) * R, x = Math.cos(a) * q, y = Math.sin(a) * q, r = rng.range(0.4, 1.7); soft(g, x, y, r, hued(0.55, '#e09030', 0.62, 1.2), hued(0.55, '#e09030', 0, 1.2)); for (let k = 0; k < 10; k++) { const b = rng() * TAU, e = r * rng.range(0.3, 1.2); g.fillStyle = hued(rng.range(0.6, 0.9), '#ffc860', 1, 1.2); g.beginPath(); g.arc(x + Math.cos(b) * e, y + Math.sin(b) * e, rng.range(0.02, 0.06), 0, TAU); g.fill(); } } }
function floor(g, rng) {
  tiles(g, rng, 12); const ring = (r, w, v, hex = GOLD) => { g.strokeStyle = g8(0.05, 0.9); g.lineWidth = w + 0.14; g.beginPath(); g.arc(0.03, 0.04, r, 0, TAU); g.stroke(); g.strokeStyle = hued(v, hex, 1, 1.15); g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); };
  // a gutter that winds in to the drain: whatever is spilt goes round again
  for (const [w, v, h] of [[0.86, 0.06, '#1c1020'], [0.7, 0.44, GOLD], [0.5, 0.16, '#3c2418'], [0.34, 0.6, '#f0a03c']]) { g.strokeStyle = hued(v, h, 1, 1.2); g.lineWidth = w; g.beginPath(); for (let i = 0; i <= 260; i++) { const t = i / 260, a = t * TAU * 1.75 + 0.4, r = 10.2 - 8.4 * t; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.stroke(); }
  g.fillStyle = hued(0.06, '#1c1020'); g.beginPath(); g.arc(0, 0, 2.0, 0, TAU); g.fill(); ring(1.95, 0.2, 0.55); ring(1.3, 0.08, 0.5); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.strokeStyle = hued(0.45, GOLD, 1, 1.1); g.lineWidth = 0.11; g.beginPath(); g.moveTo(Math.cos(a) * 0.4, Math.sin(a) * 0.4); g.lineTo(Math.cos(a) * 1.9, Math.sin(a) * 1.9); g.stroke(); } spilled(g, rng, 11, 40);
}

// a still: an onion of copper on a brick stove, its neck bent over into the next one
export function alembic(g, k = 1, o = {}) {
  g.cyl(1.1, 1.25, 1.0, 14, { p: [0, 0.5, 0], v: [0.26, 0.44], dye: 'rust' }); g.box(0.7, 0.42, 0.2, { p: [0, 0.42, 1.12], c: [ACCENT.fire.deep, DUST.core] }); g.torus(1.12, 0.09, 6, 22, { p: [0, 1.02, 0], r: [PI / 2, 0, 0], v: 0.7, dye: 'brass' });
  g.shell((u, a) => { const q = u < 0.45 ? 1.0 + 0.36 * Math.sin((u / 0.45) * PI * 0.62) : 0.2 + 1.14 * Math.pow(Math.max(0, 1 - (u - 0.45) / 0.55), 0.85); return [Math.sin(a) * q, 1.0 + u * 2.7, Math.cos(a) * q]; }, [0, 0.1, 0.22, 0.34, 0.45, 0.56, 0.68, 0.8, 0.92, 1], 22, { v: [0.34, 0.68], dye: 'sienna' });
  g.torus(1.36, 0.07, 6, 24, { p: [0, 2.0, 0], r: [PI / 2, 0, 0], v: 0.72, dye: 'brass' }); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.sph(0.06, 6, 4, { p: [Math.sin(a) * 1.4, 2.0, Math.cos(a) * 1.4], v: 0.8, dye: 'brass' }); }
  g.at([0, 1.86, 1.3], [-0.1, 0, 0], (g) => { g.cyl(0.42, 0.42, 0.12, 16, { r: [PI / 2, 0, 0], v: 0.66, dye: 'brass' }); g.cyl(0.32, 0.32, 0.14, 16, { r: [PI / 2, 0, 0], c: [DUST.mid, DUST.core] }); g.sph(0.07, 6, 5, { p: [-0.1, 0.1, 0.08], c: 0xffffff }); });
  if (o.neck !== false) { g.sweep([[0, 3.6, 0], [0, 4.3, 0], [0.3, 4.9, 0], [1.0, 5.0, 0], [1.7, 4.5, 0], [2.0, 3.4, 0], [2.0, 2.2, 0]], (t) => 0.24 - 0.11 * t, { sides: 9, v: [0.42, 0.62], dye: 'sienna' }); g.cyl(0.42, 0.42, 1.9, 14, { p: [2.0, 1.4, 0], c: [DUST.deep, DUST.core] }); for (const y of [0.45, 1.4, 2.35]) g.cyl(0.48, 0.48, 0.12, 14, { p: [2.0, y, 0], v: 0.68, dye: 'brass' }); g.cyl(0.5, 0.56, 0.4, 12, { p: [2.0, 0.2, 0], v: 0.34, dye: 'verdigris' }); }
}
const jar = (g, x, y, z, k = 1, full = true) => { g.cyl(0.16 * k, 0.18 * k, 0.4 * k, 10, { p: [x, y + 0.2 * k, z], c: full ? [DUST.deep, DUST.core] : [0x24405c, 0x6c9ca4] }); g.cyl(0.12 * k, 0.12 * k, 0.08 * k, 8, { p: [x, y + 0.44 * k, z], v: 0.66, dye: 'brass' }); };

function room(S) {
  S.floor(floor, { r: 11.8, dye: 'wall', dark: 0.55, under: '#120c14', seed: 21 });
  S.model((g) => {
    for (let i = -3; i <= 3; i++) around(g, 12.3, i * 0.415, (g) => {
      g.box(5.2, 9, 0.6, { p: [0, 4.5, -0.6], v: [0.26, 0.44], dye: 'chalk' }); g.box(5.2, 2.0, 0.24, { p: [0, 1.0, -0.2], v: 0.34, dye: 'verdigris' }); g.box(5.2, 0.12, 0.34, { p: [0, 2.05, -0.2], v: 0.62, dye: 'brass' }); for (let k = 0; k < 7; k++) g.box(0.04, 5.6, 0.05, { p: [-2.1 + k * 0.7, 5, -0.28], v: 0.2, dye: 'verdigris' }); for (let k = 0; k < 7; k++) g.box(5.2, 0.04, 0.05, { p: [0, 2.6 + k * 0.8, -0.28], v: 0.2, dye: 'verdigris' });
      for (const s of [-1, 1]) { g.cyl(0.26, 0.3, 8.6, 8, { p: [s * 2.58, 4.3, 0.1], v: [0.26, 0.5], dye: 'verdigris' }); for (const y of [0.4, 3.2, 6.0, 8.4]) g.cyl(0.36, 0.36, 0.18, 8, { p: [s * 2.58, y, 0.1], v: 0.66, dye: 'brass' }); }
      if (i % 2 === 0) { for (const x of [-1.35, 0, 1.35]) { g.cyl(0.46, 0.46, 5.4, 14, { p: [x, 3.6, 0.3], c: [DUST.deep, x ? DUST.mid : DUST.core] }); for (const y of [0.8, 2.6, 4.6, 6.4]) g.cyl(0.54, 0.54, 0.16, 14, { p: [x, y, 0.3], v: 0.66, dye: 'brass' }); g.cyl(0.3, 0.56, 0.7, 12, { p: [x, 0.42, 0.3], v: 0.4, dye: 'verdigris' }); g.box(0.09, 4.6, 0.05, { p: [x - 0.2, 3.6, 0.74], c: DUST.hot }); } g.sweep([[-1.35, 6.4, 0.3], [-1.35, 7.4, 0.3], [0, 7.8, 0.3], [1.35, 7.4, 0.3], [1.35, 6.4, 0.3]], 0.17, { sides: 7, v: 0.56, dye: 'sienna' }); }
      else { for (let r = 0; r < 4; r++) { g.box(4.4, 0.1, 0.7, { p: [0, 2.5 + r * 1.05, 0.1], v: 0.42, dye: 'wood' }); for (let c = 0; c < 9; c++) if ((r * 5 + c * 3 + i * 7 + 30) % 6) jar(g, -1.92 + c * 0.48, 2.55 + r * 1.05, 0.16, 1.15, (r + c * 2 + i + 9) % 5 > 0); } }
    });
  }, { dye: 'verdigris', gloss: 0.3 });
  for (const [r, u, t, k] of [[-8.6, 5.0, 0.6, 1.15], [8.8, 4.2, -0.5, 1.1]]) { const [x, z] = P(r, u); S.shade(x, z, 2.2, 2.2); S.model((g) => g.at([x, 0, z], [0, FRONT + t + (r > 0 ? PI * 0.62 : 0), 0], (g) => alembic(g), k), { gloss: 0.7, smooth: true }); S.light(...(([a, b]) => [a, 1.6, b])(P(r * 0.84, u - 1.4)), { r: 7, power: 1.2, color: DUST.mid }); S.glow(x, 2, z, 4, 0.2, DUST.mid); }
  for (const [r, u, q, h] of [[-9.6, -0.8, 1.9, 1.3], [-10.4, 1.4, 1.5, 1.0], [9.8, -0.4, 2.1, 1.6], [-3.4, 9.6, 2.4, 1.7], [-1.2, 10.4, 1.7, 1.1], [4.6, 9.2, 2.7, 2.2], [-6.4, -7.6, 1.5, 0.6], [7.6, -6.2, 1.8, 1.0], [5.9, -8.0, 1.1, 0.5], [-8.4, -4.4, 0.9, 0.4]]) { const [x, z] = P(r, u); drift(S, x, z, q, h); }
  for (const [r, u, y, w] of [[-3.4, 9.6, 6.6, 0.5], [4.6, 9.2, 7.4, 0.7]]) { const [a, b] = P(r, u); S.ray([a, y, b], [a, 1.4, b], w, w * 1.7, DUST.core, 0.85, 0.7, { hard: false }); S.glow(a, 1.9, b, 3.4, 0.42, DUST.mid); S.model((g) => { g.sweep([[a - 1.4, y + 1.7, b - 1.4], [a - 0.4, y + 1.2, b - 0.4], [a, y, b]], 0.3, { sides: 8, v: 0.5, dye: 'verdigris', capB: true }); g.torus(0.36, 0.09, 6, 12, { p: [a, y, b], r: [PI / 2, 0, 0], v: 0.7, dye: 'brass' }); }); }      // two mains have burst, and nobody has shut them off
  const [x, z] = P(8.4, -3.4); S.model((g) => { for (let i = 0; i < 6; i++) g.at([x + (i % 3) * 0.62 - 0.5, i > 2 ? 0.5 : 0, z + (i % 3) * -0.5 + (i > 2 ? 0.2 : 0)], [0, i, 0], (g) => { g.sph(0.44, 10, 7, { p: [0, 0.32, 0], s: [1, 0.76, 0.86], v: [0.4, 0.66], dye: 'umber' }); g.cone(0.13, 0.24, 7, { p: [0, 0.7, 0], v: 0.6, dye: 'umber' }); g.torus(0.09, 0.03, 5, 8, { p: [0, 0.62, 0], r: [PI / 2, 0, 0], v: 0.7, dye: 'crimson' }); }); });
}

// The Most High: the first of the Dust Masters, who has not come down since. A vast pale body adrift in a retort of glass, and the
// retort walks. body(g): the one inside; frame(g): all that is of metal.
const R0 = 1.42, G0 = 1.95, GH = 3.5, glass = (u, a) => { const q = R0 * Math.pow(Math.max(0.0001, Math.sin(PI * (0.17 + 0.8 * Math.min(1, Math.max(0, u))))), 0.55); return [Math.sin(a) * q, G0 + u * GH, Math.cos(a) * q]; };
export function body(g) {
  // no legs to speak of: the robe goes to rags, and then to smoke
  g.sweep([[0.1, 2.15, 0.1], [-0.18, 2.4, 0.16], [0.08, 2.75, 0.08], [0, 3.15, 0]], (t) => 0.1 + 0.62 * t, { sides: 14, v: [0.2, 0.46], dye: 'tyrian', capB: true }); for (let i = 0; i < 6; i++) { const a = i * 1.05; g.sweep([[Math.sin(a) * 0.4, 2.95, Math.cos(a) * 0.4], [Math.sin(a + 0.4) * 0.62, 2.55, Math.cos(a + 0.4) * 0.6], [Math.sin(a + 0.9) * 0.4, 2.2, Math.cos(a + 0.9) * 0.4]], (t) => 0.14 * (1 - t) + 0.015, { sides: 5, flat: [1, 0.4], v: 0.4, dye: i % 2 ? 'saffron' : 'tyrian' }); }
  g.sph(0.74, 16, 12, { p: [0, 3.32, 0.02], s: [1, 0.86, 0.84], v: [0.5, 0.74], dye: 'pallor' }); for (let i = 0; i < 4; i++) g.torus(0.71 - i * 0.05, 0.035, 5, 24, { p: [0, 3.14 + i * 0.16, 0.02], r: [PI / 2, 0, 0], s: [1, 0.84, 1], v: 0.44, dye: 'pallor', ink: 0 }); g.sweep([[-0.6, 3.72, 0.3], [0, 3.4, 0.68], [0.6, 3.72, 0.3]], 0.06, { sides: 6, v: 0.72 }); g.sph(0.12, 8, 6, { p: [0, 3.38, 0.7], c: [HIGH.mid, HIGH.hot] });
  // the head: long, heavy, thrown back, the mouth open and the eyes gone to violet, like the least of the addicts
  g.at([0, 3.98, 0.12], [-0.12, 0, 0.14], (g) => { g.sph(0.46, 16, 12, { p: [0, 0.34, -0.1], s: [0.94, 1.12, 1.22], v: [0.56, 0.84], dye: 'pallor' }); g.sph(0.32, 12, 9, { p: [0, 0.02, 0.14], s: [0.86, 0.9, 0.9], v: 0.62, dye: 'pallor' }); g.sph(0.15, 12, 9, { p: [0, -0.02, 0.36], s: [0.86, 1.36, 0.6], c: [0x10040c, 0x40102c] }); for (const s of [-1, 1]) { g.sph(0.115, 10, 8, { p: [s * 0.17, 0.28, 0.36], s: [1.25, 0.8, 0.6], c: [HIGH.mid, HIGH.hot] }); g.sweep([[s * 0.04, 0.42, 0.43], [s * 0.18, 0.44, 0.42], [s * 0.34, 0.34, 0.28]], 0.035, { sides: 5, v: 0.5, dye: 'pallor' }); g.sweep([[s * 0.12, 0.76, 0.16], [s * 0.2, 0.62, 0.3], [s * 0.3, 0.52, 0.24]], 0.014, { sides: 4, c: HIGH.mid, ink: 0 }); } for (let i = 0; i < 5; i++) g.sweep([[(i - 2) * 0.09, -0.2, 0.3], [(i - 2) * 0.13, -0.5, 0.42], [(i - 2) * 0.1, -0.78, 0.36]], (t) => 0.035 * (1 - t) + 0.008, { sides: 5, v: 0.6, dye: 'pallor', ink: 0.6 }); });
  // two thin arms, and the hands flat on the glass
  for (const s of [-1, 1]) { g.sweep([[s * 0.6, 3.66, 0.12], [s * 0.94, 3.3, 0.42], [s * 0.74, 3.72 + s * 0.2, 1.0]], (t) => 0.15 - 0.07 * t, { sides: 8, v: 0.62, dye: 'pallor' }); g.at([s * 0.7, 3.8 + s * 0.2, 1.08], [0, s * 0.55, 0], (g) => { g.sph(0.13, 8, 6, { s: [1, 1.15, 0.4], v: 0.7, dye: 'pallor' }); for (let i = -2; i <= 2; i++) g.sweep([[i * 0.05, 0.08, 0], [i * 0.11, 0.28, 0.02], [i * 0.13, 0.46, -0.02]], (t) => 0.034 - 0.016 * t, { sides: 5, v: 0.7, dye: 'pallor', ink: 0.7 }); }); }
}
export function frame(g) {
  g.cyl(1.24, 1.5, 0.5, 20, { p: [0, 1.72, 0], v: [0.34, 0.6], dye: 'verdigris' }); g.torus(1.36, 0.12, 7, 28, { p: [0, 1.98, 0], r: [PI / 2, 0, 0], v: 0.72 }); g.torus(1.52, 0.1, 7, 28, { p: [0, 1.5, 0], r: [PI / 2, 0, 0], v: 0.6 }); g.cone(1.1, 0.7, 14, { p: [0, 1.12, 0], r: [PI, 0, 0], v: [0.2, 0.4], dye: 'verdigris' }); g.sph(0.24, 10, 7, { p: [0, 0.82, 0], c: [DUST.deep, DUST.core] });
  for (let i = 0; i < 7; i++) { const a = -1.2 + i * 0.4; g.at([Math.sin(a) * 1.42, 1.72, Math.cos(a) * 1.42], [0, a, 0], (g) => { g.cyl(0.15, 0.15, 0.1, 12, { r: [PI / 2, 0, 0], v: 0.7 }); g.cyl(0.11, 0.11, 0.12, 12, { r: [PI / 2, 0, 0], c: i % 2 ? DUST.core : HIGH.core }); }); }
  // six ribs of brass over the glass, and the cap with its swan's neck
  for (let i = 0; i < 6; i++) { const a = (i + 0.5) * TAU / 6; g.sweep([0, 0.12, 0.3, 0.5, 0.7, 0.86, 1].map((u) => glass(u, a).map((q, k) => (k === 1 ? q : q * 1.02))), 0.055, { sides: 6, v: 0.66 }); } { const e = glass(0.52, 0); g.torus(Math.hypot(e[0], e[2]) * 1.02, 0.045, 5, 36, { p: [0, e[1], 0], r: [PI / 2, 0, 0], v: 0.6 }); }
  g.cyl(0.36, 0.62, 0.4, 16, { p: [0, 5.52, 0], v: [0.5, 0.76] }); g.sph(0.42, 12, 8, { p: [0, 5.76, 0], s: [1, 0.7, 1], v: [0.4, 0.66], dye: 'verdigris' }); g.sweep([[0, 5.9, 0], [0, 6.5, -0.1], [-0.3, 6.95, -0.3], [-1.0, 6.9, -0.5], [-1.6, 6.2, -0.6], [-1.85, 5.0, -0.6], [-1.75, 3.6, -0.5], [-1.4, 2.0, -0.3]], (t) => 0.23 - 0.09 * t, { sides: 9, v: [0.44, 0.62], dye: 'sienna' });
  for (let i = 0; i < 9; i++) { const a = i * TAU / 9; g.torus(0.26, 0.05, 5, 12, { p: [-1.8 + 0.02 * i, 4.6 - i * 0.24, -0.58], r: [PI / 2, 0, 0], v: 0.7 }); void a; }
  g.at([0, 5.9, -0.46], null, (g) => { for (const s of [-1, 1]) for (const k of [1, 0.72]) g.sweep([[s * 0.35 * k, 0, 0], [s * 1.05 * k, 0.7 * k, 0], [s * 0.95 * k, 1.5 * k, 0], [s * 0.35 * k, 2.1 * k, 0], [0, 2.5 * k, 0]], 0.07, { sides: 6, v: k === 1 ? 0.72 : 0.3 }); });                       // the ribs of the Imperium over all of it
  // it walks on four legs, like something that has been taught to
  for (let i = 0; i < 4; i++) g.at([0, 0, 0], [0, (i + 0.5) * TAU / 4, 0], (g) => { const h = i % 2 ? 0.35 : 0; g.sph(0.26, 9, 7, { p: [0, 1.5, 1.42], v: 0.7 }); g.seg([0, 1.5, 1.42], [0, 2.3 + h, 2.35], 0.17, 0.13, 8, { v: 0.5, dye: 'verdigris' }); g.sph(0.2, 8, 6, { p: [0, 2.3 + h, 2.35], v: 0.74 }); g.seg([0, 2.3 + h, 2.35], [0, 0.2 + h * 0.8, 3.0], 0.12, 0.08, 8, { v: 0.62 }); g.cone(0.2, 0.42, 7, { p: [0, 0.18 + h * 0.8, 3.02], v: 0.5, dye: 'iron' }); g.seg([0, 1.9, 1.5], [0, 1.9 + h, 2.5], 0.05, 0.05, 5, { v: 0.8 }); });
  // and has two arms: a hook, and a ladle that is never empty
  const jib = (s, a, b, fn) => { const o = [s * 1.4, 2.0, 0.3]; g.sph(0.22, 8, 6, { p: o, v: 0.72 }); g.seg(o, a, 0.14, 0.11, 8, { v: 0.5, dye: 'verdigris' }); g.sph(0.17, 8, 6, { p: a, v: 0.74 }); g.seg(a, b, 0.1, 0.07, 7, { v: 0.64 }); g.at(b, null, fn); };
  jib(1, [2.7, 3.6, 0.9], [3.1, 2.5, 2.4], (g) => { g.sph(0.14, 7, 5, { v: 0.7 }); for (const a of [-0.7, 0.7, 2.6]) g.at([0, 0, 0], [0, a, 0], (g) => g.sweep([[0, 0, 0.05], [0, -0.3, 0.5], [0, -0.85, 0.52], [0, -1.15, 0.16]], (t) => 0.1 - 0.075 * t, { sides: 6, v: 0.7, dye: 'iron' })); });
  jib(-1, [-2.7, 3.9, 0.7], [-3.0, 3.2, 2.3], (g) => { g.seg([0, 0, 0], [0, -0.5, 0.3], 0.05, 0.05, 6, { v: 0.6 }); g.sph(0.52, 14, 8, { p: [0, -0.86, 0.36], s: [1, 0.62, 1], v: [0.4, 0.7], dye: 'sienna' }); g.cyl(0.5, 0.5, 0.1, 16, { p: [0, -0.7, 0.36], c: DUST.core }); g.torus(0.53, 0.05, 5, 18, { p: [0, -0.68, 0.36], r: [PI / 2, 0, 0], v: 0.76 }); });
}
export function mostHigh(S, x, z, yaw, k, o = {}) {
  const put = (m) => { m.position.set(x, 0, z); m.rotation.y = yaw; m.scale.setScalar(k); return m; }, G = (fn, q) => { const g = new Geo({ ink: 0.03, smooth: true, dye: 'brass', gloss: 0.6, ...q }); fn(g); return g; };
  if (o.ghost) { for (const fn of [frame, body]) { const m = S.add(put(G(fn).mesh(overlay(new THREE.MeshBasicMaterial({ color: o.ghost, opacity: o.k ?? 0.2, depthTest: true }), true), false))); m.renderOrder = 3; } return; }
  put(S.add(G(body).mesh())); put(S.add(G(frame).mesh())); const [ax, az] = [Math.sin(yaw), Math.cos(yaw)];
  // the glass: seen through, brighter where it turns away
  { const g = new THREE.LatheGeometry(Array.from({ length: 17 }, (_, i) => { const p = glass(i / 16, 0); return new THREE.Vector2(p[2], p[1]); }), 28), m = put(new THREE.Mesh(g, overlay(new THREE.MeshBasicMaterial({ color: DUST.mid, opacity: gfxLow() ? 0.2 : 0.26, side: THREE.FrontSide })))); m.renderOrder = 4; S.add(m); const b = put(new THREE.Mesh(g, overlay(new THREE.MeshBasicMaterial({ color: DUST.deep, opacity: 0.55, side: THREE.BackSide })))); b.renderOrder = 0.5; S.add(b); }
  S.model((g) => g.at([x, 0, z], [0, yaw, 0], (g) => { for (const [a, w, u0, u1] of [[-0.62, 0.075, 0.2, 0.78], [-0.44, 0.03, 0.28, 0.6]]) g.ribbon((u, q) => glass(u, q), [[u0, a], [(u0 + u1) / 2, a], [u1, a]], (t) => w * Math.sin(PI * (0.05 + 0.9 * t)), { n: 12, lift: 0.05, c: 0xffffff }); }, k), {});
  haze(S, x + ax * 0.2, 3.0 * k, z + az * 0.2, 2.0 * k, 5, gfxLow() ? 0.09 : 0.16, [DUST.mid, HIGH.mid]); S.shade(x, z, 3.4 * k * 0.8, 3.2 * k * 0.8); S.light(x + ax * 2.4, 3.2 * k, z + az * 2.4, { r: 7, power: gfxLow() ? 0.7 : 1.4, color: DUST.core });
}

const still = (high) => ({
  mood: high ? 'high' : 'dust', dim: high ? 0.56 : 0.64, lamp: 0.34, view: 17, at: [0, 1.7, 1.6], hero: [-3.0, -4.9, -PI / 4 - 0.25, 'aim', 0], arm: 'spear', lampAt: [0, -1],
  build(S) {
    room(S); const [x, z] = P(0.3, 2.9); mostHigh(S, x, z, FRONT - 0.2, 1.12);
    const ladle = P(-3.9, 0.6); haze(S, ladle[0], 0.9, ladle[1], 3.0, 7, 0.26); S.light(ladle[0], 1.2, ladle[1], { r: 6, power: 1.3, color: DUST.core });
    const w = (r, u, h = 0) => { const [a, b] = P(r, u); return [a, h, b]; };
    addict(S, ...((q) => [q[0], q[2]])(w(-6.6, -2.8)), FRONT + 0.9, 0); addict(S, ...((q) => [q[0], q[2]])(w(6.2, -1.8)), FRONT - 1.3, 1); addict(S, ...((q) => [q[0], q[2]])(w(2.6, -6.2)), FRONT + PI - 0.6, 2, { phase: 2.4 });
    straggler(S, [w(5.0, -3.9, 1.15), w(5.35, -3.75, 1.0), w(5.9, -3.7, 0.34), w(6.7, -4.2, 0.28), w(7.4, -5.2, 0.25), w(8.0, -6.0, 0.1)], 0.62);
    if (high) { const L = P(-7.6, 3.4), R = P(8.0, 3.2); mostHigh(S, ...L, FRONT + 0.3, 1.0, { ghost: 0xff50d0, k: gfxLow() ? 0.5 : 0.17 }); mostHigh(S, ...R, FRONT - 0.7, 1.0, { ghost: 0x40e8ff, k: gfxLow() ? 0.42 : 0.14 }); for (let i = 0; i < 5; i++) haze(S, ...w(-9 + i * 4.5, -4 + (i % 2) * 7, 1.6), 5, 4, 0.2, [HIGH.mid, 0x30d8c8, 0xff5cc0]); }
  },
});
scene('dust', still(false)); scene('high', still(true));

// The four of them on the tiles, close to: what to model from.
scene('addict', {
  mood: 'dust', dim: 0.84, lamp: 0.2, view: 3.7, at: [0, 0.25, 1.0],
  build(S) { S.floor((g, rng) => { tiles(g, rng, 7, 0.8); spilled(g, rng, 5, 16); }, { r: 7, dye: 'wall', dark: 0.7, under: '#120c14', seed: 4, size: 1536 }); addict(S, ...P(-1.7, 0.1), FRONT + 0.3, 0); addict(S, ...P(-0.1, -0.3), FRONT - 0.2, 1); addict(S, ...P(1.6, 0.5), FRONT + 0.05, 2, { phase: 3.4 }); drift(S, ...P(-2.9, 1.7), 1.2, 0.7); drift(S, ...P(2.9, 1.9), 1.3, 0.9); S.light(...(([a, b]) => [a, 2.4, b])(P(0, -1.6)), { r: 6, power: 0.8, color: DUST.core }); },
});
scene('folk', {
  mood: 'dust', dim: 0.8, lamp: 0.25, view: 6.4, at: [0.1, 0.2, 0.95], hero: [4.55, -0.2, PI / 4 + 0.35, 'idle', 0], arm: 'sword',
  build(S) {
    S.floor((g, rng) => { tiles(g, rng, 9, 0.8); spilled(g, rng, 7, 26); }, { r: 8.5, dye: 'wall', dark: 0.7, under: '#120c14', seed: 4 }); const at = (r, u) => P(r, u), w = (r, u, h = 0) => { const [a, b] = P(r, u); return [a, h, b]; };
    addict(S, ...at(-4.4, 0.5), FRONT + 0.35, 0); addict(S, ...at(-3.1, -0.9), FRONT - 0.3, 1); addict(S, ...at(-2.75, 1.5), FRONT + 0.1, 2, { phase: 3.4 }); assistant(S, ...at(-0.95, 0), FRONT + 0.15); dustMaster(S, ...at(0.75, 0.7), FRONT - 0.15);
    straggler(S, [w(2.35, -1.2, 1.2), w(2.45, -0.9, 1.02), w(2.75, -0.35, 0.3), w(3.4, 0.35, 0.26), w(3.1, 1.3, 0.24), w(2.1, 1.7, 0.2)], 0.66); drift(S, ...at(2.5, 2.0), 1.2, 0.7); drift(S, ...at(-5.6, 2.2), 1.3, 0.9); S.light(...w(-1, -2, 3), { r: 9, power: 0.9, color: DUST.core }); haze(S, ...w(1.8, 1.4, 1.0), 1.6, 4, 0.16);
  },
});
