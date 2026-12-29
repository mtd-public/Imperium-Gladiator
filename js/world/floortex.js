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
  const q = g.createRadialGradient(0, 0, 8, 0, 0, 20.5);
  for (const [t, a] of [[0, 0], [0.3, 0.12], [0.55, 0.36], [0.76, 0.66], [0.9, 0.9], [1, 1]]) q.addColorStop(t, g8(0, a * edge));
  g.fillStyle = q; g.beginPath(); g.arc(0, 0, ARENA_R * 1.03, 0, TAU); g.fill();
}

// ------------------------------------------------------------------ cut stone, painted
// Every stone is a block with a top: a bright edge toward the light, a dark one away from it, a colour of its own, and a few
// strokes of a broad brush. The light falls from (-x, -z), as the sun does.
const LX = 0.95, LY = 0.31;                            // away from the light
const HUES = [['#5f8d8c', 1.1], ['#6b8f96', 0.9], ['#5f8d8c', 1.1], ['#c98f5c', 0.85], ['#8a7096', 0.75], ['#7f9a78', 0.9], ['#d3a878', 0.7]];      // sea-green for the most part; ochre, mauve and moss between them
const trace = (g, P) => { g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); };
// A block of the ring between r0 and r1 from a0 to a1, a joint in from every side, its corners knocked off and its sides not quite straight.
function block(rng, r0, r1, a0, a1, joint) {
  const P = [], q = (r, a) => [Math.cos(a) * r, Math.sin(a) * r], R0 = r0 + joint, R1 = r1 - joint, k0 = joint / R0, k1 = joint / R1, n = Math.max(2, Math.ceil((a1 - a0) * R1 / 0.7)), w = () => rng.range(-0.035, 0.035);
  const c = [0, 1, 2, 3].map(() => (rng.chance(0.3) ? rng.range(0.16, 0.42) : 0.06));
  P.push(q(R0 + c[0], a0 + k0), q(R0, a0 + k0 + c[0] / R0));
  for (let i = 1; i < n; i++) P.push(q(R0 + w(), a0 + k0 + (a1 - a0 - 2 * k0) * (i / n)));
  P.push(q(R0, a1 - k0 - c[1] / R0), q(R0 + c[1], a1 - k0), q((R0 + R1) / 2, a1 - (k0 + k1) / 2 + w() / R1), q(R1 - c[2], a1 - k1), q(R1, a1 - k1 - c[2] / R1));
  for (let i = n - 1; i > 0; i--) P.push(q(R1 + w(), a0 + k1 + (a1 - a0 - 2 * k1) * (i / n)));
  P.push(q(R1, a0 + k1 + c[3] / R1), q(R1 - c[3], a0 + k1), q((R0 + R1) / 2, a0 + (k0 + k1) / 2 + w() / R1));
  return P;
}
function stone(g, rng, P, v, hue, k = 1, mark = null) {
  const at = P.reduce((a, p) => [a[0] + p[0] / P.length, a[1] + p[1] / P.length], [0, 0]), e = 0.085, paint = (d) => hued(Math.max(0.05, v * d), hue[0], 1, hue[1] * k);
  g.save(); g.translate(LX * 0.13, LY * 0.13); trace(g, P); g.fillStyle = g8(0.05, 0.9); g.fill(); g.restore();                  // the side of it, down in the joint
  g.save(); trace(g, P); g.clip(); g.fillStyle = paint(1.5); g.fillRect(at[0] - 5, at[1] - 5, 10, 10);
  g.translate(LX * e, LY * e); trace(g, P); g.clip(); g.fillStyle = paint(0.7); g.fillRect(at[0] - 5, at[1] - 5, 10, 10);
  g.translate(-LX * e * 2.1, -LY * e * 2.1); trace(g, P); g.clip(); g.translate(LX * e * 1.1, LY * e * 1.1);
  g.fillStyle = paint(1); g.fillRect(at[0] - 5, at[1] - 5, 10, 10);
  for (let i = 0; i < 7; i++) {                          // the brush: lighter toward the light, darker away from it
    const t = rng() * TAU, d = rng.range(0, 1.1), x = Math.cos(t) * d, y = Math.sin(t) * d, up = -(x * LX + y * LY);
    g.fillStyle = up > 0.1 ? hued(Math.min(1, v * 1.28), hue[0], 0.2, hue[1] * k) : hued(v * 0.68, i % 3 ? hue[0] : '#4a4078', 0.2, hue[1] * k);
    g.beginPath(); g.ellipse(at[0] + x, at[1] + y, rng.range(0.4, 1.1), rng.range(0.14, 0.34), -0.5 + rng.range(-0.3, 0.3), 0, TAU); g.fill();
  }
  if (mark) { g.translate(at[0], at[1]); g.rotate(Math.atan2(at[1], at[0]) + Math.PI / 2); mark(g, v, hue, k); }
  g.restore();
}
// What is cut into some of them: a dark groove with a bright lower lip.
const cut = (g, w, path) => { g.lineWidth = w; g.strokeStyle = g8(0.12, 0.85); path(); g.stroke(); g.save(); g.translate(LX * w * 0.55, LY * w * 0.55); g.lineWidth = w * 0.42; g.strokeStyle = g8(0.78, 0.5); path(); g.stroke(); g.restore(); };
const CUTS = [
  (g) => { for (const r of [0.62, 0.4]) cut(g, 0.09, () => { g.beginPath(); g.arc(0, 0, r, 0, TAU); }); g.fillStyle = hued(0.42, GOLD, 1, 1.2); g.beginPath(); g.arc(0, 0, 0.17, 0, TAU); g.fill(); },
  (g) => cut(g, 0.085, () => { g.beginPath(); g.moveTo(-0.78, 0); g.quadraticCurveTo(0, -0.72, 0.78, 0); g.quadraticCurveTo(0, 0.72, -0.78, 0); g.moveTo(0.22, 0); g.arc(0, 0, 0.22, 0, TAU); }),
  (g) => { for (let i = -2; i <= 2; i++) cut(g, 0.07, () => { g.beginPath(); g.moveTo(-0.7, i * 0.26); g.lineTo(0.7, i * 0.26); }); },
  (g) => { for (let i = 0; i < 4; i++) cut(g, 0.07, () => { const r = 0.2 + i * 0.2; g.beginPath(); g.arc(0, 0.5, r, Math.PI, TAU); }); },
  (g, v) => { for (let i = 0; i < 16; i++) { const x = (i % 4) * 0.34 - 0.51, y = ((i / 4) | 0) * 0.34 - 0.51; g.fillStyle = hued(0.26 + ((i * 7) % 5) * 0.06, ['#2f8a92', '#d59a4a', '#b9543c', '#3b6f9c'][(i * 5 + (i >> 2)) % 4], 1, 1.25); g.fillRect(x - 0.145, y - 0.145, 0.29, 0.29); } },       // little glazed tiles
];
// What grows between the stones: cushions of coral and mint, each a dome with its own light.
function growth(g, rng, x, y, r, sand = false) {
  const kinds = [['#e07a62', 0.5], ['#6fc4a4', 0.46], ['#d9a84e', 0.52], ['#c56a9a', 0.44]], n = Math.round(rng.range(5, 12)), [hex, v] = kinds[rng.int(0, 3)];
  for (let i = 0; i < n; i++) {
    const t = rng() * TAU, d = Math.sqrt(rng()) * r, q = rng.range(0.07, 0.17) * (1.2 - d / r * 0.5), X = x + Math.cos(t) * d, Y = y + Math.sin(t) * d;
    g.fillStyle = g8(0.06, 0.55); g.beginPath(); g.arc(X + q * 0.45, Y + q * 0.2, q * 1.06, 0, TAU); g.fill();
    g.fillStyle = hued(v * 0.62, hex, 1, 1.15); g.beginPath(); g.arc(X, Y, q, 0, TAU); g.fill();
    g.fillStyle = hued(v, hex, 1, 1.15); g.beginPath(); g.arc(X - q * 0.18, Y - q * 0.08, q * 0.74, 0, TAU); g.fill();
    g.fillStyle = hued(Math.min(0.9, v * 1.6), hex, 0.9, 0.8); g.beginPath(); g.arc(X - q * 0.4, Y - q * 0.18, q * 0.26, 0, TAU); g.fill();
  }
}
// The whole pavement. Broad blocks in true rings, most of them broken into two or three, no two courses alike.
function pave(g, rng, v0, k = 1) {
  const bands = [3.4, 5.9, 8.2, 10.6, 13.0, 15.7, 18.3], count = [8, 12, 16, 20, 24, 28], spots = [];
  for (let b = 0; b < bands.length - 1; b++) {
    const n = count[b], r0 = bands[b], r1 = bands[b + 1];
    for (let i = 0; i < n; i++) {
      const a0 = ((i + (b % 2) * 0.5) / n) * TAU, a1 = a0 + TAU / n, hue = HUES[rng.int(0, HUES.length - 1)], tone = () => v0 * rng.range(0.88, 1.16), J = 0.075;
      const split = rng(), mid = a0 + (a1 - a0) * rng.range(0.36, 0.64), rm = r0 + (r1 - r0) * rng.range(0.4, 0.6);
      const lay = (A, B, C, D, m) => { stone(g, rng, block(rng, A, B, C, D, J), tone(), rng.chance(0.75) ? hue : HUES[rng.int(0, HUES.length - 1)], k, m); };
      if (split < 0.36) lay(r0, r1, a0, a1, rng.chance(0.62) ? CUTS[rng.int(0, CUTS.length - 1)] : null);
      else if (split < 0.62) { lay(r0, r1, a0, mid); lay(r0, r1, mid, a1); }
      else if (split < 0.84) { lay(r0, rm, a0, a1); lay(rm, r1, a0, mid); lay(rm, r1, mid, a1); }
      else { lay(r0, rm, a0, mid); lay(r0, rm, mid, a1); lay(rm, r1, a0, a1); }
      spots.push([Math.cos(a0) * r1, Math.sin(a0) * r1], [Math.cos(mid) * rm, Math.sin(mid) * rm], [Math.cos(a0) * rm, Math.sin(a0) * rm]);
    }
  }
  return spots;
}
// The kerb at the foot of the wall: thick stones that stand a little higher than the rest.
function kerb(g, rng, v, k = 1) {
  g.fillStyle = g8(0.05); g.beginPath(); g.arc(0, 0, ARENA_R + 0.5, 0, TAU); g.arc(0, 0, 18.25, 0, TAU, true); g.fill();
  for (let i = 0; i < 52; i++) { const a0 = (i / 52) * TAU; stone(g, rng, block(rng, 18.42, 20.3, a0, a0 + TAU / 52, 0.07), v * rng.range(0.86, 1.1), i % 4 ? ['#6b8f96', 0.8] : ['#c98f5c', 0.9], k); }
  g.lineWidth = 0.13; g.strokeStyle = hued(0.44, GOLD, 1, 1.1); g.beginPath(); g.arc(0, 0, 18.32, 0, TAU); g.stroke();
}

// The same pens and stones for a floor of another shape (blind.js).
export const Pens = { g8, hued, soft, claw, stone, block, cut, CUTS, HUES, growth, pave, finish, DUNE, GOLD };

// ------------------------------------------------------------------ stone
export function makeFloorTexture(size = 2048, seed = 7) {
  const rng = makeRng(seed), { cv, g } = ground(size, 0.09);
  g.fillStyle = hued(0.1, '#24505a', 1, 1.2); g.beginPath(); g.arc(0, 0, 20.4, 0, TAU); g.fill();              // down in the joints it is wet and green
  const spots = pave(g, rng, 0.46);
  kerb(g, rng, 0.42);
  carveEye(g, '#2b7f8c', '#d09a3c');
  gratings(g, 0.36, 0.24);

  // sand blown in, what grows, and hair cracks
  for (let i = 0; i < 16; i++) { const [x, y] = spot(rng, 18); soft(g, x, y, rng.range(1.2, 3), hued(0.55, DUNE, rng.range(0.14, 0.3)), hued(0.55, DUNE, 0)); }
  for (const [x, y] of spots) if (Math.hypot(x, y) > 5.6 && rng.chance(0.13 + 0.16 * Math.max(0, Math.sin(x * 0.42 + 1) * Math.cos(y * 0.37)))) growth(g, rng, x, y, rng.range(0.25, 0.75));
  for (let i = 0; i < 20; i++) {
    let [x, y] = spot(rng, 18), dir = rng() * TAU; const P = [[x, y]];
    for (let k = rng.int(4, 9); k > 0; k--) { dir += (rng() - 0.5) * 1.6; const l = rng.range(0.25, 0.7); x += Math.cos(dir) * l; y += Math.sin(dir) * l; P.push([x, y]); }
    cut(g, rng.range(0.035, 0.07), () => { g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); });
  }
  for (let i = 0; i < 4; i++) { const [x, y] = spot(rng, 16.5); splash(g, x, y, rng.range(0.3, 0.55), rng, 0.6); }
  spireShadows(g, 0.6); wallShadow(g, 0.3);
  bowl(g, 0.4);
  return finish(cv);
}

// ------------------------------------------------------------------ sand
export function makeSandTexture(size = 2048, seed = 23) {
  const rng = makeRng(seed), { cv, g } = ground(size, 0.6);

  // broad drifts: apricot and rose where the sand lies high, blue-green in the hollows
  for (let i = 0; i < 90; i++) {
    const [x, y] = spot(rng, 19.5), light = rng() < 0.62, h = light ? ['#e0a04a', '#e07c56', '#e8b868'][i % 3] : ['#2a6a7a', '#7a4a78'][i % 2], v = light ? 0.7 : 0.36;
    soft(g, x, y, rng.range(1.6, 5.5), hued(v, h, rng.range(0.16, 0.3), 0.85), hued(v, h, 0, 0.85));
  }
  // the old pavement, where the wind has cleared it: cut out with ragged edges, and the sand round it lies higher
  {
    const u = ground(size, 0.09), q = ground(size, 0), h = q.g;
    u.g.fillStyle = hued(0.12, '#24505a', 1, 1.4); u.g.beginPath(); u.g.arc(0, 0, 20.4, 0, TAU); u.g.fill();
    pave(u.g, rng, 0.46, 1.25); carveEye(u.g, '#2b7f8c', '#d09a3c');
    h.clearRect(-30, -30, 60, 60); h.fillStyle = '#fff';
    // each clearing has one ragged outline, drawn out along the wind, and a few scraps beside it
    const bare = [[0, 0, 5.0], [-8.4, 7.4, 3.0], [9.4, -6.6, 3.3], [6.4, 10.4, 2.5], [-11.2, -5.2, 2.7], [12.9, 5.0, 2.1], [-3.4, -12.6, 2.6], [-14.2, 4.0, 1.6]], WIND = -Math.PI / 4 + 0.16;
    const patch = (X, Y, r, wild) => {
      const f = [rng() * 6, rng() * 6, rng() * 6], n = 72; h.save(); h.translate(X, Y); h.rotate(WIND); h.beginPath();
      for (let i = 0; i < n; i++) { const t = (i / n) * TAU, k = r * (0.84 + wild * (0.2 * Math.sin(2 * t + f[0]) + 0.13 * Math.sin(5 * t + f[1]) + 0.08 * Math.sin(11 * t + f[2]) + rng.range(-0.03, 0.03))); h.lineTo(Math.cos(t) * k * 1.3, Math.sin(t) * k * 0.86); }
      h.closePath(); h.fill(); h.restore();
    };
    for (const [X, Y, r] of bare) { patch(X, Y, r, 1); for (let i = 0; i < 2; i++) { const t = rng() * TAU; patch(X + Math.cos(t) * r * 1.4, Y + Math.sin(t) * r * 1.2, r * rng.range(0.18, 0.28), 1.1); } }
    u.g.save(); u.g.setTransform(1, 0, 0, 1, 0, 0); u.g.globalCompositeOperation = 'destination-in'; u.g.drawImage(q.cv, 0, 0); u.g.restore();
    const lay = (dx, dy, a, op) => { g.save(); g.globalAlpha = a; if (op) g.globalCompositeOperation = op; g.setTransform(1, 0, 0, 1, dx * q.U, dy * q.U); g.drawImage(q.cv, 0, 0); g.restore(); };
    lay(-LX * 0.1, -LY * 0.1, 0.55, 'soft-light');                                                 // the lit lip of the sand on the far side
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(u.cv, 0, 0); g.restore();
    // the shade that the higher sand throws on the stone: the cut-out less itself moved away from the light
    h.save(); h.setTransform(1, 0, 0, 1, LX * 0.22 * q.U, LY * 0.22 * q.U); h.globalCompositeOperation = 'destination-out'; h.drawImage(cloneOf(q.cv), 0, 0); h.restore();
    h.save(); h.globalCompositeOperation = 'source-in'; h.fillStyle = 'rgba(16,10,40,1)'; h.fillRect(-30, -30, 60, 60); h.restore();
    lay(0, 0, 0.6);
    for (let i = 0; i < 46; i++) { const [X, Y, r] = bare[i % bare.length], t = rng() * TAU, d = r * rng.range(0.55, 1.1); g.fillStyle = g8(0.62, rng.range(0.5, 0.9)); g.beginPath(); g.ellipse(X + Math.cos(t) * d, Y + Math.sin(t) * d, rng.range(0.4, 1.1), rng.range(0.05, 0.15), WIND, 0, TAU); g.fill(); }       // tongues of sand across it
    u.cv.width = q.cv.width = 1;
  }

  // The wind has laid it in long ripples, all one way across the screen, that part and close again like the grain of wood.
  // Each is one bold stroke, dark on the side away from the light, and here and there it has been blown out.
  g.save(); g.rotate(-Math.PI / 4 + 0.16);
  const wave = (x, c) => c + 1.25 * Math.sin(x * 0.2 + c * 0.11) + 0.42 * Math.sin(x * 0.47 + c * 0.35 + 1.3) + 0.16 * Math.sin(x * 1.05 + c * 0.8);
  const bare = (x, c) => 0.5 + 0.5 * Math.sin(x * 0.31 + c * 0.52 + 0.7) * Math.cos(c * 0.27 - x * 0.12) + 0.22 * Math.sin(x * 0.9 - c * 1.3);
  for (let c = -21; c < 21; c += 0.72) {
    for (const [o, v, a, w, h] of [[0.15, 0.36, 0.34, 0.26, '#9a4a5a'], [-0.05, 0.9, 0.42, 0.1, '#ffd890']]) {
      let last = null;
      for (let x = -20; x <= 20; x += 0.25) {
        const k = Math.max(0, Math.min(1, (bare(x, c) - 0.46) * 3.4)), p = [x, wave(x, c) + o];
        if (last && k > 0.05 && Math.hypot(x, p[1]) > 5) { g.strokeStyle = hued(v, h, a * k, 0.6); g.lineWidth = w * k; g.beginPath(); g.moveTo(...last); g.lineTo(...p); g.stroke(); }
        last = p;
      }
    }
  }
  // dunes, each a crescent with a sharp crest: the hollow side lies in violet shade
  for (const [x, y, q] of [[-9.5, -8.6, 3.0], [11.2, 5.4, 3.3], [-13, 4.6, 2.3], [8.2, -10.6, 2.7], [-2.4, 13.0, 3.0], [2.8, -14.6, 2.4], [-7.2, 10.6, 1.9], [14.4, -3.2, 2.1]]) {
    g.save(); g.translate(x, y); g.scale(q, q);
    soft(g, 0, -0.2, 1.25, hued(0.8, '#f0b860', 0.55, 0.8), hued(0.8, '#f0b860', 0, 0.8));
    const crest = () => { g.moveTo(-1.08, 0.46); g.quadraticCurveTo(-0.55, -0.4, 0, -0.4); g.quadraticCurveTo(0.55, -0.4, 1.08, 0.46); };
    g.fillStyle = hued(0.34, '#7a4668', 0.62, 0.8); g.beginPath(); crest(); g.quadraticCurveTo(0.5, 0.2, 0, 0.24); g.quadraticCurveTo(-0.5, 0.2, -1.08, 0.46); g.fill();
    g.fillStyle = hued(0.25, '#4a3a78', 0.4, 0.8); g.beginPath(); crest(); g.quadraticCurveTo(0.5, -0.04, 0, -0.04); g.quadraticCurveTo(-0.5, -0.04, -1.08, 0.46); g.fill();
    g.strokeStyle = hued(0.95, '#ffe0a0', 0.9, 0.7); g.lineWidth = 0.04; g.beginPath(); crest(); g.stroke();
    g.restore();
  }
  g.restore();
  // what earlier rounds left: a little blood, ribs that never got buried
  for (let i = 0; i < 4; i++) { const [x, y] = spot(rng, 16); splash(g, x, y, rng.range(0.34, 0.65), rng, 0.6); }
  for (const [a, r] of [[0.7, 15.6], [-1.35, 16.2], [2.5, 16.4]]) {
    g.save(); g.translate(Math.cos(FAR_ANG + a) * r, Math.sin(FAR_ANG + a) * r); g.rotate(a * 2);
    for (let k = 0; k < 5; k++) for (const [o, v, al] of [[0.12, 0.12, 0.55], [0, 0.86, 1]]) { g.fillStyle = g8(v, al); const l = 1.25 - Math.abs(k - 2) * 0.22; claw(g, k * 0.36 + o, -l * 0.5 + o, k * 0.36 + 0.42 + o, o, k * 0.36 + 0.1 + o, l * 0.5 + o, 0.13); }
    g.restore();
  }
  for (let i = 0; i < 190; i++) {
    const [x, y] = spot(rng, 18), s = rng.range(0.03, 0.12), hex = ['#5a8a92', '#d8a070', '#a86a5a', '#e8d8b0'][i % 4];
    g.fillStyle = g8(0.12, 0.5); g.beginPath(); g.ellipse(x + s * 0.8, y + s * 0.4, s, s * 0.7, 0, 0, TAU); g.fill();
    g.fillStyle = hued(0.4, hex, 1, 1.2); g.beginPath(); g.ellipse(x, y, s, s * 0.75, rng() * 3, 0, TAU); g.fill();
    g.fillStyle = hued(0.72, hex, 1, 1.1); g.beginPath(); g.ellipse(x - s * 0.25, y - s * 0.12, s * 0.6, s * 0.42, 0, 0, TAU); g.fill();
  }
  gratings(g, 0.24, 0.2);
  kerb(g, rng, 0.42, 1.5);
  for (let i = 0; i < 90; i++) { const a = rng() * TAU, r = rng.range(18, 19.6); soft(g, Math.cos(a) * r, Math.sin(a) * r, rng.range(0.5, 1.7), hued(0.6, '#e0a860', 0.95, 0.5), hued(0.6, '#e0a860', 0, 0.5), hued(0.58, '#d89a58', 0.75, 0.5)); }   // sand over the kerb
  spireShadows(g, 0.55, true); wallShadow(g, 0.28);
  bowl(g, 0.34);
  return finish(cv);
}
function cloneOf(cv) { const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; c.getContext('2d').drawImage(cv, 0, 0); return c; }

// The grain of the picture: strokes of a broad brush (r), and of a dry one (g). It tiles, and lies over both grounds.
export function makeBrush(size = 512) {
  const rng = makeRng(5), cv = document.createElement('canvas'); cv.width = cv.height = size;
  const g = cv.getContext('2d'); g.fillStyle = 'rgb(128,128,128)'; g.fillRect(0, 0, size, size);
  const dab = (x, y, l, w, a, style) => { g.fillStyle = style; for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) { g.save(); g.translate(x + dx, y + dy); g.rotate(a); g.beginPath(); g.ellipse(0, 0, l, w, 0, 0, TAU); g.fill(); g.restore(); } };
  g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 420; i++) { const v = rng.range(70, 190) | 0; dab(rng() * size, rng() * size, rng.range(14, 60), rng.range(4, 13), -0.62 + rng.range(-0.5, 0.5), `rgba(${v},128,128,0.36)`); }
  for (let i = 0; i < 2600; i++) { const v = rng.range(40, 220) | 0; dab(rng() * size, rng() * size, rng.range(2, 9), rng.range(0.7, 1.8), -0.62 + rng.range(-0.9, 0.9), `rgba(128,${v},128,0.32)`); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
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
