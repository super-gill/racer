import { FUEL_CAPACITY } from './config.js';
import { buildOf } from './podBuild.js';
import { tuning } from './tuning.js';
import { waterWeight } from './water.js';

/**
 * Fuel is weight: a full tank makes the pod accelerate and turn more slowly. So is a heavy build (podBuild.js).
 * Water for the injection counts until it is spent (water.js). The weight is per unit of fuel, so a long-range tank filled up weighs more than a standard one.
 */
export const podMass = (pod) => buildOf(pod).mass + tuning.fuelWeight * (pod.fuel / FUEL_CAPACITY) + waterWeight(pod);
