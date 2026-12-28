// The aiming line. The road ahead of a shot is rehearsed with the rules the shot itself will follow
// (traceShot and traceGrenade in items.js), aim assist included, so the line shows where it will go
// and not merely where the gladiator faces.
//   guns     a thin beam in the colour of the shot, ending on whatever it would hit
//   throws   white dashes along the arc, and a mark where the spear comes down
//   bombs    the same dashes, and the reach of the blast ringed in fire
// It is asked for afresh every frame: AimLine.show(...) from the gladiator, or it fades.

import { THREE, gfx, MAT, hue, glowSprite, everywhere } from '../core/gfx.js';
import { ACCENT } from '../config.js';
import { damp, clamp01, lerp } from '../core/util.js';
import { Terrain } from '../world/terrain.js';

const QUADS = 80, DASH = 0.5, GAP = 0.36, MARCH = 3.4;
const FIRST = 0.55;                    // leave a little air between the hand and the line

const flat = (g) => { g.rotateX(-Math.PI / 2); return g; };
// four short arcs round the feet of the one it would hit
const LOCK = (() => {
  const pos = [];
  for (let q = 0; q < 4; q++) {
    const g = new THREE.RingGeometry(0.9, 1.06, 7, 1, (q * Math.PI) / 2 - 0.36, 0.72).toNonIndexed();
    pos.push(...g.attributes.position.array);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return flat(g);
})();
const RIM = flat(new THREE.RingGeometry(0.955, 1, 56));
// the reach of a blast: burning at the rim, clear at the heart
const EMBER = (() => {
  const g = flat(new THREE.RingGeometry(0.3, 1, 56, 3)), P = g.attributes.position, c = new Float32Array(P.count * 4);
  for (let i = 0; i < P.count; i++) { const r = Math.hypot(P.getX(i), P.getZ(i)); c.set([1, 1, 1, Math.pow(clamp01((r - 0.3) / 0.7), 2.4)], i * 4); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 4));
  return g;
})();

const pos = new Float32Array(QUADS * 12), col = new Float32Array(QUADS * 16);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _w = new THREE.Vector3(), _view = new THREE.Vector3(), _c = new THREE.Color();
let ribbon, geo, dot, lock, rim, disc, pip, n = 0;

function decal(geometry, order) {
  const m = new THREE.Mesh(geometry, MAT.tele(0));
  m.renderOrder = order; m.visible = false; m.userData.sharedGeo = true;
  gfx.scene.add(everywhere(m));
  return m;
}

// a strip from a to b that always shows the camera its full width
function quad(ax, ay, az, bx, by, bz, w0, w1, hex, a0, a1) {
  if (n >= QUADS) return;
  _a.set(ax, ay, az); _b.set(bx, by, bz);
  _w.copy(_b).sub(_a).cross(_view);
  const l = _w.length();
  if (l < 1e-6) return;
  _w.multiplyScalar(0.5 / l);
  const i = n * 12, j = n * 16;
  pos[i] = ax + _w.x * w0; pos[i + 1] = ay + _w.y * w0; pos[i + 2] = az + _w.z * w0;
  pos[i + 3] = ax - _w.x * w0; pos[i + 4] = ay - _w.y * w0; pos[i + 5] = az - _w.z * w0;
  pos[i + 6] = bx + _w.x * w1; pos[i + 7] = by + _w.y * w1; pos[i + 8] = bz + _w.z * w1;
  pos[i + 9] = bx - _w.x * w1; pos[i + 10] = by - _w.y * w1; pos[i + 11] = bz - _w.z * w1;
  _c.set(hex);
  for (let v = 0; v < 4; v++) { col[j + v * 4] = _c.r; col[j + v * 4 + 1] = _c.g; col[j + v * 4 + 2] = _c.b; col[j + v * 4 + 3] = v < 2 ? a0 : a1; }
  n++;
}

// dashes walking along a path of [x,y,z, ...]
function dashes(P, time, hex, k, w) {
  const m = P.length / 3, len = [0];
  for (let i = 1; i < m; i++) len.push(len[i - 1] + Math.hypot(P[i * 3] - P[i * 3 - 3], P[i * 3 + 1] - P[i * 3 - 2], P[i * 3 + 2] - P[i * 3 - 1]));
  const total = len[m - 1];
  let seg = 1;
  const at = (s, out) => {
    while (seg < m - 1 && len[seg] < s) seg++;
    const f = clamp01((s - len[seg - 1]) / Math.max(1e-6, len[seg] - len[seg - 1])), i = seg * 3;
    out[0] = lerp(P[i - 3], P[i], f); out[1] = lerp(P[i - 2], P[i + 1], f); out[2] = lerp(P[i - 1], P[i + 2], f);
  };
  const p = [0, 0, 0], q = [0, 0, 0];
  for (let s = FIRST - (DASH + GAP) + ((time * MARCH) % (DASH + GAP)); s < total; s += DASH + GAP) {
    const s0 = Math.max(FIRST, s), s1 = Math.min(total, s + DASH);
    if (s1 - s0 < 0.04) continue;
    at(s0, p); at(s1, q);
    const a = k * (0.55 + 0.45 * (s1 / total));
    quad(p[0], p[1], p[2], q[0], q[1], q[2], w, w, hex, a, a);
  }
}

export const AimLine = {
  want: null, last: null, k: 0, t: 0,

  init() {
    geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
    const idx = [];
    for (let i = 0; i < QUADS; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
    geo.setIndex(idx);
    ribbon = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    ribbon.frustumCulled = false; ribbon.visible = false; ribbon.renderOrder = 6;
    gfx.scene.add(everywhere(ribbon));
    gfx.camera.getWorldDirection(_view);
    dot = glowSprite(0.8, 0, 0xffffff, false); dot.visible = false; dot.renderOrder = 7;
    gfx.scene.add(everywhere(dot));
    disc = decal(EMBER, 2); disc.material.vertexColors = true; rim = decal(RIM, 3); lock = decal(LOCK, 3); pip = decal(RIM, 3);
  },

  // o: { kind: 'gun' | 'throw' | 'bomb', path (from traceShot / traceGrenade), hue, hot, strong }
  show(o) { this.want = o; },
  clear() { this.want = this.last = null; this.k = 0; if (ribbon) this.draw(); },

  update(dt) {
    const w = this.want;
    this.want = null; this.t += dt;
    if (w) { this.k = damp(this.last && this.last.kind === w.kind ? this.k : 0, w.strong ? 1 : 0.36, 20, dt); this.last = w; }
    else if (this.last) { this.k = damp(this.k, 0, 26, dt); if (this.k < 0.02) { this.k = 0; this.last = null; } }
    this.draw();
  },

  draw() {
    const o = this.last, k = this.k;
    ribbon.visible = !!o; dot.visible = lock.visible = rim.visible = disc.visible = pip.visible = false;
    if (!o) return;
    n = 0;
    const T = o.path, P = T.pts, e = P.length - 3, foe = T.foe && T.foe.alive ? T.foe : null;
    if (o.kind === 'gun') {
      // the shot flies flat and straight: one beam, stopped at the near side of what it meets
      const x0 = P[0], y0 = P[1], z0 = P[2], dx = P[e] - x0, dz = P[e + 2] - z0, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L;
      const len = foe ? Math.max(FIRST + 0.1, (foe.x - x0) * ux + (foe.z - z0) * uz - foe.r * 0.55) : L;
      const at = (s) => [x0 + ux * s, y0, z0 + uz * s], a = at(FIRST), b = at(len);
      quad(...a, ...b, 0.2, 0.2, o.hue, 0.2 * k, 0.1 * k);
      quad(...a, ...b, 0.055, 0.055, o.strong ? o.hot : o.hue, 0.95 * k, 0.6 * k);
      // quarter marks across the beam give the eye a sense of distance
      for (let s = 4; s < len - 0.6; s += 4) { const p = at(s - 0.09), q = at(s + 0.09); quad(...p, ...q, 0.2, 0.2, o.hue, 0.7 * k, 0.7 * k); }
      dot.visible = true; dot.position.set(b[0], b[1], b[2]); dot.material.color.set(o.hue); dot.material.opacity = Math.min(1, 1.3 * k); dot.scale.setScalar(foe ? 0.85 : 0.6);
    } else {
      dashes(P, this.t, hue(0xfff0d2), k, 0.095);
      if (T.end !== 'lost' && T.end !== 'far') {
        const x = foe ? foe.x : P[e], z = foe ? foe.z : P[e + 2], y = Math.max(-0.2, Terrain.heightAt(x, z)) + 0.07;
        if (o.kind === 'bomb') {
          const pulse = 0.88 + Math.sin(this.t * 9) * 0.12;
          rim.visible = disc.visible = true;
          rim.position.set(x, y, z); rim.scale.set(T.r, 1, T.r); rim.material.color.set(o.hue); rim.material.opacity = 0.95 * k * pulse;
          disc.position.set(x, y - 0.01, z); disc.scale.set(T.r, 1, T.r); disc.material.color.set(ACCENT.fire.mid); disc.material.opacity = 0.5 * k * pulse;
        }
        if (!foe && T.end !== 'wall') {
          pip.visible = true; pip.position.set(x, y + 0.01, z); pip.scale.set(0.42, 1, 0.42);
          pip.material.color.set(o.kind === 'bomb' ? o.hot : hue(0xfff0d2)); pip.material.opacity = 0.9 * k;
        }
      }
    }
    if (foe) {
      const r = foe.r + 0.45;
      lock.visible = true; lock.position.set(foe.x, Math.max(-0.2, Terrain.heightAt(foe.x, foe.z)) + 0.08, foe.z);
      lock.scale.set(r, 1, r); lock.rotation.y = this.t * 1.6;
      lock.material.color.set(o.hue); lock.material.opacity = Math.min(1, 1.15 * k);
    }
    geo.setDrawRange(0, n * 6);
    geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
  },
};
