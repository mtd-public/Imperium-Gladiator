// The director: one small object per round (G.round) that brings on foes, runs traps, moves the ground
// and decides when the round is won. What each round *is* lives in roundlist.js; how it works is here.

import { G } from '../state.js';
import { ARENA_R as R, FAR_ANG, CAM, RUN_LENGTH } from '../config.js';
import { setDim } from '../core/gfx.js';
import { makeRng, TAU, rand, pick, chance, clamp01 } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { Terrain } from '../world/terrain.js';
import { holdStone, STONE_R, STONE_H } from '../world/holdstone.js';
import { Crowd } from '../world/crowd.js';
import { TYPES, spawnEnemy, crown, livingEnemies } from './enemy.js';
import { armEpic } from './gladiators.js';
import { Mercy } from './mercy.js';
import { hatch } from './scarabs.js';
import { Drones } from './drones.js';
import { Pickups, spawnProjectile, FirePools, shotLook, muzzleFlash } from './items.js';
import { makeWeapon, rollEpic, WEAPON_POOL, GRENADES } from '../items/weapons.js';
import { Hazards, spikes, flameBars, saw, bombard, shockwave, turret } from './hazards.js';

export { planRun, roundDef, ROUND_IDS } from './roundlist.js';

// what a round pays grows up to the tenth; past that, in Run+, it is doubled instead
export const rung = (rd) => Math.min(rd.i, RUN_LENGTH);
// what each foe is worth when a wave is being filled
const COST = { scarab: 1.7, scarabMother: 4, brawler: 1.4, duelist: 1.5, swordsman: 2, spearman: 2, gunner: 2.2, firebrand: 2.5, tiger: 2.5, spider: 2.5, axeman: 3, shark: 3.2, breacher: 3.6, spiderRider: 3.6 };
// mixed company, by how far into the run it is
const POOLS = {
  beasts: (rd) => (rd.i === 1 ? ['tiger', 'spider', 'scarab'] : ['tiger', 'tiger', 'spider', 'shark', 'spiderRider', 'scarab', 'scarab', ...(rd.tier > 1 ? ['scarabMother'] : [])]),
  rivals: (rd) => (rd.i === 1 ? ['swordsman', 'duelist', 'spearman'] : ['swordsman', 'swordsman', 'duelist', 'spearman', 'axeman', 'gunner', ...(rd.tier > 1 ? ['firebrand'] : []), ...(rd.tier > 2 ? ['breacher'] : [])]),
  mixed: (rd) => ['tiger', 'spider', 'spiderRider', 'shark', 'scarab', 'scarab', 'swordsman', 'duelist', 'spearman', 'axeman', 'gunner', ...(rd.tier > 1 ? ['firebrand'] : []), ...(rd.tier > 2 ? ['breacher'] : [])],
  terrain: () => ['swordsman', 'duelist', 'spearman', 'gunner', 'tiger', 'spider', 'axeman', 'scarab'],
};
const CHAMPIONS = ['Varro Half-Face', 'Sister Ash', 'Brother Mourn', 'Kest the Unburied', 'Nine-Finger Orso', 'The Widow Corvane', 'Old Thessaly', 'Lady Gallows', 'Dravik Bonelight', 'The Quiet Twin'];
const DOWN = FAR_ANG + Math.PI;          // toward the camera
const pol = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
const clock = (t) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.ceil(Math.max(0, t)) % 60).padStart(2, '0')}`;
const shout = (text) => { const p = G.player; FX.text(p.x, p.y + 3, p.z, text, 'word'); };

// ---------------------------------------------------------------- director
export function makeRound(def) {
  const i = def.i, tier = i <= 3 ? 1 : i <= 6 ? 2 : 3, plus = Math.floor((i - 1) / RUN_LENGTH);          // plus: how often they have stayed on (Run+)
  const rd = {
    i, def, tier, plus, trapMul: ([0.75, 1, 1.15][tier - 1] + 0.12 * Math.min(3, plus)) * Mercy.ease, rng: makeRng(def.seed), t: 0, objective: '', boss: null, bar: null, tokens: (tier >= 3 ? 3 : 2) + Math.min(2, plus), done: false,
    hpMul: (1 + 0.08 * (i - 1)) * Mercy.ease, dmgMul: (1.55 + 0.2 * (i - 1)) * Mercy.ease, hazardMul: 1,
    zoom: CAM.play, start: pol(DOWN, 3.5), entry: null, pending: [], spawnT: 0, gateT: [0, 0, 0, 0], idleT: 0,
    waves: [], waveIdx: -1, waveGap: 0, parts: [], begins: [], ends: [],
    // performance this round: decides the credit payout
    perf: { taken: 0, dodges: 0, deflects: 0, flair: 0, kills: 0, streak: 0, earned: 0 }, par: 0,
    onKill() { rd.idleT = 0; }, onDamage() { rd.idleT = 0; }, onTame() { rd.perf.flair += 2; if (G.run) G.run.stats.mounts++; },
    update(dt) { for (const p of rd.parts) p(dt); },
    finish() { rd.done = true; },
  };
  if (def.mob) rd.tokens++;                  // weaker foes, but more of them at once
  // whoever a drone brings: to order, or somebody nobody asked for
  rd.deliver = (s, x, y, z) => spawnOne(rd, s, [x, y, z]);
  rd.stranger = () => ({ t: rd.rng.pick(rd.i < 4 ? ['duelist', 'scarab', 'swordsman', 'brawler'] : ['duelist', 'swordsman', 'spearman', 'scarab', 'scarab', 'gunner', 'axeman', ...(rd.tier > 2 ? ['firebrand', 'tiger'] : [])]) });
  SETUP[def.kind](rd, def);
  Drones.direct(rd);
  return rd;
}

// Called by the game once the intro is over and the round is live. Should one part of it fail, the others still begin: a
// round that lacks what it is about could never be won.
export function beginRound(rd) {
  if (rd.def.dark) setDim(rd.def.dark);
  for (const f of rd.begins) { try { f(); } catch (e) { console.error(e); } }
}

// Called every frame of play.
export function updateRound(rd, dt) {
  rd.t += dt;
  // staggered spawning
  if (rd.pending.length) {
    rd.spawnT -= dt;
    if (rd.spawnT <= 0) {
      if (TYPES[rd.pending[0].t]?.pack && G.enemies.length > 22) rd.spawnT = 0.5;          // the next pack waits until there is room to swing
      else { spawnOne(rd, rd.pending.shift()); rd.spawnT = 0.6; }
    }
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

// The round is over: put the pit back as it was. Runs once, whether it was won, lost or abandoned.
export function endRound(rd) {
  if (rd.ended) return;
  rd.ended = true;
  Hazards.clear();
  FX.clearTeles();
  setDim(1);
  for (const f of rd.ends) f();
  for (const g of G.arena.gates) g.target = 0;
}

// ---------------------------------------------------------------- spawning
// s: a type name, or { t, hp, dmg, speed, size (multipliers), elite, title, bounty, young }
function spawnOne(rd, s, at) {
  if (typeof s === 'string') s = { t: s };
  const o = { hpMul: rd.hpMul * (s.hp || 1), dmgMul: rd.dmgMul * (s.dmg || 1), speedMul: (s.speed || 1) * (1 + 0.05 * Math.min(3, rd.plus)), size: s.size || 1 };
  let t = s.t;
  if (t === 'spiderRider') { t = 'spider'; o.rider = true; }
  if (rd.entry === 'air' && !at) {            // by drone: it can still be shot down
    const from = rd.dropSpot ? rd.dropSpot(t) : openSpot(5, 13, 6);
    Drones.send('carrier', { cargo: s, at: from });
    return null;
  }
  if (TYPES[t].pack) {                       // a pack, all at once, out of the floor
    const [x, z] = at ? [at[0], at[2]] : rd.dropSpot ? rd.dropSpot(t) : openSpot(5, 14, 5);
    const pack = hatch(x, z, TYPES[t].pack + (rd.i >= 6 ? 1 : 0) + (rd.plus ? 1 : 0), o);
    if (s.hp < 1) for (const q of pack) q.worth = 0.35 + 0.65 * s.hp;
    return pack[0];
  }
  const style = at ? 'at' : rd.entry || (t === 'shark' ? 'burrow' : t === 'spider' ? 'drop' : 'gate');
  let e;
  if (style === 'gate') {
    const A = G.arena, gi = Math.floor(Math.random() * A.gates.length), gate = A.gates[gi];
    if (gate.target === 0) Audio.play('gate');
    gate.target = 1; rd.gateT[gi] = 2.6;
    e = spawnEnemy(t, gate.ix, gate.iz, { ...o, gate });
  } else if (style === 'at') {
    e = spawnEnemy(t, at[0], at[2], { ...o, y: at[1], drop: true, silent: true });
  } else if (style === 'burrow') {
    const [x, z] = pol(rand(0, TAU), R - 3.5);
    e = spawnEnemy(t, x, z, o);
  } else {
    const [x, z] = rd.dropSpot ? rd.dropSpot(t) : openSpot(6, 14, 6, TYPES[t].berth ? 7 : 0);
    FX.teleCircle(x, z, 1.5 * o.size, 0.9, { y: Terrain.heightAt(x, z) });
    e = spawnEnemy(t, x, z, { ...o, y: 15, drop: true, silent: true });
  }
  if (s.elite) {
    crown(e); e.bounty = s.bounty ?? 8 + 2 * rung(rd);
    if (!s.plain) armEpic(e);
    if (s.title) { e.title = s.title; rd.bar = e; shout(s.title.toUpperCase()); Audio.play('horn'); Crowd.cheer(0.4); }
  }
  if (s.young) e.wasDazed = true;           // too small to carry anyone
  if (s.hp < 1) e.worth = 0.35 + 0.65 * s.hp;
  return e;
}
// a random point in the pit, at least `clear` from the player and `apart` from anything that needs room for its legs
function openSpot(r0, r1, clear = 5, apart = 0) {
  const p = G.player;
  for (let k = 0; k < 30; k++) {
    const [x, z] = pol(rand(0, TAU), rand(r0, r1));
    if (Math.hypot(x - p.x, z - p.z) >= clear && (k > 24 || !apart || G.enemies.every((q) => !q.alive || !q.def.berth || Math.hypot(x - q.x, z - q.z) >= apart))) return [x, z];
  }
  return pol(rand(0, TAU), r1);
}

function fillWaves(rd, pool, n, points, mob) {
  const waves = [];
  for (let w = 0; w < n; w++) {
    let left = points + w * 1.2, wave = [], guard = 0;
    while (left >= 1.4 && wave.length < 8 && guard++ < 60) {
      const t = rd.rng.pick(pool);
      if (COST[t] > left + 0.4) continue;
      if (t === 'shark' && pool.length > 1 && wave.filter((x) => x.t === 'shark').length >= 2) continue;
      wave.push({ t, ...mob }); left -= COST[t];
    }
    if (!wave.length) wave.push({ t: pool[0], ...mob });
    waves.push(wave);
  }
  return waves;
}

// The standard fight: waves arrive when the last one is nearly spent.
// o: { pool, waves, load (how much of everything), mob (multipliers for every foe), list (ready-made waves), alone (each wave waits for the last to die) }
function fight(rd, o) {
  const pool = typeof o.pool === 'string' ? POOLS[o.pool](rd) : o.pool;
  const n = o.waves || (rd.tier === 1 ? 2 : 3);
  if (o.entry) rd.entry = o.entry;
  rd.waves = o.list || fillWaves(rd, pool, n, (3.2 + Math.min(rd.i, 10) * 0.75 + Math.max(0, rd.i - 10) * 0.3) * (o.load || 1), o.mob);
  // a gang brings its captain with the last wave
  if (!o.list && pool.length === 1 && rd.i >= 3) {
    const last = rd.waves[rd.waves.length - 1];
    if (TYPES[last[0].t]?.pack) last[0] = { t: 'scarabMother' };
    else Object.assign(last[0], { elite: true, hp: 1.9 * (last[0].hp || 1), dmg: 1.12 * (last[0].dmg || 1), size: 1.17 });
  }
  // in Run+ every wave has someone crowned at the head of it
  if (rd.plus && !o.list) for (const w of rd.waves) if (TYPES[w[0].t]?.pack) w[0] = { t: 'scarabMother', ...o.mob }; else if (!w[0].elite) Object.assign(w[0], { elite: true, plain: true, hp: 1.5 * (w[0].hp || 1), dmg: 1.08 * (w[0].dmg || 1), size: 1.13, bounty: 8 });
  rd.par = 14 + rd.waves.reduce((s, w) => s + w.reduce((q, u) => q + COST[u.t] * (0.35 + 0.65 * (u.hp || 1)), 0), 0) * 6.5;
  rd.parts.push((dt) => {
    const alive = livingEnemies() + Drones.bringing() * (rd.entry === 'air' ? 1 : 0), last = rd.waveIdx >= rd.waves.length - 1;
    if (!rd.pending.length && alive <= (last || o.alone ? 0 : 1)) {
      if (last) { if (rd.waveIdx >= 0) rd.finish(); }
      else {
        rd.waveGap -= dt;
        if (rd.waveGap <= 0) {
          rd.waveIdx++; rd.waveGap = 1.6;
          rd.pending.push(...rd.waves[rd.waveIdx]); rd.spawnT = 0.2;
          if (rd.waveIdx > 0 && !o.alone) { shout('WAVE ' + (rd.waveIdx + 1)); Audio.play('horn'); }
          if (rd.onWave) rd.onWave(rd.waveIdx);
        }
      }
    }
    const foes = alive + rd.pending.reduce((n, u) => n + (TYPES[u.t]?.pack || 1), 0);
    rd.tally = `${rd.waves.length > 1 ? `${o.alone ? 'Trial' : 'Wave'} ${Math.max(1, rd.waveIdx + 1)} of ${rd.waves.length} · ` : ''}${foes} ${foes === 1 ? 'foe' : 'foes'}`;
    if (!rd.objLock) rd.objective = rd.tally;
  });
}

// weapons rise from the floor hatches (or sit on given spots). A gladiator who came unarmed is always offered a blade first.
function dispense(rd, n = 2, spots = null) {
  const A = G.arena, first = rd.i === 1, armed = !!G.player.weapon;
  const pool = first ? ['sword', 'spear', 'dagger'] : WEAPON_POOL;
  if (first && armed) n = 1;
  for (let k = 0; k < n; k++) {
    const s = spots ? spots[k] : A.hatches[k % A.hatches.length];
    if (!s) break;
    const from = { x: s.x, y: Terrain.heightAt(s.x, s.z) - 1.2, z: s.z };
    if (k > 0 && !first && rd.rng.chance(0.4)) {
      Pickups.spawn('bag', s.x, s.z, { type: rd.rng.pick(Object.keys(GRENADES)), count: 3 }, { from });
    } else {
      // an epic one now and then from the third round on, and the first for certain: nobody should go a whole run without having held one
      const t = k === 0 && first && !armed ? 'sword' : rd.rng.pick(pool), E = rd.i >= 3 && (!G.run.epicOut || rd.rng.chance(0.14)) ? rollEpic(t, G.run.epics, rd.rng) : null;
      if (E) G.run.epicOut = true;
      Pickups.spawn('weapon', s.x, s.z, { weapon: makeWeapon(t, 1, E), prize: !!E }, { from });
    }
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

// distance from the middle of a block to a point
const dist = (b, c) => { const q = Terrain.centreOf(b); return Math.hypot(q.x - c.x, q.z - c.z); };
// raise n sections of floor above the gas, always including one the player can reach
function refuge(rd, B, n) {
  const p = G.player, near = B.all.slice().sort((a, b) => dist(a, p) - dist(b, p));
  const up = [near[0]];
  if (n > 1) up.push(near[rd.rng.int(1, 2)]);
  for (const b of rd.rng.shuffle(near.slice(3))) { if (up.length >= n) break; up.push(b); }
  for (const b of up) { Terrain.raise(b, 1.4, 0.75); const c = Terrain.centreOf(b); FX.dust(c.x, c.z, 10, 0.1, 5); }
  Audio.play('rumble'); FX.shake(0.5);
  return up;
}
// stone islands with lava welling up between them
function lavaField(rd) {
  G.arena.setPyres(false);
  rd.zoom = 0.76; rd.start = [0, 0]; rd.entry = 'drop';
  const B = standardBlocks({ cr: 4.2, m0: 6.0, m1: 10.4, o0: 12.2, o1: 17.6, gap: 0.2 });
  for (const b of B.all) Terrain.raise(b, b === B.c ? 0.8 : rd.rng.range(0.55, 1.15), 0.5);
  rd.dropSpot = () => { const b = pick(B.outer.filter((q) => q.state === 'idle' && q !== playerBlock())) || B.outer[0]; const c = Terrain.centreOf(b); return [c.x, c.z]; };
  let flooded = false;
  rd.parts.push(() => { if (!flooded && rd.t > 1.2) { flooded = true; Terrain.setFlood('lava', 1); Audio.play('fire'); Audio.play('rumble'); } });
  rd.ends.push(() => Terrain.setFlood('lava', 0));
  return B;
}
// every few seconds an island or two gives way, then returns; `keep` names one to spare
function sinking(rd, B, keep, slack = 0) {
  let t = 7 + slack;
  rd.parts.push((dt) => {
    if (rd.done) return;
    t -= dt;
    if (t > 0) return;
    t = 6.2 - rd.tier * 0.8 + slack;
    const c = rd.rng.shuffle(B.all.filter((b) => b.state === 'idle' && b !== keep()));
    for (let k = 0; k < Math.min(c.length - 4, rd.tier >= 3 ? 2 : 1); k++) Terrain.crumbleBlock(c[k], 2.0, 4.5);
  });
}

// ---------------------------------------------------------------- twists: what else is going on during a fight
const TWIST = {
  // a ring of spike plates that fire at random
  plates(rd) {
    if (rd.tier < 2) return;
    const plates = [];
    for (let k = 0; k < 8; k++) { const [x, z] = pol(k * (TAU / 8) + 0.2, 8.5); plates.push(spikes(x, z, 1.5)); }
    let t = 3;
    rd.parts.push((dt) => { t -= dt; if (t <= 0 && !rd.done) { t = rand(1.4, 2.6); pick(plates).trigger(0.9, 0.7); } });
  },
  saws(rd) { rd.hazardMul = 0.6; layTracks(rd, 3, 6.2 + rd.tier * 0.5); },
  bars(rd) {
    rd.hazardMul = 0.3;                     // it would do all the killing otherwise
    G.arena.setPyres(false);
    flameBars(0, 0, 11.5, (rd.rng.chance(0.5) ? 1 : -1) * (0.5 + rd.tier * 0.05), 2);
  },
  shocks(rd) {
    let t = 5;
    rd.parts.push((dt) => {
      t -= dt;
      if (t > 0 || rd.done) return;
      t = 5.4 - rd.tier * 0.5;
      FX.teleCircle(0, 0, 1.6, 0.7, { y: 0 });
      setTimeoutIn(rd, 0.7, () => { shockwave(0, 0, R - 0.5, 8.2, 12); Audio.play('rumble'); FX.shake(0.4); });
    });
  },
};
// run fn after t seconds of round time (so pausing, slow motion and leaving the round all behave)
function setTimeoutIn(rd, t, fn) { const p = (dt) => { t -= dt; if (t <= 0) { rd.parts = rd.parts.filter((q) => q !== p); if (!rd.done) fn(); } }; rd.parts.push(p); }

// parallel saw tracks across the whole pit
function layTracks(rd, cnt, speed) {
  const a = rd.rng.range(0, Math.PI), c = Math.cos(a), s = Math.sin(a);
  for (let k = 0; k < cnt; k++) {
    const off = (k - (cnt - 1) / 2) * (30 / cnt), half = Math.sqrt(Math.max(1, (R - 1.5) ** 2 - off * off)), flip = k % 2 ? -1 : 1;
    saw(-s * off - c * half * flip, c * off - s * half * flip, -s * off + c * half * flip, c * off + s * half * flip, speed);
  }
}
// the Eye punishes loitering with a bolt from above
function eyeStrikes(rd, every) {
  let t = every;
  rd.parts.push((dt) => {
    t -= dt;
    if (t > 0 || rd.done || !livingEnemies()) return;
    t = every * rand(0.8, 1.3);
    const p = G.player;
    bombard(p.x + rand(-1, 1), p.z + rand(-1, 1), 2.3, 1.2, 18);
    if (every < 5) { const [x, z] = openSpot(2, 15, 3); bombard(x, z, 2.6, 1.35, 18); }       // a judged fight: two at a time
  });
}
// a wave of foes made of one strong rival
function rivalFor(rd, k, n) {
  const first = ['duelist', 'swordsman', 'spearman'], second = ['swordsman', 'axeman', 'spearman', 'gunner'], third = rd.tier > 1 ? ['axeman', 'breacher', 'breacher'] : ['axeman', 'swordsman'];
  return rd.rng.pick(n === 1 ? (rd.tier > 1 ? ['duelist', 'axeman', 'swordsman', 'breacher', 'spearman'] : ['duelist', 'axeman', 'swordsman']) : [first, second, third][k]);
}

// ---------------------------------------------------------------- round builders
const SETUP = {
  fight(rd, d) {
    fight(rd, d);
    if (d.twist !== 'saws') rd.dressed = d.twist ? 'rim' : 'all';
    rd.begins.push(() => { dispense(rd); if (d.twist) TWIST[d.twist](rd); });
    if (d.strikes && (rd.tier >= 2 || d.strikes < 5)) eyeStrikes(rd, d.strikes);
  },

  // ---- one great rival, or three in a row ----
  elite(rd, d) {
    rd.dressed = 'all';
    const n = d.trials || 1, names = rd.rng.shuffle([...CHAMPIONS]), list = [];
    for (let k = 0; k < n; k++) {
      const t = rivalFor(rd, k, n), light = COST[t] < 1.8;
      list.push([{ t, elite: true, plain: k < n - 1, title: names[k], hp: (n > 1 ? 1.7 + k * 0.35 : 2.9) * (light ? 1.5 : COST[t] > 3.2 ? 0.8 : 1), dmg: 1.18, speed: 1.12, size: 1.2, bounty: (n > 1 ? 8 : 26) + 3 * rung(rd) }]);
    }
    fight(rd, { pool: [], list, alone: true });
    rd.begins.push(() => { dispense(rd); Crowd.cheer(0.6); });
  },

  // ---- an ancient beast and its young; wear the old one down and it can be ridden ----
  elder(rd, d) {
    rd.dressed = 'all';
    const pup = { t: d.beast, young: true, ...d.young }, more = rd.tier - 1;
    const old = { t: d.beast, elite: true, title: d.title, size: d.size, hp: d.hp, dmg: 1.2, speed: 1.05, bounty: 30 + 3 * rung(rd) };
    fight(rd, { pool: [], list: [[old, { ...pup }, { ...pup }], Array.from({ length: 2 + more }, () => ({ ...pup })), Array.from({ length: 3 + more }, () => ({ ...pup }))] });
    rd.zoom = 0.84;
    rd.begins.push(() => dispense(rd));
  },

  // ---- mothers of scarabs, each larger than the last, and packs between them ----
  hive(rd) {
    rd.dressed = 'all';
    const mum = (k) => ({ t: 'scarabMother', elite: true, plain: true, size: 1 + 0.14 * k, hp: 1.1 + 0.4 * k, dmg: 1 + 0.08 * k, bounty: 12 + 2 * rung(rd) }), pack = () => ({ t: 'scarab' });
    fight(rd, { pool: [], list: [[mum(0), pack()], [mum(1), pack(), pack()], [{ ...mum(2), title: 'The Hive Mother', bounty: 26 + 3 * rung(rd) }, mum(0), pack()]] });
    rd.zoom = 0.84;
    rd.begins.push(() => dispense(rd));
  },

  // ---- a tame beast stands saddled in the pit, and a crowd of foes is coming ----
  saddle(rd, d) {
    rd.dressed = 'all';
    fight(rd, d);
    rd.zoom = 0.84;
    rd.begins.push(() => {
      const [x, z] = pol(FAR_ANG + 0.5, 3.5), t = rd.rng.pick(['tiger', 'tiger', 'spider']);
      const e = spawnEnemy(t, x, z, { hpMul: 1.5, dmgMul: rd.dmgMul, saddled: true });
      Object.assign(e, { gift: true, untargetable: true, wasDazed: true, mountable: true, dazeT: 1e9 });
      FX.ring(x, z, 0.5, 4, 0.5, { y: e.y });
      dispense(rd, 1);
    });
  },

  // ---- fists only: whatever was carried in is handed back at the end ----
  knuckles(rd, d) {
    rd.dressed = 'all';
    fight(rd, d);
    rd.noArms = true;
    let kept = null, bag = null;
    rd.begins.push(() => { const p = G.player; kept = p.weapon; bag = p.bag; p.weapon = null; p.bag = null; p.setHeld(); if (kept) shout('UNARMED'); });
    const back = () => { const p = G.player; if (kept) { p.weapon = kept; p.setHeld(); } if (bag) p.bag = bag; kept = bag = null; };
    rd.onClear = back; rd.ends.push(back);
  },

  // ---- more grenades than sense ----
  powder(rd, d) {
    rd.dressed = 'all';
    fight(rd, d);
    const kinds = rd.rng.shuffle(Object.keys(GRENADES));
    const bag = (k, n) => { const A = G.arena, s = A.hatches[k % A.hatches.length]; Pickups.spawn('bag', s.x, s.z, { type: kinds[k % kinds.length], count: n }, { from: { x: s.x, y: -1.2, z: s.z } }); Audio.play('thunk'); };
    rd.begins.push(() => { bag(0, 5); bag(1, 5); if (!G.player.weapon) dispense(rd, 1, [G.arena.hatches[2]]); });
    rd.onWave = (w) => { if (w) bag(w + 1, 4); };
  },

  // ---- hazards only ----
  gauntlet(rd, d) {
    const total = (d.patterns ? 34 : 38) + rd.tier * 6;
    let left = total, phase = -1, phaseT = 0, run = null, chitT = 3;
    const order = d.patterns || rd.rng.shuffle(['spikes', 'bars', 'saws', 'rain', 'rings']).slice(0, 3 + (rd.tier >= 2 ? 1 : 0));
    const per = total / order.length;
    G.arena.setPyres(false);
    rd.zoom = 0.78; rd.start = [0, 0];
    rd.begins.push(() => Audio.play('horn'));
    rd.parts.push((dt) => {
      left -= dt; phaseT -= dt;
      rd.objective = 'Survive  ' + clock(left);
      if (left <= 0) { Hazards.retire(); if (!rd.done) rd.finish(); return; }
      if (phaseT <= 0 && phase < order.length - 1) {
        phase++; phaseT = per;
        Hazards.retire();
        run = PATTERNS[order[phase]](rd, phase);
        if (phase > 0) { const [x, z] = openSpot(3, 9, 4); Pickups.spawn('vial', x, z, {}, { life: 9 });          // something for whoever has come this far
          Crowd.cheer(0.35); shout(PATTERN_NAMES[order[phase]]); Audio.play('bell'); }
      }
      if (run) run(dt);
      chitT -= dt;   // credit chits lure the gladiator across the traps
      if (chitT <= 0) { chitT = 3.6; const [x, z] = openSpot(3, 15, 4); Pickups.spawn('credit', x, z, { n: 4 + rd.tier * 2 }, { life: 6 }); }
    });
  },

  // ---- relics scattered among working traps; the traps change as they are gathered ----
  offering(rd) {
    const need = 7 + rd.tier, order = rd.rng.shuffle(['spikes', 'bars', 'saws', 'rings']).slice(0, 3);
    let got = 0, phase = -1, run = null;
    G.arena.setPyres(false);
    rd.zoom = 0.76; rd.start = [0, 0]; rd.par = need * 6.5;
    const next = () => { const [x, z] = openSpot(5, 16.5, 11); Pickups.spawn('relic', x, z); };
    rd.begins.push(() => { Audio.play('horn'); next(); });
    rd.onRelic = () => {
      got++; shout(`RELIC ${got}/${need}`);
      if (got >= need) { Hazards.retire(); rd.finish(); } else next();
    };
    rd.parts.push((dt) => {
      rd.objective = `Relics  ${got} of ${need}`;
      const want = Math.min(order.length - 1, Math.floor((got / need) * order.length));
      if (want !== phase) { phase = want; Hazards.retire(); run = PATTERNS[order[phase]](rd, phase); if (phase) { shout(PATTERN_NAMES[order[phase]]); Audio.play('bell'); } }
      if (run && !rd.done) run(dt);
    });
  },

  // ---- platforming over the void ----
  leap(rd, d) {
    const need = 5;
    let got = 0, strikeT = 5;
    G.arena.setPyres(false);
    rd.zoom = 0.74; rd.par = 75;
    const discs = [];
    const add = (x, z, r, o = {}) => { const b = Terrain.addDisc(x, z, r, { h: 0, depth: 1.4, plain: true, ...o }); discs.push({ b, x, z, r, depth: o.d ?? 0, link: o.link ?? 0 }); return b; };
    const [sx, sz] = pol(DOWN, 9);
    rd.start = [sx, sz];
    add(sx, sz, 3.0);
    const roomy = d.drift === 1;             // drifting stones need berths to drift between
    let guard = 0;
    while (discs.length < (roomy ? 14 : 17) && guard++ < 900) {
      const from = discs[Math.floor(rd.rng() * discs.length)];
      const r = rd.rng.range(1.5, 2.5), gap = roomy ? rd.rng.range(1.1, 2.1) : rd.rng.range(1.3, 2.9), a = rd.rng.range(0, TAU);
      const x = from.x + Math.cos(a) * (from.r + gap + r), z = from.z + Math.sin(a) * (from.r + gap + r);
      if (Math.hypot(x, z) > R - r - 1.6) continue;
      if (discs.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + r + (roomy ? 1.0 : 1.1))) continue;
      add(x, z, r, { d: from.depth + 1, link: a });
    }
    // the deepest platforms hold the relics
    const ranked = discs.slice(1).sort((a, b) => b.depth - a.depth || Math.hypot(b.x - sx, b.z - sz) - Math.hypot(a.x - sx, a.z - sz));
    const relicOn = [];
    for (const q of ranked) { if (relicOn.length >= need) break; if (relicOn.every((w) => Math.hypot(w.x - q.x, w.z - q.z) > 6)) relicOn.push(q); }
    for (const q of ranked) { if (relicOn.length >= need) break; if (!relicOn.includes(q)) relicOn.push(q); }
    for (const q of discs.slice(1)) {
      const relic = relicOn.includes(q);
      if (rd.rng.chance(d.crumble) && (!relic || d.crumble === 1)) { q.b.crumble = true; q.b.crumbleDelay = relic ? 1.3 : 0.95; q.b.crumbleBack = 3.2; continue; }
      if (!rd.rng.chance(d.drift) || (relic && d.drift < 1)) continue;
      // drifts to and fro across the way it is reached, if there is room for it
      for (let k = 0; k < 8; k++) {
        const a = roomy ? q.link + (rd.rng.chance(0.5) ? 1 : -1) * (Math.PI / 2 + rd.rng.range(-0.5, 0.5)) : rd.rng.range(0, TAU), far = roomy ? 2.3 : 2.6;
        const tx = q.x + Math.cos(a) * far, tz = q.z + Math.sin(a) * far;
        if (Math.hypot(tx, tz) > R - q.r - 1.6) continue;
        if (!discs.every((w) => w === q || Math.hypot(w.x - tx, w.z - tz) > w.r + q.r + (w.b.moveA ? 1.4 : 0.8))) continue;
        q.b.moveA = [q.x, q.z]; q.b.moveB = [tx, tz]; q.b.moveSpeed = roomy ? rd.rng.range(0.6, 1.0) : 0.7;
        if (roomy) q.b.moveT = 0;
        break;
      }
    }
    rd.begins.push(() => {
      Terrain.dropFloor(true); Audio.play('rumble'); FX.shake(0.8);
      for (const q of relicOn) Pickups.spawn('relic', q.x, q.z, {}, { block: q.b });
      if (rd.tier >= 2) {                  // dart turrets, between the stones and near enough to be seen before they fire
        const free = (x, z) => discs.every(({ b, r }) => [[b.cx, b.cz], b.moveA, b.moveB].every((c) => !c || Math.hypot(c[0] - x, c[1] - z) > r + 1.7));
        for (let k = 0; k < rd.tier - 1; k++) {
          const side = k ? 1 : -1, want = pol(FAR_ANG + side, 12.5);
          let best = 1e9, at = pol(FAR_ANG + side * 0.9, R - 2.2);
          for (let a = 0.4; a < 1.7; a += 0.05) for (let r = 7; r <= R - 2.2; r += 0.5) {
            const c = pol(FAR_ANG + side * a, r), far = Math.hypot(c[0] - want[0], c[1] - want[1]);
            if (far < best && free(...c)) { best = far; at = c; }
          }
          const [x, z] = at;
          Terrain.addDisc(x, z, 1.2, { h: 0, depth: 1.4, plain: true, tag: 'gun' });
          turret(x, z, 3.4 - rd.tier * 0.3, (px, py, pz, ang, from) => {
            muzzleFlash(px, py, pz, ang, shotLook('bolt', 'enemy'), 6);
            spawnProjectile({ kind: 'bolt', x: px, y: py, z: pz, ang, speed: 15, dmg: 12 * rd.dmgMul, kb: 9, life: 3.2, owner: 'enemy', from });
          });
        }
      }
    });
    rd.onRelic = () => { got++; shout(`RELIC ${got}/${need}`); if (got >= need) rd.finish(); };
    rd.parts.push((dt) => {
      rd.objective = `Relics  ${got} of ${need}`;
      strikeT -= dt;
      if (strikeT <= 0 && !rd.done && d.crumble < 1) { // the Eye hurries you along; crumbling stones do that by themselves
        strikeT = 5.2 - rd.tier * 0.6;
        const b = playerBlock();
        if (b) { const c = Terrain.centreOf(b); bombard(c.x, c.z, Math.min(b.r1, 2.3), 1.4, 16); }
      }
    });
    rd.ends.push(() => Terrain.dropFloor(false));
  },

  // ---- gas flood: the low ground becomes death, sections of floor rise as refuge ----
  miasma(rd) {
    G.arena.setPyres(false);
    const B = standardBlocks();
    fight(rd, { pool: 'terrain', waves: 3, load: 0.94 });
    rd.objLock = true;
    let phase = 'calm', t = 6.5, up = [];
    rd.begins.push(() => dispense(rd));
    rd.parts.push((dt) => {
      t -= dt;
      if (phase === 'calm') { rd.objective = rd.tally; if (t <= 0 && !rd.done) { phase = 'rise'; t = 2.6; up = refuge(rd, B, 5); shout('CLIMB'); } }
      else if (phase === 'rise') { rd.objective = 'The miasma rises — climb!'; if (t <= 0) { phase = 'gas'; t = 7.5 + rd.tier; Terrain.setFlood('gas', 1); Audio.play('gas'); } }
      else if (phase === 'gas') { rd.objective = rd.tally + ' · miasma ' + Math.ceil(t); if (t <= 0 || rd.done) { phase = 'drain'; t = 2.4; Terrain.setFlood('gas', 0); } }
      else if (phase === 'drain') { rd.objective = rd.tally; if (t <= 0) { phase = 'calm'; t = 7 - rd.tier * 0.6; for (const b of up) Terrain.raise(b, 0, 1.6); up = []; } }
    });
    rd.ends.push(() => Terrain.setFlood('gas', 0));
  },

  // ---- gas with nobody else in the pit: fewer ledges each time, and none of them last ----
  breath(rd) {
    G.arena.setPyres(false);
    const B = standardBlocks();
    let left = 44 + rd.tier * 4, phase = 'calm', t = 2.2, n = 0, up = [], hop = 0, chitT = 1.5;
    rd.zoom = 0.8; rd.start = [0, 0];
    rd.begins.push(() => Audio.play('horn'));
    rd.parts.push((dt) => {
      left -= dt; t -= dt; chitT -= dt;
      rd.objective = (phase === 'rise' ? 'Climb!  ' : 'Survive  ') + clock(left);
      if (left <= 0) { if (!rd.done) { Terrain.setFlood('gas', 0); rd.finish(); } return; }
      if (phase === 'calm') {
        if (chitT <= 0) { chitT = 1.2; const [x, z] = openSpot(4, 15, 4); Pickups.spawn('credit', x, z, { n: 5 + rd.tier * 2 }, { life: 5 }); }
        if (t <= 0) { phase = 'rise'; t = Math.max(1.8, 2.7 - n * 0.2); up = refuge(rd, B, Math.max(2, 5 - n)); shout('CLIMB'); }
      } else if (phase === 'rise') { if (t <= 0) { phase = 'gas'; t = 7 + rd.tier; hop = 3; Terrain.setFlood('gas', 1); Audio.play('gas'); } }
      else if (phase === 'gas') {
        hop -= dt;
        const here = playerBlock();
        if (hop <= 0 && here && here.state === 'idle' && t > 2.6) {      // the ledge underfoot gives way: its neighbours come up first
          hop = 4.2;
          const c = Terrain.centreOf(here), near = B.all.filter((b) => b !== here && b.state === 'idle').sort((a, b) => dist(a, c) - dist(b, c)).slice(0, 2);
          for (const b of near) { Terrain.raise(b, 1.4, 2.6); if (!up.includes(b)) up.push(b); }
          Terrain.crumbleBlock(here, 1.9, 5); shout('MOVE'); Audio.play('rumble'); FX.shake(0.35);
        }
        if (t <= 0) { phase = 'drain'; t = 1.9; Terrain.setFlood('gas', 0); }
      } else if (t <= 0) { phase = 'calm'; t = 3.4; n++; chitT = 0.2; for (const b of B.all) Terrain.raise(b, 0, 1.8); up = []; }
    });
    rd.ends.push(() => Terrain.setFlood('gas', 0));
  },

  // ---- lava: the floor is fire, islands sink and return, relics appear on far stones ----
  crucible(rd) {
    const B = lavaField(rd), need = 4 + rd.tier;
    rd.par = need * 15;
    let got = 0, relicBlock = null, foeT = 4, sent = 0;
    const nextRelic = () => {
      const pb = playerBlock();
      const c = B.all.filter((b) => b !== pb && b !== relicBlock && b.state === 'idle');
      relicBlock = pick(c.length ? c : B.all);
      const q = Terrain.centreOf(relicBlock);
      Pickups.spawn('relic', q.x, q.z, {}, { block: relicBlock });
    };
    rd.begins.push(() => { nextRelic(); dispense(rd, 2, [Terrain.centreOf(B.mid[1]), Terrain.centreOf(B.mid[4])]); });
    rd.onRelic = () => { got++; shout(`RELIC ${got}/${need}`); if (got >= need) rd.finish(); else nextRelic(); };
    sinking(rd, B, () => relicBlock);
    rd.parts.push((dt) => {
      rd.objective = `Relics  ${got} of ${need}`;
      if (rd.done) return;
      foeT -= dt;
      if (foeT <= 0) {
        foeT = 9 - rd.tier;
        if (sent < 6 + 2 * rd.tier && livingEnemies() + rd.pending.length < 1 + rd.tier) { sent++; rd.pending.push(rd.rng.pick(['gunner', 'spearman', 'spearman'])); }
      }
    });
  },

  // ---- lava, and every island is held by someone ----
  islands(rd) {
    const B = lavaField(rd);
    fight(rd, { pool: ['spearman', 'gunner', 'swordsman', 'duelist', ...(rd.tier > 1 ? ['firebrand', 'axeman'] : [])], waves: 3, load: 0.85 });
    rd.begins.push(() => dispense(rd, 2, [Terrain.centreOf(B.mid[1]), Terrain.centreOf(B.mid[4])]));
    sinking(rd, B, () => null, 2);
  },

  // ---- a fight while sections of the floor rise into ledges and walls ----
  shifting(rd) {
    G.arena.setPyres(false);
    const B = standardBlocks();
    fight(rd, { pool: 'terrain', waves: 3 });
    rd.begins.push(() => dispense(rd));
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

  // ---- three stones to stand on until they rise. Those who want them back keep coming, but there is an end to them: once the
  // last has fallen nobody is left to take the stones, and they rise by themselves ----
  hold(rd) {
    G.arena.setPyres(false);
    const off = rd.rng.range(0, TAU), spots = [], need = 4.2 + rd.tier * 0.5, most = 8 + 2 * rd.tier;
    for (let k = 0; k < 3; k++) {
      const [x, z] = pol(off + (k * TAU) / 3, 10.5), s = holdStone(x, z);
      s.b = Terrain.addDisc(x, z, STONE_R, { h: STONE_H, depth: 1.6, bare: true }); spots.push(s);
    }
    rd.zoom = 0.8; rd.start = [0, 0]; rd.par = 58;
    let foeT = 1.2, sent = 0, held = 0, tick = 0, on = null, idle = 0, over = 0;
    const pool = ['swordsman', 'duelist', 'spearman', ...(rd.tier > 1 ? ['tiger', 'gunner', 'axeman'] : [])];
    const tell = () => G.game.tell('Stand on a glowing stone', 'Stay there until it rises. There are three');
    const win = (s) => {
      s.held = true; s.k = 1; held++; Terrain.raise(s.b, 1.2, 1.5);
      shout(held < 3 ? `${held} OF 3 HELD` : 'ALL HELD'); Audio.play('bell'); Audio.play('rumble'); FX.shake(0.5); Crowd.cheer(0.6); FX.ring(s.x, s.z, 0.5, 6, 0.5, { y: 0 });
      if (held === 3) rd.finish();
    };
    rd.wants = () => (on ? [] : spots.filter((s) => !s.held));
    rd.begins.push(() => { for (const s of spots) s.show(); tell(); }, () => dispense(rd));
    rd.parts.push((dt) => {
      const p = G.player, me = p.mount || p; on = null;
      for (const s of spots) {
        const here = !s.held && !rd.done && Math.hypot(me.x - s.x, me.z - s.z) < STONE_R;
        if (here) { on = s; tick -= dt; if (tick <= 0) { tick = 0.38; Audio.play('climb', s.k); } }
        if (!s.held) s.k = clamp01(s.k + (here ? dt / need : -dt / 14));
        s.tick(dt, rd.t, here, s.b.h, s.k > 0 ? [me, ...G.enemies].filter((e) => Math.hypot(e.x - s.x, e.z - s.z) < STONE_R + 1.5) : []);
        if (s.k >= 1 && !s.held) { win(s); rd.perf.flair++; on = null; }
      }
      // whoever has not found out yet what is wanted of them is told again
      if (on || held) idle = 0; else if ((idle += dt) > 13) { idle = 0; tell(); }
      rd.objective = (on ? `Hold it  ${Math.round(on.k * 100)}%` : 'Stand on the stones') + `  ·  ${held} of 3`;
      foeT -= dt;
      if (foeT <= 0 && !rd.done && sent < most) { foeT = 4.6 - rd.tier * 0.5; if (livingEnemies() + rd.pending.length < 2 + rd.tier) { sent++; rd.pending.push({ t: rd.rng.pick(pool), hp: 0.85 }); } }
      if (sent >= most && !rd.done && !livingEnemies() && !rd.pending.length) { if (over === 0) shout('NOBODY IS LEFT'); if ((over += dt) > 1.4) { over = 0.4; win(spots.find((s) => !s.held)); } } else over = 0;
    });
    rd.ends.push(() => { for (const s of spots) s.close(); });
  },

  // ---- bosses ----
  worm(rd) {
    rd.zoom = 0.7; rd.wide = true; rd.tokens = 3; rd.par = 120;
    G.arena.setPyres(false);
    rd.begins.push(() => {
      dispense(rd, 2);
      rd.boss = spawnEnemy('worm', 0, -4, { hpMul: 1.12 * Mercy.ease, dmgMul: 1.75 * Mercy.ease });
      Audio.play('bossRoar'); FX.shake(1); Crowd.gasp(1);
    });
    rd.parts.push(() => {
      rd.objective = 'Slay the Devourer';
      // the round ends once its death throes have played out
      if (rd.boss && !rd.boss.alive && !rd.done) { Hazards.retire(); FirePools.clear(); G.player.iT = Math.max(G.player.iT, 0.5); if (rd.boss.deadT > 2.3) rd.finish(); }
    });
  },
  champion(rd) {
    rd.zoom = 0.76; rd.tokens = 3; rd.par = 120;
    G.arena.setPyres(false);                 // nothing in the pit stands taller than he does
    rd.begins.push(() => {
      dispense(rd, 2);
      const A = G.arena, far = A.gates.reduce((a, b) => (Math.abs(Math.atan2(Math.sin(a.ang - FAR_ANG), Math.cos(a.ang - FAR_ANG))) < Math.abs(Math.atan2(Math.sin(b.ang - FAR_ANG), Math.cos(b.ang - FAR_ANG))) ? a : b));
      const gi = A.gates.indexOf(far);
      far.target = 1; rd.gateT[gi] = 4; Audio.play('gate');
      rd.boss = spawnEnemy('champion', far.ix, far.iz, { gate: far, hpMul: 1.12 * Mercy.ease, dmgMul: 1.75 * Mercy.ease });
      Audio.play('horn'); Crowd.cheer(0.8);
    });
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
    layTracks(rd, 4 + (rd.tier >= 2 ? 1 : 0), 7.5 + rd.tier + n * 0.5);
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
