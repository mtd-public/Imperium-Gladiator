// At the arms rack the gladiator shows what they have chosen: once through its whole rhythm of blows, or a few shots, in the
// paint and with the marks in the sand it has in the pit; then it is held up to the stands. While they wait they do it again
// now and then, without a sound. Nothing here hits anyone, costs breath, or wears a blade.

import { FX } from '../core/fx.js';
import { THREE, cam } from '../core/gfx.js';
import { Audio } from '../core/audio.js';
import { WEAPONS } from '../items/weapons.js';
import { Crowd } from '../world/crowd.js';
import { Props } from '../world/props.js';
import { paintOf, swing } from './strikes.js';
import { muzzleFlash, shotLook, tinted } from './items.js';
import { shimmer } from './epic.js';

const RAISE = 1.1, AGAIN = 7, _v = new THREE.Vector3();
// a point of what is held, by its own measure (z: along it, metres from the hand). In the pit nobody sees where in the hand a blow begins; here they stand close.
const held = (p, y, z) => { const m = p.rig.held; if (!m) return null; m.updateWorldMatrix(true, false); return _v.set(0, y, z).applyMatrix4(m.matrixWorld); };
export const Flourish = {
  acts: [], i: 0, t: 0, wait: 0, loud: false,
  // chosen: a weapon has just been taken from the rack, and it is shown at once and out loud
  begin(p, chosen) {
    const w = p.weapon, base = w ? w.def : WEAPONS.fists;
    this.acts = base.kind === 'gun' ? Array.from({ length: base.ammo > 10 ? 4 : 2 }, () => ({ gun: base, dur: base.time })) : base.chain.map((c) => ({ M: { ...base, ...c }, dur: c.time || base.time }));
    this.acts.push({ dur: RAISE });
    this.i = -1; this.t = 0; this.wait = chosen ? 0 : 1.4; this.loud = !!chosen;
    p.rig.paint = null; p.rig.squash = 0; p.rig.anim.snap = true;
  },
  tick(p, dt) {
    const A = p.rig.anim, w = p.weapon, gun = !!w && w.def.kind === 'gun';
    A.moving = 0; A.pitch = 0;
    if (this.wait > 0) {
      if ((this.wait -= dt) <= 0) this.i = -1;
      A.action = gun ? 'aim' : 'idle';
    }
    if (this.wait <= 0 && dt > 0) {
      let a = this.acts[this.i];
      if (!a || (this.t += dt) >= a.dur) {
        a = this.acts[++this.i]; this.t = 0;
        if (!a) { this.wait = AGAIN; this.loud = false; p.rig.paint = null; }
        else this.start(p, a);
      }
      if (a) this.show(p, a, A);
    }
    p.sync(dt); Props.update(dt);          // (what the blows throw up falls again)
    if (w && w.epic && dt > 0) { const h = p.handPos(); shimmer(w.epic, h.x, h.y, h.z, dt); }
  },
  start(p, a) {
    a.done = false;
    if (a.M) { const E = p.weapon && p.weapon.epic, M = a.M, R = M.r && M.anim !== 'chop' ? M.r : M.range; p.rig.paint = paintOf(p.hand, Math.max(R, 1.2), E); p.rig.squash = -0.07; if (this.loud) Audio.play(M.sound); }
    else if (!a.gun && this.loud) { Crowd.cheer(0.3); }
  },
  show(p, a, A) {
    const u = this.t / a.dur;
    if (a.M) {
      const M = a.M, v = M.v ?? 1; A.action = M.anim; A.variant = v; A.u = u;
      if (a.done || u < M.hitAt) return;
      a.done = true;
      const f = p.facing, c = Math.cos(f), s = Math.sin(f), E = p.weapon && p.weapon.epic, was = cam.shake, h = (M.anim === 'stab' || M.anim === 'xThrust') && held(p, 0, 0), side = h ? (h.z - p.z) * c - (h.x - p.x) * s : 0;
      swing(p.hand, M, { x: p.x - s * side, z: p.z + c * side, y: p.y, f, cx: p.x + c * (M.ahead || 0), cz: p.z + s * (M.ahead || 0), R: M.r || 0, range: M.range, dir: v, pal: E ? E.pal : null });
      if (!this.loud) cam.shake = was;
    } else if (a.gun) {
      A.action = 'shoot'; A.u = Math.min(1, this.t / (a.dur * 0.8)); A.kick = this.t * 3;
      if (a.done || u < 0.12) return;
      a.done = true;
      const def = a.gun, o = held(p, 0.05, 0.92), L = shotLook(def.proj, 'player'), E = p.weapon.epic, look = E ? tinted(L, E) : L, c = Math.cos(p.facing), s = Math.sin(p.facing);
      muzzleFlash(o.x, o.y, o.z, p.facing, look, 4);
      FX.cut(o.x + c * 2.2, o.y, o.z + s * 2.2, c, 0, s, 2.7, look.id, { wide: 0.13, dur: 0.13, grow: 1.5 });          // the shot itself is gone before it is seen
      p.rig.squash = def.proj === 'bolt' ? -0.08 : 0; if (this.loud) Audio.play(def.sound);
    } else { A.action = p.weapon ? 'raise' : 'cheer'; A.u = u; }          // (one bare fist in the air would say something else)
  },
};
