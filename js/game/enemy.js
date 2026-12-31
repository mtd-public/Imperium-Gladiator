// Enemy base: shared physics, damage, staggering, telegraphed attacks, and the two ways of being beaten
// short of death: large beasts are dazed (and can be mounted), rivals go down on one knee. Either can be
// executed (execute.js). Types live in gladiators.js, beasts.js and bosses.js and register themselves in TYPES.

import { mark, spill, track, pound, kickUp } from './strikes.js';
import { THREE, gfx, Geo, MAT, disposeTree, inPicture, punch } from '../core/gfx.js';
import { G } from '../state.js';
import { damp, angDamp, angDiff, rand, clamp01 } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { Terrain } from '../world/terrain.js';
import { sunk, under, slick, foothold } from '../world/gyremap.js';
import { Crowd } from '../world/crowd.js';
import { moveEntity, beyond } from './combat.js';
import { dropLoot } from './items.js';
import { passOn } from './poison.js';
import { ACCENT, RAMP } from '../config.js';
import { makeWeapon, rollEpic } from '../items/weapons.js';
import { Skills } from './skills.js';
import { stand, shake, tickFooting, crushes, gap, REEL, BRACE } from './footing.js';

export const TYPES = {};
const GRAV = 24;
const BY_HAND = new Set(['melee', 'plunge', 'slide', 'stomp', 'kick']);
const JARS = new Set([...BY_HAND, 'shot', 'thrown', 'spear', 'deflect', 'blast', 'quake', 'wrath', 'ride']);      // what shakes a foe's footing

const _g = new THREE.Vector3();
export class Enemy {
  constructor(def, x, z, o = {}) {
    this.def = def; this.type = def.id;
    this.x = x; this.z = z; this.y = o.y ?? Terrain.heightAt(x, z); this.vy = 0; this.grounded = o.y === undefined;
    const size = this.size = o.size || 1;
    this.r = def.r * size; this.mass = (def.mass ?? 2) * size * size; this.height = def.height ?? 2; this.tall = def.tall || 0;
    this.maxHp = Math.round(def.hp * (o.hpMul || 1)); this.hp = this.maxHp;
    this.dmgMul = o.dmgMul || 1; this.speed = def.speed * (o.speedMul || 1);
    this.facing = Math.atan2(-z, -x);
    this.alive = true; this.t = rand(0, 5); this.deadT = 0;
    this.kx = 0; this.kz = 0; this.stunT = 0; this.flashT = -1; this.hitT = 0;
    this.atk = null; this.cd = rand(0.5, 1.6); this.state = 'idle'; this.stateT = 0;
    this.untargetable = false; this.mountable = false; this.tamed = false; this.dazeT = 0; this.wasDazed = false;
    this.downT = 0; this.wasDowned = false; this.openT = 0; this.doomed = false; this.slain = null;      // see fallToKnees() and execute.js
    this.vx = 0; this.vz = 0; this.speedNow = 0; this.hitWall = false; this.noCollide = false;
    this.stoodAt = Terrain.heightAt(x, z); this.freeX = x; this.freeZ = z;
    this.leanX = 0; this.leanZ = 0; this.leanU = 0; this.leanV = 0;      // how far a blow has bent them over, and how fast
    stand(this, o.hpMul || 1);
    this.boss = !!def.boss; this.strafe = Math.random() < 0.5 ? 1 : -1; this.opts = o;
    this.root = new THREE.Group(); this.root.rotation.order = 'YXZ';
    gfx.scene.add(this.root);
    this.meshes = [];
    def.build(this, o);
    if (size !== 1) {
      this.root.scale.setScalar(size); this.height *= size;
      if (this.seat) { this.seat.y *= size; this.seat.z *= size; }
    }
    for (const m of this.meshes) m.userData.mat = m.material;
    if (o.gate) { this.entering = o.gate; this.x = o.gate.ix; this.z = o.gate.iz; this.facing = Math.atan2(o.gate.z - o.gate.iz, o.gate.x - o.gate.ix); this.noCollide = true; }
    if (def.init) def.init(this, o);
    this.sync(0);
  }

  // ---- helpers for AI code ----
  toPlayer() {
    const p = G.player, dx = p.x - this.x, dz = p.z - this.z;
    if (Terrain.deep) { const w = Terrain.deep.lead(this, p); if (w) return { dx: Math.cos(w.ang) * w.d, dz: Math.sin(w.ang) * w.d, d: w.d, ang: w.ang, p, cut: w.cut }; }      // round the corner, or down the stairs
    return { dx, dz, d: Math.hypot(dx, dz), ang: Math.atan2(dz, dx), p };
  }
  face(ang, rate, dt) { this.facing = angDamp(this.facing, ang, rate, dt); }
  // move along `ang` (default: facing); hops up ledges it runs into
  advance(speed, dt, ang = this.facing) {
    this.hitWall = false;
    const c = Math.cos(ang), s = Math.sin(ang);
    // over lava or the void, nobody walks off a ledge on purpose
    if (Terrain.deep) { const w = this.brink(c, s, speed * dt); if (w > 0) this.dare(ang); if (w) return w > 0 && (this.hitWall = true); }
    else if (this.grounded && (Terrain.mode === 'void' || Terrain.flood.type === 'lava') && Terrain.heightAt(this.x + c * (this.r + 0.5), this.z + s * (this.r + 0.5)) < this.y - 0.45) { this.hitWall = true; return true; }
    const blocked = moveEntity(this, c * speed * dt, s * speed * dt);
    if (blocked && !this.hitWall && this.grounded && !this.def.noHop && !Terrain.deep) { this.vy = 8.4; this.grounded = false; }
    return blocked;
  }
  // Down in the Gyre: can they go that way? 1: no, there is an edge. -1: it is not up to them, for they are falling, or sliding. 0: yes
  brink(c, s, step) {
    const at = (d) => Terrain.heightAt(this.x + c * d, this.z + s * d);
    if (this.grounded) {
      if (!this.tamed && this.kx * c + this.kz * s < -2 && slick(this.x, this.z)) return -1;
      const low = this.y - 1.8; return at(this.r + 0.5) < low || at(Math.max(0.35, step)) < low || at(step) < low ? 1 : 0;            // (the very next step too: along a round rim the edge is not where it was)
    }
    if (this.tamed) return 0;
    if (Terrain.heightAt(this.x, this.z) < this.stoodAt - 8) return -1;            // whoever has been knocked out there does not walk back through the air
    return at(this.r + 0.5) < this.stoodAt - 8 ? 1 : 0;
  }
  // At the rim of a cap, with the next one before them on the way to the gladiator (descent.js: across): crouched for a moment, for all to
  // see, and over. Whoever is struck in the air comes down short of it.
  dare(ang) {
    const W = this.leadW, F = W && W.leap; if (!F || this.atk || this.stunT > 0 || this.t < (this.leapT || 0) || Math.abs(angDiff(ang, W.ang)) > 0.8 || !Terrain.deep.roomOn(F, this)) return;
    const [x, z] = foothold(F, this.x, this.z), d = Math.hypot(x - this.x, z - this.z); if (d > 4.9) return;
    const T = 0.42 + d * 0.045, windup = 0.36, recover = T + 0.3; this.leapT = this.t + rand(1.6, 3); this.facing = Math.atan2(z - this.z, x - this.x); this.blocking = false;
    this.startAttack({
      anim: 'jump', windup, recover, animU: -1, cd: 0.3, told: true, over: F,
      strike(en) { if (!en.grounded) { en.endAttack(0.5); return; } const a = en.atk; a.vx = (x - en.x) / T; a.vz = (z - en.z) / T; en.vy = GRAV / 2 * T + (F.y - en.y) / T; en.grounded = false; Audio.play('jump'); FX.dust(en.x, en.z, 5, en.y + 0.1, 3); if (en.rig) en.rig.squash = 0.2; },
      after(en, dt, k) { const a = en.atk; if (en.grounded && k > 0.1) { a.animU = 1; if (!a.down) { a.down = true; Audio.play('land'); FX.dust(en.x, en.z, 5, en.y + 0.1, 3); if (en.rig) en.rig.squash = -0.2; } return; } a.animU = Math.min(1, -1 + (2 * k * recover) / T); if (en.hitT > 0.14) a.vx = a.vz = 0; moveEntity(en, a.vx * dt, a.vz * dt); },
    });
    if (this.rig) this.rig.squash = -0.16;
  }
  canAttack() {
    if (G.state === 'dead') return false;            // nobody strikes a body
    if (this.boss) return true;
    if (G.player.exec) return false;                 // nobody steps in on an execution
    const rd = G.round, p = G.player, own = this.def.weight || 1;
    if (own >= 0.6 && rd && G.time < (rd.openAt || 0)) return false;                 // one after another, never all in the same instant: each blow can be seen, and answered
    let n = 0, blind = 0;
    for (const e of G.enemies) if (e.alive && e.atk && !e.atk.over && !e.boss) { n += e.def.weight || 1; if (e.seen === false) blind++; }      // small things may come several at a time
    if (this.seen === false && gfx.view.k > 0.5 && blind > 0) return false;          // over the shoulder: one at a time from behind their back
    const most = (rd && rd.tokens) || 2;
    return n < (p.alive && p.hp < p.maxHp * 0.3 ? Math.max(1, most - 1) : most);    // and they toy with whoever is nearly done for
  }
  // a: { name, windup, recover, strike(e), tele?: handle, track (turn rate during windup), anim, lunge }
  startAttack(a) {
    this.atk = { t: 0, struck: false, track: 0, ...a };
    this.state = 'attack';
    if (G.round && !this.boss && !a.over && (this.def.weight || 1) >= 0.6) G.round.openAt = G.time + gap();
  }
  endAttack(cd = 1) { if (this.atk && this.atk.tele) this.atk.tele.cancel(); this.atk = null; this.cd = cd * rand(0.8, 1.25); this.state = 'idle'; }

  // ---- damage ----
  // o: { fromX, fromZ, kb, stun, src, heavy, quiet }
  hurt(dmg, o = {}) {
    // a body part of something larger (the worm's segments): the owner takes the blow
    if (this.proxy) return this.alive && this.proxy.alive ? this.proxy.hurt(dmg, { ...o, part: this }) : false;
    if (!this.alive || this.doomed || (this.untargetable && !o.part)) return false;
    // a beast just dazed takes little harm for a moment: time to choose between riding it and killing it
    if (this.mountable && this.openT < 0.8 && BY_HAND.has(o.src)) dmg *= 0.3;
    // and a champion on its knees is only ever finished by hand (or trampled from the saddle)
    if (this.boss && this.downT > 0 && !(G.player.mount && this.openT > 0.8)) {
      if (this.openT > 1 && this.t - (this.hintT2 || -9) > 1.6) { this.hintT2 = this.t; FX.text(this.x, this.y + this.height + 0.5, this.z, 'END IT WITH YOUR OWN HANDS', 'dim'); }
      return false;
    }
    if (this.def.guard && this.def.guard(this, dmg, o)) return false;
    if (this.def.hurtMul) dmg *= this.def.hurtMul(this, o);
    if (o.src === 'hazard' && G.round) dmg *= G.round.hazardMul ?? 1;
    if (this.reelT > 0 && !o.quiet) dmg *= Skills.knows('sunder') ? REEL.sunder : REEL.open;
    // a boot stops them once; for a moment after it they are ready for the next
    const kicked = o.src === 'kick', stun = kicked ? (this.elite || this.def.poise || G.time - (this.bootAt ?? -9) < 2.4 ? 0 : 0.4) : o.stun; if (kicked) this.bootAt = G.time;
    dmg = Math.max(1, dmg);
    this.hp -= dmg; this.struckAt = G.time;
    if (this.hp <= 0 && this.def.lastStand && !this.wasDowned) this.hp = 1;          // a boss is not simply killed: it falls to its knees first
    if (!(o.quiet && this.atk && this.atk.over)) this.hitT = 0.2; this.blink(o.part);          // (a leap from cap to cap is broken by a blow, not by a fever)
    const fx = o.fromX ?? this.x, fz = o.fromZ ?? this.z;
    const dx = this.x - fx, dz = this.z - fz, l = Math.hypot(dx, dz) || 1;
    if (o.kb && !this.tamed) {
      const k = o.kb / Math.max(0.6, this.mass * 0.5) * (this.def.kbMul ?? 1) * (this.reelT > 0 && o.heavy ? 1.6 : 1);
      this.kx += (dx / l) * k; this.kz += (dz / l) * k;
      if (o.heavy && k > 5 && BY_HAND.has(o.src) && !this.boss && !this.flung) this.flung = { dmg: Math.min(26, 6 + dmg * 0.35), but: null, by: 'hand' };      // and if there is a wall behind them, or a friend
    }
    if (!o.quiet) this.bend(dx / l, dz / l, (o.heavy ? 6.2 : 3.4) * (dmg > 30 ? 1.2 : 1));
    if (stun && !this.boss) this.stunT = Math.max(this.stunT, stun * (this.def.stunMul ?? 1));
    // light enemies are knocked out of their wind-up by a solid blow. By a light one, only once: then they brace, and see the next blow through
    if (this.atk && !this.atk.struck && !this.def.poise) {
      if (o.heavy || stun) this.endAttack(0.7);
      else if (o.src !== 'venom' && o.src !== 'bleed' && this.mass < 2.5 && !this.elite) {
        if (!(this.braced > 0)) { this.endAttack(0.7); this.braced = BRACE; }
        else if (!o.quiet && !this.atk.held) { this.atk.held = true; FX.sparks(this.x, this.y + this.height * 0.6, this.z, 5, dx, dz); Audio.play('brace'); }
      }
    }
    if (!o.quiet) {
      const at = o.part || this;
      if (this.def.bleeds) FX.burst(at.x, at.y + at.height * 0.5, at.z, { n: 6, speed: 6, up: 4.5, size: 0.14, life: 0.5, grav: 16, dirX: dx, dirZ: dz, cone: 0.9, ramp: RAMP[this.def.bleeds] });
      else FX.blood(at.x, at.y + at.height * 0.55, at.z, dx, dz, o.heavy ? 12 : 7);
      if (BY_HAND.has(o.src) || o.src === 'thrown') mark(at, dx, dz, dmg, o.cut, o.heavy);
      if (!this.def.bleeds && (o.heavy || dmg > 24 || Math.random() < 0.45)) spill(at.x, at.z, at.y, Math.atan2(dz, dx), o.heavy ? 1.15 : 0.8);
      if (this.rig) this.rig.squash = -0.14;
      const m = o.part ? o.part.mul : 1;
      if (G.settings.damageNumbers) FX.tally(at, at.x, at.y + at.height + 0.3, at.z, dmg, dmg >= 40 || m > 1 ? 'crit' : m < 1 ? 'dim' : '');
    }
    const killed = this.hp <= 0;
    if (o.src !== 'hazard' && G.player) G.player.onDealt(dmg, this, killed, o);
    if (G.round && G.round.onDamage) G.round.onDamage(this, dmg);
    if (killed) { this.hp = 0; this.die(o); return true; }
    if (this.def.onHurt) this.def.onHurt(this, dmg, o);
    if (!o.quiet && JARS.has(o.src)) shake(this, (o.foot ?? Math.min(50, dmg * 0.35)) * (o.behind > 1 && Math.abs(angDiff(this.facing, Math.atan2(this.z - fz, this.x - fx))) < 1 ? o.behind : 1));
    // a badly wounded beast reels: it can be mounted while it is dazed
    const goad = o.mod === 'goad' && !this.boss ? 0.2 : 0;                // The Goad (epic.js): they kneel to it sooner
    if (this.def.mount && !this.wasDazed && !this.tamed && this.hp <= this.maxHp * (0.38 + goad) && o.src !== 'hazard') this.daze();
    // a rival near death goes down on one knee
    else if (!this.wasDowned && !this.entering && o.src !== 'hazard' && (this.boss ? this.def.lastStand && this.hp <= 1 : this.rig && this.hp <= this.maxHp * ((this.elite ? 0.2 : 0.3) + goad * 0.8))) this.fallToKnees();
    return true;
  }

  // Beaten: for a few seconds this one cannot fight, and can be executed. If nobody does, it gets up again.
  fallToKnees() {
    this.wasDowned = true; this.downT = this.downMax = this.boss ? 9 : 5; this.openT = 0; this.stunT = 0; this.reelT = 0;
    if (this.atk) this.endAttack(1);
    this.blocking = false; this.pose = null;
    if (this.def.onDown) this.def.onDown(this);
    this.mark();
    FX.text(this.x, this.y + this.height + 1.5, this.z, this.boss ? 'BEATEN' : 'DOWNED', 'word');
    FX.ring(this.x, this.z, 0.3, this.r + 1.6, 0.35, { y: this.y }); FX.dust(this.x, this.z, 6, this.y + 0.1);
    Audio.play('kneel');
    if (this.boss) { G.slowmo = Math.max(G.slowmo, 1); FX.shake(0.9); Crowd.gasp(1); G.arena.eyeWide = 1; }
  }
  getUp() {
    this.downT = 0; this.unmark();
    this.hp = Math.min(this.maxHp, this.hp + this.maxHp * (this.boss ? 0.12 : 0.2)); this.cd = 0.8;
    if (this.boss) this.wasDowned = false;           // and must be beaten down again
    this.footing = this.footMax; this.footT = 9;
    if (this.def.onUp) this.def.onUp(this);
    FX.text(this.x, this.y + this.height + 0.5, this.z, 'BACK UP', 'dim');
  }
  // a white blade hangs over whoever can be executed
  mark() {
    if (this.blade) return;
    this.blade = markBlade(); this.root.add(this.blade);
  }
  unmark() { if (this.blade) { this.root.remove(this.blade); this.blade = null; } }

  daze() {
    this.wasDazed = true; this.mountable = true; this.openT = 0; this.reelT = 0; this.stunT = 0; this.mark();
    this.dazeT = 6.5 * (G.player ? G.player.mods.beast : 1);
    if (this.atk) this.endAttack(1);
    this.untargetable = false;
    if (this.def.onDaze) this.def.onDaze(this);
    FX.text(this.x, this.y + this.height + 1.5, this.z, 'WOUNDED', 'word');
    FX.ring(this.x, this.z, 0.4, this.r + 2, 0.4, { y: this.y });
    Audio.play('growl');
  }

  die(o = {}) {
    if (!this.alive) return;
    this.alive = false; this.deadT = 0; this.mountable = false; this.downT = 0; this.doomed = false; this.unmark();
    if (this.atk && this.atk.tele) this.atk.tele.cancel();
    this.atk = null; this.noCollide = true; this.flung = null;
    // the blow that kills throws the body: a heavy one off its feet
    if (!this.boss && (BY_HAND.has(o.src) || o.src === 'blast' || o.src === 'shot' || o.src === 'thrown') && o.kb) {
      const v = Math.hypot(this.kx, this.kz), k = Math.min(1.7, 15 / Math.max(v, 1)); this.kx *= k; this.kz *= k; this.thrown = true;
      if (this.grounded && this.mass < 4 && (o.heavy || this.reelT > 0) && !this.def.noHop) { this.vy = 4.6; this.grounded = false; }
    }
    if (this.crown) { this.root.remove(this.crown); this.crown = null; FX.burst(this.x, this.y + this.height + 0.6, this.z, { n: 14, speed: 5, up: 5, size: 0.13, life: 0.6, grey: 1, grav: 12 }); }
    if (this.def.onDeath) this.def.onDeath(this, o);
    if (this.sickT > 0 && this.sickLeaps && !o.fell) passOn(this);
    Audio.play(this.boss ? 'bossRoar' : this.def.cry || 'death');
    if (!this.def.bleeds) FX.blood(this.x, this.y + this.height * 0.5, this.z, 0, 0, 14);
    if (this.tamed) { if (!G.dying.includes(this)) G.dying.push(this); }   // no longer in G.enemies: keep it updating while it falls
    else {
      Crowd.cheer(this.boss ? 1 : this.def.small ? 0.06 : 0.16 + this.mass * 0.03);
      if (!o.noReward) G.game.enemyDefeated(this, o);          // credits, scaled by how well it was done
      if (!o.noLoot && !this.guard) this.spill();              // what a guardian of the Gyre leaves is laid down by descent.js
      if (G.round && G.round.onKill) G.round.onKill(this, o);
    }
  }

  // what falls from the dead: if it is a weapon, it is the one they were holding
  spill() {
    const L = this.def.loot ? this.def.loot(this) : {};
    if (this.title && this.elite && !this.rig && !L.weapon) { L.weapon = makeWeapon('sword', 1, rollEpic(null, G.run ? G.run.epics : [])); L.prize = true; }      // an old beast has something in its belly
    if (L.weapon && this.rig) this.rig.setHeld(null);
    dropLoot(this.x, this.z, { y: this.y, ...L });
  }

  // ---- taming (see beasts.js for ride()) ----
  tame(rider) {
    if (this.bounty) G.game.addCredits(this.bounty, this.x, this.y + this.height + 0.9, this.z, 'BROKEN IN');   // a great beast is worth as much under the saddle
    this.unmark();
    this.tamed = true; this.mountable = false; this.gift = false; this.dazeT = 0; this.stunT = 0; this.rider = rider;
    const m = rider.mods.beast;
    const goad = rider.weapon && rider.weapon.epic && rider.weapon.epic.mod === 'goad'; this.hp = Math.max(this.hp, Math.round(this.maxHp * (goad ? 0.85 : 0.6) * m)); this.maxHp = Math.max(this.maxHp, this.hp);
    this.rideCd = 0; this.dashCd = 0; this.untargetable = false; this.noCollide = false; this.kx = this.kz = 0; this.air = null;
    if (this.def.onTame) this.def.onTame(this);
    const i = G.enemies.indexOf(this);
    if (i >= 0) G.enemies.splice(i, 1);
    if (G.round && G.round.onTame) G.round.onTame(this);
  }
  // Driven by the rider: called once per frame by the player instead of update().
  ride(dt, mv, input, rider) {
    this.t += dt; this.tickFlash(dt);
    const px = this.x, pz = this.z;
    this.def.ride(this, dt, mv, input, rider);
    this.physics(dt);
    // a wounded beast does not last: it is dying under its rider
    this.hp -= this.maxHp * 0.02 * dt * rider.mods.tire;
    if (this.hp <= 0 && this.alive) { this.hp = 0; this.die({ noLoot: true, noReward: true }); }
    this.vx = (this.x - px) / Math.max(dt, 1e-4); this.vz = (this.z - pz) / Math.max(dt, 1e-4);
    this.speedNow = Math.hypot(this.vx, this.vz);
    if (this.def.animate) this.def.animate(this, dt);
    this.sync(dt);
  }
  // White for a moment when struck. A stream of blows makes it flicker, never a white cut-out; something as big as the
  // Devourer lights up only around the wound (`def.wound`, see MAT.wound).
  blink(at) {
    if (this.flashT > -0.12) return;
    this.flashT = 0.08;
    if (this.def.wound) { const b = at || this, k = b.r * 0.55; MAT.wound.at.set(b.x + k, b.y + b.height * 0.5 + k, b.z + k, b.r * 1.25); }      // on the side of it that is seen
    for (const m of this.meshes) m.material = this.def.wound ? MAT.wound : MAT.flash;
  }
  tickFlash(dt) {
    if (this.flashT > -1 && (this.flashT -= dt) <= 0) for (const m of this.meshes) if (m.material !== m.userData.mat) m.material = m.userData.mat;
  }
  hurtMounted(dmg, o) {
    if (!this.alive) return;
    this.hp -= dmg; this.blink();
    FX.blood(this.x, this.y + this.height * 0.5, this.z, 0, 0, 6);
    Audio.play('hit'); FX.shake(0.25);
    if (G.settings.damageNumbers) FX.text(this.x, this.y + this.height + 0.3, this.z, '-' + Math.round(dmg), 'dim');
    if (this.hp <= 0) { this.hp = 0; this.die({ noLoot: true, noReward: true }); }
    void o;
  }
  // rider stepped off: the beast limps away and expires
  release() { this.hp = 0; this.die({ noLoot: true, noReward: true }); }

  // ---- frame ----
  physics(dt) {
    if (this.flying) return;
    let gy = Terrain.heightAt(this.x, this.z);
    if (Terrain.deep && !this.grounded && gy > this.y + 0.9) { this.x = this.freeX; this.z = this.freeZ; gy = Terrain.heightAt(this.x, this.z); }          // whoever falls past the edge of a floor meets the side of it, and is not lifted onto it
    else { this.freeX = this.x; this.freeZ = this.z; }
    if (this.grounded) {
      if (gy < this.y - 0.06) this.grounded = false; else this.y = gy;
    }
    if (!this.grounded) {
      this.vy -= GRAV * dt; this.y += this.vy * dt;
      if (this.y <= gy && this.vy <= 0) { this.y = gy; if (Terrain.deep && this.vy < -2) Terrain.deep.lands(this.x, this.z, this.mass); this.vy = 0; this.grounded = true; }
    }
    if (Terrain.deep) {
      if (this.grounded) this.stoodAt = this.y;
      const s = this.alive && (this.grounded ? under(this.x, this.z, this.y) && 'mire' : sunk(this.x, this.y, this.z, this.stoodAt));
      if (s) { Terrain.deep.splash(s, this.x, this.y, this.z, this.r); this.hp = 0; if (s === 'mire') Terrain.deep.yields(this); this.die({ noLoot: true, fell: true }); this.root.visible = false; }
    } else if (this.y < -5.5 && this.alive) { this.hp = 0; this.die({ noLoot: true, fell: true }); } // into the void
    const b = this.grounded ? Terrain.blockAt(this.x, this.z) : null;
    if (b) { this.onBlock = b; Terrain.carry(this, dt); }
    if (!this.boss && this.alive && this.grounded && !this.doomed) {
      const d = Terrain.dangerAt(this.x, this.z, this.y);
      if (d === 'lava') {
        this.lavaT = (this.lavaT || 0) - dt;
        if (this.lavaT <= 0) {
          this.lavaT = 0.5; this.hurt(22, { src: 'hazard' }); this.vy = 7; this.grounded = false;
          FX.gout(this.x, Terrain.lava.position.y, this.z, 0.8 + this.r * 0.3);
        }
      }
    }
  }

  // bent over by a blow the way it went, and back up again like a sapling
  bend(x, z, v) {
    if (!(this.rig || this.def.bends)) return;
    v /= Math.max(0.8, Math.pow(this.mass / 2.4, 0.7)) * (this.boss ? 1.6 : 1); this.leanU += x * v; this.leanV += z * v;
  }
  tickLean(dt) {
    if (!this.leanU && !this.leanV && !this.leanX && !this.leanZ) return;
    const n = dt > 0.02 ? 3 : 1, h = Math.min(dt, 0.05) / n;
    for (let i = 0; i < n; i++) { this.leanU += (-190 * this.leanX - 15 * this.leanU) * h; this.leanV += (-190 * this.leanZ - 15 * this.leanV) * h; this.leanX += this.leanU * h; this.leanZ += this.leanV * h; }
    const l = Math.hypot(this.leanX, this.leanZ); if (l > 0.5) { this.leanX *= 0.5 / l; this.leanZ *= 0.5 / l; }
    if (l < 0.002 && Math.abs(this.leanU) + Math.abs(this.leanV) < 0.02) this.leanX = this.leanZ = this.leanU = this.leanV = 0;
  }
  // the gladiator's weapon has turned their blow aside (Player.turnBlow): they are thrown open by it
  thrownOpen() {
    const q = this.turned; this.turned = null; if (!this.alive || this.doomed || this.downT > 0) return;
    if (this.atk) this.endAttack(0.8);
    const k = 7 / Math.max(1, this.mass * 0.4) * (this.def.kbMul ?? 1); this.kx += q.x * k; this.kz += q.z * k; this.bend(q.x, q.z, 6.5);
    if (!this.footMax) { if (!this.boss) this.hurt(14, { src: 'deflect', kb: 8, stun: 1, fromX: this.x - q.x, fromZ: this.z - q.z }); return; }
    if (!shake(this, Math.max(28, this.footMax * 0.55)) && !this.boss) this.stunT = Math.max(this.stunT, 0.6);
  }

  // hurled by the Ram's Head (epic.js): whatever stops them hurts, and if it was somebody, so does it them
  tumble(stopped) {
    const F = this.flung; if (Math.hypot(this.kx, this.kz) < 4.2) { this.flung = null; return; }
    const q = stopped ? null : G.enemies.find((t) => t !== this && t.alive && !t.untargetable && t !== F.but && Math.abs(t.y - this.y) < 1.6 && Math.hypot(t.x - this.x, t.z - this.z) < t.r + this.r + 0.12);
    if (!stopped && !q) return;
    if (F.by) { FX.text(this.x, this.y + this.height + 0.9, this.z, 'SLAMMED', 'word'); punch(0.04); if (G.round) G.round.perf.flair++; }
    this.flung = null; const x = q ? (q.x + this.x) / 2 : this.x + Math.sign(this.kx) * this.r * 0.5, z = q ? (q.z + this.z) / 2 : this.z + Math.sign(this.kz) * this.r * 0.5, y = this.y + this.height * 0.5, a = Math.atan2(this.kz, this.kx);
    FX.star(x, y, z, 1.7, 'vita', { dur: 0.13, points: 9 }); FX.debris(x, y, z, 6, [0.2, 0.6]); FX.shake(0.4); FX.impact(0.8); Audio.play('heavyHit'); this.kx *= -0.25; this.kz *= -0.25;
    if (q) q.hurt(F.dmg, { fromX: this.x, fromZ: this.z, kb: 9, stun: 0.5, heavy: true, src: 'quake' }); else { FX.dust(x, z, 8, this.y + 0.1, 4); kickUp(x, z, this.y, a + Math.PI, 5, 5, 0.25); }
    this.hurt(F.dmg, { fromX: x, fromZ: z, stun: 0.7, heavy: true, src: 'quake' });
  }

  // alight, stilled or poisoned by an epic weapon (epic.js, poison.js)
  suffer(dt) {
    if (this.burnT > 0) {
      this.burnT -= dt; this.burnTick = (this.burnTick || 0) - dt;
      const b = this.burnAt && this.burnAt.alive ? this.burnAt : this;
      if (Math.random() < dt * 14) FX.flame(b.x + rand(-0.5, 0.5) * b.r, b.y + rand(0.2, 0.6) * b.height, b.z + rand(-0.5, 0.5) * b.r, rand(0.6, 1.1) * Math.min(1.5, 0.6 + b.r * 0.5), rand(0.3, 0.5));
      if (this.burnTick <= 0) { this.burnTick = 0.5; this.hurt(this.burnDps * 0.5, { src: 'fire', quiet: true }); }
    }
    if (this.sickT > 0 && !(this.downT > 0) && !(this.dazeT > 0)) {           // (it does not take them out of the gladiator's hands)
      this.sickT -= dt; this.sickTick = (this.sickTick || 0) - dt; const b = this.sickAt && this.sickAt.alive ? this.sickAt : this;
      if (Math.random() < dt * 9) FX.smoke(b.x + rand(-0.6, 0.6) * b.r, b.y + rand(0.25, 0.9) * b.height, b.z + rand(-0.6, 0.6) * b.r, rand(0.11, 0.2), rand(0.4, 0.75), { pal: 'fume_bane', vy: rand(0.6, 1.4), grow: 1.8 });
      if (this.sickTick <= 0) { this.sickTick = 0.5; this.hurt(this.sickDps * 0.5, { src: 'venom', quiet: true }); }
    }
    if (this.bleedT > 0) {                  // cut open (Open Veins, skills.js)
      this.bleedT -= dt; this.bleedTick = (this.bleedTick || 0) - dt; const b = this.bleedAt && this.bleedAt.alive ? this.bleedAt : this;
      if (Math.random() < dt * 10) FX.spawn(b.x + rand(-0.3, 0.3) * b.r, b.y + rand(0.4, 0.75) * b.height, b.z + rand(-0.3, 0.3) * b.r, rand(-0.6, 0.6), rand(0, 1), rand(-0.6, 0.6), 0.6, rand(0.07, 0.14), 1, 14, this.y, ACCENT.vita.mid, ACCENT.vita.deep);
      if (this.bleedTick <= 0 && !(this.downT > 0) && !(this.dazeT > 0)) { this.bleedTick = 0.5; this.hurt(this.bleedDps * 0.5, { src: 'bleed', quiet: true }); }
      if (this.bleedT <= 0) this.bleedDps = 0;
    }
    if (this.numbT > 0) {
      this.numbT -= dt;
      if (Math.random() < dt * 9) FX.spawn(this.x + rand(-1, 1) * this.r, this.y + rand(0.1, 1) * this.height, this.z + rand(-1, 1) * this.r, 0, rand(-0.4, 0.1), 0, 0.6, rand(0.06, 0.12), 1, 0, this.y, ACCENT.las.hot, ACCENT.las.deep);
    }
  }

  update(dt) {
    if (this.alive && (this.burnT > 0 || this.numbT > 0 || this.sickT > 0 || this.bleedT > 0)) { this.suffer(dt); if (this.numbT > 0 && !this.entering) dt *= this.boss ? 0.7 : 0.42; }
    if (this.alive && this.hurryT > 0) { this.hurryT -= dt; if (!this.asleep) { if (Math.random() < dt * 9) FX.spawn(this.x + rand(-0.6, 0.6) * this.r, this.y + rand(0.3, 1) * this.height, this.z + rand(-0.6, 0.6) * this.r, 0, rand(0.8, 2), 0, 0.4, rand(0.06, 0.12), 1, -1, this.y, 0xff9ad8, 0x7a1048); dt *= 1.24; } }          // whipped on (master.js)
    this.t += dt;
    this.tickFlash(dt);
    this.hitT -= dt;
    if (!this.alive) {
      this.deadT += dt;
      if (this.def.animate) this.def.animate(this, dt);
      if (this.deadT > 1.1) this.sink = (this.sink || 0) + dt * 1.3;
      if ((this.slain || this.thrown) && Math.abs(this.kx) + Math.abs(this.kz) > 0.05) { this.kx = damp(this.kx, 0, 5, dt); this.kz = damp(this.kz, 0, 5, dt); moveEntity(this, this.kx * dt, this.kz * dt); }      // flung by the blow
      this.physics(dt);
      this.sync(dt);
      return;
    }
    const px = this.x, pz = this.z;
    if (this.turned) this.thrownOpen();
    tickFooting(this, dt); this.tickLean(dt);
    track(this, dt); this.seen = inPicture(px, this.y, pz);
    if (this.entering) {
      const g = this.entering, dx = g.x - this.x, dz = g.z - this.z, d = Math.hypot(dx, dz);
      this.facing = Math.atan2(dz, dx);
      const sp = Math.max(this.speed, 4.2) * dt;
      if (d <= sp) { this.x = g.x; this.z = g.z; this.entering = null; this.noCollide = false; }
      else { this.x += (dx / d) * sp; this.z += (dz / d) * sp; }
      this.y = Terrain.heightAt(this.x, this.z);
    } else {
      const grip = Terrain.deep && this.grounded && slick(this.x, this.z) ? 4 : 7;            // on a cap a shove goes a long way
      this.kx = damp(this.kx, 0, grip, dt); this.kz = damp(this.kz, 0, grip, dt);
      if (Math.abs(this.kx) + Math.abs(this.kz) > 0.05) { this.hitWall = false; const stopped = moveEntity(this, this.kx * dt, this.kz * dt); if (this.flung) this.tumble(stopped); }
      if (this.doomed) { /* in the gladiator's hands */ }
      else if (this.downT > 0) {
        this.downT -= dt; this.openT += dt;
        this.dazeRing = (this.dazeRing || 0) - dt;
        if (this.dazeRing <= 0) { this.dazeRing = 0.6; FX.ring(this.x, this.z, this.r + 1.2, this.r + 0.25, 0.5, { y: this.y, opacity: 0.6 }); }
        if (this.def.whileDown) this.def.whileDown(this, dt);
        if (this.downT <= 0) this.getUp();
      } else if (this.dazeT > 0) {
        this.dazeT -= dt; this.openT += dt;
        this.dazeRing = (this.dazeRing || 0) - dt;
        if (this.dazeRing <= 0) { this.dazeRing = this.gift ? 1.3 : 0.55; FX.ring(this.x, this.z, this.r + 1.6, this.r + 0.5, 0.5, { y: this.y, opacity: 0.6 }); }
        if (this.dazeT <= 0) { // shakes it off, angrier
          this.mountable = false; this.unmark(); this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.15);
          this.speed *= 1.12; this.dmgMul *= 1.15;
          FX.text(this.x, this.y + this.height + 0.6, this.z, 'ENRAGED', 'dim'); Audio.play('roar');
        }
      } else if (this.stunT > 0) this.stunT -= dt;
      else if (this.asleep) this.doze(dt);
      else if (this.atk) this.tickAttack(dt);
      else if (G.state === 'dead' && !this.def.unmoved) this.gloat(dt);
      else this.def.ai(this, dt);
      this.physics(dt);
    }
    this.vx = (this.x - px) / Math.max(dt, 1e-4); this.vz = (this.z - pz) / Math.max(dt, 1e-4);
    this.speedNow = Math.hypot(this.vx, this.vz);
    if (this.def.animate) this.def.animate(this, dt);
    this.sync(dt);
  }

  tickAttack(dt) {
    const a = this.atk;
    a.t += dt;
    if (!a.struck) {
      if (a.track) { const P = this.toPlayer(); this.face(P.ang, a.track, dt); }
      if (a.during) a.during(this, dt, a.t / a.windup);
      if (!a.told && a.t > a.windup - (a.windup > 0.45 ? 0.3 : 0.22)) { a.told = true; this.glint(crushes(a)); }
      if (a.t >= a.windup) {
        a.struck = true;
        if (a.tele) a.tele.cancel();
        a.strike(this);
      }
    } else {
      if (a.after) a.after(this, dt, (a.t - a.windup) / a.recover);
      if (a.t >= a.windup + a.recover) this.endAttack(a.cd ?? 1);
    }
  }

  // Down in the Gyre they stand at their posts until somebody comes (descent.js)
  doze(dt) { if (this.def.doze) { this.def.doze(this, dt); return; } this.pose = this.watch || null; this.blocking = false; if (this.post) this.face(this.post.face + Math.sin(this.t * 0.5) * 0.35, 2, dt); }

  // Light runs along the edge an instant before the blow: the moment to roll, or to swing back. White: a weapon can turn it. Red: nothing can
  glint(crush = false) {
    if (this.seen === false) return;
    const h = this.rig && this.rig.held;
    if (h) { h.updateWorldMatrix(true, false); _g.set(0, 0, 0.75).applyMatrix4(h.matrixWorld); }
    else { const k = this.r * 0.9; _g.set(this.x + Math.cos(this.facing) * k, this.y + this.height * 0.72, this.z + Math.sin(this.facing) * k); }
    const s = 0.55 + 0.3 * Math.min(2.4, this.r);
    if (crush) FX.star(_g.x, _g.y, _g.z, s * 1.35, 'ire', { points: 4, dur: 0.24, grow: 1.6 });
    FX.star(_g.x, _g.y, _g.z, crush ? s * 0.7 : s * 1.1, 'white', { points: 4, dur: 0.2, grow: 1.5 });
    if (this.rig) this.rig.squash = Math.min(this.rig.squash, -0.07);
  }

  // The gladiator is down: step back from the body, then let the crowd see who did it.
  gloat(dt) {
    const P = this.toPlayer(), room = 1.9 + this.r;
    this.gloatT = (this.gloatT || 0) + dt;
    this.blocking = false;
    if (P.d < room && this.gloatT < 1.6) { this.face(P.ang, 6, dt); this.advance(Math.min(this.speed, 2.6), dt, P.ang + Math.PI); }
    else if (P.d > room + 1.6 && this.gloatT < 1.6) { this.face(P.ang, 6, dt); this.advance(Math.min(this.speed, 3), dt, P.ang); }
    else { this.pose = 'cheer'; this.aside ??= Math.random() - 0.5; this.face(gfx.view.az + Math.PI + this.aside, 4, dt); }        // toward us, no two alike
  }

  sync() {
    this.root.position.set(this.x, this.y - (this.sink || 0), this.z);
    this.root.rotation.y = Math.PI / 2 - this.facing;
    if (this.leanX || this.leanZ || this.bent) {          // the lean is of the world, the root's own axes turn with them
      this.bent = !!(this.leanX || this.leanZ); const c = Math.cos(this.facing), s = Math.sin(this.facing);
      this.root.rotation.x = this.leanX * c + this.leanZ * s; this.root.rotation.z = this.leanZ * c - this.leanX * s;
    }
    if (this.blade) { this.blade.visible = !this.gift && !this.doomed; this.blade.position.y = this.height / this.size + 0.3 + (this.crown ? 0.75 : 0) + (this.seatBob || 0) + Math.abs(Math.sin(this.t * 3.6)) * 0.24; this.blade.rotation.y = -gfx.view.az - Math.PI / 2 - this.root.rotation.y; }
    if (this.crown) { this.crown.position.y = this.height / this.size + 0.42 + (this.seatBob || 0) + Math.sin(this.t * 2.2) * 0.05; this.crown.rotation.y = this.t * 0.9; }
  }

  dispose() { disposeTree(this.root); if (this.def.dispose) this.def.dispose(this); }
}

// ---------------------------------------------------------------- spawning
export function spawnEnemy(type, x, z, o = {}) {
  const def = TYPES[type];
  if (!def) throw new Error('unknown enemy type ' + type);
  const e = new Enemy(def, x, z, o);
  G.enemies.push(e);
  if (!o.silent) FX.dust(e.x, e.z, 6, e.y + 0.1);
  return e;
}

export function updateEnemies(dt) {
  for (const e of G.enemies) e.update(dt);
  for (let i = G.enemies.length - 1; i >= 0; i--) {
    const e = G.enemies[i];
    if (!e.alive && (e.sink || 0) > 2.2) { e.dispose(); G.enemies.splice(i, 1); }
  }
  // beasts that died while ridden, or were set loose
  for (let i = G.dying.length - 1; i >= 0; i--) {
    const e = G.dying[i];
    e.update(dt);
    if ((e.sink || 0) > 2.2) { e.dispose(); G.dying.splice(i, 1); }
  }
}
export function clearEnemies() {
  for (const e of G.enemies) e.dispose();
  for (const e of G.dying) e.dispose();
  G.enemies.length = 0; G.dying.length = 0;
}
// how many are left to beat (a saddled beast that waits to be ridden is not a foe)
export const livingEnemies = () => { let n = 0; for (const e of G.enemies) if (e.alive && !e.gift && !e.def.aside) n++; return n; };

// An elite wears a ring of gilded thorns above the head, and is not put off its stroke by light blows.
let CROWN = null;
export function crown(e) {
  if (!CROWN) {
    const g = new Geo({ dye: 'gilt' });
    g.torus(0.3, 0.028, 4, 18, { r: [Math.PI / 2, 0, 0], v: 1.5 });
    for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2, tall = k % 2 ? 0.2 : 0.32; g.cone(0.055, tall, 4, { p: [Math.cos(a) * 0.3, tall / 2, Math.sin(a) * 0.3], r: [Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25], v: [1.3, 2.4] }); }
    CROWN = g.build();
  }
  const m = new THREE.Mesh(CROWN, MAT.toon);
  m.userData.sharedGeo = true;
  m.scale.setScalar(1 + e.def.r * 0.35);
  e.root.add(m);
  e.crown = m; e.elite = true;
}

// The mark over anyone who can be executed: a broad white blade, point down.
let BLADE = null;
function markBlade() {
  if (!BLADE) {
    // a hooked knife, point down. It has a guard on one side only: with two it would be a cross over someone on their knees
    const g = new Geo({ ink: 0.035 }), sh = new THREE.Shape();
    sh.moveTo(-0.13, 0); sh.quadraticCurveTo(0.23, 0.3, 0.17, 0.8); sh.lineTo(0.3, 0.76); sh.quadraticCurveTo(0.31, 0.93, 0.09, 0.93); sh.lineTo(0.07, 1.16);
    sh.quadraticCurveTo(0.13, 1.3, 0.0, 1.33); sh.quadraticCurveTo(-0.13, 1.3, -0.06, 1.15); sh.lineTo(-0.06, 0.88); sh.quadraticCurveTo(0.03, 0.42, -0.13, 0);
    g.extrude(sh, 0.05, { p: [0, 0, -0.025], v: 2.8, sm: false }, 'markblade');
    BLADE = g.build();
  }
  const m = new THREE.Mesh(BLADE, MAT.toon);
  m.userData.sharedGeo = true;
  return m;
}

// Common "circle the player and close in" movement for melee fighters.
// Returns the distance to the player.
export function stalk(e, dt, o = {}) {
  const wait = e.cd <= 0 && !e.boss && !e.canAttack();                                      // somebody else's turn: they stand back and circle
  const P = e.toPlayer(), want = (o.range ?? 2) + (wait ? 1.4 : 0), sp = e.speed * (o.speedMul ?? 1);
  e.face(P.ang, o.turn ?? 9, dt);
  if (P.d > want + 0.4) e.advance(sp, dt, P.ang + (o.weave ? Math.sin(e.t * 2.3) * o.weave : 0));
  else if (P.d < want - 0.6) e.advance(sp * 0.6, dt, P.ang + Math.PI);
  else e.advance(sp * 0.45, dt, P.ang + (Math.PI / 2) * e.strafe);
  if (e.hitWall) e.strafe *= -1;
  return P;
}
// keep clear of the pit wall when backing off
export const nearWall = (e) => beyond(e.x, e.z, 2.2) > 0;
void angDiff; void clamp01;
