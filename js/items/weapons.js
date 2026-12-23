// Weapon and grenade definitions. Melee weapons wear down with every blow
// that lands; guns carry one clip and are thrown when it runs dry.
// `parry`: how many seconds after a blow is struck the blade can still turn a bolt back (see Player.parries).

import { ACCENT } from '../config.js';

export const WEAPONS = {
  fists: { name: 'Fists', kind: 'melee', anim: 'punch', dmg: 9, range: 1.45, arc: 1.8, time: 0.25, hitAt: 0.4, kb: 3.5, lunge: 2.6, sound: 'punch', hit: 'hit' },
  sword: { name: 'Gladius', kind: 'melee', anim: 'slash', dmg: 21, range: 2.3, arc: 2.3, time: 0.34, hitAt: 0.42, kb: 5.5, lunge: 3.0, dur: 36, parry: 0.22, sound: 'swing', hit: 'hit', model: 'sword' },
  dagger: { name: 'Dagger', kind: 'melee', anim: 'stab', dmg: 13, range: 1.75, arc: 1.3, time: 0.18, hitAt: 0.4, kb: 2, lunge: 3.6, dur: 50, backstab: 2.2, parry: 0.19, sound: 'swing', hit: 'hit', model: 'dagger' },
  axe: { name: 'War Axe', kind: 'melee', anim: 'chop', dmg: 42, range: 2.55, arc: 2.7, time: 0.62, hitAt: 0.52, kb: 12, lunge: 2.0, dur: 26, heavy: true, sound: 'heavySwing', hit: 'heavyHit', model: 'axe' },
  spear: { name: 'Spear', kind: 'thrown', anim: 'throw', dmg: 46, time: 0.46, hitAt: 0.55, dur: 5, speed: 32, pierce: 2, sound: 'throw', model: 'spear' },
  laser: { name: 'Laser Pistol', kind: 'gun', anim: 'shoot', dmg: 13, time: 0.15, ammo: 16, speed: 48, proj: 'laser', sound: 'laser', model: 'laser' },
  boltgun: { name: 'Bolt Gun', kind: 'gun', anim: 'shoot', dmg: 36, time: 0.44, ammo: 7, speed: 40, proj: 'bolt', kb: 9, pierce: 1, sound: 'bolt', model: 'boltgun' },
};

export const GRENADES = {
  // lamp: the colour the shell flashes on every fuse beep (it matches the light on its model)
  frag: { name: 'Timed Grenades', one: 'Timed Grenade', fuse: 1.5, radius: 4.2, dmg: 75, model: 'frag', lamp: ACCENT.fire.core },
  flame: { name: 'Flame Grenades', one: 'Flame Grenade', radius: 3.3, burn: 6, dmg: 9, model: 'flame', lamp: ACCENT.fire.mid },
  sticky: { name: 'Sticky Grenades', one: 'Sticky Grenade', fuse: 1.9, radius: 3.6, dmg: 100, model: 'sticky', lamp: ACCENT.fire.deep },
};

export function makeWeapon(type, wear = 1) {
  const d = WEAPONS[type];
  const w = { type, def: d };
  if (d.dur) { w.maxDur = d.dur; w.dur = Math.max(1, Math.round(d.dur * wear)); }
  if (d.ammo) { w.maxAmmo = d.ammo; w.ammo = Math.max(1, Math.round(d.ammo * wear)); }
  return w;
}

export const bagLabel = (bag) => `Bag of ${bag.count} ${bag.count === 1 ? GRENADES[bag.type].one : GRENADES[bag.type].name}`;

export const WEAPON_POOL = ['sword', 'sword', 'dagger', 'axe', 'spear', 'laser', 'boltgun'];
