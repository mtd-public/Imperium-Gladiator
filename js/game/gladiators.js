// Rival combatants: other condemned souls thrown into the pit. They carry the
// same weapons the player can use, and drop them when they fall.

import { G } from '../state.js';
import { view } from '../core/gfx.js';
import { damp, angDamp, angDiff, rand, clamp01, chance } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Terrain } from '../world/terrain.js';
import { Audio } from '../core/audio.js';
import { makeHumanoid, WINDUP } from '../actors/humanoid.js';
import { weaponModel } from '../items/models.js';
import { makeWeapon, modelOf, rollEpic, WEAPONS } from '../items/weapons.js';
import { Profile } from './progress.js';
import { TYPES, stalk, nearWall } from './enemy.js';
import { hurtPlayerArc, hurtPlayerCircle } from './combat.js';
import { spawnProjectile, shotLook, muzzleFlash, throwGrenade } from './items.js';
import { foeSwing, paintOf, pound } from './strikes.js';
import { craft, reel } from './footing.js';

// ---------------------------------------------------------------- shared rig glue
export function buildHumanoid(e, look, scale = 1, held = null, shield = false) {
  const rig = makeHumanoid(look, scale); e.look = look; e.scaleOf = scale; e.heldAs = held;          // (who sees double sees all of that twice: haze.js)
  e.rig = rig;
  e.root.add(rig.root);
  e.meshes.push(...rig.meshes);
  if (held) { rig.setHeld(weaponModel(held), held === 'maul' ? 1 : 1.18); rig.anim.armed = true; }
  const arms = WEAPONS[held] ? held : held === 'maul' ? 'axe' : null;
  if (arms) rig.paint = paintOf(arms, (WEAPONS[arms].range || 2.4) * scale, null, true);
  if (shield) { rig.setShield(weaponModel('shield')); rig.anim.shield = true; }
  e.height = rig.height;
}

export function animHumanoid(e, dt) {
  const A = e.rig.anim;
  if (!e.alive) { A.action = e.slain ? 'slain' : 'dead'; A.u = e.slain ? e.deadT : e.deadT / 0.9; A.variant = e.slain || A.variant; A.moving = 0; }
  else if (e.downT > 0) A.action = 'kneel';
  else if (e.dazeT > 0 || e.stunT > 0) { A.action = 'stun'; }
  else if (e.atk) {
    const a = e.atk, W = WINDUP[a.anim] ?? 0.3;
    A.action = a.anim || 'slash';
    A.u = a.animU ?? (a.t < a.windup ? (a.t / a.windup) * W : W + clamp01((a.t - a.windup) / Math.max(0.01, a.recover)) * (1 - W));
    A.variant = a.variant ?? 1;
  } else if (e.pose) A.action = e.pose;
  else if (e.hitT > 0.05) A.action = 'hit';
  else A.action = e.blocking ? 'block' : 'idle';
  A.moving = damp(A.moving, e.alive && !e.atk && e.stunT <= 0 && e.downT <= 0 ? clamp01(e.speedNow / 3.2) : 0, 12, dt);
  e.seatBob = damp(e.seatBob || 0, e.alive && e.downT > 0 ? -0.72 * e.rig.scale : 0, 12, dt);      // whatever hangs over the head sinks with it
  if (!(e.downT > 0)) A.look = 0;
  e.rig.update(dt, e.speedNow); e.rig.brush();
}

// A telegraphed melee blow in front of the attacker.
// o: { anim, windup, recover, range, arc, dmg, kb, lunge, sound, cd, circle (radius of an overhead smash),
//      then (another blow, begun out of this one if the gladiator is still there: whoever answers the first too soon walks into it) }
export function meleeAttack(e, o) {
  // whoever has learned to does not always strike when they seem to: the blow is held back a moment. The light still tells the truth
  const slow = craft(e) > 2 && o.windup >= 0.4 && !o.quick && chance(0.2) ? rand(1.3, 1.6) : 1; if (slow > 1) o = { ...o, windup: o.windup * slow };
  const reach = o.range + e.r;
  const tele = o.circle
    ? FX.teleCircle(e.x + Math.cos(e.facing) * o.range * 0.75, e.z + Math.sin(e.facing) * o.range * 0.75, o.circle, o.windup, { y: e.y })
    : FX.teleCone(e.x, e.z, e.facing, o.arc, reach, o.windup, { follow: e, followAng: true, y: e.y });
  e.startAttack({
    anim: o.anim, windup: o.windup, recover: o.recover, tele, cd: o.cd ?? 1.2, variant: Math.random() < 0.5 ? -1 : 1,
    track: o.circle ? 0 : (o.track ?? 3.5),
    crush: !!o.circle || !!o.crush, breaks: o.breaks ?? (o.anim === 'kick' ? 2.4 : 0),          // a boot is hard on a guard (guard.js)
    during(en, dt, k) { if (o.lunge && k > 0.55) en.advance(o.lunge, dt); },
    after(en, dt, k) {
      if (!o.then || en.atk.linked || k < (o.thenAt ?? 0.32)) return;
      en.atk.linked = true; const P = en.toPlayer();
      if (P.d < reach + 1.7 && !P.cut && !en.turned && G.state === 'play') { en.facing = angDamp(en.facing, P.ang, 9, 0.1); meleeAttack(en, typeof o.then === 'function' ? o.then(P) : o.then); }
    },
    strike(en) {
      Audio.play(o.sound || 'swing');
      if (o.circle) {
        const cx = tele.x, cz = tele.z;
        pound(cx, cz, en.y, o.circle, { pal: 'ire' }); FX.shake(0.4); en.rig && (en.rig.squash = -0.15);
        hurtPlayerCircle(cx, cz, o.circle, o.dmg * en.dmgMul, { kb: o.kb, y: en.y, attacker: en, src: 'melee' });
      } else {
        foeSwing(en, o.anim, reach, o.arc, en.atk.variant);
        hurtPlayerArc(en.x, en.z, en.facing, reach, o.arc, o.dmg * en.dmgMul, { kb: o.kb, y: en.y, attacker: en, src: 'melee' });
      }
    },
  });
}

// A telegraphed shot / throw along a line.
function rangedAttack(e, o) {
  const tele = FX.teleLine(e.x, e.z, e.facing, o.len ?? 18, o.width ?? 0.6, o.windup, { follow: e, followAng: true, y: e.y });
  let fired = 0, next = 0;
  e.startAttack({
    anim: o.anim, windup: o.windup, recover: o.recover, tele, cd: o.cd ?? 2.2, track: 5, shoots: true,
    during(en, dt, k) { en.atk.track = k > 0.72 ? 0 : 5; },           // commits before release
    strike(en) { fire(en); fired = 1; next = o.gap ?? 0.14; },
    after(en, dt) {
      if (fired >= (o.count ?? 1)) return;
      next -= dt;
      if (next <= 0) { fire(en); fired++; next = o.gap ?? 0.14; }
    },
  });
  function fire(en) {
    const c = Math.cos(en.facing), s = Math.sin(en.facing);
    muzzleFlash(en.x + c * 0.9, en.y + 1.3, en.z + s * 0.9, en.facing, shotLook(o.kind, 'enemy'), 3);
    spawnProjectile({
      kind: o.kind, x: en.x + c * 0.8, y: en.y + 1.3, z: en.z + s * 0.8, ang: en.facing + rand(-1, 1) * (o.spread ?? 0),
      speed: o.speed, owner: 'enemy', from: en, dmg: o.dmg * en.dmgMul, kb: o.kb ?? 3, grav: o.grav ?? 0, vy: o.vy ?? 0, life: 2.4, src: 'shot',
    });
    Audio.play(o.sound);
  }
}

// A weapon the gladiator has never claimed always falls with its bearer, as a trophy (see Player.take).
// The best of them carry something better than the rest (see EPICS), and it always falls with them.
export function armEpic(e, epic = null) {
  const type = e.def.arms;
  if (!type) return;
  e.epic = epic || rollEpic(type, G.run ? G.run.epics : []);
  e.rig.setHeld(weaponModel(modelOf({ def: WEAPONS[type], epic: e.epic })), 1.18); e.rig.paint = paintOf(type, WEAPONS[type].range || 2.4, e.epic, true);
}
const lootWeapon = (type, p, e) => {
  if (e && e.epic) return { weapon: makeWeapon(type, rand(0.85, 1), e.epic), prize: true, trophy: !Profile.has(type) };
  const lying = G.pickups.some((q) => q.data.trophy && !q.dead && q.data.weapon.type === type);
  if (!Profile.has(type) && !lying) return { weapon: makeWeapon(type, rand(0.75, 1)), trophy: true };
  return chance(p * G.player.mods.loot) ? { weapon: makeWeapon(type, rand(0.4, 0.75)) } : {};
};
const facingPlayer = (e, P, tol = 0.5) => Math.abs(angDiff(e.facing, P.ang)) < tol;
// Nobody hammers on a guard that has been up for a while: they kick it in. (how likely, per blow they choose)
const holding = (P, most = 0.5) => { const g = P.p.guard; return !!g && g.t > 0.35 && chance(most * Math.min(1, g.t / 1.6)); };
const BOOT = { anim: 'kick', windup: 0.52, recover: 0.55, range: 1.9, arc: 1.2, dmg: 9, kb: 15, lunge: 3, sound: 'heavySwing', cd: 1.5 };

// ---------------------------------------------------------------- swordsman (shield)
TYPES.swordsman = {
  id: 'swordsman', name: 'Shieldbearer', r: 0.55, mass: 2.4, hp: 52, speed: 3.5, credits: 10,
  build(e) { buildHumanoid(e, 'swordsman', 1, 'sword', true); },
  ai(e, dt) {
    e.cd -= dt;
    const P = stalk(e, dt, { range: 2.0, weave: 0.3 });
    e.blocking = P.d < 6 || !!P.cut;
    // behind the shield, once they know how: whoever hammers on it is answered
    if (e.riposte > 0 && (e.riposte -= dt) <= 0 && P.d < 2.9) { meleeAttack(e, { anim: 'stab', windup: 0.36, recover: 0.5, range: 2.2, arc: 1.1, dmg: 11, kb: 9, lunge: 4, sound: 'gladius', cd: 1.3 }); return; }
    if (e.cd <= 0 && P.d < 2.9 && facingPlayer(e, P) && e.canAttack()) {
      if (holding(P)) { meleeAttack(e, BOOT); return; }
      const more = craft(e) > 1 && chance(0.22 * craft(e));
      meleeAttack(e, { anim: 'slash', windup: 0.5, recover: 0.5, range: 2.1, arc: 2.0, dmg: 12, kb: more ? 3 : 6, lunge: 3, sound: 'gladius', cd: 1.5, then: more ? { anim: 'slash', windup: 0.38, recover: 0.6, range: 2.2, arc: 2.0, dmg: 12, kb: 7, lunge: 4, sound: 'gladius', cd: 1.7 } : null });
    }
  },
  // the shield turns blows from the front; heavy weapons and three quick hits break the guard
  guard(e, dmg, o) {
    if (!e.blocking || e.atk || e.stunT > 0 || o.fromX === undefined) return false;
    if (o.src === 'kick') { e.guardHits = 0; FX.impact(1.1); reel(e, 'GUARD OPENED', 1.3); return false; }           // a boot against the shield: it is out of the way
    if (o.way) return false;                        // over the shield, or under it
    if (o.src !== 'melee' && o.src !== 'shot' && o.src !== 'thrown' && o.src !== 'deflect') return false;
    if (Math.abs(angDiff(e.facing, Math.atan2(o.fromZ - e.z, o.fromX - e.x))) > 1.15) return false;
    Audio.play(o.src === 'shot' || o.src === 'deflect' ? 'shield' : 'clang');          // (not the sound of a parry: that one is the gladiator's own)
    FX.sparks(e.x + Math.cos(e.facing) * 0.5, e.y + 1.2, e.z + Math.sin(e.facing) * 0.5, 7, Math.cos(e.facing), Math.sin(e.facing));
    e.guardHits = (e.guardHits || 0) + (o.heavy ? 3 : 1);
    const dx = e.x - o.fromX, dz = e.z - o.fromZ, l = Math.hypot(dx, dz) || 1;
    e.kx += (dx / l) * 3; e.kz += (dz / l) * 3;
    if (e.guardHits >= 3) {
      e.guardHits = 0; FX.impact(1.2); reel(e, 'GUARD BROKEN', 1.5);
    } else if (o.src === 'melee' && !(e.riposte > 0) && craft(e) > 1 && chance(0.12 + 0.14 * craft(e))) e.riposte = 0.12;
    return true;
  },
  animate: animHumanoid,
  arms: 'sword', loot: (e) => lootWeapon('sword', 0.4, e),
};

// ---------------------------------------------------------------- axeman
TYPES.axeman = {
  id: 'axeman', name: 'Executioner', r: 0.62, mass: 3.4, hp: 85, speed: 2.9, credits: 16, poise: true,
  build(e) { buildHumanoid(e, 'axeman', 1.17, 'axe'); e.rig.anim.twoHand = true; },
  ai(e, dt) {
    e.cd -= dt;
    const P = stalk(e, dt, { range: 2.3 });
    if (e.cd <= 0 && P.d < 3.3 && facingPlayer(e, P, 0.6) && e.canAttack()) {
      if (chance(0.6) || holding(P, 0.7)) meleeAttack(e, { anim: 'chop', windup: 0.85, recover: 0.75, range: 2.4, circle: 2.0, dmg: 26, kb: 13, sound: 'heavySwing', cd: 1.8 });
      else {
        const more = craft(e) > 1 && chance(0.2 * craft(e));                    // round once more, with the weight of the first still in it
        meleeAttack(e, { anim: 'slash', windup: 0.7, recover: 0.7, range: 2.6, arc: 2.9, dmg: 20, kb: more ? 6 : 11, lunge: 2.4, sound: 'heavySwing', cd: 1.6, track: 2, then: more ? { anim: 'chop', windup: 0.7, recover: 0.85, range: 2.4, circle: 2.0, dmg: 24, kb: 13, sound: 'heavySwing', cd: 2 } : null });
      }
    }
  },
  animate: animHumanoid,
  arms: 'axe', loot: (e) => lootWeapon('axe', 0.45, e),
};

// ---------------------------------------------------------------- duelist
TYPES.duelist = {
  id: 'duelist', name: 'Cutthroat', r: 0.48, mass: 1.6, hp: 36, speed: 5.3, credits: 8,
  build(e) { buildHumanoid(e, 'duelist', 0.93, 'dagger'); e.mode = 'circle'; e.modeT = rand(0.8, 2); },
  ai(e, dt) {
    e.cd -= dt; e.modeT -= dt;
    const P = e.toPlayer();
    // slips aside when the player swings at it
    e.evadeCd = (e.evadeCd || 0) - dt;
    if (P.p.atk && P.p.atk.t < 0.08 && P.d < 3.6 && e.evadeCd <= 0 && chance(0.5)) {
      e.evadeCd = 1.6;
      const a = P.ang + (Math.PI / 2) * e.strafe, over = Terrain.deep && Terrain.heightAt(e.x + Math.cos(a) * 1.6, e.z + Math.sin(a) * 1.6) < e.y - 1.8;          // to the other side, if there is an edge on this one
      e.slip = 15; e.slipA = over ? a + Math.PI : a; FX.dust(e.x, e.z, 4, e.y + 0.1);
    }
    if (e.slip > 0.5) { e.advance(e.slip, dt, e.slipA); e.slip = damp(e.slip, 0, 7, dt); }
    if (e.mode === 'circle') {
      e.face(P.ang, 10, dt);
      const want = 5.2, round = P.p.guard ? 1.35 : 1;                 // behind whoever only guards their front
      const a = P.ang + (P.d > want + 1 ? 0.5 : P.d < want - 1 ? 2.3 : Math.PI / 2) * e.strafe;
      e.advance(e.speed * 0.8 * round, dt, a);
      if (e.hitWall) e.strafe *= -1;
      if (e.modeT <= 0 && e.cd <= 0 && e.canAttack()) { e.mode = 'dash'; e.modeT = 1.1; }
    } else if (e.mode === 'dash') {
      e.face(P.ang, 14, dt);
      const side = P.p.guard && P.d < 6 && Math.abs(angDiff(P.p.facing, P.ang + Math.PI)) < 1.3 ? 0.75 * e.strafe : 0;       // not into it: round it
      e.advance(e.speed * 1.9, dt, P.ang + side);
      if (P.d < 2.1) {
        const more = craft(e) > 1 && chance(0.25 * craft(e));
        meleeAttack(e, { anim: 'stab', windup: 0.28, recover: 0.3, range: 1.7, arc: 1.3, dmg: 9, kb: 3, lunge: 5, cd: 0.4, then: more ? { anim: 'slash', windup: 0.24, recover: 0.34, range: 1.8, arc: 1.7, dmg: 9, kb: 4, lunge: 6, cd: 0.6 } : null });
        e.mode = 'retreat'; e.modeT = rand(0.7, 1.2);
      } else if (e.modeT <= 0) { e.mode = 'circle'; e.modeT = rand(0.6, 1.4); }
    } else { // retreat
      e.face(P.ang, 10, dt);
      e.advance(e.speed, dt, P.ang + Math.PI + 0.5 * e.strafe);
      if (e.modeT <= 0 || nearWall(e)) { e.mode = 'circle'; e.modeT = rand(0.9, 2.2); }
    }
  },
  animate: animHumanoid,
  arms: 'dagger', loot: (e) => lootWeapon('dagger', 0.4, e),
};

// ---------------------------------------------------------------- brawler: two quick fists, a boot, and a shoulder charge
function brawlerCharge(e, P) {
  const len = Math.min(8.5, P.d + 2);
  const tele = FX.teleLine(e.x, e.z, e.facing, len, 1.3, 0.62, { follow: e, followAng: true, y: e.y });
  e.startAttack({
    anim: 'charge', windup: 0.62, recover: 0.75, tele, track: 4, cd: 2.2,
    during(en, dt, k) { en.atk.track = k > 0.7 ? 0 : 4; },
    strike(en) { en.rush = len / 15; Audio.play('whoosh'); FX.dust(en.x, en.z, 6, en.y + 0.1, 4); },
    after(en, dt) {
      if (!(en.rush > 0)) return;
      en.rush -= dt;
      const wall = en.advance(15, dt), c = Math.cos(en.facing), s = Math.sin(en.facing);
      if (hurtPlayerCircle(en.x + c * 0.5, en.z + s * 0.5, en.r + 0.45, 13 * en.dmgMul, { kb: 15, y: en.y, attacker: en, src: 'melee' })) { en.rush = 0; Audio.play('heavyHit'); }
      else if (wall && en.hitWall) { en.rush = 0; en.endAttack(1); en.stunT = 1.5; FX.dust(en.x, en.z, 8, en.y + 0.6, 5); FX.shake(0.3); Audio.play('thunk'); }     // runs himself into the wall
    },
  });
}
TYPES.brawler = {
  id: 'brawler', name: 'Pit Brawler', r: 0.56, mass: 2.7, hp: 46, speed: 4.2, credits: 9,
  build(e) { buildHumanoid(e, 'brawler', 1.09); e.combo = 0; },
  ai(e, dt) {
    e.cd -= dt;
    const P = stalk(e, dt, { range: 1.7, weave: 0.5 });
    if (e.cd > 0 || !facingPlayer(e, P) || !e.canAttack()) return;
    if (P.d < 2.5) {
      if (e.combo > 0) { e.combo--; meleeAttack(e, { anim: 'punch', windup: 0.2, recover: 0.3, range: 1.5, arc: 1.4, dmg: 8, kb: 4, lunge: 4, cd: e.combo ? 0.05 : 1.3 }); }
      else if (chance(0.3) || holding(P, 0.6)) meleeAttack(e, { anim: 'kick', windup: 0.5, recover: 0.5, range: 1.8, arc: 1.2, dmg: 12, kb: 16, cd: 1.6, sound: 'heavySwing' });
      else { e.combo = chance(0.4) ? 2 : 1; meleeAttack(e, { anim: 'punch', windup: 0.36, recover: 0.14, range: 1.5, arc: 1.4, dmg: 8, kb: 2, lunge: 4, cd: 0.05 }); }
    } else {
      e.combo = 0;
      if (P.d > 4 && P.d < 9 && !P.cut && facingPlayer(e, P, 0.3)) { if (chance(0.5)) brawlerCharge(e, P); else e.cd = 0.8; }
    }
  },
  animate: animHumanoid,
  loot: () => (chance(0.12 * G.player.mods.loot) ? { vial: true } : {}),
};

// Out of their reach; and where the ground ends behind them, along its edge
function back(e, P, dt) {
  e.advance(e.speed, dt, P.ang + Math.PI);
  if (e.hitWall && Terrain.deep) { e.advance(e.speed * 0.7, dt, P.ang + (Math.PI / 2) * e.strafe); if (e.hitWall) e.strafe *= -1; }
}

// Nobody shoots from outside the picture. With the camera behind the gladiator that is most of the pit, so they walk round until they are in it.
function about(e, P, dt) {
  if (view.k < 0.5 || e.seen || P.d > 15) return false;
  const s = Math.sign(angDiff(P.ang + Math.PI, view.az)) || 1; e.advance(e.speed * 1.15, dt, P.ang - s * (Math.PI / 2) + (P.d < 6 ? -s * 0.5 : P.d > 10 ? s * 0.5 : 0)); return !e.hitWall;
}
// whoever fights from afar and has learned something: a boot for anyone who comes too close
function boot(e, P) {
  if (craft(e) < 2 || P.d > 2 || e.cd > 1.5 || !facingPlayer(e, P, 0.7) || !e.canAttack()) return false;
  meleeAttack(e, { anim: 'kick', windup: 0.46, recover: 0.5, range: 1.6, arc: 1.2, dmg: 9, kb: 17, cd: 1.4, sound: 'heavySwing' }); return true;
}

// ---------------------------------------------------------------- spearman (and dismounted riders)
function spearAI(e, dt) {
  e.cd -= dt;
  const P = e.toPlayer();
  e.face(P.ang, 8, dt);
  if (P.d < 2.7 && e.cd <= 0.6 && e.canAttack()) {
    if (craft(e) > 1 && P.d < 2.1 && chance(0.5)) meleeAttack(e, { anim: 'slash', windup: 0.5, recover: 0.55, range: 2.5, arc: 2.6, dmg: 11, kb: 14, cd: 1.4 });         // the shaft, all round: room for the next throw
    else meleeAttack(e, { anim: 'stab', windup: 0.45, recover: 0.5, range: 2.5, arc: 0.8, dmg: 13, kb: 8, lunge: 3, cd: 1.3 });
    return;
  }
  const near = 6, far = 11;
  if (about(e, P, dt)) { /* on the way */ } else if (P.d < near && !nearWall(e)) back(e, P, dt);
  else if (P.d > far || !e.seen) e.advance(e.speed, dt, P.ang);
  else { e.advance(e.speed * 0.5, dt, P.ang + (Math.PI / 2) * e.strafe); if (e.hitWall) e.strafe *= -1; }
  if (e.cd <= 0 && e.seen && P.d > 3.5 && P.d < 16 && facingPlayer(e, P, 0.3) && e.canAttack()) {
    rangedAttack(e, { anim: 'throw', kind: 'spear', windup: 0.8, recover: 0.6, speed: 21, dmg: 16, kb: 8, grav: 2.5, vy: 0.9, sound: 'throw', cd: 2.6, width: 0.7 });
  }
}
TYPES.spearman = {
  id: 'spearman', name: 'Javelineer', r: 0.52, mass: 2, hp: 44, speed: 3.5, credits: 10,
  build(e) { buildHumanoid(e, 'spearman', 1.05, 'spear'); },
  ai: spearAI, animate: animHumanoid,
  arms: 'spear', loot: (e) => lootWeapon('spear', 1, e),
};
TYPES.rider = {
  id: 'rider', name: 'Widow Rider', r: 0.5, mass: 1.9, hp: 34, speed: 3.9, credits: 8,
  build(e) { buildHumanoid(e, 'rider', 1, 'spear'); },
  ai: spearAI, animate: animHumanoid,
  arms: 'spear', loot: (e) => lootWeapon('spear', 0.85, e),
};

// ---------------------------------------------------------------- gunner
TYPES.gunner = {
  id: 'gunner', name: 'Gunner', r: 0.52, mass: 2, hp: 40, speed: 3.3, credits: 12,
  build(e) { buildHumanoid(e, 'gunner', 0.98, 'laserFoe'); },   // the same pistol, charged in the hostile colour
  ai(e, dt) {
    e.cd -= dt;
    const P = e.toPlayer();
    e.face(P.ang, 8, dt);
    e.pose = P.d < 16 ? 'aim' : null;
    if (boot(e, P)) return;
    if (about(e, P, dt)) { /* on the way */ } else if (P.d < 6.5 && !nearWall(e)) back(e, P, dt);
    else if (P.d > 13 || !e.seen) e.advance(e.speed, dt, P.ang);
    else { e.advance(e.speed * 0.45, dt, P.ang + (Math.PI / 2) * e.strafe); if (e.hitWall) e.strafe *= -1; }
    if (e.cd <= 0 && e.seen && P.d < 17 && facingPlayer(e, P, 0.25) && e.canAttack()) {
      rangedAttack(e, { anim: 'shoot', kind: 'laser', windup: 0.75, recover: 0.7, speed: 25, dmg: 7, kb: 2, count: 3, gap: 0.16, spread: 0.035, sound: 'pulse', cd: 2.8, width: 0.45, len: 20 });
    }
  },
  animate: animHumanoid,
  arms: 'laser', loot(e) { const w = lootWeapon('laser', 0.45, e); return w.weapon ? w : chance(0.3) ? { clip: true } : {}; },
};

// ---------------------------------------------------------------- breacher: plate armour and a bolt gun
TYPES.breacher = {
  id: 'breacher', name: 'Breacher', r: 0.66, mass: 3.8, hp: 88, speed: 2.3, credits: 18, poise: true,
  build(e) { buildHumanoid(e, 'breacher', 1.2, 'boltgunFoe'); },
  ai(e, dt) {
    e.cd -= dt;
    const P = e.toPlayer();
    e.face(P.ang, 5, dt);
    e.pose = P.d < 18 ? 'aim' : null;
    if (P.d < 2.9 && e.cd <= 1.6 && facingPlayer(e, P, 0.6) && e.canAttack()) {      // too close to shoot: a boot in the chest
      meleeAttack(e, { anim: 'kick', windup: 0.5, recover: 0.5, range: 1.9, arc: 1.3, dmg: 12, kb: 19, cd: 1.6, sound: 'heavySwing' });
      return;
    }
    if (about(e, P, dt)) { /* on the way */ } else if (P.d > 9.5 || (!e.seen && P.d > 3)) e.advance(e.speed, dt, P.ang);
    else { e.advance(e.speed * 0.4, dt, P.ang + (Math.PI / 2) * e.strafe); if (e.hitWall) e.strafe *= -1; }
    if (e.cd <= 0 && e.seen && P.d < 18 && facingPlayer(e, P, 0.2) && e.canAttack()) {
      rangedAttack(e, { anim: 'shoot', kind: 'bolt', windup: 0.95, recover: 0.8, speed: 27, dmg: 19, kb: 12, count: e.dmgMul > 1.2 ? 2 : 1, gap: 0.3, spread: 0.02, sound: 'bolt', cd: 2.9, width: 0.8, len: 21 });
    }
  },
  animate: animHumanoid,
  arms: 'boltgun', loot(e) { const w = lootWeapon('boltgun', 0.35, e); return w.weapon ? w : chance(0.35) ? { clip: true } : {}; },
};

// ---------------------------------------------------------------- firebrand: lobs pots of fire, then keeps its distance
TYPES.firebrand = {
  id: 'firebrand', name: 'Firebrand', r: 0.5, mass: 1.9, hp: 42, speed: 3.8, credits: 13,
  build(e) { buildHumanoid(e, 'firebrand', 0.96, 'flame'); },
  ai(e, dt) {
    e.cd -= dt;
    const P = e.toPlayer();
    e.face(P.ang, 9, dt);
    if (boot(e, P)) return;
    if (about(e, P, dt)) { /* on the way */ } else if (P.d < 6.5 && !nearWall(e)) back(e, P, dt);
    else if (P.d > 11.5 || !e.seen) e.advance(e.speed, dt, P.ang);
    else { e.advance(e.speed * 0.5, dt, P.ang + (Math.PI / 2) * e.strafe); if (e.hitWall) e.strafe *= -1; }
    if (e.cd > 0 || !e.seen || P.d < 3 || P.d > 14 || !e.canAttack()) return;
    // the pot lands where the gladiator is heading
    const p = P.p, lead = 0.55, r = 2.5; let tx = p.x + (p.moveX || 0) * lead + rand(-0.5, 0.5), tz = p.z + (p.moveZ || 0) * lead + rand(-0.5, 0.5);
    if (Terrain.deep && Terrain.heightAt(tx, tz) < p.y - 3) { tx = p.x; tz = p.z; if (Terrain.heightAt(tx, tz) < p.y - 3) return; }          // there is nothing there for it to break on
    const tele = FX.teleCircle(tx, tz, r, 1.35, { y: Math.max(-2, Terrain.heightAt(tx, tz)) });
    e.startAttack({
      anim: 'throw', windup: 0.75, recover: 0.55, tele: { cancel() { if (!e.alive) tele.cancel(); } }, cd: 3.4, track: 6,
      strike(en) { throwGrenade('flame', en.x + Math.cos(en.facing) * 0.6, en.y + 1.7, en.z + Math.sin(en.facing) * 0.6, tx, tz, 'enemy', { blast: r / 3.3, dmg: 0.6 * en.dmgMul, burn: 3.6 }); },
    });
  },
  animate: animHumanoid,
  loot: () => (chance(0.45 * G.player.mods.loot) ? { bag: { type: 'flame', count: 2 } } : {}),
};
