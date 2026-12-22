// Imperium Gladiator — global configuration and tuning.
// Bump VERSION on every release; it is shown on the title screen and in Settings.

export const VERSION = '0.1.0';
export const BUILD_DATE = '2026-12-22';
export const BUILD_NAME = 'First Blood';

// SHA-256 of the boot password (lower-cased, trimmed). Change with:
//   node tools/set-password.mjs "new password"
// This is a client-side gate: it keeps casual visitors out, it is not real security.
export const PASS_HASH = '5aabe6e0fc76d252fa6cf1ddbbe79298da4914af6b576d46d140c616abdcd878';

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
  rollCost: 40,
  staminaRegen: 34,      // per second, after a short pause
  staminaDelay: 0.45,
  jumpVel: 9.6,
  gravity: 27,
  hurtIFrames: 0.7,
};

export const RUN_LENGTH = 10; // rounds per run; the last one is the boss

export const PIGMENTS = {
  ash:       { name: 'Ash',       h: 220, s: 0.06 },
  bone:      { name: 'Bone',      h: 42,  s: 0.20 },
  blood:     { name: 'Blood',     h: 356, s: 0.62 },
  verdigris: { name: 'Verdigris', h: 162, s: 0.34 },
  void:      { name: 'Void',      h: 262, s: 0.38 },
};
