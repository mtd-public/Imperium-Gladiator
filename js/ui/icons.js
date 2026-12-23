// Small pictures of the weapons for the menus, drawn once each with the game's own models and light.

import { THREE, gfx, Geo, MAT } from '../core/gfx.js';
import { weaponModel } from '../items/models.js';

const cache = new Map(), SIZE = 224;
let scene = null, camera = null;

function fist() {
  const g = new Geo({ ink: 0.02 });
  g.box(0.2, 0.2, 0.17, { p: [0, 0, 0], v: 0.8 });
  for (let k = 0; k < 4; k++) g.box(0.21, 0.05, 0.1, { p: [0.012, 0.075 - k * 0.051, 0.115], v: [0.62, 0.95], ink: 0.6 });
  g.box(0.075, 0.075, 0.19, { p: [0.12, 0.06, 0.06], r: [0.5, -0.25, 0], v: 0.9, ink: 0.7 });
  g.cyl(0.095, 0.11, 0.24, 8, { p: [0, -0.01, -0.19], r: [Math.PI / 2, 0, 0], v: 0.7 });
  for (let k = 0; k < 3; k++) g.cyl(0.112, 0.118, 0.045, 8, { p: [0, -0.01, -0.13 - k * 0.062], r: [Math.PI / 2, 0, 0.1], v: k % 2 ? 0.16 : 0.24, ink: 0.5 });
  return new THREE.Mesh(g.build(), MAT.toon);
}

// A data URL of the weapon on a clear background, business end up and to the right.
export function weaponIcon(model) {
  const key = model || 'fists';
  if (cache.has(key)) return cache.get(key);
  const R = gfx.renderer;
  if (!scene) {
    scene = new THREE.Scene();
    const key1 = new THREE.DirectionalLight(0xffffff, 2.6), fill = new THREE.HemisphereLight(0xffffff, 0x333333, 1.1);
    key1.position.set(-3, 5, 2); scene.add(key1, fill);
    camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 40);
    camera.position.set(-10, 0, 0); camera.lookAt(0, 0, 0);
  }
  const grp = new THREE.Group(), mesh = model ? weaponModel(model) : fist();
  if (model) mesh.rotation.set(0, 0, 0.5); else mesh.rotation.set(0, -0.5, 0);
  grp.add(mesh);
  grp.rotation.set(-Math.PI * (model ? 0.25 : 0.1), 0, 0);
  scene.add(grp);
  grp.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(grp), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
  const h = Math.max(s.y, s.z) * 0.56;
  camera.left = -h; camera.right = h; camera.top = h; camera.bottom = -h;
  camera.position.set(-10 + c.x, c.y, c.z);
  camera.updateProjectionMatrix();

  const rt = new THREE.WebGLRenderTarget(SIZE, SIZE, { samples: 4 });
  const oldTarget = R.getRenderTarget(), oldColor = R.getClearColor(new THREE.Color()), oldAlpha = R.getClearAlpha();
  const ink = gfx.ink.value;
  gfx.fire.n.value = gfx.ink.value = 0; // no firelight from the pit on an icon, and its own fine line
  R.setRenderTarget(rt); R.setClearColor(0x000000, 0); R.clear(); R.render(scene, camera);
  const px = new Uint8Array(SIZE * SIZE * 4);
  R.readRenderTargetPixels(rt, 0, 0, SIZE, SIZE, px);
  R.setRenderTarget(oldTarget); R.setClearColor(oldColor, oldAlpha); gfx.ink.value = ink;
  rt.dispose(); scene.remove(grp);
  if (!model) mesh.geometry.dispose();

  const cv = document.createElement('canvas'), x = cv.getContext('2d');
  cv.width = cv.height = SIZE;
  const img = x.createImageData(SIZE, SIZE);
  for (let r = 0; r < SIZE; r++) for (let k = 0; k < SIZE; k++) {
    const a = ((SIZE - 1 - r) * SIZE + k) * 4, b = (r * SIZE + k) * 4, al = px[a + 3];
    if (!al) continue;
    for (let q = 0; q < 3; q++) img.data[b + q] = Math.round(255 * Math.pow(Math.min(1, px[a + q] / al), 1 / 2.2));   // linear light to screen values
    img.data[b + 3] = al;
  }
  x.putImageData(img, 0, 0);
  const url = cv.toDataURL('image/png');
  cache.set(key, url);
  return url;
}
