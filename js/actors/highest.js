// The Most High, as they are built: a pale body adrift in a retort of glass, and the retort walks. Nothing here has a will of its own;
// what they do is in game/highest.js. All of it faces +z and stands on y = 0, like every other figure.

import { THREE, MAT, Geo, gfx, overlay } from '../core/gfx.js';
import { DUSTY, HIGH } from '../config.js';
import { TAU, clamp, lerp } from '../core/util.js';

const PI = Math.PI, HALF = PI / 2, R0 = 1.42, G0 = 1.95, GH = 3.5;
export const HIP = [1.42, 1.5], SHIN = 2.2, THIGH = 1.23, FEET = 3.0;             // how far out and how high a leg begins; its two lengths; how far out it stands
const glass = (u, a) => { const q = R0 * Math.pow(Math.max(0.0001, Math.sin(PI * (0.17 + 0.8 * Math.min(1, Math.max(0, u))))), 0.55); return [Math.sin(a) * q, G0 + u * GH, Math.cos(a) * q]; };

const DRAW = {
  // no legs to speak of: the robe goes to rags, and then to smoke. The head is long and heavy and thrown back, the mouth open and the
  // eyes gone to violet, like the least of the addicts
  body(g) {
    g.sweep([[0.1, 2.15, 0.1], [-0.18, 2.4, 0.16], [0.08, 2.75, 0.08], [0, 3.15, 0]], (t) => 0.1 + 0.62 * t, { sides: 14, v: [0.2, 0.46], dye: 'tyrian', capB: true });
    for (let i = 0; i < 6; i++) { const a = i * 1.05; g.sweep([[Math.sin(a) * 0.4, 2.95, Math.cos(a) * 0.4], [Math.sin(a + 0.4) * 0.62, 2.55, Math.cos(a + 0.4) * 0.6], [Math.sin(a + 0.9) * 0.4, 2.2, Math.cos(a + 0.9) * 0.4]], (t) => 0.14 * (1 - t) + 0.015, { sides: 5, flat: [1, 0.4], v: 0.4, dye: i % 2 ? 'saffron' : 'tyrian' }); }
    g.sph(0.74, 16, 12, { p: [0, 3.32, 0.02], s: [1, 0.86, 0.84], v: [0.5, 0.74], dye: 'pallor' }); for (let i = 0; i < 4; i++) g.torus(0.71 - i * 0.05, 0.035, 5, 24, { p: [0, 3.14 + i * 0.16, 0.02], r: [HALF, 0, 0], s: [1, 0.84, 1], v: 0.44, dye: 'pallor', ink: 0 });
    g.sweep([[-0.6, 3.72, 0.3], [0, 3.4, 0.68], [0.6, 3.72, 0.3]], 0.06, { sides: 6, v: 0.72 }); g.sph(0.12, 8, 6, { p: [0, 3.38, 0.7], c: [HIGH.mid, HIGH.hot] });
    g.at([0, 3.98, 0.12], [-0.12, 0, 0.14], (g) => {
      g.sph(0.46, 16, 12, { p: [0, 0.34, -0.1], s: [0.94, 1.12, 1.22], v: [0.56, 0.84], dye: 'pallor' }); g.sph(0.32, 12, 9, { p: [0, 0.02, 0.14], s: [0.86, 0.9, 0.9], v: 0.62, dye: 'pallor' }); g.sph(0.15, 12, 9, { p: [0, -0.02, 0.36], s: [0.86, 1.36, 0.6], c: [0x10040c, 0x40102c] });
      for (const s of [-1, 1]) { g.sph(0.115, 10, 8, { p: [s * 0.17, 0.28, 0.36], s: [1.25, 0.8, 0.6], c: [HIGH.mid, HIGH.hot] }); g.sweep([[s * 0.04, 0.42, 0.43], [s * 0.18, 0.44, 0.42], [s * 0.34, 0.34, 0.28]], 0.035, { sides: 5, v: 0.5, dye: 'pallor' }); g.sweep([[s * 0.12, 0.76, 0.16], [s * 0.2, 0.62, 0.3], [s * 0.3, 0.52, 0.24]], 0.014, { sides: 4, c: HIGH.mid, ink: 0 }); }
      for (let i = 0; i < 5; i++) g.sweep([[(i - 2) * 0.09, -0.2, 0.3], [(i - 2) * 0.13, -0.5, 0.42], [(i - 2) * 0.1, -0.78, 0.36]], (t) => 0.035 * (1 - t) + 0.008, { sides: 5, v: 0.6, dye: 'pallor', ink: 0.6 });
    });
  },
  // two thin arms; the hands lie flat on the glass, for as long as there is any
  arm(g) {
    g.sweep([[0, 0, 0], [0.34, -0.36, 0.3], [0.14, 0.16, 0.88]], (t) => 0.15 - 0.07 * t, { sides: 8, v: 0.62, dye: 'pallor' });
    g.at([0.1, 0.24, 0.96], [0, 0.55, 0], (g) => { g.sph(0.13, 8, 6, { s: [1, 1.15, 0.4], v: 0.7, dye: 'pallor' }); for (let i = -2; i <= 2; i++) g.sweep([[i * 0.05, 0.08, 0], [i * 0.11, 0.28, 0.02], [i * 0.13, 0.46, -0.02]], (t) => 0.034 - 0.016 * t, { sides: 5, v: 0.7, dye: 'pallor', ink: 0.7 }); });
  },
  // all of the retort that does not move by itself
  hull(g) {
    g.cyl(1.24, 1.5, 0.5, 20, { p: [0, 1.72, 0], v: [0.34, 0.6], dye: 'verdigris' }); g.torus(1.36, 0.12, 7, 28, { p: [0, 1.98, 0], r: [HALF, 0, 0], v: 0.53 }); g.torus(1.52, 0.1, 7, 28, { p: [0, 1.5, 0], r: [HALF, 0, 0], v: 0.44 }); g.cone(1.1, 0.7, 14, { p: [0, 1.12, 0], r: [PI, 0, 0], v: [0.2, 0.4], dye: 'verdigris' }); g.sph(0.24, 10, 7, { p: [0, 0.82, 0], c: [DUSTY.deep, DUSTY.core] });
    for (let i = 0; i < 7; i++) { const a = -1.2 + i * 0.4; g.at([Math.sin(a) * 1.42, 1.72, Math.cos(a) * 1.42], [0, a, 0], (g) => { g.cyl(0.15, 0.15, 0.1, 12, { r: [HALF, 0, 0], v: 0.52 }); g.cyl(0.11, 0.11, 0.12, 12, { r: [HALF, 0, 0], c: i % 2 ? DUSTY.core : HIGH.core }); }); }
    for (let i = 0; i < 4; i++) g.sph(0.26, 9, 7, { p: [Math.sin((i + 0.5) * HALF) * HIP[0], HIP[1], Math.cos((i + 0.5) * HALF) * HIP[0]], v: 0.52 });
    for (const s of [-1, 1]) g.sph(0.22, 8, 6, { p: [s * 1.4, 2, 0.3], v: 0.53 });
  },
  // six ribs of brass over the glass, the cap with its swan's neck, and the ribs of the Imperium over all of it
  crown(g) {
    for (let i = 0; i < 6; i++) { const a = (i + 0.5) * TAU / 6; g.sweep([0, 0.12, 0.3, 0.5, 0.7, 0.86, 1].map((u) => glass(u, a).map((q, k) => (k === 1 ? q : q * 1.02))), 0.055, { sides: 6, v: 0.49 }); } { const e = glass(0.52, 0); g.torus(Math.hypot(e[0], e[2]) * 1.02, 0.045, 5, 36, { p: [0, e[1], 0], r: [HALF, 0, 0], v: 0.44 }); }
    g.cyl(0.36, 0.62, 0.4, 16, { p: [0, 5.52, 0], v: [0.34, 0.56] }); g.sph(0.42, 12, 8, { p: [0, 5.76, 0], s: [1, 0.7, 1], v: [0.4, 0.66], dye: 'verdigris' });
    g.sweep([[0, 5.9, 0], [0, 6.5, -0.1], [-0.3, 6.95, -0.3], [-1.0, 6.9, -0.5], [-1.6, 6.2, -0.6], [-1.85, 5.0, -0.6], [-1.75, 3.6, -0.5], [-1.4, 2.0, -0.3]], (t) => 0.23 - 0.09 * t, { sides: 9, v: [0.44, 0.62], dye: 'sienna', tex: 'iron' }); for (let i = 0; i < 9; i++) g.torus(0.26, 0.05, 5, 12, { p: [-1.8 + 0.02 * i, 4.6 - i * 0.24, -0.58], r: [HALF, 0, 0], v: 0.52 });
    g.at([0, 5.9, -0.46], null, (g) => { for (const s of [-1, 1]) for (const k of [1, 0.72]) g.sweep([[s * 0.35 * k, 0, 0], [s * 1.05 * k, 0.7 * k, 0], [s * 0.95 * k, 1.5 * k, 0], [s * 0.35 * k, 2.1 * k, 0], [0, 2.5 * k, 0]], 0.07, { sides: 6, v: k === 1 ? 0.72 : 0.3 }); });
  },
  thigh(g) { g.seg([0, 0, 0], [0, 0, THIGH], 0.17, 0.13, 8, { v: 0.5, dye: 'verdigris' }); g.sph(0.2, 8, 6, { p: [0, 0, THIGH], v: 0.55 }); g.seg([0, 0.2, 0.2], [0, 0.16, THIGH - 0.1], 0.05, 0.05, 5, { v: 0.59 }); },
  shin(g) { g.seg([0, 0, 0], [0, 0, SHIN - 0.2], 0.12, 0.08, 8, { v: 0.46 }); g.cone(0.2, 0.42, 7, { p: [0, 0, SHIN - 0.12], r: [HALF, 0, 0], v: 0.5, dye: 'iron' }); g.torus(0.13, 0.04, 5, 10, { p: [0, 0, SHIN * 0.5], v: 0.55 }); },
  // a ladle that is never empty, and a hook; both turn about the middle of the hull
  ladle(g) {
    const a = [-2.7, 3.5, 0.7], b = [-3.0, 2.5, 2.3], o = [-1.4, 2, 0.3]; g.seg(o, a, 0.14, 0.11, 8, { v: 0.5, dye: 'verdigris' }); g.sph(0.17, 8, 6, { p: a, v: 0.55 }); g.seg(a, b, 0.1, 0.07, 7, { v: 0.47 });
    g.at(b, null, (g) => { g.seg([0, 0, 0], [0, -0.5, 0.3], 0.05, 0.05, 6, { v: 0.44 }); g.sph(0.52, 14, 8, { p: [0, -0.86, 0.36], s: [1, 0.62, 1], v: [0.4, 0.7], dye: 'sienna', tex: 'iron' }); g.cyl(0.5, 0.5, 0.1, 16, { p: [0, -0.7, 0.36], c: DUSTY.core }); g.torus(0.53, 0.05, 5, 18, { p: [0, -0.68, 0.36], r: [HALF, 0, 0], v: 0.56 }); });
  },
  jib(g) { const o = [1.4, 2, 0.3], a = [2.3, 3.2, 0.7], b = [2.1, 2.6, 2.1]; g.seg(o, a, 0.14, 0.11, 8, { v: 0.5, dye: 'verdigris' }); g.sph(0.17, 8, 6, { p: a, v: 0.55 }); g.seg(a, b, 0.1, 0.07, 7, { v: 0.47 }); g.torus(0.14, 0.05, 6, 12, { p: b, v: 0.53 }); },
  hook(g) { g.sph(0.14, 7, 5, { v: 0.52 }); g.cyl(0.05, 0.05, 0.3, 6, { p: [0, 0, 0.1], r: [HALF, 0, 0], v: 0.44 }); for (const a of [0.5, 2.6, 4.7]) g.at([0, 0, 0], [0, 0, a], (g) => g.sweep([[0, 0, 0.15], [0, 0.36, 0.5], [0, 0.5, 0.05], [0, 0.42, -0.3]], (t) => 0.09 - 0.07 * t, { sides: 6, v: 0.52, dye: 'iron' })); },
  chain(g) { for (let i = 0; i < 8; i++) g.torus(0.09, 0.028, 4, 8, { p: [0, 0, (i + 0.5) / 8], s: [1, 1.2, 1], r: [0, HALF * (i % 2), 0], v: 0.46, dye: 'iron' }); },
};
export const HOOK_AT = [2.1, 2.6, 2.1];

const cache = {};
function part(name) {
  if (!cache[name]) { const g = new Geo({ ink: 0.03, smooth: true, dye: 'brass', gloss: name === 'body' || name === 'arm' ? 0 : 0.35 }); DRAW[name](g); cache[name] = g.build(); }
  const m = new THREE.Mesh(cache[name], MAT.toon); m.castShadow = m.receiveShadow = true; m.userData.sharedGeo = true; return m;
}
// the one inside. at: how far the two hands are from the glass (0), or flung out (1)
export function makeBody() {
  const root = new THREE.Group(), body = part('body'), arms = [-1, 1].map((s) => { const a = part('arm'); a.position.set(s * 0.58, 3.66, 0.12); a.scale.x = s; root.add(a); return a; }); root.add(body);
  return { root, meshes: [body, ...arms], arms, reach: 0, set(reach, wave = 0) { this.reach = reach; arms.forEach((a, i) => { const s = i ? 1 : -1; a.rotation.set(-0.5 * reach + 0.12 * Math.sin(wave + i * 2), s * 0.7 * reach, s * (0.5 * reach + 0.1 * Math.sin(wave * 0.7 + i))); }); } };
}
// The glass, in four panes: front, right, back, left. Seen through, and brighter where it turns away
let panes = null;
function makePanes() {
  panes ??= [0, 1, 2, 3].map((i) => new THREE.LatheGeometry(Array.from({ length: 17 }, (_, k) => { const p = glass(k / 16, 0); return new THREE.Vector2(p[2], p[1]); }), 9, i * HALF - HALF / 2, HALF));
  return panes.map((g) => {
    const box = new THREE.Group(), far = new THREE.Mesh(g, overlay(new THREE.MeshBasicMaterial({ color: DUSTY.deep, opacity: 0.55, side: THREE.BackSide }))), near = new THREE.Mesh(g, overlay(new THREE.MeshBasicMaterial({ color: DUSTY.mid, opacity: 0.26, side: THREE.FrontSide })));
    far.renderOrder = 0.5; near.renderOrder = 4; far.userData.sharedGeo = near.userData.sharedGeo = true; box.add(far, near); box.near = near; return box;
  });
}
// The dust that comes in from the walls: a bank of it all the way round, r0 to r1 from the middle
let bank = null;
export function makeTide(r0, r1) {
  if (!bank) {
    const g = new Geo({ smooth: true, dye: 'sand', ink: 0.02 }), lobe = (a) => 0.5 + 0.28 * Math.sin(a * 5) + 0.22 * Math.sin(a * 13 + 1.7);
    g.shell((w, a) => { const u = 1 - w, q = r0 + 0.9 * lobe(a) * (1 - u) + (r1 - r0) * u, h = Math.sin(Math.min(1, u * 1.25) * HALF) * (0.5 + 0.75 * lobe(a * 2 + 1)) - 0.12; return [Math.sin(a) * q, h, Math.cos(a) * q]; }, [0, 0.1, 0.24, 0.42, 0.62, 0.82, 1], 96, { v: [0.3, 0.5], dye: 'saffron', tex: 'sand', sm: true });
    for (let i = 0; i < 60; i++) { const a = i * 2.399, q = r0 + 1 + ((i * 0.37) % 1) * (r1 - r0 - 1); g.octa(0.05 + (i % 3) * 0.02, { p: [Math.sin(a) * q, 0.62 + (i % 4) * 0.16, Math.cos(a) * q], c: i % 2 ? DUSTY.hot : DUSTY.core, ink: 0 }); }
    bank = g.build();
  }
  const m = new THREE.Mesh(bank, MAT.toon); m.receiveShadow = true; m.userData.sharedGeo = true; return m;
}
const _a = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1), aim = (m, dx, dy, dz) => m.quaternion.setFromUnitVectors(_z, _a.set(dx, dy, dz).normalize());
export function makeRetort() {
  const root = new THREE.Group(), hull = new THREE.Group(), body = makeBody(), glassy = makePanes(), P = { hull: part('hull'), crown: part('crown'), ladle: part('ladle'), jib: part('jib'), hook: part('hook'), chain: part('chain') };
  hull.add(P.hull, P.crown, P.ladle, P.jib, body.root, ...glassy); P.jib.add(P.hook, P.chain); P.hook.position.set(...HOOK_AT); P.chain.position.set(...HOOK_AT); P.chain.visible = false; root.add(hull);
  const legs = [0, 1, 2, 3].map((i) => { const a = (i + 0.5) * HALF, t = part('thigh'), s = part('shin'); root.add(t, s); return { a, t, s, x: 0, y: 0, z: 0, from: null, k: 1, lift: 0 }; });
  return {
    root, hull, body, legs, panes: glassy, parts: P, meshes: [P.hull, P.crown, P.ladle, P.jib, P.hook, ...legs.flatMap((l) => [l.t, l.s]), ...body.meshes], bob: 0,
    // legs from the hull down to where their feet are (in the frame of root)
    stand() {
      for (const l of legs) {
        const hx = Math.sin(l.a) * HIP[0], hy = HIP[1] + hull.position.y, hz = Math.cos(l.a) * HIP[0], dx = l.x - hx, dy = l.y - hy, dz = l.z - hz, D = clamp(Math.hypot(dx, dy, dz), 1.05, THIGH + SHIN - 0.03), flat = Math.hypot(dx, dz) || 1, ca = clamp((THIGH * THIGH + D * D - SHIN * SHIN) / (2 * THIGH * D), -1, 1), up = Math.atan2(dy, flat) + Math.acos(ca);
        const ux = (dx / flat) * Math.cos(up), uy = Math.sin(up), uz = (dz / flat) * Math.cos(up); l.t.position.set(hx, hy, hz); aim(l.t, ux, uy, uz); const kx = hx + ux * THIGH, ky = hy + uy * THIGH, kz = hz + uz * THIGH; l.s.position.set(kx, ky, kz); aim(l.s, l.x - kx, l.y - ky, l.z - kz);
      }
    },
    // the hook, so far out along its chain, straight ahead
    throwHook(d) { P.hook.position.set(HOOK_AT[0] * (1 - Math.min(1, d / 2)), lerp(HOOK_AT[1], 1.2, Math.min(1, d / 2)), HOOK_AT[2] + d); P.chain.visible = d > 0.2; if (d > 0.2) { const dx = P.hook.position.x - HOOK_AT[0], dy = P.hook.position.y - HOOK_AT[1], l = Math.hypot(dx, dy, d); aim(P.chain, dx, dy, d); P.chain.scale.set(1, 1, l); } },
    light() { for (const p of glassy) p.near.material.opacity = gfx.low ? 0.2 : 0.26; },
  };
}
