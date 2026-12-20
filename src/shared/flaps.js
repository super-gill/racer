/**
 * Cooling flaps. A hot engine makes more power, so the flaps trade cooling against thrust and drag:
 * closed, the engines cool slowly and run hot (more push, a touch less drag, but closer to the red
 * line, where they wear and then flame out); open, they cool fast (safe, a little more drag).
 *
 * How the flaps are worked is part of the pod's build (spec.flaps.system, chosen in the workshop):
 *
 *   auto             a thermostat holds the engines near a target heat (spec.flaps.target). Easy, but
 *                    its sensor lags, so it overshoots when you light the afterburner, and it aims
 *                    a little under the target, so it leaves some speed on the table.
 *   normally open    open unless you hold F: hold to close for a heat-up burst, let go to cool.
 *                    The safe pick.
 *   normally closed  closed unless you hold F: hold to open and dump heat. The expert pick: fastest,
 *                    but watch the gauge.
 *
 * The flaps take a moment to move. The heat bonus is the same extra push on both engines, so it
 * never turns the pod. Every number is in tuning.js (group Cooling flaps).
 */
import { tuning } from './tuning.js';
import { clamp } from './utils.js';

export const FLAP_SYSTEMS = ['auto', 'normally open', 'normally closed'];
export const FLAP_SYSTEM_NAMES = { auto: 'Auto', 'normally open': 'Normally open', 'normally closed': 'Normally closed' };

/** The pod's flap system and auto target heat, from its build. Anything unknown means auto at 0.6. */
export function flapSystem(pod) {
  const f = pod.spec?.flaps;
  return {
    system: FLAP_SYSTEMS.includes(f?.system) ? f.system : 'auto',
    target: typeof f?.target === 'number' && Number.isFinite(f.target) ? clamp(f.target, 0.3, 0.8) : 0.6,
  };
}

/** Fresh flap state for a pod. pos: 0 closed to 1 open. sensed: the thermostat's (lagging) heat reading. */
export const newFlapState = () => ({ pos: 0.5, sensed: 0, aiHold: false });

/** Where the thermostat wants the flaps: shut while under its aim, opening further the hotter it reads. */
function thermostat(flaps, target) {
  const aim = target - tuning.flapAutoMargin;
  return clamp(0.5 + tuning.flapAutoGain * (flaps.sensed - aim), 0, 1);
}

/**
 * Moves a pod's flaps for one step. held: the flap key (F) is held, which closes normally open
 * flaps or opens normally closed ones; auto ignores it.
 */
export function updateFlaps(pod, held, dt) {
  const flaps = pod.flaps;
  const { engineL, engineR } = pod.components;
  const { system, target } = flapSystem(pod);
  const hottest = Math.max(engineL.heat, engineR.heat);
  flaps.sensed += (hottest - flaps.sensed) * (1 - Math.exp(-dt / Math.max(0.01, tuning.flapAutoLag)));
  const want = system === 'auto' ? thermostat(flaps, target)
    : system === 'normally open' ? (held ? 0 : 1)
      : (held ? 1 : 0);
  const step = dt / Math.max(0.01, tuning.flapMoveTime);
  flaps.pos += clamp(want - flaps.pos, -step, step);
}

/** How well the engines shed heat at this flap position: 1 at half open, less closed, more open. */
export function flapCooling(pod) {
  const p = pod.flaps.pos;
  return p < 0.5 ? tuning.flapCoolClosed + (1 - tuning.flapCoolClosed) * (p / 0.5)
    : 1 + (tuning.flapCoolOpen - 1) * ((p - 0.5) / 0.5);
}

/** Drag multiplier at this flap position: 1 at half open, a little less closed, a little more open. */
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

/**
 * The flap key for an AI driver (or a human's pod while the AI drives it), with some overlap so it
 * doesn't flick the key every step. Normally closed: hold to open once hot, until cooled off.
 * Normally open: hold to close while cool and not on afterburner, until warm.
 */
export function aiFlapKey(pod) {
  const flaps = pod.flaps;
  const { system } = flapSystem(pod);
  const { engineL, engineR } = pod.components;
  const heat = Math.max(engineL.heat, engineR.heat);
  const lit = Math.max(engineL.afterburner, engineR.afterburner) > 0.5;
  if (system === 'normally closed') {
    if (heat > tuning.flapAiHot) flaps.aiHold = true;
    else if (heat < tuning.flapAiCool) flaps.aiHold = false;
  } else if (system === 'normally open') {
    if (lit || heat > tuning.flapAiHot - 0.05) flaps.aiHold = false;
    else if (heat < tuning.flapAiCool) flaps.aiHold = true;
  } else flaps.aiHold = false;
  return flaps.aiHold;
}
