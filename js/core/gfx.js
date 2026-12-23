// Rendering core: renderer, isometric camera rig, monochrome lighting, shared
// materials, and the Geo builder used to model every prop and creature from
// primitives with per-vertex grey values.

import * as THREE from '../../vendor/three.module.min.js';
import { CAM, PIGMENTS } from '../config.js';
import { clamp, damp } from './util.js';
import { Pixels } from './pixels.js';

export { THREE };

export const gfx = {
  renderer: null, scene: null, camera: null,
  sun: null, hemi: null, fill: null,
  quality: 'high',
  pigment: 'ash',
  w: 1, h: 1,
};

// Camera rig state. tx/tz follow the player; pan* and zoomUser are the pause-mode free look.
export const cam = {
  tx: 0, ty: 0, tz: 0,
  panX: 0, panZ: 0,
  zoom: 1, zoomUser: 1, zoomFx: 1,
  shake: 0, kickX: 0, kickZ: 0,
  viewW: 1, viewH: 1,
};

export const ISO_DIR = new THREE.Vector3(1, 1, 1).normalize();      // from the scene to the camera
const S2 = Math.SQRT1_2;

// screen (x right, y up) -> world ground direction (x,z)
export function screenToWorldDir(sx, sy) {
  return { x: (sx - sy) * S2, z: (-sx - sy) * S2 };
}
// world ground delta -> screen delta in world units (x right, y up)
export function worldToScreenDir(wx, wz) {
  return { x: (wx - wz) * S2, y: (-wx - wz) * S2 * 0.57735 };
}

// ---------- colour ----------
// Everything is authored as a grey value 0..1 (perceptual). Values above 1 glow.
export const lin = (v) => (v <= 1 ? Math.pow(Math.max(v, 0), 2.2) : v);
export function grey(v) { const l = lin(v); return new THREE.Color(l, l, l); }

function hsl(h, s, l) { return new THREE.Color().setHSL(((h % 360) + 360) % 360 / 360, s, l); }

// An accent colour (sRGB hex from ACCENT in config.js) as a cached linear THREE.Color. Read only.
const _tints = new Map();
export function tint(hex) {
  let c = _tints.get(hex);
  if (!c) { c = new THREE.Color(hex); _tints.set(hex, c); }
  return c;
}

export function applyPigment(name) {
  const p = PIGMENTS[name] || PIGMENTS.ash;
  gfx.pigment = PIGMENTS[name] ? name : 'ash';
  if (gfx.sun) {
    gfx.sun.color.copy(hsl(p.h, p.s * 0.55, 0.86));
    gfx.hemi.color.copy(hsl(p.h, p.s * 0.9, 0.62));
    gfx.hemi.groundColor.copy(hsl(p.h, p.s, 0.16));
    gfx.fill.color.copy(hsl(p.h, p.s * 0.8, 0.6));
    gfx.scene.background = hsl(p.h, p.s * 0.8, 0.012);
  }
  // HUD follows the pigment through CSS variables.
  const root = document.documentElement.style;
  const c = (l, a = 1, sm = 1) => `hsla(${p.h}, ${Math.round(p.s * sm * 100)}%, ${l}%, ${a})`;
  root.setProperty('--ink', c(4));
  root.setProperty('--ink-2', c(9));
  root.setProperty('--ink-3', c(16));
  root.setProperty('--mid', c(42, 1, 0.8));
  root.setProperty('--pale', c(72, 1, 0.7));
  root.setProperty('--bone', c(90, 1, 0.6));
  root.setProperty('--veil', c(3, 0.82));
}

// The Wrath look: lights flood one saturated hue; self-lit whites stay white-hot.
export function setLook(mode) {
  gfx.look = mode;
  if (mode === 'wrath' && gfx.sun) {
    const h = gfx.pigment === 'blood' ? 252 : 356;      // under the red pigment: a cold violet, clear of every accent hue
    gfx.sun.color.copy(hsl(h, 0.96, 0.56));
    gfx.hemi.color.copy(hsl(h, 0.92, 0.42)); gfx.hemi.groundColor.copy(hsl(h, 1, 0.07));
    gfx.fill.color.copy(hsl(h, 0.9, 0.45));
    gfx.scene.background = hsl(h, 0.9, 0.03);
  } else if (gfx.sun) applyPigment(gfx.pigment);
  if (gfx.sun) setLights();
}

// How bright the pit is. 1 is full light. A round fought in the dark sinks the key and sky lights and hangs
// a lamp over the gladiator; whatever glows of itself (eyes, shots, fire, telegraphs, the Eye) is untouched.
function setLights() {
  const wrath = gfx.look === 'wrath', k = gfx.dim;
  gfx.sun.intensity = (wrath ? 3.3 : 2.5) * k; gfx.hemi.intensity = 0.95 * k; gfx.fill.intensity = 0.5 * k;
  gfx.lamp.color.copy(gfx.sun.color); gfx.lamp.intensity = 34 * (1 - k);
}
export function setDim(k) { gfx.dimTo = k; if (k < 1) gfx.lamp.visible = true; else if (gfx.dim === 1) gfx.lamp.visible = false; }
// switched on ahead of time so that the shaders for one more light are built behind the round banner, not in play
export function readyLamp() { gfx.lamp.visible = true; }
export function updateLights(dt, x, y, z) {
  gfx.lamp.position.set(x, y + 4.2, z);
  const to = gfx.look === 'wrath' ? Math.max(gfx.dimTo, 0.4) : gfx.dimTo;
  if (gfx.dim === to) return;
  gfx.dim = Math.abs(gfx.dim - to) < 0.004 ? to : damp(gfx.dim, to, to < gfx.dim ? 1.7 : 3.2, dt);
  if (gfx.dim === 1) gfx.lamp.visible = false;
  setLights();
}

// ---------- materials ----------
export const MAT = {};

function makeGradientMap() {
  // 5-step toon ramp: deep shadow, shade, mid, light, highlight
  const steps = [26, 74, 148, 214, 255];
  const data = new Uint8Array(steps.length * 4);
  steps.forEach((s, i) => { data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = s; data[i * 4 + 3] = 255; });
  const tex = new THREE.DataTexture(data, steps.length, 1, THREE.RGBAFormat);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

// Vertex colours carry two kinds of light of their own. A grey above 1.0 is white self-illumination on
// top of the lit surface. A NEGATIVE colour is an accent: it is shown exactly as authored (unlit, so no
// pigment, shadow or Wrath light can tint it) and the surface takes no light at all. See Geo `c`.
function glowPatch(shader) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <emissivemap_fragment>',
    `#include <emissivemap_fragment>
#ifdef USE_COLOR
  totalEmissiveRadiance += max(vColor.rgb - vec3(1.0), vec3(0.0)) + max(-vColor.rgb, vec3(0.0));
  diffuseColor.rgb = max(diffuseColor.rgb, vec3(0.0));
#endif`
  );
}

// Light thrown by fire, shots and blasts. A real light for each would rebuild every shader in the scene, so
// the toon materials add up to four of them by hand, in hard bands like the rest of their light.
// sprites.js (Lights) decides which four; render() puts them into the camera's space.
export const FIRES = 4;
gfx.fire = {
  n: { value: 0 }, at: { value: Array.from({ length: FIRES }, () => new THREE.Vector4()) }, col: { value: Array.from({ length: FIRES }, () => new THREE.Vector3()) },
  world: Array.from({ length: FIRES }, () => new THREE.Vector4()),      // x, y, z, reach
  lava: { value: new THREE.Vector2(0, 0) },                             // the height of the lava, and how brightly it lights what stands over it
};
export function firelit(shader) {
  const F = gfx.fire, fs = shader.fragmentShader;
  shader.uniforms.fireN = F.n; shader.uniforms.fireAt = F.at; shader.uniforms.fireCol = F.col; shader.uniforms.lavaLight = F.lava;
  shader.fragmentShader = fs.replace('#include <common>', `#include <common>
uniform int fireN; uniform vec4 fireAt[${FIRES}]; uniform vec3 fireCol[${FIRES}]; uniform vec2 lavaLight;`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  for (int i = 0; i < fireN; i++) {
    vec3 toFire = fireAt[i].xyz + vViewPosition;
    float fd = length(toFire), fk = max(0.0, 1.0 - fd / fireAt[i].w) * (0.3 + 0.7 * max(0.0, dot(normal, toFire / fd))) * 4.0;
    float fs = floor(fk) + smoothstep(0.2, 0.8, fract(fk));
    vec3 hue = fireCol[i] / max(max(fireCol[i].r, fireCol[i].g), max(fireCol[i].b, 0.001)), wash = mix(vec3(1.0), hue, min(0.9, fs * 0.2 * max(max(fireCol[i].r, fireCol[i].g), fireCol[i].b)));
    reflectedLight.directDiffuse = reflectedLight.directDiffuse * wash + diffuseColor.rgb * fireCol[i] * fs * 0.22;       // it adds its own light, and dyes what was there
    reflectedLight.indirectDiffuse *= wash;
  }
  if (lavaLight.y > 0.0) {
    float over = cameraPosition.y - dot(viewMatrix[1].xyz, vViewPosition) - lavaLight.x, side = 0.6 - 0.4 * dot(viewMatrix[1].xyz, normal);
    float lk = clamp(1.0 - over / 1.5, 0.0, 1.0) * side * 3.0, lw = max(fwidth(lk), 0.02);
    reflectedLight.directDiffuse += (diffuseColor.rgb * 1.5 + 0.06) * vec3(1.0, 0.24, 0.015) * lavaLight.y * (floor(lk) + clamp((fract(lk) - 0.5) / lw + 0.5, 0.0, 1.0)) * 0.42;
  }`);
}

// For the pixel picture (pixels.js). A line of ink has to be a pixel wide to be there at all, so the shell is pushed
// out by uInk more; and the alpha of the picture says what each pixel is: 0 ink, 0.5 the skin of an inked model, 1 the set.
// The same mark carries the finish of the surface: the glint on metal and shell, and the blotches of a hide, which are
// laid on in the pose the model was built in, so they stay where they are as it moves.
gfx.ink = { value: 0 }; gfx.noise = { value: null };
function inkPatch(shader) {
  shader.uniforms.uInk = gfx.ink; shader.uniforms.uNoise = gfx.noise;
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 inked; uniform float uInk; varying vec3 vMark, vBind;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vMark = vec3(inked.x, inked.yz / 255.0); vBind = position; if (inked.x > 1.5) transformed -= normal * uInk;');
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uInk; uniform sampler2D uNoise; varying vec3 vMark, vBind;')
    .replace('#include <color_fragment>', `#include <color_fragment>
  if (vMark.z > 0.0) {
    vec3 hb = vBind * vec3(0.33, 0.5, 0.4); float hn = texture2D(uNoise, vec2(hb.z + hb.x * 0.31, hb.y + hb.x * 0.83)).r, hf = texture2D(uNoise, vec2(hb.z * 2.6 + hb.x, hb.y * 1.9 - hb.x * 0.7)).g;
    float hw = max(fwidth(hn), 0.004), dark = clamp((0.4 - hn) / hw + 0.5, 0.0, 1.0), pale = clamp((hn * 0.6 + hf * 0.4 - 0.6) / hw + 0.5, 0.0, 1.0);
    diffuseColor.rgb *= 1.0 + vMark.z * (pale * 1.1 - dark * 0.55) * (1.0 - smoothstep(0.12, 0.45, diffuseColor.g));        // bone and teeth stay clean
  }`)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
  if (vMark.y > 0.0) {
    float gl = dot(normal, normalize(directionalLights[0].direction + vec3(0.0, 0.0, 1.0))), gw = max(fwidth(gl), 0.002);
    reflectedLight.directDiffuse += directionalLights[0].color * vMark.y * (0.04 * clamp((gl - 0.925) / gw + 0.5, 0.0, 1.0) + 0.18 * clamp((gl - 0.975) / gw + 0.5, 0.0, 1.0));
  }
#endif`)
    .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  if (uInk > 0.0) gl_FragColor.a = vMark.x > 1.5 ? 0.0 : vMark.x > 0.5 ? 0.5 : 1.0;');
}

function initMaterials() {
  const gradientMap = makeGradientMap();
  MAT.gradient = gradientMap;
  MAT.toon = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap });
  const patch = (shader) => { glowPatch(shader); firelit(shader); inkPatch(shader); };
  MAT.toon.onBeforeCompile = patch;
  // double sided variant for thin things (cloth, fins)
  MAT.toonDS = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap, side: THREE.DoubleSide });
  MAT.toonDS.onBeforeCompile = patch;
  MAT.flash = new THREE.MeshBasicMaterial({ color: 0xffffff });
  // The toon material with a white burst around one point of the world: a blow on something too big to flash all over.
  MAT.wound = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap });
  MAT.wound.at = new THREE.Vector4(0, 0, 0, 1.9);          // where, and how far it reaches
  MAT.wound.onBeforeCompile = (shader) => {
    patch(shader);
    shader.uniforms.woundAt = { value: MAT.wound.at };
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 woundAt;').replace('#include <opaque_fragment>', `#include <opaque_fragment>
  vec3 toWound = (viewMatrix * vec4(woundAt.xyz, 1.0)).xyz + vViewPosition;
  float wa = atan(toWound.y, toWound.x) * 1.7507 + 0.3, wk = abs(fract(wa) - 0.5) * 2.0;                 // eleven rays, some longer than others
  float ray = 0.36 + 0.7 * wk * wk * wk * (0.72 + 0.28 * sin(floor(wa + 0.5) * 2.4));
  if (length(toWound) < woundAt.w * ray) gl_FragColor.rgb = vec3(1.0);`);
  };
  MAT.white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  MAT.black = new THREE.MeshBasicMaterial({ color: 0x000000 });
  MAT.tele = (opacity = 0.5, color = 0xffffff) => new THREE.MeshBasicMaterial({
    color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide,
  });
  MAT.glowTex = makeGlowTexture();
  // Soft halo. Additive reads as light but bleaches to white over a pale floor; `additive: false`
  // lays the colour over the picture instead, so a hue keeps its saturation on sand.
  MAT.glow = (opacity = 1, color = 0xffffff, additive = true) => new THREE.MeshBasicMaterial({
    map: MAT.glowTex, color, transparent: true, opacity, depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  // Flat unlit colour, one shared material per hue (bolts, flame bars). Never dispose these.
  const solids = new Map();
  MAT.solid = (color) => {
    let m = solids.get(color);
    if (!m) { m = new THREE.MeshBasicMaterial({ color }); solids.set(color, m); }
    return m;
  };
}

function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  grd.addColorStop(0.6, 'rgba(255,255,255,0.12)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// A camera-facing soft glow quad. The camera never rotates, so orientation is set once.
const _glowGeo = new THREE.PlaneGeometry(1, 1);
export function glowSprite(size = 2, opacity = 0.8, color = 0xffffff, additive = true) {
  const m = new THREE.Mesh(_glowGeo, MAT.glow(opacity, color, additive));
  m.scale.setScalar(size);
  m.quaternion.copy(gfx.camera.quaternion);
  m.userData.sharedGeo = true;            // one quad for every glow: disposeTree must leave it alone
  m.renderOrder = 5;
  return m;
}

// ---------- Geo builder ----------
const _mat = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _nm = new THREE.Matrix3();
const _d = new THREE.Vector3(), _q2 = new THREE.Quaternion(), _Y = new THREE.Vector3(0, 1, 0);
const _cache = new Map();
function cached(key, make) {
  let g = _cache.get(key);
  if (!g) { g = make(); if (g.index) g = g.toNonIndexed(); g.computeBoundingBox(); _cache.set(key, g); }
  return g;
}

// The ink shell of a triangle soup: every triangle again, pushed outward and wound inside out.
// Vertices that share a position move together (so the shell has no cracks), along the mitre of
// the faces that meet there, so a box corner keeps an even line on all three sides.
function inkHull(P, K, thick) {
  const n = P.length / 3, id = new Int32Array(n), groups = new Map(), acc = [];
  for (let i = 0; i < n; i++) {
    const key = Math.round(P[i * 3] * 4096) + ',' + Math.round(P[i * 3 + 1] * 4096) + ',' + Math.round(P[i * 3 + 2] * 4096);
    let g = groups.get(key);
    if (g === undefined) { g = acc.length; groups.set(key, g); acc.push([]); }
    id[i] = g;
  }
  const fn = new Float32Array(n);            // face normal per triangle, stored at its first vertex slot x3
  const FN = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 3) {
    const a = i * 3;
    const ux = P[a + 3] - P[a], uy = P[a + 4] - P[a + 1], uz = P[a + 5] - P[a + 2];
    const vx = P[a + 6] - P[a], vy = P[a + 7] - P[a + 1], vz = P[a + 8] - P[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-12) { fn[i] = 0; continue; }
    nx /= l; ny /= l; nz /= l; fn[i] = 1;
    FN[a] = nx; FN[a + 1] = ny; FN[a + 2] = nz;
    if (!(K[i] > 0 && K[i + 1] > 0 && K[i + 2] > 0)) continue;
    for (let k = 0; k < 3; k++) {
      const list = acc[id[i + k]];
      let seen = false;
      for (let q = 0; q < list.length; q += 3) if (list[q] * nx + list[q + 1] * ny + list[q + 2] * nz > 0.985) { seen = true; break; }
      if (!seen) list.push(nx, ny, nz);
    }
  }
  // offset direction per welded vertex: the summed normals, lengthened to the mitre (capped)
  const off = new Float32Array(acc.length * 3);
  for (let g = 0; g < acc.length; g++) {
    const list = acc[g];
    if (!list.length) continue;
    let sx = 0, sy = 0, sz = 0;
    for (let q = 0; q < list.length; q += 3) { sx += list[q]; sy += list[q + 1]; sz += list[q + 2]; }
    const l = Math.hypot(sx, sy, sz);
    if (l < 1e-6) continue;
    sx /= l; sy /= l; sz /= l;
    let min = 1;
    for (let q = 0; q < list.length; q += 3) min = Math.min(min, sx * list[q] + sy * list[q + 1] + sz * list[q + 2]);
    const m = 1 / Math.max(min, 0.42);
    off[g * 3] = sx * m; off[g * 3 + 1] = sy * m; off[g * 3 + 2] = sz * m;
  }
  const out = [], src = [], dir = [];
  for (let i = 0; i < n; i += 3) {
    if (!fn[i] || !(K[i] > 0 && K[i + 1] > 0 && K[i + 2] > 0)) continue;
    for (const k of [0, 2, 1]) {                   // reversed winding
      const v = i + k, g = id[v] * 3, t = thick * K[v];
      out.push(P[v * 3] + off[g] * t, P[v * 3 + 1] + off[g + 1] * t, P[v * 3 + 2] + off[g + 2] * t);
      dir.push(-off[g] * K[v], -off[g + 1] * K[v], -off[g + 2] * K[v]);
      src.push(v);
    }
  }
  return { pos: out, src, dir };
}

// Characters are drawn like inked comic panels: every part carries a black shell a little larger
// than itself, wound inside out, so only its far side shows - as a line around the silhouette and
// wherever one form stands proud of another. It lives in the part's own geometry (same mesh, same
// material), so the outline costs no draw call.  new Geo({ ink: 0.02 })  turns it on for a model;
// a primitive opts out with { ink: 0 } or scales its line with { ink: 0.5 }.
export class Geo {
  constructor(o = {}) {
    this.P = []; this.N = []; this.C = []; this.K = []; this.S = []; this.W = []; this.F = [];
    this.parent = null; this.smoothN = false;
    this.ink = o.ink ?? 0;          // thickness of the ink shell in model units (0 = none)
    this.smooth = !!o.smooth;       // default shading for primitives: rounded (true) or faceted (false)
    // Skinning: every vertex follows one bone, or blends between two (see SkinRig in actors/rig.js).
    // `bone` is the bone new primitives are bound to; a primitive overrides it with { bone } or
    // blends with { bw: (x, y, z) => [boneA, boneB, weightOfB] } (model space, bind pose).
    this.skin = !!o.skin; this.bone = 0;
    // The finish of what is added, each a number or a function of its grey; a primitive can say otherwise.
    // gloss: how hard metal, shell or wet hide throws back the light. hide: how blotched it is (0..1).
    this.gloss = o.gloss ?? 0; this.hide = o.hide ?? 0;
  }
  finish(from, o, v) {
    const f = (q) => (typeof q === 'function' ? q(Array.isArray(v) ? v[v.length - 1] : typeof v === 'number' ? v : 0.5) : q), a = f(o.gloss ?? this.gloss), b = f(o.hide ?? this.hide);
    if (a || b) this.F.push([from, this.P.length / 3, a, b]);
    return this;
  }
  // Bind what follows to bone i (and, optionally, build it in that bone's bind-pose frame).
  on(i, origin, fn) {
    const prevB = this.bone, prevP = this.parent;
    this.bone = i;
    if (origin) { const m = new THREE.Matrix4().makeTranslation(origin[0], origin[1], origin[2]); this.parent = prevP ? prevP.clone().multiply(m) : m; }
    if (fn) { fn(this); this.bone = prevB; this.parent = prevP; }
    return this;
  }

  // Run fn with every add() transformed by the given parent placement.
  at(p, r, fn, s) {
    const prev = this.parent;
    const m = new THREE.Matrix4().compose(
      _p.set(p[0], p[1], p[2]),
      _q.setFromEuler(_e.set(r ? r[0] : 0, r ? r[1] : 0, r ? r[2] : 0, 'YXZ')),
      typeof s === 'number' ? _s.set(s, s, s) : s ? _s.set(s[0], s[1], s[2]) : _s.set(1, 1, 1));
    this.parent = prev ? prev.clone().multiply(m) : m;
    fn(this);
    this.parent = prev;
    return this;
  }

  // o: { p:[x,y,z], r:[x,y,z] (YXZ euler), s: number|[x,y,z], v: grey | [greyBottom, greyTop],
  //      c: accent hex | [hexBottom, hexTop] (self-lit colour, replaces v), e: accent brightness (1),
  //      sm: true = rounded shading (the primitive's own normals) / false = faceted,
  //      ink: scale of this primitive's ink line (0 = none) }
  add(g, o = {}) {
    const p = o.p || [0, 0, 0], r = o.r, s = o.s;
    _mat.compose(
      _p.set(p[0], p[1], p[2]),
      o.q ? _q.copy(o.q) : r ? _q.setFromEuler(_e.set(r[0], r[1], r[2], 'YXZ')) : _q.identity(),
      typeof s === 'number' ? _s.set(s, s, s) : s ? _s.set(s[0], s[1], s[2]) : _s.set(1, 1, 1));
    if (this.parent) _mat.premultiply(this.parent);
    _nm.getNormalMatrix(_mat);
    const src = g.index ? g.toNonIndexed() : g;
    const pa = src.attributes.position, na = src.attributes.normal;
    const v = o.v ?? 0.5;
    const acc = o.c !== undefined;
    const grad = Array.isArray(acc ? o.c : v);
    let y0 = 0, yr = 1;
    if (grad) {
      if (!src.boundingBox) src.computeBoundingBox();
      y0 = src.boundingBox.min.y; yr = Math.max(1e-6, src.boundingBox.max.y - y0);
    }
    const c0 = grad || acc ? 0 : lin(v);
    // accents are stored negated: the shader shows a negative vertex colour unlit, exactly as authored
    const e = -(o.e ?? 1), ca = acc ? tint(grad ? o.c[0] : o.c) : null, cb = acc && grad ? tint(o.c[1]) : ca;
    const ik = o.ink ?? 1, sm = (o.sm ?? this.smooth) && na ? 1 : 0, bn = o.bone ?? this.bone, from = this.P.length / 3;
    for (let i = 0; i < pa.count; i++) {
      const ly = pa.getY(i);
      _v.set(pa.getX(i), ly, pa.getZ(i)).applyMatrix4(_mat);
      this.P.push(_v.x, _v.y, _v.z); this.K.push(ik); this.S.push(sm);
      if (o.bw) { const w = o.bw(_v.x, _v.y, _v.z); this.W.push(w[0], w[1], w[2]); } else this.W.push(bn, bn, 0);
      if (na) { _v.set(na.getX(i), na.getY(i), na.getZ(i)).applyMatrix3(_nm).normalize(); this.N.push(_v.x, _v.y, _v.z); }
      else this.N.push(0, 1, 0);
      if (acc) {
        const k = grad ? (ly - y0) / yr : 0;
        this.C.push((ca.r + (cb.r - ca.r) * k) * e, (ca.g + (cb.g - ca.g) * k) * e, (ca.b + (cb.b - ca.b) * k) * e);
      } else {
        const c = grad ? lin(v[0] + (v[1] - v[0]) * ((ly - y0) / yr)) : c0;
        this.C.push(c, c, c);
      }
    }
    return acc ? this : this.finish(from, o, v);
  }

  box(w, h, d, o) { return this.add(cached(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)), o); }
  // cylinder / frustum along Y. seg = radial segments.
  cyl(rt, rb, h, seg = 8, o) { return this.add(cached(`c${rt},${rb},${h},${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg)), o); }
  tube(rt, rb, h, seg = 8, o) { return this.add(cached(`t${rt},${rb},${h},${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg, 1, true)), o); }
  cone(r, h, seg = 6, o) { return this.add(cached(`k${r},${h},${seg}`, () => new THREE.ConeGeometry(r, h, seg)), o); }
  sph(r, ws = 8, hs = 6, o) { return this.add(cached(`s${r},${ws},${hs}`, () => new THREE.SphereGeometry(r, ws, hs)), o); }
  ico(r, detail = 0, o) { return this.add(cached(`i${r},${detail}`, () => new THREE.IcosahedronGeometry(r, detail)), o); }
  octa(r, o) { return this.add(cached(`o${r}`, () => new THREE.OctahedronGeometry(r, 0)), o); }
  torus(r, tube, rs = 6, ts = 16, o, arc = Math.PI * 2) { return this.add(cached(`r${r},${tube},${rs},${ts},${arc}`, () => new THREE.TorusGeometry(r, tube, rs, ts, arc)), o); }
  // tapered cylinder running from point a (radius r0) to point b (radius r1)
  seg(a, b, r0, r1 = r0, sides = 6, o = {}) {
    _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = _d.length() || 1e-4;
    _q2.setFromUnitVectors(_Y, _d.multiplyScalar(1 / len));
    return this.add(cached(`c${r1},${r0},1,${sides}`, () => new THREE.CylinderGeometry(r1, r0, 1, sides)),
      { p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], q: _q2, s: [1, len, 1], v: o.v, c: o.c, e: o.e, sm: o.sm, ink: o.ink, bone: o.bone, bw: o.bw, gloss: o.gloss, hide: o.hide });
  }
  // box beam (w x h cross-section) running from a to b
  beam(a, b, w, h, o = {}) {
    _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = _d.length() || 1e-4;
    _q2.setFromUnitVectors(_Y, _d.multiplyScalar(1 / len));
    return this.add(cached(`b${w},1,${h}`, () => new THREE.BoxGeometry(w, 1, h)),
      { p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], q: _q2, s: [1, len, 1], v: o.v, c: o.c, e: o.e, sm: o.sm, ink: o.ink, bone: o.bone, bw: o.bw, gloss: o.gloss, hide: o.hide });
  }
  // Skin a tube along a polyline (parallel-transport frames, so it never twists).
  // pts: [[x,y,z], ...]; radius: number | (t, i) => number.
  // o: { sides, v: grey | [start, end] | (t, i) => grey, band: (i) => grey (hard-edged, per segment),
  //      flat: [a, b] cross-section scale | (t, i) => [a, b], up: [x,y,z] first normal hint, capA, capB,
  //      sm: rounded shading, ink: ink line scale, c: accent hex | [start, end] (self-lit, replaces v),
  //      bones: (t, i) => bone | [boneA, boneB, weightOfB]  (skin weights per ring),
  //      sq: squareness of the cross-section, number | (t, i) => number (1 = ellipse, towards 0 = box) }
  sweep(pts, radius, o = {}) {
    const n = pts.length, sides = o.sides ?? 6;
    if (n < 2) return this;
    const rf = typeof radius === 'function' ? radius : () => radius;
    const v = o.v ?? 0.5;
    const vf = typeof v === 'function' ? v : Array.isArray(v) ? (t) => v[0] + (v[1] - v[0]) * t : () => v;
    const ff = typeof o.flat === 'function' ? o.flat : () => o.flat || null;
    const qf = typeof o.sq === 'function' ? o.sq : () => o.sq ?? 1;
    const acc = o.c !== undefined, ca = acc ? tint(Array.isArray(o.c) ? o.c[0] : o.c) : null, cb = acc ? tint(Array.isArray(o.c) ? o.c[1] : o.c) : null;
    const ik = o.ink ?? 1, sm = (o.sm ?? this.smooth) ? 1 : 0, skin = [], from = this.P.length / 3;
    const T = new THREE.Vector3(), B = new THREE.Vector3(), P = new THREE.Vector3(), N = new THREE.Vector3(), Q = new THREE.Vector3();
    const nm = this.parent ? new THREE.Matrix3().getNormalMatrix(this.parent) : null;
    const rings = [], norms = [], cols = [], ctr = [], tans = [];
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      if (i === 0) { const up = o.up || (Math.abs(T.y) > 0.9 ? [1, 0, 0] : [0, 1, 0]); N.set(up[0], up[1], up[2]); }
      N.addScaledVector(T, -N.dot(T));
      if (N.lengthSq() < 1e-8) N.set(T.y, T.z, T.x).addScaledVector(T, -(T.x * T.y + T.y * T.z + T.z * T.x));
      N.normalize();
      B.crossVectors(T, N);
      const t = i / (n - 1), r = rf(t, i), ring = [], nr = [], fl = ff(t, i), fa = fl ? fl[0] : 1, fb = fl ? fl[1] : 1, sq = qf(t, i);
      for (let j = 0; j < sides; j++) {
        const ang = ((j + (o.phase || 0)) / sides) * Math.PI * 2, c0 = Math.cos(ang), s0 = Math.sin(ang);
        // a superellipse: sq < 1 pushes the outline out towards its bounding box
        const cs = sq === 1 ? c0 : Math.sign(c0) * Math.pow(Math.abs(c0), sq), sn = sq === 1 ? s0 : Math.sign(s0) * Math.pow(Math.abs(s0), sq);
        const c = cs * r * fa, s2 = sn * r * fb;
        P.set(pts[i][0] + N.x * c + B.x * s2, pts[i][1] + N.y * c + B.y * s2, pts[i][2] + N.z * c + B.z * s2);
        if (this.parent) P.applyMatrix4(this.parent);
        ring.push(P.x, P.y, P.z);
        // the outward normal of the (possibly flattened, possibly squared) cross-section
        const nc = sq === 1 ? c0 : Math.sign(c0) * Math.pow(Math.abs(c0), 2 - sq), ns = sq === 1 ? s0 : Math.sign(s0) * Math.pow(Math.abs(s0), 2 - sq);
        Q.set(N.x * nc / fa + B.x * ns / fb, N.y * nc / fa + B.y * ns / fb, N.z * nc / fa + B.z * ns / fb);
        if (nm) Q.applyMatrix3(nm);
        Q.normalize(); nr.push(Q.x, Q.y, Q.z);
      }
      P.set(pts[i][0], pts[i][1], pts[i][2]); if (this.parent) P.applyMatrix4(this.parent);
      ctr.push([P.x, P.y, P.z]);
      Q.copy(T); if (nm) Q.applyMatrix3(nm).normalize(); tans.push([Q.x, Q.y, Q.z]);
      rings.push(ring); norms.push(nr);
      { const w = o.bones ? o.bones(t, i) : (o.bone ?? this.bone); skin.push(typeof w === 'number' ? [w, w, 0] : w); }
      cols.push(acc ? [-(ca.r + (cb.r - ca.r) * t), -(ca.g + (cb.g - ca.g) * t), -(ca.b + (cb.b - ca.b) * t)] : lin(vf(t, i)));
    }
    const col = (c) => { if (typeof c === 'number') this.C.push(c, c, c); else this.C.push(c[0], c[1], c[2]); };
    const put = (i, j, c) => {
      const ring = rings[i], nr = norms[i];
      this.P.push(ring[j * 3], ring[j * 3 + 1], ring[j * 3 + 2]); this.N.push(nr[j * 3], nr[j * 3 + 1], nr[j * 3 + 2]);
      col(c); this.K.push(ik); this.S.push(sm); this.W.push(skin[i][0], skin[i][1], skin[i][2]);
    };
    const putC = (i, sgn, c) => { const q = ctr[i], nrm = tans[i]; this.P.push(q[0], q[1], q[2]); this.N.push(nrm[0] * sgn, nrm[1] * sgn, nrm[2] * sgn); col(c); this.K.push(ik); this.S.push(0); this.W.push(skin[i][0], skin[i][1], skin[i][2]); };
    const putR = (i, j, sgn, c) => { const ring = rings[i], q = tans[i]; this.P.push(ring[j * 3], ring[j * 3 + 1], ring[j * 3 + 2]); this.N.push(q[0] * sgn, q[1] * sgn, q[2] * sgn); col(c); this.K.push(ik); this.S.push(0); this.W.push(skin[i][0], skin[i][1], skin[i][2]); };
    for (let i = 0; i < n - 1; i++) {
      let c0 = cols[i], c1 = cols[i + 1];
      if (o.band && !acc) c0 = c1 = lin(o.band(i));
      for (let j = 0; j < sides; j++) {
        const k = (j + 1) % sides;
        put(i, j, c0); put(i, k, c0); put(i + 1, k, c1);
        put(i, j, c0); put(i + 1, k, c1); put(i + 1, j, c1);
      }
    }
    if (o.capA) for (let j = 0; j < sides; j++) { const k = (j + 1) % sides, c = o.band && !acc ? lin(o.band(0)) : cols[0]; putC(0, -1, c); putR(0, k, -1, c); putR(0, j, -1, c); }
    if (o.capB) for (let j = 0; j < sides; j++) { const k = (j + 1) % sides, c = o.band && !acc ? lin(o.band(n - 2)) : cols[n - 1]; putC(n - 1, 1, c); putR(n - 1, j, 1, c); putR(n - 1, k, 1, c); }
    return acc ? this : this.finish(from, o, vf(0.5, n >> 1));
  }
  // A limb or a trunk: a tube lofted through key rings [x, y, z, radius, flatA = 1, flatB = 1] and
  // resampled smoothly to o.n rings. Options as for sweep, except
  //   bones: (point [x, y, z], t) => bone | [boneA, boneB, weightOfB]
  loft(keys, o = {}) {
    const m = keys.length - 1, n = o.n ?? m * 3 + 1, pts = [], rr = [], fl = [];
    const cr = (a, b, c, d, u) => 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u);
    const K = (j, q) => { const v = keys[Math.max(0, Math.min(m, j))][q]; return v === undefined ? 1 : v; };
    for (let i = 0; i < n; i++) {
      const f = (i / (n - 1)) * m, k = Math.min(m - 1, Math.floor(f)), u = f - k;
      const v = (q) => cr(K(k - 1, q), K(k, q), K(k + 1, q), K(k + 2, q), u);
      pts.push([v(0), v(1), v(2)]); rr.push(Math.max(0.0015, v(3))); fl.push([Math.max(0.02, v(4)), Math.max(0.02, v(5))]);
    }
    const sub = { ...o, flat: (t, i) => fl[i] };
    if (o.bones) sub.bones = (t, i) => o.bones(pts[i], t);
    return this.sweep(pts, (t, i) => rr[i], sub);
  }
  // A sculpted closed form. fn(u, a) -> [x, y, z]: `a` runs once around (0..TAU, counter-clockwise seen
  // from +u), and us lists the u of every ring. Marks can then be drawn on the same fn with ribbon().
  shell(fn, us, na, o = {}) {
    const n = us.length, pos = new Float32Array(n * na * 3), idx = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < na; j++) pos.set(fn(us[i], (j / na) * Math.PI * 2), (i * na + j) * 3);
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < na; j++) {
      const k = (j + 1) % na, a = i * na + j, b = i * na + k;
      idx.push(a, b, b + na, a, b + na, a + na);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(idx); g.computeVertexNormals();
    return this.add(g, o);
  }
  // A mark drawn on such a form (a stripe, an eye, the line of a lip): a band that follows `path`, a list of
  // [u, a] points joined smoothly, half(t) wide to either side. It hugs the surface, o.lift above it.
  // o: { n: steps along, across: strips to each side, lift, and whatever add() takes }
  ribbon(fn, path, half, o = {}) {
    const n = o.n ?? 12, m = o.across ?? 1, lift = o.lift ?? 0.006, hf = typeof half === 'function' ? half : () => half;
    const L = path.length - 1, at = (i) => path[Math.max(0, Math.min(L, i))], e = 1e-3;
    const cr = (a, b, c, d, u) => 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u);
    const q = (t) => { const f = Math.min(0.99999, Math.max(0, t)) * L, k = Math.floor(f), u = f - k; return [0, 1].map((c) => cr(at(k - 1)[c], at(k)[c], at(k + 1)[c], at(k + 2)[c], u)); };
    const V = (p) => new THREE.Vector3(p[0], p[1], p[2]), A = new THREE.Vector3(), N = new THREE.Vector3(), T = new THREE.Vector3(), D = new THREE.Vector3();
    const slope = (u, a) => [V(fn(u + e, a)).sub(A.fromArray(fn(u - e, a))).multiplyScalar(0.5 / e), V(fn(u, a + e)).sub(A.fromArray(fn(u, a - e))).multiplyScalar(0.5 / e)];
    const w = 2 * m + 1, pos = [], nor = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, [u, a] = q(t), [Su, Sa] = slope(u, a), a0 = q(t - 0.02), a1 = q(t + 0.02);
      N.crossVectors(Sa, Su).normalize();
      T.copy(Su).multiplyScalar(a1[0] - a0[0]).addScaledVector(Sa, a1[1] - a0[1]).normalize();
      D.crossVectors(N, T);
      // the step in (u, a) that moves one unit sideways along the surface
      const uu = Su.dot(Su), ua = Su.dot(Sa), aa = Sa.dot(Sa), du = D.dot(Su), da = D.dot(Sa), det = uu * aa - ua * ua || 1e-9, h = hf(t);
      const ku = ((du * aa - da * ua) / det) * h, ka = ((da * uu - du * ua) / det) * h;
      for (let j = -m; j <= m; j++) {
        const uj = u + (ku * j) / m, aj = a + (ka * j) / m, [Pu, Pa] = slope(uj, aj), P = V(fn(uj, aj));
        A.crossVectors(Pa, Pu).normalize(); P.addScaledVector(A, lift);
        pos.push(P.x, P.y, P.z); nor.push(A.x, A.y, A.z);
      }
      if (i < n) for (let j = 0; j < w - 1; j++) { const p = i * w + j; idx.push(p, p + w, p + w + 1, p, p + w + 1, p + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
    g.setIndex(idx);
    return this.add(g, { ink: 0, ...o });
  }
  // Repaint triangles already added (from vertex `from` on): fn(x, y, z, nx, ny, nz) of the face's
  // centre and normal returns a new grey, or undefined to leave it. Whole faces, so edges stay hard.
  paint(fn, from = 0, to = this.P.length / 3) {
    const P = this.P, C = this.C;
    for (let i = from; i < to; i += 3) {
      const a = i * 3;
      const ux = P[a + 3] - P[a], uy = P[a + 4] - P[a + 1], uz = P[a + 5] - P[a + 2], vx = P[a + 6] - P[a], vy = P[a + 7] - P[a + 1], vz = P[a + 8] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1;
      const v = fn((P[a] + P[a + 3] + P[a + 6]) / 3, (P[a + 1] + P[a + 4] + P[a + 7]) / 3, (P[a + 2] + P[a + 5] + P[a + 8]) / 3, nx / l, ny / l, nz / l);
      if (v !== undefined) { const c = lin(v); for (let k = 0; k < 9; k++) C[a + k] = c; }
    }
    return this;
  }
  get count() { return this.P.length / 3; }       // vertices so far: a mark to hand to paint() or warp()
  // Reshape everything added so far: fn(x, y, z, vertexIndex, out) writes the new position into out.
  // (For proportions that no single matrix gives, e.g. longer legs under an unchanged trunk.)
  warp(fn, from = 0, to = this.P.length / 3) {
    const P = this.P, o = [0, 0, 0];
    for (let i = from; i < to; i++) { fn(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], i, o); P[i * 3] = o[0]; P[i * 3 + 1] = o[1]; P[i * 3 + 2] = o[2]; }
    return this;
  }
  // extruded 2D shape (in XY, depth along +Z)
  extrude(shape, depth, o, key) {
    const make = () => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 6 });
    return this.add(key ? cached('x' + key, make) : make(), o);
  }

  build() {
    const P = this.P, n = P.length / 3, S = this.S, K = this.K;
    const H = this.ink > 0 ? inkHull(P, K, this.ink) : null, hull = H ? H.pos : null, hn = hull ? hull.length / 3 : 0;
    const pos = new Float32Array((n + hn) * 3), col = new Float32Array((n + hn) * 3), nor = new Float32Array((n + hn) * 3);
    let mark = null;
    pos.set(P); col.set(this.C);
    // faceted by default; a vertex flagged smooth keeps the normal its primitive gave it
    for (let i = 0; i < n; i += 3) {
      const a = i * 3;
      const ux = P[a + 3] - P[a], uy = P[a + 4] - P[a + 1], uz = P[a + 5] - P[a + 2];
      const vx = P[a + 6] - P[a], vy = P[a + 7] - P[a + 1], vz = P[a + 8] - P[a + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      for (let k = 0; k < 3; k++) {
        const q = a + k * 3;
        if (this.smoothN || S[i + k]) { nor[q] = this.N[q]; nor[q + 1] = this.N[q + 1]; nor[q + 2] = this.N[q + 2]; }
        else { nor[q] = nx; nor[q + 1] = ny; nor[q + 2] = nz; }
      }
    }
    if (hull) {
      pos.set(hull, n * 3);                       // colour stays 0,0,0: black under any light
      nor.set(H.dir, n * 3);                      // so its normal is free to keep the way it was pushed out, turned inward (see inkPatch)
      mark = new Uint8Array((n + hn) * 4);
      for (let i = 0; i < n + hn; i++) mark[i * 4] = i < n ? 1 : 2;
      for (const [a, b, gloss, hide] of this.F) for (let i = a; i < b; i++) { mark[i * 4 + 1] = gloss * 255; mark[i * 4 + 2] = hide * 255; }
    }
    const g = new THREE.BufferGeometry();
    if (mark) g.setAttribute('inked', new THREE.BufferAttribute(mark, 4));
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    if (this.skin) {
      const W = this.W, si = new Uint16Array((n + hn) * 4), sw = new Float32Array((n + hn) * 4);
      const put = (dst, v) => { const w = W[v * 3 + 2]; si[dst * 4] = W[v * 3]; si[dst * 4 + 1] = W[v * 3 + 1]; sw[dst * 4] = 1 - w; sw[dst * 4 + 1] = w; };
      for (let i = 0; i < n; i++) put(i, i);
      for (let i = 0; i < hn; i++) put(n + i, H.src[i]);
      g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    }
    g.computeBoundingSphere();
    return g;
  }

  mesh(mat = MAT.toon, shadows = true) {
    const m = new THREE.Mesh(this.build(), mat);
    m.castShadow = shadows; m.receiveShadow = shadows;
    return m;
  }
}

// Pointed (ogive) arch outline: w wide, straight sides to height h, then a pointed top.
// k = arc radius / width (1 = equilateral, >1 = sharper lancet).
export function archShape(w, h, k = 1) {
  const s = new THREE.Shape();
  const cx = (k - 0.5) * w, rad = k * w;
  const apexA = Math.acos(-cx / rad); // angle (from +x) of apex as seen from right-hand centre
  s.moveTo(-w / 2, 0);
  s.lineTo(-w / 2, h);
  s.absarc(cx, h, rad, Math.PI, apexA, true);
  s.absarc(-cx, h, rad, Math.PI - apexA, 0, true);
  s.lineTo(w / 2, 0);
  s.lineTo(-w / 2, 0);
  return s;
}
export const archApex = (w, h, k = 1) => h + Math.sqrt(Math.max(0, (k * w) ** 2 - ((k - 0.5) * w) ** 2));

// An arch-shaped frame of thickness t around a w-wide opening (one closed outline,
// open at the bottom so it reads as a moulding standing on the ground).
export function archFrameShape(w, h, t, k = 1) {
  const s = new THREE.Shape();
  const cx = (k - 0.5) * w, rad = k * w, ro = rad + t;
  const aIn = Math.acos(-cx / rad), aOut = Math.acos(-cx / ro);
  s.moveTo(-w / 2 - t, 0);
  s.lineTo(-w / 2 - t, h);
  s.absarc(cx, h, ro, Math.PI, aOut, true);
  s.absarc(-cx, h, ro, Math.PI - aOut, 0, true);
  s.lineTo(w / 2 + t, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, h);
  s.absarc(-cx, h, rad, 0, Math.PI - aIn, false);
  s.absarc(cx, h, rad, aIn, Math.PI, false);
  s.lineTo(-w / 2, 0);
  s.lineTo(-w / 2 - t, 0);
  return s;
}

// ---------- init / resize / camera ----------
export function initGfx(canvas, quality = 'high', picture = 'pixel') {
  gfx.quality = quality; Pixels.set(picture);
  // Big square pixels have no use for smoothed edges, and on a phone's fine screen those take a great deal of memory.
  gfx.edges = !Pixels.on;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: gfx.edges, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  gfx.renderer = renderer;

  const scene = new THREE.Scene();
  gfx.scene = scene;

  const camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 1, 700);
  camera.position.copy(ISO_DIR).multiplyScalar(160);
  camera.lookAt(0, 0, 0);
  gfx.camera = camera;

  // Key light from up-screen-left so shadows fall toward the viewer's right.
  const sun = new THREE.DirectionalLight(0xffffff, 2.5);
  sun.position.set(-38, 62, -12);
  sun.target.position.set(0, 0, 0);
  sun.castShadow = true;
  const sc = sun.shadow.camera;
  sc.left = -40; sc.right = 40; sc.top = 40; sc.bottom = -40; sc.near = 10; sc.far = 170;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  gfx.sun = sun;

  const hemi = new THREE.HemisphereLight(0xffffff, 0x222222, 0.95);
  scene.add(hemi);
  gfx.hemi = hemi;

  // weak counter light from the viewer's side to keep near faces readable
  const fill = new THREE.DirectionalLight(0xffffff, 0.5);
  fill.position.set(30, 18, 40);
  scene.add(fill);
  gfx.fill = fill;

  const lamp = new THREE.PointLight(0xffffff, 0, 17, 1.15);
  lamp.visible = false;
  scene.add(lamp);
  gfx.lamp = lamp; gfx.dim = gfx.dimTo = 1;

  initMaterials();
  setQuality(quality);
  resize();
  return gfx;
}

export function setQuality(q) {
  gfx.quality = q;
  const size = q === 'low' ? 1024 : (q === 'medium' ? 3 : 4) * (Pixels.on ? 512 : 1024);      // a shadow need not be finer than the pixels it falls on
  const sun = gfx.sun;
  if (sun.shadow.mapSize.x !== size) {
    sun.shadow.mapSize.set(size, size);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  }
  gfx.renderer.shadowMap.enabled = true;
  resize();
}

export function resize() {
  const r = gfx.renderer;
  if (!r) return;
  const w = window.innerWidth, h = window.innerHeight;
  gfx.w = w; gfx.h = h;
  const cap = Pixels.on ? 3 : gfx.quality === 'low' ? 1.25 : gfx.quality === 'medium' ? 1.75 : 2;       // big square pixels cost next to nothing to put on a fine screen
  r.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
  r.setSize(w, h, false);
  updateFrustum();
  if (Pixels.on) Pixels.resize(r.domElement.width, r.domElement.height, r.domElement.height / Math.max(CAM.viewH, CAM.minViewW * h / w));
}

// 'pixel' or 'big pixel': drawn small and shown in big square pixels (pixels.js). 'smooth': as fine as the screen allows.
export function setPicture(mode) {
  Pixels.set(mode);
  if (!Pixels.on) gfx.ink.value = 0;
  setQuality(gfx.quality);
}

function updateFrustum() {
  const c = gfx.camera;
  const aspect = gfx.w / gfx.h;
  let viewH = Math.max(CAM.viewH, CAM.minViewW / aspect);
  const z = cam.zoom * cam.zoomUser * cam.zoomFx;
  viewH /= z;
  const viewW = viewH * aspect;
  cam.viewH = viewH; cam.viewW = viewW;
  c.left = -viewW / 2; c.right = viewW / 2; c.top = viewH / 2; c.bottom = -viewH / 2;
  c.updateProjectionMatrix();
}

export function addShake(a) { cam.shake = Math.min(1.6, cam.shake + a); }

let _shakeT = 0;
export function updateCamera(dt, realDt, shakeScale = 1) {
  cam.shake = Math.max(0, cam.shake - realDt * 2.6);
  _shakeT += realDt * 38;
  const sh = cam.shake * cam.shake * 0.42 * shakeScale;
  const ox = Math.sin(_shakeT * 1.3) * sh + Math.sin(_shakeT * 2.9) * sh * 0.5;
  const oz = Math.cos(_shakeT * 1.7) * sh + Math.sin(_shakeT * 3.3) * sh * 0.5;
  const c = gfx.camera;
  const x = cam.tx + cam.panX + ox, z = cam.tz + cam.panZ + oz, y = cam.ty;
  c.position.set(x + ISO_DIR.x * 160, y + ISO_DIR.y * 160, z + ISO_DIR.z * 160);
  updateFrustum();
}

export function clampPan() {
  const d = Math.hypot(cam.panX, cam.panZ);
  if (d > CAM.panLimit) { cam.panX *= CAM.panLimit / d; cam.panZ *= CAM.panLimit / d; }
  cam.zoomUser = clamp(cam.zoomUser, CAM.zoomMin, CAM.zoomMax);
}

// world position -> CSS pixel position
const _proj = new THREE.Vector3();
export function worldToScreen(x, y, z) {
  _proj.set(x, y, z).project(gfx.camera);
  return { x: (_proj.x * 0.5 + 0.5) * gfx.w, y: (-_proj.y * 0.5 + 0.5) * gfx.h };
}

export function render() {
  const F = gfx.fire, c = gfx.camera;
  if (F.n.value) {
    c.updateMatrixWorld();
    for (let i = 0; i < F.n.value; i++) { const w = F.world[i]; _proj.set(w.x, w.y, w.z).applyMatrix4(c.matrixWorldInverse); F.at.value[i].set(_proj.x, _proj.y, _proj.z, w.w); }
  }
  if (Pixels.on) {
    gfx.ink.value = clamp(cam.viewH / (Pixels.H / Pixels.k) * 1.15 - 0.022, 0, 0.05);
    Pixels.draw(gfx.renderer, gfx.scene, c, cam.viewH);
  } else if (gfx.edges) gfx.renderer.render(gfx.scene, c);
  else Pixels.smooth(gfx.renderer, gfx.scene, c);      // the canvas was made for pixels, and smooths nothing itself
}

// Dispose a subtree's geometries (materials are shared and long-lived).
export function disposeTree(obj) {
  obj.traverse((o) => {
    if (o.geometry && !o.userData.sharedGeo) o.geometry.dispose();
    if (o.isSkinnedMesh && o.skeleton) o.skeleton.dispose();      // its bone texture
  });
  if (obj.parent) obj.parent.remove(obj);
}

export { damp };
