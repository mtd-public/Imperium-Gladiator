// Shared combat helpers: movement against the arena and terrain, hit queries,
// separation, and explosions.

import { Scars, SOOT, CRATER, CRACKS } from '../world/scars.js';
import { G } from '../state.js';
import { ARENA_R as R } from '../config.js';
import { Terrain, STEP_UP } from '../world/terrain.js';
import { angDiff } from '../core/util.js';
import { beyond as walls } from '../world/gyremap.js';
import { Props, Shards } from '../world/props.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';

// The edge of the pit: the round wall, and the flat fronts of the four gatehouses, which stand out from it.
// beyond() says how far a body of radius r at (x, z) is over the edge (0: inside); `edge` then points back in.
export const edge = { x: 0, z: 0 };
const GATE_FRONT = R - 0.8, GATE_HALF = 4.2;                 // see buildWall in arena.js (a tusk stands on either side)
export function beyond(x, z, r, shot = false) {      // shot: something that flies, and clears a low kerb (down in the Gyre)
  if (Terrain.deep) return walls(x, z, r, shot, edge);
  const d = Math.hypot(x, z);
  let over = 0;
  if (d > R - r) { over = d - R + r; edge.x = -x / d; edge.z = -z / d; }
  if (d > GATE_FRONT - r) for (const g of G.arena.gates) {
    const f = x * g.c + z * g.s - GATE_FRONT + r;
    if (f > over && Math.abs(z * g.c - x * g.s) < GATE_HALF + r) { over = f; edge.x = -g.c; edge.z = -g.s; }
  }
  return over;
}
// put a body that was pushed over the edge back inside
export function keepIn(e) {
  for (let k = 0; k < 2; k++) { const over = beyond(e.x, e.z, e.r + 0.15); if (over <= 0) return; e.x += edge.x * over; e.z += edge.z * over; }
}

// Move an entity by (dx,dz), resolving raised ground, the pit wall and pyres.
// Returns true when something stopped it. climb=true lets it mount ledges.
export function moveEntity(e, dx, dz, climb = false) {
  let nx = e.x + dx, nz = e.z + dz, blocked = false;
  if ((Terrain.blocks.length || Terrain.deep) && !climb && (dx || dz)) {
    const probe = e.r * 0.6, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l, lim = e.y + (Terrain.deep ? 0.9 : STEP_UP);
    if (Terrain.heightAt(nx + ux * probe, nz + uz * probe) > lim) {
      const okX = Terrain.heightAt(e.x + dx + Math.sign(dx) * probe, e.z) <= lim;
      const okZ = Terrain.heightAt(e.x, e.z + dz + Math.sign(dz) * probe) <= lim;
      if (okX && Math.abs(dx) >= Math.abs(dz)) nz = e.z;
      else if (okZ) nx = e.x;
      else if (okX) nz = e.z;
      else { nx = e.x; nz = e.z; }
      blocked = true;
    }
  }
  for (let k = 0; k < 2; k++) { const over = beyond(nx, nz, e.r + 0.15); if (over <= 0) break; nx += edge.x * over; nz += edge.z * over; blocked = true; e.hitWall = true; }
  const A = G.arena;
  if (A && A.pyresOn && A.pyreY > -1 && !Terrain.deep) {
    for (const p of A.pyres) {
      const px = nx - p.x, pz = nz - p.z, pd = Math.hypot(px, pz), min = p.r + e.r;
      if (pd < min && e.y < 3) {
        const k = pd > 0.001 ? min / pd : 1;
        nx = p.x + (pd > 0.001 ? px * k : min); nz = p.z + pz * k; blocked = true; e.hitWall = true;
      }
    }
  }
  if (Props.stop(e, nx, nz, _at)) { nx = _at.x; nz = _at.z; } 
  e.x = nx; e.z = nz;
  return blocked;
}

const _at = { x: 0, z: 0 };

// Being jostled moves nobody over an edge down in the Gyre: that takes a blow, or a leap.
function shift(e, dx, dz) {
  if (Terrain.deep && e.grounded && Terrain.heightAt(e.x + dx, e.z + dz) < e.y - 1.8) return;
  e.x += dx; e.z += dz;
}
// Soft separation so bodies don't stack.
export function separate() {
  const es = G.enemies, p = G.player;
  for (let i = 0; i < es.length; i++) {
    const a = es[i];
    if (!a.alive || a.noCollide) continue;
    for (let j = i + 1; j < es.length; j++) {
      const b = es[j];
      if (!b.alive || b.noCollide) continue;
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), near = (a.r + b.r) * 0.9, min = near + (a.def.berth && b.def.berth ? a.def.berth * Math.min(a.size, b.size) : 0);
      if (d < min && d > 0.001) {
        const push = d < near ? (near - d) * 0.5 : Math.min((min - d) * 0.5, 0.026), ux = dx / d, uz = dz / d;       // a berth is kept by drifting apart
        const wa = b.mass / (a.mass + b.mass), wb = 1 - wa;
        shift(a, -ux * push * wa * 2, -uz * push * wa * 2);
        shift(b, ux * push * wb * 2, uz * push * wb * 2);
        keepIn(a); keepIn(b);
      }
    }
    if (p && p.alive && !p.rolling && Math.abs(p.y - a.y) < 1.2) {
      const dx = p.x - a.x, dz = p.z - a.z, d = Math.hypot(dx, dz), min = (a.r + p.r) * 0.85;
      if (d < min && d > 0.001) {
        const push = min - d, ux = dx / d, uz = dz / d;
        const wp = a.mass >= 6 ? 1 : 0.35;
        shift(p, ux * push * wp, uz * push * wp);
        shift(a, -ux * push * (1 - wp), -uz * push * (1 - wp));
        keepIn(a); keepIn(p);
      }
    }
  }
}

// ---- queries ----
export function nearestEnemy(x, z, maxDist, dirAng = null, cone = Math.PI) {
  let best = null, bs = 1e9;
  for (const e of G.enemies) {
    if (!e.alive || e.untargetable) continue;
    const dx = e.x - x, dz = e.z - z, d = Math.hypot(dx, dz) - e.r;
    if (d > maxDist) continue;
    let score = d;
    if (dirAng !== null) {
      const off = Math.abs(angDiff(dirAng, Math.atan2(dz, dx)));
      if (off > cone && d > 0.8) continue;
      if (e.def.aside && off > 0.32) continue;          // a drone is only ever aimed at on purpose
      score = d + off * 3.2;
    }
    if (e.def.aside) { if (dirAng === null) continue; score += 5; }
    if (score < bs) { bs = score; best = e; }
  }
  return best;
}

// One blow lands once on a many-part creature (the worm): of all its parts
// caught in the blow, the most vulnerable one takes it.
function bestPart(parts, e, d) {
  const owner = e.proxy || e, cur = parts.get(owner);
  if (!cur || (e.mul || 1) > (cur.e.mul || 1) || ((e.mul || 1) === (cur.e.mul || 1) && d < cur.d)) parts.set(owner, { e, d });
}

// Damage every enemy inside an arc in front of (x,z). Returns the enemies hit.
export function hitEnemiesInArc(x, z, facing, range, arc, dmg, o = {}) {
  Props.strike(x, z, range, o.heavy ? 3 : 1.5, { facing, arc, y: o.y });
  const out = [], hit = [];
  let parts = null;
  for (const e of G.enemies) {
    if (!e.alive || e.untargetable) continue;
    if (o.y !== undefined && Math.abs((e.y || 0) - o.y) > (o.reach ?? 2.2) + (e.tall || 0)) continue;
    const dx = e.x - x, dz = e.z - z, d = Math.hypot(dx, dz);
    if (d - e.r > range) continue;
    if (d > e.r + 0.5 && Math.abs(angDiff(facing, Math.atan2(dz, dx))) > arc / 2 + Math.atan2(e.r, d) * 0.6) continue;
    if (e.proxy || e.multi) bestPart(parts || (parts = new Map()), e, d); else hit.push(e);
  }
  if (parts) for (const q of parts.values()) hit.push(q.e);
  for (const e of hit) if (e.hurt(typeof dmg === 'function' ? dmg(e) : dmg, { fromX: x, fromZ: z, ...o })) out.push(e);
  return out;
}

export function hitEnemiesInCircle(x, z, r, dmg, o = {}) {
  if (!o.ghost) Props.strike(x, z, r, o.src === 'blast' ? 9 : 1.5, { y: o.y });
  const out = [], hit = [];
  let parts = null;
  for (const e of G.enemies) {
    if (!e.alive || e.untargetable || (o.skip && (o.skip.has(e) || (e.proxy && o.skip.has(e.proxy))))) continue;
    if (o.y !== undefined && Math.abs((e.y || 0) - o.y) > 2.4 + (e.tall || 0)) continue;
    const d = Math.hypot(e.x - x, e.z - z);
    if (d - e.r > r) continue;
    if (e.proxy || e.multi) bestPart(parts || (parts = new Map()), e, d); else hit.push([e, d]);
  }
  if (parts) for (const q of parts.values()) hit.push([q.e, q.d]);
  for (const [e, d] of hit) {
    const fall = o.falloff ? 1 - 0.55 * Math.min(1, d / r) : 1;
    if (e.hurt((typeof dmg === 'function' ? dmg(e) : dmg) * fall, { fromX: x, fromZ: z, ...o })) out.push(e);
  }
  return out;
}

// One blow at one body: of those within reach, the nearest, and of the parts of something larger the most vulnerable.
export function hitOne(x, z, r, dmg, o = {}) {
  let best = null, bs = 1e9;
  for (const e of G.enemies) {
    if (!e.alive || e.untargetable || (o.y !== undefined && Math.abs((e.y || 0) - o.y) > 2.4 + (e.tall || 0))) continue;
    const d = Math.hypot(e.x - x, e.z - z) - e.r, s = d - ((e.mul || 1) - 1) * 3;
    if (d <= r && s < bs) { bs = s; best = e; }
  }
  return best && best.hurt(dmg, { fromX: x, fromZ: z, ...o }) ? [best] : [];
}

// Damage the player if inside a circle. o.ground: only when near the ground (can be jumped).
// A mounted player is judged by the beast under them.
export function hurtPlayerCircle(x, z, r, dmg, o = {}) {
  if (!o.ghost && r > 0.9) Props.strike(x, z, r * 0.9, 9, { y: o.y });
  const p = G.player;
  if (!p || !p.alive) return false;
  const b = p.mount || p;
  const d = Math.hypot(b.x - x, b.z - z);
  if (d > r + b.r * 0.5) return false;
  if (o.ground && b.y > (o.y ?? 0) + (o.height ?? 0.75)) return false;
  if (o.y !== undefined && !o.ground && Math.abs(b.y - o.y) > (o.height ?? 2.4)) return false;
  return p.hurt(dmg, { fromX: x, fromZ: z, ...o });
}

export function hurtPlayerArc(x, z, facing, range, arc, dmg, o = {}) {
  Props.strike(x, z, range * 0.95, 3, { facing, arc: arc * 0.9, y: o.y });
  const p = G.player;
  if (!p || !p.alive) return false;
  const b = p.mount || p;
  const dx = b.x - x, dz = b.z - z, d = Math.hypot(dx, dz);
  if (d - b.r > range) return false;
  if (d > 0.7 && Math.abs(angDiff(facing, Math.atan2(dz, dx))) > arc / 2 + (p.mount ? Math.atan2(b.r, d) * 0.6 : 0)) return false;
  if (o.y !== undefined && Math.abs(b.y - o.y) > (o.height ?? 2.2)) return false;
  return p.hurt(dmg, { fromX: x, fromZ: z, ...o });
}

// What a blast at (x, y, z) stands on: { y, over: 'ground' | 'lava' | 'void', scorch: () => height | false }.
// A blast at the foot of a raised block can lie inside the block's outline; its floor is then the
// highest ground close by that is not above it, not the top of the wall.
function blastFloor(x, y, z) {
  let gy = Terrain.heightAt(x, z), sx = x, sz = z;
  if (y < gy - 0.6) {
    let best = -99;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, px = x + Math.cos(a), pz = z + Math.sin(a), h = Terrain.heightAt(px, pz);
      if (h <= y + 0.4 && h > best) { best = h; sx = px; sz = pz; }
    }
    gy = best > -99 ? best : 0;
  }
  if (gy <= -3) return { y: -40, over: 'void', scorch: false };
  if (Terrain.dangerAt(sx, sz, gy) === 'lava') return { y: Math.max(gy, Terrain.lava.position.y + 0.02), over: 'lava', scorch: false };
  if (y - gy >= 1.6) return { y: gy, over: 'ground', scorch: false };
  // a drifting stone carries its scorch with it: the mark is dropped rather than left hanging in the air
  const b = Terrain.blockAt ? Terrain.blockAt(sx, sz) : null;
  return { y: gy, over: 'ground', scorch: b && b.moveA ? false : () => Terrain.heightAt(sx, sz) };
}

// An explosion hurts everyone; the thrower's own blast is softened.
export function explode(x, y, z, r, dmg, o = {}) {
  const owner = o.owner || 'enemy';
  // the blast scorches the ground under it, unless it went off high in the air, on lava or over the void
  const B = blastFloor(x, y, z);
  FX.fireball(x, y, z, r, { floorY: B.y, ringY: B.over === 'void' ? y : undefined, scorch: B.scorch });
  FX.shake(0.9); FX.flash(0.16, '#ffcf8a'); FX.hitstop(0.05);
  if (B.scorch) { const a = Math.random() * 6.28; Scars.add(SOOT, x, z, a, r * 0.95, r * 0.95, 1); Scars.add(CRATER, x, z, a, r * 0.5, r * 0.5, 1); Scars.add(CRACKS, x, z, a, r * 0.95, r * 0.95, 1); Shards.throw('rock', x, B.y + 0.15, z, Math.round(4 + r * 3), { spread: 3.1, speed: 3 + r * 2.2, up: 8 + r, size: 0.75 }); }
  Audio.play('explode');
  if (owner === 'player' || o.hurtsAll) hitEnemiesInCircle(x, z, r, dmg, { kb: 13, falloff: true, stun: 0.5, src: 'blast' });
  const pd = owner === 'player' ? dmg * 0.28 : dmg;
  hurtPlayerCircle(x, z, r * 0.85, pd, { kb: 12, src: 'blast', y, height: 3 });
}

// Is the player inside an oriented rectangle that starts at (x,z) and runs `len` along ang?
export function inRect(px, pz, x, z, ang, len, width) {
  const dx = px - x, dz = pz - z, c = Math.cos(ang), s = Math.sin(ang);
  const along = dx * c + dz * s, across = -dx * s + dz * c;
  return along >= 0 && along <= len && Math.abs(across) <= width / 2;
}
