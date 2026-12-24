/**
 * Coolers. A hot engine makes more power, so how hot the engines may run is a trade: near the red line
 * they push harder, but there is less room to use the afterburner before they overheat.
 *
 * Every cooler is automatic. A thermostat on each engine works that engine's vents (called flaps in the
 * code) to hold it near the cooler's working heat: shut they trap the heat, open they let it out for a
 * little more drag. Its sensor lags, so the engines overshoot when the afterburner lights. What differs
 * is the cooler fitted (parts.js, slot 'flaps'), through these build stats (podBuild.js):
 *
 *   flapTop        the working heat: how hot it lets the engines run (tuning.flapTopHeat on the stock one)
 *   flapOpen       how much the vents cool wide open      flapDrag   the drag they add open
 *   flapSpeed      how fast they sense and move
 *   reheatCooling  a reheat mode: extra cooling for as long as the afterburner is lit, paid for in fuel
 *                  (reheatFuel) or in engine wear (reheatWear)
 *
 * The driver can run cooler than the part allows, never hotter: set in the workshop (spec.flaps.ease) and
 * moved during a race with Q / E (pod.heatTarget). See client/controls.js.
 *
 * On a controller the driver can work the vents by hand instead, each engine its own (controls.flapL, flapR), with no
 * thermostat to catch an engine that gets too hot. That is a test (December 2026): keys and mouse are automatic only.
 *
 * The heat bonus is the same extra push on both engines, so it never turns the pod. Every number is in
 * tuning.js (group Cooling).
 */
import { tuning } from './tuning.js';
import { clamp } from './utils.js';
import { buildOf, redLineOf } from './podBuild.js';

/** The lowest and highest heat any target can be set to; a pod's own cooler sets a lower top (topHeat). */
export const HEAT_TARGET_MIN = 0.3, HEAT_TARGET_MAX = 0.85;
const validTarget = (t) => typeof t === 'number' && Number.isFinite(t);

/** The working heat of a pod's cooler: the hottest it will run the engines. Never above just under their red line. */
export const topHeat = (pod) => clamp(tuning.flapTopHeat + buildOf(pod).flapTop - 1, HEAT_TARGET_MIN, Math.min(HEAT_TARGET_MAX, redLineOf(pod) - 0.05));

/** The heat the thermostats hold now: the cooler's working heat, less what the build eases off, or where Q / E put it. */
export function heatTargetOf(pod) {
  const top = topHeat(pod);
  return clamp(validTarget(pod.heatTarget) ? pod.heatTarget : top - (pod.spec?.flaps?.ease ?? 0), HEAT_TARGET_MIN, top);
}

/** A live heat target from the network or the keys, kept in range. Returns null for anything that isn't a number. */
export const sanitizeHeatTarget = (t) => (validTarget(t) ? clamp(t, HEAT_TARGET_MIN, HEAT_TARGET_MAX) : null);

/**
 * Moves a pod's vents for one step. Each engine has its own, kept on the engine's state (pod.js): flapPos 0
 * shut to 1 open, flapSensed the thermostat's (lagging) reading of that engine's heat. So a cool engine is
 * never chilled because the other is hot. Shut while under the aim, opening further the hotter it reads.
 * controls: flapL, flapR, 0 shut to 1 open by hand, or null (or nothing) for the thermostat.
 */
export function updateFlaps(pod, controls, dt) {
  const speed = buildOf(pod).flapSpeed;
  const step = dt * speed / Math.max(0.01, tuning.flapMoveTime);
  const sense = 1 - Math.exp(-dt * speed / Math.max(0.01, tuning.flapAutoLag));
  const aim = heatTargetOf(pod) - tuning.flapAutoMargin;
  for (const [engine, hand] of [[pod.components.engineL, controls.flapL], [pod.components.engineR, controls.flapR]]) {
    engine.flapSensed += (engine.heat - engine.flapSensed) * sense;
    const want = hand ?? clamp(0.5 + tuning.flapAutoGain * (engine.flapSensed - aim), 0, 1);
    engine.flapPos += clamp(want - engine.flapPos, -step, step);
  }
}

/**
 * How well an engine sheds heat now: 1 with the vents half open, more open, none shut (flapCoolClosed),
 * plus the cooler's reheat mode while the afterburner is lit.
 */
export function flapCooling(engine, build) {
  const p = engine.flapPos;
  const vents = p < 0.5 ? tuning.flapCoolClosed + (1 - tuning.flapCoolClosed) * (p / 0.5)
    : 1 + (openCooling(build) - 1) * ((p - 0.5) / 0.5);
  return vents + reheatCooling(build) * engine.afterburner;
}
/** Cooling with the vents wide open, as a multiple of half open. */
export const openCooling = (build, T = tuning) => 1 + (T.flapCoolOpen - 1) * build.flapOpen;
/** Extra cooling with the afterburner fully lit, on the same scale. */
export const reheatCooling = (build) => Math.max(0, build.reheatCooling - 1);

/** True for a cooler with a reheat mode. */
export const hasReheatMode = (pod) => reheatCooling(buildOf(pod)) > 0.01;

/** Engine wear per second from a reheat mode that is paid for in wear (reheatWear is per 10 s of full afterburner). */
export const reheatWear = (engine, build) => Math.max(0, build.reheatWear - 1) / 10 * engine.afterburner;

/** Drag multiplier from both engines' vents: 1 at half open, a little less shut, a little more open. */
export function flapDrag(pod) {
  const { engineL, engineR } = pod.components;
  const open = ((engineL.flapPos + engineR.flapPos) / 2 - 0.5) * 2;     // -1 shut to 1 open
  return 1 + tuning.flapDrag * open * (open > 0 ? buildOf(pod).flapDrag : 1);   // big radiators drag more open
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
