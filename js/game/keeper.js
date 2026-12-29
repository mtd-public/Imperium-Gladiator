// The Keeper of the Empire, second and third part of the last fight (crown.js).
//
//   keeper   They walk, and strike with the staff, and turn their keys. A key puts out a pyre and calls up the guardian who once lit it, to do
//            once more what they were known for. For as long as the keys are whole hardly anything reaches the Keeper; each one that
//            breaks leaves them open for a while.
//   throne   They hang over the gap in the middle, the iris open behind them, and three lights go round. No light falls on a piece whose
//            pyre burns. When all seven do, the Eye shuts, and for a few seconds the Keeper is only a person.

import { gfx, disposeTree } from '../core/gfx.js';
import { G } from '../state.js';
import { TAU, angDiff, chance, clamp, clamp01, damp, lerp, rand, smooth } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { rumble } from '../core/input.js';
import { CROWN, wayOf } from '../world/gyremap.js';
import { BOWL, makeWings } from '../world/crown.js';
import { GAZE } from '../world/gyrethings.js';
import { makeKeeper, ghostly, KEY_HUE } from '../actors/keeper.js';
import { UI } from '../ui/ui.js';
import { TYPES, Enemy, stalk } from './enemy.js';
import { rear } from './dustfolk.js';
import { animHumanoid } from './gladiators.js';
import { hurtPlayerArc, hurtPlayerCircle, inRect } from './combat.js';
import { FirePools } from './items.js';
import { foeSwing, pound } from './strikes.js';
import { shockwave } from './hazards.js';
import { PYRES } from './progress.js';
import { Finale, N } from './crown.js';

const Y = CROWN.y, SIZE = 2.25, FRONT = Math.PI / 4, STAYS = 9.5, OPEN = 6, COLD = { pal: 'las', from: [GAZE.hot, GAZE.core], to: GAZE.deep };
const near = () => G.player.mount || G.player, fair = (e, o = {}) => ({ y: Y, attacker: e, src: 'melee', ...o });
const inside = (x, z, r = 10.8) => { const dx = x - CROWN.x, dz = z - CROWN.z, d = Math.hypot(dx, dz); return d > r ? [CROWN.x + (dx / d) * r, CROWN.z + (dz / d) * r] : [x, z]; };
const spark = (x, y, z, n = 10, up = 5) => FX.burst(x, y, z, { n, speed: 4, up, size: 0.13, life: 0.6, grav: 8, ramp: COLD });

function build(e) { const K = e.K = makeKeeper(SIZE); e.rig = K.rig; e.root.add(K.rig.root); e.meshes.push(...K.meshes); e.height = K.rig.height; e.look = null; }
// their staff, and what is on it
const spent = (e, i) => { e.K.keys[i].visible = false; };

// ================================================================ who comes out of the fires
// type, size, and what they do: that one thing. g: the figure, k: how far it has got (below 1 it is still coming)
const lane = (g, L, W, w) => { const t = near(); g.ang = Math.atan2(t.z - g.z, t.x - g.x); g.e.facing = g.ang; return FX.teleLine(g.x, g.z, g.ang, L, W, w, { y: Y }); };
const spot = (r, w, lead = 0.35) => { const t = near(), [x, z] = inside(t.x + clamp(t.vx || t.moveX || 0, -6, 6) * lead, t.z + clamp(t.vz || t.moveZ || 0, -6, 6) * lead); FX.teleCircle(x, z, r, w, { y: Y }); return [x, z]; };
const leapTo = (g, k, high) => { if (!g.from) g.from = [g.x, g.z]; const u = smooth(clamp01((k - 0.35) / 0.65)); g.x = lerp(g.from[0], g.at[0], u); g.z = lerp(g.from[1], g.at[1], u); g.up = high * Math.sin(Math.PI * u); };
const CALLS = {
  night: { type: 'tiger', size: 1.6, w: 1.0, anim: 'pounce', word: 'OLD NIGHT', start(g) { g.at = spot(2.7, 1.0); g.from = null; }, during: (g, k) => leapTo(g, k, 3.4), strike(g, m) { g.up = 0; pound(g.x, g.z, Y, 2.8, { pal: 'ire' }); Audio.play('stomp'); hurtPlayerCircle(g.x, g.z, 2.7, 17 * m, fair(null, { kb: 12, ground: true, height: 1.2 })); } },
  founder: { type: 'axeman', size: 1.45, w: 1.1, anim: 'slam', word: 'THE FOUNDER', start(g) { lane(g, 8, 2.4, 1.1); }, strike(g, m) { const c = Math.cos(g.ang), s = Math.sin(g.ang), t = near(); for (const d of [2, 4.4, 6.8]) { const [x, z] = inside(g.x + c * d, g.z + s * d, 11.4); pound(x, z, Y, 1.7, { pal: 'ire' }); } FX.shake(0.7); Audio.play('heavyHit'); if (inRect(t.x, t.z, g.x, g.z, g.ang, 8, 2.8)) hurtPlayerCircle(t.x, t.z, 1, 20 * m, fair(null, { kb: 13, ground: true, height: 1.2, fromX: g.x, fromZ: g.z })); } },
  matriarch: { type: 'spider', size: 1.05, w: 0.95, anim: 'web', word: 'THE MATRIARCH', start(g) { g.at = spot(2.5, 0.95, 0.2); }, strike(g, m) { const [x, z] = g.at; Audio.play('splash'); FX.splat(x, Y + 0.05, z, 2.3); FirePools.add(x, z, 2.4, 6.5, 'enemy', 'goo'); if (hurtPlayerCircle(x, z, 2.5, 8 * m, fair(null, { kb: 0, height: 2 }))) G.player.slowT = Math.max(G.player.slowT, 2.4); } },
  high: { type: 'likeness', size: 1, w: 1.0, anim: 'cast', word: 'THE MOST HIGH', start(g) { const [x, z] = spot(1.7, 1.0, 0.3), a = rand(0, TAU); g.ats = [[x, z]]; for (let i = 0; i < 2; i++) { const q = inside(x + Math.cos(a + i * 2.4) * 3.2, z + Math.sin(a + i * 2.4) * 3.2); FX.teleCircle(...q, 1.7, 1.0, { y: Y }); g.ats.push(q); } }, strike(g, m) { Audio.play('break'); for (const [x, z] of g.ats) { FX.star(x, Y + 0.6, z, 1.8, 'high', { dur: 0.16, points: 11 }); for (let i = 0; i < 6; i++) FX.smoke(x + rand(-1, 1), Y + 0.4, z + rand(-1, 1), rand(0.3, 0.5), rand(0.6, 1.1), { pal: 'high', vy: rand(0.4, 1.4), grow: 1.8 }); hurtPlayerCircle(x, z, 1.7, 11 * m, fair(null, { kb: 5, height: 2 })); } } },
  victor: { type: 'victor', size: 1, w: 1.15, anim: 'slam', word: 'THE FIRST VICTOR', start(g) { g.at = spot(2.1, 1.15); g.from = null; }, during: (g, k) => leapTo(g, k, 5.5), strike(g, m) { g.up = 0; pound(g.x, g.z, Y, 2.3, { pal: 'ire' }); FX.shake(0.6); Audio.play('land'); hurtPlayerCircle(g.x, g.z, 2.1, 16 * m, fair(null, { kb: 10, height: 2 })); shockwave(g.x, g.z, 7.5, 8, 10 * m, { y: Y }); } },
  young: { type: 'straggler', size: 2.5, w: 1.05, anim: 'spit', word: 'THE DEVOURER\'S YOUNG', start(g) { const t = near(); g.ang = Math.atan2(t.z - g.z, t.x - g.x); g.e.facing = g.ang; FX.teleCone(g.x, g.z, g.ang, 0.95, 8.5, 1.05, { y: Y }); }, strike(g, m) { Audio.play('hiss'); Audio.play('growl'); for (let i = 0; i < 26; i++) { const a = g.ang + rand(-0.45, 0.45), v = rand(6, 15); FX.smoke(g.x + Math.cos(a), Y + 1, g.z + Math.sin(a), rand(0.3, 0.6), rand(0.4, 0.75), { pal: 'fume_bane', vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: rand(-0.5, 1), drag: 1.6, grow: 2.2 }); } hurtPlayerArc(g.x, g.z, g.ang, 8.5, 0.95, 15 * m, fair(null, { kb: 6 })); } },
  master: { type: 'master', size: 1, w: 0.85, anim: 'slash', word: 'THE BEAST MASTER', start(g) { lane(g, 10, 1.2, 0.85); }, strike(g, m) { const c = Math.cos(g.ang), s = Math.sin(g.ang), t = near(); Audio.play('throw'); Audio.play('hit'); for (let d = 1; d < 10; d += 1.1) FX.star(g.x + c * d, Y + 1.1, g.z + s * d, 0.7, 'white', { dur: 0.1 + d * 0.012, points: 6 }); if (inRect(t.x, t.z, g.x, g.z, g.ang, 10, 1.7)) hurtPlayerCircle(t.x, t.z, 1, 13 * m, fair(null, { kb: -15, height: 2, fromX: g.x, fromZ: g.z })); } },
};
// The guardian of the i-th pyre, for as long as they stand
function call(e, i) {
  const D = CALLS[PYRES[i]], q = Finale.place.pyres[i], a = wayOf(i), x = CROWN.x + Math.cos(a) * 6.3, z = CROWN.z + Math.sin(a) * 6.3, body = new Enemy(TYPES[D.type], x, z, { size: D.size, silent: true, y: Y }), veil = ghostly([body.root, body.bodyGroup].filter(Boolean), KEY_HUE[i]); body.root.visible = false; body.grounded = true; body.flying = false; body.asleep = false;
  const g = { i, e: body, x, z, up: 0, ang: 0, t: 0, next: 0.9, act: null, n: 0, dead: false, k: 0, gone: false,
    update(dt) {
      g.t += dt; g.k = damp(g.k, g.gone ? 0 : 1, g.gone ? 7 : 3, dt); veil.opacity = 0.44 * g.k * (0.86 + 0.14 * Math.sin(g.t * 9)); body.root.visible = g.k > 0.03; if (g.gone && g.k < 0.04) { g.dead = true; return; }
      if (!g.gone) {
        if (g.t > STAYS) { g.go(false); return; }
        if (g.act) { const A = g.act; A.t += dt; body.atk = A; const k = A.t / D.w; if (k < 1) { if (D.during) D.during(g, k); } else if (!A.struck) { A.struck = true; if (D.during) D.during(g, 1); D.strike(g, e.dmgMul * 0.75); } else if (A.t > D.w + 0.6) { g.act = null; body.atk = null; g.next = 2.5; } }
        else { const t = near(); body.facing += clamp(angDiff(body.facing, Math.atan2(t.z - g.z, t.x - g.x)), -4 * dt, 4 * dt); if ((g.next -= dt) < 0 && G.player.alive) { g.act = { anim: D.anim, t: 0, windup: D.w, recover: 0.6, struck: false, variant: 1 }; body.atk = g.act; Audio.play('growl'); D.start(g); } }
      }
      body.x = g.x; body.z = g.z; body.y = Y + g.up; body.t += dt; body.speedNow = body.vx = body.vz = 0; if (D.type === 'likeness') { body.B.set(body.atk && !g.act.struck ? 1.8 : 0.8, body.t * 1.6); body.B.root.position.y = -1.5 + 0.16 * Math.sin(body.t * 1.5); } else if (D.type === 'straggler') { const A = body.atk, u = A ? (A.struck ? 1 : smooth(clamp01(A.t / D.w))) : 0; rear(body, g.x, Y, g.z, body.facing, D.size, A && !A.struck ? -0.6 * u : u, A && A.struck ? 1 : 0.15 + 0.5 * u, dt); body.bodyGroup.visible = body.root.visible; } else body.def.animate(body, dt); body.sync(dt);
      if (chance(dt * 12)) FX.spawn(g.x + rand(-0.8, 0.8), Y + rand(0.2, 2.4), g.z + rand(-0.8, 0.8), 0, rand(0.6, 2), 0, rand(0.4, 0.8), rand(0.05, 0.1), 1, -1, Y, KEY_HUE[i], KEY_HUE[i]);
    },
    go(broken) { if (g.gone) return; g.gone = true; body.atk = null; FX.star(g.x, Y + 1.4, g.z, broken ? 3.4 : 1.6, broken ? 'fire' : 'white', { dur: 0.2, points: 13 }); Audio.play(broken ? 'break' : 'whoosh'); },
    dispose() { const S = body.rig && body.rig.stroke; if (S) S.end(); body.dispose(); } };
  Finale.ghosts.push(g); FX.text(x, Y + 3.6, z, D.word, 'word'); const c = q.flame.y; for (let k = 0; k < 14; k++) { const u = k / 14; FX.spawn(lerp(q.x, x, u), lerp(c, Y + 1.4, u), lerp(q.z, z, u), rand(-0.5, 0.5), rand(0.3, 1.4), rand(-0.5, 0.5), rand(0.5, 0.9), 0.12, 1, -1, Y, 0xffffff, KEY_HUE[i]); }
}

// ================================================================ the Keeper
const BLOWS = {
  sweep(e) { const w = 0.72, reach = 5, arc = 2.7; e.startAttack({ anim: 'slash', windup: w, recover: 0.6, cd: 0.9, track: 3, variant: e.strafe, tele: FX.teleCone(e.x, e.z, e.facing, arc, reach, w, { follow: e, followAng: true, y: Y }), strike(en) { Audio.play('heavySwing'); foeSwing(en, 'slash', reach, arc, en.strafe); en.strafe *= -1; hurtPlayerArc(en.x, en.z, en.facing, reach, arc, 14 * en.dmgMul, fair(en, { kb: 12 })); } }); },
  fall(e) { const w = 0.95, t = near(), d = clamp(Math.hypot(t.x - e.x, t.z - e.z), 2, 4.6), x = e.x + Math.cos(e.facing) * d, z = e.z + Math.sin(e.facing) * d; e.startAttack({ anim: 'slam', windup: w, recover: 0.8, cd: 1.1, tele: FX.teleCircle(x, z, 2.2, w, { y: Y }), strike(en) { pound(x, z, Y, 2.4, { pal: 'ire' }); FX.shake(0.7); rumble(0.4, 0.5, 130); Audio.play('stomp'); Audio.play('bell'); hurtPlayerCircle(x, z, 2.2, 19 * en.dmgMul, fair(en, { kb: 13, ground: true, height: 1.3 })); shockwave(x, z, 9, 8.5, 11 * en.dmgMul, { y: Y }); } }); },
  // (of those that burn; if there is none left, out of a dark one: there is always a key to be broken)
  key(e) {
    const C = Finale.place, t = near(), whole = C.pyres.filter((q) => !e.broken[q.i]), lit = whole.filter((q) => q.want), may = (lit.length ? lit : whole).sort((a, b) => Math.abs(Math.hypot(a.x - t.x, a.z - t.z) - 9) - Math.abs(Math.hypot(b.x - t.x, b.z - t.z) - 9)), q = may[Math.floor(Math.random() * Math.min(3, may.length))]; if (!q) return false;
    e.startAttack({ anim: 'raise', windup: 1.0, recover: 0.7, cd: 2.4, strike(en) { if (!Finale.on) return; Audio.play('clang'); Audio.play('horn'); rumble(0.3, 0.3, 150); FX.star(en.x, en.y + en.height + 1, en.z, 2.6, 'white', { dur: 0.16, points: 9 }); Finale.douse(q.i, 'key'); call(en, q.i); } }); return true;
  },
};
// one of the pyres burns again: did it cost them a key?
function relit(e, i) {
  const g = Finale.ghosts.find((q) => q.i === i && !q.gone); if (!g) return; g.go(true); e.broken[i] = true; e.lost++; spent(e, i); e.bare = OPEN; if (e.atk && !e.atk.struck) e.endAttack(0.6); e.stunT = Math.max(e.stunT, 2.2);
  FX.text(e.x, e.y + e.height + 1, e.z, e.lost < N ? 'A KEY BREAKS' : 'THE LAST KEY BREAKS', 'word gold'); FX.star(e.x, e.y + e.height * 0.8, e.z, 3.4, 'gold', { dur: 0.2, points: 15 }); FX.burst(e.x, e.y + e.height * 0.8, e.z, { n: 20, speed: 6, up: 6, size: 0.14, life: 0.8, grav: 14, ramp: COLD }); FX.shake(0.6); Audio.play('break'); Audio.play('bell'); G.slowmo = Math.max(G.slowmo, 0.35); if (e.lost >= N) e.K.crack(true);
}
TYPES.keeper = {
  id: 'keeper', name: 'The Keeper of the Empire', r: 0.95, mass: 14, hp: 900, speed: 2.4, credits: 200, boss: true, giant: true, poise: true, kbMul: 0, stunMul: 0, unmoved: true, trail: null, noHop: true, build,
  init(e) { e.broken = Array(N).fill(false); e.lost = 0; e.bare = 0; e.drop = Finale.on ? 5.2 : 0; e.untargetable = Finale.on; e.last = ''; e.turnT = 3.5; if (Finale.on) { e.flying = true; e.facing = FRONT; e.y = Y + 9; } },
  hurtMul(e) {
    if (e.bare > 0 || e.lost >= N) return 1;
    if (e.t - (e.rangT || -9) > 1) { e.rangT = e.t; Audio.play('clang'); FX.sparks(e.x, e.y + e.height * 0.6, e.z, 8); FX.text(e.x, e.y + e.height + 0.9, e.z, 'THE KEYS HOLD', 'dim'); } return 0.2;
  },
  // nobody ends them here: at the last of it they call the Eye to them
  guard(e, dmg, o) { if (!Finale.on || Finale.boss !== e) return false; if (e.leaving) return true; if (e.hp - dmg * this.hurtMul(e, o) > 1) return false; leave(e); return true; },
  ai(e, dt) {
    if (Finale.on && !e.told) { e.told = true; Finale.whenLit((i) => relit(e, i)); }
    if (e.bare > 0) e.bare -= dt; e.cd -= dt; e.turnT -= dt; const P = stalk(e, dt, { range: 3.6, turn: 4 });
    if (e.cd > 0 || !G.player.alive) return;
    if (Finale.on && e.lost < N && e.turnT < 0 && !Finale.ghosts.length) { e.turnT = 2.2; if (BLOWS.key(e)) { e.last = 'key'; return; } }
    if (P.d < 6.2) { const m = e.last === 'sweep' || (P.d > 4.8 && e.last !== 'fall') ? 'fall' : 'sweep'; e.last = m; BLOWS[m](e); }
  },
  animate(e, dt) {
    if (e.drop > 0) {          // down out of the light of the open pupil
      e.drop -= dt; const k = smooth(clamp01((3.4 - e.drop) / 2.6)); e.y = lerp(Y + 9, Y, k); e.root.visible = e.drop < 3.5; e.cd = 0.8; e.pose = 'behold'; if (Finale.on) { const C = Finale.place; if (e.drop < 3.9) C.ray(0, C.eye.from, [CROWN.x, Y + 0.05, CROWN.z], 1.2, 5, 0.75 * clamp01(e.drop / 0.6)); if (e.drop <= 0) { C.dark(); C.eye.state = 'dead'; C.eye.want = 0.55; } }
      if (e.drop <= 0) { e.flying = false; e.y = Y; e.grounded = true; e.untargetable = false; e.pose = null; pound(e.x, e.z, Y, 3, { pal: 'ire' }); FX.shake(0.9); Audio.play('stomp'); }
    }
    if (e.leaving) { e.leaving += dt; e.untargetable = true; e.pose = 'behold'; e.y = Y + 7 * smooth(clamp01((e.leaving - 0.8) / 2)); }
    animHumanoid(e, dt); if (e.alive && e.stunT > 0 && chance(dt * 10)) spark(e.x + rand(-0.6, 0.6), e.y + e.height * 0.8, e.z + rand(-0.6, 0.6), 2, 3);
  },
};
function leave(e) {
  e.leaving = 0.01; e.flying = true; e.hp = 1; if (e.atk) e.endAttack(9); e.stunT = 0; e.K.crack(true); for (const g of Finale.ghosts) g.go(false); FX.text(e.x, e.y + e.height + 1, e.z, 'THE MASK CRACKS', 'word'); FX.shake(1); FX.flash(0.3, '#dcf6ff'); Audio.play('break'); Audio.play('bossRoar'); G.slowmo = Math.max(G.slowmo, 0.9); for (let i = 0; i < N; i++) spent(e, i);
  Finale.later(2.7, () => { FX.flash(0.5, '#dcf6ff'); Finale.enter(3); });
}

// ================================================================ the two of them as one
const HIGH = 3.1, BACK = [-0.9, 5.0, -0.9], WINDOW = 6.6, R0 = 3.1, R1 = 11.3;
const sector = (x, z) => { const a = Math.atan2(z - CROWN.z, x - CROWN.x); let best = 0, bd = 9; for (let i = 0; i < N; i++) { const d = Math.abs(angDiff(a, wayOf(i))); if (d < bd) { bd = d; best = i; } } return best; };
function round(e) {          // all but two go out, and it looks again
  const C = Finale.place, keep = new Set(); while (keep.size < 2) keep.add(Math.floor(Math.random() * N)); C.pyres.forEach((q) => { if (!keep.has(q.i)) Finale.douse(q.i); }); e.stage = 'look'; e.stageT = 0; e.windT = 9; e.sinkT = 5; e.stareT = 6; e.untargetable = true; e.flying = true; Audio.play('bossRoar'); FX.shake(0.8);
}
function shutIt(e) {
  const C = Finale.place; e.stage = 'fall'; e.stageT = 0; C.dark(); if (e.tele) { e.tele.cancel(); e.tele = null; } for (const q of C.pyres) { q.wantY = 0; q.fall = false; q.shake = 0; } C.hub.fall = false; C.hub.wantY = 0; C.hub.y = Math.max(C.hub.y, -1.6);
  UI.toast('Nowhere left to look', 'Now they are only a person'); FX.text(e.x, e.y + e.height + 1, e.z, 'THE EYE SHUTS', 'word gold'); FX.flash(0.3, '#fff0c0'); FX.shake(1); Audio.play('gate'); Audio.play('bell'); G.slowmo = Math.max(G.slowmo, 0.5);
}
// the piece under somebody: it shakes, and then it is gone for a while
function sinkOne(e, i) {
  const C = Finale.place, q = C.pyres[i]; if (q.shake > 0 || q.y < -1) return; q.shake = 1.5; Audio.play('crumble'); FX.text(CROWN.x + Math.cos(wayOf(i)) * 7, Y + 2.6, CROWN.z + Math.sin(wayOf(i)) * 7, 'IT GIVES', 'dim');
  Finale.later(1.5, () => { if (e.stage !== 'look') { q.shake = 0; return; } q.fall = true; q.wantY = -15; Audio.play('rumble'); FX.shake(0.7); });
  Finale.later(4.6, () => { q.shake = 0; q.fall = false; q.wantY = 0; if (q.y < -4) q.y = -4; });
}
TYPES.throne = {
  id: 'throne', name: 'The Keeper and the Eye', r: 1.05, mass: 20, hp: 620, speed: 0, credits: 400, boss: true, poise: true, kbMul: 0, stunMul: 0, unmoved: true, lastStand: true, trail: null, noHop: true,
  build(e) { build(e); e.K.crack(true); for (let i = 0; i < N; i++) spent(e, i); },
  init(e) { e.stage = 'rise'; e.stageT = 0; e.turn = 0; e.spin = rand(0, TAU); e.done = 0; e.flying = true; e.untargetable = !!Finale.on; e.wide = 0; e.facing = FRONT; if (Finale.on) { e.wings = makeWings(); e.wings.open(0); gfx.scene.add(e.wings.root, e.wings.far, e.wings.near); e.y = Y + HIGH; } },
  hurtMul: () => 1,
  // no more than a third of them at a time; the last of it belongs to whoever is standing before them
  guard(e, dmg) { if (!Finale.on) return false; const floor = Math.round(e.maxHp * [2 / 3, 1 / 3, 0][Math.min(2, e.done)]); if (e.done < 2 && e.hp - dmg <= floor) { e.hp = floor; e.done++; e.stageT = 99; FX.text(e.x, e.y + e.height + 0.8, e.z, 'THEY TEAR LOOSE', 'word'); Audio.play('bossRoar'); e.blink(); return true; } return false; },
  ai(e, dt) {
    if (!Finale.on || Finale.part !== 3) return; const C = Finale.place, p = near(), t = (e.stageT += dt); e.face(e.stage === 'open' ? e.facing : Math.atan2(p.z - e.z, p.x - e.x), 1.6, dt);
    const [hx, hz] = [CROWN.x, CROWN.z]; e.x = damp(e.x, hx, 5, dt); e.z = damp(e.z, hz, 5, dt);
    if (!C.whole && e.stage === 'look') for (const q of C.pyres) if (!(q.shake > 0) && !q.fall) q.wantY = 0.24 * Math.sin(e.t * 0.7 + q.i * 2.1);          // adrift
    for (const q of C.pyres) if (q.shake > 0) { q.wantY = q.fall ? q.wantY : 0.07 * Math.sin(e.t * 60 + q.i); if (chance(dt * 24)) { const a = wayOf(q.i) + rand(-0.4, 0.4), r = rand(4, 11); FX.dust(hx + Math.cos(a) * r, hz + Math.sin(a) * r, 2, Y + q.y + 0.05, 3); } }
    if (e.stage === 'rise') {
      e.y = damp(e.y, Y + HIGH, 3, dt); if (t > 0.9 && !e.cut) { e.cut = true; C.whole = false; FX.shake(1.3); rumble(0.6, 0.7, 260); Audio.play('explode'); Audio.play('crumble'); for (let i = 0; i < N; i++) { const a = wayOf(i) + Math.PI / N; for (let r = 3; r < 11.6; r += 0.9) { FX.dust(hx + Math.cos(a) * r, hz + Math.sin(a) * r, 2, Y + 0.05, 3); spark(hx + Math.cos(a) * r, Y + 0.1, hz + Math.sin(a) * r, 1, 4); } } }
      if (t > 1.2 && !C.hub.fall) { const d = Math.hypot(p.x - hx, p.z - hz); if (d < 3.4 && t < 2.6) { FX.shake(0.05); } else { C.hub.fall = true; C.hub.wantY = -20; } }
      if (t > 3) round(e); return;
    }
    if (e.stage === 'look') {
      e.y = damp(e.y, Y + HIGH + 0.25 * Math.sin(e.t * 1.2), 3, dt); if (t < 1.4) return; const on = clamp01((t - 1.4) / 0.8), v = 0.4 + 0.09 * e.done; e.spin += v * dt * (e.turnSide || 1);
      const from = [e.x + BACK[0] + 0.6, e.y + BACK[1], e.z + BACK[2] + 0.6]; C.ray(3, from, [hx, Y + 1.0, hz], 0.8, 1.6, 0.8 * on, false);
      for (let n = 0; n < 3; n++) {
        const a = e.spin + (n * TAU) / 3, i = sector(hx + Math.cos(a) * 8, hz + Math.sin(a) * 8), q = C.pyres[i], blind = Finale.burns(i) || q.y < -1.2, k = on * (blind ? 0.16 : 1), c = Math.cos(a), s = Math.sin(a), y = Y + 0.55 + Math.max(-1.2, q.y); C.ray(n, [hx + c * 0.6, Y + 1.0, hz + s * 0.6], [hx + c * R1, y, hz + s * R1], 0.5, blind ? 0.5 : 1.5, k, !blind);
        if (blind || on < 1) continue; if (chance(dt * 30)) { const r = rand(R0, R1); FX.spawn(hx + c * r, Y + rand(0.1, 0.7), hz + s * r, rand(-1, 1), rand(0.5, 2.6), rand(-1, 1), rand(0.3, 0.6), rand(0.06, 0.12), 1, 0, Y, GAZE.hot, GAZE.mid); }
        const dx = p.x - hx, dz = p.z - hz, u = dx * c + dz * s, w = Math.abs(dz * c - dx * s); if (u > R0 - 0.5 && u < R1 + 0.6 && w < 0.62) hurtPlayerCircle(p.x, p.z, 1, 13 * e.dmgMul, { y: Y, ground: true, height: 0.95, kb: 7, src: 'zap', fromX: p.x - (-s) * Math.sign(-s * dx + c * dz || 1), fromZ: p.z - c * Math.sign(-s * dx + c * dz || 1), attacker: e });
      }
      // one long look at whoever stands before them; a burning pyre at their back does not help here, but every step to the side does
      if ((e.stareT -= dt) < 0) { e.stareT = 7.5 - e.done; const a = Math.atan2(p.z - hz, p.x - hx), w = 1.0; e.K.rig.squash = -0.1; const x0 = hx + Math.cos(a) * 2.6, z0 = hz + Math.sin(a) * 2.6; e.tele = FX.teleLine(x0, z0, a, 9.4, 1.7, w, { y: Y }); Finale.later(w, () => { e.tele = null; if (e.stage !== 'look') return; Audio.play('zap'); FX.shake(0.4); for (let r = 0; r < 9; r += 0.7) spark(x0 + Math.cos(a) * r, Y + 0.3, z0 + Math.sin(a) * r, 3, 5); const t2 = near(); if (inRect(t2.x, t2.z, x0, z0, a, 9.4, 2.1)) hurtPlayerCircle(t2.x, t2.z, 1, 15 * e.dmgMul, { y: Y, height: 2.6, kb: 9, src: 'zap', fromX: hx, fromZ: hz, attacker: e }); }); }
      if ((e.sinkT -= dt) < 0) { e.sinkT = 6.5 - e.done; const lit = C.pyres.filter((q) => q.want).length; if (lit < 6) sinkOne(e, chance(0.6) ? sector(p.x, p.z) : Math.floor(Math.random() * N)); }
      if ((e.windT -= dt) < 0) { e.windT = 10.5 - e.done; const lit = C.pyres.filter((q) => q.want && Math.hypot(q.x - p.x, q.z - p.z) > 4); if (lit.length && lit.length < 6) { const q = lit[Math.floor(Math.random() * lit.length)]; FX.gust(q.x, Y + BOWL, q.z, Math.cos(wayOf(q.i)), 0, Math.sin(wayOf(q.i)), 2, 'gust', { dur: 0.4 }); Finale.douse(q.i); } }
      if (Finale.place.burning === N) shutIt(e); return;
    }
    if (e.stage === 'fall') {
      if (t < 0.5) { e.y = damp(e.y, Y + HIGH + 0.6, 6, dt); return; } const u = clamp01((t - 0.5) / 0.4); e.y = lerp(Y + HIGH + 0.6, Y, u * u);
      if (u >= 1) { C.hub.y = C.hub.wantY = 0; e.y = Y; e.stage = 'open'; e.stageT = 0; e.flying = false; e.grounded = true; e.untargetable = false; pound(e.x, e.z, Y, 3, { pal: 'ire' }); FX.shake(1); rumble(0.5, 0.6, 160); Audio.play('stomp'); } return;
    }
    // open: down on the disc in the middle, blind
    if (e.stage === 'open') e.pose = 'stun'; if (e.stage === 'open' && t > WINDOW) { e.stage = 'tear'; e.stageT = 0; e.pose = null; e.untargetable = true; e.flying = true; Audio.play('crumble'); FX.text(hx, Y + 2, hz, 'OFF THE MIDDLE', 'dim'); FX.teleCircle(hx, hz, 3, 1.5, { y: Y }); return; }
    if (e.stage === 'tear') { e.pose = null; e.untargetable = true; e.y = damp(e.y, Y + HIGH, 3, dt); C.hub.wantY = 0.05 * Math.sin(e.t * 60); if (t > 1.5) { C.hub.fall = true; C.hub.wantY = -20; e.turnSide = -(e.turnSide || 1); round(e); } }
  },
  animate(e, dt) {
    const W = e.wings; if (W) { const want = !e.alive || e.downT > 0 ? 0 : e.stage === 'look' || e.stage === 'rise' || e.stage === 'tear' ? 1 : 0.12; e.wide = damp(e.wide, want, want > e.wide ? 2 : 8, dt); W.open(e.wide); W.light(e.wide * (0.85 + 0.15 * Math.sin(e.t * 3))); const low = e.stage === 'open' || e.downT > 0 || !e.alive; e.back = damp(e.back ?? BACK[1], low ? 3.2 : BACK[1], 3, dt); W.at(e.x + BACK[0], e.y + e.back, e.z + BACK[2]); W.root.rotation.z = 0.08 * Math.sin(e.t * 0.8) + (low ? 0.4 : 0); }
    if (e.alive && !e.atk && e.stage !== 'open' && !(e.downT > 0)) e.pose = 'behold'; animHumanoid(e, dt);
  },
  whileDown(e) { e.y = Y; },
  onDown(e) { const C = Finale.place; e.stage = 'open'; e.stageT = 0; e.pose = null; e.flying = false; e.y = Y; C && C.dark(); },
  onUp(e) { e.stage = 'tear'; e.stageT = 0; },
  onDeath(e) { e.flying = false; FX.shake(1.2); if (!e.slain) FX.flash(0.4); G.slowmo = 1.6; spark(e.x, e.y + 2, e.z, 40, 9); if (Finale.on && Finale.boss === e) Finale.won(); },
  dispose(e) { if (e.wings) { const W = e.wings; for (const q of [W.root, W.far, W.near]) disposeTree(q); e.wings = null; } },
};
