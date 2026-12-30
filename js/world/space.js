// What lies behind the arena: it hangs over a desert, at the end of the day. A sky that runs from deep turquoise down to
// apricot, a banded world half sunk behind the horizon, table mountains and needles of crystal along it, and the dunes
// below. All of it is painted flat, with clean edges, on planes that face the isometric camera far behind the arena.
//
// Places are given as [right, up] in metres on the screen, from the middle of the pit.

import { THREE, gfx, cam, view, camR, camU, faded, overlay, distant, tint } from '../core/gfx.js';
import { Pixels } from '../core/pixels.js';
import { makeRng, TAU, clamp01, smooth } from '../core/util.js';

export const HORIZON = 27;

export function buildSpace() {
  const S = { group: new THREE.Group() };
  gfx.scene.add(S.group);
  const q = gfx.camera.quaternion;
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(q), up = new THREE.Vector3(0, 1, 0).applyQuaternion(q), fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
  const at = (sr, su, depth, out = new THREE.Vector3()) => out.set(0, 0, 0).addScaledVector(right, sr).addScaledVector(up, su).addScaledVector(fwd, depth);
  const lay = (m, sr, su, depth, order) => { at(sr, su, depth, m.position); m.quaternion.copy(q); m.renderOrder = order; m.frustumCulled = false; S.group.add(m); return m; };
  const flat = (o = {}) => distant(faded(new THREE.MeshBasicMaterial({ depthWrite: false, ...o })));
  const home = q.clone().invert(), behind = []; let turned = false;
  const rng = makeRng(99), air = gfx.air, _c = new THREE.Color(), paints = [];
  // every paint here is mixed from the three colours of the mood: k from the horizon to the sky (or, below nought, to the land)
  const mix = (k, out, light = 1) => { if (k >= 0) out.lerpColors(air.far, air.sky, k); else out.lerpColors(air.far, air.land, -k); return out.multiplyScalar(light); };

  // ---- the sky and the ground, one sheet from top to bottom ----
  const stops = [[190, 1.0, 0.42], [110, 1.0, 0.72], [78, 0.98, 1.0], [60, 0.74, 1.05], [47, 0.44, 1.05], [37, 0.17, 1.03], [HORIZON, 0, 1.0], [HORIZON - 0.02, -0.22, 0.97], [19, -0.5, 0.92], [4, -0.82, 0.82], [-24, -1, 0.66], [-70, -1, 0.42], [-190, -1, 0.24]];
  const sheet = new THREE.BufferGeometry(), sp = [], si = [];
  stops.forEach(([y], i) => { sp.push(-900, y, 0, 900, y, 0); if (i) si.push(i * 2 - 2, i * 2, i * 2 + 1, i * 2 - 2, i * 2 + 1, i * 2 - 1); });
  sheet.setAttribute('position', new THREE.BufferAttribute(new Float32Array(sp), 3)); sheet.setAttribute('color', new THREE.BufferAttribute(new Float32Array(sp.length), 3)); sheet.setIndex(si);
  lay(new THREE.Mesh(sheet, flat({ vertexColors: true, side: THREE.DoubleSide })), 0, 0, 360, -9);
  paints.push(() => { const C = sheet.attributes.color; stops.forEach(([, k, l], i) => { mix(k, _c, l); C.setXYZ(i * 2, _c.r, _c.g, _c.b); C.setXYZ(i * 2 + 1, _c.r, _c.g, _c.b); }); C.needsUpdate = true; });

  // ---- stars, only where the sky is deep ----
  const dpr = Math.min(window.devicePixelRatio || 1, 2), stars = [];
  for (const [count, size, lo, hi, px] of [[620, 1.0, 0.25, 0.7, 1], [170, 1.5, 0.5, 1.0, 1], [34, 2.3, 0.8, 1.0, 2]]) {        // px: how many pixels of the pixel picture
    const pos = new Float32Array(count * 3), col = new Float32Array(count * 3), v = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const su = rng.range(48, 160);
      let sr = rng.range(-200, 200); if (Math.hypot(sr - 1.5, su - 58) < 33) sr += sr < 1.5 ? -70 : 70;       // none in front of the banded world
      at(sr, su, 350, v); pos.set([v.x, v.y, v.z], i * 3);
      const c = Math.pow(rng.range(lo, hi), 2.2) * smooth(clamp01((su - 46) / 40)), h = tint(rng() < 0.6 ? 0xfff2d2 : 0xc4f0ec);
      col.set([c * h.r, c * h.g, c * h.b], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const pts = new THREE.Points(geo, distant(overlay(new THREE.PointsMaterial({ size: size * dpr, sizeAttenuation: false, vertexColors: true }), true)));
    pts.frustumCulled = false; pts.renderOrder = -8;
    S.group.add(pts); stars.push([pts.material, size * dpr, px]);
  }

  // ---- the banded world, and a small pale moon ----
  const world = lay(new THREE.Mesh(new THREE.CircleGeometry(31, 96), flat({ map: paintWorld() })), 1.5, 58, 340, -7);
  const ring = lay(new THREE.Mesh(new THREE.RingGeometry(38, 47, 128, 1), flat({ side: THREE.DoubleSide })), 1.5, 58, 339, -6);
  const ring2 = lay(new THREE.Mesh(new THREE.RingGeometry(48.2, 49.4, 128, 1), flat({ side: THREE.DoubleSide })), 1.5, 58, 339, -6);
  // the half of the ring that passes behind the world is not drawn: a second disc of the world lies over it
  for (const r of [ring, ring2]) { r.rotateZ(-0.32); r.scale.set(1, 0.13, 1); }
  const over = lay(new THREE.Mesh(new THREE.CircleGeometry(31, 96, 0, Math.PI), world.material), 1.5, 58, 338, -5); over.rotateZ(-0.32);
  { const uv = over.geometry.attributes.uv, a = -0.32, c = Math.cos(a), s = Math.sin(a); for (let i = 0; i < uv.count; i++) { const x = uv.getX(i) - 0.5, y = uv.getY(i) - 0.5; uv.setXY(i, 0.5 + x * c - y * s, 0.5 + x * s + y * c); } }
  const moon = lay(new THREE.Mesh(new THREE.CircleGeometry(4.6, 40), flat()), -72, 74, 340, -7), bite = lay(new THREE.Mesh(new THREE.CircleGeometry(4.7, 40), flat()), -70.3, 75.2, 339, -6);
  paints.push(() => {
    world.material.color.copy(air.far).lerp(_c.set(0xffffff), 0.62); mix(0.4, ring.material.color).lerp(_c.set(0xfff2d8), 0.3); ring2.material.color.copy(ring.material.color).lerp(_c.set(0xfff2d8), 0.3);
    moon.material.color.copy(air.far).lerp(_c.set(0xffffff), 0.6); mix(0.95, bite.material.color, 1.02);
  });

  // ---- the horizon: three rows of table mountains, needles of crystal between them, then the dunes ----
  const shape = (pts) => { const g = new THREE.BufferGeometry(), idx = THREE.ShapeUtils.triangulateShape(pts.map((p) => new THREE.Vector2(p[0], p[1])), []).flat(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts.flatMap((p) => [p[0], p[1], 0])), 3)); g.setIndex(idx); return g; };
  const row = (geos, depth, order, k, light) => { const m = lay(new THREE.Mesh(merge(geos), flat({ side: THREE.DoubleSide })), 0, 0, depth, order); paints.push(() => mix(k, m.material.color, light)); };
  // a table mountain, and the side of it that faces the light
  const mesa = (x, w, h, y, r) => {
    const t = w * r.range(0.5, 0.74), sh = h * r.range(0.35, 0.6), jut = w * r.range(0.04, 0.12), L = -w / 2, R = w / 2;
    const out = [[L, 0], [L * 0.86, sh * 0.7], [-t / 2 - jut, sh], [-t / 2, h * 0.94], [-t / 2 + w * 0.05, h], [t / 2 - w * 0.03, h], [t / 2, h * 0.93], [t / 2 + jut * 0.6, sh], [R * 0.8, sh * 0.76], [R, 0]].map(([a, b]) => [x + a, y + b]);
    const lit = [[t * 0.12, 0], [t * 0.06, sh], [t * 0.14, h], [t / 2 - w * 0.03, h], [t / 2, h * 0.93], [t / 2 + jut * 0.6, sh], [R * 0.8, sh * 0.76], [R, 0]].map(([a, b]) => [x + a, y + b]);
    return [shape(out), shape(lit)];
  };
  // a needle: tall, faceted, and thicker a little way up than at its foot
  const needle = (x, w, h, y, r) => {
    const m = h * r.range(0.22, 0.4), s = r.range(-0.12, 0.12) * w;
    return [shape([[x - w * 0.34, y], [x - w * 0.5, y + m], [x + s, y + h], [x + w * 0.5, y + m * 1.12], [x + w * 0.36, y]]), shape([[x + w * 0.05, y], [x + w * 0.1, y + m * 0.9], [x + s, y + h], [x + w * 0.5, y + m * 1.12], [x + w * 0.36, y]])];
  };
  const r1 = makeRng(12), r2 = makeRng(31), r3 = makeRng(8);
  const far = [[], []], tall = [[], []], near = [[], []], add = (to, pair) => { to[0].push(pair[0]); to[1].push(pair[1]); };
  for (let x = -230; x < 230; x += r1.range(17, 42)) add(far, mesa(x, r1.range(16, 38), r1.range(2.2, 6.4), HORIZON - 0.3, r1));
  for (const [x, w, h] of [[-196, 4, 26], [-148, 5, 34], [-141, 3, 21], [-101, 3.4, 17], [-94, 5.6, 29], [-88, 2.6, 13], [-54, 3.2, 17], [-49.5, 5, 28], [-45.5, 2.4, 12], [47, 2.8, 15], [51.5, 5.4, 31], [57, 3, 18], [92, 4, 21], [130, 6, 36], [137, 3, 19], [184, 4.6, 27]]) add(tall, needle(x, w, h, HORIZON - 0.6, r2));
  for (let x = -236; x < 236; x += r3.range(34, 74)) add(near, mesa(x, r3.range(30, 58), r3.range(3.4, 8.5), HORIZON - 5.2, r3));
  row(far[0], 335, -4.9, 0.2, 0.93); row(far[1], 334.9, -4.8, 0.06, 1.02);
  row(tall[0], 334, -4.7, 0.42, 0.95); row(tall[1], 333.9, -4.6, 0.14, 1.06);
  row(near[0], 333, -4.5, -0.62, 0.84); row(near[1], 332.9, -4.4, -0.3, 0.98);
  // long dunes, each a crest with its dark side turned away from the light
  const crest = (y, amp, seed, deep) => { const r = makeRng(seed), a = r() * 6, b = r() * 6, top = (x) => y + amp * (Math.sin(x * 0.021 + a) + 0.45 * Math.sin(x * 0.053 + b)), P = [], D = []; for (let x = -900; x <= 900; x += 6) P.push([x, top(x)]); for (let x = 900; x >= -900; x -= 6) D.push([x, top(x) - deep * (0.5 + 0.5 * Math.sin(x * 0.034 + b))]); return [shape([...P, [900, y - 130], [-900, y - 130]]), shape([...P, ...D])]; };
  [[HORIZON - 7, 1.0, 3, 2.2, -0.45, 0.95], [HORIZON - 15, 1.8, 4, 4.4, -0.66, 0.9], [HORIZON - 29, 2.8, 5, 8, -0.84, 0.8], [-24, 4.2, 6, 13, -0.95, 0.66], [-58, 5.6, 7, 18, -1, 0.5], [-98, 7, 8, 24, -1, 0.36]].forEach(([y, amp, seed, deep, k, l], i) => {
    const [body, shade] = crest(y, amp, seed, deep);
    row([body], 330 - i, -4.3 + i * 0.1, k, l); row([shade], 329.8 - i, -4.25 + i * 0.1, k, l * 0.8);
  });

  // the other half of the horizon, which only a camera that turns about ever sees: the same again, the other way round. (A turn is 2π · SKY of gfx.js, and it is laid on at both ends of that)
  for (const m of [...S.group.children]) if (m.isMesh && m.renderOrder > -5 && m.renderOrder < -4.35) for (const s of [-1, 1]) { const k = lay(new THREE.Mesh(m.geometry, m.material), s * 471.24, 0, 333, m.renderOrder); k.scale.x = -1; k.visible = false; behind.push(k); }
  const repaint = () => { for (const f of paints) f(); };
  gfx.onMood.push(repaint); repaint();
  S.update = (camX, camZ) => {
    for (const [m, soft, px] of stars) m.size = Pixels.on ? px : soft;
    S.group.position.set(camX * 0.93, 0, camZ * 0.93);          // far things barely move against the camera
    const round = view.k > 0 && gfx.low; for (const m of behind) m.visible = round;
    if (!round) { if (turned) { S.group.quaternion.identity(); turned = false; } return; }
    // whoever looks over the gladiator's shoulder turns about, and the painting goes with them: it is slid along behind the picture (stand() in gfx.js)
    const c = gfx.camera, u = -0.07 * (camX * right.x + camZ * right.z) * (1 - view.k), v = (-0.07 * (camX * up.x + camZ * up.z) - cam.ty * up.y) * (1 - view.k);
    turned = true; S.group.quaternion.copy(c.quaternion).multiply(home); S.group.position.copy(c.position).addScaledVector(camR, u).addScaledVector(camU, v);
  };
  return S;
}

function merge(list) {
  const pos = [], idx = [];
  for (const g of list) { const n = pos.length / 3; pos.push(...g.attributes.position.array); for (const i of g.index.array) idx.push(i + n); g.dispose(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx);
  return g;
}

// The banded world: flat bands with clean, slowly waving edges, one long storm, and the dark side falling over it as a
// field of dots.
function paintWorld() {
  const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const c = cv.getContext('2d'), rng = makeRng(404);
  c.translate(S / 2, S / 2); c.rotate(0.32); c.translate(-S / 2, -S / 2);
  const hues = ['#f7dcae', '#efb98c', '#f9e8c4', '#8fc0b0', '#f2cb9c', '#d98f74', '#fbeccb', '#6fa9a4', '#f0c493', '#f8e3ba', '#a9cbb4', '#e6a582'];
  let y = -60, i = 0;
  while (y < S + 60) {
    const h = rng.range(20, 62), a = rng() * TAU, w = rng.range(1.5, 5);
    c.fillStyle = hues[i++ % hues.length]; c.beginPath(); c.moveTo(-80, y);
    for (let x = -80; x <= S + 80; x += 8) c.lineTo(x, y + Math.sin(x * 0.016 + a) * w + Math.sin(x * 0.041 + a * 2) * w * 0.4);
    c.lineTo(S + 80, S + 90); c.lineTo(-80, S + 90); c.fill();
    if (rng() < 0.6) { c.strokeStyle = 'rgba(140,82,74,0.45)'; c.lineWidth = 1.6; c.beginPath(); for (let x = -80; x <= S + 80; x += 8) c.lineTo(x, y + 6 + Math.sin(x * 0.016 + a) * w); c.stroke(); }
    y += h;
  }
  for (const [x, yy, rx, ry, h] of [[318, 322, 62, 19, '#c97862'], [318, 322, 44, 12, '#e9a884'], [318, 322, 22, 5, '#f9e2bd'], [150, 214, 26, 8, '#fbeecd']]) { c.fillStyle = h; c.beginPath(); c.ellipse(x, yy, rx, ry, 0, 0, TAU); c.fill(); }
  c.setTransform(1, 0, 0, 1, 0, 0);
  const img = c.getImageData(0, 0, S, S), D = img.data;
  for (let j = 0; j < S; j++) for (let x = 0; x < S; x++) {
    const u = (x - S / 2) / (S / 2), v = (j - S / 2) / (S / 2), o = (j * S + x) * 4, d = Math.hypot(u + 0.34, v + 0.4), k = smooth(clamp01((d - 0.78) / 0.62));
    const gx = (x % 7) - 3, gy = ((j + (Math.floor(x / 7) % 2) * 3.5) % 7) - 3, dot = Math.hypot(gx, gy) < 1.0 + k * 4.7 ? 1 : 0, m = Math.max(k * 0.5, dot * smooth(clamp01(k * 1.9)) * 0.86);
    D[o] += (24 - D[o]) * m; D[o + 1] += (58 - D[o + 1]) * m; D[o + 2] += (72 - D[o + 2]) * m;
  }
  c.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true;
  return t;
}
