/**
 * Control schemes, pausing, capturing the mouse, and the live engine settings on the keys.
 */
import { trackInfo } from '../shared/track.js';
import { tuning } from '../shared/tuning.js';
import { toast } from './hud.js';
import { systems } from './input.js';
import { heatTargetOf, topHeat, HEAT_TARGET_MIN } from '../shared/flaps.js';
import { FUEL_MAP_NAMES } from '../shared/fuelMap.js';
import { mouse, centreWheel, captureMouse, takeScroll } from './mouse.js';
import { steerKind, steerRate, steerRateName, stepSteerRate } from './steerRate.js';
import { $ } from './dom.js';
import { CONTROL_MODE_KEY, client } from './state.js';
import { storage } from './storage.js';

export const CONTROL_MODE_NOTES = {
  mouse: 'Right hand steers with the mouse like a wheel, left hand runs the engines on the keys.',
  linked: 'Keyboard only: W S move both levers, A D pull the inside lever back. You catch the spin yourself.',
  manual: 'Keyboard only: W S left lever, Up Down right lever. Full control, hardest to drive.',
};

const FUEL_MAP_KEYS = { Digit1: 'lean', Digit2: 'normal', Digit3: 'rich', Numpad1: 'lean', Numpad2: 'normal', Numpad3: 'rich' };

/**
 * The left hand's live engine settings, in every control scheme: 1 / 2 / 3 pick the fuel map (Lean / Normal / Rich),
 * Q / E nudge the heat the cooler holds down / up, as far as the cooler allows. Kept in input.js and sent with every input.
 */
export function systemsKeys(pressed) {
  if (!client.localPod || !client.localPod.active) return;
  for (const [code, map] of Object.entries(FUEL_MAP_KEYS)) {
    if (!pressed.has(code)) continue;
    systems.fuelMap = map;
    toast(`Fuel map: ${FUEL_MAP_NAMES[map]}`);
  }
  const nudge = (pressed.has('KeyE') ? 1 : 0) - (pressed.has('KeyQ') ? 1 : 0);
  if (!nudge) return;
  const top = topHeat(client.localPod), from = systems.heatTarget ?? heatTargetOf(client.localPod);
  // Rounded to the step, so a few presses land back on tidy numbers.
  const step = tuning.heatTargetStep;
  const to = Math.min(top, Math.max(HEAT_TARGET_MIN, Math.round((from + nudge * step) / step) * step));
  systems.heatTarget = to;
  toast(`Heat target: ${Math.round(to * 100)}%${nudge > 0 && to >= top ? ', as hot as this cooler runs' : ''}`);
}

export function setPaused(paused) {
  client.paused = paused;
  $('pause-screen').classList.toggle('show', paused);
  $('pause-resume').textContent = client.controlMode === 'mouse' ? 'Click, P or Esc to resume' : 'Press P or Esc to resume';
}

/** Capturing the mouse is allowed while driving with nothing on top of the race. */
export function mouseWanted() {
  return client.controlMode === 'mouse' && client.screen === 'race' && !client.paused && client.localPod != null && client.localPod.active
    && !['tuning', 'help-screen', 'results-screen'].some((id) => $(id).classList.contains('show'));
}

// Esc frees a captured mouse. Solo: that also pauses (like P), so the pod isn't left driving itself into a wall;
// clicking the game, P or Esc carries on. LAN can't pause, so the wheel goes back to centre instead.
let mouseFreedAt = -1e9;
document.addEventListener('pointerlockchange', () => {
  if (mouse.locked || !mouse.wanted) return;           // released on purpose (paused, a panel opened, race over)
  mouseFreedAt = performance.now();
  if (client.mode === 'solo') setPaused(true);
  else centreWheel();
});
/** Some browsers also pass on the Esc that freed the mouse: that one shouldn't unpause straight away. */
export const escFreedMouse = () => performance.now() - mouseFreedAt < 300;
// Solo, paused by freeing the mouse: a click on the game carries on (and captures again).
addEventListener('mousedown', (e) => {
  if (e.button !== 0 || !client.paused || client.mode !== 'solo' || client.controlMode !== 'mouse' || client.screen !== 'race') return;
  if (/** @type {any} */ (e.target).closest?.('#tuning, button, input, select')) return;
  setPaused(false);
  mouse.wanted = true;
  captureMouse();
});

/** Every frame: the scroll wheel changes the steering amount of the kind of track you're on, and the mouse uses it. */
export function updateSteerRate() {
  const kind = steerKind(trackInfo);
  const steps = takeScroll();
  if (steps) {
    stepSteerRate(kind, steps);
    toast(`Steering: ${steerRateName(steerRate(kind))} (${kind === 'sprint' ? 'sprints' : 'circuits'})`);
  }
  mouse.rate = steerRate(kind);
}

/** Picks a control scheme and remembers it in this browser. */
export function setControlMode(mode) {
  client.controlMode = mode;
  try { storage.setItem(CONTROL_MODE_KEY, mode); } catch { /* not saved, still applied */ }
  if (mode === 'mouse') centreWheel();
}
