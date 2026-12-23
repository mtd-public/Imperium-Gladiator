// Weapon and item models. Every held weapon is built with its grip at the
// origin and its business end along +Z, so the hand joint can aim it.

import { THREE, Geo, MAT } from '../core/gfx.js';
import { ACCENT } from '../config.js';

const cache = new Map();
function build(key, fn) {
  let g = cache.get(key);
  if (!g) { const geo = new Geo(); fn(geo); g = geo.build(); cache.set(key, g); }
  const m = new THREE.Mesh(g, MAT.toon);
  m.castShadow = true; m.userData.sharedGeo = true;
  return m;
}
const X90 = [Math.PI / 2, 0, 0];

const BUILDERS = {
  sword(g) {
    g.box(0.085, 0.025, 0.98, { p: [0, 0, 0.6], v: 0.95 });
    g.box(0.03, 0.03, 0.8, { p: [0, 0, 0.55], v: 0.6 });
    g.cone(0.045, 0.16, 4, { p: [0, 0, 1.16], r: X90, s: [1, 1, 0.3], v: 0.95 });
    g.box(0.36, 0.055, 0.07, { p: [0, 0, 0.1], v: 0.55 });
    g.cyl(0.03, 0.03, 0.22, 6, { p: [0, 0, -0.02], r: X90, v: 0.2 });
    g.sph(0.05, 6, 4, { p: [0, 0, -0.15], v: 0.6 });
  },
  dagger(g) {
    g.box(0.07, 0.022, 0.42, { p: [0, 0, 0.3], v: 0.95 });
    g.cone(0.04, 0.14, 4, { p: [0, 0, 0.58], r: X90, s: [1, 1, 0.3], v: 0.95 });
    g.box(0.2, 0.05, 0.05, { p: [0, 0, 0.08], v: 0.5 });
    g.cyl(0.028, 0.028, 0.18, 6, { p: [0, 0, -0.02], r: X90, v: 0.2 });
  },
  axe(g) {
    g.cyl(0.032, 0.036, 1.15, 6, { p: [0, 0, 0.42], r: X90, v: 0.3 });
    g.box(0.05, 0.44, 0.3, { p: [0, 0.17, 0.88], v: 0.92 });
    g.box(0.03, 0.56, 0.1, { p: [0, 0.2, 1.0], v: 0.98 });
    g.cone(0.07, 0.24, 4, { p: [0, -0.14, 0.88], r: [Math.PI, 0, 0], v: 0.7 });
    g.cyl(0.05, 0.05, 0.12, 6, { p: [0, 0, 0.88], r: X90, v: 0.5 });
  },
  spear(g) {
    g.cyl(0.026, 0.026, 2.1, 6, { p: [0, 0, 0.3], r: X90, v: 0.32 });
    g.cone(0.07, 0.42, 4, { p: [0, 0, 1.55], r: X90, s: [1, 1, 0.45], v: 0.97 });
    g.box(0.16, 0.03, 0.05, { p: [0, 0, 1.3], v: 0.6 });
    g.cone(0.04, 0.14, 4, { p: [0, 0, -0.82], r: [-Math.PI / 2, 0, 0], v: 0.5 });
  },
  // the charge rail and emitter rings glow in the colour the pistol fires: cyan in the gladiator's
  // hand (and on the sand, waiting to be taken), magenta in a Gunner's
  laser(g, acc = ACCENT.las) {
    g.box(0.08, 0.14, 0.46, { p: [0, 0.03, 0.22], v: 0.3 });
    g.cyl(0.028, 0.028, 0.34, 6, { p: [0, 0.05, 0.58], r: X90, v: 0.6 });
    g.box(0.03, 0.03, 0.4, { p: [0, 0.11, 0.26], c: acc.core });
    g.torus(0.05, 0.014, 4, 8, { p: [0, 0.05, 0.62], c: acc.hot });
    g.torus(0.05, 0.014, 4, 8, { p: [0, 0.05, 0.52], c: acc.core });
    g.box(0.06, 0.16, 0.08, { p: [0, -0.08, 0.02], r: [0.3, 0, 0], v: 0.2 });
  },
  laserFoe(g) { BUILDERS.laser(g, ACCENT.foe); },
  boltgun(g) {
    for (const s of [-1, 1]) g.box(0.012, 0.05, 0.2, { p: [s * 0.068, 0.04, 0.3], c: ACCENT.bolt.core });   // tracer-amber breech windows
    g.box(0.13, 0.19, 0.56, { p: [0, 0.03, 0.24], v: 0.24 });
    g.cyl(0.055, 0.055, 0.3, 6, { p: [0, 0.06, 0.62], r: X90, v: 0.5 });
    g.cyl(0.075, 0.075, 0.08, 6, { p: [0, 0.06, 0.78], r: X90, v: 0.7 });
    g.cyl(0.11, 0.11, 0.12, 8, { p: [0, -0.1, 0.28], r: [0, 0, Math.PI / 2], v: 0.4 });
    g.box(0.07, 0.18, 0.09, { p: [0, -0.09, 0.02], r: [0.3, 0, 0], v: 0.16 });
    g.box(0.14, 0.03, 0.2, { p: [0, 0.14, 0.2], v: 0.6 });
  },
  maul(g) { // champion's two-handed hammer
    g.cyl(0.05, 0.055, 1.9, 6, { p: [0, 0, 0.7], r: X90, v: 0.2 });
    g.box(0.5, 0.5, 0.74, { p: [0, 0, 1.62], v: [0.08, 0.2] });
    g.box(0.56, 0.56, 0.12, { p: [0, 0, 1.3], v: 0.6 });
    g.box(0.56, 0.56, 0.12, { p: [0, 0, 1.94], v: 0.6 });
    for (const s of [-1, 1]) g.cone(0.14, 0.4, 4, { p: [s * 0.42, 0, 1.62], r: [0, 0, -s * Math.PI / 2], v: 0.85 });
    g.cone(0.14, 0.4, 4, { p: [0, 0.42, 1.62], v: 0.85 });
    g.cone(0.09, 0.3, 4, { p: [0, 0, -0.38], r: [-Math.PI / 2, 0, 0], v: 0.6 });
  },
  shield(g) { // worn on the forearm, face along +X
    g.cyl(0.42, 0.42, 0.05, 10, { r: [0, 0, Math.PI / 2], v: 0.22 });
    g.cyl(0.44, 0.44, 0.03, 10, { p: [0.02, 0, 0], r: [0, 0, Math.PI / 2], v: 0.5 });
    g.cyl(0.38, 0.38, 0.035, 10, { p: [0.03, 0, 0], r: [0, 0, Math.PI / 2], v: 0.16 });
    g.sph(0.11, 6, 4, { p: [0.05, 0, 0], v: 0.8 });
  },
  frag(g) {
    g.ico(0.16, 0, { v: 0.2 });
    g.cyl(0.05, 0.05, 0.1, 6, { p: [0, 0.17, 0], v: 0.6 });
    g.torus(0.165, 0.02, 4, 10, { r: X90, c: ACCENT.fire.core });
  },
  flame(g) {
    g.cyl(0.11, 0.13, 0.26, 6, { v: 0.3 });
    g.cyl(0.05, 0.08, 0.1, 6, { p: [0, 0.18, 0], v: 0.5 });
    g.cone(0.06, 0.16, 5, { p: [0, 0.3, 0], c: [ACCENT.fire.hot, ACCENT.fire.mid] });   // the lit wick
    g.box(0.24, 0.07, 0.02, { p: [0, 0, 0.12], c: ACCENT.fire.mid });
  },
  sticky(g) {
    g.ico(0.15, 0, { v: 0.14 });
    for (const d of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      g.seg([d[0] * 0.1, d[1] * 0.1, d[2] * 0.1], [d[0] * 0.27, d[1] * 0.27, d[2] * 0.27], 0.035, 0.0, 4, { v: 0.7 });
    }
    g.sph(0.06, 5, 4, { p: [0.09, 0.09, 0.09], c: ACCENT.fire.deep });   // red arming lamp
  },
  clip(g) {
    g.box(0.16, 0.3, 0.1, { v: 0.28 });
    g.box(0.17, 0.05, 0.11, { p: [0, 0.07, 0], v: 2.0 });
    g.box(0.17, 0.05, 0.11, { p: [0, -0.05, 0], v: 2.0 });
  },
  vial(g) {
    g.octa(0.2, { s: [1, 1.5, 1], v: 2.1 });
    g.torus(0.2, 0.03, 4, 10, { r: X90, v: 0.4 });
  },
  credit(g) {
    g.cyl(0.16, 0.16, 0.04, 10, { r: X90, v: 0.9 });
    g.cyl(0.1, 0.1, 0.05, 6, { r: X90, v: 1.6 });
  },
  relic(g) {
    g.octa(0.34, { s: [1, 1.7, 1], v: 2.2 });
    g.torus(0.46, 0.035, 4, 16, { r: X90, v: 0.9 });
    g.torus(0.46, 0.035, 4, 16, { r: [0, 0, 0], v: 0.9 });
  },
  bag(g) {
    g.sph(0.24, 7, 5, { s: [1, 0.85, 0.9], v: 0.22 });
    g.cyl(0.07, 0.11, 0.12, 6, { p: [0, 0.22, 0], v: 0.3 });
    g.torus(0.09, 0.02, 4, 8, { p: [0, 0.2, 0], r: X90, v: 0.8 });
  },
};

export function weaponModel(type) {
  const fn = BUILDERS[type];
  return fn ? build(type, fn) : null;
}
