// Developer harness, loaded only with ?debug in the address (after the gate).
//   ?debug&god=1          the gladiator cannot be harmed
//   ?debug&bot=1          an autopilot plays (soak testing)
//   ?debug&type=lava&round=4   start straight in a given round
// window.__ig exposes the pieces for tests: step(), startRound(), bot(), give()...

import { G } from './state.js';
import { Input, pollInput, endFrame } from './core/input.js';
import { cam, render, worldToScreenDir, updateCamera } from './core/gfx.js';
import { FX } from './core/fx.js';
import { Terrain } from './world/terrain.js';
import { Crowd } from './world/crowd.js';
import { UI } from './ui/ui.js';
import { spawnEnemy, TYPES } from './game/enemy.js';
import { Pickups } from './game/items.js';
import { roundDef, ROUND_TYPES } from './game/rounds.js';
import { makeWeapon } from './items/weapons.js';
import { TRACKS, trackCost } from './game/upgrades.js';

export function initDebug(Game, q) {
  G.debug = { god: q.get('god') === '1', pre: null, frozen: false, log: [] };
  const api = {
    G, Game, Input, UI, Terrain, Crowd, FX, cam, TYPES, ROUND_TYPES,
    // advance the simulation by hand (no rendering): fast and deterministic for tests
    step(n = 1, dt = 1 / 60) {
      for (let i = 0; i < n; i++) { pollInput(dt); if (G.debug.pre) G.debug.pre(dt); Game.update(dt); endFrame(); }
      return G.state;
    },
    freeze(on = true) { G.debug.frozen = on; },
    // an empty stage for looking at things: no round logic, no HUD
    stage(floor = 'sand') {
      if (!G.run) Game.startRun(1);
      UI.closeAll(); Game.clearWorld();
      G.arena.setVariant(floor); Terrain.syncTexture();
      G.round = null; G.state = 'stage';
      document.getElementById('hud').hidden = true;
      UI.hideBanner();
    },
    // simulate only the actors (no round director), then point the camera
    sim(n = 1, dt = 1 / 60) {
      for (let i = 0; i < n; i++) {
        G.time += dt;
        for (const e of [...G.enemies]) e.update(dt);
        for (const e of [...G.dying]) e.update(dt);
        FX.update(dt, dt); Crowd.update(dt); G.arena.update(dt, G.time);
      }
    },
    look(x, z, zoom = 1, y = 0) {
      cam.tx = x; cam.tz = z; cam.ty = y; cam.panX = cam.panZ = 0; cam.zoom = zoom; cam.zoomUser = 1; cam.zoomFx = 1;
      updateCamera(0.001, 0.001, 0); render();
    },
    draw() { render(); },
    startRound(type, i = 1, seed = 4242) {
      if (!G.run) Game.startRun(seed);
      UI.closeAll();
      if (type) G.run.rounds[i - 1] = roundDef(type, i, seed + i * 977);
      Game.beginRound(i);
      return G.round.def.name;
    },
    skipIntro() { let k = 0; while (G.state === 'intro' && k++ < 600) api.step(1); return G.state; },
    give(type) { G.player.weapon = makeWeapon(type); G.player.tune(G.player.weapon); G.player.setHeld(); },
    bag(type = 'frag', n = 5) { G.player.bag = { type, count: n }; },
    spawn(type, x = 0, z = -5, o = {}) { return spawnEnemy(type, x, z, o); },
    drop(kind, x, z, data) { return Pickups.spawn(kind, x, z, data); },
    wrath() { G.player.ult = 100; G.player.activateUlt(); },
    credits(n = 500) { G.run.credits += n; },
    bot(on = true) { G.debug.pre = on ? bot : null; },
  };
  window.__ig = api;

  if (q.get('bot') === '1') api.bot(true);
  if (q.get('type') || q.get('round')) setTimeout(() => api.startRound(q.get('type') || null, Number(q.get('round') || 1), Number(q.get('seed') || 4242)), 50);

  // ---- autopilot ----
  const B = { strafe: 1, t: 0, shopT: 0 };
  function bot(dt) {
    B.t += dt;
    const p = G.player;
    if (G.state === 'armory') {
      B.shopT += dt;
      if (B.shopT > 0.4) {
        B.shopT = 0;
        const run = G.run;
        const t = TRACKS.find((tr) => run.levels[tr.id] < tr.max && run.credits >= trackCost(tr, run.levels[tr.id]));
        if (t) { run.credits -= trackCost(t, run.levels[t.id]); run.levels[t.id]++; t.apply(p); }
        else UI.actions.nextRound();
      }
      return;
    }
    if (G.state === 'title' || G.state === 'victory' || (G.state === 'dead' && UI.open)) { if (B.t > 1) { B.t = 0; G.debug.log.push(G.state + ' r' + (G.run ? G.run.round : 0)); UI.actions.play(); } return; }
    if (G.state !== 'play' || !p.alive) return;
    const me = p.mount || p;
    let goal = null, foe = null, fd = 1e9;
    for (const e of G.enemies) { if (!e.alive || e.untargetable) continue; const d = Math.hypot(e.x - me.x, e.z - me.z) - e.r; if (d < fd) { fd = d; foe = e; } }
    const relic = G.pickups.find((k) => k.kind === 'relic');
    const loot = G.pickups.find((k) => (k.kind === 'weapon' && !p.weapon) || k.kind === 'vial' || k.kind === 'credit' || (k.kind === 'bag' && !p.bag));
    const w = p.weapon, gun = w && (w.def.kind === 'gun' || w.def.kind === 'thrown');
    const reach = p.mount ? p.mount.r + 2 : gun ? 9 : (w ? w.def.range : 1.4);
    let mx = 0, mz = 0;
    if (relic) goal = relic;
    else if (foe && fd < (gun ? 40 : 60)) goal = foe;
    else if (loot) goal = loot;
    if (goal) {
      const dx = goal.x - me.x, dz = goal.z - me.z, d = Math.hypot(dx, dz) || 1;
      if (goal === foe && d - foe.r < reach * 0.8) { mx = -dz / d * B.strafe * 0.6; mz = dx / d * B.strafe * 0.6; if (gun && fd < 5) { mx -= dx / d; mz -= dz / d; } }
      else { mx = dx / d; mz = dz / d; }
    }
    if (Math.random() < dt * 0.4) B.strafe *= -1;
    // danger: step off flooded ground / climb when gas rises
    const danger = Terrain.dangerAt(me.x, me.z, me.y) || (Terrain.flood.type !== 'none' && Terrain.heightAt(me.x, me.z) < 0.4);
    if (danger || (G.round.objective || '').includes('climb')) {
      const b = Terrain.nearestSafe(me.x, me.z);
      if (b) { const c = Terrain.centreOf(b), dx = c.x - me.x, dz = c.z - me.z, d = Math.hypot(dx, dz) || 1; if (d > 0.8 || danger) { mx = dx / d; mz = dz / d; } }
    }
    const s = worldToScreenDir(mx, mz), sl = Math.hypot(s.x, s.y / 0.57735) || 1;
    Input.move.x = s.x / sl; Input.move.y = (s.y / 0.57735) / sl;
    if (!mx && !mz) Input.move.x = Input.move.y = 0;
    // jump gaps and ledges
    const ahead = Terrain.heightAt(me.x + mx * 1.3, me.z + mz * 1.3);
    if (p.grounded && (ahead < me.y - 0.8 || ahead > me.y + 0.35)) Input.jump = true;
    // fight
    if (foe && fd < reach + 0.6) { Input.attack = true; Input.attackHeld = true; }
    else if (foe && gun) { Input.attack = Math.random() < 0.2; Input.attackHeld = true; }
    for (const e of G.enemies) if (e.alive && e.atk && !e.atk.struck && e.atk.t > e.atk.windup - 0.18 && Math.hypot(e.x - me.x, e.z - me.z) < 4.2 && Math.random() < 0.6) Input.roll = true;
    if (p.prompt && Math.random() < 0.3 && !p.mount) Input.pickup = true;
    if (p.ult >= 100 && foe) Input.ult = true;
    if (p.bag && foe && fd > 3 && fd < 10 && Math.random() < dt * 0.6) Input.grenade = true;
  }
}
