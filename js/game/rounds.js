// The run: ten rounds, planned from a seed. Every run gets at least one trap
// gauntlet, one platforming round over the void, one gas flood, one lava
// floor and one shifting-ground siege, mixed in with open fights, and ends
// on a boss. Each round is run by a small director object (G.round).

import { G } from '../state.js';
import { ARENA_R as R, FAR_ANG, RUN_LENGTH } from '../config.js';
import { makeRng, TAU, rand, pick, chance } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { Terrain } from '../world/terrain.js';
import { Crowd } from '../world/crowd.js';
import { spawnEnemy, livingEnemies } from './enemy.js';
import { Pickups, spawnProjectile, FirePools, shotLook, muzzleFlash } from './items.js';
import { makeWeapon, WEAPON_POOL, GRENADES } from '../items/weapons.js';
import { Hazards, spikes, flameBars, saw, bombard, shockwave, turret } from './hazards.js';

const NAMES = {
  beasts: ['Feeding Time', 'Beasts of the void'],
  gladiators: ['Blood Rivals', 'The condemned fight for the Eye'],
  mixed: ['The Melee', 'All against all'],
  gauntlet: ['The Gauntlet', 'No foe but the floor — survive'],
  void: ['The Long Drop', 'Claim the relics. Do not look down'],
  gas: ['The Miasma', 'Climb when the gas rises'],
  lava: ['The Crucible', 'The floor is fire'],
  siege: ['The Shifting Floor', 'The ground itself betrays'],
  worm: ['The Devourer', 'Final round'],
  champion: ["The Imperator's Hand", 'Final round'],
};
const SAND = new Set(['beasts', 'gladiators', 'mixed', 'worm', 'champion']);
const COST = { duelist: 1.5, swordsman: 2, spearman: 2, gunner: 2.2, axeman: 3, tiger: 2.5, spider: 2.5, spiderRider: 3.6, shark: 3.2 };
const POOLS = {
  beasts: ['tiger', 'tiger', 'spider', 'shark', 'spiderRider'],
  gladiators: ['swordsman', 'swordsman', 'duelist', 'spearman', 'axeman', 'gunner'],
  mixed: ['tiger', 'spider', 'spiderRider', 'shark', 'swordsman', 'duelist', 'spearman', 'axeman', 'gunner'],
  terrain: ['swordsman', 'duelist', 'spearman', 'gunner', 'tiger', 'spider', 'axeman'],
};
const DOWN = FAR_ANG + Math.PI;          // toward the camera
const pol = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];

export function planRun(seed) {
  const rng = makeRng(seed);
  const special = ['gauntlet', 'void', 'gas', 'lava', 'siege'];
  let order = [];
  for (let tries = 0; tries < 60; tries++) {
    order = rng.shuffle([...special, 'beasts', 'gladiators', 'mixed']);
    const a = order.indexOf('gauntlet'), b = order.indexOf('void');
    if (Math.abs(a - b) > 1 && !special.includes(order[0])) break;   // open on a fight; never two foe-less rounds in a row
  }
  const first = order[0] === 'beasts' ? 'gladiators' : order[0] === 'gladiators' ? 'beasts' : rng.pick(['gladiators', 'beasts']);
  const types = [first, ...order, rng.pick(['worm', 'champion'])];
  return types.slice(0, RUN_LENGTH - 1).concat(types[types.length - 1]).map((type, k) => roundDef(type, k + 1, Math.floor(rng() * 1e9)));
}
export function roundDef(type, i, seed) {
  return { type, i, name: NAMES[type][0], sub: NAMES[type][1], seed, floor: SAND.has(type) ? 'sand' : 'stone', boss: type === 'worm' || type === 'champion' };
}
export const ROUND_TYPES = Object.keys(NAMES);

// ---------------------------------------------------------------- director
export function makeRound(def) {
  const i = def.i, tier = i <= 3 ? 1 : i <= 6 ? 2 : 3;
  const rd = {
    i, def, tier, trapMul: [0.75, 1, 1.15][tier - 1], rng: makeRng(def.seed), t: 0, objective: '', boss: null, tokens: tier >= 3 ? 3 : 2, done: false,
    hpMul: 1 + 0.06 * (i - 1), dmgMul: 1 + 0.045 * (i - 1),
    zoom: 0.9, start: pol(DOWN, 5.5), entry: null, pending: [], spawnT: 0, gateT: [0, 0, 0, 0], idleT: 0,
    waves: [], waveIdx: -1, waveGap: 0, parts: [],
    // performance this round: decides the credit payout
    perf: { taken: 0, dodges: 0, flair: 0, kills: 0, streak: 0, earned: 0 }, par: 0,
    onKill() { rd.idleT = 0; }, onDamage() { rd.idleT = 0; }, onTame() { rd.perf.flair += 2; if (G.run) G.run.stats.mounts++; },
    update(dt) { for (const p of rd.parts) p(dt); },
    finish() { rd.done = true; },
  };
  SETUP[def.type](rd);
  return rd;
}

// Called by the game once the intro is over and the round is live.
export function beginRound(rd) { if (rd.begin) rd.begin(); }

// Called every frame of play.
export function updateRound(rd, dt) {
  rd.t += dt;
  // staggered spawning
  if (rd.pending.length) {
    rd.spawnT -= dt;
    if (rd.spawnT <= 0) { spawnOne(rd, rd.pending.shift()); rd.spawnT = 0.6; }
  }
  const A = G.arena;
  for (let g = 0; g < A.gates.length; g++) { if (rd.gateT[g] > 0) { rd.gateT[g] -= dt; if (rd.gateT[g] <= 0) { A.gates[g].target = 0; Audio.play('gate'); } } }
  rd.update(dt);
  // a crowd denied blood grows restless
  if (livingEnemies() > 0) {
    rd.idleT += dt;
    if (rd.idleT > 11) { rd.idleT = 5; Crowd.boo(0.45); Audio.play('boo'); }
  }
}

export function endRound(rd) {
  Hazards.clear();
  FX.clearTeles();
  if (rd.cleanup) rd.cleanup();
  for (const g of G.arena.gates) g.target = 0;
}

// ---------------------------------------------------------------- spawning
function spawnOne(rd, type) {
  const o = { hpMul: rd.hpMul, dmgMul: rd.dmgMul };
  let t = type;
  if (type === 'spiderRider') { t = 'spider'; o.rider = true; }
  const style = rd.entry || (t === 'shark' ? 'burrow' : t === 'spider' ? 'drop' : 'gate');
  if (style === 'gate') {
    const A = G.arena, gi = Math.floor(Math.random() * A.gates.length), gate = A.gates[gi];
    if (gate.target === 0) Audio.play('gate');
    gate.target = 1; rd.gateT[gi] = 2.6;
    return spawnEnemy(t, gate.ix, gate.iz, { ...o, gate });
  }
  if (style === 'burrow') {
    const [x, z] = pol(rand(0, TAU), R - 3.5);
    return spawnEnemy(t, x, z, o);
  }
  const [x, z] = rd.dropSpot ? rd.dropSpot(t) : openSpot(6, 14, 6);
  FX.teleCircle(x, z, 1.5, 0.9, { y: Terrain.heightAt(x, z) });
  return spawnEnemy(t, x, z, { ...o, y: 15, drop: true, silent: true });
}
// a random point in the pit, at least `clear` from the player
function openSpot(r0, r1, clear = 5) {
  const p = G.player;
  for (let k = 0; k < 30; k++) {
    const [x, z] = pol(rand(0, TAU), rand(r0, r1));
    if (Math.hypot(x - p.x, z - p.z) >= clear) return [x, z];
  }
  return pol(rand(0, TAU), r1);
}

function buildWaves(rd, pool, n, points) {
  const waves = [];
  for (let w = 0; w < n; w++) {
    let left = points + w * 1.2, wave = [], guard = 0;
    while (left >= 1.5 && wave.length < 7 && guard++ < 40) {
      const t = rd.rng.pick(pool);
      if (COST[t] > left + 0.4) continue;
      if (t === 'shark' && wave.filter((x) => x === 'shark').length >= 2) continue;
      wave.push(t); left -= COST[t];
    }
    if (!wave.length) wave.push(pool[0]);
    waves.push(wave);
  }
  return waves;
}

// the standard fight loop: waves arrive when the last one is nearly spent
function fight(rd, pool, waves, points) {
  rd.waves = buildWaves(rd, pool, waves, points);
  rd.par = 14 + rd.waves.reduce((s, w) => s + w.reduce((q, t) => q + COST[t], 0), 0) * 6.5;
  rd.parts.push((dt) => {
    const alive = livingEnemies(), last = rd.waveIdx >= rd.waves.length - 1;
    if (!rd.pending.length && alive <= (last ? 0 : 1)) {
      if (last) { if (rd.waveIdx >= 0 && !rd.holdOpen) rd.finish(); }
      else {
        rd.waveGap -= dt;
        if (rd.waveGap <= 0) {
          rd.waveIdx++; rd.waveGap = 1.6;
          rd.pending.push(...rd.waves[rd.waveIdx]); rd.spawnT = 0.2;
          if (rd.waveIdx > 0) { FX.text(G.player.x, G.player.y + 3, G.player.z, 'WAVE ' + (rd.waveIdx + 1), 'word'); Audio.play('horn'); }
        }
      }
    }
    if (!rd.objLock) rd.objective = `Wave ${Math.max(1, rd.waveIdx + 1)} of ${rd.waves.length} · ${alive + rd.pending.length} ${alive + rd.pending.length === 1 ? 'foe' : 'foes'}`;
  });
}

// weapons rise from the floor hatches (or sit on given spots)
function dispense(rd, n = 2, spots = null) {
  const A = G.arena;
  const pool = rd.i === 1 ? ['sword', 'spear', 'dagger'] : WEAPON_POOL;
  for (let k = 0; k < n; k++) {
    const s = spots ? spots[k] : A.hatches[k % A.hatches.length];
    if (!s) break;
    const from = { x: s.x, y: Terrain.heightAt(s.x, s.z) - 1.2, z: s.z };
    if (k > 0 && rd.i > 1 && rd.rng.chance(0.4)) {
      Pickups.spawn('bag', s.x, s.z, { type: rd.rng.pick(Object.keys(GRENADES)), count: 3 }, { from });
    } else Pickups.spawn('weapon', s.x, s.z, { weapon: makeWeapon(k === 0 && rd.i === 1 ? 'sword' : rd.rng.pick(pool)) }, { from });
  }
  Audio.play('thunk');
}

// ---------------------------------------------------------------- terrain layouts
function ringBlocks(r0, r1, n, o = {}) {
  const out = [], span = TAU / n, gap = o.gap ?? 0.05, off = o.off ?? 0;
  for (let k = 0; k < n; k++) out.push(Terrain.addSector(r0, r1, off + k * span + gap / 2, span - gap, { h: 0, ...o }));
  return out;
}
function standardBlocks(o = {}) {
  const c = Terrain.addDisc(0, 0, o.cr ?? 3.6, { h: 0, ...o });
  const mid = ringBlocks(o.m0 ?? 5.4, o.m1 ?? 10.4, 6, { off: 0.3, ...o });
  const outer = ringBlocks(o.o0 ?? 11.6, o.o1 ?? 17.6, 8, o);
  return { c, mid, outer, all: [c, ...mid, ...outer] };
}
const playerBlock = () => Terrain.blockAt(G.player.x, G.player.z);

// ---------------------------------------------------------------- round types
const SETUP = {
  beasts(rd) {
    fight(rd, rd.i === 1 ? ['tiger', 'spider'] : POOLS.beasts, rd.tier === 1 ? 2 : 3, 3.2 + rd.i * 0.75);
    rd.begin = () => dispense(rd);
  },
  gladiators(rd) {
    fight(rd, rd.i === 1 ? ['swordsman', 'duelist', 'spearman'] : POOLS.gladiators, rd.tier === 1 ? 2 : 3, 3.2 + rd.i * 0.75);
    rd.begin = () => dispense(rd);
    if (rd.tier >= 2) eyeStrikes(rd, 7);
  },
  mixed(rd) {
    fight(rd, POOLS.mixed, 3, 3.6 + rd.i * 0.8);
    rd.begin = () => {
      dispense(rd);
      if (rd.tier >= 2) { // a ring of spike plates that fire at random
        const plates = [];
        for (let k = 0; k < 8; k++) { const [x, z] = pol(k * (TAU / 8) + 0.2, 8.5); plates.push(spikes(x, z, 1.5)); }
        let t = 3;
        rd.parts.push((dt) => { t -= dt; if (t <= 0) { t = rand(1.4, 2.6); pick(plates).trigger(0.9, 0.7); } });
      }
    };
  },

  // ---- hazards only ----
  gauntlet(rd) {
    const total = 38 + rd.tier * 6;
    let left = total, phase = -1, phaseT = 0, run = null, chitT = 3;
    const order = rd.rng.shuffle(['spikes', 'bars', 'saws', 'rain', 'rings']).slice(0, 3 + (rd.tier >= 2 ? 1 : 0));
    const per = total / order.length;
    G.arena.setPyres(false);
    rd.zoom = 0.78; rd.start = [0, 0];
    rd.begin = () => { Audio.play('horn'); };
    rd.parts.push((dt) => {
      left -= dt; phaseT -= dt;
      rd.objective = `Survive  ${Math.floor(Math.max(0, left) / 60)}:${String(Math.ceil(Math.max(0, left)) % 60).padStart(2, '0')}`;
      if (left <= 0) { Hazards.retire(); if (!rd.done) rd.finish(); return; }
      if (phaseT <= 0 && phase < order.length - 1) {
        phase++; phaseT = per;
        Hazards.retire();
        run = PATTERNS[order[phase]](rd, phase);
        if (phase > 0) { Crowd.cheer(0.35); FX.text(G.player.x, G.player.y + 3, G.player.z, PATTERN_NAMES[order[phase]], 'word'); Audio.play('bell'); }
      }
      if (run) run(dt);
      chitT -= dt;   // credit chits lure the gladiator across the traps
      if (chitT <= 0) { chitT = 3.6; const [x, z] = openSpot(3, 15, 4); Pickups.spawn('credit', x, z, { n: 4 + rd.tier * 2 }, { life: 6 }); }
    });
  },

  // ---- platforming over the void ----
  void(rd) {
    const need = 5;
    let got = 0, strikeT = 5;
    G.arena.setPyres(false);
    rd.zoom = 0.74; rd.par = 75;
    const discs = [];
    const add = (x, z, r, o = {}) => { const b = Terrain.addDisc(x, z, r, { h: 0, depth: 1.4, ...o }); discs.push({ b, x, z, r, depth: o.d ?? 0 }); return b; };
    const [sx, sz] = pol(DOWN, 9);
    rd.start = [sx, sz];
    add(sx, sz, 3.0);
    let guard = 0;
    while (discs.length < 17 && guard++ < 600) {
      const from = discs[Math.floor(rd.rng() * discs.length)];
      const r = rd.rng.range(1.5, 2.5), gap = rd.rng.range(1.3, 2.9), a = rd.rng.range(0, TAU);
      const x = from.x + Math.cos(a) * (from.r + gap + r), z = from.z + Math.sin(a) * (from.r + gap + r);
      if (Math.hypot(x, z) > R - r - 1.6) continue;
      if (discs.some((d) => Math.hypot(d.x - x, d.z - z) < d.r + r + 1.1)) continue;
      add(x, z, r, { d: from.depth + 1 });
    }
    // the deepest platforms hold the relics; a third of the rest crumble underfoot
    const ranked = discs.slice(1).sort((a, b) => b.depth - a.depth || Math.hypot(b.x - sx, b.z - sz) - Math.hypot(a.x - sx, a.z - sz));
    const relicOn = [];
    for (const d of ranked) { if (relicOn.length >= need) break; if (relicOn.every((q) => Math.hypot(q.x - d.x, q.z - d.z) > 6)) relicOn.push(d); }
    for (const d of ranked) { if (relicOn.length >= need) break; if (!relicOn.includes(d)) relicOn.push(d); }
    for (const d of discs.slice(1)) {
      if (relicOn.includes(d)) continue;
      if (rd.rng.chance(0.4)) { d.b.crumble = true; d.b.crumbleDelay = 0.9; d.b.crumbleBack = 3.5; }
      else if (rd.rng.chance(0.3)) { // drifts between two berths if there is room
        const a = rd.rng.range(0, TAU), tx = d.x + Math.cos(a) * 2.6, tz = d.z + Math.sin(a) * 2.6;
        if (Math.hypot(tx, tz) < R - d.r - 1.6 && discs.every((q) => q === d || Math.hypot(q.x - tx, q.z - tz) > q.r + d.r + 0.9)) { d.b.moveA = [d.x, d.z]; d.b.moveB = [tx, tz]; d.b.moveSpeed = 0.7; }
      }
    }
    rd.begin = () => {
      Terrain.dropFloor(true); Audio.play('rumble'); FX.shake(0.8);
      for (const d of relicOn) Pickups.spawn('relic', d.x, d.z, {}, { block: d.b });
      if (rd.tier >= 2) { // dart turrets on the rim
        for (let k = 0; k < rd.tier - 1; k++) {
          const [x, z] = pol(FAR_ANG + (k ? 0.9 : -0.9), R - 2.2);
          Terrain.addDisc(x, z, 1.2, { h: 0, depth: 1.4 });
          turret(x, z, 3.4 - rd.tier * 0.3, (px, py, pz, ang) => {
            muzzleFlash(px, py, pz, ang, shotLook('bolt', 'enemy'), 6);
            spawnProjectile({ kind: 'bolt', x: px, y: py, z: pz, ang, speed: 15, dmg: 12 * rd.dmgMul, kb: 9, life: 3.2, owner: 'enemy' });
          });
        }
      }
    };
    rd.onRelic = () => { got++; FX.text(G.player.x, G.player.y + 2.8, G.player.z, `RELIC ${got}/${need}`, 'word'); if (got >= need) rd.finish(); };
    rd.parts.push((dt) => {
      rd.objective = `Relics  ${got} of ${need}`;
      strikeT -= dt;
      if (strikeT <= 0 && !rd.done) { // the Eye hurries you along
        strikeT = 5.2 - rd.tier * 0.6;
        const b = playerBlock();
        if (b) { const c = Terrain.centreOf(b); bombard(c.x, c.z, Math.min(b.r1, 2.3), 1.4, 16); }
      }
    });
    rd.cleanup = () => { Terrain.dropFloor(false); };
  },

  // ---- gas flood: the low ground becomes death, sections of floor rise as refuge ----
  gas(rd) {
    G.arena.setPyres(false);
    const B = standardBlocks();
    fight(rd, POOLS.terrain, 3, 3 + rd.i * 0.7);
    rd.objLock = true;
    let phase = 'calm', t = 6.5, up = [];
    rd.begin = () => dispense(rd);
    rd.parts.push((dt) => {
      t -= dt;
      const foes = livingEnemies() + rd.pending.length;
      const base = `Wave ${Math.max(1, rd.waveIdx + 1)} of ${rd.waves.length} · ${foes} ${foes === 1 ? 'foe' : 'foes'}`;
      if (phase === 'calm') { rd.objective = base; if (t <= 0 && !rd.done) { phase = 'rise'; t = 2.6; raise(); } }
      else if (phase === 'rise') { rd.objective = 'The miasma rises — climb!'; if (t <= 0) { phase = 'gas'; t = 7.5 + rd.tier; Terrain.setFlood('gas', 1); Audio.play('gas'); } }
      else if (phase === 'gas') { rd.objective = base + ' · gas ' + Math.ceil(t); if (t <= 0 || rd.done) { phase = 'drain'; t = 2.4; Terrain.setFlood('gas', 0); } }
      else if (phase === 'drain') { rd.objective = base; if (t <= 0) { phase = 'calm'; t = 7 - rd.tier * 0.6; for (const b of up) Terrain.raise(b, 0, 1.6); up = []; } }
    });
    function raise() {
      const p = G.player;
      const sorted = B.all.slice().sort((a, b) => dc(a) - dc(b));
      up = [sorted[0], sorted[rd.rng.int(1, 2)]];
      for (const b of rd.rng.shuffle(sorted.slice(3))) { if (up.length >= 5) break; up.push(b); }
      for (const b of up) { Terrain.raise(b, 1.4, 0.75); const c = Terrain.centreOf(b); FX.dust(c.x, c.z, 10, 0.1, 5); }
      Audio.play('rumble'); FX.shake(0.5);
      FX.text(p.x, p.y + 3, p.z, 'CLIMB', 'word');
      function dc(b) { const c = Terrain.centreOf(b); return Math.hypot(c.x - p.x, c.z - p.z); }
    }
    rd.cleanup = () => Terrain.setFlood('gas', 0);
  },

  // ---- lava: the floor is fire, islands sink and return, relics appear on far stones ----
  lava(rd) {
    G.arena.setPyres(false);
    rd.zoom = 0.76; rd.start = [0, 0]; rd.entry = 'drop';
    const B = standardBlocks({ cr: 4.2, m0: 6.0, m1: 10.4, o0: 12.2, o1: 17.6, gap: 0.2 });
    const heights = new Map();
    for (const b of B.all) { const h = b === B.c ? 0.8 : rd.rng.range(0.55, 1.15); heights.set(b, h); Terrain.raise(b, h, 0.5); }
    const need = 4 + rd.tier;
    rd.par = need * 15;
    let got = 0, relicBlock = null, sinkT = 7, foeT = 4, flooded = false;
    rd.dropSpot = () => { const b = pick(B.outer.filter((q) => q.state === 'idle' && q !== playerBlock())) || B.outer[0]; const c = Terrain.centreOf(b); return [c.x, c.z]; };
    const nextRelic = () => {
      const pb = playerBlock();
      const c = B.all.filter((b) => b !== pb && b !== relicBlock && b.state === 'idle');
      relicBlock = pick(c.length ? c : B.all);
      const q = Terrain.centreOf(relicBlock);
      Pickups.spawn('relic', q.x, q.z, {}, { block: relicBlock });
    };
    rd.begin = () => { nextRelic(); dispense(rd, 2, [Terrain.centreOf(B.mid[1]), Terrain.centreOf(B.mid[4])]); };
    rd.onRelic = () => { got++; FX.text(G.player.x, G.player.y + 2.8, G.player.z, `RELIC ${got}/${need}`, 'word'); if (got >= need) rd.finish(); else nextRelic(); };
    rd.parts.push((dt) => {
      rd.objective = `Relics  ${got} of ${need}`;
      if (!flooded && rd.t > 1.2) { flooded = true; Terrain.setFlood('lava', 1); Audio.play('fire'); Audio.play('rumble'); }
      if (rd.done) return;
      sinkT -= dt;
      if (sinkT <= 0) { // an island or two gives way, then returns
        sinkT = 6.2 - rd.tier * 0.8;
        const c = rd.rng.shuffle(B.all.filter((b) => b.state === 'idle' && b !== relicBlock));
        for (let k = 0; k < Math.min(c.length - 4, rd.tier >= 3 ? 2 : 1); k++) Terrain.crumbleBlock(c[k], 2.0, 4.5);
      }
      foeT -= dt;
      if (foeT <= 0) {
        foeT = 9 - rd.tier;
        if (livingEnemies() + rd.pending.length < 1 + rd.tier) rd.pending.push(rd.rng.pick(['gunner', 'spearman', 'spearman']));
      }
    });
    rd.cleanup = () => Terrain.setFlood('lava', 0);
  },

  // ---- siege: a fight while sections of the floor rise into ledges and walls ----
  siege(rd) {
    G.arena.setPyres(false);
    const B = standardBlocks();
    fight(rd, POOLS.terrain, 3, 3.4 + rd.i * 0.75);
    rd.begin = () => dispense(rd);
    let t = 3.5, warn = null;
    rd.parts.push((dt) => {
      t -= dt;
      if (warn && t <= 1.0) { for (const [b, h] of warn) Terrain.raise(b, h, 1.7); warn = null; Audio.play('rumble'); FX.shake(0.4); }
      if (t <= 0 && !rd.done) {
        t = 7.5 - rd.tier * 0.5;
        warn = [];
        for (const b of B.all) {
          const k = rd.rng();
          const h = k < 0.5 ? 0 : k < 0.8 ? 1.15 : 2.6;
          if (h !== b.target) { warn.push([b, h]); const c = Terrain.centreOf(b); FX.dust(c.x, c.z, 8, b.h + 0.1, 4); }
        }
        Audio.play('thunk');
      }
    });
  },

  // ---- bosses ----
  worm(rd) {
    rd.zoom = 0.7; rd.tokens = 3; rd.par = 120;
    G.arena.setPyres(false);
    rd.begin = () => {
      dispense(rd, 2);
      rd.boss = spawnEnemy('worm', 0, -4, { hpMul: 1, dmgMul: 1 });
      Audio.play('bossRoar'); FX.shake(1); Crowd.gasp(1);
    };
    rd.parts.push(() => {
      rd.objective = 'Slay the Devourer';
      // the round ends once its death throes have played out
      if (rd.boss && !rd.boss.alive && !rd.done) { Hazards.retire(); FirePools.clear(); G.player.iT = Math.max(G.player.iT, 0.5); if (rd.boss.deadT > 2.3) rd.finish(); }
    });
  },
  champion(rd) {
    rd.zoom = 0.76; rd.tokens = 3; rd.par = 120;
    rd.begin = () => {
      dispense(rd, 2);
      const A = G.arena, far = A.gates.reduce((a, b) => (Math.abs(Math.atan2(Math.sin(a.ang - FAR_ANG), Math.cos(a.ang - FAR_ANG))) < Math.abs(Math.atan2(Math.sin(b.ang - FAR_ANG), Math.cos(b.ang - FAR_ANG))) ? a : b));
      const gi = A.gates.indexOf(far);
      far.target = 1; rd.gateT[gi] = 4; Audio.play('gate');
      rd.boss = spawnEnemy('champion', far.ix, far.iz, { gate: far });
      Audio.play('horn'); Crowd.cheer(0.8);
    };
    rd.parts.push(() => {
      rd.objective = "Fell the Imperator's Hand";
      if (rd.boss && !rd.boss.alive && !rd.done) {
        for (const e of G.enemies) if (e.alive && e !== rd.boss) e.die({ noLoot: true, noReward: true });
        Hazards.retire(); G.player.iT = Math.max(G.player.iT, 0.5);
        if (rd.boss.deadT > 1.5) rd.finish();
      }
    });
  },
};

// the Eye punishes loitering with a bolt from above (used to season later fights)
function eyeStrikes(rd, every) {
  let t = every;
  rd.parts.push((dt) => {
    t -= dt;
    if (t <= 0 && !rd.done && livingEnemies() > 0) { t = every * rand(0.8, 1.3); const p = G.player; bombard(p.x + rand(-1, 1), p.z + rand(-1, 1), 2.3, 1.2, 18); }
  });
}

// ---------------------------------------------------------------- gauntlet patterns
const PATTERN_NAMES = { spikes: 'THE TEETH', bars: 'THE WHEEL', saws: 'THE BLADES', rain: 'JUDGEMENT', rings: 'THE TREMOR' };
const PATTERNS = {
  spikes(rd, n) {
    const plates = [];
    for (const [cnt, rad] of [[1, 0], [6, 4.4], [10, 8.8], [14, 13.2]]) for (let k = 0; k < cnt; k++) { const [x, z] = pol(k * (TAU / cnt) + rad * 0.21, rad); plates.push({ h: spikes(x, z, 1.75), ring: rad, k }); }
    let t = 1.2, step = 0;
    const speed = 1.25 - n * 0.1 - rd.tier * 0.08;
    return (dt) => {
      t -= dt;
      if (t > 0) return;
      t = speed; step++;
      const mode = Math.floor(step / 5) % 3, p = G.player;
      for (const q of plates) {
        let fire;
        if (mode === 0) fire = (q.k + step) % 2 === 0;                                                    // chequer
        else if (mode === 1) fire = Math.abs(q.ring - ((step * 4.4) % 17.6)) < 2.3;                        // ripple outward
        else fire = Math.hypot(q.h.x - p.x, q.h.z - p.z) < 4.6;                                            // hunts the player
        if (fire) q.h.trigger(0.8, 0.55);
      }
    };
  },
  bars(rd, n) {
    const dir = rd.rng.chance(0.5) ? 1 : -1;
    flameBars(0, 0, 17.5, dir * (0.62 + rd.tier * 0.08 + n * 0.04), 2 + (rd.tier >= 2 ? 1 : 0));
    let t = 4;
    return (dt) => {
      t -= dt;
      if (t <= 0) { t = 2.6 - rd.tier * 0.3; const p = G.player; bombard(p.x, p.z, 2.1, 1.15, 16); }
    };
  },
  saws(rd, n) {
    const a = rd.rng.range(0, Math.PI), c = Math.cos(a), s = Math.sin(a), cnt = 4 + (rd.tier >= 2 ? 1 : 0);
    for (let k = 0; k < cnt; k++) {
      const off = (k - (cnt - 1) / 2) * (30 / cnt), half = Math.sqrt(Math.max(1, (R - 1.5) ** 2 - off * off));
      const flip = k % 2 ? -1 : 1;
      saw(-s * off - c * half * flip, c * off - s * half * flip, -s * off + c * half * flip, c * off + s * half * flip, 7.5 + rd.tier + n * 0.5);
    }
    let t = 3;
    return (dt) => { t -= dt; if (t <= 0) { t = 3.2; const [x, z] = openSpot(2, 14, 0); shockwave(x, z, 9, 7, 12); Audio.play('rumble'); } };
  },
  rain(rd, n) {
    let t = 1;
    return (dt) => {
      t -= dt;
      if (t > 0) return;
      t = 0.62 - rd.tier * 0.06 - n * 0.03;
      const p = G.player;
      if (chance(0.45)) bombard(p.x + rand(-1.5, 1.5), p.z + rand(-1.5, 1.5), 2.2, 1.05, 18);
      else { const [x, z] = openSpot(0, 16, 0); bombard(x, z, rand(2, 3.2), 1.2, 18); }
    };
  },
  rings(rd, n) {
    let t = 1.2, k = 0;
    return (dt) => {
      t -= dt;
      if (t > 0) return;
      t = 1.75 - rd.tier * 0.12 - n * 0.05; k++;
      if (k % 3 === 0) { const [x, z] = openSpot(4, 13, 3); shockwave(x, z, 14, 8, 14); FX.teleCircle(x, z, 1, 0.3); }
      else shockwave(0, 0, R - 0.5, 8.5 + rd.tier, 14);
      Audio.play('rumble'); FX.shake(0.25);
    };
  },
};
