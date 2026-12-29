// Rest: after ten rounds are won the gladiator may walk out through an open gate and down under the arena, into the common
// hall of those who won before them (world/blind.js, actors/victors.js). Nobody fights here. They can kneel at the Well,
// sit down with the others and hear what they have to say, spend laurels at the forge, and read the names on the wall. Two
// doors lead on: back up the stair, to ten harder rounds with all they carry; or out into the desert, and the run is over.

import { G, runName } from '../state.js';
import { PLAYER, ACCENT } from '../config.js';
import { gfx, cam, screenToWorldDir, setMood, setDim, updateLights, updateCamera, clampPan } from '../core/gfx.js';
import { Input, glyph, resetGameplayInput } from '../core/input.js';
import { angDamp, angDiff, clamp, clamp01, damp, lerp, smooth } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { Lights } from '../core/sprites.js';
import { Terrain } from '../world/terrain.js';
import { Blind, groundAt, walk, block, WELL, NAMES, GATE, WAYOUT, HOIST, ARMS_AT } from '../world/blind.js';
import { Shade } from '../world/shade.js';
import { gather } from '../actors/victors.js';
import { weaponModel } from '../items/models.js';
import { modelOf, makeWeapon } from '../items/weapons.js';
import { Profile } from './progress.js';
import { Keep } from './keep.js';
import { turnName } from './gyreposts.js';
import { UI } from '../ui/ui.js';

const D = Math.PI / 180;

// ---------------------------------------------------------------- what they say
// first: when they are first spoken to in a visit. more: one at a time after that, round and round. f: what this gladiator has done.
const times = (n, one, many) => (n === 1 ? one : many.replace('#', n));
const SAY = {
  keeper: { name: 'Sehn, Keeper of the Well',
    first: () => ['Sit. Drink. The Eye sees all of the Imperium but this: what hangs right underneath it.', 'The Well closes wounds, and puts the edge back on whatever you carry. The stair can wait.'],
    more: [(f) => (f.fresh ? 'So the lift still runs both ways. What is down there does not end, they say: it only comes round again.' : 'There is a lift, beside the long table. It goes down. What is down there does not end, they say: it only comes round again.'), () => 'Hear it fall? The Eye weeps, up there, and does not know it. Down here, we drink.', () => 'The hat is a habit. I went up without it once. Once was enough.',
      (f) => (f.fresh ? 'You came in through the floor. Everybody else in here had to win ten rounds first.' : f.plus ? `${f.rounds} rounds, and you still come down that stair on your own feet.` : 'Ten rounds. Most of them never learn that there is a stair.'),
      (f) => `You wonder what ${f.fresh ? 'it is like, up there' : 'they are like, the rounds after ten'}? Look around for whoever is not here.`] },
  captain: { name: 'Captain Ilvane',
    first: (f) => [f.fresh ? 'You did not come down that stair. You came up from under it, and you are still on your feet. I would not have thought it could be done.' : `${f.boss === 'worm' ? 'The Devourer' : "The Imperator's Hand"}, was it? You will dream of it for a year. Then you will miss it.`],
    more: [(f) => (f.deflects ? `They tell me you sent ${times(f.deflects, 'a bolt', '# bolts')} back to whoever fired. Good. Let them pay for their own.` : 'Swing as the bolt reaches you, not before, and it goes back where it came from. Try it.'),
      () => 'An edge is like a crowd. Leave it alone for a day, and it has forgotten you.', () => 'Everybody down here looks at the door on top of the stair. I have stopped pretending that I do not.'] },
  duelist: { name: 'Vesh Threeknives',
    first: () => ['Mind the edge. I dropped a helmet once. I counted to fourteen before the water had it.'],
    more: [() => 'Throw the knife, then go and pull it out of them. It was never lost. It was only ahead of you.', () => 'See the lights, down there? More halls, more stairs. Somebody is looking up at us and thinking the same.', () => 'I like it here. Nobody can get behind me.'] },
  smith: { name: 'Orrun, who mends', store: true,
    first: () => ['Laurels, is it? Gold leaf. The Eye has plenty. Give it here: what I make of it stays made, in every run you begin from now on.'],
    more: [() => 'Coin is for the armory, up at the gate. Down here I work for laurels.', () => 'I hit things for a living before this, too. The anvil complains less.'] },
  gunner: { name: 'Ostrey',
    first: () => ['Count your shots. When they are gone, throw the gun. It has surprised more people than the shots ever did.'],
    more: [() => 'Sand. It is always sand.', () => 'A red drone means company. Shoot it down first, and the company stays home.', () => 'One day I will put this back together and there will be nothing left over.'] },
  breacher: { name: 'Dorrow',
    first: () => ['The door is open. It always was. I only like to look at it.'],
    more: [() => 'Walk through, and you are free. Nobody hits you. Nobody tells you when to get up, either.', () => 'Some mornings I put one foot on the sill.', () => 'You go first. Tell me what it is like.'] },
  red: { name: 'Aro', first: () => ['Four hundred and eleven bouts, and I am ahead.'], more: [() => 'Join in? We have seen what you do to people. Thank you, no.', () => 'Get a tired one on their knees, and finish it. The stands pay for that. We do not do it to each other. Much.'] },
  blue: { name: 'Tam', first: () => ['Aro counts the ones where I slipped.'], more: [() => 'Roll through the blow, not away from it. Away is where the second one lands.', () => 'We came up in the same round. They told us that only one of us would leave it. So we both sat down.'] },
  spear: { name: 'Nerrin Far-Reach',
    first: () => ['The one with the yellow hair drops an elbow. Every time. Do not tell them.'],
    more: [() => 'Leave the spear in the body, if you must. It is still yours. Go and get it.', () => 'Up there I had two paces of sand to call my own. Here I have a bench.'] },
  hob: { name: 'Hob the Headsman',
    first: () => ['Sit, sit! There is meat. Do not ask what it was. Ask who killed it!'],
    more: [(f) => (f.execs > 2 ? `${f.execs} executions! They were singing about it in the stands. I sang, too!` : 'You are too kind to them. Get them on their knees first! The stands pay for knees.'),
      (f) => (f.fresh ? 'No crown on you, and you found the table all the same. A good nose! Sit!' : f.boss === 'worm' ? 'The Devourer! We ate the last one for a month. The month after that, we ate bread.' : 'So the Imperator has lost a Hand again. There is always another one.'), () => 'My axe was so heavy that I only had to let go of it in the right direction.'] },
  quill: { name: 'Quill',
    first: () => ["...and there I was, on the spider's back, and the spider was on fire, and the rider was shouting at both of us."],
    more: [(f) => (f.mounts ? `You rode ${times(f.mounts, 'one', '#')} of them yourself? Then you know. You do not steer. You agree.` : 'Wound a big one until it staggers, then climb on. They forgive you. More or less.'), () => 'I tell that one with a shark as well, if you prefer it.', () => 'Nobody writes any of this down. So it gets better every year.'] },
  pell: { name: 'Old Pell', first: () => ['Hm? I won my ten when the Eye still had a lid. Pass the bread.'], more: [() => 'I was not asleep. I was agreeing with my eyes shut.', () => 'I could leave. I could also finish this cup.'] },
  rider: { name: 'Kemma',
    first: () => ['Hush. Supper has only just gone off.'],
    more: [() => 'I was to be his supper. We both thought it over, and now that is his name.', () => 'When they dream, the stripes go bright. Somebody in there is still running.', () => 'No, you may not ride him. Ask him yourself, when he wakes. Ask quickly.'] },
};
// where somebody could sit down beside them. off: the way they get up again
const SEATS = [
  { at: [-6.98, 6.84], y: 0, face: 45 * D, act: 'sit', seat: 0.6 }, { at: [-18.56, -11.5], y: 4.2, face: 0, act: 'ledge', off: 180 * D }, { at: [28.82, -6.63], y: -2.7, face: 133 * D, act: 'sit', seat: 0.52 },
  { at: [-2.75, 21.62], y: -2.7, face: 90 * D, act: 'sit', seat: 0.52, off: -90 * D }, { at: [-12.35, 21.45], y: -2.7, face: -20 * D, act: 'sit', seat: 0.24 },
];
// the parts of the hall: how near the picture stands, and what they are called
const PARTS = [
  { in: (x, y) => y > 6, name: 'The Gate', zoom: 0.68 }, { in: (x, y) => x < -18 && y > 3, name: 'The Gallery of Names', zoom: 0.76 }, { in: (x, y, z) => z < -16.5 && x > 11 && y > 1, name: 'The Way Out', zoom: 0.78 }, { in: (x, y, z) => z < -16.5 && y > 1, name: 'The Forge', zoom: 0.82 },
  { in: (x, y, z) => z > 16 && y < -1, name: 'The Long Table', zoom: 0.84 }, { in: (x, y) => x > 16 && y < -1, name: 'The Ring', zoom: 0.8 }, { in: (x, y, z) => Math.hypot(x, z) < 12.7 && Math.abs(y) < 0.5, name: 'The Well', zoom: 0.72 }, { in: () => true, name: '', zoom: 0.62 },
];

let game = null, crowd = null, built = 0, p = null, step = 1.5;
let S = null;                        // this visit: { phase, t, ... }

export const Rest = {
  get phase() { return S ? S.phase : null; },
  get gate() { return S.gate; },
  get calm() { return !!S && (S.phase === 'gate' || S.phase === 'hall') && !S.talk && !(S.hush > 0); },         // a moment that may be stopped
  get below() { return !!S && S.phase !== 'gate' && S.phase !== 'down'; },
  // From the victory screen. The nearest gate opens; the way out leads through it.
  begin(controller) {
    game = controller; p = G.player;
    const far = G.arena.gates.filter((q) => q.c + q.s < -0.3), g = (far.length ? far : G.arena.gates).reduce((a, b) => (Math.hypot(a.x - p.x, a.z - p.z) < Math.hypot(b.x - p.x, b.z - p.z) ? a : b));      // one that can be seen from here
    S = { phase: 'gate', t: 0, gate: g, prompt: null, asked: false, met: {}, heard: {}, talk: null, seat: null, cine: 0, quake: 14, zoom: 0.6, part: null, dark: false };
    p.raiseT = 0; if (G.round) G.round.objective = 'Walk out through the open gate';
    Audio.play('gate'); S.glow = Lights.add(g.ix, 2.2, g.iz, { r: 12, power: 1.5, color: 0xffc070, flicker: 0.15 });
  },
  // ---- up in the pit: the gladiator walks by the game's own rules; here it is only seen that they reach the gate
  tickPit(dt) {
    if (!S) return;
    S.t += dt; const g = S.gate; g.target = 1;
    if (S.phase === 'gate') {
      // the hall is made ready while they are on their way: first the place, then its people, one at a time
      if (S.t > 0.5 && !Blind.made) Blind.make();
      const d = Math.hypot(p.x - g.x, p.z - g.z), ang = Math.atan2(p.z, p.x);
      // motes drift from the gladiator's feet towards the gate
      S.mote = (S.mote || 0) - dt; if (S.mote < 0 && d > 5) { S.mote = 0.05; const k = Math.random() ** 1.5 * 0.9, l = d || 1; FX.spawn(lerp(p.x, g.ix, k) + (Math.random() - 0.5) * 0.9, 0.2 + Math.random() * 0.5, lerp(p.z, g.iz, k) + (Math.random() - 0.5) * 0.9, ((g.x - p.x) / l) * 3.4, 0.5, ((g.z - p.z) / l) * 3.4, 1.1, 0.08, 0.5, 0, 0.2, ACCENT.gold.core, ACCENT.gold.mid); }
      if (d < 3.4 && Math.abs(angDiff(ang, g.ang)) < 0.2 && p.grounded) { S.phase = 'down'; S.t = 0; S.from = [p.x, p.z]; p.rolling = null; p.atk = null; p.speedNow = 0; Input.gameplay = false; resetGameplayInput(); UI.hideBanner(); UI.fade(true); }
    } else {
      const k = S.t / 1.0, A = p.rig.anim, dx = g.ix - S.from[0], dz = g.iz - S.from[1], l = Math.hypot(dx, dz) || 1, s = Math.min(l, S.t * 4.2);
      p.x = S.from[0] + (dx / l) * s; p.z = S.from[1] + (dz / l) * s; p.y = Terrain.heightAt(0, 0) > 0.5 ? p.y : Math.max(0, p.y); p.facing = angDamp(p.facing, Math.atan2(dz, dx), 12, dt);
      A.action = 'idle'; A.moving = damp(A.moving, 0.8, 12, dt); p.speedNow = 4.2; p.sync(dt);
      if (k > 1) this.enter();
    }
  },
  // Not down the stair: up out of the Gyre on its lift ('lift'), or a champion who had been left here ('well')
  arrive(controller, how) {
    game = controller; p = G.player; S = { phase: 'gate', t: 0, gate: null, prompt: null, asked: false, met: {}, heard: {}, talk: null, seat: null, cine: 0, quake: 14, zoom: 0.6, part: null, dark: false };
    this.enter(how);
  },
  // ---- down there ----
  enter(how = 'stair') {
    game.clearWorld(); G.round = null; UI.hideBanner();
    if (!Blind.made) Blind.make();
    if (!crowd) { crowd = gather(groundAt, Blind.group); for (const v of crowd.all) block({ c: v, r: v.r, y: v.y }); block({ b: [-11.4, -8.2, 23.4, 24.9], y: -2.7 }); }
    S.phase = 'hall'; S.t = 0; S.first = !(G.run.rests > 0); S.cine = how !== 'stair' ? 0 : S.first ? 5.6 : 2.9; S.titled = how === 'lift'; if (S.gate) S.gate.target = S.gate.open = 0;
    Terrain.hall = groundAt; Lights.below = true;
    Blind.enter(new Set([p.root, p.aura])); setMood('blind'); gfx.lampK = 0.25; setDim(0.62); gfx.dim = 0;
    p.x = GATE.x + 0.2; p.z = GATE.z; p.y = GATE.y; p.vy = 0; p.grounded = true; p.facing = 0; p.speedNow = 0; p.iT = 0; p.hurtT = 0; p.root.visible = true; p.aura.material.opacity = 0;
    if (how === 'lift') { S.phase = 'rise'; p.x = HOIST.x; p.z = HOIST.z; p.y = HOIST.y - 9; p.facing = Math.PI; } else if (how === 'well') { p.x = 4.6; p.z = 3.4; p.y = 0; p.facing = Math.atan2(-3.4, -4.6); }
    Blind.hoist.set(how === 'lift' ? 9 : 0); Blind.hang(Profile.d.rack);
    this.sheathe(); G.hall = { name: '', where: '', prompt: null };
    document.body.dataset.hall = '1';
    this.shot(0, true);
    Audio.below = 1; Input.gameplay = false; resetGameplayInput();
    if (how === 'stair') G.run.rests = (G.run.rests || 0) + 1;
    Keep.save('blind');                              // whoever leaves now will be waiting here
    S.hush = 0.35;                                   // a moment in the dark, for the first pictures to be made
  },
  // the weapon goes across the back, or hangs from it
  sheathe() {
    const w = p.weapon; p.rig.setHeld(null); p.rig.anim.armed = false; p.rig.anim.ease = true; p.rig.anim.shield = false; p.rig.anim.twoHand = false; p.rig.paint = null;
    if (S.slung) S.slung.parent.remove(S.slung); S.slung = null;
    if (!w) return; if (w.def.pair) { p.glove(); return; }          // gloves are not taken off for company
    const m = weaponModel(modelOf(w)), long = m.userData.carry === 'pole', big = m.userData.carry === 'heavy', q = 0.62;
    const up = long || big; m.rotation.set(up ? -Math.PI / 2 : Math.PI / 2, up ? q : -q, 0.3); const s =          // a pole or an axe with its head up; a blade or a gun point down, the grip at the shoulder
      long ? 0.86 : big ? 0.95 : 1.05; m.scale.setScalar(s); const lo = long ? 0.62 : big ? 0.42 : 0.3;
    if (up) m.position.set(-Math.sin(q) * lo, 0.06 - Math.cos(q) * lo, p.exo ? -0.42 : -0.235); else m.position.set(-Math.sin(q) * 0.42, 0.12 + Math.cos(q) * 0.42, p.exo ? -0.42 : -0.235); p.rig.bones.chest.add(m); S.slung = m;
  },
  // Everything of the hall is put away, and the pit is there again. Safe to call at any time.
  end() {
    if (!S) return;
    const below = S.phase !== 'gate' && S.phase !== 'down';
    if (S.gate) S.gate.target = 0;
    if (S.slung && S.slung.parent) S.slung.parent.remove(S.slung);
    if (below) { Blind.leave(); setMood('plain'); gfx.lampK = 1; gfx.dim = 0; }
    Terrain.hall = null; Lights.below = false; G.hall = null; delete document.body.dataset.hall; document.body.classList.remove('mending', 'screened'); Audio.below = 0;
    p.rig.anim.look = 0; p.rig.anim.nod = 0; p.rig.anim.ease = false; p.rig.anim.lookY = 0;
    UI.say(null); UI.fade(false); S = null; p.setHeld();
  },

  tick(dt, realDt) {
    S.t += dt; const A = p.rig.anim, busy = UI.open || G.paused, held = S.phase !== 'hall' || S.cine > 1.7 || S.hush > 0;
    if (S.hush > 0) { S.hush -= realDt; if (S.hush <= 0) UI.fade(false); }
    if (!S.titled && S.phase === 'hall' && S.cine < 2.8) { S.titled = true; UI.banner('Under the arena', 'The Blind', 'What the Eye cannot see', 3.4); }
    if (S.busy !== busy) { S.busy = busy; document.body.classList.toggle('screened', busy); }
    const want = !busy && !held; if (Input.gameplay !== want) { Input.gameplay = want; resetGameplayInput(); }
    if (dt <= 0) return;
    S.cine = Math.max(0, S.cine - dt);
    const mv = want ? screenToWorldDir(Input.move.x, Input.move.y) : { x: 0, z: 0 }, ml = Math.min(1, Math.hypot(mv.x, mv.z)), press = want && (Input.attack || Input.pickup || Input.jump);
    const use = want && (Input.pickup || Input.attack);
    let walkTo = null;
    if (S.phase === 'hall' && S.cine > 1.7) walkTo = [GATE.x + 3.1, 0.2, 2.3];
    if (S.phase === 'up') walkTo = [GATE.x - 1.4, 0, 4.2]; if (S.phase === 'out') walkTo = [WAYOUT.x, WAYOUT.z - 1.2, 3.4];

    A.look = 0;
    if (S.phase === 'sink' || S.phase === 'rise') { this.riding(dt); if (!S) return; }
    else if (S.talk) this.talking(dt, press || (want && ml > 0.6 && S.talk.t > 0.8 && !S.talk.ask));
    else if (S.kneel) this.kneeling(dt, press || ml > 0.3);
    else if (S.seat) this.sitting(dt, mv, ml, use);
    else {
      this.walker(dt, mv, ml, want, walkTo);
      this.spots(use, ml);
    }
    crowd.update(dt, p, S.talk ? S.talk.v : null);
    Shade.with(crowd.all).update();
    Blind.update(dt, p, () => { if (Math.hypot(p.x, p.z) < 16) Audio.play('drip', clamp01(1.15 - Math.hypot(p.x, p.z) / 16)); FX.ring(0, 0, 0.1, 1.5, 0.7, { y: 0.62, opacity: 0.5 }); });
    // now and then the stands roar, far overhead: it comes down as a rumble, and a little dust
    S.quake -= dt; if (S.quake < 0) {
      S.quake = 24 + Math.random() * 26; Audio.play('above'); FX.shake(0.1);
      for (let i = 0; i < 26; i++) { const x = p.x + (Math.random() - 0.5) * 24, z = p.z + (Math.random() - 0.5) * 24, y = groundAt(x, z); if (y > -20) FX.smoke(x, y + 5 + Math.random() * 6, z, 0.07 + Math.random() * 0.1, 1.5 + Math.random(), { pal: 'dust', vy: -2.6 - Math.random() * 2, grow: 0.6, drag: 0.2 }); }
    }
    // doors
    if (S.phase === 'up' && S.t > 0.95) { const c = game; this.end(); c.climb(); return; }
    if (S.phase === 'out' && S.t > 1.3) { const c = game; Keep.drop(); this.end(); c.toTitle(); return; }
    G.hall.prompt = S.talk || S.seat || S.kneel || held ? null : S.prompt;
    const part = PARTS.find((q) => q.in(p.x, p.y, p.z)); if (part.name && part !== S.part && S.cine <= 0) { S.part = part; G.hall.where = part.name; }
    if (S.cine <= 0) G.hall.name = 'The Blind'; else G.hall.where = '';           // not before all of it has been seen
    S.near = part.zoom;
  },

  walker(dt, mv, ml, free, walkTo) {
    const A = p.rig.anim, speed = PLAYER.speed * p.mods.speed; let vx = 0, vz = 0;
    if (walkTo) { const dx = walkTo[0] - p.x, dz = walkTo[1] - p.z, l = Math.hypot(dx, dz); if (l > 0.08) { vx = (dx / l) * Math.min(walkTo[2], l * 6); vz = (dz / l) * Math.min(walkTo[2], l * 6); p.facing = angDamp(p.facing, Math.atan2(dz, dx), 9, dt); } p.x += vx * dt; p.z += vz * dt; }
    else {
      if (free && Input.roll && !p.rolling) {
        let dx, dz; if (Input.rollDir) { const d = screenToWorldDir(Input.rollDir.x, Input.rollDir.y); dx = d.x; dz = d.z; } else if (ml > 0.2) { dx = mv.x; dz = mv.z; } else { dx = Math.cos(p.facing); dz = Math.sin(p.facing); }
        const l = Math.hypot(dx, dz) || 1; p.rolling = { t: 0, dur: PLAYER.rollTime, dx: dx / l, dz: dz / l, slide: null }; p.facing = Math.atan2(dz, dx); Audio.play('roll'); FX.dust(p.x, p.z, 4, p.y + 0.1);
      }
      if (free && Input.jump && p.grounded && !p.rolling) { p.vy = PLAYER.jumpVel; p.grounded = false; Audio.play('jump'); FX.dust(p.x, p.z, 3, p.y + 0.1); p.rig.squash = 0.22; }
      if (p.rolling) { const R = p.rolling; R.t += dt; const k = PLAYER.rollSpeed * (1 - 0.55 * (R.t / R.dur)); vx = R.dx * k; vz = R.dz * k; if (R.t >= R.dur) p.rolling = null; }
      else { vx = mv.x * speed; vz = mv.z * speed; if (ml > 0.12) p.facing = angDamp(p.facing, Math.atan2(mv.z, mv.x), 20, dt); }
      const x0 = p.x, z0 = p.z, n = Math.max(1, Math.ceil((Math.hypot(vx, vz) * dt) / 0.2)); for (let i = 0; i < n; i++) walk(p, (vx * dt) / n, (vz * dt) / n, !p.grounded);
      vx = (p.x - x0) / dt; vz = (p.z - z0) / dt;
    }
    const g = groundAt(p.x, p.z), floor = g > -20 ? g : p.y;
    if (p.grounded) { if (floor < p.y - 0.6) { p.grounded = false; p.vy = 0; } else p.y = floor; }
    else { p.vy -= PLAYER.gravity * dt; p.y += p.vy * dt; if (p.vy <= 0 && p.y <= floor) { p.y = floor; p.grounded = true; p.rig.squash = -0.2; Audio.play('land'); FX.dust(p.x, p.z, 5, p.y + 0.1); p.vy = 0; } }
    p.speedNow = Math.hypot(vx, vz);
    A.moving = damp(A.moving, p.grounded && !p.rolling ? clamp01(p.speedNow / 5) : 0, 14, dt);
    if (p.rolling) { A.action = 'roll'; A.u = p.rolling.t / p.rolling.dur; } else if (!p.grounded) { A.action = 'jump'; A.u = clamp(-p.vy / 8, -1, 1); } else A.action = A.moving < 0.12 ? 'cross' : 'idle';
    if (A.action === 'cross' && (S.still = (S.still || 0) + dt) < 5) A.action = 'behold'; else if (A.action !== 'cross') S.still = 0;          // at ease, not on guard: and after a while the arms are folded
    if (p.grounded && A.moving > 0.4) { step -= dt * p.speedNow; if (step <= 0) { step = 1.55; Audio.play('step'); } }
    this.place(dt);
  },
  place(dt) {
    p.root.position.set(p.x, p.y, p.z); p.root.rotation.y = Math.PI / 2 - p.facing; p.root.visible = true; p.rig.update(dt, p.speedNow);
  },

  // ---- what is near enough to do something with ----
  spots(use, ml) {
    S.prompt = null;
    if (S.phase !== 'hall' || S.cine > 1.2 || !p.grounded) return;
    let best = null, bd = 1e9;
    const offer = (d, reach, x, z, o) => { if (d > reach) return; const turn = Math.abs(angDiff(p.facing, Math.atan2(z - p.z, x - p.x))), k = d / reach + turn * 0.18; if (k < bd) { bd = k; best = o; } };
    for (const v of crowd.all) if (Math.abs(v.y - p.y) < 1.4) offer(Math.hypot(v.x - p.x, v.z - p.z), v.act === 'spar' ? 2.1 : 2.6, v.x, v.z, { text: 'Talk to ' + SAY[v.id].name.split(',')[0].split(' the ')[0], short: 'Talk', fn: () => this.greet(v) });
    if (Math.abs(p.y) < 0.5) { const d = Math.hypot(p.x, p.z); offer(d - WELL.r, 1.7, 0, 0, { text: 'Rest at the Well', short: 'Rest', fn: () => this.kneel() }); }
    for (const q of SEATS) if (Math.abs(q.y - p.y) < 0.5) offer(Math.hypot(q.at[0] - p.x, q.at[1] - p.z) + 0.3, 1.9, q.at[0], q.at[1], { text: 'Sit down', short: 'Sit', fn: () => this.sit(q) });
    if (Math.abs(p.y - NAMES.y) < 0.5) offer(Math.hypot((p.x - NAMES.x) * 0.8, (p.z - NAMES.z) * 0.62) + 0.4, 2.4, NAMES.x, NAMES.z, { text: 'Read the names', short: 'Read', fn: () => UI.deeds(true) });
    const up = { text: G.run.fresh ? 'Go up, into the pit' : `Go up: ${runName(G.run.plus + 1)}`, short: 'Go up', fn: () => this.askUp() }, out = { text: 'Walk out into the desert', short: 'Leave', fn: () => this.askOut() };
    if (p.y > 7) offer(Math.abs(p.z) < 2.6 ? p.x - GATE.x + 0.4 : 99, 4.4, GATE.x, 0, up);
    if (p.y > 2 && p.y < 3) offer(Math.hypot(p.x - WAYOUT.x, (p.z - WAYOUT.z) * 0.8), 4.0, WAYOUT.x, WAYOUT.z, out);
    // whoever simply walks into a doorway is asked as well: once, until they have stepped back
    if (p.y < -2 && p.x < 12 && p.z > 16) offer(Math.hypot(p.x - 10.4, (p.z - HOIST.z) * 0.8), 2.6, HOIST.x, HOIST.z, { text: Profile.d.gyre.seen ? `Ride down: ${turnName(Profile.d.gyre.turn)}` : 'Ride down into the dark', short: 'Go down', fn: () => this.sink() });
    if (Profile.d.rack.length && Math.abs(p.y - ARMS_AT.y) < 0.5) offer(Math.hypot(p.x - ARMS_AT.x, p.z - ARMS_AT.z) + 0.2, 2.2, ARMS_AT.x, ARMS_AT.z, { text: 'Take a weapon from the rack', short: 'Take', fn: () => this.arm() });
    const at = p.y > 7 && p.x < GATE.x + 0.75 && Math.abs(p.z) < 1.8 ? up : p.y > 2 && p.y < 3 && p.z < WAYOUT.z + 1.25 && Math.abs(p.x - WAYOUT.x) < 2.8 ? out : null;
    if (!at) S.asked = false; else if (!S.asked && ml > 0.4) { S.asked = true; at.fn(); return; }
    if (!best) return;
    S.prompt = { act: 'pickup', key: glyph('pickup'), text: best.text, short: best.short };
    if (use) best.fn();
  },
  // ---- the lift, and what lies under it ----
  sink() { S.phase = 'sink'; S.t = 0; p.rolling = null; p.speedNow = 0; Audio.play('step'); },
  riding(dt) {
    const A = p.rig.anim, down = S.phase === 'sink'; let d = 0; p.rolling = null; p.grounded = true; p.vy = 0;
    if (down) {
      const k = clamp01(S.t / 0.75); if (S.t < 0.75) { const dx = HOIST.x - p.x, dz = HOIST.z - p.z, l = Math.hypot(dx, dz), s = Math.min(l, dt * 5); if (l > 0.02) { p.x += (dx / l) * s; p.z += (dz / l) * s; p.facing = angDamp(p.facing, Math.atan2(dz, dx), 12, dt); } p.speedNow = l > 0.1 ? 4 : 0; } else { p.x = damp(p.x, HOIST.x, 8, dt); p.z = damp(p.z, HOIST.z, 8, dt); p.speedNow = 0; p.facing = angDamp(p.facing, 0.8, 4, dt); }
      if (S.t > 0.9 && !S.winch) { S.winch = true; Audio.play('gate'); } d = 9 * Math.max(0, (S.t - 0.9) / 2) ** 2; void k;
      if (S.t > 1.9 && !S.dark) { S.dark = true; UI.fade(true); }
      if (S.t > 2.7) { const c = game; Keep.save('blind'); this.end(); c.descend(); return; }
    } else {
      if (!S.winch) { S.winch = true; Audio.play('gate'); }
      const k = clamp01(S.t / 2.4); d = 9 * (1 - smooth(k)); p.speedNow = 0;
      if (k >= 1) { if (!S.landed) { S.landed = true; Audio.play('land'); FX.shake(0.12); } const l = 9.6 - p.x; if (l > -0.05) { S.phase = 'hall'; S.t = 0; S.cine = 0; } else { p.x -= Math.min(-l, dt * 4.4); p.speedNow = 4.4; p.facing = angDamp(p.facing, Math.PI, 12, dt); } }
    }
    Blind.hoist.set(d); p.y = HOIST.y - d; A.action = 'idle'; A.moving = damp(A.moving, clamp01(p.speedNow / 5), 12, dt); this.place(dt);
  },
  // ---- the rack: one of the epic weapons brought up from below, for the one in the hand ----
  arm() {
    UI.armsRack({
      list: Profile.d.rack, mine: p.weapon && p.weapon.epic ? p.weapon.epic.id : null, aside: G.run.aside || null,
      take: (id) => {
        const w = p.weapon; if (w && !(w.epic && Profile.d.rack.includes(w.epic.id))) G.run.aside = w;           // what was not from the rack is kept beside it
        if (id === null) { p.weapon = G.run.aside; G.run.aside = null; } else { p.weapon = makeWeapon('', 1, id); p.tune(p.weapon); }
        this.sheathe(); Audio.play('pickup'); Audio.play('epic'); FX.ring(p.x, p.z, 0.3, 1.8, 0.35, { y: p.y }); Keep.save('blind'); UI.toast(p.weapon.name, p.weapon.epic ? p.weapon.epic.desc : 'Yours again', p.weapon.epic || undefined);
      },
    });
  },
  askUp() {
    const more = runName(G.run.plus + 1), go = () => { if (!S) return; S.phase = 'up'; S.t = 0; p.rolling = null; UI.fade(true); Audio.play('horn'); };
    if (G.run.fresh) { UI.confirm('Go up into the pit?', 'Ten rounds, from the first. You keep your weapon, your upgrades and your credits. But whoever falls up there stays down: there is no camp to wake at.', 'Enter the Pit', go, 'Stay here'); return; }
    UI.confirm(`Go back up for ${more}?`, 'Ten harder rounds. You keep your weapon, your upgrades, your boons and your credits, and every round pays double.', `Start ${more}`, go, 'Stay here');
  },
  askOut() {
    UI.confirm('Walk out into the desert?', `${G.run.fresh ? 'You owe the pit nothing.' : 'Your victory stands.'} Your laurels are yours to keep. This run ends here.`, 'Walk out', () => { if (!S) return; S.phase = 'out'; S.t = 0; p.rolling = null; UI.fade(true); }, 'Stay here');
  },

  // ---- words ----
  greet(v) {
    const W = SAY[v.id], st = G.run.stats, bosses = G.run.rounds.slice(0, G.run.round).filter((r) => r.boss), last = bosses[bosses.length - 1];
    const f = { fresh: !!G.run.fresh, plus: G.run.plus, rounds: G.run.round, kills: st.kills, execs: st.executions, mounts: st.mounts, deflects: st.deflects, boss: last && /worm|devour/i.test(last.boss + last.name + last.type) ? 'worm' : 'champion' };
    const n = S.heard[v.id] || 0; S.heard[v.id] = n + 1;
    const lines = n === 0 ? W.first(f) : [W.more[(n - 1 + Math.max(0, (G.run.rests || 0) - 1)) % W.more.length](f)];
    S.talk = { v, name: W.name, lines, i: 0, t: 0, store: !!W.store }; S.still = 0; UI.say(W.name, lines[0], 1 < lines.length); Audio.play('ui'); p.rolling = null;
  },
  talking(dt, press) {
    const T = S.talk, A = p.rig.anim, v = T.v; T.t += dt;
    p.speedNow = 0; A.moving = damp(A.moving, 0, 14, dt); A.action = 'behold'; if (!p.grounded) p.y = groundAt(p.x, p.z); p.facing = angDamp(p.facing, Math.atan2(v.z - p.z, v.x - p.x), 9, dt); this.place(dt);
    if (!press || T.t < 0.25) return;
    if (UI.sayAll()) { T.t = 0.1; return; }                  // the first press shows the rest of a line still being spoken
    if (++T.i < T.lines.length) { T.t = 0; UI.say(T.name, T.lines[T.i], T.i + 1 < T.lines.length); Audio.play('ui'); return; }
    UI.say(null); S.talk = null; Input.gameplay = false; resetGameplayInput();
    if (T.store) UI.store(() => {});
  },
  // ---- the Well ----
  kneel() {
    const a = Math.atan2(p.z, p.x), r = WELL.r + 0.62; S.kneel = { t: 0, x: Math.cos(a) * r, z: Math.sin(a) * r, done: false }; p.rolling = null; document.body.classList.add('mending');
  },
  kneeling(dt, up) {
    const K = S.kneel, A = p.rig.anim, w = p.weapon; K.t += dt; p.speedNow = 0; A.moving = damp(A.moving, 0, 14, dt);
    p.x = damp(p.x, K.x, 9, dt); p.z = damp(p.z, K.z, 9, dt); p.facing = angDamp(p.facing, Math.atan2(-p.z, -p.x), 9, dt); A.action = 'bow'; A.look = K.t > 2.2 ? 0.5 + 0.5 * Math.sin((K.t - 2.2) * 0.5) ** 2 : 0; this.place(dt);
    if (K.t > 0.9 && !K.done) {
      K.done = true; Audio.play('well'); p.heal(p.maxHp); p.stamina = p.maxStamina; if (w) { if (w.maxDur) w.dur = w.maxDur; if (w.maxAmmo) w.ammo = w.maxAmmo; }
      for (let i = 0; i < 22; i++) { const q = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 2.9; FX.spawn(Math.cos(q) * r, 0.7, Math.sin(q) * r, 0, 1.2 + Math.random() * 2, 0, 0.9 + Math.random() * 0.8, 0.07, 0.4, 0, 0.4, 0x8effe0, 0x18a088); }
      FX.ring(0, 0, 0.4, 3.2, 0.9, { y: 0.64 }); UI.toast('Rested', w ? `Your wounds have closed, and ${w.epic ? w.name : 'the ' + w.name} ${w.def.pair ? 'are' : 'is'} as good as new` : 'Your wounds have closed');
    }
    if (up && K.t > 1.1) { S.kneel = null; document.body.classList.remove('mending'); }
  },
  // ---- a seat ----
  sit(q) { S.seat = { q, t: 0 }; p.rolling = null; Audio.play('step'); },
  sitting(dt, mv, ml, use) {
    const Q = S.seat, q = Q.q, A = p.rig.anim; Q.t += dt; p.speedNow = 0; A.moving = damp(A.moving, 0, 14, dt);
    p.x = damp(p.x, q.at[0], 10, dt); p.z = damp(p.z, q.at[1], 10, dt); p.y = q.y; p.facing = angDamp(p.facing, q.face, 10, dt); A.action = Q.t > 0.12 ? q.act : 'idle'; A.seat = q.seat || 0; A.lookY = damp(A.lookY, Math.sin(Q.t * 0.4) * 0.5, 2, dt); this.place(dt);
    if (Q.t > 0.5 && (use || ml > 0.4)) { const a = q.off ?? q.face; A.lookY = 0; p.x = q.at[0] + Math.cos(a) * 0.72; p.z = q.at[1] + Math.sin(a) * 0.72; p.y = groundAt(p.x, p.z); S.seat = null; }
  },

  // ---- the picture ----
  camera(realDt) { if (!S || !this.below) return false; this.shot(realDt, false); return true; },
  shot(realDt, cut) {
    const T = S.talk, wide = gfx.w / gfx.h; let x = p.x, y = p.y + 0.7, z = p.z, zoom = (S.near || 0.6) * (gfx.low ? 1.16 : 1), rate = 3.2;
    if (T) { x = lerp(p.x, T.v.x, 0.5); z = lerp(p.z, T.v.z, 0.5); y = lerp(p.y, T.v.y, 0.5) + (wide < 1 ? 0.4 : 0.2); zoom = 1.5; }
    else if (S.kneel) { x = p.x * 0.72; z = p.z * 0.72; zoom = 1.15; } else if (S.seat) zoom = 1.05;
    // the first sight of it: all of it at once, and then down to the one who has just come in
    const far = S.cine <= 0 ? 0 : cut ? 1 : smooth(clamp01((S.cine - 0.2) / 2.2));
    if (S.phase === 'sink' || S.phase === 'rise') { zoom = 0.92; y = HOIST.y + 0.7 + (p.y - HOIST.y) * 0.55; rate = 6; }
    if (far > 0) { const z0 = wide < 1 ? 0.2 : 0.235; x = lerp(x, -2.5, far); y = lerp(y, 0.6, far); z = lerp(z, 0.5, far); zoom = lerp(zoom, z0 + 0.006 * (5.6 - S.cine), far); rate = 40; }
    if (S.phase === 'up') zoom = 0.8;
    const k = cut ? 1e6 : rate, d = Math.max(realDt, 1e-4);
    cam.tx = damp(cam.tx, x, k, d); cam.ty = damp(cam.ty, y, k, d); cam.tz = damp(cam.tz, z, k, d); cam.zoom = damp(cam.zoom, zoom, cut ? 1e6 : far > 0 ? 40 : 2, d);
    if (G.paused) {
      if (Input.panX || Input.panY) { const u = cam.viewH / gfx.h, q = screenToWorldDir(-Input.panX * u, (Input.panY * u) / 0.57735); cam.panX += q.x; cam.panZ += q.z; }
      if (Input.zoomMul !== 1) cam.zoomUser *= Input.zoomMul; if (Input.recenter) { cam.panX = cam.panZ = 0; cam.zoomUser = 1; } clampPan();
    } else { cam.panX = damp(cam.panX, 0, 7, d); cam.panZ = damp(cam.panZ, 0, 7, d); cam.zoomUser = damp(cam.zoomUser, 1, 7, d); }
    updateLights(d, p.x, p.y, p.z); updateCamera(G.dt || d, d, 0.4); Blind.look(p, d);
  },
};
