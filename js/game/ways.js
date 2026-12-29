// Which way? Arrowheads on the ground about the gladiator, one for everything the round wants of them that is not close at
// hand: a stone to hold, a relic to take. And for the last of the foes, once none of them is left in the picture: in the
// colour of their shots. In the Gyre there is nothing of the sort: what is down there is to be found.

import { G } from '../state.js';
import { THREE, gfx, overlay, hue, everywhere, inPicture } from '../core/gfx.js';
import { ACCENT } from '../config.js';
import { angDamp, angDiff, clamp01, damp } from '../core/util.js';
import { Terrain } from '../world/terrain.js';

const MOST = 6, ROUND = 3.4;             // how many at a time, and how far from the feet they lie: clear of the body in the picture
const NEAR = 4.2, FAR = 5.6;             // closer than that a thing needs no arrow; beyond this it has all of one
const APART = 0.42;                      // of two that lie closer together than this (in radians) only the nearer is shown
const LOST = 1.4, FEW = 3;               // seconds without a foe in the picture, and how many may be left, before they are pointed out

// a barbed head that points along +x: its dark edge first, then the bright one on top of it
const head = () => {
  const P = [], C = [], shape = [[0.66, 0], [-0.36, 0.52], [-0.1, 0], [-0.36, -0.52]];
  for (const [k, c, y] of [[1.42, 0, 0], [1, 1, 0.004]]) {
    const q = shape.map(([x, z]) => [(x - 0.06) * k + 0.06, z * k]);
    for (const i of [0, 2, 1, 0, 3, 2]) { P.push(q[i][0], y, q[i][1]); C.push(c, c, c); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  return g;
};

const heads = [];
let y = 0, alone = 0;

export const Ways = {
  list: [],                              // what the gladiator is being shown, the nearest first: { x, z, foe, of: the relic or the foe itself }
  init() {
    const geo = head();
    for (let i = 0; i < MOST; i++) {
      const m = new THREE.Mesh(geo, overlay(new THREE.MeshBasicMaterial({ vertexColors: true, opacity: 0, side: THREE.DoubleSide, depthTest: false })));
      m.renderOrder = 6; m.visible = false; m.userData.sharedGeo = true; gfx.scene.add(everywhere(m)); heads.push({ m, k: 0, a: 0, first: 0, id: null });
    }
  },
  clear() { this.list = []; alone = 0; for (const h of heads) { h.k = 0; h.id = null; h.m.visible = false; } },
  // the nearest of them to a point (the test's own gladiator goes by what is shown, and by nothing else)
  nearest(at, foes = false) { let b = null, d = 1e9; for (const q of this.list) { if (!!q.foe !== foes) continue; const e = Math.hypot(q.x - at.x, q.z - at.z); if (e < d) { d = e; b = q; } } return b; },
  update(dt) {
    const p = G.player, at = p.mount || p, rd = G.round, all = [];
    if (G.state === 'play' && rd && !rd.done && p.alive && !p.exec && !G.deep && !G.hall) {
      if (rd.wants) for (const q of rd.wants()) all.push({ x: q.x, z: q.z, foe: false, of: null, id: q });
      for (const q of G.pickups) if (q.kind === 'relic' && !q.dead) all.push({ x: q.x, z: q.z, foe: false, of: q, id: q });
      const foes = G.enemies.filter((e) => e.alive && !e.tamed && !e.gift && !e.proxy && !e.def.aside);
      alone = foes.length && foes.length <= FEW && !foes.some((e) => inPicture(e.x, e.y, e.z)) ? alone + dt : 0;
      if (alone > LOST) for (const e of foes) all.push({ x: e.x, z: e.z, foe: true, of: e, id: e });
    } else alone = 0;
    // of several that lie the same way only the nearest is shown
    for (const q of all) { q.d = Math.hypot(q.x - at.x, q.z - at.z); q.a = Math.atan2(q.z - at.z, q.x - at.x); }
    all.sort((a, b) => a.d - b.d); this.list = [];
    for (const q of all) if (this.list.length < MOST && !this.list.some((w) => w.d > NEAR && Math.abs(angDiff(w.a, q.a)) < APART)) this.list.push(q);
    const floor = Terrain.heightAt(at.x, at.z); if (p.grounded || p.mount) y = floor > at.y - 1 ? floor : at.y;
    // each keeps its own arrow for as long as it is shown
    for (const h of heads) if (h.id && !this.list.some((q) => q.id === h.id)) h.id = null;
    for (const q of this.list) if (!heads.some((h) => h.id === q.id)) { const h = heads.find((w) => !w.id && w.k < 0.05); if (h) { h.id = q.id; h.a = q.a; } }
    for (const h of heads) {
      const i = h.id ? this.list.findIndex((q) => q.id === h.id) : -1, q = this.list[i];
      if (q) { h.a = angDamp(h.a, q.a, 16, dt); h.m.material.color.set(q.foe ? ACCENT.foe.core : hue(ACCENT.gold.core)); h.first = damp(h.first, i ? 0 : 1, 8, dt); }
      h.k = damp(h.k, q ? clamp01((q.d - NEAR) / (FAR - NEAR)) : 0, 9, dt); h.m.visible = h.k > 0.02; if (!h.m.visible) continue;
      const r = ROUND + (at.r > 0.8 ? at.r : 0) + 0.14 * Math.sin(G.time * 6);
      h.m.position.set(at.x + Math.cos(h.a) * r, y + 0.09, at.z + Math.sin(h.a) * r); h.m.rotation.y = -h.a; h.m.scale.setScalar(0.86 + 0.14 * h.first); h.m.material.opacity = h.k * (0.74 + 0.21 * h.first);
    }
  },
};
