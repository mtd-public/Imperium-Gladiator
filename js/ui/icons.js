// Small pictures of the weapons for the menus, drawn once each with the game's own models, dyes and light. In the
// pixel picture they are pixel art as well: averaged down to a few dozen pixels, with a black line round them.

import { THREE, gfx, Geo, MAT, apart } from '../core/gfx.js';
import { likeScreen } from '../core/pixels.js';
import { G } from '../state.js';
import { weaponModel } from '../items/models.js';

const cache = new Map(), SIZE = 208, LINE = [9, 6, 16];           // SIZE: twice the widest a card shows it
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

// A data URL of the weapon on a clear background, business end up and to the right.
export function weaponIcon(model) {
  const mode = G.settings.picture, key = `${model || 'fists'}|${gfx.pigment}|${mode}`;
  if (cache.has(key)) return cache.get(key);
  const R = gfx.renderer;
  if (!scene) {
    scene = new THREE.Scene();
    const sun = new THREE.DirectionalLight(0xffffff, 2.7), fill = new THREE.HemisphereLight(0xffffff, 0x333333, 1.15);
    sun.position.set(-3, 5, 2); scene.add(sun, fill);
    camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 40);
    camera.position.set(-10, 0, 0); camera.lookAt(0, 0, 0);
  }
  const grp = new THREE.Group(), mesh = model ? weaponModel(model) : fist();
  if (model) mesh.rotation.set(0, 0, 0.5); else mesh.rotation.set(0, 0.35, 0.18);
  grp.add(mesh);
  grp.rotation.set(-Math.PI * (model ? 0.25 : 0.14), 0, 0);
  scene.add(grp);
  grp.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(grp), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
  const h = Math.max(s.y, s.z) * 0.56;
  camera.left = -h; camera.right = h; camera.top = h; camera.bottom = -h;
  camera.position.set(-10 + c.x, c.y, c.z);
  camera.updateProjectionMatrix();

  const rt = likeScreen(new THREE.WebGLRenderTarget(SIZE, SIZE, { samples: 4 })), px = new Uint8Array(SIZE * SIZE * 4);
  const oldTarget = R.getRenderTarget(), oldColor = R.getClearColor(new THREE.Color()), oldAlpha = R.getClearAlpha();
  apart(() => {
    R.setRenderTarget(rt); R.setClearColor(0x000000, 0); R.clear(); R.render(scene, camera);
    R.readRenderTargetPixels(rt, 0, 0, SIZE, SIZE, px);
  });
  R.setRenderTarget(oldTarget); R.setClearColor(oldColor, oldAlpha);
  rt.dispose(); scene.remove(grp);
  if (!model) mesh.geometry.dispose();

  const cell = mode === 'smooth' ? 1 : mode === 'big pixel' ? 5.2 : 4, N = Math.round(SIZE / cell), cv = document.createElement('canvas'), x = cv.getContext('2d');
  cv.width = cv.height = N;
  const img = x.createImageData(N, N), out = img.data;
  for (let r = 0; r < N; r++) for (let k = 0; k < N; k++) {
    let cr = 0, cg = 0, cb = 0, ca = 0, n = 0;
    for (let y = Math.floor(r * cell); y < Math.floor((r + 1) * cell); y++) for (let q = Math.floor(k * cell); q < Math.floor((k + 1) * cell); q++, n++) {
      const a = ((SIZE - 1 - y) * SIZE + q) * 4, al = px[a + 3] ? 1 : 0;                      // the alpha says what a pixel is (core/pixels.js), not how clear it is
      cr += px[a] * al; cg += px[a + 1] * al; cb += px[a + 2] * al; ca += al;
    }
    const b = (r * N + k) * 4;
    if (ca / n < (cell === 1 ? 0.5 : 0.4)) continue;
    out[b] = cr / ca; out[b + 1] = cg / ca; out[b + 2] = cb / ca; out[b + 3] = 255;
  }
  if (cell > 1) for (let i = 0; i < N * N; i++) {
    if (out[i * 4 + 3]) continue;
    const at = (d, ok) => ok && out[(i + d) * 4 + 3] === 255 && !(out[(i + d) * 4] === LINE[0] && out[(i + d) * 4 + 2] === LINE[2]);
    if (at(-1, i % N) || at(1, i % N < N - 1) || at(-N, i >= N) || at(N, i < N * (N - 1))) { out[i * 4] = LINE[0]; out[i * 4 + 1] = LINE[1]; out[i * 4 + 2] = LINE[2]; out[i * 4 + 3] = 255; }
  }
  x.putImageData(img, 0, 0);
  const url = cv.toDataURL('image/png');
  cache.set(key, url);
  return url;
}
