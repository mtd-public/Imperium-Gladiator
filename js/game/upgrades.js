// Between rounds the gladiator spends credits in the armory.
//
//   TRACKS    permanent upgrades for the run: base health, stamina, weapon,
//             armour and durability. Each level costs more than the last.
//   supplies  one-off wares: reinforce the weapon in hand, mend wounds,
//             grenades, a fresh weapon.
//   BOONS     one free perk from three after every round (the roguelike twist).
//
// Credits come from defeated foes and from surviving rounds, both scaled by
// how well the gladiator fought (see Game.enemyDefeated / Game.payout).

import { G } from '../state.js';
import { BOOTS } from '../config.js';
import { GRENADES, WEAPONS, makeWeapon, rollEpic, modelOf, bagLabel } from '../items/weapons.js';
import { KIT } from './kit.js';

export const TRACKS = [
  { id: 'health', name: 'Vitality', unit: '+20 maximum vitae', max: 8, base: 40, step: 25,
    now: (n) => `+${20 * n}`, apply(p) { p.mods.hp += 20; p.recalc(); } },
  { id: 'stamina', name: 'Stamina', unit: '+25 stamina, recovers 8% faster', max: 6, base: 40, step: 25,
    now: (n) => `+${25 * n}`, apply(p) { p.mods.stamina += 25; p.mods.staminaRegen *= 1.08; p.stamina = p.maxStamina; } },
  { id: 'weapon', name: 'Weapon', unit: '+10% damage with every weapon and fist', max: 8, base: 50, step: 35,
    now: (n) => `+${10 * n}%`, apply(p) { p.mods.power += 0.1; } },
  { id: 'armor', name: 'Armour', unit: 'Take 8% less damage', max: 6, base: 50, step: 35, next: (lv) => (KIT[lv + 1] ? KIT[lv + 1].name + ': take 8% less damage' : ''),
    now: (n) => `${Math.round((1 - 0.92 ** n) * 100)}% less`, apply(p) { p.mods.armor *= 0.92; p.wearKit(G.run.levels.armor); } },
  { id: 'durability', name: 'Durability', unit: 'Weapons last 20% longer, clips hold 20% more', max: 6, base: 30, step: 20,
    now: (n) => `+${20 * n}%`, apply(p) { p.mods.dura += 0.2; if (p.weapon) p.tune(p.weapon); } },
];
export const trackCost = (t, level) => t.base + t.step * level;

export const BOONS = [
  { id: 'feet', name: 'Quick Feet', desc: 'Move 12% faster.', apply(p) { p.mods.speed *= 1.12; } },
  { id: 'acrobat', name: 'Acrobat', desc: 'Dodge rolls cost 30% less stamina.', apply(p) { p.mods.rollCost *= 0.7; } },
  { id: 'butcher', name: "Butcher's Arm", desc: 'Blades, axes and fists hit 25% harder.', apply(p) { p.mods.melee *= 1.25; } },
  { id: 'marksman', name: "Marksman's Eye", desc: 'Shots and thrown weapons hit 30% harder.', apply(p) { p.mods.ranged *= 1.3; } },
  { id: 'thirst', name: 'Bloodthirst', desc: 'Every kill mends 4 vitae.', apply(p) { p.mods.lifesteal += 4; } },
  { id: 'tinker', name: 'Tinker', desc: 'One blow in three costs your weapon nothing.', apply(p) { p.mods.durSave = 1 - (1 - p.mods.durSave) * 0.66; } },
  { id: 'demo', name: 'Demolitionist', desc: 'Every bag holds 2 more grenades. Blasts reach 25% wider.', apply(p) { p.mods.grenadeBonus += 2; p.mods.blast *= 1.25; } },
  { id: 'favourite', name: 'Crowd Favourite', desc: 'Earn 25% more credits. The stands throw gifts more often.', apply(p) { p.mods.credits *= 1.25; } },
  { id: 'hands', name: 'Heavy Hands', desc: 'Fists, bare or gauntleted, strike twice as hard and send foes reeling.', apply(p) { p.mods.fist *= 2; } },
  { id: 'wind', name: 'Second Wind', desc: 'Once each round, rise from a killing blow.', once: true, apply(p) { p.mods.secondWind = 1; } },
  { id: 'beast', name: 'Beastmaster', desc: 'Wounded beasts stay dazed longer; your mounts are far tougher.', apply(p) { p.mods.beast *= 1.5; } },
  { id: 'wrathful', name: 'Wrathful', desc: 'Wrath builds 35% faster and burns 3 seconds longer.', apply(p) { p.mods.ultGain *= 1.35; p.mods.ultTime += 3; } },
  { id: 'thorns', name: 'Barbed Harness', desc: 'Whoever strikes you up close takes 8 damage.', apply(p) { p.mods.thorns += 8; } },
  { id: 'reach', name: 'Long Reach', desc: 'Melee blows reach 20% further.', apply(p) { p.mods.reach *= 1.2; } },
  { id: 'skyfall', name: 'Skyfall', desc: 'Attacks from a jump hit 40% harder.', apply(p) { p.mods.high *= 1.4; } },
  { id: 'lowroad', name: 'The Low Road', desc: 'Slide attacks hit 35% harder and cost half the stamina.', apply(p) { p.mods.low *= 1.35; p.mods.lowCost *= 0.5; } },
  { id: 'cadence', name: 'Cadence', desc: 'The last blow of every chain hits 35% harder.', apply(p) { p.mods.fin *= 1.35; } },
  { id: 'scavenger', name: 'Scavenger', desc: 'The fallen drop their weapons far more often.', apply(p) { p.mods.loot *= 1.7; } },
];

export function rollBoons(rng, taken, n = 3) {
  const pool = BOONS.filter((b) => !(b.once && taken.includes(b.id)));
  rng.shuffle(pool);
  // prefer boons not taken yet, so choices stay fresh
  pool.sort((a, b) => taken.filter((t) => t === a.id).length - taken.filter((t) => t === b.id).length);
  return pool.slice(0, n);
}

// The armourer's supplies for this visit. Each ware: { id, name, note(), cost, can(), buy(), sold }
export function rollSupplies(rng, run) {
  const p = G.player;
  const gType = rng.pick(Object.keys(GRENADES));
  const wType = rng.pick(['sword', 'axe', 'dagger', 'spear', 'laser', 'boltgun']);
  const bag = { type: gType, count: 3 + p.mods.grenadeBonus };
  // now and then the armourer has something better under the counter; by the fourth visit for certain, if none has been seen
  const E = run.round >= 2 && (rng.chance(0.35) || (run.round >= 4 && !run.epics.length)) ? rollEpic(wType, run.epics, rng) : null;
  return [
    {
      id: 'reinforce', name: 'Reinforce weapon', cost: 25 + run.reinforced * 10,
      note() { const w = p.weapon; return !w ? 'You carry nothing' : w.maxDur ? `${w.name}: ${w.dur}/${w.maxDur} → ${Math.round(w.maxDur * 1.25)}` : `${w.name}: ${w.ammo}/${w.maxAmmo} → ${Math.round(w.maxAmmo * 1.25)}`; },
      can: () => !!p.weapon,
      buy() {
        const w = p.weapon;
        if (w.maxDur) { w.maxDur = Math.round(w.maxDur * 1.25); w.dur = w.maxDur; }
        if (w.maxAmmo) { w.maxAmmo = Math.round(w.maxAmmo * 1.25); w.ammo = w.maxAmmo; }
        run.reinforced++; this.cost = 25 + run.reinforced * 10;
      },
    },
    {
      id: 'mend', name: 'Mend wounds', cost: 30,
      note: () => `+40 vitae (${Math.ceil(p.hp)}/${p.maxHp})`,
      can: () => p.hp < p.maxHp,
      buy() { p.heal(40); },
    },
    ...(p.exo ? [{
      id: 'weld', name: 'Weld the exo-skeleton', cost: 45, model: 'exo',
      note: () => `Plating ${Math.round((p.exo.plate / p.exo.max) * 100)}% → 100%`,
      can: () => p.exo && p.exo.plate < p.exo.max,
      buy() { p.exo.plate = p.exo.max; p.dressExo(); },
    }] : []),
    {
      id: 'boots', name: p.boots ? 'Whet the Spiked Boots' : 'Spiked Boots', cost: p.boots ? 20 : 35, model: 'boots',
      note: () => (p.boots ? `${p.boots.left} stomps left → ${p.boots.max}` : `Landing from a jump hurts whoever is beneath you. ${BOOTS.stomps} stomps`),
      can: () => !p.boots || p.boots.left < p.boots.max,
      buy() { p.wearBoots(true); this.name = 'Whet the Spiked Boots'; this.cost = 20; },
    },
    {
      id: 'bag', name: bagLabel(bag), cost: 35,
      note: () => (p.bag && p.bag.type !== gType ? 'Replaces your ' + GRENADES[p.bag.type].name : gType === 'frag' ? 'Timed fuse, wide blast' : gType === 'flame' ? 'Bursts into burning ground' : 'Clings to what it hits'),
      can: () => true, sold: false,
      buy() {
        if (p.bag && p.bag.type === gType) p.bag.count += bag.count; else p.bag = { ...bag };
        this.sold = true;
      },
    },
    {
      id: 'fresh', name: E ? E.name : 'Fresh ' + WEAPONS[wType].name, model: modelOf({ def: WEAPONS[wType], epic: E }), epic: E, cost: E ? 85 + 7 * run.round : 45,
      note: () => (E ? E.desc : p.weapon ? 'Replaces your ' + p.weapon.name : WEAPONS[wType].kind === 'gun' ? 'Full clip' : 'Unworn'),
      can: () => true, sold: false,
      buy() { p.weapon = makeWeapon(wType, 1, E); p.tune(p.weapon); p.setHeld(); if (E && !run.epics.includes(E.id)) run.epics.push(E.id); this.sold = true; },
    },
  ];
}
