/**
 * Control schemes, pausing, capturing the mouse, and the live engine settings on the keys.
 */
import { trackInfo } from '../shared/track.js';
import { tuning } from '../shared/tuning.js';
import { toast } from './hud.js';
import { systems, pressKey, resetSteering } from './input.js';
import { pollPad, padConnected, padLayout, nextPadLayout, padSwitches, dropBurners, raceKeys, menuKeysOf, hangarKeysOf, menuStep, padSticks, isDpad, pauseKeysOf, replayKeysOf, PAD_LAYOUT_NAMES } from './gamepad.js';
import { heatTargetOf, topHeat, HEAT_TARGET_MIN } from '../shared/flaps.js';
import { waterCapacity } from '../shared/water.js';
import { FUEL_MAP_NAMES } from '../shared/fuelMap.js';
import { mouse, centreWheel, captureMouse, takeScroll } from './mouse.js';
import { steerKind, steerRate, steerRateName, stepSteerRate } from './steerRate.js';
import { $, focused } from './dom.js';
import { CONTROL_MODE_KEY, CONTROL_MODE_NAMES, client, usesMouse } from './state.js';
import { storage } from './storage.js';
import { onFoot } from './hangar.js';
import { adjust } from './panelNav.js';

export const CONTROL_MODE_NOTES = {
  point: 'The easier mouse. Move it to where you want the nose to go: the pod turns there and straightens up by itself. Left hand runs the engines.',
  mouse: 'The mouse is a steering wheel that stays where you leave it, so you bring it back yourself. Left hand runs the engines.',
  steady: 'The easier keyboard. W S move both levers, A D turn: a tap for a little, hold for more. Let go and the nose stays where it is pointing.',
  linked: 'Keyboard only: W S move both levers, A D pull the inside lever back. You catch the spin yourself.',
  manual: 'Keyboard only: W S left lever, Up Down right lever. Full control, hardest to drive.',
  pad: 'One hand per engine on a PS5 or other controller. Press the touchpad during a race to change layout.',
};

/** The scheme in use as the race display names it: a controller by its layout. */
export const controlName = () => (client.controlMode === 'pad' ? PAD_LAYOUT_NAMES[padLayout()] : CONTROL_MODE_NAMES[client.controlMode]);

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

/** Pauses the race, or carries on. With the results up or a replay on there is no race to pause, whatever asks for it. */
export function setPaused(paused) {
  if (paused && (client.replay || $('results-screen').classList.contains('show'))) return;
  client.paused = paused;
  $('pause-screen').classList.toggle('show', paused);
  $('pause-resume').textContent = client.controlMode === 'pad' ? 'Cross: resume   Square: leave the race   Triangle: restart' : usesMouse(client.controlMode) ? 'Click, P or Esc to resume' : 'Press P or Esc to resume';
}

/** Capturing the mouse is allowed while driving with nothing on top of the race. */
export function mouseWanted() {
  return usesMouse(client.controlMode) && client.screen === 'race' && !client.paused && !client.replay && client.localPod != null && client.localPod.active
    && !['tuning', 'help-screen', 'results-screen', 'lesson-screen'].some((id) => $(id).classList.contains('show'));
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
  if (e.button !== 0 || !client.paused || client.mode !== 'solo' || !usesMouse(client.controlMode) || client.screen !== 'race') return;
  if (/** @type {any} */ (e.target).closest?.('#tuning, button, input, select')) return;
  setPaused(false);
  mouse.wanted = true;
  captureMouse();
});

/** Every frame: the scroll wheel changes the steering amount of the kind of track you're on, and the mouse uses it. */
export function updateSteerRate() {
  const kind = steerKind(trackInfo);
  const steps = takeScroll();
  if (steps && !client.replay) {
    stepSteerRate(kind, steps);
    toast(`Steering: ${steerRateName(steerRate(kind))} (${kind === 'sprint' ? 'sprints' : 'circuits'})`);
  }
  mouse.rate = steerRate(kind);
}

/** Picks a control scheme and remembers it in this browser. */
export function setControlMode(mode) {
  client.controlMode = mode;
  try { storage.setItem(CONTROL_MODE_KEY, mode); } catch { /* not saved, still applied */ }
  resetSteering();
}

let hadPad = false;

/**
 * Every frame, before the keys are looked at: the controller's buttons, as the keys they stand for on this screen.
 * The menus and results work with a controller whatever the control scheme is; driving needs the Controller scheme,
 * which the touchpad (or Options) switches to.
 */
export function padButtons(dt) {
  const pressed = pollPad();
  if (padConnected() !== hadPad) {
    hadPad = padConnected();
    if (hadPad && client.controlMode !== 'pad') toast('Controller found: press its touchpad in a race to drive with it');
    else if (!hadPad && client.controlMode === 'pad') {
      toast('Controller disconnected');
      if (client.mode === 'solo' && client.screen === 'race' && !client.paused) setPaused(true);
    }
  }
  // An afterburner doesn't come back by itself after a flameout or a wreck.
  const me = client.localPod;
  if (me && (me.state !== 'racing' || me.components.engineL.flameout > 0 || me.components.engineR.flameout > 0)) dropBurners();
  // Menus move with the d-pad or the left stick, and the right stick scrolls them.
  const hangar = client.screen === 'hangar', menu = !client.replay && (client.screen === 'title' || (hangar && !onFoot()));
  const step = menuStep(menu, performance.now() / 1000);
  if (step) pressKey(step);
  if (menu) scrollMenu(hangar ? $('hangar-panel') : document.querySelector('#title-screen .menu-card'), padSticks().right.y, dt);
  if (menu) for (const name of [...pressed]) if (isDpad(name)) pressed.delete(name);
  if (!pressed.size) return;
  if (client.replay) { for (const key of replayKeysOf(pressed)) pressKey(key); return; }
  const driving = client.screen === 'race' && !['results-screen', 'help-screen', 'lesson-screen'].some((id) => $(id).classList.contains('show'));
  if (!driving) {
    for (const key of hangar ? hangarKeysOf(pressed) : menuKeysOf(pressed)) {
      if (key === 'Enter' && menu) pickFocused();
      else pressKey(key);
    }
  } else if (client.paused) for (const key of pauseKeysOf(pressed)) pressKey(key);
  else if (pressed.has('touchpad') || (client.controlMode !== 'pad' && pressed.has('options'))) {
    if (client.controlMode === 'pad') nextPadLayout();
    else setControlMode('pad');
    toast(`Controller: ${controlName()}`);
  } else if (client.controlMode === 'pad') {
    for (const key of raceKeys(pressed, systems.fuelMap)) pressKey(key);
    const says = padSwitches(pressed, me != null && waterCapacity(me) > 0);
    if (says) toast(says);
  }
}

/** Cross on a menu: what Enter does there. A list goes to its next choice, as the browser won't open one for a pad. */
function pickFocused() {
  const at = focused();
  if (at?.matches('select')) { adjust(at, 1); at.focus(); }
  else if (at?.matches('button, a')) at.click();
}

const SCROLL_SPEED = 1100;     // pixels a second with the stick at its end
let scrollLeft = 0;            // the part of a pixel not scrolled yet
function scrollMenu(el, up, dt) {
  if (!up || !el) { scrollLeft = 0; return; }
  const by = -up * SCROLL_SPEED * dt + scrollLeft, whole = Math.trunc(by);
  scrollLeft = by - whole;
  el.scrollTop += whole;
}
