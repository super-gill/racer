/**
 * Keyboard. Tracks which keys are held and which were pressed since the last frame,
 * and turns them into the raw input the simulation expects (see applyHumanInput in shared/levers.js).
 * Over the network, this raw input is what a player will send to the host.
 */

import { FIXED_DT } from '../shared/config.js';
import { mouse, wheelBalance, pointSteer, centreWheel } from './mouse.js';
import { KeySteer } from './steadySteer.js';
import { steerLimit } from './steerRate.js';
import { CONTROL_MODE_KEY, client, usesMouse } from './state.js';
import { storage } from './storage.js';
import { readPad, resetPad } from './gamepad.js';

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

/** A controller button that does what a key does: counts as that key pressed, not held. */
export function pressKey(code) {
  keysPressed.add(code);
  for (const fn of firstKeyHandlers) fn();
}

/** -1, 0 or 1 from two groups of keys. */
const axis = (positive, negative) => (isDown(...positive) ? 1 : 0) - (isDown(...negative) ? 1 : 0);

/** Keys pressed since the last call. Clears the list. */
export function takePressed() {
  const pressed = new Set(keysPressed);
  keysPressed.clear();
  return pressed;
}

/**
 * The left hand's live engine settings for this race (fuel map, the coolers' target heat). They're
 * kept here and sent with every input as the setting itself, so the LAN host always has the latest
 * (shared/race.js, applySystemsInput). controls.js changes them on 1 / 2 / 3 and Q / E and resets them for
 * each race. heatTarget null: the one the pod was built with.
 */
export const systems = { fuelMap: 'normal', heatTarget: null };
/** map: the fuel map the race starts on (raceSetup.js). */
export function resetSystems(map = 'normal') { systems.fuelMap = map; systems.heatTarget = null; resetPad(); resetSteering(); }

const keySteer = new KeySteer();
/** Forgets any turn asked for: the mouse wheel in the centre, no nose held. */
export function resetSteering() { centreWheel(); keySteer.reset(); }

/** Picks a control scheme and remembers it in this browser. */
export function setControlMode(mode) {
  client.controlMode = mode;
  try { storage.setItem(CONTROL_MODE_KEY, mode); } catch { /* not saved, still applied */ }
  resetSteering();
}

/**
 * The local player's raw input for this frame.
 * mode: 'point' (default) or 'mouse' (W/S both levers, the captured mouse steers, left button afterburner: client/mouse.js),
 *       'steady' (W/S both levers, A/D steadied: client/steadySteer.js), 'linked' (the same keys straight onto the levers),
 *       'manual' (W/S left lever, Up/Down right lever) or 'pad' (a controller, one hand per engine: client/gamepad.js).
 * 'point' and 'steady' work out a turn to ask for here and send it as mouse steering, so the simulation (and a LAN
 * host) knows nothing of them. pod: the pod being driven, and dt the time since the last call: both need them.
 *
 * Up and Down are the right lever in manual mode. With the other keyboard schemes Down is the air brakes.
 *
 * Slide catch, held: G. It keeps the mouse wheel in the centre while held.
 * Water injection, held: F, with the afterburner lit (shared/water.js).
 * Air brakes, held: the right mouse button with mouse steering, Down on the keyboard. Only the brakes: nothing else changes.
 */
export function readLocalInput(mode, recover = false, pod = null, dt = FIXED_DT) {
  const mouseMode = usesMouse(mode), keysMode = mode === 'steady' || mode === 'linked';
  const pad = mode === 'pad' ? readPad(mouse.rate, dt) : null;
  const slideCatch = isDown('KeyG') || pad?.slideCatch === true;
  if (slideCatch) resetSteering();
  const steer = mouseMode ? 0 : axis(['KeyD'], ['KeyA']);
  const steady = pod && mode === 'point' ? pointSteer(pod) : pod && mode === 'steady' ? keySteer.step(steer, pod, dt, steerLimit(mouse.rate)) : null;
  return {
    mode: pad ? pad.mode : mode === 'point' || mode === 'steady' ? 'mouse' : mode,
    throttle: axis(['KeyW'], ['KeyS']),
    steer,
    // Rounded so an idle mouse doesn't make every LAN input look new.
    balance: pad ? pad.balance : Math.round((steady ?? (mode === 'mouse' ? wheelBalance() : 0)) * 1000) / 1000,
    leverL: pad?.leverL ?? 0, leverR: pad?.leverR ?? 0,
    left: axis(['KeyW'], ['KeyS']),
    right: axis(['ArrowUp'], ['ArrowDown']),
    full: isDown('Space'),
    cut: isDown('KeyX'),
    boost: isDown('ShiftLeft', 'ShiftRight') || (mouseMode && mouse.boost) || pad?.boost === true,
    boostL: pad?.boostL === true, boostR: pad?.boostR === true,
    flapL: pad?.flapL ?? null, flapR: pad?.flapR ?? null,
    slideCatch,
    water: isDown('KeyF') || pad?.water === true,
    airBrake: (mouseMode && mouse.airBrake) || (keysMode && isDown('ArrowDown')) || pad?.airBrake === true,
    brakeL: pad?.brakeL ?? 0, brakeR: pad?.brakeR ?? 0,
    recover,
    fuelMap: systems.fuelMap,
    heatTarget: systems.heatTarget,
  };
}
