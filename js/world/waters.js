// Water: what is in the Well and runs over from it, the black lake far below, and the flooded cistern of the Gyre.

import { THREE, gfx } from '../core/gfx.js';
import { HEAD, U } from '../core/sprites.js';
import { FUMES } from '../config.js';

const WATER_V = /* glsl */`varying vec2 vU; varying vec3 vP; void main() { vU = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// kind 0: the Well, rings run out from where the drops fall. 1: the runnel. 2: the fall off the edge. 3: the black water far below. 4: a pool between causeways, and the ripples that cross it
export function waterMaterial(kind) {
  const u = { ...U, uColour: gfx.colour, uDrop: { value: 9 } };
  return new THREE.ShaderMaterial({
    uniforms: u, transparent: kind === 2, depthWrite: kind !== 2, vertexShader: WATER_V,
    fragmentShader: /* glsl */`${HEAD}
varying vec2 vU; varying vec3 vP; uniform float uColour, uDrop;
const vec3 HOT = vec3(0.80, 1.0, 0.92), LIT = vec3(0.30, 0.80, 0.68), MID = vec3(0.045, 0.40, 0.36), LOW = vec3(0.004, 0.105, 0.125);
void main() {
  float a = 1.0, h; vec3 col;
${kind === 4 ? `
  vec2 q = vP.xz * 0.06; float n = texture2D(uNoise, q + uTime * 0.008).r + texture2D(uNoise, q * 2.1 - uTime * 0.013).b - 1.0, web = 1.0 - abs(texture2D(uNoise, q * 1.6 + n * 0.06 - uTime * 0.007).g - 0.5) * 2.0;
  h = 0.16 + n * 0.5 + smoothstep(0.88, 0.98, web) * 0.4;` : kind === 0 ? `
  float r = length(vP.xz); vec2 q = vP.xz * 0.11; float n = texture2D(uNoise, q + uTime * 0.013).r + texture2D(uNoise, q * 1.9 - uTime * 0.021).b - 1.0;
  float ring = r - uDrop * 1.9, w = exp(-uDrop * 0.75) * smoothstep(0.5, 0.05, abs(ring)) + exp(-uDrop * 0.9) * smoothstep(0.35, 0.05, abs(ring + 0.75)) * 0.8;
  h = 0.62 - r * 0.13 + n * 0.55 + w * 0.95;
  float web = 1.0 - abs(texture2D(uNoise, q * 1.3 + n * 0.05 - uTime * 0.009).g - 0.5) * 2.0; h += smoothstep(0.86, 0.97, web) * 0.22;` : kind === 1 ? `
  float n = texture2D(uNoise, vec2(vU.x * 0.9 - uTime * 0.07, vU.y * 0.16)).r; h = 0.22 + n * 0.62 - abs(vU.y - 0.5) * 0.7;` : kind === 2 ? `
  float n = texture2D(uNoise, vec2(vU.x * 0.35, vU.y * 0.62 + uTime * 0.42)).r, m = texture2D(uNoise, vec2(vU.x * 0.9 + 0.3, vU.y * 1.3 + uTime * 0.6)).b;
  h = 0.25 + n * 0.5 + m * 0.35 - abs(vU.x - 0.5) * 0.9; a = smoothstep(0.02, 0.75, vU.y) * ramp(0.12, 0.5 - abs(vU.x - 0.5) + (n - 0.5) * 0.24);` : `
  vec2 q = vP.xz * 0.022; float n = texture2D(uNoise, q + uTime * 0.004).r, m = 1.0 - abs(texture2D(uNoise, q * 2.6 - uTime * 0.006).g - 0.5) * 2.0;
  float pool = exp(-length(vP.xz - vec2(9.5, 9.5)) * 0.12); h = n * 0.16 + smoothstep(0.955, 0.998, m) * (0.05 + pool * 0.5) + pool * 0.26 - 0.05;`}
  col = mix(mix(mix(${kind === 3 ? 'vec3(0.0007, 0.0013, 0.0042)' : 'LOW'}, MID * ${kind === 3 ? '0.34' : '1.0'}, ramp(0.26, h)), LIT, ramp(0.62, h)), HOT, ramp(0.98, h));
  if (uColour < 0.5) col = vec3(dot(col, vec3(0.2126, 0.7152, 0.0722)));
  gl_FragColor = vec4(col, a * ${kind === 2 ? '0.9' : kind === 3 ? '1.0' : 'uOwn'});
  #include <colorspace_fragment>
}` });
}

// The mire of the Blight: thick, and never still. Blisters rise in it, stand for a moment, and burst. It has the colour of the poison that
// rises from it, and keeps it in black and white.
const MIRE = { uDeep: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uCore: { value: new THREE.Color() }, uHot: { value: new THREE.Color() } };
export function setMire(hue) { const A = FUMES[hue]; if (!A) return; MIRE.uDeep.value.set(A.deep); MIRE.uMid.value.set(A.mid); MIRE.uCore.value.set(A.core); MIRE.uHot.value.set(A.hot); }
setMire('green');
let mire = null, spill = null;
export const TIDE = { uFront: { value: 12 }, uHub: { value: new THREE.Vector2() } };          // a sheet of it that runs in over a floor from all sides: how near to the middle it has come
const TONES = /* glsl */`vec3 tones(float h) { return mix(mix(mix(mix(uDeep * 0.55, mix(uDeep, uMid, 0.34), ramp(0.24, h)), mix(uDeep, uMid, 0.8), ramp(0.44, h)), mix(uMid, uCore, 0.6), ramp(0.66, h)), uHot, ramp(0.95, h)); }`;
// near(x, z): how far it is from there to whatever stands in it, and how far to the edge of a shadow (less than nothing: within one)
function sheet(nx, nz, at, y, near, mat) {
  const P = [], N = [], I = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const [x, z] = at(i / nx, j / nz); P.push(x, y, z); N.push(...near(x, z)); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * (nx + 1) + i; I.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aNear', new THREE.Float32BufferAttribute(N, 2)); g.setIndex(I); g.computeBoundingSphere();
  return new THREE.Mesh(g, mat);
}
// a lake with four sides: [x0, x1, z0, z1]; and one that lies round something
export const mirePool = ([a, b, c, d], y, near) => sheet(Math.round((b - a) / 0.4), Math.round((d - c) / 0.4), (u, v) => [a + (b - a) * u, c + (d - c) * v], y, near, (mire ??= skin()));
const about = (cx, cz, r0, r1) => (u, v) => { const a = u * Math.PI * 2, r = r1 + (r0 - r1) * v; return [cx + Math.cos(a) * r, cz + Math.sin(a) * r]; };
export const mireRing = ([cx, cz, r0, r1], y, near) => sheet(Math.round((r1 * Math.PI * 2) / 0.4), Math.round((r1 - r0) / 0.4), about(cx, cz, r0, r1), y, near, (mire ??= skin()));
export function mireTide([cx, cz, r0, r1], y) { TIDE.uHub.value.set(cx, cz); return sheet(96, 3, about(cx, cz, r0, r1), y, () => [3, 3], skin(true)); }
function skin(tide = false) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, ...MIRE, ...(tide ? TIDE : {}) }, vertexShader: /* glsl */`attribute vec2 aNear; varying vec2 vNear; varying vec3 vP; void main() { vNear = aNear; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`${HEAD}
varying vec2 vNear; varying vec3 vP; uniform vec3 uDeep, uMid, uCore, uHot;${tide ? ' uniform float uFront; uniform vec2 uHub;' : ''}
${TONES}
vec3 dice(vec2 c) { vec3 p = fract(vec3(c.xyx) * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yzz) * p.zyx); }
void main() {
${tide ? `  vec2 from = vP.xz - uHub; float ahead = length(from) - uFront + (texture2D(uNoise, vP.xz * 0.075 + uTime * 0.012).r - 0.5) * 2.4 + 0.1 * sin(uTime * 2.3 + atan(from.y, from.x) * 13.0); if (ahead < 0.0) discard;` : ''}
  vec2 q = vP.xz * 0.05; float a = texture2D(uNoise, q + uTime * vec2(0.006, -0.004)).r, b = texture2D(uNoise, q * 2.3 + a * 0.35 - uTime * vec2(0.009, 0.003)).b;
  float h = 0.12 + a * 0.36 + b * 0.22, vein = 1.0 - abs(texture2D(uNoise, q * 1.5 + b * 0.16 + uTime * 0.004).g - 0.5) * 2.0;      // slow folds, and a skin that tears along them
  h = h * 0.92 + smoothstep(0.91, 0.99, vein) * 0.26;
  h -= 0.17 * smoothstep(0.05, -0.05, vNear.y + (b - 0.5) * 0.35);
  const float S = 2.3; vec2 c0 = floor(vP.xz / S);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = c0 + vec2(i, j); vec3 k = dice(c); float life = uTime * (0.09 + 0.09 * k.z) + k.x * 9.0, t = fract(life); vec3 w = dice(c + floor(life) * 7.0); if (w.z < 0.42) continue;
    vec2 o = vP.xz - (c + 0.15 + 0.7 * w.xy) * S; float R = 0.2 + 0.62 * w.z * w.x, g = R * smoothstep(0.0, 0.5, t), d = length(o);
    if (t < 0.72) { float e = d / max(g, 0.01); if (e < 1.0) { float z = sqrt(1.0 - e * e); h = 0.36 + 0.5 * dot(vec3(o.x, z * g, o.y) / max(g, 0.01), vec3(-0.68, 0.6, -0.42)) + 0.42 * smoothstep(0.8, 0.97, e); } else h -= 0.14 * smoothstep(1.35, 1.0, e); }
    else { float u = (t - 0.72) / 0.28, r = R * (1.0 + 1.5 * u); h += (1.0 - u) * (0.62 * smoothstep(0.13, 0.03, abs(d - r)) - 0.2 * smoothstep(r, r * 0.4, d)); }
  }
  float foot = ${tide ? 'ahead * 0.8 + 0.12' : 'vNear.x + (a - 0.5) * 0.5 + 0.07 * sin(uTime * 1.3 + a * 21.0)'};      // it wells up about what stands in it, and along its edge
  h += 0.5 * smoothstep(0.1, 0.0, abs(foot - 0.3)) + 0.2 * smoothstep(0.8, 0.0, foot);
  if (uGrain > 0.0) h += (bayer(gl_FragCoord.xy) - 0.5) * uGrain;
  gl_FragColor = vec4(tones(h), uOwn);
  #include <colorspace_fragment>
}` });
}
// And where it runs out of a throat: a plane, seen from the side.
export function mirePour() {
  return (spill ??= new THREE.ShaderMaterial({
    uniforms: { ...U, ...MIRE }, side: THREE.DoubleSide, vertexShader: WATER_V, fragmentShader: /* glsl */`${HEAD}
varying vec2 vU; varying vec3 vP; uniform vec3 uDeep, uMid, uCore, uHot;
${TONES}
void main() {
  float e = abs(vU.x - 0.5) * 2.0, n = texture2D(uNoise, vec2(vU.x * 0.55, vU.y * 0.07 + uTime * 0.075)).r, m = texture2D(uNoise, vec2(vU.x * 1.3 + 0.3, vU.y * 0.05 + uTime * 0.11)).b, low = 1.0 - vU.y, edge = 0.66 + 0.22 * texture2D(uNoise, vec2(0.3, vU.y * 0.16 + uTime * 0.09)).r + 0.16 * smoothstep(0.75, 1.0, low);
  if (e > edge) discard;
  float h = 0.12 + 0.36 * n + 0.62 * smoothstep(0.35, 0.75, m) * (0.6 + 0.4 * low) - 0.2 * smoothstep(0.35, 0.95, e) + 0.55 * smoothstep(0.17, 0.0, vU.y + (n - 0.5) * 0.2);
  gl_FragColor = vec4(tones(h), uOwn);
  #include <colorspace_fragment>
}` }));
}

// Molten metal, running down: a plane, seen from the side.
export function pourMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: U, transparent: true, side: THREE.DoubleSide, vertexShader: WATER_V,
    fragmentShader: /* glsl */`${HEAD}
varying vec2 vU; varying vec3 vP;
void main() {
  float n = texture2D(uNoise, vec2(vU.x * 0.16, vU.y * 0.5 + uTime * 0.36)).r, m = texture2D(uNoise, vec2(vU.x * 0.4 + 0.3, vU.y * 0.9 + uTime * 0.55)).b, d = abs(vU.x - 0.5) * 2.0;
  float edge = 0.74 + (n - 0.5) * 0.5 - 0.22 * sin(vU.y * 3.1); if (d > edge) discard;
  gl_FragColor = vec4(bands(0, 1.25 - d * 1.15 + (m - 0.5) * 0.9, 0.2, 0.5, 0.95), 1.0);
  #include <colorspace_fragment>
}`,
  });
}
