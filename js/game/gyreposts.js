// Who stands where in the Gyre, and what lies about. Nothing of it is left to chance: whoever comes back finds each of them
// where they stood the last time, until they have learned it by heart. Coordinates as in world/gyremap.js.

import { AREAS, DRIPS } from '../world/gyremap.js';

const D = Math.PI / 180;
// post(type, x, z, facing in degrees, more). facing: 0 looks along +x (down to the right in the picture), 90 along +z (down to the left).
//   g: whoever wakes one of a group wakes all of it.   turn: only from this turn of the Gyre on (0 is the first).   see: how far they see.
//   hp, dmg: times as much.   elite: crowned, with an epic weapon.   n: that many, about the spot.   gift: it stands saddled, and minds nobody.
//   key: they carry the key of the Tannery.
export const POSTS = [];
const post = (type, x, z, face, o = {}) => POSTS.push({ id: POSTS.length, type, x, z, face: face * D, see: 11, turn: 0, ...o });

// ---- the Cistern ----
post('swordsman', 30, 16.4, 180, { g: 'p1' });
post('scarab', 10, 16.6, 0, { n: 3, g: 'p2', see: 8 });
post('spearman', 8.5, 31.5, -90, { g: 'p3' });
post('scarab', 21.5, 30, -90, { n: 3, g: 'p4', see: 8 });
post('gunner', 32, 33, -90, { g: 'p5', see: 15 });
post('brawler', 13, 38.5, 0, { g: 'p6' }); post('brawler', 16, 37.6, 0, { g: 'p6' });
post('axeman', 28, 38.8, 180, { g: 'p7' });
post('duelist', 20.5, 57, 0, { g: 'sl' }); post('spearman', 29, 62, -100, { g: 'sl', see: 14 }); post('scarabMother', 24, 60.5, -80, { g: 'sl', hp: 0.75 });
post('breacher', 42.4, 1.6, 180, { g: 'va', see: 13 });
post('duelist', 25, 38.6, 180, { g: 'p7', turn: 1 }); post('gunner', 32, 26, -90, { g: 'p5', turn: 1, see: 14 }); post('swordsman', 40, -4, 90, { g: 'va', turn: 1 }); post('spearman', 30.8, 39.4, 180, { g: 'p7', turn: 2 });
// ---- the Rib Road ----
post('swordsman', 64.5, 55, 180, { g: 'r1' });
post('tiger', 73.5, 56.4, 170, { g: 'r2', see: 12 });
post('spearman', 85, 52.4, 180, { g: 'r3', see: 14 }); post('swordsman', 88, 58.6, 180, { g: 'r3' });
post('gunner', 97, 56, 180, { g: 'r4', see: 16 });
post('brawler', 76.6, 45.4, 90, { g: 'ni' }); post('axeman', 81.4, 45, 100, { g: 'ni' });
post('duelist', 91.6, 56, 180, { g: 'r3', turn: 1 }); post('breacher', 94.2, 59.4, 180, { g: 'r4', turn: 1, see: 14 }); post('tiger', 79.4, 55.3, 180, { g: 'r2', turn: 2 });
// ---- the Foundry ----
post('swordsman', 124, 88.6, -100, { g: 'c1' }); post('firebrand', 129, 83.6, 180, { g: 'c1', see: 14 }); post('breacher', 131, 89, 190, { g: 'c1', see: 13 });
post('spearman', 89.4, 86.5, 0, { g: 'f1' });
post('firebrand', 51.6, 84.4, 30, { g: 'mo', see: 12 }); post('duelist', 57, 89.6, -30, { g: 'mo' });
post('firebrand', 75.6, 112.6, -80, { g: 'sg', see: 13 }); post('gunner', 84.6, 111.4, -100, { g: 'sg', see: 13 }); post('swordsman', 80, 107, -90, { g: 'sg' });
post('axeman', 121.4, 87.6, -60, { g: 'c1', turn: 1 }); post('brawler', 55, 82.6, 60, { g: 'mo', turn: 1 }); post('duelist', 78, 111, -90, { g: 'sg', turn: 1 }); post('shark', 128.0, 81.6, 180, { see: 9, g: 'c1', turn: 2 });
// ---- the Warren ----
post('scarab', 127, 131, 0, { n: 3, g: 't1', see: 8 });
post('spider', 139.2, 131.6, 180, { g: 'kn', see: 10 });
post('scarab', 138, 119, 90, { n: 2, g: 't2', see: 7 });
post('scarabMother', 137.4, 108.2, 60, { g: 'la', hp: 0.8 }); post('scarab', 140, 108.6, 90, { n: 3, g: 'la', see: 8 });
post('scarab', 116.6, 134.6, 0, { n: 3, g: 'hu', see: 5, turn: 1 }); post('rider', 141.6, 128.2, 150, { g: 'kn', turn: 1, see: 12 }); post('spider', 134.6, 108.6, 40, { g: 'la', turn: 2 });
// ---- the Root ----
post('breacher', 92.4, 157, 0, { g: 'n1', see: 11 }); post('gunner', 87.6, 153, 0, { g: 'n1', see: 14 }); post('gunner', 87.6, 161, 0, { g: 'n1', see: 14 });
post('swordsman', 94.6, 154.2, 10, { g: 'n1', see: 8 });
post('axeman', 97, 176.6, 0, { g: 're', elite: true, hp: 1.6, title: 'The Reliquary Warden' }); post('duelist', 104.6, 177.4, -90, { g: 're' }); post('duelist', 107, 175, -120, { g: 're' });
post('swordsman', 94.6, 159.8, -10, { g: 'n1', turn: 1, see: 8 }); post('firebrand', 89.6, 157, 0, { g: 'n1', turn: 1, see: 12 }); post('spearman', 101, 178, -90, { g: 're', turn: 2 });

// ---- the Pens ----        (what stands in a cage is let out by the whistle of a drover of the same group: TRAPS)
post('drover', 37, 76.6, 180, { g: 'b1', see: 13 }); post('ram', 33.2, 69.6, 90, { g: 'b1r', see: 6 });
post('drover', -3.4, 81.6, -40, { g: 'b2', see: 9 }); post('tiger', 1.4, 75.4, 30, { g: 'b2t', gift: true });
post('shark', 20, 95.8, 0, { g: 'b3', see: 13, hp: 0.75 }); post('shark', 30.6, 102.8, 180, { g: 'b3', see: 13, hp: 0.75 }); post('drover', 13.6, 101.4, 0, { g: 'b3', see: 17 });
post('drover', 44.6, 123.9, 180, { g: 'b4', see: 13 }); post('spearman', 52.2, 119.4, 135, { g: 'b4', see: 14 }); post('drover', 52.2, 106.4, 90, { g: 'b5', see: 11 });
post('tiger', 40.4, 69.6, 90, { g: 'b1t', see: 6, turn: 1 }); post('drover', 21, 103.2, 0, { g: 'b3', turn: 1, see: 15 }); post('duelist', 52.2, 103.4, 90, { g: 'b5', turn: 1 }); post('ram', 24, 95.4, 0, { g: 'b3', turn: 2, see: 13 });

// ---- the Blight ----       (nobody stands on a dark cap: it would not bear them for long. On the caps are those who know how to send somebody over the edge)
post('blister', 149.6, 79.6, 180, { n: 3, g: 'e1', see: 8 }); post('censer', 158.2, 90.4, 180, { g: 'e2', see: 9 });
post('blister', 151.4, 61, 100, { n: 2, g: 'm0', see: 9 });
post('brawler', 157, 56, 140, { g: 'm1', see: 8 }); post('swordsman', 159.2, 58.2, 165, { g: 'm1', see: 9 });
post('spearman', 169.2, 52.8, 150, { g: 'm2', see: 13 }); post('brawler', 166.4, 55, 165, { g: 'm2', see: 8 });
post('brawler', 179.8, 46.6, 152, { g: 'm3', see: 8, elite: true, hp: 1.7, title: 'The Tanner', key: true }); post('censer', 181.8, 43.8, 160, { g: 'm3', see: 12 });
post('swordsman', 183.6, 55.8, -95, { g: 'm4', see: 8 }); post('censer', 182, 58.6, -80, { g: 'm4', see: 11 });
post('spearman', 171.4, 66.8, -40, { g: 'm5', see: 14 });
post('swordsman', 154.8, 40.4, 130, { g: 'w1', see: 8 }); post('blister', 153, 42.2, 130, { n: 2, g: 'w1', see: 8 }); post('censer', 164.5, 39.2, 120, { g: 'w2', see: 12 }); post('axeman', 145.8, 49, 50, { g: 'w3', see: 7 });
post('censer', 172.2, 79.2, -100, { g: 'st', see: 11 }); post('blister', 168, 83.4, -90, { n: 3, g: 'st', see: 9 }); post('breacher', 169.4, 89.4, -90, { g: 'st', see: 11 });
post('duelist', 180.6, 62.6, -70, { g: 'm5', turn: 1, see: 9 }); post('breacher', 168, 67.4, -30, { g: 'm5', turn: 1, see: 13 }); post('gunner', 186.2, 38, 140, { g: 'm3', turn: 1, see: 14 }); post('blister', 166.5, 17, 90, { n: 3, g: 'dr', turn: 1, see: 6 }); post('firebrand', 173.2, 88.4, -120, { g: 'st', turn: 1, see: 12 });
post('scarabMother', 158.4, 78.4, 180, { g: 'e1', turn: 2, hp: 0.8 }); post('censer', 159, 55.4, 150, { g: 'm1', turn: 2, see: 12 });

// ---- the Dust Works ----    (the addicts are at no post: they walk about it, and see nobody who does not come near)
post('assistant', 34.8, 193.4, 180, { g: 'dw', see: 11 }); post('addict', 30, 203.5, 90, { g: 'a1', see: 4 }); post('assistant', 16, 203.5, 90, { g: 'd1', see: 10 }); post('straggler', 44, 189.5, 0, { g: 'w1', see: 9 }); post('addict', 58, 189.5, 0, { g: 'a2', see: 4 });
post('duster', 56.5, 223, -90, { g: 'gs', see: 13 }); post('assistant', 44.6, 212, 40, { g: 'gs', see: 12 }); post('assistant', 57.4, 214.8, 150, { g: 'gb', see: 11 }); post('assistant', 47.4, 223.9, -60, { g: 'gs', see: 12 }); post('straggler', 37, 210.5, 0, { g: 'w2', see: 9 });
post('duster', 78.4, 197.2, 160, { g: 'wp', see: 12 }); post('straggler', 72.4, 197.4, 40, { g: 'wp', see: 10 }); post('straggler', 73, 203.4, -40, { g: 'wp', see: 10 }); post('straggler', 78.6, 203, -120, { g: 'wp', see: 10 }); post('straggler', 72, 189.5, 0, { g: 'w3', see: 8 });
post('addict', 16.1, 218.2, 30, { g: 'x1', see: 4 }); post('addict', 19.5, 218.4, 90, { g: 'x2', see: 4 }); post('addict', 22.3, 220.4, 180, { g: 'x3', see: 4 }); post('addict', 17.3, 222.1, -60, { g: 'x4', see: 4 }); post('addict', 20.6, 224.4, -90, { g: 'x5', see: 4 }); post('addict', 15.6, 224.9, 0, { g: 'x6', see: 4 });
post('duster', 25.4, 238.9, 60, { g: 'mt', see: 12 }); post('duster', 33, 244.4, -120, { g: 'mt', see: 12 }); post('assistant', 23.6, 244.6, -40, { g: 'mt', see: 12 }); post('assistant', 35.6, 239.2, 150, { g: 'mt', see: 12 }); post('straggler', 16, 238.5, 0, { g: 'w4', see: 8 });
post('assistant', 66.6, 240.6, 120, { g: 'pk', see: 12 }); post('assistant', 71, 239.8, 150, { g: 'pk', see: 12 }); post('assistant', 67.4, 243.9, -90, { g: 'pk', see: 12 }); post('duster', 70.4, 246, -120, { g: 'pk', see: 12, elite: true, hp: 1.5, title: 'The Taster' });
post('addict', 86, 224.5, 90, { g: 'a3', see: 4 }); post('addict', 72, 217.5, 0, { g: 'a4', see: 4 }); post('addict', 86, 210.5, 90, { g: 'a5', see: 4 }); post('addict', 86, 189.5, 180, { g: 'a6', see: 4 }); post('assistant', 51, 196.5, 90, { g: 'd2', see: 10 }); post('addict', 79, 231.5, 0, { g: 'a7', see: 4 }); post('addict', 51, 252.5, 0, { g: 'a8', see: 4 }); post('addict', 30, 231.5, 0, { g: 'a9', see: 4 });
post('straggler', 9, 189.5, 90, { g: 'w5', see: 8 }); post('straggler', 86, 238.5, 90, { g: 'w6', see: 8 }); post('straggler', 9, 210.5, 90, { g: 'w7', see: 8 }); post('straggler', 9, 231.5, 90, { g: 'w8', see: 8 }); post('assistant', 30, 252.5, 0, { g: 'd3', see: 10 });
post('duster', 58, 217.5, 180, { g: 'gs', turn: 1, see: 13 }); post('gunner', 24, 196.4, 0, { g: 'dw', turn: 1, see: 14 }); post('addict', 51, 203.5, 0, { g: 'a10', turn: 1, see: 4 }); post('straggler', 65, 224.5, 0, { g: 'w9', turn: 1, see: 8 }); post('censer', 71.8, 241.6, -90, { g: 'pk', turn: 2, see: 12 }); post('duster', 86, 217.5, -90, { g: 'd4', turn: 2, see: 12 });
// ---- the Spire ---- (the control room is at work: six of them at the levers, and one who has tasted what goes up in the lift)
post('assistant', 141.6, 219.6, -135, { g: 'cr1', see: 8 }); post('assistant', 146.2, 219.0, -100, { g: 'cr1', see: 8 }); post('assistant', 140.8, 223.4, 170, { g: 'cr2', see: 8 }); post('assistant', 151.0, 219.4, -45, { g: 'cr2', see: 8 }); post('assistant', 152.6, 226.6, 40, { g: 'cr3', see: 8 }); post('assistant', 146.6, 229.0, 90, { g: 'cr3', see: 8 });
post('addict', 154.2, 221.4, 0, { g: 'ca', see: 5 }); post('duster', 142.4, 227.6, -45, { g: 'cr2', turn: 1, see: 9 });

// ---- the seven who hold the way ----
// room: where the fight is held: centre, and how far in one has to be for it to begin. gives: what falls with them
export const GUARDIANS = {
  night: { type: 'tiger', x: 122, z: 54, face: 180, size: 1.6, hp: 5.4, dmg: 1.35, speed: 1.08, name: 'Old Night', sub: 'First of its kind', room: [120, 56, 12.6], laurels: 8, pay: 60 },
  founder: { type: 'axeman', x: 80, z: 134.4, face: -90, size: 1.42, hp: 9, dmg: 1.3, speed: 1.24, name: 'The Founder', sub: 'Who cast the bells of the Imperium', room: [80, 131, 9.4, 13], laurels: 10, pay: 80, arms: ['furnace', 'faultline'] },
  matriarch: { type: 'spider', x: 138, z: 160.5, face: -90, size: 1.42, hp: 9.5, dmg: 1.5, speed: 1.16, name: 'The Matriarch', sub: 'All of these are hers', room: [138, 157, 11.8], laurels: 12, pay: 100, brood: [0.8, 0.6, 0.4, 0.2] },
  master: { type: 'master', x: 14, z: 130.4, face: -90, size: 1, hp: 1, dmg: 1, speed: 1, name: 'The Beast Master', sub: 'Who has broken every beast but one', room: [14, 126, 11.8], laurels: 9, pay: 70, arms: ['ramshead', 'goad'], bare: true, call: 'warhorn' },
  young: { type: 'young', x: 168, z: 115, face: -90, size: 1, hp: 1, dmg: 1, speed: 1, name: 'The Devourer\'s Young', sub: 'One blood, many mouths', room: [168, 115, 9.4], laurels: 11, pay: 90, arms: ['exhale', 'canker'], bare: true, wide: true, call: 'brood' },
  high: { type: 'highest', x: 79, z: 281, face: -90, size: 1, hp: 1, dmg: 1, speed: 1, name: 'The Most High', sub: 'First of the Dust Masters', room: [79, 276, 12.4], laurels: 14, pay: 120, arms: ['ladle', 'sight'], relic: 'still', bare: true, wide: true },
  // no pyre of their own: they stand before the last lift, and teach what the last fight asks for
  lens: { type: 'oculist', x: 144, z: 190.4, face: 90, size: 1, hp: 1, dmg: 1, speed: 1, name: 'The Projectionist', sub: 'Who makes what the crowd is shown', room: [146, 194, 8.6], laurels: 6, pay: 60, bare: true, wide: true, tall: 3 },
  victor: { type: 'victor', x: 22.4, z: 157, face: 0, size: 1, hp: 1, dmg: 1, speed: 1, name: 'The First Victor', sub: 'Who won ten rounds, and went down', room: [30, 157, 14.6], laurels: 25, pay: 200, arms: ['thirst', 'nettle'], relic: 'crown', bare: true },
};

// ---- traps: each wakes when somebody comes near. turn: from which turn on it is there, till: until which ----
export const TRAPS = [
  { kind: 'bars', x: 80, z: 86.5, len: 5.2, speed: 0.95 },
  { kind: 'saw', x: 62, z: 86.5, to: [71.6, 86.5], speed: 6.4 },
  { kind: 'spikes', x: 80, z: 98.4, at: [[80, 95.2], [80, 98.4], [80, 101.6]], beat: 2.5 },
  // mouths that breathe poison: the first of them in a side room, where nobody is in a hurry. The Warren is full of them
  { kind: 'mouth', x: 40.6, z: -1.1, r: 2.6 }, { kind: 'mouth', x: 126.4, z: 131, r: 2.4, till: 1 }, { kind: 'mouth', x: 138, z: 130.8, r: 3.1 }, { kind: 'mouth', x: 138, z: 118.4, r: 2.4 }, { kind: 'mouth', x: 134.9, z: 108.2, r: 2.5 },
  { kind: 'mouth', x: 97.8, z: 157, r: 3.1 }, { kind: 'mouth', x: 100.6, z: 176.6, r: 2.7 },
  { kind: 'pen', x: 33.2, z: 72.6, gate: 'pen1', g: 'b1' }, { kind: 'pen', x: 40.4, z: 72.6, gate: 'pen2', g: 'b1', turn: 1 },
  // the Dispensary: what lies there to be taken lies within its breath. The Drip: three things to pass, one after another
  { kind: 'mouth', x: 149.3, z: 26.6, r: 2.6 }, { kind: 'drip', x: 166.5, z: 27.2, at: DRIPS, beat: 0.62 }, { kind: 'saw', x: 161.8, z: 21.7, to: [171.2, 21.7], speed: 5.4 }, { kind: 'spikes', x: 166.5, z: 18.1, at: [[164.4, 18.1], [166.5, 18.1], [168.6, 18.1]], beat: 2.4 },
  { kind: 'mouth', x: 157, z: 81, r: 2.6 }, { kind: 'mouth', x: 168.4, z: 80.4, r: 2.9 }, { kind: 'mouth', x: 172.6, z: 67.2, r: 2.4, turn: 1 }, { kind: 'bars', x: 166.5, z: 26.8, len: 4.4, speed: 0.75, turn: 1 },
  { kind: 'saw', x: 122, z: 131, to: [130.6, 131], speed: 5, turn: 1 }, { kind: 'bars', x: 26.5, z: 55, len: 4.6, speed: -0.8, turn: 2 },
];

// ---- what is in the caskets ----
// arms: one weapon in the odd turns, the other in the even ones. relic: see RELICS (progress.js). purse: credits, and a bag of one
// kind or another in turn, or something to wear
export const HOLDS = {
  vault: { arms: ['emberglass', 'twiceborn'] }, niche: { arms: ['thunderhead', 'homeward'] }, mould: { arms: ['prism', 'swarm'] }, reliquary: { arms: ['verdict', 'stillness'] },
  drum: { purse: 120, bag: ['frag', 'sticky', 'flame'] }, run: { purse: 90, bag: ['sticky', 'flame', 'frag'] }, tack: { purse: 40, gear: 'boots' },
  phials: { purse: 110, bag: ['flame', 'frag', 'sticky'] }, still: { purse: 130, bag: ['sticky', 'flame', 'frag'] },
  caps: { arms: ['canker', 'exhale'] }, gloves: { arms: ['venom', 'venom'] }, drip: { relic: 'glass' }, caul: { relic: 'caul' },          // (of the Gauntlets there is only one pair)
  lye: { purse: 160, bag: ['flame', 'sticky', 'frag'] }, scales: { relic: 'thumb' }, pantry: { purse: 180, bag: ['frag', 'flame', 'sticky'] }, cot: { relic: 'lamp' },
  perch: { relic: 'heron' }, tomb: { relic: 'nail' }, cinder: { relic: 'ember' }, larder: { relic: 'gland' }, clutch: { relic: 'unborn' }, altar: { relic: 'tear' }, trophy: { relic: 'whistle' },
};

// ---- small things: they are back after every rest ----
export const VIALS = [[33, 15.4], [44.6, 4.6], [21.4, 63.6], [82.6, 42.6], [98.4, 51.6], [132.6, 78], [50, 89], [80.6, 114.4], [143, 134.6], [84.6, 163.6], [109.4, 171.6], [41.8, 84.4], [4.2, 82.4], [40.2, 104.4], [35, 124.6],
  [147.4, 24.6], [149.4, 24.3], [151.4, 24.7], [159.2, 77.2], [154.8, 91], [181.6, 42], [186.3, 38.6], [173.8, 78]];
export const CLIPS = [[7.4, 39.6], [98.6, 60.4], [107.6, 90.6], [74.4, 107], [85, 150.6], [18.6, 104.4], [147.6, 38.2], [159, 84.4], [163.8, 86.4]];
// kind, x, z, size: along the walls, where they are in nobody's way
export const STUFF = [
  ['jar', 13, -7.6, 1.1], ['jar', 14.1, -7.9, 0.8], ['crate', 29.6, -7.4, 1], ['jar', 29.4, 7.4, 0.9], ['bones', 14, 7, 1],
  ['crate', 7.4, 15.4, 1], ['jar', 7.2, 16.9, 0.9], ['jar', 27.6, 15, 1.1], ['jar', 28.7, 15.1, 0.8], ['crate', 32.9, 37.2, 1.1], ['jar', 7.2, 36.9, 1], ['jar', 7.3, 38, 0.75], ['crate', 37.4, 4.6, 1.1], ['crate', 38.6, 4.9, 0.8], ['jar', 44.8, -6.8, 1],
  ['bones', 20, 51.8, 1.1], ['jar', 31.6, 48.6, 1], ['jar', 18.2, 60.6, 0.9],
  ['bones', 44, 49, 1.1], ['bones', 57, 48.6, 0.9], ['stele', 58.4, 49.4, 1], ['spears', 62.6, 51.2, 1], ['bones', 69, 51.4, 1.2], ['jar', 75.2, 42.4, 1], ['jar', 76.2, 42.2, 0.75], ['crate', 91.6, 51.2, 1], ['bones', 95.4, 51.3, 1],
  ['bones', 112.4, 47.8, 1.2], ['bones', 128.1, 48.4, 1.1], ['spears', 116.6, 43.6, 1], ['bones', 108.4, 60, 1],
  ['canister', 126.4, 77.4, 1.1], ['canister', 127.6, 77.6, 0.9], ['crate', 107.4, 78, 1], ['canister', 132.6, 79.4, 1], ['crate', 50.4, 82.4, 1], ['canister', 58.6, 83, 1], ['canister', 76, 104.8, 1], ['crate', 67.4, 122.6, 1.1], ['canister', 92.6, 122.6, 1], ['canister', 91.6, 122.4, 0.8],
  ['jar', 104, 124.6, 1], ['jar', 117.6, 125, 1.1], ['bones', 143, 128, 1], ['bones', 133.4, 103.6, 1.1], ['jar', 142.4, 102.8, 1], ['bones', 128.8, 150, 1.2], ['bones', 145.4, 149, 1],
  ['crate', 42.7, 84.7, 1.1], ['crate', 42.8, 83.3, 0.8], ['jar', 32.4, 84.9, 1], ['jar', 33.5, 85, 0.8], ['bones', 27.4, 74.4, 1], ['crate', -5.8, 82.6, 1], ['jar', 4.8, 73.2, 1], ['jar', 3.8, 73, 0.75],
  ['bones', 40.4, 104.4, 1.2], ['spears', 25.6, 104.8, 1], ['bones', 28.6, 93.8, 1], ['jar', 40.8, 94, 1], ['bones', -10.6, 128.6, 1.1], ['jar', -3.2, 120.6, 1], ['crate', 28.2, 122.75, 0.9], ['bones', 46, 125, 0.9], ['crate', 53, 111.4, 0.9],
  ['jar', 141, 78.6, 1], ['jar', 141.1, 79.7, 0.75], ['canister', 158.9, 81.9, 1], ['canister', 159.2, 80.9, 0.8], ['bones', 147.2, 91.2, 1], ['crate', 154.6, 84.2, 0.9], ['bones', 142.2, 68.6, 1], ['jar', 143.4, 68.8, 0.8],
  ['jar', 182.4, 47, 1], ['jar', 176, 47.8, 0.9], ['spears', 176.4, 42.2, 1], ['crate', 174.1, 65.8, 1], ['bones', 166.4, 68.6, 1],
  ['crate', 145.4, 31.9, 0.9], ['jar', 144.2, 24.3, 1], ['jar', 144.8, 25.1, 0.8], ['bones', 162, 25.6, 0.9], ['bones', 171.4, 24.9, 1], ['bones', 164.4, 14, 1], ['crate', 187.8, 26.2, 0.9], ['jar', 188, 31.8, 1], ['jar', 188, 30.7, 0.8], ['bones', 181.6, 23, 1],
  ['canister', 163.8, 84.6, 1], ['canister', 174.1, 86.4, 1], ['canister', 174.2, 87.5, 0.8], ['jar', 163.9, 77, 1], ['jar', 145.5, 124.4, 1], ['jar', 145.6, 119.6, 0.8], ['bones', 149.2, 125.8, 1],
  ['jar', 117.4, 150.6, 1], ['jar', 116.2, 150.4, 0.8], ['stele', 88.4, 150.6, 1], ['crate', 92.6, 171.8, 1], ['stele', 70, 149.6, 1], ['jar', 59, 149.6, 1.1], ['jar', 60.2, 149.4, 0.8],
];

// How strong they are: every place is harder than the one above it, and a new turn begins a little harder than the last one ended.
// fresh: a gladiator who came straight down, without ten rounds behind them. The First Turn begins a little more gently for them
// than the pit does (nobody down here waits for their turn), and has all but caught up at the Root; from the second on there is no difference.
export const might = (area, turn, fresh = false) => {
  const r = AREAS[area].rank, soft = fresh && !turn, i = soft ? 1 + 3.2 * r : 8 + 2.2 * r + 9 * turn, k = soft ? 0.85 + 0.15 * Math.min(1, r) : 1;
  return { i, hp: k * (1 + 0.06 * (i - 1)), dmg: k * (1 + 0.045 * (i - 1)) };
};
const COUNT = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth', 'Eleventh', 'Twelfth'];
export const turnName = (n) => (COUNT[n] ? `${COUNT[n]} Turn` : `Turn ${n + 1}`);
