// Water: what is in the Well and runs over from it, the black lake far below, and the flooded cistern of the Gyre.

import { THREE, gfx } from '../core/gfx.js';
import { HEAD, U } from '../core/sprites.js';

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
