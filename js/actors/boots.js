// The Spiked Boots: iron soles with a ring of spikes, and a cuff of them above, worn over whatever the gladiator has on their
// feet. Bound to the same bones as the figure (humanoid.js), like the power armour. The points keep their shine until they are blunt.

import { Geo } from '../core/gfx.js';
import { ACCENT } from '../config.js';
import { lerp } from '../core/util.js';
import { boneIndex, bonePos, brawn } from './rig.js';

const PI = Math.PI, A = ACCENT.steel, IRON = { dye: 'iron', v: 0.3 }, BRASS = { dye: 'brass', v: 0.62 }, POINT = { c: [A.mid, A.hot] };
const cache = new WeakMap();

// a spike of length l standing on p, leaning out along the way (x, z), k of the way from upright to flat
const spike = (g, p, x, z, k, r, l) => { const n = Math.hypot(x, z) || 1, a = k * PI / 2, dx = (x / n) * Math.sin(a), dz = (z / n) * Math.sin(a), dy = Math.cos(a); g.seg(p, [p[0] + dx * l, p[1] + dy * l, p[2] + dz * l], r, 0.004, 5, { ...POINT, ink: 0.7, sm: false }); };

export function bootLayer(table) {
  let geo = cache.get(table);
  if (geo) return geo;
  const I = boneIndex(table), B = bonePos(table), g = new Geo({ ink: 0.02, smooth: true, skin: true, gloss: 0.9, dye: 'iron' });
  for (const s of [-1, 1]) {
    const S = s < 0 ? 'R' : 'L', k = B['shin' + S], f = B['foot' + S];
    g.on(I['foot' + S], f, () => g.at([0, 0, 0], [0, s * 0.16, 0], () => {
      g.loft([[0, -0.028, -0.125, 0.082, 1.05, 0.66], [0, -0.03, 0.0, 0.092, 1.05, 0.6], [0, -0.042, 0.13, 0.092, 1.05, 0.5], [0, -0.05, 0.245, 0.066, 1.05, 0.44]], { n: 8, sides: 9, ...IRON, capA: true, capB: true });
      g.box(0.2, 0.03, 0.4, { p: [0, -0.078, 0.06], ...BRASS, sm: false });
      // a ring of them round the sole, three claws before, a spur behind
      for (const t of [-1, 1]) for (const [z, l] of [[-0.09, 0.13], [0.045, 0.15], [0.175, 0.13]]) spike(g, [t * 0.082, -0.05, z], t, 0.12, 0.92, 0.03, l);
      for (const t of [-1, 0, 1]) spike(g, [t * 0.05, -0.05, 0.27 - Math.abs(t) * 0.015], t * 0.42, 1, 0.92, 0.032, t ? 0.15 : 0.19);
      spike(g, [0, -0.035, -0.17], 0, -1, 0.86, 0.034, 0.19);
      // and under it, that only a jump shows
      for (const [x, z] of [[-0.05, -0.1], [0.05, -0.1], [0, 0.03], [-0.055, 0.15], [0.055, 0.15]]) g.cone(0.028, 0.1, 5, { p: [x, -0.13, z], r: [PI, 0, 0], ...POINT, ink: 0.6, sm: false });
    }));
    const at = (n) => [lerp(k[0], f[0], n), lerp(k[1], f[1], n), lerp(k[2], f[2], n)], c = at(0.72), t = at(0.5);
    g.loft([[...at(0.52), 0.098], [...at(0.7), 0.102], [...at(0.94), 0.09]], { n: 4, sides: 10, ...IRON, bone: I['shin' + S], capA: true, capB: true });
    for (const n of [0.53, 0.92]) g.torus(0.1, 0.02, 5, 14, { p: at(n), r: [PI / 2, 0, 0], ...BRASS, bone: I['shin' + S] });
    g.on(I['shin' + S], [0, 0, 0], () => { for (let i = 0; i < 6; i++) { const a = (i + 0.5) * PI / 3; spike(g, [c[0] + Math.sin(a) * 0.092, c[1], c[2] + Math.cos(a) * 0.092], Math.sin(a), Math.cos(a), 0.86, 0.027, 0.13); } spike(g, [t[0], t[1] + 0.02, t[2] + 0.085], 0, 1, 0.62, 0.032, 0.17); });
  }
  cache.set(table, geo = brawn(g, table).build());
  return geo;
}
