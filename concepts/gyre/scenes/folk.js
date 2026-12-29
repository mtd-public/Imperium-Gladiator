// Who is about in the Dust Works: addicts, lab assistants, Dust Masters, and the worms that got away.
import { THREE, Geo, MAT, P, PI, TAU, FRONT, ACCENT } from '../stage.js';
import { makeHumanoid } from '../../../js/actors/humanoid.js';
import { instance } from '../../../js/actors/rig.js';
import { youngModel, petAng, YN, YSP, YPET } from '../../../js/actors/youngworm.js';

export const DUST = { hot: 0xfff0c0, core: 0xffc45a, mid: 0xe88a2c, deep: 0x8a3a1e };       // Worm Dust: amber, and it shines a little
export const HIGH = { hot: 0xf4d8ff, core: 0xc472ff, mid: 0x8a34e0, deep: 0x3c1478 };       // what it does: violet, first of all in the eyes

const on = (rig, bone, o, fn) => { const g = new Geo({ ink: 0.018, smooth: true, dye: 'brass', ...o }); fn(g); const m = g.mesh(MAT.toon); rig.bones[bone].add(m); return m; };
const shine = (rig, bone, x, y, z, size, k, c) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), MAT.glow(k, c)); m.position.set(x, y, z); m.scale.setScalar(size); m.renderOrder = 5; rig.bones[bone].add(m); rig.shines = [...(rig.shines || []), m]; };
// a halo has to look at the viewer, whatever it hangs on
export const faceUs = (S, rig) => S.each.push(() => { rig.root.updateMatrixWorld(true); const q = new THREE.Quaternion(), c = new THREE.Quaternion(); for (const m of rig.shines || []) { m.parent.getWorldQuaternion(q); m.quaternion.copy(q.invert().multiply(c.copy(window.__ig.gfx.camera.quaternion))); } });

// ---- the addict: whoever they were, they still wear the uniform of the Imperium: black vest, brass, a chalk-white coat. It is
// buttoned wrong, one shoulder-piece is gone, one boot too. The mouth hangs open, and the eyes are violet from lid to lid.
const HEAD = 1.44;
const SUIT = { skin: 0.7, armor: 0.2, trim: 0.8, leather: 0.14, cloth: 0.78, sleeves: true, dark: 0.05, helm: 'bare', hd: 'crop', pauldron: 'R', chest: 'vest', skirt: 'coat', greaves: 'L', legs: 'cloth', bulk: 0.94, glow: 0.1, hands: 1.16, headSize: HEAD, slim: 1.02,
  dye: { sk: 'pallor', ar: 'spire', tr: 'brass', cl: 'chalk', lg: 'spire', hr: 'umbra', le: 'leather' } };
const SUITS = [SUIT, { ...SUIT, hd: 'long', pauldron: 'none', greaves: 'R', bulk: 0.86, cloth: 0.66 }, { ...SUIT, hd: 'bald', pauldron: 'both', greaves: 'none', bulk: 1.14, cloth: 0.72 }];
export function addict(S, x, z, yaw, v = 0, o = {}) {
  const r = makeHumanoid(SUITS[v % 3], o.k ?? 1.04);
  on(r, 'head', { ink: 0.012 }, (g) => g.at([0, 0, 0.004], null, (g) => {
    g.sph(0.052, 10, 8, { p: [0, 0.012, 0.074], s: [1.1, 1.0, 0.95], v: 0.56, dye: 'pallor' }); g.sph(0.043, 10, 8, { p: [0, 0.052, 0.106], s: [0.94, 1.5, 0.62], c: [0x12040c, 0x3a0c1c], ink: 0.8 }); g.box(0.05, 0.014, 0.016, { p: [0, 0.103, 0.128], v: 0.88, dye: 'bone', sm: false, ink: 0 });       // the mouth
    for (const s of [-1, 1]) { g.sph(0.036, 8, 6, { p: [s * 0.045, 0.143, 0.1], s: [1.25, 1.1, 0.66], c: [HIGH.mid, HIGH.core], ink: 0.6 }); g.sph(0.013, 6, 5, { p: [s * 0.045, 0.146, 0.124], c: HIGH.hot, ink: 0 }); g.box(0.05, 0.012, 0.016, { p: [s * 0.046, 0.098, 0.108], r: [0, 0, s * 0.25], v: 0.16, dye: 'umbra', sm: false, ink: 0 }); }
    for (const [a, b, c] of [[-0.03, 0.02, 0.118], [0.026, 0.004, 0.112], [0.0, -0.018, 0.108], [0.04, 0.03, 0.108]]) g.sph(0.011, 5, 4, { p: [a, b, c], c: DUST.core, ink: 0 });                                                               // and what is left round it
  }, HEAD));
  on(r, 'chest', {}, (g) => { g.box(0.05, 0.3, 0.018, { p: [0.05, 0.1, 0.165], r: [0, 0, 0.2], v: 0.72, dye: 'chalk', sm: false }); for (let i = 0; i < 3; i++) g.sph(0.017, 6, 5, { p: [-0.05 + i * 0.012, 0.0 + i * 0.09, 0.172], v: 0.8 }); g.box(0.17, 0.045, 0.02, { p: [-0.11, 0.21, 0.14], r: [0.2, 0.3, 0.5], v: 0.4, dye: 'tyrian', sm: false }); });
  shine(r, 'head', 0, 0.2, 0.24, 0.5, 0.5, HIGH.mid);
  S.person(r, x, z, yaw, { action: 'idle', moving: 0.72, speed: 1.2, phase: o.phase ?? v * 1.9 + 0.8 }, o.y ?? 0);
  // the walk: nothing in it agrees with anything else
  const B = r.bones, m = v % 2 ? -1 : 1; B.spine.rotation.x += 0.24; B.spine.rotation.z += 0.16 * m; B.chest.rotation.y += 0.3 * m; B.chest.rotation.z += 0.1 * m; B.head.rotation.set(-0.62, 0.2 * m, 0.4 * m);
  B.armR.rotation.set(m > 0 ? -1.28 : -0.35, 0.1, -0.22); B.foreR.rotation.x = m > 0 ? -0.42 : -0.16; B.handR.rotation.x = 0.85; B.armL.rotation.set(m > 0 ? -0.62 : -1.36, -0.1, 0.3); B.foreL.rotation.x = -0.5; B.handL.rotation.x = 0.95; B.footR.rotation.z = -0.25; faceUs(S, r); return r;
}

// ---- the lab assistant: a white coat to the shins, an apron, round goggles, a snout of rubber. They carry the stuff at arm's length.
const COAT = { skin: 0.5, armor: 0.3, trim: 0.7, leather: 0.2, cloth: 0.82, dark: 0.05, helm: 'bare', hd: 'bald', pauldron: 'none', chest: 'vest', skirt: 'robe', sleeves: true, greaves: 'none', legs: 'cloth', bulk: 0.92, glow: 0.1, hands: 1.2, headSize: HEAD, dye: { sk: 'pallor', ar: 'chalk', tr: 'verdigris', cl: 'chalk', lg: 'spire', hr: 'porcelain' } };
export function assistant(S, x, z, yaw, o = {}) {
  const r = makeHumanoid(COAT, o.k ?? 0.98);
  on(r, 'head', { ink: 0.014 }, (g) => g.at([0, 0, 0], null, (g) => { g.sph(0.128, 12, 9, { p: [0, 0.165, -0.012], s: [1, 0.92, 1.05], v: 0.78, dye: 'porcelain' }); for (const s of [-1, 1]) { g.cyl(0.05, 0.056, 0.05, 12, { p: [s * 0.054, 0.142, 0.112], r: [PI / 2, 0, 0], v: 0.62 }); g.cyl(0.039, 0.039, 0.056, 12, { p: [s * 0.054, 0.142, 0.114], r: [PI / 2, 0, 0], c: DUST.core, ink: 0 }); } g.cyl(0.036, 0.054, 0.1, 10, { p: [0, 0.052, 0.14], r: [PI / 2 + 0.3, 0, 0], v: 0.24, dye: 'verdigris' }); g.cyl(0.046, 0.046, 0.03, 10, { p: [0, 0.034, 0.196], r: [PI / 2 + 0.3, 0, 0], v: 0.6 }); g.torus(0.13, 0.014, 5, 16, { p: [0, 0.142, -0.01], r: [PI / 2, 0, 0], v: 0.2, dye: 'leather' }); }, HEAD));
  on(r, 'chest', { dye: 'leather' }, (g) => { g.box(0.24, 0.34, 0.02, { p: [0, 0.03, 0.17], v: [0.3, 0.44], sm: false }); for (const s of [-1, 1]) { g.box(0.05, 0.09, 0.03, { p: [s * 0.075, -0.04, 0.184], v: 0.24, sm: false }); g.cyl(0.012, 0.012, 0.12, 6, { p: [s * 0.075, 0.04, 0.19], c: [DUST.deep, DUST.core] }); } });
  // in both hands: a flask as big as a head
  on(r, 'handR', {}, (g) => g.at([0.02, -0.12, 0.06], [o.tilt ?? 0, 0, 0], (g) => { g.sph(0.15, 12, 9, { v: 0.7, c: [DUST.deep, DUST.core] }); g.cyl(0.045, 0.06, 0.16, 10, { p: [0, 0.18, 0], v: 0.86, dye: 'chill' }); g.torus(0.055, 0.014, 5, 12, { p: [0, 0.26, 0], r: [PI / 2, 0, 0], v: 0.8 }); g.sph(0.03, 6, 5, { p: [-0.06, 0.07, 0.11], c: 0xffffff, ink: 0 }); }));
  shine(r, 'handR', 0.02, -0.1, 0.1, 0.8, 0.45, DUST.mid);
  S.person(r, x, z, yaw, o.pose ?? { action: 'idle', moving: 0.6, speed: 3, phase: 1.2 }, o.y ?? 0); const B = r.bones;
  if (!o.pose) { B.armR.rotation.set(-0.95, 0.35, -0.1); B.foreR.rotation.x = -0.75; B.handR.rotation.x = 0.1; B.armL.rotation.set(-0.95, -0.75, 0.1); B.foreL.rotation.x = -0.75; } B.head.rotation.x -= 0.3; faceUs(S, r); return r;
}

// ---- the Dust Master: a head taller than anybody. A robe the colour of the dust, a stole of chalk, and over the head a still of
// copper with two windows: they breathe nothing that has not been through it. They walk behind a censer on a pole.
const MASTER = { skin: 0.4, armor: 0.34, trim: 0.8, leather: 0.16, cloth: 0.4, dark: 0.05, helm: 'veil', pauldron: 'both', chest: 'mantle', skirt: 'robe', sleeves: true, greaves: 'none', legs: 'cloth', bulk: 1.16, glowC: HIGH.core, hands: 1.15, headSize: 1.1, cape: 'tatters', dye: { sk: 'ichor', ar: 'verdigris', tr: 'brass', cl: 'saffron', ca: 'tyrian', lg: 'spire' } };
export function still(g) {          // the helmet, from the neck up
  const dome = (u, a) => { const q = u < 0.35 ? 0.15 + 0.075 * Math.sin((u / 0.35) * PI / 2) : 0.225 * Math.pow(Math.max(0, 1 - ((u - 0.35) / 0.65) ** 2.2), 0.6) + 0.035; return [Math.sin(a) * q, -0.03 + u * 0.42, 0.005 + Math.cos(a) * q]; };
  g.shell(dome, [0, 0.12, 0.25, 0.35, 0.5, 0.65, 0.8, 0.92, 1], 20, { v: [0.34, 0.66], dye: 'verdigris' }); for (const u of [0.02, 0.36]) g.torus(u ? 0.232 : 0.165, 0.018, 6, 20, { p: [0, -0.03 + u * 0.42, 0.005], r: [PI / 2, 0, 0], v: 0.72 });
  for (const s of [-1, 1]) { g.at([s * 0.092, 0.15, 0.2], [0, s * 0.42, 0], (g) => { g.cyl(0.07, 0.078, 0.05, 14, { r: [PI / 2, 0, 0], v: 0.68 }); g.cyl(0.054, 0.054, 0.056, 14, { r: [PI / 2, 0, 0], c: HIGH.core, ink: 0 }); g.sph(0.018, 6, 5, { p: [-0.014, 0.016, 0.03], c: 0xffffff, ink: 0 }); }); }
  g.sweep([[0, 0.38, 0], [0, 0.5, -0.02], [0, 0.57, -0.14], [0, 0.5, -0.3], [0, 0.3, -0.36], [0, 0.02, -0.33]], (t) => 0.05 - 0.018 * t, { sides: 8, v: 0.56, dye: 'verdigris', band: (i) => (i % 2 ? 0.42 : 0.62) }); g.sph(0.055, 8, 6, { p: [0, 0.4, 0], v: 0.78 });
  for (let i = -1; i <= 1; i++) g.box(0.024, 0.09, 0.02, { p: [i * 0.045, 0.045, 0.19 - Math.abs(i) * 0.012], v: 0.06, sm: false, ink: 0 });
}
export function dustMaster(S, x, z, yaw, o = {}) {
  const r = makeHumanoid(MASTER, o.k ?? 1.3); on(r, 'head', { ink: 0.018, gloss: 0.7 }, (g) => g.at([0, 0, 0], [-0.24, 0, 0], still, 1.16));
  const g = new Geo({ ink: 0.02, smooth: true, dye: 'brass', gloss: 0.6 }); g.seg([0, 0, -1.1], [0, 0, 1.15], 0.022, 0.022, 7, { v: 0.36, dye: 'wood' }); g.torus(0.13, 0.02, 6, 16, { p: [0, 0, 1.28], r: [0, PI / 2, 0], v: 0.74 }); g.sph(0.045, 7, 5, { p: [0, 0, 1.45], v: 0.8 }); for (const s of [-1, 1]) g.seg([0, 0.05 * s, 1.24], [0.16, 0.05 * s, 1.0], 0.008, 0.008, 4, { v: 0.6, ink: 0.4 });
  g.at([0.22, 0, 0.86], [PI / 2, 0, 0], (g) => { g.sph(0.13, 12, 8, { s: [1, 0.86, 1], v: [0.4, 0.74] }); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g.sph(0.026, 6, 5, { p: [Math.cos(a) * 0.115, 0.01, Math.sin(a) * 0.115], c: DUST.core, ink: 0 }); } g.cone(0.07, 0.11, 8, { p: [0, 0.14, 0], v: 0.7 }); });
  const m = g.mesh(MAT.toon); m.userData.carry = 'staff'; r.setHeld(m); r.anim.armed = true; r.anim.carry = 'staff';
  shine(r, 'head', 0, 0.15, 0.3, 0.6, 0.4, HIGH.mid); S.person(r, x, z, yaw, { action: 'idle', armed: true, carry: 'staff', ...(o.pose || {}) }, o.y ?? 0); faceUs(S, r); return r;
}

// ---- a worm that got away. pts: where its head is, and where it has been, in metres of the ground: [x, y, z], ...
export function straggler(S, pts, k = 0.62, gape = 0.75, eldest = false) {
  const body = new THREE.Group(), { J, mesh } = instance(youngModel(eldest), body, 0); mesh.frustumCulled = false; body.scale.setScalar(k);
  const V = pts.map((p) => new THREE.Vector3(...p).divideScalar(k)), C = new THREE.CatmullRomCurve3(V, false, 'centripetal'), L = C.getLength(), at = (s) => C.getPointAt(Math.min(1, s / L)), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4();
  const put = (b, s) => { const p = at(s), q = at(Math.max(0, s - 0.2)), n = at(s + 0.2); Z.copy(q).sub(n).normalize(); X.set(0, 1, 0).cross(Z).normalize(); Y.crossVectors(Z, X); b.position.copy(p); b.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, Z)); };
  put(J.head, 0); for (let i = 0; i < YN; i++) put(J['seg' + i], (i + 1) * YSP);
  for (let i = 0; i < YPET; i++) J['pet' + i].quaternion.setFromAxisAngle(new THREE.Vector3(-Math.sin(petAng(i)), Math.cos(petAng(i)), 0), gape);
  for (const p of pts.filter((q) => q[1] < 0.7)) S.shade(p[0], p[2], 0.6 * k, 0.6 * k); return S.add(body);
}

const hump = (u) => u * u * (3 - 2 * u) * 0.62 + 0.38 * Math.sin(u * PI / 2);
// ---- the dust itself: a drift of it against a wall, or a heap that was tipped out
export function drift(S, x, z, r, h, o = {}) {
  const ph = x * 1.7 + z, y0 = o.y ?? 0; S.model((g) => { const n = g.count; g.shell((u, a) => { const q = r * (1 - u) * (1 + 0.16 * Math.sin(a * 3 + ph) + 0.08 * Math.sin(a * 7 + ph * 2)); return [x + Math.sin(a) * q * (o.wide ?? 1), y0 + h * hump(u) * (1 + 0.12 * Math.sin(a * 5 + ph) * (1 - u)), z + Math.cos(a) * q]; }, [0, 0.12, 0.3, 0.5, 0.7, 0.88, 1], 26, { v: [0.32, 0.6], tex: 'sand' }); void n;
    for (let i = 0; i < r * 11; i++) { const a = i * 2.4 + ph, q = r * Math.sqrt(((i * 7) % 11) / 11) * 1.12; const u = Math.max(0, 1 - q / r); g.octa(0.045, { p: [x + Math.sin(a) * q, y0 + h * hump(u) + 0.03, z + Math.cos(a) * q], c: i % 3 ? DUST.core : DUST.hot, ink: 0 }); } }, { dye: 'saffron', smooth: true });
  if (o.glow !== false) S.glow(x, y0 + h * 0.6, z, r * 3, 0.26, DUST.mid);
}
// and in the air, where it takes the colour of what it does to people
export function haze(S, x, y, z, r, n = 6, k = 0.24, c = [DUST.mid, HIGH.mid, DUST.core]) { for (let i = 0; i < n; i++) { const a = i * 2.4, q = r * 0.5 * Math.sqrt(i / n); S.glow(x + Math.cos(a) * q, y + (i % 3) * r * 0.16, z + Math.sin(a) * q, r * (1.1 + (i % 3) * 0.35), k, c[i % c.length], i % 2 === 0); } }
