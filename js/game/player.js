// The gladiator: movement, roll, jump, weapons, grenades, Wrath and riding.

import { THREE, gfx, screenToWorldDir, glowSprite, disposeTree } from '../core/gfx.js';
import { G } from '../state.js';
import { PLAYER, FAR_ANG, ACCENT, RAMP } from '../config.js';
import { Input, rumble, glyph } from '../core/input.js';
import { clamp01, damp, angDamp, angDiff, rand, TAU } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { makeHumanoid } from '../actors/humanoid.js';
import { playerLook } from './kit.js';
import { weaponModel } from '../items/models.js';
import { WEAPONS, GRENADES, makeWeapon, bagLabel } from '../items/weapons.js';
import { Terrain } from '../world/terrain.js';
import { Crowd } from '../world/crowd.js';
import { moveEntity, nearestEnemy, hitEnemiesInArc, hitEnemiesInCircle } from './combat.js';
import { spawnProjectile, throwGrenade, Pickups, shotLook, muzzleFlash } from './items.js';
import { Profile, CLAIM_LAURELS } from './progress.js';

// what burns: being hurt by one of these flashes the screen warm instead of white
const BURNS = new Set(['lava', 'fire', 'blast', 'bombard']);

export const BASE_MODS = {
  // armory tracks
  hp: 0, stamina: 0, staminaRegen: 1, power: 1, armor: 1, dura: 1,
  // boons
  melee: 1, ranged: 1, speed: 1, rollCost: 1, lifesteal: 0, durSave: 0, grenadeBonus: 0, blast: 1, credits: 1, loot: 1,
  ultGain: 1, fist: 1, secondWind: 0, beast: 1, ultTime: 0, thorns: 0, reach: 1,
  // the store
  oath: 0,
};
const ULT_TIME = 9;

export class Player {
  constructor() {
    this.kit = 0;
    this.rig = makeHumanoid(playerLook(0));
    this.root = this.rig.root;
    gfx.scene.add(this.root);
    this.aura = glowSprite(5.5, 0); this.aura.renderOrder = 4;
    gfx.scene.add(this.aura);
    this.r = PLAYER.radius; this.mass = 2; this.height = this.rig.height;
    this.mods = { ...BASE_MODS };
    this.reset();
  }

  // full reset for a new run
  reset() {
    this.mods = { ...BASE_MODS };
    this.maxHp = PLAYER.hp; this.hp = this.maxHp; this.shownHp = this.hp;
    this.weapon = null; this.bag = null;
    this.ult = 0; this.ultT = 0; this.ultDur = ULT_TIME; this.oathUsed = false;
    this.wearKit(0);
    this.setHeld();
    this.place(0, 6);
  }
  // put the gladiator down at the start of a round
  place(x, z) {
    this.x = x; this.z = z; this.y = Terrain.heightAt(x, z); this.vy = 0;
    this.facing = FAR_ANG; this.alive = true; this.grounded = true;
    this.kx = 0; this.kz = 0; this.iT = 1.2; this.hurtT = 0; this.slowT = 0; this.gasT = 0; this.lavaT = 0; this.inGas = false;
    this.rolling = null; this.stamina = this.maxStamina; this.stamT = 0; this.stamFlash = 0;
    this.atk = null; this.queued = false; this.combo = 0; this.plunge = false; this.fireT = 0;
    this.mount = null; this.deadT = 0; this.stepT = 0; this.speedNow = 0; this.onBlock = null; this.safeX = x; this.safeZ = z;
    this.secondWindUsed = false; this.prompt = null; this.raiseT = 0; this.moveX = 0; this.moveZ = 0; this.dodgeT = 0; this.airT = 0; this.jumpBuf = 0;
    this.root.visible = true;
    this.rig.anim.action = 'idle'; this.rig.anim.snap = true;
    this.sync(0);
  }
  get maxStamina() { return PLAYER.stamina + this.mods.stamina; }
  get rollCost() { return PLAYER.rollCost * this.mods.rollCost; }
  get wrath() { return this.ultT > 0; }
  recalc() { // after boons change
    const old = this.maxHp;
    this.maxHp = PLAYER.hp + this.mods.hp;
    if (this.maxHp > old) this.hp += this.maxHp - old;
    this.hp = Math.min(this.hp, this.maxHp);
  }

  // dress the gladiator for a level of armour (see kit.js)
  wearKit(level) {
    if (level === this.kit) return;
    this.kit = level;
    const old = this.rig, rig = makeHumanoid(playerLook(level));
    old.setHeld(null);
    Object.assign(rig.anim, old.anim, { snap: true });
    rig.root.visible = old.root.visible;
    gfx.scene.remove(old.root); disposeTree(old.root);
    this.rig = rig; this.root = rig.root; this.height = rig.height;
    gfx.scene.add(this.root);
    this.setHeld(); this.sync(0);
  }

  // begin with this weapon in hand ('fists' for none)
  arm(type) {
    this.weapon = type && type !== 'fists' ? makeWeapon(type) : null;
    if (this.weapon) this.tune(this.weapon);
    this.setHeld();
  }

  setHeld() {
    const w = this.weapon;
    this.rig.setHeld(w && w.def.model ? weaponModel(w.def.model) : null);
    this.rig.anim.armed = !!w;
    this.rig.anim.twoHand = !!(w && w.def.heavy);
  }

  // ---------------------------------------------------------------- per frame
  update(dt) {
    const rig = this.rig, A = rig.anim;
    if (!this.alive) {
      this.deadT += dt; A.action = 'dead'; A.u = this.deadT / 0.9; A.moving = 0;
      this.y = Math.max(Terrain.heightAt(this.x, this.z), this.y - dt * 6);
      this.sync(dt);
      return;
    }
    this.iT -= dt; this.hurtT -= dt; this.slowT -= dt; this.dodgeT -= dt; this.fireT -= dt; this.jumpBuf -= dt;
    this.stamT -= dt; this.stamFlash -= dt; this.raiseT -= dt;
    if (this.stamT <= 0 && this.stamina < this.maxStamina) this.stamina = Math.min(this.maxStamina, this.stamina + PLAYER.staminaRegen * this.mods.staminaRegen * dt);
    this.updateWrath(dt);
    if (Input.ult) this.activateUlt();
    if (this.mount) { this.updateMounted(dt); return; }

    const mv = screenToWorldDir(Input.move.x, Input.move.y), ml = Math.hypot(mv.x, mv.z);
    if (Input.jump) this.jumpBuf = 0.12;

    // ---- roll ----
    if (Input.roll && !this.rolling) {
      if (this.wrath || this.stamina >= this.rollCost) {
        let dx, dz;
        if (Input.rollDir) { const d = screenToWorldDir(Input.rollDir.x, Input.rollDir.y); dx = d.x; dz = d.z; }
        else if (ml > 0.2) { dx = mv.x / ml; dz = mv.z / ml; }
        else { dx = Math.cos(this.facing); dz = Math.sin(this.facing); }
        const l = Math.hypot(dx, dz) || 1;
        this.rolling = { t: 0, dx: dx / l, dz: dz / l };
        if (!this.wrath) { this.stamina -= this.rollCost; this.stamT = PLAYER.staminaDelay; }
        this.iT = Math.max(this.iT, PLAYER.rollIFrames); this.dodgeT = PLAYER.rollIFrames;
        this.atk = null; this.queued = false; this.plunge = false;
        this.facing = Math.atan2(dz, dx);
        Audio.play('roll'); FX.dust(this.x, this.z, 5, this.y + 0.1);
      } else { Audio.play('deny'); this.stamFlash = 0.35; }   // too winded to roll
    }
    // ---- jump ----
    if (this.jumpBuf > 0 && (this.grounded || this.airT < 0.1) && !this.rolling && this.vy <= 0.1) {
      this.vy = PLAYER.jumpVel; this.grounded = false; this.jumpBuf = 0; this.airT = 1;
      Audio.play('jump'); FX.dust(this.x, this.z, 4, this.y + 0.1);
    }
    if (Input.grenade) this.throwBag();
    this.interact();

    // ---- attack ----
    if (Input.attack && this.atk && this.atk.t > this.atk.dur * 0.45) this.queued = true;
    if (!this.atk && !this.rolling && (Input.attack || this.queued || (Input.attackHeld && this.fireT <= 0))) this.startAttack(mv, ml);
    if (this.atk) this.tickAttack(dt);

    // ---- move ----
    const speed = PLAYER.speed * this.mods.speed * (this.wrath ? 1.22 : 1) * (this.slowT > 0 ? 0.55 : 1);
    let vx = 0, vz = 0;
    if (this.rolling) {
      const ro = this.rolling;
      ro.t += dt;
      const k = 1 - 0.55 * (ro.t / PLAYER.rollTime);
      vx = ro.dx * PLAYER.rollSpeed * k; vz = ro.dz * PLAYER.rollSpeed * k;
      if (ro.t >= PLAYER.rollTime) this.rolling = null;
    } else {
      const k = this.atk ? (this.atk.def.kind === 'gun' ? 0.6 : this.atk.def.heavy ? 0.2 : 0.38) : 1;
      vx = mv.x * speed * k; vz = mv.z * speed * k;
      if (ml > 0.12 && !this.atk) this.facing = angDamp(this.facing, Math.atan2(mv.z, mv.x), 20, dt);
      if (this.atk && this.atk.lunge > 0) { vx += Math.cos(this.facing) * this.atk.lunge; vz += Math.sin(this.facing) * this.atk.lunge; this.atk.lunge = Math.max(0, this.atk.lunge - dt * 22); }
    }
    this.kx = damp(this.kx, 0, 9, dt); this.kz = damp(this.kz, 0, 9, dt);
    const px = this.x, pz = this.z;
    moveEntity(this, (vx + this.kx) * dt, (vz + this.kz) * dt);
    this.moveX = (this.x - px) / Math.max(dt, 1e-4); this.moveZ = (this.z - pz) / Math.max(dt, 1e-4);     // where they are heading: throwers lead their aim by it
    this.speedNow = Math.hypot(this.moveX, this.moveZ);
    this.vertical(dt);
    this.hazards(dt);

    // ---- animate ----
    A.moving = damp(A.moving, this.grounded && !this.rolling ? clamp01(this.speedNow / 5) : 0, 14, dt);
    if (this.rolling) { A.action = 'roll'; A.u = this.rolling.t / PLAYER.rollTime; }
    else if (this.atk) { A.action = this.plunge ? 'plunge' : this.atk.def.anim; A.u = this.atk.t / this.atk.dur; A.variant = this.atk.variant; }
    else if (!this.grounded) { A.action = 'jump'; A.u = Math.max(-1, Math.min(1, -this.vy / 8)); }
    else if (this.hurtT > 0.45) A.action = 'hit';
    else if (this.raiseT > 0 && ml < 0.2) { A.action = 'raise'; A.u = 1 - this.raiseT / 1.1; }          // a claimed weapon held up to the crowd
    else A.action = this.weapon && this.weapon.def.kind === 'gun' && Input.attackHeld ? 'aim' : 'idle';
    if (this.grounded && A.moving > 0.5) { this.stepT -= dt * this.speedNow; if (this.stepT <= 0) { this.stepT = 2.1; Audio.play('step'); } }
    this.sync(dt);
  }

  vertical(dt) {
    const gy = Terrain.heightAt(this.x, this.z);
    if (this.grounded) {
      if (gy < this.y - 0.06) { this.grounded = false; this.airT = 0; }
      else this.y = gy;
    }
    if (!this.grounded) {
      this.airT += dt;
      this.vy -= PLAYER.gravity * dt * (this.plunge ? 2.4 : 1);
      this.y += this.vy * dt;
      if (this.y <= gy && this.vy <= 0) {
        this.y = gy; this.grounded = true;
        if (this.vy < -5) { Audio.play('land'); FX.dust(this.x, this.z, 5, gy + 0.1); }
        this.vy = 0;
        if (this.plunge) this.landPlunge();
      }
    }
    this.onBlock = this.grounded ? Terrain.blockAt(this.x, this.z) : null;
    if (this.onBlock) {
      this.safeX = this.x; this.safeZ = this.z;       // where a fall puts the gladiator back
      Terrain.carry(this, dt);
      if (this.onBlock.crumble) Terrain.crumbleBlock(this.onBlock, this.onBlock.crumbleDelay ?? 1.0, this.onBlock.crumbleBack ?? 4.5);
    }
  }

  hazards(dt) {
    if (this.y < -6) { this.fall(); return; }
    const d = Terrain.dangerAt(this.x, this.z, this.y);
    this.lavaT -= dt;
    if (d === 'lava' && this.lavaT <= 0) {
      this.lavaT = 0.55;
      this.hurt(15, { src: 'lava', pierce: true, noIFrames: true });
      if (this.alive) { this.vy = 9; this.grounded = false; this.airT = 1; }
      FX.burst(this.x, 0.3, this.z, { n: 10, speed: 3, up: 7, size: 0.16, life: 0.6, grav: 14, ramp: RAMP.fire });
      FX.flames(this.x, 0.15, this.z, 0.5, 4, 0.9, 0.45);
      FX.flare(this.x, 0.6, this.z, { size: 2.4, grow: 1.6, dur: 0.22, color: ACCENT.fire.mid, opacity: 0.6, additive: false });
      Audio.play('fire');
    }
    this.inGas = d === 'gas';
    if (this.inGas) {
      this.gasT -= dt;
      if (this.gasT <= 0) { this.gasT = 0.5; this.hurt(6, { src: 'gas', pierce: true, quiet: true, noIFrames: true }); }
    } else this.gasT = Math.min(this.gasT + dt, 0.25);
  }

  // fell off the world: lose blood, wake on the stone the leap was made from
  // (or the nearest one still standing), so a fall is never a shortcut
  fall() {
    const live = G.state === 'play';          // once the round is won a slip costs nothing
    if (live) {
      this.hp -= 18;
      if (G.run) G.run.stats.taken += 18;
      if (G.round) { G.round.perf.taken += 18; G.round.perf.streak = 0; }
      FX.flash(0.4); Audio.play('hurt'); Crowd.gasp(1);
      if (this.hp <= 0) { this.hp = 0; this.die('fell'); return; }
    }
    const b = Terrain.nearestSafe(this.safeX ?? this.x, this.safeZ ?? this.z);
    const c = b ? Terrain.centreOf(b) : { x: 0, z: 0 };
    this.x = c.x; this.z = c.z; this.y = (b ? b.h : Terrain.heightAt(0, 0)) + 0.2; this.vy = 0; this.grounded = false;
    this.kx = this.kz = 0; this.iT = 1.6; this.rolling = null; this.atk = null;
    FX.ring(this.x, this.z, 0.3, 2.2, 0.4, { y: this.y });
    if (live) FX.text(this.x, this.y + 2.2, this.z, '-18', 'hurt');
  }

  // ---------------------------------------------------------------- attacks
  aim(range, cone, mv, ml) {
    if (!G.settings.aimAssist) return null;
    const dir = ml > 0.3 ? Math.atan2(mv.z, mv.x) : this.facing;
    const e = nearestEnemy(this.x, this.z, range, dir, cone);
    if (e) this.facing = Math.atan2(e.z - this.z, e.x - this.x);
    else if (ml > 0.3) this.facing = dir;
    return e;
  }

  startAttack(mv, ml) {
    const w = this.weapon, def = w ? w.def : WEAPONS.fists;
    this.queued = false;
    if (w && def.kind === 'gun' && w.ammo <= 0) return this.throwWeapon(mv, ml);
    const melee = def.kind === 'melee';
    const target = this.aim(melee ? def.range * this.mods.reach + 2.6 : 24, melee ? 1.35 : 0.5, mv, ml);
    const spd = this.wrath ? 1.3 : 1;
    this.atk = { def, t: 0, dur: def.time / spd, hit: false, variant: this.combo++ % 2 ? -1 : 1, lunge: 0, target };
    if (def.kind === 'gun') { this.atk.dur = Math.max(0.12, def.time * 0.8 / spd); this.fireT = def.time / spd; }
    if (melee) {
      Audio.play(def.sound, 0.9 + Math.random() * 0.25);
      if (!this.grounded && this.y - Terrain.heightAt(this.x, this.z) > 0.7) { this.plunge = true; this.vy = Math.min(this.vy, -3); this.atk.dur = 5; }
      else if (ml > 0.2 || target) this.atk.lunge = def.lunge;
    }
  }

  tickAttack(dt) {
    const a = this.atk, def = a.def;
    a.t += dt;
    if (this.plunge) return; // resolved on landing
    if (!a.hit && a.t >= a.dur * (def.hitAt ?? 0.15)) {
      a.hit = true;
      if (def.kind === 'melee') this.strike(def);
      else if (def.kind === 'thrown') this.throwSpear();
      else this.shoot(def);
    }
    if (a.t >= a.dur) this.atk = null;
  }

  dmgMul(kind) { return (kind === 'melee' ? this.mods.melee : this.mods.ranged) * this.mods.power * (this.wrath ? 2 : 1); }

  strike(def, o = {}) {
    const f = this.facing, range = (o.range ?? def.range) * this.mods.reach, arc = o.arc ?? def.arc;
    const base = def.dmg * this.dmgMul('melee') * (def === WEAPONS.fists ? this.mods.fist : 1) * (o.mul ?? 1);
    let stabbed = false;
    const hits = hitEnemiesInArc(this.x, this.z, f, range, arc, (e) => {
      if (def.backstab && e.facing !== undefined && Math.abs(angDiff(e.facing, f)) < 1.0) { stabbed = true; return base * def.backstab; }
      return base;
    }, { kb: def.kb * (def === WEAPONS.fists ? this.mods.fist : 1), y: this.y, src: 'melee', heavy: def.heavy, stun: def.heavy ? 0.35 : 0 });
    FX.slash(this.x + Math.cos(f) * 0.3, this.y + 1.05, this.z + Math.sin(f) * 0.3, f, range, arc, { dir: this.atk ? this.atk.variant : 1, dur: def.heavy ? 0.22 : 0.15 });
    if (hits.length) {
      Audio.play(def.hit || 'hit');
      FX.impact(def.heavy ? 1.5 : def === WEAPONS.fists ? 0.6 : 1);
      if (stabbed) FX.text(this.x, this.y + 2.4, this.z, 'BACKSTAB', 'word');
      this.wear(1);
    }
    return hits;
  }

  landPlunge() {
    const def = this.atk ? this.atk.def : WEAPONS.fists;
    this.plunge = false;
    const r = 2.5 * this.mods.reach;
    const dmg = def.dmg * 1.35 * this.dmgMul('melee') * (def === WEAPONS.fists ? this.mods.fist : 1);
    const hits = hitEnemiesInCircle(this.x, this.z, r, dmg, { kb: 9, src: 'plunge', stun: 0.4, y: this.y, heavy: true });
    FX.ring(this.x, this.z, 0.4, r, 0.3, { y: this.y }); FX.dust(this.x, this.z, 10, this.y + 0.1, 5);
    FX.shake(0.5); Audio.play('heavyHit');
    if (hits.length) { FX.impact(1.4); this.wear(1); }
    if (this.atk) { this.atk.t = this.atk.dur = 0.22; this.atk.hit = true; this.atk.t = 0; }
  }

  wear(n) {
    const w = this.weapon;
    if (!w || !w.maxDur || this.wrath) return;
    if (this.mods.durSave > 0 && Math.random() < this.mods.durSave) return;
    w.dur -= n;
    if (w.dur <= 0) {
      FX.text(this.x, this.y + 2.3, this.z, w.def.name.toUpperCase() + ' BROKE', 'dim');
      FX.debris(this.x + Math.cos(this.facing), this.y + 1.1, this.z + Math.sin(this.facing), 9, [0.5, 1]);
      Audio.play('break');
      this.weapon = null; this.setHeld();
    }
  }

  handPos() { return { x: this.x + Math.cos(this.facing) * 0.7, y: this.y + 1.25, z: this.z + Math.sin(this.facing) * 0.7 }; }

  shoot(def) {
    const w = this.weapon;
    if (!w) return;
    w.ammo--;
    const h = this.handPos();
    spawnProjectile({ kind: def.proj, x: h.x, y: h.y, z: h.z, ang: this.facing + rand(-0.015, 0.015), speed: def.speed, owner: 'player', dmg: def.dmg * this.dmgMul('ranged'), pierce: def.pierce || 0, kb: def.kb ?? 2, src: 'shot' });
    muzzleFlash(h.x, h.y, h.z, this.facing, shotLook(def.proj, 'player'), def.proj === 'bolt' ? 7 : 4);
    Audio.play(def.sound);
    if (def.proj === 'bolt') { FX.shake(0.18); this.kx -= Math.cos(this.facing) * 2.5; this.kz -= Math.sin(this.facing) * 2.5; rumble(0.5, 0.3, 80); }
    if (w.ammo <= 0) FX.text(this.x, this.y + 2.3, this.z, 'EMPTY', 'dim');
  }

  throwSpear() {
    const w = this.weapon;
    if (!w) return;
    const h = this.handPos(), t = this.atk && this.atk.target;
    let vy = 0.6;
    if (t) vy = ((t.y + (t.height || 2) * 0.5) - h.y) / Math.max(0.15, Math.hypot(t.x - h.x, t.z - h.z) / w.def.speed) + 1.2;
    spawnProjectile({ kind: 'spear', x: h.x, y: h.y + 0.3, z: h.z, ang: this.facing, speed: w.def.speed, vy, grav: 7, owner: 'player', dmg: w.def.dmg * this.dmgMul('ranged'), pierce: w.def.pierce, kb: 8, stun: 0.3, weapon: w, src: 'spear', life: 3 });
    Audio.play('throw');
    this.weapon = null; this.setHeld();
  }

  // an empty gun becomes a missile
  throwWeapon(mv, ml) {
    const w = this.weapon;
    this.aim(20, 0.6, mv, ml);
    this.atk = { def: { ...WEAPONS.spear, kind: 'none', time: 0.36 }, t: 0.16, dur: 0.36, hit: true, variant: 1, lunge: 0 };
    const h = this.handPos();
    spawnProjectile({ kind: 'thrown', x: h.x, y: h.y, z: h.z, ang: this.facing, speed: 24, vy: 1.5, grav: 9, owner: 'player', dmg: 24 * this.dmgMul('ranged'), kb: 7, stun: 0.7, weapon: w, src: 'thrown', life: 2 });
    FX.text(this.x, this.y + 2.3, this.z, 'THROWN', 'dim');
    Audio.play('throw');
    this.weapon = null; this.setHeld();
  }

  throwBag() {
    const b = this.bag;
    if (!b || b.count <= 0) { Audio.play('deny'); return; }
    const f = this.facing;
    const e = G.settings.aimAssist ? nearestEnemy(this.x, this.z, 13, f, 0.9) : null;
    let tx, tz;
    if (e) { tx = e.x + (e.vx || 0) * 0.35; tz = e.z + (e.vz || 0) * 0.35; this.facing = Math.atan2(e.z - this.z, e.x - this.x); }
    else { tx = this.x + Math.cos(f) * 7.5; tz = this.z + Math.sin(f) * 7.5; }
    const src = this.mount || this;
    throwGrenade(b.type, src.x, this.y + 1.5, src.z, tx, tz, 'player', { blast: this.mods.blast, dmg: this.wrath ? 1.5 : 1 });
    b.count--;
    if (!this.atk && !this.mount) this.atk = { def: { ...WEAPONS.spear, kind: 'none' }, t: 0.18, dur: 0.4, hit: true, variant: 1, lunge: 0 };
    if (b.count <= 0) { this.bag = null; FX.text(this.x, this.y + 2.3, this.z, 'BAG EMPTY', 'dim'); }
  }

  // ---------------------------------------------------------------- pickups / mounting
  interact() {
    this.prompt = null;
    // a dazed beast within reach can be mounted
    let beast = null, bd = 3.1;
    for (const e of G.enemies) {
      if (!e.alive || !e.mountable) continue;
      const d = Math.hypot(e.x - this.x, e.z - this.z) - e.r;
      if (d < bd && Math.abs(e.y - this.y) < 1.6) { bd = d; beast = e; }
    }
    if (beast) {
      this.prompt = { key: glyph('pickup'), text: 'Mount the ' + beast.def.name, short: 'Mount' };
      if (Input.pickup) { this.mountBeast(beast); return; }
      return;
    }
    const p = Pickups.nearest(this);
    if (!p) return;
    if (p.kind === 'weapon') {
      const w = p.data.weapon;
      if (p.data.trophy) this.prompt = { key: glyph('pickup'), text: 'Claim the ' + w.def.name, short: 'Claim' };
      else this.prompt = { key: glyph('pickup'), text: (this.weapon ? 'Swap for ' : 'Take ') + w.def.name + (w.maxDur ? ` ${w.dur}/${w.maxDur}` : w.maxAmmo ? ` ${w.ammo}/${w.maxAmmo}` : '') };
    } else this.prompt = { key: glyph('pickup'), text: 'Swap for ' + bagLabel(p.data) };
    if (Input.pickup) { this.take(p); p.dead = true; }
  }

  // called by Pickups when walked over; true = consumed
  autoCollect(p) {
    switch (p.kind) {
      case 'vial':
        if (this.hp >= this.maxHp) return false;
        this.heal(30); FX.text(this.x, this.y + 2.2, this.z, '+30', 'big'); Audio.play('heal'); return true;
      case 'credit':
        G.game.addCredits(p.data.n || 5, p.x, p.y + 1.2, p.z); Audio.play('coin'); return true;
      case 'relic':
        Audio.play('bell'); FX.ring(p.x, p.z, 0.4, 3, 0.4, { y: p.y }); Crowd.cheer(0.4);
        if (G.round && G.round.onRelic) G.round.onRelic(p);
        return true;
      case 'clip': {
        const w = this.weapon;
        if (!w || !w.maxAmmo || w.ammo >= w.maxAmmo) return false;
        w.ammo = w.maxAmmo; FX.text(this.x, this.y + 2.2, this.z, 'RELOADED', 'dim'); Audio.play('pickup'); return true;
      }
      case 'bag':
        if (this.bag && this.bag.type !== p.data.type) return false;
        this.take(p); return true;
      case 'weapon':
        if (this.weapon || p.data.trophy) return false;          // a trophy is only ever claimed on purpose
        this.take(p); return true;
      default: return false;
    }
  }

  take(p) {
    if (p.kind === 'weapon') {
      if (this.weapon) Pickups.spawn('weapon', this.x, this.z, { weapon: this.weapon }, { from: { x: this.x, y: this.y + 1, z: this.z } });
      this.weapon = p.data.weapon;
      this.tune(this.weapon);
      this.setHeld(); this.atk = null;
      if (p.data.trophy && Profile.claim(this.weapon.type)) this.claimed(this.weapon);
      else FX.text(this.x, this.y + 2.3, this.z, this.weapon.def.name.toUpperCase(), 'dim');
    } else if (p.kind === 'bag') {
      const d = p.data, extra = this.mods.grenadeBonus;
      if (this.bag && this.bag.type === d.type) this.bag.count += d.count + extra;
      else {
        if (this.bag) Pickups.spawn('bag', this.x, this.z, { ...this.bag }, { from: { x: this.x, y: this.y + 1, z: this.z } });
        this.bag = { type: d.type, count: d.count + extra };
      }
      FX.text(this.x, this.y + 2.3, this.z, bagLabel(this.bag).toUpperCase(), 'dim');
    }
    Audio.play('pickup');
  }

  // a weapon taken from a felled rival for the first time: from now on a run can begin with it
  claimed(w) {
    Profile.award(CLAIM_LAURELS);
    if (G.run) { G.run.claims.push(w.type); G.run.laurels += CLAIM_LAURELS; }
    this.raiseT = 1.1; this.iT = Math.max(this.iT, 1.1);
    G.game.weaponClaimed(w);
    FX.ring(this.x, this.z, 0.4, 5, 0.5, { y: this.y }); FX.ring(this.x, this.z, 0.3, 3, 0.35, { y: this.y });
    FX.burst(this.x, this.y + 2.4, this.z, { n: 18, speed: 4, up: 6, size: 0.12, life: 0.8, grey: 1, grav: 8 });
    FX.text(this.x, this.y + 3, this.z, 'CLAIMED', 'word big');
    Audio.play('bell'); Audio.play('applause'); Crowd.cheer(1); Crowd.wave(); rumble(0.6, 0.6, 220);
  }

  // The Durability track stretches every weapon the gladiator lays hands on.
  tune(w) {
    const k = this.mods.dura, had = w.tuned || 1;
    if (Math.abs(k - had) < 1e-6) return;
    const grow = (max) => Math.round((max * k) / had);
    if (w.maxDur) { const m = grow(w.maxDur); w.dur += m - w.maxDur; w.maxDur = m; }
    if (w.maxAmmo) { const m = grow(w.maxAmmo); w.ammo += m - w.maxAmmo; w.maxAmmo = m; }
    w.tuned = k;
  }

  // ---------------------------------------------------------------- riding
  mountBeast(e) {
    e.tame(this);
    this.mount = e; this.atk = null; this.rolling = null; this.plunge = false; this.queued = false; this.inGas = false;
    this.iT = Math.max(this.iT, 0.8);
    FX.ring(e.x, e.z, 0.5, 4, 0.4, { y: e.y }); FX.text(e.x, e.y + e.height + 1.4, e.z, 'TAMED', 'word');
    Audio.play('mount'); Crowd.cheer(0.7); Crowd.wave();
    this.addUlt(12);
  }
  dismount(thrown) {
    const e = this.mount;
    if (!e) return;
    this.mount = null;
    this.x = e.x - Math.cos(e.facing) * 0.6; this.z = e.z - Math.sin(e.facing) * 0.6; this.y = e.y + e.seat.y;
    this.vy = thrown ? 8 : 6.5; this.grounded = false; this.airT = 1; this.iT = Math.max(this.iT, thrown ? 1.1 : 0.5);
    this.facing = e.facing;
    if (e.alive) e.release();
  }
  updateMounted(dt) {
    const e = this.mount, A = this.rig.anim;
    if (!e.alive) { this.dismount(true); return; }
    const mv = screenToWorldDir(Input.move.x, Input.move.y);
    e.ride(dt, mv, Input, this);
    if (!e.alive) { this.dismount(true); return; }
    if (Input.grenade) { this.facing = e.facing; this.throwBag(); }
    this.facing = e.facing;
    const c = Math.cos(e.facing), s = Math.sin(e.facing);
    this.x = e.x + c * e.seat.z; this.z = e.z + s * e.seat.z; this.y = e.y + e.seat.y + (e.seatBob || 0) * e.size;
    this.grounded = false; this.vy = 0;
    this.prompt = { key: glyph('pickup'), text: 'Dismount · ' + glyph('roll') + ' ' + e.def.dash, short: 'Off' };
    A.action = 'ride'; A.moving = 0;
    this.sync(dt);
    if (Input.pickup) this.dismount(false);
  }

  // ---------------------------------------------------------------- Wrath (ultimate)
  addUlt(n) {
    if (this.wrath || !this.alive) return;
    const was = this.ult;
    this.ult = Math.min(100, this.ult + n * this.mods.ultGain * (1 + Crowd.j * 0.6));
    if (was < 100 && this.ult >= 100) { Audio.play('bell'); FX.text(this.x, this.y + 2.6, this.z, 'WRATH READY', 'word'); }
  }
  activateUlt() {
    if (this.wrath || !this.alive) return;
    if (this.ult < 100) { Audio.play('deny'); return; }
    this.ultDur = ULT_TIME + this.mods.ultTime; this.ultT = this.ultDur; this.ult = 100;
    this.heal(this.maxHp * 0.35);
    const c = this.mount || this;
    hitEnemiesInCircle(c.x, c.z, 5.5, 22, { kb: 18, stun: 0.9, src: 'wrath' });
    FX.ring(c.x, c.z, 0.5, 9, 0.5, { y: c.y }); FX.ring(c.x, c.z, 0.3, 5.5, 0.3, { y: c.y });
    FX.burst(c.x, c.y + 1, c.z, { n: 40, speed: 12, up: 9, size: 0.2, life: 0.7, grey: 1, grav: 10 });
    FX.shake(1); FX.hitstop(0.14); rumble(1, 1, 400);
    Audio.play('ult'); Audio.play('roar');
    Crowd.cheer(1); Crowd.wave();
    G.arena.eyeWide = 1;
    G.game.setWrath(true);
    FX.text(c.x, c.y + 3, c.z, 'WRATH', 'word big');
  }
  updateWrath(dt) {
    if (this.ultT > 0) {
      this.ultT -= dt;
      this.ult = 100 * Math.max(0, this.ultT / this.ultDur);
      this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.025 * dt);
      if (Math.random() < dt * 26) FX.spawn(this.x + rand(-0.4, 0.4), this.y + rand(0.2, 1.8), this.z + rand(-0.4, 0.4), 0, rand(1, 3), 0, 0.35, rand(0.1, 0.22), 1, -1, this.y);
      if (this.ultT <= 0) { this.ult = 0; G.game.setWrath(false); Audio.play('ultEnd'); FX.ring(this.x, this.z, 3, 0.4, 0.4, { y: this.y }); }
    }
    const want = this.ultT > 0 ? 0.55 + Math.sin(G.time * 12) * 0.12 : 0;
    this.aura.material.opacity = damp(this.aura.material.opacity, want, 8, dt);
  }

  // ---------------------------------------------------------------- damage
  heal(n) { this.hp = Math.min(this.maxHp, this.hp + n); }

  // o: { fromX, fromZ, kb, src, pierce (ignores roll/i-frames), quiet, noIFrames }
  hurt(dmg, o = {}) {
    if (!this.alive || G.state !== 'play') return false;
    if (G.debug && G.debug.god) return false;
    if (this.mount && !o.pierce) { this.mount.hurtMounted(dmg, o); return true; }
    if (!o.pierce && this.iT > 0) {
      if (this.dodgeT > 0 && !this.dodged) { // rolled clean through an attack
        this.dodged = true; setTimeout(() => { this.dodged = false; }, 400);
        FX.text(this.x, this.y + 2.4, this.z, 'DODGE', 'word'); this.addUlt(6); Crowd.cheer(0.18);
        if (G.round) G.round.perf.dodges++;
        G.slowmo = Math.max(G.slowmo, 0.18);
      }
      return false;
    }
    dmg *= this.mods.armor * (this.wrath ? 0.5 : 1);
    if (TRAPS.has(o.src) && G.round) dmg *= G.round.trapMul;      // traps bite harder in the later rounds
    dmg = Math.max(1, Math.round(dmg));
    this.hp -= dmg;
    if (G.run) G.run.stats.taken += dmg;
    if (G.round) { G.round.perf.taken += dmg; G.round.perf.streak = 0; }
    if (!o.noIFrames) this.iT = PLAYER.hurtIFrames;
    this.hurtT = o.quiet ? this.hurtT : 0.6;
    if (o.kb && o.fromX !== undefined && !this.wrath) {
      const dx = this.x - o.fromX, dz = this.z - o.fromZ, l = Math.hypot(dx, dz) || 1;
      this.kx += (dx / l) * o.kb; this.kz += (dz / l) * o.kb;
    }
    if (!o.quiet) {
      FX.blood(this.x, this.y + 1.1, this.z, this.x - (o.fromX ?? this.x), this.z - (o.fromZ ?? this.z), 10);
      FX.shake(0.5); FX.hitstop(0.06); FX.flash(0.12, BURNS.has(o.src) ? '#ffb347' : '#fff'); rumble(0.9, 0.7, 200);
      Audio.play('hurt'); Crowd.gasp(this.hp < this.maxHp * 0.3 ? 1 : 0.5);
      this.atk = this.plunge ? this.atk : null; this.queued = false;
    }
    if (G.settings.damageNumbers) FX.text(this.x, this.y + 2.2, this.z, '-' + dmg, 'hurt');
    this.addUlt(dmg * 0.22);
    if (this.mods.thorns && o.attacker && o.attacker.alive && o.src !== 'shot') o.attacker.hurt(this.mods.thorns, { src: 'thorns', quiet: true });
    if (this.hp <= 0) {
      const wind = this.mods.secondWind && !this.secondWindUsed, oath = !wind && this.mods.oath && !this.oathUsed;
      if (wind || oath) {
        if (wind) this.secondWindUsed = true; else this.oathUsed = true;
        this.hp = Math.round(this.maxHp * (wind ? 0.3 : 0.5)); this.iT = 2;
        FX.text(this.x, this.y + 2.8, this.z, wind ? 'SECOND WIND' : 'OATH OF RETURN', 'word'); FX.ring(this.x, this.z, 0.4, 6, 0.5, { y: this.y });
        hitEnemiesInCircle(this.x, this.z, 5, 10, { kb: 16, stun: 0.8, src: 'wrath' }); Audio.play('bell'); Crowd.cheer(0.8);
      } else { this.hp = 0; this.die(o.src); }
    }
    return true;
  }

  die(src) {
    if (!this.alive) return;
    this.alive = false; this.deadT = 0; this.atk = null; this.rolling = null; this.cause = src;
    if (this.mount) this.dismount(true);
    if (this.wrath) { this.ultT = 0; this.ult = 0; G.game.setWrath(false); }
    this.rig.anim.variant = Math.random() < 0.5 ? -1 : 1;
    Audio.play('death'); FX.shake(0.9); G.slowmo = 1.2;
    G.game.playerDied();
  }

  // called by enemies when one of our hits lands
  onDealt(dmg, e, killed, o = {}) {
    if (G.run) { G.run.stats.dealt += dmg; if (killed) G.run.stats.kills++; }
    if (o.src !== 'fire' && o.src !== 'thorns') this.addUlt(dmg * 0.1 + (killed ? 6 : 0));
    if (killed && this.mods.lifesteal) { this.heal(this.mods.lifesteal); }
  }

  sync(dt) {
    const r = this.root;
    r.position.set(this.x, this.y, this.z);
    r.rotation.y = Math.PI / 2 - this.facing;
    // blink while invulnerable after a hit
    r.visible = !(this.alive && this.hurtT > 0 && this.iT > 0 && Math.sin(G.time * 50) > 0.3);
    this.rig.update(dt, this.speedNow);
    this.aura.position.set(this.x, this.y + 1.1, this.z);
    this.shownHp = damp(this.shownHp, this.hp, 10, dt || 0.016);
  }
}
const TRAPS = new Set(['spikes', 'saw', 'bombard', 'shockwave', 'fire']);
void THREE; void TAU; void GRENADES;
