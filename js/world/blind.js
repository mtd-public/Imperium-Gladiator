// The Blind: the common hall under the arena, and the one place in the Imperium that the Eye cannot see. Those who have
// won their ten rounds rest here between matches (game/rest.js).
//
// It hangs in the dark over deep water, on several levels: a great stair down from the pit, a round floor about the Well,
// a terrace with a forge and the way out, a gallery, a ring to spar in, and a low hall with a long table; and the ways
// between them close into loops. It stands where the pit stands, and takes its place in the scene while somebody is in it.
//
// World axes: +x runs down-right on the screen, +z down-left. So walls stand only at the -x and -z sides of a floor.

import { THREE, Geo, MAT, gfx, glowSprite, archShape, archFrameShape, dyeId, toned, faded } from '../core/gfx.js';
import { ACCENT } from '../config.js';
import { clamp01, lerp, makeRng, TAU, damp } from '../core/util.js';
import { painted, lensShape } from './arena.js';
import { Pens } from './floortex.js';
import { waterMaterial as water } from './waters.js';
import { standingFire, Lights } from '../core/sprites.js';
import { makeHoist } from './gyrethings.js';
import { weaponModel } from '../items/models.js';
import { WEAPONS, epicOf, modelOf } from '../items/weapons.js';

const PI = Math.PI, HALF = PI / 2;

// ================================================================== the ground
// Floors: a disc [x, z, r] or a rect [x0, x1, z0, z1], at the height y. `at`: where it is painted on the canvas (metres).
export const FLOORS = {
  basin:   { disc: [0, 0, 12.5], y: 0, at: [12.8, 12.8] },
  ring:    { disc: [25.2, 0, 8.8], y: -2.7, at: [34.6, 9.1] },
  terrace: { rect: [-15.7, 27, -25, -17], y: 2.4, at: [0.3, 26] },
  low:     { rect: [-14, 11, 16.6, 29], y: -2.7, at: [0.3, 34.5] },
  gallery: { rect: [-23, -18.5, -25, -10.6], y: 4.2, at: [26, 34.5] },
  landing: { rect: [-23, -18.5, -10.6, 3.5], y: 4.2, at: [31, 34.5] },
  gate:    { rect: [-36.5, -29.5, -4.6, 4.6], y: 8.4, at: [36, 34.5] },
};
const SHEET = 49.4;                      // metres along a side of the canvas
// Stairs: from a to b along an axis, w0..w1 across it, between the heights ya and yb.
const STAIRS = [
  { x: 1, a: -12, b: -18.5, w: [-3.5, 3.5], ya: 0, yb: 4.2 },
  { x: 1, a: -23, b: -29.5, w: [-3.5, 3.5], ya: 4.2, yb: 8.4 },
  { x: 1, a: -18.5, b: -15.7, w: [-24.4, -19.6], ya: 4.2, yb: 2.4 },
  { x: 0, a: -17, b: -12.1, w: [-3, 3], ya: 2.4, yb: 0 },
  { x: 1, a: 12.1, b: 16.8, w: [-2.6, 2.6], ya: 0, yb: -2.7 },
  { x: 0, a: 12.1, b: 16.6, w: [-3, 3], ya: 0, yb: -2.7 },
  { x: 0, a: -17, b: -8.5, w: [22.9, 27], ya: 2.4, yb: -2.7 },
];
const BRIDGE = { a: [20.0, 6.6], b: [9.4, 18.2], w: 1.15, y: -2.7 };
export const WELL = { x: 0, z: 0, r: 3.9 };
export const FORGE = { x: -8, z: -24 };
export const HOIST = { x: 13.35, y: -2.7, z: 21.5 };        // the way down into the Gyre, off the edge by the long table
export const ARMS_AT = { x: -14.2, y: 2.4, z: -23.7 };          // where the epic weapons hang that were brought up from there
export const WAYOUT = { x: 19.5, z: -25.1, y: 2.4, r: 4.1 };
export const GATE = { x: -36.4, z: 0, y: 8.4 };
const GRATES = [[11.0, 1.9], [1.9, 11.0]];                              // the two hatches of the pit, seen from below

const inRect = (R, x, z) => x >= R[0] && x <= R[1] && z >= R[2] && z <= R[3];
// how high the ground is, or -Infinity where there is none
export function groundAt(x, z) {
  let h = -Infinity;
  for (const k in FLOORS) { const F = FLOORS[k]; if (F.y > h && (F.disc ? Math.hypot(x - F.disc[0], z - F.disc[1]) <= F.disc[2] : inRect(F.rect, x, z))) h = F.y; }
  for (const S of STAIRS) {
    const u = S.x ? x : z, w = S.x ? z : x, k = (u - S.a) / (S.b - S.a);
    if (k >= 0 && k <= 1 && w >= S.w[0] && w <= S.w[1]) h = Math.max(h, lerp(S.ya, S.yb, k));
  }
  if (BRIDGE.y > h) {
    const { a, b, w } = BRIDGE, dx = b[0] - a[0], dz = b[1] - a[1], t = clamp01(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz));
    if (Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) <= w) h = BRIDGE.y;
  }
  return h;
}

// What stands in the way: circles c: [x, z, r], somebody c: { x, z } with r, and boxes b: [x0, x1, z0, z1]. y: only for whoever is about that high.
const SOLID = [];
export const block = (o) => { SOLID.push(o); return o; };
function solidAt(x, z, y, r) {
  let deep = 0;
  for (const s of SOLID) {
    if (Math.abs(y - s.y) > 1.6) continue;
    let d;
    if (s.c) d = s.c.length ? s.c[2] + r - Math.hypot(x - s.c[0], z - s.c[1]) : s.r + r - Math.hypot(x - s.c.x, z - s.c.z);          // somebody may be on their feet, and moving
    else { const B = s.b, dx = Math.max(B[0] - x, 0, x - B[1]), dz = Math.max(B[2] - z, 0, z - B[3]), o = Math.hypot(dx, dz); d = o > 0 ? r - o : r + Math.min(x - B[0], B[1] - x, z - B[2], B[3] - z); }
    if (d > deep) deep = d;
  }
  return deep;
}
const STEP = 0.45, RING = Array.from({ length: 8 }, (_, i) => [Math.cos((i / 8) * TAU), Math.sin((i / 8) * TAU)]);
// Whether somebody of radius r who is at the height y can stand at (x, z). A drop stops whoever walks; whoever jumps may go
// down to a lower floor, but never out over the water.
function fits(x, z, y, r, air) {
  const h = groundAt(x, z);
  if (h === -Infinity || h > y + STEP || (!air && h < y - 0.6)) return false;
  for (const [c, s] of RING) { const q = groundAt(x + c * r, z + s * r); if (q > y + STEP + 0.3) return false; if (!air && q < y - 0.95) return false; if (air && q === -Infinity && groundAt(x + c * r * 0.3, z + s * r * 0.3) === -Infinity) return false; }
  return true;
}
// Move e by (dx, dz), sliding along whatever is in the way.
export function walk(e, dx, dz, air = false) {
  const l = Math.hypot(dx, dz);
  if (l < 1e-6) return;
  const from = solidAt(e.x, e.z, e.y, e.r), r = fits(e.x, e.z, e.y, 0.36, air) ? 0.36 : 0.02, a0 = Math.atan2(dz, dx);
  for (const da of [0, 0.35, -0.35, 0.75, -0.75, 1.15, -1.15, 1.45, -1.45]) {
    const k = l * Math.cos(da), x = e.x + Math.cos(a0 + da) * k, z = e.z + Math.sin(a0 + da) * k;
    if (solidAt(x, z, e.y, e.r) > from + 1e-4 || !fits(x, z, e.y, r, air)) continue;
    e.x = x; e.z = z; return;
  }
}

// ================================================================== what it is painted with
// Straight courses of cut stone, broken into blocks of different lengths.
export function slab(rng, x0, x1, z0, z1, j) {
  const w = () => rng.range(-0.03, 0.03), c = () => (rng.chance(0.3) ? rng.range(0.14, 0.4) : 0.06), [a, b, d, e] = [c(), c(), c(), c()], X0 = x0 + j, X1 = x1 - j, Z0 = z0 + j, Z1 = z1 - j, mx = (X0 + X1) / 2, mz = (Z0 + Z1) / 2;
  return [[X0 + a, Z0], [mx, Z0 + w()], [X1 - b, Z0], [X1, Z0 + b], [X1 + w(), mz], [X1, Z1 - d], [X1 - d, Z1], [mx, Z1 + w()], [X0 + e, Z1], [X0, Z1 - e], [X0 + w(), mz], [X0, Z0 + a]];
}
function courses(g, rng, [x0, x1, z0, z1], v, k = 1, along = 0) {
  const { stone, HUES, CUTS } = Pens, spots = [], L = along ? z1 - z0 : x1 - x0, W = along ? x1 - x0 : z1 - z0, n = Math.max(1, Math.round(W / 1.75));
  for (let i = 0; i < n; i++) {
    const w0 = (i / n) * W, w1 = ((i + 1) / n) * W;
    let u = 0;
    while (u < L - 0.05) {
      let l = rng.range(1.5, 3.1); if (L - u - l < 1.2) l = L - u;
      const P = along ? slab(rng, x0 + w0, x0 + w1, z0 + u, z0 + u + l, 0.07) : slab(rng, x0 + u, x0 + u + l, z0 + w0, z0 + w1, 0.07);
      stone(g, rng, P, v * rng.range(0.86, 1.16), HUES[rng.int(0, HUES.length - 1)], k, rng.chance(0.16) ? CUTS[rng.int(0, CUTS.length - 1)] : null);
      spots.push(along ? [x0 + w0, z0 + u] : [x0 + u, z0 + w0]); u += l;
    }
  }
  return spots;
}
// A carpet: a border, a field, and a few plain figures, as they weave them in the deep desert.
function rug(g, x, z, w, h, yaw, field, line, kind = 0) {
  const { g8, hued } = Pens;
  g.save(); g.translate(x, z); g.rotate(yaw);
  g.fillStyle = g8(0.03, 0.55); g.fillRect(-w / 2 + 0.1, -h / 2 + 0.06, w + 0.06, h + 0.06);
  g.fillStyle = hued(0.24, field, 1, 1.2); g.fillRect(-w / 2, -h / 2, w, h);
  g.fillStyle = hued(0.46, line, 1, 1.1); g.fillRect(-w / 2 + 0.12, -h / 2 + 0.12, w - 0.24, h - 0.24);
  g.fillStyle = hued(0.3, field, 1, 1.2); g.fillRect(-w / 2 + 0.24, -h / 2 + 0.24, w - 0.48, h - 0.48);
  g.fillStyle = hued(0.5, line, 1, 1.1);
  if (kind === 0) { const n = Math.floor((w - 0.8) / 0.9); for (let i = 0; i < n; i++) { const X = (i - (n - 1) / 2) * 0.9; g.beginPath(); g.moveTo(X, -h * 0.3); g.lineTo(X + 0.34, 0); g.lineTo(X, h * 0.3); g.lineTo(X - 0.34, 0); g.fill(); g.fillStyle = hued(0.2, field, 1, 1.2); g.beginPath(); g.moveTo(X, -h * 0.16); g.lineTo(X + 0.18, 0); g.lineTo(X, h * 0.16); g.lineTo(X - 0.18, 0); g.fill(); g.fillStyle = hued(0.5, line, 1, 1.1); } }
  else { for (let r = Math.min(w, h) * 0.4; r > 0.3; r -= 0.42) { g.lineWidth = 0.14; g.strokeStyle = hued(0.5, line, 1, 1.1); g.beginPath(); g.ellipse(0, 0, r * (w / h), r, 0, 0, TAU); g.stroke(); } }
  for (const s of [-1, 1]) for (let i = 0; i < h / 0.16; i++) { g.fillStyle = hued(0.42, line); g.fillRect(s * (w / 2 + 0.07) - 0.07, -h / 2 + i * 0.16 + 0.03, 0.14, 0.06); }       // the fringe
  // folds and wear
  for (const [a, b] of [[-0.2, 0.05], [0.24, -0.1]]) { g.fillStyle = g8(0, 0.13); g.beginPath(); g.ellipse(a * w, b * h, w * 0.16, h * 0.5, 0.5, 0, TAU); g.fill(); }
  g.restore();
}

function paintGround(size) {
  const { g8, hued, soft, cut, growth, pave, finish, DUNE, GOLD } = Pens, rng = makeRng(71);
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const g = cv.getContext('2d'); g.fillStyle = g8(0.09); g.fillRect(0, 0, size, size); g.scale(size / SHEET, size / SHEET); g.lineCap = g.lineJoin = 'round';
  const on = (name, fn) => {
    const F = FLOORS[name], [ax, az] = F.at, ox = F.disc ? ax - F.disc[0] : ax - F.rect[0], oz = F.disc ? az - F.disc[1] : az - F.rect[2];
    g.save(); g.translate(ox, oz); g.beginPath();
    if (F.disc) g.arc(F.disc[0], F.disc[1], F.disc[2] + 0.2, 0, TAU); else g.rect(F.rect[0] - 0.12, F.rect[2] - 0.12, F.rect[1] - F.rect[0] + 0.24, F.rect[3] - F.rect[2] + 0.24);
    g.clip(); g.fillStyle = hued(0.1, '#24505a', 1, 1.2); g.fillRect(-60, -60, 120, 120); fn(F); g.restore();
  };
  // darker towards an edge that ends in the air, and in the corner under a wall
  const shade = (x0, z0, x1, z1, a) => { const q = g.createLinearGradient(x0, z0, x1, z1); q.addColorStop(0, g8(0, a)); q.addColorStop(1, g8(0, 0)); g.fillStyle = q; g.fillRect(-60, -60, 120, 120); };
  const wash = (x, z, r, hex, v, a) => { g.save(); g.globalCompositeOperation = 'screen'; soft(g, x, z, r, hued(v, hex, a, 1.2), hued(v, hex, 0, 1.2)); g.restore(); };
  const green = (spots, k) => { for (const [x, z] of spots) if (rng.chance(k)) growth(g, rng, x, z, rng.range(0.2, 0.6)); };
  const sand = (n, R) => { for (let i = 0; i < n; i++) { const [x, z] = R(); soft(g, x, z, rng.range(0.9, 2.4), hued(0.5, DUNE, rng.range(0.16, 0.36)), hued(0.5, DUNE, 0)); } };
  const inR = (F) => () => [rng.range(F.rect[0], F.rect[1]), rng.range(F.rect[2], F.rect[3])];

  on('basin', () => {
    const spots = pave(g, rng, 0.44);
    // about the Well: a ring of blue and gold tiles, and the light of the water on them
    g.fillStyle = hued(0.1, '#14404a', 1, 1.3); g.beginPath(); g.arc(0, 0, 5.75, 0, TAU); g.fill();
    for (let b = 0; b < 4; b++) { const r = 4.0 + b * 0.43, n = Math.round((r * TAU) / 0.42); for (let i = 0; i < n; i++) { const a = (i / n) * TAU + b * 0.05, wave = Math.sin(a * 12 + b * 1.6); g.fillStyle = hued(0.3 + rng() * 0.12 + (wave > 0.35 ? 0.16 : 0), wave > 0.35 ? GOLD : wave < -0.5 ? '#2f6f9c' : '#2f9a94', 1, 1.25); g.save(); g.rotate(a); g.fillRect(r, -0.175, 0.36, 0.35); g.restore(); } }
    for (const r of [3.9, 5.75]) { g.lineWidth = 0.14; g.strokeStyle = hued(0.5, GOLD, 1, 1.1); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); }
    // the runnel that carries what runs over, and the stones beside it
    g.save(); g.rotate(PI / 4); g.fillStyle = hued(0.34, GOLD, 1, 1.1); g.fillRect(3.6, -0.62, 10, 1.24); g.fillStyle = g8(0.06); g.fillRect(3.6, -0.46, 10, 0.92); g.restore();
    green(spots, 0.2);
    // under the two hatches: the light of the pit, barred, on the stones
    for (const [x, z] of GRATES) { g.save(); g.beginPath(); g.arc(x, z, 1.75, 0, TAU); g.clip(); g.globalCompositeOperation = 'screen'; g.fillStyle = hued(0.62, '#ffd898', 0.95, 0.8); g.fillRect(x - 2, z - 2, 4, 4); g.globalCompositeOperation = 'source-over'; g.fillStyle = g8(0.05, 0.62); for (let i = -3; i <= 3; i++) g.fillRect(x + i * 0.5 - 0.09, z - 2, 0.18, 4); g.fillRect(x - 2, z - 0.12, 4, 0.24); g.restore(); }
    const q = g.createRadialGradient(0, 0, 5, 0, 0, 12.6); q.addColorStop(0, g8(0, 0)); q.addColorStop(0.7, g8(0, 0.22)); q.addColorStop(1, g8(0, 0.62)); g.fillStyle = q; g.beginPath(); g.arc(0, 0, 13, 0, TAU); g.fill();
  });
  on('ring', () => {
    // trampled sand inside a kerb of old stone
    g.save(); g.translate(25.2, 0);
    for (let i = 0; i < 30; i++) { const a0 = (i / 30) * TAU, a1 = a0 + TAU / 30, P = []; for (const [r, a] of [[7.35, a0 + 0.01], [7.35, a1 - 0.01], [8.75, a1 - 0.008], [8.75, a0 + 0.008]]) P.push([Math.cos(a) * r, Math.sin(a) * r]); Pens.stone(g, rng, P, 0.42 * rng.range(0.85, 1.12), i % 4 ? ['#6b8f96', 0.8] : ['#c98f5c', 0.9], 1); }
    g.fillStyle = hued(0.5, '#b87a44', 1, 1.05); g.beginPath(); g.arc(0, 0, 7.3, 0, TAU); g.fill();
    for (let i = 0; i < 40; i++) { const a = rng() * TAU, r = Math.sqrt(rng()) * 6.6, li = rng() < 0.55; soft(g, Math.cos(a) * r, Math.sin(a) * r, rng.range(0.7, 2.2), hued(li ? 0.66 : 0.32, li ? '#e0a04a' : '#7a4a58', 0.3, 0.9), hued(0.5, '#b87a44', 0, 0.9)); }
    for (let i = 0; i < 46; i++) { const a = rng() * TAU, r = 1 + Math.sqrt(rng()) * 5.6, t = a + HALF + rng.range(-0.6, 0.6), x = Math.cos(a) * r, z = Math.sin(a) * r, l = rng.range(0.5, 1.5); g.lineWidth = rng.range(0.05, 0.12); g.strokeStyle = hued(0.28, '#7a4a38', 0.5, 1); g.beginPath(); g.moveTo(x, z); g.quadraticCurveTo(x + Math.cos(t) * l * 0.5 + 0.1, z + Math.sin(t) * l * 0.5, x + Math.cos(t) * l, z + Math.sin(t) * l + 0.12); g.stroke(); }
    g.lineWidth = 0.12; g.strokeStyle = hued(0.46, GOLD, 1, 1.1); g.beginPath(); g.arc(0, 0, 7.3, 0, TAU); g.stroke();
    const q = g.createRadialGradient(0, 0, 3, 0, 0, 8.9); q.addColorStop(0, g8(0, 0)); q.addColorStop(1, g8(0, 0.5)); g.fillStyle = q; g.beginPath(); g.arc(0, 0, 9.2, 0, TAU); g.fill(); g.restore();
  });
  on('terrace', (F) => {
    const spots = courses(g, rng, F.rect, 0.42);
    sand(16, () => [rng.range(12, 27), rng.range(-25, -17)]);
    // soot about the forge, and daylight on the sill of the way out
    soft(g, FORGE.x, FORGE.z + 1.5, 5, g8(0.02, 0.66), g8(0.02, 0)); wash(FORGE.x, FORGE.z + 2, 5.4, '#ff8a30', 0.4, 0.5);
    g.save(); g.globalCompositeOperation = 'screen';
    for (const [k, a] of [[1, 0.36], [0.82, 0.3], [0.6, 0.3]]) { g.fillStyle = hued(0.5, '#f0a860', a, 0.9); g.beginPath(); g.ellipse(WAYOUT.x + 1.3, WAYOUT.z + 3.0, 4.6 * k, 5.2 * k, -0.3, 0, TAU); g.fill(); } g.restore();
    rug(g, 4.4, -20.7, 4.4, 2.8, 0.05, '#2c4a86', '#d8b070'); green(spots, 0.07);
    shade(0, -25, 0, -23, 0.62); shade(0, -17, 0, -18.4, 0.42); shade(27, 0, 25.6, 0, 0.42);
  });
  on('low', (F) => {
    const spots = courses(g, rng, F.rect, 0.4);
    rug(g, 1.2, 23.2, 11.2, 5.2, 0, '#8a2c34', '#d8a45c'); rug(g, -9.6, 24.6, 5.4, 5.4, 0.14, '#4a3470', '#c88a68', 1); green(spots, 0.08);
    wash(-9.6, 20.2, 4.2, '#ff9c40', 0.36, 0.42); wash(1.2, 23.2, 6.4, '#ffb060', 0.3, 0.34);
    shade(-14, 0, -12, 0, 0.62); shade(0, 29, 0, 27.4, 0.42); shade(11, 0, 9.6, 0, 0.42); shade(0, 16.6, 0, 17.8, 0.3);
  });
  for (const k of ['gallery', 'landing']) on(k, (F) => {
    const spots = courses(g, rng, F.rect, 0.42, 1, 1); green(spots, 0.12);
    shade(-23, 0, -21.6, 0, 0.6); if (k === 'gallery') { shade(0, -25, 0, -23.4, 0.6); rug(g, -20.9, -13.4, 2.3, 4.4, 0.04, '#7c3a2c', '#d8b070', 1); } else rug(g, -20.75, 0, 3.4, 5.8, 0, '#8a2c34', '#d8a45c', 1);
    shade(-18.5, 0, -19.6, 0, 0.36);
  });
  on('gate', (F) => {
    const spots = courses(g, rng, F.rect, 0.42); green(spots, 0.1); sand(12, inR(F));
    wash(-35.4, 0, 4.6, '#ffe0a8', 0.5, 0.5); shade(0, -4.6, 0, -3.2, 0.6); shade(0, 4.6, 0, 3.4, 0.4);
  });
  return finish(cv);
}

// All the floors as one mesh, laid out over the canvas.
function groundMesh(tex) {
  const P = [], T = [], I = [], N = [];
  for (const k in FLOORS) {
    const F = FLOORS[k], [ax, az] = F.at, from = P.length / 3, pt = (x, z, u, v) => { P.push(x, F.y, z); N.push(0, 1, 0); T.push(u / SHEET, 1 - v / SHEET); };
    if (F.disc) {
      const [cx, cz, r] = F.disc, n = 72; pt(cx, cz, ax, az);
      for (let i = 0; i <= n; i++) { const a = (i / n) * TAU, c = Math.cos(a) * r, s = Math.sin(a) * r; pt(cx + c, cz + s, ax + c, az + s); }
      for (let i = 0; i < n; i++) I.push(from, from + i + 2, from + i + 1);
    } else {
      const [x0, x1, z0, z1] = F.rect; pt(x0, z0, ax, az); pt(x1, z0, ax + x1 - x0, az); pt(x1, z1, ax + x1 - x0, az + z1 - z0); pt(x0, z1, ax, az + z1 - z0);
      I.push(from, from + 2, from + 1, from, from + 3, from + 2);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I);
  const mat = new THREE.MeshToonMaterial({ map: tex, gradientMap: MAT.gradient }); mat.onBeforeCompile = painted({ value: dyeId('stone') });
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m;
}

// ================================================================== what it is built of
// Whatever stands between the eye and the gladiator opens: a round hole in the picture where they are.
export const hole = { value: new THREE.Vector4(0, 0, 0, 0) }, sill = { value: 0 };      // in the camera's space: where they are, and how wide. sill: only what is higher than this opens
export const across = () => (gfx.low ? 'length(vViewPosition.xy * (uHole.z / vViewPosition.z) - uHole.xy)' : 'length(-vViewPosition.xy - uHole.xy)');      // metres from the line of sight to them, measured where they are
let seen = null;                                                      // the material of everything that can be in the way
function seeThrough() {
  const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: MAT.gradient });
  m.onBeforeCompile = (shader) => {
    MAT.toon.onBeforeCompile(shader); shader.uniforms.uHole = hole; shader.uniforms.uSill = sill;
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uHole; uniform float uSill;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n  if (uHole.w > 0.0 && -vViewPosition.z > uHole.z + 1.4 && ${across()} < uHole.w && cameraPosition.y - dot(viewMatrix[1].xyz, vViewPosition) > uSill) discard;`);
  };
  return m;
}

const DEEP = -26;                                                     // where whatever goes down is lost in the dark
// The side of a floor that can be seen, in its own frame: along X, facing +Z, its top at y = 0. w: how long.
export function flank(g, rng, w, o = {}) {
  const down = o.down ?? 24;
  g.box(w, down, 0.5, { p: [0, -down / 2 - 0.02, -0.25], v: [0.0, 0.13], dye: 'spire' });
  // two courses of cut stone, and a lip of brass where the top begins
  for (let row = 0; row < 2; row++) { let u = -w / 2; while (u < w / 2 - 0.05) { let l = rng.range(1.1, 2.3); if (w / 2 - u - l < 0.9) l = w / 2 - u; const H = 0.62 - row * 0.08, q = rng(); g.box(l - 0.07, H, 0.42, { p: [u + l / 2, -0.33 - row * 0.62, 0.02 + q * 0.07 - row * 0.1], v: [0.12 - row * 0.05, 0.4 - row * 0.12 + q * 0.08], dye: q < 0.24 ? 'rust' : 'wall' }); u += l; } }
  g.box(w, 0.09, 0.14, { p: [0, -0.02, 0.2], v: 0.6, dye: 'brass' });
  // ribs under it, drawn in towards the bottom
  const n = Math.max(1, Math.round(w / 2.1));
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * w, big = i % 2 === 0;
    g.sweep([[x, -1.0, 0.3], [x, -2.2, 0.42], [x, -5, 0.16], [x * 0.96, -10, -0.5], [x * 0.9, -down, -1.6]], (t) => (big ? 0.34 : 0.2) * (1 - 0.45 * t), { sides: 6, v: (t) => 0.3 * (1 - t) ** 2.2, dye: big ? 'iron' : 'spire', ink: 0.7 });
    if (big) for (let k = 0; k < 4; k++) g.box(0.92 - k * 0.1, 0.16, 0.5, { p: [x, -1.7 - k * 0.72, 0.4 - k * 0.04], v: 0.4 - k * 0.08, dye: 'brass', ink: 0.6 });
  }
}
// Stairs: every step a stone with a worn edge, between two sloping strings.
export function stair(g, rng, S) {
  const len = Math.abs(S.b - S.a), n = Math.round(Math.abs(S.yb - S.ya) / 0.3), d = len / n, w = S.w[1] - S.w[0], mid = (S.w[0] + S.w[1]) / 2;
  const put = (u, y, across) => (S.x ? [u, y, across] : [across, y, u]);
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n, u = lerp(S.a, S.b, k), y = lerp(S.ya, S.yb, k) + 0.02;
    let q = -w / 2;
    while (q < w / 2 - 0.05) {
      let l = rng.range(1.4, 2.8); if (w / 2 - q - l < 1.1) l = w / 2 - q;
      const c = mid + q + l / 2, v = rng.range(0.4, 0.52), dye = rng.chance(0.1) ? 'rust' : rng.chance(0.3) ? 'wall' : 'stone';
      g.box(S.x ? d + 0.02 : l - 0.04, 0.34, S.x ? l - 0.04 : d + 0.02, { p: put(u, y - 0.17, c), v: [0.14, v], dye }); q += l;
    }
    g.box(S.x ? d : w - 0.1, 1.6, S.x ? w - 0.1 : d, { p: put(u, y - 1.1, mid), v: 0.05, dye: 'spire', ink: 0 });
  }
  for (const s of [-1, 1]) {
    const c = mid + s * (w / 2 + 0.2), A = put(S.a, S.ya + 0.26, c), B = put(S.b, S.yb + 0.26, c);
    g.beam(A, B, 0.44, 0.72, { v: [0.16, 0.44], dye: 'wall' });
    g.beam([A[0], A[1] + 0.36, A[2]], [B[0], B[1] + 0.36, B[2]], 0.16, 0.07, { v: 0.6, dye: 'brass' });
    for (let k = 1; k < 4; k++) { const t = k / 4, p = put(lerp(S.a, S.b, t), 0, c), y = lerp(S.ya, S.yb, t); g.sweep([[p[0], y - 0.3, p[2]], [p[0], y - 3, p[2]], [p[0], y - 14, p[2]]], (q) => 0.3 * (1 - q * 0.5), { sides: 6, v: (q) => 0.24 * (1 - q) ** 2, dye: 'spire' }); }
  }
}
// A lamp on a post at the foot of a stair. Returns where its fire burns.
export function lamp(g, x, y, z, h = 1.5) {
  g.cyl(0.3, 0.38, 0.26, 10, { p: [x, y + 0.13, z], v: [0.16, 0.4], dye: 'wall' });
  for (let k = 0; k < 4; k++) { g.cyl(0.17 - k * 0.012, 0.13, h / 4 - 0.05, 8, { p: [x, y + 0.26 + (k + 0.5) * (h / 4), z], v: [0.14, 0.42], dye: 'iron' }); g.cyl(0.2, 0.2, 0.06, 8, { p: [x, y + 0.26 + (k + 1) * (h / 4), z], v: 0.6, dye: 'brass' }); }
  g.cyl(0.42, 0.16, 0.24, 12, { p: [x, y + h + 0.4, z], v: [0.18, 0.5], dye: 'brass' }); g.cyl(0.36, 0.36, 0.05, 12, { p: [x, y + h + 0.52, z], v: 0.05, dye: 'spire' });
  return { x, y: y + h + 0.56, z, s: 0.5 };
}

// A stretch of the great wall, in its own frame: along X, facing +Z, standing on y = 0. o: H how high, gaps: [[x, halfWidth], ...]
// where something opens in it, ribs: every so many metres one that bends out over the hall.
export function wall(g, rng, w, o = {}) {
  const H = o.H ?? 21, gaps = o.gaps || [], free = (x, r) => gaps.every(([c, h]) => Math.abs(x - c) > h + r);
  for (const [a, b, v0, v1] of [[0, 0.42, 0.3, 0.13], [0.42, 1, 0.13, 0]]) g.box(w, H * (b - a), 0.9, { p: [0, H * (a + b) / 2, -0.62], v: [v0, v1], dye: 'wall', ink: 0 });
  // the foot: heavy blocks, no two alike
  let u = -w / 2;
  while (u < w / 2 - 0.05) { let l = rng.range(1.2, 2.4); if (w / 2 - u - l < 1) l = w / 2 - u; const q = rng(), h = 0.6 + q * 0.42; if (free(u + l / 2, l / 2 - 0.2)) g.box(l - 0.08, h, 0.44 + q * 0.12, { p: [u + l / 2, h / 2, 0.02], r: [0, 0, (q - 0.5) * 0.02], v: [0.13, 0.36 + q * 0.12], dye: q < 0.26 ? 'rust' : 'wall' }); u += l; }
  // pipes in half relief, and flat bands that hold them
  const n = Math.round(w / 0.95);
  for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * w, r = 0.2 + ((i * 7) % 5) * 0.035; if (!free(x, r)) continue; const top = H * (0.74 + ((i * 11) % 7) * 0.035); g.cyl(r * 0.9, r, top, 7, { p: [x, top / 2 + 0.4, -0.16], v: [0.38, 0.0], dye: i % 4 === 0 ? 'iron' : i % 4 === 2 ? 'wall' : 'spire', ink: 0.7 }); }
  for (const y of [3.1, 7.4]) { let a = -w / 2; for (const [c, h] of [...gaps, [w / 2 + 99, 99]]) { const b = Math.min(w / 2, c - h); if (b - a > 0.4 && (y < 7 || !o.low)) { g.box(b - a, 0.34, 0.34, { p: [(a + b) / 2, y, 0.06], v: y < 5 ? 0.3 : 0.16, dye: 'wall' }); g.box(b - a, 0.08, 0.4, { p: [(a + b) / 2, y + 0.2, 0.06], v: y < 5 ? 0.5 : 0.24, dye: 'brass' }); } a = c + h; } }
  // the ribs: up the wall, and over the hall into the dark
  if (o.ribs === 0) return;
  const m = Math.max(1, Math.round(w / (o.ribs ?? 5.4)));
  for (let i = 0; i <= m; i++) {
    const x = (i / m - 0.5) * w; if (!free(x, 0.5)) continue;
    const R = [[x, 0, 0.3], [x, 3, 0.42], [x, 7, 0.56], [x, 11, 1.0], [x, 14.4, 2.2], [x, 16.8, 4.4], [x, 18.2, 7.4], [x, 18.8, 10.6]].map(([a, y, z]) => [a, y * (H / 21), z]);
    g.sweep(R, (t) => 0.52 - 0.3 * t, { sides: 8, flat: [1, 1.25], v: (t) => 0.5 * (1 - t) ** 1.9, dye: 'iron' });
    for (let k = 0; k < 9; k++) { const t = k / 9, y = (0.9 + k * 1.15) * (H / 21), z = 0.72 + 0.2 * t; g.sph(0.36 - t * 0.09, 8, 5, { p: [x, y, z], s: [1.1, 0.62, 0.9], v: 0.6 * (1 - t) ** 1.2 + 0.03, dye: 'bone', ink: 0.8 }); }
  }
}

function build() {
  const B = { group: new THREE.Group(), flames: [], glows: [], t: 0 }, rng = makeRng(404);
  seen = seeThrough();
  B.group.add(groundMesh(paintGround(gfx.quality === 'low' ? 1536 : 2560)));

  // ---- under the floors ----
  const u = new Geo({ dye: 'wall' });
  const rect = (R, y, sides) => {
    const [x0, x1, z0, z1] = R;
    if (sides.includes('z')) u.at([(x0 + x1) / 2, y, z1], null, (g) => flank(g, rng, x1 - x0));
    if (sides.includes('x')) u.at([x1, y, (z0 + z1) / 2], [0, HALF, 0], (g) => flank(g, rng, z1 - z0));
  };
  rect(FLOORS.terrace.rect, 2.4, 'zx'); rect(FLOORS.low.rect, -2.7, 'zx'); rect(FLOORS.gate.rect, 8.4, 'zx'); rect([-23, -18.5, -25, 3.5], 4.2, 'zx');
  for (const k of ['basin', 'ring']) {
    const [cx, cz, r] = FLOORS[k].disc, y = FLOORS[k].y, n = k === 'basin' ? 22 : 16;
    for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * TAU; if (Math.cos(a) + Math.sin(a) < -0.5) continue; u.at([cx + Math.cos(a) * r * 0.995, y, cz + Math.sin(a) * r * 0.995], [0, HALF - a, 0], (g) => flank(g, rng, 2 * r * Math.tan(PI / n) + 0.03)); }
  }
  // the bridge: one long stone, bowed, and three ribs that carry it
  {
    const { a, b, w, y } = BRIDGE, L = Math.hypot(b[0] - a[0], b[1] - a[1]), yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
    u.at([(a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2], [0, yaw, 0], (g) => {
      const n = 11; for (let i = 0; i < n; i++) { const z = ((i + 0.5) / n - 0.5) * L; g.box(w * 2 - 0.1, 0.36, L / n - 0.05, { p: [0, -0.18 + 0.005, z], v: [0.14, rng.range(0.38, 0.5)], dye: rng.chance(0.25) ? 'rust' : 'stone' }); }
      for (const s of [-1, 1]) { g.box(0.2, 0.3, L, { p: [s * (w - 0.02), 0.06, 0], v: [0.2, 0.42] }); g.box(0.1, 0.06, L, { p: [s * (w - 0.02), 0.23, 0], v: 0.6, dye: 'brass' }); g.sweep([[s * 0.8, -1.9, -L / 2 + 0.6], [s * 0.8, -0.8, -L * 0.26], [s * 0.8, -0.44, 0], [s * 0.8, -0.8, L * 0.26], [s * 0.8, -1.9, L / 2 - 0.6]], 0.26, { sides: 7, v: 0.24, dye: 'iron' }); }
      for (let i = -3; i <= 3; i++) g.box(1.9, 0.18, 0.24, { p: [0, -0.62 - Math.abs(i) * 0.12, i * L * 0.12], v: 0.32, dye: 'brass' });
    });
  }
  for (const S of STAIRS) stair(u, rng, S);
  // piers that rise out of the water far below and are lost in the dark above; and what is alight down there
  for (const [x, z, r] of [[-26, 14, 1.7], [-20, 34, 1.3], [16, 27, 1.5], [36, 13, 1.8], [13, 12.4, 0.9], [38, -14, 1.5]]) {
    u.sweep([[x, DEEP - 6, z], [x, -16, z], [x, -9, z]], r, { sides: 10, v: (t) => 0.03 + 0.12 * t, dye: 'spire' });
    for (let k = 0; k < 5; k++) u.cyl(r * 1.16, r * 1.16, 0.4, 10, { p: [x, -9 - k * 2.4, z], v: 0.17 - k * 0.03, dye: 'iron' });
    u.cyl(r * 0.7, r * 1.3, 1.2, 10, { p: [x, -8.4, z], v: [0.1, 0.24], dye: 'iron' });
  }
  // other halls, far off in the dark, and somebody at home in them
  for (const [x, y, z, h, r, k] of [[-13, -17, 47, 15, 2.6, 5], [-24, -19, 41, 11, 1.9, 3], [43, -17, 26, 14, 2.4, 4], [50, -15, 6, 17, 2.8, 6], [30, -19, 40, 10, 1.8, 3], [47, -16, -13, 11, 2.0, 4], [-42, -15, 20, 13, 2.3, 4]]) {
    u.sweep([[x, y - 14, z], [x, y, z], [x, y + h * 0.7, z], [x, y + h, z]], (t, i) => r * [1.25, 1.1, 0.9, 0.5][i], { sides: 9, v: (t, i) => [0, 0.03, 0.1, 0.13][i], dye: 'spire', ink: 0.5 });
    for (let q = 0; q < 3; q++) u.cyl(r * (1.18 - q * 0.08), r * (1.18 - q * 0.08), 0.34, 9, { p: [x, y + h * (0.12 + q * 0.27), z], v: 0.1 + q * 0.02, dye: 'iron', ink: 0.5 });
    for (let q = 0; q < k; q++) { const a = PI / 4 + (rng() - 0.5) * 1.9, H = y + h * (0.04 + rng() * 0.62), R = r * 1.08; u.at([x + Math.cos(a) * R, H, z + Math.sin(a) * R], [0, HALF - a, 0], (g) => g.extrude(lensShape(0.34, 0.86), 0.05, { c: [ACCENT.fire.hot, ACCENT.fire.mid], ink: 0 }, 'blindW')); }
  }
  const under = u.mesh(seen, false); under.receiveShadow = true; B.group.add(under);

  // ---- the walls ----
  const w = new Geo({ dye: 'wall' });
  w.at([-36.7, 8.4, 1.6], [0, HALF, 0], (g) => {                              // the wall of the gate: its middle is at local x = 1.6
    wall(g, rng, 13.4, { H: 15, gaps: [[1.6, 2.9]], ribs: 6.7 });
    gate(g);
  });
  w.at([-29.8, 3.4, -4.9], null, (g) => wall(g, rng, 13.4, { H: 19, ribs: 4.4 }));
  w.at([-23.3, 4.2, -15.0], [0, HALF, 0], (g) => { wall(g, rng, 20.2, { H: 18, ribs: 5 }); names(g); });
  w.at([2.2, 2.4, -25.3], null, (g) => {
    wall(g, rng, 51, { H: 20, gaps: [[FORGE.x - 2.2, 3.1], [WAYOUT.x - 2.2, 4.9]], ribs: 5.1 });
    wayOut(g);
  });
  w.at([-14.3, -2.7, 22.8], [0, HALF, 0], (g) => ruin(g, rng, 12.8));
  const walls = w.mesh(seen, false); walls.receiveShadow = true; B.group.add(walls);

  // ---- what stands in it ----
  const f = new Geo({ dye: 'wall' });
  well(f); forge(f, B); table(f, B); corners(f, B, rng);
  for (const [x, y, z, h] of [[-12.4, 0, 4.4, 1.5], [-12.4, 0, -4.4, 1.5], [-18.0, 4.2, -18.8, 1.3], [3.9, 0, -12.0, 1.4], [-3.9, 0, -12.0, 1.4], [22.0, 2.4, -17.6, 1.3], [12.4, 0, -3.5, 1.3], [3.8, 0, 12.0, 1.3], [-29.2, 8.4, 4.3, 1.5]]) { B.flames.push(lamp(f, x, y, z, h)); block({ c: [x, z, 0.34], y }); }
  const goods = f.mesh(seen, true); goods.receiveShadow = true; B.group.add(goods);

  B.root = root(); B.group.add(B.root);
  B.hoist = makeHoist(seen); B.hoist.root.position.set(HOIST.x, HOIST.y, HOIST.z); B.hoist.set(0); B.group.add(B.hoist.root); B.arms = armRack(B);
  waters(B); daylight(B); shafts(B);
  B.fire = standingFire(B.flames); for (const q of B.flames) q.k = 1; B.fire.place(); B.group.add(B.fire.mesh);
  for (const q of B.flames) { q.glow = glowSprite(q.s * 4.4, 0.3, ACCENT.fire.mid); q.glow.position.set(q.x, q.y + 0.3, q.z); q.ph = rng() * 9; B.group.add(q.glow); }
  B.group.visible = false; gfx.scene.add(B.group);
  return B;
}

// ================================================================== its places
// the back of a gatehouse of the pit: arches one inside the other, and the light of the sand beyond
function gate(g) {
  const at = 1.6;
  g.box(6.6, 7.4, 0.8, { p: [at, 3.7, -0.02], v: [0.12, 0.2], dye: 'spire' });
  [0, 1, 2].forEach((k) => g.extrude(archFrameShape(3.0 + k * 0.7, 3.2, 0.36, 0.5), 0.22 + k * 0.2, { p: [at, 0, 0.34], v: [0.56, 0.14, 0.38][k], dye: ['brass', 'spire', 'iron'][k] }, 'blindG' + k));
  g.extrude(archShape(3.0, 3.2, 0.5), 0.06, { p: [at, 0, 0.4], c: [0xffe6b4, 0xc08a58] }, 'blindGh');
  g.extrude(lensShape(2.0, 0.24), 0.08, { p: [at, 6.1, 0.4], v: 0.5, dye: 'brass' });                 // the eye over the gate: on this side it is shut
  for (const s of [-1, 1]) for (let k = 0; k < 2; k++) g.sweep([[at + s * (2.9 + k * 0.5), 0, 0.5], [at + s * (2.9 + k * 0.5), 4, 0.56], [at + s * (2.7 + k * 0.4), 7, 0.6], [at + s * (1.6 + k * 0.3), 8.6 + k * 0.4, 0.5], [at, 9.2 + k * 0.4, 0.4]], 0.24, { sides: 7, v: (t) => 0.32 * (1 - 0.6 * t), dye: 'spire' });
}
// The names of everyone who won their ten: tall tablets on the gallery's wall, written close in gold.
export const NAMES = { x: -22.4, z: -14.6, y: 4.2 };
function names(g) {
  const rng = makeRng(9);
  for (let i = -1; i <= 1; i++) {
    const x = -0.4 + i * 2.05, h = 3.5 - Math.abs(i) * 0.4;
    g.box(1.8, h, 0.3, { p: [x, h / 2 + 0.3, 0.42], v: [0.16, 0.26], dye: 'spire' }); g.extrude(archShape(1.8, 0.01, 0.62), 0.3, { p: [x, h + 0.3, 0.27], v: 0.24, dye: 'spire' }, 'blindN');
    g.box(1.96, 0.3, 0.6, { p: [x, 0.16, 0.5], v: [0.2, 0.42] });
    for (let r = 0; r < 13; r++) { let u = -0.7; const y = h + 0.1 - r * 0.24; if (y < 0.55) break; while (u < 0.62) { const l = rng.range(0.1, 0.34); if (u + l > 0.72) break; g.box(l, 0.07, 0.02, { p: [x + u + l / 2, y, 0.58], v: 0.5 + rng() * 0.26, dye: 'gilt', ink: 0 }); u += l + 0.06; } }
  }
}
// The way out: a great round door, standing open. Rings of iron and brass in the wall, and the desert behind them.
function wayOut(g) {
  const x = WAYOUT.x - 2.2, y = 3.5, ring = (r, t, z, v, dye) => g.torus(r, t, 7, 40, { p: [x, y, z], v, dye });
  ring(4.75, 0.42, 0.1, 0.24, 'spire'); ring(4.25, 0.26, 0.42, 0.52, 'brass'); ring(3.85, 0.3, 0.05, 0.3, 'iron');
  for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; g.at([x, y, 0.3], [0, 0, a], (q) => q.box(0.34, 0.8, 0.5, { p: [0, 4.78, 0], v: [0.2, 0.44], dye: i % 5 ? 'iron' : 'brass' })); }
  g.box(7.2, 0.42, 1.5, { p: [x, 0.16, 0.5], v: [0.2, 0.5], dye: 'stone' }); g.box(7.2, 0.08, 0.12, { p: [x, 0.36, 1.24], v: 0.6, dye: 'brass' });
  // the door itself, rolled aside into the wall
  g.cyl(3.7, 3.7, 0.5, 36, { p: [x + 6.4, y, 0.16], r: [HALF, 0, 0], v: 0.2, dye: 'spire' });
  for (const r of [3.3, 2.3, 1.2]) g.torus(r, 0.13, 5, 32, { p: [x + 6.4, y, 0.44], v: 0.46, dye: 'brass' });
  for (let i = 0; i < 8; i++) g.at([x + 6.4, y, 0.42], [0, 0, (i / 8) * TAU], (q) => q.box(0.22, 1.7, 0.16, { p: [0, 2.35, 0], v: 0.34, dye: 'iron' }));
}
// what is left of the wall beside the low hall: broken off at the height of two men
function ruin(g, rng, w) {
  const n = 9;
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * w, H = 3.4 + 1.1 * Math.sin(i * 1.7) + (i % 3) * 0.5;
    for (let k = 0; k * 0.72 < H; k++) { const q = rng(); g.box(w / n - 0.06, 0.68, 0.62 + q * 0.1, { p: [x + (k % 2) * 0.08, k * 0.72 + 0.34, -0.3], v: [0.12, 0.3 + q * 0.12 - k * 0.02], dye: q < 0.24 ? 'rust' : 'wall' }); }
  }
  for (const s of [-1, 0, 1]) { g.sweep([[s * 4.6, 0, 0.22], [s * 4.6, 2.6, 0.3], [s * 4.6, 5.0, 0.6], [s * 4.6, 6.4, 1.5]], (t) => 0.32 - 0.16 * t, { sides: 7, v: (t) => 0.4 - 0.16 * t, dye: 'iron', capB: true }); }
}

// The Well. A basin held in the grip of twelve ribs; what is in it is the only thing down here that gives its own light.
function well(g) {
  g.cyl(3.75, 3.95, 0.4, 40, { p: [0, 0.2, 0], v: [0.12, 0.34] }); g.torus(3.5, 0.3, 8, 44, { p: [0, 0.5, 0], r: [HALF, 0, 0], v: 0.4, dye: 'stone' }); g.torus(3.5, 0.08, 5, 44, { p: [0, 0.82, 0], r: [HALF, 0, 0], v: 0.62, dye: 'brass' });
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * TAU; if (Math.abs(a - PI / 4) < 0.2) continue;                // where the water runs out
    g.at([0, 0, 0], [0, HALF - a, 0], (q) => { q.sweep([[0, -0.05, 4.3], [0, 0.42, 4.22], [0, 0.86, 3.9], [0, 0.98, 3.5], [0, 0.8, 3.12], [0, 0.5, 2.9]], (t) => 0.2 - 0.09 * t, { sides: 7, v: (t) => 0.56 - 0.2 * t, dye: 'bone', capA: true, capB: true }); q.sph(0.22, 8, 5, { p: [0, 0.08, 4.32], s: [1.2, 0.7, 1.2], v: 0.44, dye: 'brass' }); });
  }
  block({ c: [WELL.x, WELL.z, WELL.r], y: 0 });
}
// The Root of the Eye: a trunk of pipes and rings that comes down out of the tower overhead, and ends above the water.
function root() {
  const g = new Geo({ dye: 'spire' }), bow = (y) => 0.9 * Math.sin((y - 7) * 0.09);
  for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU, r = k % 2 ? 0.95 : 0.78; g.sweep([8.4, 10, 13, 17, 22, 28, 38].map((y) => [Math.cos(a) * r * (0.75 + 0.02 * y) + bow(y), y, Math.sin(a) * r * (0.75 + 0.02 * y)]), (t) => 0.34 + 0.16 * t, { sides: 7, v: (t) => 0.46 * (1 - t) ** 2.2, dye: k % 2 ? 'spire' : 'iron' }); }
  for (let k = 0; k < 9; k++) { const y = 9.2 + k * 1.7; g.torus(1.2 + 0.03 * k, 0.16, 6, 22, { p: [bow(y), y, 0], r: [HALF, 0, 0], v: 0.74 * (1 - k / 9.5) ** 1.3, dye: k % 3 ? 'bone' : 'brass' }); }
  // the bud at its end: long smooth scales closed over one another, a seam of light between them
  const N = 30, us = [0, 0.08, 0.2, 0.36, 0.55, 0.75, 0.9, 1];
  g.shell((q, a) => { const r = 1.35 * Math.sin(Math.min(1, q * 1.02 + 0.02) * PI * 0.62) ** 0.8 * (0.9 + 0.12 * Math.abs(Math.cos(a * 3))); return [Math.cos(a) * r, 5.3 + 3.4 * q, -Math.sin(a) * r]; }, us, N, { v: 0.26, dye: 'husk' });
  for (let k = 0; k < 6; k++) { const a = ((k + 0.5) / 6) * TAU; g.sweep([[0, 5.24, 0], [Math.cos(a) * 0.62, 5.7, Math.sin(a) * 0.62], [Math.cos(a) * 1.05, 6.5, Math.sin(a) * 1.05], [Math.cos(a) * 1.18, 7.4, Math.sin(a) * 1.18]], (t) => 0.05 + 0.02 * Math.sin(t * PI), { sides: 5, c: [ACCENT.boon.hot, ACCENT.boon.deep], ink: 0 }); }
  for (const [y, r] of [[8.3, 1.42], [8.75, 1.3]]) g.torus(r, 0.2, 7, 26, { p: [0, y, 0], r: [HALF, 0, 0], v: 0.6, dye: 'brass' });
  // feelers, from the bud to the rim of the basin
  for (let k = 0; k < 7; k++) { const a = k * 0.92 + 0.3, c = Math.cos(a), s = Math.sin(a); g.sweep([[c * 1.0, 8.0, s * 1.0], [c * 2.3, 7.4, s * 2.3], [c * 3.1, 5.2, s * 3.1], [c * 3.0, 2.8, s * 3.0], [c * 2.6, 0.5, s * 2.6]], (t) => 0.13 - 0.07 * t, { sides: 6, v: (t) => 0.3 + 0.12 * Math.sin(t * 9), dye: 'husk' }); }
  const m = g.mesh(seen, false); return m;
}
// The forge: a vault in the wall, a hood of ribs, a bed of coals, and the anvil in front of it.
export const ANVIL = { x: FORGE.x + 0.9, z: FORGE.z + 3.1 };
function forge(g, B) {
  g.at([FORGE.x, 2.4, -25.2], null, (g) => {
    g.box(5.6, 5.4, 0.5, { p: [0, 2.7, -0.3], v: [0.05, 0.12], dye: 'spire' });
    [0, 1].forEach((k) => g.extrude(archFrameShape(4.0 + k * 0.84, 2.4, 0.42, 0.5), 0.6 + k * 0.3, { p: [0, 0, 0.0], v: [0.46, 0.2][k], dye: ['brass', 'iron'][k] }, 'blindF' + k));
    g.box(3.7, 0.95, 1.7, { p: [0, 0.47, 0.75], v: [0.12, 0.34], dye: 'basalt' }); g.box(3.9, 0.16, 1.9, { p: [0, 0.98, 0.75], v: 0.42, dye: 'basalt' });
    for (let i = 0; i < 22; i++) { const x = ((i * 0.618) % 1 - 0.5) * 3.1, z = 0.3 + ((i * 0.37) % 1) * 1.0; g.ico(0.17 + (i % 3) * 0.04, 0, { p: [x, 1.1, z], r: [i, i * 2, 0], ...(i % 3 ? { c: [ACCENT.fire.deep, ACCENT.fire.core] } : { v: 0.08, dye: 'basalt' }), ink: 0.6 }); }
    // the hood and its pipes
    for (let k = 0; k < 7; k++) { const x = (k - 3) * 0.55; g.sweep([[x * 1.25, 2.5, 1.5], [x * 1.1, 3.3, 1.2], [x * 0.7, 4.4, 0.6], [x * 0.5, 6, 0.4], [x * 0.5, 12, 0.3]], 0.3, { sides: 7, v: (t) => 0.4 * (1 - t) ** 1.6, dye: k % 2 ? 'spire' : 'iron' }); }
    g.box(4.3, 0.26, 0.3, { p: [0, 2.46, 1.56], v: 0.6, dye: 'brass' });
    // bellows, a trough, tongs on the wall
    g.at([-3.1, 0, 1.3], [0, 0.5, 0], (g) => { g.box(0.9, 0.5, 1.4, { p: [0, 0.25, 0], v: [0.2, 0.36], dye: 'wood' }); for (let i = 0; i < 5; i++) g.box(0.84 - i * 0.07, 0.1, 1.3 - i * 0.1, { p: [0, 0.6 + i * 0.13, 0], v: 0.3 + (i % 2) * 0.14, dye: 'leather' }); g.box(0.7, 0.08, 1.3, { p: [0, 1.26, 0], v: 0.46, dye: 'wood' }); });
    g.at([3.1, 0, 1.6], [0, -0.2, 0], (g) => { g.box(1.0, 0.7, 1.7, { p: [0, 0.35, 0], v: [0.16, 0.36], dye: 'iron' }); g.box(0.78, 0.04, 1.48, { p: [0, 0.69, 0], v: 0.3, dye: 'gaze' }); g.box(1.1, 0.1, 1.8, { p: [0, 0.66, 0], v: 0.5, dye: 'brass', s: [1, 0.6, 1] }); });
  });
  g.at([ANVIL.x, 2.4, ANVIL.z], [0, 0.35, 0], (g) => { g.cyl(0.42, 0.5, 0.5, 10, { p: [0, 0.25, 0], v: [0.16, 0.36], dye: 'wood' }); g.torus(0.44, 0.05, 5, 14, { p: [0, 0.42, 0], r: [HALF, 0, 0], v: 0.5, dye: 'brass' }); g.box(0.4, 0.2, 0.34, { p: [0, 0.6, 0], v: 0.28, dye: 'iron' }); g.box(0.96, 0.24, 0.42, { p: [0, 0.8, 0], v: [0.34, 0.6], dye: 'iron' }); g.cone(0.17, 0.5, 8, { p: [0.7, 0.82, 0], r: [0, 0, -HALF], v: 0.5, dye: 'iron' }); g.box(0.6, 0.05, 0.12, { p: [-0.1, 0.95, 0.02], c: [ACCENT.fire.mid, ACCENT.fire.hot] }); });
  B.flames.push({ x: FORGE.x - 0.7, y: 3.5, z: -24.5, s: 1.0, coal: true }, { x: FORGE.x + 0.8, y: 3.5, z: -24.6, s: 0.8, coal: true });
  block({ b: [FORGE.x - 2.1, FORGE.x + 2.1, -25.4, -23.3], y: 2.4 }); block({ b: [FORGE.x - 3.9, FORGE.x - 2.4, -25.4, -23.0], y: 2.4 }); block({ b: [FORGE.x + 2.5, FORGE.x + 3.8, -25.4, -22.6], y: 2.4 }); block({ c: [ANVIL.x, ANVIL.z, 0.55], y: 2.4 });
}
// The long table. Benches on both sides, and what is left of a good meal.
export const TABLE = { x: 1.2, z: 23.2 };
function table(g, B) {
  g.at([TABLE.x, -2.7, TABLE.z], null, (g) => {
    for (const s of [-1, 1]) { g.box(0.34, 0.72, 1.3, { p: [s * 3.1, 0.36, 0], v: [0.14, 0.34], dye: 'spire' }); g.sweep([[s * 3.1, 0.06, -0.8], [s * 3.1, 0.3, -0.62], [s * 3.1, 0.7, -0.5]], 0.12, { sides: 6, v: 0.4, dye: 'brass' }); g.sweep([[s * 3.1, 0.06, 0.8], [s * 3.1, 0.3, 0.62], [s * 3.1, 0.7, 0.5]], 0.12, { sides: 6, v: 0.4, dye: 'brass' }); }
    for (let i = 0; i < 4; i++) g.box(8.2, 0.13, 0.42, { p: [0, 0.8, (i - 1.5) * 0.44], v: [0.22, 0.42 + (i % 2) * 0.06], dye: 'wood' }); g.box(8.3, 0.06, 1.84, { p: [0, 0.76, 0], v: 0.36, dye: 'brass' });
    for (const s of [-1, 1]) { g.box(7.4, 0.12, 0.5, { p: [0, 0.46, s * 1.6], v: [0.2, 0.4], dye: 'wood' }); for (const q of [-3, 0, 3]) g.box(0.24, 0.44, 0.4, { p: [q, 0.22, s * 1.6], v: [0.12, 0.3], dye: 'iron' }); }
    const y = 0.87, plate = (x, z, r = 0.24) => { g.cyl(r, r * 0.7, 0.05, 12, { p: [x, y + 0.03, z], v: 0.5, dye: 'brass' }); g.cyl(r * 0.8, r * 0.8, 0.02, 12, { p: [x, y + 0.055, z], v: 0.24, dye: 'spire', ink: 0 }); }, cup = (x, z, lie) => g.at([x, y + (lie ? 0.08 : 0), z], lie ? [0, lie, HALF] : null, (g) => { g.cyl(0.085, 0.06, 0.19, 8, { p: [0, 0.1, 0], v: [0.3, 0.6], dye: 'brass' }); g.cyl(0.07, 0.07, 0.01, 8, { p: [0, 0.19, 0], v: 0.12, dye: 'crimson', ink: 0 }); });
    for (const [x, z] of [[-3.0, 0.5], [-1.4, -0.5], [0.4, 0.52], [2.0, -0.48], [3.1, 0.4]]) plate(x, z); for (const [x, z, l] of [[-2.5, 0.42], [-1.0, -0.6], [0.9, 0.5], [1.5, -0.6], [2.6, 0.5], [-0.3, 0.3, 0.8], [3.5, -0.3]]) cup(x, z, l);
    // a roast, bread, fruit, a tall ewer and a lamp of three flames
    g.cyl(0.62, 0.5, 0.07, 16, { p: [-0.6, y + 0.04, 0], v: 0.56, dye: 'brass' }); g.sph(0.4, 10, 7, { p: [-0.6, y + 0.24, 0], s: [1.25, 0.7, 0.8], v: 0.44, dye: 'rust' }); for (const s of [-1, 1]) { g.sweep([[-0.6 + s * 0.42, y + 0.2, 0.06], [-0.6 + s * 0.66, y + 0.3, 0.1], [-0.6 + s * 0.84, y + 0.36, 0.12]], (t) => 0.1 - t * 0.06, { sides: 6, v: 0.6, dye: 'bone', capB: true }); }
    for (const [x, z, a] of [[-2.0, -0.1, 0.4], [-1.75, 0.16, 1.2], [2.6, -0.1, 0.1]]) g.sph(0.19, 8, 6, { p: [x, y + 0.1, z], r: [0, a, 0], s: [1.6, 0.72, 0.9], v: 0.5, dye: 'cinder' });
    g.sph(0.34, 10, 5, { p: [1.0, y + 0.08, -0.02], s: [1, 0.4, 1], v: 0.4, dye: 'verdigris' }); for (let i = 0; i < 8; i++) g.sph(0.1, 7, 5, { p: [1.0 + Math.cos(i * 2.4) * 0.17 * (i > 5 ? 0.4 : 1), y + 0.2 + (i > 5 ? 0.12 : 0), -0.02 + Math.sin(i * 2.4) * 0.17 * (i > 5 ? 0.4 : 1)], v: 0.4, dye: ['crimson', 'saffron', 'tyrian'][i % 3] });
    g.sweep([[1.9, y, 0.1], [1.9, y + 0.16, 0.1], [1.9, y + 0.36, 0.1], [1.9, y + 0.56, 0.1], [1.9, y + 0.66, 0.1]], (t, i) => [0.1, 0.17, 0.15, 0.06, 0.09][i], { sides: 9, v: [0.36, 0.6], dye: 'brass' }); g.sweep([[2.0, y + 0.6, 0.1], [2.14, y + 0.46, 0.1], [2.03, y + 0.2, 0.1]], 0.03, { sides: 5, v: 0.5, dye: 'brass' });
    g.cyl(0.05, 0.14, 0.5, 8, { p: [0.25, y + 0.25, 0], v: 0.5, dye: 'brass' }); g.cyl(0.3, 0.1, 0.12, 10, { p: [0.25, y + 0.54, 0], v: 0.6, dye: 'brass' });
  });
  B.flames.push({ x: TABLE.x + 0.25, y: -2.7 + 1.5, z: TABLE.z, s: 0.42 });
  block({ b: [TABLE.x - 4.1, TABLE.x + 4.1, TABLE.z - 1.86, TABLE.z + 1.86], y: -2.7 });
}
// Everything else: jars and chests, racks, seats, cushions, the brazier the beast sleeps by.
export const BRAZIER = { x: -9.6, z: 20.0 };
export const SEATS = [];                                              // where somebody could sit down beside the others: [x, z, y, facing, height of the seat]
function corners(g, B, rng) {
  const jar = (x, y, z, s, dye = 'rust') => { g.sweep([0, 0.12, 0.36, 0.58, 0.78, 0.9, 0.98].map((h) => [x, y + h * s, z]), (t, i) => [0.2, 0.28, 0.42, 0.42, 0.28, 0.18, 0.24][i] * s, { sides: 12, v: (t, i) => [0.24, 0.3, 0.42, 0.5, 0.46, 0.4, 0.56][i], dye: (v, i) => dye, capA: true }); g.torus(0.43 * s, 0.035, 5, 14, { p: [x, y + 0.47 * s, z], r: [HALF, 0, 0], v: 0.66, dye: 'brass' }); g.cyl(0.17 * s, 0.17 * s, 0.03, 10, { p: [x, y + 0.97 * s, z], v: 0.04, dye: 'ink', ink: 0 }); block({ c: [x, z, 0.4 * s], y }); };
  const chest = (x, y, z, yaw) => { g.at([x, y, z], [0, yaw, 0], (g) => { g.box(1.3, 0.6, 0.8, { p: [0, 0.3, 0], v: [0.2, 0.38], dye: 'wood' }); g.sweep([[-0.66, 0.6, 0], [0.66, 0.6, 0]], 0.42, { sides: 10, flat: [0.72, 0.98], v: 0.42, dye: 'wood', capA: true, capB: true }); for (const s of [-0.5, 0, 0.5]) { g.box(0.12, 0.64, 0.86, { p: [s, 0.32, 0], v: 0.52, dye: 'brass' }); g.torus(0.42, 0.04, 4, 14, { p: [s, 0.6, 0], r: [0, HALF, 0], v: 0.56, dye: 'brass', s: [1, 0.8, 1] }, PI); } }); block({ c: [x, z, 0.72], y }); };
  const cushion = (x, y, z, dye, r = 0.42) => { g.sph(r, 10, 6, { p: [x, y + 0.12, z], s: [1, 0.36, 1], v: 0.4, dye }); g.torus(r * 0.93, 0.03, 4, 16, { p: [x, y + 0.12, z], r: [HALF, 0, 0], v: 0.6, dye: 'brass' }); };
  const drum = (x, y, z, h, r = 0.46) => { g.cyl(r, r * 1.04, h, 14, { p: [x, y + h / 2, z], v: [0.16, 0.42], dye: 'stone' }); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; g.cyl(0.05, 0.05, h * 0.9, 5, { p: [x + Math.cos(a) * r, y + h / 2, z + Math.sin(a) * r], v: 0.24, dye: 'wall', ink: 0 }); } };

  // by the Well: a fallen column to sit on, and one drum of it beside
  g.at([-6.3, -0.2, 6.0], [0, PI / 4, 0], (g) => { g.cyl(0.42, 0.42, 1.5, 14, { p: [-0.8, 0.4, 0], r: [0, 0, HALF], v: 0.5, dye: 'chalk' }); g.cyl(0.42, 0.42, 1.2, 14, { p: [0.72, 0.4, 0.05], r: [0.2, 0.05, HALF], v: 0.44, dye: 'chalk' }); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.box(2.8, 0.05, 0.05, { p: [-0.05, 0.4 + Math.sin(a) * 0.43, Math.cos(a) * 0.43], v: 0.22, dye: 'wall', ink: 0 }); } for (const x of [-1.52, 1.3]) g.cyl(0.5, 0.5, 0.2, 14, { p: [x, 0.42, 0], r: [0, 0, HALF], v: 0.56, dye: 'stone' }); });
  for (const q of [-0.9, 0, 0.9]) block({ c: [-6.3 + q * 0.71, 6.0 - q * 0.71, 0.5], y: 0 });
  drum(-7.6, 0, -3.2, 0.5); block({ c: [-7.6, -3.2, 0.5], y: 0 });
  jar(-10.6, 0, -5.2, 1.05); jar(-9.9, 0, -6.3, 0.75, 'crimson'); jar(8.3, 0, -8.6, 1.1, 'verdigris'); jar(9.2, 0, -7.6, 0.8); chest(-5.2, 0, -10.2, 0.45);
  // the gallery
  jar(-22.2, 4.2, -8.2, 1.0); jar(-22.3, 4.2, -21.6, 1.2, 'verdigris'); jar(-21.3, 4.2, -23.9, 0.8); chest(-22.2, 4.2, -19.6, HALF);
  // the terrace: a rack of arms by the forge, a bench and a crate with the parts of a gun on it, bales by the way out
  g.at([-14.2, 2.4, -24.3], null, (g) => {
    for (const s of [-1, 1]) { g.sweep([[s * 1.86, 0, 0.1], [s * 1.8, 1.7, -0.02], [s * 1.84, 3.3, 0], [s * 1.66, 3.95, 0.06]], (t) => 0.13 - 0.05 * t, { sides: 7, v: [0.16, 0.42], dye: 'spire' }); g.box(0.5, 0.14, 0.7, { p: [s * 1.84, 0.07, 0.1], v: 0.34, dye: 'iron' }); }
    for (const [y, z] of [[0.42, 0.14], [1.55, 0.02], [2.2, 0.12], [3.25, 0.02]]) g.box(3.78, 0.1, 0.12, { p: [0, y, z], v: 0.5, dye: 'brass' });
    for (let k = 0; k < 8; k++) for (const y of [0.42, 2.2]) { const x = hook(k); g.box(0.06, 0.1, 0.2, { p: [x - 0.12, y + 0.02, 0.22], v: 0.4, dye: 'iron' }); g.box(0.06, 0.1, 0.2, { p: [x + 0.12, y + 0.02, 0.22], v: 0.4, dye: 'iron' }); }
  }); block({ b: [-15.95, -12.45, -25, -23.9], y: 2.4 });
  g.at([4.6, 2.4, -20.4], [0, 0.05, 0], (g) => { g.box(1.5, 0.62, 0.9, { p: [0, 0.31, 0], v: [0.22, 0.42], dye: 'wood' }); for (const s of [-1, 1]) g.box(0.12, 0.66, 0.96, { p: [s * 0.6, 0.33, 0], v: 0.5, dye: 'brass' }); g.box(1.3, 0.03, 0.7, { p: [0, 0.65, 0], v: 0.42, dye: 'tyrian' }); g.cyl(0.05, 0.05, 0.6, 8, { p: [-0.2, 0.71, 0.1], r: [0, 0.3, HALF], v: 0.5, dye: 'iron' }); g.box(0.24, 0.1, 0.13, { p: [0.36, 0.71, -0.12], r: [0, 0.6, 0], v: 0.36, dye: 'iron' }); for (let i = 0; i < 4; i++) g.cyl(0.035, 0.035, 0.09, 6, { p: [0.2 + i * 0.1, 0.71, 0.22], v: 0.6, dye: 'brass' }); }); block({ c: [4.6, -20.4, 0.78], y: 2.4 });
  drum(4.6, 2.4, -21.9, 0.46); block({ c: [4.6, -21.9, 0.5], y: 2.4 });
  jar(9.6, 2.4, -24.2, 1.2); jar(10.7, 2.4, -24.1, 0.85, 'crimson'); chest(12.6, 2.4, -24.0, 0.05); jar(1.4, 2.4, -24.2, 1.1, 'verdigris');
  for (const [x, z, a, h] of [[25.6, -23.8, 0.2, 0.7], [25.4, -23.7, 0.9, 1.35], [24.4, -24.3, -0.3, 0.7]]) g.box(1.1, 0.66, 0.8, { p: [x, 2.4 + h - 0.36, z], r: [0, a, 0], v: [0.22, 0.42], dye: 'rag' }); block({ c: [25.2, -24, 1.1], y: 2.4 });
  // the ring: a rack of staves, a post to strike at, a bench along the kerb
  g.at([29.6, -2.7, -6.0], [0, -0.75, 0], (g) => { g.box(2.6, 0.12, 0.5, { p: [0, 0.46, 0], v: [0.2, 0.42], dye: 'wood' }); for (const s of [-1, 1]) g.box(0.24, 0.44, 0.44, { p: [s * 1, 0.22, 0], v: [0.12, 0.3], dye: 'iron' }); }); for (const q of [-0.8, 0, 0.8]) block({ c: [29.6 + q * 0.73, -6.0 + q * 0.68, 0.34], y: -2.7 });
  g.at([31.6, -2.7, 3.6], null, (g) => { g.cyl(0.2, 0.24, 1.9, 9, { p: [0, 0.95, 0], v: [0.2, 0.4], dye: 'wood' }); for (let i = 0; i < 5; i++) g.torus(0.23, 0.07, 6, 12, { p: [0, 0.8 + i * 0.13, 0], r: [HALF, 0, 0], v: 0.44 + (i % 2) * 0.1, dye: 'rag' }); g.cyl(0.05, 0.05, 1.2, 6, { p: [0, 1.5, 0], r: [0, 0.8, HALF], v: 0.44, dye: 'wood' }); g.sph(0.2, 8, 6, { p: [0, 2.0, 0], v: 0.36, dye: 'leather' }); }); block({ c: [31.6, 3.6, 0.36], y: -2.7 });
  // the low hall: the brazier, cushions about it, barrels, and hangings on the broken wall
  { const { x, z } = BRAZIER, y = -2.7; g.cyl(0.6, 0.72, 0.24, 14, { p: [x, y + 0.12, z], v: [0.14, 0.36] }); for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU + 0.4; g.sweep([[x + Math.cos(a) * 0.5, y + 0.2, z + Math.sin(a) * 0.5], [x + Math.cos(a) * 0.36, y + 0.5, z + Math.sin(a) * 0.36], [x + Math.cos(a) * 0.62, y + 0.86, z + Math.sin(a) * 0.62]], 0.08, { sides: 6, v: 0.44, dye: 'brass' }); } g.cyl(0.84, 0.36, 0.34, 16, { p: [x, y + 0.92, z], v: [0.18, 0.46], dye: 'brass' }); g.cyl(0.72, 0.72, 0.06, 16, { p: [x, y + 1.08, z], v: 0.05, dye: 'spire' }); B.flames.push({ x, y: y + 1.12, z, s: 0.95 }); block({ c: [x, z, 0.9], y }); }
  cushion(-7.4, -2.7, 21.4, 'crimson'); cushion(-7.0, -2.7, 22.6, 'cobalt', 0.36); cushion(-12.4, -2.7, 21.4, 'saffron', 0.38);
  for (const [x, z, s] of [[-12.9, 17.7, 1], [-11.8, 17.5, 0.9]]) { g.sweep([[x, -2.7, z], [x, -2.4, z], [x, -2.1, z], [x, -1.7, z]].map((p) => [p[0], -2.7 + (p[1] + 2.7) * s, p[2]]), (t, i) => [0.4, 0.5, 0.5, 0.4][i] * s, { sides: 12, v: [0.2, 0.4], dye: 'wood', capA: true, capB: true }); for (const h of [0.2, 0.8]) g.torus(0.47 * s, 0.04, 5, 14, { p: [x, -2.7 + h * s, z], r: [HALF, 0, 0], v: 0.52, dye: 'brass' }); block({ c: [x, z, 0.5], y: -2.7 }); }
  jar(9.9, -2.7, 27.9, 1.2, 'crimson'); jar(8.9, -2.7, 28.2, 0.8); chest(-3.4, -2.7, 17.5, 0.12); jar(-13.1, -2.7, 28.0, 1.1);
  for (const [z, dye, h] of [[24.4, 'crimson', 2.6], [26.6, 'saffron', 2.2]]) { g.box(0.05, h, 1.3, { p: [-13.86, -2.7 + 3.4 - h / 2, z], v: [0.24, 0.4], dye }); g.box(0.07, 0.1, 1.46, { p: [-13.84, 0.74, z], v: 0.6, dye: 'brass' }); for (let i = 0; i < 3; i++) g.box(0.03, 0.07, 1.1, { p: [-13.82, -0.4 - i * 0.3, z], v: 0.62, dye: 'chalk', ink: 0 }); }
}

// What hangs on the rack by the forge: every epic weapon that has been brought up out of the Gyre. Long arms below, the rest above.
const SLOTS = ['emberglass', 'twiceborn', 'faultline', 'furnace', 'ramshead', 'homeward', 'thunderhead', 'goad', 'thirst', 'nettle', 'canker', 'swarm', 'prism', 'verdict', 'stillness', 'exhale'];
function hook(k) { return -1.4875 + k * 0.425; }
function armRack(B) {
  // (sixteen hooks, and one pair that wants none: it stands on the beam on its own cuffs)
  const box = new THREE.Group(); box.position.set(-14.2, 2.4, -24.3); B.group.add(box); let was = '';
  return (list) => {
    const key = list.join(); if (key === was) return; was = key; box.clear();
    for (const id of list) {
      const i = SLOTS.indexOf(id), E = epicOf(id); if (E && E.type === 'gauntlets') { const m = weaponModel(modelOf({ def: WEAPONS.gauntlets, epic: E })); m.rotation.set(-HALF, 0, PI); m.scale.setScalar(1.4); m.position.set(-0.85, 3.5, 0); box.add(m); }
      if (E && (id === 'ladle' || id === 'sight')) { const m = weaponModel(modelOf({ def: WEAPONS[E.type], epic: E })), long = id === 'ladle'; m.rotation.set(-HALF + (long ? 0.1 : 0), 0, long ? -0.12 : 0); m.scale.setScalar(1.08); m.position.set(...(long ? [2.24, 0.36, 0.2] : [0.62, 3.42, 0.06])); box.add(m); }          // (no hook was left for these two: one leans at the side, one stands on the beam)
      if (i < 0 || !E) continue;
      const m = weaponModel(modelOf({ def: WEAPONS[E.type], epic: E })), pole = E.type === 'spear', low = i < 8;
      m.rotation.set(-HALF, 0, 0); m.scale.setScalar(pole ? 0.86 : low ? 1.12 : 1.05); m.position.set(hook(i % 8), low ? (pole ? 1.25 : 0.56) : 2.34, 0.26); box.add(m);
    }
  };
}

// ================================================================== light and water
function waters(B) {
  const disc = new THREE.CircleGeometry(3.35, 48).rotateX(-HALF), pool = new THREE.Mesh(disc, water(0)); pool.position.y = 0.52; B.group.add(pool); B.pool = pool;
  const run = new THREE.Mesh(new THREE.PlaneGeometry(9.0, 0.92).rotateX(-HALF), water(1)); run.position.set(8.05 * Math.SQRT1_2, 0.03, 8.05 * Math.SQRT1_2); run.rotation.y = -PI / 4; B.group.add(run);
  const fall = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 24), water(2)); fall.position.set(12.62 * Math.SQRT1_2, -11.96, 12.62 * Math.SQRT1_2); fall.rotation.y = PI / 4; fall.renderOrder = 2; B.group.add(fall);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(260, 260).rotateX(-HALF), water(3)); sea.position.y = DEEP; B.group.add(sea);
  B.halo = glowSprite(11, 0.3, ACCENT.boon.mid); B.halo.position.set(0, 1.4, 0); B.group.add(B.halo);
}
// The desert at the end of the day, painted on a cloth that hangs behind the way out.
function daylight(B) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 512; const c = cv.getContext('2d');
  const sky = c.createLinearGradient(0, 0, 0, 330); for (const [t, h] of [[0, '#2f7a86'], [0.42, '#8fb8a4'], [0.72, '#f3c98e'], [1, '#ffe7b8']]) sky.addColorStop(t, h); c.fillStyle = sky; c.fillRect(0, 0, 512, 512);
  c.fillStyle = '#fff3d0'; c.beginPath(); c.arc(352, 186, 34, 0, TAU); c.fill(); c.fillStyle = '#c9d8bf'; c.beginPath(); c.arc(150, 120, 58, 0, TAU); c.fill(); c.fillStyle = '#8fb8a4'; c.beginPath(); c.arc(172, 108, 56, 0, TAU); c.fill();
  c.fillStyle = '#b98a7c'; for (const [x, w, h] of [[60, 26, 120], [96, 18, 84], [430, 30, 150], [470, 20, 96], [250, 14, 60]]) { c.beginPath(); c.moveTo(x - w, 340); c.lineTo(x - w * 0.5, 340 - h); c.lineTo(x + w * 0.2, 340 - h * 1.06); c.lineTo(x + w, 340); c.fill(); }
  const dune = (y, a, hex, edge) => { c.fillStyle = hex; c.beginPath(); c.moveTo(0, 512); c.lineTo(0, y + a); c.bezierCurveTo(120, y - a, 210, y + a * 1.5, 300, y); c.bezierCurveTo(390, y - a * 1.4, 440, y + a, 512, y - a * 0.6); c.lineTo(512, 512); c.fill(); c.lineWidth = 3; c.strokeStyle = edge; c.stroke(); };
  dune(330, 16, '#e2a264', '#ffdf9e'); dune(372, 26, '#cf8450', '#f8c582'); dune(428, 30, '#a45a42', '#e09a62'); dune(478, 22, '#6d3b3c', '#a86a50');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.CircleGeometry(3.95, 48), faded(new THREE.MeshBasicMaterial({ map: tex }))); m.position.set(WAYOUT.x, WAYOUT.y + 3.5, -25.12); B.group.add(m);
  const g = glowSprite(17, 0.26, 0xffc88a); g.position.set(WAYOUT.x + 0.6, WAYOUT.y + 3.2, -23.6); B.group.add(g); B.sun = g;
}
// Two shafts of light from the pit overhead: hardly there, but for the dust in them.
function shafts(B) {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128; const c = cv.getContext('2d'), I = c.createImageData(64, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) { const k = Math.abs(x / 31.5 - 1), a = (1 - k * k) ** 1.6 * (0.62 + 0.38 * (1 - y / 127)) * Math.min(1, y / 30); I.data.set([255, 255, 255, a * 255], (y * 64 + x) * 4); }
  c.putImageData(I, 0, 0); const tex = new THREE.CanvasTexture(cv); B.shafts = [];
  for (const [x, z] of GRATES) {
    const mat = MAT.glow(0.34, 0xffe8bc, true); mat.map = tex; const m = toned(new THREE.Mesh(new THREE.PlaneGeometry(3.5, 15), mat), 0xffe8bc);
    m.position.set(x, 7.4, z); m.rotation.y = PI / 4; m.renderOrder = 5; B.group.add(m); B.shafts.push(m);
  }
}

// ================================================================== the hall itself
let B = null, away = [];
const _v = new THREE.Vector3();
export const Blind = {
  get on() { return !!B && B.group.visible; },
  get group() { return B.group; },
  // Built when it is first needed. While it is there, everything of the pit but the lights, the sparks and the gladiator is put away.
  get made() { return !!B; },
  get hoist() { return B.hoist; },
  hang(list) { B.arms(list); },
  make() { if (!B) B = build(); },
  enter(keep) {
    this.make();
    away = gfx.scene.children.filter((o) => o.visible && o !== B.group && !o.isLight && !keep.has(o) && !o.userData.everywhere && o !== gfx.sun.target); for (const o of away) o.visible = false;      // whatever is hidden already looks after itself
    B.group.visible = true; B.sunAt = gfx.sun.position.clone();
    for (const f of B.flames) f.lamp = Lights.add(f.x, f.y + 0.5, f.z, { r: 3.4 + f.s * 4.6, power: 0.75 + f.s * 0.4, flicker: 0.28, keep: true, below: true });
    B.wet = Lights.add(0, 1.6, 0, { r: 9.5, power: 0.75, color: ACCENT.boon.mid, keep: true, below: true }); B.day = Lights.add(WAYOUT.x, 5.2, -22.6, { r: 11, power: 0.95, color: 0xffb870, keep: true, below: true }); B.dayG = Lights.add(-34.6, 10.4, 0, { r: 7.5, power: 0.8, color: 0xffd8a0, keep: true, below: true });
    B.drop = 1.5;
  },
  leave() {
    if (!this.on) return;
    B.group.visible = false; hole.value.w = 0;
    for (const o of away) o.visible = true; away = [];
    gfx.sun.position.copy(B.sunAt); gfx.sun.target.position.set(0, 0, 0);
    for (const f of B.flames) if (f.lamp) { f.lamp.dead = true; f.lamp = null; } for (const l of [B.wet, B.day, B.dayG]) if (l) l.dead = true;
  },
  // p: whoever the picture is about. drip(): called when a drop falls into the Well
  update(dt, p, drip) {
    B.t += dt; const t = B.t;
    for (const f of B.flames) f.glow.material.opacity = 0.3 + (Math.sin(t * 13 + f.ph) * 0.14 + Math.sin(t * 23.7 + f.ph * 2) * 0.1) * 0.45;
    B.drop += dt; if (B.drop > 3.4) { B.drop = 0; if (drip) drip(); } B.pool.material.uniforms.uDrop.value = B.drop;
    B.halo.material.opacity = 0.2 + 0.1 * Math.exp(-B.drop * 1.4) + 0.02 * Math.sin(t * 1.1); B.wet.power = 0.4 + 0.45 * Math.exp(-B.drop * 1.2);
    B.root.rotation.z = Math.sin(t * 0.23) * 0.006; B.sun.material.opacity = 0.25 + 0.02 * Math.sin(t * 0.7);
    // the light comes in over the left shoulder of whoever looks: tops bright, one side half lit, the other dark. Its shadows go along with them
    gfx.sun.target.position.set(p.x, p.y, p.z); gfx.sun.position.set(p.x - 38, p.y + 62, p.z + 24);
  },
  // once the camera stands: the hole in whatever is before them
  look(p, dt) { const c = gfx.camera; c.updateMatrixWorld(); sill.value = p.y + 1.3; _v.set(p.x, p.y + 0.9, p.z).applyMatrix4(c.matrixWorldInverse); hole.value.set(_v.x, _v.y, _v.z, damp(hole.value.w, 1.75, 6, dt)); },
};
