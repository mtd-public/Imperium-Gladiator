// The arena set: a gothic cathedral-colosseum on a void-borne hull.
// Tall architecture stands only on the far (up-screen) side so the isometric
// camera always has a clear view of the pit; the near side is a low iron fence.

import { THREE, Geo, MAT, gfx, tint, archShape, archFrameShape, glowSprite, firelit } from '../core/gfx.js';
import { Lights, Bits, SPARK, standingFire } from '../core/sprites.js';
import { ARENA_R as R, WALL_T, FAR_ANG, PIT_DEPTH, ACCENT, RAMP } from '../config.js';
import { TAU, makeRng, damp, clamp01 } from '../core/util.js';
import { makeFloorTexture, makeSandTexture, makeBannerTexture, HATCHES } from './floortex.js';

const SEG = 48, DTH = TAU / SEG, FAR_B = 30; // boundary index that points up-screen
const pol = (th, r) => [Math.cos(th) * r, Math.sin(th) * r];
const yawIn = (th) => Math.atan2(-Math.cos(th), -Math.sin(th)); // local +Z faces the pit centre
const kOf = (i) => { const d = Math.abs(i - FAR_B); return Math.min(d, SEG - d); }; // distance (in segments) from far axis
const WALL_H = 4.6;
const wallH = (k) => (k <= 10.6 ? WALL_H : k <= 11.6 ? 3.7 : k <= 12.6 ? 2.8 : k <= 13.6 ? 1.9 : k <= 14.6 ? 1.2 : 0.55);

const GATE_BOUNDS = [27, 33, 21, 39];           // gatehouses sit on these segment boundaries
const GATE_SEGS = new Set(GATE_BOUNDS.flatMap((b) => [b - 1, b]));
const STAND_K = 10;                              // stands cover |k| <= this

export function buildArena() {
  const A = {
    group: new THREE.Group(), floorGroup: new THREE.Group(),
    gates: [], hatches: [], pyres: [], flames: [], banners: [], glowSpots: [],
    floorY: 0, floorTarget: 0, t: 0,
    watch: { x: 0, z: 0 },       // what the Eye is looking at
    eyeOpen: 1, eyeWide: 0, blinkT: 4,
  };
  gfx.scene.add(A.group);
  A.group.add(A.floorGroup);
  buildFloor(A);
  buildWall(A);
  buildStands(A);
  buildSpires(A);
  buildEye(A);
  buildMonuments(A);
  buildHull(A);
  buildFlames(A);
  for (const h of HATCHES) { const [x, z] = pol(h.ang, h.r); A.hatches.push({ x, z, ang: h.ang }); }

  A.setFloor = (lowered) => { A.floorTarget = lowered ? -PIT_DEPTH : 0; };
  A.setVariant = (name) => {
    if (A.variant === name || !A.floorTex[name]) return;
    A.variant = name;
    A.floorMat.map = A.floorTex[name];
    A.floorMat.needsUpdate = true;
  };
  A.setPyres = (on) => { A.pyresOn = on; };
  A.update = (dt, realDt) => updateArena(A, dt, realDt);
  return A;
}

// ------------------------------------------------------------------ floor
function buildFloor(A) {
  const size = gfx.quality === 'low' ? 1024 : 2048;
  const aniso = Math.min(8, gfx.renderer.capabilities.getMaxAnisotropy());
  A.floorTex = { stone: makeFloorTexture(size), sand: makeSandTexture(size) };
  for (const k in A.floorTex) A.floorTex[k].anisotropy = aniso;
  A.variant = 'stone';
  const mat = new THREE.MeshToonMaterial({ map: A.floorTex.stone, gradientMap: MAT.gradient });
  mat.onBeforeCompile = firelit;
  const floor = new THREE.Mesh(new THREE.CircleGeometry(R, 96), mat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  A.floor = floor; A.floorMat = mat;
  A.floorGroup.add(floor);

  // Four pyres standing in the pit: cover, landmarks and light.
  const g = new Geo();
  for (let i = 0; i < 4; i++) {
    const th = FAR_ANG + Math.PI / 4 + i * (Math.PI / 2);
    const [x, z] = pol(th, 12.2);
    A.pyres.push({ x, z, r: 1.05 });
    g.at([x, 0, z], [0, yawIn(th) + Math.PI / 4, 0], (g) => {
      g.box(2.1, 0.35, 2.1, { p: [0, 0.175, 0], v: 0.4 });
      g.box(1.65, 0.35, 1.65, { p: [0, 0.525, 0], v: 0.5 });
      g.cyl(0.42, 0.66, 2.1, 4, { p: [0, 1.75, 0], r: [0, Math.PI / 4, 0], v: [0.2, 0.44] });
      for (let k = 0; k < 4; k++) { // glowing rune slits
        const a = k * (Math.PI / 2);
        g.box(0.09, 1.1, 0.05, { p: [Math.sin(a) * 0.4, 1.8, Math.cos(a) * 0.4], r: [0, a, 0], c: [ACCENT.fire.deep, ACCENT.fire.core] });
      }
      g.cyl(0.95, 0.5, 0.45, 8, { p: [0, 3.0, 0], v: 0.55 });
      g.cyl(0.8, 0.8, 0.1, 8, { p: [0, 3.2, 0], v: 0.05 });
      for (let k = 0; k < 4; k++) { // corner spikes
        const a = k * (Math.PI / 2) + Math.PI / 4;
        g.cone(0.12, 0.7, 4, { p: [Math.sin(a) * 0.95, 3.35, Math.cos(a) * 0.95], v: 0.7 });
      }
    });
    A.flames.push({ x, y: 3.35, z, s: 1.25, parent: 'floor' });
  }
  A.pyreMesh = g.mesh();
  A.pyreGroup = new THREE.Group();
  A.pyreGroup.add(A.pyreMesh);
  A.floorGroup.add(A.pyreGroup);
  A.pyresOn = true; A.pyreY = 0;
  // the Eye's gaze: a faint pool of light that follows whoever it watches
  const gaze = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), MAT.glow(0.13));
  gaze.rotation.x = -Math.PI / 2; gaze.scale.setScalar(11); gaze.position.y = 0.06; gaze.renderOrder = 1;
  A.gaze = gaze;
  gfx.scene.add(gaze);
}

// ------------------------------------------------------------------ pit wall + gates
// Deliberately plain: one dark band of wall, a pale cornice, a few braziers.
function buildWall(A) {
  const g = new Geo();
  const wIn = 2 * R * Math.tan(DTH / 2);
  const wOut = 2 * (R + WALL_T) * Math.tan(DTH / 2) + 0.04;

  for (let i = 0; i < SEG; i++) {
    if (GATE_SEGS.has(i)) continue;
    const k = kOf(i + 0.5), h = wallH(k);
    const th = (i + 0.5) * DTH;
    const [x, z] = pol(th, R + WALL_T / 2);
    g.at([x, 0, z], [0, yawIn(th), 0], (g) => {
      const zf = WALL_T / 2; // inner face
      if (h < 1) {
        // near side: low kerb + see-through iron fence
        g.box(wOut, h, WALL_T, { p: [0, h / 2, 0], v: [0.2, 0.34] });
        g.box(wOut, 0.12, WALL_T + 0.2, { p: [0, h, 0], v: 0.46 });
        for (let s = -1; s <= 1; s++) g.cyl(0.04, 0.04, 1.3, 5, { p: [s * 0.8, h + 0.65, zf - 0.3], v: 0.06 });
        g.box(wIn, 0.06, 0.06, { p: [0, h + 1.0, zf - 0.3], v: 0.06 });
        g.box(0.26, 1.5, 0.26, { p: [-wIn / 2, h + 0.75, zf - 0.3], v: [0.22, 0.4] });
        g.cone(0.2, 0.5, 4, { p: [-wIn / 2, h + 1.75, zf - 0.3], r: [0, Math.PI / 4, 0], v: 0.6 });
        return;
      }
      g.box(wOut, h, WALL_T, { p: [0, h / 2, 0], v: [0.07, 0.24] });
      g.box(wOut + 0.04, 0.28, WALL_T + 0.5, { p: [0, h + 0.14, 0], v: 0.42 });     // cornice
      if (i % 3 === 0 && i !== FAR_B && h >= 2.5) { // a brazier on a plain corbel
        g.box(0.5, 0.5, 0.5, { p: [-wIn / 2, h + 0.5, zf + 0.1], v: 0.3 });
        g.cyl(0.5, 0.26, 0.36, 6, { p: [-wIn / 2, h + 0.9, zf + 0.1], v: 0.6 });
        const [fx, fz] = pol(i * DTH, R - 0.1);
        A.flames.push({ x: fx, y: h + 1.14, z: fz, s: 0.85 });
      }
    });
  }

  // Gatehouses: a blunt block, a pale arch, and two tusks curving in over the gate.
  const gateFrame = archFrameShape(3.0, 2.3, 0.4, 1);
  const gateHole = archShape(3.0, 2.3, 1);
  const rng = makeRng(7);
  for (const b of GATE_BOUNDS) {
    const th = b * DTH, yaw = yawIn(th);
    const [x, z] = pol(th, R + WALL_T / 2 - 0.1);
    const zf = 2.0; // front face (toward pit) in local z
    g.at([x, 0, z], [0, yaw, 0], (g) => {
      g.box(5.7, 6.6, WALL_T + 1.0, { p: [0, 3.3, 0.2], v: [0.08, 0.26] });
      g.extrude(gateFrame, 0.36, { p: [0, 0, zf - 0.02], v: 0.56 }, 'gateF');
      g.extrude(gateHole, 0.05, { p: [0, 0, zf], v: 0.02 }, 'gateH');
      g.box(6.1, 0.34, WALL_T + 1.5, { p: [0, 6.77, 0.2], v: 0.42 });
      g.octa(0.3, { p: [0, 5.75, zf + 0.1], s: [1, 1.5, 0.4], v: 2.0 });  // a single watching lamp
      for (const s of [-1, 1]) {
        const T = crookPath(rng, { x0: s * 3.35, y0: 0, z0: 1.5, th0: s * 0.22, len: 8.2, n: 8, lean: -s * 0.75, kink: 0.03, dir: -s, turns: 0.5, curlR: 1.7 });
        g.sweep(T.pts, (t, i) => (0.86 * Math.pow(1 - T.L[i] / T.tot, 0.8) + 0.03) * (i % 2 ? 1.08 : 0.94), { sides: 6, v: (t, i) => (i % 2 ? 0.3 : 0.1), capA: true });
      }
    });
    // Portcullis: separate mesh so it can sink into the floor when the gate opens.
    const pg = new Geo();
    const topAt = (px) => 2.3 + Math.sqrt(Math.max(0, 9 - (Math.abs(px) + 1.5) ** 2)) - 0.04;
    for (let s = -3; s <= 3; s++) {
      const px = s * 0.4, ht = topAt(px);
      pg.cyl(0.055, 0.055, ht, 5, { p: [px, ht / 2, 0], v: 0.36 });
    }
    for (const y of [0.7, 1.55, 2.4, 3.3, 4.1]) {
      const hw = y <= 2.3 ? 1.5 : Math.sqrt(Math.max(0, 9 - (y - 2.3) ** 2)) - 1.5;
      if (hw > 0.1) pg.box(hw * 2, 0.085, 0.085, { p: [0, y, 0], v: 0.36 });
    }
    const pm = pg.mesh();
    const [px, pz] = pol(th, R + WALL_T / 2 - 0.1 - (zf + 0.1));
    pm.position.set(px, 0, pz); pm.rotation.y = yaw;
    A.group.add(pm);
    const [sx, sz] = pol(th, R - 3.2);
    const [ix, iz] = pol(th, R + 0.7);
    A.gates.push({ ang: th, c: Math.cos(th), s: Math.sin(th), x: sx, z: sz, ix, iz, mesh: pm, open: 0, target: 0 });
  }

  A.wallMesh = g.mesh();
  A.group.add(A.wallMesh);
}

// ------------------------------------------------------------------ stands
// Three plain tiers and a dark parapet. The spectators themselves are built
// and animated by crowd.js from the spots collected here.
function buildStands(A) {
  const g = new Geo();
  const tiers = [];
  for (let j = 0; j < 3; j++) tiers.push({ rIn: R + WALL_T + j * 2.3, top: WALL_H + 0.8 + j * 1.45 });
  const spots = [];
  const rng = makeRng(11);
  for (let i = 0; i < SEG; i++) {
    const k = kOf(i + 0.5);
    if (k > STAND_K) continue;
    const th = (i + 0.5) * DTH;
    tiers.forEach((t, j) => {
      const rOut = t.rIn + 2.3, w = 2 * rOut * Math.tan(DTH / 2) + 0.04;
      const [x, z] = pol(th, t.rIn + 1.15);
      g.at([x, 0, z], [0, yawIn(th), 0], (g) => {
        g.box(w, t.top, 2.3, { p: [0, t.top / 2, 0], v: [0.05, 0.17] });
        g.box(w, 0.16, 0.22, { p: [0, t.top + 0.02, 1.08], v: 0.34 });
      });
      const royal = (i === FAR_B - 1 || i === FAR_B) && j < 2;
      const gate = GATE_SEGS.has(i) && j === 0;
      if (royal || gate) return;
      const n = 4 + j;
      for (let row = 0; row < 2; row++) for (let c = 0; c < n; c++) {
        const rr = t.rIn + 0.55 + row * 1.0 + rng.range(-0.12, 0.12);
        const a = th + ((c + 0.5) / n - 0.5) * DTH * 0.96 + rng.range(-0.01, 0.01);
        const [px, pz] = pol(a, rr);
        spots.push({ x: px, y: t.top + row * 0.12, z: pz, ang: a, yaw: yawIn(a) + rng.range(-0.25, 0.25), s: rng.range(0.9, 1.2), ph: rng() * TAU, tone: rng.range(0.6, 1.4), tier: j, e: rng.range(0.55, 1.25), kind: rng.int(0, 2), style: rng.int(0, 3) });
      }
    });
    // parapet behind the top tier
    const rB = R + WALL_T + 6.9 + 0.3, wB = 2 * (rB + 0.3) * Math.tan(DTH / 2) + 0.04;
    const [bx, bz] = pol(th, rB);
    g.at([bx, 0, bz], [0, yawIn(th), 0], (g) => g.box(wB, 11.6, 1.4, { p: [0, 5.8, -0.4], v: [0.03, 0.13] }));
  }
  A.standsMesh = g.mesh();
  A.group.add(A.standsMesh);
  A.crowdSpots = spots;
}

// ------------------------------------------------------------------ the black spires
// Crooked towers that kink as they climb and wind into a spiral at the tip,
// standing against a pale moon. Beneath them a cage of ribs arches over the
// stands. Spire paths are authored in a screen-aligned frame (+X screen right,
// +Y up, +Z toward the camera) so every curl reads in silhouette.
const SCREEN_YAW = Math.PI / 4;

// o: x0,y0,z0 start; th0 start heading (rad from vertical, + = toward +X); len trunk length; n trunk segments;
//    lean (heading drift over the trunk); kink (amplitude) and kinks (count); dir (+1 curls toward +X), turns, curlR
function crookPath(rng, o) {
  const pts = [], n = o.n ?? 16, ph = rng() * TAU, step = o.len / n;
  let x = o.x0 ?? 0, y = o.y0 ?? 0, z = o.z0 ?? 0, th = o.th0 ?? 0;
  pts.push([x, y, z]);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    th = (o.th0 ?? 0) + (o.lean ?? 0) * t + Math.sin(t * Math.PI * (o.kinks ?? 2.4) + ph) * (o.kink ?? 0.1) * (0.35 + t);
    x += Math.sin(th) * step; y += Math.cos(th) * step; z += Math.sin(t * 5 + ph) * step * 0.05;
    pts.push([x, y, z]);
  }
  const trunkN = pts.length;
  // crozier: the radius of curvature shrinks geometrically, so the tip winds into a spiral
  const dth = 0.36, m = Math.ceil(((o.turns ?? 1.3) * TAU) / dth), decay = Math.pow(0.1, 1 / m);
  let rho = o.curlR ?? 5;
  for (let i = 0; i < m; i++) {
    th += (o.dir ?? 1) * dth;
    const ds = rho * dth;
    x += Math.sin(th) * ds; y += Math.cos(th) * ds; z += 0.05 * ds;
    pts.push([x, y, z]);
    rho *= decay;
  }
  const L = [0];
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
  return { pts, trunkN, L, tot: L[L.length - 1] };
}

// One crooked spire at the local origin. o: side (+1 = right of the axis), H, w, lean, curl (+1 toward the axis), turns, curlR, windows, shoots
function spire(g, rng, o) {
  const s = o.side ?? 1, y0 = o.y0 ?? -3;
  const P = crookPath(rng, {
    x0: o.x0 ?? 0, y0, z0: o.z0 ?? 0, th0: o.th0 ?? 0, len: o.H - y0, n: Math.max(8, Math.round(o.H / 3)),
    lean: -s * (o.lean ?? 0.1), kink: o.kink ?? 0.1, kinks: o.kinks ?? 2.4, dir: -s * (o.curl ?? 1), turns: o.turns ?? 1.3, curlR: o.curlR ?? 5,
  });
  const { pts, trunkN, L, tot } = P;
  const rad = (i) => o.w * (0.04 + 0.96 * Math.pow(1 - L[i] / tot, 1.15)) + o.w * 0.6 * Math.pow(Math.max(0, 1 - L[i] / 10), 2);
  g.sweep(pts, (t, i) => rad(i) * (i < trunkN && i % 2 ? 1.06 : 1), { sides: 6, v: (t, i) => 0.015 + 0.085 * (L[i] / tot) });
  for (let i = 2; i < trunkN - 1; i += 3) { // vertebral collars
    const a = pts[i - 1], b = pts[i + 1], p = pts[i], r = rad(i) * 1.2 + 0.05;
    let dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]; const dl = Math.hypot(dx, dy, dz); dx /= dl; dy /= dl; dz /= dl;
    const h = 0.2 + r * 0.1;
    g.seg([p[0] - dx * h, p[1] - dy * h, p[2] - dz * h], [p[0] + dx * h, p[1] + dy * h, p[2] + dz * h], r, r * 0.96, 6, { v: 0.16 });
  }
  if (o.windows) { // crooked lit slits on the face turned to the pit
    for (let i = 3; i < trunkN - 3; i++) {
      const r = rad(i);
      if (r < 0.8 || !rng.chance(o.windows)) continue;
      const a = pts[i], b = pts[i + 1], n = rng.chance(0.4) ? 2 : 1;
      for (let j = 0; j < n; j++) {
        g.box(rng.range(0.16, 0.26), rng.range(0.7, 1.5), 0.1, {
          p: [(a[0] + b[0]) / 2 + (n === 2 ? (j - 0.5) * r * 0.7 : rng.range(-0.3, 0.3) * r), (a[1] + b[1]) / 2 + rng.range(-0.4, 0.4), (a[2] + b[2]) / 2 + r * 0.875],
          r: [0, 0, rng.range(-0.3, 0.3)], v: rng.range(1.25, 1.8),
        });
      }
    }
  }
  for (let k = 0; k < (o.shoots ?? 0); k++) { // fiddlehead offshoots
    const i = Math.floor(trunkN * rng.range(0.3, 0.72)), p = pts[i], sd = k % 2 ? s : -s, sc = o.w / 2.4, r0 = rad(i);
    const Q = crookPath(rng, { x0: p[0] + sd * r0 * 0.6, y0: p[1], z0: p[2], th0: sd * rng.range(0.75, 1.15), len: rng.range(3, 5.5) * sc, n: 5, lean: -sd * 0.35, kink: 0.04, dir: -sd, turns: rng.range(1.2, 1.6), curlR: rng.range(1.5, 2.3) * sc });
    g.sweep(Q.pts, (t, j) => r0 * 0.42 * Math.pow(1 - Q.L[j] / Q.tot, 0.9) + 0.03, { sides: 5, v: 0.05 });
  }
  return P;
}

// A rib of the cage, in the wall frame (+X tangent, +Z toward the pit).
function rib(g, len, w, toAxis, amount) {
  const pts = [], n = 16, ds = len / n;
  let x = 0, y = 10.4, z = -0.4, pitch = -0.24, yawA = 0;
  pts.push([x, y, z]);
  for (let i = 0; i < n; i++) {
    const t = (i + 1) / n;
    x += Math.sin(yawA) * Math.cos(pitch) * ds * toAxis; y += Math.cos(yawA) * Math.cos(pitch) * ds; z += Math.sin(pitch) * ds;
    pts.push([x, y, z]);
    pitch += (1.3 / n) * (0.4 + 1.2 * t);   // bends in over the stands
    yawA += (amount / n) * (0.3 + 1.4 * t); // and toward the Eye
  }
  g.sweep(pts, (t, i) => (w * Math.pow(1 - t, 0.8) + 0.05) * (i % 2 ? 1.16 : 0.9), { sides: 6, v: (t, i) => (i % 2 ? 0.2 : 0.045) });
  g.cyl(w * 1.45, w * 1.9, 1.7, 6, { p: [0, 11.2, -0.35], v: [0.05, 0.22] });
}

function buildSpires(A) {
  const g = new Geo();
  const rng = makeRng(31);
  // [k (segments off the far axis), r, H, w, lean, curl, turns, curlR, windows]
  const crown = [
    [2.25, 43.5, 70, 2.5, 0.04, -1, 1.25, 7.0, 0.3],
    [3.6, 37.6, 44, 2.6, 0.12, 1, 1.5, 4.8, 0.35],
    [4.9, 43.0, 57, 2.3, 0.15, 1, 1.2, 6.4, 0.25],
    [6.3, 37.2, 34, 2.4, 0.2, -1, 1.6, 4.0, 0.3],
    [7.9, 41.2, 45, 2.1, 0.26, 1, 1.3, 5.4, 0.2],
    [10.2, 36.6, 25, 2.0, 0.3, 1, 1.7, 3.4, 0.25],
  ];
  for (const s of [-1, 1]) for (const [k, r, H, w, lean, curl, turns, curlR, win] of crown) {
    const [x, z] = pol((FAR_B + s * k) * DTH, r);
    g.at([x, 0, z], [0, SCREEN_YAW, 0], (g) => spire(g, rng, {
      side: s, H: H + rng.range(-2.5, 2.5), w, lean, curl, turns: turns + rng.range(-0.1, 0.1), curlR, windows: win, shoots: H > 40 ? 2 : 1,
    }));
  }
  const m = g.mesh(MAT.toon, false);
  A.spireMesh = m;
  A.group.add(m);

  // the rib cage over the stands
  const rg = new Geo();
  for (const s of [-1, 1]) for (const k of [2.5, 4, 5.5, 7, 8.5, 10]) {
    const th = (FAR_B + s * k) * DTH, [x, z] = pol(th, 31.7);
    rg.at([x, 0, z], [0, yawIn(th), 0], (g) => rib(g, 25 - k * 1.0, 0.95 - k * 0.03, -s, 0.35 + k * 0.05));
  }
  // a ribbed hose along the crest of the stands ties the rib roots together
  const hose = [];
  for (let i = 0; i <= 84; i++) { const th = (FAR_B - 10.6 + (21.2 * i) / 84) * DTH; const [x, z] = pol(th, 31.5); hose.push([x, 11.95, z]); }
  rg.sweep(hose, (t, i) => (i % 2 ? 0.62 : 0.44), { sides: 6, v: (t, i) => (i % 2 ? 0.22 : 0.05), capA: true, capB: true });
  const ribs = rg.mesh();
  ribs.receiveShadow = false;
  A.ribMesh = ribs;
  A.group.add(ribs);

  buildMoon(A);
  for (const [sr, su, size, o] of [[30, 46, 120, 0.085], [-44, 30, 90, 0.05], [2, 78, 120, 0.06]]) {
    const gl = glowSprite(size, o), q = gfx.camera.quaternion;
    gl.position.set(0, 0, 0)
      .addScaledVector(new THREE.Vector3(1, 0, 0).applyQuaternion(q), sr)
      .addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(q), su)
      .addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(q), 200);
    gl.renderOrder = -4;
    A.group.add(gl);
  }
}

// A huge pale moon hangs behind the crown so the black reads as black.
function buildMoon(A) {
  const S = 512, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const c = cv.getContext('2d'), rng = makeRng(404);
  c.beginPath(); c.arc(S / 2, S / 2, S / 2 - 2, 0, TAU); c.clip();
  const base = c.createRadialGradient(S * 0.36, S * 0.34, S * 0.05, S * 0.5, S * 0.5, S * 0.62);
  base.addColorStop(0, '#cfcfcf'); base.addColorStop(0.55, '#a3a3a3'); base.addColorStop(1, '#5a5a5a');
  c.fillStyle = base; c.fillRect(0, 0, S, S);
  for (let i = 0; i < 9; i++) { // maria
    const x = rng.range(0.15, 0.85) * S, y = rng.range(0.15, 0.85) * S, r = rng.range(0.07, 0.2) * S;
    const gr = c.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(40,40,40,0.34)'); gr.addColorStop(1, 'rgba(40,40,40,0)');
    c.fillStyle = gr; c.beginPath(); c.ellipse(x, y, r, r * rng.range(0.6, 1), rng() * 3, 0, TAU); c.fill();
  }
  for (let i = 0; i < 46; i++) { // craters
    const x = rng() * S, y = rng() * S, r = rng.range(3, 20) * (rng.chance(0.15) ? 2 : 1);
    c.fillStyle = 'rgba(30,30,30,0.22)'; c.beginPath(); c.arc(x + r * 0.14, y + r * 0.14, r, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(235,235,235,0.3)'; c.lineWidth = Math.max(1, r * 0.14);
    c.beginPath(); c.arc(x, y, r, Math.PI * 0.85, Math.PI * 1.75); c.stroke();
  }
  // terminator: the lower right falls into shadow
  const sh = c.createRadialGradient(S * 0.24, S * 0.22, S * 0.42, S * 0.3, S * 0.28, S * 0.86);
  sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.9)');
  c.fillStyle = sh; c.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const q = gfx.camera.quaternion;
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(q), up = new THREE.Vector3(0, 1, 0).applyQuaternion(q), fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
  const moon = new THREE.Mesh(new THREE.CircleGeometry(27, 64), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
  moon.position.set(0, 0, 0).addScaledVector(right, -21).addScaledVector(up, 66).addScaledVector(fwd, 228);
  moon.quaternion.copy(q);
  moon.renderOrder = -3;
  A.group.add(moon);
  const halo = glowSprite(120, 0.16);
  halo.position.copy(moon.position).addScaledVector(fwd, 2);
  halo.renderOrder = -4;
  A.group.add(halo);
  A.moon = moon;
}

// ------------------------------------------------------------------ the Eye
// The central tower carries the all-seeing eye of the Imperium between two
// spiralling horns. The iris is a separate mesh so it can follow the gladiator.
function lensShape(W, Hh) {
  const rho = (W * W / 4 + (Hh / 2) ** 2) / Hh, cy = rho - Hh / 2, a = Math.atan2(cy, W / 2);
  const s = new THREE.Shape();
  s.moveTo(W / 2, 0);
  s.absarc(0, -cy, rho, a, Math.PI - a, false);
  s.absarc(0, cy, rho, Math.PI + a, TAU - a, false);
  return s;
}
function buildEye(A) {
  const g = new Geo();
  const th = FAR_ANG, yaw = yawIn(th), R0 = 40.5;
  const [x, z] = pol(th, R0);
  const EY = 47, W = 12, Hh = 5.6, y0 = -4, TOP = 42;
  const zf = 1.3;
  const rng = makeRng(77);
  const trunkR = (y) => 2.7 + 7.6 * Math.pow(Math.max(0, 1 - (y - y0) / (TOP - y0)), 1.7);
  g.at([x, 0, z], [0, yaw, 0], (g) => {
    // the neck: a ribbed trachea, wound with two hoses
    const tp = [], NT = 34;
    for (let i = 0; i <= NT; i++) tp.push([0, y0 + (TOP - y0) * (i / NT), 0]);
    g.sweep(tp, (t, i) => trunkR(tp[i][1]) * (i % 2 ? 1.0 : 0.88), { sides: 10, v: (t, i) => (i % 2 ? 0.15 : 0.02) });
    for (const s of [-1, 1]) {
      const hp = [];
      for (let i = 0; i <= 44; i++) {
        const t = i / 44, y = y0 + 3 + (TOP - 1 - y0 - 3) * t, a = s * t * 2.5 * Math.PI + (s > 0 ? 0.4 : Math.PI - 0.4);
        const rr = trunkR(y) + 0.45;
        hp.push([Math.cos(a) * rr, y, Math.sin(a) * rr]);
      }
      g.sweep(hp, (t, i) => (0.7 - 0.3 * t) * (i % 2 ? 1 : 0.8), { sides: 5, v: (t, i) => (i % 2 ? 0.2 : 0.07) });
    }
    for (let y = 8; y < TOP - 4; y += 2.35) g.box(0.5, 0.2, 0.16, { p: [0, y, trunkR(y) * 0.98], v: 1.8 }); // lit nodes down the throat
    for (const s of [-1, 1]) { // crooked spires fused to the tower's flanks
      spire(g, rng, { side: s, x0: s * 10.6, z0: -0.5, y0, H: 42, w: 2.7, lean: 0.1, curl: -1, turns: 1.35, curlR: 4.6, windows: 0.3, shoots: 1 });
      spire(g, rng, { side: s, x0: s * 16.6, z0: 1.2, y0, H: 26, w: 2.2, lean: 0.06, curl: 1, turns: 1.6, curlR: 3.4, windows: 0.3, shoots: 1 });
    }
    // an elongated cranium sweeps back from the brow
    const cp = [];
    for (let i = 0; i <= 10; i++) { const t = i / 10; cp.push([0, EY + 1.5 + t * 9 - t * t * 3, zf - 2.2 - t * 12]); }
    g.sweep(cp, (t) => 6.4 * Math.sin(Math.min(1, 0.25 + t * 1.5) * Math.PI / 2) * Math.pow(1 - t, 0.55) + 0.15, { sides: 8, flat: [1.3, 0.72], v: [0.02, 0.1], capA: true });
    // the head: a dark plate with a lens-shaped socket
    const mask = new THREE.Shape();
    mask.moveTo(-8.2, -5.1); mask.lineTo(-9.8, 0); mask.lineTo(-8.2, 5.1); mask.lineTo(8.2, 5.1); mask.lineTo(9.8, 0); mask.lineTo(8.2, -5.1); mask.lineTo(-8.2, -5.1);
    const back = new THREE.Shape(mask.getPoints());
    mask.holes.push(lensShape(W, Hh));
    g.extrude(back, 2.0, { p: [0, EY, zf - 2.5], v: 0.02 });
    g.extrude(mask, 0.5, { p: [0, EY, zf - 0.5], v: 0.035 });
    const rim = lensShape(W + 1.0, Hh + 1.0); rim.holes.push(lensShape(W, Hh));
    g.extrude(rim, 0.16, { p: [0, EY, zf - 0.04], v: 0.5 });
    const rim2 = lensShape(W + 2.6, Hh + 2.4); rim2.holes.push(lensShape(W + 1.7, Hh + 1.6));
    g.extrude(rim2, 0.1, { p: [0, EY, zf - 0.02], v: 0.16 });
    for (let i = 0; i < 26; i++) { // sinew fanning out from the socket
      const a = (i / 26) * TAU, c = Math.cos(a), s2 = Math.sin(a);
      const r0x = (W / 2 + 1.5) * c, r0y = (Hh / 2 + 1.4) * s2, ext = 1.0 + Math.abs(c) * 1.6;
      g.seg([r0x, EY + r0y, zf + 0.03], [r0x + c * ext, EY + r0y + s2 * ext * 0.8, zf + 0.03], 0.13, 0.05, 4, { v: 0.15 });
    }
    for (const s of [-1, 1]) {
      // the great horns bow outward, then spiral in over the eye
      const Hn = crookPath(rng, { x0: s * 8.6, y0: EY - 3.2, z0: -0.9, th0: s * 0.8, len: 19, n: 9, lean: -s * 1.05, kink: 0.03, dir: -s, turns: 1.2, curlR: 5.2 });
      g.sweep(Hn.pts, (t, i) => (2.0 * Math.pow(1 - Hn.L[i] / Hn.tot, 0.9) + 0.05) * (i % 2 ? 1.1 : 0.94), { sides: 6, v: (t, i) => (i % 2 ? 0.2 : 0.04) });
      // a frill of blades behind the head
      [[0.75, 20], [1.15, 22], [1.55, 17], [1.95, 12]].forEach(([a0, len], k) => {
        const F = crookPath(rng, { x0: s * Math.sin(a0) * 6.5, y0: EY + Math.cos(a0) * 4.2, z0: zf - 3.2, th0: s * a0, len, n: 7, lean: s * 0.28, kink: 0.03, dir: k % 2 ? s : -s, turns: 0.55, curlR: 2.6 });
        g.sweep(F.pts, (t, i) => 1.15 * Math.pow(1 - F.L[i] / F.tot, 0.75) + 0.04, { sides: 4, flat: [1, 0.4], v: [0.02, 0.13] });
      });
    }
    for (let i = -3; i <= 3; i++) { // lashes beneath, hooked
      const Lh = crookPath(rng, { x0: i * 1.9, y0: EY - 4.9, z0: -0.2, th0: Math.PI + i * 0.12, len: 3.6 - Math.abs(i) * 0.6, n: 4, kink: 0.02, dir: Math.sign(i || 1), turns: 0.6, curlR: 1.1 });
      g.sweep(Lh.pts, (t) => 0.4 * (1 - t) + 0.03, { sides: 4, v: [0.04, 0.16] });
    }
  });
  const m = g.mesh(MAT.toon, false);
  A.group.add(m);
  A.eyeSpire = m;

  // live parts: sclera + iris (scaled in y to blink)
  const eye = new THREE.Group();
  const [ex, ez] = pol(th, R0 - (zf - 0.46));
  eye.position.set(ex, EY, ez); eye.rotation.y = yaw;
  const sg = new Geo();
  sg.extrude(lensShape(W, Hh), 0.06, { v: 2.0 });
  for (let i = 0; i < 16; i++) { // veins: faint radial hairlines in the white
    const a = (i / 16) * TAU + 0.2, c = Math.cos(a), s2 = Math.sin(a);
    sg.beam([c * 3.1, s2 * 2.6, 0.08], [c * 6.6, s2 * 2.7, 0.08], 0.05, 0.02, { v: 0.7 });
  }
  const sclera = sg.mesh(MAT.toon, false);
  const ig = new Geo();
  ig.cyl(2.6, 2.6, 0.08, 28, { r: [Math.PI / 2, 0, 0], p: [0, 0, 0.12], v: 0.02 });   // dark limbal ring
  ig.cyl(1.95, 1.95, 0.08, 28, { r: [Math.PI / 2, 0, 0], p: [0, 0, 0.15], v: 2.3 });  // burning iris
  ig.torus(2.55, 0.08, 4, 28, { p: [0, 0, 0.18], v: 0.5 });
  for (let i = 0; i < 20; i++) { // dark striations
    const a = (i / 20) * TAU, c = Math.cos(a), s2 = Math.sin(a);
    ig.beam([c * 1.1, s2 * 1.1, 0.2], [c * 1.95, s2 * 1.95, 0.2], 0.09, 0.02, { v: 0.25 });
  }
  ig.extrude(lensShape(4.2, 1.15), 0.06, { p: [0, 0, 0.21], r: [0, 0, Math.PI / 2], v: 0.0 }); // slit pupil
  const iris = ig.mesh(MAT.toon, false);
  eye.add(sclera, iris);
  A.group.add(eye);
  const glow = glowSprite(40, 0.34);
  const [gx, gz] = pol(th, R0 - zf - 1.5);
  glow.position.set(gx, EY, gz);
  A.group.add(glow);
  A.eye = { group: eye, iris, sclera, glow, x: ex, y: EY, z: ez, yaw, px: 0, py: -0.5 };
}

// ------------------------------------------------------------------ imperial box + colossi
function buildMonuments(A) {
  const g = new Geo();
  // Imperial box: a slab, a hooded canopy, the throne and its occupant
  {
    const th = FAR_ANG, [x, z] = pol(th, R + 1.5);
    const Y = WALL_H + 0.42;
    g.at([x, 0, z], [0, yawIn(th), 0], (g) => {
      g.box(5.4, 0.6, 4.8, { p: [0, Y + 0.05, 0.5], v: [0.3, 0.52] });
      g.box(5.4, 0.9, 0.2, { p: [0, Y + 0.8, 2.8], v: 0.3 });                       // front wall of the box
      g.box(4.9, 4.4, 0.25, { p: [0, Y + 2.5, -1.7], v: 0.07 });                     // back
      // a witch's hood of eight sides, its corners drawn out into hooks (a square one throws a shadow like a windowpane)
      g.cone(3.25, 2.2, 8, { p: [0, Y + 6.3, -0.5], r: [0, TAU / 16, 0], v: [0.1, 0.36] });
      g.cyl(3.45, 3.45, 0.26, 8, { p: [0, Y + 5.1, -0.5], r: [0, TAU / 16, 0], v: 0.44 });
      g.sweep([[0, Y + 6.7, -0.5], [0.1, Y + 8.3, -0.55], [-0.15, Y + 9.8, -0.4], [0.3, Y + 11.1, -0.1], [1.0, Y + 11.8, 0.1], [1.4, Y + 11.5, 0.2]], (t) => 0.95 * (1 - t) ** 1.3 + 0.05, { sides: 6, v: [0.16, 0.4] });
      for (let k = 0; k < 8; k++) {
        const a = (k + 0.5) * TAU / 8, c = Math.sin(a), q = Math.cos(a), P = (r, y) => [c * r, Y + y, q * r - 0.5];
        g.sweep([P(2.8, 5.15), P(3.7, 5.2), P(4.3, 5.7), P(4.4, 6.5), P(4.05, 7.0)], (t) => 0.32 * (1 - t) + 0.03, { sides: 5, v: [0.3, 0.55] });
      }
      for (const s of [-1, 1]) g.cyl(0.12, 0.15, 4.6, 5, { p: [s * 1.25, Y + 2.75, 2.55], v: [0.25, 0.5] });
      g.octa(0.34, { p: [0, Y + 5.75, 2.4], v: 2.2 });
      // throne + emperor
      g.box(1.4, 3.3, 0.4, { p: [0, Y + 1.95, -1.0], v: [0.3, 0.55] });
      g.box(1.4, 0.7, 1.1, { p: [0, Y + 0.75, -0.35], v: 0.36 });
      g.cyl(0.3, 0.62, 1.3, 6, { p: [0, Y + 1.7, -0.3], v: [0.6, 0.86] });
      g.sph(0.26, 6, 5, { p: [0, Y + 2.55, -0.28], v: 0.9 });
      for (let s = 0; s < 5; s++) { const a = (s / 5) * TAU; g.cone(0.06, 0.34, 4, { p: [Math.cos(a) * 0.2, Y + 2.9, -0.28 + Math.sin(a) * 0.2], v: 1.7 }); }
      for (const s of [-1, 1]) { // praetorians
        g.cyl(0.22, 0.36, 1.5, 6, { p: [s * 1.7, Y + 1.15, 0.2], v: [0.05, 0.16] });
        g.sph(0.22, 6, 4, { p: [s * 1.7, Y + 2.1, 0.2], v: 0.12 });
        g.cyl(0.035, 0.035, 3.2, 4, { p: [s * 2.05, Y + 2.0, 0.4], v: 0.5 });
        g.cone(0.1, 0.45, 4, { p: [s * 2.05, Y + 3.8, 0.4], v: 0.85 });
      }
    });
    A.box = { x, z, y: Y + 2.5 };
  }
  // Colossi
  for (const b of [FAR_B - 6, FAR_B + 6]) {
    const th = b * DTH, [x, z] = pol(th, 28.4);
    const y0 = 10.5;
    g.at([x, 0, z], [0, yawIn(th), 0], (g) => {
      g.box(4.0, y0, 4.0, { p: [0, y0 / 2, 0], v: [0.06, 0.22] });
      g.box(4.5, 0.5, 4.5, { p: [0, y0, 0], v: 0.42 });
      g.cyl(1.2, 2.1, 7.8, 8, { p: [0, y0 + 4.1, 0], v: [0.08, 0.3] });           // robe
      g.cyl(1.6, 1.2, 2.7, 8, { p: [0, y0 + 9.3, 0], v: [0.26, 0.36] });          // chest
      for (const s of [-1, 1]) {
        g.sph(1.0, 6, 4, { p: [s * 1.85, y0 + 10.5, 0], v: 0.36 });
        g.seg([s * 1.9, y0 + 10.2, 0.1], [s * 1.25, y0 + 8.3, 1.2], 0.5, 0.42, 6, { v: 0.28 });
        g.seg([s * 1.25, y0 + 8.3, 1.2], [s * 0.25, y0 + 8.0, 1.75], 0.42, 0.36, 6, { v: 0.32 });
      }
      g.sph(0.74, 8, 6, { p: [0, y0 + 11.6, 0.22], v: 0.03 });                    // void face
      g.box(0.16, 0.08, 0.06, { p: [-0.26, y0 + 11.7, 0.94], v: 2.2 });
      g.box(0.16, 0.08, 0.06, { p: [0.26, y0 + 11.7, 0.94], v: 2.2 });
      g.cone(1.3, 2.7, 7, { p: [0, y0 + 12.2, -0.3], v: [0.14, 0.36] });            // hood
      g.torus(1.25, 0.26, 5, 14, { p: [0, y0 + 11.4, 0.2], r: [-0.25, 0, 0], v: 0.3 }, Math.PI * 2);
      // greatsword, point down
      g.box(0.56, 9.6, 0.16, { p: [0, y0 + 2.9, 1.85], v: [0.55, 0.85] });
      g.cone(0.3, 0.9, 4, { p: [0, y0 - 2.3, 1.85], r: [Math.PI, 0, 0], s: [1, 1, 0.3], v: 0.6 });
      g.box(2.7, 0.32, 0.4, { p: [0, y0 + 7.8, 1.85], v: 0.72 });
      g.cyl(0.14, 0.14, 1.5, 6, { p: [0, y0 + 8.7, 1.85], v: 0.3 });
      g.sph(0.28, 6, 4, { p: [0, y0 + 9.6, 1.85], v: 0.8 });
      g.torus(1.9, 0.12, 5, 24, { p: [0, y0 + 12.0, -0.9], v: 1.35 });  // halo
    });
    const [hx, hz] = pol(th, 29.2);
    A.glowSpots.push({ x: hx, y: y0 + 12.0, z: hz, s: 9, o: 0.22 });
  }
  A.monumentMesh = g.mesh();
  A.group.add(A.monumentMesh);

  // Banners (alpha-cut cloth)
  const bt = makeBannerTexture();
  const bm = new THREE.MeshToonMaterial({ map: bt, gradientMap: MAT.gradient, alphaTest: 0.5, side: THREE.DoubleSide });
  const bg = new THREE.PlaneGeometry(1, 4);
  bg.translate(0, -2, 0); // hang from top edge
  const addBanner = (th, r, y, w, h, out = 0) => {
    const [x, z] = pol(th, r);
    const m = new THREE.Mesh(bg, bm);
    m.userData.sharedGeo = true;
    m.position.set(x, y, z); m.rotation.y = yawIn(th); m.scale.set(w, h / 4, 1);
    m.castShadow = true;
    A.group.add(m);
    A.banners.push({ m, ph: Math.random() * TAU, out });
  };
  addBanner((FAR_B - 2) * DTH + DTH / 2, R - 0.06, WALL_H - 0.1, 1.2, 3.4);
  addBanner((FAR_B + 1) * DTH + DTH / 2, R - 0.06, WALL_H - 0.1, 1.2, 3.4);
  addBanner(FAR_ANG, R - 1.42, WALL_H + 0.1, 2.2, 3.9);
  for (const b of [FAR_B - 6, FAR_B + 6]) addBanner(b * DTH, 28.4 - 2.06, 9.8, 2.4, 8.4);
}

// ------------------------------------------------------------------ hull, deck, underside
function buildHull(A) {
  const g = new Geo();
  const off = 9, HR = 38;
  const [cx, cz] = pol(FAR_ANG, off);
  const shape = new THREE.Shape();
  shape.absarc(cx, cz, HR, 0, TAU, false);
  const hole = new THREE.Path(); hole.absarc(0, 0, R, 0, TAU, true); shape.holes.push(hole);
  const eg = new THREE.ExtrudeGeometry(shape, { depth: PIT_DEPTH + 1.5, bevelEnabled: false, curveSegments: 40 });
  eg.rotateX(Math.PI / 2);
  g.add(eg, { p: [0, -0.05, 0], v: 0.17 });
  // shaft ribs (seen when the floor drops)
  for (let i = 0; i < 24; i++) {
    const th = (i + 0.5) * (TAU / 24), [x, z] = pol(th, R + 0.12);
    g.box(1.2, PIT_DEPTH + 1, 0.6, { p: [x, -(PIT_DEPTH + 1) / 2 - 0.5, z], r: [0, yawIn(th), 0], v: [0.05, 0.3] });
    if (i % 3 === 0) g.box(1.2, 0.16, 0.8, { p: [x, -5.5, z], r: [0, yawIn(th), 0], v: 0.62 });
  }
  // a plain drum hull: two bands, and a ring of narrow windows in pairs, pointed like a chapel's
  g.tube(HR + 0.03, HR + 0.03, PIT_DEPTH + 1.5, 72, { p: [cx, -0.05 - (PIT_DEPTH + 1.5) / 2, cz], v: [0.05, 0.2] });
  g.torus(HR + 0.25, 0.55, 5, 72, { p: [cx, -0.3, cz], r: [Math.PI / 2, 0, 0], v: 0.34 });
  g.torus(HR + 0.3, 0.45, 5, 72, { p: [cx, -10.5, cz], r: [Math.PI / 2, 0, 0], v: 0.22 });
  for (let i = 0; i < 44; i++) {
    const th = (i / 44) * TAU + 0.1;
    g.at([cx + Math.cos(th) * (HR + 0.05), -5.4, cz + Math.sin(th) * (HR + 0.05)], [0, yawIn(th), 0], (g) => {
      for (const s of [-1, 1]) {
        g.box(0.62, 1.9, 0.2, { p: [s * 0.36, 0, 0], v: 0.05 }); g.octa(0.31, { p: [s * 0.36, 0.95, 0], s: [1, 2.4, 0.33], v: 0.05 });
        g.box(0.24, 1.6, 0.34, { p: [s * 0.36, -0.05, 0], v: 0.62, ink: 0 }); g.octa(0.12, { p: [s * 0.36, 0.75, 0], s: [1, 3.6, 1.42], v: 0.62, ink: 0 });
      }
    });
  }
  // underside: inverted cone, hanging spires, reactor ring
  g.cyl(HR, 10, 24, 24, { p: [cx, -PIT_DEPTH - 1.5 - 12, cz], v: [0.04, 0.2] });
  g.cyl(10, 6.5, 6, 12, { p: [cx, -PIT_DEPTH - 28.5, cz], v: [0.1, 0.3] });
  g.torus(12.5, 0.6, 5, 32, { p: [cx, -PIT_DEPTH - 26, cz], r: [Math.PI / 2, 0, 0], v: 1.9 });
  const rng = makeRng(5);
  for (let i = 0; i < 9; i++) {
    const a = rng() * TAU, rr = 9 + rng() * 22, h = 9 + rng() * 16;
    const x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr;
    const yTop = -PIT_DEPTH - 1.5 - 24 * (1 - (rr - 10) / (HR - 10)) * 0.92;
    g.cone(1.4 + rng() * 1.8, h * 1.7, 4, { p: [x, yTop - (h * 1.7) / 2 + 1, z], r: [Math.PI, rng() * 3, 0], v: [0.16, 0.02] });

  }
  A.hullMesh = g.mesh();
  A.group.add(A.hullMesh);
}

// ------------------------------------------------------------------ flames + glows (instanced)
function buildFlames(A) {
  // Fire is one of the few things here that is not grey. The braziers on the wall never change; the pyres in
  // the pit throw light, and sink with the floor.
  for (const f of A.flames) f.k = 1;
  const wall = A.flames.filter((f) => f.parent !== 'floor');
  A.pyreFlames = A.flames.filter((f) => f.parent === 'floor');
  gfx.scene.add(standingFire(wall).mesh);
  A.pyreFire = standingFire(A.pyreFlames);
  gfx.scene.add(A.pyreFire.mesh);
  for (const f of A.flames) {
    f.glow = glowSprite(f.s * 4.2, 0.36, ACCENT.fire.mid);
    f.glow.position.set(f.x, f.y + 0.4, f.z); f.ph = Math.random() * 100;
    gfx.scene.add(f.glow);
  }
  for (const f of A.pyreFlames) f.lamp = Lights.add(f.x, f.y + 0.7, f.z, { r: 7.5, power: 1, flicker: 0.3, keep: true });
  for (const sp of A.glowSpots || []) {
    const gl = glowSprite(sp.s, sp.o);
    gl.position.set(sp.x, sp.y, sp.z);
    A.group.add(gl);
    sp.m = gl;
  }
}


function updateArena(A, dt, realDt) {
  A.t += realDt;
  const t = A.t;
  // firelight flickers (the flames themselves are moved by their shader)
  for (const f of A.flames) f.glow.material.opacity = (0.36 + (Math.sin(t * 13 + f.ph) * 0.14 + Math.sin(t * 23.7 + f.ph * 2) * 0.1) * 0.5) * f.k;
  // banners sway
  for (const b of A.banners) b.m.rotation.z = Math.sin(t * 0.9 + b.ph) * 0.035;
  for (const sp of A.glowSpots) sp.m.material.opacity = sp.o * (0.9 + Math.sin(t * 0.8 + sp.s) * 0.1);

  // the Eye: iris tracks the watched point, lids blink, glow breathes
  const E = A.eye;
  {
    const dx = A.watch.x - E.x, dz = A.watch.z - E.z;
    // local tangent axis of the eye plate (its +X)
    const lx = dx * Math.cos(E.yaw) - dz * Math.sin(E.yaw);
    const dist = Math.hypot(dx, dz);
    const tx = Math.max(-2.0, Math.min(2.0, (lx / 22) * 2.0));
    const ty = -0.9 + Math.min(0.5, (dist - 30) / 60);
    E.px = damp(E.px, tx, 3.2, realDt); E.py = damp(E.py, ty, 3.2, realDt);
    E.iris.position.set(E.px, E.py, 0);
    A.blinkT -= realDt;
    let open = 1;
    if (A.blinkT < 0.16) open = Math.abs(A.blinkT - 0.08) / 0.08;
    if (A.blinkT <= 0) A.blinkT = 5 + Math.random() * 7;
    A.eyeOpen = damp(A.eyeOpen, Math.max(0.04, open) * (1 + A.eyeWide * 0.12), 30, realDt);
    E.group.scale.y = A.eyeOpen;
    A.eyeWide = Math.max(0, A.eyeWide - realDt * 0.4);
    E.glow.material.opacity = (0.26 + Math.sin(t * 1.3) * 0.04 + A.eyeWide * 0.3) * Math.min(1, A.eyeOpen);
    E.glow.scale.setScalar(40 + A.eyeWide * 18);
  }
  // its gaze on the sand
  A.gaze.position.x = damp(A.gaze.position.x, A.watch.x, 2.2, realDt);
  A.gaze.position.z = damp(A.gaze.position.z, A.watch.z, 2.2, realDt);
  A.gaze.position.y = (A.watch.y || 0) + 0.06;
  A.gaze.material.opacity = 0.11 + Math.sin(t * 1.3) * 0.02 + A.eyeWide * 0.08;

  // gates
  for (const gt of A.gates) {
    gt.open = damp(gt.open, gt.target, 5, realDt);
    gt.mesh.position.y = -5.3 * gt.open;
  }
  // pyres can sink away for rounds that need a clear floor
  const py = A.pyresOn ? 0 : -4.6;
  if (Math.abs(A.pyreY - py) > 0.002) {
    A.pyreY = damp(A.pyreY, py, 4, dt);
    A.pyreGroup.position.y = A.pyreY;
    // the fire dies as its pyre goes under, so no flame is left poking through the floor
  }
  // floor lift (abyss rounds)
  if (Math.abs(A.floorY - A.floorTarget) > 0.001) {
    const dir = Math.sign(A.floorTarget - A.floorY);
    A.floorY += dir * 7.5 * dt;
    if ((dir > 0 && A.floorY > A.floorTarget) || (dir < 0 && A.floorY < A.floorTarget)) A.floorY = A.floorTarget;
    A.floorGroup.position.y = A.floorY;
    const d = 1 - Math.min(1, -A.floorY / PIT_DEPTH) * 0.72;
    A.floorMat.color.setScalar(d);
  }
  // the pyres' fire goes where they go
  const fy = 3.35 + A.pyreY + A.floorY, fk = clamp01(1 + A.pyreY / 3);
  if (fy !== A.pyreFireY) {
    A.pyreFireY = fy;
    for (const f of A.pyreFlames) { f.y = fy; f.k = fk; f.glow.position.y = fy + 0.4; f.glow.visible = fk > 0; f.lamp.y = fy + 0.7; f.lamp.power = fk; }
    A.pyreFire.place();
  }
  // and embers climb off it
  if (fk > 0.6) for (const f of A.pyreFlames) {
    if (Math.random() < dt * 3.2) {
      const s = f.s, r = () => (Math.random() - 0.5) * 2;
      Bits.add(SPARK, f.x + r() * s * 0.3, f.y + s * (0.4 + Math.random() * 0.8), f.z + r() * s * 0.3, r() * 0.7, 1.6 + Math.random() * 2, r() * 0.7, 0.7 + Math.random() * 0.9, 0.05 + Math.random() * 0.04, -0.8, -99, tint(RAMP.ember.from[(Math.random() * 2) | 0]), tint(RAMP.ember.to), 0);
    }
  }
}
