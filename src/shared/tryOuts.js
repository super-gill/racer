/**
 * Machines to try in a practice race or the workshop that a career makes you wait for: the makers' prototypes, every
 * formula frame, and a few kitbashes to hold them against. Each of those is built to the same rating, or as near it as its
 * shape lets it get (shapes.js), so what is left between them is the design. The road machines are here twice each: as
 * they are sold, and as the best racer their class's trophy lets in. They earn nothing. Data only.
 */
import { KITS, PROTOTYPES, FORMULA } from './kitbash.js';
import { SLOT_KEYS } from './parts.js';
import { PRESETS, sanitizeSpec } from './podPresets.js';
import { RACERS } from './racers.js';
import { rivalParts, RIVAL_SEED } from './rivalPods.js';
import { MODELS } from './roadMachines.js';
import { RACERS as ROAD_RACERS } from './roadCups.js';
import { gridSpec } from './specials.js';

/** What they are built to: a rung of the ladders in rivalPods.js. */
const RUNG = 570;
/** The kitbashes, from the bluntest to the roundest, and what they are called here. */
const ROUGH = { homestead: 'Caravan', bunker: 'Gun Bunker', avalanche: 'Dump Truck', convoy: 'Lorry', jumbo: 'Jumbo Jet' };

/**
 * A rival's build, with air brakes whatever the rival does. Some rivals race without, as they are lightest: but then
 * the triggers do nothing, there is no slide catch, and every bend has to be steered on the engines alone.
 */
const partsFor = (/** @type {string} */ kit) => {
  const parts = rivalParts(kit, RUNG);
  return parts.airBrakes === 'none' ? { ...parts, airBrakes: 'petals' } : parts;
};
const build = (/** @type {string} */ kit) => sanitizeSpec({ kit, parts: partsFor(kit), rolls: Object.fromEntries(SLOT_KEYS.map((slot) => [slot, RIVAL_SEED])),
  livery: KITS[kit].livery ?? RACERS.find((r) => r.kit === kit)?.paint });
const group = (/** @type {Record<string, string>} */ names) => Object.fromEntries(Object.entries(names).map(([kit, name]) => [name, build(kit)]));
const names = (/** @type {Record<string, any>} */ list) => Object.fromEntries(Object.entries(list).map(([id, { name }]) => [id, name]));

/** Every road machine, exactly as the showroom sells it. */
const asSold = () => Object.fromEntries(Object.entries(MODELS).map(([model, { name }]) => [name, gridSpec({ model, prep: [], parts: {} })]));
/** The same with every step done and its quickest trophy racer's parts on, under its racing name. */
const raceTrim = () => Object.fromEntries(Object.entries(MODELS).map(([model, { racer, steps }]) => [racer, gridSpec({ model, prep: Object.keys(steps), parts: ROAD_RACERS[model][0] })]));

/** Everything there is to pick, in groups for a list: { group: { name: spec } }. @type {Record<string, Record<string, any>>} */
export const FRAME_GROUPS = {
  'Built from parts on sale': PRESETS,
  'Road machines, as sold': asSold(),
  'Road machines, in race trim': raceTrim(),
  'Kitbashes': group(ROUGH),
  'Prototypes': group(names(PROTOTYPES)),
  'Formula frames': group(names(FORMULA)),
};
/** The same without the groups, by name. @type {Record<string, any>} */
export const FRAMES = Object.assign({}, ...Object.values(FRAME_GROUPS));
