// Things that fly, lie on the ground, or burn: projectiles, grenades, fire
// pools and pickups.

import { THREE, gfx, MAT, Geo, glowSprite, disposeTree } from '../core/gfx.js';
import { G } from '../state.js';
import { ARENA_R as R, ACCENT, RAMP } from '../config.js';
import { rand, TAU, clamp01, perFrame } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { Terrain } from '../world/terrain.js';
import { weaponModel } from '../items/models.js';
import { WEAPONS, GRENADES, makeWeapon } from '../items/weapons.js';
import { explode, hitEnemiesInCircle } from './combat.js';

// ------------------------------------------------------------------ projectiles
const slugGeo = new THREE.BoxGeometry(0.2, 0.2, 0.6);
const blobGeo = new THREE.IcosahedronGeometry(0.3, 0);

// Shots are where the picture breaks into colour. The gladiator's las bolts burn cyan and their
// bolt-gun slugs amber; every hostile bolt, whoever fires it, is magenta; the Devourer spits acid
// green. Spears, hurled guns and webs are plain matter and stay grey.
const SHOT = {
  las:  { id: 'las',  acc: ACCENT.las,  ramp: RAMP.las,  halo: 1.7, trail: 0.09 },
  bolt: { id: 'bolt', acc: ACCENT.bolt, ramp: RAMP.bolt, halo: 2.2, trail: 0.17 },
  foe:  { id: 'foe',  acc: ACCENT.foe,  ramp: RAMP.foe,  halo: 1.9, trail: 0.1 },
  acid: { id: 'acid', acc: ACCENT.acid, ramp: RAMP.acid, halo: 2.6, trail: 0.16 },
};
// A coloured shot carries its colour in its geometry (self-lit vertex colours, see glowPatch in
// gfx.js), so no light, pigment or Wrath can grey it: a hot head on a body of the full hue.
// Built once per kind and accent; the nose points along +Z, the way place() aims the mesh.
const shotGeos = new Map(), NOSE = [Math.PI / 2, 0, 0];
function shotGeo(kind, look) {
  const key = kind + ':' + look.id;
  let geo = shotGeos.get(key);
  if (!geo) {
    const g = new Geo(), A = look.acc;
    if (kind === 'laser') {
      g.box(0.09, 1.0, 0.09, { p: [0, 0, -0.125], r: NOSE, c: [A.mid, A.core] });
      g.box(0.1, 0.25, 0.1, { p: [0, 0, 0.5], r: NOSE, c: [A.core, A.hot] });
    } else if (kind === 'bolt') {
      g.box(0.2, 0.46, 0.2, { p: [0, 0, -0.07], r: NOSE, c: [A.deep, A.core] });
      g.cone(0.14, 0.26, 4, { p: [0, 0, 0.29], r: NOSE, c: [A.core, A.hot] });
    } else g.ico(0.3, 0, { c: [A.deep, A.core] });          // a glob: dark underside, bright crown
    geo = g.build(); shotGeos.set(key, geo);
  }
  return geo;
}
// The accent a shot of this kind and owner flies in, or null for one that stays grey.
export function shotLook(kind, owner = 'enemy') {
  if (kind === 'spit') return SHOT.acid;
  if (kind !== 'laser' && kind !== 'bolt') return null;
  return owner !== 'player' ? SHOT.foe : kind === 'laser' ? SHOT.las : SHOT.bolt;
}
// The flash at the mouth of a gun: a quick halo and a spit of sparks in the shot's colour.
export function muzzleFlash(x, y, z, ang, look, n = 4) {
  if (!look) return;
  FX.flare(x, y, z, { size: 1.5, grow: 1.9, dur: 0.1, color: look.acc.hot, opacity: 0.9 });
  FX.flare(x, y, z, { size: 2.2, grow: 1.5, dur: 0.16, color: look.acc.core, opacity: 0.5, additive: false });
  FX.burst(x, y, z, { n, speed: 6, up: 1.5, size: 0.08, life: 0.16, grav: 4, dirX: Math.cos(ang), dirZ: Math.sin(ang), cone: 0.4, ramp: look.ramp });
}

// o: { kind, x, y, z, ang, speed, vy, owner, dmg, pierce, grav, life, kb, stun, weapon, r, slow, pool }
export function spawnProjectile(o) {
  let mesh;
  const k = o.kind, look = shotLook(k, o.owner || 'enemy');
  if (look) { mesh = new THREE.Mesh(shotGeo(k, look), MAT.toon); if (k === 'spit') mesh.scale.setScalar(o.size ?? 1); }
  else if (k === 'spear') mesh = weaponModel('spear');
  else if (k === 'thrown') mesh = weaponModel(o.weapon ? o.weapon.def.model : 'laser') || new THREE.Mesh(slugGeo, MAT.toon);
  else if (k === 'web') { mesh = new THREE.Mesh(blobGeo, MAT.white); mesh.scale.setScalar(0.8); }
  else { mesh = new THREE.Mesh(blobGeo, MAT.black); mesh.scale.setScalar(o.size ?? 1); }
  mesh.userData.sharedGeo = true;
  mesh.castShadow = k === 'spear' || k === 'thrown';
  gfx.scene.add(mesh);
  // a halo of its own colour rides with every coloured shot (not parented: the mesh turns, a halo must not)
  let halo = null;
  if (look) {
    if (!look.halo0) { look.halo0 = glowSprite(look.halo, 0.6, look.acc.core, false); look.halo0.material.depthTest = false; }
    halo = look.halo0.clone();           // shares the template's geometry and material
    gfx.scene.add(halo);
  }
  const p = {
    kind: k, x: o.x, y: o.y ?? 1.1, z: o.z, vx: Math.cos(o.ang) * o.speed, vz: Math.sin(o.ang) * o.speed, vy: o.vy ?? 0,
    owner: o.owner || 'enemy', dmg: o.dmg ?? 10, pierce: o.pierce ?? 0, grav: o.grav ?? 0, life: o.life ?? 2.2,
    kb: o.kb ?? 4, stun: o.stun ?? 0, weapon: o.weapon || null, r: o.r ?? 0.35, slow: o.slow || 0, pool: o.pool || 0,
    mesh, hit: new Set(), spin: k === 'thrown' ? rand(14, 20) : 0, t: 0, dead: false, src: o.src || 'shot', onLand: o.onLand || null,
    look, halo,
  };
  place(p);
  G.projectiles.push(p);
  return p;
}
function dropHalo(p) { if (p.halo) { gfx.scene.remove(p.halo); p.halo = null; } }
// where a coloured shot ends: a bloom of its colour and a few sparks
function shotImpact(p, n = 5) {
  const L = p.look;
  if (!L) return;
  FX.flare(p.x, p.y, p.z, { size: L.halo * 0.8, grow: 2.1, dur: 0.16, color: L.acc.hot, opacity: 0.85 });
  FX.flare(p.x, p.y, p.z, { size: L.halo * 1.2, grow: 1.6, dur: 0.24, color: L.acc.core, opacity: 0.5, additive: false });
  if (n) FX.burst(p.x, p.y, p.z, { n, speed: 5, up: 3.5, size: 0.08, life: 0.3, grav: 18, ramp: L.ramp });
}
function place(p) {
  const m = p.mesh;
  m.position.set(p.x, p.y, p.z);
  if (p.halo) p.halo.position.set(p.x, p.y, p.z);
  if (p.spin) { m.rotation.set(p.t * p.spin, Math.PI / 2 - Math.atan2(p.vz, p.vx), 0, 'YXZ'); return; }
  const h = Math.hypot(p.vx, p.vz);
  m.rotation.order = 'YXZ';
  m.rotation.y = Math.PI / 2 - Math.atan2(p.vz, p.vx);
  m.rotation.x = -Math.atan2(p.vy, h);
}
function killProjectile(p, landed) {
  if (p.dead) return;
  p.dead = true;
  gfx.scene.remove(p.mesh);
  dropHalo(p);
  if (landed) shotImpact(p, p.kind === 'spit' ? 12 : 5);
  if (p.onLand && landed) p.onLand(p);
  if (p.kind === 'spear' && p.weapon) {
    // the spear survives a few throws, then lies where it fell
    p.weapon.dur -= 1;
    if (p.weapon.dur > 0) Pickups.spawn('weapon', p.x, p.z, { weapon: p.weapon });
    else { FX.debris(p.x, p.y, p.z, 6, [0.3, 0.9]); Audio.play('break'); }
  } else if (p.kind === 'spear' && p.owner === 'enemy' && landed && Math.random() < 0.3) {
    Pickups.spawn('weapon', p.x, p.z, { weapon: makeWeapon('spear', 0.5) });
  } else if (p.kind === 'thrown') { FX.debris(p.x, p.y, p.z, 5, [0.2, 0.7]); Audio.play('clang'); }
  if (p.pool) FirePools.add(p.x, p.z, p.pool, 4, p.owner, 'acid');
}

// does a player's shot at (x,y,z) with radius r touch this foe?
const touches = (e, x, y, z, r) => Math.hypot(e.x - x, e.z - z) <= e.r + r && y >= e.y - 0.3 && y <= e.y + (e.height || 2) + 0.4;

// Rehearse a shot the gladiator is about to loose, for the aiming line (see aim.js). `o` is what
// spawnProjectile would be given, and the rules are those of updateProjectiles below: if one
// changes, so must the other. Returns { pts: [x,y,z, ...], end: 'foe' | 'wall' | 'ground' | 'far', foe }.
export function traceShot(o) {
  const step = 1 / 60, vx = Math.cos(o.ang) * o.speed, vz = Math.sin(o.ang) * o.speed, r = o.r ?? 0.35;
  let x = o.x, y = o.y ?? 1.1, z = o.z, vy = o.vy ?? 0;
  const pts = [x, y, z];
  for (let life = o.life ?? 2.2; life > 0; life -= step) {
    if (o.grav) vy -= o.grav * step;
    x += vx * step; y += vy * step; z += vz * step;
    pts.push(x, y, z);
    if (Math.hypot(x, z) > R - 0.2) return { pts, end: 'wall', foe: null };
    const gy = Terrain.heightAt(x, z);
    if (y <= gy + 0.08) { pts[pts.length - 2] = gy + 0.08; return { pts, end: 'ground', foe: null }; }
    for (const e of G.enemies) if (e.alive && !e.untargetable && touches(e, x, y, z, r)) return { pts, end: 'foe', foe: e };
  }
  return { pts, end: 'far', foe: null };
}

export function updateProjectiles(dt) {
  const list = G.projectiles, pl = G.player;
  for (const p of list) {
    if (p.dead) continue;
    p.t += dt; p.life -= dt;
    if (p.grav) p.vy -= p.grav * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    const L = p.look;
    for (let n = L ? perFrame(dt * (p.kind === 'spit' ? 26 : 46)) : 0, i = 0; i < n; i++) {   // a wake in the shot's colour; spit drips
      const k = dt * (i / n), wx = p.x - p.vx * k, wy = p.y - p.vy * k, wz = p.z - p.vz * k;
      if (p.kind === 'spit') FX.spawn(wx + rand(-0.2, 0.2), wy, wz + rand(-0.2, 0.2), 0, -1, 0, 0.4, L.trail, 1, 14, 0, L.ramp.from, L.ramp.to);
      else FX.spawn(wx, wy, wz, 0, 0, 0, 0.2, L.trail, 1, 0, 0, L.ramp.from, L.ramp.to);
    }
    const gy = Terrain.heightAt(p.x, p.z);
    if (p.life <= 0) { killProjectile(p, false); continue; }
    if (Math.hypot(p.x, p.z) > R - 0.2) {
      // steel strikes sparks from the wall; a web is only a soft grey puff
      if (p.kind === 'web') FX.burst(p.x, p.y, p.z, { n: 5, speed: 3, up: 2, size: 0.1, life: 0.35, grey: [0.7, 1] });
      else if (!L) FX.sparks(p.x, p.y, p.z, 4);
      killProjectile(p, true); continue;
    }
    if (p.y <= gy + 0.08) {
      p.y = gy + 0.08;
      if (p.kind !== 'laser' && p.kind !== 'bolt') Audio.play('thunk');
      FX.dust(p.x, p.z, 3, gy + 0.1);
      killProjectile(p, true); continue;
    }
    if (p.owner === 'player') {
      for (const e of G.enemies) {
        if (!e.alive || e.untargetable || p.hit.has(e) || (e.proxy && p.hit.has(e.proxy))) continue;
        if (!touches(e, p.x, p.y, p.z, p.r)) continue;
        p.hit.add(e); if (e.proxy) p.hit.add(e.proxy);
        e.hurt(p.dmg, { fromX: p.x - p.vx * 0.05, fromZ: p.z - p.vz * 0.05, kb: p.kb, stun: p.stun, src: p.src });
        if (p.pierce-- <= 0) { killProjectile(p, true); break; }
        shotImpact(p, 3);   // punched straight through: mark the hit and fly on
      }
    } else if (pl && pl.alive) {
      if (Math.hypot(pl.x - p.x, pl.z - p.z) < pl.r + p.r && p.y > pl.y - 0.2 && p.y < pl.y + 2.1) {
        const took = pl.hurt(p.dmg, { fromX: p.x - p.vx * 0.05, fromZ: p.z - p.vz * 0.05, kb: p.kb, src: p.src });
        if (took && p.slow) pl.slowT = Math.max(pl.slowT, p.slow);
        if (took || !pl.rolling) { killProjectile(p, true); continue; }
      }
    }
    if (!p.dead) place(p);
  }
  for (let i = list.length - 1; i >= 0; i--) if (list[i].dead) list.splice(i, 1);
}
export function clearProjectiles() {
  for (const p of G.projectiles) { gfx.scene.remove(p.mesh); dropHalo(p); }
  G.projectiles.length = 0;
}

// ------------------------------------------------------------------ grenades
export const grenades = [];
// A grenade leaving (x,y,z) for (tx,tz). Fire and tar stop where they land. A timed one bounces and
// rolls on, so the gladiator (`rest`) throws it short: it comes to rest on the mark, not beyond it.
function launch(type, x, y, z, tx, tz, owner, mods = {}, rest = false) {
  const def = GRENADES[type], g = 24, gy = Terrain.heightAt(tx, tz), want = Math.hypot(tx - x, tz - z);
  let k = 1;
  const flight = (d) => 0.5 + d * 0.035, lift = (T) => (gy - y + 0.5 * g * T * T) / T;
  if (rest && type === 'frag') {
    for (let i = 0; i < 4; i++) {        // where would it stop, thrown at k of the distance? then correct
      const d = want * k, T = flight(d);
      let roll = 0, v = d / T, up = g * T - lift(T);
      for (up *= 0.36, v *= 0.55; up >= 1.2; up *= 0.36, v *= 0.55) roll += v * (2 * up / g);
      k *= want / Math.max(0.1, d + roll);
    }
  }
  const d = want * k, T = flight(d), ax = x + (tx - x) * k, az = z + (tz - z) * k;
  return {
    type, def, x, y, z, vx: (ax - x) / T, vz: (az - z) / T, vy: lift(T), g,
    fuse: def.fuse ?? 99, t: 0, stuck: null, mesh: null, owner, beep: 0, blast: mods.blast || 1, dmgMul: mods.dmg || 1, burn: mods.burn || def.burn, dead: false,
  };
}
// One step through the air. `dry` is a rehearsal for the aiming line: the same motion without the noise.
// Says what became of it: 'burst', 'lost' (into the void), or nothing yet.
function fly(gr, dt, dry) {
  gr.vy -= gr.g * dt;
  gr.x += gr.vx * dt; gr.y += gr.vy * dt; gr.z += gr.vz * dt;
  const d = Math.hypot(gr.x, gr.z);
  if (d > R - 0.4) { const nx = gr.x / d, nz = gr.z / d, dot = gr.vx * nx + gr.vz * nz; gr.vx -= 1.6 * dot * nx; gr.vz -= 1.6 * dot * nz; gr.x = nx * (R - 0.4); gr.z = nz * (R - 0.4); }
  if (gr.owner === 'player') for (const e of G.enemies) {
    if (!e.alive || e.untargetable) continue;
    if (Math.hypot(e.x - gr.x, e.z - gr.z) < e.r + 0.3 && gr.y > e.y - 0.2 && gr.y < e.y + (e.height || 2)) {
      if (gr.type === 'flame') return 'burst';
      if (gr.type === 'sticky') {
        gr.stuck = { e, ox: gr.x - e.x, oz: gr.z - e.z, oy: Math.max(0.5, gr.y - e.y) };
        if (!dry) { Audio.play('thunk'); FX.text(e.x, e.y + (e.height || 2) + 0.3, e.z, 'STUCK', 'dim'); }
        break;
      }
      gr.vx *= -0.3; gr.vz *= -0.3;
    }
  }
  const gy = Terrain.heightAt(gr.x, gr.z);
  if (gr.y <= gy + 0.16 && gr.vy < 0) {
    gr.y = gy + 0.16;
    if (gy < -3) return 'lost';
    if (gr.type === 'flame') return 'burst';
    if (gr.type === 'sticky') { gr.stuck = gr.stuck || 'ground'; if (!dry) Audio.play('thunk'); }
    else { gr.vy *= -0.36; gr.vx *= 0.55; gr.vz *= 0.55; if (Math.abs(gr.vy) < 1.2) gr.vy = 0; else if (!dry) Audio.play('thunk'); }
  }
  return null;
}
// Throw from (x,y,z) at (tx,tz).
export function throwGrenade(type, x, y, z, tx, tz, owner = 'player', mods = {}) {
  const gr = launch(type, x, y, z, tx, tz, owner, mods, owner === 'player');
  gr.mesh = weaponModel(gr.def.model);
  gr.mesh.scale.setScalar(1.25);
  gfx.scene.add(gr.mesh);
  grenades.push(gr);
  Audio.play('throw');
}
// Rehearse a throw for the aiming line: its path, and where it goes off (`end` is 'lost' over the void).
export function traceGrenade(type, x, y, z, tx, tz, mods = {}) {
  const gr = launch(type, x, y, z, tx, tz, 'player', mods, true), step = 1 / 60, pts = [x, y, z];
  let end = null;
  for (let t = 0; t < 3 && !end; t += step) {
    end = fly(gr, step, true);
    pts.push(gr.x, gr.y, gr.z);
    if (gr.stuck) end = 'stuck';
    else if ((gr.fuse -= step) <= 0) end = 'burst';
  }
  return { pts, end, x: gr.x, y: gr.y, z: gr.z, r: gr.def.radius * gr.blast, foe: gr.stuck && gr.stuck.e ? gr.stuck.e : null };
}
function burst(gr) {
  gr.dead = true;
  gfx.scene.remove(gr.mesh);
  const r = gr.def.radius * gr.blast;
  if (gr.type === 'flame') {   // no blast: it bursts into a sheet of fire
    FirePools.add(gr.x, gr.z, r, gr.burn, gr.owner, 'fire', gr.def.dmg * gr.dmgMul);
    FX.flare(gr.x, gr.y + 0.5, gr.z, { size: r * 1.3, grow: 1.9, dur: 0.3, color: ACCENT.fire.hot, opacity: 0.85 });
    FX.flare(gr.x, gr.y + 0.4, gr.z, { size: r * 1.8, grow: 1.5, dur: 0.5, color: ACCENT.fire.mid, opacity: 0.55, additive: false });
    FX.burst(gr.x, gr.y + 0.3, gr.z, { n: 16, speed: 7, up: 6, size: 0.2, life: 0.6, grav: 8, ramp: RAMP.fire });
    FX.burst(gr.x, gr.y + 0.3, gr.z, { n: 10, speed: 4, up: 9, size: 0.1, life: 1.1, grav: 7, ramp: RAMP.ember });
    FX.flames(gr.x, Terrain.heightAt(gr.x, gr.z) + 0.02, gr.z, r * 0.9, Math.round(r * r * 2.2), 1.05, 0.5);
    FX.ring(gr.x, gr.z, 0.3, r, 0.3, { y: gr.y, color: ACCENT.fire.core });
    Audio.play('fire'); FX.shake(0.35); FX.flash(0.07, '#ffb347');
    if (gr.owner === 'player') hitEnemiesInCircle(gr.x, gr.z, r, 14 * gr.dmgMul, { src: 'fire', kb: 3 });
  } else {
    explode(gr.x, gr.y, gr.z, r, gr.def.dmg * gr.dmgMul, { owner: gr.owner });
  }
}
export function updateGrenades(dt) {
  for (const gr of grenades) {
    if (gr.dead) continue;
    gr.t += dt;
    if (gr.stuck && gr.stuck !== 'ground') {
      const e = gr.stuck.e;
      if (!e.alive) gr.stuck = 'ground';
      else { gr.x = e.x + gr.stuck.ox; gr.z = e.z + gr.stuck.oz; gr.y = e.y + gr.stuck.oy; }
    } else if (!gr.stuck) {
      const end = fly(gr, dt, false);
      if (end === 'burst') { burst(gr); continue; }
      if (end === 'lost') { gr.dead = true; gfx.scene.remove(gr.mesh); continue; }
    }
    gr.fuse -= dt;
    gr.beep -= dt;
    gr.blink = (gr.blink || 0) - dt;
    if (gr.fuse < 90 && gr.beep <= 0) {   // each beep: the whole shell flashes its lamp colour and spits a spark
      gr.beep = Math.max(0.07, gr.fuse * 0.22); Audio.play('fuse'); gr.blink = 0.05;
      FX.spawn(gr.x, gr.y + 0.25, gr.z, 0, 1.5, 0, 0.25, 0.1, 1, 0, 0, RAMP.spark.from, RAMP.spark.to);
      FX.flare(gr.x, gr.y + 0.1, gr.z, { size: 1.1, grow: 1.8, dur: 0.12, color: gr.def.lamp, opacity: 0.7 });
    }
    // a lit flame grenade trails embers from its wick
    if (gr.type === 'flame' && !gr.stuck) for (let n = perFrame(dt * 34); n > 0; n--) FX.spawn(gr.x, gr.y + 0.2, gr.z, rand(-0.5, 0.5), rand(0.5, 1.6), rand(-0.5, 0.5), rand(0.25, 0.45), rand(0.07, 0.13), 1, -1, 0, RAMP.fire.from, RAMP.fire.to);
    gr.mesh.material = gr.blink > 0 ? MAT.solid(gr.def.lamp) : MAT.toon;
    gr.mesh.position.set(gr.x, gr.y, gr.z);
    if (!gr.stuck) gr.mesh.rotation.set(gr.t * 9, gr.t * 7, 0);
    if (gr.fuse <= 0) burst(gr);
  }
  for (let i = grenades.length - 1; i >= 0; i--) if (grenades[i].dead) grenades.splice(i, 1);
}
export function clearGrenades() { for (const g of grenades) gfx.scene.remove(g.mesh); grenades.length = 0; }

// ------------------------------------------------------------------ burning / corroding ground
const discGeo = (() => { const g = new THREE.CircleGeometry(1, 28); g.rotateX(-Math.PI / 2); return g; })();
const POOL_ACID = 0.5;   // opacity of the acid film
const POOL_GLOW = 0.75;  // opacity of the glowing heart of a fire pool
export const FirePools = {
  list: [],
  // fire: a black scorch under an orange glow. acid: a film of the Devourer's green with a pale glow.
  add(x, z, r, dur, owner = 'player', kind = 'fire', dmg = 9) {
    const y = Terrain.heightAt(x, z), fire = kind === 'fire';
    const scorch = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({ color: fire ? 0x000000 : ACCENT.acid.deep, transparent: true, opacity: fire ? 0.55 : POOL_ACID, depthWrite: false }));
    scorch.scale.set(r, 1, r); scorch.position.set(x, y + 0.03, z); scorch.renderOrder = 1; scorch.userData.sharedGeo = true;
    const glow = new THREE.Mesh(discGeo, MAT.glow(fire ? POOL_GLOW : 0.25, fire ? ACCENT.fire.mid : ACCENT.acid.core, !fire));
    glow.scale.set(r * 1.5, 1, r * 1.5); glow.position.set(x, y + 0.05, z); glow.renderOrder = 2; glow.userData.sharedGeo = true;
    gfx.scene.add(scorch, glow);
    // y follows the ground so the fire is drawn on it; burnY is where it was lit, and only that height burns the player
    this.list.push({ x, z, y, burnY: y, r, t: dur, dur, owner, kind, dmg, tick: 0, scorch, glow });
  },
  update(dt) {
    const pl = G.player;
    for (const f of this.list) {
      f.t -= dt; f.tick -= dt;
      const gy = Terrain.heightAt(f.x, f.z);            // the ground can rise or drop away under a pool
      f.scorch.visible = f.glow.visible = gy > -3;
      if (gy <= -3) continue;
      if (gy !== f.y) { f.y = gy; f.scorch.position.y = gy + 0.03; f.glow.position.y = gy + 0.05; }
      const k = clamp01(f.t / 0.6);
      f.glow.material.opacity = (f.kind === 'fire' ? POOL_GLOW : 0.3) * k * (0.85 + Math.sin(G.time * 17 + f.x) * 0.15);
      f.scorch.material.opacity = (f.kind === 'fire' ? 0.55 : POOL_ACID) * clamp01(f.t / 0.3);
      const fire = f.kind === 'fire', want = f.r * f.r * dt * (fire ? 9 : 2.5);
      const n = Math.min(14, perFrame(want));
      const heat = 0.45 + 0.55 * clamp01(f.t / 1.2);          // the flames sink as the pool burns out
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU, rr = Math.sqrt(Math.random()) * f.r, px = f.x + Math.cos(a) * rr, pz = f.z + Math.sin(a) * rr;
        if (fire) {   // a bed of flame tongues, with embers climbing out of it
          FX.flame(px, f.y + 0.02, pz, rand(0.6, 1.15) * heat, rand(0.4, 0.75));
          if (Math.random() < 0.3) FX.spawn(px, f.y + 0.5, pz, rand(-0.5, 0.5), rand(2.6, 5.2), rand(-0.5, 0.5), rand(0.5, 0.9), rand(0.06, 0.13), 1, -2.5, f.y, RAMP.ember.from, RAMP.ember.to);
        } else FX.spawn(px, f.y + 0.1, pz, 0, rand(0.6, 1.6), 0, rand(0.4, 0.7), rand(0.1, 0.2), 0.9, -1, f.y, RAMP.acid.from, RAMP.acid.to);
      }
      if (f.tick <= 0) {
        f.tick = 0.38;
        if (f.owner === 'player') hitEnemiesInCircle(f.x, f.z, f.r, f.dmg, { src: 'fire', quiet: true, y: f.y });
        if (pl && pl.alive && Math.hypot(pl.x - f.x, pl.z - f.z) < f.r && pl.y < f.burnY + 0.9) {
          pl.hurt(f.owner === 'player' ? 4 : f.dmg, { src: f.kind, pierce: true, quiet: true, noIFrames: true });
        }
      }
    }
    for (let i = this.list.length - 1; i >= 0; i--) if (this.list[i].t <= 0) { const f = this.list[i]; gfx.scene.remove(f.scorch, f.glow); f.scorch.material.dispose(); f.glow.material.dispose(); this.list.splice(i, 1); }
  },
  clear() { for (const f of this.list) { gfx.scene.remove(f.scorch, f.glow); f.scorch.material.dispose(); f.glow.material.dispose(); } this.list.length = 0; },
};

// ------------------------------------------------------------------ pickups
const ringGeo = (() => { const g = new THREE.RingGeometry(0.5, 0.62, 20); g.rotateX(-Math.PI / 2); return g; })();
const MODEL = { vial: 'vial', clip: 'clip', credit: 'credit', relic: 'relic', bag: 'bag' };

export const Pickups = {
  // kind: weapon | bag | vial | clip | credit | relic.  data: { weapon, trophy } | { type, count } | { n }
  // A trophy is an unclaimed weapon where its bearer fell: it stands in a shaft of light until it is claimed.
  spawn(kind, x, z, data = {}, o = {}) {
    const grp = new THREE.Group();
    const model = weaponModel(kind === 'weapon' ? data.weapon.def.model : kind === 'bag' ? GRENADES[data.type].model : MODEL[kind]);
    const inner = new THREE.Group();
    if (kind === 'weapon') { model.rotation.x = -Math.PI / 2; model.position.y = data.weapon.type === 'spear' ? 0.9 : 0.25; inner.rotation.z = 0.35; }
    if (kind === 'bag') { const sack = weaponModel('bag'); sack.scale.setScalar(1.5); inner.add(sack); model.position.set(0.12, 0.44, 0.1); model.scale.setScalar(1.15); }
    if (kind === 'relic') model.scale.setScalar(1.2);
    inner.add(model);
    grp.add(inner);
    const ring = new THREE.Mesh(ringGeo, MAT.tele(0.55)); ring.userData.sharedGeo = true; ring.renderOrder = 2;
    const s = kind === 'relic' ? 1.7 : kind === 'credit' ? 0.7 : 1.15;
    ring.scale.set(s, 1, s);
    grp.add(ring);
    if (kind === 'relic' || kind === 'vial') { const gl = glowSprite(kind === 'relic' ? 3.4 : 1.8, 0.5); gl.position.y = 0.9; grp.add(gl); }
    if (data.trophy) {
      const halo = glowSprite(3.6, 0.5), shaft = glowSprite(1, 0.55);
      halo.position.y = 0.9; shaft.scale.set(1.5, 9, 1); shaft.position.y = 3.2;
      grp.add(halo, shaft); ring.scale.set(2.1, 1, 2.1);
    }
    gfx.scene.add(grp);
    const d = Math.min(R - 1.2, Math.hypot(x, z)) / (Math.hypot(x, z) || 1);
    const p = { kind, x: x * (d || 1), z: z * (d || 1), y: 0, data, grp, inner, ring, t: rand(0, 6), age: 0, dead: false, life: o.life ?? (kind === 'credit' ? 14 : kind === 'vial' ? 30 : 1e9), from: o.from || null, hop: o.from ? 0 : 1, block: o.block || null };
    if (o.from) { p.fx = o.from.x; p.fy = o.from.y; p.fz = o.from.z; }
    G.pickups.push(p);
    return p;
  },
  update(dt) {
    const pl = G.player;
    for (const p of G.pickups) {
      p.t += dt; p.age += dt;
      if (p.block) { const c = Terrain.centreOf(p.block); p.x = c.x; p.z = c.z; if (!p.block.active) p.grp.visible = false; else p.grp.visible = true; }
      const gy = Terrain.heightAt(p.x, p.z);
      let x = p.x, z = p.z, y = gy;
      if (p.hop < 1) { // arcs out from where it was thrown / dropped
        p.hop = Math.min(1, p.hop + dt * 2.2);
        const k = p.hop;
        x = p.fx + (p.x - p.fx) * k; z = p.fz + (p.z - p.fz) * k; y = p.fy + (gy - p.fy) * k + Math.sin(k * Math.PI) * 2.6;
        if (k >= 1) { FX.dust(p.x, p.z, 3, gy + 0.1); Audio.play('thunk'); }
      }
      p.y = gy;
      if (gy < -3 && p.kind !== 'relic') p.life = 0;                  // fell into the void
      p.grp.position.set(x, y + 0.05, z);
      p.inner.position.y = 0.45 + Math.sin(p.t * 2.4) * 0.12;
      p.inner.rotation.y = p.t * 1.4;
      p.ring.material.opacity = 0.35 + Math.sin(p.t * 4) * 0.2;
      if (p.life < 3) p.grp.visible = Math.sin(p.age * 22) > -0.3;
      p.life -= dt;
      if (p.life <= 0) p.dead = true;
      // walk-over collection
      if (!p.dead && p.hop >= 1 && pl && pl.alive && !pl.mount && Math.abs(pl.y - gy) < 1.3) {
        const d = Math.hypot(pl.x - p.x, pl.z - p.z);
        if (d < (p.kind === 'credit' || p.kind === 'relic' ? 1.5 : 1.05) && pl.autoCollect(p)) p.dead = true;
      }
    }
    for (let i = G.pickups.length - 1; i >= 0; i--) if (G.pickups[i].dead) { const p = G.pickups[i]; disposeTree(p.grp); p.ring.material.dispose(); G.pickups.splice(i, 1); }
  },
  // nearest thing the player could take with the pickup button
  nearest(pl, range = 1.9) {
    let best = null, bd = range;
    for (const p of G.pickups) {
      if (p.dead || p.hop < 1 || (p.kind !== 'weapon' && p.kind !== 'bag')) continue;
      if (Math.abs(pl.y - p.y) > 1.3) continue;
      const d = Math.hypot(pl.x - p.x, pl.z - p.z);
      if (d >= range) continue;
      const k = d - (p.data.trophy ? range : 0);          // an unclaimed weapon comes before anything else in reach
      if (k < bd) { bd = k; best = p; }
    }
    return best;
  },
  // an unclaimed weapon still waiting on the ground
  trophy() { return G.pickups.find((p) => p.data.trophy && !p.dead) || null; },
  clear(keep) {
    for (const p of G.pickups) { if (keep && keep(p)) continue; disposeTree(p.grp); p.dead = true; }
    G.pickups = G.pickups.filter((p) => !p.dead);
  },
};

// A weapon / supply scatter used by rounds and dying enemies. (Credits are paid directly, not dropped.)
export function dropLoot(x, z, o = {}) {
  const from = { x, y: (o.y ?? 0) + 1, z };
  const at = () => { const a = Math.random() * TAU, d = rand(0.8, 1.8); return [x + Math.cos(a) * d, z + Math.sin(a) * d]; };
  if (o.weapon) { const [px, pz] = at(); Pickups.spawn('weapon', px, pz, { weapon: o.weapon, trophy: !!o.trophy }, { from }); }
  if (o.vial) { const [px, pz] = at(); Pickups.spawn('vial', px, pz, {}, { from }); }
  if (o.bag) { const [px, pz] = at(); Pickups.spawn('bag', px, pz, o.bag, { from }); }
  if (o.clip) { const [px, pz] = at(); Pickups.spawn('clip', px, pz, {}, { from }); }
}
void WEAPONS;
