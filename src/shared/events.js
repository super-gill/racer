/**
 * Simulation events.
 * The simulation never touches graphics, sound or the HUD. It records what happened
 * (a crash, a lap, an impact) here, and whoever is watching (the browser client today,
 * network clients later) drains the list and reacts.
 *
 * Event types and their fields:
 *   go          race start
 *   crash       pod, vx, vy           pod wrecked (vx, vy = velocity at impact, for debris)
 *   respawn     pod                   pod back on the track after a wreck or recovery
 *   recovered   pod                   player asked to be pulled back onto the track
 *   impact      pod, x, y, strength, kind ('wall' | 'rock' | 'pod'), other
 *   kick        pod, other, x, y     kicked itself free of another pod (tangle.js)
 *   hop         pod, over, x, y, speed   flew over a pod whose engines are off (rideOver.js; x, y = the middle of that one)
 *   lap         pod, lap, time        completed lap number and its time
 *   finish      pod                   over the line for the last time (in qualifying: both runs are over)
 *   run         pod, run, time        qualifying: run number `run` is over, time null if it was lost to a crash
 *   backToStart pod                   qualifying: put back before the line for the next run
 *   dry         pod                   tank empty: engines off, coasting, still in the race until it stops
 *   out         pod, reason           out of the race, e.g. 'Out of fuel'
 *   grounded    pod                   engines off, and it hits the ground
 *   jump        pod, x, y, speed      launched off a ramp (x, y = the ramp lip)
 *   land        pod, x, y, strength, slip   touched down after a jump (strength = falling speed, slip = sideways speed)
 *   rockfall    x, y, size            a loose rock came down on the road (hazards.js)
 *   tanksAway   pod                   half the fuel is gone: its drop tanks fall away
 *   waterOut    pod                   its water injection tank ran dry (water.js)
 *   stall       pod, engine ('engineL' | 'engineR'), smoke   compressor stall from wash (smoke: true if smoke caused it)
 */

export const simEvents = [];

export function emit(type, data = {}) {
  simEvents.push({ type, ...data });
}

/** Returns all events since the last call and clears the list. */
export function drainEvents() {
  return simEvents.splice(0, simEvents.length);
}
