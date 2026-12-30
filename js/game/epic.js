// What the modifier of an epic weapon does (the weapons themselves: EPICS in items/weapons.js).
//
//   Epic.struck   a blow of the weapon itself has landed
//   Epic.shot     one of its shots, or the spear, has hit someone or come down
//   Epic.steer    keeps a hunting bolt on its prey, once a frame
//   Epic.update   whatever is still to come: shadows of blows, ground splitting open, lightning that lingers

import { seenX, seenY } from '../core/gfx.js';
import { G } from '../state.js';
import { ACCENT, RAMP } from '../config.js';
import { angDiff, clamp, rand } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { Terrain } from '../world/terrain.js';
import { hitEnemiesInCircle, nearestEnemy, beyond } from './combat.js';
import { FirePools } from './items.js';
import { sicken, cloud } from './poison.js';
import { foeSwing } from './strikes.js';

const later = [], bolts = [];
const after = (t, fn) => later.push({ t, fn });
const body = (e) => e.proxy || e;                            // the worm is hit in one of its parts, and suffers as a whole
const mid = (e) => (e.y || 0) + (e.height || 2) * 0.55;

// ---- states an enemy can be put in; they run down in Enemy.update ----
export function ignite(e, dps, dur = 3) {
  const b = body(e);
  if (!b.alive || b.tamed) return;
  if (!(b.burnT > 0)) { FX.flames(e.x, e.y + 0.4, e.z, e.r * 0.8, 4, 1.1, 0.5); Audio.play('fire'); }
  b.burnT = Math.max(b.burnT || 0, dur); b.burnDps = Math.max(b.burnT > 0 ? b.burnDps || 0 : 0, dps); b.burnAt = e;
}
export function numb(e, dur = 2.6) {
  const b = body(e);
  if (!b.alive || b.tamed) return;
  if (!(b.numbT > 0)) FX.text(e.x, e.y + (e.height || 2) + 0.4, e.z, 'STILLED', 'dim');
  b.numbT = Math.max(b.numbT || 0, b.boss ? dur * 0.5 : dur);
}

// ---- lightning: a crooked line that jumps about for a moment ----
function lightning(x0, y0, z0, x1, y1, z1, dur = 0.16) {
  bolts.push({ a: [x0, y0, z0], b: [x1, y1, z1], t: dur, dur, seed: rand(0, 9) });
  FX.star(x1, y1, z1, 0.7, 'las', { dur: 0.1, points: 7 });
  FX.light(x1, y1 + 0.3, z1, { color: ACCENT.las.core, r: 4.5, power: 1.8, dur: 0.2 });
  FX.sparks(x1, y1, z1, 5, undefined, undefined, RAMP.las);
}
function drawBolt(b) {
  const n = 6, P = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n, j = Math.sin(k * Math.PI) * 0.42;
    P.push([b.a[0] + (b.b[0] - b.a[0]) * k + rand(-j, j), b.a[1] + (b.b[1] - b.a[1]) * k + rand(-j, j), b.a[2] + (b.b[2] - b.a[2]) * k + rand(-j, j)]);
  }
  for (let i = 1; i <= n; i++) {
    const p = P[i], q = P[i - 1], dx = p[0] - q[0], dy = p[1] - q[1], dz = p[2] - q[2], sx = seenX(dx, dz), sy = seenY(dx, dy, dz);
    FX.tail(p[0], p[1], p[2], dx, dy, dz, Math.hypot(sx, sy) * 1.25 + 0.05, 0.34 * (b.t / b.dur) + 0.12, 'las', b.seed + i);
  }
}
// from one foe to the nearest others
function leap(from, dmg, n, reach = 6) {
  const done = new Set([body(from)]);
  let at = from;
  for (let k = 0; k < n; k++) {
    let next = null, bd = reach;
    for (const e of G.enemies) { if (!e.alive || e.untargetable || done.has(body(e))) continue; const d = Math.hypot(e.x - at.x, e.z - at.z) - e.r; if (d < bd) { bd = d; next = e; } }
    if (!next) break;
    done.add(body(next));
    lightning(at.x, mid(at), at.z, next.x, mid(next), next.z);
    next.hurt(dmg, { src: 'storm', fromX: at.x, fromZ: at.z, kb: 2, stun: 0.15 });
    at = next;
  }
  if (at !== from) Audio.play('arc');
  return at !== from;
}

// ---- the ground bursts open at a point ----
function erupt(x, z, r, dmg) {
  const y = Terrain.heightAt(x, z);
  if (y < -3 || beyond(x, z, 0.4) > 0) return;
  hitEnemiesInCircle(x, z, r, dmg, { src: 'quake', way: 'below', kb: 6, stun: 0.5 });
  FX.ring(x, z, 0.2, r, 0.28, { y, color: ACCENT.gold.core }); FX.debris(x, y + 0.2, z, 6, [0.25, 0.7]); FX.dust(x, z, 7, y + 0.1, 3.4);
  FX.scorch(x, y, z, r * 0.6, { pal: 'gold', dur: 2.6, heat: 0.9 });
  FX.shake(0.22); Audio.play('thunk');
}
function fault(p, ang, dmg, n = 4) {
  for (let k = 0; k < n; k++) after(0.05 + k * 0.075, () => erupt(p.x0 + Math.cos(ang) * (2.6 + k * 1.75), p.z0 + Math.sin(ang) * (2.6 + k * 1.75), 1.35, dmg));
}

// a burst where a bolt strikes. `but`: whoever took the bolt itself
function burstAt(x, y, z, r, dmg, but = null) {
  const gy = Terrain.heightAt(x, z);
  FX.fireball(x, Math.max(y, gy + 0.2), z, r, { floorY: gy, scorch: gy > -3 ? () => Terrain.heightAt(x, z) : false, soot: false });
  FX.shake(0.3); Audio.play('explode', 1.35);
  hitEnemiesInCircle(x, z, r, dmg, { kb: 8, falloff: true, stun: 0.25, src: 'blast', skip: but ? new Set([but, body(but)]) : null });
}

// Covered in dust, whoever it is, they are nobody's friend: up to three of those about them turn on them, one after another
function strife(e, dmg) {
  const b = body(e); puffs(e); if (!b.alive) return;
  const by = G.enemies.filter((q) => q !== e && q.alive && !q.untargetable && !q.asleep && body(q) !== b && !(q.downT > 0) && Math.hypot(q.x - e.x, q.z - e.z) < 5.2 + q.r).slice(0, 3); if (!by.length) return; FX.text(e.x, e.y + (e.height || 2) + 0.5, e.z, 'STRIFE', 'word');
  by.forEach((q, i) => after(0.24 + i * 0.16, () => { if (!q.alive || !b.alive) return; const a = Math.atan2(e.z - q.z, e.x - q.x); q.facing = a; foeSwing(q, 'slash', Math.hypot(e.x - q.x, e.z - q.z) + 0.6, 1.4, i % 2 ? 1 : -1); Audio.play('swing'); e.hurt(dmg * 0.55, { fromX: q.x, fromZ: q.z, kb: 4, stun: 0.25, src: 'claw' }); }));
}
const puffs = (e) => { for (let i = 0; i < 9; i++) FX.smoke(e.x + rand(-0.5, 0.5), mid(e) + rand(-0.6, 0.8), e.z + rand(-0.5, 0.5), rand(0.2, 0.34), rand(0.5, 0.9), { pal: 'worm', vx: rand(-1, 1), vz: rand(-1, 1), vy: rand(0.4, 1.6), grow: 1.9 }); };

export const Epic = {
  // p: the gladiator. hits: whom the blow caught. b: { dmg, ang, big (a finisher, or a blow from above or below), down (one that comes down on
  // the ground), x, z, again (strikes the same blow at a share of its weight; none for a slide) }
  struck(p, E, hits, b) {
    const mod = E.mod;
    if (mod === 'quake') { if (b.down) fault({ x0: b.x, z0: b.z }, b.ang, b.dmg * 0.42); return; }
    if (mod === 'furnace') { if (b.down) { FirePools.add(b.x, b.z, 2.1, 3, 'player', 'fire', 9); FX.firewash(b.x, Terrain.heightAt(b.x, b.z), b.z, 2.1); Audio.play('furnace'); } else for (const e of hits) ignite(e, 7, 1.6); return; }
    if (mod === 'echo') { if (b.again) after(0.17, () => b.again(0.5)); return; }
    if (mod === 'venom') {                                     // out of the vials on the back of the hands: the last blow of a chain breaks one open, and so does a blow from above
      for (const e of hits) sicken(e, b.big ? 9 : 6, 4);
      if (b.down) { const t = hits[0], x = t ? t.x : b.x + Math.cos(b.ang) * 0.9, z = t ? t.z : b.z + Math.sin(b.ang) * 0.9; cloud(x, z, { mine: true, r: 2.1, dur: 2.6, dps: 9, y: Terrain.heightAt(x, z) > -3 ? undefined : p.y }); }
      return;
    }
    if (!hits.length) return;
    // every third time it was really two
    if (mod === 'twice') { p.sightN = (p.sightN || 0) + 1; if (p.sightN % 3 === 0 && b.again) { const e = hits[0]; after(0.11, () => { b.again(1); if (e.alive) { FX.text(e.x, e.y + (e.height || 2) + 0.5, e.z, 'TWICE', 'dim'); FX.star(e.x, mid(e), e.z, 1.1, 'high', { dur: 0.12, points: 9 }); } }); } return; }
    if (mod === 'strife') { if (b.big || b.down) for (const e of hits) strife(e, b.dmg); return; }
    if (mod === 'thunder') { if (b.big) Epic.thunder(hits[0].x, hits[0].z, hits[0], b.dmg * 0.7); return; }      // its thrust, and its fall from above
    if (mod === 'hurl') { for (const e of hits) { const q = body(e); if (!q.alive || q.boss || e !== q) continue; const k = Math.min(b.big ? 27 : 17, (b.big ? 46 : 30) / Math.max(1, q.mass * 0.55)), a = b.down && !b.stab ? Math.atan2(q.z - p.z, q.x - p.x) : b.ang; q.kx = Math.cos(a) * k; q.kz = Math.sin(a) * k; q.flung = { dmg: b.dmg * (b.big ? 0.6 : 0.45), but: null }; FX.gust(q.x, mid(q), q.z, Math.cos(a), 0, Math.sin(a), 1.1, 'vita', { dur: 0.24 }); } return; }
    if (mod === 'ember') for (const e of hits) ignite(e, b.big ? 12 : 8, 3);
    else if (mod === 'fester') for (const e of hits) sicken(e, b.big ? 6 : 3, 4.5, { adds: true, most: 18, leaps: true });          // each cut goes deeper into the last
    else if (mod === 'storm') { if (b.big || !(p.stormT > 0)) { p.stormT = 0.3; leap(hits[0], b.dmg * (b.big ? 0.6 : 0.5), b.big ? 4 : 2); } }
    else if (mod === 'leech' && p.hp < p.maxHp) {
      const n = Math.min(b.big ? 5 : 2, 1 + b.dmg * 0.05);
      p.heal(n);
      for (let k = 0; k < 5; k++) FX.spawn(hits[0].x, mid(hits[0]), hits[0].z, (p.x - hits[0].x) * 3 + rand(-1, 1), rand(1, 3), (p.z - hits[0].z) * 3 + rand(-1, 1), 0.34, 0.12, 1, 5, p.y, ACCENT.vita.core, ACCENT.vita.mid);
    }
  },
  // out of a clear sky, onto whoever was struck (or the bare ground), and all those about them
  thunder(x, z, e, dmg) {
    const y = Terrain.heightAt(x, z);
    if (y < -3) return;
    lightning(x + rand(-2, 2), y + 13, z + rand(-2, 2), x, e ? mid(e) : y + 0.1, z, 0.24);
    hitEnemiesInCircle(x, z, 2.4, dmg, { src: 'storm', kb: 5, stun: 0.5 });
    FX.ring(x, z, 0.3, 2.4, 0.3, { y, color: ACCENT.las.core }); FX.scorch(x, y, z, 1.3, { pal: 'las', dur: 3 }); FX.shake(0.3); FX.flash(0.05, '#c8f8ff'); Audio.play('explode', 1.7);
  },
  // q: the projectile. e: whom it hit, or null where it came to rest
  shot(q, e) {
    const mod = q.epic.mod;
    if (mod === 'thunder') Epic.thunder(e ? e.x : q.x, e ? e.z : q.z, e, q.dmg * 0.55);
    else if (mod === 'leech' || mod === 'storm' || mod === 'fester') { if (e) Epic.struck(G.player, q.epic, [e], { dmg: q.dmg, big: true }); }
    else if (mod === 'breath') { if (Terrain.heightAt(q.x, q.z) > -3) cloud(q.x, q.z, { mine: true, r: 2.3, dur: 4.2, dps: 11 }); if (e) sicken(e, 11, 3); }
    else if (mod === 'burst') burstAt(q.x, q.y, q.z, 2.4, q.dmg * 0.6, e);
    else if (mod === 'stasis' && e) numb(e);
    else if (mod === 'split' && e && !q.shard) return [-0.6, 0.6];          // items.js looses the two halves
    return null;
  },
  // a bolt of the Swarm turns after whoever is nearest its way
  steer(q, dt) {
    if (q.t < 0.05) return;
    const ang = Math.atan2(q.vz, q.vx), sp = Math.hypot(q.vx, q.vz), e = q.prey && q.prey.alive && !q.prey.untargetable ? q.prey : (q.prey = nearestEnemy(q.x, q.z, 13, ang, 1.5));
    if (!e || q.hit.has(e)) return;
    const to = ang + clamp(angDiff(ang, Math.atan2(e.z - q.z, e.x - q.x)), -9 * dt, 9 * dt), d = Math.hypot(e.x - q.x, e.z - q.z);
    q.vx = Math.cos(to) * sp; q.vz = Math.sin(to) * sp;
    q.vy += (((mid(e) - q.y) / Math.max(0.06, d / sp)) - q.vy) * Math.min(1, dt * 10);
  },
  update(dt) {
    if (G.player) G.player.stormT -= dt;
    for (let i = later.length - 1; i >= 0; i--) if ((later[i].t -= dt) <= 0) { const { fn } = later[i]; later.splice(i, 1); fn(); }
    for (let i = bolts.length - 1; i >= 0; i--) { if (dt > 0) drawBolt(bolts[i]); if ((bolts[i].t -= dt) <= 0) bolts.splice(i, 1); }
  },
  clear() { later.length = bolts.length = 0; },
};

// a weapon that glows sheds a little of its light: called while one is in the hand
export function shimmer(E, x, y, z, dt) {
  if (Math.random() < dt * 9) FX.spawn(x + rand(-0.12, 0.12), y + rand(-0.1, 0.25), z + rand(-0.12, 0.12), rand(-0.3, 0.3), rand(0.4, 1.3), rand(-0.3, 0.3), rand(0.25, 0.5), rand(0.05, 0.09), 1, -0.6, y - 3, E.acc.core, E.acc.deep);
}
