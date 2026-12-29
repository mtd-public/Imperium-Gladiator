// The people of the Pens (the Gyre). Drovers keep the beasts, spur them on with a whistle, and hold off with a forked pole whoever
// comes to open a gate. All of them, man and beast, answer to one: the Beast Master, who has broken every beast but one, and who
// fights with a lash, with a horn that opens the dens, and from the back of a Gatebreaker. On its back they are out of reach. But it
// is blind, and it runs where it is pointed: if it finds a post at the end of that, down they come.

import { G } from '../state.js';
import { angDiff, chance, clamp01, lerp, rand, smooth, TAU } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { Terrain } from '../world/terrain.js';
import { Scars, TROUGH } from '../world/scars.js';
import { Props } from '../world/props.js';
import { weaponModel } from '../items/models.js';
import { WEAPONS } from '../items/weapons.js';
import { TYPES, spawnEnemy, stalk } from './enemy.js';
import { buildHumanoid, animHumanoid, meleeAttack } from './gladiators.js';
import { beyond, hurtPlayerArc, moveEntity } from './combat.js';
import { foeSwing, paintOf } from './strikes.js';
import { Lash } from './lash.js';
import { GUARDIANS } from './gyreposts.js';

const PI = Math.PI, SIZE = 1.42, LASH = 9.4, SNARE = 12.5, BACK = 2.02;
const PINK = 0xff6cc4, DEEP = 0x8a1450;
const BEASTS = new Set(['tiger', 'shark', 'spider', 'ram', 'scarab', 'scarabMother']);
const facing = (e, P, tol = 0.5) => Math.abs(angDiff(e.facing, P.ang)) < tol;
const near = () => G.player.mount || G.player;
const spur = (q, t) => { q.hurryT = Math.max(q.hurryT || 0, t); if (q.asleep && Terrain.deep) Terrain.deep.wake(q); };

// ================================================================ DROVER
// The hook on the back of the fork: whoever is caught on it is hauled in
function hook(e) {
  const reach = 3.3 + e.r, arc = 1.7, tele = FX.teleCone(e.x, e.z, e.facing, arc, reach, 0.56, { follow: e, followAng: true, y: e.y });
  e.startAttack({ anim: 'slash', windup: 0.56, recover: 0.55, tele, cd: 1.3, track: 3.5, variant: chance(0.5) ? 1 : -1,
    strike(en) {
      Audio.play('swing'); foeSwing(en, 'slash', reach, arc, en.atk.variant);
      if (hurtPlayerArc(en.x, en.z, en.facing, reach, arc, 9 * en.dmgMul, { y: en.y, attacker: en, src: 'melee' }) && !G.player.mount) { const p = G.player, a = Math.atan2(en.z - p.z, en.x - p.x), k = 7 * Math.max(0, Math.hypot(en.x - p.x, en.z - p.z) - 1.4); p.kx = Math.cos(a) * k; p.kz = Math.sin(a) * k; Audio.play('clang'); }
    } });
}
// Two fingers and a deep breath: every beast within hearing is awake now, and in a hurry
function whistle(e, flock) {
  e.startAttack({ anim: 'raise', windup: 0.85, recover: 0.4, cd: 0.9, track: 2, animU: 0.2, during(en, dt, k) { en.atk.animU = 0.1 + 0.4 * k; },
    strike(en) {
      Audio.play('whistle'); en.whistleT = rand(8, 11); FX.ring(en.x, en.z, 0.6, 9, 0.6, { y: en.y, color: PINK }); FX.text(en.x, en.y + 3, en.z, 'WHISTLES', 'dim');
      if (Terrain.deep && Terrain.deep.whistled) Terrain.deep.whistled(en);
      for (const q of flock) if (q.alive && !q.tamed) { spur(q, 5.5); FX.ring(q.x, q.z, 0.3, q.r + 1.4, 0.45, { y: q.y, color: PINK }); }
    } });
}
TYPES.drover = {
  id: 'drover', name: 'Drover', r: 0.54, mass: 2.3, hp: 50, speed: 3.6, credits: 13,
  build(e) { buildHumanoid(e, 'drover', 1.02, null); e.rig.setHeld(weaponModel('goad'), 1); e.rig.anim.armed = true; e.rig.paint = paintOf('spear', WEAPONS.spear.range || 3, null, true); },
  init(e) { e.whistleT = rand(0.6, 1.6); },
  ai(e, dt) {
    e.cd -= dt; e.whistleT -= dt;
    const P = stalk(e, dt, { range: 3.2, weave: 0.5 });
    if (e.whistleT <= 0) { const flock = G.enemies.filter((q) => q.alive && !q.tamed && BEASTS.has(q.type) && Math.hypot(q.x - e.x, q.z - e.z) < 20 && Math.abs(q.y - e.y) < 4); e.whistleT = 1.2; if (flock.length && P.d > 3 && e.canAttack()) { whistle(e, flock); return; } }
    if (e.cd > 0 || P.d > 4 || !facing(e, P) || !e.canAttack()) return;
    if (P.d > 2.2 && chance(0.4)) hook(e); else meleeAttack(e, { anim: 'stab', windup: 0.5, recover: 0.5, range: 3.2, arc: 0.6, dmg: 12, kb: 13, lunge: 3, cd: 1.4 });
  },
  animate: animHumanoid,
  loot: () => (chance(0.35) ? { vial: true } : {}),
};

// ================================================================ THE BEAST MASTER
const quick = (e) => (e.fury ? 0.8 : 1);
// The ring is theirs, and they do not leave it: whoever hides in a den or a passage is fetched with the lash.
const RING = 13.2, off = (e, x = e.x, z = e.z) => { if (e.guard !== 'master') return 0; const [cx, cz] = GUARDIANS.master.room; return Math.hypot(x - cx, z - cz) - RING; };
const floor = (e) => (e.on ? e.on.y : e.y);
// how far the lash can go that way before a wall stops it
function reachOf(e, ang, max) { const c = Math.cos(ang), s = Math.sin(ang); for (let d = 1.5; d < max; d += 0.4) if (beyond(e.x + c * d, e.z + s * d, 0.1, true) > 0) return d; return max; }
// and how far they could leap
function roomFor(e, ang, max) { const c = Math.cos(ang), s = Math.sin(ang); for (let d = 0.8; d < max; d += 0.4) { const x = e.x + c * d, z = e.z + s * d; if (beyond(x, z, e.r) > 0 || (off(e, x, z) > 0 && off(e, x, z) > off(e))) return d; } return max; }
// whether somebody stands in a lane that begins at the Master
function inLane(e, ang, len, half) {
  const b = near(), c = Math.cos(ang), s = Math.sin(ang), dx = b.x - e.x, dz = b.z - e.z, f = dx * c + dz * s;
  return G.player.alive && f > -0.3 && f < len + b.r && Math.abs(dz * c - dx * s) < half + b.r && b.y - floor(e) < 2 && floor(e) - b.y < 1.5;
}
// It leaves the hand a moment before it bites
function fling(e, max, up, stay) {
  const a = e.atk; if (a.out || a.t < a.windup - 0.085) return; a.out = true; a.track = 0;
  const L = reachOf(e, e.facing, max); e.lash.crack(e.x + Math.cos(e.facing) * L, floor(e) + up, e.z + Math.sin(e.facing) * L, stay); Audio.play('whoosh');
}
// where the end of it lands
function snap(e, x, z, y, ang, big) {
  const L = Math.hypot(x - e.x, z - e.z); FX.cut(e.x + Math.cos(ang) * L * 0.56, y + 0.9, e.z + Math.sin(ang) * L * 0.56, Math.cos(ang), 0, Math.sin(ang), L * 0.62, 'white', { wide: 0.028, dur: 0.14, grow: 1.15 });
  Audio.play('crack', big ? 1.2 : 1); FX.star(x, y + 0.7, z, big ? 1.5 : 1.05, 'white', { points: 7, dur: 0.1 }); FX.sparks(x, y + 0.7, z, 7, Math.cos(ang), Math.sin(ang), 5); FX.dust(x, z, 6, y + 0.1, 5); FX.shake(big ? 0.3 : 0.16);
  Scars.add(TROUGH, x - Math.cos(ang) * 1.5, z - Math.sin(ang) * 1.5, ang, 1.7, 0.26, 0.95); Props.strike(x, z, 1.3, 3, { y });
  for (const q of e.pack) if (q.alive && !q.tamed && Math.hypot(q.x - x, q.z - z) < q.r + 2.2) spur(q, 2.4);           // that was meant for somebody else, but it helps
}
const MOVES = {
  crack(e, v = 1, w = 0.58) {
    w *= quick(e); const len = reachOf(e, e.facing, LASH), tele = FX.teleLine(e.x, e.z, e.facing, len, 1.2, w, { follow: e, followAng: true, y: floor(e) });
    e.startAttack({ anim: 'slash', windup: w, recover: 0.32, tele, cd: 0.03, variant: v, track: 7, during(en, dt, k) { en.atk.track = k > 0.7 ? 0 : 7; fling(en, LASH, 0.7, 0.07); },
      strike(en) { const a = en.facing, L = reachOf(en, a, LASH), y = floor(en), x = en.x + Math.cos(a) * L, z = en.z + Math.sin(a) * L; snap(en, x, z, y, a); if (inLane(en, a, L, 0.55)) G.player.hurt(15 * en.dmgMul, { fromX: en.x, fromZ: en.z, kb: 7, attacker: en, src: 'melee' }); } });
  },
  // once round, a hand above the ground: it has to be jumped
  sweep(e) {
    const r = 7.3, w = 0.95 * quick(e), dir = chance(0.5) ? 1 : -1, turn = 0.44, tele = FX.teleCircle(e.x, e.z, r, w, { y: e.y });
    e.startAttack({ anim: 'spin', windup: w, recover: 1.05, tele, track: 0, cd: 0.6, during(en, dt, k) { en.turn = -dir * 1.1 * smooth(k); },
      strike(en) { en.S = { t: 0, from: en.facing - dir * 1.1, hit: false }; en.lash.sweep(en.x, en.z, en.y, en.S.from, dir, r, turn); Audio.play('heavySwing'); Audio.play('whoosh'); FX.shake(0.2); },
      after(en, dt) {
        const S = en.S; if (S.t >= 1) { en.turn *= Math.exp(-9 * dt); return; }
        const a0 = TAU * 1.06 * smooth(S.t); S.t = Math.min(1, S.t + dt / turn); const a1 = TAU * 1.06 * smooth(S.t), b = near(), dx = b.x - en.x, dz = b.z - en.z, at = ((dir * (Math.atan2(dz, dx) - S.from)) % TAU + TAU) % TAU, tip = S.from + dir * a1;
        en.turn = dir * (a1 - 1.1); if (S.t >= 1) en.turn = -dir * 0.7;
        FX.dust(en.x + Math.cos(tip) * r * 0.92, en.z + Math.sin(tip) * r * 0.92, 2, en.y + 0.1, 4); kick(en, tip, r);
        if (!S.hit && G.player.alive && Math.hypot(dx, dz) < r + b.r && Math.abs(b.y - en.y) < 0.62 && at > a0 - 0.12 && at <= a1 + 0.12) { S.hit = true; G.player.hurt(16 * en.dmgMul, { fromX: en.x, fromZ: en.z, kb: 10, attacker: en, src: 'melee' }); }
      } });
  },
  // Thrown out far, to hold on to. It takes a rider off a beast as well
  snare(e) {
    const w = 0.74 * quick(e), len = reachOf(e, e.facing, SNARE), tele = FX.teleLine(e.x, e.z, e.facing, len, 1.05, w, { follow: e, followAng: true, y: floor(e) });
    e.startAttack({ anim: 'throw', windup: w, recover: 0.95, tele, cd: 0.3, track: 6, during(en, dt, k) { en.atk.track = k > 0.74 ? 0 : 6; fling(en, SNARE, 0.9, 0.16); },
      strike(en) {
        const p = G.player, a = en.facing, L = reachOf(en, a, SNARE), y = floor(en), x = en.x + Math.cos(a) * L, z = en.z + Math.sin(a) * L, caught = inLane(en, a, L, 0.5);
        snap(en, x, z, y, a, true); if (!caught) return;
        if (p.mount) { p.mount.hurtMounted(12 * en.dmgMul, {}); if (p.mount) p.dismount(true); FX.text(p.x, p.y + 2.8, p.z, 'UNSEATED', 'word'); FX.shake(0.6); en.line = [['snare']]; return; }
        if (!p.hurt(7 * en.dmgMul, { fromX: en.x, fromZ: en.z, attacker: en, src: 'melee' }) || !p.alive) return;
        p.caught = { by: en, near: 2.5, t: 0 }; en.lash.hold(p); FX.text(p.x, p.y + 2.8, p.z, 'CAUGHT', 'word'); en.line = [['kick']]; en.atk.recover = 0.62;
      },
      after(en) { if (en.lash.mode === 'hold' && !G.player.caught) en.lash.loose(); } });
  },
  kick(e) { meleeAttack(e, { anim: 'kick', windup: 0.46 * quick(e), recover: 0.42, range: 2.1, arc: 1.5, dmg: 13, kb: 18, cd: 0.1, track: 5, sound: 'heavySwing' }); },
  // back out of reach of whoever has come too close
  spring(e, ang) {
    Audio.play('jump'); FX.dust(e.x, e.z, 7, e.y + 0.1, 5);
    e.startAttack({ anim: 'jump', windup: 0.02, recover: 0.52, animU: -1, cd: 0.02, track: 0, strike(en) { en.vy = 6.2; en.grounded = false; }, after(en, dt, k) { en.atk.animU = -1 + 2 * k; en.advance(15.5 * (1 - 0.55 * k), dt, ang); en.face(en.toPlayer().ang, 9, dt); } });
  },
  // calls: [den, kind, how many]. While they breathe in, a hard enough blow cuts it short
  horn(e, calls) {
    e.startAttack({ anim: 'blow', windup: 1.55, recover: 0.6, cd: 0.7, track: 2, horn: true, took: 0,
      during(en, dt, k) { const a = en.atk; if (k > 0.5 && !a.loud) { a.loud = true; Audio.play('warhorn'); } if (a.loud && (a.ring = (a.ring || 0) - dt) < 0) { a.ring = 0.14; FX.ring(en.x, en.z, 0.8, 5.5, 0.5, { y: en.y + 0.05, color: PINK, opacity: 0.7 }); } },
      strike(en) { en.horned = true; for (const c of calls) loose(en, ...c); FX.ring(en.x, en.z, 1, 13, 0.7, { y: en.y, color: PINK }); FX.shake(0.3); } });
  },
};
const kick = (e, tip, r) => { if (chance(0.5)) FX.gust(e.x + Math.cos(tip) * r * 0.8, e.y + 0.3, e.z + Math.sin(tip) * r * 0.8, -Math.sin(tip), 0, Math.cos(tip), 0.8, 'white', { dur: 0.14 }); };
const go = (e, m) => { const [id, ...a] = m; MOVES[id](e, ...a); };

// A den is opened, and what has waited in there for its supper comes out
function loose(e, den, type, n = 1) {
  const D = Terrain.deep && Terrain.deep.pen ? Terrain.deep.pen(den) : null, g = !D && G.arena.gates[den === 'den2' ? 2 : 0];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU, r = n > 1 ? 1.1 : 0, x = D ? D.x + Math.cos(a) * r : g.x, z = D ? D.z + Math.sin(a) * r : g.z;
    const q = spawnEnemy(type, x, z, { silent: true, hpMul: e.beastHp * (type === 'ram' ? 1.15 : 0.85), dmgMul: e.beastDmg, ...(D ? {} : { gate: g }) }); q.facing = D ? Math.atan2(e.z - z, e.x - x) : q.facing; q.cd = rand(0.9, 1.6); e.pack.push(q); if (type === 'ram') e.beast = q;
  }
  Audio.play('roar');
}
// up onto its back
function leapOn(e, b) { if (e.atk) e.endAttack(0); e.up = { b, t: 0, x: e.x, y: e.y, z: e.z }; e.untargetable = e.noCollide = e.flying = true; e.line = []; Audio.play('jump'); FX.dust(e.x, e.z, 8, e.y + 0.1, 5); }
const seatOf = (b) => [b.x - Math.cos(b.facing) * 0.12 * b.size, b.y + (BACK + (b.seatBob || 0)) * b.size, b.z - Math.sin(b.facing) * 0.12 * b.size];
function sit(e, b) {
  e.on = b; e.up = null; b.master = e; b.cd = Math.min(b.cd, 0.7); e.rides++; e.cd = 1.2; Audio.play('mount'); FX.ring(b.x, b.z, 0.5, 5, 0.5, { y: b.y, color: PINK }); G.round.boss = b; b.title = 'The Gatebreaker';
  b.bear = () => { [e.x, e.y, e.z] = seatOf(b); e.sync(0); };
  b.shed = (why) => { if (e.on === b) thrown(e, b, why); };
  FX.text(b.x, b.y + b.height + 2.6, b.z, 'OUT OF REACH', 'dim'); if (e.rides === 1) G.player.teach('post', 'roll', 'Let the beast run into a post');
}
// and off it again
function thrown(e, b, why) {
  e.on = null; b.bear = b.shed = b.master = null; e.flying = e.noCollide = e.untargetable = false; if (e.atk) e.endAttack(0.4); e.lash.loose();
  const a = b.facing + (chance(0.5) ? 1 : -1) * (why === 'crash' ? 2.1 : 1.6); e.kx = Math.cos(a) * 26; e.kz = Math.sin(a) * 26; e.vy = 7; e.grounded = false; e.stunT = e.stunned = 3.3; e.saddleT = 8; e.line = []; e.turn = 0; G.round.boss = e;
  e.hurt(e.maxHp * 0.05, { src: 'hazard', quiet: true }); if (e.alive) FX.text(e.x, e.y + 1.6, e.z, 'THROWN', 'word'); FX.shake(0.6); Audio.play('kneel');
}

TYPES.master = {
  id: 'master', name: 'The Beast Master', r: 0.74, mass: 6, hp: 740, speed: 4.1, credits: 140, boss: true, poise: true, kbMul: 0.2, unmoved: true, lastStand: true,
  build(e) {
    buildHumanoid(e, 'master', SIZE); e.rig.setHeld(weaponModel('lash'), 1); e.rig.anim.armed = true; e.lash = new Lash();
    e.horn = weaponModel('horn'); e.meshes.push(e.horn); atHip(e);
  },
  init(e, o) { e.phase = 1; e.cd = 1.2; e.line = []; e.pack = []; e.last = ''; e.rides = 0; e.wary = 0; e.pressed = 0; e.turn = 0; e.beastHp = o.hpMul || 1; e.beastDmg = o.dmgMul || 1; },
  // whoever strikes faster than the Master can call gets less for it, until the horn has been heard
  hurtMul: (e) => (e.stunT > 0 || (e.atk && e.atk.horn) ? 1.3 : 1) * (e.hp < e.maxHp * (e.phase === 1 ? 0.66 : e.phase === 2 ? 0.36 : 0) ? 0.4 : 1),
  onHurt(e, dmg, o) {
    const a = e.atk; if (o.src === 'melee') e.pressed += 1;
    if (a && a.horn && !a.struck && (a.took += dmg) > e.maxHp * (e.cuts ? 0.14 : 0.06)) { e.cuts = (e.cuts || 0) + 1; e.endAttack(0.6); e.stunT = 1.1; e.hornT = 5; FX.text(e.x, e.y + e.height + 0.7, e.z, 'CUT SHORT', 'word'); Audio.play('break'); }
  },
  onDown(e) { e.line = []; e.lash.loose(); e.turn = 0; for (const q of e.pack) if (q.alive && !q.tamed) { if (q.atk) q.endAttack(2); q.run = null; q.stunT = Math.max(q.stunT, 4.5); } },
  // one of their own has run them down
  struckBy(e) { if (e.downT > 0 || !e.alive) return; if (e.atk) e.endAttack(0.3); e.line = []; e.stunT = 2.4; e.lash.loose(); FX.text(e.x, e.y + e.height + 0.7, e.z, 'TRAMPLED', 'word'); FX.shake(0.6); },
  ai(e, dt) {
    e.pose = null; e.cd -= dt; e.wary -= dt; e.hornT = (e.hornT || 0) - dt; e.saddleT = (e.saddleT || 0) - dt; e.pressed = Math.max(0, e.pressed - dt * 0.9);
    if (e.up) { const U = e.up, b = U.b; U.t += dt; if (!b.alive || b.tamed || b.dazeT > 0 || b.stunT > 0) { e.up = null; e.untargetable = e.noCollide = e.flying = false; e.grounded = false; e.saddleT = 4; return; }
      const k = clamp01(U.t / 0.62), [x, y, z] = seatOf(b); e.x = lerp(U.x, x, k); e.z = lerp(U.z, z, k); e.y = lerp(U.y, y, k) + Math.sin(k * PI) * 2.1; e.face(Math.atan2(z - U.z, x - U.x), 12, dt); e.pose = 'jump'; if (k >= 1) sit(e, b); return; }
    if (e.on) { ride(e, dt); return; }
    const h = e.hp / e.maxHp, P = stalk(e, dt, { range: 5.6, turn: 8, weave: 0.35, speedMul: e.fury ? 1.25 : 1 }), hero = G.player, aimed = facing(e, P, 0.4), out = off(e);
    if (out > 0) { const [cx, cz] = GUARDIANS.master.room, l = Math.hypot(cx - e.x, cz - e.z), v = Math.min(out, 7.5 * dt) / l; moveEntity(e, (cx - e.x) * v, (cz - e.z) * v); }
    // ---- the horn ----
    const due = e.phase === 1 ? (h < 0.72 ? 'ram' : h < 0.9 && !e.first ? 'first' : '') : e.phase === 2 && h < 0.42 ? 'all' : '';
    if (due && e.hornT <= 0 && e.cd <= 0) {
      e.line = []; if (P.d < 3.2 && e.wary <= 0) { e.wary = 2.4; e.pressed = 0; MOVES.spring(e, clear(e, P.ang + PI)); return; }          // room for a deep breath, first
      MOVES.horn(e, due === 'first' ? [['den1', 'tiger']] : due === 'ram' ? [['den2', 'ram']] : [['den1', 'tiger'], ['den2', 'scarab', 5]]); e.calling = due; return;
    }
    if (e.horned) { e.horned = false; e.cuts = 0; if (e.calling === 'first') e.first = true; else if (e.calling === 'ram') { e.phase = 2; e.first = true; e.saddleT = 0.4; } else { e.phase = 3; e.fury = true; FX.text(e.x, e.y + e.height + 1, e.z, 'EVERY LAST ONE', 'word'); } }
    // ---- a back to climb on ----
    const b = e.beast; if (b && b.alive && !b.tamed && e.phase === 2 && e.saddleT <= 0 && b.dazeT <= 0 && b.stunT <= 0 && !b.run && !(b.atk && b.atk.anim === 'charge') && b.hp > b.maxHp * 0.42) {
      if (Math.hypot(b.x - e.x, b.z - e.z) < 7.5) { b.heel = null; leapOn(e, b); return; }
      if (!b.heel && !b.atk) { b.heel = { who: e, t: 5 }; Audio.play('whistle'); FX.ring(e.x, e.z, 0.6, 8, 0.6, { y: e.y, color: PINK }); FX.text(e.x, e.y + e.height + 0.7, e.z, 'TO HEEL', 'dim'); }
    }
    if (e.cd > 0) return;
    if (e.pressed > 2.4 && P.d < 3.6 && e.wary <= 0) { e.wary = 3; e.pressed = 0; const a = clear(e, P.ang + PI); e.line = [chance(0.5) ? ['crack', 1, 0.4] : ['sweep']]; MOVES.spring(e, a); return; }
    if (e.line.length) { const m = e.line[0]; if (P.d > (m[0] === 'kick' ? 4 : m[0] === 'sweep' ? 8.5 : 12.5)) { e.line = []; e.cd = 0.3; return; } if (!aimed) return; e.line.shift(); go(e, m); if (!e.line.length) e.rest = true; return; }
    if (e.rest) { e.rest = false; e.cd = rand(0.75, 1.25) * quick(e); return; }                    // the moment after is the gladiator's
    if (!aimed) return;
    const o = [];
    if (P.d < 2.8) o.push('kick', 'spring'); else if (P.d < 9.2) o.push('chain', 'chain', P.d < 6.6 ? 'sweep' : 'chain'); if (P.d > 5 && P.d < 12.4) o.push('snare'); if (hero.mount) o.push('snare', 'sweep');
    const from = o.filter((q) => q !== e.last), m = (from.length ? from : o)[Math.floor(Math.random() * (from.length || o.length))]; if (!m) return; e.last = m;
    if (m === 'chain') { const v = chance(0.5) ? 1 : -1; e.line = e.fury ? [['crack', -v, 0.42], ['crack', v, 0.42], chance(0.5) ? ['sweep'] : ['snare']] : e.phase > 1 || chance(0.4) ? [['crack', -v, 0.44], ['crack', v, 0.5]] : [['crack', -v, 0.46]]; MOVES.crack(e, v); }
    else if (m === 'spring') { e.line = [['crack', 1, 0.42]]; MOVES.spring(e, clear(e, P.ang + PI)); } else { MOVES[m](e); e.rest = true; }
  },
  animate(e, dt) {
    animHumanoid(e, dt);
    const A = e.rig.anim; if (e.on && !e.atk) { A.action = e.on.run ? 'perch' : 'idle'; A.moving = 0; } if (e.alive && !(e.atk && e.atk.anim === 'spin')) e.turn *= Math.exp(-8 * dt);
    e.rig.root.rotation.y = -e.turn; const blow = e.alive && e.atk && e.atk.anim === 'blow'; if (blow !== e.blows) { e.blows = blow; if (blow) inHand(e); else atHip(e); }
    if (e.lash.mode === 'hold' && !G.player.caught) e.lash.loose(); e.lash.show(e.root.visible); e.lash.update(dt, e.rig.held, floor(e) - (e.sink || 0));
    if (e.alive && e.fury && !(e.downT > 0) && (e.glow = (e.glow || 0) - dt) < 0) { e.glow = 0.05; const a = e.facing + rand(-0.5, 0.5); FX.spawn(e.x + Math.cos(a) * 0.5, e.y + rand(2.5, 3), e.z + Math.sin(a) * 0.5, Math.cos(a) * 0.5, rand(0.8, 2), Math.sin(a) * 0.5, rand(0.3, 0.6), rand(0.05, 0.1), 1, -1, e.y, 0xffd24a, 0x9a4a08); }
  },
  // The beasts are nobody's now. Whichever is left stands still, and does not mind a rider
  onDeath(e) {
    FX.shake(1); if (!e.slain) FX.flash(0.3); G.slowmo = 1.4; e.line = []; e.lash.loose(); if (G.player.caught) G.player.caught = null;
    for (const q of e.pack) if (q.alive && !q.tamed && q.def.mount) { if (q.atk) q.endAttack(9); q.run = null; q.bear = q.shed = q.master = null; q.stunT = 0; q.hurryT = 0; q.wasDazed = q.mountable = q.gift = true; q.openT = 0; q.dazeT = 1e9; q.hp = Math.max(q.hp, q.maxHp * 0.6); q.title = null; q.untargetable = true; FX.text(q.x, q.y + q.height + 0.8, q.z, 'FREE', 'word'); }
  },
  dispose(e) { e.lash.dispose(); },
};
// which way is free, starting from the one that is wanted
function clear(e, ang) { let best = ang, room = -1; for (const d of [0, 0.6, -0.6, 1.2, -1.2, 1.7, -1.7]) { const L = roomFor(e, ang + d, 6.5) - Math.abs(d) * 0.6; if (L > room + 0.05) { room = L; best = ang + d; } } return best; }
const atHip = (e) => { const h = e.horn; e.rig.pelvis.add(h); h.position.set(0.3, 0.02, 0.16); h.rotation.set(2.4, 0.2, -0.2); h.scale.setScalar(1); };
const inHand = (e) => { const h = e.horn; e.rig.handL.add(h); h.position.set(-0.03, 0.02, -0.16); h.rotation.set(-0.5, 0, 0); h.scale.setScalar(1.15); };

// ---- from the saddle ----
function ride(e, dt) {
  const b = e.on, P = e.toPlayer(); if (!b.alive || b.tamed) { thrown(e, b, 'dead'); return; }
  const busy = b.run || (b.atk && b.atk.anim === 'charge'); e.face(busy ? b.facing : P.ang, busy ? 12 : 7, dt);
  if (busy || e.cd > 0 || !facing(e, P, 0.35) || b.atk) return;
  if (P.d > 4 && P.d < 10) { MOVES.crack(e, chance(0.5) ? 1 : -1, 0.66); e.atk.cd = rand(1.6, 2.4); }
}
