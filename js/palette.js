// The colours of the world.
//
// Everything is modelled in greys. A dye is a hand-mixed ramp that says which colour each grey becomes once
// the light has fallen on it, from the deepest shadow (0) to the brightest light (100): shadows lean to a deep
// blue-green, lights to apricot and cream, as in a desert at the end of the day. gfx.js looks every pixel up in the ramp of its surface as the very last step, so the
// picture can be shown in black and white at any moment: it is there, underneath.
//
// The rule that holds it together: the world is muted, and nothing in it is as saturated as a fire, a shot,
// a pool of acid or the eyes of a beast. Those are the ACCENT colours in config.js, and they are never dyed.

// name: { grey in per cent: colour }. The first two are fixed: the line round a figure, and whatever was given no dye.
export const DYES = {
  ink:     { 0: 0x05060c, 30: 0x2a3444, 100: 0xe8ebe2 },
  slate:   { 0: 0x07080f, 12: 0x1a202c, 24: 0x343f4c, 36: 0x52606a, 48: 0x728085, 60: 0x939f9d, 74: 0xbcc2b4, 88: 0xe7dfca, 100: 0xfff6e2 },

  // ---- the arena ----
  stone:   { 0: 0x060a12, 9: 0x142430, 18: 0x274350, 32: 0x41636b, 45: 0x608482, 60: 0x88a699, 78: 0xc0cfb0, 100: 0xfbf4d6 },
  sand:    { 0: 0x090b14, 12: 0x1c2234, 24: 0x3f3c4d, 36: 0x80604f, 48: 0xae845f, 60: 0xd0a676, 74: 0xe8c890, 88: 0xf7e3b8, 100: 0xfff8dc },                 // warm, but rose rather than yellow: skin, brass and torchlight must not sink into it
  sandstone: { 0: 0x0e080d, 10: 0x35212a, 20: 0x6a4640, 30: 0x9c6f52, 42: 0xc3966a, 54: 0xd9b382, 68: 0xe9ca9a, 84: 0xf6e2ba, 100: 0xfff7de },              // the walls of the Dust Works: ochre and rose, layer upon layer
  wall:    { 0: 0x05080b, 12: 0x121d20, 24: 0x263a39, 36: 0x425852, 48: 0x657968, 60: 0x8c987c, 74: 0xb9ba95, 88: 0xe3dcb3, 100: 0xfef5d6 },
  stand:   { 0: 0x090a10, 12: 0x1b1e29, 24: 0x39363f, 36: 0x5d504f, 48: 0x847060, 60: 0xaa9174, 74: 0xcdb48f, 88: 0xecd8b2, 100: 0xfff5da },
  spire:   { 0: 0x03050a, 6: 0x07111b, 12: 0x0f202e, 24: 0x203b4a, 36: 0x365a69, 48: 0x557d86, 60: 0x7aa09b, 74: 0xa9c6b1, 88: 0xdde6c4, 100: 0xfff6dc },
  basalt:  { 0: 0x060509, 11: 0x231c26, 22: 0x3e343e, 34: 0x5a4c55, 48: 0x756767, 74: 0xa99992, 100: 0xe8dccf },                                               // burnt rock: no orange of its own, the lava throws that
  bone:    { 0: 0x080a10, 12: 0x1f202b, 24: 0x403d47, 36: 0x64595c, 48: 0x877769, 60: 0xa7977c, 74: 0xcbbd97, 88: 0xeee0ba, 100: 0xfff7dc },
  chalk:   { 0: 0x07090f, 12: 0x1a212c, 24: 0x384350, 36: 0x586670, 48: 0x788689, 60: 0x99a5a2, 74: 0xbdc5bb, 88: 0xe2e4d8, 100: 0xfaf7ec },                 // the bone the Imperium wears: cold, so that ivory is the gladiator's
  brass:   { 0: 0x0b080c, 12: 0x2a1d1e, 24: 0x533b28, 36: 0x7e5c34, 48: 0xa47c43, 60: 0xc39c58, 74: 0xe0c17c, 88: 0xf6e4ad, 100: 0xfffbdb },
  iron:    { 0: 0x060810, 12: 0x15202d, 26: 0x2f4353, 42: 0x556e7b, 60: 0x88a0a7, 80: 0xc4d3cd, 100: 0xfafff8 },
  husk:    { 0: 0x07070c, 12: 0x1a1d2b, 24: 0x31374b, 36: 0x575264, 48: 0x7d6e75, 60: 0x9a8f8f, 74: 0xcab396, 88: 0xe8d9b8, 100: 0xfbf3d6 },
  rust:    { 0: 0x0a070d, 12: 0x231b26, 24: 0x453843, 36: 0x6d5456, 48: 0x947368, 60: 0xb09382, 74: 0xd7b798, 88: 0xf0dec1, 100: 0xfff7de },
  wood:    { 0: 0x08070d, 12: 0x1c1d29, 24: 0x363c4e, 36: 0x5d5962, 48: 0x837773, 60: 0x9f978e, 74: 0xd0ba96, 88: 0xede0bf, 100: 0xfff7dc },
  window:  { 0: 0x141016, 40: 0x7c5440, 70: 0xcf9f5a, 100: 0xffe09c },
  eyeball: { 0: 0x040714, 12: 0x0a1534, 24: 0x122a62, 36: 0x1b428c, 48: 0x285cb0, 60: 0x3d78cc, 74: 0x6a9ee2, 88: 0xa6cbf4, 100: 0xe6f6ff },
  iris:    { 0: 0x050a16, 12: 0x0f2340, 24: 0x1b4270, 36: 0x2b63a0, 48: 0x4084c4, 60: 0x5ea2dc, 74: 0x88c2ee, 88: 0xb8defa, 100: 0xe4f6ff },
  gaze:    { 0: 0x040a1e, 25: 0x0e3470, 55: 0x2f7fc8, 80: 0x7cc4f0, 100: 0xdcf6ff },                                                // the iris of the Eye: a cold blue-violet, bluer than the light in the Widow
  blain:   { 0: 0x080611, 12: 0x1f1830, 24: 0x3d3252, 36: 0x61556c, 48: 0x868079, 60: 0xaaa888, 74: 0xcfcb99, 88: 0xebe7bb, 100: 0xfdf9e0 },      // the ground of the Blight: aubergine in the shade, pale sulphur in the light
  cap:     { 0: 0x0b0812, 12: 0x2a1c2e, 24: 0x574033, 36: 0x867034, 48: 0xb3a344, 60: 0xd2c862, 74: 0xe9e294, 88: 0xf7f3c6, 100: 0xfffde8 },      // and of what grows there
  fume:    { 0: 0x040a05, 24: 0x0b3414, 52: 0x2f9422, 78: 0x8fe034, 100: 0xeaffa0 },                                                              // the poison itself. gfx.js mixes this one anew for every colour the poison may have
  planet:  { 0: 0x07111c, 12: 0x15303f, 24: 0x2c5560, 36: 0x4f7c80, 48: 0x82a294, 60: 0xb9bf9c, 74: 0xe6cfa0, 88: 0xf8e4b8, 100: 0xfff8de },

  // ---- flesh and dress. The first three belong to the gladiator, and to nobody else in the world ----
  tan:     { 0: 0x0c060b, 12: 0x281b25, 24: 0x4f3a45, 36: 0x815a59, 48: 0xaf7b6a, 60: 0xcc9d83, 74: 0xedc098, 88: 0xfae2c0, 100: 0xfff7de },
  hero:    { 0: 0x02090f, 12: 0x031c24, 24: 0x05353c, 36: 0x06545a, 48: 0x0a7674, 60: 0x149790, 74: 0x28b6a8, 88: 0x4accba, 100: 0x86e0cc },                 // darker than its greys, so that his white cloth reads as turquoise
  wrap:    { 0: 0x07080c, 12: 0x1a1e2b, 24: 0x333d52, 36: 0x595b68, 48: 0x7d7a79, 60: 0x989995, 74: 0xc8bc9f, 88: 0xeae0c2, 100: 0xfef7de },                  // what is wound round the gladiator's feet
  hair:    { 0: 0x08070c, 12: 0x1b1e29, 24: 0x363d4e, 36: 0x5c5963, 48: 0x837774, 60: 0xa09691, 74: 0xd0b99c, 88: 0xeedfc2, 100: 0xfff7de },
  skin:    { 0: 0x0c080e, 12: 0x241c29, 24: 0x453d4d, 36: 0x6e5c68, 48: 0x937c7e, 60: 0xb09d98, 74: 0xd6bda8, 88: 0xefdfc8, 100: 0xfef6e0 },
  pallor:  { 0: 0x07080d, 12: 0x191e2d, 24: 0x313e56, 36: 0x545b75, 48: 0x78798d, 60: 0x9698a8, 74: 0xc6bbb2, 88: 0xe9e0ce, 100: 0xfef7e1 },
  leather: { 0: 0x0b070c, 12: 0x231b25, 24: 0x433943, 36: 0x6a5656, 48: 0x8e7468, 60: 0xab9483, 74: 0xd3b999, 88: 0xefdfc2, 100: 0xfff7de },
  crimson: { 0: 0x13040b, 12: 0x480a1c, 24: 0x8a1630, 36: 0xc42c3c, 48: 0xe04c48, 60: 0xec7a64, 74: 0xeeae96, 88: 0xfddabe, 100: 0xfff7de },
  tyrian:  { 0: 0x0b0611, 12: 0x271640, 24: 0x4c2c78, 36: 0x7446a8, 48: 0x9664c4, 60: 0xb48ad2, 74: 0xceb3cf, 88: 0xf4dbdd, 100: 0xfff6e3 },
  indigo:  { 0: 0x06080e, 12: 0x161e2f, 24: 0x2c3e5a, 36: 0x485d80, 48: 0x667ca0, 60: 0x819bbe, 74: 0xaebfce, 88: 0xd5e4e2, 100: 0xf7f8e8 },
  verdigris: { 0: 0x060a10, 12: 0x13202d, 26: 0x2a4455, 42: 0x4b6a79, 58: 0x7596a3, 76: 0xb0c4b6, 100: 0xeff4da },
  // one loud colour to a trade
  cobalt:  { 0: 0x050814, 12: 0x101f4a, 24: 0x1b3a86, 36: 0x2a5cc0, 48: 0x4582dc, 60: 0x74a8ec, 74: 0xa8ccf2, 88: 0xd6e8f0, 100: 0xf7f8e8 },
  venom:   { 0: 0x070a08, 12: 0x1a2a18, 24: 0x37541c, 36: 0x628422, 48: 0x93b030, 60: 0xbcd050, 74: 0xdae688, 88: 0xf0f2bc, 100: 0xfcfae0 },
  coral:   { 0: 0x12060a, 12: 0x401422, 24: 0x842c34, 36: 0xc64a3c, 48: 0xf06c44, 60: 0xfa965e, 74: 0xfcbc8a, 88: 0xfde0bc, 100: 0xfff7de },
  cinder:  { 0: 0x100608, 12: 0x3a1418, 24: 0x7a2a1c, 36: 0xbc4a1c, 48: 0xe87420, 60: 0xf89c40, 74: 0xfcc278, 88: 0xfde2b4, 100: 0xfff7de },
  saffron: { 0: 0x0f0808, 12: 0x36201a, 24: 0x704018, 36: 0xaa6816, 48: 0xdc961c, 60: 0xf4ba38, 74: 0xfcd870, 88: 0xfdecb4, 100: 0xfff8de },
  amber:   { 0: 0x160708, 12: 0x4a1c14, 24: 0x8c3a12, 36: 0xc65c0e, 48: 0xee8412, 60: 0xffa826, 74: 0xffcb52, 88: 0xffe596, 100: 0xfff8da },      // Worm Dust, wherever it lies in a heap: deeper than any sand
  fuchsia: { 0: 0x10050e, 12: 0x380a2a, 24: 0x740f4e, 36: 0xb01c6c, 48: 0xd83c84, 60: 0xec6c9c, 74: 0xf4a4be, 88: 0xfbdad8, 100: 0xfff7ec },      // the Beast Master, and what they have put their mark on
  slab:    { 0: 0x05070e, 12: 0x141d34, 24: 0x283c60, 36: 0x426088, 48: 0x6484a8, 60: 0x8aa6be, 74: 0xb6c6c8, 88: 0xe0e4d6, 100: 0xfaf8e4 },
  rag:     { 0: 0x07080c, 12: 0x1a1e2b, 24: 0x333d52, 36: 0x595b68, 48: 0x7d7a79, 60: 0x989995, 74: 0xc8bc9f, 88: 0xeae0c2, 100: 0xfef7de },

  // ---- the beasts ----
  ichor:   { 0: 0x07040b, 10: 0x180a1c, 20: 0x2c1230, 32: 0x4c1a48, 44: 0x7a2a62, 58: 0xb04a80, 72: 0xd88aa4, 86: 0xf2c8c8, 100: 0xfff2e2 },      // the Widow: aubergine, near black, wine where the light catches it
  resin:   { 0: 0x050807, 10: 0x0d1712, 20: 0x182a1c, 32: 0x2c4a24, 44: 0x54782c, 58: 0x8fb040, 72: 0xc8dc78, 86: 0xecf4b8, 100: 0xfdffe6 },      // the Goo Scarab: bottle glass, black until the light is behind it
  umber:   { 0: 0x0a060b, 12: 0x1f1319, 24: 0x3b2526, 36: 0x5d3a31, 48: 0x815643, 60: 0xa67c5e, 74: 0xcfa983, 88: 0xeed6b4, 100: 0xfff4dc },      // skin: the victors under the arena are of every colour there is
  sienna:  { 0: 0x0c070b, 12: 0x2a171b, 24: 0x51302c, 36: 0x804f3e, 48: 0xab7253, 60: 0xca9570, 74: 0xe6c096, 88: 0xf6e2c2, 100: 0xfff7e0 },
  umbra:   { 0: 0x04040c, 10: 0x0b0c22, 20: 0x151840, 32: 0x222c6c, 44: 0x3450a0, 58: 0x5c86cc, 72: 0x9cbfe6, 86: 0xd6e8f0, 100: 0xfbfbe8 },      // the Void Tiger: midnight, with a cold shine on it
  gum:     { 0: 0x0d060b, 12: 0x271924, 24: 0x4b3242, 36: 0x7a4c5a, 48: 0xa3696f, 60: 0xbf8989, 74: 0xe5b19f, 88: 0xf8dbc5, 100: 0xfff7df },
  shark:   { 0: 0x05080e, 10: 0x0e1724, 22: 0x213449, 36: 0x3d5770, 52: 0x688399, 68: 0xa3aeb0, 84: 0xd3d5c6, 100: 0xf8f6e2 },
  pearl:   { 0: 0x05060b, 8: 0x0e1120, 18: 0x202744, 30: 0x424777, 45: 0x6972a1, 60: 0x8ca6c2, 74: 0xc3cdc4, 88: 0xf0e6d8, 100: 0xfffaf0 },      // grey-violet, then green, then cream: what mother-of-pearl does
  porcelain: { 0: 0x0c0c17, 20: 0x2d3552, 40: 0x706c91, 60: 0xabacc4, 80: 0xecdcd2, 100: 0xfffaf0 },
  worm:    { 0: 0x07080d, 12: 0x1a1e2d, 24: 0x343e55, 36: 0x595a6f, 48: 0x7f797d, 60: 0x9c9a94, 74: 0xccbd9a, 88: 0xecdfbc, 100: 0xfffbdd },
  abyss:   { 0: 0x04050a, 5: 0x0c0e1d, 12: 0x171f36, 24: 0x2d3e64, 42: 0x5669a3, 64: 0x94aac4, 100: 0xeef4ea },
  maw:     { 0: 0x0c060d, 6: 0x2d1325, 14: 0x4d233b, 30: 0x85455b, 48: 0xb16978, 62: 0xd58c86, 80: 0xefbaa6, 100: 0xffe8d2 },

  // ---- things that shine of themselves: only the end of the ramp counts ----
  vitae:   { 0: 0x1c0610, 40: 0x7e1c38, 75: 0xe0566a, 100: 0xffa39a },
  gilt:    { 0: 0x1a0c10, 30: 0x5e3418, 60: 0xb57a2c, 85: 0xecb650, 100: 0xffd98a },
  boon:    { 0: 0x04151a, 40: 0x1c6a6c, 75: 0x6fd0c2, 100: 0xb4f5e6 },
  chill:   { 0: 0x061018, 40: 0x2c6a7c, 75: 0x86c8c8, 100: 0xe2fff4 },
  haunt:   { 0: 0x08120f, 24: 0x2f4a45, 48: 0x5f8a7c, 74: 0xa9c7b2, 100: 0xeaf6dc },

  // ---- the two inks of Wrath: the world turns to wine, and whoever is in it to a violet black edged with gold ----
  wine:    { 0: 0x07030f, 12: 0x1c0a2a, 26: 0x3b0f2f, 42: 0x651734, 58: 0x92303a, 72: 0xbf5c47, 86: 0xeda76a, 100: 0xffe2b0 },
  bane:    { 0: 0x05030c, 15: 0x120a26, 35: 0x241446, 55: 0x43265c, 72: 0x704068, 86: 0xc58060, 100: 0xffd596 },

  // ---- smoke, dust, vapour ----
  smoke:   { 0: 0x07080d, 12: 0x191e2d, 36: 0x535c76, 50: 0x7a7d96, 74: 0xc5bac3, 100: 0xfff0e4 },
};

// The 64-bit picture has no line round anything: there a figure stands out by its own colour, as they did on the consoles of
// that age. These are its own mixtures. What is not named keeps its ramp, only bolder: by `bold` whoever fights and whatever
// they wear, by `calm` the ground and the walls behind them.
export const LOW_DYES = {
  tan:     { 0: 0x0f0507, 12: 0x2e1517, 24: 0x5c2d28, 36: 0x914b37, 48: 0xbe6b48, 60: 0xdb8a5c, 74: 0xeda877, 88: 0xf9c99a, 100: 0xffe8c4 },                 // bronze, and redder than any sand
  wrap:    { 0: 0x0c0608, 12: 0x24120f, 24: 0x452318, 36: 0x6b3a20, 48: 0x8f542b, 60: 0xb0713a, 74: 0xcf9450, 88: 0xe8ba78, 100: 0xfbe2b0 },                  // laced hide
};
export const LOW_BOLD = { bold: 1.24, calm: 1.08, behind: ['ink', 'slate', 'stone', 'sand', 'sandstone', 'wall', 'stand', 'spire', 'basalt', 'wood', 'window', 'planet', 'smoke', 'wine', 'bane', 'blain', 'fume'] };

// Dyes that belong to the gladiator. A mood touches them only lightly, so that the same person walks through every
// round. (In Wrath the gladiator, and the Eye that watches, are the only things in the picture that do not turn.)
export const OWN = ['tan', 'hero', 'hair'];          // what is wound round their feet is not among them

// A mood leans every ramp the same way, the shadows towards one colour and the lights towards another. k: how far
// (0..1). What lies behind everything is a desert seen from the air: sky (overhead), far (along the horizon) and land.
// haze: what drifts in the air. rim: the thin light along the upper edge of a figure.
export const MOODS = {
  plain:  { shade: 0x1c3350, light: 0xffe8c0, k: 0, sky: 0x12333f, far: 0xb88468, land: 0x5b4148, haze: 0x35504f, rim: 0xffe9bd },
  sand:   { shade: 0x14365a, light: 0xffe2b0, k: 0.13, sky: 0x17525e, far: 0xeaa67a, land: 0x8d5a55, haze: 0x3f5f5c, rim: 0xffe9b8 },                 // the last of the day: apricot light, blue-green shade
  dusk:   { shade: 0x0f3450, light: 0xffd8a4, k: 0.30, sky: 0x0f3d4c, far: 0xe88f68, land: 0x74464e, haze: 0x3a5a5c, rim: 0xffdca0 },                 // the title
  moon:   { shade: 0x173a5a, light: 0xd8ecd2, k: 0.36, sky: 0x0f2f44, far: 0x6fb0a4, land: 0x2d4f58, haze: 0x2c4c56, rim: 0xe0f4de },                 // turquoise stone in a clear evening
  gas:    { shade: 0x123f34, light: 0xdce6a0, k: 0.62, sky: 0x12382c, far: 0xa8b45e, land: 0x3c5238, haze: 0x33503a, rim: 0xe8f7ac },                 // bottle-green air
  gasViolet: { shade: 0x10304a, light: 0xe6e8b0, k: 0.55, sky: 0x180c30, far: 0x9a7ac0, land: 0x3a3054, haze: 0x2c2450, rim: 0xf0dcff },
  gasRed: { shade: 0x0c3444, light: 0xe8dcc0, k: 0.55, sky: 0x1c0a14, far: 0xb06a5c, land: 0x4a2c34, haze: 0x3a1c28, rim: 0xffdcb8 },
  lava:   { shade: 0x34142e, light: 0xf0ccb8, k: 0.50, sky: 0x1c1420, far: 0x8c4448, land: 0x3c2028, haze: 0x40282f, rim: 0xffc98a },                 // burnt plum; the only orange is the lava
  void:   { shade: 0x102c6a, light: 0xd6d4f0, k: 0.52, sky: 0x101c50, far: 0xc88ca8, land: 0x35407c, haze: 0x28407a, rim: 0xd4e4ff },                 // ultramarine and rose, the round out of a dream
  night:  { shade: 0x06264c, light: 0xaed2e6, k: 0.70, sky: 0x050c1a, far: 0x1c4c62, land: 0x0c1c2c, haze: 0x142c42, rim: 0xc4e2ee },
  gore:   { shade: 0x40103c, light: 0xf6bcb2, k: 1.05, sky: 0x220c20, far: 0x9a4656, land: 0x44202e, haze: 0x4a2444, rim: 0xffd2c0 },                  // the inside of a throat
  throne: { shade: 0x123040, light: 0xffd68c, k: 0.75, sky: 0x122630, far: 0xd49a4c, land: 0x5a3e30, haze: 0x3c3c30, rim: 0xffe2a0 },                 // gold in the dark
  blind:  { shade: 0x0a3150, light: 0xf6dcb4, k: 0.40, sky: 0x02040d, far: 0xe0a070, land: 0x5b4148, haze: 0x1c3a46, rim: 0xd2f4e8 },                 // under the arena, where the Eye cannot see: lamplight and deep water
  // the places of the Gyre
  cistern: { shade: 0x063a48, light: 0xd6ecd0, k: 0.42, sky: 0x01050a, far: 0x6fc0b0, land: 0x24505a, haze: 0x0e4450, rim: 0xc8fff0 },
  ribs:    { shade: 0x2a2358, light: 0xffd9a0, k: 0.40, sky: 0x060409, far: 0xe0a070, land: 0x6a4a48, haze: 0x3a2440, rim: 0xffe6c0 },
  foundry: { shade: 0x3a1434, light: 0xffc890, k: 0.44, sky: 0x080304, far: 0xff8a4a, land: 0x5a2a28, haze: 0x5a1c1a, rim: 0xffc48a },
  warren:  { shade: 0x2c1460, light: 0xf0d2c0, k: 0.44, sky: 0x050209, far: 0xb080e0, land: 0x46305a, haze: 0x341a58, rim: 0xe2c8ff },
  pens:    { shade: 0x0a3a44, light: 0xffdc98, k: 0.42, sky: 0x030607, far: 0xd89a50, land: 0x5e4430, haze: 0x2a3a34, rim: 0xffe9b0 },                 // straw and hide, by the light of torches
  blight:  { shade: 0x2c0e4c, light: 0xf2eea6, k: 0.42, sky: 0x040207, far: 0xb8b464, land: 0x483a56, haze: 0x2a2242, rim: 0xf8f4bc },                 // a sick yellow light, and violet where it does not reach
  dust:    { shade: 0x3a1c4e, light: 0xffe6b0, k: 0.26, sky: 0x0a0508, far: 0xf0b070, land: 0x8d5a48, haze: 0x5a3440, rim: 0xffeebc },                 // a desert under the ground: the light of late afternoon, plum where it does not fall
  high:    { shade: 0x4c0c8c, light: 0xa8ffe4, k: 0.86, sky: 0x12021e, far: 0xff7ad0, land: 0x50308c, haze: 0x6420a0, rim: 0xffc8ff },                 // the same place, to whoever has breathed it
  spire:   { shade: 0x101c5c, light: 0xffdc9c, k: 0.50, sky: 0x04040f, far: 0xe89468, land: 0x4c3c5c, haze: 0x1a1c4c, rim: 0xffe6b0 },                 // the dusk of the title, higher up
  lens:    { shade: 0x1c1650, light: 0xf4f2ea, k: 0.44, sky: 0x03030b, far: 0x9ac4d8, land: 0x34406a, haze: 0x1e2350, rim: 0xeafcff },                 // silver light, and violet-blue where it does not fall
  crown:   { shade: 0x0a1450, light: 0xcfdcf0, k: 0.60, sky: 0x02030b, far: 0x4c78b8, land: 0x20305c, haze: 0x101a4a, rim: 0xcfe8ff },                 // the top of the spire, for as long as its fires are out
  root:    { shade: 0x0c1c58, light: 0xffe0a8, k: 0.46, sky: 0x020309, far: 0x6fa8e0, land: 0x2a3c66, haze: 0x122058, rim: 0xffe9b8 },
  wrath:  { sky: 0x120222, far: 0x7c2440, land: 0x2c0a26, haze: 0x3a0e2c, rim: 0xffd27a },                                                            // only the air: the rest is printed in `wine` and `bane`
};

// The interface.
export const INK = {
  line: '#4f5f66', mid: '#93a09f', pale: '#c8c2ae', bone: '#f3e9d0', veil: 'rgba(6, 9, 15, 0.84)',
};
// What the numbers and bars of the interface say with a colour (all white in black and white).
export const TONES = {
  gold: '#ffd277', boon: '#9ceadb', vita: '#c9404e', 'vita-lit': '#ff9d92', breath: '#5fb3ab', 'breath-lit': '#c0eada', boss: '#8a70c4', 'boss-lit': '#cfbef2', ember: '#ffc96b',
};
