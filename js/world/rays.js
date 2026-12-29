// Light that goes from one place to another: a band that is always turned to the viewer, bright in its middle, and can be led about.
// The Projection Room and the Crown live by it.

import { THREE, gfx, overlay } from '../core/gfx.js';

const N = 8, M = 6, _f = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
let idx = null;
export class Ray {
  constructor(color, o = {}) {
    if (!idx) { idx = []; for (let j = 0; j < N; j++) for (let i = 0; i < M; i++) { const z = j * (M + 1) + i; idx.push(z, z + 1, z + M + 1, z + 1, z + M + 2, z + M + 1); } }
    const g = this.geo = new THREE.BufferGeometry(), n = (N + 1) * (M + 1);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setIndex(idx);
    this.c = new THREE.Color(color); this.mesh = new THREE.Mesh(g, overlay(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, depthTest: o.depth ?? true }), true));
    this.mesh.renderOrder = o.order ?? 4; this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  // a, b: [x, y, z]. w0, w1: how wide at either end. k0, k1: how strong there
  set(a, b, w0, w1, k0, k1 = k0) {
    _f.set(0, 0, -1).applyQuaternion(gfx.camera.quaternion); _a.fromArray(a); _b.fromArray(b); _s.copy(_b).sub(_a).cross(_f); if (_s.lengthSq() < 1e-8) _s.set(1, 0, 0); _s.normalize();
    const P = this.geo.attributes.position, C = this.geo.attributes.color; let q = 0;
    for (let j = 0; j <= N; j++) { const v = j / N, w = (w0 + (w1 - w0) * v) / 2, k = k0 + (k1 - k0) * v; for (let i = 0; i <= M; i++, q++) { const e = (i / M) * 2 - 1, f = k * Math.pow(1 - Math.abs(e), 0.7); _p.copy(_a).lerp(_b, v).addScaledVector(_s, e * w); P.setXYZ(q, _p.x, _p.y, _p.z); C.setXYZ(q, this.c.r * f, this.c.g * f, this.c.b * f); } }
    P.needsUpdate = C.needsUpdate = true; this.mesh.visible = k0 > 0.004 || k1 > 0.004; return this;
  }
  hide() { this.mesh.visible = false; }
  dispose() { if (this.mesh.parent) this.mesh.parent.remove(this.mesh); this.geo.dispose(); this.mesh.material.dispose(); }
}
// Does something at (x, z) stand in the way of a light that goes from (ax, az) to (bx, bz)? How far along it that is, from 0 to 1; or null
export function inWay(ax, az, bx, bz, x, z, r) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, t = ((x - ax) * dx + (z - az) * dz) / l2; if (t < 0.02 || t > 0.985) return null;
  return Math.hypot(ax + dx * t - x, az + dz * t - z) < r ? t : null;
}
