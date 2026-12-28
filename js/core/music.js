// The themes: two marches written and recorded for this game (music/), one of them chosen in Settings. One plays on the title
// screen, in the menus and between rounds; it builds until it ends, leaves a silence behind it and begins again. Rounds have none.
import { G } from '../state.js';
import { Audio } from './audio.js';

// marks: where in the piece the armory joins it (a few beats before a new part), later the further the run has come;
// crown: for whoever wins; loud: for a trial in Settings; vol: what makes it as loud as the other
export const THEMES = {
  throne: { name: 'Throne March', file: 'throne-march', marks: [10.74, 33.91, 56.53, 78.86], crown: 111.32, loud: 56.53 },
  skull: { name: 'Skull Fields', file: 'skull-fields', marks: [5.29, 18.52, 31.63, 44.66], crown: 59.19, loud: 59.19, vol: 0.9 },
};
const SILENCE = 7;                 // seconds between one hearing and the next
const SCRIPTED = typeof __SCRIPTED !== 'undefined';          // in the zip and the Mac app the pieces come as scripts: a page opened from a disk may fetch nothing

let ctx = null, now = null, rest = 0, asked = null, left = 0, trying = false;          // rest: when it may begin; asked: from where, if not as usual; left: when the menus were
const bytes = {}, sound = {}, busy = {}, lost = {}, fails = {};          // by theme: the file, the file decoded, on its way, not before this time again

function script(file) {
  return new Promise((yes, no) => {
    const s = document.createElement('script'); s.src = `music/${file}.js`;
    s.onload = () => { const b = atob((window.__music || {})[file] || ''), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); delete window.__music[file]; s.remove(); b.length ? yes(a.buffer) : no(new Error('empty')); };
    s.onerror = () => { s.remove(); no(new Error('no ' + file)); };
    document.head.append(s);
  });
}
async function load(id) {
  if (sound[id] || busy[id] || (bytes[id] && !ctx) || performance.now() < (lost[id] || 0)) return;
  busy[id] = true;
  try {
    const f = THEMES[id].file;
    bytes[id] ??= SCRIPTED ? await script(f) : await fetch(new URL(`../../music/${f}.mp3`, import.meta.url)).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))));
    const c = ctx, cut = c && await new Promise((yes, no) => { const p = c.decodeAudioData(bytes[id].slice(0), yes, no); if (p && p.catch) p.catch(no); });
    if (cut && !left) sound[id] = cut;       // unless a round has begun meanwhile
  } catch (e) { const n = fails[id] = (fails[id] || 0) + 1; lost[id] = performance.now() + 15000 * 3 ** n; }          // no connection, or no way to play it: then there is none
  busy[id] = false;
}
// where the player is, as the music sees it: the piece goes on while this stays the same
function scene() {
  const s = G.state;
  if (s === 'title' || s === 'arms') return 'title';
  if (s === 'armory' || s === 'victory' || s === 'dead') return s;
  return trying ? 'trial' : null;            // Settings, opened in the middle of a fight: what is chosen there can be heard
}
function entry(id, where) {
  const T = THEMES[id];
  if (where === 'armory') return T.marks[Math.min(3, Math.floor((((G.run ? G.run.round : 1) - 1) % 10) / 2.5))];
  return where === 'victory' ? T.crown : where === 'trial' ? T.loud : 0;
}
const level = (where, id) => { const s = G.settings; return s.master * s.music * (where === 'armory' ? 0.8 : 1.15) * (THEMES[id].vol || 1); };
function begin(id, where, from, fade) {
  const src = ctx.createBufferSource(), gain = ctx.createGain(), t = ctx.currentTime + 0.06, me = { id, where, src, gain, zero: t - from, at: from, over: false };
  src.buffer = sound[id]; src.connect(gain); gain.connect(ctx.destination);           // not through the compressor: it has its own dynamics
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
  get playing() { return now && !now.over ? THEMES[now.id].name : null; },
  get at() { return now ? now.at : 0; },
  get kept() { return Object.keys(sound).length; },
  hear(which) { trying = true; if (which) asked = 'loud'; },                 // its settings are being changed: another theme is shown at its strongest
  seek(at) { if (now) { const { id, where } = now; end(0.1); begin(id, where, at, 0.05); } },          // for the tests
  // every frame. open: Settings are
  tick(open) {
    if (!open) trying = false;
    const t = performance.now(), port = Audio.port(), id = THEMES[G.settings.theme] ? G.settings.theme : null, where = id && G.settings.music > 0 && G.settings.master > 0 ? scene() : null;
    Audio.hush = !!(where && where !== 'trial' && (now || sound[id]));
    if (where) left = 0; else if (!left) left = t; else if (t - left > 5000 && !now) for (const k in sound) delete sound[k];        // half a hundred megabytes: not while there is fighting
    if (!port) { if (where) load(id); return; }              // no hand has touched the page yet: at least the file can come
    if (port !== ctx) { const was = now; now = null; ctx = port; if (was && !was.over && where === was.where && sound[was.id]) begin(was.id, where, was.at, 0.4); }           // a new sound engine: go on from there
    if (now) {
      if (ctx.state === 'running') now.at = ctx.currentTime - now.zero;
      if (now.id !== id || now.where !== where) { const same = now.where === where; end(where ? 0.7 : 1.6); if (!same) asked = null; rest = t + (same ? 0 : where === 'victory' ? 1600 : 300); }
      else if (now.over) { now = null; rest = t + SILENCE * 1000; asked = 0; }                 // heard to its end: next time from the beginning
      else if (level(where, id) !== now.level && ctx.currentTime > now.free) now.gain.gain.setTargetAtTime(now.level = level(where, id), ctx.currentTime, 0.06);
      return;
    }
    if (!where) { asked = null; rest = 0; return; }
    if (!sound[id]) { load(id); return; }
    if (t < rest && asked !== 'loud') return;
    const from = asked === 'loud' ? THEMES[id].loud : asked ?? entry(id, where); asked = null; begin(id, where, from, from ? 0.5 : 0.05);
  },
};
