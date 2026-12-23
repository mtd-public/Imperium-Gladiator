// The arena set: a pit of light in a black colosseum, under six black spires and the Eye.
// Tall architecture stands only on the far (up-screen) side, so the camera always has a clear view of the pit; the
// near side is a low black rim with a chain. What stands round the pit is nearly black: the light belongs to the fight.

import { THREE, Geo, MAT, gfx, tint, archShape, archFrameShape, glowSprite, firelit, dyed, dyeId, faded, toned, setMood } from '../core/gfx.js';
import { Lights, Bits, SPARK, standingFire } from '../core/sprites.js';
import { ARENA_R as R, WALL_T, FAR_ANG, PIT_DEPTH, ACCENT, RAMP } from '../config.js';
import { TAU, makeRng, damp, clamp01 } from '../core/util.js';
import { makeFloorTexture, makeSandTexture, makePennantTexture, HATCHES } from './floortex.js';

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
    setMood(mood, secs);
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
const painted = (dye) => (shader) => {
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
  A.floorPatch = painted(A.floorDye);
  mat.onBeforeCompile = A.floorPatch;
  const floor = new THREE.Mesh(new THREE.CircleGeometry(R, 96), mat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  A.floor = floor; A.floorMat = mat;
  A.floorGroup.add(floor);

  // Four pyres standing in the pit: cover, landmarks and light. Each is a hand that holds a bowl of fire.
  const g = new Geo({ dye: 'wall' });
  for (let i = 0; i < 4; i++) {
    const th = FAR_ANG + Math.PI / 4 + i * (Math.PI / 2);
    const [x, z] = pol(th, PYRE_R);
    A.pyres.push({ x, z, r: 1.05 });
    g.at([x, 0, z], [0, yawIn(th) + i * 0.9, 0], (g) => {
      g.cyl(1.0, 1.3, 0.34, 9, { p: [0, 0.17, 0], v: [0.12, 0.3] });
      g.cyl(0.66, 0.9, 0.3, 9, { p: [0, 0.48, 0], v: [0.16, 0.34] });
      // a wrist, ringed and a little bent
      const n = 9, wrist = Array.from({ length: n + 1 }, (_, k) => { const t = k / n; return [Math.sin(t * 3.1) * 0.2, 0.55 + t * 2.3, Math.sin(t * 5.2) * 0.09]; });
      g.sweep(wrist, (t, k) => (0.52 - 0.24 * Math.sin(Math.min(1, t * 1.25) * Math.PI)) * (k % 2 ? 1.12 : 0.88), { sides: 7, v: (t, k) => (k % 2 ? 0.3 : 0.12), dye: 'bone' });
      for (const [a, y] of [[0.3, 1.25], [2.5, 1.6], [4.4, 1.95]]) g.box(0.12, 0.34, 0.08, { p: [Math.sin(a) * 0.3 + 0.16, y, Math.cos(a) * 0.3], r: [0, a, 0], c: [ACCENT.fire.deep, ACCENT.fire.core] });   // it is hot inside
      g.cyl(0.92, 0.42, 0.5, 9, { p: [0, 3.0, 0], v: [0.16, 0.34], dye: 'rust' });
      g.cyl(0.78, 0.78, 0.1, 9, { p: [0, 3.23, 0], v: 0.04, dye: 'rust' });
      for (let k = 0; k < 5; k++) {        // the fingers: up round the bowl, and their nails out over it
        const a = (k / 5) * TAU + 0.3, P = (r, y) => [Math.sin(a) * r, y, Math.cos(a) * r];
        g.sweep([P(0.34, 2.6), P(0.86, 2.72), P(1.16, 3.1), P(1.14, 3.55), P(0.98, 3.86), P(1.02, 4.12)], (t) => 0.17 * (1 - t) ** 0.8 + 0.02, { sides: 5, v: [0.14, 0.42], dye: 'bone' });
      }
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
// Deliberately plain: one black band of wall with a spine along its top that falls away towards the viewer and curls
// up at both ends; and on the near side a low black rim, out of which a few thorns have grown, never in step.
function wedge(w, h0, h1, d) {                     // a slab whose top runs from h0 (at -x) to h1 (at +x)
  const b = new THREE.BoxGeometry(w, 1, d).translate(0, 0.5, 0), P = b.attributes.position;
  for (let i = 0; i < P.count; i++) if (P.getY(i) > 0.5) P.setY(i, P.getX(i) < 0 ? h0 : h1);
  return b;
}
function buildWall(A) {
  const g = new Geo({ dye: 'wall' }), far = new Geo({ dye: 'spire' });       // far: what throws no shadow on the pit (the floor has the shadows of the spires painted on it)
  const wIn = 2 * R * Math.tan(DTH / 2), wOut = 2 * (R + WALL_T) * Math.tan(DTH / 2) + 0.04;
  const rngF = makeRng(91);
  let bare = 1;                                     // how many more stretches of the rim stay without a thorn

  for (let i = 0; i < SEG; i++) {
    if (GATE_SEGS.has(i)) continue;
    const h0 = wallH(kOf(i)), h1 = wallH(kOf(i + 1)), th = (i + 0.5) * DTH, near = kOf(i + 0.5) > 15.5;
    const [x, z] = pol(th, R + WALL_T / 2);
    g.at([x, 0, z], [0, yawIn(th), 0], (g) => {
      const zf = WALL_T / 2; // inner face
      g.add(wedge(wOut, h0, h1, WALL_T), { v: near ? [0.03, 0.12] : [0.04, 0.2] });
      if (near) {                                    // (evenly spaced, or with anything strung between them, they would be a fence)
        if (bare-- > 0) return;
        bare = rngF.chance(0.35) ? 0 : rngF.chance(0.6) ? 1 : 2;
        const dir = rngF.chance(0.5) ? 1 : -1, big = rngF.range(0.8, 1.25);
        const hook = crookPath(rngF, { x0: rngF.range(-0.3, 0.3) * wIn, y0: h0 - 0.2, z0: zf - 0.3, th0: rngF.range(-0.35, 0.35), len: 1.15 * big, n: 5, kink: 0.12, dir, turns: 0.85, curlR: 0.42 * big });
        g.sweep(hook.pts, (t) => 0.3 * big * (1 - t) ** 0.85 + 0.03, { sides: 6, v: [0.05, 0.22], dye: 'spire' });
      } else if (i % 3 === 0 && i !== FAR_B && h0 >= 2.5) { // a brazier on a hooked corbel
        g.sweep([[-wIn / 2, h0 - 1.1, zf - 0.1], [-wIn / 2, h0 - 0.7, zf + 0.35], [-wIn / 2, h0 - 0.05, zf + 0.42], [-wIn / 2, h0 + 0.5, zf + 0.16]], (t) => 0.1 + 0.16 * t, { sides: 5, v: [0.06, 0.22], dye: 'spire' });
        g.cyl(0.5, 0.24, 0.36, 7, { p: [-wIn / 2, h0 + 0.9, zf + 0.1], v: [0.16, 0.4], dye: 'rust' });
        const [fx, fz] = pol(i * DTH, R - 0.1);
        A.flames.push({ x: fx, y: h0 + 1.14, z: fz, s: 0.8 });
      }
    });
  }

  // the spine along the top, and a thin pale lip under it where the light catches the edge
  const crest = [], lip = [], END = 16.2;
  const tail = (s) => {                              // at each end it runs down onto the rim and curls up
    const pts = [], th0 = (FAR_B + s * END) * DTH; let u = 0, y = RIM_H + 0.12, a = -0.05, r = 1.5;
    for (let i = 0; i < 24; i++) { a += 0.34; u += Math.cos(a) * r * 0.34; y += Math.sin(a) * r * 0.34; r *= 0.9; const [x, z] = pol(th0 + (s * u) / R, R + WALL_T * 0.55); pts.push([x, y, z]); }
    return pts;
  };
  for (let k = -END; k <= END + 0.01; k += 0.45) { const th = (FAR_B + k) * DTH, h = wallH(Math.abs(k)), [x, z] = pol(th, R + WALL_T * 0.55), [lx, lz] = pol(th, R + 0.02); crest.push([x, h + 0.12, z]); lip.push([lx, h - 0.06, lz]); }
  const L = tail(-1).reverse(), all = [...L, ...crest, ...tail(1)];
  far.sweep(all, (t, i) => { const e = Math.min(1, Math.min(i, all.length - 1 - i) / 26); return (0.09 + 0.5 * e ** 0.8) * (i % 2 ? 1.12 : 0.86); }, { sides: 6, v: (t, i) => (i % 2 ? 0.17 : 0.05) });
  far.sweep(lip, 0.075, { sides: 4, v: 0.44, dye: 'bone' });

  // Gatehouses: a blunt black block, a pale arch, two tusks curving in over the gate, and above it an eye that is shut
  // until something comes out.
  const gateFrame = archFrameShape(3.0, 2.3, 0.4, 1);
  const gateHole = archShape(3.0, 2.3, 1);
  const eg = new Geo({ dye: 'eyeball' });
  eg.extrude(lensShape(1.3, 0.72), 0.05, { v: 1.0 });
  eg.cyl(0.28, 0.28, 0.05, 12, { r: [Math.PI / 2, 0, 0], p: [0, 0, 0.06], v: 1.6, dye: 'gaze' });
  eg.extrude(lensShape(0.46, 0.15), 0.03, { p: [0, 0, 0.09], r: [0, 0, Math.PI / 2], v: 0, dye: 'ink' });
  const eyeGeo = eg.build(), rng = makeRng(7);
  for (const b of GATE_BOUNDS) {
    const th = b * DTH, yaw = yawIn(th);
    const [x, z] = pol(th, R + WALL_T / 2 - 0.1);
    const zf = 2.0; // front face (toward pit) in local z
    for (const q of [g, far]) q.at([x, 0, z], [0, yaw, 0], (q) => {
      if (q === g) {
        g.box(5.7, 6.6, WALL_T + 1.0, { p: [0, 3.3, 0.2], v: [0.04, 0.17] });
        g.extrude(gateFrame, 0.36, { p: [0, 0, zf - 0.02], v: 0.46, dye: 'bone' }, 'gateF');
        g.extrude(gateHole, 0.05, { p: [0, 0, zf], v: 0.02 }, 'gateH');
        g.extrude(lensShape(1.95, 1.2), 0.08, { p: [0, 5.72, zf - 0.02], v: 0.36, dye: 'bone' });
        g.extrude(lensShape(1.6, 0.92), 0.05, { p: [0, 5.72, zf + 0.03], v: 0.02 });
        return;
      }
      q.box(6.1, 0.34, WALL_T + 1.5, { p: [0, 6.77, 0.2], v: 0.1 });
      q.box(6.1, 0.06, 0.08, { p: [0, 6.93, zf + 0.2], v: 0.42, dye: 'bone' });
      for (const s of [-1, 1]) {
        const T = crookPath(rng, { x0: s * 3.35, y0: 0, z0: 1.5, th0: s * 0.22, len: 8.2, n: 8, lean: -s * 0.75, kink: 0.03, dir: -s, turns: 0.5, curlR: 1.7 });
        q.sweep(T.pts, (t, i) => (0.86 * Math.pow(1 - T.L[i] / T.tot, 0.8) + 0.03) * (i % 2 ? 1.08 : 0.94), { sides: 6, v: (t, i) => (i % 2 ? 0.26 : 0.08), capA: true, dye: 'bone' });
      }
    });
    // Portcullis: separate mesh so it can sink into the floor when the gate opens.
    const pg = new Geo({ dye: 'rust' });
    const topAt = (px) => 2.3 + Math.sqrt(Math.max(0, 9 - (Math.abs(px) + 1.5) ** 2)) - 0.04;
    for (let s = -3; s <= 3; s++) {
      const px = s * 0.4, ht = topAt(px);
      pg.cyl(0.055, 0.055, ht, 5, { p: [px, ht / 2, 0], v: 0.3 });
    }
    for (const y of [0.7, 1.55, 2.4, 3.3, 4.1]) {
      const hw = y <= 2.3 ? 1.5 : Math.sqrt(Math.max(0, 9 - (y - 2.3) ** 2)) - 1.5;
      if (hw > 0.1) pg.box(hw * 2, 0.085, 0.085, { p: [0, y, 0], v: 0.3 });
    }
    const front = R + WALL_T / 2 - 0.1 - zf, pm = pg.mesh();
    const [px, pz] = pol(th, front - 0.1);
    pm.position.set(px, 0, pz); pm.rotation.y = yaw;
    A.group.add(pm);
    const eye = new THREE.Mesh(eyeGeo, MAT.toon), [ex, ez] = pol(th, front - 0.09);
    eye.position.set(ex, 5.72, ez); eye.rotation.y = yaw; eye.scale.y = 0.08;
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

// ------------------------------------------------------------------ the black spires
// A few huge crooked towers, black from foot to tip, that lean in over the pit and wind into a spiral at the end.
// They stand against a dim moon with mist at their feet. What little is alight in them is small, so they are big; and
// now and then a pair of the lights blinks. Spire paths are authored in a screen-aligned frame (+X screen right,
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

// One crooked spire at the local origin. o: side (+1 = right of the axis), H, w (half its width at the foot), lean, curl (+1 toward
// the axis), turns, curlR; lit: how many small windows, eyes: how far up (0..1) something looks out of it
function spire(g, rng, o) {
  const s = o.side ?? 1, y0 = o.y0 ?? -3;
  const P = crookPath(rng, {
    x0: o.x0 ?? 0, y0, z0: o.z0 ?? 0, th0: o.th0 ?? 0, len: o.H - y0, n: Math.max(9, Math.round(o.H / 3)),
    lean: -s * (o.lean ?? 0.1), kink: o.kink ?? 0.075, kinks: o.kinks ?? 2.2, dir: -s * (o.curl ?? 1), turns: o.turns ?? 1.3, curlR: o.curlR ?? 5,
  });
  const { pts, trunkN, L, tot } = P;
  const rad = (i) => o.w * (0.03 + 0.97 * Math.pow(1 - L[i] / tot, 0.92)) + o.w * 0.75 * Math.pow(Math.max(0, 1 - L[i] / 13), 2);
  g.sweep(pts, (t, i) => rad(i) * (i < trunkN && i % 2 ? 1.05 : 1), { sides: 7, phase: 0.25, v: (t, i) => 0.008 + 0.05 * (L[i] / tot) });
  for (let i = 3; i < trunkN - 1; i += 4) { // a knuckle here and there
    const a = pts[i - 1], b = pts[i + 1], p = pts[i], r = rad(i) * 1.15 + 0.05;
    let dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]; const dl = Math.hypot(dx, dy, dz); dx /= dl; dy /= dl; dz /= dl;
    const h = 0.25 + r * 0.12;
    g.seg([p[0] - dx * h, p[1] - dy * h, p[2] - dz * h], [p[0] + dx * h, p[1] + dy * h, p[2] + dz * h], r, r * 0.95, 7, { v: 0.085 });
  }
  const on = (t) => { const f = t * (trunkN - 1), i = Math.floor(f), k = f - i, q = Math.min(trunkN - 1, i + 1); return [0, 1, 2].map((c) => pts[i][c] + (pts[q][c] - pts[i][c]) * k).concat(rad(i)); };
  for (let k = 0; k < (o.lit ?? 0); k++) { // round windows, no two on a level and none in a row
    const [x, y, z, r] = on(rng.range(0.3, 0.85)), a = rng.range(-0.5, 0.5);
    g.sph(1, 7, 5, { p: [x + Math.sin(a) * r * 0.96, y, z + Math.cos(a) * r * 0.96], s: [0.2, rng.range(0.34, 0.5), 0.1], v: rng.range(0.55, 0.95), dye: 'window' });
  }
  if (o.eyes) { const [x, y, z, r] = on(o.eyes); P.look = [x, y, z + r * 1.02, r]; }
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
  g.sweep(pts, (t, i) => (w * Math.pow(1 - t, 0.8) + 0.05) * (i % 2 ? 1.16 : 0.9), { sides: 6, v: (t, i) => (i % 2 ? 0.2 : 0.045), dye: 'bone' });
  g.cyl(w * 1.45, w * 1.9, 1.7, 6, { p: [0, 11.2, -0.35], v: [0.05, 0.22], dye: 'bone' });
}

function buildSpires(A) {
  const g = new Geo({ dye: 'spire' });
  const rng = makeRng(31);
  A.lookouts = [];
  const pair = new Geo({ dye: 'window' });           // what looks out: two round lights, side by side
  for (const q of [-1, 1]) pair.sph(1, 8, 6, { p: [q * 1.5, 0, 0], s: [0.62, 0.8, 0.3], v: 1.25 });
  const pairGeo = pair.build();
  // [k (segments off the far axis), r, H, w, lean, curl, turns, curlR, windows, how far up something looks out]
  const crown = [
    [2.7, 43.5, 76, 4.6, 0.03, -1, 1.2, 8.4, 2, 0.62],
    [5.1, 41.0, 58, 4.4, 0.11, 1, 1.35, 6.8, 2, 0.7],
    [7.6, 39.6, 41, 4.0, 0.2, -1, 1.4, 5.4, 1, 0],
    [10.3, 37.4, 26, 3.3, 0.3, 1, 1.6, 4.0, 1, 0.6],
  ];
  for (const s of [-1, 1]) for (const [k, r, H, w, lean, curl, turns, curlR, lit, eyes] of crown) {
    const [x, z] = pol((FAR_B + s * k) * DTH, r);
    g.at([x, 0, z], [0, SCREEN_YAW, 0], (g) => {
      const P = spire(g, rng, { side: s, H: H + rng.range(-3, 3), w: w * rng.range(0.94, 1.06), lean, curl, turns: turns + rng.range(-0.1, 0.1), curlR, lit, eyes: eyes && (s < 0) === (lit > 1) ? eyes : 0 });
      if (P.look) A.lookouts.push(new THREE.Vector3(P.look[0], P.look[1], P.look[2]).applyMatrix4(g.parent));
    });
  }
  const m = g.mesh(MAT.toon, false);
  A.spireMesh = m;
  A.group.add(m);
  A.lookouts = A.lookouts.map((p, i) => {
    const q = new THREE.Mesh(pairGeo, MAT.toon); q.position.copy(p); q.rotation.y = SCREEN_YAW; q.scale.setScalar(0.42);
    A.group.add(q);
    return { m: q, t: 2 + i * 1.7 };
  });

  // the cage over the stands: three great ribs a side, springing from behind the last row
  const rg = new Geo({ dye: 'spire' });
  for (const s of [-1, 1]) for (const k of [3.9, 6.4, 9.0]) {
    const th = (FAR_B + s * k) * DTH, [x, z] = pol(th, 31.7);
    rg.at([x, 0, z], [0, yawIn(th), 0], (g) => rib(g, 26 - k * 1.0, 1.25 - k * 0.035, -s, 0.35 + k * 0.05));
  }
  const ribs = rg.mesh(MAT.toon, false);
  A.ribMesh = ribs;
  A.group.add(ribs);

  buildMoon(A);
  const q = gfx.camera.quaternion, X = new THREE.Vector3(1, 0, 0).applyQuaternion(q), Y = new THREE.Vector3(0, 1, 0).applyQuaternion(q), F = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
  const place = (m, right, up, deep) => m.position.set(0, 0, 0).addScaledVector(X, right).addScaledVector(Y, up).addScaledVector(F, deep);
  // far haze, and mist lying between the last row and the feet of the spires
  for (const [sr, su, size, o] of [[34, 40, 120, 0.1], [-44, 30, 100, 0.07]]) { const gl = glowSprite(size, o); place(gl, sr, su, 200); gl.renderOrder = -4; A.group.add(toned(gl, 0x7a4fd6)); }
  for (const [sr, su, w, h, deep, o, hex] of [[0, 26, 120, 26, 20.5, 0.34, 0x8a5ae0], [-27, 23, 56, 16, 19, 0.24, 0x3f8f9a], [27, 24, 60, 18, 19.4, 0.24, 0x5a6ad0]]) {
    const gl = glowSprite(1, o); gl.scale.set(w, h, 1); place(gl, sr, su, deep); gl.renderOrder = 1; A.group.add(toned(gl, hex, 0x9a9a9a));
  }
}

// A huge dim moon hangs straight behind the Eye, so the black reads as black.
function buildMoon(A) {
  const S = 512, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const c = cv.getContext('2d'), rng = makeRng(404);
  c.beginPath(); c.arc(S / 2, S / 2, S / 2 - 2, 0, TAU); c.clip();
  const base = c.createRadialGradient(S * 0.36, S * 0.34, S * 0.05, S * 0.5, S * 0.5, S * 0.62);
  base.addColorStop(0, '#fbeec0'); base.addColorStop(0.5, '#dcc890'); base.addColorStop(1, '#8d6f7c');
  c.fillStyle = base; c.fillRect(0, 0, S, S);
  for (let i = 0; i < 9; i++) { // maria
    const x = rng.range(0.15, 0.85) * S, y = rng.range(0.15, 0.85) * S, r = rng.range(0.07, 0.2) * S;
    const gr = c.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(92,58,110,0.42)'); gr.addColorStop(1, 'rgba(92,58,110,0)');
    c.fillStyle = gr; c.beginPath(); c.ellipse(x, y, r, r * rng.range(0.6, 1), rng() * 3, 0, TAU); c.fill();
  }
  for (let i = 0; i < 46; i++) { // craters
    const x = rng() * S, y = rng() * S, r = rng.range(3, 20) * (rng.chance(0.15) ? 2 : 1);
    c.fillStyle = 'rgba(70,40,84,0.26)'; c.beginPath(); c.arc(x + r * 0.14, y + r * 0.14, r, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(255,246,214,0.36)'; c.lineWidth = Math.max(1, r * 0.14);
    c.beginPath(); c.arc(x, y, r, Math.PI * 0.85, Math.PI * 1.75); c.stroke();
  }
  // terminator: the lower right falls into shadow
  const sh = c.createRadialGradient(S * 0.24, S * 0.22, S * 0.42, S * 0.3, S * 0.28, S * 0.86);
  sh.addColorStop(0, 'rgba(24,10,44,0)'); sh.addColorStop(1, 'rgba(18,8,38,0.92)');
  c.fillStyle = sh; c.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const q = gfx.camera.quaternion;
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(q), up = new THREE.Vector3(0, 1, 0).applyQuaternion(q), fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
  const moon = new THREE.Mesh(new THREE.CircleGeometry(27, 64), faded(new THREE.MeshBasicMaterial({ map: tex, transparent: true, color: 0xd2c6bc })));
  moon.position.set(0, 0, 0).addScaledVector(right, 1.5).addScaledVector(up, 63).addScaledVector(fwd, 228);
  moon.quaternion.copy(q);
  moon.renderOrder = -3;
  A.group.add(moon);
  const halo = toned(glowSprite(110, 0.2), 0x8f9ae0);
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
  const g = new Geo({ dye: 'spire' });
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
    for (const s of [-1, 1]) spire(g, rng, { side: s, x0: s * 11.5, z0: -0.5, y0, H: 38, w: 3.8, lean: 0.1, curl: -1, turns: 1.35, curlR: 5.0, lit: 1 });   // two crooked spires fused to its flanks
    // an elongated cranium sweeps back from the brow
    const cp = [];
    for (let i = 0; i <= 10; i++) { const t = i / 10; cp.push([0, EY + 1.5 + t * 9 - t * t * 3, zf - 2.2 - t * 12]); }
    g.sweep(cp, (t) => 6.4 * Math.sin(Math.min(1, 0.25 + t * 1.5) * Math.PI / 2) * Math.pow(1 - t, 0.55) + 0.15, { sides: 8, flat: [1.3, 0.72], v: [0.02, 0.1], capA: true });
    // the head: a skull of black horn, drawn out to a point on either side, with a lens-shaped socket in it
    const brow = (k) => { const q = new THREE.Shape(); q.moveTo(-11.6 * k, 0.6); q.bezierCurveTo(-8.4 * k, 4.2 * k, -5.6 * k, 6.6 * k, 0, 7.0 * k); q.bezierCurveTo(5.6 * k, 6.6 * k, 8.4 * k, 4.2 * k, 11.6 * k, 0.6); q.bezierCurveTo(8.0 * k, -2.6 * k, 5.4 * k, -5.6 * k, 0, -6.0 * k); q.bezierCurveTo(-5.4 * k, -5.6 * k, -8.0 * k, -2.6 * k, -11.6 * k, 0.6); return q; };
    const mask = brow(1); mask.holes.push(lensShape(W, Hh));
    g.extrude(brow(1), 2.0, { p: [0, EY, zf - 2.5], v: 0.02 });
    g.extrude(mask, 0.5, { p: [0, EY, zf - 0.5], v: 0.035 });
    const rim = lensShape(W + 1.0, Hh + 1.0); rim.holes.push(lensShape(W, Hh));
    g.extrude(rim, 0.16, { p: [0, EY, zf - 0.04], v: 0.5, dye: 'bone' });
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
  const sg = new Geo({ dye: 'eyeball' });
  sg.extrude(lensShape(W, Hh), 0.06, { v: 2.0 });
  for (const s of [-1, 1]) for (const V of [[[5.5, 0.1], [4.7, 0.42], [4.1, 0.34], [3.3, 0.7]], [[4.7, 0.42], [4.2, 0.86], [3.6, 1.02]], [[5.3, -0.15], [4.6, -0.2], [4.0, -0.62], [3.2, -0.56]], [[4.0, -0.62], [3.4, -1.05]]]) {      // veins: they creep in from the corners, bent and forked
    sg.sweep(V.map(([a, b]) => [s * a, s * b * (s > 0 ? 1 : 0.8), 0.08]), (t) => 0.055 * (1 - t) + 0.02, { sides: 4, v: 0.66, dye: 'gum' });
  }
  const sclera = sg.mesh(MAT.own, false);
  const ig = new Geo({ dye: 'gaze' });
  ig.cyl(2.6, 2.6, 0.08, 28, { r: [Math.PI / 2, 0, 0], p: [0, 0, 0.12], v: 0.02 });   // dark limbal ring
  ig.cyl(1.95, 1.95, 0.08, 28, { r: [Math.PI / 2, 0, 0], p: [0, 0, 0.15], v: 2.3 });  // burning iris
  ig.torus(2.55, 0.08, 4, 28, { p: [0, 0, 0.18], v: 0.5 });
  for (let i = 0; i < 20; i++) { // dark striations
    const a = (i / 20) * TAU, c = Math.cos(a), s2 = Math.sin(a);
    ig.beam([c * 1.1, s2 * 1.1, 0.2], [c * 1.95, s2 * 1.95, 0.2], 0.09, 0.02, { v: 0.25 });
  }
  ig.extrude(lensShape(4.2, 1.15), 0.06, { p: [0, 0, 0.21], r: [0, 0, Math.PI / 2], v: 0.0 }); // slit pupil
  const iris = ig.mesh(MAT.own, false);
  eye.add(sclera, iris);
  A.group.add(eye);
  const glow = toned(glowSprite(40, 0.34), 0x93a0ff);
  const [gx, gz] = pol(th, R0 - zf - 1.5);
  glow.position.set(gx, EY, gz);
  A.group.add(glow);
  A.eye = { group: eye, iris, sclera, glow, x: ex, y: EY, z: ez, yaw, px: 0, py: -0.5 };
}

// ------------------------------------------------------------------ imperial box + colossi
function buildMonuments(A) {
  const g = new Geo({ dye: 'wall' });
  // Imperial box: a slab, a hooded canopy, the throne and its occupant
  {
    const th = FAR_ANG, [x, z] = pol(th, R + 1.5);
    const Y = WALL_H + 0.42;
    g.at([x, 0, z], [0, yawIn(th), 0], (g) => {
      g.box(5.4, 0.6, 4.8, { p: [0, Y + 0.05, 0.5], v: [0.08, 0.2], dye: 'bone' });
      g.box(5.4, 0.9, 0.2, { p: [0, Y + 0.8, 2.8], v: 0.2, dye: 'tyrian' });         // front wall of the box, hung with purple
      g.box(4.9, 4.4, 0.25, { p: [0, Y + 2.5, -1.7], v: 0.07, dye: 'tyrian' });      // back
      // a witch's hood of eight sides, its corners drawn out into hooks (a square one throws a shadow like a windowpane)
      g.cone(3.25, 2.2, 8, { p: [0, Y + 6.3, -0.5], r: [0, TAU / 16, 0], v: [0.1, 0.36], dye: 'tyrian' });
      g.cyl(3.45, 3.45, 0.26, 8, { p: [0, Y + 5.1, -0.5], r: [0, TAU / 16, 0], v: 0.44, dye: 'brass' });
      g.sweep([[0, Y + 6.7, -0.5], [0.1, Y + 8.3, -0.55], [-0.15, Y + 9.8, -0.4], [0.3, Y + 11.1, -0.1], [1.0, Y + 11.8, 0.1], [1.4, Y + 11.5, 0.2]], (t) => 0.95 * (1 - t) ** 1.3 + 0.05, { sides: 6, v: [0.16, 0.4], dye: 'tyrian' });
      for (let k = 0; k < 8; k++) {
        const a = (k + 0.5) * TAU / 8, c = Math.sin(a), q = Math.cos(a), P = (r, y) => [c * r, Y + y, q * r - 0.5];
        g.sweep([P(2.8, 5.15), P(3.7, 5.2), P(4.3, 5.7), P(4.4, 6.5), P(4.05, 7.0)], (t) => 0.32 * (1 - t) + 0.03, { sides: 5, v: [0.3, 0.55], dye: 'brass' });
      }
      for (const s of [-1, 1]) g.cyl(0.12, 0.15, 4.6, 5, { p: [s * 1.25, Y + 2.75, 2.55], v: [0.25, 0.5], dye: 'brass' });
      g.octa(0.34, { p: [0, Y + 5.75, 2.4], v: 2.2, dye: 'iris' });
      // throne + emperor
      g.box(1.4, 3.3, 0.4, { p: [0, Y + 1.95, -1.0], v: [0.3, 0.55], dye: 'brass' });
      g.box(1.4, 0.7, 1.1, { p: [0, Y + 0.75, -0.35], v: 0.36, dye: 'brass' });
      g.cyl(0.3, 0.62, 1.3, 6, { p: [0, Y + 1.7, -0.3], v: [0.6, 0.86], dye: 'tyrian' });
      g.sph(0.26, 6, 5, { p: [0, Y + 2.55, -0.28], v: 0.9, dye: 'pallor' });
      for (let s = 0; s < 5; s++) { const a = (s / 5) * TAU; g.cone(0.06, 0.34, 4, { p: [Math.cos(a) * 0.2, Y + 2.9, -0.28 + Math.sin(a) * 0.2], v: 1.7, dye: 'brass' }); }
      for (const s of [-1, 1]) { // praetorians
        g.cyl(0.22, 0.36, 1.5, 6, { p: [s * 1.7, Y + 1.15, 0.2], v: [0.12, 0.26], dye: 'tyrian' });
        g.sph(0.22, 6, 4, { p: [s * 1.7, Y + 2.1, 0.2], v: 0.3, dye: 'brass' });
        g.cyl(0.035, 0.035, 3.2, 4, { p: [s * 2.05, Y + 2.0, 0.4], v: 0.5, dye: 'wood' });
        g.cone(0.1, 0.45, 4, { p: [s * 2.05, Y + 3.8, 0.4], v: 0.85, dye: 'iron' });
      }
    });
    A.box = { x, z, y: Y + 2.5 };
  }
  // Colossi
  const rngC = makeRng(58), lanterns = [];
  for (const b of [FAR_B - 6, FAR_B + 6]) {
    const th = b * DTH, [x, z] = pol(th, 28.4);
    const y0 = 10.5;
    g.at([x, 0, z], [0, yawIn(th), 0], (g) => {
      g.box(4.0, y0, 4.0, { p: [0, y0 / 2, 0], v: [0.06, 0.22] });
      g.box(4.5, 0.5, 4.5, { p: [0, y0, 0], v: 0.2, dye: 'bone' });
      g.cyl(1.2, 2.1, 7.8, 8, { p: [0, y0 + 4.1, 0], v: [0.08, 0.3], dye: 'tyrian' });           // robe
      g.cyl(1.6, 1.2, 2.7, 8, { p: [0, y0 + 9.3, 0], v: [0.26, 0.36], dye: 'tyrian' });          // chest
      for (const s of [-1, 1]) {
        g.sph(1.0, 6, 4, { p: [s * 1.85, y0 + 10.5, 0], v: 0.36, dye: 'tyrian' });
        g.seg([s * 1.9, y0 + 10.2, 0.1], [s * 1.25, y0 + 8.3, 1.2], 0.5, 0.42, 6, { v: 0.28, dye: 'tyrian' });
        g.seg([s * 1.25, y0 + 8.3, 1.2], [s * 0.25, y0 + 8.0, 1.75], 0.42, 0.36, 6, { v: 0.32, dye: 'tyrian' });
      }
      g.sph(0.74, 8, 6, { p: [0, y0 + 11.6, 0.22], v: 0.03 });                    // void face
      g.box(0.16, 0.08, 0.06, { p: [-0.26, y0 + 11.7, 0.94], v: 2.2, dye: 'iris' });
      g.box(0.16, 0.08, 0.06, { p: [0.26, y0 + 11.7, 0.94], v: 2.2, dye: 'iris' });
      g.cone(1.3, 2.7, 7, { p: [0, y0 + 12.2, -0.3], v: [0.14, 0.36], dye: 'tyrian' });            // hood
      g.torus(1.25, 0.26, 5, 14, { p: [0, y0 + 11.4, 0.2], r: [-0.25, 0, 0], v: 0.3, dye: 'tyrian' }, Math.PI * 2);
      // a crook as tall as itself, a lantern hanging from the coil
      const out = b < FAR_B ? -1 : 1, C = crookPath(rngC, { x0: 0, y0: y0 - 1.4, z0: 1.95, th0: 0, len: 14.6, n: 9, kink: 0.025, lean: out * 0.12, dir: out, turns: 1.15, curlR: 1.7 });
      g.sweep(C.pts, (t, i) => (0.2 - 0.09 * t) * (i % 2 ? 1.12 : 0.95), { sides: 6, v: (t, i) => (i % 2 ? 0.5 : 0.36), dye: 'wood', capA: true });
      const q = C.pts[C.trunkN + 6];
      g.seg(q, [q[0], q[1] - 1.1, q[2]], 0.03, 0.03, 4, { v: 0.4, dye: 'iron' });
      g.cone(0.42, 0.4, 6, { p: [q[0], q[1] - 1.2, q[2]], v: 0.4, dye: 'brass' });
      g.cyl(0.3, 0.36, 0.7, 6, { p: [q[0], q[1] - 1.75, q[2]], v: 1.7, dye: 'window' });
      for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; g.box(0.05, 0.75, 0.05, { p: [q[0] + Math.cos(a) * 0.34, q[1] - 1.75, q[2] + Math.sin(a) * 0.34], v: 0.12, dye: 'iron' }); }
      g.cyl(0.4, 0.3, 0.14, 6, { p: [q[0], q[1] - 2.15, q[2]], v: 0.4, dye: 'brass' });
      lanterns.push([th, q]);
      g.torus(1.9, 0.12, 5, 24, { p: [0, y0 + 12.0, -0.9], v: 0.5, dye: 'brass' });  // halo
    });
  }
  for (const [th, q] of lanterns) {            // from the colossus' own frame out into the world
    const yaw = yawIn(th), [x, z] = pol(th, 28.4), c = Math.cos(yaw), n = Math.sin(yaw);
    A.glowSpots.push({ x: x + q[0] * c + q[2] * n, y: q[1] - 1.75, z: z - q[0] * n + q[2] * c, s: 6, o: 0.34 });
  }

  // Pennants (alpha-cut cloth), each on a crooked rod
  const cloth = (aspect, seed, hues) => {
    const m = new THREE.MeshToonMaterial({ map: makePennantTexture(aspect, seed, hues), gradientMap: MAT.gradient, alphaTest: 0.5, side: THREE.DoubleSide });
    m.onBeforeCompile = painted({ value: dyeId('rag') });
    return m;
  };
  const PURPLE = ['#5a1c74', '#c08a2c'], GREEN = ['#4a1c6a', '#2f8a78'];
  const plane = new THREE.PlaneGeometry(1, 1);
  plane.translate(0, -0.5, 0); // hang from top edge
  const addBanner = (th, r, y, w, h, seed, hues) => {
    const [x, z] = pol(th, r), yaw = yawIn(th);
    const m = new THREE.Mesh(plane, cloth(h / w, seed, hues));
    m.position.set(x, y, z); m.rotation.y = yaw; m.scale.set(w, h, 1);
    m.castShadow = true;
    A.group.add(m);
    A.banners.push({ m, ph: Math.random() * TAU });
    g.at([x, y, z], [0, yaw, 0], (g) => {
      g.sweep([[-w * 0.62, -0.12, 0.05], [-w * 0.3, 0.03, 0.06], [w * 0.2, -0.02, 0.06], [w * 0.62, 0.1, 0.05]], 0.075, { sides: 5, v: 0.5, dye: 'brass', capA: true, capB: true });
      for (const k of [-1, 1]) g.sph(0.14, 6, 5, { p: [k * w * 0.62, k * 0.11, 0.05], v: 0.6, dye: 'brass' });
    });
  };
  addBanner((FAR_B - 2) * DTH + DTH / 2, R - 0.06, WALL_H - 0.1, 1.2, 3.4, 1, GREEN);
  addBanner((FAR_B + 1) * DTH + DTH / 2, R - 0.06, WALL_H - 0.1, 1.2, 3.4, 2, GREEN);
  addBanner(FAR_ANG, R - 1.42, WALL_H + 0.1, 2.2, 3.9, 3, PURPLE);
  addBanner((FAR_B - 6) * DTH, 28.4 - 2.06, 9.8, 2.4, 8.4, 4, PURPLE);
  addBanner((FAR_B + 6) * DTH, 28.4 - 2.06, 9.8, 2.4, 8.4, 5, PURPLE);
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
  for (const q of A.lookouts) {                      // they blink, and sometimes they are gone for a while
    q.t -= realDt;
    q.m.scale.y = 0.42 * (q.t < 0.14 ? Math.max(0.05, Math.abs(q.t - 0.07) / 0.07) : 1);
    if (q.t <= 0) { q.t = q.m.visible && Math.random() < 0.25 ? 1.5 + Math.random() * 3 : 3 + Math.random() * 8; q.m.visible = !(q.t < 3); }
  }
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
