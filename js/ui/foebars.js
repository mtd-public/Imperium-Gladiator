// How a foe is doing, over their head for a few seconds after they have been struck: how much life they have left, and under it
// how firmly they still stand (js/game/footing.js). An empty lower line is a stagger, and it fills again as they find their feet.
//
// And, for the camera behind the gladiator: a mark on whoever it is locked on, and one at the edge of the picture for each foe out
// of sight who is about to strike, on the side the blow will come from. White, a weapon can turn it; red, nothing can.

import { G } from '../state.js';
import { gfx, view, worldToScreen } from '../core/gfx.js';
import { Shoulder } from '../game/shoulder.js';
import { crushes } from '../game/footing.js';
import { angDiff } from '../core/util.js';

const MOST = 8, FOR = 3.2, pool = [];
let layer = null;

function take(e) {
  let b = pool.find((q) => q.e === e) || pool.find((q) => !q.e);
  if (!b) {
    if (pool.length >= MOST) return null;
    layer ||= document.getElementById('foebars'); if (!layer) return null;
    const el = document.createElement('div'); el.className = 'foe'; el.innerHTML = '<i></i><b></b>'; layer.appendChild(el);
    b = { el, hp: el.firstChild, foot: el.lastChild, e: null, was: '' }; pool.push(b);
  }
  if (b.e !== e) { b.e = e; b.was = ''; }
  return b;
}
let ring = null; const marks = [];
const made = (cls) => { const el = document.createElement('div'); el.className = cls; el.hidden = true; layer.appendChild(el); return el; };
const free = (b) => { b.e = null; if (b.was !== '-') { b.was = '-'; b.el.classList.remove('on'); } };

export const FoeBars = {
  clear() { for (const b of pool) free(b); for (const m of marks) m.hidden = true; if (ring) ring.hidden = true; },
  // whose bar has its place: anyone struck of late who is still on their feet
  wants: (e) => e.alive && !e.boss && !e.def.small && !e.def.nobody && !e.def.aside && !e.gift && !e.tamed && !e.doomed && !(e.downT > 0) && !(e.dazeT > 0) && !e.untargetable && (G.time - (e.struckAt ?? -99) < FOR || e.reelT > 0),
  update() {
    this.warn();
    const on = G.settings.foeBars && (G.state === 'play' || G.state === 'clear') && !G.player.exec;
    for (const b of pool) if (b.e && !(on && FoeBars.wants(b.e))) free(b);
    if (!on) return;
    for (const e of G.enemies) {
      if (!FoeBars.wants(e)) continue;
      const b = take(e); if (!b) break;
      const p = worldToScreen(e.x, e.y + e.height + 0.42, e.z), x = Math.round(p.x), y = Math.round(p.y);
      if (p.behind || x < 0 || x > gfx.w || y < 0 || y > gfx.h) { b.el.classList.remove('on'); b.was = ''; continue; }
      b.el.style.transform = `translate(${x}px, ${y}px)`;
      const hp = Math.max(0, e.hp / e.maxHp).toFixed(2), foot = (e.footMax > 0 ? e.reelT > 0 ? 0 : Math.max(0, e.footing / e.footMax) : 0).toFixed(2), key = hp + foot + (e.reelT > 0) + e.elite;
      if (key === b.was) continue;
      b.was = key; b.el.className = `foe on${e.elite ? ' elite' : ''}${e.reelT > 0 ? ' reel' : ''}`; b.hp.style.transform = `scaleX(${hp})`; b.foot.style.transform = `scaleX(${foot})`;
    }
  },
  warn() {
    layer ||= document.getElementById('foebars'); const p = G.player, on = Shoulder.on && G.state === 'play' && p.alive && !G.paused, L = on && Shoulder.lock;
    if (L) {
      ring ||= made('locked'); const q = worldToScreen(L.x, L.y + L.height * 0.55, L.z); ring.hidden = !!q.behind;
      if (!q.behind) ring.style.transform = `translate(${q.x.toFixed(1)}px, ${q.y.toFixed(1)}px)`;
    } else if (ring) ring.hidden = true;
    let n = 0; const f = p.mount || p;
    if (on) for (const e of G.enemies) {
      if (n >= 4 || !e.alive || !e.atk || e.atk.struck || e.seen !== false || e.tamed || !(e.atk.windup > 0) || Math.hypot(e.x - f.x, e.z - f.z) > 12) continue;
      const m = marks[n] ||= made('unseen'), a = angDiff(view.az, Math.atan2(e.z - f.z, e.x - f.x)), x = gfx.w * (0.5 + 0.43 * Math.sin(a)), y = gfx.h * (0.54 - 0.34 * Math.cos(a)); n++;
      m.hidden = false; m.classList.toggle('crush', crushes(e.atk)); m.style.setProperty('--k', Math.min(1, e.atk.t / e.atk.windup).toFixed(2)); m.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px) rotate(${a.toFixed(2)}rad)`;
    }
    for (let i = n; i < marks.length; i++) marks[i].hidden = true;
  },
};
