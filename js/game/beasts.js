// The beasts of the pit: the void tiger, the land shark and the widow spider
// (some carry a spear-throwing rider). Gaunt, spindly, ribbed things — all
// original designs.
//
// Every beast is `mount: true`. Beaten down to 38% of its health it reels, and
// for a few seconds the gladiator can climb on and ride it against everything
// else in the pit (def.ride drives it; attack = its natural weapon, roll = def.dash).

import { THREE, gfx, Geo, MAT, disposeTree, glowSprite, ISO_DIR } from '../core/gfx.js';
import { G } from '../state.js';
import { ACCENT } from '../config.js';
import { damp, angDamp, angDiff, rand, clamp, clamp01, chance, lerp, smooth, TAU } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { Terrain } from '../world/terrain.js';
import { Crowd } from '../world/crowd.js';
import { makeHumanoid } from '../actors/humanoid.js';
import { bakeModel, instance } from '../actors/rig.js';
import { headBones, tigerHead, eyeSpot } from '../actors/tigerhead.js';
import { weaponModel } from '../items/models.js';
import { TYPES, spawnEnemy, stalk, nearWall } from './enemy.js';
import { hurtPlayerArc, hurtPlayerCircle, hitEnemiesInArc, nearestEnemy } from './combat.js';
import { spawnProjectile } from './items.js';

const PI = Math.PI;
const part = (e, geo, parent) => {
  const m = new THREE.Mesh(geo, MAT.toon);
  m.castShadow = true; m.userData.sharedGeo = true;
  e.meshes.push(m); parent.add(m);
  return m;
};
const grp = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

// every beast is one skinned mesh on its own bones (see actors/rig.js)
const model = bakeModel;
function skinned(e, M) {
  const { J, mesh } = instance(M, e.root);
  e.meshes.push(mesh);
  return J;
}
// skin weights: bone a above height y0, bone b below it, blended over +-h
const hingeY = (a, b, y0, h = 0.07) => (p) => { const w = clamp01((y0 + h - p[1]) / (2 * h)); return w <= 0 ? a : w >= 1 ? b : [a, b, w]; };
// skin weights along -Z: bones[k] owns the stretch behind joints[k], blended over +-h around each joint
const chainZ = (bones, joints, h = 0.1) => (p) => {
  const z = Array.isArray(p) ? p[2] : p;
  for (let k = joints.length - 1; k >= 0; k--) {
    if (z <= joints[k] - h) return bones[k + 1];
    if (z < joints[k] + h) return [bones[k], bones[k + 1], (joints[k] + h - z) / (2 * h)];
  }
  return bones[0];
};
const facingPlayer = (e, P, tol = 0.5) => Math.abs(angDiff(e.facing, P.ang)) < tol;
// piecewise-smooth profile through [t, value] keys
const curve = (keys) => (t) => {
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) { const a = keys[i - 1], b = keys[i]; return lerp(a[1], b[1], smooth((t - a[0]) / (b[0] - a[0]))); }
  }
  return keys[keys.length - 1][1];
};

// ---------------------------------------------------------------- riding helpers
const riderDmg = (rider, base) => base * rider.dmgMul('melee') * rider.mods.beast;
function steer(e, dt, mv, speed, turn) {
  const ml = Math.hypot(mv.x, mv.z);
  if (ml > 0.15) {
    e.face(Math.atan2(mv.z, mv.x), turn, dt);
    e.advance(speed * Math.min(1, ml), dt);
  }
  return ml;
}
// A ridden beast's blow: strikes every foe in the arc ahead.
function mountStrike(e, rider, range, arc, dmg, o = {}) {
  const reach = range + e.r;
  const hits = hitEnemiesInArc(e.x, e.z, e.facing, reach, arc, riderDmg(rider, dmg), { kb: o.kb ?? 10, src: 'mount', heavy: true, stun: o.stun ?? 0.3, y: e.y, reach: 3 });
  FX.slash(e.x, e.y + 1.0, e.z, e.facing, reach, arc, { dur: 0.2, dir: o.dir ?? 1 });
  if (hits.length) { Audio.play('heavyHit'); FX.impact(1.3); } else Audio.play('heavySwing');
  return hits;
}
// Everything a charging mount ploughs through is hit once.
function trample(e, set, dmg, o = {}) {
  for (const t of G.enemies) {
    if (!t.alive || t.untargetable || set.has(t)) continue;
    if (Math.hypot(t.x - e.x, t.z - e.z) > t.r + e.r + 0.45) continue;
    if (t.proxy) { if (set.has(t.proxy)) continue; set.add(t.proxy); }
    set.add(t);
    t.hurt(dmg, { fromX: e.x - Math.cos(e.facing), fromZ: e.z - Math.sin(e.facing), kb: o.kb ?? 15, stun: o.stun ?? 0.8, heavy: true, src: 'mount' });
    FX.impact(1.4); Audio.play('heavyHit');
  }
}

// ================================================================ VOID TIGER
// A starved striped hunter: knife-thin waist, a great scowling cat's head with sabre
// fangs (actors/tigerhead.js) and a tail that ends in a tight spiral.
let TG = null;
const T_BODY = 1.33;
const T_STRIPE = [0, 1, 0, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 0, 1, 0];
function tigerModel() {
  if (TG) return TG;
  const table = [
    ['body', null, 0, T_BODY, 0], ['fore', 'body', 0, T_BODY, 0], ['hind', 'body', 0, T_BODY, 0],
    ...headBones([0, 1.52, 1.22], 'fore'),
    ['FLh', 'fore', 0.3, 1.21, 0.78], ['FLk', 'FLh', 0.3, 0.59, 0.78],
    ['FRh', 'fore', -0.3, 1.21, 0.78], ['FRk', 'FRh', -0.3, 0.59, 0.78],
    ['HLh', 'hind', 0.28, 1.25, -0.95], ['HLk', 'HLh', 0.28, 0.65, -0.95],
    ['HRh', 'hind', -0.28, 1.25, -0.95], ['HRk', 'HRh', -0.28, 0.65, -0.95],
    ['tail0', 'hind', 0, 1.41, -1.22], ['tail1', 'tail0', 0, 1.41, -1.68], ['tail2', 'tail1', 0, 1.41, -2.14], ['tail3', 'tail2', 0, 1.41, -2.6],
  ];
  const PALE = 0.76, DARK = 0.05;
  const stripe = (off = 0) => (i) => (T_STRIPE[(i + off) % T_STRIPE.length] ? DARK : PALE);
  TG = model(table, 0.03, (g, I, B) => {
    // ---- the trunk: deep chest, hunched shoulders, a waist starved to a blade ----
    const K = [[-1.34, 1.26, 0.13], [-1.1, 1.33, 0.35], [-0.72, 1.39, 0.43], [-0.34, 1.37, 0.31], [0, 1.33, 0.19], [0.3, 1.38, 0.33], [0.62, 1.45, 0.5], [0.93, 1.5, 0.49], [1.2, 1.48, 0.35]];
    const at = (z) => { let i = 1; while (i < K.length - 1 && K[i][0] < z) i++; const a = K[i - 1], c = K[i], u = smooth(clamp01((z - a[0]) / (c[0] - a[0]))); return [lerp(a[1], c[1], u), lerp(a[2], c[2], u)]; };
    const spine = (p) => (p[2] < -0.26 ? I.hind : p[2] > 0.26 ? I.fore : [I.hind, I.fore, (p[2] + 0.26) / 0.52]);
    g.loft(K.map(([z, y, r]) => [0, y, z, r, 1.16, 0.8]), { n: 37, sides: 10, band: stripe(), capA: true, capB: true, up: [0, 1, 0], bones: spine });
    // a ridge of thorns down the spine, tallest over the shoulders
    for (const z of [-1.0, -0.74, -0.48, -0.22, 0.2, 0.42, 0.64, 0.86, 1.06]) {
      const [y, r] = at(z), h = 0.2 + 0.2 * smooth(clamp01((z + 0.2) / 1.0));
      g.cone(0.06, h, 4, { p: [0, y + r * 1.16 + h * 0.3, z - 0.03], r: [-0.6, 0, 0], s: [0.6, 1, 1], v: [DARK, 0.3], sm: false, bone: z < 0 ? I.hind : I.fore });
    }
    for (const s of [-1, 1]) {
      g.octa(0.25, { p: [s * 0.2, 1.93, 0.74], s: [0.42, 0.85, 1.5], r: [0.25, 0, -s * 0.32], v: DARK, sm: false, bone: I.fore });      // shoulder blades, standing out of the back
      g.octa(0.2, { p: [s * 0.17, 1.7, -0.9], s: [0.42, 0.7, 1.5], r: [-0.2, 0, -s * 0.3], v: DARK, sm: false, bone: I.hind });          // hip bones
      for (let k = 0; k < 4; k++) {                                                                                                      // ribs showing through the hide
        const z = 0.34 + k * 0.17, [y, r] = at(z), pts = [];
        for (let j = 0; j <= 4; j++) { const a = 0.5 + j * 0.42; pts.push([s * Math.sin(a) * (r * 0.8 + 0.012), y - Math.cos(a + 0.55) * (r * 1.16 + 0.012) * 0.9 - 0.1, z - j * 0.035]); }
        g.sweep(pts, (t) => 0.03 * Math.sin(Math.PI * (0.15 + 0.85 * t)) + 0.006, { sides: 5, v: 0.9, bone: I.fore, ink: 0 });
      }
    }
    // ---- neck and head ----
    g.loft([[0, 1.47, 1.08, 0.34, 1.1, 0.85], [0, 1.5, 1.28, 0.31, 1.06, 0.9], [0, 1.53, 1.5, 0.3, 1, 0.96]],
      { n: 7, sides: 9, band: stripe(2), up: [0, 1, 0], bones: (p) => (p[2] < 1.14 ? I.fore : p[2] > 1.4 ? I.head : [I.fore, I.head, (p[2] - 1.14) / 0.26]) });
    tigerHead(g, I, B);
    // ---- legs: long, hard-jointed, ending in hooked claws ----
    const paw = (kb, kn, y, z, sc) => g.on(kb, kn, () => {
      g.sph(0.16 * sc, 7, 5, { p: [0, y, z], s: [0.92, 0.52, 1.25], v: 0.1 });
      for (const k of [-1, 0, 1]) g.sweep([[k * 0.09 * sc, y + 0.02, z + 0.14], [k * 0.1 * sc, y + 0.03, z + 0.26], [k * 0.1 * sc, y - 0.06, z + 0.34]], (t) => 0.034 * (1 - t) + 0.004, { sides: 4, v: 0.97, ink: 0.6 });
    });
    for (const s of [1, -1]) {
      const fh = B[s > 0 ? 'FLh' : 'FRh'], fk = B[s > 0 ? 'FLk' : 'FRk'], FH = I[s > 0 ? 'FLh' : 'FRh'], FK = I[s > 0 ? 'FLk' : 'FRk'];
      g.loft([[fh[0], fh[1] + 0.12, fh[2], 0.17, 1.0, 1.2], [fh[0], fh[1] - 0.16, fh[2], 0.17, 0.95, 1.15], [fh[0], fh[1] - 0.42, fh[2], 0.125], [fk[0], fk[1], fk[2], 0.098],
        [fk[0], fk[1] - 0.22, fk[2], 0.086], [fk[0], fk[1] - 0.42, fk[2] + 0.01, 0.07], [fk[0], fk[1] - 0.56, fk[2] + 0.02, 0.068]],
        { n: 15, sides: 7, band: stripe(1), capA: true, capB: true, bones: hingeY(FH, FK, fk[1]) });
      g.cone(0.05, 0.2, 4, { p: [fk[0], fk[1] + 0.04, fk[2] - 0.12], r: [-2.0, 0, 0], v: [DARK, 0.5], sm: false, bone: FH });      // elbow spur
      paw(FK, fk, -0.6, 0.1, 1);
      const hh = B[s > 0 ? 'HLh' : 'HRh'], hk = B[s > 0 ? 'HLk' : 'HRk'], HH = I[s > 0 ? 'HLh' : 'HRh'], HK = I[s > 0 ? 'HLk' : 'HRk'];
      g.loft([[hh[0], hh[1] + 0.14, hh[2], 0.2, 0.75, 1.3], [hh[0], hh[1] - 0.14, hh[2], 0.2, 0.75, 1.32], [hh[0], hh[1] - 0.4, hh[2], 0.135, 0.8, 1.2], [hk[0], hk[1], hk[2], 0.1],
        [hk[0], hk[1] - 0.3, hk[2] - 0.2, 0.08], [hk[0], hk[1] - 0.48, hk[2] - 0.17, 0.07], [hk[0], hk[1] - 0.62, hk[2] - 0.1, 0.066]],
        { n: 15, sides: 7, band: stripe(3), capA: true, capB: true, bones: hingeY(HH, HK, hk[1]) });
      g.cone(0.045, 0.18, 4, { p: [hk[0], hk[1] - 0.3, hk[2] - 0.27], r: [-2.2, 0, 0], v: [DARK, 0.5], sm: false, bone: HK });      // hock spur
      paw(HK, hk, -0.68, 0.0, 0.92);
    }
    // ---- the tail, and the spiral it ends in ----
    const tb = chainZ([I.hind, I.tail0, I.tail1, I.tail2, I.tail3], [-1.22, -1.68, -2.14, -2.6], 0.1);
    const tp = [];
    for (let i = 0; i <= 17; i++) tp.push([0, 1.41 - 0.1 * (1 - Math.min(1, i / 3)), -1.12 - i * 0.114]);
    g.sweep(tp, (t) => 0.11 - 0.04 * t, { sides: 6, band: stripe(1), bones: (t, i) => tb(tp[i]) });
    g.on(I.tail3, [0, 1.41, -3.06], () => {
      const sp = [];
      for (let i = 0; i <= 22; i++) { const a = (i / 22) * TAU * 1.55, rr = 0.42 * (1 - (i / 22) * 0.84); sp.push([0, 0.42 - rr * Math.cos(a), -0.02 - rr * Math.sin(a)]); }
      g.sweep(sp, (t) => 0.075 - 0.055 * t, { sides: 5, band: (i) => (i % 3 === 1 ? DARK : PALE), capB: true });
    });
  }, { hide: 0.35 });
  return TG;
}

// tack for a beast the pit has broken in: blanket, girth, seat with a high pommel and cantle (body-bone space)
let TSADDLE = null;
function tigerSaddle() {
  if (TSADDLE) return TSADDLE;
  const g = new Geo({ ink: 0.026, smooth: true });
  for (const [z, w] of [[0.36, 0.05], [-0.16, 0.05]]) g.torus(1, w, 4, 16, { p: [0, 0.0, z], s: [z > 0 ? 0.36 : 0.27, z > 0 ? 0.46 : 0.38, 1], v: 0.12, ink: 0.6 });                 // girths
  g.loft([[0, 0.05, 0.52, 0.42, 1.06, 1], [0, 0.03, 0.28, 0.36, 1.12, 1], [0, 0.0, 0.04, 0.27, 1.3, 1], [0, 0.03, -0.24, 0.34, 1.12, 1]], { n: 9, sides: 12, v: 0.2, capA: false, capB: false, up: [0, 1, 0] });     // blanket
  g.sph(0.24, 10, 6, { p: [0, 0.36, 0.1], s: [0.95, 0.42, 1.35], v: 0.42 });
  g.torus(0.17, 0.045, 5, 12, { p: [0, 0.4, 0.4], r: [0.25, 0, 0], s: [1, 1.05, 1], v: 0.7 }, PI);
  g.torus(0.2, 0.05, 5, 12, { p: [0, 0.38, -0.2], r: [-0.3, 0, 0], s: [1, 1.15, 1], v: 0.7 }, PI);
  g.sph(0.05, 6, 5, { p: [0, 0.6, 0.45], v: 1.4, ink: 0.6 });
  for (const s of [-1, 1]) {
    g.sweep([[s * 0.3, 0.1, 0.14], [s * 0.37, -0.12, 0.16], [s * 0.38, -0.34, 0.16]], 0.022, { sides: 4, v: 0.1, ink: 0.5 });
    g.torus(0.075, 0.016, 4, 9, { p: [s * 0.385, -0.42, 0.16], r: [0, PI / 2, 0], v: 0.8, ink: 0.5 });      // stirrups
    for (let k = 0; k < 3; k++) g.cone(0.03, 0.1, 4, { p: [s * (0.33 + k * 0.015), 0.0 - k * 0.1, 0.44 - k * 0.24], r: [0, 0, -s * 1.7], v: 0.9, sm: false, ink: 0.5 });       // bone fringe
  }
  TSADDLE = g.build();
  return TSADDLE;
}

const T_KEYS = ['by', 'fx', 'hx', 'roll', 'headX', 'headY', 'jaw', 'ear', 'droop', 'lid', 'glow', 'flh', 'flk', 'frh', 'frk', 'hlh', 'hlk', 'hrh', 'hrk', 'splay', 'tailX', 'tailC', 'sway'];
function buildTiger(e, o) {
  const J = skinned(e, tigerModel());
  if (o.saddled) part(e, tigerSaddle(), J.body);
  const P = {}, T = {};
  for (const k of T_KEYS) P[k] = T[k] = 0;
  P.by = T_BODY; P.lid = 1; P.flh = P.frh = 0.26; P.flk = P.frk = -0.5; P.hlh = P.hrh = -0.5; P.hlk = P.hrk = 0.5;
  e.rigT = {
    body: J.body, fore: J.fore, hind: J.hind, head: J.head, jaw: J.jaw, eyes: J.eyes, ears: [J.earL, J.earR],
    twitch: [0, 0], twitchAt: rand(0.5, 3), blinkAt: rand(1, 4), halos: [0, 1].map(() => { const h = glowSprite(1, 0, ACCENT.eye.mid, false); gfx.scene.add(h); return h; }), was: [null, null],
    FL: { hip: J.FLh, kn: J.FLk }, FR: { hip: J.FRh, kn: J.FRk }, HL: { hip: J.HLh, kn: J.HLk }, HR: { hip: J.HRh, kn: J.HRk },
    tail: [J.tail0, J.tail1, J.tail2, J.tail3], P, T,
  };
  e.seat = { y: 0.78, z: 0.1 }; e.height = 1.9; e.gait = rand(0, 6); e.dieSide = chance(0.5) ? 1 : -1;
}

function animTiger(e, dt) {
  const r = e.rigT, P = r.P, T = r.T;
  const sp = e.alive ? e.speedNow : 0, run = clamp01((sp - 4.2) / 3.5), mov = clamp01(sp / 1.2);
  e.gait += dt * sp * lerp(3.6, 1.55, run);
  const ph = e.gait, A = lerp(0.42, 0.95, run) * mov;
  const leg = (off, rest, kneeRest, front) => {
    const s = Math.sin(ph + off), lift = Math.max(0, -Math.cos(ph + off));
    return [rest + s * A, kneeRest + (front ? -1 : 1) * lift * (0.5 + 0.5 * run) * mov];
  };
  const o = (w, g) => lerp(w, g, run);
  [T.flh, T.flk] = leg(o(0, 0), 0.26, -0.5, true);
  [T.frh, T.frk] = leg(o(PI, 0.6), 0.26, -0.5, true);
  [T.hrh, T.hrk] = leg(o(0.3, PI + 0.8), -0.5, 0.5, false);
  [T.hlh, T.hlk] = leg(o(PI + 0.3, PI + 0.2), -0.5, 0.5, false);
  const sn = Math.sin(ph);
  T.by = T_BODY - 0.05 * mov * Math.abs(sn) * (1 - run) + run * 0.12 * sn;
  T.fx = run * 0.18 * sn; T.hx = -run * 0.2 * sn;
  T.roll = 0; T.headX = -0.04 + Math.sin(e.t * 1.7) * 0.04 - run * 0.04; T.headY = 0;
  T.ear = -0.5 * run; T.droop = 0; T.lid = 0.92; T.glow = e.tamed ? 0.75 : 0.6;
  T.jaw = 0.1 + run * 0.25; T.tailX = 0.45 - run * 0.3; T.tailC = 0.14 - run * 0.08; T.sway = 0.28;
  if (e.alive && !e.tamed && G.player) T.headY = -clamp(angDiff(e.facing, e.toPlayer().ang), -0.75, 0.75);
  const a = e.atk;
  let rate = 16;
  T.splay = 0;
  if (!e.alive && e.slain) {           // flattened under the gladiator: legs flung wide, chin on the ground
    T.by = 0.5; T.roll = 0.07 * e.dieSide; T.fx = 0.05; T.hx = 0; T.splay = 1.12;
    T.flh = T.frh = -0.35; T.flk = T.frk = -0.25; T.hlh = T.hrh = 0.35; T.hlk = T.hrk = 0.35;
    T.headX = 0.12; T.headY = 0.3 * e.dieSide; T.jaw = 0.42; T.tailX = -0.12; T.tailC = -0.06; T.sway = 0.06;
    T.droop = 0.7; T.ear = -0.3; T.lid = 0; T.glow = 0;
    rate = 24;
  } else if (!e.alive) {
    const k = smooth(e.deadT / 0.5);
    T.roll = 1.45 * k * e.dieSide; T.by = lerp(T_BODY, 0.42, k); T.fx = T.hx = 0;
    T.flh = T.frh = 0.5; T.hlh = T.hrh = 0.3; T.flk = T.frk = -0.2; T.hlk = T.hrk = 0.3;
    T.jaw = 0.6; T.headX = 0.5; T.headY = 0; T.tailX = -0.1; T.tailC = -0.05; T.sway = 0;
    T.droop = 0.6; T.lid = 0; T.glow = 0;                               // the light goes out
  } else if (e.gift) {                 // saddled and waiting: it looks about, and paws the sand
    T.headY = Math.sin(e.t * 0.7) * 0.5; T.headX = Math.sin(e.t * 1.3) * 0.08; T.lid = 0.7; T.glow = 0.4; T.frh = 0.26 - Math.max(0, Math.sin(e.t * 0.9) - 0.8) * 3;
  } else if (e.dazeT > 0) {            // reeling: sunk on its haunches, head hanging
    T.by = 1.02 + Math.sin(e.t * 3) * 0.03; T.roll = Math.sin(e.t * 2.4) * 0.12; T.fx = 0.16; T.hx = 0;
    T.headX = 0.75; T.headY = Math.sin(e.t * 1.9) * 0.35; T.jaw = 0.45;
    T.flh = 0.5; T.frh = 0.1; T.flk = T.frk = -0.95; T.hlh = T.hrh = -0.8; T.hlk = T.hrk = 1.05;
    T.tailX = -0.15; T.tailC = -0.08; T.sway = 0.05;
    T.droop = 0.75; T.ear = -0.2; T.lid = 0.42 + Math.max(0, Math.sin(e.t * 2.7)) * 0.2; T.glow = 0.22 + Math.sin(e.t * 9) * 0.1;
  } else if (e.stunT > 0) {
    T.by = 1.2; T.roll = Math.sin(e.t * 16) * 0.05; T.headX = 0.5; T.jaw = 0.4; T.ear = -0.6; T.droop = 0.4; T.lid = 0.25;
  } else if (e.leap) {                 // stretched out in the air
    T.flh = T.frh = -1.25; T.flk = T.frk = -0.15; T.hlh = T.hrh = 0.95; T.hlk = T.hrk = 0.25;
    T.fx = -0.2; T.hx = -0.12; T.jaw = 0.95; T.headX = -0.2; T.ear = -1.1; T.lid = 1.1; T.glow = 1.2; T.tailX = 0.1; T.tailC = 0.02; T.by = T_BODY;
    rate = 26;
  } else if (a) {
    const k = smooth(clamp01(a.t / a.windup)), s = a.struck ? clamp01((a.t - a.windup) / a.recover) : 0;
    if (a.anim === 'pounce') {        // crouch, chest to the floor, tail lashing
      T.by = T_BODY - 0.42 * k; T.fx = 0.28 * k; T.hx = 0.1 * k; T.roll = Math.sin(e.t * 24) * 0.05 * k;
      T.flh = T.frh = 0.26 + 0.5 * k; T.flk = T.frk = -0.5 - 0.75 * k; T.hlh = T.hrh = -0.5 - 0.45 * k; T.hlk = T.hrk = 0.5 + 0.7 * k;
      T.ear = -1.1 * k; T.lid = 1 + 0.12 * k; T.glow = 0.6 + 0.8 * k * k;       // ears flat, eyes flaring: it is about to spring
      T.headX = -0.25 * k; T.jaw = 0.2 + 0.3 * k; T.tailX = 0.7; T.sway = 0.9;
    } else {                           // rear up, then rake down
      const R = a.variant > 0;
      T.ear = -1.0; T.lid = 1.08; T.glow = 1;
      if (!a.struck) {
        T.fx = -0.32 * k; T.by = T_BODY + 0.08 * k; T.headX = -0.2 * k; T.jaw = 0.25 + 0.65 * k;
        if (R) { T.frh = 0.26 - 1.75 * k; T.frk = -0.5 - 0.5 * k; } else { T.flh = 0.26 - 1.75 * k; T.flk = -0.5 - 0.5 * k; }
      } else {
        const c = 1 - smooth(s);
        T.fx = 0.16 * c; T.headX = 0.3 * c; T.jaw = 0.08;
        if (R) { T.frh = 0.26 + 0.5 * c; T.frk = -0.2; } else { T.flh = 0.26 + 0.5 * c; T.flk = -0.2; }
        rate = 34;
      }
    }
  }
  for (const k of T_KEYS) P[k] = damp(P[k], T[k], rate, dt);
  r.body.position.y = P.by; r.body.rotation.z = P.roll;
  r.fore.rotation.x = P.fx; r.hind.rotation.x = P.hx;
  r.head.rotation.set(P.headX, P.headY, 0); r.jaw.rotation.x = P.jaw;
  r.FL.hip.rotation.x = P.flh; r.FL.kn.rotation.x = P.flk; r.FR.hip.rotation.x = P.frh; r.FR.kn.rotation.x = P.frk;
  r.HL.hip.rotation.x = P.hlh; r.HL.kn.rotation.x = P.hlk; r.HR.hip.rotation.x = P.hrh; r.HR.kn.rotation.x = P.hrk;
  r.FL.hip.rotation.z = r.HL.hip.rotation.z = P.splay; r.FR.hip.rotation.z = r.HR.hip.rotation.z = -P.splay;
  for (let i = 0; i < 4; i++) {
    r.tail[i].rotation.x = i === 0 ? P.tailX : P.tailC;
    r.tail[i].rotation.y = Math.sin(e.t * 2.6 - i * 0.8) * P.sway * (i === 0 ? 0.5 : 1);
  }
  e.seatBob = P.by - T_BODY;
  tigerFace(e, dt);
}

// Ears that flick and pin back, eyes that blink, and the light in them: a halo on each eye, seen only while
// the eye itself can be, and two streaks of light left hanging in the air by a leap.
let EYE = null;
const _eye = new THREE.Vector3(), _look = new THREE.Vector3();
function tigerFace(e, dt) {
  const r = e.rigT, P = r.P;
  if (!EYE) EYE = eyeSpot();
  r.twitchAt -= dt; r.blinkAt -= dt;
  if (r.twitchAt < 0) { r.twitchAt = rand(0.8, 3.5); r.twitch[chance(0.5) ? 0 : 1] = 1; }
  if (r.blinkAt < -0.09) r.blinkAt = rand(1.8, 5);
  r.ears.forEach((b, i) => {
    const s = i ? -1 : 1, w = r.twitch[i] = Math.max(0, r.twitch[i] - dt * 5);
    b.rotation.set(P.ear * 0.75 + Math.sin(w * 9) * w * 0.3, s * (P.ear * 0.35 + P.droop * 0.3), -s * (P.droop * 0.75 - P.ear * 0.3 + Math.sin(w * 14) * w * 0.2));
  });
  const shut = r.blinkAt < 0 && e.alive && !e.atk && !e.leap;
  r.eyes.scale.set(1, Math.max(0.001, shut ? 0.08 : P.lid), P.lid < 0.05 ? 0.001 : 1);
  e.sync(); r.eyes.updateWorldMatrix(true, false);
  const m = r.eyes.matrixWorld, S = e.size, streak = !!e.leap && e.alive;
  for (let i = 0; i < 2; i++) {
    const s = i ? -1 : 1, h = r.halos[i];
    _eye.set(EYE.p[0] * s, EYE.p[1], EYE.p[2]).applyMatrix4(m);
    _look.set(EYE.n[0] * s, EYE.n[1], EYE.n[2]).transformDirection(m);
    const seen = smooth(clamp01((_look.dot(ISO_DIR) + 0.05) / 0.5));
    h.material.opacity = shut ? 0 : seen * Math.min(1, Math.max(0, P.glow)) * (0.72 + Math.sin(e.t * 5.3 + i) * 0.06);
    h.visible = h.material.opacity > 0.01;
    h.scale.setScalar((0.8 + 0.5 * P.glow) * S);
    h.position.copy(_eye).addScaledVector(ISO_DIR, 0.3 * S);          // clear of the brow and the muzzle
    // the streaks: motes strung between where the eye was and where it is
    const w = r.was[i];
    if (streak && w) for (let k = 0; k < 4; k++) FX.spawn(lerp(w.x, _eye.x, k / 4), lerp(w.y, _eye.y, k / 4), lerp(w.z, _eye.z, k / 4), 0, 0, 0, 0.3, 0.1 * S, 1, 0, -50, ACCENT.eye.core, ACCENT.eye.deep);
    r.was[i] = streak ? (w || new THREE.Vector3()).copy(_eye) : null;
  }
}

function startLeap(e, dist, dmg) {
  const dur = clamp(dist / 18, 0.28, 0.72);
  e.leap = { t: 0, dur, speed: dist / dur, ang: e.facing, hit: new Set(), dmg };
  e.vy = 12 * dur + 1.5; e.grounded = false;        // comes down as the leap ends
  FX.dust(e.x, e.z, 8, e.y + 0.1, 5);
}
function tickLeap(e, dt, ridden) {
  const L = e.leap;
  L.t += dt;
  e.advance(L.speed, dt, L.ang);
  if (ridden) trample(e, L.hit, L.dmg, { kb: 14 });
  else if (!L.hit.size && hurtPlayerCircle(e.x + Math.cos(L.ang) * 0.6, e.z + Math.sin(L.ang) * 0.6, e.r + 0.35, L.dmg, { kb: 13, y: e.y, height: 2, attacker: e, src: 'melee' })) L.hit.add(e);
  if ((L.t >= L.dur && e.grounded) || L.t > L.dur + 0.5) { e.leap = null; FX.dust(e.x, e.z, 8, e.y + 0.1, 4); Audio.play('land'); }
}
function tigerSwipe(e) {
  const reach = 2.2 + e.r;
  const tele = FX.teleCone(e.x, e.z, e.facing, 2.0, reach, 0.42, { follow: e, followAng: true, y: e.y });
  e.startAttack({
    anim: 'swipe', windup: 0.42, recover: 0.42, tele, track: 4, cd: 1.3, variant: chance(0.5) ? 1 : -1,
    during(en, dt, k) { if (k > 0.5) en.advance(3.5, dt); },
    strike(en) {
      Audio.play('heavySwing');
      FX.slash(en.x, en.y + 1.0, en.z, en.facing, reach, 2.0, { dir: en.atk.variant, opacity: 0.7 });
      hurtPlayerArc(en.x, en.z, en.facing, reach, 2.0, 15 * en.dmgMul, { kb: 9, y: en.y, attacker: en, src: 'melee' });
    },
  });
}
function tigerPounce(e, P) {
  const len = clamp(P.d + 2.5, 6, 13);
  const tele = FX.teleLine(e.x, e.z, e.facing, len, 1.7, 0.72, { follow: e, followAng: true, y: e.y });
  Audio.play('growl');
  e.startAttack({
    anim: 'pounce', windup: 0.72, recover: 0.6, tele, track: 5, cd: 2.4, variant: 1,
    during(en, dt, k) { en.atk.track = k > 0.7 ? 0 : 5; },
    strike(en) { startLeap(en, len - 1.2, 20 * en.dmgMul); en.atk.recover = en.leap.dur + 0.4; Audio.play('roar'); },
    after(en, dt) { if (en.leap) tickLeap(en, dt, false); },
  });
}

TYPES.tiger = {
  id: 'tiger', name: 'Void Tiger', r: 0.95, mass: 5, height: 1.9, hp: 96, speed: 5.4, credits: 18, mount: true, dash: 'Pounce', kbMul: 0.8,
  build: buildTiger,
  ai(e, dt) {
    e.cd -= dt;
    const P = e.toPlayer(), ready = e.cd <= 0.5;
    // prowl in a wide circle, then close and strike
    stalk(e, dt, { range: ready ? 2.6 : 6.5, speedMul: ready ? 0.95 : 0.6, turn: 7, weave: 0.25 });
    if (e.cd > 0 || !e.canAttack()) return;
    if (P.d < 3.4 && facingPlayer(e, P, 0.7)) tigerSwipe(e);
    else if (P.d > 4 && P.d < 12.5 && facingPlayer(e, P, 0.35)) tigerPounce(e, P);
  },
  onHurt(e) { if (e.stunT > 0 && e.leap) { e.leap = null; if (e.atk) e.endAttack(1.2); } },
  onDaze(e) { e.leap = null; },
  onTame(e) { e.leap = null; },
  ride(e, dt, mv, input, rider) {
    e.rideCd -= dt; e.dashCd -= dt;
    if (e.leap) { tickLeap(e, dt, true); return; }
    if (e.atk) e.tickAttack(dt);
    steer(e, dt, mv, 9.4, 9);
    if ((input.attack || input.attackHeld) && e.rideCd <= 0 && !e.atk) {
      e.rideCd = 0.5; e.side = -(e.side || 1);
      e.startAttack({ anim: 'swipe', windup: 0.12, recover: 0.26, track: 0, cd: 0, variant: e.side, strike(en) { mountStrike(en, rider, 2.3, 2.3, 30, { kb: 11, dir: en.atk.variant }); } });
    }
    if (input.roll && e.dashCd <= 0) {
      e.dashCd = 1.8;
      if (e.atk) e.endAttack(0);
      startLeap(e, 8.5, riderDmg(rider, 42)); Audio.play('roar');
    }
  },
  animate: animTiger,
  dispose(e) { for (const h of e.rigT.halos) { gfx.scene.remove(h); h.material.dispose(); } },
  loot: () => (chance(0.3) ? { vial: true } : {}),
};

// ================================================================ LAND SHARK
// An eyeless burrower with a long pale skull-dome. It hunts as a fin through
// the floor; it can only be hurt while it is out of the ground.
let SG = null;
const S_BODY = 0.9, S_SINK = 1.75;
function sharkModel() {
  if (SG) return SG;
  const table = [
    ['body', null, 0, S_BODY, 0], ['head', 'body', 0, 1.0, 0.95], ['jaw', 'head', 0, 0.68, 0.75], ['fin', 'body', 0, 1.72, -0.55],
    ['t1', 'body', 0, 0.9, -1.42], ['t2', 't1', 0, 0.9, -2.34],
    ['cl', 'body', 0.78, 0.6, 0.72], ['cr', 'body', -0.78, 0.6, 0.72],
  ];
  const HIDE = 0.13, BONE = 0.86;
  SG = model(table, 0.034, (g, I, B) => {
    // ---- hull: a humped, barrel-chested trunk running into two tail links ----
    const K = [[-3.2, 0.93, 0.09], [-2.6, 0.92, 0.17], [-2.0, 0.92, 0.27], [-1.45, 0.94, 0.42], [-0.9, 1.0, 0.66], [-0.3, 1.05, 0.86], [0.3, 1.07, 0.95], [0.85, 1.03, 0.86], [1.25, 1.03, 0.72]];
    const tail = chainZ([I.body, I.t1, I.t2], [-1.42, -2.34], 0.2);
    let m0 = g.count;
    g.loft(K.map(([z, y, r]) => [0, y, z, r, 0.86, 1.0]), { n: 33, sides: 14, v: HIDE, capA: true, capB: true, up: [0, 1, 0], bones: (p) => (p[2] > 1.05 ? [I.body, I.head, clamp01((p[2] - 1.05) / 0.3)] : tail(p)) });
    // countershaded, with old raking scars down the flanks
    g.paint((x, y, z, nx, ny) => {
      const edge = 0.8 + 0.07 * Math.sin(z * 7) + 0.05 * Math.sin(z * 17 + 1);
      if (y < edge && ny < 0.35) return 0.74;
      if (Math.abs(nx) > 0.35 && ny < 0.8 && z < 0.2 && z > -1.7 && Math.sin((z + y * 0.55) * 13) > 0.86) return 0.42;
      return undefined;
    }, m0);
    // gills: four flaring slashes behind the skull
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) {
      const z = 0.92 - k * 0.17, pts = [];
      for (let j = 0; j <= 4; j++) { const a = 0.95 + j * 0.3; pts.push([s * Math.sin(a) * 0.97, 1.05 + Math.cos(a) * 0.83, z - 0.1 * Math.sin((j / 4) * PI)]); }
      g.sweep(pts, (t) => 0.05 * Math.sin(PI * (0.12 + 0.76 * t)), { sides: 5, v: 0.03, bone: I.body, ink: 0 });
      g.sweep(pts.map(([x, y, q]) => [x * 1.02, y, q - 0.055]), (t) => 0.026 * Math.sin(PI * (0.12 + 0.76 * t)) + 0.004, { sides: 4, v: 0.7, bone: I.body, ink: 0 });
    }
    // ---- head: a wedge under a helm of naked bone ----
    m0 = g.count;
    g.loft([[0, 1.03, 1.1, 0.74, 0.86, 1.0], [0, 1.08, 1.5, 0.66, 0.78, 1.06], [0, 1.17, 1.95, 0.5, 0.7, 1.1], [0, 1.3, 2.35, 0.3, 0.7, 1.1], [0, 1.4, 2.6, 0.12, 0.8, 1.0]],
      { n: 13, sides: 12, v: HIDE, capB: true, up: [0, 1, 0], bones: (p) => (p[2] < 1.35 ? [I.body, I.head, clamp01((p[2] - 1.05) / 0.3)] : I.head) });
    g.paint((x, y, z, nx, ny) => (ny < -0.45 ? 0.05 : undefined), m0);                   // the roof of the mouth
    g.loft([[0, 1.52, 0.72, 0.5, 0.28, 1.0], [0, 1.58, 1.15, 0.62, 0.3, 1.0], [0, 1.52, 1.6, 0.58, 0.3, 1.0], [0, 1.49, 2.05, 0.42, 0.3, 1.0], [0, 1.51, 2.45, 0.24, 0.36, 1.0], [0, 1.48, 2.7, 0.08, 0.6, 1.0]],
      { n: 16, sides: 10, v: [0.7, BONE], capA: true, capB: true, up: [0, 1, 0], bone: I.head });                                                    // the bone helm
    g.sweep([[0, 1.68, 0.7], [0, 1.78, 1.15], [0, 1.7, 1.65], [0, 1.62, 2.1], [0, 1.6, 2.5]], (t) => 0.06 - 0.035 * t, { sides: 5, v: 0.95, bone: I.head, ink: 0.6 });   // its keel
    for (const s of [-1, 1]) {
      // horns swept back off the brow, and three lamplit pits where eyes should be
      for (let k = 0; k < 3; k++) {
        const z = 0.95 + k * 0.3, x = 0.56 - k * 0.06, h = 0.62 - k * 0.17;
        g.sweep([[s * x, 1.5, z], [s * (x + 0.2), 1.62, z - 0.18], [s * (x + 0.3), 1.8, z - 0.18 - h * 0.6], [s * (x + 0.24), 1.98, z - 0.18 - h]], (t) => (0.085 - k * 0.014) * (1 - t) + 0.006, { sides: 5, v: [0.6, 0.98], bone: I.head });
        g.sph(0.055 - k * 0.008, 6, 5, { p: [s * (0.615 - k * 0.12), 1.36 + k * 0.03, 1.5 + k * 0.32], s: [0.6, 0.8, 1.3], v: 3.2, bone: I.head, ink: 0.6 });
      }
      // upper teeth: long, curved, splayed out over the lip so they read from above
      for (let k = 0; k < 7; k++) {
        const u = k / 6, z = 1.32 + u * 1.12, w = lerp(0.66, 0.2, u * u), y = lerp(0.86, 1.2, u), L = 0.4 + 0.16 * Math.sin(u * PI);
        g.sweep([[s * w, y + 0.06, z], [s * (w + 0.1), y - L * 0.45, z + 0.05], [s * (w + 0.06), y - L, z + 0.02]], (t) => 0.06 * (1 - t) + 0.004, { sides: 5, v: 0.97, bone: I.head, ink: 0.7 });
      }
    }
    // ---- the lower jaw: deep, underslung, bristling ----
    g.on(I.jaw, B.jaw, () => {
      const m1 = g.count;
      g.loft([[0, 0.0, -0.25, 0.42, 0.7, 1.2], [0, -0.1, 0.35, 0.54, 0.55, 1.16], [0, -0.1, 0.95, 0.48, 0.5, 1.12], [0, -0.02, 1.45, 0.3, 0.55, 1.1], [0, 0.1, 1.76, 0.12, 0.8, 1.0]], { n: 13, sides: 11, v: 0.62, capA: true, capB: true, up: [0, 1, 0] });
      g.paint((x, y, z, nx, ny) => (ny > 0.55 ? 0.03 : undefined), m1);
      g.loft([[0, 0.14, 0.1, 0.18, 0.4, 1.3], [0, 0.2, 0.7, 0.2, 0.35, 1.2], [0, 0.26, 1.2, 0.1, 0.4, 1.1]], { n: 6, sides: 7, v: 0.36, capA: true, capB: true, up: [0, 1, 0], ink: 0.6 });         // tongue
      for (const s of [-1, 1]) for (let k = 0; k < 7; k++) {
        const u = k / 6, z = 0.3 + u * 1.32, w = lerp(0.6, 0.12, u * u), L = 0.34 + 0.16 * Math.sin(u * PI);
        g.sweep([[s * w, 0.02 + u * 0.08, z], [s * (w + 0.08), 0.02 + L * 0.5, z + 0.03], [s * (w + 0.02), 0.04 + L, z]], (t) => 0.055 * (1 - t) + 0.004, { sides: 5, v: 0.97, ink: 0.7 });
      }
      for (const s of [-1, 1]) g.sweep([[s * 0.2, -0.36, 0.5], [s * 0.24, -0.62, 0.42], [s * 0.2, -0.8, 0.25]], (t) => 0.05 * (1 - t) + 0.006, { sides: 4, v: [0.4, 0.8] });                     // chin barbels
    });
    // ---- the dorsal: a tall, torn sail strung on spines ----
    g.on(I.fin, B.fin, () => {
      const sh = new THREE.Shape();                    // x: forward, y: up
      sh.moveTo(0.62, -0.12); sh.quadraticCurveTo(0.25, 0.55, -0.35, 1.42); sh.lineTo(-0.36, 1.05); sh.lineTo(-0.52, 1.12); sh.lineTo(-0.5, 0.7);
      sh.lineTo(-0.72, 0.72); sh.lineTo(-0.62, 0.34); sh.lineTo(-0.86, 0.26); sh.lineTo(-0.6, -0.14); sh.lineTo(0.62, -0.12);
      const m1 = g.count;
      g.extrude(sh, 0.05, { p: [0.025, 0, 0], r: [0, -PI / 2, 0], v: 0.16, sm: false }, 'sharksail');
      g.paint((x, y) => (y > S_BODY + 1.55 ? 0.5 : undefined), m1);
      for (const [a, b] of [[[0, 0.0, 0.42], [0, 1.4, -0.34]], [[0, 0.0, 0.12], [0, 1.1, -0.5]], [[0, 0.0, -0.18], [0, 0.72, -0.7]], [[0, 0.0, -0.44], [0, 0.27, -0.85]]]) {
        g.sweep([a, [0, (a[1] + b[1]) / 2 - 0.02, (a[2] + b[2]) / 2 + 0.05], b], (t) => 0.05 * (1 - t) + 0.01, { sides: 5, v: [0.3, 0.92], ink: 0.6 });
      }
    });
    // somebody's spear, still in it
    g.seg([-0.42, 1.55, -0.75], [-1.05, 2.45, -1.2], 0.03, 0.026, 5, { v: 0.32, bone: I.body }); g.seg([-1.05, 2.45, -1.2], [-1.12, 2.5, -1.12], 0.026, 0.004, 4, { v: 0.5, bone: I.body });
    // ---- tail: small raked fins, then a tall crescent fluke ----
    for (const [z, h, bn] of [[-1.55, 0.42, 't1'], [-1.95, 0.34, 't1'], [-2.3, 0.26, 't2']]) g.cone(0.15, h, 4, { p: [0, 1.1 + h * 0.4, z - 0.06], r: [-0.65, PI / 4, 0], s: [0.22, 1, 1.2], v: [HIDE, 0.6], sm: false, bone: I[bn] });
    {
      const sh = new THREE.Shape();
      sh.moveTo(0.3, 0.05); sh.quadraticCurveTo(-0.15, 0.4, -0.55, 1.2); sh.quadraticCurveTo(-0.42, 0.5, -0.36, 0.1); sh.quadraticCurveTo(-0.4, -0.25, -0.6, -0.72); sh.quadraticCurveTo(-0.1, -0.35, 0.3, -0.05);
      const m1 = g.count;
      g.extrude(sh, 0.06, { p: [0.03, 0.93, -3.0], r: [0, -PI / 2, 0], v: 0.14, sm: false, bone: I.t2 }, 'sharkfluke');
      g.paint((x, y, z) => (z < -3.32 ? 0.55 : undefined), m1);
    }
    // ---- digging arms: thick, short, four hooked claws each ----
    for (const s of [-1, 1]) {
      const n = s > 0 ? 'cl' : 'cr';
      g.on(I[n], B[n], () => {
        g.loft([[-s * 0.16, 0.12, -0.02, 0.3, 1, 1], [s * 0.2, 0.02, 0.06, 0.26, 1, 1], [s * 0.44, -0.14, 0.18, 0.19, 1, 1], [s * 0.5, -0.36, 0.38, 0.17, 1, 1.15], [s * 0.5, -0.5, 0.52, 0.15, 0.8, 1.5]], { n: 11, sides: 8, v: HIDE + 0.02, capA: true, capB: true });
        for (const k of [-1.5, -0.5, 0.5, 1.5]) g.sweep([[s * 0.5 + k * 0.12, -0.46, 0.58], [s * 0.5 + k * 0.15, -0.42, 0.82], [s * 0.5 + k * 0.16, -0.58, 1.0]], (t) => 0.056 * (1 - t) + 0.004, { sides: 5, v: 0.95, ink: 0.7 });
        g.sweep([[s * 0.3, 0.12, 0], [s * 0.5, 0.3, -0.2], [s * 0.56, 0.42, -0.45]], (t) => 0.08 * (1 - t) + 0.006, { sides: 4, v: [HIDE, 0.7] });                                                             // elbow blade
      });
    }
  }, { hide: 0.75, gloss: (v) => (v < 0.4 ? 0.7 : 0.35) });
  return SG;
}

function buildShark(e) {
  const J = skinned(e, sharkModel());
  e.rigS = { body: J.body, head: J.head, jaw: J.jaw, fin: J.fin, t1: J.t1, t2: J.t2, cl: J.cl, cr: J.cr, pitch: 0, jawA: 0.12, roll: 0 };
  e.seat = { y: 0.98, z: 0.05 }; e.height = 1.9; e.dieSide = chance(0.5) ? 1 : -1;
  e.depth = 0; e.mode = 'surfaced'; e.wakeT = 0;
}

function sharkMode(e, mode, t) {
  e.mode = mode; e.modeT = t;
  const under = mode === 'burrow' || mode === 'under';
  e.untargetable = under; e.noCollide = under;
}
function wake(e, dt, n) {
  e.wakeT -= dt;
  if (e.wakeT > 0) return;
  e.wakeT = 0.05;
  const bx = e.x - Math.cos(e.facing) * 0.6, bz = e.z - Math.sin(e.facing) * 0.6;
  FX.dust(bx, bz, n, e.y + 0.05, 2.5);
  if (chance(0.3)) FX.debris(bx, e.y + 0.1, bz, 1, [0.25, 0.55]);
}
function animShark(e, dt) {
  const r = e.rigS, m = e.mode, a = e.atk;
  let depthT = m === 'burrow' ? 1 : m === 'under' ? 1.5 : m === 'dive' ? 1.1 : 0, pitch = 0, jaw = 0.2 + Math.sin(e.t * 2) * 0.05, roll = 0;
  let sway = 0.26, swayF = 5 + e.speedNow * 0.8, paddle = 0, rate = 5.5;
  if (e.tamed) depthT = e.rush ? 0.7 : 0.4;
  if (a && a.anim === 'rush') depthT = 0.8;
  if (!e.alive && e.slain) { roll = 0.06 * e.dieSide; depthT = 0.16; pitch = 0.1; jaw = 0.75; sway = 0.04; swayF = 2; rate = 20; }          // driven into the ground where it lay
  else if (!e.alive) { roll = 1.2 * smooth(e.deadT / 0.6) * e.dieSide; depthT = 0; jaw = 0.8; sway = 0; }
  else if (m === 'air') { pitch = clamp(-e.vy * 0.085, -1.1, 0.45); jaw = 1.0; sway = 0.5; swayF = 14; rate = 16; }
  else if (e.dazeT > 0) { roll = Math.sin(e.t * 2.2) * 0.14; jaw = 0.5 + Math.sin(e.t * 3) * 0.1; sway = 0.12; swayF = 2.5; depthT = 0; }
  else if (e.stunT > 0) { roll = 0.45 * e.dieSide; jaw = 0.6; sway = 0.5; swayF = 16; depthT = 0; rate = 12; }
  else if (a && a.anim === 'bite') {
    const k = smooth(clamp01(a.t / a.windup));
    if (!a.struck) { jaw = 0.2 + 0.95 * k; pitch = -0.22 * k; } else { jaw = 0.02; pitch = 0.12; }
  } else if (m === 'surfaced' || e.tamed) paddle = clamp01(e.speedNow / 2);
  e.depth = damp(e.depth, depthT, rate, dt);
  r.pitch = damp(r.pitch, pitch, 12, dt); r.roll = damp(r.roll, roll, 8, dt);
  r.jawA = damp(r.jawA, jaw, a && a.struck ? 40 : 14, dt);
  const w = Math.sin(e.t * swayF);
  r.body.position.y = S_BODY - e.depth * S_SINK;
  r.body.rotation.set(r.pitch, -w * sway * 0.16, r.roll);
  r.jaw.rotation.x = r.jawA * 0.8; r.head.rotation.x = -r.jawA * 0.22;      // the whole skull lifts as the jaw drops
  r.head.rotation.y = w * sway * 0.12; r.fin.rotation.z = -w * sway * 0.35;
  r.t1.rotation.y = w * sway; r.t2.rotation.y = Math.sin(e.t * swayF - 0.9) * sway * 1.4;
  r.cl.rotation.x = Math.sin(e.t * 7) * 0.55 * paddle; r.cr.rotation.x = -Math.sin(e.t * 7) * 0.55 * paddle;
  e.seatBob = -e.depth * S_SINK;
}

// thrown out of the ground and left helpless for a moment
function sharkBeach(e, stun) {
  if (e.atk) e.endAttack(1.2);
  e.rush = null;
  sharkMode(e, 'surfaced', 4.6);
  e.stunT = stun;
  FX.debris(e.x, e.y + 0.4, e.z, 12, [0.2, 0.6]); FX.dust(e.x, e.z, 12, e.y + 0.1, 6);
  FX.shake(0.7); Audio.play('heavyHit'); Crowd.cheer(0.25);
  FX.text(e.x, e.y + 2.6, e.z, 'BEACHED', 'word');
}
function sharkRush(e) {
  const len = 15;
  const tele = FX.teleLine(e.x, e.z, e.facing, len, 2.0, 0.85, { follow: e, followAng: true, y: e.y });
  Audio.play('rumble');
  e.startAttack({
    anim: 'rush', windup: 0.85, recover: 1.3, tele, track: 4.5, cd: 0.6,
    during(en, dt, k) { en.atk.track = k > 0.75 ? 0 : 4.5; wake(en, dt, 2); },
    strike(en) { en.rush = { t: 0, dur: len / 19, hit: new Set() }; Audio.play('whoosh'); },
    after(en, dt) {
      const r = en.rush;
      if (!r) return;
      r.t += dt;
      const blocked = en.advance(19, dt);
      wake(en, dt, 4);
      const c = Math.cos(en.facing), s = Math.sin(en.facing);
      // the fin can be jumped
      if (!r.hit.size && hurtPlayerCircle(en.x + c * 1.1, en.z + s * 1.1, 1.35, 20 * en.dmgMul, { ground: true, height: 0.95, y: en.y, kb: 14, attacker: en, src: 'melee' })) r.hit.add(en);
      if (blocked) sharkBeach(en, 2.4);                       // rams the wall
      else if (r.t >= r.dur) { en.rush = null; en.atk.recover = en.atk.t - en.atk.windup + 0.25; }
    },
  });
}
function sharkBreach(e) {
  const t0 = G.player.mount || G.player;
  const spot = { x: t0.x, z: t0.z }, y = Terrain.heightAt(t0.x, t0.z);
  const tele = FX.teleCircle(spot.x, spot.z, 2.7, 1.2, { follow: spot, y });
  Audio.play('rumble');
  sharkMode(e, 'under', 9);
  e.startAttack({
    anim: 'breach', windup: 1.2, recover: 0.3, tele, cd: 0.6,
    during(en, dt, k) {
      const t = G.player.mount || G.player;
      if (k < 0.62) { spot.x = damp(spot.x, t.x, 7, dt); spot.z = damp(spot.z, t.z, 7, dt); }
      en.x = damp(en.x, spot.x, 6, dt); en.z = damp(en.z, spot.z, 6, dt);          // slides beneath its mark
      if (chance(dt * 28)) FX.dust(spot.x + rand(-2, 2), spot.z + rand(-2, 2), 1, y + 0.05, 2);
    },
    strike(en) {
      en.x = spot.x; en.z = spot.z;
      sharkMode(en, 'air', 9);
      en.depth = 0.85; en.vy = 12.5; en.grounded = false;
      FX.ring(spot.x, spot.z, 0.5, 3.2, 0.35, { y }); FX.debris(spot.x, y + 0.2, spot.z, 14, [0.2, 0.6]); FX.dust(spot.x, spot.z, 16, y + 0.1, 7);
      FX.shake(0.9); Audio.play('heavyHit'); Audio.play('roar');
      hurtPlayerCircle(spot.x, spot.z, 2.7, 30 * en.dmgMul, { kb: 15, y, height: 2.6, attacker: en, src: 'melee' });
      en.endAttack(0.6);
    },
  });
}
function sharkBite(e) {
  const reach = 2.6 + e.r;
  const tele = FX.teleCone(e.x, e.z, e.facing, 1.5, reach, 0.6, { follow: e, followAng: true, y: e.y });
  e.startAttack({
    anim: 'bite', windup: 0.6, recover: 0.6, tele, track: 2.2, cd: 1.5,
    during(en, dt, k) { if (k > 0.6) en.advance(5, dt); },
    strike(en) { Audio.play('heavyHit'); FX.shake(0.3); hurtPlayerArc(en.x, en.z, en.facing, reach, 1.5, 24 * en.dmgMul, { kb: 13, y: en.y, attacker: en, src: 'melee' }); },
  });
}

TYPES.shark = {
  id: 'shark', name: 'Land Shark', r: 1.25, mass: 8, height: 1.9, hp: 150, speed: 5.2, credits: 26, mount: true, dash: 'Rush',
  noHop: true, poise: true, kbMul: 0.5, stunMul: 0.6,
  build: buildShark,
  init(e, o) {
    if (o.y !== undefined) sharkMode(e, 'air', 9);          // dropped in from above
    else { sharkMode(e, 'burrow', rand(1.6, 3)); e.depth = 1; }
  },
  ai(e, dt) {
    e.cd -= dt; e.modeT -= dt;
    const P = e.toPlayer();
    if (e.mode === 'burrow') {                // circles like a fin through water
      const want = 8.5, a = P.ang + (P.d > want + 1.5 ? 0.35 : P.d < want - 1.5 ? 2.2 : PI / 2) * e.strafe;
      e.face(a, 3.2, dt);
      e.advance(e.speed, dt);
      wake(e, dt, 1);
      if (e.modeT <= 0 && e.canAttack()) {
        e.modeT = rand(2.2, 3.6);
        if (P.d > 5 && chance(0.5)) { e.facing = P.ang; sharkRush(e); } else sharkBreach(e);
      }
    } else if (e.mode === 'under') {          // a breach that was interrupted
      sharkMode(e, 'burrow', rand(1, 2));
    } else if (e.mode === 'air') {
      if (e.grounded) {
        sharkMode(e, 'surfaced', 4.6); e.cd = 0.6;
        FX.dust(e.x, e.z, 14, e.y + 0.1, 6); FX.shake(0.5); Audio.play('heavyHit');
      }
    } else if (e.mode === 'surfaced') {       // hauls itself after its prey: this is the time to strike
      e.face(P.ang, 2.6, dt);
      if (P.d > 2.6) e.advance(2.5, dt);
      if (e.cd <= 0 && P.d < 3.9 && facingPlayer(e, P, 0.6) && e.canAttack()) sharkBite(e);
      else if (e.modeT <= 0) { sharkMode(e, 'dive', 0.7); Audio.play('rumble'); }
    } else {                                  // dive
      e.advance(3, dt); wake(e, dt, 2);
      if (e.modeT <= 0) sharkMode(e, 'burrow', rand(1.8, 3.2));
    }
  },
  onDaze(e) { e.rush = null; sharkMode(e, 'surfaced', 3); },
  onTame(e) { e.rush = null; sharkMode(e, 'surfaced', 0); },
  ride(e, dt, mv, input, rider) {
    e.rideCd -= dt; e.dashCd -= dt;
    if (e.rush) {
      const r = e.rush;
      r.t += dt;
      const blocked = e.advance(19, dt);
      wake(e, dt, 4);
      trample(e, r.hit, r.dmg, { kb: 16 });
      if (blocked || r.t >= r.dur) e.rush = null;
      return;
    }
    if (e.atk) e.tickAttack(dt);
    if (steer(e, dt, mv, 8.2, 4.6) > 0.15) wake(e, dt, 2);
    if ((input.attack || input.attackHeld) && e.rideCd <= 0 && !e.atk) {
      e.rideCd = 0.75;
      e.startAttack({ anim: 'bite', windup: 0.16, recover: 0.3, track: 0, cd: 0, strike(en) { mountStrike(en, rider, 2.7, 1.7, 40, { kb: 15, stun: 0.5 }); } });
    }
    if (input.roll && e.dashCd <= 0) {
      e.dashCd = 2.6;
      if (e.atk) e.endAttack(0);
      e.rush = { t: 0, dur: 0.55, hit: new Set(), dmg: riderDmg(rider, 36) };
      Audio.play('whoosh'); FX.shake(0.3);
    }
  },
  animate: animShark,
  loot: () => (chance(0.45) ? { vial: true } : {}),
};

// ================================================================ WIDOW (giant spider)
// Eight needle legs on two-bone IK, a ribbed abdomen with a pale hourglass,
// and sometimes a rider on its back throwing spears.
let WG = null, WSADDLE = null;
const L1 = 1.5, L2 = 2.0, W_BODY = 1.05;
const LEG_ANG = [0.5, 1.12, 1.9, 2.6], LEG_R = [2.55, 2.4, 2.35, 2.6];
const legHip = (i) => { const s = i < 4 ? 1 : -1, k = i % 4; return [s * 0.46, -0.02, 0.62 - k * 0.3]; };
function spiderModel() {
  if (WG) return WG;
  const table = [['body', null, 0, W_BODY, 0], ['abd', 'body', 0, 1.13, -0.5], ['mL', 'body', 0.2, 0.93, 0.85], ['mR', 'body', -0.2, 0.93, 0.85]];
  for (let i = 0; i < 8; i++) { const h = legHip(i); table.push(['up' + i, null, h[0], W_BODY + h[1], h[2]], ['lo' + i, null, h[0], W_BODY + h[1] + L1, h[2]]); }
  const HIDE = 0.1, PALE = 0.9;
  WG = model(table, 0.028, (g, I, B) => {
    // ---- the fore-body: a laced corset of plates under a brow full of eyes ----
    g.on(I.body, B.body, () => {
      g.loft([[0, 0.02, -0.6, 0.3, 0.8, 1], [0, 0.03, -0.3, 0.56, 0.66, 1.05], [0, 0.05, 0.1, 0.66, 0.62, 1.05], [0, 0.05, 0.5, 0.58, 0.64, 1.0], [0, 0.03, 0.85, 0.34, 0.74, 1.05], [0, 0.0, 1.02, 0.12, 0.8, 1.1]], { n: 15, sides: 12, v: HIDE, capA: true, capB: true, up: [0, 1, 0] });
      for (let k = 0; k < 4; k++) {                                                      // corset stays, laced down the middle
        const z = 0.44 - k * 0.24, w = [0.6, 0.66, 0.64, 0.56][k], pts = [];
        for (let j = -4; j <= 4; j++) { const a = j * 0.36; pts.push([Math.sin(a) * w * 1.06, 0.045 + Math.cos(a) * w * 0.66, z - 0.12 * Math.cos(a)]); }
        g.sweep(pts, (t) => 0.045 * Math.sin(PI * (0.1 + 0.8 * t)) + 0.008, { sides: 5, v: 0.42, ink: 0.6 });
      }
      for (let k = 0; k < 3; k++) for (const s of [-1, 1]) g.beam([s * 0.09, 0.5, 0.26 - k * 0.24], [-s * 0.09, 0.5, 0.1 - k * 0.24], 0.022, 0.022, { v: 0.95, sm: false, ink: 0 });
      const eyes = [[0.14, 0.2, 0.92, 0.1], [0.35, 0.16, 0.76, 0.068], [0.1, 0.36, 0.72, 0.056], [0.29, 0.33, 0.6, 0.05]];
      for (const s of [-1, 1]) {
        for (const [x, y, z, rr] of eyes) { g.sph(rr * 1.25, 7, 5, { p: [s * x, y - 0.01, z - 0.03], v: 0.03, ink: 0.7 }); g.sph(rr, 7, 5, { p: [s * x, y, z], v: 3.4, ink: 0 }); }
        g.sweep([[s * 0.12, 0.44, 0.62], [s * 0.3, 0.62, 0.44], [s * 0.36, 0.86, 0.16], [s * 0.26, 1.0, -0.04]], (t) => 0.06 * (1 - t) + 0.006, { sides: 5, v: [HIDE, 0.85] });   // brow horns
        for (let k = 0; k < 4; k++) g.sph(0.15, 7, 5, { p: [s * 0.46, -0.02, 0.62 - k * 0.3], v: 0.34 });                                                                          // hip sockets
      }
    });
    // ---- the abdomen: a black lantern of a thing with a hollow-eyed face on its back ----
    g.on(I.abd, B.abd, () => {
      const C = [0, 0.3, -1.05], Rx = 0.96, Ry = 0.88, Rz = 1.2;
      // a point on its back: u across (radians from the crown, + = left), w along (radians from the crown, + = towards the spinneret)
      const on = (u, w, out = 0) => { const y = Math.cos(u) * Math.cos(w), x = Math.sin(u), z = -Math.cos(u) * Math.sin(w); return [C[0] + x * (Rx + out), C[1] + y * (Ry + out), C[2] + z * (Rz + out)]; };
      g.sph(1, 16, 12, { p: C, s: [Rx, Ry, Rz], v: HIDE });
      g.loft([[0, 0.0, 0.2, 0.2, 1, 1], [0, 0.08, 0.0, 0.17, 1, 1], [0, 0.18, -0.25, 0.3, 1, 1]], { n: 5, sides: 8, v: 0.3 });                                                   // waist
      for (const w of [-0.95, 1.08, 1.32]) {                                                 // ribs before and behind the face
        const pts = []; for (let j = -6; j <= 6; j++) pts.push(on(j * 0.2, w, 0.012));
        g.sweep(pts, (t) => 0.05 * Math.sin(PI * (0.08 + 0.84 * t)) + 0.006, { sides: 5, v: 0.4, ink: 0.6 });
      }
      // the face: built from curved patches laid on the shell, seen best from above
      const patch = (pts, v, out) => {                       // a convex patch given as [u, w] points
        const c = pts.reduce((q, p) => [q[0] + p[0] / pts.length, q[1] + p[1] / pts.length], [0, 0]), T = [];
        const tri = (a, b2, d, n) => { if (!n) { T.push(a, b2, d); return; } const ab = [(a[0] + b2[0]) / 2, (a[1] + b2[1]) / 2], bd = [(b2[0] + d[0]) / 2, (b2[1] + d[1]) / 2], da = [(d[0] + a[0]) / 2, (d[1] + a[1]) / 2]; tri(a, ab, da, n - 1); tri(ab, b2, bd, n - 1); tri(da, bd, d, n - 1); tri(ab, bd, da, n - 1); };
        for (let i = 0; i < pts.length; i++) tri(c, pts[i], pts[(i + 1) % pts.length], 2);
        const pos = new Float32Array(T.length * 3); let area = 0;
        T.forEach((q, i) => { const p = on(q[0], q[1], out); pos.set(p, i * 3); });
        for (let i = 0; i < T.length; i += 3) { const a = i * 3; area += ((pos[a + 5] - pos[a + 2]) * (pos[a + 6] - pos[a]) - (pos[a + 3] - pos[a]) * (pos[a + 8] - pos[a + 2])); }
        if (area < 0) for (let i = 0; i < T.length; i += 3) for (let q = 0; q < 3; q++) { const a = i * 3; const t = pos[a + 3 + q]; pos[a + 3 + q] = pos[a + 6 + q]; pos[a + 6 + q] = t; }
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.computeVertexNormals();
        g.add(geo, { v, ink: 0, sm: false });
      };
      const oval = (u, w, ru, rw, n = 10, rot = 0) => { const o = []; for (let i = 0; i < n; i++) { const a = (i / n) * TAU, x = Math.cos(a) * ru, y = Math.sin(a) * rw; o.push([u + x * Math.cos(rot) - y * Math.sin(rot), w + x * Math.sin(rot) + y * Math.cos(rot)]); } return o; };
      patch([[-0.2, -0.72], [0.2, -0.72], [0.5, -0.5], [0.6, -0.12], [0.5, 0.24], [0.3, 0.52], [0.24, 0.84], [-0.24, 0.84], [-0.3, 0.52], [-0.5, 0.24], [-0.6, -0.12], [-0.5, -0.5]], PALE, 0.012);
      for (const s of [-1, 1]) { patch(oval(s * 0.27, -0.12, 0.19, 0.25, 10, s * 0.35), 0.02, 0.022); patch(oval(s * 0.3, -0.05, 0.045, 0.06, 6), 3.2, 0.03); }                      // hollow eyes with a spark in each
      patch([[0, 0.12], [0.07, 0.34], [-0.07, 0.34]], 0.02, 0.022);
      patch(oval(0, 0.58, 0.2, 0.07, 8), 0.02, 0.022);                                                                                                                           // the sewn mouth
      for (let k = -2; k <= 2; k++) { const a = on(k * 0.075, 0.46, 0.03), b2 = on(k * 0.075, 0.7, 0.03); g.beam(a, b2, 0.02, 0.02, { v: 0.02, sm: false, ink: 0 }); }
      for (const s of [-1, 1]) for (let k = 0; k < 5; k++) { const p = on(s * (0.78 + 0.08 * (k % 2)), -0.7 + k * 0.42, 0.06), q = on(s * (0.9 + 0.08 * (k % 2)), -0.62 + k * 0.46, 0.46); g.seg(p, q, 0.04, 0.004, 4, { v: [0.7, HIDE], sm: false, ink: 0.7 }); }   // bristles
      g.sweep([[0, 0.12, -2.1], [0, 0.06, -2.4], [0, 0.16, -2.68]], (t) => 0.17 * (1 - t) + 0.02, { sides: 6, v: [HIDE, 0.6] });                                                    // spinneret
    });
    // ---- fangs ----
    for (const s of [-1, 1]) {
      const n = s > 0 ? 'mL' : 'mR';
      g.on(I[n], B[n], () => {
        g.sph(0.15, 7, 5, { p: [s * 0.03, -0.03, 0.06], s: [0.9, 0.9, 1.3], v: 0.3 });
        g.sweep([[s * 0.04, -0.04, 0.16], [s * 0.14, -0.14, 0.4], [s * 0.08, -0.38, 0.56], [-s * 0.08, -0.62, 0.48]], (t) => 0.1 * (1 - t) + 0.008, { sides: 6, v: [0.3, 0.98] });
        g.sweep([[s * 0.14, 0.02, 0.06], [s * 0.34, 0.08, 0.3], [s * 0.36, -0.12, 0.52]], (t) => 0.045 * (1 - t) + 0.012, { sides: 5, v: 0.22 });                                     // feeler
      });
    }
    // ---- eight needle legs: a spined thigh, a knee like a thorn, a bowed shin tapering to nothing ----
    for (let i = 0; i < 8; i++) {
      g.on(I['up' + i], B['up' + i], () => {
        g.loft([[0, 0, 0, 0.09], [0, L1 * 0.3, 0, 0.115], [0, L1 * 0.7, 0, 0.082], [0, L1, 0, 0.07]], { n: 8, sides: 7, v: [0.2, HIDE] });
        for (const k of [0.32, 0.62]) g.torus(0.112 - k * 0.03, 0.022, 4, 7, { p: [0, L1 * k, 0], r: [PI / 2, 0, 0], v: 0.72, ink: 0 });
        for (const k of [0.4, 0.58, 0.76]) for (const q of [-1, 1]) g.cone(0.025, 0.2, 4, { p: [q * 0.11, L1 * k, 0], r: [0, 0, -q * 1.1], v: 0.55, sm: false, ink: 0.6 });
        g.sph(0.115, 7, 5, { p: [0, L1, 0], v: 0.7 });
        g.cone(0.055, 0.42, 5, { p: [0, L1 + 0.24, 0], v: [0.7, 0.98] });
      });
      g.on(I['lo' + i], B['lo' + i], () => {
        // the shin bows outward (local +Z is turned that way by the leg solver)
        const bow = (t) => 0.16 * Math.sin(PI * t), pts = [];
        for (let k = 0; k <= 8; k++) pts.push([0, (k / 8) * L2, bow(k / 8)]);
        g.sweep(pts, (t) => 0.078 * (1 - t) + 0.008, { sides: 6, band: (k) => (k === 2 || k === 5 ? 0.72 : k === 7 ? 0.95 : HIDE) });
        for (const k of [0.2, 0.36, 0.52]) g.cone(0.022, 0.2, 4, { p: [0, L2 * k, bow(k) + 0.1], r: [1.9, 0, 0], v: 0.6, sm: false, ink: 0.6 });
      });
    }
  }, { hide: 0.6, gloss: (v) => (v < 0.05 || v > 0.7 ? 0 : v < 0.4 ? 0.5 : 0.35) });
  const sg = new Geo({ ink: 0.022 });            // the rider's saddle: horn, girth straps, trophy skulls
  sg.box(0.56, 0.1, 0.66, { p: [0, 0.46, -0.04], v: 0.5 }); sg.box(0.44, 0.2, 0.1, { p: [0, 0.56, -0.38], r: [-0.25, 0, 0], v: 0.36 });
  for (const s of [-1, 1]) {
    sg.sweep([[s * 0.18, 0.52, 0.26], [s * 0.22, 0.72, 0.34], [s * 0.14, 0.88, 0.3]], (t) => 0.05 * (1 - t) + 0.008, { sides: 5, v: 0.92 });
    sg.box(0.05, 0.6, 0.1, { p: [s * 0.56, 0.14, 0.0], r: [0, 0, s * 0.42], v: 0.34 });
    sg.sph(0.1, 6, 5, { p: [s * 0.66, 0.12, 0.1], v: 0.9 }); sg.box(0.09, 0.06, 0.08, { p: [s * 0.68, 0.04, 0.12], v: 0.85 });
  }
  WSADDLE = sg.build();
  return WG;
}

function buildSpider(e, o) {
  const J = skinned(e, spiderModel()), legs = [];
  for (let i = 0; i < 8; i++) {
    const s = i < 4 ? 1 : -1, k = i % 4, ux = s * Math.sin(LEG_ANG[k]), uz = Math.cos(LEG_ANG[k]);
    legs.push({
      s, k, ux, uz, up: J['up' + i], lo: J['lo' + i], group: (k + (s > 0 ? 0 : 1)) % 2,
      hip: legHip(i), home: [ux * LEG_R[k], uz * LEG_R[k]], fx: 0, fy: 0, fz: 0, step: null, seeded: false,
    });
  }
  e.rigW = { body: J.body, abd: J.abd, mL: J.mL, mR: J.mR, legs, by: W_BODY, pitch: 0, roll: 0, abdA: 0, mand: 0.2 };
  if (o.saddled) part(e, WSADDLE, J.body);
  if (o.rider) {
    part(e, WSADDLE, J.body);
    const rr = makeHumanoid('rider', 1);
    rr.setHeld(weaponModel('spear')); rr.anim.armed = true; rr.anim.action = 'ride'; rr.anim.snap = true;
    rr.root.position.set(0, -0.36, -0.05);
    J.body.add(rr.root); e.meshes.push(...rr.meshes);
    e.riderRig = rr; e.riderCd = rand(1.5, 3); e.aim = { x: e.x, z: e.z, facing: e.facing };
  }
  e.seat = { y: 0.7, z: -0.05 }; e.height = 1.9;
}

const _H = new THREE.Vector3(), _F = new THREE.Vector3(), _K = new THREE.Vector3(), _D = new THREE.Vector3(), _U = new THREE.Vector3(), _T = new THREE.Vector3();
function solveLeg(L, H, F) {
  _D.subVectors(F, H);
  let d = _D.length();
  const max = L1 + L2 - 0.02;
  if (d < 0.3) { _D.set(L.ux, 0, L.uz); d = 0.3; } else _D.multiplyScalar(1 / d);
  if (d > max) d = max;
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(1e-4, L1 * L1 - a * a));
  // the knee bends up and a little outward
  _U.set(L.ux * 0.35, 1, L.uz * 0.35);
  _U.addScaledVector(_D, -_U.dot(_D)).normalize();
  _K.copy(H).addScaledVector(_D, a).addScaledVector(_U, h);
  aimBone(L.up, H, _T.subVectors(_K, H).normalize(), _U);
  aimBone(L.lo, _K, _T.copy(H).addScaledVector(_D, d).sub(_K).normalize(), _U);
}
// place a leg bone: its +Y along dir, its +Z on the side the knee bends towards
const _BX = new THREE.Vector3(), _BZ = new THREE.Vector3(), _BM = new THREE.Matrix4();
function aimBone(bone, at, dir, out) {
  bone.position.copy(at);
  _BX.crossVectors(dir, out).normalize(); _BZ.crossVectors(_BX, dir);
  bone.quaternion.setFromRotationMatrix(_BM.makeBasis(_BX, dir, _BZ));
}
const footY = (x, z, e) => clamp(Terrain.heightAt(x, z), e.y - 1, e.y + 1);

function animSpider(e, dt) {
  const r = e.rigW, f = e.facing, cf = Math.cos(f), sf = Math.sin(f), a = e.atk;
  const S = e.size, wx = (lx, lz) => e.x + (lx * sf + lz * cf) * S, wz = (lx, lz) => e.z + (lz * sf - lx * cf) * S;
  let by = W_BODY + Math.sin(e.t * 9) * 0.03 * clamp01(e.speedNow / 2), pitch = 0, roll = 0;
  let abd = Math.sin(e.t * 2.3) * 0.06, mand = 0.25 + Math.sin(e.t * 5) * 0.15, mode = 'walk', rate = 12;
  if (!e.alive) { mode = 'dead'; by = e.slain ? 0.36 : lerp(W_BODY, 0.42, smooth(e.deadT / 0.45)); mand = 0.9; abd = -0.2; if (e.slain) rate = 26; }
  else if (!e.grounded && !e.tamed) mode = 'air';
  else if (e.gift) by = W_BODY - 0.12 + Math.sin(e.t * 1.6) * 0.05;
  else if (e.dazeT > 0) { by = 0.55 + Math.sin(e.t * 3) * 0.04; roll = Math.sin(e.t * 2.1) * 0.1; pitch = 0.12; mand = 0.6; }
  else if (e.stunT > 0) { by = 0.8; roll = Math.sin(e.t * 14) * 0.05; }
  else if (a && a.anim === 'stab') {
    const k = smooth(clamp01(a.t / a.windup));
    if (!a.struck) { pitch = -0.32 * k; by = W_BODY + 0.25 * k; mand = 0.9; } else { pitch = 0.3; by = W_BODY - 0.15; mand = 0.05; rate = 30; }
  } else if (a && a.anim === 'spit') {
    const k = smooth(clamp01(a.t / a.windup));
    pitch = -0.2 * k; abd = a.struck ? -0.2 : 0.7 * k; mand = 1;
  }
  r.by = damp(r.by, by, rate, dt); r.pitch = damp(r.pitch, pitch, rate, dt); r.roll = damp(r.roll, roll, 8, dt);
  r.abdA = damp(r.abdA, abd, 10, dt); r.mand = damp(r.mand, mand, 16, dt);
  r.body.position.y = r.by; r.body.rotation.set(r.pitch, 0, r.roll);
  r.abd.rotation.x = r.abdA;
  r.mL.rotation.y = r.mand; r.mR.rotation.y = -r.mand;
  e.seatBob = r.by - W_BODY;

  // ---- legs ----
  const cp = Math.cos(r.pitch), sp = Math.sin(r.pitch), lead = 0.2;
  const stepping = [0, 0];
  for (const L of r.legs) if (L.step) stepping[L.group]++;
  const stepDur = clamp(0.5 / (e.speedNow + 0.5), 0.06, 0.14);
  for (const L of r.legs) {
    _H.set(L.hip[0], r.by + L.hip[1] * cp - L.hip[2] * sp, L.hip[1] * sp + L.hip[2] * cp);
    if (mode === 'dead') {                       // curled over the body
      if (e.slain && e.deadT < 1) {              // or, crushed: flung flat all round it first, for as long as someone stands there
        const q = lerp(1, 1.24, smooth(e.deadT / 0.12));
        _F.set(L.home[0] * q, 0.03, L.home[1] * q);
        solveLeg(L, _H, _F); L.seeded = false;
        continue;
      }
      const k = smooth((e.deadT - (e.slain ? 1 : 0)) / 0.5);
      _F.set(lerp(L.home[0], L.ux * 0.55, k), lerp(0, r.by + 0.85, k), lerp(L.home[1], L.uz * 0.55, k));
      solveLeg(L, _H, _F); L.seeded = false;
      continue;
    }
    if (mode === 'air') {                        // tucked while it drops
      _F.set(L.ux * 1.5, r.by - 0.75, L.uz * 1.5);
      solveLeg(L, _H, _F); L.seeded = false;
      continue;
    }
    const hx = wx(L.home[0], L.home[1]) + e.vx * lead, hz = wz(L.home[0], L.home[1]) + e.vz * lead;
    if (!L.seeded) { L.fx = hx; L.fz = hz; L.fy = footY(hx, hz, e); L.seeded = true; L.step = null; }
    if (L.k === 0 && a && a.anim === 'stab') {   // the front pair rears, then stabs down
      const k = smooth(clamp01(a.t / a.windup));
      let ox, oy, oz;
      if (!a.struck) { ox = L.s * (0.95 - 0.25 * k); oy = 0.3 + 2.6 * k; oz = 2.3 - 0.7 * k; } else { ox = L.s * 0.4; oy = 0.02; oz = 3.4; }
      const q = a.struck ? 60 : 20;
      L.fx = damp(L.fx, wx(ox, oz), q, dt); L.fz = damp(L.fz, wz(ox, oz), q, dt); L.fy = damp(L.fy, e.y + oy * S, q, dt);
      L.step = null;
    } else if (L.step) {
      const st = L.step;
      st.u += dt / stepDur;
      const u = Math.min(1, st.u), gy = footY(hx, hz, e);
      L.fx = lerp(st.x, hx, u); L.fz = lerp(st.z, hz, u); L.fy = lerp(st.y, gy, u) + Math.sin(u * PI) * 0.55 * S;
      if (st.u >= 1) { L.step = null; L.fy = gy; stepping[L.group]--; if (chance(0.2)) FX.dust(L.fx, L.fz, 1, gy + 0.05, 1); }
    } else if (Math.hypot(L.fx - hx, L.fz - hz) > 0.8 * S && stepping[1 - L.group] === 0) {
      L.step = { u: 0, x: L.fx, y: L.fy, z: L.fz }; stepping[L.group]++;
    }
    const dx = (L.fx - e.x) / S, dz = (L.fz - e.z) / S;
    _F.set(dx * sf - dz * cf, (L.fy - e.y) / S, dx * cf + dz * sf);
    solveLeg(L, _H, _F);
  }
  if (e.speedNow > 2 && e.alive) { e.skitT = (e.skitT || 0) - dt; if (e.skitT <= 0) { e.skitT = 0.34; Audio.play('skitter'); } }
  if (e.riderRig && e.alive) riderThrow(e, dt);
}

// the rider on its back: aims independently and hurls spears
function riderThrow(e, dt) {
  const rr = e.riderRig, A = rr.anim, P = e.toPlayer(), T = e.rThrow;
  e.aim.x = e.x; e.aim.z = e.z;
  if (!T || !T.locked) e.aim.facing = angDamp(e.aim.facing, P.ang, 7, dt);
  rr.root.rotation.y = -angDiff(e.facing, e.aim.facing);
  e.riderCd -= dt;
  if (T) {
    T.t += dt;
    A.action = 'throw'; A.u = T.t < T.wind ? (T.t / T.wind) * 0.45 : 0.45 + clamp01((T.t - T.wind) / 0.4) * 0.55;
    if (T.t > T.wind * 0.75) T.locked = true;
    if (!T.fired && T.t >= T.wind) {
      T.fired = true; T.tele.cancel();
      const c = Math.cos(e.aim.facing), s = Math.sin(e.aim.facing), tt = Math.max(0.2, P.d / 21);
      spawnProjectile({ kind: 'spear', x: e.x + c * 0.9, y: e.y + 2.45, z: e.z + s * 0.9, ang: e.aim.facing, speed: 21, vy: (-1.35 + 1.25 * tt * tt) / tt, grav: 2.5, owner: 'enemy', dmg: 15 * e.dmgMul, kb: 8, life: 2.4, src: 'shot' });
      Audio.play('throw');
    }
    if (T.t >= T.wind + 0.45) { e.rThrow = null; e.riderCd = rand(2.2, 3.4); }
  } else {
    A.action = 'ride';
    if (e.riderCd <= 0 && P.d > 4 && P.d < 16 && e.grounded && e.stunT <= 0) {
      e.rThrow = { t: 0, wind: 0.8, fired: false, locked: false, tele: FX.teleLine(e.x, e.z, e.aim.facing, 17, 0.6, 0.8, { follow: e.aim, followAng: true, y: e.y }) };
    }
  }
  rr.update(dt, 0);
}
// thrown clear when the spider reels or dies: now it fights on foot
function throwRider(e) {
  const rr = e.riderRig;
  if (!rr) return;
  if (e.rThrow) e.rThrow.tele.cancel();
  e.rThrow = null; e.riderRig = null;
  e.meshes = e.meshes.filter((m) => !rr.meshes.includes(m));
  disposeTree(rr.root);
  const a = e.facing + PI + rand(-0.8, 0.8);
  const n = spawnEnemy('rider', e.x + Math.cos(a) * 0.6, e.z + Math.sin(a) * 0.6, { hpMul: e.opts.hpMul, dmgMul: e.opts.dmgMul, y: e.y + 1.6, silent: true });
  n.kx = Math.cos(a) * 7; n.kz = Math.sin(a) * 7; n.vy = 6; n.cd = 1.2; n.facing = e.facing;
  FX.text(e.x, e.y + 3, e.z, 'UNSEATED', 'dim');
}

function spiderStab(e) {
  const reach = 3.0 + e.r;
  const tele = FX.teleCone(e.x, e.z, e.facing, 1.0, reach, 0.5, { follow: e, followAng: true, y: e.y });
  Audio.play('hiss');
  e.startAttack({
    anim: 'stab', windup: 0.5, recover: 0.5, tele, track: 3.5, cd: 1.4,
    strike(en) {
      Audio.play('spike');
      FX.dust(en.x + Math.cos(en.facing) * 3.2, en.z + Math.sin(en.facing) * 3.2, 5, en.y + 0.1, 3);
      hurtPlayerArc(en.x, en.z, en.facing, reach, 1.0, 15 * en.dmgMul, { kb: 8, y: en.y, attacker: en, src: 'melee' });
    },
  });
}
function spiderSpit(e) {
  const tele = FX.teleLine(e.x, e.z, e.facing, 15, 0.8, 0.7, { follow: e, followAng: true, y: e.y });
  e.startAttack({
    anim: 'spit', windup: 0.7, recover: 0.5, tele, track: 5, cd: 2.6,
    during(en, dt, k) { en.atk.track = k > 0.75 ? 0 : 5; },
    strike(en) {
      const c = Math.cos(en.facing), s = Math.sin(en.facing);
      spawnProjectile({ kind: 'web', x: en.x + c * 1.2, y: en.y + 1.0, z: en.z + s * 1.2, ang: en.facing, speed: 16, owner: 'enemy', dmg: 6 * en.dmgMul, kb: 2, slow: 2.4, life: 1.6, r: 0.5, src: 'shot' });
      Audio.play('hiss');
    },
  });
}

TYPES.spider = {
  id: 'spider', name: 'Widow', r: 1.1, mass: 5.5, height: 1.9, hp: 84, speed: 4.5, credits: 18, mount: true, dash: 'Web', kbMul: 0.7,
  build: buildSpider,
  init(e, o) { e.modeT = rand(0.6, 1.6); e.scuttle = 1; e.landed = !o.drop; if (o.rider) e.bounty = 8; },
  ai(e, dt) {
    if (!e.landed) {                          // dropping out of the dark above
      if (!e.grounded) return;
      e.landed = true;
      FX.dust(e.x, e.z, 12, e.y + 0.1, 5); FX.shake(0.3); Audio.play('land'); Audio.play('hiss');
      hurtPlayerCircle(e.x, e.z, 1.7, 12 * e.dmgMul, { y: e.y, height: 2.2, kb: 9, attacker: e, src: 'melee' });
    }
    e.cd -= dt; e.modeT -= dt;
    const P = e.toPlayer();
    // scuttles in bursts, with sudden sidesteps and stillness
    if (e.modeT <= 0) { e.modeT = rand(0.5, 1.3); e.scuttle = chance(0.25) ? 0 : 1; if (chance(0.4)) e.strafe *= -1; }
    const want = e.riderRig ? 7.5 : 3.0;
    e.face(P.ang, 7, dt);
    if (e.scuttle) {
      if (P.d > want + 0.6) e.advance(e.speed, dt, P.ang + Math.sin(e.t * 3) * 0.35);
      else if (P.d < want - 0.8 && !nearWall(e)) e.advance(e.speed * 0.8, dt, P.ang + PI);
      else { e.advance(e.speed * 0.7, dt, P.ang + (PI / 2) * e.strafe); if (e.hitWall) e.strafe *= -1; }
    }
    if (e.cd > 0 || !e.canAttack()) return;
    if (P.d < 4.4 && facingPlayer(e, P, 0.5)) spiderStab(e);
    else if (!e.riderRig && P.d > 5.5 && P.d < 14 && facingPlayer(e, P, 0.3) && chance(0.6)) spiderSpit(e);
  },
  onDaze: throwRider,
  onDeath: throwRider,
  ride(e, dt, mv, input, rider) {
    e.rideCd -= dt; e.dashCd -= dt;
    if (e.atk) e.tickAttack(dt);
    steer(e, dt, mv, 8.6, 11);
    if ((input.attack || input.attackHeld) && e.rideCd <= 0 && !e.atk) {
      e.rideCd = 0.46;
      e.startAttack({ anim: 'stab', windup: 0.12, recover: 0.24, track: 0, cd: 0, strike(en) { Audio.play('spike'); mountStrike(en, rider, 3.1, 1.3, 26, { kb: 9, stun: 0.25 }); } });
    }
    if (input.roll && e.dashCd <= 0) {         // spits a web that binds whatever it hits
      e.dashCd = 1.4;
      const t = G.settings.aimAssist ? nearestEnemy(e.x, e.z, 15, e.facing, 0.7) : null;
      const ang = t ? Math.atan2(t.z - e.z, t.x - e.x) : e.facing;
      spawnProjectile({ kind: 'web', x: e.x + Math.cos(ang) * 1.3, y: e.y + 1.0, z: e.z + Math.sin(ang) * 1.3, ang, speed: 22, owner: 'player', dmg: riderDmg(rider, 10), kb: 3, stun: 2.6, pierce: 1, life: 1.2, r: 0.7, src: 'mount' });
      Audio.play('hiss');
    }
  },
  animate: animSpider,
  loot: () => (chance(0.25) ? { vial: true } : {}),
};
