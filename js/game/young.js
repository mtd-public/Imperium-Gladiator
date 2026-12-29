// The Devourer's Young, who hold the Blight. The poison round the Cradle (gyremap.js) is theirs. They circle in it, and a hump, a
// wake, the comb of the eldest are all that is seen of them; and out of it they come, up over the rim at whoever stands on the
// round floor, or clean across it from one side to the other. Then they lie there a moment, soft as they are, and have to crawl
// back and burrow in.
//
// They are one blood. The bar is that of the eldest, the one with the comb, but whatever any of them loses it loses too (drain).
// Each can be killed by itself as well, and bursts; only, as long as something stirs in the pods on the wall, it is made good.
// Twice the ring rises and runs in over the floor, as far as the circle of teeth, and when it has run back they come all at once.

import { THREE, gfx, glowSprite, disposeTree } from '../core/gfx.js';
import { G } from '../state.js';
import { FUMES } from '../config.js';
import { angDiff, chance, clamp, clamp01, damp, lerp, rand, smooth, TAU } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { Terrain } from '../world/terrain.js';
import { Gyre, TIDEMARK } from '../world/gyre.js';
import { instance } from '../actors/rig.js';
import { youngModel, petAng, yr, YN, YSP, YPET } from '../actors/youngworm.js';
import { TYPES, spawnEnemy } from './enemy.js';
import { hurtPlayerCircle } from './combat.js';
import { Pickups, spawnProjectile } from './items.js';
import { Hazards } from './hazards.js';
import { pound } from './strikes.js';
import { cloud } from './poison.js';
import { orient } from './bosses.js';
import { UI } from '../ui/ui.js';

const PI = Math.PI, V3 = THREE.Vector3, GR = 26, TP = 0.25, HANG = 0.34;       // TP: how close the points lie along the way of a head; HANG: how long a body stays in the air behind it
const YOUNG = 88, ELDEST = 860, BIG = 1.38;                                      // what they can take, and how much bigger the eldest is
const HOW_MANY = [3, 4, 5], PAUSE = [2, 1.5, 1.15], AT_ONCE = [1, 2, 2];        // in each third of the fight
const LIE = 1.75, BEND = 0.72;                                                  // how long one lies there when it has leapt; how far a part can turn from the next
const MOVES = {                                                                // wind: how long it is seen coming; high: how far it rears up over the floor
  pounce: { wind: 0.88, high: 1.35 }, bite: { wind: 0.64, high: 0.62 }, spit: { wind: 0.82, high: 2.0 }, arch: { wind: 0.95, high: 1.0 }, star: { wind: 1.2, high: 1.35 },
};
const STIFF = new Set(['rise', 'rear', 'spit']), LYING = new Set(['skid', 'lie', 'crawl', 'held', 'beaten']), UNDER = new Set(['swim', 'lurk', 'hatch']), BUSY = new Set(['rise', 'spit', 'leap', 'lunge']);
const BY_HAND = new Set(['melee', 'plunge', 'slide', 'stomp', 'thrown']);

const hue = () => Terrain.hue || 'green', target = () => G.player.mount || G.player;
// the ring they live in; and, for the moment behind the gate in which one of each kind is made, something like it (warm.js)
const PIT = { x: 0, z: 0, r0: 11, r1: 16.4, floor: 0, y: -0.7, k: 0, front: 12.4, ways: [], lamps: [], set() {} };
const ring = () => (Terrain.deep && Gyre.moat) || PIT;
const flooded = (M) => M.k > 0.93 && M.front < M.r0 - 0.4;
const rim = (M) => (flooded(M) ? M.front + 1.0 : M.r0 + 1.25);                  // as near to the middle as one can come up
const about = (M, x, z) => Math.hypot(x - M.x, z - M.z), bearing = (M, x, z) => Math.atan2(z - M.z, x - M.x);
const inside = (R, x, z, m = 0) => x > R[0] - m && x < R[1] + m && z > R[2] - m && z < R[3] + m;
const stone = (M, x, z) => about(M, x, z) < M.r0 || M.ways.some((R) => inside(R, x, z));
// how far (x, z) is from the nearest causeway, or from a lamp at the end of one
function clearOf(M, x, z) {
  let d = 9; for (const R of M.ways) d = Math.min(d, Math.hypot(Math.max(0, R[0] - x, x - R[1]), Math.max(0, R[2] - z, z - R[3]))); for (const [a, b] of M.lamps) d = Math.min(d, Math.hypot(x - a, z - b) - 0.5); return d;
}

// ================================================================ a body, and the way it goes
function build(e, S, eldest) {
  const body = new THREE.Group(); gfx.scene.add(body); e.bodyGroup = body;
  const { J, mesh } = instance(youngModel(eldest), body, 0); e.meshes.push(mesh); mesh.boundingSphere = new THREE.Sphere(new V3(), 1); mesh.frustumCulled = true;
  const w = e.w = {
    S, J, mode: 'swim', t: 0, x: e.x, y: -8, z: e.z, vx: 0, vy: 0, vz: 0, v: 3, s: -0.9, yaw: 0, way: 1, lane: 0, pace: 5.6, d: rand(0, 9), dive: 0, rest: 1, goal: null, tele: null, act: '', aim: 0, far: 0,
    dir: new V3(1, 0, 0), hdir: new V3(1, 0, 0), look: null, up: new V3(0, 1, 0), T: [], gape: 0.2, want: 0.2, puff: 0, last: 0, eldest: null,
    pets: Array.from({ length: YPET }, (_, k) => ({ b: J['pet' + k], axis: new V3(-Math.sin(petAng(k)), Math.cos(petAng(k)), 0) })),
    segs: Array.from({ length: YN }, (_, i) => ({ b: J['seg' + i], r: yr(i) * S, x: e.x, y: -8, z: e.z, up: new V3(0, 1, 0), part: null, gone: false })),
  };
  w.throat = glowSprite(2 * S, 0, FUMES[hue()].core); body.add(w.throat);
}
function limbs(e) { for (const i of [2, 5, 8]) { const s = e.w.segs[i], P = spawnEnemy('youngSeg', e.x, e.z, { silent: true }); P.proxy = e; P.mul = 1; P.r = s.r * 1.2; P.height = s.r * 2; P.asleep = true; s.part = P; } }
// It swims there, at the angle a, and has done so for a while
function put(e, a, lane) {
  const w = e.w, M = ring(), r = M.r0 + 1.75 + lane * 1.85, L = M.y; w.lane = lane; w.way = lane ? -1 : 1; w.T.length = 0;
  for (let i = 48; i >= 0; i--) { const q = a - (w.way * i * TP) / r, s = wave(w, w.d - i * TP); w.T.push({ x: M.x + Math.cos(q) * r, y: L + s, z: M.z + Math.sin(q) * r, s, h: 0, v: 0, lies: false }); }
  const q = w.T[w.T.length - 1]; w.x = q.x; w.y = q.y; w.z = q.z; w.s = q.s; w.yaw = a + (w.way * PI) / 2; w.dir.set(Math.cos(w.yaw), 0, Math.sin(w.yaw)); w.hdir.copy(w.dir);
}
// Its humps stand still in the poison, and the body passes through them
const wave = (w, d) => (-0.44 + 0.6 * Math.sin(d * 1.4)) * (0.75 + 0.25 * w.S);

// The head goes on, and leaves its way behind it. wet: in the poison, with which that way rises and falls
function go(w, vx, vy, vz, dt, wet) {
  w.x += vx * dt; w.y += vy * dt; w.z += vz * dt;
  const T = w.T, L = ring().y; let q = T[T.length - 1], d = Math.hypot(w.x - q.x, w.y - q.y, w.z - q.z);
  while (d >= TP) { const k = TP / d, y = q.y + (w.y - q.y) * k; q = { x: q.x + (w.x - q.x) * k, y, z: q.z + (w.z - q.z) * k, s: wet ? y - L : null, h: HANG, v: 0, lies: false }; T.push(q); d -= TP; }
  if (T.length > 96) T.splice(0, T.length - 96);
  const l = Math.hypot(vx, vy, vz); if (l > 0.5) w.dir.set(vx / l, vy / l, vz / l);
}
// What hangs in the air comes down after a moment: on the stone, or over the rim and into the ring
function settle(w, dt, M) {
  const L = M.y, stiff = STIFF.has(w.mode);
  for (const q of w.T) {
    if (q.s !== null) { q.y = L + q.s; continue; }
    if (stiff || q.lies || (q.h -= dt) > 0) continue;
    const r = about(M, q.x, q.z), on = stone(M, q.x, q.z), rest = on ? M.floor + 0.36 * w.S : lerp(M.floor + 0.2 * w.S, L - 0.62 * w.S, smooth(clamp01((r - M.r0) / 1.15)));
    q.v += GR * dt; q.y -= q.v * dt; if (q.y <= rest) { q.y = rest; if (on || r < M.r0 + 1.1) q.lies = true; else q.s = rest - L; }
  }
}
const turn = (w, want, rate, dt) => { w.yaw += clamp(angDiff(w.yaw, want), -rate * dt, rate * dt); };

// ---- what it does to the poison, and the poison's own colour ----
const plunge = (e, k = 1) => { const w = e.w; if (Terrain.deep) Terrain.deep.splash('mire', w.x, w.y, w.z, w.S * k); };
function ripple(w, k = 1) { const M = ring(); FX.ring(w.x, w.z, 0.2, 1.25 * k * w.S, 0.55, { y: M.y + 0.05, color: FUMES[hue()].mid, opacity: 0.75, w: 0.12 }); }
function boil(x, z, k = 1) { const y = ring().y, A = FUMES[hue()]; FX.smoke(x + rand(-0.6, 0.6) * k, y + 0.05, z + rand(-0.6, 0.6) * k, rand(0.16, 0.34) * k, rand(0.3, 0.55), { pal: 'fume_' + hue(), vy: rand(0.8, 2.2), rise: -1, grow: 1.7 }); if (chance(0.4)) FX.ring(x + rand(-0.5, 0.5) * k, z + rand(-0.5, 0.5) * k, 0.1, 0.7 * k, 0.4, { y: y + 0.05, color: A.core, opacity: 0.7 }); }
function gush(x, y, z, k = 1) {
  const A = FUMES[hue()], pal = 'fume_' + hue(); FX.star(x, y, z, 1.1 * k, pal, { dur: 0.13, points: 10 }); FX.flare(x, y, z, { size: 2.4 * k, grow: 1.7, dur: 0.22, color: A.core, opacity: 0.55 });
  FX.burst(x, y, z, { n: Math.round(12 * k), speed: 5.5, up: 5, size: 0.19, life: 0.65, grav: 17, ramp: { from: [A.hot, A.core], to: A.deep, shape: 'drop' } }); for (let i = 0; i < 4; i++) FX.smoke(x, y, z, rand(0.3, 0.5) * k, rand(0.4, 0.7), { pal, vx: rand(-2.4, 2.4), vy: rand(0.6, 2.4), vz: rand(-2.4, 2.4), grow: 1.9 });
}

// ================================================================ what one of them can do. Each of these is its state for a while
const still = (e) => { const w = e.w; if (w.tele) { w.tele.cancel(); w.tele = null; } };
function under(e, rest = rand(1.3, 2.6)) {
  const w = e.w, M = ring(), a = bearing(M, w.x, w.z); still(e); w.mode = 'swim'; w.s = w.y - M.y; w.goal = null; w.look = null; w.way = angDiff(a, w.yaw) >= 0 ? 1 : -1; w.v = 6; w.dive = 0.5; w.rest = rest; w.want = 0.14; w.d = 3.6; e.burnT = 0;
}
const DO = {
  swim(e, w, dt, M) {
    const r = about(M, w.x, w.z), a = bearing(M, w.x, w.z), g = w.goal, wet = flooded(M), edge = rim(M), lane = g ? edge + 0.35 : wet ? edge + 0.7 + w.lane * 2.1 : M.r0 + 1.75 + w.lane * 1.85;
    if (g) { if ((g.t += dt) > 5) { w.goal = null; return; } const q = angDiff(a, g.a); if (Math.abs(q) > 0.12) w.way = Math.sign(q); }
    const want = a + w.way * (PI / 2 - clamp((lane - r) * 0.6, -1, 1)); turn(w, want, g ? 5.4 : 3.8, dt);
    w.v = damp(w.v, g ? 9.4 : e.asleep ? 3.2 : w.pace, 3, dt); w.d += w.v * dt; w.dive -= dt;
    // under the causeways it goes deep, and when it is about to come up; all that shows then is what it pushes before it
    const low = g || w.dive > 0 ? -0.98 : wave(w, w.d), was = w.s, stony = !wet && r < M.r0 + 0.8; w.s = damp(w.s, stony ? -1.3 * w.S : lerp(-1.1 * w.S, low, clamp01((clearOf(M, w.x, w.z) - 0.8) / 1.5)), stony ? 30 : 13, dt);
    go(w, Math.cos(w.yaw) * w.v, (M.y + w.s - w.y) / dt, Math.sin(w.yaw) * w.v, dt, true); w.want = 0.12; w.look = null;
    if (was < -0.2 !== w.s < -0.2) ripple(w); if ((w.wake = (w.wake || 0) - dt) < 0 && w.s > -1.05) { w.wake = g ? 0.07 : 0.16; ripple(w, g ? 0.75 : 0.6); if (g) boil(w.x, w.z, 0.8); }
    if (g && Math.abs(angDiff(a, g.a)) * r < 0.5 && Math.abs(r - lane) < 1.5) { if (g.act === 'star') { w.mode = 'lurk'; w.goal = null; w.t = 0; } else come(e, g.act, M); }
  },
  // waiting for the others
  lurk(e, w, dt, M) { w.t += dt; w.s = damp(w.s, -1.0, 6, dt); go(w, 0, (M.y + w.s - w.y) / dt, 0, dt, true); if (chance(dt * 9)) boil(w.x, w.z); if (w.t > 4) under(e); },
  // out of the poison, and up; it leans away from where it will go
  rise(e, w, dt, M) {
    w.t += dt; const k = w.t / w.wind, S = w.S, free = k < 0.56 && w.act !== 'star' && w.act !== 'arch';
    if (free) { sight(e, M); if (w.tele && w.act !== 'spit') { w.tele.ang = w.aim; w.tele.mark.reach = w.long; } }
    if (!w.told && w.t > w.wind - 0.2) { w.told = true; e.glint(); }
    const up = smooth(clamp01(k * 1.6)), back = smooth(clamp01((k - 0.6) / 0.4)), out = -(0.45 * up + 0.6 * back) * S, c = Math.cos(w.aim), s = Math.sin(w.aim);
    go(w, (w.bx + c * out - w.x) * 9, (lerp(w.y0, w.top, up) - 0.24 * S * back - w.y) * 12, (w.bz + s * out - w.z) * 9, dt, false);
    w.yaw = w.aim; w.look = (w.look || new V3()).set(c * 0.93, 0.36 - 0.5 * up, s * 0.93).normalize(); w.want = 0.2 + 0.85 * smooth(clamp01(k * 1.3)); if (k < 0.35 && chance(dt * 26)) boil(w.bx, w.bz, 1.1);
    if (k < 1) return;
    for (const q of w.T) q.h = HANG * 0.8;
    if (w.act === 'spit') { w.mode = 'spit'; w.t = 0; w.shot = 0; } else if (w.act === 'bite') lunge(e, w); else spring(e, w, M);
    const P = pack(e); if (P && w.act !== 'star') P.wait = PAUSE[P.phase - 1];
  },
  // through the air
  leap(e, w, dt, M) {
    w.t += dt; w.vy -= w.g * dt; go(w, w.vx, w.vy, w.vz, dt, false); w.look = null; w.want = w.act === 'arch' ? 0.75 : w.hit ? 0.05 : 1;
    if (w.act !== 'arch') maul(e, w, w.blow, 10); else while (w.drops.length && w.t > w.drops[0].t) { const q = w.drops.shift(); drop(w, q, M); }
    if (w.vy > 0) return; const on = stone(M, w.x, w.z), y = M.floor + 0.42 * w.S;
    if (on && w.y <= y && w.act !== 'arch') { w.y = y; w.mode = 'skid'; w.t = 0; w.v = Math.hypot(w.vx, w.vz) * (w.swat ? 0.3 : 0.82); w.want = 0.1; pound(w.x, w.z, M.floor, (w.swat ? 1.9 : 1.35) * w.S, { soft: true }); FX.dust(w.x, w.z, 7, M.floor + 0.1, 4); FX.shake(0.22 * w.S); Audio.play('land'); }
    else if (!on && w.y < M.y - 0.1) { plunge(e); under(e); }
  },
  skid(e, w, dt, M) {
    w.v *= Math.exp(-5.2 * dt); if (w.v > 3) maul(e, w, w.blow, 9); flat(e, w, w.v, dt, M); if (!stone(M, w.x, w.z)) { over(e, w); return; }
    if (w.v < 0.5) { w.mode = 'lie'; w.t = w.long2 || LIE; if (w.swat) w.t += 0.9; }
  },
  // Out of its element, and out of breath
  lie(e, w, dt, M) {
    w.t -= e.stunT > 0 ? 0 : dt; w.want = 0.5 + 0.14 * Math.sin(e.t * 5.4); flat(e, w, 0, dt, M); const a = w.yaw + Math.sin(e.t * 2.1) * 0.34; w.look = (w.look || new V3()).set(Math.cos(a), 0.12 + 0.1 * Math.sin(e.t * 3.3), Math.sin(a)).normalize();
    if (w.t < 0) homeward(e, w, M);
  },
  crawl(e, w, dt, M) {
    w.t += dt; w.look = null; w.want = 0.16; w.v = damp(w.v, 6.2, 4, dt); turn(w, Math.atan2(w.ez - w.z, w.ex - w.x), 3.7, dt); if (!w.hit && w.v > 2.5 && hurtPlayerCircle(w.x, w.z, 0.5 * w.S, 8 * e.dmgMul, { kb: 8, y: w.y - 0.5, height: 1.1, attacker: e, src: 'melee' })) w.hit = true;
    const y = w.yaw; w.yaw += Math.sin(w.t * 9) * 0.5; flat(e, w, w.v, dt, M); w.yaw = y; if (w.t > 6) homeward(e, w, M);
    if (!stone(M, w.x, w.z) || about(M, w.x, w.z) > (flooded(M) ? M.front + 0.5 : M.r0 - 0.35)) over(e, w);
  },
  // over the rim, and in
  over(e, w, dt, M) { w.vy -= 23 * dt; const v = Math.max(4.4, w.v); go(w, Math.cos(w.yaw) * v, w.vy, Math.sin(w.yaw) * v, dt, false); if (w.y < M.y - 0.1 && w.vy < 0) { plunge(e, 0.8); under(e); } },
  lunge(e, w, dt, M) { w.t += dt; go(w, w.vx, (M.floor + 0.42 * w.S - w.y) * 7, w.vz, dt, false); w.want = w.hit ? 0.05 : 1; w.look = null; maul(e, w, 18, 9); if (w.t >= 0.17) { w.mode = 'held'; w.t = 1.3; w.want = 0.05; Audio.play('thunk'); FX.star(w.x + Math.cos(w.yaw) * 0.9 * w.S, w.y, w.z + Math.sin(w.yaw) * 0.9 * w.S, 0.8, 'white', { dur: 0.1 }); } },
  held(e, w, dt, M) { w.t -= e.stunT > 0 ? 0 : dt; w.want = w.t < 1.05 ? 0.42 + 0.12 * Math.sin(e.t * 6) : 0.05; if (stone(M, w.x, w.z)) w.y = damp(w.y, M.floor + 0.42 * w.S, 9, dt); if (w.t < 0) back(e, 8); },
  spit(e, w, dt, M) {
    w.t += dt; const p = target(), n = w.eldest ? 2 : 3; sight(e, M); w.look.set(Math.cos(w.aim) * 0.96, -0.12, Math.sin(w.aim) * 0.96).normalize(); w.yaw = w.aim; w.want = 0.75 + 0.25 * Math.sin(e.t * 20);
    if (w.shot < n && w.t > w.shot * 0.42) { const o = w.shot ? 2.3 : 0, a = rand(0, TAU); let x = p.x + Math.cos(a) * o, z = p.z + Math.sin(a) * o; if (!stone(M, x, z)) { x = p.x; z = p.z; } w.shot++; glob(e, w, x, z, M); w.gape = 1.1; w.y -= 0.12; }
    if (w.t > n * 0.42 + 0.35) back(e, 6);
  },
  // back down the way it came
  back(e, w, dt, M) { w.acc += w.v * dt; w.want = 0.1; const T = w.T; while (w.acc >= TP && T.length > 40) { const q = T.pop(); w.x = q.x; w.y = q.y; w.z = q.z; w.acc -= TP; } if (w.y < M.y - 0.25 || T.length <= 40) { const n = T.length; w.yaw = Math.atan2(T[n - 1].z - T[n - 5].z, T[n - 1].x - T[n - 5].x); ripple(w, 1.4); under(e); } },
  rear(e, w, dt, M) {
    w.t += dt; const p = target(), up = smooth(clamp01(w.t * 1.7)); w.aim = Math.atan2(p.z - w.bz, p.x - w.bx); const c = Math.cos(w.aim), s = Math.sin(w.aim), q = Math.sin(e.t * 1.7 + w.d) * 0.3; go(w, (w.bx - c * 0.5 * up - s * q - w.x) * 7, (lerp(w.y0, w.top, up) + Math.sin(e.t * 2.3) * 0.14 - w.y) * 9, (w.bz - s * 0.5 * up + c * q - w.z) * 7, dt, false);
    w.yaw = w.aim; w.look = (w.look || new V3()).set(c, -0.16, s).normalize(); w.want = 0.72 + 0.25 * Math.sin(e.t * 9 + w.d); if (w.t > w.until) back(e, 7);
  },
  // out of its pod: it lets itself fall
  hatch(e, w, dt, M) { w.vy -= 15 * dt; w.puff = -0.45 * clamp01(1 - w.y0 / 0.4); w.y0 += dt; go(w, w.vx, w.vy, w.vz, dt, false); w.want = 0.7; if (w.y < M.y - 0.1) { w.puff = 0; plunge(e, 0.9); under(e, 1.4); } },
  // the eldest, beaten: it heaves itself out onto the stone, and there it lies
  heave(e, w, dt, M) { w.vy -= w.g * dt; go(w, w.vx, w.vy, w.vz, dt, false); w.want = 0.9; w.look = null; if (w.vy < 0 && w.y <= M.floor + 0.42 * w.S) { w.y = M.floor + 0.42 * w.S; w.mode = 'beaten'; w.v = 3; pound(w.x, w.z, M.floor, 3, { pal: 'ire' }); FX.shake(0.6); Audio.play('heavyHit'); Audio.play('growl'); } },
  beaten(e, w, dt, M) { w.v *= Math.exp(-6 * dt); flat(e, w, w.v, dt, M); w.want = 0.5 + 0.1 * Math.sin(e.t * 1.9); w.look = (w.look || new V3()).set(Math.cos(w.yaw), 0.02, Math.sin(w.yaw)); },
};
// along the stone
function flat(e, w, v, dt, M) { const y = M.floor + 0.42 * w.S; go(w, Math.cos(w.yaw) * v, (y - w.y) * 8, Math.sin(w.yaw) * v, dt, false); if (v < 0.5) w.dir.set(Math.cos(w.yaw), 0, Math.sin(w.yaw)); }
function maul(e, w, dmg, kb) { if (w.hit || w.swat) return; if (hurtPlayerCircle(w.x, w.z, 0.66 * w.S, dmg * e.dmgMul, { kb, y: w.y - 0.9, height: 1.75, attacker: e, src: 'melee', fromX: w.x - Math.cos(w.yaw), fromZ: w.z - Math.sin(w.yaw) })) { w.hit = true; w.gape = 0.05; FX.hitstop(0.05); FX.shake(0.4); Audio.play('heavyHit'); } }
function over(e, w) { w.mode = 'over'; w.t = 0; w.vy = 2.4; w.look = null; w.want = 0.1; still(e); }
function back(e, v) { const w = e.w; still(e); w.mode = 'back'; w.v = v; w.acc = 0; }
// where it goes in again: near, ahead of it, and not where a causeway is
function homeward(e, w, M) {
  let best = 1e9; const R = flooded(M) ? M.front + 1 : M.r0 + 1.4;
  for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU, x = M.x + Math.cos(a) * R, z = M.z + Math.sin(a) * R; if (clearOf(M, x, z) < 1.5) continue; const c = Math.hypot(x - w.x, z - w.z) + Math.abs(angDiff(w.yaw, Math.atan2(z - w.z, x - w.x))) * 1.9; if (c < best) { best = c; w.ex = x; w.ez = z; } }
  w.mode = 'crawl'; w.t = 0; w.v = 1; w.hit = false; w.look = null;
}

// ---- coming up ----
function sight(e, M) {
  const w = e.w, p = target(), q = w.act === 'pounce' ? 0.2 : 0, star = w.act === 'star', x = star ? M.x : p.x + clamp(p.vx || 0, -7, 7) * q, z = star ? M.z : p.z + clamp(p.vz || 0, -7, 7) * q, d = Math.hypot(x - w.bx, z - w.bz);
  w.aim = Math.atan2(z - w.bz, x - w.bx); w.far = star ? d - 4.6 : clamp(d + 1, 4, 12.6); w.long = w.act === 'bite' ? 4.5 * Math.sqrt(w.S) : w.far - 1.2 + 2.4;
}
function come(e, act, M) {
  const w = e.w, p = target(), a = bearing(M, w.x, w.z), R = rim(M); w.bx = M.x + Math.cos(a) * R; w.bz = M.z + Math.sin(a) * R;
  const d = Math.hypot(p.x - w.bx, p.z - w.bz); if (act === 'bite' && d > 5.2) act = 'pounce'; else if (act === 'pounce' && d < 3.3) act = 'bite';
  const Q = MOVES[act], P = pack(e); Object.assign(w, { mode: 'rise', act, t: 0, wind: Q.wind * (act === 'star' || !P ? 1 : 1.06 - 0.06 * P.phase), top: M.floor + (Q.high + 0.35) * w.S, y0: w.y, goal: null, hit: false, told: false, swat: false, long2: 0, blow: w.eldest ? 19 : 22 });
  sight(e, M); const y = M.floor + (M.k > 0.9 ? 0.075 : 0), c = Math.cos(w.aim), s = Math.sin(w.aim);
  if (act === 'pounce' || act === 'star' || act === 'bite') w.tele = FX.teleLine(w.bx + c * 1.15, w.bz + s * 1.15, w.aim, w.long, 1.32 * w.S, w.wind, { y });
  else if (act === 'arch') aloft(e, w, M, y);
  plunge(e, 0.7); Audio.play('whelp', w.eldest ? rand(0.95, 1.25) : 0.62);
}
// the leap itself
function spring(e, w, M) {
  still(e); const x = w.act === 'arch' ? w.ex : w.bx + Math.cos(w.aim) * w.far, z = w.act === 'arch' ? w.ez : w.bz + Math.sin(w.aim) * w.far, dx = x - w.x, dz = z - w.z, d = Math.hypot(dx, dz), T = w.act === 'arch' ? w.span : clamp(d / 13.5, 0.42, 0.85), y = w.act === 'arch' ? M.y - 0.2 : M.floor + 0.42 * w.S;
  w.g = w.act === 'arch' ? 19.5 : GR; w.vx = dx / T; w.vz = dz / T; w.vy = (y - w.y) / T + (w.g * T) / 2; w.yaw = Math.atan2(dz, dx); w.mode = 'leap'; w.t = 0; if (w.act === 'star') w.long2 = 2.5;
  FX.gust(w.x, w.y, w.z, w.vx / 14, w.vy / 14, w.vz / 14, 1.1 * w.S, 'gust'); boil(w.bx, w.bz, 1.3); boil(w.bx, w.bz, 1.3); Audio.play('heavySwing');
}
function lunge(e, w) { still(e); const v = (4.3 * Math.sqrt(w.S)) / 0.17; w.mode = 'lunge'; w.t = 0; w.vx = Math.cos(w.aim) * v; w.vz = Math.sin(w.aim) * v; w.yaw = w.aim; Audio.play('swing', 0.7); }
// From one side of the ring to the other, high over whoever stands between; what drips from it leaves clouds
function aloft(e, w, M, y) {
  const far = (a) => { const c = Math.cos(a), s = Math.sin(a), u = w.bx - M.x, v = w.bz - M.z, b = u * c + v * s; return -b + Math.sqrt(Math.max(0, b * b - u * u - v * v + (M.r0 + 2.4) ** 2)); };
  let a = w.aim; for (const o of [0, 0.12, -0.12, 0.24, -0.24, 0.36, -0.36, 0.5, -0.5]) { const q = far(w.aim + o); if (clearOf(M, w.bx + Math.cos(w.aim + o) * q, w.bz + Math.sin(w.aim + o) * q) > 1.5) { a = w.aim + o; break; } }
  const l = far(a); w.aim = a; w.ex = w.bx + Math.cos(a) * l; w.ez = w.bz + Math.sin(a) * l; w.span = 0.78 + l * 0.026; w.drops = [];
  for (const k of [0.27, 0.45, 0.63, 0.8]) { const x = w.bx + Math.cos(a) * l * k, z = w.bz + Math.sin(a) * l * k; if (about(M, x, z) > M.r0 - 1) continue; const T = 0.42; w.drops.push({ x, z, t: k * w.span - 0.1, T }); FX.teleCircle(x, z, 1.35, w.wind + k * w.span - 0.1 + T, { y }); }
}
function drop(w, q, M) { const vy = -(w.y - M.floor - 0.1) / q.T + 0.5 * 20 * q.T; spawnProjectile({ kind: 'spit', fume: hue(), x: w.x, y: w.y - 0.3, z: w.z, ang: Math.atan2(q.z - w.z, q.x - w.x), speed: Math.hypot(q.x - w.x, q.z - w.z) / q.T, vy, grav: 20, life: 1.6, owner: 'enemy', dmg: 6, kb: 3, size: 0.7, src: 'shot', onLand(o) { cloud(o.x, o.z, { r: 1.5, dur: 2.7, hue: hue(), mine: o.owner === 'player', dps: 9 }); } }); }
function glob(e, w, x, z, M) {
  const T = 0.85, g = 21, c = w.hdir, X = w.x + c.x * 0.8 * w.S, Y = w.y + c.y * 0.8 * w.S, Z = w.z + c.z * 0.8 * w.S, y = stone(M, x, z) ? M.floor : target().y, A = FUMES[hue()];
  spawnProjectile({ kind: 'spit', fume: hue(), x: X, y: Y, z: Z, ang: Math.atan2(z - Z, x - X), speed: Math.hypot(x - X, z - Z) / T, vy: (y + 0.1 - Y) / T + (g * T) / 2, grav: g, life: 2.4, owner: 'enemy', from: e, dmg: 9 * e.dmgMul, kb: 5, size: 0.9, src: 'shot', onLand(q) { cloud(q.x, q.z, { y: stone(M, q.x, q.z) ? M.floor : M.y, r: 1.8, dur: 3, hue: hue(), mine: q.owner === 'player', dps: 9 }); } });
  FX.teleCircle(x, z, 1.6, T, { y: y + (M.k > 0.9 ? 0.075 : 0) }); FX.flare(X, Y, Z, { size: 1.8, grow: 1.6, dur: 0.2, color: A.core, opacity: 0.55 }); FX.light(X, Y, Z, { color: A.core, r: 5, power: 1.6, dur: 0.25 }); Audio.play('hiss');
}
function rear(e, until) { const w = e.w, M = ring(), a = bearing(M, w.x, w.z), r = Math.max(rim(M) + 0.3, Math.min(about(M, w.x, w.z), M.r1 - 1.5)); Object.assign(w, { mode: 'rear', act: '', t: 0, until, y0: w.y, top: M.floor + 1.5 * w.S, bx: M.x + Math.cos(a) * r, bz: M.z + Math.sin(a) * r, goal: null }); plunge(e, 0.6); }

// ================================================================ the pack
const pack = (e) => e.pack || (e.w.eldest && e.w.eldest.pack);
const all = (P) => [P.eldest, ...P.young];
// Whoever of these can be in the right place soonest is sent there. What place that is depends on what it is to do.
function send(list, act) {
  const M = ring(), p = target(), P = pack(list[0]), R = rim(M), at = bearing(M, p.x, p.z), n = act === 'bite' ? 9 : 30; let best = null, bc = 1e9;
  for (const e of list) {
    const w = e.w, here = bearing(M, w.x, w.z);
    for (let i = 0; i < n; i++) {
      const a = act === 'bite' ? at + (i - 4) * 0.07 : (i / n) * TAU + w.d, x = M.x + Math.cos(a) * R, z = M.z + Math.sin(a) * R, d = Math.hypot(p.x - x, p.z - z); if (clearOf(M, x, z) < 1.6) continue;
      let c = Math.abs(angDiff(here, a)) * 1.45 + rand(0, 0.7);
      if (act === 'pounce') { if (d > 12.4 || d < 3.4) continue; const lx = p.x + ((p.x - x) / d) * 2.6, lz = p.z + ((p.z - z) / d) * 2.6; c += Math.abs(d - 7.5) * 0.08 + (about(M, lx, lz) > M.r0 - 0.9 ? 1.7 : 0); }
      else if (act === 'bite') { if (d > 4.6) continue; } else if (d < 6) continue;
      for (const q of all(P)) if (q !== e && q.alive && (q.w.goal || BUSY.has(q.w.mode)) && Math.abs(angDiff(q.w.goal ? q.w.goal.a : bearing(M, q.w.x, q.w.z), a)) < 0.4) c += 2;
      if (c < bc) { bc = c; best = { w, a }; }
    }
  }
  if (!best) return false; best.w.goal = { a: best.a, act, t: 0 }; return true;
}
function spawnYoung(e, lane) {
  const o = e.opts, q = spawnEnemy('youngling', e.x, e.z, { silent: true, hpMul: o.hpMul, dmgMul: o.dmgMul, speedMul: o.speedMul }); q.w.eldest = e; q.asleep = e.asleep; q.w.lane = lane; q.w.way = lane ? -1 : 1; e.pack.young.push(q); return q;
}
// Whatever one of them loses, all of them lose
function drain(q) {
  const w = q.w, e = w.eldest, hp = Math.max(0, q.hp), lost = w.last - hp; w.last = hp; if (!e || !e.alive || e.downT > 0 || e.doomed || lost <= 0) return;
  e.hp -= lost; if (e.hp <= 1) { e.hp = 1; e.fallToKnees(); }
}
function direct(e, dt) {
  const P = e.pack, M = ring(), k = e.hp / e.maxHp, p = G.player; P.young = P.young.filter((q) => q.alive);
  // those in one lane keep apart
  for (const q of all(P)) { q.w.pace = q === e ? 5 : 5.7; if (q.w.mode === 'swim' && !q.w.goal) for (const o of all(P)) if (o !== q && o.w.mode === 'swim' && o.w.lane === q.w.lane) { const gap = ((angDiff(bearing(M, q.w.x, q.w.z), bearing(M, o.w.x, o.w.z)) * q.w.way + TAU) % TAU) * 13; if (gap < 7.5) q.w.pace = 4; } }
  if (e.asleep || !e.alive || e.downT > 0) return;
  if (!P.on) {
    P.on = true; P.intro = 2.9; P.wait = 0.5; P.own = rand(8, 10); Audio.play('brood');
    for (const q of P.young) { q.asleep = false; if (clearOf(M, q.w.x, q.w.z) > 1.4) rear(q, rand(1.5, 2)); } send([e], 'arch');
  }
  if (G.state === 'dead') { if (!P.sated) { P.sated = true; for (const q of all(P)) { still(q); if (UNDER.has(q.w.mode) && clearOf(M, q.w.x, q.w.z) > 1.2) rear(q, 1e9); } } return; }
  if (P.phase < 3 && k < (P.phase === 1 ? 0.66 : 0.33) && !P.tide && !P.star) { P.phase++; P.tide = { t: 0, hold: P.phase === 2 ? 5.6 : 6.8, said: false }; P.hatch = Math.min(P.hatch, 1.5); }
  if (P.tide) flow(P, M, dt); hatching(e, P, M, dt);
  if (P.intro > 0) { P.intro -= dt; return; }
  if (P.star) { together(P, M, dt); return; }
  P.own -= dt; if ((P.wait -= dt) > 0 || (P.tide && P.tide.t < 2.2)) return;
  if (all(P).filter((q) => q.w.goal || BUSY.has(q.w.mode)).length >= AT_ONCE[P.phase - 1]) return;
  const free = (q) => q.w.mode === 'swim' && !q.w.goal && q.w.rest <= 0, kids = P.young.filter(free), near = about(M, target().x, target().z) > (flooded(M) ? M.front : M.r0) - 3.4;
  if ((P.own <= 0 || !P.young.length) && free(e)) { P.own = P.young.length ? rand(8, 11) : 0; const act = P.tide ? 'pounce' : near && chance(0.4) ? 'bite' : ['pounce', 'arch', 'pounce', 'spit'][P.turn++ % 4]; if (send([e], act) || send([e], 'pounce')) return; }
  if (!kids.length) return;
  const act = near && chance(0.6) ? 'bite' : !P.tide && chance(0.14 + 0.05 * P.phase) ? 'spit' : 'pounce'; if (!send(kids, act)) send(kids, 'pounce') || send(kids, 'spit'); void p;
}
// ---- the ring rises, runs in, and runs back ----
function flow(P, M, dt) {
  const Q = P.tide, was = Q.t, out = M.r0 + 1.4; Q.t += dt; const t = Q.t, end = 3.4 + Q.hold;
  if (was === 0) { Audio.play('tide'); FX.shake(0.5); UI.toast('The ring is rising', 'Get inside the circle of teeth'); }
  if (t < 3.4) { for (let i = 0; i < 2; i++) if (chance(dt * 34)) { const a = rand(0, TAU), r = rand(M.r0 + 0.8, M.r1 - 1); boil(M.x + Math.cos(a) * r, M.z + Math.sin(a) * r, 1.2); } if (chance(dt * 5)) FX.shake(0.12); }
  const front = lerp(out, TIDEMARK, smooth(clamp01((t - 2) / 1.4))) + (out - TIDEMARK) * smooth(clamp01((t - end) / 1.5));
  M.set(smooth(clamp01((t - 0.5) / 1.4)) * (1 - smooth(clamp01((t - end - 1.4) / 1.3))), front);
  if (t > 2 && t < end + 1.4 && chance(dt * 16)) { const a = rand(0, TAU), r = M.front + 0.3; FX.smoke(M.x + Math.cos(a) * r, M.floor + 0.12, M.z + Math.sin(a) * r, rand(0.16, 0.3), rand(0.3, 0.6), { pal: 'fume_' + hue(), vy: rand(0.4, 1.1), grow: 1.8 }); }
  if (was < end && t >= end) P.star = { t: 0, set: false };
  if (t > end + 2.8) { M.set(0, out); P.tide = null; }
}
// what is left of it goes, when the eldest is beaten
function ebb(P, M, dt) { if (!P.tide && M.k <= 0) return; P.tide = null; const out = M.r0 + 1.4; if (M.front < out) M.set(M.k, Math.min(out, M.front + 7 * dt)); else M.set(Math.max(0, M.k - 1.1 * dt), out); }
// ---- from every side, all of them ----
function together(P, M, dt) {
  const Q = P.star; Q.t += dt; const ready = (q) => q.w.mode === 'swim' || q.w.mode === 'lurk';
  if (!Q.set) {
    if (P.tide && P.tide.t < 3.4 + P.tide.hold + 1.7) return; Q.set = true; Q.t = 0; const L = all(P).filter((q) => q.alive), n = L.length; if (n < 3) { P.star = null; return; }
    let best = -1, o = 0; for (let i = 0; i < 48; i++) { let c = 9; for (let j = 0; j < n; j++) { const a = (i / 48) * (TAU / n) + (j / n) * TAU; c = Math.min(c, clearOf(M, M.x + Math.cos(a) * rim(M), M.z + Math.sin(a) * rim(M))); } if (c > best) { best = c; o = (i / 48) * (TAU / n); } }
    const slots = Array.from({ length: n }, (_, j) => o + (j / n) * TAU); Q.who = [];
    for (const q of L) { const here = bearing(M, q.w.x, q.w.z); slots.sort((a, b) => Math.abs(angDiff(here, a)) - Math.abs(angDiff(here, b))); const a = slots.shift(); if (ready(q)) { q.w.goal = { a, act: 'star', t: 0 }; q.w.mode = 'swim'; Q.who.push(q); } }
    return;
  }
  Q.who = Q.who.filter((q) => q.alive && ready(q));
  if (Q.who.length && Q.t < 4.2 && Q.who.some((q) => q.w.mode !== 'lurk')) return;
  if (Q.who.length) { Audio.play('brood'); for (const q of Q.who) if (q.w.mode === 'lurk') come(q, 'star', M); } P.star = null; P.wait = 4.4;
}
// ---- the pods ----
function hatching(e, P, M, dt) {
  const pods = Terrain.deep ? Gyre.pods : null; if (!pods) return; P.hatch -= dt;
  const left = pods.list.filter((q) => !q.spent && !P.eggs.some((g) => g.q === q)), n = P.young.length + P.eggs.length;
  if (n < HOW_MANY[P.phase - 1] && P.hatch <= 0 && left.length && e.hp > P.young.reduce((s, q) => s + q.hp, 0) + YOUNG * (e.opts.hpMul || 1) * 0.4) { P.eggs.push({ q: left[Math.floor(Math.random() * left.length)], t: 0 }); P.hatch = rand(3.4, 5); }
  for (const g of P.eggs) {
    const q = g.q; g.t += dt; const k = clamp01(g.t / 0.95); q.swell = smooth(k) * (1 + 0.16 * Math.sin(g.t * 34) * k); pods.place(q); if (k < 1) continue;
    q.spent = true; q.swell = 0; pods.place(q); g.done = true; gush(q.x, q.y, q.z, 1.5); Audio.play('squelch'); Audio.play('pop');
    const y = spawnYoung(e, P.young.filter((o) => !o.w.lane).length > P.young.length / 2 ? 1 : 0), w = y.w, c = Math.cos(q.a), s = Math.sin(q.a); y.asleep = false; w.x = q.x; w.y = q.y - 0.3; w.z = q.z; w.T.length = 0;
    for (let i = 0; i < 48; i++) w.T.push({ x: q.x + c * 0.02 * (48 - i), y: q.y - 0.3 + 0.004 * (48 - i), z: q.z + s * 0.02 * (48 - i), s: null, h: 0.5, v: 0, lies: false });
    w.mode = 'hatch'; w.vx = -c * 2.6; w.vz = -s * 2.6; w.vy = 0.8; w.y0 = 0; w.yaw = Math.atan2(-s, -c); w.dir.set(-c, 0, -s); w.hdir.copy(w.dir);
  }
  P.eggs = P.eggs.filter((g) => !g.done);
}

// ================================================================ the frame
const _a = new V3(), _b = new V3(), _d = new V3(), _p = Array.from({ length: YN + 1 }, () => new V3());
function act(e, dt) {
  const w = e.w, M = ring(); if (w.eldest && w.eldest.gone) { e.alive = false; e.sink = 9; return; }
  if (!e.alive) { dying(e, w, dt, M); return; }
  if (e.pack) { direct(e, dt); if (e.downT > 0) ebb(e.pack, M, dt); }
  if (dt > 1e-5) { w.rest -= dt; DO[w.mode](e, w, dt, M); settle(w, dt, M); }
  if (!e.untargetable && chance(dt * (1 + 15 * (1 - e.hp / e.maxHp)))) { const q = w.segs[Math.floor(rand(0, 7))]; if (q.y > M.y) FX.smoke(q.x, q.y + q.r * 0.6, q.z, rand(0.1, 0.19), rand(0.35, 0.6), { pal: 'fume_' + hue(), vy: rand(0.8, 1.6), grow: 1.8 }); }          // the more it is hurt the more it leaks
  where(e, w, M); draw(e, w, dt, M);
}
// what the rest of the game knows of it
function where(e, w, M) {
  e.x = w.x; e.z = w.z; e.y = w.y - 0.42 * w.S; e.facing = w.yaw; const hid = UNDER.has(w.mode) || w.y < M.y + 0.05 || (w.mode === 'heave');
  e.untargetable = hid; e.noCollide = hid || !LYING.has(w.mode); e.depth = hid ? 1 : 0;
}
// Which side of a part is up. Rearing it has its back to the wall, leaping to the sky; in between it must not roll over
function upright(up, d, aim, dt) {
  const c = Math.cos(aim), s = Math.sin(aim); _b.set(-c * d.y, d.x * c + d.z * s + Math.abs(d.z * c - d.x * s), -s * d.y); _b.addScaledVector(d, -_b.dot(d)); if (_b.lengthSq() < 0.02) return; _b.normalize();
  if (up.dot(_b) < -0.8) { up.x += s * 0.5; up.z -= c * 0.5; } up.lerp(_b, 1 - Math.exp(-16 * dt)).normalize();
}
function draw(e, w, dt, M) {
  const S = w.S, J = w.J, H = J.head; w.gape = damp(w.gape, w.want, w.want < w.gape ? 24 : 11, dt);
  for (let k = 0; k < YPET; k++) w.pets[k].b.quaternion.setFromAxisAngle(w.pets[k].axis, -0.02 + w.gape * 1.24 + Math.sin(e.t * 3.1 + k * 1.7) * 0.06 * w.gape);
  const f = 0.5 - 0.95 * w.gape + Math.sin(e.t * 2.7 + w.lane) * 0.15; J.gilL.rotation.set(0, f, 0); J.gilR.rotation.set(0, -f, 0);
  w.hdir.lerp(w.look || w.dir, 1 - Math.exp(-13 * dt)).normalize(); H.position.set(w.x, w.y, w.z); orient(H, w.hdir, w.up); const fat = S * (1 + w.puff); H.scale.setScalar(w.headless ? 0.001 : fat);
  w.throat.position.copy(w.hdir).multiplyScalar(0.62 * S).add(H.position); w.throat.material.opacity = w.headless || w.y < M.y ? 0 : w.gape * (0.42 + 0.06 * Math.sin(e.t * 11));
  // the body lies along the way the head has come, each part at its true distance behind the one before it
  let x = w.x, y = w.y, z = w.z, i = w.T.length - 1, left = YSP * S, k = 0; const T = w.T; _p[0].set(x, y, z);
  while (k < YN) {
    if (i >= 0) { const q = T[i], dx = q.x - x, dy = q.y - y, dz = q.z - z, d = Math.hypot(dx, dy, dz); if (d < left) { left -= d; x = q.x; y = q.y; z = q.z; i--; continue; } const u = left / d; x += dx * u; y += dy * u; z += dz * u; }
    left = YSP * S; _p[++k].set(x, y, z);
  }
  // Out of the poison that way is rounded off: it goes straight up and then straight out, and a worm has no elbows. No part turns
  // further from the one before it than BEND
  w.soft = damp(w.soft || 0, UNDER.has(w.mode) ? 0 : LYING.has(w.mode) ? 0.4 : 1, 11, dt);
  if (w.soft > 0.02) {
    for (let n = 0; n < 3; n++) { _a.copy(_p[0]); for (let j = 1; j < YN; j++) { _b.copy(_p[j]); _p[j].lerp(_a.add(_p[j + 1]).multiplyScalar(0.5), 0.5 * w.soft); _a.copy(_b); } }
    const most = lerp(PI, BEND, w.soft); _a.copy(w.hdir).negate();
    for (let j = 1; j <= YN; j++) {
      _d.subVectors(_p[j], _p[j - 1]); const l = _d.length(); if (l < 1e-3) _d.copy(_a); else _d.multiplyScalar(1 / l);
      if (j > 1) { const c = clamp(_d.dot(_a), -1, 1), q = Math.acos(c); if (q > most) { _b.copy(_d).addScaledVector(_a, -c); if (_b.lengthSq() < 1e-6) _b.set(-_a.z, 0.3, _a.x); _b.normalize(); _d.copy(_a).multiplyScalar(Math.cos(most)).addScaledVector(_b, Math.sin(most)); } }
      _p[j].copy(_p[j - 1]).addScaledVector(_d, YSP * S); _a.copy(_d);
    }
  }
  const air = !UNDER.has(w.mode) && !LYING.has(w.mode);
  for (k = 0; k < YN; k++) {
    const s = w.segs[k], q = _p[k + 1]; s.x = q.x; s.y = q.y; s.z = q.z; _d.subVectors(_p[k], q); if (_d.lengthSq() > 1e-6) { _d.normalize(); if (air) upright(s.up, _d, w.aim, dt); orient(s.b, _d, s.up); }
    s.b.position.copy(q); const v = 1 + 0.055 * Math.sin(e.t * 5.6 - k * 0.85); s.b.scale.set(fat * v, fat * v, fat);
    if (s.gone) { s.b.scale.setScalar(0.001); if (w.stump) s.b.position.copy(w.stump); }
    const P = s.part; if (P) { P.x = q.x; P.z = q.z; P.y = q.y - s.r; P.untargetable = w.mode === 'heave' || !(q.y > M.floor + 0.28 || (!e.untargetable && q.y > M.y + 0.05)); P.noCollide = e.noCollide || P.untargetable; P.depth = P.untargetable ? 1 : 0; }
  }
  const B = e.meshes[0].boundingSphere, t = w.segs[YN - 1], m = w.segs[4]; B.center.set(m.x, m.y, m.z); B.radius = Math.max(Math.hypot(w.x - m.x, w.y - m.y, w.z - m.z), Math.hypot(t.x - m.x, t.y - m.y, t.z - m.z)) + 2.2 * S;       // all there is of it, for whoever draws the picture
}
// One of the young swells, and bursts. The eldest goes piece by piece, from the tail up, while the gladiator still stands on its skull
function dying(e, w, dt, M) {
  still(e); const P = e.pack, on = stone(M, w.x, w.z), rest = on ? M.floor + 0.4 * w.S : M.y - 0.7 * w.S; w.look = null;
  if (!P || !e.slain) { w.vy = Math.min(0, w.vy) - 22 * dt; if (w.y > rest) { w.y = Math.max(rest, w.y + w.vy * dt); } }
  const gone = (i) => { const s = w.segs[i]; if (s.gone) return; s.gone = true; if (s.y > M.y - 0.2 && (P || i % 2 === 0)) gush(s.x, s.y, s.z, P ? 1.15 : 0.7); };
  if (!P) {
    const k = e.deadT / 0.62; w.want = 0.85; w.puff = Math.min(1, k) * 0.34 + 0.05 * Math.sin(e.deadT * 48) * Math.min(1, k);
    if (k >= 1 && !w.headless) {
      w.headless = true; const s = w.segs[3], hid = w.y < M.y + 0.1; if (hid) { plunge(e, 0.8); } else { gush(w.x, w.y, w.z, 1.3); FX.shake(0.25); Audio.play('pop'); Audio.play('squelch'); if (!w.quiet) cloud(stone(M, s.x, s.z) ? (s.x + w.x) / 2 : w.x, stone(M, s.x, s.z) ? (s.z + w.z) / 2 : w.z, { y: M.floor, r: 1.7, dur: 2.2, hue: hue() }); }
    }
    if (k > 1) for (let i = 0; i < Math.min(YN, Math.floor((e.deadT - 0.62) / 0.035)); i++) gone(i);
    const L = w.segs.find((s) => !s.gone); w.stump = L ? (w.stump || new V3()).set(L.x, L.y, L.z) : w.stump;
  } else {
    ebb(P, M, dt); const n = Math.floor((e.deadT - 0.1) / 0.075); w.want = e.slain ? 0.1 : 0.8; for (let i = 0; i < Math.min(YN, n); i++) gone(e.slain ? YN - 1 - i : i);
    if (n >= (e.slain ? YN + 2 : 1) && !w.headless) { w.headless = true; gush(w.x, w.y, w.z, 2.2); FX.shake(0.6); Audio.play('heavyHit'); }
    const L = e.slain ? w.segs.findLast((s) => !s.gone) || (w.headless ? null : w) : w.segs.find((s) => !s.gone); if (L) w.stump = (w.stump || new V3()).set(L.x, L.y, L.z);
    // and nothing will come out of the last of the pods
    const pods = Terrain.deep && Gyre.pods; if (pods) { const q = pods.list.find((o) => !o.spent); if (q && (P.pop = (P.pop || 0) - dt) < 0) { P.pop = 0.14; q.spent = true; pods.place(q); gush(q.x, q.y, q.z, 1.1); Audio.play('pop'); } }
  }
  settle(w, dt, M); draw(e, w, dt, M); if (w.headless && w.segs.every((s) => s.gone)) e.meshes[0].visible = false;
}

// ---- a blow ----
function struck(e, dmg, o) {
  const w = e.w, hard = o.heavy || o.stun || dmg > (w.eldest ? 0.15 : 0.03) * e.maxHp; if (o.quiet || !hard) return;
  // struck out of the air, it falls where it is, and lies the longer
  if (w.mode === 'leap' && w.act !== 'arch' && !w.swat && BY_HAND.has(o.src)) { w.swat = true; w.vx *= 0.14; w.vz *= 0.14; w.vy = Math.min(w.vy, 1.5); FX.text(e.x, e.y + 1.8, e.z, 'OUT OF THE AIR', 'word'); FX.hitstop(0.07); FX.star(e.x, e.y + 0.6, e.z, 1.6, 'white', { dur: 0.12, points: 9 }); Audio.play('clang'); }
  // and before it has leapt a good one sends it down again
  else if (w.mode === 'rise' || w.mode === 'spit' || w.mode === 'rear') { FX.text(e.x, e.y + 1.8, e.z, 'DRIVEN BACK', 'dim'); back(e, 10); const P = pack(e); if (P) P.wait = Math.min(P.wait, 0.9); }
}

// Something rolls out of it now and then, and comes to lie where the poison does not reach
function leave(e) { const w = e.w, M = ring(), a = bearing(M, w.x, w.z), r = Math.min(about(M, w.x, w.z), TIDEMARK - 1); Pickups.spawn('vial', M.x + Math.cos(a) * r, M.z + Math.sin(a) * r, {}, { from: { x: w.x, y: w.y + 0.5, z: w.z } }); }

TYPES.youngSeg = {
  id: 'youngSeg', name: 'The Devourer\'s Young', r: 0.5, mass: 7, height: 0.9, hp: 1e6, speed: 0, credits: 0, unmoved: true, build() {}, ai() {},
  init(e) { e.flying = e.untargetable = e.noCollide = true; }, animate(e) { if (!e.proxy || !e.proxy.alive || e.proxy.gone) { e.alive = false; e.sink = 9; } },
};
TYPES.youngling = {
  id: 'youngling', name: 'Young of the Devourer', r: 0.6, mass: 7, height: 0.95, hp: YOUNG, speed: 6, credits: 6, unmoved: true, kbMul: 0, poise: true, small: true, cry: 'whelp', loot: () => ({}), get bleeds() { return 'fume_' + hue(); },
  build(e) { build(e, rand(0.94, 1.06), false); }, init(e) { e.flying = e.multi = true; e.w.last = e.hp; limbs(e); put(e, rand(0, TAU), 0); where(e, e.w, ring()); }, ai() {}, animate: act,
  onHurt(e, dmg, o) { drain(e); struck(e, dmg, o); },
  onDeath(e, o) { still(e); if (o.noReward) e.w.quiet = true; const P = pack(e); if (P) { P.hatch = Math.max(P.hatch, rand(3, 4.4)); if (!P.told && !o.noReward) { P.told = true; UI.toast('One blood', 'What one of them loses, all of them lose'); } } drain(e); if (!o.noReward && chance(0.36)) leave(e); },
  dispose(e) { e.gone = true; disposeTree(e.bodyGroup); },
};
TYPES.young = {
  id: 'young', name: 'The Devourer\'s Young', r: 0.82, mass: 12, height: 1.3, hp: ELDEST, speed: 6, credits: 120, boss: true, giant: true, lastStand: true, unmoved: true, kbMul: 0, poise: true, get bleeds() { return 'fume_' + hue(); },
  build(e) { build(e, BIG, true); }, ai() {}, animate: act,
  init(e) {
    e.flying = e.multi = true; e.w.last = e.hp; limbs(e); put(e, 0.9, 1); where(e, e.w, ring()); e.asleep = true;
    const P = e.pack = { eldest: e, young: [], eggs: [], phase: 1, on: false, wait: 1, own: 9, turn: 0, hatch: 0, intro: 0, tide: null, star: null }; for (let i = 0; i < HOW_MANY[0]; i++) put(spawnYoung(e, i % 2), 0.9 + ((i + 1) / 4) * TAU, i % 2); e.asleep = false; for (const q of P.young) q.asleep = true;
  },
  // the eldest feels it more than the others do
  hurtMul: () => 1.5, onHurt(e, dmg, o) { struck(e, dmg, o); },
  onDown(e) {
    const w = e.w, P = e.pack, M = ring(); still(e); Hazards.retire('cloud'); P.eggs.length = 0; P.star = null; for (const q of P.young) if (q.alive) q.die({ noLoot: true, noReward: true });
    if (LYING.has(w.mode)) { w.mode = 'beaten'; w.v = Math.min(w.v, 3); return; }
    const a = bearing(M, w.x, w.z), T = 0.95, x = M.x + Math.cos(a) * 3.6, z = M.z + Math.sin(a) * 3.6; plunge(e); w.mode = 'heave'; w.g = GR; w.vx = (x - w.x) / T; w.vz = (z - w.z) / T; w.vy = (M.floor + 0.42 * w.S - w.y) / T + (GR * T) / 2; w.yaw = Math.atan2(w.vz, w.vx); w.look = null;
  },
  onUp(e) { const P = e.pack; homeward(e, e.w, ring()); P.wait = 1.6; P.own = 0; P.hatch = 1; Audio.play('bossRoar'); FX.shake(0.6); },
  // where the gladiator stands on its skull
  perch: (e) => ({ x: e.w.x + e.w.hdir.x * 0.3, y: e.w.y + 0.5 * BIG, z: e.w.z + e.w.hdir.z * 0.3 }),
  onDeath(e) { still(e); for (const q of e.pack.young) if (q.alive) q.die({ noLoot: true, noReward: true }); FX.shake(1); if (!e.slain) FX.flash(0.3); G.slowmo = 1.3; },
  dispose(e) { e.gone = true; disposeTree(e.bodyGroup); const M = ring(); M.set(0, M.r0 + 1.4); },
};
