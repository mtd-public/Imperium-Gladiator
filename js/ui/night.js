// The night behind the gate, painted before anything of the game has loaded: a tarnished moon, and black crooked
// spires leaning in before it. The same picture as the title (world/titleview.js), on the same pixel grid.

const TAU = Math.PI * 2;
const HUES = {
  colour: { sky: ['#07060f', '#0b0d1b', '#111729', '#182239', '#212e4b', '#2c3557'], moon: ['#241c30', '#443440', '#64504e', '#836a57', '#9f8562'], spire: '#05040b', edge: '#2c2748', lamp: '#c99a4c', star: '#e8e2d2' },
  mono:   { sky: ['#040405', '#0a0a0c', '#111114', '#19191d', '#232328', '#2e2e34'], moon: ['#19191c', '#303034', '#4a4a4f', '#646469', '#808086'], spire: '#030304', edge: '#35353c', lamp: '#b9b9bf', star: '#ffffff' },
};
const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const bayer = (x, y) => { const a = x & 1, b = y & 1, c = (x >> 1) & 1, d = (y >> 1) & 1; return (4 * (2 * a + 3 * b - 4 * a * b) + (2 * c + 3 * d - 4 * c * d) + 0.5) / 16; };
const rng = (s) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };

// One spire: a trunk that leans and sways, and runs out into a curl. side: which way it leans (1: to the right)
function spire(c, x0, y0, high, thick, lean, side, curl) {
  let x = x0, y = y0, a = 0;
  const blot = (r) => { c.beginPath(); c.arc(x, y, Math.max(0.55, r), 0, TAU); c.fill(); };
  const n = 90;
  for (let i = 0; i <= n; i++) {
    const t = i / n, nx = x0 + side * lean * high * t * t + Math.sin(t * 6 + x0) * high * 0.012, ny = y0 - high * t;
    a = Math.atan2(ny - y, nx - x); x = nx; y = ny;
    blot(thick * (0.16 + 0.84 * (1 - t) ** 0.9) * (1 + (i % 15 < 2 ? 0.16 : 0)));      // ringed like a spine
  }
  const m = 110, step = (curl * 6.2) / m;
  for (let i = 0; i < m; i++) { const t = i / m; a += side * (0.018 + 0.074 * t * t + 0.018 * t); x += Math.cos(a) * step; y += Math.sin(a) * step; blot(thick * 0.16 * (1 - t * 0.72)); }
}

// w, h: the screen in CSS pixels; cell: screen pixels to one of the picture's; high: how far down the moon hangs (0..1)
export function paintNight(cv, { w, h, dpr = 1, cell = 2, mono = false, high = 0.34 }) {
  const W = Math.ceil((w * dpr) / cell), H = Math.ceil((h * dpr) / cell), wide = W > H * 1.08, hue = HUES[mono ? 'mono' : 'colour'];
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d', { willReadFrequently: true }), rand = rng(77);
  // the spires first, as a mask
  const R = wide ? H * 0.4 : W * 0.56, mx = W / 2, my = H * high, s = wide ? H : H * 0.74, foot = H * 1.02;
  c.fillStyle = '#fff';
  for (const k of [-1, 1]) {
    const at = (u) => mx + k * u * (wide ? s : W * 0.86), side = -k;
    spire(c, at(0.92), foot, s * 0.84, s * 0.05, 0.1, side, s * 0.05);
    spire(c, at(0.66), foot, s * (wide ? 0.98 : 1.1), s * 0.058, 0.07, side, s * 0.06);
    spire(c, at(0.5), foot, s * 0.78, s * 0.046, 0.05, k, s * 0.05);
    spire(c, at(1.16), foot, s * 0.7, s * 0.05, 0.12, side, s * 0.045);
  }
  const img = c.getImageData(0, 0, W, H), px = img.data, on = new Uint8Array(W * H);
  for (let i = 0; i < on.length; i++) on[i] = px[i * 4 + 3] > 118 ? 1 : 0;
  const sky = hue.sky.map(rgb), moon = hue.moon.map(rgb), black = rgb(hue.spire), edge = rgb(hue.edge), star = rgb(hue.star);
  const pits = Array.from({ length: 13 }, () => { const a = rand() * TAU, d = Math.sqrt(rand()) * 0.86; return [mx + Math.cos(a) * d * R, my + Math.sin(a) * d * R, R * (0.04 + rand() * 0.11)]; });
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, o = i * 4, b = bayer(x, y) - 0.5, dx = (x - mx) / R, dy = (y - my) / R, d = Math.hypot(dx, dy);
    let col;
    if (on[i]) {
      const u = mx > x ? 1 : -1, lit = !on[i + u] && x + u >= 0 && x + u < W && y > 0 && d < 1.9;                      // the thin edge that faces the moon
      col = lit && bayer(x, y) > 0.1 + d * 0.34 ? edge : black;
    } else if (d < 1) {
      let v = 0.98 - 0.5 * d * d - 0.34 * (dx * 0.6 + dy * 0.7 + 0.3);                                                    // lit from the upper left
      for (const [px0, py0, r] of pits) { const ex = (x - px0) / r, ey = (y - py0) / r, q = Math.hypot(ex, ey); if (q < 1) v -= 0.1 - 0.13 * Math.max(0, (ex + ey) * 0.7) * q; else if (q < 1.12) v += 0.05 * Math.sign(-ex - ey); }      // a bowl: dark on the side toward the light
      v = Math.max(0, Math.min(1, v)) * (moon.length - 1);
      col = moon[Math.max(0, Math.min(moon.length - 1, Math.floor(v + 0.5 + b * 0.8)))];
    } else {
      const v = (0.2 + 0.5 * (y / H) + 0.42 * Math.max(0, 1.7 - d)) * (sky.length - 1) * (1 - 0.75 * Math.max(0, (y / H - 0.62) / 0.38));
      col = sky[Math.max(0, Math.min(sky.length - 1, Math.floor(v + 0.5 + b * 0.9)))];
      if (rand() < 0.0011 * (1 - y / H)) col = star;
    }
    // everything sinks into the dark toward the foot of the picture
    const k = 1 - Math.max(0, Math.min(1, (y / H - 0.5) / 0.4)) * 0.86, q = Math.max(0.1, Math.min(1, Math.round(k * 9 + b * 0.8) / 9));
    px[o] = col[0] * q; px[o + 1] = col[1] * q; px[o + 2] = col[2] * q; px[o + 3] = 255;
  }
  // a few lit windows, never two alike
  const lamp = rgb(hue.lamp);
  for (let n = 0, tries = 0; n < 9 && tries < 900; tries++) {
    const x = Math.floor(rand() * W), y = Math.floor(H * (0.2 + rand() * 0.5));
    if (![[0, 0], [-3, 0], [3, 0], [0, 4], [0, -3]].every(([a, b]) => on[(y + b) * W + x + a])) continue;
    n++;
    for (let j = 0; j < 1 + Math.floor(rand() * 3); j++) { const o = ((y + j) * W + x) * 4; px[o] = lamp[0]; px[o + 1] = lamp[1]; px[o + 2] = lamp[2]; }
  }
  c.putImageData(img, 0, 0);
}
