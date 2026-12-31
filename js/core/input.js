// Unified input: gamepad, touch (virtual stick + tap/swipe) and keyboard/mouse.
// The game reads one device-agnostic state object; edge flags are cleared by endFrame().
//
// Gamepad (standard mapping; every button and the stick can be changed in Settings, see padmap.js):
//   Left stick / D-pad  move            A  jump          B  roll-dodge
//   X or RT             attack          Y  pick up / mount   RB  grenade (hold to aim)   LB  Wrath (ultimate)
//   Start               pause
//   In menus, always: A confirms, B goes back. (paused) Right stick pan, LT/RT zoom, R3 recentre, D-pad menu
// Touch:
//   Left side  virtual stick            Right side  tap = attack, swipe = roll-dodge
//   On-screen buttons for jump, grenade (hold to aim), take/mount, Wrath, pause. Paused: drag = pan, pinch = zoom.
// Keyboard / mouse:
//   WASD/arrows move, J or click attack, Space jump, Shift or K roll, E pick up / mount, G grenade,
//   R Wrath, Esc/P pause. Paused: WASD or drag pans, wheel or +/- zooms, arrows work the menu.

import { clamp } from './util.js';
import { G } from '../state.js';
import { buttonName, padUse } from './padmap.js';
import { touchLabel } from './touchmap.js';

export const Input = {
  device: 'kbm',                 // last device used: 'kbm' | 'touch' | 'pad'
  used: 0,                       // and when, on the page's clock
  move: { x: 0, y: 0 },          // screen space: x right, y up
  attackHeld: false, grenadeHeld: false,
  block: false,                  // held down: behind the guard (js/game/guard.js)
  attack: false, roll: false, rollDir: null, jump: false, pickup: false, grenade: false, ult: false, pause: false,
  press: false,                  // the attack button, or a finger on the attack side, went down this very frame. On touch `attack` comes a
                                 // beat later (a tap has to be told from a swipe), too late to judge a blow's timing by
  grenadeUp: false,              // the grenade button was let go (as against: the hold was lost to a pause)
  dropped: false,                // holds were just thrown away (pause, menu, focus lost): whatever was being aimed is off
  // pause free-look, accumulated per frame
  panX: 0, panY: 0, zoomMul: 1, recenter: false,
  // the camera behind the gladiator (js/game/shoulder.js): lookOn, set by the game, while it can be turned. lookX, lookY: by how
  // much, in radians, this frame. lock: fix it on a foe, or let go of them
  // camera: go over to it, or back to the one above
  lookOn: false, lookX: 0, lookY: 0, lock: false, camera: false,
  // menu navigation edges
  navX: 0, navY: 0, confirm: false, back: false,
  padConnected: false, padName: '', padStandard: true,
  gameplay: false,               // set by the game: true while the pit is live (enables stick/taps)
  freeLook: false,               // set by the game while paused
  onDevice: null,                // callback when the active device changes
};

const keys = new Set();
const edge = { attack: false, press: false, roll: false, jump: false, pickup: false, grenade: false, grenadeUp: false, ult: false, pause: false, confirm: false, back: false, navX: 0, navY: 0, lock: false, camera: false, block: false };
let kbAttack = false, mouseAttack = false, padAttack = false, touchAttack = false;
let kbBomb = false, padBomb = false, touchBomb = false;
let kbBlock = false, mouseBlock = false, padBlock = false, touchBlock = false;

function setDevice(d) {
  Input.used = performance.now();
  if (Input.device !== d) {
    Input.device = d;
    document.body.dataset.device = d;
    if (Input.onDevice) Input.onDevice(d);
  }
}

// ---------------------------------------------------------------- keyboard
const KEYMAP = {
  attack: ['KeyJ', 'Enter', 'KeyZ'], jump: ['Space'], roll: ['ShiftLeft', 'ShiftRight', 'KeyK', 'KeyX'],
  block: ['KeyL', 'KeyI'], pickup: ['KeyE', 'KeyF'], grenade: ['KeyG', 'KeyQ'], ult: ['KeyR', 'KeyV'], pause: ['Escape', 'KeyP'],
};
function onKeyDown(e) {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  if (e.metaKey) return;          // a shortcut of the Mac, not a move
  if (e.repeat) { if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault(); return; }
  setDevice('kbm');
  keys.add(e.code);
  const inMenu = !Input.gameplay;
  if (KEYMAP.pause.includes(e.code)) { edge.pause = true; if (inMenu) edge.back = true; }
  if (inMenu) {
    const wasd = !Input.freeLook; // while paused, WASD pans the camera instead
    if (e.code === 'ArrowUp' || (wasd && e.code === 'KeyW')) edge.navY = -1;
    if (e.code === 'ArrowDown' || (wasd && e.code === 'KeyS')) edge.navY = 1;
    if (e.code === 'ArrowLeft' || (wasd && e.code === 'KeyA')) edge.navX = -1;
    if (e.code === 'ArrowRight' || (wasd && e.code === 'KeyD')) edge.navX = 1;
    if (e.code.startsWith('Arrow')) e.preventDefault();
    if (e.code === 'Enter' || e.code === 'Space') { edge.confirm = true; e.preventDefault(); }
    if (e.code === 'Backspace') edge.back = true;
    return;
  }
  if (KEYMAP.attack.includes(e.code)) { edge.attack = true; kbAttack = true; }
  if (KEYMAP.jump.includes(e.code)) edge.jump = true;
  if (KEYMAP.roll.includes(e.code)) edge.roll = true;
  if (KEYMAP.block.includes(e.code)) { edge.block = true; kbBlock = true; }
  if (KEYMAP.pickup.includes(e.code)) edge.pickup = true;
  if (KEYMAP.grenade.includes(e.code)) { edge.grenade = true; kbBomb = true; }
  if (KEYMAP.ult.includes(e.code)) edge.ult = true;
  if (Input.lookOn) { if (e.code === 'KeyC' || e.code === 'Tab') { edge.lock = true; e.preventDefault(); } if (e.code !== 'Escape' && !KEYMAP.pause.includes(e.code)) holdMouse(document.body); }
  if (e.code === 'KeyT') edge.camera = true;
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
}
function onKeyUp(e) {
  keys.delete(e.code);
  if (e.key === 'Meta') { keys.clear(); dropHolds(); }          // while Command is held a Mac says nothing of other keys let go
  if (KEYMAP.attack.includes(e.code)) kbAttack = false;
  if (KEYMAP.block.includes(e.code)) kbBlock = false;
  if (KEYMAP.grenade.includes(e.code) && kbBomb) { kbBomb = false; edge.grenadeUp = true; }
}

// ---------------------------------------------------------------- touch + mouse (pointer events)
const stick = { id: null, ox: 0, oy: 0, x: 0, y: 0, el: null, knob: null };
const gesture = { id: null, sx: 0, sy: 0, x: 0, y: 0, t0: 0, decided: null, ax: 0, ay: 0, at: 0, rolledAt: -1e9 };
const pointers = new Map(); // free-look pointers
let pinchDist = 0;
const stickR = () => 58 * G.settings.touch.stick.s;
const SWIPE_PX = 34, SWIPE_MS = 220, TAP_MS = 85;

// The browser tells of the first button of a mouse that goes down and of the last that comes up; what the others do in between it only
// mentions while the mouse moves. The left one strikes, the right one blocks, and both are often down at once.
let clicks = 0;
function mouseButtons(now, fresh = false) {
  const down = now & ~(fresh ? 0 : clicks), up = clicks & ~now; clicks = now;
  if (down & 1) { edge.attack = true; mouseAttack = true; } if (up & 1) mouseAttack = false;
  if (down & 2) { edge.block = true; mouseBlock = true; } if (up & 2) mouseBlock = false;
  if (down & 4 && Input.lookOn) edge.lock = true;
}
function onPointerDown(e) {
  const touch = e.pointerType === 'touch' || e.pointerType === 'pen';
  setDevice(touch ? 'touch' : 'kbm');   // a finger on a menu button counts too, so the touch controls are up before the fight
  if (e.target.closest && e.target.closest('button, input, .panel, a')) return;
  if (Input.freeLook) {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinchDist = Math.hypot(a.x - b.x, a.y - b.y); }
    e.preventDefault();
    return;
  }
  if (!Input.gameplay) return;
  e.preventDefault();
  if (!touch) { // mouse
    if (Input.lookOn) holdMouse(e.currentTarget);
    mouseButtons(e.buttons, true);
    return;
  }
  const w = window.innerWidth, inset = G.settings.touch.stick.side === 'right' ? w - e.clientX : e.clientX;
  if (inset < w * 0.45 && stick.id === null) {
    stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; stick.x = 0; stick.y = 0;
    showStick(true);
  } else if (gesture.id === null) {
    gesture.id = e.pointerId; gesture.sx = gesture.x = gesture.ax = e.clientX; gesture.sy = gesture.y = gesture.ay = e.clientY;
    gesture.t0 = gesture.at = performance.now(); gesture.decided = null; edge.press = true;
  }
}
function onPointerMove(e) {
  if (e.pointerType === 'mouse' && clicks && Input.gameplay && e.buttons !== clicks) mouseButtons(e.buttons);
  if (Input.freeLook && pointers.has(e.pointerId)) {
    const p = pointers.get(e.pointerId);
    if (pointers.size === 1) { Input.panX += e.clientX - p.x; Input.panY += e.clientY - p.y; }
    p.x = e.clientX; p.y = e.clientY;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDist > 0 && d > 0) Input.zoomMul *= d / pinchDist;
      pinchDist = d;
    }
    return;
  }
  if (Input.lookOn && e.pointerType === 'mouse') { Input.lookX += clamp(e.movementX || 0, -160, 160) * 0.0026; Input.lookY += clamp(e.movementY || 0, -160, 160) * 0.0019; return; }
  if (e.pointerId === stick.id) {
    let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy;
    const d = Math.hypot(dx, dy), STICK_R = stickR();
    if (d > STICK_R) { // drag the base along so the thumb never runs out of travel
      stick.ox += (dx / d) * (d - STICK_R); stick.oy += (dy / d) * (d - STICK_R);
      dx = e.clientX - stick.ox; dy = e.clientY - stick.oy;
    }
    stick.x = dx / STICK_R; stick.y = -dy / STICK_R;
    showStick(true);
  } else if (e.pointerId === gesture.id) {
    // A swipe is a quick flick: SWIPE_PX of travel inside a short sliding window. It counts at any
    // moment of the touch, so a thumb that is holding to attack can flick into a roll without lifting.
    const now = performance.now();
    if (now - gesture.at > SWIPE_MS) { gesture.ax = gesture.x; gesture.ay = gesture.y; gesture.at = now; }
    if (Input.lookOn && gesture.decided !== 'swipe') Input.lookX += (e.clientX - gesture.x) * 0.0052;          // drawn slowly, it turns the camera
    gesture.x = e.clientX; gesture.y = e.clientY;
    const dx = gesture.x - gesture.ax, dy = gesture.y - gesture.ay, d = Math.hypot(dx, dy);
    if (d > SWIPE_PX && now - gesture.rolledAt > 320) {
      gesture.decided = 'swipe'; gesture.rolledAt = now; touchAttack = false;
      gesture.ax = gesture.x; gesture.ay = gesture.y; gesture.at = now;
      edge.roll = true;
      Input.rollDir = { x: dx / d, y: -dy / d };
    }
  }
}
function onPointerUp(e) {
  if (pointers.has(e.pointerId)) { pointers.delete(e.pointerId); pinchDist = 0; }
  if (e.pointerType === 'mouse') { clicks = e.buttons || 0; if (!(clicks & 1)) mouseAttack = false; if (!(clicks & 2)) mouseBlock = false; }
  if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; showStick(false); }
  if (e.pointerId === gesture.id) {
    if (!gesture.decided) edge.attack = true; // quick tap
    gesture.id = null; gesture.decided = null; touchAttack = false;
  }
}
// The mouse that turns the camera is not to run off the page. Whoever takes it back (Esc) means to pause.
let held = false;
function holdMouse(el) { if (document.pointerLockElement || !el.requestPointerLock) return; try { const q = el.requestPointerLock(); if (q && q.catch) q.catch(() => {}); } catch (e) { /* not allowed here: the camera turns by itself */ } }
function mouseHeld() { const now = !!document.pointerLockElement; if (held && !now && Input.lookOn && Input.gameplay) edge.pause = true; held = now; }
function onWheel(e) {
  if (!Input.freeLook) return;
  Input.zoomMul *= Math.exp(-e.deltaY * 0.0014);
  e.preventDefault();
}
function showStick(on) {
  if (!stick.el) return;
  stick.el.style.opacity = on ? '1' : '0';
  if (on) {
    stick.el.style.transform = `translate(${stick.ox}px, ${stick.oy}px)`;
    const r = stickR() * 0.8;
    stick.el.style.setProperty('--k', G.settings.touch.stick.s);
    stick.knob.style.transform = `translate(${stick.x * r}px, ${-stick.y * r}px)`;
  }
}

// On-screen action buttons call these as a finger lands on one and lifts again.
export function pressAction(name) { setDevice('touch'); edge[name] = true; if (name === 'grenade') touchBomb = true; if (name === 'block') touchBlock = true; }
// a flick of the finger that holds the block button: a sidestep that way
export function flick(dx, dy) { const d = Math.hypot(dx, dy) || 1; edge.roll = true; Input.rollDir = { x: dx / d, y: -dy / d }; }
export function releaseAction(name, lost = false) { if (name === 'block') touchBlock = false; if (name === 'grenade' && touchBomb) { touchBomb = false; edge.grenadeUp = !lost; } }

// ---------------------------------------------------------------- gamepad
const prevBtn = [];
let navRepeat = 0, navLast = { x: 0, y: 0 };
const DEAD = 0.22;
const MENU_BUTTONS = [0, 1, 12, 13, 14, 15];      // confirm, back and the D-pad belong to the menu while one is open, even if pause is on one of them
const dz = (v) => (Math.abs(v) < DEAD ? 0 : (v - Math.sign(v) * DEAD) / (1 - DEAD));

function getPad() {
  let pads = [];
  try { pads = navigator.getGamepads(); } catch (e) { /* none here, or not allowed in this frame */ }
  for (const p of pads) if (p && p.connected && p.buttons.length >= 10) return p;
  return null;
}
let padRef = null;
let padMove = { x: 0, y: 0 };

// The next button pressed goes to fn(index) and to nobody else. Whatever is held now must be let go first.
// Returns a way to call it off.
let ear = null;
export function nextPadButton(fn) { const me = ear = { fn, open: false }; return () => { if (ear === me) ear = null; }; }

function pollPad(dt) {
  const p = getPad();
  padRef = p;
  Input.padConnected = !!p;
  padMove.x = padMove.y = 0; padAttack = false; padBlock = false;
  if (!p) { padBomb = false; return; }
  if (Input.padName !== p.id) { Input.padName = p.id; Input.padStandard = p.mapping === 'standard'; if (Input.onDevice) Input.onDevice(Input.device); }
  const M = G.settings.pad, b = (i) => !!(p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > 0.45));
  const hit = (i) => b(i) && !prevBtn[i];
  if (ear) {                       // a button is being chosen: nothing else listens
    const down = p.buttons.findIndex((q, i) => b(i));
    if (down < 0) ear.open = true;
    for (let i = 0; i < p.buttons.length; i++) prevBtn[i] = b(i);
    if (down >= 0) setDevice('pad');
    if (down >= 0 && ear.open) { const { fn } = ear; ear = null; fn(down); }
    return;
  }
  const ax = Input.gameplay && G.settings.padStick === 'right' ? 2 : 0;             // the stick that moves
  let lx = dz(p.axes[ax] || 0), ly = dz(p.axes[ax + 1] || 0);
  const cross = (i) => b(i) && !(Input.gameplay && padUse(M, i));                   // a direction that has been given something else to do does not move
  if (cross(14)) lx = -1; if (cross(15)) lx = 1; if (cross(12)) ly = -1; if (cross(13)) ly = 1;
  const raw = !ax && p.mapping !== 'standard' && p.axes.length > 5 ? 1 : 0;          // some pads the browser does not know have a trigger between the two sticks
  const rx = dz(p.axes[2 - ax + raw] || 0), ry = dz(p.axes[3 - ax + raw] || 0);
  let any = Math.abs(lx) + Math.abs(ly) + Math.abs(rx) + Math.abs(ry) > 0.01;
  for (let i = 0; i < p.buttons.length; i++) if (b(i)) any = true;
  if (any) setDevice('pad');

  if (hit(M.pause) && (Input.gameplay || !MENU_BUTTONS.includes(M.pause))) edge.pause = true;
  if (Input.freeLook) {
    // pan with the right stick, zoom with triggers (left stick / d-pad work the pause menu)
    const sp = 900 * dt;
    Input.panX -= rx * sp; Input.panY -= ry * sp;
    const pull = (i) => (p.buttons[i] && i !== M.pause ? p.buttons[i].value : 0), lt = pull(6), rt = pull(7);
    Input.zoomMul *= Math.exp((rt - lt) * 1.6 * dt);
    if ((hit(11) && M.pause !== 11) || (hit(10) && M.pause !== 10)) Input.recenter = true;
  }
  if (Input.gameplay) {
    padMove.x = lx; padMove.y = -ly;
    if (hit(M.attack) || hit(M.attack2)) edge.attack = true;
    padAttack = b(M.attack) || b(M.attack2);
    if (hit(M.block)) edge.block = true; padBlock = b(M.block);
    if (hit(M.jump)) edge.jump = true;
    if (hit(M.roll)) edge.roll = true;
    if (hit(M.pickup)) edge.pickup = true;
    if (hit(M.grenade)) { edge.grenade = true; padBomb = true; }
    else if (padBomb && !b(M.grenade)) { padBomb = false; edge.grenadeUp = true; }
    if (hit(M.ult)) edge.ult = true;
    if (Input.lookOn) { const turn = (v) => v * (0.45 + 0.55 * Math.abs(v)); Input.lookX += turn(rx) * 3.1 * dt; Input.lookY += turn(ry) * 1.7 * dt; const press = ax ? 10 : 11; if (hit(press) && !padUse(M, press)) edge.lock = true; }
  } else {
    // menus: stick / d-pad with key-repeat
    const nx = Math.abs(lx) > 0.55 ? Math.sign(lx) : 0, ny = Math.abs(ly) > 0.55 ? Math.sign(ly) : 0;
    if (nx !== navLast.x || ny !== navLast.y) {
      navLast = { x: nx, y: ny }; navRepeat = 0.38;
      if (nx) edge.navX = nx; if (ny) edge.navY = ny;
    } else if (nx || ny) {
      navRepeat -= dt;
      if (navRepeat <= 0) { navRepeat = 0.13; if (nx) edge.navX = nx; if (ny) edge.navY = ny; }
    }
    if (hit(0)) edge.confirm = true;
    if (hit(1)) edge.back = true;
  }
  for (let i = 0; i < p.buttons.length; i++) prevBtn[i] = b(i);
}

export function rumble(strong = 0.5, weak = 0.5, ms = 120) {
  if (!G.settings || !G.settings.vibration) return;
  try {
    if (Input.device === 'pad' && padRef && padRef.vibrationActuator && padRef.vibrationActuator.playEffect) {
      padRef.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: clamp(strong, 0, 1), weakMagnitude: clamp(weak, 0, 1) });
    } else if (Input.device === 'touch' && navigator.vibrate) {
      navigator.vibrate(Math.round(ms * 0.5));
    }
  } catch (e) { /* haptics unsupported */ }
}

// ---------------------------------------------------------------- frame API
export function initInput(layer) {
  stick.el = document.getElementById('stick');
  stick.knob = document.getElementById('stick-knob');
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => { keys.clear(); dropHolds(); });
  layer.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  document.addEventListener('pointerlockchange', mouseHeld);
  layer.addEventListener('wheel', onWheel, { passive: false });
  layer.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('gamepadconnected', (e) => { Input.padConnected = true; Input.padName = e.gamepad.id; setDevice('pad'); });
  window.addEventListener('gamepaddisconnected', () => { Input.padConnected = false; });
  // phones and tablets start on the touch layout; the first key, click or pad button switches it
  if (window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches) Input.device = 'touch';
  document.body.dataset.device = Input.device;
}

export function pollInput(dt) {
  pollPad(dt);
  // touch attack: a still finger becomes an attack after a short beat, and repeats while held
  if (gesture.id !== null && !gesture.decided && performance.now() - gesture.t0 > TAP_MS) {
    gesture.decided = 'attack'; edge.attack = true; touchAttack = true;
  }
  // movement: keyboard + stick + pad, strongest wins
  let x = 0, y = 0;
  if (Input.gameplay) {
    if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) y += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) y -= 1;
    if (x || y) { const l = Math.hypot(x, y); x /= l; y /= l; }
    if (Math.hypot(stick.x, stick.y) > Math.hypot(x, y)) { x = stick.x; y = stick.y; }
    if (Math.hypot(padMove.x, padMove.y) > Math.hypot(x, y)) { x = padMove.x; y = padMove.y; }
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    if (l < 0.12) { x = 0; y = 0; }
  } else if (Input.freeLook) {
    const sp = 700 * dt;
    if (keys.has('KeyA')) Input.panX += sp;
    if (keys.has('KeyD')) Input.panX -= sp;
    if (keys.has('KeyW')) Input.panY += sp;
    if (keys.has('KeyS')) Input.panY -= sp;
    if (keys.has('Equal') || keys.has('NumpadAdd')) Input.zoomMul *= Math.exp(1.5 * dt);
    if (keys.has('Minus') || keys.has('NumpadSubtract')) Input.zoomMul *= Math.exp(-1.5 * dt);
  }
  Input.move.x = x; Input.move.y = y;
  Input.attackHeld = Input.gameplay && (kbAttack || mouseAttack || padAttack || touchAttack);
  Input.grenadeHeld = Input.gameplay && (kbBomb || padBomb || touchBomb);
  Input.block = Input.gameplay && (edge.block || kbBlock || mouseBlock || padBlock || touchBlock);          // held, or down and up again since the last frame
  Input.press = edge.press || (edge.attack && Input.device !== 'touch');
  Input.attack = edge.attack; Input.roll = edge.roll; Input.jump = edge.jump;
  Input.pickup = edge.pickup; Input.grenade = edge.grenade; Input.grenadeUp = edge.grenadeUp; Input.ult = edge.ult; Input.pause = edge.pause;
  Input.lock = edge.lock; Input.camera = edge.camera; if (!Input.lookOn && document.pointerLockElement) { held = false; document.exitPointerLock(); }
  Input.confirm = edge.confirm; Input.back = edge.back; Input.navX = edge.navX; Input.navY = edge.navY;
  if (!edge.roll) Input.rollDir = null;
  for (const k in edge) edge[k] = typeof edge[k] === 'number' ? 0 : false;
}

export function endFrame() {
  Input.panX = Input.panY = 0; Input.zoomMul = 1; Input.recenter = false; Input.lookX = Input.lookY = 0;
}

// Let go of everything held without it counting as a release: an aimed throw is lowered, not loosed.
function dropHolds() {
  kbAttack = mouseAttack = padAttack = touchAttack = kbBomb = padBomb = touchBomb = kbBlock = mouseBlock = padBlock = touchBlock = false; clicks = 0;
  edge.grenadeUp = false; Input.dropped = true;
}

export function resetGameplayInput() {
  keys.clear(); dropHolds();
  stick.id = null; stick.x = stick.y = 0; showStick(false);
  gesture.id = null; gesture.decided = null;
  pointers.clear();
}

// Button glyphs for prompts, per active device. On a gamepad: whatever the player has put the action on.
export const padButton = (i) => buttonName(i, Input.padName, Input.padStandard);
export const padGlyph = (action) => padButton(action === 'confirm' ? 0 : action === 'back' ? 1 : G.settings.pad[action]);
const GLYPH = {
  kbm: { attack: 'J', block: 'L', jump: 'SPACE', roll: 'SHIFT', pickup: 'E', grenade: 'G', ult: 'R', pause: 'ESC', confirm: 'ENTER', back: 'ESC' },
  touch: { attack: 'TAP', roll: 'SWIPE', confirm: 'TAP', back: 'BACK' },        // the rest are buttons, and say what the player has them say
};
export const glyph = (action) => (Input.device === 'pad' ? padGlyph(action) : Input.device === 'touch' && G.settings.touch[action] ? touchLabel(action).toUpperCase() : (GLYPH[Input.device] || GLYPH.kbm)[action]) || '';
