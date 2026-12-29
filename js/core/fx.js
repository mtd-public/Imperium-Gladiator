// Visual effects: fire, blasts, smoke and dust, sparks and shards, blade arcs, shock rings, ground
// telegraphs, floating damage numbers, hit-stop and shake. How the drawn ones look is in sprites.js;
// here is what they are made to do.
//
// Everything is of the arena (stone, bone, dust, ink) unless a caller asks for an accent: particles take `col`
// (a hex, or a list to pick from) and optionally `col2` to cool towards over their life; fire and smoke take a palette by name
// (see PALS in sprites.js); rings, flares and the screen flash take `color`. Accent hues live in
// ACCENT / RAMP in config.js.

import { THREE, gfx, cam, lin, tint, hue, dyeAt, glowSprite, addShake, worldToScreen, worldToScreenDir, everywhere } from './gfx.js';
import { Blobs, Bits, Marks, Warnings, Lights, initSprites, updateSprites, clearSprites, spritesOnLayer, TONGUE, BILLOW, PUFF, STAR, TAIL, BEAM, CHIP, SPARK, DROP, PETAL, RING, SCORCH, DISC, LANE, FAN, SLIT, SPRAY, GUST, SHELL } from './sprites.js';
import { Fumes } from '../world/fumes.js';
import { Terrain } from '../world/terrain.js';
import { Strokes, initStrokes } from './strokes.js';
import { ACCENT, RAMP } from '../config.js';
import { G } from '../state.js';
import { rand, TAU, clamp, clamp01 } from './util.js';
import { rumble } from './input.js';

const teles = [], floaters = [], flares = [], splats = [], scorches = [], rings = [];
const pick = (c) => (Array.isArray(c) ? c[(Math.random() * c.length) | 0] : c);
const SHAPE = { chip: CHIP, spark: SPARK, drop: DROP, petal: PETAL };
// how far a sprite of size s whose middle hangs h above the floor must stand toward the camera to clear it (in sizes)
const clearOf = (s, h) => clamp(1.42 - (1.73 * h) / s, 0.15, 1.35);
const greys = new Map();
// what flies in no colour of its own: drops of dark blood, shards of the arena, chips of bone and steel
function greyOf(v) {
  const k = Math.round(Math.min(1, v) * 40);
  let c = greys.get(k);
  if (!c) { const g = lin(k / 40); greys.set(k, c = dyeAt(k <= 4 ? 'crimson' : k < 38 ? 'stone' : 'bone', k <= 4 ? 0.1 + k * 0.05 : k / 40) || { r: g, g, b: g }); }
  return c;
}
// the share of the smoke, flames and shards that the Detail setting pays for
const plenty = () => (gfx.quality === 'low' ? 0.5 : gfx.quality === 'medium' ? 0.8 : 1);
let floatLayer, flashEl;

// Where a text of this half width goes so that none of it is cut off by the side of the screen, as long as its own spot is on it.
const whole = (x, half) => { half += 6; return x + clamp(half - x, 0, half) - clamp(x + half - gfx.w, 0, half); };
// Floating words all rise at one pace. One that comes to the HUD, or to a word above it, stops there; so what was
// stacked stays stacked, and nothing runs into anything.
const rising = [], meets = (q, f, y) => Math.abs(q.sx - f.sx) < (q.w + f.w) / 2 + 9 && Math.abs(q.sy - y) < (q.h + f.h) / 2;
function floatWords(dt) {
  rising.length = 0;
  for (const f of floaters) {
    if (f.t <= 0) continue;
    f.t -= dt;
    if (f.t <= 0) f.el.style.display = 'none'; else rising.push(f);
  }
  if (!rising.length) return;
  const climb = (worldToScreen(0, 0, 0).y - worldToScreen(0, 1.6, 0).y) * dt;
  for (const f of rising) {
    const at = worldToScreen(f.x, f.y, f.z);
    f.big = 1 + 0.3 * clamp01(1 - (f.dur - f.t) / 0.16);        // it comes in large
    f.sx = whole(at.x, f.w * f.big / 2); f.at = at.y; f.sy = at.y - f.up - climb;
  }
  rising.sort((a, b) => a.sy - b.sy);
  for (let i = 0; i < rising.length; i++) {
    const f = rising[i];
    let y = Math.max(f.sy, roofFor(f));
    // each word above is passed once at most, so this ends whatever the numbers
    for (let k = 0, left = i; k < i && left > 0; k++) if (meets(rising[k], f, y)) { y = rising[k].sy + (rising[k].h + f.h) / 2 + 0.5; k = -1; left--; }
    f.sy = Math.min(y, f.sy + climb + 900 * dt); f.up = f.at - f.sy;        // it makes way fast, but does not jump
    f.el.style.transform = `translate(${f.sx.toFixed(1)}px, ${f.sy.toFixed(1)}px) translate(-50%, -50%) scale(${f.big.toFixed(2)})`;
    f.el.style.opacity = String(clamp01(f.t / (f.dur * 0.4)));
  }
}
// How far down the HUD reaches over that spot, along the top of the screen, and how large the letters are: they grow with the
// screen, and in the 64-bit picture they stand in a thick outline. Measured once a second at most, and whenever it changes.
const plaques = [];
let measured = -1e9, unit = 1;
function gauge() {
  const now = performance.now();
  if (Math.abs(now - measured) <= 1000) return;
  measured = now; plaques.length = 0; unit = (parseFloat(getComputedStyle(document.documentElement).fontSize) / 10 || 1) * (gfx.low ? 1.16 : 1);
  for (const id of ['hud-tl', 'hud-tc', 'hud-tr', 'hud-bl', 'boss']) { const b = document.getElementById(id).getBoundingClientRect(); if (b.width && b.bottom < gfx.h * 0.45) plaques.push(b); }
}
function roofOver(x, half) {
  gauge();
  let y = 0;
  for (const b of plaques) if (x + half > b.left && x - half < b.right) y = Math.max(y, b.bottom);
  return y;
}
const roofFor = (f) => roofOver(f.sx, f.w * 0.65) + f.h * 0.65 + 3;

export const FX = {
  ready: false,
  init() {
    initSprites(); initStrokes(); Fumes.init();
    gfx.onMood.push(() => greys.clear());
    floatLayer = document.getElementById('floaters');
    flashEl = document.getElementById('flash');
    FX.ready = true;
  },

  // ---- small things that fly ----
  // col: accent hex, or a list of them to pick from. col2: the hex it cools to by the end of its life.
  // shape: 'chip' (a shard), 'spark' (a streak of light), 'drop' or 'petal'. By default whatever is coloured
  // or white is a spark, what is black is a drop of ink, and the greys between are shards of stone or steel.
  spawn(x, y, z, vx, vy, vz, life, size, grey = 1, grav = 22, floorY = 0, col, col2, shape, trail = 0) {
    const a = col === undefined ? greyOf(grey) : tint(pick(col)), b = col2 === undefined ? a : tint(pick(col2));
    const kind = shape ? SHAPE[shape] : col !== undefined || grey >= 1 ? SPARK : grey <= 0.1 ? DROP : CHIP;
    Bits.add(kind, x, y, z, vx, vy, vz, life, size, grav, floorY, a, b, trail);
  },
  // What falls at (x, z) from the height y comes to lie on this; from the edge of something higher it falls past it
  ground(x, z, y) { const h = Terrain.heightAt(x, z); return h > y + 0.4 ? y - 0.2 : h; },
  // radial burst. o: {n, speed, up, size, life, grey, grav, dirX, dirZ, cone, floorY, col, col2, ramp, shape, trail}
  // ramp is a RAMP entry ({from, to}) and stands in for col + col2.
  burst(x, y, z, o = {}) {
    const n = o.n ?? 10, sp = o.speed ?? 5, up = o.up ?? 4, size = o.size ?? 0.12, life = o.life ?? 0.5;
    const grey = o.grey ?? 1, grav = o.grav ?? 22;
    const col = o.ramp ? o.ramp.from : o.col, col2 = o.ramp ? o.ramp.to : o.col2, shape = o.shape ?? (o.ramp ? o.ramp.shape : undefined);
    const base = o.dirX !== undefined ? Math.atan2(o.dirZ, o.dirX) : 0, cone = o.dirX !== undefined ? (o.cone ?? 0.9) : Math.PI;
    const floor = o.floorY ?? FX.ground(x, z, y);
    for (let i = 0; i < n; i++) {
      const a = base + rand(-cone, cone), s = sp * rand(0.35, 1);
      FX.spawn(x, y, z, Math.cos(a) * s, up * rand(0.3, 1), Math.sin(a) * s, life * rand(0.6, 1.2), size * rand(0.6, 1.4), Array.isArray(grey) ? rand(grey[0], grey[1]) : grey, grav, floor, col, col2, shape, o.trail);
    }
  },
  blood(x, y, z, dirX = 0, dirZ = 0, n = 9) {
    const d = Math.hypot(dirX, dirZ) > 0.01;
    FX.burst(x, y, z, { n, speed: 6, up: 4.5, size: 0.15, life: 0.55, grey: [0.0, 0.07], dirX: d ? dirX : undefined, dirZ, cone: 0.8 });
    FX.burst(x, y, z, { n: Math.ceil(n / 3), speed: 6, up: 3, size: 0.06, life: 0.3, grey: 1 });
  },
  // hot metal: sparks are incandescent, so they burn in colour (pass another RAMP for a shot's own hue)
  sparks(x, y, z, n = 8, dirX, dirZ, ramp = RAMP.spark) {
    FX.burst(x, y, z, { n, speed: 9, up: 5, size: 0.07, life: 0.32, grey: 1, grav: 26, dirX, dirZ, cone: 1.1, ramp });
  },
  debris(x, y, z, n = 10, grey = [0.15, 0.5]) {
    FX.burst(x, y, z, { n, speed: 6.5, up: 7, size: 0.24, life: 0.9, grey, grav: 24 });
  },

  // ---- dust: low clouds that roll away along the ground from (x, z) ----
  dust(x, z, n = 6, y = 0.1, speed = 2.6) {
    n = Math.min(16, Math.max(1, Math.round(n * 0.62 * plenty())));
    const a0 = rand(0, TAU);
    for (let i = 0; i < n; i++) {
      const a = a0 + ((i + rand(-0.3, 0.3)) / n) * TAU, sp = speed * rand(0.55, 1.25), s = rand(0.12, 0.2) * (1 + speed * 0.11);
      Blobs.add(PUFF, 'dust', x + Math.cos(a) * 0.15, y + s * 0.35, z + Math.sin(a) * 0.15, s, rand(0.3, 0.5) * (0.85 + speed * 0.05), { vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: rand(0.2, 0.9), drag: 4.2, grow: 1.7, pull: 1 });
    }
  },
  // ---- a burst of powder in a colour of its own, out of something that broke: it billows, hangs and settles ----
  powder(x, y, z, r, pal, ang, y0 = 0) {
    for (let i = 0, n = Math.round(9 * plenty()) + 2; i < n; i++) {
      const a = ang === undefined || i % 3 === 0 ? rand(0, TAU) : ang + rand(-0.8, 0.8), sp = r * rand(2.4, 6.5), s = r * rand(0.28, 0.6);
      Blobs.add(PUFF, pal, x + rand(-0.3, 0.3) * r, y0 + (y - y0) * rand(0.4, 1.1), z + rand(-0.3, 0.3) * r, s, rand(0.4, 0.85), { vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: rand(0.4, 2.8), drag: 4.6, rise: 0.3, grow: 1.9, spin: rand(-1, 1), pull: clearOf(s, y - y0) });
    }
  },
  // ---- one cloud of smoke. o: { pal ('smoke' | 'dust' | 'white'), vx, vy, vz, grow, delay, h (its height above the ground) }
  smoke(x, y, z, size, life, o = {}) {
    Blobs.add(PUFF, o.pal ?? 'smoke', x, y, z, size, life, { vx: o.vx, vy: o.vy ?? 1, vz: o.vz, drag: o.drag ?? 1.6, rise: o.rise ?? 0.5, grow: o.grow ?? 1.9, delay: o.delay, spin: rand(-0.6, 0.6), pull: clearOf(size, o.h ?? size) });
  },

  // ---- blade arcs: one stroke of a brush from end to end of the swing ----
  // o: { dir (1 or -1: which way it runs), dur, inner (where the stroke begins, a share of the reach), tilt, foe,
  //      pal (the light of an epic blade), rag, upright (brought down from overhead instead of across) }
  slash(x, y, z, ang, radius, arc, o = {}) {
    return Strokes.sweep(x, y, z, ang, radius * 1.04, Math.min(arc * 1.1, 6.2), o.dir ?? 1, { ...o, dur: Math.min(0.09, (o.dur ?? 0.16) * 0.4), pal: o.pal ?? (o.foe ? 'ire' : 'steel'), life: (o.dur ?? 0.16) * 1.25 });
  },
  // ---- the star of a blow that lands ----
  star(x, y, z, size = 0.8, pal = 'white', o = {}) { Blobs.add(STAR, pal, x, y, z, size, o.dur ?? 0.1, { rot: rand(0, TAU), wide: o.points ?? 9, grow: o.grow ?? 1.3 }); },

  // ---- the line of a cut across whatever it met, open for an instant. (dx, dy, dz): the way the edge went ----
  cut(x, y, z, dx, dy, dz, size = 1.6, pal = 'steel', o = {}) {
    const sx = (dx - dz) * Math.SQRT1_2, sy = dy * 0.8165 - (dx + dz) * Math.SQRT1_2 * 0.57735;
    Blobs.add(SLIT, pal, x, y, z, size * 0.6, o.dur ?? 0.16, { rot: Math.atan2(-sx, sy), wide: o.wide ?? 0.1, grow: o.grow ?? 1.9, delay: o.delay });
  },
  // ---- lines flung out from the middle of a blow ----
  spray(x, y, z, size = 1.4, pal = 'white', o = {}) { Blobs.add(SPRAY, pal, x, y, z, size, o.dur ?? 0.16, { rot: rand(0, TAU), wide: o.n ?? 13, grow: o.grow ?? 1.35, delay: o.delay }); },
  // ---- a ring of air torn open by something going through it along (dx, dy, dz) ----
  gust(x, y, z, dx, dy, dz, size = 0.8, pal = 'gust', o = {}) {
    const sx = (dx - dz) * Math.SQRT1_2, sy = dy * 0.8165 - (dx + dz) * Math.SQRT1_2 * 0.57735, l = Math.hypot(sx, sy);
    Blobs.add(GUST, pal, x, y, z, size, o.dur ?? 0.24, { rot: Math.atan2(-sx, sy), wide: o.flat ?? Math.max(0.3, Math.sqrt(Math.max(0, 1 - l * l))), grow: o.grow ?? 1.7, delay: o.delay, vx: o.vx, vy: o.vy, vz: o.vz, drag: o.drag });
  },
  // ---- the picture is knocked the way a blow went, and swings back ----
  kick(ang, k = 0.2) { const s = G.settings ? G.settings.shake : 1; cam.kickX += Math.cos(ang) * k * s; cam.kickZ += Math.sin(ang) * k * s; },

  // ---- expanding ground rings (impacts, shockwaves). o: { y, color, opacity, w (width in metres) } ----
  ring(x, z, r0, r1, dur = 0.35, o = {}) {
    const c = tint(o.color ?? hue(0xfff4dc));
    const m = Marks.add(RING, x, (o.y ?? 0) + 0.05, z, r0, { a: c.r, b: c.g, c: c.b, w: o.w ?? 0.16 + Math.max(r0, r1) * 0.06, op: o.opacity ?? 0.9 });
    if (m.dead) return;
    rings.push({ m, t: 0, dur, r0, r1 });
  },

  // ---- light thrown on the set. See Lights in sprites.js; returns a handle that can be moved ----
  light(x, y, z, o) { return Lights.add(x, y, z, o); },

  // ---- flares: a soft halo that swells and dies (muzzle flash, impact, the heart of a blast) ----
  // o: { size, grow (final size / size), dur, color, opacity, additive, order }
  // Pooled meshes are reused in any order, so the draw order is set per use: light (additive) over
  // colour (normal), and `order` to stack the layers of one effect.
  flare(x, y, z, o = {}) {
    const additive = o.additive ?? true;
    let f = flares.find((q) => q.t <= 0 && q.additive === additive);
    if (!f) {
      if (flares.length >= 40) return null;
      const mesh = glowSprite(1, 0, 0xffffff, additive);
      mesh.renderOrder = 6;
      if (FX.layer) mesh.layers.enable(FX.layer);
      mesh.material.depthTest = false;     // light blooms over everything; a quad this low would be cut by the floor
      gfx.scene.add(everywhere(mesh));
      f = { mesh, t: 0, additive };
      flares.push(f);
    }
    f.t = f.dur = o.dur ?? 0.14; f.s0 = o.size ?? 1.6; f.s1 = f.s0 * (o.grow ?? 1.6); f.op = (o.opacity ?? 0.9) * (gfx.low ? 0.5 : 1);
    f.mesh.material.color.set(o.color ?? hue(0xfff0d2));
    f.mesh.material.opacity = f.op;
    f.mesh.renderOrder = o.order ?? (additive ? 6.6 : 6.3);
    f.mesh.position.set(x, y, z);
    f.mesh.scale.setScalar(f.s0);
    f.mesh.visible = true;
    return f;
  },

  // ---- flame: one tongue of fire standing at (x, y, z), about `size` tall, for `life` seconds ----
  // o: { pal, vx, vy, vz, ang (a jet along this direction in the world instead of a flame that stands), wide, delay }
  flame(x, y, z, size = 0.7, life = 0.5, o = {}) {
    let rot = rand(-0.14, 0.14);
    if (o.ang !== undefined) { const d = worldToScreenDir(Math.cos(o.ang), Math.sin(o.ang)); rot = Math.atan2(-d.x, d.y); }
    Blobs.add(TONGUE, o.pal ?? 'fire', x, y, z, size, life, { rot, vx: o.vx, vy: o.vy, vz: o.vz, wide: o.wide ?? rand(0.62, 0.95), delay: o.delay, pull: o.pull });
  },
  // a clump of tongues scattered over a disc of radius r
  flames(x, y, z, r, n, size = 0.8, life = 0.5, o = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * r;
      FX.flame(x + Math.cos(a) * d, y, z + Math.sin(a) * d, size * rand(0.65, 1.25), life * rand(0.7, 1.3), o);
    }
  },
  // the tail of something in flight, for this frame only: (vx, vy, vz) is where it is going
  tail(x, y, z, vx, vy, vz, length, width, pal, seed = 1) {
    const sx = (vx - vz) * Math.SQRT1_2, sy = vy * 0.8165 - (vx + vz) * Math.SQRT1_2 * 0.57735;
    Blobs.now(TAIL, pal, x, y, z, length, { rot: Math.atan2(sx, -sy), wide: width / length, seed });
  },
  // a round glob, for this frame only
  glob(x, y, z, size, pal, seed = 1) { Blobs.now(PUFF, pal, x, y, z, size, { k: 0.05, seed, pull: 0.1 }); },

  // ---- scorch: a patch of ground that glows like an ember, cools to soot and fades ----
  // o: { dur, heat (seconds of ember glow), pal, ground (fn giving the ground height, for moving floors) }
  scorch(x, y, z, r, o = {}) {
    const m = Marks.add(SCORCH, x, y + 0.04, z, r, { pal: o.pal ?? 'fire', w: 1 });
    if (!m.dead) scorches.push({ m, t: 0, dur: o.dur ?? 5, heat: o.heat ?? 1.3, ground: o.ground || null });
    return m;
  },

  // ---- splat: spilt ink where something was put to death. It spreads, soaks in and fades ----
  // o: { dur, ang (the way it was flung), ground (fn giving the ground height, for moving floors) }
  splat(x, y, z, r, o = {}) {
    let s = splats.find((q) => q.t <= 0);
    if (!s) {
      if (splats.length >= 10) s = splats.reduce((a, b) => (a.t < b.t ? a : b));       // the oldest makes room
      else {
        const mesh = new THREE.Mesh(blot(splats.length % BLOTS), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthWrite: false }));
        mesh.renderOrder = 1.1;
        gfx.scene.add(everywhere(mesh));
        splats.push(s = { mesh, t: 0 });
      }
    }
    s.t = s.dur = o.dur ?? 9; s.r = r; s.ground = o.ground || null;
    s.mesh.position.set(x, y + 0.035, z);
    s.mesh.rotation.y = -(o.ang ?? rand(0, TAU));
    s.mesh.scale.set(0.01, 1, 0.01); s.mesh.material.opacity = 0.86; s.mesh.material.color.set(hue(0x2a0612, 0x000000));
    s.mesh.visible = true;
    return s;
  },

  // ---- a blast ----
  // A jagged flash; fire flung out that rolls over, reddens and turns to smoke; a shock ring with dust
  // rolling out behind it; burning shards that trail smoke; embers that hang; and the ground left scorched.
  // r: blast radius. o: { ramp (RAMP.fire), ring (colour), soot (true), floorY,
  //                       ringY (height of the shock ring, floorY by default; false = none),
  //                       scorch: true, or a function giving the ground height under the blast }
  fireball(x, y, z, r, o = {}) {
    const ramp = o.ramp || RAMP.fire, pal = ramp.pal, A = ACCENT[pal], fy = o.floorY ?? 0, q = plenty();
    const cy = Math.max(y, fy) + r * 0.2, open = fy > -20, h = cy - fy;
    // the flash
    Blobs.add(STAR, pal, x, cy + r * 0.1, z, r * 0.95, 0.13, { rot: rand(0, TAU), wide: 13, grow: 1.35 });
    FX.flare(x, cy, z, { size: r * 1.5, grow: 1.8, dur: 0.2, color: A.hot, opacity: 0.8, order: 6.7 });
    FX.flare(x, cy, z, { size: r * 2.2, grow: 1.5, dur: 0.6, color: A.mid, opacity: 0.4, additive: false, order: 6.1 });
    Lights.add(x, cy + r * 0.35, z, { color: gfx.low ? A.mid : A.core, r: r * 2.7, power: gfx.low ? 2.2 : 3.4, dur: 0.6 });
    if (gfx.low) Blobs.add(SHELL, pal, x, cy, z, r * 0.45, 0.42, { grow: 2.7, pull: r });
    // the fire: a ring of billows flung outward, and a heart that climbs
    let n = Math.round((6 + r * 1.6) * q);
    const a0 = rand(0, TAU);
    for (let i = 0; i < n; i++) {
      const a = a0 + ((i + rand(-0.3, 0.3)) / n) * TAU, sp = r * rand(2.2, 3.6), s = r * rand(0.17, 0.27), c = Math.cos(a), d = Math.sin(a);
      Blobs.add(BILLOW, pal, x + c * r * 0.1, cy + rand(-0.1, 0.2) * r, z + d * r * 0.1, s, rand(0.5, 0.85), { vx: c * sp, vz: d * sp, vy: r * rand(0.5, 1.8), drag: 5.2, rise: 2.2, grow: 1.75, delay: rand(0, 0.04), spin: rand(-1.5, 1.5), pull: clearOf(s * 1.5, h) });
    }
    n = Math.max(2, Math.round(4 * q));
    for (let i = 0; i < n; i++) {
      const s = r * rand(0.28, 0.38);
      Blobs.add(BILLOW, pal, x + rand(-0.12, 0.12) * r, cy + (i / n) * r * 0.35, z + rand(-0.12, 0.12) * r, s, rand(0.6, 0.95), { vy: r * (0.9 + i * 0.55), drag: 2.6, rise: 1.4, grow: 1.6, delay: i * 0.02, spin: rand(-1, 1), pull: clearOf(s * 1.4, h) });
    }
    // what is left of it: a leaning column of smoke
    if (o.soot !== false) for (let i = 0, k = Math.round(5 * q); i < k; i++) {
      const s = r * rand(0.2, 0.32), up = cy + r * (0.15 + i * 0.16);
      FX.smoke(x + rand(-0.25, 0.25) * r, up, z + rand(-0.25, 0.25) * r, s, rand(0.8, 1.35), { vy: rand(1.4, 2.6), vx: 0.5, vz: -0.5, grow: 2, delay: 0.18 + i * 0.06, h: up - fy });
    }
    // the ground: a ring, the dust it drives before it, and the burn
    if (o.ringY !== false) FX.ring(x, z, 0.4, r, 0.36, { y: o.ringY ?? fy, color: o.ring ?? A.core, w: 0.2 + r * 0.13 });
    if (open) {
      n = Math.round((7 + r * 1.5) * q);
      for (let i = 0; i < n; i++) {
        const a = a0 + ((i + rand(-0.3, 0.3)) / n) * TAU, sp = r * rand(2.6, 3.9), s = rand(0.26, 0.42) * (0.6 + r * 0.14);
        Blobs.add(PUFF, 'dust', x + Math.cos(a) * r * 0.3, fy + s * 0.4, z + Math.sin(a) * r * 0.3, s, rand(0.5, 0.9), { vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: 0.4, drag: 3.7, grow: 1.9, delay: 0.03, pull: 1 });
      }
    }
    if (o.scorch) FX.scorch(x, fy, z, r * 0.74, { pal, ground: typeof o.scorch === 'function' ? o.scorch : null });
    // what it throws
    FX.burst(x, cy, z, { n: Math.round(22 * q), speed: r * 4.8, up: 10, size: 0.13, life: 0.55, grav: 20, ramp: RAMP.spark, floorY: fy });
    FX.burst(x, cy, z, { n: Math.round(14 * q), speed: r * 1.3, up: 7, size: 0.09, life: 1.7, grav: 2.4, ramp: o.embers || RAMP.ember, floorY: fy });
    if (o.soot !== false) FX.burst(x, cy, z, { n: Math.round(7 * q), speed: r * 2.6, up: 9.5, size: 0.24, life: 1.05, grav: 23, grey: [0.08, 0.3], floorY: fy, trail: 2 });
  },

  // ---- a gout of fire thrown up out of lava at height y, by a bubble (k ~0.5) or by someone falling in (1) ----
  gout(x, y, z, k = 1) {
    for (let i = 0, n = Math.round(1 + 3 * k); i < n; i++) {
      const s = rand(0.26, 0.4) * (0.5 + 0.5 * k), a = Math.random() * TAU;
      Blobs.add(BILLOW, 'fire', x + Math.cos(a) * 0.2 * k, y + 0.1, z + Math.sin(a) * 0.2 * k, s, rand(0.35, 0.6), { vx: Math.cos(a) * 1.4, vz: Math.sin(a) * 1.4, vy: rand(2, 4) * k, drag: 2.5, grow: 1.6, pull: 1 });
    }
    FX.flames(x, y + 0.02, z, 0.45 * k, Math.round(2 + 3 * k), 0.8 + 0.6 * k, 0.5);
    FX.burst(x, y + 0.1, z, { n: Math.round(3 + 8 * k), speed: 3, up: 4 + 4 * k, size: 0.13, life: 0.7, grav: 15, ramp: RAMP.fire, shape: 'drop', floorY: y });
    FX.light(x, y + 0.8, z, { color: ACCENT.fire.core, r: 3 + 2 * k, power: 1.6, dur: 0.4 });
  },
  // ---- Wrath breaking out of the gladiator: a burst of gold (white in black and white) that throws back the dust ----
  outburst(x, y, z) {
    const full = gfx.colour.value;
    FX.star(x, y + 1.1, z, 3.6, full ? 'gold' : 'white', { dur: 0.17, points: 15, grow: 1.5 });
    FX.flare(x, y + 1.1, z, { size: 5, grow: 1.9, dur: 0.35, opacity: 0.7, color: hue(ACCENT.gold.core) });
    FX.light(x, y + 1.6, z, { color: hue(ACCENT.gold.core), r: 13, power: 3, dur: 0.6 });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU + rand(-0.15, 0.15), s = rand(0.35, 0.6);
      Blobs.add(PUFF, 'white', x + Math.cos(a), y + s * 0.5, z + Math.sin(a), s, rand(0.4, 0.7), { vx: Math.cos(a) * rand(9, 15), vz: Math.sin(a) * rand(9, 15), vy: 0.6, drag: 3.6, grow: 1.9, pull: 1 });
    }
    FX.burst(x, y + 1, z, { n: 40, speed: 14, up: 9, size: 0.12, life: 0.7, grey: 1, grav: 10, floorY: y, ramp: full ? RAMP.gold : undefined });
  },
  // ---- something full of acid bursting open; r: how large it was ----
  gore(x, y, z, r = 1) {
    FX.star(x, y, z, 1.1 * r, 'acid', { dur: 0.12, points: 10 });
    FX.flare(x, y, z, { size: 2.6 * r, grow: 1.7, dur: 0.25, color: ACCENT.acid.core, opacity: 0.6 });
    FX.light(x, y + 0.5, z, { color: ACCENT.acid.core, r: 6 * r, power: 1.8, dur: 0.35 });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + rand(0, 0.8); FX.smoke(x + Math.cos(a) * 0.3 * r, y, z + Math.sin(a) * 0.3 * r, rand(0.3, 0.5) * r, rand(0.3, 0.5), { pal: 'acid', vx: Math.cos(a) * 4 * r, vz: Math.sin(a) * 4 * r, vy: rand(0, 4), rise: -9, h: 1 }); }
    FX.burst(x, y, z, { n: 16, speed: 7 * r, up: 7, size: 0.2 * r, life: 0.8, grav: 16, ramp: RAMP.acid });
  },
  // ---- a pillar of fire out of the sky onto (x, y, z), w wide ----
  beam(x, y, z, w, dur = 0.34, pal = 'fire') { Blobs.add(BEAM, pal, x, y, z, 48, dur, { wide: w / 48 }); },

  // ---- a fire grenade breaking on the ground at height y: a splash of flame that runs out over radius r ----
  firewash(x, y, z, r) {
    const q = plenty(), n = Math.round((8 + r * 3) * q), a0 = rand(0, TAU);
    FX.star(x, y + 0.7, z, r * 0.5, 'fire', { dur: 0.1, points: 11 });
    FX.flare(x, y + 0.5, z, { size: r * 1.4, grow: 1.7, dur: 0.25, color: ACCENT.fire.hot, opacity: 0.6 });
    FX.light(x, y + 1.2, z, { color: ACCENT.fire.core, r: r * 2.4, power: 2.2, dur: 0.5 });
    FX.ring(x, z, 0.3, r * 1.1, 0.32, { y, color: ACCENT.fire.core });
    for (let i = 0; i < n; i++) {               // the wave
      const a = a0 + ((i + rand(-0.3, 0.3)) / n) * TAU, s = r * rand(0.13, 0.2), sp = r * rand(3, 4.4);
      Blobs.add(BILLOW, 'fire', x + Math.cos(a) * 0.3, y + s * 0.6, z + Math.sin(a) * 0.3, s, rand(0.4, 0.62), { vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: rand(0.5, 2), drag: 4.2, rise: 2, grow: 1.9, spin: rand(-1.5, 1.5), pull: 1 });
    }
    for (let i = 0; i < n * 2; i++) {           // and the flames it leaves standing, lit from the middle outward
      const a = Math.random() * TAU, u = Math.sqrt(Math.random());
      FX.flame(x + Math.cos(a) * u * r * 0.95, y + 0.03, z + Math.sin(a) * u * r * 0.95, rand(1.1, 1.8), rand(0.45, 0.8), { delay: u * 0.18 });
    }
    for (let i = 0; i < 4 * q; i++) FX.smoke(x + rand(-0.4, 0.4) * r, y + 1.4, z + rand(-0.4, 0.4) * r, r * rand(0.14, 0.2), rand(0.7, 1.1), { vy: 2.4, delay: 0.25 + i * 0.06, h: 1.4 });
    FX.burst(x, y + 0.4, z, { n: Math.round(14 * q), speed: 8, up: 8, size: 0.08, life: 0.7, grav: 12, ramp: RAMP.fire, floorY: y });
    FX.burst(x, y + 0.4, z, { n: Math.round(12 * q), speed: 3.5, up: 7, size: 0.06, life: 1.5, grav: 2, ramp: RAMP.ember, floorY: y });
  },

  // ---- warnings on the ground: an outline, and hatching that runs out until the strike lands ----
  // each returns a handle {x, z, ang, cancel(), done}. o: { y, follow (keeps to this one's x and z; with
  // followAng, and to its facing), hold (how long it stays after the strike) }
  teleCircle(x, z, r, dur, o = {}) { return warn(DISC, x, z, 0, r, 0, dur, o); },
  teleLine(x, z, ang, len, width, dur, o = {}) { return warn(LANE, x, z, ang, len, width, dur, o); },
  teleCone(x, z, ang, arc, r, dur, o = {}) { return warn(FAN, x, z, ang, r, arc, dur, o); },
  clearTeles() { for (const t of teles) t.cancel(); },

  // ---- floating text (damage numbers, pickups) ----
  // Words that would land on one another are stacked up, or down where the HUD is in the way. `hush` (a banner is up):
  // the big words keep quiet.
  hush: false,
  text(x, y, z, str, cls = '') {
    const word = cls.includes('word');
    if (word && FX.heard) FX.heard(str);           // it goes up on the big screens as well (jumbotron.js)
    if (!floatLayer || (word && FX.hush)) return null;
    let f = floaters.find((q) => q.t <= 0);
    if (!f) {
      if (floaters.length > 26) return null;
      const el = document.createElement('div');
      el.className = 'floater';
      floatLayer.appendChild(el);
      f = { el, t: 0 };
      floaters.push(f);
    }
    f.el.textContent = str;
    f.el.className = 'floater ' + cls;
    f.x = x + rand(-0.25, 0.25); f.y = y; f.z = z + rand(-0.25, 0.25);
    f.t = f.dur = cls.includes('big') ? 1.2 : 0.75;
    f.word = word; f.who = null;
    gauge();
    const [cw, ch] = word ? [21.5, 33] : /crit|big/.test(cls) ? [17, 28] : cls.includes('hurt') ? [13, 22] : cls.includes('credit') ? [13.7, 18] : cls.includes('dim') ? [10, 16] : [11, 19], h = ch * unit;
    f.w = str.length * cw * unit; f.h = h;
    const at = worldToScreen(f.x, f.y, f.z);
    f.sx = whole(at.x, f.w * 0.65);
    const stack = (y, up) => {
      for (let k = 0; k < 9; k++) {
        const q = floaters.find((q) => q !== f && q.t > 0 && meets(q, f, y));
        if (!q) break;
        y = q.sy - up * ((q.h + h) / 2 + 2);
      }
      return y;
    };
    f.sy = stack(at.y, 1);
    const roof = roofFor(f);
    if (f.sy < roof) f.sy = stack(Math.max(at.y, roof), -1);
    f.up = at.y - f.sy;
    f.el.style.display = 'block';
    return f;
  },
  // Harm done to one foe in quick succession is one number, adding up.
  tally(who, x, y, z, n, cls) {
    const f = who.tallied;
    if (f && f.who === who && f.t > f.dur - 0.3) {
      f.sum += n; f.t = f.dur;
      f.el.textContent = String(Math.round(f.sum));
      if (cls.includes('crit') || f.sum >= 100) { f.el.className = 'floater crit'; f.w = 51 * unit; f.h = 28 * unit; }
      return;
    }
    const g = who.tallied = FX.text(x, y, z, String(Math.round(n)), cls);
    if (g) { g.who = who; g.sum = n; }
  },
  // the HUD has just taken another shape: words that are up make way for it
  makeWay() { measured = -1e9; },
  // the big words leave at once (a banner is about to say something bigger)
  quiet() { for (const f of floaters) if (f.word && f.t > 0) f.t = Math.min(f.t, 0.1); },

  // color: a CSS colour for this flash only (explosions flash warm); white otherwise
  flash(a = 0.5, color = '#fff') {
    if (!flashEl) return;
    flashEl.style.background = color;
    flashEl.style.transition = 'none';
    flashEl.style.opacity = String(a);
    void flashEl.offsetWidth;
    flashEl.style.transition = 'opacity 0.35s ease-out';
    flashEl.style.opacity = '0';
  },
  hitstop(sec) { G.hitstop = Math.max(G.hitstop, sec); },
  shake(a) { addShake(a * (G.settings ? G.settings.shake : 1)); },
  // a combined "impact" feel
  impact(strength = 1) {
    FX.hitstop(0.035 + 0.035 * strength);
    FX.shake(0.25 * strength);
    rumble(0.35 * strength, 0.6 * strength, 70 + 60 * strength);
  },

  update(dt, realDt) {
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.t += dt;
      const k = r.t / r.dur;
      if (k >= 1 || r.m.dead) { r.m.dead = true; rings.splice(i, 1); continue; }
      r.m.k = k; r.m.r = r.r0 + (r.r1 - r.r0) * (1 - (1 - k) * (1 - k));
    }
    for (let i = scorches.length - 1; i >= 0; i--) {
      const s = scorches[i];
      s.t += dt;
      const gy = s.ground ? s.ground() : 0;                        // ride a rising or sinking floor; gone if the floor falls away
      if (s.t >= s.dur || s.m.dead || gy < -3) { s.m.dead = true; scorches.splice(i, 1); continue; }
      if (s.ground) s.m.y = gy + 0.04;
      s.m.w = clamp01(1 - s.t / s.heat); s.m.op = clamp01(((s.dur - s.t) / s.dur) * 2.5);
    }
    for (const t of teles) if (!t.done) updateTele(t, dt);
    for (let i = teles.length - 1; i >= 0; i--) if (teles[i].done) teles.splice(i, 1);
    Strokes.update(dt);
    Fumes.update(dt);
    updateSprites(dt, cam.tx + cam.panX, cam.tz + cam.panZ, Math.max(cam.viewW, cam.viewH) * 0.6);

    for (const f of flares) {
      if (f.t <= 0) continue;
      f.t -= dt;
      if (f.t <= 0) { f.mesh.visible = false; continue; }
      const k = 1 - f.t / f.dur;
      f.mesh.scale.setScalar(f.s0 + (f.s1 - f.s0) * (1 - (1 - k) * (1 - k)));
      f.mesh.material.opacity = f.op * (1 - k) * (1 - k);
    }
    for (const s of splats) {
      if (s.t <= 0) continue;
      s.t -= dt;
      const gy = s.ground ? s.ground() : 0;
      if (s.t <= 0 || gy < -3) { s.t = 0; s.mesh.visible = false; continue; }
      if (s.ground) s.mesh.position.y = gy + 0.035;
      const age = s.dur - s.t, k = 1 - Math.exp(-age * 16), sc = s.r * (0.35 + 0.6 * k + 0.05 * Math.min(1, age / 2));      // flung out at once, then creeps
      s.mesh.scale.set(sc, 1, sc);
      s.mesh.material.opacity = 0.86 * clamp01(s.t / (s.dur * 0.35));
    }
    floatWords(realDt);
  },

  // sparks, blood and light are also drawn on this layer (execute.js cuts the picture down to it)
  onPlate(layer) { spritesOnLayer(layer); Strokes.layer(layer); FX.layer = layer; },

  reset() {
    clearSprites(); Strokes.clear(); Fumes.clear(); rings.length = scorches.length = 0;
    for (const f of flares) { f.t = 0; f.mesh.visible = false; }
    for (const s of splats) { s.t = 0; s.mesh.visible = false; }
    for (const t of teles) t.cancel();
    for (const f of floaters) { f.t = 0; f.el.style.display = 'none'; }
  },
};

// Ink blots: a ragged pool with runs flung mostly one way (+X), and drops beyond them. Flat, radius about 1.
const BLOTS = 4, blots = [];
function blot(i) {
  if (blots[i]) return blots[i];
  const pos = [];
  const tri = (a, b, c) => { for (const p of [a, c, b]) pos.push(p[0], 0, p[1]); };             // wound to face up
  const lobe = (cx, cz, r, n, rough) => {
    const w = [rand(0, TAU), rand(0, TAU)], R = (a) => r * (1 + rough * (Math.sin(a * 3 + w[0]) * 0.5 + Math.sin(a * 7 + w[1]) * 0.35));
    for (let k = 0; k < n; k++) { const a = (k / n) * TAU, b = ((k + 1) / n) * TAU; tri([cx, cz], [cx + Math.cos(a) * R(a), cz + Math.sin(a) * R(a)], [cx + Math.cos(b) * R(b), cz + Math.sin(b) * R(b)]); }
  };
  lobe(0, 0, 0.42, 26, 0.3);
  for (let k = 0; k < 13; k++) {                 // runs: long, thin, ending in a bead
    const a = (k < 8 ? rand(-0.75, 0.75) : rand(0, TAU)), l = (k < 8 ? rand(0.6, 1.05) : rand(0.45, 0.62)), w = rand(0.03, 0.075), c = Math.cos(a), s = Math.sin(a);
    tri([c * 0.3 - s * w * 1.6, s * 0.3 + c * w * 1.6], [c * 0.3 + s * w * 1.6, s * 0.3 - c * w * 1.6], [c * l, s * l]);
    lobe(c * l, s * l, w * rand(0.7, 1.2), 7, 0.1);
    if (k % 2) lobe(c * (l + rand(0.1, 0.35)), s * (l + rand(0.1, 0.35)), w * rand(0.4, 0.8), 6, 0.1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  return (blots[i] = g);
}

function warn(kind, x, z, ang, reach, width, dur, o) {
  const t = {
    kind, x, z, ang, reach, width, dur, o, t: 0, done: false, y: o.y ?? 0, follow: o.follow || null, hold: o.hold ?? 0.06,
    mark: Warnings.add({ kind, x, y: 0, z, ang, reach, width, k: 0, t: 0, op: 1, dead: false }),
    cancel() { t.done = t.mark.dead = true; },
  };
  teles.push(t);
  updateTele(t, 0);
  return t;
}
function updateTele(t, dt) {
  t.t += dt;
  if (t.follow) { t.x = t.follow.x; t.z = t.follow.z; if (t.follow.facing !== undefined && t.o.followAng) t.ang = t.follow.facing; }
  const m = t.mark;
  m.x = t.x; m.z = t.z; m.y = t.y + 0.045; m.ang = t.ang; m.t = t.t; m.k = clamp01(t.t / t.dur);
  m.op = clamp01(t.t / 0.06 + 0.4) * (0.9 + Math.sin(t.t * 22) * 0.1);
  if (t.t >= t.dur + t.hold) t.cancel();
}
