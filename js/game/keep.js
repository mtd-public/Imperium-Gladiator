// The one who is under the arena, a champion or a newcomer who went straight down (fresh): kept in this browser, so that
// whoever closes the page in the Blind or in the Gyre finds them there again. Gone for good once they climb back into the pit, or walk out into the desert.

import { G } from '../state.js';
import { WEAPONS, GRENADES, epicOf, makeWeapon } from '../items/weapons.js';
import { TRACKS, BOONS } from './upgrades.js';

const KEY = 'imperium-gladiator.champion.v1';
const num = (v, most = 1e9) => (Number.isFinite(v) && v > 0 ? Math.min(most, Math.floor(v)) : 0);
let held;                              // what is in storage, read once

export const Keep = {
  get d() {
    if (held !== undefined) return held;
    held = null;
    try {
      const r = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (r && r.v === 1 && Number.isFinite(r.seed)) {
        const w = r.weapon && (WEAPONS[r.weapon.type] || epicOf(r.weapon.epic)) && r.weapon.type !== 'fists' ? r.weapon : null;
        held = {
          seed: r.seed | 0, plus: num(r.plus, 999), credits: num(r.credits), earned: num(r.earned), rests: num(r.rests), hp: num(r.hp), ult: num(r.ult, 100), laurels: num(r.laurels), oath: !!r.oath, fresh: !!r.fresh, exo: num(r.exo), boots: num(r.boots, 99), at: r.at === 'gyre' ? 'gyre' : 'blind',
          levels: Object.fromEntries(TRACKS.map((t) => [t.id, num(r.levels && r.levels[t.id], t.max)])), boons: (Array.isArray(r.boons) ? r.boons : []).filter((id) => BOONS.some((b) => b.id === id)).slice(0, 2000),
          epics: (Array.isArray(r.epics) ? r.epics : []).filter(epicOf), stats: Object.fromEntries(['kills', 'executions', 'dealt', 'taken', 'time', 'mounts', 'deflects'].map((k) => [k, num(r.stats && r.stats[k])])),
          weapon: w && (!WEAPONS[w.type].pair || epicOf(w.epic)) && { type: w.type, epic: epicOf(w.epic) && epicOf(w.epic).type === w.type ? w.epic : null, dur: num(w.dur), ammo: num(w.ammo) }, bag: r.bag && GRENADES[r.bag.type] && num(r.bag.count, 99) ? { type: r.bag.type, count: num(r.bag.count, 99) } : null,
          arm: r.arm && WEAPONS[r.arm.type] && r.arm.type !== 'fists' ? { type: r.arm.type, epic: epicOf(r.arm.epic) && epicOf(r.arm.epic).type === r.arm.type ? r.arm.epic : null } : null,
          lost: r.lost && Number.isFinite(r.lost.x) && Number.isFinite(r.lost.z) && num(r.lost.n) ? { x: r.lost.x, z: r.lost.z, n: num(r.lost.n) } : null,
        };
      }
    } catch (e) { held = null; }
    return held;
  },
  save(at = 'blind') {
    const run = G.run, p = G.player, w = p.weapon; if (!run) return;
    held = {
      v: 1, at, seed: run.seed, plus: run.plus, credits: run.credits, earned: run.earned, rests: run.rests || 0, hp: Math.max(1, Math.round(p.hp)), ult: Math.round(p.wrath ? 0 : p.ult), laurels: run.laurels, oath: !!p.oathUsed, fresh: !!run.fresh, exo: p.exo ? Math.ceil(p.exo.plate) : 0, boots: p.boots ? p.boots.left : 0,
      levels: { ...run.levels }, boons: [...run.boons], epics: [...run.epics], stats: { ...run.stats }, weapon: w ? { type: w.type, epic: w.epic ? w.epic.id : null, dur: w.dur || 0, ammo: w.ammo || 0 } : null, bag: p.bag ? { ...p.bag } : null, arm: run.arm || null, lost: run.lost || null,
    };
    try { localStorage.setItem(KEY, JSON.stringify(held)); } catch (e) { /* storage unavailable: they are there for this visit only */ }
  },
  drop() { held = null; try { localStorage.removeItem(KEY); } catch (e) { /* nothing to remove */ } },
  // hands the gladiator everything back. The run itself (its rounds, its pay) is Game's to rebuild first.
  dress(run, p) {
    const c = held; if (!c) return;
    for (const t of TRACKS) for (let k = 0; k < c.levels[t.id]; k++) { run.levels[t.id]++; t.apply(p); }
    for (const id of c.boons) { const b = BOONS.find((q) => q.id === id); b.apply(p); run.boons.push(b.id); run.boonNames.push(b.name); }
    Object.assign(run, { credits: c.credits, earned: c.earned, epics: [...c.epics], rests: c.rests, laurels: c.laurels, stats: { ...run.stats, ...c.stats }, lost: c.lost, arm: c.arm, fresh: c.fresh });
    p.recalc(); p.hp = Math.min(p.maxHp, Math.max(1, c.hp)); p.ult = c.ult; p.ultT = 0; p.oathUsed = c.oath; p.bag = c.bag ? { ...c.bag } : null;
    const w = c.weapon ? makeWeapon(c.weapon.type, 1, c.weapon.epic) : null; p.weapon = w;
    if (w) { p.tune(w); if (w.maxDur) w.dur = Math.max(1, Math.min(w.maxDur, c.weapon.dur)); if (w.maxAmmo) w.ammo = Math.max(1, Math.min(w.maxAmmo, c.weapon.ammo)); }
    if (c.exo) { p.wearExo(); if (p.exo) p.exo.plate = Math.min(p.exo.max, c.exo); p.dressExo(); }
    if (c.boots) { p.wearBoots(true); p.boots.left = Math.min(p.boots.max, c.boots); }
    p.setHeld(); p.stamina = p.maxStamina;
  },
};
