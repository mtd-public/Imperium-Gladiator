// The two grounds of the pit, each painted once on a canvas: a floor of cut stone with the seal of the Eye let into it in
// metal, and wind-blown sand with the same seal half buried under it.
//
// The floor takes its colour from a dye (palette.js), so what is painted here in grey is stone or sand. Paint, blood and
// cloth have a hue on top of that: hued() keeps the grey it is given, and black and white shows just that.
//
// Both are bowls of light: bright where the fight is, nearly black at the wall. Nothing drawn on them may be as bright
// as the edge of a figure.

import { THREE } from '../core/gfx.js';
import { ARENA_R, FAR_ANG } from '../config.js';
import { makeRng, TAU } from '../core/util.js';

const g8 = (v, a = 1) => { const c = Math.round(Math.max(0, Math.min(1, v)) * 255); return `rgba(${c},${c},${c},${a})`; };

// The colour of `hex` at the brightness v (0..1, as the eye sees it). Its saturation stays what it is in `hex`; k turns it up or down.
const hued = (v, hex, a = 1, k = 1) => {
  const n = parseInt(hex.slice(1), 16), c = [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255], y = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const q = k * Math.min(1, v / y);
  return `rgba(${c.map((x) => Math.round(Math.max(0, Math.min(1, v + (x - y) * q)) * 255)).join(',')},${a})`;
};
const BLOOD = '#742206', DUNE = '#b0713a', GOLD = '#b98a3e';

export const HATCHES = [
  { ang: FAR_ANG + Math.PI - 0.62, r: 11.5 },
  { ang: FAR_ANG + Math.PI + 0.62, r: 11.5 },
];
// Places on the paving with nothing drawn on them and no shadow across them, nearly three metres clear all round:
// free-standing stones take their tops from here (terrain.js).
export const PLAIN = [[-2.75, 12.5], [12.4, -2.9], [1.75, -13.25], [13, -4.9], [11.5, -7]];

// ------------------------------------------------------------------ pens
// A crescent pointed at both ends, from (a, b) to (e, f), bowed through (c, d). w: how thick.
const claw = (g, a, b, c, d, e, f, w) => {
  const l = Math.hypot(e - a, f - b) || 1, n = ((f - b) / l) * w, m = ((a - e) / l) * w;
  g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo(c + n, d + m, e, f); g.quadraticCurveTo(c - n, d - m, a, b); g.fill();
};
const soft = (g, x, y, r, rgba, clear, mid) => {
  const q = g.createRadialGradient(x, y, 0, x, y, r);
  q.addColorStop(0, rgba); if (mid) q.addColorStop(0.55, mid); q.addColorStop(1, clear);
  g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
};
// Blood that was thrown, not poured: a ragged pool, spikes on the side it flew to, and drops beyond them.
const splash = (g, x, y, r, rng, a) => {
  const dir = rng() * TAU, n = 13;
  for (const [k, v, al] of [[1, 0.13, a], [0.62, 0.075, a]]) {
    g.fillStyle = hued(v, BLOOD, al, 1.7);
    g.beginPath();
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * TAU, u = ((i + 0.5) / n) * TAU, f = Math.max(0, Math.cos(u - dir)) ** 2;
      const v0 = r * k * 0.62, tip = r * k * (0.75 + ((i * 7919) % 13) / 26 + f * 0.95);
      const p = [x + Math.cos(t) * v0, y + Math.sin(t) * v0], q = [x + Math.cos(u) * tip * 1.25, y + Math.sin(u) * tip * 1.25], e = [x + Math.cos(((i + 1) / n) * TAU) * v0, y + Math.sin(((i + 1) / n) * TAU) * v0];
      if (!i) g.moveTo(...p);
      if (i < n) g.quadraticCurveTo(...q, ...e);
    }
    g.fill();
  }
  g.fillStyle = hued(0.12, BLOOD, a, 1.7);
  for (let i = 0; i < 12; i++) {
    const t = dir + rng.range(-0.75, 0.75) * (i % 4 ? 1 : 3), d = r * rng.range(1.5, 3.4), q = r * rng.range(0.05, 0.17);
    g.beginPath(); g.ellipse(x + Math.cos(t) * d, y + Math.sin(t) * d, q * 1.8, q * 0.8, t, 0, TAU); g.fill();
  }
};

// ------------------------------------------------------------------ what both grounds share
function ground(size, v) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d'), C = size / 2, U = C / ARENA_R; // U: pixels per world unit
  g.fillStyle = g8(v); g.fillRect(0, 0, size, size);
  g.translate(C, C); g.scale(U, U);                             // canvas (x, y) is world (x, z), in world units
  g.lineCap = 'round'; g.lineJoin = 'round';
  return { cv, g, U };
}
const finish = (cv) => {
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
};
const spot = (rng, R) => { const a = rng() * TAU, r = Math.sqrt(rng()) * R; return [Math.cos(a) * r, Math.sin(a) * r]; };

// The seal of the Eye, let into the floor. Drawn in the frame of the screen: +x is right, +y is down. Nothing in it but
// circles, two arcs that meet in a point on either side, and fine lines; as long as four men.
const LENS_W = 9.2, LENS_H = 5.3;
function lensPath(g, w, h) {                         // two arcs of one circle each, meeting at (-w, 0) and (w, 0)
  const r = (w * w + h * h) / (2 * h), a = Math.asin(w / r);
  g.beginPath(); g.arc(0, r - h, r, -Math.PI / 2 - a, -Math.PI / 2 + a); g.arc(0, h - r, r, Math.PI / 2 - a, Math.PI / 2 + a); g.closePath();
}
function carveEye(g, DEEP = '#2f5359', GOLD = '#b98a3e') {
  g.save(); g.rotate(-Math.PI / 4);
  const ring = (r, w, v, hex) => { g.beginPath(); g.arc(0, 0, r, 0, TAU); g.lineWidth = w; g.strokeStyle = hex ? hued(v, hex) : g8(v); g.stroke(); };
  const disc = (r, v, hex) => { g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fillStyle = hex ? hued(v, hex) : g8(v); g.fill(); };
  // metal let into stone: a dark joint, the metal, and the light on its upper edge
  const inlay = (path, w) => { g.lineWidth = w + 0.16; g.strokeStyle = g8(0.13); path(); g.stroke(); g.lineWidth = w; g.strokeStyle = hued(0.4, GOLD); path(); g.stroke(); g.save(); g.translate(0, -w * 0.28); g.lineWidth = 0.05; g.strokeStyle = hued(0.62, GOLD, 0.7); path(); g.stroke(); g.restore(); };
  inlay(() => { g.beginPath(); g.arc(0, 0, 10.3, 0, TAU); }, 0.24);
  ring(10.75, 0.07, 0.2);
  for (const s of [-1, 1]) { g.lineWidth = 0.09; g.strokeStyle = g8(0.18); for (const y of [-0.28, 0.28]) { g.beginPath(); g.moveTo(s * (LENS_W - 0.3), y * 0.6); g.lineTo(s * 14.6, y); g.stroke(); } }      // a channel out of each corner
  for (const [k, v] of [[1.17, 0.31], [1.0, 0.36]]) { lensPath(g, LENS_W * k, LENS_H * k); g.fillStyle = g8(v); g.fill(); g.lineWidth = 0.08; g.strokeStyle = g8(0.16); g.stroke(); }
  g.save(); lensPath(g, LENS_W, LENS_H); g.clip();
  for (let i = 1; i < 7; i++) { const k = 1 - i * 0.055; lensPath(g, LENS_W * k, LENS_H * k); g.lineWidth = 0.05; g.strokeStyle = g8(0.24, 0.7); g.stroke(); }                  // fine lines, one inside the other
  g.restore();
  inlay(() => lensPath(g, LENS_W, LENS_H), 0.26);
  disc(4.5, 0.12); disc(4.28, 0.29, DEEP); ring(4.05, 0.05, 0.42, DEEP); ring(3.35, 0.06, 0.17, DEEP);
  for (let i = 0; i < 60; i++) { const a = (i / 60) * TAU, l = i % 5 ? 0.22 : 0.44; g.lineWidth = i % 5 ? 0.05 : 0.09; g.strokeStyle = hued(0.44, DEEP, 0.9); g.beginPath(); g.moveTo(Math.cos(a) * 3.98, Math.sin(a) * 3.98); g.lineTo(Math.cos(a) * (3.98 - l), Math.sin(a) * (3.98 - l)); g.stroke(); }      // a dial
  for (let i = 0; i < 12; i++) {                     // the blades of the iris, each laid across at a slant
    const a = (i / 12) * TAU, b = a + 0.72;
    g.fillStyle = hued(i % 2 ? 0.25 : 0.31, DEEP); g.beginPath(); g.moveTo(Math.cos(a) * 3.3, Math.sin(a) * 3.3); g.arc(0, 0, 3.3, a, a + TAU / 12); g.lineTo(Math.cos(b + TAU / 12) * 1.7, Math.sin(b + TAU / 12) * 1.7); g.lineTo(Math.cos(b) * 1.7, Math.sin(b) * 1.7); g.closePath(); g.fill();
    g.lineWidth = 0.05; g.strokeStyle = g8(0.13); g.stroke();
  }
  inlay(() => { g.beginPath(); g.arc(0, 0, 4.4, 0, TAU); }, 0.2);
  disc(1.78, 0.09); ring(1.62, 0.08, 0.36, GOLD); disc(0.42, 0.42, GOLD);
  g.restore();
}

// The towers stand far outside the picture, but their shadows lie across the pit: long, straight, all one way (the way
// the sun falls, gfx.js), each stepped in twice and running out in a mast.
function spireShadows(g, k, sand) {
  g.save(); g.rotate(Math.atan2(12, 38));
  const S = sand ? [[-14.6, 1.7, 12.5], [-9.0, 2.5, 19.5], [11.9, 2.1, 17.0]]      // the sand is left clear where the fighting is
    : [[-14.4, 1.7, 12.5], [-8.6, 2.5, 22.5], [-2.2, 1.6, 13.5], [4.6, 2.8, 27.5], [11.6, 1.9, 16.5]];
  for (const [y, w, len] of S) for (const [grow, a] of [[0.22, 0.1], [0, 0.26]]) {
    const q = w + grow, x = -22 + len;
    g.fillStyle = g8(0, a * k); g.beginPath();
    g.moveTo(-23, y - q); g.lineTo(x - 3.6, y - q * 0.92); g.lineTo(x - 3.6, y - q * 0.68); g.lineTo(x + 0.4, y - q * 0.6); g.lineTo(x + 1.6 + grow, y - 0.1); g.lineTo(x + 4.4, y - 0.07 - grow * 0.4); g.lineTo(x + 4.4, y + 0.07 + grow * 0.4); g.lineTo(x + 1.6 + grow, y + 0.1); g.lineTo(x + 0.4, y + q * 0.6); g.lineTo(x - 3.6, y + q * 0.68); g.lineTo(x - 3.6, y + q * 0.92); g.lineTo(-23, y + q);
    g.fill();
  }
  g.restore();
}

// The wall's own shadow, on the side the sun comes from: as long as the wall is high.
function wallShadow(g, a) {
  const k = 2.9 / Math.hypot(38, 12);
  g.fillStyle = g8(0, a);
  g.beginPath(); g.arc(0, 0, ARENA_R + 0.4, 0, TAU); g.arc(38 * k, 12 * k, ARENA_R - 0.4, 0, TAU, true); g.fill();
}

function gratings(g, frame, bars) {
  for (const h of HATCHES) {
    g.save(); g.translate(Math.cos(h.ang) * h.r, Math.sin(h.ang) * h.r); g.rotate(h.ang);
    const s = 1.7;
    g.fillStyle = g8(0.05); g.fillRect(-s, -s, s * 2, s * 2);
    g.strokeStyle = g8(bars); g.lineWidth = 0.1;
    for (let i = -3; i <= 3; i++) {
      g.beginPath(); g.moveTo((i / 4) * s, -s); g.lineTo((i / 4) * s, s); g.stroke();
      g.beginPath(); g.moveTo(-s, (i / 4) * s); g.lineTo(s, (i / 4) * s); g.stroke();
    }
    g.strokeStyle = g8(frame); g.lineWidth = 0.2; g.strokeRect(-s, -s, s * 2, s * 2);
    g.restore();
  }
}
function gutter(g, lip) {
  g.beginPath(); g.arc(0, 0, ARENA_R + 0.5, 0, TAU); g.arc(0, 0, 18.4, 0, TAU, true); g.closePath();
  g.fillStyle = g8(0.12); g.fill();
  g.fillStyle = g8(0.03);
  for (let i = 0; i < 96; i++) { g.save(); g.rotate((i / 96) * TAU); g.fillRect(18.75, -0.11, 0.85, 0.22); g.restore(); }
  g.lineWidth = 0.16; g.strokeStyle = g8(lip);
  g.beginPath(); g.arc(0, 0, 18.4, 0, TAU); g.stroke();
}
// The bowl of light.
function bowl(g, edge) {
  const q = g.createRadialGradient(0, 0, 6.5, 0, 0, 20.5);
  for (const [t, a] of [[0, 0], [0.24, 0.16], [0.46, 0.42], [0.68, 0.7], [0.85, 0.9], [1, 1]]) q.addColorStop(t, g8(0, a * edge));
  g.fillStyle = q; g.beginPath(); g.arc(0, 0, ARENA_R * 1.03, 0, TAU); g.fill();
}

// ------------------------------------------------------------------ stone
export function makeFloorTexture(size = 2048, seed = 7) {
  const rng = makeRng(seed), { cv, g } = ground(size, 0.14);

  // paving cut by a machine: true rings of broad slabs, the joints of one ring half a slab on from those of the last
  const bands = [3.6, 6.2, 8.6, 11.2, 13.6, 16.2, 18.4], count = [10, 14, 20, 24, 30, 36];
  for (let b = 0; b < bands.length - 1; b++) {
    const n = count[b], r0 = bands[b], r1 = bands[b + 1];
    for (let i = 0; i < n; i++) {
      const a0 = ((i + (b % 2) * 0.5) / n) * TAU, a1 = a0 + TAU / n, slab = () => { g.beginPath(); g.arc(0, 0, r1, a0, a1); g.arc(0, 0, r0, a1, a0, true); g.closePath(); };
      slab(); g.fillStyle = g8(0.385 + rng() * 0.055 - (rng.chance(0.12) ? 0.05 : 0)); g.fill();
      if (rng.chance(0.3)) {                         // some are cut with a panel of fine lines
        const m = 0.3, q = m / r1; g.save(); slab(); g.clip(); g.lineWidth = 0.05; g.strokeStyle = g8(0.23, 0.8);
        g.beginPath(); g.arc(0, 0, r1 - m, a0 + q, a1 - q); g.arc(0, 0, r0 + m, a1 - q * 1.2, a0 + q * 1.2, true); g.closePath(); g.stroke();
        if (rng.chance(0.5)) for (let k = 1; k < 5; k++) { g.beginPath(); g.arc(0, 0, r0 + m + (r1 - r0 - 2 * m) * (k / 5), a0 + q, a1 - q); g.stroke(); }
        g.restore();
      }
      slab(); g.lineWidth = 0.11; g.strokeStyle = g8(0.17); g.stroke();
      g.beginPath(); g.arc(0, 0, r1 - 0.1, a0 + 0.02, a1 - 0.02); g.lineWidth = 0.045; g.strokeStyle = g8(0.62, 0.24); g.stroke();       // the edge the light catches
    }
  }
  // a gold line round the fourth ring
  g.lineWidth = 0.34; g.strokeStyle = g8(0.13); g.beginPath(); g.arc(0, 0, 13.6, 0, TAU); g.stroke();
  g.lineWidth = 0.17; g.strokeStyle = hued(0.36, GOLD); g.beginPath(); g.arc(0, 0, 13.6, 0, TAU); g.stroke();
  carveEye(g);
  gratings(g, 0.36, 0.24);

  // wear: sand blown in, blood, cracks
  for (let i = 0; i < 34; i++) { const [x, y] = spot(rng, 18.5); soft(g, x, y, rng.range(1, 3.2), hued(0.52, DUNE, rng.range(0.08, 0.2)), hued(0.52, DUNE, 0)); }
  for (let i = 0; i < 9; i++) { const [x, y] = spot(rng, 16.5); splash(g, x, y, rng.range(0.3, 0.62), rng, 0.72); }
  for (let i = 0; i < 24; i++) {
    let [x, y] = spot(rng, 18), dir = rng() * TAU;
    g.strokeStyle = g8(0.12, 0.8); g.lineWidth = rng.range(0.04, 0.09);
    g.beginPath(); g.moveTo(x, y);
    for (let k = rng.int(4, 10); k > 0; k--) { dir += (rng() - 0.5) * 1.5; const l = rng.range(0.25, 0.7); x += Math.cos(dir) * l; y += Math.sin(dir) * l; g.lineTo(x, y); }
    g.stroke();
  }
  for (let i = 0; i < 7000; i++) { const [x, y] = spot(rng, 19.5), s = rng.range(0.02, 0.06); g.fillStyle = rng() < 0.6 ? g8(0.05, 0.16) : g8(0.8, 0.08); g.fillRect(x, y, s, s); }
  gutter(g, 0.26);
  spireShadows(g, 0.72); wallShadow(g, 0.32);
  bowl(g, 0.64);
  return finish(cv);
}

// ------------------------------------------------------------------ sand
export function makeSandTexture(size = 2048, seed = 23) {
  const rng = makeRng(seed), { cv, g } = ground(size, 0.62);

  // broad drifts: ochre and rose where the sand lies high, blue-green in the hollows
  for (let i = 0; i < 110; i++) {
    const [x, y] = spot(rng, 19.5), light = rng() < 0.6, h = light ? (i % 3 ? '#d09a48' : '#d27a52') : '#2a5a6a', v = light ? 0.68 : 0.3;
    soft(g, x, y, rng.range(1.5, 6), hued(v, h, rng.range(0.1, 0.2), 0.7), hued(v, h, 0, 0.7));
  }
  // the Eye, mostly buried
  g.save(); g.globalAlpha = 0.24; carveEye(g, '#5a524c', '#7a6a52'); g.restore();
  for (let i = 0; i < 46; i++) { const [x, y] = spot(rng, 9); soft(g, x, y, rng.range(0.7, 2.6), g8(0.5, 0.42), g8(0.5, 0)); }

  // The wind has laid it in long ripples, all one way across the screen, that part and close again like the grain of wood.
  // Each is one clean line, dark on the side away from the light, and here and there it has been blown out.
  g.save(); g.rotate(-Math.PI / 4 + 0.16);
  const wave = (x, c) => c + 1.25 * Math.sin(x * 0.2 + c * 0.11) + 0.42 * Math.sin(x * 0.47 + c * 0.35 + 1.3) + 0.16 * Math.sin(x * 1.05 + c * 0.8);
  const bare = (x, c) => 0.5 + 0.5 * Math.sin(x * 0.31 + c * 0.52 + 0.7) * Math.cos(c * 0.27 - x * 0.12) + 0.22 * Math.sin(x * 0.9 - c * 1.3);
  for (let c = -21; c < 21; c += 0.46) {
    for (const [o, v, a, w] of [[0.13, 0.3, 0.24, 0.24], [0.03, 0.2, 0.2, 0.09], [-0.06, 0.88, 0.24, 0.07]]) {
      let last = null;
      for (let x = -20; x <= 20; x += 0.25) {
        const k = Math.max(0, Math.min(1, (bare(x, c) - 0.24) * 2.3)), p = [x, wave(x, c) + o];
        if (last && k > 0.04) { g.strokeStyle = g8(v, a * k); g.lineWidth = w * (0.5 + 0.5 * k); g.beginPath(); g.moveTo(...last); g.lineTo(...p); g.stroke(); }
        last = p;
      }
    }
  }
  // a few small dunes, each a crescent with its hollow side in shade
  for (const [x, y, q] of [[-9.5, -8.2, 2.6], [10.6, 6.4, 2.9], [-12.6, 4.6, 2.1], [7.4, -11.2, 2.3], [-1.6, 12.6, 2.5]]) {
    g.save(); g.translate(x, y); g.scale(q, q);
    soft(g, 0, -0.1, 1.15, g8(0.72, 0.3), g8(0.72, 0));
    g.fillStyle = g8(0.2, 0.3); g.beginPath(); g.moveTo(-1.05, 0.42); g.quadraticCurveTo(-0.5, -0.36, 0, -0.36); g.quadraticCurveTo(0.5, -0.36, 1.05, 0.42); g.quadraticCurveTo(0.45, 0.1, 0, 0.12); g.quadraticCurveTo(-0.45, 0.1, -1.05, 0.42); g.fill();
    g.strokeStyle = g8(0.9, 0.5); g.lineWidth = 0.035; g.beginPath(); g.moveTo(-1.05, 0.42); g.quadraticCurveTo(-0.5, -0.36, 0, -0.36); g.quadraticCurveTo(0.5, -0.36, 1.05, 0.42); g.stroke();
    g.restore();
  }
  g.restore();
  // trampled patches where the raking is gone
  for (let i = 0; i < 30; i++) {
    const [x, y] = spot(rng, 17), r = rng.range(0.7, 2.6), v = rng.range(0.43, 0.54);
    soft(g, x, y, r, g8(v, 0.75), g8(v, 0), g8(v, 0.5));
    for (let k = 0; k < 7; k++) {
      const t = rng() * TAU, d = rng() * r * 0.8;
      g.save(); g.translate(x + Math.cos(t) * d, y + Math.sin(t) * d); g.rotate(rng() * TAU);
      g.fillStyle = g8(0.22, 0.22); g.beginPath(); g.ellipse(0, 0, 0.17, 0.08, 0, 0, TAU); g.fill();
      g.fillStyle = g8(0.8, 0.14); g.beginPath(); g.ellipse(0.03, 0.06, 0.17, 0.04, 0, 0, TAU); g.fill();
      g.restore();
    }
  }
  // what earlier rounds left: blood, claw rakes, ribs that never got buried
  for (let i = 0; i < 8; i++) { const [x, y] = spot(rng, 16); splash(g, x, y, rng.range(0.34, 0.75), rng, 0.66); }
  for (let i = 0; i < 9; i++) {
    const [x, y] = spot(rng, 16.5);
    g.save(); g.translate(x, y); g.rotate(rng() * TAU); g.fillStyle = g8(0.2, 0.55);
    for (let k = -1; k <= 1; k++) claw(g, -0.55, k * 0.17, 0, k * 0.2 + 0.1, 0.7, k * 0.13, 0.07);
    g.restore();
  }
  for (const [a, r] of [[0.7, 15.6], [-1.35, 16.2], [2.5, 16.4]]) {
    g.save(); g.translate(Math.cos(FAR_ANG + a) * r, Math.sin(FAR_ANG + a) * r); g.rotate(a * 2);
    for (let k = 0; k < 5; k++) for (const [o, v, al] of [[0.12, 0.12, 0.55], [0, 0.86, 1]]) { g.fillStyle = g8(v, al); const l = 1.25 - Math.abs(k - 2) * 0.22; claw(g, k * 0.36 + o, -l * 0.5 + o, k * 0.36 + 0.42 + o, o, k * 0.36 + 0.1 + o, l * 0.5 + o, 0.13); }
    g.restore();
  }
  for (let i = 0; i < 120; i++) {
    const [x, y] = spot(rng, 18), s = rng.range(0.03, 0.09);
    g.fillStyle = g8(0.16, 0.45); g.beginPath(); g.ellipse(x + s * 0.5, y + s * 0.5, s, s * 0.7, 0, 0, TAU); g.fill();
    g.fillStyle = g8(rng() < 0.5 ? 0.78 : 0.62, 0.85); g.beginPath(); g.ellipse(x, y, s, s * 0.7, rng() * 3, 0, TAU); g.fill();
  }
  for (let i = 0; i < 16000; i++) { const [x, y] = spot(rng, 19.5), s = rng.range(0.02, 0.05); g.fillStyle = rng() < 0.5 ? g8(0.1, 0.11) : g8(0.95, 0.1); g.fillRect(x, y, s, s); }
  gratings(g, 0.24, 0.2);
  gutter(g, 0.24);
  for (let i = 0; i < 60; i++) { const a = rng() * TAU; soft(g, Math.cos(a) * 18.5, Math.sin(a) * 18.5, rng.range(0.4, 1.3), g8(0.47, 0.85), g8(0.47, 0)); }   // sand over the lip
  spireShadows(g, 0.62, true); wallShadow(g, 0.32);
  bowl(g, 0.58);
  return finish(cv);
}

// A woven hanging: a border of small steps, bands of plain colour, and the Eye drawn with nothing but lines and a ring, one
// lens inside the other. aspect: height / width.
export function makePennantTexture(aspect = 3, seed = 1, cloth = ['#7a3428', '#e0a860']) {
  const W = 192, H = Math.round(W * aspect), [deep, pale] = cloth;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), fringe = W * 0.1;
  const put = (v, hex, x, y, w, h) => { g.fillStyle = hued(v, hex); g.fillRect(x, y, w, h); };
  put(0.13, deep, 0, 0, W, H - fringe);
  for (let i = 0; i < 16; i++) put(i % 2 ? 0.4 : 0.26, pale, (i / 16) * W + 1, H - fringe, W / 16 - 4, fringe * (i % 2 ? 0.96 : 0.8));      // the fringe
  put(0.46, pale, W * 0.05, W * 0.05, W * 0.9, H - fringe - W * 0.1); put(0.2, deep, W * 0.075, W * 0.075, W * 0.85, H - fringe - W * 0.15);
  const n = 12, s = (W * 0.85) / n, rows = Math.floor((H - fringe - W * 0.15) / s);
  for (let i = 0; i < n; i++) for (const y of [0, rows - 1]) if (i % 2 === (seed & 1)) put(0.42, pale, W * 0.075 + i * s, W * 0.075 + y * s, s, s);
  put(0.1, deep, W * 0.075, W * 0.075 + s, W * 0.85, s * 0.5); put(0.1, deep, W * 0.075, W * 0.075 + (rows - 1.5) * s, W * 0.85, s * 0.5);
  g.translate(W / 2, (H - fringe) / 2);
  const lens = (w, h) => { g.beginPath(); g.moveTo(-w, 0); g.quadraticCurveTo(0, -h * 2, w, 0); g.quadraticCurveTo(0, h * 2, -w, 0); g.closePath(); };
  const tall = Math.min(1, aspect);
  [[0.38, 0.33, 0.44, pale], [0.35, 0.29, 0.12, deep], [0.31, 0.235, 0.5, pale], [0.285, 0.205, 0.17, deep]].forEach(([w, h, v, hex]) => { lens(w * W, h * W * tall * 1.1); g.fillStyle = hued(v, hex); g.fill(); });
  const disc = (r, v, hex) => { g.beginPath(); g.arc(0, 0, r * W, 0, TAU); g.fillStyle = hued(v, hex); g.fill(); };
  disc(0.15, 0.56, '#f0d8a0'); disc(0.115, 0.1, deep); disc(0.055, 0.5, '#5aa8d8');
  g.setTransform(1, 0, 0, 1, 0, 0);
  for (let y = 0; y < H; y += 3) { g.fillStyle = 'rgba(0,0,0,0.13)'; g.fillRect(0, y, W, 1); }                                             // the weave
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
