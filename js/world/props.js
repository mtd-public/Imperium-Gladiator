// What stands about the pit: spice jars, crates, canisters, standing stones, bones, spears left in the ground, things that
// grow. A body has to walk round most of it. Any blow, blast, roll or beast that comes through it breaks it, the pieces fly
// and stay where they fall, and what is left of it stays in the ground. None of it hides anything: it is there to be broken.
//
// They stand only on the flat floor, in rounds that are a fight, and well clear of where anybody or anything comes up.

import { THREE, gfx, cam, MAT, Geo, everywhere } from '../core/gfx.js';
import { G } from '../state.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { TAU, makeRng, rand, angDiff, clamp01 } from '../core/util.js';
import { ARENA_R as R } from '../config.js';
import { Terrain } from './terrain.js';
import { Scars, CRACKS, PIT } from './scars.js';

const INK = 0.028, MAX = 48, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _w = new THREE.Vector3();
const geo = (dye, fn, gloss = 0) => { const g = new Geo({ dye, ink: INK, gloss, smooth: true }); fn(g); return g.build(); };
const turn = (g, prof, v, dye, sides = 12) => { for (let i = 0; i < prof.length - 1; i++) g.tube(prof[i + 1][1], prof[i][1], prof[i + 1][0] - prof[i][0], sides, { p: [0, (prof[i][0] + prof[i + 1][0]) / 2, 0], v: typeof v === 'function' ? v(i) : v, dye }); };

// ---------------------------------------------------------------- the models: whole, and what is left of it
const JAR = [[0, 0.2], [0.1, 0.27], [0.34, 0.42], [0.56, 0.44], [0.74, 0.33], [0.84, 0.2], [0.93, 0.19], [0.98, 0.25]];
const KINDS = {
  jar: {
    r: 0.42, h: 1, hp: 1, solid: true, bits: ['pot', 9], puff: 'spice', sound: 'crate',
    whole: () => geo('rust', (g) => {
      turn(g, JAR, (i) => [0.3, 0.36, 0.46, 0.5, 0.52, 0.4, 0.5][i], 'crimson');
      g.torus(0.435, 0.035, 5, 14, { p: [0, 0.45, 0], r: [Math.PI / 2, 0, 0], v: 0.72, dye: 'brass' });
      g.torus(0.2, 0.035, 5, 12, { p: [0, 0.86, 0], r: [Math.PI / 2, 0, 0], v: 0.66, dye: 'brass' });
      g.cyl(0.21, 0.24, 0.05, 12, { p: [0, 0.97, 0], v: 0.08, ink: 0 });
      g.sph(0.17, 8, 5, { p: [0, 0.96, 0], s: [1, 0.5, 1], v: 0.62, dye: 'gilt', ink: 0.5 });
      for (const s of [-1, 1]) g.sweep([[s * 0.2, 0.88, 0], [s * 0.36, 0.9, 0], [s * 0.44, 0.76, 0], [s * 0.38, 0.62, 0]], 0.036, { sides: 5, v: 0.4, dye: 'crimson' });
    }, 0.3),
    left: () => geo('crimson', (g) => {
      turn(g, [[0, 0.2], [0.1, 0.27], [0.24, 0.36]], 0.34, 'crimson');
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, h = [0.2, 0.08, 0.26, 0.12, 0.17, 0.05][i]; g.cone(0.13, h, 4, { p: [Math.cos(a) * 0.35, 0.24 + h / 2, Math.sin(a) * 0.35], r: [0, -a, 0], s: [0.4, 1, 1.3], v: 0.44 }); }
      g.sph(0.3, 9, 4, { p: [0.1, 0.06, 0.05], s: [1.9, 0.3, 1.5], v: 0.58, dye: 'gilt', ink: 0.4 });
    }),
  },
  crate: {
    r: 0.56, h: 0.9, hp: 2, solid: true, bits: ['plank', 9], puff: 'dust', sound: 'crate',
    whole: () => geo('wood', (g) => {
      g.box(0.92, 0.8, 0.92, { p: [0, 0.42, 0], v: [0.28, 0.42] });
      for (const y of [0.16, 0.42, 0.68]) for (const s of [-1, 1]) { g.box(0.8, 0.02, 0.03, { p: [0, y, s * 0.465], v: 0.14, ink: 0 }); g.box(0.03, 0.02, 0.8, { p: [s * 0.465, y, 0], v: 0.14, ink: 0 }); }
      for (const a of [-1, 1]) for (const b of [-1, 1]) g.box(0.15, 0.88, 0.15, { p: [a * 0.43, 0.44, b * 0.43], v: 0.5, dye: 'brass' });
      for (const y of [0.05, 0.84]) { for (const s of [-1, 1]) { g.box(0.8, 0.09, 0.1, { p: [0, y, s * 0.45], v: 0.42, dye: 'brass' }); g.box(0.1, 0.09, 0.8, { p: [s * 0.45, y, 0], v: 0.42, dye: 'brass' }); } }
      g.box(0.62, 0.05, 0.62, { p: [0, 0.84, 0], v: 0.36 });
      g.cyl(0.13, 0.13, 0.06, 10, { p: [0, 0.44, 0.48], r: [Math.PI / 2, 0, 0], v: 0.7, dye: 'brass' });
    }),
    left: () => geo('wood', (g) => {
      for (const [x, z, a, l] of [[-0.3, 0.1, 0.3, 0.7], [0.2, 0.25, 1.4, 0.8], [0.1, -0.3, -0.4, 0.6], [-0.1, -0.05, 2.2, 0.55]]) g.box(l, 0.05, 0.16, { p: [x, 0.05 + Math.abs(x) * 0.1, z], r: [0, a, 0.08], v: 0.36 });
      for (const [a, b] of [[-1, 1], [1, -1]]) g.box(0.14, 0.4, 0.14, { p: [a * 0.42, 0.18, b * 0.42], r: [0.16 * b, 0, -0.2 * a], v: 0.46, dye: 'brass' });
    }),
  },
  canister: {
    r: 0.38, h: 1.3, hp: 2, solid: true, bits: ['metal', 7], puff: 'white', steam: true, sound: 'clang',
    whole: () => geo('verdigris', (g) => {
      g.cyl(0.36, 0.42, 0.16, 12, { p: [0, 0.08, 0], v: 0.24 });
      for (let i = 0; i < 6; i++) g.torus(0.29, 0.075, 6, 14, { p: [0, 0.24 + i * 0.145, 0], r: [Math.PI / 2, 0, 0], v: 0.36 + (i % 2) * 0.1 });
      g.cyl(0.26, 0.26, 0.9, 10, { p: [0, 0.62, 0], v: 0.14, ink: 0 });
      g.sph(0.3, 10, 6, { p: [0, 1.06, 0], s: [1, 0.72, 1], v: 0.48 });
      g.cyl(0.1, 0.13, 0.18, 8, { p: [0, 1.3, 0], v: 0.62, dye: 'brass' });
      g.cyl(0.055, 0.055, 0.4, 6, { p: [0, 1.36, 0], r: [0, 0, Math.PI / 2], v: 0.7, dye: 'brass' });
      g.sweep([[0.28, 1.0, 0.1], [0.5, 0.92, 0.16], [0.52, 0.5, 0.18], [0.36, 0.2, 0.12]], 0.05, { sides: 6, v: 0.2, dye: 'iron' });
      g.sph(0.07, 6, 5, { p: [0, 0.62, 0.36], c: 0x9af0dc, ink: 0.6 });
    }, 0.5),
    left: () => geo('verdigris', (g) => {
      g.cyl(0.36, 0.42, 0.16, 12, { p: [0, 0.08, 0], v: 0.24 });
      g.torus(0.29, 0.075, 6, 14, { p: [0, 0.22, 0], r: [Math.PI / 2, 0, 0], v: 0.36 });
      for (let i = 0; i < 5; i++) { const a = i * 1.3, h = [0.34, 0.2, 0.42, 0.16, 0.26][i]; g.cone(0.13, h, 3, { p: [Math.cos(a) * 0.28, 0.26 + h / 2, Math.sin(a) * 0.28], r: [0, -a, -0.5], s: [0.35, 1, 1], v: 0.42 }); }
    }, 0.5),
  },
  stele: {
    r: 0.5, h: 1.7, hp: 5, solid: true, cover: true, bits: ['rock', 12], puff: 'chalk', sound: 'crumble',
    whole: () => geo('stone', (g) => {              // a great ring of stone set upright in a socket, an eye let into its crown
      g.box(1.0, 0.24, 0.8, { p: [0, 0.1, 0], v: 0.32 }); g.box(0.74, 0.2, 0.6, { p: [0, 0.3, 0], v: 0.42 });
      const pts = []; for (let i = 0; i <= 18; i++) { const a = -Math.PI / 2 + (i / 18) * TAU; pts.push([Math.cos(a) * 0.52, 0.98 + Math.sin(a) * 0.6, 0]); }
      g.sweep(pts, 0.2, { sides: 8, flat: [0.95, 1.1], sq: 0.45, up: [0, 0, 1], v: (t) => 0.4 + 0.18 * Math.sin(t * Math.PI), sm: false, capA: false, capB: false });
      for (const s of [-1, 1]) { g.cyl(0.13, 0.13, 0.05, 10, { p: [0, 1.58, s * 0.21], r: [Math.PI / 2, 0, 0], v: 0.66, dye: 'brass', ink: 0.6 }); g.sph(0.07, 6, 5, { p: [0, 1.58, s * 0.24], s: [1, 1, 0.5], v: 0.6, dye: 'gaze', ink: 0.4 }); for (const q of [-1, 1]) for (let k = 0; k < 3; k++) { const a = Math.PI / 2 + q * (0.62 + k * 0.42); g.box(0.24, 0.045, 0.03, { p: [Math.cos(a) * 0.52, 0.98 + Math.sin(a) * 0.6, s * 0.2], r: [0, 0, a], v: 0.14, ink: 0 }); } }
      g.sph(0.22, 7, 5, { p: [0.4, 0.12, 0.34], s: [1.2, 0.6, 1], v: 0.5, dye: 'boon', ink: 0.7 });
    }),
    left: () => geo('stone', (g) => {
      g.box(1.0, 0.24, 0.8, { p: [0, 0.1, 0], v: 0.32 }); g.box(0.74, 0.2, 0.6, { p: [0, 0.3, 0], v: 0.42 });
      for (const [q, n] of [[1, 5], [-1, 3]]) { const pts = []; for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + q * (i / 18) * TAU; pts.push([Math.cos(a) * 0.52, 0.98 + Math.sin(a) * 0.6, 0]); } g.sweep(pts, 0.2, { sides: 8, flat: [0.95, 1.1], sq: 0.45, up: [0, 0, 1], v: 0.44, sm: false, capB: true }); }
    }),
  },
  plant: {
    r: 0.46, h: 0.8, hp: 1, solid: false, sway: true, bits: ['leaf', 9], puff: 'coral', sound: 'pop',
    whole: () => geo('maw', (g) => {
      for (let i = 0; i < 9; i++) { const a = i * 2.4, k = 0.6 + 0.4 * ((i * 5) % 7) / 7, l = 0.75 * k, c = Math.cos(a), s = Math.sin(a), w = 0.42 * (1.2 - k * 0.5); g.sweep([[c * 0.05, 0, s * 0.05], [c * w * 0.7, l * 0.5, s * w * 0.7], [c * w, l, s * w]], (t) => 0.1 * (1 - t * 0.55), { sides: 6, v: (t) => 0.3 + t * 0.4, dye: i % 3 ? 'boon' : 'maw' }); g.sph(0.1 + k * 0.05, 7, 5, { p: [c * w, l, s * w], v: 0.7, dye: i % 2 ? 'maw' : 'crimson' }); }
      g.sph(0.2, 8, 5, { p: [0, 0.1, 0], v: 0.34, dye: 'boon' });
    }, 0.3),
    left: () => geo('boon', (g) => { g.sph(0.2, 8, 5, { p: [0, 0.06, 0], s: [1.3, 0.6, 1.3], v: 0.4 }); for (let i = 0; i < 5; i++) { const a = i * 1.26; g.cyl(0.05, 0.08, 0.16, 5, { p: [Math.cos(a) * 0.16, 0.16, Math.sin(a) * 0.16], v: 0.6 }); } }),
  },
  bones: {
    r: 0.62, h: 0.9, hp: 2, solid: true, bits: ['bone', 10], puff: 'chalk', sound: 'crate',
    whole: () => geo('bone', (g) => {              // the skull of something long dead, jaw in the sand, with ribs behind it
      g.sph(0.4, 10, 7, { p: [0, 0.4, 0], s: [0.95, 0.86, 1.1], v: 0.72 });
      g.box(0.4, 0.26, 0.56, { p: [0, 0.24, 0.5], v: 0.7 }); g.box(0.3, 0.12, 0.3, { p: [0, 0.32, 0.8], v: 0.76 });
      for (const s of [-1, 1]) { g.sph(0.13, 7, 5, { p: [s * 0.2, 0.44, 0.34], s: [1, 1, 0.8], v: 0.06, ink: 0.6 }); g.sweep([[s * 0.3, 0.6, -0.05], [s * 0.6, 0.72, -0.1], [s * 0.78, 0.56, 0.12], [s * 0.76, 0.34, 0.34]], (t) => 0.1 * (1 - t * 0.8), { sides: 6, v: 0.62 }); for (let k = 0; k < 3; k++) g.cone(0.045, 0.18, 4, { p: [s * 0.16, 0.08, 0.5 + k * 0.13], r: [Math.PI, 0, 0], v: 0.84, ink: 0.7 }); }
      for (let k = 0; k < 3; k++) g.sweep([[-0.42 + k * 0.05, 0, -0.5 - k * 0.3], [-0.4 + k * 0.05, 0.5 - k * 0.1, -0.5 - k * 0.3], [0, 0.72 - k * 0.12, -0.52 - k * 0.3], [0.4 - k * 0.05, 0.5 - k * 0.1, -0.5 - k * 0.3], [0.42 - k * 0.05, 0, -0.5 - k * 0.3]], 0.05, { sides: 5, v: 0.66 });
    }),
    left: () => geo('bone', (g) => { g.sph(0.36, 9, 6, { p: [0.05, 0.1, 0.1], s: [1, 0.6, 1], v: 0.62 }); for (let k = 0; k < 3; k++) g.cyl(0.045, 0.05, 0.26, 5, { p: [-0.4 + k * 0.07, 0.1, -0.5 - k * 0.3], r: [0.2, 0, 0.3], v: 0.64 }); }),
  },
  spears: {
    r: 0.3, h: 1.9, hp: 1, solid: false, sway: true, bits: ['plank', 5], puff: 'dust', sound: 'pop',
    whole: () => geo('wood', (g) => {
      for (const [x, z, a, b, h] of [[0, 0, 0.1, 0.12, 1.9], [0.26, 0.12, -0.3, 0.1, 1.5], [-0.16, 0.24, 0.24, -0.26, 1.2]]) g.at([x, 0, z], [a, 0, b], (g) => { g.cyl(0.032, 0.036, h, 5, { p: [0, h / 2, 0], v: 0.4 }); g.cyl(0.055, 0.055, 0.08, 6, { p: [0, h * 0.74, 0], v: 0.6, dye: 'brass' }); });
      g.sweep([[0.02, 1.62, 0.02], [0.3, 1.5, 0.14], [0.5, 1.2, 0.18], [0.62, 0.86, 0.12]], (t) => 0.2 * (1 - t * 0.45), { sides: 5, flat: [0.12, 1], v: (t) => 0.5 - t * 0.12, dye: 'crimson' });
      g.at([-0.36, 0.3, 0.16], [0.5, 0.5, 0.2], (g) => { g.cyl(0.44, 0.44, 0.06, 14, { r: [Math.PI / 2, 0, 0], v: 0.34, dye: 'iron' }); g.torus(0.42, 0.05, 5, 16, { v: 0.56, dye: 'brass' }); g.sph(0.14, 8, 5, { p: [0, 0, 0.04], s: [1, 1, 0.6], v: 0.64, dye: 'brass' }); });
    }),
    left: () => geo('wood', (g) => { for (const [x, z, a, b, h] of [[0, 0, 0.1, 0.12, 0.5], [0.26, 0.12, -0.3, 0.1, 0.34], [-0.16, 0.24, 0.24, -0.26, 0.26]]) g.at([x, 0, z], [a, 0, b], (g) => { g.cyl(0.032, 0.036, h, 5, { p: [0, h / 2, 0], v: 0.4 }); g.cone(0.04, 0.12, 3, { p: [0, h + 0.04, 0], v: 0.74 }); }); }),
  },
};
// the pieces that fly: each a small thing with a shape of its own
const BITS = {
  pot: () => geo('crimson', (g) => { g.box(0.24, 0.05, 0.18, { v: 0.46, r: [0, 0, 0.1] }); g.box(0.12, 0.05, 0.1, { p: [0.14, 0.02, 0.04], r: [0, 0.6, 0.24], v: 0.52 }); }),
  plank: () => geo('wood', (g) => { g.box(0.5, 0.05, 0.12, { v: 0.4 }); g.cone(0.06, 0.16, 3, { p: [0.31, 0, 0], r: [0, 0, -Math.PI / 2], s: [1, 1, 0.8], v: 0.62 }); }),
  metal: () => geo('verdigris', (g) => { g.box(0.3, 0.05, 0.2, { v: 0.42 }); g.torus(0.13, 0.04, 5, 8, { p: [0, 0.05, 0], v: 0.5 }, Math.PI); }, 0.5),
  rock: () => geo('stone', (g) => g.add(new THREE.IcosahedronGeometry(0.17, 0), { s: [1.2, 0.8, 1], v: [0.34, 0.6], sm: false })),
  glass: () => geo('resin', (g) => { g.sph(0.2, 6, 4, { s: [1.1, 0.3, 0.75], v: 0.14, sm: true }); g.box(0.26, 0.03, 0.04, { p: [0, 0.05, 0.1], v: 0.6 }); }, 0.9),
  basalt: () => geo('basalt', (g) => g.add(new THREE.IcosahedronGeometry(0.15, 0), { s: [1.3, 0.7, 1], v: [0.4, 0.66], sm: false })),
  leaf: () => geo('boon', (g) => { g.sph(0.11, 6, 4, { s: [1.5, 0.5, 0.9], v: 0.6 }); g.sph(0.09, 6, 4, { p: [0.14, 0.02, 0], v: 0.68, dye: 'maw' }); }),
  bone: () => geo('bone', (g) => { g.cyl(0.035, 0.04, 0.3, 5, { r: [0, 0, Math.PI / 2], v: 0.7 }); for (const s of [-1, 1]) for (const k of [-1, 1]) g.sph(0.05, 5, 4, { p: [s * 0.16, 0, k * 0.035], v: 0.76 }); }),
};

function many(geometry, n, shadow) {
  const m = new THREE.InstancedMesh(geometry, MAT.toon, n);
  m.frustumCulled = false; m.count = 0; m.castShadow = shadow; m.receiveShadow = true;
  gfx.scene.add(everywhere(m));
  return m;
}

// ---------------------------------------------------------------- pieces in flight, and where they come to lie
const PER = 60;
export const Shards = {
  sets: null, live: [],
  init() { this.sets = {}; for (const k in BITS) this.sets[k] = { mesh: many(BITS[k](), PER, false), next: 0, dirty: false }; },
  // n pieces of a kind thrown up from (x, y, z), along `ang` if it is given. They start somewhere between there and the ground (or y0)
  throw(kind, x, y, z, n, o = {}) {
    const S = this.sets[kind]; if (!S) return;
    const gy = o.y0 ?? Terrain.heightAt(x, z), foot = gy < y - 6 ? y - 1 : Math.min(y, gy);
    n = Math.max(1, Math.round(n * (gfx.quality === 'low' ? 0.5 : gfx.quality === 'medium' ? 0.75 : 1)));
    for (let i = 0; i < n; i++) {
      const id = S.next; S.next = (S.next + 1) % PER;
      const old = this.live.findIndex((q) => q.S === S && q.id === id); if (old >= 0) this.live.splice(old, 1);
      const a = o.ang === undefined ? rand(0, TAU) : o.ang + rand(-1, 1) * (o.spread ?? 0.9), v = (o.speed ?? 4) * rand(0.35, 1.15);
      this.live.push({ S, id, x: x + rand(-0.15, 0.15), y: foot + (y - foot) * rand(0.5, 1.1), z: z + rand(-0.15, 0.15), vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: rand(2.5, 6.5) * (o.up ?? 1), rx: rand(0, TAU), ry: rand(0, TAU), rz: rand(0, TAU), wx: rand(-14, 14), wz: rand(-14, 14), s: rand(0.7, 1.25) * (o.size ?? 1), t: rand(12, 20), rest: false });
      S.mesh.count = Math.max(S.mesh.count, id + 1);
    }
  },
  update(dt) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const q = this.live[i];
      if (q.rest) { q.t -= dt; if (q.t > 0.6) continue; }
      if (!q.rest) {
        q.vy -= 22 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.rx += q.wx * dt; q.rz += q.wz * dt;
        const gy = Terrain.heightAt(q.x, q.z), d = Math.hypot(q.x, q.z);
        if (d > R - 0.2 && !Terrain.hall) { const c = q.x / d, s = q.z / d, o = q.vx * c + q.vz * s; if (o > 0) { q.vx -= 1.5 * o * c; q.vz -= 1.5 * o * s; } q.x = c * (R - 0.2); q.z = s * (R - 0.2); }
        if (q.y < gy + 0.05 && q.vy < 0) {
          q.y = gy + 0.05;
          if (gy < -3) q.t = 0;
          if (q.vy > -2.2) { q.rest = true; q.rx = Math.round(q.rx / Math.PI) * Math.PI + rand(-0.12, 0.12); q.rz = Math.round(q.rz / Math.PI) * Math.PI + rand(-0.12, 0.12); }
          else { q.vy *= -0.38; q.vx *= 0.55; q.vz *= 0.55; q.wx *= 0.5; q.wz *= 0.5; }
        }
        if (q.y < (Terrain.deep ? gy : -6)) q.t = 0;
      }
      const s = q.s * clamp01(q.t / 0.6);
      _m.compose(_p.set(q.x, q.y, q.z), _q.setFromEuler(_e.set(q.rx, q.ry, q.rz)), _s.setScalar(Math.max(0.0001, s)));
      q.S.mesh.setMatrixAt(q.id, _m); q.S.dirty = true;
      if (q.t <= 0) this.live.splice(i, 1);
    }
    for (const k in this.sets) { const S = this.sets[k]; if (S.dirty) { S.mesh.instanceMatrix.needsUpdate = true; S.dirty = false; } }
  },
  clear() { this.live.length = 0; if (this.sets) for (const k in this.sets) { this.sets[k].mesh.count = 0; this.sets[k].next = 0; } },
};

// ---------------------------------------------------------------- the props
// groups that look as if somebody put them there: [kind, dx, dz, size]
const GROUPS = [
  [['jar', 0, 0, 1.15], ['jar', 0.95, 0.25, 0.85], ['jar', 0.3, -0.95, 0.7], ['crate', -1.15, -0.35, 1]],
  [['crate', 0, 0, 1.1], ['crate', 1.15, 0.2, 0.8], ['jar', -0.2, 1.05, 0.9]],
  [['canister', 0, 0, 1.15], ['canister', 0.9, 0.35, 0.9], ['canister', 0.2, -0.95, 1], ['jar', -1.0, 0.1, 0.8]],
  [['stele', 0, 0, 1.1], ['plant', 0.95, 0.5, 1], ['plant', -0.8, 0.7, 0.75]],
  [['stele', 0, 0, 0.9], ['stele', 1.5, 0.3, 1.15], ['jar', 0.75, 1.0, 0.8]],
  [['bones', 0, 0, 1.2], ['spears', 1.3, 0.3, 1], ['plant', -1.0, 0.5, 0.8]],
  [['spears', 0, 0, 1.1], ['spears', 0.9, -0.5, 0.9], ['crate', -0.9, 0.3, 0.9]],
  [['plant', 0, 0, 1.2], ['plant', 0.8, 0.4, 0.9], ['plant', -0.3, 0.9, 0.7], ['bones', -1.4, -0.4, 0.9]],
];
const LONE = ['plant', 'jar', 'spears', 'bones', 'plant', 'stele'];

export const Props = {
  list: [], sets: null,
  init() {
    this.sets = {};
    for (const k in KINDS) this.sets[k] = { whole: many(KINDS[k].whole(), MAX, true), left: many(KINDS[k].left(), MAX, false), n: 0, dirty: false };
    Shards.init(); gfx.before.push(() => this.pack());
  },
  clear() {
    this.list.length = 0; Shards.clear();
    if (this.sets) for (const k in this.sets) { const S = this.sets[k]; S.n = S.whole.count = S.left.count = 0; S.dirty = false; }
  },
  // dress the pit for a fight. `keep`: places to leave clear [x, z, r]
  dress(seed, keep, where = 'all') {
    this.clear();
    if (Terrain.blocks.length || Terrain.mode !== 'solid') return;
    const rng = makeRng(seed), A = G.arena, clear = [...keep];
    for (const p of A.pyres) clear.push([p.x, p.z, 2.1]);
    for (const h of A.hatches) clear.push([h.x, h.z, 2.3]);
    for (const g of A.gates) for (const k of [16.8, 13.5]) clear.push([g.c * k, g.s * k, 3.4]);
    const free = (x, z, r) => Math.hypot(x, z) + r < R - 0.9 && clear.every(([a, b, c]) => Math.hypot(x - a, z - b) > c + r);
    let groups = 0;
    const deck = rng.shuffle([...GROUPS, ...GROUPS]);
    for (let i = 0; i < 160 && groups < 7; i++) {
      const a = rng() * TAU, d = rng.range(13.4, 17.6), x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (!free(x, z, 1.5)) continue;
      const yaw = rng() * TAU, c = Math.cos(yaw), s = Math.sin(yaw);
      for (const [kind, dx, dz, q] of deck[groups]) { const X = x + dx * c - dz * s, Z = z + dx * s + dz * c; if (free(X, Z, 0.4)) this.add(kind, X, Z, q * rng.range(0.92, 1.1), rng() * TAU); }
      clear.push([x, z, 3.2]); groups++;
    }
    for (let i = 0, n = 0; i < 60 && n < (where === 'all' ? 5 : 0); i++) {
      const a = rng() * TAU, d = rng.range(8.5, 13), x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (!free(x, z, 1)) continue;
      this.add(LONE[rng.int(0, LONE.length - 1)], x, z, rng.range(0.85, 1.1), rng() * TAU); clear.push([x, z, 3]); n++;
    }
  },
  add(kind, x, z, size = 1, yaw = 0) {
    const S = this.sets[kind], K = KINDS[kind]; if (S.n >= MAX) return null;
    const p = { kind, K, S, id: S.n++, x, y: 0, z, r: K.r * size, h: K.h * size, size, yaw, hp: K.hp, alive: true, shake: 0, lean: 0, leanA: 0, press: 0, M: new THREE.Matrix4(), seen: false };
    this.list.push(p); this.place(p);
    return p;
  },
  place(p) {
    const y = p.y = Terrain.heightAt(p.x, p.z), sh = p.shake > 0 ? Math.sin(p.shake * 90) * p.shake * 0.35 : 0;
    _q.setFromAxisAngle(_w.set(Math.sin(p.leanA), 0, -Math.cos(p.leanA)), -(p.lean + sh)); _q2.setFromAxisAngle(_w.set(0, 1, 0), p.yaw);
    p.M.compose(_p.set(p.x, y, p.z), p.alive ? _q.multiply(_q2) : _q2, _s.setScalar(p.size)); p.S.dirty = true;
  },
  // Before every picture: only what is in it is drawn. In the pit that is all of it; the Gyre is ten times as wide as what one sees of it.
  pack() {
    if (!this.list.length) return;
    const deep = !!Terrain.deep, c = gfx.camera, E = _m.elements; let X = 0, Y = 0;
    if (deep) { c.updateMatrixWorld(); _m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); X = 1 + 11 / cam.viewW; Y = 1 + 11 / cam.viewH; }            // (and somewhat more, for what throws its shadow in)
    for (const p of this.list) {
      let on = true;
      if (deep) { const w = E[3] * p.x + E[7] * p.y + E[11] * p.z + E[15]; on = w > 0 && Math.abs(E[0] * p.x + E[4] * p.y + E[8] * p.z + E[12]) < w * X && Math.abs(E[1] * p.x + E[5] * p.y + E[9] * p.z + E[13]) < w * Y; }
      if (on !== p.seen) { p.seen = on; p.S.dirty = true; }
    }
    for (const k in this.sets) { const S = this.sets[k]; if (S.dirty) S.whole.count = S.left.count = 0; }
    for (const p of this.list) { const S = p.S; if (S.dirty && p.seen) { const m = p.alive ? S.whole : S.left; m.setMatrixAt(m.count++, p.M); } }
    for (const k in this.sets) { const S = this.sets[k]; if (S.dirty) { S.whole.instanceMatrix.needsUpdate = S.left.instanceMatrix.needsUpdate = true; S.dirty = false; } }
  },
  // A blow on it. ang: the way it was struck
  hit(p, power, ang, o = {}) {
    if (!p.alive) return;
    p.hp -= power;
    if (p.hp > 0) {
      p.shake = 0.28; p.lean = 0.1; p.leanA = ang;
      const y = p.y + p.h * 0.6;
      if (p.K.cover) { FX.burst(p.x - Math.cos(ang) * p.r, y, p.z - Math.sin(ang) * p.r, { n: 5, speed: 5, up: 4, size: 0.1, life: 0.4, grav: 18, grey: 0.7 }); Shards.throw('rock', p.x, y, p.z, 2, { ang: ang + Math.PI, speed: 3, size: 0.6 }); Audio.play('clang'); }
      else Audio.play('thunk');
      return;
    }
    this.smash(p, ang, o.force ?? 1);
  },
  smash(p, ang, force = 1) {
    p.alive = false; this.place(p);
    const K = p.K, [bit, n] = K.bits, y = p.y + p.h * 0.5;
    Shards.throw(bit, p.x, y, p.z, n * (0.6 + p.size * 0.4), { ang, speed: 5.4 * force, spread: ang === undefined ? 3.2 : 1.15 });
    FX.star(p.x, y, p.z, 0.55 * p.size, 'white', { dur: 0.09, points: 8 });
    FX.powder(p.x, y, p.z, p.r * 1.5, K.puff, ang, p.y);
    FX.dust(p.x, p.z, 7, p.y + 0.1, 3.4);
    if (K.steam) for (let i = 0; i < 5; i++) FX.smoke(p.x, y + i * 0.2, p.z, rand(0.25, 0.4), rand(0.6, 1), { pal: 'white', vy: 3 + i * 0.5, h: 1 });
    if (K.cover) { Scars.add(CRACKS, p.x, p.z, rand(0, TAU), 1.9, 1.9, 1); FX.shake(0.18); } else Scars.add(PIT, p.x, p.z, 0, p.r * 1.5, p.r * 1.5, 0.6);
    Audio.play(K.sound);
  },
  // everything within an arc (or, with no arc, a circle) of a blow
  strike(x, z, r, power, o = {}) {
    let n = 0;
    for (const p of this.list) {
      if (!p.alive || (o.y !== undefined && Math.abs(o.y - p.y) > 2)) continue;
      const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz);
      if (d - p.r > r || (o.arc !== undefined && d > p.r + 0.4 && Math.abs(angDiff(o.facing, Math.atan2(dz, dx))) > o.arc / 2 + Math.atan2(p.r, d) * 0.7)) continue;
      this.hit(p, power, d > 0.05 ? Math.atan2(dz, dx) : o.facing, o); n++;
    }
    return n;
  },
  // Something thrown or fired is at (x, y, z): what it meets. True: it is stopped (only standing stones do that).
  shot(q, x, y, z) {
    for (const p of this.list) {
      if (!p.alive || y > p.h + 0.15 || Math.hypot(p.x - x, p.z - z) > p.r + 0.1 || (q.struck && q.struck === p)) continue;
      q.struck = p; this.hit(p, p.K.cover ? 1 : 9, Math.atan2(q.vz, q.vx));
      if (p.K.cover) return true;
    }
    return false;
  },
  // Where a body moving to (nx, nz) comes up against them. Big bodies, and anyone rolling or charging, go straight through.
  stop(e, nx, nz, out) {
    if (!this.list.length) return false;
    const heavy = e.r > 0.85 || e.rolling || e.charging || e.leaping, v = Math.atan2(nz - e.z, nx - e.x); let hit = false;
    for (const p of this.list) {
      if (!p.alive || Math.abs(e.y - p.y) > 1.1) continue;
      const dx = nx - p.x, dz = nz - p.z, d = Math.hypot(dx, dz), min = p.r * 0.86 + Math.min(e.r, 0.45);
      if (d > (heavy ? p.r + e.r * 0.8 : min)) continue;
      if (heavy) { if (!e.rolling || !p.K.cover) { this.hit(p, 9, v, { force: 1.2 }); continue; } }
      if (!p.K.solid) { if (p.lean < 0.12) { p.lean = 0.34; p.leanA = v; } continue; }
      if (e !== G.player && ++p.press > 26) { this.hit(p, 9, v); continue; }                 // nobody walks on the spot for long
      const k = d > 0.001 ? min / d : 1; nx = p.x + (d > 0.001 ? dx * k : min); nz = p.z + dz * k; hit = true;
    }
    out.x = nx; out.z = nz;
    return hit;
  },
  update(dt) {
    for (const p of this.list) {
      if (!p.alive || (p.shake <= 0 && p.lean < 0.002)) continue;
      p.shake -= dt; p.lean *= Math.exp(-dt * 7); if (p.shake <= 0) p.shake = 0;
      this.place(p);
    }
    Shards.update(dt);
  },
};
const _q2 = new THREE.Quaternion();
