// The crowd: a few hundred instanced spectators with arms. They murmur, break
// into uproarious applause, jeer when bored or cheated of blood, and gasp.
//
//   Crowd.cheer(0..1)  Crowd.boo(0..1)  Crowd.gasp()  Crowd.wave()
//
// joy / anger / awe decay on their own; whoever runs the round feeds them.

import { THREE, Geo, MAT } from '../core/gfx.js';
import { TAU, clamp01, damp } from '../core/util.js';
import { FAR_ANG } from '../config.js';
import { FX } from '../core/fx.js';

const DOWN = new THREE.Vector3(0, -1, 0);
const _m = new THREE.Matrix4(), _am = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _d = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1), _c = new THREE.Color();

// Three silhouettes: hooded penitent, gaunt noble in a crooked hat, squat brute.
const SHOULDER = [[0.2, 0.86], [0.15, 0.95], [0.27, 0.7]];
function bodyGeo(kind) {
  const g = new Geo();
  if (kind === 0) {
    g.cyl(0.13, 0.31, 0.95, 6, { p: [0, 0.475, 0], v: [0.04, 0.15] });
    g.sph(0.2, 6, 4, { p: [0, 1.06, -0.03], v: 0.08 });
    g.cone(0.17, 0.5, 5, { p: [0, 1.36, -0.1], r: [-0.35, 0, 0], v: 0.08 });
    g.sph(0.13, 5, 4, { p: [0, 1.04, 0.1], v: 0.7 });
    for (const s of [-1, 1]) g.box(0.045, 0.06, 0.03, { p: [s * 0.05, 1.06, 0.215], v: 0 });
  } else if (kind === 1) {
    g.cyl(0.09, 0.2, 1.06, 5, { p: [0, 0.53, 0], v: [0.04, 0.13] });
    g.cyl(0.25, 0.1, 0.13, 6, { p: [0, 1.02, 0], v: 0.55 });                      // ruff
    g.sph(0.175, 6, 5, { p: [0, 1.24, 0.02], v: 0.82 });
    for (const s of [-1, 1]) g.box(0.075, 0.095, 0.03, { p: [s * 0.068, 1.26, 0.17], v: 0 });
    g.box(0.13, 0.018, 0.03, { p: [0, 1.15, 0.165], v: 0.05 });                   // stitched mouth
    g.cyl(0.26, 0.26, 0.03, 8, { p: [0, 1.4, 0], r: [0.08, 0, 0.12], v: 0.04 });  // brim
    g.cyl(0.12, 0.16, 0.52, 6, { p: [0.05, 1.66, -0.02], r: [0.08, 0, 0.2], v: 0.04 });
    g.cyl(0.165, 0.165, 0.07, 6, { p: [0.015, 1.46, -0.005], r: [0.08, 0, 0.2], v: 0.5 });
  } else {
    g.cyl(0.2, 0.37, 0.8, 6, { p: [0, 0.4, 0], v: [0.05, 0.19] });
    g.sph(0.2, 6, 5, { p: [0, 0.98, 0.03], v: 0.62 });
    g.cyl(0.075, 0.075, 0.03, 8, { p: [-0.07, 1.01, 0.21], r: [Math.PI / 2, 0, 0], v: 1.15 }); // one big staring eye
    g.box(0.03, 0.03, 0.03, { p: [-0.07, 1.01, 0.23], v: 0 });
    g.box(0.05, 0.035, 0.03, { p: [0.08, 1.0, 0.215], v: 0 });
    for (let i = -1; i <= 1; i++) g.cone(0.06, 0.26, 4, { p: [i * 0.1, 1.24, -0.02], r: [0, 0, -i * 0.35], v: 0.05 });
  }
  return g.build();
}
function armGeo() {
  const g = new Geo();
  g.cyl(0.06, 0.045, 0.46, 5, { p: [0, -0.23, 0], v: [0.24, 0.14] });
  g.sph(0.075, 5, 4, { p: [0, -0.5, 0], v: 0.8 });
  return g.build();
}

export const Crowd = {
  joy: 0, anger: 0, awe: 0,          // targets, set by cheer()/boo()/gasp()
  j: 0, a: 0, w: 0,                  // smoothed values that drive the animation
  t: 0, waveAt: -1, cursor: 0, spots: [], bodies: [], arms: null, tossT: 0,

  init(arena) {
    const spots = this.spots = arena.crowdSpots;
    const group = arena.group;
    const byKind = [[], [], []];
    spots.forEach((s, i) => { s.kind3 = s.style % 3; s.slot = byKind[s.kind3].length; byKind[s.kind3].push(i); });
    this.bodies = byKind.map((list, k) => {
      const m = new THREE.InstancedMesh(bodyGeo(k), MAT.toon, Math.max(1, list.length));
      m.count = list.length; m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false;
      list.forEach((i, slot) => { _c.setScalar(spots[i].tone); m.setColorAt(slot, _c); });
      group.add(m);
      return m;
    });
    this.arms = new THREE.InstancedMesh(armGeo(), MAT.toon, spots.length * 2);
    this.arms.castShadow = false; this.arms.frustumCulled = false;
    spots.forEach((s, i) => { _c.setScalar(0.7 + s.tone * 0.3); this.arms.setColorAt(i * 2, _c); this.arms.setColorAt(i * 2 + 1, _c); });
    group.add(this.arms);
    for (let i = 0; i < spots.length; i++) this.pose(i);
    this.flush();
  },

  cheer(a = 0.5) { this.joy = Math.min(1, this.joy + a); this.anger *= 1 - Math.min(1, a); },
  boo(a = 0.5) { this.anger = Math.min(1, this.anger + a); this.joy *= 1 - Math.min(1, a) * 0.7; },
  gasp(a = 1) { this.awe = Math.min(1, this.awe + a); },
  wave() { if (this.waveAt < 0) this.waveAt = 0; },
  calm() { this.joy = this.anger = this.awe = 0; },
  // overall noise level, for the audio bed
  get noise() { return clamp01(this.j * 0.9 + this.a * 0.7 + this.w * 0.3); },

  flush() {
    for (const b of this.bodies) { b.instanceMatrix.needsUpdate = true; }
    this.arms.instanceMatrix.needsUpdate = true;
  },

  pose(i) {
    const s = this.spots[i], t = this.t, e = s.e;
    // how strongly this spectator joins in: the keen ones first
    const J = clamp01(this.j * (0.55 + e) - (1.25 - e) * 0.12), A = clamp01(this.a * (0.55 + e) - (1.25 - e) * 0.12), W = this.w;
    let lift = 0;
    if (this.waveAt >= 0) { const d = Math.abs(s.ang - (FAR_ANG - 1.6 + this.waveAt)); lift = d < 0.32 ? Math.cos((d / 0.32) * Math.PI / 2) : 0; }
    const beat = Math.sin(t * (6.5 + e * 3) + s.ph);
    const hop = 0.015 * Math.sin(t * 1.3 + s.ph) + J * e * 0.34 * Math.max(0, beat) + A * 0.07 * Math.max(0, Math.sin(t * 11 + s.ph)) + lift * 0.35;
    const lean = 0.03 + A * 0.34 - W * 0.22 + J * 0.06 * beat;
    const roll = Math.sin(t * 0.9 + s.ph) * 0.03 + A * Math.sin(t * 7.3 + s.ph) * 0.1 + J * Math.sin(t * 4.6 + s.ph) * 0.08;
    const yaw = s.yaw + Math.sin(t * 0.37 + s.ph * 3) * 0.16 * (1 - J - A > 0 ? 1 - J - A : 0);
    _m.compose(_p.set(s.x, s.y + hop, s.z), _q.setFromEuler(_e.set(lean, yaw, roll, 'YXZ')), _s.setScalar(s.s));
    this.bodies[s.kind3].setMatrixAt(s.slot, _m);

    // arms: raise (0 hanging .. PI overhead) and spread (outward angle; negative crosses in front)
    let rR = 0.12, rL = 0.12, sR = 0.1, sL = 0.1;
    const idle = Math.max(0, 1 - J - A - W - lift);
    let wr = idle * 0.12, wl = idle * 0.12, wsr = idle * 0.1, wsl = idle * 0.1;
    if (J > 0.01) {
      let ar, al, asr, asl;
      if (s.kind === 0) { // clapping high
        const c = 0.5 + 0.5 * Math.sin(t * 15 + s.ph);
        ar = al = 2.0 + 0.15 * beat; asr = asl = -0.12 + 0.42 * c;
      } else if (s.kind === 1) { // both arms overhead, waving
        ar = 2.85 + 0.2 * beat; al = 2.85 - 0.2 * beat; asr = 0.35 + 0.3 * Math.sin(t * 5 + s.ph); asl = 0.35 - 0.3 * Math.sin(t * 5 + s.ph);
      } else { // pumping a fist
        ar = 2.3 + 0.7 * Math.sin(t * 9.5 + s.ph); al = 0.5; asr = 0.2; asl = 0.25;
      }
      wr += J * ar; wl += J * al; wsr += J * asr; wsl += J * asl;
    }
    if (A > 0.01) {
      let ar, al, asr, asl;
      if (s.kind === 0) { // thumb down, jabbing
        ar = 1.25 + 0.3 * Math.sin(t * 8 + s.ph); al = 0.35; asr = 0.05; asl = 0.5;
      } else if (s.kind === 1) { // shaking both fists
        ar = 2.45 + 0.22 * Math.sin(t * 13 + s.ph); al = 2.45 + 0.22 * Math.sin(t * 13 + s.ph + 2); asr = 0.5; asl = 0.5;
      } else { // hands cupped round the mouth, bellowing
        ar = al = 2.25; asr = asl = -0.3 + 0.05 * Math.sin(t * 6 + s.ph);
      }
      wr += A * ar; wl += A * al; wsr += A * asr; wsl += A * asl;
    }
    if (W > 0.01) { wr += W * 2.5; wl += W * 2.5; wsr += W * -0.25; wsl += W * -0.25; } // hands to the head
    if (lift > 0.01) { wr += lift * 3.0; wl += lift * 3.0; wsr += lift * 0.3; wsl += lift * 0.3; }
    const tot = idle + J + A + W + lift;
    rR = wr / tot; rL = wl / tot; sR = wsr / tot; sL = wsl / tot;
    const sh = SHOULDER[s.kind3];
    for (let k = 0; k < 2; k++) {
      const sx = k ? 1 : -1, raise = k ? rL : rR, sp = k ? sL : sR;
      _d.set(sx * Math.sin(sp), -Math.cos(raise) * Math.cos(sp), Math.sin(raise) * Math.cos(sp));
      _am.compose(_p.set(sx * sh[0], sh[1], 0.03), _q.setFromUnitVectors(DOWN, _d), _one);
      _am.premultiply(_m);
      this.arms.setMatrixAt(i * 2 + k, _am);
    }
  },

  update(dt) {
    this.t += dt;
    this.joy = Math.max(0, this.joy - dt * 0.2);
    this.anger = Math.max(0, this.anger - dt * 0.17);
    this.awe = Math.max(0, this.awe - dt * 1.2);
    this.j = damp(this.j, this.joy, 4.5, dt);
    this.a = damp(this.a, this.anger, 4, dt);
    this.w = damp(this.w, this.awe, 10, dt);
    if (this.waveAt >= 0) { this.waveAt += dt * 1.9; if (this.waveAt > 3.3) this.waveAt = -1; }
    const n = this.spots.length;
    if (!n) return;
    const active = this.j + this.a + this.w > 0.03 || this.waveAt >= 0;
    const count = active ? n : Math.ceil(n / 4);
    for (let k = 0; k < count; k++) this.pose((this.cursor + k) % n);
    this.cursor = (this.cursor + count) % n;
    this.flush();
    // things get thrown: pale petals in triumph, dark refuse in disgust
    this.tossT -= dt;
    if (this.tossT <= 0 && FX.ready) {
      const rate = this.j > 0.45 ? this.j * 16 : this.a > 0.45 ? this.a * 9 : 0;
      if (rate > 0) {
        this.tossT = 1 / rate;
        const s = this.spots[Math.floor(Math.random() * n)], d = Math.hypot(s.x, s.z), sp = 4 + Math.random() * 6;
        const joyful = this.j >= this.a;
        FX.spawn(s.x, s.y + 1.5, s.z, (-s.x / d) * sp + (Math.random() - 0.5) * 2, 3 + Math.random() * 4, (-s.z / d) * sp + (Math.random() - 0.5) * 2,
          joyful ? 2.2 : 1.5, joyful ? 0.16 : 0.2, joyful ? 0.95 : 0.12, joyful ? 7 : 16, 0, undefined, undefined, joyful ? 'petal' : 'chip');
      } else this.tossT = 0.2;
    }
  },
};
void TAU;
