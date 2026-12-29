// The stage the concept pictures of the Gyre are taken on. Nothing here is part of the game: it borrows the game's own
// tools (Geo, the dyes, the moods, the fires, the painted floors), puts the game's world away, and builds a diorama in its
// place. So what a picture shows is what the engine can draw today, in the pixel picture and in the 64-bit one alike.
//
//   const { show, SCENES } = await import('/concepts/gyre/stage.js');   (in a page that has the game running with ?debug)
//   await show('lens');
//
// See README.md for how the pictures are taken, and BUILD-GUIDE.md for how to make a place of the game out of one.

import { THREE, Geo, MAT, gfx, cam, setMood, setDim, updateLights, updateCamera, render, glowSprite, overlay, toned } from '../../js/core/gfx.js';
import { MOODS } from '../../js/palette.js';
import { dyeId } from '../../js/core/gfx.js';
import { Lights, standingFire, updateSprites } from '../../js/core/sprites.js';
import { painted } from '../../js/world/arena.js';
import { Pens } from '../../js/world/floortex.js';
import { ACCENT } from '../../js/config.js';
import { TAU, makeRng, clamp01, smooth } from '../../js/core/util.js';

export const PI = Math.PI, FRONT = PI / 4;                    // FRONT: the yaw of whoever faces the viewer
export { TAU, makeRng, clamp01, smooth, ACCENT, Pens, THREE, Geo, MAT };
export const GAZE = { hot: 0xdcf6ff, core: 0x7cc4f0, mid: 0x2f7fc8, deep: 0x174a98 };      // the light of the Eye (world/gyrethings.js)
export const GLASS = { hot: 0xf2ffff, core: 0xb4ecf0, mid: 0x5fb4c4, deep: 0x23647c };     // lit glass: the `chill` ramp, shining
export const SOUL = { hot: 0xeafff2, core: 0x9fe8c8, mid: 0x4fa88c, deep: 0x1e5a50 };      // an echo of the dead

// The moods of the three places that do not exist yet, and of the last one. A mood is all it takes to turn the same dyes.
Object.assign(MOODS, {
  lens:  { shade: 0x1c1650, light: 0xf4f2ea, k: 0.44, sky: 0x03030b, far: 0x9ac4d8, land: 0x34406a, haze: 0x1e2350, rim: 0xeafcff },      // silver light, violet-blue where it does not fall
  choir: { shade: 0x340c30, light: 0xffdcae, k: 0.46, sky: 0x080207, far: 0xe08a5a, land: 0x5c2430, haze: 0x3c1024, rim: 0xffe2b4 },      // candle and crimson
  rime:  { shade: 0x0a2c58, light: 0xe4f4ee, k: 0.50, sky: 0x02060c, far: 0x8cc8d8, land: 0x2c5468, haze: 0x163c54, rim: 0xe8ffff },      // blue ice, and a lamp a long way off
  crown: { shade: 0x101c5c, light: 0xffdc9c, k: 0.50, sky: 0x04040f, far: 0xe89468, land: 0x4c3c5c, haze: 0x1a1c4c, rim: 0xffe6b0 },      // the dusk of the title, higher up
  crownNight: { shade: 0x0a1450, light: 0xcfdcf0, k: 0.60, sky: 0x02030b, far: 0x4c78b8, land: 0x20305c, haze: 0x101a4a, rim: 0xcfe8ff },      // the same place while its fires are out
});

// Where something lies on the ground, by the screen: r metres to the right, u metres away from the viewer.
export const P = (r, u) => [(r - u) * Math.SQRT1_2, (-r - u) * Math.SQRT1_2];

export class Scene {
  constructor() { this.group = new THREE.Group(); this.flames = []; this.lamps = []; this.each = []; this.rng = makeRng(77); }
  add(o) { this.group.add(o); return o; }
  // a model: fn builds it, in greys and dyes. Everything built with inked() has the line of a figure round it.
  model(fn, o = {}, mat = MAT.toon, shadows = true) { const g = new Geo(o); fn(g); return this.add(g.mesh(mat, shadows)); }
  inked(fn, o = {}) { return this.model(fn, { ink: 0.03, smooth: true, ...o }, o.own ? MAT.own : MAT.toon); }
  // a painted floor: a disc, or a rectangle turned to the screen. draw(g) paints it in metres, its middle at (0, 0)
  floor(draw, o = {}) {
    const r = o.r ?? 12, span = o.span ?? r * 2, size = o.size ?? 1792, cv = document.createElement('canvas'); cv.width = cv.height = size;
    const g = cv.getContext('2d'); g.fillStyle = o.under ?? '#0b0b14'; g.fillRect(0, 0, size, size); g.translate(size / 2, size / 2); g.scale(size / span, size / span); g.lineCap = g.lineJoin = 'round'; draw(g, makeRng(o.seed ?? 5));
    const map = Pens.finish(cv), geo = new THREE.BufferGeometry(), A = [], N = [], T = [], K = [], I = [], rings = Math.round(r * 1.5), n = o.n ?? Math.max(24, Math.round(r * 7)), [x0, z0] = o.at ?? [0, 0], y = o.y ?? 0, dark = o.dark ?? 0.5, from = o.from ?? 0;
    const pt = (a, q) => { const c = Math.cos(a) * q, s = Math.sin(a) * q; A.push(x0 + c, y, z0 + s); N.push(0, 1, 0); T.push(c / span + 0.5, 0.5 - s / span); const k = 1 - dark * smooth(clamp01((q / r - 0.62) / 0.38)); K.push(k, k, k); };
    const a0 = o.a0 ?? 0, a1 = o.a1 ?? TAU;
    for (let i = 0; i <= rings; i++) for (let j = 0; j <= n; j++) pt(a0 + ((a1 - a0) * j) / n, from + ((r - from) * i) / rings);
    for (let i = 0; i < rings; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j; I.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1); }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(A, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); geo.setIndex(I);
    const m = new THREE.MeshToonMaterial({ map, vertexColors: true, gradientMap: MAT.gradient }); m.onBeforeCompile = painted({ value: dyeId(o.dye ?? 'stone') });
    const mesh = new THREE.Mesh(geo, m); mesh.receiveShadow = true; return this.add(mesh);
  }
  fire(x, y, z, s = 1, o = {}) { const f = { x, y, z, s, k: o.k ?? 1 }; this.flames.push(f); this.glow(x, y + s * 0.4, z, s * 4.6, 0.3, ACCENT.fire.mid); if (o.light !== false) this.light(x, y + 0.6, z, { r: 5 + s * 5, power: 1.0 + s * 0.4, ...o }); return f; }
  light(x, y, z, o = {}) { this.lamps.push([x, y, z, o]); }
  glow(x, y, z, size, k = 0.4, color = ACCENT.fire.mid, add = true) { const q = glowSprite(size, k, color, add); q.position.set(x, y, z); return this.add(q); }
  // light lying on the ground, or the dark under somebody
  pool(x, z, r, k, color, o = {}) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), MAT.glow(k, color, o.add ?? true)); m.rotation.set(-PI / 2, 0, o.turn ?? 0, 'YXZ'); m.scale.set(r * 2, r * 2 * (o.flat ?? 1), 1); m.position.set(x, (o.y ?? 0) + 0.05, z); m.renderOrder = 1.02; return this.add(m); }
  shade(x, z, a, b = a, y = 0) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-PI / 2), overlay(new THREE.MeshBasicMaterial({ map: MAT.shadeTex, color: 0x140a38, opacity: gfx.low ? 0.92 : 0.6 }))); m.rotation.y = FRONT; m.scale.set(a, 1, b); m.position.set(x, y + 0.045, z); m.renderOrder = 1.01; return this.add(m); }
  // A shaft of light from a to b, w0 and w1 wide, always turned to the viewer. k: how strong at either end.
  ray(a, b, w0, w1, color, k0 = 0.5, k1 = 0.1, o = {}) {
    const q = gfx.camera.quaternion, fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q), A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), side = B.clone().sub(A).cross(fwd).normalize(), pos = [], col = [], idx = [], c = new THREE.Color(color), n = 10, m = 6;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= m; i++) { const v = j / n, e = i / m * 2 - 1, w = (w0 + (w1 - w0) * v) / 2, p = A.clone().lerp(B, v).addScaledVector(side, e * w), f = (k0 + (k1 - k0) * v) * (o.hard ? 1 : Math.pow(1 - Math.abs(e), 0.7)); pos.push(p.x, p.y, p.z); col.push(c.r * f, c.g * f, c.b * f); }
    for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { const z = j * (m + 1) + i; idx.push(z, z + 1, z + m + 1, z + 1, z + m + 2, z + m + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    const mesh = new THREE.Mesh(g, overlay(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, depthTest: o.depth ?? true }), true)); mesh.renderOrder = o.order ?? 4; mesh.frustumCulled = false; return this.add(mesh);
  }
  // somebody made by makeHumanoid(), standing at (x, z). pose: { action, u, ... } of rig.anim
  person(rig, x, z, yaw, pose = {}, y = 0) { Object.assign(rig.anim, { action: 'idle', moving: 0, snap: true, t: 1.7 }, pose); rig.root.position.set(x, y, z); rig.root.rotation.y = yaw; rig.update(1 / 60, 0); rig.update(1 / 60, 0); this.shade(x, z, 0.8 * rig.scale, 0.8 * rig.scale, y); return this.add(rig.root); }
}

// One of the great pyres: a stack of vertebrae in black chrome between four pipes, a wide dish of bronze on top (as in the
// pit), but as tall as three men. lit: 0..1.
export function pyre(S, x, z, o = {}) {
  const k = o.k ?? 1, y0 = o.y ?? 0, lit = o.lit ?? 1, h = o.h ?? 1;
  S.model((g) => g.at([x, y0, z], [0, o.yaw ?? FRONT, 0], (g) => {
    g.cyl(1.16, 1.34, 0.34, 16, { p: [0, 0.17, 0], v: [0.12, 0.34] }); g.cyl(1.0, 1.0, 0.06, 16, { p: [0, 0.37, 0], v: 0.55, dye: 'brass' }); g.cyl(0.78, 0.96, 0.3, 16, { p: [0, 0.54, 0], v: [0.12, 0.3] });
    const n = Math.round(6 * h);
    for (let i = 0; i < n; i++) { const y = 0.88 + i * 0.33, r = 0.46 - 0.12 * Math.sin(((i + 0.5) / n) * PI); g.cyl(r, r * 0.8, 0.2, 10, { p: [0, y, 0], v: [0.12, 0.46], dye: 'iron' }); g.cyl(r * 0.62, r * 0.62, 0.16, 8, { p: [0, y + 0.16, 0], v: 0.08 }); }
    const T = 0.88 + n * 0.33 + 0.16, m = T / 3;
    for (let q = 0; q < 4; q++) { const a = (q + 0.5) * TAU / 4, W = (r, y) => [Math.sin(a) * r, y * m, Math.cos(a) * r]; g.sweep([W(0.72, 0.6), W(0.62, 1.1), W(0.54, 1.7), W(0.56, 2.3), W(0.78, 2.72), W(1.02, 2.98)], 0.1, { sides: 6, v: [0.16, 0.42] }); if (lit > 0.3) g.box(0.13, 0.3, 0.1, { p: W(0.44, 1.7), r: [0, a, 0], c: [ACCENT.fire.deep, ACCENT.fire.core] }); }
    g.cyl(1.12, 0.5, 0.4, 16, { p: [0, T, 0], v: [0.16, 0.44], dye: 'brass' }); g.cyl(1.2, 1.2, 0.13, 16, { p: [0, T + 0.24, 0], v: 0.62, dye: 'brass' }); g.cyl(0.98, 0.98, 0.1, 16, { p: [0, T + 0.28, 0], v: 0.04 });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.cone(0.09, 0.34, 5, { p: [Math.sin(a) * 1.2, T + 0.42, Math.cos(a) * 1.2], r: [0.35, a, 0], v: 0.6, dye: 'brass' }); }
    if (o.sign) g.at([0, 0.66, 1.02], null, (g) => { g.cyl(0.42, 0.42, 0.1, 12, { r: [PI / 2, 0, 0], v: 0.4, dye: 'brass' }); g.cyl(0.32, 0.32, 0.12, 12, { r: [PI / 2, 0, 0], v: 0.05 }); o.sign(g); });
  }, k), { dye: 'spire', gloss: 0.5 });
  const top = y0 + (0.88 + Math.round(6 * h) * 0.33 + 0.16 + 0.42) * k;
  S.shade(x, z, 1.9 * k, 1.9 * k, y0);
  if (lit > 0) S.fire(x, top, z, 1.25 * k * lit, { light: o.light, r: 9 * k, power: 1.3 });
  else if (o.smoke !== false) for (let i = 0; i < 4; i++) S.glow(x - i * 0.18, top + 0.4 + i * 0.75 * k, z + i * 0.18, (1.1 + i * 0.5) * k, 0.2 - i * 0.03, 0x6a7090, false);
  return top;
}

// A tall lamp such as stands all over the Gyre: an iron foot, a glass of burning oil.
export function lampPost(S, x, z, h = 2.3, o = {}) {
  S.model((g) => g.at([x, o.y ?? 0, z], [0, FRONT, 0], (g) => { g.cyl(0.26, 0.38, 0.14, 8, { p: [0, 0.07, 0], v: [0.1, 0.3] }); g.cyl(0.05, 0.07, h, 6, { p: [0, h / 2, 0], v: 0.3 }); g.cyl(0.2, 0.12, 0.12, 8, { p: [0, h, 0], v: 0.55, dye: 'brass' }); g.sph(0.17, 8, 6, { p: [0, h + 0.22, 0], c: [o.deep ?? ACCENT.fire.mid, o.hot ?? ACCENT.fire.hot] }); g.cone(0.22, 0.2, 8, { p: [0, h + 0.46, 0], v: 0.5, dye: 'brass' }); }), { dye: 'iron' });
  S.glow(x, (o.y ?? 0) + h + 0.22, z, 2.6, 0.42, o.mid ?? ACCENT.fire.mid); S.light(x, (o.y ?? 0) + h, z, { r: o.r ?? 7, power: o.power ?? 1.1, color: o.mid ?? ACCENT.fire.light });
}

let away = null, now = null;
export const SCENES = {};
// what stands there, and how it is looked at: o = { mood, dim, lamp, lampAt, view (metres of the world from top to bottom), at: [right, away, up], hero: [right, away, yaw, action, u], build(S) }
export const scene = (id, o) => { SCENES[id] = { id, ...o }; };

function clear() {
  if (now) { gfx.scene.remove(now.group); for (const l of now.live) l.dead = true; now = null; }
  const I = window.__ig;
  if (!away) { I.freeze(true); I.stage('stone'); away = gfx.scene.children.filter((o) => o.visible && !o.isLight && o !== I.G.player.root && !o.userData.everywhere && o !== gfx.sun.target); }
  for (const o of away) o.visible = false;
}
export async function show(id, o = {}) {
  const D = { ...SCENES[id], ...o }, I = window.__ig, p = I.G.player; clear();
  const S = now = new Scene(); S.live = []; S.o = D; D.build(S, D); gfx.scene.add(S.group);
  if (S.flames.length) { const f = standingFire(S.flames); f.mesh.frustumCulled = false; S.add(f.mesh); }
  Lights.clear(); Lights.below = true; S.live = S.lamps.map(([x, y, z, q]) => Lights.add(x, y, z, { ...q, below: true })); for (const l of S.live) l.t = 9;
  setMood(D.mood); setDim(D.dim ?? 0.62); gfx.dim = (D.dim ?? 0.62) + 0.004; gfx.lampK = D.lamp ?? 0.3;
  // the gladiator, for the measure of it all
  const q = D.hero; p.root.visible = !!q;
  if (q) { const [x, z] = P(q[0], q[1]); if (D.arm) I.give(D.arm); p.x = x; p.z = z; p.y = q[5] ?? 0; p.facing = q[2]; const a = p.rig.anim; Object.assign(a, { action: q[3] ?? 'idle', u: q[4] ?? 0, moving: 0, snap: true }); p.sync(1 / 60); a.snap = true; p.rig.update(1 / 60, 0); p.root.visible = true; S.shade(x, z, 0.8, 0.8, q[5] ?? 0); if (p.aura) p.aura.visible = false; if (p.veil) p.veil.visible = false; }
  const [r, u, y] = D.at ?? [0, 0, 1], [cx, cz] = P(r, u), [lx, lz] = P(...(D.lampAt ?? [r, u]));
  cam.panX = cam.panZ = cam.kickX = cam.kickZ = cam.shake = 0; cam.zoomUser = cam.zoomFx = 1; cam.zoom = 1; cam.tx = cx; cam.tz = cz; cam.ty = y; updateCamera(0.001, 0.001, 0); cam.zoom = cam.viewH / (D.view ?? 17);
  gfx.sun.target.position.set(cx, 0, cz); gfx.sun.position.set(cx - 38, 62, cz + (D.sunZ ?? 24));
  updateCamera(0.001, 0.001, 0);
  for (let i = 0; i < 24; i++) { updateLights(0.05, lx, 0, lz); updateSprites(1 / 60, cx, cz, 40); }
  gfx.big = D.big ?? 1;                                              // of a figure three times as large as life the line would be three times as heavy
  for (const fn of S.each) fn();
  render(); render();
  return id;
}
export const redraw = () => render();
