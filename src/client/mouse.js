/**
 * Mouse steering: a captured mouse (Pointer Lock, like a shooter) turned into a steering wheel.
 *
 * Moving the mouse left and right turns the wheel between -1 (full left) and 1 (full right), and the
 * wheel asks the steering assist for that fraction of its full turn rate (Levers.mouse in shared/levers.js): it stays where you leave it, so you
 * can hold a gentle 20% for a long sweeper instead of tapping a key on and off.
 *
 * Click the game to capture the mouse, Esc frees it. While captured:
 *   left button (held)  afterburner
 *   right button        snap the wheel back to centre
 * A dead zone round the centre gives no turn at all, so the pod runs straight without the wheel
 * having to sit exactly in the middle. Sensitivity, the dead zone and an optional self-centre are in the tuning panel (T) under "Mouse steering", and are
 * this player's own (never the LAN host's).
 */
import { tuning } from '../shared/tuning.js';
import { clamp } from '../shared/utils.js';

const PIXELS_TO_FULL_LOCK = 400;   // at sensitivity 1

export const mouse = {
  wheel: 0,          // -1 full left .. 1 full right
  boost: false,      // left button held while captured
  wanted: false,     // set every frame by main.js: is capturing allowed right now?
  get locked() { return document.pointerLockElement != null; },
};

/** Asks the browser for the mouse. Raw (unaccelerated) movement where the browser offers it. */
export function captureMouse() {
  const target = document.body;
  try {
    const request = target.requestPointerLock({ unadjustedMovement: true });
    // Browsers without raw movement reject that option: ask again without it.
    if (request && request.catch) request.catch(() => { try { target.requestPointerLock()?.catch?.(() => {}); } catch { /* refused */ } });
  } catch {
    try { target.requestPointerLock(); } catch { /* refused */ }
  }
}

export function releaseMouse() {
  if (mouse.locked) document.exitPointerLock();
  mouse.boost = false;
}

addEventListener('mousemove', (e) => {
  if (!mouse.locked) return;
  mouse.wheel = clamp(mouse.wheel + e.movementX * tuning.mouseSensitivity / PIXELS_TO_FULL_LOCK, -1, 1);
});

addEventListener('mousedown', (e) => {
  if (!mouse.locked) {
    // A left click on the game (not on a panel like tuning) captures the mouse.
    if (e.button === 0 && mouse.wanted && !e.target.closest?.('#tuning, .overlay.show, button, input, select')) captureMouse();
    return;
  }
  if (e.button === 0) mouse.boost = true;
  if (e.button === 2) mouse.wheel = 0;
  e.preventDefault();
});
addEventListener('mouseup', (e) => { if (e.button === 0) mouse.boost = false; });
addEventListener('contextmenu', (e) => { if (mouse.locked) e.preventDefault(); });
addEventListener('blur', () => { mouse.boost = false; });
document.addEventListener('pointerlockchange', () => { if (!mouse.locked) mouse.boost = false; });

/** Every frame: lets go of the mouse when it isn't wanted, and drifts the wheel back if self-centre is on. */
export function updateMouse(dt, wanted) {
  mouse.wanted = wanted;
  if (!wanted && mouse.locked) releaseMouse();
  if (tuning.mouseSelfCentre > 0 && mouse.locked) mouse.wheel *= Math.exp(-tuning.mouseSelfCentre * dt);
}

/**
 * The steering demand the wheel asks for, after the dead zone: nothing while the wheel is within
 * mouseDeadZone of centre, then rising from 0 so the far end is still full lock.
 */
export function wheelBalance(wheel = mouse.wheel) {
  const dead = clamp(tuning.mouseDeadZone, 0, 0.9);
  const amount = Math.abs(wheel);
  return amount <= dead ? 0 : Math.sign(wheel) * (amount - dead) / (1 - dead);
}

/** Back to centre (a new race, or switching to mouse steering). */
export function centreWheel() { mouse.wheel = 0; }
