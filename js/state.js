// Shared game state. Modules import G and read/write the pieces they own.

import { padLayout } from './core/padmap.js';
import { touchLayout } from './core/touchmap.js';

export const G = {
  state: 'boot',        // boot | title | intro | play | clear | armory | dead | victory | rest
  paused: false,
  time: 0,              // game time (scaled)
  dt: 0, realDt: 0,
  timeScale: 1,
  hitstop: 0,
  slowmo: 0,
  arena: null, space: null,
  player: null,
  enemies: [], dying: [], projectiles: [], pickups: [], hazards: [],
  game: null,           // the game controller (set by game.js)
  platforms: null,      // active platform set in abyss rounds, else null
  run: null,            // current run (rounds, credits, upgrade levels, boons, stats)
  round: null,          // active round director
  hall: null,           // while the gladiator rests under the arena: { name, where, prompt } (game/rest.js)
  settings: null,
  debug: false,
};

const KEY = 'imperium-gladiator.settings.v1';
const BEST = 'imperium-gladiator.best.v1';

export const DEFAULT_SETTINGS = {
  master: 0.8, sfx: 1.0, music: 0.6,
  theme: 'devourer',                // what plays on the title screen and in the menus (core/music.js), or 'off'
  heard: 1,                         // which music these were saved under: a new theme is heard by everybody once, but for those who want none
  shake: 1.0,
  colour: 'full',                   // 'full', or one of the PIGMENTS of config.js: the picture in black and white
  bright: 1,                        // 0.8 to 1.6: a curve over the finished picture
  quality: 'high',
  picture: 'smooth',                // 'smooth' (cel shading), 'retro' (as on a console of 1996), 'pixel' or 'big pixel' (core/pixels.js)
  look: 2,                          // which look of the game these were saved under: a new one is shown to everybody once
  vibration: true,
  aimAssist: true,
  damageNumbers: true,
  foeBars: true,
  shoulder: false, camFar: 'middle', camSpeed: 1, camFlip: false,      // the camera behind the gladiator, in the 64-bit picture only (js/game/shoulder.js)
  touchHints: true,
  pad: null, padStick: 'left',      // which gamepad button does what (core/padmap.js), and which stick moves
  touch: null,                      // the buttons on the glass: places, sizes and names (core/touchmap.js)
};

export function loadSettings() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { s = {}; }
  if (s.look !== DEFAULT_SETTINGS.look) { delete s.picture; s.look = DEFAULT_SETTINGS.look; }
  if (s.heard !== DEFAULT_SETTINGS.heard) { if (s.theme !== 'off') delete s.theme; s.heard = DEFAULT_SETTINGS.heard; }
  G.settings = { ...DEFAULT_SETTINGS, ...s, pad: padLayout(s.pad), touch: touchLayout(s.touch) };
  G.settings.bright = Math.min(1.6, Math.max(0.8, +G.settings.bright || 1));
  return G.settings;
}
export function saveSettings() {
  try { localStorage.setItem(KEY, JSON.stringify(G.settings)); } catch (e) { /* storage unavailable */ }
}
export function loadBest() {
  try { return JSON.parse(localStorage.getItem(BEST) || 'null'); } catch (e) { return null; }
}
export function clearBest() { try { localStorage.removeItem(BEST); } catch (e) { /* storage unavailable */ } }
// what a run is called once its first ten rounds are won and the gladiator stays: Run+, Run++, ...
export const runName = (plus) => (plus > 3 ? `Run+${plus}` : 'Run' + '+'.repeat(plus));
export function saveBest(b) {
  try { localStorage.setItem(BEST, JSON.stringify(b)); } catch (e) { /* storage unavailable */ }
}
