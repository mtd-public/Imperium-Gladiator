// Weapon and item models. Every held weapon is built with its grip at the
// origin and its business end along +Z, so the hand joint can aim it.
// g.dye is what the next pieces are made of (palette.js).

import { THREE, Geo, MAT } from '../core/gfx.js';
import { ACCENT } from '../config.js';

const cache = new Map();
// how each weapon is carried at rest (the rig picks its stance from this)
const CARRY = { spear: 'pole', laser: 'gun', laserFoe: 'gun', boltgun: 'gun', boltgunFoe: 'gun', axe: 'heavy', maul: 'heavy' };
function build(key, fn) {
  let g = cache.get(key);
  if (!g) { const geo = new Geo({ ink: 0.017, dye: 'iron', gloss: (v) => (v >= 0.45 ? 0.8 : 0) }); fn(geo); g = geo.build(); cache.set(key, g); }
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
    g.dye = 'brass';
    g.box(0.32, 0.06, 0.07, { p: [0, 0, 0.1], v: 0.5 });
    for (const s of [-1, 1]) g.sph(0.04, 5, 4, { p: [s * 0.17, 0, 0.1], v: 0.7 });
    g.cyl(0.03, 0.03, 0.2, 6, { p: [0, 0, -0.02], r: X90, v: 0.16, dye: 'leather' });
    g.sph(0.052, 6, 4, { p: [0, 0, -0.15], v: 0.7 });
  },
  dagger(g) {           // a long needle of a knife with a hooked tip
    blade(g, 0.08, 0.72, (t) => 0.046 * (1 - t * t) + 0.003, { n: 7, bend: (t) => 0.05 * t * t, thick: 0.3 });
    g.dye = 'brass';
    g.box(0.19, 0.05, 0.05, { p: [0, 0, 0.07], v: 0.5 });
    g.cone(0.03, 0.09, 4, { p: [-0.1, 0, 0.11], r: X90, v: 0.6 });
    g.cyl(0.028, 0.028, 0.17, 6, { p: [0, 0, -0.03], r: X90, v: 0.16, dye: 'leather' });
    g.cone(0.035, 0.07, 4, { p: [0, 0, -0.15], r: [-Math.PI / 2, 0, 0], v: 0.6 });
  },
  axe(g) {              // the war axe: a bearded crescent leading the chop (-Y), a spike behind it
    g.cyl(0.032, 0.038, 1.3, 6, { p: [0, 0, 0.44], r: X90, v: 0.26, dye: 'wood' });
    for (const z of [0.05, 0.22]) g.cyl(0.042, 0.042, 0.035, 6, { p: [0, 0, z], r: X90, v: 0.6, ink: 0, dye: 'brass' });
    const sh = new THREE.Shape();           // x: along the haft, y: out from it
    sh.moveTo(-0.07, -0.03); sh.lineTo(0.07, -0.03);
    sh.quadraticCurveTo(0.13, -0.2, 0.3, -0.36); sh.quadraticCurveTo(0.02, -0.52, -0.26, -0.4);
    sh.quadraticCurveTo(-0.3, -0.3, -0.17, -0.3); sh.quadraticCurveTo(-0.1, -0.16, -0.07, -0.03);
    g.extrude(sh, 0.04, { p: [0.02, 0, 0.93], r: [0, -Math.PI / 2, 0], v: 0.95 }, 'axehead');
    const ed = new THREE.Shape();           // the ground edge, a paler crescent
    ed.moveTo(0.3, -0.36); ed.quadraticCurveTo(0.02, -0.52, -0.26, -0.4); ed.quadraticCurveTo(0.02, -0.46, 0.3, -0.36);
    g.extrude(ed, 0.05, { p: [0.025, 0, 0.93], r: [0, -Math.PI / 2, 0], v: 1.3, ink: 0 }, 'axeedge');
    g.cone(0.06, 0.26, 4, { p: [0, 0.16, 0.93], s: [0.5, 1, 1], v: 0.8 });
    g.cyl(0.055, 0.055, 0.17, 6, { p: [0, 0, 0.93], r: X90, v: 0.5, dye: 'brass' });
    g.cone(0.04, 0.16, 4, { p: [0, 0, 1.17], r: X90, v: 0.8 });
    g.cone(0.045, 0.1, 4, { p: [0, 0, -0.25], r: [-Math.PI / 2, 0, 0], v: 0.6 });
  },
  spear(g) {            // a long shaft, a barbed leaf head, a butt spike
    g.cyl(0.024, 0.026, 2.1, 6, { p: [0, 0, 0.3], r: X90, v: 0.3, dye: 'wood' });
    blade(g, 1.3, 1.82, (t) => (t < 0.3 ? 0.03 + 0.26 * t : 0.108 * (1 - (t - 0.3) / 0.7) + 0.002), { n: 6, thick: 0.3 });
    for (const s of [-1, 1]) g.cone(0.028, 0.14, 4, { p: [s * 0.075, 0, 1.36], r: [-Math.PI / 2, 0, s * 0.5], s: [1, 1, 0.5], v: 0.8 });   // barbs
    g.cyl(0.036, 0.036, 0.09, 6, { p: [0, 0, 1.27], r: X90, v: 0.6, dye: 'brass' });
    for (const z of [0.0, 0.14]) g.cyl(0.032, 0.032, 0.03, 6, { p: [0, 0, z], r: X90, v: 0.14, ink: 0, dye: 'leather' });                  // grip binding
    g.cone(0.04, 0.16, 4, { p: [0, 0, -0.83], r: [-Math.PI / 2, 0, 0], v: 0.6 });
  },
  // Guns are not tools here but creatures: a snout of ringed horn grown out of a lit gland, and a curled tail to hold
  // it by. The gland glows in the colour of what it spits: the gladiator's own in their hand (and on the sand, waiting
  // to be taken), magenta in the hands of the Imperium.
  laser(g, acc = ACCENT.las, [body, fit, grip] = ['iron', 'bone', 'husk']) {
    g.dye = fit;
    g.sweep([[0, 0.05, 0.12], [0, -0.03, 0.03], [0, -0.13, 0.0], [0, -0.23, -0.05], [0, -0.27, -0.14], [0, -0.21, -0.2], [0, -0.16, -0.15]], (t) => 0.05 * (1 - t) ** 0.7 + 0.011, { sides: 6, v: [0.4, 0.22], dye: grip });
    g.loft([[0, 0.05, 0.0, 0.03], [0, 0.055, 0.08, 0.072], [0, 0.055, 0.24, 0.068], [0, 0.05, 0.42, 0.04], [0, 0.05, 0.72, 0.024], [0, 0.05, 0.81, 0.034], [0, 0.05, 0.88, 0.078]], { n: 16, sides: 8, v: 0.42, dye: body, capA: true, capB: true });
    for (let k = 0; k < 4; k++) g.torus(0.047 - k * 0.006, 0.013, 4, 8, { p: [0, 0.05, 0.43 + k * 0.09], v: 0.8, ink: 0.5 });
    g.sph(0.07, 8, 6, { p: [0, 0.13, 0.15], s: [0.86, 0.9, 1.7], c: acc.core, ink: 0.6 });                  // the gland
    g.sph(0.034, 6, 4, { p: [0.012, 0.178, 0.17], s: [0.8, 0.5, 2.1], c: acc.hot, ink: 0 });
    for (const z of [0.07, 0.16, 0.25]) g.torus(0.07, 0.011, 4, 10, { p: [0, 0.125, z], v: 0.7, ink: 0 });    // held by thin ribs
    g.torus(0.07, 0.017, 4, 10, { p: [0, 0.05, 0.885], c: acc.hot, ink: 0 });
    g.sweep([[0, 0.0, 0.2], [0, -0.09, 0.19], [0, -0.13, 0.12]], (t) => 0.018 * (1 - t) + 0.005, { sides: 4, v: 0.7, ink: 0 });          // a claw for the finger
  },
  laserFoe(g) { BUILDERS.laser(g, ACCENT.foe, ['husk', 'chalk', 'husk']); },
  boltgunFoe(g) { BUILDERS.boltgun(g, ACCENT.foe, ['husk', 'chalk', 'husk']); },
  boltgun(g, A = ACCENT.bolt, [body, fit, grip] = ['iron', 'brass', 'husk']) {
    g.dye = fit;
    g.sweep([[0, 0.02, 0.14], [0, -0.09, 0.05], [0, -0.2, 0.02], [0, -0.28, -0.03]], (t) => 0.056 * (1 - t) ** 0.6 + 0.013, { sides: 6, v: [0.4, 0.22], dye: grip });
    g.sweep([[0, 0.05, 0.06], [0, 0.09, -0.1], [0, 0.06, -0.24], [0, -0.05, -0.32], [0, -0.16, -0.28], [0, -0.17, -0.18], [0, -0.1, -0.15], [0, -0.06, -0.2]], (t, i) => (0.088 * (1 - t) ** 0.7 + 0.014) * (i % 2 ? 1.1 : 0.94), { sides: 7, v: [0.5, 0.26], dye: grip });   // rolled up behind like a ram's horn
    g.loft([[0, 0.05, 0.0, 0.06], [0, 0.05, 0.12, 0.112], [0, 0.05, 0.32, 0.116], [0, 0.055, 0.5, 0.078], [0, 0.06, 0.66, 0.058], [0, 0.06, 0.78, 0.074], [0, 0.06, 0.92, 0.155]], { n: 18, sides: 9, v: 0.32, dye: body, capA: true, capB: true });
    for (let k = 0; k < 4; k++) g.torus(0.118 - Math.max(0, k - 2) * 0.02, 0.016, 4, 10, { p: [0, 0.05, 0.12 + k * 0.105], v: 0.72, ink: 0.5 });       // ribs
    g.torus(0.15, 0.022, 4, 12, { p: [0, 0.06, 0.925], v: 0.85 });
    g.cyl(0.13, 0.13, 0.012, 9, { p: [0, 0.06, 0.93], r: X90, v: 0, dye: 'ink', ink: 0 });                        // an open mouth, with teeth
    for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + 0.5; g.cone(0.024, 0.11, 4, { p: [Math.cos(a) * 0.14, 0.06 + Math.sin(a) * 0.14, 0.98], r: X90, v: 0.95, dye: 'bone', ink: 0.5 }); }
    g.sph(0.088, 8, 6, { p: [0, -0.1, 0.33], s: [0.82, 1.0, 1.5], c: A.core, ink: 0.7 });                        // the sac that hangs beneath
    g.sph(0.04, 6, 4, { p: [0.03, -0.075, 0.35], s: [0.8, 0.8, 1.9], c: A.hot, ink: 0 });
    for (const z of [0.25, 0.4]) g.torus(0.092, 0.013, 4, 10, { p: [0, -0.08, z], v: 0.6, ink: 0 });
  },
  maul(g) { // champion's two-handed hammer
    g.cyl(0.05, 0.058, 1.9, 6, { p: [0, 0, 0.7], r: X90, v: 0.24, dye: 'wood' });
    for (const z of [0.0, 0.2, 0.4]) g.cyl(0.066, 0.066, 0.05, 6, { p: [0, 0, z], r: X90, v: 0.7, ink: 0, dye: 'brass' });
    g.box(0.5, 0.5, 0.74, { p: [0, 0, 1.62], v: [0.12, 0.3] });
    g.box(0.57, 0.57, 0.12, { p: [0, 0, 1.3], v: 0.75, dye: 'brass' });
    g.box(0.57, 0.57, 0.12, { p: [0, 0, 1.94], v: 0.75, dye: 'brass' });
    g.dye = 'bone';
    for (const s of [-1, 1]) g.cone(0.14, 0.42, 4, { p: [s * 0.43, 0, 1.62], r: [0, 0, -s * Math.PI / 2], v: 0.9 });
    for (const s of [-1, 1]) g.cone(0.14, 0.42, 4, { p: [0, s * 0.43, 1.62], r: [s > 0 ? 0 : Math.PI, 0, 0], v: 0.9 });
    g.cone(0.1, 0.3, 4, { p: [0, 0, 2.14], r: X90, v: 0.9 });
    g.cone(0.09, 0.3, 4, { p: [0, 0, -0.38], r: [-Math.PI / 2, 0, 0], v: 0.7 });
  },
  shield(g) { // worn on the forearm, face along +X
    g.dye = 'brass';
    g.cyl(0.43, 0.43, 0.05, 12, { r: [0, 0, Math.PI / 2], s: [1, 1, 1], v: 0.6 });                      // the rim
    g.cyl(0.37, 0.39, 0.04, 12, { p: [0.03, 0, 0], r: [0, 0, -Math.PI / 2], v: 0.24, ink: 0, dye: 'indigo' });       // the dished face, with a spiral painted on it
    const coil = [];
    for (let i = 0; i <= 26; i++) { const a = 0.6 + i * 0.4, r = 0.13 + 0.215 * (i / 26); coil.push([0.054, Math.cos(a) * r, Math.sin(a) * r]); }
    g.sweep(coil, (t) => 0.014 + 0.017 * t, { sides: 4, v: 0.8, ink: 0, dye: 'bone' });
    g.sph(0.12, 7, 5, { p: [0.05, 0, 0], s: [0.8, 1, 1], v: 0.85 });                                    // the boss
    g.cone(0.05, 0.2, 4, { p: [0.17, 0, 0], r: [0, 0, -Math.PI / 2], v: 0.9 });                         // and its spike
  },
  frag(g) {
    g.ico(0.16, 0, { v: 0.24 });
    g.cyl(0.05, 0.05, 0.1, 6, { p: [0, 0.17, 0], v: 0.6, dye: 'brass' });
    g.torus(0.165, 0.02, 4, 10, { r: X90, c: ACCENT.fire.core });
  },
  flame(g) {
    g.dye = 'rust';
    g.cyl(0.11, 0.13, 0.26, 6, { v: 0.42 });
    g.cyl(0.05, 0.08, 0.1, 6, { p: [0, 0.18, 0], v: 0.5 });
    g.cone(0.06, 0.16, 5, { p: [0, 0.3, 0], c: [ACCENT.fire.hot, ACCENT.fire.mid] });   // the lit wick
    g.box(0.24, 0.07, 0.02, { p: [0, 0, 0.12], c: ACCENT.fire.mid });
  },
  sticky(g) {           // an egg with hooked feelers, that clings to whatever it touches
    g.dye = 'tyrian';
    g.sph(0.17, 8, 6, { s: [1, 1.2, 1], v: 0.32 });
    for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, c = Math.cos(a), s = Math.sin(a), y = k % 2 ? 0.07 : -0.07; g.sweep([[c * 0.12, y, s * 0.12], [c * 0.24, y * 1.6, s * 0.24], [c * 0.31, y * 0.6, s * 0.31], [c * 0.26, y * -0.4, s * 0.26]], (t) => 0.034 * (1 - t) + 0.008, { sides: 4, v: [0.4, 0.75], ink: 0.5 }); }
    g.sph(0.07, 6, 4, { p: [0.05, 0.17, 0.05], c: ACCENT.fire.deep });   // it reddens before it bursts
  },
  clip(g) {
    g.box(0.16, 0.3, 0.1, { v: 0.4, dye: 'brass' });
    g.box(0.17, 0.05, 0.11, { p: [0, 0.07, 0], c: ACCENT.bolt.core });
    g.box(0.17, 0.05, 0.11, { p: [0, -0.05, 0], c: ACCENT.bolt.core });
  },
  vial(g) {
    g.octa(0.2, { s: [1, 1.5, 1], v: 2.1, dye: 'vitae' });
    g.torus(0.2, 0.03, 4, 10, { r: X90, v: 0.5, dye: 'brass' });
  },
  credit(g) {
    g.dye = 'gilt';
    g.cyl(0.16, 0.16, 0.04, 10, { r: X90, v: 0.8 });
    g.cyl(0.1, 0.1, 0.05, 6, { r: X90, v: 1.6 });
  },
  relic(g) {
    g.dye = 'brass';
    g.octa(0.34, { s: [1, 1.7, 1], v: 2.2, dye: 'boon' });
    g.torus(0.46, 0.035, 4, 16, { r: X90, v: 0.9 });
    g.torus(0.46, 0.035, 4, 16, { r: [0, 0, 0], v: 0.9 });
  },
  bag(g) {
    g.dye = 'leather';
    g.sph(0.24, 7, 5, { s: [1, 0.85, 0.9], v: 0.3 });
    g.cyl(0.07, 0.11, 0.12, 6, { p: [0, 0.22, 0], v: 0.36 });
    g.torus(0.09, 0.02, 4, 8, { p: [0, 0.2, 0], r: X90, v: 0.8, dye: 'brass' });
  },
};

export function weaponModel(type) {
  const fn = BUILDERS[type];
  return fn ? build(type, fn) : null;
}
