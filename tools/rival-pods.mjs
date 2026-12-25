/**
 * Works out the rivals' pods and writes src/shared/rivalPods.js: for each hull they fly a ladder of builds, one
 * for each rating in RUNGS. Run it again after changing a rung, or a part's stats or price:
 *   node tools/rival-pods.mjs            write the file
 *   node tools/rival-pods.mjs --check    only say how each pod rates
 *
 * A build takes its hull's maker's parts first (a team that only builds its own hull has none), then stock ones, then others', the cheaper the better, and must keep
 * cool and get home. Each rung starts from the one below, so a pod climbs by a few parts at a time.
 */
import { writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { PARTS, SLOT_KEYS, BASE_PARTS } from '../src/shared/parts.js';
import { PRESETS, sanitizeSpec } from '../src/shared/podPresets.js';
import { ratingAsNew } from '../src/shared/podBuild.js';
import { misfit, partsToTry } from '../src/shared/partPicker.js';
import { newPrice } from '../src/shared/garage.js';
import { MAKER_HULLS, PROTOTYPES, FORMULA } from '../src/shared/kitbash.js';

/** The ratings a ladder has a pod for, new. How far off one may be, so that a league's pods aren't all alike. */
const RUNGS = [472, 497, 507, 530, 540, 550, 570, 585, 597, 608], SLACK = 3;
/** The hulls that need a ladder, and the lowest rung of each: nobody flies a prototype in the Yard League, or a formula frame below the Sector Tour (machines.js). */
const HULLS = /** @type {[string, number][]} */ ([...Object.values(MAKER_HULLS).map((hull) => [hull, 0]), ...Object.keys(PROTOTYPES).map((hull) => [hull, 507]), ...Object.keys(FORMULA).map((hull) => [hull, 530])]);
const rungsFrom = (least) => RUNGS.filter((rung) => rung >= least);
/** The seed of a rival's Backyard parts: a fair example of each. */
const SEED = 43;
/** What a part costs a build in the search: whose it is, its price (credits for 1 point), and changing it at all. */
const OWN = -1.5, STOCK = 0, OTHER = 1, CREDITS = 2000, CHANGE = 0.4;

const specOf = (parts) => sanitizeSpec({ ...PRESETS['Redline Special'], parts, rolls: Object.fromEntries(SLOT_KEYS.map((slot) => [slot, SEED])) });

function cost(parts, maker, target, before) {
  let sum = misfit(specOf(parts), target, SLACK);
  for (const slot of SLOT_KEYS) {
    const id = parts[slot], by = PARTS[slot][id].maker;
    if (slot !== 'hull' && id !== 'none') sum += (by === maker ? OWN : by === 'stock' ? STOCK : OTHER) + newPrice(slot, id) / CREDITS;
    if (before && id !== before[slot]) sum += CHANGE;
  }
  return sum;
}

/** The best build found by swapping one or two parts at a time until nothing helps. */
function build(hull, target, before) {
  const { maker } = PARTS.hull[hull];
  // Only the Backyard's own flies on parts nobody else would trust.
  const options = partsToTry(maker === 'backyard');
  let best = before ?? { ...BASE_PARTS, hull }, least = cost(best, maker, target, before);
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

/** A hull's ladder, as it is written in the file. */
function ladder([hull, least]) {
  let before;
  return `  ${hull}: {\n${rungsFrom(least).map((rung) => {
    before = build(hull, rung, before);
    return `    ${rung}: '${SLOT_KEYS.filter((slot) => slot !== 'hull').map((slot) => before[slot]).join(' ')}',\n`;
  }).join('')}  },\n`;
}

if (!isMainThread) parentPort.postMessage(ladder(workerData));
else if (process.argv.includes('--check')) {
  const { rivalParts } = await import('../src/shared/rivalPods.js');
  for (const [hull, least] of HULLS) console.log(hull.padEnd(10), rungsFrom(least).map((rung) => `${rung}:${ratingAsNew(specOf(rivalParts(hull, rung)))}`).join(' '));
} else {
  // A hull's ladder has nothing to do with the next one's, so every processor works on its own.
  const lines = [], queue = HULLS.map((_, i) => i);
  await Promise.all(Array.from({ length: availableParallelism() }, async () => {
    for (let i = queue.shift(); i !== undefined; i = queue.shift()) {
      lines[i] = await new Promise((done, fail) => new Worker(new URL(import.meta.url), { workerData: HULLS[i] }).on('message', done).on('error', fail));
    }
  }));
  writeFileSync(new URL('../src/shared/rivalPods.js', import.meta.url), `/**
 * What the rivals race: for each hull, a ladder of pods by what they rate with new parts. A league's
 * field is a rung of it (racers.js). Data only, written by tools/rival-pods.mjs: change that and run it, not this.
 * A pod is its parts in the order of SLOT_KEYS, after the hull.
 */
import { SLOT_KEYS } from './parts.js';

/** The roll of a rival's Backyard parts. */
export const RIVAL_SEED = ${SEED};

/** The top of every ladder. A hull that is out of date before then has the best it can do there. */
export const TOP_RUNG = ${RUNGS.at(-1)};

/** @type {Record<string, Record<number, string>>} */
const LADDERS = {
${lines.join('')}};

/** The parts of a pod on a hull, at a rung. */
export function rivalParts(hull, rung) {
  const ids = LADDERS[hull][rung].split(' ');
  return Object.fromEntries([['hull', hull], ...SLOT_KEYS.filter((slot) => slot !== 'hull').map((slot, i) => [slot, ids[i]])]);
}
`);
}
