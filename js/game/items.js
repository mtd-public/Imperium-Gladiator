// Things that fly, lie on the ground, or burn: projectiles, grenades, fire
// pools and pickups.

import { THREE, gfx, MAT, Geo, hue, glowSprite, disposeTree } from '../core/gfx.js';
import { G } from '../state.js';
import { ACCENT, SHADES, RAMP } from '../config.js';
import { rand, TAU, clamp01, angDiff, perFrame } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Marks, BED, POOL, Blobs, HALO, STAR, haloOf } from '../core/sprites.js';
import { Audio } from '../core/audio.js';
import { Terrain } from '../world/terrain.js';
import { weaponModel } from '../items/models.js';
import { WEAPONS, GRENADES, makeWeapon, modelOf } from '../items/weapons.js';
import { beyond, edge, explode, hitEnemiesInCircle, nearestEnemy } from './combat.js';
import { Epic, shimmer } from './epic.js';
import { Props, Shards } from '../world/props.js';
import { kickUp, hole } from './strikes.js';
import { Scars, SOOT, CRATER, CRACKS } from '../world/scars.js';

// ------------------------------------------------------------------ projectiles
const slugGeo = new Geo({ dye: 'iron' }).box(0.2, 0.2, 0.6, { v: 0.4 }).build();
const blobGeo = new THREE.IcosahedronGeometry(0.3, 0);

// Shots are where the picture breaks into colour. The gladiator's las bolts burn cyan and their
// bolt-gun slugs amber; every hostile bolt, whoever fires it, is magenta; the Devourer spits acid
// green. Spears, hurled guns and webs are plain matter and stay grey.
const SHOT = {
  las:  { id: 'las',  acc: ACCENT.las,  ramp: RAMP.las,  halo: 1.7, trail: 0.05, tail: [2.6, 0.3],  star: 0.62 },
  bolt: { id: 'bolt', acc: ACCENT.bolt, ramp: RAMP.bolt, halo: 2.2, trail: 0.07, tail: [1.9, 0.5],  star: 0.95, smoke: true },
  foe:  { id: 'foe',  acc: ACCENT.foe,  ramp: RAMP.foe,  halo: 1.9, trail: 0.05, tail: [1.7, 0.42], star: 0.75 },
  acid: { id: 'acid', acc: ACCENT.acid, ramp: RAMP.acid, halo: 2.6, trail: 0.16, tail: [1.5, 0.62], star: 0 },
};      // tail: length and width of the streak behind it. star: size of the flash where it starts and ends
// A coloured shot carries its colour in its geometry (self-lit vertex colours, see glowPatch in
// gfx.js), so no light, pigment or Wrath can grey it: a hot head on a body of the full hue.
// Built once per kind and accent; the nose points along +Z, the way place() aims the mesh.
const shotGeos = new Map(), NOSE = [Math.PI / 2, 0, 0];
function shotGeo(kind, look) {
  const key = kind + ':' + look.id;
  let geo = shotGeos.get(key);
  if (!geo) {
    const g = new Geo(), A = look.acc, heart = look.id === 'foe' ? 0xfff2fa : A.hot;       // a hostile shot has a white heart: no floor, and no eye that takes magenta for grey, can lose it
    if (kind === 'laser') {
      g.box(0.09, 1.0, 0.09, { p: [0, 0, -0.125], r: NOSE, c: [A.mid, A.core] });
      g.box(0.1, 0.25, 0.1, { p: [0, 0, 0.5], r: NOSE, c: [A.core, heart] });
      if (look.id === 'foe') g.box(0.1, 0.62, 0.05, { p: [0, 0.035, 0.12], r: NOSE, c: heart, ink: 0 });
    } else if (kind === 'bolt') {
      g.box(0.2, 0.46, 0.2, { p: [0, 0, -0.07], r: NOSE, c: [A.deep, A.core] });
      g.cone(0.14, 0.26, 4, { p: [0, 0, 0.29], r: NOSE, c: [A.core, heart] });
      if (look.id === 'foe') g.box(0.13, 0.36, 0.08, { p: [0, 0.09, 0.02], r: NOSE, c: heart, ink: 0 });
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
// A gob of poison flies in the colour of the poison.
const fumeLook = (hue) => (TINTS['fume_' + hue] ||= { ...SHOT.acid, id: 'fume_' + hue, acc: { ...SHADES[hue] }, ramp: RAMP['fume_' + hue] });
// An epic gun's shots fly in the colour of its modifier.
export function tinted(look, E) {
  const key = look.id + ':' + E.pal;
  return (TINTS[key] ||= { ...look, id: E.pal, acc: E.acc, ramp: RAMP[E.pal], halo0: null });
}
const TINTS = {};
// The flash at the mouth of a gun: a star, a jet of flame along the barrel, a spit of sparks in the shot's
// colour, and the light of it on whoever stands near.
export function muzzleFlash(x, y, z, ang, look, n = 4) {
  if (!look) return;
  const pal = look.id, c = Math.cos(ang), s = Math.sin(ang);
  FX.star(x + c * 0.1, y, z + s * 0.1, (look.star || 0.7) * 1.25, pal, { dur: 0.08, points: look.smoke ? 6 : 9 });
  if (look.smoke) {                      // the bolt gun: a slug goes one way, fire out of the vents to either side, and the empty case over the shoulder
    for (const q of [-1, 1]) FX.flame(x - c * 0.25, y, z - s * 0.25, 1.15, 0.1, { ang: ang + 1.35 * q, pal, wide: 0.42, pull: 0.3 });
    FX.spray(x + c * 0.2, y, z + s * 0.2, 1.35, pal, { n: 9, dur: 0.12 }); FX.gust(x + c * 0.5, y, z + s * 0.5, c, 0, s, 0.6, 'dust', { vx: c * 5, vz: s * 5, dur: 0.24 });
    Shards.throw('metal', x - c * 0.5, y + 0.1, z - s * 0.5, 1, { ang: ang + 1.9, spread: 0.25, speed: 4.2, up: 6, size: 0.42, y0: y });
  } else {                               // the laser: a needle of light, and the air it rings like a bell
    FX.cut(x + c * 1.1, y, z + s * 1.1, c, 0, s, 1.9, pal, { wide: 0.09, dur: 0.09, grow: 1.5 });
    FX.gust(x + c * 0.25, y, z + s * 0.25, c, 0, s, 0.34, pal, { dur: 0.18, grow: 2.3, vx: c * 2, vz: s * 2 });
  }
  FX.flame(x, y, z, look.star * 1.9 || 1.2, 0.1, { ang, pal, wide: 0.5, pull: 0.3 });
  FX.flare(x, y, z, { size: 1.7, grow: 1.5, dur: 0.12, color: look.acc.core, opacity: 0.5 });
  FX.light(x, y + 0.3, z, { color: look.acc.core, r: 4.5, power: 1.8, dur: 0.12 });
  if (look.smoke) for (let i = 0; i < 2; i++) FX.smoke(x + c * (0.2 + i * 0.3), y + 0.1, z + s * (0.2 + i * 0.3), 0.17, 0.5, { pal: 'dust', vx: c * 1.6, vz: s * 1.6, vy: 0.9, delay: 0.05 + i * 0.03, h: 1 });
  FX.burst(x, y, z, { n, speed: 6, up: 1.5, size: 0.08, life: 0.16, grav: 4, dirX: Math.cos(ang), dirZ: Math.sin(ang), cone: 0.4, ramp: look.ramp });
}

// A coloured shot's body, and the halo and light of its own colour that ride with it (not parented: the mesh turns, a
// halo must not). Called again when a shot changes sides, since its colour says whose it is.
function dress(p) {
  const plain = p.fume ? fumeLook(p.fume) : shotLook(p.kind, p.owner), L = p.look = plain && p.epic && p.owner === 'player' ? tinted(plain, p.epic) : plain;
  if (!L) return;
  if (p.mesh) gfx.scene.remove(p.mesh);
  dropHalo(p);
  p.mesh = new THREE.Mesh(shotGeo(p.kind, L), MAT.toon); p.mesh.userData.sharedGeo = true;
  if (!L.halo0) { L.halo0 = glowSprite(L.halo, 0.6, L.acc.core, false); L.halo0.material.depthTest = false; }
  p.halo = L.halo0.clone();              // shares the template's geometry and material
  p.lamp = FX.light(p.x, p.y, p.z, { color: L.acc.core, r: 3.4, power: 0.9 });
  gfx.scene.add(p.mesh, p.halo);
}
// o: { kind, x, y, z, ang, speed, vy, owner, from (who fired it), dmg, pierce, grav, life, kb, stun, weapon, r, slow, pool,
//      fume (the colour of the poison it is made of), aloft (it touches nobody until it comes down), spin (turns end over end), backstab (what it is worth in the back), way ('above' or 'below'), epic (an entry of EPICS), shard (a half of a bolt that broke), splash (radius of the burst where it strikes), but (whom it cannot hit) }
export function spawnProjectile(o) {
  let mesh = null;
  const k = o.kind, look = shotLook(k, o.owner || 'enemy');
  if (!look) {
    if (k === 'spear') mesh = weaponModel(o.weapon ? modelOf(o.weapon) : 'spear');
    else if (k === 'thrown') mesh = weaponModel(o.weapon ? modelOf(o.weapon) : 'laser') || new THREE.Mesh(slugGeo, MAT.toon);
    else if (k === 'web') { mesh = new THREE.Mesh(blobGeo, MAT.white); mesh.scale.setScalar(0.8); }
    else { mesh = new THREE.Mesh(blobGeo, MAT.black); mesh.scale.setScalar(o.size ?? 1); }
    mesh.userData.sharedGeo = true;
    mesh.castShadow = k === 'spear' || k === 'thrown';
    gfx.scene.add(mesh);
  }
  const p = {
    kind: k, x: o.x, y: o.y ?? 1.1, z: o.z, vx: Math.cos(o.ang) * o.speed, vz: Math.sin(o.ang) * o.speed, vy: o.vy ?? 0,
    owner: o.owner || 'enemy', dmg: o.dmg ?? 10, pierce: o.pierce ?? 0, grav: o.grav ?? 0, life: o.life ?? 2.2,
    kb: o.kb ?? 4, stun: o.stun ?? 0, weapon: o.weapon || null, r: o.r ?? 0.35, slow: o.slow || 0, pool: o.pool || 0,
    mesh, hit: new Set(), fume: o.fume || null, spin: k === 'thrown' ? rand(14, 20) : o.spin || 0, backstab: o.backstab || 0, t: 0, dead: false, src: o.src || 'shot', onLand: o.onLand || null,
    look: null, halo: null, lamp: null, seed: rand(0, 40), from: o.from || null, mark: null,
    way: o.way || null, epic: o.epic || null, aloft: !!o.aloft, shard: !!o.shard, splash: o.splash || 0, back: false, prey: null,
  };
  if (o.but) p.hit.add(o.but);
  dress(p);
  if (k === 'spit') { p.mesh.scale.setScalar(o.size ?? 1); p.mesh.visible = false; }          // drawn as a wobbling glob instead (updateProjectiles)
  place(p);
  G.projectiles.push(p);
  return p;
}
// A hostile shot turned back by the gladiator's blade (Player.deflect). From here on it is theirs: in their colour, and
// with more force than it came with. It flies at whatever loosed it, if that still stands, or at whoever is nearest its way back.
export function returnShot(p, dmg) {
  const back = Math.atan2(-p.vz, -p.vx), sp = Math.hypot(p.vx, p.vz) * 1.3, src = p.from;
  const to = src && !src.dead && src.alive !== false && !src.untargetable ? src : nearestEnemy(p.x, p.z, 26, back, 1.2);
  let ang = back, vy = 0;
  if (to) {
    const T = Math.max(0.05, Math.hypot(to.x - p.x, to.z - p.z) / sp), tx = to.x + (to.vx || 0) * T, tz = to.z + (to.vz || 0) * T;
    ang = Math.atan2(tz - p.z, tx - p.x); vy = (to.y + (to.height ?? 2) * 0.5 - p.y) / T;
  }
  Object.assign(p, { vx: Math.cos(ang) * sp, vz: Math.sin(ang) * sp, vy, grav: 0, owner: 'player', src: 'deflect', dmg, kb: 7, stun: 0.5, pierce: 0, life: 1.8, t: 0, mark: to && to.jam ? to : null });
  p.hit.clear();
  dress(p); place(p);
}
function dropHalo(p) { if (p.halo) { gfx.scene.remove(p.halo); p.halo = null; } if (p.lamp) p.lamp.dead = true; }
// where a coloured shot ends: a bloom of its colour and a few sparks
function shotImpact(p, n = 5) {
  const L = p.look;
  if (!L) return;
  const pal = L.id, back = Math.atan2(-p.vz, -p.vx), gy = Terrain.heightAt(p.x, p.z);
  FX.flare(p.x, p.y, p.z, { size: L.halo * 0.8, grow: 1.8, dur: 0.16, color: L.acc.core, opacity: 0.55 });
  FX.light(p.x, p.y + 0.4, p.z, { color: L.acc.core, r: 4.2, power: 1.5, dur: 0.2 });
  if (L.star) {
    FX.star(p.x, p.y, p.z, L.star * 1.15, pal, { dur: 0.1, points: 9 }); FX.spray(p.x, p.y, p.z, L.star * 1.7, pal, { n: 10, dur: 0.14 });
    if (L.smoke) FX.gust(p.x, p.y, p.z, Math.cos(back), 0, Math.sin(back), 0.6, pal, { dur: 0.2, grow: 2 });
    if (p.y - gy < 0.35) hole(p.x, p.z, gy, L.smoke ? 0.75 : 0.42, back);
    for (let i = 0; i < 2; i++) FX.smoke(p.x, p.y + 0.1, p.z, 0.17, 0.4, { pal: 'dust', vx: Math.cos(back) * rand(0.5, 2.4), vz: Math.sin(back) * rand(0.5, 2.4), delay: 0.04, h: p.y - gy });
    if (p.y - gy < 0.3 && gy > -3) FX.scorch(p.x, gy, p.z, 0.55, { pal, dur: 2.4, heat: 0.7 });
    if (n) FX.burst(p.x, p.y, p.z, { n: n * 2, speed: 8, up: 4.5, size: 0.06, life: 0.3, grav: 18, ramp: L.ramp, dirX: Math.cos(back), dirZ: Math.sin(back), cone: 1.2, floorY: gy });
  } else {                             // a glob bursts: a crown of drops around a splash
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + rand(0, 1); FX.smoke(p.x + Math.cos(a) * 0.2, p.y + 0.15, p.z + Math.sin(a) * 0.2, rand(0.22, 0.34), rand(0.24, 0.4), { pal, vx: Math.cos(a) * 2.6, vz: Math.sin(a) * 2.6, vy: rand(1, 3), rise: -8, h: 0.2 }); }
    if (n) FX.burst(p.x, p.y + 0.1, p.z, { n, speed: 5.5, up: 6, size: 0.17, life: 0.5, grav: 20, ramp: L.ramp, floorY: gy });
  }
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
    // a throw wears it a little; then it lies where it fell, or stands in whoever it hit
    if (!p.back) p.weapon.dur -= p.weapon.def.toss.wear;
    if (p.weapon.dur <= 0) { FX.debris(p.x, p.y, p.z, 6, [0.3, 0.9]); Audio.play('break'); }
    else if (p.into) Stuck.add(p);
    else lodge(p);
  } else if (p.kind === 'spear' && p.owner === 'enemy' && landed && Math.random() < 0.55) {
    p.weapon = makeWeapon('spear', 0.4); lodge(p);
  } else if (p.kind === 'thrown') {
    Audio.play('clang');
    const w = p.weapon;
    // an epic gun is not so easily broken: it lies there with some of its clip back, less each time
    if (w && w.epic && Terrain.heightAt(p.x, p.z) > -3 && (w.maxAmmo = Math.floor(w.maxAmmo * 0.7)) >= 3) { w.ammo = w.maxAmmo; Pickups.spawn('weapon', p.x, p.z, { weapon: w }); }
    else FX.debris(p.x, p.y, p.z, 5, [0.2, 0.7]);
  }
  if (p.pool) FirePools.add(p.x, p.z, p.pool, 4, p.owner, 'acid');
}

// A blade that hit nobody stands in the ground at the slant it came down with. One that went over the edge, or into the lava,
// is not lost: it comes down on solid ground, as near as there is any.
function lodge(p) {
  const y = Terrain.heightAt(p.x, p.z), pl = G.player, from = { x: p.x, y: p.y, z: p.z };
  let to = null;
  if (y < -3) to = pl;
  else if (Terrain.flood.type === 'lava' && y < 0.3) { const b = Terrain.nearestSafe(p.x, p.z); to = b ? Terrain.centreOf(b) : pl; }
  if (to) Pickups.spawn('weapon', to.x, to.z, { weapon: p.weapon }, { from });
  else Pickups.spawn('weapon', p.x, p.z, { weapon: p.weapon }, { planted: Math.atan2(p.vz, p.vx) });
}
// a slug fired down from the air bursts where it strikes, and stings whoever stands about
function spatter(p, e) {
  const y = Terrain.heightAt(p.x, p.z), L = p.look;
  hitEnemiesInCircle(p.x, p.z, p.splash, p.dmg * 0.4, { kb: 6, stun: 0.2, src: 'shot', way: p.way, skip: e ? new Set([e, e.proxy || e]) : null });
  FX.ring(p.x, p.z, 0.3, p.splash, 0.24, { y, color: L.acc.core }); FX.dust(p.x, p.z, 7, y + 0.1, 3.5); FX.debris(p.x, y + 0.2, p.z, 4, [0.2, 0.6]); FX.shake(0.25);
}
// A shot of the gladiator's has struck something (e), or come down. What its make adds to that:
function strikes(p, e) {
  if (p.splash) spatter(p, e);
  const turn = p.epic && !p.back && Epic.shot(p, e);
  if (turn) for (const a of turn) spawnProjectile({ kind: p.kind, x: p.x, y: Math.max(p.y, Terrain.heightAt(p.x, p.z) + 0.6), z: p.z, ang: Math.atan2(p.vz, p.vx) + a, speed: Math.max(20, Math.hypot(p.vx, p.vz)), owner: 'player', dmg: p.dmg * 0.6, kb: p.kb, src: p.src, way: p.way, epic: p.epic, shard: true, but: e.proxy || e, life: 1 });
}
// Homeward: when its flight is over it comes back to the hand that threw it, through whoever is between.
function turnBack(p) {
  p.back = true; p.life = 4; p.grav = 0; p.pierce = 99; p.hit.clear(); p.dmg *= 0.6; p.stun = 0.2;
  p.weapon.dur -= p.weapon.def.toss.wear;
  FX.star(p.x, p.y, p.z, 0.8, p.epic.pal, { dur: 0.12 }); Audio.play('return');
}
function comeBack(p, dt) {
  const pl = G.player, dx = pl.x - p.x, dy = pl.y + 1.2 - p.y, dz = pl.z - p.z, d = Math.hypot(dx, dy, dz) || 1, sp = 30;
  if (d < sp * dt + 0.7) {
    if (p.weapon.dur > 0 && pl.catchBack(p.weapon)) { p.weapon = null; p.kind = 'caught'; }
    p.x = pl.x; p.z = pl.z; p.y = pl.y + 1;
    killProjectile(p, false); return true;
  }
  p.vx = (dx / d) * sp; p.vy = (dy / d) * sp; p.vz = (dz / d) * sp;
  return false;
}

// ------------------------------------------------------------------ thrown blades standing in the bodies they hit
// They go where the body goes. When it falls the blade can be picked up off it; while it stands, the gladiator can tear the
// blade out (Player.pullOut); and in the end it works loose of itself.
export const Stuck = {
  list: [],
  add(p) {
    const e = p.into, w = p.weapon, mesh = weaponModel(modelOf(w)), f = e.facing || 0, v = Math.hypot(p.vx, p.vy, p.vz) || 1, h = Math.atan2(p.vz, p.vx), deep = w.type === 'spear' ? 0.35 : 0.05;
    const dx = p.x + (p.vx / v) * deep - e.x, dz = p.z + (p.vz / v) * deep - e.z, d = Math.min(Math.hypot(dx, dz), e.r * 0.75), a = Math.atan2(dz, dx) - f;
    mesh.userData.sharedGeo = true; mesh.castShadow = true; mesh.rotation.order = 'YXZ'; mesh.scale.setScalar(1.12);
    gfx.scene.add(mesh);
    const top = (e.height || 2) * 0.72, s = { e, weapon: w, mesh, d, a, y: Math.min(top, Math.max(0.5, p.y - e.y)), turn: h - f, pitch: -Math.asin(p.vy / v), t: 0 };
    this.list.push(s); this.place(s);
  },
  place(s) {
    const e = s.e, f = e.facing || 0, m = s.mesh, q = Math.min(1, s.t * 4), shake = Math.sin(s.t * 60) * 0.09 * (1 - q);        // it quivers where it struck
    m.position.set(e.x + Math.cos(f + s.a) * s.d, e.y + s.y * (e.dazeT > 0 || e.downT > 0 ? 0.75 : 1), e.z + Math.sin(f + s.a) * s.d);
    m.rotation.set(s.pitch + shake, Math.PI / 2 - (f + s.turn), 0);
  },
  take(s) { gfx.scene.remove(s.mesh); this.list.splice(this.list.indexOf(s), 1); },
  // out of the body and onto the ground beside it
  drop(s, fling) {
    const m = s.mesh.position, e = s.e, k = fling ? e.r + rand(0.6, 1.2) : 0, a = rand(0, TAU);
    this.take(s);
    Pickups.spawn('weapon', e.x + Math.cos(a) * k, e.z + Math.sin(a) * k, { weapon: s.weapon }, fling ? { from: { x: m.x, y: m.y, z: m.z } } : {});
  },
  near(pl, reach) {
    let best = null, bd = reach;
    for (const s of this.list) { const d = Math.hypot(s.e.x - pl.x, s.e.z - pl.z) - s.e.r; if (s.e.alive && d < bd && Math.abs(s.e.y - pl.y) < 1.6) { bd = d; best = s; } }
    return best;
  },
  update(dt) {
    for (const s of [...this.list]) {
      const e = s.e, body = e.proxy || e;
      s.t += dt;
      if (!body.alive) { if (body.deadT > 0.35 || !G.enemies.includes(e)) this.drop(s, false); else this.place(s); }
      else if (!G.enemies.includes(e) || e.untargetable || e.gift || s.t > 9) this.drop(s, true);       // ridden away, gone under, or shaken loose
      else this.place(s);
    }
  },
  clear() { for (const s of this.list) gfx.scene.remove(s.mesh); this.list.length = 0; },
};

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
    if (beyond(x, z, 0.2, true) > 0) return { pts, end: 'wall', foe: null };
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
    if (p.back && comeBack(p, dt)) continue;
    if (p.epic && p.epic.mod === 'seek') Epic.steer(p, dt);
    if (p.grav) p.vy -= p.grav * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    const L = p.look;
    for (let n = L ? perFrame(dt * (p.kind === 'spit' ? 22 : 30)) : 0, i = 0; i < n; i++) {   // sparks shed on the way; spit drips
      const k = dt * (i / n), wx = p.x - p.vx * k, wy = p.y - p.vy * k, wz = p.z - p.vz * k;
      if (p.kind === 'spit') FX.spawn(wx + rand(-0.2, 0.2), wy, wz + rand(-0.2, 0.2), p.vx * 0.2, -1, p.vz * 0.2, 0.45, L.trail, 1, 14, Terrain.heightAt(wx, wz), L.ramp.from, L.ramp.to, 'drop');
      else FX.spawn(wx, wy, wz, p.vx * 0.12 + rand(-1, 1), rand(-0.6, 1), p.vz * 0.12 + rand(-1, 1), 0.24, L.trail, 1, 2, 0, L.ramp.from, L.ramp.to);
    }
    if (L && dt > 0) {
      const far = Math.min(1, (p.t * Math.hypot(p.vx, p.vz)) / L.tail[0]) * (p.kind === 'spit' ? p.mesh.scale.x : 1);      // it draws out as the shot leaves the barrel
      const back = L.id === 'foe' ? Math.min(0.42, p.t * 9) / Math.hypot(p.vx, p.vy, p.vz) : 0;                            // a hostile shot's white heart must lie bare: its streak hangs on behind
      FX.tail(p.x - p.vx * back, p.y - p.vy * back, p.z - p.vz * back, p.vx, p.vy, p.vz, L.tail[0] * far, L.tail[1] * (p.kind === 'spit' ? p.mesh.scale.x : 1), L.id, p.seed);
      if (p.kind === 'spit') FX.glob(p.x, p.y, p.z, 0.42 * p.mesh.scale.x, L.id, p.seed + p.t * 0.4);
      p.lamp.x = p.x; p.lamp.y = p.y + 0.3; p.lamp.z = p.z;
    }
    if (p.kind === 'spear' && !L && dt > 0) {       // a spear bores through the air: a streak behind it, and ring after ring torn open around the shaft
      const v = Math.hypot(p.vx, p.vy, p.vz) || 1, foe = p.owner !== 'player';
      if (!p.epic) FX.tail(p.x, p.y, p.z, p.vx, p.vy, p.vz, Math.min(2.8, p.t * v), 0.26, foe ? 'ire' : 'gust', p.seed);
      p.bore = (p.bore || 0) + v * dt;
      if (p.bore > 2.1) { p.bore = 0; FX.gust(p.x - p.vx / v, p.y - p.vy / v, p.z - p.vz / v, p.vx / v, p.vy / v, p.vz / v, 0.42, p.epic ? p.epic.pal : foe ? 'ire' : 'gust', { dur: 0.26, grow: 2, vx: p.vx * 0.12, vz: p.vz * 0.12 }); }
    }
    if (p.epic && !L && dt > 0) {        // an epic spear draws its light behind it
      FX.tail(p.x, p.y, p.z, p.vx, p.vy, p.vz, 2.6, 0.32, p.epic.pal, p.seed);
      shimmer(p.epic, p.x, p.y, p.z, dt * 3);
    }
    const gy = Terrain.heightAt(p.x, p.z), homes = p.epic && p.epic.mod === 'return' && p.weapon && p.weapon.dur > p.weapon.def.toss.wear && !p.back;
    if (p.life <= 0) { if (homes) { turnBack(p); continue; } killProjectile(p, false); continue; }
    if (beyond(p.x, p.z, 0.2, true) > 0 && !p.back) {
      if (homes) { turnBack(p); continue; }
      if (p.owner === 'player') strikes(p, null);
      // steel strikes sparks from the wall; a web is only a soft grey puff
      if (p.kind === 'web') for (let i = 0; i < 3; i++) FX.smoke(p.x, p.y, p.z, 0.26, 0.4, { pal: 'white', vx: rand(-2, 2), vz: rand(-2, 2), h: 1 });
      else if (!L) FX.sparks(p.x, p.y, p.z, 4);
      killProjectile(p, true); continue;
    }
    if (p.y <= gy + 0.08 && !p.back) {
      p.y = gy + 0.08;
      if (homes && gy > -3) { turnBack(p); continue; }
      if (p.owner === 'player') strikes(p, null);
      if (p.kind !== 'laser' && p.kind !== 'bolt') Audio.play('thunk');
      if (p.kind === 'spear') { const h = Math.atan2(p.vz, p.vx); if (gy > -3) { Scars.add(CRACKS, p.x, p.z, h, 0.8, 0.8, 0.8); Scars.add(CRATER, p.x, p.z, h, 0.5, 0.4, 0.8); } kickUp(p.x, p.z, gy, h + Math.PI, 4, 3.5, 0.18, 0.9); FX.spray(p.x, gy + 0.2, p.z, 0.9, 'white', { n: 9, dur: 0.12 }); }
      FX.dust(p.x, p.z, 3, gy + 0.1);
      killProjectile(p, true); continue;
    }
    if (Props.shot(p, p.x, p.y - gy, p.z) && !p.back) { if (homes) { turnBack(p); continue; } if (p.owner === 'player') strikes(p, null); if (!L) FX.sparks(p.x, p.y, p.z, 4); killProjectile(p, true); continue; }
    if (p.owner !== 'player' && !p.aloft && pl && pl.alive && pl.parries(p)) pl.deflect(p);
    if (p.owner === 'player') {
      if (p.mark && Math.hypot(p.mark.x - p.x, p.mark.z - p.z) < 0.8) { p.mark.jam(); killProjectile(p, true); continue; }      // back into the gun that fired it
      for (const e of G.enemies) {
        if (!e.alive || e.untargetable || p.hit.has(e) || (e.proxy && p.hit.has(e.proxy))) continue;
        if (!touches(e, p.x, p.y, p.z, p.r)) continue;
        p.hit.add(e); if (e.proxy) p.hit.add(e.proxy);
        let dmg = p.dmg;
        if (p.backstab && e.facing !== undefined && p.way !== 'above' && Math.abs(angDiff(e.facing, Math.atan2(p.vz, p.vx))) < 1) { dmg *= p.backstab; FX.text(e.x, e.y + (e.height || 2) + 0.9, e.z, 'BACKSTAB', 'word'); }
        const bit = e.hurt(dmg, { fromX: p.x - p.vx * 0.05, fromZ: p.z - p.vz * 0.05, kb: p.kb, stun: p.stun, src: p.src, way: p.way, mod: p.epic ? p.epic.mod : null });
        if (p.kind === 'spear') { const v = Math.hypot(p.vx, p.vy, p.vz) || 1, ux = p.vx / v, uy = p.vy / v, uz = p.vz / v; FX.cut(p.x + ux, p.y + uy, p.z + uz, ux, uy, uz, 2.2, p.epic ? p.epic.pal : 'gust', { wide: 0.1, dur: 0.2 }); FX.spray(p.x, p.y, p.z, 1.3, 'white', { n: 11, dur: 0.16 }); FX.gust(p.x + ux * 0.8, p.y, p.z + uz * 0.8, ux, uy, uz, 0.8, 'gust', { dur: 0.26, vx: ux * 5, vz: uz * 5 }); if (p.owner === 'player') { FX.kick(Math.atan2(uz, ux), 0.26); FX.hitstop(0.05); } }
        if (p.owner === 'player') strikes(p, e);
        if (p.pierce-- <= 0) { if (homes) { turnBack(p); break; } if (bit) p.into = e; killProjectile(p, true); break; }      // into: a shield that turned it keeps nothing
        shotImpact(p, 3);   // punched straight through: mark the hit and fly on
      }
    } else if (pl && pl.alive && !p.aloft) {
      if (Math.hypot(pl.x - p.x, pl.z - p.z) < pl.r + p.r && p.y > pl.y - 0.2 && p.y < pl.y + 2.1) {
        const took = pl.hurt(p.dmg, { fromX: p.x - p.vx * 0.05, fromZ: p.z - p.vz * 0.05, kb: p.kb, src: p.src });
        if (took && p.slow) pl.slowT = Math.max(pl.slowT, p.slow);
        if (took && p.look && pl.earlyT > 0 && pl.alive) FX.text(pl.x, pl.y + 3, pl.z, 'TOO SOON', 'dim');
        if (took || !pl.rolling) { killProjectile(p, true); continue; }
      }
    }
    if (!p.dead) place(p);
  }
  for (let i = list.length - 1; i >= 0; i--) if (list[i].dead) list.splice(i, 1);
}
// the blade the gladiator has in the air, taken out of it
export function flying() {
  const p = G.projectiles.find((q) => q.kind === 'spear' && q.weapon && q.owner === 'player' && !q.dead && q.weapon.dur > 0);
  if (!p) return null;
  p.dead = true; gfx.scene.remove(p.mesh); dropHalo(p);
  return p.weapon;
}
export function clearProjectiles() {
  for (const p of G.projectiles) if (p.kind === 'spear' && p.weapon && !p.dead && p.weapon.dur > 0) G.player.catchBack(p.weapon);        // a thrown blade still in the air when the round ends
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
  const over = beyond(gr.x, gr.z, 0.4);
  if (over > 0) { const dot = gr.vx * edge.x + gr.vz * edge.z; if (dot < 0) { gr.vx -= 1.6 * dot * edge.x; gr.vz -= 1.6 * dot * edge.z; } gr.x += edge.x * over; gr.z += edge.z * over; }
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
    FX.firewash(gr.x, Terrain.heightAt(gr.x, gr.z), gr.z, r);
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
      if (end === 'lost' || (Terrain.deep && !gr.stuck && Terrain.deep.swallows(gr))) { gr.dead = true; gfx.scene.remove(gr.mesh); continue; }
    }
    gr.fuse -= dt;
    gr.beep -= dt;
    gr.blink = (gr.blink || 0) - dt;
    if (gr.fuse < 90 && gr.beep <= 0) {   // each beep: the whole shell flashes its lamp colour and spits a spark
      gr.beep = Math.max(0.07, gr.fuse * 0.22); Audio.play('fuse'); gr.blink = 0.05;
      FX.burst(gr.x, gr.y + 0.25, gr.z, { n: 3, speed: 1.6, up: 3, size: 0.05, life: 0.25, grav: 6, ramp: RAMP.spark });
      FX.flare(gr.x, gr.y + 0.1, gr.z, { size: 1.1, grow: 1.8, dur: 0.12, color: gr.def.lamp, opacity: 0.7 });
      FX.light(gr.x, gr.y + 0.4, gr.z, { color: gr.def.lamp, r: 2.6, power: 1.3, dur: 0.1 });
    }
    // a lit flame grenade burns from its wick; the others leave a thread of smoke
    if (!gr.stuck) for (let n = perFrame(dt * (gr.type === 'flame' ? 42 : 24)); n > 0; n--) {
      if (gr.type === 'flame') FX.flame(gr.x, gr.y + 0.05, gr.z, rand(0.4, 0.6), rand(0.16, 0.3), { wide: 0.7 });
      else FX.smoke(gr.x, gr.y + 0.1, gr.z, 0.1, 0.4, { pal: 'dust', vy: 0.4, h: 1 });
    }
    gr.mesh.material = gr.blink > 0 ? MAT.solid(gr.def.lamp) : MAT.toon;
    gr.mesh.position.set(gr.x, gr.y, gr.z);
    if (!gr.stuck) gr.mesh.rotation.set(gr.t * 9, gr.t * 7, 0);
    if (gr.fuse <= 0) burst(gr);
  }
  for (let i = grenades.length - 1; i >= 0; i--) if (grenades[i].dead) grenades.splice(i, 1);
}
export function clearGrenades() { for (const g of grenades) gfx.scene.remove(g.mesh); grenades.length = 0; }

// ------------------------------------------------------------------ burning / corroding ground
// Is somebody standing right there? The flames stay below their waist, so that a fight in a fire can still be seen.
function crowded(x, z) {
  const p = G.player;
  if (p && p.alive && Math.hypot(p.x - x, p.z - z) < 0.95) return true;
  for (const e of G.enemies) if (e.alive && Math.hypot(e.x - x, e.z - z) < e.r + 0.45) return true;
  return false;
}
export const FirePools = {
  list: [],
  // fire: burning pitch under standing flames. acid: a film of the Devourer's green that bubbles.
  // goo: what runs out of a scarab. It hardly burns, but whoever stands in it wades.
  add(x, z, r, dur, owner = 'player', kind = 'fire', dmg = 9) {
    const y = Terrain.heightAt(x, z), fire = kind === 'fire', thick = kind === 'goo';
    const mark = Marks.add(fire ? BED : POOL, x, y + 0.045, z, r * 1.12, { pal: thick ? 'acid' : kind });
    const lamp = FX.light(x, y + 1.1, z, fire ? { r: r * 2.3, power: 1.5, flicker: 0.35 } : { color: ACCENT.acid.core, r: r * 1.7, power: thick ? 0.5 : 0.8, flicker: 0.1 });
    // y follows the ground so the fire is drawn on it; burnY is where it was lit, and only that height burns the player
    this.list.push({ x, z, y, burnY: y, r, t: dur, dur, owner, kind, dmg, tick: 0, mark, lamp });
  },
  update(dt) {
    const pl = G.player;
    for (const f of this.list) {
      f.t -= dt; f.tick -= dt;
      const gy = Terrain.heightAt(f.x, f.z), fire = f.kind === 'fire';            // the ground can rise or drop away under a pool
      const age = f.dur - f.t, lit = clamp01(age / 0.22) * (gy > -3 ? 1 : 0);
      f.mark.k = 1 - f.t / f.dur; f.mark.op = lit * clamp01(f.t / 0.3);
      f.mark.r = f.r * 1.12 * (0.4 + 0.6 * clamp01(age / 0.25));                  // it runs out from where it broke
      if (gy <= -3) { f.lamp.y = -30; continue; }
      if (gy !== f.y) { f.y = gy; f.mark.y = gy + 0.045; }
      const heat = 0.4 + 0.6 * clamp01(f.t / 1.2);          // the flames sink as the pool burns out
      f.lamp.y = gy + 1.1; f.lamp.power = (fire ? 1.5 : 0.8) * lit * heat;
      const n = Math.min(12, perFrame(f.r * f.r * dt * (fire ? 7.5 : f.kind === 'goo' ? 1.2 : 2)));
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU, u = Math.sqrt(Math.random()), px = f.x + Math.cos(a) * u * f.r, pz = f.z + Math.sin(a) * u * f.r;
        if (fire) {   // tongues of flame, tallest in the middle, with embers and smoke climbing out of them
          FX.flame(px, f.y + 0.03, pz, rand(1.0, 1.75) * heat * (1.3 - 0.5 * u) * (crowded(px, pz) ? 0.5 : 1), rand(0.5, 0.9));
          if (Math.random() < 0.3) FX.spawn(px, f.y + 0.7, pz, rand(-0.5, 0.5), rand(2.6, 5.2), rand(-0.5, 0.5), rand(0.5, 0.9), rand(0.04, 0.08), 1, -2.5, f.y, RAMP.ember.from, RAMP.ember.to);
          if (Math.random() < 0.07) FX.smoke(px, f.y + 1.2, pz, rand(0.22, 0.36), rand(0.8, 1.2), { vy: 1.8, vx: 0.4, vz: -0.4, h: 1.2 });
        } else {
          FX.spawn(px, f.y + 0.1, pz, 0, rand(1.6, 3), 0, rand(0.35, 0.55), rand(0.1, 0.17), 0.9, 11, f.y, RAMP.acid.from, RAMP.acid.to, 'drop');
          if (f.kind === 'acid' && Math.random() < 0.3) FX.smoke(px, f.y + 0.3, pz, rand(0.14, 0.24), rand(0.6, 0.9), { pal: 'dust', vy: 1, h: 0.3 });      // it eats into the stone
        }
      }
      if (f.tick <= 0) {
        f.tick = 0.38;
        if (f.owner === 'player') hitEnemiesInCircle(f.x, f.z, f.r, f.dmg, { src: 'fire', quiet: true, y: f.y });
        if (pl && pl.alive && Math.hypot(pl.x - f.x, pl.z - f.z) < f.r && pl.y < f.burnY + 0.9) {
          if (f.kind !== 'goo') pl.hurt(f.owner === 'player' ? 4 : f.dmg, { src: f.kind, pierce: true, quiet: true, noIFrames: true });
          else if (!pl.mount) {                            // however many lie on top of each other, it is one goo
            if (!(G.time - pl.gooAt < 0.36)) { pl.gooAt = G.time; pl.hurt(f.dmg, { src: 'goo', pierce: true, quiet: true, noIFrames: true }); }
            pl.slowT = Math.max(pl.slowT, 0.45);
          }
        }
      }
    }
    for (let i = this.list.length - 1; i >= 0; i--) if (this.list[i].t <= 0) { this.put(this.list[i]); this.list.splice(i, 1); }
  },
  put(f) { f.mark.dead = f.lamp.dead = true; },          // out
  clear() { this.list.forEach(this.put); this.list.length = 0; },
};

// ------------------------------------------------------------------ pickups
const ringGeo = (() => { const g = new THREE.RingGeometry(0.5, 0.62, 20); g.rotateX(-Math.PI / 2); return g; })();
const SURGE_HUE = { fury: ACCENT.fire, haste: ACCENT.las, aegis: ACCENT.boon, boots: ACCENT.steel };
const MODEL = { vial: 'vial', clip: 'clip', credit: 'credit', relic: 'relic', bag: 'bag', key: 'key' };

export const Pickups = {
  // kind: weapon | bag | vial | clip | credit | relic | surge | exo | key.  data: { weapon, trophy } | { type, count } | { n }
  // A trophy is an unclaimed weapon where its bearer fell: it stands in a shaft of light until it is claimed.
  spawn(kind, x, z, data = {}, o = {}) {
    const grp = new THREE.Group();
    const model = weaponModel(kind === 'weapon' ? modelOf(data.weapon) : kind === 'bag' ? GRENADES[data.type].model : kind === 'surge' ? data.id : kind === 'exo' ? 'exo' : MODEL[kind]);
    const inner = new THREE.Group();
    if (o.planted !== undefined) { inner.rotation.set(data.weapon.type === 'spear' ? 0.85 : 1.1, Math.PI / 2 - o.planted, 0, 'YXZ'); model.scale.setScalar(1.12); }
    else if (kind === 'weapon') { model.rotation.x = -Math.PI / 2; model.position.y = data.weapon.type === 'spear' ? 0.9 : 0.25; inner.rotation.z = 0.35; if (data.weapon.def.pair) { model.scale.setScalar(1.7); inner.rotation.z = 0.12; } }
    if (kind === 'bag') { const sack = weaponModel('bag'); sack.scale.setScalar(1.5); inner.add(sack); model.position.set(0.12, 0.44, 0.1); model.scale.setScalar(1.15); }
    if (kind === 'relic') model.scale.setScalar(1.2);
    if (kind === 'surge' || kind === 'exo') { model.scale.setScalar(kind === 'exo' ? 1.6 : 1.35); model.position.y = kind === 'exo' ? 0.55 : 0.35; }
    inner.add(model);
    grp.add(inner);
    // everything that lies there to be taken is ringed in the same sea-green; what is won, a trophy or credits, in gold
    const shine = [], lit = (m, hex) => { shine.push(m.material, hex); return m; }, E = kind === 'weapon' && data.weapon.epic, A = data.trophy || kind === 'credit' || kind === 'key' ? ACCENT.gold : E ? E.acc : ACCENT.boon;
    const ring = lit(new THREE.Mesh(ringGeo, MAT.tele(0.7)), A.core); ring.userData.sharedGeo = true; ring.renderOrder = 2;
    const s = kind === 'relic' ? 1.7 : kind === 'credit' ? 0.7 : 1.15;
    ring.scale.set(s, 1, s);
    grp.add(ring);
    const halo = (size, hex) => { const m = lit(glowSprite(size, 0.5, 0xffffff, false), hex); m.material.userData.halo = true; m.position.y = 0.9; return m; };
    if (kind === 'relic' || kind === 'vial') grp.add(halo(kind === 'relic' ? 3.4 : 1.8, kind === 'vial' ? ACCENT.vita.mid : A.mid));
    if (kind === 'surge' || kind === 'exo') grp.add(halo(kind === 'exo' ? 3.4 : 2.2, (kind === 'exo' ? ACCENT.las : SURGE_HUE[data.id]).mid));
    if (data.trophy || E || kind === 'key') {
      const shaft = lit(glowSprite(1, 0.55), A.hot);
      shaft.scale.set(1.5, 9, 1); shaft.position.y = 3.2;
      grp.add(halo(3.6, A.mid), shaft); ring.scale.set(2.1, 1, 2.1);
    }
    gfx.scene.add(grp);
    const over = beyond(x, z, 1.2);                          // within reach, not under the wall
    if (over > 0) { x += edge.x * over; z += edge.z * over; }
    const p = { kind, x, z, y: 0, data, grp, inner, ring, shine, hue: haloOf((kind === 'vial' ? ACCENT.vita : kind === 'surge' ? SURGE_HUE[data.id] : kind === 'exo' ? ACCENT.las : A).core), t: rand(0, 6), age: 0, dead: false, life: o.life ?? (kind === 'credit' ? 14 : kind === 'vial' ? 30 : kind === 'surge' ? 22 : 1e9), planted: o.planted !== undefined ? (data.weapon.type === 'spear' ? 0.62 : 0.32) : 0, from: o.from || null, hop: o.from ? 0 : 1, block: o.block || null };
    if (o.from) { p.fx = o.from.x; p.fy = o.from.y; p.fz = o.from.z; }
    G.pickups.push(p);
    return p;
  },
  update(dt) {
    const pl = G.player;
    for (const p of G.pickups) {
      p.t += dt; p.age += dt;
      for (let i = 0; i < p.shine.length; i += 2) {
        const m = p.shine[i];
        m.color.set(hue(p.shine[i + 1]));
        if (m.userData.halo) m.blendDst = gfx.colour.value ? THREE.OneMinusSrcAlphaFactor : THREE.OneFactor;      // in colour it is laid over the sand: added to it, it would bleach
      }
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
      if (p.planted) { p.inner.position.y = p.planted; p.inner.rotation.z = Math.sin(p.age * 48) * 0.16 * Math.max(0, 1 - p.age * 3); }     // it quivers, and is still
      else { p.inner.position.y = 0.45 + Math.sin(p.t * 2.4) * 0.12; p.inner.rotation.y = p.t * 1.4; }
      p.ring.material.opacity = 0.35 + Math.sin(p.t * 4) * 0.2;
      if (gfx.low && p.grp.visible) {                    // in the 64-bit picture whatever can be taken stands in a glow of its own, and glitters
        const big = p.kind === 'credit' ? 0.62 : p.data.trophy || p.kind === 'relic' || p.kind === 'exo' ? 1.75 : 1.2;
        Blobs.now(HALO, p.hue, x, y + 0.62, z, big * (1 + 0.08 * Math.sin(p.t * 3)), { k: 0.5 + 0.12 * Math.sin(p.t * 3), pull: -0.4 });
        for (let i = 0; i < (p.kind === 'credit' ? 1 : 2); i++) { const c = p.t * 0.9 + i * 0.5, n = Math.floor(c), k = c - n, a = n * 2.4 + i * 1.9, r = big * (0.28 + 0.2 * ((n * 7) % 3) / 2); Blobs.now(STAR, p.hue, x + Math.cos(a) * r, y + 0.35 + ((n * 5) % 4) * 0.2 * big + k * 0.3, z + Math.sin(a) * r, 0.3 * Math.sin(k * Math.PI), { k: 0.1, seed: 0.3 + i * 0.5, rot: k * 1.2, pull: 0.7 }); }
      }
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
  prize() { return G.pickups.find((p) => p.data.prize && !p.dead) || null; },      // an epic weapon nobody has picked up yet
  trophy() { return G.pickups.find((p) => p.data.trophy && !p.dead) || null; },
  clear(keep) {
    for (const p of G.pickups) { if (keep && keep(p)) continue; disposeTree(p.grp); p.dead = true; }
    G.pickups = G.pickups.filter((p) => !p.dead);
  },
};

// A weapon / supply scatter used by rounds and dying enemies. (Credits are paid directly, not dropped.)
export function dropLoot(x, z, o = {}) {
  const from = o.from || { x, y: (o.y ?? 0) + 1, z };
  const lava = Terrain.flood.type === 'lava', gy = Terrain.heightAt(x, z), dry = (px, pz) => (Terrain.deep ? Math.abs(Terrain.heightAt(px, pz) - gy) < 1 : !lava || Terrain.heightAt(px, pz) >= 0.3);
  const at = () => {
    for (let k = 0; k < 9; k++) { const a = Math.random() * TAU, d = rand(0.8, 1.8), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (dry(px, pz)) return [px, pz]; }
    if (dry(x, z)) return [x, z];
    const b = Terrain.nearestSafe(x, z), c = b && Terrain.centreOf(b); return c ? [c.x, c.z] : [x, z];          // over the lava nobody would see its ring
  };
  if (o.weapon) { const [px, pz] = at(); Pickups.spawn('weapon', px, pz, { weapon: o.weapon, trophy: !!o.trophy, prize: !!o.prize }, { from }); }
  if (o.vial) { const [px, pz] = at(); Pickups.spawn('vial', px, pz, {}, { from }); }
  if (o.bag) { const [px, pz] = at(); Pickups.spawn('bag', px, pz, o.bag, { from }); }
  if (o.clip) { const [px, pz] = at(); Pickups.spawn('clip', px, pz, {}, { from }); }
}
void WEAPONS;
