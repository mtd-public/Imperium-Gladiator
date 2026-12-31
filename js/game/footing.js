// Footing: how firmly a foe stands. Blows of the hand wear it down, the heavy ones and the well-timed ones most of all; left
// alone for a moment it comes back. Whoever loses it staggers: for a second or two they can do nothing, every blow bites
// deeper, and a heavy one sends them flying. They stand firmer each time they get up again.
//
// And whoever has been knocked out of a blow by a light one braces: the next light one will not stop them. So nobody is
// beaten by hammering a button. A finisher stops them, a weapon swung at the right moment turns the blow, a roll goes through it.

import { G } from '../state.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { Crowd } from '../world/crowd.js';
import { rumble } from '../core/input.js';
import { punch } from '../core/gfx.js';
import { ACCENT } from '../config.js';
import { Skills, LESSON } from './skills.js';

// for: seconds of a stagger. open: what a blow is worth meanwhile, and sunder with No Mercy (skills.js). rest: how long nobody must touch them before their footing
// comes back, and back: how much of it a second. firmer: added each time, up to `most` times what it was
export const REEL = { for: 1.7, open: 1.35, sunder: 1.75, rest: 2.4, back: 0.34, firmer: 0.3, most: 1.9 };
export const BRACE = 3.2;
// how practised they are: 1 in the first rounds, 3 in the last, one more with a crown on. What they know to do follows from it
export const craft = (e) => ((G.round && G.round.tier) || 2) + (e.elite ? 1 : 0);
// how long after one of them has begun a blow the next may begin theirs
export const gap = () => { const rd = G.round, t = (rd && rd.tier) || 2; return Math.max(0.22, [0.6, 0.4, 0.26][t - 1] - 0.04 * ((rd && rd.plus) || 0)); };
// blows no weapon turns aside: what comes down from overhead, or with the whole weight of a body behind it
const CRUSH = new Set(['charge', 'slam', 'stamp', 'pounce', 'rush', 'breach', 'spin', 'leap', 'fall', 'ladle', 'hook', 'roar', 'ram', 'gore', 'dCut']);
export const crushes = (a) => !!a && (a.crush ?? CRUSH.has(a.anim));

export function stand(e, hpMul = 1) {
  const d = e.def, none = d.small || d.aside || d.nobody || (d.boss && !d.foot);
  e.footMax = none ? 0 : Math.round((d.foot || 16 + 13 * e.mass) * Math.sqrt(hpMul)); e.foot0 = e.footMax; e.footing = e.footMax;
  e.footT = 9; e.reelT = 0; e.braced = 0; e.turned = null;
}
export const steady = (e) => !(e.footMax > 0) || !e.alive || e.doomed || e.downT > 0 || e.dazeT > 0 || e.reelT > 0 || e.tamed || !!e.entering;

// w: how much of their footing it takes. True if it was the last of it
export function shake(e, w, o = {}) {
  if (steady(e) || !(w > 0) || (e.def.firm && e.def.firm(e))) return false;
  e.footT = 0; e.footing -= w;
  if (e.footing > 0) return false;
  reel(e, o.word); return true;
}
export function reel(e, word = 'STAGGERED', long = REEL.for) {
  e.footing = 0; e.reelT = long; e.braced = 0; e.riposte = 0; e.blocking = false;
  if (e.atk) e.endAttack(0.9);
  if (e.def.onReel) e.def.onReel(e, long); else e.stunT = e.stunned = Math.max(e.stunT, long);
  const y = e.y + e.height;
  FX.text(e.x, y + 1.1, e.z, word, 'word'); FX.ring(e.x, e.z, 0.4, e.r + 1.7, 0.3, { y: e.y }); FX.star(e.x, e.y + e.height * 0.6, e.z, 1 + e.r * 0.7, 'gold', { dur: 0.14, points: 9 });
  FX.dust(e.x, e.z, 6, e.y + 0.1, 3); FX.light(e.x, e.y + 1.2, e.z, { color: ACCENT.gold.core, r: 5, power: 1.8, dur: 0.22 });
  FX.hitstop(0.075); FX.shake(0.32); punch(0.05); rumble(0.7, 0.5, 120); G.slowmo = Math.max(G.slowmo, 0.14);
  Audio.play('stagger'); Crowd.cheer(0.22);
  const p = G.player; if (p) { p.addUlt(4); Skills.gain(LESSON.reel); p.teach('reel', 'attack', 'They stagger: everything hurts them more'); }
  if (G.round) G.round.perf.staggers = (G.round.perf.staggers || 0) + 1;
}
// once a frame
export function tickFooting(e, dt) {
  e.braced -= dt;
  if (!(e.footMax > 0)) return;
  if (e.reelT > 0) {
    e.reelT -= dt;
    if (e.reelT <= 0) { e.footMax = Math.min(e.foot0 * REEL.most, e.footMax + e.foot0 * REEL.firmer); e.footing = e.footMax; e.footT = 9; }
  } else if ((e.footT += dt) > REEL.rest && e.footing < e.footMax) e.footing = Math.min(e.footMax, e.footing + e.footMax * REEL.back * dt);
}
