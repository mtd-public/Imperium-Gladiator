// The title lettering. The letters are set from Federo (vendor/fonts.LICENSE); the first and the last upright run up into
// two of the arena's towers, and the Eye looks out of the O. It is painted here on the game's own pixel grid: gold, lit
// from wherever the Eye is, going dark toward the foot.

const W = 1000, H = 606;                                           // the outlines' own units
export const MARK_TALL = (H + 14) / W;                             // how high it stands for its width
const TOP = 212, MID = 398, BASE = 604;                            // where the letters of the first line begin, where they stand, and where the second line stands
const SPIRE = 'M0 398L0 160L24 160L24 398ZM0 150L0 50L24 0L24 150ZM1000 212L1000 160L976 160L976 212ZM1000 150L1000 50L976 0L976 150Z';
const LINES = ['M133 287 180 220V212H203V398H180V239L127 315L74 239V398H64V224L55 212H81ZM266 349V398H243V212H281Q297 212 308 215Q320 219 328 224Q335 230 340 237Q345 244 347 252Q350 259 350 267Q351 275 351 281Q351 288 350 295Q349 303 347 311Q344 318 339 325Q335 332 327 337Q319 343 308 346Q297 349 281 349ZM266 224V337H278Q289 337 299 334Q308 331 314 324Q321 317 324 306Q327 295 327 280Q327 269 326 260Q324 251 321 245Q317 239 313 235Q308 231 303 228Q298 226 291 225Q285 224 279 224ZM471 212V224H401V281H469V293H401V386H471V398H379V212ZM552 212Q565 212 574 215Q583 218 590 222Q597 227 601 233Q605 239 607 245Q609 252 610 258Q610 264 610 270Q610 277 609 285Q607 294 602 302Q598 310 590 316Q582 322 569 325L613 398H586L543 327H527V398H504V212ZM527 224V315H539Q550 315 559 312Q568 310 574 304Q580 299 584 290Q587 282 587 269Q587 255 583 246Q579 238 572 233Q565 228 557 226Q548 224 539 224ZM665 398H643V212H665ZM798 212H820V398H798V383L773 394Q768 396 763 397Q757 399 752 400Q748 401 743 401Q739 402 736 402Q728 402 723 400Q718 398 715 395Q711 392 709 388Q708 384 707 381Q706 377 705 374Q705 371 705 370V212H727V359Q727 361 728 366Q728 370 730 374Q732 378 736 382Q740 385 748 385Q754 385 759 384Q765 383 771 382Q777 380 783 378Q790 376 798 372ZM931 287 978 220V212H1000V398H978V239L924 315L871 239V398H861V224L853 212H879Z',
  'M21 523Q21 539 25 552Q29 565 37 574Q45 584 57 589Q68 594 82 594H101V502H120V604H75Q64 604 55 602Q45 600 37 595Q29 591 22 584Q15 577 10 568Q5 559 3 548Q0 537 0 523Q0 512 2 501Q5 491 9 482Q14 473 20 466Q26 459 34 453Q42 448 51 445Q60 443 69 443Q84 443 97 449Q110 455 120 465L115 473Q111 469 106 465Q102 462 96 459Q91 457 85 455Q79 454 73 454Q61 454 51 459Q41 464 35 473Q28 483 24 495Q21 508 21 523ZM168 594H221V604H149V446H168ZM341 604H321L314 583H243L236 604H226L273 466L266 446H287ZM247 573H310L278 481ZM450 525Q450 511 448 500Q445 489 440 482Q436 474 429 469Q423 464 416 461Q410 459 402 457Q395 456 388 456H377V594H388Q395 594 402 593Q410 591 416 589Q423 586 429 581Q436 576 440 568Q445 561 448 550Q450 540 450 525ZM470 525Q470 541 466 556Q461 570 451 581Q442 592 428 598Q414 604 395 604H358V446H395Q414 446 428 452Q442 458 451 469Q461 480 466 494Q470 508 470 525ZM515 604H496V446H515ZM647 604H627L620 583H549L542 604H532L579 466L572 446H593ZM553 573H616L584 481ZM734 446V456H703V604H684V456H652V446ZM815 607Q805 607 796 604Q787 601 780 596Q772 590 766 583Q760 575 755 566Q750 557 748 546Q746 536 746 524Q746 513 748 503Q750 492 755 483Q760 474 766 466Q772 459 780 453Q787 448 796 445Q805 442 815 442Q824 442 833 445Q842 448 849 453Q857 459 863 466Q870 474 874 483Q878 492 881 503Q883 513 883 524Q883 536 881 546Q878 557 874 566Q870 575 863 583Q857 590 849 596Q842 601 833 604Q824 607 815 607ZM815 597Q826 597 836 591Q845 586 851 576Q857 566 860 553Q863 540 863 524Q863 509 860 496Q857 483 851 473Q845 464 836 458Q827 452 815 452Q803 452 794 458Q784 464 778 473Q772 483 769 496Q766 509 766 524Q766 540 769 553Q772 566 778 576Q785 586 794 591Q803 597 815 597ZM948 446Q959 446 967 448Q975 451 980 455Q986 459 989 464Q993 469 995 474Q997 480 997 485Q998 490 998 495Q998 501 996 508Q995 515 991 522Q987 529 980 534Q973 540 963 542L1000 604H977L940 544H926V604H907V446ZM926 456V533H937Q946 533 954 531Q961 529 967 524Q972 520 975 512Q978 505 978 495Q978 483 974 475Q971 468 965 464Q959 459 952 458Q945 456 937 456Z'];
const LENS = { x: 500, y: 100, w: 326, h: 112 };                 // the Eye between the towers, where the picture behind has none
const PUPIL = { x: 814.5, y: 525, w: 43, h: 21 };                 // and the small one in the O

const RAMP = { colour: ['#0b1a22', '#27393d', '#6b5a48', '#b18a55', '#e6c58c', '#fff3d2'], mono: ['#17171a', '#3b3b40', '#6e6e74', '#a4a4a9', '#d6d6d9', '#ffffff'] };
const GAZE = { colour: ['#05070b', '#1b4c9a', '#d9f3ff', '#3f8fdc', '#7a5a30', '#d0a052'], mono: ['#050506', '#4a4a50', '#ffffff', '#8c8c92', '#5a5a60', '#c4c4c8'] };      // ink, the ball in shade, its light, the ball, gold in shade, gold
const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const bayer = (x, y) => { const a = x & 1, b = y & 1, c = (x >> 1) & 1, d = (y >> 1) & 1; return (4 * (2 * a + 3 * b - 4 * a * b) + (2 * c + 3 * d - 4 * c * d) + 0.5) / 16; };
let paths = null;

// width: how wide it may be, in CSS pixels. cell: screen pixels to one of the picture's (1: no pixels, drawn smooth).
// light: where the light is, in widths of the lettering from its top left corner. eye: { x, y, open } or null
// Gives back look(eye): the Eye alone, painted again.
// metal: cast in it, thick and with a slant to every edge, for the 64-bit picture.
export function paintWordmark(cv, { width, cell = 2, dpr = 1, mono = false, metal = false, light = [1.3, 0.05], eye = null }) {
  paths = paths || [SPIRE, ...LINES].map((d) => new Path2D(d));
  const smooth = cell <= 1, pad = metal ? Math.ceil(width * dpr * 0.017) : smooth ? Math.ceil(3 * dpr) : eye ? 3 : 2, w = Math.max(40, Math.floor((width * dpr) / cell)), k = (w - pad * 2) / W, h = Math.ceil(H * k) + pad * 2 + (smooth ? 2 : 1);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  cv.style.width = (w * cell) / dpr + 'px'; cv.style.height = (h * cell) / dpr + 'px'; cv.style.imageRendering = smooth ? 'auto' : 'pixelated';
  const c = cv.getContext('2d', { willReadFrequently: true });
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h);
  if (metal) cast(c, w, h, k, pad, mono);
  else {
  c.setTransform(k, 0, 0, k, pad, pad); c.fillStyle = '#fff';
  for (const p of paths) c.fill(p);
  c.setTransform(1, 0, 0, 1, 0, 0);
  const img = c.getImageData(0, 0, w, h), px = img.data, on = new Float32Array(w * h);
  for (let i = 0; i < on.length; i++) { const a = px[i * 4 + 3] / 255; on[i] = smooth ? a : a >= 0.46 ? 1 : 0; }
  const ramp = RAMP[mono ? 'mono' : 'colour'].map(rgb), n = ramp.length - 1, e = smooth ? Math.max(1, Math.round(1.4 * dpr)) : 1, r = smooth ? pad : eye ? 2 : 1;
  const far = Math.max(...[[0, 0], [1, 0], [0, H / W], [1, H / W]].map(([x, y]) => Math.hypot(light[0] - x, light[1] - y))), near = Math.hypot(Math.max(0, light[0] - 1, -light[0]), Math.max(0, light[1] - H / W, -light[1]));
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : on[y * w + x]), gaze = GAZE[mono ? 'mono' : 'colour'].map(rgb);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, a = on[i], o = i * 4, ex0 = ((x + 0.5 - pad) / k - PUPIL.x) / PUPIL.w, ey0 = ((y + 0.5 - pad) / k - PUPIL.y) / PUPIL.h;
    if (Math.abs(ex0) < 1 && Math.abs(ey0) < 1 - ex0 * ex0) {     // the Eye in the O
      const q = gaze[Math.hypot(ex0 * PUPIL.w, ey0 * PUPIL.h) < PUPIL.h * 0.62 ? 2 : 3]; px[o] = q[0]; px[o + 1] = q[1]; px[o + 2] = q[2]; px[o + 3] = 255;
    } else if (a > 0) {
      const u = (x - pad) / k / W, v = (y - pad) / k, dx = light[0] - u, dy = light[1] - v / W, d = Math.hypot(dx, dy) || 1, ex = Math.round((dx / d) * 1.3) * e, ey = Math.round((dy / d) * 1.3) * e;
      const foot = v < MID ? Math.max(0, (v - TOP * 0.5) / (MID - TOP * 0.5)) : (v - MID) / (BASE - MID);      // down each line the gold goes darker
      let t = 0.97 - 0.34 * ((d - near) / (far - near)) - 0.27 * foot * foot;
      if (at(x + ex, y + ey) < 0.5) t += 0.3; else if (at(x - ex, y - ey) < 0.5) t -= 0.26;                 // an edge toward the light, and one away from it
      t = Math.min(1, Math.max(0.12, t)) * n;
      let q = t;
      if (!smooth) q = Math.floor(t + 0.5 + (bayer(x, y) - 0.5) * 0.55);
      q = Math.min(n, Math.max(0, q));
      const lo = ramp[Math.floor(q)], hi = ramp[Math.min(n, Math.floor(q) + 1)], f = q - Math.floor(q);
      for (let j = 0; j < 3; j++) px[o + j] = (lo[j] + (hi[j] - lo[j]) * f) * a + 7 * (1 - a);
      px[o + 3] = 255 * Math.max(a, 0.86);
      if (a < 1) px[o + 3] = 255 * Math.max(a, 0.86);
    } else {                                                    // a dark line round it all, and the letters' own shadow under them
      let m = 0;
      for (let q = -r; q <= r && m < 1; q++) for (let s = -r; s <= r; s++) if (q * q + s * s <= r * r + 1) m = Math.max(m, at(x + s, y + q));
      if (m < 1 && !smooth) m = Math.max(m, at(x, y - 2));
      px[o] = 7; px[o + 1] = 4; px[o + 2] = 13; px[o + 3] = m * 235;
    }
  }
  c.putImageData(img, 0, 0);
  }
  if (!eye) return null;
  const top = Math.min(h, Math.ceil(pad + (LENS.y + LENS.h * 0.5 + 48) * k)), behind = c.getImageData(0, 0, w, top);       // what the Eye is painted over
  const look = (e) => { c.putImageData(behind, 0, 0); paintEye(c, e, k, pad, smooth, GAZE[mono ? 'mono' : 'colour'], top); };
  look(eye);
  return look;
}

// the Eye as it is over the arena: blue in blue, a round iris that looks to one side, in a socket of gold with two arcs of
// the cowl over it
function paintEye(c, { x = 0, y = 0, open = 1 }, k, pad, smooth, hues, h) {
  const [ink, deep, light, ball, bronze, gold] = hues, lx = pad + LENS.x * k, ly = pad + LENS.y * k, a = (LENS.w / 2) * k, b0 = (LENS.h / 2) * k, b = Math.max(0.6, b0 * open);
  const lens = (g, tall = b) => { const p = new Path2D(), n = 40, w = a + g * k * 1.5, t = tall + g * k; for (let i = 0; i <= n; i++) { const u = (i / n) * 2 - 1; p.lineTo(lx + u * w, ly - (1 - u * u) * t); } for (let i = n; i >= 0; i--) { const u = (i / n) * 2 - 1; p.lineTo(lx + u * w, ly + (1 - u * u) * t); } p.closePath(); return p; };
  const oval = (cx, cy, r) => { const p = new Path2D(); p.arc(cx, cy, r, 0, Math.PI * 2); return p; };
  const draw = (c) => {
    const put = (p, col, clip) => { c.save(); if (clip) c.clip(clip); c.fillStyle = col; c.fill(p); c.restore(); };
    put(lens(46, b0), ink); put(lens(38, b0), bronze); put(lens(31, b0), ink); put(lens(17, b0), gold); put(lens(8, b0), ink);
    const L = lens(0), r = b0 * 0.8, cx = lx + x * a * 0.42, cy = ly + y * b * 0.16;
    put(L, ball); { const q = new Path2D(); q.ellipse(lx, ly - b * 1.25, a * 1.05, b * 0.7, 0, 0, Math.PI * 2); put(q, deep, L); }
    for (const [f, col] of [[1, ink], [0.88, light], [0.68, deep], [0.58, light], [0.34, ink], [0.12, light]]) put(oval(cx, cy, Math.max(0.6, r * f)), col, L);
  };
  if (smooth) return draw(c);
  const t = document.createElement('canvas'), w = c.canvas.width; t.width = w; t.height = h;         // drawn apart, then every pixel made solid or left out
  const g = t.getContext('2d', { willReadFrequently: true }); draw(g);
  const I = g.getImageData(0, 0, w, h), D = I.data, P = hues.map(rgb);
  for (let i = 0; i < D.length; i += 4) {
    if (D[i + 3] < 120) { D[i + 3] = 0; continue; }
    let best = 0, bd = 1e9; for (let j = 0; j < P.length; j++) { const q = P[j], dd = (q[0] - D[i]) ** 2 + (q[1] - D[i + 1]) ** 2 + (q[2] - D[i + 2]) ** 2; if (dd < bd) { bd = dd; best = j; } }
    D[i] = P[best][0]; D[i + 1] = P[best][1]; D[i + 2] = P[best][2]; D[i + 3] = 255;
  }
  g.putImageData(I, 0, 0); c.drawImage(t, 0, 0);
}

const METAL = { colour: { face: ['#fffbe0', '#ffe48e', '#f0b040', '#9c5510', '#6b3208', '#dd9630', '#ffe9a2'], flat: ['#8a4a0e', '#f2b747', '#fff6cf'], block: ['#1c0a02', '#7d420e'], shine: '#fffdf0', shade: '#3a1602', line: '#080306' }, mono: { face: ['#ffffff', '#ececef', '#bcbcc2', '#5e5e64', '#3a3a3f', '#a2a2a8', '#f2f2f4'], flat: ['#56565c', '#c4c4ca', '#ffffff'], block: ['#0c0c0e', '#4a4a50'], shine: '#ffffff', shade: '#1a1a1e', line: '#040405' } };
function cast(c, w, h, k, pad, mono) {
  const T = METAL[mono ? 'mono' : 'colour'], FAT = 12, DEEP = 13, span = [[0, MID], [TOP, MID], [BASE - (MID - TOP), BASE]];
  const sheet = () => { const t = document.createElement('canvas'); t.width = w; t.height = h; const g = t.getContext('2d'); g.setTransform(k, 0, 0, k, pad, pad); g.lineJoin = 'round'; return g; };
  const all = (g, col, wide, dx = 0, dy = 0) => { g.save(); g.translate(dx, dy); g.lineJoin = 'round'; g.lineWidth = wide; paths.forEach((p, i) => { g.fillStyle = g.strokeStyle = typeof col === 'function' ? col(g, i) : col; g.fill(p); if (wide) g.stroke(p); }); g.restore(); };
  const run = (list) => (g, i) => { const q = g.createLinearGradient(0, span[i][0], 0, span[i][1]); list.forEach((s, n) => q.addColorStop(n / (list.length - 1), s)); return q; };
  const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * t)).join()})`; };
  c.save(); c.setTransform(k, 0, 0, k, pad, pad);
  for (let d = DEEP; d >= 0; d -= 1.5) all(c, T.line, FAT + 9, d * 0.42, d);                       // a dark line round the whole block
  for (let d = DEEP; d > 0; d -= 1) all(c, mix(T.block[1], T.block[0], d / DEEP), FAT, d * 0.42, d);      // the block behind the face
  c.restore();
  const f = sheet(); all(f, run(T.face), FAT);
  // where the light runs along an edge, and where an edge turns from it
  const rim = (dx, dy, col, a) => { const g = sheet(); all(g, col, FAT); g.globalCompositeOperation = 'destination-out'; all(g, '#000', FAT, dx, dy); f.save(); f.setTransform(1, 0, 0, 1, 0, 0); f.globalCompositeOperation = 'source-atop'; f.globalAlpha = a; f.drawImage(g.canvas, 0, 0); f.restore(); };
  rim(-3.4, -4, T.shade, 0.72); rim(3, 3.6, T.shine, 0.9);
  // the flat of the letter within the slant, lit the other way about
  const m = sheet(); all(m, run(T.flat), 0); f.save(); f.setTransform(1, 0, 0, 1, 0, 0); f.globalCompositeOperation = 'source-atop'; f.globalAlpha = 0.66; f.drawImage(m.canvas, 0, 0); f.restore();
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(f.canvas, 0, 0); c.restore();
  // the Eye in the O
  const G = GAZE[mono ? 'mono' : 'colour'], lens = (o) => { const p = new Path2D(); for (let s = -1; s <= 1; s += 2) for (let i = 0; i <= 20; i++) { const u = (i / 10 - 1) * -s; p.lineTo(PUPIL.x + u * (PUPIL.w + o * 1.6), PUPIL.y + s * (1 - u * u) * (PUPIL.h + o)); } p.closePath(); return p; }, disc = (r) => { const p = new Path2D(); p.arc(PUPIL.x, PUPIL.y, r, 0, 7); return p; };
  c.save(); c.setTransform(k, 0, 0, k, pad, pad);
  c.fillStyle = T.line; c.fill(lens(7)); c.fillStyle = G[3]; c.fill(lens(0)); c.fillStyle = G[1]; c.fill(disc(17)); c.fillStyle = G[2]; c.fill(disc(10.5)); c.fillStyle = G[0]; c.fill(disc(5.5));
  // two glints
  c.globalCompositeOperation = 'lighter';
  for (const [x, y, r] of [[24, 22, 60], [957, 214, 44]]) { const q = c.createRadialGradient(x, y, 0, x, y, r * 0.5); q.addColorStop(0, 'rgba(255,255,255,0.9)'); q.addColorStop(0.3, mono ? 'rgba(255,255,255,0.35)' : 'rgba(255,226,150,0.35)'); q.addColorStop(1, 'rgba(255,200,90,0)'); c.fillStyle = q; c.fillRect(x - r, y - r, r * 2, r * 2); c.fillStyle = 'rgba(255,255,255,0.95)'; for (const t of [0, Math.PI / 2]) { c.save(); c.translate(x, y); c.rotate(t); c.beginPath(); c.moveTo(-r, 0); c.lineTo(0, -r * 0.05); c.lineTo(r, 0); c.lineTo(0, r * 0.05); c.fill(); c.restore(); } }
  c.restore();
}
