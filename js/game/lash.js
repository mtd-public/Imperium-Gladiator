// The Beast Master's lash: a rope of eighteen joints, each a bone of its own that roams the world (as with the Devourer).
// Left alone it drags behind the hand and lies on the ground. A blow takes hold of it: straight out and back with a crack at the
// end ('crack'), round and round low over the ground ('sweep'), or out and fast to whoever it has caught ('hold').

import { THREE, gfx, disposeTree } from '../core/gfx.js';
import { clamp01, lerp, smooth, TAU } from '../core/util.js';
import { bakeModel, instance } from '../actors/rig.js';
import { Terrain } from '../world/terrain.js';

const N = 18, REST = 0.3, HAND = 0.36;
let MODEL = null;
function model() {
  if (MODEL) return MODEL;
  const table = Array.from({ length: N }, (_, i) => ['l' + i, null, 0, 0, i * REST]);
  MODEL = bakeModel(table, 0.022, (g, I) => {
    const pts = table.map((r) => [0, 0, r[4]]);
    g.sweep(pts, (t, i) => (0.058 * (1 - t) + 0.014) * (i % 2 ? 1.16 : 1), { sides: 6, v: (t, i) => (i % 2 ? 0.34 : 0.24), dye: 'leather', bones: (t, i) => I['l' + i] });
    g.on(I['l' + (N - 1)], [0, 0, (N - 1) * REST], () => { g.cone(0.05, 0.3, 5, { p: [0, 0, 0.12], r: [Math.PI / 2, 0, 0], v: 0.9, dye: 'bone', sm: false }); for (const s of [-1, 1]) g.sweep([[0, 0, 0], [s * 0.09, 0.02, 0.05], [s * 0.12, 0.03, 0.16]], (t) => 0.024 * (1 - t) + 0.004, { sides: 5, v: 0.5, dye: 'fuchsia' }); });
  }, { dye: 'leather', hide: 0.3 });
  return MODEL;
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _Z = new THREE.Vector3(0, 0, 1), _w = new THREE.Vector3();
export class Lash {
  constructor() {
    this.root = new THREE.Group(); gfx.scene.add(this.root);
    const { J, mesh } = instance(model(), this.root, 0); this.bones = Object.values(J); this.mesh = mesh;
    this.P = Array.from({ length: N }, () => new THREE.Vector3()); this.V = this.P.map(() => new THREE.Vector3()); this.mode = 'loose'; this.t = 0; this.fresh = true;
  }
  // straight at a point; k: how long it stays out
  crack(x, y, z, stay = 0.1) { this.mode = 'crack'; this.t = 0; this.to = { x, y, z }; this.stay = stay; this.side = -(this.side || 1); }
  sweep(cx, cz, y, from, dir, r, dur) { this.mode = 'sweep'; this.t = 0; this.S = { cx, cz, y, from, dir, r, dur }; }
  // fast to somebody, until let go
  hold(who) { this.mode = 'hold'; this.t = 0; this.who = who; }
  loose() { if (this.mode === 'loose') return; this.mode = 'loose'; for (let i = 0; i < N; i++) this.V[i].multiplyScalar(0.3); }
  get tip() { return this.P[N - 1]; }
  // held: the mesh in the hand (its +Z is where the lash comes out)
  update(dt, held, floor) {
    if (dt <= 0) return;
    const P = this.P, V = this.V; held.updateWorldMatrix(true, false); _a.set(0, 0, HAND).applyMatrix4(held.matrixWorld);
    if (this.fresh) { this.fresh = false; for (let i = 0; i < N; i++) P[i].set(_a.x + i * 0.05, Math.max(floor + 0.06, _a.y - i * REST), _a.z + i * 0.05); }
    this.t += dt; const was = this.mode;
    if (was === 'loose') {
      const h = Math.min(dt, 1 / 40), drag = Math.exp(-3.2 * h);
      for (let i = 1; i < N; i++) { V[i].multiplyScalar(drag); V[i].y -= 20 * h; _w.copy(P[i]); P[i].addScaledVector(V[i], h); V[i].copy(_w); }      // V holds where it was, until the links have been drawn tight
      P[0].copy(_a);
      for (let q = 0; q < 5; q++) for (let i = 1; i < N; i++) {
        _b.subVectors(P[i], P[i - 1]); const l = _b.length() || 1e-4; if (l > REST) { const k = (l - REST) / l; if (i > 1) { P[i - 1].addScaledVector(_b, k * 0.35); P[i].addScaledVector(_b, -k * 0.65); } else P[i].addScaledVector(_b, -k); }
        const g = (Terrain.deep ? floor : Math.max(floor, Terrain.heightAt(P[i].x, P[i].z))) + 0.05; if (P[i].y < g) P[i].y = g;
      }
      for (let i = 1; i < N; i++) { _w.copy(V[i]); V[i].subVectors(P[i], _w).divideScalar(h); if (V[i].lengthSq() > 900) V[i].setLength(30); if (P[i].y <= floor + 0.06) { V[i].x *= 0.6; V[i].z *= 0.6; } }
    } else {
      const old = _b, S = this.S; P[0].copy(_a);
      let ext = 1, wave = 0;
      if (was === 'crack') { const out = 0.09; ext = this.t < out ? (this.t / out) ** 0.7 : 1; wave = this.t < out ? 1 - this.t / out : -0.35 * Math.sin((this.t - out) * 40) * Math.exp(-(this.t - out) * 14); if (this.t > out + this.stay) { this.loose(); } }
      if (was === 'hold') { this.to = { x: this.who.x, y: (this.who.y || 0) + 1.1, z: this.who.z }; wave = Math.max(0, 0.3 - this.t) * 0.6; }
      for (let i = 1; i < N; i++) {
        const u = i / (N - 1); old.copy(P[i]);
        if (was === 'sweep') {
          const k = clamp01(this.t / S.dur), a = S.from + S.dir * (TAU * 1.06 * smooth(k) - u * 0.75 * Math.sin(Math.PI * k)), r = S.r * u * smooth(clamp01(k * 6));
          P[i].set(lerp(_a.x, S.cx + Math.cos(a) * r, smooth(clamp01(u * 3))), lerp(_a.y, S.y + 0.32 + 0.1 * Math.sin(u * 9 + this.t * 30), smooth(clamp01(u * 3.4))), lerp(_a.z, S.cz + Math.sin(a) * r, smooth(clamp01(u * 3))));
        } else {
          const T = this.to, dx = T.x - _a.x, dz = T.z - _a.z, l = Math.hypot(dx, dz) || 1, w = Math.sin(u * Math.PI * 2.2) * Math.sin(u * Math.PI) * wave * 1.5 * this.side, sag = was === 'hold' ? 0 : Math.sin(u * Math.PI) * 0.18;
          P[i].set(_a.x + dx * u * ext - (dz / l) * w, lerp(_a.y, T.y, u * ext) - sag, _a.z + dz * u * ext + (dx / l) * w);
        }
        V[i].subVectors(P[i], old).divideScalar(Math.max(dt, 1e-3)); if (V[i].lengthSq() > 400) V[i].setLength(20);
      }
      if (was === 'sweep' && this.t > S.dur) this.loose();
    }
    for (let i = 0; i < N; i++) {
      const b = this.bones[i], a = P[Math.max(0, i - 1)], c = P[Math.min(N - 1, i + 1)]; b.position.copy(P[i]); _w.subVectors(c, a);
      if (_w.lengthSq() > 1e-6) b.quaternion.setFromUnitVectors(_Z, _w.normalize());
    }
  }
  show(on) { this.mesh.visible = on; }
  dispose() { gfx.scene.remove(this.root); disposeTree(this.root); }
}
