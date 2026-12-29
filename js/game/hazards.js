// Traps. Each hazard is a small object with update(dt) and dispose(); the
// round director creates them and Hazards.update() runs them.
//
// Everything that can be jumped checks the player's height, so a well-timed
// jump (or a roll's i-frames) gets through.

import { THREE, gfx, Geo, MAT, glowSprite, disposeTree, inPicture } from '../core/gfx.js';
import { G } from '../state.js';
import { ACCENT, RAMP, FUMES } from '../config.js';
import { TAU, rand, clamp01, segDist, damp, perFrame } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Marks, RING } from '../core/sprites.js';
import { Audio } from '../core/audio.js';
import { Terrain } from '../world/terrain.js';
import { Fumes, HUES } from '../world/fumes.js';
import { hurtPlayerCircle, hitEnemiesInCircle } from './combat.js';

const geos = {};
function geo(key, fn) { if (!geos[key]) { const g = new Geo(); fn(g); geos[key] = g.build(); } return geos[key]; }
function mesh(key, fn, mat = MAT.toon) { const m = new THREE.Mesh(geo(key, fn), mat); m.userData.sharedGeo = true; return m; }

export const Hazards = {
  add(h) { G.hazards.push(h); return h; },
  update(dt) {
    const L = G.hazards;
    for (const h of L) if (!h.dead) h.update(dt);
    for (let i = L.length - 1; i >= 0; i--) if (L[i].dead) { L[i].dispose(); L.splice(i, 1); }
  },
  clear() { for (const h of G.hazards) h.dispose(); G.hazards.length = 0; },
  // ask every hazard of a kind to retire gracefully
  retire(kind) { for (const h of G.hazards) if (!kind || h.kind === kind) h.retire ? h.retire() : (h.dead = true); },
};

// ------------------------------------------------------------------ spike plate
export function spikes(x, z, r = 1.5) {
  const y = Terrain.heightAt(x, z);
  const grp = new THREE.Group();
  const plate = mesh('spikePlate', (g) => {
    g.cyl(1, 1, 0.05, 20, { p: [0, 0.025, 0], v: 0.14, dye: 'iron' });
    g.torus(0.96, 0.035, 4, 24, { p: [0, 0.05, 0], r: [Math.PI / 2, 0, 0], v: 0.5, dye: 'rust' });
    for (let i = 0; i < 7; i++) { const a = i * (TAU / 6), d = i === 6 ? 0 : 0.58; g.cyl(0.13, 0.13, 0.02, 6, { p: [Math.cos(a) * d, 0.055, Math.sin(a) * d], v: 0.0 }); }
  });
  plate.receiveShadow = true;
  const sp = mesh('spikeSet', (g) => {
    for (let i = 0; i < 7; i++) { const a = i * (TAU / 6), d = i === 6 ? 0 : 0.58; g.cone(0.12, 1.15, 5, { p: [Math.cos(a) * d, 0.575, Math.sin(a) * d], v: [0.35, 1.0], dye: 'bone' }); }
  });
  sp.castShadow = true;
  grp.add(plate, sp);
  grp.position.set(x, y, z);
  plate.scale.set(r, 1, r); sp.scale.set(r, 1, r);
  sp.position.y = -1.2;
  gfx.scene.add(grp);
  const h = {
    kind: 'spikes', x, z, r, state: 'idle', t: 0, dead: false, out: 0, hold: 0.6, tele: null, struck: false,
    // warn, then stab upward
    trigger(warn = 0.75, hold = 0.6) {
      if (h.state !== 'idle') return;
      h.state = 'warn'; h.t = warn; h.hold = hold; h.struck = false;
      h.tele = FX.teleCircle(x, z, r, warn, { y });
    },
    update(dt) {
      h.t -= dt;
      let want = 0;
      if (h.state === 'warn') { want = 0.1; if (h.t <= 0) { h.state = 'up'; h.t = h.hold; Audio.play('spike'); FX.dust(x, z, 4, y + 0.1); } }
      else if (h.state === 'up') {
        want = 1;
        if (hurtPlayerCircle(x, z, r * 0.95, 14, { ground: true, y, height: 0.8, kb: 5, src: 'spikes' })) h.struck = true;
        if (!h.struck2) { h.struck2 = true; hitEnemiesInCircle(x, z, r * 0.9, 22, { src: 'hazard', stun: 0.4 }); }
        if (h.t <= 0) { h.state = 'idle'; h.struck2 = false; }
      }
      h.out = damp(h.out, want, want > h.out ? 40 : 7, dt);
      sp.position.y = -1.2 + 1.2 * h.out;
    },
    retire() { h.dead = h.state === 'idle'; h.retiring = true; },
    dispose() { if (h.tele) h.tele.cancel(); disposeTree(grp); },
  };
  const up0 = h.update;
  h.update = (dt) => { up0(dt); if (h.retiring && h.state === 'idle') h.dead = true; };
  return Hazards.add(h);
}

// ------------------------------------------------------------------ a mouth in the floor that breathes poison
// It lies closed. Then it swells and hisses, and throws itself open: a cloud as wide as its ring stands there for a while,
// and thins out again. Green, violet or red, as chance will have it, and one is as bad as the other.
const FANGS = 6;
export function mouth(x, z, r = 2.8, o = {}) {
  const y = Terrain.heightAt(x, z), hue = o.hue || HUES[Math.floor(Math.random() * HUES.length)], A = FUMES[hue], pal = 'fume_' + hue, quick = o.quick || 1;
  const grp = new THREE.Group(), lip = mesh('mouthLip', (g) => {
    g.dye = 'umber';
    g.torus(0.88, 0.16, 7, 26, { p: [0, 0.05, 0], r: [Math.PI / 2, 0, 0], v: 0.36, sm: true });
    g.torus(0.66, 0.085, 6, 22, { p: [0, 0.14, 0], r: [Math.PI / 2, 0, 0], v: 0.5, dye: 'gum', sm: true });
    for (let i = 0; i < 15; i++) { const t = (i / 15) * TAU, c = Math.cos(t), s = Math.sin(t); g.sweep([[1.07, 0], [1.02, 0.16], [0.88, 0.235], [0.74, 0.2], [0.64, 0.07]].map(([d, h]) => [c * d, h, s * d]), (k) => 0.05 - 0.018 * k, { sides: 5, v: [0.3, 0.72], dye: 'bone' }); }
    for (let i = 0; i < 5; i++) {           // the pipes that feed it come up out of the ground
      const t = i * 1.3 + 0.4, u = t + (i % 2 ? 0.34 : -0.3), p = (d, w, h) => [Math.cos(w) * d, h, Math.sin(w) * d];
      g.sweep([p(0.86, t, 0.1), p(1.12, t, 0.15), p(1.4, (t + u) / 2, 0.12), p(1.72, u, 0.02), p(1.95, u, -0.12)], (k) => 0.1 - 0.02 * k, { sides: 6, v: (k, n) => (n % 2 ? 0.5 : 0.28), dye: 'rust' });
    }
    g.cyl(0.62, 0.62, 0.02, 20, { p: [0, 0.04, 0], v: 0.02 });
  });
  const throat = mesh('mouthThroat_' + hue, (g) => { g.cyl(0.5, 0.5, 0.02, 18, { p: [0, 0.06, 0], c: A.mid }); g.cyl(0.3, 0.3, 0.02, 14, { p: [0, 0.075, 0], c: A.core }); g.cyl(0.13, 0.13, 0.02, 10, { p: [0, 0.09, 0], c: A.hot }); });
  const fangs = Array.from({ length: FANGS }, (_, i) => {
    const t = (i / FANGS) * TAU, m = mesh('mouthFang', (g) => {       // it leans in over the throat, till its point meets the others'
      g.sweep([[0.04, -0.04, 0], [0.03, 0.16, 0], [-0.09, 0.34, 0], [-0.3, 0.47, 0], [-0.52, 0.5, 0], [-0.68, 0.46, 0]], (k) => 0.27 * (1 - k) ** 0.75 + 0.012, { sides: 8, flat: [0.36, 1], up: [1, 0, 0], v: [0.34, 0.96], dye: 'bone' });
      g.sweep([[0.13, 0.02, 0], [0.12, 0.2, 0], [-0.03, 0.42, 0], [-0.28, 0.56, 0]], (k) => 0.06 - 0.03 * k, { sides: 5, v: [0.2, 0.4], dye: 'rust' });
    });
    m.position.set(Math.cos(t) * 0.68, 0.1, Math.sin(t) * 0.68); m.rotation.order = 'YZX'; m.rotation.y = -t; m.castShadow = true; return m;
  });
  lip.receiveShadow = true; grp.add(lip, throat, ...fangs); grp.position.set(x, y, z); grp.rotation.y = o.turn ?? 0.3; const size = 0.55 + r * 0.17; grp.scale.setScalar(size); gfx.scene.add(grp);
  const lamp = FX.light(x, y + 0.9, z, { color: A.core, r: r * 1.8, power: 0, flicker: 0.16 }), cloud = Fumes.add(x, y, z, { r, high: 1.36, hue });
  const heard = (d) => { const p = G.player; return p && Math.hypot(p.x - x, p.z - z) < d; };
  const h = {
    kind: 'mouth', x, z, r, state: 'shut', t: o.first ?? 1.5, age: Math.random() * 9, open: 0, dead: false, tele: null, cloud,
    update(dt) {
      h.t -= dt; h.age += dt; let want = 0.05 + 0.05 * Math.sin(h.age * 1.7), glow = 0.3, speed = 3;
      if (h.state === 'shut') { if (h.t <= 0) { h.state = 'swell'; h.t = 1.25; h.tele = FX.teleCircle(x, z, r * 0.84, 1.25, { y }); if (heard(15)) Audio.play('hiss'); } }
      else if (h.state === 'swell') {
        const k = 1 - h.t / 1.25; want = 0.3 + 0.28 * k + 0.07 * Math.sin(h.age * 47) * k; glow = 0.45 + 0.7 * k; speed = 12;
        for (let n = perFrame(dt * (4 + 12 * k)); n > 0; n--) { const a = rand(0, TAU); FX.smoke(x + Math.cos(a) * 0.3 * size, y + 0.35, z + Math.sin(a) * 0.3 * size, rand(0.12, 0.2), rand(0.5, 0.8), { pal, vy: rand(1, 2), vx: Math.cos(a) * 0.7, vz: Math.sin(a) * 0.7, grow: 2 }); }
        if (h.t <= 0) {
          h.state = 'blow'; h.t = o.hold ?? 3.6; if (heard(18)) Audio.play('gas');
          for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU + rand(-0.2, 0.2), v = rand(2.2, 4.4) * r / 2.8; FX.smoke(x + Math.cos(a) * 0.4, y + rand(0.4, 0.8), z + Math.sin(a) * 0.4, rand(0.3, 0.46), rand(0.6, 1), { pal, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: rand(0.6, 2.6), drag: 2.6, grow: 2.3 }); }
        }
      } else if (h.state === 'blow') {
        want = 2.02 + 0.07 * Math.sin(h.age * 9); glow = 1.5; speed = 16;
        for (let n = perFrame(dt * 7); n > 0; n--) FX.smoke(x + rand(-0.2, 0.2), y + 0.4, z + rand(-0.2, 0.2), rand(0.2, 0.32), rand(0.6, 0.95), { pal, vy: rand(2.4, 3.8), vx: rand(-0.6, 0.6), vz: rand(-0.6, 0.6), drag: 1.8, grow: 2.6 });
        if (h.t <= 0) { h.state = 'spent'; h.t = 1.7; }
      } else { want = 1.1 * clamp01(h.t / 1.7) + 0.05; glow = 0.3 + 0.6 * clamp01(h.t / 1.7); speed = 2.4; if (h.t <= 0) { h.state = 'shut'; h.t = (o.wait ?? 2.6) / quick; if (h.off) h.dead = true; } }
      cloud.k = damp(cloud.k, h.state === 'blow' ? 1 : 0, h.state === 'blow' ? 5 : 2.1, dt); if (cloud.k < 0.012 && h.state !== 'blow') cloud.k = 0;
      h.open = damp(h.open, want, speed, dt); fangs.forEach((m, i) => { m.rotation.z = -h.open * (1 + 0.05 * Math.sin(i * 2.3 + h.age * 3)); });
      const s = 1 + 0.025 * Math.sin(h.age * 1.7) + (h.state === 'swell' ? 0.12 * (1 - h.t / 1.25) : 0); lip.scale.set(s, 1 + (s - 1) * 3, s); throat.scale.setScalar(0.8 + glow * 0.18); lamp.power = glow * 0.75;
    },
    retire() { h.off = true; if (h.state === 'shut') h.dead = true; },
    dispose() { if (h.tele) h.tele.cancel(); cloud.dead = true; cloud.k = 0; lamp.dead = true; disposeTree(grp); },
  };
  return Hazards.add(h);
}

// ------------------------------------------------------------------ rotating flame bars
// A pylon throwing `arms` low bars of fire that sweep the floor. Jump them.
export function flameBars(cx, cz, len, speed, arms = 2, o = {}) {
  const y = Terrain.heightAt(cx, cz);
  const grp = new THREE.Group();
  const pylon = mesh('pylon', (g) => {
    g.dye = 'iron';
    g.cyl(0.5, 0.75, 0.5, 8, { p: [0, 0.25, 0], v: 0.2 });
    g.cyl(0.3, 0.42, 1.0, 8, { p: [0, 1.0, 0], v: [0.16, 0.34] });
    for (let k = 0; k < 4; k++) { const a = k * TAU / 4 + 0.6, c = Math.cos(a), s = Math.sin(a); g.sweep([[c * 0.5, 0.5, s * 0.5], [c * 0.66, 0.95, s * 0.66], [c * 0.42, 1.5, s * 0.42], [c * 0.6, 1.95, s * 0.6]], (t) => 0.075 * (1 - t) + 0.014, { sides: 5, v: [0.3, 0.75], dye: 'bone' }); }
    g.cyl(0.46, 0.46, 0.12, 8, { p: [0, 0.56, 0], c: ACCENT.fire.mid });   // the burner collar
    g.cone(0.3, 0.7, 6, { p: [0, 1.85, 0], v: 0.4 });
  });
  pylon.castShadow = true;
  grp.add(pylon);
  const spin = new THREE.Group();
  grp.add(spin);
  const bars = [];
  for (let i = 0; i < arms; i++) {
    // a bar of fire: orange flame around a white-hot heart (unit length along +x, scaled to reach)
    const bar = mesh('firebar', (g) => {
      g.box(1, 0.16, 0.22, { p: [0.5, 0, 0], c: ACCENT.fire.mid });
      g.box(1, 0.2, 0.08, { p: [0.5, 0, 0], c: ACCENT.fire.hot });
    });
    const pivot = new THREE.Group();
    pivot.rotation.y = -(i * TAU) / arms;
    pivot.add(bar); bar.position.y = 0.5;
    const tip = glowSprite(1.9, 0.7, ACCENT.fire.mid); grp.add(tip);       // billboards stay out of the spinning group
    spin.add(pivot);
    bars.push({ bar, tip, lamp: FX.light(cx, y + 1.2, cz, { r: len * 0.55 + 2.2, power: 0, flicker: 0.3 }) });
  }
  grp.position.set(cx, y, cz);
  gfx.scene.add(grp);
  Audio.play('fire');
  const h = {
    kind: 'bars', x: cx, z: cz, arms, ang: o.ang ?? rand(0, TAU), len: 0, target: len, speed, dead: false, t: 0, off: false, tick: 0,
    update(dt) {
      h.t += dt;
      h.len = damp(h.len, h.off ? 0 : h.target, 1.6, dt);
      if (h.off && h.len < 0.3) { h.dead = true; return; }
      if (h.t > 1.1) h.ang += h.speed * dt;                    // holds still while it ignites
      spin.rotation.y = -h.ang;
      const p = G.player;
      for (let i = 0; i < arms; i++) {
        const b = bars[i], a = h.ang + (i * TAU) / arms, L = Math.max(0.01, h.len);
        b.bar.scale.set(L, 1 + Math.sin(h.t * 30 + i) * 0.2, 1);
        const ex = cx + Math.cos(a) * L, ez = cz + Math.sin(a) * L;
        b.tip.position.set(ex - cx, 0.5, ez - cz);
        // flames lick up along the bar and trail in its wake; a few embers climb off it
        const drag = h.t > 1.1 ? h.speed * 0.74 : 0, wx = -Math.sin(a) * drag, wz = Math.cos(a) * drag;      // the bar drags its flames along, and they fall a little behind
        if (L > 0.3) for (let n = perFrame(dt * L * 11); n > 0; n--) { const k = 0.06 + Math.random() * 0.94; FX.flame(cx + (ex - cx) * k, y + 0.34, cz + (ez - cz) * k, rand(0.75, 1.15), rand(0.26, 0.44), { vx: wx * k * L, vz: wz * k * L }); }
        if (Math.random() < dt * 14) { const k = Math.random(); FX.spawn(cx + (ex - cx) * k, y + 0.8, cz + (ez - cz) * k, rand(-0.5, 0.5), rand(1.5, 3.5), rand(-0.5, 0.5), 0.6, rand(0.04, 0.08), 1, -2, y, RAMP.ember.from, RAMP.ember.to); }
        b.lamp.x = cx + (ex - cx) * 0.6; b.lamp.z = cz + (ez - cz) * 0.6; b.lamp.power = 1.3 * clamp01(L / 2);
        if (p && p.alive && h.t > 0.5 && p.y < y + 0.95 && segDist(p.x, p.z, cx, cz, ex, ez) < 0.42 + p.r * 0.5) {
          const m = p.mount || p;
          p.hurt(12, { fromX: m.x - Math.cos(a + Math.PI / 2 * Math.sign(h.speed)), fromZ: m.z - Math.sin(a + Math.PI / 2 * Math.sign(h.speed)), kb: 7, src: 'fire' });
        }
      }
      h.tick -= dt;
      if (h.tick <= 0) { // singes whoever else stands in the fire
        h.tick = 0.3;
        for (const e of G.enemies) {
          if (!e.alive || e.boss || e.untargetable || e.y > y + 0.9) continue;
          for (let i = 0; i < arms; i++) {
            const a = h.ang + (i * TAU) / arms;
            if (segDist(e.x, e.z, cx, cz, cx + Math.cos(a) * h.len, cz + Math.sin(a) * h.len) < 0.4 + e.r * 0.6) { e.hurt(9, { src: 'hazard', quiet: true }); break; }
          }
        }
      }
    },
    retire() { h.off = true; },
    dispose() { disposeTree(grp); for (const b of bars) b.lamp.dead = true; },
  };
  return Hazards.add(h);
}

// ------------------------------------------------------------------ saw blade on a floor track
export function saw(x1, z1, x2, z2, speed = 7) {
  const y = Terrain.heightAt(x1, z1);
  const len = Math.hypot(x2 - x1, z2 - z1), ang = Math.atan2(z2 - z1, x2 - x1);
  const grp = new THREE.Group();
  const track = new THREE.Mesh(new THREE.BoxGeometry(len + 2, 0.03, 0.22), MAT.black);      // a slot in the floor
  track.position.set((x1 + x2) / 2, y + 0.03, (z1 + z2) / 2); track.rotation.y = -ang;
  const blade = mesh('sawBlade', (g) => {
    g.dye = 'iron';
    g.cyl(0.95, 0.95, 0.07, 18, { r: [Math.PI / 2, 0, 0], v: 0.62 });
    g.cyl(0.62, 0.62, 0.09, 14, { r: [Math.PI / 2, 0, 0], v: 0.34, dye: 'rust' });
    g.cyl(0.4, 0.4, 0.12, 10, { r: [Math.PI / 2, 0, 0], v: 0.15 });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.cone(0.14, 0.34, 4, { p: [Math.cos(a) * 1.02, Math.sin(a) * 1.02, 0], r: [0, 0, a - Math.PI / 2 + 0.5], s: [1, 1, 0.35], v: 1.0 }); }
  });
  blade.castShadow = true;
  const holder = new THREE.Group();
  holder.rotation.y = -ang; holder.add(blade);
  grp.add(track, holder);
  gfx.scene.add(grp);
  const h = {
    kind: 'saw', x: x1, z: z1, dead: false, u: 0, dir: 1, t: 0, rise: 0, off: false, cool: 0,
    update(dt) {
      h.t += dt; h.cool -= dt;
      h.rise = damp(h.rise, h.off ? 0 : 1, 3, dt);
      if (h.off && h.rise < 0.05) { h.dead = true; return; }
      if (h.t > 1.0) { // waits a beat so the track can be read
        h.u += (h.dir * speed * dt) / len;
        if (h.u > 1) { h.u = 1; h.dir = -1; } else if (h.u < 0) { h.u = 0; h.dir = 1; }
      }
      const k = h.u * h.u * (3 - 2 * h.u);
      const bx = x1 + (x2 - x1) * k, bz = z1 + (z2 - z1) * k;
      h.x = bx; h.z = bz;
      holder.position.set(bx, y - 0.95 + h.rise * 0.75, bz);
      blade.rotation.z -= dt * 16 * h.dir;
      if (Math.random() < dt * 24) FX.spawn(bx, y + 0.08, bz, -Math.cos(ang) * h.dir * rand(2, 6), rand(2, 5), -Math.sin(ang) * h.dir * rand(2, 6), 0.25, 0.07, 1, 26, y, RAMP.spark.from, RAMP.spark.to);
      if (h.rise > 0.7 && hurtPlayerCircle(bx, bz, 0.8, 16, { ground: true, y, height: 0.95, kb: 10, src: 'saw' })) Audio.play('saw');
      if (h.cool <= 0 && h.rise > 0.7) { h.cool = 0.25; hitEnemiesInCircle(bx, bz, 0.8, 18, { src: 'hazard', kb: 8 }); }
    },
    retire() { h.off = true; },
    dispose() { track.geometry.dispose(); disposeTree(grp); },
  };
  return Hazards.add(h);
}

// ------------------------------------------------------------------ bombardment (the Eye's judgement)
export function bombard(x, z, r = 2.4, delay = 1.1, dmg = 22) {
  const y = Terrain.heightAt(x, z);
  const tele = FX.teleCircle(x, z, r, delay, { y });
  const h = {
    kind: 'bombard', dead: false, t: delay, fired: false,
    update(dt) {
      h.t -= dt;
      if (!h.fired && h.t <= 0) {
        h.fired = true; h.t = 0.3;
        // a pillar of fire from the Eye, and the blast where it lands
        FX.beam(x, y, z, r * 1.7);
        FX.debris(x, y + 0.2, z, 8); FX.shake(0.45);
        const under = Terrain.blockAt(x, z);
        FX.fireball(x, y, z, r * 1.3, { floorY: y, soot: false, scorch: !(under && under.moveA) && (() => Terrain.heightAt(x, z)) });   // no mark on a drifting stone: it would be left behind
        Audio.play('zap');
        hurtPlayerCircle(x, z, r, dmg, { y, height: 3, kb: 9, src: 'bombard' });
        hitEnemiesInCircle(x, z, r, dmg * 1.4, { src: 'hazard', kb: 8, stun: 0.5 });
      } else if (h.fired && h.t <= 0) h.dead = true;
    },
    dispose() { tele.cancel(); },
  };
  return Hazards.add(h);
}

// ------------------------------------------------------------------ shockwave ring (jump it)
export function shockwave(x, z, maxR, speed = 9, dmg = 14, o = {}) {
  const y = o.y ?? Terrain.heightAt(x, z);
  const mark = Marks.add(RING, x, y + 0.08, z, 0.5, { w: 0.42 });
  const h = {
    kind: 'wave', x, z, speed, dead: false, r: o.r0 ?? 0.5, hit: false,
    update(dt) {
      const prev = h.r;
      h.r += speed * dt;
      const k = h.r / maxR;
      mark.r = h.r * 1.08; mark.k = k * 0.38; mark.op = 1 - 0.45 * k;       // whole for as long as it can hurt
      for (let n = perFrame(dt * (14 + h.r * 9)); n > 0; n--) {               // and it drives the dust before it
        const a = Math.random() * TAU, c = Math.cos(a), s = Math.sin(a), px = x + c * h.r, pz = z + s * h.r;
        if (Terrain.heightAt(px, pz) > y - 0.5) FX.smoke(px, y + 0.12, pz, rand(0.16, 0.26), rand(0.25, 0.42), { pal: 'dust', vx: c * speed * 0.6, vz: s * speed * 0.6, vy: rand(0.4, 1.2), drag: 3, h: 0.12 });
      }
      const p = G.player;
      if (!h.hit && p && p.alive) {
        const m = p.mount || p, d = Math.hypot(m.x - x, m.z - z);
        if (d >= prev - 0.35 && d <= h.r + 0.35 && (p.mount ? m.y : p.y) < y + 0.6) {
          if (p.hurt(dmg, { fromX: x, fromZ: z, kb: 9, src: 'shockwave' })) h.hit = true;
        }
      }
      if (h.r >= maxR) h.dead = true;
    },
    dispose() { mark.dead = true; },
  };
  return Hazards.add(h);
}

// ------------------------------------------------------------------ dart turret (wall-mounted, for the void)
export function turret(x, z, period = 3.2, fire) {
  const y = Terrain.heightAt(x, z);
  const m = mesh('turret', (g) => {
    g.dye = 'husk';
    g.cyl(0.42, 0.68, 0.5, 7, { p: [0, 0.25, 0], v: 0.16 });
    for (let k = 0; k < 7; k++) { const a = k * TAU / 7; g.sweep([[Math.cos(a) * 0.5, 0.06, Math.sin(a) * 0.5], [Math.cos(a) * 0.56, 0.5, Math.sin(a) * 0.56], [Math.cos(a) * 0.34, 0.95, Math.sin(a) * 0.34 - 0.06]], (t) => 0.06 * (1 - t) + 0.012, { sides: 4, v: 0.72, dye: 'bone', ink: 0.5 }); }      // ribs hold it
    g.sph(0.42, 8, 6, { p: [0, 0.75, 0], v: 0.26 });
    g.loft([[0, 0.76, 0.24, 0.24], [0, 0.78, 0.55, 0.12], [0, 0.78, 0.86, 0.09], [0, 0.78, 1.06, 0.19]], { n: 8, sides: 8, v: 0.42, capB: true });
    for (const z of [0.5, 0.66, 0.82]) g.torus(0.13, 0.022, 4, 8, { p: [0, 0.78, z], v: 0.8, dye: 'bone', ink: 0.5 });
    g.torus(0.17, 0.04, 4, 8, { p: [0, 0.78, 1.07], c: ACCENT.foe.core });   // charged in the colour of what it fires
  });
  m.castShadow = true; m.position.set(x, y, z);
  gfx.scene.add(m);
  const h = {
    kind: 'turret', dead: false, t: rand(1, period), ang: 0, tele: null, x, y, z, height: 1.5, jamT: 0,
    update(dt) {
      const p = G.player; if (!p) return;
      if (h.jamT > 0) {                                     // choked on its own bolt: it smokes, and hangs its barrel aside
        h.jamT -= dt; h.puffT -= dt;
        m.rotation.y = Math.PI / 2 - h.ang + Math.sin(h.jamT * 23) * 0.05 * Math.min(1, h.jamT);
        if (h.puffT <= 0) { h.puffT = 0.16; FX.smoke(x + rand(-0.2, 0.2), y + 1.1, z + rand(-0.2, 0.2), 0.26, 0.8, { vy: 1.8, vx: rand(-0.3, 0.3), vz: rand(-0.3, 0.3) }); }
        return;
      }
      const want = Math.atan2(p.z - z, p.x - x);
      if (h.t > 0.35) h.ang = want;                         // locks on just before firing
      m.rotation.y = Math.PI / 2 - h.ang;
      if (h.t - dt > 0.9 || h.tele || inPicture(x, y, z)) h.t -= dt;               // like any other foe, it does not take aim from outside the picture
      if (h.t < 0.9 && !h.tele) h.tele = FX.teleLine(x, z, h.ang, 30, 0.4, 0.9, { y: y + 0.02 });
      if (h.tele && h.t > 0.35) h.tele.ang = h.ang;
      if (h.t <= 0) { h.t = period; h.tele = null; fire(x + Math.cos(h.ang) * 1.1, y + 0.8, z + Math.sin(h.ang) * 1.1, h.ang, h); Audio.play('bolt'); }
    },
    jam() {                                                 // its bolt came back at it (returnShot)
      h.jamT = 6; h.puffT = 0; h.t = period;
      if (h.tele) { h.tele.cancel(); h.tele = null; }
      FX.sparks(x, y + 0.9, z, 12); FX.debris(x, y + 0.9, z, 5, [0.1, 0.4]); FX.shake(0.2); Audio.play('break');
      FX.text(x, y + 2.2, z, 'JAMMED', 'word');
    },
    dispose() { if (h.tele) h.tele.cancel(); disposeTree(m); },
  };
  return Hazards.add(h);
}
