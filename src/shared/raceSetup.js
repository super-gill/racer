/**
 * What a frame carries into a race, chosen before it starts: how much fuel, which fuel map it sets off on and how much
 * water for the injection. Everyone has one, rivals too. The fuel is a share of what the race allows (a sprint only allows
 * part of a tank, a long race straps on extra: fuelLoad in tracks.js), so nobody carries more than anyone else may.
 *
 * Less fuel is less weight, but whatever is not needed to get home is afterburner. So a full load is right for most races.
 * It isn't where the bends leave little room to light it: there the last of the fuel is never burnt, and only slows you
 * down (usefulFuel in tracks.js, measured).
 */
import { fuelCapacity, buildOf } from './podBuild.js';
import { waterCapacity } from './water.js';
import { FUEL_MAPS, sanitizeFuelMap } from './fuelMap.js';
import { dryLapFuel } from './physics.js';
import { raceLaps, trackInfo } from './track.js';
import { tuning } from './tuning.js';
import { clamp } from './utils.js';

/** The shares there are to pick from, smallest first. */
export const FUEL_LOADS = [0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1];
export const WATER_LOADS = [0, 0.25, 0.5, 0.75, 1];

/** Everything on board, on the normal map. */
export const FULL_SETUP = Object.freeze({ fuel: 1, map: FUEL_MAPS[1], water: 1 });

const share = (v, least) => (Number.isFinite(v) ? clamp(v, least, 1) : 1);
/** A safe setup out of a saved one, or anything else: what is missing or makes no sense is full, or normal. */
export const cleanSetup = (raw) => ({ fuel: share(raw?.fuel, FUEL_LOADS[0]), map: sanitizeFuelMap(raw?.map), water: share(raw?.water, 0) });

/** The most fuel (units) a pod may start this race with. */
export const allowedFuel = (pod) => fuelCapacity(pod) * tuning.startFuel / 100 * Math.min(1, trackInfo.fuelLoad ?? 1);

/** The fuel and the seconds of water a pod starts with on its setup. */
export const startingFuel = (pod) => allowedFuel(pod) * pod.setup.fuel;
export const startingWater = (pod) => waterCapacity(pod) * pod.setup.water;

/** What the crew would put in this pod here: all it may have, unless it has no use for that much. */
export function crewSetup(pod) {
  const use = (trackInfo.usefulFuel ?? Infinity) * buildOf(pod).fuel / allowedFuel(pod);
  return { ...FULL_SETUP, fuel: FUEL_LOADS.find((load) => load >= use - 1e-9) ?? 1 };
}

/**
 * How far a setup goes, for the pod it is for on this track, by the same reckoning as the fuel gauge's:
 *   laps   how many it covers without the afterburner, and of: how many there are
 *   boost  seconds of afterburner to spare over the whole race. Below 0 it won't get home without saving fuel
 *   water  seconds of injection
 */
export function forecast(pod, setup) {
  const fuel = allowedFuel(pod) * setup.fuel, lap = dryLapFuel(pod, setup.map), { fuel: thirst, reheatFuel } = buildOf(pod);
  return { laps: fuel / lap, of: raceLaps, boost: (fuel - lap * raceLaps) / (2 * tuning.fuelBurnAfterburner * reheatFuel * thirst), water: waterCapacity(pod) * setup.water };
}
