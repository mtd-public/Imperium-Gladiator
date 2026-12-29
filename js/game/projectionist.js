// The Projectionist, who makes what the crowd is shown (the Arena Projection Room). A short fight that belongs to no pyre, and teaches the
// one thing the last fight asks for: light can be sent back. The lenses in front of them turn nearly every blow, until their own look falls
// into one of the three mirrors, or into the prism, and dazzles them.

import { gfx } from '../core/gfx.js';
import { G } from '../state.js';
import { TAU, angDiff, chance, clamp01, damp, lerp, rand, smooth } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { rumble } from '../core/input.js';
import { MIRRORS, PRISM, byId } from '../world/gyremap.js';
import { GAZE } from '../world/gyrethings.js';
import { Gyre } from '../world/gyre.js';
import { Ray, inWay } from '../world/rays.js';
import { makeOculist, EYE_Y, EYE_Z } from '../actors/oculist.js';
import { UI } from '../ui/ui.js';
import { TYPES } from './enemy.js';
import { hurtPlayerArc, hurtPlayerCircle, inRect } from './combat.js';
import { foeSwing } from './strikes.js';

const HALF = Math.PI / 2, near = () => G.player.mount || G.player, COLD = { pal: 'las', from: [GAZE.hot, GAZE.core], to: GAZE.deep };
const home = (e) => { const D = byId.projection.D; return Math.hypot(e.x - D[0], e.z - D[1]) < 14 ? D : null; };
const ang = (e) => Math.atan2(near().z - e.z, near().x - e.x), far = (e) => Math.hypot(near().x - e.x, near().z - e.z), fair = (e, o = {}) => ({ y: e.y, attacker: e, src: 'zap', ...o });
const eyeOf = (e) => [e.x + Math.cos(e.facing) * EYE_Z, e.y + EYE_Y + (e.nod || 0), e.z + Math.sin(e.facing) * EYE_Z], spark = (x, y, z, n = 8, up = 5) => FX.burst(x, y, z, { n, speed: 4, up, size: 0.13, life: 0.55, grav: 8, ramp: COLD });
// how far it is from (x, z) to the wall, going by `a`
const reachOf = (x, z, a) => { const D = byId.projection.D, dx = x - D[0], dz = z - D[1], b = dx * Math.cos(a) + dz * Math.sin(a), R = D[2] - 0.2; return Math.max(2, -b + Math.sqrt(Math.max(0, b * b - dx * dx - dz * dz + R * R))); };
// what of the glass stands between their eye and (x, z): 0, 1, 2 a mirror, 3 the prism, or -1
function glassAt(e, x, z) {
  if (!home(e)) return -1; const M = Gyre.top.mirrors;
  for (let i = 0; i < 4; i++) { const [mx, mz] = i < 3 ? MIRRORS[i] : PRISM; if (i < 3 && M[i].shut > 0) continue; const t = inWay(e.x, e.z, x, z, mx, mz, i < 3 ? 1.05 : 0.8); if (t !== null && t > 0.3) return i; } return -1;
}
function look(e, to, w, k) { const a = eyeOf(e); e.ray.set(a, to, 0.5, w, 0.9 * k, 0.6 * k); e.core.set(a, to, 0.2, w * 0.4, 0.8 * k, 0.5 * k); }
const blind = (e) => { e.ray.hide(); e.core.hide(); };
// It comes back to them
function dazzle(e, i) {
  const M = Gyre.top.mirrors[i], x = i < 3 ? M.x : PRISM[0], z = i < 3 ? M.z : PRISM[1], y = e.y + 2.2, a = eyeOf(e); if (e.atk) e.endAttack(0.5); blind(e); e.stunT = 3.8; e.sent = 0.5; e.sentFrom = [x, y, z]; if (i < 3) M.shut = 9;
  FX.flash(0.16, '#dcf6ff'); FX.shake(0.7); FX.star(x, y, z, 3.4, 'las', { dur: 0.16, points: 13 }); FX.star(a[0], a[1], a[2], 3, 'las', { dur: 0.2, points: 13 }); spark(a[0], a[1], a[2], 22, 5); FX.text(e.x, e.y + 8.2, e.z, 'DAZZLED', 'word gold'); Audio.play('break'); Audio.play('zap'); rumble(0.4, 0.5, 160); G.slowmo = Math.max(G.slowmo, 0.35);
}

const ACTS = {
  // the long eye follows whoever it looks at, and burns the floor before them
  stare(e) {
    const a = ang(e) + (chance(0.5) ? 0.9 : -0.9), v = e.hp < e.maxHp * 0.5 ? 4.5 : 3.9; let x = e.x + Math.cos(a) * 5, z = e.z + Math.sin(a) * 5, tick = 0; Audio.play('growl');
    e.startAttack({ anim: 'stare', windup: 6.2, recover: 0.5, cd: 0.8, during(en, dt, k) {
      const t = near(), T = k * 6.2, on = clamp01((T - 0.6) / 0.5), dx = t.x - x, dz = t.z - z, d = Math.hypot(dx, dz) || 1, s = Math.min(d, v * (0.3 + 0.7 * on) * dt); x += (dx / d) * s; z += (dz / d) * s;
      en.face(Math.atan2(z - en.z, x - en.x), 3.2, dt); const i = on >= 1 ? glassAt(en, x, z) : -1; if (i >= 0) { dazzle(en, i); return; }
      look(en, [x, en.y + 0.05, z], 1.5 + 0.9 * on, 0.35 + 0.65 * on); if (on < 1) return;
      if (chance(dt * 26)) spark(x + rand(-0.8, 0.8), en.y + 0.15, z + rand(-0.8, 0.8), 2, 3); if ((tick -= dt) < 0) { tick = 0.3; FX.scorch(x, en.y + 0.03, z, 0.9); }
      if (hurtPlayerCircle(x, z, 1.05, 10 * en.dmgMul, fair(en, { kb: 3, height: 2.6 }))) Audio.play('hiss');
    }, strike(en) { blind(en); } });
  },
  // from one mirror after another, through whoever it means to the far wall
  lanes(e) {
    if (!home(e)) return this.swat(e); const all = Gyre.top.mirrors, free = [0, 1, 2].filter((i) => !(all[i].shut > 0)); if (!free.length) return this.fan(e);
    const w = 0.95, gap = 0.55, n = free.length, W = 1.5, at = free.map((i, q) => ({ m: all[i], t: q * gap + w, tele: null, a: 0, L: 1, done: false })), all_ = (n - 1) * gap + w + 0.05; Audio.play('growl');
    e.startAttack({ anim: 'lanes', windup: all_, recover: 0.7, cd: 0.9, during(en, dt, k) {
      const T = k * all_, t = near();
      for (const q of at) {
        if (T > q.t - w && !q.tele && !q.done) { q.a = Math.atan2(t.z - q.m.z, t.x - q.m.x); q.L = reachOf(q.m.x, q.m.z, q.a); q.tele = FX.teleLine(q.m.x, q.m.z, q.a, q.L, W, w, { y: en.y }); q.m.turn = q.a; }
        if (T > q.t - w && !q.done) { if (T < q.t - w * 0.4) { q.a = q.tele.ang = q.m.turn = Math.atan2(t.z - q.m.z, t.x - q.m.x); q.L = q.tele.reach = q.tele.mark.reach = reachOf(q.m.x, q.m.z, q.a); } en.face(Math.atan2(q.m.z - en.z, q.m.x - en.x), 5, dt); look(en, [q.m.x, en.y + 2.3, q.m.z], 0.7, 0.3 + 0.7 * clamp01((T - q.t + w) / w)); }
        if (T >= q.t && !q.done) {
          q.done = true; const c = Math.cos(q.a), s = Math.sin(q.a); e.shots.push({ a: [q.m.x, en.y + 2.0, q.m.z], b: [q.m.x + c * q.L, en.y + 0.4, q.m.z + s * q.L], t: 0.3 }); Audio.play('zap'); FX.shake(0.4); FX.star(q.m.x, en.y + 2.2, q.m.z, 2.4, 'las', { dur: 0.12, points: 11 }); for (let r = 1; r < q.L; r += 1.1) spark(q.m.x + c * r, en.y + 0.3, q.m.z + s * r, 2, 4);
          if (inRect(t.x, t.z, q.m.x, q.m.z, q.a, q.L, W + 0.5)) hurtPlayerCircle(t.x, t.z, 1, 15 * en.dmgMul, fair(en, { kb: 9, height: 2.6, fromX: q.m.x, fromZ: q.m.z }));
        }
      }
    }, strike(en) { blind(en); } });
  },
  // the prism: seven colours, and room between them for one
  fan(e, turn = 0) {
    if (!home(e)) return this.swat(e); const w = turn ? 0.7 : 1.15, S = Gyre.top, t = near(), step = 0.37, a0 = Math.atan2(t.z - PRISM[1], t.x - PRISM[0]) + (turn ? step / 2 : rand(-0.5, 0.5) * step), as = S.fan.map((_, i) => a0 + (i - 3) * step), Ls = as.map((a) => reachOf(PRISM[0], PRISM[1], a)); e.fanT = 0; Audio.play('growl');
    const tele = as.map((a, i) => FX.teleLine(PRISM[0] + Math.cos(a) * 0.9, PRISM[1] + Math.sin(a) * 0.9, a, Ls[i] - 0.9, 0.95, w, { y: e.y })), from = [PRISM[0], e.y + 2.1, PRISM[1]], ray = (k, wide) => as.forEach((a, i) => S.fan[i].set(from, [PRISM[0] + Math.cos(a) * Ls[i], e.y + 0.3, PRISM[1] + Math.sin(a) * Ls[i]], 0.2, wide, 0.7 * k, 0.6 * k));
    e.startAttack({ anim: 'fan', windup: w, recover: 0.6, cd: 0.9, tele: { cancel() { for (const q of tele) q.cancel(); S.led = false; } }, during(en, dt, k) { S.led = true; ray(0.25 + 0.3 * k, 0.5); en.face(Math.atan2(PRISM[1] - en.z, PRISM[0] - en.x), 5, dt); look(en, from, 0.7, 0.3 + 0.7 * k); },
      strike(en) { blind(en); Audio.play('zap'); Audio.play('bell'); FX.shake(0.5); rumble(0.3, 0.4, 130); const p = near(); S.led = true; ray(1, 1.6); FX.star(...from, 3, 'las', { dur: 0.16, points: 13 }); if (as.some((a, i) => inRect(p.x, p.z, PRISM[0], PRISM[1], a, Ls[i], 1.3))) hurtPlayerCircle(p.x, p.z, 1, 16 * en.dmgMul, fair(en, { kb: 7, height: 2.6, fromX: PRISM[0], fromZ: PRISM[1] })); if (!turn && en.hp < en.maxHp * 0.55) en.again = true; },
      after(en, dt, k) { ray(Math.max(0, 1 - k * 2.2), 1.6 * (1 - k) + 0.2); if (k > 0.5) S.led = false; } });
  },
  swat(e) {
    const w = 0.68, reach = 4.7, arc = 2.5;
    e.startAttack({ anim: 'swat', windup: w, recover: 0.6, cd: 0.9, track: 2.4, tele: FX.teleCone(e.x, e.z, e.facing, arc, reach, w, { follow: e, followAng: true, y: e.y }), strike(en) { Audio.play('heavySwing'); foeSwing(en, 'slash', reach, arc, 1); hurtPlayerArc(en.x, en.z, en.facing, reach, arc, 14 * en.dmgMul, fair(en, { src: 'melee', kb: 13 })); } });
  },
};
TYPES.oculist = {
  id: 'oculist', name: 'The Projectionist', r: 1.5, mass: 14, height: 6.2, hp: 290, speed: 1.9, credits: 120, boss: true, poise: true, kbMul: 0, unmoved: true, noHop: true, wound: true, bleeds: 'las', trail: null,
  build(e) { const K = e.K = makeOculist(); e.root.add(K.root); e.meshes = [...K.meshes]; e.ray = new Ray(GAZE.core); e.core = new Ray(0xffffff); gfx.scene.add(e.ray.mesh, e.core.mesh); },
  init(e) { e.last = ''; e.shots = []; e.nod = 0; e.w = 0; e.walk = 0; e.sent = 0; e.reach = 0; e.told = false; },
  hurtMul(e) { if (e.stunT > 0) return 1.25; if (e.t - (e.rangT || -9) > 1) { e.rangT = e.t; Audio.play('clang'); FX.sparks(e.x + Math.cos(e.facing) * 1.3, e.y + 3.4, e.z + Math.sin(e.facing) * 1.3, 8); FX.text(e.x, e.y + 7.8, e.z, 'THE GLASS TURNS IT', 'dim'); } return 0.35; },
  ai(e, dt) {
    if (!e.told) { e.told = true; if (home(e)) UI.toast('Their look can be sent back', 'Stand behind one of the mirrors, or the prism'); }
    e.cd -= dt; const d = far(e), a = ang(e); e.face(a, 1.7, dt); if (d > 4.2) e.advance(e.speed, dt); else if (d < 2.2) e.advance(e.speed * 0.7, dt, a + Math.PI); e.steps = d > 4.2 || d < 2.2;
    if (e.cd > 0 || !G.player.alive) return; if (e.again) { e.again = false; ACTS.fan(e, 1); return; }
    if (d < 4.6 && e.last !== 'swat' && Math.abs(angDiff(e.facing, a)) < 1.1) { e.last = 'swat'; ACTS.swat(e); return; }
    const o = ['stare', 'lanes', 'fan'].filter((m) => m !== e.was), m = e.was ? o[Math.floor(Math.random() * o.length)] : 'stare'; e.was = e.last = m; ACTS[m](e);
  },
  animate(e, dt) {
    const K = e.K, k = e.atk, an = k && k.anim, u = k ? (k.struck ? 1 : clamp01(k.t / k.windup)) : 0, stun = e.alive && e.stunT > 0 && !e.asleep, S = home(e) && Gyre.top;
    if (S) for (const m of S.mirrors) { m.shut = Math.max(0, m.shut - dt); const w = (m.turn ? HALF - m.turn : Math.PI / 4 + 0.2 * Math.sin(e.t * 0.4 + m.x)) - m.root.rotation.y; m.at = (m.at ?? 0) + angDiff(m.at ?? 0, w) * Math.min(1, dt * 6); m.spin(m.at); m.glow.material.opacity = damp(m.glow.material.opacity, m.shut > 0 ? 0 : an === 'stare' ? 0.6 : 0.3, 5, dt); if (an !== 'lanes') m.turn = 0; }
    for (let i = e.shots.length - 1; i >= 0; i--) { const q = e.shots[i]; if ((q.t -= dt) <= 0) { e.shots.splice(i, 1); blind(e); } else { e.ray.set(q.a, q.b, 0.7, 1.9, 2 * q.t / 0.3); e.core.set(q.a, q.b, 0.3, 0.8, 1.8 * q.t / 0.3); } }
    if (e.sent > 0) { e.sent -= dt; const a = eyeOf(e), f = Math.max(0, e.sent / 0.5); e.ray.set(e.sentFrom, a, 1.2, 1.4, f); e.core.set(e.sentFrom, a, 0.5, 0.6, f); if (e.sent <= 0) blind(e); }
    const go = e.alive && e.steps && !k && !stun ? 1 : 0; e.walk += dt * 5 * go; K.legs.forEach((m, i) => { const s = Math.sin(e.walk + (i * TAU) / 3); m.position.y = damp(m.position.y, go * Math.max(0, s) * 0.3, 12, dt); m.rotation.x = damp(m.rotation.x, 0.08 * go * Math.cos(e.walk + (i * TAU) / 3), 12, dt); }); if (go && Math.sin(e.walk) * Math.sin(e.walk - dt * 5) < 0) Audio.play('step');
    const fall = e.alive ? 0 : smooth(clamp01(e.deadT / 0.9)); e.nod = damp(e.nod, stun ? -1.0 : 0.05 * Math.sin(e.t * 1.3), 7, dt); K.hull.position.y = 0.05 * Math.sin(e.t * 1.7) - (stun ? 0.5 : 0) * clamp01(e.stunT) - 2.4 * fall; K.hull.rotation.set((stun ? 0.2 : 0) + 0.7 * fall, 0, stun ? 0.05 * Math.sin(e.t * 22) : 0.02 * Math.sin(e.t * 0.9));
    K.head.rotation.x = damp(K.head.rotation.x, stun ? -0.7 : an === 'stare' ? 0.3 : 0.08, 6, dt); K.head.rotation.y = 0.12 * Math.sin(e.t * 0.7) * (k ? 0.2 : 1); e.w = damp(e.w, an === 'stare' ? 1.4 : an === 'fan' || an === 'lanes' ? 3.4 : stun ? 0.1 : 0.35, 4, dt); K.wheel.rotation.z += e.w * dt;
    const swat = an === 'swat' ? (k.struck ? lerp(1, -1.1, smooth(clamp01((k.t - k.windup) / 0.18))) : smooth(u)) : 0; e.reach = damp(e.reach, swat, 22, dt);
    for (const s of [-1, 1]) { K.arms['work' + s].rotation.y = s * 0.9 * e.reach; K.arms['work' + s].rotation.x = 0.06 * Math.sin(e.t * 2 + s) - 0.35 * Math.abs(e.reach); K.arms['high' + s].rotation.x = damp(K.arms['high' + s].rotation.x, stun ? 0.7 : an === 'fan' || an === 'lanes' ? -0.25 : 0.05 * Math.sin(e.t * 1.2 + s), 6, dt); K.arms['low' + s].rotation.y = 0.12 * Math.sin(e.t * 3.1 + s * 1.3); }
    if (stun && chance(dt * 14)) { const a = eyeOf(e); spark(a[0] + rand(-0.4, 0.4), a[1], a[2] + rand(-0.4, 0.4), 2, 3); }
  },
  onDeath(e) {
    blind(e); e.shots.length = 0; if (home(e)) { Gyre.top.led = false; } G.slowmo = 1.2; FX.shake(1); FX.flash(0.3, '#dcf6ff'); Audio.play('break'); for (let i = 0; i < 5; i++) FX.star(e.x + rand(-1.4, 1.4), e.y + rand(2, 6.4), e.z + rand(-1.4, 1.4), rand(1.6, 3), 'las', { dur: 0.16 + i * 0.04, points: 11 }); spark(e.x, e.y + 4.6, e.z, 44, 9);
  },
  dispose(e) { e.ray.dispose(); e.core.dispose(); if (Gyre.top) Gyre.top.led = false; },
};
