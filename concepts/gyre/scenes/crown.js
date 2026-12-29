// The Crown: the top of the spire, at the foot of the Eye, with the seven pyres round it. The fight in three parts:
// the Eye; the Keeper of the Empire, who comes out of it; and the two of them as one.
import { scene, pyre, P, PI, TAU, FRONT, Pens, ACCENT, THREE, Geo, MAT, GAZE, SOUL, makeRng, smooth } from '../stage.js';
import { lensShape } from '../../../js/world/arena.js';
import { overlay } from '../../../js/core/gfx.js';
import { makeHumanoid } from '../../../js/actors/humanoid.js';
const { hued, g8, GOLD, stone, block } = Pens;

export const SEVEN = Array.from({ length: 7 }, (_, i) => PI + (i - 3) * (TAU / 7) + PI);      // where they stand round the rim, from the one next to the Eye on the left
const RP = 10.0, at = (R, a) => P(R * Math.sin(a), R * Math.cos(a));

function floor(g, rng) {
  for (const [r0, r1, n, v] of [[2.9, 4.6, 14, 0.24], [4.6, 6.5, 21, 0.2], [6.5, 8.5, 28, 0.25], [8.5, 11.8, 35, 0.18]]) for (let i = 0; i < n; i++) stone(g, rng, block(rng, r0, r1, (i / n) * TAU, ((i + 1) / n) * TAU, 0.035), v * rng.range(0.85, 1.18), [['#3a5468', 0.9], ['#465a70', 0.9], ['#4c4a6c', 0.85]][rng.int(0, 2)], 1);
  const inlay = (w, v, fn) => { for (const [o, k, q] of [[0.05, 0.05, w + 0.13], [0, v, w]]) { g.strokeStyle = o ? g8(k) : hued(k, GOLD, 1, 1.15); g.lineWidth = q; g.save(); g.translate(o * 0.6, o); g.beginPath(); fn(); g.stroke(); g.restore(); } };
  inlay(0.2, 0.52, () => g.arc(0, 0, 11.1, 0, TAU)); inlay(0.2, 0.5, () => g.arc(0, 0, 8.45, 0, TAU)); inlay(0.05, 0.62, () => g.arc(0, 0, 8.15, 0, TAU));
  for (let i = 0; i < 7; i++) { const [x, y] = at(1, SEVEN[i] + TAU / 14), [px, py] = at(RP, SEVEN[i]); inlay(0.13, 0.5, () => { g.moveTo(x * 3.2, y * 3.2); g.lineTo(x * 11, y * 11); }); inlay(0.12, 0.55, () => g.arc(px, py, 1.75, 0, TAU)); inlay(0.09, 0.5, () => { const [a, b] = at(3.1, SEVEN[i]); g.moveTo(a, b); g.lineTo(px * 0.82, py * 0.82); }); }
  // in the middle, the Eye, as it is let into the sand far below
  g.save(); g.rotate(-PI / 4); const L = (w, h) => { const r = (w * w + h * h) / (2 * h), a = Math.asin(w / r); g.arc(0, r - h, r, -PI / 2 - a, -PI / 2 + a); g.arc(0, h - r, r, PI / 2 - a, PI / 2 + a); g.closePath(); };
  g.fillStyle = hued(0.12, '#1c2c50'); g.beginPath(); g.arc(0, 0, 2.95, 0, TAU); g.fill(); inlay(0.2, 0.56, () => g.arc(0, 0, 2.95, 0, TAU)); g.fillStyle = hued(0.34, '#2f5f98', 1, 1.1); g.beginPath(); L(2.7, 1.5); g.fill(); inlay(0.14, 0.62, () => L(2.7, 1.5)); for (const [r, v, h] of [[1.2, 0.05, '#0a1020'], [1.05, 0.5, '#58a8e0'], [0.85, 0.2, '#1c4a88'], [0.45, 0.03, '#0a1020']]) { g.fillStyle = hued(v, h, 1, 1.1); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); } g.restore();
}

function sky(S, night) {
  const rng = makeRng(8); S.model((g) => {
    for (let i = 0; i < 90; i++) { const [x, z] = P(rng.range(-34, 34), 66); g.octa(rng.range(0.05, 0.13), { p: [x, -46 + rng.range(-2, 38), z], c: rng.chance(0.3) ? 0xffd8b0 : 0xd8e4ff }); }
    const [x, z] = P(-19, 60); g.sph(8.4, 30, 20, { p: [x, -29, z], v: night ? [0.05, 0.4] : [0.12, 0.62], dye: 'planet', sm: true }); g.torus(12.6, 0.5, 4, 60, { p: [x, -29, z], r: [1.25, 0.55, 0.3], s: [1, 1, 0.08], v: night ? 0.3 : 0.56, dye: 'planet' });
    // the other towers, from above
    for (const [r, u, y, k] of [[-21, 21, -6, 1.2], [-15.5, 26, -5.5, 1], [15, 25, -4.2, 1], [21, 20, -4.4, 1.25], [27, 25, -5, 1], [-27, 26, -9, 1]]) { const [a, b] = P(r, u); g.cyl(1.0 * k, 1.9 * k, 22, 8, { p: [a, y - 11, b], v: [0.02, 0.16], dye: 'spire' }); g.cyl(0.3 * k, 1.05 * k, 3.4, 8, { p: [a, y + 1.6, b], v: [0.1, 0.24], dye: 'spire' }); g.cyl(0.05, 0.14, 4, 5, { p: [a, y + 5.2, b], v: 0.3, dye: 'spire' }); for (const q of [0, -1.6, -3.4]) g.torus(1.12 * k - q * 0.05, 0.1, 4, 14, { p: [a, y + q, b], r: [PI / 2, 0, 0], v: 0.5, dye: 'brass' }); for (let w = 0; w < 5; w++) g.box(0.2, 0.42, 0.2, { p: [a + 0.72 * k, y - 1.0 - w * 1.5, b + 0.72 * k], r: [0, FRONT, 0], c: ACCENT.fire.core }); }
  }, { dye: 'planet' }, MAT.toon, false);
  for (const [r, u, y, s, k, c] of [[0, 40, -22, 46, 0.36, night ? 0x24408c : 0xe07858], [-16, 40, -20, 30, 0.24, night ? 0x3c5cb0 : 0xf0a878], [18, 40, -21, 30, 0.2, night ? 0x24408c : 0xb05878]]) { const [x, z] = P(r, u); S.glow(x, y, z, s, k, c); }
}
// the edge of the platform, and what holds it up
const under = (S) => S.model((g) => { g.cyl(11.8, 11.3, 0.9, 56, { p: [0, -0.47, 0], v: [0.06, 0.24] }); g.torus(11.8, 0.16, 5, 64, { p: [0, -0.06, 0], r: [PI / 2, 0, 0], v: 0.66, dye: 'brass' }); g.cyl(10.4, 6.4, 4.4, 40, { p: [0, -3.0, 0], v: [0.02, 0.12] }); g.torus(9.6, 0.2, 5, 56, { p: [0, -2.2, 0], r: [PI / 2, 0, 0], v: 0.5, dye: 'brass' }); for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU; g.at([Math.sin(a) * 11.2, -1.5, Math.cos(a) * 11.2], [0, a, 0], (g) => g.sweep([[0, 1.1, 0.4], [0, 0.4, 0.1], [0, -1.6, -1.4]], 0.17, { sides: 5, v: 0.2 })); } }, { dye: 'spire', gloss: 0.5 });

// The Eye in its cowl, at half its size on the title. o: open (0..1), px, py: where it looks, dead: its light is out, door: the pupil stands open
const COWL = [[3.4, -11.5], [5.6, -9.2], [8.2, -6.2], [9.9, -2.4], [10.3, 1.6], [9.5, 5.8], [7.7, 9.8], [5.3, 13.4], [2.9, 16.6], [1.1, 19.2]], cowl = (k, foot = 0) => { const h = COWL.slice(foot).map(([x, y]) => [x * k, y > 0 ? y * k : y * (0.55 + 0.45 * k)]); return [...h.map(([x, y]) => [-x, y]), [0, 21.6 * k + 0.4], ...h.reverse()]; };
const soften = (pts, n) => { const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0))); return c.getPoints(pts.length * n).map((p) => [p.x, p.y]); };
export function theEye(S, r, u, EY, k, o = {}) {
  const [x, z] = P(r, u), W = 12, Hh = 5.6, open = o.open ?? 1, place = [x, EY, z];
  S.model((g) => g.at(place, [0, FRONT, 0], (g) => {
    const out = soften(cowl(1), 3), shape = (q) => new THREE.Shape(out.map(([a, b]) => new THREE.Vector2(a * q, b * q))), plate = shape(1); plate.holes.push(lensShape(W, Hh)); g.extrude(shape(1.02), 1.8, { p: [0, 0, -2.6], v: 0.015 }); g.extrude(plate, 0.5, { p: [0, 0, -0.6], v: 0.04 });
    [[1.0, 0.62, 'spire', [0.06, 0.24]], [0.905, 0.34, 'brass', [0.3, 0.66]], [0.83, 0.42, 'spire', [0.06, 0.2]], [0.745, 0.42, 'spire', [0.06, 0.2]], [0.67, 0.24, 'brass', [0.3, 0.62]]].forEach(([q, w, dye, v], i) => { const L = soften(cowl(q, i > 2 ? 2 : i > 0 ? 1 : 0), 3); g.sweep(L.map(([a, b]) => [a, b, 0.24 - i * 0.06]), (t, j) => w * (dye === 'spire' && j % 3 === 0 ? 1.14 : 1), { sides: 6, v: (t) => v[0] + (v[1] - v[0]) * Math.sin(t * PI), dye, capA: true, capB: true }); });
    for (const s of [-1, 1]) [[11.4, 13, 1.0], [13.6, 7, 0.95], [15.6, 1.5, 0.9]].forEach(([px, top, w]) => { g.cyl(w, w, top + 16, 12, { p: [s * px, (top - 16) / 2, -2.6], v: [0.03, 0.14] }); g.cyl(w * 1.14, w * 1.14, 0.6, 12, { p: [s * px, top, -2.6], v: 0.5, dye: 'brass' }); for (const y of [-4, -9]) g.cyl(w * 1.1, w * 1.1, 0.5, 12, { p: [s * px, top + y, -2.6], v: 0.2 }); });
    const rim = lensShape(W + 1.0, Hh + 1.0); rim.holes.push(lensShape(W, Hh)); g.extrude(rim, 0.5, { v: 0.64, dye: 'brass' }); const rim2 = lensShape(W + 2.6, Hh + 2.4); rim2.holes.push(lensShape(W + 1.2, Hh + 1.1)); g.extrude(rim2, 0.3, { v: 0.12 });
    for (let i = 0; i < 7; i++) { const t = i / 6, w = 0.95 - t * 0.62; g.sph(1, 10, 7, { p: [0, 5.4 + t * 9.6, 0.12], s: [w * 1.15, w * 0.7, 0.55], v: [0.26, 0.64], dye: 'brass' }); } for (let i = -4; i <= 4; i++) { const len = 5.2 - Math.abs(i) * 0.75, top = -4.1 + Math.abs(i) * 0.12; g.cyl(0.4, 0.4, len, 8, { p: [i * 0.92, top - len / 2, 0.1], v: [0.04, 0.2] }); g.cyl(0.46, 0.46, 0.3, 8, { p: [i * 0.92, top - len, 0.1], v: 0.46, dye: 'brass' }); }
    // the lids: plates of black iron that slide over it from above and below
    if (open < 0.98) for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const a = (i - 4) * 1.32, h = (Hh / 2) * Math.max(0, 1 - (a / 6.2) ** 2), l = Math.max(0.2, h * (1 - open) + 0.3); g.box(1.38, l, 0.34, { p: [a, s * (h + 0.3 - l / 2), 0.5 + (i % 2) * 0.08], v: [0.12, 0.34], dye: 'iron' }); g.box(1.38, 0.14, 0.4, { p: [a, s * (h + 0.3 - l), 0.54 + (i % 2) * 0.08], v: 0.66, dye: 'brass' }); }
  }, k), { dye: 'spire', gloss: 0.5 }, MAT.toon, false);
  // the ball and the iris: in their own light
  const D = o.dead, px = (o.px ?? 0), py = (o.py ?? -0.5); S.model((g) => g.at(place, [0, FRONT, 0], (g) => {
    g.extrude(lensShape(W, Hh), 0.06, { p: [0, 0, -0.44], v: D ? 0.14 : 0.56 }); for (const q of [0.86, 0.7]) { const e = lensShape(W * q, Hh * q); e.holes.push(lensShape(W * q - 0.22, Hh * q - 0.14)); g.extrude(e, 0.02, { p: [0, 0, -0.36], v: D ? 0.24 : 0.8 }); }
    if (o.gone) { g.cyl(2.2, 2.2, 0.08, 40, { r: [PI / 2, 0, 0], p: [px, py, -0.32], v: 0, dye: 'ink' }); return; }
    const disc = (q, d, e) => g.cyl(q, q, 0.08, 40, { r: [PI / 2, 0, 0], p: [px, py, d - 0.44], dye: 'gaze', ...e }); disc(2.62, 0.12, { v: 0, dye: 'ink' }); disc(2.36, 0.14, { v: D ? 0.3 : 2.4 }); disc(2.12, 0.16, { v: D ? 0.12 : 0.36 }); disc(1.86, 0.18, { v: D ? 0.24 : 2.4 }); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, b = a + 0.62; g.beam([px + Math.cos(a) * 1.82, py + Math.sin(a) * 1.82, -0.2], [px + Math.cos(b) * 1.02, py + Math.sin(b) * 1.02, -0.2], 0.1, 0.02, { v: 0.3, dye: 'gaze' }); }
    if (o.door) { g.cyl(1.55, 1.55, 0.08, 32, { r: [PI / 2, 0, 0], p: [px, py, -0.22], c: 0xffffff }); g.cyl(1.2, 1.2, 0.1, 32, { r: [PI / 2, 0, 0], p: [px, py, -0.2], c: GAZE.hot }); } else { disc(1.02, 0.2, { v: 0, dye: 'ink' }); disc(0.34, 0.23, { v: D ? 0.2 : 2.4 }); }
    if (D) for (const pts of [[[-1.6, 2.2], [-0.8, 1.1], [-1.2, 0.2], [-0.2, -0.5], [-0.6, -1.6]], [[-0.8, 1.1], [0.6, 1.5], [1.4, 2.4]], [[-0.2, -0.5], [1.2, -0.4], [2.4, -1.2]], [[-1.2, 0.2], [-2.8, 0.4], [-4.0, -0.3]]]) g.sweep(pts.map(([a, b]) => [a, b, 0.02]), 0.09, { sides: 4, c: GAZE.hot });
  }, k), { dye: 'eyeball' }, MAT.own, false);
  if (!o.gone) S.glow(x + 1, EY, z + 1, 24 * k * 1.6, D ? 0.12 : 0.36, GAZE.mid); return [x + Math.SQRT1_2 * px * k + 0.4, EY + py * k, z - Math.SQRT1_2 * px * k + 0.4];
}

// The Keeper of the Empire: whoever it is that has sat on the throne in the Emperor's box all this time, and watched. Chalk to the
// ground, a collar of brass as high as the head, no face, a crown with a point for every pyre, and a staff with seven keys.
const ROBE = { skin: 0.3, armor: 0.3, trim: 0.84, leather: 0.12, cloth: 0.7, dark: 0.05, helm: 'bare', hd: 'bald', pauldron: 'none', chest: 'mantle', skirt: 'robe', sleeves: true, greaves: 'none', legs: 'cloth', bulk: 1.0, glow: 0.1, headSize: 1.2, hands: 1.1, ink: 0.007, cape: 'tatters', capeV: 0.4, dye: { sk: 'spire', ar: 'spire', tr: 'gilt', cl: 'chalk', ca: 'tyrian', lg: 'spire', hr: 'spire' } };
const bolt = (rig, bone, o, fn) => { const g = new Geo({ ink: 0.005, smooth: true, dye: 'brass', gloss: 0.7, ...o }); fn(g); const m = g.mesh(o.own ? MAT.own : MAT.toon); rig.bones[bone].add(m); return m; };
export function key(g, i, k = 1) { g.torus(0.1 * k, 0.026 * k, 5, 12, { v: 0.74 }); g.seg([0, -0.1 * k, 0], [0, -0.42 * k, 0], 0.024 * k, 0.024 * k, 6, { v: 0.7 }); for (let q = 0; q < 2 + (i % 2); q++) g.box(0.1 * k, 0.034 * k, 0.03 * k, { p: [0.06 * k, (-0.28 - q * 0.065) * k, 0], v: 0.76 }); g.sph(0.045 * k, 7, 5, { c: [0xffb03c, 0x9fe8c8, 0xb866f2, 0xff5a4c, 0x7cc4f0, 0xffe08c, 0xc472ff][i], ink: 0.4 }); }
export function keeper(S, x, z, yaw, k, o = {}) {
  const r = makeHumanoid(ROBE, k);
  bolt(r, 'head', {}, (g) => g.at([0, 0, 0], [-0.1, 0, 0], (g) => {
    const face = (u, a) => { const q = Math.sin(PI * (0.06 + 0.88 * u)) ** 0.7; return [Math.sin(a) * 0.15 * q, -0.06 + u * 0.36, 0.012 + Math.cos(a) * 0.168 * q]; }; g.shell(face, [0, 0.1, 0.22, 0.36, 0.5, 0.64, 0.78, 0.9, 1], 20, { v: [0.7, 0.98], dye: 'chalk' });
    if (o.broken) { g.ribbon(face, [[0.96, 0.1], [0.7, 0.28], [0.55, 0.12], [0.3, 0.3], [0.08, 0.16]], (t) => 0.03 + 0.012 * Math.sin(t * 17), { n: 20, c: GAZE.hot, lift: 0.006 }); g.ribbon(face, [[0.62, -0.62], [0.6, 0], [0.62, 0.62]], (t) => 0.036 * Math.sin(PI * (0.05 + 0.9 * t)), { n: 14, c: GAZE.core, lift: 0.01 }); } else { g.ribbon(face, [[0.97, 0], [0.5, 0], [0.04, 0]], 0.009, { n: 12, v: 0.66, dye: 'gilt', lift: 0.005 }); g.ribbon(face, [[0.6, -0.6], [0.585, 0], [0.6, 0.6]], (t) => 0.013 * Math.sin(PI * (0.05 + 0.9 * t)), { n: 14, c: GAZE.core, lift: 0.008 }); }
    g.cyl(0.158, 0.15, 0.075, 18, { p: [0, 0.285, 0], v: 0.72 }); for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.44; g.at([Math.sin(a) * 0.145, 0.3, Math.cos(a) * 0.145], [0, a, 0], (g) => { const h = 0.4 - Math.abs(i - 3) * 0.05; g.sweep([[0, 0, 0], [0, h * 0.5, 0.05], [0, h, 0.02]], (t) => 0.028 * (1 - t * 0.7), { sides: 5, v: 0.78 }); g.sph(0.026, 7, 5, { p: [0, h + 0.02, 0.02], c: [ACCENT.fire.core, ACCENT.fire.hot] }); }); }
  }, 1.5));
  bolt(r, 'chest', {}, (g) => { // the collar: nine ribs in a fan, and the web of gold between them
    for (const [R, v, w] of [[0.62, 0.78, 0.024], [0.5, 0.6, 0.018], [0.38, 0.72, 0.016]]) g.sweep(Array.from({ length: 13 }, (_, i) => { const a = -1.75 + (i / 12) * 3.5; return [Math.sin(a) * R, 0.36 + Math.cos(a) * R * 0.95, -0.14 - 0.1 * Math.cos(a)]; }), w, { sides: 5, v, capA: true, capB: true }); for (let i = 0; i < 9; i++) { const a = -1.7 + i * 0.425; g.sweep([[Math.sin(a) * 0.12, 0.33, -0.08], [Math.sin(a) * 0.42, 0.36 + Math.cos(a) * 0.4, -0.19], [Math.sin(a) * 0.7, 0.36 + Math.cos(a) * 0.68, -0.24]], (t) => 0.026 - 0.016 * t, { sides: 5, v: 0.8 }); }
    const s = new THREE.Shape(); s.moveTo(0, 0); for (let i = 0; i <= 16; i++) { const a = -1.7 + (i / 16) * 3.4; s.lineTo(Math.sin(a) * 0.6, Math.cos(a) * 0.57); } g.extrude(s, 0.02, { p: [0, 0.36, -0.22], v: 0.3, dye: 'spire' }); g.at([0, 0.13, 0.24], null, (g) => { g.sph(0.07, 10, 7, { s: [1.5, 0.85, 0.5], v: 0.7 }); g.sph(0.036, 8, 6, { p: [0, 0, 0.03], c: [GAZE.mid, GAZE.hot] }); }); });
  const g = new Geo({ ink: 0.005, smooth: true, dye: 'brass', gloss: 0.7 }); g.seg([0, 0, -1.05], [0, 0, 1.25], 0.024, 0.024, 8, { v: 0.2, dye: 'spire' }); for (const q of [-0.4, 0.3, 0.9]) g.cyl(0.04, 0.04, 0.05, 8, { p: [0, 0, q], r: [PI / 2, 0, 0], v: 0.76 }); g.at([0, 0, 1.56], [PI / 2, 0, 0], (g) => { g.torus(0.3, 0.03, 6, 26, { v: 0.76 }); g.torus(0.2, 0.012, 5, 22, { v: 0.6 }); for (let i = 0; i < 7; i++) if (!(o.spent > i)) { const a = (i / 7) * TAU; g.at([Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0], [0, 0, a + PI / 2], (g) => key(g, i, 0.72)); } }); const m = g.mesh();
  // the staff stands upright beside them, at arm's length: nothing may come between that face and whoever is looked at
  S.person(r, x, z, yaw, { action: 'idle', ...(o.pose || {}) }, o.y ?? 0); const B = r.bones; if (!o.arms) { B.armR.rotation.set(-0.42, 0, -0.95); B.foreR.rotation.x = -0.5; B.armL.rotation.set(-0.35, 0, 0.5); B.foreL.rotation.x = -0.9; } else { B.armR.rotation.set(-0.5, 0, -1.75); B.foreR.rotation.x = -0.45; B.armL.rotation.set(-0.5, 0, 1.75); B.foreL.rotation.x = -0.45; } B.head.rotation.x = -0.12;
  r.root.updateMatrixWorld(true); const h = r.handPos(new THREE.Vector3()); m.position.set(h.x, (o.y ?? 0) + 1.06 * k, h.z); m.rotation.set(-PI / 2, 0, 0); const q = new THREE.Group(); q.position.copy(m.position); m.position.set(0, 0, 0); q.rotation.y = yaw; q.scale.setScalar(k * 0.98); q.add(m); S.add(q); return r;
}
// somebody the Keeper has called up out of a fire: the outline of a guardian, in the light of the dead
export function echo(S, look, x, z, yaw, k, pose, color = SOUL.mid, op = 0.34) { const r = makeHumanoid(look, k); if (pose.held) { const g = new Geo({}); pose.held(g); const m = new THREE.Mesh(g.build(), overlay(new THREE.MeshBasicMaterial({ color, opacity: op }), true)); r.setHeld(m); r.anim.armed = true; r.anim.carry = 'heavy'; } S.person(r, x, z, yaw, { armed: !!pose.held, carry: 'heavy', ...pose }); for (const m of r.meshes) { m.material = overlay(new THREE.MeshBasicMaterial({ color, opacity: op }), true); m.castShadow = false; m.renderOrder = 3; } S.glow(x, 1.6 * k, z, 3.4 * k, 0.3, color); return r; }

const EYE = [0, 13.6, 6.4, 0.52];
const fires = (S, lit, o = {}) => SEVEN.forEach((a, i) => { const [x, z] = at(RP, a); pyre(S, x, z, { k: 0.92, lit: lit[i], y: o.y ? o.y[i] : 0 }); });

scene('eye', {
  mood: 'crown', dim: 0.66, lamp: 0.3, view: 26.5, at: [0, 3.6, 3.2], hero: [-2.0, -5.0, -PI / 4 - 0.5, 'idle', 0], arm: 'sword', lampAt: [0, -2],
  build(S) {
    sky(S); under(S); S.floor(floor, { r: 11.75, dye: 'stone', dark: 0.25, under: '#070a14', seed: 6 }); const e = theEye(S, ...EYE, { px: -0.9, py: -0.9 }); fires(S, [1, 1, 1, 1, 1, 1, 1]);
    // it looks across the floor, and what it looks at burns; behind a fire it is blind
    const f = P(-5.4, -3.6); S.ray(e, [f[0], 0.05, f[1]], 1.0, 2.9, GAZE.core, 0.95, 0.62); S.ray(e, [f[0], 0.05, f[1]], 0.4, 1.1, 0xffffff, 0.8, 0.5); S.pool(f[0], f[1], 3.0, 1, GAZE.core); S.glow(f[0], 0.4, f[1], 5.5, 0.7, GAZE.mid); S.light(f[0], 1, f[1], { r: 9, power: 2, color: GAZE.core });
    S.model((g) => { for (let i = 0; i <= 14; i++) { const t = i / 14, [x, z] = P(7.0 + (-5.4 - 7.0) * t, 0.4 - 4.0 * t + Math.sin(t * PI) * -2.4); g.box(1.0 - 0.3 * (1 - t), 0.03, 0.5, { p: [x, 0.04, z], r: [0, FRONT + 0.3 - t * 0.7, 0], c: t > 0.6 ? GAZE.core : t > 0.3 ? GAZE.mid : GAZE.deep }); } }, {}, MAT.toon, false);
  },
});
scene('keeper', {
  big: 2,  mood: 'crownNight', dim: 0.64, lamp: 0.36, view: 20.5, at: [0, 2.0, 3.2], hero: [-3.4, -5.4, -PI / 4 - 0.25, 'block', 0.5], arm: 'sword', lampAt: [0, -1],
  build(S) {
    sky(S, true); under(S); S.floor(floor, { r: 11.75, dye: 'stone', dark: 0.25, under: '#070a14', seed: 6 }); const e = theEye(S, ...EYE, { dead: true, open: 0.62, door: true, px: 0, py: -0.4 }); fires(S, [0, 1, 1, 0, 1, 0, 1]);
    const [kx, kz] = P(0.2, 3.2); S.ray(e, [kx, 0.05, kz], 1.7, 4.4, GAZE.hot, 0.72, 0.18); S.pool(kx, kz, 4, 0.55, GAZE.mid); S.light(kx + 1.4, 3, kz + 1.4, { r: 9, power: 1.1, color: GAZE.hot });
    keeper(S, kx, kz, FRONT - 0.12, 3.05, { spent: 3 }); S.glow(kx + 0.9, 5.2, kz + 0.9, 4, 0.22, GAZE.core);
    const axe = (g) => { g.seg([0, 0, -0.5], [0, 0, 1.3], 0.03, 0.03, 6, { v: 0.6 }); for (const s of [-1, 1]) g.box(0.03, 0.5, 0.42, { p: [0, s * 0.26, 1.1], v: 0.8 }); };
    echo(S, 'victor', ...P(-6.2, 0.6), FRONT + 0.7, 1.75, { action: 'slam', u: 0.36, held: axe }, SOUL.mid, 0.42); echo(S, 'master', ...P(5.4, -1.8), FRONT - 1.0, 1.75, { action: 'throw', u: 0.42, held: axe }, 0xd05cb0, 0.36);
    for (const a of [0, 5]) { const [x, z] = at(RP, SEVEN[a]), [mx, mz] = P(a ? 5.4 : -6.2, a ? -1.8 : 0.6); S.ray([x, 3.3, z], [mx, 2.4, mz], 0.24, 0.8, a ? 0xd05cb0 : SOUL.core, 0.6, 0.35); S.glow(x, 3.6, z, 3, 0.4, a ? 0xd05cb0 : SOUL.core); }
  },
});
scene('crown', {
  big: 2,  mood: 'crown', dim: 0.66, lamp: 0.3, view: 26.5, at: [0, 2.2, 4.0], hero: [-3.0, -7.4, -PI / 4 - 0.2, 'aim', 0, 0.5], arm: 'spear', lampAt: [0, -2],
  build(S) {
    sky(S); theEye(S, ...EYE, { gone: true, dead: true, px: 0, py: 0 }); const lift = [0.5, -0.9, 1.1, -0.3, 1.5, -1.1, -0.4], rng = makeRng(4), out = 1.9;
    // the floor has come apart along its gold: seven pieces, a fire on each of them
    SEVEN.forEach((a, i) => { const [ox, oz] = at(out, a), y = lift[i], w = TAU / 7 - 0.035; let s0 = Math.atan2(at(1, a)[1], at(1, a)[0]) - w / 2, s1 = s0 + w;
      S.floor(floor, { r: 11.75, a0: s0, a1: s1, from: 1.6, at: [ox, oz], y, dye: 'stone', dark: 0.2, under: '#070a14', seed: 6, size: 1280 }); S.model((g) => { const sh = new THREE.Shape(); for (let k = 0; k <= 12; k++) { const b = s0 + ((s1 - s0) * k) / 12; sh[k ? 'lineTo' : 'moveTo'](Math.cos(b) * 11.75, Math.sin(b) * 11.75); } for (let k = 4; k >= 0; k--) { const b = s0 + ((s1 - s0) * k) / 4; sh.lineTo(Math.cos(b) * 1.6, Math.sin(b) * 1.6); } g.extrude(sh, 1.0, { p: [ox, y - 0.02, oz], r: [PI / 2, 0, 0], v: 0.16 }); for (let k = 0; k < 12; k++) { const b = s0 + ((s1 - s0) * (k + 0.5)) / 12; g.box(0.5, 0.16, 0.2, { p: [ox + Math.cos(b) * 11.75, y - 0.1, oz + Math.sin(b) * 11.75], r: [0, -b + PI / 2, 0], v: 0.66, dye: 'brass' }); } for (let k = 0; k < 7; k++) { const b = s0 + (s1 - s0) * rng(), q = 3 + rng() * 8; g.ico(0.5 + rng() * 0.8, 0, { p: [ox + Math.cos(b) * q, y - 1.4 - rng() * 1.2, oz + Math.sin(b) * q], r: [rng() * 3, rng() * 3, 0], v: 0.14 }); } }, { dye: 'spire', gloss: 0.3 });
      const [x, z] = at(RP, a); pyre(S, x + ox, z + oz, { k: 0.92, y, lit: 1.25 }); });
    // the Keeper, and the Eye's own iris behind them: twelve blades, thrown open like wings
    const [kx, kz] = P(0, 2.6), hy = 3.0, c = [kx - 0.9, hy + 5.0, kz - 0.9]; S.glow(...c, 17, 0.42, GAZE.mid); S.glow(...c, 8, 0.5, GAZE.core); S.model((g) => g.at(c, [0, FRONT, 0], (g) => {
      for (const [R, w, v, dye] of [[2.75, 0.2, 0.72, 'brass'], [2.35, 0.1, 2.2, 'gaze'], [1.75, 0.07, 2.2, 'gaze'], [1.35, 0.12, 0.66, 'brass']]) g.torus(R, w, 6, 48, { v, dye });
      for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * TAU, up = Math.sin(a), len = 4.2 + 1.5 * Math.abs(Math.cos(a)) + (up > 0 ? 0.7 : -0.5), q = a - 0.42, B = new THREE.Shape(); B.moveTo(0, -0.42); B.quadraticCurveTo(len * 0.5, -0.95, len, 0.25); B.quadraticCurveTo(len * 0.45, 0.32, 0, 0.42); B.closePath(); g.at([Math.cos(a) * 2.5, Math.sin(a) * 2.5, -0.15 - (i % 2) * 0.16], [0, 0, q + 0.42 * 0.4], (g) => { g.extrude(B, 0.1, { v: [0.24, 0.6], dye: 'eyeball' }); g.sweep([[0.1, -0.44, 0.1], [len * 0.5, -0.6, 0.12], [len, 0.25, 0.1]], 0.055, { sides: 5, v: 2.0, dye: 'gaze' }); g.sph(0.2, 8, 6, { p: [0.1, 0, 0.12], v: 0.76, dye: 'brass' }); }); }
    }), { ink: 0.03, dye: 'brass', gloss: 0.6, smooth: true });
    keeper(S, kx, kz, FRONT, 2.9, { y: hy, broken: true, spent: 7, arms: true }); S.pool(...P(0, 2.6), 3.4, 0.7, GAZE.core, { y: 0.9 }); for (const [r, u] of [[-3.4, -2.4], [3.6, -3.0], [0.4, -6.4]]) { const [x, z] = P(r, u); S.ray([kx + 0.6, hy + 5.0, kz + 0.6], [x, 0.4, z], 0.24, 1.1, GAZE.core, 0.85, 0.5); S.glow(x, 0.7, z, 2.8, 0.6, GAZE.mid); } S.light(kx + 1.5, 5, kz + 1.5, { r: 11, power: 1.4, color: GAZE.core });
  },
});

// close to: the Keeper as they come, and as they are once the mask has cracked
scene('face', {
  mood: 'crownNight', dim: 0.8, lamp: 0.2, view: 9.4, at: [0, 0.4, 3.7], big: 2,
  build(S) { S.floor(floor, { r: 11.75, dye: 'stone', dark: 0.2, under: '#070a14', seed: 6 }); keeper(S, ...P(-2.5, 0.6), FRONT + 0.12, 3.05, {}); keeper(S, ...P(2.6, 0.6), FRONT - 0.1, 3.05, { broken: true, spent: 7 }); S.light(...(([a, b]) => [a, 5.4, b])(P(2.6, -1.6)), { r: 7, power: 0.7, color: GAZE.core }); S.light(...(([a, b]) => [a, 5, b])(P(-4.6, -1.6)), { r: 8, power: 0.8 }); },
});
