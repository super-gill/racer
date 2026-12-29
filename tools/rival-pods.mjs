/**
 * Works out the rivals' pods and writes src/shared/rivalPods.js: for each machine they fly (kitbash.js) a ladder of builds,
 * one for each rating in RUNGS. Two on the same hull have a ladder each, as what they look like is what they are to the air
 * (shapes.js). There is one for each hull that is sold too, for whatever else is built on it (kitMash.js).
 * Run it again after changing a rung, a part's stats or price, or a machine's looks:
 *   node tools/rival-pods.mjs            write the file, in about five minutes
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
import { MAKER_HULLS, KITBASHES, PROTOTYPES, FORMULA, hullOf } from '../src/shared/kitbash.js';

/** The ratings a ladder has a pod for, new. How far off one may be, so that a league's pods aren't all alike. */
const RUNGS = [472, 497, 507, 530, 540, 550, 570, 585, 597, 608], SLACK = 3;
/** The machines that need a ladder, and the lowest rung of each: nobody flies a prototype in the Yard League, or a formula frame below the Sector Tour (machines.js). */
const MACHINES = /** @type {[string, number][]} */ ([...[...Object.values(MAKER_HULLS), ...Object.keys(KITBASHES)].map((id) => [id, 0]), ...Object.keys(PROTOTYPES).map((id) => [id, 507]), ...Object.keys(FORMULA).map((id) => [id, 530])]);
/** One of them, as a hull and a kit. The ones for a plain hull have no kit. */
const SOLD = Object.values(MAKER_HULLS), machine = (id) => (SOLD.includes(id) ? { hull: id, kit: null } : { hull: hullOf(id), kit: id });
const rungsFrom = (least) => RUNGS.filter((rung) => rung >= least);
/** The seed of a rival's Backyard parts: a fair example of each. */
const SEED = 43;
/** What a part costs a build in the search: whose it is, its price (credits for 1 point), and changing it at all. */
const OWN = -1.5, STOCK = 0, OTHER = 1, CREDITS = 2000, CHANGE = 0.4;

const specOf = (parts, kit) => sanitizeSpec({ ...PRESETS['Redline Special'], parts, kit, rolls: Object.fromEntries(SLOT_KEYS.map((slot) => [slot, SEED])) });

function cost(parts, kit, maker, target, before) {
  let sum = misfit(specOf(parts, kit), target, SLACK);
  for (const slot of SLOT_KEYS) {
    const id = parts[slot], by = PARTS[slot][id].maker;
    if (slot !== 'hull' && id !== 'none') sum += (by === maker ? OWN : by === 'stock' ? STOCK : OTHER) + newPrice(slot, id) / CREDITS;
    if (before && id !== before[slot]) sum += CHANGE;
  }
  return sum;
}

/** The best build found by swapping one or two parts at a time until nothing helps. */
function build({ hull, kit }, target, before) {
  const { maker } = PARTS.hull[hull];
  // Only the Backyard's own flies on parts nobody else would trust.
  const options = partsToTry(maker === 'backyard');
  let best = before ?? { ...BASE_PARTS, hull }, least = cost(best, kit, maker, target, before);
  for (let better = true; better;) {
    better = false;
    const from = best, tryOut = (parts) => { const c = cost(parts, kit, maker, target, before); if (c < least - 1e-9) { best = parts; least = c; better = true; } };
    options.forEach(([a, as], i) => as.forEach((x) => {
      if (x !== from[a]) tryOut({ ...from, [a]: x });
      for (const [b, bs] of options.slice(i + 1)) for (const y of bs) if (x !== from[a] && y !== from[b]) tryOut({ ...from, [a]: x, [b]: y });
    }));
  }
  return best;
}

/** A machine's ladder, as it is written in the file. */
function ladder([id, least]) {
  let before;
  return `  ${id}: {\n${rungsFrom(least).map((rung) => {
    before = build(machine(id), rung, before);
    return `    ${rung}: '${SLOT_KEYS.filter((slot) => slot !== 'hull' && slot !== 'water').map((slot) => before[slot]).join(' ')}',\n`;
  }).join('')}  },\n`;
}

if (!isMainThread) parentPort.postMessage(ladder(workerData));
else if (process.argv.includes('--check')) {
  const { rivalParts } = await import('../src/shared/rivalPods.js');
  for (const [id, least] of MACHINES) console.log(id.padEnd(12), rungsFrom(least).map((rung) => `${rung}:${ratingAsNew(specOf(rivalParts(id, rung), machine(id).kit))}`).join(' '));
} else {
  // A machine's ladder has nothing to do with the next one's, so every processor works on its own.
  const lines = [], queue = MACHINES.map((_, i) => i);
  await Promise.all(Array.from({ length: availableParallelism() }, async () => {
    for (let i = queue.shift(); i !== undefined; i = queue.shift()) {
      lines[i] = await new Promise((done, fail) => new Worker(new URL(import.meta.url), { workerData: MACHINES[i] }).on('message', done).on('error', fail));
    }
  }));
  writeFileSync(new URL('../src/shared/rivalPods.js', import.meta.url), `/**
 * What the rivals race: for each machine (kitbash.js), a ladder of pods by what they rate with new parts. A league's
 * field is a rung of it (racers.js). Data only, written by tools/rival-pods.mjs: change that and run it, not this.
 * A pod is its parts in the order of SLOT_KEYS, after the hull and without the water, which is only for sprints (racers.js). The hulls that are sold have a ladder too, for a frame with no kit.
 */
import { hullOf, KITS } from './kitbash.js';
import { SLOT_KEYS } from './parts.js';

/** The roll of a rival's Backyard parts. */
export const RIVAL_SEED = ${SEED};

/** The top of every ladder. A machine that is out of date before then has the best it can do there. */
export const TOP_RUNG = ${RUNGS.at(-1)};

/** @type {Record<string, Record<number, string>>} */
const LADDERS = {
${lines.join('')}};

const RUNG_SLOTS = SLOT_KEYS.filter((slot) => slot !== 'hull' && slot !== 'water');

/** The parts of a machine at a rung. id: its kit, or a hull that is sold for one without. */
export function rivalParts(id, rung) {
  const ids = LADDERS[id][rung].split(' ');
  return Object.fromEntries([['hull', Object.hasOwn(KITS, id) ? hullOf(id) : id], ...RUNG_SLOTS.map((slot, i) => [slot, ids[i]])]);
}
`);
}
