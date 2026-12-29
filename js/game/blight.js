// What lives in the Blight (the Gyre): poison is the milk of the Devourer's young, and these are the ones who bring it to them.
// The Censer Bearers stand in long gowns with their heads in a bell of glass. They sweep whoever comes near off their feet, and
// sling burning resin at whoever does not. The Blisters are carried along by their own three legs; they come close, and burst.

import { THREE } from '../core/gfx.js';
import { G } from '../state.js';
import { FUMES, RAMP } from '../config.js';
import { angDiff, chance, clamp01, damp, rand } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { Terrain } from '../world/terrain.js';
import { Shards } from '../world/props.js';
import { weaponModel } from '../items/models.js';
import { instance } from '../actors/rig.js';
import { blisterModel, BL_BODY, BL_LEGS } from '../actors/blister.js';
import { TYPES, stalk } from './enemy.js';
import { buildHumanoid, animHumanoid } from './gladiators.js';
import { hurtPlayerArc, hurtPlayerCircle, hitEnemiesInCircle } from './combat.js';
import { spawnProjectile } from './items.js';
import { Hazards } from './hazards.js';
import { foeSwing, paintOf } from './strikes.js';
import { cloud } from './poison.js';

const hueNow = () => Terrain.hue || 'green';
const facing = (e, P, tol = 0.5) => Math.abs(angDiff(e.facing, P.ang)) < tol;
const _v = new THREE.Vector3();

// ================================================================ WHAT DRIPS
// Hoses run under the roof there, and they leak: always at the same places, and always in the same order. Whoever has counted them goes through dry.
// at: [[x, z], ...]. beat: seconds from one drop to the next
export const DRIP_Y = 6.6;
export function drips(at, beat = 0.8, quick = 1) {
  const swell = 0.6 / quick, fall = 0.55, drops = [], h = {
    kind: 'drip', x: at[0][0], z: at[0][1], dead: false, t: 0.3, i: 0,
    update(dt) {
      if ((h.t -= dt) <= 0) {
        h.t += beat / quick; const [x, z] = at[h.i++ % at.length], y = Terrain.heightAt(x, z);
        drops.push({ x, z, y, t: swell, tele: FX.teleCircle(x, z, 1.3, swell + fall, { y }) });
      }
      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i], k = clamp01(1 - (d.t -= dt) / swell); FX.glob(d.x, d.y + DRIP_Y - 0.25 * k, d.z, 0.12 + 0.3 * k, 'fume_' + hueNow());
        if (d.t > 0) continue;
        drops.splice(i, 1); const v = -2, g = (2 * (DRIP_Y - 0.4 + v * fall)) / (fall * fall);
        spawnProjectile({ kind: 'spit', fume: hueNow(), x: d.x, y: d.y + DRIP_Y - 0.3, z: d.z, ang: 0, speed: 0.001, vy: v, grav: g, life: 2, owner: 'enemy', dmg: 0, kb: 0, size: 0.8, src: 'gas', aloft: true,
          onLand(q) { hurtPlayerCircle(q.x, q.z, 1.3, 10 * ((G.round && G.round.trapMul) || 1), { y: d.y, kb: 0, src: 'gas' }); hitEnemiesInCircle(q.x, q.z, 1.3, 12, { src: 'hazard', y: d.y }); cloud(q.x, q.z, { y: d.y, r: 1.45, dur: 1.5, hue: hueNow() }); } });
      }
    },
    dispose() { for (const d of drops) d.tele.cancel(); drops.length = 0; },
  };
  return Hazards.add(h);
}

// ================================================================ CENSER BEARER
// Where the lamp at the end of the staff is
function lampOf(e) { const h = e.rig.held; if (!h) return null; h.updateWorldMatrix(true, false); return _v.set(0, 0, 1.66).applyMatrix4(h.matrixWorld); }
// A wide, slow, heavy stroke: whoever it finds flies, and it leaves its breath behind
function sweepAway(e) {
  const reach = 3.05 + e.r, arc = 2.5, w = 0.8, tele = FX.teleCone(e.x, e.z, e.facing, arc, reach, w, { follow: e, followAng: true, y: e.y });
  e.startAttack({ anim: 'slash', windup: w, recover: 0.72, tele, cd: 1.5, track: 3, variant: chance(0.5) ? 1 : -1,
    during(en, dt, k) { if (k > 0.6) en.advance(2, dt); },
    strike(en) {
      Audio.play('heavySwing'); foeSwing(en, 'slash', reach, arc, en.atk.variant);
      hurtPlayerArc(en.x, en.z, en.facing, reach, arc, 11 * en.dmgMul, { kb: 15, y: en.y, attacker: en, src: 'melee' });
      const x = en.x + Math.cos(en.facing) * 2.2, z = en.z + Math.sin(en.facing) * 2.2; if (Terrain.heightAt(x, z) > en.y - 1) cloud(x, z, { r: 1.55, dur: 1.9, hue: hueNow() });
    } });
}
// A gob of it out of the lamp, over everybody's head, onto the place where the gladiator stands: no staying there
function sling(e) {
  const p = G.player, w = 0.82, T = 0.72, grav = 21, to = { x: p.x + clamp1(p.vx) * 0.5, z: p.z + clamp1(p.vz) * 0.5 };
  if (Terrain.heightAt(to.x, to.z) < p.y - 1.5) { to.x = p.x; to.z = p.z; }
  const y1 = Terrain.heightAt(to.x, to.z) > p.y - 3 ? Terrain.heightAt(to.x, to.z) : p.y, tele = FX.teleCircle(to.x, to.z, 1.6, w + T, { y: y1 });
  e.startAttack({ anim: 'throw', windup: w, recover: 0.6, cd: 1.1, tele, track: 5,
    strike(en) {
      const at = lampOf(en), x = at ? at.x : en.x, y = at ? at.y : en.y + 2, z = at ? at.z : en.z, d = Math.hypot(to.x - x, to.z - z);
      Audio.play('throw'); FX.smoke(x, y, z, 0.3, 0.5, { pal: 'fume_' + hueNow(), grow: 2 });
      spawnProjectile({ kind: 'spit', fume: hueNow(), x, y, z, ang: Math.atan2(to.z - z, to.x - x), speed: d / T, vy: (y1 + 0.1 - y) / T + (grav * T) / 2, grav, life: 2.4, owner: 'enemy', from: en, dmg: 8 * en.dmgMul, kb: 5, size: 0.85, src: 'shot',
        onLand(q) { cloud(q.x, q.z, { r: 1.95, dur: 3.2, hue: hueNow(), mine: q.owner === 'player', dps: 9 }); } });
      FX.teleCircle(to.x, to.z, 1.6, T, { y: y1 });
    } });
}
const clamp1 = (v) => Math.max(-6, Math.min(6, v || 0));
TYPES.censer = {
  id: 'censer', name: 'Censer Bearer', r: 0.54, mass: 2.4, hp: 54, speed: 2.7, credits: 14, shade: [0.82, 0.7],
  build(e) { buildHumanoid(e, 'censer', 1.06, null); e.rig.setHeld(weaponModel('censer'), 1); e.rig.anim.armed = true; e.rig.paint = paintOf('spear', 3, null, true); },
  init(e) { e.lobT = rand(1.2, 3.4); e.wispT = rand(0, 0.4); },
  ai(e, dt) {
    e.cd -= dt; e.lobT -= dt;
    const P = stalk(e, dt, { range: 2.9, weave: 0.2 });
    if (e.cd > 0 || !facing(e, P) || !e.canAttack()) return;
    if (P.d < 3.6) sweepAway(e);
    else if (P.d > 4.4 && P.d < 13 && e.lobT <= 0) { e.lobT = rand(4.2, 6.5); sling(e); }
  },
  animate(e, dt) {
    animHumanoid(e, dt); if (!e.alive || e.seen === false || (e.wispT -= dt) > 0) return;
    e.wispT = e.asleep ? 0.5 : 0.2; const at = lampOf(e); if (at) FX.smoke(at.x + rand(-0.08, 0.08), at.y + 0.1, at.z + rand(-0.08, 0.08), rand(0.1, 0.17), rand(0.6, 1.1), { pal: 'fume_' + hueNow(), vy: rand(0.5, 1), vx: rand(-0.2, 0.2), grow: 2.1 });
  },
  // the bell breaks, and lets out what was in it
  onDeath(e, o) { if (o.fell) return; const y = e.y + e.height * 0.8; Shards.throw('glass', e.x, y, e.z, 5, { speed: 5, y0: e.y }); FX.star(e.x, y, e.z, 0.9, 'fume_' + hueNow(), { dur: 0.1, points: 8 }); cloud(e.x, e.z, { r: 1.7, dur: 2.2, hue: hueNow() }); },
  loot: () => (chance(0.35) ? { vial: true } : chance(0.18) ? { bag: { type: 'frag', count: 2 } } : {}),
};

// ================================================================ BLISTER
const BURST = 2.5, BY_HAND = new Set(['melee', 'plunge', 'slide', 'thrown', 'shot', 'deflect', 'stomp', 'quake', 'blast']);
function pop(e) {
  if (e.popped) return; e.popped = true;
  const { x, z } = e, gy = Terrain.heightAt(x, z), y = gy > -30 ? Math.max(gy, e.y - 0.4) : e.y, hue = hueNow(), A = FUMES[hue], pal = 'fume_' + hue, k = e.size;
  FX.star(x, y + 0.8, z, 1.6 * k, pal, { dur: 0.14, points: 11 }); FX.ring(x, z, 0.4, BURST, 0.3, { y, color: A.core }); FX.light(x, y + 1, z, { color: A.core, r: 6, power: 2, dur: 0.25 });
  FX.burst(x, y + 0.8, z, { n: 18, speed: 8, up: 6, size: 0.17, life: 0.6, grav: 18, ramp: RAMP[pal], floorY: gy }); Shards.throw('chip', x, y + 0.6, z, 6, { speed: 6, y0: y });
  FX.shake(0.3); Audio.play('pop', 0.6); cloud(x, z, { r: 2.2, dur: 2.8, hue, y });
  hurtPlayerCircle(x, z, BURST, 9 * e.dmgMul, { y, kb: 15, src: 'blast', foe: e });
  hitEnemiesInCircle(x, z, BURST, 13, { y, kb: 14, stun: 0.3, src: 'blast', skip: new Set([e]) });          // and it is all the same to it who stands there
  e.root.visible = false; e.sink = 3;
}
function ripen(e) {
  const w = 0.92; Audio.play('hiss');
  e.startAttack({ anim: 'swell', windup: w, recover: 0.2, cd: 0.6, tele: FX.teleCircle(e.x, e.z, BURST, w, { y: e.y, follow: e }),
    during(en, dt, k) { en.ripe = k; if (chance(dt * (8 + 26 * k))) FX.smoke(en.x + rand(-0.06, 0.06), en.y + 1.3, en.z + rand(-0.06, 0.06), rand(0.1, 0.18), rand(0.3, 0.6), { pal: 'fume_' + hueNow(), vy: rand(1.6, 3.2), vx: rand(-0.5, 0.5), vz: rand(-0.5, 0.5), grow: 2 }); },
    strike(en) { en.hp = 0; en.die({ noLoot: true, noReward: true, self: true }); } });
}
const axis = BL_LEGS.map((l) => new THREE.Vector3(-l.s, 0, l.c)), _q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
TYPES.blister = {
  id: 'blister', name: 'Blister', r: 0.44, mass: 0.9, hp: 10, height: 1.3, speed: 3.9, credits: 3, small: true, weight: 0.5, cry: 'pop', shade: [0.7, 0.58], leaps: true, noHop: true,
  get bleeds() { return 'fume_' + hueNow(); },
  build(e) {
    const { J, mesh } = instance(blisterModel(), e.root); e.meshes.push(mesh);
    e.S = { J, gait: rand(0, 6), beat: rand(0, 6), swell: 1, lean: 0, legs: [0, 0, 0] }; e.slot = rand(0, 6);
  },
  ai(e, dt) {
    const P = e.toPlayer(); e.cd -= dt; e.ripe = 0;
    if (P.d < 1.8 && Math.abs(P.p.y - e.y) < 1.3 && e.cd <= 0 && e.canAttack()) { ripen(e); return; }
    e.face(P.ang, 6, dt); if (P.d > 1.2) e.advance(e.speed * (0.72 + 0.28 * Math.sin(e.S.gait * 2)), dt, P.ang + (P.cut ? 0 : 0.38 * Math.sin(e.t * 1.9 + e.slot)));
  },
  animate(e, dt) {
    const S = e.S, J = S.J, sp = e.alive ? e.speedNow : 0, mov = clamp01(sp / 1.4), swelling = e.atk && e.atk.anim === 'swell' ? clamp01(e.atk.t / e.atk.windup) : 0, air = e.alive && !e.grounded;
    S.gait += dt * (2 + sp * 2.1); S.beat += dt * (3.4 + 26 * swelling); S.swell = damp(S.swell, 1 + 0.03 * Math.sin(S.beat) + swelling * (0.3 + 0.045 * Math.sin(S.beat * 1.7)), 16, dt);
    J.sac.scale.set(S.swell, 1 + (S.swell - 1) * 0.72, S.swell); J.lip.rotation.y += dt * 0.4;
    S.lean = damp(S.lean, e.hitT > 0.05 ? -0.35 : 0.12 * mov, 10, dt); J.body.rotation.set(S.lean, 0, 0.1 * Math.sin(S.gait) * mov); J.body.position.y = BL_BODY + 0.045 * Math.abs(Math.sin(S.gait * 1.5)) * mov - 0.1 * swelling + (air ? 0.05 : 0);
    BL_LEGS.forEach((l, i) => {
      const ph = S.gait + i * 2.094, up = air ? 0.55 : e.alive ? Math.max(0, Math.sin(ph)) * 0.42 * mov - 0.22 * swelling : 0.8, go = air || !e.alive ? 0 : Math.cos(ph) * 0.3 * mov;
      S.legs[i] = damp(S.legs[i], up, 18, dt); J['u' + i].quaternion.setFromAxisAngle(axis[i], S.legs[i]).multiply(_q.setFromAxisAngle(UP, go)); J['l' + i].quaternion.setFromAxisAngle(axis[i], -S.legs[i] * (e.alive ? 0.85 : 2));
    });
    if (e.alive || e.popped) return;
    // struck off its feet, it goes wherever the blow sends it, and bursts on the first thing in its way
    J.body.rotation.x = e.deadT * 13; e.popT -= dt;
    if (e.popT <= 0 || (Terrain.deep && Terrain.deep.swallows(e)) || G.enemies.some((q) => q !== e && q.alive && !q.untargetable && Math.abs(q.y - e.y) < 1.5 && Math.hypot(q.x - e.x, q.z - e.z) < q.r + e.r + 0.15)) pop(e);
  },
  onHurt(e, dmg, o) { if (e.ripe > 0.2 && BY_HAND.has(o.src)) { e.hp = 0; e.die(o); } },
  onDeath(e, o) { if (o.self || o.fell || !BY_HAND.has(o.src)) { pop(e); return; } e.slain = true; e.popT = 0.42; e.vy = 3.4; e.grounded = false; e.kx *= 1.25; e.kz *= 1.25; },
};
