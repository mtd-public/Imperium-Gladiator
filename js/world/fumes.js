// Poison. A cloud of it has a body. How high it stands over every spot, and how the light falls on it there, is worked out
// once for a picture and laid down in a small map; then every line of sight is followed down into the cloud until it meets it.
// So whoever wades in it is hidden as far as they stand in it, what is higher rises out of it, and its crests stand before its
// hollows. Green, violet or red, as chance will have it; in black and white, too, it keeps its colour.

import { THREE, gfx, cam, everywhere } from '../core/gfx.js';
import { HEAD, U, PAL, Blobs, PUFF } from '../core/sprites.js';
import { Pixels } from '../core/pixels.js';
import { G } from '../state.js';
import { Terrain } from './terrain.js';
import { FUMES } from '../config.js';
import { TAU, clamp01, damp, smooth } from '../core/util.js';

export const HUES = Object.keys(FUMES);
const TILE = 128, COLS = 4, ROWS = 5, MAX = 20, SHEETS = 8, PARTS = 8;      // the map: a cloud has a tile of it, a flood sixteen

// Round buds, big and small, that meet in creases like those of a cauliflower (red, green, blue), and a slow swell to bend
// them by (alpha). It meets itself at the edges. In half floats: from eight bits the light on it would come out in steps.
let seed = 11; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
function bank() {
  const S = 128, d = new Uint16Array(S * S * 4), half = THREE.DataUtils.toHalfFloat; seed = 11;
  [[5, 0.86], [11, 0.84], [21, 0.86]].forEach(([n, R], c) => {
    const p = Array.from({ length: n * n }, (_, i) => [(i % n) + 0.12 + rnd() * 0.76, Math.floor(i / n) + 0.12 + rnd() * 0.76, 0.8 + rnd() * 0.2]);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = (x / S) * n, v = (y / S) * n, i = Math.floor(u), j = Math.floor(v); let h = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const q = p[((j + b + n) % n) * n + ((i + a + n) % n)], ex = ((i + a + n) % n) - (i + a), ey = ((j + b + n) % n) - (j + b);
        const l = 1 - ((q[0] - ex - u) ** 2 + (q[1] - ey - v) ** 2) / (R * R); if (l > 0) h = Math.max(h, Math.sqrt(l) * q[2]);
      }
      d[(y * S + x) * 4 + c] = half(h);
    }
  });
  const n = 4, g = Array.from({ length: n * n }, rnd), s = (t) => t * t * (3 - 2 * t);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = (x / S) * n, v = (y / S) * n, i = Math.floor(u), j = Math.floor(v), a = s(u - i), b = s(v - j), at = (p, q) => g[((j + q) % n) * n + ((i + p) % n)];
    d[(y * S + x) * 4 + 3] = half((at(0, 0) * (1 - a) + at(1, 0) * a) * (1 - b) + (at(0, 1) * (1 - a) + at(1, 1) * a) * b);
  }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat, THREE.HalfFloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

const parts = Array.from({ length: PARTS }, () => new THREE.Vector4());
const V = { ...U, uBank: { value: null }, uMap: { value: null }, uPart: { value: parts }, uParts: { value: 0 }, uMark: { value: 0.78 }, uWide: { value: 0.055 } };

// ---- the map ----
const LAY_VERT = /* glsl */`
attribute vec4 aAt;               // x and z of its middle, how far it reaches; 1: level as far as its edge, 0: a dome
attribute vec4 aHow;              // how high it is in metres, how much of it there is, and where in the bank it lies
attribute vec4 aOwn;              // its place on the map: the middle, and half as wide and as high as it is
varying vec2 vW; flat varying vec4 vAt, vHow;
void main() { vAt = aAt; vHow = aHow; vW = aAt.xy + position.xy * aAt.z; gl_Position = vec4(aOwn.xy + position.xy * aOwn.zw, 0.0, 1.0); }`;
// Red: how high it stands over a spot, 0..1. Green: how light it is there, for the drawn pictures. Great round billows that roll through one another,
// and smaller ones upon them. The drawn pictures have fewer and plainer ones, for they are cut into flat tones.
const LAY = /* glsl */`
varying vec2 vW; flat varying vec4 vAt, vHow;
uniform sampler2D uBank; uniform float uTime; uniform vec4 uPart[${PARTS}]; uniform int uParts;
vec2 bend;
float top(vec2 w) {
  vec2 o = (w - vAt.xy) / vAt.z, p = w * 0.082 + vHow.zw; float d = dot(o, o), k = vHow.y, t = uTime; if (d >= 1.0) return -0.4;
  float whole = vAt.w > 0.5 ? 1.0 - 0.6 * smoothstep(0.81, 1.0, d) : sqrt(1.0 - d * 0.8);
  for (int i = 0; i < uParts; i++) { vec2 q = (w - uPart[i].xy) / uPart[i].z; whole -= uPart[i].w * max(0.0, 1.0 - dot(q, q)); }       // it parts before whoever goes through it
#ifdef RETRO
  float a = texture2D(uBank, p + bend + t * vec2(0.013, 0.007)).r, b = texture2D(uBank, p * 1.27 - bend * 0.9 + t * vec2(-0.011, -0.014) + 0.41).r;
  vec4 s = texture2D(uBank, p * 1.45 + bend * 1.5 + t * vec2(-0.012, 0.021));
  float big = max(a, b * 0.96); big *= big; float n = clamp(big * 0.8 + (s.g - 0.45) * (0.14 + 0.26 * big) + (s.b - 0.5) * 0.12 * big + 0.05, 0.0, 1.0);
#else
  float a = texture2D(uBank, p * 0.8 + bend + t * vec2(0.012, 0.007)).r, b = texture2D(uBank, p * 1.4 - bend * 0.9 + t * vec2(-0.011, -0.014) + 0.41).r;
  float c = texture2D(uBank, p * 1.1 + bend * 1.3 + t * vec2(-0.012, 0.018)).g, big = pow(max(a, b * 0.9), 1.6), n = max(big, c * c * (0.35 + 0.5 * big));
#endif
  if (vAt.w < 0.5) whole *= 1.0 - smoothstep(0.3, 1.0, d + (0.5 - n) * 0.6);                       // a torn edge
  return (0.18 + 0.84 * n) * max(whole, 0.0) * k - (1.0 - k) * 0.45 * (1.0 - n);
}
void main() {
  vec2 w = vW, p = w * 0.082 + vHow.zw; float high = vHow.x, e = 0.16;
  bend = (vec2(texture2D(uBank, p * 0.41 + uTime * vec2(-0.007, 0.004)).a, texture2D(uBank, p * 0.47 + 0.5 + uTime * vec2(0.005, 0.006)).a) - 0.5) * 0.44;
#ifndef RETRO
  bend *= 0.42;
#endif
  float y = top(w); if (y < -0.12) { gl_FragColor = vec4(0.0); return; }
#ifdef RETRO
  gl_FragColor = vec4(y, 0.0, 0.0, 1.0); return;
#endif
  vec3 n = normalize(vec3((y - top(w + vec2(e, 0.0))) * high / e, 1.0, (y - top(w + vec2(0.0, e))) * high / e));
  gl_FragColor = vec4(y, 0.05 + y * 0.12 + dot(n, vec3(-0.686, 0.609, -0.398)) * 0.8 - 0.12 * smoothstep(0.0, 0.3, top(w + vec2(-0.33, -0.23)) - y - 0.34 / high), 0.0, 1.0);
}`;

// ---- the picture ----
const VERT = /* glsl */`
attribute vec4 aAt;               // x, y, z of its middle on the ground, and how far it reaches
attribute vec4 aHow;              // the height of this sheet, 0..1; how high the whole is, in metres; how much of it there is; its palette
attribute vec4 aOwn;              // its corner on the map, and how wide and high it is there
varying vec3 vW; flat varying vec4 vAt, vHow, vOwn;
void main() {
  float r = aAt.w + aHow.y * 1.6; vAt = aAt; vHow = aHow; vOwn = aOwn;
  vW = aAt.xyz + vec3(position.x * r, aHow.x * aHow.y, position.y * r);
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;
const SEEK = /* glsl */`${HEAD}
varying vec3 vW; flat varying vec4 vAt, vHow, vOwn; uniform sampler2D uMap;
vec3 to; vec2 way; float len;
void look() {                     // the line of sight, for each height of the cloud it goes down
  to = isOrthographic ? -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) : normalize(vW - cameraPosition);
  len = vHow.y / max(-to.y, 0.25); way = to.xz * len;
}
vec2 cloud(float h, float from, vec2 off) {      // the higher, the further it leans over
  vec2 o = (vW.xz + way * (from - h) + vec2(0.3, 0.12) * h + off - vAt.xz) / vAt.w; if (max(abs(o.x), abs(o.y)) > 0.995) return vec2(0.0);
  return textureLod(uMap, vOwn.xy + (o * 0.5 + 0.5) * vOwn.zw, 0.0).rg;
}`;
// The 64-bit picture: thick smoke. Every sheet gathers what the line of sight goes through as far as the next.
const SMOKE = /* glsl */`${SEEK}
uniform float uPart;
void main() {
  look();
  float part = uPart * 0.5, h = vHow.x - part * bayer(gl_FragCoord.xy), left = 1.0, up = 0.26 / vHow.y; vec3 sum = vec3(0.0); int pl = int(vHow.w + 0.5);
  for (int j = 0; j < 2; j++, h -= part) {
    if (h < 0.0) break;
    vec2 c = cloud(h, vHow.x, vec2(0.0)); float f = c.r - h; if (f <= 0.0) continue;
    float a = 1.0 - exp(-9.0 * smoothstep(0.0, 0.16, f) * part * len), lit = f - cloud(h, vHow.x, vec2(-0.25, -0.18)).r + h + up;      // less of it between here and the light: brighter
    sum += left * a * bands(pl, h * 0.7 / max(vHow.z, 0.55) - 0.14 + (lit - 0.2) * 1.3, 0.12, 0.4, 0.82); left *= 1.0 - a;
  }
  if (left > 0.995) discard;
  gl_FragColor = vec4(sum / (1.0 - left) * mix(1.0, uDim, 0.45), 1.0 - left);
  #include <colorspace_fragment>
}`;
// The drawn pictures: a skin of round billows in flat tones, with a line where one stands before another. What wades in it is
// seen for a hand's breadth, and then no more: a thin veil first, and the body of it a little behind.
const DRAWN = /* glsl */`${SEEK}
uniform mat4 projectionMatrix; uniform float uVeil, uMark;
void main() {
  look();
  const int N = 16; float h1 = 1.0, f1 = -1.0, h = 1.0; vec2 c = vec2(0.0);
  for (int i = 1; i <= N; i++) { h = 1.0 - float(i) / float(N); c = cloud(h, 1.0, vec2(0.0)); if (c.r > h) break; h1 = h; f1 = c.r - h; }
  if (c.r <= h) discard;
  for (int i = 0; i < 4; i++) { float m = mix(h, h1, clamp((c.r - h) / (c.r - h - f1), 0.2, 0.8)); vec2 g = cloud(m, 1.0, vec2(0.0)); if (g.r > m) { h = m; c = g; } else { h1 = m; f1 = g.r - m; } }
  float far = len * (1.0 - h), tone = c.g; int pl = int(vHow.w + 0.5);
  vec4 at = projectionMatrix * viewMatrix * vec4(vW + to * (far + (uVeil > 0.5 ? 0.0 : 0.17)), 1.0); gl_FragDepth = at.z / at.w * 0.5 + 0.5;
  if (uGrain > 0.0) tone += (bayer(gl_FragCoord.xy) - 0.5) * uGrain;
  vec3 deep = uPal[pl * 4], mid = uPal[pl * 4 + 1], core = uPal[pl * 4 + 2];
  vec3 col = mix(mix(mix(mix(deep, mid, ramp(0.39, tone)), mix(mid, core, 0.3), ramp(0.53, tone)), mix(mid, core, 0.8), ramp(0.71, tone)), uPal[pl * 4 + 3], ramp(0.92, tone));
  col = mix(col, deep * 0.7, smoothstep(0.35, 0.7, fwidth(far)));
  gl_FragColor = vec4(col * mix(1.0, uDim, 0.45), uVeil > 0.5 ? 0.45 : uMark);
  #include <colorspace_fragment>
}`;
// A single cloud, drawn: a heap of round billows, each a ball in flat tones, with one line about the whole of it. The line is a
// dark disc behind every ball, a little larger: it is seen where no other ball stands close behind.
const BALLS = 34, LOOSE = 7;
const BALL_VERT = /* glsl */`
attribute vec4 aAt;               // the middle of a billow, and how big it is
attribute vec4 aHow;              // its palette; how much lighter it is for lying near the heart of the cloud; a number of its own; 1: the disc behind it
varying vec2 vP; flat varying vec4 vAt, vHow; flat varying vec3 vR, vU, vB; uniform float uWide;
void main() {
  vAt = aAt; vHow = aHow; vP = position.xy * (1.1 + aHow.w * uWide / max(aAt.w, 0.01));
  vR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); vU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); vB = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  gl_Position = projectionMatrix * viewMatrix * vec4(aAt.xyz + (vR * vP.x + vU * vP.y) * aAt.w, 1.0);
}`;
const BALL = /* glsl */`${HEAD}
varying vec2 vP; flat varying vec4 vAt, vHow; flat varying vec3 vR, vU, vB; uniform float uWide, uMark, uVeil; uniform mat4 projectionMatrix; uniform sampler2D uBank;
void main() {
  float sheer = 0.95, a = atan(vP.y, vP.x), d = length(vP), s = vHow.z * 6.2832, rim = 0.98 + 0.036 * sin(a * 3.0 + s + uTime * 0.8) + 0.018 * sin(a * 5.0 - s * 3.0 - uTime * 1.1); int pl = int(vHow.x + 0.5);
  vec3 deep = uPal[pl * 4], mid = uPal[pl * 4 + 1], core = uPal[pl * 4 + 2], at, col;
  if (vHow.w > 0.5) { if (d > rim + uWide / vAt.w) discard; at = vAt.xyz + (vR * vP.x + vU * vP.y - vB * 0.45) * vAt.w; col = deep * 0.9; }
  else {
    if (d > rim) discard;
    vec2 q = vP / rim; float z = sqrt(max(0.0, 1.0 - dot(q, q))); vec3 n = vR * q.x + vU * q.y + vB * z; at = vAt.xyz + n * vAt.w * vec3(1.0, 0.94, 1.0);
    float lump = texture2D(uBank, q * 0.13 + vHow.z * 3.7 + uTime * vec2(0.006, -0.01)).g - 0.6;
    float crest = smoothstep(0.62, 0.95, length(q)) * smoothstep(0.1, 0.8, dot(normalize(q + 1e-4), vec2(-0.45, 0.89)));      // light along its upper edge
    float tone = 0.42 + 0.22 * dot(n, vec3(-0.686, 0.609, -0.398)) + vHow.y + lump * 0.2 * z + 0.42 * crest + 0.14 * smoothstep(0.1, -0.7, n.y); sheer = mix(0.6, 0.96, smoothstep(0.25, 0.95, length(q)));
    if (uGrain > 0.0) tone += (bayer(gl_FragCoord.xy) - 0.5) * uGrain;
    col = mix(mix(mix(mix(mix(deep, mid, 0.55), mid, ramp(0.3, tone)), mix(mid, core, 0.4), ramp(0.46, tone)), core, ramp(0.64, tone)), uPal[pl * 4 + 3], ramp(0.88, tone));
  }
  vec4 c = projectionMatrix * viewMatrix * vec4(at, 1.0); gl_FragDepth = c.z / c.w * 0.5 + 0.5;
  gl_FragColor = vec4(col * mix(1.0, uDim, 0.45), uVeil > 0.5 ? sheer : vHow.w < 0.5 && col.g + col.r > 0.72 ? 0.875 : uMark);      // what is light in it, glows
  #include <colorspace_fragment>
}`;

const SQUARE = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], eye = new THREE.Camera(), rgb = new THREE.Color();
function many(max, names = ['aAt', 'aHow', 'aOwn']) {      // a square drawn many times over, with four numbers under each name for every one
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SQUARE), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0;
  const at = names.map((name) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; });
  return { g, a: at.map((q) => q.array), send(n) { g.instanceCount = n; for (const q of at) { q.clearUpdateRanges(); q.addUpdateRange(0, n * 4); q.needsUpdate = true; } } };
}

export const Fumes = {
  list: [], smoke: [], drawn: [], n: 0,

  init() {
    V.uBank.value = bank(); this.see = many(MAX * SHEETS); this.lay = many(MAX);
    this.rt = new THREE.WebGLRenderTarget(COLS * TILE, ROWS * TILE, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); V.uMap.value = this.rt.texture;
    const over = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
    const solid = { blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor };
    const made = (geo, vertexShader, fragmentShader, uniforms, how, order) => {
      const mat = new THREE.ShaderMaterial({ uniforms: { ...V, ...uniforms }, vertexShader, fragmentShader, ...over, ...how }), m = new THREE.Mesh(geo, mat);
      m.frustumCulled = false; m.renderOrder = order; gfx.onLow.push(() => { mat.needsUpdate = true; }); return m;
    };
    const put = (m) => { m.visible = false; gfx.scene.add(everywhere(m)); return m; };
    this.smoke = [put(made(this.see.g, VERT, SMOKE, { uPart: { value: 1 / SHEETS } }, {}, 2.2))];
    this.drawn = [put(made(this.see.g, VERT, DRAWN, { uVeil: { value: 0 } }, solid, 2.2)), put(made(this.see.g, VERT, DRAWN, { uVeil: { value: 1 } }, {}, 2.21))];
    this.heap = many(MAX * (BALLS + LOOSE) * 2, ['aAt', 'aHow']);
    // its nearest surface first, with its mark, and then the colour of that alone: so the ground shows through it, and its own far side does not
    const keep = { blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor };
    this.balls = [put(made(this.heap.g, BALL_VERT, BALL, { uVeil: { value: 0 } }, { ...keep, depthWrite: true }, 2.18)), put(made(this.heap.g, BALL_VERT, BALL, { uVeil: { value: 1 } }, {}, 2.19))];
    this.scene = new THREE.Scene(); this.scene.add(made(this.lay.g, LAY_VERT, LAY, {}, { ...solid, depthTest: false }, 0));
    gfx.before.push(() => this.map());
  },
  // r: how far it reaches; high: how high it stands when it is all there; even: level as far as its edge. Its `k` says how much of it there is.
  add(x, y, z, o = {}) {
    const c = { x, y, z, r: o.r ?? 3, high: o.high ?? 1.2, even: !!o.even, hue: o.hue || HUES[0], k: 0, u: Math.random(), v: Math.random(), dead: false };
    this.list.push(c); return c;
  },
  clear() { this.list.length = 0; wakes.clear(); this.show(0); },
  show(n, balls = 0) { this.n = n; for (const m of this.smoke) m.visible = n > 0 && gfx.low; for (const m of this.drawn) m.visible = n > 0 && !gfx.low; for (const m of this.balls) m.visible = balls > 0; },

  // The cloud (not a flood: see terrain.js) that a body stands in with its feet at that height, if it is thick enough to choke on.
  // mine: the gladiator's own (game/poison.js) does them no harm.
  thickAt(x, y, z) { for (const c of this.list) if (!c.even && !c.mine && c.k > 0.5 && y > c.y - 1 && y < c.y + c.high * 0.55 * c.k && Math.hypot(x - c.x, z - c.z) < c.r * 0.82) return c; return null; },

  update(dt) {
    const L = this.list; for (let i = L.length - 1; i >= 0; i--) if (L[i].dead) L.splice(i, 1);
    let seen = L.filter((c) => c.k > 0.012); if (!seen.length) return this.show(0);
    this.part(dt, seen);
    if (dt > 0 && gfx.low) for (const c of seen) this.wisps(dt, c);
    const balls = gfx.low ? 0 : this.roll(dt, seen), lie = gfx.low ? 1 : 0.36;      // drawn, a single cloud is a heap of billows over a low mist
    let free = seen.some((c) => c.even) ? COLS * 4 : 0;               // a flood has the first four rows
    seen = seen.filter((c) => { if (c.even) { c.tile = [0, 0, 4]; return true; } if (free >= COLS * ROWS) return false; c.tile = [free % COLS, Math.floor(free / COLS), 1]; free++; return true; });
    seen.sort((a, b) => a.x + a.z - b.x - b.z);                       // the far ones first
    const [A, H, O] = this.see.a, [a, h, o] = this.lay.a, sheets = gfx.low ? [SHEETS, 7, 6, 5][gfx.strain || 0] : 1; let n = 0, m = 0;      // the drawn cloud is one skin, the smoke is so many sheets
    for (const c of seen) {
      const [tx, ty, ts] = c.tile, w = ts / COLS, t = ts / ROWS, q = m++ * 4;
      a[q] = c.x; a[q + 1] = c.z; a[q + 2] = c.r; a[q + 3] = c.even ? 1 : 0; h[q] = c.even ? c.high : c.high * lie; h[q + 1] = c.k; h[q + 2] = c.u; h[q + 3] = c.v;
      o[q] = (tx / COLS + w / 2) * 2 - 1; o[q + 1] = (ty / ROWS + t / 2) * 2 - 1; o[q + 2] = w; o[q + 3] = t;
      for (let i = 0; i < sheets && i / sheets < c.k * 1.06 + 0.01; i++) {
        const p = n++ * 4; A[p] = c.x; A[p + 1] = c.y; A[p + 2] = c.z; A[p + 3] = c.r; H[p] = (i + 1) / sheets; H[p + 1] = c.even ? c.high : c.high * lie; H[p + 2] = c.k; H[p + 3] = PAL['fume_' + c.hue]; O[p] = tx / COLS; O[p + 1] = ty / ROWS; O[p + 2] = w; O[p + 3] = t;
      }
    }
    this.smoke[0].material.uniforms.uPart.value = 1 / sheets; V.uMark.value = Pixels.on ? 0.875 : 0.78;
    this.see.send(n); this.lay.send(m); this.show(n, balls);
  },
  // The billows of the single clouds: they shoot up out of the middle, roll over, run out along the ground and sink away at the edge. A few small ones come loose.
  roll(dt, seen) {
    const [A, H] = this.heap.a; let n = 0;
    const ball = (c, x, y, z, s, heat, own) => { for (let line = 0; line < 2; line++) { const p = n++ * 4; A[p] = x; A[p + 1] = y; A[p + 2] = z; A[p + 3] = s; H[p] = PAL['fume_' + c.hue]; H[p + 1] = heat; H[p + 2] = own; H[p + 3] = line; } };
    for (const c of seen) {
      if (c.even) continue; c.t = (c.t || c.u * 9) + dt; const high = c.high * 1.25;
      for (let i = 0; i < BALLS; i++) {
        const own = (i * 0.754877 + c.u) % 1, t = (i / BALLS + c.t * 0.09) % 1, a = i * 2.399963 + c.v * TAU + t * 0.5, d = c.r * (0.03 + 0.92 * smooth((t - 0.06) / 0.94) ** 0.62);
        const there = clamp01(c.k * 1.55 - 0.55 * (0.6 * t + 0.4 * own)), x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d;
        let s = c.r * (0.14 + 0.12 * own) * (1.12 - 0.44 * t) * (0.35 + 0.65 * Math.min(1, t * 6)) * clamp01((1 - t) * 4) ** 0.7 * there ** 0.6;
        for (let q = 0; q < V.uParts.value; q++) { const w = parts[q], k = 1 - Math.hypot(x - w.x, z - w.y) / (w.z + s * 0.6); if (k > 0) s *= 1 - Math.min(0.75, k * w.w * 2.1); }
        if (s > 0.05) ball(c, x, c.y + high * 0.95 * Math.min(1, t * 5.5) ** 0.7 * (1 - 0.95 * smooth((t - 0.12) / 0.7)) * (0.4 + 0.6 * there) + 0.05 * Math.sin(c.t * 1.3 + own * TAU), z, s, 0.34 * (0.62 - t), own);
      }
      for (let i = 0; i < LOOSE; i++) {
        const own = (i * 0.6180339 + c.v) % 1, f = c.t * (0.3 + 0.12 * own) + own, t = f % 1, a = Math.floor(f) * 2.4 + i * 1.7 + c.u * TAU, d = c.r * (0.15 + 0.55 * ((own * 7.3 + Math.floor(f) * 0.37) % 1)), s = c.r * 0.085 * (1.25 - t) * Math.min(1, t * 7) * c.k;
        if (s > 0.04) ball(c, c.x + Math.cos(a) * d + t * 0.35, c.y + high * 0.75 + t * c.r * 0.42, c.z + Math.sin(a) * d - t * 0.1, s, 0.17 * (1 - t), own);
      }
    }
    this.heap.send(n); return n;
  },
  // Before every picture, so that it is there again when a phone has thrown everything away.
  map() {
    if (!this.n) return; const r = gfx.renderer, was = r.getRenderTarget(), al = r.getClearAlpha(); r.getClearColor(rgb);
    r.setRenderTarget(this.rt); r.setClearColor(0x000000, 0); r.clear(true, false, false); r.render(this.scene, eye); r.setRenderTarget(was); r.setClearColor(rgb, al);
  },

  // What comes loose from the crests, and drifts off.
  wisps(dt, c) {
    const x0 = cam.tx + cam.panX, z0 = cam.tz + cam.panZ, wide = Math.min(c.r, Math.max(cam.viewW, cam.viewH, gfx.view.k * 30) * 0.62), rate = c.even ? 15 : 1.2 + c.r * 1.1;
    for (let k = rate * c.k * dt; k > Math.random(); k--) {
      const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * wide * 0.92, x = (c.even ? x0 : c.x) + Math.cos(a) * d, z = (c.even ? z0 : c.z) + Math.sin(a) * d, s = 0.5 + Math.random() * 0.75;
      if (Math.hypot(x - c.x, z - c.z) > c.r * 0.93 || Terrain.heightAt(x, z) > c.y + 0.4) continue;
      Blobs.add(PUFF, 'fume_' + c.hue, x, c.y + c.high * c.k * (0.45 + Math.random() * 0.25), z, s, 1.5 + Math.random() * 1.3, { vx: 0.3 + Math.random() * 0.3, vy: 0.22 + Math.random() * 0.3, vz: 0.1, grow: 1.9, spin: (Math.random() - 0.5) * 0.6, pull: 0.5 });
    }
  },
  // Bodies open a way for themselves, and it closes behind them. A small one opens it wide, or nobody would see it coming.
  part(dt, seen) {
    const p = G.player, near = [p.mount || p, ...G.enemies].filter((e) => e && e.alive !== false && seen.some((c) => e.y < c.y + c.high && Math.hypot(e.x - c.x, e.z - c.z) < c.r + 1));
    for (const e of near) if (!wakes.has(e)) wakes.set(e, { x: e.x, z: e.z, k: 0, r: Math.max(1.1, (e.r || 0.5) * 2) });
    let n = 0;
    for (const [e, w] of wakes) {
      const on = near.includes(e); w.k = damp(w.k, on ? 1 : 0, on ? 6 : 1.6, dt);
      if (on) { w.x = damp(w.x, e.x, 5, dt); w.z = damp(w.z, e.z, 5, dt); } else if (w.k < 0.03) { wakes.delete(e); continue; }
      if (n < PARTS) parts[n++].set(w.x, w.z, w.r, ((e.height || 1.8) < 1.2 ? 0.62 : 0.4) * w.k);
    }
    V.uParts.value = n;
  },
};
const wakes = new Map();
