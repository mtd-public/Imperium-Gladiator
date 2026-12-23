// The final round: either the Devourer (a colossal segmented worm that swims
// through the sand) or the Imperator's Hand (a brute champion with a maul).

import { THREE, gfx, glowSprite, disposeTree } from '../core/gfx.js';
import { G } from '../state.js';
import { ARENA_R as R, FAR_ANG, ACCENT, RAMP } from '../config.js';
import { bakeModel, instance } from '../actors/rig.js';
import { damp, angDiff, rand, clamp, chance, lerp, smooth, TAU } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { Crowd } from '../world/crowd.js';
import { TYPES, spawnEnemy, stalk } from './enemy.js';
import { hurtPlayerArc, hurtPlayerCircle } from './combat.js';
import { spawnProjectile } from './items.js';
import { shockwave } from './hazards.js';
import { buildHumanoid, animHumanoid, meleeAttack } from './gladiators.js';

const PI = Math.PI;
const target = () => G.player.mount || G.player;

// ================================================================ THE DEVOURER
// The head leads; every body segment follows the exact path the head took
// (a trail of points), so it can arc out of the ground and dive back in.
// Segments are hit through invisible proxy enemies that pass damage to the head.
const W_S = 1.2;                      // overall size
const W_N = 15, W_SP = 1.2 * W_S, TP = 0.25, W_REST = 1.15 * W_S, W_DEEP = -5.4, W_GRAV = 22, W_LIE = 1.0 * W_S, W_CROWN = 1.42;      // lying beaten: height of the head, and of the skull above its middle
const W_PET = 6;                      // petals of the maw
const segR = (i) => lerp(1.2, 0.62, Math.pow(i / (W_N - 1), 1.6)) * W_S;
const segZ = (i) => -(i + 1) * W_SP;
let WM = null;
// A leviathan of the void: a hide as black as space and flecked with stars, arched with bone, rowing
// itself along on bristling fins. The head is a closed bud of bone in a ruff of thorns; it blooms into
// a six-petalled maw around a throat lit by its own acid. The caged lantern on its tail is its weak spot.
function wormModel() {
  if (WM) return WM;
  const table = [['head', null, 0, 0, 0], ['ruff', 'head', 0, 0, -0.35]];
  for (let k = 0; k < W_PET; k++) { const a = (k / W_PET) * TAU + PI / 2; table.push(['pet' + k, 'head', Math.cos(a) * 1.3, Math.sin(a) * 1.3, 0.75]); }
  for (let i = 0; i < W_N; i++) table.push(['seg' + i, null, 0, 0, segZ(i)]);
  for (let i = 1; i < W_N - 1; i++) for (const s of [-1, 1]) table.push([(s > 0 ? 'finL' : 'finR') + i, 'seg' + i, s * segR(i) * 0.86, -segR(i) * 0.42, segZ(i)]);
  const VOID = 0.12, BONE = 0.88, acid = ACCENT.acid;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;      // the same stars every time
  WM = bakeModel(table, 0.045, (g, I, B) => {
    // ---- one unbroken hide from the neck to the tail ----
    const keys = [[0.45, 1.42], [0, 1.5]], own = [];
    for (let i = 0; i < W_N; i++) {
      const r = segR(i), z = segZ(i);
      keys.push([z + W_SP * 0.5, r * 0.8], [z + W_SP * 0.18, r], [z - W_SP * 0.2, r * 0.98]);
      own.push(z);
    }
    keys.push([segZ(W_N - 1) - 0.95, 0.4]);
    const at = (p) => {                      // skin weights: glide from one segment's bone to the next
      const f = -p[2] / W_SP - 1, i = Math.floor(f), u = smooth(f - i);
      const bone = (k) => (k < 0 ? I.head : I['seg' + Math.min(W_N - 1, k)]);
      return i >= W_N - 1 ? bone(W_N - 1) : [bone(i), bone(i + 1), u];
    };
    g.loft(keys.map(([z, r]) => [0, 0, z, r]), { n: 78, sides: 14, v: VOID, capB: true, up: [0, 1, 0], bones: at });
    for (let i = 0; i < W_N; i++) {
      const r = segR(i), S = I['seg' + i];
      g.on(S, B['seg' + i], () => {
        // bone arches: a broad vertebra over the back whose ribs run to points down the flanks
        const arch = (z, rr, w, th, span, v) => {
          const pts = []; for (let j = -8; j <= 8; j++) { const a = (j / 8) * span; pts.push([Math.sin(a) * rr, Math.cos(a) * rr, z - 0.16 * Math.abs(Math.sin(a))]); }
          g.sweep(pts, (t) => { const q = 1 - Math.abs(t * 2 - 1); return 0.02 + w * Math.pow(q, 0.6); }, { sides: 6, flat: [th, 1], v, dye: 'bone', up: [0, -1, 0], ink: 0.8 });
        };
        arch(0.02, r * 1.02, 0.2 * r, 0.62, 2.05, i % 2 ? BONE - 0.1 : BONE);
        arch(-0.42 * r, r * 0.95, 0.07 * r, 1, 1.75, 0.36);
        // belly plates, overlapping like the soles of armoured boots: what you see when it rears up
        for (const [z, w, v] of [[0.3, 0.86, 0.34], [-0.34, 0.8, 0.26]]) {
          const pts = []; for (let j = -5; j <= 5; j++) { const q = PI + (j / 5) * w; pts.push([Math.sin(q) * r * 0.99, Math.cos(q) * r * 0.99, z * r + 0.14 * r * Math.cos((j / 5) * 1.5)]); }
          g.sweep(pts, (t) => { const q = 1 - Math.abs(t * 2 - 1); return 0.02 + 0.24 * r * Math.pow(q, 0.45); }, { sides: 6, flat: [0.3, 1], v, dye: 'worm', up: [0, 1, 0], ink: 0.7 });
        }
        // dorsal thorns, tall behind the head and dwindling
        const h = (i % 2 ? 0.7 : 1.25) * r * lerp(1.15, 0.6, i / W_N);
        g.sweep([[0, r * 0.98, 0.12], [0, r + h * 0.5, 0.02], [0, r + h * 0.9, -0.3 * r], [0, r + h, -0.75 * r]], (t) => 0.17 * r * (1 - t) + 0.008, { sides: 5, flat: [1, 0.7], v: [BONE, 0.3], dye: 'bone', sm: false });
        for (const s of [-1, 1]) {
          // spiracles: acid-lit slits along the flanks
          if (i < W_N - 1) {
            const c = [s * Math.sin(1.42) * r * 0.99, Math.cos(1.42) * r * 0.99, 0.46 * r];
            g.sph(0.17 * r, 7, 5, { p: c, s: [0.45, 1, 0.62], v: 0.02, ink: 0.6 });
            g.sph(0.11 * r, 6, 5, { p: [c[0] * 1.045, c[1], c[2]], s: [0.4, 1.1, 0.55], c: acid.core, ink: 0 });
          }
          // stars in the hide
          for (let k = 0; k < 5; k++) { const a = s * (0.25 + rnd() * 1.5), z = (rnd() - 0.5) * W_SP * 0.8, q = 0.018 + rnd() * rnd() * 0.05; g.octa(q, { p: [Math.sin(a) * r * 1.005, Math.cos(a) * r * 1.005, z], v: 2.4, dye: k % 3 ? 'chill' : 'window', ink: 0, sm: false }); }
        }
      });
      // bristle fins: they row in a wave down the body
      if (i > 0 && i < W_N - 1) for (const s of [-1, 1]) {
        const n = (s > 0 ? 'finL' : 'finR') + i;
        g.on(I[n], B[n], () => {
          g.sweep([[0, 0, 0], [s * 0.45 * r, 0.1 * r, -0.05], [s * 0.85 * r, -0.12 * r, -0.2 * r], [s * 1.1 * r, -0.5 * r, -0.36 * r]], (t) => 0.2 * r * (1 - t) + 0.01, { sides: 5, flat: [0.5, 1.2], v: [0.12, 0.6], dye: 'maw', sm: false });
          for (let k = 0; k < 2; k++) g.sweep([[s * 0.2 * r, 0.02, 0.06 - k * 0.16], [s * 0.75 * r, 0.2 * r, 0.14 - k * 0.3], [s * 1.05 * r, 0.06 * r, 0.1 - k * 0.42]], (t) => 0.05 * r * (1 - t) + 0.004, { sides: 4, v: [0.3, 0.92], dye: 'bone', ink: 0.6 });
        });
      }
    }
    // ---- the tail: a lantern of acid in a cage of ribs, and the sting beyond it ----
    g.on(I['seg' + (W_N - 1)], B['seg' + (W_N - 1)], () => {
      g.sph(0.62, 10, 8, { p: [0, 0.06, -1.55], c: [acid.core, acid.hot], ink: 0 });
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * TAU + 0.26, c = Math.cos(a), q = Math.sin(a);
        g.sweep([[c * 0.36, q * 0.36, -0.75], [c * 0.72, q * 0.72 + 0.03, -1.2], [c * 0.74, q * 0.74 + 0.06, -1.75], [c * 0.36, q * 0.36 + 0.08, -2.25], [c * 0.05, q * 0.05 + 0.1, -2.5]], (t) => 0.075 * (1 - 0.4 * t), { sides: 5, v: [0.4, BONE], dye: 'bone' });
      }
      g.sweep([[0, 0.1, -2.35], [0, 0.22, -2.9], [0, 0.62, -3.35], [0, 1.2, -3.5]], (t) => 0.16 * (1 - t) + 0.008, { sides: 6, v: [0.5, 0.98], dye: 'bone' });
      for (const s of [-1, 1]) g.sweep([[s * 0.1, 0.1, -2.4], [s * 0.45, 0.14, -2.75], [s * 0.7, 0.36, -2.95]], (t) => 0.09 * (1 - t) + 0.006, { sides: 5, v: [0.5, 0.95], dye: 'bone' });
    });
    // ---- the head: gullet, teeth, petals, ruff ----
    g.on(I.head, null, () => {
      g.torus(1.36, 0.16, 6, 18, { p: [0, 0, 0.72], v: 0.3, dye: 'gum' });
      g.cyl(1.3, 1.3, 0.05, 18, { p: [0, 0, 0.78], r: [PI / 2, 0, 0], v: 0.015, dye: 'maw', ink: 0 });
      for (const [r, hex, z] of [[0.86, acid.deep, 0.81], [0.66, acid.mid, 0.825], [0.46, acid.core, 0.84], [0.24, acid.hot, 0.855]]) g.cyl(r, r, 0.03, 16, { p: [0, 0, z], r: [PI / 2, 0, 0], c: hex, ink: 0 });   // a throat full of light
      for (let k = 0; k < 16; k++) { const a = (k / 16) * TAU, c = Math.cos(a), q = Math.sin(a), L = k % 2 ? 0.55 : 0.8; g.sweep([[c * 1.2, q * 1.2, 0.76], [c * 1.12, q * 1.12, 0.76 + L * 0.6], [c * 0.86, q * 0.86, 0.76 + L]], (t) => 0.09 * (1 - t) + 0.005, { sides: 5, v: 0.97, dye: 'bone', ink: 0.7 }); }
      for (let k = 0; k < 9; k++) { const a = (k / 9) * TAU + 0.2, c = Math.cos(a), q = Math.sin(a); g.sweep([[c * 0.92, q * 0.92, 0.8], [c * 0.8, q * 0.8, 1.05], [c * 0.58, q * 0.58, 1.18]], (t) => 0.06 * (1 - t) + 0.004, { sides: 4, v: 0.9, dye: 'bone', ink: 0.6 }); }
    });
    for (let k = 0; k < W_PET; k++) {        // petals, modelled closed: together they make one bone bud
      const a = (k / W_PET) * TAU + PI / 2, c = Math.cos(a), q = Math.sin(a), bn = I['pet' + k];
      const P = (r, z, tan = 0) => [c * r - q * tan, q * r + c * tan, z];
      const path = [[1.3, 0.62], [1.56, 1.1], [1.62, 1.7], [1.42, 2.35], [1.0, 2.95], [0.5, 3.4], [0.14, 3.72]], m0 = g.count;
      const half = (t) => [0.74, 0.88, 0.92, 0.8, 0.56, 0.28, 0.05];
      g.loft(path.map(([r, z], j) => [...P(r, z), 1, 0.15 - j * 0.012, half()[j]]), { n: 14, sides: 10, v: BONE, dye: 'bone', capA: true, capB: true, up: [c, q, 0], bone: bn, sq: 0.9 });
      g.paint((x, y, z, nx, ny) => (nx * c + ny * q < -0.12 ? [0.06, 'maw'] : Math.abs(-x * q + y * c) < 0.07 && z > 0.9 && z < 3.1 ? 0.2 : undefined), m0);        // a lining of raw flesh, a dark seam down the back
      g.sweep([P(1.5, 0.7), P(1.8, 1.2), P(1.86, 1.75), P(1.62, 2.45), P(1.14, 3.1)], (t) => 0.06 * (1 - 0.6 * t), { sides: 5, v: 0.97, dye: 'bone', bone: bn, ink: 0.6 });         // keel
      for (let j = 0; j < 3; j++) g.sweep([P(1.76 - j * 0.03, 1.15 + j * 0.5), P(2.1 - j * 0.08, 1.05 + j * 0.5), P(2.3 - j * 0.16, 0.82 + j * 0.5)], (t) => 0.075 * (1 - t) + 0.005, { sides: 4, v: [BONE, 0.35], dye: 'bone', bone: bn, sm: false });
      g.sweep([P(0.22, 3.6), P(0.1, 3.95), P(-0.16, 4.2)], (t) => 0.1 * (1 - t) + 0.006, { sides: 5, v: 0.98, dye: 'bone', bone: bn });                                               // the hook at the tip
      for (const s of [-1, 1]) for (let j = 0; j < 5; j++) {                                                                                                         // teeth down both edges, folded inward
        const u = j / 4, r = lerp(1.44, 0.72, u * u), z = lerp(1.1, 3.05, u), w = s * lerp(0.76, 0.34, u), L = 0.5 - 0.2 * u;
        g.sweep([P(r - 0.06, z, w), P(r - L * 0.6, z + 0.08, w * 0.86), P(r - L, z + 0.18, w * 0.66)], (t) => 0.075 * (1 - t) + 0.004, { sides: 4, v: 0.97, dye: 'bone', bone: bn, ink: 0.6 });
      }
    }
    g.on(I.ruff, B.ruff, () => {             // a ruff of thorns strung with torn membrane, spread like a fan behind the bud
      const N = 14, len = (k) => (k % 2 ? 1.55 : 2.35), rib = [];
      for (let k = 0; k < N; k++) {
        const a = (k / N) * TAU + PI / 2, c = Math.cos(a), q = Math.sin(a), L = len(k) * (1 + 0.16 * q);
        const pts = [[c * 1.34, q * 1.34, 0.1], [c * (1.4 + L * 0.45), q * (1.4 + L * 0.45), 0.12], [c * (1.4 + L * 0.85), q * (1.4 + L * 0.85), -0.22], [c * (1.35 + L), q * (1.35 + L), -0.75]];
        g.sweep(pts, (t) => 0.13 * (1 - t) + 0.008, { sides: 5, v: [0.45, 0.97], dye: 'bone' }); rib.push(pts);
      }
      for (let k = 0; k < N; k++) {
        const A = rib[k], Bq = rib[(k + 1) % N], sag = (p, r, z) => { const m = [(p[0] + r[0]) / 2, (p[1] + r[1]) / 2, (p[2] + r[2]) / 2 + z]; return [m[0] * 0.9, m[1] * 0.9, m[2]]; };
        const web = (x, y, z, v) => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([...x, ...y, ...z, ...x, ...z, ...y]), 3)); geo.computeVertexNormals(); g.add(geo, { v, dye: 'maw', ink: 0, sm: false }); };
        const m0 = sag(A[0], Bq[0], 0), m1 = sag(A[1], Bq[1], 0.04);
        web(A[0], A[1], m1, 0.2); web(A[0], m1, m0, 0.16); web(m0, m1, Bq[0], 0.16); web(Bq[0], m1, Bq[1], 0.2);
      }
    });
  }, { hide: 0.7, dye: 'abyss', gloss: (v) => (v < 0.4 ? 0.9 : 0.5) });
  return WM;
}

function buildWorm(e) {
  const body = new THREE.Group();
  gfx.scene.add(body);
  e.bodyGroup = body;
  const { J, mesh } = instance(wormModel(), body, 0);
  e.meshes.push(mesh);
  e.headG = J.head; e.ruff = J.ruff; e.headUp = new THREE.Vector3(0, 1, 0);
  e.pets = [];
  for (let k = 0; k < W_PET; k++) { const a = (k / W_PET) * TAU + PI / 2; e.pets.push({ b: J['pet' + k], axis: new THREE.Vector3(-Math.sin(a), Math.cos(a), 0), ph: k * 1.7 }); }
  e.segs = [];
  for (let i = 0; i < W_N; i++) {
    e.segs.push({ mesh: J['seg' + i], fL: J['finL' + i], fR: J['finR' + i], r: segR(i), x: e.x, y: -8, z: e.z, up: new THREE.Vector3(0, 1, 0), proxy: null, under: true, burst: false });
  }
  // light spills from the throat and from the lantern on the tail
  e.throat = glowSprite(4.6, 0, ACCENT.acid.core); e.lamp = glowSprite(4.2, 0, ACCENT.acid.core);
  body.add(e.throat, e.lamp);
  e.height = 2.7 * W_S;
}

function wormStep(e, vx, vy, vz, dt) {
  e.px += vx * dt; e.py += vy * dt; e.pz += vz * dt;
  const T = e.trail;
  let last = T[T.length - 1], d = Math.hypot(e.px - last.x, e.py - last.y, e.pz - last.z);
  while (d >= TP) {
    const k = TP / d;
    last = { x: last.x + (e.px - last.x) * k, y: last.y + (e.py - last.y) * k, z: last.z + (e.pz - last.z) * k };
    T.push(last); d -= TP;
  }
  if (T.length > 150) T.splice(0, T.length - 150);
  const sp = Math.hypot(vx, vy, vz);
  if (sp > 0.5) e.dir.set(vx / sp, vy / sp, vz / sp);
}
function trailAt(e, D, out) {
  const T = e.trail, n = T.length, last = T[n - 1];
  const lead = Math.hypot(e.px - last.x, e.py - last.y, e.pz - last.z);
  if (D <= lead) { const k = lead > 1e-5 ? D / lead : 0; return out.set(e.px + (last.x - e.px) * k, e.py + (last.y - e.py) * k, e.pz + (last.z - e.pz) * k); }
  const q = (D - lead) / TP, i = Math.floor(q), f = q - i, a = T[Math.max(0, n - 1 - i)], b = T[Math.max(0, n - 2 - i)];
  return out.set(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, a.z + (b.z - a.z) * f);
}

const _p0 = new THREE.Vector3(), _p1 = new THREE.Vector3(), _dir = new THREE.Vector3(), _rt = new THREE.Vector3(), _up = new THREE.Vector3();
const _lie = new THREE.Vector3(), _m4 = new THREE.Matrix4(), _YW = new THREE.Vector3(0, 1, 0);
// orient a mesh so +Z runs along dir, keeping `up` continuous (no flips when it points straight up)
function orient(mesh, dir, up) {
  up.addScaledVector(dir, -up.dot(dir));
  if (up.lengthSq() < 1e-4) up.set(1, 0, 0).addScaledVector(dir, -dir.x);
  up.normalize();
  _up.copy(_YW).addScaledVector(dir, -dir.y);
  if (_up.lengthSq() > 0.02) up.lerp(_up.normalize(), 0.12).normalize();
  _rt.crossVectors(up, dir).normalize();
  _m4.makeBasis(_rt, up, dir);
  mesh.quaternion.setFromRotationMatrix(_m4);
}

// where the head is, for everything else in the game
function wormWhere(e) {
  const under = e.py < -0.5;
  if (under !== e.wasUnder) { e.wasUnder = under; if (e.mode !== 'arc' && e.mode !== 'breachWind') erupt(e.px, e.pz, false); }
  e.x = e.px; e.z = e.pz; e.y = e.py - 1.3 * W_S; e.facing = e.yaw;
  e.untargetable = under; e.noCollide = under;
}

function erupt(x, z, big) {
  FX.ring(x, z, 0.5, big ? 3.4 : 2.4, 0.35, { y: 0 });
  FX.debris(x, 0.2, z, big ? 18 : 9, [0.25, 0.6]); FX.dust(x, z, big ? 18 : 9, 0.1, 6);
  FX.shake(big ? 0.9 : 0.45); Audio.play('heavyHit');
}

function animWorm(e, dt) {
  const hs = e.headG;
  // ---- death: the body drops and bursts, head to tail ----
  if (!e.alive) {
    // executed, it goes the other way: from the tail up, while the gladiator still stands on its skull
    const rev = !!e.slain, n = rev ? Math.floor((e.deadT - 0.1) / 0.062) : Math.floor(e.deadT / 0.12);
    if (n >= (rev ? W_N + 1 : 1) && !e.headBurst) { e.headBurst = true; burst(e.px, Math.max(0.5, e.py), e.pz, rev ? 2 : 1.4); }
    if (rev && !e.headBurst) {
      e.py = Math.max(0.7 * W_S, e.py - 1.2 * dt); hs.position.y = e.py;
      e.gape = damp(e.gape, 0.12, 9, dt);
      for (const p of e.pets) p.b.quaternion.setFromAxisAngle(p.axis, -0.03 + e.gape * 1.32);
    }
    e.segs.forEach((s, i) => {
      if (s.burst) return;
      s.y = Math.max(s.r * 0.75, s.y - 9 * dt);
      s.mesh.position.set(s.x, s.y, s.z);
      if (n >= (rev ? W_N - i : i + 2)) { s.burst = true; burst(s.x, s.y, s.z, s.r); }
    });
    // what has burst shrinks away into the next living segment, leaving a torn stump
    const next = rev ? e.segs.findLast((s) => !s.burst) || (e.headBurst ? null : { mesh: hs }) : e.segs.find((s) => !s.burst);
    const gone = (b) => { b.scale.setScalar(0.001); if (next) b.position.copy(next.mesh.position); };
    if (e.headBurst) gone(hs);
    for (const s of e.segs) if (s.burst) gone(s.mesh);
    if (!next) e.meshes[0].visible = false;
    e.throat.material.opacity = 0; e.lamp.material.opacity = next ? 0.5 : 0;
    return;
  }
  // ---- head ----
  const gape = e.bite ? (e.bite.t < e.bite.wind ? 0.25 + 0.75 * smooth(e.bite.t / e.bite.wind) : 0) : e.mode === 'arc' || e.mode === 'tower' || e.mode === 'breachWind' ? 0.95 : e.mode === 'down' ? 0.62 + Math.sin(e.t * 1.9) * 0.1 : 0.3 + Math.sin(e.t * 3) * 0.12;
  e.gape = damp(e.gape, gape, e.bite && e.bite.t >= e.bite.wind ? 40 : 10, dt);
  for (const p of e.pets) p.b.quaternion.setFromAxisAngle(p.axis, -0.03 + e.gape * 1.32 + Math.sin(e.t * 2.6 + p.ph) * 0.05 * e.gape);
  e.ruff.scale.set(0.86 + e.gape * 0.26, 0.86 + e.gape * 0.26, 1 + e.gape * 0.3); e.ruff.rotation.z = Math.sin(e.t * 0.9) * 0.06;
  _dir.copy(e.dir);
  if (e.mode === 'tower' && e.tower.stage === 'hold') {      // the reared head bends toward its prey
    const t = target(), dx = t.x - e.px, dz = t.z - e.pz, l = Math.hypot(dx, dz) || 1;
    _dir.set((dx / l) * 0.7, 0.72 + Math.sin(e.t * 2) * 0.08, (dz / l) * 0.7).normalize();
  }
  e.hdir.lerp(_dir, 1 - Math.exp(-10 * dt)).normalize();
  hs.position.set(e.px, e.py, e.pz);
  orient(hs, e.hdir, e.headUp);
  const lit = e.py > -0.4 ? 1 : 0;
  e.throat.position.copy(e.hdir).multiplyScalar(1.5).add(hs.position);
  e.throat.material.opacity = lit * e.gape * (0.42 + Math.sin(e.t * 9) * 0.06);
  // ---- body ----
  const sway = e.mode === 'tower' ? 1 : 0;
  _p0.set(e.px, e.py, e.pz);
  for (let i = 0; i < W_N; i++) {
    const s = e.segs[i];
    trailAt(e, (i + 1) * W_SP, _p1);
    s.x = _p1.x; s.y = _p1.y; s.z = _p1.z;
    _dir.subVectors(_p0, _p1);
    if (_dir.lengthSq() > 1e-6) { _dir.normalize(); orient(s.mesh, _dir, s.up); }
    const w = sway * Math.max(0, s.y) * 0.07;
    s.mesh.position.set(s.x + Math.sin(e.t * 1.6 + s.y * 0.4) * w, s.y, s.z + Math.cos(e.t * 1.3 + s.y * 0.4) * w);
    // muscle: a swell runs down the body, and the fins row in the same wave
    const wv = Math.sin(e.t * 5.2 - i * 0.75), sw = 1 + wv * 0.055;
    s.mesh.scale.set(sw, sw, 1);
    if (s.fL) { s.fL.rotation.set(0, -wv * 0.55, 0.12 + wv * 0.22); s.fR.rotation.set(0, wv * 0.55, -0.12 - wv * 0.22); }
    const under = s.y < -s.r * 0.4;
    if (under !== s.under) { s.under = under; if (s.y > -2.5) FX.dust(s.x, s.z, 3, 0.05, 3); }
    const P = s.proxy;
    if (P) { P.x = s.x; P.z = s.z; P.y = s.y - s.r; P.untargetable = under; P.noCollide = under; }
    if (i === W_N - 1) {                       // the lantern on the tail beats like a heart
      e.lamp.position.copy(_dir).multiplyScalar(-1.55).add(s.mesh.position);
      if (P) { P.x -= _dir.x * 1.1; P.z -= _dir.z * 1.1; P.y -= _dir.y * 1.1; }      // struck where it shows: on the lantern
      e.lamp.material.opacity = under ? 0 : 0.38 + 0.2 * Math.max(0, Math.sin(e.t * 4.5));
    }
    _p0.copy(_p1);
  }
}
function burst(x, y, z, r) {
  FX.blood(x, y, z, 0, 0, 16);
  FX.debris(x, y, z, 6, [0.05, 0.3]);
  FX.gore(x, y, z, r);
  FX.shake(0.35); Audio.play('heavyHit');
}

// what the worm does next, in order; the second half of the fight adds the tower
const BITE = 5.4;
const PLAN = [['breach', 'emerge'], ['breach', 'breach', 'tower', 'emerge']];
function wormUnder(e, wait) {
  e.mode = 'under'; e.modeT = wait;
  e.next = PLAN[e.phase - 1][e.step++ % PLAN[e.phase - 1].length];
  if (e.phase === 1 && e.hp < e.maxHp * 0.5) {           // half dead: it rears up and screams
    e.phase = 2; e.step = 0; e.next = 'tower';
    Crowd.gasp(1); G.arena.eyeWide = 1;
  }
  const t = target();
  if (G.state === 'dead') {                              // the prey is dead: it rises beside the body, and is seen to have won
    for (const o of [1.35, -1.35, 1.8, -1.8, 2.3, -2.3]) {
      e.goal = { x: t.x + Math.cos(FAR_ANG + o) * 5.2, z: t.z + Math.sin(FAR_ANG + o) * 5.2 };
      if (Math.hypot(e.goal.x, e.goal.z) < R - 3.5) break;
    }
    e.next = 'tower'; e.modeT = Math.min(wait, 0.8);
  } else if (e.next === 'breach') e.goal = null;
  else {
    const a = rand(0, TAU), d = e.next === 'tower' ? 9 : 11;
    let gx = t.x + Math.cos(a) * d, gz = t.z + Math.sin(a) * d;
    const gr = Math.hypot(gx, gz), lim = e.next === 'tower' ? 12 : 15;
    if (gr > lim) { gx *= lim / gr; gz *= lim / gr; }
    e.goal = { x: gx, z: gz };
  }
}
function wormBite(e) {
  e.bite = { t: 0, wind: 0.6, tele: FX.teleCone(e.px, e.pz, e.yaw, 1.3, BITE, 0.6, { follow: e, followAng: true, y: 0 }) };
  Audio.play('growl');
}
function wormSpit(e) {
  const t = target(), tx = t.x + rand(-1.3, 1.3), tz = t.z + rand(-1.3, 1.3);
  const T = 1.05, g = 20, c = e.hdir, x0 = e.px + c.x * 2.2, y0 = e.py + c.y * 2.2, z0 = e.pz + c.z * 2.2;
  spawnProjectile({ kind: 'spit', x: x0, y: y0, z: z0, ang: Math.atan2(tz - z0, tx - x0), speed: Math.hypot(tx - x0, tz - z0) / T, vy: (0.1 - y0 + 0.5 * g * T * T) / T, grav: g, owner: 'enemy', dmg: 14 * e.dmgMul, life: T + 0.6, r: 0.6, pool: 2.1, size: 1.7, kb: 4, src: 'shot' });
  FX.teleCircle(tx, tz, 2.1, T, { y: 0 });
  FX.flame(x0, y0, z0, 2.6, 0.18, { ang: Math.atan2(c.z, c.x), pal: 'acid', wide: 0.7, pull: 1 });
  FX.flare(x0, y0, z0, { size: 3.2, grow: 1.6, dur: 0.22, color: ACCENT.acid.core, opacity: 0.6 });
  FX.light(x0, y0, z0, { color: ACCENT.acid.core, r: 7, power: 2, dur: 0.3 });
  FX.burst(x0, y0, z0, { n: 14, speed: 7, up: 3, size: 0.18, life: 0.6, dirX: c.x, dirZ: c.z, cone: 0.7, ramp: RAMP.acid });
  Audio.play('hiss');
}

TYPES.wormSeg = {
  unmoved: true,
  id: 'wormSeg', name: 'The Devourer', shade: 0, r: 1, mass: 12, height: 2, hp: 1e6, speed: 0, credits: 0,
  build() {}, ai() {},
  init(e) { e.flying = true; e.untargetable = true; e.noCollide = true; },
};

TYPES.worm = {
  unmoved: true,
  id: 'worm', name: 'The Devourer', shade: 0, r: 1.45 * W_S, mass: 14, height: 2.7 * W_S, hp: 1600, speed: 6.6, credits: 150, boss: true, poise: true, kbMul: 0, wound: true,
  build: buildWorm,
  init(e) {
    e.flying = true; e.multi = true;
    e.px = e.x; e.py = W_DEEP; e.pz = e.z;
    e.yaw = rand(0, TAU); e.dir = new THREE.Vector3(Math.cos(e.yaw), 0, Math.sin(e.yaw)); e.hdir = e.dir.clone();
    e.trail = [];
    for (let i = 90; i >= 1; i--) e.trail.push({ x: e.px - e.dir.x * i * TP, y: W_DEEP, z: e.pz - e.dir.z * i * TP });
    e.phase = 1; e.step = 0; e.biteCd = 2; e.gape = 0.3; e.dustT = 0; e.wasUnder = true;
    e.segs.forEach((s, i) => {
      const P = spawnEnemy('wormSeg', e.x, e.z, { silent: true });
      P.proxy = e; P.mul = i === W_N - 1 ? 1.75 : 0.5; P.r = s.r * 0.95; P.height = s.r * 2;
      s.proxy = P;
    });
    wormUnder(e, 1.3);
  },
  // the plated body shrugs off half of every blow; the head takes it all; the tail bulb far more
  hurtMul: (e, o) => (o.part ? o.part.mul : 1),
  onHurt(e, dmg, o) {
    if (!o.part || o.part.mul >= 1 || o.quiet) return;
    FX.sparks(o.part.x, o.part.y + o.part.height * 0.6, o.part.z, 5);
    if (e.t - (e.hintT || -9) > 4) { e.hintT = e.t; FX.text(o.part.x, o.part.y + o.part.height + 1.2, o.part.z, 'PLATED', 'dim'); Audio.play('clang'); }
  },
  ai(e, dt) {
    e.modeT -= dt; e.biteCd -= dt;
    const t = target(), sp = e.speed * (e.phase === 2 ? 1.2 : 1);
    const toT = Math.atan2(t.z - e.pz, t.x - e.px), dT = Math.hypot(t.x - e.px, t.z - e.pz);
    switch (e.mode) {
      case 'under': {                      // gliding beneath the sand
        const gx = e.goal ? e.goal.x : t.x, gz = e.goal ? e.goal.z : t.z;
        const dx = gx - e.px, dz = gz - e.pz, d = Math.hypot(dx, dz);
        const v = Math.min(11, d * 4);
        if (d > 0.05) { e.yaw = Math.atan2(dz, dx); wormStep(e, (dx / d) * v, (W_DEEP - e.py) * 4, (dz / d) * v, dt); }
        e.dustT -= dt;
        if (e.dustT <= 0) { e.dustT = 0.07; FX.dust(e.px + rand(-0.8, 0.8), e.pz + rand(-0.8, 0.8), 2, 0.05, 2); }
        if (e.modeT > 0 || (e.goal && d > 1.2 && e.modeT > -2.5)) break;
        if (e.next === 'breach') {
          const spot = { x: t.x, z: t.z };
          e.breach = { t: 0, wind: e.phase === 2 ? 1.0 : 1.2, spot, tele: FX.teleCircle(spot.x, spot.z, 3.2, e.phase === 2 ? 1.0 : 1.2, { follow: spot, y: 0 }) };
          e.mode = 'breachWind'; Audio.play('rumble');
        } else if (e.next === 'tower') {
          e.mode = 'tower'; e.tower = { stage: 'rise', t: 0, shots: 0, acc: 0 };
          Audio.play('rumble');
        } else { e.mode = 'emerge'; e.yaw = toT; Audio.play('rumble'); }
        break;
      }
      case 'emerge':
        wormStep(e, Math.cos(e.yaw) * sp * 0.7, 6.5, Math.sin(e.yaw) * sp * 0.7, dt);
        if (e.py >= W_REST) { e.mode = 'surface'; e.modeT = e.phase === 2 ? 5 : 7; e.biteCd = 0.8; }
        break;
      case 'surface': {                    // crawling in the open: the time to strike
        const rr = Math.hypot(e.px, e.pz);
        const want = rr > R - 5 ? Math.atan2(-e.pz, -e.px) : toT + Math.sin(e.t * 1.7) * 0.75;
        e.yaw += clamp(angDiff(e.yaw, want), -1.9 * dt, 1.9 * dt);
        const slow = e.bite ? 0.35 : 1;
        wormStep(e, Math.cos(e.yaw) * sp * slow, (W_REST - e.py) * 5, Math.sin(e.yaw) * sp * slow, dt);
        const over = G.state === 'dead';
        if (!over && !e.bite && e.biteCd <= 0 && dT < BITE + 1 && Math.abs(angDiff(e.yaw, toT)) < 0.7) wormBite(e);
        if ((over || e.modeT <= 0) && !e.bite) e.mode = 'dive';
        break;
      }
      case 'dive':
        wormStep(e, Math.cos(e.yaw) * sp * 0.6, -6.5, Math.sin(e.yaw) * sp * 0.6, dt);
        if (e.py <= W_DEEP) wormUnder(e, rand(1.4, 2.2));
        break;
      case 'breachWind': {
        const B = e.breach;
        B.t += dt;
        if (B.t / B.wind < 0.62) { B.spot.x = damp(B.spot.x, t.x, 6, dt); B.spot.z = damp(B.spot.z, t.z, 6, dt); }
        const dx = B.spot.x - e.px, dz = B.spot.z - e.pz, d = Math.hypot(dx, dz), v = Math.min(14, d * 6);
        if (d > 0.05) wormStep(e, (dx / d) * v, (W_DEEP - e.py) * 4, (dz / d) * v, dt);
        if (chance(dt * 30)) FX.dust(B.spot.x + rand(-2.4, 2.4), B.spot.z + rand(-2.4, 2.4), 1, 0.05, 2);
        if (B.t < B.wind) break;
        // erupts under its prey and arcs across the pit
        const cx = rand(-6, 6), cz = rand(-6, 6), a = Math.atan2(cz - B.spot.z, cx - B.spot.x);
        e.yaw = a; e.leapX = Math.cos(a) * 7; e.leapZ = Math.sin(a) * 7; e.vy = 21.5;      // its own velocity: vx/vz are measured afterwards, and include any shove
        e.mode = 'arc'; e.landed = false;
        hurtPlayerCircle(B.spot.x, B.spot.z, 3.2, 32 * e.dmgMul, { kb: 16, y: 0, height: 3, attacker: e, src: 'melee' });
        erupt(B.spot.x, B.spot.z, true); FX.hitstop(0.06); Audio.play('bossRoar');
        const air = (e.vy + Math.sqrt(e.vy * e.vy + 2 * W_GRAV * e.py)) / W_GRAV;       // time until the head is back at ground level
        e.land = { x: e.px + e.leapX * air, z: e.pz + e.leapZ * air };
        FX.teleCircle(e.land.x, e.land.z, 2.9, air, { y: 0 });
        e.breach = null;
        break;
      }
      case 'arc':
        e.vy -= W_GRAV * dt;
        wormStep(e, e.leapX, e.vy, e.leapZ, dt);
        if (!e.landed && e.vy < 0 && e.py < 1.2) {
          e.landed = true;
          hurtPlayerCircle(e.px, e.pz, 2.9, 24 * e.dmgMul, { kb: 13, y: 0, height: 2.6, attacker: e, src: 'melee' });
          erupt(e.px, e.pz, false);
        }
        if (e.py <= W_DEEP && e.vy < 0) wormUnder(e, rand(1.2, 2));
        break;
      case 'tower': {                      // rears out of the ground and spits
        const W = e.tower;
        W.t += dt;
        if (W.stage === 'rise') {
          wormStep(e, 0, 10, 0, dt);
          if (e.py >= (G.state === 'dead' ? 3.1 : 6.4)) { W.stage = 'hold'; W.t = 0; Audio.play('bossRoar'); FX.shake(0.6); Crowd.gasp(0.6); }
        } else if (W.stage === 'hold') {
          if (G.state === 'dead') break;         // it stands there, and the crowd looks at it
          if (W.t > 0.7 + W.shots * 0.62 && W.shots < 5) { W.shots++; wormSpit(e); }
          if (W.t > 4.3) W.stage = 'retract';
        } else {                           // slides back down the way it came
          W.acc += 11 * dt;
          while (W.acc >= TP && e.trail.length > 2 && e.py > W_DEEP) { const q = e.trail.pop(); e.px = q.x; e.py = q.y; e.pz = q.z; W.acc -= TP; }
          if (e.py <= W_DEEP + 0.1 || e.trail.length <= 2) wormUnder(e, rand(1, 1.6));
        }
        break;
      }
      default: break;
    }
    // ---- the bite (the head keeps moving while it winds up) ----
    if (e.bite) {
      const b = e.bite;
      b.t += dt;
      if (b.t >= b.wind && !b.done) {
        b.done = true; b.tele.cancel();
        Audio.play('heavyHit'); FX.shake(0.4);
        hurtPlayerArc(e.px, e.pz, e.yaw, BITE, 1.3, 26 * e.dmgMul, { kb: 14, y: 0, height: 2.6, attacker: e, src: 'melee' });
      }
      if (b.t >= b.wind + 0.45 || e.mode !== 'surface') { b.tele.cancel(); e.bite = null; e.biteCd = rand(1.6, 2.4); }
    }
    wormWhere(e);
  },
  // Brought to nothing: it falls out of the air, or heaves itself up out of the sand, and lies with its maw hanging
  // open. Then somebody has to climb onto its skull and finish it.
  giant: true, lastStand: true,
  onDown(e) {
    if (e.bite) { e.bite.tele.cancel(); e.bite = null; }
    if (e.breach) { e.breach.tele.cancel(); e.breach = null; }
    if (e.mode === 'tower') e.yaw = Math.atan2(target().z - e.pz, target().x - e.px);      // the tower topples toward its prey
    e.rise = e.py < W_LIE; e.vy = e.mode === 'arc' ? Math.min(e.vy, 5) : 0; e.lying = false; e.mode = 'down';
  },
  whileDown(e, dt) {
    const c = Math.cos(e.yaw), s = Math.sin(e.yaw);
    if (!e.lying) {
      e.vy = e.rise ? 8 : e.vy - W_GRAV * dt;
      const v = Math.hypot(e.px + c * 3, e.pz + s * 3) < R - 3 ? 5 : 0;
      wormStep(e, c * v, e.vy, s * v, dt);
      if (e.rise ? e.py >= W_LIE : e.py <= W_LIE) { e.py = W_LIE; e.lying = true; erupt(e.px, e.pz, true); Audio.play('growl'); }
    } else e.dir.lerp(_lie.set(c, -0.1, s), 1 - Math.exp(-7 * dt)).normalize();
    wormWhere(e);
  },
  onUp(e) { e.mode = 'dive'; Audio.play('bossRoar'); FX.shake(0.6); },
  // where the gladiator stands on its skull
  perch: (e) => ({ x: e.px + e.hdir.x * 0.55, y: e.py + W_CROWN, z: e.pz + e.hdir.z * 0.55 }),
  animate: animWorm,
  onDeath(e) {
    if (e.bite) e.bite.tele.cancel();
    if (e.breach) e.breach.tele.cancel();
    for (const s of e.segs) if (s.proxy && s.proxy.alive) s.proxy.die({ noLoot: true, noReward: true });
    FX.shake(1.2); if (!e.slain) FX.flash(0.3); G.slowmo = 1.4;
  },
  dispose(e) { disposeTree(e.bodyGroup); },
};

// ================================================================ THE IMPERATOR'S HAND
// A brute more than twice the height of a man. Slow, armoured, and every swing
// of the maul is telegraphed — until half its blood is gone.
function champSlam(e, leap) {
  const r = leap ? 3.4 : 3, reach = leap ? 0 : 3.1;
  const cx = e.x + Math.cos(e.facing) * reach, cz = e.z + Math.sin(e.facing) * reach;
  const tele = FX.teleCircle(cx, cz, r, leap ? 0.5 : 0.95, { y: e.y });
  e.startAttack({
    anim: 'slam', windup: leap ? 0.5 : 0.95, recover: 0.9, tele, cd: 1.4, variant: 1,
    strike(en) {
      Audio.play('heavyHit'); Audio.play('explode');
      FX.ring(cx, cz, 0.4, r, 0.3, { y: en.y }); FX.debris(cx, en.y + 0.2, cz, 12, [0.2, 0.6]); FX.dust(cx, cz, 14, en.y + 0.1, 6); FX.shake(0.9);
      hurtPlayerCircle(cx, cz, r, 30 * en.dmgMul, { kb: 16, y: en.y, height: 2.4, attacker: en, src: 'melee' });
      if (en.phase === 2 || leap) shockwave(cx, cz, 11, 9, 14 * en.dmgMul);     // jump the ring
    },
  });
}
function champCharge(e) {
  const len = 17;
  const tele = FX.teleLine(e.x, e.z, e.facing, len, 2.2, 0.9, { follow: e, followAng: true, y: e.y });
  Audio.play('roar');
  e.startAttack({
    anim: 'charge', windup: 0.9, recover: 1.6, tele, track: 4, cd: 1.2,
    during(en, dt, k) { en.atk.track = k > 0.75 ? 0 : 4; },
    strike(en) { en.rush = { t: 0, dur: len / 15, hit: false }; Audio.play('whoosh'); },
    after(en, dt) {
      const r = en.rush;
      if (!r) return;
      r.t += dt;
      const blocked = en.advance(15, dt);
      if (chance(dt * 30)) FX.dust(en.x, en.z, 2, en.y + 0.1, 3);
      if (!r.hit && hurtPlayerCircle(en.x + Math.cos(en.facing) * 0.8, en.z + Math.sin(en.facing) * 0.8, 1.5, 28 * en.dmgMul, { kb: 17, y: en.y, height: 2.4, attacker: en, src: 'melee' })) r.hit = true;
      if (blocked && en.hitWall) {            // runs itself into the wall: a long opening
        en.rush = null; en.endAttack(0.8);
        en.stagger = 2.4;
        FX.debris(en.x, en.y + 1, en.z, 14, [0.2, 0.6]); FX.shake(1); Audio.play('explode'); Crowd.cheer(0.5);
        FX.text(en.x, en.y + 4.7, en.z, 'STAGGERED', 'word');
      } else if (r.t >= r.dur) { en.rush = null; en.atk.recover = en.atk.t - en.atk.windup + 0.5; }
    },
  });
}
function champSpin(e) {
  const tele = FX.teleCircle(e.x, e.z, 4, 0.7, { follow: e, y: e.y });
  e.startAttack({
    anim: 'spin', windup: 0.7, recover: 2.6, tele, cd: 1.6,
    strike(en) { en.spinT = 0; Audio.play('whoosh'); },
    after(en, dt, k) {
      if (k > 0.85) return;                  // winds down, dizzy
      const P = en.toPlayer();
      en.advance(4.2, dt, P.ang);
      en.spinA = (en.spinA || 0) + dt * 13;
      en.spinT -= dt;
      if (en.spinT <= 0) {
        en.spinT = 0.33;
        FX.slash(en.x, en.y + 1.9, en.z, en.spinA, 4, 5.6, { dur: 0.3, opacity: 0.6, foe: true }); Audio.play('heavySwing');
        hurtPlayerCircle(en.x, en.z, 4, 15 * en.dmgMul, { kb: 12, y: en.y, height: 2.4, attacker: en, src: 'melee' });
      }
    },
  });
}
function champLeap(e, P) {
  // jumps onto the gladiator: the circle shows where it lands
  const t = target(), spot = { x: t.x, z: t.z }, dur = 0.95;
  const tele = FX.teleCircle(spot.x, spot.z, 3.4, dur + 0.25, { y: e.y });
  e.startAttack({
    anim: 'slam', windup: 0.25, recover: dur + 1.0, tele, cd: 1.5, variant: 1,
    strike(en) {
      const d = Math.hypot(spot.x - en.x, spot.z - en.z);
      en.jump = { t: 0, dur, ang: Math.atan2(spot.z - en.z, spot.x - en.x), speed: d / dur };
      en.vy = 12 * dur; en.grounded = false; en.atk.animU = 0.38;             // the maul stays overhead in the air
      Audio.play('roar'); FX.dust(en.x, en.z, 10, en.y + 0.1, 5);
    },
    after(en, dt) {
      const j = en.jump;
      if (!j) { en.atk.animU = Math.min(1, en.atk.animU + dt * 1.1); return; }
      j.t += dt;
      en.advance(j.speed, dt, j.ang);
      if (j.t >= j.dur && en.grounded) {
        en.jump = null;
        FX.ring(en.x, en.z, 0.4, 3.4, 0.3, { y: en.y }); FX.debris(en.x, en.y + 0.2, en.z, 14, [0.2, 0.6]); FX.dust(en.x, en.z, 16, en.y + 0.1, 7);
        FX.shake(1); Audio.play('explode');
        hurtPlayerCircle(en.x, en.z, 3.4, 30 * en.dmgMul, { kb: 16, y: en.y, height: 2.4, attacker: en, src: 'melee' });
        shockwave(en.x, en.z, 11, 9, 14 * en.dmgMul);
        en.atk.animU = 0.5; en.atk.recover = en.atk.t - en.atk.windup + 0.9;
      }
    },
  });
  void P;
}
function champRoar(e, call) {
  e.startAttack({
    anim: 'roar', windup: 0.5, recover: 0.9, cd: 0.6,
    strike(en) {
      Audio.play('bossRoar'); FX.shake(0.8); FX.ring(en.x, en.z, 0.5, 7, 0.5, { y: en.y });
      hurtPlayerCircle(en.x, en.z, 5, 4, { kb: 20, y: en.y, height: 3, src: 'roar' });
      Crowd.cheer(0.6); G.arena.eyeWide = 1;
      if (!call) return;
      // the gates open: lesser fighters come to their master's side
      const A = G.arena, kinds = ['swordsman', 'duelist', 'spearman', 'gunner'];
      for (let i = 0; i < call; i++) {
        const gate = A.gates[(en.calls + i) % A.gates.length];
        gate.target = 1; if (G.round) G.round.gateT[A.gates.indexOf(gate)] = 3;
        spawnEnemy(kinds[(en.calls + i) % kinds.length], gate.ix, gate.iz, { gate, hpMul: 1.3, dmgMul: 1.2 });
      }
      en.calls += call; Audio.play('gate');
    },
  });
}

TYPES.champion = {
  id: 'champion', name: "The Imperator's Hand", r: 1.2, mass: 10, hp: 1500, speed: 3.1, credits: 150, boss: true, poise: true, kbMul: 0.12,
  build(e) { buildHumanoid(e, 'champion', 2.15, 'maul'); e.rig.anim.twoHand = true; },
  init(e) { e.phase = 1; e.cd = 1.6; e.calls = 0; e.called = 0; e.stagger = 0; e.last = ''; },
  hurtMul: (e) => (e.stagger > 0 ? 1.4 : 1),
  lastStand: true,                       // he is not killed outright: he is brought to his knees, and must be executed
  onDown(e) { e.stagger = 0; e.jump = null; e.rush = null; },
  ai(e, dt) {
    e.pose = null;
    if (e.stagger > 0) { e.stagger -= dt; e.pose = 'stun'; return; }
    e.cd -= dt;
    // the fight turns at half health, and he calls for help twice
    if (e.phase === 1 && e.hp < e.maxHp * 0.5) { e.phase = 2; e.speed *= 1.3; e.called = 2; champRoar(e, 3); FX.text(e.x, e.y + 4.9, e.z, 'ENRAGED', 'word'); return; }
    if (e.called === 0 && e.hp < e.maxHp * 0.78) { e.called = 1; champRoar(e, 2); return; }
    const P = stalk(e, dt, { range: 3.3, turn: 5, speedMul: 1 });
    if (e.cd > 0) return;
    const near = P.d < 4.8, aimed = Math.abs(angDiff(e.facing, P.ang)) < 0.5;
    const opts = [];
    if (near && aimed) opts.push('slam', 'sweep');
    if (P.d > 6 && aimed) opts.push('charge');
    if (e.phase === 2) { if (near) opts.push('spin'); if (P.d > 5) opts.push('leap'); }
    let pick = opts.filter((o) => o !== e.last);
    if (!pick.length) pick = opts;
    if (!pick.length) return;
    const a = pick[Math.floor(Math.random() * pick.length)];
    e.last = a;
    if (a === 'slam') champSlam(e, false);
    else if (a === 'sweep') meleeAttack(e, { anim: 'slash', windup: 0.7, recover: 0.75, range: 3.6, arc: 3.3, dmg: 24, kb: 15, lunge: 2.5, sound: 'heavySwing', cd: 1.2, track: 2.5 });
    else if (a === 'charge') champCharge(e);
    else if (a === 'spin') champSpin(e);
    else champLeap(e, P);
  },
  animate(e, dt) {
    animHumanoid(e, dt);
    // the whirl turns the whole body
    const spinning = e.alive && e.atk && e.atk.anim === 'spin' && e.atk.struck && (e.atk.t - e.atk.windup) / e.atk.recover < 0.85;
    e.rig.root.rotation.y = spinning ? -(e.spinA || 0) : damp(e.rig.root.rotation.y % TAU, 0, 12, dt);
  },
  onDeath(e) { FX.shake(1.2); if (!e.slain) FX.flash(0.3); G.slowmo = 1.4; },
};
