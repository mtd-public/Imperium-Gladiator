// How a blow looks: what each weapon paints in the air, what it leaves on whoever it hits, and what it does to the ground.
// Every weapon has a hand of its own. The sword draws a clean double line; the dagger a needle; the axe tears a ragged
// band and breaks the floor; fists push the air ahead of them; a spear drills rings into it.
// Rules of damage and reach are not here (player.js, combat.js): this is only what is seen, felt and left behind.

import { FX } from '../core/fx.js';
import { rumble } from '../core/input.js';
import { Terrain } from '../world/terrain.js';
import { Scars, GROOVE, SWEEP, CRATER, CRACKS, SOOT, GORE, TROUGH, PRINT, PAW, CLAWS } from '../world/scars.js';
import { Shards } from '../world/props.js';
import { rand, TAU } from '../core/util.js';

// from: where on the weapon the paint begins, metres from the hand. off: how far the hand is from the body at full stretch.
export const HANDS = {
  fists: { pal: 'gust', life: 0.17, rag: 0.25, from: 0, off: 0.7, kick: 0.1, stop: 0.75 },
  sword: { pal: 'steel', life: 0.2, twin: true, from: 0.32, off: 0.62, kick: 0.16, stop: 1 },
  dagger: { pal: 'steel', life: 0.13, from: 0.2, off: 0.62, kick: 0.1, stop: 0.7 },
  axe: { pal: 'grit', life: 0.27, rag: 0.8, from: 0.62, off: 0.55, kick: 0.34, stop: 1.7 },
  spear: { pal: 'gust', life: 0.18, from: 1.3, off: 0.5, kick: 0.2, stop: 1 },
};
// What a rig paints with: `range` is how far the blow reaches from the middle of whoever strikes it.
export function paintOf(type, range, E, foe = false) {
  const H = HANDS[type];
  return H ? { pal: foe ? 'ire' : E ? E.pal : H.pal, rag: H.rag || 0, twin: H.twin, life: H.life * (foe ? 1.15 : 1), from: H.from, to: Math.max(H.from + 0.4, range - H.off) } : null;
}
const onGround = (x, z, y) => Math.abs(Terrain.heightAt(x, z) - y) < 0.4;
// sand or chips thrown along a way, low over the ground
export function kickUp(x, z, y, ang, n = 3, speed = 4, size = 0.2, spread = 0.5) {
  for (let i = 0; i < n; i++) {
    const a = ang + rand(-spread, spread), s = speed * rand(0.4, 1.1), r = size * rand(0.7, 1.3);
    FX.smoke(x + rand(-0.2, 0.2), y + r * 0.6, z + rand(-0.2, 0.2), r, rand(0.26, 0.46), { pal: 'dust', vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: rand(0.5, 1.8), drag: 4.4, grow: 1.8, h: r * 0.8 });
  }
}

// ---- on whoever it hits ----
// at: { x, y, z, height, r }. (dx, dz): away from the one who struck. c: { type, dir, up, way, fin, pal, ang }, or nothing for a plain blow
export function mark(at, dx, dz, dmg, c, heavy) {
  const l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, x = at.x - ux * at.r * 0.7, y = at.y + at.height * 0.55, z = at.z - uz * at.r * 0.7, pal = (c && c.pal) || 'white';
  const big = heavy || (c && c.fin), size = Math.min(1.15, 0.42 + dmg * 0.012);
  if (!c) { FX.star(x, y, z, size, 'white', { dur: big ? 0.13 : 0.09 }); return; }
  const tx = -uz * c.dir, tz = ux * c.dir, tall = Math.min(1.5, Math.max(0.8, at.height / 2));      // the way the edge crossed them
  if (c.type === 'fists') {
    const air = c.pal || 'gust';
    if (c.up) { FX.gust(x, y - 0.2, z, 0, 1, 0, 0.7, air, { vy: 5, dur: 0.24 }); FX.gust(x, y + 0.4, z, 0, 1, 0, 0.5, air, { vy: 8, dur: 0.22, delay: 0.03 }); }
    else FX.gust(x + ux * 0.1, y, z + uz * 0.1, ux, 0, uz, big ? 1 : 0.55, air, { vx: ux * 5, vz: uz * 5, dur: 0.2 });
    FX.spray(x, y, z, big ? 1.5 : 0.95, pal, { n: big ? 15 : 11, dur: big ? 0.18 : 0.13 }); FX.star(x, y, z, size * (big ? 1.2 : 0.95), 'white', { dur: 0.1, points: 7 });
  } else if (c.type === 'dagger') {
    if (c.up || c.way === 'above') FX.cut(x, y, z, 0, -1, 0, 1.8 * tall, pal, { wide: 0.08, dur: 0.2 });
    else if (c.stab) FX.cut(x + ux * 0.5, y, z + uz * 0.5, ux, 0.05, uz, big ? 2.2 : 1.2, pal, { wide: big ? 0.09 : 0.075, dur: big ? 0.22 : 0.12 });
    else FX.cut(x, y, z, tx, 0.7, tz, 1.15 * tall, pal, { wide: 0.08, dur: 0.14 });
    if (big) FX.spray(x, y, z, 1.4, pal, { n: 9, dur: 0.16 });
    FX.star(x, y, z, size * 0.75, 'white', { dur: 0.08, points: 4 });
  } else if (c.type === 'axe') {
    const d = c.up || c.way === 'above' ? [ux * 0.3, -1, uz * 0.3] : [tx, -0.35 * c.dir, tz];
    FX.cut(x, y, z, d[0], d[1], d[2], 1.75 * tall, pal, { wide: 0.17, dur: 0.2 }); FX.cut(x, y + 0.12, z, d[0], d[1] * 0.4, d[2], 1.2 * tall, 'white', { wide: 0.09, dur: 0.15, delay: 0.03 });
    FX.spray(x, y, z, 1.45, 'white', { n: 12, dur: 0.17 });
  } else {
    if (c.up || c.way === 'above') FX.cut(x, y, z, ux * 0.25, -1, uz * 0.25, 1.9 * tall, pal, { wide: 0.1, dur: 0.22 });
    else FX.cut(x, y, z, tx, -0.42 * c.dir, tz, 1.4 * tall, pal, { wide: 0.1, dur: 0.17 });
    if (big) FX.spray(x, y, z, 1.4, 'white', { n: 13, dur: 0.18 });
    FX.star(x, y, z, size * 0.7, 'white', { dur: big ? 0.12 : 0.07, points: 8 });
  }
}
// what is spilt lands behind them
export function spill(x, z, y, ang, k = 1) { if (onGround(x, z, y)) Scars.add(GORE, x + Math.cos(ang) * 0.9 * k, z + Math.sin(ang) * 0.9 * k, ang, 0.95 * k, 0.6 * k, 0.75 + 0.25 * k); }

// ---- in the air and on the ground, whether it hits or not ----
// type, M: the blow. b: { x, z, y, f, cx, cz, R, range, way, dir, pal }
export function swing(type, M, b) {
  const H = HANDS[type], { x, z, y, f, dir } = b, c = Math.cos(f), s = Math.sin(f), pal = b.pal || H.pal, low = onGround(x + c, z + s, y);
  if (b.way === 'above') { slam(type, M, b); return; }
  if (M.upright) {
    if (M.r) { slam(type, M, b); return; }                          // the axe's last word
    const L = b.range * 0.62;                                        // the sword's: a furrow split in the ground, and what was in it thrown along it
    if (low) { Scars.add(GROOVE, x + c * (0.5 + L), z + s * (0.5 + L), f, L, 0.2, 1); Scars.add(CRACKS, x + c * b.range * 0.95, z + s * b.range * 0.95, f, 0.7, 0.7, 0.55); }
    for (let i = 0; i < 4; i++) kickUp(x + c * (0.9 + i * 0.5), z + s * (0.9 + i * 0.5), y, f + (i % 2 ? 0.7 : -0.7), 1, 4.5, 0.22 + i * 0.03, 0.3);
    if (low) Shards.throw('rock', x + c * b.range * 0.9, y + 0.1, z + s * b.range * 0.9, 4, { ang: f, spread: 0.9, speed: 5, up: 5, size: 0.5 });
    FX.shake(0.3); FX.kick(f, 0.22);
    return;
  }
  if (type === 'fists') {
    const h = y + 1.35, X = x + c * 0.95, Z = z + s * 0.95, air = pal === 'ire' ? 'gust' : pal;          // (gauntlets strike in their own colour)
    if (M.fin) { FX.gust(X, y + 0.9, Z, 0, 1, 0, 0.75, air, { vy: 7, dur: 0.26 }); FX.dust(x, z, 5, y + 0.1, 2.5); }
    else { FX.cut(X + c * 0.15, h, Z + s * 0.15, c, 0, s, 1.15, air, { wide: 0.16, dur: 0.12, grow: 1.5 }); FX.gust(X + c * 0.35, h, Z + s * 0.35, c, 0, s, 0.34, air, { vx: c * 4, vz: s * 4, dur: 0.16 }); }
    return;
  }
  if (M.anim === 'stab' || M.anim === 'xThrust') {
    const big = M.anim === 'xThrust', h = y + 1.3, L = b.range;
    FX.cut(x + c * L * 0.72, h, z + s * L * 0.72, c, 0, s, L * (big ? 1.5 : 1.05), pal, { wide: big ? 0.15 : 0.13, dur: big ? 0.22 : 0.13, grow: 1.7 });
    for (const k of big ? [-1, 1, -1.8, 1.8] : [-1, 1]) FX.cut(x + c * L * 0.6 - s * 0.16 * k, h + 0.1 * k, z + s * L * 0.6 + c * 0.16 * k, c, 0, s, L * 0.6, pal, { wide: 0.05, dur: 0.13, delay: 0.015 * Math.abs(k), grow: 1.9 });
    if (big) { FX.gust(x + c * L * 0.85, h, z + s * L * 0.85, c, 0, s, 0.55, 'gust', { vx: c * 6, vz: s * 6 }); kickUp(x - c * 0.3, z - s * 0.3, y, f + Math.PI, 4, 4, 0.2); if (low) Scars.add(TROUGH, x - c * 0.4, z - s * 0.4, f, 1, 0.22, 0.6); FX.kick(f, 0.16); }
    return;
  }
  // across: the point scores the ground at the end of its reach and drags sand with it
  const axe = type === 'axe', half = (M.arc || 2) * 0.5, end = f + half * dir;
  if (low) Scars.add(SWEEP, x, z, f, b.range * (axe ? 1.02 : 0.98), b.range * (axe ? 1.02 : 0.98), axe ? 1 : type === 'dagger' ? 0.55 : 0.8, half);
  for (let i = 0, n = axe ? 6 : type === 'dagger' ? 1 : 3; i < n; i++) { const a = f + half * dir * (i / n), r = b.range * 0.88; kickUp(x + Math.cos(a) * r, z + Math.sin(a) * r, y, a + (Math.PI / 2) * dir, 1, axe ? 6 : 4, axe ? 0.26 : 0.17, 0.25); }
  if (axe) { if (low) Shards.throw('rock', x + Math.cos(end) * b.range * 0.8, y + 0.15, z + Math.sin(end) * b.range * 0.8, 3, { ang: end + (Math.PI / 2) * dir, spread: 0.6, speed: 6, up: 3.5, size: 0.4 }); FX.kick(f + 0.8 * dir, 0.12); }
}
// A blow that ends in the ground: how much of the ground it takes with it depends on what came down.
function slam(type, M, b) {
  const { y } = b, c = Math.cos(b.f), s = Math.sin(b.f), axe = type === 'axe', bare = type === 'fists', X = M.r && !M.one ? b.cx + (b.way ? c * 0.6 : 0) : b.x + c * (type === 'dagger' ? 0.5 : 1.5), Z = M.r && !M.one ? b.cz + (b.way ? s * 0.6 : 0) : b.z + s * (type === 'dagger' ? 0.5 : 1.5);
  const k = axe ? 1.35 : bare ? 1 : type === 'dagger' ? 0.55 : 0.85, low = onGround(X, Z, y);
  if (low) {
    if (type === 'sword') Scars.add(GROOVE, X, Z, b.f, 1.7, 0.24, 1);
    Scars.add(CRATER, X, Z, b.f, 1.25 * k, 1.25 * k, 1); Scars.add(CRACKS, X, Z, b.f, 2.1 * k, 2.1 * k, 1);
    Shards.throw('rock', X, y + 0.1, Z, Math.round(10 * k), { spread: 3.1, speed: 6 * k, up: 7 * k, size: 0.55 + 0.25 * k });
  }
  FX.ring(X, Z, 0.3, Math.max(b.R || 0, 1.6 * k), 0.24, { y });
  // it rolls away along the ground on every side: whoever stands in the middle of it can still be seen
  for (let i = 0, n = Math.round(9 * k); i < n; i++) { const a = (i / n) * TAU + rand(-0.25, 0.25), q = rand(0.8, 1.15); FX.smoke(X + Math.cos(a) * 0.9 * k, y + 0.12, Z + Math.sin(a) * 0.9 * k, 0.25 * k * q, rand(0.3, 0.5), { pal: 'dust', vx: Math.cos(a) * 8.5 * k * q, vz: Math.sin(a) * 8.5 * k * q, vy: rand(0.3, 1.4), drag: 5, rise: 0.6, h: 0.2 }); }
  FX.spray(X, y + 0.35, Z, 2.1 * k, 'white', { n: 15, dur: 0.17 });
  FX.shake(axe ? 0.75 : 0.4); FX.kick(b.f, axe ? 0.4 : 0.25); if (axe) rumble(0.5, 0.8, 130);
}

// ---- the others ----
// Something heavy comes down at (x, z): a maul, a beast out of the air, a worm out of the ground. r: how wide it is felt
export function pound(x, z, y, r, o = {}) {
  const k = r / 2.6, a = rand(0, TAU);
  if (onGround(x, z, y)) {
    Scars.add(CRATER, x, z, a, r * 0.62, r * 0.62, 1); Scars.add(CRACKS, x, z, a, r * 1.05, r * 1.05, 1);
    Shards.throw('rock', x, y + 0.15, z, Math.round(8 * k + 4), { spread: 3.1, speed: 5 + 2 * k, up: 7 + 2 * k, size: 0.55 + 0.25 * k });
  }
  FX.ring(x, z, 0.4, r, 0.28, { y });
  for (let i = 0, n = Math.round(9 * Math.min(1.8, k)) + 2; i < n; i++) { const b = (i / n) * TAU + rand(-0.25, 0.25), q = rand(0.8, 1.2); FX.smoke(x + Math.cos(b) * r * 0.35, y + 0.15, z + Math.sin(b) * r * 0.35, 0.3 * Math.sqrt(k) * q, rand(0.34, 0.6), { pal: 'dust', vx: Math.cos(b) * 3.6 * r * q, vz: Math.sin(b) * 3.6 * r * q, vy: rand(0.3, 1.8), drag: 5, rise: 0.6, h: 0.25 }); }
  if (!o.soft) FX.spray(x, y + 0.4, z, r * 0.95, o.pal || 'white', { n: 17, dur: 0.18 });
}
// A blow of an enemy's: the paint of its weapon in the colour of the enemy, and the same wounds in the ground as anyone's.
export function foeSwing(e, anim, reach, arc, dir) {
  const type = e.def.arms || (anim === 'punch' || anim === 'kick' ? 'fists' : e.boss || e.def.poise ? 'axe' : 'sword');
  swing(HANDS[type] ? type : 'sword', { anim, arc, upright: false }, { x: e.x, z: e.z, y: e.y, f: e.facing, range: reach, dir, pal: 'ire' });
}
// Three claws, one after another through the same air
export function rake(e, reach, arc, dir) {
  for (let i = 0; i < 3; i++) FX.slash(e.x, e.y + 0.75 + i * 0.32, e.z, e.facing, reach * (1 - i * 0.1), arc, { dir, foe: !e.tamed, dur: 0.17 + i * 0.02, inner: 0.74, tilt: -0.35, rag: 0.4 });
  const c = Math.cos(e.facing), s = Math.sin(e.facing), x = e.x + c * reach * 0.72, z = e.z + s * reach * 0.72;
  if (onGround(x, z, e.y)) Scars.add(CLAWS, x, z, e.facing + (Math.PI / 2) * dir, 0.95, 0.5, 1);
  kickUp(x, z, e.y, e.facing + 1.1 * dir, 4, 5, 0.22);
}
// Whoever walks leaves a trail: soles, pads, or the long furrow of something that swims in the ground.
export function track(e, dt) {
  if (!e.grounded || !dt || e.def.trail === null) return;
  const dx = e.x - (e.tx ?? e.x), dz = e.z - (e.tz ?? e.z), far = Math.hypot(dx, dz), T = e.def.trail || (e.rig ? 'sole' : null);
  if (e.tx === undefined || far > 3) { e.tx = e.x; e.tz = e.z; return; }
  if (!T) return;
  const k = e.rig ? e.rig.scale : e.size, step = T === 'furrow' ? 0.5 : (T === 'paw' ? 0.62 : 0.72) * k;
  if (far < step) return;
  const h = Math.atan2(dz, dx), f = e.foot = -(e.foot || 1);
  if (T === 'furrow') Scars.add(TROUGH, e.x - dx / 2, e.z - dz / 2, h, far * 0.8, 0.62 * k, 1);
  else { const w = (T === 'paw' ? 0.42 : 0.17) * k * f; Scars.add(T === 'paw' ? PAW : PRINT, e.x - Math.sin(h) * w, e.z + Math.cos(h) * w, h, (T === 'paw' ? 0.32 : 0.25) * k, (T === 'paw' ? 0.32 : 0.12) * k, Math.min(1, 0.75 * k)); }
  if (k > 1.5 && T === 'sole') { kickUp(e.x, e.z, e.y, h, 2, 2, 0.16, 3); }
  e.tx = e.x; e.tz = e.z;
}

// ---- what a shot leaves behind it ----
export function hole(x, z, y, r = 0.5, ang = 0) { if (onGround(x, z, y)) { Scars.add(SOOT, x, z, ang, r, r, 0.9); Scars.add(CRACKS, x, z, ang, r * 0.9, r * 0.9, 0.7); } }
export { Scars, PRINT, TROUGH, SOOT, CRATER, CRACKS, GROOVE };
