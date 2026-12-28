// The First Victor: won ten rounds, went down, and never came up again. They fight the way the gladiator fights, with everything
// the gladiator can do: chains of blows with a heavy last one, a roll through whatever is coming, the drop from a jump, the
// slide from below, a spear thrown and a knife after it, a bolt sent back where it came from; and, when it goes badly, Wrath.

import { G } from '../state.js';
import { angDiff, chance, clamp01, damp, lerp, rand, TAU } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { weaponModel } from '../items/models.js';
import { epicOf, modelOf, WEAPONS } from '../items/weapons.js';
import { GAZE } from '../world/gyrethings.js';
import { TYPES, stalk } from './enemy.js';
import { buildHumanoid, animHumanoid, meleeAttack } from './gladiators.js';
import { hurtPlayerCircle } from './combat.js';
import { spawnProjectile } from './items.js';
import { shockwave } from './hazards.js';
import { paintOf, pound, foeSwing } from './strikes.js';

const SIZE = 1.34, OWN = { sword: 'emberglass', spear: 'thunderhead', dagger: 'nettle' };
const COLD = { from: GAZE.hot, to: GAZE.deep };

// what they hold: it is drawn from the back in the turn of a hand
function draw(e, type) {
  if (e.arm === type) return; e.arm = type;
  const E = epicOf(OWN[type]); e.rig.setHeld(weaponModel(modelOf({ def: WEAPONS[type], epic: E })), 1.18); e.rig.paint = paintOf(type, (WEAPONS[type].range || 2.4) * SIZE, null, true); e.rig.anim.twoHand = type === 'spear'; e.rig.anim.armed = true;
}
const quick = (e) => (e.wrath ? 0.78 : 1);
const near = () => G.player.mount || G.player;

// ---------------------------------------------------------------- the moves
const MOVES = {
  cut: (e, v, k = 0.44) => { draw(e, 'sword'); meleeAttack(e, { anim: 'slash', windup: k * quick(e), recover: 0.3, range: 2.7, arc: 2.3, dmg: 14, kb: 6, lunge: 7, cd: 0.04, track: 5 }); e.atk.variant = v; },
  // the last blow of a chain
  cleave(e) { draw(e, 'sword'); meleeAttack(e, { anim: 'chop', windup: 0.62 * quick(e), recover: 0.75, range: 2.7, circle: 2.3, dmg: 24, kb: 13, sound: 'heavySwing', cd: 0.6 }); },
  thrust(e) { draw(e, 'spear'); meleeAttack(e, { anim: 'stab', windup: 0.5 * quick(e), recover: 0.36, range: 4.1, arc: 0.55, dmg: 17, kb: 9, lunge: 9, cd: 0.08, track: 4 }); },
  sweep(e) { draw(e, 'spear'); meleeAttack(e, { anim: 'slash', windup: 0.58 * quick(e), recover: 0.55, range: 3.9, arc: 3.2, dmg: 16, kb: 11, lunge: 2.5, sound: 'heavySwing', cd: 0.5, track: 3 }); },
  knife: (e, v) => { draw(e, 'dagger'); meleeAttack(e, { anim: 'stab', windup: 0.27 * quick(e), recover: 0.2, range: 2.2, arc: 1.3, dmg: 9, kb: 3, lunge: 8, cd: 0.02, track: 7 }); e.atk.variant = v; },
  throwSpear(e) {
    draw(e, 'spear');
    const tele = FX.teleLine(e.x, e.z, e.facing, 20, 0.7, 0.66 * quick(e), { follow: e, followAng: true, y: e.y });
    e.startAttack({ anim: 'throw', windup: 0.66 * quick(e), recover: 0.4, tele, cd: 0.25, track: 6, during(en, dt, k) { en.atk.track = k > 0.74 ? 0 : 6; },
      strike(en) {
        const c = Math.cos(en.facing), s = Math.sin(en.facing);
        spawnProjectile({ kind: 'spear', x: en.x + c, y: en.y + 1.6, z: en.z + s, ang: en.facing, speed: 27, owner: 'enemy', from: en, dmg: 20 * en.dmgMul, kb: 9, grav: 2.4, vy: 0.4, life: 2, src: 'shot' });
        en.rig.setHeld(null); en.arm = ''; Audio.play('throw'); FX.gust(en.x + c, en.y + 1.5, en.z + s, c, 0, s, 1.2, 'ire', { dur: 0.2 });
      } });
  },
  // out of a run onto one hip and through under the guard: it can be jumped
  slide(e) {
    draw(e, 'sword'); const w = 0.5 * quick(e), tele = FX.teleLine(e.x, e.z, e.facing, 8.6, 1.9, w, { follow: e, followAng: true, y: e.y });
    e.startAttack({ anim: 'slideCut', windup: w, recover: 0.86, tele, cd: 0.3, variant: 1, track: 6, during(en, dt, k) { en.atk.track = k > 0.78 ? 0 : 6; en.atk.animU = k * 0.06; },
      strike(en) { en.cutAt = false; Audio.play('slide'); FX.dust(en.x, en.z, 8, en.y + 0.1, 5); foeSwing(en, 'slash', 3, 2.2, 1); },
      after(en, dt, k) {
        en.atk.animU = 0.08 + 0.92 * k; if (k > 0.62) return;
        en.advance(lerp(18, 6, k / 0.62), dt); if (chance(dt * 30)) FX.dust(en.x, en.z, 1, en.y + 0.1, 3);
        if (!en.cutAt && hurtPlayerCircle(en.x + Math.cos(en.facing) * 0.8, en.z + Math.sin(en.facing) * 0.8, 1.45, 17 * en.dmgMul, { ground: true, y: en.y, height: 0.85, kb: 10, attacker: en, src: 'melee' })) en.cutAt = true;
      } });
  },
  // up, over, and down where the circle is
  plunge(e) {
    draw(e, 'sword'); const t = near(), dur = 0.74, lead = 0.28 * quick(e), spot = { x: t.x + (t.vx || 0) * 0.2, z: t.z + (t.vz || 0) * 0.2 }, tele = FX.teleCircle(spot.x, spot.z, 2.7, dur + lead, { y: e.y });
    e.startAttack({ anim: 'dCut', windup: lead, recover: dur + 0.8, tele, cd: 0.4, variant: 1, during(en, dt, k) { en.atk.animU = 0.1 * k; en.rig.squash = -0.14 * k; },
      strike(en) { const d = Math.max(0, Math.hypot(spot.x - en.x, spot.z - en.z) - 0.9); en.jump = { t: 0, ang: Math.atan2(spot.z - en.z, spot.x - en.x), speed: d / dur }; en.facing = en.jump.ang; en.vy = 0.5 * 24 * dur; en.grounded = false; Audio.play('jump'); FX.dust(en.x, en.z, 8, en.y + 0.1, 5); },
      after(en, dt) {
        const j = en.jump, a = en.atk; if (!j) { a.animU = Math.min(1, a.animU + dt * 0.62); return; }
        j.t += dt; en.advance(j.speed, dt, j.ang); a.animU = 0.1 + 0.44 * clamp01(j.t / dur);
        if (j.t < 0.2 || !en.grounded) return;
        en.jump = null; a.animU = 0.62; a.recover = a.t - a.windup + 0.66; pound(en.x + Math.cos(en.facing) * 0.9, en.z + Math.sin(en.facing) * 0.9, en.y, 2.8, { pal: 'ire' }); en.rig.squash = -0.18; FX.shake(0.6); Audio.play('heavyHit');
        hurtPlayerCircle(en.x + Math.cos(en.facing) * 0.9, en.z + Math.sin(en.facing) * 0.9, 2.7, 23 * en.dmgMul, { kb: 14, y: en.y, height: 2, attacker: en, src: 'melee' });
        if (en.wrath) shockwave(en.x, en.z, 9, 9, 12 * en.dmgMul, { y: en.y });
      } });
  },
  // nothing touches them while they are on their way through
  roll(e, ang) {
    const f = e.facing; Audio.play('roll'); FX.dust(e.x, e.z, 5, e.y + 0.1, 4);
    e.startAttack({ anim: 'roll', windup: 0.01, recover: 0.4, cd: 0.05, animU: 0, strike(en) { en.rolls = true; en.facing = ang; }, after(en, dt, k) { en.atk.animU = k; en.advance(13.5 * (1 - 0.5 * k), dt, ang); en.rolls = k < 0.8; if (k > 0.94) { en.rolls = false; en.facing = f; } } });
  },
  wrath(e) {
    e.wrath = true; e.speed *= 1.22; Audio.play('bossRoar');
    e.startAttack({ anim: 'roar', windup: 0.7, recover: 0.7, cd: 0.4, strike(en) {
      Audio.play('ult'); FX.shake(0.9); FX.text(en.x, en.y + 4.2, en.z, 'WRATH', 'word big'); FX.ring(en.x, en.z, 0.6, 8, 0.6, { y: en.y, color: GAZE.core }); FX.star(en.x, en.y + 1.4, en.z, 3.4, 'las', { dur: 0.2, points: 13 }); FX.light(en.x, en.y + 1.5, en.z, { color: GAZE.core, r: 12, power: 3, dur: 0.8 });
      hurtPlayerCircle(en.x, en.z, 5, 5, { kb: 20, y: en.y, height: 3, src: 'roar' });
    } });
  },
};
// chains: one after another, for as long as whoever they are meant for stays within reach
const CHAINS = {
  sword: [[['cut', 1, 0.5], ['cut', -1, 0.3], ['cleave']], [['cut', -1, 0.5], ['cut', 1, 0.3]]], spear: [[['thrust'], ['thrust'], ['sweep']], [['sweep'], ['thrust']]], dagger: [[['knife', 1], ['knife', -1], ['knife', 1], ['slide']], [['knife', 1], ['knife', -1], ['cleave']]],
};
const go = (e, m) => { const [id, ...a] = m; MOVES[id](e, ...a); };

TYPES.victor = {
  id: 'victor', name: 'The First Victor', r: 0.72, mass: 6, hp: 900, speed: 4.3, credits: 160, boss: true, poise: true, kbMul: 0.2, unmoved: true, lastStand: true,
  build(e) { buildHumanoid(e, 'victor', SIZE, 'sword'); e.arm = 'sword'; },
  init(e) { e.phase = 1; e.cd = 1.4; e.line = []; e.last = ''; e.wary = 0; e.back = 0; },
  hurtMul: (e) => (e.wrath ? 0.9 : 1),
  onDown(e) { e.line = []; e.jump = null; e.rolls = false; },
  // through a roll nothing lands; and what is shot at them from the front may come back
  guard(e, dmg, o) {
    if (e.rolls) { if (e.t - (e.missT || -9) > 0.5) { e.missT = e.t; FX.text(e.x, e.y + e.height + 0.4, e.z, 'MISSED', 'dim'); } return true; }
    if ((o.src !== 'shot' && o.src !== 'thrown') || e.atk || e.stunT > 0 || e.back > 0 || o.fromX === undefined) return false;
    const to = Math.atan2(near().z - e.z, near().x - e.x); if (Math.abs(angDiff(e.facing, to)) > 1) return false;
    e.back = e.wrath ? 0.9 : 1.6; const c = Math.cos(to), s = Math.sin(to); draw(e, 'sword'); foeSwing(e, 'slash', 2.4, 1.8, chance(0.5) ? 1 : -1); Audio.play('deflect'); FX.sparks(e.x + c * 0.8, e.y + 1.3, e.z + s * 0.8, 12, c, s, 6); FX.text(e.x, e.y + e.height + 0.5, e.z, 'TURNED BACK', 'word');
    spawnProjectile({ kind: 'bolt', x: e.x + c, y: e.y + 1.3, z: e.z + s, ang: to, speed: 22, owner: 'enemy', from: e, dmg: Math.min(18, 8 + dmg * 0.25) * e.dmgMul * 0.7, kb: 5, life: 2, src: 'shot' });
    return true;
  },
  ai(e, dt) {
    e.pose = null; e.cd -= dt; e.wary -= dt; e.back -= dt;
    const h = e.hp / e.maxHp; if (!e.wrath && h < 0.42) { e.line = []; MOVES.wrath(e); return; }
    if (e.phase === 1 && h < 0.72) { e.phase = 2; e.line = [['throwSpear'], ['slide']]; }
    const P = stalk(e, dt, { range: e.arm === 'spear' ? 3.6 : 2.4, turn: 9, speedMul: P0(e) }), t = near(), hero = G.player, aimed = Math.abs(angDiff(e.facing, P.ang)) < 0.5;
    // they have seen that blow before
    if (hero.atk && hero.atk.t < 0.1 && P.d < 4 && e.wary <= 0 && !e.line.length && chance(e.wrath ? 0.6 : 0.42)) { e.wary = e.wrath ? 1.6 : 2.4; const a = P.ang + (chance(0.5) ? 1 : -1) * rand(1.5, 2.2); MOVES.roll(e, a); if (chance(0.55)) e.line = [P.d < 3 ? ['cut', 1, 0.34] : ['slide']]; return; }
    if (e.cd > 0) return;
    if (e.line.length) { const m = e.line[0], far = P.d > (m[0] === 'cleave' || m[0] === 'cut' || m[0] === 'knife' ? 5 : 12); if (far) { e.line = []; e.cd = 0.3; return; } if (!aimed) return; e.line.shift(); go(e, m); if (!e.line.length) e.rest = true; return; }
    if (e.rest) { e.rest = false; e.cd = rand(0.7, 1.2) * quick(e); return; }                    // the moment after a chain is the gladiator's
    if (!aimed) return;
    const o = [];
    if (P.d < 3.6) o.push('sword', 'sword', e.phase > 1 ? 'spear' : 'sword'); if (P.d < 5.2 && e.phase > 1) o.push('spear', 'dagger');
    if (P.d > 3.4 && P.d < 10) o.push('slide'); if (P.d > 4.4 && P.d < 12) o.push('plunge'); if (P.d > 6 && e.phase > 1) o.push('throwSpear');
    if (t !== hero) o.push('plunge', 'slide');
    const from = o.filter((q) => q !== e.last), a = (from.length ? from : o)[Math.floor(Math.random() * (from.length || o.length))]; if (!a) return; e.last = a;
    if (CHAINS[a]) { e.line = CHAINS[a][Math.floor(Math.random() * 2)].slice(); go(e, e.line.shift()); } else { if (e.wrath && chance(0.5)) e.line = [a === 'slide' ? ['cut', -1, 0.3] : ['cut', 1, 0.3], ['cleave']]; MOVES[a](e); }
  },
  animate(e, dt) {
    if (!e.atk || e.atk.anim !== 'roll') e.rolls = false;
    animHumanoid(e, dt);
    if (e.alive && e.wrath && !(e.downT > 0)) {
      e.glow = (e.glow || 0) - dt; if (e.glow < 0) { e.glow = 0.035; const a = Math.random() * TAU; FX.spawn(e.x + Math.cos(a) * 0.5, e.y + rand(0.2, 1.8), e.z + Math.sin(a) * 0.5, Math.cos(a) * 0.4, rand(1.4, 3.2), Math.sin(a) * 0.4, rand(0.3, 0.6), rand(0.05, 0.11), 1, -2, e.y, COLD.from, COLD.to); }
    }
    e.rig.root.rotation.y = damp(e.rig.root.rotation.y % TAU, 0, 12, dt);
  },
  onDeath(e) { FX.shake(1); if (!e.slain) FX.flash(0.3); G.slowmo = 1.4; e.line = []; },
};
const P0 = (e) => (e.wrath ? 1.25 : 1);
