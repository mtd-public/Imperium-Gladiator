// Two great screens on the far wall, and the drones that film for them.
//
// The picture is real. Two drones film: while one is on the air the other flies to where the next shot will be, and once it is
// there the picture cuts to it. The scene is drawn a second time through the glass of the one on the air, small, a dozen times
// a second, and only while a screen can be seen. A third drone never films; it circles over the stands.

import { THREE, Geo, MAT, gfx, renderFeed } from '../core/gfx.js';
import { likeScreen } from '../core/pixels.js';
import { G } from '../state.js';
import { ARENA_R as R, FAR_ANG } from '../config.js';
import { damp, angDamp, clamp, roman, TAU } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Crowd } from './crowd.js';
import { instance } from '../actors/rig.js';
import { droneModel, flap } from '../actors/drone.js';

const W = 7.7, H = 4.33, Y = 5.2, AT = 42.8 * Math.PI / 180;       // how big they are, how high, and how far to either side of the Eye
const NEAR = FAR_ANG + Math.PI;                                    // towards the viewer: from there the drones have the stands behind the fight
// where a drone hangs: from the gladiator, as an angle off the near side, a distance and a height; f: how narrow its glass is
const SHOTS = [
  { a: 0.72, d: 11.5, h: 3.6, f: 24 }, { a: -0.76, d: 11.5, h: 3.9, f: 24 }, { a: 1.35, d: 9.5, h: 3.0, f: 27 }, { a: -1.3, d: 9.5, h: 3.2, f: 27 }, { a: 2.7, d: 7, h: 8.4, f: 36 }, { a: 0.45, d: 14, h: 6.4, f: 30 }, { a: -0.5, d: 15, h: 5.2, f: 17 },
];

const PICTURE = {
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  // Rows of lamps, with a little of the picture torn sideways and snow over it whenever it cuts. Its alpha says that it shines by itself (pixels.js).
  fragmentShader: /* glsl */`
    uniform sampler2D tPic, tText; uniform float uT, uCut, uOn, uColour; varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
    void main() {
      vec2 u = vUv; float row = floor(u.y * 90.0), tear = uCut * (hash(vec2(floor(u.y * 11.0), floor(uT * 24.0))) - 0.5);
      u.x += tear * 0.35; u = clamp(u, 0.002, 0.998);
      float split = 0.0016 + uCut * 0.02;
      vec3 c = vec3(texture2D(tPic, u + vec2(split, 0.0)).r, texture2D(tPic, u).g, texture2D(tPic, u - vec2(split, 0.0)).b);
      float y = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(y), c, uColour * 0.92); c = mix(c, c * c * (3.0 - 2.0 * c), 0.5) * 1.04 + mix(vec3(0.02), vec3(0.0, 0.035, 0.05), uColour);
      float snow = hash(vec2(floor(u.x * 160.0), row) + floor(uT * 30.0));
      c = mix(c, vec3(snow), uCut * 0.55);
      vec4 t = texture2D(tText, vUv); vec3 tc = mix(vec3(dot(t.rgb, vec3(0.2126, 0.7152, 0.0722))), t.rgb, uColour); c = mix(c, t.a > 0.001 ? tc / t.a : tc, t.a);
      float fine = clamp(1.4 - fwidth(vUv.y) * 90.0 * 1.6, 0.0, 1.0);          // the lamps themselves, only where they can be told apart
      c *= 1.0 - fine * 0.2 * step(0.62, fract(vUv.y * 90.0));
      c *= 1.0 - 0.1 * step(0.985, fract(vUv.y - uT * 0.09));
      vec2 e = abs(vUv - 0.5) * 2.0; c *= 1.0 - 0.3 * pow(max(e.x, e.y), 6.0);
      gl_FragColor = vec4(c * uOn, 0.875);
    }`,
};

let A = null;
function target(w, h) { return likeScreen(new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, samples: 0 })); }

function frame() {
  const g = new Geo({ dye: 'iron', gloss: 0.5 }), w = W / 2, h = H / 2;
  g.box(W + 0.9, H + 0.9, 0.42, { p: [0, 0, -0.26], v: [0.08, 0.2] });
  for (const s of [-1, 1]) {
    g.box(W + 1.2, 0.34, 0.62, { p: [0, s * (h + 0.3), -0.14], v: [0.16, 0.34] }); g.box(0.34, H + 0.9, 0.62, { p: [s * (w + 0.32), 0, -0.14], v: [0.16, 0.34] });
    g.box(W + 0.16, 0.07, 0.08, { p: [0, s * (h + 0.07), 0.14], v: 0.62, dye: 'brass' }); g.box(0.07, H + 0.16, 0.08, { p: [s * (w + 0.07), 0, 0.14], v: 0.62, dye: 'brass' });
    for (const t of [-1, 1]) { g.cyl(0.3, 0.3, 0.2, 10, { p: [s * (w + 0.32), t * (h + 0.3), 0.16], r: [Math.PI / 2, 0, 0], v: 0.44, dye: 'brass' }); g.cyl(0.13, 0.13, 0.24, 8, { p: [s * (w + 0.32), t * (h + 0.3), 0.18], r: [Math.PI / 2, 0, 0], v: 0.1 }); }
    // pipes that carry it, down into the wall
    for (const k of [0.62, 0.8]) g.sweep([[s * w * k, h + 0.4, -0.3], [s * w * k, h + 0.95, -0.4], [s * w * k, h + 1.2, -0.9], [s * w * k, h + 0.9, -1.6], [s * w * k, -0.6, -1.9]], 0.17, { sides: 7, v: [0.08, 0.26], dye: 'spire' });
    g.sweep([[s * w * 0.5, -h - 0.3, -0.2], [s * w * 0.5, -h - 0.7, -0.5], [s * w * 0.5, -h - 1.0, -1.4]], 0.2, { sides: 7, v: [0.08, 0.26], dye: 'spire' });
  }
  return g;
}

function paintText() {
  const T = A.text, x = T.x, w = T.cv.width, h = T.cv.height, S = T.say;
  x.clearRect(0, 0, w, h);
  const word = (s, px, py, size, col, align = 'left', font = 'Cinzel') => { x.font = `800 ${size}px ${font}, Georgia, serif`; x.textAlign = align; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineWidth = size * 0.22; x.strokeStyle = 'rgba(8,6,16,0.85)'; x.strokeText(s, px, py); x.fillStyle = col; x.fillText(s, px, py); };
  x.fillStyle = '#ff3b30'; x.strokeStyle = 'rgba(8,6,16,0.85)'; x.lineWidth = 6; x.beginPath(); x.arc(52, 42, 13, 0, TAU); x.stroke(); x.fill();
  word('LIVE', 76, 44, 34, '#fff4e0'); word(S.round, w - 38, 44, 34, '#fff4e0', 'right');
  if (S.big) { const n = Math.min(88, 860 / Math.max(6, S.big.length)); x.fillStyle = 'rgba(12,8,22,0.74)'; x.fillRect(0, h * 0.66, w, h * 0.27); x.fillStyle = '#e0a63a'; x.fillRect(0, h * 0.66, w, 6); x.fillRect(0, h * 0.93 - 6, w, 6); word(S.big, w / 2, h * 0.8, n, '#fff4e0', 'center', 'Federo'); }
  else if (S.low) { x.fillStyle = 'rgba(12,8,22,0.66)'; x.fillRect(0, h - 74, w, 52); word(S.low, 40, h - 47, 32, '#ffe2a8'); }
  T.tex.needsUpdate = true;
}

export const Jumbotron = {
  live: false, cam: null,
  init(arena) {
    A = { t: 0, next: 0, cut: 0, held: 0, on: 1, screens: [], drones: [], flip: 0, pics: null, size: '', air: 0, say: '', sayT: 0, wasLive: false, look: new THREE.Vector3(), seen: new THREE.Sphere(new THREE.Vector3(), 4.8), fr: new THREE.Frustum(), m: new THREE.Matrix4() };
    const cv = document.createElement('canvas'); cv.width = 768; cv.height = 432;
    A.text = { cv, x: cv.getContext('2d'), tex: new THREE.CanvasTexture(cv), say: { round: '', low: '', big: '' } }; A.text.tex.generateMipmaps = false; A.text.tex.minFilter = THREE.LinearFilter; A.text.tex.premultiplyAlpha = true;
    A.mat = new THREE.ShaderMaterial({ ...PICTURE, uniforms: { tPic: { value: null }, tText: { value: A.text.tex }, uT: { value: 0 }, uCut: { value: 0 }, uOn: { value: 1 }, uColour: gfx.colour }, fog: false });
    this.cam = new THREE.PerspectiveCamera(26, W / H, 0.3, 260);
    const geo = frame().build(), pic = new THREE.PlaneGeometry(W, H);
    for (const s of [-1, 1]) {
      const th = FAR_ANG + s * AT, grp = new THREE.Group(), face = Math.atan2(-Math.cos(th), -Math.sin(th)), out = R - 1.15;
      grp.position.set(Math.cos(th) * out, Y, Math.sin(th) * out);
      let turn = Math.PI / 4 - face; turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      grp.rotation.order = 'YXZ'; grp.rotation.set(-0.1, face + turn * 0.36, 0);                   // half towards the pit, half towards whoever is watching, and tipped up a little
      const f = new THREE.Mesh(geo, MAT.toon), p = new THREE.Mesh(pic, A.mat); f.userData.sharedGeo = p.userData.sharedGeo = true; f.receiveShadow = false; p.position.z = 0.02;
      grp.add(f, p); arena.group.add(grp); A.screens.push(grp);
    }
    for (let i = 0; i < 3; i++) {
      const root = new THREE.Group(), { J, mesh } = instance(droneModel('watch'), root), a = NEAR + (i - 1) * 1.6;
      root.scale.setScalar(i < 2 ? 0.8 : 1); mesh.castShadow = i < 2; gfx.scene.add(root);
      A.drones.push({ root, J, i, x: Math.cos(a) * 16, y: 9, z: Math.sin(a) * 16, vx: 0, vz: 0, yaw: 0, tip: 0, shot: SHOTS[i], t: i * 2.1 });
    }
    FX.heard = (s) => this.say(s);
  },
  // a word goes up in big letters: whatever the stands are shouting
  say(s, secs = 1.5) { if (!A || !/[A-Z]/.test(s)) return; A.say = s; A.sayT = secs; },

  update(dt, realDt) {
    if (!A) return;
    const p = G.player, f = p && (p.mount || p), title = !G.run || G.state === 'title';
    A.t += realDt;
    const fx = title || !f ? 0 : f.x, fz = title || !f ? 0 : f.z, fy = title || !f ? 0 : Math.max(-3, f.y);
    A.look.x = damp(A.look.x, fx, 5, realDt); A.look.z = damp(A.look.z, fz, 5, realDt); A.look.y = damp(A.look.y, fy + 1.1, 5, realDt);
    // ---- the drones ----
    for (const d of A.drones) {
      d.t += realDt;
      let gx, gy, gz;
      if (d.i === 2) { const a = d.t * 0.16, r = R + 1.5 + Math.sin(d.t * 0.31) * 2.5, q = FAR_ANG + Math.sin(a) * 1.7; gx = Math.cos(q) * r; gz = Math.sin(q) * r; gy = 8.2 + Math.sin(d.t * 0.7) * 0.9; }
      else {
        const S = d.shot, a = NEAR + S.a + Math.sin(A.t * 0.2 + d.i) * 0.1; gx = A.look.x + Math.cos(a) * S.d; gz = A.look.z + Math.sin(a) * S.d;
        const r = Math.hypot(gx, gz), most = R + 2.5; if (r > most) { gx *= most / r; gz *= most / r; }
        gy = Math.max(0, fy) + S.h + (r > R - 2 ? 0.7 : 0);
      }
      const k = d.i === 2 ? 1.2 : 1.5, px = d.x, pz = d.z;
      d.x = damp(d.x, gx, k, realDt); d.z = damp(d.z, gz, k, realDt); d.y = damp(d.y, gy, k, realDt);
      const v = Math.hypot(d.x - px, d.z - pz) / Math.max(realDt, 1e-3), to = Math.atan2(A.look.x - d.x, A.look.z - d.z);
      d.near = Math.hypot(d.x - gx, d.z - gz) < 1.6; d.yaw = angDamp(d.yaw, to, 6, realDt); d.tip = damp(d.tip, clamp(v * 0.03, 0, 0.3), 4, realDt);
      const r = d.root; r.visible = title ? d.i === 2 : true; r.position.set(d.x, d.y + Math.sin(d.t * 2.3) * 0.08, d.z); r.rotation.order = 'YXZ'; r.rotation.set(Math.atan2(d.y - A.look.y, Math.hypot(d.x - A.look.x, d.z - A.look.z)) * 0.8 + d.tip * 0.4, d.yaw, Math.sin(d.t * 1.7) * 0.05);
      flap(d.J, d.t);
    }
    // ---- which of them is on the air ----
    A.held += realDt; A.cut = Math.max(0, A.cut - realDt * 4.5);
    const other = A.drones[1 - A.air], kill = p && p.exec;
    if (kill && !A.kill) { A.held = 9; }            // cut to an execution at once, from as near as there is
    A.kill = !!kill;
    if (A.held > 5.2 && (other.near || A.held > 8)) {
      A.air = 1 - A.air; A.held = 0; A.cut = 1;
      const was = A.drones[1 - A.air]; let n; do n = SHOTS[Math.floor(Math.random() * SHOTS.length)]; while (n === other.shot || n === was.shot); was.shot = n;
    }
    // ---- what is written over it ----
    A.sayT -= realDt;
    const T = A.text.say, rd = G.round, round = title || !rd ? 'IMPERIUM' : rd.def.boss ? 'THE FINAL ROUND' : `ROUND ${roman(rd.i)}`, low = title || !rd ? '' : rd.boss && rd.boss.alive ? (rd.boss.name || rd.def.name).toUpperCase() : rd.def.name.toUpperCase() + (rd.perf && rd.perf.kills ? `   ·   ${rd.perf.kills} SLAIN` : '');
    const big = G.state === 'dead' ? 'FALLEN' : G.state === 'clear' || G.state === 'victory' ? (rd && rd.def.boss ? 'CHAMPION' : 'SURVIVED') : A.sayT > 0 ? A.say : '';
    if (T.round !== round || T.low !== low || T.big !== big) { T.round = round; T.low = low; T.big = big; A.dirty = true; }
    A.mat.uniforms.uT.value = A.t % 50; A.mat.uniforms.uCut.value = A.cut * A.cut;
    // ---- is anybody looking? ----
    const c = gfx.camera; c.updateMatrixWorld(); A.fr.setFromProjectionMatrix(A.m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
    this.live = A.screens.some((s) => { A.seen.center.copy(s.position); return A.fr.intersectsSphere(A.seen); });
    if (!this.live) { Crowd.filmed = null; return; }
    if (A.dirty) { A.dirty = false; paintText(); }
    const d = A.drones[A.air], C = this.cam, zoom = kill ? 0.62 : 1;
    A.f = damp(A.f || d.shot.f, d.shot.f * zoom, A.cut > 0.9 ? 99 : 3, realDt); C.fov = A.f; C.updateProjectionMatrix();
    C.position.set(d.x, d.y, d.z); C.lookAt(A.look.x, A.look.y + 0.15, A.look.z); C.updateMatrixWorld();
    Crowd.filmed = C;
  },

  // After the picture itself has been drawn: one more, through the drone's glass.
  film() {
    if (!A || !this.live || G.hall) return;
    const poor = gfx.quality === 'low' || (gfx.strain || 0) > 1, every = poor ? 1 / 7 : 1 / 14, size = poor ? '224x126' : gfx.quality === 'medium' ? '320x180' : '448x252';
    if (A.pics && A.size === size && A.t < A.next && A.cut < 0.95) return;
    A.next = A.t + every;
    if (A.size !== size) { if (A.pics) for (const t of A.pics) t.dispose(); const [w, h] = size.split('x').map(Number); A.pics = [target(w, h), target(w, h)]; A.size = size; }
    const to = A.pics[A.flip], d = A.drones[A.air]; d.root.visible = false;                       // the screens still show the last picture, so one may be seen in another
    renderFeed(to, this.cam);
    d.root.visible = true; A.mat.uniforms.tPic.value = to.texture; A.flip = 1 - A.flip;
  },
};
