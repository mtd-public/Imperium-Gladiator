// Rendering core: renderer, isometric camera rig, monochrome lighting, shared
// materials, and the Geo builder used to model every prop and creature from
// primitives with per-vertex grey values.

import * as THREE from '../../vendor/three.module.min.js';
import { CAM, PIGMENTS, FUMES } from '../config.js';
import { DYES, LOW_DYES, LOW_BOLD, MOODS, INK, TONES, OWN } from '../palette.js';
import { clamp, clamp01, damp, smooth } from './util.js';
import { Pixels } from './pixels.js';
import { Low, Twins } from './low.js';
import { LAYER, layerOf, groundOf, tilesOf, texels, tileUrl } from './texels.js';
import { Retro, useGfx, model as lowModel, ground as lowGround, marks as lowMarks } from './retro.js';

export { THREE, Twins, lowGround, lowMarks };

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
  shake: 0, kickX: 0, kickZ: 0, punch: 0,
  viewW: 1, viewH: 1,
};

// The camera looks down into the pit from one corner and never turns, unless it stands behind the gladiator (view, below).
// These three always say how it stands: from the scene to the camera, and what is right and up in the picture.
export const ISO_DIR = new THREE.Vector3(1, 1, 1).normalize(), camR = new THREE.Vector3(1, 0, -1).normalize(), camU = new THREE.Vector3(-1, 2, -1).normalize();
const S2 = Math.SQRT1_2, REACH = 160, ISO_AZ = -0.75 * Math.PI, ISO_EL = Math.asin(1 / Math.sqrt(3));      // how far the camera stands from what it looks at
gfx.reach = { value: REACH };              // in the 64-bit picture it sees in depth, and stands much nearer: so many times the height of what it shows
gfx.lens = 2.05; gfx.flat = { value: new THREE.Vector4() };
// The other place to stand, only in the 64-bit picture: over the gladiator's shoulder (js/game/shoulder.js leads it). k: how much of
// the way there the camera is. (x, y, z): what it looks at then, from `dist` away, along yaw and down by pitch. fov: how much it
// takes in from top to bottom, in radians. near: how much of what stands right before it is left out. az: the way it looks along the ground at this moment, wherever it stands
export const view = gfx.view = { k: 0, x: 0, y: 0, z: 0, yaw: ISO_AZ, pitch: 0.29, dist: 5.3, fov: 1.01, near: 0, az: ISO_AZ };
const ahead = { x: -S2, z: -S2 };

// screen (x right, y up) -> world ground direction (x,z)
export function screenToWorldDir(sx, sy) {
  return { x: sy * ahead.x - sx * ahead.z, z: sy * ahead.z + sx * ahead.x };
}
// world ground delta -> screen delta in world units (x right, y up)
export function worldToScreenDir(wx, wz) {
  return { x: wz * ahead.x - wx * ahead.z, y: (wx * ahead.x + wz * ahead.z) * 0.57735 };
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
// An accent that is only there in colour: white, or that grey, in black and white.
export const hue = (hex, was = 0xffffff) => (gfx.colour.value ? hex : was);

// ---------- dyes ----------
// The ramps of palette.js, one to a row of a small texture, already leaning towards the mood of the moment. Every
// surface ends its shader by looking up the colour of the grey it has come out as (dyed() below).
const RAMP_W = 64, DYE_NAMES = Object.keys(DYES), DYE_N = DYE_NAMES.length, DYE_ID = new Map(DYE_NAMES.map((n, i) => [n, i]));
gfx.colour = Pixels.colour;                                      // 1 in colour, 0 in black and white
gfx.dyes = { value: null };
export function dyeId(name) { const i = typeof name === 'number' ? name : DYE_ID.get(name); if (i === undefined) throw new Error('no such dye: ' + name); return i; }
const WINE = dyeId('wine'), BANE = dyeId('bane'), FUME = dyeId('fume');

const toLab = (hex) => {                                         // OKLab: even steps for the eye, so that a mixture is never muddy
  const c = tint(hex), l = Math.cbrt(0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b), m = Math.cbrt(0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b), s = Math.cbrt(0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const fromLab = (L, a, b, out, i) => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  _c.setRGB(clamp01(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), clamp01(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), clamp01(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s));
  _c.getRGB(_c, THREE.SRGBColorSpace); out[i] = _c.r * 255; out[i + 1] = _c.g * 255; out[i + 2] = _c.b * 255;
};
const mix3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const rampAt = (stops, y) => { let i = 1; while (i < stops.length - 1 && stops[i][0] < y) i++; const a = stops[i - 1], b = stops[i]; return mix3(a[1], b[1], clamp01((y - a[0]) / (b[0] - a[0]))); };
const _c = new THREE.Color(), rampOf = (stops) => Object.entries(stops).map(([k, hex]) => [+k / 100, toLab(hex)]).sort((a, b) => a[0] - b[0]);
const RAMPS = DYE_NAMES.map((n) => rampOf(DYES[n]));
let _low = null;                                                 // and those of the 64-bit picture, mixed when it is first chosen
const lowRamps = () => _low || (_low = DYE_NAMES.map((n, d) => { const k = LOW_BOLD.behind.includes(n) ? LOW_BOLD.calm : LOW_BOLD.bold; return LOW_DYES[n] ? rampOf(LOW_DYES[n]) : RAMPS[d].map(([y, c]) => [y, [c[0], c[1] * k, c[2] * k]]); }));
const _moods = new Map();
function moodRamps(name) {
  const key = gfx.low ? 'low ' + name : name; let R = _moods.get(key);
  if (R) return R;
  const RAMPS_ = gfx.low ? lowRamps() : RAMPS;
  const M = MOODS[name], shade = toLab(M.shade), light = toLab(M.light);
  R = new Float32Array(RAMP_W * DYE_N * 4);
  for (let d = 0; d < DYE_N; d++) for (let i = 0, own = OWN.includes(DYE_NAMES[d]) ? 0.4 : d === WINE || d === BANE || d === FUME ? 0 : 1; i < RAMP_W; i++) {
    const y = i / (RAMP_W - 1), c = rampAt(RAMPS_[d], y);
    const t = mix3(shade, light, smooth(clamp01((y - 0.12) / 0.6)));
    const k = Math.min(1, own * M.k * (0.55 + 0.9 * Math.abs(y - 0.42)));      // a mood shows most at both ends; the middle keeps the colour of the thing itself
    fromLab(c[0], c[1] + (t[1] - c[1]) * k, c[2] + (t[2] - c[2]) * k, R, (d * RAMP_W + i) * 4);
    R[(d * RAMP_W + i) * 4 + 3] = 255;
  }
  _moods.set(key, R);
  return R;
}
const mood = { name: 'plain', from: null, to: null, t: 1, dur: 1, now: null, sky: new THREE.Color(), sky0: new THREE.Color(), sky1: new THREE.Color(), haze: new THREE.Color(), haze0: new THREE.Color(), haze1: new THREE.Color(), far: new THREE.Color(), far0: new THREE.Color(), far1: new THREE.Color(), land: new THREE.Color(), land0: new THREE.Color(), land1: new THREE.Color(), rim: new THREE.Color(1, 1, 1), rim0: new THREE.Color(1, 1, 1), rim1: new THREE.Color(1, 1, 1) };
gfx.haze = mood.haze; gfx.air = mood;                            // what drifts in the sky of this mood, and its sky, horizon and land (space.js)
gfx.onMood = [];                                                 // called whenever the ramps have changed (sprites.js mixes its smoke from them)
// Lean the picture towards a mood of palette.js, over so many seconds. While Wrath burns the air is its own.
export function setMood(name, secs = 0) {
  if (!MOODS[name]) name = 'plain';
  const M = gfx.look === 'wrath' ? MOODS.wrath : MOODS[name];
  mood.name = name; mood.to = moodRamps(name); mood.from = mood.now ? mood.now.slice() : mood.to; mood.t = 0; mood.dur = secs;
  mood.sky0.copy(mood.sky); mood.sky1.set(M.sky); mood.haze0.copy(mood.haze); mood.haze1.set(M.haze); mood.far0.copy(mood.far); mood.far1.set(M.far); mood.land0.copy(mood.land); mood.land1.set(M.land); mood.rim0.copy(mood.rim); mood.rim1.set(M.rim).convertLinearToSRGB();
  if (!secs || !gfx.dyes.value) stepMood(0);
}
function stepMood(dt) {
  if (mood.t >= 1 || !mood.to) return;
  mood.t = mood.dur > 0 ? Math.min(1, mood.t + dt / mood.dur) : 1;
  const k = smooth(mood.t), A = mood.from, B = mood.to, now = mood.now || (mood.now = new Float32Array(B.length));
  for (let i = 0; i < now.length; i++) now[i] = A[i] + (B[i] - A[i]) * k;
  if (!gfx.dyes.value) {
    const t = gfx.dyes.value = new THREE.DataTexture(new Uint8Array(now.length), RAMP_W, DYE_N, THREE.RGBAFormat);
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
  }
  gfx.dyes.value.image.data.set(now); gfx.dyes.value.needsUpdate = true;
  mood.sky.lerpColors(mood.sky0, mood.sky1, k); mood.haze.lerpColors(mood.haze0, mood.haze1, k); mood.far.lerpColors(mood.far0, mood.far1, k); mood.land.lerpColors(mood.land0, mood.land1, k); mood.rim.lerpColors(mood.rim0, mood.rim1, k);
  Pixels.rim = mood.rim; hazeOver();
  if (gfx.colour.value && gfx.scene) gfx.scene.background = mood.sky;
  for (const fn of gfx.onMood) fn();
}
// The poison of the Blight is green, violet or red, and what is full of it wears the dye `fume`: this mixes it anew. No mood leans it,
// and it is the one dye that is seen in black and white, too.
let fume = 'green';
export function setFume(hue) {
  if (hue === fume || !FUMES[hue]) return; fume = hue; const A = FUMES[hue], dark = new THREE.Color(A.deep).multiplyScalar(0.25).getHex();
  RAMPS[FUME] = rampOf({ 0: dark, 24: A.deep, 52: A.mid, 78: A.core, 100: A.hot }); if (_low) _low[FUME] = RAMPS[FUME];
  const row = new Float32Array(RAMP_W * 4); for (let i = 0; i < RAMP_W; i++) { const c = rampAt(RAMPS[FUME], i / (RAMP_W - 1)); fromLab(c[0], c[1], c[2], row, i * 4); row[i * 4 + 3] = 255; }
  for (const R of new Set([..._moods.values(), mood.now, mood.from, mood.to])) if (R) R.set(row, FUME * RAMP_W * 4);
  if (gfx.dyes.value && gfx.dyes.value.image.data.length === _size()) { gfx.dyes.value.image.data.set(row, FUME * RAMP_W * 4); gfx.dyes.value.needsUpdate = true; }
}
const _size = () => RAMP_W * DYE_N * 4;
// The colour of a dye (its name or id) at a grey 0..1, as it is now: linear, or null in black and white.
export function dyeAt(name, y, out = new THREE.Color()) {
  if (!gfx.colour.value || !mood.now) return null;
  const i = ((gfx.look === 'wrath' ? WINE : typeof name === 'number' ? name : dyeId(name)) * RAMP_W + Math.round(clamp01(y) * (RAMP_W - 1))) * 4;
  return out.setRGB(mood.now[i] / 255, mood.now[i + 1] / 255, mood.now[i + 2] / 255, THREE.SRGBColorSpace);
}

// Give a shader its dye: a uniform { value: dyeId(name) }, or nothing for models made with Geo, whose every part knows its own.
export function dyed(shader, dye) {
  const own = dye === undefined;
  shader.uniforms.uDyes = gfx.dyes; shader.uniforms.uColour = gfx.colour; shader.uniforms.uGrid = Pixels.grid; shader.uniforms.uSteps = Pixels.steps; shader.uniforms.uTurn = gfx.turn;
  if (!own) shader.uniforms.uDye = dye;
  if (own) shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float dyeOf; varying float vDye;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vDye = inked.w > 254.5 ? dyeOf : inked.w;');      // 255: each member of a crowd has its own (crowd.js)
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uDyes; uniform float uColour; uniform vec2 uGrid; uniform vec4 uSteps, uTurn; ${own ? 'varying float vDye; uniform float uKeep;' : 'uniform float uDye;'}
float bayer4(vec2 p) { vec2 a = floor(mod(p, 4.0)), b = floor(a * 0.5); a = mod(a, 2.0); return (4.0 * (2.0 * a.x + 3.0 * a.y - 4.0 * a.x * a.y) + (2.0 * b.x + 3.0 * b.y - 4.0 * b.x * b.y) + 0.5) / 16.0; }`)
    .replace('#include <dithering_fragment>', `#include <dithering_fragment>
  if (${own ? `(uColour > 0.5 || abs(vDye - ${FUME}.0) < 0.5) && vColor.r + vColor.g + vColor.b >= 0.0` : `uColour > 0.5 || abs(uDye - ${FUME}.0) < 0.5`}) {
    float y = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722)); vec3 thrown = gl_FragColor.rgb - y;          // thrown: what a fire or a shot has thrown on it
    y = clamp(y, 0.0, 1.0);
    vec2 st = ${own ? 'vMark.x > 0.5 ? uSteps.xy : uSteps.zw' : 'uSteps.zw'};                                    // in the pixel picture: so many tones, and a dither between them
    if (st.x > 0.0) y = clamp(floor(y * st.x + 0.5 + (bayer4(floor(gl_FragCoord.xy) + uGrid) - 0.5) * st.y) / st.x, 0.0, 1.0);
    float row = ${own ? 'floor(vDye + 0.5)' : 'uDye'};
    if (uTurn.w > 0.0${own ? ' && uKeep < 0.5' : ''}) {                                                       // within the ring of Wrath: two other inks, and its edge burns
      float in1 = uTurn.z - length((gl_FragCoord.xy - uTurn.xy) * vec2(1.0, 1.732)) + (bayer4(floor(gl_FragCoord.xy)) - 0.5) * uTurn.w;
      if (in1 > 0.0) { row = ${own ? 'vMark.x > 0.5 ? ' + BANE + '.0 : ' + WINE + '.0' : WINE + '.0'}; if (in1 < uTurn.w * 0.5) y = min(1.0, y * 0.5 + 0.55); }
    }
    gl_FragColor.rgb = clamp(texture2D(uDyes, vec2((y * ${RAMP_W - 1}.0 + 0.5) / ${RAMP_W}.0, (row + 0.5) / ${DYE_N}.0)).rgb + thrown, 0.0, 1.0);
  }${own ? `
  else if (uKeep > 0.5 && uTurn.w < 0.0 && vColor.r + vColor.g + vColor.b >= 0.0) gl_FragColor.rgb = vec3(min(1.0, dot(gl_FragColor.rgb, vec3(0.4, 0.4, 0.55))));      // Wrath in black and white: they stay black and white` : ''}`);
}

// For whatever is painted in its own colours and takes no dye (a moon, a star, a halo): in black and white it keeps only its brightness.
export function faded(mat) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uColour = gfx.colour;
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uColour;')
      .replace('#include <colorspace_fragment>', 'if (uColour < 0.5) gl_FragColor.rgb = vec3(dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722)));\n  #include <colorspace_fragment>');
  };
  return mat;
}

// Something transparent laid over the picture. It leaves the alpha of the picture alone, for that is where the pixel pass
// reads what each pixel is; and in colour it fades in steps, like everything else in a pixel picture.
export function overlay(mat, additive = false) {
  Object.assign(mat, {
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
    blendSrc: THREE.SrcAlphaFactor, blendDst: additive ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uColour = gfx.colour; shader.uniforms.uGrid = Pixels.grid; shader.uniforms.uSteps = Pixels.steps;
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
uniform float uColour; uniform vec2 uGrid; uniform vec4 uSteps;
float bayer4(vec2 p) { vec2 a = floor(mod(p, 4.0)), b = floor(a * 0.5); a = mod(a, 2.0); return (4.0 * (2.0 * a.x + 3.0 * a.y - 4.0 * a.x * a.y) + (2.0 * b.x + 3.0 * b.y - 4.0 * b.x * b.y) + 0.5) / 16.0; }`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
  if (uColour > 0.5 && uSteps.x > 0.0) gl_FragColor.a = floor(gl_FragColor.a * 14.0 + bayer4(floor(gl_FragCoord.xy) + uGrid)) / 14.0;`);
  };
  return mat;
}

// What hangs far behind everything is laid on flat by both cameras, also by the one that sees in depth.
export function distant(mat) {
  const was = mat.onBeforeCompile; mat.userData.key = 'far' + was.toString().length;
  mat.onBeforeCompile = (shader) => {
    was(shader); if (!gfx.low) return;
    shader.uniforms.uFlat = gfx.flat; shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uFlat;').replace('#include <project_vertex>', '#include <project_vertex>\n  if (uFlat.x > 0.0) gl_Position = vec4(mvPosition.xy * uFlat.xy + uFlat.zw, 0.9999, 1.0);');
  };
  return mat;
}

// A light or a halo of one colour, `was` in black and white. For things that stay: they are never let go.
export function toned(mesh, hex, was = 0xffffff) {
  const set = () => mesh.material.color.set(gfx.colour.value ? hex : was);
  gfx.onMood.push(set); set();
  return mesh;
}

// The look of the picture: 'colour', or one of the PIGMENTS, which are black and white under a tinted light.
export function applyPigment(name) {
  const full = !PIGMENTS[name], p = full ? { h: 0, s: 0 } : PIGMENTS[name];
  gfx.pigment = full ? 'colour' : name; gfx.colour.value = full ? 1 : 0;
  if (!mood.to) setMood('plain');
  for (const fn of gfx.onMood) fn();
  if (gfx.sun) {
    gfx.sun.color.copy(hsl(p.h, p.s * 0.55, 0.86));
    gfx.hemi.color.copy(hsl(p.h, p.s * 0.9, 0.62));
    gfx.hemi.groundColor.copy(hsl(p.h, p.s, 0.16));
    gfx.fill.color.copy(hsl(p.h, p.s * 0.8, 0.6));
    gfx.scene.background = full ? mood.sky : hsl(p.h, p.s * 0.8, 0.012);
    if (gfx.lamp) setLights();
  }
  // HUD follows the pigment through CSS variables.
  const root = document.documentElement.style;
  const c = (l, a = 1, sm = 1) => `hsla(${p.h}, ${Math.round(p.s * sm * 100)}%, ${l}%, ${a})`;
  root.setProperty('--line', full ? INK.line : c(40, 1, 0.8));
  root.setProperty('--mid', full ? INK.mid : c(60, 1, 0.8));
  root.setProperty('--pale', full ? INK.pale : c(72, 1, 0.7));
  root.setProperty('--bone', full ? INK.bone : c(90, 1, 0.6));
  root.setProperty('--veil', full ? INK.veil : c(3, 0.82));
  for (const [name, hex] of Object.entries(TONES)) root.setProperty('--' + name, full ? hex : '#ffffff');
  document.documentElement.classList.toggle('mono', !full);
}

// Draw something as it looks by itself: in no mood, outside Wrath, away from the fires of the pit, in unbroken tones.
const plainDyes = {};
export function apart(draw) {
  const steps = Pixels.steps.value, was = [gfx.dyes.value, steps.toArray(), gfx.turn.value.w, gfx.ink.value, gfx.fire.n.value, hazeAt.z];
  const own = gfx.low ? 'low' : 'full';
  if (!plainDyes[own]) { const t = plainDyes[own] = new THREE.DataTexture(new Uint8Array(moodRamps('plain')), RAMP_W, DYE_N, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; }
  gfx.dyes.value = plainDyes[own]; steps.set(0, 0, 0, 0); gfx.turn.value.w = 0; gfx.ink.value = 0; gfx.fire.n.value = 0; hazeAt.z = 0;
  try { return draw(); } finally { gfx.dyes.value = was[0]; steps.fromArray(was[1]); gfx.turn.value.w = was[2]; gfx.ink.value = was[3]; gfx.fire.n.value = was[4]; hazeAt.z = was[5]; }
}

// The Wrath look. In colour the whole picture turns: a ring runs out from the gladiator, and within it the world is
// printed in wine and gold-edged black. In black and white the lights flood one violet, and self-lit whites stay white-hot.
gfx.turn = { value: new THREE.Vector4() };                       // the ring as every shader sees it: its middle and radius in pixels, and how ragged its edge is (0: there is none)
const turn = { k: 0, x: 0, y: 0, z: 0 };
function placeTurn(w, h, metre) {                                // w, h: the picture about to be drawn. metre: pixels to one
  const v = gfx.turn.value, k = turn.k;
  if (!k) { v.w = gfx.look === 'wrath' ? -1 : 0; return; }        // below nothing: black and white, where the lights do the turning
  _proj.set(turn.x, turn.y, turn.z).project(gfx.camera);
  v.set((_proj.x * 0.5 + 0.5) * w, (_proj.y * 0.5 + 0.5) * h, k >= 1 ? 1e5 : 110 * k ** 2.4 * metre, k >= 1 ? 1 : 0.55 * metre);
}
export function setLook(mode) {
  gfx.look = mode;
  setMood(mood.name, mode === 'wrath' ? 0.3 : 0.5);
  if (mode === 'wrath' && gfx.sun && !gfx.colour.value) {
    const h = 264;
    gfx.sun.color.copy(hsl(h, 0.62, 0.52));
    gfx.hemi.color.copy(hsl(h, 0.7, 0.4)); gfx.hemi.groundColor.copy(hsl(h, 1, 0.07));
    gfx.fill.color.copy(hsl(h, 0.7, 0.42));
    gfx.scene.background = hsl(h, 0.9, 0.03);
  } else if (gfx.sun) applyPigment(gfx.pigment);
  if (gfx.sun) setLights();
}

// How bright the pit is. 1 is full light. A round fought in the dark sinks the key and sky lights and hangs
// a lamp over the gladiator; whatever glows of itself (eyes, shots, fire, telegraphs, the Eye) is untouched.
function setLights() {
  const wrath = gfx.look === 'wrath' && !gfx.colour.value, k = gfx.dim;
  gfx.sun.intensity = (wrath ? 3.3 : 2.9) * k; gfx.hemi.intensity = 1.15 * k; gfx.fill.intensity = 0.55 * k;
  gfx.lamp.color.copy(gfx.sun.color); gfx.lamp.intensity = (gfx.colour.value ? 27 : 36) * (1 - k) * gfx.lampK;      // always hung, if only at nothing: another light would mean other shaders, built in the middle of a fight
}
gfx.lampK = 1;                         // under the arena the lamp over the gladiator burns low: there are others
export function setDim(k) { gfx.dimTo = k; }
export function updateLights(dt, x, y, z) {
  stepMood(dt);
  gfx.lamp.position.set(x, y + (gfx.colour.value ? 5.4 : 4.2), z);        // in colour a little higher, or it bleaches the gladiator before it reaches the floor
  const wrath = gfx.look === 'wrath', want = wrath && gfx.colour.value ? 1 : 0;
  turn.x = x; turn.y = y; turn.z = z;
  if (turn.k !== want) turn.k = gfx.colour.value ? clamp01(turn.k + (want ? dt / 0.45 : -dt / 0.6)) : 0;
  Pixels.edge = 1 + turn.k * 0.9;                                // the thin bright edge of a figure, broader in Wrath
  const to = !wrath ? gfx.dimTo : gfx.colour.value ? Math.min(gfx.dimTo, 0.76) : Math.max(gfx.dimTo, 0.4);
  if (gfx.dim === to) return;
  gfx.dim = Math.abs(gfx.dim - to) < 0.004 ? to : damp(gfx.dim, to, to < gfx.dim ? 1.7 : 3.2, dt);
  setLights();
}

// ---------- the two ways to shade ----------
// Every material is known from the first time it is built. When the picture changes to or from the 64-bit one, each is built
// again by the other set of rules: three.js keeps both programs, so the second time costs nothing; but it keeps only one table
// of the values they are given, the last one made, so the other's is kept here.
gfx.low = false;
const known = new Set(), given = new WeakMap(), forget = (e) => known.delete(e.target);
THREE.Material.prototype.customProgramCacheKey = function () {
  if (!known.has(this)) { known.add(this); this.addEventListener('dispose', forget); }
  return this.onBeforeCompile.toString() + this.userData.key + (gfx.low ? '|64' : '');
};
THREE.ShaderMaterial.prototype.onBeforeCompile = function (shader) { if (gfx.low) { shader.fragmentShader = '#define RETRO\n' + shader.fragmentShader; shader.vertexShader = '#define RETRO\n' + shader.vertexShader; } };
gfx.before = [];                                                 // called before every picture
gfx.onLow = [];                                                  // called when the picture changes from one set to the other
function setLow(on) {
  if (gfx.low === on) return;
  gfx.low = on; Twins.set(on);
  if (gfx.sun) gfx.sun.castShadow = !on;
  const P = gfx.renderer && gfx.renderer.properties, was = on ? 0 : 1, is = on ? 1 : 0;
  for (const m of known) {
    if (P) { const p = P.get(m), g = given.get(m) || [null, null]; g[was] = p.uniforms; given.set(m, g); if (g[is]) p.uniforms = g[is]; }
    m.needsUpdate = true;
  }
  if (mood.now) setMood(mood.name);                               // each of the two has its own ramps
  for (const fn of gfx.onLow) fn(on);
}
// Which tile each dye wears on the ground, and how many of them go to a metre (in hundredths).
function dyeTiles() {
  const d = new Uint8Array(DYE_N * 4); for (let i = 0; i < DYE_N; i++) { const l = groundOf(i); d[i * 4] = l; d[i * 4 + 1] = Math.round(tilesOf(l) * 100); }
  const t = new THREE.DataTexture(d, DYE_N, 1, THREE.RGBAFormat); t.needsUpdate = true; return t;
}
// The haze that the far side goes under. Where the sky is all but black (at night, and under the arena) it is the dark itself.
const hazeCol = new THREE.Vector3(), hazeAt = new THREE.Vector3(9, 74, 0.8), _h = new THREE.Color();
Retro.haze.value = hazeCol; Retro.air.value = hazeAt;
const _h2 = new THREE.Color();
function hazeOver() {
  const s = mood.sky, dark = clamp01(1.25 - (s.r + s.g + s.b) / 0.024);
  _h.copy(mood.haze).lerp(mood.far, 0.42).lerp(_h2.copy(s).lerp(mood.haze, 0.3), dark); _h.convertLinearToSRGB(); hazeCol.set(_h.r, _h.g, _h.b); hazeAt.set(9 + 3 * dark, 74 - 22 * dark, 0.8 + 0.14 * dark);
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
// out by uInk more; and the alpha of the picture says what each pixel is: 0 ink, 0.5 the skin of an inked model, 1 the set
// (an eighth to the side of the last two: something there shines in a colour of its own, and wants no drawing over it).
// The same mark carries the finish of the surface: the glint on metal and shell, and the blotches of a hide, which are
// laid on in the pose the model was built in, so they stay where they are as it moves.
gfx.ink = { value: 0 }; gfx.noise = { value: null }; gfx.brush = { value: null };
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
    .replace('#include <dithering_fragment>', `#include <dithering_fragment>
  if (uInk > 0.0) {
    bool own = false;                                // it shines in an accent colour of its own
#ifdef USE_COLOR
    own = vColor.r + vColor.g + vColor.b < 0.0;
#endif
    gl_FragColor.a = vMark.x > 1.5 ? 0.0 : vMark.x > 0.5 ? (own ? 0.625 : 0.5) : (own ? 0.875 : 1.0);
  }`);
}

function initMaterials() {
  const gradientMap = makeGradientMap();
  MAT.gradient = gradientMap;
  MAT.toon = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap });
  // keep: whether it holds on to its colours when Wrath turns the world. Both kinds share one program.
  const patched = (keep) => (shader) => { if (gfx.low) return lowModel(shader, keep); glowPatch(shader); firelit(shader); inkPatch(shader); dyed(shader); shader.uniforms.uKeep = { value: keep }; }, patch = patched(0);
  MAT.toon.onBeforeCompile = patch;
  MAT.own = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap });       // the gladiator, what they hold, and the Eye
  MAT.own.onBeforeCompile = patched(1);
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
  gfx.onMood.push(() => { MAT.white.color.set(hue(0xfff4dc)); MAT.black.color.set(hue(0x07040d, 0x000000)); MAT.flash.color.set(hue(0xfff6e4)); });
  MAT.tele = (opacity = 0.5, color = 0xffffff) => overlay(new THREE.MeshBasicMaterial({ color, opacity, side: THREE.DoubleSide }));
  MAT.glowTex = makeGlowTexture();
  MAT.shadeTex = makeGlowTexture([[0, 1], [0.42, 0.86], [0.72, 0.4], [1, 0]]);       // the dark under someone's feet (shade.js)
  // Soft halo. Additive reads as light but bleaches to white over a pale floor; `additive: false`
  // lays the colour over the picture instead, so a hue keeps its saturation on sand.
  MAT.glow = (opacity = 1, color = 0xffffff, additive = true) => overlay(new THREE.MeshBasicMaterial({ map: MAT.glowTex, color, opacity }), additive);
  // Flat unlit colour, one shared material per hue (bolts, flame bars). Never dispose these.
  const solids = new Map();
  MAT.solid = (color) => {
    let m = solids.get(color);
    if (!m) { m = new THREE.MeshBasicMaterial({ color }); solids.set(color, m); }
    return m;
  };
}

function makeGlowTexture(stops = [[0, 1], [0.25, 0.55], [0.6, 0.12], [1, 0]]) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, a] of stops) grd.addColorStop(at, `rgba(255,255,255,${a})`);
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// A camera-facing soft glow quad. The camera never rotates, so orientation is set once.
const _glowGeo = new THREE.PlaneGeometry(1, 1);
// A thing of no place: drawn in the pit, in the hall and in the Gyre alike, and so never put away with one of them
export const everywhere = (o) => { o.userData.everywhere = true; return o; };
export function glowSprite(size = 2, opacity = 0.8, color = 0xffffff, additive = true) {
  const m = new THREE.Mesh(_glowGeo, MAT.glow(opacity, color, additive));
  m.scale.setScalar(size);
  m.quaternion.copy(gfx.camera.quaternion);
  m.userData.sharedGeo = true;            // one quad for every glow: disposeTree must leave it alone
  m.renderOrder = 5;
  m.onBeforeRender = faceUs;
  return m;
}
// ... but for the camera behind the gladiator, which does turn: whatever has been hung up for the other one is turned to it as it is
// drawn. userData.still: it belongs to one place, and is only good from there
function faceUs() {
  if (this.userData.still || !((view.k > 0 && gfx.low) || this.userData.faced)) return;
  this.userData.faced = view.k > 0;
  const E = this.matrixWorld.elements, x = Math.hypot(E[0], E[1], E[2]), y = Math.hypot(E[4], E[5], E[6]);
  E[0] = camR.x * x; E[1] = camR.y * x; E[2] = camR.z * x; E[4] = camU.x * y; E[5] = camU.y * y; E[6] = camU.z * y; E[8] = ISO_DIR.x; E[9] = ISO_DIR.y; E[10] = ISO_DIR.z;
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
    this.P = []; this.N = []; this.C = []; this.K = []; this.S = []; this.W = []; this.F = []; this.D = [];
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
    // The dye (palette.js) of what is added: a name, or a function of its grey. A primitive can say otherwise.
    this.dye = o.dye ?? 'slate';
    // The same model in few triangles, for the 64-bit picture (low.js). tex: the tile it wears there, if not that of its dye.
    this.tex = o.tex; this.only = 0;
    this.twin = new Low({ lin, tint, dyeOf: (q, v, i) => this.dyeOf(q, v, i), layerFor: (q, dye) => { const t = q.tex ?? this.tex; return t !== undefined ? LAYER[t] : layerOf(dye); }, glossOf: (q, v) => { const f = q.gloss ?? this.gloss; return typeof f === 'function' ? f(Array.isArray(v) ? v[v.length - 1] : typeof v === 'number' ? v : 0.5) : f; }, ribbon: (low, ...a) => ownRibbon.apply(low, a) });
    if (this.ink > 0) this.twin.least = 0.045;
  }
  // The low one alone, in other proportions: broader about its bones (see Low.mould), or simply larger.
  mould(at) { this.twin.mould(at); return this; }
  swell(x, y = x, z = x) { this.twin.swell(x, y, z); return this; }
  // What fn adds is only for the fine model, or only for the low one.
  fine(fn) { const w = this.only; this.only = 1; fn(this); this.only = w; return this; }
  coarse(fn) { const w = this.only; this.only = 2; fn(this); this.only = w; return this; }
  // Give another dye to all that has been added since vertex `from`: map is { old: new }.
  redye(from, map) { const M = new Map(Object.entries(map).map(([a, b]) => [dyeId(a), dyeId(b)])); this.twin.redye(from, M, this.count); for (let i = from; i < this.D.length; i++) { const q = M.get(this.D[i]); if (q !== undefined) this.D[i] = q; } return this; }
  dyeOf(o, v, i) { const d = o.dye ?? this.dye; return d === 'each' ? 255 : dyeId(typeof d === 'function' ? d(v, i) : d); }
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
  //      dye: the ramp of palette.js that gives its grey a colour ('each': every instance has its own),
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
    const ik = o.ink ?? 1, sm = (o.sm ?? this.smooth) && na ? 1 : 0, bn = o.bone ?? this.bone, from = this.P.length / 3, dy = this.dyeOf(o, Array.isArray(v) ? (v[0] + v[1]) / 2 : v);
    for (let i = 0; i < pa.count; i++) {
      const ly = pa.getY(i);
      _v.set(pa.getX(i), ly, pa.getZ(i)).applyMatrix4(_mat);
      this.P.push(_v.x, _v.y, _v.z); this.K.push(ik); this.S.push(sm); this.D.push(dy);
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
      { p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], q: _q2, s: [1, len, 1], v: o.v, c: o.c, e: o.e, dye: o.dye, sm: o.sm, ink: o.ink, bone: o.bone, bw: o.bw, gloss: o.gloss, hide: o.hide });
  }
  // box beam (w x h cross-section) running from a to b
  beam(a, b, w, h, o = {}) {
    _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = _d.length() || 1e-4;
    _q2.setFromUnitVectors(_Y, _d.multiplyScalar(1 / len));
    return this.add(cached(`b${w},1,${h}`, () => new THREE.BoxGeometry(w, 1, h)),
      { p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], q: _q2, s: [1, len, 1], v: o.v, c: o.c, e: o.e, dye: o.dye, sm: o.sm, ink: o.ink, bone: o.bone, bw: o.bw, gloss: o.gloss, hide: o.hide });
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
    let dy = 0;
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
      col(c); this.K.push(ik); this.S.push(sm); this.D.push(dy); this.W.push(skin[i][0], skin[i][1], skin[i][2]);
    };
    const putC = (i, sgn, c) => { const q = ctr[i], nrm = tans[i]; this.P.push(q[0], q[1], q[2]); this.N.push(nrm[0] * sgn, nrm[1] * sgn, nrm[2] * sgn); col(c); this.K.push(ik); this.S.push(0); this.D.push(dy); this.W.push(skin[i][0], skin[i][1], skin[i][2]); };
    const putR = (i, j, sgn, c) => { const ring = rings[i], q = tans[i]; this.P.push(ring[j * 3], ring[j * 3 + 1], ring[j * 3 + 2]); this.N.push(q[0] * sgn, q[1] * sgn, q[2] * sgn); col(c); this.K.push(ik); this.S.push(0); this.D.push(dy); this.W.push(skin[i][0], skin[i][1], skin[i][2]); };
    for (let i = 0; i < n - 1; i++) {
      let c0 = cols[i], c1 = cols[i + 1];
      if (o.band && !acc) c0 = c1 = lin(o.band(i));
      dy = this.dyeOf(o, o.band ? o.band(i) : vf((i + 0.5) / (n - 1), i), i);
      for (let j = 0; j < sides; j++) {
        const k = (j + 1) % sides;
        put(i, j, c0); put(i, k, c0); put(i + 1, k, c1);
        put(i, j, c0); put(i + 1, k, c1); put(i + 1, j, c1);
      }
    }
    dy = this.dyeOf(o, o.band ? o.band(0) : vf(0, 0), 0);
    if (o.capA) for (let j = 0; j < sides; j++) { const k = (j + 1) % sides, c = o.band && !acc ? lin(o.band(0)) : cols[0]; putC(0, -1, c); putR(0, k, -1, c); putR(0, j, -1, c); }
    dy = this.dyeOf(o, o.band ? o.band(n - 2) : vf(1, n - 1), n - 2);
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
  // centre and normal returns a new grey, or [grey, dye], or undefined to leave it. Whole faces, so edges stay hard.
  paint(fn, from = 0, to = this.P.length / 3) {
    const P = this.P, C = this.C;
    for (let i = from; i < to; i += 3) {
      const a = i * 3;
      const ux = P[a + 3] - P[a], uy = P[a + 4] - P[a + 1], uz = P[a + 5] - P[a + 2], vx = P[a + 6] - P[a], vy = P[a + 7] - P[a + 1], vz = P[a + 8] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1;
      let v = fn((P[a] + P[a + 3] + P[a + 6]) / 3, (P[a + 1] + P[a + 4] + P[a + 7]) / 3, (P[a + 2] + P[a + 5] + P[a + 8]) / 3, nx / l, ny / l, nz / l);
      if (v === undefined) continue;
      if (Array.isArray(v)) { this.D[i] = this.D[i + 1] = this.D[i + 2] = dyeId(v[1]); v = v[0]; }
      const c = lin(v); for (let k = 0; k < 9; k++) C[a + k] = c;
    }
    this.twin.paint(fn, from, to, dyeId, this.count);
    return this;
  }
  get count() { return this.P.length / 3; }       // vertices so far: a mark to hand to paint() or warp()
  // Reshape everything added so far: fn(x, y, z, vertexIndex, out) writes the new position into out.
  // (For proportions that no single matrix gives, e.g. longer legs under an unchanged trunk.)
  warp(fn, from = 0, to = this.P.length / 3) {
    const P = this.P, o = [0, 0, 0];
    for (let i = from; i < to; i++) { fn(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], i, o); P[i * 3] = o[0]; P[i * 3 + 1] = o[1]; P[i * 3 + 2] = o[2]; }
    this.twin.warp(fn, from, to, this.count);
    return this;
  }
  // extruded 2D shape (in XY, depth along +Z)
  extrude(shape, depth, o, key) {
    const make = () => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 6 });
    return this.add(key ? cached('x' + key, make) : make(), o);
  }

  build() {
    const P = this.P, n = P.length / 3, S = this.S, K = this.K;
    const H = this.ink > 0 ? inkHull(P, K, this.ink) : null, hull = H ? H.pos : null, hn = hull ? hull.length / 3 : 0, T = this.twin;
    if (!T.n && n && !T.marks.length) T.copy(P, this.C, this.D);
    const all = n + hn + T.n, pos = new Float32Array(all * 3), col = new Float32Array(all * 3), nor = new Float32Array(all * 3);
    const mark = new Uint8Array(all * 4), D = this.D;           // what it is (0 the set, 1 a figure, 2 the ink round it), gloss, hide, dye
    for (let i = 0; i < n; i++) mark[i * 4 + 3] = D[i];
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
      for (let i = 0; i < n + hn; i++) mark[i * 4] = i < n ? 1 : 2;
      for (const [a, b, gloss, hide] of this.F) for (let i = a; i < b; i++) { mark[i * 4 + 1] = gloss * 255; mark[i * 4 + 2] = hide * 255; }
    }
    const si = this.skin ? new Uint16Array(all * 4) : null, sw = si ? new Float32Array(all * 4) : null;
    T.write(n + hn, pos, nor, col, mark, si, sw, !!hull);
    const g = new THREE.BufferGeometry();
    g.setAttribute('inked', new THREE.BufferAttribute(mark, 4));
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    if (this.skin) {
      const W = this.W;
      const put = (dst, v) => { const w = W[v * 3 + 2]; si[dst * 4] = W[v * 3]; si[dst * 4 + 1] = W[v * 3 + 1]; sw[dst * 4] = 1 - w; sw[dst * 4 + 1] = w; };
      for (let i = 0; i < n; i++) put(i, i);
      for (let i = 0; i < hn; i++) put(n + i, H.src[i]);
      g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    }
    g.computeBoundingSphere(); g.userData.bare = n;             // without the ink
    return Twins.add(g, n + hn, T.n);
  }

  mesh(mat = MAT.toon, shadows = true) {
    const m = new THREE.Mesh(this.build(), mat);
    m.castShadow = shadows; m.receiveShadow = shadows;
    return m;
  }
}

// Whatever is added to a model is told to its low twin too, in the same words.
const ownRibbon = Geo.prototype.ribbon;
for (const name of ['add', 'box', 'cyl', 'tube', 'cone', 'sph', 'ico', 'octa', 'torus', 'seg', 'beam', 'sweep', 'loft', 'shell', 'ribbon', 'extrude']) {
  const own = Geo.prototype[name];
  Geo.prototype[name] = function (...a) {
    if (this.within) return own.apply(this, a);
    if (this.only !== 2) { this.within = true; try { own.apply(this, a); } finally { this.within = false; } }
    const T = this.twin;
    if (this.only !== 1) { T.parent = this.parent; T.bone = this.bone; T.smooth = this.smooth; T[name](...a); }
    T.marks.push([this.count, T.n]);
    return this;
  };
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
export function initGfx(canvas, quality = 'high', picture = 'smooth') {
  gfx.quality = quality; useGfx(gfx, { ramp: RAMP_W, dyes: DYE_N, fires: FIRES, reach: gfx.reach, wine: WINE, bane: BANE, fume: FUME, texels: { value: texels() }, layers: { value: dyeTiles() } }); setStyle(picture);
  // The canvas itself smooths nothing: both pictures are finished elsewhere and only laid on it (pixels.js).
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  gfx.renderer = renderer;

  const scene = new THREE.Scene();
  gfx.scene = scene;

  const camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 1, 700);
  camera.position.copy(ISO_DIR).multiplyScalar(REACH);
  camera.lookAt(0, 0, 0); _iso.copy(camera.quaternion);
  gfx.camera = camera;

  // Key light from up-screen-left so shadows fall toward the viewer's right.
  const sun = new THREE.DirectionalLight(0xffffff, 2.9);
  sun.position.set(-38, 62, -12);
  sun.target.position.set(0, 0, 0);
  sun.castShadow = !gfx.low;
  const sc = sun.shadow.camera;
  sc.left = -40; sc.right = 40; sc.top = 40; sc.bottom = -40; sc.near = 10; sc.far = 170;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  gfx.sun = sun;

  const hemi = new THREE.HemisphereLight(0xffffff, 0x222222, 1.15);
  scene.add(hemi);
  gfx.hemi = hemi;

  // weak counter light from the viewer's side to keep near faces readable
  const fill = new THREE.DirectionalLight(0xffffff, 0.55);
  fill.position.set(30, 18, 40);
  scene.add(fill);
  gfx.fill = fill;

  const lamp = new THREE.PointLight(0xffffff, 0, 17, 1.15);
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
  const cap = Pixels.on ? 3 : Pixels.low ? 1.5 : gfx.quality === 'low' ? 1.25 : gfx.quality === 'medium' ? 1.75 : 2;       // big square pixels cost next to nothing to put on a fine screen
  r.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap) * (Pixels.on || Pixels.low ? 1 : [1, 0.8, 0.66, 0.54][gfx.strain || 0]));       // strain: pace.js
  r.setSize(w, h, false);
  updateFrustum();
  if (Pixels.on) Pixels.resize(r.domElement.width, r.domElement.height, r.domElement.height / Math.max(CAM.viewH, CAM.minViewW * h / w));
}

// 'pixel' or 'big pixel': drawn small and shown in big square pixels (pixels.js). 'smooth': as fine as the screen allows.
// 'retro': another set of models and shaders altogether, in the manner of a console of 1996 (low.js, retro.js).
export function setPicture(mode) { setStyle(mode); setQuality(gfx.quality); }
function setStyle(mode) {
  Pixels.set(mode); setLow(Pixels.low);
  const e = document.documentElement, c = e.classList; c.toggle('smooth', !Pixels.on); c.toggle('retro', Pixels.low);
  if (Pixels.low && !e.style.getPropertyValue('--stone')) e.style.setProperty('--stone', `url(${tileUrl('stone', [22, 28, 40], [176, 188, 206])})`);      // what its interface is cut from (css/retro.css)
}

function updateFrustum() {
  const c = gfx.camera;
  const aspect = gfx.w / gfx.h;
  let viewH = Math.max(CAM.viewH, CAM.minViewW / aspect);
  const z = cam.zoom * cam.zoomUser * cam.zoomFx * (1 + cam.punch);
  viewH /= z;
  const viewW = viewH * aspect;
  cam.viewH = viewH; cam.viewW = viewW;
  c.left = -viewW / 2; c.right = viewW / 2; c.top = viewH / 2; c.bottom = -viewH / 2;
  if (Pixels.low) {
    const d = stood = gfx.reach.value = viewH * gfx.lens, near = Math.max(0.6, d * 0.12), far = d + 420, k = near / d;
    c.projectionMatrix.makePerspective(c.left * k, c.right * k, c.top * k, c.bottom * k, near, far); c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    gfx.flat.value.set(2 / viewW, 2 / viewH, 0, 0);
  } else { stood = gfx.reach.value = REACH; c.updateProjectionMatrix(); }
}
// Behind the gladiator, or on the way there: both places are a point looked at, a direction, a distance and a width, and what
// lies between them is between them in all four. Everything that asks how the camera stands is told.
const _iso = new THREE.Quaternion(), _at = new THREE.Vector3(), lerpE = (a, b, k) => Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * k);
function stand(x, y, z) {
  const c = gfx.camera, V = view, on = V.k > 0 && Pixels.low, e = on ? smooth(V.k) : 0;
  if (!on) { if (V.az === ISO_AZ && !V.moved) return false; V.moved = false; }
  const turn = Math.atan2(Math.sin(V.yaw - ISO_AZ), Math.cos(V.yaw - ISO_AZ)) * e, az = V.az = ISO_AZ + turn, el = ISO_EL + (V.pitch - ISO_EL) * e, ce = Math.cos(el), se = Math.sin(el);
  ahead.x = Math.cos(az); ahead.z = Math.sin(az);
  ISO_DIR.set(-ahead.x * ce, se, -ahead.z * ce); camR.set(-ahead.z, 0, ahead.x); camU.set(ahead.x * se, ce, ahead.z * se);
  if (!on) { c.quaternion.copy(_iso); return false; }
  V.moved = true;
  const aspect = gfx.w / gfx.h, d = stood = lerpE(gfx.reach.value, V.dist, e), tan = lerpE(1 / (2 * gfx.lens), Math.tan(V.fov / 2) / (1 + cam.punch), e), h = cam.viewH = 2 * d * tan, w = cam.viewW = h * aspect;
  const near = Math.max(0.28, d * 0.1, V.near * e), far = d + 420, k = near / d; c.left = -w / 2; c.right = w / 2; c.top = h / 2; c.bottom = -h / 2;
  c.projectionMatrix.makePerspective(c.left * k, c.right * k, c.top * k, c.bottom * k, near, far); c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
  gfx.reach.value = d + 15 * e;                                    // (the haze begins behind the fight, not at the gladiator's back)
  _at.set(x + (V.x - x) * e, y + (V.y - y) * e, z + (V.z - z) * e);
  c.position.copy(_at).addScaledVector(ISO_DIR, d); c.lookAt(_at);
  // what is painted far behind everything goes round with the camera: it lies on the horizon, a turn of the head apart
  const F = gfx.flat.value, sx = 1 / (tan * aspect * SKY), sy = 1 / (tan * SKY); F.set(F.x + (sx - F.x) * e, F.y + (sy - F.y) * e, -turn * SKY * sx * e, (Math.tan(el) / tan - HORIZON * sy) * e);
  c.updateMatrixWorld(); return true;
}
const SKY = 150, HORIZON = 27;          // metres of the painted sky to a radian; and how high on it the horizon is (space.js)
// How much more of the world than at the gladiator's own distance the camera sees at a depth of z (in its own space, so below nought).
export const spread = (z) => (gfx.low ? Math.max(0, -z / stood) : 1);
let stood = REACH;                      // how far the camera is from what it looks at

// A big moment: the picture leaps a little way in and falls back. k: how far, as a share of what is seen
export function punch(k) { if (!Pixels.on) cam.punch = Math.min(0.14, Math.max(cam.punch, k)); }
export function addShake(a) { cam.shake = Math.min(1.6, cam.shake + a); }

let _shakeT = 0;
export function updateCamera(dt, realDt, shakeScale = 1) {
  cam.shake = Math.max(0, cam.shake - realDt * 2.6);
  _shakeT += realDt * 38;
  const sh = cam.shake * cam.shake * 0.42 * shakeScale;
  const ox = Math.sin(_shakeT * 1.3) * sh + Math.sin(_shakeT * 2.9) * sh * 0.5;
  const oz = Math.cos(_shakeT * 1.7) * sh + Math.sin(_shakeT * 3.3) * sh * 0.5;
  const c = gfx.camera;
  cam.punch *= Math.exp(-realDt * 6.5);
  const go = Math.exp(-realDt * 13), far = Math.hypot(cam.kickX, cam.kickZ); if (far > 0.7) { cam.kickX *= 0.7 / far; cam.kickZ *= 0.7 / far; }
  cam.kickX *= go; cam.kickZ *= go;
  updateFrustum();
  const x = cam.tx + cam.panX + ox + cam.kickX, z = cam.tz + cam.panZ + oz + cam.kickZ, y = cam.ty, d = gfx.reach.value;
  if (stand(x, y, z)) { const near = smooth(view.k) * 0.86; c.position.x -= (ox + cam.kickX) * near; c.position.z -= (oz + cam.kickZ) * near; c.position.y += oz * 0.35 * near; c.updateMatrixWorld(); return; }          // (from so near, half a blow is felt as a whole one)
  c.position.set(x + ISO_DIR.x * d, y + ISO_DIR.y * d, z + ISO_DIR.z * d);
}

export function clampPan() {
  const d = Math.hypot(cam.panX, cam.panZ);
  if (d > CAM.panLimit) { cam.panX *= CAM.panLimit / d; cam.panZ *= CAM.panLimit / d; }
  cam.zoomUser = clamp(cam.zoomUser, CAM.zoomMin, CAM.zoomMax);
}

// a direction in the world as the camera sees it: right and up
export const seenX = (x, z) => x * camR.x + z * camR.z, seenY = (x, y, z) => x * camU.x + y * camU.y + z * camU.z;
// world position -> CSS pixel position
const _proj = new THREE.Vector3();
export function worldToScreen(x, y, z) {
  _proj.set(x, y, z);
  if (view.k > 0 && gfx.low) { const E = gfx.camera.matrixWorldInverse.elements; if (E[2] * x + E[6] * y + E[10] * z + E[14] > -0.25) return { x: -9 * gfx.w, y: gfx.h / 2, behind: true }; }      // at the back of whoever holds the camera
  _proj.project(gfx.camera);
  return { x: (_proj.x * 0.5 + 0.5) * gfx.w, y: (-_proj.y * 0.5 + 0.5) * gfx.h };
}

// Whether somebody who stands there is in the picture. Nobody shoots at the gladiator from beyond its edge.
export function inPicture(x, y, z) { const p = worldToScreen(x, y + 1, z); return p.x > 0 && p.x < gfx.w && p.y > 0 && p.y < gfx.h; }

export function render() {
  for (const fn of gfx.before) fn();
  const F = gfx.fire, c = gfx.camera;
  if (F.n.value) {
    c.updateMatrixWorld();
    for (let i = 0; i < F.n.value; i++) { const w = F.world[i]; _proj.set(w.x, w.y, w.z).applyMatrix4(c.matrixWorldInverse); F.at.value[i].set(_proj.x, _proj.y, _proj.z, w.w); }
  }
  if (Pixels.low) { Pixels.soften(gfx.renderer, gfx.scene, c, gfx.renderer.domElement.height / cam.viewH, placeTurn, gfx.strain || 0); return; }
  if (Pixels.on) {
    gfx.ink.value = clamp(cam.viewH / (Pixels.H / Pixels.k) * 1.15 - 0.022, 0, 0.05) / (gfx.big || 1);
    Pixels.draw(gfx.renderer, gfx.scene, c, cam.viewH, placeTurn);
    return;
  }
  const D = gfx.renderer.domElement, unit = D.height / cam.viewH, px = Math.max(0.85, D.height / 760 * Math.sqrt(clamp(unit / (D.height / 17.4), 0.5, 1.6)));      // a line is as wide as the screen is fine, and a little wider from close by
  c.updateMatrixWorld(); placeTurn(D.width, D.height, unit);
  gfx.ink.value = clamp(px * 0.55 / unit, 0.002, 0.03) / (gfx.big || 1);
  Pixels.ink(gfx.renderer, gfx.scene, c, unit, px, gfx.quality === 'low' ? 0 : 0.85);
}

// The scene once more, small, as somebody else sees it (jumbotron.js): a machine, for whom Wrath changes nothing. Everything stands where render() left it, and so do the shadows.
export function renderFeed(target, c) {
  const F = gfx.fire, r = gfx.renderer, S = gfx.scene, ink = gfx.ink.value, turnW = gfx.turn.value.w, own = r.shadowMap.autoUpdate, moved = S.matrixWorldAutoUpdate, steps = Pixels.steps.value.clone();
  const see = (k) => { for (let i = 0; i < F.n.value; i++) { const w = F.world[i]; _proj.set(w.x, w.y, w.z).applyMatrix4(k.matrixWorldInverse); F.at.value[i].set(_proj.x, _proj.y, _proj.z, w.w); } };
  const flat = gfx.flat.value.clone(), reach = gfx.reach.value; gfx.flat.value.set(0, 0, 0, 0); gfx.reach.value = REACH;
  see(c); gfx.ink.value = 0.03 / (gfx.big || 1); Pixels.steps.value.set(0, 0, 0, 0); gfx.turn.value.w = gfx.look === 'wrath' ? -1 : 0;
  r.shadowMap.autoUpdate = false; S.matrixWorldAutoUpdate = false;
  r.setRenderTarget(target); r.render(S, c); r.setRenderTarget(null);
  r.shadowMap.autoUpdate = own; S.matrixWorldAutoUpdate = moved; gfx.ink.value = ink; gfx.turn.value.w = turnW; Pixels.steps.value.copy(steps); see(gfx.camera); gfx.flat.value.copy(flat); gfx.reach.value = reach;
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
