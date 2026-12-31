// Executions. A rival beaten to their knees, or a great beast reeling from its wounds, can be finished
// in one blow: an attack made beside one. The gladiator steps in (or leaps onto the beast's back), the
// stands hold their breath, and at the blow the picture is cut to a single plate of black and white.
//
// While it lasts the gladiator cannot be hurt (Player.hurt looks at p.exec) and the other foes hold
// back (Enemy.canAttack). The victim is `doomed`: nothing else can touch it, and it does nothing.

import { THREE, gfx, view, everywhere } from '../core/gfx.js';
import { G } from '../state.js';
import { FAR_ANG, RAMP } from '../config.js';
import { angDamp, angDiff, clamp, clamp01, damp, lerp, rand, smooth, TAU } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { rumble } from '../core/input.js';
import { Terrain } from '../world/terrain.js';
import { Crowd } from '../world/crowd.js';
import { shotLook, muzzleFlash } from './items.js';
import { beyond } from './combat.js';
import { Skills, LESSON } from './skills.js';

// How each weapon finishes a kneeling rival. reach: how far off the gladiator stands; fall: how the body
// goes (1 run through, 2 cut down on the spot, 3 thrown back).
const STYLE = {
  fists: { pose: 'xUpper', reach: 0.92, fall: 3 },
  sword: { pose: 'xThrust', reach: 1.42, fall: 1 },
  dagger: { pose: 'xThrust', reach: 1.02, fall: 1 },
  axe: { pose: 'xChop', reach: 1.4, fall: 2 },
  spear: { pose: 'xImpale', reach: 1.55, fall: 1 },
  gun: { pose: 'xChop', reach: 1.1, fall: 2 },             // brought down like a club: nobody is shot on their knees here
};
const styleOf = (p) => { const w = p.weapon; return !w || w.def.fist ? 'fists' : w.def.kind === 'gun' ? 'gun' : w.type; };

const DUR = 0.95, HIT = 0.42, STEP_IN = 0.15;              // a rival: seconds for the move, until the blow, and to step in
const LEAP = 0.5, DRIVE = 0.42, STAND = 0.55;              // a beast: in the air, bearing down, standing over it
const right = () => view.az + Math.PI / 2;                 // screen-right on the ground: a killing is shown side-on

// Is this one ready to be executed, and by what kind of blow?
const kindOf = (e) => (!e.alive || e.doomed || e.untargetable || e.gift ? null : e.downT > 0 ? (e.def.giant ? 'beast' : 'rival') : e.mountable && e.dazeT > 0 ? 'beast' : null);

// The victim an attack would execute. With a direction (`ang`), only one that lies that way.
// fresh: the button was just pressed. A held attack goes on to finish a rival, but never a beast that could be ridden.
export function victimNear(p, fresh = true, ang = null) {
  if (!p.grounded || p.rolling || p.mount || p.exec || p.plunge) return null;
  let best = null, bs = 1e9;
  for (const e of G.enemies) {
    const kind = kindOf(e);
    if (!kind || (kind === 'beast' && !fresh)) continue;
    const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz) - e.r;
    if (d > (kind === 'beast' ? 2.6 : 2.0) || Math.abs(e.y - p.y) > (e.def.giant ? 2.4 : 1.2)) continue;
    if (e.openT < (kind === 'beast' ? (e.def.giant ? 0.4 : 0.8) : 0.15)) continue;
    const off = ang === null ? 0 : Math.abs(angDiff(ang, Math.atan2(dz, dx)));
    if (off > 1.35 && d > 0.3) continue;
    if (d + off < bs) { bs = d + off; best = e; }
  }
  return best;
}
export const isBeastKill = (e) => kindOf(e) === 'beast';

// Somewhere the gladiator can stand: level, dry, inside the pit and clear of the pyres.
function clear(x, z, y) {
  if (beyond(x, z, 0.65) > 0 || Math.abs(Terrain.heightAt(x, z) - y) > 0.4 || Terrain.dangerAt(x, z, y)) return false;
  const A = G.arena;
  return !!Terrain.deep || !(A.pyresOn && A.pyreY > -1 && A.pyres.some((q) => Math.hypot(x - q.x, z - q.z) < q.r + 0.5));
}

export function beginExecution(p, e) {
  const kind = kindOf(e);
  if (!kind) return false;
  const key = styleOf(p), S = STYLE[key], to = Math.atan2(e.z - p.z, e.x - p.x);
  const X = p.exec = { e, kind, key, S, t: 0, hit: false, x0: p.x, z0: p.z, y0: p.y, ang: to, reach: S.reach * (e.rig ? 0.55 + 0.45 * e.rig.scale : 1), stay: false };
  p.atk = null; p.queued = false; p.bagAim = 0; p.speedNow = 0; p.moveX = p.moveZ = 0; p.kx = p.kz = 0;
  e.doomed = true; e.kx = e.kz = 0; e.stunT = 0; e.noCollide = true;
  if (e.atk) e.endAttack(1);
  if (kind === 'rival') {
    // step round to a side where both can be seen, if there is footing there
    const RIGHT = right(), side = Math.abs(angDiff(to, RIGHT)) < Math.PI / 2 ? RIGHT : RIGHT + Math.PI, a = side + clamp(angDiff(side, to), -0.65, 0.65);
    const fits = (q) => clear(e.x - Math.cos(q) * X.reach, e.z - Math.sin(q) * X.reach, e.y);
    if (fits(a)) X.ang = a; else if (!fits(to)) X.stay = true;
    const A = p.rig.anim, up = e.rig.scale, chest = 1.03 * up;
    A.pitch = Math.atan2(1.16 - chest, X.reach - 0.55);
    FX.dust(p.x, p.z, 4, p.y + 0.1);
  } else {
    Audio.play('jump'); FX.dust(p.x, p.z, 8, p.y + 0.1, 4);
    p.grounded = false;
    const RIGHT = right(); X.ang = Math.abs(angDiff(to, RIGHT)) < Math.PI / 2 ? RIGHT : RIGHT + Math.PI;        // side-on again, whichever way the beast lies
  }
  Audio.play('heartbeat'); Crowd.gasp(kind === 'beast' ? 1 : 0.6);
  return true;
}

// The gladiator's whole frame while an execution runs.
export function tickExecution(p, dt) {
  const X = p.exec, e = X.e, A = p.rig.anim;
  X.t += dt; sound(X, (X.kind === 'rival' ? HIT : LEAP) - X.t);
  A.moving = 0; A.variant = 1; p.speedNow = 0; p.prompt = null;
  if (!X.hit && !e.alive) { finish(p); return; }           // the floor took it first, or the round ended
  if (X.kind === 'rival') {
    if (!X.hit) {
      const k = smooth(clamp01(X.t / STEP_IN));
      if (!X.stay) { p.x = lerp(X.x0, e.x - Math.cos(X.ang) * X.reach, k); p.z = lerp(X.z0, e.z - Math.sin(X.ang) * X.reach, k); }
      e.facing = angDamp(e.facing, X.ang + Math.PI, 16, dt);
      e.rig.anim.look = damp(e.rig.anim.look || 0, X.t > 0.12 ? 1 : 0, 14, dt);
    }
    p.facing = angDamp(p.facing, X.ang, 20, dt);
    p.vertical(dt);
    if (p.exec !== X) return;
    A.action = X.S.pose; A.u = X.t / DUR;
    if (!X.hit && X.t >= HIT) { strike(p, X); A.snap = true; }
    if (X.t >= DUR) finish(p);
  } else beast(p, X, dt, A);
  p.sync(dt);
}

// A recorded blow has a breath before it, so it is begun that much earlier, as the clock on the wall goes. left: seconds until it lands
function sound(X, left) {
  const name = X.kind === 'beast' ? 'executeBeast' : 'execute', lead = Audio.lead(name);
  if (!X.hit && !X.heard && lead && G.dt > 0 && left * (G.realDt / G.dt) <= lead) { X.heard = true; Audio.play(name); }
}

// where the feet go on the back of a beast
function perch(e) {
  if (e.def.perch) return e.def.perch(e);
  const c = Math.cos(e.facing), s = Math.sin(e.facing), z = e.seat.z + 0.15 * e.size;
  return { x: e.x + c * z, z: e.z + s * z, y: e.y + e.seat.y + (0.81 + (e.seatBob || 0)) * e.size };
}
function beast(p, X, dt, A) {
  const e = X.e;
  p.grounded = false; p.vy = 0;
  if (X.t < LEAP) {
    const k = X.t / LEAP, q = perch(e);
    p.x = lerp(X.x0, q.x, k); p.z = lerp(X.z0, q.z, k);
    p.y = lerp(X.y0, q.y, k) + 4 * 1.75 * k * (1 - k);
    p.facing = angDamp(p.facing, X.ang, 16, dt);
    A.action = 'xLeap'; A.u = k;
    return;
  }
  const hit = !X.hit, t = X.t - LEAP;
  if (hit) {
    // no in-between: one frame it is above the beast, the next it is through it, and the beast is flat on the ground
    p.facing = X.ang; strike(p, X);
    A.snap = true; e.deadT = 0.1;
    for (let i = 0; i < 6 && e.def.animate; i++) e.def.animate(e, 0.02);
  }
  const q = perch(e);
  p.x = q.x; p.z = q.z; p.y = q.y;
  if (t < DRIVE) { A.action = 'xDrive'; A.u = hit ? 0.2 : Math.max(0.2, t / DRIVE); } else {
    // on their feet, over the thing they killed, for everyone to see
    p.facing = angDamp(p.facing, view.az + Math.PI - 0.5, 7, dt);
    A.action = p.weapon && !p.weapon.def.fist ? 'raise' : 'cheer'; A.u = 0.12 + ((t - DRIVE) / STAND) * 0.72;
  }
  if (t >= DRIVE + STAND) {
    // down again on the side they came from
    const a = Math.atan2(X.z0 - p.z, X.x0 - p.x), d = Math.min(Math.hypot(X.z0 - p.z, X.x0 - p.x), e.r + 1.1);
    p.vy = 6.2; p.airT = 1; p.kx = Math.cos(a) * d * 9; p.kz = Math.sin(a) * d * 9;       // (a shove dies away at 9 a second: it carries exactly d)
    Audio.play('jump');
    finish(p);
  }
}

function finish(p) {
  const X = p.exec;
  p.exec = null; p.iT = Math.max(p.iT, 0.5); p.fireT = Math.max(p.fireT, 0.15);
  if (X.e.alive) { X.e.doomed = false; X.e.noCollide = false; } else if (X.hit) X.e.spill();       // what they carried falls once the blade is free
}

// The blow.
function strike(p, X) {
  const e = X.e, beastly = X.kind === 'beast', S = X.S, c = Math.cos(X.ang), s = Math.sin(X.ang), up = e.rig ? e.rig.scale : 1;
  X.hit = true;
  const foes = G.enemies.reduce((n, q) => n + (q.alive && !q.gift && !q.proxy ? 1 : 0), 0), big = beastly || e.boss || foes <= 1;
  const chest = beastly ? p.y - 0.1 : e.y + up, gy = Terrain.heightAt(e.x, e.z);
  const moving = Terrain.blockAt(e.x, e.z), ground = moving ? (moving.moveA ? null : () => Terrain.heightAt(e.x, e.z)) : undefined;

  // ink: black, with a few white flecks, flung the way the blow went
  const cone = beastly || S.fall === 2 ? Math.PI : 0.38, n = big ? 34 : 24;
  FX.burst(e.x, chest, e.z, { n, speed: beastly ? 7 : 9, up: beastly ? 10 : S.fall === 3 ? 8 : 4, size: 0.17, life: 0.75, grey: [0, 0.06], dirX: c, dirZ: s, cone, floorY: gy });
  FX.burst(e.x, chest, e.z, { n: n >> 1, speed: 7, up: beastly ? 8 : 5, size: 0.08, life: 0.55, grey: 1, dirX: c, dirZ: s, cone, floorY: gy });
  const out = beastly || S.fall === 2 ? 0 : 1.1;
  if (ground !== null && gy > -3) FX.splat(e.x + c * out, gy, e.z + s * out, (beastly ? 2.9 : 1.75) * Math.max(1, up * 0.9), { ang: X.ang, ground });

  if (beastly && p.weapon && p.weapon.def.kind === 'gun' && p.weapon.ammo > 0) {        // into the back of a beast it goes off as well
    muzzleFlash(p.x + Math.cos(p.facing) * 0.5, p.y + 0.35, p.z + Math.sin(p.facing) * 0.5, p.facing, shotLook(p.weapon.def.proj, 'player'), 8);
    Audio.play(p.weapon.def.sound);
  }
  if (beastly) { FX.ring(e.x, e.z, 0.6, e.r + 3.4, 0.4, { y: gy }); FX.dust(e.x, e.z, 18, gy + 0.1, 7); }
  if (e.def.giant) FX.burst(e.x, chest, e.z, { n: 26, speed: 8, up: 11, size: 0.24, life: 0.9, grav: 16, ramp: RAMP[e.def.sap || 'acid'] });      // the Devourer bleeds acid

  e.slain = beastly ? 'crushed' : S.fall;
  if (S.fall === 3 && !beastly) { e.vy = 5.5; e.grounded = false; e.kx = c * 9; e.kz = s * 9; } else e.kx = e.kz = 0;
  e.doomed = false;
  const left = e.hp;
  e.hp = 0;
  p.onDealt(left, e, true, { src: 'execute' });
  e.die({ src: 'execute', fromX: p.x, fromZ: p.z, noLoot: true });

  // what it is worth to the gladiator
  if (G.run) G.run.stats.executions++;
  Skills.gain(LESSON.execute); if (Skills.knows('show')) { p.surge.fury = Math.max(p.surge.fury, 6); FX.text(p.x, p.y + 3.4, p.z, 'FOR THE CROWD', 'word gold'); }
  p.addUlt(beastly ? 14 : 8); p.heal(beastly ? 8 : 4);
  FX.hitstop(big ? 0.17 : 0.12); FX.shake(big ? 1.2 : 0.8); rumble(1, 1, big ? 420 : 260);
  G.slowmo = Math.max(G.slowmo, big ? 0.75 : 0.3);
  if (!X.heard) { Audio.play('execute'); Audio.play(S.fall === 3 ? 'heavyHit' : 'hit'); }
  Crowd.cheer(big ? 0.9 : 0.4); if (big) { Crowd.wave(); Audio.play('cheer'); }
  G.arena.eyeWide = big ? 1 : 0.6;
  Plate.show(e.x, chest, e.z, big ? 0.17 : 0.12, e.def.giant ? 2.6 : beastly ? 1.7 : Math.max(1, up * 0.85), [p.root, e.bodyGroup || e.root]);
}

// ---------------------------------------------------------------- the plate
// For a few frames only the two of them are drawn, on a ragged burst of white against black, whatever the light of the round.
// They (and the lights, and whatever sparks fly) are put on a second layer that the camera switches to.
const L = 1, CUT = new THREE.Color(0x000000);
export const Plate = {
  t: 0, mesh: null, paper: null, shown: [],
  init() {
    // a ragged star with loose shards beyond it
    const pos = [], n = 26, tri = (a, b, d) => { for (const q of [a, b, d]) pos.push(q[0], q[1], 0); };
    const at = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
    const rim = []; for (let i = 0; i < n * 2; i++) rim.push(at(((i + rand(-0.25, 0.25)) / (n * 2)) * TAU, i % 2 ? rand(0.62, 0.74) : rand(0.95, 1.5)));
    for (let i = 0; i < rim.length; i++) tri([0, 0], rim[i], rim[(i + 1) % rim.length]);
    for (let i = 0; i < 16; i++) { const a = rand(0, TAU), r = rand(1.35, 1.7), w = rand(0.012, 0.035); tri(at(a - w, r), at(a + w, r), at(a, r + rand(0.25, 0.8))); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff, depthWrite: false, side: THREE.DoubleSide }));
    this.mesh.layers.set(L); this.mesh.frustumCulled = false; this.mesh.renderOrder = -5; this.mesh.visible = false;
    gfx.scene.add(everywhere(this.mesh));
    gfx.scene.traverse((o) => { if (o.isLight) o.layers.enable(L); });
    FX.onPlate(L);
  },
  // o: roots of what is to be seen
  show(x, y, z, sec, size, roots) {
    const S = G.settings;
    if (!this.mesh || !S.shake || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    this.clear();
    this.t = this.dur = sec; this.size = 2.5 * size;
    this.shown = roots;
    for (const r of roots) r.traverse((o) => o.layers.enable(L));
    this.mesh.quaternion.copy(gfx.camera.quaternion); this.mesh.rotateZ(rand(0, TAU));
    this.mesh.position.set(x, y, z).addScaledVector(gfx.low ? new THREE.Vector3(x, y, z).sub(gfx.camera.position).normalize() : gfx.camera.getWorldDirection(new THREE.Vector3()), 14);      // behind them both
    if (gfx.low) this.size *= 1 + 14 / gfx.reach.value;
    this.mesh.scale.setScalar(this.size * 0.8);
    this.mesh.visible = true;
    const full = gfx.colour.value;                       // (ivory and ink in colour)
    this.mesh.material.color.set(full ? 0xfff1d8 : 0xffffff); CUT.set(full ? 0x07040d : 0x000000);
    this.paper = gfx.scene.background; gfx.scene.background = CUT;
    gfx.camera.layers.set(L);
    G.player.root.visible = true;
  },
  update(realDt) {
    if (this.t <= 0) return;
    this.t -= realDt;
    if (this.t <= 0) { this.clear(); return; }
    this.mesh.scale.setScalar(this.size * (0.8 + 0.35 * (1 - this.t / this.dur)));
  },
  clear() {
    this.t = 0;
    if (!this.paper) return;
    if (gfx.scene.background === CUT) gfx.scene.background = this.paper;      // unless the light has changed meanwhile
    this.paper = null;
    gfx.camera.layers.set(0); this.mesh.visible = false;
    for (const r of this.shown) r.traverse((o) => o.layers.disable(L));
    this.shown = [];
  },
};
