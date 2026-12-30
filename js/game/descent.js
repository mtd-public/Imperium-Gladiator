// The Gyre: under the hall of the victors there is another way down (world/gyremap.js, world/gyre.js). One place, always the
// same, in which everyone stands where they stood before (gyreposts.js); at its end a gate that leads round to its beginning,
// where all of them are stronger. Whoever goes there may come up again whenever they like.
//
// Camps are what the gladiator holds on to. One that has been set up heals, mends and refills, takes credits for upgrades,
// and is where they wake if they fall. But whoever has been slain rises again as well, all but the guardians. A fall costs
// the credits earned since the last rest: they lie where it happened, until they are fetched, or until the next fall.
//
// The fight itself is the pit's own. What differs is told to it through Terrain.deep (walls, falls, the way to somebody) and
// through a round that never ends (makeStub).

import { Shoulder } from './shoulder.js';
import { FoeBars } from '../ui/foebars.js';
import { G } from '../state.js';
import { CAM, ACCENT, FUMES } from '../config.js';
import { gfx, cam, setMood, setDim, updateLights, updateCamera, clampPan, screenToWorldDir } from '../core/gfx.js';
import { Input, resetGameplayInput, rumble } from '../core/input.js';
import { angDamp, angDiff, clamp, clamp01, damp, rand, smooth } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { Lights } from '../core/sprites.js';
import { Terrain } from '../world/terrain.js';
import { Crowd } from '../world/crowd.js';
import { Scars } from '../world/scars.js';
import { Shade } from '../world/shade.js';
import { Props } from '../world/props.js';
import * as Map from '../world/gyremap.js';
import { Gyre } from '../world/gyre.js';
import { HUES } from '../world/fumes.js';
import { LIFT_R } from '../world/gyrethings.js';
import { HOIST_R } from '../world/spire.js';
import { UI } from '../ui/ui.js';
import { GRENADES, makeWeapon, epicOf } from '../items/weapons.js';
import { spawnEnemy, updateEnemies, clearEnemies, crown } from './enemy.js';
import { armEpic } from './gladiators.js';
import { hatch } from './scarabs.js';
import { drips } from './blight.js';
import { separate } from './combat.js';
import { updateProjectiles, clearProjectiles, updateGrenades, clearGrenades, FirePools, Pickups, Stuck, dropLoot } from './items.js';
import { Hazards, spikes, mouth, flameBars, saw } from './hazards.js';
import { AimLine } from './aim.js';
import { Epic } from './epic.js';
import { Plate } from './execute.js';
import { Profile, relicOf, RELIC_MAX, PYRES } from './progress.js';
import { Keep } from './keep.js';
import { High } from './haze.js';
import { Finale } from './crown.js';
import { POSTS, GUARDIANS, TRAPS, HOLDS, VIALS, CLIPS, STUFF, might as mightAt, turnName } from './gyreposts.js';

const NEAR = 33, FAR = 43;             // how close somebody has to come for a post to be manned, and how far away it is given up
const KEY = 'tannerskey';               // stands in the list of what has been taken, once it has been
const LIFT = Map.byId.landing.D, UP = { x: -Math.SQRT1_2, z: -Math.SQRT1_2 };
const SWORD = [13.1, 6.1];              // beside the bones in the Court
const SHOOTS = new Set(['gunner', 'breacher', 'firebrand', 'spearman', 'rider', 'censer']), SHORES = ['shore1', 'shore2'].map((id) => Map.byId[id]);

let game = null, p = null, B = null, S = null;            // S: this visit
const gy = () => Profile.d.gyre;
const numeral = (n) => ['None', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'][n];
const might = (area, turn) => mightAt(area, turn, !!G.run.fresh);
const has = (list, id) => gy()[list].includes(id);
const note = (list, id) => { if (!has(list, id)) gy()[list].push(id); };
const fireOf = (id) => B.fires.find((f) => f.id === id);
const beside = (f) => [f.x + 1.62, f.z + 1.62];

export const Descent = {
  get on() { return !!S; },
  get phase() { return S ? S.phase : null; },
  get calm() { return !!S && S.phase === 'play' && !(S.hush > 0); },        // a moment that may be stopped
  get beset() { return !!S && (!!S.ring || G.enemies.some((e) => e.alive && !e.asleep && !e.tamed && !e.gift && Math.abs(e.y - p.y) < 3 && Math.hypot(e.x - p.x, e.z - p.z) < 13)); },
  get place() { return S ? S.where : ''; },
  // What will be needed, made while there is time for it
  make() { B = Gyre.make(); },
  prepare: () => Gyre.prepare(),

  // how: 'lift' (down the chains from the Blind) or 'fire' (a champion taken up again where they rested)
  enter(controller, how = 'lift') {
    game = controller; p = G.player; this.make(); Map.draw();
    const g = gy(), first = !g.seen;
    S = { phase: 'play', t: 0, men: [], guards: {}, traps: [], area: -1, where: '', floor: null, hush: 0.3, ring: null, bank: G.run.credits, lead: 0, y: 0, light: 0, wake: 0, scene: null, first, soft: 0, stand: null, hue: 'green' };
    g.seen = true; if (g.fire && !has('lit', g.fire)) g.fire = '';
    Terrain.hall = Map.groundAt; Terrain.deep = this; Lights.below = true; Crowd.calm(); Crowd.away = true;
    Gyre.enter(new Set([p.root, p.aura])); gfx.lampK = 0.4; gfx.dim = 0; setDim(0.66);
    Audio.below = 2; document.body.dataset.deep = '1';
    G.round = this.stub(); G.deep = { name: 'The Gyre', get turn() { return turnName(gy().turn); }, get busy() { return S.phase !== 'play'; }, get dust() { return High.k; },
      get scene() { return S.phase; }, get area() { return Map.AREAS[S.area]?.id; }, get last() { return S.ring === 'crown' ? Finale.part : 0; } };          // for the music
    this.dressGates(true); p.root.visible = true; p.setHeld();
    game.setState('play'); UI.showHud(true);
    const f = how === 'fire' && g.fire ? fireOf(g.fire) : null;
    if (f) { const [x, z] = beside(f); p.place(x, z); p.facing = Math.atan2(f.z - z, f.x - x); this.mend(f); }
    else { p.place(0, 0); p.facing = 0.4; S.phase = 'down'; p.y = Map.byId.landing.y + 13; B.lift.position.y = p.y - 0.13; Audio.play('gate'); }
    this.lay(); this.shot(1, true); this.save();
  },
  // Everything of the Gyre is put away. Safe to call at any time.
  leave() {
    if (!S) return;
    if (p.mount) { const m = p.mount; p.mount = null; m.dispose(); }
    this.wipe(); this.dressGates(true); B.lift.position.y = Map.byId.landing.y;
    Gyre.leave(); High.told = {}; setMood('plain'); gfx.lampK = 1; gfx.dim = 0; Map.shutGates.clear(); Scars.clear();
    Terrain.hall = Terrain.deep = null; Lights.below = false; Crowd.away = false; Audio.below = 0; delete document.body.dataset.deep; document.body.classList.remove('mending');
    p.rig.anim.look = 0; p.rig.anim.ease = false; G.round = null; G.deep = null; S = null; UI.fade(false); UI.hideBanner();
  },
  save() { Profile.save(); Keep.save('gyre'); },

  // ================================================================ the round that does not end
  stub() {
    const m = might(0, gy().turn);
    return {
      i: Math.round(m.i), def: { name: 'The Gyre', sub: '' }, t: 0, objective: '', boss: null, bar: null, tokens: 2 + Math.min(2, gy().turn), done: false, hpMul: m.hp, dmgMul: m.dmg, hazardMul: 1, trapMul: 1 + 0.35 * gy().turn, zoom: CAM.play,
      start: [0, 0], ends: [], ended: true, gateT: [], pending: [], perf: { taken: 0, dodges: 0, deflects: 0, flair: 0, kills: 0, streak: 0, earned: 0 }, par: 0,
      wake: (e) => this.wake(e), onKill: (e, o) => this.slain(e, o), onDamage: (e) => this.struck(e), onTame: (e) => { if (e.guard) this.beaten(e, true); else if (e.man) e.man.dead = true; },
    };
  },

  // ================================================================ who and what is there
  wipe() {
    Stuck.clear(); clearEnemies(); clearProjectiles(); Epic.clear(); clearGrenades(); AimLine.clear(); FirePools.clear(); Pickups.clear(); Hazards.clear(); Props.clear(); FX.reset(); Plate.clear();
    Finale.end(); High.reset(S.mood); if (S.mood) setMood(S.mood, 0); Gyre.caps.still(); Gyre.moat.set(0, 12.4); p.exec = null; G.hitstop = G.slowmo = 0; S.men = []; S.guards = {}; S.traps = []; S.ring = null; if (G.round) G.round.boss = null;
  },
  // everybody at their posts again
  lay() {
    this.wipe();
    const g = gy(), turn = g.turn; S.hue = HUES[Math.floor(Math.random() * HUES.length)]; Terrain.hue = S.hue; Gyre.hue(S.hue);            // the Blight's poison has one colour, until the next rest
    for (const q of POSTS) {
      if (q.turn > turn) continue;
      const F = Map.floorAt(q.x, q.z), n = q.n || 1;
      for (let k = 0; k < n; k++) { const a = (k / n) * 6.283 + q.id, r = n > 1 ? Math.min(1.05, F && F.D ? F.D[2] - 0.75 : 1.05) : 0; S.men.push({ q, x: q.x + Math.cos(a) * r, z: q.z + Math.sin(a) * r, area: F ? F.area : 0, e: null, dead: false, t: Math.random() * 0.3, far: 0 }); }
    }
    for (const id in GUARDIANS) if (!has('slain', id)) S.guards[id] = { id, D: GUARDIANS[id], e: null, dead: false, brood: 0 };
    for (const q of TRAPS) if ((q.turn || 0) <= turn && turn < (q.till ?? 1e9)) S.traps.push({ q, h: null, t: 0, i: 0 });
    for (const [k, x, z, s] of STUFF) Props.add(k, x, z, s, (x * 7.3 + z * 3.1) % 6.283);
    Gyre.pods.fill(!has('slain', 'young'));
    const lie = (kind, [x, z]) => { Pickups.spawn(kind, x, z, {}, { life: 1e9 }); };
    for (const at of VIALS) lie('vial', at); for (const at of CLIPS) lie('clip', at);
    if (G.run.fresh && !p.weapon && !G.run.arm) Pickups.spawn('weapon', ...SWORD, { weapon: makeWeapon('sword') }, { life: 1e9 });        // for bare fists: it lies with whoever had it last
    const L = G.run.lost; if (L) Pickups.spawn('credit', L.x, L.z, { n: L.n, lost: true }, { life: 1e9 });
    this.dressGates(true);
  },
  man(M) {
    const q = M.q, m = might(M.area, gy().turn), o = { silent: true, hpMul: m.hp * (q.hp || 1), dmgMul: m.dmg * (q.dmg || 1), speedMul: 1 + 0.015 * Map.AREAS[M.area].rank + 0.03 * Math.min(6, gy().turn), size: q.elite ? 1.16 : 1, saddled: !!q.gift };
    const e = M.e = spawnEnemy(q.type, M.x, M.z, o); e.man = M; e.post = { face: q.face }; e.facing = q.face; e.asleep = !q.gift; if (q.type === 'shark') e.within = Map.floorAt(M.x, M.z); if (q.gift) Object.assign(e, { gift: true, untargetable: true, wasDazed: true, mountable: true, dazeT: 1e9 }); e.sync(0);
    if (q.elite) { crown(e); e.bounty = 24; armEpic(e); e.title = q.title; } if (q.key) e.key = true;
  },
  stand(H) {
    const D = H.D, a = Map.floorAt(D.x, D.z).area, m = might(a, gy().turn);
    const e = H.e = spawnEnemy(D.type, D.x, D.z, { silent: true, hpMul: m.hp * D.hp, dmgMul: m.dmg * D.dmg, speedMul: D.speed, size: D.size });
    e.guard = H.id; e.title = D.name; e.bounty = D.pay; e.post = { face: (D.face * Math.PI) / 180 }; e.facing = e.post.face; e.asleep = true;
    if (!D.bare) { crown(e); if (D.arms && e.rig) { armEpic(e, epicOf(D.arms[gy().turn % 2])); } }
    e.sync(0);
  },
  wake(e) {
    if (!e.asleep) return;
    e.asleep = false; e.pose = null; e.cd = Math.max(e.cd, rand(0.5, 1.1));
    if (e.man && e.man.q.title) { e.title = e.man.q.title; G.round.bar = e; }
    if (e.man) for (const M of S.men) if (M.q.g === e.man.q.g && M.e && M.e.asleep) this.wake(M.e);
  },
  standsOn: (F, q) => Map.floorAt(q.x, q.z) === F,
  // A gate that has something behind it. What `where` says is the place in there
  pen(id) { const q = B.gates.find((g) => g.id === id); if (!q || !q.pen) return null; q.stay = 1.6; if (q.want !== 1) { this.sink(q); FX.dust(q.x, q.z, 14, Map.groundAt(q.x, q.z) + 0.1, 5); FX.shake(0.3); } return { x: q.pen[0], z: q.pen[1] }; },
  // a drover has whistled (master.js): the cages of that group open
  whistled(e) { for (const T of S.traps) if (T.q.kind === 'pen' && !T.done && e.man && T.q.g === e.man.q.g) { T.done = true; this.pen(T.q.gate); } },
  struck(e) {
    if (e.asleep && !e.guard) this.wake(e);
    if (e.guard) {
      const H = S.guards[e.guard]; if (H && e.asleep) this.begin(H);
      const b = H && H.D.brood; if (b && H.brood < b.length && e.hp < e.maxHp * b[H.brood]) { H.brood++; const m = might(Map.floorAt(H.D.x, H.D.z).area, gy().turn); hatch(e.x, e.z, 3 + Math.min(2, gy().turn), { hpMul: m.hp, dmgMul: m.dmg }); FX.text(e.x, e.y + e.height + 1.2, e.z, 'HER BROOD', 'word'); }
    }
  },
  slain(e, o) {
    if (e.man) { e.man.dead = true; if (G.round.bar === e) G.round.bar = null; }
    if (e.key && !has('taken', KEY) && !(o && o.fell)) { const [x, z] = Map.groundAt(e.x, e.z) > e.y - 1 ? [e.x, e.z] : [p.safeX, p.safeZ]; Pickups.spawn('key', x, z, {}, { from: { x: e.x, y: e.y + 1.4, z: e.z }, life: 1e9 }); }          // (whoever goes down in the mire: see yields)
    if (e.guard) this.beaten(e);
  },

  // ---- guardians ----
  // They wait. Once somebody is well inside, blades rise behind them, and it is settled one way or the other.
  begin(H) {
    const e = H.e, D = H.D; if (S.ring) return;
    S.ring = H.id; e.asleep = false; e.pose = null; e.cd = 1.3; G.round.boss = e;
    for (const q of B.gates) if (q.ring === H.id) this.shut(q); S.say = null; UI.hideToast();
    UI.banner(D.sub, D.name, '', 2.6); Audio.play(D.call || 'warning'); FX.shake(0.6); FX.ring(e.x, e.z, 0.5, 6, 0.6, { y: e.y });
  },
  beaten(e, tamed = false) {
    const H = S.guards[e.guard]; if (!H || H.dead) return;
    const D = H.D, turn = gy().turn; H.dead = true; S.ring = null; G.round.boss = null; note('slain', H.id); const fresh = Profile.light(H.id), burning = Profile.d.pyres.length;
    for (const q of B.gates) if (q.ring === H.id || q.by === H.id) this.sink(q);
    if (H.id === 'victor') B.lids.want = 1;
    Profile.award(D.laurels + 2 * turn); G.run.laurels += D.laurels + 2 * turn;
    S.say = { t: 1.6, fn: () => { UI.banner(tamed ? `${D.name} is yours` : `${D.name} has fallen`, H.id === 'victor' ? 'The Last Gate Opens' : 'The Way Is Open', `+${D.laurels + 2 * turn} laurels`, 3.4); Audio.play('bell'); if (fresh) S.say = { t: 3.6, fn: () => { UI.banner('Far above', 'A Pyre Burns', burning < PYRES.length ? `${numeral(burning)} of seven, before the Eye` : 'All seven, before the Eye', 3.2); Audio.play('furnace'); } }; } };
    if (D.arms) { const E = epicOf(D.arms[turn % 2]); this.give(E, e.x, e.z, { x: e.x, y: e.y + 1.4, z: e.z }); }
    if (D.relic) { const have = Profile.relic(D.relic), own = have < RELIC_MAX && have <= turn; if (own) Profile.find(D.relic); S.gift = { t: 4.6, id: D.relic, own }; }          // theirs from this moment, whatever happens next; shown when the banner has gone
    if (!tamed) for (const q of G.enemies) if (q.alive && !q.guard && !q.man && !q.gift) q.hurt(1e4, { src: 'hazard', noReward: true });       // her brood goes with her
    this.save();
  },
  // an epic weapon: it lies there to be taken, and its like hangs on the rack in the Blind from now on
  give(E, x, z, from) {
    const fresh = Profile.hang(E.id); G.run.epics.push(E.id);
    Pickups.spawn('weapon', x, z, { weapon: makeWeapon(E.type, 1, E), prize: true }, { from });
    UI.toast(E.name, fresh ? `${E.desc}. ${E.type === 'gauntlets' ? 'They hang' : 'It hangs'} on the rack in the Blind from now on` : E.desc, E); Audio.play('epic');
    if (!fresh) { Profile.award(5); G.run.laurels += 5; }
  },
  relic(id, own = false) {
    // every turn has one of it to give, and only once: whoever has begun anew carries this one already
    const r = relicOf(id), have = Profile.relic(id), full = !own && have >= RELIC_MAX, again = !own && have > gy().turn;
    if (full || again) { const n = full ? 12 : 5; Profile.award(n); G.run.laurels += n; UI.toast(r.name, full ? `You carry nine of them. This one is worth ${n} laurels` : `You carry this one already. It is worth ${n} laurels`); return; }
    if (!own) Profile.find(id);
    // one more of it than a moment ago: what nine of them do is not nine times one
    const probe = (n) => { const q = { mods: { ...p.mods } }; r.apply(q, n); return q.mods; }, n = Profile.relic(id), was = probe(n - 1), now = probe(n);
    for (const k in p.mods) if (now[k] !== was[k]) p.mods[k] = k === 'speed' || k === 'blast' || k === 'ultGain' || k === 'beast' || k === 'armor' || k === 'tire' || k === 'breath' || k === 'firm' || k === 'dust' || k === 'credits' ? p.mods[k] * (now[k] / was[k]) : p.mods[k] + now[k] - was[k];
    p.recalc(); p.raiseT = 1.3; FX.text(p.x, p.y + 3.2, p.z, r.name.toUpperCase(), 'word gold'); FX.star(p.x, p.y + 1.6, p.z, 2, 'gold', { dur: 0.16, points: 11 }); FX.ring(p.x, p.z, 0.3, 4, 0.6, { y: p.y, color: ACCENT.gold.core });
    UI.toast(r.name, `${r.unit}, in every run from now on${n > 1 ? `. So far ${r.now(n)}` : ''}`); Audio.play('epic'); this.save();
  },

  // ---- the Crown ---- (the fight itself: crown.js)
  // It begins once somebody steps off the lift. Whoever has got as far as the second part begins there the next time
  last() {
    const m = might(Map.byId.crown.area, gy().turn), part = has('open', 'crown3') ? 3 : has('open', 'crown2') ? 2 : 1; S.ring = 'crown'; S.say = null; UI.hideToast();
    Finale.begin(part, { hp: m.hp, dmg: m.dmg, reached: (n) => { if (n > 1) note('open', 'crown' + n); this.save(); if (n > 1) p.heal(p.maxHp * 0.5); }, won: () => this.won() });
  },
  won() {
    const n = 40 + 5 * gy().turn; S.ring = null; note('slain', 'crown'); Profile.award(n); G.run.laurels += n; Profile.d.crowned = (Profile.d.crowned || 0) + 1; this.save();
    S.say = { t: 2.4, fn: () => { p.recover(); this.scene('ending', { laurels: n }); UI.showHud(false); Audio.below = 0; } };
  },
  // out of the lift, at its other end
  alight(Q) {
    const T = Gyre.top, to = Q.to; if (to === 'crown') { p.place(Map.CROWN.x, Map.CROWN.z); p.facing = Math.atan2(-1, -1); Gyre.crown.still(); if (has('slain', 'crown')) Object.assign(Gyre.crown.eye, { state: 'dead', want: 0, open: 0 }); for (let i = 0; i < 7; i++) Gyre.crown.set(i, true, true); }
    else { const h = to === 'shaft' ? T.below : T.above; p.place(h.x, h.z); p.facing = to === 'shaft' ? Math.PI : -0.8; }
    this.where(true); this.shot(1, true); UI.fade(false);
  },

  // ================================================================ gates and levers
  dressGates(now) {
    Map.shutGates.clear();
    for (const q of B.gates) {
      if (q.dream) { q.want = 0; q.set(0); Map.shutGates.add(q); continue; }          // a wall like any other, for whoever is sober (dreaming)
      const open = q.lever || q.hand || q.key ? has('open', q.id) : q.ring ? true : has('slain', q.by);
      q.want = open ? 1 : 0; if (now) q.set(q.want); if (!open) Map.shutGates.add(q);
    }
    for (const l of B.levers) { l.want = has('open', l.id) ? 1 : 0; if (now) l.set(l.want); }
    for (const c of B.caskets) { c.want = has('taken', c.id) ? 1 : 0; if (now) c.set(c.want); }
    for (const f of B.fires) { f.want = has('lit', f.id) ? 1 : 0; if (now) f.set(f.want); }
    for (const c of B.cages) { const on = has('open', c.id); c.low.set(0); c.high.set(0); c.high.root.visible = c.high.cab.visible = on; c.shaft.lamp(on ? 1 : 0); if (!on) Map.shutGates.add((c.hole ??= { x: c.top[0], z: c.top[1], r: 1.5 })); }
    B.lids.want = has('slain', 'victor') ? 1 : 0; if (now) B.lids.set(B.lids.want); B.fire.place();
  },
  shut(q) { q.want = 0; q.from = 0; Map.shutGates.add(q); Audio.play('gate'); },
  sink(q) { q.want = 1; if (Math.hypot(q.x - p.x, q.z - p.z) < 40) Audio.play(q.iris ? 'iris' : 'gate'); },
  moving(dt) {
    const go = (q, rate) => { if (q.k === q.want) return false; const k = q.k < q.want ? Math.min(q.want, q.k + dt * rate) : Math.max(q.want, q.k - dt * rate); q.set(k); return true; };
    for (const q of B.gates) { if (q.dream) { this.dreaming(q, go); continue; } if (go(q, q.want ? 0.7 : 2.4)) { if (!q.iris && Math.random() < dt * 12) FX.dust(q.x + (q.axis === 'x' ? 0 : rand(-1, 1) * q.half), q.z + (q.axis === 'x' ? rand(-1, 1) * q.half : 0), 2, Map.groundAt(q.x, q.z) + 0.1); } if (q.want === 1 && q.k > 0.55) Map.shutGates.delete(q); }
    // while a guardian is fought, a den falls shut again behind whatever came out of it: it is no place to hide in
    if (S.ring) for (const q of B.gates) if (q.pen && q.want === 1 && q.k >= 1 && (q.stay -= dt) < 0) {
      const about = (o) => Math.hypot(o.x - q.pen[0], o.z - q.pen[1]) < 4.4 || Math.hypot(o.x - q.x, o.z - q.z) < 2.2 + o.r;
      if (!about(p.mount || p) && !G.enemies.some((e) => e.alive && about(e))) this.shut(q); else q.stay = 0.5;
    }
    for (const l of B.levers) go(l, 1.5); for (const c of B.caskets) go(c, 1.1); go(B.lids, 0.35);
    let lit = false; for (const f of B.fires) lit = go(f, 0.75) || lit; if (lit) B.fire.place();
  },

  // The four walls of the Dust Works that are only there for the sober. Nobody is ever shut in by one, or cut off in the middle of it
  dreaming(q, go) {
    const near = Math.hypot(q.x - p.x, q.z - p.z) < 26, thin = near ? clamp01((High.k - 0.28) / 0.32) : 0, within = (o) => Math.abs(o.x - q.x) < 2.6 && Math.abs(o.z - q.z) < 2.6;
    if (High.open) q.want = 1; else if (q.want === 1 && !within(p.mount || p) && !G.enemies.some((e) => e.alive && within(e))) { q.want = 0; Map.shutGates.add(q); }
    if (thin !== q.thin || q.k !== q.want) { q.thin = thin; if (!go(q, G.dt ? 1.3 : 0)) q.show(); } if (q.want === 1 && q.k > 0.4) Map.shutGates.delete(q);
    if (near && Math.random() < G.dt * (5 + 16 * thin)) { const a = rand(-2, 2), b = rand(-1.4, 1.4), [x, z] = q.axis === 'z' ? [q.x + a, q.z + b] : [q.x + b, q.z + a]; FX.smoke(x, rand(0.2, 2), z, rand(0.08, 0.16) * (1 + thin), rand(0.6, 1.2), { pal: 'high', vy: rand(0.2, 0.7), grow: 1.8 }); }
  },

  // ================================================================ what Terrain.deep is asked for
  // The way round the corner to the gladiator, for whoever cannot simply walk there. null: straight ahead.
  lead(e, to) {
    if (G.time < (e.leadT || 0)) return e.leadW;
    e.leadT = G.time + 0.16 + Math.random() * 0.1;
    const r = Math.min(0.9, e.r * 0.8), A = !e.tamed && S.stand && Map.floorAt(e.x, e.z);
    if (A && A.in === 'swamp') { if (Math.hypot(to.x - e.x, to.z - e.z) < 2.6) return (e.leadW = null); if (A !== S.stand) { const w = this.across(e, to, A); if (w !== undefined) return (e.leadW = w); } }
    if (e.tamed || Map.open(e.x, e.z, to.x, to.z, r) || (SHOOTS.has(e.type) && Map.sees(e.x, e.z, to.x, to.z))) return (e.leadW = null);
    const w = Map.wayFrom(e.x, e.z), d = Math.hypot(to.x - e.x, to.z - e.z), least = Map.sees(e.x, e.z, to.x, to.z) ? 6 : 19;
    return (e.leadW = { ang: w ? w.ang : Math.atan2(to.z - e.z, to.x - e.x), d: Math.max(least, d, w ? w.d : 0), cut: !w });
  },
  // From cap to cap there is no way to walk, but one to leap (Enemy.dare). null: they are near enough to strike over the gap; undefined: the usual way
  across(e, to, A) {
    const far = Math.hypot(to.x - e.x, to.z - e.z); let C = S.stand; if (C.in !== 'swamp') C = SHORES.reduce((a, b) => (Math.hypot(a.R[0] - to.x, a.R[2] - to.z) < Math.hypot(b.R[0] - to.x, b.R[2] - to.z) ? a : b)); if (C === A) return undefined;
    if (SHOOTS.has(e.type) && far < 15) return null;
    const F = Map.hop(A, C), [x, z] = F ? Map.foothold(F, e.x, e.z) : [to.x, to.z];
    if (F && A.R) { const [u, v] = Map.foothold(A, x, z, e.r + 0.55); if (Math.hypot(u - e.x, v - e.z) > 0.6) return { ang: Math.atan2(v - e.z, u - e.x), d: Math.max(far, 6), cut: true, leap: null }; }          // along a shore first, to where it is nearest
    return { ang: Math.atan2(z - e.z, x - e.x), d: A.sinks ? Math.max(far, 9) : far, cut: true, leap: e.rig || e.def.leaps ? F : null };          // (nobody dawdles on a dark one)
  },
  // Is there still room for one more on that floor? Whoever is on their way there counts.
  roomOn(F, e) {
    if (Map.floorAt(p.x, p.z) !== F && F.holds === 1 && S.stand === F) return false;
    let n = Map.floorAt(p.x, p.z) === F ? 1 : 0; for (const q of G.enemies) if (q !== e && q.alive && !q.asleep && ((q.atk && q.atk.over === F) || Map.floorAt(q.x, q.z) === F)) n++; return n < (F.holds || 6);
  },
  // somebody has come down on (x, z): a cap gives under them
  lands(x, z, mass) { const c = Gyre.caps.of(x, z); if (c) Gyre.caps.land(c, mass); },
  // does whoever stands there stand in it? (the ring round the Cradle, when it has run in over the floor)
  wades(x, z, y) { return Gyre.moat.wet(x, z, y); },
  // something small goes under
  swallows(q) { const Y = Map.mireAt(q.x, q.z); if (Y === null || q.y > Y - 0.1) return false; this.splash('mire', q.x, Y, q.z, 0); return true; },
  // Whoever goes down in the mire leaves nothing on the ground. What they carried is thrown up again, to where the gladiator last had firm ground
  // under their feet, and so is the blade that stuck in them.
  yields(e) {
    const from = { x: e.x, y: (Map.mireAt(e.x, e.z) ?? e.y) + 0.2, z: e.z }, at = [p.safeX, p.safeZ];
    for (const s of [...Stuck.list]) if (s.e === e || s.e.proxy === e) { Stuck.take(s); dropLoot(...at, { weapon: s.weapon, from }); }
    if (e.def.loot && !e.gift && !e.guard) dropLoot(...at, { ...e.def.loot(e), from });
    if (e.key && !has('taken', KEY)) { const [x, z] = at; Pickups.spawn('key', x, z, {}, { from, life: 1e9 }); }
  },
  splash(what, x, y, z, r) {
    if (what === 'mire') {
      const Y = Map.mireAt(x, z) ?? y, A = FUMES[S.hue], k = 0.8 + r * 0.5; Audio.play('mire');
      FX.burst(x, Y + 0.1, z, { n: Math.round(16 * k), speed: 3.6 * k, up: 7.5, size: 0.17, life: 0.75, grav: 17, floorY: Y, ramp: { from: A.hot, to: A.deep } }); for (let i = 0; i < 3; i++) FX.ring(x, z, 0.25 + i * 0.3, (1.5 + i * 0.8) * k, 0.5 + i * 0.22, { y: Y + 0.05, color: i ? A.mid : A.core });
      for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283 + rand(0, 0.6); FX.smoke(x + Math.cos(a) * 0.3, Y + 0.15, z + Math.sin(a) * 0.3, rand(0.28, 0.44) * k, rand(0.5, 0.85), { pal: 'fume_' + S.hue, vx: Math.cos(a) * 1.8, vz: Math.sin(a) * 1.8, vy: rand(1.4, 3.2), rise: -3, grow: 1.7 }); }
      return;
    }
    if (what === 'lava') { FX.gout(x, Map.LAVA_Y, z, 1 + r * 0.3); Audio.play('fire'); } else if (what === 'water') { FX.burst(x, Map.POOL_Y, z, { n: 16, speed: 4.5, up: 7, size: 0.13, life: 0.6, grav: 18, ramp: { from: ACCENT.boon.hot, to: ACCENT.boon.deep } }); FX.ring(x, z, 0.3, 2.4, 0.5, { y: Map.POOL_Y + 0.05 }); Audio.play('splash'); }
    else Audio.play('whoosh');
  },
  regain(q) {
    G.run.lost = null; G.run.credits += q.data.n; FX.text(q.x, q.y + 2, q.z, `+${q.data.n}  YOURS AGAIN`, 'credit'); FX.ring(q.x, q.z, 0.3, 2.6, 0.4, { y: q.y, color: ACCENT.gold.core }); Audio.play('coin'); Audio.play('bell'); S.bank = Math.max(S.bank, 0); this.save();
  },
  // what is within reach (Player.interact)
  offer(q) {
    if (!S || S.phase !== 'play' || !q.grounded || q.mount || q.atk || q.exec || q.rolling) return null;
    let best = null, bd = 1e9;
    const put = (x, z, reach, o) => { const d = Math.hypot(x - q.x, z - q.z); if (d > reach) return; const k = d / reach + Math.abs(angDiff(q.facing, Math.atan2(z - q.z, x - q.x))) * 0.12; if (k < bd) { bd = k; best = o; } };
    for (const f of B.fires) put(f.x, f.z, 2.7, has('lit', f.id) ? { text: 'Rest at Camp', short: 'Rest', fn: () => this.rest(f) } : { text: 'Setup Camp', short: 'Setup', fn: () => this.kindle(f) });
    for (const c of B.caskets) if (!has('taken', c.id)) put(c.x, c.z, 2.1, { text: 'Open the casket', short: 'Open', fn: () => this.lift(c) });
    for (const l of B.levers) if (!has('open', l.id)) put(l.x, l.z, 1.8, { text: 'Pull the lever', short: 'Pull', fn: () => this.pull(l) });
    for (const c of B.cages) {
      const on = has('open', c.id);
      put(c.at[0], c.at[1], Map.CAGE_R - 0.1, on ? { text: 'Ride up to the Wheelhouse', short: 'Go up', fn: () => this.ride(c, true) } : { text: 'Loose the chain', short: 'Loose', fn: () => this.loose(c) });
      if (on) put(c.top[0], c.top[1], Map.CAGE_R - 0.1, { text: `Ride down to ${c.name}`, short: 'Go down', fn: () => this.ride(c, false) });
      else put(c.top[0], c.top[1], 2.5, { text: `To ${c.name}: held fast below`, short: 'Shut', fn: () => { Audio.play('deny'); UI.toast('The chain is held fast', `Reach ${c.name}, and loose it from there`); } });
    }
    for (const g of B.gates) {
      if (has('open', g.id)) continue;
      if (g.far && (q.x - g.x) * g.far > 0) put(g.x, g.z, 2.5, { text: 'It opens from the other side', short: 'Shut', fn: () => { Audio.play('deny'); } });
      else if (g.hand) put(g.x, g.z, 2.6, { text: 'Open the door', short: 'Open', fn: () => this.unshut(g) });
      else if (g.key) put(g.x, g.z, 2.6, has('taken', KEY) ? { text: 'Turn the key', short: 'Unlock', fn: () => this.unshut(g) } : { text: `Locked: ${g.key} has the key`, short: 'Shut', fn: () => { Audio.play('deny'); UI.toast('Locked', `${g.key} carries the key, somewhere out on the caps`); } });
    }
    if (Math.abs(q.y - Map.byId.landing.y) < 0.4) put(0, 0, LIFT_R - 0.3, { text: 'Ride up to the Blind', short: 'Go up', fn: () => this.goUp() });
    // the lift of the Spire, at its three ends
    const T = Gyre.top, end = (h, o) => put(h.x, h.z, HOIST_R - 0.1, o);
    if (T) {
      end(T.below, Profile.ablaze ? { text: 'Ride to the top of the Spire', short: 'Go up', fn: () => this.ascend() } : { text: 'To the top of the Spire', short: 'Go up', fn: () => { const left = PYRES.filter((id) => !Profile.burns(id)); Audio.play('deny'); UI.toast(left.length === 1 ? 'One pyre is still dark' : `${numeral(left.length)} pyres are still dark`, `It does not move before all seven burn. Still standing: ${left.map((id) => GUARDIANS[id].name).join(', ')}`); } });
      if (!this.beset) { end(T.above, has('slain', 'lens') ? { text: 'Ride up to the Crown', short: 'Go up', fn: () => this.hoist('crown') } : { text: 'Ride down to the Dust Works', short: 'Go down', fn: () => this.hoist('shaft') }); }
    }
    if (!S.ring && Math.abs(q.y - Map.CROWN.y) < 1) put(Map.CROWN.x, Map.CROWN.z, 2.4, { text: 'Ride down to the Control Room', short: 'Go down', fn: () => this.hoist('control') });
    if (B.lids.want === 1) put(B.lids.x, B.lids.z, 3.6, { text: `Go through: ${turnName(gy().turn + 1)}`, short: 'Go on', fn: () => this.askOn() });
    return best;
  },

  // ================================================================ what the gladiator does there
  scene(name, o = {}) { S.phase = name; S.scene = { t: 0, ...o }; p.atk = null; p.queued = false; p.rolling = null; p.bagAim = 0; p.speedNow = 0; p.moveX = p.moveZ = 0; p.prompt = null; resetGameplayInput(); },
  play() { if (S.bare) { S.bare = false; p.setHeld(); } S.phase = 'play'; S.scene = null; p.rig.anim.look = 0; p.rig.anim.snap = false; document.body.classList.remove('mending'); resetGameplayInput(); },
  // a door in the skin of the Blight
  unshut(g) { this.scene('unshut', { g }); note('open', g.id); this.save(); },
  // the key to one of them, picked up (Player.autoCollect)
  keyed() { note('taken', KEY); FX.star(p.x, p.y + 1.6, p.z, 1.6, 'gold', { dur: 0.16, points: 9 }); UI.toast("The Tanner's key", 'It turns in the last door behind the Mound'); Audio.play('epic'); this.save(); },
  pull(l) {
    this.scene('pull', { l }); l.want = 1; note('open', l.id); Audio.play('clang'); rumble(0.3, 0.5, 120);
    for (const q of B.gates) if (q.lever && q.id === l.id) this.sink(q);
    UI.toast(l.title || (l.say ? 'A shortcut' : 'A gate has opened'), l.say || `The way into ${l.name} is free`); this.save();
  },
  // ---- the chain lifts: the short way back to wherever one has fought through to. Nobody stands up again for them, as they do for a fire
  loose(c) {
    this.scene('loose', { c }); note('open', c.id); Audio.play('clang'); rumble(0.3, 0.6, 160); this.save();
  },
  ride(c, up) { p.recover(); this.scene('ride', { c, up, at: up ? c.at : c.top, to: up ? c.top : c.at, gone: false }); Audio.play('gate'); },
  // ---- the lift of the Spire. From the Shaft to the top it takes them past every place they have been
  ascend() { p.recover(); this.scene('ascend', { gone: false, passed: -1 }); Audio.play('gate'); },
  // to: 'crown', 'control' (down from the Crown) or 'shaft'
  hoist(to) { p.recover(); this.scene('hoist', { to, gone: false, crown: to !== 'shaft' && to !== 'crown' }); Audio.play('gate'); },
  lift(c) { this.scene('open', { c, given: false }); c.want = 1; Audio.play('crumble'); },
  contents(c) {
    note('taken', c.id);
    const H = HOLDS[c.id], turn = gy().turn, fx = c.x + Math.sin(c.yaw) * 1.5, fz = c.z + Math.cos(c.yaw) * 1.5;
    FX.star(c.x, c.y + 1.2, c.z, 1.8, 'gold', { dur: 0.16, points: 11 }); FX.light(c.x, c.y + 1.5, c.z, { color: ACCENT.gold.core, r: 8, power: 2.2, dur: 0.8 });
    if (H.arms) this.give(epicOf(H.arms[turn % 2]), fx, fz, { x: c.x, y: c.y + 0.8, z: c.z });
    else if (H.relic) this.relic(H.relic);
    else {
      const n = H.purse + 60 * turn, type = H.bag && H.bag[turn % 3]; G.run.credits += n; FX.text(c.x, c.y + 2.2, c.z, `+${n}`, 'credit'); Audio.play('coin');
      if (H.gear) { Pickups.spawn('surge', fx, fz, { id: H.gear }, { from: { x: c.x, y: c.y + 0.8, z: c.z }, life: 1e9 }); UI.toast('Somebody left in a hurry', `${n} credits, and their Spiked Boots`); }
      else { Pickups.spawn('bag', fx, fz, { type, count: GRENADES[type].bag || 4 }, { from: { x: c.x, y: c.y + 0.8, z: c.z } }); UI.toast('A dead one\'s purse', `${n} credits, and a bag of ${GRENADES[type].name.toLowerCase()} grenades`); }
    }
    this.save();
  },
  kindle(f) {
    if (this.beset) { Audio.play('deny'); UI.toast('Not now', 'They are upon you'); return; }
    const [x, z] = beside(f); this.scene('kindle', { f, x, z, lit: false }); document.body.classList.add('mending');
  },
  rest(f) {
    if (this.beset) { Audio.play('deny'); UI.toast('Not now', 'They are upon you'); return; }
    const [x, z] = beside(f); this.scene('rest', { f, x, z, menu: false, laid: false }); document.body.classList.add('mending'); UI.hideBanner(); this.lower();
  },
  // the weapon is laid aside, for as long as they sit
  lower() { p.recover(); p.rig.setHeld(null); if (p.weapon && p.weapon.def.pair) p.glove(); p.rig.anim.armed = false; p.rig.anim.shield = false; p.rig.anim.twoHand = false; p.rig.paint = null; S.bare = true; },
  // A camp gives back the weapon they came with last, if it broke, or was thrown away empty: nobody is left with bare fists down there
  rearm() {
    p.recover(); const a = G.run.arm; if (p.weapon || !a) return; const w = p.weapon = makeWeapon(a.type, 1, a.epic); p.tune(w); if (!S.bare) p.setHeld();
    UI.toast('Waiting at camp', `Your ${w.name}, as good as new`);
  },
  // all that a camp does by itself
  mend(f) {
    this.rearm(); const g = gy(), w = p.weapon; g.fire = f.id; note('lit', f.id);
    p.heal(p.maxHp); p.stamina = p.maxStamina; if (w) { if (w.maxDur) w.dur = w.maxDur; if (w.maxAmmo) w.ammo = w.maxAmmo; } if (p.bag) p.bag.count = Math.max(p.bag.count, 3);
    S.bank = G.run.credits; this.save();
  },
  travel(id) { const f = fireOf(id); if (!f || !S || S.phase !== 'rest') return; UI.pop('fireside'); this.scene('travel', { f, gone: false }); UI.fade(true); Audio.play('fire'); },
  goUp() { this.scene('up'); Audio.play('gate'); B.lift.position.y = Map.byId.landing.y; },
  away() { if (S && S.phase === 'rest') UI.pop('fireside'); this.scene('away'); UI.fade(true); Audio.play('fire'); },         // from a fire, or from the pause menu
  askOn() {
    const next = turnName(gy().turn + 1);
    UI.confirm('Go through the last gate?', `It leads round to where you came in: the same halls, the same faces, all of them stronger. New things lie in the caskets. This is the ${next}.`, `Begin the ${next}`, () => { if (!S) return; this.scene('on'); UI.fade(true); Audio.play('horn'); }, 'Not yet');
  },

  acting(dt) {
    const Q = S.scene, A = p.rig.anim; Q.t += dt; p.iT = Math.max(p.iT, 0.3);
    const to = (x, z, fx, fz) => { p.x = damp(p.x, x, 9, dt); p.z = damp(p.z, z, 9, dt); p.y = Map.groundAt(p.x, p.z); p.facing = angDamp(p.facing, Math.atan2(fz - p.z, fx - p.x), 9, dt); };
    A.moving = damp(A.moving, 0, 14, dt); A.look = 0; p.prompt = null; p.vy = 0; p.grounded = true;
    switch (S.phase) {
      case 'down': {                          // standing on the lift, out of the dark
        const k = clamp01(Q.t / 3), y = Map.byId.landing.y; p.y = y + 13 * (1 - smooth(k)) + 0.0; B.lift.position.y = p.y - 0.13 * (1 - k); A.action = 'behold'; if (Q.t > 0.3 && !Q.said) { Q.said = true; UI.banner(G.run.fresh ? 'Under the Arena' : 'Under the Blind', 'The Gyre', turnName(gy().turn), 3.4); }
        if (k >= 1) { Audio.play('land'); FX.dust(0, 0, 10, y + 0.1, 5); FX.shake(0.3); B.lift.position.y = y; p.y = y; this.play(); if (S.first) S.say = { t: 1.6, fn: () => UI.toast('Look for places to camp', 'Whoever falls down here wakes at their last camp') }; } break;
      }
      case 'up': { const y = Map.byId.landing.y, k = smooth(clamp01(Q.t / 2.6)); p.x = damp(p.x, 0, 4, dt); p.z = damp(p.z, 0, 4, dt); p.y = y + 12 * k * k; B.lift.position.y = p.y - 0.13 * k; A.action = 'behold'; if (Q.t > 1.3 && !Q.dark) { Q.dark = true; UI.fade(true); } if (Q.t > 2.1) { this.toBlind('lift'); return; } break; }
      case 'away': A.action = 'bow'; if (Q.t > 0.75) { this.toBlind('lift'); return; } break;
      case 'on': A.action = 'idle'; if (Q.t > 0.9) { this.nextTurn(); return; } break;
      case 'pull': to(Q.l.x + Math.sin(Q.l.yaw ?? 0) * 0.95, Q.l.z + Math.cos(Q.l.yaw ?? 0) * 0.95, Q.l.x, Q.l.z); A.action = 'throw'; A.u = clamp01(Q.t / 0.7); if (Q.t > 0.8) this.play(); break;
      case 'unshut': { const g = Q.g; to(g.x, g.z + 1.5, g.x, g.z); A.action = 'throw'; A.u = clamp01(Q.t / 0.7); if (Q.t > 0.45 && !Q.did) { Q.did = true; Audio.play(g.key ? 'clang' : 'squelch'); this.sink(g); rumble(0.2, 0.4, 120); } if (Q.t > 0.85) this.play(); break; }
      case 'loose': {
        const c = Q.c; to(c.at[0], c.at[1], c.at[0] + 1, c.at[1] + 1); A.action = 'throw'; A.u = clamp01(Q.t / 0.8);
        if (Q.t > 0.55 && !Q.did) {
          Q.did = true; this.dressGates(false); FX.shake(0.35); FX.dust(c.at[0], c.at[1], 12, c.low.y + 0.1, 4); FX.ring(c.at[0], c.at[1], 0.5, 3.4, 0.5, { y: c.low.y + 0.1, color: ACCENT.gold.core }); Audio.play('land'); Audio.play('bell');
          UI.banner('Shortcut', 'The Chain Runs', `Between ${c.name} and the Wheelhouse, beside the first camp`, 3.2);
        }
        c.low.set(Q.did ? 0.16 * Math.sin(Math.min(1, (Q.t - 0.55) / 0.6) * Math.PI) : 0); if (Q.did) p.y += c.low.cab.position.y; if (Q.t > 1.25) { c.low.set(0); this.play(); } break;
      }
      case 'ride': {                          // up into the dark, or down into the shaft; and out again at the other end
        const c = Q.c, HIGH = 7, DEEP = 3, one = Q.gone ? (Q.up ? c.high : c.low) : Q.up ? c.low : c.high, [x, z] = Q.gone ? Q.to : Q.at, k = clamp01(Q.gone ? 1 - (Q.t - 1.35) / 1.35 : Q.t / 1.3), h = (one === c.low ? HIGH : -DEEP) * (Q.gone ? k * k * (3 - 2 * k) : k * k);
        p.x = damp(p.x, x, 8, dt); p.z = damp(p.z, z, 8, dt); one.set(h); p.y = one.y + 0.12 * Math.min(1, Math.abs(h)) + h; A.action = 'behold'; B.capstan.turn.rotation.y += dt * (Q.up ? 2.2 : -2.2);
        if (!Q.gone && Q.t > 0.75 && !Q.dark) { Q.dark = true; UI.fade(true); }
        if (!Q.gone && Q.t > 1.3) {
          Q.gone = true; one.set(0); p.place(...Q.to); p.facing = Q.up ? -0.9 : 0.8; const o = Q.up ? c.high : c.low; o.set(Q.up ? -DEEP : HIGH); p.y = o.y + (Q.up ? -DEEP : HIGH); this.where(true); this.shot(1, true); UI.fade(false);
        }
        if (Q.gone && k <= 0) { one.set(0); p.y = one.y; Audio.play('land'); FX.dust(x, z, 8, one.y + 0.1, 4); FX.shake(0.2); this.save(); this.play(); } break;
      }
      case 'ascend': {                        // out of the dark, past every wall there was, and into the light of the evening
        const T = Gyre.top, W = T.ascent, LONG = 9.6, one = T.below; A.action = 'behold';
        if (!Q.gone) { const k = clamp01(Q.t / 1.4); p.x = damp(p.x, one.x, 8, dt); p.z = damp(p.z, one.z, 8, dt); one.set(7 * k * k); p.y = one.y + 0.12 + one.h; if (Q.t > 0.8 && !Q.dark) { Q.dark = true; UI.fade(true); } if (Q.t > 1.4) { Q.gone = true; Q.t0 = Q.t; one.set(0); T.way.visible = true; p.x = W.x; p.z = W.z; p.facing = 0.8; p.y = W.y; this.shot(1, true); UI.fade(false); } break; }
        const t = Q.t - Q.t0, k = clamp01(t / LONG), h = W.top * (0.12 * k + 0.88 * smooth(k)), i = Math.min(W.order.length - 1, Math.floor(h / W.step)); T.cage.set(h); p.x = W.x; p.z = W.z; p.y = W.y + 0.12 + h; W.light.y = p.y + 2.5; if (W.light.lamp) W.light.lamp.y = W.light.y;
        if (i !== Q.passed) { Q.passed = i; const a = W.order[i], F = Map.AREAS[a]; setMood(F.mood, i ? 1.0 : 0); S.mood = F.mood; Audio.play('step'); FX.shake(0.12); if (t < LONG - 1.4) UI.banner('', F.name, '', 1.0); } if (Math.random() < dt * 14) FX.spawn(p.x + rand(-2.4, 2.4), p.y + 9, p.z + rand(-2.4, 2.4), 0, -rand(3, 8), 0, 1.6, rand(0.04, 0.08), 0.4, 0, p.y - 12, ACCENT.fire.hot, ACCENT.fire.deep);
        if (t > 1 && (Input.confirm || Input.back || Input.press)) Q.t = Math.max(Q.t, Q.t0 + LONG - 0.5);
        if (t > LONG - 0.7 && !Q.out) { Q.out = true; UI.hideBanner(); UI.fade(true); } if (t > LONG) { T.way.visible = false; T.cage.set(0); this.scene('hoist', { to: 'control', gone: true, t: 1.35 }); this.alight(S.scene); } break;
      }
      case 'hoist': {
        const T = Gyre.top, C = Gyre.crown, down = Q.crown && !Q.gone, one = Q.gone ? (Q.to === 'shaft' ? T.below : T.above) : T.above, up = Q.to !== 'shaft'; A.action = 'behold';
        if (!Q.gone) {
          const k = clamp01(Q.t / 1.3), h = 6 * k * k * (Q.to === 'crown' ? 1 : -1); if (down) { C.whole = false; p.x = damp(p.x, Map.CROWN.x, 8, dt); p.z = damp(p.z, Map.CROWN.z, 8, dt); C.hub.y = C.hub.wantY = h; p.y = Map.CROWN.y + h; } else { p.x = damp(p.x, one.x, 8, dt); p.z = damp(p.z, one.z, 8, dt); one.set(h); p.y = one.y + 0.12 + h; }
          if (Q.t > 0.7 && !Q.dark) { Q.dark = true; UI.fade(true); } if (Q.t > 1.3) { if (down) C.still(); else one.set(0); Q.gone = true; this.alight(Q); } break;
        }
        const k = clamp01(1 - (Q.t - 1.35) / 1.5), h = -6 * k * k * (3 - 2 * k) * (Q.to === 'crown' ? 1 : Q.crown ? -1 : up ? 1 : -1);
        if (Q.to === 'crown') { p.x = Map.CROWN.x; p.z = Map.CROWN.z; C.whole = k <= 0; C.hub.y = C.hub.wantY = h; p.y = Map.CROWN.y + h; } else { p.x = one.x; p.z = one.z; one.set(h); p.y = one.y + (k > 0 ? 0.12 : 0) + h; }
        if (k <= 0) { if (Q.to === 'crown') { C.whole = true; C.hub.y = C.hub.wantY = 0; } else one.set(0); Audio.play('land'); FX.dust(p.x, p.z, 8, p.y + 0.1, 4); FX.shake(0.25); this.save(); this.play(); } break;
      }
      case 'ending': {                        // nobody looks any more
        const C = Gyre.crown, E = C.eye; A.action = Q.t > 2.2 ? 'behold' : 'idle'; A.look = 0; p.facing = angDamp(p.facing, Math.atan2(-1, -1), 4, dt); if (E.state === 'dead' || E.state === 'empty') { E.want = Q.t > 1.6 ? 0 : 0.4; E.rate = 0.55; }
        const at = (t, id, fn) => { if (Q.t > t && !Q[id]) { Q[id] = true; fn(); } }; at(1.6, 'a', () => { Audio.play('crumble'); }); at(3.4, 'b', () => { Audio.play('gate'); FX.shake(0.9); rumble(0.6, 0.6, 260); setMood('dusk', 5); S.mood = 'dusk'; });
        at(6.2, 'c', () => { Audio.play('bell'); UI.banner('The Keeper has fallen', 'The Eye Is Shut', `+${Q.laurels} laurels`, 4.4); }); at(8.4, 'd', () => Audio.play('bell')); at(10.6, 'e', () => { Audio.play('bell'); UI.banner('', 'Nobody Is Watching', 'Seven fires burn over the sand', 4); }); at(14.6, 'f', () => UI.fade(true));
        if (Q.t > 7 && (Input.confirm || Input.back || Input.press)) Q.t = Math.max(Q.t, 14.7); if (Q.t > 15.5) { UI.fade(false); UI.hideBanner(); game.keep(); game.toTitle(); return; } break;
      }
      case 'open': { const c = Q.c, s = Math.sin(c.yaw), k = Math.cos(c.yaw); to(c.x + s * 1.35, c.z + k * 1.35, c.x, c.z); A.action = 'bow'; A.look = clamp01((Q.t - 0.5) * 2) * 0.6; if (Q.t > 0.9 && !Q.given) { Q.given = true; this.contents(c); } if (Q.t > 1.35) this.play(); break; }
      case 'kindle': {
        const f = Q.f; to(Q.x, Q.z, f.x, f.z); A.action = 'bow'; A.look = Q.t > 1.4 ? 0.7 : 0;
        if (Q.t > 0.8 && !Q.lit) {
          Q.lit = true; f.want = 1; this.mend(f); Audio.play('furnace'); Audio.play('well'); FX.flare(f.x, f.y + 1, f.z, { size: 4, grow: 2.2, dur: 0.5, color: ACCENT.fire.core, opacity: 0.6 }); FX.ring(f.x, f.z, 0.6, 5, 0.9, { y: f.y + 0.08, color: ACCENT.fire.core });
          for (let i = 0; i < 26; i++) { const q = Math.random() * 6.283, r = Math.random() * 0.8; FX.spawn(f.x + Math.cos(q) * r, f.y + 0.6, f.z + Math.sin(q) * r, Math.cos(q) * 1.2, rand(2, 5.5), Math.sin(q) * 1.2, rand(0.7, 1.5), rand(0.05, 0.1), 0.6, -1, f.y, ACCENT.fire.hot, ACCENT.fire.deep); }
          UI.banner(f.name, 'Camp Is Set', 'Rest here, and wake here if you fall', 2.8);
        }
        if (Q.t > 2) this.play(); break;
      }
      case 'rest': {
        const f = Q.f; to(Q.x, Q.z, f.x, f.z); A.action = Q.t > 0.3 && !Q.up ? 'sit' : 'idle'; A.seat = 0.24;
        if (!Q.laid && Q.t > 0.35) UI.fade(true);
        if (!Q.laid && Q.t > 0.75) { Q.laid = true; this.mend(f); this.lay(); UI.fade(false); Audio.play('well'); }
        if (Q.laid && !Q.menu && Q.t > 1.15) { Q.menu = true; UI.fireside(this.fireplace(f)); }
        if (Q.menu && !Q.up && UI.top !== 'fireside' && !UI.open) { Q.up = Q.t; S.bank = G.run.credits; this.save(); }
        if (Q.up && Q.t - Q.up > 0.28) this.play(); break;
      }
      case 'travel': A.action = Q.gone ? 'bow' : 'sit'; if (Q.t > 0.5 && !Q.gone) { Q.gone = true; const [x, z] = beside(Q.f); p.place(x, z); p.facing = Math.atan2(-1, -1); this.mend(Q.f); this.lay(); this.where(true); this.shot(1, true); UI.fade(false); } if (Q.t > 1.2) this.play(); break;
      default: this.play();
    }
    p.sync(dt);
  },
  fireplace(f) {
    return {
      name: f.name, turn: turnName(gy().turn), fires: B.fires.filter((q) => q !== f && has('lit', q.id)).map((q) => ({ id: q.id, name: q.name })),
      go: (id) => this.travel(id), up: () => this.away(), bought: () => { S.bank = G.run.credits; },
    };
  },
  toBlind() { const g = game; p.recover(); if (S.gift) { const q = S.gift; S.gift = null; this.relic(q.id, q.own); } this.save(); this.leave(); g.toBlind('lift'); },
  nextTurn() {
    Profile.nextTurn(); S.phase = 'play'; S.scene = null; G.run.lost = null; S.bank = G.run.credits; Object.assign(G.round, this.stub());
    p.place(0, 0); this.lay(); this.where(true); this.save(); S.first = false;
    this.scene('down'); p.y = Map.byId.landing.y + 13; this.shot(1, true); UI.fade(false);
  },

  // ================================================================ falling, and waking
  died() {
    const n = Math.max(0, Math.floor(G.run.credits - S.bank)); let x = p.x, z = p.z; if (!Map.firm(x, z, 0.5)) { x = p.safeX; z = p.safeZ; }
    G.run.credits -= n; const had = G.run.lost; if (had && !n) { /* what lies there from last time is still there */ } else G.run.lost = n ? { x, z, n } : null;
    S.phase = 'dead'; S.t = 0; S.lostNow = n; game.setState('dead'); setDim(0.17); Audio.play('defeat'); S.said = S.dark = false;
    for (const l of [Profile]) l.save();
  },
  dying(dt) {
    p.update(dt);
    if (S.t > 1.1 && !S.said) { S.said = true; UI.banner('', 'You Fell', S.lostNow ? `${S.lostNow} credits lie where it happened` : gy().fire && has('lit', gy().fire) ? 'You wake at your last camp' : 'You wake at the lift', 3); }
    if (S.t > 3.1 && !S.dark) { S.dark = true; UI.fade(true); }
    if (S.t > 3.6) this.rise();
  },
  rise() {
    const g = gy(), f = g.fire && has('lit', g.fire) ? fireOf(g.fire) : null; UI.hideBanner(); game.setState('play'); S.phase = 'play'; S.t = 0; setDim(0.66);
    if (f) { const [x, z] = beside(f); p.place(x, z); p.facing = Math.atan2(f.z - z, f.x - x); } else p.place(1.4, 0);
    this.rearm(); p.hp = p.maxHp; p.ultT = 0; p.exec = null; p.shell = 0; const w = p.weapon; if (w) { if (w.maxDur) w.dur = w.maxDur; if (w.maxAmmo) w.ammo = w.maxAmmo; }
    p.setHeld(); this.lay(); this.where(true); this.save(); this.shot(1, true); UI.fade(false);
    if (f) { this.scene('travel', { f, gone: true, t: 0.4 }); S.scene.t = 0.4; }
  },

  // ================================================================ the frame
  tick(dt, realDt) {
    S.t += realDt * (G.paused ? 0 : 1);
    if (S.hush > 0) { S.hush -= realDt; if (S.hush <= 0) UI.fade(false); }
    if (S.phase === 'down' && !S.scene) this.scene('down');
    if (p.weapon && p.weapon !== S.held && p.weapon.type !== 'fists') { S.held = p.weapon; G.run.arm = { type: p.weapon.type, epic: p.weapon.epic ? p.weapon.epic.id : null }; }
    const want = S.phase === 'play' && !UI.open && !G.paused && p.alive && !(S.hush > 0); if (Input.gameplay !== want) { Input.gameplay = want; resetGameplayInput(); }
    if (dt > 0) {
      G.round.t += dt; G.run.stats.time += dt;
      if (S.say && (S.say.t -= dt) < 0) { const f = S.say.fn; S.say = null; f(); }
      if (S.gift && S.phase === 'play' && p.alive && (S.gift.t -= dt) < 0) { const q = S.gift; S.gift = null; this.relic(q.id, q.own); }
      if (p.grounded && !p.mount) { const F = Map.floorAt(p.x, p.z); if (F && !F.sinks) S.stand = F; if (F && F.cap && !S.told) { S.told = true; if (!has('slain', 'young')) UI.toast('The caps are slick', 'Whoever is struck on one slides. The dark ones sink'); } }          // the floor they stand on, or stood on last
      Gyre.caps.update(dt, [p.mount || p, ...G.enemies]);
      if (S.phase === 'dead') this.dying(dt); else if (S.phase === 'play') p.update(dt); else { this.acting(dt); if (!S) return; }
      this.moving(dt); this.where(false); High.tick(S.phase === 'play' || S.phase === 'dead' ? dt : 0, S.mood || 'plain'); this.people(dt); this.trapping(dt);
      if (Finale.on) Finale.tick(dt); else if (S.phase === 'play' && !S.ring && p.alive && p.grounded && !has('slain', 'crown') && p.y > Map.CROWN.y - 1 && Math.hypot(p.x - Map.CROWN.x, p.z - Map.CROWN.z) > 3.2) this.last();
      if (!S) return;
      updateEnemies(dt); separate();
      updateProjectiles(dt); Stuck.update(dt); updateGrenades(dt); Epic.update(dt); FirePools.update(dt); Hazards.update(dt); Pickups.update(dt); Props.update(dt); AimLine.update(dt);
    }
    if (!S) return;
    const at = p.mount || p; FX.update(dt, realDt); Plate.update(realDt); Shade.update(); Scars.follow(at.x, at.z); Scars.update(dt); Gyre.update(G.paused ? 0 : realDt, at);
    this.shot(realDt, false); FoeBars.update(); UI.hud(realDt);
    const b = G.round.boss; Audio.tick(realDt, 0, (b && b.alive) || (p.alive && p.hp < p.maxHp * 0.3) ? 1 : 0);
  },
  // the name of the place, and the light in it
  where(now) {
    const at = p.mount || p, F = Map.floorAt(at.x, at.z); if (!F || F === S.floor) return; S.floor = F;
    if (F.name) S.where = F.name; else if (F.id === 'landing') S.where = 'The Chain Lift';
    G.round.objective = S.where; const m = might(F.area, gy().turn); Object.assign(G.round, { i: Math.round(m.i), hpMul: m.hp, dmgMul: m.dmg, tokens: 2 + (Map.AREAS[F.area].rank > 2 ? 1 : 0) + Math.min(2, gy().turn) });          // deep down more of them strike at once
    const mood = F.mood || Map.AREAS[F.area].mood; if (mood !== S.mood) { const cut = !S.mood || now; S.mood = mood; if (!High.see) setMood(mood, cut ? 0 : 2.4); }
    if (F.area === S.area) return;
    const first = S.area < 0; S.area = F.area;
    if (!first && !now && !S.ring) UI.banner(turnName(gy().turn), Map.AREAS[F.area].name, '', 2.2);
  },
  people(dt) {
    const at = p.mount || p; let made = false;
    if ((S.lead -= dt) < 0) { S.lead = 0.2; if (G.enemies.some((e) => e.alive && !e.asleep)) Map.leadTo(at.x, at.z); }
    for (const M of S.men) {
      if (M.dead) continue;
      const e = M.e, x = e ? e.x : M.x, z = e ? e.z : M.z, dx = at.x - x, dz = at.z - z, d = Math.hypot(dx, dz);
      if (!e) { if (d < NEAR && !made) { made = true; this.man(M); } continue; }
      if (!e.alive || e.tamed) { M.dead = true; continue; }
      if (d > FAR) { this.dismiss(M); continue; }
      if (e.asleep) { if ((M.t -= dt) < 0) { M.t = 0.2; if (d < M.q.see && Math.abs(e.y - at.y) < 5 && p.alive && S.phase === 'play' && Map.sees(x, z, at.x, at.z)) this.wake(e); } continue; }
      M.far = d > 27 ? M.far + dt : 0; if (M.far > 4) this.dismiss(M);           // lost them: back to the post
    }
    for (const id in S.guards) {
      const H = S.guards[id], D = H.D; if (H.dead) continue; const d = Math.hypot(at.x - D.x, at.z - D.z);
      if (!H.e) { if (d < NEAR + 6 && !made) { made = true; this.stand(H); } continue; }
      if (S.ring !== id && d > FAR + 4) { this.off(H.e); H.e = null; continue; }
      const [cx, cz, r, rx] = D.room; if (H.e.asleep && p.alive && at.grounded && S.phase === 'play' && (rx ? Math.abs(at.z - cz) < r && Math.abs(at.x - cx) < rx : Math.hypot(at.x - cx, at.z - cz) < r)) this.begin(H);
    }
    if (G.round.bar && !G.round.bar.alive) G.round.bar = null;
  },
  off(e) { const i = G.enemies.indexOf(e); if (i >= 0) G.enemies.splice(i, 1); if (G.round.bar === e) G.round.bar = null; e.dispose(); },
  dismiss(M) { this.off(M.e); M.e = null; M.far = 0; },
  trapping(dt) {
    const at = p.mount || p;
    for (const T of S.traps) {
      const q = T.q, d = Math.hypot(at.x - q.x, at.z - q.z); if (q.kind === 'pen') continue;
      if (!T.h) {
        if (d > 27) continue; const quick = 1 + 0.08 * Math.min(6, gy().turn);
        T.h = q.kind === 'bars' ? [flameBars(q.x, q.z, q.len, q.speed * quick, 2, { ang: 0.8 })] : q.kind === 'saw' ? [saw(q.x, q.z, q.to[0], q.to[1], q.speed * quick)] : q.kind === 'drip' ? [drips(q.at, q.beat, quick)] : q.kind === 'mouth' ? [mouth(q.x, q.z, q.r, { quick, hue: Map.floorAt(q.x, q.z)?.area === Map.BLIGHT ? S.hue : undefined, first: 0.6 + ((q.x * 0.37 + q.z * 0.61) % 1) * 2.4, turn: q.x })] : q.at.map(([x, z]) => spikes(x, z, 1.5)); T.t = 0;
      } else if (d > 36) { for (const h of T.h) h.dead = true; T.h = null; }
      else if (q.kind === 'spikes' && (T.t -= dt) < 0) { T.t = q.beat / q.at.length; T.h[T.i++ % T.h.length].trigger(0.7, 0.55); }
    }
  },

  // ================================================================ the picture
  shot(realDt, cut) {
    const f = p.mount || p, Q = S.scene, wide = gfx.w / gfx.h, guard = S.ring && S.guards[S.ring] && S.guards[S.ring].e; let x = f.x, y = f.y + 0.6, z = f.z, zoom = (gfx.low ? 0.98 : 0.82) * (p.mount ? 0.9 : 1), out = gfx.low ? 0.4 : 1.6;
    if (S.phase === 'dead') { zoom = 1.75; out = 1.2; } else if (p.exec) { zoom *= p.exec.kind === 'beast' ? 1.28 : 1.34; out = 0.6; }
    else if (Q && S.phase === 'down') { const k = smooth(clamp01(Q.t / 3)); zoom = 0.34 + 0.48 * k; y = Map.byId.landing.y + 0.6 + (p.y - Map.byId.landing.y) * 0.45; out = 1.6 * k; }
    else if (Q && S.phase === 'up') { y = Map.byId.landing.y + 0.6 + (p.y - Map.byId.landing.y) * 0.5; }
    else if (Q && Q.f && S.phase !== 'travel') { zoom = 1.3; x = (f.x + Q.f.x) / 2; z = (f.z + Q.f.z) / 2; out = 0; if (S.phase === 'kindle') y += 1.9;          // (the words stand above it)
       if (Q.menu && !Q.up) { const vh = Math.max(CAM.viewH, CAM.minViewW / wide) / zoom, d = wide > 1.08 ? screenToWorldDir(vh * wide * 0.24, 0) : screenToWorldDir(0, (-vh * 0.26) / 0.57735); x += d.x; z += d.z; } }
    else if (Q && S.phase === 'ascend') { zoom = Q.gone ? 0.66 : 0.95; y = Q.gone ? p.y + 1.6 : Gyre.top.below.y + 0.6 + (p.y - Gyre.top.below.y) * 0.35; out = 0; }
    else if (Q && S.phase === 'hoist') { const b = Q.gone ? (Q.to === 'crown' ? Map.CROWN.y : Q.to === 'shaft' ? Gyre.top.below.y : Gyre.top.above.y) : Q.crown ? Map.CROWN.y : Gyre.top.above.y; y = b + 0.6 + (p.y - b) * 0.35; zoom = p.y > 80 ? 0.66 : 0.95; }
    else if (Q && S.phase === 'ending') { const k = smooth(clamp01(Q.t / 5)); x = Map.CROWN.x - 5 * k; z = Map.CROWN.z - 5 * k; y = Map.CROWN.y + 3 + 4 * k; zoom = 0.62 - 0.14 * k; out = 0; }
    else if (Finale.on || (p.y > Map.CROWN.y - 1 && S.phase === 'play')) { const q = Finale.shot(p); x = q.x; y = q.y; z = q.z; zoom = q.zoom; out = 0; }
    else if (Q && S.phase === 'ride') { const b = Q.gone === Q.up ? Q.c.high.y : Q.c.low.y; y = b + 0.6 + (p.y - b) * 0.35; zoom = 0.95; }
    else if (Q && S.phase === 'loose') { zoom = 1.05; y += 1.2; }
    else if (Q && S.phase === 'open') { zoom = 1.25; out = 0.4; }
    else if (guard && guard.alive) {              // both of them, as far as that goes
      const dx = guard.x - f.x, dz = guard.z - f.z, l = Math.hypot(dx, dz) || 1, k = Math.min(0.34, 5 / l); x += dx * k; z += dz * k; out = 0.6; zoom = clamp(0.92 - l * 0.016, 0.56, guard.rig ? 0.84 : 0.72);
      const D = S.guards[S.ring].D; if (D.wide) { x = f.x + (D.room[0] - f.x) * 0.46; z = f.z + (D.room[1] - f.z) * 0.46; zoom = 0.7; if (D.tall) { y += D.tall; zoom = 0.66; } }          // there are many of them, and they come from every side
    } else if (p.wrath) zoom *= 1.06;
    x += UP.x * out; z += UP.z * out;
    const d = Math.max(realDt, 1e-4), rate = cut ? 1e6 : S.phase === 'down' || S.phase === 'ascend' ? 30 : 6.5;
    cam.tx = damp(cam.tx, x, rate, d); cam.tz = damp(cam.tz, z, rate, d); cam.ty = damp(cam.ty, y, cut ? 1e6 : S.phase === 'down' || S.phase === 'up' || S.phase === 'ascend' ? 12 : 3.4, d); cam.zoom = damp(cam.zoom, zoom, cut ? 1e6 : S.phase === 'down' ? 30 : p.exec ? 4.5 : 2.4, d);
    if (G.paused && !Shoulder.on) {
      if (Input.panX || Input.panY) { const u = cam.viewH / gfx.h, q = screenToWorldDir(-Input.panX * u, (Input.panY * u) / 0.57735); cam.panX += q.x; cam.panZ += q.z; }
      if (Input.zoomMul !== 1) cam.zoomUser *= Input.zoomMul; if (Input.recenter) { cam.panX = cam.panZ = 0; cam.zoomUser = 1; } clampPan();
    } else { cam.panX = damp(cam.panX, 0, 7, d); cam.panZ = damp(cam.panZ, 0, 7, d); cam.zoomUser = damp(cam.zoomUser, 1, 7, d); }
    Shoulder.update(d, (S.phase === 'play' || S.phase === 'dead') && !Q && !Finale.on && p.y < Map.CROWN.y - 1, cut);
    updateLights(d, f.x, f.y, f.z); updateCamera(G.dt, d, 1); Gyre.look(f, d);
  },
};
