// Terrain: sections of the pit floor that can rise, sink, crumble or rotate,
// plus whatever floods the low ground — gas, lava, or nothing at all (the void).
//
// A block is either an annular sector of the floor (so it lines up with the
// flagstone rings) or a free-standing disc. Its top carries the floor texture,
// so a raised block reads as a piece of the ground that has lifted.

import { THREE, Geo, MAT, gfx, lin, glowSprite } from '../core/gfx.js';
import { ARENA_R as R, PIT_DEPTH, ACCENT, RAMP } from '../config.js';
import { G } from '../state.js';
import { TAU, damp, rand, clamp01 } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';

export const STEP_UP = 0.4;      // ledge height entities can walk straight up
const GAS_TOP = 0.95;

function sectorGeo(r0, r1, a0, span, depth, ucx = 0, ucz = 0) {
  const n = Math.max(2, Math.ceil(span / 0.1));
  const P = [], N = [], UV = [];
  const sideGeo = new Geo();
  const pt = (r, a) => [Math.cos(a) * r, Math.sin(a) * r];
  const uv = (x, z) => [0.5 + (x + ucx) / (2 * R), 0.5 - (z + ucz) / (2 * R)];
  const tri = (a, b, c) => { for (const p of [a, b, c]) { P.push(p[0], 0, p[1]); N.push(0, 1, 0); UV.push(...uv(p[0], p[1])); } };
  for (let i = 0; i < n; i++) {
    const aa = a0 + (i / n) * span, ab = a0 + ((i + 1) / n) * span;
    const i0 = pt(r0, aa), i1 = pt(r0, ab), o0 = pt(r1, aa), o1 = pt(r1, ab);
    if (r0 > 0.01) { tri(i0, o1, o0); tri(i0, i1, o1); } else { tri([0, 0], o1, o0); }
    // side walls as quads (two tris each), built with a tiny helper below
    quad(sideGeo, o0, o1, depth);          // outer face
    if (r0 > 0.01) quad(sideGeo, i1, i0, depth); // inner face
  }
  if (span < TAU - 0.01) {
    quad(sideGeo, pt(r0, a0), pt(r1, a0), depth);
    quad(sideGeo, pt(r1, a0 + span), pt(r0, a0 + span), depth);
  }
  const top = new THREE.BufferGeometry();
  top.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  top.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  top.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  return { top, side: sideGeo.build() };
}
// vertical quad from a->b at y=0 down to -depth, shaded darker toward the bottom
function quad(geo, a, b, depth) {
  const ct = lin(0.3), cb = lin(0.03);
  const v = [[a[0], 0, a[1], ct], [b[0], 0, b[1], ct], [b[0], -depth, b[1], cb], [a[0], 0, a[1], ct], [b[0], -depth, b[1], cb], [a[0], -depth, a[1], cb]];
  for (const p of v) { geo.P.push(p[0], p[1], p[2]); geo.N.push(0, 0, 1); geo.C.push(p[3], p[3], p[3]); }
}

function noiseTexture(kind) {
  const S = 512, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  if (kind === 'lava') {
    // cooling crust: black plates over seams that run from ember red through orange to a
    // yellow-white heart. Tileable via wrapped distance.
    const F = ACCENT.fire, LUT = [[0, 0x0a0606], [0.1, 0x1a0806], [0.22, F.ember], [0.42, F.deep], [0.62, F.mid], [0.82, F.core], [1, F.hot]];
    const heat = (v, sh) => {            // one sRGB channel of the heat colour at v
      let i = 1; while (i < LUT.length - 1 && v > LUT[i][0]) i++;
      const a = LUT[i - 1], b = LUT[i], k = clamp01((v - a[0]) / (b[0] - a[0]));
      const ca = (a[1] >> sh) & 255, cb = (b[1] >> sh) & 255;
      return Math.round(ca + (cb - ca) * k);
    };
    const pts = [];
    for (let i = 0; i < 34; i++) pts.push([Math.random() * S, Math.random() * S]);
    const img = g.createImageData(S, S), d = img.data;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let d1 = 1e9, d2 = 1e9;
      for (const p of pts) {
        let dx = Math.abs(x - p[0]), dy = Math.abs(y - p[1]);
        if (dx > S / 2) dx = S - dx; if (dy > S / 2) dy = S - dy;
        const dd = dx * dx + dy * dy;
        if (dd < d1) { d2 = d1; d1 = dd; } else if (dd < d2) d2 = dd;
      }
      const edge = Math.sqrt(d2) - Math.sqrt(d1);          // 0 on a seam
      const seam = 1 - clamp01(edge / 26);
      let v = Math.pow(seam, 2.2) * 1.15 + 0.05 + (Math.random() - 0.5) * 0.05;
      v += clamp01(1 - Math.sqrt(d1) / 60) * 0.06;         // faint warmth in plate centres
      const c = clamp01(v), i = (y * S + x) * 4;
      d[i] = heat(c, 16); d[i + 1] = heat(c, 8); d[i + 2] = heat(c, 0); d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  } else {
    // gas: soft overlapping puffs, tileable by drawing each puff 9 times
    g.clearRect(0, 0, S, S);
    for (let i = 0; i < 70; i++) {
      const x = Math.random() * S, y = Math.random() * S, r = 30 + Math.random() * 80, a = 0.1 + Math.random() * 0.16;
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
        const grd = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        grd.addColorStop(0, `rgba(255,255,255,${a})`); grd.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = grd; g.beginPath(); g.arc(x + ox, y + oy, r, 0, TAU); g.fill();
      }
    }
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export const Terrain = {
  blocks: [],
  base: 0,                 // height of the open pit floor: 0, or -PIT_DEPTH once it has dropped
  mode: 'solid',           // solid | void
  flood: { type: 'none', level: 0, target: 0, t: 0 },
  group: null, lava: null, gas: [], topMat: null,

  init() {
    const A = G.arena;
    this.group = new THREE.Group();
    gfx.scene.add(this.group);
    // tops share the floor texture but not the floor's material (which dims when the floor drops)
    this.topMat = new THREE.MeshToonMaterial({ map: A.floorMat.map, gradientMap: MAT.gradient });
    const lt = noiseTexture('lava'); lt.repeat.set(4, 4);
    const lava = new THREE.Mesh(new THREE.CircleGeometry(R - 0.02, 64), new THREE.MeshBasicMaterial({ map: lt }));
    lava.rotation.x = -Math.PI / 2; lava.position.y = -1; lava.visible = false;
    this.lava = lava; this.lavaTex = lt;
    gfx.scene.add(lava);
    // a faint heat bloom over the whole pit; no depth test, or the raised stones would cut the quad in two
    this.lavaGlow = glowSprite(70, 0, ACCENT.fire.mid); this.lavaGlow.position.set(0, 0.5, 0); this.lavaGlow.visible = false;
    this.lavaGlow.material.depthTest = false;
    gfx.scene.add(this.lavaGlow);
    for (let i = 0; i < 2; i++) {
      const gt = noiseTexture('gas'); gt.repeat.set(2.5 + i, 2.5 + i);
      const m = new THREE.Mesh(new THREE.CircleGeometry(R - 0.02, 64),
        new THREE.MeshBasicMaterial({ map: gt, transparent: true, opacity: 0, depthWrite: false, color: 0xd8d8d8 }));
      m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 7 + i;
      this.gas.push({ m, t: gt });
      gfx.scene.add(m);
    }
  },

  syncTexture() { if (this.topMat) { this.topMat.map = G.arena.floorMat.map; this.topMat.needsUpdate = true; } },

  clear() {
    for (const b of this.blocks) { this.group.remove(b.mesh); b.geo.top.dispose(); b.geo.side.dispose(); }
    this.blocks.length = 0;
    this.base = 0; this.mode = 'solid';
    this.flood.type = 'none'; this.flood.level = 0; this.flood.target = 0;
    if (this.lava) { this.lava.visible = false; this.lavaGlow.visible = false; for (const g of this.gas) g.m.visible = false; }
  },

  // o: { h: starting height, target, depth, speed, spin, crumble, tag }
  addSector(r0, r1, a0, span, o = {}) { return this._add({ kind: 'sector', r0, r1, a0, span }, o); },
  addDisc(x, z, r, o = {}) { return this._add({ kind: 'disc', cx: x, cz: z, r, r0: 0, r1: r, a0: 0, span: TAU }, o); },
  _add(b, o) {
    Object.assign(b, {
      h: o.h ?? 0, target: o.target ?? o.h ?? 0, speed: o.speed ?? 2.2, depth: o.depth ?? 2.2,
      spin: o.spin ?? 0, rot: 0, crumble: !!o.crumble, state: 'idle', timer: 0, tag: o.tag || null,
      active: true, shake: 0, moveA: o.moveA || null, moveB: o.moveB || null, moveT: Math.random() * TAU, moveSpeed: o.moveSpeed ?? 0.5,
      home: o.h ?? 0,
    });
    b.geo = sectorGeo(b.r0, b.r1, b.a0, b.span, b.depth, b.cx || 0, b.cz || 0);
    const grp = new THREE.Group();
    const top = new THREE.Mesh(b.geo.top, this.topMat); top.receiveShadow = true;
    const side = new THREE.Mesh(b.geo.side, MAT.toon); side.castShadow = true; side.receiveShadow = true;
    grp.add(top, side);
    if (b.kind === 'disc') grp.position.set(b.cx, 0, b.cz);
    b.mesh = grp;
    this.group.add(grp);
    this.blocks.push(b);
    this._place(b);
    return b;
  },
  _place(b) {
    const sx = b.shake ? rand(-1, 1) * b.shake : 0, sz = b.shake ? rand(-1, 1) * b.shake : 0;
    if (b.kind === 'disc') b.mesh.position.set(b.cx + sx, b.h + 0.012, b.cz + sz);
    else { b.mesh.position.set(sx, b.h + 0.012, sz); b.mesh.rotation.y = -b.rot; }
    b.mesh.visible = b.active && (b.h > this.base + 0.02);
  },

  contains(b, x, z) {
    if (b.kind === 'disc') { const dx = x - b.cx, dz = z - b.cz; return dx * dx + dz * dz <= b.r * b.r; }
    const r = Math.hypot(x, z);
    if (r < b.r0 || r > b.r1) return false;
    if (b.span >= TAU - 0.01) return true;
    let a = (Math.atan2(z, x) - b.rot - b.a0) % TAU;
    if (a < 0) a += TAU;
    return a <= b.span;
  },
  blockAt(x, z) {
    let best = null;
    for (const b of this.blocks) if (b.active && b.h > this.base + 0.02 && this.contains(b, x, z) && (!best || b.h > best.h)) best = b;
    return best;
  },
  heightAt(x, z) {
    if (this.blocks.length === 0) return this.base;
    const b = this.blockAt(x, z);
    return b ? b.h : this.base;
  },
  // A point on top of block b (used for respawns and for placing things)
  centreOf(b) {
    if (b.kind === 'disc') return { x: b.cx, z: b.cz };
    const a = b.rot + b.a0 + b.span / 2, r = (b.r0 + b.r1) / 2;
    return { x: Math.cos(a) * r, z: Math.sin(a) * r };
  },
  // nearest standing spot to (x,z) that is safe from the current flood / void
  nearestSafe(x, z) {
    let best = null, bd = 1e9;
    for (const b of this.blocks) {
      if (!b.active || b.state !== 'idle' || b.h <= this.base + 0.5 || Math.abs(b.h - b.target) > 0.3) continue;   // skip stones still rising back
      const c = this.centreOf(b), d = Math.hypot(c.x - x, c.z - z);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  },

  // Flood control. type: 'gas' | 'lava' | 'none'
  setFlood(type, target) {
    const f = this.flood;
    if (type !== 'none' && f.type !== type) { f.type = type; f.level = 0; }
    f.target = target;
  },
  dangerAt(x, z, y) {
    const f = this.flood;
    if (f.type === 'none' || f.level < 0.55) return null;
    if (f.type === 'gas') return y < GAS_TOP * f.level - 0.25 ? 'gas' : null;
    if (f.type === 'lava') return y < 0.3 && this.heightAt(x, z) < 0.3 ? 'lava' : null;
    return null;
  },

  dropFloor(on) {
    this.mode = on ? 'void' : 'solid';
    this.base = on ? -PIT_DEPTH : 0;
    G.arena.setFloor(on);
  },

  // Move an entity that is standing on a rotating / travelling block along with it.
  carry(ent, dt) {
    const b = ent.onBlock;
    if (!b || !b.active) return;
    if (b.spin) {
      const a = b.spin * dt, c = Math.cos(a), s = Math.sin(a);
      const x = ent.x * c - ent.z * s, z = ent.x * s + ent.z * c;
      ent.x = x; ent.z = z;
      if (ent.facing !== undefined) ent.facing += a;
    }
    if (b.vx || b.vz) { ent.x += b.vx * dt; ent.z += b.vz * dt; }
  },

  update(dt) {
    const f = this.flood, t = G.time;
    for (const b of this.blocks) {
      if (b.spin) b.rot += b.spin * dt;
      b.vx = b.vz = 0;
      if (b.moveA) { // travelling disc
        b.moveT += dt * b.moveSpeed;
        const k = 0.5 - 0.5 * Math.cos(b.moveT), ox = b.cx, oz = b.cz;
        b.cx = b.moveA[0] + (b.moveB[0] - b.moveA[0]) * k; b.cz = b.moveA[1] + (b.moveB[1] - b.moveA[1]) * k;
        if (dt > 0) { b.vx = (b.cx - ox) / dt; b.vz = (b.cz - oz) / dt; }
      }
      // crumble cycle: warn -> fall -> wait -> return
      if (b.state === 'warn') {
        b.timer -= dt; b.shake = 0.05;
        if (b.timer <= 0) { b.state = 'falling'; b.target = this.base - 3; b.speed = 14; b.shake = 0; Audio.play('rumble'); const c = this.centreOf(b); FX.debris(c.x, b.h, c.z, 10); }
      } else if (b.state === 'falling') {
        if (b.h <= this.base - 2.5) { b.state = 'gone'; b.timer = b.respawn ?? 4.5; b.active = false; }
      } else if (b.state === 'gone') {
        b.timer -= dt;
        if (b.timer <= 0 && b.respawn !== -1) { b.state = 'idle'; b.active = true; b.h = this.base + 0.03; b.target = b.home; b.speed = 4; }
      }
      if (b.h !== b.target) {
        const d = b.target - b.h, st = b.speed * dt;
        b.h = Math.abs(d) <= st ? b.target : b.h + Math.sign(d) * st;
      }
      this._place(b);
    }
    // flood level + visuals
    if (f.type !== 'none') {
      f.level = damp(f.level, f.target, f.target > f.level ? 1.3 : 2.2, dt);
      f.t += dt;
      if (f.type === 'lava') {
        this.lava.visible = f.level > 0.01;
        this.lava.position.y = 0.267 * (f.level - 0.55);          // surfaces exactly where it starts to burn (dangerAt)
        this.lavaTex.offset.set(t * 0.012, t * 0.008);
        const pulse = 0.82 + Math.sin(t * 2.1) * 0.1 + Math.sin(t * 5.3) * 0.05;
        this.lava.material.color.setScalar(pulse);
        const risen = clamp01(this.lava.position.y / 0.12);      // nothing glows or bubbles before the lava breaks the surface
        this.lavaGlow.visible = true; this.lavaGlow.material.opacity = 0.07 * risen;
        if (risen > 0.1 && Math.random() < dt * 10) { // bubbling
          const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * (R - 1), x = Math.cos(a) * r, z = Math.sin(a) * r;
          if (this.heightAt(x, z) < 0.3) {   // a gout of fire where a bubble bursts
            FX.burst(x, 0.2, z, { n: 3, speed: 1.2, up: 5, size: 0.14, life: 0.6, grav: 12, ramp: RAMP.fire });
            FX.flame(x, this.lava.position.y + 0.02, z, rand(0.5, 1.0), rand(0.5, 0.9));
          }
        }
      } else if (f.type === 'gas') {
        this.gas.forEach((g, i) => {
          g.m.visible = f.level > 0.01;
          g.m.position.y = 0.1 + f.level * (GAS_TOP - 0.1) - i * 0.18;
          g.m.material.opacity = (i ? 0.5 : 0.62) * clamp01(f.level * 1.2);
          g.t.offset.set(t * (i ? -0.02 : 0.016), t * (i ? 0.012 : 0.021));
        });
        if (f.level > 0.3 && Math.random() < dt * 14) { // wisps
          const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * (R - 1), x = Math.cos(a) * r, z = Math.sin(a) * r;
          if (this.heightAt(x, z) < 0.3) FX.spawn(x, 0.6, z, rand(-0.4, 0.4), rand(0.5, 1.3), rand(-0.4, 0.4), 1.4, 0.28, 0.8, -0.4);
        }
      }
      if (f.target === 0 && f.level < 0.01) { f.type = 'none'; f.level = 0; this.lava.visible = false; this.lavaGlow.visible = false; for (const g of this.gas) g.m.visible = false; }
    }
  },

  // A block starts to give way (called when stepped on, or by the round director).
  crumbleBlock(b, delay = 1.1, respawn = 4.5) {
    if (b.state !== 'idle') return;
    b.state = 'warn'; b.timer = delay; b.respawn = respawn;
    Audio.play('thunk');
  },
  raise(b, h, speed = 2.2) { b.target = h; b.home = h; b.speed = speed; b.active = true; if (b.state === 'gone') b.state = 'idle'; },
};
