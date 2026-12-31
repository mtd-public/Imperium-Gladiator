// Game controller: owns the world, the run and the state machine
//   title -> arms -> intro -> play -> clear -> armory -> intro -> ... -> victory | dead

import { G, saveBest, loadBest, runName } from '../state.js';
import { RUN_LENGTH, FAR_ANG, CAM } from '../config.js';
import { gfx, cam, screenToWorldDir, updateCamera, clampPan, updateLights, setDim } from '../core/gfx.js';
import { Input, resetGameplayInput } from '../core/input.js';
import { angDamp, damp, makeRng, rand, pick, roman, clamp01, smooth } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { buildArena } from '../world/arena.js';
import { buildSpace } from '../world/space.js';
import { Crowd } from '../world/crowd.js';
import { Jumbotron } from '../world/jumbotron.js';
import { Terrain } from '../world/terrain.js';
import { Shade } from '../world/shade.js';
import { Scars } from '../world/scars.js';
import { Props } from '../world/props.js';
import { Player, EXO } from './player.js';
import { updateEnemies, clearEnemies } from './enemy.js';
import './gladiators.js';
import './beasts.js';
import './scarabs.js';
import './ram.js';
import './master.js';
import './blight.js';
import './young.js';
import './dustfolk.js';
import './highest.js';
import './projectionist.js';
import './eye.js';
import './keeper.js';
import './bosses.js';
import { separate } from './combat.js';
import { Epic } from './epic.js';
import { updateProjectiles, clearProjectiles, updateGrenades, clearGrenades, FirePools, Pickups, Stuck } from './items.js';
import { AimLine } from './aim.js';
import { Ways } from './ways.js';
import { Plate } from './execute.js';
import { Hazards } from './hazards.js';
import { TitleView } from '../world/titleview.js';
import { Flourish } from './flourish.js';
import { planRun, makeRound, beginRound, updateRound, endRound, rung } from './rounds.js';
import { TRACKS, rollBoons, rollSupplies } from './upgrades.js';
import { Profile, STORE, laurelsFor } from './progress.js';
import { Skills, LESSON } from './skills.js';
import { Rest } from './rest.js';
import { Descent } from './descent.js';
import { Keep } from './keep.js';
import { Mercy, lesson } from './mercy.js';
import { FoeBars } from '../ui/foebars.js';
import { Shoulder } from './shoulder.js';
import './victor.js';
import { makeWeapon, rollEpic, GRENADES } from '../items/weapons.js';
import { UI, resetHudCache } from '../ui/ui.js';

const UP = { x: Math.cos(FAR_ANG), z: Math.sin(FAR_ANG) };   // up-screen on the ground
const ACROSS = { x: -UP.z, z: UP.x };                         // and to the right
const TO_US = FAR_ANG + Math.PI - 0.35;                       // facing the camera, a little aside
const LIVE = new Set(['play', 'clear', 'rest']);                    // the gladiator answers to the player (a cleared round can still be walked and looted)

export const Game = {
  stateT: 0, introDur: 2.6, giftT: 14, titleT: 0,

  init() {
    G.game = this;
    G.arena = buildArena(); Jumbotron.init(G.arena);
    G.space = buildSpace();
    FX.init(); Plate.init();
    Crowd.init(G.arena);
    Terrain.init(); Shade.init(); Scars.init(); Props.init(); AimLine.init(); Ways.init();
    G.player = new Player();
    G.player.root.visible = false;
    UI.init();
    UI.actions = {
      play: () => this.toArms(), below: (how) => this.toArms(how),
      start: () => (this.bound ? this.startBelow() : this.startRun()),
      arm: (id) => this.arm(id),
      pause: () => this.togglePause(),
      resume: () => this.setPaused(false),
      recentre: () => { cam.panX = cam.panZ = 0; cam.zoomUser = 1; if (Shoulder.on) Shoulder.recentre(); },
      abandon: () => { this.setPaused(false); this.toTitle(); },
      again: () => this.again(), end: () => { UI.closeAll(); this.finishRun(false); },
      leave: () => { this.keep(); this.setPaused(false); this.toTitle(); }, comeBack: () => this.comeBack(), toBlind: () => { this.setPaused(false); Descent.away(); }, beset: () => Descent.beset,
      title: () => this.toTitle(),
      nextRound: () => this.nextRound(), runPlus: () => this.runPlus(), rest: () => this.rest(), dress: () => TitleView.dress(G.player),
      pickBoon: (b) => { b.apply(G.player); G.run.boons.push(b.id); G.run.boonNames.push(b.name); },
    };
    Input.onDevice = () => { resetHudCache(); };
    // whoever closes the page under the arena is found there again
    addEventListener('pagehide', () => this.keep()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.keep(); });
    this.toTitle();
  },

  setState(s) {
    G.state = s; this.stateT = 0;
    document.body.dataset.state = s;
    Input.gameplay = LIVE.has(s) && !G.paused;
    if (!Input.gameplay) resetGameplayInput();
  },

  // ------------------------------------------------------------------ flow
  // an empty pit, no run: the ground both the title and the arms rack stand on
  outOfRun() {
    Descent.leave(); Rest.end(); TitleView.leave(G.player, G.arena);
    this.clearWorld();
    G.run = null; G.round = null;
    G.player.root.visible = false; G.player.aura.material.opacity = 0;
    if (G.player.wrath) { G.player.ultT = 0; }
    UI.setWrath(false);
    UI.showHud(false); UI.hideBanner();
    G.arena.setVariant('sand'); G.arena.setPyres(true); Terrain.syncTexture();
    Crowd.calm();
    cam.panX = cam.panZ = 0; cam.zoomUser = 1; cam.zoomFx = 1;
  },
  toTitle() {
    this.outOfRun();
    this.setState('title');
    TitleView.enter(G.player, G.arena);
    UI.title();
  },

  // before a run: the gladiator stands on the sand and is handed a weapon from those they have claimed. bound: where to.
  // '' into the pit; 'anew' straight down into the Gyre, and into its First Turn; 'on' into the Gyre as it was left
  bound: '', frame: 0,
  toArms(bound = '') {
    Audio.unlock(); Audio.startAmbient();
    this.outOfRun(); this.bound = bound;
    this.setState('arms');
    const p = G.player;
    p.reset(); p.wearKit(Profile.level('armour'));
    p.place(0, 0); p.facing = TO_US;
    setDim(0.5);
    p.arm(...Profile.first); Flourish.begin(p);
    UI.arms(!!bound);
  },
  arm(id) {
    if (!Profile.choose(id)) return false;
    const p = G.player;
    p.arm(...Profile.first); Flourish.begin(p, true);
    FX.ring(p.x, p.z, 0.3, 1.8, 0.35, { y: p.y }); FX.dust(p.x, p.z, 5, 0.1);
    return true;
  },

  startRun(seed) { this.newcomer(seed); this.beginRound(1); },
  // Straight down: no ten rounds behind them, and nothing but what the store has sold and the hand holds. There is room for one
  // under the arena, so whoever waited there makes way (UI.below has asked)
  startBelow() {
    const anew = this.bound === 'anew';
    this.newcomer(); this.bound = ''; Keep.drop(); G.run.fresh = true;
    if (anew) Profile.unwind(); else { Profile.d.gyre.fire = ''; Profile.save(); }           // the last camp was somebody else's
    this.clearWorld(); this.descend();
  },
  newcomer(seed) {
    Audio.unlock(); Audio.startAmbient();
    UI.closeAll(); TitleView.leave(G.player, G.arena);
    const s = seed ?? ((Math.random() * 2 ** 31) | 0);
    G.run = this.blankRun(s);
    Profile.d.runs++; Profile.seen(); Profile.save();
    UI.setWrath(false);                  // a Wrath still burning on the victory screen must not light the new run
    const p = G.player;
    p.reset();
    // what the store has sold: plain bonuses first, then armour already buckled on
    Profile.apply(p, G.run);
    for (const w of STORE) if (w.start) for (let k = Profile.level(w.id); k > 0; k--) { G.run.levels[w.start]++; TRACKS.find((t) => t.id === w.start).apply(p); }
    p.recalc(); p.hp = p.maxHp;
    p.arm(...Profile.first);
    resetHudCache();
    UI.showHud(true);
  },
  blankRun(s) {
    return {
      seed: s, rng: makeRng(s ^ 0x9e3779b9), rounds: planRun(s), round: 0, plus: 0, pay: 1, boons: [], boonNames: [], boonChoices: 3, reinforced: 0,
      epics: [], credits: 0, earned: 0, levels: { health: 0, stamina: 0, weapon: 0, armor: 0, durability: 0 }, lastPay: null,
      laurels: 0, claims: [],
      stats: { kills: 0, executions: 0, dealt: 0, taken: 0, time: 0, mounts: 0, deflects: 0 },
    };
  },

  // ---- under the arena: the Blind (rest.js) and the Gyre (descent.js) ----
  // the champion who had been left down there is taken up again, with everything they had
  comeBack() {
    const c = Keep.d; if (!c) { UI.title(); return; }
    Audio.unlock(); Audio.startAmbient(); UI.closeAll(); this.outOfRun(); UI.setWrath(false);
    const run = G.run = this.blankRun(c.seed), p = G.player;
    for (let k = 1; k <= c.plus; k++) { run.rounds.push(...planRun((run.seed + 7919 * k) >>> 0, k, run.rounds.slice(-RUN_LENGTH))); run.plus = k; run.pay = 2; }
    run.round = c.fresh ? 0 : run.rounds.length; p.reset(); Profile.apply(p, run); Keep.dress(run, p);
    resetHudCache(); UI.showHud(true); this.setState('rest'); cam.zoomFx = 1;
    if (c.at === 'gyre') Descent.enter(this, 'fire'); else Rest.arrive(this, 'well');
  },
  descend() { this.setState('rest'); Descent.enter(this, 'lift'); },
  toBlind(how) { this.setState('rest'); Rest.arrive(this, how); },
  keep() { if (!G.run) return; if (G.deep) { G.player.recover(); Descent.save(); } else if (G.hall) Keep.save('blind'); },

  clearWorld() {
    if (G.round) endRound(G.round);
    const m = G.player.mount;                               // a ridden beast is in no list: it goes with its rider
    if (m) { G.player.mount = null; m.dispose(); }
    Stuck.clear(); clearEnemies(); clearProjectiles(); Epic.clear(); clearGrenades(); AimLine.clear(); Ways.clear(); FirePools.clear(); Pickups.clear(); Hazards.clear();
    Terrain.clear(); Scars.clear(); Props.clear();
    if (Terrain.mode === 'void' || G.arena.floorTarget !== 0) Terrain.dropFloor(false);
    FX.reset(); FoeBars.clear(); Plate.clear(); G.player.exec = null;
    G.hitstop = 0; G.slowmo = 0;
  },

  beginRound(i) {
    const run = G.run, p = G.player;
    if (p.mount) p.dismount(false);
    this.clearWorld(); setDim(1);
    run.round = i;
    const def = run.rounds[i - 1];
    G.arena.setPyres(true);
    G.arena.setVariant(def.floor, def.mood); Terrain.syncTexture(); Terrain.hue = def.fume || 'green';
    const rd = makeRound(def);
    G.round = rd; Mercy.mark(run, p);
    p.place(rd.start[0], rd.start[1]);
    if (rd.dressed) Props.dress((run.seed ^ (i * 7919)) >>> 0, [[rd.start[0], rd.start[1], 4.5]], rd.dressed);
    p.root.visible = true;
    this.cut = true;
    this.setState('intro');
    this.introDur = def.boss ? 3.4 : 2.6;
    UI.banner((run.plus ? runName(run.plus) + ' · ' : '') + (def.boss ? 'The final round' : `Round ${roman(i)} of ${roman(run.rounds.length)}`), def.name, def.sub, this.introDur + 0.4);
    Audio.play(def.boss ? 'warning' : 'horn');
    Crowd.cheer(0.5);
    this.giftT = 12;
  },

  roundCleared() {
    const run = G.run, rd = G.round, p = G.player;
    this.setState('clear');
    Hazards.retire(); FX.clearTeles();
    for (const e of G.enemies) if (e.alive && !e.gift && !e.def.aside) e.die({ noLoot: true, noReward: true });        // (a drone flies off by itself)
    if (rd.onClear) rd.onClear();
    Terrain.setFlood('none', 0);
    const pay = this.payout(rd);
    run.lastPay = pay;
    pay.laurels = laurelsFor(pay.grade, rd.def.boss) * run.pay;
    run.laurels += pay.laurels; Profile.award(pay.laurels);
    Skills.gain(LESSON.round + 2 * Math.min(10, rd.i) + (rd.def.boss ? LESSON.crown : 0) + ({ S: 12, A: 6 }[pay.grade] || 0));
    rd.objective = rd.def.boss ? 'Champion' : 'Round survived';
    G.slowmo = 0.7;
    Crowd.cheer(1); Crowd.wave(); Audio.play('applause'); Audio.play('cheer'); Audio.play('victory');
    G.arena.eyeWide = 0.8;
    UI.banner(rd.def.boss ? 'The pit is yours' : `Round ${roman(rd.i)} survived`, rd.def.boss ? 'Champion' : 'Grade ' + pay.grade, `+${pay.amount} credits${pay.untouched ? ' · untouched' : ''}`, 2.8);
    p.addUlt(10);
  },

  // the fighting is over: out of the saddle, out of Wrath, and onto ground that stays where it is
  standDown() {
    const p = G.player;
    if (p.mount) p.dismount(false);
    if (p.wrath) { p.ultT = 0; p.ult = 0; this.setWrath(false); }
    Terrain.steady(p); p.recover();
    if (p.exo && p.exo.plate < p.exo.max * EXO.keep) { p.loseExo(true); UI.toast('Exo-skeleton lost', 'Too badly damaged to be worn into another round'); }        // too far gone to be worn into the next round
  },

  openArmory() {
    const run = G.run, p = G.player;
    this.standDown();
    this.setState('armory'); setDim(0.46);                  // the pit sinks away, and the light stays on whoever won
    UI.hideBanner();
    const next = run.rounds[run.round];
    UI.armory({
      boons: rollBoons(run.rng, run.boons, run.boonChoices), supplies: rollSupplies(run.rng, run), pay: run.lastPay,
      nextLabel: next.boss ? 'Face the final round' : `Enter round ${roman(run.round + 1)}`, next,
    });
  },

  // The ten rounds are won, and the gladiator chooses to stay: ten more, harder ones, with everything they carry and have
  // learned. Every round of them pays double, in credits and in laurels.
  runPlus() {
    const run = G.run, p = G.player;
    if (!run || (G.state !== 'victory' && G.state !== 'rest') || run.round < run.rounds.length) return;
    run.plus++; run.pay = 2;
    run.rounds.push(...planRun((run.seed + 7919 * run.plus) >>> 0, run.plus, run.rounds.slice(-RUN_LENGTH)));
    p.heal(p.maxHp);
    UI.closeAll(); UI.showHud(true);
    Crowd.cheer(1); Crowd.wave(); Audio.play('horn'); Audio.play('cheer');
    this.openArmory();
  },

  // The ten rounds are won, and the gladiator chooses to rest first: the pit is theirs until they have walked out of it.
  rest(sure) {
    if (!G.run || G.state !== 'victory') return;
    const w = Keep.d; if (w && !sure) { UI.confirm('Somebody is waiting below', `Your ${w.fresh ? 'gladiator' : 'champion'} is still in the ${w.at === 'gyre' ? 'Gyre' : 'Blind'}, and there is room for one. Go down now, and what they carry is gone for good.`, 'Go down', () => this.rest(true), 'Not yet'); return; }
    UI.closeAll(); UI.showHud(true); setDim(1);
    this.setState('rest'); Rest.begin(this);
    Crowd.cheer(0.8); Audio.play('cheer');
  },
  // back up the stair, onto clean sand
  climb() {
    const p = G.player, g = G.arena.gates[0];
    this.setState('rest'); Keep.drop(); G.run.aside = null; G.arena.setVariant('sand'); Terrain.syncTexture(); setDim(1);
    p.place(g.x * 0.62, g.z * 0.62); p.facing = TO_US; cam.tx = p.x; cam.tz = p.z; cam.ty = 0;
    if (G.run.fresh) this.beginRound(1); else this.runPlus();            // whoever went down first of all has their first ten rounds before them
  },

  nextRound() {
    UI.closeAll();
    this.beginRound(G.run.round + 1);
  },

  playerDied() {
    Profile.save();                        // (what has been learned so far)
    if (G.deep) { Descent.died(); return; }
    this.setState('dead'); setDim(0.17);                   // every light goes but the one on the body
    Crowd.cheer(0.4); Crowd.boo(0.5); Audio.play('defeat');
  },

  // the crowd wants more of them: the same round again (mercy.js)
  again() {
    if (G.state !== 'dead' || !Mercy.left) return false;
    UI.closeAll(); UI.showHud(true); resetHudCache(); Mercy.use(G.run, G.player);
    this.beginRound(G.run.round); Crowd.cheer(1); Crowd.wave(); Audio.play('cheer'); return true;
  },
  // how they went, in a few words
  fate() {
    const p = G.player, how = { lava: 'Consumed by the Crucible', gas: 'Choked in the Miasma', fell: 'Lost to the long drop', fire: 'Burned on the sand', spikes: 'Broken on the Teeth', saw: 'Carved by the Blades', bombard: 'Judged by the Eye', shockwave: 'Shaken apart', blast: 'Torn apart by a blast' }[p.cause], who = p.slain && p.slain.who;
    return how || (who ? 'Fell to ' + (/^(the|a|an) /i.test(who) || p.slain.named ? who : (/^[aeiou]/i.test(who) ? 'an ' : 'a ') + who) : 'Fell');
  },
  finishRun(won) {
    const run = G.run, st = run.stats, best = loadBest();
    const mine = { round: won ? run.round + 1 : run.round, won: won || run.plus > 0, kills: st.kills };
    if (won) { Profile.d.wins++; Profile.save(); run.fresh = false; }
    if (!best || mine.round > best.round || (mine.round === best.round && mine.kills > best.kills)) saveBest(mine);
    UI.hideBanner(); if (won) setDim(0.34);
    const rd = G.round;
    UI.ending(won, won ? '' : `${this.fate()} in round ${roman(run.round)} — ${rd.def.name}`);
  },

  // ---- credits: paid for every foe defeated and every round survived, scaled by performance ----
  addCredits(n, x, y, z, tag) {
    const run = G.run;
    if (!run) return 0;
    n = Math.max(1, Math.round(n * G.player.mods.credits * run.pay));
    run.credits += n; run.earned += n;
    if (G.round) G.round.perf.earned += n;
    if (x !== undefined) FX.text(x, y, z, `+${n}${tag ? '  ' + tag : ''}`, 'credit');
    return n;
  },
  // A kill is worth more on a streak without being hit, in front of a roaring crowd, or done with style.
  enemyDefeated(e, o = {}) {
    const rd = G.round, p = G.player;
    if (!G.run || !rd || e.def.nobody) return;
    const perf = rd.perf;
    if (!e.def.aside) perf.kills++;            // a drone pays, but nobody died
    let mul = 1 + Math.min(1, perf.streak * 0.1) + Crowd.j * 0.25, tag = '';
    if (o.src === 'execute') { mul += 0.6; tag = 'EXECUTED'; perf.flair++; }
    else if (o.src === 'hazard' || o.fell) { mul += 0.5; tag = 'CUNNING'; perf.flair++; }
    else if (p.mount) { mul += 0.25; tag = 'TRAMPLED'; perf.flair++; }
    else if (o.src === 'stomp') { mul += 0.4; tag = 'TRAMPLED'; perf.flair++; }
    else if (o.src === 'deflect') { mul += 0.5; tag = 'RETURNED'; perf.flair++; }
    else if (o.way) { mul += 0.3; tag = o.way === 'above' ? 'FROM ABOVE' : 'FROM BELOW'; perf.flair++; }
    else if (o.src === 'spear' || o.src === 'thrown') { mul += 0.3; tag = 'SKEWERED'; perf.flair++; }
    else if (p.wrath) { mul += 0.2; tag = 'WRATH'; }
    if (!tag && perf.streak >= 2) tag = 'STREAK ×' + (perf.streak + 1);
    perf.streak++;
    const worth = ((e.def.credits || 10) * (e.worth || 1) + (e.bounty || 0)) * (e.boss ? 1 : 1 + 0.04 * (rung(rd) - 1));
    this.addCredits(worth * mul, e.x, e.y + (e.height || 2) + (o.src !== 'execute' ? 0.9 : e.rig ? 1.2 : 2.4), e.z, tag);      // clear of a gladiator standing on it
  },
  // Round payout: graded on harm taken, speed against par, and flair.
  payout(rd) {
    const p = G.player, perf = rd.perf;
    const vit = 1 - clamp01(perf.taken / (p.maxHp * 0.8));
    const speed = rd.par > 0 ? clamp01(1.5 - rd.t / rd.par) : 1;
    const flair = Math.min(25, perf.flair * 5 + perf.dodges * 2.5 + perf.deflects * 2.5 + (perf.counters || 0) * 2.5);
    const score = Math.round(45 * vit + 30 * speed + flair);
    const grade = score >= 85 ? 'S' : score >= 68 ? 'A' : score >= 50 ? 'B' : score >= 32 ? 'C' : 'D';
    const base = 18 + 5 * rung(rd) + (rd.def.boss ? 120 : 0);
    const fromKills = perf.earned;
    const amount = this.addCredits(base * (0.5 + (score / 100) * 1.5));
    return { grade, score, amount, fromKills, time: rd.t, taken: Math.round(perf.taken), kills: perf.kills, dodges: perf.dodges, deflects: perf.deflects, blocks: (perf.blocks || 0) + (perf.parries || 0), flair: perf.flair, untouched: perf.taken === 0 };
  },
  tell(what, more) { UI.toast(what, more); },
  weaponClaimed(w) { UI.toast(w.def.name + ' claimed', 'From now on a run can begin with it'); },
  epicTaken(w) { UI.toast(w.name, w.epic.desc, w.epic); },
  setWrath(on) { UI.setWrath(on); if (on) Crowd.cheer(1); },

  togglePause() { if (G.state === 'play' || G.state === 'rest' || G.paused) this.setPaused(!G.paused); },
  setPaused(on) {
    if (on === G.paused) return;
    if (on && G.deep && (UI.open || !Descent.calm)) return;
    if (on && G.state !== 'play' && !(G.state === 'rest' && !UI.open && Rest.calm)) return;
    G.paused = on;
    Input.freeLook = on;
    Input.gameplay = !on && LIVE.has(G.state);
    resetGameplayInput();
    document.body.classList.toggle('paused', on);
    if (on) { UI.pause(); Audio.play('ui'); }
    else { UI.closeAll(); }
  },

  // ------------------------------------------------------------------ frame
  update(realDt) {
    const p = G.player;
    if (Input.pause) {
      if (G.paused && UI.top !== 'pause') { /* a sub-menu is open: Esc is handled as "back" */ }
      else this.togglePause();
    }
    UI.navigate();

    let scale = 1;
    if (G.paused) scale = 0;
    else if (G.hitstop > 0) { G.hitstop -= realDt; scale = 0.03; }
    else if (G.slowmo > 0) { G.slowmo -= realDt; scale = 0.32; }
    const dt = realDt * scale * G.timeScale;
    G.dt = dt; G.realDt = realDt; G.time += dt;
    this.stateT += dt;

    const s = G.state;
    if (G.deep) { Descent.tick(dt, realDt); return; }
    if (G.hall) {                      // under the arena: nothing of the pit is there
      Rest.tick(dt, realDt); if (!G.hall) return;
      FX.update(dt, realDt); this.camera(realDt); UI.hud(realDt); Audio.tick(realDt, 0, 0);
      return;
    }
    if (s === 'title') { this.titleT += realDt; }
    else if (s === 'arms') { Flourish.tick(p, dt); Terrain.update(dt); if (this.bound && this.stateT > 0.7 && (this.frame = (this.frame + 1) % 4) === 0) Descent.prepare(); }          // at the arms rack: what was just chosen is shown (and the Gyre is made meanwhile, a little at a time)
    else if (dt > 0) {
      if (s === 'intro') { // the gladiator waits while the banner plays (and rides any ground that is rising)
        p.y = Terrain.heightAt(p.x, p.z);
        p.rig.anim.action = 'idle'; p.rig.anim.moving = 0;
        p.sync(dt);
        if (this.stateT >= this.introDur) { this.setState('play'); beginRound(G.round); }
      } else if (s === 'play') {
        G.run.stats.time += dt;
        p.update(dt);
        updateRound(G.round, dt);
        this.gifts(dt);
        if (G.round.done && p.alive) this.roundCleared();
      } else if (s === 'rest') {
        if (Rest.phase === 'gate') p.update(dt);
        Rest.tickPit(dt); if (G.hall) { this.camera(realDt); return; }
      } else if (s === 'clear') {
        p.update(dt);
        // loose credit chits drift to the victor
        // ... and so does the blade they threw last
        for (const k of G.pickups) if ((k.kind === 'credit' || (this.stateT > 1.2 && k.kind === 'weapon' && k.data.weapon.mine && !p.weapon)) && k.hop >= 1) { const dx = p.x - k.x, dz = p.z - k.z, d = Math.hypot(dx, dz) || 1; k.x += (dx / d) * 22 * dt; k.z += (dz / d) * 22 * dt; k.life = Math.max(k.life, 1); }
        // a weapon not yet claimed holds the gate open a while: walk over and take it
        const trophy = Pickups.trophy();
        if (trophy && this.stateT > 0.8) G.round.objective = 'Claim ' + (trophy.data.weapon.epic ? '' : 'the ') + trophy.data.weapon.name;
        else if (!trophy && G.round.objective.startsWith('Claim')) G.round.objective = 'Round survived';
        else if (!trophy && Pickups.prize()) G.round.objective = Pickups.prize().data.weapon.name + ' lies in the sand';
        if (this.stateT > (trophy ? 16 : Pickups.prize() ? 8 : 3) && p.raiseT <= 0) { if (G.run.round >= G.run.rounds.length) { this.standDown(); this.setState('victory'); this.finishRun(true); } else this.openArmory(); }
      } else if (s === 'dead') {
        p.update(dt);
        if (this.stateT > (Mercy.left ? 1.5 : 2.4) && !UI.open) { if (Mercy.left) UI.fallen({ left: Mercy.left, how: this.fate(), tip: lesson(p), name: G.round.def.name, round: roman(G.run.round) }); else this.finishRun(false); }
      } else if (s === 'armory' || s === 'victory') {
        p.rig.anim.action = s === 'victory' ? 'cheer' : 'idle'; p.rig.anim.moving = 0;
        p.facing = angDamp(p.facing, TO_US, 3.5, dt);
        p.y = Math.max(Terrain.heightAt(p.x, p.z), p.y - dt * 6);      // the last jump, or the saddle, may have left them in the air
        p.sync(dt);
      }
      if (s !== 'intro') {
        updateEnemies(dt);
        if (s === 'play') separate();
        updateProjectiles(dt); Stuck.update(dt); updateGrenades(dt); Epic.update(dt); FirePools.update(dt); Hazards.update(dt);
      }
      Pickups.update(dt);
      Terrain.update(dt);
      Props.update(dt);
      AimLine.update(dt); Ways.update(dt);
    }
    FX.update(dt, realDt); Plate.update(realDt); Shade.update(); Scars.update(dt);
    G.arena.update(dt || (G.paused ? 0 : realDt), realDt);
    this.camera(realDt); FoeBars.update(dt); Jumbotron.update(dt, G.paused ? 0 : realDt);
    Crowd.update(G.paused ? 0 : realDt);           // after the camera: only those in the picture are drawn
    G.space.update(cam.tx + cam.panX, cam.tz + cam.panZ, G.time + this.titleT);
    if (G.run) UI.hud(realDt);
    const boss = G.round && G.round.boss && G.round.boss.alive;
    Audio.tick(realDt, Crowd.noise, boss || (p.alive && G.run && p.hp < p.maxHp * 0.3) ? 1 : 0);
  },

  camera(realDt) {
    const p = G.player, A = G.arena, s = G.state;
    const behind = s === 'play' || s === 'clear' || s === 'dead' || (s === 'intro' && this.stateT > this.introDur - 0.6);
    if (G.hall) { Shoulder.update(realDt, false, true); Rest.camera(realDt); return; }
    Shoulder.update(realDt, behind, s === 'arms' || s === 'title');
    if (s === 'arms') updateLights(realDt, p.x, 0, p.z);
    if (s === 'title') {
      TitleView.update(realDt, p, A);
      return;
    }
    if (s === 'arms' || s === 'armory') {
      // the gladiator fills whatever part of the screen the menu leaves free
      const shop = s === 'armory', a = gfx.w / gfx.h, wide = a > 1.08, z = shop ? (wide ? 2.35 : 2.6) : wide ? 2.5 : 2.1, vh = Math.max(CAM.viewH, CAM.minViewW / a) / z, y = Terrain.heightAt(p.x, p.z);
      const d = wide ? screenToWorldDir(vh * a * (shop ? 0.355 : 0.27), shop && gfx.h < 461 ? (-vh * 0.06) / 0.57735 : 0)
        : screenToWorldDir(shop ? -vh * a * 0.22 : 0, (-vh * (shop ? 0.375 : 0.3)) / 0.57735);
      if (shop) updateLights(realDt, p.x, p.y, p.z);
      cam.tx = damp(cam.tx, p.x + d.x, 4, realDt); cam.tz = damp(cam.tz, p.z + d.z, 4, realDt);
      cam.ty = damp(cam.ty, y + (shop ? 0.85 : 1.05), 4, realDt); cam.zoom = damp(cam.zoom, z, 3.2, realDt);
      cam.panX = damp(cam.panX, 0, 7, realDt); cam.panZ = damp(cam.panZ, 0, 7, realDt); cam.zoomUser = damp(cam.zoomUser, 1, 7, realDt);
      A.watch.x = p.x; A.watch.z = p.z; A.watch.y = y;
      updateCamera(realDt, realDt, shop ? 1 : 0);
      return;
    }
    const f = p.mount || p;
    updateLights(realDt, f.x, Math.max(-1, f.y), f.z);
    // Not at the gladiator but a little beyond them: that is where trouble comes from, and where the arena is. The nearer
    // they are to the far wall the less, for then it is all behind them.
    const u = f.x * UP.x + f.z * UP.z, r = f.x * ACROSS.x + f.z * ACROSS.z, near = s === 'dead' ? 0 : p.exec ? 0.35 : 1;
    let zoom = (G.round ? G.round.zoom : CAM.play) * (p.mount ? 0.9 : 1) * (gfx.low ? (G.round && G.round.wide ? 1.04 : 1.22) : 1), out = ((gfx.low ? 0.3 : 2.2) - 0.15 * u) * near, over = -0.1 * r * near, lift = 0;      // seen in depth, the far side comes into the picture by itself
    if (s === 'intro') {
      const boss = G.round.def.boss, k = 1 - smooth(clamp01((this.stateT - (boss ? 0.55 : 0)) / (this.introDur * (boss ? 0.68 : 0.85))));
      if (boss) { out += (24 - out) * k; lift = 38 * k; zoom += (0.35 - zoom) * k; }        // the last round begins with the Eye itself, then falls into the pit
      else { out += 12 * k; zoom *= 1 - 0.5 * k; }                                      // sweep down from the far wall to the gladiator
    } else if (s === 'dead' || s === 'victory') { zoom = 1.75; if (s === 'victory') { out = -0.4; over = 0; lift = 0.8; } else out = 1.4; }
    else if (s === 'rest') {           // the gladiator and the open gate, both in the picture
      const g = Rest.gate, dx = g.ix - f.x, dz = g.iz - f.z, u = dx * UP.x + dz * UP.z, a = dx * ACROSS.x + dz * ACROSS.z, full = cam.viewH * cam.zoom;
      out = u * 0.5 + 1; over = a * 0.5; zoom = Math.max(0.42, Math.min(0.95, (full * 0.6) / (Math.abs(u) * 0.577 + 3), (full * 0.62 * gfx.w / gfx.h) / (Math.abs(a) + 4)));
    }
    else if (p.exec) zoom *= p.exec.kind === 'beast' ? 1.28 : 1.34;           // leans in for the kill
    else if (p.wrath) zoom *= 1.06;
    const rate = s === 'intro' ? (this.cut ? 1e6 : 30) : 6.5;      // a round begins with a cut, not with a dash across the pit
    this.cut = false;
    cam.tx = damp(cam.tx, f.x + UP.x * out + ACROSS.x * over, rate, realDt);
    cam.tz = damp(cam.tz, f.z + UP.z * out + ACROSS.z * over, rate, realDt);
    cam.ty = damp(cam.ty, Math.max(-3, Math.min(3, f.y)) * 0.75 + lift, s === 'intro' ? rate : 3, realDt);
    cam.zoom = damp(cam.zoom, zoom, s === 'intro' ? rate : p.exec ? 4.5 : 2.6, realDt);
    // pause: free look around the player
    if (G.paused && !Shoulder.on) {
      if (Input.panX || Input.panY) {
        const u = cam.viewH / gfx.h, d = screenToWorldDir(-Input.panX * u, (Input.panY * u) / 0.57735);
        cam.panX += d.x; cam.panZ += d.z;
      }
      if (Input.zoomMul !== 1) cam.zoomUser *= Input.zoomMul;
      if (Input.recenter) { cam.panX = cam.panZ = 0; cam.zoomUser = 1; }
      clampPan();
    } else {
      cam.panX = damp(cam.panX, 0, 7, realDt); cam.panZ = damp(cam.panZ, 0, 7, realDt);
      cam.zoomUser = damp(cam.zoomUser, 1, 7, realDt);
    }
    // the Eye watches the gladiator
    A.watch.x = f.x; A.watch.z = f.z; A.watch.y = Math.max(0, Terrain.heightAt(f.x, f.z));
    updateCamera(G.dt, realDt, 1);
  },

  // the stands throw gifts to a gladiator they love
  gifts(dt) {
    const p = G.player;
    this.giftT -= dt * (0.4 + Crowd.j) * p.mods.credits;
    if (this.giftT > 0 || Crowd.j < 0.45 || !p.alive || Terrain.mode === 'void') return;
    this.giftT = 20;
    const spots = G.arena.crowdSpots;
    if (!spots || !spots.length) return;
    const from = pick(spots);
    const a = Math.atan2(from.z, from.x) + rand(-0.3, 0.3), r = rand(9, 14);
    let x = Math.cos(a) * r, z = Math.sin(a) * r;
    const safe = Terrain.flood.type === 'lava' ? Terrain.nearestSafe(x, z) : null;
    if (safe) { const c = Terrain.centreOf(safe); x = c.x; z = c.z; }
    const src = { from: { x: from.x, y: from.y + 1, z: from.z } };
    const w = p.weapon;
    if (p.hp < p.maxHp * 0.55) Pickups.spawn('vial', x, z, {}, src);
    else if (G.round.noArms) Pickups.spawn('credit', x, z, { n: 12 }, src);          // no weapons may be thrown into a fist fight
    else if (w && w.maxAmmo && w.ammo < w.maxAmmo * 0.5) Pickups.spawn('clip', x, z, {}, src);
    else if (!p.bag || Math.random() < 0.5) Pickups.spawn('bag', x, z, { type: p.bag ? p.bag.type : pick(Object.keys(GRENADES)), count: 2 }, src);
    else { const t = pick(['sword', 'axe', 'spear', 'laser', 'boltgun']), E = G.round.i > 2 && Math.random() < 0.3 ? rollEpic(t, G.run.epics) : null; Pickups.spawn('weapon', x, z, { weapon: makeWeapon(t, E ? 1 : 0.8, E), prize: !!E }, src); }
    FX.text(p.x, p.y + 3, p.z, 'A GIFT FROM THE STANDS', 'dim');
  },
};
