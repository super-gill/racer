/**
 * Control schemes, pausing, capturing the mouse, and the live engine settings on the keys.
 */
import { trackInfo } from '../shared/track.js';
import { tuning } from '../shared/tuning.js';
import { toast } from './hud.js';
import { audio } from './audio.js';
import { systems, pressKey, setControlMode } from './input.js';
import { pollPad, ignoreHeld, padConnected, padInHand, buttonWords, showKeys, padLayout, nextPadLayout, padSwitches, dropBurners, raceKeys, menuKeysOf, hangarKeysOf, menuStep, padSticks, isDpad, pauseKeysOf, replayKeysOf, PAD_LAYOUT_NAMES } from './gamepad.js';
import { heatTargetOf, topHeat, HEAT_TARGET_MIN } from '../shared/flaps.js';
import { waterCapacity } from '../shared/water.js';
import { FUEL_MAP_NAMES } from '../shared/fuelMap.js';
import { mouse, centreWheel, captureMouse, takeScroll } from './mouse.js';
import { steerKind, steerRate, steerRateName, stepSteerRate } from './steerRate.js';
import { $, focused } from './dom.js';
import { CONTROL_MODE_NAMES, client, usesMouse } from './state.js';
import { onFoot, hangarScroller } from './hangar.js';
import { adjust, inView } from './panelNav.js';
import { showSettings, refreshSettings, focusSetting } from './settingsPanel.js';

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

/** The pause screen's line on how to carry on: it depends on the scheme, which can change while it is up. */
function showPauseKeys() {
  showKeys($('pause-keys'), usesMouse(client.controlMode) && !padInHand() ? 'Click outside this box, or Esc: resume   Left / Right: change' : 'Enter: pick   Left / Right: change   Esc: resume');
}

/**
 * Pauses the race, with the settings to change, or carries on. With the results up or a replay on there is no race to pause,
 * whatever asks for it. on: the setting to light, instead of Resume.
 */
export function setPaused(paused, on = '') {
  if (paused && (client.replay || $('results-screen').classList.contains('show'))) return;
  client.paused = paused;
  $('pause-screen').classList.toggle('show', paused);
  if (!paused) { focused()?.blur(); return; }
  showPauseKeys();
  showSettings('pause-slot', { race: true, onChange: showPauseKeys });
  $('pause-screen').querySelector('.card').scrollTop = 0;
  if (on) focusSetting(on); else $('pause-go').focus();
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
  if (/** @type {any} */ (e.target).closest?.('#tuning, .card, button, input, select')) return;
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
    toast(`Steering: ${steerRateName(steerRate(kind))} (${kind === 'sprint' ? 'sprints' : 'grounds'})`);
  }
  mouse.rate = steerRate(kind);
}

/**
 * Solo, another window or tab in front: the race waits, rather than flying on with nobody at the levers. Not if the AI is flying for you.
 * The flying lesson has the same pause. In another tab nothing is drawn, so nothing would turn the engines' sound down either: that stops here.
 */
function lookAway() {
  if (client.mode === 'solo' && client.screen === 'race' && !client.paused && client.localPod?.active && !client.localPod.autodrive) setPaused(true);
}
addEventListener('blur', lookAway);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) lookAway();
  audio.hush(document.hidden);
});

let hadPad = false;

/**
 * Every frame, before the keys are looked at: the controller's buttons, as the keys they stand for on this screen.
 * The menus and results work with a controller whatever the control scheme is; driving needs the Controller scheme,
 * picked before the race or on the pause screen (Options or the touchpad).
 */
export function padButtons(dt) {
  const pressed = pollPad();
  for (const el of document.querySelectorAll('[data-keys]')) {
    const says = buttonWords(/** @type {HTMLElement} */ (el).dataset.keys);
    if (el.textContent !== says) el.textContent = says;
  }
  if (padConnected() !== hadPad) {
    hadPad = padConnected();
    if (hadPad && client.controlMode !== 'pad') toast('Controller found: pick it in the race setup, or on the pause screen');
    else if (!hadPad && client.controlMode === 'pad') {
      toast('Controller disconnected');
      if (client.mode === 'solo' && client.screen === 'race' && !client.paused) setPaused(true);
    }
    refreshSettings();
  }
  // An afterburner doesn't come back by itself after a flameout or a wreck.
  const me = client.localPod;
  if (me && (me.state !== 'racing' || me.components.engineL.flameout > 0 || me.components.engineR.flameout > 0)) dropBurners();
  // Menus move with the d-pad or the left stick, and the right stick scrolls them.
  const hangar = client.screen === 'hangar', menu = !client.replay && (client.screen === 'title' || client.screen === 'ready' || client.paused || (hangar && !onFoot()));
  const step = menuStep(menu, dt);
  if (step) pressKey(step);
  const page = hangar ? hangarScroller() : document.querySelector(client.paused ? '#pause-screen .card' : client.screen === 'ready' ? '#ready-screen .card' : '#title-screen .menu-card');
  if (menu) scrollMenu(page, padSticks().right.y, dt);
  if (menu) for (const name of [...pressed]) if (isDpad(name)) pressed.delete(name);
  const driving = client.screen === 'race' && !['results-screen', 'help-screen', 'lesson-screen', 'day-screen'].some((id) => $(id).classList.contains('show'));
  if (menu || !driving) ignoreHeld();
  if (!pressed.size) return;
  if (client.replay) { for (const key of replayKeysOf(pressed)) pressKey(key); return; }
  if (client.screen === 'ready' && pressed.has('options')) { pressKey('KeyP'); return; }
  if (!driving) {
    for (const key of hangar ? hangarKeysOf(pressed) : menuKeysOf(pressed)) {
      if (key === 'Enter' && menu) pickFocused(page);
      else pressKey(key);
    }
  } else if (client.paused) {
    for (const key of pauseKeysOf(pressed)) if (key === 'Enter') pickFocused(page); else pressKey(key);
  }
  else if (client.mode === 'lan' && pressed.has('touchpad')) {
    // A LAN race can't pause to ask, so there the touchpad still goes through the layouts.
    if (client.controlMode === 'pad') nextPadLayout();
    else setControlMode('pad');
    toast(`Controller: ${controlName()}`);
  } else if (pressed.has('touchpad') || (client.controlMode !== 'pad' && pressed.has('options'))) pressKey('KeyP');
  else if (client.controlMode === 'pad') {
    for (const key of raceKeys(pressed, systems.fuelMap)) pressKey(key);
    const says = padSwitches(pressed, me != null && waterCapacity(me) > 0);
    if (says) toast(says);
  }
}

/** Cross on a menu: what Enter does there. A list goes to its next choice, as the browser won't open one for a pad. */
function pickFocused(page) {
  const at = focused();
  // Nothing lit, or it was scrolled out of sight: show where you are before pressing anything.
  if (!at?.matches('button, a, select, input') || (page.contains(at) && !inView(page, at))) pressKey('ArrowDown');
  else if (at?.matches('select')) { adjust(at, 1); at.focus(); }
  else if (at.matches('button, a')) at.click();
}

const SCROLL_SPEED = 1100;     // pixels a second with the stick at its end
let scrollLeft = 0;            // the part of a pixel not scrolled yet
function scrollMenu(el, up, dt) {
  if (!up || !el) { scrollLeft = 0; return; }
  const by = -up * SCROLL_SPEED * dt + scrollLeft, whole = Math.trunc(by);
  scrollLeft = by - whole;
  el.scrollTop += whole;
}
