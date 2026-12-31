// What outlives a run: laurels and the permanent upgrades they buy, the weapons claimed from the
// fallen, and the gladiator's record. Kept in this browser and saved the moment anything changes,
// so nothing won is lost to a death, a crash or a closed tab.

import { WEAPONS, EPICS, epicOf } from '../items/weapons.js';

const KEY = 'imperium-gladiator.profile.v1';

// Every weapon a run can begin with. One with a holder must first be claimed: fell a rival who
// carries it, then take it from where they fell.
export const ARMS = [
  { id: 'fists', note: 'No reach, no wear. Foes go reeling.' },
  { id: 'dagger', note: 'Very quick. Double damage from behind. Hold to throw it.' },
  { id: 'sword', holder: 'Shieldbearer', note: 'A wide, even cut. Good at everything.' },
  { id: 'spear', holder: 'Javelineer', note: 'Sweeps wide, thrusts far. Hold to throw it; fetch it back.' },
  { id: 'axe', holder: 'Executioner', note: 'Slow and enormous. Breaks any guard.' },
  { id: 'laser', holder: 'Gunner', note: 'Rapid bolts of light. Hurl it when the clip runs dry.' },
  { id: 'boltgun', holder: 'Breacher', note: 'A few heavy bolts that punch straight through.' },
];
const GIVEN = ['fists', 'dagger'];

// The store: bought with laurels, kept for good. apply(p, n, run) is called at the start of every run.
export const STORE = [
  { id: 'body', name: 'Hardened Body', unit: '+10 maximum vitae', max: 5, base: 8, step: 6, now: (n) => `+${n * 10}`, apply(p, n) { p.mods.hp += 10 * n; } },
  { id: 'lungs', name: 'Deep Lungs', unit: '+15 stamina, recovers 5% faster', max: 4, base: 8, step: 6, now: (n) => `+${n * 15}`, apply(p, n) { p.mods.stamina += 15 * n; p.mods.staminaRegen *= 1.05 ** n; } },
  { id: 'edge', name: 'Honed Edge', unit: '+6% damage with everything', max: 5, base: 10, step: 7, now: (n) => `+${n * 6}%`, apply(p, n) { p.mods.power += 0.06 * n; } },
  { id: 'armour', name: 'Own Armour', unit: 'Begin a run with one more piece of armour on', max: 3, base: 14, step: 12, now: (n) => `${n}`, start: 'armor' },
  { id: 'temper', name: 'Tempered Steel', unit: 'Weapons last 12% longer, clips hold 12% more', max: 4, base: 8, step: 6, now: (n) => `+${n * 12}%`, apply(p, n) { p.mods.dura += 0.12 * n; } },
  { id: 'purse', name: "Patron's Purse", unit: 'Begin a run with 40 more credits', max: 4, base: 8, step: 6, now: (n) => `+${n * 40}`, apply(p, n, run) { run.credits += 40 * n; } },
  { id: 'satchel', name: 'Smuggled Satchel', unit: 'Begin a run with a bag of timed grenades', max: 3, base: 12, step: 10, now: (n) => `${n + 1}`, apply(p, n) { p.bag = { type: 'frag', count: n + 1 }; } },
  { id: 'fury', name: 'Banked Fury', unit: 'Begin a run with 30% more Wrath', max: 2, base: 12, step: 10, now: (n) => `+${n * 30}%`, apply(p, n) { p.ult = 30 * n; } },
  { id: 'favour', name: 'Favour of the Eye', unit: 'Choose each boon from four, not three', max: 1, base: 40, step: 0, apply(p, n, run) { run.boonChoices = 3 + n; } },
  { id: 'oath', name: 'Oath of Return', unit: 'Once per run, rise from a killing blow', max: 1, base: 60, step: 0, apply(p, n) { p.mods.oath = n; } },
];
export const storeCost = (s, level) => s.base + s.step * level;

// What the caskets of the Gyre hold besides weapons (descent.js): each is worn from then on, in every run, and every turn
// round the Gyre lays another one there.
export const RELICS = [
  { id: 'heron', name: 'Heron Bone', unit: 'Move 3% faster', now: (n) => `${n * 3}% faster`, apply(p, n) { p.mods.speed *= 1 + 0.03 * n; } },
  { id: 'nail', name: "The Sleeper's Nail", unit: 'Every kill mends 1 vitae more', now: (n) => `+${n} a kill`, apply(p, n) { p.mods.lifesteal += n; } },
  { id: 'ember', name: 'Cold Ember', unit: 'Blasts reach 8% wider, and every bag holds 1 more grenade', now: (n) => `+${n * 8}%, +${n}`, apply(p, n) { p.mods.blast *= 1 + 0.08 * n; p.mods.grenadeBonus += n; } },
  { id: 'gland', name: 'Amber Gland', unit: 'Wrath builds 8% faster', now: (n) => `+${n * 8}%`, apply(p, n) { p.mods.ultGain *= 1 + 0.08 * n; } },
  { id: 'unborn', name: 'The Unborn', unit: 'Wounded beasts stay dazed 12% longer, and are 12% tougher under the saddle', now: (n) => `+${n * 12}%`, apply(p, n) { p.mods.beast *= 1 + 0.12 * n; } },
  { id: 'glass', name: 'Glass Lung', unit: 'Poison, fire and lava harm you 10% less', now: (n) => `${Math.round((1 - 0.9 ** n) * 100)}% less`, apply(p, n) { p.mods.breath *= 0.9 ** n; } },
  { id: 'caul', name: 'The Caul', unit: 'Blows throw you back 8% less far, and stamina recovers 5% faster', now: (n) => `${Math.round((1 - 0.92 ** n) * 100)}% less, +${n * 5}%`, apply(p, n) { p.mods.firm *= 0.92 ** n; p.mods.staminaRegen += 0.05 * n; } },
  { id: 'whistle', name: 'Bone Whistle', unit: 'Beasts you ride tire 10% slower, and hit 6% harder', now: (n) => `${Math.round((1 - 0.9 ** n) * 100)}% slower, +${n * 6}%`, apply(p, n) { p.mods.tire *= 0.9 ** n; p.mods.whip += 0.06 * n; } },
  { id: 'tear', name: 'Tear of the Eye', unit: 'Take 4% less damage', now: (n) => `${Math.round((1 - 0.96 ** n) * 100)}% less`, apply(p, n) { p.mods.armor *= 0.96 ** n; } },
  { id: 'thumb', name: 'Thumb on the Scales', unit: 'Earn 5% more credits', now: (n) => `+${n * 5}%`, apply(p, n) { p.mods.credits *= 1 + 0.05 * n; } },
  { id: 'lamp', name: "The Dreamer's Lamp", unit: '+6 maximum stamina', now: (n) => `+${n * 6}`, apply(p, n) { p.mods.stamina += 6 * n; } },
  { id: 'still', name: 'The Still', unit: 'Worm Dust takes hold 15% more slowly, and +5 maximum vitae', now: (n) => `${Math.round((1 - 0.85 ** n) * 100)}% slower, +${n * 5}`, apply(p, n) { p.mods.dust *= 0.85 ** n; p.mods.hp += 5 * n; } },
  { id: 'crown', name: 'The First Crown', unit: '+10 maximum vitae, and +4% damage with everything', now: (n) => `+${n * 10}, +${n * 4}%`, apply(p, n) { p.mods.hp += 10 * n; p.mods.power += 0.04 * n; } },
];
// The seven who hold the seven levels of the Gyre (GUARDIANS in gyreposts.js), in the order in which their pyres stand over the arena
// from left to right (world/titleview.js). Whoever beats one of them lights it, and it burns for good.
export const PYRES = ['night', 'founder', 'matriarch', 'high', 'victor', 'young', 'master'];
export const RELIC_MAX = 9;                     // what is found after that is worth laurels
export const relicOf = (id) => RELICS.find((r) => r.id === id);

// How far the Gyre is known. turn: how often its last gate has been passed. fire: the camp to come back to. The four lists are of this turn.
const unwound = (turn = 0, best = 0) => ({ turn, best: Math.max(turn, best), seen: false, fire: '', lit: [], open: [], taken: [], slain: [] });
const blank = () => ({ laurels: 0, won: 0, weapon: 'fists', epic: '', claimed: [], fresh: [], store: {}, runs: 0, wins: 0, relics: {}, rack: [], gyre: unwound(), pyres: [], shown: [], crowned: 0, skills: [], points: 0, xp: 0 });
const num = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

export const Profile = {
  d: blank(),
  // whatever is in storage is treated as a suggestion: unknown weapons and impossible levels are dropped
  load() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { raw = null; }
    const d = blank();
    if (raw && typeof raw === 'object') {
      for (const k of ['laurels', 'won', 'runs', 'wins']) d[k] = num(raw[k]);
      const known = (a) => (Array.isArray(a) ? a.filter((id, i) => WEAPONS[id] && ARMS.some((q) => q.id === id) && a.indexOf(id) === i) : []);
      d.claimed = known(raw.claimed); d.fresh = known(raw.fresh);
      for (const s of STORE) { const n = Math.min(s.max, num(raw.store && raw.store[s.id])); if (n) d.store[s.id] = n; }
      this.d = d;
      if (this.has(raw.weapon)) d.weapon = raw.weapon;
      for (const r of RELICS) { const n = Math.min(RELIC_MAX, num(raw.relics && raw.relics[r.id])); if (n) d.relics[r.id] = n; }
      if (Array.isArray(raw.rack)) d.rack = EPICS.map((e) => e.id).filter((id) => raw.rack.includes(id));
      if (d.rack.includes(raw.epic)) d.epic = raw.epic;
      const g = raw.gyre, ids = (a) => (Array.isArray(a) ? [...new Set(a.filter((q) => typeof q === 'string' && q.length < 24))].slice(0, 40) : []);
      if (g && typeof g === 'object') { d.gyre = unwound(num(g.turn), num(g.best)); d.gyre.seen = !!g.seen; for (const k of ['lit', 'open', 'taken', 'slain']) d.gyre[k] = ids(g[k]); if (d.gyre.lit.includes(g.fire)) d.gyre.fire = g.fire; }
      // pyres. From before there were any: whoever lies slain in this turn has lit theirs, and nobody has ever come round to a second
      // turn but past these two. (best, not turn: that one goes back when the Gyre is begun anew)
      const seven = (a) => PYRES.filter((id) => Array.isArray(a) && a.includes(id));
      d.pyres = Array.isArray(raw.pyres) ? seven(raw.pyres) : seven([...d.gyre.slain, ...(d.gyre.best > 0 ? ['matriarch', 'victor'] : [])]);
      // skills (skills.js). Whoever has fought since before there were any is not a beginner: some points for what they have done
      d.skills = ids(raw.skills); d.xp = num(raw.xp);
      d.points = raw.points === undefined ? Math.min(12, d.wins * 3 + Math.floor(d.runs / 2) + d.pyres.length) : Math.min(999, num(raw.points));
      d.shown = seven(raw.shown).filter((id) => d.pyres.includes(id)); d.crowned = num(raw.crowned);
    }
    this.d = d;
    return this;
  },
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.d)); } catch (e) { /* storage unavailable: progress lasts for this visit */ } },
  erase() { this.d = blank(); this.save(); },

  // ---- weapons ----
  has(id) { return GIVEN.includes(id) || this.d.claimed.includes(id); },
  get armsKnown() { return ARMS.filter((a) => this.has(a.id)).length; },
  claim(id) {
    if (this.has(id) || !ARMS.some((a) => a.id === id)) return false;
    this.d.claimed.push(id); this.d.fresh.push(id); this.save();
    return true;
  },
  choose(id) {
    if (this.d.rack.includes(id)) { this.d.epic = id; this.save(); return true; }           // one from the rack in the Blind
    if (!this.has(id)) return false; this.d.weapon = id; this.d.epic = ''; this.save(); return true;
  },
  // what the next run begins with
  get first() { const e = this.d.epic && epicOf(this.d.epic); return e ? [e.type, e.id] : [this.d.weapon, null]; },
  // ---- what the Gyre gives ----
  hang(id) { if (!epicOf(id) || this.d.rack.includes(id)) return false; this.d.rack.push(id); this.save(); return true; },
  relic(id) { return this.d.relics[id] || 0; },
  find(id) { if (this.relic(id) >= RELIC_MAX) return false; this.d.relics[id] = this.relic(id) + 1; this.save(); return true; },
  // ---- the seven pyres ----
  // true if it was dark until now
  light(id) { if (!PYRES.includes(id) || this.d.pyres.includes(id)) return false; this.d.pyres = PYRES.filter((q) => q === id || this.d.pyres.includes(q)); this.save(); return true; },
  burns(id) { return this.d.pyres.includes(id); },
  get ablaze() { return this.d.pyres.length >= PYRES.length; },
  // the title has shown it going up: it does so once
  showed(id) { if (this.d.shown.includes(id)) return; this.d.shown.push(id); this.save(); },
  // has anything been done down there, in this turn or in one before?
  get begun() { const g = this.d.gyre; return g.turn > 0 || ['lit', 'open', 'taken', 'slain'].some((k) => g[k].length > 0); },
  // the First Turn once more, as on the first day. What the Gyre has given stays given
  unwind() { this.d.gyre = unwound(0, this.d.gyre.best); this.save(); },
  nextTurn() { const g = this.d.gyre; this.d.gyre = unwound(g.turn + 1, g.best); this.d.gyre.seen = true; this.save(); },
  seen() { if (this.d.fresh.length) { this.d.fresh = []; this.save(); } },

  // ---- laurels and the store ----
  award(n) { this.d.laurels += n; this.d.won += n; this.save(); },
  level(id) { return this.d.store[id] || 0; },
  buy(id) {
    const s = STORE.find((q) => q.id === id), lv = this.level(id);
    if (!s || lv >= s.max || this.d.laurels < storeCost(s, lv)) return false;
    this.d.laurels -= storeCost(s, lv); this.d.store[id] = lv + 1; this.save();
    return true;
  },
  // every permanent upgrade that is a plain bonus; ones that begin a run upgrade (start) are handled by the game
  apply(p, run) {
    for (const s of STORE) { const n = this.level(s.id); if (n && s.apply) s.apply(p, n, run); }
    for (const r of RELICS) { const n = this.relic(r.id); if (n) r.apply(p, n); }
  },
};

// Laurels for a round survived: a wage, a bonus for the grade, a crown for the boss.
export const laurelsFor = (grade, boss) => 2 + ({ S: 3, A: 2, B: 1 }[grade] || 0) + (boss ? 15 : 0);
export const CLAIM_LAURELS = 4;
