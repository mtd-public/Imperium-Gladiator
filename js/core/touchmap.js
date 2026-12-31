// The controls on the glass: where each button lies, how big it is and what it says. The player can change all of it
// (Settings, On-screen buttons), and G.settings.touch keeps it.
import { G } from '../state.js';

// d: how wide it is, x and y: how far its middle lies from the right and the bottom edge, all in rem. The pause button
// has no place of its own until it is given one: it stands in the corner with the credits.
export const TOUCH = [
  { id: 'jump', name: 'Jump', d: 8, x: 5.4, y: 5.8, font: 1.4 },
  { id: 'block', name: 'Block', d: 7.6, x: 14.3, y: 5.6, font: 1.35 },
  { id: 'grenade', name: 'Bomb', d: 6, x: 22.2, y: 4.8, font: 1.15 },
  { id: 'pickup', name: 'Take', d: 6.6, x: 4.7, y: 14.1, font: 1.2 },
  { id: 'ult', name: 'Wrath', d: 6.6, x: 13.2, y: 14.3, font: 1.2 },
  { id: 'pause', name: 'Pause', d: 4.4, font: 1.2 },
  { id: 'stick', name: 'Stick', d: 11.6 },
];
export const SMALLEST = 0.6, LARGEST = 1.8, LABEL_MAX = 8;
export const cleanLabel = (s) => [...String(s ?? '').replace(/\s+/g, ' ').trimStart()].slice(0, LABEL_MAX).join('');
const within = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// a saved layout with everything that cannot be right in it put back to how it was
export function touchLayout(raw) {
  const out = {}, m = raw && typeof raw === 'object' ? raw : {};
  for (const b of TOUCH) {
    const r = m[b.id] && typeof m[b.id] === 'object' ? m[b.id] : {}, p = r.at, ok = p && Number.isFinite(p.x) && Number.isFinite(p.y);
    out[b.id] = { s: Number.isFinite(r.s) ? within(r.s, SMALLEST, LARGEST) : 1, label: typeof r.label === 'string' ? cleanLabel(r.label).trimEnd() : '' };
    if (b.id === 'stick') out.stick = { s: out.stick.s, side: r.side === 'right' ? 'right' : 'left' };
    else out[b.id].at = ok ? { h: p.h === 'l' ? 'l' : 'r', v: p.v === 't' ? 't' : 'b', x: within(p.x, 0, 400), y: within(p.y, 0, 400) } : null;
  }
  return out;
}

// what a button says: the player's own word for it, if there is one
export const touchLabel = (id) => G.settings.touch[id].label || TOUCH.find((b) => b.id === id).name;
export const renamed = (id) => !!G.settings.touch[id].label;
export const attackSide = () => (G.settings.touch.stick.side === 'right' ? 'left' : 'right');

// size, place and lettering of a button (its node) on the screen. The browser keeps it on the glass, however small the window.
export function layButton(b, node) {
  const T = G.settings.touch[b.id], d = b.d * T.s, at = T.at || (b.x ? { h: 'r', v: 'b', x: b.x, y: b.y } : null), st = node.style;
  const letters = [...(T.label || b.name)].length;
  st.width = st.height = d.toFixed(2) + 'rem';
  st.setProperty('--k', T.s);
  st.fontSize = Math.min(b.font * T.s, (d * 1.16) / letters).toFixed(2) + 'rem';
  node.classList.toggle('placed', !!at);
  const edge = (v, inset) => `clamp(var(${inset}), calc(${(v - d / 2).toFixed(2)}rem + var(${inset})), calc(100% - ${d.toFixed(2)}rem))`;
  st.right = at && at.h === 'r' ? edge(at.x, '--sar') : 'auto'; st.left = at && at.h === 'l' ? edge(at.x, '--sal') : 'auto';
  st.bottom = at && at.v === 'b' ? edge(at.y, '--sab') : 'auto'; st.top = at && at.v === 't' ? edge(at.y, '--sat') : 'auto';
}
