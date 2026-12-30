// Bootstrap and frame loop. Imported by boot.js only after the gate opens.

import { Pace } from './core/pace.js';
import { G, loadSettings } from './state.js';
import { initGfx, applyPigment, render, resize } from './core/gfx.js';
import { Pixels } from './core/pixels.js';
import { initInput, pollInput, endFrame } from './core/input.js';
import { Audio } from './core/audio.js';
import { Music } from './core/music.js';
import { Awake } from './core/awake.js';
import { Jumbotron } from './world/jumbotron.js';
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
  if (window.__sound) Audio.unlock();             // the hand at the gate has allowed it already: the title comes with its theme
  Game.init();
  try { await warmUp(report); } catch (e) { console.warn('warm-up skipped:', e); }      // it only saves stutter: the game runs without it
  Audio.fetch();
  Offline.onChange = () => UI.offline();
  Offline.begin();

  const away = () => { if ((G.state === 'play' || G.state === 'rest') && !G.paused) Game.setPaused(true); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) Audio.unlock(); else { away(); Audio.sleep(); } });
  window.addEventListener('blur', away);          // another window has the keys now, though this one may still be in view
  // sound and a lit screen are given only to a hand: some browsers count it when it comes down, others when it lifts
  const hand = (e) => { Audio.unlock(e); Awake.tick(true); };
  for (const e of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(e, hand);

  const q = new URLSearchParams(location.search);
  if (q.has('debug')) (await import('./debug.js')).initDebug(Game, q);

  pollInput(0.001);                 // whatever was pressed while loading was not meant for the title
  let last = performance.now();
  const frame = (now) => {
    requestAnimationFrame(frame);
    const took = now - last, realDt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    if (G.debug && G.debug.frozen) return;       // tests drive the loop by hand
    pollInput(realDt);
    if (G.debug && G.debug.pre) G.debug.pre(realDt);
    Game.update(realDt);
    Awake.tick(); UI.hush(); Music.tick(UI.has('settings'));
    render(); Jumbotron.film();
    if ((G.state === 'play' || G.state === 'intro' || G.hall) && !G.paused) Pace.tick(took);
    endFrame();
  };
  requestAnimationFrame(frame);
}
