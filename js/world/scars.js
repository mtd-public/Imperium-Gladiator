// What the fight leaves in the ground. A map as large as the pit lies under the floor, and everything that happens there is
// pressed into it: feet, paws, the furrow of a roll, the arc of a blade, cracks, soot, blood. The floor reads it as a relief
// and lights it like everything else (scarred() below), so a groove has a dark side and a bright lip.
//
// The four channels only ever grow (the darker of two marks wins). r: how deep the ground is dug. g: soot. b: blood.
// a: cracks. The wind fills what was dug again, slowly; the rest stays until the next round.

import { THREE, gfx, lowMarks } from '../core/gfx.js';
import { ARENA_R as R } from '../config.js';
import { Terrain } from './terrain.js';

export const PRINT = 0, PAW = 1, GROOVE = 2, SWEEP = 3, TROUGH = 4, CRATER = 5, CRACKS = 6, SOOT = 7, GORE = 8, CLAWS = 9, PIT = 10;
const MAX = 96;
const VERT = /* glsl */`
attribute vec4 iA, iB; varying vec2 vP; varying vec4 vK;
void main() {
  vP = position.xy; vK = vec4(iA.w, iB.z, iB.w, iB.x / iB.y);
  vec2 q = position.xy * iB.xy, w = iA.xy + vec2(q.x * cos(iA.z) - q.y * sin(iA.z), q.x * sin(iA.z) + q.y * cos(iA.z));
  gl_Position = vec4(w.x, -w.y, 0.0, 1.0);
}`;
// p runs from -1 to 1 along and across the mark; K: which mark, how strong, its seed (for SWEEP: half its angle), length / width
const FRAG = /* glsl */`
uniform sampler2D uNoise; varying vec2 vP; varying vec4 vK;
float n1(float x) { return texture2D(uNoise, vec2(x * 0.071 + vK.z * 0.37, vK.z * 0.61)).r - 0.5; }
float n2(vec2 p) { return texture2D(uNoise, p * 0.23 + vK.z * vec2(0.37, 0.61)).r - 0.5; }
float hump(float d, float w) { return clamp(1.0 - d / w, 0.0, 1.0); }
float seg(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, l = b - a; return length(q - l * clamp(dot(q, l) / dot(l, l), 0.0, 1.0)); }
void main() {
  vec2 p = vP; float k = vK.x, s = vK.y; vec4 o = vec4(0.0);
  if (k < 0.5) o.r = max(hump(length((p - vec2(0.32, 0.0)) * vec2(1.5, 1.05)), 1.0), hump(length((p + vec2(0.62, 0.0)) * vec2(2.5, 1.35)), 1.0));
  else if (k < 1.5) {                                                                      // a pad, four toes and the points of the claws
    o.r = hump(length((p + vec2(0.35, 0.0)) * vec2(1.7, 1.45)), 1.0);
    for (int i = 0; i < 4; i++) { float y = -0.66 + 0.44 * float(i), x = 0.36 - y * y * 0.35; o.r = max(o.r, hump(length((p - vec2(x, y)) * vec2(3.0, 4.2)), 1.0)); o.r = max(o.r, 0.8 * hump(length((p - vec2(x + 0.42, y * 1.1)) * vec2(4.0, 13.0)), 1.0)); }
  }
  else if (k < 2.5) { float t = 1.0 - p.x * p.x; o.r = hump(abs(p.y + n1(p.x * 4.0) * 0.35), 0.75 * t + 0.02) * smoothstep(0.0, 0.35, t); }
  else if (k < 3.5) {                                                                      // the arc of a blade that cut the ground, deepest in the middle
    float r = length(p), a = abs(atan(p.y, p.x)) / vK.z, t = clamp(1.0 - a * a, 0.0, 1.0);
    o.r = hump(abs(r - 0.87 - n1(a * 7.0) * 0.03), 0.1 * t + 0.004) * smoothstep(0.0, 0.25, t);
    o.r = max(o.r, 0.55 * hump(abs(r - 0.72 - n1(a * 5.0 + 3.0) * 0.05), 0.05 * t) * smoothstep(0.3, 0.7, t));
  }
  else if (k < 4.5) { float t = 1.0 - p.x * p.x, e = 0.86 + n1(p.x * 9.0) * 0.5; o.r = 0.8 * hump(abs(p.y), e) * smoothstep(0.0, 0.3, t) + n2(p * vec2(vK.w, 1.0) * 1.7) * 0.25 * t * hump(abs(p.y), 0.8); }
  else if (k < 5.5) {                                                                      // a bowl with rays where the ground was thrown out
    float r = length(p), a = atan(p.y, p.x), ray = 0.5 + 0.5 * cos(a * 11.0 + n1(a * 3.0) * 9.0);
    o.r = max(hump(r, 0.62 + n1(a * 2.2) * 0.3), 0.75 * hump(r, 1.0) * smoothstep(0.55, 0.95, ray));
  }
  else if (k < 6.5) {                                                                      // cracks: jagged rays that fork, and shards between them
    float r = length(p), best = 9.0;
    for (int i = 0; i < 8; i++) {
      float a = (float(i) + 0.75 * n1(float(i) * 7.3)) * 0.7854 + vK.z * 6.28, len = 0.55 + 0.9 * abs(n1(float(i) * 3.1 + 5.0)) + 0.1; vec2 at = vec2(0.0);
      for (int j = 0; j < 4; j++) {
        float f = float(j + 1) / 4.0; a += n1(float(i * 5 + j) * 1.9) * 1.7; vec2 to = at + vec2(cos(a), sin(a)) * len * 0.27;
        best = min(best, seg(p, at, to) / (1.1 - f * 0.85));
        if (j == 1) { float b = a + (n1(float(i)) > 0.0 ? 0.8 : -0.8); best = min(best, seg(p, to, to + vec2(cos(b), sin(b)) * len * 0.26) / 0.45); }
        at = to;
      }
    }
    o.a = hump(best, 0.052) * step(r, 1.0); o.r = 0.7 * hump(r, 0.3);
  }
  else if (k < 7.5) { float r = length(p), a = atan(p.y, p.x); o.g = clamp((1.0 - r - 0.7 * n2(p * 2.1) - 0.35 * abs(n1(a * 5.0))) * 1.7, 0.0, 1.0); }
  else if (k < 8.5) {                                                                      // blood, flung to +x
    float r = length(p - vec2(-0.35, 0.0)), a = atan(p.y, p.x + 0.35), e = 0.3 + n1(a * 2.6) * 0.34 + 0.18 * pow(0.5 + 0.5 * cos(a), 3.0);
    o.b = hump(r, e) * 2.0;
    for (int i = 0; i < 7; i++) { float f = float(i), y = n1(f * 5.7) * 1.3 * (0.4 + f * 0.1), x = -0.05 + f * 0.15; o.b = max(o.b, 1.6 * hump(length((p - vec2(x, y)) * vec2(1.0, 1.9)), 0.13 - f * 0.012)); }
  }
  else if (k < 9.5) for (int i = 0; i < 3; i++) { float y = (float(i) - 1.0) * 0.52, t = 1.0 - p.x * p.x; o.r = max(o.r, hump(abs(p.y - y - (1.0 - p.x * p.x) * 0.16), 0.2 * t + 0.01) * smoothstep(0.0, 0.3, t)); }
  else o.r = hump(length(p), 1.0);
  gl_FragColor = clamp(o * s, 0.0, 1.0);
}`;

const eye = new THREE.Camera(), rgb = new THREE.Color(), queue = [], MARKS = [];
const wrap = (x) => x - 2 * R * Math.floor((x + R) / (2 * R));
let seen = null, rt = null, mesh = null, scene = null, wind = null, windScene = null, blow = 0, A = null, B = null, dirty = true;
export const scarMap = { value: null }, scarOn = { value: new THREE.Vector4(1, 1, 1 / R, 0) };      // x: sand (1) or stone (0). y: how much of it is shown

export const Scars = {
  init() {
    const size = gfx.quality === 'low' ? 1024 : 2048;
    rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });      // in the Gyre it is laid over and over
    scarMap.value = rt.texture;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    A = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); B = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
    g.setAttribute('iA', A); g.setAttribute('iB', B); g.instanceCount = 0;
    const flat = { depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending };
    mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...flat, vertexShader: VERT, fragmentShader: FRAG, uniforms: { uNoise: gfx.noise }, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }));
    mesh.frustumCulled = false; scene = new THREE.Scene(); scene.add(mesh);
    const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    wind = new THREE.Mesh(s, new THREE.ShaderMaterial({ ...flat, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform vec4 uTake; void main() { gl_FragColor = uTake; }', uniforms: { uTake: { value: new THREE.Vector4() } }, blendEquation: THREE.ReverseSubtractEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }));
    wind.frustumCulled = false; windScene = new THREE.Scene(); windScene.add(wind);
  },
  // kind, where, along which way, half its length, half its width, 0..1 how strong
  add(kind, x, z, ang, len, wid, k = 1, seed = Math.random()) {
    if (Terrain.deep) {                       // the same sheet, laid over and over: a mark across its edge is drawn on both sides
      if (queue.length >= 400) return; const u = wrap(x) / R, v = wrap(z) / R, l = len / R, w = wid / R, m = l + w + 0.02;
      for (const du of u > 1 - m ? [0, -2] : u < m - 1 ? [0, 2] : [0]) for (const dv of v > 1 - m ? [0, -2] : v < m - 1 ? [0, 2] : [0]) queue.push([u + du, v + dv, ang, kind, l, w, k, seed]);
      return;
    }
    if (queue.length >= 400 || Math.hypot(x, z) > R + 2 || (Terrain.mode !== 'solid' && !Terrain.blocks.length)) return;
    const b = Terrain.blocks.length ? Terrain.blockAt && Terrain.blockAt(x, z) : null;
    if (b && (b.plain || b.moveA || b.spin)) return;                // its top is cut from another part of the floor
    queue.push([x / R, z / R, ang, kind, len / R, wid / R, k, seed]);
  },
  clear() { queue.length = 0; dirty = true; seen = null; },
  // Down in the Gyre the sheet travels with the gladiator: what has been left behind is wiped before it can show up again ahead.
  follow(x, z) {
    const a = Math.round(x / 2) * 2, b = Math.round(z / 2) * 2; if (!seen) { seen = [a, b]; return; }
    const [p, q] = seen, r = gfx.renderer; if (a === p && b === q) return;
    seen = [a, b]; if (Math.abs(a - p) >= 2 * R || Math.abs(b - q) >= 2 * R) { dirty = true; return; }
    const was = r.getRenderTarget(), al = r.getClearAlpha(), n = rt.width, auto = r.autoClear; r.getClearColor(rgb); r.setClearColor(0x000000, 0); r.setRenderTarget(rt); rt.scissorTest = true;
    const wipe = (o, now, x) => { const from = now > o ? o + R : now - R, len = Math.abs(now - o); for (let i = 0; i < len; i += 2) { const c = (wrap(from + i + 1) - 1 + R) / (2 * R) * n, s = n / R; x ? rt.scissor.set(c, 0, s, n) : rt.scissor.set(0, n - c - s, n, s); r.setRenderTarget(rt); r.clear(true, false, false); } };
    if (a !== p) wipe(p, a, true); if (b !== q) wipe(q, b, false);
    rt.scissorTest = false; r.setRenderTarget(was); r.setClearColor(rgb, al); r.autoClear = auto;
  },
  setSand(on) { scarOn.value.x = on ? 1 : 0; },
  update(dt) {
    blow += dt;
    if (!dirty && !queue.length && blow < 0.4) return;
    const r = gfx.renderer, was = r.getRenderTarget(), auto = r.autoClear, a = r.getClearAlpha(); r.getClearColor(rgb);
    r.autoClear = false; r.setRenderTarget(rt);
    if (dirty) { r.setClearColor(0x000000, 0); r.clear(true, false, false); r.setClearColor(rgb, a); dirty = false; }
    if (blow >= 0.4) { blow = 0; wind.material.uniforms.uTake.value.set((scarOn.value.x > 0.5 ? 2 : 3) / 255, 0, 0, 0); r.render(windScene, eye); }
    while (queue.length) {
      const n = Math.min(MAX, queue.length);
      for (let i = 0; i < n; i++) { const q = queue[i]; A.array.set([q[0], q[1], q[2], q[3]], i * 4); B.array.set([q[4], q[5], q[6], q[7]], i * 4); }
      queue.splice(0, n); A.needsUpdate = B.needsUpdate = true; mesh.geometry.instanceCount = n;
      r.render(scene, eye);
    }
    r.setRenderTarget(was); r.autoClear = auto;
  },
};

// The floor's own shader: the relief, soot, blood and cracks, and a grain of brush strokes over all of it that keeps it crisp from close by.
export function scarred(shader) {
  if (gfx.low) return lowMarks(shader, scarMap, scarOn);
  shader.uniforms.uScar = scarMap; shader.uniforms.uScarOn = scarOn; shader.uniforms.uGrain = gfx.brush;
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uScar, uGrain; uniform vec4 uScarOn;')
    .replace('#include <map_fragment>', `#include <map_fragment>
  {
    float e = 0.045 * uScarOn.z * 0.5, y0 = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)); vec2 L = vec2(-0.95, 0.3) * e;
    vec3 strokes = texture2D(uGrain, vMapUv * 5.7).rgb; float br = strokes.r - 0.5, fine = texture2D(uGrain, vMapUv.yx * 17.0).g - 0.5;
    diffuseColor.rgb *= 1.0 + br * mix(0.5, 0.26, uScarOn.x) + fine * mix(0.24, 0.2, uScarOn.x);
    vec4 sc = texture2D(uScar, vMapUv); float to = texture2D(uScar, vMapUv + L).r, off = texture2D(uScar, vMapUv - L).r, lit = to - off, w = max(fwidth(sc.r), 0.01);
    float dig = smoothstep(0.34 - w, 0.34 + w, sc.r), deep = smoothstep(0.66 - w, 0.66 + w, sc.r), on = uScarOn.y;
    float shade = smoothstep(0.09, 0.15, -lit), glow = smoothstep(0.09, 0.15, lit), soft = uScarOn.x;
    diffuseColor.rgb *= 1.0 - on * (soft * (0.2 * dig + 0.16 * deep + 0.4 * shade) - (1.0 - soft) * (0.18 * dig - 0.34 * shade));
    diffuseColor.rgb += on * glow * mix(0.1, 0.24, soft) * (0.3 + y0) * vec3(1.0, 0.93, 0.8);
    float cr = sc.a, cw = max(fwidth(cr), 0.02), line = smoothstep(0.3 - cw, 0.3 + cw, cr), lip = smoothstep(0.25, 0.45, texture2D(uScar, vMapUv + L * 0.8).a) * (1.0 - line);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.13, line * mix(1.0, 0.55, soft)); diffuseColor.rgb += lip * mix(0.2, 0.08, soft) * (0.3 + y0);
    float so = clamp(sc.g + br * 0.3 * step(0.02, sc.g), 0.0, 1.0); diffuseColor.rgb *= 1.0 - 0.5 * smoothstep(0.2, 0.28, so) - 0.3 * smoothstep(0.52, 0.6, so);
    float bl = sc.b, bw = max(fwidth(bl), 0.02), wet = smoothstep(0.3 - bw, 0.3 + bw, bl), pool = smoothstep(0.75 - bw, 0.75 + bw, bl);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.012, 0.022) * (1.25 - 0.45 * pool) + diffuseColor.rgb * 0.08, wet * 0.9);
    float shine = smoothstep(0.3, 0.6, texture2D(uScar, vMapUv + L * 0.6).b - texture2D(uScar, vMapUv - L * 0.6).b) * wet; diffuseColor.rgb += shine * vec3(0.24, 0.05, 0.05);
  }`);
}
