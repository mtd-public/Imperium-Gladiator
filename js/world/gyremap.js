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

import { clamp, clamp01, lerp } from '../core/util.js';

// rank: how far down it counts as, for the strength of whoever lives there
export const AREAS = [
  { id: 'cistern', name: 'The Cistern', mood: 'cistern', rank: 0 },
  { id: 'ribs', name: 'The Rib Road', mood: 'ribs', rank: 1 },
  { id: 'foundry', name: 'The Foundry', mood: 'foundry', rank: 2 },
  { id: 'warren', name: 'The Warren', mood: 'warren', rank: 3 },
  { id: 'root', name: 'The Root', mood: 'root', rank: 4 },
  { id: 'pens', name: 'The Pens', mood: 'pens', rank: 1.5 },
];
export const CISTERN = 0, RIBS = 1, FOUNDRY = 2, WARREN = 3, ROOT = 4, PENS = 5;
const HALF = Math.PI / 2;

// ================================================================== the floors
// R: [x0, x1, z0, z1]. D: [x, z, r]. y: how high. open: the sides from which one can fall ('x' and 'z' are the near sides, 'X'
// and 'Z' the far ones; true: all of a disc); every other side is a wall, or a kerb at the near sides.
// A stair: R, axis, and y at its low and its high coordinate.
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

export const byId = Object.fromEntries(FLOORS.map((f, i) => [f.id, (f.n = i + 1, f)]));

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
];

// Low walls in the middle of a floor: nobody gets over them, but shots do. [x0, x1, z0, z1]
export const RAILS = [[17, 35, 98.6, 99.8]];
export const PILLARS = SOLIDS.length;                                  // those are drawn as columns; what follows has a shape of its own

// ================================================================== what is to be found there
// Fires to rest at. The first one is a few steps from the lift.
export const FIRES = [
  { id: 'court', name: 'The Cold Court', x: 21.4, z: -1.6 }, { id: 'jaw', name: 'The Jaw', x: 51, z: 53 }, { id: 'cooling', name: 'The Cooling Floor', x: 111.5, z: 82 },
  { id: 'husk', name: 'The Husk Hall', x: 110, z: 130.4 }, { id: 'nave', name: 'The Long Nave', x: 105.8, z: 157.2 }, { id: 'ante', name: 'The Threshold', x: 64.2, z: 159.6 },
  { id: 'stalls', name: 'The Stalls', x: 17, z: 79 },
];
// yaw: which way it opens (0: +z). What is in it is a matter for game/descent.js.
export const CASKETS = [
  { id: 'vault', x: 41, z: -5.4, yaw: 0 }, { id: 'drum', x: 15.2, z: 27.2, yaw: 0.8 }, { id: 'niche', x: 79, z: 43, yaw: 0 }, { id: 'perch', x: 64.2, z: 78.2, yaw: 0.8 },
  { id: 'tomb', x: 120, z: 36, yaw: 0 }, { id: 'mould', x: 54.6, z: 87.4, yaw: 0.8 }, { id: 'cinder', x: 60.4, z: 131, yaw: HALF }, { id: 'larder', x: 138, z: 104.6, yaw: 0 },
  { id: 'clutch', x: 154.6, z: 157, yaw: HALF }, { id: 'reliquary', x: 95.4, z: 173.4, yaw: 0 }, { id: 'altar', x: 105.6, z: 173.4, yaw: 0 },
  { id: 'tack', x: -4.6, z: 78, yaw: HALF }, { id: 'run', x: 12.4, z: 94.8, yaw: 0.8 }, { id: 'trophy', x: -9.4, z: 124.7, yaw: HALF },
];
// The chain lifts, one from the beginning of every place but the first. at: where each of them stands down there; top: its
// shaft in the Wheelhouse. Somebody has to loose the chain down there; from then on it runs both ways, until the turn ends.
export const CAGES = [
  { id: 'jaw', name: 'the Jaw', at: [45.4, 62], top: [-10, 12.6] }, { id: 'cooling', name: 'the Cooling Floor', at: [115, 89.4], top: [-15.8, 21.4] },
  { id: 'husk', name: 'the Husk Hall', at: [108.6, 138], top: [-4.2, 21.4] }, { id: 'nave', name: 'the Long Nave', at: [110, 162.4], top: [0.4, 21.4] },
  { id: 'stalls', name: 'the Stalls', at: [13, 83.2], top: [-15.8, 12.6] },
];
export const CAGE_R = 1.55, CAPSTAN = [-7.2, 17, 0.95];
// Gates of blades. half: half their width. lever: opened by one. by: opened by the death of a guardian. ring: they rise about
// a fight, and sink when it is over.
export const GATES = [
  { id: 'vault', x: 32, z: -1, axis: 'x', half: 2.2, lever: true }, { id: 'reliquary', x: 100.3, z: 166.2, axis: 'z', half: 2.6, lever: true },
  { id: 'tomb', x: 120, z: 41.6, axis: 'z', half: 4.2, by: 'night' }, { id: 'night1', x: 104.6, z: 56, axis: 'x', half: 3.2, ring: 'night' }, { id: 'night2', x: 120, z: 71.4, axis: 'z', half: 3.2, by: 'night' },
  { id: 'cinder', x: 66, z: 131, axis: 'x', half: 4.2, by: 'founder' }, { id: 'founder1', x: 80, z: 119.8, axis: 'z', half: 2.7, ring: 'founder' }, { id: 'founder2', x: 95.2, z: 131, axis: 'x', half: 3.2, by: 'founder' },
  { id: 'clutch', x: 151.3, z: 157, axis: 'x', half: 4.2, by: 'matriarch' }, { id: 'matriarch1', x: 138, z: 142.8, axis: 'z', half: 2.7, ring: 'matriarch' }, { id: 'matriarch2', x: 123.8, z: 157, axis: 'x', half: 3.2, by: 'matriarch' },
  { id: 'victor1', x: 49.4, z: 157, axis: 'x', half: 3.2, ring: 'victor' }, { id: 'bridge', x: 87.5, z: 108.8, axis: 'x', half: 1.7, lever: true, far: true },
  { id: 'master1', x: 14, z: 110.4, axis: 'z', half: 3.2, ring: 'master' }, { id: 'master2', x: 34.2, z: 123.9, axis: 'x', half: 2.1, by: 'master' }, { id: 'master3', x: 52.1, z: 93.7, axis: 'z', half: 2.1, by: 'master' }, { id: 'trophy', x: -0.6, z: 124.7, axis: 'x', half: 5.4, by: 'master' },
  // whoever is behind these comes out when they are let out
  { id: 'pen1', x: 33.2, z: 72.6, axis: 'z', half: 2.9, pen: [33.2, 69.6] }, { id: 'pen2', x: 40.4, z: 72.6, axis: 'z', half: 2.9, pen: [40.4, 69.6] }, { id: 'den1', x: 22, z: 112, axis: 'z', half: 3.1, pen: [22, 109.6] }, { id: 'den2', x: 0.2, z: 134.6, axis: 'x', half: 3.1, pen: [-2.5, 134.6] },
];
export const LEVERS = [{ id: 'vault', x: 7.2, z: 28, yaw: HALF, name: 'the Dry Vault' }, { id: 'reliquary', x: 141.8, z: 105, yaw: -0.8, name: 'the Reliquary' },
  { id: 'bridge', x: 85, z: 106, yaw: -HALF, name: 'the short way', say: 'From the Cooling Floor straight over the lake: the short way is free' }];
for (const f of FIRES) SOLIDS.push([f.x, f.z, 1.2]);
for (const c of CASKETS) SOLIDS.push([c.x, c.z, 0.85]);
for (const l of LEVERS) SOLIDS.push([l.x, l.z, 0.4]);
SOLIDS.push([...CAPSTAN]); for (const c of CAGES) for (const s of [-1, 1]) SOLIDS.push([c.top[0] + s * 1.95, c.top[1], 0.24]);

// ================================================================== the grid
const C = 0.25, X0 = -22, Z0 = -26, W = 800, H = 880;               // 200 by 220 metres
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
  for (const F of FLOORS) {
    if (F.R) { const [a, b, c, d] = F.R; stamp(b, b + NEAR, c, d + NEAR, (k) => { mask[k] = KERB; }); stamp(a, b + NEAR, d, d + NEAR, (k) => { mask[k] = KERB; }); }
    else { const [x, z, r] = F.D; stamp(x - r, x + r + NEAR, z - r, z + r + NEAR, (k, px, pz) => { if (px - x + pz - z > 0 && Math.hypot(px - x, pz - z) < r + NEAR) mask[k] = KERB; }); }
  }
  // the open sides: nothing
  for (const F of FLOORS) {
    if (!F.open) continue;
    const put = (k) => { mask[k] = VOID; };
    if (F.D) { const [x, z, r] = F.D; stamp(x - r - FALL, x + r + FALL, z - r - FALL, z + r + FALL, (k, px, pz) => { if (Math.hypot(px - x, pz - z) < r + FALL) mask[k] = VOID; }); continue; }
    const [a, b, c, d] = F.R;
    if (F.open.includes('x')) stamp(b, b + FALL, c, d, put); if (F.open.includes('X')) stamp(a - FALL, a, c, d, put);
    if (F.open.includes('z')) stamp(a, b, d, d + FALL, put); if (F.open.includes('Z')) stamp(a, b, c - FALL, c, put);
  }
  for (const [a, b, c, d] of POOLS) stamp(a, b, c, d, (k) => { mask[k] = VOID; });
  // the floors themselves; where two of them meet, the higher
  for (const F of FLOORS) {
    const B = F.R || [F.D[0] - F.D[2], F.D[0] + F.D[2], F.D[1] - F.D[2], F.D[1] + F.D[2]];
    stamp(...B, (k, x, z) => { if (F.D ? Math.hypot(x - F.D[0], z - F.D[1]) > F.D[2] : x < B[0] || x > B[1] || z < B[2] || z > B[3]) return; if (ids[k] && heightOf(FLOORS[ids[k] - 1], x, z) > heightOf(F, x, z)) return; ids[k] = F.n; mask[k] = FLOOR; });
  }
  for (const S of SOLIDS) { if (S.length === 3) stamp(S[0] - S[2], S[0] + S[2], S[1] - S[2], S[1] + S[2], (k, x, z) => { if (Math.hypot(x - S[0], z - S[1]) <= S[2]) mask[k] = WALL; }); else stamp(...S, (k, x, z) => { if (x >= S[0] && x <= S[1] && z >= S[2] && z <= S[3]) mask[k] = WALL; }); }
  for (const [a, b, c, d] of RAILS) stamp(a, b, c, d, (k, x, z) => { if (x >= a && x <= b && z >= c && z <= d) mask[k] = KERB; });
  const shut = (k) => mask[k] === WALL || mask[k] === KERB, out = distances(shut), into = distances((k) => !shut(k));
  sd = new Float32Array(W * H); for (let k = 0; k < sd.length; k++) sd[k] = (shut(k) ? 0.5 - Math.sqrt(into[k]) : Math.sqrt(out[k]) - 0.5) * C;
}
// What lies under the open sides: a lake of fire under the foundry, water between the causeways, and elsewhere nothing.
export const LAVA_Y = 21.5, POOL_Y = 39.35, LAKE = [40, 106, 62, 119.4];
// What has become of somebody at height y who last stood at height `from`: 'lava', 'water', 'fell', or null.
export function sunk(x, y, z, from) {
  if (y < from - 1 && y < LAVA_Y + 0.25 && from > LAVA_Y && x > LAKE[0] && x < LAKE[1] && z > LAKE[2] && z < LAKE[3]) return 'lava';
  if (y < POOL_Y - 0.5 && from > POOL_Y) for (const [a, b, c, d] of POOLS) if (x > a && x < b && z > c && z < d) return 'water';
  return y < from - 8 ? 'fell' : null;
}
// Level floor all about: a place to be put back to.
export function firm(x, z, r = 0.95) { const y = groundAt(x, z); if (y === NOTHING) return false; for (let i = 0; i < 8; i++) if (Math.abs(groundAt(x + Math.cos(i * 0.7854) * r, z + Math.sin(i * 0.7854) * r) - y) > 0.8) return false; return clear(x, z) > 0.5; }
// the water between the causeways
export const POOLS = [[11, 19.5, 19, 36], [23.5, 30, 19, 36]];

function heightOf(F, x, z) { return F.stair ? lerp(F.ya, F.yb, clamp01(F.axis === 'x' ? (x - F.R[0]) / (F.R[1] - F.R[0]) : (z - F.R[2]) / (F.R[3] - F.R[2]))) : F.y; }
export function floorAt(x, z) { const k = cell(x, z); return k < 0 || !ids[k] ? null : FLOORS[ids[k] - 1]; }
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
    const u = g.axis === 'x' ? x - g.x : z - g.z, w = g.axis === 'x' ? z - g.z : x - g.x; if (Math.abs(w) > g.half + r || Math.abs(u) > THICK + r) continue;
    const o = THICK + r - Math.abs(u); if (o > over) { const side = g.from && Math.abs(u) < 0.2 ? g.from : Math.sign(u) || 1; over = o; edge.x = g.axis === 'x' ? side : 0; edge.z = g.axis === 'x' ? 0 : side; }
  }
  return over;
}
const gated = (x, z) => { for (const g of shutGates) { if (g.r) continue; const u = g.axis === 'x' ? x - g.x : z - g.z, w = g.axis === 'x' ? z - g.z : x - g.x; if (Math.abs(u) < 0.6 && Math.abs(w) < g.half + 0.4) return true; } return false; };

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
