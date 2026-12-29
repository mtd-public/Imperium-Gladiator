// The small tiles of paint that the models of the 64-bit picture wear (low.js): sixty-four texels square, in greys, for the
// dye of the thing gives them their colour like everything else. Each is painted here, once, when the game starts.
// A grey of one half leaves a surface as it is; below that it darkens, above that it lightens.

import * as THREE from '../../vendor/three.module.min.js';
import { DYES } from '../palette.js';

const S = 64, W = S - 1, TAU = Math.PI * 2;
let seed = 7;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const at = (x, y) => (Math.floor(y) & W) * S + (Math.floor(x) & W);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), smooth = (t) => t * t * (3 - 2 * t);
// noise that meets itself at the edges: so many cells across, and down
function noise(nx, ny = nx) {
  const g = Array.from({ length: nx * ny }, rnd), c = (i, j) => g[((j % ny + ny) % ny) * nx + ((i % nx + nx) % nx)];
  return (x, y) => { const u = (x / S) * nx, v = (y / S) * ny, i = Math.floor(u), j = Math.floor(v), a = smooth(u - i), b = smooth(v - j); return (c(i, j) * (1 - a) + c(i + 1, j) * a) * (1 - b) + (c(i, j + 1) * (1 - a) + c(i + 1, j + 1) * a) * b; };
}
const each = (t, fn) => { for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const v = fn(x, y, t[y * S + x]); if (v !== undefined) t[y * S + x] = v; } return t; };
const cloud = (t, a, n, m = n) => { const f = noise(n, m); return each(t, (x, y, v) => v + (f(x, y) - 0.5) * a); };
const grain = (t, a) => each(t, (x, y, v) => v + (rnd() - 0.5) * a);
const line = (t, x0, y0, x1, y1, k, w = 1) => { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5); for (let i = 0; i <= n; i++) for (let j = 0; j < w; j++) { const q = i / n, p = at(x0 + (x1 - x0) * q + j * (Math.abs(y1 - y0) > Math.abs(x1 - x0) ? 1 : 0), y0 + (y1 - y0) * q + j * (Math.abs(y1 - y0) > Math.abs(x1 - x0) ? 0 : 1)); t[p] = t[p] * (1 - Math.abs(k)) + (k > 0 ? 1 : 0) * Math.abs(k); } };
const blob = (t, cx, cy, r, k, ry = r) => { for (let y = -Math.ceil(ry); y <= ry; y++) for (let x = -Math.ceil(r); x <= r; x++) { const d = Math.hypot(x / r, y / ry); if (d < 1) { const p = at(cx + x, cy + y); t[p] += k * (1 - d * d); } } };
const crack = (t, x, y, n, k, way = rnd() * TAU, wild = 1.2) => { for (let i = 0; i < n; i++) { t[at(x, y)] += k; way += (rnd() - 0.5) * wild; x += Math.cos(way); y += Math.sin(way); } };

const PAINT = {
  plain: (t) => { cloud(t, 0.16, 4); cloud(t, 0.1, 11); grain(t, 0.05); },
  skin: (t) => { cloud(t, 0.13, 3); cloud(t, 0.07, 9); for (let i = 0; i < 9; i++) crack(t, rnd() * S, rnd() * S, 9, -0.05); grain(t, 0.03); },
  cloth: (t) => {                                                     // folds that hang, in a coarse weave
    const f = noise(9, 2), g = noise(17, 3); each(t, (x, y, v) => v + (f(x, y) - 0.5) * 0.42 + (g(x, y) - 0.5) * 0.16 + ((x + y) & 1 ? 0.025 : -0.025) + (y % 4 === 0 ? -0.03 : 0));
    for (let i = 0; i < 5; i++) blob(t, rnd() * S, rnd() * S, 4 + rnd() * 5, -0.1);
  },
  leather: (t) => {
    cloud(t, 0.24, 6); cloud(t, 0.16, 15); for (let i = 0; i < 26; i++) crack(t, rnd() * S, rnd() * S, 7 + rnd() * 9, -0.12);
    for (let i = 0; i < 12; i++) blob(t, rnd() * S, rnd() * S, 2 + rnd() * 3, 0.1);
    for (const y of [15, 47]) { line(t, 0, y, S, y, -0.35); line(t, 0, y + 1, S, y + 1, 0.12); for (let x = 1; x < S; x += 4) { t[at(x, y - 3)] += 0.24; t[at(x + 1, y - 3)] += 0.24; t[at(x, y - 2)] -= 0.12; } }
  },
  iron: (t) => {                                                      // plates, bolted and scoured
    const f = noise(3, 21); each(t, (x, y, v) => v + (f(x, y) - 0.5) * 0.22); cloud(t, 0.2, 5);
    for (const [x, y, w, h] of [[0, 0, 32, 32], [32, 0, 32, 32], [0, 32, 40, 32], [40, 32, 24, 32]]) {
      line(t, x, y, x + w - 1, y, -0.42); line(t, x, y, x, y + h - 1, -0.42); line(t, x + 1, y + 1, x + w - 1, y + 1, 0.2); line(t, x + 1, y + 1, x + 1, y + h - 1, 0.14); line(t, x + 1, y + h - 1, x + w - 1, y + h - 1, -0.2);
      for (const [a, b] of [[4, 4], [w - 5, 4], [4, h - 5], [w - 5, h - 5]]) { blob(t, x + a, y + b, 2, 0.3); t[at(x + a + 1, y + b + 2)] -= 0.24; t[at(x + a, y + b + 2)] -= 0.2; }
    }
    for (let i = 0; i < 15; i++) { const x = rnd() * S, y = rnd() * S; line(t, x, y, x + 4 + rnd() * 8, y - 3 + rnd() * 6, rnd() < 0.5 ? 0.14 : -0.14); }
    for (let i = 0; i < 6; i++) { const x = rnd() * S, y = rnd() * S; for (let k = 0; k < 15; k++) t[at(x + (rnd() < 0.2 ? 1 : 0), y - k)] -= 0.12 * (1 - k / 15); }
  },
  brass: (t) => {                                                     // hammered, with a running border
    cloud(t, 0.2, 7); for (let i = 0; i < 40; i++) { const x = rnd() * S, y = rnd() * S; blob(t, x, y, 3, 0.09); blob(t, x + 1.5, y + 1.5, 2, -0.09); }
    for (const y of [0, 32]) { line(t, 0, y, S, y, -0.4); line(t, 0, y + 1, S, y + 1, 0.3); line(t, 0, y + 10, S, y + 10, -0.36); line(t, 0, y + 11, S, y + 11, 0.22); for (let x = 0; x < S; x += 8) { line(t, x, y + 8, x + 4, y + 3, 0.28); line(t, x + 4, y + 3, x + 8, y + 8, -0.28); } }
  },
  bone: (t) => { const f = noise(13, 3); each(t, (x, y, v) => v + (f(x, y) - 0.5) * 0.2); cloud(t, 0.16, 5); for (let i = 0; i < 11; i++) crack(t, rnd() * S, rnd() * S, 13, -0.17, TAU / 4 * (rnd() < 0.5 ? 1 : 3), 0.7); for (let i = 0; i < 26; i++) t[at(rnd() * S, rnd() * S)] -= 0.26; },
  hide: (t) => {                                                      // short fur, lying one way, and scars in it
    const f = noise(27, 7), g = noise(5); each(t, (x, y, v) => v + (f(x + Math.sin(y / S * TAU) * 3, y) - 0.5) * 0.46 + (g(x, y) - 0.5) * 0.3);
    for (let i = 0; i < 90; i++) { const x = rnd() * S, y = rnd() * S, k = rnd() < 0.5 ? 0.1 : -0.13; for (let j = 0; j < 5; j++) t[at(x + j * 0.3, y + j)] += k; }
  },
  chitin: (t) => {                                                    // plates that overlap like tiles, wet along the edge
    each(t, (x, y, v) => { const row = Math.floor(y / 16), u = ((x + (row & 1) * 16) % 32) / 32 - 0.5, q = (y % 16) / 16, e = q - u * u * 2.2; return v + (e < 0.02 ? -0.26 : e < 0.16 ? 0.24 * (1 - e / 0.16) : -0.02 - e * 0.2); });
    cloud(t, 0.2, 6); for (let i = 0; i < 40; i++) t[at(rnd() * S, rnd() * S)] += rnd() < 0.5 ? -0.16 : 0.13;
  },
  stone: (t) => {                                                     // dressed blocks, four courses to a tile
    cloud(t, 0.2, 6); cloud(t, 0.18, 17);
    for (let r = 0; r < 4; r++) for (let c = 0, x = r % 2 ? 11 : 0; c < 3; c++) {
      const w = [21, 23, 20][c], y = r * 16, k = (rnd() - 0.5) * 0.24; for (let b = 0; b < 16; b++) for (let a = 0; a < w; a++) t[at(x + a, y + b)] += k;
      line(t, x, y, x + w - 1, y, -0.5); line(t, x, y, x, y + 15, -0.5); line(t, x + 1, y + 1, x + w - 1, y + 1, -0.18); line(t, x + 1, y + 15, x + w - 1, y + 15, 0.22); line(t, x + w - 1, y + 1, x + w - 1, y + 15, 0.12); x += w;
    }
    for (let i = 0; i < 10; i++) crack(t, rnd() * S, rnd() * S, 9, -0.22); for (let i = 0; i < 9; i++) blob(t, rnd() * S, rnd() * S, 3 + rnd() * 4, -0.13);
  },
  rock: (t) => { cloud(t, 0.34, 4); cloud(t, 0.28, 9); cloud(t, 0.16, 21); for (let i = 0; i < 15; i++) crack(t, rnd() * S, rnd() * S, 15, -0.24); for (let i = 0; i < 15; i++) crack(t, rnd() * S, rnd() * S, 9, 0.16); },
  wood: (t) => {
    const f = noise(29, 3), g = noise(4, 2); each(t, (x, y, v) => { const p = Math.floor(x / 16); return v + (f(x, y + p * 19) - 0.5) * 0.36 + (g(p * 16, 0) - 0.5) * 0.2 + (x % 16 === 0 ? -0.36 : x % 16 === 1 ? 0.13 : 0); });
    for (const [x, y] of [[8, 13], [25, 44], [42, 24], [55, 55]]) { blob(t, x, y, 3, -0.24, 5); blob(t, x, y, 1.5, -0.16, 2.5); } for (let p = 0; p < 4; p++) for (const y of [3, 60]) { t[at(p * 16 + 4, y)] -= 0.3; t[at(p * 16 + 12, y)] -= 0.3; }
  },
  sand: (t) => { const f = noise(3), g = noise(4); each(t, (x, y, v) => { const q = Math.sin(((y + f(x, y) * 15 + Math.sin(x / S * TAU) * 3) / S) * TAU * 6); return v + (q > 0 ? q * 0.12 : q * 0.08) * Math.max(0, g(x, y) * 2 - 0.75); }); cloud(t, 0.2, 4); cloud(t, 0.16, 11); grain(t, 0.13); },
  grit: (t) => { cloud(t, 0.22, 5); cloud(t, 0.2, 13); grain(t, 0.12); for (let i = 0; i < 8; i++) crack(t, rnd() * S, rnd() * S, 13, -0.2); for (let i = 0; i < 26; i++) { const x = rnd() * S, y = rnd() * S; t[at(x, y)] -= 0.22; t[at(x + 1, y + 1)] += 0.16; } },
  spire: (t) => {                                                     // pipes side by side, bound with ribs like a throat
    each(t, (x, y, v) => { const u = (x % 16) / 16, w = Math.sin(u * Math.PI), r = y % 8, wide = x % 32 < 16; return v + (w - 0.62) * 0.4 + (u > 0.24 && u < 0.4 ? 0.16 : 0) + (wide ? (r < 2 ? -0.24 : r === 2 ? 0.2 : 0) : (y % 32 < 3 ? -0.2 : y % 32 === 3 ? 0.24 : 0)); });
    cloud(t, 0.16, 6); for (let i = 0; i < 8; i++) blob(t, rnd() * S, rnd() * S, 4, -0.12, 7);
  },
  hair: (t) => { const f = noise(19, 2), g = noise(31, 3); each(t, (x, y, v) => v + (f(x + Math.sin(y / S * TAU) * 2, y) - 0.5) * 0.6 + (g(x, y) - 0.5) * 0.3); },
  flesh: (t) => { cloud(t, 0.26, 5); cloud(t, 0.16, 12); for (let i = 0; i < 9; i++) crack(t, rnd() * S, rnd() * S, 36, -0.15, rnd() * TAU, 0.8); for (let i = 0; i < 30; i++) { const x = rnd() * S, y = rnd() * S; blob(t, x, y, 2, 0.16); t[at(x + 1, y + 1)] -= 0.13; } },
  scale: (t) => { each(t, (x, y, v) => { const r = Math.floor(y / 8), u = ((x + (r & 1) * 4) % 8) / 8 - 0.5, q = (y % 8) / 8, e = Math.hypot(u, q - 0.4) * 2; return v + (e > 0.95 ? -0.24 : (0.5 - e) * 0.24); }); cloud(t, 0.2, 5); },
  glass: (t) => each(t, (x, y, v) => { const a = x % 16, b = y % 21; return v + (a < 2 || b < 2 ? -0.5 : 0.14 + (b / 21) * 0.2); }),
  strata: (t) => {                                                    // sandstone: broad layers, none of them quite level, a rough grain, and pits the wind has eaten into it
    const f = noise(2, 2), g = noise(1, 5); each(t, (x, y, v) => v + (g(x, (y + f(x, y) * 13) % S) - 0.5) * 0.22); cloud(t, 0.2, 5); cloud(t, 0.18, 14); grain(t, 0.2);
    for (let i = 0; i < 26; i++) { const x = rnd() * S, y = rnd() * S; blob(t, x, y, 1.6, -0.26, 1.3); blob(t, x + 0.5, y + 1.6, 1.6, 0.12, 1); } for (let i = 0; i < 5; i++) crack(t, rnd() * S, rnd() * S, 12, -0.16);
  },
  // What polished metal mirrors: a pale sky over a dark horizon. Not a tile: read by the way the surface faces.
  chrome: (t) => each(t, (x, y) => { const v = y / S, u = x / S; return v < 0.44 ? 0.12 + v * 0.62 : v < 0.52 ? 0.05 : 0.32 + (v - 0.52) * 1.2 + (Math.abs(u - 0.3) < 0.09 && v > 0.6 ? 0.42 : 0) + (Math.sin(u * 19 + v * 7) * 0.05); }),
};
const NAMES = Object.keys(PAINT), PER = {                               // tiles to a metre
  plain: 0.8, skin: 0.9, cloth: 1.25, leather: 1.5, iron: 0.95, brass: 1.5, bone: 1.1, hide: 0.95, chitin: 1.05, stone: 0.4, rock: 0.5, wood: 0.8, sand: 0.27, grit: 0.36, spire: 0.3, hair: 2.2, flesh: 0.95, scale: 1.4, glass: 0.7, strata: 0.46, chrome: 1,
};
export const LAYER = Object.fromEntries(NAMES.map((n, i) => [n, i])), LAYERS = NAMES.length;
export const tilesOf = (layer) => PER[NAMES[layer]];

// Which tile a dye wears unless the part says otherwise ({ tex: 'name' }).
const BY_DYE = {
  stone: 'stone', wall: 'stone', stand: 'stone', slab: 'stone', blain: 'stone', cap: 'flesh', fume: 'plain', sand: 'sand', sandstone: 'strata', spire: 'spire', basalt: 'rock', bone: 'bone', chalk: 'bone', worm: 'scale', brass: 'brass', gilt: 'brass', iron: 'iron', slate: 'iron', cobalt: 'iron', verdigris: 'iron',
  husk: 'chitin', ichor: 'chitin', resin: 'chitin', abyss: 'chitin', porcelain: 'plain', umbra: 'hide', umber: 'hide', sienna: 'hide', shark: 'scale', pearl: 'scale', gum: 'flesh', maw: 'flesh', vitae: 'flesh',
  rust: 'cloth', rag: 'cloth', indigo: 'cloth', tyrian: 'cloth', crimson: 'cloth', hero: 'cloth', saffron: 'cloth', coral: 'cloth', fuchsia: 'cloth', cinder: 'cloth', venom: 'cloth', wood: 'wood', leather: 'leather', tan: 'skin', skin: 'skin', pallor: 'skin', hair: 'hair', window: 'glass',
};
const LIST = Object.keys(DYES).map((n) => LAYER[BY_DYE[n] || 'plain']);
export const layerOf = (dye) => LIST[dye] ?? LAYER.cloth;              // 255, a member of the crowd: whatever they have on

export const groundOf = (dye) => (LIST[dye] === LAYER.sand ? LAYER.sand : LAYER.grit);      // underfoot: the blocks are painted there already

let texture = null;
export function texels() {
  if (texture) return texture;
  const data = new Uint8Array(S * S * LAYERS);
  NAMES.forEach((name, k) => {
    seed = 1013 + k * 7919; const t = new Float32Array(S * S).fill(0.5); PAINT[name](t);
    for (let i = 0; i < t.length; i++) data[k * S * S + i] = clamp01(t[i]) * 255;
  });
  texture = new THREE.DataArrayTexture(data, S, S, LAYERS);
  texture.format = THREE.RedFormat; texture.type = THREE.UnsignedByteType; texture.internalFormat = 'R8'; texture.unpackAlignment = 1;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.minFilter = THREE.NearestMipmapNearestFilter; texture.magFilter = THREE.NearestFilter; texture.generateMipmaps = true; texture.needsUpdate = true;
  return texture;
}
// One of them as a picture for the interface, from the colour `lo` to the colour `hi` (each [r, g, b]).
export function tileUrl(name, lo, hi) {
  const t = texels().image.data, k = LAYER[name], cv = document.createElement('canvas'), c = cv.getContext('2d'); cv.width = cv.height = S;
  const img = c.createImageData(S, S); for (let i = 0; i < S * S; i++) { const v = t[k * S * S + (S - 1 - ((i / S) | 0)) * S + (i % S)] / 255; for (let j = 0; j < 3; j++) img.data[i * 4 + j] = lo[j] + (hi[j] - lo[j]) * v; img.data[i * 4 + 3] = 255; }
  c.putImageData(img, 0, 0); return cv.toDataURL('image/png');
}
// The way a console of that age smoothed them: between three texels, not four. So a diagonal runs through every step of paint.
export const TEXEL = /* glsl */`
uniform highp sampler2DArray uTexels;
float texel(vec2 uv, float layer) {
  vec2 d = max(abs(dFdx(uv)), abs(dFdy(uv))) * ${S}.0; int lod = clamp(int(floor(log2(max(max(d.x, d.y), 1.0)) + 0.35)), 0, 5), n = ${S} >> lod;
  vec2 p = uv * float(n) - 0.5, i = floor(p), f = p - i; ivec2 a = ivec2(i); int l = int(layer + 0.5), m = n - 1;
  bool up = f.x + f.y > 1.0; ivec2 o = up ? ivec2(1) : ivec2(0);
  float t0 = texelFetch(uTexels, ivec3((a + o) & m, l), lod).r, t1 = texelFetch(uTexels, ivec3((a + ivec2(1, 0)) & m, l), lod).r, t2 = texelFetch(uTexels, ivec3((a + ivec2(0, 1)) & m, l), lod).r;
  return up ? t0 + (t2 - t0) * (1.0 - f.x) + (t1 - t0) * (1.0 - f.y) : t0 + (t1 - t0) * f.x + (t2 - t0) * f.y;
}`;
