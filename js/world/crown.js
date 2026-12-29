// The Crown: the round floor at the top of the Spire, before the Eye, with the seven great pyres about its rim. It is in seven pieces,
// a pyre on each, about a disc that is the head of the lift. What happens there is told by game/crown.js.

import { THREE, Geo, MAT, glowSprite } from '../core/gfx.js';
import { standingFire } from '../core/sprites.js';
import { ACCENT } from '../config.js';
import { clamp01, makeRng, smooth, TAU } from '../core/util.js';
import { Pens } from './floortex.js';
import { lensShape, cowl, smoothed } from './arena.js';
import { GAZE } from './gyrethings.js';
import { byId, CROWN, PYRE_AT, wayOf } from './gyremap.js';
import { pyreShape, bowlAt } from './pyres.js';
import { P } from './spire.js';
import { Ray } from './rays.js';

const PI = Math.PI, HALF = PI / 2, FRONT = PI / 4, SIZE = 0.92, N = 7, IN = CROWN.hub - 0.06, OUT = CROWN.r;
export const BOWL = bowlAt(1) * SIZE;                                                    // how high the fire is over the floor
const EYE = { r: 0, u: 14.2, y: 9.4, k: 0.52 }, W = 12, H = 5.6;                          // where the Eye is: away from the viewer, over the floor
export const EYE_AT = (() => { const [x, z] = P(EYE.r, EYE.u); return { x: CROWN.x + x, y: CROWN.y + EYE.y, z: CROWN.z + z }; })();

// ================================================================== the paintings
export function crownFloor(g, rng) {
  const { hued, g8, GOLD, stone, block } = Pens;
  for (const [r0, r1, n, v] of [[2.9, 4.6, 14, 0.24], [4.6, 6.5, 21, 0.2], [6.5, 8.5, 28, 0.25], [8.5, 11.95, 35, 0.18]]) for (let i = 0; i < n; i++) stone(g, rng, block(rng, r0, r1, (i / n) * TAU, ((i + 1) / n) * TAU, 0.035), v * rng.range(0.85, 1.18), [['#3a5468', 0.9], ['#465a70', 0.9], ['#4c4a6c', 0.85]][rng.int(0, 2)], 1);
  const inlay = (w, v, fn) => { for (const [o, k, q] of [[0.05, 0.05, w + 0.13], [0, v, w]]) { g.strokeStyle = o ? g8(k) : hued(k, GOLD, 1, 1.15); g.lineWidth = q; g.save(); g.translate(o * 0.6, o); g.beginPath(); fn(); g.stroke(); g.restore(); } };
  inlay(0.2, 0.52, () => g.arc(0, 0, 11.1, 0, TAU)); inlay(0.2, 0.5, () => g.arc(0, 0, 7.45, 0, TAU)); inlay(0.05, 0.62, () => g.arc(0, 0, 7.15, 0, TAU));
  for (let i = 0; i < N; i++) { const a = wayOf(i), e = a + PI / N, px = Math.cos(a) * CROWN.ring, py = Math.sin(a) * CROWN.ring; inlay(0.13, 0.5, () => { g.moveTo(Math.cos(e) * 3.2, Math.sin(e) * 3.2); g.lineTo(Math.cos(e) * 11, Math.sin(e) * 11); }); inlay(0.12, 0.55, () => g.arc(px, py, 1.75, 0, TAU)); inlay(0.09, 0.5, () => { g.moveTo(Math.cos(a) * 3.1, Math.sin(a) * 3.1); g.lineTo(px * 0.8, py * 0.8); }); }
  // in the middle, the Eye, as it is let into the sand far below
  g.save(); g.rotate(-PI / 4); const L = (w, h) => { const r = (w * w + h * h) / (2 * h), a = Math.asin(w / r); g.arc(0, r - h, r, -HALF - a, -HALF + a); g.arc(0, h - r, r, HALF - a, HALF + a); g.closePath(); };
  g.fillStyle = hued(0.12, '#1c2c50'); g.beginPath(); g.arc(0, 0, 2.95, 0, TAU); g.fill(); inlay(0.2, 0.56, () => g.arc(0, 0, 2.86, 0, TAU)); g.fillStyle = hued(0.34, '#2f5f98', 1, 1.1); g.beginPath(); L(2.7, 1.5); g.fill(); inlay(0.14, 0.62, () => L(2.7, 1.5));
  for (const [r, v, h] of [[1.2, 0.05, '#0a1020'], [1.05, 0.5, '#58a8e0'], [0.85, 0.2, '#1c4a88'], [0.45, 0.03, '#0a1020']]) { g.fillStyle = hued(v, h, 1, 1.1); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); } g.restore();
}

// ================================================================== the Eye
const shape = (fn, o, mat = MAT.toon) => { const g = new Geo(o); fn(g); return g.mesh(mat, false); };
// The iris: a disc of rings, facing +Z. dead: nothing looks out of it any more
export function iris(g, dead = false) {
  const disc = (q, d, e) => g.cyl(q, q, 0.08, 40, { r: [HALF, 0, 0], p: [0, 0, d], dye: 'gaze', ...e });
  disc(2.62, 0.12, { v: 0, dye: 'ink' }); disc(2.36, 0.14, { v: dead ? 0.3 : 2.4 }); disc(2.12, 0.16, { v: dead ? 0.12 : 0.36 }); disc(1.86, 0.18, { v: dead ? 0.24 : 2.4 });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, b = a + 0.62; g.beam([Math.cos(a) * 1.82, Math.sin(a) * 1.82, 0.24], [Math.cos(b) * 1.02, Math.sin(b) * 1.02, 0.24], 0.1, 0.02, { v: 0.3, dye: 'gaze' }); }
  disc(1.02, 0.2, { v: 0, dye: 'ink' }); disc(0.34, 0.23, { v: dead ? 0.2 : 2.4 });
}
function makeEye() {
  const root = new THREE.Group(); root.position.set(EYE_AT.x, EYE_AT.y, EYE_AT.z); root.rotation.y = FRONT; root.scale.setScalar(EYE.k);
  root.add(shape((g) => {
    const out = smoothed(cowl(1), 3), S = (q) => new THREE.Shape(out.map(([a, b]) => new THREE.Vector2(a * q, b * q))), plate = S(1); plate.holes.push(lensShape(W, H)); g.extrude(S(1.02), 1.8, { p: [0, 0, -2.6], v: 0.015 }); g.extrude(plate, 0.5, { p: [0, 0, -0.6], v: 0.04 });
    [[1.0, 0.62, 'spire', [0.06, 0.24]], [0.905, 0.34, 'brass', [0.3, 0.66]], [0.83, 0.42, 'spire', [0.06, 0.2]], [0.745, 0.42, 'spire', [0.06, 0.2]], [0.67, 0.24, 'brass', [0.3, 0.62]]].forEach(([q, w, dye, v], i) => { const L = smoothed(cowl(q, i > 2 ? 2 : i > 0 ? 1 : 0), 3); g.sweep(L.map(([a, b]) => [a, b, 0.24 - i * 0.06]), (t, j) => w * (dye === 'spire' && j % 3 === 0 ? 1.14 : 1), { sides: 6, v: (t) => v[0] + (v[1] - v[0]) * Math.sin(t * PI), dye, capA: true, capB: true }); });
    // it stands on a column of its own, out of the dark
    for (let i = 0; i < 16; i++) { const y = -9 - i * 3, r = 3.4 + i * 0.32; g.cyl(r * 0.94, r, 1.9, 18, { p: [0, y, -2], v: [0.02, 0.15] }); g.cyl(r * 0.8, r * 0.8, 1.2, 14, { p: [0, y - 1.5, -2], v: 0.02 }); g.box(r * 0.5, 1.2, 0.9, { p: [0, y, r * 0.9 - 2], v: [0.24, 0.5], dye: 'brass' }); }
    for (const s of [-1, 1]) [[11.4, 13, 1.0], [13.6, 7, 0.95], [15.6, 1.5, 0.9]].forEach(([px, top, w]) => { g.cyl(w, w, top + 46, 12, { p: [s * px, (top - 46) / 2, -2.6], v: [0.03, 0.14] }); g.cyl(w * 1.14, w * 1.14, 0.6, 12, { p: [s * px, top, -2.6], v: 0.5, dye: 'brass' }); for (const y of [-4, -9]) g.cyl(w * 1.1, w * 1.1, 0.5, 12, { p: [s * px, top + y, -2.6], v: 0.2 }); });
    const rim = lensShape(W + 1.0, H + 1.0); rim.holes.push(lensShape(W, H)); g.extrude(rim, 0.5, { v: 0.64, dye: 'brass' }); const rim2 = lensShape(W + 2.6, H + 2.4); rim2.holes.push(lensShape(W + 1.2, H + 1.1)); g.extrude(rim2, 0.3, { v: 0.12 });
    for (let i = 0; i < 7; i++) { const t = i / 6, w = 0.95 - t * 0.62; g.sph(1, 10, 7, { p: [0, 5.4 + t * 9.6, 0.12], s: [w * 1.15, w * 0.7, 0.55], v: [0.26, 0.64], dye: 'brass' }); } for (let i = -4; i <= 4; i++) { const len = 5.2 - Math.abs(i) * 0.75, top = -4.1 + Math.abs(i) * 0.12; g.cyl(0.4, 0.4, len, 8, { p: [i * 0.92, top - len / 2, 0.1], v: [0.04, 0.2] }); g.cyl(0.46, 0.46, 0.3, 8, { p: [i * 0.92, top - len, 0.1], v: 0.46, dye: 'brass' }); }
  }, { dye: 'spire', gloss: 0.5 }));
  const ball = (dead) => shape((g) => { g.extrude(lensShape(W, H), 0.06, { p: [0, 0, -0.44], v: dead ? 0.14 : 0.56 }); for (const q of [0.86, 0.7]) { const e = lensShape(W * q, H * q); e.holes.push(lensShape(W * q - 0.22, H * q - 0.14)); g.extrude(e, 0.02, { p: [0, 0, -0.36], v: dead ? 0.24 : 0.8 }); }
    if (dead) for (const pts of [[[-1.6, 2.2], [-0.8, 1.1], [-1.2, 0.2], [-0.2, -0.5], [-0.6, -1.6]], [[-0.8, 1.1], [0.6, 1.5], [1.4, 2.4]], [[-0.2, -0.5], [1.2, -0.4], [2.4, -1.2]], [[-1.2, 0.2], [-2.8, 0.4], [-4.0, -0.3]]]) g.sweep(pts.map(([a, b]) => [a, b, 0.0]), 0.09, { sides: 4, c: GAZE.hot }); }, { dye: 'eyeball' }, MAT.own);
  const alive = ball(false), dead = ball(true), look = shape((g) => iris(g), { dye: 'eyeball' }, MAT.own), hollow = shape((g) => g.cyl(2.3, 2.3, 0.08, 40, { r: [HALF, 0, 0], p: [0, 0, -0.32], v: 0, dye: 'ink' }), { dye: 'ink' }, MAT.own);
  const door = shape((g) => { g.cyl(1.7, 1.7, 0.08, 32, { r: [HALF, 0, 0], p: [0, 0, -0.26], c: GAZE.core }); g.cyl(1.35, 1.35, 0.1, 32, { r: [HALF, 0, 0], p: [0, 0, -0.24], c: 0xffffff }); }, {}); look.position.z = -0.44; root.add(alive, dead, look, hollow, door);
  // the lids: plates of black iron that slide over it, one row from above and one from below
  const lids = [1, -1].map((s) => { const m = shape((g) => { for (let i = 0; i < 9; i++) { const a = (i - 4) * 1.32, h = (H / 2) * Math.max(0, 1 - (a / 6.2) ** 2) + 0.3, z = 0.56 + (i % 2) * 0.08; g.box(1.36, h, 0.3, { p: [a, s * h * 0.5, z], v: s > 0 ? [0.12, 0.34] : [0.2, 0.1], dye: 'iron' }); g.box(1.36, 0.17, 0.36, { p: [a, s * 0.1, z + 0.03], v: 0.66, dye: 'brass' }); } }, { gloss: 0.5 }); root.add(m); return { m, s }; });
  const glow = glowSprite(20, 0.36, GAZE.mid); glow.position.set(EYE_AT.x + 1, EYE_AT.y, EYE_AT.z + 1);
  const o = {
    root, glow, open: 1, want: 1, px: 0, py: -0.5, state: 'look', rate: 3,          // state: look | empty (the iris is out) | door | dead
    // where in the world the light comes from
    get from() { return [EYE_AT.x + Math.SQRT1_2 * o.px * EYE.k + 0.35, EYE_AT.y + o.py * EYE.k, EYE_AT.z - Math.SQRT1_2 * o.px * EYE.k + 0.35]; },
    show(dt) {
      o.open += Math.sign(o.want - o.open) * Math.min(Math.abs(o.want - o.open), dt * o.rate); const k = smooth(clamp01(o.open));
      alive.visible = o.state === 'look' || o.state === 'empty'; dead.visible = !alive.visible; look.visible = o.state === 'look'; hollow.visible = o.state !== 'look'; door.visible = o.state === 'door'; look.position.x = o.px; look.position.y = o.py;
      for (const { m, s } of lids) { m.visible = k < 0.97; m.position.y = s * k * 2.7; m.scale.y = 1 - 0.86 * k; }
      glow.material.opacity = (o.state === 'look' ? 0.36 : o.state === 'door' ? 0.42 : 0.1) * k;
    },
  };
  return o;
}
// The iris off its Spire, open behind the Keeper: a ring, and twelve blades like wings
export function makeWings() {
  const root = new THREE.Group(), blades = [];
  root.add(shape((g) => { for (const [R, w, v, dye] of [[2.75, 0.2, 0.72, 'brass'], [2.35, 0.1, 2.2, 'gaze'], [1.75, 0.07, 2.2, 'gaze'], [1.35, 0.12, 0.66, 'brass']]) g.torus(R, w, 6, 48, { v, dye }); }, { dye: 'brass', gloss: 0.6 }));
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * TAU, up = Math.sin(a), len = 4.2 + 1.5 * Math.abs(Math.cos(a)) + (up > 0 ? 0.7 : -0.5), B = new THREE.Shape(); B.moveTo(0, -0.42); B.quadraticCurveTo(len * 0.5, -0.95, len, 0.25); B.quadraticCurveTo(len * 0.45, 0.32, 0, 0.42); B.closePath();
    const m = shape((g) => { g.extrude(B, 0.1, { v: [0.24, 0.6], dye: 'eyeball' }); g.sweep([[0.1, -0.44, 0.1], [len * 0.5, -0.6, 0.12], [len, 0.25, 0.1]], 0.055, { sides: 5, v: 2.0, dye: 'gaze' }); g.sph(0.2, 8, 6, { p: [0.1, 0, 0.12], v: 0.76, dye: 'brass' }); }, { ink: 0.03, dye: 'brass', gloss: 0.6, smooth: true });
    m.position.set(Math.cos(a) * 2.5, Math.sin(a) * 2.5, -0.15 - (i % 2) * 0.16); m.userData.a = a; root.add(m); blades.push(m);
  }
  const far = glowSprite(17, 0.4, GAZE.mid), near = glowSprite(8, 0.45, GAZE.core); root.rotation.y = FRONT;
  return { root, far, near, open(k) { for (const m of blades) m.rotation.z = m.userData.a - 0.25 - 1.5 * (1 - k); }, light(k) { far.material.opacity = 0.4 * k; near.material.opacity = 0.45 * k; }, at(x, y, z) { root.position.set(x, y, z); far.position.set(x, y, z); near.position.set(x + 0.3, y, z + 0.3); } };
}

// ================================================================== what lies round it
function sky(root) {
  const rng = makeRng(8), at = (r, u, y) => { const [x, z] = P(r, u); return [x, y, z]; };
  root.add(shape((g) => {
    for (let i = 0; i < 90; i++) g.octa(rng.range(0.05, 0.13), { p: at(rng.range(-34, 34), 66, -46 + rng.range(-2, 38)), c: rng.chance(0.3) ? 0xffd8b0 : 0xd8e4ff });
    const p = at(-19, 60, -29); g.sph(8.4, 30, 20, { p, v: [0.12, 0.62], dye: 'planet', sm: true }); g.torus(12.6, 0.5, 4, 60, { p, r: [1.25, 0.55, 0.3], s: [1, 1, 0.08], v: 0.56, dye: 'planet' });
    // the other towers, from above
    for (const [r, u, y, k] of [[-21, 21, -6, 1.2], [-15.5, 26, -5.5, 1], [15, 25, -4.2, 1], [21, 20, -4.4, 1.25], [27, 25, -5, 1], [-27, 26, -9, 1]]) { const [a, , b] = at(r, u, 0); g.cyl(1.0 * k, 1.9 * k, 22, 8, { p: [a, y - 11, b], v: [0.02, 0.16], dye: 'spire' }); g.cyl(0.3 * k, 1.05 * k, 3.4, 8, { p: [a, y + 1.6, b], v: [0.1, 0.24], dye: 'spire' }); g.cyl(0.05, 0.14, 4, 5, { p: [a, y + 5.2, b], v: 0.3, dye: 'spire' }); for (const q of [0, -1.6, -3.4]) g.torus(1.12 * k - q * 0.05, 0.1, 4, 14, { p: [a, y + q, b], r: [HALF, 0, 0], v: 0.5, dye: 'brass' }); for (let w = 0; w < 5; w++) g.box(0.2, 0.42, 0.2, { p: [a + 0.72 * k, y - 1.0 - w * 1.5, b + 0.72 * k], r: [0, FRONT, 0], c: ACCENT.fire.core }); }
  }, { dye: 'planet' }));
  for (const [r, u, y, s, k, c] of [[0, 40, -22, 46, 0.36, 0xe07858], [-16, 40, -20, 30, 0.24, 0xf0a878], [18, 40, -21, 30, 0.2, 0xb05878]]) { const q = glowSprite(s, k, c); q.position.set(...at(r, u, y)); root.add(q); }
}
// One of the seven pieces, from its gold edge down to the rock it is broken from. The top of it is in gyre.js: the map's own floor, painted
function pieceOf(i, stuff) {
  const s0 = wayOf(i) - PI / N, s1 = wayOf(i) + PI / N, rng = makeRng(40 + i), g = new Geo({ dye: 'spire', gloss: 0.3 }), arc = (r, n, back) => Array.from({ length: n + 1 }, (_, k) => { const b = s0 + ((s1 - s0) * (back ? n - k : k)) / n; return [Math.cos(b) * r, Math.sin(b) * r]; });
  const sh = new THREE.Shape(); [...arc(OUT, 12), ...arc(IN, 4, true)].forEach(([x, z], k) => sh[k ? 'lineTo' : 'moveTo'](x, z)); g.extrude(sh, 0.95, { p: [0, -0.03, 0], r: [HALF, 0, 0], v: 0.16 });
  for (let k = 0; k < 12; k++) { const b = s0 + ((s1 - s0) * (k + 0.5)) / 12; g.box(0.52, 0.18, 0.24, { p: [Math.cos(b) * OUT, -0.08, Math.sin(b) * OUT], r: [0, -b + HALF, 0], v: 0.66, dye: 'brass' }); }
  for (let k = 0; k < 8; k++) { const b = s0 + (s1 - s0) * (0.12 + 0.76 * rng()), q = 4 + rng() * 6.4; g.ico(0.5 + rng() * 0.8, 0, { p: [Math.cos(b) * q, -1.3 - rng() * 1.1, Math.sin(b) * q], r: [rng() * 3, rng() * 3, 0], v: 0.14 }); }
  const [px, pz] = PYRE_AT[i]; g.at([px - CROWN.x, 0, pz - CROWN.z], [0, FRONT, 0], (q) => pyreShape(q, 1), SIZE); return g.mesh(stuff);
}

// ================================================================== putting it up
export function makeCrown(B, stuff) {
  const root = new THREE.Group(), mid = new THREE.Group(), eye = makeEye(), tops = B.tops; mid.position.set(CROWN.x, CROWN.y, CROWN.z); root.add(mid, eye.root, eye.glow); sky(mid); B.spire.add(root); root.visible = false;
  // what holds it up, as long as it is whole
  const under = shape((g) => { g.cyl(11.4, 10.6, 0.9, 56, { p: [0, -1.4, 0], v: [0.06, 0.24] }); g.cyl(10.4, 6.4, 4.4, 40, { p: [0, -4.0, 0], v: [0.02, 0.12] }); g.torus(9.6, 0.2, 5, 56, { p: [0, -3.2, 0], r: [HALF, 0, 0], v: 0.5, dye: 'brass' }); g.cyl(6.2, 5.2, 30, 24, { p: [0, -20, 0], v: [0, 0.1] }); for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU; g.at([Math.sin(a) * 11.2, -1.9, Math.cos(a) * 11.2], [0, a, 0], (g) => g.sweep([[0, 1.1, 0.4], [0, 0.4, 0.1], [0, -1.6, -1.4]], 0.17, { sides: 5, v: 0.2 })); } }, { dye: 'spire', gloss: 0.5 }); mid.add(under);
  const ember = (() => { const g = new Geo({ ink: 0 }); pyreShape(g, 1, true); return g.build(); })();
  const pyres = PYRE_AT.map(([x, z], i) => {
    const F = byId['crown' + (i + 1)], group = new THREE.Group(), glowing = new THREE.Mesh(ember, MAT.toon), halo = glowSprite(6, 0.34, ACCENT.fire.mid), top = tops[F.id]; glowing.position.set(x - CROWN.x, 0, z - CROWN.z); glowing.rotation.y = FRONT; glowing.scale.setScalar(SIZE); group.add(pieceOf(i, stuff), glowing); mid.add(group); root.add(halo, top);
    const lamp = { x, y: CROWN.y + BOWL + 0.8, z, r: 8, power: 1.2, color: ACCENT.fire.light }; B.glows.push(lamp);
    return { i, x, z, F, group, top, glowing, halo, lamp, k: 0, want: 0, flame: { x, y: CROWN.y + BOWL, z, s: 1.25, k: 0 }, ph: i * 1.7, coming: 0, y: 0, v: 0, wantY: 0 };
  });
  const hub = (() => { const F = byId.crown, m = shape((g) => { g.cyl(IN, IN * 0.96, 0.9, 40, { p: [0, -0.48, 0], v: 0.16 }); g.torus(IN, 0.09, 5, 40, { p: [0, -0.04, 0], r: [HALF, 0, 0], v: 0.66, dye: 'brass' }); g.cyl(1.4, 0.7, 3, 14, { p: [0, -2.4, 0], v: 0.1 }); }, { dye: 'spire', gloss: 0.4 }); mid.add(m); root.add(tops.crown); return { F, m, y: 0, wantY: 0 }; })();
  const fire = standingFire(pyres.map((q) => q.flame)); fire.mesh.frustumCulled = false; root.add(fire.mesh);
  const rays = Array.from({ length: 4 }, () => new Ray(GAZE.core)), cores = Array.from({ length: 4 }, () => new Ray(0xffffff)), pools = Array.from({ length: 4 }, () => glowSprite(5.5, 0, GAZE.mid)); for (const q of [...rays, ...cores]) root.add(q.mesh); for (const q of pools) root.add(q);
  B.glows.push({ x: CROWN.x + 2, y: CROWN.y + 7, z: CROWN.z + 2, r: 15, power: 0.55, color: 0xa8c4ff }); let t = 0;
  const o = {
    root, eye, pyres, hub, under, whole: true,
    get burning() { return pyres.filter((q) => q.want === 1).length; },
    set(i, on, now) { const q = pyres[i]; q.want = on ? 1 : 0; q.coming = 0; if (now) q.k = q.want; },
    // a light from a to b, the n-th of four. Its end lies on the floor
    ray(n, a, b, w0 = 0.5, w1 = 2.4, k = 1, pool = true) { rays[n].set(a, b, w0 * 1.6, w1, 0.95 * k, 0.62 * k); cores[n].set(a, b, w0 * 0.6, w1 * 0.38, 0.8 * k, 0.5 * k); pools[n].position.set(b[0] + 0.2, b[1] + 0.3, b[2] + 0.2); pools[n].scale.setScalar(w1 * 1.9); pools[n].material.opacity = pool ? 0.7 * k : 0; },
    dark(n) { for (const i of n === undefined ? [0, 1, 2, 3] : [n]) { rays[i].hide(); cores[i].hide(); pools[i].material.opacity = 0; } },
    // the pieces go where they are sent. In the fight's own time: whoever stands on one goes with it
    move(dt) { for (const q of [...pyres, hub]) { const v = q.fall ? 17 : 1.7; q.y += Math.max(-v * dt, Math.min(v * dt, q.wantY - q.y)); q.F.y = CROWN.y + q.y; } hub.F.gone = hub.y < -3; for (const q of pyres) q.F.gone = q.y < -6; for (const q of [...pyres, hub]) q.F.loose = q.fall || q.y < -0.6 || q.shake > 0; },
    still() { this.whole = true; for (const q of [...pyres, hub]) { q.y = q.wantY = 0; q.fall = false; q.F.y = CROWN.y; q.F.gone = q.F.loose = false; } this.dark(); Object.assign(eye, { want: 1, open: 1, px: 0, py: -0.5, state: 'look', rate: 3 }); },
    update(dt) {
      t += dt; under.visible = this.whole; eye.show(dt); let moved = false;
      for (const q of pyres) {
        const was = q.flame.k, y0 = q.flame.y; q.k += Math.sign(q.want - q.k) * Math.min(Math.abs(q.want - q.k), dt * (q.want ? 1.6 : 2.4)); q.flame.k = Math.max(q.k * (1 + 0.5 * Math.sin(q.k * PI)), q.coming * 0.55); q.flame.y = CROWN.y + BOWL + q.y; if (was !== q.flame.k || y0 !== q.flame.y) moved = true;
        const f = q.flame.k * (0.86 + 0.09 * Math.sin(t * 7.3 + q.ph) + 0.05 * Math.sin(t * 17.1 + q.ph * 2)); q.group.position.y = q.top.position.y = q.y; q.glowing.position.y = 0; q.glowing.visible = q.flame.k > 0.1; q.halo.position.set(q.x + 0.4, q.flame.y + 0.7, q.z + 0.4); q.halo.material.opacity = 0.34 * f; if (q.lamp.lamp) { q.lamp.lamp.power = 1.2 * f; q.lamp.lamp.y = q.flame.y + 0.8; }
      }
      hub.m.position.y = tops.crown.position.y = hub.y; if (moved) fire.place();
    },
  };
  o.still(); return o;
}
