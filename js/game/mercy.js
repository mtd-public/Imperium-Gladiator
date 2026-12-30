// Whoever falls in the pit is not always finished. Twice in a run (once more for every ten rounds won) the crowd will have them
// back on their feet for the same round: whole again, with what they carried when they walked in, and against foes who are a little
// slower to kill and to be killed by each time. Under the arena there are camps instead (descent.js).

import { G } from '../state.js';
import { makeWeapon } from '../items/weapons.js';

const TIMES = 2, EASE = 0.11;

export const Mercy = {
  // a round begins: what they walked in with
  mark(run, p) {
    const m = run.mercy || (run.mercy = { left: TIMES, round: 0, fell: 0, plus: run.plus }), w = p.weapon;
    if (run.plus > m.plus) { m.left += run.plus - m.plus; m.plus = run.plus; }
    if (m.round === run.round) return;                          // the same one again: it is still what they first walked in with
    m.round = run.round; m.fell = 0;
    m.had = {
      weapon: w ? { type: w.type, epic: w.epic ? w.epic.id : null, dur: w.dur || 0, ammo: w.ammo || 0 } : null, bag: p.bag ? { ...p.bag } : null,
      exo: p.exo ? p.exo.plate : 0, boots: p.boots ? p.boots.left : 0, ult: p.ult, oath: !!p.oathUsed, credits: run.credits, earned: run.earned, stats: { ...run.stats },
    };
  },
  get left() { return (G.run && G.run.mercy && G.run.mercy.left) || 0; },
  // how much of their strength the foes of this round still have
  get ease() { const m = G.run && G.run.mercy; return m && m.round === G.run.round ? Math.max(0.7, 1 - EASE * m.fell) : 1; },
  // back on their feet
  use(run, p) {
    const m = run.mercy, h = m.had, time = run.stats.time; m.left--; m.fell++;
    Object.assign(run, { credits: h.credits, earned: h.earned }); run.stats = { ...h.stats, time };
    p.exo = null; p.boots = null; p.weapon = null; p.bag = h.bag ? { ...h.bag } : null; p.surge = { fury: 0, haste: 0 }; p.shell = 0;
    p.ult = Math.max(h.ult, 50); p.ultT = 0; p.oathUsed = h.oath;
    const w = h.weapon && makeWeapon(h.weapon.type, 1, h.weapon.epic); p.weapon = w || null;
    if (w) { p.tune(w); if (w.maxDur) w.dur = Math.max(1, Math.min(w.maxDur, h.weapon.dur)); if (w.maxAmmo) w.ammo = Math.max(1, Math.min(w.maxAmmo, h.weapon.ammo)); }
    if (h.exo) { p.wearExo(); if (p.exo) p.exo.plate = Math.min(p.exo.max, h.exo); }
    p.dressExo(); if (h.boots) { p.wearBoots(true); p.boots.left = Math.min(p.boots.max, h.boots); } else p.rig.setBoots(null);
    p.recalc(); p.hp = p.maxHp; p.setHeld();
  },
};

// what is worth knowing about whatever it was: shown to whoever has just fallen to it
export function lesson(p) {
  const s = p.slain || {}, c = p.cause;
  if (s.crush) return 'Red light on a weapon, or on a beast: nothing turns that blow. Roll through it, late.';
  if (c === 'melee') return 'White light runs along a weapon just before it lands. Strike at that moment to parry it, or roll through it.';
  if (c === 'shot') return 'A sword or a dagger, swung just as a bolt arrives, sends it back. Or keep somebody between you and the gun.';
  return { lava: 'The stones sink one at a time, and the next one lights up first.', gas: 'Gas lies low. Anything you can climb is above it.', fell: 'A roll carries further than a jump, and both together further still.', fire: 'Fire burns out by itself. Roll through it, never along it.', spikes: 'The floor shows where they will come up. Roll across just after they have.', saw: 'They keep to their grooves: cross behind one, not ahead of it.', bombard: 'Watch the marks on the floor, not the sky, and keep moving.', shockwave: 'Jump as the ring reaches you.', blast: 'A grenade is thrown at where you are. Be somewhere else before it stops rolling.' }[c] || '';
}
