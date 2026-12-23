// The colours of the world.
//
// Everything is modelled in greys. A dye is a hand-mixed ramp that says which colour each grey becomes once
// the light has fallen on it, from the deepest shadow (0) to the brightest light (100): shadows lean to violet,
// lights to old ivory. gfx.js looks every pixel up in the ramp of its surface as the very last step, so the
// picture can be shown in black and white at any moment: it is there, underneath.
//
// The rule that holds it together: the world is muted, and nothing in it is as saturated as a fire, a shot,
// a pool of acid or the eyes of a beast. Those are the ACCENT colours in config.js, and they are never dyed.

// name: { grey in per cent: colour }. The first two are fixed: the line round a figure, and whatever was given no dye.
export const DYES = {
  ink:     { 0: 0x07040d, 30: 0x3b3350, 100: 0xe9e2ea },
  slate:   { 0: 0x09070f, 12: 0x211c2d, 24: 0x413a4e, 36: 0x60596b, 48: 0x7e7888, 60: 0x9e96a4, 74: 0xc5bac3, 88: 0xecddd8, 100: 0xfff6e7 },

  // ---- the arena ----
  stone:   { 0: 0x080710, 10: 0x171526, 20: 0x2e2d42, 32: 0x4b5066, 45: 0x6a768a, 60: 0x8e9ea7, 78: 0xbecabf, 100: 0xf8f5de },
  sand:    { 0: 0x0a0710, 12: 0x221b2f, 24: 0x45384f, 36: 0x685761, 48: 0x8b7567, 60: 0xac957c, 74: 0xcfba98, 88: 0xeedfbb, 100: 0xfff7da },                 // bone-rose, not yellow: skin, brass and torchlight must not sink into it
  wall:    { 0: 0x090711, 12: 0x1f1c2f, 24: 0x3e3a53, 36: 0x5b5972, 48: 0x78798e, 60: 0x9599a7, 74: 0xb4bfbf, 88: 0xe1e2d1, 100: 0xfcf8df },
  stand:   { 0: 0x0a070f, 12: 0x231b2c, 24: 0x44394e, 36: 0x63586b, 48: 0x837686, 60: 0xa295a1, 74: 0xcab9b6, 88: 0xeadfd0, 100: 0xfef7e1 },
  spire:   { 0: 0x05040b, 6: 0x0d0b18, 12: 0x1b1a2e, 24: 0x363a54, 36: 0x4f5c76, 48: 0x6a7f92, 60: 0x86a0a9, 74: 0xaac4c0, 88: 0xd6e5d2, 100: 0xf7f9df },
  basalt:  { 0: 0x060409, 12: 0x181118, 24: 0x2b232e, 36: 0x443841, 48: 0x5d4f55, 74: 0x9a8a88, 100: 0xe8dccf },                                               // burnt rock: no orange of its own, the lava throws that
  bone:    { 0: 0x0a070f, 12: 0x241b2a, 24: 0x463949, 36: 0x695761, 48: 0x897673, 60: 0xa69786, 74: 0xc8bca0, 88: 0xebe0c0, 100: 0xfef7dc },
  chalk:   { 0: 0x09070f, 12: 0x1f1c2c, 24: 0x3f3b51, 36: 0x5f5c75, 48: 0x7d7b94, 60: 0x9a9cb2, 74: 0xbcbdcd, 88: 0xe0e1e6, 100: 0xf9f7f2 },                 // the bone the Imperium wears: cold, so that ivory is the gladiator's
  brass:   { 0: 0x0c060e, 12: 0x2b1821, 24: 0x543534, 36: 0x785641, 48: 0x967750, 60: 0xb19763, 74: 0xd1bb83, 88: 0xefe0ad, 100: 0xfff8d5 },
  iron:    { 0: 0x07060f, 12: 0x181a2c, 26: 0x343c54, 42: 0x5a687e, 60: 0x8c9dab, 80: 0xc6d2d2, 100: 0xfaffff },
  patina:  { 0: 0x0b0710, 14: 0x2a1a26, 28: 0x4f3a36, 42: 0x786048, 58: 0xa58c62, 76: 0xcfba86, 100: 0xfcf0bc },
  husk:    { 0: 0x0a060e, 12: 0x241a29, 24: 0x46323f, 36: 0x694e55, 48: 0x8a6c68, 60: 0xa98d7c, 74: 0xcab396, 88: 0xe8d9b8, 100: 0xfbf3d6 },
  rust:    { 0: 0x0d060d, 12: 0x2b1923, 24: 0x543537, 36: 0x79524a, 48: 0x9c715e, 60: 0xba9176, 74: 0xd7b798, 88: 0xf0dec1, 100: 0xfff7de },
  wood:    { 0: 0x0c060e, 12: 0x291a24, 24: 0x4e373a, 36: 0x70564d, 48: 0x907562, 60: 0xae9579, 74: 0xd0ba96, 88: 0xede0bf, 100: 0xfff7dc },
  window:  { 0: 0x1a0f1a, 40: 0x7c5440, 70: 0xcf9f5a, 100: 0xffe09c },
  eyeball: { 0: 0x0b060f, 12: 0x251b29, 24: 0x4a3846, 36: 0x6d565b, 48: 0x8d756d, 60: 0xa89684, 74: 0xc8bca0, 88: 0xeae1c0, 100: 0xfff7d9 },
  iris:    { 0: 0x090615, 12: 0x20193f, 24: 0x3f3470, 36: 0x5f50a0, 48: 0x806cca, 60: 0x9a86e6, 74: 0xb3a0f8, 88: 0xc5b5ff, 100: 0xd2c4ff },
  gaze:    { 0: 0x090a24, 25: 0x1d2268, 55: 0x3d48b4, 80: 0x6b78e6, 100: 0xb9c4ff },                                                // the iris of the Eye: a cold blue-violet, bluer than the light in the Widow
  planet:  { 0: 0x0a0611, 12: 0x241a31, 24: 0x463754, 36: 0x6a5471, 48: 0x8c7389, 60: 0xaf919e, 74: 0xd5b6b3, 88: 0xf4dcca, 100: 0xfff7df },

  // ---- flesh and dress. The first three belong to the gladiator, and to nobody else in the world ----
  tan:     { 0: 0x10050b, 12: 0x331821, 24: 0x633638, 36: 0x91574b, 48: 0xba795f, 60: 0xd89b75, 74: 0xedc098, 88: 0xfae2c0, 100: 0xfff7de },
  hero:    { 0: 0x02090f, 12: 0x031922, 24: 0x062e38, 36: 0x08444d, 48: 0x0e5c62, 60: 0x1a7577, 74: 0x2b908e, 88: 0x4aaaa3, 100: 0x74bfb4 },                 // darker than its greys, so that his white cloth comes out turquoise and not mint
  hair:    { 0: 0x0d060c, 12: 0x281b22, 24: 0x4d383a, 36: 0x6f564e, 48: 0x907564, 60: 0xaf947d, 74: 0xd0b99c, 88: 0xeedfc2, 100: 0xfff7de },
  skin:    { 0: 0x0f070e, 12: 0x2c1a26, 24: 0x533a44, 36: 0x795a5e, 48: 0x9b7b76, 60: 0xb99b8d, 74: 0xd6bda8, 88: 0xefdfc8, 100: 0xfef6e0 },
  umber:   { 0: 0x0d060d, 12: 0x2a161f, 24: 0x4c2c30, 36: 0x6c443f, 48: 0x8c604f, 60: 0xa97e64, 74: 0xc9a684, 88: 0xe8d0ab, 100: 0xfaecc8 },
  pallor:  { 0: 0x0a070f, 12: 0x211c2c, 24: 0x413a4d, 36: 0x61586a, 48: 0x827783, 60: 0xa39699, 74: 0xc6bbb2, 88: 0xe9e0ce, 100: 0xfef7e1 },
  leather: { 0: 0x0e060c, 12: 0x2b1922, 24: 0x523637, 36: 0x75544a, 48: 0x96735e, 60: 0xb49377, 74: 0xd3b999, 88: 0xefdfc2, 100: 0xfff7de },
  crimson: { 0: 0x13040b, 12: 0x3c0d1e, 24: 0x6e2235, 36: 0x9c3b48, 48: 0xc15b5c, 60: 0xdb8174, 74: 0xeeae96, 88: 0xfddabe, 100: 0xfff7de },
  tyrian:  { 0: 0x0b0611, 12: 0x251933, 24: 0x48325c, 36: 0x6b4e82, 48: 0x8b6ca0, 60: 0xab8db8, 74: 0xceb3cf, 88: 0xf4dbdd, 100: 0xfff6e3 },
  indigo:  { 0: 0x060810, 12: 0x191d32, 24: 0x343c59, 36: 0x4f5b7c, 48: 0x6b7b9a, 60: 0x899ab4, 74: 0xaebfce, 88: 0xd5e4e2, 100: 0xf7f8e8 },
  ochre:   { 0: 0x0d070d, 12: 0x2c1c20, 24: 0x563832, 36: 0x7c573f, 48: 0x9b774f, 60: 0xb79764, 74: 0xd5ba86, 88: 0xefdfb2, 100: 0xfdf6d4 },
  verdigris: { 0: 0x060a12, 12: 0x12212b, 26: 0x2a4450, 42: 0x4d6a72, 58: 0x7b9696, 76: 0xb0c4b6, 100: 0xeff4da },
  rag:     { 0: 0x0a070d, 12: 0x231c27, 24: 0x463943, 36: 0x6a5856, 48: 0x887869, 60: 0xa59781, 74: 0xc8bc9f, 88: 0xeae0c2, 100: 0xfef7de },

  // ---- the beasts ----
  tiger:   { 0: 0x08050f, 10: 0x1b1330, 22: 0x3a3057, 36: 0x625a82, 52: 0x9089a6, 68: 0xbdb6bf, 84: 0xe2dccb, 100: 0xfffae4 },
  gum:     { 0: 0x11050a, 12: 0x321620, 24: 0x5f2d39, 36: 0x8a4850, 48: 0xae6767, 60: 0xcb877e, 74: 0xe5b19f, 88: 0xf8dbc5, 100: 0xfff7df },
  shark:   { 0: 0x050812, 10: 0x0e1728, 22: 0x223448, 36: 0x415768, 52: 0x6d8290, 68: 0xa3aeb0, 84: 0xd3d5c6, 100: 0xf8f6e2 },
  pearl:   { 0: 0x07050f, 8: 0x130f2a, 18: 0x2a2352, 30: 0x4c437c, 45: 0x71709e, 60: 0x94a5b6, 74: 0xc3cdc4, 88: 0xf0e6d8, 100: 0xfffaf0 },      // grey-violet, then green, then cream: what mother-of-pearl does
  porcelain: { 0: 0x120a1c, 20: 0x3e3056, 40: 0x7a6a8c, 60: 0xb9a9b4, 80: 0xecdcd2, 100: 0xfffaf0 },
  worm:    { 0: 0x0a070f, 12: 0x241b2c, 24: 0x47394a, 36: 0x6a5760, 48: 0x8b776f, 60: 0xaa9880, 74: 0xccbd9a, 88: 0xecdfbc, 100: 0xfffbdd },
  abyss:   { 0: 0x05040f, 5: 0x0f0c28, 12: 0x1c1c42, 24: 0x363a72, 42: 0x5a68a4, 64: 0x94aac4, 100: 0xeef4ea },
  maw:     { 0: 0x10050d, 6: 0x3c0f24, 14: 0x651c36, 30: 0x984052, 48: 0xbd6670, 62: 0xd58c86, 80: 0xefbaa6, 100: 0xffe8d2 },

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
  smoke:   { 0: 0x09070f, 12: 0x211c2d, 36: 0x60596b, 50: 0x847b8c, 74: 0xc5bac3, 100: 0xfff0e4 },
};

// Dyes that belong to the gladiator. A mood touches them only lightly, so that the same person walks through every
// round. (In Wrath the gladiator, and the Eye that watches, are the only things in the picture that do not turn.)
export const OWN = ['tan', 'hero', 'hair'];

// A mood leans every ramp the same way, the shadows towards one colour and the lights towards another. k: how far
// (0..1). sky: what lies behind everything, and haze: what drifts in it. rim: the thin light along the upper edge of a figure.
export const MOODS = {
  plain:  { shade: 0x3a2a5a, light: 0xf2dfae, k: 0, sky: 0x15131f, haze: 0x2e2740, rim: 0xffe9bd },
  sand:   { shade: 0x2c2468, light: 0xffe6bc, k: 0.22, sky: 0x171527, haze: 0x342a4c, rim: 0xffe6b0 },                 // late dusk: ivory light, ink-violet shade
  moon:   { shade: 0x1a2c5e, light: 0xd2ecdc, k: 0.40, sky: 0x101a2a, haze: 0x2a3a50, rim: 0xd8f4ea },                 // moonlit slate
  gas:    { shade: 0x123a32, light: 0xd4e2a4, k: 0.64, sky: 0x0d1d18, haze: 0x2c4038, rim: 0xe2f7b4 },                 // bottle-green air
  lava:   { shade: 0x40142f, light: 0xf0d0c2, k: 0.52, sky: 0x1c0f18, haze: 0x40242f, rim: 0xffc98a },                 // burnt plum; the only orange is the lava
  void:   { shade: 0x182660, light: 0xc6d0f2, k: 0.56, sky: 0x0a0c20, haze: 0x1f2b56, rim: 0xc9dcff },                 // ultramarine, the round out of a dream
  night:  { shade: 0x06224e, light: 0xb0d0ee, k: 0.70, sky: 0x060a18, haze: 0x161f40, rim: 0xc4dcff },
  gore:   { shade: 0x3a1542, light: 0xf0d4e0, k: 0.52, sky: 0x1a0f2a, haze: 0x3e2650, rim: 0xffdcd0 },                 // bruised rose, the inside of a throat
  throne: { shade: 0x201a5a, light: 0xffd896, k: 0.56, sky: 0x181020, haze: 0x40283a, rim: 0xffe2a4 },                 // candle gold and night blue
  wrath:  { sky: 0x120222, haze: 0x3a0e2c, rim: 0xffd27a },                                                            // only the air: the rest is printed in `wine` and `bane`
};

// The interface.
export const INK = {
  ink: '#0d0a15', ink2: '#17131f', ink3: '#2b2438', line: '#5d5369', mid: '#9c93a3', pale: '#c4bbb0', bone: '#efe7d4', veil: 'rgba(9, 6, 15, 0.84)',
};
// What the numbers and bars of the interface say with a colour (all white in black and white).
export const TONES = {
  gold: '#ffd277', boon: '#9ceadb', vita: '#c9404e', 'vita-lit': '#ff9d92', breath: '#5fb3ab', 'breath-lit': '#c0eada', boss: '#8a70c4', 'boss-lit': '#cfbef2', wine: '#a02c4a', ember: '#ffc96b',
};
