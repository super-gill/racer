/**
 * Keyboard. Tracks which keys are held and which were pressed since the last frame,
 * and turns them into the raw input the simulation expects (see applyHumanInput in shared/levers.js).
 * Over the network, this raw input is what a player will send to the host.
 */

import { mouse, wheelBalance, centreWheel } from './mouse.js';

const keysDown = new Set();
const keysPressed = new Set();
const GAME_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab', 'Backspace']);
const firstKeyHandlers = [];

/** Runs fn on every key press (used to unlock browser audio). */
export function onKeyPress(fn) { firstKeyHandlers.push(fn); }

/** Shift can miss its keyup (both Shifts held, or let go during a Windows shortcut), which would leave the
 * afterburner on. Every key event says whether Shift is really down, so trust that. */
function syncShift(e) {
  if (!e.shiftKey) { keysDown.delete('ShiftLeft'); keysDown.delete('ShiftRight'); }
}

addEventListener('keydown', (e) => {
  syncShift(e);
  if (e.target instanceof HTMLInputElement) return;
  if (!keysDown.has(e.code)) keysPressed.add(e.code);
  keysDown.add(e.code);
  if (GAME_KEYS.has(e.code)) e.preventDefault();
  for (const fn of firstKeyHandlers) fn();
});
addEventListener('keyup', (e) => { keysDown.delete(e.code); syncShift(e); });
addEventListener('blur', () => keysDown.clear());

export const isDown = (...codes) => codes.some((c) => keysDown.has(c));
export const anyKeyDown = () => keysDown.size > 0;

/** -1, 0 or 1 from two groups of keys. */
const axis = (positive, negative) => (isDown(...positive) ? 1 : 0) - (isDown(...negative) ? 1 : 0);

/** Keys pressed since the last call. Clears the list. */
export function takePressed() {
  const pressed = new Set(keysPressed);
  keysPressed.clear();
  return pressed;
}

/**
 * The left hand's live engine settings for this race (fuel map, auto flaps' target heat). They're
 * kept here and sent with every input as the setting itself, so the LAN host always has the latest
 * (shared/race.js, applySystemsInput). controls.js changes them on 1 / 2 / 3 and Q / E and resets them for
 * each race. heatTarget null: the one the pod was built with.
 */
export const systems = { fuelMap: 'normal', heatTarget: null };
export function resetSystems() { systems.fuelMap = 'normal'; systems.heatTarget = null; }

/**
 * The local player's raw input for this frame.
 * mode: 'assisted' (default: like linked, with the split set by the steering assist, shared/steeringAssist.js),
 *       'linked' (W/S both levers, A/D split), 'manual' (W/S left lever, Up/Down right lever)
 *       or 'mouse' (W/S both levers, the captured mouse sets the split, left button afterburner: client/mouse.js).
 *
 * Cooling flaps (shared/flaps.js), held: Left arrow the left engine's, Right arrow the right's, F both.
 * With mouse steering A and D are free (the mouse steers), so they work the left and right engine's flaps:
 * the left hand runs the engines while the right hand drives. In mouse, linked and assisted modes Down also
 * works both; the arrows don't drive in those modes (W A S D only). In manual mode Up and Down stay on the right lever.
 *
 * Slide catch, held: G. It keeps the mouse wheel in the centre while held.
 * Air brakes, held: the right mouse button with mouse steering. Only the brakes: nothing else changes.
 */
export function readLocalInput(mode, recover = false) {
  const both = isDown('KeyF') || (mode !== 'manual' && isDown('ArrowDown'));
  const mouseMode = mode === 'mouse';
  const slideCatch = isDown('KeyG');
  if (slideCatch && mouseMode) centreWheel();
  return {
    mode,
    throttle: axis(['KeyW'], ['KeyS']),
    steer: mode === 'mouse' ? 0 : axis(['KeyD'], ['KeyA']),
    // Rounded so an idle mouse doesn't make every LAN input look new.
    balance: mode === 'mouse' ? Math.round(wheelBalance() * 1000) / 1000 : 0,
    left: axis(['KeyW'], ['KeyS']),
    right: axis(['ArrowUp'], ['ArrowDown']),
    full: isDown('Space'),
    cut: isDown('KeyX'),
    boost: isDown('ShiftLeft', 'ShiftRight') || (mode === 'mouse' && mouse.boost),
    slideCatch,
    airBrake: mouseMode && mouse.airBrake,
    recover,
    flapL: both || isDown('ArrowLeft') || (mouseMode && isDown('KeyA')),
    flapR: both || isDown('ArrowRight') || (mouseMode && isDown('KeyD')),
    fuelMap: systems.fuelMap,
    heatTarget: systems.heatTarget,
  };
}
