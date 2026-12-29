/**
 * Controller (PS5 DualSense or any pad the browser knows as "standard"): one hand per engine, no steering stick.
 *
 * Five layouts, picked in the settings (before a race, on the pause screen or on the main menu):
 *   sticks    each stick is an engine's lever. The assist works the engines to turn as hard as the sticks are apart
 *   raw       the sticks work the levers with nothing catching the spin: only the difference in push is evened out (rawLevers)
 *   triggers  L2 and R2 are the engines, L1 and R1 throw one into reverse. Steadied, like sticks
 *   hands     sticks, with an afterburner and cooling vents for each engine to work by hand
 *   set       both engines at a throttle that stays where Cross and Circle put it. L2 and R2 each work their own side:
 *             pull its thrust back, open its air brake, or first one and then the other (setTriggers). Steadied
 *
 * Unlike the keys, a stick or trigger IS the lever: let go and it goes back (the set throttle is the exception). The input it makes is
 * read in shared/levers.js ('sticks' and 'sticksRaw'), so it works the same solo and in a LAN race.
 *
 * Browsers only let a page read a pad, once a frame (pollPad); there are no button events.
 */
import { tuning } from '../shared/tuning.js';
import { pushAt, leverFor } from '../shared/physics.js';
import { clamp, lerp } from '../shared/utils.js';
import { storage } from './storage.js';
import { steerLimit, steerTravel } from './steerRate.js';

/** Where each button is in the browser's "standard" layout. */
const BUTTONS = { cross: 0, circle: 1, square: 2, triangle: 3, l1: 4, r1: 5, l2: 6, r2: 7, create: 8, options: 9, l3: 10, r3: 11, up: 12, down: 13, left: 14, right: 15, touchpad: 17 };
const LEFT_X = 0, LEFT_Y = 1, RIGHT_X = 2, RIGHT_Y = 3;
const HELD = 0.35;            // how far a trigger has to go to count as a held button
const TRIGGER_EDGE = 0.04;    // and the same for a trigger
const STICK_EDGE = 0.08;      // full lever this far short of the end: a thumb rarely pushes dead straight

export const PAD_LAYOUTS = ['sticks', 'raw', 'triggers', 'hands', 'set'];
export const PAD_LAYOUT_NAMES = { sticks: 'Twin sticks', raw: 'Twin sticks, raw', triggers: 'Twin triggers', hands: 'Twin sticks, all by hand', set: 'Set throttle' };
const STICK_BUTTONS = 'L2 and R2 open that engine\'s air brake: one swings you round it with both engines still at full, both slow you down. Hold R1 for the afterburner, L1 slide catch, press R3 for water.';
export const PAD_LAYOUT_NOTES = {
  sticks: `Each stick is one engine: forward is thrust, back is reverse. Ease one back to turn that way, pull it past the middle to turn harder, and the assist catches the spin. ${STICK_BUTTONS}`,
  raw: `Each stick is one engine and nothing catches the spin for you: ease one back to turn that way, and pull it past the middle to turn harder. Hardest to steer. ${STICK_BUTTONS}`,
  triggers: 'L2 and R2 are the engines: ease one off to turn that way, and the assist catches the spin. L1 and R1 put that engine in reverse: one to turn harder, both to brake. Cross afterburner, Square air brakes, Circle slide catch, Triangle water.',
  hands: 'Twin sticks, and you work each engine\'s afterburner and cooling vents yourself: a lot to do at once. Press a stick in to light that engine\'s afterburner; press again or ease it back to put it out. L1 and R1 hold that engine\'s vents open, L2 and R2 its air brake. Circle slide catch, Cross water on or off, Square vents by hand or automatic.',
  set: 'Hold Cross for more thrust, Circle for less. It stays where you leave it, and both engines share it. Circle stops at idle: press it again for reverse. L2 and R2 turn you to their side and pulling both slows you down, in the way picked below. Hold R1 for the afterburner, L1 slide catch, press R3 for water.',
};
/** The button that does each job, by layout. The thumbs stay on the sticks, so what is needed while steering is on the
 * triggers, bumpers and stick presses. By hand, the afterburners, vents and water are switches (padSwitches). */
const STICK_JOBS = { boost: 'r1', slideCatch: 'l1', water: 'r3', view: 'triangle' };
const JOBS = {
  sticks: STICK_JOBS,
  raw: STICK_JOBS,
  triggers: { boost: 'cross', airBrake: 'square', slideCatch: 'circle', water: 'triangle', view: 'l3' },
  hands: { slideCatch: 'circle', view: 'triangle' },
  set: STICK_JOBS,
};

const LAYOUT_KEY = 'pod-proto.pad-layout';
let layout = PAD_LAYOUTS[0];
try { const saved = storage.getItem(LAYOUT_KEY); if (PAD_LAYOUTS.includes(saved)) layout = saved; } catch { /* storage blocked: the first */ }
export const padLayout = () => layout;
export function setPadLayout(name) {
  if (!PAD_LAYOUTS.includes(name)) return;
  layout = name;
  resetPad();
  try { storage.setItem(LAYOUT_KEY, name); } catch { /* not saved, still applied */ }
}
export function nextPadLayout() { setPadLayout(PAD_LAYOUTS[(PAD_LAYOUTS.indexOf(layout) + 1) % PAD_LAYOUTS.length]); }

/** The slide catch button, by the name on it. */
export const slideCatchName = () => { const b = JOBS[layout].slideCatch; return b === 'l1' ? 'L1' : b[0].toUpperCase() + b.slice(1); };

/** @type {Gamepad | null} */
let pad = null;
let held = new Set();
export const padConnected = () => pad != null;

/** Is the pad what you last touched, rather than the keys or the mouse? Then the hangar names its buttons. */
let inHand = false;
export const padInHand = () => inHand && pad != null;
for (const type of ['keydown', 'mousedown', 'wheel']) globalThis.addEventListener?.(type, () => { inHand = false; });

/**
 * The switches of the layout with everything by hand. A stick press lights that engine's afterburner and it stays lit, because holding a stick
 * in while steering with it is hard work; easing the stick back past BURN_OFF puts it out. Water is switched on ahead of time and
 * flows when both afterburners are lit, so no thumb has to leave its stick to hold it.
 */
const burning = { l3: false, r3: false };
let waterOn = false;
const BURN_OFF = 0.7;
/** Vents by hand (shut unless L1 / R1 is held) or left to the cooler's thermostat. Saved. */
const VENTS_KEY = 'pod-proto.pad-vents';
let handVents = true;
try { handVents = storage.getItem(VENTS_KEY) !== 'auto'; } catch { /* storage blocked: by hand */ }
export const ventsByHand = () => handVents && layout === 'hands';
export const ventsChoice = () => (handVents ? 'hand' : 'auto');
export function setVents(choice) {
  handVents = choice !== 'auto';
  try { storage.setItem(VENTS_KEY, ventsChoice()); } catch { /* not saved, still applied */ }
}
/** What L2 and R2 do to their own engine with the throttle set by buttons. Saved. */
export const TRIGGER_JOBS = { both: 'Air brake, then thrust', thrust: 'Pull thrust back', brake: 'Air brake' };
export const TRIGGER_JOB_NOTES = {
  both: 'The first half of the pull opens that engine\'s air brake, the second half pulls its thrust back as well for a tighter turn.',
  thrust: 'Pulls that engine back from the set throttle: to idle most of the way in, and into reverse at the end.',
  brake: 'Opens that engine\'s air brake and leaves both engines at the set throttle. Does nothing on a frame with no air brakes.',
};
const TRIGGERS_KEY = 'pod-proto.pad-triggers';
let triggerJob = 'both';
try { const saved = storage.getItem(TRIGGERS_KEY); if (saved && saved in TRIGGER_JOBS) triggerJob = saved; } catch { /* storage blocked: both */ }
export const setTriggers = () => triggerJob;
export function chooseTriggers(job) {
  if (!(job in TRIGGER_JOBS)) return;
  triggerJob = job;
  try { storage.setItem(TRIGGERS_KEY, job); } catch { /* not saved, still applied */ }
}

/** The set throttle, -1 to 1, and whether Circle may take it below idle: only if it was at idle already when pressed. */
let throttle = 0, pastIdle = false;
/** Buttons still down from a menu, such as the Cross that carried on from a pause: they do nothing until let go. */
let spent = new Set();
export function ignoreHeld() { spent = new Set(held); }

/** Cross and Circle move the set throttle: slower than a key moves a lever, so it can be left part way. */
function moveThrottle(dt) {
  const on = (name) => isHeld(name) && !spent.has(name), up = on('cross'), down = on('circle');
  if (!down) pastIdle = throttle <= 0;
  throttle = clamp(throttle + (Number(up) - Number(down)) * tuning.padThrottleRate * dt, pastIdle ? -1 : 0, 1);
}

const IDLE_PULL = 0.7;        // how far in a trigger brings its engine back to idle: the rest of the pull is reverse
const BRAKE_FIRST = 0.5;      // both: how much of the pull is the air brake's, before the thrust starts to come back
/** One side of the set throttle: its trigger's pull (0 to 1) as { lever, brake }. */
export function triggerSide(set, pull, job) {
  const brake = job === 'thrust' ? 0 : job === 'brake' ? pull : Math.min(1, pull / BRAKE_FIRST);
  const back = job === 'thrust' ? pull : job === 'brake' ? 0 : Math.max(0, (pull - BRAKE_FIRST) / (1 - BRAKE_FIRST));
  const top = Math.max(0, set);
  const lever = back <= IDLE_PULL ? top * (1 - back / IDLE_PULL) : -(back - IDLE_PULL) / (1 - IDLE_PULL);
  return { lever: Math.min(set, lever), brake };
}
/** Both sides as they are now. */
const triggerSides = () => ['l2', 'r2'].map((name) => triggerSide(throttle, padTrigger(name), triggerJob));

/** Both afterburners out: an engine overheated, or the pod crashed. */
export function dropBurners() { burning.l3 = burning.r3 = false; }
/** For a new race. */
export function resetPad() { dropBurners(); waterOn = false; throttle = 0; }

/** Works the switches, for the buttons just pressed in a race. Returns what to tell the driver, if anything. */
export function padSwitches(pressed, hasWater) {
  if (layout !== 'hands') return null;
  for (const [name, axis] of [['l3', LEFT_Y], ['r3', RIGHT_Y]]) {
    if (pressed.has(name)) burning[name] = !burning[name] && stickLever(pad?.axes[axis] ?? 0) >= BURN_OFF;
  }
  if (pressed.has('square')) { setVents(handVents ? 'auto' : 'hand'); return handVents ? 'Vents by hand: hold L1 / R1 to open' : 'Vents automatic'; }
  if (pressed.has('cross')) {
    waterOn = hasWater && !waterOn;
    return !hasWater ? 'No water injection on this frame' : waterOn ? 'Water on: flows with both afterburners lit' : 'Water off';
  }
  return null;
}

const value = (name) => pad?.buttons[BUTTONS[name]]?.value ?? 0;
const isHeld = (name) => value(name) > HELD || (pad?.buttons[BUTTONS[name]]?.pressed && !['l2', 'r2'].includes(name)) === true;

/** Reads the pad, once a frame. Returns the buttons pressed since the last call. */
export function pollPad() {
  const pads = (navigator.getGamepads?.() ?? []).filter((p) => p?.connected && p.mapping === 'standard');
  // Windows can list one pad twice (Steam adds a copy): the one with a button down is the one in your hands.
  const before = pad?.index;
  pad = pads.find((p) => p.buttons.some((b) => b.pressed)) ?? pads.find((p) => p.index === before) ?? pads[0] ?? null;
  const now = new Set(Object.keys(BUTTONS).filter(isHeld));
  const pressed = new Set([...now].filter((name) => !held.has(name)));
  held = now;
  for (const name of spent) if (!held.has(name)) spent.delete(name);
  if (pressed.size || pad?.axes.some((v) => Math.abs(v) > 0.5)) inHand = true;
  if (stickLever(pad?.axes[LEFT_Y] ?? 0) < BURN_OFF) burning.l3 = false;
  if (stickLever(pad?.axes[RIGHT_Y] ?? 0) < BURN_OFF) burning.r3 = false;
  return pressed;
}

/** A stick's up and down (-1 is up) as a lever: nothing near the middle, full a little before the end. */
export function stickLever(y) {
  const dead = clamp(tuning.padDeadZone, 0, 0.8), far = Math.abs(y);
  return far <= dead ? 0 : -Math.sign(y) * Math.min(1, (far - dead) / (1 - dead - STICK_EDGE));
}

/** How far apart the levers are for all the turn there is, steadied: one at full, the other this much less 1 into reverse. */
const FULL_TURN = 1.6;

/**
 * How hard to turn, -1 to 1, for two levers this far apart: right if the left one is ahead. Two thumbs never match
 * exactly, so a small difference (padMatchBand) counts as straight on. A lever at full and the other at idle is most of
 * full steering (padIdleTurn), spread over the whole of the stick's travel so that no part of it bites; the rest comes
 * from pulling that one into reverse, all of it by FULL_TURN apart. rate: the steering amount (steerRate.js).
 */
export function padSteer(left, right, rate = 1) {
  const band = clamp(tuning.padMatchBand, 0, 0.9), apart = left - right;
  const amount = clamp((Math.abs(apart) - band) / (1 - band), 0, 1) ** tuning.padCurve;
  const past = clamp((Math.abs(apart) - 1) / (FULL_TURN - 1), 0, 1);
  return Math.sign(apart) * steerLimit(rate) * Math.min(1, lerp(tuning.padIdleTurn * amount, 1, past) * steerTravel(rate));
}

/**
 * Two sticks as levers for the raw layout, [left, right]. The further forward is its engine's lever as it stands. An engine's
 * push falls away steeply as its lever comes back, so straight onto the levers the first fifth of the travel already turned a
 * frame hard, and there was no holding it. So the other lever is set to make the difference in PUSH grow evenly with how far
 * apart the sticks are: padRawTurn of one engine's by the time it is in the middle. That also keeps its revs up, where it
 * answers quickest. Past the middle the rest of the push comes off just as evenly, then it goes into reverse, for a hairpin.
 * With neither stick forward they are the levers.
 */
export function rawLevers(left, right) {
  const top = Math.max(left, right), low = Math.min(left, right);
  if (top <= 0 || left === right) return [left, right];
  const push = Math.max(0, pushAt(top) - tuning.padRawTurn * (top - Math.max(0, low)));
  const idleAt = (FULL_TURN - 1) * top;       // how far past the middle its push has all come off
  const lever = low >= 0 ? Math.max(low, leverFor(push)) : -low < idleAt ? leverFor(push * (1 + low / idleAt)) : (low + idleAt) / (1 - idleAt);
  return left > right ? [left, lever] : [lever, right];
}

/** A trigger from 0 to 1, with a little slack at both ends. */
export function padTrigger(name) {
  const dead = clamp(tuning.padTriggerDead, 0, 0.8);
  return clamp((value(name) - dead) / (1 - dead - TRIGGER_EDGE), 0, 1);
}

function levers() {
  if (layout === 'set') return triggerSides().map((side) => side.lever);
  if (layout !== 'triggers') return [stickLever(pad?.axes[LEFT_Y] ?? 0), stickLever(pad?.axes[RIGHT_Y] ?? 0)];
  const lever = (thrust, reverse) => (isHeld(reverse) ? -1 : padTrigger(thrust));
  return [lever('l2', 'l1'), lever('r2', 'r1')];
}

// Rounded, so a thumb at rest doesn't make every LAN input look new.
const tidy = (v) => Math.round(v * 100) / 100;

/** The driving part of the raw input (input.js), all idle with no pad connected. dt: the time since the last call, for the set throttle. */
export function readPad(rate, dt) {
  if (layout === 'set') moveThrottle(dt);
  const raw = layout === 'raw', [left, right] = raw ? rawLevers(...levers()) : levers(), jobs = JOBS[layout], hands = layout === 'hands', byHand = ventsByHand();
  // On the stick layouts each engine has its own air brake on the trigger, as far as it is pulled.
  const [brakeL, brakeR] = layout === 'triggers' ? [0, 0] : layout === 'set' ? triggerSides().map((side) => side.brake) : [padTrigger('l2'), padTrigger('r2')];
  return {
    mode: raw ? 'sticksRaw' : 'sticks',
    leverL: tidy(left), leverR: tidy(right),
    balance: raw ? 0 : tidy(padSteer(left, right, rate)),
    boost: jobs.boost != null && isHeld(jobs.boost), airBrake: jobs.airBrake != null && isHeld(jobs.airBrake), slideCatch: isHeld(jobs.slideCatch), water: hands ? waterOn : isHeld(jobs.water),
    brakeL: tidy(brakeL), brakeR: tidy(brakeR),
    // By hand, each engine's vents are on the bumper and its afterburner on the stick press.
    boostL: hands && burning.l3, boostR: hands && burning.r3,
    flapL: byHand ? Number(isHeld('l1')) : null, flapR: byHand ? Number(isHeld('r1')) : null,
  };
}

/** For the steering panel over the speed: how far apart the levers are, the turn that asks for and the straight-on band. null: raw has none. */
export function padWheel(rate) {
  if (layout === 'raw') return null;
  const [left, right] = levers();
  return { wheel: clamp((left - right) / FULL_TURN, -1, 1), balance: padSteer(left, right, rate), dead: tuning.padMatchBand / FULL_TURN };
}

/** Both sticks for getting about on foot and scrolling: -1 to 1 each way, gentle near the middle. Up is positive. */
export function padSticks() {
  const stick = (ix, iy) => {
    const x = pad?.axes[ix] ?? 0, y = -(pad?.axes[iy] ?? 0), far = Math.hypot(x, y), dead = 0.15;
    if (far <= dead) return { x: 0, y: 0 };
    const amount = Math.min(1, (far - dead) / (1 - dead - STICK_EDGE)) ** 1.6;
    return { x: x / far * amount, y: y / far * amount };
  };
  return { left: stick(LEFT_X, LEFT_Y), right: stick(RIGHT_X, RIGHT_Y) };
}

const FIRST_REPEAT = 0.38, NEXT_REPEAT = 0.11;      // seconds a direction is held before it repeats, and between repeats
let steer = null, stale = false, wait = 0;
/**
 * Moving round a menu, once a frame: the arrow key for the d-pad or the left stick, at once and then over and over while
 * held. menu: is there a menu to move round? A direction already held when it opens does nothing until it is let go,
 * so a thumb still on the stick from a race or a walk doesn't run off down the list. dt: the frame's time, which the
 * caller caps, so that one slow frame doesn't turn a tap into a hold.
 */
export function menuStep(menu, dt) {
  const { x, y } = padSticks().left, far = Math.max(Math.abs(x), Math.abs(y));
  const to = held.has('up') ? 'ArrowUp' : held.has('down') ? 'ArrowDown' : held.has('left') ? 'ArrowLeft' : held.has('right') ? 'ArrowRight'
    : far < (steer ? 0.25 : 0.4) ? null : Math.abs(y) >= Math.abs(x) ? (y > 0 ? 'ArrowUp' : 'ArrowDown') : (x > 0 ? 'ArrowRight' : 'ArrowLeft');
  const fresh = to !== steer;
  steer = to;
  if (!menu) { stale = true; return null; }
  if (!to) { stale = false; return null; }
  if (fresh) stale = false;
  wait -= dt;
  if (stale || (!fresh && wait > 0)) return null;
  wait = fresh ? FIRST_REPEAT : NEXT_REPEAT;
  return to;
}

/** The keys a pad's buttons stand for in a race. Fuel map (Left / Right) is worked out from the one in use. */
export function raceKeys(pressed, fuelMap) {
  const keys = [];
  if (pressed.has('options')) keys.push('KeyP');
  if (pressed.has('create')) keys.push('Backspace');
  if (pressed.has('up')) keys.push('KeyE');
  if (pressed.has('down')) keys.push('KeyQ');
  if (pressed.has(JOBS[layout].view)) keys.push('KeyV');
  const step = (pressed.has('right') ? 1 : 0) - (pressed.has('left') ? 1 : 0);
  if (step) keys.push(`Digit${clamp(['lean', 'normal', 'rich'].indexOf(fuelMap) + step, 0, 2) + 1}`);
  return keys;
}

const MENU_KEYS = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', cross: 'Enter', circle: 'Escape', triangle: 'KeyR', square: 'KeyI' };
/** And on every other screen: the d-pad moves, Cross picks, Circle goes back, Triangle is R (repairs between cup races) and Square I (the replay, from the results). */
export const menuKeysOf = (pressed) => [...pressed].filter((name) => name in MENU_KEYS).map((name) => MENU_KEYS[name]);

const HANGAR_KEYS = { cross: 'Enter', circle: 'Backspace', triangle: 'KeyG', options: 'Escape', l1: 'PageUp', r1: 'PageDown', square: 'KeyB', l2: 'BracketLeft', r2: 'BracketRight', touchpad: 'KeyM', create: 'KeyM' };
/** In the hangar: Cross uses or picks, Circle closes, Triangle lists every place, Square fixes your frame (or does the lit line's other thing), L1 and R1 turn the pages of a panel, the touchpad (or Create) reads your messages, Options closes or leaves. */
export const hangarKeysOf = (pressed) => [...pressed].filter((name) => name in HANGAR_KEYS).map((name) => HANGAR_KEYS[name]);
const WORDS = { Enter: 'Cross', Esc: 'Circle', R: 'Triangle', Q: 'Square', I: 'Square' };
/** A line that names keys, with the controller's buttons for them instead if that is what is in your hands. */
export const buttonWords = (text) => (padInHand() ? text.replace(/\b(Enter|Esc)\b|\b[RQ](?=:)|(?<=or )R\b|(?<=\[)I(?=\])/g, (key) => WORDS[key]) : text);

/** Puts such a line on the page. controls.js changes it over if you pick up the controller, or put it down. */
export function showKeys(el, text) { el.dataset.keys = text; el.textContent = buttonWords(text); }

/** The d-pad's own names, which menuStep turns into arrows on the screens that repeat them. */
export const isDpad = (name) => ['up', 'down', 'left', 'right'].includes(name);

const PAUSE_KEYS = { cross: 'Enter', circle: 'Escape', options: 'KeyP', touchpad: 'KeyP', square: 'KeyQ', triangle: 'KeyR' };
/** Paused: Cross, Circle, Options or the touchpad carry on, Square leaves the race, Triangle starts it again. The d-pad moves round the settings (menuStep). */
export const pauseKeysOf = (pressed) => [...pressed].filter((name) => name in PAUSE_KEYS).map((name) => PAUSE_KEYS[name]);

const REPLAY_KEYS = { cross: 'Space', circle: 'Escape', left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', triangle: 'KeyC', square: 'Tab', options: 'KeyH', l1: 'BracketLeft', r1: 'BracketRight', r3: 'KeyL' };
/** Watching a replay: Cross plays and pauses, the d-pad skips and sets the speed, Triangle changes camera, Square pod, L1 and R1 the lens (R3 back to the camera's own), Options hides the bar. */
export const replayKeysOf = (pressed) => [...pressed].filter((name) => name in REPLAY_KEYS).map((name) => REPLAY_KEYS[name]);
