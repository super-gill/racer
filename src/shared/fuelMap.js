/**
 * Fuel mapping: how rich the engines run, picked live with 1 / 2 / 3 (Lean / Normal / Rich).
 *
 *   lean    a little less dry power, the engines run cooler and burn less fuel
 *   normal  the balance everything else is tuned around
 *   rich    a little more dry power, but hotter and thirstier
 *
 * The map works on the dry engine only: the afterburner's thrust, heat and fuel stay the same on every
 * map. Like the heat bonus, the extra (or missing) push is the same on both engines, so a map change
 * never turns the pod. The effects are kept modest on purpose: a map is a strategy over a lap or two,
 * not a boost button. Every number is in tuning.js (group Fuel mapping).
 */
import { tuning } from './tuning.js';

export const FUEL_MAPS = ['lean', 'normal', 'rich'];
export const FUEL_MAP_NAMES = { lean: 'Lean', normal: 'Normal', rich: 'Rich' };
export const sanitizeFuelMap = (map) => (FUEL_MAPS.includes(map) ? map : 'normal');

/** Multipliers for a map: dry thrust, heat from revs, fuel burnt by idle and dry revs. */
export function fuelMapEffect(map) {
  if (map === 'rich') return { power: 1 + tuning.fuelMapRichPower, heat: 1 + tuning.fuelMapRichHeat, burn: 1 + tuning.fuelMapRichBurn };
  if (map === 'lean') return { power: 1 - tuning.fuelMapLeanPower, heat: 1 - tuning.fuelMapLeanHeat, burn: 1 - tuning.fuelMapLeanBurn };
  return { power: 1, heat: 1, burn: 1 };
}
