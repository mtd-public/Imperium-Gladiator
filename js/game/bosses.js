// The final round: either the Devourer (a colossal segmented worm that swims
// through the sand) or the Imperator's Hand (a brute champion with a maul).

import { THREE, Geo, MAT, gfx, disposeTree } from '../core/gfx.js';
import { G } from '../state.js';
import { ARENA_R as R } from '../config.js';
import { damp, angDiff, rand, clamp, clamp01, chance, lerp, smooth, TAU } from '../core/util.js';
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
const W_N = 15, W_SP = 1.2 * W_S, TP = 0.25, W_REST = 1.15 * W_S, W_DEEP = -5.4, W_GRAV = 22;
let WM = null;
function wormGeos() {
  if (WM) return WM;
  WM = {};
  // body segment: unit radius, axis along Z
  let g = new Geo();
  g.sph(0.88, 8, 6, { v: 0.03 });
  g.cyl(1, 1, 0.92, 10, { r: [PI / 2, 0, 0], v: 0.1 });
  for (const z of [-0.36, 0.36]) g.torus(1.02, 0.09, 4, 12, { p: [0, 0, z], v: 0.24 });
  g.box(0.95, 0.2, 0.82, { p: [0, 0.96, 0], v: 0.74 });                       // pale dorsal plate
  g.cone(0.17, 0.95, 4, { p: [0, 1.4, -0.12], r: [-0.45, 0, 0], v: [0.74, 0.1] });
  for (const s of [-1, 1]) {
    g.sph(0.11, 6, 4, { p: [s * 0.99, 0.15, 0], v: 2.8 });                     // running lights
    g.box(0.12, 0.5, 0.6, { p: [s * 0.97, -0.45, 0], r: [0, 0, s * 0.35], v: 0.2 });
  }
  WM.seg = g.build();
  // tail: tapers to a stinger with a glowing bulb — the weak point
  g = new Geo();
  g.cyl(0.45, 1, 1.1, 10, { r: [-PI / 2, 0, 0], p: [0, 0, -0.1], v: 0.1 });
  g.torus(1.02, 0.09, 4, 12, { p: [0, 0, 0.36], v: 0.24 });
  g.sph(0.62, 8, 6, { p: [0, 0.1, -0.95], v: 3.2 });
  g.cone(0.2, 1.3, 5, { p: [0, 0.1, -1.9], r: [-PI / 2, 0, 0], v: [0.9, 0.3] });
  for (const s of [-1, 1]) g.cone(0.1, 0.7, 4, { p: [s * 0.5, 0.1, -1.2], r: [-PI / 2, s * 0.5, 0], v: 0.8 });
  WM.tail = g.build();
  // head: an eyeless drum that opens into a ring of teeth
  g = new Geo();
  g.cyl(0.8, 1.05, 1.6, 10, { r: [PI / 2, 0, 0], p: [0, 0, 0.5], v: 0.1 });
  g.sph(0.95, 8, 6, { p: [0, 0, -0.25], v: 0.05 });
  g.torus(1.07, 0.1, 4, 12, { p: [0, 0, -0.1], v: 0.24 });
  g.torus(0.84, 0.1, 4, 12, { p: [0, 0, 1.28], v: 0.5 });
  g.cyl(0.74, 0.74, 0.06, 10, { r: [PI / 2, 0, 0], p: [0, 0, 1.3], v: 0.0 });  // the gullet
  g.sph(1.0, 9, 6, { p: [0, 0.38, 0.35], s: [0.86, 0.6, 1.3], v: [0.5, 0.86] });   // skull plate
  for (let k = 0; k < 3; k++) g.cone(0.16, 1.1 - k * 0.2, 4, { p: [0, 1.25 - k * 0.12, -0.1 - k * 0.5], r: [-0.7, 0, 0], v: [0.74, 0.1] });
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * TAU, c = Math.cos(a), s = Math.sin(a);
    g.seg([c * 0.72, s * 0.72, 1.25], [c * 0.5, s * 0.5, 1.95], 0.11, 0.005, 4, { v: 0.97 });
    if (k % 2 === 0) g.seg([c * 0.45, s * 0.45, 1.2], [c * 0.28, s * 0.28, 1.6], 0.08, 0.005, 4, { v: 0.85 });
  }
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) g.sph(0.1, 6, 4, { p: [s * 0.98, 0.12, 0.9 - k * 0.45], v: 2.8 });
  WM.head = g.build();
  // one of four hooked mandibles: origin at the hinge, +X is outward
  g = new Geo();
  g.sweep([[0, 0, 0], [0.3, 0, 0.6], [0.28, 0, 1.3], [-0.2, 0, 1.9]], (t) => 0.2 * (1 - t) + 0.02, { sides: 5, v: [0.35, 0.97] });
  WM.mand = g.build();
  return WM;
}

const part = (e, geo, parent) => {
  const m = new THREE.Mesh(geo, MAT.toon);
  m.castShadow = true; m.userData.sharedGeo = true;
  e.meshes.push(m); parent.add(m);
  return m;
};
function buildWorm(e) {
  const g = wormGeos();
  const body = new THREE.Group();
  gfx.scene.add(body);
  e.bodyGroup = body;
  const head = new THREE.Group();
  head.scale.setScalar(1.35 * W_S);
  body.add(head);
  part(e, g.head, head);
  e.mands = [];
  for (let i = 0; i < 4; i++) {
    const pivot = new THREE.Group(); pivot.rotation.z = PI / 4 + (i * PI) / 2; head.add(pivot);
    const hinge = new THREE.Group(); hinge.position.set(0.86, 0, 1.0); pivot.add(hinge);
    part(e, g.mand, hinge); e.mands.push(hinge);
  }
  e.headG = head; e.headUp = new THREE.Vector3(0, 1, 0);
  e.segs = [];
  for (let i = 0; i < W_N; i++) {
    const t = i / (W_N - 1), sc = lerp(1.2, 0.62, Math.pow(t, 1.6)) * W_S;
    const m = part(e, i === W_N - 1 ? g.tail : g.seg, body);
    m.scale.setScalar(sc);
    e.segs.push({ mesh: m, r: sc, x: e.x, y: -8, z: e.z, up: new THREE.Vector3(0, 1, 0), proxy: null, under: true, burst: false });
  }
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
const _m4 = new THREE.Matrix4(), _YW = new THREE.Vector3(0, 1, 0);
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

function erupt(x, z, big) {
  FX.ring(x, z, 0.5, big ? 3.4 : 2.4, 0.35, { y: 0 });
  FX.debris(x, 0.2, z, big ? 18 : 9, [0.25, 0.6]); FX.dust(x, z, big ? 18 : 9, 0.1, 6);
  FX.shake(big ? 0.9 : 0.45); Audio.play('heavyHit');
}

function animWorm(e, dt) {
  const hs = e.headG;
  // ---- death: the body drops and bursts, head to tail ----
  if (!e.alive) {
    const n = Math.floor(e.deadT / 0.12);
    if (n >= 1 && !e.headBurst) { e.headBurst = true; hs.visible = false; burst(e.px, Math.max(0.5, e.py), e.pz, 1.4); }
    e.segs.forEach((s, i) => {
      if (s.burst) return;
      s.y = Math.max(s.r * 0.75, s.y - 9 * dt);
      s.mesh.position.set(s.x, s.y, s.z);
      if (n >= i + 2) { s.burst = true; s.mesh.visible = false; burst(s.x, s.y, s.z, s.r); }
    });
    return;
  }
  // ---- head ----
  const gape = e.bite ? (e.bite.t < e.bite.wind ? 0.25 + 0.75 * smooth(e.bite.t / e.bite.wind) : 0) : e.mode === 'arc' || e.mode === 'tower' || e.mode === 'breachWind' ? 0.95 : 0.3 + Math.sin(e.t * 3) * 0.12;
  e.gape = damp(e.gape, gape, e.bite && e.bite.t >= e.bite.wind ? 40 : 10, dt);
  for (const m of e.mands) m.rotation.y = 0.15 + e.gape * 0.85;
  _dir.copy(e.dir);
  if (e.mode === 'tower' && e.tower.stage === 'hold') {      // the reared head bends toward its prey
    const t = target(), dx = t.x - e.px, dz = t.z - e.pz, l = Math.hypot(dx, dz) || 1;
    _dir.set((dx / l) * 0.7, 0.72 + Math.sin(e.t * 2) * 0.08, (dz / l) * 0.7).normalize();
  }
  e.hdir.lerp(_dir, 1 - Math.exp(-10 * dt)).normalize();
  hs.position.set(e.px, e.py, e.pz);
  orient(hs, e.hdir, e.headUp);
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
    const under = s.y < -s.r * 0.4;
    if (under !== s.under) { s.under = under; if (s.y > -2.5) FX.dust(s.x, s.z, 3, 0.05, 3); }
    const P = s.proxy;
    if (P) { P.x = s.x; P.z = s.z; P.y = s.y - s.r; P.untargetable = under; P.noCollide = under; }
    _p0.copy(_p1);
  }
}
function burst(x, y, z, r) {
  FX.blood(x, y, z, 0, 0, 16);
  FX.debris(x, y, z, 6, [0.05, 0.3]);
  FX.burst(x, y, z, { n: 10, speed: 6 * r, up: 6, size: 0.3 * r, life: 0.6, grey: [0.5, 1], grav: 14 });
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
  if (e.next === 'breach') e.goal = null;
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
  Audio.play('hiss');
}

TYPES.wormSeg = {
  id: 'wormSeg', name: 'The Devourer', r: 1, mass: 12, height: 2, hp: 1e6, speed: 0, credits: 0,
  build() {}, ai() {},
  init(e) { e.flying = true; e.untargetable = true; e.noCollide = true; },
};

TYPES.worm = {
  id: 'worm', name: 'The Devourer', r: 1.45 * W_S, mass: 14, height: 2.7 * W_S, hp: 1600, speed: 6.6, credits: 150, boss: true, poise: true, kbMul: 0,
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
        if (!e.bite && e.biteCd <= 0 && dT < BITE + 1 && Math.abs(angDiff(e.yaw, toT)) < 0.7) wormBite(e);
        if (e.modeT <= 0 && !e.bite) e.mode = 'dive';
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
        e.yaw = a; e.vx = Math.cos(a) * 7; e.vz = Math.sin(a) * 7; e.vy = 21.5;
        e.mode = 'arc'; e.landed = false;
        hurtPlayerCircle(B.spot.x, B.spot.z, 3.2, 32 * e.dmgMul, { kb: 16, y: 0, height: 3, attacker: e, src: 'melee' });
        erupt(B.spot.x, B.spot.z, true); FX.hitstop(0.06); Audio.play('bossRoar');
        const air = (e.vy + Math.sqrt(e.vy * e.vy + 2 * W_GRAV * e.py)) / W_GRAV;       // time until the head is back at ground level
        e.land = { x: e.px + e.vx * air, z: e.pz + e.vz * air };
        FX.teleCircle(e.land.x, e.land.z, 2.9, air, { y: 0 });
        e.breach = null;
        break;
      }
      case 'arc':
        e.vy -= W_GRAV * dt;
        wormStep(e, e.vx, e.vy, e.vz, dt);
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
          if (e.py >= 6.4) { W.stage = 'hold'; W.t = 0; Audio.play('bossRoar'); FX.shake(0.6); Crowd.gasp(0.6); }
        } else if (W.stage === 'hold') {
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
    // ---- bookkeeping: where the head is for everything else in the game ----
    const under = e.py < -0.5;
    if (under !== e.wasUnder) { e.wasUnder = under; if (e.mode !== 'arc' && e.mode !== 'breachWind') erupt(e.px, e.pz, false); }
    e.x = e.px; e.z = e.pz; e.y = e.py - 1.3 * W_S; e.facing = e.yaw;
    e.untargetable = under; e.noCollide = under;
  },
  animate: animWorm,
  onDeath(e) {
    if (e.bite) e.bite.tele.cancel();
    if (e.breach) e.breach.tele.cancel();
    for (const s of e.segs) if (s.proxy && s.proxy.alive) s.proxy.die({ noLoot: true, noReward: true });
    FX.shake(1.2); FX.flash(0.3); G.slowmo = 1.4;
  },
  dispose(e) { disposeTree(e.bodyGroup); },
};

// ================================================================ THE IMPERATOR'S HAND
// A brute nearly twice the height of a man. Slow, armoured, and every swing
// of the maul is telegraphed — until half its blood is gone.
function champSlam(e, leap) {
  const r = leap ? 3.4 : 2.9, reach = leap ? 0 : 2.6;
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
        FX.text(en.x, en.y + 4, en.z, 'STAGGERED', 'word');
      } else if (r.t >= r.dur) { en.rush = null; en.atk.recover = en.atk.t - en.atk.windup + 0.5; }
    },
  });
}
function champSpin(e) {
  const tele = FX.teleCircle(e.x, e.z, 3.6, 0.7, { follow: e, y: e.y });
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
        FX.slash(en.x, en.y + 1.6, en.z, en.spinA, 3.6, 5.6, { dur: 0.3, opacity: 0.6 }); Audio.play('heavySwing');
        hurtPlayerCircle(en.x, en.z, 3.6, 15 * en.dmgMul, { kb: 12, y: en.y, height: 2.4, attacker: en, src: 'melee' });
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
  id: 'champion', name: "The Imperator's Hand", r: 1.0, mass: 10, hp: 1500, speed: 3.1, credits: 150, boss: true, poise: true, kbMul: 0.12,
  build(e) { buildHumanoid(e, 'champion', 1.75, 'maul'); e.rig.anim.twoHand = true; },
  init(e) { e.phase = 1; e.cd = 1.6; e.calls = 0; e.called = 0; e.stagger = 0; e.last = ''; },
  hurtMul: (e) => (e.stagger > 0 ? 1.4 : 1),
  ai(e, dt) {
    e.pose = null;
    if (e.stagger > 0) { e.stagger -= dt; e.pose = 'stun'; return; }
    e.cd -= dt;
    // the fight turns at half health, and he calls for help twice
    if (e.phase === 1 && e.hp < e.maxHp * 0.5) { e.phase = 2; e.speed *= 1.3; e.called = 2; champRoar(e, 3); FX.text(e.x, e.y + 4.2, e.z, 'ENRAGED', 'word'); return; }
    if (e.called === 0 && e.hp < e.maxHp * 0.78) { e.called = 1; champRoar(e, 2); return; }
    const P = stalk(e, dt, { range: 2.9, turn: 5, speedMul: 1 });
    if (e.cd > 0) return;
    const near = P.d < 4.3, aimed = Math.abs(angDiff(e.facing, P.ang)) < 0.5;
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
    else if (a === 'sweep') meleeAttack(e, { anim: 'slash', windup: 0.7, recover: 0.75, range: 3.3, arc: 3.3, dmg: 24, kb: 15, lunge: 2.5, sound: 'heavySwing', cd: 1.2, track: 2.5 });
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
  onDeath() { FX.shake(1.2); FX.flash(0.3); G.slowmo = 1.4; },
};
