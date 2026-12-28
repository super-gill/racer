/**
 * Qualifying: the times that set the grid. You fly yours (race.js, setupRace's qualifying). Everyone else's are flown here,
 * by the same AI in the same machines on the same track under the same rules, with nobody watching.
 */
import { FIXED_DT } from './config.js';
import { pods, setupRace, simStep, bestRun, QUALIFYING_RUNS } from './race.js';
import { simEvents } from './events.js';

/** Nobody takes this long over their runs (seconds). */
const LONGEST = 400;

/** Steps flown at a time. */
const STRETCH = 120;

/**
 * Each driver's best time alone on the track: [{ key, time }], time null for one that never got round. It takes the place of whatever race was set up.
 * A generator: it stops every STRETCH steps, so that a page can go on drawing, and returns the times at the end. Nothing else may be set up meanwhile.
 * drivers, difficulty: as setupRace.
 */
export function* flyingField(drivers, trackId, difficulty) {
  const times = [];
  for (const driver of drivers) {
    setupRace([], trackId, difficulty, { drivers: [driver], qualifying: true });
    const [pod] = pods;
    for (let t = 0; t < LONGEST && pod.runs.length < QUALIFYING_RUNS;) {
      const before = simEvents.length;
      for (let i = 0; i < STRETCH && pod.runs.length < QUALIFYING_RUNS; i++, t += FIXED_DT) simStep(FIXED_DT);
      simEvents.length = before;                   // nobody is watching
      yield;
    }
    times.push({ key: driver.id ?? driver.name, time: bestRun(pod) });
  }
  return times;
}

/** The same, all at once. */
export function flyField(drivers, trackId, difficulty) {
  const field = flyingField(drivers, trackId, difficulty);
  for (;;) { const { done, value } = field.next(); if (done) return value; }
}

const NEVER = 1e9;
/** The grid that these times make: the quickest first, and those without one at the back, in the order given. */
export const byTime = (times) => [...times].sort((a, b) => (a.time ?? NEVER) - (b.time ?? NEVER));
