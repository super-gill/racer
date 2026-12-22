/**
 * Cooling flaps. A hot engine makes more power, so the flaps trade cooling against thrust and drag:
 * closed, the heat is trapped and keeps climbing (more push, a touch less drag, but on towards the red
 * line, where the engines wear and then flame out); open, they settle at a low heat (safe, a little more
 * drag). A running engine always makes heat (physics.js), so even wide open it never goes cold.
 *
 * How the flaps are worked comes with the cooling flap part fitted in the workshop (parts.js), which
 * sets spec.flaps.system. The part also sets how fast they move and how well they cool and drag open:
 *
 *   auto             a thermostat holds the engines near a target heat (spec.flaps.target). Easy, but
 *                    its sensor lags, so it overshoots when you light the afterburner, and it aims
 *                    a little under the target, so it leaves some speed on the table.
 *   normally open    open unless you hold the key: hold to close for a heat-up burst, let go to cool.
 *                    The safe pick.
 *   normally closed  closed unless you hold the key: hold to open and dump heat. The expert pick:
 *                    fastest, but watch the gauge.
 *
 * Each engine has its own flaps (most tracks turn one way more than the other, so one engine runs
 * hotter). Keys: with mouse steering A works the left engine's flaps and D the right's; in every
 * scheme Left arrow works the left engine's, Right arrow the right's, F both (and Down both, except
 * in manual levers mode, where Down is the right lever). On auto, Q / E nudge the target heat down
 * and up during a race. See client/input.js.
 *
 * The flaps take a moment to move. The heat bonus is the same extra push on both engines, so it
 * never turns the pod. Every number is in tuning.js (group Cooling flaps).
 */
import { tuning } from './tuning.js';
import { clamp } from './utils.js';
import { buildOf, redLineOf } from './podBuild.js';

export const FLAP_SYSTEMS = ['auto', 'normally open', 'normally closed'];
export const FLAP_SYSTEM_NAMES = { auto: 'Auto', 'normally open': 'Normally open', 'normally closed': 'Normally closed' };

export const HEAT_TARGET_MIN = 0.3, HEAT_TARGET_MAX = 0.8;
const validTarget = (t) => typeof t === 'number' && Number.isFinite(t);

/**
 * The pod's flap system and auto target heat. The target starts where the build set it (workshop) and
 * can be nudged during a race with Q / E (pod.heatTarget). Anything unknown means auto at 0.6.
 */
export function flapSystem(pod) {
  const f = pod.spec?.flaps;
  const live = pod.heatTarget, built = f?.target;
  return {
    system: FLAP_SYSTEMS.includes(f?.system) ? f.system : 'auto',
    target: clamp(validTarget(live) ? live : validTarget(built) ? built : 0.6, HEAT_TARGET_MIN, HEAT_TARGET_MAX),
  };
}

/** A live heat target from the network or the keys, kept in range. Returns null for anything that isn't a number. */
export const sanitizeHeatTarget = (t) => (validTarget(t) ? clamp(t, HEAT_TARGET_MIN, HEAT_TARGET_MAX) : null);

/**
 * Each engine has its own flaps, kept on the engine's state (pod.js): flapPos 0 closed to 1 open,
 * flapSensed the thermostat's (lagging) reading of that engine's heat, flapAiHold the AI's key.
 */
const ENGINES = ['engineL', 'engineR'];

/**
 * Where the thermostat wants an engine's flaps: shut while under its aim, opening further the hotter it reads.
 * It never aims above the engine's red line (a sprint engine's red line is low), though it can still overshoot.
 */
function thermostat(engine, target, redLine) {
  const aim = Math.min(target, redLine - 0.05) - tuning.flapAutoMargin;
  return clamp(0.5 + tuning.flapAutoGain * (engine.flapSensed - aim), 0, 1);
}

/**
 * Moves a pod's flaps for one step, each engine on its own. heldL, heldR: that engine's flap key
 * is held, which closes normally open flaps or opens normally closed ones; auto ignores the keys
 * and runs a thermostat per engine, so a cool engine is never chilled because the other is hot.
 */
export function updateFlaps(pod, heldL, heldR, dt) {
  const { system, target } = flapSystem(pod);
  const step = dt * buildOf(pod).flapSpeed / Math.max(0.01, tuning.flapMoveTime);
  const redLine = redLineOf(pod);
  const sense = 1 - Math.exp(-dt / Math.max(0.01, tuning.flapAutoLag));
  ENGINES.forEach((key, i) => {
    const engine = pod.components[key];
    const held = i === 0 ? heldL : heldR;
    engine.flapSensed += (engine.heat - engine.flapSensed) * sense;
    const want = system === 'auto' ? thermostat(engine, target, redLine)
      : system === 'normally open' ? (held ? 0 : 1)
        : (held ? 1 : 0);
    engine.flapPos += clamp(want - engine.flapPos, -step, step);
  });
}

/**
 * How well an engine sheds heat at its flap position: 1 at half open, more open, none closed (flapCoolClosed).
 * build: the pod's build, whose flapOpen scales the extra cooling when open (big louvres cool more).
 */
export function flapCooling(engine, build = null) {
  const p = engine.flapPos;
  return p < 0.5 ? tuning.flapCoolClosed + (1 - tuning.flapCoolClosed) * (p / 0.5)
    : 1 + (tuning.flapCoolOpen - 1) * (build?.flapOpen ?? 1) * ((p - 0.5) / 0.5);
}

/** Drag multiplier from both engines' flaps: 1 at half open, a little less closed, a little more open. */
export function flapDrag(pod) {
  const { engineL, engineR } = pod.components;
  const open = ((engineL.flapPos + engineR.flapPos) / 2 - 0.5) * 2;     // -1 closed to 1 open
  return 1 + tuning.flapDrag * open * (open > 0 ? buildOf(pod).flapDrag : 1);   // big louvres drag more open
}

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
 * The flap keys for an AI driver (or a human's pod while the AI drives it), one per engine, with some
 * overlap so it doesn't flick a key every step. Normally closed: hold to open an engine's flaps once
 * it is hot, until it has cooled off. Normally open: hold to close them while it is cool and the
 * afterburner is off, until it is warm. hot, cool: those heats (the AI's difficulty sets them).
 * Returns { left, right }.
 */
export function aiFlapKeys(pod, hot = tuning.flapAiHot, cool = tuning.flapAiCool) {
  const { system } = flapSystem(pod);
  // Those heats are for the standard red line: move them with this pod's (parts.js).
  const shift = redLineOf(pod) - tuning.overstressHeat;
  hot += shift; cool += shift;
  const { engineL, engineR } = pod.components;
  const lit = Math.max(engineL.afterburner, engineR.afterburner) > 0.5;
  for (const engine of [engineL, engineR]) {
    const heat = engine.heat;
    if (system === 'normally closed') {
      if (heat > hot) engine.flapAiHold = true;
      else if (heat < cool) engine.flapAiHold = false;
    } else if (system === 'normally open') {
      if (lit || heat > hot - 0.05) engine.flapAiHold = false;
      else if (heat < cool) engine.flapAiHold = true;
    } else engine.flapAiHold = false;
  }
  return { left: engineL.flapAiHold, right: engineR.flapAiHold };
}
