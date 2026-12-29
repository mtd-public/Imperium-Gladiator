// The Hollow Choir, and the Cantor. Where the roar of the crowd is made: the arena over your head has been empty for years.
// Black marble and red, a wall of pipes, stone mouths, bells, and one organist who has grown into the bench.
import { scene, P, PI, TAU, FRONT, Pens, ACCENT, THREE } from '../stage.js';
import { around } from './lens.js';

const { hued, g8, stone, block, GOLD } = Pens;
function floor(g, rng) {
  // rings of dark marble, each a wave that has gone out from the middle; every third one red
  for (let r = 1.5, k = 0; r < 12; r += 1.05, k++) { const n = Math.round(r * 3.4) + 3, o = k * 0.37; for (let i = 0; i < n; i++) stone(g, rng, block(rng, r, r + 1.05, o + (i / n) * TAU, o + ((i + 1) / n) * TAU, 0.035), (k % 3 === 1 ? 0.24 : 0.17) * rng.range(0.85, 1.2), k % 3 === 1 ? ['#8c2430', 1.15] : [['#4a3440', 0.9], ['#3c2c3c', 0.9], ['#54404a', 0.8]][rng.int(0, 2)], 1); }
  const ring = (r, w, v, hex) => { g.strokeStyle = g8(0.03, 0.9); g.lineWidth = w + 0.12; g.beginPath(); g.arc(0.03, 0.04, r, 0, TAU); g.stroke(); g.strokeStyle = hued(v, hex, 1, 1.15); g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); };
  for (const r of [2.55, 5.7, 8.85]) { ring(r, 0.15, 0.5, GOLD); ring(r + 0.24, 0.04, 0.62, GOLD); }
  // a stave between two of them, and what is sung
  for (let i = 0; i < 5; i++) ring(6.35 + i * 0.4, 0.045, 0.6, '#d8c49c');
  for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU + 0.05, r = 6.35 + ((i * 7) % 9) * 0.2, x = Math.cos(a) * r, y = Math.sin(a) * r; g.save(); g.translate(x, y); g.rotate(a + PI / 2); g.fillStyle = hued(0.8, '#f0dcb0', 1, 1); g.beginPath(); if (i % 3) g.rect(-0.14, -0.1, 0.28, 0.2); else { g.moveTo(0, -0.19); g.lineTo(0.17, 0); g.lineTo(0, 0.19); g.lineTo(-0.17, 0); } g.fill(); if (i % 2) g.fillRect(0.1, -0.75, 0.045, 0.75); g.restore(); }
  // the mouths in the floor: the wind of the bellows comes up here
  for (const [x, y, r] of VENTS.map(([r, u, q]) => [...P(r, u), q])) { for (const [k, v, h] of [[1.32, 0.05, '#100810'], [1.24, 0.52, GOLD], [1.08, 0.2, GOLD], [1.0, 0.02, '#000000']]) { g.fillStyle = hued(v, h, 1, 1.1); g.beginPath(); g.arc(x, y, r * k, 0, TAU); g.fill(); } g.strokeStyle = hued(0.36, GOLD, 1, 1.1); g.lineWidth = 0.09; for (let i = -2; i <= 2; i++) { const h = Math.sqrt(1 - (i / 3) ** 2) * r; g.beginPath(); g.moveTo(x + (i / 3) * r, y - h); g.lineTo(x + (i / 3) * r, y + h); g.stroke(); } }
}
const VENTS = [[-6.6, -1.6, 1.15], [5.9, -4.6, 1.15], [-2.0, -8.2, 1.0], [7.4, 2.6, 1.0]];

// a pipe of the organ, its mouth to the front
const pipe = (g, x, z, r, h, o = {}) => { g.cone(r, r * 2.2, 10, { p: [x, r * 1.1, z], r: [PI, 0, 0], v: 0.4, dye: o.dye }); g.cyl(r, r, h, 12, { p: [x, r * 2.2 + h / 2, z], v: o.v ?? [0.4, 0.74], dye: o.dye }); g.cyl(r * 1.1, r * 1.1, 0.12, 12, { p: [x, r * 2.2 + h, z], v: 0.8, dye: o.dye }); g.box(r * 1.15, r * 0.95, 0.06, { p: [x, r * 3.0, z + r * 0.93], v: 0.02 }); g.box(r * 1.3, 0.07, 0.12, { p: [x, r * 3.5, z + r * 0.95], v: 0.85, dye: o.dye }); };

// a singer of stone: a head as high as a man, thrown back, all mouth
function singer(g, k = 1, lit = 0) {
  g.sph(1, 16, 12, { p: [0, 1.5, 0], s: [0.86, 1.18, 0.94], v: [0.34, 0.76] }); g.cyl(0.62, 1.05, 1.1, 12, { p: [0, 0.4, -0.05], v: [0.2, 0.5] }); g.cyl(1.3, 1.45, 0.3, 14, { p: [0, 0.0, 0], v: [0.2, 0.5], dye: 'wall' });
  g.sph(0.44, 14, 10, { p: [0, 1.12, 0.72], s: [0.86, 1.25, 0.45], v: 0.02 }); g.torus(0.44, 0.1, 6, 18, { p: [0, 1.12, 0.8], s: [0.9, 1.28, 1], v: 0.7 }); if (lit) g.sph(0.3, 10, 8, { p: [0, 1.0, 0.82], s: [0.8, 1.1, 0.3], c: [ACCENT.fire.mid, 0x7c1c14] });
  for (const s of [-1, 1]) { g.sph(0.2, 8, 6, { p: [s * 0.36, 1.86, 0.72], s: [1.1, 0.42, 0.4], r: [0, 0, s * -0.35], v: 0.05 }); g.box(0.5, 0.12, 0.2, { p: [s * 0.36, 2.02, 0.76], r: [0, 0, s * -0.4], v: 0.72 }); g.sweep([[s * 0.3, 1.6, 0.86], [s * 0.42, 1.2, 0.86], [s * 0.36, 0.7, 0.74]], 0.04, { sides: 4, v: 0.3 }); }
  g.cone(0.14, 0.44, 5, { p: [0, 1.66, 0.96], r: [-0.2, 0, 0], v: 0.72 });
}
const bell = (g, r, o = {}) => { const at = (u, a) => { const q = r * (0.42 + 0.2 * u + 0.42 * Math.pow(u, 4)); return [Math.sin(-a) * q, -u * r * 1.75, Math.cos(a) * q]; }; g.shell(at, [0, 0.15, 0.4, 0.65, 0.82, 0.93, 1], 18, { v: [0.62, 0.36] }); g.sph(r * 0.44, 10, 6, { v: 0.6, s: [1, 0.5, 1] }); g.torus(r * 1.03, r * 0.06, 5, 20, { p: [0, -r * 1.74, 0], r: [PI / 2, 0, 0], v: 0.8 }); g.torus(r * 0.66, r * 0.035, 5, 18, { p: [0, -r * 1.05, 0], r: [PI / 2, 0, 0], v: 0.7 }); g.sph(r * 0.2, 8, 6, { p: [0, -r * 1.85, 0], v: 0.3, dye: 'iron' }); g.torus(r * 0.18, r * 0.06, 5, 10, { p: [0, r * 0.3, 0], v: 0.5 }); };

function room(S) {
  S.floor(floor, { r: 11.8, dye: 'wall', dark: 0.6, under: '#0c060c', seed: 9 });
  S.model((g) => {
    for (let i = -3; i <= 3; i++) around(g, 12.3, i * 0.415, (g) => {
      g.box(5.2, 9.5, 0.6, { p: [0, 4.75, -0.9], v: [0.08, 0.2], dye: 'crimson' }); g.box(5.2, 1.5, 0.9, { p: [0, 0.75, -0.3], v: [0.22, 0.4], dye: 'wood' }); g.box(5.2, 0.16, 1.1, { p: [0, 1.55, -0.3], v: 0.66 });
      for (const x of [-1.7, 0, 1.7]) { g.box(1.2, 0.9, 0.1, { p: [x, 0.78, 0.18], v: 0.16, dye: 'crimson' }); g.box(1.3, 0.06, 0.14, { p: [x, 1.26, 0.18], v: 0.6 }); g.box(1.3, 0.06, 0.14, { p: [x, 0.3, 0.18], v: 0.5 }); }
      const n = 7; for (let k = 0; k < n; k++) { const q = Math.abs(k - 3) / 3, tall = i % 2 === 0 ? 1 - q * 0.45 : 0.55 + q * 0.4; g.at([(k - 3) * 0.68, 1.6, -0.25 + (k % 2) * 0.14], null, (g) => pipe(g, 0, 0, 0.29 - (i % 2 === 0 ? q : 1 - q) * 0.06, 6.6 * tall, { dye: (k + i) % 5 === 0 ? 'bone' : 'brass', v: (k + i) % 5 === 0 ? [0.5, 0.86] : [0.34, 0.7] })); }
      for (const s of [-1, 1]) { g.box(0.42, 8.6, 0.7, { p: [s * 2.58, 4.3, 0.1], v: [0.14, 0.3], dye: 'wood' }); g.box(0.5, 0.2, 0.84, { p: [s * 2.58, 8.6, 0.1], v: 0.66 }); g.sph(0.24, 8, 6, { p: [s * 2.58, 8.9, 0.1], v: 0.74 }); }
      g.sweep([[-2.6, 7.4, 0.5], [-1.3, 6.5, 0.62], [0, 6.2, 0.66], [1.3, 6.5, 0.62], [2.6, 7.4, 0.5]], 0.26, { sides: 6, flat: [1.6, 0.45], v: 0.34, dye: 'crimson' });
    });
  }, { dye: 'brass', gloss: 0.5 });
  for (const [r, u, t, k, lit] of [[-9.2, 1.8, 0.95, 1.12, 1], [9.4, -0.8, -0.95, 1.12, 1], [-8.4, -5.0, 0.75, 0.86, 0]]) { const [x, z] = P(r, u); S.shade(x, z, 2 * k, 1.8 * k); S.model((g) => g.at([x, 0.12, z], [-0.0, FRONT + t, 0], (g) => singer(g, k, lit), k * 1.25), { dye: 'chalk' }); if (lit) S.light(x, 2, z, { r: 6, power: 1.2 }); }
  // bells, let down on ropes of red
  for (const [r, u, y, k] of [[-5.6, 5.2, 7.4, 1.15], [6.0, 5.8, 8.0, 1.35], [8.8, 3.0, 6.2, 0.8], [-8.6, 4.4, 6.4, 0.72]]) { const [x, z] = P(r, u); S.model((g) => g.at([x, y, z], [0, FRONT, r > 0 ? 0.16 : -0.12], (g) => { bell(g, k); g.seg([0, k * 0.4, 0], [0, 9, 0], 0.07, 0.07, 5, { v: 0.4, dye: 'crimson' }); }), { dye: 'brass', gloss: 0.8, smooth: true }); S.shade(x, z, k * 1.3); }
  // candles, by the hundred, in the lee of the mouths
  for (const [r, u] of [[-7.2, 3.6], [7.2, 4.6], [-6.4, -7.0], [8.6, -4.4]]) { const [x, z] = P(r, u); S.model((g) => { for (let i = 0; i < 9; i++) { const a = i * 2.4, q = 0.24 * Math.sqrt(i), h = 0.35 + ((i * 5) % 7) * 0.09; g.cyl(0.09, 0.1, h, 6, { p: [x + Math.cos(a) * q, h / 2, z + Math.sin(a) * q], v: [0.6, 0.9], dye: 'bone' }); g.cone(0.06, 0.2, 5, { p: [x + Math.cos(a) * q, h + 0.1, z + Math.sin(a) * q], c: [ACCENT.fire.mid, ACCENT.fire.hot] }); } }); S.glow(x, 0.8, z, 3.2, 0.42, ACCENT.fire.mid); S.light(x, 1, z, { r: 6.5, power: 1.1 }); }
}

// The Cantor: what is left of an organist, a console wrapped round them like a chariot, the pipes in their own back, and for
// a face the bell of a horn.
export function cantor(g) {
  // the bench on its runners
  for (const s of [-1, 1]) { g.sweep([[s * 1.25, 0.7, 1.6], [s * 1.3, 0.2, 1.3], [s * 1.3, 0.12, 0], [s * 1.3, 0.2, -1.2], [s * 1.25, 0.8, -1.6]], 0.13, { sides: 6, v: 0.56, capA: true, capB: true }); g.sph(0.22, 8, 6, { p: [s * 1.25, 0.8, 1.66], v: 0.7 }); }
  g.box(2.5, 0.8, 1.5, { p: [0, 0.75, -0.35], v: [0.16, 0.34], dye: 'wood' }); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) g.box(0.08, 0.6, 0.34, { p: [s * 1.27, 0.75, -0.8 + i * 0.45], v: 0.6 });
  // the manuals: three tiers of ivory bent round the player
  for (let t = 0; t < 3; t++) { const r = 1.28 + t * 0.3 - t * 0.02, y = 1.72 - t * 0.0 + t * 0.26; for (let i = 0; i < 19; i++) { const a = -1.45 + (i / 18) * 2.9; g.box(0.17, 0.09, 0.34, { p: [Math.sin(a) * r, y, Math.cos(a) * r], r: [0.12, a, 0], v: i % 5 === 1 || i % 5 === 3 ? 0.1 : [0.7, 0.95], dye: 'bone', ink: 0.5 }); } g.sweep(Array.from({ length: 13 }, (_, i) => { const a = -1.55 + (i / 12) * 3.1; return [Math.sin(a) * (r + 0.02), y - 0.16, Math.cos(a) * (r + 0.02)]; }), 0.13, { sides: 5, v: 0.3, dye: 'wood', capA: true, capB: true }); }
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) g.sph(0.08, 6, 5, { p: [Math.sin(s * (1.62)) * (1.4 + i * 0.16), 1.62 + i * 0.16, 0.05 + 0.05 * i], v: 0.92, dye: 'bone' });
  g.sweep([[-0.7, 0.9, 1.75], [0, 0.72, 1.98], [0.7, 0.9, 1.75]], 0.2, { sides: 6, flat: [1.5, 0.5], v: 0.4 }); for (let i = -2; i <= 2; i++) g.cyl(0.1, 0.1, 0.9 - Math.abs(i) * 0.12, 8, { p: [i * 0.42, 1.05, 1.86 - Math.abs(i) * 0.1], v: [0.4, 0.74] });
  // the body, grown in at the waist
  const robe = (u, a) => { const q = u < 0.35 ? 0.92 - u * 1.0 : 0.57 + 0.34 * Math.sin((u - 0.35) / 0.65 * PI * 0.8), f = 1 + 0.06 * Math.sin(a * 11) * (1 - u); return [Math.sin(a) * q * f, 1.0 + u * 2.35, Math.cos(a) * q * f * 0.74]; };
  g.shell(robe, [0, 0.12, 0.25, 0.38, 0.52, 0.66, 0.8, 0.92, 1], 33, { v: [0.18, 0.4], dye: 'crimson' }); g.ribbon(robe, [[0.1, 0], [0.5, 0], [0.97, 0]], 0.15, { n: 12, across: 2, lift: 0.03, v: 0.82, dye: 'chalk' });
  for (let i = 0; i < 5; i++) g.sweep([[-0.52 + i * 0.03, 2.2 + i * 0.22, 0.42 - i * 0.01], [0, 2.1 + i * 0.22, 0.66], [0.52 - i * 0.03, 2.2 + i * 0.22, 0.42 - i * 0.01]], 0.035, { sides: 5, v: 0.72 });
  g.shell((u, a) => { const q = 0.96 - u * 0.62; return [Math.sin(a) * q * 1.12, 3.02 + u * 0.62, Math.cos(a) * q * 0.72]; }, [0, 0.12, 0.5, 1], 20, { v: [0.62, 0.9], dye: 'chalk' }); g.torus(0.36, 0.1, 6, 18, { p: [0, 3.66, 0.02], r: [PI / 2, 0, 0], v: 0.7 });
  // the head: a horn
  g.at([0, 3.95, 0.08], [0.22, 0, 0], (g) => {
    g.sph(0.3, 12, 8, { p: [0, 0.06, -0.12], s: [1, 1.15, 1], v: 0.24, dye: 'wood' }); const horn = (u, a) => { const q = 0.17 + 0.66 * Math.pow(u, 2.6), pet = 1 + (u > 0.8 ? 0.06 * Math.abs(Math.sin(a * 4)) : 0); return [Math.sin(a) * q * pet, 0.1 + Math.cos(a) * q * pet, -0.02 + u * 0.9]; };
    g.shell(horn, [0, 0.25, 0.5, 0.7, 0.85, 0.95, 1], 24, { v: [0.46, 0.8] }); g.shell((u, a) => { const p = horn(1 - u, -a); return [p[0] * 0.97, 0.1 + (p[1] - 0.1) * 0.97, p[2] - 0.0]; }, [0, 0.05, 0.15, 0.3, 0.5, 0.8], 24, { v: 0.3, dye: 'crimson', ink: 0 }); g.sph(0.26, 10, 8, { p: [0, 0.1, 0.42], s: [1, 1, 0.5], c: [ACCENT.fire.deep, ACCENT.fire.mid], ink: 0 }); g.sph(0.12, 8, 6, { p: [0, 0.1, 0.56], s: [1, 1, 0.5], c: ACCENT.fire.hot, ink: 0 });
    g.torus(0.86, 0.045, 5, 28, { p: [0, 0.1, 0.88], v: 0.85 });
  });
  // the pipes: a peacock's fan, tallest in the middle
  for (let i = -5; i <= 5; i++) { const a = i * 0.2, h = 3.5 - Math.abs(i) * 0.27; g.at([Math.sin(a) * 0.5, 2.5, -0.62 - Math.abs(i) * 0.03], [0, 0, -a], (g) => pipe(g, 0, 0, 0.2 - Math.abs(i) * 0.008, h, { dye: i % 3 === 0 ? 'bone' : 'brass' })); }
  g.sweep(Array.from({ length: 11 }, (_, i) => { const a = -1.1 + i * 0.22; return [Math.sin(a) * 2.35, 2.5 + Math.cos(a) * 2.35, -0.42]; }), 0.1, { sides: 5, v: 0.34, dye: 'wood' });
  // four arms: two that play, one that conducts, one that swings a bell
  const arm = (sh, el, wr, fn) => { g.sweep([sh, [(sh[0] + el[0]) / 2, (sh[1] + el[1]) / 2 - 0.02, (sh[2] + el[2]) / 2], el], (t) => 0.21 + 0.05 * t, { sides: 8, v: [0.3, 0.4], dye: 'crimson', capA: true, capB: true }); g.sweep([el, wr], (t) => 0.12 - 0.04 * t, { sides: 7, v: 0.6, dye: 'pallor', capB: true }); g.torus(0.16, 0.05, 5, 10, { p: el, v: 0.7 }); g.at(wr, null, (g) => { g.sph(0.12, 8, 6, { s: [1, 0.7, 1.2], v: 0.62, dye: 'pallor' }); fn(g); }); };
  const fingers = (g) => { for (let k = -2; k <= 2; k++) { g.seg([k * 0.045, 0, 0.08], [k * 0.12, 0.05, 0.27], 0.028, 0.022, 5, { v: 0.66, dye: 'pallor' }); g.seg([k * 0.12, 0.05, 0.27], [k * 0.13, -0.12, 0.38], 0.022, 0.012, 5, { v: 0.66, dye: 'pallor' }); } };
  arm([-0.66, 3.2, 0.1], [-1.05, 2.45, 0.35], [-0.78, 2.14, 1.0], fingers); arm([0.6, 3.05, 0.16], [0.98, 2.4, 0.42], [0.62, 2.16, 1.1], fingers);
  arm([0.7, 3.3, 0.02], [1.55, 3.55, 0.25], [1.85, 4.4, 0.7], (g) => { g.seg([0, -0.25, 0.02], [0.12, 1.15, 0.24], 0.035, 0.015, 5, { v: 0.95, dye: 'bone' }); g.sph(0.07, 6, 5, { p: [0, -0.27, 0.02], v: 0.7 }); });
  arm([-0.72, 3.3, 0.02], [-1.65, 3.3, 0.2], [-2.0, 3.95, 0.75], (g) => { g.seg([0, 0.35, 0], [-0.04, -0.3, 0.02], 0.045, 0.045, 6, { v: 0.5, dye: 'wood' }); g.at([-0.05, -0.45, 0.03], [0.2, 0, -0.25], (g) => bell(g, 0.46)); });
}

scene('choir', {
  mood: 'choir', dim: 0.6, lamp: 0.34, view: 17, at: [0, 1.6, 1.5], hero: [-3.6, -4.4, -PI / 4 - 0.2, 'idle', 0], arm: 'sword', lampAt: [0, 0],
  build(S) {
    room(S); const [x, z] = P(0.2, 3.0); S.shade(x, z, 3.2, 2.9); S.light(...(([a, b]) => [a, 4.4, b])(P(0.6, 0.6)), { r: 8, power: 1.5 }); S.glow(...(([a, b]) => [a, 5.9, b])(P(0.2, 0.9)), 3.2, 0.5, ACCENT.fire.mid);
    S.inked((g) => g.at([x, 0, z], [0, FRONT - 0.22, 0], cantor, 1.36), { ink: 0.03, dye: 'brass', gloss: 0.6 });
    // the beat, going out over the floor; and a mouth in the floor that answers it
    const m = P(-0.3, 0.8);
    S.each.push(() => {}); for (const [r, k] of [[2.6, 0.95], [4.7, 0.7], [6.9, 0.42]]) { const q = new THREE.Mesh(new THREE.RingGeometry(r - 0.17 * k, r + 0.05, 72, 1, 0, TAU), MAT_TELE(k)); q.rotation.x = -PI / 2; q.position.set(m[0], 0.07, m[1]); q.renderOrder = 1.03; S.add(q); }
    for (const [i, k] of [[0, 1], [1, 1], [2, 0.35]]) { const [r, u, q] = VENTS[i], [a, b] = P(r, u); S.ray([a, 0.05, b], [a, 7 * k, b], q * 1.7, q * 2.3, 0xffd8a0, 0.55 * k, 0, { order: 5 }); S.pool(a, b, q * 1.5, 0.7 * k, 0xffb060); if (k === 1) { S.light(a, 1, b, { r: 5, power: 1.3 }); S.model((g) => { for (let n = 0; n < 7; n++) { const t = n / 7, w = n * 2.1; g.box(0.12, 0.05, 0.2, { p: [a + Math.cos(w) * q * (0.4 + t * 0.5), 0.7 + t * 5, b + Math.sin(w) * q * (0.4 + t * 0.5)], r: [w, w * 2, 0], c: ACCENT.fire.hot }); } }); } }
  },
});
import { MAT } from '../stage.js';
const MAT_TELE = (k) => MAT.tele(0.75 * k, 0xffc070);
