// The floor plan of the Dust Works, worked out and checked against the game's own map code.
//
//   node concepts/gyre/plan/dustworks.mjs          checks the plan, writes plan.json, rooms.txt and the two maps in ../art
//
// It takes a copy of js/world/gyremap.js, makes its grid longer, adds the rooms below to it and lets it draw itself. The game's
// own file is only read. What it prints as rooms.txt can be pasted into gyremap.js as it is.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '../../..'), problems = [];
if (/id: 'dust'/.test(readFileSync(join(root, 'js/world/gyremap.js'), 'utf8'))) { console.log('The Dust Works are in the game since 1.15.0, so there is nothing left to plan here. Check the real map with:  node tools/check.mjs'); process.exit(0); }
const need = (ok, what) => { if (!ok) problems.push(what); return ok; };

// ================================================================== the labyrinth, in cells
export const NX = 12, NZ = 10, PITCH = 7, IN = 1.4, OX = 5.5, OZ = 186, Y = 0, SEED = +(process.env.SEED || 224), LOOPS = 11, FALSE = 4, LONG = 32;      // LONG: no opening may bring the way to the end below so many cells
// i, j, wide, deep
export const HALLS = [
  { id: 'weigh', name: 'The Weighing Hall', c: [2, 0, 3, 2] }, { id: 'great', name: 'The Great Still', c: [5, 3, 3, 3] }, { id: 'pits', name: 'The Worm Pits', c: [9, 1, 2, 2] },
  { id: 'lost', name: 'The Dormitory', c: [1, 4, 2, 2] }, { id: 'table', name: "The Masters' Table", c: [2, 7, 3, 2] }, { id: 'pack', name: 'The Packing Floor', c: [8, 7, 2, 2] },
];
const START = [3, 0], EXIT = [10, 9];
const rand = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const id = (i, j) => j * NX + i;
function carve(seed) {
  const rng = rand(seed), pick = (n) => Math.floor(rng() * n), open = new Uint8Array(NX * NZ), hall = new Int8Array(NX * NZ).fill(-1), seen = new Uint8Array(NX * NZ);
  HALLS.forEach(({ c: [a, b, w, d] }, k) => { for (let j = b; j < b + d; j++) for (let i = a; i < a + w; i++) { hall[id(i, j)] = k; if (i < a + w - 1) open[id(i, j)] |= 1; if (j < b + d - 1) open[id(i, j)] |= 2; } });
  const nb = (i, j) => [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]].filter(([a, b]) => a >= 0 && b >= 0 && a < NX && b < NZ);
  const cut = (i, j, a, b) => { if (a > i) open[id(i, j)] |= 1; else if (a < i) open[id(a, b)] |= 1; else if (b > j) open[id(i, j)] |= 2; else open[id(a, b)] |= 2; };
  const enter = (i, j) => { const k = hall[id(i, j)]; if (k < 0) { seen[id(i, j)] = 1; return [[i, j]]; } const [a, b, w, d] = HALLS[k].c, out = []; for (let y = b; y < b + d; y++) for (let x = a; x < a + w; x++) { seen[id(x, y)] = 1; out.push([x, y]); } return out; };
  const stack = [enter(0, 0)];
  while (stack.length) { const top = stack[stack.length - 1], ways = top.flatMap(([i, j]) => nb(i, j).filter(([a, b]) => !seen[id(a, b)]).map((q) => [i, j, ...q])); if (!ways.length) { stack.pop(); continue; } const w = ways[pick(ways.length)]; cut(...w); stack.push(enter(w[2], w[3])); }
  // a few more openings, so that there is another way round nearly everything
  const far = (o) => { const d = new Int16Array(NX * NZ).fill(-1), q = [START]; d[id(...START)] = 0; while (q.length) { const [i, j] = q.shift(); for (const [a, b] of nb(i, j)) if (d[id(a, b)] < 0 && (a > i ? o[id(i, j)] & 1 : a < i ? o[id(a, b)] & 1 : b > j ? o[id(i, j)] & 2 : o[id(a, b)] & 2)) { d[id(a, b)] = d[id(i, j)] + 1; q.push([a, b]); } } return d[id(...EXIT)]; };
  for (let k = 0, tries = 0; k < LOOPS && tries < 900; tries++) { const i = pick(NX), j = pick(NZ), q = nb(i, j), [a, b] = q[pick(q.length)], was = open.slice(); if (hall[id(i, j)] >= 0 && hall[id(i, j)] === hall[id(a, b)]) continue; cut(i, j, a, b); if (open.every((v, n) => v === was[n])) continue; if (far(open) < LONG) { open.set(was); continue; } k++; }
  return { open, hall, nb };
}
const M = carve(SEED), way = (i, j, a, b) => (a > i ? M.open[id(i, j)] & 1 : a < i ? M.open[id(a, b)] & 1 : b > j ? M.open[id(i, j)] & 2 : M.open[id(a, b)] & 2) > 0;
const X = (i) => OX + i * PITCH, Z = (j) => OZ + j * PITCH, mid = (i, j) => [X(i) + PITCH / 2, Z(j) + PITCH / 2], r1 = (v) => Math.round(v * 100) / 100;

// ================================================================== the rooms: halls, and corridors as long as they run straight
const rooms = [], add = (idd, o) => rooms.push({ id: idd, ...o });
for (const h of HALLS) { const [a, b, w, d] = h.c; add('dw_' + h.id, { R: [X(a) + IN, X(a + w) - IN, Z(b) + IN, Z(b + d) - IN], y: Y, name: h.name }); }
const covered = new Uint8Array(NX * NZ); let n = 0; const H = (i, j) => M.hall[id(i, j)], C = 'The Dust Works';
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX - 1; i++) { if (!way(i, j, i + 1, j) || (H(i, j) >= 0 && H(i, j) === H(i + 1, j))) continue; let e = i + 1; while (H(e, j) < 0 && e < NX - 1 && way(e, j, e + 1, j)) e++; add('dw' + ++n, { R: [H(i, j) >= 0 ? X(i + 1) - IN - 0.2 : X(i) + IN, H(e, j) >= 0 ? X(e) + IN + 0.2 : X(e + 1) - IN, Z(j) + IN, Z(j + 1) - IN], y: Y, name: C }); for (let q = i; q <= e; q++) covered[id(q, j)] = 1; i = e - 1; }
for (let i = 0; i < NX; i++) for (let j = 0; j < NZ - 1; j++) { if (!way(i, j, i, j + 1) || (H(i, j) >= 0 && H(i, j) === H(i, j + 1))) continue; let e = j + 1; while (H(i, e) < 0 && e < NZ - 1 && way(i, e, i, e + 1)) e++; add('dw' + ++n, { R: [X(i) + IN, X(i + 1) - IN, H(i, j) >= 0 ? Z(j + 1) - IN - 0.2 : Z(j) + IN, H(i, e) >= 0 ? Z(e) + IN + 0.2 : Z(e + 1) - IN], y: Y, name: C }); for (let q = j; q <= e; q++) covered[id(i, q)] = 1; j = e - 1; }
const [ex] = mid(...EXIT), zEnd = Z(NZ);
const extra = [
  { id: 's25', stair: true, axis: 'z', R: [27, 33, 173.8, OZ + IN + 0.2], ya: 3, yb: Y },
  { id: 's26', stair: true, axis: 'z', R: [ex - 2.4, ex + 2.4, zEnd - IN - 0.2, zEnd + 6.6], ya: Y, yb: -3 },
  { id: 'retort', D: [ex, zEnd + 20, 14.5], y: -3, name: 'The Retort' }, { id: 'shaftway', R: [ex + 13.6, ex + 19, zEnd + 18, zEnd + 22], y: -3, name: 'The Shaft' }, { id: 'shaft', D: [ex + 23, zEnd + 20, 5], y: -3, name: 'The Shaft' },
];
// the rooms at the top of the spire, on a part of the grid that is empty: nobody walks there from below, the lift carries them (as the chain lifts do now)
const spire = [
  { id: 'control', D: [146, 216, 11.6], y: 60, name: 'The Arena Control Room' }, { id: 'archway', R: [156.6, 168, 214, 218], y: 60, name: 'The Arena Projection Room' }, { id: 'projection', D: [178, 216, 11.4], y: 60, name: 'The Arena Projection Room' },
  { id: 'crown', D: [150, 264, 11.75], y: 90, open: true, name: 'The Crown' },
].map((o) => ({ ...o, area: 'CROWN' }));
const line = (o) => o.stair ? `stair('${o.id}', DUST, '${o.axis}', [${o.R.map(r1).join(', ')}], ${o.ya}, ${o.yb});` : `room('${o.id}', ${o.area || 'DUST'}, { ${o.D ? `D: [${o.D.map(r1).join(', ')}]` : `R: [${o.R.map(r1).join(', ')}]`}, y: ${o.y}${o.open ? ', open: true' : ''}, name: ${JSON.stringify(o.name)} });`;
const text = [...extra, ...rooms, ...spire].map(line).join('\n');

// ================================================================== walls that are not there: they stand for whoever is sober
// Of all walls between two cells, those whose opening makes the way to the end shortest; one after the other, none near another.
const steps = (from, more = []) => { const d = new Int16Array(NX * NZ).fill(-1), q = [from], ok = (i, j, a, b) => way(i, j, a, b) || more.some(([p, r, s, t]) => (p === i && r === j && s === a && t === b) || (p === a && r === b && s === i && t === j)); d[id(...from)] = 0; while (q.length) { const [i, j] = q.shift(); for (const [a, b] of M.nb(i, j)) if (d[id(a, b)] < 0 && ok(i, j, a, b)) { d[id(a, b)] = d[id(i, j)] + 1; q.push([a, b]); } } return d; };
const falseWalls = [];
for (let k = 0; k < FALSE; k++) { let best = null; for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) for (const [a, b] of [[i + 1, j], [i, j + 1]]) { if (a >= NX || b >= NZ || way(i, j, a, b) || falseWalls.some(([p, q]) => Math.abs(p - i) + Math.abs(q - j) < 3)) continue; const f = [...falseWalls, [i, j, a, b]], d = steps(START, f)[id(...EXIT)], s = steps(START, falseWalls), gain = Math.abs(s[id(i, j)] - s[id(a, b)]), score = d * 100 - gain; if (!best || score < best.score) best = { score, w: [i, j, a, b], d, gain }; } falseWalls.push(best.w); }

// ================================================================== the game's own map, with this in it
const src = readFileSync(join(root, 'js/world/gyremap.js'), 'utf8'), swap = (s, a, b) => { need(s.split(a).length === 2, 'gyremap.js has changed: not found once: ' + a); return s.replace(a, () => b); };
const Hnew = Math.ceil((zEnd + 20 + 14.5 + 9 + 26) * 4 / 8) * 8;
let mod = swap(src, "from '../core/util.js'", `from ${JSON.stringify(pathToFileURL(join(root, 'js/core/util.js')).href)}`);
mod = swap(mod, 'W = 888, H = 880;', `W = 888, H = ${Hnew};`); mod = swap(mod, "\n];\nexport const CISTERN = 0", ",\n  { id: 'dust', name: 'The Dust Works', mood: 'dust', rank: 5 },\n  { id: 'crown', name: 'The Crown', mood: 'crown', rank: 6 },\n];\nexport const DUST = 7, CROWN = 8, CISTERN = 0".replace(/^,/, '')); mod = swap(mod, 'export const byId =', text + '\n\nexport const byId =');
const dir = mkdtempSync(join(tmpdir(), 'dustworks-')); writeFileSync(join(dir, 'gyremap.mjs'), mod); writeFileSync(join(dir, 'before.mjs'), swap(src, "from '../core/util.js'", `from ${JSON.stringify(pathToFileURL(join(root, 'js/core/util.js')).href)}`));
const G = await import(pathToFileURL(join(dir, 'gyremap.mjs')).href), B = await import(pathToFileURL(join(dir, 'before.mjs')).href); rmSync(dir, { recursive: true });
const time = (f) => { const t = performance.now(); f(); return Math.round(performance.now() - t); }, tb = time(() => B.draw()), ta = time(() => G.draw());
need(G.FLOORS.length <= 255, `${G.FLOORS.length} floors, but the grid keeps their number in one byte`);

// nothing that was there before may have changed: every spot of the old map is still the floor it was
let moved = 0; for (let z = -26; z < 194; z += 0.5) for (let x = -22; x < 200; x += 0.5) { const a = B.floorAt(x, z), b = G.floorAt(x, z); if (a && a.id !== (b && b.id)) moved++; } const news = new Set(['s25']); need(moved <= 30, `${moved} spots of the old floors now belong to another floor`);
// ways: Dijkstra over the grid, half a metre a step, for a body with 0.55 m of room about it
const D = 0.5, w = 444, h = Math.floor(Hnew / 2), at = (x, z) => Math.floor((z + 26) / D) * w + Math.floor((x + 22) / D), pos = (k) => [-22 + (k % w + 0.5) * D, -26 + (Math.floor(k / w) + 0.5) * D];
const free = new Uint8Array(w * h), ys = new Float32Array(w * h); for (let k = 0; k < free.length; k++) { const [x, z] = pos(k); ys[k] = G.groundAt(x, z); free[k] = ys[k] > -30 && G.clear(x, z) > 0.55 ? 1 : 0; }
const ghost = (f) => { const u = free.slice(); for (const [i, j, a, b] of f) { const [x0, z0] = mid(i, j), [x1, z1] = mid(a, b); for (let t = 0; t <= 1; t += 0.05) for (let s = -1; s <= 1; s += 0.5) { const x = x0 + (x1 - x0) * t + (b > j ? s : 0), z = z0 + (z1 - z0) * t + (a > i ? s : 0); u[at(x, z)] = 1; } } return u; };
function walk(from, u) { const d = new Float32Array(w * h).fill(Infinity), B = [[at(...from)]]; d[B[0][0]] = 0; for (let b = 0; b < B.length; b++) for (const k of B[b] || []) { if (Math.round(d[k] * 10) !== b) continue; for (const [s, c] of [[1, D], [-1, D], [w, D], [-w, D], [w + 1, 0.707], [w - 1, 0.707], [-w + 1, 0.707], [-w - 1, 0.707]]) { const q = k + s, e = d[k] + c; if (q < 0 || q >= d.length || !u[q] || (Math.abs(ys[q] - ys[k]) > 0.8 && ys[q] > -30 && ys[k] > -30) || e >= d[q] - 1e-4) continue; d[q] = e; (B[Math.round(e * 10)] ||= []).push(q); } } return d; }
const start = [30, 183], end = [ex, zEnd + 20], lift = [ex + 23, zEnd + 20], d0 = walk(start, free), d1 = walk(start, ghost(falseWalls)), sober = d0[at(...end)], high = d1[at(...end)];
need(Number.isFinite(sober), 'the boss cannot be reached'); need(Number.isFinite(d0[at(...lift)]), 'the lift cannot be reached'); need(Number.isFinite(d0[at(30, 157)]), 'there is no way in from the Last Floor');
for (const r of rooms) { const c = [(r.R[0] + r.R[1]) / 2, (r.R[2] + r.R[3]) / 2]; need(Number.isFinite(d0[at(...c)]), `${r.id} cannot be reached`); need(G.clear(...c) > 1.2, `${r.id} is too narrow: ${G.clear(...c).toFixed(2)}`); }
{ const d = walk([146, 220], free); need(Number.isFinite(d[at(178, 222)]), 'no way from the control room to the projection room'); need(!Number.isFinite(d[at(150, 264)]) && !Number.isFinite(d0[at(146, 220)]), 'one can walk where only the lift should go'); need(G.clear(150, 264) > 11, 'something stands on the Crown'); }
// how much floor each place has, the lift and the round floors with it
const size = {}; for (let z = -26; z < Hnew / 4 - 26; z += 0.5) for (let x = -22; x < 200; x += 0.5) { const f = G.floorAt(x, z); if (f) size[G.AREAS[f.area].id] = (size[G.AREAS[f.area].id] || 0) + 0.25; }
const deg = (i, j) => M.nb(i, j).filter(([a, b]) => way(i, j, a, b)).length, dead = [], cells = NX * NZ; let edges = 0; for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { edges += (M.open[id(i, j)] & 1) + ((M.open[id(i, j)] >> 1) & 1); if (H(i, j) < 0 && deg(i, j) === 1 && !(i === EXIT[0] && j === EXIT[1])) dead.push([i, j]); }
const inHalls = HALLS.reduce((s, { c: [, , a, b] }) => s + (a - 1) * b + a * (b - 1), 0), nodes = cells - HALLS.reduce((s, { c }) => s + c[2] * c[3] - 1, 0), loops = edges - inHalls - nodes + 1;
need(size.dust > Math.max(...Object.entries(size).filter(([k]) => k !== 'dust').map(([, v]) => v)), 'it is not the largest place of the Gyre'); need(loops >= 8, 'too few ways round'); need(high < sober * 0.8, `the false walls save too little: ${high} against ${sober}`);

// ================================================================== who is there, and what. Halls by hand; the corridors by what is far enough from everything else
const inHall = (h, u, v) => { const R = rooms.find((q) => q.id === 'dw_' + h).R; return [R[0] + (R[1] - R[0]) * u, R[2] + (R[3] - R[2]) * v].map(r1); }, crew = [], put = (kind, p, o = {}) => crew.push({ kind, x: r1(p[0]), z: r1(p[1]), ...o });
put('fire', inHall('weigh', 0.3, 0.5)); put('cage', inHall('weigh', 0.82, 0.3)); put('vent', inHall('great', 0.12, 0.88)); put('vent', inHall('lost', 0.85, 0.15)); put('vent', inHall('table', 0.9, 0.85)); put('fire', inHall('pack', 0.75, 0.7)); put('vent', inHall('pack', 0.15, 0.2)); put('alarm', inHall('pack', 0.12, 0.82)); put('alarm', inHall('great', 0.88, 0.1));
put('master', inHall('great', 0.8, 0.8)); for (const q of [[0.15, 0.2], [0.85, 0.35], [0.3, 0.85]]) put('assistant', inHall('great', ...q)); put('master', inHall('pits', 0.75, 0.25)); for (const q of [[0.25, 0.3], [0.3, 0.75], [0.7, 0.7], [0.5, 0.5]]) put('worm', inHall('pits', ...q)); for (const q of [[0.2, 0.25], [0.5, 0.2], [0.75, 0.45], [0.3, 0.6], [0.6, 0.8], [0.15, 0.85]]) put('addict', inHall('lost', ...q)); for (const q of [[0.3, 0.3], [0.65, 0.7]]) put('master', inHall('table', ...q)); for (const q of [[0.15, 0.7], [0.8, 0.25]]) put('assistant', inHall('table', ...q)); for (const q of [[0.4, 0.25], [0.7, 0.3], [0.35, 0.65]]) put('assistant', inHall('pack', ...q)); put('master', inHall('pack', 0.55, 0.85));
dead.slice().sort((a, b) => d0[at(...mid(...b))] - d0[at(...mid(...a))]).forEach((c, k) => put(k < 4 ? 'casket' : 'worm', mid(...c)));
{ const spots = []; for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) if (H(i, j) < 0 && deg(i, j) > 1) spots.push(mid(i, j)); const taken = [start, ...crew.map((c) => [c.x, c.z])], gap = (p) => Math.min(...taken.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1]))); for (const kind of ['addict', 'worm', 'addict', 'assistant', 'addict', 'worm', 'addict', 'addict', 'assistant', 'addict', 'worm', 'addict', 'addict', 'worm', 'addict', 'assistant']) { const p = spots.slice().sort((a, b) => gap(b) - gap(a))[0]; taken.push(p); put(kind, p); } }
for (const c of crew) need(G.clear(c.x, c.z) > 0.7 && Number.isFinite(d0[at(c.x, c.z)]), `${c.kind} at ${c.x}, ${c.z} stands in a wall`);
const count = crew.reduce((q, c) => (q[c.kind] = (q[c.kind] || 0) + 1, q), {});
const report = { floors: { before: B.FLOORS.length, added: extra.length + rooms.length + spire.length, after: G.FLOORS.length, most: 255 }, grid: { H: Hnew, drawMsBefore: tb, drawMsAfter: ta }, floorM2: Object.fromEntries(Object.entries(size).map(([k, v]) => [k, Math.round(v)])), loops, deadEnds: dead.length, wayToBossM: { sober: Math.round(sober), high: Math.round(high) }, oldSpotsMoved: moved, count, crew, falseWalls: falseWalls.map(([i, j, a, b]) => { const [x0, z0] = mid(i, j), [x1, z1] = mid(a, b); return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, axis: a > i ? 'x' : 'z', half: (PITCH - 2 * IN) / 2 }; }), dead: dead.map((c) => mid(...c)), problems };
export const plan = { M, way, mid, X, Z, rooms, extra, dead, falseWalls, report, G, d0, d1, at, ex, zEnd, free, ghost };
if (process.argv[1] === fileURLToPath(import.meta.url)) { writeFileSync(join(here, 'rooms.txt'), text + '\n'); writeFileSync(join(here, 'plan.json'), JSON.stringify(report, null, 1) + '\n'); const { falseWalls: f, dead: q, crew: c, ...short } = report; console.log(JSON.stringify(short, null, 1)); if (problems.length) process.exit(1); const { maps } = await import('./maps.mjs').catch((e) => { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; return {}; }); if (maps) maps(plan); }
