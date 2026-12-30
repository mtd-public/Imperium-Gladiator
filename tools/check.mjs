#!/usr/bin/env node
// What can be checked without a picture:   node tools/check.mjs
//   the plan of the Gyre: every place in it can be walked to, nobody stands in a wall, and the walls of the Dust Works that are not there save a way
//   the Dust Addicts: a minute of their walk, fifty times over, has to be erratic and still stay about its place
//   the rooms at the top of the Spire: nobody can walk there from below, and in them everything can be walked to
//   the sounds: every name the game plays is known, every recording is there, and none lies about unused
//   the pyres: seven, each with a guardian of its own, on the title as in the save; the Projectionist has none
import * as Map from '../js/world/gyremap.js';
import { newWalk, stray } from '../js/game/stray.js';
import { makeRng } from '../js/core/util.js';
import { RECORDINGS } from '../js/core/recordings.js';
import { readFileSync, readdirSync } from 'node:fs';

let bad = 0; const say = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}`); };
const { AREAS, FLOORS, GATES, DREAMS, VENTS, BELLS, floorAt, groundAt, clear } = Map, STEP = 0.7; Map.draw();

// ---- how far is everything from `from`, on foot? doors: may gates be passed? dreams: may the walls that are not there?
function flood(from, { dreams = false } = {}) {
  const key = (i, j) => i * 100000 + j, D = new globalThis.Map(), q = [[Math.round(from[0] / STEP), Math.round(from[1] / STEP), 0]]; D.set(key(q[0][0], q[0][1]), 0);
  const shut = dreams ? [] : GATES.filter((g) => g.dream);
  for (let n = 0; n < q.length; n++) {
    const [i, j, d] = q[n], x = i * STEP, z = j * STEP, y = groundAt(x, z);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const k = key(i + a, j + b), X = x + a * STEP, Z = z + b * STEP, l = d + Math.hypot(a, b) * STEP; if (D.has(k) && D.get(k) <= l + 1e-6) continue;
      const Y = groundAt(X, Z); if (!(Y > -30) || Math.abs(Y - y) > 0.75 || clear(X, Z) < 0.3) continue; if (shut.some((g) => Math.abs(X - g.x) < (g.axis === 'z' ? g.half : 1) && Math.abs(Z - g.z) < (g.axis === 'z' ? 1 : g.half))) continue;
      D.set(k, l); q.push([i + a, j + b, l]);
    }
  }
  return (x, z) => { let m = Infinity; const i = Math.round(x / STEP), j = Math.round(z / STEP); for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const d = D.get(key(i + a, j + b)); if (d !== undefined && d + Math.hypot(a, b) * STEP < m) m = d + Math.hypot(a, b) * STEP; } return m; };
}
say(FLOORS.length <= 255, `${FLOORS.length} floors (at most 255)`);
const DUST = AREAS.findIndex((a) => a.id === 'dust');
{
  const from = [9, 189.5], sober = flood(from), high = flood(from, { dreams: true });
  const all = FLOORS.filter((F) => F.area === DUST && !F.dream), lost = all.filter((F) => { const c = F.D ? [F.D[0], F.D[1]] : [(F.R[0] + F.R[1]) / 2, (F.R[2] + F.R[3]) / 2]; return !Number.isFinite(Math.min(sober(...c), sober(c[0] + 2, c[1]), sober(c[0] - 2, c[1]), sober(c[0], c[1] + 2), sober(c[0], c[1] - 2))); });
  say(!lost.length, `the Dust Works: ${all.length} floors, all of them can be reached sober${lost.length ? ': not ' + lost.map((F) => F.id).join(', ') : ''}`);
  const end = [79, 268], a = sober(...end), b = high(...end); say(b < a * 0.6, `the way to the Retort: ${a.toFixed(0)} m sober, ${b.toFixed(0)} m with a head full of dust`);
  for (const q of [...VENTS.map((v) => ['a vent', ...v]), ...BELLS.map((v) => ['a bell', ...v])]) if (!Number.isFinite(sober(q[1], q[2]))) say(false, `${q[0]} at ${q[1]}, ${q[2]} is out of reach`);
  say(DREAMS.length === 4, `${DREAMS.length} walls that are not there`);
}
{
  // gyreposts.js pulls the game in, so what is needed is read out of it as text
  const src = readFileSync(new URL('../js/game/gyreposts.js', import.meta.url), 'utf8'), P = [...src.matchAll(/post\('(\w+)', (-?[\d.]+), (-?[\d.]+)/g)].map((m) => [m[1], +m[2], +m[3]]), wrong = P.filter(([, x, z]) => !floorAt(x, z) || clear(x, z) < 0.35);
  say(!wrong.length, `${P.length} posts, each on a floor and clear of walls${wrong.length ? ': not ' + wrong.map((q) => q.join(' ')).join('; ') : ''}`);
  const here = P.filter(([, x, z]) => floorAt(x, z) && floorAt(x, z).area === DUST); say(here.length > 40, `${here.length} of them in the Dust Works`);
  const cas = src.match(/HOLDS = \{[\s\S]*?\n\};/)[0]; for (const c of Map.CASKETS) if (!new RegExp(`\\b${c.id}: \\{`).test(cas)) say(false, `nothing is in the casket ${c.id}`);
}
{
  let far = 0, turns = 0, still = 0, path = 0; const N = 50, S = 60, dt = 1 / 60;
  for (let n = 0; n < N; n++) {
    const rng = makeRng(n * 7919 + 1), w = newWalk(rng, 0); let x = 0, z = 0, hit = false, was = 0, l = 0, stood = 0;
    for (let i = 0; i < S / dt; i++) { const h = Math.hypot(x, z), v = stray(w, dt, rng, hit, h > 7 ? { ang: Math.atan2(-z, -x), k: Math.min(3.5, h / 5) } : null) * 1.1; hit = false; x += Math.cos(w.ang) * v * dt; z += Math.sin(w.ang) * v * dt; l += v * dt; if (v < 0.05) stood += dt; if (Math.abs(x) > 9 || Math.abs(z) > 9) { x = Math.max(-9, Math.min(9, x)); z = Math.max(-9, Math.min(9, z)); hit = true; } if (i % 60 === 0) { let t = w.ang - was; t = Math.abs(Math.atan2(Math.sin(t), Math.cos(t))); turns += t; was = w.ang; } far = Math.max(far, Math.hypot(x, z)); }
    path += l; still += stood;
  }
  say(far < 13, `addicts: never further than ${far.toFixed(1)} m from their place in ${N} minutes`); say(turns / N / S > 0.25, `they turn by ${(turns / N / S * 57.3).toFixed(0)} degrees a second`); say(path / N > 20 && still / N > 3, `${(path / N).toFixed(0)} m a minute, and ${(still / N).toFixed(0)} s of it standing`);
}
{
  // the top is reached by the lift alone
  const id = (n) => AREAS.findIndex((a) => a.id === n), SPIRE = id('spire'), top = FLOORS.filter((F) => F.area === SPIRE && !F.sinks), mid = (F) => (F.D ? [F.D[0], F.D[1]] : [(F.R[0] + F.R[1]) / 2, (F.R[2] + F.R[3]) / 2]), below = flood([9, 189.5], { dreams: true }), above = flood([146, 230]);
  const up = top.filter((F) => Number.isFinite(below(...mid(F)))); say(top.length > 2 && !up.length, `the Spire: ${top.length} floors, none of them can be walked to from below${up.length ? ': but ' + up.map((F) => F.id).join(', ') : ''}`);
  say(Number.isFinite(above(146, 206)) && Number.isFinite(above(139.2, 230.5)), 'from the lift of the control room to the Projection Room, and to the way up to the Crown');
}
{
  const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8'), P = read('../js/game/progress.js').match(/PYRES = \[([^\]]*)\]/)[1].match(/\w+/g), G = read('../js/game/gyreposts.js').match(/GUARDIANS = \{[\s\S]*?\n\};/)[0], all = [...G.matchAll(/^  (\w+): \{ type/gm)].map((m) => m[1]);
  say(P.length === 7 && new Set(P).size === 7 && P.every((q) => all.includes(q)), `seven pyres: ${P.join(', ')}`); say(all.filter((q) => !P.includes(q)).join() === 'lens', 'the Projectionist alone has none');
}
{
  // whatever is played by name, wherever it is said (a blow or a shot has its own, `sound:`), has to be a recording or be synthesised
  const root = new URL('../', import.meta.url), read = (f) => readFileSync(new URL(f, root), 'utf8'), walk = (d) => readdirSync(new URL(d, root), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}${e.name}/`) : [d + e.name]));
  const made = new Set([...read('js/core/audio.js').match(/const SOUNDS = \{[\s\S]*?\n\};/)[0].matchAll(/^  (\w+):/gm)].map((m) => m[1])), known = new Set([...made, ...Object.keys(RECORDINGS)]), said = new Set();
  for (const f of walk('js/')) { const s = read(f); for (const m of s.matchAll(/Audio\.play\(([^)]*)/g)) for (const q of m[1].matchAll(/(?<![=!]== )'(\w+)'/g)) said.add(q[1]); for (const m of s.matchAll(/\bsound: '(\w+)'/g)) said.add(m[1]); }
  const odd = [...said].filter((n) => !known.has(n)), mute = Object.entries(RECORDINGS).filter(([n, R]) => !made.has(R.or || n)).map(([n]) => n); say(!odd.length && !mute.length, `sounds: ${said.size} are played by name, all of them known${odd.length ? ': not ' + odd.join(', ') : ''}${mute.length ? '; nothing stands in for ' + mute.join(', ') : ''}`);
  const files = readdirSync(new URL('sounds/', root)), want = Object.values(RECORDINGS).map((R) => R.file + '.mp3'), gone = want.filter((f) => !files.includes(f)), idle = files.filter((f) => !want.includes(f)); say(!gone.length && !idle.length, `${files.length} recordings, each with a name${gone.length ? ': missing ' + gone.join(', ') : ''}${idle.length ? ': unused ' + idle.join(', ') : ''}`);
}
console.log(bad ? `${bad} wrong` : 'all well'); process.exit(bad ? 1 : 0);
