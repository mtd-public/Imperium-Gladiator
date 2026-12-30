// The last fight, on the Crown of the Spire. One rule holds for all of it: the Eye cannot look into a fire.
//
//   1  The Eye     what it looks at burns. Lead its look into a lit pyre, and it is blinded and falls out of its socket (eye.js)
//   2  The Keeper  has seven keys. One turned puts a pyre out, and calls its guardian up from it once more. Light that pyre again while they
//                  still stand, and the key breaks (keeper.js)
//   3  The two     as one. The floor comes apart. Once all seven pyres burn, there is nowhere left to look (keeper.js)
//
// Here: which part it is, the pyres, who has reached what, and the end of it. The place itself is in world/crown.js.

import { gfx } from '../core/gfx.js';
import { G } from '../state.js';
import { CAM, ACCENT } from '../config.js';
import { angDiff, clamp01, lerp, rand } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { rumble } from '../core/input.js';
import { CROWN, floorAt, wayOf } from '../world/gyremap.js';
import { Gyre } from '../world/gyre.js';
import { EYE_AT, BOWL } from '../world/crown.js';
import { inWay } from '../world/rays.js';
import { spawnEnemy } from './enemy.js';
import { FirePools } from './items.js';
import { UI } from '../ui/ui.js';

export const N = 7, LIGHT = 1.5, NEAR = 2.75, WARM = 0.08;                      // how long one has to stand at a pyre to light it, and how near
const HOT = new Set(['emberglass', 'furnace', 'faultline', 'thirst']);          // whatever burns lights a pyre twice as fast
const CAST = [
  null,
  { type: 'eye', x: EYE_AT.x, z: EYE_AT.z, title: 'The Eye', sub: 'It has seen all of it', name: 'The Eye', hint: ['It cannot look into a fire', 'Stand so that a burning pyre is between you and it'] },
  { type: 'keeper', x: CROWN.x, z: CROWN.z, title: 'The Keeper of the Empire', sub: 'Who has sat behind it all this time', name: 'The Keeper of the Empire', hint: ['Seven keys, seven pyres', 'Light a pyre again while the one it called up still stands, and its key breaks'] },
  { type: 'throne', x: CROWN.x, z: CROWN.z, title: 'The Keeper and the Eye', sub: 'What one sees, the other knows', name: 'The Empire', hint: ['Leave it nowhere to look', 'Its light dies on every piece with a burning pyre. Light all seven'] },
];

let S = null, C = null;
export const Finale = {
  get on() { return !!S; }, get part() { return S ? S.part : 0; }, get place() { return C; }, get boss() { return S ? S.boss : null; },
  // o: { hp, dmg: times as much; reached(part): a new part begins; won() }
  begin(part, o) {
    C = Gyre.crown; this.end(); S = { part: 0, t: 0, o, boss: null, wait: [], ghosts: [], lit: null, ended: false, still: 0 }; this.enter(part, true);
  },
  enter(part, first = false) {
    const D = CAST[part], old = S.boss; if (old) { S.boss = null; G.round.boss = null; if (old.alive) { const i = G.enemies.indexOf(old); if (i >= 0) G.enemies.splice(i, 1); old.dispose(); } }
    S.part = part; S.t = 0; S.lit = null; this.clear(); C.still(); C.whole = part < 3; for (let i = 0; i < N; i++) C.set(i, true, first); if (part > 1) Object.assign(C.eye, { state: part === 2 ? 'door' : 'empty', px: 0, py: -0.4 });
    const e = S.boss = spawnEnemy(D.type, D.x, D.z, { silent: true, hpMul: S.o.hp, dmgMul: S.o.dmg, y: part === 1 ? EYE_AT.y : CROWN.y }); e.title = D.title; e.bounty = 60; G.round.boss = e; S.o.reached(part);
    this.later(first ? 0.9 : 0.4, () => { UI.banner(D.sub, D.name, '', 3); Audio.play('warning'); FX.shake(0.7); }); this.later(4.4, () => { UI.toast(...D.hint); });
  },
  later(t, fn) { S.wait.push({ t, fn }); },
  clear() { if (!S) return; S.wait.length = 0; for (const q of S.ghosts) q.dispose(); S.ghosts.length = 0; },
  // what is to happen when a pyre goes up again (keeper.js)
  whenLit(fn) { if (S) S.lit = fn; },
  end() { if (S) this.clear(); if (C) { C.still(); for (let i = 0; i < N; i++) C.set(i, true, true); } S = null; },
  won() { S.ended = true; const o = S.o; this.clear(); G.round.boss = null; for (let i = 0; i < N; i++) { C.set(i, true); C.pyres[i].wantY = 0; C.pyres[i].fall = false; } C.hub.wantY = 0; C.hub.fall = false; C.dark(); o.won(); },
  get ghosts() { return S ? S.ghosts : []; },

  // ---- the pyres ----
  burns: (i) => C.pyres[i].want === 1 && C.pyres[i].k > 0.5,
  // the wind, or a key: it goes out
  douse(i, how = 'wind') { const q = C.pyres[i]; if (!q.want) return; C.set(i, false); const y = CROWN.y + BOWL + q.y; for (let k = 0; k < 9; k++) FX.smoke(q.x + rand(-0.6, 0.6), y + rand(0, 0.5), q.z + rand(-0.6, 0.6), rand(0.3, 0.6), rand(0.8, 1.6), { vy: rand(1, 2.6), grow: 2 }); Audio.play(how === 'key' ? 'clang' : 'hiss'); },
  light(i) { const q = C.pyres[i], y = CROWN.y + BOWL + q.y; C.set(i, true); Audio.play('furnace'); rumble(0.3, 0.4, 120); FX.flare(q.x, y + 0.8, q.z, { size: 4, grow: 2.2, dur: 0.45, color: ACCENT.fire.core, opacity: 0.6 }); FX.ring(q.x, q.z, 1.2, 3.8, 0.5, { y: CROWN.y + q.y + 0.08, color: ACCENT.fire.core }); for (let k = 0; k < 16; k++) { const a = rand(0, 6.283); FX.spawn(q.x + Math.cos(a) * 0.6, y + 0.3, q.z + Math.sin(a) * 0.6, Math.cos(a), rand(2, 5), Math.sin(a), rand(0.6, 1.3), rand(0.05, 0.1), 0.6, -1, y - 2, ACCENT.fire.hot, ACCENT.fire.deep); } if (S.lit) S.lit(i); },
  // the burning pyre that stands between the Eye and (x, z), or -1
  shield(x, z, r = 1.3) { for (let i = 0; i < N; i++) { const q = C.pyres[i]; if (this.burns(i) && inWay(EYE_AT.x, EYE_AT.z, x, z, q.x, q.z, r) !== null) return i; } return -1; },
  tend(dt) {
    const p = G.player, w = p.weapon, quick = w && w.epic && HOT.has(w.epic.id) ? 2 : 1; let at = null;
    for (const q of C.pyres) {
      if (q.want) continue; const d = Math.hypot(p.x - q.x, p.z - q.z), by = p.alive && p.grounded && !p.rolling && !p.exec && !p.caught && d < NEAR && Math.abs(p.y - CROWN.y - q.y) < 0.6;
      if (FirePools.list.some((f) => f.kind === 'fire' && f.t > 0 && Math.hypot(f.x - q.x, f.z - q.z) < f.r + 1.2)) { this.light(q.i); continue; }
      const was = q.coming; q.coming = clamp01(q.coming + (by ? (dt * quick) / LIGHT : -dt * 1.4)); if (by) { at = q; if (!was) Audio.play('step'); if (Math.random() < dt * 22) FX.spawn(q.x + rand(-0.5, 0.5), CROWN.y + BOWL + q.y, q.z + rand(-0.5, 0.5), 0, rand(1, 3), 0, rand(0.3, 0.7), rand(0.05, 0.09), 0.6, -1, 0, ACCENT.fire.hot, ACCENT.fire.deep); }
      if (q.coming >= 1) { this.light(q.i); if (p.hp < p.maxHp) p.heal(p.maxHp * WARM); }          // and it warms whoever lit it
    }
    if (at && (S.still = (S.still || 0) - dt) < 0) { S.still = 0.42; FX.ring(at.x, at.z, NEAR, 1.3, 0.42, { y: CROWN.y + at.y + 0.08, color: ACCENT.fire.core, opacity: 0.35 + 0.5 * at.coming }); }
  },

  // ---- the frame ---- (in the fight's own time)
  tick(dt) {
    if (!S || !C) return; S.t += dt; C.move(dt); if (S.ended) return;
    for (let i = S.wait.length - 1; i >= 0; i--) { const q = S.wait[i]; if (!q) continue; if ((q.t -= dt) <= 0) { S.wait.splice(i, 1); q.fn(); if (!S) return; } }
    if (S.t > 1) this.tend(dt); if (S.part === 3) this.footing(G.player);
    for (const q of S.ghosts) q.update(dt); for (let i = S.ghosts.length - 1; i >= 0; i--) if (S.ghosts[i].dead) { S.ghosts[i].dispose(); S.ghosts.splice(i, 1); }
  },
  // where a fall puts them back has to be there still
  footing(p) {
    const F = floorAt(p.safeX, p.safeZ); if (F && !F.loose) return; const a = Math.atan2(p.safeZ - CROWN.z, p.safeX - CROWN.x); let best = null, bd = 99;
    for (const q of C.pyres) { if (q.F.loose) continue; const d = Math.abs(angDiff(a, wayOf(q.i))); if (d < bd) { bd = d; best = q; } } if (best) { p.safeX = CROWN.x + Math.cos(wayOf(best.i)) * 6; p.safeZ = CROWN.z + Math.sin(wayOf(best.i)) * 6; }
  },
  // where the picture is taken from: all of the floor, and the Eye over it
  shot(p) {
    const a = gfx.w / gfx.h, base = Math.max(CAM.viewH, CAM.minViewW / a), part = S ? S.part : 1, tall = a < 1, high = Math.max(part === 2 ? 23.5 : part === 3 ? 28.5 : 30, (part === 2 ? 17 : 20) / a), k = part === 2 ? 0.6 : 0.42;
    return { x: lerp(CROWN.x, p.x, k) - (part === 2 ? 1.6 : 2.6), z: lerp(CROWN.z, p.z, k) - (part === 2 ? 1.6 : 2.6), y: CROWN.y + (part === 2 ? 2.2 : part === 3 ? (tall ? 4.6 : 3.2) : tall ? 6 : 4.6), zoom: base / high };
  },
};
