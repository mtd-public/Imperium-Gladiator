// The music: pieces recorded for this game (music/). One of them, chosen in Settings, is the theme: it plays on the title screen, in the
// menus and between rounds. Some fights, one region of the Gyre and the end of the game have music of their own, whatever the theme is.
// A piece either goes round without a seam, or builds until it ends, leaves a silence behind it and begins again.
import { G } from '../state.js';
import { Audio } from './audio.js';
import { bring } from './recordings.js';

// loop: it goes round between these two seconds; what lies before the first is heard once. blend: so many seconds before the first are laid
// over the end, where a recording fades out instead of coming round by itself
// marks: where in the piece the armory joins it (a few beats before a new part), later the further the run has come;
// crown: for whoever wins; loud: for a trial in Settings; vol: what makes it as loud as the others
export const THEMES = {
  devourer: { name: 'The Devourer', file: 'devourer-loop', loop: [3.3, 36.3], vol: 1.3 },          // one phrase of 6.6 seconds, six times: any five of them come round
  throne: { name: 'Throne March', file: 'throne-march', marks: [10.74, 33.91, 56.53, 78.86], crown: 111.32, loud: 56.53 },
  skull: { name: 'Skull Fields', file: 'skull-fields', marks: [5.29, 18.52, 31.63, 44.66], crown: 59.19, loud: 59.19, vol: 0.9 },
};
const PIECES = {
  ...THEMES,
  eye: { name: 'The Eye', file: 'eye', loop: [6.6, 6.6 + 40 / 3], blend: 0.8, vol: 0.95 },            // four bars of 3.33 seconds, after two that lead in
  sand: { name: 'Sand', file: 'sand', loop: [7.96, 23.96], blend: 0.8, vol: 1.3 },               // four bars of 4 seconds, after two
};
// Whose fight has which: the worms, and those who look
const FOES = { worm: 'devourer', young: 'devourer', highest: (e) => (e.phase === 3 ? 'devourer' : null), eye: 'eye', oculist: 'eye' };          // (the worms answer the Most High at the last)
const SILENCE = 7;                 // seconds between one hearing and the next
const LOUD = { armory: 0.8, fight: 0.54 };         // 1.15 anywhere else. A fight is heard over its music, not the other way round

let ctx = null, now = null, rest = 0, asked = null, wanted = null, trying = false;          // rest: when it may begin; asked: from where, if not as usual; wanted: which should be heard
const bytes = {}, sound = {}, busy = {}, lost = {}, fails = {}, used = {};          // by piece: the file, the file decoded, on its way, not before this time again, last wanted

async function load(id) {
  if (sound[id] || busy[id] || (bytes[id] && !ctx) || performance.now() < (lost[id] || 0)) return;
  busy[id] = true;
  try {
    bytes[id] ??= await bring('music', PIECES[id].file);
    const c = ctx, cut = c && await new Promise((yes, no) => { const p = c.decodeAudioData(bytes[id].slice(0), yes, no); if (p && p.catch) p.catch(no); });
    if (cut && wanted === id) sound[id] = knit(cut, PIECES[id]);       // unless something else is wanted meanwhile
  } catch (e) { const n = fails[id] = (fails[id] || 0) + 1; lost[id] = performance.now() + 15000 * 3 ** n; }          // no connection, or no way to play it: then there is none
  busy[id] = false;
}
// The end of the loop is made to run into its beginning: what comes before the beginning rises there while the recording fades
function knit(buf, P) {
  if (!P.blend) return buf;
  const r = buf.sampleRate, n = Math.round(P.blend * r), a = Math.round(P.loop[0] * r) - n, b = Math.round(P.loop[1] * r) - n;
  for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) { const k = i / n; d[b + i] = d[b + i] * Math.cos(k * k * Math.PI / 2) + d[a + i] * Math.sin(k * Math.PI / 2); } }
  return buf;
}
// Where the player is, as the music sees it, and what belongs there: a piece goes on while both stay the same
function scene() {
  const s = G.state, theme = THEMES[G.settings.theme] ? G.settings.theme : null, menu = s === 'title' || s === 'arms' ? 'title' : !G.deep && (s === 'armory' || s === 'victory' || s === 'dead') ? s : trying ? 'trial' : null;
  if (menu) return [theme && menu, theme];            // (trial: Settings, opened in the middle of a fight. What is chosen there can be heard)
  const id = score(s); return id ? [G.deep && G.deep.scene === 'ending' ? 'ending' : 'fight', id] : [null, null];
}
function score(s) {
  const R = G.round, D = G.deep, b = R && R.boss;
  if (!R || s === 'dead' || !(D || s === 'intro' || s === 'play' || s === 'clear')) return null;
  if (D && (D.scene === 'ending' || D.last > 1)) return 'devourer';          // the Keeper, the two as one, and what comes after them
  const own = b && b.alive && FOES[b.type], id = typeof own === 'function' ? own(b) : own; if (id) return id;
  return (D ? D.area === 'dust' : R.def.floor === 'sand' && !R.def.boss) ? 'sand' : null;
}
function entry(id, where) {
  const T = PIECES[id];
  if (T.loop) return 0;
  if (where === 'armory') return T.marks[Math.min(3, Math.floor((((G.run ? G.run.round : 1) - 1) % 10) / 2.5))];
  return where === 'victory' ? T.crown : where === 'trial' ? T.loud : 0;
}
const level = (where, id) => { const s = G.settings; return s.master * s.music * (LOUD[where] || 1.15) * (PIECES[id].vol || 1) * (where === 'fight' && G.paused ? 0.45 : 1); };
// so long after it began, where in the piece is it?
const spot = (id, at) => { const L = PIECES[id].loop; return L && at > L[1] ? L[0] + (at - L[0]) % (L[1] - L[0]) : at; };
function begin(id, where, from, fade) {
  const src = ctx.createBufferSource(), gain = ctx.createGain(), t = ctx.currentTime + 0.06, me = { id, where, src, gain, zero: t - from, at: from, over: false }, L = PIECES[id].loop;
  src.buffer = sound[id]; if (L) { const r = src.buffer.sampleRate; src.loop = true; [src.loopStart, src.loopEnd] = L.map((q) => Math.round(q * r) / r); } src.connect(gain); gain.connect(ctx.destination);           // not through the compressor: it has its own dynamics
  gain.gain.setValueAtTime(0.0001, t); gain.gain.linearRampToValueAtTime(Math.max(0.0001, level(where, id)), t + fade);
  src.onended = () => { me.over = true; };
  src.start(t, Math.min(from, src.buffer.duration - 1)); now = me; me.free = t + fade + 0.05; me.level = level(where, id);
}
function end(fade) {
  const { src, gain } = now, t = ctx.currentTime;
  try { const v = gain.gain.value; gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(v, t); gain.gain.setTargetAtTime(0, t, fade / 4); src.stop(t + fade * 1.5); } catch (e) { /* it had already ended */ }
  now = null;
}

export const Music = {
  get playing() { return now && !now.over ? PIECES[now.id].name : null; },
  get where() { return now ? now.where : null; },
  get at() { return now ? now.at : 0; },
  get kept() { return Object.keys(sound).length; },
  // its settings are being changed: another theme is shown at its strongest, and the volume by whatever plays, or else by the theme
  hear(which) { trying = trying || !!which || !now; if (which) asked = 'loud'; },
  seek(at) { if (now) { const { id, where } = now; end(0.1); begin(id, where, at, 0.05); } },          // for the tests
  // every frame. open: Settings are
  tick(open) {
    if (!open) trying = false;
    const t = performance.now(), port = Audio.port(), [where, id] = G.settings.music > 0 && G.settings.master > 0 ? scene() : [null, null];
    wanted = where ? id : null; if (wanted) used[id] = t;
    Audio.hush = where && where !== 'trial' && (now || sound[id]) ? (where === 'fight' ? 1 : 2) : 0;
    for (const k in sound) if (k !== wanted && !(now && now.id === k) && t - used[k] > 5000) delete sound[k];        // tens of megabytes each: only what is heard
    if (!port) { if (where) load(id); return; }              // no hand has touched the page yet: at least the file can come
    if (port !== ctx) { const was = now; now = null; ctx = port; if (was && !was.over && where === was.where && id === was.id && sound[id]) begin(id, where, was.at, 0.4); }           // a new sound engine: go on from there
    if (now) {
      if (ctx.state === 'running') now.at = spot(now.id, ctx.currentTime - now.zero);
      if (now.id === id && where && PIECES[id].loop) now.where = where;          // what goes round goes on, from one screen to the next
      if (now.id !== id || now.where !== where) { const same = now.where === where; end(where ? 0.7 : 1.6); if (!same) asked = null; rest = t + (same ? 0 : where === 'victory' ? 1600 : 300); }
      else if (now.over) { now = null; rest = t + SILENCE * 1000; asked = 0; }                 // heard to its end: next time from the beginning
      else if (level(where, id) !== now.level && ctx.currentTime > now.free) now.gain.gain.setTargetAtTime(now.level = level(where, id), ctx.currentTime, 0.06);
      return;
    }
    if (!where) { asked = null; rest = 0; return; }
    if (!sound[id]) { load(id); return; }
    if (t < rest && asked !== 'loud') return;
    const from = asked === 'loud' ? entry(id, 'trial') : asked ?? entry(id, where); asked = null; begin(id, where, from, where === 'ending' ? 2.5 : where === 'fight' ? 0.8 : from ? 0.5 : 0.05);
  },
};
