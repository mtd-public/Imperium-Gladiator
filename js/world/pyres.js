// The great pyres: seven of them, one for each of the guardians of the Gyre. They stand before the Eye on the title picture
// (titleview.js), dark until their guardian has fallen, and about the rim of the Crown (crown.js), where the last fight is held.

import { THREE, Geo, MAT, glowSprite } from '../core/gfx.js';
import { standingFire } from '../core/sprites.js';
import { ACCENT } from '../config.js';
import { TAU } from '../core/util.js';

const HALF = Math.PI / 2, FRONT = Math.PI / 4;             // FRONT: the yaw of whoever faces the viewer
// how high the bowl's rim is over its foot, for h of the usual height, at size 1
const drums = (h) => Math.round(6 * h);
export const bowlAt = (h = 1) => 0.88 + drums(h) * 0.33 + 0.4;

// the stone and the brass of one, foot at (0, 0, 0). ember: only what glows in it while it burns
export function pyreShape(g, h = 1, ember = false) {
  const n = drums(h), T = 0.88 + n * 0.33 + 0.16, m = T / 3;
  if (ember) { for (let q = 0; q < 4; q++) { const a = ((q + 0.5) * TAU) / 4; g.box(0.14, 0.32, 0.12, { p: [Math.sin(a) * 0.45, 1.7 * m, Math.cos(a) * 0.45], r: [0, a, 0], c: [ACCENT.fire.deep, ACCENT.fire.core] }); } g.cyl(0.94, 0.94, 0.04, 16, { p: [0, T + 0.34, 0], c: [ACCENT.fire.deep, ACCENT.fire.mid] }); return; }
  g.cyl(1.16, 1.34, 0.34, 16, { p: [0, 0.17, 0], v: [0.12, 0.34] }); g.cyl(1.0, 1.0, 0.06, 16, { p: [0, 0.37, 0], v: 0.55, dye: 'brass' }); g.cyl(0.78, 0.96, 0.3, 16, { p: [0, 0.54, 0], v: [0.12, 0.3] });
  for (let i = 0; i < n; i++) { const y = 0.88 + i * 0.33, r = 0.46 - 0.12 * Math.sin(((i + 0.5) / n) * Math.PI); g.cyl(r, r * 0.8, 0.2, 10, { p: [0, y, 0], v: [0.12, 0.46], dye: 'iron' }); g.cyl(r * 0.62, r * 0.62, 0.16, 8, { p: [0, y + 0.16, 0], v: 0.08 }); }
  for (let q = 0; q < 4; q++) { const a = ((q + 0.5) * TAU) / 4, W = (r, y) => [Math.sin(a) * r, y * m, Math.cos(a) * r]; g.sweep([W(0.72, 0.6), W(0.62, 1.1), W(0.54, 1.7), W(0.56, 2.3), W(0.78, 2.72), W(1.02, 2.98)], 0.1, { sides: 6, v: [0.16, 0.42] }); }
  g.cyl(1.12, 0.5, 0.4, 16, { p: [0, T, 0], v: [0.16, 0.44], dye: 'brass' }); g.cyl(1.2, 1.2, 0.13, 16, { p: [0, T + 0.24, 0], v: 0.62, dye: 'brass' }); g.cyl(0.98, 0.98, 0.1, 16, { p: [0, T + 0.28, 0], v: 0.04 });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.cone(0.09, 0.34, 5, { p: [Math.sin(a) * 1.2, T + 0.42, Math.cos(a) * 1.2], r: [0.35, a, 0], v: 0.6, dye: 'brass' }); }
}

// ---------------------------------------------------------------- the seven of the title
const SIZE = 2.15, TALL = 0.5, LONG = 64, RISE = bowlAt(TALL) * SIZE, SMALL = 1.25 * SIZE * 1.5;          // SMALL: a fire
// where they stand on the screen: right and up from the middle of the pit in metres, and how far behind the gladiator. An arch, from the
// ground on the left over their head to the ground on the right; the middle one, the last, right under the Eye. On an upright screen it is narrower and higher: the lettering stands below.
const ARCH = {
  wide: [[-28.5, 31.5, 22], [-22, 43.5, 25], [-12.2, 52.5, 28], [0, 48.6, 24], [12.2, 52.5, 28], [22, 43.5, 25], [28.5, 31.5, 22]],
  tall: [[-17.2, 40.5, 20], [-13.6, 47.4, 24], [-8.6, 53.4, 28], [0, 47.6, 24], [8.6, 53.4, 28], [13.6, 47.4, 24], [17.2, 40.5, 20]],
};
const UP_Y = Math.sqrt(2 / 3), UP_G = 1 / Math.sqrt(3), S2 = Math.SQRT1_2;

export function makeSeven() {
  const group = new THREE.Group(), shape = (fn, o) => { const g = new Geo(o); fn(g); return g.build(); };
  const stone = shape((g) => {
    g.at([0, 0, 0], [0, FRONT, 0], (q) => pyreShape(q, TALL), SIZE);
    const h = LONG; g.cyl(1.5, 2.5, h, 14, { p: [0, -h / 2, 0], v: [0.02, 0.15] });
    for (let q = 0; q < 6; q++) { const a = (q * TAU) / 6; g.cyl(0.24, 0.3, h, 6, { p: [Math.sin(a) * 1.75, -h / 2, Math.cos(a) * 1.75], v: [0.03, 0.22] }); }
    for (let q = 0; q < 6; q++) g.torus(2.0, 0.24, 5, 18, { p: [0, -0.6 - q * 7.5, 0], r: [HALF, 0, 0], v: q ? 0.34 : 0.62, dye: 'brass' });
  }, { dye: 'spire', gloss: 0.5 }), glow = shape((g) => {
    g.at([0, 0, 0], [0, FRONT, 0], (q) => pyreShape(q, TALL, true), SIZE);
    for (let q = 0; q < 5; q++) g.box(0.3, 0.8, 0.2, { p: [1.35, -4 - q * 7.5, 1.35], r: [0, FRONT, 0], c: [ACCENT.fire.deep, ACCENT.fire.core] });
  }, { ink: 0 });
  const all = ARCH.wide.map(() => {
    const at = new THREE.Group(), body = new THREE.Mesh(stone, MAT.toon), ember = new THREE.Mesh(glow, MAT.toon), far = glowSprite(26, 0.3, ACCENT.fire.mid), near = glowSprite(12, 0.34, ACCENT.fire.core);
    far.position.set(2, RISE + 3, 2); near.position.set(2, RISE + 2, 2); body.castShadow = ember.castShadow = false; at.add(body, ember, far, near); group.add(at);
    return { at, ember, far, near, k: 0, want: 0, flame: { x: 0, y: 0, z: 0, s: SMALL, k: 0 }, ph: Math.random() * 100 };
  });
  const fire = standingFire(all.map((q) => q.flame)); fire.mesh.frustumCulled = false; group.add(fire.mesh);
  let shape0 = '', t = 0, moved = false;
  return {
    group, all,
    frame(tall) {
      const id = tall ? 'tall' : 'wide'; if (id === shape0) return; shape0 = id;
      ARCH[id].forEach(([r, up, u], i) => { const q = all[i], y = (up - u * UP_G) / UP_Y - RISE, k = (i === 3 ? 1.12 : 1) * (tall ? 0.78 : 1); q.at.position.set((r - u) * S2, y, (-r - u) * S2); q.at.scale.set(k, 1, k); q.flame.s = SMALL * (tall ? 0.8 : 1); q.flame.x = q.at.position.x; q.flame.z = q.at.position.z; q.flame.y = y + RISE + 0.06; });
      fire.place();
    },
    // as it is, without a show
    set(i, on) { const q = all[i]; q.want = q.k = on ? 1 : 0; q.flame.k = q.k; moved = true; },
    update(dt) {
      t += dt;
      for (const q of all) {
        if (q.k !== q.want) { q.k = q.want > q.k ? Math.min(q.want, q.k + dt * 0.9) : Math.max(q.want, q.k - dt * 1.4); moved = true; }
        // it leaps up, and settles
        const k = q.k < 1 ? q.k * (1 + 0.5 * Math.sin(q.k * Math.PI)) : 1; if (q.flame.k !== k) { q.flame.k = k; moved = true; }
        const f = 0.86 + 0.09 * Math.sin(t * 7.3 + q.ph) + 0.05 * Math.sin(t * 17.1 + q.ph * 2); q.ember.visible = q.far.visible = q.near.visible = q.k > 0.05; q.far.material.opacity = 0.3 * k * f; q.near.material.opacity = 0.34 * k * f;
      }
      if (moved) { moved = false; fire.place(); }
    },
  };
}
