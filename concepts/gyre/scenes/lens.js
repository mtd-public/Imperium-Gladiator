// The Lens House, and the Oculist. Where the Eye was ground: a round grindery of black mosaic and porcelain, a wall of lenses,
// one shaft of borrowed daylight, and everything that can bend it.
import { scene, P, PI, TAU, FRONT, GAZE, GLASS, Pens, ACCENT } from '../stage.js';

const { hued, g8, stone, block, GOLD, soft } = Pens;
// A lens in a rim of brass, facing +Z. lit: [below, above]
export function lens(g, r, o = {}) {
  const lit = o.lit ?? [GLASS.deep, GLASS.core];
  g.sph(r, 18, 12, { p: o.p, r: o.r, s: [1, 1, o.thick ?? 0.2], c: lit, ink: 0.4 });
  g.at(o.p ?? [0, 0, 0], o.r, (g) => { g.torus(r, r * 0.09 + 0.02, 6, 20, { v: o.v ?? 0.6, dye: 'brass' }); g.sph(r * 0.16, 6, 5, { p: [-r * 0.4, r * 0.42, r * (o.thick ?? 0.2) * 0.8], s: [1.3, 0.8, 0.3], c: 0xffffff, ink: 0 }); if (o.studs) for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.box(0.09, 0.09, 0.16, { p: [Math.cos(a) * r * 1.07, Math.sin(a) * r * 1.07, 0], r: [0, 0, a], v: 0.75, dye: 'brass' }); } });
}
export const around = (g, R, a, fn, y = 0) => { const [x, z] = P(R * Math.sin(a), R * Math.cos(a)); g.at([x, y, z], [0, Math.atan2(-x, -z), 0], fn); };

export function floor(g, rng) {
  // tesserae: black, blue-black, a little mother-of-pearl
  for (let r = 0.9, k = 0; r < 12; r += 0.56, k++) { const n = Math.round(r * 9), o = rng() * TAU; for (let i = 0; i < n; i++) { const pale = k % 7 === 4, a0 = o + (i / n) * TAU, a1 = o + ((i + 1) / n) * TAU, v = pale ? 0.62 : 0.15 + 0.12 * rng(), h = pale ? ['#c8d4dc', '#d8ccd8', '#bcd4d0'][i % 3] : ['#28305c', '#1e2a44', '#3a3268', '#2c4a58'][rng.int(0, 3)]; g.fillStyle = hued(v * (0.9 + 0.2 * rng()), h, 1, 1.05); g.beginPath(); g.arc(0, 0, r + 0.5, a0 + 0.012, a1 - 0.03 / r); g.arc(0, 0, r, a1 - 0.03 / r, a0 + 0.012, true); g.fill(); } }
  // the drawing the Eye was made from: two arcs, the axis, and the rays that go through
  g.save(); g.rotate(-PI / 4);                                               // +x is to the right on the screen now, +y towards the viewer
  const line = (w, v, fn, hex = GOLD) => { for (const [o, k, q] of [[0.05, 0.1, w + 0.1], [0, v, w]]) { g.strokeStyle = hued(k, o ? '#0a0a18' : hex, 1, 1.15); g.lineWidth = q; g.save(); g.translate(o * 0.6, o); g.beginPath(); fn(); g.stroke(); g.restore(); } };
  line(0.17, 0.52, () => { g.arc(0, 0, 9.6, 0, TAU); }); line(0.06, 0.6, () => { g.arc(0, 0, 9.25, 0, TAU); }); line(0.13, 0.5, () => { g.arc(0, 0, 4.6, 0, TAU); });
  for (let i = 0; i < 72; i++) { const a = (i / 72) * TAU, l = i % 6 ? 0.22 : 0.5; line(i % 6 ? 0.035 : 0.08, 0.6, () => { g.moveTo(Math.cos(a) * 9.2, Math.sin(a) * 9.2); g.lineTo(Math.cos(a) * (9.2 - l), Math.sin(a) * (9.2 - l)); }); }
  line(0.15, 0.62, () => { g.moveTo(0, -4.6); g.quadraticCurveTo(2.4, 0, 0, 4.6); g.quadraticCurveTo(-2.4, 0, 0, -4.6); }, '#a8dce4');
  for (const y of [-3.2, -1.6, 0, 1.6, 3.2]) line(0.05, 0.66, () => { g.moveTo(-9.2, y); g.lineTo(0, y); g.lineTo(7.4, 0); g.lineTo(9.2, -y * 0.25); }, '#8cc4d8');
  g.restore();
  for (let i = 0; i < 46; i++) { const a = rng() * TAU, r = 3 + rng() * 8, x = Math.cos(a) * r, y = Math.sin(a) * r, s = rng.range(0.06, 0.2), t = rng() * TAU; g.fillStyle = g8(0.02, 0.6); g.beginPath(); g.moveTo(x + 0.05, y + s + 0.05); g.lineTo(x + s + 0.05, y - s * 0.4); g.lineTo(x - s * 0.6, y - s + 0.04); g.fill(); g.fillStyle = hued(0.86, '#c8f0f4', 1, 1); g.beginPath(); g.moveTo(x + Math.cos(t) * s, y + Math.sin(t) * s); g.lineTo(x + Math.cos(t + 2) * s, y + Math.sin(t + 2) * s); g.lineTo(x + Math.cos(t + 3.6) * s * 0.7, y + Math.sin(t + 3.6) * s * 0.7); g.fill(); }       // splinters
}

function room(S) {
  S.floor(floor, { r: 11.8, dye: 'stone', dark: 0.62, under: '#07070f' });
  // the wall: seven bays between pilasters of porcelain, a lens as tall as a man in each, drawers of smaller ones under it
  S.model((g) => {
    for (let i = -3; i <= 3; i++) around(g, 12.3, i * 0.415, (g) => {
      g.box(5.2, 9, 0.7, { p: [0, 4.5, -0.5], v: [0.1, 0.24], dye: 'abyss' });
      g.box(5.2, 0.5, 1.0, { p: [0, 0.25, -0.2], v: 0.3, dye: 'porcelain' }); g.box(5.2, 0.16, 0.9, { p: [0, 2.35, -0.1], v: 0.5, dye: 'brass' }); g.box(5.2, 0.5, 1.1, { p: [0, 7.9, -0.2], v: [0.4, 0.66], dye: 'porcelain' }); g.box(5.2, 0.12, 1.2, { p: [0, 7.6, -0.2], v: 0.62, dye: 'brass' });
      for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) { const on = (i * 7 + r * 5 + c * 3 + 40) % 4; g.box(0.62, 0.5, 0.2, { p: [-1.85 + c * 0.74, 0.78 + r * 0.56, 0.05], v: 0.36, dye: 'wood' }); g.sph(0.17, 8, 6, { p: [-1.85 + c * 0.74, 0.78 + r * 0.56, 0.17], s: [1, 1, 0.3], c: on ? [GLASS.deep, on > 2 ? GLASS.core : GLASS.mid] : [0x1a2050, 0x3c4c84] }); }
      if (i % 2 === 0) { g.torus(1.95, 0.24, 8, 28, { p: [0, 4.95, 0.05], v: [0.3, 0.66], dye: 'brass' }); lens(g, 1.72, { p: [0, 4.95, 0.05], thick: 0.16, lit: i ? [0x1c3c6c, 0x86c8d8] : [0x2a5a88, 0xc8f0f4], studs: true }); for (const a of [0.7, 2.44, 3.84, 5.58]) g.beam([Math.cos(a) * 2.1, 4.95 + Math.sin(a) * 2.1, 0], [Math.cos(a) * 2.9, 4.95 + Math.sin(a) * 2.6, -0.1], 0.18, 0.18, { v: 0.5, dye: 'brass' }); }
      else for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { const q = 0.44 + 0.1 * ((r + c) % 3); lens(g, q, { p: [-1.45 + c * 1.45, 3.25 + r * 1.5, 0.05], lit: (r * 3 + c + i) % 4 === 0 ? [0x5a86a0, 0xe6ffff] : [0x1c2c60, 0x5e9cb8] }); }
      for (const s of [-1, 1]) { g.cyl(0.3, 0.36, 7.4, 10, { p: [s * 2.55, 4, 0.25], v: [0.5, 0.86], dye: 'porcelain' }); g.cyl(0.46, 0.34, 0.34, 10, { p: [s * 2.55, 7.4, 0.25], v: 0.62, dye: 'brass' }); g.cyl(0.4, 0.5, 0.4, 10, { p: [s * 2.55, 0.5, 0.25], v: 0.6, dye: 'brass' }); g.torus(0.37, 0.05, 5, 12, { p: [s * 2.55, 2.4, 0.25], r: [PI / 2, 0, 0], v: 0.66, dye: 'brass' }); }
    });
  }, { dye: 'porcelain', gloss: 0.4 });
  // the great glass: a barrel as thick as a cart, let down out of the dark on chains
  const A = P(10.4, 8.2), B = P(7.0, 5.0);
  S.model((g) => {
    const a = [A[0], 11.5, A[1]], b = [B[0], 6.6, B[1]], L = (t) => a.map((q, i) => q + (b[i] - q) * t);
    g.seg(L(0), L(0.62), 1.15, 1.0, 16, { v: [0.24, 0.4], dye: 'abyss' }); g.seg(L(0.6), L(0.9), 0.84, 0.76, 16, { v: 0.62, dye: 'porcelain' }); for (const t of [0.05, 0.3, 0.6, 0.88]) g.seg(L(t), L(t + 0.035), t < 0.6 ? 1.24 : 0.98, t < 0.6 ? 1.24 : 0.98, 16, { v: 0.62, dye: 'brass' });
    g.seg(L(0.92), L(0.95), 0.72, 0.72, 16, { c: [0xe8ffff, 0xffffff] });
    for (const t of [0.12, 0.7]) g.seg(L(t), [L(t)[0], 14, L(t)[2]], 0.06, 0.06, 5, { v: 0.4, dye: 'iron' });
  }, { dye: 'brass', gloss: 0.7 });
  // three mirrors on wheels, and the stone the glass is ground on
  for (const [r, u, t] of [[-8.6, -0.6, 0.75], [8.9, 0.6, -0.8], [-7.4, -6.2, 0.4]]) { const [x, z] = P(r, u); S.shade(x, z, 1.3, 0.8);
    S.model((g) => g.at([x, 0, z], [0, FRONT + t, 0], (g) => {
      for (const s of [-1, 1]) { g.beam([s * 1.0, 0.2, 0.55], [s * 0.98, 2.2, 0], 0.13, 0.13, { v: 0.5 }); g.beam([s * 1.0, 0.2, -0.55], [s * 0.98, 2.2, 0], 0.13, 0.13, { v: 0.4 }); for (const q of [-0.55, 0.55]) g.cyl(0.2, 0.2, 0.1, 10, { p: [s * 1.0, 0.2, q], r: [0, 0, PI / 2], v: 0.3, dye: 'iron' }); }
      g.at([0, 2.25, 0], [-0.12, 0, 0], (g) => { g.sph(1, 20, 14, { s: [0.86, 1.62, 0.07], c: [0x24386c, 0xd4f4f8] }); g.torus(1, 0.1, 6, 26, { s: [0.92, 1.68, 1.2], v: 0.64 }); g.box(0.13, 1.7, 0.05, { p: [-0.26, 0.24, 0.08], r: [0, 0, -0.35], c: 0xffffff }); g.octa(0.24, { p: [0, 1.86, 0], v: 0.8 }); });
    }), { dye: 'brass', gloss: 0.7 }); }
  { const [x, z] = P(-7.0, 6.0); S.model((g) => g.at([x, 0, z], [0, FRONT + 0.6, 0], (g) => { g.box(3.2, 1.0, 1.9, { p: [0, 0.5, 0], v: [0.4, 0.7], dye: 'porcelain' }); g.box(2.8, 0.1, 1.5, { p: [0, 1.0, 0], c: [GLASS.deep, GLASS.mid] }); g.cyl(1.25, 1.25, 0.46, 22, { p: [0, 1.75, 0], r: [PI / 2, 0, 0], v: 0.5, dye: 'stone' }); g.cyl(0.4, 0.4, 0.62, 12, { p: [0, 1.75, 0], r: [PI / 2, 0, 0], v: 0.6, dye: 'brass' }); for (const s of [-1, 1]) g.beam([s * 0.1, 1.75, s * 0.75], [s * 0.7, 0.9, s * 0.8], 0.2, 0.2, { v: 0.5, dye: 'brass' }); lens(g, 0.62, { p: [1.5, 1.45, 0.4], r: [0, 0.6, 0.3] }); }), { gloss: 0.4 }); }
  // the light: down the barrel, onto a prism, and out of it in as many colours as there are
  const pr = P(5.3, -1.0), top = [B[0], 6.4, B[1]];
  S.model((g) => g.at([pr[0], 0, pr[1]], [0, FRONT + 0.2, 0], (g) => { g.cyl(0.34, 0.6, 0.5, 8, { p: [0, 0.25, 0], v: 0.5 }); g.cyl(0.1, 0.14, 1.2, 8, { p: [0, 1.0, 0], v: 0.6 }); g.cyl(0.5, 0.3, 0.2, 8, { p: [0, 1.65, 0], v: 0.66 }); g.cyl(0.62, 0.62, 1.7, 3, { p: [0, 2.15, 0], r: [0, 0, PI / 2], c: [0x7cc4d4, 0xf4ffff] }); }), { dye: 'brass', gloss: 0.8 });
  S.shade(pr[0], pr[1], 0.9); S.ray(top, [pr[0], 2.2, pr[1]], 1.1, 0.8, 0xdcecff, 0.42, 0.62); S.glow(pr[0], 2.2, pr[1], 4.4, 0.6, 0xd8f0ff); S.light(pr[0], 2.4, pr[1], { r: 9, power: 1.2, color: 0xcfe8ff });
  ['#ff5a4c', '#ffa23c', '#ffe45c', '#5ce48c', '#4cc4ff', '#6a7cff', '#c06cff'].forEach((c, i) => { const [x, z] = P(1.5 + i * 1.12, -8.6 + i * 0.3 + Math.abs(i - 2) * 0.12); S.ray([pr[0], 2.1, pr[1]], [x, 0.05, z], 0.16, 1.05, c, 0.4, 0.36, { order: 4 }); });
  for (const i of [-2, 0, 2]) { const [x, z] = P(11.6 * Math.sin(i * 0.415), 11.6 * Math.cos(i * 0.415)); S.glow(x, 4.95, z, i ? 5 : 6.5, i ? 0.22 : 0.4, 0x9cdcec); }
  S.light(...(([x, z]) => [x, 5, z])(P(0, 10.6)), { r: 12, power: 1.0, color: 0xa8d8e8 });
}

// The Oculist: a porcelain mask behind a wall of trial lenses, three pairs of arms, a gown over the legs of an instrument stand.
export function oculist(g) {
  const limb = (pts, r0, r1, o) => g.sweep(pts, (t) => r0 + (r1 - r0) * t, { sides: 8, capA: true, capB: true, ...o });
  for (let i = 0; i < 3; i++) g.at([0, 0, 0], [0, (i / 3) * TAU + PI / 3 * 0 + PI, 0], (g) => { g.seg([0, 2.1, 0.2], [0, 1.1, 1.05], 0.13, 0.11, 8, { v: 0.66 }); g.seg([0, 1.15, 1.0], [0, 0.12, 1.75], 0.08, 0.06, 8, { v: 0.5 }); g.sph(0.17, 8, 6, { p: [0, 1.1, 1.05], v: 0.74 }); g.sph(0.2, 8, 6, { p: [0, 0.1, 1.78], s: [1, 0.5, 1.3], v: 0.4 }); });
  // the gown, pleated, open over the stand; and an apron of white over it
  const gown = (u, a) => { const k = Math.min(1, Math.max(0, u) / 0.55), r = 1.32 - 0.92 * Math.pow(k, 0.7) + (u > 0.55 ? 0.5 * Math.sin((u - 0.55) / 0.45 * PI * 0.82) : 0), f = 1 + 0.075 * Math.sin(a * 13) * (1 - k); return [Math.sin(a) * r * f, 0.72 + u * 3.5 + 0.12 * Math.sin(a * 13) * (1 - k), Math.cos(a) * r * f * (u > 0.5 ? 0.72 : 0.9)]; };
  g.shell(gown, [0, 0.07, 0.16, 0.28, 0.4, 0.52, 0.62, 0.72, 0.82, 0.92, 1], 39, { v: [0.2, 0.42], dye: 'indigo' });
  g.ribbon(gown, [[0.02, 0], [0.3, 0], [0.55, 0], [0.86, 0]], (t) => 0.62 - 0.42 * Math.sin(t * PI * 0.75), { n: 16, across: 4, lift: 0.035, v: [0.62, 0.92], dye: 'porcelain' });
  g.torus(0.5, 0.07, 6, 18, { p: [0, 2.68, 0], r: [PI / 2, 0, 0], s: [1, 0.8, 1.6], v: 0.6 });
  for (let i = 0; i < 9; i++) { const a = -1.5 + i * 0.375; g.at([Math.sin(a) * 0.62, 2.2 - (i % 2) * 0.24, Math.cos(a) * 0.52], [0, a, 0], (g) => { g.seg([0, 0.45, -0.1], [0, 0.12, 0], 0.012, 0.012, 4, { v: 0.6, ink: 0.3 }); lens(g, 0.13, { lit: i % 3 ? [GLASS.deep, GLASS.core] : [0x5a3c94, 0xd8b4f4] }); }); }
  g.sweep([[0, 3.9, 0], [0, 4.2, 0.04], [0, 4.5, 0.16]], 0.13, { sides: 8, v: 0.72, dye: 'porcelain' }); g.cyl(0.52, 0.3, 0.42, 14, { p: [0, 4.0, -0.03], v: [0.4, 0.72], dye: 'brass' });
  // the head: a mask with no mouth, and in front of it two wheels of lenses and one long eye
  g.at([0, 4.82, 0.26], [0.16, 0, 0], (g) => {
    g.sph(0.42, 14, 10, { s: [0.84, 1.14, 0.9], v: [0.7, 0.95], dye: 'porcelain' }); g.sph(0.44, 12, 8, { p: [0, 0.12, -0.1], s: [0.92, 1.1, 0.9], v: 0.16, dye: 'indigo' });
    for (const s of [-1, 1]) { g.at([s * 0.62, 0.02, 0.42], [0, s * 0.1, 0], (g) => { g.cyl(0.56, 0.56, 0.14, 20, { r: [PI / 2, 0, 0], v: 0.36, dye: 'iron' }); g.torus(0.56, 0.05, 6, 22, { p: [0, 0, 0.06], v: 0.7 }); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; g.sph(0.12, 8, 6, { p: [Math.cos(a) * 0.39, Math.sin(a) * 0.39, 0.09], s: [1, 1, 0.35], c: [[GLASS.deep, GLASS.core], [0x7c3c50, 0xffb0a0], [GLASS.mid, GLASS.hot], [0x4c3c94, 0xc8b4ff]][i % 4] }); } g.sph(0.12, 8, 6, { p: [0, 0, 0.1], v: 0.8 }); }); }
    g.cyl(0.33, 0.36, 0.34, 16, { p: [0, 0.02, 0.56], r: [PI / 2, 0, 0], v: 0.6 }); g.cyl(0.26, 0.28, 0.34, 16, { p: [0, 0.02, 0.86], r: [PI / 2, 0, 0], v: 0.3, dye: 'iron' }); g.torus(0.28, 0.05, 6, 18, { p: [0, 0.02, 1.02], v: 0.8 }); g.sph(0.25, 14, 10, { p: [0, 0.02, 1.0], s: [1, 1, 0.5], c: [GAZE.mid, GAZE.hot] }); g.sph(0.1, 8, 6, { p: [0, 0.02, 1.12], s: [1, 1, 0.4], c: 0x061028 });
    g.box(1.5, 0.08, 0.1, { p: [0, 0.6, 0.42], v: 0.7 }); for (const x of [-0.5, 0, 0.5]) g.seg([x, 0.6, 0.42], [x, 0.85 + (x ? 0 : 0.18), 0.42], 0.03, 0.02, 5, { v: 0.7 });
  });
  // the wheel of the great lenses, behind it all
  g.at([0, 4.35, -0.62], [-0.08, 0, 0.2], (g) => { g.torus(1.72, 0.075, 6, 40, { v: 0.66 }); g.torus(1.3, 0.035, 5, 36, { v: 0.5 }); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; g.beam([Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0], [Math.cos(a) * 1.7, Math.sin(a) * 1.7, 0], 0.05, 0.05, { v: 0.5 }); g.at([Math.cos(a) * 1.86, Math.sin(a) * 1.86, 0.03], null, (g) => lens(g, 0.4 + 0.07 * (i % 3), { lit: [[0x23507c, 0xc4f4f8], [0x4c3c94, 0xdcc4ff], [0x2a6c8c, 0xf4ffff]][i % 3], studs: false })); } });
  // three pairs of arms: one holds the light, one the glass, one the work
  const arm = (s, sh, el, wr, fn) => { limb([sh, sh.map((q, i) => (q + el[i]) / 2 + (i === 1 ? 0.03 : 0)), el], 0.19, 0.17, { v: [0.32, 0.42], dye: 'indigo' }); g.sph(0.15, 8, 6, { p: el, v: 0.72 }); limb([el, wr], 0.085, 0.06, { v: 0.84, dye: 'porcelain' }); g.at(wr, null, (g) => { g.sph(0.09, 8, 6, { v: 0.72 }); fn(g); }); };
  const claw = (g, yaw, pitch) => g.at([0, 0, 0], [pitch, yaw, 0], (g) => { for (const a of [-0.5, 0, 0.5]) { g.seg([0, 0, 0.03], [Math.sin(a) * 0.24, 0.05, 0.26], 0.03, 0.025, 5, { v: 0.84, dye: 'porcelain' }); g.seg([Math.sin(a) * 0.24, 0.05, 0.26], [Math.sin(a) * 0.2, -0.08, 0.44], 0.025, 0.012, 5, { v: 0.84, dye: 'porcelain' }); } });
  for (const s of [-1, 1]) {
    arm(s, [s * 0.4, 3.72, -0.05], [s * 1.35, 4.1, 0.1], [s * 1.75, 5.15, 0.55], (g) => { claw(g, 0, -1.2); g.seg([0, 0, 0.1], [s * 0.06, 0.6, 0.2], 0.03, 0.03, 6, { v: 0.7 }); lens(g, 0.52, { p: [s * 0.1, 1.05, 0.22], r: [0.1, 0, 0], lit: [0x2a6c8c, 0xf0ffff], studs: true }); });
    arm(s, [s * 0.42, 3.42, 0.1], [s * 1.25, 2.75, 0.6], [s * 1.2, 2.95, 1.65], (g) => { claw(g, 0, 0); if (s > 0) g.at([0, 0, 0.35], [0.3, 0, 0], (g) => { g.seg([0, 0, -0.5], [0, 0, 1.3], 0.035, 0.03, 6, { v: 0.66 }); g.cone(0.07, 0.7, 6, { p: [0, 0, 1.6], r: [PI / 2, 0, 0], v: 0.9, dye: 'iron' }); }); else lens(g, 0.42, { p: [0, 0.1, 0.72], r: [0, 0.25, 0], lit: [0x4c3c94, 0xe8d4ff], studs: true }); });
    arm(s, [s * 0.36, 3.12, 0.16], [s * 0.72, 2.35, 0.62], [s * 0.26, 2.42, 1.0], (g) => claw(g, -s * 0.9, -0.2));
  }
  g.sph(0.24, 12, 10, { p: [0, 2.56, 1.14], v: [0.7, 0.98], dye: 'bone' }); g.sph(0.13, 10, 8, { p: [0, 2.6, 1.3], s: [1, 1, 0.5], c: [GAZE.mid, GAZE.core] }); g.sph(0.055, 6, 5, { p: [0, 2.61, 1.36], c: 0x061028 });      // the work
}

scene('lens', {
  mood: 'lens', dim: 0.62, lamp: 0.34, view: 17, at: [0, 1.6, 1.5], hero: [-3.4, -4.6, -PI / 2 + 0.55 - PI / 4 + 0.4, 'aim', 0], arm: 'spear', lampAt: [-1, -1],
  build(S) {
    room(S); const [x, z] = P(-0.6, 3.0); S.shade(x, z, 2.8, 2.3);
    S.inked((g) => g.at([x, 0, z], [0, FRONT - 0.32, 0], oculist, 1.42), { ink: 0.03, dye: 'brass', gloss: 0.6 });
    // what it looks at burns: through one lens of its own, on a stand, and on to the floor
    const e = P(-1.05, 1.35), m = P(-2.5, -1.9), f = P(-4.2, -7.0), h = [e[0], 6.85, e[1]], k = [m[0], 2.3, m[1]];
    S.glow(h[0], h[1], h[2], 3, 0.8, GAZE.mid); S.ray(h, k, 0.34, 0.62, GAZE.core, 0.9, 0.7); S.ray(k, [f[0], 0.05, f[1]], 0.62, 1.5, GAZE.hot, 0.95, 0.55); S.glow(f[0], 0.3, f[1], 4.6, 0.8, GAZE.mid); S.pool(f[0], f[1], 1.9, 0.9, GAZE.core); S.light(f[0], 0.8, f[1], { r: 6, power: 1.6, color: GAZE.core });
    S.model((g) => g.at([m[0], 0, m[1]], [0, FRONT - 0.25, 0], (g) => { g.cyl(0.2, 0.42, 0.2, 8, { p: [0, 0.1, 0], v: 0.5 }); g.cyl(0.05, 0.06, 1.5, 6, { p: [0, 0.8, 0], v: 0.6 }); lens(g, 0.72, { p: [0, 2.3, 0], r: [0.4, 0, 0], lit: [GAZE.mid, 0xffffff], studs: true }); }), { dye: 'brass', gloss: 0.7 }); S.shade(m[0], m[1], 0.6);
  },
});
