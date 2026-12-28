// The flip-books of the 64-bit picture: fire, blasts, smoke, flashes. Thirty-two texels square, a handful of pages each, painted
// here the first time that picture is chosen, and laid over the scene soft and see-through (sprites.js).
// Red: how hot. Green: how much light falls on it. Alpha: how much of it there is.

import * as THREE from '../../vendor/three.module.min.js';

const S = 32, TAU = Math.PI * 2, clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), step = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
let seed = 5; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const grid = (n, m) => { const g = Array.from({ length: n * m }, rnd), c = (i, j) => g[(((j % m) + m) % m) * n + (((i % n) + n) % n)], s = (t) => t * t * (3 - 2 * t); return (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = s(x - i), b = s(y - j); return (c(i, j) * (1 - a) + c(i + 1, j) * a) * (1 - b) + (c(i, j + 1) * (1 - a) + c(i + 1, j + 1) * a) * b; }; };

export const PAGE = { flame: 0, blast: 8, puff: 16, star: 20, spray: 22, ring: 24, glow: 25, shell: 26 }, PAGES = 27;
function paint(d) {
  const page = (k, fn) => { for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const [r, g, a] = fn(((i + 0.5) / S) * 2 - 1, ((j + 0.5) / S) * 2 - 1), q = (k * S * S + j * S + i) * 4, edge = i === 0 || j === 0 || i === S - 1 || j === S - 1 ? 0 : 1; d[q] = clamp01(r) * 255; d[q + 1] = clamp01(g) * 255; d[q + 3] = clamp01(a) * 255 * edge; } };
  { // a flame that licks upward, and joins its own beginning
    const a = grid(4, 4), b = grid(7, 8);
    for (let f = 0; f < 8; f++) page(PAGE.flame + f, (x, y0) => {
      const y = y0 * 0.5 + 0.5, t = f / 8, sway = (a(x * 0.8 + 5, y * 1.6 - t * 4) - 0.5) * 1.15 * y, u = x + sway, n = b(u * 2.2 + 9, y * 3.4 - t * 8);
      const w = 0.74 * Math.sqrt(clamp01(y * 5 + 0.1)) * Math.pow(Math.max(0, 1 - y), 0.72), e = w - Math.abs(u) - (n - 0.42) * (0.22 + 0.72 * y);
      return [0.36 + e * 1.35 - y * 0.42 + (n - 0.5) * 0.2, 1, step(-0.05, 0.17, e) * step(0, 0.07, y)];
    });
  }
  { // a blast: a white heart, a ball of rolling fire, and soot
    const buds = Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * TAU + rnd() * 0.5, r = i % 3 === 2 ? 0.16 : 0.4 + rnd() * 0.12; return [Math.cos(a) * r, Math.sin(a) * r, 0.3 + rnd() * 0.16, rnd()]; }), n = grid(5, 5), m = grid(9, 9);
    for (let f = 0; f < 8; f++) { const k = f / 7, big = 0.5 + 0.5 * Math.sqrt(k); page(PAGE.blast + f, (x, y) => {
      let z = -1, lit = 0, hot = 0; for (const [bx, by, r, q] of buds) { const px = x - bx * big * 1.15, py = y - by * big * 1.15, R = r * (0.55 + 0.6 * big), e = px * px + py * py; if (e < R * R) { const h = Math.sqrt(R * R - e) + q * 0.12; if (h > z) { z = h; lit = (py * 0.8 - px * 0.3) / R * 0.4 + (h / R) * 0.42; hot = q; } } }
      const a = n(x * 2.5 + 3 + f * 0.13, y * 2.5 + 3 - f * 0.3), b = m(x * 4 + 5, y * 4 + 5 - f * 0.45), r = Math.hypot(x, y), body = z < 0 ? -0.2 : z;
      const gone = step(0.45, 1.05, k), cover = step(0.0, 0.2, body - gone * (0.24 + 0.5 * (1 - a))) * (1 - step(0.72, 1.02, r));
      return [1.42 - k * 1.75 + z * 0.5 - (a - 0.5) * 0.7 - (b - 0.5) * 0.5 - hot * 0.2 * k - r * 0.35, 0.3 + lit + (b - 0.5) * 0.35, cover * (1 - 0.4 * gone)];
    }); }
  }
  for (let f = 0; f < 4; f++) { // a puff of smoke or dust: thick in the middle, nothing at the rim, and torn
    const buds = Array.from({ length: 7 }, (_, i) => { const a = (i / 6) * TAU + rnd(), r = i === 6 ? 0 : 0.36 + rnd() * 0.1; return [Math.cos(a) * r, Math.sin(a) * r * 0.86, 0.3 + rnd() * 0.16]; }), n = grid(5, 5), m = grid(10, 10);
    page(PAGE.puff + f, (x, y) => { let z = 0, lit = 0, w = 0; for (const [bx, by, R] of buds) { const px = x - bx, py = y - by, e = Math.max(0, 1 - (px * px + py * py) / (R * R * 1.9)); z = 1 - (1 - z) * (1 - e * e * 0.8); const q = e * e * e; lit += q * (py * 0.9 - px * 0.3) / R; w += q; } const v = n(x * 2.5 + 4, y * 2.5 + 4), u = m(x * 5 + 5, y * 5 + 5), r = Math.hypot(x, y); return [0, 0.5 + (w > 0 ? lit / w : 0) * 0.5 + (v - 0.5) * 0.3 + (u - 0.5) * 0.24 + y * 0.12, step(0.08, 1.05, z * (1 - r * r * 0.7) - (v - 0.5) * 0.4 - (u - 0.5) * 0.24)]; });
  }
  for (let f = 0; f < 2; f++) page(PAGE.star + f, (x, y) => { // a flash: a hot core and long thin rays
    const r = Math.hypot(x, y), a = Math.atan2(y, x) + f * 0.35, ray = Math.pow(Math.abs(Math.cos(a * (f ? 3 : 2))), 26) * (1 - step(0.1, 1, r)) + Math.pow(Math.abs(Math.cos(a * (f ? 5 : 4) + 0.6)), 14) * (1 - step(0.05, 0.62, r)) * 0.7, core = Math.exp(-r * r * 13), v = clamp01(core * 1.25 + ray * 0.95 + Math.exp(-r * r * 4) * 0.3 * (1 - step(0.7, 1, r)));
    return [v * 1.2, 1, step(0.04, 0.6, v)];
  });
  for (let f = 0; f < 2; f++) { const q = Array.from({ length: 15 }, () => [rnd(), rnd(), rnd()]); page(PAGE.spray + f, (x, y) => { // splinters of light, flying out
    const r = Math.hypot(x, y), a = (Math.atan2(y, x) / TAU + 0.5) * 15, i = Math.min(14, Math.floor(a)), [h, g, o] = q[i], r0 = 0.18 + 0.3 * f + g * 0.14, r1 = 0.5 + 0.22 * f + h * 0.32, t = (r - r0) / (r1 - r0), e = t < 0 || t > 1 ? 0 : step(0, 0.16, t) * (1 - t * 0.7) * (1 - step(0.1, 0.5, Math.abs(a - i - 0.5 - (o - 0.5) * 0.3) * (0.7 + r)));
    return [e * 1.2, 1, e]; }); }
  page(PAGE.ring, (x, y) => { const r = Math.hypot(x, y), e = Math.exp(-(((r - 0.74) / 0.13) ** 2)) * (1 - step(0.92, 1, r)); return [e, 1, e * 0.9]; });
  page(PAGE.shell, (x, y) => { const r = Math.hypot(x, y) / 0.96, rim = r < 1 ? Math.pow(r, 7) * (1 - step(0.95, 1, r)) : 0, v = r < 1 ? 0.12 + 0.16 * Math.max(0, 1 - Math.hypot(x + 0.34, y - 0.42) * 2.4) : 0; return [rim * 1.1 + v * 1.4, 1, clamp01(rim * 0.95 + v * (1 - step(0.9, 1, r)))]; });      // a bubble of force
  page(PAGE.glow, (x, y) => { const e = 1 - step(0, 1, Math.hypot(x, y)); return [e, 1, e * e]; });
}
let book = null;
export function pages() {
  if (book) return book;
  const d = new Uint8Array(S * S * PAGES * 4); seed = 5; paint(d);
  book = new THREE.DataArrayTexture(d, S, S, PAGES); book.format = THREE.RGBAFormat; book.magFilter = THREE.LinearFilter; book.minFilter = THREE.LinearFilter; book.generateMipmaps = false; book.needsUpdate = true;
  return book;
}
export const FLIP = /* glsl */`
uniform highp sampler2DArray uBook;
vec4 leaf(vec2 p, float n) { return texture(uBook, vec3(p * 0.5 + 0.5, floor(n + 0.5))); }`;
