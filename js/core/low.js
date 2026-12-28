// The low twin of every model. Whatever Geo (gfx.js) is told to build, it tells to this one as well, and here the same part
// is made of as few triangles as a console of 1996 could have spared for it: a limb of six sides with a ring where it bends,
// a drum of eight, a skull of forty faces. The shading is smooth over all of it, and instead of drawn detail it wears small
// tiles of paint (texels.js), so every corner also knows where on such a tile it lies.
//
// Both twins lie in one and the same geometry, one after the other, and only one of them is drawn: which one is a matter of
// a draw range (Twins). So the look can change at any moment, in the middle of a fight, and nothing has to be built again.

import * as THREE from '../../vendor/three.module.min.js';
import { layerOf, tilesOf } from './texels.js';

const TAU = Math.PI * 2, ZERO = [0, 0, 0], ONE = [1, 1, 1];
// How many sides something round is worth, by its radius in metres.
const sidesFor = (r) => (r < 0.03 ? 3 : r < 0.065 ? 4 : r < 0.12 ? 5 : r < 0.42 ? 6 : r < 1.3 ? 8 : r < 3 ? 10 : r < 7 ? 12 : r < 16 ? 18 : 28);
const few = (given, r) => Math.max(3, Math.min(given, sidesFor(Math.abs(r))));

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _v = new THREE.Vector3(), _nm = new THREE.Matrix3();
const _Y = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3(), _q2 = new THREE.Quaternion();
const extruded = new Map();

export class Low {
  // lin, tint, dye: the colour helpers of gfx.js (which reads this file, so that it cannot be read from here)
  constructor(help) {
    this.H = help; this.P = []; this.N = []; this.C = []; this.S = []; this.D = []; this.X = []; this.G = []; this.W = [];
    this.parent = null; this.bone = 0; this.smooth = false; this.marks = [];
    this.least = 0;                                                    // what is smaller than this, and does not shine, is left away
  }
  get n() { return this.P.length / 3; }

  // One part. T: { p, n, uv }: loose triangles, n the smooth normals (or null: flat), uv in metres (or null: laid on from six sides).
  // Everything is already as large as it will be; o only places and paints it.
  put(T, o) {
    const H = this.H, p = o.p || ZERO, r = o.r;
    _m.compose(_p.set(p[0], p[1], p[2]), o.q ? _q.copy(o.q) : r ? _q.setFromEuler(_e.set(r[0], r[1], r[2], 'YXZ')) : _q.identity(), _s.set(1, 1, 1));
    let k = 1;
    if (this.parent) { _m.premultiply(this.parent); k = Math.cbrt(Math.abs(this.parent.determinant())) || 1; }
    _nm.getNormalMatrix(_m);
    const { P, N, C, S, D, X, G, W } = this, q = T.p, n = q.length / 3, sm = (o.sm ?? this.smooth) || T.round ? 1 : 0;
    const v = o.v ?? 0.5, acc = o.c !== undefined, grad = Array.isArray(acc ? o.c : v), dye = H.dyeOf(o, Array.isArray(v) ? (v[0] + v[1]) / 2 : typeof v === 'number' ? v : 0.5), layer = H.layerFor(o, dye), gloss = H.glossOf(o, v) * 255;
    if (this.least && !acc && (Array.isArray(v) ? v[1] : v) <= 1) { let a = 0; for (let k = 0; k < 3; k++) { let lo = 1e9, hi = -1e9; for (let i = k; i < q.length; i += 3) { lo = Math.min(lo, q[i]); hi = Math.max(hi, q[i]); } a = Math.max(a, hi - lo); } if (a < this.least) return; }
    let y0 = 1e9, y1 = -1e9;
    if (grad) for (let i = 1; i < q.length; i += 3) { if (q[i] < y0) y0 = q[i]; if (q[i] > y1) y1 = q[i]; }
    const e = -(o.e ?? 1), ca = acc ? H.tint(grad ? o.c[0] : o.c) : null, cb = acc && grad ? H.tint(o.c[1]) : ca, c0 = acc || grad ? 0 : H.lin(v), bn = o.bone ?? this.bone;
    for (let i = 0; i < n; i++) {
      const a = i * 3, t = grad ? (q[a + 1] - y0) / Math.max(1e-6, y1 - y0) : 0;
      _v.set(q[a], q[a + 1], q[a + 2]).applyMatrix4(_m); P.push(_v.x, _v.y, _v.z);
      if (o.bw) { const w = o.bw(_v.x, _v.y, _v.z); W.push(w[0], w[1], w[2]); } else W.push(bn, bn, 0);
      if (T.n) { _v.set(T.n[a], T.n[a + 1], T.n[a + 2]).applyMatrix3(_nm).normalize(); N.push(_v.x, _v.y, _v.z); } else N.push(0, 1, 0);
      if (acc) { C.push((ca.r + (cb.r - ca.r) * t) * e, (ca.g + (cb.g - ca.g) * t) * e, (ca.b + (cb.b - ca.b) * t) * e); S.push(2); }
      else { C.push(grad ? H.lin(v[0] + (v[1] - v[0]) * t) : c0, T.uv ? T.uv[i * 2] * k : NaN, T.uv ? T.uv[i * 2 + 1] * k : 0); S.push(T.n && sm ? 1 : 0); }
      D.push(dye); X.push(layer); G.push(gloss);
    }
  }
  // Metres round something of that circumference, stretched or squeezed so that its tiles meet where it closes.
  girth(c, o) { const per = tilesOf(this.H.layerFor(o, this.H.dyeOf(o, 0.5))); return Math.max(1, Math.round(c * per)) / per; }

  box(w, h, d, o = {}) {
    const s = scale(o), x = w * s[0] / 2, y = h * s[1] / 2, z = d * s[2] / 2, p = [], uv = [];
    const face = (a, b, c, e, U, V) => { p.push(...a, ...b, ...c, ...a, ...c, ...e); uv.push(-U, -V, U, -V, U, V, -U, -V, U, V, -U, V); };
    face([-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z], x, y); face([x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z], x, y);
    face([x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z], z, y); face([-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z], z, y);
    face([-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z], x, z); face([-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z], x, z);
    this.put({ p, n: null, uv }, o);
  }
  drum(rt, rb, h, seg, o, caps) {
    const s = scale(o), H = h * s[1], big = Math.max(Math.abs(rt), Math.abs(rb)) * Math.max(Math.abs(s[0]), Math.abs(s[2])), n = Math.max(3, seg <= 5 ? Math.min(seg, sidesFor(big) + 1) : few(seg, big)), p = [], nr = [], uv = [];
    const w = this.girth(TAU * (Math.abs(rt) + Math.abs(rb)) / 2 * (Math.abs(s[0]) + Math.abs(s[2])) / 2, o), slope = (rb - rt) / (h || 1e-6);
    const at = (r, y, j) => { const a = (j / n) * TAU; return [Math.sin(a) * r * s[0], y, Math.cos(a) * r * s[2]]; }, out = (j) => { const a = (j / n) * TAU; _v.set(Math.sin(a) / s[0], slope / s[1], Math.cos(a) / s[2]).normalize(); return [_v.x, _v.y, _v.z]; };
    for (let j = 0; j < n; j++) {
      const a = at(rb, -H / 2, j), b = at(rb, -H / 2, j + 1), c = at(rt, H / 2, j + 1), d = at(rt, H / 2, j), na = out(j), nb = out(j + 1), u0 = (j / n) * w, u1 = ((j + 1) / n) * w;
      if (rb) { p.push(...a, ...b, ...c); nr.push(...na, ...nb, ...nb); uv.push(u0, 0, u1, 0, u1, H); }
      if (rt) { p.push(...a, ...c, ...d); nr.push(...na, ...nb, ...na); uv.push(u0, 0, u1, H, u0, H); }
      if (!caps) continue;
      for (const [r, y, up] of [[rt, H / 2, 1], [rb, -H / 2, -1]]) if (Math.abs(r) > 1e-4) {
        const e = at(r, y, j), f = at(r, y, j + 1), [g, i] = up > 0 ? [e, f] : [f, e];
        p.push(0, y, 0, ...g, ...i); nr.push(0, up, 0, 0, up, 0, 0, up, 0); uv.push(0, 0, g[0], g[2], i[0], i[2]);
      }
    }
    this.put({ p, n: nr, uv, round: n > 4 }, o);
  }
  cyl(rt, rb, h, seg = 8, o = {}) { this.drum(rt, rb, h, seg, o, true); }
  tube(rt, rb, h, seg = 8, o = {}) { this.drum(rt, rb, h, seg, o, false); }
  cone(r, h, seg = 6, o = {}) { this.drum(0, r, h, seg, o, true); }
  sph(r, ws = 8, hs = 6, o = {}) {
    const s = scale(o), big = r * (s[0] + s[1] + s[2]) / 3, n = big < 0.045 ? 4 : few(ws, big), m = Math.min(hs, big < 0.045 ? 2 : big < 0.16 ? 3 : big < 0.7 ? 4 : 5), p = [], nr = [], uv = [], w = this.girth(TAU * r * (s[0] + s[2]) / 2 * 0.8, o);
    const at = (i, j) => { const t = (i / m) * Math.PI, a = (j / n) * TAU; return [Math.sin(t) * Math.sin(a), Math.cos(t), Math.sin(t) * Math.cos(a)]; };
    const put = (i, j) => { const q = at(i, j); p.push(q[0] * r * s[0], q[1] * r * s[1], q[2] * r * s[2]); _v.set(q[0] / s[0], q[1] / s[1], q[2] / s[2]).normalize(); nr.push(_v.x, _v.y, _v.z); uv.push(((j + (i === 0 || i === m ? 0.5 : 0)) / n) * w, (1 - i / m) * Math.PI * r * s[1]); };
    for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) { if (i) { put(i, j); put(i + 1, j); put(i, j + 1); } if (i < m - 1) { put(i, j + 1); put(i + 1, j); put(i + 1, j + 1); } }
    this.put({ p, n: nr, uv, round: true }, o);
  }
  solid(g, r, o) {                                                    // one of the regular solids
    const s = scale(o), a = g.attributes.position.array, p = [], n = [];
    for (let i = 0; i < a.length; i += 3) { const l = Math.hypot(a[i], a[i + 1], a[i + 2]) || 1; p.push(a[i] * s[0], a[i + 1] * s[1], a[i + 2] * s[2]); _v.set(a[i] / l / s[0], a[i + 1] / l / s[1], a[i + 2] / l / s[2]).normalize(); n.push(_v.x, _v.y, _v.z); }
    this.put({ p, n, uv: null }, o);
  }
  ico(r, detail = 0, o = {}) { this.solid(kept(`i${r}`, () => new THREE.IcosahedronGeometry(r, 0)), r, o); }
  octa(r, o = {}) { this.solid(kept(`o${r}`, () => new THREE.OctahedronGeometry(r, 0)), r, o); }
  torus(r, tube, rs = 6, ts = 16, o = {}, arc = TAU) {
    const s = scale(o), k = (Math.abs(s[0]) + Math.abs(s[1])) / 2, R = r * k, a = Math.min(rs, tube * k < 0.05 ? 3 : tube * k < 0.35 ? 4 : 6), b = Math.max(3, Math.min(ts, Math.ceil((R < 0.12 ? 6 : R < 0.5 ? 8 : R < 1.5 ? 12 : R < 4 ? 16 : R < 12 ? 22 : 32) * arc / TAU))), p = [], nr = [], uv = [], w = this.girth(arc * R, o);
    const put = (i, j) => { const u = (j / b) * arc, v = (i / a) * TAU, c = r + tube * Math.cos(v); p.push(c * Math.cos(u) * s[0], c * Math.sin(u) * s[1], tube * Math.sin(v) * s[2]); _v.set(Math.cos(v) * Math.cos(u) / s[0], Math.cos(v) * Math.sin(u) / s[1], Math.sin(v) / s[2]).normalize(); nr.push(_v.x, _v.y, _v.z); uv.push((i / a) * TAU * tube, (j / b) * w); };
    for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) { put(i, j); put(i, j + 1); put(i + 1, j); put(i + 1, j); put(i, j + 1); put(i + 1, j + 1); }
    this.put({ p, n: nr, uv, round: true }, o);
  }
  seg(a, b, r0, r1 = r0, sides = 6, o = {}) {
    const O = this.along(a, b, o); if (sides <= 4) this.drum(r1, r0, O.len, sides, O, true); else this.cyl(r1, r0, O.len, sides, O);
  }
  beam(a, b, w, h, o = {}) { const O = this.along(a, b, o); this.box(w, O.len, h, O); }
  along(a, b, o) {
    _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = _d.length() || 1e-4;
    _q2.setFromUnitVectors(_Y, _d.multiplyScalar(1 / len));
    return { ...o, r: undefined, s: undefined, p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], q: _q2.clone(), len };
  }

  sweep(pts, radius, o = {}) {
    const n = pts.length; if (n < 2) return;
    const H = this.H, fn = (q, d) => (typeof q === 'function' ? q : () => q ?? d), rf = fn(radius), qf = fn(o.sq, 1), ff = typeof o.flat === 'function' ? o.flat : () => o.flat || null, v = o.v ?? 0.5, vf = typeof v === 'function' ? v : Array.isArray(v) ? (t) => v[0] + (v[1] - v[0]) * t : () => v;
    const T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), R = [];
    for (let i = 0; i < n; i++) {                                     // the frame at every ring, carried along so that it never twists
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], t = i / (n - 1);
      T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      if (i === 0) { const up = o.up || (Math.abs(T.y) > 0.9 ? [1, 0, 0] : [0, 1, 0]); N.set(up[0], up[1], up[2]); }
      N.addScaledVector(T, -N.dot(T)); if (N.lengthSq() < 1e-8) N.set(T.y, T.z, T.x).addScaledVector(T, -(T.x * T.y + T.y * T.z + T.z * T.x)); N.normalize(); B.crossVectors(T, N);
      const f = ff(t, i) || ONE, w = o.bones ? o.bones(t, i) : (o.bone ?? this.bone);
      R.push({ i, t, c: pts[i], r: rf(t, i), fa: f[0], fb: f[1], sq: qf(t, i), T: T.toArray(), N: N.toArray(), B: B.toArray(), w: typeof w === 'number' ? [w, w, 0] : w, g: o.band ? o.band(Math.min(i, n - 2)) : vf(t, i), at: 0 });
    }
    for (let i = 1; i < n; i++) R[i].at = R[i - 1].at + Math.hypot(...pts[i].map((q, k) => q - pts[i - 1][k]));
    // Only the rings that say something: those between two others are left out while a straight line comes close enough.
    const keep = [0], share = (w, b) => (w[0] === b ? 1 - w[2] : 0) + (w[1] === b ? w[2] : 0), slack = o.tol ?? 0.2;
    const near = (a, b) => {
      const A = R[a], Z = R[b], L = Z.at - A.at || 1;
      for (let i = a + 1; i < b; i++) {
        const q = R[i], u = (q.at - A.at) / L, r = Math.max(q.r * Math.max(q.fa, q.fb), 0.012);
        if (Math.hypot(A.c[0] + (Z.c[0] - A.c[0]) * u - q.c[0], A.c[1] + (Z.c[1] - A.c[1]) * u - q.c[1], A.c[2] + (Z.c[2] - A.c[2]) * u - q.c[2]) > r * slack * 1.3) return false;
        if (Math.abs(A.r * A.fa + (Z.r * Z.fa - A.r * A.fa) * u - q.r * q.fa) > r * slack || Math.abs(A.r * A.fb + (Z.r * Z.fb - A.r * A.fb) * u - q.r * q.fb) > r * slack) return false;
        for (const k of q.w.slice(0, 2)) if (Math.abs(share(A.w, k) + (share(Z.w, k) - share(A.w, k)) * u - share(q.w, k)) > 0.36) return false;
      }
      return true;
    };
    for (let a = 0; a < n - 1;) { let b = a + 1; while (b < n - 1 && near(a, b + 1)) b++; keep.push(b); a = b; }
    const K = keep.map((i) => R[i]), mean = K.reduce((s, q) => s + q.r * (q.fa + q.fb) / 2, 0) / K.length, most = K.reduce((s, q) => Math.max(s, q.r * Math.max(q.fa, q.fb)), 0), given = o.sides ?? 6, m = given <= 4 ? given : Math.max(4, few(given, most)), per = this.girth(TAU * mean, o);
    // a grey for each ring that stands for all of those left out round it
    K.forEach((q, j) => { const a = j ? (keep[j - 1] + keep[j]) >> 1 : 0, b = j < K.length - 1 ? (keep[j] + keep[j + 1]) >> 1 : n - 1; let s = 0; for (let i = a; i <= b; i++) s += R[i].g; q.gg = s / (b - a + 1); });
    const acc = o.c !== undefined, ca = acc ? H.tint(Array.isArray(o.c) ? o.c[0] : o.c) : null, cb = acc ? H.tint(Array.isArray(o.c) ? o.c[1] : o.c) : null, sm = (o.sm ?? this.smooth) || m > 4 ? 1 : 0;
    const nm = this.parent ? new THREE.Matrix3().getNormalMatrix(this.parent) : null, big = this.parent ? Math.cbrt(Math.abs(this.parent.determinant())) || 1 : 1, gloss = H.glossOf(o, vf(0.5, n >> 1)) * 255;
    const phase = o.phase || 0, ring = K.map((q) => {
      const P = [], M = [];
      for (let j = 0; j < m; j++) {
        const a = ((j + phase) / m) * TAU, c0 = Math.cos(a), s0 = Math.sin(a), pw = (x, k) => Math.sign(x) * Math.pow(Math.abs(x), k), c = (q.sq === 1 ? c0 : pw(c0, q.sq)) * q.r * q.fa, s = (q.sq === 1 ? s0 : pw(s0, q.sq)) * q.r * q.fb, e = (q.sq === 1 ? c0 : pw(c0, 2 - q.sq)) / q.fa, f = (q.sq === 1 ? s0 : pw(s0, 2 - q.sq)) / q.fb;
        _v.set(q.c[0] + q.N[0] * c + q.B[0] * s, q.c[1] + q.N[1] * c + q.B[1] * s, q.c[2] + q.N[2] * c + q.B[2] * s); if (this.parent) _v.applyMatrix4(this.parent); P.push([_v.x, _v.y, _v.z]);
        _v.set(q.N[0] * e + q.B[0] * f, q.N[1] * e + q.B[1] * f, q.N[2] * e + q.B[2] * f); if (nm) _v.applyMatrix3(nm); _v.normalize(); M.push([_v.x, _v.y, _v.z]);
      }
      _v.set(...q.c); if (this.parent) _v.applyMatrix4(this.parent); const c = [_v.x, _v.y, _v.z]; _v.set(...q.T); if (nm) _v.applyMatrix3(nm).normalize();
      return { P, M, c, T: [_v.x, _v.y, _v.z] };
    });
    let dye = 0, layer = 0;
    const one = (i, x, nr, u, w, flat) => {
      const q = K[i]; this.P.push(...x); this.N.push(...nr); this.W.push(q.w[0], q.w[1], q.w[2]); this.D.push(dye); this.X.push(layer); this.G.push(gloss);
      if (acc) { this.C.push(-(ca.r + (cb.r - ca.r) * q.t), -(ca.g + (cb.g - ca.g) * q.t), -(ca.b + (cb.b - ca.b) * q.t)); this.S.push(2); } else { this.C.push(H.lin(q.gg), u * big, w * big); this.S.push(flat || !sm ? 0 : 1); }
    };
    const paint = (i) => { const q = K[i]; dye = H.dyeOf(o, q.g, Math.min(q.i, n - 2)); layer = H.layerFor(o, dye); };
    for (let i = 0; i < K.length - 1; i++) {
      paint(i); const a = ring[i], b = ring[i + 1], v0 = K[i].at, v1 = K[i + 1].at;
      for (let j = 0; j < m; j++) {
        const k = (j + 1) % m, u0 = (j / m) * per, u1 = ((j + 1) / m) * per;
        if (K[i].r > 1e-3) { one(i, a.P[j], a.M[j], u0, v0); one(i, a.P[k], a.M[k], u1, v0); one(i + 1, b.P[k], b.M[k], u1, v1); }
        if (K[i + 1].r > 1e-3) { one(i, a.P[j], a.M[j], u0, v0); one(i + 1, b.P[k], b.M[k], u1, v1); one(i + 1, b.P[j], b.M[j], u0, v1); }
      }
    }
    for (const [on, i, up] of [[o.capA, 0, -1], [o.capB, K.length - 1, 1]]) if (on) {
      paint(i); const a = ring[i], nr = a.T.map((q) => q * up), r = K[i].r;
      for (let j = 0; j < m; j++) { const k = (j + 1) % m, [x, y] = up < 0 ? [k, j] : [j, k], A = (q) => ((q + phase) / m) * TAU; one(i, a.c, nr, 0, 0, true); one(i, a.P[x], nr, Math.cos(A(x)) * r, Math.sin(A(x)) * r, true); one(i, a.P[y], nr, Math.cos(A(y)) * r, Math.sin(A(y)) * r, true); }
    }
  }
  loft(keys, o = {}) {
    const m = keys.length - 1, n = o.n ?? m * 3 + 1, pts = [], rr = [], fl = [], cr = (a, b, c, d, u) => 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u), K = (j, q) => { const v = keys[Math.max(0, Math.min(m, j))][q]; return v === undefined ? 1 : v; };
    for (let i = 0; i < n; i++) { const f = (i / (n - 1)) * m, k = Math.min(m - 1, Math.floor(f)), u = f - k, v = (q) => cr(K(k - 1, q), K(k, q), K(k + 1, q), K(k + 2, q), u); pts.push([v(0), v(1), v(2)]); rr.push(Math.max(0.0015, v(3))); fl.push([Math.max(0.02, v(4)), Math.max(0.02, v(5))]); }
    const sub = { ...o, flat: (t, i) => fl[i] }; if (o.bones) sub.bones = (t, i) => o.bones(pts[i], t);
    this.sweep(pts, (t, i) => rr[i], sub);
  }
  // A sculpted form: fewer meridians, and of its rings only those that a straight line between two others would miss.
  shell(fn, us, na, o = {}) {
    const s = scale(o), at = (u, a) => { const q = fn(u, a); return [q[0] * s[0], q[1] * s[1], q[2] * s[2]]; };
    let big = 0; { const q = us.map((u) => at(u, 0)), w = us.map((u) => at(u, Math.PI)); q.forEach((a, i) => { big = Math.max(big, Math.hypot(a[0] - w[i][0], a[1] - w[i][1], a[2] - w[i][2]) / 2); }); }
    const m = Math.max(4, Math.min(na, o.low ?? few(na, big) + (big > 0.12 ? 2 : 0))), rings = us.map((u) => Array.from({ length: m }, (_, j) => at(u, (j / m) * TAU)));
    const keep = [0], slack = big * (o.tol ?? 0.09), L = us.length, near = (a, b) => { for (let i = a + 1; i < b; i++) { const u = (us[i] - us[a]) / (us[b] - us[a] || 1); let off = 0; for (let j = 0; j < m; j++) { const A = rings[a][j], Z = rings[b][j], q = rings[i][j]; off = Math.max(off, Math.hypot(A[0] + (Z[0] - A[0]) * u - q[0], A[1] + (Z[1] - A[1]) * u - q[1], A[2] + (Z[2] - A[2]) * u - q[2])); } if (off > slack) return false; } return true; };
    for (let a = 0; a < L - 1;) { let b = a + 1; while (b < L - 1 && near(a, b + 1)) b++; keep.push(b); a = b; }
    const V = [], I = [], len = [0], K = keep.map((i) => rings[i]), w = this.girth(TAU * big * 0.85, o);
    K.forEach((r, i) => { for (const q of r) V.push(...q); if (i) len.push(len[i - 1] + r.reduce((t, q, j) => t + Math.hypot(q[0] - K[i - 1][j][0], q[1] - K[i - 1][j][1], q[2] - K[i - 1][j][2]), 0) / m); });
    const p = [], n = [], uv = [], acc = new Float32Array(V.length), tri = (a, b, c) => I.push(a, b, c);
    for (let i = 0; i < K.length - 1; i++) for (let j = 0; j < m; j++) { const k = (j + 1) % m, a = i * m + j, b = i * m + k; tri(a, b, b + m); tri(a, b + m, a + m); }
    const g = new Map();                                              // corners that lie in one place (a pole) share a normal
    const key = (i) => { const k = `${V[i * 3].toFixed(4)},${V[i * 3 + 1].toFixed(4)},${V[i * 3 + 2].toFixed(4)}`; if (!g.has(k)) g.set(k, i); return g.get(k); }, home = Array.from({ length: V.length / 3 }, (_, i) => key(i));
    for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [I[t], I[t + 1], I[t + 2]].map((q) => q * 3), x = [0, 1, 2].map((q) => V[b + q] - V[a + q]), y = [0, 1, 2].map((q) => V[c + q] - V[a + q]), f = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; for (const q of [I[t], I[t + 1], I[t + 2]]) for (let e = 0; e < 3; e++) acc[home[q] * 3 + e] += f[e]; }
    for (let t = 0; t < I.length; t++) { const q = I[t], h = home[q] * 3, l = Math.hypot(acc[h], acc[h + 1], acc[h + 2]) || 1, row = (q / m) | 0, col = q % m, tr = t % 6, wrap = (tr === 1 || tr === 2 || tr === 4) ? 1 : 0, j = ((t / 6) | 0) % m; p.push(V[q * 3], V[q * 3 + 1], V[q * 3 + 2]); n.push(acc[h] / l, acc[h + 1] / l, acc[h + 2] / l); uv.push(((wrap ? j + 1 : col) / m) * w, len[row]); }
    this.put({ p, n, uv, round: true }, o);
  }
  // A mark drawn on such a form keeps to the form as it was meant, a hair above the few faces that are left of it.
  ribbon(fn, path, half, o = {}) { this.H.ribbon(this, fn, path, half, { ...o, n: Math.max(3, Math.ceil((o.n ?? 12) * 0.5)), across: 1, lift: (o.lift ?? 0.006) + 0.004 }); }
  extrude(shape, depth, o = {}, key) {
    const make = () => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 3 });
    let g = key && extruded.get(key + depth); if (!g) { g = make(); if (key) extruded.set(key + depth, g); }
    this.add(g, o);
  }
  add(g, o = {}) {
    const s = scale(o), G = g.index ? g.toNonIndexed() : g, a = G.attributes.position.array, b = G.attributes.normal && G.attributes.normal.array, p = new Array(a.length), n = b ? new Array(a.length) : null;
    for (let i = 0; i < a.length; i += 3) { p[i] = a[i] * s[0]; p[i + 1] = a[i + 1] * s[1]; p[i + 2] = a[i + 2] * s[2]; if (n) { _v.set(b[i] / s[0], b[i + 1] / s[1], b[i + 2] / s[2]).normalize(); n[i] = _v.x; n[i + 1] = _v.y; n[i + 2] = _v.z; } }
    this.put({ p, n, uv: null }, o);
  }

  // ---- what is done to parts that are there already. Their places are told in corners of the other twin.
  here(i, full) { if (i >= full) return this.n; let k = 0; for (const [a, b] of this.marks) { if (a > i) break; k = b; if (a === i) break; } return k; }
  paint(fn, from, to, dyeId, full) {
    const P = this.P, a = this.here(from, full), b = this.here(to, full);
    for (let i = a; i < b; i += 3) {
      const q = i * 3, ux = P[q + 3] - P[q], uy = P[q + 4] - P[q + 1], uz = P[q + 5] - P[q + 2], vx = P[q + 6] - P[q], vy = P[q + 7] - P[q + 1], vz = P[q + 8] - P[q + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1;
      let v = fn((P[q] + P[q + 3] + P[q + 6]) / 3, (P[q + 1] + P[q + 4] + P[q + 7]) / 3, (P[q + 2] + P[q + 5] + P[q + 8]) / 3, nx / l, ny / l, nz / l);
      if (v === undefined) continue;
      if (Array.isArray(v)) { const d = dyeId(v[1]), x = layerOf(d); for (let k = i; k < i + 3; k++) { this.D[k] = d; this.X[k] = x; } v = v[0]; }
      for (let k = i; k < i + 3; k++) if (this.S[k] < 2) this.C[k * 3] = this.H.lin(v);
    }
  }
  redye(from, map, full) { for (let i = this.here(from, full); i < this.n; i++) { const q = map.get(this.D[i]); if (q !== undefined) { const own = this.X[i] !== layerOf(this.D[i]); this.D[i] = q; if (!own) this.X[i] = layerOf(q); } } }
  warp(fn, from, to, full) {
    const a = this.here(from, full), b = this.here(to, full), o = [0, 0, 0], M = this.marks; let k = 0;
    for (let i = a; i < b; i++) { while (k < M.length - 1 && M[k + 1][1] <= i) k++; const q = i * 3; fn(this.P[q], this.P[q + 1], this.P[q + 2], M[k] ? M[k][0] : 0, o); this.P[q] = o[0]; this.P[q + 1] = o[1]; this.P[q + 2] = o[2]; }
  }

  // Drawn broader than life: every corner moves away from the bones it hangs on. at: [bone] -> [x, y, z of its joint, and how much wider, taller, deeper]
  mould(at) {
    const { P, N, W } = this;
    for (let i = 0; i < P.length; i += 3) {
      let dx = 0, dy = 0, dz = 0;
      for (const [m, s] of [[at[W[i]], 1 - W[i + 2]], [at[W[i + 1]], W[i + 2]]]) if (m && s > 0) { dx += (P[i] - m[0]) * (m[3] - 1) * s; dy += (P[i + 1] - m[1]) * (m[4] - 1) * s; dz += (P[i + 2] - m[2]) * (m[5] - 1) * s; }
      P[i] += dx; P[i + 1] += dy; P[i + 2] += dz; const m = at[W[i]]; if (m) { _v.set(N[i] / m[3], N[i + 1] / m[4], N[i + 2] / m[5]).normalize(); N[i] = _v.x; N[i + 1] = _v.y; N[i + 2] = _v.z; }
    }
  }
  swell(x, y, z) { const { P, N } = this; for (let i = 0; i < P.length; i += 3) { P[i] *= x; P[i + 1] *= y; P[i + 2] *= z; _v.set(N[i] / x, N[i + 1] / y, N[i + 2] / z).normalize(); N[i] = _v.x; N[i + 1] = _v.y; N[i + 2] = _v.z; } }

  // Write it into the arrays of the geometry, from corner `at` on.
  write(at, pos, nor, col, mark, si, sw, figure) {
    const { P, N, C, S, D, X, G, W } = this, n = this.n;
    for (let i = 0; i < n; i += 3) {
      const a = i * 3, ux = P[a + 3] - P[a], uy = P[a + 4] - P[a + 1], uz = P[a + 5] - P[a + 2], vx = P[a + 6] - P[a], vy = P[a + 7] - P[a + 1], vz = P[a + 8] - P[a + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz), side = ay >= ax && ay >= az ? 1 : ax > az ? 0 : 2;
      for (let k = i; k < i + 3; k++) {
        const q = k * 3, w = (at + k) * 3, m = (at + k) * 4, shine = S[k] === 2;
        pos[w] = P[q]; pos[w + 1] = P[q + 1]; pos[w + 2] = P[q + 2];
        if (S[k] === 0) { nor[w] = nx; nor[w + 1] = ny; nor[w + 2] = nz; } else { nor[w] = N[q]; nor[w + 1] = N[q + 1]; nor[w + 2] = N[q + 2]; }
        if (shine) { col[w] = C[q]; col[w + 1] = C[q + 1]; col[w + 2] = C[q + 2]; } else {
          const per = tilesOf(X[k]); let u = C[q + 1], v = C[q + 2];
          if (u !== u) { u = side === 0 ? P[q + 2] : P[q]; v = side === 1 ? P[q + 2] : P[q + 1]; }
          col[w] = C[q] <= 1 ? C[q] * (figure ? 0.66 + 0.5 * (nor[w + 1] * 0.5 + 0.5) ** 1.3 : 0.82 + 0.26 * (nor[w + 1] * 0.5 + 0.5)) : C[q]; col[w + 1] = u * per; col[w + 2] = v * per;      // the light from above is painted on, too
        }
        mark[m] = (figure ? 5 : 3) + (shine ? 1 : 0); mark[m + 1] = G[k]; mark[m + 2] = X[k]; mark[m + 3] = D[k];
        if (si) { const b = k * 3, f = W[b + 2]; si[m] = W[b]; si[m + 1] = W[b + 1]; sw[m] = 1 - f; sw[m + 1] = f; }
      }
    }
  }
  // A model whose triangles were pushed in by hand (terrain.js) has no low twin of its own: it is taken as it is.
  copy(P, C, D, K) {
    for (let i = 0; i < P.length / 3; i++) { this.P.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); this.N.push(0, 1, 0); this.W.push(0, 0, 0); this.D.push(D[i]); this.X.push(layerOf(D[i])); this.G.push(0); if (C[i * 3] < 0) { this.C.push(C[i * 3], C[i * 3 + 1], C[i * 3 + 2]); this.S.push(2); } else { this.C.push(C[i * 3], NaN, 0); this.S.push(0); } }
  }
}
const scale = (o) => { const s = o.s; return s === undefined || s === null ? ONE : typeof s === 'number' ? [s, s, s] : s; };
const solids = new Map(), kept = (key, make) => { let g = solids.get(key); if (!g) { g = make(); if (g.index) g = g.toNonIndexed(); solids.set(key, g); } return g; };

// ---------------------------------------------------------------- which of the two is drawn
const all = new Set();
export const Twins = {
  low: false,
  // geo holds `full` corners of the one and after them `low` of the other
  add(geo, full, low) {
    geo.userData.twins = { full, low, from: 0, to: 1 };
    all.add(geo); geo.addEventListener('dispose', () => all.delete(geo));
    this.range(geo);
    return geo;
  },
  // another geometry made of the attributes of one that has twins
  same(geo, of) { const t = of.userData.twins; return t ? this.add(geo, t.full, t.low) : geo; },
  // draw only a part of it: a share from..to of its parts, counted in equal pieces
  part(geo, from, to) { const t = geo.userData.twins; if (!t) return; t.from = from; t.to = to; this.range(geo); },
  range(geo) { const t = geo.userData.twins, n = this.low ? t.low : t.full, a = Math.round((n * t.from) / 3) * 3, b = Math.round((n * t.to) / 3) * 3; geo.setDrawRange((this.low ? t.full : 0) + a, b - a); },
  set(low) { if (this.low === low) return; this.low = low; for (const g of all) this.range(g); },
  count() { let full = 0, low = 0; for (const g of all) { full += g.userData.twins.full; low += g.userData.twins.low; } return { models: all.size, full: full / 3, low: low / 3 }; },
};
