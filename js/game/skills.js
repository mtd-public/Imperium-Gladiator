// What a gladiator learns by fighting. Unlike the wares of the store and the armory a skill is no larger number: it is a move, or
// a rule of the fight that no longer holds for them. Four branches, one for each way to fight. Every one begins with a single skill,
// parts in two, and ends in one that either way leads to.
//
// Skills are paid for with skill points, and points come from fighting: from whoever is felled, from every round survived, and most
// of all from fighting well (gain(), called wherever that is noticed). They are kept by the Profile, and so by whoever falls.
//
// What a skill does stands where it happens: Skills.knows('...') in player.js, guard.js, enemy.js and execute.js.

import { G } from '../state.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { Profile } from './progress.js';

// needs: any one of these opens it. at: its place in the branch, from the left and from the top. The signs are in ui/skillicons.js
export const BRANCHES = [
  { id: 'shield', name: 'Shield', motto: 'Hold your ground', skills: [
    { id: 'breath', name: 'Steady Breath', cost: 1, at: [1, 0], needs: [], desc: 'Stamina comes back at its full pace while you block.' },
    { id: 'eye', name: 'Long Eye', cost: 1, at: [0, 1], needs: ['breath'], desc: 'You have half as long again to turn a block into a parry.' },
    { id: 'wide', name: 'Wide Guard', cost: 1, at: [2, 1], needs: ['breath'], desc: 'Your block covers both your sides, not only what is in front of you.' },
    { id: 'ring', name: 'Ringing Steel', cost: 2, at: [0, 2], needs: ['eye'], desc: 'A parry throws back everybody around you and shakes their footing, not only whoever struck.' },
    { id: 'wall', name: 'The Wall', cost: 2, at: [2, 2], needs: ['wide'], desc: 'Red blows no longer go through your block. They cost stamina, and nothing else.' },
    { id: 'red', name: 'Turn the Red', cost: 3, at: [1, 3], needs: ['ring', 'wall'], desc: 'Block at the last moment, and even a red blow is parried.' },
  ] },
  { id: 'blade', name: 'Blade', motto: 'Never let up', skills: [
    { id: 'great', name: 'Great Blow', cost: 1, at: [1, 0], needs: [], desc: 'New move. While you block, hold Attack instead of kicking: you draw back for one huge blow. Let go when the weapon flashes.' },
    { id: 'unrest', name: 'No Rest', cost: 1, at: [0, 1], needs: ['great'], desc: 'The last blow of a chain, struck in time, needs no rest: the next chain begins at once, as hard as the last one ended.' },
    { id: 'veins', name: 'Open Veins', cost: 1, at: [2, 1], needs: ['great'], desc: 'Counters, and the last blow of a chain, leave a wound that bleeds for five seconds.' },
    { id: 'wave', name: 'Flying Cut', cost: 2, at: [0, 2], needs: ['unrest'], desc: 'The last blow of a chain, struck in time, flies on through the air and cuts whoever stands in its way.' },
    { id: 'sunder', name: 'No Mercy', cost: 2, at: [2, 2], needs: ['veins'], desc: 'Staggered foes are hurt far more, and every blow you land on one gives you back stamina.' },
    { id: 'flow', name: 'Flow', cost: 3, at: [1, 3], needs: ['wave', 'sunder'], desc: 'Strike a whole chain in time, and for six seconds your blows are faster and cost no stamina.' },
  ] },
  { id: 'wind', name: 'Wind', motto: 'Be elsewhere', skills: [
    { id: 'light', name: 'Light Feet', cost: 1, at: [1, 0], needs: [], desc: 'A sidestep costs half as much, and another may follow at once.' },
    { id: 'behind', name: 'Blind Side', cost: 1, at: [0, 1], needs: ['light'], desc: 'With any weapon, blows from behind are half as hard again and shake a foe twice as much.' },
    { id: 'star', name: 'Falling Star', cost: 1, at: [2, 1], needs: ['light'], desc: 'When you strike from a jump, the ground shakes: everybody around you loses some of their footing.' },
    { id: 'still', name: 'Held Breath', cost: 2, at: [0, 2], needs: ['behind'], desc: 'Dodge at the last moment, and all foes near you are slowed for two seconds.' },
    { id: 'reap', name: 'Reaper', cost: 2, at: [2, 2], needs: ['star'], desc: 'Sliding blows cost nothing. Whoever you pass loses half their footing, and each one gives you back stamina.' },
    { id: 'shade', name: 'Shadow', cost: 3, at: [1, 3], needs: ['still', 'reap'], desc: 'Sidestep at the last moment and you stand behind whoever struck at you.' },
  ] },
  { id: 'blood', name: 'Blood', motto: 'Pay them back', skills: [
    { id: 'thirst', name: 'Thirst', cost: 1, at: [1, 0], needs: [], desc: 'You have twice as long to win back lost health, and a parry wins it back at once.' },
    { id: 'show', name: 'For the Crowd', cost: 1, at: [0, 1], needs: ['thirst'], desc: 'After an execution you hit half as hard again for six seconds.' },
    { id: 'cry', name: 'War Cry', cost: 1, at: [2, 1], needs: ['thirst'], desc: 'New move. Press Wrath while you block: for a quarter of the gauge a shout breaks off their blows and shakes everyone near you.' },
    { id: 'half', name: 'Short Fuse', cost: 2, at: [0, 2], needs: ['show'], desc: 'You need not wait for a full gauge: from half of it on, Wrath can be unleashed, and lasts for as long as there is of it.' },
    { id: 'corner', name: 'Cornered', cost: 2, at: [2, 2], needs: ['cry'], desc: 'Below a third of your health your blows shake foes half as much again, and every counter heals you.' },
    { id: 'last', name: 'Last Word', cost: 3, at: [1, 3], needs: ['half', 'corner'], desc: 'Once in a round, the blow that would kill you unleashes your Wrath instead.' },
  ] },
];
export const SKILLS = BRANCHES.flatMap((b) => b.skills.map((s) => ({ ...s, branch: b.id })));
const BY_ID = new Map(SKILLS.map((s) => [s.id, s]));
export const skillOf = (id) => BY_ID.get(id);
const ALL = SKILLS.reduce((n, s) => n + s.cost, 0);

// what the next point costs: a little more than the one before
const FAME = 0.35;
const PRICE = { first: 90, more: 7 };
// what is worth how much. A kill is worth more the more the crowd pays for it (see die in enemy.js)
export const LESSON = { parry: 7, answer: 5, dodge: 4, reel: 6, execute: 6, round: 34, crown: 90 };

export const Skills = {
  knows: (id) => Profile.d.skills.includes(id),
  get known() { return Profile.d.skills.filter((id) => BY_ID.has(id)); },
  get spent() { return this.known.reduce((n, id) => n + BY_ID.get(id).cost, 0); },
  get left() { return Math.max(0, Profile.d.points - this.spent); },            // points to spend
  get whole() { return Profile.d.points >= ALL; },                                // nothing left to earn points for
  // Foes hit harder at whoever is known to be good: by this much, with everything learned. Never by as much as the skills are worth
  get fame() { return 1 + (FAME * this.spent) / ALL; },
  get price() { return PRICE.first + PRICE.more * Profile.d.points; },
  get share() { return this.whole ? 1 : Math.min(1, Profile.d.xp / this.price); },
  open: (s) => !s.needs.length || s.needs.some((id) => Skills.knows(id)),
  can(s) { return !this.knows(s.id) && this.open(s) && this.left >= s.cost; },
  learn(id) {
    const s = BY_ID.get(id);
    if (!s || !this.can(s)) return false;
    Profile.d.skills.push(id); Profile.save(); return true;
  },
  // everything unlearned at once, and every point back
  forget() { Profile.d.skills = []; Profile.save(); },

  // n: what has been learned from something just done
  gain(n) {
    const run = G.run; if (!run || !(n > 0) || this.whole) return;
    Profile.d.xp += n * (run.pay > 1 ? 1.5 : 1);
    while (!this.whole && Profile.d.xp >= this.price) {
      Profile.d.xp -= this.price; Profile.d.points++; Profile.save(); run.points = (run.points || 0) + 1;
      const p = G.player; if (!p) continue;
      FX.text(p.x, p.y + 3.4, p.z, 'SKILL POINT', 'word gold'); Audio.play('bell'); if (G.game.tell) G.game.tell('Skill point earned', G.state === 'play' ? 'Pause to spend it, or wait for the armory' : 'Spend it in the armory');
    }
  },
};
