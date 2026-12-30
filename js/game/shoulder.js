// The camera behind the gladiator, over the right shoulder: only in the 64-bit picture, and only for whoever has asked for it in
// Settings. It stands there while there is something to fight; the menus, the armory, the way into a round and the Blind are still
// seen from the corner of the pit. gfx.js knows how to stand there (view); here it is decided where to look.
//
// It is fixed to them: always as far behind, always as far to the side, so that they keep their place in the picture whatever they
// do, and only a wall brings it nearer. Where it looks is up to whoever plays: the right stick, the mouse, or a finger drawn slowly
// over the attack side. Left alone it does no more than come round after them as they run. Locked on, it stays on one foe until
// that one falls, and so do the gladiator's eyes and blows.

import { G, saveSettings } from '../state.js';
import { ARENA_R } from '../config.js';
import { gfx, view } from '../core/gfx.js';
import { Input } from '../core/input.js';
import { Terrain } from '../world/terrain.js';
import { Audio } from '../core/audio.js';
import { FX } from '../core/fx.js';
import { clamp, clamp01, damp, angDamp, angDiff, lerp } from '../core/util.js';

const REACH = { close: 3.2, middle: 4.1, far: 5.4 };                                 // how far behind them: camFar in the settings
const DOWN = 0.24, FOV = 1.01, SIDE = 1.02, UP = 1.5;      // how steeply down (radians), how much of the world, how far beside the head, how high
const LOOSE = 1.1;                     // seconds after a hand has turned it before it comes round by itself again
const beside = () => SIDE * clamp01(gfx.w / gfx.h / 1.5);       // a narrow picture has no room beside them
const S = { hand: 9, dist: 4.1, pitch: DOWN, zoom: 1, lock: null, live: false, y: 0, ox: 0, oz: 0, of: null };

const alive = (e) => e && e.alive && !e.tamed && !e.gift && !e.proxy && !e.untargetable && !e.def.aside;
function foes(p) {
  const near = [];
  for (const e of G.enemies) if (alive(e)) { const d = Math.hypot(e.x - p.x, e.z - p.z); if (d < 22) near.push([e, d]); }
  return near.sort((a, b) => a[1] - b[1]);
}

export const Shoulder = {
  get wanted() { return !!G.settings.shoulder && gfx.low; },
  get on() { return view.k > 0.5; },
  get lock() { return S.live && alive(S.lock) ? S.lock : null; },
  // Which way a blow, or a shot, is meant when no foe says otherwise. m: the way they are walking, or null. A shot goes where the camera looks, as does
  // a blow from whoever stands still; a finger on the glass cannot look and walk and strike at once, so there it is as it is from above
  way(shot, m, facing) { return !this.on || Input.device === 'touch' || G.player.mount ? m ?? facing : shot ? view.yaw : m ?? view.yaw; },
  recentre() { S.zoom = 1; S.pitch = DOWN; S.hand = 9; view.yaw = (G.player.mount || G.player).facing; },

  // Once a frame, before the camera is set. fight: it belongs behind them now. cut: there at once, without the way there
  update(dt, fight, cut = false) {
    if (Input.camera && fight && gfx.low && !G.paused) { G.settings.shoulder = !G.settings.shoulder; saveSettings(); Audio.play('ui'); }
    const go = fight && this.wanted, p = G.player, f = p.mount || p;
    Input.lookOn = go && !G.paused;
    if (!go && view.k === 0) { S.live = false; S.lock = null; return; }
    if (go && !S.live) { S.live = true; S.zoom = 1; S.pitch = DOWN; S.dist = REACH[G.settings.camFar] || 4.1; S.hand = 9; view.yaw = f.facing; S.y = f.y; S.of = f; S.ox = S.oz = 0; }
    view.k = cut ? (go ? 1 : 0) : clamp01(view.k + (go ? dt / 0.75 : -dt / 0.55));
    if (!go) { S.live = view.k > 0; if (!S.live) S.lock = null; }
    if (view.k === 0) return;

    // ---- by hand ----
    const speed = G.settings.camSpeed || 1, flip = G.settings.camFlip ? -1 : 1, dead = !p.alive;
    let lx = Input.lookX * speed, ly = Input.lookY * speed * flip;
    if (G.paused) { lx -= Input.panX * 0.006; ly -= Input.panY * 0.004; S.zoom = clamp(S.zoom / Input.zoomMul, 0.6, 1.9); if (Input.recenter) this.recentre(); }
    if (lx || ly) { view.yaw += lx; S.pitch = clamp(S.pitch + ly, -0.04, 1.1); S.hand = 0; } else if (!G.paused) S.hand += dt;
    if (G.paused) dt = Math.min(dt, 0.05);

    // ---- whom to look at ----
    const near = foes(f), chief = G.round && G.round.boss, boss = chief && chief.alive && Math.hypot(chief.x - f.x, chief.z - f.z) < 16 ? chief : null;         // (a tall one is looked up at)
    if (Input.lock) {
      if (S.lock) { S.lock = null; Audio.play('ui'); }
      else {                         // whoever is nearest to the middle of the picture, and not too far off
        let best = null, b = 1e9; for (const [e, d] of near) { const a = Math.abs(angDiff(view.yaw, Math.atan2(e.z - f.z, e.x - f.x))), v = d * (1 + a * 1.6); if (v < b) { b = v; best = e; } }
        S.lock = best; if (best) { Audio.play('ui'); FX.ring(best.x, best.z, best.r + 1.2, best.r + 0.4, 0.25, { y: best.y }); } else this.recentre();
      }
    }
    if (S.lock && (!(alive(S.lock) || S.lock === boss) || Math.hypot(S.lock.x - f.x, S.lock.z - f.z) > 24)) S.lock = near.length && near[0][1] < 13 ? near[0][0] : null;        // that one is done with: the next
    const mouse = Input.device !== 'pad', flick = S.lock && Math.abs(Input.lookX) > (mouse ? 0.1 : 0.035) && !S.flicked;           // a flick of the stick, or of the hand, and it is somebody else
    if (Math.abs(Input.lookX) < 0.01) S.flicked = false;
    if (flick) { S.flicked = true; let best = null, b = Math.PI; const at = Math.atan2(S.lock.z - f.z, S.lock.x - f.x); for (const [e] of near) { const a = angDiff(at, Math.atan2(e.z - f.z, e.x - f.x)) * Math.sign(Input.lookX); if (e !== S.lock && a > 0.03 && a < b) { b = a; best = e; } } if (best) S.lock = best; }

    if (!G.paused && !p.exec) {
      const mx = Input.move.x, my = Input.move.y, touch = Input.device === 'touch';
      if (dead) { view.yaw += dt * 0.12; S.pitch = damp(S.pitch, 0.62, 1.2, dt); }
      else if (S.lock) { const e = S.lock, d = Math.hypot(e.x - f.x, e.z - f.z); if (d > 0.7) view.yaw = angDamp(view.yaw, Math.atan2(e.z - f.z, e.x - f.x) - Math.min(0.36, Math.atan(beside() / d) + 0.05), 9, dt); }          // (a little past them, so that they stand clear of the gladiator's head)
      else if (S.hand > LOOSE) {
        view.yaw += mx * (my < -0.5 ? 0.5 : 1) * (touch ? 1.5 : 0.75) * dt;               // it comes round after them
        if (touch) {                   // both thumbs are taken: it helps by turning to the fight
          let x = 0, z = 0, all = 0;
          for (const [e, d] of near) { const a = Math.atan2(e.z - f.z, e.x - f.x), w = (Math.abs(angDiff(view.yaw, a)) < 0.8 ? 1.35 : 1) / (2 + d); x += Math.cos(a) * w; z += Math.sin(a) * w; all += w; }
          const sure = all > 0 ? Math.hypot(x, z) / all : 0, a = angDiff(view.yaw, Math.atan2(z, x));           // on every side of them at once, and there is nowhere to turn
          if (sure > 0.3) view.yaw += clamp((a - clamp(a, -0.5, 0.5)) * 2.6 * sure, -2.4, 2.4) * dt;
        }
      }
      if (!dead && S.hand > LOOSE) { const tall = S.lock ? S.lock.height > 3 : touch && boss; if (S.lock || touch) S.pitch = damp(S.pitch, tall ? 0.08 : DOWN, 2.2, dt); }
    }

    // ---- how far off: always the same ----
    const far = ((REACH[G.settings.camFar] || 4.1) + (p.mount ? 2 : 0)) * S.zoom * (p.exec ? 0.85 : 1) * (gfx.w < gfx.h ? 1.25 : 1);
    const el = this.place(f, dt, far, cut);
    view.pitch = el; view.fov = damp(view.fov, FOV * (gfx.w < gfx.h ? 1.14 : 1), 4, dt);
  },

  // how far it is that way (a unit step x, z) to the bowl of a pyre
  pyre(x, z, ux, uz, far) {
    const A = G.arena; if (Terrain.deep || !A || !A.pyresOn || A.pyreY < -1) return far;
    for (const p of A.pyres) { const dx = p.x - x, dz = p.z - z, t = dx * ux + dz * uz, off = Math.abs(dx * uz - dz * ux), R = p.r + 0.75; if (t > 0 && off < R && t - Math.sqrt(R * R - off * off) < far) far = t - Math.sqrt(R * R - off * off); }
    return far;
  },
  // Where it can stand: never in the wall of the pit, nor in a block of stone or a hillside. With no room behind them it looks down from higher up
  place(f, dt, far, cut) {
    const c = Math.cos(view.yaw), s = Math.sin(view.yaw);
    // up into a saddle, or down from it, it goes over smoothly. Otherwise it does not trail behind them at all; only steps and small hops are taken gently
    if (S.of !== f) { if (S.of && !cut) { S.ox += S.of.x - f.x; S.oz += S.of.z - f.z; const l = Math.hypot(S.ox, S.oz); if (l > 6) S.ox = S.oz = 0; } S.of = f; }
    S.ox = damp(S.ox, 0, 9, dt); S.oz = damp(S.oz, 0, 9, dt); S.y = cut || Math.abs(S.y - f.y) > 5 ? f.y : damp(S.y, f.y, f.grounded === false ? 12 : 18, dt);
    const side = beside() * clamp01((S.dist - 1) / 2), y = S.y + UP + (G.player.mount ? 0.5 : 0);
    let x = f.x + S.ox - s * side, z = f.z + S.oz + c * side, el = S.pitch, room = far;
    if (!Terrain.deep) { const l = Math.hypot(x, z), R = ARENA_R - 0.5; if (l > R) { x *= R / l; z *= R / l; } }
    for (let pass = 0; pass < 3; pass++) {
      const ce = Math.cos(el), se = Math.sin(el); room = far;
      if (!Terrain.deep) { const b = -(x * c + z * s), R = ARENA_R - 0.75, k = R * R - x * x - z * z, t = b >= 0 ? k / (b + Math.sqrt(b * b + Math.max(0, k))) : -b + Math.sqrt(b * b + Math.max(0, k)); room = Math.min(room, Math.max(0.5, t / ce)); }
      room = Math.min(room, Math.max(1.9, this.pyre(x, z, -c, -s, room * ce) / ce));
      for (let t = 0.8; t < room; t += 0.4) if (Terrain.heightAt(x - c * ce * t, z - s * ce * t) > y + se * t - 0.3) { room = Math.max(0.6, t - 0.4); break; }
      if (room > 2.2 || pass === 2) break;
      el = Math.min(1.12, el + (2.4 - room) * 0.26);
    }
    room = Math.max(1.5, room);
    S.dist = cut ? room : damp(S.dist, room, room < S.dist ? 18 : 5, dt); S.el = cut || S.el === undefined ? el - S.pitch : damp(S.el, el - S.pitch, 9, dt); el = S.pitch + S.el;
    view.x = x; view.y = y; view.z = z; view.dist = S.dist;
    // the tusks of the gates and the ribs of the wall stand out into the pit: with their back to them, whatever is between them and the camera is not drawn
    let near = 0; if (!Terrain.deep) { const ce = Math.cos(el), R = ARENA_R - 2.6; for (let t = S.dist; t > 0.4; t -= 0.25) if (Math.hypot(x - c * ce * t, z - s * ce * t) < R) { near = S.dist - t; break; } else near = S.dist; near = Math.min(near, S.dist - 1.05); }
    view.near = damp(view.near, Math.max(0, near), 14, dt);
    return el;
  },
};
