// How the 64-bit picture is shaded. The light falls on the corners of a model and is only blended between them; the paint is
// a small tile, read through a filter of three texels; polished things mirror a sky that is not there; and whatever lies far
// behind the gladiator goes under in haze. No shadow is cast: there is a soft disc under everyone (world/shade.js).
//
// These shaders take the place of those that gfx.js would have built out of three.js's own. The names the others hook
// into (common, clipping_planes_fragment, opaque_fragment, vViewPosition, outgoingLight) are here as well.

import { TEXEL, LAYER } from './texels.js';

let gfx = null, K = null;
export const Retro = { haze: { value: null }, air: { value: null } };   // the colour of the haze; and where it starts, where it is thickest, how thick that is
export function useGfx(g, k) { gfx = g; K = k; }                         // K: what gfx.js knows and this file cannot import from it

const DYE_PARS = () => /* glsl */`
uniform sampler2D uDyes; uniform float uColour; uniform vec4 uTurn; uniform vec3 uHaze, uAir; uniform float uReach;
// a grey, and what coloured light has thrown on it, in the colours of the dye in that row of the ramps
vec3 inDye(vec3 c, float row, float turned, float keep) {
  float y = dot(c, vec3(0.2126, 0.7152, 0.0722)); vec3 thrown = c - y; y = clamp(y, 0.0, 1.0);
  if (uTurn.w > 0.0 && keep < 0.5) {                                     // within the ring of Wrath
    float in1 = uTurn.z - length((gl_FragCoord.xy - uTurn.xy) * vec2(1.0, 1.732));
    if (in1 > 0.0) { row = turned; if (in1 < uTurn.w * 0.5) y = min(1.0, y * 0.5 + 0.55); }
  }
  return clamp(texture2D(uDyes, vec2((y * ${K.ramp - 1}.0 + 0.5) / ${K.ramp}.0, (row + 0.5) / ${K.dyes}.0)).rgb + thrown, 0.0, 1.0);
}
vec3 inHaze(vec3 c, float away) { return mix(c, uColour > 0.5 ? uHaze : vec3(dot(uHaze, vec3(0.3, 0.5, 0.2))) * 0.6, clamp((away - uAir.x) / (uAir.y - uAir.x), 0.0, 1.0) * uAir.z); }`;
const FIRE_PARS = () => /* glsl */`
uniform int fireN; uniform vec4 fireAt[${K.fires}]; uniform vec3 fireCol[${K.fires}]; uniform vec2 lavaLight;
// what the fires near by do to the light that falls on a place (in the space of the camera) with this normal
vec3 byFire(vec3 lit, vec3 at, vec3 n, float up, float y) {
  for (int i = 0; i < fireN; i++) {
    vec3 to = fireAt[i].xyz - at; float d = length(to), k = max(0.0, 1.0 - d / fireAt[i].w); k = k * k * (0.45 + 0.55 * max(0.0, dot(n, to / d)));
    float most = max(fireCol[i].r, max(fireCol[i].g, max(fireCol[i].b, 0.001)));
    lit = lit * mix(vec3(1.0), fireCol[i] / most, min(0.85, k * most * 0.9)) + fireCol[i] * k * 1.15;
  }
  if (lavaLight.y > 0.0) lit += vec3(1.0, 0.24, 0.015) * lavaLight.y * clamp(1.0 - (y - lavaLight.x) / 1.8, 0.0, 1.0) * (0.6 - 0.4 * up) * 2.2;
  return lit;
}`;
const LIGHT = /* glsl */`
#if NUM_DIR_LIGHTS > 0
struct DirectionalLight { vec3 direction; vec3 color; }; uniform DirectionalLight directionalLights[NUM_DIR_LIGHTS];
#endif
#if NUM_POINT_LIGHTS > 0
struct PointLight { vec3 position; vec3 color; float distance; float decay; }; uniform PointLight pointLights[NUM_POINT_LIGHTS];
#endif
#if NUM_HEMI_LIGHTS > 0
struct HemisphereLight { vec3 direction; vec3 skyColor; vec3 groundColor; }; uniform HemisphereLight hemisphereLights[NUM_HEMI_LIGHTS];
#endif
vec3 lightOn(vec3 at, vec3 n) {
  vec3 L = vec3(0.0);
#if NUM_HEMI_LIGHTS > 0
  L += mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, dot(n, hemisphereLights[0].direction) * 0.5 + 0.5) * 1.25;
#endif
#if NUM_DIR_LIGHTS > 0
  { float k = dot(n, directionalLights[0].direction); L += directionalLights[0].color * (k > 0.0 ? 0.16 + 0.98 * k : 0.16 + 0.12 * k); }
#endif
#if NUM_DIR_LIGHTS > 1
  L += directionalLights[1].color * max(0.0, dot(n, directionalLights[1].direction)) * 1.2;
#endif
#if NUM_POINT_LIGHTS > 0
  { vec3 to = pointLights[0].position - at; float d = length(to), far = pointLights[0].distance; L += pointLights[0].color * pow(max(d, 0.5), -pointLights[0].decay) * pow(clamp(1.0 - pow(d / far, 4.0), 0.0, 1.0), 2.0) * (0.35 + 0.65 * max(0.0, dot(n, to / d))); }
#endif
  return L * RECIPROCAL_PI;
}`;

function uniforms(shader) {
  const u = shader.uniforms, F = gfx.fire;
  u.uDyes = gfx.dyes; u.uColour = gfx.colour; u.uTurn = gfx.turn; u.uHaze = Retro.haze; u.uAir = Retro.air; u.uTexels = K.texels; u.uReach = K.reach;
  u.fireN = F.n; u.fireAt = F.at; u.fireCol = F.col; u.lavaLight = F.lava;
  return u;
}

// Whatever is made with Geo. The low twin (low.js) keeps in its colour a grey and the place on its tile, and in `inked`: 3 the
// set, 4 what shines there, 5 a figure, 6 what shines on that; its gloss; its tile; its dye.
export function model(shader, keep) {
  uniforms(shader).uKeep = { value: keep };
  shader.vertexShader = /* glsl */`
varying vec3 vViewPosition; varying vec4 vPaint, vFace; varying vec3 vLight; varying vec2 vOf;
#include <common>
attribute vec4 inked; attribute float dyeOf;
#include <skinning_pars_vertex>
#include <clipping_planes_pars_vertex>
${FIRE_PARS()}
${LIGHT}
void main() {
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  #include <clipping_planes_vertex>
  vViewPosition = -mvPosition.xyz;
  vec3 n = normalize(transformedNormal);
#ifdef DOUBLE_SIDED
  if (n.z < 0.0) n = -n;
#endif
  bool shines = mod(inked.x, 2.0) < 0.5; vec3 tone = color;
#ifdef USE_INSTANCING_COLOR
  if (shines) tone *= instanceColor; else tone.r *= instanceColor.r;
#endif
  vPaint = vec4(tone, shines ? -1.0 : inked.z); vFace = vec4(n, inked.y / 255.0); vOf = vec2(inked.w > 254.5 ? dyeOf : inked.w, inked.x > 4.5 ? 1.0 : 0.0);
  vLight = byFire(lightOn(mvPosition.xyz, n) * (inked.x > 4.5 ? 1.62 : 1.24), mvPosition.xyz, n, dot(viewMatrix[1].xyz, n), cameraPosition.y + dot(viewMatrix[1].xyz, mvPosition.xyz));
}`;
  shader.fragmentShader = /* glsl */`
uniform vec3 diffuse; uniform float opacity, uKeep;
#include <common>
varying vec3 vViewPosition; varying vec4 vPaint, vFace; varying vec3 vLight; varying vec2 vOf;
#include <clipping_planes_pars_fragment>
${DYE_PARS()}
${TEXEL}
void main() {
  vec4 diffuseColor = vec4(diffuse, opacity);
  #include <clipping_planes_fragment>
  bool shines = vPaint.w < -0.5;
  vec3 outgoingLight = shines ? -vPaint.rgb : diffuse * vPaint.r * vLight + max(vPaint.r - 1.0, 0.0);
  #include <opaque_fragment>
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  float away = vViewPosition.z - uReach;
  if (!shines) {
    vec3 c = gl_FragColor.rgb * mix(1.0, texel(vPaint.yz, vPaint.w) * 2.0, 0.9);
    if (vFace.w > 0.0) { vec3 n = normalize(vFace.xyz); float m = texel(vec2(n.x * 0.42 + n.y * 0.18 + 0.5, 0.5 + n.y * 0.46), ${LAYER.chrome}.0); c = c * mix(1.0, 0.62 + m * 1.05, vFace.w) + vFace.w * m * m * 0.34 * min(1.0, dot(vLight, vec3(0.5))); }
    float row = floor(vOf.x + 0.5);
    if (uColour > 0.5 || row == ${K.fume}.0) c = inDye(c, row, vOf.y > 0.5 ? ${K.bane}.0 : ${K.wine}.0, uKeep);
    else if (uKeep > 0.5 && uTurn.w < 0.0) c = vec3(min(1.0, dot(c, vec3(0.4, 0.4, 0.55))));
    gl_FragColor.rgb = c;
  }
  gl_FragColor.rgb = inHaze(gl_FragColor.rgb, shines ? away * 0.6 : away);
  gl_FragColor.a = 1.0;
}`;
}

// A painted ground or a painted cloth: the big picture, as soft as if it had been drawn at an eighth of its size, and over it a small
// tile that keeps it crisp near by. scars: with the marks of the fight (world/scars.js). tile: a uniform with the layer, or nothing.
export function ground(shader, dye) {
  const u = uniforms(shader); u.uDye = dye; u.uLayerOf = K.layers;
  shader.vertexShader = /* glsl */`
varying vec3 vViewPosition, vFace; varying vec2 vPlan, vFloor;
#include <common>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
  #include <uv_vertex>
  #include <color_vertex>
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <project_vertex>
  #include <clipping_planes_vertex>
  vViewPosition = -mvPosition.xyz; vFace = normalize(transformedNormal); vPlan = vMapUv; vFloor = (modelMatrix * vec4(transformed, 1.0)).xz;
}`;
  shader.fragmentShader = /* glsl */`
uniform vec3 diffuse; uniform float opacity, uDye; uniform sampler2D uLayerOf;
#include <common>
varying vec3 vViewPosition, vFace; varying vec2 vPlan, vFloor;
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <clipping_planes_pars_fragment>
${DYE_PARS()}
${FIRE_PARS()}
${LIGHT}
${TEXEL}
void main() {
  vec4 diffuseColor = vec4(diffuse, opacity);
  #include <clipping_planes_fragment>
  { vec2 size = vec2(textureSize(map, 0)); diffuseColor.rgb *= textureLod(map, vPlan, log2(max(size.x, size.y) / 340.0)).rgb; }
  if (uColour < 0.5) diffuseColor.rgb = vec3(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)));
#ifdef USE_COLOR
  diffuseColor.rgb *= vColor.rgb;
#endif
  #include <map_fragment_end>
  vec3 n = normalize(vFace), at = -vViewPosition;
  vec3 outgoingLight = diffuseColor.rgb * byFire(lightOn(at, n), at, n, dot(viewMatrix[1].xyz, n), cameraPosition.y + dot(viewMatrix[1].xyz, at));
  #include <opaque_fragment>
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  vec2 L = texelFetch(uLayerOf, ivec2(int(uDye + 0.5), 0), 0).rg * 255.0;
  gl_FragColor.rgb *= mix(1.0, texel(vFloor * L.g * 0.01, L.r) * 2.0, 0.7);
  if (uColour > 0.5) gl_FragColor.rgb = inDye(gl_FragColor.rgb, uDye, ${K.wine}.0, 0.0);
  gl_FragColor.rgb = inHaze(gl_FragColor.rgb, vViewPosition.z - uReach);
  gl_FragColor.a = 1.0;
}`.replace('#include <map_fragment_end>', '/* scars */');
}
export function marks(shader, scars, on) {
  shader.uniforms.uScar = scars; shader.uniforms.uScarOn = on;
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uScar; uniform vec4 uScarOn;').replace('/* scars */', /* glsl */`
  {
    vec4 sc = texture2D(uScar, vMapUv); vec2 L = vec2(-0.95, 0.3) * 0.03 * uScarOn.z * 0.5; float lit = texture2D(uScar, vMapUv + L).r - texture2D(uScar, vMapUv - L).r, on = uScarOn.y, soft = uScarOn.x;
    float y0 = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    diffuseColor.rgb *= 1.0 - on * (smoothstep(0.15, 0.7, sc.r) * mix(0.1, 0.34, soft) + clamp(-lit * 1.6, 0.0, 0.4));
    diffuseColor.rgb += on * clamp(lit, 0.0, 0.5) * mix(0.2, 0.5, soft) * (0.3 + y0);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.16, smoothstep(0.12, 0.42, sc.a) * mix(0.95, 0.5, soft));
    diffuseColor.rgb *= 1.0 - 0.8 * smoothstep(0.08, 0.72, sc.g);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.012, 0.022) + diffuseColor.rgb * 0.08, smoothstep(0.14, 0.5, sc.b) * 0.88);
  }`);
}
