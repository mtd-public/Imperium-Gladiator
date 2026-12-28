// Strokes: the paint a weapon leaves in the air. Not a picture of an arc laid over the blow but the way the thing in the
// hand really went: where the hand was and where it pointed is noted every frame, and a band is drawn through all of it.
// It is broad and hot right behind the edge, goes over to the weapon's own colour, and breaks into the hairs of a brush
// as it dries; ink runs round it like round everything else here.

import { THREE, gfx, everywhere } from './gfx.js';
import { HEAD, U, PAL, meltable } from './sprites.js';

const MAXS = 16, ROWS = 72, STEP = 0.13;      // strokes at once, cross-sections in each, and the widest angle between two of them
const S = [], v0 = new THREE.Vector3(), d0 = new THREE.Vector3(), q0 = new THREE.Quaternion(), sc = new THREE.Vector3(), ax = new THREE.Vector3();
let geo = null, mesh = null, pos, dat, sty;

const VERT = /* glsl */`
attribute vec4 aDat, aSty; varying vec4 vDat; flat varying vec4 vSty;
void main() { vDat = aDat; vSty = aSty; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
// vDat: metres along the stroke, across it (0 at the hand, 1 at the tip), age 0..1, metres from where it began
// vSty: palette, how ragged, width in metres, seed + a double line (sign)
const FRAG = /* glsl */`${HEAD}
varying vec4 vDat; flat varying vec4 vSty;
#ifdef RETRO
// a ribbon of light: bright along its outer edge, clear toward the hand, gone at its end
void main() {
  float k = vDat.z, v = vDat.y, W = vSty.z, born = smoothstep(0.0, 1.1, vDat.w), wide = max(0.04, born * pow(1.0 - k, 0.8)), t = clamp((v - 1.0 + wide) / wide, 0.0, 1.0);
  float grain = texture2D(uNoise, vec2(vDat.x * 0.05 + vSty.w, v * 1.1)).g, a = pow(t, 1.3) * (1.0 - smoothstep(0.9, 1.0, v)) * pow(1.0 - k, 0.9) * (0.72 + 0.4 * grain);
  if (vSty.w <= 0.0) a = max(a, (1.0 - smoothstep(0.0, 0.05, abs(v - (1.0 - wide * 0.8)))) * (1.0 - k) * 0.8);
  if (a < 0.012) discard;
  float edge = (1.0 - smoothstep(0.0, 0.07, abs(v - 0.9))) * (1.0 - k) * born; a = min(1.0, a * 1.25 + edge * 0.7);
  gl_FragColor = vec4(bands(int(vSty.x + 0.5), t * 0.86 - k * 0.6 + 0.08 + edge * 0.4, 0.26, 0.56, 0.9), 1.0);
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * 0.42);
}
#else
void main() {
  float along = vDat.x, v = vDat.y, k = vDat.z, rag = vSty.y, W = vSty.z, seed = abs(vSty.w), twin = step(vSty.w, 0.0);
  int pl = int(vSty.x + 0.5);
  float n = texture2D(uNoise, vec2(along * 0.11 + seed, v * 0.5 + seed)).r - 0.45, hairs = texture2D(uNoise, vec2(along * 0.045 + seed * 3.0, v * 1.9)).g, big = texture2D(uNoise, vec2(along * 0.3 - seed, v * 0.9)).b - 0.45;
  float born = smoothstep(0.0, 1.1, vDat.w);                                                // it starts as a point
  float wide = born * pow(1.0 - k, 1.25) * (1.0 - 0.3 * rag * k);
  float top = 1.0 - rag * (0.05 + 0.13 * abs(big)) * smoothstep(0.02, 0.2, k), low = 1.0 - wide + n * 0.24 * smoothstep(0.03, 0.35, k);
  float f = min(top - v, v - low) * W;                                                      // metres inside
  float t = clamp((v - low) / max(top - low, 0.02), 0.0, 1.0);
  float dry = smoothstep(0.28, 0.95, k) * (1.25 - t * 0.7);
  f = min(f, (hairs + big * rag * 0.8 - dry * 0.95 + 0.06) * 0.3);
  if (twin > 0.5) { float g = 0.03 * born * (1.0 - k) - abs(v - (1.0 - wide * 1.0 - 0.13)) * W; f = max(f, g); if (g >= f - 1e-4) t = 0.9; }
  float ink = 0.032 * smoothstep(0.03, 0.16, wide * W);                                     // what is no more than a hair has no outline
  float a = ramp(-ink, f);
  if (a < 0.3 || (f < 0.0 && ink < 0.004)) discard;
  float heat = t * 1.05 - k * 0.75 + 0.28 + n * 0.3;
  vec3 col = bands(pl, heat, 0.26, 0.56, 0.84);
  gl_FragColor = vec4(mix(uInk, col, ramp(0.0, f)), a * uOwn);
  #include <colorspace_fragment>
}
#endif`;

export function initStrokes() {
  const n = MAXS * ROWS * 2, ix = [];
  geo = new THREE.BufferGeometry();
  pos = new Float32Array(n * 3); dat = new Float32Array(n * 4); sty = new Float32Array(n * 4);
  for (const [name, a, w] of [['position', pos, 3], ['aDat', dat, 4], ['aSty', sty, 4]]) { const b = new THREE.BufferAttribute(a, w); b.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, b); }
  for (let s = 0; s < MAXS; s++) for (let i = 0; i < ROWS - 1; i++) { const a = (s * ROWS + i) * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  geo.setIndex(ix); geo.setDrawRange(0, 0);
  mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, alphaToCoverage: true }));          // it hides what is behind it like a solid thing, or the outlines of legs would show through
  meltable(mesh.material);
  mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.visible = false;
  gfx.scene.add(everywhere(mesh));
}

// Note where the thing is now, and fill in the way it came since the last time, turning evenly.
function sample(s) {
  if (s.path) s.path(Math.min(1, s.t / s.dur));
  else { s.obj.updateWorldMatrix(true, false); s.obj.matrixWorld.decompose(v0, q0, sc); d0.set(0, 0, 1).applyQuaternion(q0); }
  const L = s.rows, last = L[L.length - 1];
  if (last) {
    const dot = Math.max(-1, Math.min(1, last.dx * d0.x + last.dy * d0.y + last.dz * d0.z)), turn = Math.acos(dot), far = Math.hypot(v0.x - last.x, v0.y - last.y, v0.z - last.z);
    if (far > 6) { L.length = 0; s.run = 0; } else {
      const n = Math.min(26, Math.ceil(Math.max(turn / STEP, far / 0.35)));
      if (!n || (turn < 0.004 && far < 0.01)) return;
      ax.set(last.dy * d0.z - last.dz * d0.y, last.dz * d0.x - last.dx * d0.z, last.dx * d0.y - last.dy * d0.x);
      if (ax.lengthSq() < 1e-8) ax.set(0, 1, 0);
      ax.normalize();
      const f = { ...last };
      for (let i = 1; i <= n; i++) {
        const u = i / n, d = d0.set(f.dx, f.dy, f.dz).applyAxisAngle(ax, turn * u);
        row(s, f.x + (v0.x - f.x) * u, f.y + (v0.y - f.y) * u, f.z + (v0.z - f.z) * u, d, s.t - s.gap * (1 - u));
      }
      s.gap = 0;
      return;
    }
  }
  row(s, v0.x, v0.y, v0.z, d0, s.t); s.gap = 0;
}
function row(s, x, y, z, d, t) {
  const L = s.rows, p = L[L.length - 1], r = { x, y, z, dx: d.x, dy: d.y, dz: d.z, t, run: 0 };
  if (p) r.run = p.run + Math.hypot(x + d.x * s.to - p.x - p.dx * s.to, y + d.y * s.to - p.y - p.dy * s.to, z + d.z * s.to - p.z - p.dz * s.to);
  L.push(r);
  if (L.length > ROWS) L.shift();
}

export const Strokes = {
  // Follow `obj` (its +Z is the way it points). o: { from, to (metres from the hand: the band), pal, rag (0 clean .. 1 torn),
  // twin (a second fine line inside), life (seconds until a place on it has dried) }. Call end() on what it returns.
  start(obj, o = {}) {
    if (S.length >= MAXS) S.shift();
    const s = { obj, from: o.from ?? 0.2, to: o.to ?? 1.4, pal: PAL[o.pal ?? 'steel'] ?? 0, rag: o.rag ?? 0, life: o.life ?? 0.2, seed: (0.02 + Math.random()) * (o.twin ? -1 : 1), rows: [], t: 0, gap: 0, live: true, end() { this.live = false; } };
    S.push(s); sample(s);
    return s;
  },
  // The same paint without a weapon to follow: claws, tails, a blow struck by nobody. A turn of `arc` around (x, y, z), its
  // middle at `ang`; dir: which way it runs. o also: { upright (from overhead to the ground ahead), tilt, dur }
  sweep(x, y, z, ang, reach, arc, dir, o = {}) {
    const tilt = o.tilt ?? 0;
    const path = (u) => {
      const a = (u - 0.5) * arc;
      v0.set(x, y, z);
      if (o.upright) { const b = 0.35 - a; d0.set(Math.cos(ang) * Math.cos(b), Math.sin(b), Math.sin(ang) * Math.cos(b)); }
      else d0.set(Math.cos(ang + a * dir), tilt * (u - 0.5), Math.sin(ang + a * dir)).normalize();
    };
    if (S.length >= MAXS) S.shift();
    const s = { path, dur: o.dur ?? 0.07, from: reach * (o.inner ?? 0.5), to: reach, pal: PAL[o.pal ?? 'steel'] ?? 0, rag: o.rag ?? 0.2, life: o.life ?? 0.2, seed: (0.02 + Math.random()) * (o.twin ? -1 : 1), rows: [], t: 0, gap: 0, live: true, end() { this.live = false; } };
    S.push(s); sample(s);
    return s;
  },
  update(dt) {
    let n = 0;
    for (const s of S) {
      s.t += dt; s.gap += dt;
      if (s.live && dt > 0) { if (s.path) { sample(s); if (s.t >= s.dur) s.live = false; } else if (s.obj.parent) sample(s); else s.live = false; }
      while (s.rows.length > 1 && s.t - s.rows[1].t > s.life) s.rows.shift();
      if (!s.live && (s.rows.length < 2 || s.t - s.rows[s.rows.length - 1].t > s.life)) continue;
      S[n++] = s;
    }
    S.length = n;
    let last = 0;
    for (let i = 0; i < MAXS; i++) {
      const s = S[i], L = s && s.rows, m = L ? L.length : 0;
      if (m > 1) last = i + 1;
      for (let j = 0; j < ROWS; j++) {
        const r = m > 1 ? L[Math.min(j, m - 1)] : null, q = (i * ROWS + j) * 2;
        for (let e = 0; e < 2; e++) {
          const p = (q + e) * 3, d = (q + e) * 4;
          if (!r) { pos[p] = pos[p + 1] = pos[p + 2] = 0; continue; }
          const w = e ? s.to : s.from;
          pos[p] = r.x + r.dx * w; pos[p + 1] = r.y + r.dy * w; pos[p + 2] = r.z + r.dz * w;
          dat[d] = r.run; dat[d + 1] = e; dat[d + 2] = Math.min(1, (s.t - r.t) / s.life); dat[d + 3] = r.run - s.rows[0].run + 0.001;
          sty[d] = s.pal; sty[d + 1] = s.rag; sty[d + 2] = s.to - s.from; sty[d + 3] = s.seed;
        }
      }
    }
    mesh.visible = last > 0;
    geo.setDrawRange(0, last * (ROWS - 1) * 6);
    if (last) for (const a of Object.values(geo.attributes)) { a.clearUpdateRanges(); a.addUpdateRange(0, last * ROWS * 2 * a.itemSize); a.needsUpdate = true; }
  },
  clear() { S.length = 0; if (mesh) mesh.visible = false; },
  layer(k) { mesh.layers.enable(k); },
};
