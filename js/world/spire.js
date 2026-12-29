// The top of the Spire: the lift that goes up to it, the Arena Control Room, from which the pit is run, and the Arena Projection
// Room, where what the crowd sees is made. What stands over them, under the open sky, is in crown.js.

import { THREE, Geo, glowSprite } from '../core/gfx.js';
import { ACCENT } from '../config.js';
import { clamp01, lerp, smooth, TAU } from '../core/util.js';
import { Pens } from './floortex.js';
import { lensShape } from './arena.js';
import { GAZE } from './gyrethings.js';
import { byId, MIRRORS, PRISM } from './gyremap.js';
import { Ray } from './rays.js';

const PI = Math.PI, HALF = PI / 2, FRONT = PI / 4;                                        // FRONT: the yaw of whoever faces the viewer
export const GLASS = { hot: 0xf2ffff, core: 0xb4ecf0, mid: 0x5fb4c4, deep: 0x23647c };          // glass with light in it
const RAINBOW = ['#ff5a4c', '#ffa23c', '#ffe45c', '#5ce48c', '#4cc4ff', '#6a7cff', '#c06cff'];
// Where something lies, by the screen: r metres to the right, u metres away from the viewer
export const P = (r, u) => [(r - u) * Math.SQRT1_2, (-r - u) * Math.SQRT1_2];
// built where it stands on the rim of a round room, its face to the middle. a: 0 is straight away from the viewer, and on to the right
export const around = (g, R, a, fn, y = 0) => { const [x, z] = P(R * Math.sin(a), R * Math.cos(a)); g.at([x, y, z], [0, Math.atan2(-x, -z), 0], fn); };

// ================================================================== the ground
// chequered slate, dark and darker; a square of sixteen metres that fits onto itself
export function slate(g, rng, T = 16, round = 0) {
  const s = 1.6, n = Math.round(T / s), o = round ? -T / 2 : 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = o + i * s, y = o + j * s; if (round && Math.hypot(x + s / 2, y + s / 2) > round + s) continue; const odd = (i + j) & 1; Pens.stone(g, rng, [[x + 0.03, y + 0.03], [x + s - 0.03, y + 0.03], [x + s - 0.03, y + s - 0.03], [x + 0.03, y + s - 0.03]], (odd ? 0.2 : 0.3) * rng.range(0.9, 1.1), [odd ? '#3a4a68' : '#5a6a80', 0.9], 1); }
}
export function controlFloor(g, rng) {
  const { g8, hued, GOLD } = Pens; slate(g, rng, 25.6, 11.8);
  for (const [r, w, v] of [[9.9, 0.2, 0.5], [9.5, 0.06, 0.6], [3.2, 0.16, 0.5], [2.9, 0.05, 0.6]]) { g.strokeStyle = g8(0.04, 0.9); g.lineWidth = w + 0.12; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); g.strokeStyle = hued(v, GOLD, 1, 1.15); g.lineWidth = w; g.stroke(); }
}
// tesserae: black, blue-black, a little mother-of-pearl; and let into them the drawing the Eye was made from
export function lensFloor(g, rng) {
  const { hued, g8, GOLD } = Pens;
  for (let r = 0.9, k = 0; r < 12; r += 0.56, k++) { const n = Math.round(r * 9), o = rng() * TAU; for (let i = 0; i < n; i++) { const pale = k % 7 === 4, a0 = o + (i / n) * TAU, a1 = o + ((i + 1) / n) * TAU, v = pale ? 0.62 : 0.15 + 0.12 * rng(), h = pale ? ['#c8d4dc', '#d8ccd8', '#bcd4d0'][i % 3] : ['#28305c', '#1e2a44', '#3a3268', '#2c4a58'][rng.int(0, 3)]; g.fillStyle = hued(v * (0.9 + 0.2 * rng()), h, 1, 1.05); g.beginPath(); g.arc(0, 0, r + 0.5, a0 + 0.012, a1 - 0.03 / r); g.arc(0, 0, r, a1 - 0.03 / r, a0 + 0.012, true); g.fill(); } }
  g.save(); g.rotate(-PI / 4);                                               // +x is to the right on the screen now, +y towards the viewer
  const line = (w, v, fn, hex = GOLD) => { for (const [o, k, q] of [[0.05, 0.1, w + 0.1], [0, v, w]]) { g.strokeStyle = hued(k, o ? '#0a0a18' : hex, 1, 1.15); g.lineWidth = q; g.save(); g.translate(o * 0.6, o); g.beginPath(); fn(); g.stroke(); g.restore(); } };
  line(0.17, 0.52, () => { g.arc(0, 0, 9.6, 0, TAU); }); line(0.06, 0.6, () => { g.arc(0, 0, 9.25, 0, TAU); }); line(0.13, 0.5, () => { g.arc(0, 0, 4.6, 0, TAU); });
  for (let i = 0; i < 72; i++) { const a = (i / 72) * TAU, l = i % 6 ? 0.22 : 0.5; line(i % 6 ? 0.035 : 0.08, 0.6, () => { g.moveTo(Math.cos(a) * 9.2, Math.sin(a) * 9.2); g.lineTo(Math.cos(a) * (9.2 - l), Math.sin(a) * (9.2 - l)); }); }
  line(0.15, 0.62, () => { g.moveTo(0, -4.6); g.quadraticCurveTo(2.4, 0, 0, 4.6); g.quadraticCurveTo(-2.4, 0, 0, -4.6); }, '#a8dce4');
  for (const y of [-3.2, -1.6, 0, 1.6, 3.2]) line(0.05, 0.66, () => { g.moveTo(-9.2, y); g.lineTo(0, y); g.lineTo(7.4, 0); g.lineTo(9.2, -y * 0.25); }, '#8cc4d8');
  g.restore();
  for (let i = 0; i < 46; i++) { const a = rng() * TAU, r = 3 + rng() * 8, x = Math.cos(a) * r, y = Math.sin(a) * r, s = rng.range(0.06, 0.2), t = rng() * TAU; g.fillStyle = g8(0.02, 0.6); g.beginPath(); g.moveTo(x + 0.05, y + s + 0.05); g.lineTo(x + s + 0.05, y - s * 0.4); g.lineTo(x - s * 0.6, y - s + 0.04); g.fill(); g.fillStyle = hued(0.86, '#c8f0f4', 1, 1); g.beginPath(); g.moveTo(x + Math.cos(t) * s, y + Math.sin(t) * s); g.lineTo(x + Math.cos(t + 2) * s, y + Math.sin(t + 2) * s); g.lineTo(x + Math.cos(t + 3.6) * s * 0.7, y + Math.sin(t + 3.6) * s * 0.7); g.fill(); }       // splinters
}

// ================================================================== pieces
// A lens in a rim of brass, facing +Z. lit: [below, above]
export function lens(g, r, o = {}) {
  g.sph(r, 18, 12, { p: o.p, r: o.r, s: [1, 1, o.thick ?? 0.2], c: o.lit ?? [GLASS.deep, GLASS.core], ink: 0.4 });
  g.at(o.p ?? [0, 0, 0], o.r, (g) => { g.torus(r, r * 0.09 + 0.02, 6, 20, { v: o.v ?? 0.6, dye: 'brass' }); g.sph(r * 0.16, 6, 5, { p: [-r * 0.4, r * 0.42, r * (o.thick ?? 0.2) * 0.8], s: [1.3, 0.8, 0.3], c: 0xffffff, ink: 0 }); if (o.studs) for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.box(0.09, 0.09, 0.16, { p: [Math.cos(a) * r * 1.07, Math.sin(a) * r * 1.07, 0], r: [0, 0, a], v: 0.75, dye: 'brass' }); } });
}
// The near side of a round room: a kerb one can look over, and the outside of the Spire under it. gaps: where a way leads out, [from, to]
function nearSide(g, R, gaps = [], dye = 'spire') {
  const N = 22, w = (PI * R) / N + 0.04;
  for (let i = 0; i < N; i++) {
    const a = HALF + 0.12 + ((i + 0.5) / N) * (PI - 0.24); if (gaps.some(([s, e]) => a > s && a < e)) continue;
    around(g, R + 0.05, a, (g) => {
      g.box(w, 0.62, 0.5, { p: [0, 0.2, -0.25], v: [0.14, 0.34], dye }); g.box(w, 0.12, 0.62, { p: [0, 0.56, -0.25], v: 0.62, dye: 'brass' }); g.box(w, 7, 0.3, { p: [0, -3.4, -0.3], v: [0, 0.12] });
      g.sweep([[0, 0.3, -0.6], [0, -1.2, -0.56], [0, -3.6, -0.5], [0, -6.6, -0.4]], (t) => 0.26 * (1 - 0.4 * t), { sides: 6, v: (t) => 0.3 * (1 - t) }); g.box(w, 0.2, 0.2, { p: [0, -1.5, -0.5], v: 0.34, dye: 'brass' }); if (i % 3 === 0) g.box(0.28, 0.5, 0.1, { p: [w * 0.32, -2.4, -0.5], c: [ACCENT.fire.deep, ACCENT.fire.core], ink: 0.4 });
    });
  }
}
const lampPost = (g, x, z, h = 2.6) => { g.at([x, 0, z], [0, FRONT, 0], (g) => { g.cyl(0.26, 0.38, 0.14, 8, { p: [0, 0.07, 0], v: [0.1, 0.3], dye: 'iron' }); g.cyl(0.05, 0.07, h, 6, { p: [0, h / 2, 0], v: 0.3, dye: 'iron' }); g.cyl(0.2, 0.12, 0.12, 8, { p: [0, h, 0], v: 0.55, dye: 'brass' }); g.sph(0.17, 8, 6, { p: [0, h + 0.22, 0], c: [ACCENT.fire.mid, ACCENT.fire.hot] }); g.cone(0.22, 0.2, 8, { p: [0, h + 0.46, 0], v: 0.5, dye: 'brass' }); }); };

// ================================================================== the Arena Control Room
const TURN = -0.045;                                                                     // so that the arch stands exactly where the way to the next room begins
function controlRoom(g) {
  // the window. What lies behind it is far below: the pit, lit, and the stands round it
  around(g, 13.6, 0, (g) => { g.at([0, 4.0, -0.6], [0.72, 0, 0], (g) => {
    g.cyl(5.6, 5.6, 0.1, 40, { v: 0.0, dye: 'ink' }); for (const [r, v, dye, y] of [[5.5, 0.16, 'stand', 0.06], [4.7, 0.3, 'stand', 0.1], [4.0, 0.2, 'stand', 0.14], [3.3, 0.6, 'brass', 0.18], [3.15, 0.66, 'sand', 0.22]]) g.cyl(r, r, 0.08, 40, { p: [0, y, 0], v, dye });
    for (let k = 0; k < 90; k++) { const a = k * 2.4, r = 3.6 + ((k * 7) % 18) / 10; g.box(0.09, 0.06, 0.09, { p: [Math.sin(a) * r, 0.24, Math.cos(a) * r], v: [0.4, 0.7, 0.9][k % 3], dye: ['crimson', 'chalk', 'saffron'][k % 3], ink: 0 }); }
    for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2; g.cyl(0.14, 0.2, 0.3, 8, { p: [Math.sin(a) * 2.3, 0.36, Math.cos(a) * 2.3], v: 0.3, dye: 'spire' }); g.sph(0.16, 7, 6, { p: [Math.sin(a) * 2.3, 0.62, Math.cos(a) * 2.3], c: [ACCENT.fire.mid, ACCENT.fire.hot] }); }
    g.torus(5.7, 0.2, 6, 40, { r: [HALF, 0, 0], v: 0.2, dye: 'spire' }); for (let i = 0; i < 9; i++) { const a = PI + (i - 4) * 0.36; g.cone(0.3, 1.5, 6, { p: [Math.sin(a) * 6.1, 0.7, Math.cos(a) * 6.1], v: [0.1, 0.3], dye: 'spire' }); }
  }, 0.74); });
  for (let i = -3; i <= 3; i++) around(g, 12.3, i * 0.415 + TURN, (g) => {
    if (i === 2) {                                      // an arch, and the light of the Projection Room behind it
      g.box(5.2, 3.8, 0.7, { p: [0, 7.1, -0.6], v: [0.1, 0.22] }); for (const s of [-1, 1]) { g.box(0.6, 6, 0.7, { p: [s * 2.35, 3, -0.6], v: [0.08, 0.2] }); g.sweep([[s * 2.0, 0, 0], [s * 2.2, 2.0, 0], [s * 1.9, 3.6, 0], [s * 0.9, 4.9, 0], [0, 5.4, 0]], 0.2, { sides: 7, v: 0.64, dye: 'brass' }); }
      lens(g, 0.62, { p: [0, 5.5, 0.2], studs: true }); return;
    }
    const win = Math.abs(i) < 2;
    if (win) { g.box(5.2, 1.4, 0.8, { p: [0, 0.7, -0.3], v: [0.12, 0.28] }); g.box(5.2, 0.2, 1.0, { p: [0, 1.44, -0.25], v: 0.62, dye: 'brass' }); g.box(5.2, 1.2, 0.8, { p: [0, 8.2, -0.3], v: [0.12, 0.28] }); g.box(5.2, 0.18, 0.9, { p: [0, 7.6, -0.25], v: 0.6, dye: 'brass' }); }
    else {
      g.box(5.2, 9, 0.7, { p: [0, 4.5, -0.6], v: [0.08, 0.22] }); g.box(5.2, 0.16, 0.3, { p: [0, 1.6, -0.15], v: 0.6, dye: 'brass' });
      for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) { const on = (r * 2 + c + i + 9) % 4, x = -1.15 + c * 2.3, y = 2.75 + r * 1.85; g.box(2.0, 1.5, 0.3, { p: [x, y, -0.15], v: 0.3, dye: 'iron' }); g.box(1.76, 1.26, 0.32, { p: [x, y, -0.13], c: on === 0 ? [0x0c1420, 0x1c2c40] : [0x14304c, [0x6cb4d4, 0xe8a860, 0xc85c4c][on - 1]] }); if (on) { g.sph(0.17, 6, 5, { p: [x + 0.3, y + 0.11, 0.05], s: [1, 1, 0.2], c: 0x0a0c18 }); g.box(0.3, 0.44, 0.04, { p: [x + 0.3, y - 0.23, 0.05], c: 0x0a0c18 }); g.box(0.7, 0.05, 0.04, { p: [x - 0.35, y - 0.05, 0.05], r: [0, 0, 0.5], c: 0xf4f8ff }); } }
    }
    for (const s of [-1, 1]) { if (win && s * i <= 0) continue; g.cyl(0.24, 0.32, 9, 8, { p: [s * 2.58, 4.5, 0.1], v: [0.1, 0.32] }); for (const y of [0.4, 2.0, 7.6]) g.cyl(0.36, 0.36, 0.18, 8, { p: [s * 2.58, y, 0.1], v: 0.64, dye: 'brass' }); }
  });
  // the desk: a horseshoe of levers, one for each thing that can come up out of the sand
  for (let i = -4; i <= 2; i++) around(g, 7.6, i * 0.2, (g) => {
    g.box(1.62, 1.0, 1.0, { p: [0, 0.5, 0], v: [0.14, 0.34], dye: 'wood' });
    g.at([0, 1.1, 0], [0.42, 0, 0], (g) => { g.box(1.62, 0.12, 1.15, { v: 0.4, dye: 'iron' }); for (let k = 0; k < 5; k++) { const x = -0.62 + k * 0.31, up = (k * 3 + i * 5 + 30) % 4 ? 0.5 : -0.5; g.box(0.09, 0.06, 0.5, { p: [x, 0.07, 0.06], v: 0.06, ink: 0 }); g.seg([x, 0.06, 0.06], [x, 0.52, 0.06 + up * 0.5], 0.035, 0.03, 6, { v: 0.74, dye: 'brass' }); g.sph(0.085, 8, 6, { p: [x, 0.55, 0.06 + up * 0.52], v: 0.5, dye: k % 2 ? 'crimson' : 'bone' }); g.sph(0.045, 6, 5, { p: [x, 0.08, -0.4], c: up > 0 ? 0x7cf0c0 : 0xff5a4c, ink: 0 }); } });
    g.box(1.66, 0.1, 0.12, { p: [0, 1.0, 0.52], v: 0.66, dye: 'brass' });
  });
  // the chart: the pit from above, with a light in it for whoever is still alive
  g.at([0, 0, 0], [0, FRONT, 0], (g) => {
    g.cyl(2.1, 1.5, 0.9, 24, { p: [0, 0.45, 0], v: [0.14, 0.4], dye: 'wood' }); g.torus(2.1, 0.13, 6, 32, { p: [0, 0.94, 0], r: [HALF, 0, 0], v: 0.7, dye: 'brass' }); g.cyl(2.0, 2.0, 0.06, 32, { p: [0, 0.94, 0], c: 0x10284c }); for (const r of [1.8, 1.2, 0.6]) g.torus(r, 0.025, 4, 32, { p: [0, 0.98, 0], r: [HALF, 0, 0], c: GAZE.core, ink: 0 });
    for (let i = 0; i < 4; i++) { const a = PI / 4 + i * HALF; g.cone(0.1, 0.3, 6, { p: [Math.sin(a) * 1.35, 1.12, Math.cos(a) * 1.35], c: [ACCENT.fire.mid, ACCENT.fire.hot] }); } for (const [x, z, c] of [[0.2, 0.3, 0x50f0dc], [-0.6, -0.3, 0xff5a4c], [0.5, -0.7, 0xff5a4c], [-0.2, -0.9, 0xff5a4c], [-0.9, 0.5, 0xff5a4c]]) { g.cyl(0.06, 0.09, 0.34, 6, { p: [x, 1.12, z], c }); g.sph(0.09, 7, 5, { p: [x, 1.36, z], c }); }
  });
  for (const [r, u] of [[8.8, -0.6], [-6.4, -5.6]]) lampPost(g, ...P(r, u)); nearSide(g, 11.6);
}
// ---- and the way from one room to the other
function archway(g) {
  g.box(0.7, 7, 7.8, { p: [-2.35, 3.5, 0], v: [0.22, 0.06] }); g.box(0.9, 0.18, 7.8, { p: [-2.25, 1.5, 0], v: 0.6, dye: 'brass' }); for (const z of [-2.4, 0, 2.4]) g.at([-1.96, 3.2, z], [0, HALF, 0], (g) => lens(g, 0.74, { studs: true, lit: z ? [0x1c3c6c, 0x86c8d8] : [0x2a5a88, 0xc8f0f4] })); for (const z of [-3.7, -1.2, 1.2, 3.7]) g.cyl(0.2, 0.26, 6.6, 8, { p: [-1.9, 3.3, z], v: [0.2, 0.06] });
  g.box(0.5, 0.62, 7.4, { p: [2.25, 0.2, 0], v: [0.14, 0.34] }); g.box(0.62, 0.12, 7.4, { p: [2.25, 0.56, 0], v: 0.62, dye: 'brass' }); g.box(0.3, 7, 7.4, { p: [2.3, -3.4, 0], v: [0, 0.12] });
}

// ================================================================== the Arena Projection Room
function projectionRoom(g) {
  // the wall: seven bays between pilasters of porcelain, a lens as tall as a man in each, drawers of smaller ones under it
  for (let i = -3; i <= 3; i++) around(g, 12.3, i * 0.415, (g) => {
    g.box(5.2, 9, 0.7, { p: [0, 4.5, -0.5], v: [0.1, 0.24], dye: 'abyss' });
    g.box(5.2, 0.5, 1.0, { p: [0, 0.25, -0.2], v: 0.3, dye: 'porcelain' }); g.box(5.2, 0.16, 0.9, { p: [0, 2.35, -0.1], v: 0.5, dye: 'brass' }); g.box(5.2, 0.5, 1.1, { p: [0, 7.9, -0.2], v: [0.4, 0.66], dye: 'porcelain' }); g.box(5.2, 0.12, 1.2, { p: [0, 7.6, -0.2], v: 0.62, dye: 'brass' });
    for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) { const on = (i * 7 + r * 5 + c * 3 + 40) % 4; g.box(0.62, 0.5, 0.2, { p: [-1.85 + c * 0.74, 0.78 + r * 0.56, 0.05], v: 0.36, dye: 'wood' }); g.sph(0.17, 8, 6, { p: [-1.85 + c * 0.74, 0.78 + r * 0.56, 0.17], s: [1, 1, 0.3], c: on ? [GLASS.deep, on > 2 ? GLASS.core : GLASS.mid] : [0x1a2050, 0x3c4c84] }); }
    if (i % 2 === 0) { g.torus(1.95, 0.24, 8, 28, { p: [0, 4.95, 0.05], v: [0.3, 0.66], dye: 'brass' }); lens(g, 1.72, { p: [0, 4.95, 0.05], thick: 0.16, lit: i ? [0x1c3c6c, 0x86c8d8] : [0x2a5a88, 0xc8f0f4], studs: true }); for (const a of [0.7, 2.44, 3.84, 5.58]) g.beam([Math.cos(a) * 2.1, 4.95 + Math.sin(a) * 2.1, 0], [Math.cos(a) * 2.9, 4.95 + Math.sin(a) * 2.6, -0.1], 0.18, 0.18, { v: 0.5, dye: 'brass' }); }
    else for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { const q = 0.44 + 0.1 * ((r + c) % 3); lens(g, q, { p: [-1.45 + c * 1.45, 3.25 + r * 1.5, 0.05], lit: (r * 3 + c + i) % 4 === 0 ? [0x5a86a0, 0xe6ffff] : [0x1c2c60, 0x5e9cb8] }); }
    for (const s of [-1, 1]) { g.cyl(0.3, 0.36, 7.4, 10, { p: [s * 2.55, 4, 0.25], v: [0.5, 0.86], dye: 'porcelain' }); g.cyl(0.46, 0.34, 0.34, 10, { p: [s * 2.55, 7.4, 0.25], v: 0.62, dye: 'brass' }); g.cyl(0.4, 0.5, 0.4, 10, { p: [s * 2.55, 0.5, 0.25], v: 0.6, dye: 'brass' }); g.torus(0.37, 0.05, 5, 12, { p: [s * 2.55, 2.4, 0.25], r: [HALF, 0, 0], v: 0.66, dye: 'brass' }); }
  });
  // the great glass: a barrel as thick as a cart, let down out of the dark on chains
  const A = P(10.4, 8.2), B = P(7.0, 5.0), a = [A[0], 11.5, A[1]], b = [B[0], 6.6, B[1]], L = (t) => a.map((q, i) => q + (b[i] - q) * t);
  g.seg(L(0), L(0.62), 1.15, 1.0, 16, { v: [0.24, 0.4], dye: 'abyss' }); g.seg(L(0.6), L(0.9), 0.84, 0.76, 16, { v: 0.62, dye: 'porcelain' }); for (const t of [0.05, 0.3, 0.6, 0.88]) g.seg(L(t), L(t + 0.035), t < 0.6 ? 1.24 : 0.98, t < 0.6 ? 1.24 : 0.98, 16, { v: 0.62, dye: 'brass' });
  g.seg(L(0.92), L(0.95), 0.72, 0.72, 16, { c: [0xe8ffff, 0xffffff] }); for (const t of [0.12, 0.7]) g.seg(L(t), [L(t)[0], 14, L(t)[2]], 0.06, 0.06, 5, { v: 0.4, dye: 'iron' });
  { const [x, z] = P(-7.0, 6.0); g.at([x, 0, z], [0, FRONT + 0.6, 0], (g) => { g.box(3.2, 1.0, 1.9, { p: [0, 0.5, 0], v: [0.4, 0.7], dye: 'porcelain' }); g.box(2.8, 0.1, 1.5, { p: [0, 1.0, 0], c: [GLASS.deep, GLASS.mid] }); g.cyl(1.25, 1.25, 0.46, 22, { p: [0, 1.75, 0], r: [HALF, 0, 0], v: 0.5, dye: 'stone' }); g.cyl(0.4, 0.4, 0.62, 12, { p: [0, 1.75, 0], r: [HALF, 0, 0], v: 0.6, dye: 'brass' }); for (const s of [-1, 1]) g.beam([s * 0.1, 1.75, s * 0.75], [s * 0.7, 0.9, s * 0.8], 0.2, 0.2, { v: 0.5, dye: 'brass' }); lens(g, 0.62, { p: [1.5, 1.45, 0.4], r: [0, 0.6, 0.3] }); }); }
  // the prism, that the light falls on
  g.at([PRISM[0] - 146, 0, PRISM[1] - 194], [0, FRONT + 0.2, 0], (g) => { g.cyl(0.34, 0.6, 0.5, 8, { p: [0, 0.25, 0], v: 0.5, dye: 'brass' }); g.cyl(0.1, 0.14, 1.2, 8, { p: [0, 1.0, 0], v: 0.6, dye: 'brass' }); g.cyl(0.5, 0.3, 0.2, 8, { p: [0, 1.65, 0], v: 0.66, dye: 'brass' }); g.cyl(0.62, 0.62, 1.7, 3, { p: [0, 2.15, 0], r: [0, 0, HALF], c: [0x7cc4d4, 0xf4ffff] }); });
  nearSide(g, 11.4, [[1.25 * PI - 0.2, 1.25 * PI + 0.2]], 'porcelain');
}
// one of the three mirrors, on wheels; the glass turns by itself (game/projectionist.js)
function makeMirror(x, y, z, t, stuff) {
  const f = new Geo({ dye: 'brass', gloss: 0.7 }), m = new Geo({ dye: 'brass', gloss: 0.7 });
  for (const s of [-1, 1]) { f.beam([s * 1.0, 0.2, 0.55], [s * 0.98, 2.2, 0], 0.13, 0.13, { v: 0.5 }); f.beam([s * 1.0, 0.2, -0.55], [s * 0.98, 2.2, 0], 0.13, 0.13, { v: 0.4 }); for (const q of [-0.55, 0.55]) f.cyl(0.2, 0.2, 0.1, 10, { p: [s * 1.0, 0.2, q], r: [0, 0, HALF], v: 0.3, dye: 'iron' }); }
  m.sph(1, 20, 14, { s: [0.86, 1.62, 0.07], c: [0x24386c, 0xd4f4f8] }); m.torus(1, 0.1, 6, 26, { s: [0.92, 1.68, 1.2], v: 0.64 }); m.box(0.13, 1.7, 0.05, { p: [-0.26, 0.24, 0.08], r: [0, 0, -0.35], c: 0xffffff }); m.octa(0.24, { p: [0, 1.86, 0], v: 0.8 }); m.box(0.13, 1.7, 0.05, { p: [0.26, 0.24, -0.08], r: [0, 0, 0.35], c: 0xffffff });
  const root = new THREE.Group(), a = f.mesh(stuff), b = m.mesh(stuff); b.position.y = 2.25; b.rotation.order = 'YXZ'; b.rotation.x = -0.12; root.add(a, b); root.position.set(x, y, z); root.rotation.y = FRONT + t;
  const glow = glowSprite(4.4, 0, GAZE.core); glow.position.set(x + 0.4, y + 2.4, z + 0.4);
  return { x, y, z, root, glow, turn: 0, shut: 0, spin(k) { b.rotation.y = k; } };
}

// ================================================================== the door between them: eight blades of glass in a ring of brass, that turn away
export function makeShutter(x, y, z, half, stuff) {
  const R = half + 0.1, H = 1.7, ring = new Geo({ dye: 'brass', gloss: 0.6 }), root = new THREE.Group(), blades = [];
  ring.torus(R, 0.2, 8, 34, { p: [0, H, 0], v: [0.3, 0.7] }); ring.torus(R - 0.2, 0.07, 6, 34, { p: [0, H, 0.16], v: 0.5, dye: 'spire' }); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; ring.box(0.16, 0.16, 0.34, { p: [Math.cos(a) * (R + 0.12), H + Math.sin(a) * (R + 0.12), 0.06], r: [0, 0, a], v: 0.74 }); }
  root.add(ring.mesh(stuff));
  const g = new Geo({ dye: 'brass', gloss: 0.6 }), s = new THREE.Shape(); s.moveTo(0, 0.06); s.quadraticCurveTo(R * 0.5, 0.62, R - 0.05, 0.86); s.lineTo(R - 0.05, -0.2); s.quadraticCurveTo(R * 0.5, -0.32, 0, -0.06); s.closePath(); g.extrude(s, 0.05, { c: [0x24507c, 0x9cdcec] }); g.sweep([[0, 0.06, 0.04], [R * 0.5, 0.45, 0.04], [R - 0.05, 0.86, 0.04]], 0.04, { sides: 5, v: 0.7 }); const geo = g.build();
  for (let i = 0; i < 8; i++) { const q = new THREE.Group(), m = new THREE.Mesh(geo, stuff), a = (i / 8) * TAU; q.position.set(Math.cos(a) * (R - 0.05), H + Math.sin(a) * (R - 0.05), (i % 2) * 0.05); m.position.x = -(R - 0.05); q.rotation.z = a; const p = new THREE.Group(); p.add(m); q.add(p); root.add(q); blades.push(p); }
  root.position.set(x, y, z);
  const o = { root, x, y, z, k: 0, set(k) { this.k = k; const e = smooth(k); for (const p of blades) { p.rotation.z = -1.55 * e; p.scale.set(1 - 0.55 * e, 1, 1); } } }; o.set(0); return o;
}

// ================================================================== the lift
// A cage of brass and black iron with the ribs of the Imperium over its door, on four chains. up: how long they are
export function makeHoist(x, y, z, yaw, stuff, up = 13) {
  const g = new Geo({ dye: 'brass', gloss: 0.7 });
  g.cyl(1.9, 2.1, 0.12, 8, { p: [0, 0.02, 0], v: [0.2, 0.44], dye: 'iron' }); g.torus(1.8, 0.08, 5, 24, { p: [0, 0.1, 0], r: [HALF, 0, 0], v: 0.72 }); g.cyl(1.5, 1.5, 0.05, 24, { p: [0, 0.07, 0], v: 0.3, dye: 'spire' }); g.extrude(lensShape(2.2, 1.0), 0.02, { p: [0, 0.1, 0], r: [-HALF, 0, FRONT], v: 0.5, ink: 0 }, 'blN');
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) * TAU / 8, X = Math.sin(a) * 1.72, Z = Math.cos(a) * 1.72; if (i === 0 || i === 7) { g.sph(0.14, 7, 5, { p: [X, 3.98, Z], v: 0.8 }); continue; } g.cyl(0.09, 0.11, 3.9, 7, { p: [X, 2.0, Z], v: [0.3, 0.7] }); g.sph(0.14, 7, 5, { p: [X, 3.98, Z], v: 0.8 }); for (const h of [0.75, 1.35]) { const b = (i + 1.5) * TAU / 8; if (i < 6) g.seg([X, h, Z], [Math.sin(b) * 1.72, h, Math.cos(b) * 1.72], 0.045, 0.045, 5, { v: 0.6 }); } }
  g.torus(1.74, 0.12, 6, 24, { p: [0, 3.92, 0], r: [HALF, 0, 0], v: 0.66 }); g.shell((u, a) => { const q = 1.72 * Math.cos(u * HALF) + 0.12; return [Math.sin(a) * q, 3.95 + 1.15 * Math.sin(u * HALF), Math.cos(a) * q]; }, [0, 0.25, 0.5, 0.75, 1], 16, { v: [0.16, 0.44], dye: 'spire' }); g.sph(0.3, 9, 7, { p: [0, 5.2, 0], v: 0.76 });
  for (const s of [-1, 1]) g.sweep([[s * 1.5, 0.1, 1.2], [s * 1.35, 1.9, 1.6], [s * 1.0, 3.1, 1.85], [s * 0.4, 4.0, 1.95], [0, 4.5, 1.9]], 0.1, { sides: 6, v: 0.76 }); g.octa(0.2, { p: [0, 3.9, 2.0], c: [GAZE.mid, GAZE.hot] });
  for (let i = 0; i < 4; i++) { const a = (i + 0.5) * TAU / 4; g.seg([Math.sin(a) * 1.3, 4.6, Math.cos(a) * 1.3], [Math.sin(a) * 0.9, up, Math.cos(a) * 0.9], 0.07, 0.07, 5, { v: (t) => 0.4 * (1 - t), dye: 'iron' }); }
  const root = new THREE.Group(), m = g.mesh(stuff); m.userData.lift = true; root.add(m); root.position.set(x, y, z); root.rotation.y = yaw; const lamp = glowSprite(4.6, 0.26, 0xcfe0ff); lamp.position.set(x + 0.4, y + 3, z + 0.4);
  return { x, y, z, root, lamp, h: 0, set(h) { this.h = h; root.position.y = y + h; lamp.position.y = y + 3 + h; } };
}
export const HOIST_R = 1.7;

// ================================================================== putting it up
// B: what there is of the Gyre (gyre.js); what is built here goes into B.spire. walls: the walls of every place there is below, for the way up past them
export function makeSpire(B, stuff, walls) {
  const G = B.rooms, glow = (x, y, z, r, power, color) => B.glows.push({ x, y, z, r, power, color }), halo = (x, y, z, s, k, color, add = true) => { const q = glowSprite(s, k, color, add); q.position.set(x, y, z); G.add(q); return q; }, room = (F, fn, o) => { const g = new Geo({ dye: 'spire', gloss: 0.4, ...o }); g.at([F.D ? F.D[0] : (F.R[0] + F.R[1]) / 2, F.y, F.D ? F.D[1] : (F.R[2] + F.R[3]) / 2], null, fn); const m = g.mesh(stuff); G.add(m); return m; };
  const at = (F, r, u) => { const [x, z] = P(r, u); return [F.D[0] + x, F.D[1] + z]; }, put = (F, r, u, y, s, k, c, add) => { const [x, z] = at(F, r, u); return halo(x, F.y + y, z, s, k, c, add); }, lamp = (F, r, u, y, R, p, c) => { const [x, z] = at(F, r, u); glow(x, F.y + y, z, R, p, c); };
  const C = byId.control, L = byId.projection;
  room(C, controlRoom); room(byId.archway, archway); room(L, projectionRoom);
  put(C, 0, 18, 2.6, 26, 0.5, 0xc0603c, false); put(C, 0, 12, 3.6, 12, 0.3, 0xffc888); put(C, 0, 0, 1.4, 5, 0.34, GAZE.mid); lamp(C, 0, 9.8, 3.2, 11, 1.3, 0xffc890); lamp(C, 0, 0, 1.6, 6, 1.1, GAZE.core); for (const [r, u] of [[8.8, -0.6], [-6.4, -5.6]]) { put(C, r, u, 2.8, 2.6, 0.42, ACCENT.fire.mid); lamp(C, r, u, 2.6, 7, 1.1, ACCENT.fire.light); }
  { const [x, z] = [146, 211]; halo(x + 0.4, 62, z + 0.4, 5, 0.4, 0x9cdcec); glow(146, 62.4, 208.9, 7, 0.9, 0xa8d8e8); }
  for (const i of [-2, 0, 2]) put(L, 11.6 * Math.sin(i * 0.415), 11.6 * Math.cos(i * 0.415), 4.95, i ? 5 : 6.5, i ? 0.22 : 0.4, 0x9cdcec); lamp(L, 0, 10.6, 5, 12, 1.0, 0xa8d8e8);
  put(L, 5.3, -1, 2.2, 4.4, 0.6, 0xd8f0ff); glow(PRISM[0], L.y + 2.4, PRISM[1], 9, 1.2, 0xcfe8ff);
  const S = B.top = { mirrors: MIRRORS.map(([x, z, t]) => makeMirror(x, L.y, z, t, stuff)), fan: [], flames: [], t: 0 }; for (const m of S.mirrors) G.add(m.root, m.glow);
  // the light: down the barrel, on to the prism, and out of it in as many colours as there are. A band is always turned to the viewer, so it is laid once a frame (light())
  S.shaft = new Ray(0xdcecff); S.fan = RAINBOW.map((c) => new Ray(c)); for (const q of [S.shaft, ...S.fan]) G.add(q.mesh); const [bx, bz] = at(L, 7, 5), pr = [PRISM[0], L.y + 2.1, PRISM[1]];
  const ends = RAINBOW.map((c, i) => { const [x, z] = at(L, 1.5 + i * 1.12, -8.6 + i * 0.3 + Math.abs(i - 2) * 0.12); return [x, L.y + 0.05, z]; });
  S.light = (p) => { if (Math.hypot(p.x - L.D[0], p.z - L.D[1]) > 34) return; const k = S.dark ? 0.12 : 1; S.shaft.set([bx, L.y + 6.4, bz], [PRISM[0], L.y + 2.2, PRISM[1]], 1.1, 0.8, 0.42 * k, 0.62 * k); if (!S.led) S.fan.forEach((q, i) => q.set(pr, ends[i], 0.16, 1.05, 0.4 * k, 0.36 * k)); };
  // the lift, at either end and between them
  const F = byId.shaft, [cx, cz] = at(C, -7.0, 2.6); S.below = makeHoist(F.D[0], F.y, F.D[1], FRONT, stuff, 26); S.above = makeHoist(cx, C.y, cz, FRONT + 0.75, stuff, 14); B.group.add(S.below.root, S.below.lamp); G.add(S.above.root, S.above.lamp);
  glow(F.D[0] + 1, F.y + 4, F.D[1] + 1, 9, 1.4, 0xbfdcff); glow(cx + 1, C.y + 3, cz + 1, 7, 1, 0xbfd4ff);
  // ---- the way up: past the walls of every place there was, from the lowest to the highest, and out under the sky
  const W = S.ascent = { x: 100, y: 110, z: 300, step: 9, order: [7, 4, 3, 6, 2, 5, 1, 0] }, up = new THREE.Group(), top = W.order.length * W.step; W.top = top;
  W.order.forEach((area, i) => { for (const [x, z, yaw] of [[0, -4.6, 0], [-4.6, 0, HALF]]) { const m = walls(area, i); m.position.set(W.x + x, W.y + i * W.step, W.z + z); m.rotation.y = yaw; up.add(m); } });
  { const g = new Geo({ dye: 'spire', gloss: 0.4 }); for (let i = 0; i <= W.order.length; i++) { const y = W.y + i * W.step - 0.2; for (const [x, z, yaw] of [[0, -4.3, 0], [-4.3, 0, HALF]]) g.at([W.x + x, y, W.z + z], [0, yaw, 0], (g) => { g.box(5.6, 0.9, 1.2, { v: [0.12, 0.3] }); g.box(5.6, 0.14, 1.34, { p: [0, 0.48, 0], v: 0.64, dye: 'brass' }); g.box(5.6, 0.14, 1.34, { p: [0, -0.48, 0], v: 0.4, dye: 'brass' }); }); } for (const [x, z] of [[-2.7, -2.7], [2.9, -3.6], [-3.6, 2.9]]) { g.cyl(0.42, 0.42, top + 26, 9, { p: [W.x + x, W.y + (top - 26) / 2, W.z + z], v: 0.2 }); for (let y = -10; y < top; y += 3) g.cyl(0.52, 0.52, 0.24, 9, { p: [W.x + x, W.y + y, W.z + z], v: 0.6, dye: 'brass' }); } up.add(g.mesh(stuff)); }
  S.cage = makeHoist(W.x, W.y, W.z, FRONT, stuff, 13); up.add(S.cage.root, S.cage.lamp); up.visible = false; B.spire.add(up); S.way = up;
  W.light = { x: W.x + 3, y: W.y, z: W.z + 3, r: 12, power: 1.3, color: 0xbfdcff }; B.glows.push(W.light);
  return S;
}
export const ease = (k) => smooth(clamp01(k)), mix = lerp;
