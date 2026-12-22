// The beasts of the pit: the void tiger, the land shark and the widow spider
// (some carry a spear-throwing rider). Gaunt, spindly, ribbed things — all
// original designs.
//
// Every beast is `mount: true`. Beaten down to 38% of its health it reels, and
// for a few seconds the gladiator can climb on and ride it against everything
// else in the pit (def.ride drives it; attack = its natural weapon, roll = def.dash).

import { THREE, Geo, MAT, disposeTree } from '../core/gfx.js';
import { G } from '../state.js';
import { damp, angDamp, angDiff, rand, clamp, clamp01, chance, lerp, smooth, TAU } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { Terrain } from '../world/terrain.js';
import { Crowd } from '../world/crowd.js';
import { makeHumanoid } from '../actors/humanoid.js';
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
// A starved striped hunter: knife-thin waist, lantern eyes, sabre fangs and a
// tail that ends in a tight spiral.
let TG = null;
const T_BODY = 1.33;
function tigerGeos() {
  if (TG) return TG;
  TG = {};
  const stripe = (i) => (i % 2 ? 0.05 : 0.68);
  // fore-body: origin at mid-spine, forward to the base of the neck
  let g = new Geo(), pts = [];
  const fr = (t) => 0.21 + 0.3 * Math.sin(PI * Math.pow(t, 1.3)) + 0.06 * t;
  for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push([0, 0.1 * Math.sin(t * PI * 0.9) + 0.1 * t, -0.1 + t * 1.3]); }
  g.sweep(pts, fr, { sides: 8, band: stripe, flat: [1.18, 0.8], capB: true });
  for (let i = 1; i <= 7; i += 2) g.cone(0.055, 0.3, 4, { p: [0, pts[i][1] + fr(i / 8) * 1.18 + 0.07, pts[i][2]], r: [-0.55, 0, 0], v: 0.04 });   // dorsal thorns
  for (const s of [-1, 1]) g.octa(0.24, { p: [s * 0.17, 0.6, 0.72], s: [0.45, 0.8, 1.5], r: [0.25, 0, -s * 0.3], v: 0.05 });                               // shoulder blades
  TG.fore = g.build();
  // hind-body: back to the rump
  g = new Geo(); pts = [];
  const hr = (t) => 0.21 + 0.22 * Math.sin(PI * Math.pow(t, 1.5)) - 0.03 * t;
  for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push([0, -0.05 * t + 0.07 * Math.sin(t * PI), 0.1 - t * 1.35]); }
  g.sweep(pts, hr, { sides: 8, band: (i) => stripe(i + 1), flat: [1.12, 0.82], capB: true });
  for (let i = 2; i <= 6; i += 2) g.cone(0.045, 0.24, 4, { p: [0, pts[i][1] + hr(i / 8) * 1.12 + 0.05, pts[i][2]], r: [-0.6, 0, 0], v: 0.04 });
  for (const s of [-1, 1]) g.octa(0.2, { p: [s * 0.16, 0.36, -0.9], s: [0.45, 0.7, 1.5], r: [-0.2, 0, -s * 0.3], v: 0.05 });                               // hip bones
  TG.hind = g.build();
  // head: origin at the neck joint
  g = new Geo();
  g.seg([0, -0.14, -0.32], [0, 0, 0.14], 0.3, 0.25, 7, { v: 0.68 });
  g.torus(0.27, 0.05, 4, 8, { p: [0, -0.08, -0.12], r: [0.3, 0, 0], v: 0.05 });
  g.sph(0.31, 8, 6, { p: [0, 0.07, 0.3], s: [1, 0.84, 1.18], v: 0.68 });
  g.seg([0, -0.03, 0.42], [0, -0.1, 0.92], 0.27, 0.17, 6, { v: 0.72 });
  g.box(0.18, 0.08, 0.1, { p: [0, -0.01, 0.93], v: 0.03 });
  g.box(0.66, 0.13, 0.3, { p: [0, 0.21, 0.46], r: [0.22, 0, 0], v: 0.04 });          // black mask over the eyes
  g.box(0.1, 0.05, 0.5, { p: [0, 0.31, 0.3], v: 0.04 });
  for (const s of [-1, 1]) {
    g.sph(0.115, 6, 5, { p: [s * 0.21, 0.13, 0.6], s: [1, 0.7, 0.6], v: 3.4 });       // lantern eyes
    g.cone(0.09, 0.7, 4, { p: [s * 0.25, 0.54, -0.04], r: [-0.7, 0, -s * 0.28], v: [0.68, 0.04] });   // long swept ears
    for (let k = 0; k < 3; k++) g.cone(0.075, 0.48 - k * 0.08, 4, { p: [s * (0.35 + 0.02 * k), -k * 0.12, 0.16 - k * 0.03], r: [0, s * 0.75, -s * (1.2 + k * 0.12)], v: k % 2 ? 0.05 : 0.68 });
    g.cone(0.06, 0.56, 4, { p: [s * 0.14, -0.4, 0.82], r: [PI - 0.1, 0, 0], v: 0.97 });   // sabre fangs
    for (let k = 0; k < 3; k++) g.cone(0.03, 0.12, 3, { p: [s * 0.18, -0.21, 0.46 + k * 0.1], r: [PI, 0, 0], v: 0.95 });
  }
  TG.head = g.build();
  g = new Geo();
  g.seg([0, 0, -0.05], [0, -0.04, 0.54], 0.2, 0.12, 5, { v: 0.6 });
  g.box(0.26, 0.03, 0.42, { p: [0, 0.1, 0.28], v: 0.02 });
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) g.cone(0.028, 0.12, 3, { p: [s * 0.12, 0.14, 0.2 + k * 0.1], v: 0.95 });
    g.cone(0.04, 0.22, 4, { p: [s * 0.08, 0.17, 0.5], v: 0.97 });
  }
  g.cone(0.07, 0.34, 4, { p: [0, -0.24, 0.12], r: [PI + 0.35, 0, 0], v: 0.05 });
  TG.jaw = g.build();
  // legs
  g = new Geo();
  g.sweep([[0, 0.08, 0], [0, -0.15, 0], [0, -0.3, 0], [0, -0.45, 0], [0, -0.62, 0]], (t) => 0.165 - 0.075 * t, { sides: 6, band: stripe, capA: true });
  TG.foreUp = g.build();
  g = new Geo();
  g.sweep([[0, 0.02, 0], [0, -0.2, 0], [0, -0.38, 0], [0, -0.55, 0.02]], (t) => 0.09 - 0.025 * t, { sides: 6, band: (i) => stripe(i + 1) });
  g.box(0.26, 0.13, 0.36, { p: [0, -0.6, 0.1], v: 0.07 });
  for (const k of [-1, 0, 1]) g.cone(0.03, 0.16, 3, { p: [k * 0.085, -0.62, 0.32], r: [PI / 2 + 0.3, 0, 0], v: 0.97 });
  TG.foreLo = g.build();
  g = new Geo();
  g.sweep([[0, 0.1, 0], [0, -0.14, 0], [0, -0.3, 0], [0, -0.45, 0], [0, -0.6, 0]], (t) => 0.2 - 0.1 * t, { sides: 6, band: stripe, flat: [0.75, 1.3], capA: true });
  TG.hindUp = g.build();
  g = new Geo();
  g.sweep([[0, 0.02, 0], [0, -0.3, -0.2], [0, -0.48, -0.17], [0, -0.64, -0.1]], (t) => 0.1 - 0.035 * t, { sides: 6, band: (i) => stripe(i + 1) });
  g.box(0.24, 0.12, 0.34, { p: [0, -0.68, 0], v: 0.07 });
  for (const k of [-1, 0, 1]) g.cone(0.028, 0.14, 3, { p: [k * 0.08, -0.7, 0.2], r: [PI / 2 + 0.3, 0, 0], v: 0.97 });
  TG.hindLo = g.build();
  // tail links, and the spiral it ends in
  g = new Geo();
  g.sweep([[0, 0, 0.04], [0, 0, -0.12], [0, 0, -0.24], [0, 0, -0.36], [0, 0, -0.48]], (t) => 0.1 - 0.02 * t, { sides: 6, band: stripe });
  TG.tail = g.build();
  g = new Geo(); pts = [];
  for (let i = 0; i <= 20; i++) { const a = (i / 20) * TAU * 1.5, rr = 0.42 * (1 - (i / 20) * 0.82); pts.push([0, 0.42 - rr * Math.cos(a), -0.02 - rr * Math.sin(a)]); }
  g.sweep(pts, (t) => 0.08 - 0.055 * t, { sides: 5, band: (i) => (i % 3 === 1 ? 0.05 : 0.68), capB: true });
  TG.tailTip = g.build();
  return TG;
}

const T_KEYS = ['by', 'fx', 'hx', 'roll', 'headX', 'headY', 'jaw', 'flh', 'flk', 'frh', 'frk', 'hlh', 'hlk', 'hrh', 'hrk', 'tailX', 'tailC', 'sway'];
function buildTiger(e) {
  const g = tigerGeos();
  const body = grp(e.root, 0, T_BODY, 0), fore = grp(body), hind = grp(body);
  part(e, g.fore, fore); part(e, g.hind, hind);
  const head = grp(fore, 0, 0.16, 1.2); head.scale.setScalar(1.2); part(e, g.head, head);
  const jaw = grp(head, 0, -0.3, 0.36); part(e, g.jaw, jaw);
  const leg = (parent, x, y, z, up, lo, len) => { const hip = grp(parent, x, y, z); part(e, up, hip); const kn = grp(hip, 0, -len, 0); part(e, lo, kn); return { hip, kn }; };
  const FL = leg(fore, 0.3, -0.12, 0.78, g.foreUp, g.foreLo, 0.62), FR = leg(fore, -0.3, -0.12, 0.78, g.foreUp, g.foreLo, 0.62);
  const HL = leg(hind, 0.28, -0.08, -0.95, g.hindUp, g.hindLo, 0.6), HR = leg(hind, -0.28, -0.08, -0.95, g.hindUp, g.hindLo, 0.6);
  const tail = [];
  for (let i = 0; i < 4; i++) {
    const j = i === 0 ? grp(hind, 0, 0.08, -1.22) : grp(tail[i - 1], 0, 0, -0.46);
    if (i) j.scale.setScalar(0.92);
    part(e, g.tail, j); tail.push(j);
  }
  part(e, g.tailTip, grp(tail[3], 0, 0, -0.46));
  const P = {}, T = {};
  for (const k of T_KEYS) P[k] = T[k] = 0;
  P.by = T_BODY; P.flh = P.frh = 0.26; P.flk = P.frk = -0.5; P.hlh = P.hrh = -0.5; P.hlk = P.hrk = 0.5;
  e.rigT = { body, fore, hind, head, jaw, FL, FR, HL, HR, tail, P, T };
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
  T.roll = 0; T.headX = 0.12 + Math.sin(e.t * 1.7) * 0.04 - run * 0.12; T.headY = 0;
  T.jaw = 0.1 + run * 0.25; T.tailX = 0.45 - run * 0.3; T.tailC = 0.14 - run * 0.08; T.sway = 0.28;
  if (e.alive && !e.tamed && G.player) T.headY = -clamp(angDiff(e.facing, e.toPlayer().ang), -0.75, 0.75);
  const a = e.atk;
  let rate = 16;
  if (!e.alive) {
    const k = smooth(e.deadT / 0.5);
    T.roll = 1.45 * k * e.dieSide; T.by = lerp(T_BODY, 0.42, k); T.fx = T.hx = 0;
    T.flh = T.frh = 0.5; T.hlh = T.hrh = 0.3; T.flk = T.frk = -0.2; T.hlk = T.hrk = 0.3;
    T.jaw = 0.6; T.headX = 0.5; T.headY = 0; T.tailX = -0.1; T.tailC = -0.05; T.sway = 0;
  } else if (e.dazeT > 0) {            // reeling: sunk on its haunches, head hanging
    T.by = 1.02 + Math.sin(e.t * 3) * 0.03; T.roll = Math.sin(e.t * 2.4) * 0.12; T.fx = 0.16; T.hx = 0;
    T.headX = 0.75; T.headY = Math.sin(e.t * 1.9) * 0.35; T.jaw = 0.45;
    T.flh = 0.5; T.frh = 0.1; T.flk = T.frk = -0.95; T.hlh = T.hrh = -0.8; T.hlk = T.hrk = 1.05;
    T.tailX = -0.15; T.tailC = -0.08; T.sway = 0.05;
  } else if (e.stunT > 0) {
    T.by = 1.2; T.roll = Math.sin(e.t * 16) * 0.05; T.headX = 0.5; T.jaw = 0.4;
  } else if (e.leap) {                 // stretched out in the air
    T.flh = T.frh = -1.25; T.flk = T.frk = -0.15; T.hlh = T.hrh = 0.95; T.hlk = T.hrk = 0.25;
    T.fx = -0.2; T.hx = -0.12; T.jaw = 0.95; T.headX = -0.2; T.tailX = 0.1; T.tailC = 0.02; T.by = T_BODY;
    rate = 26;
  } else if (a) {
    const k = smooth(clamp01(a.t / a.windup)), s = a.struck ? clamp01((a.t - a.windup) / a.recover) : 0;
    if (a.anim === 'pounce') {        // crouch, chest to the floor, tail lashing
      T.by = T_BODY - 0.42 * k; T.fx = 0.28 * k; T.hx = 0.1 * k; T.roll = Math.sin(e.t * 24) * 0.05 * k;
      T.flh = T.frh = 0.26 + 0.5 * k; T.flk = T.frk = -0.5 - 0.75 * k; T.hlh = T.hrh = -0.5 - 0.45 * k; T.hlk = T.hrk = 0.5 + 0.7 * k;
      T.headX = -0.25 * k; T.jaw = 0.2 + 0.3 * k; T.tailX = 0.7; T.sway = 0.9;
    } else {                           // rear up, then rake down
      const R = a.variant > 0;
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
  for (let i = 0; i < 4; i++) {
    r.tail[i].rotation.x = i === 0 ? P.tailX : P.tailC;
    r.tail[i].rotation.y = Math.sin(e.t * 2.6 - i * 0.8) * P.sway * (i === 0 ? 0.5 : 1);
  }
  e.seatBob = P.by - T_BODY;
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
  loot: () => (chance(0.3) ? { vial: true } : {}),
};

// ================================================================ LAND SHARK
// An eyeless burrower with a long pale skull-dome. It hunts as a fin through
// the floor; it can only be hurt while it is out of the ground.
let SG = null;
const S_BODY = 0.9, S_SINK = 1.75;
function sharkGeos() {
  if (SG) return SG;
  SG = {};
  let g = new Geo(), pts = [];
  const rad = curve([[0, 0.34], [0.45, 0.92], [0.72, 0.78], [0.86, 0.5], [1, 0.2]]);
  const lift = (t) => 0.12 * Math.sin(Math.min(t, 0.72) * PI) + 0.42 * smooth((t - 0.66) / 0.34);     // the snout lifts into a beak
  for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push([0, lift(t), -1.5 + t * 3.75]); }
  g.sweep(pts, rad, { sides: 9, band: (i) => (i % 2 ? 0.09 : 0.15), flat: [0.82, 1.05], capA: true, capB: true });
  g.sph(0.62, 10, 6, { p: [0, 0.52, 0.8], s: [0.8, 0.62, 2.5], v: [0.55, 0.88] });                         // the long pale skull-dome
  for (let k = 0; k < 5; k++) { const t = 0.3 + k * 0.075, z = -1.5 + t * 3.75; g.torus(rad(t) * 1.02, 0.05, 4, 12, { p: [0, lift(t), z], s: [1.05, 0.82, 1], v: 0.26 }); }   // ribs
  g.cone(0.5, 1.5, 4, { p: [0, 1.4, -0.95], r: [-0.3, PI / 4, 0], s: [0.2, 1, 1.5], v: [0.08, 0.7] });       // dorsal fin
  g.cone(0.3, 0.7, 4, { p: [0, 0.8, -1.55], r: [-0.5, PI / 4, 0], s: [0.2, 1, 1.4], v: [0.08, 0.6] });
  // upper teeth: splayed outward along the lip so they read from above
  for (let k = 0; k < 6; k++) {
    const t = 0.7 + k * 0.055, z = -1.5 + t * 3.75, w = rad(t) * 1.02, y = lift(t) - rad(t) * 0.5;
    for (const s of [-1, 1]) g.cone(0.065, 0.42, 4, { p: [s * w * 0.9, y - 0.12, z], r: [PI, 0, s * 0.35], v: 0.97 });
  }
  for (const k of [-1, 0, 1]) g.cone(0.06, 0.4, 4, { p: [k * 0.12, 0.22, 2.2], r: [PI - 0.25, 0, 0], v: 0.97 });
  SG.trunk = g.build();
  // lower jaw: origin at the hinge. Deep, underslung, bristling.
  g = new Geo();
  g.sweep([[0, 0, -0.2], [0, -0.12, 0.5], [0, -0.1, 1.1], [0, 0.06, 1.62]], curve([[0, 0.5], [0.5, 0.56], [1, 0.2]]), { sides: 8, v: 0.12, flat: [0.6, 1.1], capB: true });
  g.box(0.8, 0.04, 1.3, { p: [0, 0.2, 0.7], v: 0.02 });
  for (let k = 0; k < 6; k++) {
    const z = 0.35 + k * 0.22, w = 0.56 - k * 0.055;
    for (const s of [-1, 1]) g.cone(0.06, 0.4, 4, { p: [s * w, 0.3, z], r: [0, 0, -s * 0.3], v: 0.97 });
  }
  for (const k of [-1, 1]) g.cone(0.06, 0.42, 4, { p: [k * 0.1, 0.34, 1.58], r: [0.2, 0, 0], v: 0.97 });
  SG.jaw = g.build();
  // tail in two links, ending in a tall fluke
  g = new Geo();
  g.sweep([[0, 0, 0.1], [0, 0, -0.45], [0, 0, -0.95]], (t) => 0.36 - 0.14 * t, { sides: 7, band: (i) => (i % 2 ? 0.15 : 0.09), flat: [0.9, 0.9] });
  g.cone(0.2, 0.5, 4, { p: [0, 0.5, -0.4], r: [-0.5, PI / 4, 0], s: [0.2, 1, 1.3], v: [0.08, 0.6] });
  SG.tail1 = g.build();
  g = new Geo();
  g.sweep([[0, 0, 0.05], [0, 0, -0.45], [0, 0, -0.9]], (t) => 0.22 - 0.14 * t, { sides: 6, v: 0.11, capB: true });
  g.cone(0.42, 1.15, 4, { p: [0, 0.5, -0.82], r: [-0.65, PI / 4, 0], s: [0.16, 1, 1], v: [0.1, 0.65] });
  g.cone(0.32, 0.7, 4, { p: [0, -0.3, -0.78], r: [PI + 0.6, PI / 4, 0], s: [0.16, 1, 1], v: [0.1, 0.5] });
  SG.tail2 = g.build();
  // stubby raking claws
  for (const s of [-1, 1]) {
    g = new Geo();
    g.sweep([[0, 0, 0], [s * 0.4, -0.12, 0.1], [s * 0.55, -0.42, 0.35]], (t) => 0.22 - 0.09 * t, { sides: 6, v: 0.12 });
    for (const k of [-1, 0, 1]) g.cone(0.055, 0.4, 4, { p: [s * 0.55 + k * 0.11, -0.52, 0.54], r: [PI / 2 + 0.5, 0, 0], v: 0.95 });
    SG[s > 0 ? 'clawL' : 'clawR'] = g.build();
  }
  return SG;
}

function buildShark(e) {
  const g = sharkGeos();
  const body = grp(e.root, 0, S_BODY, 0);
  part(e, g.trunk, body);
  const jaw = grp(body, 0, -0.3, 0.55); part(e, g.jaw, jaw);
  const t1 = grp(body, 0, 0, -1.42); part(e, g.tail1, t1);
  const t2 = grp(t1, 0, 0, -0.92); part(e, g.tail2, t2);
  const cl = grp(body, 0.78, -0.3, 0.95), cr = grp(body, -0.78, -0.3, 0.95);
  part(e, g.clawL, cl); part(e, g.clawR, cr);
  e.rigS = { body, jaw, t1, t2, cl, cr, pitch: 0, jawA: 0.12, roll: 0 };
  e.seat = { y: 0.92, z: 0.1 }; e.height = 1.9; e.dieSide = chance(0.5) ? 1 : -1;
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
  if (!e.alive) { roll = 1.2 * smooth(e.deadT / 0.6) * e.dieSide; depthT = 0; jaw = 0.8; sway = 0; }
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
  r.jaw.rotation.x = r.jawA;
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
let WG = null;
const L1 = 1.5, L2 = 2.0, W_BODY = 1.05;
const LEG_ANG = [0.5, 1.12, 1.9, 2.6], LEG_R = [2.55, 2.4, 2.35, 2.6];
function spiderGeos() {
  if (WG) return WG;
  WG = {};
  let g = new Geo();
  g.sph(0.64, 9, 6, { p: [0, 0.02, 0.18], s: [1, 0.6, 1.25], v: 0.08 });
  for (let k = 0; k < 3; k++) g.torus(0.56 - k * 0.07, 0.05, 4, 10, { p: [0, 0.02, 0.5 - k * 0.3], s: [1, 0.74, 1], v: 0.34 }, PI);
  const eyes = [[0.15, 0.2, 0.86, 0.085], [0.36, 0.14, 0.7, 0.06], [0.1, 0.33, 0.7, 0.05], [0.28, 0.3, 0.56, 0.045]];
  for (const s of [-1, 1]) {
    for (const [x, y, z, rr] of eyes) g.sph(rr, 6, 5, { p: [s * x, y, z], v: 3.4 });
    for (let k = 0; k < 4; k++) g.sph(0.13, 6, 4, { p: [s * 0.46, -0.02, 0.62 - k * 0.3], v: 0.5 });
  }
  g.cone(0.12, 0.4, 4, { p: [0, 0.44, -0.25], r: [-0.5, 0, 0], v: [0.08, 0.55] });
  WG.thorax = g.build();
  g = new Geo();
  g.sph(0.95, 10, 7, { p: [0, 0.3, -1.0], s: [0.95, 0.86, 1.22], v: 0.07 });
  for (let k = 0; k < 5; k++) {
    const z = -0.25 - k * 0.38, u = (z + 1.0) / (0.95 * 1.22), w = Math.sqrt(Math.max(0.05, 1 - u * u));
    g.torus(0.95 * w, 0.045, 4, 14, { p: [0, 0.3, z], s: [0.97, 0.88, 1], v: 0.3 });
  }
  g.octa(0.34, { p: [0, 1.07, -0.72], s: [1, 0.2, 0.9], v: 0.92 });      // the widow's mark
  g.octa(0.34, { p: [0, 1.06, -1.32], s: [1, 0.2, 0.9], v: 0.92 });
  g.cone(0.16, 0.5, 5, { p: [0, 0.05, -2.2], r: [-PI / 2 - 0.4, 0, 0], v: [0.07, 0.4] });
  WG.abdomen = g.build();
  for (const s of [-1, 1]) {
    g = new Geo();
    g.sweep([[0, 0, 0], [s * 0.1, -0.12, 0.24], [s * 0.04, -0.34, 0.4], [-s * 0.1, -0.55, 0.36]], (t) => 0.1 * (1 - t) + 0.012, { sides: 5, v: [0.25, 0.97] });
    WG[s > 0 ? 'mandL' : 'mandR'] = g.build();
  }
  g = new Geo();
  g.seg([0, 0, 0], [0, L1, 0], 0.095, 0.06, 5, { v: 0.07 });
  g.sph(0.11, 6, 4, { p: [0, L1, 0], v: 0.62 });
  g.cone(0.05, 0.34, 4, { p: [0, L1 + 0.2, 0], v: [0.62, 0.9] });
  g.torus(0.085, 0.03, 4, 6, { p: [0, L1 * 0.45, 0], r: [PI / 2, 0, 0], v: 0.4 });
  WG.legUp = g.build();
  g = new Geo();
  g.seg([0, 0, 0], [0, L2 * 0.55, 0], 0.065, 0.045, 5, { v: 0.07 });
  g.seg([0, L2 * 0.55, 0], [0, L2, 0], 0.045, 0.006, 5, { v: [0.07, 0.9] });
  g.cone(0.03, 0.2, 3, { p: [0.06, L2 * 0.5, 0], r: [0, 0, -1.9], v: 0.6 });
  WG.legLo = g.build();
  g = new Geo();
  g.box(0.5, 0.1, 0.6, { p: [0, 0.42, 0], v: 0.45 });
  for (const s of [-1, 1]) { g.cone(0.05, 0.4, 4, { p: [s * 0.2, 0.62, 0.3], r: [0.3, 0, 0], v: 0.85 }); g.box(0.04, 0.5, 0.06, { p: [s * 0.5, 0.1, 0.05], r: [0, 0, s * 0.5], v: 0.3 }); }
  WG.saddle = g.build();
  return WG;
}

function buildSpider(e, o) {
  const g = spiderGeos();
  const body = grp(e.root, 0, W_BODY, 0);
  part(e, g.thorax, body);
  const abd = grp(body, 0, 0.08, -0.5); part(e, g.abdomen, abd);
  const mL = grp(body, 0.2, -0.12, 0.85), mR = grp(body, -0.2, -0.12, 0.85);
  part(e, g.mandL, mL); part(e, g.mandR, mR);
  const legs = [];
  for (let i = 0; i < 8; i++) {
    const s = i < 4 ? 1 : -1, k = i % 4, ux = s * Math.sin(LEG_ANG[k]), uz = Math.cos(LEG_ANG[k]);
    legs.push({
      s, k, ux, uz, up: part(e, g.legUp, e.root), lo: part(e, g.legLo, e.root), group: (k + (s > 0 ? 0 : 1)) % 2,
      hip: [s * 0.46, -0.02, 0.62 - k * 0.3], home: [ux * LEG_R[k], uz * LEG_R[k]], fx: 0, fy: 0, fz: 0, step: null, seeded: false,
    });
  }
  e.rigW = { body, abd, mL, mR, legs, by: W_BODY, pitch: 0, roll: 0, abdA: 0, mand: 0.2 };
  if (o.rider) {
    part(e, g.saddle, body);
    const rr = makeHumanoid('rider', 1);
    rr.setHeld(weaponModel('spear')); rr.anim.armed = true; rr.anim.action = 'ride'; rr.anim.snap = true;
    rr.root.position.set(0, -0.36, -0.05);
    body.add(rr.root); e.meshes.push(...rr.meshes);
    e.riderRig = rr; e.riderCd = rand(1.5, 3); e.aim = { x: e.x, z: e.z, facing: e.facing };
  }
  e.seat = { y: 0.7, z: -0.05 }; e.height = 1.9;
}

const _H = new THREE.Vector3(), _F = new THREE.Vector3(), _K = new THREE.Vector3(), _D = new THREE.Vector3(), _U = new THREE.Vector3(), _T = new THREE.Vector3();
const _YV = new THREE.Vector3(0, 1, 0);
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
  L.up.position.copy(H);
  L.up.quaternion.setFromUnitVectors(_YV, _T.subVectors(_K, H).normalize());
  L.lo.position.copy(_K);
  L.lo.quaternion.setFromUnitVectors(_YV, _T.copy(H).addScaledVector(_D, d).sub(_K).normalize());
}
const footY = (x, z, e) => clamp(Terrain.heightAt(x, z), e.y - 1, e.y + 1);

function animSpider(e, dt) {
  const r = e.rigW, f = e.facing, cf = Math.cos(f), sf = Math.sin(f), a = e.atk;
  const wx = (lx, lz) => e.x + lx * sf + lz * cf, wz = (lx, lz) => e.z - lx * cf + lz * sf;
  let by = W_BODY + Math.sin(e.t * 9) * 0.03 * clamp01(e.speedNow / 2), pitch = 0, roll = 0;
  let abd = Math.sin(e.t * 2.3) * 0.06, mand = 0.25 + Math.sin(e.t * 5) * 0.15, mode = 'walk', rate = 12;
  if (!e.alive) { mode = 'dead'; by = lerp(W_BODY, 0.42, smooth(e.deadT / 0.45)); mand = 0.9; abd = -0.2; }
  else if (!e.grounded && !e.tamed) mode = 'air';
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
      const k = smooth(e.deadT / 0.5);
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
      L.fx = damp(L.fx, wx(ox, oz), q, dt); L.fz = damp(L.fz, wz(ox, oz), q, dt); L.fy = damp(L.fy, e.y + oy, q, dt);
      L.step = null;
    } else if (L.step) {
      const S = L.step;
      S.u += dt / stepDur;
      const u = Math.min(1, S.u), gy = footY(hx, hz, e);
      L.fx = lerp(S.x, hx, u); L.fz = lerp(S.z, hz, u); L.fy = lerp(S.y, gy, u) + Math.sin(u * PI) * 0.55;
      if (S.u >= 1) { L.step = null; L.fy = gy; stepping[L.group]--; if (chance(0.2)) FX.dust(L.fx, L.fz, 1, gy + 0.05, 1); }
    } else if (Math.hypot(L.fx - hx, L.fz - hz) > 0.8 && stepping[1 - L.group] === 0) {
      L.step = { u: 0, x: L.fx, y: L.fy, z: L.fz }; stepping[L.group]++;
    }
    const dx = L.fx - e.x, dz = L.fz - e.z;
    _F.set(dx * sf - dz * cf, L.fy - e.y, dx * cf + dz * sf);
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
