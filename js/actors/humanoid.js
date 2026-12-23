// Humanoid rig shared by the gladiator, rival combatants, spider riders and the
// brute champion. Ten rigid meshes on a joint hierarchy, posed procedurally.
//
// Local frame: +Z forward, +Y up, right arm on -X.
// Limb joints: negative X rotation swings a limb forward.

import { THREE, Geo, MAT } from '../core/gfx.js';
import { ACCENT } from '../config.js';
import { damp, clamp01, smooth, lerp } from '../core/util.js';

const HIP = 0.93;
const PI = Math.PI;

export const LOOKS = {
  player: { skin: 0.56, armor: 0.92, trim: 0.36, cloth: 0.22, helm: 'crest', plume: 1.35, pauldron: 'R', chest: 'harness', bulk: 1 },
  swordsman: { skin: 0.3, armor: 0.16, trim: 0.5, cloth: 0.08, helm: 'spike', pauldron: 'both', chest: 'plate', bulk: 1.05 },
  axeman: { skin: 0.34, armor: 0.12, trim: 0.46, cloth: 0.06, helm: 'horned', pauldron: 'both', chest: 'harness', bulk: 1.25 },
  duelist: { skin: 0.28, armor: 0.1, trim: 0.55, cloth: 0.05, helm: 'hood', pauldron: 'none', chest: 'bare', bulk: 0.9 },
  spearman: { skin: 0.32, armor: 0.18, trim: 0.5, cloth: 0.1, helm: 'crest', plume: 0.08, pauldron: 'L', chest: 'harness', bulk: 1 },
  gunner: { skin: 0.26, armor: 0.2, trim: 0.42, cloth: 0.07, helm: 'visor', pauldron: 'R', chest: 'plate', bulk: 1, glow: ACCENT.foe.core },   // visor lit in the colour of their shots
  rider: { skin: 0.3, armor: 0.14, trim: 0.5, cloth: 0.05, helm: 'skull', pauldron: 'none', chest: 'bare', bulk: 0.95 },
  champion: { skin: 0.2, armor: 0.05, trim: 0.7, cloth: 0.03, helm: 'tyrant', pauldron: 'spiked', chest: 'ribs', bulk: 1.38, cape: true },
};

const geoCache = new Map();
function partGeos(L) {
  const key = JSON.stringify(L);
  if (geoCache.has(key)) return geoCache.get(key);
  const b = L.bulk || 1;
  const G = {};
  // ---- torso (origin at the hips) ----
  let g = new Geo();
  g.box(0.42 * b, 0.14, 0.27, { p: [0, 0.02, 0], v: L.trim });
  g.box(0.36 * b, 0.26, 0.23, { p: [0, 0.2, 0], v: L.skin });
  g.box(0.5 * b, 0.3, 0.29, { p: [0, 0.46, 0], v: L.chest === 'plate' ? L.armor : L.skin });
  if (L.chest === 'plate') {
    g.box(0.54 * b, 0.1, 0.31, { p: [0, 0.6, 0], v: L.trim });
    g.box(0.06, 0.3, 0.31, { p: [0, 0.46, 0], v: L.trim });
  } else if (L.chest === 'ribs') {            // a cage of pale ribs over black plate
    g.box(0.52 * b, 0.34, 0.3, { p: [0, 0.47, 0], v: L.armor });
    g.box(0.07, 0.4, 0.05, { p: [0, 0.46, 0.15], v: 0.86 });
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
      g.box(0.24 * b, 0.045, 0.05, { p: [s * 0.14 * b, 0.36 + k * 0.105, 0.15], r: [0, 0, s * 0.3], v: 0.84 - k * 0.05 });
      g.box(0.05, 0.045, 0.3, { p: [s * 0.26 * b, 0.4 + k * 0.105, 0], v: 0.8 - k * 0.05 });
    }
    g.box(0.56 * b, 0.07, 0.32, { p: [0, 0.07, 0], v: L.trim });
    g.octa(0.085, { p: [0, 0.07, 0.17], s: [1, 1.5, 0.5], v: 0.9 });
  } else if (L.chest === 'harness') {
    g.box(0.1, 0.44, 0.31, { p: [0, 0.44, 0], r: [0, 0, 0.62], v: L.armor });
    g.box(0.1, 0.44, 0.31, { p: [0, 0.44, 0], r: [0, 0, -0.62], v: L.armor });
    g.cyl(0.09, 0.09, 0.33, 8, { p: [0, 0.44, 0], r: [PI / 2, 0, 0], v: L.trim });
  }
  g.box(0.26 * b, 0.42, 0.035, { p: [0, -0.2, 0.14], v: L.cloth });
  g.box(0.26 * b, 0.42, 0.035, { p: [0, -0.2, -0.14], v: L.cloth });
  for (const s of [-1, 1]) g.box(0.035, 0.3, 0.2, { p: [s * 0.21 * b, -0.14, 0], v: L.trim });
  g.cyl(0.07, 0.085, 0.1, 6, { p: [0, 0.65, 0], v: L.skin });
  if (L.cape) {
    if (L.helm === 'tyrant') {   // a ragged cloak, torn into strips
      g.box(0.6 * b, 0.4, 0.05, { p: [0, 0.4, -0.2], r: [0.1, 0, 0], v: L.cloth });
      [1.05, 0.7, 1.2, 0.85, 1.1].forEach((len, k) => g.box(0.12 * b, len, 0.04, { p: [(k - 2) * 0.12 * b, 0.56 - len / 2, -0.21 - len * 0.07], r: [0.14, 0, (k - 2) * -0.04], v: L.cloth + (k % 2) * 0.03 }));
    } else g.box(0.56 * b, 1.05, 0.05, { p: [0, 0.08, -0.2], r: [0.14, 0, 0], v: L.cloth });
  }
  G.torso = g.build();
  // ---- head (origin at the neck) ----
  g = new Geo();
  if (L.helm !== 'skull' && L.helm !== 'tyrant') g.sph(0.17, 7, 5, { p: [0, 0.2, 0], v: L.skin });
  switch (L.helm) {
    case 'crest':
      g.sph(0.2, 7, 5, { p: [0, 0.25, -0.01], s: [1, 0.86, 1.06], v: L.armor });
      g.box(0.3, 0.05, 0.04, { p: [0, 0.2, 0.18], v: 0.04 });
      for (const s of [-1, 1]) g.box(0.04, 0.16, 0.12, { p: [s * 0.17, 0.14, 0.08], v: L.armor });
      g.box(0.055, 0.2, 0.46, { p: [0, 0.48, -0.03], v: L.plume ?? L.trim });
      g.box(0.055, 0.14, 0.14, { p: [0, 0.4, 0.2], v: L.plume ?? L.trim });
      g.box(0.055, 0.26, 0.12, { p: [0, 0.36, -0.28], r: [0.5, 0, 0], v: L.plume ?? L.trim });
      break;
    case 'horned':
      g.cyl(0.2, 0.215, 0.3, 8, { p: [0, 0.2, 0], v: L.armor });
      g.sph(0.2, 7, 4, { p: [0, 0.33, 0], s: [1, 0.6, 1], v: L.armor });
      g.box(0.24, 0.04, 0.03, { p: [0, 0.22, 0.2], v: 2.0 });
      g.box(0.04, 0.2, 0.03, { p: [0, 0.14, 0.21], v: L.trim });
      for (const s of [-1, 1]) {
        g.seg([s * 0.18, 0.32, 0], [s * 0.36, 0.42, 0.04], 0.07, 0.05, 5, { v: L.trim });
        g.seg([s * 0.36, 0.42, 0.04], [s * 0.4, 0.68, 0.1], 0.05, 0.0, 5, { v: L.trim });
      }
      break;
    case 'tyrant': {             // a bone death-mask under a crown of crooked horns
      g.cyl(0.2, 0.22, 0.3, 8, { p: [0, 0.2, -0.01], v: L.armor });
      g.sph(0.2, 7, 4, { p: [0, 0.33, -0.01], s: [1, 0.62, 1], v: L.armor });
      g.box(0.27, 0.2, 0.05, { p: [0, 0.25, 0.19], v: 0.9 });                 // brow and cheeks
      g.box(0.17, 0.15, 0.05, { p: [0, 0.09, 0.185], v: 0.82 });              // long jaw
      for (let k = -2; k <= 2; k++) g.box(0.012, 0.11, 0.055, { p: [k * 0.034, 0.075, 0.19], v: 0.05 });   // teeth
      for (const s of [-1, 1]) {
        g.box(0.085, 0.07, 0.03, { p: [s * 0.068, 0.265, 0.205], r: [0, 0, s * -0.3], v: 0.0 });            // sockets
        g.box(0.03, 0.03, 0.02, { p: [s * 0.066, 0.262, 0.222], v: 3.0 });                                 // eyes
        g.sweep([[s * 0.17, 0.33, 0], [s * 0.4, 0.36, 0.03], [s * 0.58, 0.54, 0.07], [s * 0.56, 0.8, 0.04], [s * 0.42, 0.94, -0.06], [s * 0.3, 0.88, -0.12], [s * 0.31, 0.77, -0.1]],
          (t) => 0.075 * (1 - t) + 0.012, { sides: 5, v: [0.42, 0.95] });
        g.cone(0.04, 0.2, 4, { p: [s * 0.1, 0.5, 0.04], r: [0.2, 0, s * -0.25], v: 0.8 });
      }
      g.cone(0.045, 0.3, 4, { p: [0, 0.56, 0.02], r: [0.12, 0, 0], v: 0.86 });
      g.box(0.035, 0.16, 0.03, { p: [0, 0.4, 0.2], v: 0.86 });
      break;
    }
    case 'spike':
      g.sph(0.2, 7, 5, { p: [0, 0.25, 0], s: [1, 0.86, 1.04], v: L.armor });
      g.box(0.3, 0.045, 0.04, { p: [0, 0.2, 0.18], v: 2.0 });
      g.cone(0.07, 0.3, 5, { p: [0, 0.55, 0], v: L.trim });
      g.box(0.36, 0.04, 0.36, { p: [0, 0.3, 0], v: L.trim });
      break;
    case 'hood':
      g.cone(0.25, 0.44, 6, { p: [0, 0.32, -0.04], v: L.cloth });
      g.sph(0.15, 6, 4, { p: [0, 0.19, 0.07], v: 0.03 });
      for (const s of [-1, 1]) g.box(0.05, 0.025, 0.02, { p: [s * 0.065, 0.21, 0.215], v: 2.2 });
      break;
    case 'visor':
      g.sph(0.2, 7, 5, { p: [0, 0.24, 0], s: [1, 0.9, 1.05], v: L.armor });
      g.box(0.28, 0.075, 0.07, L.glow ? { p: [0, 0.21, 0.16], c: L.glow } : { p: [0, 0.21, 0.16], v: 2.1 });
      g.cyl(0.03, 0.03, 0.22, 5, { p: [0.19, 0.34, -0.05], v: L.trim });
      break;
    case 'skull':
      g.sph(0.175, 7, 5, { p: [0, 0.2, 0], v: 0.88 });
      for (const s of [-1, 1]) g.box(0.07, 0.06, 0.03, { p: [s * 0.07, 0.22, 0.165], v: 0.02 });
      g.box(0.13, 0.07, 0.08, { p: [0, 0.07, 0.11], v: 0.8 });
      for (let i = 0; i < 3; i++) g.cone(0.035, 0.24 + (i === 1 ? 0.1 : 0), 4, { p: [(i - 1) * 0.09, 0.44, -0.02], v: 0.7 });
      break;
    default:
      g.sph(0.175, 6, 4, { p: [0, 0.27, -0.03], s: [1, 0.7, 1], v: 0.08 });
  }
  G.head = g.build();
  // ---- arms ----
  for (const side of ['R', 'L']) {
    const hasP = L.pauldron === 'both' || L.pauldron === 'spiked' || L.pauldron === side;
    g = new Geo();
    g.seg([0, 0.02, 0], [0, -0.3, 0], 0.088 * b, 0.07 * b, 6, { v: L.skin });
    if (hasP) {
      g.sph(0.165 * b, 6, 4, { p: [0, 0.03, 0], s: [1.15, 0.82, 1.15], v: L.armor });
      g.cyl(0.17 * b, 0.17 * b, 0.03, 8, { p: [0, -0.04, 0], v: L.trim });
      if (L.pauldron === 'spiked') g.cone(0.07, 0.3, 4, { p: [(side === 'R' ? -1 : 1) * 0.06, 0.2, 0], v: L.trim });
    }
    G['upper' + side] = g.build();
    g = new Geo();
    g.seg([0, 0, 0], [0, -0.28, 0], 0.072 * b, 0.055 * b, 6, { v: L.skin });
    g.cyl(0.07 * b, 0.078 * b, 0.16, 6, { p: [0, -0.15, 0], v: L.armor });
    g.box(0.1 * b, 0.11, 0.1 * b, { p: [0, -0.33, 0], v: L.skin });
    G['fore' + side] = g.build();
  }
  // ---- legs ----
  g = new Geo();
  g.seg([0, 0.02, 0], [0, -0.45, 0], 0.115 * b, 0.085 * b, 6, { v: L.skin });
  G.thigh = g.build();
  g = new Geo();
  g.seg([0, 0, 0], [0, -0.44, 0], 0.085 * b, 0.06 * b, 6, { v: L.armor });
  g.sph(0.085 * b, 5, 4, { p: [0, 0, 0.02], v: L.trim });
  g.box(0.11 * b, 0.07, 0.25, { p: [0, -0.465, 0.05], v: 0.08 });
  G.shin = g.build();
  geoCache.set(key, G);
  return G;
}

const POSE_KEYS = ['hy', 'lean', 'twist', 'tilt', 'headX', 'headY', 'rSx', 'rSy', 'rSz', 'rEl', 'rWr', 'lSx', 'lSy', 'lSz', 'lEl',
  'rHip', 'rKnee', 'lHip', 'lKnee', 'rHipZ', 'lHipZ', 'tumX', 'tumY'];

export function makeHumanoid(lookName = 'player', scale = 1) {
  const L = typeof lookName === 'string' ? LOOKS[lookName] : lookName;
  const geos = partGeos(L), b = L.bulk || 1;
  const meshes = [];
  const mk = (geo) => { const m = new THREE.Mesh(geo, MAT.toon); m.castShadow = true; m.userData.sharedGeo = true; meshes.push(m); return m; };
  const grp = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

  const root = new THREE.Group();
  const sc = grp(root); sc.scale.setScalar(scale);
  const tumble = grp(sc, 0, HIP, 0);
  const pelvis = grp(tumble);
  const torso = grp(pelvis);
  torso.add(mk(geos.torso));
  const head = grp(torso, 0, 0.7, 0); head.add(mk(geos.head));
  const arm = (side) => {
    const sx = side === 'R' ? -1 : 1;
    const sh = grp(torso, sx * 0.31 * b, 0.55, 0); sh.rotation.order = 'YXZ';
    sh.add(mk(geos['upper' + side]));
    const el = grp(sh, 0, -0.3, 0); el.add(mk(geos['fore' + side]));
    const hand = grp(el, 0, -0.33, 0);
    return { sh, el, hand };
  };
  const armR = arm('R'), armL = arm('L');
  const leg = (side) => {
    const sx = side === 'R' ? -1 : 1;
    const hip = grp(pelvis, sx * 0.13 * b, 0, 0); hip.rotation.order = 'ZXY';
    hip.add(mk(geos.thigh));
    const kn = grp(hip, 0, -0.45, 0); kn.add(mk(geos.shin));
    return { hip, kn };
  };
  const legR = leg('R'), legL = leg('L');

  const cur = {}, tgt = {};
  for (const k of POSE_KEYS) cur[k] = tgt[k] = 0;

  const rig = {
    root, sc, tumble, pelvis, torso, head, armR, armL, legR, legL, meshes,
    hand: armR.hand, offhand: armL.el, scale,
    // animation inputs, set by the owner each frame
    anim: { action: 'idle', u: 0, variant: 0, moving: 0, phase: 0, armed: false, shield: false, twoHand: false, t: Math.random() * 10, snap: false },
    held: null, shieldMesh: null,
    setHeld(mesh) {
      if (rig.held) armR.hand.remove(rig.held);
      rig.held = mesh;
      if (mesh) armR.hand.add(mesh);
    },
    setShield(mesh) {
      if (rig.shieldMesh) armL.el.remove(rig.shieldMesh);
      rig.shieldMesh = mesh;
      if (mesh) { mesh.position.set(0.11, -0.17, 0.02); armL.el.add(mesh); }
    },
    update(dt, moveSpeed = 0) {
      const a = rig.anim;
      a.t += dt;
      a.phase += dt * (4.5 + moveSpeed * 1.25) * (a.moving > 0.05 ? 1 : 0);
      computePose(a, tgt);
      const k = a.snap ? 1000 : 26;
      for (const key of POSE_KEYS) cur[key] = key === 'tumX' ? tgt[key] : damp(cur[key], tgt[key], k, dt);
      a.snap = false;
      pelvis.position.y = cur.hy;
      tumble.rotation.x = cur.tumX; tumble.position.y = HIP + cur.tumY;
      torso.rotation.set(cur.lean, cur.twist, cur.tilt);
      head.rotation.set(cur.headX, cur.headY, 0);
      armR.sh.rotation.set(cur.rSx, cur.rSy, cur.rSz); armR.el.rotation.x = -cur.rEl; armR.hand.rotation.x = cur.rWr;
      armL.sh.rotation.set(cur.lSx, cur.lSy, cur.lSz); armL.el.rotation.x = -cur.lEl;
      legR.hip.rotation.set(cur.rHip, 0, cur.rHipZ); legR.kn.rotation.x = cur.rKnee;
      legL.hip.rotation.set(cur.lHip, 0, cur.lHipZ); legL.kn.rotation.x = cur.lKnee;
    },
    // world position of the weapon hand (for muzzle flashes, thrown items)
    handPos(out) { return armR.hand.getWorldPosition(out); },
  };
  return rig;
}

// windup fraction of each attack animation: owners map their telegraph onto [0, W]
export const WINDUP = { slash: 0.28, chop: 0.4, stab: 0.3, punch: 0.25, throw: 0.45, slam: 0.5, kick: 0.3 };
const seg = (u, a, b) => clamp01((u - a) / (b - a));

function computePose(a, P) {
  const m = a.moving, t = a.t, s = Math.sin(a.phase);
  // ---- locomotion base ----
  P.hy = -Math.abs(s) * 0.05 * m + Math.sin(t * 2.2) * 0.008 * (1 - m);
  P.lean = 0.17 * m; P.twist = s * 0.14 * m; P.tilt = 0; P.headX = -0.1 * m; P.headY = 0;
  P.rHip = -s * 0.88 * m; P.lHip = s * 0.88 * m;
  P.rKnee = (0.55 - 0.55 * Math.cos(a.phase - 0.9)) * 1.3 * m + 0.07;
  P.lKnee = (0.55 - 0.55 * Math.cos(a.phase + PI - 0.9)) * 1.3 * m + 0.07;
  P.rHipZ = -0.04; P.lHipZ = 0.04;
  P.tumX = 0; P.tumY = 0;
  if (a.armed) { P.rSx = -0.52 - s * 0.1 * m; P.rEl = 1.2; P.rWr = 0.25; P.rSy = 0.1; }
  else { P.rSx = s * 0.75 * m + 0.05; P.rEl = 0.3 + 0.65 * m; P.rWr = 0; P.rSy = 0; }
  P.rSz = -0.1;
  if (a.shield) { P.lSx = -0.75; P.lEl = 1.3; P.lSy = 0.5; P.lSz = 0.1; }
  else { P.lSx = -s * 0.75 * m + 0.05; P.lEl = 0.3 + 0.65 * m; P.lSy = 0; P.lSz = 0.1; }

  const u = a.u, dir = a.variant < 0 ? -1 : 1;
  switch (a.action) {
    case 'slash': {
      const w = smooth(seg(u, 0, 0.28)), st = smooth(seg(u, 0.28, 0.58)), rec = smooth(seg(u, 0.72, 1));
      let yaw = lerp(-0.3, -1.55, w); yaw = lerp(yaw, 1.3, st); yaw = lerp(yaw, 0.2, rec);
      P.rSx = -1.45; P.rSy = yaw * dir; P.rEl = lerp(0.9, 0.15, w); P.rWr = 1.3;
      P.twist = yaw * 0.5 * dir; P.lean = 0.12 + st * 0.12;
      P.lSx = 0.3; P.lEl = 0.8;
      break;
    }
    case 'chop': case 'slam': {
      const w = smooth(seg(u, 0, 0.4)), st = smooth(seg(u, 0.4, 0.58)), rec = smooth(seg(u, 0.8, 1));
      let sx = lerp(-0.6, -3.0, w); sx = lerp(sx, -0.5, st); sx = lerp(sx, -0.55, rec);
      P.rSx = sx; P.rEl = lerp(0.9, 0.3, w) * (1 - st) + 0.08; P.rWr = 0.95; P.rSy = 0.15;
      P.lean = lerp(0, -0.28, w); P.lean = lerp(P.lean, 0.55, st); P.lean = lerp(P.lean, 0.1, rec);
      if (a.twoHand || a.action === 'slam') { P.lSx = sx; P.lEl = P.rEl; P.lSy = -0.35; P.rSy = 0.35; }
      P.hy -= st * 0.12 * (1 - rec);
      break;
    }
    case 'stab': case 'punch': {
      const left = a.action === 'punch' && a.variant === 1;
      const w = smooth(seg(u, 0, 0.26)), st = smooth(seg(u, 0.26, 0.48)), rec = smooth(seg(u, 0.62, 1));
      let sx = lerp(-0.5, -0.75, w); sx = lerp(sx, -1.52, st); sx = lerp(sx, -0.6, rec);
      let el = lerp(1.2, 2.0, w); el = lerp(el, 0.05, st); el = lerp(el, 1.2, rec);
      const tw = lerp(0, -0.45, w) + st * 0.95 - rec * 0.5;
      if (left) { P.lSx = sx; P.lEl = el; P.twist = -tw; P.rSx = -0.6; P.rEl = 1.6; }
      else { P.rSx = sx; P.rEl = el; P.twist = tw; P.rWr = a.action === 'stab' ? 1.45 : 0.3; if (!a.shield) { P.lSx = -0.6; P.lEl = 1.6; } }
      P.lean = 0.14 + st * 0.2;
      break;
    }
    case 'throw': {
      const w = smooth(seg(u, 0, 0.45)), st = smooth(seg(u, 0.45, 0.62)), rec = smooth(seg(u, 0.75, 1));
      let sx = lerp(-0.6, -2.75, w); sx = lerp(sx, -1.0, st); sx = lerp(sx, -0.3, rec);
      P.rSx = sx; P.rEl = lerp(lerp(0.8, 1.5, w), 0.1, st); P.rWr = 1.35;
      P.twist = lerp(0, -0.6, w) + st * 1.1 - rec * 0.5; P.lean = lerp(0, -0.22, w) + st * 0.55 - rec * 0.3;
      P.lSx = lerp(-0.4, -1.3, w) * (1 - st); P.lEl = 0.4;
      break;
    }
    case 'shoot': case 'aim': {
      const kick = a.action === 'shoot' ? (1 - clamp01(u * 2.5)) * 0.35 : 0;
      P.rSx = -1.5 - kick; P.rSy = 0.12; P.rEl = 0.06; P.rWr = PI / 2 + kick;
      P.lSx = -1.25; P.lSy = -0.55; P.lEl = 0.75;
      P.lean = 0.08 - kick * 0.3; P.twist *= 0.3;
      break;
    }
    case 'block':
      P.lSx = -1.3; P.lEl = 1.2; P.lSy = 0.9; P.lean = 0.2; P.hy -= 0.08;
      break;
    case 'roll': {
      P.tumX = u * PI * 2; P.tumY = -0.4 * Math.sin(clamp01(u) * PI);
      P.hy = 0; P.lean = 1.0; P.headX = 0.6;
      P.rHip = P.lHip = -1.9; P.rKnee = P.lKnee = 2.25;
      P.rSx = P.lSx = -1.2; P.rEl = P.lEl = 2.0; P.rWr = 0.3;
      break;
    }
    case 'jump': {
      // u = -1 (rising) .. 1 (falling)
      const up = clamp01(-u), dn = clamp01(u);
      P.rHip = -0.9 * up - 0.25; P.lHip = -0.2 + 0.35 * up; P.rKnee = 1.3 * up + 0.3; P.lKnee = 0.5 + 0.5 * up;
      P.lean = 0.12 - dn * 0.1;
      P.lSx = -0.6 - 1.6 * dn; P.lSz = 0.5 + dn * 0.5; P.lEl = 0.3;
      if (!a.armed) { P.rSx = -0.6 - 1.6 * dn; P.rSz = -0.5 - dn * 0.5; P.rEl = 0.3; }
      break;
    }
    case 'plunge': // falling strike
      P.rSx = P.lSx = -2.9; P.rEl = P.lEl = 0.3; P.rWr = 0.6; P.lean = 0.4;
      P.rHip = P.lHip = -0.6; P.rKnee = P.lKnee = 1.3;
      break;
    case 'hit':
      P.lean = -0.4; P.headX = -0.4; P.rSx = 0.4; P.lSx = 0.4; P.rSz = -0.7; P.lSz = 0.7; P.rEl = 0.5; P.lEl = 0.5; P.hy -= 0.06;
      break;
    case 'stun':
      P.lean = 0.42; P.tilt = Math.sin(t * 5) * 0.16; P.headX = 0.5; P.headY = Math.sin(t * 3) * 0.5;
      P.rSx = P.lSx = 0.15; P.rEl = P.lEl = 0.3; P.rKnee = P.lKnee = 0.5; P.hy = -0.12; P.rWr = 0.1;
      break;
    case 'dead': {
      const k = 1 - (1 - clamp01(u * 1.6)) ** 2;
      P.tumX = -(PI / 2) * k * (a.variant < 0 ? -1 : 1); P.tumY = -0.72 * k; P.hy = 0;
      P.rSx = P.lSx = -0.4; P.rSz = -1.1 * k; P.lSz = 1.1 * k; P.rEl = P.lEl = 0.3;
      P.rHip = -0.2; P.lHip = 0.25; P.rKnee = 0.5 * k; P.lKnee = 0.2; P.headX = -0.3;
      break;
    }
    case 'ride':
      P.rHip = P.lHip = -1.35; P.rKnee = P.lKnee = 1.5; P.rHipZ = -0.75; P.lHipZ = 0.75; P.hy = 0; P.lean = 0.1;
      break;
    case 'cheer':
      P.rSx = P.lSx = -2.9 + Math.sin(t * 9) * 0.15; P.rSz = -0.4; P.lSz = 0.4; P.rEl = P.lEl = 0.25; P.rWr = 0.3;
      P.hy = Math.abs(Math.sin(t * 9)) * 0.08; P.lean = -0.1; P.headX = -0.3;
      break;
    case 'spin':
      P.rSx = -1.5; P.rSy = -0.9; P.rEl = 0.05; P.rWr = 1.4; P.lSx = -1.5; P.lSy = 0.9; P.lEl = 0.05; P.lean = 0.2; P.hy = -0.08;
      P.rKnee = P.lKnee = 0.5; P.rHipZ = -0.3; P.lHipZ = 0.3;
      break;
    case 'charge':
      P.lean = 0.62; P.headX = -0.5; P.rSx = -0.4; P.rSy = 0.4; P.rEl = 0.9; P.rWr = 1.2; P.lSx = -1.1; P.lEl = 1.4; P.lSy = 0.6;
      break;
    case 'roar': {
      const k = Math.sin(clamp01(u) * PI);
      P.lean = -0.38 * k; P.headX = -0.6 * k; P.rSx = -0.5 - 0.6 * k; P.lSx = -0.5 - 0.6 * k; P.rSz = -1.2 * k; P.lSz = 1.2 * k; P.rEl = P.lEl = 0.9; P.rWr = 0.6;
      P.rHipZ = -0.25; P.lHipZ = 0.25; P.rKnee = P.lKnee = 0.35; P.hy = -0.06;
      break;
    }
    case 'kick': {
      const w = smooth(seg(u, 0, 0.3)), st = smooth(seg(u, 0.3, 0.5)), rec = smooth(seg(u, 0.65, 1));
      P.rHip = lerp(lerp(0, 0.5, w), -1.6, st) * (1 - rec); P.rKnee = lerp(lerp(0.1, 1.6, w), 0.05, st) * (1 - rec) + 0.07;
      P.lean = -0.25 * st * (1 - rec); P.lSx = -0.8; P.lEl = 1.2;
      break;
    }
    default: break;
  }
}
