/**
 * Works out the rivals' pods and writes src/shared/rivalPods.js: for each maker a ladder of builds on its own hull, one
 * for each rating in RUNGS. Run it again after changing a rung, or a part's stats or price:
 *   node tools/rival-pods.mjs            write the file
 *   node tools/rival-pods.mjs --check    only say how each pod rates
 *
 * A build takes its own maker's parts first, then stock ones, then others', the cheaper the better, and must keep
 * cool and get home. Each rung starts from the one below, so a pod climbs by a few parts at a time.
 */
import { writeFileSync } from 'node:fs';
import { PARTS, SLOT_KEYS, BASE_PARTS, isSold } from '../src/shared/parts.js';
import { PRESETS, sanitizeSpec } from '../src/shared/podPresets.js';
import { podStats, ratingAsNew } from '../src/shared/podBuild.js';
import { newPrice } from '../src/shared/garage.js';
import { MAKER_HULLS } from '../src/shared/kitbash.js';

/** The ratings a ladder has a pod for, new. How far off one may be, so that a league's pods aren't all alike. */
const RUNGS = [472, 497, 507, 524, 530, 550, 570, 585, 597, 608], SLACK = 3;
/** The least a build may have of these stats (podStats): it has to last a race. */
const LEAST = { range: 0.85, cooling: 0.6, durability: 0.55, toughness: 0.8, response: 0.83, stability: 0.85, grip: 0.78, turning: 0.85 };
/** The seed of a rival's Backyard parts: a fair example of each. */
const SEED = 43;
/** What a part costs a build in the search: whose it is, its price (credits for 1 point), and changing it at all. */
const OWN = -1.5, STOCK = 0, OTHER = 1, CREDITS = 2000, CHANGE = 0.4;

const specOf = (parts) => sanitizeSpec({ ...PRESETS['Redline Special'], parts, rolls: Object.fromEntries(SLOT_KEYS.map((slot) => [slot, SEED])) });

function cost(parts, maker, target, before) {
  const spec = specOf(parts), off = Math.max(0, Math.abs(ratingAsNew(spec) - target) - SLACK), stats = podStats(spec, 1);
  let sum = 5 * off;
  for (const [key, least] of Object.entries(LEAST)) sum += 60 * Math.max(0, least - stats[key]);
  for (const slot of SLOT_KEYS) {
    const id = parts[slot], by = PARTS[slot][id].maker;
    if (slot !== 'hull' && id !== 'none') sum += (by === maker ? OWN : by === 'stock' ? STOCK : OTHER) + newPrice(slot, id) / CREDITS;
    if (before && id !== before[slot]) sum += CHANGE;
  }
  return sum;
}

/** The best build found by swapping one or two parts at a time until nothing helps. */
function build(maker, target, before) {
  // Water is for sprints (racers.js), and only the Backyard's own flies on parts nobody else would trust.
  const options = /** @type {[string, string[]][]} */ (SLOT_KEYS.filter((slot) => slot !== 'hull').map((slot) => [slot, Object.keys(PARTS[slot]).filter((id) => (id === 'none' || isSold(slot, id))
    && !(PARTS[slot][id].stats?.water) && (!PARTS[slot][id].roll || maker === 'backyard'))]));
  let best = before ?? { ...BASE_PARTS, hull: MAKER_HULLS[maker] }, least = cost(best, maker, target, before);
  for (let better = true; better;) {
    better = false;
    const from = best, tryOut = (parts) => { const c = cost(parts, maker, target, before); if (c < least - 1e-9) { best = parts; least = c; better = true; } };
    options.forEach(([a, as], i) => as.forEach((x) => {
      if (x !== from[a]) tryOut({ ...from, [a]: x });
      for (const [b, bs] of options.slice(i + 1)) for (const y of bs) if (x !== from[a] && y !== from[b]) tryOut({ ...from, [a]: x, [b]: y });
    }));
  }
  return best;
}

if (process.argv.includes('--check')) {
  const { rivalParts } = await import('../src/shared/rivalPods.js');
  for (const maker of Object.keys(MAKER_HULLS)) console.log(maker.padEnd(10), RUNGS.map((rung) => ratingAsNew(specOf(rivalParts(maker, rung)))).join(' '));
} else {
  const lines = Object.keys(MAKER_HULLS).map((maker) => {
    let before;
    return `  ${maker}: {\n${RUNGS.map((rung) => {
      before = build(maker, rung, before);
      return `    ${rung}: '${SLOT_KEYS.filter((slot) => slot !== 'hull').map((slot) => before[slot]).join(' ')}',\n`;
    }).join('')}  },\n`;
  });
  writeFileSync(new URL('../src/shared/rivalPods.js', import.meta.url), `/**
 * What the rivals race: for each maker, a ladder of pods on its own hull, by what they rate with new parts. A league's
 * field is a rung of it (racers.js). Data only, written by tools/rival-pods.mjs: change that and run it, not this.
 * A pod is its parts in the order of SLOT_KEYS, after the hull.
 */
import { SLOT_KEYS } from './parts.js';
import { MAKER_HULLS } from './kitbash.js';

/** The roll of a rival's Backyard parts. */
export const RIVAL_SEED = ${SEED};

/** @type {Record<string, Record<number, string>>} */
const LADDERS = {
${lines.join('')}};

/** The parts of a maker's pod at a rung. */
export function rivalParts(maker, rung) {
  const ids = LADDERS[maker][rung].split(' ');
  return Object.fromEntries([['hull', MAKER_HULLS[maker]], ...SLOT_KEYS.filter((slot) => slot !== 'hull').map((slot, i) => [slot, ids[i]])]);
}
`);
}
