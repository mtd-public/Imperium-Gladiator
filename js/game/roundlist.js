// Every round the pit can hold: forty-three of them, and two ways for a run to end. A run is ten rounds:
// an opening fight, eight drawn from this list, and a final boss (see planRun).
//
// fam     what sort of round it is; a run draws across the families so no two runs play alike
//           gang   one kind of foe, in numbers        fight  mixed foes, usually with a twist
//           elite  few, and far stronger              trap   no foe but the floor
//           leap   platforming over the void          gas · lava · rise   the ground is the enemy
// from    the earliest round it may be drawn for        open   may also be the opening fight
// calm    nobody to fight: never two of these in a row
// mood    the light it is fought in (MOODS in palette.js), if not the usual one for its floor
// kind    the builder in rounds.js that sets it up; every other key is an option for that builder

import { RUN_LENGTH, FUMES } from '../config.js';
import { makeRng } from '../core/util.js';

export const ROUNDS = [
  // ---- gangs ----
  { id: 'pride', name: 'The Pride', sub: 'Tigers, and nothing but tigers', fam: 'gang', kind: 'fight', open: true, pool: ['tiger'] },
  { id: 'knives', name: 'A Knife Each', sub: 'A gang of cutthroats', fam: 'gang', kind: 'fight', open: true, pool: ['duelist'] },
  { id: 'shieldwall', name: 'The Shield Wall', sub: 'Break the line, or go around it', fam: 'gang', kind: 'fight', open: true, pool: ['swordsman'] },
  { id: 'javelins', name: 'The Javelin Line', sub: 'Keep moving', fam: 'gang', kind: 'fight', from: 2, pool: ['spearman'] },
  { id: 'brood', name: 'The Brood', sub: 'Widows, from above', fam: 'gang', kind: 'fight', from: 2, pool: ['spider'], mood: 'moon' },
  { id: 'swarm', name: 'The Swarm', sub: 'Goo Scarabs. Never let them close the ring', fam: 'gang', kind: 'fight', from: 2, open: true, pool: ['scarab'], load: 1.15, mood: 'moon' },
  { id: 'headsmen', name: 'The Headsmen', sub: 'Slow, enormous, and many', fam: 'gang', kind: 'fight', from: 3, pool: ['axeman'] },
  { id: 'firingsquad', name: 'The Crossfire', sub: 'Gunners. Close the distance', fam: 'gang', kind: 'fight', from: 3, pool: ['gunner'] },
  { id: 'arsonists', name: 'The Arsonists', sub: 'They came to burn it all', fam: 'gang', kind: 'fight', from: 3, pool: ['firebrand'], floor: 'stone', mood: 'lava' },
  { id: 'outriders', name: 'The Outriders', sub: 'Spears from the saddle', fam: 'gang', kind: 'fight', from: 4, pool: ['spiderRider'] },
  { id: 'shiver', name: 'The Shiver', sub: 'Fins in the sand', fam: 'gang', kind: 'fight', from: 4, pool: ['shark'] },
  { id: 'breach', name: 'The Breach', sub: 'Plate armour and bolt guns', fam: 'gang', kind: 'fight', from: 5, pool: ['breacher'], floor: 'stone' },

  // ---- fights ----
  { id: 'rivals', name: 'Blood Rivals', sub: 'The condemned fight for the Eye', fam: 'fight', kind: 'fight', open: true, pool: 'rivals', strikes: 7 },
  { id: 'feeding', name: 'Feeding Time', sub: 'Beasts of the void', fam: 'fight', kind: 'fight', open: true, pool: 'beasts' },
  { id: 'rabble', name: 'The Rabble', sub: 'Weak alone. They are not alone', fam: 'fight', kind: 'fight', from: 2, pool: ['duelist', 'swordsman', 'spearman'], waves: 4, load: 1.5, mob: { hp: 0.45, dmg: 0.6, size: 0.93 } },
  { id: 'hounds', name: 'Hunter and Hound', sub: 'Claws in front, javelins behind', fam: 'fight', kind: 'fight', from: 2, pool: ['tiger', 'spearman'] },
  { id: 'melee', name: 'The Melee', sub: 'All against all, on a floor of teeth', fam: 'fight', kind: 'fight', from: 3, pool: 'mixed', waves: 3, twist: 'plates' },
  { id: 'threshing', name: 'The Threshing Floor', sub: 'Mind the blades', fam: 'fight', kind: 'fight', from: 4, pool: 'rivals', twist: 'saws', load: 0.85 },
  { id: 'wheel', name: 'The Burning Wheel', sub: 'Jump the fire, then strike', fam: 'fight', kind: 'fight', from: 4, pool: 'rivals', twist: 'bars', load: 0.85, floor: 'stone', mood: 'lava' },
  { id: 'judged', name: 'Under Judgement', sub: 'The Eye strikes where you stand', fam: 'fight', kind: 'fight', from: 4, pool: 'beasts', strikes: 3.2, load: 0.9 },
  { id: 'tremor', name: 'The Tremor', sub: 'Fight between the shocks', fam: 'fight', kind: 'fight', from: 4, pool: 'mixed', twist: 'shocks', load: 0.85 },
  { id: 'saddle', name: 'The Saddled Beast', sub: 'A mount waits for you. So does a mob', fam: 'fight', kind: 'saddle', from: 3, pool: ['duelist', 'swordsman', 'spearman', 'gunner'], waves: 3, load: 1.6, mob: { hp: 0.7, dmg: 0.75 } },
  { id: 'knuckles', name: 'Bare Knuckles', sub: 'Weapons stay outside', fam: 'fight', kind: 'knuckles', from: 2, pool: ['brawler'], load: 0.9 },
  { id: 'powder', name: 'Powder Day', sub: 'Grenades on the house', fam: 'fight', kind: 'powder', from: 3, pool: ['swordsman', 'duelist', 'axeman'], waves: 4, load: 1.5, mob: { hp: 0.75, dmg: 0.7 }, floor: 'stone' },
  { id: 'airlift', name: 'From Above', sub: 'Every one of them comes by drone. Shoot, or wait', fam: 'fight', kind: 'fight', from: 3, pool: ['duelist', 'swordsman', 'spearman', 'gunner', 'scarab'], waves: 4, load: 1.25, mob: { hp: 0.8, dmg: 0.85 }, entry: 'air', mood: 'dusk' },
  { id: 'lightsout', name: 'Lights Out', sub: 'Watch for their eyes', fam: 'fight', kind: 'fight', from: 4, pool: ['duelist', 'spider', 'tiger', 'swordsman'], dark: 0.3, floor: 'stone' },

  // ---- elites ----
  { id: 'duel', name: 'The Duel', sub: 'One rival. The best of them', fam: 'elite', kind: 'elite', from: 3, mood: 'throne' },
  { id: 'trials', name: 'Three Trials', sub: 'One at a time, each worse', fam: 'elite', kind: 'elite', from: 5, trials: 3 },
  { id: 'alpha', name: 'King of Beasts', sub: 'The old tiger, and its young', fam: 'elite', kind: 'elder', from: 4, beast: 'tiger', title: 'Old Hunger', size: 1.42, hp: 3.0, young: { size: 0.74, hp: 0.42, dmg: 0.6, speed: 1.08 } },
  { id: 'broodmother', name: 'The Broodmother', sub: 'Everything here is hers', fam: 'elite', kind: 'elder', from: 5, beast: 'spider', mood: 'moon', title: 'Mother of Widows', size: 1.36, hp: 2.7, young: { size: 0.6, hp: 0.3, dmg: 0.5, speed: 1.1 }, floor: 'stone' },

  { id: 'hive', name: 'The Hive', sub: 'Break her, and she is ten of them', fam: 'elite', kind: 'hive', from: 4, floor: 'stone', mood: 'gas' },

  // ---- traps ----
  { id: 'gauntlet', name: 'The Gauntlet', sub: 'No foe but the floor', fam: 'trap', kind: 'gauntlet', from: 2, calm: true },
  { id: 'judgement', name: 'Rain of Judgement', sub: 'The sky is falling. Outlast it', fam: 'trap', kind: 'gauntlet', from: 4, calm: true, patterns: ['rain', 'rings', 'rain'], floor: 'sand' },
  { id: 'offering', name: 'The Offering', sub: 'Gather the relics from among the traps', fam: 'trap', kind: 'offering', from: 2, calm: true },

  // ---- over the void ----
  { id: 'longdrop', name: 'The Long Drop', sub: 'Claim the relics. Do not look down', fam: 'leap', kind: 'leap', from: 2, calm: true, crumble: 0.4, drift: 0.2 },
  { id: 'drift', name: 'The Drifting Stones', sub: 'Nothing here stays put', fam: 'leap', kind: 'leap', from: 3, calm: true, crumble: 0, drift: 1 },
  { id: 'crumbling', name: 'The Crumbling Way', sub: 'Never stand still', fam: 'leap', kind: 'leap', from: 4, calm: true, crumble: 1, drift: 0 },

  // ---- gas ----
  { id: 'miasma', name: 'The Miasma', sub: 'Climb when it rises', fam: 'gas', kind: 'miasma', from: 2 },
  { id: 'breath', name: 'Hold Your Breath', sub: 'Only spores, and fewer ledges each time', fam: 'gas', kind: 'breath', from: 3, calm: true },

  // ---- lava ----
  { id: 'crucible', name: 'The Crucible', sub: 'The floor is fire', fam: 'lava', kind: 'crucible', from: 2 },
  { id: 'islands', name: 'Islands of Fire', sub: 'They hold the stones. Take them', fam: 'lava', kind: 'islands', from: 4 },

  // ---- shifting ground ----
  { id: 'shifting', name: 'The Shifting Floor', sub: 'The ground itself betrays', fam: 'rise', kind: 'shifting', from: 2 },
  { id: 'hold', name: 'Hold the Ground', sub: 'Stand on the marked stones until they are yours', fam: 'rise', kind: 'hold', from: 3 },
];
export const FINALS = [
  { id: 'worm', name: 'The Devourer', sub: 'It swims beneath the sand', fam: 'final', kind: 'worm', boss: true, floor: 'sand', mood: 'gore', dark: 0.8 },
  { id: 'champion', name: "The Imperator's Hand", sub: 'Twice your height, with a maul to match', fam: 'final', kind: 'champion', boss: true, floor: 'stone', mood: 'throne', dark: 0.86 },
];
// open fights are on sand unless told otherwise; anything built from the floor itself is on stone
const SANDY = new Set(['gang', 'fight', 'elite']);
// and every kind of ground has a light of its own
const MOOD = { gas: 'gas', lava: 'lava', leap: 'void' };
// The colour of the gas is a matter of chance, and the air of the round goes with it.
const HUES = Object.keys(FUMES), AIR = { green: 'gas', violet: 'gasViolet', red: 'gasRed' };

export const ROUND_IDS = [...ROUNDS, ...FINALS].map((r) => r.id);
const byId = new Map([...ROUNDS, ...FINALS].map((r) => [r.id, r]));

// a round as it will be played: its entry in the list, its place in the run, and a seed of its own
export function roundDef(id, i, seed) {
  const r = byId.get(id);
  if (!r) throw new Error('unknown round ' + id);
  const floor = r.floor || (SANDY.has(r.fam) ? 'sand' : 'stone');
  const fume = r.fam === 'gas' ? HUES[(seed >>> 4) % HUES.length] : null;
  return { boss: false, ...r, i, seed, floor, fume, mood: (fume && AIR[fume]) || r.mood || (r.dark ? 'night' : MOOD[r.fam] || (floor === 'sand' ? 'sand' : 'moon')) };
}

// Ten rounds from a seed. Every run holds four or all five of the set pieces (traps, void, gas, lava,
// shifting ground), at least one gang, at most one elite round, and mixed fights for the rest.
// Run+: ten more for whoever stays in the pit when it is won (lap 1, 2, ...). They count on from the last; `before` is what was
// fought in the lap just over. Nothing gentle, always an elite, no round twice running, and the other of the two finals.
export function planRun(seed, lap = 0, before = []) {
  const rng = makeRng(seed), mid = RUN_LENGTH - 2, plus = lap > 0, base = lap * RUN_LENGTH, had = new Set(before.map((d) => d.id));
  let plan = [];
  for (let tries = 0; tries < 500; tries++) {
    const fams = rng.shuffle(['trap', 'leap', 'gas', 'lava', 'rise']).slice(0, rng.chance(0.55) ? 5 : 4);
    fams.push('gang');
    if (plus || rng.chance(0.65)) fams.push('elite');
    while (fams.length < mid) fams.push(rng.pick(['gang', 'fight', 'fight']));
    rng.shuffle(fams);
    plan = [rng.pick(ROUNDS.filter((r) => (plus ? !r.open && !had.has(r.id) && (r.fam === 'gang' || r.fam === 'fight') : r.open)))];
    for (const fam of fams) {
      const i = base + plan.length + 1, all = ROUNDS.filter((r) => r.fam === fam && !plan.includes(r) && i >= (r.from || 2)), fresh = plus ? all.filter((r) => !had.has(r.id)) : all, fit = fresh.length ? fresh : all;
      if (!fit.length) break;
      plan.push(rng.pick(fit));
    }
    if (plan.length === mid + 1 && paced(plan)) break;
  }
  plan.push(rng.pick(plus ? FINALS.filter((r) => r.id !== before[before.length - 1].id) : FINALS));
  return plan.map((r, k) => roundDef(r.id, base + k + 1, Math.floor(rng() * 1e9)));
}
// no two rounds without a foe back to back, never three gangs running, and something to fight before the end
function paced(plan) {
  for (let k = 1; k < plan.length; k++) {
    if (plan[k].calm && plan[k - 1].calm) return false;
    if (k > 1 && plan[k].fam === 'gang' && plan[k - 1].fam === 'gang' && plan[k - 2].fam === 'gang') return false;
  }
  return true;
}
