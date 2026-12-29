// What the gladiator wears. They walk into the pit with a loincloth and their own skin; every level
// of the Armour upgrade buckles on the next piece, so the figure in the pit always shows what has
// been bought. The looks are the same vocabulary the rivals are dressed from (LOOKS in humanoid.js).

const BARE = {
  skin: 0.8, armor: 0.97, trim: 0.5, leather: 0.17, cloth: 0.96, dark: 0.07, hair: 0.12,
  helm: 'hair', chest: 'bare', bracers: 'none', pauldron: 'none', skirt: 'loin', greaves: 'none', legs: 'bare', boot: 0.72, bulk: 1.24, sash: true,
  // sunburnt skin, ivory plate, and a turquoise nobody else in the pit wears: the colour of the gladiator's own bolts
  dye: { sk: 'tan', ar: 'bone', tr: 'brass', cl: 'hero', pl: 'hero', ca: 'hero', bt: 'wrap' },
};
export const KIT = [
  { name: 'Bare skin', wear: {} },
  { name: 'Leather harness', wear: { chest: 'harness', bracers: 'leather' } },
  { name: 'Plated sleeve', wear: { pauldron: 'R', manica: 'R', skirt: 'pteruges', cloth: 0.78 } },
  { name: 'Greaves', wear: { greaves: 'both', boot: 0.24 } },
  { name: 'Crested helm', wear: { helm: 'crest', plume: 1.4 } },
  { name: 'Breastplate', wear: { chest: 'plate' } },
  { name: "Victor's mantle", wear: { pauldron: 'both', cape: 'tatters', capeV: 0.56 } },
];
export const KIT_MAX = KIT.length - 1;
export const playerLook = (level = 0) => Object.assign({}, BARE, ...KIT.slice(0, Math.min(KIT_MAX, Math.max(0, level)) + 1).map((k) => k.wear));
