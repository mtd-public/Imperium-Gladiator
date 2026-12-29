// Behind the gate, everything a fight can show is built and drawn once. A model takes tens of milliseconds to
// build and a shader longer still to compile: in the middle of a fight, either one is a stutter.

import { THREE, gfx, MAT, render, disposeTree } from '../core/gfx.js';
import { FX } from '../core/fx.js';
import { Fumes } from '../world/fumes.js';
import { TYPES, spawnEnemy, clearEnemies } from './enemy.js';
import { WEAPONS, GRENADES } from '../items/weapons.js';
import { weaponModel } from '../items/models.js';
import { G } from '../state.js';

const breathe = () => new Promise((go) => setTimeout(go));        // lets the page draw how far it has come

// report(k): how far along, 0..1
export async function warmUp(report = () => {}) {
  const ids = [...Object.keys(TYPES).filter((id) => !id.endsWith('Seg')), 'drone:carrier'], steps = ids.length + 2, stand = new THREE.Group();
  let done = 0;
  const step = async () => { report(++done / steps); await breathe(); };
  gfx.scene.add(stand);
  try {
    for (const id of ids) { const [type, kind] = id.split(':'); spawnEnemy(type, (done % 5) * 3 - 6, Math.floor(done / 5) * 3 - 3, { silent: true, y: 0, kind }); await step(); }
    for (const id of ['gauntlets:venom', 'gauntlet:venomR', 'gauntlet:venomL', ...Object.keys(WEAPONS), ...Object.keys(GRENADES), 'fury', 'haste', 'aegis', 'boots', 'exo']) { const m = weaponModel(id); if (m) stand.add(m); }
    stand.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), MAT.white));
    G.player.root.visible = true;
    FX.star(0, 1, 0, 1, 'fire'); FX.sparks(0, 1, 0); FX.ring(0, 0, 0.5, 2); FX.slash(0, 1, 0, 0, 1.5, 2); FX.teleCircle(2, 2, 1, 1); FX.flare(0, 1, 0); FX.splat(1, 0, 1, 1);
    { const c = Fumes.add(0, 0, 3, { r: 2 }); c.k = 1; }
    FX.update(1 / 60, 1 / 60);
    // as it all looks whole, and when struck
    gfx.renderer.compile(gfx.scene, gfx.camera);
    render();
    await step();
    for (const e of G.enemies) for (const m of e.meshes) m.material = e.def.wound ? MAT.wound : MAT.flash;
    render();
    await step();
  } finally {
    G.player.root.visible = false;
    clearEnemies(); FX.reset();
    disposeTree(stand);
  }
}
