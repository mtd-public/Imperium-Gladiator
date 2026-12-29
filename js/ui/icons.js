// Small pictures of the weapons for the menus, drawn once each with the game's own models, dyes and light. In the
// pixel picture they are pixel art as well: averaged down to a few dozen pixels, with a black line round them.

import { THREE, gfx, Geo, MAT, apart } from '../core/gfx.js';
import { likeScreen } from '../core/pixels.js';
import { ACCENT } from '../config.js';
import { G } from '../state.js';
import { weaponModel } from '../items/models.js';

const cache = new Map(), LINE = [9, 6, 16];
let scene = null, camera = null;

// Bound hands: what everybody starts with.
function fist() {
  const g = new Geo({ ink: 0.011 });
  g.dye = 'tan';
  g.cyl(0.078, 0.1, 0.3, 10, { p: [0, -0.015, -0.31], r: [Math.PI / 2, 0, 0], v: 0.62 });
  for (let k = 0; k < 4; k++) g.box(0.15, 0.05, 0.075, { p: [-0.012, 0.084 - k * 0.053, 0.105 - Math.abs(k - 1.2) * 0.008], r: [0, 0, 0.05], v: [0.5, 0.72] });       // the fingers, folded
  g.box(0.05, 0.062, 0.19, { p: [-0.098, 0.035, 0.055], r: [0.62, 0.1, 0], v: 0.76 }); g.box(0.054, 0.066, 0.06, { p: [-0.1, -0.022, 0.13], r: [0.9, 0.1, 0], v: 0.84 });      // the thumb over them
  g.dye = 'bone';
  g.box(0.16, 0.225, 0.14, { p: [0, 0.004, -0.005], v: 0.7 });
  for (let k = 0; k < 3; k++) g.box(0.17, 0.04, 0.155, { p: [0, 0.075 - k * 0.072, 0], r: [0, 0, k % 2 ? 0.07 : -0.05], v: k % 2 ? 0.86 : 0.8 });
  for (let k = 0; k < 4; k++) g.cyl(0.094 + k * 0.003, 0.099 + k * 0.003, 0.05, 10, { p: [0, -0.012, -0.115 - k * 0.048], r: [Math.PI / 2 + (k % 2 ? 0.1 : -0.08), 0, 0], v: k % 2 ? 0.62 : 0.84 });
  g.box(0.02, 0.05, 0.16, { p: [-0.07, -0.13, -0.27], r: [0.5, 0, 0.1], v: 0.74 });      // a loose end
  return new THREE.Mesh(g.build(), MAT.toon);
}

// What the store and the armoury sell. Drawn facing the camera: x to the right, y up, z towards whoever looks.
const X90 = [Math.PI / 2, 0, 0];
const WARES = {
  // a heart, cut out: the great vessels still on it
  heart(g) {
    g.dye = 'vitae';
    g.loft([[0.12, -0.6, 0, 0.03], [0.09, -0.46, 0, 0.17], [0.03, -0.22, 0, 0.33], [-0.03, 0.04, 0, 0.42], [-0.04, 0.24, 0, 0.36], [0, 0.38, 0, 0.17]], { sides: 12, v: [0.52, 0.86], gloss: 0.6 });
    g.sweep([[0.02, 0.3, 0.02], [0.02, 0.56, 0.02], [0.2, 0.7, 0], [0.4, 0.6, -0.02]], () => 0.095, { sides: 8, v: 0.98, capB: true });
    g.sweep([[0.14, 0.62, 0], [0.16, 0.84, 0]], () => 0.05, { sides: 6, v: 0.98, capB: true });
    g.sweep([[-0.26, 0.2, 0.06], [-0.3, 0.5, 0.04], [-0.24, 0.74, 0]], () => 0.085, { sides: 8, v: 0.5, dye: 'tyrian', capB: true });
    g.sweep([[-0.12, 0.2, 0.36], [0.0, -0.04, 0.43], [0.03, -0.3, 0.33]], (t) => 0.04 * (1 - t * 0.6), { sides: 5, v: 0.42, dye: 'tyrian', ink: 0 });
  },
  // the windpipe and both lungs
  lungs(g) {
    g.dye = 'boon';
    for (const s of [-1, 1]) {
      g.loft([[s * 0.17, 0.32, 0, 0.05], [s * 0.27, 0.14, 0, 0.17], [s * 0.33, -0.12, 0, 0.24], [s * 0.36, -0.36, 0, 0.25], [s * 0.4, -0.56, 0, 0.14], [s * 0.42, -0.62, 0, 0.03]], { sides: 10, v: [0.4, 0.82] });
      g.sweep([[0, 0.36, 0.14], [s * 0.1, 0.22, 0.2], [s * 0.24, 0.04, 0.26], [s * 0.32, -0.2, 0.27]], (t) => 0.055 * (1 - 0.7 * t), { sides: 5, v: 0.86, dye: 'bone', ink: 0 });
    }
    for (let k = 0; k < 5; k++) g.cyl(0.085, 0.085, 0.062, 8, { p: [0, 0.72 - k * 0.085, 0.06], v: k % 2 ? 0.62 : 0.9, dye: 'bone' });
  },
  // a blade over the whetstone, and the light running down its edge
  edge(g) {
    g.box(1.1, 0.2, 0.42, { p: [0, -0.5, -0.1], r: [0, 0, 0.0], v: [0.22, 0.46], dye: 'basalt' });
    g.box(1.1, 0.05, 0.42, { p: [0, -0.39, -0.1], v: 0.62, dye: 'stone' });
    g.at([0.02, 0.1, 0.12], [0, 0, -0.72], (g) => {
      g.dye = 'iron';
      g.sweep([[0, -0.42, 0], [0, 0.1, 0], [0.01, 0.5, 0], [0.02, 0.86, 0]], (t) => (t < 0.62 ? 0.15 : 0.15 * (1 - (t - 0.62) / 0.38) + 0.004), { sides: 4, flat: [0.3, 1], v: 0.94, up: [0, 0, 1], sm: false });
      g.box(0.05, 0.8, 0.06, { p: [0, 0.02, 0.03], v: 0.5, ink: 0 });
      g.box(0.46, 0.09, 0.12, { p: [0, -0.46, 0], v: 0.56, dye: 'brass' });
      g.cyl(0.055, 0.055, 0.3, 7, { p: [0, -0.64, 0], v: 0.3, dye: 'leather' });
      g.sph(0.09, 7, 5, { p: [0, -0.82, 0], v: 0.7, dye: 'brass' });
    });
    for (const [w, h] of [[0.42, 0.055], [0.055, 0.42]]) g.box(w, h, 0.05, { p: [0.2, 0.34, 0.4], v: 2.6, dye: 'gilt', ink: 0 });      // the glint
  },
  // a breastplate, its muscles hammered in
  cuirass(g) {
    g.dye = 'iron';
    g.loft([[0, -0.46, 0, 0.29, 1, 1.12], [0, -0.28, 0, 0.29, 1, 1.12], [0, 0.0, 0, 0.36, 1, 1.24], [0, 0.22, 0, 0.4, 1, 1.32], [0, 0.38, 0, 0.36, 1, 1.32], [0, 0.46, 0, 0.27, 1, 1.4]], { sides: 14, v: [0.36, 0.62] });
    for (const s of [-1, 1]) {
      g.box(0.2, 0.2, 0.26, { p: [s * 0.29, 0.5, 0.04], r: [0, 0, s * 0.2], v: 0.7 });
      g.sph(0.21, 10, 7, { p: [s * 0.2, 0.2, 0.3], s: [1.05, 0.84, 0.6], v: 0.96, ink: 0 });
      for (let k = 0; k < 2; k++) g.sph(0.1, 7, 5, { p: [s * 0.11, -0.13 - k * 0.19, 0.3 - k * 0.02], s: [1, 0.86, 0.5], v: 0.86, ink: 0 });
      g.sweep([[s * 0.44, 0.12, 0.34], [s * 0.24, -0.02, 0.43], [s * 0.04, 0.06, 0.45]], () => 0.032, { sides: 4, v: 0.1, ink: 0 });
      g.sph(0.2, 9, 6, { p: [s * 0.6, 0.32, 0.02], s: [0.92, 1.05, 1], v: 0.74 });
      g.torus(0.185, 0.04, 5, 14, { p: [s * 0.62, 0.2, 0.02], r: X90, v: 0.7, dye: 'brass' });
      for (let k = 0; k < 2; k++) g.box(0.13, 0.24, 0.1, { p: [s * (0.09 + k * 0.17), -0.62 + k * 0.03, 0.2 - k * 0.06], r: [0, 0, s * k * 0.16], v: k ? 0.36 : 0.5, dye: 'leather' });
    }
    g.box(0.032, 0.34, 0.04, { p: [0, 0.2, 0.44], v: 0.1, ink: 0 });
    g.torus(0.325, 0.045, 5, 18, { p: [0, -0.46, 0], r: X90, v: 0.8, dye: 'brass' });
  },
  // a smith's hammer
  hammer(g) {
    g.at([0, 0, 0], [0, 0, -0.62], (g) => {
      g.cyl(0.07, 0.085, 1.2, 8, { p: [0, -0.22, 0], v: [0.34, 0.6], dye: 'wood' });
      for (let k = 0; k < 3; k++) g.torus(0.088, 0.022, 4, 8, { p: [0, -0.56 - k * 0.09, 0], r: X90, v: 0.3, dye: 'leather' });
      g.dye = 'iron';
      g.box(0.72, 0.32, 0.32, { p: [-0.02, 0.42, 0], v: [0.34, 0.62] });
      g.box(0.13, 0.4, 0.4, { p: [-0.42, 0.42, 0], v: 0.82 });
      g.cone(0.21, 0.26, 4, { p: [0.46, 0.42, 0], r: [0, Math.PI / 4, -Math.PI / 2], v: 0.6 });
      g.box(0.18, 0.36, 0.36, { p: [0, 0.42, 0], v: 0.56, dye: 'brass' });
    });
  },
  // a fat purse
  purse(g) {
    g.dye = 'leather';
    g.loft([[0, -0.56, 0, 0.26], [0, -0.44, 0, 0.42], [0, -0.16, 0, 0.47], [0.02, 0.12, 0, 0.32], [0.03, 0.28, 0, 0.13], [0.05, 0.42, 0, 0.2], [0.08, 0.5, 0, 0.24]], { sides: 11, v: [0.36, 0.7] });
    g.torus(0.145, 0.04, 6, 12, { p: [0.03, 0.27, 0], r: X90, v: 0.8, dye: 'brass' });
    g.dye = 'gilt';
    for (const [x, y, z, r] of [[0.42, -0.5, 0.3, 0.17], [0.56, -0.28, 0.16, 0.16], [-0.42, -0.52, 0.32, 0.16]]) { g.cyl(r, r, 0.06, 12, { p: [x, y, z], r: X90, v: 0.8 }); g.torus(r * 0.62, 0.018, 4, 12, { p: [x, y, z + 0.035], v: 0.5, ink: 0 }); }
  },
  // a sack with something in it that burns
  satchel(g) {
    g.dye = 'leather';
    g.loft([[0, -0.6, 0, 0.3], [0, -0.46, 0, 0.46], [0, -0.2, 0, 0.48], [0, 0.04, 0, 0.38], [0, 0.14, 0, 0.32]], { sides: 11, v: [0.34, 0.66] });
    g.torus(0.33, 0.05, 6, 14, { p: [0, 0.12, 0], r: X90, v: 0.5, dye: 'wood' });
    g.sph(0.27, 10, 8, { p: [0.02, 0.26, 0], v: 0.26, dye: 'slate', gloss: 0.7 });
    g.torus(0.272, 0.036, 5, 16, { p: [0.02, 0.26, 0], r: X90, c: ACCENT.fire.core });
    g.cyl(0.07, 0.07, 0.12, 7, { p: [0.02, 0.54, 0], v: 0.6, dye: 'brass' });
    g.sweep([[0.02, 0.58, 0], [0.06, 0.7, 0], [0.18, 0.76, 0]], () => 0.03, { sides: 5, v: 0.8, dye: 'rag' });
    g.octa(0.1, { p: [0.23, 0.78, 0.05], c: ACCENT.fire.hot });
  },
  // Wrath, kept burning low in a dish
  fury(g) {
    const flame = (k, z, c) => g.sweep([[0, -0.3, z], [-0.08 * k, -0.06, z], [0.06 * k, 0.2 * k, z], [-0.05, 0.46 * k, z], [0.08, 0.8 * k, z]], (t) => k * (0.34 * Math.sin(Math.PI * Math.min(1, 0.24 + t * 0.76)) * (1 - t * 0.5)) + 0.01, { sides: 9, c });
    flame(1, 0, 0x8a5fd0); flame(0.68, 0.24, 0xc9a2ff); flame(0.4, 0.4, 0xffe2a0);
    g.dye = 'brass';
    g.loft([[0, -0.66, 0, 0.14], [0, -0.56, 0, 0.3], [0, -0.36, 0, 0.5], [0, -0.24, 0, 0.54]], { sides: 12, v: [0.3, 0.62] });
    g.torus(0.53, 0.045, 5, 18, { p: [0, -0.24, 0], r: X90, v: 0.76 });
  },
  // the Eye, well disposed for once
  eye(g) {
    const lens = (w, h) => { const q = new THREE.Shape(); q.moveTo(-w, 0); q.quadraticCurveTo(0, h * 2, w, 0); q.quadraticCurveTo(0, -h * 2, -w, 0); return q; };
    g.extrude(lens(0.86, 0.5), 0.1, { p: [0, 0, -0.1], v: 0.12, dye: 'spire' });
    g.extrude(lens(0.68, 0.34), 0.04, { p: [0, 0, 0.02], v: 1.9, dye: 'eyeball' });
    g.cyl(0.29, 0.29, 0.04, 18, { p: [0, 0, 0.09], r: X90, v: 0.1, dye: 'gaze' });
    g.cyl(0.22, 0.22, 0.04, 18, { p: [0, 0, 0.12], r: X90, v: 2.2, dye: 'gaze' });
    g.extrude(lens(0.23, 0.07), 0.03, { p: [0, 0, 0.16], r: [0, 0, Math.PI / 2], v: 0 });
    for (let k = -2; k <= 2; k++) { const x = k * 0.3, y = 0.46 - Math.abs(k) * 0.09; g.sweep([[x, y, -0.06], [x * 1.16, y + 0.2, -0.06], [x * 1.3 + 0.04 * Math.sign(k || 1), y + 0.31, -0.06], [x * 1.3 + 0.15 * Math.sign(k || 1), y + 0.29, -0.06]], (t) => 0.06 * (1 - t) + 0.014, { sides: 5, v: 0.24, dye: 'spire' }); }
  },
  // an hourglass: it can be turned over once
  hourglass(g) {
    g.dye = 'bone';
    for (const y of [-0.66, 0.66]) { g.cyl(0.42, 0.42, 0.12, 14, { p: [0, y, 0], v: 0.66 }); g.cyl(0.36, 0.36, 0.08, 14, { p: [0, y * 0.86, 0], v: 0.46 }); }
    for (const s of [-1, 1]) g.sweep([[s * 0.37, -0.6, 0], [s * 0.42, -0.2, 0], [s * 0.42, 0.2, 0], [s * 0.37, 0.6, 0]], () => 0.045, { sides: 6, v: 0.8 });
    g.loft([[0, -0.54, 0, 0.27], [0, -0.3, 0, 0.29], [0, -0.1, 0, 0.13], [0, 0, 0, 0.055], [0, 0.1, 0, 0.13], [0, 0.3, 0, 0.29], [0, 0.54, 0, 0.27]], { sides: 12, v: [0.24, 0.4], dye: 'indigo' });
    g.dye = 'boon';
    g.cone(0.27, 0.3, 12, { p: [0, -0.38, 0.09], v: 1.5 });
    g.cone(0.21, 0.22, 12, { p: [0, 0.14, 0.13], r: [Math.PI, 0, 0], v: 1.5 });
    g.box(0.035, 0.3, 0.03, { p: [0, -0.1, 0.22], v: 1.9, ink: 0 });
  },
  vial(g) {
    g.loft([[0, -0.6, 0, 0.2], [0, -0.48, 0, 0.36], [0, -0.2, 0, 0.42], [0, 0.04, 0, 0.32], [0, 0.18, 0, 0.13], [0, 0.42, 0, 0.12]], { sides: 12, v: [0.5, 0.95], dye: 'vitae' });
    g.torus(0.13, 0.04, 5, 10, { p: [0, 0.42, 0], r: X90, v: 0.7, dye: 'brass' });
    g.cyl(0.1, 0.12, 0.2, 8, { p: [0, 0.54, 0], v: 0.6, dye: 'wood' });
    g.box(0.07, 0.26, 0.03, { p: [-0.18, -0.14, 0.38], r: [0, 0, 0.12], v: 2.4, dye: 'gum', ink: 0 });
  },
};
// by the id of the ware (see STORE in progress.js, TRACKS and stockShop in upgrades.js)
const PICTURE = {
  body: 'heart', lungs: 'lungs', armour: 'cuirass', temper: 'hammer', favour: 'eye', oath: 'hourglass',
  health: 'heart', stamina: 'lungs', weapon: 'edge', armor: 'cuirass', durability: 'hammer', reinforce: 'hammer', mend: 'vial', bag: 'satchel',
};

// Draws a group of models from the front and returns a data URL, on a clear background. size: of the drawing; cell: how
// many of its pixels make one pixel of the picture.
function shoot(grp, size, cell, room) {
  const R = gfx.renderer;
  if (!scene) {
    scene = new THREE.Scene();
    const sun = new THREE.DirectionalLight(0xffffff, 2.7), fill = new THREE.HemisphereLight(0xffffff, 0x333333, 1.15);
    sun.position.set(-3, 5, 2); scene.add(sun, fill);
    camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 40);
    camera.position.set(-10, 0, 0); camera.lookAt(0, 0, 0);
  }
  scene.add(grp);
  grp.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(grp), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
  const h = Math.max(s.y, s.z) * room;
  camera.left = -h; camera.right = h; camera.top = h; camera.bottom = -h;
  camera.position.set(-10 + c.x, c.y, c.z);
  camera.updateProjectionMatrix();

  const rt = likeScreen(new THREE.WebGLRenderTarget(size, size, { samples: 4 })), px = new Uint8Array(size * size * 4);
  const oldTarget = R.getRenderTarget(), oldColor = R.getClearColor(new THREE.Color()), oldAlpha = R.getClearAlpha();
  apart(() => {
    R.setRenderTarget(rt); R.setClearColor(0x000000, 0); R.clear(); R.render(scene, camera);
    R.readRenderTargetPixels(rt, 0, 0, size, size, px);
  });
  R.setRenderTarget(oldTarget); R.setClearColor(oldColor, oldAlpha);
  rt.dispose(); scene.remove(grp);

  const N = Math.round(size / cell), cv = document.createElement('canvas'), x = cv.getContext('2d');
  cv.width = cv.height = N;
  const img = x.createImageData(N, N), out = img.data;
  // smooth: the edges are only partly covered, and their colour is already weakened by that much
  if (cell === 1) for (let r = 0; r < N; r++) for (let k = 0; k < N; k++) { const a = ((N - 1 - r) * N + k) * 4, b = (r * N + k) * 4, al = px[a + 3]; if (al) { for (let q = 0; q < 3; q++) out[b + q] = Math.min(255, (px[a + q] * 255) / al); out[b + 3] = al; } }
  else for (let r = 0; r < N; r++) for (let k = 0; k < N; k++) {
    let cr = 0, cg = 0, cb = 0, ca = 0, n = 0;
    for (let y = Math.floor(r * cell); y < Math.floor((r + 1) * cell); y++) for (let q = Math.floor(k * cell); q < Math.floor((k + 1) * cell); q++, n++) {
      const a = ((size - 1 - y) * size + q) * 4, al = px[a + 3] ? 1 : 0;
      cr += px[a] * al; cg += px[a + 1] * al; cb += px[a + 2] * al; ca += al;
    }
    const b = (r * N + k) * 4;
    if (ca / n < 0.4) continue;
    out[b] = cr / ca; out[b + 1] = cg / ca; out[b + 2] = cb / ca; out[b + 3] = 255;
  }
  if (cell > 1) for (let i = 0; i < N * N; i++) {
    if (out[i * 4 + 3]) continue;
    const at = (d, ok) => ok && out[(i + d) * 4 + 3] === 255 && !(out[(i + d) * 4] === LINE[0] && out[(i + d) * 4 + 2] === LINE[2]);
    if (at(-1, i % N) || at(1, i % N < N - 1) || at(-N, i >= N) || at(N, i < N * (N - 1))) { out[i * 4] = LINE[0]; out[i * 4 + 1] = LINE[1]; out[i * 4 + 2] = LINE[2]; out[i * 4 + 3] = 255; }
  }
  x.putImageData(img, 0, 0);
  return cv.toDataURL('image/png');
}
function kept(id, draw) {
  const key = `${id}|${gfx.pigment}|${G.settings.picture}`;
  if (!cache.has(key)) cache.set(key, draw(G.settings.picture));
  return cache.get(key);
}

// A weapon, business end up and to the right. Drawn at twice the widest a card shows it.
export function weaponIcon(model, small = false) {
  return kept((small ? 'small:' : '') + (model || 'fists'), (mode) => {
    const grp = new THREE.Group(), mesh = model ? weaponModel(model) : fist();
    if (model) mesh.rotation.set(0, 0, /^gauntlets/.test(model) ? 0.8 : 0.5); else mesh.rotation.set(0, 0.35, 0.18);
    grp.add(mesh);
    grp.rotation.set(-Math.PI * (model ? 0.25 : 0.14), 0, 0);
    const url = small ? shoot(grp, 176, /pixel/.test(mode) ? 8 : 1, 0.54) : shoot(grp, 208, !/pixel/.test(mode) ? 1 : mode === 'big pixel' ? 5.2 : 4, 0.56);
    if (!model) mesh.geometry.dispose();
    return url;
  });
}
// Something for sale, 22 pixels across. `of`: the weapon it is about.
export function wareIcon(id, of) {
  const name = PICTURE[id] || id;
  if (of || !WARES[name]) return weaponIcon(of, true);
  return kept('ware:' + name, (mode) => {
    const g = new Geo({ ink: 0.03 }), grp = new THREE.Group();
    WARES[name](g);
    const geo = g.build();
    grp.add(new THREE.Mesh(geo, MAT.toon));
    grp.rotation.y = -Math.PI / 2;                       // the camera looks along +x
    const url = shoot(grp, 176, /pixel/.test(mode) ? 8 : 1, 0.545);
    geo.dispose();
    return url;
  });
}
