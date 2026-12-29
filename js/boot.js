// The gate. Nothing but this file, the config and an ear for the browser's offer to
// install loads until the password is given; the game is imported only after the word is spoken.
// (A client-side gate keeps casual visitors out — it is not real security.)

import { PASS_HASH, VERSION } from './config.js';
import { Offline } from './core/offline.js';
import { buttonName } from './core/padmap.js';
import { paintWordmark } from './ui/wordmark.js';
import { paintNight } from './ui/night.js';

Offline.listen();

// ---- SHA-256 (plain JS so the gate also works outside secure contexts) ----
function sha256(str) {
  const K = [], H = [];
  const frac = (x) => ((x - Math.floor(x)) * 4294967296) | 0;
  for (let n = 2, i = 0; i < 64; n++) {
    let prime = true;
    for (let d = 2; d * d <= n; d++) if (n % d === 0) { prime = false; break; }
    if (!prime) continue;
    if (i < 8) H[i] = frac(Math.sqrt(n));
    K[i++] = frac(Math.cbrt(n));
  }
  const bytes = Array.from(new TextEncoder().encode(str));
  const bits = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  for (let i = 7; i >= 0; i--) bytes.push(i > 3 ? 0 : (bits >>> (i * 8)) & 255);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  const w = new Array(64);
  for (let off = 0; off < bytes.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = (bytes[off + i * 4] << 24) | (bytes[off + i * 4 + 1] << 16) | (bytes[off + i * 4 + 2] << 8) | bytes[off + i * 4 + 3];
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25), ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[i] + w[i]) | 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22), maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
    H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
  }
  return H.map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
}

const gate = document.getElementById('gate');
const form = document.getElementById('gate-form');
const input = document.getElementById('gate-input');
const msg = document.getElementById('gate-msg');
const keysEl = document.getElementById('gate-keys');
const KEY = 'imperium-gladiator.gate';
let opening = false, padLoop = 0;

// ---- the picture: painted here, in the look that was chosen in Settings, and gone with the gate ----
const sky = document.getElementById('gate-sky'), mark = document.getElementById('gate-mark');
let chosen = {}, look = null, mood = '', gazing = 0;
try { chosen = JSON.parse(localStorage.getItem('imperium-gladiator.settings.v1')) || {}; } catch (e) { /* storage unavailable: the usual look */ }
const mono = !!chosen.colour && chosen.colour !== 'full';
document.documentElement.classList.toggle('mono', mono);
const metal = chosen.look === 2 && chosen.picture === 'retro';
document.documentElement.classList.toggle('retro', metal);
function paint() {
  if (!gate.isConnected) return;
  const w = window.innerWidth, h = window.innerHeight, dpr = Math.min(window.devicePixelRatio || 1, 3), smooth = !(chosen.look === 2 && /pixel/.test(chosen.picture));      // as in state.js
  if (!w || !h) return;                                                      // not on show yet: it is painted when it is given a size
  const cell = Math.max(2, Math.round((h * dpr) / Math.max(15, (13 * h) / w) / (chosen.picture === 'big pixel' ? 18 : 30) - 0.1));       // as in core/pixels.js
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) / 10;      // 1 in a small window; the display grows with a large one (css/style.css)
  const beside = !keysEl.hidden && h <= 460 && w > h, wide = Math.max(120, Math.min((beside ? w / 2 : w) - 40 * rem, 460 * rem, h * (keysEl.hidden ? 0.56 : beside ? 0.5 : 0.34) - Math.max(0, 330 - h) * 0.6));
  look = paintWordmark(mark, { width: wide, cell: smooth ? 1 : cell, dpr, mono, metal, light: [0.5, 0.12], eye });
  const r = mark.getBoundingClientRect();
  paintNight(sky, { w, h, dpr, cell, mono, high: Math.min(0.5, Math.max(0.2, (r.top + r.height * 0.4) / h)) });
}
// The Eye wanders, blinks, turns to whatever moves, lowers itself to the word being written, and narrows at a wrong one.
const eye = { x: 0, y: 0, open: 1 }, want = { x: 0, y: 0, open: 1, until: 0, blink: 2600 }, still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
function gaze() {
  if (!gate.isConnected) { clearInterval(gazing); window.removeEventListener('resize', paint); return; }
  const now = performance.now();
  if (now > want.until) { want.until = now + 900 + Math.random() * 2600; want.x = (Math.random() * 2 - 1) * 0.8; want.y = Math.random() * 0.7 - 0.2; want.open = 1; mood = ''; }
  const shut = now > want.blink; if (now > want.blink + 130) want.blink = now + 2200 + Math.random() * 4200;
  const to = shut && mood !== 'wide' ? 0.06 : want.open;
  eye.x += (want.x - eye.x) * 0.45; eye.y += (want.y - eye.y) * 0.45; eye.open += (to - eye.open) * (shut ? 0.8 : 0.5);
  if (look && !document.hidden) look(eye);
}
const glance = (x, y, ms, open = 1, how = '') => { if (mood === 'wide' || (mood === 'cross' && !how)) return; Object.assign(want, { x, y, open, until: performance.now() + ms }); mood = how; };
window.addEventListener('pointermove', (e) => { const r = mark.getBoundingClientRect(); glance(Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / (window.innerWidth * 0.4))), Math.max(-1, Math.min(1, (e.clientY - r.top - r.height * 0.16) / (window.innerHeight * 0.5))), 1600); }, { passive: true });
window.addEventListener('resize', paint);

const remembered = () => { try { return sessionStorage.getItem(KEY) === PASS_HASH; } catch (e) { return false; } };
const remember = () => { try { sessionStorage.setItem(KEY, PASS_HASH); } catch (e) { /* storage unavailable */ } };

// Sound is given only to a hand, and this may be the last one before the title: js/core/audio.js takes it from here.
function sound() {
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC || window.__sound) return;
  try { const c = window.__sound = new AC(); c.resume().catch(() => {}); } catch (e) { window.__sound = null; }
}

async function open() {
  if (opening) return;
  opening = true;
  glance(0, 0.1, 1e7, 1.3, 'wide');
  input.blur();                      // a phone's keyboard slides away while the game loads, and the title hears the first key
  msg.textContent = 'The gate rises…';
  cancelAnimationFrame(padLoop);
  try {
    const game = await import('./main.js');
    await game.start((k) => { msg.textContent = `The gate rises… ${Math.round(k * 100)}%`; });
    gate.classList.add('open');
    setTimeout(() => { gate.remove(); }, 700);
  } catch (err) {
    opening = false; mood = ''; want.until = 0;
    console.error(err);
    msg.textContent = 'The pit failed to open: ' + (err && err.message ? err.message : err);
    padLoop = requestAnimationFrame(pollPad);
  }
}

function attempt() {
  if (opening) return;
  const word = input.value.trim().toLowerCase();
  if (!word) { msg.textContent = 'Speak the word.'; return; }
  if (sha256(word) === PASS_HASH) { remember(); sound(); open(); return; }
  msg.textContent = 'The Eye does not know you.';
  glance(0, 0.25, 1900, 0.5, 'cross');
  input.value = '';
  form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake');
}

// ---- on-screen keys, so a gamepad alone can pass the gate ----
const ROWS = ['1234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const grid = [];
ROWS.forEach((row) => {
  const line = [];
  for (const ch of row) line.push(mk(ch, ch, () => { if (input.value.length < 40) input.value += ch; }));
  if (row.length === 9) line.push(mk('⌫', 'erase', () => { input.value = input.value.slice(0, -1); }));
  if (row.length === 7) {
    line.push(mk('clear', 'clear', () => { input.value = ''; }, true));
    line.push(mk('↵', 'enter', attempt));
  }
  grid.push(line);
});
function mk(label, name, fn, wide) {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = label; b.setAttribute('aria-label', name);
  if (wide) b.className = 'wide';
  b.addEventListener('click', () => { msg.textContent = ''; fn(); });
  keysEl.appendChild(b);
  return b;
}
let fr = 1, fc = 0;
function focusKey() {
  for (const line of grid) for (const b of line) b.classList.remove('focus');
  fc = Math.max(0, Math.min(grid[fr].length - 1, fc));
  grid[fr][fc].classList.add('focus');
}
// minimal gamepad polling: d-pad / stick moves, A types, B erases, Start submits
const prev = [];
let repeat = 0, lastDir = '';
function pollPad(now) {
  padLoop = requestAnimationFrame(pollPad);
  let pads = [];
  try { pads = navigator.getGamepads(); } catch (e) { /* none here, or not allowed in this frame */ }
  let p = null;
  for (const q of pads) if (q && q.connected && q.buttons.length >= 10) { p = q; break; }
  if (!p) return;
  if (keysEl.hidden) { keysEl.hidden = false; paint(); focusKey(); }      // only a gamepad needs letters to pick from
  const b = (i) => !!(p.buttons[i] && p.buttons[i].pressed), hit = (i) => b(i) && !prev[i];
  const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
  const dx = b(14) || ax < -0.55 ? -1 : b(15) || ax > 0.55 ? 1 : 0, dy = b(12) || ay < -0.55 ? -1 : b(13) || ay > 0.55 ? 1 : 0;
  const dir = dx + ',' + dy;
  if (dir !== lastDir) { lastDir = dir; repeat = now + 380; step(dx, dy); }
  else if ((dx || dy) && now > repeat) { repeat = now + 130; step(dx, dy); }
  if (hit(0)) grid[fr][fc].click();
  if (hit(1) || hit(2)) { input.value = input.value.slice(0, -1); }
  if (hit(9)) attempt();
  for (let i = 0; i < p.buttons.length; i++) prev[i] = b(i);
}
function step(dx, dy) {
  if (!dx && !dy) return;
  fr = (fr + dy + grid.length) % grid.length;
  fc = (Math.min(fc, grid[fr].length - 1) + dx + grid[fr].length) % grid[fr].length;
  focusKey();
}

// The browser's own form submission is not relied on: a page that embeds the game can forbid it.
form.onsubmit = null; form.addEventListener('submit', (e) => { e.preventDefault(); attempt(); });
document.getElementById('gate-go').addEventListener('click', (e) => { e.preventDefault(); attempt(); });
input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); attempt(); } });
input.addEventListener('input', () => { msg.textContent = ''; glance(Math.min(0.7, input.value.length * 0.1 - 0.5), 1, 1300); });
window.addEventListener('gamepadconnected', (e) => { const b = (i) => buttonName(i, e.gamepad.id, e.gamepad.mapping === 'standard'); focusKey(); msg.textContent = `Gamepad: pick letters with the stick, ${b(0)} to type, ${b(9)} to enter.`; });
padLoop = requestAnimationFrame(pollPad);
document.title = 'Imperium Gladiator';
form.dataset.version = VERSION;
paint();
if (!still) gazing = setInterval(gaze, 90);

if (remembered()) open();
else if (form.dataset.early && input.value) attempt();          // Enter was pressed before this file had arrived
else if (!('ontouchstart' in window)) input.focus();
