// Weapon and item models. Every held weapon is built with its grip at the
// origin and its business end along +Z, so the hand joint can aim it.
// g.dye is what the next pieces are made of (palette.js).

import { THREE, Geo, MAT } from '../core/gfx.js';
import { ACCENT, DUSTY, HIGH } from '../config.js';

const cache = new Map();
// how each weapon is carried at rest (the rig picks its stance from this)
const CARRY = { thurible: 'staff', flask: 'flask', spear: 'pole', goad: 'pole', censer: 'staff', laser: 'gun', laserFoe: 'gun', boltgun: 'gun', boltgunFoe: 'gun', axe: 'heavy', maul: 'heavy' };
// in the 64-bit picture everything that is held is a size too big: thicker, broader, longer
const HEFT = { sword: [1.7, 1.7, 1.14], dagger: [1.6, 1.6, 1.24], axe: [1.7, 1.22, 1.08], spear: [1.75, 1.75, 1.05], laser: [1.3, 1.3, 1.1], laserFoe: [1.3, 1.3, 1.1], boltgun: [1.24, 1.24, 1.06], boltgunFoe: [1.24, 1.24, 1.06], maul: [1.22, 1.22, 1.06], shield: [1.12, 1.14, 1.14], exo: [1.1, 1.1, 1.1], gauntlets: [1.1, 1.1, 1.1], gauntlet: [1.22, 1.18, 1.22] }, LARGER = [1.36, 1.36, 1.2];
function build(key, fn) {
  let g = cache.get(key);
  if (!g) { const geo = new Geo({ ink: 0.017, dye: 'iron', gloss: (v) => (v >= 0.45 ? 0.8 : 0) }); fn(geo); g = geo.swell(...(HEFT[key.split(':')[0]] || LARGER)).build(); cache.set(key, g); }
  const m = new THREE.Mesh(g, MAT.toon);
  m.castShadow = true; m.userData.sharedGeo = true;
  const type = key.split(':')[0];
  if (CARRY[type]) m.userData.carry = CARRY[type];
  return m;
}
const X90 = [Math.PI / 2, 0, 0];
// a blade along +Z from z0 to z1: diamond section, edges along X. w(t) = half width.
function blade(g, z0, z1, w, o = {}) {
  const n = o.n ?? 8, pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push([o.bend ? o.bend(t) : 0, 0, z0 + (z1 - z0) * t]); }
  g.sweep(pts, w, { sides: 4, flat: [o.thick ?? 0.26, 1], v: o.v ?? 0.96, capA: true, up: [0, 1, 0], sm: false });
}

// the power armour, folded up and waiting: breastplate, shoulders, and the reactor's light
function exo(g) {
  const L = ACCENT.las;
  g.loft([[0, -0.26, 0, 0.13], [0, -0.08, 0, 0.2, 1.1, 0.85], [0, 0.12, 0, 0.26, 1.1, 0.8], [0, 0.26, 0, 0.17, 1.1, 0.8]], { n: 8, sides: 12, v: 0.62, dye: 'hero', capA: true, capB: true });
  g.octa(0.09, { p: [0, 0.08, 0.2], s: [0.8, 1.15, 0.6], c: [L.mid, L.hot], sm: false });
  for (const s of [-1, 1]) {
    g.sph(0.17, 10, 7, { p: [s * 0.33, 0.2, 0], s: [1, 0.75, 1.15], v: 0.6, dye: 'hero' }); g.torus(0.16, 0.026, 5, 14, { p: [s * 0.36, 0.14, 0], r: [Math.PI / 2, 0, s * 0.3], v: 0.86, dye: 'bone' });
    g.seg([s * 0.36, 0.08, 0], [s * 0.34, -0.22, 0.04], 0.05, 0.045, 7, { v: 0.26, dye: 'iron' }); g.box(0.13, 0.15, 0.17, { p: [s * 0.34, -0.3, 0.05], v: 0.26, dye: 'iron', sm: false });
    g.sweep([[s * 0.17, 0.22, 0.13], [s * 0.1, 0.05, 0.22], [s * 0.05, -0.18, 0.15]], 0.02, { sides: 4, v: 0.86, dye: 'bone', sm: false });
  }
  g.torus(0.16, 0.035, 6, 14, { p: [0, -0.28, 0], r: [Math.PI / 2, 0, 0], v: 0.26, dye: 'iron' }); g.cyl(0.1, 0.1, 0.09, 10, { p: [0, 0.1, -0.23], r: [Math.PI / 2, 0, 0], c: [L.mid, L.core] });
}
function capsule(g) {
  g.dye = 'brass';
  for (const y of [-0.31, 0.31]) g.cyl(0.13, 0.13, 0.06, 10, { p: [0, y, 0], v: 0.6 });
  for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.4, c = Math.cos(a), s = Math.sin(a); g.sweep([[c * 0.11, -0.3, s * 0.11], [c * 0.25, -0.1, s * 0.25], [c * 0.25, 0.1, s * 0.25], [c * 0.11, 0.3, s * 0.11]], 0.02, { sides: 4, v: 0.7 }); }
}
const BUILDERS = {
  exo,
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
  // Guns are not tools here but creatures: a snout of ringed horn grown out of a lit gland, and a ribbed stock to hold
  // it by. The gland glows in the colour of what it spits: the gladiator's own in their hand (and on the sand, waiting
  // to be taken), magenta in the hands of the Imperium.
  laser(g, acc = ACCENT.las, [body, fit, grip] = ['iron', 'bone', 'husk']) {
    g.dye = fit;
    g.sweep([[0, 0.05, 0.12], [0, -0.04, 0.03], [0, -0.15, -0.01], [0, -0.27, -0.06]], (t) => 0.046 - 0.01 * t, { sides: 6, v: [0.4, 0.22], dye: grip, capB: true });
    g.sweep([[0, 0.05, 0.02], [0, 0.06, -0.12], [0, 0.03, -0.26]], (t) => 0.036 + 0.026 * t, { sides: 6, v: [0.36, 0.22], dye: grip, capB: true });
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
    g.sweep([[0, 0.05, 0.04], [0, 0.07, -0.08], [0, 0.06, -0.2], [0, 0.02, -0.32], [0, -0.01, -0.4]], (t, i) => (0.062 + 0.04 * t) * (i % 2 ? 1.12 : 0.92), { sides: 7, v: [0.46, 0.26], dye: grip, capB: true });      // a ribbed stock, butted against the shoulder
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
  lash(g) { // what the Beast Master holds of it: the rest is a rope with a mind of its own (game/lash.js)
    g.cyl(0.034, 0.044, 0.5, 8, { p: [0, 0, 0.1], r: X90, v: 0.24, dye: 'leather' }); for (let k = 0; k < 6; k++) g.torus(0.041, 0.01, 4, 10, { p: [0, 0, -0.1 + k * 0.075], v: 0.46, dye: 'fuchsia', ink: 0 });
    g.sph(0.062, 9, 7, { p: [0, 0, -0.17], v: 0.72, dye: 'brass' }); g.torus(0.05, 0.014, 5, 12, { p: [0, 0, 0.34], v: 0.7, dye: 'brass' });
  },
  horn(g) { // the horn that every beast down there knows. The mouthpiece lies at the origin
    const P = []; for (let i = 0; i <= 14; i++) { const t = i / 14, a = t * 2.5; P.push([0, 0.34 * (1 - Math.cos(a)) * 0.62, 0.34 * Math.sin(a) * 1.25]); }
    g.sweep(P, (t, i) => (0.016 + 0.085 * t * t) * (i % 3 === 1 ? 1.12 : 1), { sides: 9, v: [0.42, 0.86], dye: 'bone', capA: true }); g.torus(0.1, 0.014, 5, 16, { p: P[14], r: [Math.PI / 2 - 0.6, 0, 0], v: 0.7, dye: 'brass', ink: 0.6 });
    g.torus(0.045, 0.012, 5, 12, { p: P[7], r: [0.2, 0, 0], v: 0.7, dye: 'brass', ink: 0 }); g.cyl(0.02, 0.024, 0.05, 7, { p: [0, 0, -0.01], r: X90, v: 0.7, dye: 'brass', ink: 0.6 });
  },
  goad(g) { // a drover's pole: a fork to hold a beast off with, and a hook to fetch it back
    g.cyl(0.03, 0.034, 2.1, 7, { p: [0, 0, 0.55], r: X90, v: 0.3, dye: 'wood' }); g.torus(0.045, 0.016, 5, 10, { p: [0, 0, 1.52], v: 0.7, dye: 'brass' });
    for (let k = 0; k < 4; k++) g.torus(0.038, 0.012, 4, 9, { p: [0, 0, 1.28 + k * 0.05], v: 0.44, dye: 'fuchsia', ink: 0 });
    for (const s of [-1, 1]) g.sweep([[0, 0, 1.55], [s * 0.13, 0, 1.64], [s * 0.17, 0, 1.8], [s * 0.12, 0, 2.02]], (t) => 0.03 * (1 - t) + 0.006, { sides: 6, v: [0.4, 0.95], gloss: 1 });
    g.sweep([[0, 0, 1.46], [0, -0.14, 1.5], [0, -0.22, 1.4], [0, -0.2, 1.24], [0, -0.1, 1.2]], (t) => 0.026 * (1 - t) + 0.006, { sides: 6, v: [0.4, 0.9], gloss: 1 });
    g.cone(0.034, 0.16, 5, { p: [0, 0, -0.56], r: [-Math.PI / 2, 0, 0], v: 0.6 });
  },
  censer(g) { // a staff with a lamp at its end, and what smoulders in the lamp is not oil
    g.cyl(0.026, 0.032, 1.95, 7, { p: [0, 0, 0.42], r: X90, v: 0.24, dye: 'husk' }); for (const z of [0.55, 0.95, 1.3]) g.torus(0.036, 0.013, 5, 10, { p: [0, 0, z], v: 0.7, dye: 'brass' });
    g.sph(0.175, 12, 9, { p: [0, 0, 1.66], s: [1, 1, 1.14], v: [0.86, 0.6], dye: 'fume' });
    for (let k = 0; k < 5; k++) { const a = k * 1.2566 + 0.3, c = Math.cos(a), s = Math.sin(a); g.sweep([[c * 0.03, s * 0.03, 1.4], [c * 0.14, s * 0.14, 1.49], [c * 0.2, s * 0.2, 1.66], [c * 0.14, s * 0.14, 1.84], [c * 0.02, s * 0.02, 1.95]], 0.019, { sides: 5, v: 0.66, dye: 'brass', gloss: 1 }); }
    g.cyl(0.075, 0.05, 0.08, 9, { p: [0, 0, 1.41], r: X90, v: 0.5, dye: 'brass', gloss: 1 }); g.cone(0.052, 0.24, 6, { p: [0, 0, 2.05], r: X90, v: 0.8, dye: 'brass', gloss: 1 });
    for (const s of [-1, 1]) g.sweep([[0, s * 0.02, 1.36], [0, s * 0.17, 1.33], [0, s * 0.26, 1.46], [0, s * 0.27, 1.64]], (t) => 0.024 * (1 - t) + 0.007, { sides: 5, v: 0.6, dye: 'brass', gloss: 1 });
    g.cone(0.034, 0.14, 5, { p: [0, 0, -0.62], r: [-Math.PI / 2, 0, 0], v: 0.6 });
  },
  thurible(g) { // a Dust Master's: a pole with a ring at its head, and in the ring a censer that never goes out
    g.seg([0, 0, -1.1], [0, 0, 1.15], 0.022, 0.022, 7, { v: 0.36, dye: 'wood' }); g.torus(0.13, 0.02, 6, 16, { p: [0, 0, 1.28], r: [0, Math.PI / 2, 0], v: 0.74, dye: 'brass', gloss: 1 }); g.sph(0.045, 7, 5, { p: [0, 0, 1.45], v: 0.8, dye: 'brass', gloss: 1 });
    for (const s of [-1, 1]) g.seg([0, 0.05 * s, 1.24], [0.16, 0.05 * s, 1.0], 0.008, 0.008, 4, { v: 0.6, dye: 'brass', ink: 0.4 });
    g.at([0.22, 0, 0.86], [Math.PI / 2, 0, 0], () => { g.sph(0.13, 12, 8, { s: [1, 0.86, 1], v: [0.4, 0.74], dye: 'brass', gloss: 1 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.sph(0.026, 6, 5, { p: [Math.cos(a) * 0.115, 0.01, Math.sin(a) * 0.115], c: DUSTY.core, ink: 0 }); } g.cone(0.07, 0.11, 8, { p: [0, 0.14, 0], v: 0.7, dye: 'brass' }); });
  },
  flask(g) { // as big as a head, and full to the neck
    g.at([0.12, 0, 0.12], [Math.PI / 2, 0, 0], () => { g.sph(0.15, 12, 9, { c: [DUSTY.deep, DUSTY.core] }); g.cyl(0.045, 0.06, 0.16, 10, { p: [0, 0.18, 0], v: 0.86, dye: 'chill' }); g.torus(0.055, 0.014, 5, 12, { p: [0, 0.26, 0], r: [Math.PI / 2, 0, 0], v: 0.8, dye: 'brass' }); g.sph(0.03, 6, 5, { p: [-0.06, 0.07, 0.11], c: DUSTY.hot, ink: 0 }); });
  },
  shield(g) { // worn on the forearm, face along +X
    g.dye = 'brass';
    g.cyl(0.43, 0.43, 0.05, 12, { r: [0, 0, Math.PI / 2], s: [1, 1, 1], v: 0.6 });                      // the rim
    g.cyl(0.37, 0.39, 0.04, 12, { p: [0.03, 0, 0], r: [0, 0, -Math.PI / 2], v: 0.36, ink: 0, dye: 'cobalt' });       // the dished face, with rings let into it, one inside the other
    for (const [r, w, v] of [[0.32, 0.017, 0.8], [0.235, 0.013, 0.62]]) g.torus(r, w, 4, 20, { p: [0.054, 0, 0], r: [0, Math.PI / 2, 0], v, ink: 0, dye: 'bone' });
    for (let k = 0; k < 8; k++) { const a = (k + 0.5) * Math.PI / 4, c = Math.cos(a), q = Math.sin(a); g.seg([0.056, c * 0.13, q * 0.13], [0.056, c * 0.22, q * 0.22], 0.014, 0.014, 4, { v: 0.7, ink: 0, dye: 'brass' }); }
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
  key(g) {              // of brass, with teeth like a jaw, and an eye to hold it by
    g.dye = 'brass'; g.torus(0.17, 0.05, 7, 18, { p: [0, 0.3, 0], v: [0.4, 0.9] }); g.sph(0.075, 8, 6, { p: [0, 0.3, 0], c: [ACCENT.gold.mid, ACCENT.gold.hot] });
    g.cyl(0.045, 0.055, 0.62, 8, { p: [0, -0.17, 0], v: [0.3, 0.8] }); g.torus(0.07, 0.03, 5, 12, { p: [0, 0.11, 0], r: X90, v: 0.9 });
    for (const [y, w] of [[-0.46, 0.21], [-0.34, 0.14], [-0.23, 0.19]]) g.sweep([[0, y, 0], [w * 0.6, y - 0.01, 0], [w, y + 0.035, 0]], (t) => 0.036 * (1 - 0.6 * t), { sides: 6, v: 0.86, dye: 'bone' });
  },
  vial(g) {
    g.octa(0.2, { s: [1, 1.5, 1], v: 2.1, dye: 'vitae' });
    g.torus(0.2, 0.03, 4, 10, { r: X90, v: 0.5, dye: 'brass' });
  },
  // the three surges: a brass cage, and in it what it gives
  fury(g) {             // a coal split open
    g.octa(0.17, { s: [1, 1.5, 1], v: 0.14, dye: 'basalt' });
    for (const a of [0, 2.1, 4.2]) g.sweep([[Math.cos(a) * 0.13, -0.2, Math.sin(a) * 0.13], [Math.cos(a) * 0.17, 0.02, Math.sin(a) * 0.17], [Math.cos(a) * 0.05, 0.26, Math.sin(a) * 0.05]], (t) => 0.045 * Math.sin(Math.PI * (0.1 + t * 0.85)), { sides: 4, c: [ACCENT.fire.mid, ACCENT.fire.hot], sm: false });
    capsule(g);
  },
  haste(g) {            // three darts, one behind another
    for (const y of [-0.17, 0, 0.17]) g.cone(0.13, 0.2, 4, { p: [0, y, 0], r: [0, y * 3, 0], c: [ACCENT.las.mid, ACCENT.las.hot] });
    capsule(g);
  },
  boots(g) {            // a pair of them, all points
    const A = ACCENT.steel, P = { c: [A.mid, A.hot], sm: false };
    for (const s of [-1, 1]) g.at([s * 0.085, 0, 0], [0, s * 0.18, 0], () => {
      g.loft([[0, 0.17, -0.05, 0.062], [0, 0.04, -0.05, 0.054], [0, -0.08, -0.045, 0.06], [0, -0.13, 0.0, 0.066, 1, 1.2]], { sides: 8, v: 0.34, dye: 'leather', capA: true, capB: true });
      g.loft([[0, -0.12, -0.08, 0.06, 1, 0.8], [0, -0.13, 0.05, 0.062, 1, 0.75], [0, -0.145, 0.15, 0.045, 1, 0.7]], { sides: 8, v: 0.3, dye: 'iron', capA: true, capB: true });
      for (const y of [0.15, 0.02]) g.torus(0.064, 0.014, 4, 10, { p: [0, y, -0.05], r: X90, v: 0.7, dye: 'brass' });
      for (const z of [-0.08, 0.03, 0.13]) g.cone(0.024, 0.09, 4, { p: [0, -0.215, z], r: [Math.PI, 0, 0], ...P });
      g.cone(0.026, 0.13, 4, { p: [0, -0.14, 0.235], r: [Math.PI / 2, 0, 0], ...P }); g.cone(0.026, 0.12, 4, { p: [0, -0.1, -0.175], r: [-Math.PI / 2, 0, 0], ...P });
      for (const y of [-0.03, 0.09]) g.cone(0.022, 0.1, 4, { p: [s * 0.105, y, -0.05], r: [0, 0, -s * Math.PI / 2], ...P });
    });
    capsule(g);
  },
  aegis(g) {            // a round shield, seen from both sides
    g.sph(0.2, 10, 8, { s: [1, 1, 0.45], c: [ACCENT.boon.mid, ACCENT.boon.core] }); g.sph(0.08, 8, 6, { s: [1, 1, 1.5], c: ACCENT.boon.hot });
    capsule(g);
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

// The epic weapons (EPICS in weapons.js): the same grip and the same length as the weapon each is made from, so that every
// pose fits, but grown rather than forged, round something that burns with a light of its own.
const A = ACCENT;
// ribs along the haft or barrel, from z0 to z1
const ribs = (g, n, z0, z1, r, o = {}) => { for (let k = 0; k < n; k++) g.torus(r(k / Math.max(1, n - 1)), 0.012, 4, 8, { p: [o.x || 0, o.y || 0, z0 + ((z1 - z0) * k) / Math.max(1, n - 1)], v: o.v ?? 0.75, dye: o.dye ?? 'bone', ink: 0.5 }); };
// One of the Poison Gauntlets, in the frame of the grip: the fingers towards -Y, the thumb towards +Z, the back of the hand outside.
// s: -1 the right hand, 1 the left. The hide of something that lived in the mire, the teeth of its young across the knuckles, and on
// the back of the hand what comes out of them.
const glove = (g, s) => {
  g.dye = 'ichor';
  g.sph(0.108, 11, 8, { p: [0, -0.01, 0], s: [0.86, 1, 1.06], v: [0.3, 0.5] });
  for (const k of [-1.5, -0.5, 0.5, 1.5]) g.seg([s * 0.035, -0.085, k * 0.041], [-s * 0.052, -0.09, k * 0.039], 0.032, 0.026, 6, { v: 0.46 });          // the fingers, folded
  g.seg([-s * 0.03, 0.04, 0.052], [-s * 0.024, -0.04, 0.086], 0.037, 0.03, 7, { v: 0.48 });                                                               // and the thumb over them
  g.box(0.046, 0.16, 0.19, { p: [s * 0.078, 0.005, 0], r: [0, 0, -s * 0.05], v: [0.6, 0.86], dye: 'brass', sm: false });                                   // the plate
  g.cyl(0.036, 0.036, 0.13, 9, { p: [s * 0.112, 0.012, 0], c: [A.bane.mid, A.bane.core], ink: 0.8 }); g.cyl(0.013, 0.013, 0.1, 6, { p: [s * 0.142, 0.018, 0.008], c: A.bane.hot, ink: 0 });      // the vial
  for (const y of [-0.056, 0.08]) g.cyl(0.044, 0.044, 0.024, 9, { p: [s * 0.112, y, 0], v: 0.8, dye: 'brass' });
  for (const k of [-1.5, -0.5, 0.5, 1.5]) {
    g.sweep([[s * 0.06, -0.08, k * 0.043], [s * 0.088, -0.12, k * 0.046], [s * 0.074, -0.18, k * 0.05]], (t) => 0.026 * (1 - t) ** 0.8 + 0.003, { sides: 5, v: [0.72, 1], dye: 'bone' });                       // four teeth
    g.sweep([[s * 0.108, -0.055, k * 0.014], [s * 0.112, -0.088, k * 0.034], [s * 0.088, -0.115, k * 0.045]], 0.0085, { sides: 4, c: A.bane.core, ink: 0 });                                                       // fed from the vial
  }
  g.cyl(0.118, 0.084, 0.09, 11, { p: [0, 0.084, -0.002], v: [0.36, 0.6] }); g.torus(0.116, 0.017, 6, 16, { p: [0, 0.127, -0.002], r: X90, v: 0.8, dye: 'brass' }); g.torus(0.09, 0.011, 5, 14, { p: [0, 0.05, -0.002], r: X90, v: 0.62, dye: 'brass' });
};
const EPIC = {
  venom(g) { for (const s of [-1, 1]) g.at([s * 0.125, 0, 0], [0, -s * Math.PI / 2, s * Math.PI / 2], (g) => glove(g, s)); },
  venomR: (g) => glove(g, -1), venomL: (g) => glove(g, 1),
  canker(g) {           // a milk tooth of the Devourer's, pulled with the root still on it: broad, notched, and never quite dry
    const W = (t) => 0.098 * (1 - t) ** 0.62 * (0.9 + 0.1 * Math.cos(t * 9)) + 0.003, bend = (t) => 0.1 * t * t - 0.02;
    blade(g, 0.1, 0.8, W, { n: 13, bend, thick: 0.42, v: [0.72, 1.0] });
    for (const s of [-1, 1]) for (let k = 0; k < 5; k++) { const t = 0.12 + k * 0.16, x = bend(t) + s * W(t) * 0.94; g.cone(0.02, 0.055, 4, { p: [x + s * 0.012, 0, 0.1 + 0.7 * t], r: [0.5, 0, -s * 1.25], v: 1, dye: 'bone', ink: 0.6 }); }
    for (const q of [-1, 1]) g.sweep([[0, q * 0.026, 0.12], [0.012, q * 0.034, 0.3], [0.024, q * 0.024, 0.5], [0.07, q * 0.008, 0.72]], (t) => 0.019 * (1 - t * 0.75), { sides: 5, c: [A.bane.mid, A.bane.hot], ink: 0 });
    for (const [x, y, z] of [[0.07, 0.02, 0.22], [-0.055, 0.03, 0.34]]) g.sph(0.02, 6, 4, { p: [x, y, z], c: A.bane.core, ink: 0.5 });
    g.sweep([[-0.1, 0, 0.13], [-0.05, 0.035, 0.09], [0.05, 0.035, 0.09], [0.1, 0, 0.13]], 0.032, { sides: 6, v: 0.44, dye: 'gum', capA: true, capB: true }); g.sweep([[-0.1, 0, 0.12], [-0.05, -0.035, 0.09], [0.05, -0.035, 0.09], [0.1, 0, 0.12]], 0.032, { sides: 6, v: 0.4, dye: 'gum', capA: true, capB: true });
    for (const s of [-1, 1]) g.sweep([[s * 0.036, 0, 0.09], [s * 0.026, 0.01, -0.02], [-s * 0.012, 0.012, -0.11], [s * 0.034, 0, -0.21]], (t) => 0.036 * (1 - t * 0.68), { sides: 6, v: [0.5, 0.86], dye: 'bone' });      // two roots, grown round one another: the grip
    for (const z of [0.0, -0.06]) g.torus(0.05, 0.013, 4, 10, { p: [0, 0.008, z], v: 0.24, dye: 'leather' });
  },
  exhale(g) {           // a lung in a cage, and a wide mouth to breathe out of
    BUILDERS.boltgun(g, A.bane, ['ichor', 'brass', 'ichor']);
    g.sph(0.112, 10, 8, { p: [0, 0.185, 0.24], s: [0.95, 0.9, 1.7], c: [A.bane.mid, A.bane.core], ink: 0.8 }); g.sph(0.05, 7, 5, { p: [0.03, 0.245, 0.2], s: [0.7, 0.6, 2], c: A.bane.hot, ink: 0 });
    for (let k = 0; k < 4; k++) g.torus(0.112 - Math.abs(k - 1.5) * 0.014, 0.014, 5, 12, { p: [0, 0.185, 0.1 + k * 0.093], v: 0.78, dye: 'bone', ink: 0.6 });
    g.sweep([[0, 0.2, 0.42], [0, 0.23, 0.56], [0, 0.16, 0.68], [0, 0.1, 0.76]], 0.024, { sides: 6, c: [A.bane.core, A.bane.mid], ink: 0.6 });
    g.cyl(0.2, 0.13, 0.12, 12, { p: [0, 0.06, 0.93], r: X90, v: [0.4, 0.66], dye: 'brass' }); g.torus(0.196, 0.02, 5, 16, { p: [0, 0.06, 0.99], v: 0.9, dye: 'brass' }); g.sph(0.12, 9, 6, { p: [0, 0.06, 0.97], s: [1, 1, 0.3], c: A.bane.hot, ink: 0 });
  },
  emberglass(g) {       // a blade of black glass, with the fire that made it still inside
    blade(g, 0.12, 1.3, (t) => (t < 0.7 ? 0.075 + 0.03 * Math.sin(t * 9) * t : 0.075 * (1 - (t - 0.7) / 0.3) + 0.004), { v: 0.16, n: 12, thick: 0.24 });
    for (const s of [-1, 1]) g.sweep([[s * 0.03, 0, 0.18], [s * 0.052, 0, 0.5], [s * 0.028, 0, 0.8], [s * 0.012, 0, 1.12]], (t) => 0.021 * (1 - t * 0.7), { sides: 4, flat: [1.5, 1], c: [A.fire.core, A.fire.hot], ink: 0 });
    g.sph(0.075, 7, 5, { p: [0, 0, 0.1], c: A.fire.mid, ink: 0.7 });
    for (const s of [-1, 1]) g.sweep([[s * 0.04, 0, 0.1], [s * 0.17, 0, 0.13], [s * 0.21, 0, 0.27]], (t) => 0.035 * (1 - t) + 0.007, { sides: 5, v: 0.75, dye: 'bone' });
    g.cyl(0.032, 0.03, 0.2, 6, { p: [0, 0, -0.04], r: X90, v: 0.2, dye: 'leather' }); g.sph(0.05, 6, 4, { p: [0, 0, -0.17], c: A.fire.core, ink: 0.6 });
  },
  twiceborn(g) {        // two thin blades out of one hilt, and what is between them
    for (const s of [-1, 1]) blade(g, 0.14, s > 0 ? 1.28 : 1.12, (t) => 0.038 * (1 - t * t) + 0.004, { n: 8, bend: (t) => s * (0.06 + 0.05 * Math.sin(t * Math.PI) - 0.045 * t), thick: 0.34, v: 1.0 });
    g.sweep([[0, 0, 0.12], [0, 0, 0.5], [0, 0, 1.0]], (t) => 0.024 * (1 - t * 0.8), { sides: 4, c: [A.brood.core, A.brood.hot], ink: 0 });
    g.torus(0.095, 0.02, 5, 12, { p: [0, 0, 0.12], r: X90, v: 0.7, dye: 'brass' });
    g.cyl(0.028, 0.03, 0.22, 6, { p: [0, 0, -0.03], r: X90, v: 0.2, dye: 'husk' }); g.octa(0.06, { p: [0, 0, -0.18], c: A.brood.core });
  },
  thirst(g) {           // a fang, with a vein down it and a bulb that fills
    blade(g, 0.08, 0.8, (t) => 0.06 * (1 - t) ** 0.6 + 0.004, { n: 10, bend: (t) => -0.02 + 0.13 * t * t, thick: 0.7, v: 0.92 });
    g.sweep([[0, 0.03, 0.02], [-0.02, 0.045, 0.24], [0.01, 0.036, 0.46], [0.07, 0.012, 0.7]], (t) => 0.017 * (1 - t * 0.7), { sides: 5, c: [A.vita.mid, A.vita.core], ink: 0 });
    for (const s of [-1, 1]) g.sweep([[s * 0.03, 0, 0.07], [s * 0.1, 0, 0.06], [s * 0.12, 0, -0.05]], (t) => 0.026 * (1 - t) + 0.006, { sides: 5, v: 0.6, dye: 'bone' });
    g.cyl(0.028, 0.026, 0.15, 6, { p: [0, 0, -0.03], r: X90, v: 0.18, dye: 'husk' }); g.sph(0.065, 8, 6, { p: [0, 0, -0.17], s: [1, 1, 1.25], c: A.vita.core, ink: 0.8 });
  },
  nettle(g) {           // three needles round a spark
    for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.52, c = Math.cos(a), s = Math.sin(a); g.sweep([[c * 0.03, s * 0.03, 0.06], [c * 0.085, s * 0.085, 0.22], [c * 0.06, s * 0.06, 0.5], [c * 0.012, s * 0.012, k ? 0.72 : 0.84]], (t) => 0.02 * (1 - t) + 0.003, { sides: 4, v: 0.95 }); }
    g.sph(0.038, 6, 4, { p: [0, 0, 0.24], s: [1, 1, 3], c: A.las.hot, ink: 0 }); g.sph(0.055, 7, 5, { p: [0, 0, 0.22], s: [0.9, 0.9, 1.7], c: A.las.core, ink: 0.6 });
    g.torus(0.085, 0.014, 4, 10, { p: [0, 0, 0.2], v: 0.6, dye: 'brass' });
    g.cyl(0.028, 0.028, 0.18, 6, { p: [0, 0, -0.03], r: X90, v: 0.18, dye: 'leather' }); g.cone(0.032, 0.09, 5, { p: [0, 0, -0.16], r: [-Math.PI / 2, 0, 0], v: 0.6, dye: 'brass' });
  },
  faultline(g) {        // a slab of bedrock on a haft, split, with light in the split
    g.cyl(0.036, 0.042, 1.3, 6, { p: [0, 0, 0.44], r: X90, v: 0.3, dye: 'wood' });
    g.at([0, -0.18, 0.94], [0, 0, 0], (g) => { g.dye = 'basalt'; g.ico(0.3, 0, { p: [0, 0, 0.12], s: [0.42, 1, 0.8], v: 0.42, sm: false }); g.ico(0.3, 0, { p: [0, -0.06, -0.17], s: [0.4, 1.05, 0.7], v: 0.3, sm: false }); });
    g.sweep([[0.0, 0.08, 0.93], [0.02, -0.1, 0.89], [-0.01, -0.26, 0.96], [0, -0.46, 0.9]], (t) => 0.05 - 0.02 * t, { sides: 4, flat: [2.9, 1], c: [A.gold.core, A.gold.hot], ink: 0 });
    g.cone(0.07, 0.22, 4, { p: [0, 0.17, 0.93], s: [0.6, 1, 1], v: 0.5, dye: 'basalt' });
    ribs(g, 3, 0.62, 0.74, () => 0.05, { dye: 'brass' }); g.cone(0.045, 0.1, 4, { p: [0, 0, -0.25], r: [-Math.PI / 2, 0, 0], v: 0.6 });
  },
  furnace(g) {          // an open jaw, with a fire banked in it
    g.cyl(0.034, 0.04, 1.3, 6, { p: [0, 0, 0.44], r: X90, v: 0.22, dye: 'husk' });
    for (const s of [-1, 1]) {
      g.sweep([[0, 0.02, 0.93 + s * 0.1], [0, -0.16, 0.93 + s * 0.27], [0, -0.36, 0.93 + s * 0.29], [0, -0.52, 0.93 + s * 0.12]], (t) => 0.075 * (1 - t) ** 0.7 + 0.008, { sides: 5, flat: [0.55, 1], v: 0.85 });
      g.cone(0.022, 0.09, 4, { p: [0, -0.27, 0.93 + s * 0.2], r: [-s * Math.PI / 2, 0, 0], v: 1, dye: 'bone' });
    }
    g.sph(0.13, 8, 6, { p: [0, -0.2, 0.93], s: [0.7, 1.1, 1], c: A.fire.mid, ink: 0.6 }); g.sph(0.085, 7, 5, { p: [0.03, -0.18, 0.95], s: [0.8, 1.1, 1], c: A.fire.hot, ink: 0 });
    g.cyl(0.07, 0.06, 0.2, 7, { p: [0, 0, 0.93], r: X90, v: 0.4, dye: 'brass' }); g.cone(0.05, 0.24, 4, { p: [0, 0.16, 0.93], v: 0.8 });
    ribs(g, 4, 0.5, 0.74, () => 0.045, { dye: 'bone' }); g.sph(0.045, 6, 4, { p: [0, 0, -0.24], c: A.fire.core });
  },
  ladle(g) {            // what the Most High dealt it out with, cut down to the length of an arm
    g.cyl(0.03, 0.036, 1.36, 7, { p: [0, 0, 0.42], r: X90, v: 0.5, dye: 'verdigris' }); ribs(g, 4, 0.44, 0.74, () => 0.044, { dye: 'brass' }); g.sweep([[0, 0, 1.04], [0, -0.06, 1.16], [0, -0.2, 1.14]], 0.032, { sides: 6, v: 0.7, dye: 'brass' });
    g.at([0, -0.34, 1.02], [Math.PI, 0, 0], (g) => { g.sph(0.27, 14, 8, { p: [0, 0.02, 0], s: [0.8, 0.72, 1], v: [0.4, 0.72], dye: 'sienna' }); g.cyl(0.235, 0.235, 0.05, 14, { p: [0, -0.1, 0], s: [0.8, 1, 1], c: DUSTY.core }); g.torus(0.25, 0.028, 5, 18, { p: [0, -0.11, 0], r: X90, s: [0.8, 1, 1], v: 0.8, dye: 'brass' }); });
    for (let i = 0; i < 3; i++) g.sph(0.024, 5, 4, { p: [0.05 - i * 0.05, -0.17 + i * 0.03, 0.84 + i * 0.06], c: DUSTY.hot, ink: 0 }); g.sph(0.055, 7, 5, { p: [0, 0, -0.27], v: 0.8, dye: 'brass' });
  },
  sight(g) {            // two needles of glass that will not lie quite one over the other, and an eye at the hilt
    for (const s of [-1, 1]) { blade(g, 0.1, s > 0 ? 0.86 : 0.74, (t) => 0.046 * (1 - t) ** 0.7 + 0.003, { n: 9, bend: (t) => s * (0.045 + 0.02 * Math.sin(t * Math.PI)), thick: 0.5, v: s > 0 ? 1 : 0.7 }); g.sweep([[s * 0.045, 0.02, 0.14], [s * 0.066, 0.022, 0.4], [s * 0.05, 0.012, 0.64]], (t) => 0.012 * (1 - t * 0.6), { sides: 4, c: [HIGH.mid, HIGH.core], ink: 0 }); }
    g.sph(0.075, 9, 7, { p: [0, 0, 0.06], s: [1.25, 0.8, 0.8], v: 0.9, dye: 'bone' }); g.sph(0.036, 7, 5, { p: [0, 0.045, 0.06], s: [1, 0.6, 1], c: HIGH.core, ink: 0 }); g.cyl(0.027, 0.026, 0.16, 6, { p: [0, 0, -0.05], r: X90, v: 0.2, dye: 'husk' }); g.sph(0.045, 7, 5, { p: [0, 0, -0.16], c: HIGH.mid, ink: 0.7 });
  },
  ramshead(g) {         // the brow of a Gatebreaker, small, on a haft: it opens what is shut
    g.cyl(0.036, 0.042, 1.3, 6, { p: [0, 0, 0.44], r: X90, v: 0.22, dye: 'husk' });
    g.sweep([[0, 0.12, 0.93], [0, -0.04, 0.93], [0, -0.22, 0.93], [0, -0.38, 0.93], [0, -0.46, 0.93]], (t) => 0.1 + 0.075 * Math.sin(t * Math.PI * 0.86) + (t > 0.9 ? -0.02 : 0), { sides: 8, flat: [0.62, 1.1], v: [0.62, 1.02], dye: 'bone', capA: true, capB: true });
    g.sweep([[0, 0.06, 0.93], [0, -0.2, 0.93], [0, -0.5, 0.93]], (t) => 0.05 - 0.012 * t, { sides: 5, flat: [3.1, 1], v: 1, dye: 'bone', capB: true, sm: false });
    for (const s of [-1, 1]) {
      g.sweep([[0, 0.06, 0.93 + s * 0.1], [0, 0.13, 0.93 + s * 0.24], [0, 0.05, 0.93 + s * 0.38], [0, -0.13, 0.93 + s * 0.42], [0, -0.3, 0.93 + s * 0.35], [0, -0.38, 0.93 + s * 0.23]], (t) => 0.058 * (1 - t) ** 0.7 + 0.006, { sides: 6, v: (t) => 0.3 + 0.4 * t, dye: 'husk', capA: true });
      for (const q of [-1, 1]) for (const k of [0, 1]) g.sweep([[q * 0.098, -0.06 - k * 0.12, 0.93 + s * 0.05], [q * 0.112, -0.1 - k * 0.12, 0.93 + s * 0.1], [q * 0.09, -0.11 - k * 0.12, 0.93 + s * 0.16]], (t) => 0.019 * Math.sin(Math.PI * (0.1 + 0.8 * t)), { sides: 4, c: [A.vita.mid, A.vita.hot], ink: 0 });
    }
    ribs(g, 3, 0.6, 0.72, () => 0.05, { dye: 'brass' }); g.torus(0.06, 0.016, 5, 10, { p: [0, 0, -0.26], c: A.vita.core, ink: 0.6 });
  },
  homeward(g) {         // two wings and a ring: it looks as if it wanted to turn round
    g.cyl(0.022, 0.026, 2.1, 6, { p: [0, 0, 0.3], r: X90, v: 0.8, dye: 'bone' });
    blade(g, 1.36, 1.9, (t) => 0.06 * Math.sin(Math.min(1, t * 1.6 + 0.3) * 1.57) * (1 - t) ** 0.5 + 0.003, { n: 7, thick: 0.4 });
    for (const s of [-1, 1]) g.sweep([[s * 0.03, 0, 1.42], [s * 0.19, 0, 1.33], [s * 0.21, 0, 1.12], [s * 0.1, 0, 0.98]], (t) => 0.03 * (1 - t) + 0.005, { sides: 4, v: 0.85, dye: 'brass' });
    g.torus(0.1, 0.022, 5, 14, { p: [0, 0, 1.2], c: A.gold.core, ink: 0.6 });
    for (const z of [0, 0.14]) g.cyl(0.032, 0.032, 0.03, 6, { p: [0, 0, z], r: X90, v: 0.14, ink: 0, dye: 'leather' });
    g.torus(0.075, 0.018, 5, 12, { p: [0, 0, -0.78], c: A.gold.core, ink: 0.6 });
  },
  thunderhead(g) {      // a fork, tuned
    g.cyl(0.026, 0.03, 2.0, 6, { p: [0, 0, 0.25], r: X90, v: 0.24, dye: 'husk' });
    for (const s of [-1, 1]) g.sweep([[0, 0, 1.18], [s * 0.1, 0, 1.3], [s * 0.095, 0, 1.6], [s * 0.05, 0, 1.92]], (t) => 0.034 * (1 - t * 0.75), { sides: 4, v: 1.0, capB: true });
    g.sweep([[0, 0, 1.24], [0.03, 0, 1.36], [-0.03, 0, 1.47], [0.02, 0, 1.6], [0, 0, 1.76]], (t) => 0.021 * (1 - t * 0.6), { sides: 4, c: [A.las.core, A.las.hot], ink: 0 });
    g.sph(0.05, 6, 4, { p: [0, 0, 1.24], c: A.las.core, ink: 0.7 });
    ribs(g, 4, 0.92, 1.12, (t) => 0.036 + t * 0.012, { dye: 'brass' }); for (const z of [0, 0.14]) g.cyl(0.034, 0.034, 0.03, 6, { p: [0, 0, z], r: X90, v: 0.14, ink: 0, dye: 'leather' });
    g.cone(0.04, 0.16, 4, { p: [0, 0, -0.83], r: [-Math.PI / 2, 0, 0], v: 0.6 });
  },
  goad(g) {             // one long tine to drive with, and a crook to hold with
    g.cyl(0.025, 0.029, 2.0, 6, { p: [0, 0, 0.25], r: X90, v: 0.3, dye: 'wood' });
    blade(g, 1.2, 1.94, (t) => 0.036 * (1 - t) ** 0.8 + 0.004, { n: 6, thick: 0.6, v: 1 });
    g.sweep([[0, 0, 1.14], [0.09, 0, 1.24], [0.2, 0, 1.4], [0.22, 0, 1.58], [0.12, 0, 1.68], [0.05, 0, 1.6]], (t) => 0.034 * (1 - t) ** 0.6 + 0.007, { sides: 5, v: 0.85, dye: 'brass' });
    g.sph(0.052, 7, 5, { p: [0.115, 0, 1.5], s: [1, 1, 1.3], c: A.brood.core, ink: 0.7 }); g.sph(0.03, 6, 4, { p: [0.115, 0.03, 1.5], s: [1, 1, 1.4], c: A.brood.hot, ink: 0 });
    g.sweep([[-0.03, 0, 1.18], [-0.1, 0, 1.1], [-0.08, -0.02, 0.96]], (t) => 0.02 * (1 - t) + 0.006, { sides: 4, v: 0.7, dye: 'fuchsia' }); g.sweep([[-0.03, 0, 1.12], [-0.12, 0.01, 1.0], [-0.11, 0, 0.84]], (t) => 0.018 * (1 - t) + 0.006, { sides: 4, v: 0.6, dye: 'fuchsia' });
    ribs(g, 3, 1.02, 1.16, () => 0.038, { dye: 'brass' }); for (const z of [0, 0.14]) g.cyl(0.034, 0.034, 0.03, 6, { p: [0, 0, z], r: X90, v: 0.14, ink: 0, dye: 'leather' });
    g.torus(0.06, 0.016, 5, 10, { p: [0, 0, -0.8], c: A.brood.core, ink: 0.6 });
  },
  swarm(g) {            // a comb: many small mouths, each with its own light
    BUILDERS.laser(g, A.gold, ['wood', 'brass', 'leather']);
    for (let k = 0; k < 6; k++) { const a = k * 1.047, c = Math.cos(a), s = Math.sin(a); g.cyl(0.04, 0.03, 0.2, 6, { p: [c * 0.085, 0.05 + s * 0.085, 0.8], r: X90, v: 0.4, dye: 'wood' }); g.sph(0.028, 5, 4, { p: [c * 0.085, 0.05 + s * 0.085, 0.91], c: A.gold.hot, ink: 0 }); }
  },
  prism(g) {            // a crystal held in claws where the barrel should be
    BUILDERS.laser(g, A.boon, ['iron', 'bone', 'husk']);
    g.octa(0.1, { p: [0, 0.05, 0.78], s: [1, 1, 2.4], c: [A.boon.mid, A.boon.hot], ink: 0.7 });
    for (let k = 0; k < 3; k++) { const a = k * 2.094 + 1.57, c = Math.cos(a), s = Math.sin(a); g.sweep([[c * 0.05, 0.05 + s * 0.05, 0.48], [c * 0.16, 0.05 + s * 0.16, 0.66], [c * 0.13, 0.05 + s * 0.13, 0.88], [c * 0.05, 0.05 + s * 0.05, 0.98]], (t) => 0.024 * (1 - t) + 0.005, { sides: 4, v: 0.85, dye: 'bone' }); }
  },
  verdict(g) {          // it has eaten something that is still burning
    BUILDERS.boltgun(g, A.fire, ['husk', 'brass', 'husk']);
    for (let k = 0; k < 4; k++) { const a = k * 1.571 + 0.785, c = Math.cos(a), s = Math.sin(a); g.sweep([[c * 0.12, 0.05 + s * 0.12, 0.14], [c * 0.19, 0.05 + s * 0.19, 0.4], [c * 0.15, 0.06 + s * 0.15, 0.7]], (t) => 0.024 * (1 - t * 0.6), { sides: 4, c: [A.fire.mid, A.fire.core], ink: 0.4 }); }
    g.sph(0.09, 7, 5, { p: [0, 0.06, 0.92], s: [1, 1, 0.4], c: A.fire.hot, ink: 0 });
  },
  stillness(g) {        // rings that never quite touch the barrel
    BUILDERS.boltgun(g, A.las, ['iron', 'chalk', 'husk']);
    for (let k = 0; k < 3; k++) g.torus(0.2 - k * 0.028, 0.017, 5, 14, { p: [0, 0.055, 0.28 + k * 0.24], r: [0.22 - k * 0.2, k * 0.16, 0], c: k === 1 ? A.las.hot : A.las.core, ink: 0.5 });
  },
};

// type: a weapon or item, or 'sword:emberglass' for an epic one (modelOf in weapons.js)
export function weaponModel(type) {
  const fn = EPIC[type.split(':')[1]] || BUILDERS[type];
  return fn ? build(type, fn) : null;
}
