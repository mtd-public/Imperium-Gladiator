// Weapon and item models. Every held weapon is built with its grip at the
// origin and its business end along +Z, so the hand joint can aim it.

import { THREE, Geo, MAT } from '../core/gfx.js';
import { ACCENT } from '../config.js';

const cache = new Map();
// how each weapon is carried at rest (the rig picks its stance from this)
const CARRY = { spear: 'pole', laser: 'gun', laserFoe: 'gun', boltgun: 'gun', boltgunFoe: 'gun', axe: 'heavy', maul: 'heavy' };
function build(key, fn) {
  let g = cache.get(key);
  if (!g) { const geo = new Geo({ ink: 0.017, gloss: (v) => (v >= 0.45 ? 0.8 : 0) }); fn(geo); g = geo.build(); cache.set(key, g); }
  const m = new THREE.Mesh(g, MAT.toon);
  m.castShadow = true; m.userData.sharedGeo = true;
  if (CARRY[key]) m.userData.carry = CARRY[key];
  return m;
}
const X90 = [Math.PI / 2, 0, 0];
// a blade along +Z from z0 to z1: diamond section, edges along X. w(t) = half width.
function blade(g, z0, z1, w, o = {}) {
  const n = o.n ?? 8, pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push([o.bend ? o.bend(t) : 0, 0, z0 + (z1 - z0) * t]); }
  g.sweep(pts, w, { sides: 4, flat: [o.thick ?? 0.26, 1], v: o.v ?? 0.96, capA: true, up: [0, 1, 0], sm: false });
}

const BUILDERS = {
  sword(g) {            // the gladius: a broad leaf blade with a ridge, a bar guard and a ball pommel
    blade(g, 0.12, 1.22, (t) => (t < 0.8 ? 0.05 + 0.02 * Math.sin((t / 0.8) * Math.PI) : 0.05 * (1 - (t - 0.8) / 0.2) + 0.002));
    g.box(0.022, 0.034, 0.66, { p: [0, 0, 0.5], v: 0.62, ink: 0 });                    // the fuller
    g.box(0.32, 0.06, 0.07, { p: [0, 0, 0.1], v: 0.5 });
    for (const s of [-1, 1]) g.sph(0.04, 5, 4, { p: [s * 0.17, 0, 0.1], v: 0.7 });
    g.cyl(0.03, 0.03, 0.2, 6, { p: [0, 0, -0.02], r: X90, v: 0.16 });
    g.sph(0.052, 6, 4, { p: [0, 0, -0.15], v: 0.7 });
  },
  dagger(g) {           // a long needle of a knife with a hooked tip
    blade(g, 0.08, 0.72, (t) => 0.046 * (1 - t * t) + 0.003, { n: 7, bend: (t) => 0.05 * t * t, thick: 0.3 });
    g.box(0.19, 0.05, 0.05, { p: [0, 0, 0.07], v: 0.5 });
    g.cone(0.03, 0.09, 4, { p: [-0.1, 0, 0.11], r: X90, v: 0.6 });
    g.cyl(0.028, 0.028, 0.17, 6, { p: [0, 0, -0.03], r: X90, v: 0.16 });
    g.cone(0.035, 0.07, 4, { p: [0, 0, -0.15], r: [-Math.PI / 2, 0, 0], v: 0.6 });
  },
  axe(g) {              // the war axe: a bearded crescent leading the chop (-Y), a spike behind it
    g.cyl(0.032, 0.038, 1.3, 6, { p: [0, 0, 0.44], r: X90, v: 0.26 });
    for (const z of [0.05, 0.22]) g.cyl(0.042, 0.042, 0.035, 6, { p: [0, 0, z], r: X90, v: 0.6, ink: 0 });
    const sh = new THREE.Shape();           // x: along the haft, y: out from it
    sh.moveTo(-0.07, -0.03); sh.lineTo(0.07, -0.03);
    sh.quadraticCurveTo(0.13, -0.2, 0.3, -0.36); sh.quadraticCurveTo(0.02, -0.52, -0.26, -0.4);
    sh.quadraticCurveTo(-0.3, -0.3, -0.17, -0.3); sh.quadraticCurveTo(-0.1, -0.16, -0.07, -0.03);
    g.extrude(sh, 0.04, { p: [0.02, 0, 0.93], r: [0, -Math.PI / 2, 0], v: 0.95 }, 'axehead');
    const ed = new THREE.Shape();           // the ground edge, a paler crescent
    ed.moveTo(0.3, -0.36); ed.quadraticCurveTo(0.02, -0.52, -0.26, -0.4); ed.quadraticCurveTo(0.02, -0.46, 0.3, -0.36);
    g.extrude(ed, 0.05, { p: [0.025, 0, 0.93], r: [0, -Math.PI / 2, 0], v: 1.3, ink: 0 }, 'axeedge');
    g.cone(0.06, 0.26, 4, { p: [0, 0.16, 0.93], s: [0.5, 1, 1], v: 0.8 });
    g.cyl(0.055, 0.055, 0.17, 6, { p: [0, 0, 0.93], r: X90, v: 0.5 });
    g.cone(0.04, 0.16, 4, { p: [0, 0, 1.17], r: X90, v: 0.8 });
    g.cone(0.045, 0.1, 4, { p: [0, 0, -0.25], r: [-Math.PI / 2, 0, 0], v: 0.6 });
  },
  spear(g) {            // a long shaft, a barbed leaf head, a butt spike
    g.cyl(0.024, 0.026, 2.1, 6, { p: [0, 0, 0.3], r: X90, v: 0.3 });
    blade(g, 1.3, 1.82, (t) => (t < 0.3 ? 0.03 + 0.26 * t : 0.108 * (1 - (t - 0.3) / 0.7) + 0.002), { n: 6, thick: 0.3 });
    for (const s of [-1, 1]) g.cone(0.028, 0.14, 4, { p: [s * 0.075, 0, 1.36], r: [-Math.PI / 2, 0, s * 0.5], s: [1, 1, 0.5], v: 0.8 });   // barbs
    g.cyl(0.036, 0.036, 0.09, 6, { p: [0, 0, 1.27], r: X90, v: 0.6 });
    for (const z of [0.0, 0.14]) g.cyl(0.032, 0.032, 0.03, 6, { p: [0, 0, z], r: X90, v: 0.14, ink: 0 });                                  // grip binding
    g.cone(0.04, 0.16, 4, { p: [0, 0, -0.83], r: [-Math.PI / 2, 0, 0], v: 0.6 });
  },
  // the charge rail and emitter rings glow in the colour the pistol fires: cyan in the gladiator's
  // hand (and on the sand, waiting to be taken), magenta in a Gunner's
  laser(g, acc = ACCENT.las) {
    g.box(0.085, 0.15, 0.44, { p: [0, 0.03, 0.2], v: 0.34 });
    g.box(0.095, 0.05, 0.2, { p: [0, 0.12, 0.08], v: 0.7 });                              // sight block
    g.cyl(0.03, 0.03, 0.36, 6, { p: [0, 0.05, 0.58], r: X90, v: 0.7 });
    g.cyl(0.046, 0.03, 0.07, 6, { p: [0, 0.05, 0.78], r: X90, v: 0.9 });                  // flared emitter
    g.box(0.03, 0.03, 0.34, { p: [0, 0.125, 0.3], c: acc.core, ink: 0 });
    g.torus(0.05, 0.014, 4, 8, { p: [0, 0.05, 0.66], c: acc.hot, ink: 0 });
    g.torus(0.05, 0.014, 4, 8, { p: [0, 0.05, 0.55], c: acc.core, ink: 0 });
    g.box(0.065, 0.18, 0.085, { p: [0, -0.09, 0.02], r: [0.3, 0, 0], v: 0.16 });
    g.box(0.02, 0.06, 0.11, { p: [0, -0.07, 0.13], v: 0.6, ink: 0 });                     // trigger guard
  },
  laserFoe(g) { BUILDERS.laser(g, ACCENT.foe); },
  boltgunFoe(g) { BUILDERS.boltgun(g, ACCENT.foe); },
  boltgun(g, A = ACCENT.bolt) {
    for (const s of [-1, 1]) g.box(0.012, 0.05, 0.2, { p: [s * 0.072, 0.04, 0.3], c: A.core, ink: 0 });   // tracer-amber breech windows
    g.box(0.135, 0.2, 0.58, { p: [0, 0.03, 0.24], v: 0.3 });
    g.cyl(0.058, 0.058, 0.34, 6, { p: [0, 0.06, 0.66], r: X90, v: 0.6 });
    g.cyl(0.085, 0.085, 0.1, 6, { p: [0, 0.06, 0.84], r: X90, v: 0.85 });                 // muzzle brake
    g.cyl(0.12, 0.12, 0.13, 8, { p: [0, -0.11, 0.28], r: [0, 0, Math.PI / 2], v: 0.5 });  // drum
    g.cyl(0.05, 0.05, 0.15, 6, { p: [0, -0.11, 0.28], r: [0, 0, Math.PI / 2], v: 0.9, ink: 0 });
    g.box(0.075, 0.19, 0.095, { p: [0, -0.1, 0.02], r: [0.3, 0, 0], v: 0.16 });
    g.box(0.15, 0.035, 0.22, { p: [0, 0.145, 0.2], v: 0.7 });
    g.box(0.09, 0.12, 0.22, { p: [0, 0.01, -0.14], r: [-0.12, 0, 0], v: 0.2 });           // stock
  },
  maul(g) { // champion's two-handed hammer
    g.cyl(0.05, 0.058, 1.9, 6, { p: [0, 0, 0.7], r: X90, v: 0.24 });
    for (const z of [0.0, 0.2, 0.4]) g.cyl(0.066, 0.066, 0.05, 6, { p: [0, 0, z], r: X90, v: 0.7, ink: 0 });
    g.box(0.5, 0.5, 0.74, { p: [0, 0, 1.62], v: [0.12, 0.3] });
    g.box(0.57, 0.57, 0.12, { p: [0, 0, 1.3], v: 0.75 });
    g.box(0.57, 0.57, 0.12, { p: [0, 0, 1.94], v: 0.75 });
    for (const s of [-1, 1]) g.cone(0.14, 0.42, 4, { p: [s * 0.43, 0, 1.62], r: [0, 0, -s * Math.PI / 2], v: 0.9 });
    for (const s of [-1, 1]) g.cone(0.14, 0.42, 4, { p: [0, s * 0.43, 1.62], r: [s > 0 ? 0 : Math.PI, 0, 0], v: 0.9 });
    g.cone(0.1, 0.3, 4, { p: [0, 0, 2.14], r: X90, v: 0.9 });
    g.cone(0.09, 0.3, 4, { p: [0, 0, -0.38], r: [-Math.PI / 2, 0, 0], v: 0.7 });
  },
  shield(g) { // worn on the forearm, face along +X
    g.cyl(0.43, 0.43, 0.05, 12, { r: [0, 0, Math.PI / 2], s: [1, 1, 1], v: 0.6 });                      // the rim
    g.cyl(0.37, 0.39, 0.04, 12, { p: [0.03, 0, 0], r: [0, 0, -Math.PI / 2], v: 0.24, ink: 0 });       // the dished face
    g.sph(0.12, 7, 5, { p: [0.05, 0, 0], s: [0.8, 1, 1], v: 0.85 });                                    // the boss
    g.cone(0.05, 0.2, 4, { p: [0.17, 0, 0], r: [0, 0, -Math.PI / 2], v: 0.9 });                         // and its spike
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; g.sph(0.03, 4, 3, { p: [0.05, Math.cos(a) * 0.3, Math.sin(a) * 0.3], v: 0.7, ink: 0 }); }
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
