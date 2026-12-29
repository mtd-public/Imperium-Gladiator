// A stone to be held (the round "Hold the Ground"): a round black slab that stands a hand's breadth out of the floor, with
// the soles of two feet let into it, a pillar of light on it, and a plumb of gold that hangs above and points down at it.
// Whoever stands there draws a bright arc along its rim. Once that has closed the slab rises and its light goes out: it is held.
//
// In the 64-bit picture the arc is a crown. Its teeth of gold grow out of the rim one after the other, from the front round both
// sides, each taller than the last, and meet behind whoever stands there: a meter that can be read from across the pit.

import { THREE, Geo, MAT, overlay, gfx, hue, glowSprite, disposeTree } from '../core/gfx.js';
import { Lights } from '../core/sprites.js';
import { ACCENT } from '../config.js';
import { TAU, clamp01, damp } from '../core/util.js';

export const STONE_R = 2.7, STONE_H = 0.3;            // low enough to be walked up (STEP_UP in terrain.js)
const HALF = Math.PI / 2, TALL = 8, ARC = 96, HANG = 3.5, TEETH = 22, SIDE = TEETH / 2, OUT = 2.24;
const flat = (g) => { g.rotateX(-HALF); return g; };
const kept = {}, once = (k, make) => (kept[k] ||= make());

const slab = () => once('slab', () => {
  const g = new Geo({ dye: 'spire' });
  g.cyl(STONE_R - 0.05, STONE_R + 0.03, 1.7, 44, { p: [0, -0.86, 0], v: [0.05, 0.24] });
  g.torus(STONE_R - 0.1, 0.09, 6, 48, { p: [0, -0.02, 0], r: [HALF, 0, 0], v: 0.6, dye: 'brass' });
  g.cyl(1.74, 1.8, 0.06, 36, { p: [0, 0.0, 0], v: [0.2, 0.36], dye: 'iron' });
  g.torus(1.74, 0.05, 5, 40, { p: [0, 0.03, 0], r: [HALF, 0, 0], v: 0.56, dye: 'brass' });
  // a broad gilt rim, and the dark sockets in which the teeth wait
  g.coarse((q) => {
    q.torus(STONE_R - 0.06, 0.17, 6, 48, { p: [0, 0.02, 0], r: [HALF, 0, 0], v: [0.7, 0.94], dye: 'gilt', gloss: 0.7 });
    for (let i = 0; i < TEETH; i++) { const [x, z, a] = seat(i); q.box(0.48, 0.05, 0.46, { p: [x, 0.03, z], r: [0, a, 0], v: 0.06, dye: 'iron' }); }
  });
  return g.build();
});
// where tooth i stands: they are counted from the front, one to the left, one to the right (the eye looks along x + z)
const seat = (i) => { const side = i % 2 ? 1 : -1, a = Math.PI / 4 + (side * (Math.floor(i / 2) + 0.5) * Math.PI) / SIDE; return [Math.sin(a) * OUT, Math.cos(a) * OUT, a]; };
const tallness = (i) => 0.34 + 1.0 * Math.pow((Math.floor(i / 2) + 0.5) / SIDE, 1.35);
const tooth = (own) => once('tooth' + own, () => {
  const g = new Geo({ dye: 'gilt' }), c = own ? [ACCENT.gold.core, ACCENT.gold.hot] : [0xd6d6de, 0xffffff];
  g.box(0.46, 0.84, 0.44, { p: [0, 0.42, 0], v: [0.52, 0.92], gloss: 0.8 });
  g.box(0.5, 0.1, 0.48, { p: [0, 0.8, 0], v: 0.98, gloss: 0.9 });
  g.cone(0.34, 0.24, 4, { p: [0, 0.96, 0], r: [0, Math.PI / 4, 0], c });
  return g.build();
});
// it hangs with its long point down
const plumb = (own) => once('plumb' + own, () => {
  const g = new Geo({ dye: 'brass', ink: 0.035 }), c = own ? [ACCENT.gold.core, ACCENT.gold.hot] : [0xd6d6de, 0xffffff];
  g.cone(0.36, 1.15, 4, { p: [0, -0.575, 0], r: [Math.PI, 0, 0], c: [c[1], c[0]] }); g.cone(0.36, 0.5, 4, { p: [0, 0.25, 0], c });
  g.torus(0.31, 0.07, 5, 16, { p: [0, 0, 0], r: [HALF, 0, 0], v: 0.6 });
  return g.build();
});
const soles = () => once('soles', () => {
  const foot = (s) => { const a = new THREE.Shape(), b = new THREE.Shape(); a.absellipse(s * 0.36, 0.24, 0.21, 0.4, 0, TAU, false, -s * 0.12); b.absellipse(s * 0.31, -0.45, 0.155, 0.2, 0, TAU, false, 0); return [a, b]; };
  return flat(new THREE.ShapeGeometry([...foot(-1), ...foot(1)], 14));
});
// it begins at the top of the picture and runs the way of a clock; under a crown there are two, which leave the front together
const ring = () => flat(new THREE.RingGeometry(1.92, 2.48, ARC, 1, Math.PI * 0.75, -TAU));
const half = (s) => flat(new THREE.RingGeometry(1.9, 2.6, ARC / 2, 1, -Math.PI / 4, s * Math.PI));
// A curtain of light: thickest at its foot, in folds that close on themselves
const veil = () => once('veil', () => {
  const W = 256, H = 64, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d'), I = c.createImageData(W, H);
  for (let i = 0; i < W; i++) {
    const u = (i / W) * TAU, fold = 0.6 + 0.2 * Math.sin(u * 5 + 1) + 0.13 * Math.sin(u * 11 + 2.4) + 0.12 * Math.sin(u * 23 + 0.7);
    for (let j = 0; j < H; j++) { const k = (j * W + i) * 4; I.data[k] = I.data[k + 1] = I.data[k + 2] = 255; I.data[k + 3] = 255 * clamp01(fold * Math.pow(j / (H - 1), 1.9)); }
  }
  c.putImageData(I, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.wrapS = THREE.RepeatWrapping; return t;
});

export function holdStone(x, z) {
  const root = new THREE.Group(), own = gfx.colour.value, A = ACCENT.gold, mats = [];
  const put = (geo, mat, y, order, shared = true) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.renderOrder = order; m.userData.sharedGeo = shared; root.add(m); return m; };
  const light = (geo, y, op, hex, shared) => { const m = MAT.tele(op, hue(hex)); mats.push([m, hex]); return put(geo, m, y, 2, shared); };
  const body = put(slab(), MAT.toon, 0, 0); body.castShadow = body.receiveShadow = true;
  const rail = light(once('rail', ring), 0.012, 0.2, A.mid), arc = light(ring(), 0.02, 1, A.hot, false), feet = light(soles(), 0.045, 0.9, A.core); feet.rotation.y = Math.PI / 4; feet.scale.setScalar(1.25);
  // only the far side of it is drawn: it stands behind whoever is on the stone, and never between them and the eye
  const curtain = overlay(new THREE.MeshBasicMaterial({ map: veil(), color: hue(A.core), opacity: 0, side: THREE.BackSide }), true); mats.push([curtain, A.core]);
  const beam = put(once('beam', () => new THREE.CylinderGeometry(STONE_R - 0.16, STONE_R - 0.16, TALL, 48, 1, true)), curtain, TALL / 2 + 0.02, 5);
  const halves = [half(1), half(-1)].map((g) => light(g, 0.05, 1, A.core, false)); for (const m of halves) m.material.side = THREE.DoubleSide;
  const crown = new THREE.InstancedMesh(tooth(own), MAT.toon, TEETH), up = new Float32Array(TEETH), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), W = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  crown.userData.sharedGeo = true; crown.frustumCulled = false; root.add(crown);
  const bob = put(plumb(own), MAT.toon, HANG, 0), halo = glowSprite(3.4, 0.5, hue(A.core)); mats.push([halo.material, A.core]); halo.position.y = HANG - 0.3; root.add(halo);
  root.position.set(x, 0, z); gfx.scene.add(root); root.visible = false;
  let done = 0, lit = 0, lamp = null, seen = own;
  const kindle = () => { if (lamp) lamp.dead = true; lamp = Lights.add(x, 1.8, z, { r: 6.5, power: 1.15, color: hue(A.core) }); };
  return {
    x, z, k: 0, held: false,
    show() { root.visible = true; kindle(); },
    // k: how far it is won (0..1). on: somebody stands there now. y: how high the slab has risen. near: whoever is about, for a
    // tooth ducks out of their way
    tick(dt, t, on, y, near = []) {
      if (seen !== gfx.colour.value) { seen = gfx.colour.value; for (const [m, hex] of mats) m.color.set(hue(hex)); bob.geometry = plumb(seen); crown.geometry = tooth(seen); if (lamp) kindle(); }
      done = damp(done, this.held ? 1 : 0, 5, dt); lit = damp(lit, on || this.held ? 1 : 0, 8, dt); const beat = 0.5 + 0.5 * Math.sin(t * 4.2), left = 1 - done;
      const low = gfx.low, k = this.held ? 1 : this.k, some = k > 0.004;
      root.position.y = y; arc.visible = some && !low; arc.geometry.setDrawRange(0, 6 * Math.round(ARC * k));
      for (const m of halves) { m.visible = some && low; m.geometry.setDrawRange(0, 6 * Math.round((ARC / 2) * k)); }
      rail.visible = !low; rail.material.opacity = 0.16 + 0.12 * beat * left; feet.material.opacity = low ? (0.86 + 0.14 * beat) * (1 - 0.75 * lit) : 0.62 + 0.38 * Math.max(lit, beat);
      // the 64-bit picture blooms by itself, and there the crown is what counts: whoever stands under the light sees less of it
      const soft = low ? 0.7 - 0.45 * lit : 1, far = low ? left * (1 - lit) : left;
      curtain.opacity = (0.62 + 0.12 * beat + 0.16 * lit) * left * soft; beam.rotation.y = t * 0.35; beam.visible = left > 0.02;
      bob.visible = halo.visible = far > 0.02; bob.position.y = HANG + 0.22 * Math.sin(t * 2.6) + 5 * done; bob.rotation.y = t * 1.7; bob.scale.setScalar(Math.max(0.001, far)); halo.position.y = bob.position.y - 0.3; halo.material.opacity = 0.5 * far * soft * soft;
      crown.visible = low && some; if (crown.visible) this.grow(dt, t, k, near);
      if (lamp) { lamp.y = y + 1.8; lamp.power = low ? 0.8 - 0.4 * lit * left : 1.15 + 0.25 * lit * left; }
    },
    grow(dt, t, k, near) {
      for (let i = 0; i < TEETH; i++) {
        const [sx, sz, a] = seat(i), n = Math.floor(i / 2), h = tallness(i); let want = clamp01(k * SIDE - n);
        for (const b of near) want = Math.min(want, clamp01((Math.hypot(b.x - x - sx, b.z - z - sz) - 0.35 - (b.radius || 0.4)) * 2.4 + 0.12));
        up[i] = damp(up[i], want, want > up[i] ? 16 : 9, dt);
        const g = up[i] + 0.16 * Math.sin(Math.PI * clamp01(up[i])) * (want > 0.98 ? 1 : 0);                                // it shoots out a little too far, and settles
        V.set(sx, (g - 1) * h - 0.02, sz); W.set(1, h, 1); Q.setFromAxisAngle(Y, a); M.compose(V, Q, W); crown.setMatrixAt(i, M);
      }
      crown.instanceMatrix.needsUpdate = true;
    },
    close() { crown.dispose(); if (lamp) lamp.dead = true; for (const [m] of mats) m.dispose(); disposeTree(root); },
  };
}
