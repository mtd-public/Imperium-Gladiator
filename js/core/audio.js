// The effects and the ambience. Some effects are recorded (recordings.js, sounds/); all others are synthesised with WebAudio, here.
// Call Audio.unlock() from a user gesture before anything can play, and whenever one comes: phones stop the sound at will.

import { G } from '../state.js';
import { rand, clamp01 } from './util.js';
import { RECORDINGS, bring } from './recordings.js';

let ctx = null, master = null, sfxBus = null, musicBus = null, noiseBuf = null;
let ambient = null;
let clock = -1, moved = 0;                       // the sound's own clock, and when it last moved
let tried = 0, fails = 0, restarts = 0;

function ensure() {
  if (ctx) return true;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  try {
    ctx = window.__sound || new AC(); window.__sound = null;
  } catch (e) { return false; }
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.18;
  master = ctx.createGain();
  sfxBus = ctx.createGain(); musicBus = ctx.createGain();
  sfxBus.connect(master); musicBus.connect(master);
  master.connect(comp); comp.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const mine = ctx;       // a call or an alarm is over: go on by yourself, if the phone lets you
  ctx.onstatechange = () => { if (ctx === mine && ctx.state !== 'running' && ctx.state !== 'closed' && !document.hidden) ctx.resume().catch(() => {}); };
  Audio.applyVolumes();
  for (const f in bytes) decode(f);
  return true;
}
// Begin again with a new sound engine: one that a phone has cut off can stay dumb for good.
function restart() {
  const had = !!ambient;
  ctx.close().catch(() => {});
  ctx = ambient = null; clock = -1; moved = performance.now();
  for (const k in lastPlayed) delete lastPlayed[k];
  if (ensure() && had) Audio.startAmbient();
}

// one enveloped oscillator
function tone(type, f0, f1, dur, vol, o = {}) {
  const t = ctx.currentTime + (o.delay || 0);
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(1, f0), t);
  if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + (o.attack ?? 0.005));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g); g.connect(o.bus || sfxBus);
  osc.start(t); osc.stop(t + dur + 0.02);
}
// filtered noise burst
function noise(dur, vol, o = {}) {
  const t = ctx.currentTime + (o.delay || 0);
  const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const f = ctx.createBiquadFilter(); f.type = o.type || 'bandpass';
  f.frequency.setValueAtTime(o.f0 ?? 1200, t);
  if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + dur);
  f.Q.value = o.q ?? 1;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + (o.attack ?? 0.004));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(o.bus || sfxBus);
  src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.02);
}

// ---- the recorded ones ----
const bytes = {}, takes = {};                    // by file: what has come but is not decoded yet; and { buf, from }: from where it can be heard
function decode(f) {
  const done = (buf) => { takes[f] ??= { buf, from: opening(buf) }; delete bytes[f]; }, p = ctx.decodeAudioData(bytes[f].slice(0), done, () => {});
  if (p && p.catch) p.catch(() => {});           // it cannot be played here: the synthesised one stays
}
// Where the silence at its beginning is over. How much of it there is differs from one browser's decoder to the next
function opening(buf) {
  const D = Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c)); let top = 0, i = 0;
  for (const d of D) for (const v of d) top = Math.max(top, Math.abs(v));
  while (i < buf.length && D.every((d) => Math.abs(d[i]) < top * 0.05)) i++;
  return Math.max(0, i / buf.sampleRate - 0.004);
}
function recorded(q, R) {
  const t = ctx.currentTime, src = ctx.createBufferSource(), g = ctx.createGain(), v = R.vary || 0;
  src.buffer = q.buf; src.playbackRate.value = 1 + rand(-v, v);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(R.vol, t + 0.004);
  src.connect(g); g.connect(sfxBus); src.start(t, q.from + (R.skip || 0));
}

const SOUNDS = {
  swing: (p = 1) => noise(0.13, 0.22, { f0: 900 * p, f1: 2600 * p, q: 1.5 }),
  anvil: (k = 1) => { tone('triangle', 1980, 1960, 0.9, 0.05 * k); tone('sine', 3130, 3120, 0.6, 0.03 * k); tone('square', 660, 640, 0.07, 0.03 * k); noise(0.05, 0.1 * k, { f0: 3200, q: 1 }); },      // the smith under the arena; k: how near
  drip: (k = 1) => { const f = 900 + Math.random() * 500; tone('sine', f, f * 1.9, 0.09, 0.12 * k); tone('sine', f * 0.5, f * 0.86, 0.32, 0.05 * k, { delay: 0.05 }); },
  above: () => { noise(3.2, 0.34, { f0: 170, f1: 90, type: 'lowpass', attack: 1.1 }); tone('sine', 44, 32, 2.6, 0.24, { attack: 0.8 }); },          // the stands, heard through all that stone
  well: () => { [392, 523.3, 659.3, 784].forEach((f, i) => { tone('sine', f, f, 2.4, 0.07, { delay: i * 0.13, attack: 0.03 }); tone('triangle', f * 2, f * 2, 1.4, 0.02, { delay: i * 0.13 }); }); noise(1.4, 0.05, { f0: 1800, f1: 500, q: 0.8, attack: 0.3 }); },
  staves: (k = 1) => { tone('triangle', 420, 250, 0.09, 0.2 * k); noise(0.05, 0.16 * k, { f0: 1500, q: 1.4 }); },
  heavySwing: () => noise(0.24, 0.3, { f0: 420, f1: 1500, q: 1.2 }),
  punch: () => { noise(0.07, 0.4, { f0: 500, type: 'lowpass' }); tone('sine', 170, 70, 0.1, 0.5); },
  hit: () => { noise(0.09, 0.5, { f0: 1700, f1: 500, q: 0.8 }); tone('triangle', 240, 80, 0.12, 0.45); },
  heavyHit: () => { noise(0.16, 0.6, { f0: 900, f1: 200, type: 'lowpass' }); tone('sine', 150, 42, 0.24, 0.7); },
  clang: () => { tone('square', 1900, 1500, 0.16, 0.12); tone('triangle', 2900, 2500, 0.25, 0.12); noise(0.05, 0.3, { f0: 5000, type: 'highpass' }); },
  // a blade meeting a bolt: a hard edge, a long clear ring, and the bolt going away again
  parry: () => { noise(0.04, 0.6, { f0: 7000, type: 'highpass' }); noise(0.12, 0.5, { f0: 1500, f1: 420, q: 0.7 }); tone('square', 880, 860, 0.1, 0.16); tone('triangle', 1760, 1745, 0.95, 0.24); tone('sine', 2637, 2620, 0.8, 0.14); tone('sine', 5274, 5230, 0.4, 0.06); tone('sine', 130, 58, 0.18, 0.55); },
  perfect: () => { noise(0.34, 0.2, { f0: 600, f1: 5200, q: 1.1, attack: 0.05 }); tone('sine', 1174, 1760, 0.3, 0.1, { delay: 0.04 }); tone('triangle', 2349, 2340, 0.4, 0.05, { delay: 0.1 }); },
  stagger: () => { noise(0.05, 0.6, { f0: 2600, f1: 900, q: 0.6 }); noise(0.3, 0.55, { f0: 520, f1: 110, type: 'lowpass' }); tone('sine', 176, 38, 0.34, 0.8); tone('triangle', 620, 300, 0.22, 0.14, { delay: 0.03 }); },
  block: () => { noise(0.035, 0.42, { f0: 5200, type: 'highpass' }); tone('square', 980, 640, 0.09, 0.13); tone('triangle', 1480, 1210, 0.2, 0.13); noise(0.09, 0.34, { f0: 900, f1: 320, q: 0.8 }); },
  thud: () => { noise(0.08, 0.5, { f0: 900, f1: 180, type: 'lowpass' }); tone('sine', 150, 70, 0.1, 0.4); },
  guard: () => { noise(0.07, 0.13, { f0: 1700, f1: 2600, q: 1.4 }); tone('triangle', 1240, 1320, 0.07, 0.03); },
  kick: () => { noise(0.16, 0.3, { f0: 380, f1: 1300, q: 1, attack: 0.03 }); tone('sine', 120, 82, 0.1, 0.22, { delay: 0.05 }); },
  gather: () => { noise(0.5, 0.16, { f0: 300, f1: 2400, q: 1.6, attack: 0.3 }); tone('sawtooth', 70, 150, 0.6, 0.07); },
  brim: () => { tone('triangle', 1568, 1560, 0.32, 0.16); tone('sine', 2349, 2340, 0.4, 0.1); noise(0.03, 0.3, { f0: 6500, type: 'highpass' }); },
  brace: () => { tone('square', 720, 560, 0.06, 0.09); noise(0.05, 0.24, { f0: 2400, q: 2 }); },
  beat: (n = 1) => { const f = 880 * [1, 1, 1.189, 1.498][Math.min(3, n)]; tone('triangle', f, f, 0.12, 0.1); tone('sine', f * 2, f * 2, 0.08, 0.05); },
  deflect: () => { noise(0.05, 0.5, { f0: 6200, type: 'highpass' }); tone('square', 1240, 1900, 0.07, 0.14); tone('triangle', 2637, 2600, 0.75, 0.2); tone('sine', 3951, 3920, 0.6, 0.12); tone('sine', 1318, 1310, 0.5, 0.14); tone('sawtooth', 420, 2100, 0.16, 0.12, { delay: 0.03 }); },
  break: () => { noise(0.3, 0.5, { f0: 3800, f1: 900, q: 0.7 }); tone('square', 900, 180, 0.2, 0.2); tone('triangle', 2400, 700, 0.28, 0.15, { delay: 0.03 }); },
  hurt: () => { tone('sawtooth', 320, 90, 0.22, 0.38); noise(0.14, 0.4, { f0: 700, type: 'lowpass' }); },
  roll: () => noise(0.24, 0.2, { f0: 500, f1: 1400, q: 0.8 }),
  jump: () => tone('sine', 220, 480, 0.13, 0.22),
  land: () => { noise(0.1, 0.32, { f0: 320, type: 'lowpass' }); tone('sine', 110, 55, 0.1, 0.35); },
  stomp: () => { noise(0.13, 0.6, { f0: 700, f1: 160, type: 'lowpass' }); tone('sine', 140, 38, 0.22, 0.75); noise(0.06, 0.4, { f0: 5200, q: 1.2 }); tone('triangle', 2350, 1500, 0.16, 0.13, { delay: 0.012 }); tone('square', 1420, 900, 0.08, 0.08, { delay: 0.02 }); },
  step: () => noise(0.04, 0.07, { f0: 650, type: 'lowpass' }),
  pickup: () => { tone('triangle', 520, 520, 0.07, 0.22); tone('triangle', 780, 780, 0.1, 0.22, { delay: 0.06 }); },
  coin: () => { tone('square', 1320, 1320, 0.05, 0.1); tone('square', 1760, 1760, 0.09, 0.1, { delay: 0.05 }); },
  // a stone that is being held: struck gold, a step higher each time (k: how far it is won)
  climb: (k = 0) => { const f = 293.66 * 2 ** ([0, 1, 5, 7, 8, 12, 13, 17, 19, 20, 24, 24][Math.floor(clamp01(k) * 11)] / 12); tone('triangle', f, f, 0.34, 0.2); tone('sine', f * 2.76, f * 2.76, 0.2, 0.07); },
  heal: () => { tone('sine', 440, 660, 0.25, 0.25); tone('sine', 660, 990, 0.3, 0.18, { delay: 0.1 }); },
  laser: () => { tone('sawtooth', 1700, 240, 0.13, 0.2); tone('square', 2400, 500, 0.07, 0.1); },
  arc: () => SOUNDS.laser(),          // lightning, from one foe to the next
  bolt: () => { noise(0.1, 0.55, { f0: 1300, f1: 300, type: 'lowpass' }); tone('square', 210, 55, 0.16, 0.4); },
  empty: () => tone('square', 180, 150, 0.05, 0.16),
  throw: () => noise(0.2, 0.26, { f0: 1500, f1: 500, q: 2 }),
  thunk: () => { tone('sine', 190, 60, 0.12, 0.5); noise(0.05, 0.35, { f0: 2400, q: 1 }); },
  explode: () => { noise(0.75, 0.95, { f0: 1600, f1: 60, type: 'lowpass' }); tone('sine', 110, 26, 0.6, 0.95); noise(0.2, 0.4, { f0: 4000, type: 'highpass' }); },
  crate: () => { noise(0.12, 0.6, { f0: 1900, f1: 500, q: 0.9 }); noise(0.2, 0.3, { f0: 3800, f1: 1500, q: 1.6, delay: 0.03 }); tone('triangle', 300, 110, 0.1, 0.35); },
  crumble: () => { noise(0.5, 0.7, { f0: 700, f1: 120, type: 'lowpass' }); noise(0.35, 0.25, { f0: 2300, f1: 600, q: 0.8, delay: 0.06 }); tone('sine', 90, 36, 0.35, 0.6); },
  pop: () => { noise(0.08, 0.35, { f0: 1300, f1: 3000, q: 1.2 }); tone('sine', 420, 190, 0.09, 0.2); },
  fuse: () => tone('square', 1500, 1500, 0.035, 0.09),
  fire: () => noise(0.55, 0.36, { f0: 700, f1: 2000, q: 0.5 }),
  spike: () => { noise(0.08, 0.38, { f0: 3400, q: 2 }); tone('square', 650, 1350, 0.07, 0.14); },
  saw: () => tone('sawtooth', 520, 780, 0.12, 0.07),
  zap: () => { tone('sawtooth', 110, 55, 0.3, 0.26); noise(0.26, 0.3, { f0: 3200, q: 4 }); },
  gate: () => { tone('sawtooth', 62, 44, 0.85, 0.32); noise(0.85, 0.22, { f0: 280, q: 2 }); tone('square', 120, 90, 0.08, 0.2, { delay: 0.8 }); },
  rumble: () => { noise(1.3, 0.55, { f0: 110, type: 'lowpass' }); tone('sine', 44, 30, 1.2, 0.6); },
  growl: () => { tone('sawtooth', 96, 58, 0.45, 0.32); noise(0.4, 0.18, { f0: 380, q: 3 }); },
  moan: (k = 1) => { const f = 118 + Math.random() * 46; tone('sawtooth', f, f * 0.72, 1.3, 0.09 * k, { attack: 0.35 }); tone('triangle', f * 1.5, f * 1.04, 1.1, 0.07 * k, { attack: 0.4 }); noise(1, 0.05 * k, { f0: 620, f1: 340, q: 2.4, attack: 0.3 }); },
  roar: () => { tone('sawtooth', 150, 62, 0.75, 0.45); tone('square', 78, 46, 0.8, 0.28); noise(0.7, 0.4, { f0: 650, f1: 260, q: 1.2 }); },
  bossRoar: () => { tone('sawtooth', 92, 34, 1.5, 0.6); tone('square', 50, 30, 1.6, 0.42); noise(1.5, 0.5, { f0: 480, f1: 140, q: 0.9 }); },
  hiss: () => noise(0.4, 0.26, { f0: 5200, f1: 2800, q: 1.4 }),
  skitter: () => { for (let i = 0; i < 4; i++) noise(0.025, 0.12, { f0: 3000 + i * 300, q: 5, delay: i * 0.035 }); },
  splash: () => noise(0.36, 0.34, { f0: 950, f1: 280, q: 0.6 }),
  mire: () => { noise(0.5, 0.5, { f0: 520, f1: 130, q: 0.8 }); tone('sine', 150, 46, 0.34, 0.4); for (let i = 0; i < 4; i++) tone('sine', 190 + i * 60, 330 + i * 70, 0.09, 0.14, { delay: 0.3 + i * 0.11 }); },
  puff: () => { noise(0.42, 0.34, { f0: 900, f1: 210, q: 0.7, attack: 0.02 }); tone('sine', 96, 52, 0.22, 0.24); for (let i = 0; i < 3; i++) noise(0.05, 0.14, { f0: 700 + i * 260, q: 3, delay: 0.12 + i * 0.07 }); },      // a cloud of poison bursts out
  whelp: (k = 1) => { tone('sawtooth', 480 * k, 900 * k, 0.12, 0.15, { attack: 0.02 }); tone('sawtooth', 900 * k, 330 * k, 0.26, 0.2, { delay: 0.11 }); tone('square', 452 * k, 168 * k, 0.3, 0.09, { delay: 0.12 }); noise(0.34, 0.2, { f0: 2400 * k, f1: 700 * k, q: 2.4, delay: 0.05 }); },      // a young worm, before it strikes
  brood: () => { [0.62, 1, 1.18, 0.88, 1.34].forEach((k, i) => { const d = 0.05 + i * 0.13; tone('sawtooth', 420 * k, 820 * k, 0.3, 0.12, { delay: d, attack: 0.05 }); tone('sawtooth', 820 * k, 270 * k, 0.6, 0.15, { delay: d + 0.28 }); }); tone('sawtooth', 74, 42, 1.3, 0.4); noise(1.2, 0.3, { f0: 1500, f1: 380, q: 1.6 }); },      // all of them together
  tide: () => { noise(2.6, 0.5, { f0: 120, f1: 520, type: 'lowpass', attack: 0.5 }); tone('sine', 52, 78, 2.4, 0.36, { attack: 0.4 }); for (let i = 0; i < 12; i++) tone('sine', 150 + (i * 53) % 190, 330 + (i * 71) % 240, 0.1, 0.13, { delay: 0.3 + i * 0.17 }); },      // the ring rises
  squelch: () => { noise(0.2, 0.4, { f0: 420, f1: 1100, q: 1.6 }); tone('sine', 120, 240, 0.16, 0.24, { delay: 0.04 }); },
  iris: () => { noise(0.5, 0.3, { f0: 300, f1: 1300, q: 1.2, attack: 0.05 }); for (let i = 0; i < 6; i++) noise(0.03, 0.2, { f0: 1500 + i * 240, q: 4, delay: i * 0.055 }); tone('sawtooth', 70, 118, 0.45, 0.14); },
  death: () => { tone('sawtooth', 210, 46, 0.5, 0.32); noise(0.3, 0.3, { f0: 560, type: 'lowpass' }); },
  ui: () => tone('triangle', 620, 620, 0.045, 0.14),
  uiOk: () => { tone('triangle', 520, 520, 0.06, 0.18); tone('triangle', 780, 780, 0.11, 0.18, { delay: 0.055 }); },
  uiBack: () => tone('triangle', 360, 270, 0.09, 0.16),
  deny: () => { tone('square', 150, 150, 0.07, 0.18); tone('square', 118, 118, 0.11, 0.18, { delay: 0.08 }); },
  crack: (k = 1) => { noise(0.07, 0.24 * k, { f0: 700, f1: 5200, q: 1.3, attack: 0.03 }); noise(0.04, 0.8 * k, { f0: 6400, type: 'highpass', delay: 0.06 }); tone('square', 2300, 420, 0.035, 0.14 * k, { delay: 0.06 }); noise(0.16, 0.16 * k, { f0: 2400, f1: 700, q: 0.8, delay: 0.08 }); },
  whistle: () => { tone('sine', 1650, 2700, 0.15, 0.16); tone('sine', 2700, 1850, 0.32, 0.16, { delay: 0.17, attack: 0.02 }); tone('triangle', 1660, 2710, 0.15, 0.05, { delay: 0.01 }); },
  warhorn: () => { for (const [f, v] of [[73.4, 0.24], [110, 0.16], [146.8, 0.1]]) { tone('sawtooth', f * 0.94, f, 1.7, v, { attack: 0.16 }); tone('sawtooth', f * 0.946, f * 1.006, 1.7, v * 0.8, { attack: 0.2 }); } noise(1.5, 0.16, { f0: 260, f1: 420, q: 2, attack: 0.2 }); tone('sine', 55, 55, 1.8, 0.3, { attack: 0.1 }); },
  bell: () => { for (const [f, v] of [[196, 0.4], [392, 0.2], [587, 0.12], [823, 0.07]]) tone('sine', f, f * 0.995, 2.6, v, { attack: 0.004 }); noise(0.05, 0.2, { f0: 3000, q: 1 }); },
  horn: () => { for (const f of [110, 165, 220]) { tone('sawtooth', f, f, 1.1, 0.15, { attack: 0.1 }); tone('sawtooth', f * 1.004, f * 1.004, 1.1, 0.12, { attack: 0.12 }); } },
  applause: () => { for (let i = 0; i < 14; i++) noise(0.05, 0.16, { f0: 1800 + Math.random() * 1600, q: 1.4, delay: i * 0.07 + Math.random() * 0.04 }); noise(1.1, 0.16, { f0: 2600, q: 0.6, attack: 0.2 }); },
  boo: () => { for (const f of [150, 172, 131]) tone('sawtooth', f, f * 0.78, 1.3, 0.11, { attack: 0.25 }); noise(1.2, 0.2, { f0: 420, f1: 300, q: 0.9, attack: 0.3 }); },
  kneel: () => { noise(0.16, 0.4, { f0: 420, f1: 160, type: 'lowpass' }); tone('sine', 120, 48, 0.2, 0.5); tone('triangle', 930, 610, 0.3, 0.07, { delay: 0.04 }); },
  heartbeat: () => { tone('sine', 62, 40, 0.16, 0.75); tone('sine', 56, 36, 0.2, 0.6, { delay: 0.17 }); },
  execute: () => { tone('sine', 128, 24, 0.95, 1.0); tone('sawtooth', 210, 40, 0.22, 0.4); noise(0.12, 0.85, { f0: 3200, f1: 420, q: 0.7 }); noise(0.5, 0.4, { f0: 420, f1: 90, type: 'lowpass', delay: 0.03 }); tone('triangle', 1960, 1470, 0.7, 0.09, { delay: 0.01 }); },
  ult: () => { tone('sawtooth', 55, 220, 0.6, 0.5, { attack: 0.02 }); tone('square', 110, 440, 0.6, 0.25, { attack: 0.02 }); noise(0.9, 0.6, { f0: 300, f1: 5000, q: 0.7, attack: 0.05 }); tone('sine', 880, 880, 1.4, 0.2, { delay: 0.55, attack: 0.01 }); },
  ultEnd: () => { tone('sawtooth', 330, 60, 0.7, 0.3); noise(0.5, 0.25, { f0: 2400, f1: 300, q: 0.8 }); },
  mount: () => { tone('square', 196, 392, 0.16, 0.22); tone('square', 294, 588, 0.2, 0.2, { delay: 0.1 }); noise(0.2, 0.3, { f0: 700, type: 'lowpass' }); },
  gas: () => noise(1.4, 0.2, { f0: 3600, f1: 1400, q: 0.6, attack: 0.3 }),
  slide: () => { noise(0.3, 0.3, { f0: 900, f1: 260, q: 0.7, attack: 0.02 }); noise(0.18, 0.2, { f0: 2600, f1: 1200, q: 1 }); },
  return: () => { tone('triangle', 520, 1040, 0.2, 0.16); noise(0.24, 0.2, { f0: 500, f1: 2600, q: 1, attack: 0.08 }); },
  drone: () => { tone('sawtooth', 210, 150, 0.7, 0.1, { attack: 0.2 }); tone('sawtooth', 214, 152, 0.7, 0.1, { attack: 0.2 }); noise(0.7, 0.1, { f0: 900, q: 3, attack: 0.2 }); },
  epic: () => { for (const [f, d] of [[294, 0], [440, 0.07], [587, 0.14], [880, 0.24]]) { tone('triangle', f, f, 0.7, 0.16, { delay: d, attack: 0.01 }); tone('sine', f * 2, f * 2, 0.9, 0.07, { delay: d, attack: 0.01 }); } noise(0.6, 0.14, { f0: 1200, f1: 5200, q: 0.8, attack: 0.1 }); },
  whoosh: () => noise(0.36, 0.3, { f0: 300, f1: 1900, q: 0.9, attack: 0.08 }),
  cheer: () => { noise(1.6, 0.34, { f0: 950, f1: 1500, q: 0.5, attack: 0.3 }); noise(1.4, 0.18, { f0: 2500, q: 0.8, attack: 0.4 }); },
  gasp: () => noise(0.7, 0.2, { f0: 1500, f1: 700, q: 0.7, attack: 0.1 }),
  victory: () => { [262, 330, 392, 523].forEach((f, i) => { tone('sawtooth', f, f, 0.9, 0.16, { delay: i * 0.16, attack: 0.03 }); tone('triangle', f * 2, f * 2, 0.9, 0.1, { delay: i * 0.16, attack: 0.03 }); }); },
  defeat: () => { [220, 196, 165, 110].forEach((f, i) => tone('sawtooth', f, f * 0.97, 1.2, 0.18, { delay: i * 0.34, attack: 0.06 })); },
};

const lastPlayed = {};

// what comes from the stands, and is not heard down there
const STANDS = new Set(['cheer', 'applause', 'boo', 'gasp']);
export const Audio = {
  // nothing can be heard: not allowed yet, stopped by a call or another app ("interrupted"), or "running" with its clock standing still
  get asleep() { return !ctx || ctx.state !== 'running' || performance.now() - moved > 1500; },
  unlock(e) {
    if (!ensure()) return;
    if (!this.asleep) { fails = restarts = 0; return; }
    const now = performance.now();
    if (e && e.isTrusted && e.type !== 'pointerdown' && now - tried > 600) {      // a hand asked for it, more than once
      tried = now;
      if (++fails > 2 && restarts < 3) { fails = 0; restarts++; restart(); if (!ctx) return; }
    }
    const c = ctx, go = () => c.resume();
    (c.state === 'running' ? c.suspend().then(go) : go()).catch(() => {});
  },
  applyVolumes() {
    if (!ctx) return;
    const s = G.settings || { master: 0.8, sfx: 1, music: 0.6 };
    master.gain.value = s.master;
    sfxBus.gain.value = s.sfx;
    musicBus.gain.value = s.music;
  },
  hush: 0,                     // while there is music (core/music.js): 1 the ambience keeps silent but for the stands, 2 all of it
  port() { return ctx; },
  sleep() { if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); },          // nobody is looking
  below: 0,                    // while the gladiator is under the arena: 1 in the Blind, 2 in the Gyre
  play(name, arg) {
    if (!ctx || ctx.state !== 'running') return;
    const R = RECORDINGS[name], take = R && takes[R.file], fn = SOUNDS[name] || (R && SOUNDS[R.or]);
    if (!(take || fn) || (this.below && STANDS.has(name))) return;
    // don't stack the same sound within a few ms
    const now = ctx.currentTime;
    if (lastPlayed[name] && now - lastPlayed[name] < 0.035) return;
    lastPlayed[name] = now;
    try { if (take) recorded(take, R); else fn(arg); } catch (e) { /* ignore audio glitches */ }
  },
  // The recorded effects are fetched once the game stands, and decoded as soon as there is sound
  fetch() { for (const f of new Set(Object.values(RECORDINGS).map((R) => R.file))) bring('sounds', f).then((b) => { bytes[f] = b; if (ctx) decode(f); }).catch(() => { /* synthesised, then */ }); },
  // how long before its blow lands this one has to begin: 0 if it is synthesised
  lead(name) { const R = RECORDINGS[name]; return R && R.blow && takes[R.file] ? R.blow : 0; },
  // Ambient bed: low drone, distant crowd, and a slow minor-key choir pad.
  startAmbient() {
    if (!ctx || ambient) return;
    const out = ctx.createGain(); out.gain.value = 0.0001; out.connect(musicBus);
    out.gain.linearRampToValueAtTime(1, ctx.currentTime + 3);
    const bed = ctx.createGain(), stands = ctx.createGain(), nodes = []; bed.connect(out); stands.connect(out);
    // drone
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 210; lp.connect(bed);
    for (const [f, v] of [[55, 0.2], [55.4, 0.16], [82.4, 0.09], [27.5, 0.2]]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.value = f; g.gain.value = v; o.connect(g); g.connect(lp); o.start(); nodes.push(o);
    }
    // crowd murmur
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 620; bp.Q.value = 0.6;
    const cg = ctx.createGain(); cg.gain.value = 0.05;
    src.connect(bp); bp.connect(cg); cg.connect(stands); src.start(); nodes.push(src);
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.value = 0.13; lg.gain.value = 0.022; lfo.connect(lg); lg.connect(cg.gain); lfo.start(); nodes.push(lfo);
    ambient = { bed, stands, nodes, lp, crowd: cg, timer: 0, step: 0 };
  },
  // called every frame: schedules choir chords and follows crowd excitement
  tick(realDt, excitement = 0, tense = 0) {
    if (!ctx || ctx.state !== 'running' || ctx.currentTime !== clock) { moved = performance.now(); clock = ctx ? ctx.currentTime : -1; }
    if (!ctx || !ambient || ctx.state !== 'running') return;
    if (this.hush !== ambient.hushed) { ambient.hushed = this.hush; for (const [q, from] of [[ambient.bed, 1], [ambient.stands, 2]]) { const off = this.hush >= from; q.gain.setTargetAtTime(off ? 0 : 1, ctx.currentTime, off ? 0.35 : 0.9); } }
    ambient.crowd.gain.setTargetAtTime(this.below ? 0.012 : 0.045 + excitement * 0.16, ctx.currentTime, 0.2);
    ambient.lp.frequency.setTargetAtTime(this.below ? 120 : 210, ctx.currentTime, 0.6);
    if (this.hush) { ambient.timer = Math.min(ambient.timer, 1); return; }
    ambient.timer -= realDt;
    if (ambient.timer <= 0 && this.below) {          // the hall: slow, open chords, and a few notes let fall into them
      const chords = [[73.4, 110, 146.8, 174.6], [65.4, 98, 146.8, 164.8], [58.3, 87.3, 116.5, 174.6], [65.4, 98, 130.8, 196]], deep = [[55, 82.4, 110, 116.5], [51.9, 77.8, 103.8, 155.6], [49, 73.4, 98, 103.8], [46.2, 69.3, 92.5, 138.6]], ch = (this.below > 1 ? deep : chords)[ambient.step++ % chords.length], dur = 8.5;
      for (const f of ch) { tone('sine', f, f, dur, 0.075, { attack: 2.6, bus: ambient.bed }); tone('triangle', f * 2.003, f * 2.003, dur, 0.02, { attack: 3.2, bus: ambient.bed }); }
      const scale = [293.7, 349.2, 392, 440, 523.3, 587.3]; let at = 1 + Math.random(); for (let i = 0; i < 3; i++) { const f = scale[Math.floor(Math.random() * scale.length)]; tone('triangle', f, f, 3.4, 0.05, { delay: at, attack: 0.02, bus: ambient.bed }); tone('sine', f * 2, f * 2, 1.8, 0.016, { delay: at, bus: ambient.bed }); at += 0.7 + Math.random() * 1.9; }
      ambient.timer = 6.4;
    }
    if (ambient.timer <= 0) {
      const chords = [[110, 130.8, 164.8], [98, 123.5, 146.8], [87.3, 110, 130.8], [82.4, 103.8, 123.5]];
      const ch = chords[ambient.step++ % chords.length];
      const dur = 5.2;
      for (const f of ch) for (const m of [1, 2]) {
        tone('triangle', f * m, f * m, dur, m === 1 ? 0.07 : 0.035, { attack: 1.6, bus: ambient.bed });
        tone('sine', f * m * 1.005, f * m * 1.005, dur, 0.04, { attack: 2.0, bus: ambient.bed });
      }
      if (tense > 0.5) tone('sawtooth', ch[0] / 2, ch[0] / 2, dur, 0.1, { attack: 0.8, bus: ambient.bed });
      ambient.timer = dur - 1.2 - tense;
    }
  },
  get ready() { return !!ctx && ctx.state === 'running'; },
};
