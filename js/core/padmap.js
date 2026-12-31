// What the buttons of a gamepad do, and what they are called on the one in the player's hands.
// A button is known by its place in the browser's standard layout: 0 is the lower face button, 12-15 the D-pad.

export const PAD_ACTIONS = [
  { id: 'attack', name: 'Attack', at: 2 },
  { id: 'attack2', name: 'Attack, second button', at: 7 },
  { id: 'block', name: 'Block', at: 6 },
  { id: 'roll', name: 'Dodge roll', at: 1 },
  { id: 'jump', name: 'Jump', at: 0 },
  { id: 'pickup', name: 'Take · claim · mount', at: 3 },
  { id: 'grenade', name: 'Grenade', at: 5 },
  { id: 'ult', name: 'Wrath', at: 4 },
  { id: 'pause', name: 'Pause', at: 9 },
];
export const padDefaults = () => Object.fromEntries(PAD_ACTIONS.map((a) => [a.id, a.at]));

// a saved layout, or the usual one if anything about it is wrong. One from before there was a block has everything but that: it is
// kept as it is, and the block gets a button nobody uses
export function padLayout(m) {
  if (m && typeof m === 'object' && m.block === undefined) { const taken = Object.values(m); m = { ...m, block: [6, 10, 8, 11, 7, 4, 5].find((i) => !taken.includes(i)) }; }
  const all = m ? PAD_ACTIONS.map((a) => m[a.id]) : [];
  const whole = all.length && all.every((i) => Number.isInteger(i) && i >= 0 && i < 64) && new Set(all).size === all.length;
  return whole ? Object.fromEntries(PAD_ACTIONS.map((a) => [a.id, m[a.id]])) : padDefaults();
}
export const padUse = (m, button) => PAD_ACTIONS.find((a) => m[a.id] === button) || null;
// Give an action a button. An action that already had it takes the one given up, so that nothing is ever left
// without a button and no button does two things. Returns that action, or null.
export function padBind(m, id, button) {
  const other = padUse(m, button), old = m[id];
  m[id] = button;
  if (!other || other.id === id) return null;
  m[other.id] = old;
  return other;
}

const CROSS = ['D-PAD UP', 'D-PAD DOWN', 'D-PAD LEFT', 'D-PAD RIGHT'];
const NAMES = {
  xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'BACK', 'START', 'L3', 'R3', ...CROSS, 'GUIDE'],
  sony: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'SHARE', 'OPTIONS', 'L3', 'R3', ...CROSS, 'PS', 'TOUCHPAD'],
  nintendo: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−', '+', 'L3', 'R3', ...CROSS, 'HOME', 'CAPTURE'],
};
// pad: the browser's name for the gamepad. standard: whether its buttons are in the standard places
export function buttonName(i, pad = '', standard = true) {
  const family = /054c|dualshock|dualsense|playstation/i.test(pad) ? 'sony' : /057e|nintendo|joy-?con|pro controller/i.test(pad) ? 'nintendo' : 'xbox';
  return (standard && NAMES[family][i]) || `BUTTON ${i + 1}`;
}
