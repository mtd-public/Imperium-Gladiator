// Everything that is drawn by a shader instead of modelled: fire, smoke, dust, muzzle stars, the tails of
// shots, sparks and shards, shock rings, scorched and burning ground, blade arcs, lava, and the light that
// fire throws on the set.
//
// The look is inked, not airbrushed: hard bands of colour inside a black outline. Sprites that touch run
// together into one shape with one outline, because every pixel is moved toward the camera by how hot it
// is: ink lies behind everything, and the white heart of a fire in front of it all.
//
// Instanced meshes, one draw call each: Blobs (they face the camera), Bits (small things that fly), Marks
// (they lie on the ground), Warnings (where a blow is about to land). What a blade paints is in strokes.js. fx.js is the way in
// for the rest of the game.

import { THREE, gfx, tint, dyeAt, FIRES, everywhere } from './gfx.js';
import { Pixels } from './pixels.js';
import { ACCENT, FUMES } from '../config.js';
import { TAU, clamp01 } from './util.js';
import { pages, FLIP, PAGE } from './puffs.js';

// ---------------------------------------------------------------- shared by all the shaders
// Four tiling noises, one to a channel.
function noiseTexture() {
  const S = 128, d = new Uint8Array(S * S * 4), acc = new Float32Array(S * S);
  for (let c = 0; c < 4; c++) {
    acc.fill(0);
    for (let f = 8, a = 1; f <= 32; f *= 2, a *= 0.5) {
      const g = Float32Array.from({ length: f * f }, () => Math.random());
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const u = (x / S) * f, v = (y / S) * f, xi = u | 0, yi = v | 0, xj = (xi + 1) % f, yj = (yi + 1) % f;
        let s = u - xi, t = v - yi; s = s * s * (3 - 2 * s); t = t * t * (3 - 2 * t);
        acc[y * S + x] += a * ((g[yi * f + xi] * (1 - s) + g[yi * f + xj] * s) * (1 - t) + (g[yj * f + xi] * (1 - s) + g[yj * f + xj] * s) * t);
      }
    }
    let lo = 1e9, hi = -1e9;
    for (const v of acc) { if (v < lo) lo = v; if (v > hi) hi = v; }
    for (let i = 0; i < acc.length; i++) d[i * 4 + c] = ((acc[i] - lo) / (hi - lo)) * 255;
  }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

// Palettes: four tones each, from the coolest (or the shaded side) to the hottest (or the lit side).
const four = (a) => [a.deep, a.mid, a.core, a.hot];
const PALS = {
  fire: four(ACCENT.fire), las: four(ACCENT.las), bolt: four(ACCENT.bolt), foe: four(ACCENT.foe), acid: four(ACCENT.acid),
  gold: four(ACCENT.gold), brood: four(ACCENT.brood), boon: four(ACCENT.boon), vita: four(ACCENT.vita),
  smoke: [0x0c0c0e, 0x25252a, 0x47474f, 0x787882],
  dust: [0x4a4a4f, 0x77777d, 0xa0a0a6, 0xc8c8ce],
  white: [0x9b9ba0, 0xe4e4e8, 0xffffff, 0xffffff],
  // what a blade paints into the air: sword and dagger, axe, fist and shaft, and those of the enemy
  steel: [0x1f6f8c, 0x7fd8dc, 0xf4fff6, 0xffffff], grit: [0x8c3f22, 0xeb9c4e, 0xfff0c8, 0xffffff], gust: [0xa8814e, 0xecd09a, 0xfff8e2, 0xffffff], ire: [0x5a0a2a, 0xd62a4c, 0xff9c84, 0xfff2dc],
  ...Object.fromEntries(Object.entries(FUMES).map(([k, a]) => ['fume_' + k, four(a)])),
  chalk: [0x5a5a60, 0x8c8c92, 0xb8b8be, 0xdcdce0], spice: [0x8a3a1e, 0xd8692a, 0xf6a23c, 0xffd884], coral: [0x5c2a52, 0xb0506a, 0xe88a78, 0xffc8a4],
};
// In colour, what is only smoke, dust or steel takes its tones from the dyes of palette.js, and so from the mood of the round.
const DYED = { smoke: ['smoke', 0.07, 0.2, 0.34, 0.52], dust: ['sand', 0.34, 0.5, 0.64, 0.8], white: ['bone', 0.62, 0.86, 1, 1], chalk: ['stone', 0.36, 0.52, 0.68, 0.86] };      // dust: of whatever is underfoot (gfx.ground)
const GREY = new Set(['steel', 'grit', 'gust', 'ire', 'spice', 'coral']);         // in black and white these are only light and dark
export const PAL = {};
Object.keys(PALS).forEach((k, i) => { PAL[k] = i; });

export const U = {       // uniforms, shared by reference
  uBook: { value: null }, uNoise: { value: null }, uTime: { value: 0 }, uDim: { value: 1 }, uInvDepth: { value: 1 }, uSoft: { value: 1 }, uGrain: { value: 0 },
  uPal: { value: [] },
  uOwn: { value: 1 }, uInk: { value: new THREE.Color(0, 0, 0) }, uSoot: { value: new THREE.Color(0, 0, 0) }, uWarn: { value: new THREE.Color(1, 1, 1) }, uHatch: { value: new THREE.Color(1, 1, 1) }, uCrust: { value: [new THREE.Color(), new THREE.Color()] }, uFog: { value: [new THREE.Color(0.3, 0.3, 0.3), new THREE.Color(0.62, 0.62, 0.62)] },
};
function mixPalettes() {
  Object.entries(PALS).forEach(([name, hexes], i) => hexes.forEach((hex, k) => {
    const d = DYED[name], c = (d && dyeAt(name === 'dust' && gfx.ground ? gfx.ground.value : d[0], d[k + 1])) || tint(!gfx.colour.value && GREY.has(name) ? [0x4a4a4f, 0xb4b4b8, 0xffffff, 0xffffff][k] : hex);
    U.uPal.value[i * 4 + k].set(c.r, c.g, c.b);
  }));
  const on = gfx.colour.value;
  U.uHatch.value.set(on ? 0xd8485a : 0xffffff);
  if (on) { dyeAt('basalt', 0.05, U.uCrust.value[0]); dyeAt('basalt', 0.15, U.uCrust.value[1]); } else { U.uCrust.value[0].setRGB(0.004, 0.003, 0.004); U.uCrust.value[1].setRGB(0.03, 0.02, 0.022); }
  if (on) { dyeAt('smoke', 0.03, U.uInk.value); U.uSoot.value.set(0x190e30); dyeAt('bone', 1, U.uWarn.value); dyeAt('haunt', 0.34, U.uFog.value[0]); dyeAt('haunt', 0.7, U.uFog.value[1]); }
  else { U.uInk.value.setRGB(0, 0, 0); U.uSoot.value.setRGB(0, 0, 0); U.uWarn.value.setRGB(1, 1, 1); U.uFog.value[0].setRGB(0.3, 0.3, 0.3); U.uFog.value[1].setRGB(0.62, 0.62, 0.62); }
}
export const HEAD = /* glsl */`
uniform sampler2D uNoise; uniform float uTime, uDim, uInvDepth, uSoft, uGrain, uOwn; uniform vec3 uInk, uSoot, uWarn, uHatch, uCrust[2], uFog[2], uPal[${Object.keys(PALS).length * 4}];
#ifdef RETRO
#ifndef SOFT
#define SOFT 0.12
#endif
float ramp(float edge, float v) { return smoothstep(edge - SOFT, edge + SOFT, v); }                               // the 64-bit picture has no hard edges in the air
#else
float ramp(float edge, float v) { return clamp((v - edge) / max(fwidth(v) * uSoft, 1e-4) + 0.5, 0.0, 1.0); }      // a hard edge, one pixel soft (or not at all: see pixels.js)
#endif
float bayer(vec2 p) {             // 0..1 in sixteen steps
  vec2 a = floor(mod(p, 4.0)), b = floor(a * 0.5); a = mod(a, 2.0);
  return (4.0 * (2.0 * a.x + 3.0 * a.y - 4.0 * a.x * a.y) + (2.0 * b.x + 3.0 * b.y - 4.0 * b.x * b.y) + 0.5) / 16.0;
}
vec3 bands(int p, float h, float a, float b, float c) {
#ifdef RETRO
  return mix(mix(mix(uPal[p * 4], uPal[p * 4 + 1], smoothstep(a - 0.3, (a + b) * 0.5, h)), uPal[p * 4 + 2], smoothstep((a + b) * 0.5, (b + c) * 0.5, h)), uPal[p * 4 + 3], smoothstep((b + c) * 0.5, c + 0.25, h));
#endif
  if (uGrain > 0.0) h += (bayer(gl_FragCoord.xy) - 0.5) * uGrain;      // in the pixel picture one tone gives way to the next in a dither
  return mix(mix(mix(uPal[p * 4], uPal[p * 4 + 1], ramp(a, h)), uPal[p * 4 + 2], ramp(b, h)), uPal[p * 4 + 3], ramp(c, h));
}
float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
`;
const S2 = Math.SQRT1_2;
// a direction in the world as the camera sees it: right and up
const right = (x, z) => (x - z) * S2, upward = (x, y, z) => y * 0.8165 - (x + z) * S2 * 0.57735;

// A quad (or strip) drawn many times over, with a few vec4s for each copy.
function instanced(max, names, shape, vertexShader, fragmentShader, o, order) {
  const g = new THREE.InstancedBufferGeometry(), at = [];
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(shape[0]), 3));
  g.setIndex(shape[1]); g.instanceCount = 0;
  for (const name of names) { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); at.push(a); }
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, vertexShader, fragmentShader, side: THREE.DoubleSide, ...o }));
  mesh.frustumCulled = false; mesh.renderOrder = order; mesh.visible = false; if (fragmentShader === BLOB_FRAG) meltable(mesh.material);
  return {
    max, mesh, n: 0, a: at.map((q) => q.array),
    send(n) {
      this.n = g.instanceCount = n; mesh.visible = n > 0;
      if (n) for (const q of at) { q.clearUpdateRanges(); q.addUpdateRange(0, n * 4); q.needsUpdate = true; }
    },
  };
}
const BEAT = 14;                  // in the pixel picture fire is redrawn so many times a second, like a sprite
// In the 64-bit picture what burns is see-through: it is laid over the scene, and the hotter it is the less it hides.
export function meltable(mat) {
  const was = { alphaToCoverage: mat.alphaToCoverage, transparent: mat.transparent, depthWrite: mat.depthWrite, blending: mat.blending };
  const set = (on) => { Object.assign(mat, on ? { alphaToCoverage: false, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } : was); if (on) U.uBook.value = pages(); mat.needsUpdate = true; };
  gfx.onLow.push(set); if (gfx.low) set(true);
}
const SQUARE = [[-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], [0, 1, 2, 0, 2, 3]];
const OPAQUE = { alphaToCoverage: true }, OVERLAY = { transparent: true, depthWrite: false };

// Swap-free compaction for the pools below: move every column of row i to row n.
const move = (cols, i, n) => { for (const c of cols) c[n] = c[i]; };

// ---------------------------------------------------------------- Blobs
export const TONGUE = 0, BILLOW = 1, PUFF = 2, STAR = 3, TAIL = 4, BEAM = 5, SLIT = 6, SPRAY = 7, GUST = 8, HALO = 9, SHELL = 10;      // the last two only in the 64-bit picture
const MAXB = 1000, ONCE = 160;
const F = () => new Float32Array(MAXB);
const B = {
  n: 0, set: null,
  x: F(), y: F(), z: F(), vx: F(), vy: F(), vz: F(), drag: F(), rise: F(), s0: F(), s1: F(), t: F(), life: F(),
  seed: F(), kind: F(), pal: F(), rot: F(), spin: F(), wide: F(), pull: F(),
};
const BCOLS = [B.x, B.y, B.z, B.vx, B.vy, B.vz, B.drag, B.rise, B.s0, B.s1, B.t, B.life, B.seed, B.kind, B.pal, B.rot, B.spin, B.wide, B.pull];
const once = [];                  // drawn in the coming frame only (see Blobs.now)

const BLOB_VERT = /* glsl */`
attribute vec4 aPos;              // x, y, z, size
attribute vec4 aDat;              // age 0..1, seed, kind, palette
attribute vec4 aExt;              // cos and sin of its roll on the screen, width, how far it stands toward the camera
varying vec2 vP; flat varying vec4 vDat; flat varying vec2 vSz;
void main() {
  vP = position.xy; vDat = aDat; vSz = vec2(aPos.w, aExt.z);
  float K = aDat.z; bool rooted = K < 0.5 || (K > 3.5 && K < 5.5);            // tongues, tails and beams grow from a root, the rest is centred
  vec2 p = rooted ? vec2(position.x * 0.5 * aExt.z, position.y * 0.53 + 0.47) : K > 5.5 && K < 6.5 ? vec2(position.x * aExt.z, position.y) : K > 7.5 && K < 8.5 ? vec2(position.x, position.y * aExt.z) : position.xy;
  p *= aPos.w;
  vec4 mv = viewMatrix * vec4(aPos.xyz, 1.0);
  mv.xy += vec2(p.x * aExt.x - p.y * aExt.y, p.x * aExt.y + p.y * aExt.x);
#ifdef RETRO
  mv.xyz *= 1.0 - aExt.w / max(-mv.z, aExt.w + 1.0);      // toward the eye, along the line of sight
#else
  mv.z += aExt.w;
#endif
  gl_Position = projectionMatrix * mv;
}`;
const BLOB_FRAG = /* glsl */`${HEAD}
varying vec2 vP; flat varying vec4 vDat; flat varying vec2 vSz;
const float INK = 0.045;          // width of the outline, in metres
#ifdef RETRO
// Out of the flip-book (puffs.js): painted once, small, and laid over the scene soft.
${FLIP}
void main() {
  float k = vDat.x, seed = vDat.y, kind = vDat.z, size = vSz.x, beat = floor((uTime + seed) * 13.0) / 13.0, solid = 1.0; int pl = int(vDat.w + 0.5);
  vec2 p = vP; vec4 t; vec3 col; float heat, a; bool flip = fract(seed * 3.7) > 0.5; if (flip) p.x = -p.x;
  if (kind < 0.5) { t = leaf(p, ${PAGE.flame}.0 + mod(floor((uTime * 1.15 + seed) * 11.0), 8.0)); heat = t.r * 1.12 - 0.03 - k * 0.3; a = t.a * (1.0 - smoothstep(0.55, 1.0, k)); col = bands(pl, heat, 0.26, 0.56, 0.98); solid = 0.62; }
  else if (kind < 1.5) {
    t = leaf(p, ${PAGE.blast}.0 + min(7.0, k * 8.0)); heat = t.r * 0.6 + (t.g - 0.62) * 0.46 - k * 0.06; a = t.a * (1.0 - smoothstep(0.72, 1.0, k));
    float cold = 1.0 - smoothstep(0.02, 0.26, heat); col = mix(bands(pl, heat, 0.3, 0.62, 0.92), bands(${PAL.smoke}, t.g, 0.12, 0.5, 0.86) * uDim, cold); solid = mix(0.94, 1.0, cold); a *= mix(1.0, 0.78, cold);
  } else if (kind < 2.5) { t = leaf(p, ${PAGE.puff}.0 + floor(fract(seed * 1.31) * 4.0)); a = t.a * (1.0 - smoothstep(0.25, 1.0, k)) * 0.86; col = bands(pl, t.g, 0.12, 0.5, 0.86); if (pl == ${PAL.dust} || pl == ${PAL.smoke}) col *= uDim; }
  else if (kind < 3.5) { t = leaf(p, ${PAGE.star}.0 + floor(fract(seed * 1.31) * 2.0)); a = t.a * (1.0 - k * k); col = bands(pl, t.r - k * 0.2, 0.12, 0.42, 0.75); solid = 0.2; }
  else if (kind < 4.5) { float y = p.y * 0.53 + 0.47, w = 1.0 - smoothstep(0.0, 1.0, abs(p.x) / max(0.06, pow(max(1.0 - y, 0.0), 0.8))); a = w * (1.0 - y) * smoothstep(0.0, 0.05, y); col = bands(pl, w * 0.8 + (1.0 - y) * 0.35, 0.24, 0.55, 0.95); solid = 0.25; }
  else if (kind < 5.5) { float m = (p.y * 0.53 + 0.47) * size, n = texture2D(uNoise, vec2(p.x * 0.07 + seed, m * 0.03 + beat * 3.1)).r, w = 1.0 - smoothstep(0.15, 1.0, abs(p.x) + (n - 0.3) * 0.5 + k * k); a = w; col = bands(pl, w * 1.2 - k * 0.3, 0.12, 0.4, 0.75); solid = 0.3; }
  else if (kind < 6.5) { float w = pow(max(1.0 - p.y * p.y, 0.0), 1.7) * pow(1.0 - k, 1.5), q = 1.0 - smoothstep(0.0, max(w, 0.02), abs(p.x)); a = q * step(0.02, w); col = bands(pl, q * 1.1, 0.12, 0.4, 0.7); solid = 0.2; }
  else if (kind < 7.5) { t = leaf(p, ${PAGE.spray}.0 + step(0.4, k)); a = t.a * (1.0 - k * k); col = bands(pl, t.r - k * 0.3, 0.2, 0.42, 0.6); solid = 0.2; }
  else if (kind > 9.5) { t = leaf(p, ${PAGE.shell}.0); a = t.a * pow(1.0 - k, 1.4); col = bands(pl, t.r * 0.9 + 0.1 - k * 0.3, 0.2, 0.45, 0.8); solid = 0.12; }
  else if (kind > 8.5) { t = leaf(p, ${PAGE.glow}.0); a = t.a * k; col = bands(pl, 0.3 + t.r * 0.34, 0.24, 0.5, 0.86); solid = 0.0; }      // k: how strong the light is
  else { t = leaf(p * (1.15 - 0.3 * k), ${PAGE.ring}.0); a = t.a * pow(1.0 - k, 1.2) * 0.8; col = bands(pl, 0.95 - k * 0.8, 0.2, 0.45, 0.75); solid = 0.3; }
  if (a < 0.012) discard;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * solid);
}
#else
void main() {
  float k = vDat.x, seed = vDat.y, kind = vDat.z, size = vSz.x, rim = INK / size;
  int pl = int(vDat.w + 0.5);
  vec2 p = vP;
  float f, push = 0.0;            // f: how deep inside the shape. push: toward the camera, in sizes
  vec3 col;
  if (kind < 0.5) {               // ---- a tongue of flame, root at 0 and tip at 1
    float y = p.y * 0.53 + 0.47, t = uTime * 1.05;
    vec4 a = texture2D(uNoise, vec2(p.x * 0.09 + seed, y * 0.21 - t * 0.62));
    float x = p.x + (a.r - 0.5) * 2.1 * y;
    vec4 b = texture2D(uNoise, vec2(x * 0.15 + seed * 1.7, y * 0.19 - t * 0.78 + seed));
    float w = 0.88 * sqrt(clamp(y * 5.0 + 0.16, 0.0, 1.0)) * pow(max(1.0 - y, 0.0), 0.8);
    f = w - abs(x) - (b.g - 0.4) * (0.35 + 1.15 * y) - smoothstep(0.5, 1.0, k) * 0.75;
    rim *= 2.0 / vSz.y;
    float heat = f * 1.35 + 0.42 - y * 0.5 - k * 0.28;
    col = bands(pl, heat, 0.3, 0.58, 0.92);
    push = clamp(heat, 0.0, 1.3) * 0.4;
  } else if (kind < 2.5) {        // ---- a billow: fire that cools to smoke (1), or smoke and dust from the start (2)
    vec3 s = vec3(p, 0.0); float rad = 0.62, e = length(p), z = rad - e, front = e < rad ? sqrt(rad * rad - e * e) + 0.1 : -1.0;       // a ball,
    f = z;
    for (int i = 0; i < 7; i++) {                                                            // with seven more budding from it
      float g = hash(seed + float(i) * 3.17), a = (float(i) + g * 0.7) * 0.8976 + seed, R = 0.27 + 0.18 * hash(seed * 1.7 + float(i) * 5.3);
      vec2 o = p - vec2(cos(a), sin(a)) * (0.97 - R); e = length(o); f = max(f, R - e);
      if (e < R) { float q = sqrt(R * R - e * e) + g * 0.3; if (q > front) { front = q; z = R - e; rad = R; s.xy = o; } }
    }
    vec4 n = texture2D(uNoise, p * 0.13 + vec2(seed * 2.3, seed - k * 0.18));
    float gone = smoothstep(kind < 1.5 ? 0.46 : 0.3, 1.0, k);
    vec2 hole = p - vec2(hash(seed * 3.1) * 0.8 - 0.4, -0.42 + 0.2 * hash(seed * 5.7));
    f = min(f, length(hole) - gone * 1.42 - (n.g - 0.45) * 0.7 * min(1.0, gone * 4.0));      // a hollow opens in it from below, and what is left is a curl
    f -= gone * 0.34 * n.g;
    s = vec3(s.xy / rad, 0.0); s.z = sqrt(max(0.0, 1.0 - dot(s.xy, s.xy)));
    float lit = dot(s, vec3(-0.34, 0.72, 0.6)) * 0.8 + p.y * 0.3 + (n.b - 0.5) * 0.35;      // each bud is round, and lit from above like everything else
    float heat = kind < 1.5 ? 1.5 - k * 3.0 + f * 1.1 + s.z * 0.25 - n.r * 0.95 : -1.0;
    bool soft = pl == ${PAL.dust} && kind > 1.5;
    vec3 fog = bands(kind < 1.5 ? ${PAL.smoke} : pl, lit, 0.12, 0.5, 0.86);
    if (kind < 1.5 || soft || pl == ${PAL.smoke}) fog *= uDim;                              // smoke is not a light: it sinks into the dark with the rest
    rim = min(rim * (soft ? 0.75 : 1.0), 0.13);                                             // a small puff is not all outline
    fog *= mix(soft ? 0.72 : 0.5, 1.0, ramp(rim * 0.8, z));                                 // the buds are drawn in, too
    col = heat > 0.0 ? bands(pl, heat, 0.22, 0.5, 0.86) : fog;
    push = s.z * 0.2 + front * 0.2 + clamp(heat, 0.0, 1.3) * 0.5;
  } else if (kind < 3.5) {        // ---- a star: the flash of a muzzle or a blow
    float r = length(p), c = (atan(p.y, p.x) / 6.28318 + 0.5) * vSz.y, id = floor(c), s = abs(fract(c) - 0.5) * 2.0;
    float len = 0.5 + 0.5 * hash(id + seed * 7.0);
    float R = mix(0.24, len, pow(1.0 - s, 2.2)) * (1.0 - 0.35 * k);
    f = (R - r) * 0.9 - k * 0.1;
    rim *= 0.8;
    float heat = 1.35 - r * 1.35 / max(len, 0.4) - k * 0.35;
    col = bands(pl, heat, 0.1, 0.4, 0.75);
    push = 0.6 + heat * 0.3;
  } else if (kind > 7.5) {        // ---- a ring of air torn open by something that went through it
    float r = length(p), a = atan(p.y, p.x), n = texture2D(uNoise, vec2(a * 0.24 + seed, k * 0.2 + seed)).r;
    float R = 0.62 + 0.3 * k, w = 0.2 * pow(1.0 - k, 1.5) + 0.01;
    f = min(w - abs(r - R - (n - 0.45) * 0.12), (n - 0.3 - k * 0.45) * 0.5 + 0.1);
    rim *= 0.8 * (1.0 - k); if (f < 0.006) discard; col = bands(pl, 0.95 - k * 0.8 + (r - R) * 1.5, 0.2, 0.45, 0.75); push = 0.2;
  } else if (kind > 6.5) {        // ---- lines flung out from a blow
    float r = length(p), c = (atan(p.y, p.x) / 6.28318 + 0.5) * vSz.y, id = floor(c), h = hash(id + seed * 5.0), g = hash(id * 2.3 + seed);
    float r0 = 0.24 + 0.55 * k + 0.12 * g, r1 = mix(0.55, 1.0, h) * (0.55 + 0.45 * min(1.0, k * 4.0)), t = (r - r0) / max(r1 - r0, 0.02);
    f = t < 0.0 || t > 1.0 ? -1.0 : (0.55 - 0.35 * k) * (1.0 - t) * smoothstep(0.0, 0.12, t) * r * 3.1416 / vSz.y - abs(fract(c) - 0.5 - (g - 0.5) * 0.4) * 6.28318 / vSz.y * r;
    rim *= 0.6 * clamp(1.0 - t, 0.0, 1.0) * (1.0 - k); if (f < 0.004) discard; col = bands(pl, 1.0 - t * 0.7 - k * 0.3, 0.2, 0.42, 0.6); push = 0.8;
  } else if (kind > 5.5) {        // ---- a slit: the line of a cut, open for an instant
    float y = p.y, w = pow(max(1.0 - y * y, 0.0), 1.7) * pow(1.0 - k, 1.7);
    vec4 b = texture2D(uNoise, vec2(y * 0.35 + seed, seed));
    f = w * (0.85 + (b.r - 0.45) * 0.5) - abs(p.x + (b.g - 0.45) * 0.25 * (1.0 - w));
    rim = min(INK * 0.9 / (size * vSz.y), w * 0.45); if (w < 0.05) discard;
    col = bands(pl, f * 1.5 + 0.32, 0.12, 0.42, 0.62); push = 0.75;
  } else if (kind > 4.5) {        // ---- a beam: a pillar of fire falling out of the sky
    float m = (p.y * 0.53 + 0.47) * size, half_ = 0.5 * vSz.y * size;                      // metres up it, and half its width in metres
    float n = texture2D(uNoise, vec2(p.x * 0.07 + seed, m * 0.03 + uTime * 3.1)).r, q = texture2D(uNoise, vec2(p.x * 0.13 - seed, m * 0.055 + uTime * 4.3)).g;
    f = 1.0 - abs(p.x) - (n - 0.25) * 0.55 - k * k * 0.95;
    rim = INK * 1.3 / half_;
    float heat = f * 1.5 + 0.1 - q * 0.5 - k * 0.5;
    col = bands(pl, heat, 0.12, 0.34, 0.6);
  } else {                        // ---- a tail: thick behind the shot, thin far behind
    float y = p.y * 0.53 + 0.47;
    vec4 a = texture2D(uNoise, vec2(p.x * 0.05 + seed, y * 0.35 + uTime * 2.4));
    f = (0.9 * pow(max(1.0 - y, 0.0), 0.9) - abs(p.x)) * sqrt(clamp(y * 14.0 + 0.4, 0.0, 1.0)) - (a.r - 0.35) * 0.9 * y;
    rim *= 1.4 / vSz.y;
    float heat = f * 0.8 + 0.55 * (1.0 - y);
    col = bands(pl, heat, 0.24, 0.5, 0.9);
    push = 0.05 * heat;
  }
  float cover = ramp(0.0, f);
  if (cover < 0.02) discard;
  float ink = 1.0 - ramp(min(rim, 0.3), f);
  col = mix(col, uInk, ink);
  gl_FragDepth = gl_FragCoord.z - size * mix(push, -0.3, step(0.5, ink)) * uInvDepth;
  gl_FragColor = vec4(col, cover * uOwn);
  #include <colorspace_fragment>
}
#endif`;

const seedOf = () => Math.random() * 40;
const WIDE = [0.8, 1, 1, 9, 0.3, 0.05, 0.1, 14, 0.45, 1, 1], PULL = [0.15, 0.9, 0.9, 0.6, 0.1, 0.5, 1.2, 1.2, 0.5, 1, 1];        // by kind; for billows and puffs PULL counts in sizes
function putBlob(a, w, x, y, z, size, k, seed, kind, pal, rot, wide, pull) {
  const [p, d, e] = a, q = w * 4;
  p[q] = x; p[q + 1] = y; p[q + 2] = z; p[q + 3] = size;
  d[q] = k; d[q + 1] = seed; d[q + 2] = kind; d[q + 3] = pal;
  e[q] = Math.cos(rot); e[q + 1] = Math.sin(rot); e[q + 2] = wide; e[q + 3] = kind === BILLOW || kind === PUFF ? size * pull : pull;
}
export const Blobs = {
  // o: { vx, vy, vz, drag (1/s), rise (m/s2), grow (size at the end / size), rot, spin, wide, delay, seed,
  //      pull (how far it stands toward the camera; more the lower it hangs, or the floor would cut it) }
  add(kind, pal, x, y, z, size, life, o = {}) {
    let i = B.n;
    if (i >= MAXB) { i = (Math.random() * MAXB) | 0; if (B.kind[i] !== kind) return; } else B.n++;      // full: like makes way for like
    B.x[i] = x; B.y[i] = y; B.z[i] = z; B.vx[i] = o.vx || 0; B.vy[i] = o.vy || 0; B.vz[i] = o.vz || 0;
    B.drag[i] = o.drag || 0; B.rise[i] = o.rise || 0; B.s0[i] = size; B.s1[i] = size * (o.grow ?? 1);
    B.t[i] = -(o.delay || 0); B.life[i] = life; B.seed[i] = o.seed ?? seedOf(); B.kind[i] = kind; B.pal[i] = PAL[pal] ?? 0;
    B.rot[i] = o.rot || 0; B.spin[i] = o.spin || 0; B.wide[i] = o.wide ?? WIDE[kind]; B.pull[i] = o.pull ?? PULL[kind];
  },
  // Drawn in the coming frame and then forgotten: for things that belong to something that moves (a shot's tail).
  now(kind, pal, x, y, z, size, o = {}) { if (once.length < ONCE) once.push([x, y, z, size, o.k ?? 0.2, o.seed ?? 1, kind, PAL[pal] ?? 0, o.rot || 0, o.wide ?? WIDE[kind], o.pull ?? PULL[kind]]); },
  update(dt) {
    const a = B.set.a;
    let w = 0, n = 0;
    for (let i = 0; i < B.n; i++) {
      const t = B.t[i] + dt;
      if (t >= B.life[i]) continue;
      if (n !== i) move(BCOLS, i, n);
      B.t[n] = t;
      if (t >= 0) {
        const k = t / B.life[n], kind = B.kind[n];
        if (B.drag[n]) { const f = Math.exp(-B.drag[n] * dt); B.vx[n] *= f; B.vy[n] *= f; B.vz[n] *= f; }
        B.vy[n] += B.rise[n] * dt;
        B.x[n] += B.vx[n] * dt; B.y[n] += B.vy[n] * dt; B.z[n] += B.vz[n] * dt; B.rot[n] += B.spin[n] * dt;
        let s = B.s0[n] + (B.s1[n] - B.s0[n]) * (1 - (1 - k) * (1 - k)), y = B.y[n];
        if (kind === TONGUE) { s *= k < 0.18 ? 0.35 + 0.65 * (k / 0.18) : 1; y += s * 0.18 * k; }          // quick to catch, and it climbs as it dies
        putBlob(a, w++, B.x[n], y, B.z[n], s, k, B.seed[n], kind, B.pal[n], B.rot[n], B.wide[n], B.pull[n]);
      }
      n++;
    }
    B.n = n;
    for (const q of once) putBlob(a, w++, ...q);
    once.length = 0;
    B.set.send(w);
  },
  clear() { B.n = 0; once.length = 0; B.set.send(0); },
};

// Fires that never go out (braziers): drawn from a list of their own, which is only sent when one of them changes.
export function standingFire(flames) {
  const set = instanced(flames.length * 3, ['aPos', 'aDat', 'aExt'], SQUARE, BLOB_VERT, BLOB_FRAG, OPAQUE, 3);
  const seeds = flames.map(() => [seedOf(), seedOf(), seedOf()]);
  const place = () => {
    let w = 0;
    flames.forEach((f, i) => {
      if (f.k <= 0.02) return;
      const s = f.s * f.k;
      putBlob(set.a, w++, f.x, f.y, f.z, s * 1.7, 0.1, seeds[i][0], TONGUE, PAL.fire, 0, 0.72, 0.15);
      putBlob(set.a, w++, f.x + s * 0.24, f.y, f.z - s * 0.24, s * 1.05, 0.2, seeds[i][1], TONGUE, PAL.fire, -0.16, 0.8, 0.15);
      putBlob(set.a, w++, f.x - s * 0.22, f.y, f.z + s * 0.22, s * 0.9, 0.2, seeds[i][2], TONGUE, PAL.fire, 0.18, 0.8, 0.15);
    });
    set.send(w);
  };
  place();
  return { mesh: set.mesh, place };
}

// ---------------------------------------------------------------- Bits: sparks, drops, shards, petals
export const CHIP = 0, SPARK = 1, DROP = 2, PETAL = 3;
const MAXP = 700;
const I = () => new Float32Array(MAXP);
const P = {
  n: 0, set: null,
  x: I(), y: I(), z: I(), vx: I(), vy: I(), vz: I(), t: I(), life: I(), size: I(), grav: I(), floor: I(), rot: I(), spin: I(), shape: I(), seed: I(), trail: I(),
  r: I(), g: I(), b: I(), r2: I(), g2: I(), b2: I(),
};
const PCOLS = [P.x, P.y, P.z, P.vx, P.vy, P.vz, P.t, P.life, P.size, P.grav, P.floor, P.rot, P.spin, P.shape, P.seed, P.trail, P.r, P.g, P.b, P.r2, P.g2, P.b2];
const BIT_VERT = /* glsl */`
attribute vec4 aPos;              // x, y, z, half its width
attribute vec4 aDir;              // cos and sin of where it points on the screen, length / width, shape
attribute vec4 aCol;              // colour, seed
varying vec2 vP; flat varying vec4 vDir; flat varying vec4 vCol; flat varying float vHalf;
void main() {
  vP = position.xy; vDir = aDir; vCol = aCol; vHalf = aPos.w;
  vec2 p = position.xy * aPos.w * vec2(aDir.z, 1.0);
  vec4 mv = viewMatrix * vec4(aPos.xyz, 1.0);
  mv.xy += vec2(p.x * aDir.x - p.y * aDir.y, p.x * aDir.y + p.y * aDir.x);
#ifdef RETRO
  mv.xyz *= 1.0 - (0.2 + aPos.w) / max(-mv.z, 1.2 + aPos.w);
#else
  mv.z += 0.2 + aPos.w;
#endif
  gl_Position = projectionMatrix * mv;
}`;
const BIT_FRAG = /* glsl */`#define SOFT 0.06
${HEAD}
varying vec2 vP; flat varying vec4 vDir; flat varying vec4 vCol; flat varying float vHalf;
void main() {
  float shape = vDir.w, seed = vCol.w, rim = 0.0, f;
  vec2 p = vP; vec3 col = vCol.rgb;
  if (shape < 0.5) {              // ---- a shard: a rough polygon, bevelled, each bevel lit by the way it faces
    vec2 L = vec2(-0.34, 0.94); L = vec2(L.x * vDir.x + L.y * vDir.y, L.y * vDir.x - L.x * vDir.y);
    float shade = 1.0; f = 9.0;
    for (int i = 0; i < 5; i++) {
      float j = hash(seed + float(i) * 6.1), a = (float(i) + j * 0.75) * 1.25664; vec2 n = vec2(cos(a), sin(a));
      float d = 0.6 + 0.32 * fract(j * 7.3) - dot(p, n);
      if (d < f) { f = d; shade = 0.25 + 1.35 * max(0.0, 0.3 + 0.7 * dot(n, L)); }
    }
    col *= mix(shade, 1.0, step(0.34, f)) * uDim;
    rim = 0.026 / vHalf;
  } else if (shape < 1.5) {       // ---- a spark: a needle of light with its head in front
    float u = p.x * 0.5 + 0.5, h = max(0.0, (u - 0.78) / 0.22);
    f = pow(u, 0.75) * sqrt(max(0.0, 1.0 - h * h)) - abs(p.y);
    col = mix(col, vec3(1.0), 0.55 * ramp(0.52, f));
  } else if (shape < 2.5) {       // ---- a drop: round in front, drawn out behind
    float u = p.x * 0.5 + 0.5, h = max(0.0, (u - 0.7) / 0.3);
    f = pow(u, 1.5) * 1.15 * sqrt(max(0.0, 1.0 - h * h)) - abs(p.y);
    rim = dot(col, vec3(1.0)) > 0.05 ? 0.022 / vHalf : 0.0;
    col = mix(col, vec3(1.0), 0.6 * ramp(0.72, 1.0 - length((p - vec2(0.42, 0.22)) * vec2(1.4, 1.0)) * 1.1));
  } else { f = 1.0 - max(abs(p.x), abs(p.y)); col *= uDim; }                                 // ---- a petal, a scrap
  float cover = ramp(0.0, f);
  if (cover < 0.02) discard;
#ifndef RETRO
  col = mix(uInk, col, rim > 0.0 ? ramp(min(rim, 0.4), f) : 1.0);
#endif
  gl_FragColor = vec4(col, cover * uOwn);
  #include <colorspace_fragment>
}`;
export const Bits = {
  // a and b: the colour at birth and at death (linear). trail: 0 none, 1 smoke, 2 fire
  add(shape, x, y, z, vx, vy, vz, life, size, grav, floor, a, b, trail = 0) {
    if (P.n >= MAXP) return;
    const i = P.n++;
    P.x[i] = x; P.y[i] = y; P.z[i] = z; P.vx[i] = vx; P.vy[i] = vy; P.vz[i] = vz; P.t[i] = 0; P.life[i] = life; P.size[i] = size;
    P.grav[i] = grav; P.floor[i] = floor; P.rot[i] = Math.random() * TAU; P.spin[i] = (Math.random() - 0.5) * 22; P.shape[i] = shape; P.seed[i] = seedOf(); P.trail[i] = trail ? trail + 0.001 : 0;
    P.r[i] = a.r; P.g[i] = a.g; P.b[i] = a.b; P.r2[i] = b.r; P.g2[i] = b.g; P.b2[i] = b.b;
  },
  update(dt) {
    const thin = Pixels.on ? Pixels.texel * 0.75 : 0.008;             // never thinner than what can be seen
    const [p, d, c] = P.set.a;
    let n = 0;
    for (let i = 0; i < P.n; i++) {
      const t = P.t[i] + dt;
      if (t >= P.life[i]) continue;
      if (n !== i) move(PCOLS, i, n);
      P.t[n] = t;
      P.vy[n] -= P.grav[n] * dt;
      P.x[n] += P.vx[n] * dt; P.y[n] += P.vy[n] * dt; P.z[n] += P.vz[n] * dt; P.rot[n] += P.spin[n] * dt;
      const shape = P.shape[n], size = P.size[n], fy = P.floor[n] + size * 0.4;
      if (P.y[n] < fy && P.vy[n] < 0) {
        P.y[n] = fy;
        if (shape === DROP) { P.vx[n] = P.vz[n] = P.vy[n] = 0; P.t[n] += dt * 3; }                       // a drop stays where it falls
        else { P.vy[n] *= -0.34; P.vx[n] *= 0.6; P.vz[n] *= 0.6; P.spin[n] *= 0.5; if (Math.abs(P.vy[n]) < 0.8) P.trail[n] = 0; }
      }
      const k = t / P.life[n], left = 1 - k, s = size * Math.min(1, left * 2.4);
      if (P.trail[n] && k < 0.7) {                                    // the integer part says what it trails, the rest is a clock
        const kind = P.trail[n] | 0;
        P.trail[n] += dt * 22;
        if ((P.trail[n] | 0) !== kind) {
          P.trail[n] = kind;
          if (kind === 2 && k < 0.4) Blobs.add(BILLOW, 'fire', P.x[n], P.y[n], P.z[n], size * 1.0, 0.45, { grow: 1.6, rise: 1.5, pull: 0.2 });
          else Blobs.add(PUFF, 'smoke', P.x[n], P.y[n], P.z[n], size * 0.85 * (1 - k), 0.42, { grow: 1.9, rise: 1, pull: 0.2 });
        }
      }
      const q = n * 4;
      let cs, sn, half = s * 0.5, long = 1;
      if (shape === SPARK || shape === DROP) {
        const sx = right(P.vx[n], P.vz[n]), sy = upward(P.vx[n], P.vy[n], P.vz[n]), l = Math.hypot(sx, sy);
        if (l > 0.3) { cs = sx / l; sn = sy / l; } else { cs = 0; sn = 1; }
        if (shape === SPARK) { long = 1.4 + (l * 0.042) / Math.max(size, 0.03); } else { half = s * 0.6; long = 1.1 + (l * 0.02) / size; }
      } else {
        cs = Math.cos(P.rot[n]); sn = Math.sin(P.rot[n]);
        if (shape === PETAL) long = 0.15 + 0.85 * Math.abs(Math.sin(P.rot[n] * 1.7 + P.seed[n])); else half = s * 0.68;
      }
      p[q] = P.x[n]; p[q + 1] = P.y[n]; p[q + 2] = P.z[n]; p[q + 3] = Math.max(half, thin);
      d[q] = cs; d[q + 1] = sn; d[q + 2] = long; d[q + 3] = shape;
      const u = left * left;
      c[q] = P.r2[n] + (P.r[n] - P.r2[n]) * u; c[q + 1] = P.g2[n] + (P.g[n] - P.g2[n]) * u; c[q + 2] = P.b2[n] + (P.b[n] - P.b2[n]) * u; c[q + 3] = P.seed[n];
      n++;
    }
    P.n = n;
    P.set.send(n);
  },
  clear() { P.n = 0; P.set.send(0); },
};

// ---------------------------------------------------------------- Marks: flat on the ground
export const RING = 0, SCORCH = 1, BED = 2, POOL = 3;
const MAXM = 72;
const M = { list: [], set: null };
const MARK_VERT = /* glsl */`
attribute vec4 aPos;              // x, y, z, radius
attribute vec4 aDat;              // age 0..1, seed, kind, opacity
attribute vec4 aCol;              // colour (or a palette in r), and the width of a ring or the heat of a scorch
varying vec2 vP; flat varying vec4 vDat; flat varying vec4 vCol; flat varying float vR;
void main() {
  vP = position.xy; vDat = aDat; vCol = aCol; vR = aPos.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(aPos.x + position.x * aPos.w, aPos.y, aPos.z + position.y * aPos.w, 1.0);
}`;
const MARK_FRAG = /* glsl */`${HEAD}
varying vec2 vP; flat varying vec4 vDat; flat varying vec4 vCol; flat varying float vR;
void main() {
  float k = vDat.x, seed = vDat.y, kind = vDat.z, op = vDat.w, r = length(vP);
  if (r > 1.0) discard;
  vec2 d = vP / max(r, 0.001);
  vec3 col; float a;
  if (kind < 0.5) {               // ---- a shock ring: one stroke of a dry brush, breaking up as it spreads
    float n = texture2D(uNoise, d * 0.22 + seed).r, m = texture2D(uNoise, d * 0.62 + seed * 1.9).g;
    float w = vCol.w / vR, edge = 0.95 - 0.05 * n, in1 = edge - w * (0.45 + 0.9 * n) * (1.0 - 0.7 * k);
    float body = ramp(in1, r) * (1.0 - ramp(edge, r));
    float line = 1.0 - ramp(0.012 / vR + 0.004, abs(r - (in1 - w * 0.55)));               // and a thin line inside it
    float gone = ramp(k * 1.25 - 0.45, m);
    float ink = max(ramp(in1 - 0.03 / vR, r) * (1.0 - ramp(edge + 0.035 / vR, r)) - body, 0.0);
    a = max(max(body, line * 0.7), ink * 0.75) * gone * op;
    col = ink > max(body, line * 0.7) ? uSoot : vCol.rgb;
  } else if (kind < 1.5) {        // ---- scorched ground: flung outward, its cracks still glowing at first
    float n = texture2D(uNoise, d * 0.42 + seed).r;
    vec4 q = texture2D(uNoise, vP * 0.34 + seed), s = texture2D(uNoise, vP * 0.9 + seed * 3.1);
    float edge = 0.42 + 0.6 * n * n + 0.2 * (n - 0.5), soot = edge - r + (s.g - 0.5) * 0.22;
    float fleck = ramp(0.84 + r * 0.1, texture2D(uNoise, vP * 1.7 + seed).a);
    float crack = 1.0 - abs(q.r - 0.5) * 2.0;
    float heat = vCol.w * 1.75 - r * 1.1 + (crack - 0.86) * 3.2;
    float hot = ramp(0.0, heat) * step(0.02, vCol.w) * step(r, edge);
    col = mix(uSoot, bands(int(vCol.r + 0.5), heat, 0.22, 0.6, 1.1), hot);
    a = max(max(ramp(0.13, soot) * 0.52, ramp(0.0, soot) * 0.3), max(hot, fleck * 0.6 * (1.0 - r))) * op;
  } else if (kind < 2.5) {        // ---- burning pitch: black crust adrift on fire
    float n = texture2D(uNoise, d * 0.3 + vec2(seed, uTime * 0.05)).r;
    vec2 u = vP * vR * 0.085 + seed;
    float w = texture2D(uNoise, u * 0.6 + uTime * 0.03).a;
    vec4 q = texture2D(uNoise, u + vec2(w * 0.16, w * 0.12 - uTime * 0.045));
    float edge = (0.8 + 0.2 * n) * (1.0 - 0.4 * smoothstep(0.75, 1.0, k)), crack = 1.0 - abs(q.g - 0.5) * 2.0;
    float heat = (crack - 0.8) * 3.4 + (1.0 - r / edge) * 0.4 - smoothstep(0.6, 1.0, k) * 1.1;
    float rim = ramp(edge - 0.1 / vR, r);
    col = mix(uSoot * 0.55 + 0.004, bands(int(vCol.r + 0.5), heat, 0.3, 0.7, 1.1), ramp(0.0, heat) * (1.0 - rim));
    float lip = ramp(edge - 0.19 / vR, r) * (1.0 - ramp(edge - 0.07 / vR, r));                                       // it is deadly up to here
    col = mix(col, bands(int(vCol.r + 0.5), 0.35 + 0.3 * n - k * 0.2, 0.3, 0.7, 1.1), lip * (1.0 - smoothstep(0.8, 1.0, k)));
    a = (1.0 - ramp(edge, r)) * op;
  } else {                        // ---- acid: a film with a bright lip, and bubbles that swell and burst
    float n = texture2D(uNoise, d * 0.26 + seed + uTime * 0.012).r;
    float edge = 0.76 + 0.24 * n, in1 = (edge - r) * vR;
    vec2 g = vP * vR * 1.7 + seed, c = floor(g); float h = fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453);
    float life = fract(uTime * (0.5 + h * 0.7) + h * 9.0), br = length(fract(g) - 0.5 - (h - 0.5) * 0.4), big = 0.36 * life * step(0.45, h);
    float q = texture2D(uNoise, vP * vR * 0.1 + vec2(seed, uTime * 0.03)).b;
    float heat = q * 0.75 + (1.0 - ramp(0.16, in1)) * 0.6;
    heat = mix(heat, 1.2, (1.0 - ramp(big, br)) * ramp(big - 0.09, br) * step(0.05, big));
    col = bands(int(vCol.r + 0.5), heat, 0.4, 0.62, 1.0);
    col *= ramp(0.045, in1);
    a = (1.0 - ramp(edge, r)) * op * 0.94;
  }
  if (a < 0.01) discard;
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`;
export const Marks = {
  // A mark is a plain object that the caller keeps and changes: { x, y, z, r, k, op, a, b, c, w, dead }.
  // a, b, c are a linear colour for a ring; for the others `pal` names a palette. w: width of a ring in
  // metres, or how hot a scorch still is (0..1).
  add(kind, x, y, z, r, o = {}) {
    if (M.list.length >= MAXM) { const i = M.list.findIndex((m) => m.kind === kind && !m.keep); if (i < 0) return { dead: true }; M.list.splice(i, 1)[0].dead = true; }
    const m = { kind, x, y, z, r, k: 0, op: 1, a: 1, b: 1, c: 1, w: 0, seed: seedOf(), dead: false, keep: false, ...o };
    if (o.pal !== undefined) m.a = PAL[o.pal];
    M.list.push(m);
    return m;
  },
  update() {
    const l = M.list, [p, d, c] = M.set.a;
    let w = 0, n = 0;
    for (const m of l) if (!m.dead) l[n++] = m;
    l.length = n;
    for (let ring = 0; ring < 2; ring++) for (const m of l) {           // rings lie over the rest
      if ((m.kind === RING) !== !!ring || m.op <= 0) continue;
      const q = w++ * 4;
      p[q] = m.x; p[q + 1] = m.y; p[q + 2] = m.z; p[q + 3] = m.r;
      d[q] = m.k; d[q + 1] = m.seed; d[q + 2] = m.kind; d[q + 3] = m.op;
      c[q] = m.a; c[q + 1] = m.b; c[q + 2] = m.c; c[q + 3] = m.w;
    }
    M.set.send(w);
  },
  clear() { for (const m of M.list) m.dead = true; this.update(); },
};

// ---------------------------------------------------------------- Warnings: where a blow is about to land
// A white line round the ground that is in danger, and hatching that runs out from where the blow comes from:
// when it reaches the far edge, the blow lands.
export const DISC = 0, LANE = 1, FAN = 2;
const MAXW = 48;
const W = { list: [], set: null };
const WARN_VERT = /* glsl */`
attribute vec4 aPos;              // x, y, z, which kind
attribute vec4 aDat;              // direction, reach, width (of a lane) or angle (of a fan), how far along it is (0..1)
attribute vec4 aExt;              // seconds since it began, opacity
varying vec2 vM; flat varying vec4 vDat; flat varying vec4 vExt; flat varying float vKind;
void main() {
  vDat = aDat; vExt = aExt; vKind = aPos.w;
  float pad = 0.08;
  vM = aPos.w > 0.5 && aPos.w < 1.5 ? vec2((position.x * 0.5 + 0.5) * (aDat.y + pad * 2.0) - pad, position.y * (aDat.z * 0.5 + pad)) : position.xy * (aDat.y + pad);
  float c = cos(aDat.x), s = sin(aDat.x);
  gl_Position = projectionMatrix * viewMatrix * vec4(aPos.x + vM.x * c - vM.y * s, aPos.y, aPos.z + vM.x * s + vM.y * c, 1.0);
}`;
const WARN_FRAG = /* glsl */`#define SOFT 0.028
${HEAD}
varying vec2 vM; flat varying vec4 vDat; flat varying vec4 vExt; flat varying float vKind;
void main() {
  float R = vDat.y, k = vDat.w, t = vExt.x, r = length(vM), in1, front, hatch, far = 0.0;     // in1: metres inside the outline. front: metres behind the running edge
  if (vKind > 0.5 && vKind < 1.5) {
    float across = abs(vM.y);
    in1 = min(vDat.z * 0.5 - across, vM.x);
    front = R * k - vM.x - across * 0.8;
    hatch = fract((vM.x + across * 0.8) / 0.9 - t * 1.6);                                    // chevrons, all pointing the way it will go
    far = smoothstep(0.8, 1.0, vM.x / R);
  } else {
    in1 = R - r; front = R * k - r;
    if (vKind > 1.5) { float a = abs(atan(vM.y, vM.x)); in1 = min(in1, a < vDat.z * 0.5 ? r * sin(min(vDat.z * 0.5 - a, 1.5708)) : -r * sin(min(a - vDat.z * 0.5, 1.5708))); }
    hatch = fract((vM.x + vM.y) / 0.62 + t * 0.35);
  }
  float line = ramp(0.0, in1) * (1.0 - ramp(0.1, in1)), ink = ramp(-0.04, in1) * (1.0 - ramp(0.14, in1));
  float done = ramp(0.0, front) * ramp(0.0, in1), edge = done * (1.0 - ramp(0.09, front));
  float bars = ramp(0.0, 0.25 - abs(hatch - 0.5));
  float inside = ramp(0.0, in1), fill = inside * mix(0.1, 0.12 + 0.54 * bars, done) + done * k * k * 0.14;
  float a = max(max(fill, edge * 0.85), line * 0.95) * (1.0 - far), dark = ink * (1.0 - line) * 0.55 * (1.0 - far);
  a = max(a, dark);
  float under = inside * mix(0.18, 0.42 - 0.24 * bars, done) * (1.0 - far) * (1.0 - a), sum = a + under;        // ink beneath the red, most of it between the bars: they can be told apart without a hue
  if (sum * vExt.y < 0.01) discard;
  gl_FragColor = vec4(((dark > max(fill, line) ? uInk : mix(uHatch, uWarn, max(line, edge))) * a + uInk * under) / sum, sum * vExt.y);          // the edge is ivory; what fills it is red, but not the magenta of a shot that may be on its way through
  #include <colorspace_fragment>
}`;
export const Warnings = {
  // w: { kind, x, y, z, ang, reach, width, k, t, op, dead }: kept and changed by whoever gave it (fx.js)
  add(w) { if (W.list.length >= MAXW) W.list.shift(); W.list.push(w); return w; },
  update() {
    const l = W.list, [p, d, e] = W.set.a;
    let n = 0;
    for (const w of l) if (!w.dead) l[n++] = w;
    l.length = n;
    l.forEach((w, i) => {
      const q = i * 4;
      p[q] = w.x; p[q + 1] = w.y; p[q + 2] = w.z; p[q + 3] = w.kind;
      d[q] = w.ang; d[q + 1] = w.reach; d[q + 2] = w.width; d[q + 3] = w.k;
      e[q] = w.t; e[q + 1] = w.op;
    });
    W.set.send(n);
  },
  clear() { for (const w of W.list) w.dead = true; this.update(); },
};

// ---------------------------------------------------------------- Lights: what fire throws on the set
// The toon materials read these (firelit() in gfx.js). Only the few that matter most are lit at once.
const lights = [];
const HUES = ['fire', 'las', 'bolt', 'foe', 'acid', 'brood', 'boon', 'vita', 'gold'], halos = new Map();
// the palette that comes nearest to the colour of a light: what its halo is painted with
export function haloOf(hex) {
  let best = halos.get(hex); if (best) return best;
  const a = new THREE.Color(hex), n = Math.hypot(a.r, a.g, a.b) || 1; let far = 1e9;
  for (const name of HUES) for (const tone of [ACCENT[name].core, ACCENT[name].mid]) { const b = new THREE.Color(tone), m = Math.hypot(b.r, b.g, b.b) || 1, d = (a.r / n - b.r / m) ** 2 + (a.g / n - b.g / m) ** 2 + (a.b / n - b.b / m) ** 2; if (d < far) { far = d; best = name; } }
  halos.set(hex, best); return best;
}
export const Lights = {
  below: false,              // under the arena: only the lights that belong there
  // o: { color, r (reach), power, dur (seconds; without it the light stays until .dead), flicker, keep }.
  // Returned so that it can be moved. keep: survives the clearing of the pit.
  add(x, y, z, o = {}) {
    const l = { x, y, z, r: o.r ?? 5, col: tint(o.color ?? ACCENT.fire.light), power: o.power ?? 1.5, t: 0, dur: o.dur ?? 0, flicker: o.flicker || 0, ph: Math.random() * TAU, dead: false, below: !!o.below, keep: !!o.keep, now: 0, rank: 0, hue: haloOf(o.color ?? ACCENT.fire.light), halo: o.halo ?? 1 };
    lights.push(l);
    return l;
  },
  // x, z: what the camera looks at; view: how far from there anything can be seen
  update(dt, x, z, view) {
    let n = 0;
    const T = U.uTime.value;
    for (const l of lights) { l.t += dt; if (!l.dead && !(l.dur && l.t >= l.dur)) lights[n++] = l; else l.dead = true; }
    lights.length = n;
    for (const l of lights) {
      const fade = l.dur ? Math.pow(1 - l.t / l.dur, 1.6) : clamp01(l.t / 0.25), d = Math.hypot(l.x - x, l.z - z);
      l.now = l.power * fade * (1 - l.flicker * (0.5 + 0.5 * Math.sin(T * 23 + l.ph) * Math.sin(T * 9.1 + l.ph * 2)));
      l.rank = l.below !== this.below || d - l.r > view ? 0 : (l.now * l.r) / (4 + d);
    }
    lights.sort((a, b) => b.rank - a.rank);
    const f = gfx.fire;
    for (n = 0; n < FIRES && n < lights.length && lights[n].rank > 0.004; n++) {
      const l = lights[n];
      f.world[n].set(l.x, l.y, l.z, l.r); f.col.value[n].set(l.col.r * l.now, l.col.g * l.now, l.col.b * l.now);
    }
    f.n.value = n;
    if (gfx.low && dt > 0) for (const l of lights) if (l.rank > 0.004 && l.halo) { const s = l.r * 0.46 * l.halo; Blobs.now(HALO, l.hue, l.x, l.y + 0.1, l.z, s, { k: Math.min(0.62, l.now * (l.keep ? 0.3 : 0.42)), pull: Math.min(3, s * 0.7) }); }      // every light has a halo
  },
  clear() { for (let i = lights.length - 1; i >= 0; i--) if (!lights[i].keep) { lights[i].dead = true; lights.splice(i, 1); } },
};

// ---------------------------------------------------------------- lava
// Black plates adrift on fire. They part and close as the whole lake turns over.
// hot: how much of it glows (0: a lake with a crust; 1: a full crucible). fine: how small its plates are.
export function lavaMaterial(hot = 0, fine = 1) {
  return new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: /* glsl */`varying vec2 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`${HEAD}
varying vec2 vW;
void main() {
  vec2 u = vW * ${(0.034 * fine).toFixed(4)}; float t = uTime * 0.011;
  float w = texture2D(uNoise, u * 0.8 + vec2(t, -t * 0.7)).a, big = texture2D(uNoise, u * 0.31 - t * 0.9).b;
  vec2 q = u + vec2(w * 0.11 + t * 0.8, w * 0.09 - t);
  float plate = 1.0 - abs(texture2D(uNoise, q).r - 0.5) * 2.0, fine = 1.0 - abs(texture2D(uNoise, q * 2.3 + 0.37).g - 0.5) * 2.0;
  float heat = (plate - 0.735) * 3.2 + (fine - 0.86) * 1.5 * step(0.5, plate) + (big - 0.5) * 1.5 + sin(uTime * 1.7 + big * 14.0) * 0.07 + ${hot.toFixed(2)};
  vec3 crust = mix(uCrust[0], uCrust[1], ramp(0.56, texture2D(uNoise, q * 1.6 + vec2(0.012, -0.015)).b));      // a little relief on the plates
  vec3 col = mix(crust, bands(0, heat, 0.24, 0.62, 1.05), ramp(0.0, heat));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`,
  });
}

// ---------------------------------------------------------------- gas
// A sheet of heavy vapour: three flat tones that part and close, each with a drawn edge.
export function gasMaterial(scale, drift) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uK: { value: 0 } }, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`varying vec2 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`${HEAD}
varying vec2 vW; uniform float uK;
void main() {
  vec2 u = vW * ${scale.toFixed(4)}, d = vec2(${drift[0].toFixed(4)}, ${drift[1].toFixed(4)}) * uTime;
  vec2 w = texture2D(uNoise, u * 0.6 - d * 0.6).ra - 0.5;
  float n = texture2D(uNoise, u + w * 0.16 + d).b * 0.62 + texture2D(uNoise, u * 1.9 + w * 0.22 - d * 1.3).r * 0.38;
  n += (uK - 1.0) * 0.6;
  float a = ramp(0.36, n) * 0.24 + ramp(0.48, n) * 0.18 + ramp(0.6, n) * 0.16;
  float line = 1.0 - min(1.0, min(abs(n - 0.48), min(abs(n - 0.6), abs(n - 0.36))) / max(fwidth(n) * 1.1, 1e-4));
  vec3 col = mix(uFog[0], uFog[1], smoothstep(0.36, 0.62, n)) * (1.0 - 0.6 * line) * uDim;
  gl_FragColor = vec4(col, min(0.92, a + line * 0.22) * min(1.0, uK * 1.6));
  #include <colorspace_fragment>
}`,
  });
}

// ---------------------------------------------------------------- setting up
export function initSprites() {
  U.uNoise.value = gfx.noise.value = noiseTexture();
  U.uPal.value = Object.values(PALS).flat().map(() => new THREE.Vector3());
  mixPalettes(); gfx.onMood.push(mixPalettes);
  U.uInvDepth.value = 1 / (gfx.camera.far - gfx.camera.near);
  M.set = instanced(MAXM, ['aPos', 'aDat', 'aCol'], SQUARE, MARK_VERT, MARK_FRAG, OVERLAY, 1.2);
  B.set = instanced(MAXB + ONCE, ['aPos', 'aDat', 'aExt'], SQUARE, BLOB_VERT, BLOB_FRAG, OPAQUE, 3);
  P.set = instanced(MAXP, ['aPos', 'aDir', 'aCol'], SQUARE, BIT_VERT, BIT_FRAG, OPAQUE, 3);
  W.set = instanced(MAXW, ['aPos', 'aDat', 'aExt'], SQUARE, WARN_VERT, WARN_FRAG, OVERLAY, 2.5);
  for (const q of [M, B, P, W]) gfx.scene.add(everywhere(q.set.mesh));
}
// While the game is held (dt 0), so is the picture.
let clock = 0;
export function updateSprites(dt, x, z, view) {
  clock = (clock + dt) % 1000;
  U.uSoft.value = Pixels.on ? 0.01 : 1; U.uGrain.value = Pixels.on ? 0.14 : 0; U.uOwn.value = Pixels.on && gfx.colour.value ? 0.875 : 1;      // see `own` in pixels.js
  U.uTime.value = Pixels.on ? Math.floor(clock * BEAT) / BEAT : clock;
  U.uDim.value = 0.2 + 0.8 * gfx.dim;
  Lights.update(dt, x, z, view);
  if (dt > 0) { Bits.update(dt); Blobs.update(dt); Marks.update(); Warnings.update(); } else once.length = 0;
}
export function clearSprites() { Blobs.clear(); Bits.clear(); Marks.clear(); Warnings.clear(); Lights.clear(); }
// what flies is also drawn on this layer of the scene
export function spritesOnLayer(layer) { B.set.mesh.layers.enable(layer); P.set.mesh.layers.enable(layer); }
