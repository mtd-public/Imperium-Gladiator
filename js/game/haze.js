// Worm Dust, and what it does. The dust is amber. What it makes one see is violet, and nothing violet has to be there.
//
// How much of it the gladiator has breathed is a number from 0 to 1. It does no harm by itself. From DOUBLES on every third of them
// comes twice, and the second one is air: no shadow, no footprints, and it bursts at a touch. From DOORS on four walls of the
// Dust Works are not there any more. When it is full the room begins to turn, and vitae runs out of them until it has gone down.
// So the drug is a key as well: the long way is for the sober, and the short one for whoever dares.

import { G } from '../state.js';
import { SHADES } from '../config.js';
import { TAU, clamp01, damp, rand } from '../core/util.js';
import { gfx, setMood } from '../core/gfx.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { Fumes } from '../world/fumes.js';
import { Terrain } from '../world/terrain.js';
import { VENTS, VENT_R, driftAt } from '../world/gyremap.js';
import { spawnEnemy } from './enemy.js';
import { UI } from '../ui/ui.js';

export const DOUBLES = 0.35, DOORS = 0.6, FULL = 0.995, EBB = 0.8;
export const UP = { drift: 0.1, cloud: 0.25, dose: 0.35 }, DOWN = { air: 0.05, vent: 0.5 };          // in a second; a dose is all at once
const still = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

// ---- in the air: a cloud of it hangs for a while. Whoever stands in it breathes it (Player.choke); it takes no vitae from anybody
export function puff(x, z, o = {}) {
  const gy = Terrain.heightAt(x, z), y = o.y ?? (gy > -30 ? gy : G.player ? G.player.y : 0), r = o.r ?? 1.8, A = SHADES.dust;
  const old = G.hazards.filter((h) => h.kind === 'cloud'); if (old.length > 8) old[0].retire();
  const c = Fumes.add(x, y, z, { r, high: o.high ?? 0.45 + r * 0.3, hue: 'dust' }), lamp = FX.light(x, y + 0.9, z, { color: A.core, r: r * 1.8, power: 0, flicker: 0.12 });
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + rand(-0.3, 0.3), v = rand(2, 4) * r / 2.6; FX.smoke(x + Math.cos(a) * 0.3, y + rand(0.3, 0.8), z + Math.sin(a) * 0.3, rand(0.2, 0.34), rand(0.5, 0.8), { pal: 'worm', vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: rand(0.6, 2), drag: 2.6, grow: 2.2 }); }
  if (!o.quiet) Audio.play('puff');
  const h = {
    kind: 'cloud', x, z, r, y, t: o.dur ?? 3, dead: false, cloud: c,
    update(dt) { h.t -= dt; const on = h.t > 0; c.k = damp(c.k, on ? 1 : 0, on ? 8 : 2.3, dt); lamp.power = c.k * 0.45; if (!on && c.k < 0.02) h.dead = true; },
    retire() { h.t = Math.min(h.t, 0); }, dispose() { c.dead = true; c.k = 0; lamp.dead = true; },
  };
  G.hazards.push(h); return h;
}

export const High = {
  k: 0, room: '', deep: false, told: {}, roll: 0, spark: 0,
  get on() { return this.k > 0.004; },
  get open() { return this.deep; },                                 // are the walls that are not there gone?

  tide: null, wait: [],                                              // the dust that comes in from the walls of the Retort (highest.js); and what is still to come
  later(t, fn) { this.wait.push({ t, fn }); },
  reset(room = '') { this.tide = null; this.wait.length = 0; this.k = 0; this.see = false; this.deep = false; this.room = room; this.turning = 0; this.lean(0); this.clear(); },
  // all at once: a flask, a needle, a mouthful
  dose(n) {
    const p = G.player; if (!p || !p.alive || !Terrain.deep) return; this.breathe(n);
    FX.star(p.x, p.y + 1.7, p.z, 1.1, 'high', { dur: 0.14, points: 9 }); FX.ring(p.x, p.z, 0.4, 2.2, 0.4, { y: p.y, color: SHADES.high.core }); Audio.play('well');
  },
  breathe(n) { const p = G.player; this.k = clamp01(this.k + n * ((p.mods && p.mods.dust) ?? 1)); this.fresh = 0.35; },

  // mood: that of the place they are in when their head is clear
  tick(dt, mood) {
    const p = G.player, at = p.mount || p; this.room = mood; this.fresh = (this.fresh || 0) - dt;
    for (const q of [...this.wait]) if ((q.t -= dt) <= 0) { this.wait.splice(this.wait.indexOf(q), 1); q.fn(); }
    if (!p.alive) { this.lean(0); return; }
    const vent = p.grounded && VENTS.some(([x, z]) => Math.hypot(at.x - x, at.z - z) < VENT_R + 0.35);
    this.airy = vent; const T = this.tide, drift = !vent && at.grounded !== false && at.y < 1 && (driftAt(at.x, at.z) > 0.25 || (T && Math.hypot(at.x - T.x, at.z - T.z) > T.r));
    if (vent) this.k = Math.max(0, this.k - DOWN.vent * dt); else if (drift) this.breathe(UP.drift * dt); else if (this.fresh <= 0) this.k = Math.max(0, this.k - DOWN.air * dt);
    if (vent && this.k > 0.02 && Math.random() < dt * 16) FX.smoke(at.x + rand(-0.5, 0.5), at.y + rand(0.2, 1), at.z + rand(-0.5, 0.5), rand(0.14, 0.26), 0.6, { pal: 'high', vy: rand(2, 4), grow: 1.6 });
    if (drift && p.speedNow > 1 && Math.random() < dt * 9) FX.smoke(at.x + rand(-0.4, 0.4), at.y + 0.15, at.z + rand(-0.4, 0.4), rand(0.14, 0.26), rand(0.5, 0.9), { pal: 'worm', vy: rand(0.4, 1), grow: 2 });

    // what they see. Each of these ends a little later than it began, so that nothing flickers
    const see = this.k > (this.see ? DOUBLES - 0.08 : DOUBLES); if (see !== this.see) { this.see = see; setMood(see ? 'high' : mood, see ? 2.2 : 3); if (see) this.say('see', 'Worm Dust', 'Not everything you see casts a shadow'); else this.clear(); }
    const deep = this.k > (this.deep ? DOORS - 0.06 : DOORS); if (deep !== this.deep) { this.deep = deep; if (deep) { this.say('deep', 'Some of these walls were never here', 'Look for violet in the joints'); Audio.play('well'); } }
    if (see) this.twice(dt);
    // the room turns; and their blood goes with it
    const full = this.k >= FULL || (this.full && this.k > EBB); if (full && !this.full) this.say('full', 'Too much of it', 'Vitae runs out of you until your head is clearer. Grates in the floor blow clean air'); this.full = full;
    if (full) { p.hp = Math.max(1, p.hp - 2.6 * dt); if ((this.spark -= dt) < 0) { this.spark = 0.4; FX.spawn(p.x + rand(-0.3, 0.3), p.y + rand(0.8, 1.6), p.z + rand(-0.3, 0.3), 0, rand(0.6, 1.4), 0, 0.7, rand(0.08, 0.14), 1, -1, p.y, SHADES.high.hot, SHADES.high.mid); } }
    this.turning = damp(this.turning || 0, full ? 1 : clamp01((this.k - 0.45) / 0.55) * 0.35, 1.2, dt); this.lean(this.turning);
  },
  say(id, a, b) { if (this.told[id]) return; this.told[id] = true; UI.toast(a, b); },
  // The picture leans over, slowly, one way and the other. Never where somebody has asked for less of that.
  lean(k) {
    const c = gfx.renderer && gfx.renderer.domElement; if (!c) return; if (still.matches || (G.settings && G.settings.shake === 0)) k = 0;
    if (k < 0.004) { if (this.leans) { this.leans = false; c.style.transform = ''; } return; }
    this.leans = true; const t = G.time; c.style.transform = `rotate(${(Math.sin(t * 0.55) * 2.4 * k).toFixed(3)}deg) scale(${(1 + 0.075 * k + 0.012 * k * Math.sin(t * 0.8)).toFixed(4)})`;
  },

  // ---- those who are not there ----
  clear() { for (const e of G.enemies) if (e.type === 'double' && e.alive) e.die({ noLoot: true, noReward: true }); },
  twice(dt) {
    if ((this.twiceT = (this.twiceT || 0) - dt) > 0) return; this.twiceT = 0.7;
    const p = G.player, there = G.enemies.filter((e) => e.type === 'double' && e.alive), room = 4 - there.length; if (room <= 0) return;
    const e = G.enemies.find((q) => q.alive && !q.asleep && q.rig && !q.boss && q.type !== 'double' && !q.twin && Math.hypot(q.x - p.x, q.z - p.z) < 15 && (q.third ??= (this.count = (this.count || 0) + 1) % 3 === 1));
    if (e) double(e);
  },
};
// The likeness of somebody, a step beside them. It comes on as they do, and strikes as they do, and there is nothing in the blow.
export function double(e, o = {}) {
  const side = o.ang ?? e.facing + (Math.random() < 0.5 ? 1.4 : -1.4), far = o.far ?? 1.3; let x = e.x + Math.cos(side) * far, z = e.z + Math.sin(side) * far; if (Terrain.heightAt(x, z) < e.y - 0.6) { x = e.x; z = e.z; }
  const d = spawnEnemy('double', x, z, { silent: true, of: e }); e.twin = d; d.facing = e.facing; d.life = o.life ?? 1e9;
  FX.star(x, e.y + 1, z, 1.2, 'high', { dur: 0.16, points: 9 }); return d;
}
