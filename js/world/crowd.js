// The crowd: a few hundred instanced spectators with arms. They murmur, break
// into uproarious applause, jeer when bored or cheated of blood, and gasp.
//
//   Crowd.cheer(0..1)  Crowd.boo(0..1)  Crowd.gasp()  Crowd.wave()
//
// joy / anger / awe decay on their own; whoever runs the round feeds them.
//
// Only the part of the crowd that is in the picture is posed and drawn: each frame its members are
// packed to the front of the instance buffers.

import { THREE, Geo, MAT, gfx, cam, spread, dyeId } from '../core/gfx.js';
import { TAU, clamp01, damp, smooth } from '../core/util.js';
import { FAR_ANG } from '../config.js';
import { FX } from '../core/fx.js';

const DOWN = new THREE.Vector3(0, -1, 0);
const _m = new THREE.Matrix4(), _am = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _d = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1), _c = new THREE.Color();

// What they wear (dyes of palette.js), the commonest first.
const CLOTH = ['rust', 'rust', 'rag', 'rag', 'indigo', 'verdigris', 'verdigris', 'slate', 'husk', 'tyrian'];
// Three silhouettes: a pilgrim under a wide flat hat, a courtier in a tall ribbed collar, and a dweller of the deep desert,
// wrapped to the eyes, with a hose from the nose.
const SHOULDER = [[0.2, 0.86], [0.15, 0.95], [0.27, 0.7]];
function bodyGeo(kind) {
  const g = new Geo({ dye: 'each' });
  if (kind === 0) {
    g.cyl(0.13, 0.31, 0.95, 7, { p: [0, 0.475, 0], v: [0.14, 0.34] });
    g.sph(0.17, 6, 5, { p: [0, 1.06, 0.02], v: 0.6, dye: 'skin' });
    g.box(0.24, 0.045, 0.05, { p: [0, 1.08, 0.165], v: 0, dye: 'ink' });
    g.cyl(0.25, 0.29, 0.05, 9, { p: [0, 1.2, -0.02], v: 0.27 });
    g.cyl(0.13, 0.17, 0.2, 8, { p: [0, 1.31, -0.02], v: 0.2 });
  } else if (kind === 1) {
    g.cyl(0.11, 0.24, 1.06, 6, { p: [0, 0.53, 0], v: [0.12, 0.32] });
    g.box(0.07, 0.9, 0.04, { p: [0, 0.55, 0.17], r: [-0.12, 0, 0], v: 0.5, dye: 'brass' });
    g.cyl(0.28, 0.12, 0.42, 9, { p: [0, 1.18, -0.06], v: [0.1, 0.34] });           // the collar, wider than the head
    g.sph(0.17, 7, 6, { p: [0, 1.32, 0.03], s: [0.9, 1.15, 0.95], v: 0.68, dye: 'pallor' });
    for (const s of [-1, 1]) g.box(0.06, 0.03, 0.03, { p: [s * 0.065, 1.34, 0.185], v: 0, dye: 'ink' });
    g.cyl(0.1, 0.15, 0.2, 7, { p: [0, 1.53, 0], v: 0.36, dye: 'brass' });
  } else {
    g.cyl(0.2, 0.37, 0.8, 7, { p: [0, 0.4, 0], v: [0.12, 0.3] });
    g.sph(0.21, 7, 5, { p: [0, 0.99, 0], v: 0.38 });
    g.box(0.24, 0.075, 0.06, { p: [0, 1.02, 0.18], v: 0.5, dye: 'skin' });
    for (const s of [-1, 1]) g.box(0.05, 0.04, 0.03, { p: [s * 0.06, 1.02, 0.215], v: 1.0, dye: 'iris' });          // blue in blue
    g.seg([0.02, 0.96, 0.23], [0.16, 0.72, 0.2], 0.03, 0.03, 4, { v: 0.12, dye: 'spire' });
    g.cyl(0.29, 0.24, 0.12, 7, { p: [0, 0.79, 0], v: 0.24 });
  }
  return g.build();
}
function armGeo() {
  const g = new Geo({ dye: 'each' });
  g.cyl(0.06, 0.045, 0.46, 5, { p: [0, -0.23, 0], v: [0.3, 0.2] });
  g.sph(0.075, 5, 4, { p: [0, -0.5, 0], v: 0.66, dye: 'pallor' });
  return g.build();
}

// a dye for each member of a crowd
function wear(m) { m.geometry.setAttribute('dyeOf', new THREE.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count), 1)); }

const _film = new THREE.Matrix4();
export const Crowd = {
  filmed: null,
  joy: 0, anger: 0, awe: 0,          // targets, set by cheer()/boo()/gasp()
  lit: 0,                            // how much brighter or darker than usual the stands are
  j: 0, a: 0, w: 0,                  // smoothed values that drive the animation
  t: 0, waveAt: -1, frame: 0, spots: [], bodies: [], arms: null, tossT: 0,
  M: null, tint: null, seen: null, was: null,      // everyone's matrices (body, right arm, left arm), tones, and who was in the picture last time

  init(arena) {
    const spots = this.spots = arena.crowdSpots;
    const group = arena.group;
    const byKind = [[], [], []];
    spots.forEach((s, i) => { s.kind3 = s.style % 3; byKind[s.kind3].push(i); });
    // a paint of their own, for the light on them goes with their mood: up when they are glad, down when they are not
    const folk = this.folk = MAT.toon.clone(); folk.onBeforeCompile = MAT.toon.onBeforeCompile;
    this.bodies = byKind.map((list, k) => {
      const m = new THREE.InstancedMesh(bodyGeo(k), folk, Math.max(1, list.length));
      m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false; m.setColorAt(0, _c); wear(m);
      group.add(m);
      return m;
    });
    this.arms = new THREE.InstancedMesh(armGeo(), folk, spots.length * 2);
    this.arms.castShadow = false; this.arms.frustumCulled = false; this.arms.setColorAt(0, _c); wear(this.arms);
    group.add(this.arms);
    this.M = new Float32Array(spots.length * 48);
    this.tint = spots.map((s, i) => [_c.setScalar(s.tone).r, _c.setScalar(0.7 + s.tone * 0.3).r, dyeId(CLOTH[(i * 7 + ((s.ph * 9) | 0)) % CLOTH.length])]);
    this.seen = new Uint8Array(spots.length); this.was = new Uint8Array(spots.length);
    for (let i = 0; i < spots.length; i++) this.pose(i);
    this.place(false);
  },

  cheer(a = 0.5) { if (this.away) return; this.joy = Math.min(1, this.joy + a); this.anger *= 1 - Math.min(1, a); },
  boo(a = 0.5) { if (this.away) return; this.anger = Math.min(1, this.anger + a); this.joy *= 1 - Math.min(1, a) * 0.7; },
  gasp(a = 1) { if (this.away) return; this.awe = Math.min(1, this.awe + a); },
  wave() { if (this.away) return; if (this.waveAt < 0) this.waveAt = 0; },
  calm() { this.joy = this.anger = this.awe = 0; },
  away: false,                  // far below them, in the Gyre, nobody claps
  // overall noise level, for the audio bed
  get noise() { return clamp01(this.j * 0.9 + this.a * 0.7 + this.w * 0.3); },

  // Find who is in the picture, pose them (a quarter of them a frame will do for a crowd that is only murmuring), and pack
  // them for drawing.
  place(all) {
    const S = this.spots, seen = this.seen, was = this.was, c = gfx.camera;
    c.updateMatrixWorld();
    const v = c.matrixWorldInverse.elements, w = cam.viewW / 2 + 1, h = cam.viewH / 2 + 2.4, n = [0, 0, 0], low = gfx.low;
    let moved = false, a = 0;
    const F = this.filmed, m = F && _film.multiplyMatrices(F.projectionMatrix, F.matrixWorldInverse).elements;       // and whoever the drones have in theirs
    this.frame = (this.frame + 1) & 3;
    for (let i = 0; i < S.length; i++) {
      const s = S[i], x = v[0] * s.x + v[4] * s.y + v[8] * s.z + v[12], y = v[1] * s.x + v[5] * s.y + v[9] * s.z + v[13], q = low ? spread(v[2] * s.x + v[6] * s.y + v[10] * s.z + v[14]) : 1;
      let now = x > -w * q && x < w * q && y > -h * q && y < h * q ? 1 : 0;
      if (!now && F) { const q = m[3] * s.x + m[7] * s.y + m[11] * s.z + m[15]; now = q > 0 && Math.abs(m[0] * s.x + m[4] * s.y + m[8] * s.z + m[12]) < q * 1.08 && Math.abs(m[1] * s.x + m[5] * s.y + m[9] * s.z + m[13]) < q * 1.2 ? 1 : 0; }
      was[i] = seen[i]; seen[i] = now;
      if (now !== was[i]) moved = true;
      if (!now) continue;
      if (all || !was[i] || (i & 3) === this.frame) this.pose(i);
      const k = i * 48;
      this.bodies[s.kind3].instanceMatrix.array.set(this.M.subarray(k, k + 16), 16 * n[s.kind3]++);
      this.arms.instanceMatrix.array.set(this.M.subarray(k + 16, k + 48), 32 * a++);
    }
    if (moved) {                                             // the same people sit in new places in the buffers
      const t = [0, 0, 0]; let b = 0;
      for (let i = 0; i < S.length; i++) if (seen[i]) {
        const q = S[i].kind3, col = this.bodies[q].instanceColor.array, arm = this.arms.instanceColor.array, [x, y, dye] = this.tint[i];
        this.bodies[q].geometry.attributes.dyeOf.array[t[q]] = dye; this.arms.geometry.attributes.dyeOf.array.fill(dye, b * 2, b * 2 + 2);
        col.fill(x, t[q] * 3, t[q] * 3 + 3); t[q]++; arm.fill(y, b * 6, b * 6 + 6); b++;
      }
    }
    const draw = (m, count) => {
      m.count = count; m.visible = count > 0;
      if (!count) return;
      for (const [att, size] of [[m.instanceMatrix, 16], [m.instanceColor, 3], [m.geometry.attributes.dyeOf, 1]]) {
        if (att !== m.instanceMatrix && !moved) continue;
        att.clearUpdateRanges(); att.addUpdateRange(0, count * size); att.needsUpdate = true;
      }
    };
    this.bodies.forEach((m, q) => draw(m, n[q]));
    draw(this.arms, a * 2);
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
    _m.toArray(this.M, i * 48);

    // arms: raise (0 hanging .. PI overhead) and spread (outward angle; negative crosses in front). Always both of them, and
    // either well above the head, down on the rail or wide apart: never stretched out forward and up, not even on the way there
    let rR = 0.12, rL = 0.12, sR = 0.1, sL = 0.1;
    const up = (v) => smooth(clamp01((v - 0.1) * 6)), aJ = up(J), aA = up(A) * (1 - aJ), aW = up(W) * (1 - aJ) * (1 - aA);
    const idle = Math.max(0, 1 - aJ - aA - aW - lift);
    let wr = idle * 0.12, wl = idle * 0.12, wsr = idle * 0.1, wsl = idle * 0.1;
    if (aJ > 0.01) {
      let ar, al, asr, asl;
      if (s.kind === 0) { // clapping over the head
        const c = 0.5 + 0.5 * Math.sin(t * 15 + s.ph);
        ar = al = 2.78 + 0.08 * beat; asr = asl = -0.1 + 0.55 * c;
      } else if (s.kind === 1) { // both arms overhead, waving
        ar = 2.9 + 0.15 * beat; al = 2.9 - 0.15 * beat; asr = 0.45 + 0.3 * Math.sin(t * 5 + s.ph); asl = 0.45 - 0.3 * Math.sin(t * 5 + s.ph);
      } else { // pumping both fists, one after the other
        const f = Math.sin(t * 9.5 + s.ph);
        ar = 2.95 + 0.2 * f; al = 2.95 - 0.2 * f; asr = 0.62 - 0.22 * f; asl = 0.62 + 0.22 * f;
      }
      wr += aJ * ar; wl += aJ * al; wsr += aJ * asr; wsl += aJ * asl;
    }
    if (aA > 0.01) {
      let ar, al, asr, asl;
      if (s.kind === 0) { // drumming on the rail
        ar = 0.95 + 0.3 * Math.sin(t * 8 + s.ph); al = 0.95 - 0.3 * Math.sin(t * 8 + s.ph); asr = asl = 0.12;
      } else if (s.kind === 1) { // shaking both fists over the head
        ar = 2.85 + 0.16 * Math.sin(t * 13 + s.ph); al = 2.85 + 0.16 * Math.sin(t * 13 + s.ph + 2); asr = asl = 0.5;
      } else { // arms thrown wide: what was that?
        const f = 0.12 * Math.sin(t * 6 + s.ph);
        ar = al = 1.0 + f; asr = asl = 1.12 + f;
      }
      wr += aA * ar; wl += aA * al; wsr += aA * asr; wsl += aA * asl;
    }
    if (aW > 0.01) { wr += aW * 2.85; wl += aW * 2.85; wsr += aW * -0.22; wsl += aW * -0.22; } // hands to the head
    if (lift > 0.01) { wr += lift * 3.0; wl += lift * 3.0; wsr += lift * 0.3; wsl += lift * 0.3; }
    const tot = idle + aJ + aA + aW + lift;
    rR = wr / tot; rL = wl / tot; sR = wsr / tot; sL = wsl / tot;
    const sh = SHOULDER[s.kind3];
    for (let k = 0; k < 2; k++) {
      const sx = k ? 1 : -1, raise = k ? rL : rR, sp = k ? sL : sR;
      _d.set(sx * Math.sin(sp), -Math.cos(raise) * Math.cos(sp), Math.sin(raise) * Math.cos(sp));
      _am.compose(_p.set(sx * sh[0], sh[1], 0.03), _q.setFromUnitVectors(DOWN, _d), _one);
      _am.premultiply(_m);
      _am.toArray(this.M, i * 48 + 16 + k * 16);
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
    this.lit = damp(this.lit, 0.45 * this.j - 0.4 * this.a, 1.4, dt);      // the light over the stands follows their mood, but takes its time
    const k = 1 + this.lit, warm = gfx.colour.value ? 0.27 * Math.max(0, this.lit) : 0;
    this.folk.color.setRGB(k * (1 + warm), k, k * (1 - warm));
    this.place(this.j + this.a + this.w > 0.03 || this.waveAt >= 0);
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
