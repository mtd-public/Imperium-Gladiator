// The Eye, first part of the last fight (crown.js). It never comes near: its look goes over the floor and burns it. Only when that look
// falls into a burning pyre is it blinded; then the iris drops out of its socket, and for a few seconds it lies where anybody can reach it.

import { THREE, MAT, Geo } from '../core/gfx.js';
import { G } from '../state.js';
import { TAU, chance, clamp, clamp01, lerp, rand, smooth } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { rumble } from '../core/input.js';
import { CROWN } from '../world/gyremap.js';
import { EYE_AT, iris } from '../world/crown.js';
import { GAZE } from '../world/gyrethings.js';
import { TYPES } from './enemy.js';
import { hurtPlayerCircle, inRect } from './combat.js';
import { pound } from './strikes.js';
import { Finale } from './crown.js';

const FRONT = Math.PI / 4, SIZE = 0.62, LIES = 5.4, COLD = { pal: 'las', from: [GAZE.hot, GAZE.core], to: GAZE.deep };
const near = () => G.player.mount || G.player, Y = CROWN.y;
const inside = (x, z, r = 11) => { const dx = x - CROWN.x, dz = z - CROWN.z, d = Math.hypot(dx, dz); return d > r ? [CROWN.x + (dx / d) * r, CROWN.z + (dz / d) * r] : [x, z]; };
const cold = (x, z, n = 6, up = 4) => FX.burst(x, Y + 0.2, z, { n, speed: 3, up, size: 0.12, life: 0.5, grav: 6, ramp: COLD });

function shine(e, x, z, k, w = 2.6) { const C = Finale.place, eye = C.eye, dx = x - EYE_AT.x, dz = z - EYE_AT.z; eye.px = clamp((dx - dz) * 0.12, -3, 3); eye.py = clamp(-0.4 - Math.hypot(dx, dz) * 0.04, -1.3, 0.4); C.ray(0, eye.from, [x, Y + 0.05, z], 0.55, w, k); }
// its look has fallen into the i-th pyre
function blinded(e, i) {
  const C = Finale.place, q = C.pyres[i]; e.act = null; C.dark(); C.eye.state = 'empty'; const a = Math.atan2(q.z - CROWN.z, q.x - CROWN.x) + Math.PI * 0.16 * e.strafe, x = CROWN.x + Math.cos(a) * 4.4, z = CROWN.z + Math.sin(a) * 4.4;
  FX.flash(0.22, '#dcf6ff'); FX.shake(0.9); Audio.play('break'); Audio.play('bossRoar'); G.slowmo = Math.max(G.slowmo, 0.5); FX.flare(q.x, C.pyres[i].flame.y + 0.8, q.z, { size: 7, grow: 2.4, dur: 0.6, color: 0xfff0c0, opacity: 0.8 }); FX.text(q.x, Y + 6.4, q.z, 'BLINDED', 'word');
  Finale.douse(i); e.stage = 'fall'; e.stageT = 0; e.to = { x, z, x0: EYE_AT.x, z0: EYE_AT.z, y0: EYE_AT.y }; e.root.visible = true; e.strafe *= -1; e.fallen = (e.fallen || 0) + 1;
}
const ACTS = {
  // it follows whoever it looks at, a little slower than they can run
  gaze(e) {
    const t = near(), a = rand(0, TAU), [x, z] = inside(t.x + Math.cos(a) * 6.5, t.z + Math.sin(a) * 6.5), v = 3.7 + 0.45 * e.anger; Audio.play('gaze');
    return { t: 0, x, z, burn: 0, run(q, dt) {
      const on = clamp01((q.t - 0.5) / 0.5), dx = t.x - q.x, dz = t.z - q.z, d = Math.hypot(dx, dz) || 1, s = Math.min(d, v * (0.35 + 0.65 * on) * dt); q.x += (dx / d) * s; q.z += (dz / d) * s; shine(e, q.x, q.z, 0.3 + 0.7 * on, 2 + 0.7 * on);
      if (on >= 1) {
        const i = d < 2.4 ? Finale.shield(q.x, q.z) : -1; if (i >= 0) { blinded(e, i); return true; }
        if (chance(dt * 26)) cold(q.x + rand(-1, 1), q.z + rand(-1, 1), 2, 3); if ((q.burn -= dt) < 0) { q.burn = 0.3; FX.scorch(q.x, Y + 0.03, q.z, 1.1); }
        if (hurtPlayerCircle(q.x, q.z, 1.25, 9 * e.dmgMul, { y: Y, height: 2.6, kb: 2, src: 'zap', attacker: e })) { cold(t.x, t.z, 9); Audio.play('hiss'); }
      }
      return q.t > 6.4;
    } };
  },
  // one long look, across all of the floor: from under the Eye, past whoever it means, to the far rim
  stare(e) {
    const w = Math.max(0.72, 1.05 - 0.1 * e.anger), t = near(); let ang = Math.atan2(t.z - EYE_AT.z, t.x - EYE_AT.x); const L = 27, W = 1.9, tele = FX.teleLine(EYE_AT.x, EYE_AT.z, ang, L, W, w, { y: Y }); Audio.play('gaze');
    return { t: 0, hit: false, tele, run(q, dt) {
      if (q.t < w * 0.66) { ang = Math.atan2(t.z - EYE_AT.z, t.x - EYE_AT.x); tele.ang = ang; }
      const c = Math.cos(ang), s = Math.sin(ang); if (q.t < w) { shine(e, EYE_AT.x + c * 5, EYE_AT.z + s * 5, 0.22 + 0.3 * (q.t / w), 0.9); return false; }
      const k = clamp01((q.t - w) / 0.34), D = lerp(3.4, L - 1.5, k), x = EYE_AT.x + c * D, z = EYE_AT.z + s * D; if (!q.shot) { q.shot = true; Audio.play('explode'); FX.shake(0.5); rumble(0.4, 0.4, 140); }
      // whatever burns on the way swallows it
      const i = Finale.shield(EYE_AT.x + c * (D + 0.6), EYE_AT.z + s * (D + 0.6), 1.15); if (i >= 0) { const m = Finale.shield(t.x, t.z, 1.6); if (m === i) { blinded(e, i); return true; } if (i >= 0 && k < 1) { cold(Finale.place.pyres[i].x, Finale.place.pyres[i].z, 5); Finale.place.ray(0, Finale.place.eye.from, [Finale.place.pyres[i].x, Y + 3, Finale.place.pyres[i].z], 0.7, 1.4, 1, false); return q.t > w + 0.3; } }
      shine(e, x, z, 1, 2.4); cold(x, z, 4); if (!q.hit && k < 1 && inRect(t.x, t.z, EYE_AT.x, EYE_AT.z, ang, D + 1.4, W + 0.5) && !inRect(t.x, t.z, EYE_AT.x, EYE_AT.z, ang, D - 3.4, W + 0.5)) q.hit = hurtPlayerCircle(t.x, t.z, 1, 20 * e.dmgMul, { y: Y, height: 3, kb: 10, src: 'zap', attacker: e });
      return q.t > w + 0.5;
    }, stop() { tele.cancel(); } };
  },
  // it weeps: drop after drop comes down about them, cold, and burns all the same
  tears(e) {
    const n = 5 + 2 * e.anger, t = near(); Audio.play('well');
    return { t: 0, i: 0, run(q) {
      Finale.place.eye.px = 0; Finale.place.eye.py = -0.9 + 0.2 * Math.sin(q.t * 9);
      while (q.i < n && q.t > q.i * 0.24) {
        const lead = q.i % 3 === 0, a = rand(0, TAU), r = lead ? 0 : rand(1.8, 4.6), [x, z] = inside(t.x + (lead ? clamp(t.vx || t.moveX || 0, -5, 5) * 0.5 : Math.cos(a) * r), t.z + (lead ? clamp(t.vz || t.moveZ || 0, -5, 5) * 0.5 : Math.sin(a) * r)); q.i++; FX.teleCircle(x, z, 1.65, 0.95, { y: Y });
        Finale.later(0.95, () => { FX.beam(x, Y, z, 1.5, 0.3, 'las'); FX.star(x, Y + 0.6, z, 2.2, 'las', { dur: 0.14, points: 11 }); FX.ring(x, z, 0.4, 2.3, 0.35, { y: Y + 0.06, color: GAZE.core }); cold(x, z, 14, 6); Audio.play('splash'); hurtPlayerCircle(x, z, 1.65, 13 * e.dmgMul, { y: Y, height: 2.6, kb: 7, src: 'zap', attacker: e }); });
      }
      return q.t > n * 0.24 + 0.8;
    } };
  },
};
// The lids fall shut, and what they drive before them puts fires out, and people over the edge
function gust(e) {
  const C = Finale.place; e.stage = 'shut'; e.stageT = 0; C.eye.state = 'look'; C.eye.want = 0; C.eye.rate = 5; Audio.play('gate'); FX.shake(0.6); FX.text(EYE_AT.x + 3, EYE_AT.y - 1.5, EYE_AT.z + 3, 'IT SHUTS', 'dim');
  Finale.later(0.75, () => {
    const p = near(), a = Math.atan2(p.z - EYE_AT.z, p.x - EYE_AT.x); Audio.play('whoosh'); Audio.play('horn'); FX.shake(0.8); for (let i = 0; i < 26; i++) { const r = rand(-9, 9), x = EYE_AT.x + 5 + r * 0.7, z = EYE_AT.z + 5 - r * 0.7; FX.gust(x, Y + rand(0.4, 3), z, Math.SQRT1_2, 0, Math.SQRT1_2, rand(1.2, 2.4), 'gust', { dur: rand(0.25, 0.5) }); }
    if (G.player.alive && !G.player.rolling && !p.untargetable) { p.kx += Math.cos(a) * 11; p.kz += Math.sin(a) * 11; }
    const lit = C.pyres.filter((q) => q.want).sort(() => Math.random() - 0.5); for (const q of lit.slice(0, Math.max(0, Math.min(2, lit.length - 1)))) Finale.douse(q.i);
  });
}

TYPES.eye = {
  id: 'eye', name: 'The Eye', r: 1.35, mass: 99, height: 2.6, hp: 760, speed: 0, credits: 160, boss: true, giant: true, unmoved: true, poise: true, kbMul: 0, stunMul: 0, noHop: true, bleeds: 'las', wound: true, trail: null, tall: 1,
  build(e) {
    const o = e.lie = new THREE.Group(), g = new Geo({ dye: 'eyeball', gloss: 0.4 });
    g.sph(2.7, 26, 16, { p: [0, 0, -0.5], s: [1, 1, 0.52], v: [0.3, 0.66] }); g.torus(2.72, 0.2, 7, 40, { p: [0, 0, -0.02], v: 0.6, dye: 'brass' }); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.sweep([[Math.cos(a) * 2.7, Math.sin(a) * 2.7, 0], [Math.cos(a) * 2.2, Math.sin(a) * 2.2, -1.25], [Math.cos(a) * 0.7, Math.sin(a) * 0.7, -1.95]], 0.12, { sides: 6, v: 0.5, dye: 'brass' }); }
    // what it hung by
    for (let i = 0; i < 5; i++) { const a = i * 1.26; g.sweep([[Math.cos(a) * 0.5, Math.sin(a) * 0.5, -1.7], [Math.cos(a) * 1.2, Math.sin(a) * 0.9 - 0.4, -3], [Math.cos(a) * 1.9, -1.9, -4.1 - (i % 2) * 0.6], [Math.cos(a) * 2.7, -2.5, -5 - (i % 3) * 0.5]], (t) => 0.24 * (1 - 0.6 * t), { sides: 7, v: (t) => 0.5 - 0.3 * t, dye: i % 2 ? 'gaze' : 'iron' }); }
    const back = g.mesh(MAT.toon), f = new Geo({ dye: 'eyeball' }); iris(f); const front = f.mesh(MAT.own, false); front.position.z = 0.72; o.add(back, front); o.scale.setScalar(SIZE); e.root.add(o); e.meshes = [back, front];
  },
  init(e) { e.stage = 'up'; e.stageT = 0; e.act = null; e.last = ''; e.anger = 0; e.flying = e.noCollide = true; e.untargetable = true; e.root.visible = !Finale.on; e.y0 = e.y; e.cd = 2.6; },
  // it lies there for the taking, and it is afraid
  hurtMul: (e) => (e.stage === 'down' ? 1 : 0),
  ai(e, dt) {
    if (!Finale.on || Finale.part !== 1) return; const C = Finale.place, h = e.hp / e.maxHp; e.stageT += dt; e.cd -= dt;
    if (e.stage === 'up') {
      if (e.act) { const q = e.act; q.t += dt; if (q.run(q, dt)) { if (q.stop) q.stop(); if (e.act === q) { e.act = null; C.dark(); } e.cd = rand(0.5, 0.9); } return; }
      C.eye.want = 1; C.eye.rate = 3; C.eye.px += (0 - C.eye.px) * Math.min(1, dt * 3); if (e.cd > 0 || !G.player.alive) return;
      const list = ['gaze', 'tears', 'stare'].filter((m) => m !== e.last), m = e.last ? list[Math.floor(Math.random() * list.length)] : 'gaze'; e.last = m; e.act = ACTS[m](e);
    } else if (e.stage === 'fall') {
      const k = clamp01(e.stageT / 0.75), q = e.to; e.x = lerp(q.x0, q.x, k); e.z = lerp(q.z0, q.z, k); e.y = lerp(q.y0, Y, k) + Math.sin(k * Math.PI) * 3.2; if (k >= 1) { e.stage = 'down'; e.stageT = 0; e.y = Y; e.untargetable = false; pound(e.x, e.z, Y, 3.2, { pal: 'ire' }); FX.shake(1); Audio.play('stomp'); rumble(0.5, 0.6, 180); FX.ring(e.x, e.z, 0.6, 5, 0.5, { y: Y + 0.05, color: GAZE.core }); }
    } else if (e.stage === 'down') {
      if (chance(dt * 12)) cold(e.x + rand(-1, 1), e.z + rand(-1, 1), 2, 5);
      if (e.stageT > LIES || (e.anger === 0 && h < 0.7) || (e.anger === 1 && h < 0.35)) { e.stage = 'rise'; e.stageT = 0; e.untargetable = true; e.to = { x: e.x, z: e.z }; Audio.play('whoosh'); FX.dust(e.x, e.z, 12, Y + 0.1, 5); }
    } else if (e.stage === 'rise') {
      const k = smooth(clamp01(e.stageT / 0.9)), q = e.to; e.x = lerp(q.x, EYE_AT.x, k); e.z = lerp(q.z, EYE_AT.z, k); e.y = lerp(Y, EYE_AT.y, k); if (k >= 1) { e.root.visible = false; C.eye.state = 'look'; if (e.anger < 2 && h < [0.7, 0.35][e.anger]) { e.anger++; gust(e); } else { e.stage = 'up'; e.stageT = 0; e.cd = 0.9; } }
    } else if (e.stage === 'shut' && e.stageT > 2) { e.stage = 'up'; e.stageT = 0; e.cd = 0.7; C.eye.want = 1; C.eye.rate = 3; Audio.play('gate'); e.last = ''; }
  },
  animate(e) {
    e.facing = FRONT; const k = e.stage === 'fall' ? 1 - clamp01(e.stageT / 0.75) : e.stage === 'rise' ? clamp01(e.stageT / 0.9) : 0; e.lie.position.set(0, 2.7 * SIZE * 0.92, 0); e.lie.rotation.set(-0.42 * (1 - k) + (e.stage === 'down' ? 0.05 * Math.sin(e.t * 7) : 0), e.stage === 'fall' ? k * 5 : 0, e.stage === 'down' ? 0.07 * Math.sin(e.t * 5.3) : 0);
  },
  onDeath(e) {
    const C = Finale.on && Finale.place; FX.shake(1.2); FX.flash(0.4, '#dcf6ff'); G.slowmo = 1.2; Audio.play('break'); Audio.play('explode'); e.root.visible = true; FX.star(e.x, e.y + 1.6, e.z, 5, 'las', { dur: 0.24, points: 17 }); FX.burst(e.x, e.y + 1.6, e.z, { n: 44, speed: 9, up: 8, size: 0.2, life: 1.1, grav: 12, ramp: COLD });
    if (!C) return; C.dark(); C.eye.state = 'dead'; if (Finale.boss === e) Finale.later(2.6, () => Finale.enter(2));
  },
};
