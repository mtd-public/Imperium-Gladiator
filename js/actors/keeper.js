// The Keeper of the Empire: whoever it is that has sat on the throne in the Emperor's box all this time, and watched. Chalk to the
// ground, a collar of brass as high as the head, no face, a crown with a point for every pyre, and a staff with seven keys.
// And what they call up out of the fires (ghostly). What they do is in game/keeper.js.

import { THREE, MAT, Geo, overlay } from '../core/gfx.js';
import { ACCENT } from '../config.js';
import { TAU } from '../core/util.js';
import { GAZE } from '../world/gyrethings.js';
import { makeHumanoid } from './humanoid.js';

const PI = Math.PI;
export const ROBE = {
  skin: 0.3, armor: 0.3, trim: 0.84, leather: 0.12, cloth: 0.7, dark: 0.05, helm: 'bare', hd: 'bald', pauldron: 'none', chest: 'mantle', skirt: 'robe', sleeves: true, greaves: 'none', legs: 'cloth', bulk: 1.0, glow: 0.1, headSize: 1.2, hands: 1.1, ink: 0.007, cape: 'tatters', capeV: 0.4,
  dye: { sk: 'spire', ar: 'spire', tr: 'gilt', cl: 'chalk', ca: 'tyrian', lg: 'spire', hr: 'spire' },
};
// one colour for each of the seven, in the order of their pyres (PYRES in game/progress.js)
export const KEY_HUE = [0xffb03c, 0x9fe8c8, 0xb866f2, 0xff5a4c, 0x7cc4f0, 0xffe08c, 0xc472ff];
const cache = {}, once = (id, o, fn) => (cache[id] ??= (() => { const g = new Geo({ ink: 0.005, smooth: true, dye: 'brass', gloss: 0.7, ...o }); fn(g); return g.build(); })());
const mesh = (geo) => { const m = new THREE.Mesh(geo, MAT.toon); m.castShadow = true; m.userData.sharedGeo = true; return m; };

const face = (u, a) => { const q = Math.sin(PI * (0.06 + 0.88 * u)) ** 0.7; return [Math.sin(a) * 0.15 * q, -0.06 + u * 0.36, 0.012 + Math.cos(a) * 0.168 * q]; };
const mask = (broken) => once('mask' + broken, {}, (g) => g.at([0, 0, 0], [-0.1, 0, 0], (g) => {
  g.shell(face, [0, 0.1, 0.22, 0.36, 0.5, 0.64, 0.78, 0.9, 1], 20, { v: [0.7, 0.98], dye: 'chalk' });
  if (broken) { g.ribbon(face, [[0.96, 0.1], [0.7, 0.28], [0.55, 0.12], [0.3, 0.3], [0.08, 0.16]], (t) => 0.03 + 0.012 * Math.sin(t * 17), { n: 20, c: GAZE.hot, lift: 0.006 }); g.ribbon(face, [[0.62, -0.62], [0.6, 0], [0.62, 0.62]], (t) => 0.036 * Math.sin(PI * (0.05 + 0.9 * t)), { n: 14, c: GAZE.core, lift: 0.01 }); }
  else { g.ribbon(face, [[0.97, 0], [0.5, 0], [0.04, 0]], 0.009, { n: 12, v: 0.66, dye: 'gilt', lift: 0.005 }); g.ribbon(face, [[0.6, -0.6], [0.585, 0], [0.6, 0.6]], (t) => 0.013 * Math.sin(PI * (0.05 + 0.9 * t)), { n: 14, c: GAZE.core, lift: 0.008 }); }
  g.cyl(0.158, 0.15, 0.075, 18, { p: [0, 0.285, 0], v: 0.72 });
  for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.44; g.at([Math.sin(a) * 0.145, 0.3, Math.cos(a) * 0.145], [0, a, 0], (g) => { const h = 0.4 - Math.abs(i - 3) * 0.05; g.sweep([[0, 0, 0], [0, h * 0.5, 0.05], [0, h, 0.02]], (t) => 0.028 * (1 - t * 0.7), { sides: 5, v: 0.78 }); g.sph(0.026, 7, 5, { p: [0, h + 0.02, 0.02], c: [ACCENT.fire.core, ACCENT.fire.hot] }); }); }
}, 1.5));
const collar = () => once('collar', {}, (g) => {          // nine ribs in a fan, and the web of gold between them
  for (const [R, v, w] of [[0.62, 0.78, 0.024], [0.5, 0.6, 0.018], [0.38, 0.72, 0.016]]) g.sweep(Array.from({ length: 13 }, (_, i) => { const a = -1.75 + (i / 12) * 3.5; return [Math.sin(a) * R, 0.36 + Math.cos(a) * R * 0.95, -0.14 - 0.1 * Math.cos(a)]; }), w, { sides: 5, v, capA: true, capB: true });
  for (let i = 0; i < 9; i++) { const a = -1.7 + i * 0.425; g.sweep([[Math.sin(a) * 0.12, 0.33, -0.08], [Math.sin(a) * 0.42, 0.36 + Math.cos(a) * 0.4, -0.19], [Math.sin(a) * 0.7, 0.36 + Math.cos(a) * 0.68, -0.24]], (t) => 0.026 - 0.016 * t, { sides: 5, v: 0.8 }); }
  const s = new THREE.Shape(); s.moveTo(0, 0); for (let i = 0; i <= 16; i++) { const a = -1.7 + (i / 16) * 3.4; s.lineTo(Math.sin(a) * 0.6, Math.cos(a) * 0.57); } g.extrude(s, 0.02, { p: [0, 0.36, -0.22], v: 0.3, dye: 'spire' });
  g.at([0, 0.13, 0.24], null, (g) => { g.sph(0.07, 10, 7, { s: [1.5, 0.85, 0.5], v: 0.7 }); g.sph(0.036, 8, 6, { p: [0, 0, 0.03], c: [GAZE.mid, GAZE.hot] }); });
});
const staff = () => once('staff', {}, (g) => { g.seg([0, 0, -1.05], [0, 0, 1.25], 0.024, 0.024, 8, { v: 0.2, dye: 'spire' }); for (const q of [-0.4, 0.3, 0.9]) g.cyl(0.04, 0.04, 0.05, 8, { p: [0, 0, q], r: [PI / 2, 0, 0], v: 0.76 }); g.at([0, 0, 1.56], [PI / 2, 0, 0], (g) => { g.torus(0.3, 0.03, 6, 26, { v: 0.76 }); g.torus(0.2, 0.012, 5, 22, { v: 0.6 }); }); });
const keyGeo = (i) => once('key' + i, {}, (g) => { const k = 0.72; g.torus(0.1 * k, 0.026 * k, 5, 12, { v: 0.74 }); g.seg([0, -0.1 * k, 0], [0, -0.42 * k, 0], 0.024 * k, 0.024 * k, 6, { v: 0.7 }); for (let q = 0; q < 2 + (i % 2); q++) g.box(0.1 * k, 0.034 * k, 0.03 * k, { p: [0.06 * k, (-0.28 - q * 0.065) * k, 0], v: 0.76 }); g.sph(0.045 * k, 7, 5, { c: [KEY_HUE[i], 0xffffff], ink: 0.4 }); });

// scale: how many times the size of a gladiator
export function makeKeeper(scale) {
  const rig = makeHumanoid(ROBE, scale), whole = mesh(mask(false)), cracked = mesh(mask(true)), fan = mesh(collar()), pole = new THREE.Group(), stick = mesh(staff()), keys = []; cracked.visible = false;
  rig.bones.head.add(whole, cracked); rig.bones.chest.add(fan); pole.add(stick); pole.userData.carry = 'staff';
  for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU, q = new THREE.Group(), m = mesh(keyGeo(i)); q.position.set(Math.cos(a) * 0.3, 0, 1.56 + Math.sin(a) * 0.3); q.rotation.set(PI / 2, 0, 0); m.rotation.z = a + PI / 2; q.add(m); pole.add(q); keys.push(m); }
  rig.setHeld(pole); rig.anim.armed = true;
  return { rig, keys, meshes: [...rig.meshes, whole, cracked, fan, stick, ...keys], crack(on) { whole.visible = !on; cracked.visible = on; } };
}

// The outline of somebody, in the light of the fire they were called up from
const veils = new Map();
export function ghostly(roots, color) {
  if (!veils.has(color)) veils.set(color, overlay(new THREE.MeshBasicMaterial({ color, opacity: 0.4 }), true));
  const own = veils.get(color).clone(); own.onBeforeCompile = veils.get(color).onBeforeCompile; own.color.setHex(color);
  for (const root of roots) root.traverse((o) => { if (!o.isMesh) return; o.material = own; o.castShadow = o.receiveShadow = false; o.renderOrder = 3; o.userData.mat = own; }); return own;
}
