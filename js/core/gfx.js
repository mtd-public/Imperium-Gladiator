// Rendering core: renderer, isometric camera rig, monochrome lighting, shared
// materials, and the Geo builder used to model every prop and creature from
// primitives with per-vertex grey values.

import * as THREE from '../../vendor/three.module.min.js';
import { CAM, PIGMENTS } from '../config.js';
import { clamp, damp } from './util.js';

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

const ISO_DIR = new THREE.Vector3(1, 1, 1).normalize();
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
    gfx.sun.color.copy(hsl(h, 0.96, 0.56)); gfx.sun.intensity = 3.3;
    gfx.hemi.color.copy(hsl(h, 0.92, 0.42)); gfx.hemi.groundColor.copy(hsl(h, 1, 0.07));
    gfx.fill.color.copy(hsl(h, 0.9, 0.45));
    gfx.scene.background = hsl(h, 0.9, 0.03);
  } else if (gfx.sun) {
    gfx.sun.intensity = 2.5;
    applyPigment(gfx.pigment);
  }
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

function initMaterials() {
  const gradientMap = makeGradientMap();
  MAT.gradient = gradientMap;
  MAT.toon = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap });
  MAT.toon.onBeforeCompile = glowPatch;
  // double sided variant for thin things (cloth, fins)
  MAT.toonDS = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap, side: THREE.DoubleSide });
  MAT.toonDS.onBeforeCompile = glowPatch;
  MAT.flash = new THREE.MeshBasicMaterial({ color: 0xffffff });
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

export class Geo {
  constructor() { this.P = []; this.N = []; this.C = []; this.parent = null; this.smoothN = false; }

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
  //      c: accent hex | [hexBottom, hexTop] (self-lit colour, replaces v), e: accent brightness (1) }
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
    for (let i = 0; i < pa.count; i++) {
      const ly = pa.getY(i);
      _v.set(pa.getX(i), ly, pa.getZ(i)).applyMatrix4(_mat);
      this.P.push(_v.x, _v.y, _v.z);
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
    return this;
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
      { p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], q: _q2, s: [1, len, 1], v: o.v, c: o.c, e: o.e });
  }
  // box beam (w x h cross-section) running from a to b
  beam(a, b, w, h, o = {}) {
    _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = _d.length() || 1e-4;
    _q2.setFromUnitVectors(_Y, _d.multiplyScalar(1 / len));
    return this.add(cached(`b${w},1,${h}`, () => new THREE.BoxGeometry(w, 1, h)),
      { p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], q: _q2, s: [1, len, 1], v: o.v, c: o.c, e: o.e });
  }
  // Skin a tube along a polyline (parallel-transport frames, so it never twists).
  // pts: [[x,y,z], ...]; radius: number | (t, i) => number.
  // o: { sides, v: grey | [start, end] | (t, i) => grey, band: (i) => grey (hard-edged, per segment),
  //      flat: [a, b] cross-section scale, up: [x,y,z] first normal hint, capA, capB }
  sweep(pts, radius, o = {}) {
    const n = pts.length, sides = o.sides ?? 6;
    if (n < 2) return this;
    const rf = typeof radius === 'function' ? radius : () => radius;
    const v = o.v ?? 0.5;
    const vf = typeof v === 'function' ? v : Array.isArray(v) ? (t) => v[0] + (v[1] - v[0]) * t : () => v;
    const fa = o.flat ? o.flat[0] : 1, fb = o.flat ? o.flat[1] : 1;
    const T = new THREE.Vector3(), B = new THREE.Vector3(), P = new THREE.Vector3(), N = new THREE.Vector3();
    const rings = [], cols = [], ctr = [];
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      if (i === 0) { const up = o.up || (Math.abs(T.y) > 0.9 ? [1, 0, 0] : [0, 1, 0]); N.set(up[0], up[1], up[2]); }
      N.addScaledVector(T, -N.dot(T));
      if (N.lengthSq() < 1e-8) N.set(T.y, T.z, T.x).addScaledVector(T, -(T.x * T.y + T.y * T.z + T.z * T.x));
      N.normalize();
      B.crossVectors(T, N);
      const t = i / (n - 1), r = rf(t, i), ring = [];
      for (let j = 0; j < sides; j++) {
        const ang = (j / sides) * Math.PI * 2, c = Math.cos(ang) * r * fa, sn = Math.sin(ang) * r * fb;
        P.set(pts[i][0] + N.x * c + B.x * sn, pts[i][1] + N.y * c + B.y * sn, pts[i][2] + N.z * c + B.z * sn);
        if (this.parent) P.applyMatrix4(this.parent);
        ring.push(P.x, P.y, P.z);
      }
      P.set(pts[i][0], pts[i][1], pts[i][2]); if (this.parent) P.applyMatrix4(this.parent);
      ctr.push([P.x, P.y, P.z]);
      rings.push(ring); cols.push(lin(vf(t, i)));
    }
    const put = (ring, j, c) => { this.P.push(ring[j * 3], ring[j * 3 + 1], ring[j * 3 + 2]); this.N.push(0, 1, 0); this.C.push(c, c, c); };
    const putC = (q, c) => { this.P.push(q[0], q[1], q[2]); this.N.push(0, 1, 0); this.C.push(c, c, c); };
    for (let i = 0; i < n - 1; i++) {
      const A = rings[i], Bn = rings[i + 1];
      let ca = cols[i], cb = cols[i + 1];
      if (o.band) ca = cb = lin(o.band(i));
      for (let j = 0; j < sides; j++) {
        const k = (j + 1) % sides;
        put(A, j, ca); put(A, k, ca); put(Bn, k, cb);
        put(A, j, ca); put(Bn, k, cb); put(Bn, j, cb);
      }
    }
    if (o.capA) for (let j = 0; j < sides; j++) { const k = (j + 1) % sides, c = o.band ? lin(o.band(0)) : cols[0]; putC(ctr[0], c); put(rings[0], k, c); put(rings[0], j, c); }
    if (o.capB) for (let j = 0; j < sides; j++) { const k = (j + 1) % sides, c = o.band ? lin(o.band(n - 2)) : cols[n - 1]; putC(ctr[n - 1], c); put(rings[n - 1], j, c); put(rings[n - 1], k, c); }
    return this;
  }
  // extruded 2D shape (in XY, depth along +Z)
  extrude(shape, depth, o, key) {
    const make = () => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 6 });
    return this.add(key ? cached('x' + key, make) : make(), o);
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    if (this.smoothN) g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    else g.computeVertexNormals(); // non-indexed => faceted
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
export function initGfx(canvas, quality = 'high') {
  gfx.quality = quality;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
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

  initMaterials();
  setQuality(quality);
  resize();
  return gfx;
}

export function setQuality(q) {
  gfx.quality = q;
  const size = q === 'low' ? 1024 : q === 'medium' ? 2048 : 4096;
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
  const cap = gfx.quality === 'low' ? 1.25 : gfx.quality === 'medium' ? 1.75 : 2;
  r.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
  r.setSize(w, h, false);
  updateFrustum();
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

export function render() { gfx.renderer.render(gfx.scene, gfx.camera); }

// Dispose a subtree's geometries (materials are shared and long-lived).
export function disposeTree(obj) {
  obj.traverse((o) => { if (o.geometry && !o.userData.sharedGeo) o.geometry.dispose(); });
  if (obj.parent) obj.parent.remove(obj);
}

export { damp };
