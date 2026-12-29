// The Gyre: what lies under the hall of the victors. This is its plan, and it is always the same one: five places, one below
// the other, that go down in one long bend from the lift under the Blind to a last round floor. A gate there leads round
// to the top again, one turn deeper (game/descent.js). Beside that way lie other places, which nobody has to enter; but whoever
// beats what holds them has another way down. Nothing of it is left to chance: whoever learns it, knows it.
//
// World axes: +x runs down-right on the screen, +z down-left. The way always leads down the screen, so that nothing stands
// in front of the place where the gladiator is, and tall walls stand only at the -x and -z sides of a floor.
//
// The plan is drawn once onto a grid of quarter metres: which floor is where, what is wall, what is nothing at all; and how
// far every spot is from the next wall. Bodies, shots, grenades and foes who look for a way all read that grid.

import { clamp, clamp01, lerp, makeRng } from '../core/util.js';

// rank: how far down it counts as, for the strength of whoever lives there
export const AREAS = [
  { id: 'cistern', name: 'The Cistern', mood: 'cistern', rank: 0 },
  { id: 'ribs', name: 'The Rib Road', mood: 'ribs', rank: 1 },
  { id: 'foundry', name: 'The Foundry', mood: 'foundry', rank: 2 },
  { id: 'warren', name: 'The Warren', mood: 'warren', rank: 3 },
  { id: 'root', name: 'The Root', mood: 'root', rank: 4 },
  { id: 'pens', name: 'The Pens', mood: 'pens', rank: 1.5 },
  { id: 'blight', name: 'The Blight', mood: 'blight', rank: 2.5 },
  { id: 'dust', name: 'The Dust Works', mood: 'dust', rank: 5 },
  { id: 'spire', name: 'The Spire', mood: 'spire', rank: 6 },
];
export const DUST = 7, SPIRE = 8, CISTERN = 0, RIBS = 1, FOUNDRY = 2, WARREN = 3, ROOT = 4, PENS = 5, BLIGHT = 6;
const HALF = Math.PI / 2;

// ================================================================== the floors
// R: [x0, x1, z0, z1]. D: [x, z, r]. y: how high. open: the sides from which one can fall ('x' and 'z' are the near sides, 'X'
// and 'Z' the far ones; true: all of a disc); every other side is a wall, or a kerb at the near sides.
// A stair: R, axis, and y at its low and its high coordinate.
// cap: the head of something that grows in the mire (js/world/caps.js gives it its shape). in: the basin it stands in. sinks: it
// gives way under whoever stands on it for long. shut: walled on every side, whatever its neighbours leave open.
export const FLOORS = [];
const room = (id, area, o) => { FLOORS.push({ id, area, open: '', ...o }); };
const stair = (id, area, axis, R, ya, yb) => { FLOORS.push({ id, area, axis, R, ya, yb, stair: true, open: '' }); };

room('landing', CISTERN, { D: [0, 0, 6], y: 46 });
stair('s1', CISTERN, 'x', [5.4, 11.5, -2.2, 2.2], 46, 43);
// the head of the chain lifts: they come up here from wherever one has got to
stair('s0', CISTERN, 'z', [-2.2, 2.2, 5.3, 9.8], 46, 44);
room('wheel', CISTERN, { R: [-18.8, 3, 9.8, 24.4], y: 44, name: 'The Wheelhouse' });
room('court', CISTERN, { R: [11.5, 31, -9, 9], y: 43, name: 'The Cold Court' });
room('vaultway', CISTERN, { R: [31, 36, -3, 1], y: 43 });
room('vault', CISTERN, { R: [36, 46, -8, 6], y: 43, name: 'The Dry Vault' });
stair('s2', CISTERN, 'z', [18, 23, 9, 14], 43, 40.4);
room('pools1', CISTERN, { R: [6, 34, 14, 19], y: 40.4, name: 'The Pools' });
room('pools2', CISTERN, { R: [6, 11, 19, 36], y: 40.4, name: 'The Pools' });
room('pools3', CISTERN, { R: [19.5, 23.5, 19, 36], y: 40.4, name: 'The Pools' });
room('pools4', CISTERN, { R: [30, 34, 19, 36], y: 40.4, name: 'The Pools' });
room('pools5', CISTERN, { R: [6, 34, 36, 41], y: 40.4, name: 'The Pools' });
room('drum', CISTERN, { D: [15.2, 27.5, 1.9], y: 40.4, open: true });
stair('s3', CISTERN, 'z', [24, 29, 41, 47], 40.4, 37.4);
room('sluice', CISTERN, { D: [26.5, 56, 10], y: 37.4, name: 'The Sluice' });
stair('s4', CISTERN, 'x', [35.8, 42, 53.5, 58.5], 37.4, 34.5);

room('jaw', RIBS, { R: [42, 60, 47, 65], y: 34.5, name: 'The Jaw' });
room('road', RIBS, { R: [60, 100, 50, 62], y: 34.5, name: 'The Rib Road', open: 'z' });
room('niche', RIBS, { R: [74, 84, 41, 50], y: 34.5, name: 'The Side Chapel' });
room('stone1', RIBS, { D: [67.5, 66, 1.8], y: 34.5, open: true });
room('stone2', RIBS, { D: [71.2, 69.9, 1.7], y: 34.5, open: true });
room('stone3', RIBS, { D: [68.6, 74.3, 1.6], y: 34.5, open: true });
room('perch', RIBS, { D: [64.2, 78.2, 3.3], y: 34.5, open: true, name: 'The Loose Tooth' });
stair('s5', RIBS, 'x', [100, 106, 53, 59], 34.5, 31.5);
room('boneyard', RIBS, { D: [120, 56, 14.5], y: 31.5, name: 'The Boneyard' });
room('tomb', RIBS, { R: [116, 124, 33.5, 42.4], y: 31.5, name: 'The Boneyard' });
stair('s6', RIBS, 'z', [117, 123, 70.3, 76.5], 31.5, 28);

room('cooling', FOUNDRY, { R: [106, 134, 76.5, 92], y: 28, name: 'The Cooling Floor' });
stair('s7', FOUNDRY, 'x', [100, 106, 84, 89], 25, 28);
room('run1', FOUNDRY, { R: [86.5, 100, 84.4, 88.6], y: 25, open: 'zZ', name: 'The Runnels' });
room('hub', FOUNDRY, { D: [80, 86.5, 7.2], y: 25, open: true, name: 'The Runnels' });
room('run2', FOUNDRY, { R: [60, 73.4, 84.9, 88.1], y: 25, open: 'zZ', name: 'The Runnels' });
room('mould', FOUNDRY, { D: [54.6, 86.5, 6.4], y: 25, name: 'The Broken Mould' });
room('run3', FOUNDRY, { R: [77.9, 82.1, 93, 103.4], y: 25, open: 'xX', name: 'The Runnels' });
room('slag', FOUNDRY, { D: [80, 109, 6.8], y: 25, open: true, name: 'The Runnels' });
// the short way, from the Cooling Floor straight over the lake. Its gate opens from the far end only
stair('s15', FOUNDRY, 'z', [108.6, 112.4, 91.8, 97.8], 28, 25);
room('landing2', FOUNDRY, { R: [106, 114, 97.8, 111], y: 25, name: 'The Short Way' });
room('bridge', FOUNDRY, { R: [86, 106, 107.2, 110.4], y: 25, open: 'zZ', name: 'The Short Way' });
stair('s8', FOUNDRY, 'z', [77.5, 82.5, 115.4, 121], 25, 22);
room('casting', FOUNDRY, { R: [66, 94, 121, 141], y: 22, name: 'The Casting Hall' });
room('cinder', FOUNDRY, { R: [58, 66, 127, 135], y: 22, name: 'The Casting Hall' });
stair('s9', FOUNDRY, 'x', [94, 100, 128, 134], 22, 19);

room('husk', WARREN, { D: [110, 131, 10.6], y: 19, name: 'The Husk Hall' });
room('thread1', WARREN, { R: [120.3, 132.2, 129.4, 132.6], y: 19, open: 'zZ', name: 'The Threads' });
room('knot', WARREN, { D: [138, 131, 6.6], y: 19, open: true, name: 'The Threads' });
room('thread2', WARREN, { R: [136.5, 139.5, 112.4, 124.9], y: 19, open: 'xX', name: 'The Threads' });
room('larder', WARREN, { D: [138, 106.6, 6.4], y: 19, name: 'The Larder' });
stair('s10', WARREN, 'z', [135.5, 140.5, 137, 144], 19, 15.5);
room('brood', WARREN, { D: [138, 157, 13.6], y: 15.5, name: 'The Brood Well' });
room('clutch', WARREN, { R: [150.9, 158, 153, 161], y: 15.5, name: 'The Brood Well' });
stair('s11', WARREN, 'x', [119, 125, 154, 160], 12.5, 15.5);

room('nave', ROOT, { R: [84, 119, 149, 165], y: 12.5, name: 'The Long Nave' });
stair('s12', ROOT, 'z', [98, 102.6, 165, 171], 12.5, 9.5);
room('reliquary', ROOT, { R: [91, 110, 171, 180], y: 9.5, name: 'The Reliquary' });
stair('s13', ROOT, 'x', [74, 84, 152, 162], 7.5, 12.5);
room('ante', ROOT, { R: [57, 74, 148, 166], y: 7.5, name: 'The Threshold' });
stair('s14', ROOT, 'x', [47.6, 57, 154, 160], 3, 7.5);
room('last', ROOT, { D: [30, 157, 18.2], y: 3, name: 'The Last Floor' });

// Beside the way, and down the other side of the Sluice: where the beasts of the pit are bred, and broken. Whoever beats their
// master comes out at the far end of the Foundry's runnels, and has gone round the whole of the Rib Road.
stair('s16', PENS, 'z', [24, 29, 65.6, 73], 37.4, 34);
room('stalls', PENS, { R: [10, 44, 73, 86], y: 34, name: 'The Stalls' });
room('pen1', PENS, { R: [30.4, 36, 67, 73], y: 34, name: 'The Stalls' });
room('pen2', PENS, { R: [37.6, 43.2, 67, 73], y: 34, name: 'The Stalls' });
room('tackway', PENS, { R: [6, 10, 77, 81], y: 34 });
room('tack', PENS, { R: [-7, 6, 72, 84], y: 34, name: 'The Tack Room' });
stair('s17', PENS, 'z', [35.6, 41.6, 86, 92.4], 34, 31);
room('sandrun', PENS, { R: [10, 42, 92.4, 106], y: 31, name: 'The Sand Run' });
stair('s18', PENS, 'z', [11, 17, 106, 112.4], 31, 28);
room('ring', PENS, { D: [14, 126, 14.5], y: 28, name: 'The Breaking Ring' });
room('den1', PENS, { R: [19, 25, 107.4, 116], y: 28, name: 'The Breaking Ring' });
room('den2', PENS, { R: [-5, 5, 131.6, 137.6], y: 28, name: 'The Breaking Ring' });
room('trophy', PENS, { R: [-12, 0.5, 119.4, 130], y: 28, name: 'The Trophy Room' });
room('drove0', PENS, { R: [27, 36, 122, 125.8], y: 28, name: "The Drovers' Bridge" });
room('drove1', PENS, { R: [36, 54, 122, 125.8], y: 28, open: 'zZ', name: "The Drovers' Bridge" });
room('drove2', PENS, { R: [50.2, 54, 100.4, 122], y: 28, open: 'xX', name: "The Drovers' Bridge" });
stair('s19', PENS, 'z', [50.2, 54, 90.9, 100.4], 25, 28);

// And beside the other side of the Foundry: where the Devourer's young are raised, on the poison that is their milk. Whoever is done
// with them comes out in the Larder, and has gone round the whole of the Foundry.
stair('s20', BLIGHT, 'x', [134, 140, 82, 87], 28, 25);
room('seep1', BLIGHT, { R: [140, 160, 76, 83], y: 25, name: 'The Seep' });
room('seep2', BLIGHT, { R: [140, 148.5, 83, 92], y: 25, name: 'The Seep' });
room('seep3', BLIGHT, { R: [153.5, 160, 83, 92], y: 25, name: 'The Seep' });
// Caps have room for one, for two, for three or for four: that is how far apart people stand who mean to push each other off.
const [ONE, TWO, THREE, FOUR] = [1.1, 1.7, 2.45, 3.25];
const cap = (id, x, z, r, y, o = {}) => room(id, BLIGHT, { D: [x, z, r], open: true, cap: true, y, holds: r < 1.4 ? 1 : r < 2.1 ? 2 : r < 3 ? 3 : 4, name: 'The Swamp', in: 'swamp', ...o }), soft = { sinks: true };
cap('gut', 151, 87.8, 1.35, 25, { name: 'The Seep', in: 'gutter' });
stair('s21', BLIGHT, 'z', [143, 148, 69.5, 76], 28, 25);
room('shore1', BLIGHT, { R: [141, 149, 64.6, 69.5], y: 28, open: 'xZ', name: 'The Swamp', in: 'swamp' });
// the way over: up to the Mound, that nobody sees the use of any more, round it, and back on the other side to a shore that was in plain sight all along
cap('three1', 151.2, 61.1, THREE, 28); cap('four1', 157.6, 57.2, FOUR, 28.25); cap('one2', 162.9, 53.9, ONE, 28.3); cap('four2', 167.7, 54.2, FOUR, 28.45); cap('two2', 171.9, 49, 2, 28.7);
room('mound', BLIGHT, { D: [179, 45.4, 4.7], y: 28.8, open: true, name: 'The Mound', in: 'swamp' });
cap('two5', 185.2, 50.5, TWO, 28.5); cap('four3', 183.2, 57, FOUR, 28.25); cap('two6', 180.6, 62.9, TWO, 28); cap('one5', 177.6, 65.1, ONE, 27.9, soft);
room('shore2', BLIGHT, { R: [165.4, 175, 64.8, 69.5], y: 28, open: 'xXZ', name: 'The Swamp', in: 'swamp' });
// and ways off the way, along the walls and into the corners. Some of these do not hold for long
cap('two3', 153.2, 52.6, TWO, 28, soft); cap('one3', 149.7, 50.8, ONE, 27.9, soft); cap('three2', 145.2, 48.9, 2.75, 28.3); cap('one4', 147.6, 58.2, ONE, 27.9, soft); cap('two4', 145.4, 54.3, TWO, 28.05);
cap('one6', 149.2, 44.4, ONE, 28.4, soft); cap('four4', 153.8, 41.3, FOUR, 28.6); cap('two7', 148, 38.6, TWO, 28.8); cap('one7', 159.6, 40, ONE, 28.5, soft); cap('three3', 164.5, 39.7, THREE, 28.65); cap('one8', 168.9, 40.4, ONE, 28.6, soft); cap('two8', 172.8, 41.4, TWO, 28.7);
cap('one9', 185, 42, ONE, 28.6, soft); cap('two9', 186.2, 38.2, TWO, 28.85);
// Three doors in the wall behind it, each with a step before it that can be jumped onto, and a room behind it
const step = (id, x) => room(id, BLIGHT, { R: [x - 1.8, x + 1.8, 33, 35.4], y: 29, name: 'The Swamp', in: 'swamp' });
step('step1', 148); room('phials', BLIGHT, { R: [143.4, 154.6, 22, 33], y: 29, name: 'The Dispensary' });
step('step2', 164.5); room('drip', BLIGHT, { R: [160.6, 172.4, 13, 33], y: 29, name: 'The Drip' });
step('step3', 186.2); room('tannery', BLIGHT, { R: [178.4, 188.8, 22, 33], y: 29, name: 'The Tannery' });
stair('s22', BLIGHT, 'z', [167.6, 172.6, 69.5, 76], 28, 25);
room('stills', BLIGHT, { R: [163, 175, 76, 92], y: 25, name: 'The Stills' });
room('siphon', BLIGHT, { R: [160, 163, 82, 86], y: 25, name: 'The Stills' });
stair('s23', BLIGHT, 'z', [165.5, 170.5, 92, 97.6], 25, 22);
// a round floor, and all about it a ring of poison. Three ways lead over that: in, out, and to what they were raised for
room('cradle', BLIGHT, { D: [168, 115, 11], y: 22, open: true, name: 'The Cradle', in: 'moat' });
room('cradle1', BLIGHT, { R: [166.2, 169.8, 97.6, 104.8], y: 22, name: 'The Cradle' });
room('cradle2', BLIGHT, { R: [149.8, 161, 106.2, 109.8], y: 22, name: 'The Cradle' });
room('cradle3', BLIGHT, { R: [150.5, 161, 120.2, 123.8], y: 22, name: 'The Cradle' });
room('caul', BLIGHT, { R: [144.9, 150.5, 117.4, 126.6], y: 22, name: 'The Cradle', shut: true });
stair('s24', BLIGHT, 'x', [143.8, 149.8, 106.2, 109.8], 19, 22);

// And under the Last Floor, behind the First Victor: where the Imperium makes its Worm Dust. The largest place of them all and the last, a
// labyrinth of white tile, seven metres from one way to the next. tools/check.mjs walks it: there is
// another way round nearly everything, and nothing cuts the way to the end short but four walls that are not there (GATES, dream).
stair('s25', DUST, 'z', [27, 33, 173.8, 187.6], 3, 0);
room('dw_weigh', DUST, { R: [20.9, 39.1, 187.4, 198.6], y: 0, name: 'The Weighing Hall' });
room('dw_great', DUST, { R: [41.9, 60.1, 208.4, 226.6], y: 0, name: 'The Great Still' });
room('dw_pits', DUST, { R: [69.9, 81.1, 194.4, 205.6], y: 0, name: 'The Worm Pits' });
room('dw_lost', DUST, { R: [13.9, 25.1, 215.4, 226.6], y: 0, name: 'The Dormitory' });
room('dw_table', DUST, { R: [20.9, 39.1, 236.4, 247.6], y: 0, name: "The Masters' Table" });
room('dw_pack', DUST, { R: [62.9, 74.1, 236.4, 247.6], y: 0, name: 'The Packing Floor' });
[
  [6.9, 21.1, 187.4, 191.6], [41.9, 67.1, 187.4, 191.6], [69.9, 88.1, 187.4, 191.6], [6.9, 21.1, 194.4, 198.6], [41.9, 53.1, 194.4, 198.6],
  [62.9, 70.1, 194.4, 198.6], [6.9, 18.1, 201.4, 205.6], [20.9, 46.1, 201.4, 205.6], [48.9, 60.1, 201.4, 205.6], [62.9, 70.1, 201.4, 205.6],
  [80.9, 88.1, 201.4, 205.6], [6.9, 18.1, 208.4, 212.6], [20.9, 32.1, 208.4, 212.6], [62.9, 88.1, 208.4, 212.6], [34.9, 42.1, 215.4, 219.6],
  [62.9, 74.1, 215.4, 219.6], [76.9, 88.1, 215.4, 219.6], [27.9, 42.1, 222.4, 226.6], [62.9, 74.1, 222.4, 226.6], [13.9, 46.1, 229.4, 233.6],
  [48.9, 67.1, 229.4, 233.6], [69.9, 81.1, 229.4, 233.6], [48.9, 63.1, 236.4, 240.6], [73.9, 88.1, 236.4, 240.6], [6.9, 21.1, 243.4, 247.6],
  [76.9, 88.1, 243.4, 247.6], [6.9, 81.1, 250.4, 254.6], [6.9, 11.1, 187.4, 247.6], [13.9, 18.1, 194.4, 212.6], [13.9, 18.1, 226.4, 240.6],
  [20.9, 25.1, 201.4, 215.6], [27.9, 32.1, 208.4, 226.6], [27.9, 32.1, 229.4, 236.6], [34.9, 39.1, 201.4, 212.6], [34.9, 39.1, 215.4, 226.6],
  [41.9, 46.1, 194.4, 205.6], [41.9, 46.1, 226.4, 233.6], [41.9, 46.1, 236.4, 254.6], [48.9, 53.1, 194.4, 205.6], [48.9, 53.1, 229.4, 254.6],
  [55.9, 60.1, 187.4, 205.6], [55.9, 60.1, 243.4, 254.6], [62.9, 67.1, 187.4, 198.6], [62.9, 67.1, 201.4, 219.6], [62.9, 67.1, 222.4, 233.6],
  [69.9, 74.1, 205.4, 233.6], [69.9, 74.1, 247.4, 254.6], [76.9, 81.1, 187.4, 194.6], [76.9, 81.1, 215.4, 233.6], [76.9, 81.1, 243.4, 254.6],
  [83.9, 88.1, 187.4, 212.6], [83.9, 88.1, 215.4, 240.6], [83.9, 88.1, 243.4, 254.6],
].forEach((R, i) => room('dw' + (i + 1), DUST, { R, y: 0, name: 'The Dust Works' }));
// what lies behind the four walls that are not there
export const DREAMS = [{ id: 'dream1', x: 9, z: 249, axis: 'z' }, { id: 'dream2', x: 40.5, z: 189.5, axis: 'x' }, { id: 'dream3', x: 72, z: 235, axis: 'z' }, { id: 'dream4', x: 58, z: 207, axis: 'z' }];
for (const q of DREAMS) room(q.id, DUST, { R: q.axis === 'z' ? [q.x - 2.1, q.x + 2.1, q.z - 1.4, q.z + 1.4] : [q.x - 1.4, q.x + 1.4, q.z - 2.1, q.z + 2.1], y: 0, name: 'The Dust Works', dream: true });
stair('s26', DUST, 'z', [76.6, 81.4, 254.4, 262.6], 0, -3);
room('retort', DUST, { D: [79, 276, 14.5], y: -3, name: 'The Retort' });
room('shaftway', DUST, { R: [92.6, 98, 274, 278], y: -3, name: 'The Shaft' });
room('shaft', DUST, { D: [102, 276, 5], y: -3, name: 'The Shaft' });
// The top of the spire. It lies on a part of the grid where nothing else is: nobody walks there, the lift in the Shaft carries them.
room('control', SPIRE, { D: [146, 224, 11.6], y: 60, name: 'The Arena Control Room' });
room('archway', SPIRE, { R: [144, 148, 205, 212.8], y: 60, mood: 'lens', name: 'The Arena Projection Room' });
room('projection', SPIRE, { D: [146, 194, 11.4], y: 60, mood: 'lens', name: 'The Arena Projection Room' });
// The Crown: a round floor in seven pieces, a pyre on each of them, and a disc in the middle that is the head of the lift. While the last
// fight lasts they rise and sink (js/world/crown.js), and whatever is `gone` is not there to be stood on. part: from which radius outwards, from which angle to which.
export const CROWN = { x: 150, z: 264, r: 11.75, y: 90, hub: 3, ring: 9.2 };
export const wayOf = (i) => -0.75 * Math.PI + ((i - 3) * 2 * Math.PI) / 7;               // where the i-th pyre stands, from the left before the Eye round to the right (PYRES in game/progress.js)
export const PYRE_AT = Array.from({ length: 7 }, (_, i) => [CROWN.x + Math.cos(wayOf(i)) * CROWN.ring, CROWN.z + Math.sin(wayOf(i)) * CROWN.ring]);
for (let i = 0; i < 7; i++) room('crown' + (i + 1), SPIRE, { D: [CROWN.x, CROWN.z, CROWN.r], part: [CROWN.hub - 0.1, wayOf(i) - Math.PI / 7, wayOf(i) + Math.PI / 7], y: CROWN.y, mood: 'crown', open: true, name: 'The Crown' });
room('crown', SPIRE, { D: [CROWN.x, CROWN.z, CROWN.hub], y: CROWN.y, mood: 'crown', open: true, name: 'The Crown' });

export const byId = Object.fromEntries(FLOORS.map((f, i) => [f.id, (f.n = i + 1, f)]));

// Basins full of mire, with walls about them; what stands in it, stands `in` it. y: where the mire stands. rim: how high the kerb about it is.
// The third is a ring, for there is a floor in the middle of it; and at times it comes up over that (game/young.js).
export const BASINS = [{ id: 'swamp', area: BLIGHT, R: [141, 189, 34, 69.5], y: 26.5, rim: 27.1 }, { id: 'gutter', area: BLIGHT, R: [148.5, 153.5, 83, 92], y: 24.1, rim: 25 }, { id: 'moat', area: BLIGHT, D: [168, 115, 16.4], y: 21.3, rim: 22.3 }];
const within = (q, x, z) => (q.D ? Math.hypot(x - q.D[0], z - q.D[1]) < q.D[2] : x > q.R[0] && x < q.R[1] && z > q.R[2] && z < q.R[3]);

// What stands on them and is as hard as a wall: [x, z, r] or [x0, x1, z0, z1].
export const SOLIDS = [
  // pillars of the cistern
  [16, 5.5, 0.85], [26.5, -4.8, 0.85], [8.4, 16.5, 0.6], [32, 16.5, 0.6], [32, 38.6, 0.6], [8.4, 38.6, 0.6], [20, 50.5, 0.8], [33, 50.5, 0.8], [20, 61.5, 0.8], [33, 61.5, 0.8],
  // vertebrae along the Rib Road, half sunk in the sand
  [67, 54, 0.95], [78, 57.4, 1.05], [89, 53.6, 1.0], [96, 58.6, 0.9], [54, 61, 0.9], [110.5, 48.5, 1.1], [130.5, 62.5, 1.1], [129, 47, 1.0], [111, 65, 1.0],
  // moulds and anvils of the foundry
  [118.2, 81, 1.3], [125, 82.5, 1.3], [128, 88.6, 1.0], [72, 126.5, 1.1], [88, 126.5, 1.1], [72, 136.5, 1.1], [88, 136.5, 1.1],
  // the great pods of the warren
  [104.4, 135.8, 1.3], [115.8, 125.4, 1.2], [131.4, 150.4, 1.2], [144.8, 164, 1.3], [146.4, 150.2, 1.1],
  // the columns of the nave, and of the threshold
  ...[90, 98, 106, 114].flatMap((x) => [[x, 152.6, 0.9], [x, 161.4, 0.9]]), [61, 151.6, 0.9], [61, 162.4, 0.9], [70, 151.2, 0.9], [70, 162.8, 0.9],
  // posts of the Pens, that beasts are tied to until they have worn themselves out
  [22.6, 84.2, 0.8], [30.4, 84.2, 0.8], [8.2, 120.2, 0.95], [19.8, 120.2, 0.95], [8.2, 131.8, 0.95], Object.assign([19.8, 131.8, 0.95], { low: true }),
  // flasks of the Blight. What is in them was drowned in there
  [156.4, 79.2, 0.85], [142.2, 90.2, 0.8], [165.6, 79, 0.85], [172.4, 84, 0.95], [165.8, 88.8, 0.85], [177.6, 43.4, 0.95], [144.8, 26.6, 0.8], [153, 23.6, 0.8], [162.2, 18.2, 0.85], [170.8, 18.2, 0.85], [180, 24, 0.85], [187.2, 24, 0.85],
];

// Low walls in the middle of a floor: nobody gets over them, but shots do. [x0, x1, z0, z1]
export const RAILS = [[17, 35, 98.6, 99.8]];
// Where the hoses in the Drip leak, in the order in which they do. They run along x, three of them.
export const DRIPS = [[162.8, 30.2], [168.2, 27.2], [166.4, 24.2], [170, 30.2], [164.6, 27.2], [170, 24.2], [166.4, 30.2], [171.2, 27.2], [162.8, 24.2]];
export const PILLARS = SOLIDS.length;                                  // those are drawn as columns; what follows has a shape of its own

// ================================================================== what is to be found there
// Fires to rest at. The first one is a few steps from the lift.
export const FIRES = [
  { id: 'court', name: 'The Cold Court', x: 21.4, z: -1.6 }, { id: 'jaw', name: 'The Jaw', x: 51, z: 53 }, { id: 'cooling', name: 'The Cooling Floor', x: 111.5, z: 82 },
  { id: 'husk', name: 'The Husk Hall', x: 110, z: 130.4 }, { id: 'nave', name: 'The Long Nave', x: 105.8, z: 157.2 }, { id: 'ante', name: 'The Threshold', x: 64.2, z: 159.6 },
  { id: 'stalls', name: 'The Stalls', x: 17, z: 79 }, { id: 'seep', name: 'The Seep', x: 145.2, z: 87.4 },
  { id: 'weigh', name: 'The Weighing Hall', x: 26.4, z: 193 }, { id: 'pack', name: 'The Packing Floor', x: 71.2, z: 244.2 }, { id: 'control', name: 'The Arena Control Room', x: 149, z: 230.4 },
];
// yaw: which way it opens (0: +z). What is in it is a matter for game/descent.js.
export const CASKETS = [
  { id: 'vault', x: 41, z: -5.4, yaw: 0 }, { id: 'drum', x: 15.2, z: 27.2, yaw: 0.8 }, { id: 'niche', x: 79, z: 43, yaw: 0 }, { id: 'perch', x: 64.2, z: 78.2, yaw: 0.8 },
  { id: 'tomb', x: 120, z: 36, yaw: 0 }, { id: 'mould', x: 54.6, z: 87.4, yaw: 0.8 }, { id: 'cinder', x: 60.4, z: 131, yaw: HALF }, { id: 'larder', x: 138, z: 104.6, yaw: 0 },
  { id: 'clutch', x: 154.6, z: 157, yaw: HALF }, { id: 'reliquary', x: 95.4, z: 173.4, yaw: 0 }, { id: 'altar', x: 105.6, z: 173.4, yaw: 0 },
  { id: 'tack', x: -4.6, z: 78, yaw: HALF }, { id: 'run', x: 12.4, z: 94.8, yaw: 0.8 }, { id: 'trophy', x: -9.4, z: 124.7, yaw: HALF },
  { id: 'caps', x: 144.4, z: 48.1, yaw: 0.8 }, { id: 'phials', x: 153.2, z: 29.4, yaw: -HALF }, { id: 'drip', x: 166.5, z: 14.8, yaw: 0 }, { id: 'gloves', x: 183.6, z: 24.4, yaw: 0 }, { id: 'still', x: 164.6, z: 90.6, yaw: HALF }, { id: 'caul', x: 146.6, z: 122, yaw: HALF },
  { id: 'lye', x: 8.6, z: 252.5, yaw: HALF }, { id: 'scales', x: 86, z: 251.9, yaw: 0 }, { id: 'pantry', x: 44, z: 237.9, yaw: 0 }, { id: 'cot', x: 58, z: 244.9, yaw: 0 },
];
// The chain lifts, one from the beginning of every place but the first. at: where each of them stands down there; top: its
// shaft in the Wheelhouse. Somebody has to loose the chain down there; from then on it runs both ways, until the turn ends.
export const CAGES = [
  { id: 'jaw', name: 'the Jaw', at: [45.4, 62], top: [-10, 12.6] }, { id: 'cooling', name: 'the Cooling Floor', at: [115, 89.4], top: [-15.8, 21.4] },
  { id: 'husk', name: 'the Husk Hall', at: [108.6, 138], top: [-4.2, 21.4] }, { id: 'nave', name: 'the Long Nave', at: [110, 162.4], top: [0.4, 21.4] },
  { id: 'stalls', name: 'the Stalls', at: [13, 83.2], top: [-15.8, 12.6] }, { id: 'seep', name: 'the Seep', at: [153.4, 78.6], top: [-10, 21.4] },
  { id: 'weigh', name: 'the Weighing Hall', at: [35.8, 190.8], top: [-4.5, 12.6] },
];
export const CAGE_R = 1.55, CAPSTAN = [-7.2, 17, 0.95];
// Gates of blades. half: half their width. lever: opened by one. by: opened by the death of a guardian. ring: they rise about
// a fight, and sink when it is over.
export const GATES = [
  { id: 'vault', x: 32, z: -1, axis: 'x', half: 2.2, lever: true }, { id: 'reliquary', x: 100.3, z: 166.2, axis: 'z', half: 2.6, lever: true },
  { id: 'tomb', x: 120, z: 41.6, axis: 'z', half: 4.2, by: 'night' }, { id: 'night1', x: 104.6, z: 56, axis: 'x', half: 3.2, ring: 'night' }, { id: 'night2', x: 120, z: 71.4, axis: 'z', half: 3.2, by: 'night' },
  { id: 'cinder', x: 66, z: 131, axis: 'x', half: 4.2, by: 'founder' }, { id: 'founder1', x: 80, z: 119.8, axis: 'z', half: 2.7, ring: 'founder' }, { id: 'founder2', x: 95.2, z: 131, axis: 'x', half: 3.2, by: 'founder' },
  { id: 'clutch', x: 151.3, z: 157, axis: 'x', half: 4.2, by: 'matriarch' }, { id: 'matriarch1', x: 138, z: 142.8, axis: 'z', half: 2.7, ring: 'matriarch' }, { id: 'matriarch2', x: 123.8, z: 157, axis: 'x', half: 3.2, by: 'matriarch' },
  { id: 'victor1', x: 49.4, z: 157, axis: 'x', half: 3.2, ring: 'victor' }, { id: 'bridge', x: 87.5, z: 108.8, axis: 'x', half: 1.7, lever: true, far: 1 },
  { id: 'master1', x: 14, z: 110.4, axis: 'z', half: 3.2, ring: 'master' }, { id: 'master2', x: 34.2, z: 123.9, axis: 'x', half: 2.1, by: 'master' }, { id: 'master3', x: 52.1, z: 93.7, axis: 'z', half: 2.1, by: 'master' }, { id: 'trophy', x: -0.6, z: 124.7, axis: 'x', half: 5.4, by: 'master' },
  { id: 'stills', x: 161.6, z: 84, axis: 'x', half: 2.1, lever: true, far: -1 }, { id: 'young1', x: 168, z: 98.2, axis: 'z', half: 1.9, ring: 'young' }, { id: 'young2', x: 152.6, z: 108, axis: 'x', half: 1.9, by: 'young' }, { id: 'caul', x: 152.6, z: 122, axis: 'x', half: 1.9, by: 'young' },
  // doors that are not raised and sunk, but open like an eye. hand: whoever stands before it opens it. key: who carries the key to it (gyreposts.js)
  { id: 'phials', x: 148, z: 33.25, axis: 'z', half: 1.75, iris: true, hand: true }, { id: 'drip', x: 164.5, z: 33.25, axis: 'z', half: 1.75, iris: true, hand: true }, { id: 'tannery', x: 186.2, z: 33.25, axis: 'z', half: 1.75, iris: true, key: 'The Tanner' },
  // whoever is behind these comes out when they are let out
  { id: 'pen1', x: 33.2, z: 72.6, axis: 'z', half: 2.9, pen: [33.2, 69.6] }, { id: 'pen2', x: 40.4, z: 72.6, axis: 'z', half: 2.9, pen: [40.4, 69.6] }, { id: 'den1', x: 22, z: 112, axis: 'z', half: 3.1, pen: [22, 109.6] }, { id: 'den2', x: 0.2, z: 134.6, axis: 'x', half: 3.1, pen: [-2.5, 134.6] },
  { id: 'victor2', x: 30, z: 176.4, axis: 'z', half: 3.2, by: 'victor' }, { id: 'high1', x: 79, z: 261, axis: 'z', half: 2.6, ring: 'high' }, { id: 'high2', x: 94.4, z: 276, axis: 'x', half: 2.2, by: 'high' },
  { id: 'lens1', x: 146, z: 208.9, axis: 'z', half: 2.0, hand: true, lens: true, ring: 'lens' },
  // and walls that stand for whoever is sober (game/haze.js)
  ...DREAMS.map((q) => ({ ...q, half: 2.3, dream: true })),
];
// Grates in the floor that clean air comes up through, bells that call a Dust Master, and where the dust lies deep: [x, z, r]
export const VENTS = [[44.1, 224.4], [23.4, 217.1], [37.3, 245.9], [64.6, 238.6], [69.4, 268.4], [89.2, 268.8], [70.4, 286]], VENT_R = 1.25;
export const BELLS = [[64.0, 246.6], [59.0, 209.4]];
export const LEVERS = [{ id: 'vault', x: 7.2, z: 28, yaw: HALF, name: 'the Dry Vault' }, { id: 'reliquary', x: 141.8, z: 105, yaw: -0.8, name: 'the Reliquary' },
  { id: 'bridge', x: 85, z: 106, yaw: -HALF, name: 'the short way', say: 'From the Cooling Floor straight over the lake: the short way is free' },
  { id: 'stills', x: 164.2, z: 81, yaw: HALF, name: 'the Stills', say: 'From the camp in the Seep straight into the Stills, and down to the Cradle' },
  { id: 'hatches', x: 144.2, z: 218.9, yaw: 0.785, name: 'the pit', title: 'All hatches are open', say: 'Far below the beasts are loose, and the guards of the Eye run down to them' }];
for (const f of FIRES) SOLIDS.push([f.x, f.z, 1.2]);
for (const c of CASKETS) SOLIDS.push([c.x, c.z, 0.85]);
for (const l of LEVERS) SOLIDS.push([l.x, l.z, 0.4]);
SOLIDS.push([144.6, 151.6, 22, 23.1], [143.4, 144.5, 28.4, 31.8], [180.6, 30.5, 1.2], [183.0, 28.6, 1.05], [165.1, 78.2, 1.45], [166.4, 77.4, 0.6]);          // racks in the Dispensary, vats in the Tannery; and the still
SOLIDS.push([155.3, 159.9, 13, 33.6], [173.1, 177.7, 13, 33.6]);          // the rock between the rooms behind the swamp: nothing flies through it
// the Dust Works: scales, the Great Still, the well of the Worm Pits, beds, the table, crates; and the two stills of the Retort
SOLIDS.push([23, 190.2, 1.25], [51, 217.5, 3.3], [75.5, 200, 2.25], [17, 24.6, 215.6, 217], [26.9, 33.1, 241.1, 242.9], [63.2, 69.3, 236.6, 237.9], [67.8, 271.6, 1.7], [72.2, 266.2, 1.7], ...BELLS.map(([x, z]) => [x, z, 0.35]));
// the rooms at the top: the chart and the desk; the mirrors, the prism and the grindstone; and the pyres of the Crown
export const MIRRORS = [[139.8, 199.8, 0.75], [152.0, 188.0, -0.8], [150.4, 201.6, 0.2]], PRISM = [150.5, 191.2];          // the way they look, on from the viewer
SOLIDS.push([146, 224, 2.2], ...[-4, -3, -2, -1, 0, 1, 2].map((i) => { const a = -0.75 * Math.PI + i * 0.2; return [146 + Math.cos(a) * 7.6, 224 + Math.sin(a) * 7.6, 0.85]; }), ...MIRRORS.map(([x, z]) => [x, z, 0.95]), [...PRISM, 0.6], [136.8, 194.7, 1.5], ...PYRE_AT.map(([x, z]) => [x, z, 1.1]));
SOLIDS.push([...CAPSTAN]); for (const c of CAGES) for (const s of [-1, 1]) SOLIDS.push([c.top[0] + s * 1.95, c.top[1], 0.24]);

// Where the dust lies deep: [x, z, r]. Against the far walls, in the corners, and deepest where nobody goes. One wades through it, and breathes it
export const DRIFTS = (() => {
  const rng = makeRng(271), out = [], keep = [...FIRES.map((f) => [f.x, f.z, 2.6]), ...CASKETS.map((c) => [c.x, c.z, 1.6]), ...VENTS.map(([x, z]) => [x, z, 2.2]), ...CAGES.map((c) => [...c.at, 2.4]), ...DREAMS.map((q) => [q.x, q.z, 3.4]), ...SOLIDS.filter((q) => q.length === 3)];
  const put = (x, z, r) => { if (keep.every(([a, b, q]) => Math.hypot(x - a, z - b) > q + r * 0.7) && out.every(([a, b, q]) => Math.hypot(x - a, z - b) > (q + r) * 0.8)) out.push([+x.toFixed(2), +z.toFixed(2), +r.toFixed(2)]); };
  for (const F of FLOORS) {
    if (F.area !== DUST || F.stair || F.dream || F.id === 'shaft' || F.id === 'shaftway') continue;
    if (F.D) { for (const a of [2.5, 3.0, 3.5, 4.4, 5.0, 1.3, 0.75, 5.6]) put(F.D[0] + Math.cos(a) * (F.D[2] - 1.1), F.D[1] + Math.sin(a) * (F.D[2] - 1.1), rng.range(1.1, 2.0)); continue; }
    const [a, b, c, d] = F.R, w = b - a, l = d - c;
    for (const [x, z] of [[a, c], [b, c], [a, d], [b, d]]) if (rng.chance(0.5)) put(x + (x === a ? 0.7 : -0.7), z + (z === c ? 0.7 : -0.7), rng.range(0.9, 1.7));
    for (let i = 0; i < (w * l) / 24; i++) { const r = rng.range(0.7, 1.5), far = rng.chance(0.7); if (w > l ? rng.chance(0.8) : rng.chance(0.2)) put(rng.range(a + 1, b - 1), far ? c + 0.6 : d - 0.7, r); else put(far ? a + 0.6 : b - 0.7, rng.range(c + 1, d - 1), r); }
  }
  return out;
})();
// how deep in it somebody stands: 0 not at all, 1 to the knee
export function driftAt(x, z) { let k = 0; for (const [a, b, r] of DRIFTS) { const d = Math.hypot(x - a, z - b); if (d < r) k = Math.max(k, Math.min(1, (r - d) / (r * 0.6))); } return k; }

// ================================================================== the grid
const C = 0.25, X0 = -22, Z0 = -26, W = 888, H = 1304;              // 222 by 326 metres
export const WALL = 0, FLOOR = 1, VOID = 2, KERB = 3;
let ids = null, mask = null, sd = null;
const cell = (x, z) => { const i = Math.floor((x - X0) / C), j = Math.floor((z - Z0) / C); return i < 0 || j < 0 || i >= W || j >= H ? -1 : j * W + i; };

function stamp(x0, x1, z0, z1, fn) {
  const i0 = Math.max(0, Math.floor((x0 - X0) / C)), i1 = Math.min(W - 1, Math.ceil((x1 - X0) / C)), j0 = Math.max(0, Math.floor((z0 - Z0) / C)), j1 = Math.min(H - 1, Math.ceil((z1 - Z0) / C));
  for (let j = j0; j <= j1; j++) { const z = Z0 + (j + 0.5) * C; for (let i = i0; i <= i1; i++) fn(j * W + i, X0 + (i + 0.5) * C, z); }
}
// The exact distance of every cell to the nearest one that is marked (Felzenszwalb and Huttenlocher), in cells, squared.
function distances(on) {
  const far = 1e12, f = new Float64Array(W * H), n = Math.max(W, H), g = new Float64Array(n), v = new Int32Array(n), q = new Float64Array(n + 1);
  for (let i = 0; i < f.length; i++) f[i] = on(i) ? 0 : far;
  const line = (at, step, len) => {
    let k = 0; for (let i = 0; i < len; i++) g[i] = f[at + i * step];
    v[0] = 0; q[0] = -far; q[1] = far;
    for (let i = 1; i < len; i++) {
      let s; do { const u = v[k]; s = (g[i] + i * i - (g[u] + u * u)) / (2 * i - 2 * u); } while (s <= q[k] && --k > -1);
      k++; v[k] = i; q[k] = s; q[k + 1] = far;
    }
    k = 0; for (let i = 0; i < len; i++) { while (q[k + 1] < i) k++; const u = v[k]; f[at + i * step] = (i - u) * (i - u) + g[u]; }
  };
  for (let i = 0; i < W; i++) line(i, W, H);
  for (let j = 0; j < H; j++) line(j * W, 1, W);
  return f;
}
export function draw() {
  if (ids) return;
  ids = new Uint8Array(W * H); mask = new Uint8Array(W * H);
  const NEAR = 7, FALL = 7;
  // the near sides: a kerb, over which shots fly
  for (const F of [...FLOORS, ...BASINS]) {
    if (F.R) { const [a, b, c, d] = F.R; stamp(b, b + NEAR, c, d + NEAR, (k) => { mask[k] = KERB; }); stamp(a, b + NEAR, d, d + NEAR, (k) => { mask[k] = KERB; }); }
    else { const [x, z, r] = F.D; stamp(x - r, x + r + NEAR, z - r, z + r + NEAR, (k, px, pz) => { if (px - x + pz - z > 0 && Math.hypot(px - x, pz - z) < r + NEAR) mask[k] = KERB; }); }
  }
  // the open sides: nothing
  for (const F of FLOORS) {
    if (!F.open || F.in) continue;
    const put = (k) => { mask[k] = VOID; };
    if (F.D) { const [x, z, r] = F.D; stamp(x - r - FALL, x + r + FALL, z - r - FALL, z + r + FALL, (k, px, pz) => { if (Math.hypot(px - x, pz - z) < r + FALL) mask[k] = VOID; }); continue; }
    const [a, b, c, d] = F.R;
    if (F.open.includes('x')) stamp(b, b + FALL, c, d, put); if (F.open.includes('X')) stamp(a - FALL, a, c, d, put);
    if (F.open.includes('z')) stamp(a, b, d, d + FALL, put); if (F.open.includes('Z')) stamp(a, b, c - FALL, c, put);
  }
  for (const F of FLOORS) if (F.shut) { const [a, b, c, d] = F.R; stamp(a - 1, b, c - 1, d + 1, (k, x, z) => { mask[k] = z > d ? KERB : WALL; }); }
  for (const R of [...POOLS, ...BASINS.filter((q) => q.R).map((q) => q.R)]) stamp(...R, (k) => { mask[k] = VOID; });
  for (const q of BASINS) if (q.D) { const [x, z, r] = q.D; stamp(x - r, x + r, z - r, z + r, (k, px, pz) => { if (within(q, px, pz)) mask[k] = VOID; }); }
  // the floors themselves; where two of them meet, the higher
  for (const F of FLOORS) {
    const B = F.R || [F.D[0] - F.D[2], F.D[0] + F.D[2], F.D[1] - F.D[2], F.D[1] + F.D[2]];
    stamp(...B, (k, x, z) => { if (F.D ? Math.hypot(x - F.D[0], z - F.D[1]) > F.D[2] || (F.part && !within7(F, x, z)) : x < B[0] || x > B[1] || z < B[2] || z > B[3]) return; if (ids[k] && heightOf(FLOORS[ids[k] - 1], x, z) > heightOf(F, x, z)) return; ids[k] = F.n; mask[k] = FLOOR; });
  }
  for (const S of SOLIDS) { if (S.length === 3) stamp(S[0] - S[2], S[0] + S[2], S[1] - S[2], S[1] + S[2], (k, x, z) => { if (Math.hypot(x - S[0], z - S[1]) <= S[2]) mask[k] = WALL; }); else stamp(...S, (k, x, z) => { if (x >= S[0] && x <= S[1] && z >= S[2] && z <= S[3]) mask[k] = WALL; }); }
  for (const [a, b, c, d] of RAILS) stamp(a, b, c, d, (k, x, z) => { if (x >= a && x <= b && z >= c && z <= d) mask[k] = KERB; });
  const shut = (k) => mask[k] === WALL || mask[k] === KERB, out = distances(shut), into = distances((k) => !shut(k));
  sd = new Float32Array(W * H); for (let k = 0; k < sd.length; k++) sd[k] = (shut(k) ? 0.5 - Math.sqrt(into[k]) : Math.sqrt(out[k]) - 0.5) * C;
}
// What lies under the open sides: a lake of fire under the foundry, water between the causeways, and elsewhere nothing.
export const LAVA_Y = 21.5, POOL_Y = 39.35, LAKE = [40, 106, 62, 119.4];
// What has become of somebody at height y who last stood at height `from`: 'lava', 'water', 'mire', 'fell', or null.
export function sunk(x, y, z, from) {
  if (y < from - 1 && y < LAVA_Y + 0.25 && from > LAVA_Y && x > LAKE[0] && x < LAKE[1] && z > LAKE[2] && z < LAKE[3]) return 'lava';
  if (y < POOL_Y - 0.5 && from > POOL_Y) for (const [a, b, c, d] of POOLS) if (x > a && x < b && z > c && z < d) return 'water';
  for (const q of BASINS) if (y < q.y - 0.35 && from > q.y - 0.6 && within(q, x, z)) return 'mire';
  return y < from - 8 ? 'fell' : null;
}
// where the mire stands there, if it does
export function mireAt(x, z) { for (const q of BASINS) if (within(q, x, z)) return q.y; return null; }
// Whether the mire has closed over the feet of somebody who still stands, on a cap that went down with them.
export const under = (x, z, y) => { const m = mireAt(x, z); return m !== null && y < m - 0.3; };
// A cap is slick: a blow carries whoever stands on it much further than it would on stone.
export const slick = (x, z) => { const F = floorAt(x, z); return !!F && !!F.cap; };
// Level floor all about: a place to be put back to.
export function firm(x, z, r = 0.95) { const F = floorAt(x, z), y = F ? heightOf(F, x, z) : NOTHING; if (y === NOTHING || F.sinks || F.loose) return false; for (let i = 0; i < 8; i++) if (Math.abs(groundAt(x + Math.cos(i * 0.7854) * r, z + Math.sin(i * 0.7854) * r) - y) > 0.8) return false; return clear(x, z) > 0.5; }
// the water between the causeways
export const POOLS = [[11, 19.5, 19, 36], [23.5, 30, 19, 36]];

const within7 = ({ D, part: [r, a, b] }, x, z) => { if (Math.hypot(x - D[0], z - D[1]) < r) return false; const t = Math.atan2(z - D[1], x - D[0]) - a, u = ((t % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI); return u <= b - a + 1e-6; };
function heightOf(F, x, z) { return F.stair ? lerp(F.ya, F.yb, clamp01(F.axis === 'x' ? (x - F.R[0]) / (F.R[1] - F.R[0]) : (z - F.R[2]) / (F.R[3] - F.R[2]))) : F.y; }
export function floorAt(x, z) { const k = cell(x, z); if (k < 0 || !ids[k]) return null; const F = FLOORS[ids[k] - 1]; return F.gone ? null : F; }
export const NOTHING = -40;
export function groundAt(x, z) { const F = floorAt(x, z); return F ? heightOf(F, x, z) : NOTHING; }
export function maskAt(x, z) { const k = cell(x, z); return k < 0 ? WALL : mask[k]; }

// ================================================================== walls
// How far a spot is from the next wall; less than nothing inside of one.
export function clear(x, z) {
  const u = clamp((x - X0) / C - 0.5, 0, W - 1.001), v = clamp((z - Z0) / C - 0.5, 0, H - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * W + i;
  return (sd[k] * (1 - a) + sd[k + 1] * a) * (1 - b) + (sd[k + W] * (1 - a) + sd[k + W + 1] * a) * b;
}
// Gates that are shut now: { x, z, axis: the way through it, half: half its width }. They come and go (game/descent.js).
export const shutGates = new Set();
const THICK = 0.35;
// beyond() of combat.js for this place. shot: whatever flies over a kerb.
export function beyond(x, z, r, shot, edge) {
  let over = 0;
  const d = clear(x, z);
  if (d < r && !(shot && maskAt(x, z) !== WALL)) {
    const e = 0.3, gx = clear(x + e, z) - clear(x - e, z), gz = clear(x, z + e) - clear(x, z - e), l = Math.hypot(gx, gz);
    over = r - d; if (l > 1e-5) { edge.x = gx / l; edge.z = gz / l; } else { edge.x = 0; edge.z = 0; }
  }
  for (const g of shutGates) {
    if (g.r) { const dx = x - g.x, dz = z - g.z, l = Math.hypot(dx, dz), o = g.r + r - l; if (o > over && !shot) { over = o; edge.x = l > 1e-4 ? dx / l : 1; edge.z = l > 1e-4 ? dz / l : 0; } continue; }          // an empty shaft
    const u = g.axis === 'x' ? x - g.x : z - g.z, w = g.axis === 'x' ? z - g.z : x - g.x, T = g.thick || THICK; if (Math.abs(w) > g.half + r || Math.abs(u) > T + r) continue;
    const o = T + r - Math.abs(u); if (o > over) { const side = g.from && Math.abs(u) < 0.2 ? g.from : Math.sign(u) || 1; over = o; edge.x = g.axis === 'x' ? side : 0; edge.z = g.axis === 'x' ? 0 : side; }
  }
  return over;
}
const gated = (x, z) => { for (const g of shutGates) { if (g.r) continue; const u = g.axis === 'x' ? x - g.x : z - g.z, w = g.axis === 'x' ? z - g.z : x - g.x; if (Math.abs(u) < (g.thick || 0.3) + 0.3 && Math.abs(w) < g.half + 0.4) return true; } return false; };

// Whether somebody of radius r could walk straight from one spot to the other.
export function open(x0, z0, x1, z1, r = 0.4) {
  const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(l / 0.45)); let h = groundAt(x0, z0);
  for (let i = 1; i <= n; i++) { const x = lerp(x0, x1, i / n), z = lerp(z0, z1, i / n), y = groundAt(x, z); if (y === NOTHING || Math.abs(y - h) > 0.7 || (i < n && clear(x, z) < r) || gated(x, z)) return false; h = y; }
  return true;
}
// Whether anything as tall as a wall stands between them.
export function sees(x0, z0, x1, z1) {
  const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(l / 0.4));
  for (let i = 1; i < n; i++) { const x = lerp(x0, x1, i / n), z = lerp(z0, z1, i / n); if (maskAt(x, z) === WALL || gated(x, z)) return false; }
  return true;
}

// ================================================================== the way to somebody
// A field that leads to (x, z) from everywhere near, on a grid of three quarters of a metre: asked again a few times a second.
const S = 0.75, N = 74;                                               // cells on a side: 55 metres about the goal
const way = { at: null, dist: new Float32Array(N * N), next: new Int16Array(N * N), h: new Float32Array(N * N), ok: new Uint8Array(N * N), x: 0, z: 0 };
const queue = new Int32Array(N * N * 9), DIR = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
export function leadTo(x, z) {
  way.x = Math.floor(x / S) - N / 2; way.z = Math.floor(z / S) - N / 2; way.at = [x, z];
  const { dist, next, h, ok } = way; dist.fill(1e9); next.fill(-1);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const wx = (way.x + i + 0.5) * S, wz = (way.z + j + 0.5) * S, y = groundAt(wx, wz), k = j * N + i; h[k] = y; ok[k] = y !== NOTHING && clear(wx, wz) > 0.42 && !gated(wx, wz) ? 1 : 0; }
  // breadth first, twice as many steps as rings: good enough where every step costs nearly the same
  let a = 0, b = 0; const s = (N / 2) * N + N / 2; dist[s] = 0; queue[b++] = s;
  while (a < b) {
    const k = queue[a++], i = k % N, j = (k / N) | 0;
    for (let q = 0; q < 8; q++) {
      const [di, dj] = DIR[q], u = i + di, v = j + dj; if (u < 0 || v < 0 || u >= N || v >= N) continue;
      const m = v * N + u; if (!ok[m] || Math.abs(h[m] - h[k]) > 0.75) continue;
      if (q > 3 && (!ok[j * N + u] || !ok[v * N + i])) continue;
      const d = dist[k] + (q > 3 ? 1.414 : 1); if (d < dist[m] - 1e-3 && b < queue.length) { dist[m] = d; next[m] = k; queue[b++] = m; }
    }
  }
}
// From (x, z): the direction to go in and how far it is, or null where no way leads.
const _w = { ang: 0, d: 0 };
export function wayFrom(x, z) {
  let i = Math.floor(x / S) - way.x, j = Math.floor(z / S) - way.z; if (!way.at || i < 1 || j < 1 || i >= N - 1 || j >= N - 1) return null;
  let k = j * N + i;
  if (way.dist[k] > 1e8) { let best = 1e9; for (const [di, dj] of DIR) { const m = (j + dj) * N + i + di; if (way.dist[m] < best) { best = way.dist[m]; k = m; } } if (best > 1e8) return null; }
  _w.d = way.dist[k] * S;
  let t = k; for (let n = 0; n < 3 && way.next[t] >= 0; n++) t = way.next[t];              // a few steps ahead: a smoother way
  const tx = (way.x + (t % N) + 0.5) * S, tz = (way.z + ((t / N) | 0) + 0.5) * S; _w.ang = Math.atan2(tz - z, tx - x); return _w;
}

// ================================================================== from cap to cap
// Whoever fights on the caps leaps from one to the next (Enemy.dare), if they are near enough to each other. Over a dark one they go only
// where there is no other way. holds: how many have room on one.
const LEAP = 2.3, off = (x, z, [a, b, c, d]) => Math.hypot(Math.max(a - x, 0, x - b), Math.max(c - z, 0, z - d));
const gap = (A, B) => (A.D && B.D ? Math.hypot(A.D[0] - B.D[0], A.D[1] - B.D[1]) - A.D[2] - B.D[2] : A.D ? off(A.D[0], A.D[1], B.R) - A.D[2] : B.D ? gap(B, A) : 99);
let links = null;
// The next floor on the way from one floor of the swamp to another, or null.
export function hop(from, to) {
  if (!links) { const all = FLOORS.filter((F) => F.in === 'swamp'); links = new Map(all.map((A) => [A, all.filter((B) => B !== A && gap(A, B) < LEAP)])); }
  if (from === to || !links.has(from)) return null;
  for (const dark of [false, true]) {
    const by = new Map([[from, null]]), line = [from];
    for (const F of line) for (const Q of links.get(F)) if (!by.has(Q) && (dark || !Q.sinks)) { by.set(Q, F); line.push(Q); if (Q === to) { let q = Q; while (by.get(q) !== from) q = by.get(q); return q; } }
  }
  return null;
}
// The spot on a floor that is nearest to (x, z), and not too close to its edge.
export function foothold(F, x, z, r = 0.9) {
  if (F.R) return [clamp(x, F.R[0] + r, F.R[1] - r), clamp(z, F.R[2] + r, F.R[3] - r)];
  const dx = x - F.D[0], dz = z - F.D[1], l = Math.hypot(dx, dz), k = Math.min(1, Math.max(0, F.D[2] - r) / (l || 1)); return [F.D[0] + dx * k, F.D[1] + dz * k];
}
