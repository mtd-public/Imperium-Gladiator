// How the Gyre looks. Its plan (gyremap.js) says where the floors, walls and edges are; here each of its places gets
// its own stone, its own light and its own things. Walls, kerbs and the sides of the floors are laid out by themselves along
// that plan, from a few pieces for every place; whatever is there only once stands where it was put by hand.
//
//   the Cistern   sea-green stone and black water          the Foundry   burnt rock, brass, and a lake of fire
//   the Rib Road  a dead worm, longer than a street        the Warren    husk and thread, and something violet inside
//   the Root      where the Eye goes down into the ground: bronze, gold, and very little light
//   the Pens      black wood and iron bars over beaten earth, hides hung up to dry, and something behind every bar
//   the Dust Works    a desert under the ground: sandstone, dunes, copper and glass, and amber over all of it (dustworks.js)          the Spire    the top of everything (spire.js)
//   the Blight    pale stone that has gone soft, hoses and flasks, a lake of poison, and what grows in it; and a round floor with a moat of it, for its children

import { THREE, Geo, MAT, gfx, glowSprite, archFrameShape, dyeId, Twins, setFume } from '../core/gfx.js';
import { ACCENT, FUMES } from '../config.js';
import { clamp01, lerp, makeRng, smooth, TAU, damp } from '../core/util.js';
import { painted, lensShape } from './arena.js';
import { Pens } from './floortex.js';
import { scarred } from './scars.js';
import { hole, sill, across, flank, stair, lamp, wall, slab } from './blind.js';
import { waterMaterial, pourMaterial, mirePool, mireRing, mireTide, mirePour, setMire, TIDE } from './waters.js';
import { makeCaps } from './caps.js';
import { landmarks, Sheaf, POURS, DROWNED, GAZE, makePods, makeCamp, makeCasket, makeGate, makeIris, makeLever, makeLift, makeLids, makeCage, makeShaft, makeCapstan } from './gyrethings.js';
import { desert, retortFloor, dustBay, dustKerb, dustDoor, dustColumn, dustThings, makeDream } from './dustworks.js';
import { makeSpire, makeShutter, slate, controlFloor, lensFloor } from './spire.js';
import { makeCrown, crownFloor } from './crown.js';
import { standingFire, Lights, lavaMaterial } from '../core/sprites.js';
import { byId, AREAS, CISTERN, RIBS, FOUNDRY, WARREN, ROOT, PENS, BLIGHT, DUST, SPIRE, FLOORS, SOLIDS, PILLARS, POOLS, BASINS, FIRES, CASKETS, GATES, LEVERS, CAGES, CAPSTAN, draw, groundAt, floorAt, maskAt, mireAt, clear, VOID, LAVA_Y, POOL_Y } from './gyremap.js';

const PI = Math.PI, HALF = PI / 2, TILE = 16;

// ================================================================== the ground
// A pavement for every place, each a square of sixteen metres that fits onto itself on every side; and after them the few that
// single floors have for themselves.
const wrap = (fn) => { for (const dx of [0, -TILE, TILE]) for (const dz of [0, -TILE, TILE]) fn(dx, dz); };
function canvas(size, v, span = TILE) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d');
  g.fillStyle = v; g.fillRect(0, 0, size, size); g.scale(size / span, size / span); g.lineCap = g.lineJoin = 'round'; return [cv, g];
}
function done(cv) { const t = Pens.finish(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(8, gfx.renderer.capabilities.getMaxAnisotropy()); return t; }
// Courses of cut stone. A stone that crosses the edge of the square is laid twice, and is the same stone both times.
function coursed(g, rng, rows, v, hues, lens, marks = 0, along = false) {
  const h = TILE / rows, spots = [];
  for (let r = 0; r < rows; r++) {
    let u = rng.range(0, 2); const end = u + TILE;
    while (u < end - 0.05) {
      let l = rng.range(lens[0], lens[1]); if (end - u - l < lens[0] * 0.8) l = end - u;
      const seed = rng.int(1, 1e9), tone = v * rng.range(0.84, 1.18), hue = hues[rng.int(0, hues.length - 1)], mark = rng.chance(marks) ? Pens.CUTS[rng.int(0, Pens.CUTS.length - 1)] : null;
      for (const s of [0, -TILE]) { if (u + s + l < -0.3 || u + s > TILE + 0.3) continue; const q = makeRng(seed), [a, b] = [u + s, u + s + l]; Pens.stone(g, q, along ? slab(q, r * h, (r + 1) * h, a, b, 0.07) : slab(q, a, b, r * h, (r + 1) * h, 0.07), tone, hue, 1, mark); }
      spots.push(along ? [r * h, u] : [u, r * h]); u += l;
    }
  }
  return spots;
}
function* pavements(size) {
  const { g8, hued, soft, growth, HUES, GOLD } = Pens, out = [];
  const blot = (g, rng, n, r0, r1, col, clear) => { for (let i = 0; i < n; i++) { const x = rng() * TILE, z = rng() * TILE, r = rng.range(r0, r1), c = col(i); wrap((dx, dz) => soft(g, x + dx, z + dz, r, c, clear(i))); } };
  { // the Cistern: wet stone, moss in the joints
    const rng = makeRng(31), [cv, g] = canvas(size, hued(0.1, '#1c4a52', 1, 1.3)), spots = coursed(g, rng, 8, 0.4, HUES, [1.6, 3.4], 0.13);
    blot(g, rng, 14, 1, 2.6, () => hued(0.12, '#0c3a44', 0.4, 1.3), () => hued(0.12, '#0c3a44', 0, 1.3));
    for (const [x, z] of spots) if (rng.chance(0.2)) { const s = rng.int(1, 1e9), r = rng.range(0.2, 0.55); wrap((dx, dz) => growth(g, makeRng(s), x + dx, z + dz, r)); }
    out.push(done(cv));
  }
  yield;
  { // the Rib Road: sand, blown over whatever is under it
    const rng = makeRng(47), [cv, g] = canvas(size, hued(0.5, '#a07a68', 1, 0.8));
    blot(g, rng, 34, 1.2, 4.2, (i) => (i % 3 ? hued(0.66, ['#d0a888', '#dcc09c'][i % 2], 0.26, 0.7) : hued(0.3, '#5a4a78', 0.3, 0.85)), (i) => (i % 3 ? hued(0.66, ['#d0a888', '#dcc09c'][i % 2], 0, 0.7) : hued(0.3, '#5a4a78', 0, 0.85)));
    const k = TAU / TILE, wave = (x, c) => c + 0.5 * Math.sin(x * k + c * k * 2) + 0.2 * Math.sin(x * k * 3 + c * k * 3 + 1.3), bare = (x, c) => 0.5 + 0.5 * Math.sin(x * k * 2 + c * k * 3) * Math.cos(c * k * 2 - x * k) + 0.2 * Math.sin(x * k * 5 - c * k * 4);
    for (let i = 0; i < 24; i++) { const c = (i / 24) * TILE; for (const [o, v, a, w, h] of [[0.13, 0.3, 0.34, 0.2, '#6a4a6a'], [-0.05, 0.84, 0.36, 0.085, '#f4dcc0']]) { let last = null; for (let x = -0.3; x <= TILE + 0.3; x += 0.2) { const q = clamp01((bare(x, c) - 0.42) * 3), p = [x, wave(x, c) + o]; if (last && q > 0.05) for (const dz of [0, TILE, -TILE]) { g.strokeStyle = hued(v, h, a * q, 0.6); g.lineWidth = w * q; g.beginPath(); g.moveTo(last[0], last[1] + dz); g.lineTo(p[0], p[1] + dz); g.stroke(); } last = p; } } }
    for (let i = 0; i < 110; i++) { const x = rng() * TILE, z = rng() * TILE, s = rng.range(0.03, 0.13), hex = ['#e8d8b0', '#cbb48c', '#8a6a5a', '#e8d8b0'][i % 4], a = rng() * 3; wrap((dx, dz) => { g.fillStyle = g8(0.12, 0.5); g.beginPath(); g.ellipse(x + dx + s * 0.8, z + dz + s * 0.4, s, s * 0.7, 0, 0, TAU); g.fill(); g.fillStyle = hued(i % 4 === 2 ? 0.36 : 0.76, hex, 1, 1); g.beginPath(); g.ellipse(x + dx, z + dz, s * 1.2, s * 0.6, a, 0, TAU); g.fill(); }); }
    out.push(done(cv));
  }
  yield;
  { // the Foundry: slabs of burnt rock between iron straps, and slag
    const rng = makeRng(59), [cv, g] = canvas(size, hued(0.07, '#3a1a18', 1, 1.2));
    coursed(g, rng, 5, 0.33, [['#8a6a68', 0.8], ['#7a5a5e', 0.9], ['#9a7460', 0.9], ['#6a6a78', 0.7]], [2.2, 4.4], 0);
    for (const z of [0, 6.4, 12.8]) for (const dz of [0, TILE]) { g.fillStyle = g8(0.05, 0.9); g.fillRect(-1, z + dz - 0.24, 18, 0.52); g.fillStyle = hued(0.36, '#8a5a3a', 1, 1); g.fillRect(-1, z + dz - 0.22, 18, 0.4); g.fillStyle = hued(0.52, '#c8925a', 1, 1); g.fillRect(-1, z + dz - 0.22, 18, 0.08); for (let i = 0; i < 16; i++) { g.fillStyle = g8(0.1, 0.8); g.beginPath(); g.arc(i + 0.54, z + dz + 0.02, 0.09, 0, TAU); g.fill(); g.fillStyle = hued(0.62, '#d8a86a', 1, 1); g.beginPath(); g.arc(i + 0.5, z + dz - 0.02, 0.075, 0, TAU); g.fill(); } }
    blot(g, rng, 22, 0.8, 2.6, () => g8(0.03, 0.42), () => g8(0.03, 0));
    out.push(done(cv));
  }
  yield;
  { // the Warren: something grew over the floor, and dried: long folds, and hollow cells between them
    const rng = makeRng(67), [cv, g] = canvas(size, hued(0.3, '#6a5668', 1, 1)), k = TAU / TILE;
    blot(g, rng, 24, 1.2, 3.6, (i) => hued(i % 2 ? 0.42 : 0.17, i % 2 ? '#a08a78' : '#3c2650', 0.4), (i) => hued(i % 2 ? 0.42 : 0.17, i % 2 ? '#a08a78' : '#3c2650', 0));
    for (let i = 0; i < 16; i++) for (const [o, v, w, a, h] of [[0.12, 0.09, 0.26, 0.8, '#2a1838'], [0, 0.44, 0.17, 1, '#a8907c'], [-0.045, 0.66, 0.05, 0.9, '#e0c8a0']]) for (const dz of [0, TILE, -TILE]) { g.strokeStyle = hued(v, h, a); g.lineWidth = w; g.beginPath(); for (let x = -0.5; x <= 16.5; x += 0.25) g.lineTo(x, dz + o + i + 0.62 * Math.sin(x * k + i * 0.9) + 0.26 * Math.sin(x * k * 3 + i * 2.1)); g.stroke(); }
    for (let i = 0; i < 30; i++) { const x = rng() * TILE, z = rng() * TILE, r = rng.range(0.2, 0.55), a = rng() * 3; wrap((dx, dz) => { for (const [q, v, h] of [[1.25, 0.5, '#b09a84'], [1, 0.08, '#28143a'], [0.62, 0.16, '#5a2a78']]) { g.fillStyle = hued(v, h, 1, 1.2); g.beginPath(); g.ellipse(x + dx, z + dz, r * q, r * q * 0.66, a, 0, TAU); g.fill(); } }); }
    out.push(done(cv));
  }
  yield;
  { // the Root: great dark slabs, a border of gold about each, no two filled alike
    const rng = makeRng(73), [cv, g] = canvas(size, hued(0.06, '#101a30', 1, 1.2));
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const x = i * 4, z = j * 4; Pens.stone(g, rng, slab(rng, x, x + 4, z, z + 4, 0.08), 0.27 * rng.range(0.88, 1.12), [['#5a7086', 1], ['#5f7a80', 1], ['#6a6480', 0.9]][(i * 3 + j) % 3], 1);
      g.save(); g.translate(x + 2, z + 2); const line = (w, v) => { g.lineWidth = w; g.strokeStyle = hued(v, GOLD, 1, 1.15); };
      line(0.1, 0.42); g.strokeRect(-1.62, -1.62, 3.24, 3.24); line(0.035, 0.68); g.strokeRect(-1.66, -1.66, 3.24, 3.24);
      const kind = (i * 5 + j * 3) % 4;
      for (const [w, v, o] of [[0.13, 0.08, 0.05], [0.09, 0.44, 0]]) { line(w, v); g.save(); g.translate(o, o); g.beginPath(); if (kind === 0) { for (const r of [0.5, 0.86, 1.22]) { g.moveTo(r, 0); g.arc(0, 0, r, 0, TAU); } } else if (kind === 1) { for (let q = -2; q <= 2; q++) { g.moveTo(q * 0.5, -1.2); g.lineTo(q * 0.5, 1.2); } } else if (kind === 2) { g.moveTo(-1.3, 0); g.quadraticCurveTo(0, -1.15, 1.3, 0); g.quadraticCurveTo(0, 1.15, -1.3, 0); g.moveTo(0.4, 0); g.arc(0, 0, 0.4, 0, TAU); } else { for (const r of [0.45, 0.9, 1.3]) g.rect(-r, -r, r * 2, r * 2); } g.stroke(); g.restore(); }
      g.restore();
    }
    blot(g, rng, 14, 1, 3, () => g8(0.02, 0.4), () => g8(0.02, 0));
    out.push(done(cv));
  }
  yield;
  const line = (g, x, z, a, l, w, col, bend = 0) => wrap((dx, dz) => { const c = Math.cos(a) * l, s = Math.sin(a) * l; g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x + dx - c, z + dz - s); g.quadraticCurveTo(x + dx - s * bend, z + dz + c * bend, x + dx + c, z + dz + s); g.stroke(); });
  // Straw: a wisp here, a trampled heap there.
  const straw = (g, rng, heaps, each) => { for (let h = 0; h < heaps; h++) { const X = rng() * TILE, Z = rng() * TILE, R = rng.range(0.5, 2.1), way = rng() * 3; for (let i = 0; i < each; i++) { const b = rng() * TAU, r = Math.sqrt(rng()) * R, v = rng.range(0.52, 0.9), a = way + rng.range(-0.9, 0.9), l = rng.range(0.13, 0.36), x = X + Math.cos(b) * r, z = Z + Math.sin(b) * r, q = rng.range(-0.3, 0.3); line(g, x + 0.03, z + 0.04, a, l, 0.06, hued(0.12, '#3a1c1c', 0.55), q); line(g, x, z, a, l, 0.042, hued(v, ['#e8c06a', '#f2d88c', '#c8984a'][i % 3], 1, 1.1), q); } } };
  // What four claws leave: long furrows side by side, each with a bright edge.
  const clawed = (g, rng, n, dark, lit) => { for (let i = 0; i < n; i++) { const x = rng() * TILE, z = rng() * TILE, a = rng() * TAU, l = rng.range(0.45, 0.95), q = rng.range(-0.25, 0.25), f = rng.int(3, 4); for (let k = 0; k < f; k++) { const o = (k - (f - 1) / 2) * 0.21, u = x - Math.sin(a) * o, w = z + Math.cos(a) * o, e = l * (1 - Math.abs(k - (f - 1) / 2) * 0.16); line(g, u + 0.03, w + 0.045, a, e, 0.05, lit, q); line(g, u, w, a, e, 0.085, dark, q); } } };
  { // the Pens: small setts, sunk in earth that has been trodden for a hundred years, and straw
    const rng = makeRng(83), [cv, g] = canvas(size, hued(0.13, '#40282a', 1, 0.9));
    coursed(g, rng, 14, 0.41, [['#a07a58', 0.72], ['#8c6c56', 0.72], ['#a88862', 0.7], ['#786256', 0.7], ['#86746a', 0.55]], [0.8, 1.7], 0);
    blot(g, rng, 30, 0.7, 2.3, (i) => hued(i % 3 ? 0.27 : 0.2, i % 3 ? '#74523e' : '#48302e', 0.82, 0.8), (i) => hued(i % 3 ? 0.27 : 0.2, i % 3 ? '#74523e' : '#48302e', 0, 0.8));
    clawed(g, rng, 9, hued(0.1, '#30141a', 0.9), hued(0.56, '#d09a6c', 0.8));
    straw(g, rng, 15, 26); straw(g, rng, 60, 2);
    out.push(done(cv));
  }
  yield;
  { // the Blight: flags of pale stone that swell and split, a crust that has spread over them in rings, and threads from one to the next
    const rng = makeRng(97), [cv, g] = canvas(size, hued(0.11, '#241434', 1, 1.1));
    coursed(g, rng, 6, 0.5, [['#b4b088', 0.62], ['#a49c84', 0.5], ['#988ca0', 0.55], ['#beb87c', 0.7], ['#8c7c98', 0.6]], [1.7, 3.3], 0);
    blot(g, rng, 26, 0.8, 2.8, (i) => (i % 3 ? hued(0.19, '#3a2450', 0.46, 1) : hued(0.72, '#d8d48c', 0.34, 0.9)), (i) => (i % 3 ? hued(0.19, '#3a2450', 0, 1) : hued(0.72, '#d8d48c', 0, 0.9)));
    for (let i = 0; i < 15; i++) {                                         // each ring a year, and none of them quite round
      const x = rng() * TILE, z = rng() * TILE, R = rng.range(0.35, 1.15), n = Math.round(R * 5) + 2, p = rng() * 9, bits = [];
      for (let k = 0; k < n; k++) { const r = R * (1 - k / n), a0 = rng() * TAU, a1 = a0 + rng.range(3.4, 5.6); bits.push([r, a0, a1]); }
      wrap((dx, dz) => { soft(g, x + dx, z + dz, R * 1.15, hued(0.74, '#dcd68e', 0.5, 0.9), hued(0.74, '#dcd68e', 0, 0.9)); for (const [r, a0, a1] of bits) for (const [o, v, h, w] of [[0.035, 0.24, '#4a2c54', 0.05], [0, 0.86, '#f2ecae', 0.055]]) { g.strokeStyle = hued(v, h, 0.9, 0.9); g.lineWidth = w; g.beginPath(); for (let q = 0; q <= 18; q++) { const a = a0 + ((a1 - a0) * q) / 18, e = r * (1 + 0.09 * Math.sin(a * 3 + p) + 0.05 * Math.sin(a * 7 + p * 2)); g.lineTo(x + dx + o + Math.cos(a) * e, z + dz + o + Math.sin(a) * e * 0.92); } g.stroke(); } });
    }
    for (let i = 0; i < 54; i++) { const x = rng() * TILE, z = rng() * TILE, a = rng() * TAU, l = rng.range(0.5, 1.5), q = rng.range(-0.5, 0.5); line(g, x + 0.03, z + 0.04, a, l, 0.055, hued(0.14, '#2c1640', 0.75), q); line(g, x, z, a, l, 0.03, hued(0.6, '#b07c90', 0.95, 1.1), q); }
    for (let i = 0; i < 46; i++) { const x = rng() * TILE, z = rng() * TILE, r = rng.range(0.06, 0.2); wrap((dx, dz) => { g.fillStyle = hued(0.13, '#2c1640', 0.8); g.beginPath(); g.ellipse(x + dx + r * 0.3, z + dz + r * 0.34, r * 1.1, r, 0, 0, TAU); g.fill(); g.fillStyle = hued(0.62, '#c4bc7c', 1, 1); g.beginPath(); g.ellipse(x + dx, z + dz, r, r * 0.92, 0, 0, TAU); g.fill(); g.fillStyle = hued(0.94, '#fbf6cc', 1, 1); g.beginPath(); g.ellipse(x + dx - r * 0.32, z + dz - r * 0.2, r * 0.3, r * 0.2, 0.6, 0, TAU); g.fill(); }); }
    out.push(done(cv));
  }
  yield;
  { // the Dust Works: sand, the old paving where the wind has cleared it, and what has been spilt on both
    const [cv, g] = canvas(size, hued(0.74, '#dfbd92', 1, 0.55)); desert(g, makeRng(21), TILE, wrap); out.push(done(cv));
  }
  yield;
  { const [cv, g] = canvas(size, '#07080f'); slate(g, makeRng(14)); out.push(done(cv)); }          // the Spire, where it has no painting of its own
  { // and where they are broken: deep sand, never level, that has been bled on
    const rng = makeRng(89), [cv, g] = canvas(size, hued(0.52, '#b89464', 1, 0.62));
    blot(g, rng, 30, 1.1, 3.8, (i) => hued(i % 3 ? 0.66 : 0.36, i % 3 ? '#d8b87c' : '#7c5a54', 0.36, 0.66), (i) => hued(i % 3 ? 0.66 : 0.36, i % 3 ? '#d8b87c' : '#7c5a54', 0, 0.66));
    blot(g, rng, 5, 0.5, 1.3, () => hued(0.24, '#7c1c22', 0.5, 1.2), () => hued(0.24, '#7c1c22', 0, 1.2));
    for (let i = 0; i < 230; i++) { const x = rng() * TILE, z = rng() * TILE, a = rng() * TAU, r = rng.range(0.1, 0.24); wrap((dx, dz) => { g.strokeStyle = hued(0.76, '#f0c88c', 0.75, 1); g.lineWidth = 0.05; g.beginPath(); g.arc(x + dx, z + dz + 0.05, r, a, a + 2.5); g.stroke(); g.strokeStyle = hued(0.32, '#7a4438', 0.85, 1); g.lineWidth = 0.075; g.beginPath(); g.arc(x + dx, z + dz, r, a, a + 2.5); g.stroke(); }); }
    clawed(g, rng, 17, hued(0.3, '#74403a', 0.95), hued(0.8, '#f4d298', 0.9)); straw(g, rng, 26, 2);
    out.push(done(cv));
  }
  yield;
  out.push(cradle(Math.round(size * 1.5)));
  yield;
  { const [cv, g] = canvas(Math.round(size * 1.5), '#120c14', OWN.retort[2]); g.translate(OWN.retort[2] / 2, OWN.retort[2] / 2); retortFloor(g, makeRng(21)); out.push(done(cv)); }
  for (const [id, fn, seed] of [['control', controlFloor, 14], ['projection', lensFloor, 5], ['crown', crownFloor, 6]]) { yield; const S = OWN[id][2], [cv, g] = canvas(Math.round(size * 1.25), '#07080f', S); g.translate(S / 2, S / 2); fn(g, makeRng(seed)); out.push(done(cv)); }
  return out;
}
// The floor of the Cradle, one painting for the whole of it: a mouth, laid in flags, ring within ring, with four lips in the middle. A groove runs
// round it, set with teeth, and whatever lies outside of that has been under the poison many a time (young.js).
export const TIDEMARK = 7.4;
function cradle(size) {
  const { g8, hued, soft, stone, block, cut, GOLD } = Pens, rng = makeRng(131), S = OWN.cradle[2], [cv, g] = canvas(size, hued(0.1, '#241434', 1, 1.1), S), R1 = byId.cradle.D[2], polar = (r, a) => [Math.cos(a) * r, Math.sin(a) * r];
  g.translate(S / 2, S / 2); const wet = [['#8f8a6e', 0.55], ['#7c6f80', 0.6], ['#96906a', 0.6], ['#73688a', 0.6]], dry = [['#c2bc94', 0.62], ['#b0a88c', 0.5], ['#a296a8', 0.55], ['#c8c084', 0.68]];
  for (const [r0, r1, n, v, hues] of [[3.75, 5.45, 15, 0.56, dry], [5.45, 7.12, 19, 0.52, dry], [7.72, 9.4, 24, 0.33, wet], [9.4, 11.5, 28, 0.27, wet]]) { const o = rng() * TAU; for (let i = 0; i < n; i++) stone(g, rng, block(rng, r0, r1, o + (i / n) * TAU, o + ((i + 1) / n) * TAU, 0.05), v * rng.range(0.86, 1.16), hues[rng.int(0, 3)], 1); }
  // what the poison leaves behind when it runs back: a crust, line within line, and a dark tongue in every joint
  for (let k = 0; k < 4; k++) { const r = 7.95 + k * 0.72, p = rng() * 9, w = (a) => r + 0.16 * Math.sin(a * 5 + p) + 0.1 * Math.sin(a * 13 + p * 2) + 0.05 * Math.sin(a * 31 + p); for (const [o, v, h, l, q] of [[0.05, 0.14, '#2c1640', 0.1, 0.55], [0, 0.72 - k * 0.09, '#d8d08c', 0.05, 0.75]]) { g.strokeStyle = hued(v, h, q, 1); g.lineWidth = l; g.beginPath(); for (let i = 0; i <= 260; i++) { const a = (i / 260) * TAU; g.lineTo(...polar(w(a) + o, a)); } g.stroke(); } }
  for (let i = 0; i < 40; i++) { const a = rng() * TAU, r = rng.range(8, 11), [x, y] = polar(r, a), s = rng.range(0.4, 1.3); soft(g, x, y, s, hued(0.1, '#2c1640', 0.5), hued(0.1, '#2c1640', 0)); }
  for (let i = 0; i < 90; i++) { const a = rng() * TAU, [x, y] = polar(rng.range(7.9, 11), a), s = rng.range(0.03, 0.11); g.fillStyle = hued(0.12, '#2c1640', 0.8); g.beginPath(); g.arc(x + 0.03, y + 0.03, s * 1.15, 0, TAU); g.fill(); g.fillStyle = hued(0.8, '#ece6a8', 1, 1); g.beginPath(); g.arc(x, y, s, 0, TAU); g.fill(); }
  // the groove, and its teeth: they point outwards, as the teeth of their mothers point in
  for (const [r, w, v, h] of [[7.42, 0.6, 0.06, '#1c1030'], [7.42, 0.46, 0.2, '#4a3a58'], [7.2, 0.13, 0.62, GOLD], [7.66, 0.07, 0.5, GOLD]]) { g.strokeStyle = hued(v, h, 1, 1.15); g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); }
  for (let i = 0; i < 72; i++) { const a = (i / 72) * TAU, long = i % 3 ? 0.3 : 0.46, b = 0.026; for (const [o, v, h, k] of [[0.035, 0.05, '#1c1030', 1.15], [0, 0.88, '#f2ecd0', 1]]) { g.fillStyle = hued(v, h, 1, 0.8); g.beginPath(); g.moveTo(...polar(7.24, a - b * k + o * 0.2)); g.quadraticCurveTo(...polar(7.45, a - b * 0.7), ...polar(7.24 + long * k, a + 0.012 + o * 0.2)); g.quadraticCurveTo(...polar(7.42, a + b * 0.9), ...polar(7.24, a + b * k + o * 0.2)); g.fill(); } }
  // The mouth, as one sees it who stands before it: four lips thrown wide, and the throat.
  g.fillStyle = hued(0.07, '#1c1030', 1, 1.2); g.beginPath(); g.arc(0, 0, 3.62, 0, TAU); g.fill();
  for (const [r, w, v] of [[3.56, 0.13, 0.6], [3.36, 0.05, 0.44]]) { g.strokeStyle = hued(v, GOLD, 1, 1.15); g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); }
  const fang = (x, y, a, w, l) => { for (const [o, v, h] of [[0.045, 0.06, '#2c1030'], [0, 0.93, '#f6f0d4']]) { g.fillStyle = hued(v, h, 1, 0.8); g.beginPath(); g.moveTo(x + o - Math.sin(a) * w, y + o + Math.cos(a) * w); g.quadraticCurveTo(x + o + Math.cos(a) * l * 0.5 - Math.sin(a) * w * 0.7, y + o + Math.sin(a) * l * 0.5 + Math.cos(a) * w * 0.7, x + o + Math.cos(a) * l, y + o + Math.sin(a) * l); g.lineTo(x + o + Math.sin(a) * w, y + o - Math.cos(a) * w); g.closePath(); g.fill(); } };
  for (let k = 0; k < 4; k++) {
    const m = (k / 4) * TAU + PI / 4, c = Math.cos(m), q = Math.sin(m), wide = (t) => 1.04 * (t < 0.42 ? 0.58 + 0.42 * Math.sin((t / 0.42) * HALF) : Math.max(0, 1 - ((t - 0.42) / 0.58) ** 2) ** 0.8), edge = (t, s) => { const l = 0.95 + 2.3 * t, w = s * wide(t); return [c * l - q * w, q * l + c * w]; }, P = [];
    for (let i = 0; i <= 26; i++) P.push(edge(i / 26, 1)); for (let i = 25; i >= 0; i--) P.push(edge(i / 26, -1));
    stone(g, rng, P, 0.36, ['#a8505e', 1.05], 1);
    g.save(); g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); g.clip();
    for (const s of [-0.8, 0.8]) { g.strokeStyle = hued(0.16, '#5a1f38', 0.55, 1); g.lineWidth = 0.2; g.beginPath(); for (let i = 0; i <= 24; i++) g.lineTo(...edge(i / 24, s * 1.12)); g.stroke(); }          // the flesh thickens towards its edge
    for (const s of [-0.3, 0, 0.3]) cut(g, 0.045, () => { g.beginPath(); for (let i = 0; i <= 12; i++) { const t = (i / 12) * (s ? 0.42 : 0.6); g.lineTo(...edge(t, s * (0.7 + t))); } });
    g.restore();
    // two rows of teeth along its edges, bent in towards the throat, a claw at the tip
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { const t = 0.16 + i * 0.105, [x, y] = edge(t, s * 0.8); fang(x, y, m + PI - s * 1.05, 0.105 - i * 0.006, 0.36 - i * 0.022); }
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const t = 0.3 + i * 0.16, [x, y] = edge(t, s * 0.36); fang(x, y, m + PI - s * 0.5, 0.07, 0.23); }
    fang(...edge(0.965, 0), m, 0.13, 0.36);
  }
  for (const [r, v, h] of [[1.16, 0.05, '#140a24'], [1.1, 0.42, '#a8505e'], [0.92, 0.5, GOLD], [0.82, 0.05, '#140a24'], [0.46, 0.17, '#4a2450'], [0.27, 0.04, '#140a24']]) { g.fillStyle = hued(v, h, 1, 1.15); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); }
  for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU + 0.1; fang(Math.cos(a) * 0.98, Math.sin(a) * 0.98, a + PI, 0.085, i % 2 ? 0.27 : 0.4); }
  // and what the young have scraped into it, coming in from every side: furrows, three and three
  for (let i = 0; i < 19; i++) { const a = (i / 19) * TAU + rng.range(-0.12, 0.12), r0 = rng.range(9.6, 10.8), l = rng.range(2.2, 5.2), q = rng.range(-0.3, 0.3); for (let j = 0; j < 3; j++) { const o = (j - 1) * 0.24; for (const [e, w, v, h, k] of [[0.04, 0.055, 0.7, '#e8dfb0', 0.55], [0, 0.07, 0.09, '#2c1640', 0.7]]) { const [x, y] = polar(r0 - (j === 1 ? 0 : 0.3), a), n = [-Math.sin(a) * o + e, Math.cos(a) * o + e], [X, Y] = polar(r0 - l * (j === 1 ? 1 : 0.86), a + q); g.strokeStyle = hued(v, h, k, 1); g.lineWidth = w; g.beginPath(); g.moveTo(x + n[0], y + n[1]); g.quadraticCurveTo((x + X) / 2 + n[0] - Math.sin(a) * q * 1.4, (y + Y) / 2 + n[1] + Math.cos(a) * q * 1.4, X + n[0], Y + n[1]); g.stroke(); } } }
  return done(cv);
}
const DYE = ['stone', 'sand', 'basalt', 'husk', 'stone', 'sienna', 'blain', 'sand', 'stone', 'sand', 'blain', 'sandstone', 'stone', 'stone', 'stone'];
const GROUND = { sandrun: AREAS.length, ring: AREAS.length, den1: AREAS.length, den2: AREAS.length, cradle: AREAS.length + 1, retort: AREAS.length + 2, control: AREAS.length + 3, projection: AREAS.length + 4, crown: AREAS.length + 5 };
const OWN = { cradle: [byId.cradle.D[0], byId.cradle.D[1], 24], retort: [byId.retort.D[0], byId.retort.D[1], 29.4], control: [byId.control.D[0], byId.control.D[1], 24], projection: [byId.projection.D[0], byId.projection.D[1], 24], crown: [byId.crown.D[0], byId.crown.D[1], 24] };          // a painting that is not repeated: where its middle lies, and how many metres it covers

// Everything far below the gladiator sinks into the dark; whatever stands before them opens (see blind.js).
function sunk(shader) {
  shader.uniforms.uSill = sill;
  shader.fragmentShader = (shader.fragmentShader.includes('uniform float uSill') ? shader.fragmentShader : shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSill;'))
    .replace('#include <opaque_fragment>', '  outgoingLight *= 1.0 - 0.8 * smoothstep(4.0, 25.0, uSill - cameraPosition.y + dot(viewMatrix[1].xyz, vViewPosition));\n#include <opaque_fragment>');
}
let stuff = null;
function material() {
  const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: MAT.gradient });
  m.onBeforeCompile = (shader) => {
    MAT.toon.onBeforeCompile(shader); shader.uniforms.uHole = hole;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTop; varying float vTop;').replace('#include <project_vertex>', '#include <project_vertex>\n  vTop = aTop > 0.0 ? aTop : 1e4;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uHole; uniform float uSill; varying float vTop;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n  if (cameraPosition.y - dot(viewMatrix[1].xyz, vViewPosition) > vTop) discard;\n  if (uHole.w > 0.0 && -vViewPosition.z > uHole.z + 1.4 && ${across()} < uHole.w && cameraPosition.y - dot(viewMatrix[1].xyz, vViewPosition) > uSill) discard;`);
    sunk(shader);
  };
  return m;
}

function grounds(B, tex) {
  const mats = tex.map((map, i) => {
    const m = new THREE.MeshToonMaterial({ map, vertexColors: true, gradientMap: MAT.gradient }), dye = painted({ value: dyeId(DYE[i]) });
    m.onBeforeCompile = (shader) => {
      dye(shader); const was = shader.fragmentShader; scarred(shader);
      // the marks of a fight lie on a map as large as the pit; here it repeats, and the wind sweeps it sooner (scars.js)
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vDeep;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vDeep = vec2(position.x / 40.0 + 0.5, 0.5 - position.z / 40.0);');
      shader.fragmentShader = shader.fragmentShader.replaceAll('vMapUv', 'vDeep').replace('#include <common>', '#include <common>\nvarying vec2 vDeep;'); void was; sunk(shader);
    };
    return m;
  });
  B.sand = mats[DUST];
  const noise = (x, z) => 0.5 + 0.25 * Math.sin(x * 0.31 + z * 0.17 + 1.7) + 0.25 * Math.sin(x * 0.13 - z * 0.37) * Math.cos(z * 0.21 + x * 0.05);
  const shade = (x, z, y, F) => {
    const d = Math.max(0, clear(x, z)); let k = F.area === DUST ? 0.56 + 0.5 * smooth(clamp01(d / 1.5)) : 0.46 + 0.54 * smooth(clamp01(d / 2.6));                     // darker into the corners
    k *= 0.86 + 0.3 * noise(x, z);
    if (F.open) { let e = 9; for (const q of [0.4, 0.9, 1.5]) for (const [a, b] of [[q, 0], [-q, 0], [0, q], [0, -q]]) if (maskAt(x + a, z + b) === VOID) e = Math.min(e, q); k *= e > 2 ? 1 : 0.62 + 0.25 * e; }
    return k;
  };
  for (let area = 0; area < AREAS.length; area++) for (const F of FLOORS) {
    if (F.area !== area || F.stair || F.cap) continue;
    const own = OWN[F.part ? 'crown' : F.id], lid = F.R && FLOORS.find((o) => o.D && o.name && o.name === F.name && o.y === F.y), P = [], N = [], T = [], K = [], I = [], pt = (x, z) => { P.push(x, F.y - (lid && Math.hypot(x - lid.D[0], z - lid.D[1]) < lid.D[2] - 0.1 ? 0.09 : 0), z); N.push(0, 1, 0); if (own) T.push((x - own[0]) / own[2] + 0.5, 0.5 - (z - own[1]) / own[2]); else T.push(x / TILE, 1 - z / TILE); const k = shade(x, z, F.y, F); K.push(k, k, k); return P.length / 3 - 1; };
    if (F.part) {                          // a piece of the Crown
      const [cx, cz, r] = F.D, [r0, a0, a1] = F.part, rings = 9, n = 14; for (let i = 0; i <= rings; i++) for (let j = 0; j <= n; j++) { const a = lerp(a0, a1, j / n), q = lerp(r0, r, i / rings); pt(cx + Math.cos(a) * q, cz + Math.sin(a) * q); }
      for (let i = 0; i < rings; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j; I.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1); }
    } else if (F.D) {
      const [cx, cz, r] = F.D, rings = Math.max(2, Math.round(r / 1.1)), n = Math.max(20, Math.round(r * 6)); pt(cx, cz);
      for (let i = 1; i <= rings; i++) for (let j = 0; j < n; j++) { const a = (j / n) * TAU, q = (i / rings) * r; pt(cx + Math.cos(a) * q, cz + Math.sin(a) * q); }
      const at = (i, j) => (i ? 1 + (i - 1) * n + (j % n) : 0);
      for (let i = 0; i < rings; i++) for (let j = 0; j < n; j++) { if (i) I.push(at(i, j), at(i, j + 1), at(i + 1, j)); I.push(at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)); }
    } else {
      const [x0, x1, z0, z1] = F.R, nx = Math.max(1, Math.round((x1 - x0) / 1.1)), nz = Math.max(1, Math.round((z1 - z0) / 1.1));
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) pt(lerp(x0, x1, i / nx), lerp(z0, z1, j / nz));
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; I.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.setIndex(I);
    const m = new THREE.Mesh(g, mats[GROUND[F.part ? 'crown' : F.id] ?? area]); m.receiveShadow = true; if (F.part || F.id === 'crown') { (B.tops ??= {})[F.id] = m; continue; } (area === SPIRE ? B.rooms : B.group).add(m);
  }
}

// ================================================================== pieces
const redye = (g, from, map) => g.redye(from, map);
const BAY = 5, SIDE = 4;
// what the hall's own walls, sides and stairs are made of here
const STUFF = [
  { iron: 'verdigris' },
  { wall: 'bone', spire: 'husk', iron: 'bone', brass: 'chalk', rust: 'rust' },
  { wall: 'basalt', spire: 'basalt', stone: 'basalt', bone: 'brass' },
  { wall: 'husk', spire: 'ichor', stone: 'husk', brass: 'bone', iron: 'husk', rust: 'rust', bone: 'husk' },
  { wall: 'spire', stone: 'spire', rust: 'iron', bone: 'brass' },
  { wall: 'sienna', stone: 'sienna', spire: 'umber', brass: 'iron' },
  { wall: 'blain', stone: 'blain', spire: 'ichor', iron: 'ichor', rust: 'husk' },
  { wall: 'sandstone', stone: 'sandstone', spire: 'sandstone', rust: 'sandstone', iron: 'sienna', bone: 'brass' },
  { wall: 'spire', stone: 'spire', rust: 'iron', bone: 'brass' },
];
const BAYS = [
  // the Cistern: the wall of the hall, and pipes that weep
  (g, rng, k, small) => { wall(g, rng, BAY, { H: 13, ribs: small ? 0 : 5 }); const x = [-1.3, 1.1, 0][k]; g.torus(0.62, 0.16, 6, 18, { p: [x, 5.0, 0.36], v: 0.42, dye: 'brass' }); g.cyl(0.6, 0.6, 0.9, 16, { p: [x, 5.0, 0.0], r: [HALF, 0, 0], v: 0.05, dye: 'spire' }); for (const q of [-0.3, 0.3]) g.box(0.1, 1.5 + k, 0.05, { p: [x + q, 3.7 - k * 0.5, 0.3], v: [0.12, 0.26], dye: 'verdigris', ink: 0 }); },
  // the Rib Road: layer on layer of old ground, the back of the worm in it, and its ribs overhead
  (g, rng, k) => {
    g.box(BAY, 11, 0.9, { p: [0, 5.5, -0.62], v: [0.24, 0.02], dye: 'rust', ink: 0 });
    let y = 0; while (y < 9) { const h = rng.range(0.5, 1.15), t = y / 9; let u = -BAY / 2; while (u < BAY / 2 - 0.05) { let l = rng.range(1.2, 3); if (BAY / 2 - u - l < 0.9) l = BAY / 2 - u; const q = rng(); g.box(l - 0.03, h - 0.05, 0.6 + q * 0.4, { p: [u + l / 2, y + h / 2, -0.12 + (q - 0.5) * 0.3 - t * 0.2], r: [0, 0, (q - 0.5) * 0.05], v: [(0.16 + q * 0.06) * (1 - t * 0.9), (0.4 + q * 0.12) * (1 - t * 0.92)], dye: q < 0.3 ? 'rust' : q < 0.7 ? 'sienna' : 'bone' }); u += l; } y += h; }
    const L = 7.2 + k * 0.7, R = [[0, -0.2, 0.3], [0, 2.4, 0.95], [0, 5, 1.05], [0, 7.4, 1.8], [0, 9.2, 3.4], [0, 10.1, 5.4], [0, 10.0, L]];
    g.sweep(R, (t) => 0.5 * (1 - t) ** 0.55 + 0.07, { sides: 9, flat: [0.8, 1.2], v: (t) => 0.8 - 0.42 * t, dye: 'bone', capB: true });
    for (let i = 0; i < 3; i++) { const x = (i - 1) * 1.667; g.sweep([[x - 0.7, 3.0, 0.05], [x - 0.6, 3.0, 0.05], [x - 0.25, 3.0, 0.05], [x + 0.25, 3.0, 0.05], [x + 0.6, 3.0, 0.05], [x + 0.7, 3.0, 0.05]], (t, j) => [0.74, 0.8, 0.56, 0.56, 0.8, 0.74][j], { sides: 14, v: 0.58, dye: 'bone', capA: true, capB: true }); g.cyl(0.5, 0.5, 0.34, 12, { p: [x + 0.83, 3.0, 0.02], r: [0, 0, HALF], v: 0.2, dye: 'rust' }); g.sweep([[x, 3.5, 0.2], [x + 0.12, 4.4, 0.32], [x + 0.34, 5.1, 0.2]], (t) => 0.34 - 0.2 * t, { sides: 8, flat: [1, 0.4], up: [1, 0, 0], v: 0.6, dye: 'bone', capB: true }); }
  },
  // the Foundry: the hall's wall in black rock, windows with fire behind them, chains
  (g, rng, k, small) => { wall(g, rng, BAY, { H: 13, ribs: small ? 0 : 5 }); if (k !== 1) for (const y of [5.2, 9.3]) { g.extrude(lensShape(1.7, 0.6), 0.1, { p: [k ? 0.9 : -0.9, y, 0.2], r: [0, 0, HALF], c: [ACCENT.fire.deep, ACCENT.fire.mid], ink: 0 }, 'gyW'); g.torus(0.86, 0.09, 5, 20, { p: [k ? 0.9 : -0.9, y, 0.24], s: [0.42, 1.12, 1], v: 0.44, dye: 'brass' }); } else for (let i = 0; i < 14; i++) g.torus(0.16, 0.05, 4, 8, { p: [0.8, 10.6 - i * 0.42, 1.0], r: [0, i % 2 ? HALF : 0, 0], s: [0.8, 1.4, 1], v: 0.36 - i * 0.004, dye: 'iron' }); },
  // the Warren: no wall at all, but what grew there: trunks and folds, one over the other, and cells in them
  (g, rng, k) => {
    g.box(BAY, 11, 0.8, { p: [0, 5.5, -0.9], v: [0.1, 0], dye: 'ichor', ink: 0 });
    for (let i = 0; i < 8; i++) { const x = (i / 7 - 0.5) * 4.7 + rng.range(-0.15, 0.15), r = rng.range(0.3, 0.52), b = rng.range(-0.5, 0.5), f = rng.range(0.2, 0.9); g.sweep([[x, -0.3, 0.2], [x + b * 0.3, 1.6, 0.12], [x + b, 4.2, -0.05], [x + b * 0.4, 7.2, 0.2], [x - b * 0.4, 9.6, 1.2 + f], [x - b, 11, 2.8 + f]], (t) => r * (1.25 - 0.5 * t) * (1 + 0.16 * Math.sin(t * 19 + i)), { sides: 8, v: (t) => (0.4 + (i % 3) * 0.05) * (1 - t) ** 1.5 + 0.02, dye: i % 3 ? 'husk' : 'ichor' }); }
    for (let i = 0; i < 3; i++) { const y = 1.4 + i * 1.9, z = 0.36 - i * 0.05; g.sweep([[-2.6, y, z], [-1.2, y - 0.35, z + 0.18], [0.2, y + 0.1, z + 0.12], [1.4, y - 0.25, z + 0.2], [2.6, y, z]], (t) => 0.13 + 0.06 * Math.sin(t * 14 + i + k), { sides: 6, v: 0.44 - i * 0.1, dye: 'husk' }); }
    const x = [-1.2, 0.9, 1.5][k], y = [3.6, 2.7, 4.4][k]; g.sph(0.62, 12, 8, { p: [x, y, 0.42], s: [0.82, 1.2, 0.5], v: 0.12, dye: 'ichor' }); g.torus(0.6, 0.13, 6, 18, { p: [x, y, 0.58], s: [0.82, 1.2, 1], v: 0.46, dye: 'husk' }); g.sph(0.36, 10, 7, { p: [x, y, 0.6], s: [0.8, 1.25, 0.5], c: [ACCENT.brood.deep, ACCENT.brood.mid], ink: 0 });
  },
  // the Root: trunks of pipe, tall and close, ringed with bronze; and a slit of light, high up
  (g, rng, k) => {
    g.box(BAY, 17, 0.9, { p: [0, 8.5, -0.9], v: [0.14, 0], dye: 'spire', ink: 0 });
    for (let i = 0; i < 6; i++) { const x = (i + 0.5) / 6 * BAY - BAY / 2, big = i % 3 === 1, r = big ? 0.5 : 0.34; g.sweep([[x, -0.2, 0.1], [x, 4, 0.06], [x, 9, 0.3], [x, 13, 1.4], [x, 16, 3.6]], (t) => r * (1.12 - 0.3 * t), { sides: 8, v: (t) => (big ? 0.42 : 0.3) * (1 - t) ** 1.5, dye: big ? 'iron' : 'spire' }); if (big) for (let q = 0; q < 6; q++) g.torus(r * 1.06, 0.08, 5, 14, { p: [x, 0.9 + q * 1.5, 0.12 + q * q * 0.012], r: [HALF, 0, 0], v: 0.62 * (1 - q / 7), dye: 'brass' }); }
    g.box(BAY, 0.5, 0.9, { p: [0, 0.24, 0.24], v: [0.16, 0.42], dye: 'wall' }); g.box(BAY, 0.09, 0.95, { p: [0, 0.52, 0.24], v: 0.56, dye: 'brass' });
    if (k !== 2) { const x = k ? 1.25 : -0.42; g.extrude(lensShape(2.8, 0.26), 0.1, { p: [x, 5.6, 0.56], r: [0, 0, HALF], c: [GAZE.deep, GAZE.core], ink: 0 }, 'gyS'); }
  },
  // the Pens: sleepers of black wood on a foot of stone, and bars that bend over the hall as if it, too, were a cage. In between:
  // a cell that is not empty, a hide hung up to dry (whatever it was had six legs), or collars, and a tally of who wore them
  (g, rng, k, small) => {
    g.box(BAY, 12, 0.9, { p: [0, 6, -1.0], v: [0.13, 0.0], dye: 'umber', ink: 0 });
    let u = -BAY / 2; while (u < BAY / 2 - 0.05) { let l = rng.range(0.9, 1.9); if (BAY / 2 - u - l < 0.8) l = BAY / 2 - u; const q = rng(); if (k || Math.abs(u + l / 2) > 1.4 + l / 2) g.box(l - 0.06, 0.7 + q * 0.26, 0.62 + q * 0.12, { p: [u + l / 2, 0.35 + q * 0.13, -0.14], v: [0.13, 0.38 + q * 0.12], dye: q < 0.3 ? 'rust' : 'sienna' }); u += l; }
    for (let i = 0; i < 9; i++) { const y = 1.2 + i * 0.66, f = 1 - i / 10, q = rng(), o = { r: [0, 0, (q - 0.5) * 0.025], v: [0.1 * f, (0.33 + q * 0.1) * f], dye: 'wood' }; if (!k && y < 3.4) { for (const s of [-1, 1]) g.box(0.96, 0.58, 0.4, { p: [s * 2.02, y, -0.34 + q * 0.08], ...o }); } else g.box(BAY, 0.58, 0.4, { p: [0, y, -0.34 + q * 0.08], ...o }); }
    if (k === 0) {
      g.box(3.1, 3.1, 0.1, { p: [0, 1.6, -0.5], v: 0.015, dye: 'spire', ink: 0 });
      for (const s of [-1, 1]) g.box(0.24, 3.3, 0.5, { p: [s * 1.56, 1.65, 0.0], v: [0.18, 0.44], dye: 'iron' });
      g.box(3.5, 0.3, 0.56, { p: [0, 3.36, 0.0], v: [0.2, 0.5], dye: 'iron' }); g.box(3.2, 0.14, 0.2, { p: [0, 1.1, 0.06], v: 0.44, dye: 'iron' });
      const bend = [0, 0.05, -0.12, 0.34, 0.3, -0.06, 0]; bend.forEach((b, i) => { const x = (i - 3) * 0.44; g.sweep([[x, 0, 0], [x + b * 0.5, 0.9, Math.abs(b) * 0.7], [x + b, 1.7, Math.abs(b) * 1.1], [x + b * 0.4, 2.6, Math.abs(b) * 0.4], [x, 3.3, 0]], 0.066, { sides: 6, v: 0.56, dye: 'iron' }); });
      for (const [x, y, s, r] of [[-0.62, 1.95, 1, 0.34], [-0.2, 1.95, 1, -0.34], [0.72, 0.72, 0.62, 0.3], [0.98, 0.7, 0.62, -0.3]]) g.extrude(lensShape(0.3, 0.1), 0.04, { p: [x, y, -0.36], r: [0, 0, r], s, c: ACCENT.eye.core, ink: 0 }, 'pnE');
    } else if (k === 1) {
      for (const s of [-1, 1]) g.cyl(0.09, 0.11, 4.1, 7, { p: [s * 1.5, 2.9, 0.34], r: [0, 0, s * 0.05], v: [0.3, 0.52], dye: 'bone' }); for (const y of [1.0, 4.75]) g.cyl(0.08, 0.08, 3.5, 7, { p: [0, y, 0.4], r: [0, 0, HALF + 0.03], v: 0.5, dye: 'bone' });
      const S = new THREE.Shape(), P = [[0, 1.72], [0.3, 1.5], [0.34, 1.16], [1.3, 1.42], [1.38, 1.18], [0.66, 0.62], [0.62, 0.3], [1.36, 0.22], [1.38, -0.04], [0.62, -0.24], [0.66, -0.7], [1.22, -1.36], [1.02, -1.5], [0.36, -1.06], [0.12, -1.24], [0.06, -1.76], [0, -1.8]]; S.moveTo(...P[0]); for (const p of P.slice(1)) S.lineTo(...p); for (const [x, y] of [...P].reverse().slice(1, -1)) S.lineTo(-x, y); S.closePath();
      g.extrude(S, 0.07, { p: [0, 2.9, 0.4], v: [0.42, 0.68], dye: 'sienna' }, 'pnH');
      for (let i = 0; i < 5; i++) g.box(0.5 - Math.abs(i - 2) * 0.09, 0.09, 0.03, { p: [0, 3.9 - i * 0.44, 0.49], v: 0.2, dye: 'umber', ink: 0 });
      for (const s of [-1, 1]) for (const [x, y, X, Y] of [[1.34, 4.2, 1.52, 4.5], [1.36, 3.0, 1.52, 3.05], [1.12, 1.5, 1.45, 1.05]]) g.seg([s * x, y, 0.45], [s * X, Y, 0.42], 0.028, 0.028, 5, { v: 0.6, dye: 'rag', ink: 0 });
    } else {
      g.box(3.7, 0.34, 0.24, { p: [0, 3.9, -0.02], v: [0.24, 0.5], dye: 'wood' });
      [[-1.4, 0.34, 1.0], [-0.55, 0.42, 1.5], [0.4, 0.3, 0.8], [1.2, 0.5, 1.8]].forEach(([x, r, d], i) => { g.torus(0.1, 0.035, 5, 10, { p: [x, 3.72, 0.16], v: 0.56, dye: 'iron' }); for (let q = 0; q < d / 0.17; q++) g.torus(0.075, 0.026, 4, 8, { p: [x, 3.58 - q * 0.17, 0.17], r: [0, q % 2 ? HALF : 0, 0], s: [0.8, 1.35, 1], v: 0.42, dye: 'iron' }); g.torus(r, 0.075, 6, 18, { p: [x, 3.5 - d - r, 0.2], v: 0.5, dye: i % 2 ? 'brass' : 'iron' }); for (let q = 0; q < 7; q++) { const a = (q / 7) * TAU; g.cone(0.045, 0.17, 5, { p: [x + Math.cos(a) * (r - 0.1), 3.5 - d - r + Math.sin(a) * (r - 0.1), 0.2], r: [0, 0, a + HALF], v: 0.66, dye: 'iron', ink: 0 }); } });
      for (let i = 0; i < 17; i++) { const x = -1.5 + (i % 9) * 0.22 + (i > 8 ? 1.0 : 0), y = i > 8 ? 4.75 : 5.35; g.box(0.045, 0.4, 0.05, { p: [x, y, -0.1], r: [0, 0, (rng() - 0.5) * 0.2 + (i % 9 === 4 ? 1.1 : 0)], v: 0.62, dye: 'bone', ink: 0 }); }
    }
    if (small) return;
    for (const x of [-1.667, 0, 1.667]) { if (!k && !x) continue; g.sweep([[x, 0.1, 0.42], [x, 3.4, 0.5], [x, 6.6, 0.72], [x, 9.0, 1.8], [x, 10.6, 3.8], [x, 11.2, 6.2]], (t) => 0.14 * (1 - t * 0.5), { sides: 7, v: (t) => 0.56 * (1 - t) ** 1.5, dye: 'iron', capB: true }); for (const y of [0.7, 3.0]) g.torus(0.18, 0.055, 5, 12, { p: [x, y, 0.45], r: [HALF, 0, 0], v: 0.5, dye: 'iron' }); }
    for (const [y, z, v] of [[6.1, 0.66, 0.26], [8.7, 1.62, 0.14]]) g.box(BAY, 0.2, 0.1, { p: [0, y, z], v, dye: 'iron' });
  },
  // the Blight: a wall like the inside of a throat. Hoses run along it in bundles, held by jaws of bone; and in between: a flask let into the
  // wall, with somebody's child in it; shelves that have grown out of the joints; or a sac, ripe, that has begun to split
  (g, rng, k, small) => {
    g.box(BAY, 12, 0.9, { p: [0, 6, -1.0], v: [0.14, 0.0], dye: 'blain', ink: 0 });
    let u = -BAY / 2; while (u < BAY / 2 - 0.05) { let l = rng.range(1.0, 2.0); if (BAY / 2 - u - l < 0.8) l = BAY / 2 - u; const q = rng(), h = 0.55 + q * 0.4; g.box(l - 0.07, h, 0.56 + q * 0.12, { p: [u + l / 2, h / 2, -0.08], r: [0, 0, (q - 0.5) * 0.03], v: [0.16, 0.44 + q * 0.12], dye: q < 0.3 ? 'husk' : 'blain' }); u += l; }
    for (let i = 0; i < 8; i++) { const x = ((i + 0.5) / 8 - 0.5) * BAY, q = rng(); g.sweep([[x, 0.6, -0.42], [x + (q - 0.5) * 0.2, 3.4, -0.5], [x, 6.4, -0.34], [x, 9.4, 0.3], [x, 11.4, 1.6]], (t) => 0.36 * (1 - 0.25 * t), { sides: 6, v: (t) => (0.34 + q * 0.12) * (1 - t) ** 1.5, dye: 'blain' }); }
    // the hoses: one ring thick, one ring thin
    for (const [y, r, z, sag, n] of [[1.36, 0.3, 0.1, 0.1, 28], [1.92, 0.19, 0.16, 0.16, 30], [5.7, 0.34, 0.0, 0.2, 22], [6.42, 0.22, 0.1, 0.12, 24]]) { g.sweep(Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [(t - 0.5) * BAY * 1.004, y - sag * Math.sin((t * 2 % 1) * PI), z]; }), (t, i) => r * (i % 2 ? 1 : 0.8), { sides: y > 4 ? 6 : 7, v: (t, i) => (i % 2 ? 0.54 : 0.24) * (y > 4 ? 0.62 : 1), dye: 'ichor' }); }
    if (k === 0) {
      g.extrude(lensShape(3.3, 1.02), 0.1, { p: [0, 3.86, -0.24], r: [0, 0, HALF], v: 0.05, dye: 'spire', ink: 0 }, 'blN'); g.torus(1.28, 0.13, 6, 28, { p: [0, 3.86, -0.02], s: [0.66, 1.2, 1], v: 0.6, dye: 'brass' });
      g.sph(0.94, 16, 11, { p: [0, 3.86, -0.28], s: [0.78, 1.52, 0.62], v: [0.46, 0.74], dye: 'fume', sm: true });
      const c = (t) => { const a = 0.6 + t * 7.4, q = 0.5 - 0.3 * t; return [Math.cos(a) * q * 0.98, 3.92 + Math.sin(a) * q * 1.5 - 0.1 * t, 0.2 + 0.08 * t]; }; g.sweep(Array.from({ length: 23 }, (_, i) => c(i / 22)), (t, i) => (0.07 + 0.14 * Math.sin(PI * (0.12 + 0.8 * (1 - t)))) * (i % 2 ? 1 : 0.84), { sides: 6, v: (t, i) => (i % 2 ? 0.4 : 0.2), dye: 'abyss', capA: true, capB: true });
      g.extrude(lensShape(1.5, 0.1), 0.03, { p: [-0.42, 4.2, 0.33], r: [0, -0.5, HALF + 0.24], v: 0.98, dye: 'chalk', ink: 0 }, 'blG');
      for (const s of [-1, 1]) g.sweep([[s * 0.3, 2.35, 0.0], [s * 0.42, 2.0, 0.3], [s * 0.7, 1.75, 0.34], [s * 1.0, 1.46, 0.2]], 0.1, { sides: 6, v: 0.44, dye: 'gum' });
    } else if (k === 1) {
      for (const [x, y, r] of [[-1.5, 2.75, 0.72], [-0.75, 3.55, 0.95], [0.1, 2.95, 0.5], [0.75, 4.35, 0.8], [1.5, 3.2, 0.62], [-1.6, 4.75, 0.52]]) { g.cyl(r, r * 0.95, 0.13, 18, { p: [x, y, -0.1], s: [1, 1, 0.86], v: 0.62, dye: 'cap' }); g.cyl(r * 0.9, r * 0.16, r * 0.95, 16, { p: [x, y - 0.06 - r * 0.475, -0.1], s: [1, 1, 0.86], v: [0.26, 0.62], dye: 'gum' }); for (const q of r > 0.7 ? [0.72, 0.42] : [0.66]) g.torus(r * q, 0.024, 3, 18, { p: [x, y + 0.07, -0.1], r: [HALF, 0, 0], s: [1, 0.86, 1], v: 0.36, dye: 'cap', ink: 0 }); }
    } else if (k === 2) {
      g.sph(1, 15, 11, { p: [0.1, 3.7, -0.04], s: [0.98, 1.5, 0.66], v: [0.34, 0.6], dye: 'gum', sm: true });
      for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.5; g.sweep([[0.1 + Math.sin(a) * 0.35, 5.15, 0.05], [0.1 + Math.sin(a) * 0.86, 4.3, Math.cos(a) * 0.62 - 0.02], [0.1 + Math.sin(a) * 0.94, 3.4, Math.cos(a) * 0.64 - 0.02], [0.1 + Math.sin(a) * 0.5, 2.4, Math.cos(a) * 0.36]], (t) => 0.055 * (1 - t) + 0.016, { sides: 5, v: 0.24, dye: 'ichor' }); }
      g.extrude(lensShape(1.7, 0.36), 0.08, { p: [0.28, 3.42, 0.55], r: [0, 0.2, HALF + 0.12], v: 0.12, dye: 'ichor' }, 'blS'); g.extrude(lensShape(1.4, 0.2), 0.08, { p: [0.29, 3.42, 0.6], r: [0, 0.2, HALF + 0.12], v: 0.86, dye: 'fume', ink: 0 }, 'blT');
      for (const [x, y, l] of [[0.34, 2.5, 0.5], [0.24, 2.3, 0.3], [0.46, 2.68, 0.26]]) g.sweep([[x, y, 0.5], [x, y - l * 0.7, 0.5], [x, y - l, 0.5]], (t) => 0.03 + 0.05 * t * t, { sides: 6, v: 0.8, dye: 'fume', capB: true, ink: 0 });
      g.sweep([[0.1, 5.1, -0.05], [0.0, 5.5, 0.2], [-0.3, 5.75, 0.3]], 0.17, { sides: 7, v: 0.4, dye: 'gum' });
    }
    if (small) return;
    for (const x of [-BAY / 2 + 0.62, BAY / 2 - 0.62]) { g.loft([[x, -0.1, 0.32, 0.38, 1, 1.25], [x, 2.6, 0.64, 0.25, 1, 1.3], [x, 5.8, 0.6, 0.26, 1, 1.3], [x, 8.8, 1.2, 0.24, 1, 1.2], [x, 11, 2.9, 0.21, 1, 1.1], [x, 12.1, 5.4, 0.18]], { n: 15, sides: 7, v: (t) => 0.62 * (1 - t) ** 1.5, dye: 'bone' }); for (const y of [1.36, 5.7]) g.torus(0.42, 0.1, 5, 14, { p: [x, y, 0.24], r: [0, HALF, 0], v: y < 4 ? 0.56 : 0.34, dye: 'bone' }); }
  },
  (g, rng, k, small) => dustBay(g, rng, k, small, BAY),
];
function kerb(g, rng, area) {
  if (area === DUST) { dustKerb(g, rng, SIDE); return; }
  if (area === PENS) {                 // logs, lashed to stakes that lean outwards
    for (let i = 0; i < 2; i++) { const l = SIDE / 2, q = rng(); g.cyl(0.19, 0.22, l - 0.04, 9, { p: [(i - 0.5) * l, 0.2 + q * 0.03, -0.24], r: [0, 0, HALF], v: 0.42 + q * 0.12, dye: 'wood' }); }
    for (let i = 0; i < 5; i++) { const x = ((i + 0.5) / 5 - 0.5) * SIDE, q = rng(); g.sweep([[x, -0.4, -0.02], [x, 0.2, 0.06], [x + (q - 0.5) * 0.2, 0.62 + q * 0.14, 0.3]], (t) => 0.1 * (1 - t) ** 0.7 + 0.012, { sides: 6, v: (t) => 0.4 + 0.3 * t, dye: 'bone', capB: true }); g.torus(0.23, 0.04, 5, 12, { p: [x, 0.21, -0.22], r: [0, HALF, 0], v: 0.56, dye: 'rag' }); }
    return;
  }
  if (area === BLIGHT) {               // a hose as thick as a leg, and what holds it down
    const n = 24; g.sweep(Array.from({ length: n + 1 }, (_, i) => [(i / n - 0.5) * SIDE * 1.004, 0.22, -0.25]), (t, i) => (i % 2 ? 0.25 : 0.2), { sides: 7, v: (t, i) => (i % 2 ? 0.56 : 0.24), dye: 'ichor' });
    for (const x of [-1.35, 1.05]) { const q = rng(); g.box(0.42, 0.14, 0.86, { p: [x, 0.06, -0.26], r: [0, (q - 0.5) * 0.1, 0], v: [0.2, 0.48], dye: 'blain' }); g.torus(0.29, 0.065, 5, 14, { p: [x, 0.2, -0.25], r: [0, HALF, 0], v: 0.6, dye: 'brass' }); }
    return;
  }
  if (area === RIBS || area === WARREN) { const n = 7; for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * SIDE, q = rng(); g.sph(0.36, 8, 6, { p: [x, 0.12, -0.24], r: [0, q, 0], s: [0.98, 0.95 + q * 0.3, 0.85], v: [0.2, 0.44 + q * 0.12], dye: area === RIBS ? 'bone' : 'husk' }); } return; }
  let u = -SIDE / 2; while (u < SIDE / 2 - 0.05) { let l = rng.range(0.9, 1.7); if (SIDE / 2 - u - l < 0.7) l = SIDE / 2 - u; const q = rng(); g.box(l - 0.05, 0.42, 0.5, { p: [u + l / 2, 0.21, -0.25], v: [0.16, 0.4 + q * 0.1], dye: q < 0.2 ? 'rust' : 'wall' }); u += l; }
  g.box(SIDE, 0.07, 0.56, { p: [0, 0.45, -0.25], v: 0.58, dye: 'brass' });
}
// the lip of a floor that ends in the air
function lip(g, rng) { let u = -SIDE / 2; while (u < SIDE / 2 - 0.05) { let l = rng.range(0.6, 1.5); if (SIDE / 2 - u - l < 0.5) l = SIDE / 2 - u; const q = rng(); g.box(l - 0.05, 0.1, 0.26 + q * 0.2, { p: [u + l / 2, 0.0, -0.1 - q * 0.06], v: [0.2, 0.5 + q * 0.12], dye: 'wall' }); u += l; } }
// two posts and what they carry, over a way that leads through a far wall. w: how wide the way is
function doorway(g, w, area) {
  if (area === DUST) { dustDoor(g, w); return; }
  if (area === BLIGHT) {                 // ribs that lean together over the way, like the fingers of two hands, and what has ripened where they meet
    const H = 3.5 + w * 0.3;
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const o = i * 0.36, z = 0.62 - i * 0.3, h = H + o * 0.9, e = w / 2 + 0.28 + o; g.loft([[s * e, -0.1, z, 0.32 - i * 0.03, 1, 1.25], [s * (e + 0.14), h * 0.34, z + 0.06, 0.2, 1, 1.2], [s * (e + 0.02), h * 0.62, z + 0.05, 0.19, 1, 1.2], [s * (w * 0.33 + o * 0.7), h * 0.88, z, 0.17, 1, 1.1], [s * 0.04, h, z, 0.12]], { n: 19, sides: 8, v: (t) => 0.62 - i * 0.13 + 0.05 * t, dye: ['bone', 'ichor', 'bone'][i] }); }
    g.sph(0.36, 12, 10, { p: [0, H - 0.1, 0.62], s: [0.86, 1.4, 0.8], v: [0.34, 0.58], dye: 'gum', sm: true }); g.extrude(lensShape(0.82, 0.17), 0.08, { p: [0, H - 0.14, 0.86], r: [0, 0, HALF], v: 0.86, dye: 'fume', ink: 0 }, 'blD');
    return;
  }
  [0, 1].forEach((k) => g.extrude(archFrameShape(w + 0.1 + k * 0.9, 3.0, 0.46, 0.55), 0.3 + k * 0.3, { p: [0, 0, 0.3 - k * 0.24], v: [0.5, 0.24][k], dye: ['brass', 'iron'][k] }));
  if (area === PENS) { for (const s of [-1, 1]) g.sweep([[s * (w / 2 + 0.5), 2.6, 0.5], [s * (w / 2 + 1.3), 3.5, 0.9], [s * (w / 2 + 1.2), 4.7, 1.1], [s * (w / 2 + 0.3), 5.5, 1.0]], (t) => 0.3 * (1 - t) + 0.03, { sides: 9, v: (t) => 0.5 + 0.3 * t, dye: 'bone', capB: true }); return; }
  g.extrude(lensShape(1.3, 0.34), 0.1, { p: [0, 3.55 + w * 0.42, 0.66], c: [ACCENT.gold.core, ACCENT.gold.core], ink: 0.6 });
}

// ================================================================== laying them out
function layOut(B) {
  const rng = makeRng(911), kinds = new Map(), bags = new Map(), M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3();
  const piece = (key, area, fn, shadow) => { if (!kinds.has(key)) { const g = new Geo({ dye: 'wall' }); fn(g, makeRng(key.length * 97 + key.charCodeAt(key.length - 1) * 31 + area)); redye(g, 0, STUFF[area]); kinds.set(key, { geo: g.build(), shadow }); } return key; };
  // x, y, z: the middle of the foot of it; yaw: which way it faces (0: +z); sx: how far it is stretched
  const put = (key, x, y, z, yaw, sx = 1, top = 0) => { const at = key + '|' + Math.floor(x / 34) + '|' + Math.floor(z / 34) + (top ? 'cut' : ''); if (!bags.has(at)) bags.set(at, { key, list: [], tops: [] }); const b = bags.get(at); b.list.push(M.compose(P.set(x, y, z), q.setFromAxisAngle(Y, yaw), S.set(sx, 1, 1)).clone()); b.tops.push(top); };
  // A wall is no higher than what lies behind it allows: whoever stands on the floor above must not vanish behind it. What a
  // spot at height y hides lies on the line (-1, -1, -1) from there.
  const topOf = (x, y, z, yaw, w, area) => { let top = 1e4; for (const u of [-0.5, 0, 0.5]) for (let s = 1; s < 22; s += 0.5) { const X = x + Math.cos(yaw) * u * w - s, Z = z - Math.sin(yaw) * u * w - s, h = Math.max(groundAt(X, Z), mireAt(X, Z) ?? -99); if (h > y - 4 && h + s > y + 1) { top = Math.min(top, h + s + 0.3); break; } } return top > y + 16 ? 0 : area === PENS ? Math.min(top, y + 4.6) : top; };
  // which of its kind: where a wall of the Blight is that low, nothing grows on it that would be cut through
  const bare = (k, area, y, top) => (area === DUST ? (top ? 3 + k : k) : area === BLIGHT && top && top < y + 5.8 ? 3 : k);
  const run = (F, kind, x0, z0, x1, z1, yaw) => {              // along a straight stretch
    const L = Math.hypot(x1 - x0, z1 - z0), unit = kind === 'bay' ? BAY : SIDE, n = Math.max(1, Math.round(L / unit)); if (L < 0.3) return;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, a = F.area, top = kind === 'bay' ? topOf(lerp(x0, x1, t), F.y, lerp(z0, z1, t), yaw, L / n, a) : 0, k = bare(rng.int(0, kind === 'bay' ? 2 : 1), a, F.y, kind === 'bay' && top);
      put(piece(kind + a + k, a, kind === 'bay' ? (g, r) => BAYS[a](g, r, k) : kind === 'side' ? (g, r) => flank(g, r, SIDE) : kind === 'kerb' ? (g, r) => kerb(g, r, a) : (g, r) => lip(g, r), kind === 'bay' || kind === 'kerb'), lerp(x0, x1, t), F.y, lerp(z0, z1, t), yaw, L / n / unit, a === DUST && top > F.y + 2.3 ? 0 : top);
    }
  };
  // what is just beyond the edge there: a floor one can step onto, nothing, or something shut
  const beyond = (F, x, z) => { const G = floorAt(x, z); if (G && G !== F && Math.abs(groundAt(x, z) - F.y) < 1) return G.dream ? 'dream' : F.area === DUST && G.name === F.name ? 'on' : 'way'; return maskAt(x, z) === VOID || G ? 'air' : 'shut'; };
  for (const F of FLOORS) {
    if (F.stair || F.cap || F.dream || F.area === SPIRE) continue;
    if (F.R) {
      const [a, b, c, d] = F.R;
      for (const [side, x0, z0, x1, z1, ox, oz, yaw, far] of [['Z', a, c, b, c, 0, -0.5, 0, 1], ['X', a, d, a, c, -0.5, 0, HALF, 1], ['z', a, d, b, d, 0, 0.5, 0, 0], ['x', b, d, b, c, 0.5, 0, HALF, 0]]) {
        const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 0.25); let from = 0, was = null;
        for (let i = 0; i <= n; i++) {
          const t = (i + 0.5) / n, now = i === n ? null : beyond(F, lerp(x0, x1, t) + ox, lerp(z0, z1, t) + oz); if (now === was) continue;
          if (was) {
            const A = [lerp(x0, x1, from / n), lerp(z0, z1, from / n)], E = [lerp(x0, x1, i / n), lerp(z0, z1, i / n)], w = Math.hypot(E[0] - A[0], E[1] - A[1]);
            if (was === 'way') { if (far && w > 1.5 && w < 9 && !(F.area === BLIGHT && floorAt((A[0] + E[0]) / 2 + ox, (A[1] + E[1]) / 2 + oz)?.name === F.name)) { const key = piece('door' + F.area + w.toFixed(1), F.area, (g) => doorway(g, w, F.area), true); put(key, (A[0] + E[0]) / 2, F.y, (A[1] + E[1]) / 2, yaw); } }
            else if (was === 'dream' || was === 'on') { /* nothing stands there, or what does can go (makeDream) */ }
            else if (far) { if (was === 'shut') run(F, 'bay', ...A, ...E, yaw); else run(F, 'lip', ...A, ...E, yaw + PI); }
            else { run(F, 'side', ...A, ...E, yaw); run(F, was === 'shut' ? 'kerb' : 'lip', ...A, ...E, yaw); }
          }
          was = now; from = i;
        }
      }
    } else {
      const [cx, cz, r] = F.D, n = Math.max(8, Math.round((r * TAU) / (F.open ? 2.2 : 3.4))), w = 2 * r * Math.tan(PI / n) + 0.02;
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.5) / n) * TAU, c = Math.cos(a), s = Math.sin(a), k = c + s, q = [-0.3, 0, 0.3].map((o) => { const e = a + (o * TAU) / n; return beyond(F, cx + Math.cos(e) * (r + 0.5), cz + Math.sin(e) * (r + 0.5)); }), way = q.filter((v) => v === 'way').length, x = cx + c * r, z = cz + s * r;
        if (way > 1) continue; const shut = q.includes('shut') && !F.open, tilt = HALF - a, ar = F.area;
        if (F.id === 'last' && Math.abs(((a - PI * 1.25 + 9 * PI) % TAU) - PI) < 0.3) continue;            // the last gate is there
        if (shut && k < -0.3) put(piece('bow' + ar + (i % 3), ar, (g, rn) => BAYS[ar](g, rn, i % 3, true), true), cx + c * (r + 0.1), F.y, cz + s * (r + 0.1), tilt + PI, w / BAY, topOf(x, F.y, z, tilt + PI, w, ar));
        else { if (k > -0.6) put(piece('side' + ar + (i % 2), ar, (g, rn) => flank(g, rn, SIDE), false), x, F.y, z, tilt, w / SIDE); put(piece((shut ? 'kerb' : 'lip') + ar + (i % 2), ar, (g, rn) => (shut ? kerb(g, rn, ar) : lip(g, rn)), shut), x, F.y, z, tilt, w / SIDE); }
      }
      // where a way leads out through the far wall of a round floor
      for (const G of FLOORS) if (G.stair && Math.abs((G.ya + G.yb) / 2 - F.y) < 4) { const [a, b, c, d] = G.R, X = G.axis === 'x', near = X ? Math.abs(b - cx) < r + 0.6 && b < cx : Math.abs(d - cz) < r + 0.6 && d < cz; if (near && (X ? c > cz - r && d < cz + r : a > cx - r && b < cx + r)) { const w = X ? d - c : b - a, key = piece('door' + F.area + w.toFixed(1), F.area, (g) => doorway(g, w, F.area), true); put(key, X ? b : (a + b) / 2, F.y, X ? (c + d) / 2 : d, X ? HALF : 0); } }
    }
  }
  // what holds the mire: walls on the far sides of it, a dam on the near ones; but not where a floor ends in it, for that has sides of its own
  for (const q of BASINS) {
    const low = { area: q.area, y: q.y - 0.25 }, dam = { area: q.area, y: q.D ? q.rim - 0.45 : Math.min(q.rim, q.y + 0.9) - (q.rim > q.y + 0.7 ? 0 : 0.45) };
    if (q.D) {                                                            // a round one: from the end of one way to the beginning of the next
      const [cx, cz, r] = q.D, ar = q.area, N = 400, free = (i) => !floorAt(cx + Math.cos((i / N) * TAU) * (r - 0.3), cz + Math.sin((i / N) * TAU) * (r - 0.3)); let s0 = 0, from = -1; while (free(s0)) s0++;
      for (let i = s0; i <= s0 + N; i++) {
        const f = i < s0 + N && free(i); if (f && from < 0) from = i; if (f || from < 0) continue;
        const L = ((i - from) / N) * TAU * r, n = Math.max(1, Math.round(L / 4.5)), da = ((i - from) / N) * TAU / n, w = 2 * r * Math.tan(da / 2) + 0.02;
        for (let j = 0; j < n; j++) {
          const a = (from / N) * TAU + (j + 0.5) * da, c = Math.cos(a), s = Math.sin(a), x = cx + c * r, z = cz + s * r, tilt = HALF - a, top = c + s < -0.3 ? topOf(x, low.y, z, tilt + PI, w, ar) : 0, k = bare(j % 3, ar, low.y, top);
          if (c + s < -0.3) put(piece('bay' + ar + k, ar, (g, rn) => BAYS[ar](g, rn, k), true), x + c * 0.1, low.y, z + s * 0.1, tilt + PI, w / BAY, top);
          else { put(piece('side' + ar + (j % 2), ar, (g, rn) => flank(g, rn, SIDE), false), x, dam.y, z, tilt, w / SIDE); put(piece('kerb' + ar + (j % 2), ar, (g, rn) => kerb(g, rn, ar), true), x, dam.y, z, tilt, w / SIDE); }
        }
        from = -1;
      }
      continue;
    }
    const [a, b, c, d] = q.R; for (const [x0, z0, x1, z1, ox, oz, yaw, far] of [[a, c, b, c, 0, 1, 0, 1], [a, d, a, c, 1, 0, HALF, 1], [a, d, b, d, 0, -1, 0, 0], [b, d, b, c, -1, 0, HALF, 0]]) {
      const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.25); let from = -1;
      for (let i = 0; i <= n; i++) {
        const t = (i + 0.5) / n, free = i < n && !floorAt(lerp(x0, x1, t) + ox * 0.3, lerp(z0, z1, t) + oz * 0.3) && !(far && floorAt(lerp(x0, x1, t) - ox * 0.4, lerp(z0, z1, t) - oz * 0.4)); if (free && from < 0) from = i;
        if (!free && from >= 0) { const A = [lerp(x0, x1, from / n), lerp(z0, z1, from / n)], E = [lerp(x0, x1, i / n), lerp(z0, z1, i / n)]; if (far) run(low, 'bay', ...A, ...E, yaw); else { run(dam, 'side', ...A, ...E, yaw); run(dam, 'kerb', ...A, ...E, yaw); } from = -1; }
      }
    }
  }
  for (const { key, list, tops } of bags.values()) {
    const K = kinds.get(key), cut = tops[0] > 0; let geo = K.geo; if (cut) { geo = new THREE.BufferGeometry(); for (const a in K.geo.attributes) geo.setAttribute(a, K.geo.attributes[a]); Twins.same(geo, K.geo); geo.boundingSphere = K.geo.boundingSphere; geo.setAttribute('aTop', new THREE.InstancedBufferAttribute(new Float32Array(tops), 1)); }
    const m = new THREE.InstancedMesh(geo, stuff, list.length); list.forEach((x, i) => m.setMatrixAt(i, x)); m.computeBoundingSphere(); m.castShadow = K.shadow && !cut; m.receiveShadow = true; B.group.add(m);
  }
  B.pieces = [kinds.size, bags.size];
}
function stairs(B) {
  const rng = makeRng(5);
  for (const F of FLOORS) {
    if (!F.stair) continue; const [a, b, c, d] = F.R, X = F.axis === 'x', g = new Geo({ dye: 'wall' });
    stair(g, rng, { x: X ? 1 : 0, a: X ? a : c, b: X ? b : d, w: X ? [c, d] : [a, b], ya: F.ya, yb: F.yb }); redye(g, 0, STUFF[F.area]);
    const m = g.mesh(stuff, false); m.receiveShadow = true; B.group.add(m);
  }
}

// ================================================================== what stands there
const COLUMN = [
  (g, r, H = 9) => { g.cyl(r * 1.3, r * 1.45, 0.5, 14, { p: [0, 0.25, 0], v: [0.14, 0.4] }); g.cyl(r * 1.2, r * 1.2, 0.09, 14, { p: [0, 0.54, 0], v: 0.6, dye: 'brass' }); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.cyl(r * 0.36, r * 0.42, H, 7, { p: [Math.cos(a) * r * 0.62, H / 2 + 0.5, Math.sin(a) * r * 0.62], v: [0.46, 0.02], dye: i % 2 ? 'verdigris' : 'wall' }); } for (const y of [1.7, 3.6, 5.8]) g.torus(r * 1.02, 0.11, 6, 18, { p: [0, y, 0], r: [HALF, 0, 0], v: 0.56 * (1 - y / 9), dye: 'brass' }); },
  (g, r) => { const u = [-0.85, -0.72, -0.3, 0.3, 0.72, 0.85], y = r * 0.62; g.sweep(u.map((q) => [q * r, y, 0]), (t, j) => r * [0.9, 1, 0.72, 0.72, 1, 0.9][j], { sides: 18, v: 0.66, dye: 'bone', capA: true, capB: true }); for (const s of [-1, 1]) { g.torus(r * 0.62, r * 0.09, 6, 24, { p: [s * r * 0.86, y, 0], r: [0, HALF, 0], v: 0.46, dye: 'bone' }); g.sweep([[0, y + r * 0.3, s * r * 0.5], [0, y + r * 0.7, s * r * 1.15], [-r * 0.15, y + r * 0.5, s * r * 1.75], [-r * 0.3, y - r * 0.1, s * r * 2.05]], (t) => r * (0.32 - 0.2 * t), { sides: 8, flat: [1.2, 0.7], v: 0.62, dye: 'bone', capB: true }); } g.sweep([[r * 0.1, y + r * 0.6, 0], [-r * 0.1, y + r * 1.5, 0], [-r * 0.5, y + r * 2.5, 0], [-r * 0.95, y + r * 3.1, 0]], (t) => r * (0.42 - 0.26 * t), { sides: 9, flat: [1, 0.36], up: [1, 0, 0], v: (t) => 0.56 + 0.2 * t, dye: 'bone', capB: true }); },
  (g, r) => { g.box(r * 1.7, 0.5, r * 1.7, { p: [0, 0.25, 0], v: [0.12, 0.36], dye: 'basalt' }); g.cyl(r * 0.94, r * 1.02, 1.5, 12, { p: [0, 1.2, 0], v: [0.16, 0.42], dye: 'iron' }); for (const y of [0.8, 1.6]) g.torus(r * 1.0, 0.1, 6, 18, { p: [0, y, 0], r: [HALF, 0, 0], v: 0.5, dye: 'brass' }); g.cyl(r * 0.8, r * 0.8, 0.05, 14, { p: [0, 1.96, 0], c: [ACCENT.fire.deep, ACCENT.fire.mid], ink: 0 }); for (const [x, z, q, a] of [[-0.3, 0.25, 0.36, 0], [0.2, -0.42, 0.24, 1], [0.44, 0.1, 0.2, 2], [0.16, 0.5, 0.17, 0.5], [-0.46, -0.3, 0.15, 1.4]]) g.cyl(r * q, r * q * 1.08, 0.07, 5, { p: [x * r, 2.0, z * r], r: [0, a, 0], s: [1.25, 1, 0.8], v: 0.12, dye: 'basalt' }); g.torus(r * 0.88, 0.17, 7, 20, { p: [0, 1.96, 0], r: [HALF, 0, 0], v: 0.36, dye: 'basalt' }); },
  (g, r) => { const N = 9; for (let i = 0; i < N; i++) { const a = (i / N) * TAU, c = Math.cos(a), s = Math.sin(a); g.sweep([[c * r, -0.2, s * r], [c * r * 1.06, 1, s * r * 1.06], [c * r * 0.86, 2.3, s * r * 0.86], [c * r * 0.4, 3.3, s * r * 0.4], [c * 0.1, 3.7, s * 0.1]], (t) => 0.3 * r * (1 - 0.6 * t), { sides: 7, v: (t) => 0.3 + 0.2 * t, dye: 'husk' }); } g.sph(r * 0.82, 14, 10, { p: [0, 1.5, 0], s: [1, 1.75, 1], c: [ACCENT.brood.deep, ACCENT.brood.mid], ink: 0 }); },
  (g, r, H = 14) => { g.cyl(r * 1.35, r * 1.5, 0.6, 12, { p: [0, 0.3, 0], v: [0.12, 0.36], dye: 'spire' }); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU, big = i % 2; g.sweep([[Math.cos(a) * r * 1.0, 0.4, Math.sin(a) * r * 1.0], [Math.cos(a) * r * 0.74, 2.4, Math.sin(a) * r * 0.74], [Math.cos(a) * r * 0.66, 7, Math.sin(a) * r * 0.66], [Math.cos(a) * r * 0.9, H, Math.sin(a) * r * 0.9]], r * (big ? 0.3 : 0.22), { sides: 7, v: (t) => 0.44 * (1 - t) ** 1.6, dye: big ? 'iron' : 'spire' }); } for (let q = 0; q < 6; q++) g.torus(r * (0.98 - q * 0.012), 0.1 + (q % 2) * 0.05, 6, 20, { p: [0, 0.7 + q * 1.25, 0], r: [HALF, 0, 0], v: 0.66 * (1 - q / 7.5), dye: 'brass' }); },
  // a trunk, bound in iron, gnawed and clawed, with rings to tie something to and the skull of something that was. low: something
  // has run into it, and what is left stands no higher than a man
  (g, r, low) => {
    const T = r * 0.7; for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; g.sweep([[Math.cos(a) * r, 0, Math.sin(a) * r], [Math.cos(a) * T, 0.5, Math.sin(a) * T], [Math.cos(a) * T * 0.8, 1.3, Math.sin(a) * T * 0.8]], (t) => 0.2 * (1 - t) + 0.05, { sides: 7, v: 0.4, dye: 'wood' }); }
    if (low) {
      g.sweep([[0, -0.1, 0], [0.02, 0.5, 0], [0, 1.05, 0]], (t) => T * (1.06 - 0.08 * t), { sides: 11, v: (t) => 0.3 + 0.1 * t, dye: 'wood', capB: true }); g.cyl(T * 0.8, T * 0.86, 0.1, 11, { p: [0, 1.07, 0], v: 0.62, dye: 'bone' });
      for (let i = 0; i < 11; i++) { const a = i * 2.4, q = T * (0.3 + 0.62 * ((i * 0.37) % 1)), h = 0.3 + 0.62 * ((i * 0.61) % 1), c = Math.cos(a) * q, s = Math.sin(a) * q; g.cone(0.12, h, 4, { p: [c, 1.05 + h / 2, s], r: [0.18 * Math.sin(a), a, -0.18 * Math.cos(a)], s: [1, 1, 0.55], v: [0.4, 0.78], dye: i % 3 ? 'wood' : 'bone' }); }
      for (let i = 0; i < 5; i++) { const a = i * 1.3 + 0.3; g.box(0.05, 0.5, 0.05, { p: [Math.cos(a) * T * 1.0, 0.72, Math.sin(a) * T * 1.0], r: [0, -a, 0.35], v: 0.72, dye: 'bone', ink: 0 }); }
      g.torus(T * 1.05, 0.1, 6, 20, { p: [0, 0.5, 0], r: [HALF, 0, 0], v: 0.52, dye: 'iron' }); g.torus(T * 0.82, 0.09, 6, 20, { p: [T * 1.25, 0.12, T * 0.55], r: [HALF - 0.12, 0, 0.1], v: 0.46, dye: 'iron' });       // a hoop of it has come off
      return;
    }
    g.sweep([[0, -0.1, 0], [0.03, 1.2, 0], [0, 2.6, 0.04], [0.04, 3.7, 0]], (t) => T * (1.06 - 0.24 * t + 0.05 * Math.sin(t * 17)), { sides: 11, v: (t) => 0.3 + 0.2 * t, dye: 'wood', capB: true });
    for (let i = 0; i < 9; i++) { const a = i * 2.4, y = 0.9 + (i % 4) * 0.42; g.box(0.05, 0.62, 0.05, { p: [Math.cos(a) * T * 0.97, y, Math.sin(a) * T * 0.97], r: [0, -a, 0.3], v: 0.72, dye: 'bone', ink: 0 }); }
    for (const y of [0.62, 2.3, 3.3]) g.torus(T * 1.0, 0.1, 6, 20, { p: [0, y, 0], r: [HALF, 0, 0], v: 0.52, dye: 'iron' });
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.9; g.torus(0.2, 0.05, 5, 14, { p: [Math.cos(a) * (T + 0.16), 2.12, Math.sin(a) * (T + 0.16)], r: [0, -a, 0], v: 0.6, dye: 'iron' }); }
    g.at([0, 3.95, 0], [0.12, 0.78, 0], (q) => { q.sph(0.4, 12, 9, { p: [0, 0.18, 0], s: [0.95, 0.82, 1.1], v: 0.7, dye: 'chalk' }); q.loft([[0, 0.1, 0.2, 0.3], [0, 0, 0.62, 0.22], [0, -0.1, 1.0, 0.14]], { sides: 9, v: 0.66, dye: 'chalk', capB: true }); for (const s of [-1, 1]) { q.sph(0.13, 8, 6, { p: [s * 0.2, 0.17, 0.36], v: 0.04, dye: 'spire', ink: 0 }); q.sweep([[s * 0.28, 0.34, -0.05], [s * 0.72, 0.6, 0.0], [s * 0.98, 0.42, 0.42], [s * 0.86, 0.3, 0.86]], (t) => 0.14 * (1 - t) + 0.015, { sides: 8, v: 0.6, dye: 'bone', capB: true }); } });
  },
  // a flask as tall as two men, and in it, wound about nothing, one that never hatched
  (g, r) => {
    g.cyl(r * 1.24, r * 1.36, 0.34, 18, { p: [0, 0.17, 0], v: [0.16, 0.46], dye: 'blain' }); g.torus(r * 1.12, 0.09, 6, 28, { p: [0, 0.38, 0], r: [HALF, 0, 0], v: 0.6, dye: 'brass' }); g.cyl(r * 0.96, r * 1.06, 0.3, 18, { p: [0, 0.54, 0], v: [0.2, 0.44], dye: 'ichor' });
    const at = (t) => r * [0.7, 0.96, 1, 0.98, 0.84, 0.5, 0.36][Math.round(t * 6)], y = [0.66, 1.0, 1.7, 2.5, 3.05, 3.42, 3.7];
    g.sweep(y.map((q) => [0, q, 0]), at, { sides: 22, v: (t) => 0.46 + 0.36 * t, dye: 'fume', sm: true });
    const n = 44, w = (t) => { const a = 0.4 - t * 9.2, q = r * (0.9 - 0.12 * Math.abs(t - 0.4)); return [Math.cos(a) * q, 0.98 + t * 1.86, Math.sin(a) * q]; };
    g.sweep(Array.from({ length: n + 1 }, (_, i) => w(i / n)), (t, i) => r * (0.09 + 0.17 * Math.min(1, t * 3)) * (i % 2 ? 1 : 0.84) * (t > 0.94 ? 0.8 : 1), { sides: 8, v: (t, i) => (i % 2 ? 0.42 : 0.2), dye: 'abyss', capA: true, capB: true });
    { const p = w(1), a = 0.4 - 9.2; for (let i = 0; i < 4; i++) { const b = (i / 4) * TAU + 0.5; g.sweep([p, [p[0] + Math.sin(a) * 0.12 + Math.cos(b) * 0.09 * Math.cos(a), p[1] + Math.sin(b) * 0.09 + 0.02, p[2] - Math.cos(a) * 0.12 + Math.cos(b) * 0.09 * Math.sin(a)], [p[0] + Math.sin(a) * 0.3, p[1] + 0.05, p[2] - Math.cos(a) * 0.3]], (t) => 0.1 * (1 - t) + 0.015, { sides: 6, v: 0.56, dye: 'gum' }); } }
    for (const [x, q, z, b] of [[0.5, 1.5, 0.92, 0.07], [0.95, 2.3, 0.42, 0.055], [0.2, 2.7, 0.98, 0.05], [0.86, 1.2, 0.62, 0.045], [0.7, 2.95, 0.58, 0.06]]) g.sph(b, 8, 6, { p: [x * r, q, z * r], v: 0.96, dye: 'fume', ink: 0 });
    for (const [a, l, h, q] of [[2.2, 1.5, 0.13, 1.95], [2.55, 0.8, 0.07, 1.75]]) g.at([Math.cos(a) * r * 1.0, q, Math.sin(a) * r * 1.0], [0, HALF - a, 0], (e) => e.extrude(lensShape(l, h), 0.05, { p: [0, 0, 0], r: [0, 0, HALF], v: 0.98, dye: 'chalk', ink: 0 }, 'flG' + l));
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 1.4, c = Math.cos(a), s = Math.sin(a); g.sweep([[c * r * 1.16, 0.3, s * r * 1.16], [c * r * 1.24, 1.2, s * r * 1.24], [c * r * 1.18, 2.4, s * r * 1.18], [c * r * 0.74, 3.36, s * r * 0.74]], (t) => 0.1 * (1 - 0.5 * t), { sides: 7, v: 0.56, dye: 'bone' }); }
    g.cyl(r * 0.5, r * 0.58, 0.34, 16, { p: [0, 3.76, 0], v: [0.3, 0.56], dye: 'brass' }); g.torus(r * 0.56, 0.08, 6, 20, { p: [0, 3.62, 0], r: [HALF, 0, 0], v: 0.62, dye: 'brass' });
    g.sweep(Array.from({ length: 41 }, (_, i) => { const t = i / 40, a = -PI * 0.75 - 1.1 * t, q = r * (0.05 + 1.62 * smooth(Math.min(1, t * 2.1))); return [Math.cos(a) * q, t < 0.3 ? 3.86 + 0.42 * Math.sin((t / 0.3) * HALF) : lerp(4.28, -0.05, smooth((t - 0.3) / 0.7) ** 0.86), Math.sin(a) * q]; }), (t, i) => 0.2 * (i % 2 ? 1 : 0.8), { sides: 8, v: (t, i) => (i % 2 ? 0.52 : 0.22), dye: 'ichor' });
  },
  dustColumn, dustColumn,
];
function columns(B) {
  const bags = new Map();
  for (const S of SOLIDS.slice(0, PILLARS)) { const F = floorAt(S[0], S[1]); if (!F) continue; const key = F.area + '|' + S[2] + '|' + !!S.low; if (!bags.has(key)) bags.set(key, { area: F.area, r: S[2], low: S.low, at: [] }); bags.get(key).at.push([S[0], F.y, S[1]]); }
  const M = new THREE.Matrix4();
  for (const { area, r, low, at } of bags.values()) { const g = new Geo({ dye: 'wall' }); COLUMN[area](g, r, low); const m = new THREE.InstancedMesh(g.build(), stuff, at.length); at.forEach(([x, y, z], i) => { M.makeRotationY(area === BLIGHT ? 0 : (x * 7 + z * 3) % 6); M.setPosition(x, y, z); m.setMatrixAt(i, M); }); m.computeBoundingSphere(); m.castShadow = m.receiveShadow = true; B.group.add(m); }
}

// Fires on posts, wherever somebody would have put one: beside the stairs, along the ways, in the corners.
const LAMPS = [
  [12.6, 3.1], [12.6, -3.1], [4.2, -3.6], [-4, 10.7], [2.1, 14.2], [-17.8, 17], [-12.9, 23.4], [16.8, 8.2], [24.2, 8.2], [30.2, -7.9], [37, -7], [45, 5], [6.9, 14.9], [33.1, 14.9], [21.5, 18.4], [6.9, 40.1], [23.0, 40.1], [30.0, 40.1], [26.5, 47.6], [19.2, 62.2],
  [43, 48.2], [59.2, 48], [59.2, 64], [73, 51], [85, 51], [98.8, 51], [83.2, 42], [107.6, 50.4], [131, 65], [116.8, 34.4], [123.2, 34.4],
  [107, 77.6], [133, 77.6], [133, 91], [107, 91], [86, 82.6], [74.4, 90.6], [50, 83], [76.0, 104.0], [84.6, 112.6], [107, 98.8], [113.1, 110.1], [67, 122], [93, 122], [67, 140], [93, 140], [59, 128],
  [101, 126.2], [118.5, 135.4], [133.6, 127.2], [142.6, 134.6], [134, 103], [128, 149], [148.6, 163.6],
  [118, 150], [118, 164], [85.2, 150], [85.2, 164], [73, 149], [73, 165], [58, 149], [58, 165], [92, 172], [109, 172],
  [23.2, 73.7], [29.7, 73.7], [36.8, 73.7], [43.3, 77], [10.7, 73.7], [34.8, 85.3], [42.4, 85.3], [-6.3, 72.7], [5.3, 72.7], [-6.3, 83.3], [10.7, 93.1], [34.9, 93.1], [25.6, 93.1], [10.4, 105.3], [17.7, 105.3], [41.3, 105.3],
  [141, 81.3], [141, 91.2], [142.2, 76.9], [148.9, 76.9], [159.2, 91.2], [148.2, 68.8], [141.8, 65.4], [166.3, 68.8], [174.2, 65.6], [175.2, 47.2], [181.8, 42.2], [166.8, 76.9], [173.4, 76.9], [174.2, 91.2], [164, 87.1], [171.4, 91.2],
  [153.8, 32.1], [153.8, 26.3], [161.5, 32.1], [171.5, 32.1], [161.5, 14], [171.5, 14], [179.2, 32.3], [187.9, 28.4],
  [165.75, 104.75], [170.25, 104.75], [158.4, 110.4], [158.4, 119.6], [146.3, 118.2], [146.3, 125.8],
  [9.6, 113.1], [18, 112.9], [2.1, 118.8], [26.9, 121.5], [27.3, 126.6], [-11.4, 120], [-11.4, 129.4], [35.4, 122.6], [45, 125.3], [53.4, 122.6], [50.7, 111], [53.4, 101.4],
];
function lamps(B) {
  const parts = AREAS.map(() => new Sheaf({ dye: 'wall' }, 24));
  for (const [x, z] of LAMPS) { const F = floorAt(x, z); if (!F) { console.warn('a lamp over nothing', x, z); continue; } const g = parts[F.area].to(x, z), n = g.D.length, f = lamp(g, x, F.y, z, F.area === ROOT ? 2 : 1.4); redye(g, n, STUFF[F.area]); if (F.area === ROOT) f.s = 0.62; B.flames.push(f); }
  for (const s of parts) s.hang(B.group, stuff);
}

// ================================================================== the whole of it
let B = null, away = [], work = null;
// a stretch of the work; true once it is done
const stretch = () => { const r = (work ||= build()).next(); if (r.done) { B = r.value; work = null; } return !!B; };
const _v = new THREE.Vector3();
export const Gyre = {
  get on() { return !!B && B.group.visible; },
  get made() { return !!B; },
  get flames() { return B.flames; },
  get group() { return B.group; },
  get stuff() { return stuff; },
  // all of it, now
  make() { while (!B) stretch(); return B; },
  // or a little at a time, for whoever still has something else to do: true once it stands
  prepare() { return !!B || stretch(); },
  enter(keep) {
    this.make();
    away = gfx.scene.children.filter((o) => o.visible && o !== B.group && !o.isLight && !keep.has(o) && !o.userData.everywhere && o !== gfx.sun.target); for (const o of away) o.visible = false;
    B.group.visible = true; B.sunAt = gfx.sun.position.clone();
    for (const f of [...B.flames, ...B.top.flames]) f.lamp = Lights.add(f.x, f.y + 0.5, f.z, { r: 4 + f.s * 5, power: 0.85 + f.s * 0.5, flicker: 0.28, keep: true, below: true });
    for (const l of B.glows) l.lamp = Lights.add(l.x, l.y, l.z, { r: l.r, power: l.power, color: l.color, keep: true, below: true });
  },
  leave() {
    if (!this.on) return;
    this.climb(false); B.group.visible = false; hole.value.w = 0;
    for (const o of away) o.visible = true; away = [];
    gfx.sun.position.copy(B.sunAt); gfx.sun.target.position.set(0, 0, 0);
    for (const f of [...B.flames, ...B.top.flames, ...B.glows]) if (f.lamp) { f.lamp.dead = true; f.lamp = null; }
  },
  // the top of the spire, or everything below it: nobody sees both
  climb(up) { if (up === B.spire.visible) return; B.top.fire.mesh.visible = up; if (up) { B.low = B.group.children.filter((o) => o.visible); for (const o of B.low) o.visible = false; } else { for (const o of B.low || []) o.visible = true; B.low = null; } B.spire.visible = up; },
  update(dt, p) {
    B.t += dt; const t = B.t; { const F = floorAt(p.x, p.z); if (F) this.climb(F.area === SPIRE); else if (p.y > 80) this.climb(true); }          // (nothing down there lies higher than 46)
    if (B.spire.visible) { const high = p.y > 82; B.rooms.visible = !high; B.crown.root.visible = high && Math.abs(p.x - 150) < 30; if (high) B.crown.update(dt); else B.top.light(p); }          // (from the Crown one would see the rooms below, beside it)
    for (const f of B.spire.visible ? B.top.flames : B.flames) { if (Math.abs(f.x - p.x) + Math.abs(f.z - p.z) < 60) f.glow.material.opacity = f.k * (0.3 + (Math.sin(t * 13 + f.ph) * 0.14 + Math.sin(t * 23.7 + f.ph * 2) * 0.1) * 0.45); if (f.lamp) f.lamp.power = (0.85 + f.s * 0.5) * f.k; }
    gfx.sun.target.position.set(p.x, p.y, p.z); gfx.sun.position.set(p.x - 38, p.y + 62, p.z + 24);
  },
  get top() { return B && B.top; }, get crown() { return B && B.crown; },          // the rooms of the Spire, and what stands over them
  get caps() { return B.caps; },          // descent.js moves them, in the fight's own time
  get moat() { return B.moat; },          // and young.js the poison round the Cradle, and what hangs over it
  get pods() { return B.pods; },
  // The colour of the poison down there, this time
  hue(h) { if (!FUMES[h]) return; setFume(h); setMire(h); for (const l of B.glows) if (l.fume) { l.color = FUMES[h].core; if (l.lamp) { l.lamp.dead = true; l.lamp = Lights.add(l.x, l.y, l.z, { r: l.r, power: l.power, color: l.color, keep: true, below: true }); } } },
  look(p, dt) { const c = gfx.camera; c.updateMatrixWorld(); sill.value = p.y + 1.3; _v.set(p.x, p.y + 0.9, p.z).applyMatrix4(c.matrixWorldInverse); hole.value.set(_v.x, _v.y, _v.z, damp(hole.value.w, 1.9, 6, dt)); },
};

function* build() {
  const B = { group: new THREE.Group(), spire: new THREE.Group(), rooms: new THREE.Group(), flames: [], glows: [], t: 0 }, T = [performance.now()], tick = () => T.push(performance.now());
  draw(); tick(); yield; stuff = material();
  const floors = yield* pavements(gfx.quality === 'low' ? 512 : 1024); yield; grounds(B, floors); tick(); yield;
  layOut(B); tick(); yield; stairs(B); yield; columns(B); lamps(B); tick(); yield;
  { const things = new Sheaf({ dye: 'verdigris' }, 24); dustThings(things, B); things.hang(B.group, stuff); } tick(); yield;
  { const cut = {}; makeSpire(B, stuff, (area, i) => new THREE.Mesh((cut[area] ??= (() => { const g = new Geo({ dye: 'wall' }); BAYS[area](g, makeRng(area * 7 + 3), i % 3, false); redye(g, 0, STUFF[area]); return g.build(); })()), stuff)); } yield; B.crown = makeCrown(B, stuff); tick(); yield;
  liquids(B); yield; falls(B, landmarks(B, stuff)); pour(B); tick(); yield;
  B.fires = FIRES.map((f) => { const o = makeCamp(f.x, groundAt(f.x, f.z - 1.6), f.z, stuff); o.id = f.id; o.name = f.name; const up = byId.control === floorAt(f.x + 1.6, f.z + 1.6); (up ? B.rooms : B.group).add(o.root); (up ? B.top.flames : B.flames).push(o.flame); return o; });
  B.caskets = CASKETS.map((c) => { const o = makeCasket(c.x, floorAt(c.x, c.z).y, c.z, c.yaw, stuff); o.id = c.id; B.group.add(o.root); return o; });
  B.gates = GATES.map((c) => { const o = Object.assign(c.dream ? makeDream(c.x, c.z, c.axis, stuff, B.sand) : c.lens ? makeShutter(c.x, groundAt(c.x, c.z), c.z, c.half, stuff) : c.iris ? makeIris(c.x, groundAt(c.x, c.z), c.z, c.axis, c.half, stuff, !!c.key) : makeGate(c.x, groundAt(c.x, c.z), c.z, c.axis, c.half, stuff), c); (c.lens ? B.rooms : B.group).add(o.root); return o; });
  B.levers = LEVERS.map((c) => { const o = Object.assign(makeLever(c.x, floorAt(c.x, c.z).y, c.z, c.yaw, stuff), c); o.set(0); (floorAt(c.x, c.z + 0.6).area === SPIRE ? B.rooms : B.group).add(o.root); return o; });
  B.cages = CAGES.map((c) => { const low = makeCage(c.at[0], groundAt(...c.at), c.at[1], stuff, 30), high = makeCage(c.top[0], byId.wheel.y, c.top[1], stuff), shaft = makeShaft(c.top[0], byId.wheel.y, c.top[1], stuff); B.group.add(low.root, high.root, shaft.root); return { ...c, low, high, shaft }; });
  yield;
  B.capstan = makeCapstan(CAPSTAN[0], byId.wheel.y, CAPSTAN[1], stuff, CAGES.map((c) => c.top)); B.group.add(B.capstan.root);
  B.lids = makeLids(stuff); B.lids.set(0); B.group.add(B.lids.root);
  B.caps = makeCaps(stuff); B.pods = makePods(stuff); B.group.add(B.caps.root, B.pods.root);
  B.lift = makeLift(stuff); B.lift.position.set(0, byId.landing.y, 0); B.group.add(B.lift);
  B.fire = standingFire(B.flames); for (const q of B.flames) q.k ??= 1; B.fire.place(); B.group.add(B.fire.mesh); B.fire.mesh.frustumCulled = false;
  B.top.fire = standingFire(B.top.flames); for (const q of B.top.flames) q.k ??= 1; B.top.fire.mesh.frustumCulled = false; B.top.fire.mesh.visible = false; B.rooms.add(B.top.fire.mesh); { const place = B.fire.place; B.fire.place = () => { place(); B.top.fire.place(); }; }
  const rng = makeRng(3); for (const q of [...B.flames, ...B.top.flames]) { q.glow = glowSprite(q.s * 4.4, 0.3 * q.k, ACCENT.fire.mid); q.glow.position.set(q.x, q.y + 0.3, q.z); q.ph = rng() * 9; (B.top.flames.includes(q) ? B.rooms : B.group).add(q.glow); }
  B.spire.visible = false; B.spire.add(B.rooms); B.group.add(B.spire); B.group.visible = false; gfx.scene.add(B.group); tick();
  B.took = T.slice(1).map((t, i) => Math.round(t - T[i]));
  return B;
}
// Burnt rock where the lake of fire ends, and nothing else does.
function shore(B) {
  const rng = makeRng(77), rock = new Geo({ dye: 'basalt' }), at = []; rock.ico(1, 1, { s: [1, 0.8, 1], v: [0, 0.24] }); rock.warp((x, y, z, i, o) => { const k = 1 + 0.16 * Math.sin(x * 5 + z * 3) + 0.12 * Math.sin(y * 7 - x * 4); o[0] = x * k; o[1] = y * k; o[2] = z * k; });
  const put = (x, z, r) => { if (floorAt(x, z) && groundAt(x, z) < LAVA_Y + 4) return; at.push(new THREE.Matrix4().compose(new THREE.Vector3(x, LAVA_Y - 0.3 + rng.range(-0.3, 0.7), z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rng() * 0.6, rng() * TAU, rng() * 0.6)), new THREE.Vector3(r, r * rng.range(0.8, 1.7), r))); };
  for (let q = 62; q < 121; q += 1.5) { put(106.4 + rng.range(-1, 0.8), q, rng.range(1.2, 2.3)); if (q < 92) put(40 + rng.range(-1, 1), q, rng.range(1.2, 2.2)); else put(40 + rng.range(-1, 1), q, rng.range(1, 2)); }
  for (let q = 40; q < 107; q += 1.5) if (q < 74 || q > 86) put(q, 119.6 + rng.range(-1, 0.6), rng.range(1.1, 2.1));
  const m = new THREE.InstancedMesh(rock.build(), stuff, at.length); at.forEach((x, i) => m.setMatrixAt(i, x)); m.computeBoundingSphere(); m.receiveShadow = true; B.group.add(m);
}
// The crucible, full, and what runs out of it into the lake.
function pour(B) {
  const P = B.pour, top = new THREE.Mesh(new THREE.CircleGeometry(3.12, 36).rotateX(-HALF), lavaMaterial(0.55, 3.2)); top.position.set(89, 32.6 - 0.3, 73); top.rotation.z = 0.1; B.group.add(top);
  const h = P.y - LAVA_Y; for (const r of [0, HALF]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, h), pourMaterial()); m.position.set(P.x, P.y - h / 2, P.z); m.rotation.y = PI / 4 + r; B.group.add(m); }
  B.glows.push({ x: 20.5, y: byId.last.y + 5, z: 147.5, r: 17, power: 1.1, color: GAZE.core });
  B.glows.push({ x: P.x, y: LAVA_Y + 5, z: P.z, r: 16, power: 1.2, color: ACCENT.fire.light });
}
function falls(B, list) { for (const [x, y, z, w, h] of list) for (const r of [0, HALF]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), waterMaterial(2)); m.material.side = THREE.DoubleSide; m.position.set(x, y - h / 2, z); m.rotation.y = PI / 4 + r; B.group.add(m); } }
function liquids(B) {
  const plane = (x0, x1, z0, z1, y, mat) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-HALF), mat); m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); B.group.add(m); return m; };
  for (const [a, b, c, d] of POOLS) plane(a, b, c, d, POOL_Y, waterMaterial(4));
  plane(40, 106, 62, 119.4, LAVA_Y, lavaMaterial());
  mires(B);
  shore(B);
  plane(-160, 320, -160, 340, -22, waterMaterial(3));
}
// The one that lies round the Cradle. It rises (young.js), runs in over the floor from every side as far as the groove, and runs back.
function moat(B, q, slant) {
  const [cx, cz, r1] = q.D, isle = FLOORS.find((F) => F.in === q.id), r0 = isle.D[2], h = isle.y - q.y, ways = FLOORS.filter((F) => F.R && !F.stair && F.name === isle.name && !F.shut).map((F) => F.R), low = q.y;
  const box = (x, z, [a, b, c, d]) => { const dx = Math.max(a - x, x - b), dz = Math.max(c - z, z - d); return dx < 0 && dz < 0 ? Math.max(dx, dz) : Math.hypot(Math.max(0, dx), Math.max(0, dz)); };
  const lake = mireRing([cx, cz, r0 - 0.4, r1], low, (x, z) => {
    const X = x - cx, Z = z - cz, r = Math.hypot(X, Z), k = (-X * slant[0] - Z * slant[1]) / r; let near = Math.min(r - r0, r1 - r - (X + Z < 0 ? 0.35 : 0)), cast = Math.min(Math.hypot(X - slant[0] * h, Z - slant[1] * h) - r0, k > 0 ? r1 - r - 6.5 * k : 9);
    for (const R of ways) { near = Math.min(near, box(x, z, R) - 0.1); cast = Math.min(cast, box(x - slant[0] * h, z - slant[1] * h, R)); } return [Math.max(0, near), cast];
  }), sheet = mireTide([cx, cz, 5.5, r0 + 0.2], isle.y + 0.06), glows = [];
  sheet.visible = false; B.group.add(lake, sheet);
  for (let i = 0; i < 7; i++) { const a = -1.2 + (i / 7) * TAU, g = { x: cx + Math.cos(a) * 13.7, y: low + 1.5, z: cz + Math.sin(a) * 13.7, r: 8, power: 0.6, color: FUMES.green.core, fume: true }; B.glows.push(g); glows.push(g); }
  return {
    k: 0, front: r0 + 1.4, x: cx, z: cz, r0, r1, low, floor: isle.y, ways, lamps: LAMPS.filter(([x, z]) => Math.hypot(x - cx, z - cz) < r0),
    get y() { return q.y; },
    // k: how far it has risen (1: just over the floor); front: how near to the middle it has come
    set(k, front) { if (k === this.k && front === this.front) return; this.k = k; this.front = front; q.y = low + k * (isle.y + 0.05 - low); lake.position.y = q.y - low; sheet.visible = k > 0.93 && front < r0 + 1.2; TIDE.uFront.value = front; },
    wet(x, z, y) { return this.k > 0.93 && y < isle.y + 0.35 && Math.hypot(x - cx, z - cz) > this.front + 0.25; },          // is that in it?
  };
}
// The mire of the Blight, and the two throats it comes from.
function mires(B) {
  const slant = [38 / 62, -24 / 62];                                       // where the shadow of a thing falls, for every metre that it is high
  for (const q of BASINS) {
    if (q.D) { B.moat = moat(B, q, slant); continue; }
    const [a, b, c, d] = q.R, caps = FLOORS.filter((F) => F.in === q.id && F.cap), banks = FLOORS.filter((F) => !F.cap && !F.stair && F.R && F.area === q.area && F.R[1] > a && F.R[0] < b && F.R[3] > c && F.R[2] < d), isles = FLOORS.filter((F) => F.in === q.id && !F.cap && F.D), stems = q.id === 'swamp' ? [...POURS.map(([x, z]) => [x, z, 0.95]), ...DROWNED.map(([x, z, r]) => [x, z, r * 0.95])] : [];
    const box = (x, z, [x0, x1, z0, z1]) => { const dx = Math.max(x0 - x, x - x1), dz = Math.max(z0 - z, z - z1); return dx < 0 && dz < 0 ? Math.max(dx, dz) : Math.hypot(Math.max(0, dx), Math.max(0, dz)); };
    B.group.add(mirePool(q.R, q.y, (x, z) => {
      let near = 3, cast = 3;
      for (const F of caps) { const [X, Z, r] = F.D, h = F.y - q.y; near = Math.min(near, Math.hypot(x - X, z - Z) - (F.sinks ? 0.14 : 0.3 + r * 0.17)); cast = Math.min(cast, Math.hypot(x - X - slant[0] * h, z - Z - slant[1] * h) - r); }
      for (const F of banks) { const h = F.y - q.y; near = Math.min(near, box(x, z, F.R) - 0.1); cast = Math.min(cast, box(x - slant[0] * h, z - slant[1] * h, F.R)); }
      for (const F of isles) { const [X, Z, r] = F.D, h = F.y - q.y; near = Math.min(near, Math.hypot(x - X, z - Z) - r); cast = Math.min(cast, Math.hypot(x - X - slant[0] * h, z - Z - slant[1] * h) - r); }
      for (const [X, Z, r] of stems) near = Math.min(near, Math.hypot(x - X, z - Z) - r);
      near = Math.min(near, x - a - 0.35, z - c - 0.35, b - x, d - z); cast = Math.min(cast, x - a - (b - a > 10 ? 4.6 : 0.5) + 0.8 * Math.sin(z * 0.9)); return [Math.max(0, near), cast];
    }));
  }
  const y = BASINS[0].y;
  for (const [x, z, h] of POURS) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.98, h - y + 0.3, 18, 1, true, -PI / 4, PI), mirePour()); m.position.set(x, (h + y - 0.3) / 2, z); B.group.add(m); }
  for (const [x, z, r, k] of [[158.2, 38.5, 10, 0.8], [175.4, 38.2, 10, 0.8], [145.4, 44.4, 9, 0.7], [156.6, 64.2, 9, 0.6], [145, 57, 8, 0.45], [171, 58.4, 9, 0.55], [163, 46.6, 9, 0.6], [186, 64, 9, 0.55], [186, 45.6, 7, 0.45]]) B.glows.push({ x, y: y + 1.6, z, r, power: k, color: FUMES.green.core, fume: true });
  B.glows.push({ x: 151, y: BASINS[1].y + 1.4, z: 88.4, r: 6.5, power: 0.6, color: FUMES.green.core, fume: true });
  for (const S of SOLIDS.slice(0, PILLARS)) if (S.length === 3 && floorAt(S[0], S[1])?.area === BLIGHT) B.glows.push({ x: S[0] + 0.9, y: groundAt(S[0], S[1]) + 2.1, z: S[1] + 0.9, r: 5, power: 0.5, color: FUMES.green.core, fume: true });
}
