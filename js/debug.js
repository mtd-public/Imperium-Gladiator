// Developer harness, loaded only with ?debug in the address (after the gate).
//   ?debug&god=1          the gladiator cannot be harmed
//   ?debug&bot=1          an autopilot plays (soak testing)
//   ?debug&type=crucible&round=4   start straight in a given round (ids: js/game/roundlist.js)
// window.__ig exposes the pieces for tests: step(), startRound(), bot(), give()...

import { G } from './state.js';
import { Input, pollInput, endFrame } from './core/input.js';
import { gfx, cam, render, worldToScreenDir, updateCamera } from './core/gfx.js';
import { FX } from './core/fx.js';
import { Terrain } from './world/terrain.js';
import { Crowd } from './world/crowd.js';
import { Jumbotron } from './world/jumbotron.js';
import { UI } from './ui/ui.js';
import { spawnEnemy, TYPES } from './game/enemy.js';
import { Pickups, grenades } from './game/items.js';
import { AimLine } from './game/aim.js';
import { Ways } from './game/ways.js';
import { roundDef, planRun, ROUND_IDS } from './game/rounds.js';
import { makeWeapon } from './items/weapons.js';
import { TRACKS, trackCost } from './game/upgrades.js';
import { Profile } from './game/progress.js';

export function initDebug(Game, q) {
  G.debug = { god: q.get('god') === '1', pre: null, frozen: false, log: [] };
  const api = {
    G, Game, Input, UI, Terrain, Crowd, FX, gfx, cam, TYPES, ROUND_IDS, planRun, Profile, AimLine, Ways, grenades,
    // advance the simulation by hand (no rendering): fast and deterministic for tests
    step(n = 1, dt = 1 / 60) {
      for (let i = 0; i < n; i++) { pollInput(dt); if (G.debug.pre) G.debug.pre(dt); Game.update(dt); endFrame(); }
      return G.state;
    },
    freeze(on = true) { G.debug.frozen = on; },
    // scripted input for n frames: act({ move: [x, y], attackHeld: true, attack: true, roll: true ... }, n).
    // Edge actions (attack, roll, jump, pickup, grenade, ult, pause) fire on the first frame only.
    act(inp = {}, n = 1, dt = 1 / 60) {
      const prev = G.debug.pre;
      let first = true;
      G.debug.pre = () => {
        if (inp.move) { Input.move.x = inp.move[0]; Input.move.y = inp.move[1]; }
        if (inp.attackHeld) Input.attackHeld = true;
        if (inp.grenadeHeld) Input.grenadeHeld = true;
        if (first && inp.grenade && !inp.grenadeHeld) Input.grenadeUp = true;      // a tap: down and up at once
        if (first) for (const k of ['attack', 'roll', 'jump', 'pickup', 'grenade', 'ult', 'pause']) if (inp[k]) Input[k] = true;
        if (first && inp.attack) Input.press = true;
        first = false;
      };
      for (let i = 0; i < n; i++) api.step(1, dt);
      G.debug.pre = prev;
      return G.state;
    },
    // a round with nothing in it: the gladiator alone on the sand
    arena(type = 'feeding', i = 3) {
      api.startRound(type, i); api.skipIntro();
      const rd = G.round;
      rd.pending.length = 0; rd.waves = []; rd.parts = []; rd.update = () => {}; rd.objective = 'Test';
      for (const e of [...G.enemies]) e.dispose();
      G.enemies.length = 0;
      return rd.def.name;
    },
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
      updateCamera(0.001, 0.001, 0); Crowd.place(false); render();
    },
    draw() { render(); Jumbotron.film(); },
    startRound(type, i = 1, seed = 4242) {
      if (!G.run) Game.startRun(seed);
      UI.closeAll();
      if (type) G.run.rounds[i - 1] = roundDef(type, i, seed + i * 977);
      Game.beginRound(i);
      return G.round.def.name;
    },
    skipIntro() { let k = 0; while (G.state === 'intro' && k++ < 600) api.step(1); return G.state; },
    give(type, epic = null) { G.player.weapon = makeWeapon(type, 1, epic); G.player.tune(G.player.weapon); G.player.setHeld(); },
    bag(type = 'frag', n = 5) { G.player.bag = { type, count: n }; },
    spawn(type, x = 0, z = -5, o = {}) { return spawnEnemy(type, x, z, o); },
    drop(kind, x, z, data) { return Pickups.spawn(kind, x, z, data); },
    dropWeapon(type, x, z, epic = null) { return Pickups.spawn('weapon', x, z, { weapon: makeWeapon(type, 1, epic) }); },
    wrath() { G.player.ult = 100; G.player.activateUlt(); },
    credits(n = 500) { G.run.credits += n; },
    bot(on = true) { G.debug.pre = on ? bot : null; },
  };
  window.__ig = api;

  if (q.get('bot') === '1') api.bot(true);
  if (q.get('type') || q.get('round')) setTimeout(() => api.startRound(q.get('type') || null, Number(q.get('round') || 1), Number(q.get('seed') || 4242)), 50);

  // ---- autopilot ----
  const B = { strafe: 1, t: 0, shopT: 0, nav: null, rest: false };
  // breadth-first search across the floating stones; returns the point to head for
  function voidNav(me, target) {
    const ok = (b) => b.active && b.state === 'idle' && Math.abs(b.h - b.target) < 0.3 && b.h > Terrain.base + 0.5;
    const cur = Terrain.blockAt(me.x, me.z);
    if (!G.player.grounded || !cur) return B.nav;                        // in the air: hold the heading
    const stones = Terrain.blocks.filter((b) => ok(b) || b === cur);      // the stone underfoot counts even while it crumbles
    const C = (b) => Terrain.centreOf(b);
    let goal = null, gd = 1e9;
    for (const b of stones) { const c = C(b), d = Math.hypot(c.x - target.x, c.z - target.z); if (d < gd) { gd = d; goal = b; } }
    if (goal === cur) return (B.nav = { x: target.x, z: target.z });
    const prev = new Map([[cur, null]]), q = [cur];
    while (q.length) {
      const b = q.shift(), cb = C(b);
      if (b === goal) break;
      for (const n of stones) { if (prev.has(n)) continue; const cn = C(n); if (Math.hypot(cn.x - cb.x, cn.z - cb.z) - n.r1 - b.r1 < 3.3) { prev.set(n, b); q.push(n); } }
    }
    if (!prev.has(goal)) { G.debug.unreachable = (G.debug.unreachable || 0) + 1; const c = C(cur); return (B.nav = { x: c.x, z: c.z, wait: true }); }   // a stone has drifted away or crumbled: wait for it
    let n = goal;
    while (prev.get(n) !== cur) n = prev.get(n);
    const c = C(n);
    return (B.nav = { x: c.x, z: c.z });
  }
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
    if (G.state === 'title' || G.state === 'victory' || (G.state === 'dead' && UI.open)) { if (B.t > 1) { B.t = 0; G.debug.log.push(G.state + ' r' + (G.run ? G.run.round : 0)); Game.startRun(); } return; }
    if (G.state !== 'play' || !p.alive) return;
    const me = p.mount || p;
    let goal = null, foe = null, fd = 1e9;
    for (const e of G.enemies) { if (!e.alive || e.untargetable) continue; const d = Math.hypot(e.x - me.x, e.z - me.z) - e.r; if (d < fd) { fd = d; foe = e; } }
    // it goes by what a player is shown (the arrows on the ground) and by nothing else: a round nobody could find their way in would never end
    const shown = Ways.nearest(me), relic = shown && shown.of, staying = /^Hold it/.test(G.round.objective);
    if (shown && !relic) B.stone = shown; else if (!staying) B.stone = null;
    const loot = G.pickups.find((k) => (k.kind === 'weapon' && !p.weapon) || k.kind === 'vial' || k.kind === 'credit' || (k.kind === 'bag' && !p.bag));
    const w = p.weapon, gun = w && w.def.kind === 'gun';
    const reach = p.mount ? p.mount.r + 2 : gun ? 9 : (w ? w.def.range : 1.4);
    let mx = 0, mz = 0;
    const stone = B.stone;                                  // and once on it, it stays until it is held
    const blade = !p.weapon && !p.mount && G.pickups.find((k) => k.kind === 'weapon' && Math.abs(k.y - me.y) < 2);
    if (relic) goal = relic;
    else if (staying) goal = stone;
    else if (blade) goal = blade;
    else if (stone) goal = stone;
    else if (foe && fd < (gun ? 40 : 60)) goal = foe;
    else if (loot) goal = loot;
    if (goal && goal === stone && Math.hypot(goal.x - me.x, goal.z - me.z) < 1.2) goal = null;
    if (goal) {
      const dx = goal.x - me.x, dz = goal.z - me.z, d = Math.hypot(dx, dz) || 1;
      if (goal === foe && d - foe.r < reach * 0.8) { mx = -dz / d * B.strafe * 0.6; mz = dx / d * B.strafe * 0.6; if (gun && fd < 5) { mx -= dx / d; mz -= dz / d; } }
      else { mx = dx / d; mz = dz / d; }
    }
    if (Math.random() < dt * 0.4) B.strafe *= -1;
    // over the void: hop from stone to stone toward the relic
    if (relic && Terrain.mode === 'void') {
      const next = voidNav(me, relic);
      if (next) { const dx = next.x - me.x, dz = next.z - me.z, d = Math.hypot(dx, dz) || 1; mx = dx / d; mz = dz / d; if (next.wait && d < 0.5) mx = mz = 0; }
    }
    // danger: step off flooded ground / climb when gas rises
    const danger = Terrain.dangerAt(me.x, me.z, me.y) || (Terrain.flood.type === 'gas' && Terrain.heightAt(me.x, me.z) < 0.4);
    if (danger || /climb/i.test(G.round.objective || '')) {
      const b = Terrain.nearestSafe(me.x, me.z);
      if (b) { const c = Terrain.centreOf(b), dx = c.x - me.x, dz = c.z - me.z, d = Math.hypot(dx, dz) || 1; if (d > 0.8 || danger) { mx = dx / d; mz = dz / d; } }
    }
    const s = worldToScreenDir(mx, mz), sl = Math.hypot(s.x, s.y / 0.57735) || 1;
    Input.move.x = s.x / sl; Input.move.y = (s.y / 0.57735) / sl;
    if (!mx && !mz) Input.move.x = Input.move.y = 0;
    // jump gaps and ledges
    const look = Terrain.mode === 'void' ? 0.45 : 1.0;
    const ahead = Terrain.heightAt(me.x + mx * look, me.z + mz * look);
    const lavaAhead = Terrain.flood.type === 'lava' && ahead < 0.3 && me.y > 0.3;
    if (p.grounded && (mx || mz) && (ahead < me.y - 0.8 || ahead > me.y + 0.35 || lavaAhead)) Input.jump = true;
    // fight
    // it keeps some breath for a roll, and now and then comes at them from above or below
    const spry = p.grounded && !p.rolling && !p.mount && foe && fd < (gun ? 8 : 3.4) && !Terrain.blocks.length;
    if (spry && Math.random() < dt * 0.5) Input.jump = true;
    if (spry && p.stamina > p.rollCost + 10 && Math.random() < dt * 0.4) Input.roll = true;
    const strike = p.mount || gun || p.wrath || !p.grounded || p.rolling || p.stamina > (B.rest ? 55 : 14);
    B.rest = !strike;
    const lob = p.weapon && p.weapon.def.ammo && p.weapon.ammo <= 0;      // held, a throw is only aimed: tap it
    // a spear or a dagger is thrown now and then at whoever keeps their distance: held a moment, then let go
    if (!p.mount && w && w.def.toss && foe && fd > 3.5 && fd < 13 && !(B.toss > 0) && Math.random() < dt * 0.9) { B.toss = 0.55; Input.attack = true; }
    if (B.toss > 0) { B.toss -= dt; Input.attackHeld = B.toss > 0; return; }
    if (foe && fd < reach + (p.grounded && !p.rolling ? 0.6 : 3) && strike) { Input.attack = true; Input.attackHeld = !lob; }
    else if (foe && gun) { Input.attack = Math.random() < 0.2; Input.attackHeld = !lob; }
    for (const e of G.enemies) if (e.alive && e.atk && !e.atk.struck && e.atk.t > e.atk.windup - 0.18 && Math.hypot(e.x - me.x, e.z - me.z) < 4.2 && Math.random() < 0.6) Input.roll = true;
    if (p.prompt && Math.random() < 0.3 && !p.mount) Input.pickup = true;
    if (p.ult >= 100 && foe) Input.ult = true;
    if (p.bag && foe && fd > 3 && fd < 10 && Math.random() < dt * 0.6) Input.grenade = true;
  }
}
