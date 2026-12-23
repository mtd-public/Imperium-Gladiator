// The Widow. Not an animal so much as something that once had one described to it: a caged spine carried on
// eight long arms that walk on their fingertips; a neck where no spider has one, and on it a painted doll's face
// that weeps, and comes apart down the middle when it is hungry; a paper lantern for a belly, lit from inside,
// with its young curled asleep against the light; and round it all its eyes, which it does not keep in its head.
//
// Local frame: +Z forward, +Y up. The arms are two bones each, solved in beasts.js (animSpider): `up` runs from the
// shoulder to the elbow and `lo` from there to the ground, both along their own +Y, with +Z on the side the elbow bends to.

import { THREE, Geo, tint } from '../core/gfx.js';
import { ACCENT } from '../config.js';
import { clamp01, lerp, smooth, TAU } from '../core/util.js';
import { bakeModel } from './rig.js';

const PI = Math.PI;
export const L1 = 1.72, L2 = 2.3, W_BODY = 1.05;
export const LEG_ANG = [0.5, 1.12, 1.9, 2.6], LEG_R = [2.6, 2.4, 2.35, 2.7];
export const legHip = (i) => { const s = i < 4 ? 1 : -1, k = i % 4; return [s * 0.34, 0.0, 0.56 - k * 0.3]; };
export const HEAD = [0, 2.02, 1.16];                 // where the head sits on the end of the neck
export const LANTERN = [0, 1.56, -1.66], LAMP_R = 0.96;
export const EYES = [0.2, 0.15, 0.23, 0.16, 0.18];   // the loose eyes, and how big each of them is
const HINGE = [0.37, -0.02, 0.1];                    // the outer edge of each half of the mask, from the head
const GLOW = ACCENT.brood;

// ---------------------------------------------------------------- the mask
// w runs from the chin (0) to the crown (1), q from its right edge (-1) over the seam to its left (+1)
const wide = (w) => { const K = [[0, 0.03], [0.09, 0.13], [0.25, 0.25], [0.45, 0.35], [0.66, 0.4], [0.83, 0.36], [0.94, 0.235], [1, 0.05]]; let i = 1; while (i < K.length - 1 && w > K[i][0]) i++; const a = K[i - 1], b = K[i], u = clamp01((w - a[0]) / (b[0] - a[0])); return lerp(a[1], b[1], u * (1.35 - 0.35 * u)); };
const bump = (v, c, r) => Math.exp(-(((v - c) / r) ** 2));
export function maskAt(w, q) {
  const W = wide(w), a = Math.abs(q), x = W * q, y = -0.68 + 1.3 * w;
  const z = 0.33 + 0.07 * Math.sin(PI * w) - 0.2 * Math.pow(a, 2.3)
    + 0.105 * bump(x, 0, 0.05) * smooth(clamp01((w - 0.36) / 0.07)) * smooth(clamp01((0.68 - w) / 0.26))        // a thin straight nose
    + 0.03 * bump(w, 0.665, 0.045) * bump(a, 0.45, 0.36) - 0.05 * bump(w, 0.575, 0.06) * bump(a, 0.47, 0.22)       // brow and socket
    + 0.03 * bump(w, 0.41, 0.08) * bump(a, 0.6, 0.24) + 0.03 * bump(w, 0.235, 0.035) * bump(x, 0, 0.09);           // cheek and lips
  return [x, y, z];
}
// one half of it, a thin plate: painted porcelain in front, raw behind
function halfMask(g, s, o) {
  const nu = 6, nw = 17, N = (nu + 1) * (nw + 1), pos = new Float32Array(N * 6), idx = [], id = (i, j) => i * (nu + 1) + j;
  for (let i = 0; i <= nw; i++) for (let j = 0; j <= nu; j++) {
    const p = maskAt(i / nw, s * Math.pow(j / nu, 1.35)), k = id(i, j);
    pos.set(p, k * 3); pos.set([p[0], p[1], p[2] - 0.05], (N + k) * 3);
  }
  const quad = (a, b, c, d) => (s > 0 ? idx.push(a, b, c, a, c, d) : idx.push(a, c, b, a, d, c));
  for (let i = 0; i < nw; i++) for (let j = 0; j < nu; j++) quad(id(i, j), id(i, j + 1), id(i + 1, j + 1), id(i + 1, j));
  const front = idx.length;
  for (let i = 0; i < nw; i++) {
    for (let j = 0; j < nu; j++) quad(N + id(i, j), N + id(i + 1, j), N + id(i + 1, j + 1), N + id(i, j + 1));
    quad(id(i, 0), id(i + 1, 0), N + id(i + 1, 0), N + id(i, 0)); quad(id(i, nu), N + id(i, nu), N + id(i + 1, nu), id(i + 1, nu));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const from = g.count;
  g.add(geo, o);
  g.paint(() => [0.3, 'maw'], from + front);
}

// ---------------------------------------------------------------- the lantern
// a point on it: u is the latitude towards its front (+Z), a runs round it
const globe = (R) => (u, a) => [LANTERN[0] + R * Math.cos(a) * Math.cos(u), LANTERN[1] + R * Math.sin(a) * Math.cos(u), LANTERN[2] + R * Math.sin(u)];
const RIBS = 7, ribAt = (k) => (k / RIBS) * TAU + PI / 2;

let WG = null, SADDLE = null;
export function widowModel() {
  if (WG) return WG;
  const at = (o, p) => [o[0] + p[0], o[1] + p[1], o[2] + p[2]];
  const table = [
    ['body', null, 0, W_BODY, 0], ['neck', 'body', 0, 1.24, 0.66], ['head', 'neck', ...HEAD],
    ['mL', 'head', ...at(HEAD, HINGE)], ['mR', 'head', ...at(HEAD, [-HINGE[0], HINGE[1], HINGE[2]])],
    ['abd', 'body', 0, 1.24, -0.52], ['lamp', 'abd', ...LANTERN], ['brood', 'lamp', ...LANTERN],
  ];
  EYES.forEach((r, k) => table.push(['eye' + k, null, Math.cos(k * 1.26) * 1.3, 2.6, Math.sin(k * 1.26) * 1.3]));
  for (let i = 0; i < 8; i++) { const h = legHip(i); table.push(['up' + i, null, h[0], W_BODY + h[1], h[2]], ['lo' + i, null, h[0], W_BODY + h[1] + L1, h[2]]); }
  const SHELL = 0.12, PEARL = 0.86;
  WG = bakeModel(table, 0.028, (g, I, B) => {
    // ---- the trunk: a dark keel in a cage of ribs, vertebrae along the top ----
    g.on(I.body, B.body, () => {
      g.loft([[0, 0.12, -0.62, 0.1], [0, 0.14, -0.34, 0.27, 0.9, 1], [0, 0.14, 0.05, 0.34, 0.86, 1], [0, 0.13, 0.4, 0.29, 0.9, 1], [0, 0.16, 0.72, 0.14]], { n: 13, sides: 10, v: SHELL, capA: true, capB: true, up: [0, 1, 0] });
      for (let k = 0; k < 6; k++) {
        const z = 0.58 - k * 0.22, w = [0.3, 0.42, 0.47, 0.46, 0.4, 0.3][k];
        for (const s of [-1, 1]) {                       // a rib: out from the spine, round, and in again underneath with a hooked end
          const pts = [];
          for (let j = 0; j <= 6; j++) { const a = 0.1 + j * 0.453; pts.push([s * Math.sin(a) * w * (1 - 0.066 * j), 0.13 + Math.cos(a) * w * 0.86, z - 0.16 * Math.sin(a) + 0.04 * j]); }
          g.sweep(pts, (t) => 0.038 * (1 - 0.62 * t), { sides: 4, v: [PEARL, 0.62], ink: 0.7 });
        }
        g.octa(0.085, { p: [0, 0.14 + w * 0.86, z], s: [1, 0.9, 1.2], v: PEARL, sm: false, ink: 0.7 });
        g.cone(0.03, 0.16 + 0.05 * (k % 2), 4, { p: [0, 0.24 + w * 0.86, z - 0.05], r: [-0.7, 0, 0], v: [0.4, PEARL], sm: false, ink: 0.6 });
      }
      for (let i = 0; i < 8; i++) { const h = legHip(i); g.sph(0.125, 7, 5, { p: [h[0], h[1], h[2]], v: 0.2 }); }
    });
    // ---- the neck: a stack of beads, bent like a swan's ----
    {
      const pts = [[0, 1.2, 0.58], [0, 1.27, 0.8], [0, 1.4, 0.99], [0, 1.58, 1.08], [0, 1.76, 1.08], [0, 1.94, 1.05]], path = [];
      for (let i = 0; i <= 20; i++) { const f = (i / 20) * 5, k = Math.min(4, Math.floor(f)), u = f - k; path.push([0, lerp(pts[k][1], pts[k + 1][1], u), lerp(pts[k][2], pts[k + 1][2], u)]); }
      const nb = (t) => (t < 0.12 ? I.body : t < 0.3 ? [I.body, I.neck, (t - 0.12) / 0.18] : t < 0.75 ? I.neck : [I.neck, I.head, Math.min(1, (t - 0.75) / 0.2)]);
      g.sweep(path, (t, i) => (0.105 - 0.03 * t) * (i % 2 ? 1.16 : 0.72), { sides: 7, band: (i) => (i % 4 < 2 ? 0.8 : 0.2), bones: nb });
    }
    // ---- what is behind the mask: a black skull, a lit throat, needles, two hooked fangs ----
    g.on(I.head, B.head, () => {
      g.sph(0.31, 10, 8, { p: [0, 0.0, -0.03], s: [0.92, 1.3, 0.95], v: 0.07 });
      g.loft([[0, -0.03, 0.1, 0.26, 1.35, 1], [0, -0.05, 0.22, 0.22, 1.35, 1], [0, -0.05, 0.27, 0.16, 1.35, 1]], { n: 5, sides: 12, v: 0.22, dye: 'maw', up: [0, 1, 0], ink: 0 });
      for (const [r, hex, z] of [[0.185, GLOW.deep, 0.262], [0.14, GLOW.mid, 0.268], [0.095, GLOW.core, 0.274], [0.05, GLOW.hot, 0.28]]) g.cyl(r, r, 0.012, 14, { p: [0, -0.05, z], r: [PI / 2, 0, 0], s: [1, 1, 1.35], c: hex, ink: 0 });
      for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU, c = Math.cos(a) * 0.2, q = Math.sin(a) * 0.27 - 0.05, L = k % 2 ? 0.15 : 0.23; g.sweep([[c, q, 0.24], [c * 0.92, q * 0.92, 0.24 + L * 0.6], [c * 0.6, (q + 0.05) * 0.62 - 0.05, 0.24 + L]], (t) => 0.024 * (1 - t) + 0.003, { sides: 4, v: 0.97, ink: 0.4 }); }
      for (const s of [-1, 1]) g.sweep([[s * 0.13, -0.27, 0.12], [s * 0.22, -0.42, 0.26], [s * 0.18, -0.6, 0.31], [s * 0.06, -0.72, 0.22]], (t) => 0.058 * (1 - t) + 0.005, { sides: 6, v: [0.35, 1] });
      // a comb of quills behind the face, each one curled over at the tip
      for (let k = -3; k <= 3; k++) {
        const f = k * 0.35, L = 0.74 - Math.abs(k) * 0.075, sg = k < 0 ? -1 : 1, pts = [], c = Math.cos(f), n = Math.sin(f);
        let x = 0, y = 0.2, z = -0.1, th = 0;
        for (let i = 0; i <= 4; i++) pts.push([n * (y + (i / 4) * L), 0.02 + c * (y + (i / 4) * L), z - 0.2 * (i / 4) ** 2]);
        [x, y, z] = pts[4]; let r = 0.1; th = PI / 2 - f;
        for (let i = 0; i < 8; i++) { th -= sg * 0.72; x += Math.cos(th) * r; y += Math.sin(th) * r; r *= 0.87; pts.push([x, y, z - 0.018 * i]); }
        g.sweep(pts, (t) => 0.036 * (1 - t) + 0.008, { sides: 4, v: [0.16, 0.92], ink: 0.7 });
      }
    });
    // ---- the mask, in two halves on hinges at the temples ----
    for (const s of [1, -1]) {
      const bn = I[s > 0 ? 'mL' : 'mR'];
      g.at(HEAD, null, () => {
        g.bone = bn;
        halfMask(g, s, { v: 0.95, dye: 'porcelain', sm: true });
        const mark = (path, half, o) => g.ribbon(maskAt, path.map(([w, q]) => [w, q * s]), half, o), bow = (h, k = 0.7) => (t) => h * Math.pow(Math.max(0, Math.sin(PI * t)), k);
        const big = s > 0 ? 1 : 1.3;                     // the eyes do not match
        mark([[0.665, 0.08], [0.62, 0.3], [0.565, 0.58], [0.505, 0.9]], bow(0.125 * big, 0.6), { v: 0.42, dye: 'pearl', n: 10, across: 2, lift: 0.004 });       // a bruise round the eye
        mark([[0.645, 0.14], [0.61, 0.32], [0.57, 0.56], [0.53, 0.8]], bow(0.09 * big, 0.6), { v: 0.02, n: 12, across: 2, lift: 0.008 });                         // the eye: a hole
        mark([[0.605, 0.34], [0.585, 0.47], [0.565, 0.6]], bow(0.036 * big, 0.6), { c: GLOW.core, n: 6, lift: 0.013 });                                            // and the light behind it
        mark([[0.4, 0.5], [0.385, 0.66], [0.38, 0.82]], bow(0.085, 0.5), { v: 0.62, dye: 'gum', n: 6, lift: 0.004 });                                                // rouge
        mark([[0.79, 0.16], [0.775, 0.4], [0.72, 0.66], [0.655, 0.88]], bow(0.021), { v: 0.05, n: 8 });                                                               // a brow, painted in one stroke
        if (s > 0) { mark([[0.52, 0.42], [0.42, 0.44], [0.3, 0.42], [0.2, 0.5]], (t) => 0.03 * (1 - 0.6 * t), { v: 0.03, n: 8 }); mark([[0.22, 0.48], [0.17, 0.52], [0.125, 0.5]], bow(0.036), { v: 0.03, n: 5 }); }      // what it has wept
        else mark([[0.99, 0.3], [0.9, 0.52], [0.85, 0.4], [0.76, 0.7], [0.7, 0.62]], (t) => 0.016 * (1 - 0.6 * t), { v: 0.03, n: 12 });                        // and where it was dropped
        mark([[0.236, 0.01], [0.242, 0.2], [0.252, 0.5]], (t) => 0.052 * Math.pow(1 - t, 0.75), { v: 0.12, dye: 'maw', n: 7 });                                      // a small tight mouth
      });
    }
    g.bone = 0;
    // ---- the lantern: a skin of light stretched over ribs, tethered by three cords. The light is a skin of its own
    //      over a dead grey one: let the bone `lamp` shrink a little, and it has gone out ----
    {
      g.sph(1, 21, 10, { p: LANTERN, s: LAMP_R * 0.975, r: [PI / 2, 0, 0], v: 0.33, bone: I.abd, ink: 0 });
      const from = g.count;
      g.sph(1, 35, 14, { p: LANTERN, s: LAMP_R, r: [PI / 2, 0, 0], c: GLOW.core, bone: I.lamp, ink: 1 });
      // brightest between the ribs and round the middle, sinking to violet where the skin is gathered
      const C4 = [GLOW.deep, GLOW.mid, GLOW.core, GLOW.hot].map(tint);
      for (let i = from; i < g.count; i++) {
        const x = (g.P[i * 3] - LANTERN[0]) / LAMP_R, y = (g.P[i * 3 + 1] - LANTERN[1]) / LAMP_R, z = (g.P[i * 3 + 2] - LANTERN[2]) / LAMP_R;
        const f = ((Math.atan2(y, x) - PI / 2) / TAU) * RIBS, gap = Math.abs(f - Math.round(f)) * 2, b = clamp01((0.12 + 1.0 * Math.pow(gap, 0.8)) * (1 - Math.pow(Math.abs(z), 3.4))) * 2.999, k = Math.floor(b), u = b - k;
        for (const [q, ch] of [[0, 'r'], [1, 'g'], [2, 'b']]) g.C[i * 3 + q] = -lerp(C4[k][ch], C4[k + 1][ch], u);
      }
      for (let k = 0; k < RIBS; k++) {
        const S = globe(LAMP_R + 0.02), a = ribAt(k), pts = [];
        for (let j = 0; j <= 12; j++) pts.push(S(1.4 - (j / 12) * 2.8, a + 0.1 * Math.sin((j / 12) * TAU)));
        g.sweep(pts, (t) => 0.034 + 0.022 * Math.sin(PI * t), { sides: 4, v: 0.17, bone: I.abd, ink: 0.7 });
        for (const j of [3, 6, 9]) { const p = pts[j], d = [0, 1, 2].map((q) => (p[q] - LANTERN[q]) / LAMP_R); g.cone(0.028, 0.17, 4, { p: p.map((v, q) => v + d[q] * 0.09), q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...d).normalize()), v: [0.2, PEARL], bone: I.abd, sm: false, ink: 0.6 }); }
      }
      // caps of bone at both ends; behind, a tail wound into a spiral
      g.on(I.abd, null, () => {
        const [, y, z] = LANTERN;
        g.loft([[0, y - 0.12, z + 1.2, 0.05], [0, y - 0.05, z + 1.08, 0.13], [0, y, z + 0.98, 0.2], [0, y, z + 0.88, 0.37], [0, y, z + 0.8, 0.43]], { n: 11, sides: 10, band: (i) => (i % 3 === 1 ? 0.2 : 0.8), capA: true, up: [0, 1, 0] });
        const tail = [[0, y, z - 0.8], [0, y, z - 0.92], [0, y + 0.02, z - 1.08], [0, y + 0.1, z - 1.28]];
        let py = y + 0.1, pz = z - 1.28, th = 2.75, r = 0.17;
        for (let i = 0; i < 19; i++) { th -= 0.38; pz += Math.cos(th) * r; py += Math.sin(th) * r; r *= 0.92; tail.push([0, py, pz]); }
        g.sweep(tail, (t) => (t < 0.14 ? lerp(0.42, 0.13, smooth(t / 0.14)) : 0.13 * (1 - (t - 0.14) / 0.86) + 0.014), { sides: 6, band: (i) => (i < 2 || i % 3 ? 0.8 : 0.2), capB: true });
      });
      for (const [x, dy] of [[-0.14, 0.02], [0.13, 0.05], [0, -0.1]]) {
        const a = [x, 1.24 + dy, -0.52], b = [x * 0.5, LANTERN[1] - 0.06 + dy * 0.5, LANTERN[2] + 1.02], pts = [];
        for (let j = 0; j <= 6; j++) { const t = j / 6; pts.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t) - 0.09 * Math.sin(PI * t), lerp(a[2], b[2], t)]); }
        g.sweep(pts, 0.02, { sides: 4, v: 0.5, dye: 'gum', bones: (t) => [I.body, I.abd, smooth(t)], ink: 0.6 });
      }
      // the young: curled up dark against the light, thin arms drawn in, one bright eye each; they turn over in their sleep
      const S = globe(LAMP_R + 0.006), DARK = 0x220a52;
      [[0.08, 1.1, 0.5], [-0.3, 2.2, 0.42], [0.2, 3.25, 0.46], [-0.26, 4.2, 0.44], [0.24, 5.15, 0.48], [-0.36, 0.05, 0.38]].forEach(([u0, a0, s], k) => {
        const dir = k % 2 ? 1 : -1, on = (th, q) => [u0 + s * q * Math.sin(th), a0 + (s * q * Math.cos(th)) / Math.cos(u0)], th0 = k * 1.9, path = [];
        for (let i = 0; i <= 8; i++) { const t = i / 8; path.push(on(th0 + dir * t * 4.3, 0.62 - 0.34 * t)); }
        g.ribbon(S, path, (t) => s * (0.3 * bump(t, 0.05, 0.13) + 0.2 * Math.pow(Math.max(0, 1 - t), 0.7)) * Math.sqrt(Math.min(1, (t + 0.02) / 0.1)), { c: DARK, n: 16, bone: I.brood });
        for (let j = 0; j < 3; j++) { const b = th0 + dir * (1.1 + j * 0.62); g.ribbon(S, [on(b, 0.5), on(b - dir * 0.35, 0.24), on(b - dir * 1.0, 0.13)], (t) => s * 0.055 * (1 - 0.6 * t), { c: DARK, n: 4, bone: I.brood }); }
        const e0 = on(th0 + dir * 0.16, 0.6);
        g.ribbon(S, [[e0[0] - s * 0.09, e0[1]], e0, [e0[0] + s * 0.09, e0[1]]], (t) => s * 0.09 * Math.sqrt(Math.max(0, Math.sin(PI * t))), { c: GLOW.hot, n: 4, lift: 0.012, bone: I.brood });
      });
    }
    // ---- its eyes: each with the nerve still trailing from it ----
    EYES.forEach((r, k) => g.on(I['eye' + k], B['eye' + k], () => {
      g.sph(r, 10, 8, { v: 1.0, dye: 'eyeball', ink: 0.8 });
      const disc = (rad, lift, o) => g.add(new THREE.CircleGeometry(rad, 10), { p: [0, 0, Math.sqrt(r * r - rad * rad) + lift], ink: 0, sm: false, ...o });
      disc(r * 0.7, 0.004, { c: GLOW.deep }); disc(r * 0.6, 0.014, { c: GLOW.mid }); disc(r * 0.44, 0.026, { c: GLOW.core }); disc(r * 0.26, 0.045, { v: 0.0 });
      // the lid, half shut, with its lashes curled
      const lid = 1.62, back = -0.72, R = r * 1.1, brim = lid + back;                     // `brim`: how far forward of straight up it comes down
      g.add(new THREE.SphereGeometry(R, 10, 5, 0, TAU, 0, lid), { r: [back, 0, 0], v: 0.34, dye: 'pearl', ink: 0.8 });
      for (let j = -2; j <= 2; j++) {
        const a = j * 0.42, d = [Math.sin(a) * Math.sin(brim), Math.cos(brim), Math.cos(a) * Math.sin(brim)], q = (h, up) => [d[0] * h, d[1] * h + up, d[2] * h];
        g.sweep([q(R * 0.98, 0), q(R * 1.35, r * 0.05), q(R * 1.6, r * 0.3), q(R * 1.55, r * 0.55)], (t) => r * 0.085 * (1 - 0.7 * t), { sides: 3, v: 0.06, ink: 0 });
      }
      for (const s of [-1, 1]) g.sweep([[0, 0, -r * 0.95], [s * r * 0.3, -r * 0.45, -r * 1.35], [s * r * 0.2, -r * 1.1, -r * 1.3], [s * r * 0.5, -r * 1.7, -r * 1.5]], (t) => r * 0.14 * (1 - t) + 0.006, { sides: 4, v: 0.42, dye: 'gum', ink: 0.7 });      // the nerve, frayed
    }));
    // ---- eight arms: a lean upper arm, an elbow with a curl growing out of it, two bones side by side, and a hand ----
    const FI = 0.5, sf = Math.sin(FI), cf = Math.cos(FI);                    // how far off the upright a forearm stands: the hand is flat on the floor at that angle
    const H = [0, sf, cf], V = [0, -cf, sf], P0 = [0, L2, 0];                 // in the forearm's frame: outward along the floor, straight up, where it stands
    const G3 = (h, x, y) => [0, 1, 2].map((q) => P0[q] + H[q] * h + V[q] * y + (q === 0 ? x : 0));
    for (let i = 0; i < 8; i++) {
      const sd = i < 4 ? 1 : -1;
      g.on(I['up' + i], B['up' + i], () => {
        g.loft([[0, -0.02, 0, 0.085], [0, L1 * 0.16, 0, 0.075], [0, L1 * 0.45, 0.02, 0.052], [0, L1 * 0.8, 0.01, 0.055], [0, L1, 0, 0.088]], { n: 7, sides: 6, v: [0.62, PEARL], capB: true });
        g.sweep([[0, 0.05, -0.05], [0, L1 * 0.3, -0.115], [0, L1 * 0.6, -0.105], [0, L1 * 0.9, -0.05]], (t) => 0.048 * Math.sin(PI * (0.1 + 0.8 * t)) + 0.012, { sides: 4, v: 0.13 });                          // a sinew under it
        for (const k of [0.24, 0.72]) g.seg([0, L1 * k - 0.03, 0.005], [0, L1 * k + 0.03, 0.005], 0.092, 0.084, 6, { v: 0.16, ink: 0 });
        g.sph(0.115, 7, 5, { p: [0, L1, 0], v: 0.2 });
        const c = []; let y = L1 + 0.05, z = 0.05, th = 1.15, r = 0.15;        // the curl
        for (let j = 0; j < 12; j++) { c.push([0, y, z]); y += Math.sin(th) * r; z += Math.cos(th) * r; th += j < 2 ? 0.04 : 0.62; if (j >= 2) r *= 0.84; }
        g.sweep(c, (t) => 0.052 * (1 - t) + 0.012, { sides: 4, v: [0.3, 0.95], ink: 0.8 });
      });
      g.on(I['lo' + i], B['lo' + i], () => {
        const W = G3(0, 0, 0.3);                                              // the wrist
        for (const s of [-1, 1]) {
          const pts = []; for (let k = 0; k <= 5; k++) { const t = k / 5, b = Math.sin(PI * t); pts.push([s * (0.022 + 0.082 * b), W[1] * t, W[2] * t + (0.13 + (s > 0 ? 0.03 : -0.03)) * b]); }
          g.sweep(pts, (t) => 0.04 * (1 - 0.32 * Math.sin(PI * t)) - 0.008 * t, { sides: 5, v: [PEARL, s * sd > 0 ? 0.7 : PEARL] });
        }
        g.sph(0.072, 6, 4, { p: W, v: 0.24 });
        // the hand: four long fingers and a thumb, standing on their tips
        for (const [ps, L, hgt] of [[-0.72, 0.4, 0.13], [-0.24, 0.5, 0.15], [0.24, 0.52, 0.15], [0.74, 0.42, 0.13], [PI - 0.35 * sd, 0.26, 0.12]]) {
          const c = Math.cos(ps), n = Math.sin(ps);
          g.sweep([W, G3(c * L * 0.36, n * L * 0.36, 0.3 + hgt * 0.35), G3(c * L * 0.7, n * L * 0.7, 0.24), G3(c * L * 0.92, n * L * 0.92, 0.09), G3(c * L, n * L, -0.01)], (t) => 0.034 * (1 - 0.6 * t), { sides: 4, band: (k) => (k === 3 ? 0.14 : PEARL), ink: 0.8 });
        }
      });
    }
  }, { hide: 0.15, dye: 'pearl', gloss: (v) => (v < 0.3 ? 0.9 : 0.45) });
  return WG;
}

// tack for the ones that are ridden: a cushion between two horns, a girth, and the bells that hang from it
export function widowSaddle() {
  if (SADDLE) return SADDLE;
  const g = new Geo({ ink: 0.022, dye: 'leather', smooth: true });
  g.sph(0.34, 10, 7, { p: [0, 0.52, -0.06], s: [0.95, 0.36, 1.15], v: 0.3, dye: 'tyrian' });
  for (const [z, h, b] of [[0.3, 0.42, 0.1], [-0.42, 0.52, -0.12]]) for (const s of [-1, 1]) g.sweep([[s * 0.2, 0.46, z], [s * 0.3, 0.46 + h * 0.5, z + b], [s * 0.22, 0.46 + h * 0.9, z + b * 1.6], [s * 0.08, 0.46 + h, z + b * 1.2]], (t) => 0.05 * (1 - t) + 0.008, { sides: 5, v: [0.5, 0.92], dye: 'bone' });
  for (const s of [-1, 1]) {
    g.sweep([[s * 0.28, 0.5, -0.05], [s * 0.5, 0.3, -0.05], [s * 0.52, 0.02, -0.05], [s * 0.3, -0.26, -0.05]], 0.05, { sides: 4, flat: [0.35, 1.2], v: 0.34 });
    for (let k = 0; k < 2; k++) { g.sph(0.07, 7, 5, { p: [s * (0.53 - k * 0.02), 0.14 - k * 0.2, 0.06], v: 0.8, dye: 'brass' }); g.box(0.02, 0.06, 0.08, { p: [s * (0.55 - k * 0.02), 0.09 - k * 0.2, 0.06], v: 0.05, ink: 0 }); }
  }
  SADDLE = g.build();
  return SADDLE;
}
