// The Gatebreaker (model: actors/ram.js). It has no eyes: it goes by what it hears and by what its whiskers touch. Whoever runs,
// strikes or lands is heard; whoever stands quite still, a little way off, is not. It lowers its head and runs at the last
// thing it heard, and it cannot turn while it runs: if there is a wall or a post at the end of that, so much the worse for it.
// What hits the shield of bone does it little harm. The flanks are soft.

import { G } from '../state.js';
import { ACCENT } from '../config.js';
import { angDiff, chance, clamp, clamp01, damp, lerp, rand, smooth } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { Terrain } from '../world/terrain.js';
import { Scars, TROUGH } from '../world/scars.js';
import { Shards } from '../world/props.js';
import { ramModel, ramSaddle, R_BODY } from '../actors/ram.js';
import { TYPES } from './enemy.js';
import { skinned, part, steer, mountStrike, trample, riderDmg } from './beasts.js';
import { beyond, edge, hurtPlayerArc, hurtPlayerCircle } from './combat.js';
import { kickUp, pound } from './strikes.js';

const PI = Math.PI;
const KEYS = ['by', 'pitch', 'roll', 'fx', 'headX', 'headY', 'headZ', 'feel', 'glow', 'flh', 'flk', 'frh', 'frk', 'hlh', 'hlk', 'hrh', 'hrk', 'splay', 'tail', 'sway'];
function build(e, o) {
  const J = skinned(e, ramModel());
  if (o.saddled) part(e, ramSaddle(), J.body);
  const P = {}, T = {}; for (const k of KEYS) P[k] = T[k] = 0; P.by = R_BODY;
  e.rigR = { J, P, T, swing: 0, swingV: 0 }; e.seat = { y: 1.6, z: 0.16 }; e.gait = rand(0, 6); e.dieSide = chance(0.5) ? 1 : -1;
}
function animate(e, dt) {
  const { J, P, T } = e.rigR, sp = e.alive ? e.speedNow : 0, run = clamp01((sp - 5) / 7), mov = clamp01(sp / 1);
  e.gait += dt * sp * lerp(2.3, 1.05, run);
  const ph = e.gait, A = lerp(0.36, 0.86, run) * mov, leg = (off, front) => { const s = Math.sin(ph + off), up = Math.max(0, -Math.cos(ph + off)); return [s * A, (front ? -1 : 1) * up * (0.55 + 0.5 * run) * mov]; }, o = (w, g) => lerp(w, g, run);
  [T.flh, T.flk] = leg(o(0, 0), true); [T.frh, T.frk] = leg(o(PI, 0.5), true); [T.hrh, T.hrk] = leg(o(0.5, PI + 0.6), false); [T.hlh, T.hlk] = leg(o(PI + 0.5, PI + 0.1), false);
  const sn = Math.sin(ph), breath = Math.sin(e.t * 1.7);
  T.by = R_BODY + 0.02 * breath - 0.05 * Math.abs(sn) * mov * (1 - run) + 0.1 * run * sn; T.pitch = run * 0.1 * Math.cos(ph); T.roll = sn * 0.055 * mov * (1 - run); T.fx = 0.02 * breath;
  T.headX = 0.1 + 0.05 * Math.sin(e.t * 1.1); T.headY = Math.sin(e.t * 0.9) * 0.28; T.headZ = Math.sin(e.t * 0.7 + 1) * 0.1; T.feel = 0.1 * Math.sin(e.t * 2.3); T.glow = 0.55 + 0.12 * breath; T.splay = 0; T.tail = 0.1; T.sway = 0.35;
  let rate = 12;
  const a = e.atk;
  if (!e.alive) {
    const k = smooth(e.deadT / 0.6); T.glow = 0; T.headY = 0; T.sway = 0; T.feel = -0.2; rate = 22;
    if (e.slain) { T.by = 0.66; T.roll = 0.08 * e.dieSide; T.splay = 0.95; T.flh = T.frh = -0.7; T.flk = T.frk = -0.3; T.hlh = T.hrh = 0.7; T.hlk = T.hrk = 0.4; T.headX = 0.34; T.headZ = 0.3 * e.dieSide; }
    else { T.roll = 1.38 * k * e.dieSide; T.by = lerp(R_BODY, 0.86, k); T.flh = T.frh = 0.35; T.hlh = T.hrh = -0.3; T.flk = T.frk = -0.4; T.hlk = T.hrk = 0.4; T.headX = 0.3; T.headZ = -0.25 * e.dieSide; }
  } else if (e.gift) { T.headY = Math.sin(e.t * 0.6) * 0.4; T.frh = -Math.max(0, Math.sin(e.t * 0.8) - 0.7) * 1.6; T.frk = T.frh * 1.2; }
  else if (e.dazeT > 0) {             // down on its knees, the shield in the sand
    T.by = 1.06 + 0.03 * Math.sin(e.t * 2.4); T.pitch = 0.2; T.roll = Math.sin(e.t * 1.9) * 0.08; T.headX = 0.3; T.headY = Math.sin(e.t * 1.6) * 0.3; T.headZ = Math.sin(e.t * 1.2) * 0.26;
    T.flh = T.frh = -0.75; T.flk = T.frk = 1.5; T.hlh = T.hrh = -0.34; T.hlk = T.hrk = 0.5; T.glow = 0.3 + 0.25 * Math.sin(e.t * 9); T.feel = -0.3; T.sway = 0.05;
  } else if (e.stunT > 0) {           // it has found the wall
    T.by = 1.3; T.roll = Math.sin(e.t * 13) * 0.05; T.headX = -0.34 + Math.sin(e.t * 9) * 0.1; T.headZ = Math.sin(e.t * 7) * 0.34; T.headY = Math.sin(e.t * 5) * 0.3; T.splay = 0.26; T.flh = 0.34; T.frh = -0.2; T.feel = 0.8; T.glow = 0.2;
  } else if (e.run) {                 // head down, everything behind it
    T.headX = 0.42; T.headY = 0; T.headZ = 0; T.feel = -0.9; T.glow = 1.25; T.pitch += 0.06; T.sway = 0.1; T.tail = 1.1; rate = 20;
  } else if (a) {
    const k = smooth(clamp01(a.t / a.windup)), s = a.struck ? clamp01((a.t - a.windup) / a.recover) : 0, c = 1 - smooth(s), R = a.variant || 1;
    T.headY = 0; T.headZ = 0;
    if (a.anim === 'charge') {        // it scrapes, and the light comes up in it
      const paw = Math.sin(e.t * 13); T.by = R_BODY - 0.24 * k; T.pitch = 0.1 * k; T.headX = 0.5 * k; T.frh = 0.5 * paw * k; T.frk = -0.5 * Math.max(0, -paw) * k; T.flh = -0.24 * k; T.hlh = T.hrh = -0.4 * k; T.hlk = T.hrk = 0.55 * k; T.feel = lerp(1.1, -0.9, k); T.glow = 0.5 + 0.9 * k * k; T.tail = 1.1 * k; T.roll = 0.03 * Math.sin(e.t * 31) * k;
    } else if (a.anim === 'gore') {   // a hook to one side, and up
      if (!a.struck) { T.headX = 0.46 * k; T.headY = 0.62 * R * k; T.headZ = 0.34 * R * k; T.by = R_BODY - 0.16 * k; T.fx = 0.1 * k; T.glow = 1; }
      else { T.headX = -0.62 * c; T.headY = -0.6 * R * c; T.headZ = -0.42 * R * c; T.by = R_BODY + 0.08 * c; T.fx = -0.14 * c; T.glow = 1; rate = 34; }
    } else if (a.anim === 'stamp') {  // up on its hind legs, and down with both of the others
      if (!a.struck) { T.pitch = -0.62 * k; T.by = R_BODY + 0.44 * k; T.flh = T.frh = -0.6 * k; T.flk = T.frk = 1.0 * k; T.hlh = T.hrh = 0.5 * k; T.hlk = T.hrk = 0.12 * k; T.headX = -0.2 * k; T.feel = 0.9 * k; T.glow = 1.1; }
      else { T.pitch = 0.16 * c; T.by = R_BODY - 0.26 * c; T.flh = T.frh = -0.15 * c; T.headX = 0.35 * c; T.glow = 0.9; rate = 34; }
    }
  } else if (!e.tamed && e.listen > 0) { T.headX = -0.12; T.headY = Math.sin(e.t * 1.9) * 0.85; T.headZ = Math.sin(e.t * 1.9 + 0.6) * 0.2; T.feel = 0.9; }      // where did it go?
  if (e.tamed && !a && !e.run) T.headY = 0;
  for (const k of KEYS) P[k] = damp(P[k], T[k], k === 'headY' ? rate * 0.6 : rate, dt);
  J.body.position.y = P.by; J.body.rotation.set(P.pitch, 0, P.roll); J.fore.rotation.x = P.fx;
  J.head.rotation.set(P.headX - (e.alive ? P.pitch * 0.7 : 0), P.headY, P.headZ, 'YXZ');
  const up = P.pitch;                 // the legs hang from a body that has tilted
  J.FLh.rotation.x = P.flh - up * 0.4; J.FLk.rotation.x = P.flk; J.FRh.rotation.x = P.frh - up * 0.4; J.FRk.rotation.x = P.frk; J.HLh.rotation.x = P.hlh - up; J.HLk.rotation.x = P.hlk; J.HRh.rotation.x = P.hrh - up; J.HRk.rotation.x = P.hrk;
  J.FLh.rotation.z = J.HLh.rotation.z = P.splay; J.FRh.rotation.z = J.HRh.rotation.z = -P.splay;
  J.tail0.rotation.set(P.tail, Math.sin(e.t * 2.1) * P.sway, 0); J.tail1.rotation.set(P.tail * 0.6, Math.sin(e.t * 2.1 - 0.9) * P.sway * 1.3, 0);
  for (const [b, s] of [[J.wL, 1], [J.wR, -1]]) b.rotation.set(-P.feel * 0.62 + 0.08 * Math.sin(e.t * 3.1 + s), s * (0.1 * Math.sin(e.t * 2.3 + s) + 0.1), s * (0.06 * Math.sin(e.t * 1.9)));
  // the chain on its collar
  const R = e.rigR, h = Math.min(dt, 1 / 30); R.swingV += ((-sp * 0.05 * (e.run ? 1.4 : 1) + 0.03 * Math.sin(ph)) * 60 - R.swing * 60 - R.swingV * 5) * h; R.swing += R.swingV * h; J.chain.rotation.set(clamp(R.swing, -1.2, 1.2) - P.pitch, 0, -P.roll);
  const g = clamp(P.glow, 0, 1.3); J.gill.scale.set(0.9 + 0.1 * clamp01(g * 1.6), 0.9 + 0.1 * clamp01(g * 1.6), 1); J.slit.scale.setScalar(g > 0.25 ? 1 : 0.93);
  e.seatBob = P.by - R_BODY + Math.max(0, -P.pitch) * 0.1; if (e.bear) e.bear(dt);
  // breath from the slits
  R.puff = (R.puff || rand(0, 2)) - dt * (e.run ? 14 : a && a.anim === 'charge' ? 7 : 0.6);
  if (R.puff < 0 && e.alive && e.seen !== false) { R.puff = 1; const hot = e.run || (a && a.anim === 'charge'), f = e.facing, S = e.size, s = chance(0.5) ? 1 : -1, x = e.x + (Math.cos(f) * 1.9 - Math.sin(f) * 0.8 * s) * S, z = e.z + (Math.sin(f) * 1.9 + Math.cos(f) * 0.8 * s) * S;
    FX.smoke(x, e.y + 0.95 * S, z, (hot ? 0.3 : 0.18) * S, hot ? 0.5 : 0.8, { pal: 'dust', vx: Math.cos(f + 1.2 * s) * (hot ? 2.6 : 0.7), vz: Math.sin(f + 1.2 * s) * (hot ? 2.6 : 0.7), vy: 0.7, drag: 3, grow: 2.1 });
    if (hot) FX.spawn(x, e.y + 1 * S, z, Math.cos(f + s) * 2, rand(0.5, 2), Math.sin(f + s) * 2, rand(0.25, 0.5), rand(0.06, 0.12), 1, 2, e.y, ACCENT.vita.hot, ACCENT.vita.deep); }
}

// ---------------------------------------------------------------- what it hears
// Its idea of where the gladiator is. It keeps to the last sound until there is another.
function hear(e, dt) {
  const p = G.player, d = Math.hypot(p.x - e.x, p.z - e.z), moving = p.speedNow || 0;
  const loud = !!e.master || !!p.mount || !!p.rolling || !!p.atk || p.wrathT > 0 || !p.grounded || moving > 1.4 || d < 3.4 + e.r || p.exec;
  e.hush = loud ? 0 : (e.hush || 0) + dt;
  if (!e.heard || e.hush < 0.45) { e.heard = { x: p.x, z: p.z }; e.listen = 0; } else { e.listen = 1; if (!e.hinted && d < 14) { e.hinted = true; FX.text(e.x, e.y + e.height + 0.9, e.z, 'IT CANNOT HEAR YOU', 'dim'); } }
  const P = e.toPlayer(); if (e.hush >= 0.45) { const dx = e.heard.x - e.x, dz = e.heard.z - e.z; P.dx = dx; P.dz = dz; P.d = Math.hypot(dx, dz); P.ang = Math.atan2(dz, dx); P.lost = true; }
  return P;
}
// how far it can run that way before something stands in it
function room(e, ang, max) {
  const c = Math.cos(ang), s = Math.sin(ang); let y = e.y;
  for (let d = 1; d < max; d += 0.5) { const x = e.x + c * d, z = e.z + s * d, h = Terrain.heightAt(x, z); if (beyond(x, z, 0.7) > 0 || h < y - 1.8 || h > y + 1.2) return d + 0.6; y = h; }
  return max;
}

// ---------------------------------------------------------------- what it does
export function charge(e, ang, o = {}) {
  const len = clamp(room(e, ang, 19), 6, 19), w = o.windup ?? 0.95;
  const tele = FX.teleLine(e.x, e.z, ang, len, 2.7 * e.size, w, { follow: e, followAng: true, y: e.y }); e.facing = ang; Audio.play('growl');
  e.startAttack({ anim: 'charge', windup: w, recover: 2.6, tele, track: 0, cd: o.cd ?? rand(1.6, 2.6),
    during(en, dt, k) { if (k < 0.66) { const P = hear(en, dt); en.face(P.ang, 3.4, dt); } if (chance(dt * 12)) kickUp(en.x - Math.cos(en.facing) * 0.6, en.z - Math.sin(en.facing) * 0.6, en.y, en.facing + PI, 1, 4, 0.24); },
    strike(en) { en.run = { t: 0, ang: en.facing, hit: new Set(), left: 22, dmg: (o.dmg ?? 27) * en.dmgMul }; Audio.play('roar'); FX.dust(en.x, en.z, 10, en.y + 0.1, 6); FX.shake(0.2); },
    after(en, dt) { if (en.run) running(en, dt); } });
}
const over = (e) => { e.run = null; if (e.atk) { e.atk.recover = Math.max(0.01, e.atk.t - e.atk.windup) + 0.45; } };
// the run itself, wild or under a rider. Returns true while it lasts
export function running(e, dt, rider = null) {
  const R = e.run, c = Math.cos(R.ang), s = Math.sin(R.ang), v = 15.5 * clamp01(0.35 + R.t * 2.4), x = e.x, z = e.z; R.t += dt;
  e.facing = R.ang; e.advance(v, dt, R.ang);
  const went = Math.hypot(e.x - x, e.z - z), head = e.hitWall && edge.x * c + edge.z * s < -0.5; R.left -= went; R.stuck = went < v * dt * 0.35 ? (R.stuck || 0) + dt : 0;
  R.step = (R.step || 0) - went; if (R.step < 0) { R.step = 1.5; FX.shake(0.14); Scars.add(TROUGH, e.x - c, e.z - s, R.ang, 1, 0.8 * e.size, 0.8); kickUp(e.x - c * 1.2, e.z - s * 1.2, e.y, R.ang + PI, 3, 5, 0.3); }
  if (rider) trample(e, R.hit, R.dmg, { kb: 20, stun: 1.2 });
  else {
    if (!R.hit.has(G.player) && hurtPlayerCircle(e.x + c * 1.2 * e.size, e.z + s * 1.2 * e.size, 1.35 * e.size, R.dmg, { kb: 19, y: e.y, height: 2.2 * e.size, attacker: e, src: 'melee' })) { R.hit.add(G.player); FX.shake(0.6); }
    // it does not know its friends either
    for (const t of G.enemies) if (t !== e && t.alive && !t.untargetable && !t.noCollide && !R.hit.has(t) && t !== e.master && Math.abs(t.y - e.y) < 2 && Math.hypot(t.x - e.x - c * 0.8, t.z - e.z - s * 0.8) < t.r + e.r + 0.2) { R.hit.add(t); t.hurt(R.dmg * 1.1, { fromX: e.x - c, fromZ: e.z - s, kb: 16, stun: 1.2, heavy: true, src: 'beast' }); if (t.def.struckBy) t.def.struckBy(t, e); Audio.play('heavyHit'); }
  }
  if (head || R.stuck > 0.09) { crash(e, c, s, rider); return false; }
  if (R.left <= 0 || (!rider && R.t > 1.75)) { over(e); return false; }
  return true;
}
function crash(e, c, s, rider) {
  const S = e.size, x = e.x + c * 1.9 * S, z = e.z + s * 1.9 * S; over(e);
  Audio.play('heavyHit'); Audio.play('land'); FX.shake(rider ? 0.5 : 0.95); FX.kick(Math.atan2(s, c), 0.4); FX.dust(x, z, 14, e.y + 0.1, 6); FX.ring(x, z, 0.4, 3.4, 0.3, { y: e.y }); FX.spray(x, e.y + 1.2, z, 1.9, 'white', { n: 15, dur: 0.18 });
  Shards.throw('rock', x, e.y + 1.2, z, 12, { ang: Math.atan2(-s, -c), spread: 1.3, speed: 6, up: 5, size: 0.6 });
  if (rider) return;
  if (e.atk) e.endAttack(1.2); e.stunT = e.stunned = 2.5; e.hurt(e.maxHp * 0.05, { src: 'hazard', quiet: true });
  if (e.alive) FX.text(e.x, e.y + e.height + 0.7, e.z, 'STUNNED', 'word');
  if (e.shed) e.shed('crash');
}
// Called by its master (master.js): there it goes, and stands
function heeling(e, dt) {
  const H = e.heel, m = H.who, dx = m.x - e.x, dz = m.z - e.z; H.t -= dt;
  if (H.t <= 0 || !m.alive || m.downT > 0 || m.stunT > 0 || m.on) { e.heel = null; return false; }
  e.face(Math.atan2(dz, dx), 5, dt); if (Math.hypot(dx, dz) > 3.2) e.advance(e.speed * 2.1, dt); return true;
}
function gore(e) {
  const reach = 2.7 + e.r, tele = FX.teleCone(e.x, e.z, e.facing, 1.9, reach, 0.5, { follow: e, followAng: true, y: e.y });
  e.startAttack({ anim: 'gore', windup: 0.5, recover: 0.55, tele, track: 3, cd: 1.3, variant: chance(0.5) ? 1 : -1,
    strike(en) { Audio.play('heavySwing'); FX.slash(en.x, en.y + 1.0, en.z, en.facing, reach, 1.9, { dir: -en.atk.variant, foe: true, dur: 0.2, inner: 0.55, tilt: -0.5, rag: 0.4 }); kickUp(en.x + Math.cos(en.facing) * 2.4, en.z + Math.sin(en.facing) * 2.4, en.y, en.facing, 5, 5, 0.26);
      hurtPlayerArc(en.x, en.z, en.facing, reach, 1.9, 18 * en.dmgMul, { kb: 14, y: en.y, attacker: en, src: 'melee' }); } });
}
// whoever stands beside it or behind it: up, and down on everything within reach
function stamp(e) {
  const r = 3.7 * e.size, x = e.x + Math.cos(e.facing) * 0.5, z = e.z + Math.sin(e.facing) * 0.5, tele = FX.teleCircle(x, z, r, 0.82, { y: e.y });
  e.startAttack({ anim: 'stamp', windup: 0.82, recover: 0.7, tele, track: 0, cd: 1.5,
    strike(en) { pound(x, z, en.y, r, { pal: 'ire' }); FX.shake(0.7); Audio.play('heavyHit'); hurtPlayerCircle(x, z, r, 20 * en.dmgMul, { ground: true, kb: 13, y: en.y, height: 0.9, attacker: en, src: 'melee' }); } });
}

TYPES.ram = {
  id: 'ram', trail: 'paw', name: 'Gatebreaker', shade: [2.4, 1.3], r: 1.28, mass: 11, height: 2.7, hp: 215, speed: 3.3, credits: 34, mount: true, dash: 'Charge', kbMul: 0.3, poise: true, stunMul: 0.35, weight: 1,
  build,
  init(e) { e.cd = rand(0.4, 1); e.listen = 0; },
  ai(e, dt) {
    e.cd -= dt; if (e.heel && heeling(e, dt)) return;
    const P = hear(e, dt), off = Math.abs(angDiff(e.facing, P.ang));
    if (P.lost) { e.face(P.ang + Math.sin(e.t * 0.9) * 0.7, 1.4, dt); if (P.d > 3) e.advance(e.speed * 0.45, dt, P.ang); }
    else { e.face(P.ang, P.d < 5 ? 2.6 : 3.4, dt); if (P.d > 3.6 && off < 1) e.advance(e.speed * (P.d < 6 ? 0.55 : 0.85), dt); }
    if (e.cd > 0 || !e.canAttack()) return;
    if (P.d < 4.6 && off > 1.15 && !P.lost) stamp(e);
    else if (P.d < 4.2 && off < 0.6) gore(e);
    else if (P.d > 4 && P.d < 18 && !P.cut && off < 0.45) charge(e, P.ang);
  },
  // the shield, and the soft parts
  hurtMul(e, o) {
    if (e.stunT > 0 || e.dazeT > 0) return 1.5;
    if (o.fromX === undefined || e.tamed || o.src === 'hazard' || o.src === 'plunge') return 1;
    if (Math.abs(angDiff(e.facing, Math.atan2(o.fromZ - e.z, o.fromX - e.x))) > 0.8) return 1;
    if (e.t - (e.boneT || -9) > 0.7) { e.boneT = e.t; const c = Math.cos(e.facing), s = Math.sin(e.facing); FX.sparks(e.x + c * 1.9, e.y + 1.4, e.z + s * 1.9, 9, c, s, 5); FX.text(e.x + c, e.y + e.height, e.z + s, 'BONE', 'dim'); }
    return 0.35;
  },
  // shed: whoever sits on its back is thrown (master.js)
  onDaze(e) { e.run = e.heel = null; if (e.shed) e.shed('wounded'); }, onTame(e) { e.run = e.heel = null; if (e.shed) e.shed('taken'); },
  onDeath(e) { e.run = null; if (e.shed) e.shed('dead'); FX.shake(0.4); FX.dust(e.x, e.z, 12, e.y + 0.1, 5); },
  ride(e, dt, mv, input, rider) {
    e.rideCd -= dt; e.dashCd -= dt;
    if (e.run) { const w = Math.atan2(mv.z, mv.x); if (Math.hypot(mv.x, mv.z) > 0.2) e.run.ang += clamp(angDiff(e.run.ang, w), -1.3 * dt, 1.3 * dt); running(e, dt, rider); return; }
    if (e.atk) e.tickAttack(dt);
    steer(e, dt, mv, 7.4, 5.5);
    if ((input.attack || input.attackHeld) && e.rideCd <= 0 && !e.atk) {
      e.rideCd = 0.72; e.side = -(e.side || 1);
      e.startAttack({ anim: 'gore', windup: 0.16, recover: 0.4, track: 0, cd: 0, variant: e.side, strike(en) { mountStrike(en, rider, 2.6, 2.1, 44, { kb: 19, stun: 0.7, dir: -en.atk.variant }); } });
    }
    if (input.roll && e.dashCd <= 0) { e.dashCd = 2.6; if (e.atk) e.endAttack(0); e.run = { t: 0.1, ang: e.facing, hit: new Set(), left: 13, dmg: riderDmg(rider, 62) }; Audio.play('roar'); FX.dust(e.x, e.z, 8, e.y + 0.1, 5); }
  },
  animate,
  loot: () => (chance(0.4) ? { vial: true } : {}),
};
