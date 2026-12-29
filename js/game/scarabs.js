// Goo Scarabs: a pack comes up out of the floor in a gout of goo and closes from every side at once. One of them is nothing;
// a dozen is a carpet with blades in it. They rear, light up and leap; whoever is bitten wades for a moment. When a shell breaks,
// what was in it runs out and lies there, and it is as slow to walk through as it looks.
// The Mother is the size of a cart. She charges, sheds young when she is hurt, and bursts into the last of them.

import { THREE } from '../core/gfx.js';
import { TYPES, spawnEnemy } from './enemy.js';
import { G } from '../state.js';
import { ACCENT, RAMP } from '../config.js';
import { damp, angDiff, rand, clamp, clamp01, chance, lerp, smooth, TAU } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { Terrain } from '../world/terrain.js';
import { Shards } from '../world/props.js';
import { hurtPlayerCircle } from './combat.js';
import { FirePools } from './items.js';
import { instance } from '../actors/rig.js';
import { scarabModel, SC_BODY, SC_LEGS } from '../actors/scarab.js';

let chirpT = 0;
const packOf = () => G.enemies.filter((e) => e.alive && e.type === 'scarab');

function build(e, k = 1) {
  const at = new THREE.Group(); at.scale.setScalar(k); e.root.add(at);
  const { J, mesh } = instance(scarabModel(), at);
  e.meshes.push(mesh);
  e.S = { J, gait: rand(0, 6), open: 0.1, openTo: 0.1, pitch: 0, roll: 0, jaw: 0.2, swell: 1, beat: rand(0, 6), legs: SC_LEGS.map((l, i) => ({ b: J['l' + i], s: l.s, off: (i % 2 ? Math.PI : 0) + (i >> 1) * 2.1 })) };
}

function animate(e, dt) {
  const S = e.S, J = S.J, sp = e.alive ? e.speedNow : 0, air = !e.grounded && e.alive;
  S.gait += dt * (6 + sp * 4.6 / e.size); S.beat += dt * (e.atk ? 16 : 5);
  const mov = clamp01(sp / 1.5);
  // the attack: it rears and opens, then shuts like a trap
  let open = 0.1 + 0.05 * Math.sin(S.beat * 0.6), pitch = 0, jaw = 0.25 + 0.12 * Math.sin(S.beat * 0.8), swell = 1 + 0.05 * Math.sin(S.beat);
  if (e.atk && !e.atk.struck) { const k = smooth(clamp01(e.atk.t / e.atk.windup * 1.4)); open = 0.1 + 0.75 * k; pitch = -0.5 * k; jaw = 0.25 + 0.8 * k; swell = 1 + 0.22 * k; }
  else if (e.atk && air) { open = 0.95; pitch = 0.1 - e.vy * 0.05; jaw = 0.9; }
  else if (e.stunT > 0) { open = 0.5; pitch = 0.15; }
  if (!e.alive) { open = 1.5; pitch = 0; swell = Math.max(0.01, 1 - e.deadT * 5); }
  if (!e.alive && e.def.small && e.deadT > 0.55) { const k = clamp01(1 - (e.deadT - 0.55) * 4); J.body.scale.setScalar(Math.max(0.01, k)); if (k <= 0) e.sink = 3; }      // an empty shell is swept away at once: there are always more
  const f = e.alive ? 16 : 22;
  S.open = damp(S.open, open, f, dt); S.pitch = damp(S.pitch, pitch, f, dt); S.jaw = damp(S.jaw, jaw, 18, dt); S.swell = damp(S.swell, swell, e.alive ? 14 : 30, dt);
  J.wL.rotation.set(S.open * 0.62, S.open * 0.35, -S.open * 0.6); J.wR.rotation.set(S.open * 0.62, -S.open * 0.35, S.open * 0.6);
  J.jL.rotation.y = S.jaw * 0.5; J.jR.rotation.y = -S.jaw * 0.5;
  J.sac.scale.setScalar(Math.max(0.01, S.swell));
  J.body.rotation.x = S.pitch; J.body.rotation.z = 0.07 * Math.sin(S.gait * 0.5) * mov;
  J.body.position.y = e.alive ? SC_BODY + 0.02 * Math.sin(S.gait) * mov + Math.max(0, -S.pitch) * 0.2 : damp(J.body.position.y, 0.12, 9, dt);
  J.head.rotation.x = -S.pitch * 0.5 + 0.05 * Math.sin(S.gait);
  for (const l of S.legs) {
    const q = Math.sin(S.gait + l.off), up = Math.max(0, Math.cos(S.gait + l.off));
    l.b.rotation.y = q * 0.5 * mov + (air ? 0.4 : 0); l.b.rotation.z = l.s * (up * 0.4 * mov + (air ? 0.7 : 0) + (e.alive ? 0 : 0.9));
  }
}

// a shell gives way: glass, goo in the air, goo on the ground
function burst(e, k) {
  const gy = Terrain.heightAt(e.x, e.z);
  FX.star(e.x, e.y + 0.35 * k, e.z, 0.7 * k, 'acid', { dur: 0.09, points: 8 });
  FX.burst(e.x, e.y + 0.3 * k, e.z, { n: Math.round(9 * k), speed: 5 + k, up: 5.5, size: 0.17 + 0.03 * k, life: 0.6, grav: 18, ramp: RAMP.acid, floorY: gy });
  Shards.throw('glass', e.x, e.y + 0.4 * k, e.z, 3 * k, { speed: 4.5, ang: e.slain ? Math.atan2(e.kz, e.kx) : undefined, spread: 1.4 });
  if (gy > -3) goo(e.x, e.z, rand(0.75, 0.95) * Math.sqrt(k), 3.4 + k * 0.5);
}
// no more than ten of these lie about: the oldest dries up first
function goo(x, z, r, dur) {
  const old = FirePools.list.filter((f) => f.kind === 'goo');
  if (old.length >= 10) old[0].t = Math.min(old[0].t, 0.3);
  FirePools.add(x, z, r, dur, 'foe', 'goo', 2);
}

// a pack comes up out of the floor around (x, z)
export function hatch(x, z, n, o = {}) {
  const gy = Terrain.heightAt(x, z); if (Terrain.deep && gy < -30) return [];          // she has gone down in the mire, and they with her
  FX.gore(x, gy + 0.3, z, 0.9); FX.dust(x, z, 8, gy + 0.1, 5); Audio.play('pop'); Audio.play('skitter');
  if (gy > -3) goo(x, z, 1.5, 4);
  const out = [], a0 = rand(0, TAU);
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * TAU, r = n > 1 ? 0.55 : 0;
    let px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
    if (Terrain.heightAt(px, pz) < gy - 0.5) { px = x; pz = z; }
    const e = spawnEnemy('scarab', px, pz, { ...o, silent: true, size: (o.size || 1) * rand(0.9, 1.14) });
    e.y = gy + 0.05; e.grounded = false; e.vy = rand(5, 7.5); if (!Terrain.deep || Terrain.heightAt(x + Math.cos(a) * 1.7, z + Math.sin(a) * 1.7) > gy - 1.8) { e.kx = Math.cos(a) * 4.5; e.kz = Math.sin(a) * 4.5; } e.facing = a; e.cd = rand(0.7, 1.9); e.slot = a;
    out.push(e);
  }
  return out;
}

TYPES.scarab = {
  id: 'scarab', name: 'Goo Scarab', pack: 5, r: 0.4, mass: 0.6, hp: 15, height: 0.95, speed: 6, credits: 1.5, small: true, weight: 0.4, bleeds: 'acid', cry: 'pop', shade: [0.62, 0.5], kbMul: 0.8,
  build(e) { build(e); }, animate,
  init(e) { e.slot = rand(0, TAU); e.weave = rand(0, 6); e.hold = rand(1.9, 3.4); },
  ai(e, dt) {
    const P = e.toPlayer(); e.cd -= dt; e.weave += dt * 3.2;
    chirpT -= dt; if (chirpT <= 0 && P.d < 9 && chance(0.1)) { chirpT = 0.5; Audio.play('skitter'); }
    // each keeps a place of its own on a ring round the gladiator, and the ring turns
    e.slot += dt * 0.55 * e.strafe;
    const near = e.cd <= 0.25, on = !Terrain.deep || Terrain.heightAt(P.p.x + Math.cos(e.slot) * e.hold, P.p.z + Math.sin(e.slot) * e.hold) > P.p.y - 3, R = near || !on ? 1.2 : e.hold, tx = P.p.x + Math.cos(e.slot) * R, tz = P.p.z + Math.sin(e.slot) * R, dx = tx - e.x, dz = tz - e.z, d = Math.hypot(dx, dz);
    const go = P.d > 5 ? P.ang + 0.5 * Math.sin(e.weave) : Math.atan2(dz, dx) + 0.35 * Math.sin(e.weave);
    if (d > 0.35 || P.d > 5) { e.face(P.d < 3.2 ? P.ang : go, 11, dt); e.advance(e.speed * clamp(d / 1.4, 0.35, 1) * (P.d > 8 ? 1.15 : 1), dt, go); } else e.face(P.ang, 11, dt);
    if (e.cd <= 0 && P.d < 3.4 && Math.abs(P.p.y - e.y) < 1.7 && e.grounded && Math.abs(angDiff(e.facing, P.ang)) < 0.5 && e.canAttack()) leap(e, P);
  },
  onDeath(e) { burst(e, 1); },
  loot: () => (chance(0.035) ? { vial: true } : {}),
};
function leap(e, P) {
  e.startAttack({ anim: 'leap', windup: 0.4, recover: 0.85, track: 7, cd: rand(1.4, 2.6),
    strike() { e.vy = 5.4; e.grounded = false; e.bit = false; e.leap = clamp(P.d * 2.1, 5, 8.5); Audio.play('jump'); FX.dust(e.x, e.z, 2, e.y + 0.05, 2); },
    after(q, dt) {
      if (e.grounded) { if (!e.bit) e.bit = true; return; }
      e.advance(e.leap, dt);
      if (chance(dt * 26)) FX.spawn(e.x, e.y + 0.3, e.z, 0, 0.5, 0, 0.4, rand(0.08, 0.15), 1, 12, Terrain.heightAt(e.x, e.z), RAMP.acid.from, RAMP.acid.to, 'drop');
      if (!e.bit && hurtPlayerCircle(e.x, e.z, e.r + 0.25, 6 * e.dmgMul, { y: e.y, height: 1.5, kb: 2, src: 'bite', foe: e })) { e.bit = true; const p = G.player; if (!p.mount) p.slowT = Math.max(p.slowT, 0.7); FX.burst(p.x, p.y + 0.8, p.z, { n: 6, speed: 4, up: 3, size: 0.14, life: 0.5, grav: 16, ramp: RAMP.acid }); }
    } });
}

// ---------------------------------------------------------------- the Mother
function shed(e, n) {
  const room = Math.max(0, 18 - packOf().length); n = Math.min(n, room);
  if (n > 0) for (const q of hatch(e.x, e.z, n, { hpMul: e.maxHp / 210, dmgMul: e.dmgMul, size: 0.95 })) q.worth = 0.5;
}
TYPES.scarabMother = {
  id: 'scarabMother', name: 'Scarab Mother', r: 1.05, mass: 5, hp: 210, height: 1.7, speed: 3.6, credits: 26, poise: true, bleeds: 'acid', cry: 'pop', shade: [1.6, 1.25], kbMul: 0.7, berth: 3,
  build(e) { build(e, 2.5); },
  animate(e, dt) {
    animate(e, dt);
    const S = e.S;                         // the goo pushes the shell apart, and it glows through
    if (e.alive) { const k = 0.32 + 0.12 * Math.sin(S.beat * 0.5) + (1 - e.hp / e.maxHp) * 0.4; S.J.wL.rotation.z -= k; S.J.wR.rotation.z += k; S.J.sac.scale.multiplyScalar(1.12 + 0.1 * (1 - e.hp / e.maxHp)); }
  },
  init(e) { e.shedAt = 0.68; },
  ai(e, dt) {
    const P = e.toPlayer(); e.cd -= dt;
    e.face(P.ang, 3.2, dt);
    if (P.d > 3.2) e.advance(e.speed, dt);
    if (e.cd <= 0 && P.d < 11 && P.d > 2 && !P.cut && Math.abs(angDiff(e.facing, P.ang)) < 0.3 && e.canAttack()) charge(e);
    else if (e.cd <= 0 && P.d <= 2.6 && e.canAttack()) slam(e);
  },
  onHurt(e) {
    if (e.hp / e.maxHp > e.shedAt) return;
    e.shedAt -= 0.34; shed(e, 3); FX.text(e.x, e.y + e.height + 1, e.z, 'IT SPLITS', 'dim');
  },
  onDeath(e) { burst(e, 3.2); FX.gore(e.x, e.y + 0.9, e.z, 1.9); FX.shake(0.5); if (e.y > -4) shed(e, 5); },
  loot: () => ({ vial: true, clip: chance(0.4) }),
};
const charge = (e) => e.startAttack({ anim: 'charge', windup: 0.8, recover: 1.25, track: 2.2, cd: rand(1.6, 2.6), tele: FX.teleLine(e.x, e.z, e.facing, 9, 2.1, 0.8, { y: e.y, follow: e, followAng: true }),
  strike() { e.ran = new Set(); Audio.play('heavySwing'); FX.dust(e.x, e.z, 8, e.y + 0.1, 5); },
  after(q, dt, k) {
    if (k > 0.55) return;
    e.advance(lerp(15, 5, k / 0.55), dt);
    if (chance(dt * 9)) goo(e.x - Math.cos(e.facing), e.z - Math.sin(e.facing), 0.8, 2.6);
    if (!e.ran.has('p') && hurtPlayerCircle(e.x + Math.cos(e.facing) * 0.8, e.z + Math.sin(e.facing) * 0.8, 1.35, 17 * e.dmgMul, { y: e.y, height: 1.4, kb: 13, src: 'charge', foe: e })) { e.ran.add('p'); G.player.slowT = Math.max(G.player.slowT, 0.8); }
  } });
const slam = (e) => e.startAttack({ anim: 'slam', windup: 0.62, recover: 0.8, cd: rand(1.2, 2), tele: FX.teleCircle(e.x, e.z, 3, 0.62, { y: e.y }),
  strike() { FX.gore(e.x, e.y + 0.3, e.z, 1.3); FX.ring(e.x, e.z, 0.6, 3.1, 0.3, { y: e.y, color: ACCENT.acid.core }); FX.shake(0.35); Audio.play('splash'); hurtPlayerCircle(e.x, e.z, 3, 14 * e.dmgMul, { y: e.y, ground: true, height: 0.8, kb: 10, foe: e }); } });
