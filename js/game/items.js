// Things that fly, lie on the ground, or burn: projectiles, grenades, fire
// pools and pickups.

import { THREE, gfx, MAT, glowSprite, disposeTree } from '../core/gfx.js';
import { G } from '../state.js';
import { ARENA_R as R } from '../config.js';
import { rand, TAU, clamp01 } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { Terrain } from '../world/terrain.js';
import { weaponModel } from '../items/models.js';
import { WEAPONS, GRENADES, makeWeapon } from '../items/weapons.js';
import { explode, hitEnemiesInCircle } from './combat.js';

// ------------------------------------------------------------------ projectiles
const boltGeo = new THREE.BoxGeometry(0.09, 0.09, 1.25);
const slugGeo = new THREE.BoxGeometry(0.2, 0.2, 0.6);
const blobGeo = new THREE.IcosahedronGeometry(0.3, 0);

// o: { kind, x, y, z, ang, speed, vy, owner, dmg, pierce, grav, life, kb, stun, weapon, r, slow, pool }
export function spawnProjectile(o) {
  let mesh;
  const k = o.kind;
  if (k === 'laser') mesh = new THREE.Mesh(boltGeo, MAT.white);
  else if (k === 'bolt') mesh = new THREE.Mesh(slugGeo, MAT.white);
  else if (k === 'spear') mesh = weaponModel('spear');
  else if (k === 'thrown') mesh = weaponModel(o.weapon ? o.weapon.def.model : 'laser') || new THREE.Mesh(slugGeo, MAT.toon);
  else if (k === 'web') { mesh = new THREE.Mesh(blobGeo, MAT.white); mesh.scale.setScalar(0.8); }
  else { mesh = new THREE.Mesh(blobGeo, k === 'spit' ? MAT.white : MAT.black); mesh.scale.setScalar(o.size ?? 1); }
  mesh.userData.sharedGeo = true;
  mesh.castShadow = k === 'spear' || k === 'thrown';
  gfx.scene.add(mesh);
  const p = {
    kind: k, x: o.x, y: o.y ?? 1.1, z: o.z, vx: Math.cos(o.ang) * o.speed, vz: Math.sin(o.ang) * o.speed, vy: o.vy ?? 0,
    owner: o.owner || 'enemy', dmg: o.dmg ?? 10, pierce: o.pierce ?? 0, grav: o.grav ?? 0, life: o.life ?? 2.2,
    kb: o.kb ?? 4, stun: o.stun ?? 0, weapon: o.weapon || null, r: o.r ?? 0.35, slow: o.slow || 0, pool: o.pool || 0,
    mesh, hit: new Set(), spin: k === 'thrown' ? rand(14, 20) : 0, t: 0, dead: false, src: o.src || 'shot', onLand: o.onLand || null,
  };
  place(p);
  G.projectiles.push(p);
  return p;
}
function place(p) {
  const m = p.mesh;
  m.position.set(p.x, p.y, p.z);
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

export function updateProjectiles(dt) {
  const list = G.projectiles, pl = G.player;
  for (const p of list) {
    if (p.dead) continue;
    p.t += dt; p.life -= dt;
    if (p.grav) p.vy -= p.grav * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.kind === 'laser' || p.kind === 'bolt') { if (Math.random() < dt * 40) FX.spawn(p.x, p.y, p.z, 0, 0, 0, 0.14, p.kind === 'bolt' ? 0.16 : 0.08, 1, 0); }
    const gy = Terrain.heightAt(p.x, p.z);
    if (p.life <= 0) { killProjectile(p, false); continue; }
    if (Math.hypot(p.x, p.z) > R - 0.2) { FX.sparks(p.x, p.y, p.z, 4); killProjectile(p, true); continue; }
    if (p.y <= gy + 0.08) {
      p.y = gy + 0.08;
      if (p.kind !== 'laser' && p.kind !== 'bolt') Audio.play('thunk');
      FX.dust(p.x, p.z, 3, gy + 0.1);
      killProjectile(p, true); continue;
    }
    if (p.owner === 'player') {
      for (const e of G.enemies) {
        if (!e.alive || e.untargetable || p.hit.has(e) || (e.proxy && p.hit.has(e.proxy))) continue;
        if (Math.hypot(e.x - p.x, e.z - p.z) > e.r + p.r) continue;
        if (p.y < e.y - 0.3 || p.y > e.y + (e.height || 2) + 0.4) continue;
        p.hit.add(e); if (e.proxy) p.hit.add(e.proxy);
        e.hurt(p.dmg, { fromX: p.x - p.vx * 0.05, fromZ: p.z - p.vz * 0.05, kb: p.kb, stun: p.stun, src: p.src });
        if (p.pierce-- <= 0) { killProjectile(p, true); break; }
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
  for (const p of G.projectiles) gfx.scene.remove(p.mesh);
  G.projectiles.length = 0;
}

// ------------------------------------------------------------------ grenades
const grenades = [];
// Throw from (x,y,z) so it lands near (tx,tz).
export function throwGrenade(type, x, y, z, tx, tz, owner = 'player', mods = {}) {
  const def = GRENADES[type], mesh = weaponModel(def.model);
  mesh.scale.setScalar(1.25);
  gfx.scene.add(mesh);
  const d = Math.hypot(tx - x, tz - z), T = 0.5 + d * 0.035, g = 24;
  const gy = Terrain.heightAt(tx, tz);
  grenades.push({
    type, def, x, y, z, vx: (tx - x) / T, vz: (tz - z) / T, vy: (gy - y + 0.5 * g * T * T) / T, g,
    fuse: def.fuse ?? 99, t: 0, stuck: null, mesh, owner, beep: 0, blast: mods.blast || 1, dmgMul: mods.dmg || 1, dead: false,
  });
  Audio.play('throw');
}
function burst(gr) {
  gr.dead = true;
  gfx.scene.remove(gr.mesh);
  const r = gr.def.radius * gr.blast;
  if (gr.type === 'flame') {
    FirePools.add(gr.x, gr.z, r, gr.def.burn, gr.owner, 'fire', gr.def.dmg * gr.dmgMul);
    FX.burst(gr.x, gr.y + 0.3, gr.z, { n: 22, speed: 7, up: 6, size: 0.22, life: 0.6, grey: 1, grav: 8 });
    FX.ring(gr.x, gr.z, 0.3, r, 0.3, { y: gr.y });
    Audio.play('fire'); FX.shake(0.35);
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
      gr.vy -= gr.g * dt;
      gr.x += gr.vx * dt; gr.y += gr.vy * dt; gr.z += gr.vz * dt;
      const d = Math.hypot(gr.x, gr.z);
      if (d > R - 0.4) { const nx = gr.x / d, nz = gr.z / d, dot = gr.vx * nx + gr.vz * nz; gr.vx -= 1.6 * dot * nx; gr.vz -= 1.6 * dot * nz; gr.x = nx * (R - 0.4); gr.z = nz * (R - 0.4); }
      const targets = gr.owner === 'player' ? G.enemies : [];
      for (const e of targets) {
        if (!e.alive || e.untargetable) continue;
        if (Math.hypot(e.x - gr.x, e.z - gr.z) < e.r + 0.3 && gr.y > e.y - 0.2 && gr.y < e.y + (e.height || 2)) {
          if (gr.type === 'flame') { burst(gr); break; }
          if (gr.type === 'sticky') { gr.stuck = { e, ox: gr.x - e.x, oz: gr.z - e.z, oy: Math.max(0.5, gr.y - e.y) }; Audio.play('thunk'); FX.text(e.x, e.y + (e.height || 2) + 0.3, e.z, 'STUCK', 'dim'); break; }
          gr.vx *= -0.3; gr.vz *= -0.3;
        }
      }
      if (gr.dead) continue;
      const gy = Terrain.heightAt(gr.x, gr.z);
      if (gr.y <= gy + 0.16 && gr.vy < 0) {
        gr.y = gy + 0.16;
        if (gy < -3) { gr.dead = true; gfx.scene.remove(gr.mesh); continue; } // lost to the void
        if (gr.type === 'flame') { burst(gr); continue; }
        if (gr.type === 'sticky') { gr.stuck = 'ground'; Audio.play('thunk'); }
        else { gr.vy *= -0.36; gr.vx *= 0.55; gr.vz *= 0.55; if (Math.abs(gr.vy) < 1.2) gr.vy = 0; else Audio.play('thunk'); }
      }
    }
    gr.fuse -= dt;
    gr.beep -= dt;
    if (gr.fuse < 90 && gr.beep <= 0) { gr.beep = Math.max(0.07, gr.fuse * 0.22); Audio.play('fuse'); gr.blink = 0.05; FX.spawn(gr.x, gr.y + 0.25, gr.z, 0, 1.5, 0, 0.25, 0.1, 1, 0); }
    gr.blink = (gr.blink || 0) - dt;
    gr.mesh.material = gr.blink > 0 ? MAT.white : MAT.toon;
    gr.mesh.position.set(gr.x, gr.y, gr.z);
    if (!gr.stuck) gr.mesh.rotation.set(gr.t * 9, gr.t * 7, 0);
    if (gr.fuse <= 0) burst(gr);
  }
  for (let i = grenades.length - 1; i >= 0; i--) if (grenades[i].dead) grenades.splice(i, 1);
}
export function clearGrenades() { for (const g of grenades) gfx.scene.remove(g.mesh); grenades.length = 0; }

// ------------------------------------------------------------------ burning / corroding ground
const discGeo = (() => { const g = new THREE.CircleGeometry(1, 28); g.rotateX(-Math.PI / 2); return g; })();
export const FirePools = {
  list: [],
  add(x, z, r, dur, owner = 'player', kind = 'fire', dmg = 9) {
    const y = Terrain.heightAt(x, z);
    const scorch = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({ color: kind === 'fire' ? 0x000000 : 0xffffff, transparent: true, opacity: kind === 'fire' ? 0.55 : 0.22, depthWrite: false }));
    scorch.scale.set(r, 1, r); scorch.position.set(x, y + 0.03, z); scorch.renderOrder = 1; scorch.userData.sharedGeo = true;
    const glow = new THREE.Mesh(discGeo, MAT.glow(kind === 'fire' ? 0.5 : 0.25));
    glow.scale.set(r * 1.5, 1, r * 1.5); glow.position.set(x, y + 0.05, z); glow.renderOrder = 2; glow.userData.sharedGeo = true;
    gfx.scene.add(scorch, glow);
    this.list.push({ x, z, y, r, t: dur, dur, owner, kind, dmg, tick: 0, scorch, glow });
  },
  update(dt) {
    const pl = G.player;
    for (const f of this.list) {
      f.t -= dt; f.tick -= dt;
      const k = clamp01(f.t / 0.6);
      f.glow.material.opacity = (f.kind === 'fire' ? 0.42 : 0.22) * k * (0.85 + Math.sin(G.time * 17 + f.x) * 0.15);
      f.scorch.material.opacity = (f.kind === 'fire' ? 0.55 : 0.22) * clamp01(f.t / 0.3);
      const want = f.r * f.r * dt * (f.kind === 'fire' ? 7 : 2.5);
      const n = Math.min(14, Math.floor(want) + (Math.random() < want % 1 ? 1 : 0));
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU, rr = Math.sqrt(Math.random()) * f.r;
        if (f.kind === 'fire') FX.spawn(f.x + Math.cos(a) * rr, f.y + 0.15, f.z + Math.sin(a) * rr, rand(-0.4, 0.4), rand(2.2, 4.6), rand(-0.4, 0.4), rand(0.3, 0.6), rand(0.16, 0.34), 1, -2, f.y);
        else FX.spawn(f.x + Math.cos(a) * rr, f.y + 0.1, f.z + Math.sin(a) * rr, 0, rand(0.6, 1.6), 0, rand(0.4, 0.7), rand(0.1, 0.2), 0.9, -1, f.y);
      }
      if (f.tick <= 0) {
        f.tick = 0.38;
        if (f.owner === 'player') hitEnemiesInCircle(f.x, f.z, f.r, f.dmg, { src: 'fire', quiet: true, y: f.y });
        if (pl && pl.alive && Math.hypot(pl.x - f.x, pl.z - f.z) < f.r && pl.y < f.y + 0.9) {
          pl.hurt(f.owner === 'player' ? 4 : f.dmg, { src: f.kind, pierce: true, quiet: true, noIFrames: true });
        }
      }
    }
    for (let i = this.list.length - 1; i >= 0; i--) if (this.list[i].t <= 0) { const f = this.list[i]; gfx.scene.remove(f.scorch, f.glow); f.scorch.material.dispose(); f.glow.material.dispose(); this.list.splice(i, 1); }
  },
  clear() { for (const f of this.list) { gfx.scene.remove(f.scorch, f.glow); } this.list.length = 0; },
};

// ------------------------------------------------------------------ pickups
const ringGeo = (() => { const g = new THREE.RingGeometry(0.5, 0.62, 20); g.rotateX(-Math.PI / 2); return g; })();
const MODEL = { vial: 'vial', clip: 'clip', credit: 'credit', relic: 'relic', bag: 'bag' };

export const Pickups = {
  // kind: weapon | bag | vial | clip | credit | relic.  data: { weapon } | { type, count } | { n }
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
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  },
  clear(keep) {
    for (const p of G.pickups) { if (keep && keep(p)) continue; disposeTree(p.grp); p.dead = true; }
    G.pickups = G.pickups.filter((p) => !p.dead);
  },
};

// A weapon / supply scatter used by rounds and dying enemies. (Credits are paid directly, not dropped.)
export function dropLoot(x, z, o = {}) {
  const from = { x, y: (o.y ?? 0) + 1, z };
  const at = () => { const a = Math.random() * TAU, d = rand(0.8, 1.8); return [x + Math.cos(a) * d, z + Math.sin(a) * d]; };
  if (o.weapon) { const [px, pz] = at(); Pickups.spawn('weapon', px, pz, { weapon: o.weapon }, { from }); }
  if (o.vial) { const [px, pz] = at(); Pickups.spawn('vial', px, pz, {}, { from }); }
  if (o.bag) { const [px, pz] = at(); Pickups.spawn('bag', px, pz, o.bag, { from }); }
  if (o.clip) { const [px, pz] = at(); Pickups.spawn('clip', px, pz, {}, { from }); }
}
void WEAPONS;
