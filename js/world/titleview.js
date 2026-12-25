// The title picture. The arena itself is the set: the camera looks up at the crown of black spires, and the gladiator
// stands before it as big as a tower, seen from behind, in the one beam that falls from the Eye. They wear what the store
// has given them and hold the weapon they will begin with.

import { THREE, Geo, MAT, gfx, cam, setDim, setMood, updateLights, updateCamera, glowSprite, hue, faded } from '../core/gfx.js';
import { Pixels } from '../core/pixels.js';
import { CAM, FAR_ANG } from '../config.js';
import { clamp01, makeRng, smooth, TAU } from '../core/util.js';
import { Profile } from '../game/progress.js';

const S2 = Math.SQRT1_2, UP_Y = Math.sqrt(2 / 3), UP_G = 1 / Math.sqrt(3);      // what a metre of height, and one of ground, is worth on the screen
const SIZE = 15, HIGH = 40;                                                       // how big they stand, and how high over the pit
const EYE_UP = 61.7;                                                              // the Eye, in metres up the screen from the middle of the pit
const FEET = { wide: 15.4, tall: 14.6 };

let beam = null, rock = null, pool = null, dusk = null, t = 0;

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

// What they stand on: a black outcrop, level on top, with crooked thorns about its rim that lean in toward them.
function makeRock() {
  const g = new Geo({ dye: 'spire' }), rng = makeRng(23), n = 15, R = 15.5;
  const edge = (a, k = 1) => R * k * (1 + 0.16 * Math.sin(a * 3 + 1.1) + 0.1 * Math.sin(a * 5 + 2.6) + 0.05 * Math.sin(a * 9));
  g.shell((u, a) => { const k = u < 1 ? u : 1 - (u - 1) * 0.3, y = u < 1 ? 0.5 * Math.sin(a * 4 + u * 7) * u * u : -(u - 1) * 13; return [Math.cos(-a) * edge(a, k), y, Math.sin(-a) * edge(a, k)]; }, [3, 2, 1.3, 1.02, 1, 0.7, 0.4, 0.02], n * 2, { v: [0.02, 0.09] });
  for (let i = 0; i < 17; i++) {
    const a = (i / 17) * TAU + rng.range(-0.12, 0.12), k = rng.range(0.86, 1.0), x = Math.cos(a) * edge(-a, k), z = Math.sin(a) * edge(-a, k), front = (x + z) / 28;
    const h = rng.range(3, 7.5) * (front > 0.35 ? 0.45 : 1), pts = [];
    for (let j = 0; j <= 7; j++) { const q = j / 7, bend = q * q * h * 0.42; pts.push([x - Math.cos(a) * bend, q * h - q * q * q * h * 0.16, z - Math.sin(a) * bend]); }
    g.sweep(pts, (q) => (0.62 + h * 0.07) * (1 - q) ** 1.1 + 0.03, { sides: 5, v: [0.02, 0.12] });
  }
  return g.mesh(MAT.toon, false);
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
    p.reset(); p.wearKit(Profile.level('armour')); p.arm(Profile.d.weapon);
    p.root.scale.setScalar(SIZE);
    p.raiseT = 0; p.root.visible = true; p.rig.anim.snap = true;
    p.root.traverse((o) => { if (o.castShadow) { o.castShadow = false; o.userData.threw = true; } if (o.material === MAT.own) o.material = dusk; });
  },
  enter(p, A) {
    this.on = true; t = 0;
    if (!beam) {
      beam = makeBeam(); rock = makeRock(); pool = glowSprite(1, 0.5);
      pool.quaternion.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)); pool.scale.setScalar(30);
      gfx.scene.add(beam, rock, pool);
      dusk = MAT.own.clone(); dusk.onBeforeCompile = MAT.own.onBeforeCompile; dusk.color.setScalar(0.25);      // against the light: the same colours, sunk
    }
    this.dress(p);
    beam.visible = rock.visible = pool.visible = true;
    gfx.big = SIZE; Pixels.both = 0.3;
    setMood('moon'); setDim(0.5); gfx.dim = 0.503;      // at once: the next frame settles it
  },
  leave(p) {
    if (!this.on) return;
    this.on = false;
    p.root.scale.setScalar(1);
    p.root.traverse((o) => { if (o.userData.threw) { o.castShadow = true; o.userData.threw = false; } });
    p.root.traverse((o) => { if (o.material === dusk) o.material = MAT.own; });
    beam.visible = rock.visible = pool.visible = false; gfx.big = 1; Pixels.both = 0; Pixels.edge = 1;
    setDim(1);
  },

  update(realDt, p, A) {
    t += realDt;
    const F = this.frame(), feet = F.tall ? FEET.tall : FEET.wide, d = ((HIGH * UP_Y - feet) / UP_G) * S2;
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
