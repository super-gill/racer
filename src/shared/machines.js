/**
 * Who flies what in each league. Every racer has a machine of their own (KITS in racers.js), but machines go out of date
 * on the way up: kitbashes at the bottom, then whole machines from a workshop or a factory, and formula frames at the
 * top. A racer who gets to a league theirs is too old for flies another, in the same colours and with the same number,
 * and has their own back if they fall again. Data only.
 *
 * It follows from who is in the league and nothing else, so it holds all season (season.js) and nothing is saved.
 */
import { FORMULA, KITBASHES, PROTOTYPES, hullOf, makerOfBody } from './kitbash.js';
import { RACERS } from './racers.js';
import { sanitizeSpec } from './podPresets.js';
import { dragArea } from './shapes.js';

/** How many of a league's twelve fly each kind, bottom league first. Whoever is left over flies something from a workshop. */
export const MIX = [
  { kitbash: 11, formula: 0 },
  { kitbash: 8, formula: 0 },
  { kitbash: 4, formula: 0 },
  { kitbash: 1, formula: 2 },
  { kitbash: 1, formula: 10 },
];

/** The makers whose cockpits come off something that was never meant to race, and the one other cockpit that does. */
const ROUGH_MAKERS = ['garrison', 'deepcut', 'backyard', 'shipyard'], ROUGH_BODY = 'chopper';
/** What kind of machine one of the kits (kitbash.js) is: 'kitbash', 'workshop' or 'formula'. */
export function kindOf(/** @type {string} */ kit) {
  if (Object.hasOwn(FORMULA, kit)) return 'formula';
  if (Object.hasOwn(PROTOTYPES, kit)) return 'workshop';
  const { body } = KITBASHES[kit];
  return body === ROUGH_BODY || ROUGH_MAKERS.includes(makerOfBody(body)) ? 'kitbash' : 'workshop';
}

/** How big a kit is to the air, on stock parts. */
const bulk = (/** @type {string} */ kit) => dragArea(sanitizeSpec({ parts: { hull: hullOf(kit) }, kit })).total;

/** Racers who would sooner lose than part with theirs, by number: Wendel Stagg keeps the caravan wherever it goes. */
const LOYAL = [99];
/** The formula frame each of these racers goes for first, by number. To drop a frame from the game's grids, give its racer another and take it out of FORMULA. */
/** @type {Record<number, string>} */
const FORMULA_SEATS = { 1: 'stiletto', 5: 'swallow', 11: 'lantern', 17: 'hearsay', 28: 'boxkite', 33: 'trapeze', 8: 'sidecar', 71: 'dragonfly', 13: 'halberd', 19: 'corebit', 12: 'skimmer', 24: 'swordfish' };
/** What the top teams flew before they had formula frames. It is sold down the leagues, and good enough for the Territory Series. */
const HAND_ME_DOWNS = ['claret', 'bluestreak', 'azzurra', 'splashdown', 'duchess', 'scorpion', 'pathfinder', 'apex', 'halcyon', 'protocol', 'nocturne', 'eventide'];
/** From this league up, whoever has outgrown a kitbash gets a prototype. */
const PROTOTYPES_FROM = 2;

/**
 * The machine each of these racers flies in a league (0 to 4), by racer: { id: kit }. No two are alike, unless there are
 * more of them than machines to go round.
 * @param {number} league @param {string[]} ids
 */
export function machinesIn(league, ids) {
  const { kitbash, formula } = MIX[league], racers = RACERS.filter((r) => ids.includes(r.id));       // best known first
  const keeps = (/** @type {any} */ r) => LOYAL.includes(r.number);
  const top = racers.filter((r) => !keeps(r)).slice(0, formula), rest = racers.filter((r) => !top.includes(r));
  const rough = rest.filter((r) => kindOf(r.kit) === 'kitbash').sort((a, b) => Number(keeps(a)) - Number(keeps(b)) || bulk(b.kit) - bulk(a.kit));   // the bluntest give way first
  const outgrown = rough.slice(0, Math.max(0, rough.length - kitbash));
  /** @type {Record<string, string>} */
  const out = Object.fromEntries(rest.filter((r) => !outgrown.includes(r)).map((r) => [r.id, r.kit]));
  /** Gives each of them the first of what they would like that nobody has. */
  const deal = (/** @type {any[]} */ list, /** @type {(r: any) => string[]} */ wants) => {
    for (const r of list) { const wish = wants(r), taken = Object.values(out); out[r.id] = wish.find((kit) => !taken.includes(kit)) ?? wish[0]; }
  };
  const seat = (/** @type {any} */ r) => FORMULA_SEATS[r.number], by = (/** @type {Record<string, any>} */ list, /** @type {any} */ r) => Object.keys(list).sort((a, b) => Number(list[b].maker === r.maker) - Number(list[a].maker === r.maker));
  deal(top.filter(seat), (r) => [seat(r), ...by(FORMULA, r)]);
  deal(top.filter((r) => !seat(r)), (r) => by(FORMULA, r));
  deal(outgrown, (r) => (league >= PROTOTYPES_FROM ? [...by(PROTOTYPES, r), ...HAND_ME_DOWNS] : HAND_ME_DOWNS));
  return out;
}
