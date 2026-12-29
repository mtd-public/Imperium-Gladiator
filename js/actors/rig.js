// Skinned-character plumbing shared by every creature: a bone tree built from a
// table, one skinned mesh bound to it, and the springs that let cloth, plumes,
// tails and antennae trail behind the body that carries them.
//
// Bones are authored in MODEL space in the bind pose, with no rotation: a bone's
// frame in the bind pose is the model frame moved to the bone's origin. That keeps
// modelling simple (see Geo.on) and makes the inverse bind matrices plain translations.

import { THREE, MAT, Geo, Twins } from '../core/gfx.js';

const IDENTITY = new THREE.Matrix4();

// table: [[name, parentName | null, x, y, z], ...] (parents before children)
// Returns { bones, by: {name: bone}, idx: {name: index}, roots, inverses }.
export function makeBones(table, inverses = null) {
  const bones = [], by = {}, idx = {}, roots = [], inv = inverses || [];
  for (const [name, parent, x, y, z] of table) {
    const b = new THREE.Bone();
    b.name = name;
    b.userData.bind = [x, y, z];
    const pp = parent ? by[parent] : null;
    if (pp) { const q = pp.userData.bind; b.position.set(x - q[0], y - q[1], z - q[2]); pp.add(b); }
    else { b.position.set(x, y, z); roots.push(b); }
    b.userData.rest = [b.position.x, b.position.y, b.position.z];
    idx[name] = bones.length; by[name] = b; bones.push(b);
    if (!inverses) inv.push(new THREE.Matrix4().makeTranslation(-x, -y, -z));
  }
  return { bones, by, idx, roots, inverses: inv };
}
// name -> index, for the modelling code (no bones are created)
export function boneIndex(table) { const idx = {}; table.forEach((r, i) => { idx[r[0]] = i; }); return idx; }
export function bonePos(table) { const pos = {}; for (const r of table) pos[r[0]] = [r[2], r[3], r[4]]; return pos; }

// One skinned mesh for a whole creature. The geometry is shared between every
// instance of the creature; each instance owns its bones (and their texture).
// `reach`: every pose stays within this of a point a little above the root, so it need not be drawn while that is out of
// sight. 0: its bones roam the world on their own (the Devourer), always draw it.
const bare = (r, o, c, s, geo) => { const n = geo.userData.bare, R = geo.drawRange; if (n && !Twins.low && R.start < n) R.count = Math.min(R.count, n - R.start); }, inked = (r, o, c, s, geo) => { if (geo.userData.twins) Twins.range(geo); };
export function skinMesh(geo, rig, mat = MAT.toon, reach = 5) {
  const mesh = new THREE.SkinnedMesh(geo, mat);
  mesh.castShadow = true; mesh.userData.sharedGeo = true; mesh.onBeforeShadow = bare; mesh.onAfterShadow = inked;             // (the line round a figure would only throw the same shadow once more)
  mesh.frustumCulled = reach > 0;
  if (reach) mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.4, 0), reach);
  mesh.bind(new THREE.Skeleton(rig.bones, rig.inverses), IDENTITY);
  return mesh;
}

// Whoever is hidden by something big (the Devourer reared up, a slab of floor, a brood mother) shows through it as a flat
// figure in one colour, a mesh of dots. What counts as hiding is only what stands `veilNear` metres or more in front of them.
export const veilNear = { value: 1.7 };          // (more than one of their own limbs can be before another)
export const veiled = new THREE.MeshBasicMaterial({ color: 0xffffff, depthWrite: false, depthFunc: THREE.GreaterDepth });
veiled.onBeforeCompile = (s) => {
  s.uniforms.uNear = veilNear;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uNear;').replace('#include <project_vertex>', `#include <project_vertex>
  vec4 near = projectionMatrix * vec4(mvPosition.xy, mvPosition.z + uNear, 1.0); gl_Position.z = near.z / near.w * gl_Position.w;`);
  s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
  if (mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) > 0.5) discard; gl_FragColor.a = 0.78;`);          // 0.78: neither inked nor lit, see core/pixels.js
};
export function silhouette(mesh) {
  const m = new THREE.SkinnedMesh(mesh.geometry, veiled);
  m.userData.sharedGeo = true; m.boundingSphere = mesh.boundingSphere; m.renderOrder = 0.5; m.visible = false;
  m.bind(mesh.skeleton, mesh.bindMatrix); mesh.parent.add(m);
  return m;
}

// In the 64-bit picture everybody is drawn broader still: fists like hammers, boots like anvils, and arms to go with them.
const BRAWN = { hand: [1.44, 1.3, 1.44], fore: [1.32, 1, 1.32], arm: [1.22, 1.03, 1.22], foot: [1.3, 1.14, 1.26], shin: [1.24, 1, 1.24], thigh: [1.12, 1, 1.12], head: [1.1, 1.1, 1.1], chest: [1.07, 1, 1.1] };
export function brawn(g, table, k = 1) {
  const at = []; table.forEach(([name, , x, y, z], i) => { const b = BRAWN[name.replace(/[LR]$/, '')]; if (b) at[i] = [x, y, z, ...b.map((q) => 1 + (q - 1) * k)]; });
  return g.mould(at);
}

// A creature is modelled once: a bone table and one inked geometry bound to it.
// fn(g, I, B): the Geo to fill, bone indices by name, bone origins by name.
// finish: { gloss, hide }, see Geo
export function bakeModel(table, ink, fn, finish = {}) {
  const g = new Geo({ ink, smooth: true, skin: true, ...finish });
  fn(g, boneIndex(table), bonePos(table));
  return { geo: g.build(), table, inverses: null };
}
// A new instance of a baked model under `parent`: { J: bones by name, mesh }. The bones are posed
// like any other Object3D, so animation code reads as a puppet of joints.
export function instance(M, parent, reach) {
  const R = makeBones(M.table, M.inverses);
  M.inverses = R.inverses;
  for (const b of R.roots) parent.add(b);
  const mesh = skinMesh(M.geo, R, MAT.toon, reach);
  parent.add(mesh);
  return { J: R.by, mesh };
}

// ---------------------------------------------------------------- hanging things
// A chain of bones that hangs and trails: a cape, a plume, a loincloth, a tail.
// Each link is a damped spring that tries to point along "down" as its parent sees
// it, where down is gravity pulled back by the wind of the body's own motion.
//
//   const d = new Dangle([bone, bone, ...], { stiff: 70, damp: 10, drag: 0.09, lag: 0.1, minX, maxX, minZ, maxZ, restX, up });
//   d.update(dt, vx, vy, vz)      // world velocity of whatever carries it
const _q = new THREE.Quaternion(), _g = new THREE.Vector3();
export class Dangle {
  constructor(bones, o = {}) {
    this.bones = bones;
    this.stiff = o.stiff ?? 70; this.damp = o.damp ?? 10; this.drag = o.drag ?? 0.09; this.lag = o.lag ?? 0.1;
    this.grav = o.grav ?? 1;
    this.minX = o.minX ?? -1.3; this.maxX = o.maxX ?? 1.3; this.minZ = o.minZ ?? -0.9; this.maxZ = o.maxZ ?? 0.9;
    this.restX = o.restX ?? 0;                   // the pitch it holds in still air (cloth cut on the bias, a cocked plume)
    this.up = !!o.up;                            // stands up against gravity (a plume, an antenna): it only feels the wind
    this.s = bones.map(() => ({ x: 0, z: 0, vx: 0, vz: 0 }));
  }
  // (vx, vy, vz): world velocity of the carrier. extraX: an added pitch target (a knee lifting a skirt).
  update(dt, vx = 0, vy = 0, vz = 0, extraX = 0) {
    if (dt <= 0) return;
    const b0 = this.bones[0], par = b0.parent;
    // effective "down" in world space: gravity, bent back by the wind of our own movement
    _g.set(-vx * this.drag, (this.up ? 1 : -1) * this.grav - vy * this.drag * 0.6, -vz * this.drag);
    if (par) { par.getWorldQuaternion(_q).invert(); _g.applyQuaternion(_q); }
    // angles that swing the link's own axis (-Y hanging, +Y standing) onto that direction
    let tx, tz;
    if (this.up) { tx = Math.atan2(_g.z, _g.y); tz = Math.atan2(-_g.x, _g.y); }
    else { tx = Math.atan2(-_g.z, -_g.y); tz = Math.atan2(_g.x, -_g.y); }
    tx = wrap(tx); tz = wrap(tz);
    const h = Math.min(dt, 1 / 30);
    let wx = 0, wz = 0;                           // how fast everything above this link is swinging
    for (let i = 0; i < this.bones.length; i++) {
      const s = this.s[i], k = this.stiff * (1 - 0.12 * i);
      // the first link takes the whole swing; each one below it is left behind by the swing above
      const wantX = i === 0 ? clamp(tx + this.restX + extraX, this.minX, this.maxX) : clamp(-wx * this.lag, -1.1, 1.1);
      const wantZ = i === 0 ? clamp(tz, this.minZ, this.maxZ) : clamp(-wz * this.lag, -1.1, 1.1);
      s.vx += ((wantX - s.x) * k - s.vx * this.damp) * h; s.x += s.vx * h;
      s.vz += ((wantZ - s.z) * k - s.vz * this.damp) * h; s.z += s.vz * h;
      if (i === 0) {
        if (s.x < this.minX) { s.x = this.minX; s.vx = Math.max(0, s.vx); } else if (s.x > this.maxX) { s.x = this.maxX; s.vx = Math.min(0, s.vx); }
        if (s.z < this.minZ) { s.z = this.minZ; s.vz = Math.max(0, s.vz); } else if (s.z > this.maxZ) { s.z = this.maxZ; s.vz = Math.min(0, s.vz); }
      }
      this.bones[i].rotation.set(s.x, 0, s.z);
      wx += s.vx; wz += s.vz;
    }
  }
  // settle at once (after a teleport or a pose snap)
  reset() { for (const s of this.s) { s.x = s.z = s.vx = s.vz = 0; } for (const b of this.bones) b.rotation.set(0, 0, 0); }
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => (a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a);
