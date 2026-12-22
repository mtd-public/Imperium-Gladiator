// Procedural pit floor: ringed flagstones, a rose-window sigil, rune band,
// inlaid spokes, sand, stains and cracks — all drawn to one canvas texture.

import { THREE } from '../core/gfx.js';
import { ARENA_R, FAR_ANG } from '../config.js';
import { makeRng, TAU } from '../core/util.js';

const g8 = (v, a = 1) => { const c = Math.round(Math.max(0, Math.min(1, v)) * 255); return `rgba(${c},${c},${c},${a})`; };

export const HATCHES = [
  { ang: FAR_ANG + Math.PI - 0.62, r: 11.5 },
  { ang: FAR_ANG + Math.PI + 0.62, r: 11.5 },
];

export function makeFloorTexture(size = 2048, seed = 7) {
  const rng = makeRng(seed);
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d');
  const C = size / 2, U = C / ARENA_R; // px per world unit
  // CircleGeometry maps +x to the right and +y(up in uv) to -z once laid flat; we only
  // need rotational features so orientation is handled by the mesh rotation.

  g.fillStyle = g8(0.2);
  g.fillRect(0, 0, size, size);
  g.translate(C, C);

  const ringArc = (r0, r1, a0, a1) => {
    g.beginPath();
    g.arc(0, 0, r1 * U, a0, a1);
    g.arc(0, 0, r0 * U, a1, a0, true);
    g.closePath();
  };

  // --- flagstone bands ---
  const bands = [6.3, 8.6, 11.0, 13.5, 16.0, 18.4];
  for (let b = 0; b < bands.length - 1; b++) {
    const r0 = bands[b], r1 = bands[b + 1], rm = (r0 + r1) / 2;
    const n = Math.round((TAU * rm) / 2.3 / 8) * 8;
    const off = rng() * TAU;
    for (let i = 0; i < n; i++) {
      const a0 = off + (i / n) * TAU, a1 = off + ((i + 1) / n) * TAU;
      ringArc(r0, r1, a0, a1);
      g.fillStyle = g8(0.235 + rng() * 0.11);
      g.fill();
      g.lineWidth = 3.2;
      g.strokeStyle = g8(0.09);
      g.stroke();
      // bevel highlight on one edge
      g.beginPath();
      g.arc(0, 0, (r1 - 0.07) * U, a0 + 0.012, a1 - 0.012);
      g.lineWidth = 1.5;
      g.strokeStyle = g8(0.42, 0.35);
      g.stroke();
    }
  }

  // --- outer gutter ---
  ringArc(18.4, ARENA_R + 0.5, 0, TAU);
  g.fillStyle = g8(0.13);
  g.fill();
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * TAU;
    g.save(); g.rotate(a);
    g.fillStyle = g8(0.04);
    g.fillRect(18.75 * U, -0.11 * U, 0.85 * U, 0.22 * U);
    g.restore();
  }
  g.lineWidth = 0.14 * U; g.strokeStyle = g8(0.52);
  g.beginPath(); g.arc(0, 0, 18.4 * U, 0, TAU); g.stroke();
  g.lineWidth = 0.05 * U; g.strokeStyle = g8(0.4);
  g.beginPath(); g.arc(0, 0, 18.15 * U, 0, TAU); g.stroke();

  // --- inlaid spokes + medallions ---
  for (let i = 0; i < 8; i++) {
    g.save(); g.rotate((i / 8) * TAU + TAU / 16);
    g.fillStyle = g8(0.46);
    g.fillRect(6.3 * U, -0.2 * U, 12.1 * U, 0.4 * U);
    g.fillStyle = g8(0.1);
    g.fillRect(6.3 * U, -0.045 * U, 12.1 * U, 0.09 * U);
    for (const r of bands) { // diamond studs at ring crossings
      g.save(); g.translate(r * U, 0); g.rotate(Math.PI / 4);
      g.fillStyle = g8(0.62); g.fillRect(-0.3 * U, -0.3 * U, 0.6 * U, 0.6 * U);
      g.fillStyle = g8(0.08); g.fillRect(-0.13 * U, -0.13 * U, 0.26 * U, 0.26 * U);
      g.restore();
    }
    g.restore();
    // quatrefoil medallion between spokes
    g.save(); g.rotate((i / 8) * TAU); g.translate(12.25 * U, 0);
    g.fillStyle = g8(0.15); g.beginPath(); g.arc(0, 0, 1.25 * U, 0, TAU); g.fill();
    g.lineWidth = 0.1 * U; g.strokeStyle = g8(0.55); g.stroke();
    for (let k = 0; k < 4; k++) {
      g.save(); g.rotate((k / 4) * TAU + Math.PI / 4);
      g.beginPath(); g.arc(0.52 * U, 0, 0.46 * U, 0, TAU);
      g.lineWidth = 0.07 * U; g.strokeStyle = g8(0.6); g.stroke();
      g.restore();
    }
    g.fillStyle = g8(0.6); g.beginPath(); g.arc(0, 0, 0.16 * U, 0, TAU); g.fill();
    g.restore();
  }

  // --- rune band ---
  ringArc(5.2, 6.3, 0, TAU);
  g.fillStyle = g8(0.5); g.fill();
  g.lineWidth = 0.07 * U; g.strokeStyle = g8(0.08);
  g.beginPath(); g.arc(0, 0, 6.3 * U, 0, TAU); g.stroke();
  g.beginPath(); g.arc(0, 0, 5.2 * U, 0, TAU); g.stroke();
  g.lineCap = 'square';
  for (let i = 0; i < 60; i++) {
    g.save(); g.rotate((i / 60) * TAU); g.translate(5.75 * U, 0);
    g.strokeStyle = g8(0.1); g.lineWidth = 0.075 * U;
    const k = rng.int(0, 5);
    g.beginPath();
    g.moveTo(-0.3 * U, 0); g.lineTo(0.3 * U, 0);
    if (k === 0) { g.moveTo(0.3 * U, 0); g.lineTo(0.05 * U, 0.2 * U); g.moveTo(0.3 * U, 0); g.lineTo(0.05 * U, -0.2 * U); }
    if (k === 1) { g.moveTo(0, 0); g.lineTo(0.2 * U, 0.2 * U); g.moveTo(-0.15 * U, 0); g.lineTo(0.05 * U, 0.2 * U); }
    if (k === 2) { g.moveTo(-0.3 * U, -0.18 * U); g.lineTo(0.3 * U, 0.18 * U); }
    if (k === 3) { g.moveTo(0.1 * U, -0.2 * U); g.lineTo(0.1 * U, 0.2 * U); g.moveTo(-0.12 * U, -0.2 * U); g.lineTo(-0.12 * U, 0.2 * U); }
    if (k === 4) { g.moveTo(-0.3 * U, 0); g.lineTo(0, 0.22 * U); g.lineTo(0.3 * U, 0); }
    g.stroke();
    g.restore();
  }

  // --- central rose ---
  g.fillStyle = g8(0.12);
  g.beginPath(); g.arc(0, 0, 5.2 * U, 0, TAU); g.fill();
  const petals = 12;
  for (let i = 0; i < petals; i++) {
    g.save(); g.rotate((i / petals) * TAU);
    // lancet petal pointing outward
    g.beginPath();
    g.moveTo(1.55 * U, 0);
    g.bezierCurveTo(2.4 * U, 0.95 * U, 3.9 * U, 0.98 * U, 4.85 * U, 0);
    g.bezierCurveTo(3.9 * U, -0.98 * U, 2.4 * U, -0.95 * U, 1.55 * U, 0);
    const grd = g.createLinearGradient(1.5 * U, 0, 4.9 * U, 0);
    grd.addColorStop(0, g8(0.34)); grd.addColorStop(1, g8(0.2));
    g.fillStyle = grd; g.fill();
    g.lineWidth = 0.09 * U; g.strokeStyle = g8(0.62); g.stroke();
    // trefoil eye
    g.beginPath(); g.arc(3.45 * U, 0, 0.42 * U, 0, TAU);
    g.fillStyle = g8(0.1); g.fill();
    g.lineWidth = 0.06 * U; g.strokeStyle = g8(0.58); g.stroke();
    g.beginPath(); g.moveTo(1.9 * U, 0); g.lineTo(2.9 * U, 0);
    g.lineWidth = 0.05 * U; g.stroke();
    g.restore();
    // oculi between petals
    g.save(); g.rotate(((i + 0.5) / petals) * TAU);
    g.beginPath(); g.arc(4.55 * U, 0, 0.3 * U, 0, TAU);
    g.fillStyle = g8(0.42); g.fill();
    g.lineWidth = 0.05 * U; g.strokeStyle = g8(0.07); g.stroke();
    g.restore();
  }
  // hub
  g.fillStyle = g8(0.48); g.beginPath(); g.arc(0, 0, 1.55 * U, 0, TAU); g.fill();
  g.lineWidth = 0.09 * U; g.strokeStyle = g8(0.08); g.stroke();
  for (let i = 0; i < 6; i++) {
    g.save(); g.rotate((i / 6) * TAU);
    g.beginPath(); g.arc(0.78 * U, 0, 0.5 * U, 0, TAU);
    g.fillStyle = g8(0.16); g.fill();
    g.lineWidth = 0.06 * U; g.strokeStyle = g8(0.07); g.stroke();
    g.restore();
  }
  g.fillStyle = g8(0.07); g.beginPath(); g.arc(0, 0, 0.42 * U, 0, TAU); g.fill();
  g.fillStyle = g8(0.7); g.beginPath(); g.arc(0, 0, 0.16 * U, 0, TAU); g.fill();

  // --- floor hatches (beast lifts) ---
  for (const h of HATCHES) {
    // texture y axis is flipped relative to world z; mesh is rotated so that
    // canvas (x, y) -> world (x, z). Draw directly in world coords.
    const x = Math.cos(h.ang) * h.r * U, y = Math.sin(h.ang) * h.r * U;
    g.save(); g.translate(x, y); g.rotate(h.ang);
    const s = 1.7 * U;
    g.fillStyle = g8(0.07); g.fillRect(-s, -s, s * 2, s * 2);
    g.strokeStyle = g8(0.5); g.lineWidth = 0.14 * U; g.strokeRect(-s, -s, s * 2, s * 2);
    g.strokeStyle = g8(0.3); g.lineWidth = 0.09 * U;
    for (let i = -3; i <= 3; i++) {
      g.beginPath(); g.moveTo((i / 4) * s, -s); g.lineTo((i / 4) * s, s); g.stroke();
      g.beginPath(); g.moveTo(-s, (i / 4) * s); g.lineTo(s, (i / 4) * s); g.stroke();
    }
    g.restore();
  }

  // --- wear: sand, stains, cracks, scratches ---
  for (let i = 0; i < 70; i++) { // sand drifts
    const a = rng() * TAU, r = Math.sqrt(rng()) * 19 * U, rad = (0.8 + rng() * 2.6) * U;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    grd.addColorStop(0, g8(0.62, 0.16 + rng() * 0.12)); grd.addColorStop(1, g8(0.6, 0));
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fill();
  }
  for (let i = 0; i < 20; i++) { // old blood: soft-edged pools with spatter
    const a = rng() * TAU, r = Math.sqrt(rng()) * 18 * U;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    const rad = (0.25 + rng() * 0.6) * U;
    g.fillStyle = g8(0.03, 0.3 + rng() * 0.25);
    const pts = [];
    for (let k = 0; k < 11; k++) { const t = (k / 11) * TAU, rr = rad * (0.7 + rng() * 0.6); pts.push([x + Math.cos(t) * rr, y + Math.sin(t) * rr]); }
    g.beginPath();
    for (let k = 0; k < pts.length; k++) {
      const p0 = pts[k], p1 = pts[(k + 1) % pts.length];
      const mx = (p0[0] + p1[0]) / 2, my = (p0[1] + p1[1]) / 2;
      if (k === 0) g.moveTo(mx, my); else g.quadraticCurveTo(p0[0], p0[1], mx, my);
    }
    g.quadraticCurveTo(pts[0][0], pts[0][1], (pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2);
    g.fill();
    for (let k = 0; k < 12; k++) {
      const t = rng() * TAU, d = rad * (1.1 + rng() * 2.4);
      g.beginPath(); g.arc(x + Math.cos(t) * d, y + Math.sin(t) * d, (0.02 + rng() * 0.08) * U, 0, TAU); g.fill();
    }
  }
  g.lineCap = 'round';
  for (let i = 0; i < 34; i++) { // cracks
    let a = rng() * TAU, r = Math.sqrt(rng()) * 18 * U;
    let x = Math.cos(a) * r, y = Math.sin(a) * r, dir = rng() * TAU;
    g.strokeStyle = g8(0.05, 0.85); g.lineWidth = (0.03 + rng() * 0.05) * U;
    g.beginPath(); g.moveTo(x, y);
    const n = rng.int(4, 11);
    for (let k = 0; k < n; k++) {
      dir += (rng() - 0.5) * 1.3;
      x += Math.cos(dir) * (0.25 + rng() * 0.5) * U; y += Math.sin(dir) * (0.25 + rng() * 0.5) * U;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  for (let i = 0; i < 50; i++) { // drag scratches
    const a = rng() * TAU, r = (3 + rng() * 15) * U, len = 0.05 + rng() * 0.16;
    g.strokeStyle = g8(0.6, 0.12 + rng() * 0.12); g.lineWidth = 0.03 * U;
    g.beginPath(); g.arc(Math.cos(a) * 30, Math.sin(a) * 30, r, a, a + len); g.stroke();
  }
  // grit speckle
  for (let i = 0; i < 26000; i++) {
    const a = rng() * TAU, r = Math.sqrt(rng()) * C;
    g.fillStyle = rng() < 0.5 ? g8(0.02, 0.16) : g8(0.8, 0.09);
    const s = 1 + rng() * 2.2;
    g.fillRect(Math.cos(a) * r, Math.sin(a) * r, s, s);
  }
  // soft darkening toward the wall
  const vg = g.createRadialGradient(0, 0, 9 * U, 0, 0, 20.5 * U);
  vg.addColorStop(0, g8(0, 0)); vg.addColorStop(1, g8(0, 0.42));
  g.fillStyle = vg; g.beginPath(); g.arc(0, 0, C * 1.02, 0, TAU); g.fill();

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// Sand variant for ordinary fights: raked, trampled sand over the same stone,
// with the rose only just showing through at the centre.
export function makeSandTexture(size = 2048, seed = 23) {
  const rng = makeRng(seed);
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d');
  const C = size / 2, U = C / ARENA_R;
  g.fillStyle = g8(0.46);
  g.fillRect(0, 0, size, size);
  g.translate(C, C);

  // broad tonal drifts
  for (let i = 0; i < 150; i++) {
    const a = rng() * TAU, r = Math.sqrt(rng()) * 19.5 * U, rad = (1.5 + rng() * 4.5) * U;
    const x = Math.cos(a) * r, y = Math.sin(a) * r, light = rng() < 0.55;
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    grd.addColorStop(0, light ? g8(0.66, 0.13 + rng() * 0.1) : g8(0.2, 0.1 + rng() * 0.1));
    grd.addColorStop(1, light ? g8(0.66, 0) : g8(0.2, 0));
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fill();
  }
  // the old rose, mostly buried
  g.save(); g.globalAlpha = 0.2;
  g.strokeStyle = g8(0.16); g.lineWidth = 0.1 * U;
  for (const r of [5.2, 6.3]) { g.beginPath(); g.arc(0, 0, r * U, 0, TAU); g.stroke(); }
  for (let i = 0; i < 12; i++) {
    g.save(); g.rotate((i / 12) * TAU);
    g.beginPath(); g.moveTo(1.55 * U, 0);
    g.bezierCurveTo(2.4 * U, 0.95 * U, 3.9 * U, 0.98 * U, 4.85 * U, 0);
    g.bezierCurveTo(3.9 * U, -0.98 * U, 2.4 * U, -0.95 * U, 1.55 * U, 0);
    g.stroke(); g.restore();
  }
  g.beginPath(); g.arc(0, 0, 1.55 * U, 0, TAU); g.stroke();
  g.restore();
  for (let i = 0; i < 40; i++) { // sand drifted back over it
    const a = rng() * TAU, r = Math.sqrt(rng()) * 6.5 * U, rad = (0.6 + rng() * 1.6) * U;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    grd.addColorStop(0, g8(0.48, 0.5)); grd.addColorStop(1, g8(0.48, 0));
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fill();
  }
  // rake lines: long concentric grooves, broken and uneven
  g.lineCap = 'round';
  for (let r = 1.2; r < 18.2; r += 0.42 + rng() * 0.2) {
    let a = rng() * TAU;
    const end = a + TAU;
    while (a < end) {
      const len = 0.12 + rng() * 0.5, gap = 0.02 + rng() * 0.09;
      const wob = (rng() - 0.5) * 0.12 * U;
      g.lineWidth = (0.035 + rng() * 0.03) * U;
      g.strokeStyle = g8(0.24, 0.24 + rng() * 0.16);
      g.beginPath(); g.arc(0, 0, r * U + wob, a, a + len); g.stroke();
      g.strokeStyle = g8(0.74, 0.16 + rng() * 0.12);
      g.beginPath(); g.arc(0, 0, r * U + wob + 0.07 * U, a, a + len); g.stroke();
      a += len + gap;
    }
  }
  // trampled patches where the raking is gone
  for (let i = 0; i < 46; i++) {
    const a = rng() * TAU, r = Math.sqrt(rng()) * 17.5 * U, rad = (0.7 + rng() * 2.1) * U;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    const v = 0.4 + rng() * 0.14;
    grd.addColorStop(0, g8(v, 0.9)); grd.addColorStop(0.6, g8(v, 0.6)); grd.addColorStop(1, g8(v, 0));
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fill();
    for (let k = 0; k < 10; k++) { // footprints
      const t = rng() * TAU, d = rng() * rad * 0.8;
      g.save(); g.translate(x + Math.cos(t) * d, y + Math.sin(t) * d); g.rotate(rng() * TAU);
      g.fillStyle = g8(0.2, 0.28); g.beginPath(); g.ellipse(0, 0, 0.17 * U, 0.08 * U, 0, 0, TAU); g.fill();
      g.fillStyle = g8(0.78, 0.2); g.beginPath(); g.ellipse(0.03 * U, 0.06 * U, 0.17 * U, 0.04 * U, 0, 0, TAU); g.fill();
      g.restore();
    }
  }
  // soaked-in blood, drag furrows, claw rakes
  for (let i = 0; i < 9; i++) {
    const a = rng() * TAU, r = Math.sqrt(rng()) * 17 * U, rad = (0.4 + rng() * 0.8) * U;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    grd.addColorStop(0, g8(0.05, 0.5)); grd.addColorStop(0.55, g8(0.08, 0.3)); grd.addColorStop(1, g8(0.1, 0));
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fill();
  }
  for (let i = 0; i < 7; i++) { // drag furrows: short, soft
    let a = rng() * TAU, r = Math.sqrt(rng()) * 16 * U, x = Math.cos(a) * r, y = Math.sin(a) * r, dir = rng() * TAU;
    g.strokeStyle = g8(0.26, 0.2); g.lineWidth = (0.22 + rng() * 0.2) * U;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 3; k++) { dir += (rng() - 0.5) * 0.3; x += Math.cos(dir) * 0.7 * U; y += Math.sin(dir) * 0.7 * U; g.lineTo(x, y); }
    g.stroke();
  }
  for (let i = 0; i < 12; i++) {
    const a = rng() * TAU, r = Math.sqrt(rng()) * 17 * U;
    g.save(); g.translate(Math.cos(a) * r, Math.sin(a) * r); g.rotate(rng() * TAU);
    g.strokeStyle = g8(0.16, 0.6); g.lineWidth = 0.05 * U;
    for (let k = -1; k <= 1; k++) { g.beginPath(); g.moveTo(-0.5 * U, k * 0.16 * U); g.quadraticCurveTo(0, k * 0.2 * U + 0.1 * U, 0.6 * U, k * 0.13 * U); g.stroke(); }
    g.restore();
  }
  // bone chips and pebbles
  for (let i = 0; i < 420; i++) {
    const a = rng() * TAU, r = Math.sqrt(rng()) * 18.2 * U;
    const x = Math.cos(a) * r, y = Math.sin(a) * r, s = (0.03 + rng() * 0.07) * U;
    g.fillStyle = g8(0.16, 0.5); g.beginPath(); g.ellipse(x + s * 0.5, y + s * 0.5, s, s * 0.7, 0, 0, TAU); g.fill();
    g.fillStyle = g8(rng() < 0.5 ? 0.82 : 0.6, 0.9); g.beginPath(); g.ellipse(x, y, s, s * 0.7, rng() * 3, 0, TAU); g.fill();
  }
  // grain
  for (let i = 0; i < 60000; i++) {
    const a = rng() * TAU, r = Math.sqrt(rng()) * C;
    g.fillStyle = rng() < 0.5 ? g8(0.1, 0.13) : g8(0.95, 0.12);
    const s = 1 + rng() * 1.8;
    g.fillRect(Math.cos(a) * r, Math.sin(a) * r, s, s);
  }
  // hatches
  for (const h of HATCHES) {
    const x = Math.cos(h.ang) * h.r * U, y = Math.sin(h.ang) * h.r * U;
    g.save(); g.translate(x, y); g.rotate(h.ang);
    const s = 1.7 * U;
    g.fillStyle = g8(0.06); g.fillRect(-s, -s, s * 2, s * 2);
    g.strokeStyle = g8(0.3); g.lineWidth = 0.2 * U; g.strokeRect(-s, -s, s * 2, s * 2);
    g.strokeStyle = g8(0.26); g.lineWidth = 0.09 * U;
    for (let i = -3; i <= 3; i++) {
      g.beginPath(); g.moveTo((i / 4) * s, -s); g.lineTo((i / 4) * s, s); g.stroke();
      g.beginPath(); g.moveTo(-s, (i / 4) * s); g.lineTo(s, (i / 4) * s); g.stroke();
    }
    g.restore();
  }
  // stone kerb + gutter at the wall
  g.beginPath(); g.arc(0, 0, (ARENA_R + 0.5) * U, 0, TAU); g.arc(0, 0, 18.4 * U, 0, TAU, true); g.closePath();
  g.fillStyle = g8(0.13); g.fill();
  for (let i = 0; i < 96; i++) {
    g.save(); g.rotate((i / 96) * TAU);
    g.fillStyle = g8(0.04); g.fillRect(18.75 * U, -0.11 * U, 0.85 * U, 0.22 * U);
    g.restore();
  }
  g.lineWidth = 0.2 * U; g.strokeStyle = g8(0.3);
  g.beginPath(); g.arc(0, 0, 18.4 * U, 0, TAU); g.stroke();
  // sand spilling over the kerb
  for (let i = 0; i < 60; i++) {
    const a = rng() * TAU, x = Math.cos(a) * 18.5 * U, y = Math.sin(a) * 18.5 * U, rad = (0.4 + rng() * 0.9) * U;
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    grd.addColorStop(0, g8(0.47, 0.85)); grd.addColorStop(1, g8(0.47, 0));
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fill();
  }
  const vg = g.createRadialGradient(0, 0, 10 * U, 0, 0, 20.5 * U);
  vg.addColorStop(0, g8(0, 0)); vg.addColorStop(1, g8(0, 0.34));
  g.fillStyle = vg; g.beginPath(); g.arc(0, 0, C * 1.02, 0, TAU); g.fill();

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// Tall hanging banner with a sword-and-halo emblem and a swallowtail hem.
export function makeBannerTexture() {
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 512;
  const g = cv.getContext('2d');
  g.clearRect(0, 0, 128, 512);
  g.beginPath();
  g.moveTo(0, 0); g.lineTo(128, 0); g.lineTo(128, 512); g.lineTo(64, 440); g.lineTo(0, 512); g.closePath();
  g.fillStyle = g8(0.1); g.fill();
  g.save(); g.clip();
  g.strokeStyle = g8(0.62); g.lineWidth = 6;
  g.strokeRect(9, 9, 110, 560);
  g.lineWidth = 2; g.strokeRect(18, 18, 92, 560);
  // halo with rays
  g.translate(64, 170);
  g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 34, 0, TAU); g.stroke();
  for (let i = 0; i < 16; i++) {
    g.save(); g.rotate((i / 16) * TAU);
    g.fillStyle = g8(0.62);
    g.beginPath(); g.moveTo(38, -3); g.lineTo(50 + (i % 2) * 8, 0); g.lineTo(38, 3); g.fill();
    g.restore();
  }
  // sword
  g.fillStyle = g8(0.78);
  g.fillRect(-4, -70, 8, 210);
  g.beginPath(); g.moveTo(-4, 140); g.lineTo(0, 168); g.lineTo(4, 140); g.fill();
  g.fillRect(-26, -34, 52, 8);
  g.beginPath(); g.arc(0, -78, 8, 0, TAU); g.fill();
  g.restore();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
