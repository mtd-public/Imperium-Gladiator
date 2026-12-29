// The Most High, first of the Dust Masters, who has breathed nothing else for so long that they float in it (the Retort, the Gyre).
//
//   In the glass   it walks on four legs and turns slowly. From the front the glass holds; from the sides and from behind it cracks, pane by
//                  pane. It stamps, it sweeps with the ladle and leaves dust behind, and it has a hook on a chain.
//   Out of it      they float. Whoever sees double sees four of them. Only one has a shadow, and only one drips.
//   The worms      the drain opens, the dust comes in from the walls. Now nobody sober can see them at all: only the shadow is there. So one
//                  has to be high enough to see them, and not so high that there are three of them again.

import { THREE, gfx, MAT, disposeTree } from '../core/gfx.js';
import { G } from '../state.js';
import { DUSTY, HIGH, RAMP } from '../config.js';
import { TAU, angDiff, chance, clamp, clamp01, damp, lerp, rand, smooth } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { rumble } from '../core/input.js';
import { Shards } from '../world/props.js';
import { byId } from '../world/gyremap.js';
import { makeRetort, makeBody, makeTide, FEET } from '../actors/highest.js';
import { TYPES, spawnEnemy } from './enemy.js';
import { hurtPlayerArc, hurtPlayerCircle, moveEntity } from './combat.js';
import { foeSwing, pound } from './strikes.js';
import { shockwave } from './hazards.js';
import { High, puff } from './haze.js';
import { flask } from './dustfolk.js';
import { UI } from '../ui/ui.js';

const S = 0.94, FREE = 1.24, LOW = -2.3, HALF = Math.PI / 2, near = () => G.player.mount || G.player;
const NOBODY = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });          // seen by nobody, and it casts a shadow all the same
const room = (e) => { const D = byId.retort.D; return Math.hypot(e.x - D[0], e.z - D[1]) < 22 ? { x: D[0], z: D[1], r: D[2] } : { x: e.home.x, z: e.home.z, r: 12 }; };
const inside = (M, x, z, r) => { const d = Math.hypot(x - M.x, z - M.z); return d > r ? [M.x + ((x - M.x) / d) * r, M.z + ((z - M.z) / d) * r] : [x, z]; };
const ang = (e) => Math.atan2(near().z - e.z, near().x - e.x), far = (e) => Math.hypot(near().x - e.x, near().z - e.z);
const fair = (e, o = {}) => ({ y: e.y, attacker: e, src: 'melee', ...o });

// ================================================================ in the glass
const paneOf = (e, o) => { if (o.fromX === undefined) return 0; const d = angDiff(e.facing, Math.atan2(o.fromZ - e.z, o.fromX - e.x)); return Math.abs(d) < 0.95 ? 0 : Math.abs(d) > 2.3 ? 2 : d < 0 ? 1 : 3; };
function crack(e, i) {
  const T = e.T, a = e.facing + [0, -HALF, Math.PI, HALF][i], x = e.x + Math.cos(a) * 1.3, z = e.z + Math.sin(a) * 1.3; T.panes[i].visible = false; e.gone = (e.gone || 0) + 1;
  Shards.throw('glass', x, e.y + 3, z, 14, { ang: a, speed: 7, y0: e.y }); FX.star(x, e.y + 3, z, 2.4, 'worm', { dur: 0.16, points: 13 }); FX.burst(x, e.y + 3, z, { n: 22, speed: 6, up: 5, size: 0.2, life: 0.8, grav: 13, ramp: RAMP.worm });
  puff(e.x + Math.cos(a) * 3, e.z + Math.sin(a) * 3, { y: e.y, r: 2.3, dur: 4 }); Audio.play('break'); Audio.play('hiss'); FX.shake(0.6); FX.text(e.x, e.y + 6, e.z, ['', 'A PANE IS GONE', 'A PANE IS GONE', 'A PANE IS GONE'][i], 'word');
  if (e.atk && !e.atk.struck) e.endAttack(0.6); e.stunT = Math.max(e.stunT, 1.5);
}
const STAND = {
  // one of the two forelegs, whichever is nearer
  stamp(e, again = 0) {
    const t = near(), w = again ? 0.52 : 0.74, L = e.T.legs, side = angDiff(e.facing, ang(e)) < 0 ? L[0] : L[3], d = clamp(far(e), 1.8, 4.9), a = ang(e), x = e.x + Math.cos(a) * d + clamp(t.vx || t.moveX || 0, -5, 5) * 0.18, z = e.z + Math.sin(a) * d + clamp(t.vz || t.moveZ || 0, -5, 5) * 0.18;
    side.held = { x, z, x0: side.wx, z0: side.wz, k: 0 };
    e.startAttack({ anim: 'stamp', windup: w, recover: 0.55, cd: again ? 0.9 : 0.12, tele: FX.teleCircle(x, z, 1.7, w, { y: e.y }), during(en, dt, k) { side.held.k = k; },
      strike(en) { side.held.k = 1.001; pound(x, z, en.y, 1.9, { pal: 'ire' }); FX.shake(0.5); Audio.play('stomp'); rumble(0.3, 0.5, 100); hurtPlayerCircle(x, z, 1.7, 17 * en.dmgMul, fair(en, { kb: 11, ground: true, height: 1 })); if (!again && en.hp < en.maxHp * 0.85) en.line = [['stamp', 1]]; },
      after(en, dt, k) { if (k > 0.4) side.held = null; } });
  },
  ladle(e) {
    const w = 0.98, reach = 5.1, arc = 3.0;
    e.startAttack({ anim: 'ladle', windup: w, recover: 0.8, cd: 1.1, track: 1.2, tele: FX.teleCone(e.x, e.z, e.facing, arc, reach, w, { follow: e, followAng: true, y: e.y }),
      strike(en) { Audio.play('heavySwing'); foeSwing(en, 'slash', reach, arc, 1); hurtPlayerArc(en.x, en.z, en.facing, reach, arc, 16 * en.dmgMul, fair(en, { kb: 15 })); for (let i = 0; i < 4; i++) { const a = en.facing - 1.2 + i * 0.8, [x, z] = inside(room(en), en.x + Math.cos(a) * 4, en.z + Math.sin(a) * 4, room(en).r - 1); puff(x, z, { y: en.y, r: 1.7, dur: 4.6, quiet: i > 0 }); } } });
  },
  hook(e) {
    const w = 0.86, L = 11, half = 0.62;
    e.startAttack({ anim: 'hook', windup: w, recover: 0.95, cd: 0.5, track: 3.4, tele: FX.teleLine(e.x, e.z, e.facing, L, half * 2, w, { follow: e, followAng: true, y: e.y }), during(en, dt, k) { en.atk.track = k > 0.72 ? 0 : 3.4; },
      strike(en) {
        const p = G.player, c = Math.cos(en.facing), s = Math.sin(en.facing), dx = p.x - en.x, dz = p.z - en.z, u = dx * c + dz * s, v = Math.abs(dz * c - dx * s); en.atk.L = L; Audio.play('throw'); Audio.play('clang');
        if (!(u > 1 && u < L && v < half + 0.42) || p.mount) return; en.atk.L = u; if (!p.hurt(8 * en.dmgMul, fair(en, { fromX: en.x, fromZ: en.z, kb: 0 }))) return;
        p.caught = { by: en, near: 3.1, t: 0 }; FX.text(p.x, p.y + 2.8, p.z, 'CAUGHT', 'word'); en.line = [['stamp', 1]]; en.atk.recover = 0.7; en.atk.got = true;
      },
      after(en, dt, k) { const q = en.atk; en.out = q.got ? Math.max(0, far(en) - 1.9) * (k < 0.8 ? 1 : 0) : q.L * Math.sin(Math.min(1, k * 1.25) * Math.PI) ** 0.6 / S; } });
  },
  // for whoever stays behind it: it lets off steam
  vent(e) {
    const w = 0.9, a = e.facing + Math.PI, x = e.x + Math.cos(a) * 2.5, z = e.z + Math.sin(a) * 2.5;
    e.startAttack({ anim: 'vent', windup: w, recover: 0.5, cd: 1, tele: FX.teleCircle(x, z, 2.1, w, { y: e.y }), strike(en) { puff(x, z, { y: en.y, r: 2.1, dur: 2.6 }); Audio.play('hiss'); FX.shake(0.3); if (hurtPlayerCircle(x, z, 2.1, 12 * en.dmgMul, fair(en, { kb: 13, height: 2 }))) High.dose(0.2); } });
  },
};
function walk(e, dt) {
  const d = far(e), a = ang(e), off = Math.abs(angDiff(e.facing, a)); e.facing += clamp(angDiff(e.facing, a), -0.95 * dt, 0.95 * dt);
  if (d > 3.4) e.advance(e.speed * clamp01(1.4 - off * 0.5), dt); else if (d < 1.9) e.advance(e.speed * 0.6, dt, a + Math.PI);
  if (e.cd > 0) return;
  if (e.line.length) { const [m, ...q] = e.line.shift(); if (d < 6 && off < 1.5) STAND[m](e, ...q); return; }
  if (off > 1.75) { if (d < 4.6 && chance(0.5)) STAND.vent(e); else e.cd = 0.5; return; }
  const o = []; if (d < 5.4) o.push('stamp', 'stamp'); if (d < 5.6 && off < 1) o.push('ladle', 'ladle'); if (d > 4.6 && off < 0.35) o.push('hook', 'hook'); const pick = o.filter((m) => m !== e.last), m = (pick.length ? pick : o)[Math.floor(Math.random() * (pick.length || o.length))]; if (m) { e.last = m; STAND[m](e); }
}
// Four feet, put down one after another
function pace(e, dt) {
  const T = e.T, c = Math.cos(HALF - e.facing), s = Math.sin(HALF - e.facing), busy = T.legs.filter((l) => l.k < 1).length;
  T.legs.forEach((l, i) => {
    const lx = Math.sin(l.a) * FEET * S, lz = Math.cos(l.a) * FEET * S, rx = e.x + lx * c + lz * s, rz = e.z - lx * s + lz * c; if (l.wx === undefined) { l.wx = rx; l.wz = rz; l.wy = 0; }
    if (l.held) { const h = l.held, k = Math.min(1, h.k), u = smooth(clamp01(k * 1.25)); l.wx = lerp(h.x0, h.x, u); l.wz = lerp(h.z0, h.z, u); l.wy = h.k > 1 ? 0 : 2.5 * Math.sin(Math.min(1, k * 1.1) * HALF) * (k > 0.93 ? (1 - k) / 0.07 : 1); l.k = 1; }
    else if (l.k < 1) { l.k = Math.min(1, l.k + dt / 0.27); const u = smooth(l.k); l.wx = lerp(l.fx, rx + (e.vx || 0) * 0.12, u); l.wz = lerp(l.fz, rz + (e.vz || 0) * 0.12, u); l.wy = 0.75 * Math.sin(Math.PI * l.k); if (l.k >= 1) { l.wy = 0; if (e.seen !== false) { FX.dust(l.wx, l.wz, 3, e.y + 0.1, 2); Audio.play('step'); } } }
    else if (Math.hypot(l.wx - rx, l.wz - rz) > (T.legs[(i + 1) % 4].k < 1 || T.legs[(i + 3) % 4].k < 1 ? 1.7 : 0.7) && busy < 2) { l.k = 0; l.fx = l.wx; l.fz = l.wz; }
    const dx = l.wx - e.x, dz = l.wz - e.z; l.x = (dx * c - dz * s) / S; l.z = (dx * s + dz * c) / S; l.y = l.wy / S;
  });
}
function shatter(e) {
  const T = e.T; e.phase = 2; e.line = []; if (e.atk) e.endAttack(0.5); e.stunT = 0; for (const l of T.legs) l.held = null; if (G.player.caught && G.player.caught.by === e) G.player.caught = null;
  for (let i = 0; i < 4; i++) if (T.panes[i].visible) { const a = e.facing + [0, -HALF, Math.PI, HALF][i]; T.panes[i].visible = false; Shards.throw('glass', e.x + Math.cos(a), e.y + 3, e.z + Math.sin(a), 10, { ang: a, speed: 8, y0: e.y }); }
  FX.star(e.x, e.y + 3, e.z, 5, 'worm', { dur: 0.22, points: 15 }); FX.ring(e.x, e.z, 0.6, 9, 0.7, { y: e.y, color: DUSTY.core }); FX.burst(e.x, e.y + 3, e.z, { n: 40, speed: 9, up: 7, size: 0.24, life: 1, grav: 14, ramp: RAMP.worm }); FX.shake(1.1); Audio.play('break'); Audio.play('explode'); Audio.play('bossRoar'); G.slowmo = Math.max(G.slowmo, 0.7);
  for (let i = 0; i < 4; i++) { const a = e.facing + i * HALF; puff(e.x + Math.cos(a) * 2.6, e.z + Math.sin(a) * 2.6, { y: e.y, r: 2, dur: 3.4, quiet: i > 0 }); } if (far(e) < 7) High.dose(0.3);
  // what walked stays where it is, and falls in on itself
  T.hull.remove(T.body.root); T.parts.crown.castShadow = false; e.root.remove(T.root); e.wreck = { root: T.root, T, t: 0, y: e.y }; T.root.position.set(e.x, e.y, e.z); T.root.rotation.y = HALF - e.facing; gfx.scene.add(T.root);
  const B = e.B = makeBody(); B.root.scale.setScalar(FREE); B.root.position.y = LOW + 1; e.root.add(B.root); for (const m of B.meshes) m.userData.mat = m.material; e.meshes = B.meshes; e.r = 0.85; e.height = 3.2; e.flying = true; e.lift = 1; e.untargetable = true;
  e.startAttack({ anim: 'rise', windup: 1.5, recover: 0.3, cd: 0.2, strike(en) { en.untargetable = false; UI.toast('Out of the glass', 'Only one of them has a shadow'); blink(en, true); } });
}

// ================================================================ out of the glass
const likes = () => G.enemies.filter((q) => q.type === 'likeness' && q.alive);
function gust(x, y, z, k = 1) { for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; FX.smoke(x, y + 1.6, z, rand(0.24, 0.4) * k, rand(0.4, 0.8), { pal: 'high', vx: Math.cos(a) * 2.6, vz: Math.sin(a) * 2.6, vy: rand(-0.4, 1.8), grow: 2 }); } FX.star(x, y + 1.9, z, 1.8 * k, 'high', { dur: 0.16, points: 11 }); }
// Gone, and there again; and whoever sees double sees as many as there are places
function blink(e, first = false) {
  const n = e.phase === 3 ? 3 : 4, w = first ? 0.1 : 0.55;
  e.startAttack({ anim: 'gather', windup: w, recover: 0.7, cd: 0.4, strike(en) {
    const M = room(en), t = near(), a0 = rand(0, TAU), at = []; for (const q of likes()) q.die({ noLoot: true, noReward: true, still: true });
    for (let i = 0; i < n; i++) { const a = a0 + (i / n) * TAU; at.push(inside(M, t.x + Math.cos(a) * 6, t.z + Math.sin(a) * 6, M.r - 1.6)); }
    gust(en.x, en.y, en.z); const k = Math.floor(Math.random() * n); [en.x, en.z] = at[k]; en.facing = ang(en); en.sore = 0; en.since = 0; Audio.play('well'); if (en.phase === 2) High.breathe(0.1);
    if (High.see && (en.phase === 2 || High.open)) at.forEach(([x, z], i) => { if (i === k) return; const q = spawnEnemy('likeness', x, z, { silent: true }); q.of = en; q.facing = ang(q); gust(x, en.y, z, 0.7); }); gust(en.x, en.y, en.z, 0.8);
  } });
}
const FREED = {
  swipe(e) {
    const w = 0.6, reach = 3.3, arc = 2.6;
    e.startAttack({ anim: 'swipe', windup: w, recover: 0.6, cd: 0.8, track: 4, tele: FX.teleCone(e.x, e.z, e.facing, arc, reach, w, { follow: e, followAng: true, y: e.y }), strike(en) { Audio.play('heavySwing'); foeSwing(en, 'slash', reach, arc, 1); if (hurtPlayerArc(en.x, en.z, en.facing, reach, arc, 15 * en.dmgMul, fair(en, { kb: 13 }))) High.dose(0.12); } });
  },
  // what is thrown by those who are not there comes down as well, and is nothing
  cast(e) {
    const w = 0.72, n = e.phase === 3 ? 5 : 3, p = G.player;
    e.startAttack({ anim: 'cast', windup: w, recover: 0.55, cd: 1.2, track: 6, strike(en) {
      Audio.play('throw'); const M = room(en), lead = [clamp(p.moveX || 0, -6, 6) * 0.45, clamp(p.moveZ || 0, -6, 6) * 0.45];
      for (let i = 0; i < n; i++) { const a = rand(0, TAU) + i, r = i ? rand(1.6, 3.4) : 0, [x, z] = inside(M, p.x + lead[0] + Math.cos(a) * r, p.z + lead[1] + Math.sin(a) * r, M.r - 0.8); flask(en, en.x, en.y + 2.6, en.z, { x, z }, { T: 0.75 + i * 0.14, dmg: 9 * en.dmgMul, r: 1.5, dur: 2.6 }); }
      for (const q of likes()) { q.throwT = 0.5; const a = rand(0, TAU), [x, z] = inside(M, p.x + Math.cos(a) * 1.8, p.z + Math.sin(a) * 1.8, M.r - 0.8); FX.teleCircle(x, z, 1.35, 0.8, { y: en.y }); High.later(0.8, () => gust(x, en.y - 1.4, z, 0.5)); }
    } });
  },
  // up out of sight, and down on them; then they lie there for a moment
  fall(e) {
    const t = near(), w = 0.95, [x, z] = inside(room(e), t.x, t.z, room(e).r - 1.4), x0 = e.x, z0 = e.z;
    e.startAttack({ anim: 'fall', windup: w, recover: 1.7, cd: 0.7, tele: FX.teleCircle(x, z, 2.6, w, { y: e.y }), during(en, dt, k) { const u = smooth(clamp01(k * 1.2)); en.x = lerp(x0, x, u); en.z = lerp(z0, z, u); en.up = 3.2 * Math.sin(Math.min(1, k * 1.08) * HALF); },
      strike(en) { en.up = 0; en.prone = true; pound(x, z, en.y, 2.8, { pal: 'ire' }); FX.shake(0.8); Audio.play('heavyHit'); hurtPlayerCircle(x, z, 2.6, 21 * en.dmgMul, fair(en, { kb: 14, ground: true, height: 1.4 })); shockwave(x, z, 8.5, 8.5, 11 * en.dmgMul, { y: en.y }); }, after(en, dt, k) { if (k > 0.88) en.prone = false; } });
  },
};
function drift(e, dt) {
  const M = room(e), d = far(e), a = ang(e); e.since += dt; e.face(a, 4, dt); e.prone = false;
  const want = d > 6.6 ? a : d < 4.2 ? a + Math.PI : a + HALF * e.strafe, v = e.speed * (e.phase === 3 ? 1.5 : 1.2), m = { x: e.x, y: e.y, z: e.z, r: 0.8 }; if (moveEntity(m, Math.cos(want) * v * dt, Math.sin(want) * v * dt) || Math.hypot(m.x - M.x, m.z - M.z) > M.r - 1.4) e.strafe *= -1; [e.x, e.z] = inside(M, m.x, m.z, M.r - 1.3);
  if (e.phase === 3 && (e.wormT -= dt) < 0) { e.wormT = 8; if (G.enemies.filter((q) => q.type === 'straggler' && q.alive).length < 2) { const q = spawnEnemy('straggler', M.x, M.z, { silent: true, hpMul: 0.8, dmgMul: e.dmgMul }); q.worth = 0; for (let i = 0; i < 8; i++) FX.smoke(M.x + rand(-1, 1), e.y + 0.1, M.z + rand(-1, 1), rand(0.3, 0.5), 0.8, { pal: 'worm', vy: rand(2, 5), rise: -4, grow: 1.6 }); Audio.play('squelch'); } }
  if (e.cd > 0) return;
  if (e.sore > e.maxHp * 0.075 || e.since > 8.5) { blink(e); return; }
  if (d < 3.4) FREED.swipe(e); else if (e.phase === 3 && e.last !== 'fall' && chance(0.6)) { e.last = 'fall'; FREED.fall(e); } else { e.last = 'cast'; FREED.cast(e); }
}
function flood(e) { const M = room(e); High.tide = { x: M.x, z: M.z, r: M.r - 4 }; if (!e.bank) { e.bank = makeTide(M.r - 4.4, M.r); e.bank.position.set(M.x, e.y - 1.6, M.z); gfx.scene.add(e.bank); } }
function answer(e) {
  e.phase = 3; e.wormT = 0.6; for (const q of likes()) q.die({ noLoot: true, noReward: true }); const M = room(e);
  e.untargetable = true; e.startAttack({ anim: 'rise', windup: 1.7, recover: 0.4, cd: 0.4, strike(en) { en.untargetable = false; flood(en); UI.toast('The worms answer', 'Sober, you see no more of them than a shadow'); FX.shake(1); Audio.play('rumble'); Audio.play('brood'); FX.outburst(M.x, en.y + 0.1, M.z); en.since = 9; } });
}

// ================================================================ the picture
function pose(e, dt) {
  const B = e.B, k = e.atk, an = k && k.anim, u = k ? (k.struck ? 1 : clamp01(k.t / k.windup)) : 0, low = e.prone || e.downT > 0 || !e.alive;
  e.reach = damp(e.reach || 0, low ? 1 : an === 'cast' || an === 'swipe' ? (k.struck ? 0.1 : 0.4 + 1.5 * u) : an === 'rise' || an === 'gather' ? 1.6 : 0.8, 10, dt); B.set(e.reach, e.t * 1.6);
  e.tip = damp(e.tip || 0, low ? 1 : 0, low ? 9 : 4, dt); e.lift = damp(e.lift ?? 1, low ? 0 : 1, 5, dt);
  B.root.rotation.x = -1.25 * e.tip + (an === 'cast' && !k.struck ? -0.25 * u : 0) + 0.06 * Math.sin(e.t * 1.1); B.root.rotation.z = 0.07 * Math.sin(e.t * 0.8); B.root.position.y = lerp(LOW + 0.75 + 0.16 * Math.sin(e.t * 1.5), 0.62, e.tip) + (e.up || 0); B.root.position.z = 3.2 * e.tip;
  if (!an || an !== 'fall') e.up = damp(e.up || 0, 0, 8, dt);
  // the last of it: only for those who have had some
  const hid = e.alive && e.phase === 3 && !High.see && !(e.downT > 0) && !e.prone && !e.doomed; if (hid !== e.hid) { e.hid = hid; for (const m of e.meshes) { m.userData.mat = hid ? NOBODY : MAT.toon; m.material = m.userData.mat; } gust(e.x, e.y, e.z, 0.8); }
  if (e.alive && !(e.atk && e.atk.anim === 'rise')) e.untargetable = hid;
  if (e.seen !== false && chance(dt * (hid ? 7 : 16))) FX.smoke(e.x + rand(-0.4, 0.4), e.y + (hid ? 0.2 : rand(0.6, 2.4)), e.z + rand(-0.4, 0.4), rand(0.1, 0.2), rand(0.5, 0.9), { pal: 'worm', vy: -0.6, grow: 1.7 });
}
TYPES.highest = {
  id: 'highest', name: 'The Most High', r: 1.55, mass: 14, height: 4.6, hp: 1150, speed: 2.1, credits: 200, boss: true, giant: true, sap: 'worm', poise: true, kbMul: 0, unmoved: true, lastStand: true, noHop: true, wound: true, bleeds: 'worm', trail: null,
  build(e) { const T = e.T = makeRetort(); T.root.scale.setScalar(S); e.root.add(T.root); e.meshes = [...T.meshes]; },
  init(e) { e.home = { x: e.x, y: e.y, z: e.z }; e.phase = 1; e.line = []; e.last = ''; e.cracks = [0, 0, 0, 0]; e.out = 0; e.sore = 0; e.since = 0; e.turnL = 0; e.wormT = 2; },
  hurtMul(e, o) {
    if (e.phase > 1) return e.prone ? 1.4 : 1; const i = paneOf(e, o); if (!e.T.panes[i].visible) return 1.3; if (i) return 1;
    if (e.t - (e.rangT || -9) > 0.7) { e.rangT = e.t; const a = Math.atan2((o.fromZ ?? e.z) - e.z, (o.fromX ?? e.x) - e.x); Audio.play('clang'); FX.sparks(e.x + Math.cos(a) * 1.4, e.y + 2.2, e.z + Math.sin(a) * 1.4, 8, Math.cos(a), Math.sin(a), RAMP.worm); FX.text(e.x, e.y + 6, e.z, 'THE GLASS HOLDS', 'dim'); } return 0.35;
  },
  onHurt(e, dmg, o) { e.sore += dmg; if (e.phase === 1) { const i = paneOf(e, o); if (i && e.T.panes[i].visible && (e.cracks[i] += dmg) > e.maxHp * 0.085) crack(e, i); } },
  ai(e, dt) {
    e.cd -= dt; const h = e.hp / e.maxHp; if (e.phase === 1 && h < 0.6) { shatter(e); return; } if (e.phase === 2 && h < 0.27) { answer(e); return; }
    if (e.phase === 1) walk(e, dt); else drift(e, dt);
  },
  animate(e, dt) {
    const w = e.wreck; if (w) { w.t += dt; const k = smooth(clamp01(w.t / 0.9)); w.T.hull.position.y = -1.5 * k; w.T.hull.rotation.set(0.28 * k, 0, -0.2 * k); w.T.stand(); w.root.position.y = w.y - Math.max(0, w.t - 6) * 0.5; if (w.t > 14 && w.root.visible) w.root.visible = false; }
    if (e.bank) { const y = e.home.y - (High.tide ? 0 : 1.7); e.bank.position.y = damp(e.bank.position.y, y, High.tide ? 1.4 : 0.8, dt); if (High.tide && chance(dt * 9)) { const M = room(e), a = rand(0, TAU), r = M.r - rand(1, 4.4); FX.smoke(M.x + Math.cos(a) * r, e.home.y + 0.7, M.z + Math.sin(a) * r, rand(0.2, 0.4), rand(0.7, 1.2), { pal: 'worm', vy: rand(0.4, 1.4), vx: -Math.cos(a) * 1.2, vz: -Math.sin(a) * 1.2, grow: 2 }); } }
    if (e.phase > 1) { if (e.B) pose(e, dt); return; }
    const T = e.T, k = e.atk, u = k ? (k.struck ? 1 : clamp01(k.t / k.windup)) : 0, an = k && k.anim; if (dt > 0) pace(e, dt); T.hull.position.y = 0.1 * Math.sin(e.t * 1.6) - (e.stunT > 0 ? 0.35 : 0) - (an === 'vent' ? 0.3 * u * (k.struck ? 0 : 1) : 0); T.hull.rotation.z = e.stunT > 0 ? 0.08 * Math.sin(e.t * 20) : 0; T.stand(); T.light();
    // from behind it on the one side, round the front, to behind it on the other
    e.turnL = damp(e.turnL, an === 'ladle' ? (k.struck ? -2.6 : 0.9 * u) : 0, an === 'ladle' && k.struck ? 13 : 5, dt); T.parts.ladle.rotation.y = -e.turnL; if (!an || an !== 'hook') e.out = damp(e.out, 0, 12, dt); T.throwHook(e.out); T.body.root.position.y = 0.08 * Math.sin(e.t * 1.3); T.body.root.rotation.y = 0.12 * Math.sin(e.t * 0.7); T.body.set(0, 0);
    if (e.alive && e.seen !== false && chance(dt * 7)) { const a = e.facing + 2.4; FX.smoke(e.x + Math.cos(a) * 1.7, e.y + 1.8, e.z + Math.sin(a) * 1.7, rand(0.12, 0.24), rand(0.7, 1.2), { pal: 'worm', vy: rand(0.4, 1), grow: 2 }); }
  },
  onDown(e) { e.up = 0; e.prone = false; e.untargetable = false; for (const q of likes()) q.die({ noLoot: true, noReward: true }); High.tide = null; if (e.phase === 1) shatter(e), (e.atk = null); if (G.player.caught && G.player.caught.by === e) G.player.caught = null; },
  onUp(e) { e.sore = 0; e.since = 9; if (e.phase === 3) flood(e); Audio.play('bossRoar'); },
  // where the gladiator stands on them
  perch: (e) => ({ x: e.x + Math.cos(e.facing) * 0.5, y: e.y + 1.35, z: e.z + Math.sin(e.facing) * 0.5 }),
  onDeath(e) {
    High.tide = null; for (const q of likes()) q.die({ noLoot: true, noReward: true }); High.k = Math.min(High.k, 0.3); FX.shake(1); if (!e.slain) FX.flash(0.3); G.slowmo = 1.4; gust(e.x, e.y, e.z, 1.6); FX.ring(e.x, e.z, 0.5, 11, 1, { y: e.y, color: HIGH.core });
    FX.burst(e.x, e.y + 1.4, e.z, { n: 46, speed: 8, up: 9, size: 0.22, life: 1.2, grav: 11, ramp: RAMP.worm });
  },
  dispose(e) { if (e.bank) disposeTree(e.bank); if (e.wreck) disposeTree(e.wreck.root); High.tide = null; },
};
// One of those who are not there. It does what the other one does, a little late
TYPES.likeness = {
  id: 'likeness', name: 'The Most High', r: 0.85, mass: 8, height: 3.2, hp: 1, speed: 0, credits: 0, aside: true, nobody: true, unmoved: true, kbMul: 0, bleeds: 'high', cry: 'puff', trail: null, weight: 0.01, loot: () => ({}),
  build(e) { const B = e.B = makeBody(); B.root.scale.setScalar(FREE); e.root.add(B.root); for (const m of B.meshes) m.castShadow = false; e.meshes = B.meshes; }, init(e) { e.flying = e.noCollide = true; e.throwT = 0; e.t = rand(0, 9); },
  ai(e, dt) { e.face(ang(e), 4, dt); if (!High.see || !e.of || !e.of.alive) e.die({ noLoot: true, noReward: true, still: true }); },
  animate(e, dt) { const k = e.of && e.of.atk; e.throwT -= dt; e.reach = damp(e.reach || 0.8, k && (k.anim === 'cast' || k.anim === 'swipe') && !k.struck ? 1.8 : 0.8, 8, dt); e.B.set(e.reach, e.t * 1.6); e.B.root.position.y = LOW + 0.75 + 0.16 * Math.sin(e.t * 1.5); e.B.root.rotation.x = 0.06 * Math.sin(e.t * 1.1); },
  onDeath(e, o) { gust(e.x, e.y, e.z); e.root.visible = false; e.sink = 9; if (!o.still && !o.noReward) { High.dose(0.1); FX.text(e.x, e.y + 3.6, e.z, 'NOBODY', 'dim'); } },
};
