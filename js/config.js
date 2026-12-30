// Imperium Gladiator — global configuration and tuning.
// Bump VERSION on every release; it is shown on the title screen and in Settings.

export const VERSION = '1.17.0';
export const BUILD_DATE = '2026-12-30';
export const BUILD_NAME = 'The Devourer Sings';

// SHA-256 of the boot password (lower-cased, trimmed). Change with:
//   node tools/set-password.mjs "new password"
// This is a client-side gate: it keeps casual visitors out, it is not real security.
export const PASS_HASH = 'c3fe382906e96ea2a02742a9ccaa05ae30632f62bfcb630787cebde0edc50f85';

export const TAU = Math.PI * 2;

// ---- World dimensions (world units; the gladiator is ~1.8 tall) ----
export const ARENA_R = 20;            // radius of the fighting pit
export const WALL_T = 2.6;            // thickness of the pit wall
export const FAR_ANG = Math.PI * 1.25; // direction (x,z angle) that points "up-screen" / away from camera
export const PIT_DEPTH = 15;          // how far the floor drops in abyss rounds

// ---- Camera ----
export const CAM = {
  viewH: 15,          // world units visible vertically at zoom 1 (landscape)
  minViewW: 13,       // never show less than this horizontally (portrait)
  play: 0.86,         // how close it stands in a round that does not ask for more room
  zoomMin: 0.11,
  zoomMax: 2.6,
  panLimit: 60,
};

// ---- Player baseline ----
export const PLAYER = {
  hp: 100,
  speed: 6.4,
  radius: 0.5,
  rollSpeed: 13.5,
  rollTime: 0.36,
  rollIFrames: 0.3,
  stamina: 100,          // spent on dodge rolls
  rollCost: 34,
  staminaRegen: 34,      // per second, after a short pause
  staminaDelay: 0.45,
  jumpVel: 9.6,
  gravity: 27,
  hurtIFrames: 0.7,
};

// The Spiked Boots: what a landing does to whoever is there. near: how close counts as right on top of them, and top what that
// is worth; stomps: how many the points last
export const BOOTS = { stomps: 14, dmg: 26, r: 2.2, near: 0.5, top: 1.6, kb: 8, stun: 0.55 };

export const RUN_LENGTH = 10; // rounds per run; the last one is the boss

// Accent colours: the only saturated hues in the picture, kept for what fires, burns or explodes, for eyes that
// shine, and for what is there to be taken. They are never dyed, and they stay when the rest is black and white.
// Each family runs from its white-hot heart to a dying edge.
export const ACCENT = {
  fire: { hot: 0xfff1a6, core: 0xffc12e, mid: 0xff7d12, deep: 0xe22c08, ember: 0x8a1404, light: 0xff9c30 },  // flame, blast, lava; and the light they throw
  las:  { hot: 0xc8f8ff, core: 0x22e0ff, mid: 0x12b4e6, deep: 0x0a6f9c },                   // the gladiator's las bolts
  bolt: { hot: 0xfff0b8, core: 0xffb81f, mid: 0xff8a10, deep: 0xc85a06 },                   // bolt-gun tracer
  foe:  { hot: 0xffc6ea, core: 0xff2fb4, mid: 0xe0148f, deep: 0x8f0a5c },                   // every hostile shot
  acid: { hot: 0xf0ff8a, core: 0xb4f01c, mid: 0x86c80a, deep: 0x4f8a00 },                   // the Devourer's spit
  brood: { hot: 0xf3dfff, core: 0xb67dff, mid: 0x7d3df2, deep: 0x3b1596 },                  // the light in the Widow
  bane: { hot: 0xdcfff4, core: 0x3cf0c0, mid: 0x0fa890, deep: 0x064a48 },                   // the gladiator's own poison: nobody else's has this colour
  eye:  { hot: 0xfff3b0, core: 0xffc400, mid: 0xff9a00, deep: 0xd06000 },                   // the Void Tiger's eyes
  // these four only in colour: in black and white they are white (hue() in gfx.js)
  boon: { hot: 0xe6fff6, core: 0x9ceadb, mid: 0x4fb8ac, deep: 0x1c6a6c },                   // what helps: relics, stones to hold, where a weapon lies
  steel: { hot: 0xffffff, core: 0xc4d0ff, mid: 0x8496e4, deep: 0x37407c },                  // the points of the Spiked Boots
  vita: { hot: 0xffd9cf, core: 0xff7f7a, mid: 0xd8404f, deep: 0x7e1c38 },                   // blood given back
  gold: { hot: 0xfff2c4, core: 0xffd277, mid: 0xd99c3c, deep: 0x7d4f1c },                   // credits, trophies, and the crowns of the few
};
// Poison: green, violet or red, as chance will have it (world/fumes.js).
export const FUMES = {
  green:  { hot: 0xeaffa0, core: 0x8fe034, mid: 0x2f9422, deep: 0x0b3414 },
  violet: { hot: 0xf6d2ff, core: 0xb866f2, mid: 0x6a28b2, deep: 0x210a40 },
  red:    { hot: 0xffd6a4, core: 0xf2523a, mid: 0xac1826, deep: 0x3c0614 },
};
// Worm Dust: amber, and it shines a little; and what it does to people: violet, first of all in the eyes.
export const DUSTY = { hot: 0xfff0c0, core: 0xffc45a, mid: 0xe88a2c, deep: 0x8a3a1e };
export const HIGH = { hot: 0xf4d8ff, core: 0xc472ff, mid: 0x8a34e0, deep: 0x3c1478 };
export const SHADES = { ...FUMES, dust: DUSTY, high: HIGH };          // all that can hang in the air, by name
// Particle ramps: a particle starts on a random `from` colour and cools to `to` over its life. `pal` is the
// palette of the fire and smoke that go with it (sprites.js), `shape` what it flies as if not a spark.
export const RAMP = {
  fire:  { pal: 'fire', from: [ACCENT.fire.hot, ACCENT.fire.core, ACCENT.fire.mid], to: ACCENT.fire.deep },
  ember: { pal: 'fire', from: [ACCENT.fire.core, ACCENT.fire.mid], to: ACCENT.fire.ember },
  spark: { pal: 'fire', from: [ACCENT.fire.hot, ACCENT.fire.core], to: ACCENT.fire.mid },
  las:   { pal: 'las', from: [ACCENT.las.hot, ACCENT.las.core], to: ACCENT.las.deep },
  bolt:  { pal: 'bolt', from: [ACCENT.bolt.hot, ACCENT.bolt.core], to: ACCENT.bolt.deep },
  foe:   { pal: 'foe', from: [ACCENT.foe.hot, ACCENT.foe.core], to: ACCENT.foe.deep },
  worm:  { pal: 'worm', from: [DUSTY.hot, DUSTY.core, DUSTY.mid], to: DUSTY.deep }, fume_dust: { pal: 'worm', from: [DUSTY.hot, DUSTY.core, DUSTY.mid], to: DUSTY.deep },
  high:  { pal: 'high', from: [HIGH.hot, HIGH.core], to: HIGH.deep }, fume_high: { pal: 'high', from: [HIGH.hot, HIGH.core], to: HIGH.deep },
  acid:  { pal: 'acid', shape: 'drop', from: [ACCENT.acid.hot, ACCENT.acid.core], to: ACCENT.acid.deep },
  bane:  { pal: 'bane', shape: 'drop', from: [ACCENT.bane.hot, ACCENT.bane.core], to: ACCENT.bane.deep },
  gold:  { pal: 'gold', from: [ACCENT.gold.hot, ACCENT.gold.core], to: ACCENT.gold.deep },
  brood: { pal: 'brood', from: [ACCENT.brood.hot, ACCENT.brood.core], to: ACCENT.brood.deep },
  boon:  { pal: 'boon', from: [ACCENT.boon.hot, ACCENT.boon.core], to: ACCENT.boon.deep },
  steel: { pal: 'steel', from: [ACCENT.steel.hot, ACCENT.steel.core], to: ACCENT.steel.deep },
  vita:  { pal: 'vita', from: [ACCENT.vita.hot, ACCENT.vita.core], to: ACCENT.vita.deep },
  ...Object.fromEntries(Object.entries(FUMES).map(([k, A]) => ['fume_' + k, { pal: 'fume_' + k, shape: 'drop', from: [A.hot, A.core], to: A.deep }])),
};

// The picture without its colours (palette.js), under a light with a faint tint. Full colour is the usual look.
export const PIGMENTS = {
  ash:       { name: 'Black & white', h: 220, s: 0.06 },
  bone:      { name: 'Bone',      h: 42,  s: 0.20 },
  blood:     { name: 'Wine',      h: 330, s: 0.42 },
  verdigris: { name: 'Verdigris', h: 162, s: 0.34 },
  void:      { name: 'Void',      h: 262, s: 0.38 },
};
