// Those who won their ten rounds and stayed: who sits, stands and sleeps in the common hall under the arena, what each of
// them looks like out of their armour, and what they are busy with. What they say is in game/rest.js.

import { THREE, Geo, MAT } from '../core/gfx.js';
import { ACCENT } from '../config.js';
import { angDiff, angDamp, clamp, clamp01, damp, smooth } from '../core/util.js';
import { FX } from '../core/fx.js';
import { Audio } from '../core/audio.js';
import { makeHumanoid } from './humanoid.js';
import { tigerModel, MANE } from './tiger.js';
import { instance } from './rig.js';
import { weaponModel } from '../items/models.js';
import { paintOf } from '../game/strikes.js';

// Skins of every colour but the gladiator's own, faces bare, and one loud colour each, as in the pit.
const base = { skin: 0.44, armor: 0.34, trim: 0.76, leather: 0.2, cloth: 0.44, dark: 0.06, helm: 'bare', pauldron: 'none', chest: 'bare', skirt: 'sash', greaves: 'none', legs: 'cloth', bulk: 1, glow: 1.8, hands: 1.1 };
const LOOK = {
  keeper: { ...base, skin: 0.5, armor: 0.5, cloth: 0.62, helm: 'disc', chest: 'wraps', skirt: 'robe', bulk: 0.9, headSize: 1.34, dye: { sk: 'umber', cl: 'chalk', ar: 'chalk', tr: 'brass' } },
  smith: { ...base, skin: 0.34, bulk: 1.62, gut: 0.7, hd: 'bald', beard: 0.2, hair: 0.42, brow: 'plate', chest: 'straps', skirt: 'rags', legs: 'wraps', hands: 1.25, dye: { sk: 'umber', cl: 'cinder', hr: 'rust', le: 'leather' } },
  captain: { ...base, skin: 0.52, hd: 'crop', hair: 0.62, chest: 'vest', skirt: 'coat', greaves: 'both', bulk: 1.14, paint: 'cobalt', dye: { sk: 'pallor', cl: 'cobalt', hr: 'chalk', ar: 'cobalt', lg: 'leather' } },
  duelist: { ...base, skin: 0.46, hd: 'braid', hair: 0.07, chest: 'wraps', legs: 'wraps', bulk: 0.84, scarf: [0.7, 0.52], dye: { sk: 'umber', cl: 'venom', sf: 'venom', tr: 'iron', lg: 'leather' } },
  breacher: { ...base, skin: 0.4, hd: 'bald', hair: 0.3, chest: 'ribs', skirt: 'rags', bulk: 1.74, gut: 0.4, cape: 'tatters', hands: 1.2, dye: { sk: 'slab', cl: 'tyrian', ar: 'husk', tr: 'chalk', hr: 'slab' } },
  red: { ...base, skin: 0.44, hd: 'bun', hair: 0.06, chest: 'wraps', legs: 'wraps', bulk: 0.98, paint: 'coral', dye: { sk: 'sienna', cl: 'coral', lg: 'chalk' } },
  blue: { ...base, skin: 0.5, hd: 'bun', hair: 0.5, chest: 'wraps', legs: 'wraps', bulk: 0.98, paint: 'verdigris', dye: { sk: 'umber', cl: 'verdigris', hr: 'saffron', lg: 'chalk' } },
  spear: { ...base, skin: 0.5, cloth: 0.7, hd: 'braid', hair: 0.3, chest: 'harness', skirt: 'pteruges', legs: 'bare', greaves: 'L', bulk: 1.05, hem: 'coral', dye: { sk: 'sienna', cl: 'chalk', hr: 'umber', lg: 'sienna' } },
  hob: { ...base, skin: 0.5, hd: 'long', hair: 0.36, beard: 0.26, brow: 'kind', chest: 'straps', skirt: 'rags', pauldron: 'L', bulk: 1.7, gut: 1.4, hands: 1.2, dye: { sk: 'skin', cl: 'crimson', hr: 'cinder', tr: 'chalk' } },
  quill: { ...base, skin: 0.44, hd: 'long', hair: 0.72, brow: 'kind', chest: 'vest', skirt: 'coat', bulk: 0.88, hood: true, dye: { sk: 'umber', cl: 'saffron', ar: 'saffron', hr: 'chalk', lg: 'leather' } },
  pell: { ...base, skin: 0.5, hd: 'bald', hair: 0.7, chest: 'wraps', skirt: 'coat', bulk: 0.96, hood: true, sleepy: true, dye: { sk: 'pallor', cl: 'indigo', hr: 'chalk', lg: 'indigo' } },
  rider: { ...base, skin: 0.44, hd: 'crop', hair: 0.06, chest: 'bones', skirt: 'loin', legs: 'bare', bulk: 0.96, scarf: [0.5, 0.38], paint: 'chalk', dye: { sk: 'sienna', cl: 'crimson', tr: 'chalk', lg: 'sienna' } },
  gunner: { ...base, skin: 0.5, hd: 'crop', hair: 0.4, brow: 'plate', chest: 'vest', skirt: 'coat', legs: 'wraps', bulk: 1.02, dye: { sk: 'skin', cl: 'tyrian', ar: 'husk', hr: 'cinder', lg: 'leather' } },
};

// ---- what they hold ----
const goods = new Map();
function thing(key, fn) {
  let g = goods.get(key);
  if (!g) { const geo = new Geo({ ink: 0.015, dye: 'brass' }); fn(geo); goods.set(key, g = geo.build()); }
  const m = new THREE.Mesh(g, MAT.toon); m.castShadow = true; m.userData.sharedGeo = true; return m;
}
const HALF = Math.PI / 2;
const cup = () => thing('cup', (g) => { g.cyl(0.062, 0.082, 0.17, 9, { p: [0, 0.0, 0.05], r: [HALF + 1.2, 0, 0], v: [0.34, 0.62] }); });
const hammer = () => thing('hammer', (g) => { g.cyl(0.03, 0.034, 0.62, 7, { p: [0, 0, 0.24], r: [HALF, 0, 0], v: 0.34, dye: 'wood' }); g.box(0.17, 0.34, 0.17, { p: [0, 0.02, 0.56], v: [0.28, 0.6], dye: 'iron' }); g.box(0.19, 0.06, 0.19, { p: [0, 0.02, 0.56], v: 0.6 }); });
const tongs = () => thing('tongs', (g) => { for (const s of [-1, 1]) g.sweep([[s * 0.05, 0, -0.12], [s * 0.02, 0, 0.12], [s * 0.035, 0, 0.3], [s * 0.012, 0, 0.44]], 0.017, { sides: 5, v: 0.44, dye: 'iron' }); });
const staff = () => thing('staff', (g) => { g.cyl(0.032, 0.032, 1.5, 7, { p: [0, 0, 0.5], r: [HALF, 0, 0], v: 0.46, dye: 'wood' }); for (const z of [-0.2, 1.2]) g.cyl(0.042, 0.042, 0.13, 7, { p: [0, 0, z], r: [HALF, 0, 0], v: 0.6 }); });
const stone = () => thing('stone', (g) => g.box(0.09, 0.05, 0.2, { p: [0, -0.02, 0.04], v: 0.5, dye: 'chalk' }));

// Where everybody is. act: what they do; at: [x, z], face: which way (radians, atan2(z, x)); seat: how high they sit; y: off the ground by.
const D = Math.PI / 180;
export const PLACES = [
  { id: 'keeper', look: 'keeper', scale: 1.06, at: [-4.75, 1.35], face: 58 * D, act: 'fold' },
  { id: 'captain', look: 'captain', at: [-6.22, 6.08], face: 45 * D, act: 'whet', seat: 0.6, y: 0, held: () => weaponModel('sword'), off: stone },
  { id: 'duelist', look: 'duelist', at: [-18.56, -14.2], face: 0, act: 'ledge', r: 0.5 },
  { id: 'smith', look: 'smith', scale: 1.1, at: [-7.35, -22.1], face: 78 * D, act: 'forge', held: hammer, off: tongs },
  { id: 'gunner', look: 'gunner', at: [4.6, -21.86], face: 90 * D, act: 'whet', seat: 0.46, held: () => weaponModel('laser'), off: stone },
  { id: 'breacher', look: 'breacher', scale: 1.18, at: [15.7, -21.4], face: -46 * D, act: 'cross' },
  { id: 'red', look: 'red', at: [24.2, 0], face: 0, act: 'spar', held: staff }, { id: 'blue', look: 'blue', at: [26.2, 0], face: 180 * D, act: 'spar', held: staff, partner: 'red' },
  { id: 'spear', look: 'spear', at: [29.55, -5.95], face: 133 * D, act: 'sit', seat: 0.52 },
  { id: 'hob', look: 'hob', scale: 1.14, at: [-0.6, 21.62], face: 90 * D, act: 'sup', seat: 0.52, held: cup }, { id: 'quill', look: 'quill', at: [1.7, 21.62], face: 104 * D, act: 'tell', seat: 0.52 },
  { id: 'pell', look: 'pell', at: [3.3, 24.8], face: -90 * D, act: 'sup', seat: 0.52, held: cup },
  { id: 'rider', look: 'rider', at: [-9.3, 25.55], face: 74 * D, act: 'loll', r: 0.7 },
];

class Victor {
  constructor(o, ground, parent) {
    Object.assign(this, { id: o.id, x: o.at[0], z: o.at[1], home: [...o.at], face: o.face, facing: o.face, act: o.act, r: o.r || 0.45, seated: o.seat !== undefined, partner: o.partner });
    this.y = ground(this.x, this.z) + (o.y || 0); if (!Number.isFinite(this.y)) this.y = 0;
    this.rig = makeHumanoid(LOOK[o.look], o.scale || 1); this.root = new THREE.Group(); this.root.add(this.rig.root); parent.add(this.root);
    this.height = this.rig.height * (this.seated || o.act === 'ledge' ? 0.72 : o.act === 'loll' ? 0.55 : 1);
    if (o.held) this.rig.setHeld(o.held(), 1); if (o.off) this.rig.handL.add(o.off());
    const a = this.rig.anim; a.action = o.act === 'spar' ? 'idle' : o.act; a.seat = (o.seat || 0) / (o.scale || 1); a.t = o.at[0] * 3.1 + 40; a.armed = o.act === 'spar'; a.snap = true;
    this.t = 0; this.u = 0; this.look = 0;
    this.sync(0);
  }
  sync(dt, speed = 0) { this.root.position.set(this.x, this.y, this.z); this.root.rotation.y = HALF - this.facing; this.rig.update(dt, speed); }
  // p: the gladiator; hail: they are being spoken to
  update(dt, p, hail) {
    this.t += dt;
    const a = this.rig.anim, dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz), near = Math.abs(p.y - this.y) < 2.5 && d < (hail ? 9 : 4.6);
    const to = angDiff(this.facing, Math.atan2(dz, dx));
    this.look = damp(this.look, near && Math.abs(to) < 2.3 ? -clamp(to, -1.25, 1.25) : 0, hail ? 7 : 3.2, dt);
    a.lookY = this.look; a.nod = damp(a.nod, hail || near ? -0.6 : this.act === 'whet' ? 1 : 0, 4, dt); a.moving = 0;
    // whoever stands turns to whoever speaks to them, and back again
    if (!this.seated && this.act !== 'ledge' && this.act !== 'loll' && this.act !== 'spar') this.facing = angDamp(this.facing, hail && this.act !== 'forge' ? Math.atan2(dz, dx) : this.face, hail ? 4.5 : 1.6, dt);
    if (this.act === 'whet' || this.act === 'sup' || this.act === 'tell') a.action = hail ? 'sit' : this.act;
    if (this.act === 'forge') this.forge(dt, d, hail);
  }
  // a blow every second and a bit: sparks, and a ring that carries as far as the Well
  forge(dt, d, hail) {
    const a = this.rig.anim, was = this.u;
    if (hail && this.u > 0.98) { a.action = 'fold'; return; }
    this.u += dt / 1.18; if (this.u >= 1) this.u -= 1; a.action = 'forge'; a.u = this.u;
    if (was < 0.6 && this.u >= 0.6) {
      const X = this.x + 0.25, Y = this.y + 1.02, Z = this.z + 1.2;
      for (let i = 0; i < 11; i++) { const q = Math.random() * 6.28, s = 1.4 + Math.random() * 3; FX.spawn(X, Y, Z, Math.cos(q) * s, 1.6 + Math.random() * 3, Math.sin(q) * s, 0.3 + Math.random() * 0.35, 0.06, 0.6, 12, 0, ACCENT.fire.core, ACCENT.fire.mid); }
      if (d < 26) Audio.play('anvil', clamp01(1.1 - d / 24));
    }
  }
}

// Two with staves, going round each other. A round of six beats; on each of them somebody comes in, and the other is ready, or not quite.
const BEATS = [
  { d: 1.5, a: 0, act: 'slash', v: 1, b: 'parry', near: 1.32 }, { d: 1.3, a: 1, act: 'slash', v: -1, b: 'parry', near: 1.36 }, { d: 1.7, a: 0, act: 'stab', v: 0, b: 'slip', near: 1.5 },
  { d: 1.6, a: -1, near: 2.3 }, { d: 1.4, a: 1, act: 'chop', v: 1, b: 'parry', near: 1.3 }, { d: 1.9, a: 1, act: 'slash', v: 1, b: 'hit', near: 1.4 }, { d: 2.6, a: -1, near: 2.7 },
];
class Bout {
  constructor(a, b, x, z) { this.w = [a, b]; this.x = x; this.z = z; this.i = 0; this.t = 0; this.ang = 0.4; this.gap = 2.4; for (const v of this.w) v.rig.paint = null; }
  update(dt, p) {
    const B = BEATS[this.i], was = this.t; this.t += dt; this.ang += dt * 0.24;
    this.gap = damp(this.gap, B.near, 5, dt);
    const d = Math.hypot(p.x - this.x, p.z - this.z);
    const hit = 0.42 * Math.min(1, B.d) + 0.02;
    this.w.forEach((v, k) => {
      const q = this.ang + (k ? Math.PI : 0), slip = B.b === 'slip' && k !== B.a ? smooth(clamp01((this.t - 0.24) / 0.2)) * (1 - smooth(clamp01((this.t - 1) / 0.5))) : 0;
      const X = this.x + Math.cos(q + slip * 0.55) * this.gap * 0.5, Z = this.z + Math.sin(q + slip * 0.55) * this.gap * 0.5, sp = Math.hypot(X - v.x, Z - v.z) / Math.max(dt, 1e-3);
      v.x = X; v.z = Z; const o = this.w[1 - k], a = v.rig.anim; v.facing = angDamp(v.facing, Math.atan2(o.z - v.z, o.x - v.x), 14, dt); a.lookY = 0; a.moving = damp(a.moving, clamp01(sp / 1.6), 10, dt);
      if (B.a === k) { const u = clamp01(this.t / Math.min(0.95, B.d)); a.action = u < 1 ? B.act : 'idle'; a.u = u; a.variant = B.v; if (!v.rig.paint) v.rig.paint = { ...paintOf('sword', 1.75), pal: 'gust' }; }
      else if (B.a >= 0) { a.action = B.b === 'parry' ? (this.t > 0.12 && this.t < 0.85 ? 'block' : 'idle') : B.b === 'hit' ? (this.t > hit && this.t < hit + 0.4 ? 'hit' : 'idle') : 'idle'; }
      else a.action = 'idle';
      v.sync(dt, sp); v.rig.brush();
    });
    if (B.a >= 0 && B.b !== 'slip' && was < hit && this.t >= hit) {
      const [A, C] = this.w, mx = (A.x + C.x) / 2, mz = (A.z + C.z) / 2; FX.sparks(mx, A.y + 1.35, mz, 4, 3); if (d < 24) Audio.play('staves', clamp01(1.1 - d / 22) * (B.b === 'hit' ? 0.7 : 1));
    }
    if (this.t >= B.d) { this.t = 0; this.i = (this.i + 1) % BEATS.length; }
  }
}

// A void tiger, asleep on a carpet. The light in it sinks and rises with its breath; the mane lies shut.
class Sleeper {
  constructor(x, y, z, face, parent) {
    const root = new THREE.Group(); parent.add(root); const { J } = instance(tigerModel(), root); this.J = J; this.t = 0; this.x = x; this.y = y; this.z = z;
    root.position.set(x, y, z); root.rotation.y = HALF - face; this.root = root;
    this.mane = MANE.map((m, i) => ({ b: J['m' + i], axis: m.axis, k: m.k }));
    const leg = (h, k, a, b, s) => { J[h].rotation.set(a, 0, s * 0.16); J[k].rotation.x = b; };
    leg('FLh', 'FLk', -1.42, -0.06, 1); leg('FRh', 'FRk', -1.2, -0.9, -1); leg('HLh', 'HLk', -1.5, 2.3, 1.6); leg('HRh', 'HRk', -1.45, 2.3, -1.6);
    this.update(0);
  }
  update(dt) {
    this.t += dt; const J = this.J, br = Math.sin(this.t * 1.15), dream = smooth(clamp01((Math.sin(this.t * 0.21) - 0.86) / 0.1));
    J.body.position.y = 0.55 + br * 0.018; J.body.rotation.z = 0.06; J.fore.rotation.x = 0.1 + br * 0.012; J.hind.rotation.x = -0.02;
    J.head.rotation.set(0.42, 0.5 + dream * 0.06 * Math.sin(this.t * 9), 0.26, 'YXZ'); J.jaw.rotation.x = 0.03 + dream * 0.05 * Math.sin(this.t * 7);
    for (let i = 0; i < 4; i++) { J['tail' + i].rotation.x = [-0.16, 0.0, 0.02, 0.04][i]; J['tail' + i].rotation.y = [0.55, 0.62, 0.55, 0.42][i] + 0.05 * Math.sin(this.t * 0.7 - i) + (i === 3 ? dream * 0.4 * Math.sin(this.t * 6) : 0); }
    for (const m of this.mane) m.b.quaternion.setFromAxisAngle(m.axis, 0.05 + 0.03 * br + dream * 0.12);
    const k = 0.84 + 0.13 * clamp01(0.5 + 0.5 * br) + dream * 0.05; for (const n of ['gF', 'gH']) J[n].scale.set(k, k, 1); for (const n of ['gfl', 'gfr', 'ghl', 'ghr']) J[n].scale.set(k, 1, k); J.eyes.scale.set(0.6, 0.3, 1);
  }
}

// the rack beside the forge: what is waiting to be mended
const RACK = [['axe', -0.82, 0.52, 0.06], ['spear', -0.4, 0.86, -0.05], ['sword', 0.02, 1.62, 0.05], ['dagger', 0.42, 1.68, -0.04], ['boltgun', 0.8, 1.1, 0.08]];
function rack(parent) {
  for (const [type, x, y, lean] of RACK) {
    const m = weaponModel(type), up = type === 'axe' || type === 'spear'; m.rotation.set(up ? -HALF : HALF, lean, type === 'sword' ? HALF : 0.2); m.position.set(-14.2 + x, 2.4 + y, -24.12); parent.add(m);
  }
}

export function gather(ground, parent) {
  rack(parent);
  const all = PLACES.map((o) => new Victor(o, ground, parent)), by = {}; for (const v of all) by[v.id] = v;
  const bout = new Bout(by.red, by.blue, 25.2, 0.2), cat = new Sleeper(-9.7, ground(-9.7, 24.2), 24.15, -0.25, parent);
  return {
    all, by, cat,
    update(dt, p, hailed) { for (const v of all) { v.update(dt, p, hailed === v); if (v.act !== 'spar') v.sync(dt); } if (!hailed || hailed.act !== 'spar') bout.update(dt, p); else for (const v of bout.w) { v.rig.anim.action = 'fold'; v.rig.anim.moving = 0; v.facing = angDamp(v.facing, Math.atan2(p.z - v.z, p.x - v.x), 5, dt); v.sync(dt); } cat.update(dt); },
  };
}
