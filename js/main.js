// Bootstrap and frame loop. Imported by boot.js only after the gate opens.

import { G, loadSettings } from './state.js';
import { initGfx, applyPigment, render, resize } from './core/gfx.js';
import { Pixels } from './core/pixels.js';
import { initInput, pollInput, endFrame } from './core/input.js';
import { Audio } from './core/audio.js';
import { Game } from './game/game.js';
import { Profile } from './game/progress.js';
import { warmUp } from './game/warm.js';
import { Offline } from './core/offline.js';
import { UI } from './ui/ui.js';

// report(k): how far along the loading is, 0..1
export async function start(report) {
  loadSettings();
  Profile.load();
  initGfx(document.getElementById('game'), G.settings.quality, G.settings.picture);
  applyPigment(G.settings.colour); Pixels.bright.value = G.settings.bright;
  const fit = () => { resize(); UI.wordmark(); };
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', fit);
  initInput(document.body);
  Game.init();
  try { await warmUp(report); } catch (e) { console.warn('warm-up skipped:', e); }      // it only saves stutter: the game runs without it
  Offline.onChange = () => UI.offline();
  Offline.begin();

  document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'play') Game.setPaused(true); });
  const unlock = () => Audio.unlock();
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);

  const q = new URLSearchParams(location.search);
  if (q.has('debug')) (await import('./debug.js')).initDebug(Game, q);

  pollInput(0.001);                 // whatever was pressed while loading was not meant for the title
  let last = performance.now();
  const frame = (now) => {
    requestAnimationFrame(frame);
    const realDt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    if (G.debug && G.debug.frozen) return;       // tests drive the loop by hand
    pollInput(realDt);
    if (G.debug && G.debug.pre) G.debug.pre(realDt);
    Game.update(realDt);
    render();
    endFrame();
  };
  requestAnimationFrame(frame);
}
