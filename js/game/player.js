// The gladiator: movement, roll, jump, weapons, grenades, Wrath and riding.

import { THREE, gfx, MAT, hue, screenToWorldDir, disposeTree, punch } from '../core/gfx.js';
import { G } from '../state.js';
import { PLAYER, BOOTS, FAR_ANG, ACCENT, RAMP } from '../config.js';
import { Input, rumble, glyph } from '../core/input.js';
import { clamp, clamp01, damp, angDamp, angDiff, lerp, rand, TAU } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { makeHumanoid } from '../actors/humanoid.js';
import { silhouette, veiled, veilNear } from '../actors/rig.js';
import { playerLook } from './kit.js';
import { weaponModel } from '../items/models.js';
import { WEAPONS, GRENADES, makeWeapon, modelOf, bagLabel } from '../items/weapons.js';
import { Terrain } from '../world/terrain.js';
import { Fumes } from '../world/fumes.js';
import { Crowd } from '../world/crowd.js';
import { moveEntity, nearestEnemy, hitEnemiesInArc, hitEnemiesInCircle, hitOne, beyond } from './combat.js';
import { spawnProjectile, returnShot, throwGrenade, Pickups, Stuck, flying, shotLook, tinted, muzzleFlash, traceShot, traceGrenade } from './items.js';
import { AimLine } from './aim.js';
import { Shards } from '../world/props.js';
import { SURGES } from './drones.js';
import { Epic, shimmer } from './epic.js';
import { High, UP } from './haze.js';
import { victimNear, beginExecution, tickExecution } from './execute.js';
import { Profile, CLAIM_LAURELS } from './progress.js';
import { HANDS, paintOf, swing, mark, kickUp } from './strikes.js';
import { Scars, PRINT, TROUGH } from '../world/scars.js';
import { sunk, firm, under, slick } from '../world/gyremap.js';
import { crushes, shake } from './footing.js';
import { Shoulder } from './shoulder.js';
import { Skills, LESSON } from './skills.js';
import { GUARD, STEP, GREAT, tickGuard, caught, kick, bootLands, sidestep, shadow, steadier, warCry, Waves, drawArc } from './guard.js';

// what burns: being hurt by one of these flashes the screen warm instead of white
const BURNS = new Set(['lava', 'fire', 'blast', 'bombard']), SEARS = new Set(['gas', 'fire', 'lava']), _v = new THREE.Vector3();          // SEARS: what the Glass Lung keeps out

export const BASE_MODS = {
  // armory tracks
  hp: 0, stamina: 0, staminaRegen: 1, power: 1, armor: 1, dura: 1,
  // boons
  melee: 1, ranged: 1, speed: 1, rollCost: 1, lifesteal: 0, durSave: 0, grenadeBonus: 0, blast: 1, credits: 1, loot: 1,
  ultGain: 1, fist: 1, secondWind: 0, beast: 1, tire: 1, whip: 0, ultTime: 0, thorns: 0, reach: 1, high: 1, low: 1, lowCost: 1, fin: 1,
  // the store
  oath: 0,
  // relics
  breath: 1, firm: 1, dust: 1,
};
const ULT_TIME = 9;
// A gun with an empty clip is a thing to throw.
const TOSS = { ...WEAPONS.spear, name: 'Empty gun', kind: 'toss', time: 0.32, pierce: 0, stam: 7, rest: 0 };
// The power armour: what it can take, how much of it must be left at the end of a round to be worn into the next, and what it adds.
export const EXO = { plate: 130, keep: 0.25, blow: 1.35, jump: 1.12, fist: 1.6 };
const COCKED = 0.45;                  // how far into the throwing motion the arm is fully drawn back
const HOLD = 0.2;                      // a blow held back longer than this becomes a throw, if the weapon can be thrown
const TAP = 0.12;                     // a grenade button held longer than this is being aimed
const REST = 0.32;                    // how long a blade must have been still before a blow can turn a bolt back
// The rhythm of a fight. Every blow of the hand costs breath (stamina); struck without it, it is slow and weak. Blows that
// follow one another close enough make a chain, whose last is the heaviest and is paid for with a moment's rest. A roll
// breaks off anything. After a clean dodge the next attack is a counter: free, and half as hard again.
const BEAT = 0.42;                    // how long after a blow the next one still belongs to its chain
const WINDED = { slow: 1.6, weak: 0.55 };
const COUNTER = { for: 1.4, mul: 1.6, breath: 22, plain: 1.25, scant: 10 };      // the last two: after a roll that was only just as good as any other
const PERFECT = 0.14;                  // a roll begun no longer than this before the blow would have landed is the best there is
// Struck in time: the button goes down once, as the last blow ends. Each such blow in a chain is a little harder than the one before.
const TIMED = { early: 0.16, late: 0.15, more: 0.1, foot: 0.2 };
// A weapon that was at rest, swung just as a foe's blow lands, turns it aside (weapons.js says for how long: `turn`). A little stricter than for a bolt
const STILL = 0.45;
// Lost blood can be won back for a moment, by drawing some. share: how much of it. for: seconds before it starts to go cold
const RALLY = { share: 0.5, most: 0.35, for: 3, cools: 0.25, worth: 0.2, cap: 0.06 };
const SHOCK = { from: 0.4, by: 1.5, least: 0.42, most: 0.42, goes: 0.11 };          // from this much of their blood lost of late, blows count for less; no single one takes more than `most`. It passes at `goes` a second
const EARLY = { least: 0.55, from: 4, over: 21 };                  // a round in the pit begins with lighter blows than it ends with: nobody is to be back in the dust before they have seen what they are up against
const GRACE = 0.24;                    // whoever had more than this share left is not killed by one blow: once a round, or a minute, it leaves them standing
// Where an attack comes from. High enough off the ground it falls on them from above; during a roll, or a moment after one,
// the roll becomes a slide and it goes in from below.
const HIGH = 0.55, AFTER_ROLL = 0.17, HANG = 0.12, SLIDE = 0.44, SLIDE_SPEED = 12.6;

export class Player {
  constructor() {
    this.kit = 0;
    this.rig = makeHumanoid(playerLook(0));
    this.root = this.rig.root; this.veil = silhouette(this.rig.mesh);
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
    this.surge = { fury: 0, haste: 0 }; this.shell = 0;          // what the drones have dropped them (drones.js)
    this.weapon = null; this.bag = null; this.exo = null; this.boots = null;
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
    this.chain = 0; this.chainT = 0; this.counterT = 0; this.windT = 0; this.stormT = 0;      // the rhythm of blows (startAttack)
    this.dive = null; this.lowT = 0; this.lowX = 0; this.lowZ = 0; this.shotT = 9; this.floatT = 0; this.floatLeft = 0      // falling, sliding and firing from either
    this.parryT = 0; this.restT = 9; this.earlyT = 0; this.saidT = 0;        // turning bolts back (parries, deflect)
    this.guardT = 0; this.beat = 0; this.inTime = false; this.counterMul = 1; this.rally = 0; this.rallyT = 0; this.graceT = 0; this.heavyT = 0; this.shock = 0; this.slain = null;
    this.guard = null; this.wardT = 9; this.caughtT = 0; this.openT = 0; this.stepRest = 0; this.jolt = 0; this.warded = false; this.held = null; this.heldAt = -9;      // behind the guard (guard.js)
    this.dodgeOf = PLAYER.rollIFrames; this.flowT = 0; this.lastWord = false; Waves.clear();
    this.exec = null;                 // an execution under way (execute.js)
    this.mount = null; this.caught = null; this.deadT = 0; this.stepT = 0; this.speedNow = 0; this.onBlock = null; this.safeX = x; this.safeZ = z; this.stoodAt = this.y;
    this.bagAim = 0;                  // seconds a grenade has been held ready
    this.tip = null;
    this.secondWindUsed = false; this.prompt = null; this.numbT = 0; this.raiseT = 0; this.moveX = 0; this.moveZ = 0; this.dodgeT = 0; this.dodgedT = 0; this.airT = 0; this.jumpBuf = 0;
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
    this.rig = rig; this.root = rig.root; this.height = rig.height; this.veil = silhouette(rig.mesh);
    gfx.scene.add(this.root);
    this.setHeld(); this.dressExo(); this.rig.setBoots(this.boots); this.ownLight(); this.sync(0);
  }

  // an epic weapon sheds a little of its light. down: by how much the hand is lower than usual
  gleam(dt, down = 0) {
    const E = this.weapon.epic; if (!this.weapon.def.pair) { const h = this.handPos(); shimmer(E, h.x, h.y - down, h.z, dt); return; }
    for (const h of [this.rig.hand, this.rig.handL]) { h.getWorldPosition(_v); shimmer(E, _v.x, _v.y - 0.1, _v.z, dt * 0.7); }
  }
  // no poison harms whoever wears the Poison Gauntlets
  get immune() { const E = this.weapon && this.weapon.epic; return !!E && E.mod === 'venom'; }

  // begin with this weapon in hand ('fists' for none)
  arm(type, epic = null) {
    this.weapon = type && type !== 'fists' ? makeWeapon(type, 1, epic) : null;
    if (this.weapon) this.tune(this.weapon);
    this.setHeld();
  }

  get hand() { const w = this.weapon; return !w || w.def.fist ? 'fists' : Object.keys(WEAPONS).find((k) => WEAPONS[k] === w.def); }
  // what the blow under way was begun with: the weapon can change, or break, before it lands
  get striking() { const h = (this.atk && this.atk.hand) || this.hand; return HANDS[h] ? h : 'fists'; }
  setHeld() {
    const w = this.weapon, pair = !!(w && w.def.pair);
    if (pair) this.glove(); else this.rig.setHeld(w && w.def.model ? weaponModel(modelOf(w)) : null, 1.12);
    this.ownLight();
    this.rig.anim.armed = !!w && !pair;
    this.rig.anim.twoHand = !!(w && (w.def.heavy || w.def.pole)); this.rig.anim.heavy = !!(w && w.def.proj === 'bolt');
    this.rig.paint = paintOf(this.hand, w ? w.def.range || 2.4 : 1.5, w && w.epic);
  }

  // what is worn on both hands
  glove() { const one = (S) => weaponModel('gauntlet:venom' + S); this.rig.setHeld(one('R'), 1.3, one('L')); this.ownLight(); }

  ownLight() { this.root.traverse((m) => { if (m.material === MAT.toon) m.material = MAT.own; }); }       // Wrath turns the world, not them
  dressExo() { this.rig.setExo(this.exo ? (this.exo.plate > this.exo.max * 0.6 ? 3 : this.exo.plate > EXO.keep * this.exo.max ? 2 : 1) : 0); this.ownLight(); }

  // ---------------------------------------------------------------- power armour
  // It closes over whoever touches it, and is hurt in their place until it is torn off. What is left of it comes along into the next round.
  wearExo() {
    const had = this.exo, max = EXO.plate;
    if (had && had.plate >= had.max) return false;
    this.exo = { plate: max, max }; if (G.run) G.run.exos = (G.run.exos || 0) + (had ? 0 : 1);
    this.dressExo(); this.iT = Math.max(this.iT, 0.8); this.raiseT = had ? 0 : Math.max(this.raiseT, 0.7); this.rig.squash = 0.2;
    const c = this.mount || this;
    FX.text(c.x, c.y + 3.2, c.z, had ? 'REPAIRED' : 'POWER ARMOUR', had ? 'dim' : 'word big'); FX.ring(c.x, c.z, 0.4, 5, 0.5, { y: c.y, color: hue(ACCENT.las.core) }); FX.star(c.x, c.y + 1.2, c.z, 2.2, 'las', { dur: 0.14, points: 11 });
    FX.sparks(c.x, c.y + 1.2, c.z, 16, 0, 0, 7); FX.light(c.x, c.y + 1, c.z, { color: ACCENT.las.core, r: 9, power: 3, dur: 0.5 }); FX.shake(0.3); rumble(0.7, 0.4, 180);
    Audio.play('clang'); Audio.play('ult'); Crowd.cheer(0.8);
    if (!had && !this.mount) hitEnemiesInCircle(this.x, this.z, 3.4, 10, { kb: 14, stun: 0.7, src: 'plunge', y: this.y });
    return true;
  }
  // it takes the blow. Plates fly off it on the way down
  strikeExo(dmg, o) {
    const E = this.exo, was = this.exoStage; E.plate -= dmg;
    const dx = (o.fromX ?? this.x) - this.x, dz = (o.fromZ ?? this.z) - this.z, l = Math.hypot(dx, dz) || 1, x = this.x + (dx / l) * 0.4, z = this.z + (dz / l) * 0.4;
    FX.sparks(x, this.y + 1.2, z, o.quiet ? 3 : 10, dx / l, dz / l, 6);
    if (!o.quiet) { Audio.play('clang'); FX.shake(0.22); FX.hitstop(0.03); rumble(0.5, 0.3, 90); }
    if (E.plate <= 0) { this.loseExo(); return; }
    if (this.exoStage < was) {
      this.dressExo(); Shards.throw('metal', x, this.y + 1.2, z, 7, { speed: 6 }); Audio.play('break'); FX.smoke(this.x, this.y + 1.2, this.z, 0.5, 0.8, { vy: 1.4 });
      if (this.exoStage === 1) { FX.text(this.x, this.y + 3, this.z, 'ARMOUR FAILING', 'dim'); }
    }
  }
  get exoStage() { const E = this.exo; return !E ? 0 : E.plate > E.max * 0.6 ? 3 : E.plate > E.max * EXO.keep ? 2 : 1; }
  // torn off, or too far gone to be taken along
  loseExo(quiet) {
    this.exo = null; this.dressExo(); this.iT = Math.max(this.iT, 1);
    Shards.throw('metal', this.x, this.y + 1.2, this.z, 16, { speed: 7 }); FX.smoke(this.x, this.y + 1, this.z, 0.9, 1, { vy: 1.2 });
    FX.text(this.x, this.y + 3, this.z, 'ARMOUR LOST', 'word'); Audio.play('break'); Audio.play('crate');
    if (!quiet) { FX.fireball(this.x, this.y + 1, this.z, 1.7, { soot: true, floorY: this.y, ringY: this.y + 0.1 }); hitEnemiesInCircle(this.x, this.z, 3.6, 22, { kb: 16, stun: 0.8, src: 'plunge', y: this.y }); FX.shake(0.6); FX.hitstop(0.08); G.slowmo = Math.max(G.slowmo, 0.35); Crowd.gasp(1); }
  }
  tickExo(dt) {
    if (!this.exo || dt <= 0) return;
    const c = Math.cos(this.facing), s = Math.sin(this.facing), back = (x, y) => [this.x - c * 0.42 - s * x, this.y + y, this.z - s * 0.42 + c * x];
    if (this.rolling || !this.grounded) for (const x of [-0.24, 0.24]) if (Math.random() < dt * 60) { const p = back(x, 1.05); FX.spawn(p[0], p[1], p[2], -c * 4 + rand(-0.6, 0.6), this.rolling ? 0.5 : -4, -s * 4 + rand(-0.6, 0.6), 0.22, rand(0.12, 0.24), 1, 0, this.y, RAMP.las.from, RAMP.las.to); }
    if (this.exoStage === 1 && Math.random() < dt * 7) { const p = back(rand(-0.3, 0.3), rand(0.5, 1.5)); if (Math.random() < 0.5) FX.sparks(p[0], p[1], p[2], 4); else FX.smoke(p[0], p[1], p[2], 0.24, 0.7, { vy: 1.6 }); }
  }

  // ---------------------------------------------------------------- per frame
  update(dt) {
    const rig = this.rig, A = rig.anim;
    Waves.update(dt);
    if (!this.alive) {
      this.guard = null; drawArc(this, dt);
      this.deadT += dt; A.action = 'dead'; A.u = this.deadT / 0.9; A.moving = 0;
      this.y = Math.max(Terrain.heightAt(this.x, this.z), this.y - dt * 6);
      this.sync(dt);
      return;
    }
    this.iT -= dt; this.hurtT -= dt; this.slowT -= dt; this.dodgeT -= dt; this.dodgedT -= dt; this.fireT -= dt; this.jumpBuf -= dt;
    this.stamT -= dt; this.stamFlash -= dt; this.raiseT -= dt; this.counterT -= dt; this.windT -= dt; this.lowT -= dt; this.shotT += dt; this.floatT -= dt; this.graceT -= dt; if (this.shock > 0) this.shock = Math.max(0, this.shock - this.maxHp * SHOCK.goes * dt);
    if (!this.atk) this.chainT -= dt;
    if (this.stamT <= 0 && this.stamina < this.maxStamina) this.stamina = Math.min(this.maxStamina, this.stamina + PLAYER.staminaRegen * this.mods.staminaRegen * (this.surge.haste > 0 ? 2.5 : 1) * (this.guard && !Skills.knows('breath') ? GUARD.breath : 1) * dt);
    if (this.openT > 0) Input.attack = Input.press = Input.attackHeld = Input.jump = false;          // the guard was broken: for a moment there is nothing they can do but roll
    if (this.rally > 0) { this.rallyT -= dt; if (this.rallyT <= 0) this.rally -= this.maxHp * RALLY.cools * dt; this.rally = clamp(this.rally, 0, this.maxHp - this.hp); }
    this.updateWrath(dt); this.updateSurges(dt); this.tickExo(dt);
    this.poise(dt);
    if (Input.ult && !this.exec && !(this.guard && warCry(this))) this.activateUlt();
    if (Input.dropped) {              // a pause or a menu took the controls: lower whatever was being aimed
      Input.dropped = false; this.bagAim = 0;
      if (this.atk && (this.atk.held > 0 || this.atk.press > 0)) this.atk = null;
    }
    if (this.exec || this.mount || this.caught) { this.guard = null; drawArc(this, dt); }
    if (this.exec) { tickExecution(this, dt); return; }
    if (this.mount) { this.updateMounted(dt); return; }
    if (this.caught && this.dragged(dt)) return;

    const mv = screenToWorldDir(Input.move.x, Input.move.y); let ml = Math.hypot(mv.x, mv.z);
    if (this.numbT > 0) { this.numbT = ml > 0.15 ? this.numbT - dt : 0; mv.x = mv.z = ml = 0; }          // just set back on their feet at an edge: whoever still pushes that way does not walk straight off it again
    if (Input.jump) this.jumpBuf = 0.12;

    // ---- roll ----
    if (Input.roll && (!this.rolling || (this.rolling.slide && this.rolling.t > 0.2) || (this.rolling.step && this.rolling.t > 0.16))) {
      if (this.wrath || this.stamina >= this.rollCost * (Input.block ? STEP.cost : 1)) {
        let dx, dz;
        if (Input.rollDir) { const d = screenToWorldDir(Input.rollDir.x, Input.rollDir.y); dx = d.x; dz = d.z; }
        else if (ml > 0.2) { dx = mv.x / ml; dz = mv.z / ml; }
        else { const s = Shoulder.lock ? -1 : 1; dx = s * Math.cos(this.facing); dz = s * Math.sin(this.facing); if (Input.block && s > 0) { dx = -dx; dz = -dz; } }           // (away from whoever they are locked on, or hold their guard against)
        const l = Math.hypot(dx, dz) || 1;
        if (Input.block && this.grounded && sidestep(this, dx / l, dz / l)) { /* a step, not a roll (guard.js) */ }
        else if (!this.wrath && this.stamina < this.rollCost) { Audio.play('deny'); this.stamFlash = 0.35; }
        else {
        this.rolling = { t: 0, dur: PLAYER.rollTime, dx: dx / l, dz: dz / l, slide: null };
        if (!this.wrath) { this.stamina -= this.rollCost; this.stamT = PLAYER.staminaDelay; }
        this.iT = Math.max(this.iT, PLAYER.rollIFrames); this.dodgeT = this.dodgeOf = PLAYER.rollIFrames;
        if (!this.weapon || this.weapon.def.kind === 'melee') this.fireT = 0;            // a roll breaks off a blow, and the rest after one
        this.atk = null; this.queued = false; this.plunge = false; this.dive = null; this.bagAim = 0; this.lowT = 0;
        this.facing = Math.atan2(dz, dx);
        Audio.play('roll'); FX.dust(this.x, this.z, 5, this.y + 0.1);
        }
      } else { Audio.play('deny'); this.stamFlash = 0.35; }   // too winded to roll
    }
    // ---- jump ----
    if (this.jumpBuf > 0 && (this.grounded || this.airT < 0.1) && (!this.rolling || (this.rolling.slide && this.rolling.t > 0.16)) && this.vy <= 0.1) {
      if (this.rolling || (this.atk && this.atk.hit && this.atk.def.kind === 'melee')) { this.rolling = null; this.atk = null; }                    // up out of a slide, or a blow that has landed
      this.vy = PLAYER.jumpVel * (this.exo ? EXO.jump : 1); this.grounded = false; this.jumpBuf = 0; this.airT = 1;
      Audio.play('jump'); FX.dust(this.x, this.z, 4, this.y + 0.1); this.rig.squash = 0.22; FX.ring(this.x, this.z, 0.2, 0.9, 0.18, { y: this.y, opacity: 0.45 });
    }
    this.grenades(dt, mv, ml);
    this.interact();
    this.tips(dt);

    // ---- attack ----
    this.keepTime();
    const armed = this.weapon, trigger = armed && armed.def.kind === 'gun' && armed.ammo > 0;
    if (Input.attack && (this.atk ? this.atk.t > this.atk.dur * 0.35 : this.fireT > 0 || (this.rolling && (this.rolling.step || this.rolling.t < 0.05)))) this.queued = true;
    // beside someone beaten, a blow is an execution: at once, or as soon as the swing in progress has landed
    const press = Input.attack || this.queued;
    if ((press || (Input.attackHeld && (!this.weapon || this.weapon.def.kind === 'melee'))) && (!this.atk || this.atk.hit)) {
      const v = victimNear(this, press, ml > 0.3 ? Math.atan2(mv.z, mv.x) : null);
      if (v && beginExecution(this, v)) { tickExecution(this, 0); return; }
    }
    // out of a roll: any fresh press, or a trigger that is still held. Only a gun goes on firing for as long as the slide lasts
    const ro0 = this.rolling, open = !ro0 || (ro0.slide ? trigger : ro0.step ? false : ro0.t >= 0.05 && (press || trigger));
    if (!this.atk && this.fireT <= 0 && open && (press || Input.attackHeld)) this.startAttack(mv, ml, press);
    if (this.atk) this.tickAttack(dt, mv, ml);
    tickGuard(this, dt, mv, ml); drawArc(this, dt);
    const readied = this.bagAim > TAP || !!(this.atk && this.atk.held > 0);      // walking slowly behind an aimed throw

    // ---- move ----
    const speed = PLAYER.speed * this.mods.speed * (this.wrath ? 1.22 : 1) * (this.surge.haste > 0 ? 1.25 : 1) * (this.slowT > 0 ? 0.55 : 1);
    let vx = 0, vz = 0;
    if (this.rolling) {
      const ro = this.rolling;
      ro.t += dt;
      if (ro.slide) {
        const k = SLIDE_SPEED * (1 - 0.72 * (ro.t / ro.dur));
        vx = ro.dx * k; vz = ro.dz * k;
        if (this.grounded && dt > 0 && Math.random() < dt * 12) FX.dust(this.x - ro.dx * 0.5, this.z - ro.dz * 0.5, 1, this.y + 0.05, 1.4);
        if (this.grounded && dt > 0) {                             // a furrow behind them, and a bow wave on either side
          const h = Math.atan2(ro.dz, ro.dx), far = Math.hypot(this.x - ro.mx, this.z - ro.mz);
          if (far > 0.45) { Scars.add(TROUGH, (this.x + ro.mx) / 2, (this.z + ro.mz) / 2, h, far * 0.75, 0.42, 0.95); ro.mx = this.x; ro.mz = this.z; for (const q of [-1, 1]) kickUp(this.x + ro.dx * 0.5 - ro.dz * 0.3 * q, this.z + ro.dz * 0.5 + ro.dx * 0.3 * q, this.y, h + 1.15 * q, 1, 6, 0.17, 0.15); }
        }
        this.tickSlide(dt);
      } else {
        const k = (ro.step ? STEP.speed : PLAYER.rollSpeed) * (1 - 0.55 * (ro.t / ro.dur));
        vx = ro.dx * k; vz = ro.dz * k;
      }
      if (ro.t >= ro.dur) {
        this.rolling = null;
        if (ro.slide) { if (this.atk && this.atk.def.kind === 'melee') { this.atk = null; this.fireT = 0.1; } }
        else if (!ro.step) { this.lowT = AFTER_ROLL; this.lowX = ro.dx; this.lowZ = ro.dz; }
      }
    } else if (this.plunge && this.dive) {
      // towards whoever is below, or a little way on
      const D = this.dive, gx = D.x - this.x, gz = D.z - this.z, d = Math.hypot(gx, gz), v = Math.min(14, d * 11);
      D.t += dt;
      if (d > 0.02) { vx = (gx / d) * v; vz = (gz / d) * v; }
    } else {
      const a = this.atk;
      const k = this.openT > 0 ? 0.2 : readied ? 0.42 : this.guard ? GUARD.walk : !a ? 1 : a.gather ? 0.28 : a.def.kind === 'gun' ? 0.6 : a.landed ? 0.12 : a.def.heavy ? (a.hit ? 0.45 : 0.18) : a.hit ? 0.6 : 0.3;
      vx = mv.x * speed * k; vz = mv.z * speed * k;
      const L = Shoulder.lock;           // locked on, they never take their eyes off that one, whichever way they walk
      if (this.guard || this.openT > 0) { /* tickGuard has turned them */ }
      else if (L && !a && !readied) this.facing = angDamp(this.facing, Math.atan2(L.z - this.z, L.x - this.x), 14, dt);
      else if (ml > 0.12 && !a && !readied) this.facing = angDamp(this.facing, Math.atan2(mv.z, mv.x), 20, dt);
      else if (a && !a.hit && a.target && a.target.alive && a.def.kind === 'melee') this.facing = angDamp(this.facing, Math.atan2(a.target.z - this.z, a.target.x - this.x), 9, dt);      // a swing follows whoever it was meant for
      const ice = Terrain.deep && this.grounded && slick(this.x, this.z) ? Math.min(1, Math.hypot(this.kx, this.kz) / 10) * 0.8 : 0;            // sliding: their feet find little to push against
      vx *= 1 - ice; vz *= 1 - ice;
      // a lunge ends where the floor does: nobody throws themselves off with a blow of their own
      if (a && a.lunge > 0) { const c = Math.cos(this.facing), s = Math.sin(this.facing), far = 0.35 + a.lunge * dt; if (!(Terrain.deep && this.grounded && Terrain.heightAt(this.x + c * far, this.z + s * far) < this.y - 1.8)) { vx += c * a.lunge; vz += s * a.lunge; } a.lunge = Math.max(0, a.lunge - dt * 22); }
    }
    const grip = Terrain.deep && this.grounded && slick(this.x, this.z) ? 5 : 9;
    this.kx = damp(this.kx, 0, grip, dt); this.kz = damp(this.kz, 0, grip, dt);
    const px = this.x, pz = this.z;
    moveEntity(this, (vx + this.kx) * dt, (vz + this.kz) * dt);
    this.moveX = (this.x - px) / Math.max(dt, 1e-4); this.moveZ = (this.z - pz) / Math.max(dt, 1e-4);     // where they are heading: throwers lead their aim by it
    this.speedNow = Math.hypot(this.moveX, this.moveZ);
    this.vertical(dt);
    this.hazards(dt);

    // ---- animate ----
    A.moving = damp(A.moving, this.grounded && !this.rolling ? clamp01(this.speedNow / 5) : 0, 14, dt);
    { const off = (Shoulder.on || this.guard) && this.speedNow > 1 && !this.rolling ? angDiff(this.facing, Math.atan2(this.moveZ, this.moveX)) : 0; A.back = Math.abs(off) > 1.75; A.hip = damp(A.hip || 0, clamp(A.back ? off - Math.sign(off) * Math.PI : off, -1.15, 1.15), 14, dt); }          // the legs go where they walk
    A.kick = this.shotT * 3;
    const R = this.rolling, a = this.atk;
    if (R && R.slide) {
      A.action = R.slide; A.u = R.t / R.dur;
      A.variant = R.slide === 'slideShot' ? (Math.abs(angDiff(this.facing, Math.atan2(R.dz, R.dx))) < 0.95 ? 1 : -1) : a ? a.variant : 1;
    } else if (R) { A.action = R.step ? 'step' : 'roll'; A.u = R.t / R.dur; if (R.step) { const f = angDiff(this.facing, Math.atan2(R.dz, R.dx)); A.stepX = Math.sin(f); A.stepZ = Math.cos(f); } }
    else if (this.openT > 0) { A.action = 'stun'; }
    else if (a) {
      A.action = a.def.anim; A.variant = a.variant; A.pitch = a.pitch ?? 0.15;
      A.u = this.plunge ? Math.min(0.58, (this.dive.t / HANG) * 0.4) : a.landed ? 0.67 + 0.33 * (a.t / a.dur) : a.t / a.dur;
    }
    else if (!this.grounded && this.shotT < 0.32) A.action = 'airShot';
    else if (!this.grounded) { A.action = 'jump'; A.u = Math.max(-1, Math.min(1, -this.vy / 8)); }
    else if (this.guard) { A.action = 'guard'; A.jolt = this.jolt; }
    else if (this.hurtT > 0.45) A.action = 'hit';
    else if (this.bagAim > TAP) { A.action = 'throw'; A.u = COCKED; }
    else if (this.raiseT > 0 && ml < 0.2) { A.action = 'raise'; A.u = 1 - this.raiseT / 1.1; }          // a claimed weapon held up to the crowd
    else A.action = this.weapon && this.weapon.def.kind === 'gun' && Input.attackHeld ? 'aim' : 'idle';
    if (this.grounded && A.moving > 0.5) { this.stepT -= dt * this.speedNow; if (this.stepT <= 0) {
      this.stepT = 1.55; this.foot = -(this.foot || 1); if (this.foot > 0) Audio.play('step');
      const h = Math.atan2(this.moveZ, this.moveX), q = 0.17 * this.foot; Scars.add(PRINT, this.x - Math.sin(h) * q, this.z + Math.cos(h) * q, h, 0.24, 0.11, 0.8);
      if (this.speedNow > 5.5) kickUp(this.x - Math.cos(h) * 0.3, this.z - Math.sin(h) * 0.3, this.y, h + Math.PI, 1, 2, 0.11);
    } }
    this.sync(dt);
    if (this.weapon && this.weapon.epic && dt > 0) this.gleam(dt, R && R.slide ? 0.8 : 0);
    this.showAim(mv, ml);
  }

  // In the loop of the Beast Master's lash (master.js), and on their way to the one who holds it. False once they are loose
  dragged(dt) {
    const c = this.caught, by = c.by, dx = by.x - this.x, dz = by.z - this.z, d = Math.hypot(dx, dz) || 1, A = this.rig.anim; c.t += dt;
    if (d < c.near || c.t > 0.85 || !this.alive || !by.alive || by.stunT > 0 || by.downT > 0) { this.caught = null; return false; }
    if (Input.roll) c.fight = true;                  // they had the right idea
    this.atk = null; this.rolling = null; this.plunge = false; this.dive = null; this.queued = false; this.bagAim = 0; this.kx = this.kz = 0; const v = Math.min(23, 5 + c.t * 80), px = this.x, pz = this.z;
    moveEntity(this, (dx / d) * Math.min(v * dt, d), (dz / d) * Math.min(v * dt, d)); this.moveX = (this.x - px) / Math.max(dt, 1e-4); this.moveZ = (this.z - pz) / Math.max(dt, 1e-4); this.speedNow = 0; this.vertical(dt); this.hazards(dt); if (!this.caught) return false;
    this.facing = angDamp(this.facing, Math.atan2(dz, dx), 14, dt); if (this.grounded && Math.random() < dt * 40) FX.dust(this.x, this.z, 1, this.y + 0.1, 3);
    A.action = 'stun'; A.moving = 0; this.prompt = null; this.sync(dt); return true;
  }

  vertical(dt) {
    let gy = Terrain.heightAt(this.x, this.z);
    if (Terrain.deep && !this.grounded) {          // whoever is falling past a floor's edge meets its side, and is not lifted onto it
      if (gy > this.y + 0.9) { this.x = this.freeX; this.z = this.freeZ; gy = Terrain.heightAt(this.x, this.z); } else { this.freeX = this.x; this.freeZ = this.z; }
    } else { this.freeX = this.x; this.freeZ = this.z; }
    if (this.grounded) {
      if (gy < this.y - 0.06) { this.grounded = false; this.airT = 0; }
      else this.y = gy;
    }
    if (!this.grounded) {
      this.airT += dt;
      const D = this.plunge && this.dive;
      this.vy -= PLAYER.gravity * dt * (D ? (D.t < HANG ? 0.35 : 3.3) : this.floatT > 0 && this.vy < 1 ? 0.3 : 1);
      this.y += this.vy * dt;
      if (this.y <= gy && this.vy <= 0) {
        this.y = gy; this.grounded = true;
        if (this.vy < -5) { Audio.play('land'); FX.dust(this.x, this.z, 5, gy + 0.1); this.rig.squash = -0.24; const h = this.facing; for (const q of [-1, 1]) Scars.add(PRINT, this.x - Math.sin(h) * 0.2 * q, this.z + Math.cos(h) * 0.2 * q, h + 0.2 * q, 0.26, 0.13, 1); }
        const fell = -this.vy;
        if (Terrain.deep && fell > 2) Terrain.deep.lands(this.x, this.z, fell > 9 ? 3 : 2);
        this.vy = 0; this.floatLeft = 0.6; this.floatT = 0;
        if (this.plunge) this.landDive();
        if (this.boots && fell > 5) this.stomp(fell);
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
    if (Terrain.deep) {
      this.choke(dt);
      if (this.grounded && under(this.x, this.z, this.y)) { Terrain.deep.splash('mire', this.x, this.y, this.z, 1); this.fall('mire'); return; }          // it went down with them on it
      if (this.grounded) { this.stoodAt = this.y; if (!this.rolling && firm(this.x, this.z)) { this.safeX = this.x; this.safeZ = this.z; } return; }
      const s = sunk(this.x, this.y, this.z, this.stoodAt); if (s) { Terrain.deep.splash(s, this.x, this.y, this.z, 1); this.fall(s); }
      return;
    }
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
    this.choke(dt);
  }
  // what is in the air here: the colour of the poison, or false
  choke(dt) {
    if (this.immune) { this.inGas = false; return; }                    // the Poison Gauntlets
    const c = Fumes.thickAt(this.x, this.y, this.z); if (c && c.hue === 'dust') { High.breathe(UP.cloud * dt); this.inGas = false; return; } this.inGas = c ? c.hue : Terrain.dangerAt(this.x, this.z, this.y) === 'gas' && Terrain.hue;
    if (this.inGas) {
      this.gasT -= dt;
      if (this.gasT <= 0) { this.gasT = 0.5; this.hurt(6, { src: 'gas', pierce: true, quiet: true, noIFrames: true }); }
    } else this.gasT = Math.min(this.gasT + dt, 0.25);
  }

  // fell off the world: lose blood, wake on the stone the leap was made from
  // (or the nearest one still standing), so a fall is never a shortcut
  fall(into) {
    const live = G.state === 'play';          // once the round is won a slip costs nothing
    if (live) {
      this.hp -= 18;
      if (G.run) G.run.stats.taken += 18;
      if (G.round) { G.round.perf.taken += 18; G.round.perf.streak = 0; }
      FX.flash(0.4); Audio.play('hurt'); Crowd.gasp(1);
      if (this.hp <= 0) { this.hp = 0; this.die(into || 'fell'); return; }
    }
    const b = Terrain.nearestSafe(this.safeX ?? this.x, this.safeZ ?? this.z);
    const c = b ? Terrain.centreOf(b) : Terrain.deep ? { x: this.safeX, z: this.safeZ } : { x: 0, z: 0 };
    this.x = c.x; this.z = c.z; this.y = (b ? b.h : Terrain.heightAt(c.x, c.z)) + 0.2; this.vy = 0; this.grounded = false;
    this.caught = null; this.kx = this.kz = 0; this.iT = 1.6; this.numbT = 0.55; this.rolling = null; this.atk = null; this.plunge = false; this.dive = null;
    FX.ring(this.x, this.z, 0.3, 2.2, 0.4, { y: this.y });
    if (live) FX.text(this.x, this.y + 2.2, this.z, '-18', 'hurt');
  }

  // ---------------------------------------------------------------- attacks
  // Whom an attack made this way would go for, and the direction it would take.
  sight(range, cone, mv, ml) {
    const dir = Shoulder.way(range > 12, ml > 0.3 ? Math.atan2(mv.z, mv.x) : null, this.facing), L = Shoulder.lock;           // (what reaches further than 12 m is loosed or thrown)
    const e = L && Math.hypot(L.x - this.x, L.z - this.z) - L.r < range + 0.6 ? L : G.settings.aimAssist ? nearestEnemy(this.x, this.z, range, dir, cone) : null;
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
    if (w && w.def.toss) this.teach('thrown', 'attack', 'Tap to strike, hold to throw', w);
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
    if (G.state !== 'play' || this.guard) return;
    if (this.bagAim > TAP) {
      const t = this.bagMark(mv, ml), src = this.mount || this;
      const path = traceGrenade(this.bag.type, src.x, this.y + 1.5, src.z, t.x, t.z, { blast: this.mods.blast });
      AimLine.show({ kind: 'bomb', path, hue: ACCENT.fire.core, hot: ACCENT.fire.hot, strong: true });
      return;
    }
    const w = this.weapon, d = w && w.def;
    const slide = this.rolling && this.rolling.slide, way = slide ? 'below' : !this.grounded && this.y - Terrain.heightAt(this.x, this.z) > HIGH ? 'above' : null;
    if (d && d.toss && this.atk && this.atk.def.kind === 'thrown' && !this.atk.hit) {
      const s = this.throwSight(mv, ml), T = d.toss;
      AimLine.show({ kind: 'throw', path: traceShot(this.throwShot(s.ang, s.e, way ? { ...T, ...(way === 'above' ? T.air : T.slide) } : T, way)), hue: hue(w.epic ? w.epic.acc.core : 0xfff0d2), hot: w.epic ? w.epic.acc.hot : 0xffffff, strong: true });
      return;
    }
    if (!w || d.kind === 'melee' || this.mount || (this.rolling && !slide) || this.plunge) return;
    if (d.kind === 'gun' && w.ammo > 0) {
      const s = this.sight(24, slide ? Math.PI : 0.5, mv, ml), c = w.epic ? w.epic.acc : shotLook(d.proj, 'player').acc;
      AimLine.show({ kind: 'gun', path: traceShot(this.gunShot(way ? { ...d, ...(way === 'above' ? d.air : d.slide) } : d, s.ang, s.e, way)), hue: c.core, hot: c.hot, strong: Input.attackHeld || !!this.atk });
    } else {
      const s = this.throwSight(mv, ml);
      AimLine.show({ kind: 'throw', path: traceShot(this.throwShot(s.ang, s.e, TOSS, way)), hue: hue(0xfff0d2), hot: 0xffffff, strong: !!(this.atk && this.atk.held > 0) });
    }
  }

  // ---- striking ----
  // Which blow is it to be? On the ground, the next of the weapon's chain; from high enough up, its falling blow; out of a
  // roll, its sliding one (WEAPONS says what each of them is). `fresh`: the button was pressed for it, not only held down.
  startAttack(mv, ml, fresh = true) {
    const w = this.weapon, spent = w && w.def.kind === 'gun' && w.ammo <= 0, base = !w ? WEAPONS.fists : spent ? TOSS : w.def, melee = base.kind === 'melee';
    const up = this.y - Terrain.heightAt(this.x, this.z), high = !this.grounded && up > HIGH, ro = this.rolling;
    this.queued = false; this.bagAim = 0;
    if (!this.grounded && !high && this.vy > 2) { this.queued = fresh; return; }              // pressed as they leave the ground: it will come from above
    if (Input.block && !fresh && !this.wrath) return;                                                          // the hand is on the guard: a button still down strikes nothing
    const due = this.grounded && !ro && fresh && melee && base.chain && this.caughtT > 0;                     // a blow was caught, or parried: this is the answer
    if (Input.block && this.grounded && !ro && !due && !(this.counterT > 0)) { kick(this, mv, ml); return; }
    if (high && !fresh && melee) return;                                                     // nobody dives by leaning on the button
    const way = high ? 'above' : this.grounded && (ro || (this.lowT > 0 && fresh)) ? 'below' : null, set = way === 'above' ? base.air : way === 'below' ? base.slide : null;
    const chain = !set && base.chain, on = chain && this.chainT > 0 && this.chain > 0, k = due ? chain.length - 1 : on ? this.chain % chain.length : 0, M = { ...base, ...(set || (chain && chain[k])) };
    this.chain = chain ? k + 1 : 0; this.chainT = 0;
    this.beat = melee && on && fresh && this.inTime ? Math.min(3, this.beat + 1) : 0; this.inTime = false; M.beat = this.beat;

    // what it costs, and what a well-timed dodge has earned
    const flow = melee && this.flowT > 0, free = this.wrath || this.counterT > 0 || flow, spd = (this.wrath ? 1.3 : 1) * (flow ? 1.2 : 1);
    if (due) { M.time *= 0.84; M.stam *= 0.6; M.word = this.counterT > 0 ? 'RIPOSTE' : 'GUARD COUNTER'; M.counter = GUARD.answer; this.caughtT = 0; this.counterMul = GUARD.riposte; this.guard = null; }
    if (this.counterT > 0) { M.counter = this.counterMul; this.counterT = 0; FX.flare(this.x, this.y + 1.2, this.z, { size: 2.6, grow: 1.6, dur: 0.18, color: hue(ACCENT.gold.hot), opacity: 0.5 }); }
    if (melee) {
      const cost = way === 'below' && Skills.knows('reap') ? 0 : M.stam * (way === 'below' ? this.mods.lowCost : 1);
      if (!free && this.stamina < cost) { this.winded(M); M.beat = this.beat = 0; }
      if (!free) this.stamina = Math.max(0, this.stamina - cost);
      this.stamT = Math.max(this.stamT, M.time / spd + 0.2);
    }
    // whom it is meant for
    const near = way === 'above' ? 4.8 : way === 'below' ? 5 : M.range * this.mods.reach + 2.6;
    const target = this.aim(melee ? near : 24, way === 'below' && !melee ? Math.PI : melee ? (way ? 1.1 : 1.35) : 0.5, mv, ml);
    const T = M.time / spd;
    // `waits`: how long a throw may be held back to aim. A clip that ran dry under a held trigger goes by itself.
    const a = this.atk = { def: M, hand: this.hand, t: 0, dur: T, hit: false, way, variant: M.v ?? (this.combo++ % 2 ? -1 : 1), lunge: 0, target, held: 0, waits: way ? 0 : M.kind === 'toss' ? (fresh ? Infinity : 0.4) : 0, press: melee && base.toss && fresh ? 1e-3 : 0 };
    if (M.kind === 'gun') { a.dur = Math.max(0.12, T * 0.8); this.fireT = T; }
    if (way === 'below') this.slideInto(M, target);
    if (way === 'above') {
      if (ro) this.rolling = null;
      if (melee) { this.plunge = true; this.dive = { t: 0, x: this.x, z: this.z, fell: false }; a.dur = 5; this.vy = Math.max(this.vy, 1.6); this.markDive(mv, ml); }
      else this.hover();
    } else if (melee && !way && (ml > 0.2 || target)) a.lunge = M.lunge;
    if (melee) {
      Audio.play(way === 'above' ? 'whoosh' : M.sound);
      const E = w && w.epic, R = (M.r && M.anim !== 'chop' ? M.r : M.range) * this.mods.reach;
      this.rig.paint = paintOf(this.hand, Math.max(R, 1.2), E); this.rig.squash = way ? 0 : -0.07;
      if (M.beat) { const h = this.handPos(); Audio.play('beat', M.beat); FX.star(h.x, h.y, h.z, 0.45 + 0.12 * M.beat, 'gold', { dur: 0.13, points: 4 }); }
      else if (k > 0) this.teach('beat', 'attack', 'Press as each blow ends: in time, they hit harder');
    }
  }
  // The beat of a chain. One press as the last blow ends is in time; hammering, or leaning on the button, never is.
  keepTime() {
    if (!(Input.press || (Input.attack && Input.device !== 'touch'))) return;          // on glass the finger going down is what counts
    const a = this.atk;
    if (a && a.def.kind === 'melee' && !a.way) {
      if (a.t < 0.05 || G.time - (a.pressAt ?? -9) < 0.09) return;          // the press that began it
      a.pressAt = G.time; a.presses = (a.presses || 0) + 1; this.inTime = a.presses === 1 && a.dur - a.t < TIMED.early;
    } else if (!a && this.chainT > 0 && !this.inTime) this.inTime = !this.hasty && BEAT - this.chainT < TIMED.late;
  }
  // out of breath: the blow comes late and lands weakly, and the rhythm is lost
  winded(M) {
    M.time *= WINDED.slow; M.weak = true; M.lunge = (M.lunge || 0) * 0.5; this.chain = 0; this.stamFlash = 0.35;
    if (this.windT <= 0) { this.windT = 2.5; FX.text(this.x, this.y + 2.4, this.z, 'WINDED', 'dim'); Audio.play('deny'); this.teach('wind', 'roll', 'Out of stamina: step back and breathe'); }
  }

  // A blow whose button is still down after a moment was never meant as a blow: the arm goes on back, and it is a throw.
  // On the ground it is held and aimed for as long as the button is; from the air or a slide it goes at once.
  toThrow(way) {
    const T = this.weapon.def.toss, M = { ...T, ...(way === 'above' ? T.air : way === 'below' ? T.slide : null) }, a = this.atk, spd = this.wrath ? 1.3 : 1;
    if (a.def.kind === 'melee' && !this.wrath && !a.def.counter) this.stamina = Math.min(this.maxStamina, this.stamina + a.def.stam * (a.def.weak ? 0 : 1));      // the blow was not struck: its breath is given back
    M.counter = a.def.counter;
    this.atk = { def: M, hand: this.hand, t: way ? 0 : (M.time / spd) * COCKED * 0.6, dur: M.time / spd, hit: false, way, variant: 1, lunge: 0, target: a.target, held: way ? 0 : 1e-3, waits: way ? 0 : Infinity, press: 0 };
    this.chain = 0; this.chainT = 0; this.rig.squash = 0;
    if (way === 'above') { this.plunge = false; this.dive = null; this.vy = Math.max(this.vy, 0); this.floatLeft = Math.max(this.floatLeft, 0.2); this.hover(); }
    if (way === 'below' && this.rolling) this.rolling.slide = M.anim;
    this.rig.paint = null;
  }
  tickAttack(dt, mv, ml) {
    let a = this.atk;
    if (a.press && !a.landed) {
      if (!Input.attackHeld || !this.weapon || !this.weapon.def.toss) a.press = 0;
      else if ((a.press += dt) > HOLD) { this.toThrow(a.way); a = this.atk; }
    }
    const def = a.def;
    if (a.gather) { this.gathering(a, dt, mv, ml); return; }
    a.t += dt;
    if (def.boot && !a.hit) {
      if (a.t >= a.dur * def.hitAt) {
        const w = this.weapon ? this.weapon.def : WEAPONS.fists;
        if (Input.attackHeld && w.chain && Skills.knows('great')) { this.drawBack(w); return; }
        a.hit = true; bootLands(this);
      }
      return;
    }
    if (a.press && !a.way && !a.hit) a.t = Math.min(a.t, a.dur * (def.hitAt ?? 0.15) - 1e-4);          // drawn back, and not yet decided: let go, and it lands
    if (this.plunge) {               // hanging, then falling: resolved on landing
      const D = this.dive;
      if (D.t < HANG + 0.04) this.markDive(mv, ml);
      if (D.t >= HANG && !D.fell) { D.fell = true; this.vy = Math.min(this.vy, -13); Audio.play(def.sound); }
      return;
    }
    if (a.landed) { if (a.t >= a.dur) this.atk = null; return; }
    if (!a.hit && a.waits > a.held && Input.attackHeld && a.t >= a.dur * COCKED) {
      // a throw is held, arm drawn back, for as long as the button is; the stick turns the aim
      a.t = a.dur * COCKED; a.held += dt;
      this.facing = angDamp(this.facing, this.throwSight(mv, ml).ang, 18, dt);
      return;
    }
    if (!a.hit && a.t >= a.dur * (def.hitAt ?? 0.15)) {
      if (def.kind === 'melee') { if (a.way !== 'below') { a.hit = true; this.blow(def); } }         // a slide strikes all the way along: tickSlide
      else {
        a.hit = true;
        if (def.kind === 'gun') this.shoot(def, a);
        else if (def.kind !== 'none') this.hurl(mv, ml, a);
      }
    }
    if (a.t >= a.dur) {
      this.atk = null;
      if (def.kind !== 'gun' && !(def.fin && def.beat > 0 && Skills.knows('unrest'))) this.fireT = Math.max(this.fireT, (def.rest || 0) * (this.wrath ? 0.4 : 1));
      if (def.fin && !(def.beat > 0 && !def.counter && Skills.knows('unrest'))) this.chain = 0; else { this.chainT = BEAT; this.hasty = (a.presses || 0) > 0 && !this.inTime; }
    }
  }

  // The Great Blow (skills.js): the boot stays on the ground, and the arm goes back instead. The last blow of the weapon's chain, with
  // as much of twice its weight behind it as there was time to gather. A light blow does not stop them any more
  drawBack(base) {
    const F = base.chain[base.chain.length - 1], M = { ...base, ...F, heavy: true, great: true, rest: 0.3 }, cost = Math.max(0, F.stam * GREAT.cost - this.atk.def.stam);
    if (!this.wrath && !(this.flowT > 0)) { this.stamina = Math.max(0, this.stamina - cost); this.stamT = Math.max(this.stamT, 0.6); }
    this.atk = { def: M, hand: this.hand, gather: 1e-3, t: 0, dur: M.time, hit: false, way: null, variant: 1, lunge: 0, target: this.atk.target, held: 0, waits: 0, press: 0 };
    this.rig.squash = -0.06; Audio.play('gather');
  }
  gathering(a, dt, mv, ml) {
    const M = a.def, was = a.gather; a.gather += dt; this.stamT = Math.max(this.stamT, 0.4);
    const s = this.sight(M.range + 3.4, 1.35, mv, ml); this.facing = angDamp(this.facing, s.ang, 9, dt); a.target = s.e;
    a.t = a.dur * (M.hitAt ?? 0.4) * (0.5 + 0.18 * Math.min(1, a.gather / GREAT.gather));
    const h = this.handPos(this.facing + 0.4);
    if (a.gather < GREAT.gather) { if (Math.random() < dt * 40) { const q = rand(0, TAU); FX.spawn(h.x + Math.cos(q) * 1.1, h.y + rand(-0.6, 1.1), h.z + Math.sin(q) * 1.1, -Math.cos(q) * 4, 0.4, -Math.sin(q) * 4, 0.24, rand(0.06, 0.13), 1, 0, this.y, ACCENT.gold.hot, ACCENT.gold.core); } }
    else if (was < GREAT.gather) { FX.star(h.x, h.y + 0.9, h.z, 1.3, 'white', { points: 4, dur: 0.22, grow: 1.6 }); FX.star(h.x, h.y + 0.9, h.z, 0.9, 'gold', { points: 8, dur: 0.2 }); FX.ring(this.x, this.z, 0.4, 1.7, 0.22, { y: this.y, color: hue(ACCENT.gold.core) }); Audio.play('brim'); rumble(0.4, 0.8, 90); }
    if ((Input.attackHeld && a.gather < GREAT.most) || a.gather < GREAT.least) return;
    const k = Math.min(1, a.gather / GREAT.gather), full = k >= 1;           // let go
    M.mul = (M.mul || 1) * lerp(0.9, GREAT.mul, k * k); M.fit = lerp(0.8, GREAT.foot, k); M.kb *= 1 + 0.5 * k; M.stun = (M.stun || 0) + 0.3 * k; if (M.r) M.r *= 1 + 0.15 * k; else M.range *= 1 + 0.12 * k; M.name = 'GREAT BLOW'; M.full = full;
    a.gather = 0; a.t = a.dur * (M.hitAt ?? 0.4) * 0.72; a.lunge = (M.lunge || 3) * (1 + 0.7 * k);
    this.rig.paint = paintOf(this.hand, Math.max(M.r || M.range, 1.2), this.weapon && this.weapon.epic); this.rig.squash = 0.1; Audio.play(M.sound); Audio.play('heavySwing');
  }

  dmgMul(kind) { return (kind === 'melee' ? this.mods.melee * (this.exo ? EXO.blow : 1) : this.mods.ranged) * this.mods.power * (this.wrath ? 2 : 1) * (this.surge.fury > 0 ? 1.5 : 1); }
  // what a blow or shot of this make is worth, wherever it comes from
  worth(M, way, kind = 'melee') {
    return M.dmg * (M.mul ?? 1) * this.dmgMul(kind) * (M.weak ? WINDED.weak : 1) * (M.counter || 1) * (1 + TIMED.more * (M.beat || 0)) * (way === 'above' ? this.mods.high : way === 'below' ? this.mods.low : M.fin ? this.mods.fin : 1);
  }

  // How much it takes of a foe's footing (footing.js). What the armory sells does not count here: only the weapon, and how it is used
  jar(M, way) {
    return M.dmg * (M.mul ?? 1) * (M.fin || way ? 0.75 : 0.5) * (M.fist ? 1.25 : 1) * (M.weak ? 0.4 : 1) * (M.counter ? 1 + (M.counter - 1) * 0.8 : 1) * (1 + TIMED.foot * (M.beat || 0)) * (this.wrath ? 1.5 : 1) * (this.exo ? 1.3 : 1) * (M.fit || 1) * steadier(this);
  }

  // One blow of the hand lands. M: the weapon, with whatever this blow changes laid over it.
  // o: { way, skip (whom a slide has struck already), k (a share of the weight), x, z, ang (struck from elsewhere: an echo), ghost }
  blow(M, o = {}) {
    const way = o.way, bare = !!M.fist, w = this.weapon, E = w && w.epic, f = o.ang ?? this.facing, c = Math.cos(f), s = Math.sin(f), x = o.x ?? this.x, z = o.z ?? this.z, y = this.y;
    const reach = this.mods.reach, big = !!(M.fin || way), base = this.worth(M, way) * (bare ? this.mods.fist * (this.exo ? EXO.fist : 1) : 1) * (o.k ?? 1);
    const T = this.striking, cut = o.ghost ? null : { type: T, dir: this.atk ? this.atk.variant : 1, up: M.upright || M.anim === 'xUpper', way, fin: M.fin, stab: M.anim === 'stab' || M.anim === 'xThrust', pal: E ? E.pal : T === 'fists' ? null : HANDS[T] && HANDS[T].pal };
    const H = { cut, kb: M.kb * (bare ? this.mods.fist * (this.exo ? EXO.fist : 1) : 1), y, src: way === 'above' ? 'plunge' : way === 'below' ? 'slide' : 'melee', way, heavy: M.heavy || M.fin, stun: M.stun ?? (M.heavy ? 0.35 : 0), foot: this.jar(M, way) * (o.k ?? 1), skip: o.skip, mod: E ? E.mod : null, behind: Skills.knows('behind') ? 2 : 1 };
    const cx = x + c * (M.ahead || 0), cz = z + s * (M.ahead || 0), R = (M.r || 0) * reach, range = M.range * reach;
    let stabbed = false; const blind = Skills.knows('behind');
    const worth = (e) => {
      if ((!M.backstab && !blind) || e.facing === undefined || way === 'above' || Math.abs(angDiff(e.facing, f)) >= 1.0) return base;
      stabbed = true; if (!M.backstab) return base * 1.5;
      return base * (blind ? 1.2 : 1) * (M.mul > 1 ? 1 + (M.backstab - 1) * 0.5 : M.backstab);      // the great blows gain less by it
    };
    const hits = M.one ? hitOne(cx, cz, R, base, { fromX: x, fromZ: z, ...H }) : M.r ? hitEnemiesInCircle(cx, cz, R, worth, { fromX: x, fromZ: z, ...H }) : hitEnemiesInArc(x, z, f, range, M.arc, worth, H);
    if (!o.ghost && M.fin && !M.counter && M.beat > 0) {          // the end of a chain that was kept in time
      if (Skills.knows('wave')) Waves.send(this, base * 0.6, E ? E.pal : null);
      if (M.beat >= Math.min(3, M.chain.length - 1) && Skills.knows('flow')) { this.flowT = 6; FX.text(x, y + 3.6, z, 'FLOW', 'word gold'); FX.ring(x, z, 0.4, 2.6, 0.3, { y, color: hue(ACCENT.gold.core) }); Audio.play('perfect'); }
    }
    if (way === 'above' && !o.ghost && Skills.knows('star')) { const near = new Set(hits); for (const e of hits) if (e.proxy) near.add(e.proxy); hitEnemiesInCircle(cx, cz, 4.4, 7, { fromX: x, fromZ: z, y, kb: 5, src: 'quake', foot: 26 * steadier(this), skip: near }); FX.ring(cx, cz, 0.5, 4.4, 0.32, { y }); FX.dust(cx, cz, 9, y + 0.1, 5); FX.shake(0.3); }
    if (way !== 'below') this.showBlow(M, { x, z, f, c, s, cx, cz, R, range, way, tint: E ? E.acc.core : undefined, ghost: o.ghost });
    if (o.ghost) { if (hits.length) Audio.play('hit'); return hits; }
    if (hits.length) {
      Audio.play(M.hit || 'hit');
      const P = HANDS[T];
      FX.impact(P.stop * (big ? 1.35 : 1)); FX.kick(f, P.kick * (big ? 1.6 : 1)); this.rig.squash = 0.06;
      if (stabbed) FX.text(x, y + 2.4, z, 'BACKSTAB', 'word');
      if (M.counter) { const best = M.counter >= GUARD.riposte; FX.text(x, y + 3, z, M.word || 'COUNTER', best ? 'word gold' : 'word'); Crowd.cheer(best ? 0.2 : 0.1); if (best) { G.slowmo = Math.max(G.slowmo, 0.12); punch(0.035); } this.addUlt(best ? 5 : 2); if (G.round) G.round.perf.counters = (G.round.perf.counters || 0) + 1;
        Skills.gain(LESSON.answer); if (Skills.knows('corner') && this.hp < this.maxHp / 3) this.heal(7); }
      if (M.great) { FX.text(x, y + 3, z, 'GREAT BLOW', M.full ? 'word gold' : 'word'); if (M.full) { punch(0.05); G.slowmo = Math.max(G.slowmo, 0.12); Crowd.cheer(0.25); } }
      if ((M.counter || M.fin) && Skills.knows('veins')) for (const e of hits) { const q = e.proxy || e; if (q.alive && !q.def.nobody) { q.bleedT = 5; q.bleedDps = Math.max(q.bleedDps || 0, base * 0.11); q.bleedAt = e; } }
      if (Skills.knows('sunder') && hits.some((e) => e.reelT > 0)) this.stamina = Math.min(this.maxStamina, this.stamina + 12);
      if (big) rumble(0.5, 0.7, 110);
    }
    if (E && (way !== 'below' || hits.length)) Epic.struck(this, E, hits, { dmg: base, ang: f, big, down: M.fin || way === 'above', x: cx, z: cz, again: way === 'below' ? null : (k) => this.alive && this.blow(M, { way, k, x, z, ang: f, ghost: true }) });
    if (hits.length && !(o.skip && o.skip.worn)) { if (o.skip) o.skip.worn = true; this.wear(1); }        // a slide wears the blade once, however many it passes
    return hits;
  }
  // the look of it
  showBlow(M, b) {
    const y = this.y, dir = this.atk ? this.atk.variant : 1, E = this.weapon && this.weapon.epic, pal = E ? E.pal : null, down = b.way === 'above' || M.upright;
    if (b.ghost) {                    // nobody swings an echo: only its paint is there
      FX.slash(b.x + b.c * 0.3, y + (down ? 0.25 : 1.05), b.z + b.s * 0.3, b.f, b.range || b.R, down ? 2.6 : M.arc || 2, { dir, upright: down, pal: pal || 'steel', rag: 0.8, dur: 0.26 });
      if (down) FX.ring(b.cx, b.cz, 0.3, b.R || 1.6, 0.26, { y, color: b.tint });
      return;
    }
    swing(this.striking, M, { ...b, y, dir, pal });
    if (b.way === 'above' || (M.r && M.upright)) { Audio.play('heavyHit'); this.rig.squash = -0.2; }
  }

  // ---- from above ----
  // Where a falling blow is to come down: beside whoever it is meant for, or a little way on. Never into the void or the lava.
  markDive(mv, ml) {
    const D = this.dive, e = this.atk.target, R = this.atk.def;
    let ang = this.facing, d = ml > 0.2 ? 2 : 1;
    if (e && e.alive && !e.untargetable) { ang = Math.atan2(e.z - this.z, e.x - this.x); d = Math.max(0, Math.hypot(e.x - this.x, e.z - this.z) - (R.one ? 0.2 : R.r ? e.r + 0.5 : e.r + 1.1)); this.facing = ang; }
    d = Math.min(d, 5);
    for (; d > 0; d -= 0.5) {
      const x = this.x + Math.cos(ang) * d, z = this.z + Math.sin(ang) * d, gy = Terrain.heightAt(x, z);
      if (beyond(x, z, this.r + 0.15) <= 0 && gy > this.y - 4 && gy < this.y + 0.2 && Terrain.dangerAt(x, z, gy) !== 'lava') break;
    }
    d = Math.max(0, d);
    D.x = this.x + Math.cos(ang) * d; D.z = this.z + Math.sin(ang) * d;
  }
  landDive() {
    const a = this.atk;
    this.plunge = false; this.dive = null;
    if (!a) return;
    Object.assign(a, { hit: true, landed: true, t: 0, dur: a.def.heavy ? 0.34 : 0.24 });
    this.iT = Math.max(this.iT, 0.12); this.fireT = 0; this.vy = 0;
    this.rig.anim.snap = true;                  // the blade is down in the same instant
    this.blow(a.def, { way: 'above' });
  }
  // ---- the Spiked Boots ----
  wearBoots(quiet) {
    this.boots = { left: BOOTS.stomps, max: BOOTS.stomps }; this.rig.setBoots(true); this.ownLight();
    if (!quiet) G.game.tell('Spiked Boots', 'Jump on them: landing hurts whoever is beneath you');
  }
  // Down on both feet, fell: how fast. Whoever stands right under it takes the most; those close by take some, and are thrown back.
  // Only a landing that hurts somebody blunts the points
  stomp(fell) {
    const B = BOOTS, x = this.x, z = this.z, y = this.y, k = clamp(fell / PLAYER.jumpVel, 0.8, 1.7), r = B.r * (this.exo ? 1.2 : 1), up = new Set(G.enemies.filter((e) => e.def.aloft)), top = [];
    for (const e of G.enemies) if (e.alive && e.untargetable && e.def.unearth && Math.hypot(e.x - x, e.z - z) < r + 0.4) e.def.unearth(e);          // even what swims under the sand
    const base = B.dmg * k * this.dmgMul('melee') * this.mods.high, near = (e) => Math.hypot(e.x - x, e.z - z) - e.r < B.near;
    const hits = hitEnemiesInCircle(x, z, r, (e) => { if (near(e)) { top.push(e); return base * B.top; } return base; }, { fromX: x, fromZ: z, y, kb: B.kb * k, stun: B.stun, src: 'stomp', heavy: true, skip: up });
    FX.ring(x, z, 0.3, r, 0.24, { y, color: hue(ACCENT.steel.core) }); FX.sparks(x, y + 0.1, z, hits.length ? 12 : 5, 0, 0, 5);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.3; Scars.add(PRINT, x + Math.cos(a) * 0.5, z + Math.sin(a) * 0.5, -a, 0.12, 0.05, 1); }
    if (!hits.length) { Audio.play('spike'); return; }
    Audio.play('stomp'); this.iT = Math.max(this.iT, 0.3); this.rig.squash = -0.34;
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; FX.cut(x + Math.cos(a) * 0.7, y + 0.2, z + Math.sin(a) * 0.7, Math.cos(a), 0.55, Math.sin(a), r * 0.62, 'steel', { wide: 0.1, dur: 0.16 }); }
    FX.star(x, y + 0.35, z, top.length ? 1.9 : 1.2, 'steel', { dur: 0.12, points: 11 }); FX.light(x, y + 0.6, z, { color: ACCENT.steel.core, r: 6, power: 2.4, dur: 0.24 }); FX.dust(x, z, 7, y + 0.1, 4);
    FX.impact(top.length ? 0.075 : 0.05); FX.shake(top.length ? 0.34 : 0.22); rumble(0.8, 0.5, 120); Crowd.cheer(top.length ? 0.3 : 0.12); this.addUlt(2 + 2 * top.length);
    if (top.length) FX.text(x, y + 3.9, z, hits.length > 2 ? `STOMP ×${hits.length}` : 'STOMP', 'word');
    if (--this.boots.left <= 0) { this.boots = null; this.rig.setBoots(false); FX.text(x, y + 2.5, z, 'SPIKES BLUNT', 'dim'); Audio.play('break'); Shards.throw('metal', x, y + 0.2, z, 9, { speed: 5 }); }
  }
  // a shot loosed in the air holds the gladiator up a moment, for a while
  hover() { if (this.floatLeft > 0) { this.floatT = 0.2; this.floatLeft -= 0.2; if (this.vy < 0) this.vy *= 0.25; } }

  // ---- from below ----
  slideInto(M, target) {
    let ro = this.rolling;
    if (ro && ro.slide) { ro.slide = M.anim; return; }               // a gun fired again on the way
    let ang = ro ? Math.atan2(ro.dz, ro.dx) : Math.atan2(this.lowZ, this.lowX);
    if (M.kind === 'melee' && target) ang += clamp(angDiff(ang, Math.atan2(target.z - this.z, target.x - this.x)), -0.6, 0.6);
    ro = this.rolling = { t: 0, dur: SLIDE, dx: Math.cos(ang), dz: Math.sin(ang), slide: M.anim, struck: new Set(), swept: 0 };
    this.lowT = 0; this.iT = Math.max(this.iT, 0.16);
    if (M.kind === 'melee') { this.facing = ang; this.atk.dur = SLIDE; }
    FX.dust(this.x, this.z, 5, this.y + 0.1, 3); kickUp(this.x, this.z, this.y, ang + Math.PI, 4, 5, 0.24); Audio.play('slide'); ro.mx = this.x; ro.mz = this.z;
  }
  // a blow carried along the ground strikes everyone it passes, once
  tickSlide(dt) {
    const ro = this.rolling, a = this.atk, M = a && a.def;
    if (!a || M.kind !== 'melee' || a.way !== 'below') return;
    if (M.spin) this.facing += dt * 17;
    const k = ro.t / ro.dur;
    if (k < 0.08 || k > 0.86) return;
    if (k >= ro.swept) {              // the stroke itself: one low cut, or a turning one
      ro.swept += M.spin ? 0.2 : 0.55;
      if (M.fist) { FX.dust(this.x + ro.dx * 0.8, this.z + ro.dz * 0.8, 6, this.y + 0.1, 3); FX.gust(this.x + ro.dx * 0.9, this.y + 0.4, this.z + ro.dz * 0.9, ro.dx, 0, ro.dz, 0.6, 'gust', { vx: ro.dx * 9, vz: ro.dz * 9 }); }
    }
    a.hit = true;
    const f = this.facing; this.facing = Math.atan2(ro.dz, ro.dx);
    for (const e of this.blow(M, { way: 'below', skip: ro.struck })) { ro.struck.add(e); if (e.proxy) ro.struck.add(e.proxy); if (Skills.knows('reap')) { shake(e.proxy || e, (e.proxy || e).footMax * 0.5); this.stamina = Math.min(this.maxStamina, this.stamina + 12); } }
    this.facing = f;
  }

  // ---- turning bolts back ----
  // A dagger or sword swung just as a bolt arrives sends it back at whoever fired it. The blow has to be timed: the
  // chance lasts a fraction of a second from the press, and only a blade that was at rest gets one, so neither
  // hammering the button nor leaning on it will do.
  poise(dt) {
    this.restT += dt; this.earlyT -= dt; this.saidT -= dt;
    this.guardT -= dt; this.heavyT -= dt;
    if (this.parryT > 0 && (this.parryT -= dt) <= 0) this.earlyT = 0.25;
    if (this.guardT <= 0) this.warded = false;
    if (!Input.press || Input.block) return;
    const w = this.weapon; this.warded = false;
    this.guardT = this.restT > STILL ? (w ? w.def : WEAPONS.fists).turn || 0 : 0;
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
    const x = this.x + c, y = p.y, z = this.z + s, sharp = this.restT < 0.08;          // struck at the very moment (not only a little early)
    returnShot(p, p.dmg * 2.2 * this.dmgMul('melee'));
    this.parryT = Math.max(this.parryT, 0.24); this.earlyT = 0; this.restT = 9;       // the rest of a volley goes the same way, and the next blow may be timed afresh
    // the blade is there to meet it: the swing under way leaps to its mark, or one is made for show
    if (this.guard) this.jolt = 1;
    else { if (!this.atk || this.atk.hit) this.atk = { def, t: 0, dur: def.time, hit: true, way: null, variant: this.combo++ % 2 ? -1 : 1, lunge: 0, target: null, held: 0, waits: 0 };
      this.atk.t = Math.max(this.atk.t, this.atk.dur * def.hitAt * 0.95); }
    const back = Math.atan2(p.vz, p.vx);
    FX.spray(x, y, z, 1.6, pal.id, { n: 15, dur: 0.18 }); FX.cut(x, y, z, -s, 0.6, c, 2.2, 'steel', { wide: 0.1, dur: 0.18 });
    FX.star(x, y, z, 1.25, 'white', { dur: 0.1, points: 11 }); FX.star(x, y, z, 0.8, pal.id, { dur: 0.16, points: 7 });
    FX.sparks(x, y, z, 12, Math.cos(back), Math.sin(back), pal.ramp);
    FX.flare(x, y, z, { size: 2.6, grow: 1.8, dur: 0.2, color: pal.acc.core, opacity: 0.6 });
    FX.light(x, y + 0.3, z, { color: pal.acc.core, r: 6, power: 2.2, dur: 0.22 });
    FX.ring(x, z, 0.3, 1.9, 0.26, { y: this.y });
    if (this.saidT <= 0) FX.text(this.x, this.y + 3, this.z, 'DEFLECTED', 'word');       // once for a volley
    this.saidT = 0.5;
    FX.hitstop(0.07); FX.shake(0.3); G.slowmo = Math.max(G.slowmo, 0.16); rumble(0.5, 1, 90);
    Audio.play(sharp ? 'reflect' : 'deflect'); Crowd.cheer(0.22); this.addUlt(7);
    if (G.round) G.round.perf.deflects++;
    if (G.run) G.run.stats.deflects++;
    this.wear(1);
  }

  // ---- turning blows aside ----
  // The same, against a blow of the hand, a claw or a bite: a weapon at rest that is swung just as it lands. What comes down from
  // overhead, or with a whole body behind it, is turned by nothing (the light that warns of it is red).
  turns(o) {
    const e = o.attacker;
    if (!(this.guardT > 0) || o.src !== 'melee' || !e || e.x === undefined || o.pierce || this.mount || this.rolling || this.plunge || this.exec || this.caught) return false;
    if ((o.crush ?? crushes(e.atk)) && !(this.warded && Skills.knows('red'))) return false;
    return G.settings.aimAssist || Math.abs(angDiff(this.facing, Math.atan2(e.z - this.z, e.x - this.x))) < 1.5;
  }
  turnBlow(o) {
    const e = o.attacker, w = this.weapon, def = w ? w.def : WEAPONS.fists, f = this.facing = Math.atan2(e.z - this.z, e.x - this.x), c = Math.cos(f), s = Math.sin(f);
    const far = Math.min(1.25, Math.max(0.7, (Math.hypot(e.x - this.x, e.z - this.z) - e.r) * 0.6)), x = this.x + c * far, y = this.y + 1.3, z = this.z + s * far;
    e.turned = { x: c, z: s };                            // it is thrown open in its own time (Enemy.thrownOpen): it may be in the middle of the very blow
    this.guardT = Math.max(this.guardT, 0.1); this.restT = 9; this.iT = Math.max(this.iT, 0.34);          // two at once are both turned, and the next may be timed afresh
    if (this.guard) { this.jolt = 1.3; this.caughtT = COUNTER.for; this.guard.foe = e; }
    else { if (!this.atk || this.atk.hit) this.atk = { def, t: 0, dur: def.time, hit: true, way: null, variant: this.combo++ % 2 ? -1 : 1, lunge: 0, target: null, held: 0, waits: 0 };
    this.atk.t = Math.max(this.atk.t, this.atk.dur * (def.hitAt ?? 0.35) * 0.95); this.atk.press = 0; }
    this.counterT = COUNTER.for; this.counterMul = COUNTER.mul; this.stamina = Math.min(this.maxStamina, this.stamina + COUNTER.breath);
    this.kx -= c * 2.4; this.kz -= s * 2.4; this.rig.squash = -0.1;
    FX.spray(x, y, z, 1.9, 'gold', { n: 17, dur: 0.2 }); FX.cut(x, y, z, -s, 0.7, c, 2.6, 'steel', { wide: 0.1, dur: 0.2 }); FX.star(x, y, z, 1.5, 'white', { dur: 0.11, points: 11 }); FX.star(x, y, z, 1, 'gold', { dur: 0.2, points: 7 });
    FX.sparks(x, y, z, 18, c, s); FX.flare(x, y, z, { size: 3, grow: 1.9, dur: 0.22, color: hue(ACCENT.gold.core), opacity: 0.6 }); FX.light(x, y + 0.3, z, { color: ACCENT.gold.core, r: 7, power: 2.6, dur: 0.25 }); FX.ring(x, z, 0.3, 2.2, 0.26, { y: this.y });
    FX.text(this.x, this.y + 3, this.z, 'PARRIED', 'word gold');
    FX.hitstop(0.1); FX.shake(0.35); FX.kick(f, 0.2); punch(0.07); G.slowmo = Math.max(G.slowmo, 0.24); rumble(0.6, 1, 110);
    Audio.play('parry'); Crowd.cheer(0.3); this.addUlt(8); this.teach('counter', 'attack', 'Strike now: a counter hits far harder');
    if (G.round) { G.round.perf.deflects++; G.round.perf.parries = (G.round.perf.parries || 0) + 1; } if (G.run) G.run.stats.deflects++;
    this.wear(1); Skills.gain(LESSON.parry);
    if (this.rally > 0 && Skills.knows('thirst')) { const n = this.rally; this.rally = 0; this.heal(n); FX.burst(this.x, this.y + 1.2, this.z, { n: 9, speed: 3, up: 3, size: 0.13, life: 0.5, ramp: RAMP.vita }); }
    if (Skills.knows('ring')) {
      FX.ring(this.x, this.z, 0.6, 4.6, 0.34, { y: this.y + 0.6, color: hue(ACCENT.gold.core) });
      for (const q of G.enemies) { const dx = q.x - this.x, dz = q.z - this.z, l = Math.hypot(dx, dz) || 1; if (q === e || !q.alive || q.untargetable || q.proxy || q.tamed || l - q.r > 4.4 || Math.abs(q.y - this.y) > 2.4) continue; const k = 8 / Math.max(1, q.mass * 0.4); if (!q.boss) { q.kx += (dx / l) * k; q.kz += (dz / l) * k; } q.bend(dx / l, dz / l, 5); if (q.atk && !q.atk.struck && !q.def.poise && !q.boss) q.endAttack(0.7); shake(q, Math.max(20, q.footMax * 0.4)); }
    }
  }

  wear(n) {
    const w = this.weapon;
    if (!w || !w.maxDur || this.wrath) return;
    if (this.mods.durSave > 0 && Math.random() < this.mods.durSave) return;
    w.dur -= n;
    if (w.dur <= 0) {
      FX.text(this.x, this.y + 2.3, this.z, w.name.toUpperCase() + ' BROKE', 'dim');
      FX.debris(this.x + Math.cos(this.facing), this.y + 1.1, this.z + Math.sin(this.facing), 9, [0.5, 1]);
      Audio.play('break');
      this.weapon = null; this.setHeld();
    }
  }

  handPos(ang = this.facing) { return { x: this.x + Math.cos(ang) * 0.7, y: this.y + 1.25, z: this.z + Math.sin(ang) * 0.7 }; }

  // A shot, as spawnProjectile takes it. From the air it goes down at its mark, or into the ground a little way ahead.
  gunShot(def, ang, e = null, way = null) {
    const h = this.handPos(ang), E = this.weapon && this.weapon.epic, o = { kind: def.proj, x: h.x, y: h.y, z: h.z, ang, speed: def.speed, owner: 'player', dmg: this.worth(def, way, 'ranged'), pierce: def.pierce || 0, kb: def.kb ?? 2, stun: def.stun || 0, src: 'shot', way, epic: E, splash: def.splash || 0 };
    if (way === 'above') {
      const d = e ? Math.max(0.6, Math.hypot(e.x - h.x, e.z - h.z)) : 6, ty = e ? e.y + (e.height || 2) * 0.5 : Terrain.heightAt(this.x, this.z) + 0.2, k = Math.hypot(d, h.y - ty);
      o.vy = ((ty - h.y) / k) * def.speed; o.speed = (d / k) * def.speed;                  // as fast as ever, whichever way it points
    } else if (way === 'below') o.y -= 0.55;
    else if (e && (e.def.aloft || e.y > this.y + 1.2)) {      // at what hangs in the air, or stands far above
      const d = Math.max(0.6, Math.hypot(e.x - h.x, e.z - h.z)), up = e.y + (e.height || 2) * 0.5 - h.y, k = Math.hypot(d, up);
      o.vy = (up / k) * def.speed; o.speed = (d / k) * def.speed;
    }
    return o;
  }
  shoot(def, a) {
    const w = this.weapon;
    if (!w) return;
    const way = a.way, ang = this.facing + rand(-0.015, 0.015);
    w.ammo--; this.shotT = 0;
    const e = a.target && a.target.alive ? a.target : null, o = this.gunShot(def, ang, e, way);
    a.pitch = this.rig.anim.pitch = o.vy ? Math.atan2(-o.vy, o.speed) : 0;
    spawnProjectile(o);
    muzzleFlash(o.x, o.y, o.z, this.facing, o.epic ? tinted(shotLook(def.proj, 'player'), o.epic) : shotLook(def.proj, 'player'), def.proj === 'bolt' ? 7 : 4);
    Audio.play(def.sound); FX.kick(this.facing + Math.PI, def.proj === 'bolt' ? 0.2 : 0.05);
    if (def.proj === 'bolt' && !way && this.grounded) { kickUp(this.x - Math.cos(ang) * 0.4, this.z - Math.sin(ang) * 0.4, this.y, ang + Math.PI, 3, 3.2, 0.16); this.rig.squash = -0.08; }
    if (def.proj === 'bolt') {
      FX.shake(0.18); rumble(0.5, 0.3, 80);
      if (way === 'above') { if (this.floatLeft > 0) { this.floatLeft -= 0.2; this.vy = Math.max(this.vy, def.kick); } }
      else if (!way) { this.kx -= Math.cos(this.facing) * 2.5; this.kz -= Math.sin(this.facing) * 2.5; }
    }
    if (w.ammo <= 0) FX.text(this.x, this.y + 2.3, this.z, 'EMPTY', 'dim');
  }

  // A spear, or a gun with nothing left in it, thrown from the shoulder.
  throwSight(mv, ml) { return this.weapon && this.weapon.def.kind === 'gun' ? this.sight(20, 0.6, mv, ml) : this.sight(24, 0.5, mv, ml); }
  throwShot(ang, target, M = this.weapon.def.toss, way = null) {
    const w = this.weapon, h = this.handPos(ang), gun = w.def.kind === 'gun', E = w.epic;
    if (gun) return { kind: 'thrown', x: h.x, y: h.y, z: h.z, ang, speed: 24, vy: way === 'above' ? -6 : 1.5, grav: 9, owner: 'player', dmg: 24 * this.worth({ ...M, dmg: 1 }, way, 'ranged'), kb: 7, stun: 0.7, weapon: w, src: 'thrown', way, life: 2 };
    const o = { kind: 'spear', x: h.x, y: h.y + (way === 'below' ? -0.5 : 0.3), z: h.z, ang, speed: M.speed, vy: way === 'below' ? 0.4 : 0.6, grav: way ? 3 : 7, owner: 'player', dmg: this.worth(M, way, 'ranged'), pierce: M.pierce, kb: M.kb, stun: M.stun, weapon: w, spin: M.spin || 0, backstab: w.def.backstab ? 1.6 : 0, src: 'spear', way, epic: E, life: 3 };
    if (way === 'above') {           // straight down their throat, or into the ground ahead
      const d = target ? Math.max(0.5, Math.hypot(target.x - h.x, target.z - h.z)) : 5, ty = target ? target.y + (target.height || 2) * 0.45 : Terrain.heightAt(this.x, this.z), k = Math.hypot(d, o.y - ty);
      o.vy = ((ty - o.y) / k) * M.speed; o.speed = (d / k) * M.speed;
    } else if (target) o.vy = ((target.y + (target.height || 2) * 0.5) - h.y) / Math.max(0.15, Math.hypot(target.x - h.x, target.z - h.z) / M.speed) + (way ? 0.4 : 1.2);
    return o;
  }
  hurl(mv, ml, a) {
    const w = this.weapon, M = a.def;
    if (!w) return;
    const s = a.way ? { e: a.target && a.target.alive ? a.target : null, ang: this.facing } : this.throwSight(mv, ml), free = this.wrath || M.counter;
    if (!free) { if (this.stamina < M.stam) M.weak = true; this.stamina = Math.max(0, this.stamina - M.stam); this.stamT = Math.max(this.stamT, 0.45); }
    this.facing = s.ang;
    const o = this.throwShot(s.ang, s.e, M, a.way);
    a.pitch = this.rig.anim.pitch = a.way === 'above' ? Math.atan2(-o.vy, o.speed) : 0;
    spawnProjectile(o);
    const c = Math.cos(s.ang), n = Math.sin(s.ang);
    if (w.def.kind !== 'gun') { for (let i = 0; i < 3; i++) FX.gust(o.x + c * (0.2 + i * 0.75), o.y + (o.vy / o.speed) * i * 0.75, o.z + n * (0.2 + i * 0.75), c, 0, n, 0.85 - i * 0.2, w.epic ? w.epic.pal : 'gust', { dur: 0.22, delay: i * 0.02, vx: c * 2, vz: n * 2 }); FX.kick(s.ang, 0.15); if (this.grounded) { kickUp(this.x, this.z, this.y, s.ang + Math.PI, 4, 3.6, 0.18); Scars.add(TROUGH, this.x + c * 0.3, this.z + n * 0.3, s.ang, 0.6, 0.2, 0.6); } }
    this.rig.squash = 0.12;
    if (w.def.kind === 'gun') FX.text(this.x, this.y + 2.3, this.z, 'THROWN', 'dim');
    Audio.play('throw');
    w.mine = true;                       // theirs, wherever it lies: it is fetched for them when the round is over
    this.weapon = null; this.setHeld();
  }
  // an epic weapon comes to hand: say what it is, and what it does
  drawEpic(w) {
    const A = w.epic.acc;
    FX.ring(this.x, this.z, 0.3, 3.2, 0.4, { y: this.y, color: A.core }); FX.flare(this.x, this.y + 1.4, this.z, { size: 3, grow: 1.6, dur: 0.3, color: A.core, opacity: 0.6 });
    FX.light(this.x, this.y + 1.5, this.z, { color: A.core, r: 6, power: 2, dur: 0.4 }); Audio.play('epic'); Crowd.cheer(0.5);
    if (G.run && !G.run.epics.includes(w.epic.id)) G.run.epics.push(w.epic.id);
    G.game.epicTaken(w);
  }
  // a spear that flies back of its own accord (Homeward) is in the hand again
  catchBack(w) {
    if (this.weapon || !this.alive) return false;
    this.weapon = w; this.setHeld(); this.shotT = 9;
    const h = this.handPos();
    FX.star(h.x, h.y, h.z, 0.8, w.epic ? w.epic.pal : 'white', { dur: 0.1 }); Audio.play('pickup');
    return true;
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
    if (!this.atk && !this.mount) this.atk = { def: { ...WEAPONS.spear.toss, kind: 'none' }, t: 0.18, dur: 0.4, hit: true, variant: 1, lunge: 0, held: 0, waits: 0 };
    if (b.count <= 0) { this.bag = null; FX.text(this.x, this.y + 2.3, this.z, 'BAG EMPTY', 'dim'); }
  }

  // ---------------------------------------------------------------- pickups / mounting
  interact() {
    this.prompt = null;
    const at = Terrain.deep && Terrain.deep.offer(this);          // a fire, a casket, a lever (descent.js)
    if (at) { this.prompt = { act: 'pickup', key: glyph('pickup'), text: at.text, short: at.short }; if (Input.pickup) at.fn(); return; }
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
    if (!p) {                             // a blade still standing in someone who is still standing
      const s = Stuck.near(this, 1.7);
      if (!s) return;
      this.prompt = { act: 'pickup', key: glyph('pickup'), text: 'Pull out ' + (s.weapon.epic ? '' : 'the ') + s.weapon.name, short: 'Pull it out' };
      if (Input.pickup) this.pullOut(s);
      return;
    }
    if (p.kind === 'weapon') {
      const w = p.data.weapon;
      if (p.data.trophy) this.prompt = { act: 'pickup', key: glyph('pickup'), text: 'Claim ' + (w.epic ? '' : 'the ') + w.name, short: 'Claim' };
      else this.prompt = { act: 'pickup', key: glyph('pickup'), text: (this.weapon ? 'Swap for ' : 'Take ') + w.name + (w.maxDur ? ` ${w.dur}/${w.maxDur}` : w.maxAmmo ? ` ${w.ammo}/${w.maxAmmo}` : '') };
    } else this.prompt = { act: 'pickup', key: glyph('pickup'), text: 'Swap for ' + bagLabel(p.data) };
    if (Input.pickup) { this.take(p); p.dead = true; }
  }

  // torn out of whoever it stands in: it costs them blood, and it is in the hand again
  pullOut(s) {
    const e = s.e, w = s.weapon, ang = Math.atan2(e.z - this.z, e.x - this.x), m = s.mesh.position;
    Stuck.take(s);
    this.facing = ang; this.atk = null;
    if (this.weapon) { this.weapon.mine = false; Pickups.spawn('weapon', this.x, this.z, { weapon: this.weapon }, { from: { x: this.x, y: this.y + 1, z: this.z } }); }
    this.weapon = w; this.setHeld(); this.shotT = 9; this.fireT = 0.12;
    FX.cut(m.x, m.y, m.z, -Math.cos(ang), 0.5, -Math.sin(ang), 1.8, w.epic ? w.epic.pal : 'white', { wide: 0.1, dur: 0.2 }); FX.spray(m.x, m.y, m.z, 1.2, 'white', { n: 11, dur: 0.16 });
    FX.text(this.x, this.y + 2.4, this.z, 'TORN OUT', 'word'); FX.impact(1); FX.kick(ang + Math.PI, 0.2); rumble(0.4, 0.7, 90); Audio.play('pickup'); Audio.play('hit'); Crowd.cheer(0.15);
    e.hurt(w.def.toss.dmg * 0.6 * this.dmgMul('melee'), { fromX: this.x, fromZ: this.z, kb: 5, stun: 0.6, src: 'melee', cut: { type: this.hand, dir: 1, stab: true, pal: w.epic ? w.epic.pal : null } });
  }

  // the round is over, and their hand is empty because they threw what was in it: they have it back
  recover() {
    if (this.weapon) return;
    const s = Stuck.list.find((q) => q.weapon.mine), k = !s && G.pickups.find((q) => q.kind === 'weapon' && !q.dead && q.data.weapon.mine), f = !s && !k && flying();
    if (s) Stuck.take(s);
    if (k) k.dead = true;
    if (s || k || f) { this.weapon = s ? s.weapon : k ? k.data.weapon : f; this.setHeld(); }
  }

  // called by Pickups when walked over; true = consumed
  autoCollect(p) {
    switch (p.kind) {
      case 'vial':
        if (this.hp >= this.maxHp) return false;
        this.heal(30); FX.text(this.x, this.y + 2.2, this.z, '+30', 'heal'); Audio.play('heal'); return true;
      case 'credit':
        if (p.data.lost) { Terrain.deep && Terrain.deep.regain(p); return true; }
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
      case 'surge': this.surged(p.data.id); return true;
      case 'key': Terrain.deep && Terrain.deep.keyed(); return true;
      case 'exo': return this.wearExo();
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
      if (this.weapon) { this.weapon.mine = false; Pickups.spawn('weapon', this.x, this.z, { weapon: this.weapon }, { from: { x: this.x, y: this.y + 1, z: this.z } }); }
      this.weapon = p.data.weapon;
      this.tune(this.weapon);
      this.setHeld(); this.atk = null;
      if (p.data.trophy && Profile.claim(this.weapon.type)) this.claimed(this.weapon);
      else if (!this.weapon.epic) FX.text(this.x, this.y + 2.3, this.z, this.weapon.name.toUpperCase(), 'dim');
      if (this.weapon.epic) this.drawEpic(this.weapon);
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
    this.mount = e; this.atk = null; this.rolling = null; this.plunge = false; this.dive = null; this.queued = false; this.inGas = false;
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
  // how full the gauge must be before Wrath can be unleashed
  get fuse() { return Skills.knows('half') ? 50 : 100; }
  addUlt(n) {
    if (this.wrath || !this.alive) return;
    const was = this.ult;
    this.ult = Math.min(100, this.ult + n * this.mods.ultGain * (1 + Crowd.j * 0.6));
    if (was < this.fuse && this.ult >= this.fuse) { Audio.play('bell'); FX.text(this.x, this.y + 2.6, this.z, 'WRATH READY', 'word'); }
  }
  activateUlt() {
    if (this.wrath || !this.alive) return;
    if (this.ult < this.fuse) { Audio.play('deny'); return; }
    const k = this.ult / 100;                            // Short Fuse: as much of it as there is
    this.ultDur = ULT_TIME + this.mods.ultTime; this.ultT = this.ultDur * k;
    this.heal(this.maxHp * 0.35 * k);
    const c = this.mount || this;
    hitEnemiesInCircle(c.x, c.z, 5.5, 22, { kb: 18, stun: 0.9, foot: 60, src: 'wrath' });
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

  // Fury and Haste run out; Aegis lasts until it is broken, or the round is won
  updateSurges(dt) {
    const s = this.surge;
    for (const k of ['fury', 'haste']) if (s[k] > 0 && (s[k] -= dt) <= 0) { s[k] = 0; Audio.play('ultEnd'); }
    if (dt <= 0) return;
    const c = this.mount || this;
    if (s.fury > 0 && Math.random() < dt * 22) { const h = this.handPos(this.facing + 0.5); FX.spawn(h.x + rand(-0.3, 0.3), h.y + rand(-0.3, 0.3), h.z + rand(-0.3, 0.3), 0, rand(1, 2.4), 0, 0.4, rand(0.07, 0.15), 1, -2, this.y, RAMP.fire.from, RAMP.fire.to); }
    if (s.haste > 0 && this.speedNow > 2 && Math.random() < dt * 26) FX.spawn(this.x + rand(-0.3, 0.3), this.y + rand(0.1, 1.6), this.z + rand(-0.3, 0.3), -this.moveX * 1.5, 0.2, -this.moveZ * 1.5, 0.3, rand(0.07, 0.13), 1, 0, this.y, RAMP.las.from, RAMP.las.to);
    if (this.shell > 0 && Math.random() < dt * 16) { const a = G.time * 5 + (Math.random() < 0.5 ? Math.PI : 0); FX.spawn(c.x + Math.cos(a) * 0.85, c.y + rand(0.3, 1.7), c.z + Math.sin(a) * 0.85, 0, 0.3, 0, 0.45, rand(0.08, 0.14), 1, 0, c.y, RAMP.boon.from, RAMP.boon.to); }
  }
  surged(id) {
    const S = SURGES[id];
    if (id === 'boots') this.wearBoots(); else if (S.shell) this.shell = S.shell; else this.surge[id] = S.t;
    if (id === 'haste') this.stamina = this.maxStamina;
    FX.text(this.x, this.y + 2.8, this.z, S.name.toUpperCase(), 'word'); FX.ring(this.x, this.z, 0.4, 3.2, 0.4, { y: this.y, color: hue(S.acc.core) }); FX.light(this.x, this.y + 1, this.z, { color: S.acc.core, r: 6, power: 2, dur: 0.4 });
    Audio.play('epic'); Crowd.cheer(0.3);
  }

  // ---------------------------------------------------------------- damage
  heal(n) { this.hp = Math.min(this.maxHp, this.hp + n); }

  // o: { fromX, fromZ, kb, src, pierce (ignores roll/i-frames), quiet, noIFrames }
  hurt(dmg, o = {}) {
    if (!this.alive || this.exec || G.state !== 'play') return false;
    if (G.debug && G.debug.god) return false;
    if (this.mount && !o.pierce) { this.mount.hurtMounted(dmg, o); return true; }
    if (this.turns(o)) { this.turnBlow(o); return false; }
    if (!o.pierce && this.iT > 0) {
      if (this.dodgeT > 0 && this.dodgedT <= 0) { // rolled clean through an attack; one roll counts once
        this.dodgedT = 0.4;
        const best = this.dodgeOf - this.dodgeT < Math.min(PERFECT, this.dodgeOf * 0.62), step = this.dodgeOf === STEP.safe;                // at the last moment, or merely in time
        FX.text(this.x, this.y + 2.4, this.z, best ? 'PERFECT DODGE' : 'DODGE', best ? 'word gold' : 'word'); this.addUlt(best ? 7 : 3); Crowd.cheer(best ? 0.22 : 0.1);
        this.counterT = COUNTER.for; this.counterMul = best ? COUNTER.mul : COUNTER.plain; this.stamina = Math.min(this.maxStamina, this.stamina + (best ? COUNTER.breath : COUNTER.scant));       // time to answer it
        this.teach('counter', 'attack', 'Strike now: a counter hits far harder');
        if (G.round) G.round.perf.dodges++;
        if (best) Skills.gain(LESSON.dodge);
        if (best && Skills.knows('still')) { for (const e of G.enemies) if (e.alive && !e.proxy && !e.tamed && Math.hypot(e.x - this.x, e.z - this.z) < 9) e.numbT = Math.max(e.numbT || 0, 2); FX.ring(this.x, this.z, 0.6, 9, 0.5, { y: this.y, color: hue(ACCENT.las.core), opacity: 0.6 }); }
        if (best && step && Skills.knows('shade')) shadow(this, o.attacker);
        if (best) { G.slowmo = Math.max(G.slowmo, 0.24); Audio.play('perfect'); FX.ring(this.x, this.z, 0.4, 2.4, 0.3, { y: this.y, color: hue(ACCENT.gold.core) }); punch(0.045); }
      }
      return false;
    }
    if ((this.exo || this.immune) && o.src === 'gas') return false;           // sealed
    // an axe that is on its way down does not stop for a scratch: the blow is felt, and struck all the same
    const byHand = o.src === 'melee' && o.attacker, heavy = byHand && (o.crush ?? crushes(o.attacker.atk)), through = byHand && !heavy && this.atk && this.atk.def.heavy && !this.atk.hit;
    if (through) dmg *= 0.75;
    if (heavy && this.guardT > 0 && this.heavyT <= 0) { this.heavyT = 5; FX.text(this.x, this.y + 3, this.z, 'TOO HEAVY TO PARRY', 'dim'); }
    dmg *= this.mods.armor * (this.wrath ? 0.5 : 1) * (SEARS.has(o.src) ? this.mods.breath : 1);
    if (TRAPS.has(o.src) && G.round) dmg *= G.round.trapMul;      // traps bite harder in the later rounds
    // nobody is torn apart in a moment, however many there are: after a heavy beating, or for whoever is nearly done for, blows come a little less hard
    if (o.attacker || o.src === 'shot') dmg *= Skills.fame;
    if (!G.deep && G.round) dmg *= lerp(EARLY.least, 1, clamp01((G.round.t - EARLY.from) / EARLY.over));
    if (this.guard) {                 // caught on the guard, all of it or some (guard.js)
      const left = Math.round(caught(this, dmg, o, heavy)); if (left <= 0) return false;
      if (left < dmg - 0.5) { o = { ...o, soft: true, quiet: true, kb: 0 }; if (!(this.openT > 0)) this.rig.squash = -0.1; Audio.play('hurt'); FX.blood(this.x, this.y + 1.1, this.z, this.x - (o.fromX ?? this.x), this.z - (o.fromZ ?? this.z), 5); }
      dmg = left;
    }
    const beaten = this.shock / this.maxHp; if (o.src !== 'fell') { if (beaten > SHOCK.from) dmg *= Math.max(SHOCK.least, 1 - (beaten - SHOCK.from) * SHOCK.by); dmg = Math.min(dmg, this.maxHp * SHOCK.most); this.shock += dmg; }
    dmg = Math.max(1, Math.round(dmg));
    if (this.shell > 0) {             // Aegis takes it instead
      const took = Math.min(this.shell, dmg); this.shell -= took; dmg -= took;
      FX.ring(this.x, this.z, 0.6, 1.8, 0.25, { y: this.y + 1, color: hue(ACCENT.boon.core) }); FX.star(this.x, this.y + 1.1, this.z, 1.1, 'boon', { dur: 0.1, points: 8 }); Audio.play('shield');
      if (this.shell <= 0) { this.shell = 0; FX.text(this.x, this.y + 2.6, this.z, 'AEGIS BROKEN', 'dim'); Audio.play('break'); FX.burst(this.x, this.y + 1.1, this.z, { n: 16, speed: 7, up: 5, size: 0.14, life: 0.5, ramp: RAMP.boon }); }
      if (dmg <= 0) { if (!o.noIFrames) this.iT = Math.max(this.iT, 0.4); return true; }
    }
    if (this.exo && o.src !== 'fall') {
      this.strikeExo(dmg, o); if (G.round) { G.round.perf.taken += dmg * 0.25; G.round.perf.streak = 0; }
      if (!o.noIFrames) this.iT = Math.max(this.iT, 0.5);
      if (this.mods.thorns && o.attacker && o.attacker.alive && o.src !== 'shot') o.attacker.hurt(this.mods.thorns, { src: 'thorns', quiet: true });
      return true;
    }
    const had = this.hp; this.hp -= dmg;
    if (this.hp <= 0 && !(this.graceT > 0) && had > this.maxHp * GRACE && o.src !== 'fell') {
      this.graceT = 60; this.hp = Math.max(1, Math.round(this.maxHp * 0.05)); this.iT = 1.4;
      FX.text(this.x, this.y + 3, this.z, 'STILL STANDING', 'word'); Audio.play('heartbeat'); G.slowmo = Math.max(G.slowmo, 0.5); punch(0.09); Crowd.gasp(1);
    }
    if (this.hp > 0) { this.rally = Math.min(this.maxHp * RALLY.most, Math.max(0, this.rally) + (had - this.hp) * (o.soft ? 1 : RALLY.share)); this.rallyT = RALLY.for * (Skills.knows('thirst') ? 2 : 1); this.teach('rally', 'attack', 'Strike back at once: it wins back some of the blood you lost'); }
    if (G.run) G.run.stats.taken += dmg;
    if (G.round) { G.round.perf.taken += dmg; G.round.perf.streak = 0; }
    if (!o.noIFrames) this.iT = Math.max(this.iT, o.soft ? (this.openT > 0 ? 0.45 : 0.12) : PLAYER.hurtIFrames);
    this.hurtT = o.quiet ? this.hurtT : 0.6;
    if (o.kb && o.fromX !== undefined && !this.wrath) {
      const dx = this.x - o.fromX, dz = this.z - o.fromZ, l = Math.hypot(dx, dz) || 1, k = (o.kb * this.mods.firm * (through ? 0.25 : 1)) / l;
      this.kx += dx * k; this.kz += dz * k;
    }
    if (!o.quiet) {
      FX.blood(this.x, this.y + 1.1, this.z, this.x - (o.fromX ?? this.x), this.z - (o.fromZ ?? this.z), 10);
      FX.shake(0.5); FX.hitstop(0.06); FX.flash(0.12, BURNS.has(o.src) ? '#ffb347' : '#fff'); rumble(0.9, 0.7, 200);
      Audio.play('hurt'); Crowd.gasp(this.hp < this.maxHp * 0.3 ? 1 : 0.5);
      this.atk = this.plunge || through ? this.atk : null; this.queued = false; this.chain = 0; this.chainT = 0; this.counterT = 0; this.guardT = 0; this.beat = 0; this.caughtT = 0; if (this.guard) { this.guard = null; this.wardT = 0; }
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
      } else if (Skills.knows('last') && !this.lastWord && o.src !== 'fell' && !this.wrath) {
        this.lastWord = true; this.hp = Math.round(this.maxHp * 0.1); this.iT = 1.5; this.ult = 100; this.activateUlt(); FX.text(this.x, this.y + 3.6, this.z, 'LAST WORD', 'word gold'); G.slowmo = Math.max(G.slowmo, 0.6);
      } else { this.hp = 0; this.slain = { who: (o.attacker && o.attacker.def && (o.attacker.title || o.attacker.def.name)) || '', named: !!(o.attacker && (o.attacker.title || o.attacker.boss)), crush: !!heavy }; this.die(o.src); }
    }
    return true;
  }

  die(src) {
    if (!this.alive) return;
    this.alive = false; this.deadT = 0; this.atk = null; this.rolling = null; this.cause = src; if (src === 'fell') this.slain = null;
    if (this.mount) this.dismount(true);
    if (this.wrath) { this.ultT = 0; this.ult = 0; G.game.setWrath(false); }
    this.rig.anim.variant = Math.random() < 0.5 ? -1 : 1;
    Audio.play('death'); FX.shake(0.9); G.slowmo = 1.2;
    G.game.playerDied();
  }

  // called by enemies when one of our hits lands
  onDealt(dmg, e, killed, o = {}) {
    if (G.run) { G.run.stats.dealt += dmg; if (killed) { G.run.stats.kills++; Skills.gain(Math.min(LESSON.crown, 3 + (e.def.credits || 0) * 0.55)); } }
    if (o.src !== 'fire' && o.src !== 'thorns' && o.src !== 'venom' && o.src !== 'bleed') this.addUlt(dmg * 0.1 + (killed ? 6 : 0));
    if (killed && this.mods.lifesteal) { this.heal(this.mods.lifesteal); }
    // blood for blood
    if (this.rally > 0 && this.alive && HAND.has(o.src)) {
      const n = Math.min(this.rally, dmg * RALLY.worth * (e.footMax || e.boss ? 1 : 0.6), this.maxHp * RALLY.cap); this.rally -= n; this.heal(n);
      for (let i = 0; i < 3; i++) FX.spawn(e.x + rand(-0.3, 0.3), e.y + e.height * 0.6, e.z + rand(-0.3, 0.3), (this.x - e.x) * 2.2, rand(1, 3), (this.z - e.z) * 2.2, 0.42, rand(0.08, 0.14), 1, 3, this.y, ACCENT.vita.hot, ACCENT.vita.core);
    }
  }

  sync(dt) {
    const r = this.root;
    r.position.set(this.x, this.y, this.z);
    r.rotation.y = Math.PI / 2 - this.facing;
    // blink while invulnerable after a hit
    r.visible = !(this.alive && this.hurtT > 0 && this.iT > 0 && Math.sin(G.time * 50) > 0.3);
    this.rig.update(dt, this.speedNow); this.rig.brush();
    const gy = Terrain.heightAt(this.x, this.z);
    this.aura.position.set(this.x, (gy > this.y - 6 ? gy : this.y) + 0.07, this.z);
    // what stands before them must not hide them while they fight
    this.veil.visible = this.alive && (G.state === 'play' || G.state === 'clear') && !G.hall && !(G.deep && G.deep.busy) && this.y > gy - 0.6; veilNear.value = this.mount ? 3 : 1.7; veiled.color.set(this.wrath ? hue(ACCENT.gold.mid) : hue(ACCENT.las.mid));          // not the beast they sit on
    // the light of Wrath on the ground: goes out with it, whatever ended it
    this.aura.material.opacity = damp(this.aura.material.opacity, this.ultT > 0 ? 0.46 + Math.sin(G.time * 12) * 0.08 : 0, 8, dt); this.aura.material.color.set(hue(ACCENT.gold.mid));
    this.shownHp = damp(this.shownHp, this.hp, 10, dt || 0.016);
  }
}
const HAND = new Set(['melee', 'plunge', 'slide', 'stomp', 'thrown', 'execute', 'kick']);
const TRAPS = new Set(['spikes', 'saw', 'bombard', 'shockwave', 'fire']);
void THREE; void TAU; void GRENADES;
