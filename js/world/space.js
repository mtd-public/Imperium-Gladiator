// Void backdrop: stars, haze and a ringed world, laid on a plane facing the
// isometric camera far behind the arena. It drifts with the camera for parallax.

import { THREE, Geo, MAT, gfx, glowSprite } from '../core/gfx.js';
import { makeRng, TAU } from '../core/util.js';

export function buildSpace() {
  const S = { group: new THREE.Group() };
  gfx.scene.add(S.group);
  const cam = gfx.camera;
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
  const at = (sr, su, depth, out = new THREE.Vector3()) =>
    out.set(0, 0, 0).addScaledVector(right, sr).addScaledVector(up, su).addScaledVector(fwd, depth);

  const rng = makeRng(99);
  // stars in three size classes
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  for (const [count, size, lo, hi] of [[1500, 1.0, 0.25, 0.7], [420, 1.5, 0.5, 1.0], [70, 2.3, 0.8, 1.0]]) {
    const pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
    const v = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      at(rng.range(-190, 190), rng.range(-150, 150), rng.range(240, 330), v);
      pos.set([v.x, v.y, v.z], i * 3);
      const c = Math.pow(rng.range(lo, hi), 2.2);
      col.set([c, c, c], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: size * dpr, sizeAttenuation: false, vertexColors: true, depthWrite: false }));
    pts.frustumCulled = false;
    S.group.add(pts);
  }
  // nebular haze
  for (let i = 0; i < 9; i++) {
    const s = glowSprite(rng.range(70, 150), rng.range(0.006, 0.018));
    at(rng.range(-170, 170), rng.range(-130, 130), 335, s.position);
    s.renderOrder = -5;
    S.group.add(s);
  }
  // a ringed world, lit by the same key light so it shows as a crescent
  const pg = new Geo(); pg.smoothN = true;
  pg.sph(34, 40, 28, { v: 0.24 });
  const planet = pg.mesh(MAT.toon, false);
  at(-78, -34, 300, planet.position);
  S.group.add(planet);
  const band = new THREE.Mesh(new THREE.RingGeometry(43, 62, 72, 1),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.09, side: THREE.DoubleSide, depthWrite: false }));
  band.position.copy(planet.position);
  band.rotation.set(-1.15, 0.5, 0.2);
  S.group.add(band);
  const band2 = new THREE.Mesh(new THREE.RingGeometry(65, 69, 72, 1), band.material.clone());
  band2.material.opacity = 0.05;
  band2.position.copy(planet.position); band2.rotation.copy(band.rotation);
  S.group.add(band2);
  // small moon
  const mg = new Geo(); mg.ico(6, 2, { v: 0.42 });
  const moon = mg.mesh(MAT.toon, false);
  at(95, 62, 290, moon.position);
  S.group.add(moon);
  // drifting wreckage silhouettes
  const dg = new Geo();
  for (let i = 0; i < 26; i++) {
    const v = at(rng.range(-150, 150), rng.range(-110, 110), rng.range(150, 220));
    if (Math.hypot(v.x, v.z) < 70 && v.y > -60) continue;
    dg.ico(rng.range(1.2, 4.5), 0, { p: [v.x, v.y, v.z], r: [rng() * 6, rng() * 6, rng() * 6], s: [1, rng.range(0.5, 1.2), rng.range(0.6, 1.4)], v: rng.range(0.12, 0.3) });
  }
  const debris = dg.mesh(MAT.toon, false);
  S.group.add(debris);

  S.update = (camX, camZ, t) => {
    // far layers barely move relative to the camera
    S.group.position.set(camX * 0.93, 0, camZ * 0.93);
    moon.rotation.y = t * 0.02;
  };
  void TAU;
  return S;
}
