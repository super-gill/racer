/**
 * Mouse steering: a captured mouse (Pointer Lock, like a shooter) turned into a steering wheel.
 *
 * Moving the mouse left and right turns the wheel between -1 (full left) and 1 (full right), and the
 * wheel asks the steering assist for that fraction of its full turn rate (Levers.mouse in shared/levers.js): it stays where you leave it, so you
 * can hold a gentle 20% for a long sweeper instead of tapping a key on and off.
 *
 * Point to steer (steadySteer.js) uses the same wheel, but it unwinds as the pod turns, so there is no bringing it back.
 *
 * Click the game to capture the mouse, Esc frees it. While captured:
 *   left button (held)  afterburner
 *   right button (held) air brakes: drag only, steering and thrust carry on as they are
 *   middle button       snap the wheel back to centre
 *   scroll wheel        more or less steering (client/steerRate.js)
 * A dead zone round the centre gives no turn at all, so the pod runs straight without the wheel
 * having to sit exactly in the middle. Sensitivity, the dead zone and an optional self-centre are in the tuning panel (T) under "Mouse steering", and are
 * this player's own (never the LAN host's).
 */
import { tuning } from '../shared/tuning.js';
import { clamp } from '../shared/utils.js';
import { steerLimit, steerTravel } from './steerRate.js';
import { PointSteer, pointBalance } from './steadySteer.js';

const PIXELS_TO_FULL_LOCK = 400;   // at sensitivity 1
const SCROLL_NOTCH = 50;           // scroll distance (pixels) that counts as one step; a mouse notch is 100 or more
const SCROLL_LINE = 40;            // pixels per line, for browsers that report scrolling in lines

export const mouse = {
  wheel: 0,          // -1 full left .. 1 full right
  boost: false,      // left button held while captured
  airBrake: false,   // right button held while captured
  rate: 1,           // steering amount for this track (steerRate.js), set every frame by main.js
  scrolled: 0,       // scroll steps since the last takeScroll(), up is positive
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

/** Both buttons up, whatever the browser last said. */
function letGo() { mouse.boost = mouse.airBrake = false; }

export function releaseMouse() {
  if (mouse.locked) document.exitPointerLock();
  letGo();
}

addEventListener('mousemove', (e) => {
  if (!mouse.locked) return;
  mouse.wheel = clamp(mouse.wheel + e.movementX * tuning.mouseSensitivity * steerTravel(mouse.rate) / PIXELS_TO_FULL_LOCK, -1, 1);
});

addEventListener('mousedown', (e) => {
  if (!mouse.locked) {
    // A left click on the game (not on a panel like tuning) captures the mouse.
    if (e.button === 0 && mouse.wanted && !/** @type {any} */ (e.target).closest?.('#tuning, .overlay.show, button, input, select')) captureMouse();
    return;
  }
  if (e.button === 0) mouse.boost = true;
  if (e.button === 1) mouse.wheel = 0;
  if (e.button === 2) mouse.airBrake = true;
  e.preventDefault();
});
addEventListener('mouseup', (e) => {
  if (e.button === 0) mouse.boost = false;
  if (e.button === 2) mouse.airBrake = false;
});
// One step per event at most, so a mouse notch is always one step; a touchpad's small scrolls add up to one.
let scrollTravel = 0;
addEventListener('wheel', (e) => {
  if (!mouse.locked) return;
  const travel = -e.deltaY * (e.deltaMode === 0 ? 1 : SCROLL_LINE);
  if (travel * scrollTravel < 0) scrollTravel = 0;   // changed direction
  scrollTravel += travel;
  if (Math.abs(scrollTravel) < SCROLL_NOTCH) return;
  mouse.scrolled += Math.sign(scrollTravel);
  scrollTravel = 0;
});
addEventListener('contextmenu', (e) => { if (mouse.locked) e.preventDefault(); });
addEventListener('blur', letGo);
document.addEventListener('pointerlockchange', () => { if (!mouse.locked) letGo(); });

/** Every frame: lets go of the mouse when it isn't wanted, and drifts the wheel back at the self-centre speed, if any. */
export function updateMouse(dt, wanted, selfCentre = tuning.mouseSelfCentre) {
  mouse.wanted = wanted;
  if (!wanted && mouse.locked) releaseMouse();
  if (selfCentre > 0 && mouse.locked) mouse.wheel *= Math.exp(-selfCentre * dt);
}

/** Scroll steps since the last call. */
export function takeScroll() {
  const steps = mouse.scrolled;
  mouse.scrolled = 0;
  return steps;
}

/**
 * The steering demand the wheel asks for, after the dead zone: nothing while the wheel is within
 * mouseDeadZone of centre, then rising from 0 to the steering amount at the far end (full lock at 100%).
 */
export function wheelBalance(wheel = mouse.wheel) {
  const dead = clamp(tuning.mouseDeadZone, 0, 0.9);
  const amount = Math.abs(wheel);
  return amount <= dead ? 0 : Math.sign(wheel) * steerLimit(mouse.rate) * (amount - dead) / (1 - dead);
}

const pointing = new PointSteer();
/** Point to steer, once a step: unwinds the wheel by what the pod has turned, and returns the turn it asks for. */
export function pointSteer(pod) {
  mouse.wheel = pointing.unwind(mouse.wheel, pod.heading);
  return pointWheel(pod);
}
export const pointWheel = (pod) => pointBalance(mouse.wheel, pod.angVel, steerLimit(mouse.rate));

/** Back to centre (a new race, or switching to mouse steering). */
export function centreWheel() { mouse.wheel = 0; pointing.reset(); }
