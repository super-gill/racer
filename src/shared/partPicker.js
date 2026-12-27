/**
 * Picks parts for a machine that has to rate a certain number and still last a race: for the rivals' builds
 * (tools/rival-pods.mjs, which writes them down once) and for the ones nobody designed (kitMash.js). Data only.
 */
import { PARTS, SLOT_KEYS, isSold } from './parts.js';
import { podStats, ratingAsNew } from './podBuild.js';

/** The least a build may have of these stats (podStats): it has to last a race. */
const LEAST = { range: 0.85, cooling: 0.6, durability: 0.55, toughness: 0.8, response: 0.83, stability: 0.85, grip: 0.78, turning: 0.85 };

/** What a build costs in a search for being off its rating by more than slack, and for whatever would keep it from getting home. */
export function misfit(spec, target, slack) {
  const stats = podStats(spec, 1);
  return Object.entries(LEAST).reduce((sum, [key, least]) => sum + 60 * Math.max(0, least - stats[key]), 5 * Math.max(0, Math.abs(ratingAsNew(spec) - target) - slack));
}

/** The parts a search may use, for every slot but the hull: [[slot, ids]]. No water kits, which are for sprints. scrap: Backyard parts with a roll too. */
export const partsToTry = (scrap) => /** @type {[string, string[]][]} */ (SLOT_KEYS.filter((slot) => slot !== 'hull').map((slot) => [slot,
  Object.keys(PARTS[slot]).filter((id) => (id === 'none' || isSold(slot, id)) && !PARTS[slot][id].stats?.water && (!PARTS[slot][id].roll || scrap))]));

/**
 * Swaps one part at a time, always the swap that helps most, until none does. cost(parts): what is wrong with a build.
 * Quick, and good enough where any sensible answer will do.
 */
export function improve(parts, cost) {
  const options = partsToTry(true);
  let best = parts, least = cost(parts);
  for (let from = null; from !== best;) {
    from = best;
    for (const [slot, ids] of options) for (const id of ids) {
      if (id === from[slot]) continue;
      const next = { ...from, [slot]: id }, c = cost(next);
      if (c < least - 1e-9) { best = next; least = c; }
    }
  }
  return best;
}
