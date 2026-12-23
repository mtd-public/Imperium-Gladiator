// The gladiator: movement, roll, jump, weapons, grenades, Wrath and riding.

import { THREE, gfx, MAT, hue, screenToWorldDir, disposeTree } from '../core/gfx.js';
import { G } from '../state.js';
import { PLAYER, FAR_ANG, ACCENT } from '../config.js';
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
import { spawnProjectile, returnShot, throwGrenade, Pickups, shotLook, muzzleFlash, traceShot, traceGrenade } from './items.js';
import { AimLine } from './aim.js';
import { victimNear, beginExecution, tickExecution } from './execute.js';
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
// A gun with an empty clip is a thing to throw.
const TOSS = { ...WEAPONS.spear, name: 'Empty gun', kind: 'toss', time: 0.32, pierce: 0 };
const COCKED = 0.45;                  // how far into the throwing motion the arm is fully drawn back
const TAP = 0.12;                     // a grenade button held longer than this is being aimed
const REST = 0.32;                    // how long a blade must have been still before a blow can turn a bolt back

export class Player {
  constructor() {
    this.kit = 0;
    this.rig = makeHumanoid(playerLook(0));
    this.root = this.rig.root;
    gfx.scene.add(this.root);
    // the light of Wrath, on the ground at their feet: a card held up behind them would be cut off by the floor
    this.aura = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 7.5).rotateX(-Math.PI / 2), MAT.glow(0, 0xffffff, false)); this.aura.renderOrder = 1.05;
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
    this.parryT = 0; this.restT = 9; this.earlyT = 0; this.saidT = 0;        // turning bolts back (parries, deflect)
    this.exec = null;                 // an execution under way (execute.js)
    this.mount = null; this.deadT = 0; this.stepT = 0; this.speedNow = 0; this.onBlock = null; this.safeX = x; this.safeZ = z;
    this.bagAim = 0;                  // seconds a grenade has been held ready
    this.tip = null;
    this.secondWindUsed = false; this.prompt = null; this.raiseT = 0; this.moveX = 0; this.moveZ = 0; this.dodgeT = 0; this.dodgedT = 0; this.airT = 0; this.jumpBuf = 0;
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
    this.root.traverse((m) => { if (m.material === MAT.toon) m.material = MAT.own; });       // Wrath turns the world, not them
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
    this.iT -= dt; this.hurtT -= dt; this.slowT -= dt; this.dodgeT -= dt; this.dodgedT -= dt; this.fireT -= dt; this.jumpBuf -= dt;
    this.stamT -= dt; this.stamFlash -= dt; this.raiseT -= dt;
    if (this.stamT <= 0 && this.stamina < this.maxStamina) this.stamina = Math.min(this.maxStamina, this.stamina + PLAYER.staminaRegen * this.mods.staminaRegen * dt);
    this.updateWrath(dt);
    this.poise(dt);
    if (Input.ult && !this.exec) this.activateUlt();
    if (Input.dropped) {              // a pause or a menu took the controls: lower whatever was being aimed
      Input.dropped = false; this.bagAim = 0;
      if (this.atk && this.atk.held > 0) this.atk = null;
    }
    if (this.exec) { tickExecution(this, dt); return; }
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
        this.atk = null; this.queued = false; this.plunge = false; this.bagAim = 0;
        this.facing = Math.atan2(dz, dx);
        Audio.play('roll'); FX.dust(this.x, this.z, 5, this.y + 0.1);
      } else { Audio.play('deny'); this.stamFlash = 0.35; }   // too winded to roll
    }
    // ---- jump ----
    if (this.jumpBuf > 0 && (this.grounded || this.airT < 0.1) && !this.rolling && this.vy <= 0.1) {
      this.vy = PLAYER.jumpVel; this.grounded = false; this.jumpBuf = 0; this.airT = 1;
      Audio.play('jump'); FX.dust(this.x, this.z, 4, this.y + 0.1);
    }
    this.grenades(dt, mv, ml);
    this.interact();
    this.tips(dt);

    // ---- attack ----
    if (Input.attack && this.atk && this.atk.t > this.atk.dur * 0.45) this.queued = true;
    // beside someone beaten, a blow is an execution: at once, or as soon as the swing in progress has landed
    const press = Input.attack || this.queued;
    if ((press || (Input.attackHeld && (!this.weapon || this.weapon.def.kind === 'melee'))) && (!this.atk || this.atk.hit)) {
      const v = victimNear(this, press, ml > 0.3 ? Math.atan2(mv.z, mv.x) : null);
      if (v && beginExecution(this, v)) { tickExecution(this, 0); return; }
    }
    if (!this.atk && !this.rolling && (Input.attack || this.queued || (Input.attackHeld && this.fireT <= 0))) this.startAttack(mv, ml, Input.attack || this.queued);
    if (this.atk) this.tickAttack(dt, mv, ml);
    const readied = this.bagAim > TAP || !!(this.atk && this.atk.held > 0);      // walking slowly behind an aimed throw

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
      const k = readied ? 0.42 : this.atk ? (this.atk.def.kind === 'gun' ? 0.6 : this.atk.def.heavy ? 0.2 : 0.38) : 1;
      vx = mv.x * speed * k; vz = mv.z * speed * k;
      if (ml > 0.12 && !this.atk && !readied) this.facing = angDamp(this.facing, Math.atan2(mv.z, mv.x), 20, dt);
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
    else if (this.bagAim > TAP) { A.action = 'throw'; A.u = COCKED; }
    else if (this.raiseT > 0 && ml < 0.2) { A.action = 'raise'; A.u = 1 - this.raiseT / 1.1; }          // a claimed weapon held up to the crowd
    else A.action = this.weapon && this.weapon.def.kind === 'gun' && Input.attackHeld ? 'aim' : 'idle';
    if (this.grounded && A.moving > 0.5) { this.stepT -= dt * this.speedNow; if (this.stepT <= 0) { this.stepT = 2.1; Audio.play('step'); } }
    this.sync(dt);
    this.showAim(mv, ml);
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
      FX.gout(this.x, Terrain.lava.position.y, this.z, 1);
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
  // Whom an attack made this way would go for, and the direction it would take.
  sight(range, cone, mv, ml) {
    const dir = ml > 0.3 ? Math.atan2(mv.z, mv.x) : this.facing;
    const e = G.settings.aimAssist ? nearestEnemy(this.x, this.z, range, dir, cone) : null;
    return { e, ang: e ? Math.atan2(e.z - this.z, e.x - this.x) : dir };
  }
  aim(range, cone, mv, ml) { const s = this.sight(range, cone, mv, ml); this.facing = s.ang; return s.e; }

  // One-line lessons for someone's first few runs, shown while there is nothing more pressing to say.
  // `on`: the action it speaks of, which is named for whatever is in the player's hands at the moment
  teach(id, on, text, of) {
    const run = G.run;
    if (!run || Profile.d.runs > 3 || (run.taught && run.taught[id])) return;
    (run.taught ||= {})[id] = true;
    this.tip = { on, text, t: 6, of };      // `of`: the bag or weapon it speaks of; the tip leaves with it
  }
  tips(dt) {
    const w = this.weapon;
    if (this.bag) this.teach('bag', 'grenade', 'Hold to aim, let go to throw', this.bag);
    if (w && w.def.kind === 'thrown') this.teach('thrown', 'attack', 'Hold to aim, let go to throw', w);
    if (w && w.def.kind === 'gun' && w.ammo <= 0) this.teach('gun', 'attack', 'Empty: throw it', w);
    if (w && w.def.parry && G.projectiles.some((p) => p.look && p.look.id === 'foe')) this.teach('parry', 'attack', 'As a bolt lands, to send it back', w);
    if (this.tip && ((this.tip.t -= dt) <= 0 || (this.tip.of !== this.bag && this.tip.of !== w))) this.tip = null;
    if (this.bagAim > TAP) this.prompt = { key: glyph('grenade'), text: 'Let go to throw · ' + glyph('roll') + ' to keep it', tip: true };
    else if (victimNear(this)) {       // offered beside whatever else can be done here
      const x = { act: 'attack', key: glyph('attack'), text: 'Execute' };
      this.prompt = this.prompt ? { ...this.prompt, text: this.prompt.short || this.prompt.text, also: x } : { ...x, tip: true };
    } else if (!this.prompt && this.tip) {
      const { on, text } = this.tip, hold = Input.device === 'touch' && on === 'attack' && text.startsWith('Hold ');       // there is no button to name: "HOLD to aim"
      this.prompt = { key: hold ? 'HOLD' : glyph(on), text: hold ? text.slice(5) : text, tip: true };
    }
  }

  // The aiming line (aim.js), asked for every frame there is something in hand to aim.
  showAim(mv, ml) {
    if (G.state !== 'play') return;
    if (this.bagAim > TAP) {
      const t = this.bagMark(mv, ml), src = this.mount || this;
      const path = traceGrenade(this.bag.type, src.x, this.y + 1.5, src.z, t.x, t.z, { blast: this.mods.blast });
      AimLine.show({ kind: 'bomb', path, hue: ACCENT.fire.core, hot: ACCENT.fire.hot, strong: true });
      return;
    }
    const w = this.weapon, d = w && w.def;
    if (!w || d.kind === 'melee' || this.mount || this.rolling || this.plunge) return;
    if (d.kind === 'gun' && w.ammo > 0) {
      const s = this.sight(24, 0.5, mv, ml), c = shotLook(d.proj, 'player').acc;
      AimLine.show({ kind: 'gun', path: traceShot(this.gunShot(d, s.ang)), hue: c.core, hot: c.hot, strong: Input.attackHeld || !!this.atk });
    } else {
      const s = this.throwSight(mv, ml);
      AimLine.show({ kind: 'throw', path: traceShot(this.throwShot(s.ang, s.e)), hue: hue(0xfff0d2), hot: 0xffffff, strong: !!(this.atk && this.atk.held > 0) });
    }
  }

  startAttack(mv, ml, fresh = true) {
    const w = this.weapon, spent = w && w.def.kind === 'gun' && w.ammo <= 0, def = !w ? WEAPONS.fists : spent ? TOSS : w.def;
    this.queued = false; this.bagAim = 0;
    const melee = def.kind === 'melee';
    const target = this.aim(melee ? def.range * this.mods.reach + 2.6 : 24, melee ? 1.35 : 0.5, mv, ml);
    const spd = this.wrath ? 1.3 : 1;
    // `waits`: how long a throw may be held back to aim. A clip that ran dry under a held trigger goes by itself.
    this.atk = { def, t: 0, dur: def.time / spd, hit: false, variant: this.combo++ % 2 ? -1 : 1, lunge: 0, target, held: 0, waits: def.kind === 'thrown' || (def.kind === 'toss' && fresh) ? Infinity : def.kind === 'toss' ? 0.4 : 0 };
    if (def.kind === 'gun') { this.atk.dur = Math.max(0.12, def.time * 0.8 / spd); this.fireT = def.time / spd; }
    if (melee) {
      Audio.play(def.sound, 0.9 + Math.random() * 0.25);
      if (!this.grounded && this.y - Terrain.heightAt(this.x, this.z) > 0.7) { this.plunge = true; this.vy = Math.min(this.vy, -3); this.atk.dur = 5; }
      else if (ml > 0.2 || target) this.atk.lunge = def.lunge;
    }
  }

  tickAttack(dt, mv, ml) {
    const a = this.atk, def = a.def;
    a.t += dt;
    if (this.plunge) return; // resolved on landing
    if (!a.hit && a.waits > a.held && Input.attackHeld && a.t >= a.dur * COCKED) {
      // a throw is held, arm drawn back, for as long as the button is; the stick turns the aim
      a.t = a.dur * COCKED; a.held += dt;
      this.facing = angDamp(this.facing, this.throwSight(mv, ml).ang, 18, dt);
      return;
    }
    if (!a.hit && a.t >= a.dur * (def.hitAt ?? 0.15)) {
      a.hit = true;
      if (def.kind === 'melee') this.strike(def);
      else if (def.kind === 'gun') this.shoot(def);
      else if (def.kind !== 'none') this.hurl(mv, ml);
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

  // ---- turning bolts back ----
  // A dagger or sword swung just as a bolt arrives sends it back at whoever fired it. The blow has to be timed: the
  // chance lasts a fraction of a second from the press, and only a blade that was at rest gets one, so neither
  // hammering the button nor leaning on it will do.
  poise(dt) {
    this.restT += dt; this.earlyT -= dt; this.saidT -= dt;
    if (this.parryT > 0 && (this.parryT -= dt) <= 0) this.earlyT = 0.25;
    if (!Input.press) return;
    const w = this.weapon;
    if (w && w.def.parry && this.restT > REST) { this.parryT = w.def.parry; this.earlyT = 0; }
    this.restT = 0;
  }
  // is this hostile shot met by the blade?
  parries(p) {
    const w = this.weapon;
    if (this.parryT <= 0 || !w || !w.def.parry || !p.look || p.look.id !== 'foe' || this.mount || this.rolling || this.plunge || this.exec) return false;
    const dx = p.x - this.x, dz = p.z - this.z;
    if (Math.hypot(dx, dz) > w.def.range * 0.75 + 0.35 || dx * p.vx + dz * p.vz > 0 || p.y < this.y - 0.2 || p.y > this.y + 2.3) return false;       // out of reach, or past already
    return G.settings.aimAssist || Math.abs(angDiff(this.facing, Math.atan2(dz, dx))) < 1.4;
  }
  deflect(p) {
    const def = this.weapon.def, f = this.facing = Math.atan2(p.z - this.z, p.x - this.x), c = Math.cos(f), s = Math.sin(f), pal = shotLook(p.kind, 'player');
    const x = this.x + c, y = p.y, z = this.z + s;
    returnShot(p, p.dmg * 2.2 * this.dmgMul('melee'));
    this.parryT = Math.max(this.parryT, 0.24); this.earlyT = 0; this.restT = 9;       // the rest of a volley goes the same way, and the next blow may be timed afresh
    // the blade is there to meet it: the swing under way leaps to its mark, or one is made for show
    if (!this.atk || this.atk.hit) this.atk = { def, t: 0, dur: def.time, hit: true, variant: this.combo++ % 2 ? -1 : 1, lunge: 0, target: null, held: 0, waits: 0 };
    this.atk.t = Math.max(this.atk.t, this.atk.dur * def.hitAt * 0.95);
    const back = Math.atan2(p.vz, p.vx);
    FX.slash(this.x + c * 0.2, this.y + 1.15, this.z + s * 0.2, f, Math.min(1.9, def.range), 2.0, { dir: this.atk.variant });
    FX.star(x, y, z, 1.25, 'white', { dur: 0.1, points: 11 }); FX.star(x, y, z, 0.8, pal.id, { dur: 0.16, points: 7 });
    FX.sparks(x, y, z, 12, Math.cos(back), Math.sin(back), pal.ramp);
    FX.flare(x, y, z, { size: 2.6, grow: 1.8, dur: 0.2, color: pal.acc.core, opacity: 0.6 });
    FX.light(x, y + 0.3, z, { color: pal.acc.core, r: 6, power: 2.2, dur: 0.22 });
    FX.ring(x, z, 0.3, 1.9, 0.26, { y: this.y });
    if (this.saidT <= 0) FX.text(this.x, this.y + 3, this.z, 'DEFLECTED', 'word');       // once for a volley
    this.saidT = 0.5;
    FX.hitstop(0.07); FX.shake(0.3); G.slowmo = Math.max(G.slowmo, 0.16); rumble(0.5, 1, 90);
    Audio.play('deflect'); Crowd.cheer(0.22); this.addUlt(7);
    if (G.round) G.round.perf.deflects++;
    if (G.run) G.run.stats.deflects++;
    this.wear(1);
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

  handPos(ang = this.facing) { return { x: this.x + Math.cos(ang) * 0.7, y: this.y + 1.25, z: this.z + Math.sin(ang) * 0.7 }; }

  gunShot(def, ang) {
    const h = this.handPos(ang);
    return { kind: def.proj, x: h.x, y: h.y, z: h.z, ang, speed: def.speed, owner: 'player', dmg: def.dmg * this.dmgMul('ranged'), pierce: def.pierce || 0, kb: def.kb ?? 2, src: 'shot' };
  }
  shoot(def) {
    const w = this.weapon;
    if (!w) return;
    w.ammo--;
    const o = this.gunShot(def, this.facing + rand(-0.015, 0.015));
    spawnProjectile(o);
    muzzleFlash(o.x, o.y, o.z, this.facing, shotLook(def.proj, 'player'), def.proj === 'bolt' ? 7 : 4);
    Audio.play(def.sound);
    if (def.proj === 'bolt') { FX.shake(0.18); this.kx -= Math.cos(this.facing) * 2.5; this.kz -= Math.sin(this.facing) * 2.5; rumble(0.5, 0.3, 80); }
    if (w.ammo <= 0) FX.text(this.x, this.y + 2.3, this.z, 'EMPTY', 'dim');
  }

  // A spear, or a gun with nothing left in it, thrown from the shoulder.
  throwSight(mv, ml) { return this.weapon && this.weapon.def.kind === 'gun' ? this.sight(20, 0.6, mv, ml) : this.sight(24, 0.5, mv, ml); }
  throwShot(ang, target) {
    const w = this.weapon, h = this.handPos(ang), dmg = this.dmgMul('ranged');
    if (w.def.kind === 'gun') return { kind: 'thrown', x: h.x, y: h.y, z: h.z, ang, speed: 24, vy: 1.5, grav: 9, owner: 'player', dmg: 24 * dmg, kb: 7, stun: 0.7, weapon: w, src: 'thrown', life: 2 };
    let vy = 0.6;
    if (target) vy = ((target.y + (target.height || 2) * 0.5) - h.y) / Math.max(0.15, Math.hypot(target.x - h.x, target.z - h.z) / w.def.speed) + 1.2;
    return { kind: 'spear', x: h.x, y: h.y + 0.3, z: h.z, ang, speed: w.def.speed, vy, grav: 7, owner: 'player', dmg: w.def.dmg * dmg, pierce: w.def.pierce, kb: 8, stun: 0.3, weapon: w, src: 'spear', life: 3 };
  }
  hurl(mv, ml) {
    const w = this.weapon;
    if (!w) return;
    const s = this.throwSight(mv, ml);
    this.facing = s.ang;
    spawnProjectile(this.throwShot(s.ang, s.e));
    if (w.def.kind === 'gun') FX.text(this.x, this.y + 2.3, this.z, 'THROWN', 'dim');
    Audio.play('throw');
    this.weapon = null; this.setHeld();
  }

  // Grenades: press to ready one, let go to throw it. Rolling puts it away again.
  grenades(dt, mv, ml) {
    if (Input.grenade) {
      if (this.bag && this.bag.count > 0) this.bagAim = 1e-3;
      else Audio.play('deny');
    }
    if (!this.bagAim) return;
    if (Input.grenadeUp) { this.bagAim = 0; this.throwBag(mv, ml); }
    else if (!Input.grenadeHeld || !this.bag) this.bagAim = 0;
    else {
      this.bagAim += dt;
      if (this.bagAim > TAP && !this.mount && !this.rolling && !this.atk) this.facing = angDamp(this.facing, this.bagMark(mv, ml).ang, 18, dt);
    }
  }
  // where a grenade would be sent: the foe in view, or a fair throw ahead
  bagMark(mv, ml) {
    const s = this.sight(13, 0.9, mv, ml), e = s.e;
    if (e) return { x: e.x + (e.vx || 0) * 0.35, z: e.z + (e.vz || 0) * 0.35, ang: s.ang };
    return { x: this.x + Math.cos(s.ang) * 7.5, z: this.z + Math.sin(s.ang) * 7.5, ang: s.ang };
  }
  throwBag(mv = { x: 0, z: 0 }, ml = 0) {
    const b = this.bag;
    if (!b || b.count <= 0) { Audio.play('deny'); return; }
    const t = this.bagMark(mv, ml), src = this.mount || this;
    if (!this.rolling && !this.mount) this.facing = t.ang;
    throwGrenade(b.type, src.x, this.y + 1.5, src.z, t.x, t.z, 'player', { blast: this.mods.blast, dmg: this.wrath ? 1.5 : 1 });
    b.count--;
    if (!this.atk && !this.mount) this.atk = { def: { ...WEAPONS.spear, kind: 'none' }, t: 0.18, dur: 0.4, hit: true, variant: 1, lunge: 0, held: 0, waits: 0 };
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
      this.prompt = { act: 'pickup', key: glyph('pickup'), text: 'Mount the ' + beast.def.name, short: 'Mount' };
      if (Input.pickup) { this.mountBeast(beast); return; }
      return;
    }
    const p = Pickups.nearest(this);
    if (!p) return;
    if (p.kind === 'weapon') {
      const w = p.data.weapon;
      if (p.data.trophy) this.prompt = { act: 'pickup', key: glyph('pickup'), text: 'Claim the ' + w.def.name, short: 'Claim' };
      else this.prompt = { act: 'pickup', key: glyph('pickup'), text: (this.weapon ? 'Swap for ' : 'Take ') + w.def.name + (w.maxDur ? ` ${w.dur}/${w.maxDur}` : w.maxAmmo ? ` ${w.ammo}/${w.maxAmmo}` : '') };
    } else this.prompt = { act: 'pickup', key: glyph('pickup'), text: 'Swap for ' + bagLabel(p.data) };
    if (Input.pickup) { this.take(p); p.dead = true; }
  }

  // called by Pickups when walked over; true = consumed
  autoCollect(p) {
    switch (p.kind) {
      case 'vial':
        if (this.hp >= this.maxHp) return false;
        this.heal(30); FX.text(this.x, this.y + 2.2, this.z, '+30', 'heal'); Audio.play('heal'); return true;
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
    this.facing = e.facing;
    this.grenades(dt, mv, 0);
    const c = Math.cos(e.facing), s = Math.sin(e.facing);
    this.x = e.x + c * e.seat.z; this.z = e.z + s * e.seat.z; this.y = e.y + e.seat.y + ((e.def.crouch || 0) + (e.seatBob || 0)) * e.size;
    this.grounded = false; this.vy = 0;
    this.prompt = { act: 'pickup', key: glyph('pickup'), text: 'Dismount · ' + glyph('roll') + ' ' + e.def.dash, short: 'Off' };
    A.action = e.def.crouch ? 'perch' : 'ride'; A.moving = 0;
    this.sync(dt);
    this.tips(dt);
    this.showAim(mv, 0);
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
    FX.ring(c.x, c.z, 0.5, 9, 0.5, { y: c.y, color: hue(ACCENT.gold.core) });
    FX.outburst(c.x, c.y, c.z);
    FX.shake(1); FX.hitstop(0.14); rumble(1, 1, 400);
    Audio.play('ult'); Audio.play('roar');
    Crowd.cheer(1); Crowd.wave();
    G.arena.eyeWide = 1;
    G.game.setWrath(true);
    FX.text(c.x, c.y + 3, c.z, 'WRATH', 'word big gold');
  }
  updateWrath(dt) {
    if (this.ultT > 0) {
      this.ultT -= dt;
      this.ult = 100 * Math.max(0, this.ultT / this.ultDur);
      this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.025 * dt);
      if (Math.random() < dt * 26) FX.spawn(this.x + rand(-0.4, 0.4), this.y + rand(0.2, 1.8), this.z + rand(-0.4, 0.4), 0, rand(1, 3), 0, 0.35, rand(0.1, 0.22), 1, -1, this.y, hue(ACCENT.gold.hot), hue(ACCENT.gold.mid));
      if (this.ultT <= 0) { this.ult = 0; G.game.setWrath(false); Audio.play('ultEnd'); FX.ring(this.x, this.z, 3, 0.4, 0.4, { y: this.y, color: hue(ACCENT.gold.core) }); }
    }
  }

  // ---------------------------------------------------------------- damage
  heal(n) { this.hp = Math.min(this.maxHp, this.hp + n); }

  // o: { fromX, fromZ, kb, src, pierce (ignores roll/i-frames), quiet, noIFrames }
  hurt(dmg, o = {}) {
    if (!this.alive || this.exec || G.state !== 'play') return false;
    if (G.debug && G.debug.god) return false;
    if (this.mount && !o.pierce) { this.mount.hurtMounted(dmg, o); return true; }
    if (!o.pierce && this.iT > 0) {
      if (this.dodgeT > 0 && this.dodgedT <= 0) { // rolled clean through an attack; one roll counts once
        this.dodgedT = 0.4;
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
    const gy = Terrain.heightAt(this.x, this.z);
    this.aura.position.set(this.x, (gy > this.y - 6 ? gy : this.y) + 0.07, this.z);
    // the light of Wrath on the ground: goes out with it, whatever ended it
    this.aura.material.opacity = damp(this.aura.material.opacity, this.ultT > 0 ? 0.46 + Math.sin(G.time * 12) * 0.08 : 0, 8, dt); this.aura.material.color.set(hue(ACCENT.gold.mid));
    this.shownHp = damp(this.shownHp, this.hp, 10, dt || 0.016);
  }
}
const TRAPS = new Set(['spikes', 'saw', 'bombard', 'shockwave', 'fire']);
void THREE; void TAU; void GRENADES;
