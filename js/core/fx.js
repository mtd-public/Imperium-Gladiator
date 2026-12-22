// Visual effects: chunky particles, slash crescents, shock rings, ground
// telegraphs, floating damage numbers, hit-stop and shake.

import { THREE, gfx, MAT, lin, addShake, worldToScreen } from './gfx.js';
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
};
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

const slashes = [], rings = [], teles = [], floaters = [];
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
    teleGroup = new THREE.Group();
    gfx.scene.add(teleGroup);
    floatLayer = document.getElementById('floaters');
    flashEl = document.getElementById('flash');
    FX.ready = true;
  },

  // ---- particles ----
  spawn(x, y, z, vx, vy, vz, life, size, grey = 1, grav = 22, floorY = 0) {
    if (P.n >= MAXP) return;
    const i = P.n++;
    P.x[i] = x; P.y[i] = y; P.z[i] = z; P.vx[i] = vx; P.vy[i] = vy; P.vz[i] = vz;
    P.life[i] = P.max[i] = life; P.size[i] = size; P.grey[i] = grey; P.grav[i] = grav;
    P.spin[i] = rand(-9, 9); P.floorY[i] = floorY;
  },
  // radial burst. o: {n, speed, up, size, life, grey, grav, dirX, dirZ, cone}
  burst(x, y, z, o = {}) {
    const n = o.n ?? 10, sp = o.speed ?? 5, up = o.up ?? 4, size = o.size ?? 0.12, life = o.life ?? 0.5;
    const grey = o.grey ?? 1, grav = o.grav ?? 22;
    const base = o.dirX !== undefined ? Math.atan2(o.dirZ, o.dirX) : 0, cone = o.dirX !== undefined ? (o.cone ?? 0.9) : Math.PI;
    for (let i = 0; i < n; i++) {
      const a = base + rand(-cone, cone), s = sp * rand(0.35, 1);
      FX.spawn(x, y, z, Math.cos(a) * s, up * rand(0.3, 1), Math.sin(a) * s, life * rand(0.6, 1.2), size * rand(0.6, 1.4), Array.isArray(grey) ? rand(grey[0], grey[1]) : grey, grav, o.floorY ?? 0);
    }
  },
  blood(x, y, z, dirX = 0, dirZ = 0, n = 9) {
    const d = Math.hypot(dirX, dirZ) > 0.01;
    FX.burst(x, y, z, { n, speed: 6, up: 4.5, size: 0.13, life: 0.55, grey: [0.0, 0.07], dirX: d ? dirX : undefined, dirZ, cone: 0.8 });
    FX.burst(x, y, z, { n: Math.ceil(n / 3), speed: 4, up: 3, size: 0.08, life: 0.4, grey: 1 });
  },
  sparks(x, y, z, n = 8, dirX, dirZ) {
    FX.burst(x, y, z, { n, speed: 9, up: 5, size: 0.07, life: 0.32, grey: 1, grav: 26, dirX, dirZ, cone: 1.1 });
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
    r.mesh.position.set(x, (o.y ?? 0) + 0.05, z);
    r.mesh.visible = true;
    return r;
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

  flash(a = 0.5) {
    if (!flashEl) return;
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
      }
      const k = P.life[w] / P.max[w];
      const s = P.size[w] * Math.min(1, k * 2.2);
      const rot = P.spin[w] * P.life[w];
      _m.compose(_p.set(P.x[w], P.y[w], P.z[w]), _q.setFromEuler(_e.set(rot, rot * 0.7, rot * 1.3)), _s.set(s, s, s));
      P.mesh.setMatrixAt(w, _m);
      const g = lin(Math.min(1, P.grey[w]));
      _c.setRGB(g, g, g);
      P.mesh.setColorAt(w, _c);
      w++;
    }
    P.n = w;
    P.mesh.count = w;
    P.mesh.instanceMatrix.needsUpdate = true;
    if (P.mesh.instanceColor) P.mesh.instanceColor.needsUpdate = true;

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

  reset() {
    P.n = 0; P.mesh.count = 0;
    for (const s of slashes) { s.t = 0; s.mesh.visible = false; }
    for (const r of rings) { r.t = 0; r.mesh.visible = false; }
    for (const t of teles) t.cancel();
    for (const f of floaters) { f.t = 0; f.el.style.display = 'none'; }
  },
};

const RING_GEO = (() => { const g = new THREE.RingGeometry(0.9, 1, 48); g.rotateX(-Math.PI / 2); return g; })();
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
