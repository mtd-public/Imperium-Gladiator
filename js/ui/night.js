// The desert behind the gate, painted before anything of the game has loaded: a banded world going down behind dunes, and
// the black towers standing before it. The same picture as the title (world/space.js, world/arena.js), on the same pixel grid.

const TAU = Math.PI * 2;
const HUES = {
  colour: { sky: ['#3f3440', '#5d4144', '#85504a', '#ab624f', '#cb7a58', '#e39668'], world: ['#2f5254', '#5f7f75', '#a8665a', '#b88868', '#c7a884'], sand: ['#8a4b45', '#a75c4c', '#bd6f54'], tower: '#04090f', edge: '#1d4350', gold: '#a87a40', lamp: '#f0c98a', star: '#f6e2c0' },
  mono:   { sky: ['#1c1c1f', '#28282c', '#38383d', '#4a4a50', '#5e5e65', '#74747c'], world: ['#3c3c42', '#5c5c63', '#6e6e75', '#85858c', '#9b9ba2'], sand: ['#37373b', '#444449', '#525258'], tower: '#050506', edge: '#33333a', gold: '#77777e', lamp: '#d8d8dc', star: '#e6e6ea' },
};
const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const bayer = (x, y) => { const a = x & 1, b = y & 1, c = (x >> 1) & 1, d = (y >> 1) & 1; return (4 * (2 * a + 3 * b - 4 * a * b) + (2 * c + 3 * d - 4 * c * d) + 0.5) / 16; };
const rng = (s) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };

// One tower: a shaft with two shoulders, cut off at a slant, higher on the side of the middle. in: which side that is.
// Channels of the mask: red, the tower; green, its bands of gold.
function tower(c, x, foot, high, w, inward) {
  const box = (y0, y1, half, col = '#f00') => { c.fillStyle = col; c.fillRect(Math.round(x - half), Math.round(foot - high * y1), Math.max(1, Math.round(half * 2)), Math.max(1, Math.round(high * (y1 - y0)))); };
  box(-0.05, 0.66, w); box(0.6, 0.84, w * 0.76);
  c.fillStyle = '#f00'; c.beginPath(); const y = (t) => foot - high * t, u = w * 0.52; c.moveTo(x - inward * u, y(0.8)); c.lineTo(x - inward * u, y(0.955)); c.lineTo(x + inward * u, y(1)); c.lineTo(x + inward * u, y(0.8)); c.fill();
  c.fillRect(Math.round(x + inward * u * 0.4), y(1.1), 1, high * 0.12);
  for (const t of [0.2, 0.36, 0.52]) box(t, t + 0.016, w * 1.1);
  box(0.655, 0.667, w * 1.1, '#ff0'); box(0.836, 0.846, w * 0.86, '#ff0');
}

// w, h: the screen in CSS pixels; cell: screen pixels to one of the picture's; high: how far down the world hangs (0..1)
export function paintNight(cv, { w, h, dpr = 1, cell = 2, mono = false, high = 0.34 }) {
  const W = Math.ceil((w * dpr) / cell), H = Math.ceil((h * dpr) / cell), wide = W > H * 1.08, hue = HUES[mono ? 'mono' : 'colour'];
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d', { willReadFrequently: true }), rand = rng(77);
  const R = wide ? H * 0.43 : W * 0.6, mx = W / 2, my = H * high + R * 0.12, s = wide ? H : H * 0.74, foot = H * 1.02, line = Math.min(H * 0.86, my + R * 0.74);
  for (const k of [-1, 1]) {
    const at = (u) => mx + k * u * (wide ? s : W * 0.86);
    tower(c, at(1.3), foot, s * 0.5, s * 0.052, -k); tower(c, at(1.1), foot, s * 0.7, s * 0.06, -k); tower(c, at(0.82), foot, s * (wide ? 0.93 : 1.0), s * 0.074, -k); tower(c, at(0.56), foot, s * 0.6, s * 0.05, -k);
  }
  const img = c.getImageData(0, 0, W, H), px = img.data, on = new Uint8Array(W * H);
  for (let i = 0; i < on.length; i++) on[i] = px[i * 4 + 3] > 118 ? (px[i * 4 + 1] > 118 ? 2 : 1) : 0;
  const mixed = (list) => list.map(rgb), sky = mixed(hue.sky), world = mixed(hue.world), sand = mixed(hue.sand), black = rgb(hue.tower), edge = rgb(hue.edge), gold = rgb(hue.gold), star = rgb(hue.star);
  const tilt = 0.32, ct = Math.cos(tilt), st = Math.sin(tilt), bands = [2, 3, 1, 4, 2, 0, 3, 4, 1, 2, 0, 1];
  const dune = (x, q) => line + H * (0.02 + q * 0.085) + Math.sin(x / (W * (0.13 + q * 0.05)) + q * 2.1) * H * 0.014 + Math.sin(x / (W * 0.31) + q * 4) * H * 0.02;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, o = i * 4, b = bayer(x, y) - 0.5, dx = (x - mx) / R, dy = (y - my) / R, d = Math.hypot(dx, dy);
    let col;
    if (on[i]) {
      const lit = on[i] === 1 && x > 1 && on[i - 1] && x % 5 === 0 && bayer(x, y) > 0.35;                // pipes, faintly
      col = on[i] === 2 ? gold : lit ? edge : black;
    } else if (y > dune(x, 0)) {
      const q = y > dune(x, 2) ? 0 : y > dune(x, 1) ? 1 : 2; col = sand[q];
    } else {
      const v = (0.1 + 0.9 * Math.max(0, Math.min(1, y / line))) * (sky.length - 1);
      col = sky[Math.max(0, Math.min(sky.length - 1, Math.floor(v + 0.5 + b * 0.9)))];
      if (y < line * 0.45 && rand() < 0.0016) col = star;
      const rx = (dx * ct + dy * st) / 1.62, ry = (-dx * st + dy * ct) / 0.2, ring = Math.hypot(rx, ry), front = -dx * st + dy * ct > 0;       // the ring round the world, in front of it below and behind it above
      if (d < 1) {
        const u = -dx * st + dy * ct + 0.05 * Math.sin((dx * ct + dy * st) * 3.4 + 1), n = Math.max(0, Math.min(bands.length - 1, Math.floor((u + 1) * 0.5 * bands.length)));
        const shade = Math.max(0, dx * 0.78 + dy * 0.55 + d * d * 0.42 - 0.18), gx = (x % 6) - 2.5, gy = ((y + (Math.floor(x / 6) % 2) * 3) % 6) - 2.5;                     // it goes into shadow in dots, as in print
        col = Math.hypot(gx, gy) < shade * 5.6 ? sky[2] : world[bands[n]];
      }
      if ((d >= 1 || front) && ((ring > 0.93 && ring < 1.0) || (ring > 1.03 && ring < 1.06))) col = star.map((v, j) => (ring < 1.01 ? v * 0.9 : v * 0.72));
    }
    // everything sinks into the dark toward the foot of the picture
    const k = 1 - Math.max(0, Math.min(1, (y / H - 0.46) / 0.42)) * 0.84, q = Math.max(0.14, Math.min(1, Math.round(k * 9 + b * 0.8) / 9));
    px[o] = col[0] * q; px[o + 1] = col[1] * q; px[o + 2] = col[2] * q; px[o + 3] = 255;
  }
  // rows of narrow windows in the towers
  const lamp = rgb(hue.lamp);
  for (let n = 0, tries = 0; n < 12 && tries < 1200; tries++) {
    const x = Math.floor(rand() * W), y = Math.floor(H * (0.2 + rand() * 0.55));
    if (![[0, 0], [-3, 0], [3, 0], [0, 12], [0, -3]].every(([a, b]) => on[(y + b) * W + x + a] === 1)) continue;
    n++;
    for (let j = 0; j < 2 + Math.floor(rand() * 3); j++) for (let m = 0; m < 2; m++) { const o = ((y + j * 3 + m) * W + x) * 4; px[o] = lamp[0]; px[o + 1] = lamp[1]; px[o + 2] = lamp[2]; }
  }
  c.putImageData(img, 0, 0);
}
