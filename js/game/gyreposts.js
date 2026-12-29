// Who stands where in the Gyre, and what lies about. Nothing of it is left to chance: whoever comes back finds each of them
// where they stood the last time, until they have learned it by heart. Coordinates as in world/gyremap.js.

const D = Math.PI / 180;
// post(type, x, z, facing in degrees, more). facing: 0 looks along +x (down to the right in the picture), 90 along +z (down to the left).
//   g: whoever wakes one of a group wakes all of it.   turn: only from this turn of the Gyre on (0 is the first).   see: how far they see.
//   hp, dmg: times as much.   elite: crowned, with an epic weapon.   n: that many, about the spot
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

// ---- the four who hold the way ----
// room: where the fight is held: centre, and how far in one has to be for it to begin. gives: what falls with them
export const GUARDIANS = {
  night: { type: 'tiger', x: 122, z: 54, face: 180, size: 1.6, hp: 5.4, dmg: 1.35, speed: 1.08, name: 'Old Night', sub: 'First of its kind', room: [120, 56, 12.6], laurels: 8, pay: 60 },
  founder: { type: 'axeman', x: 80, z: 134.4, face: -90, size: 1.42, hp: 9, dmg: 1.3, speed: 1.24, name: 'The Founder', sub: 'Who cast the bells of the Imperium', room: [80, 131, 9.4, 13], laurels: 10, pay: 80, arms: ['furnace', 'faultline'] },
  matriarch: { type: 'spider', x: 138, z: 160.5, face: -90, size: 1.42, hp: 9.5, dmg: 1.5, speed: 1.16, name: 'The Matriarch', sub: 'All of these are hers', room: [138, 157, 11.8], laurels: 12, pay: 100, brood: [0.8, 0.6, 0.4, 0.2] },
  victor: { type: 'victor', x: 22.4, z: 157, face: 0, size: 1, hp: 1, dmg: 1, speed: 1, name: 'The First Victor', sub: 'Who won ten rounds, and went down', room: [30, 157, 14.6], laurels: 25, pay: 200, arms: ['thirst', 'nettle'], relic: 'crown' },
};

// ---- traps: each wakes when somebody comes near. turn: from which turn on it is there, till: until which ----
export const TRAPS = [
  { kind: 'bars', x: 80, z: 86.5, len: 5.2, speed: 0.95 },
  { kind: 'saw', x: 62, z: 86.5, to: [71.6, 86.5], speed: 6.4 },
  { kind: 'spikes', x: 80, z: 98.4, at: [[80, 95.2], [80, 98.4], [80, 101.6]], beat: 2.5 },
  // mouths that breathe poison: the first of them in a side room, where nobody is in a hurry. The Warren is full of them
  { kind: 'mouth', x: 40.6, z: -1.1, r: 2.6 }, { kind: 'mouth', x: 126.4, z: 131, r: 2.4, till: 1 }, { kind: 'mouth', x: 138, z: 130.8, r: 3.1 }, { kind: 'mouth', x: 138, z: 118.4, r: 2.4 }, { kind: 'mouth', x: 134.9, z: 108.2, r: 2.5 },
  { kind: 'mouth', x: 97.8, z: 157, r: 3.1 }, { kind: 'mouth', x: 100.6, z: 176.6, r: 2.7 },
  { kind: 'saw', x: 122, z: 131, to: [130.6, 131], speed: 5, turn: 1 }, { kind: 'bars', x: 26.5, z: 55, len: 4.6, speed: -0.8, turn: 2 },
];

// ---- what is in the caskets ----
// arms: one weapon in the odd turns, the other in the even ones. relic: see RELICS (progress.js). purse: credits and a bag
export const HOLDS = {
  vault: { arms: ['emberglass', 'twiceborn'] }, niche: { arms: ['thunderhead', 'homeward'] }, mould: { arms: ['prism', 'swarm'] }, reliquary: { arms: ['verdict', 'stillness'] },
  drum: { purse: 120, bag: ['frag', 'sticky', 'flame'] },
  perch: { relic: 'heron' }, tomb: { relic: 'nail' }, cinder: { relic: 'ember' }, larder: { relic: 'gland' }, clutch: { relic: 'unborn' }, altar: { relic: 'tear' },
};

// ---- small things: they are back after every rest ----
export const VIALS = [[33, 15.4], [44.6, 4.6], [21.4, 63.6], [82.6, 42.6], [98.4, 51.6], [132.6, 78], [50, 89], [80.6, 114.4], [143, 134.6], [84.6, 163.6], [109.4, 171.6]];
export const CLIPS = [[7.4, 39.6], [98.6, 60.4], [107.6, 90.6], [74.4, 107], [85, 150.6]];
// kind, x, z, size: along the walls, where they are in nobody's way
export const STUFF = [
  ['jar', 13, -7.6, 1.1], ['jar', 14.1, -7.9, 0.8], ['crate', 29.6, -7.4, 1], ['jar', 29.4, 7.4, 0.9], ['bones', 14, 7, 1],
  ['crate', 7.4, 15.4, 1], ['jar', 7.2, 16.9, 0.9], ['jar', 27.6, 15, 1.1], ['jar', 28.7, 15.1, 0.8], ['crate', 32.9, 37.2, 1.1], ['jar', 7.2, 36.9, 1], ['jar', 7.3, 38, 0.75], ['crate', 37.4, 4.6, 1.1], ['crate', 38.6, 4.9, 0.8], ['jar', 44.8, -6.8, 1],
  ['bones', 20, 51.8, 1.1], ['jar', 31.6, 48.6, 1], ['jar', 18.2, 60.6, 0.9],
  ['bones', 44, 49, 1.1], ['bones', 57, 48.6, 0.9], ['stele', 58.4, 49.4, 1], ['spears', 62.6, 51.2, 1], ['bones', 69, 51.4, 1.2], ['jar', 75.2, 42.4, 1], ['jar', 76.2, 42.2, 0.75], ['crate', 91.6, 51.2, 1], ['bones', 95.4, 51.3, 1],
  ['bones', 112.4, 47.8, 1.2], ['bones', 128.1, 48.4, 1.1], ['spears', 116.6, 43.6, 1], ['bones', 108.4, 60, 1],
  ['canister', 126.4, 77.4, 1.1], ['canister', 127.6, 77.6, 0.9], ['crate', 107.4, 78, 1], ['canister', 132.6, 82, 1], ['crate', 50.4, 82.4, 1], ['canister', 58.6, 83, 1], ['canister', 76, 104.8, 1], ['crate', 67.4, 122.6, 1.1], ['canister', 92.6, 122.6, 1], ['canister', 91.6, 122.4, 0.8],
  ['jar', 104, 124.6, 1], ['jar', 117.6, 125, 1.1], ['bones', 143, 128, 1], ['bones', 133.4, 103.6, 1.1], ['jar', 142.4, 102.8, 1], ['bones', 128.8, 150, 1.2], ['bones', 145.4, 149, 1],
  ['jar', 117.4, 150.6, 1], ['jar', 116.2, 150.4, 0.8], ['stele', 88.4, 150.6, 1], ['crate', 92.6, 171.8, 1], ['stele', 70, 149.6, 1], ['jar', 59, 149.6, 1.1], ['jar', 60.2, 149.4, 0.8],
];

// How strong they are: every place is harder than the one above it, and a new turn begins a little harder than the last one ended.
export const might = (area, turn) => { const i = 8 + 2.2 * area + 9 * turn; return { i, hp: 1 + 0.06 * (i - 1), dmg: 1 + 0.045 * (i - 1) }; };
const COUNT = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth', 'Eleventh', 'Twelfth'];
export const turnName = (n) => (COUNT[n] ? `${COUNT[n]} Turn` : `Turn ${n + 1}`);
