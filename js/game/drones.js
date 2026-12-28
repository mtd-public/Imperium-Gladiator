// The drones of the Eye. While a fight is on they come in over the stands, one at a time, and change it:
//   fuel     hangs over a ring of light; whoever stands in it has their blade honed, their gun filled, or their Wrath fed
//   surge    lets fall a surge (Fury, Haste or Aegis), or a pair of Spiked Boots
//   arms     lets fall a weapon, or a bag of grenades
//   carrier  brings somebody else to fight. Shot down before it lets go, it brings nobody
// Each is an Enemy that is nobody's enemy: it can be struck and shot like one (and gives up what it carries), but no round waits for it.

import { TYPES, spawnEnemy } from './enemy.js';
import { THREE, gfx, MAT, hue } from '../core/gfx.js';
import { G } from '../state.js';
import { ARENA_R as R, ACCENT, RAMP } from '../config.js';
import { damp, rand, clamp, clamp01, chance, lerp, TAU, pick, angDamp } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { Terrain } from '../world/terrain.js';
import { Crowd } from '../world/crowd.js';
import { Shards, Props } from '../world/props.js';
import { Scars, SOOT } from '../world/scars.js';
import { Pickups } from './items.js';
import { instance } from '../actors/rig.js';
import { droneModel, flap } from '../actors/drone.js';
import { weaponModel } from '../items/models.js';
import { makeWeapon, modelOf, rollEpic, WEAPON_POOL, GRENADES } from '../items/weapons.js';

const FUEL_R = 2.5;
const WORD = { fuel: 'FUEL', surge: 'SURGE', arms: 'ARMS', boots: 'SPIKED BOOTS', exo: 'POWER ARMOUR', carrier: 'INCOMING' };
export const SURGES = {
  fury:  { id: 'fury',  name: 'Fury',  note: 'Blows half as strong again', t: 12, acc: ACCENT.fire },
  haste: { id: 'haste', name: 'Haste', note: 'Faster, and never out of breath', t: 12, acc: ACCENT.las },
  aegis: { id: 'aegis', name: 'Aegis', note: 'A shell that takes the next 45 harm', shell: 45, acc: ACCENT.boon },
  boots: { id: 'boots', name: 'Spiked Boots', note: 'Jump on them: landing hurts whoever is beneath you', acc: ACCENT.steel },
};

// ---------------------------------------------------------------- the machine

const ringGeo = new THREE.RingGeometry(FUEL_R - 0.16, FUEL_R, 48).rotateX(-Math.PI / 2), fillGeo = new THREE.CircleGeometry(FUEL_R, 40).rotateX(-Math.PI / 2);

TYPES.drone = {
  id: 'drone', name: 'Drone', aside: true, unmoved: true, aloft: true, r: 0.7, mass: 1.6, hp: 30, height: 0.8, tall: 0.5, speed: 9, credits: 6, bleeds: 'spark', cry: 'crate', shade: [0.9, 0.7], small: true,
  build(e, o) {
    const kind = o.kind || 'arms', { J, mesh } = instance(droneModel(kind === 'carrier' ? 'harm' : 'help'), e.root);
    e.meshes.push(mesh);
    e.D = { J, kind, phase: 'in', t: 0, bank: 0, tip: 0, tank: 1, tick: 0, gx: 0, gz: 0, hy: kind === 'carrier' ? 3.5 : 2.3, cargo: o.cargo || null, shown: null, hooks: 0 };
    J.tank.scale.setScalar(kind === 'fuel' ? 1 : 0.001); J.cage.scale.setScalar(kind === 'carrier' ? 1 : 0.001);
  },
  init(e) { e.flying = true; e.grounded = false; e.noCollide = true; e.vx = e.vz = 0; e.v = { x: 0, z: 0 }; },
  ai(e, dt) {
    const D = e.D, p = G.player;
    D.t += dt;
    if ((G.state !== 'play' || !G.round || G.round.done) && D.phase !== 'out') leave(e);
    if (D.phase === 'out') {
      D.hy = Math.min(14, D.hy + dt * 7);
      if (Math.hypot(e.x, e.z) > R + 9 || D.t > 5) { e.alive = false; e.gone = true; e.sink = 9; tidy(e); return; }
    }
    // it swings towards where it is going, and slows as it comes there
    const dx = D.gx - e.x, dz = D.gz - e.z, d = Math.hypot(dx, dz), sp = D.phase === 'out' ? 13 : Math.min(e.speed, d * 2.4), ux = d > 0.01 ? dx / d : 0, uz = d > 0.01 ? dz / d : 0;
    e.v.x = damp(e.v.x, ux * sp, 4, dt); e.v.z = damp(e.v.z, uz * sp, 4, dt);
    e.x += e.v.x * dt; e.z += e.v.z * dt;
    const gy = Math.max(-1, Terrain.heightAt(e.x, e.z));
    e.y = damp(e.y, gy + D.hy + Math.sin(e.t * 2.6) * 0.12, 2.6, dt);
    const go = Math.hypot(e.v.x, e.v.z);
    e.facing = angDamp(e.facing, go > 1.2 ? Math.atan2(e.v.z, e.v.x) : Math.atan2(p.z - e.z, p.x - e.x), 5, dt);
    D.tip = damp(D.tip, clamp(go * 0.045, 0, 0.42), 5, dt);
    if (D.phase === 'in' && d < 0.5) { D.phase = 'work'; D.t = 0; if (D.kind === 'carrier') { D.tele = FX.teleCircle(e.x, e.z, 1.5, 1.15, { y: gy }); Audio.play('fuse'); } }
    if (D.phase === 'work') WORK[D.kind](e, dt, D, p, gy);
  },
  animate(e, dt) {
    const D = e.D, J = D.J;
    if (!e.alive) {                       // the engine stops, and it comes down
      if (e.gone) return;
      D.vy = (D.vy ?? 2) - 22 * dt; e.y += D.vy * dt; J.body.rotation.x += dt * 7; J.body.rotation.z += dt * 11;
      if (chance(dt * 30)) FX.smoke(e.x, e.y, e.z, rand(0.2, 0.34), 0.7, { vy: 1, h: 1 });
      const gy = Terrain.heightAt(e.x, e.z);
      if (e.y <= gy + 0.2 || e.deadT > 2) { crash(e, gy); e.sink = 9; }
      return;
    }
    flap(J, e.t);
    J.body.rotation.x = D.tip + (e.stunT > 0 ? 0.3 * Math.sin(e.t * 40) : 0); J.body.rotation.z = 0.06 * Math.sin(e.t * 3.1) + (e.stunT > 0 ? 0.4 * Math.sin(e.t * 31) : 0);
    D.hooks = damp(D.hooks, D.cargo || D.kind === 'fuel' ? 0 : 0.7, 6, dt);
    for (let i = 0; i < 3; i++) { const h = J['h' + i], a = [0.5, 2.6, 4.71][i]; h.rotation.set(Math.sin(a) * D.hooks * -1, 0, Math.cos(a) * D.hooks); }
    J.light.visible = true; J.tank.scale.set(...(D.kind === 'fuel' ? [1, Math.max(0.12, D.tank), 1] : [0.001, 0.001, 0.001]));
    if (D.shown) { D.shown.rotation.y += dt * 1.2; }
    if (D.ring) { D.ring.position.set(e.x, Math.max(-1, Terrain.heightAt(e.x, e.z)) + 0.06, e.z); D.fill.position.copy(D.ring.position); const k = D.phase === 'work' ? 1 : 0; D.op = damp(D.op || 0, k, 6, dt); D.ring.material.opacity = D.op * (0.65 + 0.2 * Math.sin(e.t * 5)); D.fill.material.opacity = D.op * (D.fed ? 0.3 : 0.14); D.ring.material.color.set(hue(ACCENT.boon.core)); D.fill.material.color.set(hue(ACCENT.boon.mid)); }
  },
  onDeath(e) {
    const D = e.D;
    if (D.tele) D.tele.cancel();
    if (D.cargo) {
      if (D.kind === 'carrier') { FX.text(e.x, e.y + 1.6, e.z, 'DENIED', 'word'); e.worth = 2; if (G.round) G.round.perf.flair++; Crowd.cheer(0.5); FX.gore(e.x, e.y - 0.8, e.z, 1.1); D.cargo = null; }
      else letGo(e, D);
    } else if (D.kind === 'fuel' && D.tank > 0.1) { FX.fireball(e.x, e.y, e.z, 1.2, { soot: false, floorY: Terrain.heightAt(e.x, e.z), ringY: false }); }
    if (D.ring) tidy(e);
  },
  dispose(e) { tidy(e); },
};
function tidy(e) {
  const D = e.D;
  if (D.tele) { D.tele.cancel(); D.tele = null; }
  for (const k of ['ring', 'fill']) if (D[k]) { gfx.scene.remove(D[k]); D[k].material.dispose(); D[k] = null; }
}
function crash(e, gy) {
  if (gy < -3) return;
  FX.star(e.x, gy + 0.4, e.z, 0.9, 'fire', { dur: 0.1, points: 9 }); FX.sparks(e.x, gy + 0.3, e.z, 14); FX.dust(e.x, e.z, 8, gy + 0.1, 4);
  for (let i = 0; i < 4; i++) FX.flame(e.x + rand(-0.4, 0.4), gy + 0.05, e.z + rand(-0.4, 0.4), rand(0.7, 1.2), rand(0.5, 0.9));
  Shards.throw('metal', e.x, gy + 0.4, e.z, 6, { speed: 5 }); Scars.add(SOOT, e.x, e.z, rand(0, TAU), 1.1, 1.1, 0.8);
  Audio.play('crate'); FX.shake(0.2);
}
function leave(e) {
  const D = e.D, a = Math.atan2(e.z, e.x) + rand(-0.4, 0.4);
  if (D.tele) { D.tele.cancel(); D.tele = null; }
  D.phase = 'out'; D.t = 0; D.gx = Math.cos(a) * (R + 14); D.gz = Math.sin(a) * (R + 14);
}
// what hangs from the hooks falls to the ground under them
function letGo(e, D) {
  const c = D.cargo; D.cargo = null;
  if (D.shown) { e.root.remove(D.shown); D.shown = null; }
  let x = e.x, z = e.z;
  if (Terrain.heightAt(x, z) < -1 || Terrain.dangerAt(x, z, Terrain.heightAt(x, z))) { const b = Terrain.nearestSafe(x, z), q = b && Terrain.centreOf(b); if (q) { x = q.x; z = q.z; } }
  Pickups.spawn(c.kind, x, z, c.data, { from: { x: e.x, y: e.y - 0.6, z: e.z }, life: c.life });
  FX.ring(x, z, 0.3, 1.8, 0.35, { y: Terrain.heightAt(x, z), color: hue(ACCENT.boon.core) }); Audio.play('throw');
}
const WORK = {
  arms(e, dt, D) { if (D.t > 0.5 && D.cargo) letGo(e, D); if (D.t > 0.95) leave(e); },
  surge(e, dt, D) { WORK.arms(e, dt, D); },
  exo(e, dt, D) { WORK.arms(e, dt, D); },
  carrier(e, dt, D, p, gy) {
    D.J.cage.rotation.z = 0.14 * Math.sin(e.t * 21) * clamp01(D.t);            // whoever is in there wants out
    if (D.t < 1.15 || !D.cargo) { if (D.t > 1.7) leave(e); return; }
    const s = D.cargo; D.cargo = null; D.J.cage.scale.setScalar(0.001);
    FX.gore(e.x, e.y - 0.9, e.z, 0.9); Shards.throw('glass', e.x, e.y - 0.6, e.z, 6, { speed: 5 }); Audio.play('pop');
    if (G.round && G.round.deliver) G.round.deliver(s, e.x, Math.max(gy + 1, e.y - 1.8), e.z);
    void p;
  },
  fuel(e, dt, D, p, gy) {
    D.fed = p.alive && Math.hypot(p.x - e.x, p.z - e.z) < FUEL_R && Math.abs(p.y - gy) < 2.2 && !p.mount;
    D.tick -= dt;
    // light falls from it, on whoever is there
    if (chance(dt * (D.fed ? 34 : 12))) { const a = rand(0, TAU), r = D.fed ? rand(0, 0.5) : rand(0, FUEL_R - 0.3), x = (D.fed ? p.x : e.x) + Math.cos(a) * r, z = (D.fed ? p.z : e.z) + Math.sin(a) * r; FX.spawn(x, e.y - 0.8, z, 0, -3.4, 0, 0.42, rand(0.06, 0.12), 1, 3, gy, RAMP.boon.from, RAMP.boon.to); }
    if (D.fed) {
      p.stamina = Math.min(p.maxStamina, p.stamina + 40 * dt);
      if (D.tick <= 0) {
        D.tick = 0.2;
        const w = p.weapon;
        if (w && w.maxAmmo && w.ammo < w.maxAmmo) { w.ammo = Math.min(w.maxAmmo, w.ammo + Math.max(1, Math.round(w.maxAmmo * 0.1))); D.tank -= 0.075; D.gave = 'RELOADED'; }
        else if (w && w.maxDur && w.dur < w.maxDur) { w.dur = Math.min(w.maxDur, w.dur + Math.max(1, Math.round(w.maxDur * 0.08))); D.tank -= 0.075; D.gave = 'HONED'; }
        else if (p.exo && p.exo.plate < p.exo.max) { p.exo.plate = Math.min(p.exo.max, p.exo.plate + 4); D.tank -= 0.075; D.gave = 'REPAIRED'; }
        else if (!p.wrath && p.ult < 100) { p.addUlt(2.4); D.tank -= 0.06; D.gave = 'WRATH FED'; }
        else D.full = true;
        if (!D.full) Audio.play('ui');
      }
    }
    if (D.tank <= 0.02 || D.full || D.t > 12) { if (D.gave) { FX.text(p.x, p.y + 2.8, p.z, D.gave, 'dim'); Audio.play('heal'); } leave(e); }
  },
};

// ---------------------------------------------------------------- sending one
// somewhere that can be stood on, between r0 and r1 from the gladiator
function spot(r0, r1) {
  const p = G.player, b = p.mount || p;
  for (let k = 0; k < 40; k++) {
    const a = rand(0, TAU), d = rand(r0, r1), x = b.x + Math.cos(a) * d, z = b.z + Math.sin(a) * d, h = Terrain.heightAt(x, z);
    if (Math.hypot(x, z) < R - 3 && h > -1 && !Terrain.dangerAt(x, z, h) && !(Props.near && Props.near(x, z, 1))) return [x, z];
  }
  const s = Terrain.nearestSafe(b.x, b.z), c = s && Terrain.centreOf(s);
  return c ? [c.x, c.z] : [b.x * 0.6, b.z * 0.6];
}
const surgeFor = (p) => (p.hp < p.maxHp * 0.45 ? 'aegis' : pick(['fury', 'haste', 'aegis', 'fury']));
function armsFor(p, rd) {
  if (p.weapon && chance(0.4)) return { kind: 'bag', data: { type: p.bag ? p.bag.type : pick(Object.keys(GRENADES)), count: 3 } };
  const own = p.weapon && Object.values(WEAPON_POOL).length > 1 ? modelOf(p.weapon).split(':')[0] : null, t = pick(WEAPON_POOL.filter((q) => q !== own)), E = rd && rd.i >= 3 && chance(0.12) ? rollEpic(t, G.run ? G.run.epics : []) : null;
  return { kind: 'weapon', data: { weapon: makeWeapon(t, 1, E), prize: !!E } };
}

export const Drones = {
  list: () => G.enemies.filter((e) => e.alive && e.type === 'drone'),
  // those still bringing somebody the round is waiting for
  bringing: () => { let n = 0; for (const e of G.enemies) if (e.alive && e.type === 'drone' && e.D.kind === 'carrier' && e.D.cargo) n++; return n; },
  // o: { cargo, at: [x, z] }
  send(kind, o = {}) {
    const p = G.player, a = rand(0, TAU), far = R + 8, cargo = o.cargo || (kind === 'surge' ? { kind: 'surge', data: { id: surgeFor(p) } } : kind === 'arms' ? armsFor(p, G.round) : kind === 'exo' ? { kind: 'exo', data: {} } : null);
    const e = spawnEnemy('drone', Math.cos(a) * far, Math.sin(a) * far, { silent: true, y: 9, kind, cargo, hpMul: kind === 'carrier' ? 1.3 * (G.round ? G.round.hpMul : 1) : 1 });
    const D = e.D, [x, z] = o.at || (kind === 'carrier' ? spot(6, 12) : kind === 'fuel' ? spot(2.5, 5) : spot(3, 7));
    D.gx = x; D.gz = z; e.facing = Math.atan2(z - e.z, x - e.x);
    if (kind === 'fuel') for (const [k, geo] of [['ring', ringGeo], ['fill', fillGeo]]) { const m = D[k] = new THREE.Mesh(geo, MAT.tele(0)); m.renderOrder = 2; m.position.set(0, -50, 0); gfx.scene.add(m); }
    else if (cargo && kind !== 'carrier') {
      const m = weaponModel(cargo.kind === 'weapon' ? modelOf(cargo.data.weapon) : cargo.kind === 'bag' ? 'bag' : cargo.kind === 'surge' ? cargo.data.id : 'exo');
      if (m) { const g = D.shown = new THREE.Group(); m.position.y = -0.8; m.scale.setScalar(cargo.kind === 'weapon' ? 1.1 : 1.35); if (cargo.kind === 'weapon') m.rotation.x = Math.PI / 2; g.add(m); e.root.add(g); }
    }
    Audio.play('drone'); e.word = (kind === 'surge' && WORD[cargo.data.id]) || WORD[kind];
    FX.text(clamp(e.x, -R + 4, R - 4) * 0.72, 5, clamp(e.z, -R + 4, R - 4) * 0.72, e.word, 'dim');
    return e;
  },
  // who comes during a round, and when. Not where nothing fights, nor into a duel of fists
  direct(rd) {
    const d = rd.def;
    if (d.calm || d.kind === 'knuckles') return;
    const lone = d.fam === 'elite' || d.boss;
    let t = rand(8, 13) + (rd.i === 1 ? 4 : 0), n = 0;
    rd.parts.push((dt) => {
      if (rd.done || (t -= dt) > 0) return;
      const p = G.player, w = p.weapon, busy = Drones.list().filter((e) => e.D.kind !== 'carrier').length;
      if (busy) { t = 2; return; }
      t = rand(13, 19) - Math.min(3, rd.plus); n++;
      const worn = w ? (w.maxDur ? 1 - w.dur / w.maxDur : 1 - w.ammo / w.maxAmmo) : 0, bag = [];
      const add = (k, c) => { for (let i = 0; i < Math.round(c * 2); i++) bag.push(k); };
      add('fuel', w ? 1 + worn * 6 : 0.5); add('surge', 2 + (p.hp < p.maxHp * 0.5 ? 2 : 0)); add('arms', w ? 1.5 : 6); if (!p.boots && !G.pickups.some((q) => q.data.id === 'boots' && !q.dead)) add('boots', 2);
      if (!lone && rd.i >= 2 && n !== 1) add('carrier', Math.min(4, 0.6 + rd.tier + rd.plus));
      // power armour comes once in most runs, never before round three, and again only if it was lost
      const seen = G.run ? G.run.exos || 0 : 0, k = rd.i >= 3 && !p.exo && !G.pickups.some((q) => q.kind === 'exo' && !q.dead) && chance(seen ? 0.06 : 0.1 + 0.07 * (rd.i - 3)) ? 'exo' : pick(bag);
      if (k === 'carrier') { if (rd.stranger) Drones.send('carrier', { cargo: rd.stranger() }); } else if (k === 'boots') Drones.send('surge', { cargo: { kind: 'surge', data: { id: k } } }); else Drones.send(k);
    });
  },
};
void lerp;
