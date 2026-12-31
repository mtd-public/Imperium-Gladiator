// Weapon and grenade definitions. Melee weapons wear down with every blow
// that lands; guns carry one clip and are thrown when it runs dry.
// `parry`: how many seconds after a blow is struck the blade can still turn a bolt back (see Player.parries). `turn`: the same for the
// blow of a foe (see Player.turns). An axe turns nothing: it is not stopped by a light blow either.
//
// A weapon is not one blow but five or six (see Player.startAttack):
//   chain   struck one after another while the rhythm holds. The last is the finisher: it hits hardest, costs most,
//           and is paid for with a `rest` before the next chain can begin.
//   air     from a jump: it comes down on them from above, and no shield is held that high.
//   slide   from a roll: the roll becomes a slide along the ground, and the blow goes in under the guard.
// Each is laid over the weapon itself, so it only names what is different. mul: times the weapon's damage.
// `guard`: what it is worth to stand behind (see guard.js). holds: how much of a blow it keeps out. cost: how dear a caught blow is, in
//         stamina. turn: how many seconds after the guard goes up a blow is still parried by it.
// `toss`: a weapon to strike with that can also be thrown (hold the button: see Player.toThrow). It stays in whoever it hits
//         until they fall, or until it is pulled out, and is never used up by a throw: it only wears by `wear`.
// `stam`: stamina a blow costs. A gun costs none: it has `time` between shots, and a clip.
// Epic weapons (EPICS, at the end) are these same weapons with one special modifier; what each does is in game/epic.js.

import { ACCENT } from '../config.js';

export const WEAPONS = {
  fists: {
    name: 'Fists', kind: 'melee', fist: true, anim: 'punch', dmg: 10, range: 1.45, arc: 1.8, time: 0.25, hitAt: 0.34, kb: 3.5, lunge: 2.8, turn: 0.14, guard: { holds: 0.65, cost: 1.15, turn: 0.17, bare: true }, stam: 5, sound: 'punch', hit: 'hit',
    chain: [{ v: 1 }, { v: -1 }, { v: 1 }, { anim: 'xUpper', mul: 2.4, time: 0.46, hitAt: 0.41, kb: 11, lunge: 4.6, stun: 0.6, stam: 10, rest: 0.2, fin: true }],
    air: { anim: 'dFists', mul: 2.4, r: 2.3, stun: 0.8, kb: 9, stam: 10 },
    slide: { anim: 'slideKick', mul: 1.8, r: 1.35, stun: 0.9, kb: 11, stam: 6 },
  },
  // Worn, not held: a pair of them, one on either hand. They strike with the moves of the fists, only harder. There is no plain pair
  gauntlets: {
    name: 'Worn on both hands', kind: 'melee', fist: true, pair: true, anim: 'punch', dmg: 15, range: 1.6, arc: 1.8, time: 0.25, hitAt: 0.34, kb: 4.5, lunge: 2.9, dur: 54, turn: 0.18, guard: { holds: 0.9, cost: 0.95, turn: 0.21 }, stam: 6, sound: 'punch', hit: 'heavyHit', model: 'gauntlets',
    chain: [{ v: 1 }, { v: -1 }, { v: 1 }, { anim: 'xUpper', mul: 2.4, time: 0.46, hitAt: 0.41, kb: 12, lunge: 4.6, stun: 0.6, stam: 11, rest: 0.2, fin: true }],
    air: { anim: 'dFists', mul: 2.3, r: 2.5, stun: 0.8, kb: 10, stam: 11 },
    slide: { anim: 'slideKick', mul: 1.6, r: 1.4, stun: 0.9, kb: 11, stam: 7 },
  },
  sword: {
    name: 'Gladius', kind: 'melee', anim: 'slash', dmg: 21, range: 2.3, arc: 2.3, time: 0.34, hitAt: 0.35, kb: 5.5, lunge: 3.4, dur: 40, parry: 0.22, turn: 0.21, guard: { holds: 1, cost: 0.85, turn: 0.22 }, stam: 9, sound: 'gladius', hit: 'hit', model: 'sword',
    chain: [{ v: 1 }, { v: -1 }, { anim: 'xChop', mul: 2, time: 0.54, hitAt: 0.4, range: 2.7, arc: 1.5, kb: 10, lunge: 5, stun: 0.4, stam: 15, rest: 0.2, fin: true, upright: true }],
    air: { anim: 'dCut', mul: 1.9, range: 3, arc: 2.6, stun: 0.45, kb: 9, stam: 14 },
    slide: { anim: 'slideCut', mul: 1.25, r: 2.05, stun: 0.45, kb: 4, stam: 8 },
  },
  dagger: {
    name: 'Dagger', kind: 'melee', anim: 'stab', dmg: 13, range: 1.75, arc: 1.3, time: 0.19, hitAt: 0.35, kb: 2, lunge: 3.8, dur: 56, backstab: 2.2, parry: 0.19, turn: 0.18, guard: { holds: 0.8, cost: 1.1, turn: 0.24 }, stam: 5, sound: 'swing', hit: 'hit', model: 'dagger',
    chain: [{ v: 1 }, { anim: 'slash', arc: 1.9, v: -1 }, { v: 1 }, { anim: 'xThrust', mul: 2.6, time: 0.4, hitAt: 0.38, range: 2.4, arc: 0.9, kb: 5, lunge: 8.5, stun: 0.25, stam: 11, rest: 0.16, fin: true }],
    air: { anim: 'dStab', mul: 3.4, r: 1.5, one: true, stun: 0.5, kb: 3, stam: 10 },
    slide: { anim: 'slideCut', mul: 1.9, r: 1.45, stun: 0.2, kb: 1, stam: 6 },
    toss: {
      kind: 'thrown', anim: 'throw', dmg: 30, time: 0.36, hitAt: 0.55, speed: 38, pierce: 0, kb: 3, stun: 0.25, stam: 8, rest: 0.05, sound: 'throw', wear: 2, spin: 24,
      air: { anim: 'airThrow', time: 0.3, mul: 1.4, speed: 40, stun: 0.8 },
      slide: { anim: 'slideThrow', time: 0.26, hitAt: 0.4, mul: 1.2, speed: 42, stun: 0.4 },
    },
  },
  axe: {
    name: 'War Axe', kind: 'melee', anim: 'slash', dmg: 38, range: 2.6, arc: 2.9, time: 0.58, hitAt: 0.35, kb: 11, lunge: 2.2, dur: 28, heavy: true, guard: { holds: 1, cost: 0.7, turn: 0.13 }, stam: 17, sound: 'heavySwing', hit: 'heavyHit', model: 'axe',
    chain: [{ v: 1 }, { v: -1 }, { anim: 'chop', mul: 1.7, time: 0.76, hitAt: 0.47, r: 2.1, ahead: 1.7, kb: 15, lunge: 3, stun: 0.8, stam: 26, rest: 0.34, fin: true, upright: true }],
    air: { anim: 'dChop', mul: 1.6, r: 3.2, stun: 0.9, kb: 14, stam: 24 },
    slide: { anim: 'slideReap', mul: 1.05, r: 2.8, stun: 0.6, kb: 12, stam: 15, spin: true },
  },
  spear: {
    name: 'Spear', kind: 'melee', anim: 'slash', dmg: 17, range: 3.05, arc: 2.1, time: 0.42, hitAt: 0.35, kb: 6, lunge: 2.4, dur: 40, pole: true, turn: 0.18, guard: { holds: 1, cost: 0.95, turn: 0.2 }, stam: 10, sound: 'swing', hit: 'hit', model: 'spear',
    chain: [{ v: 1 }, { v: -1 }, { anim: 'xThrust', mul: 2.3, time: 0.5, hitAt: 0.38, range: 3.9, arc: 0.7, kb: 12, lunge: 7, stun: 0.45, stam: 15, rest: 0.2, fin: true }],
    air: { anim: 'dStab', mul: 2.6, r: 1.9, stun: 0.7, kb: 7, stam: 15 },
    slide: { anim: 'slideCut', mul: 1.5, r: 2.5, stun: 0.55, kb: 5, stam: 9 },
    toss: {
      kind: 'thrown', anim: 'throw', dmg: 50, time: 0.46, hitAt: 0.55, speed: 32, pierce: 0, kb: 8, stun: 0.3, stam: 13, rest: 0.1, sound: 'throw', wear: 2,
      air: { anim: 'airThrow', time: 0.36, mul: 1.45, speed: 36, stun: 1.2 },
      slide: { anim: 'slideThrow', time: 0.3, hitAt: 0.4, mul: 1.15, speed: 38, pierce: 5, stun: 0.6 },           // low, through every leg in its way
    },
  },
  laser: {
    name: 'Laser Pistol', kind: 'gun', anim: 'shoot', dmg: 13, time: 0.17, ammo: 18, speed: 48, proj: 'laser', guard: { holds: 0.55, cost: 1.25, turn: 0.12 }, sound: 'laser', model: 'laser',
    air: { anim: 'airShot', mul: 1.3 },
    slide: { anim: 'slideShot', mul: 1.15, time: 0.12 },
  },
  boltgun: {
    name: 'Bolt Gun', kind: 'gun', anim: 'shoot', dmg: 36, time: 0.48, ammo: 7, speed: 40, proj: 'bolt', kb: 9, pierce: 1, guard: { holds: 0.8, cost: 1, turn: 0.12 }, sound: 'bolt', model: 'boltgun',
    air: { anim: 'airShot', mul: 1.25, splash: 1.9, kick: 5.2 },            // the kick of it throws them back up
    slide: { anim: 'slideShot', mul: 1.1, kb: 16, stun: 0.9, time: 0.34 },
  },
};

// Epic weapons: what each modifier is called in the hand, what it does, and the light it gives off. `acc` is a family
// of ACCENT in config.js: a thing that burns with a light of its own keeps its colour, whatever the rest is dyed.
// `word`: the modifier in a word, for the weapon card.
const E = (id, type, name, mod, word, desc, acc) => ({ id, type, name, mod, word, desc, acc: ACCENT[acc], pal: acc });
export const EPICS = [
  E('emberglass', 'sword', 'Emberglass', 'ember', 'Burns', 'Blows set foes alight', 'fire'),
  E('twiceborn', 'sword', 'Twice-Born', 'echo', 'Echoes', 'Every blow is struck again by its own shadow', 'brood'),
  E('thirst', 'dagger', 'Thirst', 'leech', 'Drinks', 'Every blow mends you a little', 'vita'),
  E('canker', 'dagger', 'Milk Tooth', 'fester', 'Festers', 'Each cut goes deeper into the last, and what it leaves spreads from the dead', 'bane'),
  E('nettle', 'dagger', 'Nettle', 'storm', 'Arcs', 'Lightning leaps from whoever it cuts to those nearby', 'las'),
  E('sight', 'dagger', 'Second Sight', 'twice', 'Doubles', 'Every third blow lands twice', 'brood'),
  E('faultline', 'axe', 'Faultline', 'quake', 'Splits earth', 'Its last blow, and any from above, splits the ground open ahead', 'gold'),
  E('furnace', 'axe', 'Furnace', 'furnace', 'Scorches', 'Leaves the ground burning where it comes down', 'fire'),
  E('ramshead', 'axe', "Ram's Head", 'hurl', 'Hurls', 'Whoever it hits is hurled, and hurt again by whatever they strike', 'vita'),
  E('ladle', 'axe', 'The Ladle', 'strife', 'Sows strife', 'Whoever its last blow finds is covered in dust, and their own turn on them', 'gold'),
  E('homeward', 'spear', 'Homeward', 'return', 'Returns', 'Thrown, it flies back to your hand through whoever is in the way', 'gold'),
  E('thunderhead', 'spear', 'Thunderhead', 'thunder', 'Thunders', 'A throw or a thrust calls lightning down where it strikes', 'las'),
  E('goad', 'spear', 'The Goad', 'goad', 'Breaks in', 'Beasts and rivals kneel to it sooner, and a beast has more left to give you', 'brood'),
  E('swarm', 'laser', 'The Swarm', 'seek', 'Hunts', 'Its bolts turn in the air and hunt', 'gold'),
  E('prism', 'laser', 'Prism', 'split', 'Splits', 'Its bolts break in two on whoever they hit, and fly on', 'boon'),
  E('verdict', 'boltgun', 'Verdict', 'burst', 'Explodes', 'Its bolts explode', 'fire'),
  E('stillness', 'boltgun', 'Stillness', 'stasis', 'Stills', 'Whoever it hits moves as if under water', 'las'),
  E('exhale', 'boltgun', 'Last Breath', 'breath', 'Fumes', 'Where its bolts strike hangs a poison that harms only your foes', 'bane'),
  E('venom', 'gauntlets', 'Poison Gauntlets', 'venom', 'Poisons', 'Every blow poisons, the last lets out a cloud, and no poison gas harms you', 'bane'),
];
export const epicOf = (id) => EPICS.find((e) => e.id === id) || null;
// one for this weapon (any weapon that lies about in the pit if none is named), sooner one that has not been seen yet
export function rollEpic(type, seen = [], random = Math.random) {
  const all = EPICS.filter((e) => (type ? e.type === type : WEAPON_POOL.includes(e.type))), fresh = all.filter((e) => !seen.includes(e.id)), from = fresh.length ? fresh : all;
  return from[Math.floor(random() * from.length)] || null;
}
const EPIC_LASTS = 1.5;                       // an epic weapon is better made: it wears, and empties, more slowly

export const GRENADES = {
  // lamp: the colour the shell flashes on every fuse beep (it matches the light on its model)
  frag: { name: 'Timed Grenades', one: 'Timed Grenade', fuse: 1.5, radius: 4.2, dmg: 75, model: 'frag', lamp: ACCENT.fire.core },
  flame: { name: 'Flame Grenades', one: 'Flame Grenade', radius: 3.3, burn: 6, dmg: 9, model: 'flame', lamp: ACCENT.fire.mid },
  sticky: { name: 'Sticky Grenades', one: 'Sticky Grenade', fuse: 1.9, radius: 3.6, dmg: 100, model: 'sticky', lamp: ACCENT.fire.deep },
};

// wear: 1 for a new one. epic: an entry of EPICS, or its id.
export function makeWeapon(type, wear = 1, epic = null) {
  const e = typeof epic === 'string' ? epicOf(epic) : epic, d = WEAPONS[e ? e.type : type], k = e ? EPIC_LASTS : 1;
  const w = { type: e ? e.type : type, def: d, epic: e, name: e ? e.name : d.name };
  if (d.dur) { w.maxDur = Math.round(d.dur * k); w.dur = Math.max(1, Math.round(w.maxDur * wear)); }
  if (d.ammo) { w.maxAmmo = Math.round(d.ammo * k); w.ammo = Math.max(1, Math.round(w.maxAmmo * wear)); }
  return w;
}
// what is drawn in the hand (models.js)
export const modelOf = (w) => (w.epic ? w.def.model + ':' + w.epic.id : w.def.model);

export const bagLabel = (bag) => `Bag of ${bag.count} ${bag.count === 1 ? GRENADES[bag.type].one : GRENADES[bag.type].name}`;

export const WEAPON_POOL = ['sword', 'sword', 'dagger', 'axe', 'spear', 'laser', 'boltgun'];
