// The title picture. The arena itself is the set: the camera looks up at the crown of black spires, and the gladiator
// stands before it as big as a tower, seen from behind, in the one beam that falls from the Eye. They wear what the store
// has given them and hold the weapon they will begin with. About them stand the seven pyres (pyres.js): one burns for each guardian of
// the Gyre they have beaten, and goes up before their eyes the first time they come back here. Once all is done the Eye is shut.

import { THREE, Geo, MAT, gfx, cam, setDim, setMood, updateLights, updateCamera, glowSprite, hue, faded } from '../core/gfx.js';
import { Pixels } from '../core/pixels.js';
import { CAM, FAR_ANG } from '../config.js';
import { clamp01, smooth, TAU } from '../core/util.js';
import { Profile, PYRES } from '../game/progress.js';
import { Audio } from '../core/audio.js';
import { makeSeven } from './pyres.js';

const S2 = Math.SQRT1_2, UP_Y = Math.sqrt(2 / 3), UP_G = 1 / Math.sqrt(3);      // what a metre of height, and one of ground, is worth on the screen
const SIZE = 15, HIGH = 40;                                                       // how big they stand, and how high over the pit
const EYE_UP = 61.7;                                                              // the Eye, in metres up the screen from the middle of the pit
const FEET = { wide: 15.4, tall: 14.6 };

let beam = null, rock = null, pool = null, dusk = null, seven = null, lids = null, due = [], t = 0;

// A beam of light in the plane of the screen: narrow at the pupil, broad at the ground, softer toward its edges and its end.
function makeBeam() {
  const N = 24, M = 8, pos = [], uv = [], idx = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= M; i++) { pos.push(i / M - 0.5, j / N, 0); uv.push(i / M, j / N); }
  for (let j = 0; j < N; j++) for (let i = 0; i < M; i++) { const a = j * (M + 1) + i, b = a + 1, c = a + M + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2)); g.setIndex(idx);
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128;
  const c = cv.getContext('2d'), img = c.createImageData(64, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) {
    const u = Math.abs(x / 31.5 - 1), v = y / 127;                                                // v: 0 at the Eye, 1 at the ground
    const a = Math.pow(1 - u, 0.85) * (0.34 + 0.66 * Math.pow(1 - v, 1.6)) * Math.min(1, (1 - v) * 5) * (0.9 + 0.1 * Math.sin(x * 0.9));
    img.data.set([255, 255, 255, Math.round(255 * a)], (y * 64 + x) * 4);
  }
  c.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv); tex.flipY = false;
  const m = new THREE.Mesh(g, faded(new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })));
  m.frustumCulled = false; m.renderOrder = 6;
  return m;
}

// What they stand on: a round platform of black chrome in three steps, a line of gold let into the top one.
function makeRock() {
  const g = new Geo({ dye: 'spire' });
  for (const [r, y, h] of [[13.2, -0.35, 0.7], [15.4, -1.2, 1.0], [18.4, -2.6, 1.8]]) { g.cyl(r, r, h, 48, { p: [0, y, 0], v: [0.03, 0.12] }); g.cyl(r + 0.02, r + 0.02, 0.12, 48, { p: [0, y + h / 2 - 0.05, 0], v: 0.24 }); }
  for (const [r, w, v, dye] of [[11.6, 0.13, 0.34, 'brass'], [10.9, 0.05, 0.2, 'spire'], [6.2, 0.07, 0.3, 'brass']]) g.torus(r, w, 4, 56, { p: [0, 0.0, 0], r: [Math.PI / 2, 0, 0], v, dye });
  for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; g.box(0.16, 0.05, 4.2, { p: [Math.sin(a) * 8.6, 0.01, Math.cos(a) * 8.6], r: [0, a, 0], v: 0.13 }); }
  return g.mesh(MAT.toon, false);
}

// The lids of the Eye, for good: two rows of plates that meet in its middle, each edged with brass.
function makeLids(E) {
  const g = new Geo({ gloss: 0.5 });
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
    const a = (i - 4) * 1.32, h = 2.8 * Math.max(0, 1 - (a / 6.2) ** 2), z = (i % 2) * 0.08;
    g.box(1.3, h + 0.25, 0.3, { p: [a, s * (h / 2 + 0.05), 1.0 + z], v: s > 0 ? [0.12, 0.34] : [0.2, 0.1], dye: 'iron' }); g.box(1.3, 0.16, 0.36, { p: [a, s * 0.12, 1.04 + z], v: 0.6, dye: 'brass' });
  }
  const m = g.mesh(MAT.toon, false); m.position.set(E.x, E.y, E.z); m.rotation.y = E.yaw; return m;
}

export const TitleView = {
  on: false,
  words: 0,                  // on an upright screen: where the lettering begins, as a part of its height (UI.wordmark)
  // how the picture is cut for a screen of this shape. right, up: the middle of the picture; high: how many metres it shows
  frame(w = gfx.w, h = gfx.h) {
    const a = w / h, tall = a < 1.08;
    if (tall) { const high = Math.min(125, Math.max(40 / a, 78, this.words && 37 / this.words)); return { tall, high, right: 0, up: 73.5 - high / 2, axis: 0.5 }; }      // on a short one they stand smaller: the letters may cover their legs, not their back
    const high = 60, axis = a > 1.95 ? 0.67 : 0.66;
    return { tall, high, right: -(axis - 0.5) * high * a, up: 45, axis };
  },
  // where the Eye is, as parts of the screen: the lettering is lit from there
  eyeAt() { const F = this.frame(); return { x: F.axis, y: 0.5 - (EYE_UP - F.up) / F.high }; },

  // what they own by now, and nothing of it throws a shadow at this size (other armour is another figure: it has to be made this big again)
  dress(p) {
    if (!this.on) return;
    p.reset(); p.wearKit(Profile.level('armour')); p.arm(...Profile.first);
    p.root.scale.setScalar(SIZE);
    p.raiseT = 0; p.root.visible = true; p.rig.anim.snap = true;
    p.root.traverse((o) => { if (o.castShadow) { o.castShadow = false; o.userData.threw = true; } if (o.material === MAT.own) o.material = dusk; });
  },
  enter(p, A) {
    this.on = true; t = 0; const over = Profile.d.crowned > 0;
    if (!beam) {
      beam = makeBeam(); rock = makeRock(); pool = glowSprite(1, 0.5);
      pool.quaternion.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)); pool.scale.setScalar(30);
      seven = makeSeven(); lids = makeLids(A.eye);
      gfx.scene.add(beam, rock, pool, seven.group, lids);
      dusk = MAT.own.clone(); dusk.onBeforeCompile = MAT.own.onBeforeCompile; dusk.color.setScalar(0.25);      // against the light: the same colours, sunk
    }
    this.dress(p);
    rock.visible = seven.group.visible = true; beam.visible = pool.visible = !over; lids.visible = over; A.shut = over;
    // those that were lit since the last time wait a moment, and then go up one after another
    due = []; PYRES.forEach((id, i) => { const on = Profile.burns(id), first = on && !Profile.d.shown.includes(id); seven.set(i, on && !first); if (first) due.push([1.6 + due.length * 0.9, i, id]); });
    gfx.big = SIZE; Pixels.both = 0.3;
    setMood('dusk'); setDim(0.5); gfx.dim = 0.503;      // at once: the next frame settles it
  },
  leave(p, A_) {
    if (!this.on) return;
    this.on = false;
    p.root.scale.setScalar(1);
    p.root.traverse((o) => { if (o.userData.threw) { o.castShadow = true; o.userData.threw = false; } });
    p.root.traverse((o) => { if (o.material === dusk) o.material = MAT.own; });
    beam.visible = rock.visible = pool.visible = seven.group.visible = lids.visible = false; A_.shut = false; due = []; gfx.big = 1; Pixels.both = 0; Pixels.edge = 1;
    setDim(1);
  },

  update(realDt, p, A) {
    t += realDt;
    while (due.length && t > due[0][0]) { const [, i, id] = due.shift(); seven.all[i].want = 1; Profile.showed(id); Audio.play('furnace'); Audio.play('bell'); }
    const F = this.frame(); seven.frame(F.tall); seven.update(realDt);
    const feet = F.tall ? FEET.tall : FEET.wide, d = ((HIGH * UP_Y - feet) / UP_G) * S2;
    // the gladiator: breathing, the weapon hanging low, the head raised to the Eye
    const R = p.rig.anim; R.action = 'behold'; R.moving = 0;
    p.x = p.z = 0; p.y = 0; p.facing = FAR_ANG; p.sync(realDt);
    p.root.position.set(d, HIGH, d); rock.position.set(d, HIGH - 0.2, d); pool.position.set(d, HIGH + 0.25, d);
    // the beam, from the pupil to the ground they stand on; it goes out when the Eye blinks
    const E = A.eye, top = EYE_UP - 2.5, q = gfx.camera.quaternion;
    const right = beam.userData.r || (beam.userData.r = new THREE.Vector3(1, 0, 0).applyQuaternion(q)), up = beam.userData.u || (beam.userData.u = new THREE.Vector3(0, 1, 0).applyQuaternion(q)), fwd = beam.userData.f || (beam.userData.f = new THREE.Vector3(0, 0, -1).applyQuaternion(q));
    const at = beam.geometry.attributes.position, N = 24, M = 8, len = top - feet + 3;
    for (let j = 0, n = 0; j <= N; j++) for (let i = 0; i <= M; i++, n++) { const v = j / N; at.setXY(n, (i / M - 0.5) * (2.2 + 22 * v) + E.px * (1 - v), -v * len); }
    at.needsUpdate = true;
    beam.quaternion.copy(q); beam.position.set(0, 0, 0).addScaledVector(up, top).addScaledVector(fwd, -14);
    beam.material.opacity = 0.56 * Math.min(1, A.eyeOpen) * (0.94 + 0.06 * Math.sin(t * 1.3)) * smooth(clamp01(t / 1.4));
    beam.material.color.setHex(hue(0xc4c8ff, 0xd8d8d8)); pool.material.color.setHex(hue(0xaab2ff, 0xc8c8c8)); pool.material.opacity = beam.material.opacity * 0.55;
    // the Eye looks at them, and now and then at whoever is watching
    A.watch.x = Math.sin(t * 0.37) * 16 * Math.max(0, Math.sin(t * 0.13)); A.watch.z = A.watch.x * -1; A.watch.y = -60;
    // the camera: a slow push in, then only the breath of a sway
    const k = 1 - smooth(clamp01(t / 7)), high = F.high * (1 + 0.1 * k), base = Math.max(CAM.viewH, (CAM.minViewW * gfx.h) / gfx.w), z = base / high;
    const r = F.right * (high / F.high) + Math.sin(t * 0.23) * 0.35, u = F.up - (F.high * 0.02) * k + Math.sin(t * 0.31) * 0.25, y = 40, g = (y * UP_Y - u) / UP_G;
    cam.tx = r * S2 + g * S2; cam.tz = -r * S2 + g * S2; cam.ty = y; cam.zoom = z;
    updateLights(realDt, 0, -60, 0); Pixels.edge = 1.5;
    updateCamera(realDt, realDt, 0);
  },
};
