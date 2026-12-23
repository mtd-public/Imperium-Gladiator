// Void backdrop: stars, haze and a ringed world, laid on a plane facing the
// isometric camera far behind the arena. It drifts with the camera for parallax.

import { THREE, Geo, MAT, gfx, glowSprite, faded, toned, tint } from '../core/gfx.js';
import { Pixels } from '../core/pixels.js';
import { makeRng, TAU } from '../core/util.js';

const STARS = [0xf4ecd8, 0xf4ecd8, 0xffe2b0, 0xc8d8ff, 0xe8c8e8, 0xbfe8e0];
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
  const dpr = Math.min(window.devicePixelRatio || 1, 2), stars = [];
  for (const [count, size, lo, hi, px] of [[1500, 1.0, 0.25, 0.7, 1], [420, 1.5, 0.5, 1.0, 1], [70, 2.3, 0.8, 1.0, 2]]) {        // px: how many pixels of the pixel picture
    const pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
    const v = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      at(rng.range(-190, 190), rng.range(-150, 150), rng.range(240, 330), v);
      pos.set([v.x, v.y, v.z], i * 3);
      const c = Math.pow(rng.range(lo, hi), 2.2);
      const h = tint(STARS[(rng() * STARS.length) | 0]), y = 0.2126 * h.r + 0.7152 * h.g + 0.0722 * h.b;      // old silver, straw, rose and ice, all of one brightness
      col.set([c * h.r / y, c * h.g / y, c * h.b / y], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const pts = new THREE.Points(geo, faded(new THREE.PointsMaterial({ size: size * dpr, sizeAttenuation: false, vertexColors: true, depthWrite: false })));
    pts.frustumCulled = false;
    S.group.add(pts); stars.push([pts.material, size * dpr, px]);
  }
  // nebular haze, in the colour of the mood
  const haze = [];
  for (let i = 0; i < 9; i++) {
    const s = glowSprite(rng.range(70, 150), rng.range(0.006, 0.018));
    at(rng.range(-170, 170), rng.range(-130, 130), 335, s.position);
    s.material.opacity *= 2.2; haze.push(s.material.color);
    s.renderOrder = -5;
    S.group.add(s);
  }
  const drift = () => { const H = gfx.haze, m = Math.max(H.r, H.g, H.b, 0.001); for (const c of haze) if (gfx.colour.value) c.copy(H).multiplyScalar(1 / m); else c.setScalar(1); };
  gfx.onMood.push(drift); drift();
  // a ringed world, lit by the same key light so it shows as a crescent
  const pg = new Geo({ dye: 'planet' }); pg.smoothN = true;
  pg.sph(34, 40, 28, { v: 0.24 });
  const planet = pg.mesh(MAT.toon, false);
  at(-78, -34, 300, planet.position);
  S.group.add(planet);
  const band = new THREE.Mesh(new THREE.RingGeometry(43, 62, 72, 1),
    MAT.tele(0.05));
  toned(band, 0xc0a0d8);
  band.position.copy(planet.position);
  band.rotation.set(-1.15, 0.5, 0.2);
  S.group.add(band);
  const band2 = new THREE.Mesh(new THREE.RingGeometry(65, 69, 72, 1), MAT.tele(0.035));
  toned(band2, 0xb098e0);
  band2.position.copy(planet.position); band2.rotation.copy(band.rotation);
  S.group.add(band2);
  // small moon
  const mg = new Geo({ dye: 'bone' }); mg.ico(6, 2, { v: 0.42 });
  const moon = mg.mesh(MAT.toon, false);
  at(95, 62, 290, moon.position);
  S.group.add(moon);
  // drifting rock, black against the haze
  const dg = new Geo({ dye: 'spire' });
  for (let i = 0; i < 26; i++) {
    const v = at(rng.range(-150, 150), rng.range(-110, 110), rng.range(150, 220));
    const r = rng.range(1.2, 4.5), turn = [rng() * 6, rng() * 6, rng() * 6], s = [1, rng.range(0.5, 1.2), rng.range(0.6, 1.4)], g = rng.range(0.04, 0.12), a = v.dot(right), b = v.dot(up);
    if ((Math.hypot(v.x, v.z) < 70 && v.y > -60) || (Math.abs(a) < 46 && b > 12)) continue;                       // none in front of the arena, or of the moon behind the Eye
    const from = dg.count;
    dg.ico(r, 1, { p: [v.x, v.y, v.z], r: turn, s, v: g });
    dg.warp((x, y, z, i, o) => { const k = 1 + 0.22 * Math.sin(x * 1.9 + z) * Math.cos(y * 2.3 - z * 1.3); o[0] = v.x + (x - v.x) * k; o[1] = v.y + (y - v.y) * k; o[2] = v.z + (z - v.z) * k; }, from);
  }
  const debris = dg.mesh(MAT.toon, false);
  S.group.add(debris);

  S.update = (camX, camZ, t) => {
    for (const [m, soft, px] of stars) m.size = Pixels.on ? px : soft;
    // far layers barely move relative to the camera
    S.group.position.set(camX * 0.93, 0, camZ * 0.93);
    moon.rotation.y = t * 0.02;
  };
  void TAU;
  return S;
}
