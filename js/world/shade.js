// A soft patch of dark on the ground under everyone in the pit. It seats them on the floor where the sun's own shadow is
// lost among those of the spires, and it shows whoever is in the air where they will come down.
// In the 64-bit picture it is all the shadow there is, so there it is darker, and whatever stands or lies about has one too.

import { THREE, gfx, MAT, overlay, toned, everywhere } from '../core/gfx.js';
import { G } from '../state.js';
import { clamp01 } from '../core/util.js';
import { Terrain } from './terrain.js';
import { Props } from './props.js';

const MAX = 160, _m = new THREE.Matrix4();
let mesh = null, n = 0, people = null;

// long, wide: how far it reaches along and across the way they face
function put(x, y, z, facing, long, wide) {
  const gy = Terrain.heightAt(x, z);
  if (n >= MAX || gy < -3 || gy > y + 0.6) return;                 // over the void there is no ground to fall on
  const k = 1 - 0.35 * clamp01((y - gy) / 3), c = Math.cos(facing), s = Math.sin(facing);      // smaller, the higher they are
  long *= k * (gfx.low ? 1.22 : 1); wide *= k * (gfx.low ? 1.22 : 1);
  _m.set(c * long, 0, -s * wide, x, 0, 1, 0, gy + 0.05, s * long, 0, c * wide, z, 0, 0, 0, 1);
  mesh.setMatrixAt(n++, _m);
}

function under(e) {
  const S = e.def.shade;
  if (S === 0) return;
  const k = e.size * (1 - clamp01(e.depth || 0)) * (e.alive ? 1 : clamp01(1.6 - e.deadT));     // none for what swims under the sand, or has sunk into it
  if (k > 0.1) put(e.x, e.y, e.z, e.facing, (S ? S[0] : e.r * 1.35) * k, (S ? S[1] : e.r * 1.35) * k);
}

export const Shade = {
  with(all) { if (gfx.low) people = all; return this; },          // the people of the hall, who are in none of those lists
  init() {
    const mat = overlay(new THREE.MeshBasicMaterial({ map: MAT.shadeTex, opacity: 0.6 }));
    mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), mat, MAX);
    toned(mesh, 0x140a38, 0x000000);
    mesh.renderOrder = 1.05; mesh.frustumCulled = false; mesh.count = 0;
    gfx.scene.add(everywhere(mesh)); const dark = (low) => { mat.opacity = low ? 0.92 : 0.6; }; gfx.onLow.push(dark); dark(gfx.low);
  },
  update() {
    const p = G.player;
    n = 0;
    if (p.root.visible && !p.mount) put(p.x, p.y, p.z, p.facing, p.alive ? 0.72 : 1.1, p.alive ? 0.72 : 0.7);
    if (p.mount) under(p.mount);                 // a ridden beast has left the list of foes
    for (const e of G.enemies) under(e);
    for (const e of G.dying) under(e);           // and one that died under its rider is in the list of the dying
    if (gfx.low) {
      const near = (o) => Math.abs(o.x - p.x) + Math.abs(o.z - p.z) < 60;
      for (const o of G.pickups) if (o.grp.visible && near(o)) put(o.x, o.grp.position.y, o.z, 0, 0.5, 0.5);
      for (const o of Props.list) if (near(o)) put(o.x, o.y, o.z, 0, o.r * (o.alive ? 1.5 : 1.2), o.r * (o.alive ? 1.5 : 1.2));
      if (!Terrain.hall) for (const o of G.arena.pyres) if (G.arena.pyresOn) put(o.x, 0, o.z, 0, 1.75, 1.75);
    }
    if (people) for (const v of people) if (v.root.visible) put(v.x, v.y, v.z, v.facing, 0.74, 0.74);
    people = null;
    mesh.count = n; mesh.instanceMatrix.needsUpdate = true;
  },
};
