// The caps of the Blight: grown out of the mire, and flat enough to stand on. There are four sizes of them,
// for one to stand on, for two, for three and for four. The pale ones are firm: they only give a little under whoever comes down on them. The
// dark ones stand on a thin stalk, and go down under any weight that stays. All of them are slick.

import { THREE, Geo } from '../core/gfx.js';
import { clamp, damp, makeRng, TAU } from '../core/util.js';
import { FLOORS, BASINS, CASKETS, floorAt } from './gyremap.js';

const PI = Math.PI;
export const GIVES = 1.5, DOWN = 0.42, UP = 0.6;               // so long a dark one bears a weight; how fast it goes down then, and comes up again

// Its skin, from the middle outwards and over the rim: a way to the underside. The rim is made of lobes, with a crease between each two.
const lobesOf = (r) => Math.round(4 + r * 3.4);
const skin = (r, turn) => {
  const n = lobesOf(r), lobe = (a) => 1 - (1 - Math.abs(Math.cos((a * n) / 2 + turn))) ** 3;
  return (u, a) => {
    const R = r * (0.975 + 0.055 * lobe(a)) + 0.07;
    if (u <= 0.8) { const q = u / 0.8; return [Math.cos(a) * q * (R - 0.2), 0.035 * Math.max(0, 1 - Math.abs(q - 0.93) / 0.14) - 0.03 * Math.max(0, 1 - q / 0.2), Math.sin(a) * q * (R - 0.2)]; }
    const q = ((u - 0.8) / 0.2) * PI * 0.62; return [Math.cos(a) * (R - 0.2 + 0.2 * Math.sin(q)), -0.22 * (1 - Math.cos(q)), Math.sin(a) * (R - 0.2 + 0.2 * Math.sin(q))];
  };
};
const ring = (u, a0 = 0, a1 = TAU, n = 13) => Array.from({ length: n }, (_, i) => [u, a0 + (a1 - a0) * (i / (n - 1))]);

function model(r, soft, seed) {
  const g = new Geo({ dye: 'cap', tex: 'flesh' }), rng = makeRng(seed), lobes = lobesOf(r), turn = 0, fn = skin(r, turn), main = soft ? 'ichor' : 'cap', from = g.count;
  g.shell(fn, [0.001, 0.07, 0.15, 0.27, 0.41, 0.55, 0.67, 0.745, 0.8, 0.86, 0.92, 1], lobes * (r > 2 ? 6 : 8), { v: 0.6, dye: main, sm: true, tol: 0.012 });
  // paler where it is oldest, and a flush along the edge
  g.paint((x, y, z) => { const d = Math.hypot(x, z) / r; if (y < -0.05) return soft ? [0.3, 'ichor'] : [0.42, 'gum']; return soft ? (d < 0.24 ? 0.2 : d < 0.62 ? 0.5 : 0.4) : d < 0.17 ? [0.5, 'gum'] : d < 0.5 ? 0.74 : d < 0.78 ? 0.64 : 0.52; }, from);
  // how it grew: rings that waver, and a crease between every two lobes
  for (const [u, h, v] of [[0.41, 0.028, 0.5], [0.625, 0.04, 0.42]]) g.ribbon(fn, ring(u, 0, TAU, 17).map(([q, a], i) => [q + (i % 16 ? 0.012 * Math.sin(i * 2.4 + seed) : 0), a]), (t) => h * (0.8 + 0.45 * Math.sin(t * TAU * 3 + seed)), { n: 54, v: soft ? v * 0.5 : v, dye: main });
  for (let i = 0; i < lobes; i++) {
    const a = ((2 * i + 1) * PI) / lobes, b = a + PI / lobes, deep = i % 2 ? 0.5 : 0.62;
    g.ribbon(fn, [[deep, a], [0.72, a], [0.86, a], [0.97, a]], (t) => 0.012 + 0.05 * t, { n: 8, v: soft ? 0.7 : 0.3, dye: soft ? 'gum' : 'gum' });
    if (!soft && i % 2) g.ribbon(fn, [[0.47, b], [0.54, b], [0.6, b]], (t) => 0.06 * Math.sin(t * PI) + 0.003, { n: 8, v: 0.12, dye: 'ichor', lift: 0.01 });          // a mouth, shut
  }
  // in the middle a mouth that is drawn shut; in the dark ones it stands open
  if (soft) for (const [q, v] of [[0.27, 0.32], [0.19, 0.18], [0.11, 0.05]]) g.cyl(r * q, r * q, 0.012, 22, { p: [0, 0.012 + (0.27 - q) * 0.05, 0], v, dye: 'ichor', ink: 0 });
  for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + seed; if (soft) g.ribbon(fn, [[0.24, a], [0.36, a + 0.1], [0.46, a + 0.02]], (t) => 0.05 * (1 - t) + 0.008, { n: 8, v: 0.66, dye: 'gum' }); else g.ribbon(fn, [[0.012, a], [0.07, a + 0.1], [0.14, a]], (t) => 0.02 + 0.016 * Math.sin(t * PI), { n: 7, v: 0.14, dye: 'ichor', lift: 0.012 }); }
  g.coarse((q) => q.cyl(r * (soft ? 0.24 : 0.16), r * (soft ? 0.24 : 0.16), 0.02, 12, { p: [0, 0.012, 0], v: soft ? 0.12 : 0.46, dye: soft ? 'ichor' : 'gum' }));
  // wet: two strokes of light on the side the light comes from
  for (const [u, a0, a1, h] of [[0.47, 2.1, 3.15, 0.055], [0.36, 2.35, 2.75, 0.035], [0.47, 3.3, 3.42, 0.04]]) g.ribbon(fn, ring(u, a0, a1, 7), (t) => h * Math.sin(PI * (0.08 + 0.84 * t)), { n: 14, v: 0.99, dye: 'chalk', lift: 0.013 });
  // under the rim
  if (soft) {
    const N = Math.round(12 + r * 8); g.shell((u, a) => { const q = r * (1.0 - 0.28 * u) * (1 + (Math.round((a / TAU) * N * 2) % 2 ? 0.035 : -0.035)); return [Math.cos(a) * q, -0.16 - 0.42 * u, Math.sin(a) * q]; }, [0, 0.4, 1], N * 2, { v: 0.4, dye: 'gum' });
    g.sweep([[0, -0.2, 0], [0.03, -0.9, 0.02], [-0.02, -1.7, 0.03], [0, -3.2, 0]], (t, i) => [0.4, 0.15, 0.13, 0.2][i] * (0.75 + r * 0.16), { sides: 8, v: 0.4, dye: 'gum' });
  } else {                               // a trumpet: folds run down together into the stalk
    const N = Math.round(10 + r * 9), foot = 0.24 + r * 0.17, drop = 1.05 + r * 0.24;
    g.shell((u, a) => { const k = (1 - u) ** 1.55, fold = Math.round((a / TAU) * N * 2) % 2 ? 1 : -1, q = foot + (r * 0.99 - foot) * k; return [Math.cos(a) * q * (1 + fold * 0.045 * (1 - 0.4 * u)), -0.2 - drop * u, Math.sin(a) * q * (1 + fold * 0.045 * (1 - 0.4 * u))]; }, [0, 0.12, 0.3, 0.52, 0.76, 1], N * 2, { v: [0.24, 0.66], dye: 'gum' });
    g.sweep([[0, -0.15 - drop, 0], [0, -1.0 - drop, 0], [0, -2.6 - drop, 0]], (t) => foot * (1.02 + 0.35 * t), { sides: 11, v: [0.4, 0.2], dye: 'ichor' });
    for (let i = 0; i < 2; i++) g.torus(foot * (1.12 + i * 0.05), 0.07, 6, 18, { p: [0, -0.3 - drop - i * 0.32, 0], r: [PI / 2, 0, 0], v: 0.5, dye: 'bone' });
  }
  return g.build();
}

const basinOf = (F) => BASINS.find((q) => q.id === F.in);
export function makeCaps(stuff) {
  const root = new THREE.Group(), list = [], made = new Map();
  for (const F of FLOORS) {
    if (!F.cap) continue; const [x, z, r] = F.D, key = r + '|' + !!F.sinks + '|' + (F.n % 2);
    if (!made.has(key)) made.set(key, model(r, !!F.sinks, 3 + made.size * 7));
    const m = new THREE.Mesh(made.get(key), stuff); m.castShadow = m.receiveShadow = true; m.position.set(x, F.y, z); root.add(m);
    const q = basinOf(F); list.push({ F, x, z, r, y: F.y, mesh: m, dip: 0, v: 0, held: 0, sunk: 0, deep: F.y - q.y + 0.55, lx: 0, lz: 0, fast: CASKETS.some((o) => Math.hypot(o.x - x, o.z - z) < r) });       // fast: a casket stands on it, and it does not give
  }
  const o = {
    root, list,
    of(x, z) { const F = floorAt(x, z); return F && F.cap ? list.find((c) => c.F === F) : null; },
    // somebody comes down on it, so heavy
    land(c, w = 1) { if (!c.fast) c.v += Math.min(2.4, 0.9 + w * 0.55) / (0.7 + c.r * 0.3); },
    // bodies: whoever may stand on one
    update(dt, bodies) {
      for (const c of list) {
        let on = false, lx = 0, lz = 0;
        for (const e of bodies) if (!e.asleep && Math.abs(e.x - c.x) < c.r && Math.abs(e.z - c.z) < c.r && e.grounded !== false && Math.abs(e.y - c.F.y) < 0.12 && Math.hypot(e.x - c.x, e.z - c.z) < c.r) { on = true; lx += (e.x - c.x) / c.r; lz += (e.z - c.z) / c.r; }
        if (c.F.sinks) { c.held = clamp(c.held + (on ? dt : -dt * 2), 0, GIVES + 0.2); c.sunk = clamp(c.sunk + (c.held > GIVES ? DOWN : on ? 0 : -UP) * dt, 0, c.deep); }
        c.v += (-70 * c.dip - 7 * c.v) * dt; c.dip = clamp(c.dip + c.v * dt, -0.12, 0.22); if (Math.abs(c.dip) + Math.abs(c.v) < 0.002 && !on) c.dip = c.v = 0;
        c.F.y = c.y - c.dip - c.sunk; c.lx = damp(c.lx, clamp(lx, -1, 1), 7, dt); c.lz = damp(c.lz, clamp(lz, -1, 1), 7, dt);
        c.mesh.position.y = c.F.y; if (!c.fast) c.mesh.rotation.set(c.lz * 0.03, 0, -c.lx * 0.03);
      }
    },
    still() { for (const c of list) { c.dip = c.v = c.held = c.sunk = c.lx = c.lz = 0; c.F.y = c.y; c.mesh.position.y = c.y; c.mesh.rotation.set(0, 0, 0); } },
  };
  return o;
}
