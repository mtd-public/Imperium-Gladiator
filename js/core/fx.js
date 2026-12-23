// Visual effects: chunky particles, slash crescents, shock rings, ground
// telegraphs, floating damage numbers, hit-stop and shake.
//
// Everything here is grey unless a caller asks for an accent: particles take `col` (a hex, or a list
// to pick from) and optionally `col2` to cool towards over their life; rings, flares and the screen
// flash take `color`. Accent hues live in ACCENT / RAMP in config.js.

import { THREE, gfx, MAT, Geo, lin, tint, glowSprite, addShake, worldToScreen } from './gfx.js';
import { ACCENT, RAMP } from '../config.js';
import { G } from '../state.js';
import { rand, TAU, clamp01 } from './util.js';
import { rumble } from './input.js';

const MAXP = 700;
const P = {
  n: 0, mesh: null,
  x: new Float32Array(MAXP), y: new Float32Array(MAXP), z: new Float32Array(MAXP),
  vx: new Float32Array(MAXP), vy: new Float32Array(MAXP), vz: new Float32Array(MAXP),
  life: new Float32Array(MAXP), max: new Float32Array(MAXP), size: new Float32Array(MAXP),
  grav: new Float32Array(MAXP), spin: new Float32Array(MAXP), grey: new Float32Array(MAXP),
  floorY: new Float32Array(MAXP),
  // accent colour (linear): hue 0 = plain grey, 1 = coloured. r/g/b at birth, r2/g2/b2 at death.
  hue: new Uint8Array(MAXP),
  r: new Float32Array(MAXP), g: new Float32Array(MAXP), b: new Float32Array(MAXP),
  r2: new Float32Array(MAXP), g2: new Float32Array(MAXP), b2: new Float32Array(MAXP),
};
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

// Flame tongues: low-poly licks of fire that swell, stretch upward and gutter out. One instanced
// mesh shared by everything that burns (fire pools, flame bars, blasts, lava).
const MAXF = 720;
const FL = {
  n: 0, mesh: null, time: 0,
  x: new Float32Array(MAXF), y: new Float32Array(MAXF), z: new Float32Array(MAXF),
  s: new Float32Array(MAXF), t: new Float32Array(MAXF), life: new Float32Array(MAXF), ph: new Float32Array(MAXF),
};

const slashes = [], rings = [], teles = [], floaters = [], flares = [], scorches = [], splats = [];
const pick = (c) => (Array.isArray(c) ? c[(Math.random() * c.length) | 0] : c);
const slashGeos = new Map();
let teleGroup, floatLayer, flashEl;

export const FX = {
  ready: false,
  init() {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    P.mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff }), MAXP);
    P.mesh.frustumCulled = false; P.mesh.count = 0;
    P.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAXP * 3), 3);
    gfx.scene.add(P.mesh);
    // a tongue of flame: yellow root to red tip, self-lit (negative vertex colours, see glowPatch)
    const F = ACCENT.fire, fg = new Geo();
    fg.cone(0.27, 0.9, 5, { p: [0, 0.45, 0], c: [F.core, F.mid] });
    fg.cone(0.16, 0.55, 4, { p: [0.15, 0.27, 0.04], c: [F.mid, F.deep] });
    fg.cone(0.13, 0.42, 4, { p: [-0.13, 0.21, -0.08], c: [F.mid, F.deep] });
    FL.mesh = new THREE.InstancedMesh(fg.build(), MAT.toon, MAXF);
    FL.mesh.frustumCulled = false; FL.mesh.count = 0;
    gfx.scene.add(FL.mesh);
    teleGroup = new THREE.Group();
    gfx.scene.add(teleGroup);
    floatLayer = document.getElementById('floaters');
    flashEl = document.getElementById('flash');
    FX.ready = true;
  },

  // ---- particles ----
  // col: accent hex, or a list of them to pick from. col2: the hex it cools to by the end of its life.
  spawn(x, y, z, vx, vy, vz, life, size, grey = 1, grav = 22, floorY = 0, col, col2) {
    if (P.n >= MAXP) return;
    const i = P.n++;
    P.x[i] = x; P.y[i] = y; P.z[i] = z; P.vx[i] = vx; P.vy[i] = vy; P.vz[i] = vz;
    P.life[i] = P.max[i] = life; P.size[i] = size; P.grey[i] = grey; P.grav[i] = grav;
    P.spin[i] = rand(-9, 9); P.floorY[i] = floorY;
    if (col === undefined) { P.hue[i] = 0; return; }
    const a = tint(pick(col)), b = col2 === undefined ? a : tint(pick(col2));
    P.hue[i] = 1; P.r[i] = a.r; P.g[i] = a.g; P.b[i] = a.b; P.r2[i] = b.r; P.g2[i] = b.g; P.b2[i] = b.b;
  },
  // radial burst. o: {n, speed, up, size, life, grey, grav, dirX, dirZ, cone, floorY, col, col2, ramp}
  // ramp is a RAMP entry ({from, to}) and stands in for col + col2.
  burst(x, y, z, o = {}) {
    const n = o.n ?? 10, sp = o.speed ?? 5, up = o.up ?? 4, size = o.size ?? 0.12, life = o.life ?? 0.5;
    const grey = o.grey ?? 1, grav = o.grav ?? 22;
    const col = o.ramp ? o.ramp.from : o.col, col2 = o.ramp ? o.ramp.to : o.col2;
    const base = o.dirX !== undefined ? Math.atan2(o.dirZ, o.dirX) : 0, cone = o.dirX !== undefined ? (o.cone ?? 0.9) : Math.PI;
    for (let i = 0; i < n; i++) {
      const a = base + rand(-cone, cone), s = sp * rand(0.35, 1);
      FX.spawn(x, y, z, Math.cos(a) * s, up * rand(0.3, 1), Math.sin(a) * s, life * rand(0.6, 1.2), size * rand(0.6, 1.4), Array.isArray(grey) ? rand(grey[0], grey[1]) : grey, grav, o.floorY ?? 0, col, col2);
    }
  },
  blood(x, y, z, dirX = 0, dirZ = 0, n = 9) {
    const d = Math.hypot(dirX, dirZ) > 0.01;
    FX.burst(x, y, z, { n, speed: 6, up: 4.5, size: 0.13, life: 0.55, grey: [0.0, 0.07], dirX: d ? dirX : undefined, dirZ, cone: 0.8 });
    FX.burst(x, y, z, { n: Math.ceil(n / 3), speed: 4, up: 3, size: 0.08, life: 0.4, grey: 1 });
  },
  // hot metal: sparks are incandescent, so they burn in colour (pass another RAMP for a shot's own hue)
  sparks(x, y, z, n = 8, dirX, dirZ, ramp = RAMP.spark) {
    FX.burst(x, y, z, { n, speed: 9, up: 5, size: 0.07, life: 0.32, grey: 1, grav: 26, dirX, dirZ, cone: 1.1, ramp });
  },
  dust(x, z, n = 6, y = 0.1, speed = 2.6) {
    FX.burst(x, y, z, { n, speed, up: 1.4, size: 0.2, life: 0.55, grey: [0.45, 0.7], grav: 3 });
  },
  debris(x, y, z, n = 10, grey = [0.15, 0.5]) {
    FX.burst(x, y, z, { n, speed: 6.5, up: 7, size: 0.2, life: 0.9, grey, grav: 24 });
  },

  // ---- slash crescents ----
  slash(x, y, z, ang, radius, arc, o = {}) {
    const key = Math.round(arc * 20);
    let geo = slashGeos.get(key);
    if (!geo) {
      geo = new THREE.RingGeometry(0.5, 1, 22, 1, -arc / 2, arc);
      geo.rotateX(-Math.PI / 2);
      // fade the trailing edge with vertex alpha via colour (additive)
      slashGeos.set(key, geo);
    }
    let s = slashes.find((q) => q.t <= 0);
    if (!s) {
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      mesh.renderOrder = 6;
      gfx.scene.add(mesh);
      s = { mesh, t: 0, dur: 1 };
      slashes.push(s);
    }
    s.mesh.geometry = geo;
    s.t = s.dur = o.dur ?? 0.16;
    s.r = radius; s.ang = ang; s.sweep = o.sweep ?? 0.5; s.dir = o.dir ?? 1; s.op = o.opacity ?? 0.85;
    s.mesh.position.set(x, y, z);
    s.mesh.visible = true;
    return s;
  },

  // ---- expanding ground rings (impacts, shockwaves) ----
  ring(x, z, r0, r1, dur = 0.35, o = {}) {
    let r = rings.find((q) => q.t <= 0);
    if (!r) {
      const mesh = new THREE.Mesh(RING_GEO, MAT.tele(0.8));
      mesh.renderOrder = 4;
      gfx.scene.add(mesh);
      r = { mesh, t: 0 };
      rings.push(r);
    }
    r.t = r.dur = dur; r.r0 = r0; r.r1 = r1; r.op = o.opacity ?? 0.8;
    r.mesh.material.color.set(o.color ?? 0xffffff);   // pooled: set on every use
    r.mesh.position.set(x, (o.y ?? 0) + 0.05, z);
    r.mesh.visible = true;
    return r;
  },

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
      gfx.scene.add(mesh);
      f = { mesh, t: 0, additive };
      flares.push(f);
    }
    f.t = f.dur = o.dur ?? 0.14; f.s0 = o.size ?? 1.6; f.s1 = f.s0 * (o.grow ?? 1.6); f.op = o.opacity ?? 0.9;
    f.mesh.material.color.set(o.color ?? 0xffffff);
    f.mesh.material.opacity = f.op;
    f.mesh.renderOrder = o.order ?? (additive ? 6.6 : 6.3);
    f.mesh.position.set(x, y, z);
    f.mesh.scale.setScalar(f.s0);
    f.mesh.visible = true;
    return f;
  },

  // ---- flame: one tongue of fire standing at (x, y, z), about `size` tall, for `life` seconds ----
  // When every tongue is alight a new one takes the place of a random old one, so that several
  // fires at once share the pool evenly and the newest is never the one that goes out.
  flame(x, y, z, size = 0.7, life = 0.5) {
    const i = FL.n < MAXF ? FL.n++ : (Math.random() * MAXF) | 0;
    FL.x[i] = x; FL.y[i] = y; FL.z[i] = z; FL.s[i] = size; FL.t[i] = FL.life[i] = life; FL.ph[i] = Math.random() * TAU;
  },
  // a clump of tongues scattered over a disc of radius r
  flames(x, y, z, r, n, size = 0.8, life = 0.5) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * r;
      FX.flame(x + Math.cos(a) * d, y, z + Math.sin(a) * d, size * rand(0.65, 1.25), life * rand(0.7, 1.3));
    }
  },

  // ---- scorch: a patch of ground that glows like an ember, cools to soot and fades ----
  // o: { dur, heat (seconds of ember glow), color, ground (fn giving the ground height, for moving floors) }
  scorch(x, y, z, r, o = {}) {
    let s = scorches.find((q) => q.t <= 0);
    if (!s) {
      if (scorches.length >= 12) return null;
      const mesh = new THREE.Mesh(GLOW_FLAT, MAT.glow(0, 0x000000, false));
      mesh.renderOrder = 1;
      gfx.scene.add(mesh);
      s = { mesh, t: 0 };
      scorches.push(s);
    }
    s.t = s.dur = o.dur ?? 3.2; s.heat = o.heat ?? 0.7; s.hot = tint(o.color ?? RAMP.ember.from[1]);
    s.ground = o.ground || null;          // () => height of the ground here, where the ground can move
    s.mesh.position.set(x, y + 0.04, z);
    s.mesh.scale.set(r * 2, 1, r * 2);
    s.mesh.material.color.copy(s.hot); s.mesh.material.opacity = 0.85;
    s.mesh.visible = true;
    return s;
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
        gfx.scene.add(mesh);
        splats.push(s = { mesh, t: 0 });
      }
    }
    s.t = s.dur = o.dur ?? 9; s.r = r; s.ground = o.ground || null;
    s.mesh.position.set(x, y + 0.035, z);
    s.mesh.rotation.y = -(o.ang ?? rand(0, TAU));
    s.mesh.scale.set(0.01, 1, 0.01); s.mesh.material.opacity = 0.86;
    s.mesh.visible = true;
    return s;
  },

  // ---- a fireball: flash, flame, embers, soot and a shock ring. Used by every explosion. ----
  // r: blast radius. o: { ramp (RAMP.fire), ring (colour), soot (true), floorY,
  //                       ringY (height of the shock ring, floorY by default; false = none),
  //                       scorch: true, or a function giving the ground height under the blast }
  fireball(x, y, z, r, o = {}) {
    const ramp = o.ramp || RAMP.fire, hot = ramp.from[0], core = ramp.from[1] ?? hot, mid = ramp.from[2] ?? core, fy = o.floorY ?? 0;
    // three nested halos: an orange bloom, an amber body and a white-hot heart
    FX.flare(x, y + 0.5, z, { size: r * 1.7, grow: 1.6, dur: 0.55, color: mid, opacity: 0.6, additive: false, order: 6.1 });
    FX.flare(x, y + 0.5, z, { size: r * 1.15, grow: 1.7, dur: 0.38, color: core, opacity: 0.85, additive: false, order: 6.2 });
    FX.flare(x, y + 0.5, z, { size: r * 0.8, grow: 2.2, dur: 0.24, color: hot, opacity: 1, order: 6.7 });
    if (o.ringY !== false) FX.ring(x, z, 0.4, r, 0.34, { y: o.ringY ?? fy, color: o.ring ?? core });
    FX.burst(x, y + 0.5, z, { n: 30, speed: r * 3.2, up: 8, size: 0.26, life: 0.6, ramp, floorY: fy });
    FX.burst(x, y + 0.6, z, { n: 12, speed: r * 1.5, up: 11, size: 0.1, life: 1.2, grav: 9, ramp: o.embers || RAMP.ember, floorY: fy });
    if (o.soot !== false) FX.burst(x, y + 0.5, z, { n: 14, speed: r * 2.2, up: 5, size: 0.3, life: 0.9, grey: [0.1, 0.4], floorY: fy });
    FX.flames(x, Math.max(fy, y - 0.4), z, r * 0.42, Math.round(5 + r * 1.6), r * 0.34, 0.42);
    if (o.scorch) FX.scorch(x, fy, z, r * 0.62, { ground: typeof o.scorch === 'function' ? o.scorch : null });
  },

  // ---- telegraphs: outline + fill that grows until the strike lands ----
  // each returns a handle {x, z, ang, cancel(), done}
  teleCircle(x, z, r, dur, o = {}) { return makeTele('circle', x, z, 0, dur, { r, ...o }); },
  teleLine(x, z, ang, len, width, dur, o = {}) { return makeTele('line', x, z, ang, dur, { len, width, ...o }); },
  teleCone(x, z, ang, arc, r, dur, o = {}) { return makeTele('cone', x, z, ang, dur, { arc, r, ...o }); },
  clearTeles() { for (const t of teles) t.cancel(); },

  // ---- floating text (damage numbers, pickups) ----
  text(x, y, z, str, cls = '') {
    if (!floatLayer) return;
    let f = floaters.find((q) => q.t <= 0);
    if (!f) {
      if (floaters.length > 26) return;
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
    f.el.style.display = 'block';
  },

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
    // particles (game time)
    let w = 0;
    for (let i = 0; i < P.n; i++) {
      P.life[i] -= dt;
      if (P.life[i] <= 0) continue;
      P.vy[i] -= P.grav[i] * dt;
      P.x[i] += P.vx[i] * dt; P.y[i] += P.vy[i] * dt; P.z[i] += P.vz[i] * dt;
      const fy = P.floorY[i] + P.size[i] * 0.5;
      if (P.y[i] < fy && P.vy[i] < 0) { P.y[i] = fy; P.vy[i] *= -0.3; P.vx[i] *= 0.6; P.vz[i] *= 0.6; P.spin[i] *= 0.5; }
      if (w !== i) {
        P.x[w] = P.x[i]; P.y[w] = P.y[i]; P.z[w] = P.z[i]; P.vx[w] = P.vx[i]; P.vy[w] = P.vy[i]; P.vz[w] = P.vz[i];
        P.life[w] = P.life[i]; P.max[w] = P.max[i]; P.size[w] = P.size[i]; P.grav[w] = P.grav[i]; P.spin[w] = P.spin[i];
        P.grey[w] = P.grey[i]; P.floorY[w] = P.floorY[i];
        P.hue[w] = P.hue[i];
        if (P.hue[i]) { P.r[w] = P.r[i]; P.g[w] = P.g[i]; P.b[w] = P.b[i]; P.r2[w] = P.r2[i]; P.g2[w] = P.g2[i]; P.b2[w] = P.b2[i]; }
      }
      const k = P.life[w] / P.max[w];
      const s = P.size[w] * Math.min(1, k * 2.2);
      const rot = P.spin[w] * P.life[w];
      _m.compose(_p.set(P.x[w], P.y[w], P.z[w]), _q.setFromEuler(_e.set(rot, rot * 0.7, rot * 1.3)), _s.set(s, s, s));
      P.mesh.setMatrixAt(w, _m);
      if (P.hue[w]) {   // accent: cools from its birth colour to its death colour (k runs 1 -> 0)
        const u = k * k;
        _c.setRGB(P.r2[w] + (P.r[w] - P.r2[w]) * u, P.g2[w] + (P.g[w] - P.g2[w]) * u, P.b2[w] + (P.b[w] - P.b2[w]) * u);
      } else {
        const g = lin(Math.min(1, P.grey[w]));
        _c.setRGB(g, g, g);
      }
      P.mesh.setColorAt(w, _c);
      w++;
    }
    P.n = w;
    P.mesh.count = w;
    P.mesh.instanceMatrix.needsUpdate = true;
    if (P.mesh.instanceColor) P.mesh.instanceColor.needsUpdate = true;

    // flame tongues (game time)
    FL.time += dt;
    w = 0;
    for (let i = 0; i < FL.n; i++) {
      const t = FL.t[i] - dt;
      if (t <= 0) continue;
      if (w !== i) { FL.x[w] = FL.x[i]; FL.y[w] = FL.y[i]; FL.z[w] = FL.z[i]; FL.s[w] = FL.s[i]; FL.life[w] = FL.life[i]; FL.ph[w] = FL.ph[i]; }
      FL.t[w] = t;
      const k = 1 - t / FL.life[w], ph = FL.ph[w], size = FL.s[w];
      const env = k < 0.2 ? k / 0.2 : Math.pow(1 - (k - 0.2) / 0.8, 0.7);        // quick to catch, slow to die
      const sx = size * env * (1 + Math.sin(FL.time * 27 + ph) * 0.18);
      const sy = size * (0.75 + 0.6 * k) * Math.sqrt(env);                       // thins and stretches as it climbs
      _m.compose(_p.set(FL.x[w], FL.y[w] + size * 0.3 * k, FL.z[w]),
        _q.setFromEuler(_e.set(Math.cos(FL.time * 7 + ph * 1.3) * 0.15, ph, Math.sin(FL.time * 8 + ph) * 0.2)), _s.set(sx, sy, sx));
      FL.mesh.setMatrixAt(w, _m);
      w++;
    }
    FL.n = w; FL.mesh.count = w;
    FL.mesh.instanceMatrix.needsUpdate = true;

    for (const s of slashes) {
      if (s.t <= 0) continue;
      s.t -= dt;
      if (s.t <= 0) { s.mesh.visible = false; continue; }
      const k = 1 - s.t / s.dur;
      s.mesh.rotation.y = -s.ang + (k - 0.5) * s.sweep * -s.dir;
      const sc = s.r * (0.82 + k * 0.22);
      s.mesh.scale.set(sc, 1, sc);
      s.mesh.material.opacity = s.op * (1 - k * k);
    }
    for (const r of rings) {
      if (r.t <= 0) continue;
      r.t -= dt;
      if (r.t <= 0) { r.mesh.visible = false; continue; }
      const k = 1 - r.t / r.dur, rad = r.r0 + (r.r1 - r.r0) * (1 - (1 - k) * (1 - k));
      r.mesh.scale.set(rad, 1, rad);
      r.mesh.material.opacity = r.op * (1 - k);
    }
    for (const f of flares) {
      if (f.t <= 0) continue;
      f.t -= dt;
      if (f.t <= 0) { f.mesh.visible = false; continue; }
      const k = 1 - f.t / f.dur;
      f.mesh.scale.setScalar(f.s0 + (f.s1 - f.s0) * (1 - (1 - k) * (1 - k)));
      f.mesh.material.opacity = f.op * (1 - k) * (1 - k);
    }
    for (const s of scorches) {
      if (s.t <= 0) continue;
      s.t -= dt;
      if (s.t <= 0) { s.mesh.visible = false; continue; }
      if (s.ground) {                       // ride a rising or sinking floor; gone if the floor falls away
        const gy = s.ground();
        if (gy < -3) { s.t = 0; s.mesh.visible = false; continue; }
        s.mesh.position.y = gy + 0.04;
      }
      const age = s.dur - s.t, glow = clamp01(1 - age / s.heat);   // ember glow for the first `heat` seconds
      s.mesh.material.color.copy(s.hot).multiplyScalar(glow * glow);
      s.mesh.material.opacity = 0.85 * clamp01(s.t / (s.dur * 0.5));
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
    for (const t of teles) if (!t.done) updateTele(t, dt);
    for (const f of floaters) {
      if (f.t <= 0) continue;
      f.t -= realDt;
      if (f.t <= 0) { f.el.style.display = 'none'; continue; }
      const k = 1 - f.t / f.dur;
      const sp = worldToScreen(f.x, f.y + k * 1.3, f.z);
      f.el.style.transform = `translate(${sp.x.toFixed(1)}px, ${sp.y.toFixed(1)}px) translate(-50%, -50%) scale(${(1 + (1 - k) * 0.35).toFixed(2)})`;
      f.el.style.opacity = String(clamp01(f.t / (f.dur * 0.4)));
    }
  },

  // sparks, blood and light are also drawn on this layer (execute.js cuts the picture down to it)
  onPlate(layer) { P.mesh.layers.enable(layer); FX.layer = layer; },

  reset() {
    P.n = 0; P.mesh.count = 0;
    FL.n = 0; FL.mesh.count = 0;
    for (const s of slashes) { s.t = 0; s.mesh.visible = false; }
    for (const r of rings) { r.t = 0; r.mesh.visible = false; }
    for (const f of flares) { f.t = 0; f.mesh.visible = false; }
    for (const s of scorches) { s.t = 0; s.mesh.visible = false; }
    for (const s of splats) { s.t = 0; s.mesh.visible = false; }
    for (const t of teles) t.cancel();
    for (const f of floaters) { f.t = 0; f.el.style.display = 'none'; }
  },
};

const RING_GEO = (() => { const g = new THREE.RingGeometry(0.9, 1, 48); g.rotateX(-Math.PI / 2); return g; })();
// unit quad lying flat, for soft ground decals drawn with the glow texture
const GLOW_FLAT = (() => { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); return g; })();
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
const CIRCLE_GEO = (() => { const g = new THREE.CircleGeometry(1, 40); g.rotateX(-Math.PI / 2); return g; })();
const CIRCLE_EDGE = (() => { const g = new THREE.RingGeometry(0.95, 1, 48); g.rotateX(-Math.PI / 2); return g; })();
// unit rectangle from z=0..1 (length), x=-0.5..0.5 (width), lying flat
const LINE_GEO = (() => { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); g.translate(0, 0, 0.5); return g; })();
const coneGeos = new Map();
function coneGeo(arc) {
  const k = Math.round(arc * 20);
  if (!coneGeos.has(k)) {
    const g = new THREE.CircleGeometry(1, 24, Math.PI / 2 - arc / 2, arc);
    g.rotateX(-Math.PI / 2); // +y(shape) -> -z ; rotate so the cone opens toward +z
    g.rotateY(Math.PI);
    coneGeos.set(k, g);
  }
  return coneGeos.get(k);
}

function makeTele(kind, x, z, ang, dur, o) {
  let t = teles.find((q) => q.done && q.kind === kind);
  if (!t) {
    const base = new THREE.Mesh(CIRCLE_GEO, MAT.tele(0.14));
    const fill = new THREE.Mesh(CIRCLE_GEO, MAT.tele(0.3));
    const edge = kind === 'circle' ? new THREE.Mesh(CIRCLE_EDGE, MAT.tele(0.8)) : null;
    const grp = new THREE.Group();
    grp.add(base, fill); if (edge) grp.add(edge);
    base.renderOrder = 2; fill.renderOrder = 3; if (edge) edge.renderOrder = 3;
    teleGroup.add(grp);
    t = { kind, grp, base, fill, edge, done: true };
    t.cancel = () => { t.done = true; t.grp.visible = false; };
    teles.push(t);
  }
  Object.assign(t, { x, z, ang, t: 0, dur, o, done: false, y: o.y ?? 0, follow: o.follow || null, hold: o.hold ?? 0.06 });
  if (kind === 'line') { t.base.geometry = t.fill.geometry = LINE_GEO; }
  if (kind === 'cone') { t.base.geometry = t.fill.geometry = coneGeo(o.arc); }
  t.grp.visible = true;
  updateTele(t, 0);
  return t;
}

function updateTele(t, dt) {
  t.t += dt;
  const k = clamp01(t.t / t.dur);
  if (t.follow) { t.x = t.follow.x; t.z = t.follow.z; if (t.follow.facing !== undefined && t.o.followAng) t.ang = t.follow.facing; }
  t.grp.position.set(t.x, t.y + 0.045, t.z);
  const pulse = 0.85 + Math.sin(t.t * 22) * 0.15;
  t.base.material.opacity = 0.13;
  t.fill.material.opacity = (0.2 + 0.25 * k) * pulse;
  if (t.kind === 'circle') {
    const r = t.o.r;
    t.base.scale.set(r, 1, r); t.edge.scale.set(r, 1, r);
    t.fill.scale.set(r * k, 1, r * k);
    t.edge.material.opacity = 0.75;
  } else if (t.kind === 'line') {
    // ang is a world direction angle (atan2(z, x)); geometry runs along +z
    t.grp.rotation.y = -t.ang + Math.PI / 2;
    t.base.scale.set(t.o.width, 1, t.o.len);
    t.fill.scale.set(t.o.width, 1, t.o.len * k);
  } else {
    t.grp.rotation.y = -t.ang + Math.PI / 2;
    const r = t.o.r;
    t.base.scale.set(r, 1, r);
    t.fill.scale.set(r * k, 1, r * k);
  }
  if (t.t >= t.dur + t.hold) t.cancel();
}

void TAU;
