// Who is about in the Dust Works (the Gyre).
//   Addicts: whoever they were, they still wear the suit of the Imperium. They hunt nobody (stray.js); but what comes within reach of
//     them they take hold of, and do not let go of before it has rolled them off.
//   Assistants: keep away, throw what they carry, run for the bell, and put a needle into the nearest addict.
//   Dust Masters: a head taller than the rest, behind a censer on a pole. Their stroke leaves dust; their staff calls what lives in it.
//   Stragglers: young worms, no longer than a man, that got away. They go through the drifts as if those were water.

import { THREE, gfx, disposeTree } from '../core/gfx.js';
import { G } from '../state.js';
import { DUSTY, RAMP } from '../config.js';
import { TAU, angDiff, chance, clamp, clamp01, damp, lerp, makeRng, rand, smooth } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { Terrain } from '../world/terrain.js';
import { Shards } from '../world/props.js';
import { BELLS, DRIFTS, driftAt, sees } from '../world/gyremap.js';
import { weaponModel } from '../items/models.js';
import { instance } from '../actors/rig.js';
import { youngModel, petAng, YN, YSP, YPET } from '../actors/youngworm.js';
import { TYPES, spawnEnemy, stalk } from './enemy.js';
import { buildHumanoid, animHumanoid, meleeAttack } from './gladiators.js';
import { hurtPlayerArc, hurtPlayerCircle, moveEntity } from './combat.js';
import { spawnProjectile } from './items.js';
import { foeSwing, paintOf, pound } from './strikes.js';
import { newWalk, stray } from './stray.js';
import { High, UP, puff } from './haze.js';

const PI = Math.PI, V3 = THREE.Vector3, BY_HAND = new Set(['melee', 'plunge', 'slide', 'stomp', 'thrown']);
const facing = (e, P, tol = 0.5) => Math.abs(angDiff(e.facing, P.ang)) < tol;
const behind = (e, o) => o.fromX !== undefined && Math.cos(angDiff(e.facing, Math.atan2(o.fromZ - e.z, o.fromX - e.x))) < -0.15;
const motes = (x, y, z, n = 3, pal = 'worm', k = 1) => { for (let i = 0; i < n; i++) FX.smoke(x + rand(-0.4, 0.4) * k, y + rand(-0.2, 0.4) * k, z + rand(-0.4, 0.4) * k, rand(0.12, 0.22) * k, rand(0.4, 0.8), { pal, vy: rand(0.4, 1.4), grow: 1.9 }); };

// ================================================================ DUST ADDICT
const SUITS = ['addict', 'addictB', 'addictC'], SEES = 2.3, HOLD = 1.2;
const free = (e, stun = 0.8) => { e.held = 0; e.cd = rand(2.5, 4); e.pose = null; e.stunT = Math.max(e.stunT, stun); };
// They reach for whoever is nearest: that need not be the gladiator.
function clutch(e) {
  e.startAttack({ anim: 'clutch', windup: 0.46, recover: 0.5, cd: 1.6, track: 5, tele: FX.teleCone(e.x, e.z, e.facing, 1.1, 2.3, 0.46, { follow: e, followAng: true, y: e.y }),
    strike(en) { Audio.play('whoosh'); en.atk.got = false; },
    after(en, dt, k) {
      const a = en.atk, p = G.player; if (k < 0.55) en.advance(6.2 * (1 - k), dt); if (a.got || k > 0.75) return;
      const x = en.x + Math.cos(en.facing) * 0.55, z = en.z + Math.sin(en.facing) * 0.55;
      if (hurtPlayerCircle(x, z, 0.62, 4 * en.dmgMul, { y: en.y, kb: 0, attacker: en, src: 'melee' })) { a.got = true; if (!p.mount && !p.wrath) { en.endAttack(0); en.held = HOLD; High.breathe(0.05); Audio.play('moan', 1.6); FX.text(en.x, en.y + 2.4, en.z, 'HELD: ROLL', 'dim'); } return; }
      const q = G.enemies.find((o) => o !== en && o.alive && !o.untargetable && o.type !== 'double' && Math.hypot(o.x - x, o.z - z) < 0.5 + o.r); if (q) { a.got = true; q.hurt(9, { fromX: en.x, fromZ: en.z, kb: 4, src: 'claw', heavy: true }); if (q.asleep && G.round.wake) G.round.wake(q); }
    } });
}
TYPES.addict = {
  id: 'addict', name: 'Dust Addict', r: 0.44, mass: 1.3, hp: 34, speed: 1.1, credits: 5, weight: 0.01, unmoved: true, shade: [0.8, 0.66],
  build(e, o) { const v = o.kind ?? Math.floor(Math.random() * 3); buildHumanoid(e, SUITS[v % 3], 1.04); e.rig.anim.variant = e.side = Math.random() < 0.5 ? -1 : 1; },
  init(e, o) { e.rng = makeRng(o.seed ?? Math.floor(Math.random() * 1e9)); e.walk = newWalk(e.rng, e.facing); e.home = { x: e.x, z: e.z }; e.held = 0; e.wildT = 0; e.moanT = rand(2, 9); },
  // what draws them, a little: the way home, a drift, one of their own, a noise
  drawn(e) {
    const h = Math.hypot(e.home.x - e.x, e.home.z - e.z); if (h > 7) return { ang: Math.atan2(e.home.z - e.z, e.home.x - e.x), k: Math.min(3.5, h / 5) };
    if ((e.lureT = (e.lureT || 0) - 1) > 0) return e.lure; e.lureT = 40; let best = null, bd = 6;
    for (const [x, z, r] of DRIFTS) { const d = Math.hypot(x - e.x, z - e.z) - r * 0.5; if (d > 0.3 && d < bd) { bd = d; best = [x, z]; } }
    for (const q of G.enemies) if (q !== e && q.type === 'addict' && q.alive) { const d = Math.hypot(q.x - e.x, q.z - e.z); if (d > 1.6 && d < bd * 0.8) { bd = d; best = [q.x, q.z]; } }
    return (e.lure = best && { ang: Math.atan2(best[1] - e.z, best[0] - e.x), k: 1 });
  },
  wander(e, dt) {
    const v = stray(e.walk, dt, e.rng, e.hitWall, this.drawn(e)); e.hitWall = false; e.face(e.walk.ang, 5, dt); if (v) e.advance(e.speed * v, dt, e.walk.ang); if (e.walk.mode === 'stop') e.rig.anim.variant = e.walk.tilt;
    e.pose = 'stray'; if ((e.moanT -= dt) < 0) { e.moanT = rand(6, 15); if (e.seen && Math.hypot(G.player.x - e.x, G.player.z - e.z) < 12) Audio.play('moan', 0.7); }
  },
  doze(e, dt) { this.wander(e, dt); },
  ai(e, dt) {
    const p = G.player, at = p.mount || p, dx = at.x - e.x, dz = at.z - e.z, d = Math.hypot(dx, dz), near = d < SEES && Math.abs(at.y - e.y) < 1.2 && p.alive; e.cd -= dt;
    if (e.held > 0) {                                          // hanging on
      e.held -= dt; e.pose = 'clutch'; e.face(Math.atan2(dz, dx), 12, dt); p.slowT = Math.max(p.slowT, 0.12);
      if (p.rolling || p.mount || !p.alive || d > 2.4) { e.kx = -dx * 9; e.kz = -dz * 9; free(e, 1); FX.text(e.x, e.y + 2.3, e.z, 'SHAKEN OFF', 'dim'); Audio.play('land'); return; }
      if (d > 0.72) moveEntity(e, (dx / d) * (d - 0.7), (dz / d) * (d - 0.7));
      if (e.held <= 0) { hurtPlayerCircle(e.x, e.z, 1.3, 7 * e.dmgMul, { y: e.y, kb: 5, attacker: e, src: 'melee' }); High.breathe(0.08); motes(p.x, p.y + 1.6, p.z, 4); free(e, 0); }
      return;
    }
    if (e.wildT > 0) {                                         // somebody has put a needle into them
      e.wildT -= dt; e.pose = null; stalk(e, dt, { range: 0.9, speedMul: 3.6, weave: 0.9 }); if (chance(dt * 12)) motes(e.x, e.y + 1.5, e.z, 1, 'high');
      if (d < 1.9 && e.cd <= 0 && G.state !== 'dead') clutch(e); return;
    }
    if (near && e.cd <= 0 && G.state !== 'dead' && (e.stung || chance(dt * 0.5))) { e.stung = false; e.face(Math.atan2(dz, dx), 40, 0.1); clutch(e); return; }
    if (d > 6) e.stung = false; this.wander(e, dt); if (e.stung) { e.walk.ang += angDiff(e.walk.ang, Math.atan2(dz, dx)) * Math.min(1, 2.2 * dt); }
  },
  animate(e, dt) { const A = e.rig.anim, v = A.variant; animHumanoid(e, dt); if (e.alive && !e.atk && !e.slain) A.variant = v || e.side; if (e.alive && e.pose === 'stray') A.moving = damp(A.moving, clamp01(e.speedNow / 1.4), 8, dt); if (e.alive && e.seen !== false && chance(dt * 1.6)) motes(e.x, e.y + 1.5, e.z, 1); },
  onHurt(e, dmg, o) { e.stung = true; e.held = 0; if (o.src !== 'hazard') motes(e.x, e.y + 1.3, e.z, 4); },
  onDeath(e) { motes(e.x, e.y + 1, e.z, 7); },
  loot: () => (chance(0.05) ? { vial: true } : {}),
};

// ================================================================ LAB ASSISTANT
// What comes down goes to the head of whoever stands there
export function flask(e, x, y, z, to, o = {}) {
  const T = o.T ?? 0.7, g = 21, gy = Terrain.heightAt(to.x, to.z), y1 = gy > e.y - 3 ? gy : e.y, d = Math.hypot(to.x - x, to.z - z);
  spawnProjectile({ kind: 'spit', fume: 'dust', x, y, z, ang: Math.atan2(to.z - z, to.x - x), speed: d / T, vy: (y1 + 0.1 - y) / T + (g * T) / 2, grav: g, life: 2.4, owner: 'enemy', from: e, dmg: o.dmg ?? 5, kb: 3, size: 0.8, src: 'shot', aloft: true,
    onLand(q) { const p = G.player; Shards.throw('glass', q.x, y1 + 0.3, q.z, 6, { speed: 4, y0: y1 }); Audio.play('break'); puff(q.x, q.z, { y: y1, r: o.r ?? 1.7, dur: o.dur ?? 3 }); if (p.alive && Math.hypot(p.x - q.x, p.z - q.z) < 1.35 && Math.abs(p.y - y1) < 1.6 && !(p.iT > 0)) { p.hurt(o.dmg ?? 5, { fromX: q.x, fromZ: q.z, src: 'shot', kb: 3 }); High.dose(UP.dose); } } });
  FX.teleCircle(to.x, to.z, 1.35, T, { y: y1 });
}
function toss(e) {
  const p = G.player, w = 0.6, to = { x: p.x + clamp(p.vx || p.moveX || 0, -6, 6) * 0.4, z: p.z + clamp(p.vz || p.moveZ || 0, -6, 6) * 0.4 }; if (Terrain.heightAt(to.x, to.z) < p.y - 1.5) { to.x = p.x; to.z = p.z; }
  e.startAttack({ anim: 'throw', windup: w, recover: 0.5, cd: 2.3, track: 6, tele: FX.teleCircle(to.x, to.z, 1.35, w + 0.7, { y: Terrain.heightAt(to.x, to.z) }), strike(en) { Audio.play('throw'); flask(en, en.x + Math.cos(en.facing) * 0.5, en.y + 1.9, en.z + Math.sin(en.facing) * 0.5, to); en.bare = 2.4; } });
}
// The bell calls whichever Dust Master is nearest, wherever they are
export function ringBell(e) {
  const at = BELLS[e.bell]; Audio.play('bell'); FX.ring(at[0], at[1], 0.4, 7, 0.8, { y: 0.1, color: DUSTY.core }); FX.text(e.x, e.y + 2.6, e.z, 'ALARM', 'word'); e.rung = true; e.bell = null;
  const near = G.enemies.filter((q) => q.type === 'duster' && q.alive).sort((a, b) => Math.hypot(a.x - e.x, a.z - e.z) - Math.hypot(b.x - e.x, b.z - e.z))[0]; if (near && near.asleep && G.round.wake) { G.round.wake(near); FX.text(near.x, near.y + 3, near.z, 'CALLED', 'dim'); }
}
TYPES.assistant = {
  id: 'assistant', name: 'Lab Assistant', r: 0.42, mass: 1.3, hp: 30, speed: 3.4, credits: 9, shade: [0.84, 0.72],
  build(e) { buildHumanoid(e, 'assistant', 0.98); e.heldAs = 'flask'; e.rig.setHeld(weaponModel('flask'), 1); e.rig.anim.armed = true; }, init(e) { e.bell = null; e.rung = false; e.bare = 0; e.needleT = rand(0.5, 2); },
  ai(e, dt) {
    e.cd -= dt; e.needleT -= dt; e.bare -= dt; if (e.rig.held) e.rig.held.visible = !(e.bare > 0); const P = e.toPlayer(), p = G.player;
    // the first thing any of them thinks of is the bell
    if (!e.rung) { e.rung = true; let k = -1, bd = 15; BELLS.forEach(([x, z], i) => { const d = Math.hypot(x - e.x, z - e.z); if (d < bd && !G.enemies.some((q) => q !== e && q.alive && q.bell === i) && sees(e.x, e.z, x, z)) { bd = d; k = i; } }); if (k >= 0 && G.enemies.some((q) => q.type === 'duster' && q.alive && q.asleep)) { e.bell = k; FX.text(e.x, e.y + 2.5, e.z, 'TO THE BELL', 'dim'); } }
    if (e.bell !== null) { const [x, z] = BELLS[e.bell], a = Math.atan2(z - e.z, x - e.x), d = Math.hypot(x - e.x, z - e.z); e.face(a, 10, dt); if (e.advance(4.4, dt, a) && (e.stuck = (e.stuck || 0) + dt) > 1.2) e.bell = null; if (d < 1.25) ringBell(e); return; }
    // somebody near who has had some already
    if (e.needleT <= 0) {
      const q = G.enemies.find((o) => o.type === 'addict' && o.alive && !(o.wildT > 0) && !(o.held > 0) && Math.hypot(o.x - e.x, o.z - e.z) < 6);
      if (q) { const a = Math.atan2(q.z - e.z, q.x - e.x), d = Math.hypot(q.x - e.x, q.z - e.z); e.face(a, 10, dt); if (d > 1.15) { e.advance(4, dt, a); if ((e.chaseT = (e.chaseT || 0) + dt) > 3) { e.needleT = 5; e.chaseT = 0; } return; } e.needleT = rand(9, 14); e.chaseT = 0;
        e.startAttack({ anim: 'stab', windup: 0.5, recover: 0.4, cd: 1.2, strike() { if (!q.alive || Math.hypot(q.x - e.x, q.z - e.z) > 2) return; if (q.asleep && G.round.wake) G.round.wake(q); q.wildT = 6; q.cd = 0.4; FX.star(q.x, q.y + 1.6, q.z, 1.2, 'high', { dur: 0.14, points: 9 }); FX.text(q.x, q.y + 2.4, q.z, 'WILD', 'word'); Audio.play('moan', 2); } }); return; }
      e.needleT = 1.5;
    }
    e.face(P.ang, 9, dt);
    if (P.d < 4.6) { const back = P.ang + PI, side = e.advance(e.speed, dt, back) ? back + 1.35 * e.strafe : null; if (side !== null) { if (e.advance(e.speed, dt, side)) e.strafe *= -1; } } else if (P.d > 9.5 || P.cut) e.advance(e.speed * 0.8, dt, P.ang); else e.advance(e.speed * 0.4, dt, P.ang + (PI / 2) * e.strafe);
    if (e.cd > 0 || !facing(e, P) || !e.canAttack()) return;
    if (P.d < 1.7) { meleeAttack(e, { anim: 'stab', windup: 0.5, recover: 0.5, range: 1.5, arc: 0.9, dmg: 6, kb: 2, cd: 1.6 }); const S = e.atk.strike; e.atk.strike = (en) => { const hp = p.hp; S(en); if (p.hp < hp) High.dose(UP.dose); }; }
    else if (P.d < 11 && !P.cut && sees(e.x, e.z, p.x, p.z)) toss(e);
  },
  animate(e, dt) { animHumanoid(e, dt); },
  onDeath(e, o) { if (o.fell || e.bare > 0) return; Shards.throw('glass', e.x, e.y + 1.2, e.z, 5, { speed: 4, y0: e.y }); puff(e.x, e.z, { y: e.y, r: 1.5, dur: 2.2 }); },
  loot: () => (chance(0.22) ? { vial: true } : {}),
};

// ================================================================ DUST MASTER
const lampOf = (e, out) => { const h = e.rig.held; if (!h) return null; h.updateWorldMatrix(true, false); return out.set(0.2, 0, 0.9).applyMatrix4(h.matrixWorld); }, _l = new V3();
function sweep(e) {
  const reach = 3.3 + e.r, arc = 2.7, w = 0.82;
  e.startAttack({ anim: 'slash', windup: w, recover: 0.75, tele: FX.teleCone(e.x, e.z, e.facing, arc, reach, w, { follow: e, followAng: true, y: e.y }), cd: 1.5, track: 3, variant: chance(0.5) ? 1 : -1, during(en, dt, k) { if (k > 0.6) en.advance(2.4, dt); },
    strike(en) { Audio.play('heavySwing'); foeSwing(en, 'slash', reach, arc, en.atk.variant); hurtPlayerArc(en.x, en.z, en.facing, reach, arc, 16 * en.dmgMul, { kb: 13, y: en.y, attacker: en, src: 'melee' }); for (const a of [-0.8, 0.1, 0.9]) { const q = en.facing + a * en.atk.variant, x = en.x + Math.cos(q) * 2.4, z = en.z + Math.sin(q) * 2.4; if (Terrain.heightAt(x, z) > en.y - 1) puff(x, z, { y: en.y, r: 1.25, dur: 2.2, quiet: a > -0.8 }); } } });
}
const called = (e) => G.enemies.filter((q) => q.type === 'straggler' && q.alive && q.caller === e).length;
function summon(e) {
  const w = 0.95, R = 2.7; e.callT = rand(9, 13);
  e.startAttack({ anim: 'slam', windup: w, recover: 0.9, cd: 1.4, tele: FX.teleCircle(e.x, e.z, R, w, { y: e.y, follow: e }),
    strike(en) {
      pound(en.x, en.z, en.y, R, { pal: 'ire' }); FX.shake(0.45); Audio.play('bell'); hurtPlayerCircle(en.x, en.z, R, 15 * en.dmgMul, { kb: 14, y: en.y, attacker: en, src: 'melee', ground: true }); FX.ring(en.x, en.z, 0.6, 9, 0.9, { y: en.y + 0.05, color: DUSTY.core });
      const D = DRIFTS.filter(([x, z]) => Math.hypot(x - en.x, z - en.z) < 11).sort((a, b) => Math.hypot(a[0] - en.x, a[1] - en.z) - Math.hypot(b[0] - en.x, b[1] - en.z)), n = Math.min(2, 3 - called(en), D.length);
      for (let i = 0; i < n; i++) { const q = spawnEnemy('straggler', D[i][0], D[i][1], { silent: true, hpMul: en.opts.hpMul, dmgMul: en.opts.dmgMul }); q.caller = en; q.worth = 0.4; } if (n > 0) FX.text(en.x, en.y + en.height + 0.6, en.z, 'IT ANSWERS', 'word');
    } });
}
TYPES.duster = {
  id: 'duster', name: 'Dust Master', r: 0.62, mass: 4, hp: 210, speed: 2.6, credits: 46, poise: true, stunMul: 0.5, shade: [0.74, 0.62],
  build(e) { buildHumanoid(e, 'duster', 1.3); e.heldAs = 'thurible'; e.rig.setHeld(weaponModel('thurible'), 1); e.rig.anim.armed = true; e.rig.paint = paintOf('spear', 3.4, null, true); }, init(e) { e.callT = rand(2, 5); e.wispT = 0; e.leakT = 0; },
  ai(e, dt) {
    e.cd -= dt; e.callT -= dt; const P = stalk(e, dt, { range: 3, weave: 0.15, turn: 5 }); if (e.cd > 0 || !facing(e, P, 0.6) || !e.canAttack()) return;
    if (e.callT <= 0 && P.d < 10 && called(e) < 2) summon(e); else if (P.d < 3.9) sweep(e);
  },
  animate(e, dt) {
    animHumanoid(e, dt); if (!e.alive || e.seen === false) return; e.leakT -= dt;
    if ((e.wispT -= dt) < 0) { e.wispT = 0.16; const at = lampOf(e, _l); if (at) FX.smoke(at.x, at.y + 0.1, at.z, rand(0.12, 0.2), rand(0.7, 1.2), { pal: 'worm', vy: rand(0.3, 0.9), vx: rand(-0.2, 0.2), grow: 2.2 }); if (e.leakT > 0) FX.smoke(e.x, e.y + e.height * 0.9, e.z, 0.2, 0.7, { pal: 'high', vy: 2, grow: 2 }); }
  },
  // from behind, at the pipe
  hurtMul(e, o) { return behind(e, o) ? 1.5 : 1; },
  onHurt(e, dmg, o) { if (!BY_HAND.has(o.src) || !behind(e, o) || e.leakT > 0) return; e.leakT = 5; puff(e.x, e.z, { y: e.y, r: 2, dur: 3 }); FX.text(e.x, e.y + e.height + 0.4, e.z, 'IT LEAKS', 'dim'); Audio.play('hiss'); },
  onDeath(e, o) { if (o.fell) return; const y = e.y + e.height * 0.85; Shards.throw('metal', e.x, y, e.z, 7, { speed: 5, y0: e.y }); puff(e.x, e.z, { y: e.y, r: 2.4, dur: 3 }); },
  loot: () => (chance(0.5) ? { vial: true } : chance(0.4) ? { bag: { type: 'frag', count: 3 } } : {}),
};

// ================================================================ WHO IS NOT THERE (haze.js)
TYPES.double = {
  id: 'double', name: 'Nobody', r: 0.44, mass: 0.6, hp: 1, speed: 3, credits: 0, aside: true, nobody: true, trail: null, cry: 'puff', bleeds: 'high', weight: 0.01,
  build(e, o) { const q = o.of || { look: 'addict', scaleOf: 1 }; buildHumanoid(e, q.look, q.scaleOf); for (const m of e.meshes) m.castShadow = false; e.of = o.of; const m = q.heldAs && weaponModel(q.heldAs); if (m) { m.traverse((c) => { c.castShadow = false; }); e.rig.setHeld(m, q.rig.big || 1); e.rig.anim.armed = true; } },
  init(e, o) { e.bare = true; e.speed = o.of ? Math.max(1.6, o.of.speed) : 2.4; e.side = 1; },
  ai(e, dt) {
    if (e.of && !e.of.alive || (e.life -= dt) < 0) { e.die({ noLoot: true, noReward: true }); return; } e.cd -= dt;
    if (e.of && e.of.type === 'addict' && !(e.of.wildT > 0)) { e.pose = 'stray'; e.face(e.of.facing + 0.5, 3, dt); e.advance(e.of.speedNow || 0, dt, e.of.facing + 0.3); return; }
    const P = stalk(e, dt, { range: 1.7, weave: 0.5 }); if (e.cd > 0 || P.d > 2.6 || G.state === 'dead') return;
    // a blow like any other, to look at
    const w = 0.6; e.startAttack({ anim: 'slash', windup: w, recover: 0.5, cd: 1.4, track: 3, tele: FX.teleCone(e.x, e.z, e.facing, 1.7, 2.2, w, { follow: e, followAng: true, y: e.y }), strike(en) { Audio.play('swing', 0.5); foeSwing(en, 'slash', 2.2, 1.7, en.atk.variant || 1); if (Math.hypot(G.player.x - en.x, G.player.z - en.z) < 2.3) { en.die({ noLoot: true, noReward: true }); } } });
  },
  animate(e, dt) { animHumanoid(e, dt); if (e.alive && e.seen !== false && chance(dt * 3)) motes(e.x, e.y + 1.2, e.z, 1, 'high'); },
  onDeath(e) { if (e.of && e.of.twin === e) e.of.twin = null; const y = e.y + 1; FX.star(e.x, y, e.z, 1.7, 'high', { dur: 0.16, points: 11 }); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; FX.smoke(e.x, y, e.z, rand(0.2, 0.36), rand(0.4, 0.8), { pal: 'high', vx: Math.cos(a) * 2.2, vz: Math.sin(a) * 2.2, vy: rand(0.4, 1.8), grow: 2 }); } e.root.visible = false; e.sink = 3; },
  loot: () => ({}),
};

// ================================================================ STRAGGLER
const K = 0.62, TP = 0.12, DEEP = -1.05, LIE = 0.42 * K;                  // its size; how close the points of its way lie; how far under the floor it goes
const nearDrift = (x, z, far = 1e9, px = x, pz = z) => { let best = null, bd = far; for (const D of DRIFTS) { const d = Math.hypot(D[0] - x, D[1] - z) + 0.4 * Math.hypot(D[0] - px, D[1] - pz); if (d < bd) { bd = d; best = D; } } return best; };
function heave(x, y, z, k = 1) { for (let i = 0; i < 3; i++) FX.smoke(x + rand(-0.4, 0.4) * k, y + 0.06, z + rand(-0.4, 0.4) * k, rand(0.18, 0.32) * k, rand(0.35, 0.7), { pal: 'worm', vy: rand(0.7, 2), rise: -2, grow: 1.7 }); }
const DO = {
  // under the tiles, where only a ripple shows: towards a drift from which the gladiator can be reached
  under(e, w, dt, p, d) {
    w.y = damp(w.y, w.gy + DEEP, 6, dt); w.want = 0.1; w.t -= dt;
    if ((w.pick -= dt) < 0) { w.pick = 0.5; w.at = e.asleep ? nearDrift(e.home.x, e.home.z) : nearDrift(p.x, p.z, 7, e.x, e.z) || nearDrift(e.x, e.z); }
    if (!w.at) return; const dx = w.at[0] - w.x, dz = w.at[1] - w.z, l = Math.hypot(dx, dz), v = e.asleep ? 1.6 : 5; if (l > 0.35) { w.yaw += clamp(angDiff(w.yaw, Math.atan2(dz, dx)), -4 * dt, 4 * dt); const c = Math.cos(w.yaw), s = Math.sin(w.yaw); w.x += c * v * dt; w.z += s * v * dt; }
    if ((w.wake -= dt) < 0) { w.wake = e.asleep ? 0.5 : 0.13; if (e.seen !== false) { heave(w.x, w.gy, w.z, e.asleep ? 0.5 : 0.75); } }
    const off = Math.hypot(p.x - w.x, p.z - w.z); if (!e.asleep && w.t < 0 && l < 1.1 && off < 7.4 && off > 0.8 && e.canAttack()) { w.mode = 'rise'; w.t = 0; w.aim = Math.atan2(p.z - w.z, p.x - w.x); w.far = clamp(off + 0.7, 2.2, 6); w.tele = FX.teleLine(w.x, w.z, w.aim, w.far + 0.5, 0.95, 0.72, { y: w.gy }); Audio.play('hiss'); e.atk = null; }
  },
  rise(e, w, dt, p) {
    const was = w.t; w.t += dt; const k = clamp01(w.t / 0.72); w.yaw = w.aim; w.y = lerp(w.gy + DEEP, w.gy + 0.95, smooth(k)); w.want = 0.3 + 0.7 * k; w.look = [Math.cos(w.aim) * 0.7, 0.75 - 1.1 * k, Math.sin(w.aim) * 0.7]; if (chance(dt * 26)) heave(w.x, w.gy, w.z); if (was < 0.55 && w.t >= 0.55) e.glint();
    if (k >= 1) { w.tele && w.tele.cancel(); w.tele = null; w.mode = 'leap'; w.look = null; w.hit = false; const T = 0.3 + w.far * 0.05; w.vx = (Math.cos(w.aim) * w.far) / T; w.vz = (Math.sin(w.aim) * w.far) / T; w.vy = (w.gy + LIE - w.y) / T + (24 * T) / 2; Audio.play('swing', 0.6); }
  },
  leap(e, w, dt) {
    w.vy -= 24 * dt; const x = w.x + w.vx * dt, z = w.z + w.vz * dt; if (Terrain.heightAt(x, z) > w.gy + 0.6 || Terrain.heightAt(x, z) < w.gy - 1) w.vx = w.vz = 0; else { w.x = x; w.z = z; } w.y += w.vy * dt; w.want = w.hit ? 0 : 1; const m = { x: w.x, z: w.z, r: 0.34 };
    moveEntity(m, 0, 0); w.x = m.x; w.z = m.z; if (!w.hit && hurtPlayerCircle(w.x, w.z, 0.55, 11 * e.dmgMul, { y: w.y - 0.8, height: 1.6, kb: 6, attacker: e, src: 'melee' })) w.hit = true;
    if (w.vy < 0 && w.y <= w.gy + LIE) { w.y = w.gy + LIE; w.mode = 'lie'; w.t = driftAt(w.x, w.z) > 0.2 ? 0.35 : 1.5; FX.dust(w.x, w.z, 4, w.gy + 0.1, 3); Audio.play('squelch', 0.5); }
  },
  // out on the bare tile it is slow, and soft
  lie(e, w, dt) { w.want = 0.4 + 0.2 * Math.sin(e.t * 7); if ((w.t -= e.stunT > 0 ? 0 : dt) < 0) { if (driftAt(w.x, w.z) > 0.2) dive(e); else { w.mode = 'crawl'; w.t = 6; w.at = nearDrift(w.x, w.z); } } },
  crawl(e, w, dt) {
    w.want = 0.12; w.t -= dt; const D = w.at; if (!D || w.t < 0) { dive(e); return; } w.yaw += clamp(angDiff(w.yaw, Math.atan2(D[1] - w.z, D[0] - w.x)), -3 * dt, 3 * dt); const a = w.yaw + Math.sin(e.t * 9) * 0.55, m = { x: w.x, z: w.z, y: w.gy, r: 0.3 }; if (moveEntity(m, Math.cos(a) * 1.7 * dt, Math.sin(a) * 1.7 * dt)) w.t -= dt * 2; w.x = m.x; w.z = m.z; w.y = w.gy + LIE;
    if (driftAt(w.x, w.z) > 0.2) dive(e);
  },
};
function dive(e) { const w = e.w; w.mode = 'under'; w.t = rand(1, 2.2); w.pick = 0; heave(w.x, w.gy, w.z, 1.3); Audio.play('squelch', 0.4); e.burnT = 0; }
const _z = new V3(), _x = new V3(), _y = new V3(), _m = new THREE.Matrix4();
const orient = (b, dx, dy, dz) => { _z.set(dx, dy, dz).normalize(); _x.set(0, 1, 0).cross(_z); if (_x.lengthSq() < 1e-4) _x.set(1, 0, 0); _x.normalize(); _y.crossVectors(_z, _x); b.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); };
function drawWorm(e, w, dt) {
  const T = w.T, H = w.J.head, n = T.length; let q = T[n - 1]; const d = Math.hypot(w.x - q[0], w.y - q[1], w.z - q[2]); if (d > TP) { T.push([w.x, w.y, w.z]); if (T.length > 60) T.shift(); }
  // what is in the air behind the head comes down after it
  for (const s of T) if (w.mode !== 'rise' && s[1] > w.gy + LIE) s[1] = Math.max(w.gy + LIE, s[1] - 5.5 * dt); else if (w.mode === 'under' && s[1] > w.gy + DEEP) s[1] -= 2.6 * dt;
  w.gape = damp(w.gape, w.want, 13, dt); for (let k = 0; k < YPET; k++) w.J['pet' + k].quaternion.setFromAxisAngle(w.ax[k], -0.02 + w.gape * 1.15);
  H.position.set(w.x / K, w.y / K, w.z / K); if (w.look) w.dir.lerp(_z.set(...w.look), 1 - Math.exp(-14 * dt)); else w.dir.lerp(_z.set(Math.cos(w.yaw), w.mode === 'leap' ? clamp(w.vy / 12, -0.8, 0.8) : 0, Math.sin(w.yaw)), 1 - Math.exp(-14 * dt)); orient(H, w.dir.x, w.dir.y, w.dir.z);
  let x = w.x, y = w.y, z = w.z, i = T.length - 1, left = YSP * K, k = 0, px = x, py = y, pz = z;
  while (k < YN) { if (i >= 0) { const s = T[i], a = s[0] - x, b = s[1] - y, c = s[2] - z, l = Math.hypot(a, b, c); if (l < left) { left -= l; [x, y, z] = s; i--; continue; } const u = left / l; x += a * u; y += b * u; z += c * u; } left = YSP * K; const b = w.J['seg' + k++]; b.position.set(x / K, y / K, z / K); if (Math.hypot(px - x, py - y, pz - z) > 1e-4) orient(b, px - x, py - y, pz - z); const v = 1 + 0.06 * Math.sin(e.t * 7 - k * 0.9); b.scale.set(v, v, 1); px = x; py = y; pz = z; }
}
// One of them reared up on the spot, for whoever only wants the picture of it (keeper.js): at (x, y, z), looking along `ang`, `big` times its size.
// u: how far it leans towards what it is about to do, gape: how far it opens
const REAR = (u) => new THREE.CatmullRomCurve3([[-2.9, LIE, 0.9], [-2.3, LIE, 0.1], [-1.5, LIE, -0.45], [-0.8, LIE, -0.1], [-0.42, 0.55, 0], [-0.3 - 0.15 * u, 1.25, 0], [0.1 + 0.25 * u, 1.62 - 0.1 * u, 0], [0.6 + 0.8 * u, 1.42 - 0.35 * u, 0]].map((q) => new V3(...q)));
export function rear(e, x, y, z, ang, big, u, gape, dt) {
  const w = e.w, c = Math.cos(ang), s = Math.sin(ang), L = REAR(u), n = Math.ceil(L.getLength() / TP); w.mode = 'rise'; w.gy = 0; w.want = gape; w.yaw = ang; w.look = [c, -0.15, s]; w.T.length = 0;
  for (let i = 0; i <= n; i++) { const q = L.getPointAt(i / n); w.T.push([q.x * c - q.z * s, q.y, q.x * s + q.z * c]); } [w.x, w.y, w.z] = w.T[n]; e.bodyGroup.position.set(x, y, z); e.bodyGroup.scale.setScalar(K * big); drawWorm(e, w, dt);
}
TYPES.straggler = {
  id: 'straggler', name: 'Straggler', r: 0.46, mass: 1.6, height: 0.7, hp: 40, speed: 5, credits: 6, small: true, unmoved: true, kbMul: 0, weight: 0.5, cry: 'whelp', bleeds: 'worm', trail: null, loot: () => (chance(0.06) ? { vial: true } : {}),
  build(e) {
    const body = new THREE.Group(); body.scale.setScalar(K); gfx.scene.add(body); e.bodyGroup = body; const { J, mesh } = instance(youngModel(false), body, 0); mesh.frustumCulled = false; e.meshes.push(mesh); const gy = Terrain.heightAt(e.x, e.z), a = rand(0, TAU);
    const w = e.w = { J, mode: 'under', t: rand(0.4, 1.4), x: e.x, y: gy + DEEP, z: e.z, gy, yaw: a, aim: 0, far: 0, vx: 0, vy: 0, vz: 0, pick: 0, wake: 0, at: null, want: 0.1, gape: 0.1, look: null, hit: false, tele: null, dir: new V3(Math.cos(a), 0, Math.sin(a)), T: [], ax: Array.from({ length: YPET }, (_, k) => new V3(-Math.sin(petAng(k)), Math.cos(petAng(k)), 0)) };
    for (let i = 34; i >= 0; i--) w.T.push([e.x - Math.cos(a) * i * TP, w.y, e.z - Math.sin(a) * i * TP]);
  },
  init(e) { e.flying = true; e.home = { x: e.x, z: e.z }; }, ai() {}, doze() {},
  animate(e, dt) {
    const w = e.w, p = G.player.mount || G.player;
    if (!e.alive) { if (w.tele) { w.tele.cancel(); w.tele = null; } w.want = 0.8; w.y = Math.max(w.gy + LIE, w.y - 6 * dt); const k = e.deadT / 0.45; if (k >= 1 && !w.gone) { w.gone = true; FX.star(w.x, w.y, w.z, 1.2, 'worm', { dur: 0.13, points: 10 }); FX.burst(w.x, w.y, w.z, { n: 10, speed: 5, up: 4, size: 0.17, life: 0.6, grav: 16, ramp: RAMP.worm }); puff(w.x, w.z, { y: w.gy, r: 1.3, dur: 1.6 }); e.meshes[0].visible = false; e.sink = 3; } }
    else if (dt > 1e-5 && !e.doomed) { if (!(e.stunT > 0 && w.mode !== 'under') && !(G.state === 'dead' && w.mode === 'under')) DO[w.mode](e, w, dt, p); }
    const hid = w.mode === 'under'; e.x = w.x; e.z = w.z; e.y = w.y - LIE; e.facing = w.yaw; e.untargetable = hid; e.noCollide = true; if (e.alive || !w.gone) drawWorm(e, w, dt); w.shown = !hid || w.T.some((s) => s[1] > w.gy + 0.05); if (e.alive) e.meshes[0].visible = w.shown;
  },
  onHurt(e, dmg, o) { const w = e.w; if (w.mode === 'rise' && !o.quiet) { if (w.tele) { w.tele.cancel(); w.tele = null; } w.look = null; dive(e); w.t = 2.2; FX.text(e.x, e.y + 1.6, e.z, 'DRIVEN BACK', 'dim'); } else if (w.mode === 'leap' && BY_HAND.has(o.src)) { w.vx *= 0.1; w.vz *= 0.1; w.hit = true; } },
  onDeath(e) { if (e.w.tele) { e.w.tele.cancel(); e.w.tele = null; } },
  dispose(e) { disposeTree(e.bodyGroup); },
};
