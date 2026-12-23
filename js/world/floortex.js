// The two grounds of the pit, each painted once on a canvas: crooked paving round a great carved Eye, and swirled sand
// with the same Eye half buried under it.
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
const BLOOD = '#742206', DUNE = '#a06a34', IRIS = '#45405f';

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
// A stroke that starts w0 wide, runs crooked for `len` and winds into a spiral at its tip.
const curl = (g, x, y, th, { len, w0, w1 = 0.02, bend = 0, kink = 0, ph = 0, r = 1, turns = 1, dir = 1 }) => {
  const P = [[x, y, th]], n = 20;
  for (let i = 1; i <= n; i++) {
    const h = th + bend * (i / n) + Math.sin((i / n) * 7 + ph) * kink;
    x += (Math.cos(h) * len) / n; y += (Math.sin(h) * len) / n; P.push([x, y, h]);
  }
  th = P[n][2];
  const m = Math.ceil((turns * TAU) / 0.3), q = Math.pow(0.16, 1 / m);
  for (let i = 0; i < m; i++) { th += dir * 0.3; x += Math.cos(th) * r * 0.3; y += Math.sin(th) * r * 0.3; r *= q; P.push([x, y, th]); }
  const half = (i) => w1 + (w0 - w1) * Math.pow(1 - i / (P.length - 1), 1.15), at = (i, s) => [P[i][0] - Math.sin(P[i][2]) * half(i) * s, P[i][1] + Math.cos(P[i][2]) * half(i) * s];
  g.beginPath(); g.moveTo(...at(0, 1));
  for (let i = 1; i < P.length; i++) g.lineTo(...at(i, 1));
  for (let i = P.length - 1; i >= 0; i--) g.lineTo(...at(i, -1));
  g.closePath(); g.fill();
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

// The Eye looks up out of the floor. Drawn in the frame of the screen: +x is right, +y is down.
// It is as long as four men, and seen from up there it is an eye, not a circle.
function carveEye(g, seed) {
  const rng = makeRng(seed);
  g.save(); g.rotate(-Math.PI / 4);
  const lids = () => {
    g.beginPath(); g.moveTo(-8.5, 1.0);
    g.bezierCurveTo(-5.4, -7.2, 2.6, -9.4, 8.6, -1.2);
    g.bezierCurveTo(5.2, 6.0, -3.8, 8.0, -8.5, 1.0);
    g.closePath();
  };
  // lashes first, so the lid closes over their roots
  const lashes = [[-6.4, -2.9, -2.5, 1.5], [-4.7, -4.6, -2.25, 2.0], [-2.7, -5.8, -1.95, 2.3], [-0.5, -6.35, -1.66, 2.6], [1.8, -6.25, -1.36, 2.4], [3.9, -5.4, -1.06, 2.2], [5.8, -4.0, -0.78, 1.8], [7.3, -2.6, -0.5, 1.4]];
  for (const [x, y, th, len] of lashes) {
    const o = { len, w0: 0.24, w1: 0.05, bend: (th + 1.6) * 0.5, r: 0.62, turns: 0.95, dir: th < -1.6 ? -1 : 1, kink: 0.1, ph: x };
    g.fillStyle = g8(0.52, 0.3); curl(g, x + 0.09, y + 0.12, th, o);
    g.fillStyle = g8(0.13); curl(g, x, y, th, o);
  }
  // the ball: one smooth slab
  lids(); g.fillStyle = g8(0.4); g.fill();
  g.save(); lids(); g.clip();
  for (let i = 0; i < 9; i++) {                      // veins, creeping in from the corners
    const s = i % 2 ? 1 : -1, y = rng.range(-1.4, 1.8);
    g.strokeStyle = hued(0.3, '#7c2f3a', 0.5); g.lineWidth = 0.07;
    let x = s * rng.range(7.2, 8.2), q = y * 0.5; g.beginPath(); g.moveTo(x, q);
    for (let k = 0; k < 5; k++) { x -= s * rng.range(0.35, 0.7); q += rng.range(-0.34, 0.34) + y * 0.12; g.lineTo(x, q); }
    g.stroke();
  }
  // the iris, a little too high and a little to one side
  const X = 0.2, Y = -0.75, R = 4.7;
  g.save(); g.translate(X, Y);
  const wob = (r, a, k) => r + Math.sin(a * 5 + 1) * 0.09 * k + Math.sin(a * 9 + 2) * 0.06 * k;
  const ring = (r, k) => { g.beginPath(); for (let i = 0; i <= 60; i++) { const a = (i / 60) * TAU, q = wob(r, a, k); g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); };
  ring(R, 1);
  const d = g.createRadialGradient(0, 0, 0.8, 0, 0, R);
  d.addColorStop(0, hued(0.35, IRIS, 1, 0.8)); d.addColorStop(0.62, hued(0.29, IRIS, 1, 0.85)); d.addColorStop(1, hued(0.18, IRIS));
  g.fillStyle = d; g.fill();
  const n = 19;
  for (let i = 0; i < n; i++) {                      // fibres, no two alike
    const a = ((i + rng.range(-0.3, 0.3)) / n) * TAU, r0 = rng.range(1.3, 1.9), r1 = rng.range(3.2, 4.4), b = a + rng.range(-0.16, 0.16), m = (r0 + r1) / 2, k = a + rng.range(-0.22, 0.22);
    g.fillStyle = i % 2 ? hued(0.43, '#7f789c', 0.6) : hued(0.15, IRIS, 0.7);
    claw(g, Math.cos(a) * r0, Math.sin(a) * r0, Math.cos(k) * m, Math.sin(k) * m, Math.cos(b) * r1, Math.sin(b) * r1, i % 2 ? 0.24 : 0.34);
  }
  ring(R, 1); g.strokeStyle = g8(0.11); g.lineWidth = 0.42; g.stroke();
  g.rotate(0.09);                                    // a slit, standing almost upright
  g.fillStyle = g8(0.1); claw(g, 0, -3.7, 0, 0, 0, 3.7, 2.0);
  g.fillStyle = g8(0.62, 0.55); claw(g, -2.5, -1.5, -2.0, -3.0, -0.95, -3.1, 0.34);
  g.restore();
  // the lid's own shadow lies across the top of the ball
  g.fillStyle = g8(0, 0.3); g.beginPath(); g.moveTo(-8.5, 1.0); g.bezierCurveTo(-5.4, -7.2, 2.6, -9.4, 8.6, -1.2); g.bezierCurveTo(2.6, -7.2, -4.6, -5.4, -8.5, 1.0); g.fill();
  g.restore();
  // the lids: heavy above, thin below, and a crease over them
  g.lineWidth = 0.2; g.strokeStyle = g8(0.12); lids(); g.stroke();
  g.fillStyle = g8(0.1);
  g.beginPath(); g.moveTo(-8.9, 1.5); g.bezierCurveTo(-5.6, -7.5, 2.6, -9.8, 9.3, -1.3); g.bezierCurveTo(2.7, -8.8, -5.2, -6.6, -8.9, 1.5); g.fill();
  g.strokeStyle = g8(0.17); g.lineWidth = 0.1;
  g.beginPath(); g.moveTo(-6.9, -3.4); g.bezierCurveTo(-3.4, -8.3, 3.2, -8.9, 7.4, -3.8); g.stroke();
  // it has wept
  for (const [x, y, l] of [[-4.4, 4.55, 1.5], [-2.0, 5.3, 2.9], [1.1, 4.85, 1.9], [3.4, 3.6, 1.1]]) {
    g.fillStyle = g8(0.14); claw(g, x, y - 0.1, x + 0.06, y + l * 0.5, x + 0.02, y + l, 0.12);
    g.beginPath(); g.ellipse(x + 0.02, y + l, 0.13, 0.22, 0, 0, TAU); g.fill();
  }
  g.restore();
}

// The spires stand far outside the picture, but their shadows lie across the pit: long, crooked, all one way (the way
// the sun falls, gfx.js), each wound up at its tip.
function spireShadows(g, k, sand) {
  g.save(); g.rotate(Math.atan2(12, 38));
  const S = sand ? [[-14.2, 1.5, 13.5, -1, 1.5], [-9.4, 2.5, 21.5, 1, 2.2], [11.6, 2.0, 18.5, 1, 1.9]]      // the sand is left clear where the fighting is
    : [[-14.2, 1.5, 13.5, -1, 1.5], [-8.6, 2.5, 25.5, 1, 2.3], [-2.4, 1.7, 15.5, -1, 1.7], [4.3, 2.8, 29.0, -1, 2.6], [11.4, 1.8, 17.5, 1, 1.8]];
  for (const [y, w, len, dir, r] of S) for (const [grow, a] of [[0.22, 0.1], [0, 0.26]]) {
    g.fillStyle = g8(0, a * k);
    curl(g, -22, y, 0.02 * dir, { len, w0: w + grow, w1: 0.1 + grow, bend: -dir * 0.12, kink: 0.05, ph: y, r, turns: 1.25, dir });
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

  // paving that nobody laid straight: the courses swell and sink, the joints lean
  const bands = [4.2, 6.6, 8.9, 11.5, 14.0, 16.3, 18.4], swell = bands.map((r, i) => [i === bands.length - 1 ? 0 : rng.range(0.1, 0.2), rng.int(3, 6), rng() * TAU]);
  const rad = (i, a) => bands[i] + swell[i][0] * (Math.sin(a * swell[i][1] + swell[i][2]) + 0.5 * Math.sin(a * (swell[i][1] * 2 + 1) + swell[i][2] * 3));
  for (let b = 0; b < bands.length - 1; b++) {
    const n = Math.round((TAU * (bands[b] + bands[b + 1])) / 2 / rng.range(2.3, 2.9)), off = rng() * TAU, joint = [];
    for (let i = 0; i < n; i++) joint.push([off + ((i + rng.range(-0.2, 0.2)) / n) * TAU, rng.range(-0.34, 0.34) / bands[b + 1]]);
    for (let i = 0; i < n; i++) {
      const [a0, s0] = joint[i], [a1x, s1] = joint[(i + 1) % n], a1 = i === n - 1 ? a1x + TAU : a1x, m = 7;
      g.beginPath();
      for (let k = 0; k <= m; k++) { const a = a0 - s0 + (a1 - s1 - a0 + s0) * (k / m), r = rad(b, a); g[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
      for (let k = m; k >= 0; k--) { const a = a0 + s0 + (a1 + s1 - a0 - s0) * (k / m), r = rad(b + 1, a); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      g.closePath();
      g.fillStyle = g8(0.375 + rng() * 0.075 - (rng.chance(0.12) ? 0.06 : 0)); g.fill();
      g.lineWidth = 0.13; g.strokeStyle = g8(0.17); g.stroke();
      g.beginPath();                                 // the edge the light catches
      for (let k = 1; k < m; k++) { const a = a0 - s0 + (a1 - s1 - a0 + s0) * (k / m), r = rad(b, a) + 0.13; g[k > 1 ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
      g.lineWidth = 0.045; g.strokeStyle = g8(0.6, 0.22); g.stroke();
    }
  }
  carveEye(g, 5);

  // other eyes in the paving, most of them asleep
  [[0.52, 11.9, 0], [1.24, 14.9, 1], [1.93, 10.6, 0], [2.72, 15.2, 0], [-0.44, 14.8, 1], [-1.2, 11.2, 0], [-1.86, 15.0, 0], [-2.6, 15.1, 1]].forEach(([a, r, open], i) => {
    g.save(); g.translate(Math.cos(FAR_ANG + a) * r, Math.sin(FAR_ANG + a) * r); g.rotate(-Math.PI / 4 + rng.range(-0.4, 0.4)); g.scale(i % 2 ? 1.05 : -0.95, 1.2);
    g.fillStyle = g8(0.2);
    if (open) {
      claw(g, -1.05, 0.1, 0, 0, 1.05, -0.05, 1.05); g.fillStyle = g8(0.36); claw(g, -0.86, 0.09, 0, 0.02, 0.86, -0.03, 0.78);
      g.fillStyle = g8(0.18); g.beginPath(); g.arc(0.05, 0.02, 0.36, 0, TAU); g.fill();
      g.fillStyle = g8(0.42); claw(g, 0.05, -0.3, 0.05, 0, 0.05, 0.32, 0.16);
    } else {
      claw(g, -1, -0.12, 0, 0.72, 1, -0.05, 0.13);
      for (const [x, y, u] of [[-0.62, 0.2, -0.32], [-0.22, 0.35, -0.12], [0.22, 0.34, 0.12], [0.62, 0.2, 0.34]]) claw(g, x, y, x + u * 0.4, y + 0.2, x + u, y + 0.46, 0.055);
    }
    g.restore();
  });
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
  const rng = makeRng(seed), { cv, g } = ground(size, 0.49);

  // broad drifts: ochre and rose where the sand lies high, violet in the hollows
  for (let i = 0; i < 110; i++) {
    const [x, y] = spot(rng, 19.5), light = rng() < 0.55, h = light ? (i % 3 ? '#c8923c' : '#c86a4a') : '#5a2f7a', v = light ? 0.66 : 0.26;
    soft(g, x, y, rng.range(1.5, 6), hued(v, h, rng.range(0.1, 0.2), 0.7), hued(v, h, 0, 0.7));
  }
  // the Eye, mostly buried
  g.save(); g.globalAlpha = 0.19; carveEye(g, 5); g.restore();
  for (let i = 0; i < 46; i++) { const [x, y] = spot(rng, 9); soft(g, x, y, rng.range(0.7, 2.6), g8(0.5, 0.42), g8(0.5, 0)); }

  // The sand is raked round and round, and the rake was drunk: here and there the lines run into an eddy.
  const eddies = [];
  for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + rng.range(-0.25, 0.25), r = rng.range(7.5, 15.5); eddies.push([Math.cos(a) * r, Math.sin(a) * r, rng.range(2.0, 3.6), i % 2 ? 1 : -1]); }
  const flow = (x, y) => {
    const l = Math.hypot(x, y) || 1; let u = -y / l, v = x / l;
    for (const [ex, ey, s, d] of eddies) { const dx = x - ex, dy = y - ey, q = Math.hypot(dx, dy) || 1e-3, w = 3.2 * Math.exp(-((q / s) ** 2)); u += ((-dy / q) * d - (dx / q) * 0.3) * w; v += ((dx / q) * d - (dy / q) * 0.3) * w; }
    return Math.atan2(v, u);
  };
  for (let i = 0; i < 760; i++) {
    let [x, y] = spot(rng, 18); const P = [[x, y]];
    for (let k = rng.int(10, 34); k > 0; k--) { const a = flow(x, y); x += Math.cos(a) * 0.17; y += Math.sin(a) * 0.17; P.push([x, y]); }
    for (const [o, v, a, w] of [[0, 0.24, 0.17, 0.055], [0.085, 0.8, 0.12, 0.045]]) {
      g.strokeStyle = g8(v, a * rng.range(0.7, 1.3)); g.lineWidth = w;
      g.beginPath(); P.forEach((p, k) => g[k ? 'lineTo' : 'moveTo'](p[0] + o, p[1] + o)); g.stroke();
    }
  }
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

// A crooked pennant of bent stripes, each ending in a point of its own, sewn with the Eye. aspect: height / width.
export function makePennantTexture(aspect = 3, seed = 1, cloth = ['#5a1c74', '#c08a2c']) {
  const rng = makeRng(seed * 31 + 7), W = 192, H = Math.round(W * aspect), n = 6;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), ph = seed * 1.7;
  const mid = (t) => 0.5 + 0.05 * Math.sin(t * 4.6 + ph) * Math.min(1, t * 3), half = (t) => 0.46 - 0.06 * t - 0.025 * Math.sin(t * 8 + ph) * Math.min(1, t * 4);
  const at = (u, t) => [(mid(t) + (u * 2 - 1) * half(t)) * W, t * H];
  g.lineJoin = 'round'; g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const end = Math.min(0.995, 0.86 + 0.14 * Math.abs(Math.sin(i * 2.3 + ph)) - (i % 2) * 0.05), cut = end - 0.3 / aspect, a = i / n, b = (i + 1) / n, dark = i % 2 === 0;
    g.beginPath();
    for (let k = 0; k <= 20; k++) g[k ? 'lineTo' : 'moveTo'](...at(a, (k / 20) * cut));
    const L = at(a, cut), T = at((a + b) / 2 + (rng() - 0.5) * 0.12, end), R = at(b, cut);
    g.quadraticCurveTo(L[0], (L[1] + T[1]) / 2, T[0], T[1]); g.quadraticCurveTo(R[0], (R[1] + T[1]) / 2, R[0], R[1]);
    for (let k = 20; k >= 0; k--) g.lineTo(...at(b, (k / 20) * cut));
    g.closePath();
    g.fillStyle = dark ? hued(0.15, cloth[0]) : hued(0.4, cloth[1]); g.fill();
    g.strokeStyle = hued(0.06, cloth[0]); g.lineWidth = 3; g.stroke();
  }
  // hem, with its stitches
  g.fillStyle = hued(0.46, '#c08a2c'); g.fillRect(W * 0.03, 0, W * 0.94, W * 0.09);
  g.strokeStyle = hued(0.1, cloth[0]); g.lineWidth = 3;
  for (let i = 1; i < 12; i++) { g.beginPath(); g.moveTo(W * (0.03 + i * 0.078), W * 0.015); g.lineTo(W * (0.045 + i * 0.078), W * 0.075); g.stroke(); }
  // the Eye: an almond with long curled lashes, and it weeps
  g.translate(mid(0.32) * W, Math.min(H * 0.36, W * 0.95)); g.rotate(-0.07);
  const almond = (w, h) => { g.beginPath(); g.moveTo(-w, 0); g.quadraticCurveTo(0, -h, w, 0); g.quadraticCurveTo(0, h, -w, 0); g.closePath(); };
  const line = (v, hex, w, path) => { g.strokeStyle = hued(v, hex); g.lineWidth = w; g.beginPath(); path(); g.stroke(); };
  const curl = (x, y, th, len, dir) => {           // a lash: out from the lid, and round into a spiral
    const px = [[x, y]]; let r = len * 0.32;
    for (let i = 0; i < 5; i++) { x += Math.cos(th) * len * 0.16; y += Math.sin(th) * len * 0.16; px.push([x, y]); }
    for (let i = 0; i < 16; i++) { th += dir * 0.42; x += Math.cos(th) * r * 0.42; y += Math.sin(th) * r * 0.42; r *= 0.87; px.push([x, y]); }
    px.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](...q));
  };
  const w = W * 0.38, h = W * 0.4;
  for (const [pen, v, hex] of [[13, 0.05, cloth[0]], [6, 0.78, '#f0d9a0']]) {
    for (let i = -2; i <= 2; i++) line(v, hex, pen, () => curl(i * w * 0.36, -h * (0.5 - Math.abs(i) * 0.11), -Math.PI / 2 + i * 0.36, W * 0.2, i < 0 ? -1 : 1));
    for (const [i, l] of [[-0.42, 0.2], [0, 0.34], [0.42, 0.16]]) line(v, hex, pen, () => { g.moveTo(i * w, h * (0.5 - Math.abs(i) * 0.34)); g.lineTo(i * w, h * 0.5 + l * W); });
  }
  almond(w * 1.14, h * 1.22); g.fillStyle = hued(0.05, cloth[0]); g.fill();
  almond(w, h); g.fillStyle = hued(0.8, '#f0d9a0'); g.fill();
  const disc = (r, v, hex, x = 0, y = 0) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = hued(v, hex); g.fill(); };
  disc(h * 0.44, 0.06, cloth[0]); disc(h * 0.36, 0.4, '#7a3ad0'); disc(h * 0.17, 0.02, cloth[0]); disc(h * 0.09, 0.95, '#fff6da', -h * 0.15, -h * 0.17);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
