/**
 * Cooling flaps. A hot engine makes more power, so the flaps trade cooling against thrust and drag:
 *
 *   closed  engines cool slowly and run hot: more dry thrust, a touch less drag, but closer to the
 *           red line (wear past it, flameout at full heat, see damage.js)
 *   half    the old balance: cooling and drag as before the flaps existed
 *   open    engines cool fast and run cool: safe, but less heat bonus and a little more drag
 *   auto    picks closed, half or open from the hottest engine's heat. Plays safe: a careful
 *           driver on manual flaps can run hotter and get more out of it.
 *
 * One key (F) cycles closed, half, open, auto. The flaps take a moment to move. The heat bonus
 * scales dry thrust only: the afterburner is a fixed push, so it heats the engines (and their
 * dry thrust with them) much faster but doesn't get stronger itself.
 * Every number is in tuning.js (group Cooling flaps), so it can be balanced in the tuning panel.
 */
import { tuning } from './tuning.js';
import { clamp } from './utils.js';

export const FLAP_MODES = ['closed', 'half', 'open', 'auto'];
export const FLAP_NAMES = { closed: 'Closed', half: 'Half', open: 'Open', auto: 'Auto' };
const SETTING_POS = { closed: 0, half: 0.5, open: 1 };

/** The next mode for the cycle key. */
export const nextFlapMode = (mode) => FLAP_MODES[(FLAP_MODES.indexOf(mode) + 1) % FLAP_MODES.length];

/** A flap mode from the network or a test, forced into a known one. Unknown means half (the neutral setting). */
export const sanitizeFlapMode = (mode) => (FLAP_MODES.includes(mode) ? mode : 'half');

/** Fresh flap state for a pod. setting: where the flaps are heading (never 'auto'); pos: where they are, 0 closed to 1 open. */
export const newFlapState = () => ({ mode: 'auto', setting: 'half', pos: 0.5 });

/**
 * Auto mode: picks a setting from the hottest engine, with some overlap so it doesn't flap about.
 * With the afterburner lit it never stays closed, as the afterburner heats the engines fast.
 */
function autoSetting(current, heat, afterburner) {
  const T = tuning;
  if (heat >= T.flapAutoOpenHeat) return 'open';
  if (current === 'open' && heat > T.flapAutoCloseHeat + 0.1) return 'open';
  if (afterburner > 0.5) return 'half';
  if (heat >= T.flapAutoHalfHeat) return 'half';
  if (current === 'half' && heat > T.flapAutoCloseHeat) return 'half';
  return 'closed';
}

/** Moves a pod's flaps for one step towards its chosen setting. mode: the driver's pick this step. */
export function updateFlaps(pod, mode, dt) {
  const flaps = pod.flaps;
  const { engineL, engineR } = pod.components;
  flaps.mode = sanitizeFlapMode(mode);
  flaps.setting = flaps.mode === 'auto'
    ? autoSetting(flaps.setting, Math.max(engineL.heat, engineR.heat), Math.max(engineL.afterburner, engineR.afterburner))
    : flaps.mode;
  const target = SETTING_POS[flaps.setting];
  const step = dt / Math.max(0.01, tuning.flapMoveTime);
  flaps.pos += clamp(target - flaps.pos, -step, step);
}

/** How well the engines shed heat at this flap position: 1 at half, less closed, more open. */
export function flapCooling(pod) {
  const p = pod.flaps.pos;
  return p < 0.5 ? tuning.flapCoolClosed + (1 - tuning.flapCoolClosed) * (p / 0.5)
    : 1 + (tuning.flapCoolOpen - 1) * ((p - 0.5) / 0.5);
}

/** Drag multiplier at this flap position: 1 at half, a little less closed, a little more open. */
export const flapDrag = (pod) => 1 + tuning.flapDrag * (pod.flaps.pos - 0.5) * 2;

/**
 * Hot engines make more power. Like the afterburner and damage, the extra push is the same on both
 * engines, so it never turns the pod: set by their average heat, on the smaller of their forward dry
 * thrusts (none while one is out or reversing). As a fraction of full dry thrust per engine.
 */
export function heatPush(pod) {
  const { engineL, engineR } = pod.components;
  const dry = Math.max(0, Math.min(engineL.dryThrust ?? 0, engineR.dryThrust ?? 0));
  return tuning.heatPowerBonus * ((engineL.heat + engineR.heat) / 2) * dry;
}
