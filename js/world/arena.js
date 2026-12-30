// The arena set: a pit of light in a machine of black chrome and tarnished gold, under eight towers and the Eye.
// Everything here is straight, heavy and symmetrical: bundled pipes, ribs, nested arches. Tall architecture stands only
// on the far (up-screen) side, so the camera always has a clear view of the pit; the near side is a low rim with a
// conduit laid along it. What stands round the pit is nearly black: the light belongs to the fight.

import { THREE, Geo, MAT, gfx, tint, archShape, archFrameShape, glowSprite, firelit, dyed, dyeId, faded, toned, setMood, lowGround } from '../core/gfx.js';
import { Lights, Bits, SPARK, standingFire } from '../core/sprites.js';
import { ARENA_R as R, WALL_T, FAR_ANG, PIT_DEPTH, ACCENT, RAMP } from '../config.js';
import { TAU, makeRng, damp, clamp01 } from '../core/util.js';
import { makeFloorTexture, makeSandTexture, makePennantTexture, makeBrush, HATCHES } from './floortex.js';
import { Scars, scarred } from './scars.js';

const SEG = 48, DTH = TAU / SEG, FAR_B = 30; // boundary index that points up-screen
const pol = (th, r) => [Math.cos(th) * r, Math.sin(th) * r];
const yawIn = (th) => Math.atan2(-Math.cos(th), -Math.sin(th)); // local +Z faces the pit centre
const kOf = (i) => { const d = Math.abs(i - FAR_B); return Math.min(d, SEG - d); }; // distance (in segments) from far axis
const WALL_H = 4.6;
const RIM_H = 0.55;
// how high the wall is: level round the far side, then falling away in one long curve to the near rim
const wallH = (k) => { const t = clamp01((k - 10.3) / 5.2); return WALL_H + (RIM_H - WALL_H) * t * t * (3 - 2 * t); };

const GATE_BOUNDS = [27, 33, 21, 39];           // gatehouses sit on these segment boundaries
const GATE_SEGS = new Set(GATE_BOUNDS.flatMap((b) => [b - 1, b]));
const STAND_K = 10;                              // stands cover |k| <= this
const PYRE_R = 15.2;                             // how far out the pyres of the pit stand: they frame the fight

export function buildArena() {
  const A = {
    group: new THREE.Group(), floorGroup: new THREE.Group(),
    gates: [], hatches: [], pyres: [], flames: [], banners: [], glowSpots: [],
    floorY: 0, floorTarget: 0, relief: 0, deep: 0, t: 0,          // relief: how far the ground has risen in places (terrain.js)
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
  // the ground and the light it lies in; over lava the stone is burnt black
  A.setVariant = (name, mood = 'sand', secs = 1.2) => {
    if (A.floorTex[name]) A.floorDye.value = dyeId(mood === 'lava' && name === 'stone' ? 'basalt' : name);      // before the mood: the dust is mixed from it (sprites.js)
    setMood(mood, secs); if (A.floorTex[name]) Scars.setSand(name === 'sand');
    if (A.variant === name || !A.floorTex[name]) return;
    A.variant = name;
    A.floorMat.map = A.floorTex[name];
    A.floorMat.needsUpdate = true;
  };
  A.setPyres = (on) => { A.pyresOn = on; };
  A.update = (dt, realDt) => updateArena(A, dt, realDt);
  return A;
}

// For a surface with a canvas on it. Paint, stains and cloth have a hue of their own there, on top of the dye; black and
// white takes it away again.
export const painted = (dye) => (shader) => {
  if (gfx.low) return lowGround(shader, dye);
  firelit(shader); dyed(shader, dye);
  shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n  if (uColour < 0.5) diffuseColor.rgb = vec3(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)));');
};

// ------------------------------------------------------------------ floor
function buildFloor(A) {
  const size = gfx.quality === 'low' ? 1024 : 2048;
  const aniso = Math.min(8, gfx.renderer.capabilities.getMaxAnisotropy());
  A.floorTex = { stone: makeFloorTexture(size), sand: makeSandTexture(size) };
  for (const k in A.floorTex) A.floorTex[k].anisotropy = aniso;
  A.variant = 'stone';
  const mat = new THREE.MeshToonMaterial({ map: A.floorTex.stone, gradientMap: MAT.gradient });
  A.floorDye = gfx.ground = { value: dyeId('stone') };
  gfx.brush.value = makeBrush();
  { const dye = painted(A.floorDye); A.floorPatch = (shader) => { dye(shader); scarred(shader); }; }
  mat.onBeforeCompile = A.floorPatch;
  const floor = new THREE.Mesh(new THREE.CircleGeometry(R, 96), mat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  A.floor = floor; A.floorMat = mat;
  A.floorGroup.add(floor);

  // Four pyres standing in the pit: cover, landmarks and light. Each is a stack of vertebrae in black chrome, held between
  // four pipes, with a wide bronze dish of fire on top.
  const g = new Geo({ dye: 'wall' });
  for (let i = 0; i < 4; i++) {
    const th = FAR_ANG + Math.PI / 4 + i * (Math.PI / 2);
    const [x, z] = pol(th, PYRE_R);
    A.pyres.push({ x, z, r: 1.05 });
    g.at([x, 0, z], [0, yawIn(th), 0], (g) => {
      g.cyl(1.16, 1.3, 0.3, 16, { p: [0, 0.15, 0], v: [0.12, 0.34] });
      g.cyl(1.0, 1.0, 0.06, 16, { p: [0, 0.33, 0], v: 0.55, dye: 'brass' });
      g.cyl(0.78, 0.96, 0.3, 16, { p: [0, 0.5, 0], v: [0.12, 0.3] });
      for (let k = 0; k < 6; k++) {                 // the vertebrae, narrower toward the middle
        const y = 0.84 + k * 0.33, r = 0.46 - 0.12 * Math.sin(((k + 0.5) / 6) * Math.PI);
        g.cyl(r, r * 0.8, 0.2, 10, { p: [0, y, 0], v: [0.12, 0.46], dye: 'iron' });
        g.cyl(r * 0.62, r * 0.62, 0.16, 8, { p: [0, y + 0.16, 0], v: 0.08, dye: 'spire' });
      }
      for (let k = 0; k < 4; k++) {                 // the pipes: up from the foot, and out under the dish
        const a = (k + 0.5) * TAU / 4, P = (r, y) => [Math.sin(a) * r, y, Math.cos(a) * r];
        g.sweep([P(0.72, 0.6), P(0.62, 1.1), P(0.54, 1.7), P(0.56, 2.3), P(0.78, 2.72), P(1.02, 2.98)], 0.1, { sides: 6, v: [0.16, 0.42], dye: 'spire' });
        g.box(0.13, 0.3, 0.1, { p: P(0.44, 1.7), r: [0, a, 0], c: [ACCENT.fire.deep, ACCENT.fire.core] });       // it is hot inside
      }
      g.cyl(1.12, 0.5, 0.4, 16, { p: [0, 2.98, 0], v: [0.16, 0.44], dye: 'brass' });
      g.cyl(1.18, 1.18, 0.12, 16, { p: [0, 3.22, 0], v: 0.62, dye: 'brass' });
      g.cyl(0.98, 0.98, 0.1, 16, { p: [0, 3.25, 0], v: 0.04, dye: 'spire' });
    });
    A.flames.push({ x, y: 3.35, z, s: 1.05, parent: 'floor' });
  }
  A.pyreMesh = g.mesh();
  A.pyreGroup = new THREE.Group();
  A.pyreGroup.add(A.pyreMesh);
  A.floorGroup.add(A.pyreGroup);
  A.pyresOn = true; A.pyreY = 0;
  // the Eye's gaze: a faint pool of light that follows whoever it watches
  const gaze = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), MAT.glow(0.13));
  gaze.rotation.x = -Math.PI / 2; gaze.scale.setScalar(9.5); gaze.position.y = 0.06; gaze.renderOrder = 1;
  A.gaze = toned(gaze, 0xfff0d8);                                // ivory: a violet one would swallow a magenta shot at the gladiator's feet
  gfx.scene.add(gaze);
}

// ------------------------------------------------------------------ pit wall + gates
// Deliberately plain: one dark bronze band of wall under a thin gold lip, with a ribbed conduit laid along its top that
// runs down with it toward the viewer and all the way round the near rim.
function wedge(w, h0, h1, d) {                     // a slab whose top runs from h0 (at -x) to h1 (at +x)
  const b = new THREE.BoxGeometry(w, 1, d).translate(0, 0.5, 0), P = b.attributes.position;
  for (let i = 0; i < P.count; i++) if (P.getY(i) > 0.5) P.setY(i, P.getX(i) < 0 ? h0 : h1);
  return b;
}
const GATE_H = 3.3;                                // how high a gate's sides stand before they close in a half circle
function buildWall(A) {
  const g = new Geo({ dye: 'wall' }), far = new Geo({ dye: 'spire' });       // far: what throws no shadow on the pit (the floor has the shadows of the towers painted on it)
  const wIn = 2 * R * Math.tan(DTH / 2), wOut = 2 * (R + WALL_T) * Math.tan(DTH / 2) + 0.04;

  for (let i = 0; i < SEG; i++) {
    if (GATE_SEGS.has(i)) continue;
    const h0 = wallH(kOf(i)), h1 = wallH(kOf(i + 1)), th = (i + 0.5) * DTH, near = kOf(i + 0.5) > 15.5;
    const [x, z] = pol(th, R + WALL_T / 2);
    g.at([x, 0, z], [0, yawIn(th), 0], (g) => {
      const zf = WALL_T / 2; // inner face
      g.add(wedge(wOut, h0, h1, WALL_T), { v: near ? [0.05, 0.16] : [0.05, 0.24] });
      // a course of cut stone along its foot, worn and uneven; along the near rim it is the coping, that is all you see of it
      for (let k = 0; k < 2; k++) {
        const q = ((i * 7 + k * 3) % 5) / 5, w = wIn / 2 - 0.07, H = near ? 0.16 + q * 0.12 : 0.62 + q * 0.34, D = near ? 0.66 + ((i + k) % 3) * 0.1 : 0.34 + ((i * 3 + k) % 4) * 0.05, Y = near ? RIM_H - 0.02 + H / 2 : H / 2, dye = (i + k) % 4 === 0 ? 'stand' : 'stone', X = (k - 0.5) * (wIn / 2);
        g.box(w, H, D, { p: [X, Y, near ? zf - D / 2 + 0.02 : zf + D / 2 - 0.06], r: [0, 0, (q - 0.4) * 0.02], v: near ? [0.2, 0.42 + q * 0.1] : [0.16, 0.38 + q * 0.12], dye });
        if ((i * 5 + k * 2) % 9 === 0) for (let m = 0; m < 4; m++) g.sph(0.16 - m * 0.02, 7, 5, { p: [X + (m - 1.5) * 0.24, near ? Y + H / 2 : H, (near ? zf - 0.2 : zf + 0.24) + (m % 2) * 0.12], s: [1.1, 0.7, 1], v: 0.44 + (m % 2) * 0.14, dye: i % 2 ? 'boon' : 'maw' });      // something growing in the joint
      }
      if (near) {                                    // a clamp over the conduit here and there, never evenly
        if ((i * 5) % 7 < 2) { g.box(0.5, 0.5, 1.0, { p: [0, RIM_H + 0.05, 0], v: [0.12, 0.4], dye: 'brass' }); g.cyl(0.13, 0.13, 0.12, 8, { p: [0, RIM_H + 0.34, 0], v: 0.6, dye: 'brass' }); }
        return;
      }
      if (h0 > 2.4 && h1 > 2.4) {                    // two half-round ribs to a stretch, and a panel let in between them
        for (const q of [-0.25, 0.25]) { const h = h0 + (h1 - h0) * (0.5 - q); g.cyl(0.17, 0.2, h - 0.7, 8, { p: [q * wIn, (h - 0.7) / 2, zf - 0.02], v: [0.07, 0.26] }); g.cyl(0.24, 0.24, 0.16, 8, { p: [q * wIn, h - 0.68, zf - 0.02], v: 0.36, dye: 'brass' }); }
      }
      if (i % 3 === 0 && i !== FAR_B && kOf(i) !== 6 && h0 >= 2.5) { // a brazier: a dish on an elbow of pipe
        g.sweep([[-wIn / 2, h0 - 1.5, zf - 0.1], [-wIn / 2, h0 - 1.3, zf + 0.16], [-wIn / 2, h0 - 0.8, zf + 0.3], [-wIn / 2, h0 + 0.6, zf + 0.3]], 0.13, { sides: 7, v: [0.1, 0.3], dye: 'spire' });
        g.cyl(0.58, 0.2, 0.3, 12, { p: [-wIn / 2, h0 + 0.86, zf + 0.3], v: [0.2, 0.5], dye: 'brass' });
        g.cyl(0.5, 0.5, 0.05, 12, { p: [-wIn / 2, h0 + 1.02, zf + 0.3], v: 0.05, dye: 'spire' });
        const [fx, fz] = pol(i * DTH, R - 0.3);
        A.flames.push({ x: fx, y: h0 + 1.1, z: fz, s: 0.8 });
      }
    });
  }

  // the conduit along the top, once round the pit; and the gold lip under it where the light catches the edge
  const crest = [], lip = [], END = 16.2;
  for (let k = -24; k <= 24.01; k += 0.4) { const th = (FAR_B + k) * DTH, h = wallH(Math.abs(k)), [x, z] = pol(th, R + WALL_T * 0.55); crest.push([x, h + 0.14, z]); }
  for (let k = -END; k <= END + 0.01; k += 0.45) { const th = (FAR_B + k) * DTH, h = wallH(Math.abs(k)), [lx, lz] = pol(th, R + 0.02); lip.push([lx, h - 0.1, lz]); }
  const thick = (i) => { const k = Math.abs(i / (crest.length - 1) - 0.5) * 48; return 0.26 + 0.24 * clamp01((17 - k) / 7); };
  far.sweep(crest, (t, i) => thick(i) * (i % 4 === 0 ? 1.22 : 0.96), { sides: 6, v: (t, i) => (i % 4 === 0 ? 0.24 : 0.09) });
  far.sweep(lip, 0.085, { sides: 4, v: 0.56, dye: 'brass' });

  // Gatehouses: a black block between two bundles of pipe, three round arches set one inside the other round a ribbed
  // door, and above it an eye that is shut until something comes out.
  const ring = [0, 1, 2].map((k) => archFrameShape(3.0 + k * 0.62, GATE_H, 0.31, 0.5));
  const gateHole = archShape(3.0, GATE_H, 0.5);
  const eg = new Geo({ dye: 'eyeball' });
  eg.extrude(lensShape(1.3, 0.72), 0.05, { v: 0.4 });
  eg.cyl(0.29, 0.29, 0.05, 16, { r: [Math.PI / 2, 0, 0], p: [0, 0, 0.06], v: 1.6, dye: 'gaze' });
  eg.cyl(0.12, 0.12, 0.04, 12, { r: [Math.PI / 2, 0, 0], p: [0, 0, 0.1], v: 0, dye: 'ink' });
  const eyeGeo = eg.build();
  for (const b of GATE_BOUNDS) {
    const th = b * DTH, yaw = yawIn(th);
    const [x, z] = pol(th, R + WALL_T / 2 - 0.1);
    const zf = 2.0; // front face (toward pit) in local z
    for (const q of [g, far]) q.at([x, 0, z], [0, yaw, 0], (q) => {
      if (q === g) {
        g.box(5.7, 6.6, WALL_T + 1.0, { p: [0, 3.3, 0.2], v: [0.04, 0.17] });
        ring.forEach((sh, k) => g.extrude(sh, 0.18 + k * 0.17, { p: [0, 0, zf - 0.02], v: [0.5, 0.12, 0.34][k], dye: ['brass', 'spire', 'iron'][k] }, 'gateF' + k));
        g.extrude(gateHole, 0.05, { p: [0, 0, zf], v: 0.02 }, 'gateH');
        g.extrude(lensShape(1.95, 1.2), 0.08, { p: [0, 5.86, zf - 0.02], v: 0.5, dye: 'brass' });
        g.extrude(lensShape(1.6, 0.92), 0.05, { p: [0, 5.86, zf + 0.03], v: 0.02 });
        return;
      }
      q.box(6.3, 0.4, WALL_T + 1.5, { p: [0, 6.8, 0.2], v: 0.12 });
      q.box(6.3, 0.08, 0.1, { p: [0, 7.0, zf + 0.2], v: 0.62, dye: 'brass' });
      for (const s of [-1, 1]) {                    // the pipes at its sides: three to a bundle, clamped together twice, and over the top
        for (let k = 0; k < 3; k++) {
          const px = s * (2.62 + k * 0.42), pz = zf + 0.3 - k * 0.24, h = 7.5 - k * 0.55;
          q.sweep([[px, 0, pz], [px, h * 0.5, pz], [px, h, pz], [px, h + 0.42, pz - 0.2], [px, h + 0.6, pz - 0.7], [px, h + 0.6, pz - 2.2]], 0.25 - k * 0.02, { sides: 8, v: [0.05, 0.3] });
        }
        for (const y of [1.0, 5.2]) q.box(1.5, 0.3, 0.86, { p: [s * 3.04, y, zf + 0.06], r: [0, s * 0.5, 0], v: [0.2, 0.5], dye: 'brass' });
      }
    });
    // The door: ribs laid across it like the scales of a belly. A mesh of its own, so that it can sink into the floor.
    const pg = new Geo({ dye: 'iron' });
    const half = (y) => (y <= GATE_H ? 1.5 : Math.sqrt(Math.max(0, 2.25 - (y - GATE_H) ** 2)));
    for (let k = 0; k < 11; k++) {
      const y = 0.22 + k * 0.42, hw = half(y + 0.16) - 0.03;
      if (hw < 0.25) break;
      pg.sweep([[-hw, y, 0], [-hw * 0.5, y - 0.03, 0.09], [0, y - 0.07, 0.13], [hw * 0.5, y - 0.03, 0.09], [hw, y, 0]], 0.2, { sides: 6, flat: [1, 0.6], v: 0.2 + (k % 2) * 0.05, capA: true, capB: true });
    }
    for (let k = 0; k < 10; k++) pg.sph(0.17, 8, 6, { p: [0, 0.4 + k * 0.42, 0.2], s: [1, 0.86, 0.8], v: 0.44, dye: 'brass' });       // its spine
    const front = R + WALL_T / 2 - 0.1 - zf, pm = pg.mesh();
    const [px, pz] = pol(th, front - 0.1);
    pm.position.set(px, 0, pz); pm.rotation.y = yaw;
    A.group.add(pm);
    const eye = new THREE.Mesh(eyeGeo, MAT.toon), [ex, ez] = pol(th, front - 0.09);
    eye.position.set(ex, 5.86, ez); eye.rotation.y = yaw; eye.scale.y = 0.08;
    A.group.add(eye);
    const [sx, sz] = pol(th, R - 3.2);
    const [ix, iz] = pol(th, R + 0.7);
    A.gates.push({ ang: th, c: Math.cos(th), s: Math.sin(th), x: sx, z: sz, ix, iz, mesh: pm, eye, open: 0, target: 0 });
  }

  A.wallMesh = g.mesh(); A.wallMesh.castShadow = false;            // the shadow it throws on the pit is painted there (floortex.js)
  A.group.add(A.wallMesh);
  A.crestMesh = far.mesh(MAT.toon, false);
  A.group.add(A.crestMesh);
}

// ------------------------------------------------------------------ stands
// Three plain tiers and a dark parapet. The spectators themselves are built
// and animated by crowd.js from the spots collected here.
function buildStands(A) {
  const g = new Geo({ dye: 'stand' });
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
        g.box(w, 0.16, 0.22, { p: [0, t.top + 0.02, 1.08], v: 0.24 - j * 0.05 });
      });
      const royal = (i === FAR_B - 1 || i === FAR_B) && j < 2;
      const gate = GATE_SEGS.has(i) && j === 0;
      if (royal || gate) return;
      const n = 4 + j;
      for (let row = 0; row < 2; row++) for (let c = 0; c < n; c++) {
        const rr = t.rIn + 0.55 + row * 1.0 + rng.range(-0.12, 0.12);
        const a = th + ((c + 0.5) / n - 0.5) * DTH * 0.96 + rng.range(-0.01, 0.01);
        const [px, pz] = pol(a, rr);
        spots.push({ x: px, y: t.top + row * 0.12, z: pz, ang: a, yaw: yawIn(a) + rng.range(-0.25, 0.25), s: rng.range(0.9, 1.2), ph: rng() * TAU, tone: [0.95, 0.7, 0.48][j] * rng.range(0.8, 1.25), tier: j, e: rng.range(0.55, 1.25), kind: rng.int(0, 2), style: rng.int(0, 3) });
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

// ------------------------------------------------------------------ the black towers
// Eight huge monoliths of black chrome, four to a side, each a bundle of pipes drawn together toward a blade at the top,
// stepping up toward the Eye in the middle. They are authored in a screen-aligned frame (+X screen right, +Y up, +Z
// toward the camera). What little is alight in them is small, so they are big.
const SCREEN_YAW = Math.PI / 4, _key = new THREE.Vector3(-0.35, 0, 0.94).applyAxisAngle(new THREE.Vector3(0, 1, 0), SCREEN_YAW);      // where their streaks of light face

// One tower at the local origin. o: H height, w half its width, side (+1: right of the axis), lit: rows of small windows,
// taps: [height as a part of H, side] of the pipes that run up beside it and bend into its flank
function tower(g, rng, o) {
  const y0 = -4, H = o.H, w = o.w;
  // how thick it is at the height t (0..1): a splayed foot, a shaft that hardly narrows, and two shoulders. The top is cut
  // off at a slant, higher on the side of the Eye.
  const prof = [[0, 1.75], [0.03, 1.42], [0.08, 1.14], [0.16, 1.0], [0.52, 0.88], [0.665, 0.84], [0.67, 0.66], [0.84, 0.6], [0.845, 0.44], [1, 0.4]];
  const wide = (t) => { let i = 0; while (i < prof.length - 2 && t > prof[i + 1][0]) i++; const [a, u] = prof[i], [b, v] = prof[i + 1]; return w * (u + (v - u) * clamp01((t - a) / (b - a))); };
  const lobes = 9, na = 36, us = [0, 0.03, 0.08, 0.16, 0.52, 0.665, 0.672, 0.84, 0.847, 0.93, 1], from = g.count;
  const slant = (t, x) => (t > 0.93 ? -o.side * x * 1.5 * (t - 0.93) / 0.07 : 0);
  const skin = (t, a) => { const r = wide(t) * (0.84 + 0.17 * Math.sqrt(Math.abs(Math.sin((a * lobes) / 2)))), x = Math.cos(a) * r; return [x, y0 + (H - y0) * t + slant(t, x), -Math.sin(a) * r * 0.86]; };
  g.shell(skin, us, na, { v: 0.045 });
  { const N = 24, P = Array.from({ length: N }, (_, i) => skin(1, (i / N) * TAU)), m = [0, H, 0], pos = []; for (let i = 0; i < N; i++) pos.push(...m, ...P[i], ...P[(i + 1) % N]); const lid = new THREE.BufferGeometry(); lid.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); lid.computeVertexNormals(); g.add(lid, { v: 0.2 }); }
  g.paint((x, y, z, nx, ny, nz) => { const k = nx * _key.x + nz * _key.z; return k > 0.93 ? 0.2 : k > 0.8 ? 0.11 : undefined; }, from);        // black chrome: a hard streak of light down every pipe that faces the sun
  const ring = (t, h, k, v, dye) => { const r = wide(t) * k; g.cyl(r, r, h, 18, { p: [0, y0 + (H - y0) * t, 0], s: [1, 1, 0.86], v, dye }); };
  for (const t of [0.2, 0.345, 0.49]) { ring(t, 0.9, 1.04, 0.05); ring(t + 0.013, 0.22, 1.055, 0.16); }
  ring(0.667, 0.6, 1.05, 0.38, 'brass'); ring(0.842, 0.4, 1.07, 0.44, 'brass');
  g.cyl(0.07, 0.16, w * 1.9, 5, { p: [-o.side * w * 0.2, H + w * 0.95, 0], v: 0.2 });                                   // a mast
  for (const [t, s] of o.taps || []) {
    const top = y0 + (H - y0) * t, x = s * w * 1.24, r = w * 0.17, q = w * 0.36, pts = [[x, y0, w * 0.3], [x, top - q * 2.2, w * 0.3], [x, top - q, w * 0.3], [x - s * q * 0.3, top - q * 0.3, w * 0.28], [x - s * q, top, w * 0.24], [s * w * 0.6, top, w * 0.2]];
    g.sweep(pts, r, { sides: 8, v: [0.03, 0.12] });
    for (const k of [0.35, 0.62, 0.86]) g.cyl(r * 1.25, r * 1.25, 0.5, 8, { p: [x, y0 + (top - q - y0) * k, w * 0.3], v: 0.13 });
  }
  for (let k = 0; k < (o.lit ?? 0); k++) {          // windows: narrow slits one over another
    const t = rng.range(0.24, 0.58), n = rng.int(3, 6), a = rng.pick ? rng.pick([-0.35, 0, 0.35]) : [-0.35, 0, 0.35][rng.int(0, 2)], r = wide(t);
    for (let i = 0; i < n; i++) if (!rng.chance(0.2)) g.box(0.2, 0.62, 0.12, { p: [Math.sin(a) * r * 0.99, y0 + (H - y0) * t + i * 1.05, Math.cos(a) * r * 0.87], r: [0, a, 0], v: rng.range(0.5, 0.95), dye: 'window' });
  }
  return [-o.side * w * 0.2, H + w * 1.9, 0];
}

// A rib of the cage, in the wall frame (+X tangent, +Z toward the pit): it springs up behind the stands and bends in over them.
function rib(g, len, w, toAxis, amount) {
  const pts = [], n = 20, ds = len / n;
  let x = 0, y = 10.4, z = -0.4, pitch = -0.24, yawA = 0;
  pts.push([x, y, z]);
  for (let i = 0; i < n; i++) {
    const t = (i + 1) / n;
    x += Math.sin(yawA) * Math.cos(pitch) * ds * toAxis; y += Math.cos(yawA) * Math.cos(pitch) * ds; z += Math.sin(pitch) * ds;
    pts.push([x, y, z]);
    pitch += (1.3 / n) * (0.4 + 1.2 * t);   // bends in over the stands
    yawA += (amount / n) * (0.3 + 1.4 * t); // and toward the Eye
  }
  g.sweep(pts, (t) => w * (1 - 0.62 * t) * Math.min(1, (1 - t) * 9 + 0.12), { sides: 8, flat: [1, 0.72], v: [0.04, 0.2] });
  for (let i = 2; i < n - 1; i += 2) { const a = pts[i], b = pts[i + 1], t = i / n, r = w * (1 - 0.62 * t) * 1.16, k = 0.22; g.seg(a, a.map((q, c) => q + (b[c] - q) * k), r, r, 8, { v: 0.24 }); }       // ringed, like a windpipe
  g.cyl(w * 1.5, w * 1.9, 1.9, 10, { p: [0, 11.2, -0.35], v: [0.05, 0.2] });
  g.cyl(w * 1.58, w * 1.58, 0.26, 10, { p: [0, 12.0, -0.35], v: 0.44, dye: 'brass' });
}

function buildSpires(A) {
  const g = new Geo({ dye: 'spire', gloss: 0.5 });
  const rng = makeRng(31), tips = [];
  // [k (segments off the far axis), r, H, w, rows of windows, taps]
  const crown = [
    [2.75, 44, 79, 4.5, 2, [[0.3, 1], [0.44, -1]]],
    [5.1, 41.5, 61, 4.2, 2, [[0.36, 1]]],
    [7.5, 39.6, 44, 3.7, 1, [[0.42, 1], [0.3, -1]]],
    [10.2, 37.4, 29, 3.1, 1, [[0.4, 1]]],
  ];
  for (const s of [-1, 1]) for (const [k, r, H, w, lit, taps] of crown) {
    const [x, z] = pol((FAR_B + s * k) * DTH, r);
    g.at([x, 0, z], [0, SCREEN_YAW, 0], (g) => { const tip = tower(g, rng, { side: s, H, w, lit, taps: taps.map(([t, q]) => [t, q * s]) }); tips.push(new THREE.Vector3(...tip).applyMatrix4(g.parent)); });
  }
  const m = g.mesh(MAT.toon, false);
  A.spireMesh = m;
  A.group.add(m);
  // a small light at the end of every mast, that comes and goes
  A.beacons = tips.map((p, i) => { const q = toned(glowSprite(4.2, 0.5), 0xffb878); q.position.copy(p); A.group.add(q); return { m: q, ph: i * 0.9 }; });

  // the cage over the stands: three great ribs a side, springing from behind the last row
  const rg = new Geo({ dye: 'spire', gloss: 0.4 });
  for (const s of [-1, 1]) for (const k of [3.9, 6.4, 9.0]) {
    const th = (FAR_B + s * k) * DTH, [x, z] = pol(th, 31.7);
    rg.at([x, 0, z], [0, yawIn(th), 0], (g) => rib(g, 25 - k * 1.0, 1.05 - k * 0.035, -s, 0.35 + k * 0.05));
  }
  const ribs = rg.mesh(MAT.toon, false);
  A.ribMesh = ribs;
  A.group.add(ribs);

  const q = gfx.camera.quaternion, X = new THREE.Vector3(1, 0, 0).applyQuaternion(q), Y = new THREE.Vector3(0, 1, 0).applyQuaternion(q), F = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
  // dust in the last light, lying between the back row and the feet of the towers
  const veils = [];
  for (const [sr, su, w, h, deep, o] of [[0, 25, 124, 24, 20.5, 0.5], [-27, 23, 56, 15, 19, 0.3], [27, 23.5, 60, 16, 19.4, 0.3]]) {
    const gl = glowSprite(1, o, 0xffffff, false); gl.scale.set(w, h, 1); gl.position.set(0, 0, 0).addScaledVector(X, sr).addScaledVector(Y, su).addScaledVector(F, deep); gl.renderOrder = 1; gl.userData.still = true; gfx.before.push(() => { gl.visible = !(gfx.view.k > 0.5 && gfx.low) || Math.cos(gfx.view.az + 0.75 * Math.PI) > 0.72; }); A.group.add(gl); veils.push(gl.material);
  }
  const mist = () => { for (const v of veils) if (gfx.colour.value) v.color.copy(gfx.air.far).lerp(gfx.air.sky, 0.45); else v.color.setScalar(0.16); };
  gfx.onMood.push(mist); mist();
}

// ------------------------------------------------------------------ the Eye
// The shrine of the all-seeing eye of the Imperium: a tall cowl of nested ribs in black chrome and gold, on a column of
// vertebrae, with the pipes of an organ at its shoulders. The iris is a separate mesh so it can follow the gladiator.
export function lensShape(W, Hh) {
  const rho = (W * W / 4 + (Hh / 2) ** 2) / Hh, cy = rho - Hh / 2, a = Math.atan2(cy, W / 2);
  const s = new THREE.Shape();
  s.moveTo(W / 2, 0);
  s.absarc(0, -cy, rho, a, Math.PI - a, false);
  s.absarc(0, cy, rho, Math.PI + a, TAU - a, false);
  return s;
}
// The outline of the cowl, from its foot on the left over the top to its foot on the right. k: how far out (1: the rim itself)
const COWL = [[3.4, -11.5], [5.6, -9.2], [8.2, -6.2], [9.9, -2.4], [10.3, 1.6], [9.5, 5.8], [7.7, 9.8], [5.3, 13.4], [2.9, 16.6], [1.1, 19.2]];
export function cowl(k, foot = 0) {
  const top = 21.6 * k + 0.4, half = COWL.slice(foot).map(([x, y]) => [x * k, y > 0 ? y * k : y * (0.55 + 0.45 * k)]);
  return [...half.map(([x, y]) => [-x, y]), [0, top], ...half.reverse()];
}
export function smoothed(pts, n) {                          // the same line with n points to every stretch
  const out = [], P = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < n; j++) { const u = j / n, [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)]; out.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * u + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * u * u + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * u * u * u))); }
  out.push(pts[pts.length - 1]);
  return out;
}
function buildEye(A) {
  const g = new Geo({ dye: 'spire', gloss: 0.5 });
  const th = FAR_ANG, yaw = yawIn(th), R0 = 40.5;
  const [x, z] = pol(th, R0);
  const EY = 47, W = 12, Hh = 5.6, y0 = -4, TOP = 38;
  const zf = 1.3;
  const trunkR = (y) => 3.5 + 6.6 * Math.pow(Math.max(0, 1 - (y - y0) / (TOP - y0)), 1.9);
  g.at([x, 0, z], [0, yaw, 0], (g) => {
    // the column: vertebrae, one on the other, wider toward the foot
    const NT = 15;
    for (let i = 0; i < NT; i++) {
      const y = y0 + ((TOP - y0) * i) / NT, h = (TOP - y0) / NT, r = trunkR(y + h / 2);
      g.cyl(r * 0.94, r * 1.04, h * 0.62, 20, { p: [0, y + h * 0.36, 0], v: [0.02, 0.13] });
      g.cyl(r * 0.8, r * 0.8, h * 0.4, 16, { p: [0, y + h * 0.86, 0], v: 0.02 });
      if (i > 3) g.box(r * 0.52, h * 0.42, 1.0, { p: [0, y + h * 0.36, r * 0.9], v: [0.24, 0.5], dye: 'brass' });      // the spine down its front, gilded
    }
    // four pipes a side climb the front of it, and go in under the cowl
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
      const pts = []; for (let i = 0; i <= 11; i++) { const y = y0 + (TOP + 1 - y0) * (i / 11), r = trunkR(y) + 0.42, a = 0.42 + k * 0.36; pts.push([s * Math.sin(a) * r, y, Math.cos(a) * r]); }
      g.sweep(pts, 0.5 - k * 0.05, { sides: 6, v: (t, i) => 0.05 + 0.1 * t + (i % 3 === 0 ? 0.07 : 0) });
    }
    // the pipes of the organ behind it, lower and lower outward
    for (const s of [-1, 1]) [[6.6, 24, 1.15], [8.9, 17.5, 1.15], [11.2, 11, 1.1], [13.3, 4.5, 1.0]].forEach(([px, up, r], k) => {
      g.cyl(r, r, EY + up - y0, 12, { p: [s * px, (EY + up + y0) / 2, zf - 4.2 - k * 0.3], v: [0.02, 0.1] });
      g.cyl(r * 1.12, r * 1.12, 0.6, 12, { p: [s * px, EY + up, zf - 4.2 - k * 0.3], v: 0.42, dye: 'brass' });
      g.cyl(r * 0.8, r * 0.8, 0.1, 12, { p: [s * px, EY + up + 0.34, zf - 4.2 - k * 0.3], v: 0.0 });
      for (const y of [-6, -16, -27]) g.cyl(r * 1.1, r * 1.1, 0.5, 12, { p: [s * px, EY + up + y, zf - 4.2 - k * 0.3], v: 0.13 });
    });
    // the cowl: a black plate, and on it rib after rib following its edge, two of them gold, each standing a little deeper
    const out = smoothed(cowl(1), 3), plate = new THREE.Shape(out.map(([a, b]) => new THREE.Vector2(a, b)));
    plate.holes.push(lensShape(W, Hh));
    const back = new THREE.Shape(out.map(([a, b]) => new THREE.Vector2(a * 1.02, b * 1.02)));
    g.extrude(back, 1.8, { p: [0, EY, zf - 2.6], v: 0.015 });
    g.extrude(plate, 0.5, { p: [0, EY, zf - 0.6], v: 0.03 });
    [[1.0, 0.62, 'spire', [0.05, 0.2]], [0.905, 0.34, 'brass', [0.28, 0.62]], [0.83, 0.42, 'spire', [0.05, 0.17]], [0.745, 0.42, 'spire', [0.05, 0.17]], [0.67, 0.24, 'brass', [0.28, 0.58]]].forEach(([k, r, dye, v], i) => {
      const P = smoothed(cowl(k, i > 2 ? 2 : i > 0 ? 1 : 0), 3);
      g.sweep(P.map(([a, b]) => [a, EY + b, zf + 0.24 - i * 0.06]), (t, j) => r * (dye === 'spire' && j % 3 === 0 ? 1.14 : 1), { sides: 6, v: (t) => v[0] + (v[1] - v[0]) * Math.sin(t * Math.PI), dye, capA: true, capB: true });
    });
    // the socket: a gold rim, a black one round it, and a brow of plates over it
    const rim = lensShape(W + 1.0, Hh + 1.0); rim.holes.push(lensShape(W, Hh));
    g.extrude(rim, 0.5, { p: [0, EY, zf - 0.04], v: 0.6, dye: 'brass' });
    const rim2 = lensShape(W + 2.6, Hh + 2.4); rim2.holes.push(lensShape(W + 1.2, Hh + 1.1));
    g.extrude(rim2, 0.3, { p: [0, EY, zf - 0.02], v: 0.1 });
    for (let i = 0; i < 7; i++) {                    // a crest of gold beads, from the brow to the point
      const t = i / 6, y = EY + 5.4 + t * 9.6, r = 0.95 - t * 0.62;
      g.sph(1, 10, 7, { p: [0, y, zf + 0.12], s: [r * 1.15, r * 0.7, 0.55], v: [0.24, 0.6], dye: 'brass' });
    }
    for (let i = -4; i <= 4; i++) {                  // and under the socket a beard of short pipes
      const px = i * 0.92, top = EY - 4.1 - Math.abs(i) * -0.12, len = 5.2 - Math.abs(i) * 0.75;
      g.cyl(0.4, 0.4, len, 8, { p: [px, top - len / 2, zf + 0.1], v: [0.03, 0.16] });
      g.cyl(0.46, 0.46, 0.3, 8, { p: [px, top - len, zf + 0.1], v: 0.4, dye: 'brass' });
    }
  });
  const m = g.mesh(MAT.toon, false);
  A.group.add(m);
  A.eyeSpire = m;

  // live parts: the ball, blue on blue, and the iris (scaled in y to blink)
  const eye = new THREE.Group();
  const [ex, ez] = pol(th, R0 - (zf - 0.46));
  eye.position.set(ex, EY, ez); eye.rotation.y = yaw;
  const sg = new Geo({ dye: 'eyeball' });
  sg.extrude(lensShape(W, Hh), 0.06, { v: 0.56 });
  for (const k of [0.86, 0.7]) { const q = lensShape(W * k, Hh * k); q.holes.push(lensShape(W * k - 0.22, Hh * k - 0.14)); sg.extrude(q, 0.02, { p: [0, 0, 0.07], v: 0.8 }); }      // rings of light in it, like depth marks
  const sclera = sg.mesh(MAT.own, false);
  const ig = new Geo({ dye: 'gaze' }), disc = (r, d, o) => ig.cyl(r, r, 0.08, 40, { r: [Math.PI / 2, 0, 0], p: [0, 0, d], ...o });
  disc(2.62, 0.12, { v: 0.0, dye: 'ink' }); disc(2.36, 0.14, { v: 2.4 }); disc(2.12, 0.16, { v: 0.36 }); disc(1.86, 0.18, { v: 2.4 });
  for (let i = 0; i < 12; i++) {                     // the blades of the iris, as in a lens: each laid across at a slant
    const a = (i / 12) * TAU, b = a + 0.62, P = (r, q) => [Math.cos(q) * r, Math.sin(q) * r, 0.24];
    ig.beam(P(1.82, a), P(1.02, b), 0.1, 0.02, { v: 0.3 });
  }
  disc(1.02, 0.2, { v: 0, dye: 'ink' }); disc(0.34, 0.23, { v: 2.4 });
  const iris = ig.mesh(MAT.own, false);
  eye.add(sclera, iris);
  A.group.add(eye);
  const glow = toned(glowSprite(42, 0.4), 0x58b4f4);
  const [gx, gz] = pol(th, R0 - zf - 1.5);
  glow.position.set(gx, EY, gz);
  A.group.add(glow);
  A.eye = { group: eye, iris, sclera, glow, x: ex, y: EY, z: ez, yaw, px: 0, py: -0.5 };
}

// ------------------------------------------------------------------ the throne + the two great heads
function buildMonuments(A) {
  const g = new Geo({ dye: 'wall' });
  // The Emperor's box: a stepped dais, and behind the throne a tall golden cowl, rib within rib, the same as round the Eye.
  {
    const th = FAR_ANG, [x, z] = pol(th, R + 1.5);
    const Y = WALL_H + 0.42;
    g.at([x, 0, z], [0, yawIn(th), 0], (g) => {
      g.box(5.8, 0.6, 5.0, { p: [0, Y + 0.05, 0.5], v: [0.06, 0.18] });
      g.box(5.9, 0.14, 0.2, { p: [0, Y + 0.36, 3.0], v: 0.6, dye: 'brass' });
      for (let k = -4; k <= 4; k++) g.cyl(0.2, 0.2, 0.95, 8, { p: [k * 0.62, Y + 0.86, 2.86], v: [0.1, 0.32] });          // a parapet of short pipes
      g.box(5.9, 0.14, 0.5, { p: [0, Y + 1.38, 2.86], v: 0.52, dye: 'brass' });
      g.box(3.6, 0.3, 2.6, { p: [0, Y + 0.5, -0.3], v: 0.24 }); g.box(2.6, 0.3, 1.9, { p: [0, Y + 0.8, -0.5], v: 0.3 });
      // the cowl, 8 m high
      const K = 0.36, base = Y + 0.3 + 11.5 * K, line = (k) => smoothed(cowl(k), 3).map(([a, b]) => new THREE.Vector2(a * K, b * K));
      g.extrude(new THREE.Shape(line(1)), 0.5, { p: [0, base, -1.9], v: 0.05, dye: 'spire' });
      [[1, 0.2, 'brass', 0.62], [0.86, 0.13, 'brass', 0.46], [0.73, 0.15, 'spire', 0.12], [0.6, 0.11, 'brass', 0.56], [0.48, 0.13, 'spire', 0.12]].forEach(([k, r, dye, v]) => g.sweep(smoothed(cowl(k), 3).map(([a, b]) => [a * K, base + b * K, -1.32]), r, { sides: 6, v: [v * 0.6, v], dye, capA: true, capB: true }));
      for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const h = 5.4 - k * 1.25; g.cyl(0.26, 0.26, h, 8, { p: [s * (4.2 - 1.4 + k * 0.56), Y + h / 2, -1.9], v: [0.06, 0.3], dye: 'spire' }); g.cyl(0.3, 0.3, 0.16, 8, { p: [s * (2.8 + k * 0.56), Y + h, -1.9], v: 0.6, dye: 'brass' }); }
      g.octa(0.36, { p: [0, base + 1.6, -1.1], v: 2.2, dye: 'iris' });
      // the throne and who sits on it, in a high collar
      g.box(1.5, 2.6, 0.4, { p: [0, Y + 2.0, -1.0], v: [0.3, 0.55], dye: 'brass' });
      g.box(1.5, 0.7, 1.1, { p: [0, Y + 1.15, -0.35], v: 0.36, dye: 'brass' });
      g.cyl(0.32, 0.7, 1.4, 8, { p: [0, Y + 2.1, -0.3], v: [0.62, 0.86], dye: 'chalk' });
      g.cyl(0.52, 0.24, 0.42, 10, { p: [0, Y + 2.78, -0.34], v: [0.3, 0.6], dye: 'brass' });
      g.sph(0.26, 8, 6, { p: [0, Y + 3.0, -0.26], v: 0.9, dye: 'pallor' });
      g.cyl(0.2, 0.27, 0.34, 8, { p: [0, Y + 3.24, -0.3], v: [0.4, 0.7], dye: 'brass' });
      for (const s of [-1, 1]) { // the guard: smooth helmets, no faces
        g.cyl(0.24, 0.4, 1.6, 8, { p: [s * 1.9, Y + 1.45, 0.5], v: [0.06, 0.2], dye: 'spire' });
        g.sph(0.24, 8, 6, { p: [s * 1.9, Y + 2.44, 0.5], s: [1, 1.2, 1.1], v: 0.24, dye: 'iron' });
        g.box(0.34, 0.05, 0.1, { p: [s * 1.9, Y + 2.46, 0.74], v: 1.4, dye: 'gilt' });
        g.cyl(0.035, 0.035, 3.2, 4, { p: [s * 2.25, Y + 2.2, 0.7], v: 0.5, dye: 'brass' });
        g.cone(0.1, 0.5, 4, { p: [s * 2.25, Y + 4.0, 0.7], v: 0.85, dye: 'iron' });
      }
    });
    A.box = { x, z, y: Y + 2.5 };
  }
  // Two great heads of tarnished bronze look down on the pit, their eyes shut. Hoses run from the nose down into the plinth.
  for (const b of [FAR_B - 6, FAR_B + 6]) {
    const th = b * DTH, [x, z] = pol(th, 28.4), y0 = 10.5, HH = 9.6;
    g.at([x, 0, z], [0, yawIn(th), 0], (g) => {
      g.box(5.2, y0, 4.6, { p: [0, y0 / 2, 0], v: [0.05, 0.2] });
      g.box(5.7, 0.5, 5.1, { p: [0, y0, 0], v: 0.2 }); g.box(5.7, 0.12, 0.14, { p: [0, y0 + 0.2, 2.56], v: 0.6, dye: 'brass' });
      for (let k = -2; k <= 2; k++) g.cyl(0.36, 0.36, y0 - 0.6, 8, { p: [k * 0.95, y0 / 2 - 0.2, 2.24], v: [0.05, 0.24] });
      const bump = (a, b0, sx, sy) => Math.exp(-(a * a) / (sx * sx) - (b0 * b0) / (sy * sy));
      // u: 0 at the chin, 1 at the top of the skull. a: round it, the face looking along +Z
      const face = (u, a) => {
        const v = u * 2 - 1, w = 2.55 * Math.pow(Math.max(0, 1 - Math.abs(v) ** 2.4), 0.5) * (0.72 + 0.34 * Math.sin(u * 2.4)), q = Math.PI / 2 - a, X = Math.sin(q), Z = Math.cos(q), f = Math.max(0, Z), d = Math.abs(X);
        let out = 0;
        if (f > 0) {
          out += 0.78 * bump(X, u - 0.4, 0.15, 0.075) + 0.52 * bump(X, u - 0.5, 0.1, 0.13);               // the nose
          out += 0.42 * bump(d - 0.38, u - 0.665, 0.34, 0.04);                                             // the brows
          out -= 0.62 * bump(d - 0.42, u - 0.575, 0.24, 0.055); out += 0.46 * bump(d - 0.42, u - 0.56, 0.17, 0.04);      // sockets, and the shut lids in them
          out += 0.34 * bump(X, u - 0.278, 0.27, 0.026) + 0.38 * bump(X, u - 0.215, 0.22, 0.03) - 0.3 * bump(X, u - 0.248, 0.32, 0.013);      // lips
          out += 0.24 * bump(X, u - 0.08, 0.24, 0.06) + 0.26 * bump(d - 0.62, u - 0.42, 0.25, 0.09);       // chin and cheekbones
        }
        return [X * w, u * HH, Z * w * (Z > 0 ? 0.92 : 1.2) - (Z < 0 ? 1.0 * u * u * -Z : 0) + out * f];
      };
      // the head is turned to the light, and tipped back a little
      g.at([0, y0 + 0.1, 0], [-0.4, (SCREEN_YAW - yawIn(th)) * 0.55, 0], (g) => {
        g.shell(face, [0.005, 0.03, 0.06, 0.09, 0.13, 0.17, 0.2, 0.225, 0.248, 0.27, 0.29, 0.32, 0.36, 0.4, 0.44, 0.48, 0.51, 0.53, 0.55, 0.57, 0.59, 0.61, 0.635, 0.66, 0.69, 0.72], 34, { v: 0.42, dye: 'verdigris', sm: true });
        g.shell((u, a) => { const [x, y, z] = face(u, a), k = 1.035; return [x * k, y, z * k + 0.05]; }, [0.7, 0.705, 0.78, 0.86, 0.93, 0.975, 0.995], 24, { v: 0.34, dye: 'brass', sm: true });      // a cap of gold over the skull
        for (const s of [-1, 1]) {
          const q = (u, X, lift) => { const p = face(u, Math.PI / 2 - Math.asin(X)); return [p[0], p[1], p[2] + lift]; };
          g.sweep([q(0.553, s * 0.2, 0.04), q(0.538, s * 0.32, 0.05), q(0.533, s * 0.43, 0.05), q(0.542, s * 0.56, 0.05), q(0.562, s * 0.68, 0.04)], 0.075, { sides: 5, v: 1.2, dye: 'gilt' });      // a line of gold where the lids meet
          g.sweep([[s * 0.16, 3.62, 2.9], [s * 0.5, 3.3, 3.15], [s * 1.2, 3.0, 2.95], [s * 1.95, 3.1, 2.2], [s * 2.4, 3.7, 1.2], [s * 2.5, 4.4, 0.4]], 0.2, { sides: 7, v: [0.14, 0.34], dye: 'spire' });      // the hose from the nose round to the ear
          g.cyl(0.8, 0.8, 0.5, 14, { p: [s * 2.42, 4.9, 0.1], r: [0, 0, Math.PI / 2], v: 0.44, dye: 'brass' }); g.cyl(0.46, 0.46, 0.66, 12, { p: [s * 2.46, 4.9, 0.1], r: [0, 0, Math.PI / 2], v: 0.06, dye: 'spire' });      // a drum over the ear
        }
        const F = (u, X, lift) => { const p = face(u, Math.PI / 2 - Math.asin(X)); return [p[0], p[1], p[2] + lift]; };
        g.sweep([F(0.63, 0, -0.1), F(0.56, 0, -0.02), F(0.47, 0, 0.1), F(0.41, 0, 0.2), F(0.375, 0, -0.05)], (t) => 0.14 + 0.2 * t * t, { sides: 6, v: 0.58, dye: 'verdigris', capA: true, capB: true });      // the nose
        for (const s of [-1, 1]) g.sweep([F(0.6, s * 0.1, 0.02), F(0.665, s * 0.3, 0.06), F(0.668, s * 0.52, 0.06), F(0.63, s * 0.74, 0.04)], (t) => 0.13 * (1 - 0.5 * t), { sides: 5, v: 0.56, dye: 'verdigris', capB: true });      // the brows
        for (const [u, w, v, r] of [[0.282, 0.26, 0.5, 0.13], [0.25, 0.3, 0.06, 0.05], [0.212, 0.2, 0.58, 0.15]]) g.sweep([F(u + 0.004, -w, -0.02), F(u, -w * 0.4, 0.04), F(u, 0, 0.04), F(u, w * 0.4, 0.04), F(u + 0.004, w, -0.02)], (t) => r * (0.4 + 0.6 * Math.sin(t * Math.PI)), { sides: 5, v, dye: 'verdigris', capA: true, capB: true });      // the mouth
        const ridge = []; for (let i = 0; i <= 9; i++) { const u = 0.7 + 0.29 * (i / 9), p = face(u, Math.PI / 2); ridge.push([0, p[1] + 0.05, p[2] + 0.12]); } for (let i = 8; i >= 3; i--) { const u = 0.7 + 0.29 * (i / 9), p = face(u, -Math.PI / 2); ridge.push([0, p[1] + 0.05, p[2] - 0.12]); }
        g.sweep(ridge, 0.26, { sides: 7, v: 0.5, dye: 'brass' });                                           // a ridge over the crown
      });
      g.cyl(1.7, 2.1, 1.4, 14, { p: [0, y0 + 0.5, -0.5], v: [0.06, 0.24], dye: 'spire' });
    });
  }

  // Woven hangings, each on a straight rod
  const cloth = (aspect, seed, hues) => {
    const m = new THREE.MeshToonMaterial({ map: makePennantTexture(aspect, seed, hues), gradientMap: MAT.gradient, alphaTest: 0.5, side: THREE.DoubleSide });
    m.onBeforeCompile = painted({ value: dyeId('rag') });
    return m;
  };
  const CLAY = ['#7a3428', '#e0a860'], TEAL = ['#15555a', '#e6b878'];
  const plane = new THREE.PlaneGeometry(1, 1);
  plane.translate(0, -0.5, 0); // hang from top edge
  const addBanner = (th, r, y, w, h, seed, hues) => {
    const [x, z] = pol(th, r), yaw = yawIn(th);
    const m = new THREE.Mesh(plane, cloth(h / w, seed, hues));
    m.position.set(x, y, z); m.rotation.y = yaw; m.scale.set(w, h, 1);
    m.castShadow = true;
    A.group.add(m);
    A.banners.push({ m, ph: Math.random() * TAU });
    g.at([x, y, z], [0, yaw, 0], (g) => { g.seg([-w * 0.58, 0, 0.05], [w * 0.58, 0, 0.05], 0.08, 0.08, 6, { v: 0.5, dye: 'brass' }); for (const k of [-1, 1]) g.cyl(0.15, 0.15, 0.16, 8, { p: [k * w * 0.58, 0, 0.05], r: [0, 0, Math.PI / 2], v: 0.6, dye: 'brass' }); });
  };
  addBanner((FAR_B - 2) * DTH + DTH / 2, R - 0.3, WALL_H - 0.5, 1.7, 2.3, 1, CLAY);
  addBanner((FAR_B + 1) * DTH + DTH / 2, R - 0.3, WALL_H - 0.5, 1.7, 2.3, 2, CLAY);
  addBanner(FAR_ANG, R - 1.42, WALL_H + 0.1, 3.1, 3.3, 3, TEAL);
  A.monumentMesh = g.mesh(); A.monumentMesh.castShadow = false;
  A.group.add(A.monumentMesh);
}

// ------------------------------------------------------------------ hull, deck, underside
function buildHull(A) {
  const g = new Geo({ dye: 'wall' });
  const off = 9, HR = 38;
  const [cx, cz] = pol(FAR_ANG, off);
  const shape = new THREE.Shape();
  shape.absarc(cx, cz, HR, 0, TAU, false);
  const hole = new THREE.Path(); hole.absarc(0, 0, R, 0, TAU, true); shape.holes.push(hole);
  const eg = new THREE.ExtrudeGeometry(shape, { depth: PIT_DEPTH + 1.5, bevelEnabled: false, curveSegments: 40 });
  eg.rotateX(Math.PI / 2);
  g.add(eg, { p: [0, -0.05, 0], v: 0.05 });
  // shaft ribs (seen when the floor drops), each held by a hoop, no two at one height
  const rngR = makeRng(37);
  for (let i = 0; i < 24; i++) {
    const th = (i + 0.5) * (TAU / 24), [x, z] = pol(th, R + 0.12);
    g.box(1.2, PIT_DEPTH + 1, 0.6, { p: [x, -(PIT_DEPTH + 1) / 2 - 0.5, z], r: [0, yawIn(th), 0], v: [0.05, 0.3] });
    g.box(1.34, rngR.range(0.16, 0.34), 0.82, { p: [x, rngR.range(-8.6, -3), z], r: [0, yawIn(th), 0], v: rngR.range(0.4, 0.62), dye: 'brass' });
  }
  // a plain drum hull: two bands, and a ring of round-headed windows, some of them lit
  g.tube(HR + 0.03, HR + 0.03, PIT_DEPTH + 1.5, 72, { p: [cx, -0.05 - (PIT_DEPTH + 1.5) / 2, cz], v: [0.05, 0.2] });
  g.torus(HR + 0.25, 0.55, 5, 72, { p: [cx, -0.3, cz], r: [Math.PI / 2, 0, 0], v: 0.17, dye: 'bone' });
  g.torus(HR + 0.3, 0.45, 5, 72, { p: [cx, -10.5, cz], r: [Math.PI / 2, 0, 0], v: 0.22 });
  const rngW = makeRng(12);
  for (let i = 0; i < 40; i++) {
    const th = (i / 40) * TAU + 0.1 + rngW.range(-0.03, 0.03), k = rngW.range(0.7, 1.25), lit = rngW.chance(0.6);
    g.at([cx + Math.cos(th) * (HR + 0.05), -5.2 + rngW.range(-0.5, 0.5), cz + Math.sin(th) * (HR + 0.05)], [0, yawIn(th), 0], (g) => {
      g.sph(1, 8, 6, { p: [0, 0, 0], s: [0.62 * k, 1.25 * k, 0.22], v: 0.05 });
      if (lit) g.sph(1, 8, 6, { p: [0, 0, 0], s: [0.34 * k, 0.9 * k, 0.3], v: rngW.range(0.35, 0.62), ink: 0, dye: 'window' });
    });
  }
  // underside: inverted cone, hanging spires, reactor ring
  g.cyl(HR, 10, 24, 24, { p: [cx, -PIT_DEPTH - 1.5 - 12, cz], v: [0.04, 0.2] });
  g.cyl(10, 6.5, 6, 12, { p: [cx, -PIT_DEPTH - 28.5, cz], v: [0.1, 0.3] });
  g.torus(12.5, 0.6, 5, 32, { p: [cx, -PIT_DEPTH - 26, cz], r: [Math.PI / 2, 0, 0], v: 1.9, dye: 'chill' });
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
    const gl = toned(glowSprite(sp.s, sp.o), 0xffcf86);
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
  // the hangings stir
  for (const b of A.banners) b.m.rotation.x = 0.02 + Math.sin(t * 0.9 + b.ph) * 0.02;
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
    if (A.shut) open = 0;                             // for good (titleview.js)
    A.eyeOpen = damp(A.eyeOpen, Math.max(0.04, open) * (1 + A.eyeWide * 0.12), 30, realDt);
    E.group.scale.y = A.eyeOpen;
    A.eyeWide = Math.max(0, A.eyeWide - realDt * 0.4);
    E.glow.material.opacity = (0.26 + Math.sin(t * 1.3) * 0.04 + A.eyeWide * 0.3) * Math.min(1, A.eyeOpen);
    E.glow.scale.setScalar(40 + A.eyeWide * 18);
  }
  for (const q of A.beacons) q.m.material.opacity = 0.08 + 0.5 * Math.pow(0.5 + 0.5 * Math.sin(t * 1.1 + q.ph), 6);
  // its gaze on the sand
  A.gaze.position.x = damp(A.gaze.position.x, A.watch.x, 2.2, realDt);
  A.gaze.position.z = damp(A.gaze.position.z, A.watch.z, 2.2, realDt);
  A.gaze.position.y = (A.watch.y || 0) + 0.06;
  A.gaze.material.opacity = (0.21 + Math.sin(t * 1.3) * 0.02 + A.eyeWide * 0.12) * Math.min(1, A.eyeOpen);        // when it blinks, the light goes with it

  // gates
  for (const gt of A.gates) {
    gt.open = damp(gt.open, gt.target, 5, realDt);
    gt.mesh.position.y = -5.3 * gt.open;
    gt.eye.scale.y = 0.08 + 0.92 * gt.open;
  }
  // pyres can sink away for rounds that need a clear floor
  const py = A.pyresOn ? 0 : -4.6;
  if (Math.abs(A.pyreY - py) > 0.002) {
    A.pyreY = damp(A.pyreY, py, 4, dt);
    A.pyreGroup.position.y = A.pyreY;
    // the fire dies as its pyre goes under, so no flame is left poking through the floor
  }
  // floor lift (abyss rounds), and low ground lies in the shade of what has risen out of it
  const deep = A.deep;
  A.deep = damp(A.deep, A.relief, 4, dt);
  if (Math.abs(A.deep - deep) > 1e-4 || Math.abs(A.floorY - A.floorTarget) > 0.001) {
    const dir = Math.sign(A.floorTarget - A.floorY);
    A.floorY += dir * 7.5 * dt;
    if ((dir > 0 && A.floorY > A.floorTarget) || (dir < 0 && A.floorY < A.floorTarget)) A.floorY = A.floorTarget;
    A.floorGroup.position.y = A.floorY;
    const d = (1 - Math.min(1, -A.floorY / PIT_DEPTH) * 0.93) * (1 - 0.42 * A.deep);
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
