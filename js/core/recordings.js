// The recorded effects (sounds/). Audio.play(name) looks here first; whatever has no line here, or has not arrived yet, is
// synthesised (audio.js). To add one: put name.mp3 into sounds/, give it a line, and run  node tools/release.mjs
// SOUND-LOG.txt lists what is still without a recording, by the names used here.
//   file   in sounds/, without .mp3                  vol    how loud beside the rest
//   or     the synthesised sound that stands in for it, where that has another name
//   vary   how far its pitch may wander: what is heard often should not be heard the same twice
//   skip   seconds passed over at its beginning (silence there is left out in any case)
//   blow   seconds from its beginning to the blow in it: it is begun so much earlier (execute.js)
export const RECORDINGS = {
  step: { file: 'step', vol: 0.5, vary: 0.08 },
  gladius: { file: 'gladius', or: 'swing', vol: 1, vary: 0.06 },
  slide: { file: 'slide', vol: 0.8, vary: 0.04, skip: 0.12 },
  parry: { file: 'parry', vol: 1.25, vary: 0.03 },                                // a blow turned aside by the gladiator
  laser: { file: 'laser-bolt', vol: 0.42, vary: 0.04 },
  pulse: { file: 'pulse-rifle', or: 'laser', vol: 0.42, vary: 0.03 },           // three in a row, from a gunner
  bolt: { file: 'laser-cannon', vol: 0.6, vary: 0.03 },
  deflect: { file: 'blade-deflect', vol: 0.6, vary: 0.03 },                    // a blade meets a bolt
  reflect: { file: 'perfect-reflect', or: 'deflect', vol: 0.6 },              // and meets it at the very moment (`perfect` is a dodge)
  shield: { file: 'shield-deflect', or: 'clang', vol: 0.45, vary: 0.03 },       // a shield does
  execute: { file: 'primary-execution', vol: 1, blow: 0.25 },
  executeBeast: { file: 'alternate-execution', or: 'execute', vol: 1, blow: 0.25 },
  furnace: { file: 'furnace', or: 'fire', vol: 0.8 },
  gaze: { file: 'gaze', or: 'zap', vol: 1 },
  warning: { file: 'warning', or: 'bossRoar', vol: 1.2 },                        // a boss is coming
};

const SCRIPTED = typeof __SCRIPTED !== 'undefined';          // in the zip and the Mac app recordings come as scripts: a page opened from a disk may fetch nothing
// What is in dir/file.mp3, dir being 'music' or 'sounds'
export async function bring(dir, file) {
  const id = `${dir}/${file}`;
  if (!SCRIPTED) { const r = await fetch(new URL(`../../${id}.mp3`, import.meta.url)); if (!r.ok) throw new Error(`${id}: ${r.status}`); return r.arrayBuffer(); }
  return new Promise((yes, no) => {
    const s = document.createElement('script'), all = window.__recorded ??= {}; s.src = `${id}.js`;
    s.onload = () => { const b = atob(all[id] || ''), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); delete all[id]; s.remove(); b.length ? yes(a.buffer) : no(new Error(`${id}: empty`)); };
    s.onerror = () => { s.remove(); no(new Error(`no ${id}`)); };
    document.head.append(s);
  });
}
