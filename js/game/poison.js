// Poison that somebody lets out: the clouds of the Censer Bearers, the Blisters and the young worms, and the gladiator's own.
// Theirs has the colour of the place it comes from, and the gladiator chokes in it (player.js: choke). The gladiator's is
// always the blue-green of verdigris: it does them no harm, and gets into the blood of every foe who stands in it.

import { G } from '../state.js';
import { ACCENT, FUMES } from '../config.js';
import { TAU, rand, damp } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { Fumes, HUES } from '../world/fumes.js';
import { Terrain } from '../world/terrain.js';

const body = (e) => e.proxy || e;                            // the worms are hit in one of their parts, and suffer as a whole

// In the blood of a foe. It works in silence (Enemy.suffer), and holds as long as more of it keeps coming.
// adds: every dose comes on top of the last one, up to `most`. leaps: from the dead to whoever is near them
export function sicken(e, dps, dur = 3.5, o = {}) {
  const b = body(e); if (!b.alive || b.tamed || b.gift) return;
  const was = b.sickT > 0 ? b.sickDps || 0 : 0;
  if (!was) for (let i = 0; i < 4; i++) FX.smoke(e.x + rand(-0.5, 0.5) * e.r, e.y + rand(0.3, 0.8) * (e.height || 2), e.z + rand(-0.5, 0.5) * e.r, rand(0.14, 0.22), rand(0.4, 0.7), { pal: 'fume_bane', vy: rand(0.8, 1.6), grow: 1.9 });
  b.sickT = Math.max(b.sickT || 0, dur); b.sickDps = o.adds ? Math.min(o.most || 16, was + dps) : Math.max(was, dps); b.sickAt = e; b.sickLeaps = !!o.leaps || (was > 0 && !!b.sickLeaps);
}
// whoever died with it in the blood gives it to those about them
export function passOn(e, reach = 4.6) {
  let n = 0;
  for (const q of G.enemies) {
    const b = body(q); if (b === body(e) || !b.alive || b.tamed || b.gift || q.untargetable || Math.hypot(q.x - e.x, q.z - e.z) > reach + q.r || Math.abs(q.y - e.y) > 3) continue;
    sicken(q, (e.sickDps || 6) * 0.8, 4, { leaps: true }); n++;
    for (let i = 0; i < 6; i++) { const t = 0.36 + i * 0.03, y = e.y + 0.9; FX.spawn(e.x, y, e.z, (q.x - e.x) / t, (q.y + 1 - y) / t + 6 * t, (q.z - e.z) / t, t, rand(0.1, 0.18), 1, 12, Math.min(e.y, q.y), ACCENT.bane.hot, ACCENT.bane.mid, 'drop'); }
  }
  if (n) Audio.play('squelch');
  return n;
}

// A burst of it, that hangs there for a while and thins away. r: how wide; dur: how long; mine: the gladiator's, dps: what it does to foes
export function cloud(x, z, o = {}) {
  const gy = Terrain.heightAt(x, z), y = o.y ?? (gy > -3 ? gy : G.player ? G.player.y : 0), r = o.r ?? 2, mine = !!o.mine;
  const hue = mine ? 'bane' : o.hue || Terrain.hue || HUES[Math.floor(Math.random() * HUES.length)], A = mine ? ACCENT.bane : FUMES[hue], pal = 'fume_' + hue;
  const old = G.hazards.filter((h) => h.kind === 'cloud'); if (old.length > 9) old[0].t = Math.min(old[0].t, 0);          // there is room for so many in a picture (fumes.js), and none may be there unseen
  const c = Fumes.add(x, y, z, { r, high: o.high ?? 0.5 + r * 0.33, hue }); c.mine = mine;
  const lamp = FX.light(x, y + 0.9, z, { color: A.core, r: r * 1.9, power: 0, flicker: 0.16 }), n = Math.round(4 + r * 2.4);
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU + rand(-0.2, 0.2), v = rand(2.4, 4.6) * r / 2.6; FX.smoke(x + Math.cos(a) * 0.3, y + rand(0.3, 0.8), z + Math.sin(a) * 0.3, rand(0.24, 0.4), rand(0.5, 0.9), { pal, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: rand(0.6, 2.4), drag: 2.6, grow: 2.3 }); }
  Audio.play('puff');
  const h = {
    kind: 'cloud', x, z, r, y, t: o.dur ?? 3, dead: false, cloud: c, tick: 0.1, mine,
    update(dt) {
      h.t -= dt; const on = h.t > 0; c.k = damp(c.k, on ? 1 : 0, on ? 8 : 2.3, dt); lamp.power = c.k * 0.6; if (!on && c.k < 0.02) { h.dead = true; return; }
      if (!mine || c.k < 0.3) return;
      h.tick -= dt; if (h.tick > 0) return; h.tick = 0.3;
      for (const e of G.enemies) if (e.alive && !e.untargetable && e.y < y + c.high && e.y > y - 2 && Math.hypot(e.x - x, e.z - z) < r * 0.88 + e.r * 0.6) sicken(e, o.dps ?? 8, 1.6);
    },
    retire() { h.t = Math.min(h.t, 0); },
    dispose() { c.dead = true; c.k = 0; lamp.dead = true; },
  };
  G.hazards.push(h); return h;
}
