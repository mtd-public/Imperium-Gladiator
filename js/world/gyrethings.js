// What stands in the Gyre and nowhere else: its fires, caskets, gates and levers, the lift, and the one great thing each of
// its places is known by.

import { THREE, Geo, MAT, Twins } from '../core/gfx.js';
import { ACCENT } from '../config.js';
import { clamp01, lerp, makeRng, smooth, TAU } from '../core/util.js';
import { lensShape } from './arena.js';
import { ramSkull } from '../actors/ram.js';
import { byId, groundAt, AREAS, RAILS, BASINS, DRIPS } from './gyremap.js';

const PI = Math.PI, HALF = PI / 2;
export const GAZE = { hot: 0xdcf6ff, core: 0x7cc4f0, mid: 0x2f7fc8, deep: 0x174a98 };           // the light in the Eye: colder and bluer than anything else down there
const cached = {}, once = (key, fn) => (cached[key] ??= fn());
const chain = (g, x, y0, y1, z, r = 0.13, v = 0.34) => { const n = Math.ceil((y1 - y0) / (r * 2.3)); for (let i = 0; i < n; i++) g.torus(r, r * 0.34, 4, 8, { p: [x, y0 + (i + 0.5) * r * 2.3, z], r: [0, i % 2 ? HALF : 0, 0], s: [0.72, 1.32, 1], v: v * Math.max(0.08, 1 - (i / n) ** 1.5), dye: 'iron' }); };

// What is spread over a whole region is kept in pieces, each about as big as a picture, so that only those in it are drawn. It is modelled
// like any other thing (Geo), and whatever is added goes to the piece it stands in.
export class Sheaf {
  constructor(o, size = 18) { this.o = o; this.size = size; this.bags = new Map(); }
  to(x, z) { const k = Math.floor(x / this.size) + '|' + Math.floor(z / this.size); let g = this.bags.get(k); if (!g) this.bags.set(k, (g = new Geo(this.o))); return g; }
  hang(group, stuff) { for (const g of this.bags.values()) { const m = g.mesh(stuff); group.add(m); } }
}
for (const k of ['box', 'cyl', 'tube', 'cone', 'sph', 'ico', 'octa', 'torus', 'extrude']) Sheaf.prototype[k] = function (...a) { const p = a.find((o) => o && o.p).p; return this.to(p[0], p[2])[k](...a); };
for (const k of ['at', 'seg', 'beam']) Sheaf.prototype[k] = function (...a) { return this.to(a[0][0], a[0][2])[k](...a); };
for (const k of ['sweep', 'loft']) Sheaf.prototype[k] = function (...a) { const p = a[0][a[0].length >> 1]; return this.to(p[0], p[2])[k](...a); };

// ---------------------------------------------------------------- the fires
// A ring of iron leaves, closed over the embers like a seed. Whoever kneels before it opens it, and it burns until the turn ends.
const LEAVES = 7;
export function makeCamp(x, y, z, stuff) {
  const leaf = once('leaf', () => {
    const g = new Geo({ dye: 'iron' });
    g.sweep([[0, 0, 0], [0, 0.42, 0.17], [0, 0.95, 0.19], [0, 1.38, 0.02], [0, 1.66, -0.28], [0, 1.74, -0.5]], (t) => 0.215 * (0.55 + 1.5 * t * (1 - t) * 1.6) * (1 - t ** 3) + 0.02, { sides: 8, flat: [1, 0.42], v: (t) => 0.3 + 0.3 * t, up: [1, 0, 0], capB: true });
    g.sweep([[0, 0.02, 0.09], [0, 0.42, 0.27], [0, 0.95, 0.285], [0, 1.38, 0.1], [0, 1.7, -0.3]], (t) => 0.05 * (1 - t * 0.7), { sides: 5, v: 0.62, dye: 'brass', ink: 0.6 });
    return g.build();
  });
  const bed = once('bed', () => {
    const g = new Geo({ dye: 'wall' }), rng = makeRng(8);
    g.cyl(1.55, 1.7, 0.16, 28, { p: [0, 0.07, 0], v: [0.16, 0.44], dye: 'spire' }); g.torus(1.5, 0.075, 6, 36, { p: [0, 0.16, 0], r: [HALF, 0, 0], v: 0.62, dye: 'brass' });
    g.cyl(1.0, 1.16, 0.2, 24, { p: [0, 0.24, 0], v: [0.14, 0.38], dye: 'iron' }); g.torus(0.98, 0.07, 6, 30, { p: [0, 0.35, 0], r: [HALF, 0, 0], v: 0.56, dye: 'brass' });
    for (let i = 0; i < 26; i++) { const a = rng() * TAU, r = Math.sqrt(rng()) * 0.74; g.ico(rng.range(0.09, 0.2), 0, { p: [Math.cos(a) * r, 0.36 + rng() * 0.1 + (0.74 - r) * 0.2, Math.sin(a) * r], r: [rng() * 6, rng() * 6, 0], v: rng.range(0.1, 0.3), dye: 'basalt' }); }
    return g.build();
  });
  const root = new THREE.Group(); root.position.set(x, y, z);
  const b = new THREE.Mesh(bed, stuff); b.castShadow = b.receiveShadow = true; root.add(b);
  const coal = once('coal', () => { const g = new Geo({ ink: 0 }), rng = makeRng(4); for (let i = 0; i < 22; i++) { const a = rng() * TAU, r = Math.sqrt(rng()) * 0.62; g.ico(rng.range(0.05, 0.12), 0, { p: [Math.cos(a) * r, 0.42 + (0.62 - r) * 0.24, Math.sin(a) * r], c: [ACCENT.fire.deep, ACCENT.fire.mid] }); } return g.build(); });
  const c = new THREE.Mesh(coal, MAT.toon); c.scale.y = 0.4; root.add(c);
  const leaves = []; for (let i = 0; i < LEAVES; i++) { const p = new THREE.Group(), m = new THREE.Mesh(leaf, stuff), a = (i / LEAVES) * TAU + 0.3; p.position.set(Math.cos(a) * 0.9, 0.3, Math.sin(a) * 0.9); p.rotation.y = HALF - a; m.castShadow = m.receiveShadow = true; p.add(m); root.add(p); leaves.push(m); }
  const o = { x, y, z, root, k: 0, want: 0, flame: { x, y: y + 0.42, z, s: 0.95, k: 0 }, set(k) { this.k = k; const e = smooth(k); leaves.forEach((m, i) => { m.rotation.x = lerp(-0.06, 0.62 + (i % 2) * 0.16, e); }); c.visible = true; c.scale.y = lerp(0.25, 1, e); this.flame.k = 0.02 + 0.98 * e; } };
  o.set(0); return o;
}

// ---------------------------------------------------------------- the caskets
export function makeCasket(x, y, z, yaw, stuff, kind = 'epic') {
  const L = 1.5, D = 0.86, relic = kind === 'relic';
  const box = once('casket', () => {
    const g = new Geo({ dye: 'iron' });
    g.box(L + 0.3, 0.14, D + 0.3, { p: [0, 0.07, 0], v: [0.12, 0.34], dye: 'spire' });
    g.sweep([[-L / 2, 0.42, 0], [L / 2, 0.42, 0]], 0.5, { sides: 20, sq: 0.42, flat: [0.62, 0.86], v: 0.4, dye: 'spire', capA: true, capB: true });
    for (const s of [-0.62, 0, 0.62]) g.box(0.12, 0.62, D + 0.08, { p: [s, 0.42, 0], v: [0.3, 0.62], dye: 'brass' });
    for (const s of [-1, 1]) g.torus(0.13, 0.035, 5, 12, { p: [s * (L / 2 + 0.05), 0.46, 0], r: [0, HALF, 0], v: 0.5, dye: 'brass' });
    return g.build();
  });
  const lid = once('lid', () => {
    const g = new Geo({ dye: 'iron' });                                    // hinged along its back edge
    g.sweep([[-L / 2 - 0.06, 0.0, D / 2], [L / 2 + 0.06, 0.0, D / 2]], 0.5, { sides: 20, sq: 0.7, flat: [0.44, 0.92], v: 0.46, dye: 'spire', capA: true, capB: true });
    for (const s of [-0.62, 0, 0.62]) g.torus(0.45, 0.055, 5, 16, { p: [s, -0.02, D / 2], r: [0, HALF, 0], s: [1.04, 0.54, 1], v: 0.6, dye: 'brass' }, PI);
    g.extrude(lensShape(0.46, 0.2), 0.06, { p: [0, 0.02, D + 0.0], c: [ACCENT.gold.core, ACCENT.gold.hot], ink: 0.5 }, 'lidEye');
    return g.build();
  });
  const root = new THREE.Group(), hinge = new THREE.Group(), a = new THREE.Mesh(box, stuff), b = new THREE.Mesh(lid, stuff);
  a.castShadow = a.receiveShadow = b.castShadow = b.receiveShadow = true; hinge.position.set(0, 0.76, -D / 2); hinge.add(b); root.add(a, hinge); root.position.set(x, y, z); root.rotation.y = yaw;
  if (relic) root.scale.setScalar(1.12);
  return { x, y, z, yaw, root, k: 0, set(k) { this.k = k; hinge.rotation.x = -1.9 * smooth(k); } };
}

// ---------------------------------------------------------------- gates and levers
// Bronze blades from the ground up, close beside each other. They sink.
export function makeGate(x, y, z, axis, half, stuff) {
  const g = new Geo({ dye: 'iron' }), n = Math.round(half * 2 / 0.46);
  for (let i = 0; i < n; i++) { const u = ((i + 0.5) / n - 0.5) * half * 2, big = i % 2; g.sweep([[u, -0.3, 0], [u, 1.4, 0], [u, 2.6 + big * 0.3, 0], [u, 3.3 + big * 0.36, 0]], (t) => (t < 0.7 ? 0.2 : 0.2 * (1 - t) / 0.3 + 0.015), { sides: 6, flat: [1, 0.5], up: [1, 0, 0], v: (t) => 0.24 + 0.32 * t, dye: big ? 'iron' : 'brass' }); }
  for (const h of [0.6, 1.9]) g.box(half * 2 + 0.2, 0.2, 0.24, { p: [0, h, 0], v: [0.34, 0.56], dye: 'brass' });
  const m = g.mesh(stuff); m.position.set(x, y, z); m.rotation.y = axis === 'x' ? HALF : 0;
  return { x, z, axis, half, root: m, k: 0, set(k) { this.k = k; m.position.y = y - 3.8 * smooth(k); m.visible = k < 0.999; } };
}
// A door in the skin of the Blight: twelve claws of bone round a ring, shut to a point, that draw back into the ring as they turn.
const CLAWS_N = 12;
export function makeIris(x, y, z, axis, half, stuff, locked = false) {
  const R = half + 0.12, H = 1.62, rig = new THREE.Group(), root = new THREE.Group(), parts = [];
  const ringGeo = once('irisring|' + half + locked, () => {
    const g = new Geo({ dye: 'gum', tex: 'flesh' });
    g.torus(R + 0.12, 0.27, 9, 34, { v: [0.24, 0.62], sm: true }); g.torus(R - 0.06, 0.12, 7, 34, { p: [0, 0, 0.17], v: 0.42, dye: 'ichor', sm: true });
    for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU, c = Math.cos(a), s = Math.sin(a); g.sweep([[(R - 0.12) * c, (R - 0.12) * s, 0.3], [(R + 0.12) * c, (R + 0.12) * s, 0.36], [(R + 0.42) * c, (R + 0.42) * s, 0.2], [(R + 0.6) * c, (R + 0.6) * s, -0.06]], (t) => 0.1 * Math.sin(PI * (0.16 + t * 0.78)) + 0.02, { sides: 6, v: [0.34, 0.86], dye: 'bone' }); }
    if (locked) for (const a of [0.55, PI - 0.55]) g.sweep([[Math.cos(a) * (R + 0.4), Math.sin(a) * (R + 0.4), 0.3], [Math.cos(a) * (R + 0.7), Math.sin(a) * (R + 0.7) + 0.2, 0.46], [Math.cos(a) * (R + 0.62), Math.sin(a) * (R + 0.62) + 0.72, 0.3]], (t) => 0.13 * (1 - t) + 0.02, { sides: 7, v: [0.3, 0.8], dye: 'brass' });
    return g.build();
  });
  const clawGeo = once('irisclaw|' + half, () => {
    const g = new Geo({ dye: 'bone' }), w = (R * PI) / CLAWS_N;            // it lies over its neighbour, and its point reaches the middle
    g.sweep([[0.14, 0, 0], [-0.2, -0.02, 0.02], [-R * 0.42, 0.16, 0.07], [-R * 0.74, 0.17, 0.09], [-R * 1.0, 0.0, 0.1]], (t) => (w * 1.34) * (1 - t) ** 0.72 + 0.014, { sides: 8, flat: [1, 0.24], up: [0, 1, 0], v: [0.3, 0.9] });
    g.sweep([[0.1, -0.02, 0.07], [-R * 0.42, 0.13, 0.17], [-R * 0.86, 0.09, 0.15]], (t) => 0.036 * (1 - t) + 0.008, { sides: 5, v: 0.24, dye: 'rust' });
    return g.build();
  });
  const ring = new THREE.Mesh(ringGeo, stuff); ring.castShadow = ring.receiveShadow = true; ring.userData.sharedGeo = true; rig.add(ring);
  for (let i = 0; i < CLAWS_N; i++) {
    const a = (i / CLAWS_N) * TAU + 0.1, seat = new THREE.Group(), m = new THREE.Mesh(clawGeo, stuff); m.castShadow = true; m.userData.sharedGeo = true;
    seat.position.set(Math.cos(a) * R, Math.sin(a) * R, i % 2 ? 0.03 : -0.05); seat.rotation.z = a; seat.add(m); rig.add(seat); parts.push(m);
  }
  let lock = null;
  if (locked) {                            // over the middle, a plate with a slot in the shape of the key
    const g = new Geo({ dye: 'brass' }); g.cyl(0.46, 0.4, 0.16, 16, { r: [HALF, 0, 0], v: [0.3, 0.72] }); g.torus(0.42, 0.06, 6, 22, { p: [0, 0, 0.08], v: 0.8 }); g.box(0.1, 0.44, 0.06, { p: [0, 0, 0.1], v: 0.02, dye: 'iron', ink: 0 }); for (const h of [-0.1, 0.1]) g.box(0.22, 0.06, 0.06, { p: [0.09, h, 0.1], v: 0.02, dye: 'iron', ink: 0 });
    for (let i = 0; i < 4; i++) { const a = i * HALF + 0.78; g.sweep([[Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0.02], [Math.cos(a) * 0.95, Math.sin(a) * 0.95, 0.1], [Math.cos(a) * (R - 0.1), Math.sin(a) * (R - 0.1), 0.06]], (t) => 0.075 + 0.03 * Math.sin(t * PI), { sides: 6, v: [0.26, 0.6], dye: 'iron' }); }
    lock = new THREE.Mesh(g.build(), stuff); lock.castShadow = true; lock.position.z = 0.3; rig.add(lock);
  }
  rig.position.y = H; root.add(rig); root.position.set(x, y, z); root.rotation.y = axis === 'x' ? HALF : 0;
  return {
    x, z, axis, half, root, k: 0,
    set(k) {
      this.k = k; const turn = clamp01((k - (lock ? 0.3 : 0)) / (lock ? 0.7 : 1)), e = smooth(turn);
      parts.forEach((m, i) => { m.rotation.z = -1.05 * e - 0.05 * Math.sin(i * 2.1) * Math.sin(e * PI); const s = 1 - 0.78 * e; m.scale.set(s, 1 - 0.45 * e, 1); m.position.x = 0.16 * e; });
      if (lock) { const q = smooth(clamp01(k / 0.4)); lock.rotation.z = -HALF * q; lock.position.z = 0.3 + 0.12 * Math.sin(q * PI); const s = 1 - smooth(clamp01((k - 0.3) / 0.35)); lock.scale.setScalar(Math.max(0.001, s)); lock.visible = s > 0.01; }
    },
  };
}
export function makeLever(x, y, z, yaw, stuff) {
  const base = once('leverbase', () => { const g = new Geo({ dye: 'iron' }); g.cyl(0.42, 0.5, 0.2, 14, { p: [0, 0.1, 0], v: [0.14, 0.4], dye: 'spire' }); g.box(0.42, 0.7, 0.3, { p: [0, 0.5, 0], v: [0.24, 0.5] }); g.torus(0.3, 0.06, 6, 20, { p: [0, 0.86, 0], r: [0, HALF, 0], v: 0.6, dye: 'brass' }); return g.build(); });
  const arm = once('leverarm', () => { const g = new Geo({ dye: 'iron' }); g.seg([0, 0, 0], [0, 0.95, 0], 0.055, 0.045, 7, { v: 0.5 }); g.sph(0.14, 10, 8, { p: [0, 1.02, 0], c: [ACCENT.gold.mid, ACCENT.gold.core], ink: 0.8 }); return g.build(); });
  const root = new THREE.Group(), a = new THREE.Mesh(base, stuff), b = new THREE.Mesh(arm, stuff); a.castShadow = b.castShadow = true; b.position.y = 0.86; root.add(a, b); root.position.set(x, y, z); root.rotation.y = yaw;
  return { x, y, z, root, k: 0, set(k) { this.k = k; b.rotation.x = lerp(-0.7, 0.7, smooth(k)); } };
}

// ---------------------------------------------------------------- the lift
export const LIFT_R = 2.15;
export function makeLift(stuff, up = 34) {
  const g = new Geo({ dye: 'iron' });
  g.cyl(LIFT_R, LIFT_R * 0.94, 0.2, 30, { p: [0, 0.03, 0], v: [0.12, 0.42], dye: 'spire' }); g.torus(LIFT_R - 0.05, 0.09, 6, 40, { p: [0, 0.12, 0], r: [HALF, 0, 0], v: 0.62, dye: 'brass' });
  for (const r of [0.7, 1.35]) g.torus(r, 0.04, 5, 32, { p: [0, 0.13, 0], r: [HALF, 0, 0], v: 0.52, dye: 'brass', ink: 0 });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.box(0.62, 0.05, 0.1, { p: [Math.cos(a) * 1.02, 0.125, Math.sin(a) * 1.02], r: [0, -a, 0], v: 0.36, dye: 'brass', ink: 0 }); }
  for (const a of [PI * 1.25, PI * 0.72, PI * 1.78]) { const c = Math.cos(a), s = Math.sin(a), r = LIFT_R - 0.18; g.cyl(0.15, 0.2, 0.5, 8, { p: [c * r, 0.32, s * r], v: [0.2, 0.5] }); chain(g, c * r, 0.5, up, s * r, 0.13, 0.4); }
  const m = g.mesh(stuff); m.userData.lift = true; return m;
}

// ---------------------------------------------------------------- the chain lifts
// Small platforms that run between the Wheelhouse and the places below. set(y): how high the platform is above its floor.
export function makeCage(x, y, z, stuff, up = 0) {
  const deck = once('cage', () => {
    const g = new Geo({ dye: 'iron' }), R = 1.55;
    g.cyl(R, R * 0.92, 0.18, 26, { p: [0, 0.02, 0], v: [0.12, 0.42], dye: 'spire' }); g.torus(R - 0.04, 0.08, 6, 34, { p: [0, 0.1, 0], r: [HALF, 0, 0], v: 0.62, dye: 'brass' }); g.torus(0.62, 0.04, 5, 26, { p: [0, 0.11, 0], r: [HALF, 0, 0], v: 0.54, dye: 'brass', ink: 0 });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.box(0.72, 0.05, 0.09, { p: [Math.cos(a) * 1.04, 0.105, Math.sin(a) * 1.04], r: [0, -a, 0], v: 0.36, dye: 'brass', ink: 0 }); }
    for (const s of [-1, 1]) { g.cyl(0.12, 0.16, 0.44, 8, { p: [s * (R - 0.14), 0.28, 0], v: [0.2, 0.5] }); g.seg([s * (R - 0.14), 0.48, 0], [s * 0.1, 3.3, 0], 0.05, 0.05, 6, { v: 0.5, dye: 'brass' }); }
    g.torus(0.2, 0.07, 7, 16, { p: [0, 3.42, 0], v: 0.6, dye: 'brass' }); return g.build();
  });
  const line = once('cageline' + up, () => { const g = new Geo({ dye: 'iron' }); chain(g, 0, 3.5, 3.5 + (up || 2.2), 0, 0.12, 0.46); return g.build(); });
  const root = new THREE.Group(), cab = new THREE.Group(), a = new THREE.Mesh(deck, stuff), b = new THREE.Mesh(line, stuff); a.castShadow = a.receiveShadow = true; b.userData.lift = true; cab.add(a, b); root.add(cab); root.position.set(x, y, z);
  return { x, y, z, root, cab, set(h) { cab.position.y = h; } };
}
// Its shaft in the Wheelhouse: a collar about a hole, and the frame the chain runs over. lamp(k): a lens in the frame that lights up once it runs.
export function makeShaft(x, y, z, stuff) {
  const geo = once('shaft', () => {
    const g = new Geo({ dye: 'iron' }), R = 1.72, H = 5.5;
    for (const [r, v] of [[R, 0.1], [R * 0.84, 0.05], [R * 0.64, 0.015], [R * 0.44, 0]]) g.cyl(r, r, 0.02, 30, { p: [0, 0.015 + (R - r) * 0.012, 0], v, dye: 'spire', ink: 0 });
    g.torus(R + 0.04, 0.13, 7, 40, { p: [0, 0.05, 0], r: [HALF, 0, 0], v: 0.6, dye: 'brass' });
    for (const s of [-1, 1]) { g.cyl(0.3, 0.36, 0.26, 10, { p: [s * 1.95, 0.13, 0], v: [0.16, 0.4], dye: 'spire' }); g.sweep([[s * 1.95, 0.1, 0], [s * 2.02, 2.2, 0], [s * 1.7, 4.2, 0], [s * 0.86, 5.3, 0], [s * 0.1, H + 0.12, 0]], (t) => 0.19 - 0.05 * t, { sides: 8, v: (t) => 0.2 + 0.34 * t, dye: 'verdigris' }); for (const h of [1.1, 2.6]) g.torus(0.21, 0.055, 6, 14, { p: [s * lerp(1.98, 1.98, h), h, 0], r: [HALF, 0, 0], v: 0.58, dye: 'brass' }); }
    g.torus(0.42, 0.1, 7, 26, { p: [0, H - 0.1, 0], v: 0.6, dye: 'brass' }); g.cyl(0.1, 0.1, 0.5, 8, { p: [0, H - 0.1, 0], r: [HALF, 0, 0], v: 0.5 });
    return g.build();
  });
  const eye = (hot) => once('shaftlens' + hot, () => { const g = new Geo({ dye: 'iron' }); g.extrude(lensShape(0.9, 0.4), 0.1, { p: [0, 0, 0], ...(hot ? { c: [ACCENT.gold.core, ACCENT.gold.hot] } : { v: 0.12, dye: 'spire' }), ink: 0.6 }); return g.build(); });
  const root = new THREE.Group(), a = new THREE.Mesh(geo, stuff), off = new THREE.Mesh(eye(0), stuff), on = new THREE.Mesh(eye(1), stuff); a.castShadow = a.receiveShadow = true;
  for (const m of [off, on]) { m.position.set(0, 6.2, 0.1); m.rotation.y = PI / 4; root.add(m); } root.add(a); root.position.set(x, y, z);
  const line = new THREE.Mesh(once('shaftline', () => { const g = new Geo({ dye: 'iron' }); chain(g, 0, 0.05, 5.2, 0, 0.11, 0.5); return g.build(); }), stuff); root.add(line);
  return { x, y, z, root, lamp(k) { on.visible = !!k; off.visible = !k; line.visible = !k; } };
}
// What winds them: a drum on its end with six arms, and the chains that run to it over the floor.
export function makeCapstan(x, y, z, stuff, to) {
  const g = new Geo({ dye: 'iron' }), f = new Geo({ dye: 'iron' });
  g.cyl(0.62, 0.72, 1.3, 18, { p: [0, 0.85, 0], v: [0.2, 0.46], dye: 'spire' }); for (const h of [0.4, 0.7, 1.0]) g.torus(0.72, 0.09, 6, 26, { p: [0, h, 0], r: [HALF, 0, 0], v: 0.5, dye: 'iron' });
  g.cyl(0.95, 0.8, 0.26, 20, { p: [0, 1.6, 0], v: [0.3, 0.56], dye: 'brass' }); g.sph(0.42, 14, 8, { p: [0, 1.74, 0], s: [1, 0.6, 1], v: 0.6, dye: 'brass' });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g.seg([Math.cos(a) * 0.5, 1.6, Math.sin(a) * 0.5], [Math.cos(a) * 1.75, 1.56, Math.sin(a) * 1.75], 0.1, 0.07, 7, { v: 0.44, dye: 'rust' }); g.sph(0.12, 8, 6, { p: [Math.cos(a) * 1.8, 1.56, Math.sin(a) * 1.8], v: 0.6, dye: 'brass' }); }
  f.cyl(1.15, 1.25, 0.16, 26, { p: [0, 0.06, 0], v: [0.14, 0.4], dye: 'spire' }); f.torus(1.12, 0.06, 6, 32, { p: [0, 0.15, 0], r: [HALF, 0, 0], v: 0.6, dye: 'brass' });
  for (const [tx, tz] of to) { const dx = tx - x, dz = tz - z, l = Math.hypot(dx, dz), a = Math.atan2(dz, dx), n = Math.floor((l - 2.9) / 0.3); f.box(l - 2.8, 0.03, 0.42, { p: [(dx / l) * (l / 2 - 0.2), 0.012, (dz / l) * (l / 2 - 0.2)], r: [0, -a, 0], v: 0.1, dye: 'spire', ink: 0 }); for (let i = 0; i < n; i++) { const d = 1.1 + (i + 0.5) * 0.3; f.torus(0.13, 0.042, 4, 8, { p: [(dx / l) * d, 0.09, (dz / l) * d], r: [i % 2 ? HALF : 0.3, -a + (i % 2 ? 0 : 0), 0], s: [1.3, 0.72, 1], v: 0.46, dye: 'iron' }); } }
  const root = new THREE.Group(), turn = g.mesh(stuff), base = f.mesh(stuff); base.receiveShadow = true; root.add(turn, base); root.position.set(x, y, z); return { root, turn };
}

// The other end of it, in the Blind: an arm out over the dark, a wheel, and as much chain as there is need of.
// set(d): the platform hangs d metres below the floor
export function makeHoist(stuff) {
  const root = new THREE.Group(), cab = new Geo({ dye: 'iron' }), arm = new Geo({ dye: 'iron' }), line = new Geo({ dye: 'iron' }), TOP = 7.1, HOOK = 4.3;
  cab.cyl(LIFT_R, LIFT_R * 0.94, 0.2, 30, { p: [0, -0.1, 0], v: [0.12, 0.42], dye: 'spire' }); cab.torus(LIFT_R - 0.05, 0.09, 6, 40, { p: [0, -0.01, 0], r: [HALF, 0, 0], v: 0.62, dye: 'brass' });
  for (const r of [0.7, 1.35]) cab.torus(r, 0.04, 5, 32, { p: [0, 0, 0], r: [HALF, 0, 0], v: 0.52, dye: 'brass', ink: 0 });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; cab.box(0.62, 0.05, 0.1, { p: [Math.cos(a) * 1.02, -0.005, Math.sin(a) * 1.02], r: [0, -a, 0], v: 0.36, dye: 'brass', ink: 0 }); }
  for (const a of [PI * 1.5, PI * 1.88, PI * 0.62]) { const c = Math.cos(a), s = Math.sin(a), r = LIFT_R - 0.2; cab.cyl(0.13, 0.18, 0.42, 8, { p: [c * r, 0.2, s * r], v: [0.2, 0.5] }); cab.seg([c * r, 0.4, s * r], [c * 0.16, HOOK, s * 0.16], 0.055, 0.055, 6, { v: 0.5, dye: 'brass' }); }
  cab.torus(0.24, 0.08, 7, 18, { p: [0, HOOK + 0.12, 0], v: 0.6, dye: 'brass' }); cab.sph(0.17, 10, 7, { p: [0, HOOK - 0.12, 0], v: 0.4 });
  // the arm stands on the floor beside the edge, and leans out
  arm.sweep([[-3.5, -0.2, -2.7], [-3.6, 2.6, -2.75], [-3.1, 5.2, -2.3], [-1.7, 7.0, -1.3], [0.35, 7.6, 0.2]], (t) => 0.42 - 0.2 * t, { sides: 9, flat: [1, 1.2], v: (t) => 0.16 + 0.34 * t, dye: 'spire' });
  for (let i = 0; i < 7; i++) { const t = (i + 0.6) / 7.2, x = lerp(-3.55, -1.2, t * t), y = 0.7 + t * 6.2, z = lerp(-2.75, -0.95, t * t); arm.torus(0.42 - 0.16 * t, 0.07, 6, 16, { p: [x, y, z], r: [HALF, 0, 0], v: 0.5, dye: 'brass' }); }
  arm.cyl(0.8, 1.0, 0.3, 14, { p: [-3.5, 0.12, -2.7], v: [0.16, 0.4], dye: 'spire' }); arm.at([0, TOP + 0.3, 0], [0, PI / 4, 0], (g) => { g.torus(0.4, 0.11, 7, 26, { v: 0.6, dye: 'brass' }); g.cyl(0.1, 0.1, 0.5, 8, { r: [HALF, 0, 0], v: 0.5, dye: 'iron' }); });
  const n = 90; for (let i = 0; i < n; i++) line.torus(0.11, 0.038, 4, 8, { p: [0, TOP - 0.02 - (i + 0.5) * 0.25, 0], r: [0, i % 2 ? HALF : 0, 0], s: [0.72, 1.32, 1], v: 0.44, dye: 'brass' });
  const C = cab.mesh(stuff, true), A = arm.mesh(stuff, true), L = line.mesh(stuff); for (const m of [C, A]) m.receiveShadow = true; L.frustumCulled = false; root.add(C, A, L);
  return { root, cab: C, set(d) { C.position.y = -d; Twins.part(L.geometry, 0, Math.max(1, Math.min(n, Math.round((TOP - HOOK - 0.3 + d) / 0.25))) / n); } };
}

// ================================================================ the great things
export function landmarks(B, stuff) {
  const parts = AREAS.map((A) => (A.id === 'pens' || A.id === 'blight' ? new Sheaf({ dye: 'wall' }) : new Geo({ dye: 'wall' }))), water = [];
  const [cis, rib, fou, war, roo, pen, bli] = parts, rng = makeRng(61);

  { // the Cistern: the wheel of the sluice, and two pipes that have run into the pools for as long as anyone knows
    const y = groundAt(26, 56), X = 17.1, Z = 56, H = y + 4.1;
    cis.at([X, H, Z], [0, HALF, 0], (g) => {
      g.torus(2.55, 0.24, 8, 48, { v: 0.52, dye: 'brass' }); g.torus(2.05, 0.09, 6, 40, { p: [0, 0, 0.06], v: 0.4, dye: 'verdigris' }); g.torus(0.62, 0.2, 7, 24, { v: 0.58, dye: 'brass' });
      for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.2, c = Math.cos(a), s = Math.sin(a); g.seg([c * 0.6, s * 0.6, 0], [c * 2.5, s * 2.5, 0], 0.15, 0.1, 7, { v: 0.44, dye: 'verdigris' }); g.sph(0.2, 8, 6, { p: [c * 2.78, s * 2.78, 0], v: 0.6, dye: 'brass' }); }
      g.cyl(0.42, 0.42, 1.5, 14, { p: [0, 0, -0.5], r: [HALF, 0, 0], v: 0.3, dye: 'iron' }); g.sph(0.4, 12, 8, { p: [0, 0, 0.2], s: [1, 1, 0.7], v: 0.66, dye: 'brass' });
    });
    for (const [x, d] of [[13.4, 6.6], [27.2, 7.2]]) {
      const P = [[x, 45.6, 13.2], [x, 45.7, 15.4], [x, 45.6, 14 + d - 1.2], [x, 45.2, 14 + d - 0.2], [x, 44.4, 14 + d]];
      cis.sweep(P, 0.62, { sides: 14, v: (t) => 0.2 + 0.26 * t, dye: 'verdigris' }); cis.torus(0.66, 0.14, 7, 20, { p: [x, 44.4, 14 + d], r: [HALF, 0, 0], v: 0.6, dye: 'brass' }); cis.cyl(0.55, 0.55, 0.06, 14, { p: [x, 44.42, 14 + d], v: 0.03, dye: 'spire', ink: 0 });
      for (const q of [0.3, 0.62]) cis.torus(0.68, 0.11, 6, 18, { p: [x, 45.66, lerp(14, 14 + d, q)], v: 0.5, dye: 'brass' });
      water.push([x, 44.3, 14 + d, 0.92, 4.95]);
    }
  }
  { // the Rib Road: one goes in by the mouth. A ring of teeth about the door, and behind it another
    const y = groundAt(50, 56), Z = 56;
    rib.at([42.5, y + 1.7, Z], [0, HALF, 0], (g) => {
      for (const [R, w, z, n, l] of [[4.35, 0.62, 0, 27, 1.05], [5.2, 0.5, -0.5, 33, 0]]) {
        g.torus(R, w, 9, 54, { p: [0, 0, z], v: l ? 0.62 : 0.44, dye: 'bone' });
        for (let i = 0; i < n && l; i++) { const a = (i / n) * TAU, c = Math.cos(a), s = Math.sin(a); if (R * s < -2.4) continue; const k = l * (i % 3 ? 0.72 : 1.2), z1 = i % 2 ? 0.5 : 0.1; g.sweep([[c * (R - 0.3), s * (R - 0.3), z1], [c * (R - 0.3 - k * 0.5), s * (R - 0.3 - k * 0.5), z1 + 0.3], [c * (R - 0.3 - k), s * (R - 0.3 - k), z1 + 0.28]], (t) => 0.2 * (1 - t) + 0.015, { sides: 7, v: (t) => 0.6 + 0.24 * t, dye: 'chalk' }); }
      }
      for (let i = 0; i < 9; i++) { const a = -0.35 + (i / 8) * (PI + 0.7), c = Math.cos(a), s = Math.sin(a); g.sweep([[c * 4.7, s * 4.7, -0.1], [c * 5.9, s * 5.9, 0.5], [c * 6.9, s * 6.9, 0.2], [c * 7.8, s * 7.8, -0.7]], (t) => 0.42 * (1 - t) + 0.05, { sides: 8, v: 0.5, dye: 'bone', capB: true }); }
    });
    // what the great beast of the Boneyard has left
    for (let i = 0; i < 46; i++) { const a = rng.range(PI * 0.95, PI * 1.62), r = rng.range(10.6, 13.4), x = 120 + Math.cos(a) * r, z = 56 + Math.sin(a) * r, l = rng.range(0.6, 1.7), b = rng() * TAU, h = rng.range(0.05, 0.5); if (Math.abs(z - 56) < 4 || Math.abs(x - 120) < 4.5) continue; rib.seg([x - Math.cos(b) * l / 2, 31.55 + h, z - Math.sin(b) * l / 2], [x + Math.cos(b) * l / 2, 31.6 + h * 0.4, z + Math.sin(b) * l / 2], 0.09, 0.07, 6, { v: rng.range(0.44, 0.7), dye: 'bone' }); }
  }
  { // the Foundry: the crucible, that has been pouring ever since; and moulds for blades no hand could lift
    const cx = 89, cz = 73, top = 32.6;
    fou.at([cx, top, cz], [0, 0.6, 0.1], (g) => {
      g.shell((u, a) => { const r = 3.3 * Math.sqrt(1 - (1 - u) ** 2.6 * 0.86); return [Math.cos(a) * r, -5.4 + u * 5.4, Math.sin(a) * r]; }, [0, 0.06, 0.16, 0.32, 0.55, 0.8, 1], 30, { v: [0.1, 0.4], dye: 'basalt' });
      for (const q of [-0.1, -2.2]) g.torus(3.34, 0.2, 7, 44, { p: [0, q, 0], r: [HALF, 0, 0], v: 0.5, dye: 'brass' });
      for (const s of [-1, 1]) { g.cyl(0.5, 0.5, 0.9, 12, { p: [s * 3.5, -1.2, 0], r: [0, 0, HALF], v: 0.46, dye: 'iron' }); chain(g, s * 3.7, -0.9, 20, 0, 0.32, 0.4); }
      g.box(1.5, 0.5, 1.3, { p: [0, -0.35, 3.5], r: [0.35, 0, 0], v: 0.3, dye: 'basalt' });
    });
    B.pour = { x: cx + Math.sin(0.6) * 4.0, y: top - 0.5, z: cz + Math.cos(0.6) * 4.0 };
    // the mould of a sword
    fou.at([50.9, byId.mould.y, 82.8], [-0.12, 0.78, 0], (g) => {
      g.box(3.7, 7.2, 0.7, { p: [0, 3.5, 0], v: [0.12, 0.4], dye: 'basalt' }); for (const s of [-1, 1]) g.box(0.24, 7.3, 0.84, { p: [s * 1.8, 3.5, 0], v: [0.24, 0.52], dye: 'brass' });
      const E = { c: [ACCENT.fire.deep, ACCENT.fire.core], ink: 0 }, S = new THREE.Shape(); S.moveTo(-0.42, 4.5); S.bezierCurveTo(-0.55, 3.2, -0.62, 1.8, 0.24, 0.35); S.bezierCurveTo(0.72, 1.4, 0.6, 2.6, 0.3, 4.5); S.lineTo(1.0, 4.62); S.lineTo(1.12, 4.95); S.lineTo(0.16, 4.86); S.lineTo(0.2, 6.2); S.lineTo(-0.2, 6.2); S.lineTo(-0.16, 4.8); S.closePath(); g.extrude(S, 0.1, { p: [0, 0.2, 0.31], ...E }, 'mould');
    });
    // blades hung to cool over the casting hall
    for (let i = 0; i < 4; i++) { const x = 70 + i * 2.7 + (i > 1 ? 11 : 0), y = groundAt(80, 130) + 4.3 + (i % 2) * 0.8; fou.at([x, y, 121.7], [0.06, 0, 0], (g) => { g.extrude(lensShape(6, 0.95), 0.14, { p: [0, 3, -0.07], r: [0, 0, HALF], v: [0.62, 0.34], dye: 'iron' }, 'hung'); g.box(1.3, 0.26, 0.4, { p: [0, 6.0, 0], v: 0.5, dye: 'brass' }); chain(g, 0, 6.1, 12, 0, 0.16, 0.3); }); }
  }
  { // the Warren: what is kept in the larder, and what lies in the well
    const y = groundAt(138, 106);
    for (let i = 0; i < 6; i++) { const a = PI * (0.94 + i * 0.13), r = 4.9, x = 138 + Math.cos(a) * r, z = 106.6 + Math.sin(a) * r, h = y + 1.5 + (i % 3) * 0.7, k = 1 + (i % 2) * 0.22; war.sph(0.62 * k, 14, 12, { p: [x, h, z], s: [0.9, 1.9, 0.9], v: [0.3, 0.6], dye: 'husk' }); for (let q = 0; q < 6; q++) war.torus(0.57 * k * Math.sqrt(1 - ((q - 2.5) / 3.4) ** 2), 0.06, 5, 16, { p: [x, h + (q - 2.5) * 0.36 * k, z], r: [HALF + (q % 2 ? 0.2 : -0.2), 0, 0.1], v: 0.62, dye: 'rag' }); war.sweep([[x, h + 1.05 * k, z], [x + 0.1, h + 4, z - 0.2], [x - 0.3, h + 9, z - 0.8]], 0.075, { sides: 5, v: (t) => 0.55 * (1 - t), dye: 'rag' }); war.extrude(lensShape(1.1, 0.24), 0.06, { p: [x + 0.4, h, z + 0.42], r: [0, 0.78, HALF], c: [ACCENT.brood.deep, ACCENT.brood.mid], ink: 0 }, 'coc'); }
    const Y = groundAt(155, 157); for (let i = 0; i < 19; i++) { const x = rng.range(151.8, 157.2), z = rng.range(153.8, 160.2), r = rng.range(0.26, 0.5); if (Math.hypot(x - 154.6, z - 157) < 1.7) continue; war.sph(r, 12, 9, { p: [x, Y + r * 0.8, z], s: [1, 1.25, 1], c: [ACCENT.brood.deep, ACCENT.brood.core], ink: 0.7 }); war.torus(r * 0.9, r * 0.24, 6, 14, { p: [x, Y + 0.06, z], r: [HALF, 0, 0], v: 0.4, dye: 'husk' }); }
  }
  { // the Root: where the Eye comes down through the roof into the ground, and drinks
    const c = [30, groundAt(30, 157), 157], w = 18.2, a0 = PI * 1.25, X = c[0] + Math.cos(a0) * (w - 0.5), Z = c[2] + Math.sin(a0) * (w - 0.5);
    roo.at([X, c[1], Z], [0, HALF - a0 + PI, 0], (g) => {
      // about the last gate
      g.box(11.5, 13, 0.4, { p: [0, 6.4, -0.5], v: 0.03, dye: 'spire', ink: 0 });
      g.torus(4.4, 0.34, 9, 60, { p: [0, 3.5, 0.9], s: [1, 0.76, 1], v: 0.6, dye: 'brass' }); g.torus(5.1, 0.24, 8, 60, { p: [0, 3.5, 0.6], s: [1, 0.79, 1], v: 0.4, dye: 'iron' });
      // a trunk of pipes as thick as a tower comes down on the lens, parts, and goes round it into the floor
      const bend = (q) => [[q * 0.42, 25, 5.4], [q * 0.44, 19, 3.1], [q * 0.5, 14, 1.7], [q * 0.62, 10.6, 1.2]];
      for (let i = 0; i < 13; i++) {
        const q = i - 6, a = Math.abs(q), s = Math.sign(q) || (i % 2 ? 1 : -1), n = (i * 5) % 7, wide = 3.6 + a * 0.62, low = 0.5 + ((i * 3) % 5) * 0.34, far = wide + 1.2 + a * 0.75 + (n % 3) * 0.7;
        if (!q) { g.sweep([...bend(0), [0, 8.6, 1.3], [0, 7.5, 1.1]], (t) => 0.6 - 0.1 * t, { sides: 10, v: (t) => 0.06 + 0.36 * t, dye: 'iron' }); continue; }
        g.loft([...bend(q).map((v, k) => [...v, 0.5 + (n % 3) * 0.09 + k * 0.02]), [s * wide * 0.62, 8.7 - a * 0.1, 1.25, 0.56], [s * wide * 1.02, 6.6 - a * 0.22, 1.2 + (n % 2) * 0.3, 0.52], [s * wide * 1.18, 4.0 - a * 0.1, 1.1 + a * 0.12, 0.46], [s * far, 1.5 + low * 0.5, 1.3 + a * 0.34, 0.44], [s * (far + 1.3), low * 0.3, 2.4 + a * 0.5, 0.34], [s * (far + 2.2 + n * 0.12), -0.3, 3.6 + a * 0.5, 0.16]], { sides: 9, n: 26, v: (t) => 0.08 + 0.54 * Math.min(1, t * 1.6) + 0.07 * (i % 2), dye: a % 3 === 1 ? 'brass' : 'iron' });
      }
      for (const [y, z, r] of [[12.2, 1.4, 3.3], [15.4, 2.1, 3.0], [18.8, 3.1, 2.8]]) g.torus(r, 0.3, 7, 36, { p: [0, y, z - 0.6], r: [HALF - 0.25, 0, 0], s: [1, 0.5, 1], v: 0.4 - (y - 12) * 0.03, dye: 'brass' });
      for (const q of [-3.5, -1.5, 0.5, 2.5]) g.sweep([...bend(q), [q * 0.7, 8.9, 1.5]].map(([x, y, z]) => [x, y, z + 0.6]), (t) => 0.13 + 0.05 * Math.sin(t * 9 + q), { sides: 6, c: [GAZE.deep, GAZE.core], ink: 0 });
    });
    // its floor: rings of bronze let into the stone
    for (const [r, t] of [[2.4, 0.12], [2.8, 0.05], [7.2, 0.08], [12.4, 0.12], [12.9, 0.05]]) roo.torus(r, t, 4, 96, { p: [c[0], c[1] + 0.01, c[2]], r: [HALF, 0, 0], s: [1, 1, 0.35], v: 0.56, dye: 'brass', ink: 0 });
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU, l = i % 2 ? 1.6 : 4.0; roo.box(l, 0.05, 0.12, { p: [c[0] + Math.cos(a) * (12.3 - l / 2), c[1] + 0.01, c[2] + Math.sin(a) * (12.3 - l / 2)], r: [0, -a, 0], v: 0.5, dye: 'brass', ink: 0 }); }
  }
  pens(pen); blight(bli);
  for (const g of parts) if (g instanceof Sheaf) g.hang(B.group, stuff); else B.group.add(g.mesh(stuff));
  return water;
}

// ---------------------------------------------------------------- the Pens
function pens(pen) {
  const rng = makeRng(83), Y = byId.stalls.y;
  const eyes = (g, x, y, z, yaw, s = 1) => g.at([x, y, z], [0, yaw, 0], (q) => { for (const e of [-1, 1]) q.extrude(lensShape(0.3, 0.1), 0.04, { p: [e * 0.2 * s, 0, 0], r: [0, 0, -e * 0.34], s, c: ACCENT.eye.core, ink: 0 }, 'pnE'); });
  const straw = (x, y, z, r, h) => { for (let i = 0; i < r * 13; i++) { const a = rng() * TAU, d = Math.sqrt(rng()) * r, l = rng.range(0.3, 0.6), b = rng() * TAU, u = h * (1 - d / r) + 0.03; pen.beam([x + Math.cos(a) * d - Math.cos(b) * l, y + u * rng.range(0.6, 1), z + Math.sin(a) * d - Math.sin(b) * l], [x + Math.cos(a) * d + Math.cos(b) * l, y + u + rng.range(-0.02, 0.1), z + Math.sin(a) * d + Math.sin(b) * l], 0.055, 0.03, { v: rng.range(0.44, 0.74), dye: 'brass', ink: 0 }); } pen.sph(r * 0.9, 14, 7, { p: [x, y - r * 0.32 + h * 0.35, z], s: [1, 0.4, 1], v: 0.42, dye: 'brass', ink: 0 }); };
  // links of a chain that lies about on the ground
  const links = (x0, z0, x1, z1, y, sag = 0) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 0.36), a = Math.atan2(z1 - z0, x1 - x0); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, o = Math.sin(t * PI) * sag; pen.torus(0.17, 0.052, 5, 10, { p: [x0 + (x1 - x0) * t - Math.sin(a) * o, y + 0.05, z0 + (z1 - z0) * t + Math.cos(a) * o], r: [i % 2 ? HALF : 1.1, -a - (sag ? Math.cos(t * PI) * sag * 2.6 / L : 0), 0], s: [1.35, 0.8, 1], v: 0.46, dye: 'iron' }); } };
  // cages that hang from the dark; not all of them are empty
  const cage = (x, z, y, r, h, tilt, full) => pen.at([x, y, z], [tilt, 0.4, tilt * 0.6], (g) => {
    g.cyl(r, r * 0.9, 0.14, 18, { p: [0, 0, 0], v: [0.12, 0.34], dye: 'wood' }); for (const q of [0.06, h * 0.72]) g.torus(r * (q > 1 ? 1.04 : 1), 0.065, 6, 26, { p: [0, q, 0], r: [HALF, 0, 0], v: 0.5, dye: 'iron' });
    for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU, c = Math.cos(a), s = Math.sin(a); g.sweep([[c * r, 0, s * r], [c * r * 1.1, h * 0.36, s * r * 1.1], [c * r * 1.03, h * 0.72, s * r * 1.03], [c * r * 0.5, h * 1.05, s * r * 0.5], [0, h * 1.16, 0]], 0.05, { sides: 5, v: 0.48, dye: 'iron' }); }
    g.torus(0.2, 0.06, 6, 14, { p: [0, h * 1.24, 0], v: 0.56, dye: 'iron' }); chain(g, 0, h * 1.3, h * 1.3 + 9, 0, 0.15, 0.4);
    if (full) { g.sph(r * 0.62, 12, 9, { p: [0, r * 0.5, -0.1], s: [1.05, 0.8, 1.1], v: 0.16, dye: 'umbra' }); g.sweep([[-r * 0.5, 0.3, 0.3], [-r * 0.9, 0.1, 0.6], [-r * 1.15, -0.5, 0.9], [-r * 1.1, -1.1, 0.8]], (t) => 0.11 * (1 - t) + 0.03, { sides: 6, v: 0.24, dye: 'umbra', capB: true }); eyes(g, 0.05, r * 0.62, r * 0.55, 0.3, 0.85); }
    else for (let i = 0; i < 5; i++) { const a = i * 2.1, l = 0.34; g.seg([Math.cos(a) * 0.4 - l, 0.12 + i * 0.04, Math.sin(a) * 0.4], [Math.cos(a) * 0.4 + l, 0.14, Math.sin(a * 2) * 0.4], 0.055, 0.045, 5, { v: 0.6, dye: 'bone' }); }
  });
  cage(20.4, 74.6, Y + 4.3, 0.95, 2.1, 0.06, true); cage(17.2, 74.2, Y + 6.4, 0.8, 1.8, -0.05, false); cage(12.0, 74.8, Y + 5.2, 0.85, 1.9, 0.04, false); cage(28.4, 93.6, byId.sandrun.y + 5.4, 0.9, 2, -0.06, true); cage(12.2, 93.8, byId.sandrun.y + 6.2, 0.8, 1.7, 0.05, false);
  // the stalls: a trough along the edge, straw in the pens and in the corners
  pen.at([26.5, Y, 85.35], [0, 0, 0], (g) => { g.box(6.4, 0.5, 0.86, { p: [0, 0.28, 0], v: [0.12, 0.34], dye: 'wood' }); for (const s of [-1, 1]) { g.box(6.5, 0.12, 0.14, { p: [0, 0.56, s * 0.38], v: 0.5, dye: 'iron' }); g.box(0.2, 0.62, 1.0, { p: [s * 3.2, 0.32, 0], v: 0.44, dye: 'iron' }); } g.box(6.0, 0.05, 0.6, { p: [0, 0.5, 0], v: 0.1, dye: 'maw', ink: 0 }); for (let i = 0; i < 13; i++) { const x = rng.range(-2.7, 2.7), a = rng() * 3; g.seg([x - Math.cos(a) * 0.3, 0.55, Math.sin(a) * 0.18], [x + Math.cos(a) * 0.3, 0.6 + rng() * 0.1, -Math.sin(a) * 0.18], 0.07, 0.05, 5, { v: 0.66, dye: 'bone' }); } });
  straw(33.2, Y, 68.6, 2.1, 0.34); straw(40.4, Y, 68.6, 2.1, 0.34); straw(42.6, Y, 84.6, 1.0, 0.7); straw(11.3, Y, 75.1, 0.9, 0.6); straw(-0.6, Y, 74.4, 1.6, 0.5); straw(22, byId.ring.y, 109.4, 1.9, 0.3); straw(-3.2, byId.ring.y, 134.6, 1.9, 0.3);
  // the tack room: saddles on their trestles, lashes on hooks, a yoke for something with two heads
  for (const [x, z, yaw] of [[2.8, 73.5, 0], [-4.4, 82.6, 0.3]]) pen.at([x, Y, z], [0, yaw, 0], (g) => {
    for (const s of [-1, 1]) for (const q of [-0.5, 0.5]) g.seg([s * 0.42, 0, q], [s * 0.12, 1.05, q], 0.07, 0.06, 6, { v: 0.4, dye: 'wood' }); g.cyl(0.12, 0.12, 1.5, 8, { p: [0, 1.08, 0], r: [HALF, 0, 0], v: 0.44, dye: 'wood' });
    g.loft([[0, 1.24, -0.62, 0.2, 1.5, 1.5], [0, 1.2, -0.3, 0.3, 1.7, 0.7], [0, 1.18, 0.2, 0.3, 1.7, 0.66], [0, 1.28, 0.55, 0.16, 1.3, 1.6]], { n: 9, sides: 10, v: 0.42, dye: 'crimson', capA: true, capB: true }); for (const s of [-1, 1]) { g.box(0.05, 0.62, 0.4, { p: [s * 0.48, 0.92, 0], v: 0.3, dye: 'leather' }); g.torus(0.13, 0.035, 5, 12, { p: [s * 0.5, 0.52, 0], r: [0, HALF, 0], v: 0.6, dye: 'brass' }); }
  });
  for (let i = 0; i < 4; i++) { const x = -5.4 + i * 1.5; pen.torus(0.42, 0.05, 6, 22, { p: [x, Y + 2.2, 72.5], s: [0.8, 1.2, 1], v: 0.34, dye: 'leather' }); pen.torus(0.36, 0.045, 6, 20, { p: [x + 0.05, Y + 2.15, 72.56], s: [0.8, 1.2, 1], v: 0.4, dye: 'leather' }); pen.cyl(0.05, 0.06, 0.9, 7, { p: [x + 0.26, Y + 1.5, 72.6], r: [0, 0, 0.15], v: [0.3, 0.5], dye: 'wood' }); pen.cone(0.06, 0.3, 6, { p: [x, Y + 2.85, 72.5], r: [0.8, 0, 0], v: 0.6, dye: 'iron' }); }
  // the run: a low wall down the middle, and three cones at either end of it that the beasts are driven round
  { const [a, b, c, d] = RAILS[0], y = byId.sandrun.y, z = (c + d) / 2, w = d - c; let u = a;
    while (u < b - 0.05) { let l = rng.range(1.2, 2.4); if (b - u - l < 0.9) l = b - u; const q = rng(); pen.box(l - 0.05, 0.75, w - 0.1, { p: [u + l / 2, y + 0.34, z], v: [0.12, 0.4 + q * 0.1], dye: q < 0.3 ? 'rust' : 'sienna' }); pen.box(l - 0.03, 0.14, w + 0.06, { p: [u + l / 2, y + 0.77, z], v: 0.52, dye: 'iron' }); u += l; }
    for (const x of [a + 0.9, b - 0.9]) for (const [dx, h] of [[-0.52, 2.0], [0.52, 2.0], [0, 2.7]]) { pen.cone(0.36, h, 12, { p: [x + dx, y + 0.84 + h / 2, z + (dx ? 0.1 : -0.24)], v: [0.24, 0.6], dye: 'verdigris' }); for (const q of [0.25, 0.55]) pen.torus(0.36 * (1 - q) + 0.03, 0.045, 5, 14, { p: [x + dx, y + 0.84 + h * q, z + (dx ? 0.1 : -0.24)], r: [HALF, 0, 0], v: 0.6, dye: 'brass' }); pen.sph(0.12, 8, 6, { p: [x + dx, y + 0.9 + h, z + (dx ? 0.1 : -0.24)], v: 0.66, dye: 'brass' }); }
    pen.at([(a + b) / 2, y + 1.35, z], [0.1, 0.5, 0], (g) => ramSkull(g, { v: 0.7 }), 0.62);
    for (const x of [a + 4.4, b - 4.4]) { pen.cyl(0.06, 0.08, 2.1, 6, { p: [x, y + 1.7, z], v: [0.3, 0.5], dye: 'wood' }); pen.sph(0.24, 10, 8, { p: [x, y + 2.8, z], s: [0.9, 1.1, 1], v: 0.7, dye: 'chalk' }); for (const s of [-1, 1]) pen.sph(0.065, 6, 5, { p: [x + 0.13 + s * 0.06, y + 2.82, z + 0.13 - s * 0.06], v: 0.03, dye: 'spire', ink: 0 }); }
  }
  // the ring: an iron eye in the middle of it, chains to the posts, and over the way in what the master thinks of whoever comes
  { const y = byId.ring.y, [x, z] = byId.ring.D; pen.torus(1.25, 0.14, 7, 34, { p: [x, y + 0.02, z], r: [HALF, 0, 0], v: 0.5, dye: 'iron' }); pen.torus(0.42, 0.11, 7, 20, { p: [x, y + 0.12, z], r: [HALF - 0.3, 0, 0], v: 0.6, dye: 'iron' }); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; pen.box(0.9, 0.07, 0.2, { p: [x + Math.cos(a) * 0.82, y + 0.02, z + Math.sin(a) * 0.82], r: [0, -a, 0], v: 0.44, dye: 'iron' }); }
    [[8.2, 120.2, 0.7], [19.8, 120.2, -0.9], [8.2, 131.8, -0.6], [19.8, 131.8, 0.5]].forEach(([X, Z, s], i) => { const k = i === 1 ? 0.5 : i === 3 ? 0.72 : 1, l = Math.hypot(X - x, Z - z), a0 = 0.45 / l, a1 = (l - 1.2) / l; links(x + (X - x) * a0, z + (Z - z) * a0, x + (X - x) * a1 * k, z + (Z - z) * a1 * k, y, s); });
    pen.at([14, y + 6.5, 113.3], [0.3, 0, 0], (g) => ramSkull(g, { v: 0.62 }), 0.95); }
  // the trophies: the pit's own beasts, and at the end of the row a place that is still free
  { const y = byId.trophy.y, board = (x, z, yaw, fn) => pen.at([x, y + 2.7, z], [0, yaw, 0], (g) => { g.extrude(lensShape(3.1, 1.15), 0.14, { p: [0, 0, 0], r: [0, 0, HALF], v: [0.16, 0.4], dye: 'wood' }, 'pnB'); g.torus(1.2, 0.07, 6, 36, { p: [0, 0, 0.14], s: [0.86, 1.22, 1], v: 0.56, dye: 'brass' }); fn(g); });
    board(-8.8, 119.9, 0, (g) => { g.loft([[0, 0.75, 0.2, 0.3, 1, 1], [0, 0.5, 0.7, 0.36, 0.86, 1], [0, 0.1, 1.25, 0.25, 0.8, 0.9], [0, -0.4, 1.75, 0.1, 0.8, 0.9]], { n: 12, sides: 11, v: 0.36, dye: 'umbra', capA: true, capB: true }); for (const s of [-1, 1]) { g.extrude(lensShape(0.6, 0.14), 0.05, { p: [s * 0.3, 0.36, 0.86], r: [0.7, s * 0.9, s * -0.6], v: 0.04, dye: 'spire', ink: 0 }, 'pnT'); for (let i = 0; i < 4; i++) g.sweep([[s * 0.2, 0.6 - i * 0.05, 0.3], [s * (0.6 + i * 0.12), 1.0 - i * 0.34, 0.24], [s * (0.95 + i * 0.1), 1.35 - i * 0.62, 0.1]], (t) => 0.1 * (1 - t) + 0.01, { sides: 5, flat: [1, 0.3], v: 0.3, dye: 'umbra', capB: true }); } });
    board(-4.2, 119.9, 0, (g) => { g.torus(0.82, 0.13, 7, 30, { p: [0, 0, 0.3], s: [1, 1.15, 1], v: 0.62, dye: 'chalk' }); for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU, r = 0.72; g.cone(0.085, 0.42, 5, { p: [Math.cos(a) * (r - 0.1), Math.sin(a) * (r - 0.05) * 1.15, 0.36], r: [0, 0, a + HALF], v: 0.78, dye: 'chalk' }); } g.sph(0.6, 12, 8, { p: [0, 0, 0.12], s: [1, 1.15, 0.2], v: 0.05, dye: 'maw', ink: 0 }); });
    board(-11.5, 122.1, HALF, (g) => { for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU, c = Math.cos(a), s = Math.sin(a); g.sweep([[c * 0.2, s * 0.2, 0.3], [c * 0.9, s * 0.9, 0.75], [c * 1.5, s * 1.5, 0.35], [c * 2.0, s * 2.0, 0.02]], (t) => 0.12 * (1 - t) + 0.02, { sides: 6, v: 0.34, dye: 'ichor', capB: true }); } g.sph(0.42, 12, 9, { p: [0, 0, 0.3], s: [1, 1.2, 0.8], v: 0.3, dye: 'ichor' }); for (const s of [-1, 1]) g.extrude(lensShape(0.5, 0.1), 0.04, { p: [s * 0.15, 0.05, 0.62], r: [0, s * 0.3, HALF - s * 0.3], v: 0.05, dye: 'spire', ink: 0 }, 'pnW'); });
    board(-11.5, 127.4, HALF, (g) => { for (const s of [-1, 1]) g.cone(0.05, 0.5, 6, { p: [s * 0.3, 0.2, 0.3], r: [HALF - 0.3, 0, 0], v: 0.66, dye: 'iron' }); });
  }
}

// ---------------------------------------------------------------- the Blight
export const POURS = [[158.2, 36.9, 31.2, 0], [175.4, 36.6, 30.4, 0], [143.8, 43.4, 30.9, Math.PI / 2]];           // where the mire comes from: x, z, how high the lip is, and which way it looks
export const DROWNED = [[161.4, 47.4, 1.15, 0.5, 0.36], [174.2, 58.6, 1.0, 2.4, 0.42], [151.6, 47.2, 0.8, 1.2, 0.5], [186.2, 66.3, 0.95, 4.0, 0.34], [166.4, 45.6, 0.7, 3.4, 0.6]];     // flasks that have gone under: x, z, r, which way they lean, and how far
function blight(g) {
  const rng = makeRng(101), hose = (pts, r, o = {}) => { const L = pts.length - 1, n = o.n ?? 30, at = (t) => { const f = Math.min(0.99999, t) * L, i = Math.floor(f), u = f - i, P = (k) => pts[Math.max(0, Math.min(L, k))], [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)]; return [0, 1, 2].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * u + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * u * u + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * u * u * u)); }; g.sweep(Array.from({ length: n + 1 }, (_, i) => at(i / n)), (t, i) => r * (i % 2 ? 1 : 0.8) * (o.k ? o.k(t) : 1), { sides: o.sides ?? 9, v: (t, i) => (i % 2 ? 0.54 : 0.22) * (o.v ? o.v(t) : 1), dye: o.dye ?? 'ichor', capB: o.capB }); };
  // throats in the far walls of the swamp. They have been sick for as long as anyone knows
  for (const [x, z, y, yaw] of POURS) {
    const u = Math.sin(yaw), w = Math.cos(yaw), P = (dx, dy, dz) => [x + dx * w + dz * u, y + dy, z - dx * u + dz * w];       // dz: out of the wall
    hose([P(0.3, 1.0, -3.4), P(0.2, 1.9, -2.0), P(0, 1.5, -0.9), P(0, 0.5, -0.1), P(0, -0.05, 0)], 0.98, { n: 18, sides: 16, k: (t) => 1.25 - 0.35 * Math.sin(t * PI * 0.8) + 0.2 * t * t, v: (t) => 0.5 + 0.6 * t });
    g.torus(1.08, 0.2, 7, 26, { p: [x, y - 0.05, z], r: [HALF, 0, 0], v: 0.56, dye: 'gum' }); g.cyl(0.98, 0.98, 0.05, 20, { p: [x, y - 0.02, z], v: 0.7, dye: 'fume', ink: 0 });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, c = Math.cos(a), s = Math.sin(a); g.sweep([[x + c * 1.12, y + 0.16, z + s * 1.12], [x + c * 1.2, y - 0.26, z + s * 1.2], [x + c * 1.0, y - 0.62, z + s * 1.0]], (t) => 0.13 * (1 - t) + 0.015, { sides: 6, v: (t) => 0.5 + 0.3 * t, dye: 'bone' }); }
    for (const [dx, dy] of [[-1.7, 1.2], [1.8, 0.7]]) hose([P(dx * 1.1, dy + 0.7, -3.4), P(dx * 1.1, dy + 0.9, -2.3), P(dx * 0.9, dy - 0.1, -1.5), P(dx * 0.4, 1.2, -1.1)], 0.26, { n: 24, v: (t) => 0.3 + 0.8 * t });
  }
  // flasks that went under, with whatever was in them; and between them reeds, or what stands where reeds would
  const M0 = BASINS[0].y;
  for (const [x, z, r, a, lean] of DROWNED) g.at([x, M0 - 0.9, z], [Math.cos(a) * lean, 0, Math.sin(a) * lean], (q) => {
    q.sweep([[0, -0.6, 0], [0, 0.4, 0], [0, 1.2, 0], [0, 1.9, 0], [0, 2.3, 0], [0, 2.55, 0]], (t, i) => r * [0.98, 1, 0.98, 0.8, 0.44, 0.34][i], { sides: 20, v: (t) => 0.34 + 0.34 * t, dye: 'fume', sm: true });
    q.cyl(r * 0.44, r * 0.5, 0.3, 14, { p: [0, 2.62, 0], v: [0.3, 0.56], dye: 'brass' }); q.torus(r * 1.0, 0.07, 6, 26, { p: [0, 1.15, 0], r: [HALF, 0, 0], v: 0.6, dye: 'brass' });
    for (let i = 0; i < 3; i++) { const b = (i / 3) * TAU + 0.5, c = Math.cos(b), s = Math.sin(b); q.sweep([[c * r * 1.05, 0, s * r * 1.05], [c * r * 1.1, 1.1, s * r * 1.1], [c * r * 0.88, 1.95, s * r * 0.88], [c * r * 0.44, 2.5, s * r * 0.44]], 0.08, { sides: 6, v: 0.5, dye: 'bone' }); }
  });
  const reeds = (x, z, n, w) => { for (let i = 0; i < n; i++) { const a = rng() * TAU, d = Math.sqrt(rng()) * w, h = rng.range(0.9, 2.3), X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d * 0.7, b = rng.range(-0.3, 0.3), e = rng.range(-0.3, 0.3); g.sweep([[X, M0 - 0.2, Z], [X + b * 0.3, M0 + h * 0.5, Z + e * 0.3], [X + b, M0 + h, Z + e]], (t) => 0.055 * (1 - 0.6 * t), { sides: 4, v: (t) => 0.24 + 0.2 * t, dye: 'ichor' }); g.sph(0.1, 7, 5, { p: [X + b, M0 + h + 0.12, Z + e], s: [0.8, 2.3, 0.8], v: [0.44, 0.84], dye: rng() < 0.3 ? 'gum' : 'cap' }); } };
  for (const [x, z, n, w] of [[162.6, 36.4, 7, 1.3], [142.6, 58.8, 6, 1.0], [156.4, 47.4, 6, 1.0], [163, 45.9, 5, 0.8], [181.6, 36.2, 7, 1.3], [155.4, 67.6, 6, 1.2], [172.4, 60.6, 6, 0.9], [187.3, 61.4, 6, 0.9], [150.2, 35.8, 7, 1.4], [142.8, 36.6, 5, 0.9], [168.6, 47.6, 5, 0.8]]) reeds(x, z, n, w);
  // what has only just come up: no bigger than a hand, or a head
  const button = (x, y, z, r, h) => { g.sweep([[x, y - 0.3, z], [x + r * 0.1, y + h * 0.6, z], [x, y + h, z]], r * 0.36, { sides: 5, v: 0.44, dye: 'gum' }); g.sph(r, r < 0.2 ? 8 : 10, r < 0.2 ? 5 : 6, { p: [x, y + h, z], s: [1, 0.44, 1], v: [0.3, 0.7], dye: 'cap' }); };
  const M = M0; for (const [x, z, n, w] of [[142.3, 63.6, 7, 1.2], [142, 52, 7, 1.1], [154.6, 35.2, 9, 1.5], [168.6, 35.2, 8, 1.4], [142, 40.2, 7, 1.2], [153.8, 68.9, 6, 1.1], [163, 68.8, 7, 1.0], [149.6, 63.6, 4, 0.5], [164.6, 65.2, 4, 0.5], [184.6, 34.9, 7, 1.2], [180.6, 51.4, 5, 0.7], [174.4, 47.2, 3, 0.4], [178.6, 68.6, 6, 1.0], [188, 45.6, 6, 0.9], [160.2, 48.6, 4, 0.6]]) for (let i = 0; i < n; i++) { const a = rng() * TAU, d = Math.sqrt(rng()) * w; button(x + Math.cos(a) * d, M, z + Math.sin(a) * d * 0.6, rng.range(0.12, 0.4), rng.range(0.12, 0.55)); }
  const S = byId.seep1.y; for (const [x, z, n, w] of [[140.6, 76.7, 5, 0.6], [159.3, 82.4, 5, 0.6], [147.9, 84.2, 5, 0.4], [154.2, 90.9, 5, 0.5], [163.8, 76.6, 6, 0.6], [174.3, 88, 4, 0.5]]) for (let i = 0; i < n; i++) { const a = rng() * TAU, d = Math.sqrt(rng()) * w; button(x + Math.cos(a) * d, S, z + Math.sin(a) * d, rng.range(0.08, 0.26), rng.range(0.05, 0.3)); }
  // the still: what comes in from the Seep is boiled in it, and what is left goes down to the Cradle
  g.at([165.1, S, 78.2], [0, 0.78, 0], (q) => {
    q.cyl(1.25, 1.4, 0.4, 20, { p: [0, 0.2, 0], v: [0.14, 0.42], dye: 'blain' }); q.torus(1.2, 0.08, 6, 30, { p: [0, 0.42, 0], r: [HALF, 0, 0], v: 0.6, dye: 'brass' });
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.2; q.ico(0.17 + 0.05 * (i % 3), 0, { p: [Math.cos(a) * 0.8, 0.5, Math.sin(a) * 0.8], r: [i, i * 2, 0], v: i % 2 ? 0.96 : 0.6, dye: 'fume', ink: 0.4 }); }          // what it is heated with
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.78, c = Math.cos(a), s = Math.sin(a); q.sweep([[c * 1.28, 0.3, s * 1.28], [c * 1.34, 0.95, s * 1.34], [c * 1.12, 1.55, s * 1.12], [c * 1.16, 2.0, s * 1.16]], (t) => 0.12 * (1 - 0.5 * t), { sides: 7, v: 0.62, dye: 'bone', capB: true }); }
    // the belly of it, bound with hoops, and an eye of glass to see how far it has come
    q.sweep([[0, 0.72, 0], [0, 0.98, 0], [0, 1.45, 0], [0, 1.95, 0], [0, 2.3, 0], [0, 2.55, 0], [0, 2.8, 0]], (t, i) => [0.62, 0.94, 1.12, 1.0, 0.66, 0.38, 0.3][i], { sides: 26, v: (t) => 0.32 + 0.3 * t, dye: 'verdigris', capA: true, sm: true });
    for (const [y, r] of [[0.98, 0.98], [1.98, 1.0], [2.52, 0.43]]) q.torus(r, 0.075, 6, 30, { p: [0, y, 0], r: [HALF, 0, 0], v: 0.62, dye: 'brass' });
    q.torus(0.5, 0.09, 7, 26, { p: [0, 1.46, 1.02], v: 0.64, dye: 'brass' }); q.cyl(0.47, 0.47, 0.05, 22, { p: [0, 1.46, 1.02], r: [HALF, 0, 0], v: 0.5, dye: 'fume' }); q.extrude(lensShape(0.86, 0.36), 0.05, { p: [0, 1.36, 1.04], v: 0.86, dye: 'fume', ink: 0 }, 'stL'); for (const [x, y, r] of [[-0.18, 1.68, 0.06], [0.16, 1.6, 0.045], [0.02, 1.78, 0.035]]) q.sph(r, 7, 5, { p: [x, y, 1.07], v: 0.98, dye: 'fume', ink: 0 });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; q.sph(0.045, 6, 4, { p: [Math.cos(a) * 0.5, 1.46 + Math.sin(a) * 0.5, 1.12], v: 0.4, dye: 'iron', ink: 0 }); }
    // the neck of a swan, a worm of copper, and the jar under it
    const neck = [[0, 2.7, 0], [0, 3.35, 0], [0.24, 3.86, 0.1], [0.82, 3.98, 0.24], [1.34, 3.62, 0.34], [1.5, 3.0, 0.38]]; q.sweep(neck, (t) => 0.27 - 0.12 * t, { sides: 11, v: (t) => 0.56 - 0.08 * t, dye: 'verdigris' });
    q.sweep(Array.from({ length: 65 }, (_, i) => { const t = i / 64, a = 0.4 + t * TAU * 4, r = 0.4 * Math.min(1, t * 6); return [1.5 + Math.cos(a) * r, 3.0 - t * 1.85, 0.38 + Math.sin(a) * r]; }), 0.075, { sides: 7, v: 0.66, dye: 'rust' }); for (const s of [-1, 1]) q.cyl(0.035, 0.035, 2.0, 5, { p: [1.5 + s * 0.42, 2.1, 0.38], v: 0.44, dye: 'iron' });
    q.cyl(0.42, 0.5, 0.86, 16, { p: [1.5, 0.45, 0.38], v: [0.4, 0.76], dye: 'fume' }); q.torus(0.44, 0.06, 6, 20, { p: [1.5, 0.9, 0.38], r: [HALF, 0, 0], v: 0.6, dye: 'brass' }); q.cyl(0.58, 0.62, 0.1, 16, { p: [1.5, 0.05, 0.38], v: 0.4, dye: 'blain' });
    // a wheel to shut it with, which nobody has turned in years, and a gauge that has stuck at the far end
    q.torus(0.3, 0.05, 6, 20, { p: [-0.86, 1.9, 0.78], r: [0, -0.8, 0], v: 0.6, dye: 'crimson' }); for (let i = 0; i < 4; i++) { const a = (i / 4) * PI; q.box(0.56, 0.05, 0.04, { p: [-0.86, 1.9, 0.78], r: [0, -0.8, a], v: 0.5, dye: 'crimson', ink: 0 }); } q.cyl(0.05, 0.05, 0.4, 6, { p: [-0.74, 1.9, 0.66], r: [HALF, 0, 0.8], v: 0.5, dye: 'iron' });
    q.cyl(0.2, 0.2, 0.08, 14, { p: [0.62, 2.18, 0.72], r: [HALF, 0, -0.7], v: 0.9, dye: 'chalk' }); q.torus(0.2, 0.035, 5, 16, { p: [0.62, 2.18, 0.74], r: [0, 0.7, 0], v: 0.6, dye: 'brass' });
  });
  // hoses over the floor, from the gutter to the flasks and on
  hose([[153.6, S - 0.4, 85.2], [154.3, S + 0.2, 84.6], [155.4, S + 0.14, 82.6], [156.1, S + 0.16, 80.6], [156.3, S + 0.2, 79.6]], 0.2, { n: 34 }); hose([[148.4, S - 0.4, 89.6], [147.6, S + 0.2, 89.9], [145.4, S + 0.14, 91.2], [143.6, S + 0.14, 90.9], [142.6, S + 0.2, 90.4]], 0.2, { n: 34 });
  hose([[160.0, S + 0.16, 80.6], [161.2, S + 2.6, 77.2], [163.4, S + 3.2, 76.5], [165.4, S + 3.9, 77.8], [165.6, S + 3.8, 78.8]], 0.18, { n: 44 });
  sideRooms(g, hose);
}
// The brood of the Cradle: bags of skin on the tall side of its wall, over the poison, and one of the young asleep in each. Swollen, split, and
// empty after that (young.js). deg: where they hang.
const HANG = [167, 180, 217, 227, 238, 249, 259, -78, -66];
export function makePods(stuff) {
  const [cx, cz, R] = BASINS[2].D, n = HANG.length, full = once('pod', () => {
    const g = new Geo({ dye: 'gum' });                                      // +z: towards the middle; the origin where it leaves the wall
    g.sweep([[0, 1.5, -1.0], [0, 1.62, -0.45], [0, 1.45, -0.1], [0, 1.12, 0]], (t) => 0.2 - 0.06 * t, { sides: 8, v: 0.4, dye: 'ichor' }); g.torus(0.24, 0.07, 6, 16, { p: [0, 1.02, 0], r: [HALF, 0, 0], v: 0.56, dye: 'bone' });
    g.sweep([[0, 1.06, 0], [0, 0.82, 0], [0, 0.4, 0.02], [0, -0.12, 0.04], [0, -0.6, 0.03], [0, -0.86, 0], [0, -1.0, 0]], (t, i) => [0.2, 0.46, 0.7, 0.8, 0.62, 0.3, 0.06][i], { sides: 20, v: (t) => 0.62 - 0.12 * t, dye: 'gum', sm: true, capB: true });
    // through the front of it one sees what lights it, and the dark thing that lies curled up in there
    g.extrude(lensShape(1.5, 0.52), 0.1, { p: [0, -0.02, 0.72], r: [0, 0, HALF], v: 0.84, dye: 'fume', ink: 0 }, 'podW');
    const c = (t) => { const a = 1.0 + t * 5.2, q = 0.32 - 0.13 * t; return [Math.cos(a) * q * 0.86, -0.02 + Math.sin(a) * q * 1.5, 0.84]; }; g.sweep(Array.from({ length: 19 }, (_, i) => c(i / 18)), (t, i) => (0.055 + 0.085 * (1 - t)) * (i % 2 ? 1 : 0.84), { sides: 7, v: (t, i) => (i % 2 ? 0.34 : 0.14), dye: 'abyss', capA: true, capB: true });
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + 0.45, s = Math.sin(a), k = Math.cos(a); if (k > 0.8) continue; g.sweep([[s * 0.22, 0.98, k * 0.22], [s * 0.72, 0.42, k * 0.72], [s * 0.82, -0.12, k * 0.84], [s * 0.6, -0.62, k * 0.62], [s * 0.1, -0.96, k * 0.1]], (t) => 0.045 * (1.2 - 0.7 * t), { sides: 5, v: 0.3, dye: 'ichor' }); }
    for (const [x, l] of [[0, 0.5], [0.12, 0.26], [-0.1, 0.32]]) g.sweep([[x, -0.92, 0.02], [x, -0.92 - l * 0.7, 0.02], [x, -0.92 - l, 0.02]], (t) => 0.026 + 0.045 * t * t, { sides: 6, v: 0.84, dye: 'fume', capB: true, ink: 0 });
    return g.build();
  }), spent = once('podless', () => {
    const g = new Geo({ dye: 'gum' });
    g.sweep([[0, 1.5, -1.0], [0, 1.62, -0.45], [0, 1.45, -0.1], [0, 1.12, 0]], (t) => 0.2 - 0.06 * t, { sides: 8, v: 0.34, dye: 'ichor' }); g.torus(0.24, 0.07, 6, 16, { p: [0, 1.02, 0], r: [HALF, 0, 0], v: 0.5, dye: 'bone' });
    g.sweep([[0, 1.04, 0], [0, 0.7, -0.06], [0, 0.2, -0.2], [0, -0.3, -0.28]], (t) => 0.2 + 0.22 * t, { sides: 12, flat: [1, 0.4], v: (t) => 0.3 - 0.2 * t, dye: 'ichor', capB: true });
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.3, s = Math.sin(a), k = Math.cos(a), l = 0.7 + 0.3 * ((i * 0.6) % 1); g.sweep([[s * 0.2, 0.98, k * 0.2], [s * 0.5, 0.6, k * 0.44], [s * 0.56, 0.6 - l * 0.7, k * 0.46], [s * 0.4, 0.6 - l * 1.3, k * 0.5]], (t) => 0.22 * (1 - t) ** 0.7 + 0.012, { sides: 6, flat: [1, 0.24], up: [k, 0, -s], v: (t) => 0.5 - 0.14 * t, dye: 'gum', capB: true }); }
    return g.build();
  });
  const root = new THREE.Group(), A = new THREE.InstancedMesh(full, stuff, n), E = new THREE.InstancedMesh(spent, stuff, n), M = new THREE.Matrix4(), V = new THREE.Vector3(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), S = new THREE.Vector3();
  const list = HANG.map((d, i) => { const a = (d * PI) / 180, r = R - 1.15; return { i, a, x: cx + Math.cos(a) * r, y: 23.7 + 0.5 * ((i * 0.37) % 1), z: cz + Math.sin(a) * r, size: 0.92 + 0.22 * ((i * 0.61) % 1), swell: 0, spent: false }; });
  const place = (q) => { Q.setFromAxisAngle(Y, HALF - q.a + PI); const k = q.size * (1 + q.swell * 0.3); V.set(q.x, q.y, q.z); A.setMatrixAt(q.i, M.compose(V, Q, S.set(q.spent ? 0 : k * (1 + 0.1 * q.swell), q.spent ? 0 : k * (1 - 0.06 * q.swell), q.spent ? 0 : k))); E.setMatrixAt(q.i, M.compose(V, Q, S.setScalar(q.spent ? q.size : 0))); A.instanceMatrix.needsUpdate = E.instanceMatrix.needsUpdate = true; };
  for (const q of list) place(q); for (const m of [A, E]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; root.add(m); }
  return { root, list, place, fill(on) { for (const q of list) { q.spent = !on; q.swell = 0; place(q); } } };
}
// Behind the three doors in the far wall of the swamp.
export const LEAK_Y = 6.9;
function sideRooms(g, hose) {
  const rng = makeRng(77), Y = byId.phials.y, V = ACCENT.vita;
  // the Dispensary: racks of bone, and on them phials. Most hold what has stood too long. A few of them would still do somebody good
  const rack = (x, z, yaw, w) => g.at([x, Y, z], [0, yaw, 0], (q) => {
    const n = Math.round(w / 1.7);
    for (let i = 0; i <= n; i++) { const u = (i / n - 0.5) * w; q.sweep([[u, -0.1, 0.34], [u, 1.1, 0.42], [u, 2.2, 0.3], [u, 3.15, 0.02]], (t) => 0.11 * (1.15 - 0.4 * t), { sides: 7, v: [0.4, 0.72], dye: 'bone', capB: true }); }
    q.box(w, 3.0, 0.1, { p: [0, 1.5, -0.3], v: [0.12, 0.3], dye: 'husk' });
    for (const y of [0.62, 1.44, 2.26]) {
      q.box(w + 0.1, 0.09, 0.62, { p: [0, y, 0.02], v: [0.3, 0.56], dye: 'blain' }); q.box(w + 0.12, 0.05, 0.05, { p: [0, y + 0.03, 0.34], v: 0.66, dye: 'brass', ink: 0.4 });
      for (let u = -w / 2 + 0.22; u < w / 2 - 0.15; ) {
        const k = rng(), h = 0.26 + rng() * 0.3, r = 0.075 + rng() * 0.05, z0 = rng.range(-0.06, 0.14), good = k > 0.8, y0 = y + 0.045;
        if (k > 0.1) {
          if (k < 0.5) { q.cyl(r * 0.8, r, h, 8, { p: [u, y0 + h / 2, z0], v: [0.4, 0.78], dye: 'fume' }); q.cyl(r * 0.45, r * 0.5, 0.09, 6, { p: [u, y0 + h + 0.03, z0], v: 0.5, dye: 'brass', ink: 0.5 }); }
          else { q.sph(r * 1.35, 9, 7, { p: [u, y0 + r * 1.2, z0], ...(good ? { c: [V.mid, V.core] } : { v: [0.36, 0.7], dye: k < 0.65 ? 'gum' : 'fume' }) }); q.cyl(r * 0.36, r * 0.5, 0.17, 6, { p: [u, y0 + r * 2.6 + 0.02, z0], v: 0.62, dye: 'brass', ink: 0.5 }); if (good) q.sph(r * 0.5, 6, 4, { p: [u - r * 0.5, y0 + r * 1.7, z0 + r * 0.9], c: V.hot, ink: 0 }); }
        }
        u += r * 2 + rng.range(0.1, 0.24);
      }
    }
  });
  rack(146.6, 22.55, 0, 3.8); rack(150.5, 22.55, 0, 1.9); rack(143.95, 30.1, HALF, 3.2);          // (between the ribs of the wall)
  // the Drip: hoses that reach out of the wall over the whole room, blind at the end, and sweat; and what has come down from them through the years
  for (const z of [30.2, 27.2, 24.2]) {
    const at = DRIPS.filter((q) => q[1] === z).map((q) => q[0]).sort((a, b) => a - b), end = at[at.length - 1] + 0.9, top = Y + LEAK_Y + 0.35;
    hose([[160.2, top + 0.7, z], [161.4, top + 0.5, z], ...at.map((x, i) => [x, top + (i % 2 ? 0.02 : -0.04), z + (i % 2 ? 0.12 : -0.12)]), [end, top + 0.05, z]], 0.3, { n: 46, sides: 10, k: (t) => 1.25 - 0.45 * t, v: (t) => 0.55 + 0.6 * t });
    g.sph(0.24, 10, 8, { p: [end + 0.02, top + 0.05, z], s: [1.1, 1, 1], v: 0.6, dye: 'gum' }); g.torus(0.3, 0.06, 6, 16, { p: [end - 0.2, top + 0.05, z], r: [0, HALF, 0], v: 0.66, dye: 'brass' }); g.torus(0.5, 0.12, 7, 18, { p: [160.9, top + 0.6, z], r: [0, HALF, 0], v: 0.5, dye: 'bone' });
    for (const x of at) {
      g.sweep([[x, top - 0.18, z], [x, top - 0.34, z], [x, top - 0.52, z]], (t) => 0.2 * (1 - 0.55 * t), { sides: 8, v: 0.5, dye: 'gum', capB: true }); g.torus(0.13, 0.04, 5, 12, { p: [x, top - 0.5, z], r: [HALF, 0, 0], v: 0.7, dye: 'brass', ink: 0.5 });
      const r = rng.range(0.55, 0.85); g.cyl(r, r, 0.014, 18, { p: [x, Y + 0.012, z], s: [1, 1, 0.82], r: [0, rng() * PI, 0], v: 0.34, dye: 'fume', ink: 0 }); g.cyl(r * 0.6, r * 0.6, 0.014, 14, { p: [x + 0.06, Y + 0.018, z - 0.04], s: [1, 1, 0.8], v: 0.6, dye: 'fume', ink: 0 });
    }
  }
  // the Tannery. Two vats, and what is pulled through them; and stretched on frames of bone, to dry, the skins of young worms
  for (const [x, z, r] of [[180.6, 30.5, 1.05], [183.0, 28.6, 0.92]]) g.at([x, Y, z], [0, x, 0], (q) => {
    q.cyl(r, r * 0.86, 0.8, 18, { p: [0, 0.4, 0], v: [0.16, 0.44], dye: 'husk' }); for (const y of [0.16, 0.6]) q.torus(r * (0.9 + y * 0.12), 0.05, 6, 24, { p: [0, y, 0], r: [HALF, 0, 0], v: 0.6, dye: 'brass' });
    q.torus(r, 0.1, 7, 24, { p: [0, 0.82, 0], r: [HALF, 0, 0], v: 0.56, dye: 'bone' }); q.cyl(r * 0.95, r * 0.95, 0.03, 20, { p: [0, 0.815, 0], v: 0.62, dye: 'fume', ink: 0 }); q.cyl(r * 0.5, r * 0.5, 0.03, 16, { p: [r * 0.16, 0.83, -r * 0.1], v: 0.86, dye: 'fume', ink: 0 });
    q.sweep([[r * 0.98, 0.3, 0.1], [r * 1.0, 0.86, 0.1], [r * 0.72, 1.0, 0.05], [r * 0.34, 0.76, 0]], (t) => 0.2 * (1 - t * 0.4), { sides: 6, flat: [0.24, 1], v: 0.62, dye: 'gum' });                                    // one hangs over the rim, half done
    q.sweep([[-r * 0.3, 0.7, r * 0.2], [-r * 0.62, 1.5, r * 0.35], [-r * 0.8, 2.1, r * 0.45]], 0.055, { sides: 6, v: 0.5, dye: 'bone', capB: true });                                                               // the pole they are stirred with
  });
  // w, h: half its width, and how high. bloom: the mouth is still on it, its four petals pinned back
  const skin = (x, z, yaw, w, h, bloom) => g.at([x, Y, z], [0, yaw, 0], (q) => {
    for (const s of [-1, 1]) q.sweep([[s * (w + 0.36), -0.1, 0.16], [s * (w + 0.44), h * 0.5, 0.1], [s * (w + 0.3), h + 0.5, -0.06]], (t) => 0.12 * (1.1 - 0.35 * t), { sides: 7, v: [0.42, 0.7], dye: 'bone', capB: true });
    for (const [y, b] of [[0.34, 0.03], [h + 0.22, -0.02]]) q.sweep([[-w - 0.62, y - 0.04, 0.1 + b], [0, y + 0.05, 0.15 + b], [w + 0.62, y - 0.04, 0.1 + b]], 0.075, { sides: 6, v: 0.54, dye: 'bone', capA: true, capB: true });
    const S = new THREE.Shape(), P = [], N = 6; for (let i = 0; i < N; i++) P.push([-w * (0.86 + 0.14 * Math.sin((i / (N - 1)) * PI)), 0.62 + (i / (N - 1)) * (h - 0.7)]); for (let i = 1; i < 4; i++) P.push([-w * 0.86 + (i / 4) * w * 1.72, h + 0.02]); for (let i = N - 1; i >= 0; i--) P.push([w * (0.86 + 0.14 * Math.sin((i / (N - 1)) * PI)), 0.62 + (i / (N - 1)) * (h - 0.7)]); for (let i = 3; i > 0; i--) P.push([-w * 0.86 + (i / 4) * w * 1.72, 0.52]);
    const mid = h * 0.52; P.forEach(([a, b], i) => { const [c, d] = P[(i + 1) % P.length]; if (!i) S.moveTo(a, b); const m = [(a + c) / 2, (b + d) / 2]; S.quadraticCurveTo(m[0] * 0.84, mid + (m[1] - mid) * 0.9, c, d); });          // between every two cords it is drawn in
    q.extrude(S, 0.05, { p: [0, 0, 0.1], v: [0.4, 0.66], dye: 'gum' });
    P.forEach(([a, b]) => { const side = Math.abs(a) > w * 0.8, to = side ? [Math.sign(a) * (w + 0.4), b + 0.04] : [a * 1.02, b > mid ? h + 0.2 : 0.36]; q.seg([a, b, 0.15], [to[0], to[1], 0.16], 0.022, 0.022, 4, { v: 0.24, dye: 'leather', ink: 0 }); q.sph(0.035, 5, 4, { p: [a, b, 0.16], v: 0.2, dye: 'leather', ink: 0 }); });
    for (let i = 0; i < 7; i++) { const y = 0.86 + (i / 6) * (h - 1.15), l = w * (0.62 + 0.14 * Math.sin((i / 6) * PI)); if (bloom && Math.abs(y - mid) < 0.5) continue; q.sweep([[-l, y, 0.16], [0, y - 0.07, 0.17], [l, y, 0.16]], (t) => 0.034 * Math.sin(PI * (0.1 + 0.8 * t)), { sides: 4, v: 0.26, dye: 'ichor', ink: 0 }); }          // its rings
    if (bloom) {
      for (let k = 0; k < 4; k++) q.at([0, mid, 0.17], [0, 0, k * HALF + PI / 4], (e) => { e.extrude(lensShape(1.0, 0.5), 0.05, { p: [0.52, 0, 0], v: [0.36, 0.52], dye: 'ichor' }, 'tanP'); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) e.cone(0.03, 0.13, 4, { p: [0.28 + i * 0.17, s * (0.2 - i * 0.028), 0.06], r: [0, 0, s > 0 ? 0 : PI], v: 0.92, dye: 'bone', ink: 0 }); e.sph(0.045, 6, 4, { p: [0.98, 0, 0.06], v: 0.72, dye: 'brass', ink: 0.4 }); });
      q.cyl(0.24, 0.24, 0.05, 16, { p: [0, mid, 0.2], r: [HALF, 0, 0], v: 0.06, dye: 'spire' });
    }
  });
  skin(181.55, 22.55, 0, 1.3, 3.4, true); skin(178.95, 25.4, HALF, 1.05, 2.9, false);
}

// The two lids of the last gate: shut until the First Victor has fallen.
export function makeLids(stuff) {
  const a0 = PI * 1.25, w = 18.2 - 0.5, x = 30 + Math.cos(a0) * w, z = 157 + Math.sin(a0) * w, y = groundAt(30, 157), root = new THREE.Group(); root.position.set(x, y, z); root.rotation.y = HALF - a0 + PI;
  const lid = (s) => { const g = new Geo({ dye: 'iron' }), N = 13; for (let i = 0; i < N; i++) { const u = ((i + 0.5) / N) * 2 - 1, h = 3.35 * Math.sqrt(Math.max(0, 1 - u * u)); if (h < 0.4) continue; g.sweep([[u * 4.35, 0, 0.5], [u * 4.35, s * h * 0.55, 0.42], [u * 4.3, s * h, 0]], (t) => 0.36 - 0.06 * t, { sides: 7, v: (t) => (s > 0 ? 0.3 + 0.24 * t : 0.5 - 0.26 * t), dye: i % 3 ? 'iron' : 'brass' }); } g.sweep([[-4.3, 0, 0.3], [-2, s * 0.06, 0.72], [0, s * 0.08, 0.84], [2, s * 0.06, 0.72], [4.3, 0, 0.3]], 0.15, { sides: 7, v: 0.66, dye: 'brass' }); const m = g.mesh(stuff); m.position.y = 3.5; root.add(m); return m; };
  const up = lid(1), down = lid(-1), glow = new Geo({ ink: 0 }); glow.cyl(4.3, 4.3, 0.05, 48, { p: [0, 3.5, 0.1], r: [HALF, 0, 0], s: [1, 1, 0.76], c: [GAZE.deep, GAZE.deep] }); glow.extrude(lensShape(7.4, 3.6), 0.05, { p: [0, 3.5, 0.18], c: [GAZE.mid, GAZE.core] }); glow.extrude(lensShape(5.2, 1.5), 0.05, { p: [0, 3.5, 0.26], c: [GAZE.core, GAZE.hot] });
  const l = glow.mesh(MAT.toon, false); root.add(l);
  const c = Math.cos(a0), s = Math.sin(a0);
  return { root, x: 30 + c * 15.4, z: 157 + s * 15.4, y, k: 0, set(k) { this.k = k; const e = smooth(clamp01(k)); up.scale.y = down.scale.y = lerp(1, 0.16, e); up.position.y = 3.5 + 2.9 * e; down.position.y = 3.5 - 2.9 * e; l.visible = k > 0.01; } };
}
