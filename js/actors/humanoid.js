// The human figure: the gladiator, the rivals, the widow's rider and the brute
// champion. One skinned mesh on a skeleton of some twenty bones, modelled from
// lofted limbs, inked in black, and posed procedurally. Cloth, plumes and capes
// hang from spring chains (see rig.js).
//
// Local frame: +Z forward, +Y up, right arm on -X. The feet stand on y = 0.
// Limb joints: negative X rotation swings a limb forward.
// Held weapons sit in the grip with their business end along +Z.

import { Strokes } from '../core/strokes.js';
import { THREE, Geo, MAT } from '../core/gfx.js';
import { ACCENT, DUSTY, HIGH } from '../config.js';
import { damp, clamp, clamp01, smooth, lerp } from '../core/util.js';
import { makeBones, skinMesh, brawn, Dangle } from './rig.js';
import { exoLayers } from './exo.js';
import { bootLayer } from './boots.js';
import { skull as blade } from './tiger.js';

const HIP = 0.93;
const PI = Math.PI;

// skin/armor/trim/leather/cloth/dark are greys, and `dye` says what they are made of (see W in buildModel). `glow` is a white
// self-lit grey (eyes, slits), `glowC` an accent colour for the same. bulk: muscle. The rest pick the kit.
// Drawn for a camera that looks down from far off: big heads, hands and boots, wide shoulders, short legs, and one loud colour
// to a trade that nobody else wears, so that a glance across the pit is enough. Blue for the sword, red for the axe, lime for the
// knives, white and coral for the spears, violet for the guns, orange for the fire, bare slate skin and saffron for the fists.
// The gladiator alone is warm skin and turquoise.
export const LOOKS = {
  // the chaser, behind a round shield: blue iron edged with brass, a tall blue comb over the helm
  swordsman: { skin: 0.46, armor: 0.36, trim: 0.78, leather: 0.17, cloth: 0.44, dark: 0.05, helm: 'visor', pauldron: 'both', chest: 'plate', skirt: 'tassets', greaves: 'both', legs: 'cloth', bulk: 1.2, glow: 2.4,
    dye: { sk: 'pallor', cl: 'cobalt', pl: 'cobalt' } },
  // the headsman: a barrel of a body, and no face
  axeman: { skin: 0.52, armor: 0.3, trim: 0.74, leather: 0.16, cloth: 0.36, dark: 0.05, helm: 'slab', pauldron: 'L', chest: 'straps', skirt: 'rags', greaves: 'none', legs: 'cloth', bulk: 1.62, gut: 1.2, glow: 2.2, hands: 1.15,
    dye: { sk: 'pallor', cl: 'crimson', tr: 'chalk' } },
  // knives, thin and quick, two long ends of cloth streaming behind
  duelist: { skin: 0.46, armor: 0.2, trim: 0.76, leather: 0.13, cloth: 0.48, dark: 0.05, helm: 'veil', pauldron: 'none', chest: 'wraps', skirt: 'sash', greaves: 'none', legs: 'wraps', bulk: 0.86, glow: 2.6, scarf: [0.7, 0.52], tails: 2,
    dye: { sk: 'pallor', cl: 'venom', tr: 'iron', sf: 'venom' } },
  spearman: { skin: 0.5, armor: 0.34, trim: 0.8, leather: 0.17, cloth: 0.84, dark: 0.05, helm: 'crest', plume: 0.5, pauldron: 'L', chest: 'harness', skirt: 'pteruges', greaves: 'L', legs: 'bare', bulk: 1.05, quiver: true, crest: 1.35, hem: 'coral',
    dye: { sk: 'pallor', tr: 'chalk', cl: 'chalk', pl: 'coral', lg: 'pallor' } },
  gunner: { skin: 0.44, armor: 0.36, trim: 0.76, leather: 0.14, cloth: 0.4, dark: 0.05, helm: 'husk', pauldron: 'R', chest: 'vest', skirt: 'coat', greaves: 'none', legs: 'wraps', bulk: 1.05, glowC: ACCENT.foe.core, pack: true,   // eyes lit in the colour of their bolts
    dye: { sk: 'pallor', ar: 'husk', tr: 'chalk', cl: 'tyrian', dk: 'husk' } },
  // a walking wall behind a bolt gun
  breacher: { skin: 0.4, armor: 0.36, trim: 0.8, leather: 0.13, cloth: 0.38, dark: 0.05, helm: 'husk', pauldron: 'spiked', chest: 'ribs', skirt: 'tassets', greaves: 'both', legs: 'cloth', bulk: 1.6, glowC: ACCENT.foe.core, pack: true, hands: 1.12,
    dye: { sk: 'pallor', ar: 'husk', tr: 'chalk', cl: 'tyrian', dk: 'husk' } },
  // an arsonist in a smelter's mask, a pilot flame burning at their ear
  firebrand: { skin: 0.42, armor: 0.3, trim: 0.7, leather: 0.2, cloth: 0.42, dark: 0.05, helm: 'pilot', pauldron: 'none', chest: 'straps', skirt: 'rags', greaves: 'none', legs: 'wraps', bulk: 1.02, glowC: ACCENT.fire.core, scarf: true, satchel: true, headSize: 1.42,
    dye: { sk: 'pallor', cl: 'cinder', ar: 'iron' } },
  // fists and nothing else: a shaven head bolted into an iron muzzle, bone studs on the knuckles
  brawler: { skin: 0.5, armor: 0.26, trim: 0.74, leather: 0.2, cloth: 0.56, dark: 0.05, helm: 'muzzle', pauldron: 'none', chest: 'bare', skirt: 'sash', greaves: 'none', legs: 'wraps', bulk: 1.66, glow: 2.6, cestus: true, hands: 1.35, headSize: 1.12,
    dye: { sk: 'slab', cl: 'saffron', le: 'saffron', tr: 'iron' } },
  // painted with red earth, a long red cloth at the neck: on the Widow's pale bones they are the one thing that is warm
  rider: { skin: 0.42, armor: 0.24, trim: 0.9, leather: 0.15, cloth: 0.42, dark: 0.05, helm: 'skull', pauldron: 'none', chest: 'bones', skirt: 'loin', greaves: 'none', legs: 'bare', bulk: 0.98, scarf: [0.5, 0.38],
    dye: { sk: 'rust', cl: 'crimson', tr: 'chalk' } },
  champion: { skin: 0.4, armor: 0.32, trim: 0.84, leather: 0.12, cloth: 0.37, dark: 0.05, helm: 'cowl', headSize: 1.3, glowC: 0xb9c4ff, pauldron: 'spiked', chest: 'ribs', skirt: 'tassets', greaves: 'both', legs: 'cloth', bulk: 1.7, cape: 'tatters', spikes: true, hands: 1.1, legs_k: 1.04,
    dye: { sk: 'pallor', cl: 'tyrian' } },
  // the First Victor: everything the gladiator can still buy, worn for an age in the dark: gilt, a cloak bleached as white as salt, and the Eye's own light behind the visor
  victor: { skin: 0.62, armor: 0.62, trim: 0.9, leather: 0.1, cloth: 0.8, dark: 0.04, helm: 'crest', plume: 0.96, crest: 1.6, headSize: 1.06, glowC: 0x9fdcff, glow: 2.6, pauldron: 'both', manica: 'R', chest: 'plate', skirt: 'pteruges', greaves: 'both', legs: 'wraps', bracers: 'leather', bulk: 1.3, cape: 'tatters', capeV: 0.86,
    dye: { sk: 'pallor', ar: 'gilt', tr: 'bone', cl: 'chalk', pl: 'chalk', ca: 'chalk', lg: 'husk' } },
  // the keepers of the Pens, in the blinkers they took off their beasts
  drover: { skin: 0.54, armor: 0.3, trim: 0.7, leather: 0.24, cloth: 0.46, dark: 0.05, helm: 'blinkers', pauldron: 'none', chest: 'harness', skirt: 'coat', greaves: 'none', legs: 'wraps', bulk: 1.12, glow: 2.4, scarf: [0.5, 0.4],
    dye: { sk: 'umber', cl: 'fuchsia', tr: 'brass', ar: 'leather' } },
  // the gowned ones of the Blight. What looks out of the bell of glass can breathe nothing else
  censer: { skin: 0.3, armor: 0.34, trim: 0.72, leather: 0.16, cloth: 0.3, dark: 0.05, helm: 'bell', pauldron: 'none', chest: 'mantle', skirt: 'robe', greaves: 'none', legs: 'cloth', bulk: 0.98, glow: 2.7, gauntlet: true, sleeves: true, bottle: true, headSize: 1.36,
    dye: { sk: 'ichor', cl: 'ichor', ar: 'husk', tr: 'brass' } },
  // the Beast Master wears what they have broken: the face of a tiger, the fin of a shark, the legs of a widow, the skin of a worm
  master: { skin: 0.62, armor: 0.34, trim: 0.84, leather: 0.18, cloth: 0.46, dark: 0.05, helm: 'prowl', headSize: 1.34, pauldron: 'trophies', chest: 'straps', skirt: 'rags', greaves: 'both', legs: 'wraps', bulk: 1.5, hands: 1.1, cape: 'tatters', capeV: 0.74, teeth: true,
    dye: { sk: 'umber', cl: 'fuchsia', ca: 'worm', tr: 'chalk', ar: 'husk', bt: 'leather' } },
  // The Dust Works. An addict wears what they had on when it began: the suit of an officer of the Imperium, chalk coat, black vest,
  // brass. It is buttoned wrong, a shoulder piece is gone, and one boot. The mouth hangs open; the eyes are violet from lid to lid
  addict: { skin: 0.7, armor: 0.2, trim: 0.8, leather: 0.14, cloth: 0.78, sleeves: true, dark: 0.05, helm: 'bare', hd: 'crop', agape: true, pauldron: 'R', chest: 'vest', skirt: 'coat', greaves: 'L', legs: 'cloth', bulk: 0.94, glow: 0.1, hands: 1.16, headSize: 1.44, slim: 1.02,
    dye: { sk: 'pallor', ar: 'spire', tr: 'brass', cl: 'chalk', lg: 'spire', hr: 'umbra', le: 'leather' } },
  // white coat to the shins, apron, round goggles, a snout of rubber: they carry the stuff at arm's length
  assistant: { skin: 0.5, armor: 0.3, trim: 0.7, leather: 0.2, cloth: 0.82, dark: 0.05, helm: 'bare', hd: 'bald', goggles: true, pauldron: 'none', chest: 'vest', skirt: 'robe', sleeves: true, greaves: 'none', legs: 'cloth', bulk: 0.92, glow: 0.1, hands: 1.2, headSize: 1.44,
    dye: { sk: 'pallor', ar: 'chalk', tr: 'verdigris', cl: 'chalk', lg: 'spire', hr: 'porcelain' } },
  // a Dust Master breathes nothing that has not been through the still of copper on their head
  duster: { skin: 0.4, armor: 0.34, trim: 0.8, leather: 0.16, cloth: 0.4, dark: 0.05, helm: 'still', pauldron: 'both', chest: 'mantle', skirt: 'robe', sleeves: true, greaves: 'none', legs: 'cloth', bulk: 1.16, glowC: HIGH.core, hands: 1.15, headSize: 1.22, cape: 'tatters',
    dye: { sk: 'ichor', ar: 'verdigris', tr: 'brass', cl: 'saffron', ca: 'tyrian', lg: 'spire' } },
};
LOOKS.addictB = { ...LOOKS.addict, hd: 'long', pauldron: 'none', greaves: 'R', bulk: 0.86, cloth: 0.66 };
LOOKS.addictC = { ...LOOKS.addict, hd: 'bald', pauldron: 'both', greaves: 'none', bulk: 1.14, cloth: 0.72 };

// ================================================================== the model
// The sole of a foot, seen from above with the toes at +Y: narrow at the heel, wide at the ball, the big toe towards the other foot.
const soleOf = (lm, s, k) => {
  const q = new THREE.Shape(), w = lm * k, mid = 0.072;
  [[-0.028, -0.07], [0.028, -0.07], [0.044, -0.03], [0.043, 0.04], [0.055, 0.115], [0.044, 0.178], [0.014, 0.214], [-0.022, 0.214], [-0.05, 0.176], [-0.053, 0.115], [-0.041, 0.04], [-0.044, -0.03]]
    .forEach(([x, z], i) => q[i ? 'lineTo' : 'moveTo'](x * w * -s, mid + (z - mid) * (k < 1 ? 0.9 : 1)));
  return q;
};
const models = new Map();
function model(L) {
  const key = JSON.stringify(L);
  let M = models.get(key);
  if (!M) { M = buildModel(L); models.set(key, M); }
  return M;
}

function buildModel(L) {
  const b = L.bulk || 1, gut = L.gut || 0;
  const m = 0.55 + 0.45 * b;                 // width of chest and shoulders
  const dm = 0.7 + 0.3 * b;                  // depth of the chest
  const wm = 0.75 + 0.25 * b;                // waist
  const lm = 0.78 + 0.22 * b;                // legs
  const am = 0.62 + 0.38 * b;                // arms
  const hw = 0.105 * (0.9 + 0.1 * b), sw = 0.186 * m + 0.034;
  const SK = L.skin, AR = L.armor, TR = L.trim, LE = L.leather, CL = L.cloth, DK = L.dark;
  const HR = L.hair ?? 0.08;
  // what each of those greys is made of (palette.js); a look says otherwise in `dye`
  const W = { sk: 'skin', ar: 'iron', tr: 'brass', le: 'leather', cl: 'rag', dk: 'iron', hr: 'hair', ey: 'window', ...L.dye };
  W.lg ??= L.legs === 'bare' ? W.sk : W.cl; W.bt ??= W.le; W.pl ??= W.cl; W.ca ??= W.cl; W.sf ??= W.cl;
  const LV = L.legs === 'bare' ? SK : L.legs === 'wraps' ? CL * 1.7 : CL * 1.5;       // what the legs are dressed in
  const eye = (o) => (L.glowC ? { ...o, c: L.glowC, ink: 0 } : { ...o, v: L.glow ?? 2.2, dye: W.ey, ink: 0 });

  // ---- bones (model space, bind pose) ----
  const T = [
    ['pelvis', null, 0, HIP, 0],
    ['spine', 'pelvis', 0, 1.06, 0],
    ['chest', 'spine', 0, 1.22, 0.004],
    ['head', 'chest', 0, 1.585, 0.006],
    ['armR', 'chest', -sw, 1.445, 0], ['foreR', 'armR', -(sw + 0.02), 1.155, -0.004], ['handR', 'foreR', -(sw + 0.028), 0.895, 0.012],
    ['armL', 'chest', sw, 1.445, 0], ['foreL', 'armL', sw + 0.02, 1.155, -0.004], ['handL', 'foreL', sw + 0.028, 0.895, 0.012],
    ['thighR', 'pelvis', -hw, 0.925, 0], ['shinR', 'thighR', -(hw + 0.004), 0.5, 0.012], ['footR', 'shinR', -(hw + 0.004), 0.085, -0.012],
    ['thighL', 'pelvis', hw, 0.925, 0], ['shinL', 'thighL', hw + 0.004, 0.5, 0.012], ['footL', 'shinL', hw + 0.004, 0.085, -0.012],
  ];
  const I = {}, B = {};
  const reg = () => T.forEach((r, i) => { I[r[0]] = i; B[r[0]] = [r[2], r[3], r[4]]; });
  reg();
  // a chain of hanging bones through the given points; returns their indices
  const dangles = [];
  const chain = (name, parent, pts, opts) => {
    const names = pts.map((p, i) => { const n = name + (i + 1); T.push([n, i ? name + i : parent, p[0], p[1], p[2]]); return n; });
    reg();
    dangles.push({ names, opts: opts || {} });
    return names.map((n) => I[n]);
  };

  // The figure is modelled to life and then drawn broader: see LOOKS.
  const KL = L.legs_k ?? 0.98, KU = L.body_k ?? 1.04, KX = L.slim ?? 1.12;
  const ry = (y) => (y <= HIP ? y * KL : HIP * KL + (y - HIP) * KU);
  const rigid = [];                              // [from, to, origin]: parts that move with the stretch but keep their own shape
  const g = new Geo({ ink: L.ink ?? 0.021, smooth: true, skin: true });
  // two-bone blend across a joint at height y0: bone `a` above it, `bn` below
  const hinge = (a, bn, y0, h = 0.045) => (p) => { const w = clamp01((y0 + h - p[1]) / (2 * h)); return w <= 0 ? a : w >= 1 ? bn : [a, bn, w]; };
  const trunk = (p) => {
    const y = p[1];
    if (y < 1.0) return I.pelvis;
    if (y < 1.11) return [I.pelvis, I.spine, (y - 1.0) / 0.11];
    if (y < 1.17) return I.spine;
    if (y < 1.28) return [I.spine, I.chest, (y - 1.17) / 0.11];
    return I.chest;
  };
  const tw = (x, y, z) => { const w = trunk([x, y, z]); return typeof w === 'number' ? [w, w, 0] : w; };

  // ---- the trunk ----  rings: [y, centre z, half width, half depth]
  const TK = [
    [0.83, 0.0, 0.09, 0.08],
    [0.895, -0.008, 0.148 * lm, 0.108],
    [0.96, -0.012, 0.16 * lm, 0.114],
    [1.03, -0.004 + gut * 0.02, 0.146 * wm + gut * 0.03, 0.1 + gut * 0.05],
    [1.1, 0.004 + gut * 0.035, 0.13 * wm + gut * 0.05, 0.092 + gut * 0.075],
    [1.18, 0.01 + gut * 0.025, 0.146 * m + gut * 0.025, 0.104 * dm + gut * 0.045],
    [1.27, 0.016, 0.168 * m, 0.118 * dm],
    [1.36, 0.022, 0.184 * m, 0.13 * dm],
    [1.44, 0.014, 0.186 * m, 0.118 * dm],
    [1.505, 0.002, 0.15 * m, 0.09 * dm],
    [1.55, 0.0, 0.07, 0.064],
  ];
  const SQ = 0.88;
  // the trunk's section at height y
  const trunkAt = (y) => {
    let i = 1;
    while (i < TK.length - 1 && TK[i][0] < y) i++;
    const a = TK[i - 1], c = TK[i], u = clamp01((y - a[0]) / (c[0] - a[0])), k = smooth(u);
    return [lerp(a[1], c[1], k), lerp(a[2], c[2], k), lerp(a[3], c[3], k)];
  };
  // a point on the trunk's surface: th = 0 is the front, +th towards the figure's left; out pushes it off the skin
  const surf = (y, th, out = 0) => {
    const [zc, w, d] = trunkAt(y), sn = Math.sin(th), cs = Math.cos(th);
    const px = Math.sign(sn) * Math.pow(Math.abs(sn), SQ), pz = Math.sign(cs) * Math.pow(Math.abs(cs), SQ);
    return [(w + out) * px, y, zc + (d + out) * pz];
  };
  // a shell around the trunk from y0 up to y1, `out` proud of the skin
  const shell = (y0, y1, out, v, o = {}) => {
    const keys = [], n = o.n ?? Math.max(4, Math.round((y1 - y0) / 0.045));
    for (let i = 0; i <= n; i++) { const y = lerp(y0, y1, i / n), [zc, w, d] = trunkAt(y), k = o.taper ? o.taper(i / n) : 1; keys.push([0, y, zc, 1, (w + out) * k, (d + out) * k]); }
    g.loft(keys, { n: n + 1, sides: 12, v, sq: SQ, capA: o.capA ?? true, capB: o.capB ?? true, bones: trunk, ink: o.ink, dye: o.dye ?? W.ar, gloss: v === AR || v === TR ? 1 : 0 });
  };

  g.loft(TK.map((k) => [0, k[0], k[1], 1, k[2], k[3]]), { n: 23, sides: 12, v: [SK * 0.9, SK], dye: W.sk, sq: SQ, capA: true, capB: true, bones: trunk });
  const bare = L.chest === 'harness' || L.chest === 'straps' || L.chest === 'bones' || L.chest === 'wraps';
  if (L.chest === 'bare' || (L.chest === 'harness' && L.cut !== false)) {
    // a body drawn in ink: full muscle, with the shadows between them laid on as strokes
    const line = (pts, r = 0.0075, v = SK * 0.4) => { const P3 = pts.map((q) => surf(q[0], q[1], q[2] ?? 0.004)); g.sweep(P3, (t) => r * Math.sin(PI * (0.14 + 0.72 * t)) + 0.002, { sides: 4, v, dye: W.sk, bones: (t, i) => trunk(P3[i]), ink: 0, sm: false }); };
    for (const s of [-1, 1]) {
      g.box(0.168 * m, 0.112, 0.05, { p: [s * 0.092 * m, 1.402, 0.1 * dm + 0.012], r: [0.16, s * 0.3, -s * 0.1], v: SK, dye: W.sk, bone: I.chest, ink: 0, sm: false });              // the chest: flat slabs, not curves
      g.sph(0.092, 9, 7, { p: [s * 0.104 * m, 1.4, -0.088 * dm], s: [0.82 * m, 1.0, 0.42], r: [0.1, 0, s * 0.28], v: SK, dye: W.sk, bone: I.chest, ink: 0 });                   // shoulder blade: a shallow rise, and the strokes below draw its edge
      g.loft([[s * 0.036, 1.49, -0.088 * dm, 0.034], [s * 0.034, 1.36, -0.104 * dm, 0.03], [s * 0.032, 1.22, -0.088 * dm, 0.028], [s * 0.034, 1.08, -0.078 * dm, 0.024]], { n: 7, sides: 6, v: SK, dye: W.sk, bones: trunk, capA: true, capB: true, ink: 0 });          // the long muscle beside the spine
      if (!gut) for (let k = 0; k < 3; k++) { const y = 1.27 - k * 0.068, q = trunkAt(y); g.sph(0.044, 7, 5, { p: [s * 0.041, y, q[0] + q[2] - 0.008], s: [1, 0.74, 0.5], v: SK, dye: W.sk, bw: tw, ink: 0 }); }
      line([[1.352, s * 0.05, 0.012], [1.343, s * 0.4, 0.012], [1.348, s * 0.76, 0.01], [1.378, s * 1.02, 0.006]], 0.009);           // its lower edge, nearly straight
      for (let k = 0; k < 3; k++) line([[1.302 - k * 0.068, s * 0.06, 0.012], [1.298 - k * 0.068, s * 0.3, 0.01], [1.312 - k * 0.068, s * 0.5, 0.005]], 0.007);          // belly
      line([[1.17, s * 0.82], [1.09, s * 0.62], [1.03, s * 0.36, 0.008]], 0.009);                                                                                        // the cut of the hip
      for (let k = 0; k < 3; k++) line([[1.318 - k * 0.046, s * 0.98], [1.3 - k * 0.046, s * 1.2], [1.306 - k * 0.046, s * 1.42]], 0.006);                              // ribs
      line([[1.485, PI - s * 0.52, 0.014], [1.41, PI - s * 0.42, 0.022], [1.325, PI - s * 0.56, 0.016], [1.355, PI - s * 0.86, 0.014], [1.41, PI - s * 1.12, 0.008]], 0.0095);          // round the blade of the shoulder
      line([[1.3, PI - s * 1.18, 0.006], [1.2, PI - s * 0.86, 0.006], [1.09, PI - s * 0.5, 0.006]], 0.008);                                                                   // and down the flank to the hollow of the back
      g.sweep([surf(1.497, s * 0.12, 0.006), surf(1.512, s * 0.6, 0.008), surf(1.51, s * 1.05, 0.008)], 0.013, { sides: 5, v: SK, dye: W.sk, bone: I.chest, ink: 0 });          // collarbone
    }
    line([[1.46, 0, 0.012], [1.36, 0, 0.014], [1.26, 0, 0.012], [1.16, 0, 0.012], [1.07, 0, 0.008]], 0.008);
    line([[1.1, -0.16, 0.008], [1.094, 0, 0.01], [1.1, 0.16, 0.008]], 0.006);
    for (const s of [-1, 1]) line([[1.44, s * 0.42, 0.02], [1.4, s * 0.62, 0.02]], 0.006, SK * 0.6);          // an old cut across each side of the chest
    line([[1.47, PI, 0.006], [1.36, PI, 0.006], [1.2, PI, 0.006], [1.07, PI, 0.006]], 0.011);
  } else if (bare) {
    for (const s of [-1, 1]) {
      g.sph(0.1, 8, 6, { p: [s * 0.088 * m, 1.388, 0.098 * dm + 0.012], s: [1.02 * m, 0.6, 0.34], r: [0.12, s * 0.22, -s * 0.1], v: SK, dye: W.sk, bone: I.chest, ink: 0 });     // pectorals
      g.sph(0.09, 7, 5, { p: [s * 0.1 * m, 1.39, -0.085 * dm], s: [1.0 * m, 1.0, 0.45], r: [0, 0, s * 0.25], v: SK * 0.94, dye: W.sk, bone: I.chest, ink: 0 });                   // shoulder blades
      if (!gut) for (let k = 0; k < 3; k++) g.sph(0.04, 6, 4, { p: [s * 0.04, 1.262 - k * 0.066, trunkAt(1.262 - k * 0.066)[0] + trunkAt(1.262 - k * 0.066)[2] - 0.012], s: [1, 0.74, 0.45], v: SK, dye: W.sk, bw: tw, ink: 0 });
    }
  }
  // neck and the slope of the shoulders
  g.loft([[0, 1.5, 0.0, 0.066 * (0.8 + 0.2 * b)], [0, 1.56, 0.006, 0.056 * (0.8 + 0.2 * b)], [0, 1.63, 0.012, 0.054]], { n: 5, sides: 8, v: SK, dye: W.sk, bones: hinge(I.head, I.chest, 1.575, 0.04) });
  for (const s of [-1, 1]) g.sweep([[s * 0.04, 1.59, -0.014], [s * 0.1 * m, 1.545, -0.014], [s * (sw - 0.02), 1.492, -0.008]], (t) => 0.052 - 0.014 * t, { sides: 7, flat: [1, 0.85], v: SK, dye: W.sk, bone: I.chest, ink: 0 });

  // ---- arms ----
  for (const s of [-1, 1]) {
    const S = s < 0 ? 'R' : 'L', A = I['arm' + S], F = I['fore' + S], H = I['hand' + S];
    const el = B['fore' + S], wr = B['hand' + S], ex = Math.abs(el[0]), wx = Math.abs(wr[0]);
    g.loft([
      [s * (sw - 0.012), 1.46, 0, 0.056 * am],
      [s * sw, 1.39, 0.002, 0.07 * am],
      [s * (sw + 0.008), 1.31, 0.006, 0.072 * am],
      [s * (sw + 0.016), 1.22, 0.0, 0.057 * am],
      [s * ex, el[1], el[2], 0.05 * am],
      [s * lerp(ex, wx, 0.25), 1.088, 0.004, 0.061 * am, 0.95, 1.05],
      [s * lerp(ex, wx, 0.6), 1.0, 0.008, 0.054 * am, 0.92, 1.0],
      [s * lerp(ex, wx, 0.85), 0.94, 0.012, 0.043 * am, 0.9, 0.96],
      [s * wx, wr[1] - 0.004, wr[2], 0.037 * am, 0.85, 1.0],
    ], { n: 19, sides: 9, v: SK, dye: W.sk, capB: true, bones: hinge(A, F, el[1]) });
    g.sph(0.08 * am, 8, 6, { p: [s * sw, 1.452, 0], s: [1.0, 1.08, 1.1], v: SK, dye: W.sk, bone: A, ink: 0 });               // deltoid
    // the fist: fingers wrapped around a grip that runs along Z
    const h0 = g.P.length / 3;
    g.on(H, wr, () => {
      const hs = 1.42 * (0.8 + 0.2 * b) * (L.hands ?? 1), gv = L.gauntlet ? AR : SK;
      g.sph(0.056 * hs, 8, 6, { p: [0, -0.06, 0.01], s: [0.8, 1.0, 1.0], v: gv , dye: gv === SK ? W.sk : W.ar});
      g.box(0.03 * hs, 0.072 * hs, 0.088 * hs, { p: [s * 0.034 * hs, -0.064, 0.012], v: gv === SK ? SK * 0.92 : AR, dye: gv === SK ? W.sk : W.ar, sm: false });      // knuckles
      g.seg([-s * 0.022, -0.028, 0.042], [-s * 0.012, -0.076, 0.062], 0.02 * hs, 0.016 * hs, 5, { v: gv , dye: gv === SK ? W.sk : W.ar});                              // thumb
      if (L.cestus) {        // hide wound round the fist, iron studs across the knuckles
        g.sph(0.074 * hs, 8, 6, { p: [s * 0.004, -0.062, 0.012], s: [0.86, 0.94, 1.02], v: LE * 1.5 , dye: W.le});
        g.torus(0.056 * hs, 0.012, 4, 10, { p: [0, -0.018, 0.01], r: [PI / 2, 0, 0], v: TR * 0.8, dye: W.tr, gloss: 1, ink: 0.5 });
        for (let k = -1; k <= 1; k++) g.cone(0.02 * hs, 0.05 * hs, 4, { p: [s * 0.012, -0.128 * hs, 0.012 + k * 0.036 * hs], r: [PI, 0, 0], v: 0.95, dye: 'bone', sm: false, ink: 0.6 });
        for (let k = -1; k <= 1; k++) g.cone(0.018 * hs, 0.044 * hs, 4, { p: [s * 0.074 * hs, -0.074, 0.012 + k * 0.036 * hs], r: [0, 0, -s * PI / 2], v: 0.95, dye: 'bone', sm: false, ink: 0.6 });
      }
    });
    rigid.push([h0, g.P.length / 3, wr]);
    // forearm guards
    const brace = (v, rim, dye) => {
      g.loft([[s * lerp(ex, wx, 0.22), 1.1, 0.004, 0.066 * am], [s * lerp(ex, wx, 0.55), 1.01, 0.008, 0.06 * am], [s * lerp(ex, wx, 0.9), 0.925, 0.012, 0.047 * am]], { n: 5, sides: 9, v, dye, gloss: v === AR ? 1 : 0, bone: F, capA: true, capB: true });
      g.torus(0.064 * am, 0.012, 4, 9, { p: [s * lerp(ex, wx, 0.22), 1.1, 0.004], r: [PI / 2, 0, 0], v: rim, dye: W.tr, gloss: 1, bone: F, ink: 0.6 });
      g.torus(0.046 * am, 0.01, 4, 9, { p: [s * lerp(ex, wx, 0.9), 0.925, 0.012], r: [PI / 2, 0, 0], v: rim, dye: W.tr, gloss: 1, bone: F, ink: 0.6 });
    };
    if (L.manica === S) {
      // a sleeve of overlapping plates from shoulder to wrist
      for (let k = 0; k < 4; k++) {
        const y = 1.375 - k * 0.058, x = s * (sw + 0.004 + k * 0.004), r = (0.083 - k * 0.006) * am;
        g.cyl(r * 0.92, r, 0.07, 9, { p: [x, y, 0.003], v: k % 2 ? AR * 0.86 : AR, dye: W.ar, gloss: 1, bone: A });
      }
      brace(AR, TR, W.ar);
      g.sph(0.05 * am, 6, 5, { p: [s * ex - s * 0.004, el[1], -0.03], s: [1, 1.2, 0.8], v: TR, dye: W.tr, gloss: 1, bone: F });         // elbow cop
    } else if (L.chest !== 'bones' && L.bracers !== 'none') brace(...(L.chest === 'wraps' ? [CL * 2, TR, W.cl] : [LE, TR, W.le]));
    if (L.sleeves) {        // wide sleeves, open at the wrist
      g.loft([[s * sw, 1.4, 0.0, 0.092 * am], [s * ex, el[1] + 0.03, el[2], 0.09 * am], [s * lerp(ex, wx, 0.5), 1.02, -0.012, 0.112 * am, 1, 1.1], [s * wx, 0.92, -0.03, 0.142 * am, 0.96, 1.25]], { n: 11, sides: 11, v: [CL * 0.9, CL * 1.35], dye: W.cl, capA: true, capB: false, bones: hinge(A, F, el[1]) });
      g.torus(0.142 * am, 0.014, 5, 14, { p: [s * wx, 0.92, -0.03], r: [PI / 2, 0, 0], s: [0.96, 1.25, 1], v: TR, dye: W.tr, gloss: 1, bone: F, ink: 0.6 }); g.cyl(0.13 * am, 0.13 * am, 0.012, 12, { p: [s * wx, 0.925, -0.03], s: [0.96, 1, 1.25], v: 0.03, dye: 'umbra', bone: F, ink: 0 });
    }
    // ---- shoulder guard ----
    if (L.pauldron === 'trophies') {
      const bw = () => [I.chest, A, 0.5];
      if (s > 0) {           // on the left, the brow of a land shark with its fin still on
        g.sph(0.13 * am, 12, 8, { p: [sw + 0.03, 1.46, 0.005], s: [1.12, 0.78, 1.3], v: 0.78, dye: 'pearl', bw }); g.sph(0.115 * am, 10, 6, { p: [sw + 0.055, 1.4, 0.0], s: [1.05, 0.6, 1.24], v: 0.36, dye: 'shark', bw });
        g.sweep([[sw - 0.01, 1.52, 0.02], [sw + 0.03, 1.66, -0.03], [sw + 0.06, 1.81, -0.12], [sw + 0.07, 1.9, -0.23]], 1, { sides: 4, up: [1, 0, 0], flat: (t) => [0.026 * (1 - t) + 0.007, 0.15 * Math.pow(1 - t, 0.8) + 0.008], v: [0.34, 0.66], dye: 'shark', bone: I.chest, sm: false });
        for (let k = 0; k < 5; k++) g.cone(0.018, 0.075, 4, { p: [sw + 0.12, 1.375, 0.12 - k * 0.056], r: [PI, 0, 0.3], v: 0.95, dye: 'bone', bone: A, sm: false, ink: 0.5 });
      } else {               // on the right, what a Widow walked on, spread like a fan
        g.sph(0.12 * am, 10, 7, { p: [-(sw + 0.025), 1.455, 0], s: [1.14, 0.7, 1.24], v: 0.34, dye: 'ichor', bw }); g.torus(0.1 * am, 0.013, 5, 14, { p: [-(sw + 0.04), 1.4, 0], r: [PI / 2, 0, 0], s: [1.05, 1.2, 1], v: 0.7, dye: 'chalk', bw, ink: 0.6 });
        for (let k = 0; k < 6; k++) { const a = 0.35 + k * 0.3, c = Math.cos(a), q = Math.sin(a), l = 0.5 - Math.abs(k - 2.4) * 0.035, x = -(sw - 0.05), y = 1.47, z = -0.09;
          g.sweep([[x, y, z], [x - q * l * 0.55, y + c * l * 0.75 + 0.06, z - 0.07], [x - q * l * 1.05, y + c * l * 1.12, z - 0.1], [x - q * l * 1.4 - 0.03, y + c * l * 1.22 - 0.1, z - 0.06]], (t) => 0.026 * (1 - t) + 0.007, { sides: 5, v: [0.5, 0.28], dye: 'ichor', bone: I.chest, ink: 0.7 });
          g.sph(0.027, 6, 5, { p: [x - q * l * 0.55, y + c * l * 0.75 + 0.06, z - 0.07], v: 0.6, dye: 'ichor', bone: I.chest, ink: 0 }); }
      }
    }
    const hasP = L.pauldron === 'both' || L.pauldron === 'spiked' || L.pauldron === S;
    if (hasP) {
      const pw = (x, y, z) => [I.chest, A, 0.62];
      void pw;
      const big = L.pauldron === 'spiked' ? 1.22 : 1;
      g.sph(0.108 * am * big, 9, 6, { p: [s * (sw + 0.012), 1.478, 0], s: [1.16, 0.74, 1.22], v: AR, dye: W.ar, gloss: 1, bw: () => [I.chest, A, 0.55] });
      g.sph(0.1 * am * big, 9, 6, { p: [s * (sw + 0.034), 1.43, 0], s: [1.08, 0.62, 1.2], v: AR * 0.9 + 0.02, dye: W.ar, gloss: 1, bw: () => [I.chest, A, 0.8] });
      g.sph(0.092 * am * big, 9, 6, { p: [s * (sw + 0.044), 1.385, 0.002], s: [1.0, 0.56, 1.14], v: AR, dye: W.ar, gloss: 1, bone: A });
      g.torus(0.1 * am * big, 0.011, 4, 10, { p: [s * (sw + 0.044), 1.365, 0.002], r: [PI / 2, 0, 0], s: [1, 1.14, 1], v: TR, dye: W.tr, gloss: 1, bone: A, ink: 0.6 });
      if (L.pauldron === 'spiked') {
        g.sweep([[s * (sw + 0.03), 1.52, 0], [s * (sw + 0.1), 1.62, 0.01], [s * (sw + 0.12), 1.75, -0.03], [s * (sw + 0.06), 1.84, -0.07]], (t) => 0.05 * (1 - t) + 0.006, { sides: 6, v: [TR * 0.7, TR], dye: W.tr, gloss: 1, bw: null, bone: I.chest });
        for (const q of [-1, 1]) g.cone(0.03, 0.14, 4, { p: [s * (sw + 0.07), 1.5, q * 0.09], r: [q * 0.9, 0, -s * 0.5], v: TR, dye: W.tr, gloss: 1, bw: () => [I.chest, A, 0.55], sm: false });
      } else {
        g.box(0.02, 0.07, 0.2 * am, { p: [s * (sw - 0.03), 1.535, 0], r: [0, 0, s * 0.55], v: TR, dye: W.tr, gloss: 1, bone: I.chest, sm: false });     // the raised lip that turns a blade from the neck
      }
    }
  }

  // ---- legs ----
  for (const s of [-1, 1]) {
    const S = s < 0 ? 'R' : 'L', Th = I['thigh' + S], Sh = I['shin' + S], Fo = I['foot' + S];
    const kn = B['shin' + S], an = B['foot' + S];
    g.loft([
      [s * hw * 0.95, 0.985, -0.006, 0.084 * lm],
      [s * hw, 0.9, -0.004, 0.098 * lm, 1.0, 1.06],
      [s * hw, 0.8, 0.0, 0.094 * lm, 0.98, 1.05],
      [s * (hw + 0.002), 0.68, 0.004, 0.08 * lm],
      [s * (hw + 0.003), 0.575, 0.01, 0.067 * lm],
      [kn[0], kn[1], kn[2], 0.062 * lm],
      [kn[0], 0.42, -0.004, 0.067 * lm, 0.95, 1.08],
      [kn[0], 0.33, -0.01, 0.06 * lm, 0.93, 1.05],
      [an[0], 0.21, -0.012, 0.045 * lm],
      [an[0], 0.1, -0.012, 0.04 * lm],
    ], { n: 21, sides: 10, v: [LV, LV * 0.86], dye: W.lg, capB: true, bones: hinge(Th, Sh, kn[1], 0.05) });
    if (L.skirt === 'loin') g.loft([[s * hw * 0.93, 0.985, -0.006, 0.09 * lm], [s * hw, 0.905, -0.004, 0.107 * lm, 1.0, 1.06], [s * hw, 0.84, -0.002, 0.107 * lm, 0.99, 1.06], [s * hw, 0.8, 0.0, 0.106 * lm, 0.98, 1.05]],      // hide trunks under the loincloth
      { n: 6, sides: 10, v: [LE * 1.55, LE * 1.2], dye: W.le, capB: true, bone: Th });
    if (L.legs === 'wraps') for (let k = 0; k < 4; k++) g.torus(0.064 * lm - k * 0.004, 0.009, 4, 9, { p: [kn[0], 0.4 - k * 0.07, -0.006], r: [PI / 2 + 0.25, 0, 0], v: CL * 0.8, dye: W.cl, bone: Sh, ink: 0 });
    // the foot: a boot along +Z, toes turned a little out
    const bootV = L.boot ?? (L.legs === 'bare' ? LE * 1.25 : LE * 1.5);
    g.on(Fo, an, () => {
      g.at([0, 0.012, 0], [0, s * 0.16, 0], () => {
        g.loft([[0, -0.032, -0.062, 0.042, 1, 0.92], [0, -0.03, -0.01, 0.052, 1, 0.95], [0, -0.04, 0.08, 0.05, 0.86, 1.08], [0, -0.05, 0.16, 0.04, 0.72, 1.1], [0, -0.056, 0.212, 0.024, 0.7, 1.0]],
          { n: 9, sides: 8, v: bootV, dye: W.bt, capA: true, capB: true });
        g.extrude(soleOf(lm, s, 1), 0.024, { p: [0, -0.061, 0], r: [PI / 2, 0, 0], v: DK, dye: W.dk, sm: false });                      // sole
        g.extrude(soleOf(lm, s, 0.8), 0.008, { p: [0, -0.083, 0], r: [PI / 2, 0, 0], v: bootV * 0.72, dye: W.bt, sm: false, ink: 0 });  // and what it is made of, seen when they are down
        g.cyl(0.05 * lm, 0.047 * lm, 0.07, 8, { p: [0, 0.03, 0], v: bootV , dye: W.bt});                                                // cuff
        if (L.legs === 'bare') for (let k = 0; k < 2; k++) g.torus(0.047, 0.008, 4, 8, { p: [0, -0.035, 0.03 + k * 0.07], r: [0.15, 0, 0], s: [1, 0.86, 1], v: DK, dye: W.dk, ink: 0 });   // sandal straps
      }, 1.24);
    });
    // greaves: a shin plate with a ridge and a flared knee cop
    if (L.greaves === 'both' || L.greaves === S) {
      g.loft([[kn[0], 0.455, 0.004, 0.074 * lm], [kn[0], 0.38, 0.0, 0.076 * lm, 0.95, 1.06], [kn[0], 0.27, -0.008, 0.062 * lm], [an[0], 0.14, -0.01, 0.052 * lm]], { n: 7, sides: 10, v: AR, dye: W.ar, gloss: 1, bone: Sh, capA: true, capB: true });
      g.box(0.02, 0.3, 0.02, { p: [kn[0], 0.3, 0.064 * lm], r: [-0.04, 0, 0], v: TR, dye: W.tr, gloss: 1, bone: Sh, sm: false, ink: 0.5 });
      g.sph(0.07 * lm, 8, 6, { p: [kn[0], 0.498, 0.045], s: [1.0, 1.1, 0.8], v: AR, dye: W.ar, gloss: 1, bone: Sh });
      if (L.spikes) g.cone(0.045, 0.12, 4, { p: [kn[0], 0.585, 0.052], r: [0.2, PI / 4, 0], s: [1, 1, 0.5], v: TR, dye: W.tr, gloss: 1, bone: Sh, sm: false });
      g.torus(0.054 * lm, 0.01, 4, 9, { p: [an[0], 0.14, -0.01], r: [PI / 2, 0, 0], v: TR, dye: W.tr, gloss: 1, bone: Sh, ink: 0.6 });
    } else if (L.legs !== 'wraps') {
      g.cyl(0.062 * lm, 0.05 * lm, 0.12, 9, { p: [an[0], 0.2, -0.012], v: bootV, dye: W.bt, bone: Sh });                              // boot top
    }
  }

  // ---- belt and what hangs from it ----
  const [bz, bw_, bd] = trunkAt(1.005);
  if (L.skirt === 'loin') g.loft([[0, 0.83, 0, 1, 0.096, 0.09], [0, 0.89, -0.008, 1, 0.154 * lm, 0.119], [0, 0.965, bz - 0.004, 1, bw_ + 0.012, bd + 0.012]], { n: 5, sides: 12, sq: SQ, v: LE * 1.4, dye: W.le, capA: true, bone: I.pelvis });
  g.loft([[0, 0.965, bz - 0.004, 1, bw_ + 0.02, bd + 0.02], [0, 1.005, bz, 1, bw_ + 0.024, bd + 0.022], [0, 1.045, bz + 0.004, 1, bw_ + 0.016 + gut * 0.02, bd + 0.018 + gut * 0.03]],
    { n: 4, sides: 12, sq: SQ, v: L.skirt === 'sash' ? CL * 2.2 : LE, dye: W.le, capA: true, capB: true, bone: I.pelvis });
  if (L.skirt !== 'sash' && L.skirt !== 'loin') {
    g.cyl(0.052, 0.052, 0.03, 8, { p: [0, 1.005, bz + bd + 0.026], r: [PI / 2, 0, 0], v: TR, dye: W.tr, gloss: 1, bone: I.pelvis, ink: 0.7 });
    g.sph(0.026, 6, 4, { p: [0, 1.005, bz + bd + 0.044], v: AR > 0.5 ? AR : TR * 1.3, dye: W.ar, gloss: 1, bone: I.pelvis, ink: 0 });
    for (const th of [-2.2, -1.1, 1.1, 2.2]) { const q = surf(1.005, th, 0.028); g.sph(0.016, 5, 4, { p: q, v: TR, dye: W.tr, gloss: 1, bone: I.pelvis, ink: 0 }); }
  }
  const thighOf = (th) => (Math.sin(th) < 0 ? I.thighR : I.thighL);
  const hang = (th, len, wdt, v, o = {}) => {       // one strip hanging from the belt at angle th, swinging with the thigh below it
    const q = surf(0.965, th, 0.012), w = o.w ?? (Math.abs(Math.cos(th)) > 0.45 && Math.cos(th) > 0 ? 0.55 : Math.abs(Math.sin(th)) > 0.75 ? 0.4 : 0.28);
    g.at(q, [0, th, 0], () => {
      g.box(wdt, len, o.thick ?? 0.016, { p: [0, -len / 2, 0.002], r: [-(o.flare ?? 0.1), 0, 0], v, dye: o.dye ?? W.cl, gloss: v === AR ? 1 : 0, bw: () => [I.pelvis, thighOf(th), w], sm: false, ink: o.ink ?? 0.8 });
      if (o.tip !== undefined) g.box(wdt * 1.04, 0.03, (o.thick ?? 0.016) * 1.4, { p: [0, -len + 0.012, 0.002 + len * (o.flare ?? 0.1)], v: o.tip, dye: W.tr, bw: () => [I.pelvis, thighOf(th), w], sm: false, ink: 0 });
    });
  };
  if (L.skirt === 'pteruges') {
    const n = 12;
    for (let k = 0; k < n; k++) {
      const th = ((k + 0.5) / n) * PI * 2 - PI;
      if (Math.abs(th) < 0.42 || Math.abs(th) > PI - 0.3) continue;       // the loincloth hangs front and back
      hang(th, k % 2 ? 0.22 : 0.26, 0.068, L.hem ? (k % 2 ? 0.56 : 0.42) : k % 2 ? LE * 1.5 : LE, { tip: TR, dye: L.hem || W.le });
    }
  } else if (L.skirt === 'tassets') {
    for (const th of [-0.78, 0.78, -1.75, 1.75, -2.65, 2.65]) hang(th, Math.abs(th) < 1 ? 0.25 : 0.2, 0.125, AR, { thick: 0.026, flare: 0.16, tip: TR, w: 0.5, dye: W.ar });
  } else if (L.skirt === 'rags') {
    const lens = [0.34, 0.22, 0.4, 0.27, 0.36, 0.2, 0.31, 0.42, 0.24, 0.35];
    lens.forEach((len, k) => { const th = ((k + 0.5) / lens.length) * PI * 2 - PI; if (Math.abs(th) > 0.36) hang(th, len, 0.085, CL * (k % 2 ? 1.5 : 1.1), { flare: 0.06, thick: 0.012 }); });
  } else if (L.skirt === 'robe') {          // a gown to the ground, in long folds; whoever wears it stands, or seems to slide
    const n = 20, ring = (y, r) => [0, y, 0, r];
    g.loft([ring(1.0, 0.15), ring(0.82, 0.2), ring(0.55, 0.245), ring(0.28, 0.29), ring(0.05, 0.345)], { n: 8, sides: n, v: (t, i) => CL * (0.8 + 0.5 * t), dye: W.cl, bone: I.pelvis, capB: true });
    for (let k = 0; k < n / 2; k++) { const a = (k / (n / 2)) * PI * 2, c = Math.sin(a), s = Math.cos(a); g.sweep([[c * 0.17, 0.93, s * 0.17], [c * 0.225, 0.7, s * 0.225], [c * 0.29, 0.32, s * 0.29], [c * 0.355, 0.05, s * 0.355]], (t) => 0.02 + 0.03 * t, { sides: 5, v: k % 2 ? CL * 1.25 : CL * 0.62, dye: W.cl, bone: I.pelvis, ink: 0.5, capB: true }); }
    g.torus(0.35, 0.02, 5, 26, { p: [0, 0.055, 0], r: [PI / 2, 0, 0], v: TR, dye: W.tr, bone: I.pelvis, ink: 0.5 });
  } else if (L.skirt === 'coat') {
    [[-0.62, 0.3], [0.7, 0.42], [-1.15, 0.46], [1.25, 0.33], [-1.75, 0.36], [1.85, 0.48]].forEach(([th, len], k) => hang(th, len, 0.11, CL * (k % 2 ? 1.5 : 1.2), { flare: 0.07, thick: 0.014, w: 0.45 }));
  }
  // the cloth that hangs front and back: on springs
  {
    const front = L.skirt === 'coat' || L.skirt === 'robe' ? 0 : L.skirt === 'tassets' ? 0.3 : L.skirt === 'loin' ? 0.36 : L.skirt === 'sash' ? 0.42 : 0.34;
    const back = L.skirt === 'robe' ? 0 : L.skirt === 'coat' ? 0.52 : L.skirt === 'tassets' ? 0.36 : L.skirt === 'sash' ? 0.3 : 0.38;
    const cv = L.skirt === 'tassets' ? CL * 1.6 : CL;
    const panel = (bone, o, len, wdt, dir) => {
      g.on(bone, o, () => {
        g.sweep([[0, 0.01, 0], [0, -len * 0.5, dir * 0.012], [0, -len, dir * 0.02]], 1, { sides: 4, phase: 0.5, flat: (t) => [0.011, wdt * (0.5 - 0.1 * t) * 1.42], v: [cv, cv * 0.8], dye: W.cl, capA: true, capB: true, up: [0, 0, 1] });
        g.cone(wdt * 0.36, 0.09, 4, { p: [0, -len - 0.04, dir * 0.02], r: [PI, PI / 4, 0], s: [1, 1, 0.12], v: cv * 0.8, dye: W.cl, sm: false });                    // a pointed hem
        g.box(wdt * 0.8, 0.018, 0.02, { p: [0, -len * 0.82, dir * 0.022], v: TR, dye: W.tr, gloss: 1, sm: false, ink: 0 });
      });
    };
    if (front) { const o = surf(0.975, 0, 0.026); const [i1] = chain('skirtF', 'pelvis', [o], { stiff: 60, damp: 8, drag: 0.07, minX: -1.5, maxX: 0.12, maxZ: 0.5, minZ: -0.5, knee: 1 }); panel(i1, o, front, 0.13, 1); }
    if (back) { const o = surf(0.975, PI, 0.026); const [i1] = chain('skirtB', 'pelvis', [o], { stiff: 50, damp: 7, drag: 0.09, minX: -0.1, maxX: 1.5, maxZ: 0.5, minZ: -0.5, knee: -1 }); panel(i1, o, back, L.skirt === 'coat' ? 0.3 : 0.15, -1); }
  }

  // ---- what is worn on the chest ----
  const strap = (pts, wdt, v, o = {}) => g.sweep(pts, 1, { sides: 4, phase: 0.5, flat: [0.012, wdt * 0.71], v, dye: W.le, up: o.up || [0, 0.25, 1], bones: (t, i) => trunk(pts[i]), capA: true, capB: true, ink: o.ink ?? 0.7, sm: false });
  switch (L.chest) {
    case 'harness': {       // two straps crossed over a boss, front and back
      for (const s of [-1, 1]) {
        strap([surf(1.5, s * 0.75, 0.014), surf(1.41, s * 0.5, 0.016), surf(1.32, s * 0.06, 0.018), surf(1.2, -s * 0.55, 0.016), surf(1.06, -s * 0.95, 0.02)], 0.052, LE);
        strap([surf(1.5, s * 0.75 + (s > 0 ? 0 : 0), 0.014), surf(1.5, s * 1.7, 0.014), surf(1.4, PI - s * 0.5, 0.016), surf(1.3, PI - s * 0.04, 0.018), surf(1.18, PI + s * 0.6, 0.016), surf(1.06, PI + s * 1.0, 0.02)], 0.052, LE, { up: [0, 0.3, -1] });
      }
      const c = surf(1.325, 0, 0.02);
      g.cyl(0.066, 0.066, 0.022, 10, { p: c, r: [PI / 2 - 0.05, 0, 0], v: AR > 0.5 ? AR : TR, dye: W.ar, gloss: 1, bone: I.chest, ink: 0.8 });
      g.sph(0.03, 6, 5, { p: [c[0], c[1], c[2] + 0.016], s: [1, 1, 0.7], v: TR, dye: W.tr, gloss: 1, bone: I.chest, ink: 0 });
      break;
    }
    case 'plate': {         // a breastplate with a raised keel, gorget and fauld
      shell(1.085, 1.535, 0.02, AR, { taper: (u) => (u > 0.88 ? 1 - (u - 0.88) * 2.4 : 1) });
      shell(1.07, 1.11, 0.03, TR, { dye: W.tr });
      g.sweep([surf(1.5, 0, 0.03), surf(1.36, 0, 0.042), surf(1.22, 0, 0.034), surf(1.11, 0, 0.03)], 0.017, { sides: 4, v: TR, dye: W.tr, gloss: 1, bones: (t, i) => trunk([0, [1.5, 1.36, 1.22, 1.11][i], 0]), ink: 0.5, sm: false });
      for (const s of [-1, 1]) g.sweep([surf(1.46, s * 0.2, 0.026), surf(1.43, s * 0.7, 0.026), surf(1.37, s * 1.15, 0.026)], 0.012, { sides: 4, v: TR, dye: W.tr, gloss: 1, bone: I.chest, ink: 0, sm: false });
      g.cyl(0.082, 0.1, 0.06, 10, { p: [0, 1.555, 0.004], v: AR, dye: W.ar, gloss: 1, bone: I.chest });
      break;
    }
    case 'straps': {        // one heavy baldric and an iron plate over the gut
      strap([surf(1.51, -0.75, 0.014), surf(1.4, -0.4, 0.018), surf(1.28, 0.15, 0.02), surf(1.15, 0.7, 0.022), surf(1.06, 1.1, 0.026)], 0.08, LE);
      strap([surf(1.51, -0.75, 0.014), surf(1.5, -1.7, 0.014), surf(1.38, PI + 0.5, 0.018), surf(1.25, PI - 0.1, 0.02), surf(1.13, PI - 0.7, 0.022), surf(1.06, PI - 1.1, 0.026)], 0.08, LE, { up: [0, 0.3, -1] });
      { const c = surf(1.13, 0, 0.022); g.sph(0.105, 8, 6, { p: c, s: [1.05, 0.9, 0.34], v: AR, dye: W.ar, gloss: 1, bw: tw }); g.sph(0.035, 6, 4, { p: [c[0], c[1], c[2] + 0.03], v: TR, dye: W.tr, gloss: 1, bw: tw, ink: 0 }); }
      for (let k = 0; k < 3; k++) { const q = surf(1.4 - k * 0.115, -0.4 + k * 0.5, 0.03); g.cone(0.022, 0.06, 4, { p: q, r: [PI / 2, 0, 0], v: TR, dye: W.tr, gloss: 1, bw: tw, sm: false, ink: 0 }); }
      break;
    }
    case 'wraps': {         // cloth wound round the ribs
      for (let k = 0; k < 4; k++) shell(1.15 + k * 0.07, 1.2 + k * 0.07, 0.012 + (k % 2) * 0.004, CL * (k % 2 ? 2.4 : 1.8), { n: 2, ink: 0, dye: W.cl });
      strap([surf(1.5, 0.8, 0.014), surf(1.4, 0.45, 0.018), surf(1.28, -0.15, 0.02), surf(1.15, -0.8, 0.022)], 0.05, LE);
      break;
    }
    case 'vest': {          // armoured vest with a high collar
      shell(1.1, 1.53, 0.022, AR, { taper: (u) => (u > 0.9 ? 1 - (u - 0.9) * 2.2 : 1) });
      for (let k = 0; k < 3; k++) shell(1.14 + k * 0.1, 1.165 + k * 0.1, 0.03, TR * 0.8, { n: 2, ink: 0, dye: W.tr });
      g.cyl(0.085, 0.105, 0.1, 10, { p: [0, 1.57, -0.004], v: CL * 1.6, dye: W.cl, bone: I.chest });
      for (const s of [-1, 1]) g.box(0.07, 0.09, 0.03, { p: surf(1.38, s * 0.42, 0.034), v: TR * 0.7, dye: W.tr, gloss: 1, bone: I.chest, sm: false, ink: 0.6 });
      break;
    }
    case 'bones': {         // a necklace of teeth and a strap of finger bones
      for (let k = -3; k <= 3; k++) { const q = surf(1.47 - Math.abs(k) * 0.004 - (3 - Math.abs(k)) * 0.016, k * 0.24, 0.012); g.cone(0.016, 0.07, 4, { p: q, r: [PI + 0.25, 0, 0], v: 0.9, dye: 'bone', bone: I.chest, sm: false, ink: 0 }); }
      strap([surf(1.5, 0.8, 0.012), surf(1.38, 0.4, 0.014), surf(1.25, -0.2, 0.016), surf(1.1, -0.9, 0.018)], 0.035, LE);
      for (let k = 0; k < 4; k++) { const q = surf(1.42 - k * 0.085, 0.55 - k * 0.3, 0.03); g.box(0.022, 0.05, 0.02, { p: q, r: [0, 0, 0.6], v: 0.88, dye: 'bone', bw: tw, sm: false, ink: 0 }); }
      break;
    }
    case 'ribs': {          // a cage of pale ribs over black plate, a spine of spikes down the back
      shell(1.07, 1.535, 0.02, AR, { taper: (u) => (u > 0.9 ? 1 - (u - 0.9) * 2.2 : 1) });
      g.sweep([surf(1.48, 0, 0.034), surf(1.34, 0, 0.044), surf(1.18, 0, 0.036)], 0.024, { sides: 5, v: 0.88, dye: 'bone', bones: (t, i) => trunk([0, [1.48, 1.34, 1.18][i], 0]), ink: 0.5 });
      for (const s of [-1, 1]) for (let k = 0; k < 4; k++) {
        const y = 1.43 - k * 0.075, pts = [];
        for (let j = 0; j <= 5; j++) pts.push(surf(y - j * 0.012 + (j > 3 ? (j - 3) * 0.02 : 0), s * (0.12 + j * 0.3), 0.034 - j * 0.002));
        g.sweep(pts, (t) => 0.019 - 0.007 * t, { sides: 5, v: [0.9 - k * 0.04, 0.7], dye: 'bone', bones: (t, i) => trunk(pts[i]), ink: 0.5 });
      }
      for (let k = 0; k < 5; k++) { const q = surf(1.47 - k * 0.085, PI, 0.03); g.cone(0.03, 0.15 - k * 0.012, 4, { p: q, r: [-PI / 2 - 0.5, 0, 0], v: [0.5, 0.92], dye: 'bone', bw: tw, sm: false }); }
      { const q = surf(1.085, 0, 0.03); g.octa(0.07, { p: q, s: [1, 1.5, 0.5], v: 0.9, dye: 'bone', bone: I.spine, sm: false }); }
      break;
    }
    case 'mantle': {        // a wide collar that covers the shoulders, and a pale stole from the neck down to the hem
      const R = (y, w, d) => [0, y, -0.004, 1, w, d], rim = [0.345 * m, 0.236 * dm];
      g.loft([R(1.6, 0.095, 0.09), R(1.545, 0.17 * m, 0.13 * dm), R(1.47, 0.272 * m, 0.178 * dm), R(1.37, 0.328 * m, 0.216 * dm), R(1.275, ...rim)], { n: 10, sides: 16, v: [CL * 1.1, CL * 1.75], dye: W.cl, bone: I.chest, capA: true, capB: true });
      g.loft([R(1.29, rim[0] + 0.008, rim[1] + 0.008), R(1.258, rim[0] + 0.012, rim[1] + 0.012)], { n: 2, sides: 16, v: TR, dye: W.tr, gloss: 1, bone: I.chest, capA: true, capB: true, ink: 0.7 });
      for (const s of [-1, 1]) {
        const P = [[s * 0.07, 1.6, 0.095], [s * 0.08, 1.47, 0.196 * dm], [s * 0.076, 1.28, 0.262 * dm], [s * 0.066, 1.0, 0.2], [s * 0.068, 0.7, 0.284], [s * 0.074, 0.4, 0.34], [s * 0.08, 0.1, 0.408]];
        g.sweep(P, 1, { sides: 4, phase: 0.5, flat: [0.012, 0.062], up: [0, 0.25, 1], v: [0.92, 0.6], dye: 'chalk', bones: (t, i) => trunk(P[i]), capA: true, capB: true, sm: false, ink: 0.7 });
        for (const [y, z] of [[0.86, 0.246], [0.55, 0.317], [0.24, 0.379]]) g.torus(0.024, 0.008, 4, 10, { p: [s * 0.071, y, z], r: [0.22, 0, 0], v: 0.2, dye: W.cl, bone: I.pelvis, ink: 0 });
      }
      break;
    }
    default: break;
  }

  if (L.teeth) for (let k = -5; k <= 5; k++) { const q = surf(1.475 - (5 - Math.abs(k)) * 0.011, k * 0.17, 0.02); g.cone(0.02, 0.1 - Math.abs(k) * 0.006, 5, { p: q, r: [PI + 0.3, 0, k * 0.05], v: [0.95, 0.6], dye: 'bone', bone: I.chest, sm: false, ink: 0.6 }); }

  // ---- things carried on the back ----
  if (L.quiver) {
    g.at(surf(1.34, PI - 0.25, 0.05), [0.12, 0, -0.42], () => {
      g.cyl(0.05, 0.042, 0.42, 7, { v: LE, dye: W.le, bone: I.chest });
      g.torus(0.052, 0.01, 4, 8, { p: [0, 0.19, 0], r: [PI / 2, 0, 0], v: TR, dye: W.tr, gloss: 1, bone: I.chest, ink: 0 });
      for (const [x, z, h] of [[-0.018, 0.01, 0.5], [0.02, -0.012, 0.56], [0.0, 0.022, 0.44]]) {
        g.cyl(0.008, 0.008, h, 4, { p: [x, 0.21 + h / 2 - 0.2, z], v: 0.4, dye: 'wood', bone: I.chest, sm: false, ink: 0.5 });
        g.cone(0.022, 0.09, 4, { p: [x, 0.25 + h - 0.2, z], s: [1, 1, 0.4], v: 0.95, dye: 'bone', bone: I.chest, sm: false, ink: 0.6 });
      }
    });
  }
  if (L.pack) {             // a hump grown over the spine: ribs, and between them the glow of what feeds the gun
    g.at(surf(1.36, PI, 0.05), [0.12, 0, 0], () => {
      g.sph(0.15, 10, 8, { s: [0.98, 1.2, 0.74], v: AR * 0.85, dye: W.ar, gloss: 1, bone: I.chest });
      for (let k = 0; k < 4; k++) g.torus(0.142 - Math.abs(k - 1.5) * 0.014, 0.0155, 5, 11, { p: [0, 0.115 - k * 0.077, -0.012], r: [PI / 2 + 0.1, 0, PI], s: [0.98, 0.84, 1], v: TR * 0.85, dye: W.tr, gloss: 1, bone: I.chest, ink: 0.6 }, PI);
      g.sph(0.082, 8, 5, { p: [0.004, 0.0, -0.106], s: [1.2, 0.9, 0.5], v: 0.03, bone: I.chest, ink: 0.5 });
      for (const [x, y, z, r] of [[0.004, 0.0, -0.128, 0.064], [-0.07, 0.092, -0.07, 0.024], [-0.05, -0.095, -0.078, 0.02]]) g.sph(r, 8, 5, { ...(L.glowC ? { c: L.glowC } : { v: 2 , dye: W.ey}), p: [x, y, z], s: [1.15, 0.9, 0.5], bone: I.chest, ink: 0 });
      for (let k = 0; k < 3; k += 2) g.cone(0.021, 0.1 - k * 0.018, 5, { p: [0, 0.15 - k * 0.11, -0.1], r: [-PI / 2 + 0.5 - k * 0.3, 0, 0], v: [TR * 0.7, TR], dye: W.tr, gloss: 1, bone: I.chest, sm: false, ink: 0.6 });
    });
    const hose = [surf(1.3, PI - 0.6, 0.09), surf(1.22, -PI / 2 - 0.5, 0.07), surf(1.12, -PI / 2 + 0.1, 0.05)];
    g.sweep(hose, 0.021, { sides: 6, band: (i) => (i % 2 ? DK * 2 : TR * 0.7), dye: W.tr, bones: (t, i) => trunk(hose[i]), ink: 0.6 });
  }
  if (L.bottle) {           // what the bell is fed from: a bottle on the back, two hoses, and a slit of glass to see how much is left
    g.at(surf(1.27, PI, 0.17), [0.06, 0, 0], () => {
      g.cyl(0.088, 0.094, 0.36, 11, { v: TR * 0.72, dye: W.tr, gloss: 1, bone: I.chest }); g.sph(0.088, 10, 6, { p: [0, 0.18, 0], s: [1, 0.7, 1], v: TR, dye: W.tr, gloss: 1, bone: I.chest }); g.cyl(0.034, 0.034, 0.08, 8, { p: [0, 0.262, 0], v: 0.4, bone: I.chest });
      g.box(0.056, 0.24, 0.03, { p: [0, -0.01, -0.086], v: 0.95, dye: 'fume', bone: I.chest, sm: false, ink: 0.6 }); for (const y of [-0.14, 0.13]) g.torus(0.096, 0.013, 5, 14, { p: [0, y, 0], r: [PI / 2, 0, 0], v: TR, dye: W.tr, gloss: 1, bone: I.chest, ink: 0.6 });
    });
    const zb = surf(1.27, PI, 0.17)[2]; for (const s of [-1, 1]) { const P = [[s * 0.02, 1.53, zb], [s * 0.1, 1.62, zb - 0.03], [s * 0.19, 1.64, zb + 0.1], [s * 0.18, 1.6, 0.02]]; g.sweep(P, 0.021, { sides: 6, band: (i) => (i % 2 ? DK * 2 : TR * 0.6), dye: W.tr, bone: I.chest, ink: 0.6 }); }
  }
  if (L.satchel) {          // a bandolier of fire pots slung across the back
    for (let k = 0; k < 3; k++) {
      const q = surf(1.36 - k * 0.1, PI - 0.5 + k * 0.5, 0.05);
      g.sph(0.052, 7, 5, { p: q, v: AR * 1.2, dye: W.ar, gloss: 1, bw: tw }); g.cyl(0.02, 0.026, 0.04, 6, { p: [q[0], q[1] + 0.052, q[2]], v: TR, dye: W.tr, gloss: 1, bw: tw, ink: 0.6 });
      g.sph(0.014, 5, 4, { p: [q[0], q[1] + 0.08, q[2]], c: L.glowC || 0xffffff, bw: tw, ink: 0 });
    }
  }
  if (L.cape === 'tatters') {        // a cloak torn into strips, each on its own chain
    g.sweep([surf(1.5, 1.2, 0.03), surf(1.515, 2.2, 0.03), surf(1.52, PI, 0.035), surf(1.515, -2.2, 0.03), surf(1.5, -1.2, 0.03)], 0.034, { sides: 5, v: L.capeV ?? CL * 1.4, dye: W.ca, bone: I.chest });
    const strips = [[-0.21, 0.95, 0.1], [-0.105, 0.7, 0.11], [0, 1.08, 0.12], [0.105, 0.78, 0.11], [0.21, 1.0, 0.1]];
    strips.forEach(([x, len, wdt], k) => {
      const top = [x * m, 1.5, trunkAt(1.5)[0] - trunkAt(1.5)[2] - 0.04 - 0.02 * (1 - Math.abs(x) * 4)], n = 3, pts = [];
      for (let i = 0; i < n; i++) pts.push([top[0] * (1 + i * 0.1), top[1] - (len * i) / n, top[2] - 0.035 * i]);
      const ids = chain('cape' + k + '_', 'chest', pts, { stiff: 34 + k * 3, damp: 5, drag: 0.11, lag: 0.13, minX: -0.15, maxX: 1.6, minZ: -0.6, maxZ: 0.6, restX: 0.06 });
      const path = [];
      for (let i = 0; i <= n * 2; i++) { const u = i / (n * 2); path.push([top[0] * (1 + u * n * 0.1), top[1] - len * u, top[2] - 0.035 * u * n]); }
      g.sweep(path, 1, {
        sides: 4, phase: 0.5, up: [0, 0, 1], flat: (t) => [0.012, wdt * (1 - 0.35 * t) * 0.71], v: L.capeV ? [L.capeV, L.capeV * 0.7] : [CL * 1.6, CL * 0.9], dye: W.ca, capA: true, capB: true,
        bones: (t) => { const f = t * n, i0 = Math.min(n - 1, Math.floor(f)), u = f - i0; return i0 >= n - 1 ? ids[n - 1] : u < 0.5 ? ids[i0] : [ids[i0], ids[i0 + 1], (u - 0.5) * 2]; },
      });
    });
  }

  if (L.agape) g.on(I.chest, B.chest, () => {          // the tie is undone, the order hangs by one pin
    g.box(0.05, 0.3, 0.018, { p: [0.05, 0.1, 0.165], r: [0, 0, 0.2], v: 0.72, dye: 'chalk', sm: false }); for (let i = 0; i < 3; i++) g.sph(0.017, 6, 5, { p: [-0.05 + i * 0.012, i * 0.09, 0.172], v: 0.8, dye: 'brass' }); g.box(0.17, 0.045, 0.02, { p: [-0.11, 0.21, 0.14], r: [0.2, 0.3, 0.5], v: 0.4, dye: 'tyrian', sm: false });
  });
  if (L.goggles) g.on(I.chest, B.chest, () => {
    g.box(0.24, 0.34, 0.02, { p: [0, 0.03, 0.17], v: [0.3, 0.44], dye: 'leather', sm: false }); for (const s of [-1, 1]) { g.box(0.05, 0.09, 0.03, { p: [s * 0.075, -0.04, 0.184], v: 0.24, dye: 'leather', sm: false }); g.cyl(0.012, 0.012, 0.12, 6, { p: [s * 0.075, 0.04, 0.19], c: [DUSTY.deep, DUSTY.core] }); }
  });

  // ---- the head ----
  const hs = L.headSize ?? (1.34 - 0.1 * (b - 1));
  const HB = B.head;
  g.on(I.head, HB, () => g.at([0, 0, 0], null, () => {
    const plain = L.helm !== 'skull' && L.helm !== 'cowl' && L.helm !== 'visor' && L.helm !== 'husk' && L.helm !== 'slab' && L.helm !== 'prowl' && L.helm !== 'blinkers' && L.helm !== 'bell' && L.helm !== 'still';
    if (plain) {
      g.sph(0.108, 10, 8, { p: [0, 0.145, 0.008], s: [0.93, 1.05, 1.1], v: SK , dye: W.sk});
      g.sph(0.08, 8, 6, { p: [0, 0.07, 0.032], s: [0.92, 0.84, 1.0], v: SK, dye: W.sk, ink: 0.6 });
      g.box(0.026, 0.05, 0.03, { p: [0, 0.118, 0.122], r: [-0.32, 0, 0], v: SK, dye: W.sk, sm: false, ink: 0 });
      g.box(0.05, 0.008, 0.01, { p: [0, 0.066, 0.106], v: SK * 0.35, dye: W.sk, sm: false, ink: 0 });
    }
    switch (L.helm) {
      case 'hair': {            // bare-headed: hair shaved at the sides and tied up, a band of black paint across the eyes
        g.sph(0.112, 10, 7, { p: [0, 0.178, -0.014], s: [0.98, 0.94, 1.12], v: HR , dye: W.hr});
        g.sph(0.112, 8, 6, { p: [0, 0.12, -0.03], s: [0.95, 0.9, 1.0], v: HR, dye: W.hr, ink: 0.6 });
        for (let k = 0; k < 4; k++) g.cone(0.044 - k * 0.003, 0.13, 5, { p: [0, 0.262 - k * 0.012 + (k ? 0.012 : 0), 0.066 - k * 0.055], r: [-0.95 - k * 0.12, 0, 0], v: HR, dye: W.hr, sm: false, ink: 0.7 });
        g.box(0.172, 0.034, 0.03, { p: [0, 0.13, 0.102], v: 0.07, sm: false, ink: 0 });
        for (const s of [-1, 1]) {
          g.box(0.05, 0.03, 0.09, { p: [s * 0.082, 0.13, 0.062], r: [0, s * 0.35, 0], v: 0.07, sm: false, ink: 0 });
          g.sph(0.0125, 6, 4, { p: [s * 0.041, 0.13, 0.118], s: [1.35, 0.8, 0.6], v: 1.7, dye: W.ey, ink: 0 });
          g.sph(0.026, 6, 5, { p: [s * 0.107, 0.112, -0.006], s: [0.5, 1.15, 0.8], v: SK, dye: W.sk, ink: 0.6 });
          g.box(0.052, 0.014, 0.018, { p: [s * 0.04, 0.156, 0.114], r: [0, 0, s * 0.22], v: HR, dye: W.hr, sm: false, ink: 0 });
        }
        g.cyl(0.026, 0.03, 0.04, 7, { p: [0, 0.262, -0.118], r: [-0.9, 0, 0], v: TR, dye: W.tr, gloss: 1, ink: 0.6 });
        break;
      }
      case 'bare': {            // off duty: a face like anybody's (victors.js). hd: how the hair is worn, beard, brow: a smoked plate pushed up out of the way, paint: a stripe of colour across the nose
        const hd = L.hd || 'crop', F = [0, 0.13, 0.112];
        for (const s of [-1, 1]) {
          g.sph(0.022, 7, 5, { p: [s * 0.041, F[1], 0.106], s: [1.3, 0.72, 0.6], v: 0.04, sm: false, ink: 0 }); g.sph(0.0135, 6, 4, { p: [s * 0.04, F[1], 0.118], s: [1.3, L.sleepy ? 0.25 : 0.85, 0.6], v: 1.7, dye: W.ey, ink: 0 });
          g.box(0.054, 0.016, 0.02, { p: [s * 0.042, 0.158, 0.112], r: [0, 0, s * (L.brow === 'kind' ? -0.22 : 0.12)], v: HR, dye: W.hr, sm: false, ink: 0 });
          g.sph(0.027, 6, 5, { p: [s * 0.108, 0.114, -0.004], s: [0.5, 1.15, 0.8], v: SK, dye: W.sk, ink: 0.6 });
          g.sph(0.03, 6, 4, { p: [s * 0.052, 0.092, 0.088], s: [1, 0.55, 0.6], v: SK * 1.12, dye: W.sk, ink: 0 });
        }
        if (L.paint) { g.box(0.17, 0.02, 0.02, { p: [0, 0.104, 0.108], v: 0.5, dye: L.paint, sm: false, ink: 0 }); for (const s of [-1, 1]) g.box(0.05, 0.02, 0.09, { p: [s * 0.084, 0.104, 0.062], r: [0, s * 0.35, 0], v: 0.5, dye: L.paint, sm: false, ink: 0 }); }
        if (hd !== 'bald') { g.sph(0.115, 10, 7, { p: [0, 0.178, -0.018], s: [0.99, 0.95, 1.1], v: HR, dye: W.hr }); g.sph(0.112, 8, 6, { p: [0, 0.12, -0.034], s: [0.97, 0.9, 0.98], v: HR, dye: W.hr, ink: 0.6 }); for (let k = 0; k < 4; k++) g.cone(0.034, 0.09, 4, { p: [(k - 1.5) * 0.045, 0.226, 0.082 - Math.abs(k - 1.5) * 0.012], r: [1.35, 0, (k - 1.5) * -0.3], v: HR, dye: W.hr, sm: false, ink: 0.6 }); }
        if (hd === 'bun') { g.sph(0.062, 8, 6, { p: [0, 0.285, -0.075], v: HR, dye: W.hr }); g.torus(0.04, 0.012, 5, 10, { p: [0, 0.247, -0.062], r: [PI / 2 - 0.4, 0, 0], v: TR, dye: W.tr, ink: 0.5 }); }
        if (hd === 'long') g.sweep([[0, 0.2, -0.085], [0, 0.1, -0.122], [0, -0.02, -0.13], [0, -0.13, -0.11]], (t) => 0.115 - 0.035 * t, { sides: 7, flat: [0.5, 1], v: [HR, HR * 0.8], dye: W.hr, up: [0, 0, 1], capA: true, capB: true });
        if (hd === 'bald') for (const s of [-1, 1]) g.sph(0.05, 6, 5, { p: [s * 0.08, 0.13, -0.052], s: [0.6, 0.8, 1], v: HR, dye: W.hr, ink: 0.5 });
        if (L.beard) { g.sph(0.086, 9, 6, { p: [0, 0.042, 0.05], s: [1.0, 0.86, 0.92], v: HR, dye: W.hr }); g.cone(0.07, L.beard, 6, { p: [0, 0.02 - L.beard * 0.42, 0.072], r: [PI + 0.14, 0, 0], s: [1, 1, 0.62], v: HR, dye: W.hr, sm: false, ink: 0.7 }); g.box(0.1, 0.022, 0.03, { p: [0, 0.083, 0.114], v: HR, dye: W.hr, sm: false, ink: 0 }); g.torus(0.032, 0.01, 4, 8, { p: [0, 0.01 - L.beard * 0.5, 0.074], r: [PI / 2, 0, 0], v: TR, dye: W.tr, ink: 0 }); }
        if (L.brow === 'plate') { g.sweep([[-0.12, 0.2, 0.03], [-0.075, 0.222, 0.1], [0, 0.23, 0.124], [0.075, 0.222, 0.1], [0.12, 0.2, 0.03]], 1, { sides: 4, phase: 0.5, flat: [0.016, 0.05], v: AR, dye: W.ar, gloss: 1, up: [0, 0.9, -0.5], capA: true, capB: true }); g.torus(0.122, 0.012, 4, 14, { p: [0, 0.19, -0.02], r: [PI / 2 - 0.12, 0, 0], s: [1, 1.08, 1], v: LE, dye: W.le, ink: 0.5 }); }
        if (L.agape) {
          g.sph(0.052, 10, 8, { p: [0, 0.012, 0.078], s: [1.1, 1.0, 0.95], v: 0.56, dye: 'pallor' }); g.sph(0.043, 10, 8, { p: [0, 0.052, 0.11], s: [0.94, 1.5, 0.62], v: [0.02, 0.12], dye: 'maw', ink: 0.8 }); g.box(0.05, 0.014, 0.016, { p: [0, 0.103, 0.132], v: 0.88, dye: 'bone', sm: false, ink: 0 });      // the jaw has dropped, and stays there
          for (const s of [-1, 1]) { g.sph(0.036, 8, 6, { p: [s * 0.045, 0.143, 0.104], s: [1.25, 1.1, 0.66], c: [HIGH.mid, HIGH.core], ink: 0.6 }); g.sph(0.013, 6, 5, { p: [s * 0.045, 0.146, 0.128], c: HIGH.hot, ink: 0 }); g.box(0.05, 0.012, 0.016, { p: [s * 0.046, 0.098, 0.112], r: [0, 0, s * 0.25], v: 0.16, dye: 'umbra', sm: false, ink: 0 }); }
          for (const [a, b, c] of [[-0.03, 0.02, 0.122], [0.026, 0.004, 0.116], [0.0, -0.018, 0.112], [0.04, 0.03, 0.112]]) g.sph(0.011, 5, 4, { p: [a, b, c], c: DUSTY.core, ink: 0 });                          // and what is left round it
        }
        if (L.goggles) {
          g.sph(0.128, 12, 9, { p: [0, 0.165, -0.012], s: [1, 0.92, 1.05], v: 0.78, dye: 'porcelain' });
          for (const s of [-1, 1]) { g.cyl(0.05, 0.056, 0.05, 12, { p: [s * 0.054, 0.142, 0.112], r: [PI / 2, 0, 0], v: 0.62, dye: 'brass', gloss: 1 }); g.cyl(0.039, 0.039, 0.056, 12, { p: [s * 0.054, 0.142, 0.114], r: [PI / 2, 0, 0], c: DUSTY.core, ink: 0 }); }
          g.cyl(0.036, 0.054, 0.1, 10, { p: [0, 0.052, 0.14], r: [PI / 2 + 0.3, 0, 0], v: 0.24, dye: 'verdigris' }); g.cyl(0.046, 0.046, 0.03, 10, { p: [0, 0.034, 0.196], r: [PI / 2 + 0.3, 0, 0], v: 0.6, dye: 'brass' }); g.torus(0.13, 0.014, 5, 16, { p: [0, 0.142, -0.01], r: [PI / 2, 0, 0], v: 0.2, dye: 'leather' });
        }
        if (L.hood) { g.torus(0.13, 0.05, 6, 14, { p: [0, 0.012, -0.022], r: [PI / 2 - 0.25, 0, 0], s: [1.08, 1.1, 1], v: CL * 1.2, dye: W.cl }); g.sph(0.1, 8, 6, { p: [0, -0.01, -0.13], s: [1.05, 0.7, 0.8], v: CL, dye: W.cl, ink: 0.7 }); }
        break;
      }
      case 'still': {           // a still of copper with two windows, a grille to speak through, and a pipe that goes back down the neck
        const dome = (u, a) => { const q = u < 0.35 ? 0.15 + 0.075 * Math.sin((u / 0.35) * PI / 2) : 0.225 * Math.pow(Math.max(0, 1 - ((u - 0.35) / 0.65) ** 2.2), 0.6) + 0.035; return [Math.sin(a) * q, -0.03 + u * 0.42, 0.005 + Math.cos(a) * q]; };
        g.shell(dome, [0, 0.12, 0.25, 0.35, 0.5, 0.65, 0.8, 0.92, 1], 20, { v: [0.34, 0.66], dye: 'verdigris', tex: 'iron' }); for (const u of [0.02, 0.36]) g.torus(u > 0.1 ? 0.232 : 0.165, 0.018, 6, 20, { p: [0, -0.03 + u * 0.42, 0.005], r: [PI / 2, 0, 0], v: 0.72, dye: 'brass', gloss: 1 });
        for (const s of [-1, 1]) g.at([s * 0.092, 0.15, 0.2], [0, s * 0.42, 0], () => { g.cyl(0.07, 0.078, 0.05, 14, { r: [PI / 2, 0, 0], v: 0.68, dye: 'brass', gloss: 1 }); g.cyl(0.054, 0.054, 0.056, 14, { r: [PI / 2, 0, 0], c: HIGH.core, ink: 0 }); g.sph(0.018, 6, 5, { p: [-0.014, 0.016, 0.03], c: HIGH.hot, ink: 0 }); });
        g.sweep([[0, 0.38, 0], [0, 0.5, -0.02], [0, 0.57, -0.14], [0, 0.5, -0.3], [0, 0.3, -0.36], [0, 0.02, -0.33]], (t) => 0.05 - 0.018 * t, { sides: 8, dye: 'verdigris', band: (i) => (i % 2 ? 0.42 : 0.62) }); g.sph(0.055, 8, 6, { p: [0, 0.4, 0], v: 0.78, dye: 'brass', gloss: 1 });
        for (let i = -1; i <= 1; i++) g.box(0.024, 0.09, 0.02, { p: [i * 0.045, 0.045, 0.19 - Math.abs(i) * 0.012], v: 0.06, sm: false, ink: 0 });
        break;
      }
      case 'disc': {            // the Keeper of the Well: eyes bound, and over all of it a hat like a pool, that no eye above can see through
        g.sph(0.124, 10, 8, { p: [0, 0.15, -0.022], s: [0.96, 1.0, 1.06], v: CL * 0.9, dye: W.cl }); g.sph(0.092, 8, 6, { p: [0, 0.066, 0.036], s: [0.96, 0.84, 0.98], v: SK, dye: W.sk, ink: 0.6 });
        g.box(0.19, 0.052, 0.03, { p: [0, 0.132, 0.108], v: 0.6, dye: 'gilt', sm: false, ink: 0.5 }); for (const s of [-1, 1]) g.box(0.05, 0.052, 0.1, { p: [s * 0.098, 0.132, 0.056], r: [0, s * 0.3, 0], v: 0.6, dye: 'gilt', sm: false, ink: 0 });
        g.box(0.026, 0.05, 0.03, { p: [0, 0.1, 0.126], r: [-0.3, 0, 0], v: SK, dye: W.sk, sm: false, ink: 0 }); g.box(0.05, 0.008, 0.01, { p: [0, 0.052, 0.122], v: SK * 0.35, dye: W.sk, sm: false, ink: 0 });
        g.at([0, 0.262, -0.02], [-0.13, 0, 0], () => {
          g.cyl(0.35, 0.37, 0.035, 26, { v: AR, dye: W.ar, sm: false }); g.torus(0.355, 0.016, 5, 28, { r: [PI / 2, 0, 0], v: TR, dye: W.tr, gloss: 1, ink: 0.6 });
          for (const [r, v, d] of [[0.29, 0.52, 'gaze'], [0.21, 0.66, 'gaze'], [0.13, 0.5, 'gaze']]) g.torus(r, 0.017, 4, 26, { p: [0, 0.018, 0], r: [PI / 2, 0, 0], s: [1, 1, 0.5], v, dye: d, ink: 0 });
          g.cyl(0.03, 0.075, 0.09, 10, { p: [0, 0.055, 0], v: TR, dye: W.tr, gloss: 1 }); g.sph(0.026, 7, 5, { p: [0, 0.115, 0], v: TR, dye: W.tr, gloss: 1, ink: 0.6 });
        });
        break;
      }
      case 'crest': {           // a smooth helm with a broad brim to the neck, and over it a half disc of ribbed horn, as tall as the face
        const pl = L.plume ?? TR;
        g.sph(0.13, 12, 9, { p: [0, 0.16, 0.0], s: [0.98, 1.0, 1.14], v: AR, dye: W.ar, gloss: 1 });
        g.cyl(0.139, 0.147, 0.03, 14, { p: [0, 0.13, 0.0], s: [0.98, 1, 1.13], v: TR, dye: 'brass', gloss: 1, ink: 0.6 });
        g.box(0.18, 0.05, 0.02, { p: [0, 0.112, 0.124], v: 0.03, sm: false, ink: 0 });                    // the shadow under the brow
        for (const s of [-1, 1]) g.box(0.044, 0.013, 0.014, eye({ p: [s * 0.043, 0.112, 0.136], sm: false }));
        g.sweep([[-0.12, 0.06, 0.03], [-0.07, 0.036, 0.11], [0, 0.026, 0.135], [0.07, 0.036, 0.11], [0.12, 0.06, 0.03]], 0.034, { sides: 6, v: AR * 1.2, dye: W.ar, gloss: 1 });              // a guard over the jaw
        g.cyl(0.15, 0.235, 0.075, 14, { p: [0, 0.055, -0.045], s: [0.94, 1, 1.0], v: [AR * 0.8, AR * 1.4], dye: W.ar, gloss: 1 });
        const D = new THREE.Shape(), r = 0.24 * (L.crest ?? 1); D.moveTo(0.13, 0); D.absarc(-0.03, 0, r, 0.12, PI * 1.08, false); D.lineTo(-0.1, 0); D.absarc(-0.03, 0, 0.11, PI, 0, true);
        g.extrude(D, 0.03, { p: [0.015, 0.17, 0], r: [0, -PI / 2, 0], v: pl, dye: W.pl, sm: false });
        for (let k = 0; k < 6; k++) { const a = 0.32 + k * 0.5, c = Math.cos(a), q = Math.sin(a); g.seg([0, 0.17 + q * 0.12, -0.03 + c * 0.12], [0, 0.17 + q * r * 0.98, -0.03 + c * r * 0.98], 0.0215, 0.018, 4, { v: pl * 0.62, dye: W.pl, ink: 0 }); }      // its ribs
        break;
      }
      case 'visor': {           // a chaser's helm: a long smooth egg of iron, one slit from ear to ear, a low blade over the crown
        g.loft([[0, 0.12, 0.112, 0.07, 1.05, 1.35], [0, 0.145, 0.04, 0.122, 1.02, 1.22], [0, 0.162, -0.06, 0.13, 0.98, 1.1], [0, 0.17, -0.15, 0.098, 0.95, 1], [0, 0.175, -0.215, 0.05, 0.9, 0.9]], { n: 15, sides: 12, v: AR, dye: W.ar, gloss: 1, capA: true, capB: true });
        g.torus(0.112, 0.024, 6, 12, { p: [0, 0.02, -0.004], r: [PI / 2 - 0.12, 0, 0], s: [1.02, 1.16, 1], v: TR, dye: 'brass', gloss: 1, ink: 0.6 });
        g.sweep([[-0.118, 0.15, 0.02], [-0.085, 0.152, 0.1], [0, 0.152, 0.148], [0.085, 0.152, 0.1], [0.118, 0.15, 0.02]], 0.024, { sides: 5, v: 0.03, ink: 0 });
        g.sweep([[-0.108, 0.152, 0.055], [-0.07, 0.153, 0.126], [0, 0.153, 0.163], [0.07, 0.153, 0.126], [0.108, 0.152, 0.055]], 0.0115, eye({ sides: 4 }));
        for (let k = 0; k < 4; k++) g.box(0.055 - k * 0.006, 0.008, 0.02, { p: [0, 0.098 - k * 0.02, 0.166 - k * 0.012], v: DK, dye: W.dk, sm: false, ink: 0 });                             // breaths
        g.sweep([[0, 0.232, 0.11], [0, 0.288, 0.03], [0, 0.312, -0.07], [0, 0.306, -0.17], [0, 0.268, -0.27], [0, 0.225, -0.34]], 1, { sides: 4, phase: 0.5, up: [1, 0, 0], flat: (t) => [(0.022 + 0.03 * Math.sin(PI * t)) * 1.42, 0.014], v: [0.36, 0.52], dye: W.pl, gloss: 1, sm: false, ink: 0.7 });
        for (const s of [-1, 1]) g.cyl(0.04, 0.04, 0.03, 9, { p: [s * 0.128, 0.142, -0.03], r: [0, 0, PI / 2], v: TR, dye: 'brass', gloss: 1, ink: 0.6 });
        break;
      }
      case 'slab': {            // a headsman: no face, only a plate of iron taller than the head, with one long slit cut down it and one across
        g.sph(0.132, 9, 7, { p: [0, 0.15, -0.02], s: [1.0, 1.04, 1.1], v: CL * 1.5, dye: W.cl });
        g.cone(0.15, 0.2, 9, { p: [0, 0.03, -0.03], r: [PI, 0, 0], s: [1.15, 1, 1.05], v: CL * 1.35, dye: W.cl, sm: false });      // a cowl over the shoulders
        const S = new THREE.Shape(); S.moveTo(-0.075, -0.03); S.lineTo(0.075, -0.03); S.lineTo(0.118, 0.1); S.lineTo(0.112, 0.33); S.lineTo(0.07, 0.4); S.lineTo(-0.07, 0.4); S.lineTo(-0.112, 0.33); S.lineTo(-0.118, 0.1); S.closePath();
        g.extrude(S, 0.034, { p: [0, 0, 0.094], r: [-0.06, 0, 0], v: AR * 1.25, dye: W.ar, gloss: 1, sm: false });
        g.box(0.018, 0.36, 0.02, { p: [0, 0.2, 0.146], r: [-0.06, 0, 0], v: TR, dye: 'brass', gloss: 1, sm: false, ink: 0.5 });                    // a spine of brass down the middle
        for (const s of [-1, 1]) { g.box(0.07, 0.034, 0.02, { p: [s * 0.053, 0.146, 0.136], v: 0.02, sm: false, ink: 0 }); g.box(0.058, 0.016, 0.02, eye({ p: [s * 0.052, 0.146, 0.142], sm: false })); }
        for (let k = 0; k < 3; k++) for (const s of [-1, 1]) g.box(0.05, 0.011, 0.02, { p: [s * 0.05, 0.075 - k * 0.026, 0.132], v: DK, dye: W.dk, sm: false, ink: 0 });
        for (const s of [-1, 1]) g.sph(0.017, 6, 4, { p: [s * 0.075, 0.32, 0.144], v: TR, dye: 'brass', gloss: 1, ink: 0.5 });
        break;
      }
      case 'veil': {            // a dweller of the deep desert: wound in cloth to the eyes, which are blue all through; a hose from the nose
        g.sph(0.134, 10, 8, { p: [0, 0.156, -0.012], s: [0.98, 1.0, 1.12], v: CL * 1.05, dye: W.cl });
        for (let k = 0; k < 3; k++) g.torus(0.126 - k * 0.012, 0.021, 5, 12, { p: [0, 0.196 + k * 0.03, -0.014 - k * 0.012], r: [PI / 2 + 0.16 - k * 0.1, 0.1 - k * 0.12, 0], s: [0.98, 1.12, 1], v: CL * (1.5 - k * 0.24), dye: W.cl, ink: 0.7 });      // turns of the cloth
        g.box(0.18, 0.05, 0.03, { p: [0, 0.142, 0.1], v: SK * 0.9, dye: 'rust', sm: false, ink: 0 });                                                     // all the skin that shows
        for (const s of [-1, 1]) { g.box(0.054, 0.026, 0.02, { p: [s * 0.044, 0.142, 0.111], v: 0.03, sm: false, ink: 0 }); g.box(0.04, 0.016, 0.02, { p: [s * 0.044, 0.142, 0.118], v: 2.2, dye: 'iris', sm: false, ink: 0 }); }
        g.sph(0.108, 9, 6, { p: [0, 0.068, 0.034], s: [1.02, 0.82, 1.08], v: DK * 2.4, dye: W.dk, gloss: 1 });                                               // the mask over the mouth
        for (let k = 0; k < 3; k++) g.torus(0.1 - k * 0.006, 0.008, 4, 10, { p: [0, 0.092 - k * 0.026, 0.04], r: [PI / 2, 0, 0], s: [1, 1.06, 1], v: TR * 0.6, dye: W.tr, gloss: 1, ink: 0 }, PI);
        g.sweep([[0.012, 0.118, 0.138], [0.045, 0.108, 0.155], [0.09, 0.075, 0.12], [0.125, 0.02, 0.05], [0.12, -0.045, 0.02]], 0.0135, { sides: 5, v: TR * 0.8, dye: 'brass', gloss: 1, ink: 0.6 });
        g.cyl(0.13, 0.155, 0.075, 10, { p: [0, -0.005, -0.01], v: CL * 1.25, dye: W.cl, sm: false, ink: 0.7 });
        break;
      }
      case 'pilot': {           // a smelter's mask: a bell of scorched iron with slots to see through, and a pilot flame on a pipe beside it
        g.cyl(0.122, 0.15, 0.2, 11, { p: [0, 0.12, 0.0], s: [1, 1, 1.08], v: [AR * 0.8, AR * 1.5], dye: W.ar, gloss: 1 });
        g.cyl(0.108, 0.124, 0.05, 11, { p: [0, 0.245, 0.0], s: [1, 1, 1.08], v: AR * 1.5, dye: W.ar, gloss: 1, sm: false });      // flat on top
        for (const [y, r] of [[0.03, 0.153], [0.212, 0.127]]) g.torus(r, 0.014, 5, 13, { p: [0, y, 0], r: [PI / 2, 0, 0], s: [1, 1.08, 1], v: TR, dye: 'brass', gloss: 1, ink: 0.5 });
        g.box(0.16, 0.058, 0.03, { p: [0, 0.152, 0.13], v: 0.03, sm: false, ink: 0 });
        for (let k = -2; k <= 2; k++) g.box(0.017, 0.046, 0.02, eye({ p: [k * 0.031, 0.152, 0.142 - k * k * 0.0025], sm: false }));      // the slots, and what glows behind them
        for (const s of [-1, 1]) g.sweep([[s * 0.06, 0.07, 0.15], [s * 0.1, 0.05, 0.15], [s * 0.15, 0.0, 0.06], [s * 0.14, -0.03, -0.08]], 0.021, { sides: 6, band: (i) => (i % 2 ? DK * 2 : TR * 0.6), dye: W.tr, ink: 0.6 });
        g.sweep([[-0.05, 0.0, -0.15], [-0.12, 0.08, -0.19], [-0.19, 0.2, -0.17], [-0.2, 0.32, -0.12], [-0.2, 0.4, -0.1]], (t) => 0.024 + 0.008 * t, { sides: 6, v: [TR * 0.5, TR], dye: 'brass', gloss: 1, ink: 0.7 });      // the pilot: a pipe up over the shoulder
        g.sph(0.044, 7, 5, { p: [-0.2, 0.44, -0.1], s: [1, 1.25, 1], c: ACCENT.fire.mid, ink: 0 });
        g.cone(0.04, 0.16, 6, { p: [-0.2, 0.52, -0.11], r: [-0.15, 0, 0], c: ACCENT.fire.core, ink: 0 });
        break;
      }
      case 'muzzle': {          // shaven, a stripe of black paint over the skull, and the jaw bolted into iron
        g.box(0.2, 0.03, 0.05, { p: [0, 0.166, 0.092], r: [0.2, 0, 0], v: SK * 0.86, dye: W.sk, ink: 0 });                                                   // a heavy brow
        g.sweep([[0, 0.17, 0.122], [0, 0.235, 0.096], [0, 0.262, 0.01], [0, 0.236, -0.085], [0, 0.15, -0.122]], 1, { sides: 4, phase: 0.5, up: [1, 0, 0], flat: () => [0.012, 0.045], v: 0.05, ink: 0 });
        for (const s of [-1, 1]) {
          g.sph(0.026, 6, 5, { p: [s * 0.042, 0.136, 0.108], s: [1.2, 0.8, 0.5], v: 0.03, ink: 0 }); g.sph(0.0135, 6, 4, eye({ p: [s * 0.042, 0.135, 0.122], s: [1.3, 0.75, 0.6] }));
          g.sph(0.026, 6, 5, { p: [s * 0.105, 0.125, -0.006], s: [0.5, 1.15, 0.8], v: SK * 0.9, dye: W.sk, ink: 0.6 });
          g.cyl(0.026, 0.026, 0.028, 7, { p: [s * 0.1, 0.075, 0.045], r: [0, 0, PI / 2], v: TR, dye: 'brass', gloss: 1, ink: 0.6 });                      // the bolts
          g.sweep([[s * 0.04, 0.036, 0.142], [s * 0.095, 0.01, 0.13], [s * 0.14, -0.04, 0.05], [s * 0.115, -0.07, -0.04]], 0.0185, { sides: 5, band: (i) => (i % 2 ? DK * 2 : TR * 0.55), dye: W.tr, ink: 0.6 });
        }
        g.sph(0.095, 9, 6, { p: [0, 0.052, 0.052], s: [1.06, 0.74, 1.12], v: AR * 1.3, dye: W.ar, gloss: 1 });
        for (let k = -2; k <= 2; k++) g.box(0.013, 0.066, 0.02, { p: [k * 0.029, 0.054, 0.152 - k * k * 0.0055], v: k % 2 ? 0.03 : TR * 0.9, dye: W.tr, gloss: 1, sm: false, ink: 0 });
        break;
      }
      case 'husk': {            // no face at all: a long skull that sweeps back and up, and one great lens in the middle of it
        g.loft([[0, 0.085, 0.118, 0.058, 1, 0.9], [0, 0.128, 0.07, 0.1, 1, 1.08], [0, 0.168, -0.025, 0.118, 0.96, 1.05], [0, 0.205, -0.135, 0.104, 0.94, 1], [0, 0.262, -0.24, 0.08, 0.92, 1], [0, 0.34, -0.325, 0.046, 0.9, 1]], { n: 17, sides: 11, v: AR, dye: W.ar, gloss: 1, capA: true, capB: true });
        for (let k = 0; k < 5; k++) { const z = 0.0 - k * 0.072, r = 0.121 - k * k * 0.0038; g.torus(r, 0.0105, 4, 11, { p: [0, [0.172, 0.182, 0.205, 0.25, 0.305][k], z], r: [[0.12, 0.2, 0.36, 0.55, 0.68][k], 0, 0], s: [0.96, 1.02, 1], v: TR * 0.72, dye: W.tr, gloss: 1, ink: 0.4 }, PI); }                                        // ribs over the crown
        g.sph(0.07, 8, 6, { p: [0, 0.045, 0.062], s: [0.94, 0.8, 1.12], v: TR * 0.8, dye: W.tr, gloss: 1 });                                                                                                            // the jaw
        for (let k = -2; k <= 2; k++) g.cone(0.0115, 0.044, 4, { p: [k * 0.02, 0.028 - Math.abs(k) * 0.002, 0.133 - k * k * 0.005], r: [PI - 0.2, 0, 0], v: 0.92, dye: 'bone', sm: false, ink: 0 });
        for (const [x, y, z, r] of [[0, 0.146, 0.116, 0.07], [-0.112, 0.15, 0.0, 0.034], [0.112, 0.15, 0.0, 0.034]]) {              // one great lens, and a small one at each side: seen from anywhere, they show who is about to shoot
          g.sph(r * 1.3, 8, 5, { p: [x * 0.95, y, z - r * 0.4], v: 0.03, ink: 0 }); g.sph(r, 7, 5, eye({ p: [x, y, z] }));
        }
        break;
      }
      case 'skull': {           // a beast's skull worn as a mask, a crest of quills
        g.sph(0.118, 9, 7, { p: [0, 0.15, 0.004], s: [0.96, 1.02, 1.12], v: 0.9 , dye: 'bone'});
        g.box(0.11, 0.075, 0.1, { p: [0, 0.06, 0.075], r: [0.12, 0, 0], v: 0.84, dye: 'bone', sm: false });
        for (const s of [-1, 1]) {
          g.sph(0.03, 6, 5, { p: [s * 0.046, 0.142, 0.112], s: [1.15, 1.0, 0.5], v: 0.01, ink: 0 });
          g.cone(0.014, 0.05, 4, { p: [s * 0.03, 0.022, 0.125], r: [PI, 0, 0], v: 0.95, dye: 'bone', sm: false, ink: 0 });
        }
        g.cone(0.016, 0.04, 3, { p: [0, 0.098, 0.13], r: [PI / 2, 0, 0], v: 0.01, sm: false, ink: 0 });
        for (let k = 0; k < 5; k++) g.cone(0.022, 0.24 + (k === 2 ? 0.14 : k % 2 ? 0.06 : 0), 4, { p: [0, 0.3 + (k === 2 ? 0.06 : 0.02), 0.07 - k * 0.045], r: [-0.25 - k * 0.2, 0, 0], v: [0.6, 0.95], dye: 'bone', sm: false, ink: 0.7 });
        break;
      }
      case 'blinkers': {        // leather to the eyes, a plate at either side so that they look one way only, and an iron bit between the teeth
        g.sph(0.128, 12, 9, { p: [0, 0.158, -0.012], s: [0.97, 1.02, 1.08], v: LE * 1.3, dye: W.le }); g.sweep([[0, 0.02, -0.135], [0, 0.19, -0.155], [0, 0.29, -0.05], [0, 0.262, 0.08], [0, 0.19, 0.128]], 0.016, { sides: 5, v: TR, dye: W.tr, gloss: 1, ink: 0.6 });
        for (const s of [-1, 1]) {
          g.sweep([[s * 0.112, 0.225, 0.03], [s * 0.15, 0.2, 0.105], [s * 0.176, 0.13, 0.165], [s * 0.17, 0.05, 0.16]], 1, { sides: 4, up: [s, 0, 0], flat: (t) => [0.012, 0.085 * Math.sin(PI * (0.2 + 0.62 * t))], v: [LE * 1.7, LE * 0.9], dye: W.le, sm: false });
          g.sph(0.021, 6, 5, { p: [s * 0.045, 0.148, 0.122], s: [1.3, 0.7, 0.5], ...eye({}) });
          g.torus(0.036, 0.009, 5, 12, { p: [s * 0.098, 0.052, 0.088], r: [0, PI / 2, 0], v: TR, dye: W.tr, gloss: 1, ink: 0.6 });
        }
        g.cyl(0.012, 0.012, 0.2, 6, { p: [0, 0.052, 0.112], r: [0, 0, PI / 2], v: 0.6, dye: 'iron', ink: 0.6 }); g.box(0.15, 0.03, 0.025, { p: [0, 0.105, 0.128], v: LE * 1.7, dye: W.le, sm: false, ink: 0.6 });
        break;
      }
      case 'bell': {            // a bell of glass, full of what others choke on. Something with a long head hangs in it
        const R = (u) => (u < 0.32 ? lerp(0.126, 0.166, smooth(u / 0.32)) : 0.166 * Math.pow(Math.max(0, 1 - Math.pow((u - 0.32) / 0.68, 2.5)), 0.5) + 0.004), glass = (u, a) => [Math.sin(a) * R(u), 0.4 * u - 0.005, Math.cos(a) * R(u)];
        g.shell(glass, [0, 0.08, 0.18, 0.3, 0.42, 0.54, 0.66, 0.76, 0.85, 0.92, 0.97, 1], 18, { v: [0.94, 0.58], dye: 'fume', tol: 0.03 });
        g.ribbon(glass, [[0.1, 0], [0.3, 0], [0.5, 0], [0.68, 0], [0.84, 0]], (t) => 0.082 * Math.pow(Math.sin(PI * (0.03 + 0.95 * Math.pow(t, 1.5))), 0.7) + 0.008, { n: 16, across: 4, v: 0.05, dye: 'umbra', lift: 0.005, ink: 0 });
        for (const q of [-1, 0, 1]) g.ribbon(glass, [[0.2, q * 0.08], [0.1, q * 0.2 + 0.05], [0.02, q * 0.16 - 0.05]], (t) => 0.011 * (1 - t) + 0.003, { n: 7, v: 0.07, dye: 'umbra', lift: 0.005, ink: 0 });          // and what hangs from its chin
        for (const s of [-1, 1]) g.ribbon(glass, [[0.53, s * 0.09], [0.57, s * 0.2], [0.63, s * 0.33]], (t) => 0.019 * Math.sin(PI * (0.06 + 0.88 * t)) + 0.002, { n: 8, v: L.glow, dye: W.ey, lift: 0.013, ink: 0 });
        g.ribbon(glass, [[0.46, -1.25], [0.62, -1.2], [0.76, -1.05]], (t) => 0.022 * Math.sin(PI * (0.08 + 0.84 * t)), { n: 9, v: 1, dye: 'chalk', lift: 0.01, ink: 0 });
        for (const a of [-0.9, 0.9, 2.25, -2.25]) g.sweep([0, 0.12, 0.3, 0.5, 0.7, 0.86, 0.96, 1].map((u) => { const q = glass(u, a); return [q[0] * 1.03, q[1] + 0.003, q[2] * 1.03]; }), 0.0125, { sides: 5, v: TR, dye: W.tr, gloss: 1, ink: 0.6 });
        g.torus(0.144, 0.03, 7, 20, { p: [0, 0, 0], r: [PI / 2, 0, 0], v: TR, dye: W.tr, gloss: 1 }); g.torus(0.172, 0.018, 6, 20, { p: [0, -0.034, 0], r: [PI / 2, 0, 0], v: TR * 0.7, dye: W.tr, gloss: 1, ink: 0.6 });
        g.cyl(0.03, 0.044, 0.05, 9, { p: [0, 0.408, 0], v: TR, dye: W.tr, gloss: 1 }); g.sweep([[0, 0.42, -0.01], [0, 0.476, -0.07], [0, 0.42, -0.175], [0, 0.24, -0.23], [0, 0.06, -0.21], [0, -0.03, -0.16]], 0.02, { sides: 6, band: (i) => (i % 2 ? DK * 2 : TR * 0.6), dye: W.tr, ink: 0.6 });
        break;
      }
      case 'prowl': {           // a tiger's face, worn like a hood. Whatever burned behind the slits has never gone out
        g.sph(0.112, 10, 8, { p: [0, 0.135, 0], s: [0.98, 1.02, 1.02], v: SK, dye: W.sk }); g.sph(0.088, 9, 7, { p: [0, 0.062, 0.034], s: [0.96, 0.86, 1.02], v: 0.44, dye: W.cl, ink: 0.7 });          // the jaw is painted
        g.box(0.062, 0.01, 0.012, { p: [0, 0.052, 0.12], v: 0.06, dye: 'maw', sm: false, ink: 0 }); for (const x of [-0.03, 0, 0.03]) g.cone(0.017, 0.1, 5, { p: [x, -0.035, 0.085], r: [PI - 0.2, 0, 0], v: 0.16, dye: W.hr, ink: 0.5 });
        g.at([0, 0.215, -0.01], [0.26, 0, 0], () => {
          const zs = []; for (let i = 0; i <= 20; i++) zs.push(lerp(-0.74, 1.26, i / 20));
          g.shell(blade, zs, 16, { v: 0.27, dye: 'umbra', gloss: 1 });
          for (const s of [1, -1]) for (const [P, h] of [[[[0.92, 24], [0.76, 35], [0.55, 43], [0.33, 46]], 0.062], [[[0.24, 38], [0.12, 45], [0.0, 48]], 0.042], [[[-0.1, 40], [-0.2, 47], [-0.3, 50]], 0.032]]) {
            const Q = P.map(([z, d]) => [z, (s > 0 ? d : 180 - d) * (PI / 180)]), H = (t) => h * Math.pow(Math.max(0, Math.sin(PI * t)), 0.7);
            g.ribbon(blade, Q, (t) => H(t) + 0.02, { v: 0, n: 10, lift: 0.006, ink: 0 }); g.ribbon(blade, Q, H, { c: ACCENT.eye.mid, n: 10, lift: 0.014, ink: 0 }); g.ribbon(blade, Q, (t) => H(t) * 0.5, { c: ACCENT.eye.core, n: 10, lift: 0.022, ink: 0 });
          }
        }, 0.37);
        for (let k = 0; k < 7; k++) { const a = lerp(-1.32, 1.32, k / 6), c = Math.cos(a), q = Math.sin(a), l = 0.3 + 0.05 * Math.cos(a * 2);      // and its mane behind the head
          g.sweep([[q * 0.08, 0.13 + c * 0.08, -0.1], [q * 0.2, 0.13 + c * 0.22, -0.17], [q * (0.12 + l * 0.8), 0.13 + c * (0.12 + l * 0.85), -0.19], [q * (0.1 + l), 0.13 + c * (0.1 + l * 1.1), -0.16]], 1, { sides: 4, up: [0, 0, 1], flat: (t) => [0.01, 0.05 * Math.pow(Math.max(0, Math.sin(PI * (0.12 + 0.88 * t))), 0.8) + 0.003], v: [0.25, 0.52], dye: 'umbra', sm: false }); }
        break;
      }
      case 'cowl': {            // the Emperor's own: a bone death-mask under a long black skull, framed in the same two golden ribs as the Eye
        g.loft([[0, 0.17, 0.075, 0.1, 1.02, 1.0], [0, 0.19, -0.02, 0.137, 1, 1.06], [0, 0.225, -0.13, 0.125, 0.96, 1], [0, 0.285, -0.25, 0.092, 0.92, 1], [0, 0.35, -0.35, 0.05, 0.9, 1]], { n: 15, sides: 12, v: AR, dye: W.ar, gloss: 1, capA: true, capB: true });
        for (let k = 0; k < 5; k++) { const z = 0.0 - k * 0.075, r = 0.142 - k * k * 0.0042; g.torus(r, 0.012, 4, 11, { p: [0, [0.19, 0.205, 0.235, 0.275, 0.32][k], z], r: [[0.12, 0.25, 0.42, 0.55, 0.62][k], 0, 0], s: [0.96, 1.02, 1], v: TR * 0.8, dye: 'brass', gloss: 1, ink: 0.4 }, PI); }
        g.cyl(0.12, 0.108, 0.12, 10, { p: [0, 0.06, 0.0], s: [1, 1, 1.05], v: AR, dye: W.ar, gloss: 1 });
        g.sph(0.105, 10, 8, { p: [0, 0.135, 0.05], s: [1.0, 0.98, 0.85], v: 0.9, dye: 'bone' });                             // brow and cheeks
        g.box(0.12, 0.1, 0.06, { p: [0, 0.045, 0.1], r: [0.1, 0, 0], v: 0.84, dye: 'bone', sm: false });                    // the long jaw
        for (let k = -2; k <= 2; k++) g.box(0.01, 0.07, 0.02, { p: [k * 0.024, 0.04, 0.132], v: 0.04, sm: false, ink: 0 });
        for (const s of [-1, 1]) {
          g.sph(0.04, 7, 5, { p: [s * 0.05, 0.146, 0.118], s: [1.2, 0.95, 0.5], r: [0, 0, s * 0.3], v: 0.0, ink: 0 });
          g.sph(0.021, 6, 4, eye({ p: [s * 0.049, 0.143, 0.136], s: [1.3, 0.8, 0.7], r: [0, 0, s * 0.3] }));
          g.sweep([[s * 0.05, 0.03, 0.145], [s * 0.1, 0.0, 0.15], [s * 0.17, -0.02, 0.07], [s * 0.17, 0.0, -0.06]], 0.024, { sides: 6, band: (i) => (i % 2 ? DK * 2 : TR * 0.6), dye: W.tr, ink: 0.6 });
        }
        // the ribs of the cowl, one inside the other, standing up behind the head and meeting in a point
        for (const [k, r, v] of [[1, 0.032, TR * 1.1], [0.76, 0.02, TR * 0.85]]) {
          const half = [[0.13, 0.0], [0.24, 0.1], [0.3, 0.24], [0.28, 0.39], [0.19, 0.53], [0.07, 0.65]].map(([x, y]) => [x * k, 0.02 + y * k]), pts = [...half.map(([x, y]) => [-x, y, -0.09]), [0, 0.02 + 0.74 * k, -0.09], ...half.reverse().map(([x, y]) => [x, y, -0.09])];
          g.sweep(pts, r, { sides: 6, v, dye: 'brass', gloss: 1, capA: true, capB: true });
        }
        for (const s of [-1, 1]) for (const [y, w] of [[0.16, 0.24], [0.3, 0.255], [0.43, 0.2]]) g.seg([s * w * 0.72, y, -0.09], [s * w * 1.05, y + 0.01, -0.09], 0.02, 0.024, 5, { v: AR * 1.4, dye: W.ar, gloss: 1, ink: 0.6 });      // struts between them
        g.octa(0.05, { p: [0, 0.63, -0.07], s: [0.8, 1.4, 0.6], v: 2.2, dye: 'iris', ink: 0.4, sm: false });
        break;
      }
      default: break;
    }
  }, hs));

  // ---- things that trail from the head ----
  const hp = (x, y, z) => [HB[0] + x * hs, HB[1] + y * hs, HB[2] + z * hs];
  const tail = (name, pts, rad, v, dye, opts, o = {}) => {            // a swept tail on a chain of n bones
    const n = o.bones ?? 2, joints = [];
    for (let i = 0; i < n; i++) joints.push(pts[Math.round((i * (pts.length - 1)) / n)]);
    const ids = chain(name, o.parent || 'head', joints, opts);
    g.sweep(pts, rad, {
      sides: o.sides ?? 5, v, dye, flat: o.flat, capA: true, capB: true, up: o.up,
      bones: (t) => { const f = t * n, i0 = Math.min(n - 1, Math.floor(f)), u = f - i0; return i0 >= n - 1 ? ids[n - 1] : u < 0.6 ? ids[i0] : [ids[i0], ids[i0 + 1], (u - 0.6) / 0.4]; },
    });
  };
  if (L.helm === 'crest') {
    const pl = L.plume ?? TR, pts = [];
    // the crest's tail falls straight behind the helm, down to the shoulder blades
    pts.push(hp(0, 0.2, -0.235), hp(0, 0.13, -0.3), hp(0, 0.02, -0.34), hp(0, -0.12, -0.355), hp(0, -0.27, -0.35), hp(0, -0.42, -0.335));
    tail('plume', pts, (t) => 0.05 * (1 - t * 0.6), [pl, pl * 0.6], W.pl, { stiff: 46, damp: 6, drag: 0.1, lag: 0.12, minX: -0.25, maxX: 1.3, minZ: -0.7, maxZ: 0.7 }, { flat: [1, 0.5], up: [1, 0, 0] });
  }
  if (L.helm === 'hair') {   // the knot's tail, on springs
    const pts = [hp(0, 0.262, -0.118), hp(0, 0.3, -0.165), hp(0, 0.285, -0.225), hp(0, 0.215, -0.262), hp(0, 0.14, -0.262)];
    tail('hair', pts, (t) => 0.042 * (1 - t * 0.85) * (0.6 + 0.6 * Math.sin(PI * Math.min(1, t + 0.25))) + 0.004, HR, W.hr, { stiff: 40, damp: 5.5, drag: 0.12, lag: 0.13, minX: -0.3, maxX: 1.3, minZ: -0.8, maxZ: 0.8 }, { bones: 2, up: [1, 0, 0] });
  }
  if (L.helm === 'bare' && L.hd === 'braid') {
    const pts = [hp(0, 0.16, -0.11), hp(0, 0.06, -0.165), hp(0, -0.06, -0.175), hp(0, -0.19, -0.16), hp(0, -0.32, -0.135), hp(0, -0.42, -0.12)];
    tail('hair', pts, (t) => (0.044 - 0.014 * t) * (0.86 + 0.24 * Math.abs(Math.sin(t * PI * 5))), HR, W.hr, { stiff: 34, damp: 6, drag: 0.1, lag: 0.12, minX: -0.2, maxX: 1.2, minZ: -0.8, maxZ: 0.8 }, { bones: 3, sides: 7 });
  }
  if (L.sash) {              // a long end of cloth from the knot at the hip, that writes every turn in the air behind
    const o = surf(1.0, PI - 0.75, 0.03), pts = [o, [o[0] - 0.01, o[1] - 0.08, o[2] - 0.12], [o[0] - 0.02, o[1] - 0.19, o[2] - 0.26], [o[0] - 0.02, o[1] - 0.32, o[2] - 0.38], [o[0] - 0.01, o[1] - 0.46, o[2] - 0.48]];
    g.sph(0.05, 7, 5, { p: o, s: [1, 0.8, 0.8], v: CL, dye: W.cl, bone: I.pelvis });
    tail('sash', pts, (t) => 0.062 * (1 - t * 0.45), [CL, CL * 0.75], W.cl, { stiff: 22, damp: 4, drag: 0.16, lag: 0.17, minX: -0.5, maxX: 1.3, minZ: -1, maxZ: 1 }, { parent: 'pelvis', bones: 3, flat: [0.2, 1], up: [0, 1, 0.4], sides: 4 });
  }
  if (L.scarf) for (let k = 0; k < (L.tails || 1); k++) {
    const q = k ? -1.1 : 1, far = L.tails ? 1.35 : 1.1, pts = [hp(-0.07 * q, 0.03, -0.09), hp(-0.1 * q, -0.02, -0.2 * far), hp(-0.12 * q, -0.1, -0.33 * far), hp(-0.12 * q, -0.2, -0.45 * far), hp(-0.1 * q, -0.31, -0.55 * far), hp(-0.08 * q, -0.4, -0.6 * far)];
    tail('scarf' + (k || ''), pts, (t) => 0.05 * (1 - t * 0.6), L.scarf === true ? [CL * 2.2, CL * 1.5] : L.scarf, W.sf, { stiff: 26, damp: 4.5, drag: 0.14, lag: 0.16, minX: -0.6, maxX: 1.2, minZ: -0.9, maxZ: 0.9 }, { parent: 'chest', bones: 3, flat: [0.22, 1], up: [0, 1, 0.4], sides: 4 });
  }

  g.warp((x, y, z, i, o) => { o[0] = x * KX; o[1] = ry(y); o[2] = z * KX; });
  for (const [from, to, c] of rigid) g.warp((x, y, z, i, o) => {             // undo the stretch inside the part, keep its new place
    o[0] = c[0] * KX + (x / KX - c[0]); o[1] = ry(c[1]) + ((y <= HIP * KL ? y / KL : HIP + (y - HIP * KL) / KU) - c[1]); o[2] = c[2] * KX + (z / KX - c[2]);
  }, from, to);
  const table = T.map((r) => [r[0], r[1], r[2] * KX, ry(r[3]), r[4] * KX]); brawn(g, table);
  return { geo: g.build(), table, dangles, inverses: null, am, kx: KX, ky: 1, hip: HIP * KL, top: ry(1.585 + 0.27 * hs) };
}

// ================================================================== the rig
const POSE_KEYS = ['hy', 'lean', 'twist', 'tilt', 'headX', 'headY', 'rSx', 'rSy', 'rSz', 'rEl', 'rWr', 'lSx', 'lSy', 'lSz', 'lEl', 'lWr',
  'rHip', 'rKnee', 'lHip', 'lKnee', 'rHipZ', 'lHipZ', 'tumX', 'tumY', 'pelY', 'pelZ', 'pelX', 'rAnk', 'lAnk', 'flat'];

export function makeHumanoid(lookName, scale = 1) {
  const L = typeof lookName === 'string' ? LOOKS[lookName] : lookName;
  const M = model(L);
  const R = makeBones(M.table, M.inverses);
  M.inverses = R.inverses;
  const J = R.by;

  const root = new THREE.Group();
  const sc = new THREE.Group(); sc.scale.setScalar(scale); root.add(sc);
  const tumble = new THREE.Group(); tumble.position.set(0, M.hip, 0); sc.add(tumble);
  J.pelvis.position.set(0, 0, 0);
  tumble.add(J.pelvis);
  const mesh = skinMesh(M.geo, R);
  sc.add(mesh);
  J.armR.rotation.order = 'YXZ'; J.armL.rotation.order = 'YXZ';
  J.thighR.rotation.order = 'ZXY'; J.thighL.rotation.order = 'ZXY';
  // where a weapon sits in each fist
  const grip = (bone) => { const g = new THREE.Group(); g.position.set(0, -0.062 * M.ky, 0.012 * M.kx); bone.add(g); return g; };
  const hand = grip(J.handR), handL = grip(J.handL);
  const dangles = M.dangles.map((d) => ({ d: new Dangle(d.names.map((n) => J[n]), d.opts), knee: d.opts.knee || 0 }));

  const cur = {}, tgt = {};
  for (const k of POSE_KEYS) cur[k] = tgt[k] = 0;
  cur.flat = tgt.flat = 1;
  const last = new THREE.Vector3(), now = new THREE.Vector3();
  let seeded = false;

  const rig = {
    root, sc, tumble, pelvis: J.pelvis, bones: J, mesh, meshes: [mesh],
    hand, handL, offhand: J.foreL, scale, look: L, height: M.top * scale,
    // animation inputs, set by the owner each frame
    anim: { action: 'idle', u: 0, variant: 0, moving: 0, look: 0, nod: 0, seat: 0.5, kick: 1, phase: 0, armed: false, shield: false, twoHand: false, carry: 'blade', t: Math.random() * 10, snap: false, lookY: 0, speed: 0, pitch: 0.2 },
    held: null, shieldMesh: null, exo: null, boots: null, grow: 1,
    // What its weapon paints in the air: { pal, rag, twin, to (metres from the hand), life }, or null for nothing (core/strokes.js).
    paint: null, stroke: null,
    squash: 0,                 // below zero pressed flat, above it drawn out: a push that springs back by itself
    // off: what goes on the other hand, if it is a pair
    setHeld(m, big = 1, off = null) {
      if (rig.held) hand.remove(rig.held); if (rig.heldL) handL.remove(rig.heldL); rig.heldL = off; if (off) { off.scale.setScalar(big); handL.add(off); }
      rig.big = big; if (m) m.scale.setScalar(big);
      rig.held = m;
      if (m) hand.add(m);
      rig.anim.carry = (m && m.userData.carry) || 'blade';        // how the thing is carried at rest: blade, pole, gun or heavy
    },
    // The power armour closes over them: how many of its three layers still hold (exo.js). 0: none
    setExo(n) {
      if (n && !rig.exo) rig.exo = exoLayers(M.table).map((geo) => { const m = new THREE.SkinnedMesh(geo, MAT.toon); m.castShadow = true; m.userData.sharedGeo = true; m.boundingSphere = mesh.boundingSphere; m.bind(mesh.skeleton, mesh.bindMatrix); sc.add(m); return m; });
      rig.grow = n ? 1.16 : 1;
      if (rig.exo) rig.exo.forEach((m, i) => { m.visible = i < n; });
    },
    // the Spiked Boots over whatever they have on their feet (boots.js)
    setBoots(on) {
      if (on && !rig.boots) { const m = rig.boots = new THREE.SkinnedMesh(bootLayer(M.table), MAT.toon); m.castShadow = true; m.userData.sharedGeo = true; m.boundingSphere = mesh.boundingSphere; m.bind(mesh.skeleton, mesh.bindMatrix); sc.add(m); }
      if (rig.boots) rig.boots.visible = !!on;
    },
    setShield(m) {
      if (rig.shieldMesh) J.foreL.remove(rig.shieldMesh);
      rig.shieldMesh = m;
      if (m) { m.position.set((0.085 * M.am + 0.03) * M.kx, -0.15, 0.02); J.foreL.add(m); }
    },
    update(dt, moveSpeed = 0) {
      const a = rig.anim;
      a.t += dt; a.speed = moveSpeed;
      a.phase += dt * (4.5 + moveSpeed * 1.25) * (a.moving > 0.05 ? a.back ? -1 : 1 : 0);
      computePose(a, tgt, M);
      const snap = a.snap, busy = STROKE[a.action], k = snap ? 1000 : busy ? 62 : 26;          // a blow is quick: the limbs do not swim after it
      for (const key of POSE_KEYS) cur[key] = key === 'tumX' ? tgt[key] : damp(cur[key], tgt[key], k, dt);
      a.snap = false;
      const c = cur, breath = Math.sin(a.t * 1.9) * 0.014;
      const Q = rig.squash; rig.squash = damp(Q, 0, 13, dt); { const S = scale * rig.grow; sc.scale.set(S * (1 - Q * 0.45), S * (1 + Q), S * (1 - Q * 0.45)); }
      const cutting = !!busy && a.u >= busy[0] && a.u <= busy[1];
      if (rig.held) { const L = busy ? 1 + (busy[2] || 0) * Math.sin(clamp01((a.u - busy[0]) / (busy[1] - busy[0])) * PI) : 1; const k = rig.big * (rig.heldL && rig.grow > 1 ? 1.3 : 1); rig.held.scale.set(k, k, k * L); if (rig.heldL) rig.heldL.scale.setScalar(k); }      // the smear: a blade at full speed is longer than it is
      J.pelvis.position.y = c.hy;
      const hip = -(a.hip || 0);          // hips turned from where they look: whoever circles somebody (js/game/shoulder.js)
      J.pelvis.rotation.set(c.pelX, c.pelY + hip, c.pelZ);
      tumble.rotation.x = c.tumX; tumble.position.y = M.hip + c.tumY;
      J.spine.rotation.set(c.lean * 0.45, c.twist * 0.4 - c.pelY * 0.6 - hip * 0.55, c.tilt * 0.5 - c.pelZ * 0.7);
      J.chest.rotation.set(c.lean * 0.55 - breath, c.twist * 0.6 - c.pelY * 0.4 - hip * 0.45, c.tilt * 0.5 - c.pelZ * 0.3);
      J.head.rotation.set(c.headX - c.lean * 0.3 + breath, c.headY - c.twist * 0.45, -c.tilt * 0.5);
      J.armR.rotation.set(c.rSx, c.rSy, c.rSz); J.foreR.rotation.x = -c.rEl; J.handR.rotation.x = c.rWr;
      J.armL.rotation.set(c.lSx, c.lSy, c.lSz); J.foreL.rotation.x = -c.lEl; J.handL.rotation.x = c.lWr;
      J.thighR.rotation.set(c.rHip, 0, c.rHipZ); J.shinR.rotation.x = c.rKnee;
      J.thighL.rotation.set(c.lHip, 0, c.lHipZ); J.shinL.rotation.x = c.lKnee;
      // the feet stay level with the ground unless a pose says otherwise
      J.footR.rotation.x = c.rAnk - (c.rHip + c.rKnee + c.pelX) * c.flat;
      J.footL.rotation.x = c.lAnk - (c.lHip + c.lKnee + c.pelX) * c.flat;
      J.footR.rotation.z = -c.rHipZ * c.flat; J.footL.rotation.z = -c.lHipZ * c.flat;
      // cloth and plumes trail behind the body's own movement through the world
      if (dangles.length) {
        root.getWorldPosition(now);
        let vx = 0, vy = 0, vz = 0;
        if (seeded && dt > 0) { vx = (now.x - last.x) / dt; vy = (now.y - last.y) / dt; vz = (now.z - last.z) / dt; }
        const sp = Math.hypot(vx, vy, vz);
        if (sp > 40) { vx = vy = vz = 0; }                       // a teleport, not a movement
        last.copy(now); seeded = true;
        const lift = Math.max(0, -Math.min(c.rHip, c.lHip)) * 0.75;          // a knee coming up lifts the cloth in front of it
        const back = Math.max(0, Math.max(c.rHip, c.lHip)) * 0.5;
        for (const D of dangles) {
          if (snap) D.d.reset();
          D.d.update(dt, vx, vy, vz, D.knee > 0 ? -lift : D.knee < 0 ? back : 0);
        }
      }
    },
    // Once the figure stands where it stands: let the blade paint while it is cutting.
    brush() {
      const a = rig.anim, W = STROKE[a.action], P = rig.paint, on = P && W && a.u >= W[0] && a.u <= W[1] && (rig.held || W[3]);
      if (on && !rig.stroke) rig.stroke = Strokes.start(hand, W[3] ? { ...P, from: -0.1, to: 0.5 } : P);
      else if (!on && rig.stroke) { rig.stroke.end(); rig.stroke = null; }
    },
    // world position of the weapon hand (for muzzle flashes, thrown items)
    handPos(out) { return hand.getWorldPosition(out); },
  };
  return rig;
}

// windup fraction of each attack animation: owners map their telegraph onto [0, W]
export const WINDUP = { blow: 0.5, slash: 0.28, chop: 0.4, stab: 0.3, punch: 0.25, throw: 0.45, slam: 0.5, kick: 0.3 };
// While the edge is moving: from and to (shares of the whole animation), how much longer the weapon is drawn at full speed,
// and whether a bare hand paints too.
const STROKE = {
  slash: [0.27, 0.6, 0.3], chop: [0.38, 0.64, 0.3], slam: [0.4, 0.64, 0.25], stab: [0.24, 0.46, 0.35], punch: [2, 2, 0], xChop: [0.31, 0.5, 0.35], xThrust: [0.32, 0.46, 0.4], xUpper: [0.32, 0.5, 0, true],
  dCut: [0.38, 0.72, 0.3], dChop: [0.38, 0.72, 0.3], dStab: [0.4, 0.7, 0.4], dFists: [0.4, 0.7, 0, true], slideCut: [0.08, 0.66, 0.2], slideReap: [0.04, 0.9, 0.15], throw: [2, 2, 0], shoot: [2, 2, 0], airShot: [2, 2, 0],
};
const out3 = (x) => 1 - (1 - x) ** 3, out5 = (x) => 1 - (1 - x) ** 5;      // off like a shot, then easing
const seg = (u, a, b) => clamp01((u - a) / (b - a));
// turn the wrist so that what is held points at world pitch A: 0 level ahead, +PI/2 straight down, -PI/2 straight up
const point = (P, A) => { P.rWr = A - P.lean - P.rSx + P.rEl; };
const KNEEL = 0.51;                      // how far the hips drop when one knee is on the ground
// down on the right knee, the left foot planted ahead
function kneel(P, k = 1) {
  P.hy = lerp(P.hy, -KNEEL, k); P.pelY = 0; P.pelZ = 0; P.twist = 0; P.tilt = 0;
  P.rHip = lerp(P.rHip, 0.04, k); P.rKnee = lerp(P.rKnee, 1.5, k); P.rHipZ = -0.1; P.rAnk = 1.15 * k;
  P.lHip = lerp(P.lHip, -1.6, k); P.lKnee = lerp(P.lKnee, 1.6, k); P.lHipZ = 0.2;
}

function computePose(a, P, M) {
  const m = a.moving, t = a.t, ph = a.phase, s = Math.sin(ph), c = Math.cos(ph);
  const run = clamp01((a.speed - 3.4) / 3), still = 1 - m;
  // ---- locomotion base ----
  const stride = (0.66 + 0.26 * run) * m;
  P.hy = -Math.abs(s) * (0.045 + 0.03 * run) * m + Math.sin(t * 1.9) * 0.006 * still - 0.02 * still;
  P.lean = (0.1 + 0.14 * run) * m + 0.04 * still; P.twist = s * 0.16 * m; P.tilt = 0; P.headX = -0.06 * m; P.headY = a.lookY * 0.7;
  P.pelX = 0; P.pelY = -s * 0.13 * m + 0.26 * still; P.pelZ = c * 0.045 * m;
  // at rest: a fighter's stance, left foot forward, weight sunk a little into the knees
  P.rHip = -s * stride + 0.16 * still; P.lHip = s * stride - 0.22 * still;
  P.rKnee = (0.55 - 0.55 * Math.cos(ph - 0.9)) * (1.2 + 0.35 * run) * m + 0.07 + 0.1 * still;
  P.lKnee = (0.55 - 0.55 * Math.cos(ph + PI - 0.9)) * (1.2 + 0.35 * run) * m + 0.07 + 0.2 * still;
  P.rHipZ = -0.05 - 0.05 * still; P.lHipZ = 0.05 + 0.05 * still;
  // toes: pushed down as the leg trails, lifted as it reaches for the ground
  P.rAnk = (Math.max(0, -s) * 0.55 - Math.max(0, s) * 0.12) * m; P.lAnk = (Math.max(0, s) * 0.55 - Math.max(0, -s) * 0.12) * m; P.flat = 1;
  P.tumX = 0; P.tumY = 0;
  P.rSz = -0.1; P.lSz = 0.1; P.lWr = 0; P.rSy = 0; P.lSy = 0;
  const sway = s * 0.26 * m;
  if (a.armed) {
    switch (a.carry) {
      case 'pole':       // a spear: grounded upright at rest, levelled on the move
        P.rSx = -0.5 - sway; P.rEl = 1.25 - 0.25 * m; P.rWr = 0.12 + 1.05 * m; P.rSy = -0.3 * still; break;
      case 'flask':      // held in both hands, as far from the face as it will go
        P.rSx = -1.0 - sway * 0.15; P.rEl = 0.7; P.rSy = 0.34; P.rWr = 0.1; P.lSx = -1.0 - sway * 0.15; P.lEl = 0.7; P.lSy = -0.7; break;
      case 'staff':      // upright at all times, like a candle in a procession
        P.rSx = -0.62 - sway * 0.2; P.rEl = 1.2; P.rSy = -0.34; P.rSz = -0.16; point(P, -1.46); break;
      case 'gun':        // low ready
        P.rSx = -0.3 - sway; P.rEl = 0.85; P.rWr = 1.25; P.rSy = 0.12; break;
      case 'heavy':      // shouldered: the haft leans back over the right shoulder, the head behind it
        P.rSx = -0.85 - sway * 0.5; P.rEl = 1.7; P.rWr = 0.42; P.rSy = -0.42; P.rSz = -0.2; break;
      default:           // a blade: raised at the side, point up, clear of the body
        P.rSx = -0.4 - sway; P.rEl = 1.25; P.rWr = 0.5 + 0.12 * m; P.rSy = -0.45 * still - 0.2 * m; break;
    }
  } else { P.rSx = s * 0.75 * m + 0.05 - 0.45 * still; P.rEl = 0.3 + 0.65 * m + 1.35 * still; P.rWr = 0; P.rSy = 0.25 * still; }
  if (a.shield) { P.lSx = -0.75; P.lEl = 1.3; P.lSy = 0.5; }
  else if (a.twoHand) { P.lSx = -0.5 - sway; P.lEl = 1.3; P.lSy = -0.6; }
  else if (a.armed) { P.lSx = -s * 0.6 * m - 0.42 * still; P.lEl = 0.35 + 0.6 * m + 1.15 * still; P.lSy = -0.25 * still; }     // off hand up, guarding
  else { P.lSx = -s * 0.75 * m + 0.05 - 0.6 * still; P.lEl = 0.3 + 0.65 * m + 1.3 * still; P.lSy = -0.3 * still; }

  const u = a.u, dir = a.variant < 0 ? -1 : 1;
  switch (a.action) {
    case 'slash': {
      // wound up from the hips; loosed in a sixth of a second; carried on past the mark by its own weight; gathered in again.
      // The forehand comes down from the shoulder, the backhand climbs from the knee.
      const w = out3(seg(u, 0, 0.27)), st = out3(seg(u, 0.27, 0.52)), on = smooth(seg(u, 0.5, 0.74)), rec = smooth(seg(u, 0.74, 1)), step = st * (1 - rec);
      let yaw = lerp(-0.3, -1.85, w); yaw = lerp(yaw, 1.3, st) + 0.22 * on; yaw = lerp(yaw, 0.2, rec);
      const high = dir > 0 ? lerp(-2.05, -1.15, st) : lerp(-1.0, -1.85, st);
      P.rSx = lerp(high, -1.1, rec); P.rSy = yaw * dir; P.rEl = lerp(lerp(0.9, 0.55, w), 0.06, st) + 0.6 * rec;
      P.twist = yaw * 0.52 * dir; P.pelY = yaw * 0.3 * dir; P.lean = lerp(-0.06 * w, 0.34, st) * (1 - 0.6 * rec); P.tilt = dir * lerp(0.2 * w, -0.24, st) * (1 - rec);
      point(P, lerp(lerp(-0.5 * dir, 0.18 * dir, st), 0.1, rec));
      P.lSx = lerp(-0.7 * w, 0.75, st) * (1 - 0.5 * rec); P.lEl = lerp(0.9, 0.35, st); P.lSz = 0.2 + 0.5 * step; P.lSy = 0;
      if (a.twoHand) { P.lSx = P.rSx + 0.1; P.lSy = yaw * dir - 0.6; P.lEl = 0.5; P.lSz = 0.1; }
      if (a.shield) { P.lSx = -0.35; P.lEl = 1.1; P.lSz = 0.35; }
      // the weight goes back on the rear leg, then all of it onto the leading one, thrown out into the cut
      P.hy -= 0.08 * w * (1 - st) + 0.15 * step; P.rKnee += 0.4 * w * (1 - st) + 0.12 * step; P.lKnee += 0.2 * w * (1 - st) + 0.62 * step;
      P.lHip -= 0.15 * w * (1 - st) + 0.66 * step; P.rHip += 0.5 * step; P.rAnk += 0.5 * step; P.headY = -P.twist * 0.25;
      break;
    }
    case 'chop': case 'slam': {
      // swung up and back with the whole spine, off the toes, off the ground; then driven down through the knees
      const w = out3(seg(u, 0, 0.4)), st = out3(seg(u, 0.4, 0.53)), rec = smooth(seg(u, 0.8, 1)), in_ = st * (1 - rec), up = w * (1 - st);
      let sx = lerp(-0.6, -3.15, w); sx = lerp(sx, -0.78, st); sx = lerp(sx, -0.55, rec);
      P.rSx = sx; P.rEl = lerp(lerp(0.9, 0.75, w), 0.05, st) + 0.5 * rec; P.rSy = 0.15;
      P.lean = lerp(lerp(lerp(0, -0.46, w), 0.8, st), 0.1, rec); P.twist = lerp(-0.35 * w, 0.2, st) * (1 - rec); P.pelY = 0; P.pelZ = 0;
      if (a.twoHand || a.action === 'slam') { P.lSx = sx; P.lEl = P.rEl; P.lSy = -0.38; P.rSy = 0.33; } else { P.lSx = lerp(-1.6 * w, 0.8, st) * (1 - rec); P.lSz = 0.2 + 0.4 * in_; P.lEl = 0.4; }
      point(P, lerp(lerp(lerp(-1.1, -2.6, w), 0.62, st), 0.4, rec));
      P.tumY = 0.16 * Math.sin(clamp01(seg(u, 0.22, 0.47)) * PI);
      P.hy -= in_ * 0.3; P.rKnee += in_ * 0.95 + up * 0.5; P.lKnee += in_ * 1.0 + up * 0.15; P.rHip += -in_ * 0.35 + up * 0.35; P.lHip -= in_ * 0.95 + up * 0.35; P.rAnk += 0.5 * up + 0.35 * in_; P.lAnk += 0.35 * up;
      P.headX = lerp(-0.3 * w, 0.15, st);
      break;
    }
    case 'stab': case 'punch': {
      const left = a.action === 'punch' && a.variant === 1;
      const w = out3(seg(u, 0, 0.26)), st = out5(seg(u, 0.26, 0.42)), rec = smooth(seg(u, 0.6, 1)), step = st * (1 - rec), stab = a.action === 'stab';
      let sx = lerp(-0.5, stab ? 0.25 : -0.55, w); sx = lerp(sx, -1.68, st); sx = lerp(sx, -0.6, rec);
      let el = lerp(1.2, stab ? 1.9 : 2.25, w); el = lerp(el, 0.0, st); el = lerp(el, 1.2, rec);
      const tw = (lerp(lerp(0, -0.85, w), 0.8, st)) * (1 - rec);
      if (left) { P.lSx = sx; P.lEl = el; P.lSy = tw * 0.75; P.twist = -tw; P.rSx = -0.7; P.rEl = 2.0; P.rSy = 0.3; P.pelY = -tw * 0.45; }
      else { P.rSx = sx; P.rEl = el; P.rSy = -tw * 0.75; P.twist = tw; P.pelY = tw * 0.45; if (stab) point(P, lerp(0.35 * w, 0.06, st)); else P.rWr = 0.1; if (!a.shield) { P.lSx = lerp(-0.7, stab ? 0.6 : -0.7, step); P.lEl = lerp(2.0, stab ? 0.5 : 2.0, step); P.lSy = -0.3 * (1 - step); P.lSz = 0.15 + (stab ? 0.4 : 0) * step; } }
      P.lean = lerp(0.1 + 0.06 * w, 0.44, step); P.tilt = (left ? 1 : -1) * 0.12 * step;
      // all of it behind the arm: a long step in, the back leg stretched to the toes
      P.lHip -= 0.72 * step; P.lKnee += 0.6 * step; P.rHip += 0.6 * step; P.rKnee += 0.35 * w * (1 - st); P.rAnk += 0.6 * step; P.hy -= 0.05 * w * (1 - st) + 0.15 * step;
      break;
    }
    case 'throw': {
      const w = smooth(seg(u, 0, 0.45)), st = out3(seg(u, 0.45, 0.6)), rec = smooth(seg(u, 0.78, 1));
      let sx = lerp(-0.6, -2.75, w); sx = lerp(sx, -1.0, st); sx = lerp(sx, -0.3, rec);
      P.rSx = sx; P.rEl = lerp(lerp(0.8, 1.5, w), 0.1, st); P.rWr = 1.35;
      P.twist = lerp(lerp(lerp(0, -0.95, w), 0.75, st), 0, rec); P.lean = lerp(lerp(lerp(0, -0.36, w), 0.62, st), 0.05, rec);
      P.pelY = P.twist * 0.3;
      P.lSx = lerp(-0.4, -1.3, w) * (1 - st); P.lEl = 0.4; P.lSy = 0;
      if (a.carry === 'pole') {        // a spear is drawn back over the shoulder with its point on the mark all the way
        P.rSx = lerp(lerp(lerp(-0.6, -2.4, w), -1.0, st), -0.3, rec); P.rEl = lerp(lerp(0.8, 1.35, w), 0.1, st);
        P.rSy = -P.twist; P.rWr = lerp(-0.1, 0.06, st) - P.lean - P.rSx + P.rEl;
      }
      // the front leg comes up as the arm goes back, and the throw is a stride
      const step = st * (1 - rec), up = w * (1 - st);
      P.lHip -= 0.75 * step + 0.65 * up; P.lKnee += 0.6 * step + 0.7 * up; P.rHip += 0.6 * step - 0.1 * up; P.rKnee += 0.35 * up; P.rAnk += 0.6 * step; P.hy -= 0.13 * step + 0.04 * up;
      break;
    }
    case 'shoot': case 'aim': {
      // side on, one leg back to take it; the kick runs up the arm into the shoulder and rocks the whole body
      const k0 = a.action === 'shoot' ? (1 - clamp01(u * 2.2)) ** 2 : 0, big = a.heavy ? 1.7 : 1, kick = k0 * 0.42 * big;
      P.rSx = -1.5 - kick; P.rSy = 0.3; P.rEl = 0.04 + k0 * 0.5 * big; P.rWr = PI / 2 + kick - k0 * 0.2;
      P.lSx = a.heavy ? -1.25 : 0.25; P.lSy = a.heavy ? -0.45 : 0; P.lEl = a.heavy ? 0.7 : 0.5; P.lSz = a.heavy ? 0.1 : 0.45;
      P.lean = 0.1 - kick * 0.65; P.twist = -0.3 - kick * 0.35; P.pelY = -0.15; P.headY = 0.12; P.headX = -0.04;
      P.lHip -= 0.3; P.lKnee += 0.35; P.rHip += 0.3 + kick * 0.2; P.rKnee += 0.1; P.hy -= 0.07 + 0.05 * k0;
      break;
    }
    case 'block':
      P.lSx = -1.3; P.lEl = 1.2; P.lSy = 0.9; P.lean = 0.2; P.hy -= 0.08; P.rKnee += 0.2; P.lKnee += 0.2;
      break;
    // Behind the guard (game/guard.js): side on, sunk into the knees, whatever is in the hand held across the body. a.jolt: a blow has
    // just landed on it. `step`: the same, thrown to one side: a.stepX to the right, a.stepZ forward
    case 'guard': case 'step': {
      const j = Math.min(1.3, a.jolt || 0), st = a.action === 'step' ? Math.sin(clamp01(u) * PI) : 0;
      P.pelY = 0.3; P.pelZ = 0; P.headY = -0.1; P.headX = 0.02 + 0.12 * j; P.lean = 0.2 - 0.3 * j + 0.2 * st * (a.stepZ || 0); P.tilt = -0.3 * st * (a.stepX || 0); P.twist = -0.22;
      P.hy -= 0.11 + 0.05 * j + 0.13 * st; P.rKnee += 0.28 + 0.4 * st; P.lKnee += 0.34 + 0.4 * st; P.lHip -= 0.3 + 0.1 * j; P.rHip += 0.06; P.rHipZ -= 0.1 + 0.25 * st; P.lHipZ += 0.1 + 0.25 * st;
      const back = 0.28 * j;                                       // driven back towards the chest
      if (!a.armed) { P.rSx = -1.5 + back; P.rEl = 1.95; P.rSy = 0.34; P.rSz = 0; P.rWr = 0; P.lSx = -1.42 + back; P.lEl = 2.0; P.lSy = -0.34; P.lSz = 0; break; }
      switch (a.carry) {
        case 'pole': P.rSx = -0.95 + back; P.rEl = 0.95; P.rSy = 0.15; P.rSz = 0.5; P.rWr = 1.15; P.lSx = -1.25 + back; P.lEl = 0.7; P.lSy = -0.5; P.lSz = 0; break;
        case 'heavy': P.rSx = -1.12 + back; P.rEl = 0.9; P.rSy = 0.42; P.rSz = 0.4; point(P, -0.75); P.lSx = -1.35 + back; P.lEl = 0.75; P.lSy = -0.5; P.lSz = 0; break;
        case 'gun': P.rSx = -1.05 + back; P.rEl = 1.3; P.rSy = 0.62; P.rSz = 0.2; point(P, -1.05); P.lSx = -1.2 + back; P.lEl = 1.2; P.lSy = -0.55; P.lSz = 0; break;
        default: P.rSx = -1.18 + back; P.rEl = 1.1; P.rSy = 0.5; P.rSz = 0.55; point(P, -1.22); P.lSx = -1.15 + back; P.lEl = 1.35; P.lSy = -0.42; P.lSz = 0; break;
      }
      break;
    }
    case 'roll': {
      P.tumX = u * PI * 2; P.tumY = -0.4 * Math.sin(clamp01(u) * PI);
      P.hy = 0; P.lean = 1.0; P.headX = 0.6; P.headY = 0; P.pelY = 0; P.pelZ = 0; P.twist = 0;
      P.rHip = P.lHip = -1.9; P.rKnee = P.lKnee = 2.25; P.rHipZ = -0.08; P.lHipZ = 0.08;
      P.rSx = P.lSx = -1.2; P.rEl = P.lEl = 2.0; P.rWr = 0.3; P.lSy = 0; P.rSy = 0;
      P.flat = 0; P.rAnk = P.lAnk = 0.5;
      break;
    }
    case 'jump': {
      // u = -1 (rising) .. 1 (falling)
      const up = clamp01(-u), dn = clamp01(u);
      P.rHip = -0.9 * up - 0.25; P.lHip = -0.2 + 0.35 * up; P.rKnee = 1.3 * up + 0.3; P.lKnee = 0.5 + 0.5 * up;
      P.lean = 0.12 - dn * 0.1; P.pelY = 0; P.hy = 0;
      P.lSx = -0.6 - 1.6 * dn; P.lSz = 0.5 + dn * 0.5; P.lEl = 0.3; P.lSy = 0;
      if (!a.armed) { P.rSx = -0.6 - 1.6 * dn; P.rSz = -0.5 - dn * 0.5; P.rEl = 0.3; P.rSy = 0; }
      P.flat = 0; P.rAnk = P.lAnk = 0.55;
      break;
    }
    // ---- from a jump. u: 0 to 0.4 gathering at the top, 0.4 to 0.6 coming down, 0.6 to 1 the landing ----
    case 'dFists': case 'dCut': case 'dStab': case 'dChop': {
      const w = smooth(seg(u, 0, 0.34)), st = smooth(seg(u, 0.56, 0.66)), rec = smooth(seg(u, 0.86, 1)), air = 1 - st, kind = a.action;
      P.pelY = 0; P.pelZ = 0; P.tilt = 0; P.headY = 0;
      if (kind === 'dStab') {          // folded up over the point, both hands behind it: a needle, dropped
        P.lean = lerp(0.3 * w, 0.5, st); P.headX = lerp(0.3, 0.1, st); P.twist = 0;
        P.rHip = -1.5 * w * air; P.lHip = -1.25 * w * air; P.rKnee = 2.0 * w * air; P.lKnee = 2.1 * w * air;
        P.rSx = lerp(lerp(-0.6, -2.0, w), -0.95, st); P.rEl = lerp(lerp(1, 0.75, w), 0.12, st); P.rSy = 0.32; P.lSy = -0.4; P.lSx = P.rSx; P.lEl = P.rEl;
        point(P, lerp(0.4, 1.5, w));
      } else if (kind === 'dCut') {    // arched back, the blade behind the head; then all of it comes over at once
        P.lean = lerp(-0.5 * w, 0.62, st); P.headX = lerp(0.3 * w, -0.1, st); P.twist = lerp(-0.7 * w, 0.6, st);
        P.rHip = lerp(0.5, 0, st) * w; P.lHip = -0.95 * w * air; P.rKnee = 1.75 * w * air; P.lKnee = 1.25 * w * air;
        P.rSx = lerp(lerp(-0.8, -3.0, w), -0.85, st); P.rEl = lerp(lerp(1, 0.8, w), 0.06, st); P.rSy = lerp(0.2, -0.15, st);
        point(P, lerp(lerp(-1, -2.5, w), 0.42, st));
        P.lSx = lerp(-1.5 * w, 0.75, st); P.lSz = 0.25 + 0.55 * w; P.lEl = 0.35; P.lSy = 0;
      } else {                         // both hands high: a hammer, or an axe hung down the back
        const bare = kind === 'dFists';
        P.lean = lerp(-0.42 * w, bare ? 1.0 : 0.78, st); P.headX = lerp(0.25 * w, -0.3, st); P.twist = 0;
        P.rHip = 0.2 * w * air; P.lHip = -0.5 * w * air; P.rKnee = 1.8 * w * air; P.lKnee = 1.7 * w * air;
        P.rSx = lerp(lerp(-0.8, -3.0, w), bare ? -1.05 : -0.95, st); P.rEl = lerp(lerp(1, 0.55, w), 0.05, st); P.rSy = 0.33; P.lSx = P.rSx; P.lEl = P.rEl; P.lSy = -0.42;
        if (!bare) point(P, lerp(lerp(-1.2, -2.5, w), 0.62, st));
      }
      P.hy = 0; P.flat = st; P.rAnk = P.lAnk = 0.6 * air;
      if (st > 0) { const l = P.lean, tw = P.twist; kneel(P, st * (1 - rec * 0.7)); P.lean = lerp(l, 0.12, rec); P.twist = tw * (1 - rec); }
      break;
    }
    // Firing or throwing down from the air. a.pitch: how far below level the mark is
    case 'airShot': case 'airThrow': {
      const shot = a.action === 'airShot', kick = shot ? (1 - clamp01(u * 2.5)) * 0.3 : 0;
      P.pelY = 0; P.hy = 0; P.twist = 0; P.headY = 0; P.headX = 0.25; P.flat = 0; P.rAnk = P.lAnk = 0.6;
      P.rHip = 0.25; P.rKnee = 1.5; P.lHip = -1.35; P.lKnee = 1.7; P.rHipZ = -0.18; P.lHipZ = 0.2;
      P.lSx = -0.5; P.lSz = 1.15; P.lEl = 0.35; P.lSy = 0;
      if (shot) {
        P.lean = 0.42 - kick * 0.4; P.rSy = 0.1; P.rEl = 0.06; P.rSx = -PI / 2 + a.pitch - P.lean - kick; P.rWr = a.pitch - P.lean - P.rSx + P.rEl - kick;
      } else {
        const w = smooth(seg(u, 0, 0.45)), st = smooth(seg(u, 0.48, 0.64));
        P.twist = lerp(-0.75 * w, 0.6, st); P.lean = lerp(-0.4 * w, 0.75, st);
        P.rSx = lerp(lerp(-0.7, -2.6, w), -0.95, st); P.rEl = lerp(lerp(0.9, 1.35, w), 0.08, st); P.rSy = -P.twist * 0.8;
        P.rWr = lerp(0.1, a.pitch, w) - P.lean - P.rSx + P.rEl;
        P.rHip = lerp(0.25, 0.65, w); P.lSx = lerp(-0.5, -1.7, w * (1 - st));
      }
      break;
    }
    // ---- out of a roll, along the ground ----
    case 'slideKick': case 'slideCut': case 'slideShot': case 'slideThrow': {
      const k = smooth(seg(u, 0, 0.14)) * (1 - smooth(seg(u, 0.88, 1))), act = a.action;
      if (act === 'slideShot' && a.variant < 0) {      // carried backwards, still facing them: one knee down, the other leg thrown out to brake
        kneel(P, k);
        P.lHip = lerp(P.lHip, -1.42, k); P.lKnee = lerp(P.lKnee, 0.42, k); P.lHipZ = 0.38; P.rHipZ = -0.3; P.hy -= 0.08 * k;
        const kick = (1 - clamp01(a.kick * 2.5)) * 0.3;
        P.lean = 0.42 - kick * 0.4; P.rSx = -PI / 2 - P.lean - kick; P.rEl = 0.06; P.rSy = 0.08; P.rWr = -P.lean - P.rSx + P.rEl - kick;
        P.lSx = 0.35; P.lSz = 0.75; P.lEl = 0.15; P.lSy = 0; P.headX = 0; P.headY = 0;
        break;
      }
      const tum = -0.92 * k;                            // on the hip, feet first, one leg out and the other folded under
      P.tumX = tum; P.tumY = -(M.hip - 0.31) * k; P.hy = 0; P.pelY = 0; P.pelZ = 0; P.twist = 0; P.tilt = 0; P.headY = 0;
      P.lean = 0.5 * k; P.headX = 0.42 * k;
      P.lHip = lerp(P.lHip, -0.58, k); P.lKnee = lerp(P.lKnee, 0.08, k); P.lHipZ = 0.1; P.rHip = lerp(P.rHip, -0.95, k); P.rKnee = lerp(P.rKnee, 2.05, k); P.rHipZ = -0.55 * k;
      P.flat = 1 - k; P.lAnk = -0.15 * k; P.rAnk = 0.5 * k;
      P.lSx = 0.5; P.lSz = 0.7; P.lEl = 0.12; P.lSy = 0;                          // a hand trailing in the sand
      const aim = (A) => { P.rWr = A - P.lean - P.rSx + P.rEl - tum; };
      if (act === 'slideKick') { P.rSx = -1.1; P.rEl = 1.9; P.rSy = 0; P.lHip = -0.72 * k; P.lAnk = -0.4; }
      else if (act === 'slideCut') {
        const c = smooth(seg(u, 0.1, 0.55)), yaw = lerp(1.35, -1.5, c) * dir;
        P.rSx = -1.12; P.rSy = yaw; P.rEl = 0.12; aim(0.12); P.twist = yaw * 0.35;
      } else if (act === 'slideShot') {
        const kick = (1 - clamp01(a.kick * 2.5)) * 0.3;
        P.rSx = -PI / 2 - P.lean - tum - kick; P.rEl = 0.05; P.rSy = 0.05; aim(-kick);
      } else {
        const c = smooth(seg(u, 0.18, 0.4));
        P.twist = lerp(-0.8, 0.45, c); P.rSx = lerp(-1.9, -1.15, c); P.rEl = lerp(1.7, 0.08, c); P.rSy = -P.twist * 0.7; aim(0);
      }
      break;
    }
    case 'slideReap':       // low and wide, the axe held out at the full length of the arms: the owner turns the whole figure
      P.hy = -0.5; P.pelY = 0; P.lean = 0.5; P.twist = 0; P.headX = -0.3; P.headY = 0;
      P.rHip = -1.25; P.rKnee = 1.75; P.rHipZ = -0.35; P.lHip = -0.25; P.lKnee = 0.5; P.lHipZ = 0.95;
      P.rSx = -1.35; P.rSy = -0.95; P.rEl = 0.06; P.lSx = -1.3; P.lSy = -1.3; P.lEl = 0.5; point(P, 0.05);
      break;
    // Somebody full of dust. Nothing in this walk agrees with anything else: one leg is stiff and the other gives way, the arms hang from
    // the wrists, and the head lies on one shoulder, with its face to the ceiling. variant: which side
    case 'stray': case 'clutch': {
      const v = a.variant < 0 ? -1 : 1, w = Math.sin(t * 0.83 + v), q = Math.sin(t * 1.7 + v * 2), reach = a.action === 'clutch' ? 1 : 0;
      P.lean = 0.26 + 0.07 * w + 0.22 * reach; P.tilt = v * (0.24 + 0.1 * q) * (1 - 0.5 * reach) + 0.14 * s * m; P.twist = (v * 0.3 + 0.12 * w) * (1 - reach) + s * 0.1 * m; P.headX = -0.6 + 0.1 * q + 0.3 * reach; P.headY = v * 0.42 + 0.2 * w;
      const stiff = v > 0 ? 'r' : 'l', soft = v > 0 ? 'l' : 'r'; P[stiff + 'Hip'] *= 0.55; P[stiff + 'Knee'] = 0.1 + 0.12 * P[stiff + 'Knee']; P[stiff + 'HipZ'] *= 3.2; P[soft + 'Knee'] = P[soft + 'Knee'] * 1.15 + 0.34; P[soft + 'Hip'] -= 0.24; P[stiff + 'Ank'] = 0.42 * m; P.hy -= 0.075 + 0.05 * Math.max(0, v * s) * m; P.pelZ = v * 0.1 + c * 0.1 * m;
      const up = lerp(-1.34, -1.6, reach), low = lerp(-0.34, -1.5, reach); P.rSx = (v > 0 ? up : low) + 0.1 * q; P.lSx = (v > 0 ? low : up) - 0.12 * w; P.rEl = v > 0 ? 0.42 : 0.16; P.lEl = v > 0 ? 0.16 : 0.42; P.rEl += 0.2 * reach; P.lEl += 0.2 * reach; P.rWr = 0.85 - 0.5 * reach; P.lWr = 0.95 - 0.5 * reach; P.rSy = 0.12 + 0.2 * reach; P.lSy = -0.12 - 0.2 * reach; P.rSz = -0.22 + 0.1 * reach; P.lSz = 0.28 - 0.1 * reach;
      break;
    }
    case 'hit':
      P.lean = -0.4; P.headX = -0.4; P.rSx = 0.4; P.lSx = 0.4; P.rSz = -0.7; P.lSz = 0.7; P.rEl = 0.5; P.lEl = 0.5; P.hy -= 0.06; P.lSy = 0; P.rSy = 0;
      P.rKnee += 0.25; P.lKnee += 0.15;
      break;
    case 'stun':
      P.lean = 0.42; P.tilt = Math.sin(t * 5) * 0.16; P.headX = 0.5; P.headY = Math.sin(t * 3) * 0.5;
      P.rSx = P.lSx = 0.15; P.rEl = P.lEl = 0.3; P.rKnee = P.lKnee = 0.5; P.hy = -0.12; P.rWr = 0.1; P.lSy = 0; P.rSy = 0;
      P.rHip = P.lHip = -0.25; P.pelY = 0;
      break;
    case 'dead': {
      const k = 1 - (1 - clamp01(u * 1.6)) ** 2;
      P.tumX = -(PI / 2) * k * (a.variant < 0 ? -1 : 1); P.tumY = -(M.hip - 0.17) * k; P.hy = 0; P.pelY = 0; P.pelZ = 0; P.lean = -0.05 * k; P.twist = 0.2 * k;
      P.rSx = P.lSx = -0.4; P.rSz = -1.1 * k; P.lSz = 1.1 * k; P.rEl = P.lEl = 0.3; P.lSy = 0; P.rSy = 0;
      P.rHip = -0.2; P.rKnee = 0.5 * k; P.headX = -0.3;
      if (a.variant < 0) { P.lHip = 0.25; P.lKnee = 0.2; P.rSx = 0; } else { P.lHip = -0.12; P.lKnee = 0.3; }          // on the face, or on the back: nothing sinks into the floor
      P.rHipZ = -0.2 * k; P.lHipZ = 0.26 * k;
      P.flat = 1 - k; P.rAnk = P.lAnk = (a.variant < 0 ? 1.2 : 0.5) * k;                                                // (on the face the feet lie stretched, not on their toes)
      point(P, lerp(-0.75, -1.5, k));            // what they held falls flat beside them
      break;
    }
    case 'ride':
      P.rHip = P.lHip = -1.35; P.rKnee = P.lKnee = 1.5; P.rHipZ = -0.75; P.lHipZ = 0.75; P.lean = 0.1; P.pelY = 0;
      P.hy = HIP - M.hip;                        // seats are measured for a rider of unstretched build
      P.flat = 0; P.rAnk = P.lAnk = 0.3;
      if (!a.armed) { P.rSx = -0.7; P.rEl = 0.9; P.rSy = 0; }
      P.lSx = -0.8; P.lEl = 0.8; P.lSy = -0.2;
      break;
    case 'perch':          // crouched on a back too thin to sit astride
      P.rHip = -1.5; P.lHip = -1.3; P.rKnee = 1.8; P.lKnee = 1.65; P.rHipZ = -0.5; P.lHipZ = 0.5; P.lean = 0.3 + Math.sin(t * 3) * 0.03; P.pelY = 0; P.headX = -0.24;
      P.hy = HIP - M.hip; P.flat = 0; P.rAnk = P.lAnk = 0.12;
      if (!a.armed) { P.rSx = -1.0; P.rEl = 0.6; P.rSy = 0; }
      P.lSx = -1.15; P.lEl = 0.5; P.lSy = -0.15;
      break;
    case 'behold': {       // before the Eye: at their full height, arms hanging clear of the body, the weapon low, the face turned up
      const br = Math.sin(t * 1.5);
      P.rHip = 0.02; P.lHip = -0.26; P.rKnee = 0.02; P.lKnee = 0.42; P.rHipZ = -0.1; P.lHipZ = 0.26; P.hy = -0.02; P.pelY = 0.12; P.pelZ = -0.07; P.tilt = 0.07; P.twist = -0.1; P.lean = -0.05; P.headX = -0.5 + br * 0.02; P.headY = 0;
      P.rSx = -0.12 + br * 0.015; P.rSz = -0.42; P.rSy = 0; P.rEl = 0.24; P.lSx = 0.02 + br * 0.015; P.lSz = 0.36; P.lSy = 0; P.lEl = 0.3; P.lWr = 0.2;
      if (a.carry === 'pole') { P.rSx = -0.25; P.rEl = 1.25; P.rSz = 0.2; P.rSy = -1.0; point(P, -1.5); } else point(P, a.carry === 'gun' ? 1.3 : 1.12);
      if (!a.armed) P.rWr = 0.15;
      if (a.ease) { P.headX = 0.02 + br * 0.02; P.lean = 0.02; P.rSx = -0.04; P.rSz = -0.24; P.lSz = 0.22; }          // not before the Eye: merely standing about
      break;
    }
    // ---- at rest, under the arena (game/rest.js). a.seat: how high what they sit on is, over the ground at their feet ----
    case 'sit': case 'sup': case 'whet': case 'tell': {
      const hip = a.seat + 0.13, th = Math.acos(clamp((hip - 0.47) / 0.417, -0.94, 0.9)), br = Math.sin(t * 1.5);
      P.hy = hip - M.hip; P.pelY = 0; P.pelZ = 0; P.twist = 0; P.tilt = 0; P.rHip = -th; P.lHip = -th - 0.06; P.rKnee = th + 0.12; P.lKnee = th - 0.1; P.rHipZ = -0.2; P.lHipZ = 0.24; P.flat = 1; P.rAnk = P.lAnk = 0;
      P.lean = 0.14 + br * 0.012; P.headX = 0.02 + a.nod * 0.12; P.rSx = -0.52; P.rSy = 0.05; P.rSz = -0.16; P.rEl = 0.82; P.rWr = 0; P.lSx = -0.52; P.lSy = -0.05; P.lSz = 0.16; P.lEl = 0.82;       // hands on the knees
      if (a.action === 'sup') {            // at the table: a cup in one hand. Now and then they drink
        const q = (t * 0.16) % 1, up = smooth(seg(q, 0.02, 0.09)) * (1 - smooth(seg(q, 0.24, 0.33)));
        P.lean = 0.26 - 0.3 * up; P.rSx = lerp(-0.62, -1.02, up); P.rEl = lerp(1.15, 2.25, up); P.rSy = lerp(0.12, 0.42, up); P.rWr = lerp(0.55, 0.62, up); P.headX = lerp(P.headX, -0.34, up); P.lSx = -0.72; P.lEl = 1.1; P.lSy = -0.5;
      } else if (a.action === 'whet') {    // a blade across the knees, and a stone along it, over and over
        const q = Math.sin(t * 2.6); P.lean = 0.34; P.headX = 0.34; P.rSx = -0.42; P.rSy = 0.62; P.rEl = 1.32; P.rWr = P.rEl - P.rSx - P.lean + 0.02; P.lSx = -0.72 + q * 0.12; P.lSy = -0.42 - q * 0.3; P.lEl = 0.92 - q * 0.28; P.lSz = 0.1;
      } else if (a.action === 'tell') {    // a long story, with both hands
        const q = Math.sin(t * 2.1), w = Math.sin(t * 1.27 + 1); P.lean = 0.12 + 0.06 * q; P.twist = w * 0.14; P.headY += w * 0.1; P.rSx = -0.95 - 0.35 * q; P.rEl = 1.15 + 0.3 * w; P.rSy = -0.1 - 0.25 * w; P.lSx = -0.9 + 0.35 * w; P.lEl = 1.2 - 0.3 * q; P.lSy = 0.1 + 0.2 * q; P.rWr = P.lWr = -0.3;
      }
      break;
    }
    case 'ledge': {        // on the edge of a drop, the legs over it
      const q = Math.sin(t * 1.4) * 0.16;
      P.hy = 0.13 - M.hip; P.pelY = 0; P.pelZ = 0; P.twist = 0; P.rHip = -1.42; P.lHip = -1.46; P.rKnee = 1.3 + q; P.lKnee = 1.34 - q; P.rHipZ = -0.1; P.lHipZ = 0.12; P.flat = 0; P.rAnk = P.lAnk = 0.3;
      P.lean = 0.2; P.headX = 0.12; P.rSx = 0.22; P.rSz = -0.3; P.rSy = 0; P.rEl = 0.06; P.lSx = 0.22; P.lSz = 0.3; P.lSy = 0; P.lEl = 0.06; P.rWr = P.lWr = -0.5;
      break;
    }
    case 'loll': {         // on the ground, back against something warm, one knee up
      const br = Math.sin(t * 1.1);
      P.hy = 0; P.tumX = -0.62; P.tumY = 0.15 - M.hip; P.pelY = 0; P.pelZ = 0; P.twist = 0; P.lean = 0.16 + br * 0.015; P.headX = 0.3 + a.nod * 0.25; P.headY += 0.08;
      P.rHip = -0.98; P.rKnee = 0.16; P.lHip = -1.62; P.lKnee = 1.5; P.rHipZ = -0.14; P.lHipZ = 0.2; P.flat = 0; P.rAnk = -0.1; P.lAnk = 0.1;
      P.rSx = 0.1; P.rSz = -0.75; P.rSy = 0; P.rEl = 0.5; P.lSx = -0.85; P.lSy = -0.2; P.lEl = 0.5; P.lSz = 0.12;
      break;
    }
    case 'fold': case 'cross': {           // standing about: hands in the sleeves, or arms crossed on the chest
      const c = a.action === 'cross' ? 1 : 0, br = Math.sin(t * 1.3);
      P.rHip = 0.02; P.lHip = -0.14 * c; P.rKnee = 0.03; P.lKnee = 0.2 * c; P.rHipZ = -0.08; P.lHipZ = 0.12; P.hy = -0.012; P.pelY = 0.08 * c; P.pelZ = -0.05 * c; P.tilt = 0.04 * c; P.lean = 0.03 + br * 0.012;
      P.rSx = lerp(-0.42, -0.34, c); P.lSx = lerp(-0.42, -0.22, c); P.rSy = lerp(0.62, 1.12, c); P.lSy = lerp(-0.62, -1.12, c); P.rEl = lerp(1.3, 1.36, c); P.lEl = lerp(1.3, 1.24, c); P.rSz = -0.05; P.lSz = 0.05; P.rWr = P.lWr = 0;
      break;
    }
    case 'forge': {        // at the anvil: up over the shoulder, and down, and look at it. u: once round for every blow
      const w = smooth(seg(u, 0.1, 0.5)), st = out5(seg(u, 0.56, 0.64)), rec = smooth(seg(u, 0.7, 0.98)), up = w * (1 - st);
      P.rSx = lerp(lerp(-0.7, -2.5, w), -0.86, st); P.rEl = lerp(lerp(0.8, 1.25, w), 0.42, st) + 0.25 * rec; P.rSy = 0.12; P.rSz = -0.12; point(P, lerp(lerp(0.0, -1.7, w), 0.3, st));
      P.lean = lerp(0.24, 0.05, up) + 0.16 * st * (1 - rec); P.twist = lerp(0.12, -0.4, up); P.lSx = -0.86; P.lSy = -0.24; P.lEl = 0.62; P.headX = 0.3; P.headY = 0; P.hy -= 0.05 * st * (1 - rec); P.lHip -= 0.16; P.lKnee += 0.2;
      break;
    }
    case 'bow': {          // on one knee at the water's edge, the arms over the other. look: 1 when the head comes up
      kneel(P); P.pelY = 0; P.twist = 0; P.tilt = 0; P.lean = 0.42 + Math.sin(t * 1.4) * 0.014 - 0.2 * a.look; P.headX = 0.44 - 0.6 * a.look; P.headY = 0;
      P.lSx = -0.86; P.lSy = -0.42; P.lEl = 0.95; P.lSz = 0; P.rSx = -0.98; P.rSy = 0.5; P.rEl = 0.72; P.rSz = 0; P.rWr = 0.2; P.lWr = 0.2;
      break;
    }
    case 'cheer':
      P.rSx = P.lSx = -2.9 + Math.sin(t * 9) * 0.15; P.rSz = -0.4; P.lSz = 0.4; P.rEl = P.lEl = 0.25; P.rWr = 0.3; P.lSy = 0; P.rSy = 0;
      P.hy = Math.abs(Math.sin(t * 9)) * 0.08; P.lean = -0.1; P.headX = -0.3; P.pelY = 0;
      break;
    case 'blow': {         // a horn at the mouth: the chest filled, the head back, and out it goes
      const k = smooth(seg(u, 0, 0.3)) * (1 - smooth(seg(u, 0.9, 1))), full = smooth(seg(u, 0.3, 0.5)), b = u > 0.5 ? Math.sin(t * 38) * 0.012 : 0;
      P.lSx = lerp(P.lSx, -1.5, k); P.lSy = lerp(P.lSy, -0.62, k); P.lSz = lerp(P.lSz, 0.05, k); P.lEl = lerp(P.lEl, 1.78, k); P.lWr = lerp(P.lWr, 0.1, k);
      P.rSx = lerp(P.rSx, 0.3, k); P.rSz = lerp(P.rSz, -0.55, k); P.rEl = lerp(P.rEl, 0.4, k); P.lean = lerp(P.lean, -0.12 - 0.12 * full + b, k); P.headX = lerp(P.headX, -0.2 - 0.12 * full, k); P.headY = lerp(P.headY, 0, k); P.twist = lerp(P.twist, 0.16, k);
      P.rHip = lerp(P.rHip, 0.16, k); P.lHip = lerp(P.lHip, -0.2, k); P.lKnee = lerp(P.lKnee, 0.12, k); break;
    }
    case 'raise': {        // one arm thrust up with what it holds, head back, chest out
      const k = smooth(clamp01(u * 5)) * (1 - smooth(clamp01((u - 0.82) / 0.18)));
      P.rSx = lerp(P.rSx, -2.95, k); P.rSy = lerp(P.rSy, 0, k); P.rSz = lerp(P.rSz, -0.12, k); P.rEl = lerp(P.rEl, 0.08, k); P.rWr = lerp(P.rWr, 0.15 + Math.sin(t * 13) * 0.08, k);
      P.lSx = lerp(P.lSx, -0.35, k); P.lSz = lerp(P.lSz, 0.7, k); P.lEl = lerp(P.lEl, 0.5, k); P.headX = lerp(P.headX, -0.5, k); P.lean = lerp(P.lean, -0.16, k);
      break;
    }
    case 'spin':
      P.rSx = -1.5; P.rSy = -0.9; P.rEl = 0.05; P.rWr = 1.4; P.lSx = -1.5; P.lSy = 0.9; P.lEl = 0.05; P.lean = 0.2; P.hy = -0.08;
      P.rKnee = P.lKnee = 0.5; P.rHipZ = -0.3; P.lHipZ = 0.3; P.rHip = P.lHip = -0.2; P.pelY = 0; P.headY = 0;
      break;
    case 'charge':
      P.lean = 0.62; P.headX = -0.5; P.rSx = -0.4; P.rSy = 0.4; P.rEl = 0.9; P.rWr = 1.2; P.lSx = -1.1; P.lEl = 1.4; P.lSy = 0.6; P.headY = 0;
      break;
    case 'roar': {
      const k = Math.sin(clamp01(u) * PI);
      P.lean = -0.38 * k; P.headX = -0.6 * k; P.rSx = -0.5 - 0.6 * k; P.lSx = -0.5 - 0.6 * k; P.rSz = -1.2 * k; P.lSz = 1.2 * k; P.rEl = P.lEl = 0.9; P.rWr = 0.6;
      P.rHipZ = -0.25; P.lHipZ = 0.25; P.rKnee = P.lKnee = 0.35; P.hy = -0.06; P.lSy = 0; P.rSy = 0; P.rHip = P.lHip = -0.15; P.pelY = 0;
      break;
    }
    case 'kick': {
      const w = smooth(seg(u, 0, 0.3)), st = smooth(seg(u, 0.3, 0.5)), rec = smooth(seg(u, 0.65, 1));
      P.rHip = lerp(lerp(0, 0.5, w), -1.6, st) * (1 - rec); P.rKnee = lerp(lerp(0.1, 1.6, w), 0.05, st) * (1 - rec) + 0.07;
      P.lean = -0.25 * st * (1 - rec); P.lSx = -0.8; P.lEl = 1.2; P.pelY = 0;
      P.flat = 1 - st * (1 - rec); P.rAnk = -0.2;
      break;
    }
    // ---- executions (game/execute.js). u runs over the whole move; the blow lands at u = HIT ----
    case 'kneel': {        // beaten: propped on the weapon, one arm across the belly, breath heaving
      const br = Math.sin(t * 5.2), up = a.look || 0;                     // look: 1 when they raise their head to what is coming
      kneel(P);
      P.lean = 0.5 + br * 0.045 - 0.2 * up; P.headX = 0.5 - br * 0.06 - 1.05 * up; P.headY = 0; P.tilt = 0.1; P.twist = -0.12;
      P.rSx = -0.42; P.rSz = -0.3; P.rSy = 0; P.rEl = 0.22; point(P, a.carry === 'gun' ? 1.2 : 1.42);
      if (!a.armed) { P.rSx = -0.55; P.rEl = 0.12; P.rWr = -0.4; }        // bare hand on the sand
      P.lSx = -0.3; P.lEl = 1.55; P.lSy = -0.75;
      if (a.shield) { P.lSx = -0.1; P.lEl = 0.7; P.lSy = 0.3; P.lSz = 0.35; }
      break;
    }
    case 'slain': {        // killed on their knees. u: seconds since. variant 1: run through, 2: cut down, 3: thrown back
      const v = a.variant, hold = v === 1 ? 0.2 : v === 2 ? 0.05 : 0, q = clamp01((u - hold) / (v === 3 ? 0.42 : 0.5));
      const k = v === 2 ? q * q * (3 - 2 * q) : 1 - (1 - q) * (1 - q), jolt = 1 - k;
      kneel(P, jolt);
      P.hy = -KNEEL * jolt; P.tumY = -(M.hip - 0.17) * k; P.flat = 1 - k; P.pelZ = 0;
      if (v === 2) {       // forward onto the face, arms left behind
        P.tumX = 1.5 * k; P.lean = 0.75 * jolt + 0.05 * k; P.headX = 0.7 * jolt - 0.25 * k; P.headY = 0.7 * k; P.tilt = 0.12 * k;
        P.rSx = lerp(-0.2, 0.55, k); P.lSx = lerp(0.1, 0.4, k); P.rSz = -0.35; P.lSz = 0.55; P.rEl = P.lEl = 0.35; P.rSy = P.lSy = 0; P.rWr = 0.4;
        P.rHip = lerp(0.04, 0.05, k); P.rKnee = lerp(1.5, 0.35, k); P.lHip = lerp(-1.6, -0.45, k); P.lKnee = lerp(1.6, 0.95, k);
      } else {             // arched over the blow, then down on the back with one knee crooked
        P.tumX = -1.52 * k; P.lean = -0.42 * jolt - 0.06 * k; P.headX = -0.65 * jolt - 0.25 * k; P.headY = 0.5 * k; P.twist = 0.15 * k;
        P.rSx = lerp(v === 3 ? -2.2 : 0.5, -0.5, k); P.lSx = lerp(v === 3 ? -2.4 : 0.55, -0.35, k); P.rSz = lerp(-0.9, -1.2, k); P.lSz = lerp(0.9, 1.15, k); P.rEl = P.lEl = 0.4; P.rSy = P.lSy = 0; P.rWr = 0.3;
        P.rHip = lerp(0.04, -0.55, k); P.rKnee = lerp(1.5, 1.15, k); P.lHip = lerp(-1.6, 0.1, k); P.lKnee = lerp(1.6, 0.25, k); P.rHipZ = -0.15; P.lHipZ = 0.22;
      }
      P.rAnk = P.lAnk = 0.5 * k + (v === 2 ? 0.5 * k : 0);
      point(P, lerp(P.lean + P.rSx - P.rEl + P.rWr, -1.5, k));
      break;
    }
    case 'xThrust': {      // drawn back to the hip, driven through to the hilt, wrenched free
      const w = smooth(seg(u, 0.04, 0.27)), st = smooth(seg(u, 0.34, 0.42)), out = smooth(seg(u, 0.66, 0.76)), rec = smooth(seg(u, 0.84, 1)), in_ = st * (1 - out);
      P.twist = lerp(lerp(lerp(0, -0.95, w), 0.55, st), -0.55, out) * (1 - rec); P.pelY = P.twist * 0.4; P.pelZ = 0;
      P.lean = lerp(lerp(lerp(0.05, 0.16, w), 0.5, st), 0.12, out);
      P.rSx = lerp(lerp(lerp(-0.4, 0.6, w), -1.72, st), -0.1, out); P.rEl = lerp(lerp(lerp(1.25, 1.75, w), 0.03, st), 1.0, out); P.rSy = -P.twist * 0.95; P.rSz = -0.1;
      point(P, lerp(lerp(0.1, a.pitch, st), out > 0 ? 0.9 : a.pitch, out));
      P.lSx = lerp(lerp(-0.5, -1.2, w), 0.45, in_); P.lEl = lerp(1.2, 0.35, in_); P.lSy = -0.2; P.lSz = 0.2 + 0.4 * in_;
      P.lHip = lerp(-0.35 * w - 0.1, -1.05, in_); P.lKnee = lerp(0.35, 1.05, in_); P.rHip = lerp(0.3 * w, 0.62, in_); P.rKnee = lerp(0.45, 0.28, in_); P.rAnk = 0.55 * in_;
      P.hy = lerp(-0.06 * w, -0.24, in_); P.headX = -0.1 - 0.2 * in_; P.headY = 0;
      break;
    }
    case 'xChop': {        // hauled up over the head with both hands, and brought down
      const w = smooth(seg(u, 0.02, 0.3)), st = smooth(seg(u, 0.33, 0.42)), out = smooth(seg(u, 0.7, 0.9)), in_ = st * (1 - out);
      P.rSx = lerp(lerp(lerp(-0.7, -3.05, w), -1.0, st), -0.6, out); P.rEl = lerp(lerp(1.1, 0.75, w), 0.08, st); P.rSy = 0.3; P.lSx = P.rSx + 0.05; P.lEl = P.rEl; P.lSy = -0.42;
      P.lean = lerp(lerp(lerp(0, -0.34, w), 0.78, st), 0.12, out); P.twist = 0; P.pelY = 0; P.pelZ = 0;
      point(P, lerp(lerp(lerp(-1.2, -2.3, w), a.pitch + 0.35, st), 0.6, out));
      P.hy = lerp(0.02 * w, -0.3, in_); P.headX = lerp(-0.3 * w, 0.1, st); P.tumY = 0.3 * Math.sin(clamp01(seg(u, 0.12, 0.39)) * PI);          // off the ground with it
      P.lHip = lerp(-0.45 * w, -0.95, in_); P.lKnee = lerp(0.3, 1.1, in_); P.rHip = lerp(0.15 * w, 0.25, in_); P.rKnee = lerp(0.2, 0.85, in_); P.rAnk = 0.45 * in_ + 0.25 * w * (1 - st);
      break;
    }
    case 'xUpper': {       // sinks low, then comes up under the jaw with everything
      const w = smooth(seg(u, 0.02, 0.28)), st = smooth(seg(u, 0.35, 0.44)), out = smooth(seg(u, 0.74, 1)), in_ = st * (1 - out);
      P.twist = lerp(lerp(-1.0 * w, 0.75, st), 0, out); P.pelY = P.twist * 0.4; P.pelZ = 0; P.lean = lerp(lerp(0.05, 0.62, w), -0.2, st) * (1 - out);
      P.rSx = lerp(lerp(lerp(-0.4, 0.45, w), -2.75, st), -0.5, out); P.rEl = lerp(lerp(1.5, 1.35, w), 0.42, st); P.rSy = -P.twist * 0.5; P.rWr = 0;
      P.lSx = lerp(lerp(-0.6, -1.3, w), 0.5, in_); P.lEl = lerp(1.6, 0.9, in_); P.lSz = 0.1 + 0.4 * in_; P.lSy = -0.2;
      P.hy = lerp(-0.34 * w, 0.05, st) * (1 - out); P.headX = lerp(-0.4 * w, -0.45, st) * (1 - out); P.headY = 0;
      P.lHip = lerp(lerp(0, -1.0, w), -0.25, st) * (1 - out); P.lKnee = lerp(lerp(0.2, 1.25, w), 0.1, st); P.rHip = lerp(lerp(0, -0.35, w), 0.3, st) * (1 - out); P.rKnee = lerp(lerp(0.2, 1.1, w), 0.12, st); P.rAnk = 0.5 * in_; P.lAnk = 0.35 * in_;
      break;
    }
    case 'xImpale': {      // the spear lifted in both hands and driven down through them
      const w = smooth(seg(u, 0.02, 0.3)), st = smooth(seg(u, 0.34, 0.42)), out = smooth(seg(u, 0.68, 0.82)), in_ = st * (1 - out);
      P.twist = lerp(-0.55 * w, 0.35, st) * (1 - out); P.pelY = P.twist * 0.4; P.pelZ = 0; P.lean = lerp(lerp(lerp(0.05, -0.2, w), 0.55, st), 0.1, out);
      P.rSx = lerp(lerp(lerp(-0.6, -2.5, w), -1.75, st), -0.6, out); P.rEl = lerp(lerp(1.0, 1.5, w), 0.12, st); P.rSy = -P.twist; P.rSz = -0.12;
      point(P, lerp(lerp(lerp(-0.4, 0.4, w), a.pitch + 0.12, st), -0.6, out));
      P.lSx = lerp(lerp(-0.6, -1.9, w), -1.55, st) * (1 - out) - 0.4 * out; P.lEl = lerp(0.9, 0.45, st); P.lSy = -0.55 - P.twist * 0.5;
      P.lHip = lerp(-0.5 * w, -1.0, in_); P.lKnee = lerp(0.3, 1.0, in_); P.rHip = lerp(0.2 * w, 0.6, in_); P.rKnee = 0.3; P.rAnk = 0.5 * in_; P.hy = lerp(0, -0.22, in_); P.headX = -0.15; P.headY = 0;
      break;
    }
    case 'xLeap': {        // through the air onto a beast's back, the weapon held high in both hands, point down
      const w = smooth(seg(u, 0, 0.35)), dn = smooth(seg(u, 0.74, 1));
      P.hy = 0; P.pelY = 0; P.pelZ = 0; P.twist = 0; P.lean = lerp(-0.3 * w, 0.2, dn); P.headX = 0.35 * w;
      P.rHip = lerp(0.35, 0.1, dn) * w; P.rKnee = lerp(1.7, 1.4, dn) * w; P.lHip = lerp(-1.35, -1.3, dn) * w; P.lKnee = lerp(1.55, 1.3, dn) * w; P.rHipZ = -0.12; P.lHipZ = 0.2;
      P.flat = 0; P.rAnk = P.lAnk = 0.6;
      P.rSx = lerp(-0.6, -2.35, w); P.lSx = P.rSx; P.rEl = P.lEl = lerp(1, 0.4, w); P.rSy = 0.3; P.lSy = -0.38; P.rSz = P.lSz = 0;
      if (a.carry === 'heavy') point(P, -2.3); else if (a.armed) point(P, lerp(-0.6, 1.5, w));        // an axe hangs behind the head instead
      break;
    }
    case 'xDrive': {       // landed on one knee, all the weight going down through the hands
      const k = smooth(clamp01(u * 9)), grind = Math.sin(t * 34) * (1 - clamp01(u * 1.4)), bare = !a.armed;
      kneel(P, k);
      P.twist = grind * 0.09; P.tilt = grind * 0.05; P.lean = lerp(0.2, bare ? 1.02 : 0.52, k); P.headX = bare ? -0.35 : 0.15; P.headY = 0;
      P.lHipZ = 0.34; P.rHipZ = -0.3;
      P.rSx = lerp(-2.2, bare ? -1.05 : -0.9, k); P.lSx = P.rSx; P.rEl = P.lEl = bare ? 0.04 : 0.12; P.rSy = 0.32; P.lSy = -0.4; P.rSz = P.lSz = 0;
      if (!bare) point(P, a.carry === 'heavy' ? 0.95 : a.carry === 'gun' ? 1.4 : 1.5); else P.rWr = P.lWr = 0.2;
      break;
    }
    default: break;
  }
}
