// A soft patch of dark on the ground under everyone in the pit. It seats them on the floor where the sun's own shadow is
// lost among those of the spires, and it shows whoever is in the air where they will come down.

import { THREE, gfx, MAT, overlay } from '../core/gfx.js';
import { G } from '../state.js';
import { clamp01 } from '../core/util.js';
import { Terrain } from './terrain.js';

const MAX = 48, _m = new THREE.Matrix4();
let mesh = null, n = 0;

// long, wide: how far it reaches along and across the way they face
function put(x, y, z, facing, long, wide) {
  const gy = Terrain.heightAt(x, z);
  if (n >= MAX || gy < -3 || gy > y + 0.6) return;                 // over the void there is no ground to fall on
  const k = 1 - 0.35 * clamp01((y - gy) / 3), c = Math.cos(facing), s = Math.sin(facing);      // smaller, the higher they are
  long *= k; wide *= k;
  _m.set(c * long, 0, -s * wide, x, 0, 1, 0, gy + 0.05, s * long, 0, c * wide, z, 0, 0, 0, 1);
  mesh.setMatrixAt(n++, _m);
}

export const Shade = {
  init() {
    const mat = overlay(new THREE.MeshBasicMaterial({ map: MAT.shadeTex, color: 0x0a0418, opacity: 0.6 }));
    mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), mat, MAX);
    mesh.renderOrder = 1.05; mesh.frustumCulled = false; mesh.count = 0;
    gfx.scene.add(mesh);
  },
  update() {
    const p = G.player;
    n = 0;
    if (p.root.visible && !p.mount) put(p.x, p.y, p.z, p.facing, p.alive ? 0.72 : 1.1, p.alive ? 0.72 : 0.7);
    for (const e of G.enemies) {
      const S = e.def.shade;
      if (S === 0) continue;
      const k = e.size * (1 - clamp01(e.depth || 0)) * (e.alive ? 1 : clamp01(1.6 - e.deadT));     // none for what swims under the sand, or has sunk into it
      if (k > 0.1) put(e.x, e.y, e.z, e.facing, (S ? S[0] : e.r * 1.35) * k, (S ? S[1] : e.r * 1.35) * k);
    }
    mesh.count = n; mesh.instanceMatrix.needsUpdate = true;
  },
};
