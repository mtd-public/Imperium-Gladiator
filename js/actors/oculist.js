// The Projectionist, who makes what the crowd sees: a mask with no mouth, two wheels of lenses before it, one long eye, three pairs of
// arms and three legs. All of it faces +z and stands on y = 0. What they do is in game/projectionist.js.

import { THREE, MAT, Geo } from '../core/gfx.js';
import { TAU } from '../core/util.js';
import { GAZE } from '../world/gyrethings.js';
import { GLASS, lens } from '../world/spire.js';

const PI = Math.PI, HALF = PI / 2, S = 1.42;
export const EYE_Y = 4.86 * S, EYE_Z = 1.25 * S;                  // where the light leaves them

const DRAW = {
  gown(g) {
    const gown = (u, a) => { const k = Math.min(1, Math.max(0, u) / 0.55), r = 1.32 - 0.92 * Math.pow(k, 0.7) + (u > 0.55 ? 0.5 * Math.sin((u - 0.55) / 0.45 * PI * 0.82) : 0), f = 1 + 0.075 * Math.sin(a * 13) * (1 - k); return [Math.sin(a) * r * f, 0.72 + u * 3.5 + 0.12 * Math.sin(a * 13) * (1 - k), Math.cos(a) * r * f * (u > 0.5 ? 0.72 : 0.9)]; };
    g.shell(gown, [0, 0.07, 0.16, 0.28, 0.4, 0.52, 0.62, 0.72, 0.82, 0.92, 1], 39, { v: [0.2, 0.42], dye: 'indigo' });
    g.ribbon(gown, [[0.02, 0], [0.3, 0], [0.55, 0], [0.86, 0]], (t) => 0.62 - 0.42 * Math.sin(t * PI * 0.75), { n: 16, across: 4, lift: 0.035, v: [0.62, 0.92], dye: 'porcelain' });
    g.torus(0.5, 0.07, 6, 18, { p: [0, 2.68, 0], r: [HALF, 0, 0], s: [1, 0.8, 1.6], v: 0.6 });
    for (let i = 0; i < 9; i++) { const a = -1.5 + i * 0.375; g.at([Math.sin(a) * 0.62, 2.2 - (i % 2) * 0.24, Math.cos(a) * 0.52], [0, a, 0], (g) => { g.seg([0, 0.45, -0.1], [0, 0.12, 0], 0.012, 0.012, 4, { v: 0.6, ink: 0.3 }); lens(g, 0.13, { lit: i % 3 ? [GLASS.deep, GLASS.core] : [0x5a3c94, 0xd8b4f4] }); }); }
    g.sweep([[0, 3.9, 0], [0, 4.2, 0.04], [0, 4.5, 0.16]], 0.13, { sides: 8, v: 0.72, dye: 'porcelain' }); g.cyl(0.52, 0.3, 0.42, 14, { p: [0, 4.0, -0.03], v: [0.4, 0.72], dye: 'brass' });
  },
  leg(g) { g.seg([0, 2.1, 0.2], [0, 1.1, 1.05], 0.13, 0.11, 8, { v: 0.66 }); g.seg([0, 1.15, 1.0], [0, 0.12, 1.75], 0.08, 0.06, 8, { v: 0.5 }); g.sph(0.17, 8, 6, { p: [0, 1.1, 1.05], v: 0.74 }); g.sph(0.2, 8, 6, { p: [0, 0.1, 1.78], s: [1, 0.5, 1.3], v: 0.4 }); },
  // about the neck, at (0, 4.82, 0.26)
  head(g) {
    g.at([0, 0, 0], [0.16, 0, 0], (g) => {
      g.sph(0.42, 14, 10, { s: [0.84, 1.14, 0.9], v: [0.7, 0.95], dye: 'porcelain' }); g.sph(0.44, 12, 8, { p: [0, 0.12, -0.1], s: [0.92, 1.1, 0.9], v: 0.16, dye: 'indigo' });
      for (const s of [-1, 1]) g.at([s * 0.62, 0.02, 0.42], [0, s * 0.1, 0], (g) => { g.cyl(0.56, 0.56, 0.14, 20, { r: [HALF, 0, 0], v: 0.36, dye: 'iron' }); g.torus(0.56, 0.05, 6, 22, { p: [0, 0, 0.06], v: 0.7 }); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; g.sph(0.12, 8, 6, { p: [Math.cos(a) * 0.39, Math.sin(a) * 0.39, 0.09], s: [1, 1, 0.35], c: [[GLASS.deep, GLASS.core], [0x7c3c50, 0xffb0a0], [GLASS.mid, GLASS.hot], [0x4c3c94, 0xc8b4ff]][i % 4] }); } g.sph(0.12, 8, 6, { p: [0, 0, 0.1], v: 0.8 }); });
      g.cyl(0.33, 0.36, 0.34, 16, { p: [0, 0.02, 0.56], r: [HALF, 0, 0], v: 0.6 }); g.cyl(0.26, 0.28, 0.34, 16, { p: [0, 0.02, 0.86], r: [HALF, 0, 0], v: 0.3, dye: 'iron' }); g.torus(0.28, 0.05, 6, 18, { p: [0, 0.02, 1.02], v: 0.8 }); g.sph(0.25, 14, 10, { p: [0, 0.02, 1.0], s: [1, 1, 0.5], c: [GAZE.mid, GAZE.hot] }); g.sph(0.1, 8, 6, { p: [0, 0.02, 1.12], s: [1, 1, 0.4], c: 0x061028 });
      g.box(1.5, 0.08, 0.1, { p: [0, 0.6, 0.42], v: 0.7 }); for (const x of [-0.5, 0, 0.5]) g.seg([x, 0.6, 0.42], [x, 0.85 + (x ? 0 : 0.18), 0.42], 0.03, 0.02, 5, { v: 0.7 });
    });
  },
  // the wheel of the great lenses, behind it all; about its own middle
  wheel(g) { g.torus(1.72, 0.075, 6, 40, { v: 0.66 }); g.torus(1.3, 0.035, 5, 36, { v: 0.5 }); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; g.beam([Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0], [Math.cos(a) * 1.7, Math.sin(a) * 1.7, 0], 0.05, 0.05, { v: 0.5 }); g.at([Math.cos(a) * 1.86, Math.sin(a) * 1.86, 0.03], null, (g) => lens(g, 0.4 + 0.07 * (i % 3), { lit: [[0x23507c, 0xc4f4f8], [0x4c3c94, 0xdcc4ff], [0x2a6c8c, 0xf4ffff]][i % 3] })); } },
};
// three pairs of arms: one holds the light, one the glass, one the work. Each pair swings about the shoulders
const limb = (g, pts, r0, r1, o) => g.sweep(pts, (t) => r0 + (r1 - r0) * t, { sides: 8, capA: true, capB: true, ...o });
const arm = (g, sh, el, wr, fn) => { limb(g, [sh, sh.map((q, i) => (q + el[i]) / 2 + (i === 1 ? 0.03 : 0)), el], 0.19, 0.17, { v: [0.32, 0.42], dye: 'indigo' }); g.sph(0.15, 8, 6, { p: el, v: 0.72 }); limb(g, [el, wr], 0.085, 0.06, { v: 0.84, dye: 'porcelain' }); g.at(wr, null, (g) => { g.sph(0.09, 8, 6, { v: 0.72 }); fn(g); }); };
const claw = (g, yaw, pitch) => g.at([0, 0, 0], [pitch, yaw, 0], (g) => { for (const a of [-0.5, 0, 0.5]) { g.seg([0, 0, 0.03], [Math.sin(a) * 0.24, 0.05, 0.26], 0.03, 0.025, 5, { v: 0.84, dye: 'porcelain' }); g.seg([Math.sin(a) * 0.24, 0.05, 0.26], [Math.sin(a) * 0.2, -0.08, 0.44], 0.025, 0.012, 5, { v: 0.84, dye: 'porcelain' }); } });
for (const s of [-1, 1]) {
  DRAW['high' + s] = (g) => arm(g, [s * 0.4, 0, -0.05], [s * 1.35, 0.38, 0.1], [s * 1.75, 1.43, 0.55], (g) => { claw(g, 0, -1.2); g.seg([0, 0, 0.1], [s * 0.06, 0.6, 0.2], 0.03, 0.03, 6, { v: 0.7 }); lens(g, 0.52, { p: [s * 0.1, 1.05, 0.22], r: [0.1, 0, 0], lit: [0x2a6c8c, 0xf0ffff], studs: true }); });
  DRAW['work' + s] = (g) => arm(g, [s * 0.42, -0.3, 0.1], [s * 1.25, -0.97, 0.6], [s * 1.2, -0.77, 1.65], (g) => { claw(g, 0, 0); if (s > 0) g.at([0, 0, 0.35], [0.3, 0, 0], (g) => { g.seg([0, 0, -0.5], [0, 0, 1.3], 0.035, 0.03, 6, { v: 0.66 }); g.cone(0.07, 0.7, 6, { p: [0, 0, 1.6], r: [HALF, 0, 0], v: 0.9, dye: 'iron' }); }); else lens(g, 0.42, { p: [0, 0.1, 0.72], r: [0, 0.25, 0], lit: [0x4c3c94, 0xe8d4ff], studs: true }); });
  DRAW['low' + s] = (g) => arm(g, [s * 0.36, -0.6, 0.16], [s * 0.72, -1.37, 0.62], [s * 0.26, -1.3, 1.0], (g) => claw(g, -s * 0.9, -0.2));
}
const cache = {}, part = (name) => { const geo = (cache[name] ??= (() => { const g = new Geo({ ink: 0.03, dye: 'brass', gloss: 0.6 }); DRAW[name](g); return g.build(); })()), m = new THREE.Mesh(geo, MAT.toon); m.castShadow = true; m.userData.sharedGeo = true; return m; };

export function makeOculist() {
  const root = new THREE.Group(), hull = new THREE.Group(), gown = part('gown'), head = part('head'), wheel = part('wheel'), arms = {}, legs = [0, 1, 2].map((i) => { const m = part('leg'); m.rotation.y = (i / 3) * TAU + PI; root.add(m); return m; });
  root.scale.setScalar(S); head.position.set(0, 4.82, 0.26); wheel.position.set(0, 4.35, -0.62); wheel.rotation.x = -0.08; hull.add(gown, head, wheel); root.add(hull); for (const k of ['high', 'work', 'low']) for (const s of [-1, 1]) { const m = arms[k + s] = part(k + s); m.position.y = 3.72; hull.add(m); }
  return { root, hull, head, wheel, arms, legs, meshes: [gown, head, wheel, ...legs, ...Object.values(arms)] };
}
