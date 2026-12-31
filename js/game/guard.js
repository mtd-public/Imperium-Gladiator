// Behind the guard: what a gladiator does while the block button is held.
//
//   block     Blows and shots from the front are caught on whatever is in the hand, and cost stamina instead of blood. How much is
//             kept out, and at what price, depends on the weapon (`guard` in weapons.js). Stamina hardly comes back meanwhile, so
//             nobody can stand there for ever: without any left the guard is broken, and for a moment they stand open.
//   parry     The guard goes up just as the blow lands: it is turned, and whoever struck stands open (Player.turnBlow). Red blows
//             cannot be parried, and half of what they carry goes through a guard.
//   answer    Attack after a blow that was caught, and the last and heaviest blow of the weapon's chain follows at once.
//   kick      Attack without one, and it is a boot: little harm, but it breaks off a blow, throws them back, opens a shield, and costs
//             them footing. Their kicks do the same to a guard.
//   sidestep  Roll: half the stamina, still facing them, and up again behind the guard at once.
//
// Skills (skills.js) add to all of it. Player calls in here; nothing in here is called by anybody else.

import { THREE, gfx, MAT, hue, punch } from '../core/gfx.js';
import { G } from '../state.js';
import { ACCENT } from '../config.js';
import { Input, rumble } from '../core/input.js';
import { clamp, clamp01, damp, angDamp, angDiff } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { WEAPONS } from '../items/weapons.js';
import { Terrain } from '../world/terrain.js';
import { Crowd } from '../world/crowd.js';
import { hitEnemiesInArc, hitEnemiesInCircle } from './combat.js';
import { Shoulder } from './shoulder.js';
import { Skills } from './skills.js';
import { shake } from './footing.js';

// arc: how far to either side it covers, and wide with Wide Guard. again: how long it must have been down before the next raising of it
// parries. after: how long after a caught blow the answer to it waits. A blow costs `base` and `per` of its damage, times what the
// weapon asks, and never more than `most`. open: how long whoever's guard was broken stands there
export const GUARD = { arc: 1.2, wide: 2.35, again: 0.28, breath: 0.3, walk: 0.5, after: 0.75, answer: 1.15, riposte: 1.35, base: 5, per: 0.46, most: 60, red: 1.25, through: 0.5, open: 0.8, eye: 1.5 };
export const STEP = { dur: 0.24, speed: 11.5, safe: 0.18, cost: 0.5, rest: 0.34 };
const KICK = { kind: 'melee', boot: true, anim: 'kick', dmg: 9, range: 1.75, arc: 1.5, time: 0.4, hitAt: 0.36, kb: 10, stam: 14, lunge: 4.5, foot: 17 };
export const GREAT = { gather: 0.7, least: 0.3, most: 2.4, mul: 1.95, foot: 1.7, cost: 1.35 };       // seconds until it is all there, how soon it can be let go at all, and how long it can be held
const CRY = { cost: 25, r: 6, foot: 42 };
// what a guard stops all of, and what it stops half of
const WHITE = new Set(['melee', 'shot', 'bite', 'claw', 'beast', 'spear']), RED = new Set(['charge', 'blast', 'quake', 'roar', 'shockwave', 'bombard']);
const hand = (p) => (p.weapon ? p.weapon.def : WEAPONS.fists);
const stats = (p) => hand(p).guard || WEAPONS.fists.guard;

// Whom to hold it against: whoever is about to strike comes first, then whoever is nearest and where the stick points
function threat(p, mv, ml) {
  if (Shoulder.lock) return Shoulder.lock;
  if (!G.settings.aimAssist) return null;
  const way = Shoulder.on ? Shoulder.way(true, null, p.facing) : ml > 0.3 ? Math.atan2(mv.z, mv.x) : null, was = p.guard && p.guard.foe;
  let best = null, bs = 1e9;
  for (const e of G.enemies) {
    if (!e.alive || e.untargetable || e.tamed || e.gift || e.def.aside || e.def.nobody || Math.abs(e.y - p.y) > 3) continue;
    const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz) - e.r, a = e.atk && !e.atk.over;
    if (d > (a ? 17 : 8)) continue;
    const off = way === null ? 0 : Math.abs(angDiff(way, Math.atan2(dz, dx)));
    const s = d + off * (Shoulder.on ? 3 : 1.4) - (a && (d < 5.5 || e.atk.shoots) ? 8 : 0) - (e === was ? 1.4 : 0) + (e.downT > 0 || e.reelT > 0 ? 5 : 0);
    if (s < bs) { bs = s; best = e; }
  }
  return best;
}

// once a frame, before the feet are moved
export function tickGuard(p, dt, mv, ml) {
  p.wardT += dt; p.caughtT -= dt; p.openT -= dt; p.stepRest -= dt; p.jolt = damp(p.jolt, 0, 11, dt); p.flowT -= dt;
  const a = p.atk;
  // the guard goes up out of a blow that has landed, or one that has not left yet, and takes back whatever was only being aimed
  if (Input.block && a) {
    if (a.held > 0 || a.press > 0 || (!a.hit && !a.boot && !a.gather && !a.def.counter && !a.def.heavy && !p.plunge && !p.rolling && a.def.kind === 'melee' && a.t < a.dur * 0.1)) p.atk = null;
    else if (a.hit && !p.plunge && !p.rolling && (a.def.kind === 'gun' || a.t > a.dur * (a.def.fin ? 0.8 : 0.62))) { p.atk = null; if (!a.def.boot && !a.def.fin && a.def.kind === 'melee') p.chainT = 0.42; }
  }
  const up = Input.block && p.grounded && !p.atk && !p.rolling && !p.plunge && !(p.openT > 0) && !p.mount && !p.caught;
  if (!up) { if (p.guard) { p.guard = null; p.wardT = 0; } return; }
  if (!p.guard) {
    p.guard = { t: 0, foe: null, look: 0 }; p.bagAim = 0; p.queued = false;
    if (p.wardT > GUARD.again) {                    // a guard that goes up now can still turn what lands now: spamming the button does not
      const k = Skills.knows('eye') ? GUARD.eye : 1; p.guardT = (stats(p).turn || 0) * k; p.warded = true;
      if (hand(p).parry) { p.parryT = hand(p).parry * k; p.earlyT = 0; }
    }
    Audio.play('guard'); p.rig.squash = -0.05;
  }
  const g = p.guard; g.t += dt;
  if ((g.look -= dt) <= 0 || (g.foe && !g.foe.alive)) { g.look = 0.16; g.foe = threat(p, mv, ml); }
  const L = g.foe, ang = L ? Math.atan2(L.z - p.z, L.x - p.x) : Shoulder.on ? Shoulder.way(true, null, p.facing) : ml > 0.3 ? Math.atan2(mv.z, mv.x) : p.facing;
  p.facing = angDamp(p.facing, ang, g.t < 0.12 ? 30 : 13, dt);
}

// ---- what lands on it ----
// Is this caught? Returns how much of it comes through all the same: all of it if it came round the side
export function caught(p, dmg, o, heavy) {
  const e = o.attacker, red = heavy || RED.has(o.src);
  if (o.pierce || !(red || WHITE.has(o.src))) return dmg;
  const fx = o.fromX ?? (e && e.x), fz = o.fromZ ?? (e && e.z); if (fx === undefined) return dmg;
  const f = Math.atan2(fz - p.z, fx - p.x);
  if (Math.abs(angDiff(p.facing, f)) > (Skills.knows('wide') ? GUARD.wide : GUARD.arc) && Math.hypot(fx - p.x, fz - p.z) > 0.25) { p.teach('flank', 'block', 'A block covers only what is in front of you'); return dmg; }
  if (e && p.held === e && G.time - p.heldAt < 0.2) { p.heldAt = G.time; return 0; }          // still the same blow, leaning on it
  const S = stats(p), kick = (e && e.atk && e.atk.breaks) || 1, wall = red && Skills.knows('wall');
  const cost = Math.min(GUARD.most, (GUARD.base + dmg * GUARD.per) * S.cost * (red ? GUARD.red : 1)) * kick, c = Math.cos(f), s = Math.sin(f);
  p.held = e || null; p.heldAt = G.time;
  if (!p.wrath && p.stamina < cost) {
    broken(p, c, s, kick > 1);
    return Math.max(red && !wall ? dmg * 0.7 : dmg * 0.5, dmg * (1 - S.holds));
  }
  if (!p.wrath) p.stamina -= cost;
  p.stamT = Math.max(p.stamT, 0.35); p.caughtT = GUARD.after; p.jolt = clamp(0.45 + cost / 40, 0.5, 1.3); p.guard.look = Math.max(p.guard.look, 0.12);
  const push = Math.min(7, (o.kb || 0) * (red ? 0.6 : 0.36) * p.mods.firm + 1.2); p.kx -= c * push; p.kz -= s * push;
  const x = p.x + c * 0.7, y = p.y + 1.25, z = p.z + s * 0.7, big = red || kick > 1;
  FX.sparks(x, y, z, big ? 14 : 8, c, s); FX.star(x, y, z, big ? 1.3 : 0.9, red && !wall ? 'ire' : 'white', { dur: 0.1, points: 7 }); FX.spray(x, y, z, big ? 1.5 : 1.05, 'steel', { n: big ? 13 : 9, dur: 0.14 });
  FX.hitstop(big ? 0.05 : 0.03); FX.shake(big ? 0.3 : 0.14); FX.kick(f + Math.PI, big ? 0.16 : 0.08); rumble(big ? 0.7 : 0.35, 0.5, big ? 120 : 70); p.rig.squash = -0.08;
  Audio.play(o.src === 'shot' ? 'shield' : S.bare ? 'thud' : 'block'); if (big) Audio.play('thunk');
  p.addUlt(2); p.teach('answer', 'attack', 'after a block: a heavy blow, at once');
  if (G.round) G.round.perf.blocks = (G.round.perf.blocks || 0) + 1; if (G.run) G.run.stats.blocks = (G.run.stats.blocks || 0) + 1;
  if (red && !wall) { if (!(p.heavyT > 0)) { p.heavyT = 5; FX.text(p.x, p.y + 3, p.z, 'TOO HEAVY TO BLOCK', 'dim'); } return dmg * GUARD.through; }
  if (kick > 1 && !(p.heavyT > 0)) { p.heavyT = 4; FX.text(p.x, p.y + 3, p.z, 'KICKED', 'dim'); }
  return dmg * (1 - (wall ? 1 : S.holds));
}
function broken(p, c, s, kicked) {
  p.guard = null; p.wardT = 0; p.caughtT = 0; p.openT = GUARD.open; p.stamina = 12; p.stamT = 0.2; p.stamFlash = 0.35; p.atk = null; p.queued = false; p.chain = 0; p.guardT = 0; p.parryT = 0;
  p.kx -= c * 5; p.kz -= s * 5; p.rig.squash = -0.16;
  FX.text(p.x, p.y + 3, p.z, 'GUARD BROKEN', 'word'); FX.star(p.x + c * 0.7, p.y + 1.2, p.z + s * 0.7, 1.8, 'ire', { dur: 0.14, points: 9 }); FX.sparks(p.x + c * 0.7, p.y + 1.2, p.z + s * 0.7, 18, c, s); FX.ring(p.x, p.z, 0.4, 2.2, 0.25, { y: p.y });
  FX.hitstop(0.08); FX.shake(0.5); punch(0.05); rumble(1, 0.8, 220); Audio.play('stagger'); Audio.play('clang'); Crowd.gasp(0.7);
  p.teach('broken', 'block', kicked ? 'A kick breaks a block: parry it, or step aside' : 'Blocking costs stamina: without any, it breaks');
  if (G.round) G.round.perf.breaks = (G.round.perf.breaks || 0) + 1;
}

// ---- attack, from behind it ----
// The boot. With Great Blow learned, holding the button on draws back for that instead (Player.tickAttack)
export function kick(p, mv, ml) {
  const M = { ...KICK }, free = p.wrath || p.flowT > 0;
  if (!free && p.stamina < M.stam) { p.stamFlash = 0.35; Audio.play('deny'); return; }
  if (!free) { p.stamina -= M.stam; p.stamT = Math.max(p.stamT, 0.5); }
  const g = p.guard && p.guard.foe; p.queued = false;
  if (g && g.alive && Math.hypot(g.x - p.x, g.z - p.z) - g.r < 3) p.facing = Math.atan2(g.z - p.z, g.x - p.x); else p.aim(M.range + 1.4, 1.35, mv, ml);
  const t = g && Math.hypot(g.x - p.x, g.z - p.z) < 4.5 ? g : null;
  p.atk = { def: M, hand: p.hand, boot: true, t: 0, dur: M.time, hit: false, way: null, variant: 1, lunge: M.lunge, target: t, held: 0, waits: 0, press: 0 };
  p.guard = null; p.guardT = 0; p.parryT = 0; p.chain = 0; p.chainT = 0; p.rig.squash = 0.05; p.rig.paint = null;
  Audio.play('kick');
}
export function bootLands(p) {
  const M = p.atk.def, f = p.facing, c = Math.cos(f), s = Math.sin(f), k = p.exo ? 1.5 : 1, x = p.x + c * 1.1, z = p.z + s * 1.1;
  const hits = hitEnemiesInArc(p.x, p.z, f, M.range * p.mods.reach, M.arc, M.dmg * p.dmgMul('melee'), { kb: M.kb * k, src: 'kick', y: p.y, foot: M.foot * k * steadier(p) });
  FX.gust(x, p.y + 1, z, c, 0, s, 0.9, 'gust', { vx: c * 9, vz: s * 9 }); FX.dust(p.x + c * 0.5, p.z + s * 0.5, 4, p.y + 0.1, 2.4);
  if (!hits.length) return;
  Audio.play('heavyHit'); FX.star(x, p.y + 1, z, 1.2, 'white', { dur: 0.11, points: 8 }); FX.impact(0.9); FX.kick(f, 0.18); FX.shake(0.22); rumble(0.6, 0.4, 90); p.rig.squash = 0.05;
}
// Cornered (skills.js): how much more of their footing a blow takes from them now
export const steadier = (p) => (Skills.knows('corner') && p.hp < p.maxHp / 3 ? 1.5 : 1);

// ---- roll, from behind it ----
export function sidestep(p, dx, dz) {
  const light = Skills.knows('light'), cost = p.rollCost * STEP.cost * (light ? 0.5 : 1);
  if ((p.stepRest > 0 && !light) || (!p.wrath && p.stamina < cost)) return false;
  if (!p.wrath) { p.stamina -= cost; p.stamT = Math.max(p.stamT, 0.35); }
  p.rolling = { t: 0, dur: STEP.dur, dx, dz, slide: null, step: true };
  p.iT = Math.max(p.iT, STEP.safe); p.dodgeT = STEP.safe; p.dodgeOf = STEP.safe; p.stepRest = STEP.dur + STEP.rest;
  p.atk = null; p.queued = false; p.plunge = false; p.dive = null; p.bagAim = 0; p.lowT = 0; p.guard = null; p.wardT = GUARD.again + 1; p.rig.squash = -0.1;
  Audio.play('step'); Audio.play('whoosh', 1.3); FX.dust(p.x, p.z, 5, p.y + 0.1, 2.6); FX.gust(p.x, p.y + 0.8, p.z, dx, 0, dz, 0.7, 'gust', { vx: -dx * 4, vz: -dz * 4 });
  return true;
}
// Shadow (skills.js): past whoever struck, and behind them, if there is ground to stand on
export function shadow(p, e) {
  if (!e || !e.alive || e.def.nobody || e.r > 1.6 || e.multi || e.proxy) return false;
  const back = e.facing + Math.PI, d = e.r + p.r + 0.55;
  for (const off of [0, 0.5, -0.5, 1, -1]) {
    const x = e.x + Math.cos(back + off) * d, z = e.z + Math.sin(back + off) * d, y = Terrain.heightAt(x, z);
    if (Math.abs(y - p.y) > 0.5 || Terrain.dangerAt(x, z, y) || Math.hypot(x, z) > (G.deep || G.hall ? 1e9 : 17.5)) continue;
    const ox = p.x, oz = p.z, l = Math.hypot(x - ox, z - oz) || 1, ux = (x - ox) / l, uz = (z - oz) / l;
    for (let i = 0; i < 9; i++) { const k = i / 9; FX.smoke(ox + (x - ox) * k, p.y + 0.9, oz + (z - oz) * k, 0.5 - k * 0.2, 0.35, { vy: 0.6 }); }
    FX.cut((ox + x) / 2, p.y + 1.1, (oz + z) / 2, ux, 0, uz, l, 'steel', { wide: 0.12, dur: 0.22 });
    p.x = x; p.z = z; p.y = y; p.rolling = null; p.facing = Math.atan2(e.z - z, e.x - x); p.kx = p.kz = 0; p.iT = Math.max(p.iT, 0.3);
    FX.text(x, p.y + 3.4, z, 'SHADOW', 'word'); FX.ring(x, z, 0.3, 1.5, 0.22, { y: p.y }); return true;
  }
  return false;
}

// ---- Wrath, from behind it: the War Cry (skills.js) ----
export function warCry(p) {
  if (!Skills.knows('cry') || p.wrath) return false;
  if (p.ult < CRY.cost) { Audio.play('deny'); return true; }
  p.ult -= CRY.cost; p.jolt = 1; p.raiseT = 0;
  hitEnemiesInCircle(p.x, p.z, CRY.r, 5, { kb: 9, stun: 0.55, foot: CRY.foot * steadier(p), src: 'wrath', y: p.y });
  FX.ring(p.x, p.z, 0.5, CRY.r, 0.4, { y: p.y, color: hue(ACCENT.gold.core) }); FX.ring(p.x, p.z, 0.3, CRY.r * 0.7, 0.3, { y: p.y + 1 }); FX.outburst(p.x, p.y, p.z);
  FX.text(p.x, p.y + 3, p.z, 'WAR CRY', 'word gold'); FX.shake(0.5); FX.hitstop(0.06); punch(0.05); rumble(0.8, 0.8, 200); Audio.play('roar', 1.25); Crowd.cheer(0.5);
  return true;
}

// ---- a cut that flies on: Flying Cut (skills.js) ----
const waves = [];
export const Waves = {
  clear() { waves.length = 0; },
  send(p, dmg, pal) { waves.push({ x: p.x, y: p.y, z: p.z, c: Math.cos(p.facing), s: Math.sin(p.facing), f: p.facing, far: 0, next: 1.2, dmg, pal: pal || 'steel', skip: new Set() }); Audio.play('whoosh', 1.2); },
  update(dt) {
    for (let i = waves.length - 1; i >= 0; i--) {
      const w = waves[i], x0 = w.x + w.c * w.far, z0 = w.z + w.s * w.far; w.far += dt * 24;
      const x = w.x + w.c * w.far, z = w.z + w.s * w.far;
      if (w.far > 10 || Terrain.heightAt(x, z) > w.y + 1.2) { FX.sparks(x0, w.y + 1, z0, 6, -w.c, -w.s); waves.splice(i, 1); continue; }
      if (w.far > w.next) { w.next += 1.05; FX.slash(x - w.c * 1.1, w.y + 0.95, z - w.s * 1.1, w.f, 1.9, 1.7, { dir: 1, pal: w.pal, rag: 0.5, dur: 0.16 }); }
      for (const e of hitEnemiesInCircle(x, z, 1.35, w.dmg, { fromX: x0, fromZ: z0, y: w.y, kb: 5, src: 'melee', foot: w.dmg * 0.5, skip: w.skip })) { w.skip.add(e); if (e.proxy) w.skip.add(e.proxy); Audio.play('hit'); }
    }
  },
};

// ---- the arc on the ground in front of whoever holds it: how far it reaches round them, and in it how much stamina is left to hold it with ----
const N = 40;
let rim = null, full = null, wideNow = null;
function strip(arc, r0, r1) {
  const g = new THREE.BufferGeometry(), v = [], ix = [];
  for (let i = 0; i <= N; i++) { const a = -arc + (2 * arc * i) / N; for (const r of [r0, r1]) v.push(Math.cos(a) * r, 0, Math.sin(a) * r); if (i < N) { const k = i * 2; ix.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((v.length / 3) * 2).fill(0.5), 2)); g.setIndex(ix); return g;          // (the middle of the glow, all over)
}
export function drawArc(p, dt) {
  if (!rim) { const make = (o) => { const m = new THREE.Mesh(new THREE.BufferGeometry(), MAT.glow(0, 0xffffff, false)); m.material.side = THREE.DoubleSide; m.renderOrder = o; m.visible = false; gfx.scene.add(m); return m; }; rim = make(1.06); full = make(1.07); }
  const wide = Skills.knows('wide'); if (wide !== wideNow) { wideNow = wide; const a = wide ? GUARD.wide : GUARD.arc; for (const [m, r0, r1] of [[rim, 1.0, 1.24], [full, 1.05, 1.19]]) { m.geometry.dispose(); m.geometry = strip(a, r0, r1); } }
  const on = !!p.guard && p.alive && p.root.visible !== null, k = damp(rim.userData.k || 0, on ? 1 : 0, on ? 26 : 16, dt); rim.userData.k = k;
  rim.visible = full.visible = k > 0.03; if (!rim.visible) return;
  const st = p.wrath ? 1 : clamp01(p.stamina / p.maxStamina), y = p.y + 0.08, grow = 0.86 + 0.14 * k + p.jolt * 0.1;
  for (const m of [rim, full]) { m.position.set(p.x, y, p.z); m.rotation.y = -p.facing; m.scale.setScalar(grow); }
  const n = Math.max(1, Math.round((N * st) / 2)) * 2; full.geometry.setDrawRange(((N - n) / 2) * 6, n * 6);
  rim.material.color.set(0x0a0710); rim.material.opacity = 0.55 * k; full.material.color.set(p.jolt > 0.25 ? 0xffffff : hue(st < 0.3 ? 0xff5a4a : 0x9fe6de)); full.material.opacity = 0.95 * k;
}
