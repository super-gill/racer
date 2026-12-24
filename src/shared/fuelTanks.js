/**
 * Two fuel tanks, one on each engine. Each engine burns from its own, so the one working harder empties
 * faster, and a crossfeed pipe between them slowly evens them out by itself. There is nothing for the player to do.
 *
 * pod.fuel is still the fuel in both together, and the only figure that range, weight, the pit crew and running dry go by.
 * pod.fuelLean is how much more of it is in the left tank than the right. As the tanks get low the crossfeed
 * keeps up better, so both engines always run dry together: a pod is never dragged round by one dead engine.
 */
import { fuelCapacity } from './podBuild.js';
import { tuning } from './tuning.js';
import { clamp } from './utils.js';

// Larger than life: in a race the engines burn so nearly the same that honest tanks would never be a hundredth apart.
const SHOW = 12;                 // the difference in what they burn counts this many times over between the tanks (never in the total)
const MAX_LEAN = { left: 0.5, tank: 0.1 };    // at most this share of the fuel left, and of a full load

/** Burns fuel (units) from one engine's own tank. */
export function burnFuel(pod, engine, amount) {
  pod.fuel -= amount;
  pod.fuelLean += (engine === pod.components.engineL ? -amount : amount) * SHOW;
}

/** The crossfeed, once per physics step. */
export function crossfeed(pod, dt) {
  const full = fuelCapacity(pod);
  const most = Math.max(0, Math.min(pod.fuel * MAX_LEAN.left, full * MAX_LEAN.tank, full - pod.fuel));   // neither tank can hold more than its half
  pod.fuelLean = clamp(pod.fuelLean * Math.exp(-tuning.crossfeedRate * dt), -most, most);
}

/** How full one engine's own tank is, 0 to 1. key: 'engineL' or 'engineR'. */
export function tankLevel(pod, key) {
  const lean = key === 'engineL' ? pod.fuelLean : -pod.fuelLean;
  return clamp((pod.fuel + lean) / fuelCapacity(pod), 0, 1);
}
