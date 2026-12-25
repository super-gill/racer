/**
 * Machines to try in a practice race or the workshop that a career makes you wait for: the makers' prototypes, every
 * formula frame, and a few kitbashes to hold them against. Each is built to the same rating, or as near it as its shape
 * lets it get (shapes.js), so what is left between them is the design. They earn nothing. Data only.
 */
import { KITS, PROTOTYPES, FORMULA } from './kitbash.js';
import { SLOT_KEYS } from './parts.js';
import { PRESETS, sanitizeSpec } from './podPresets.js';
import { RACERS } from './racers.js';
import { rivalParts, RIVAL_SEED } from './rivalPods.js';

/** What they are built to: a rung of the ladders in rivalPods.js. */
const RUNG = 570;
/** The kitbashes, from the bluntest to the roundest, and what they are called here. */
const ROUGH = { homestead: 'Caravan', bunker: 'Gun Bunker', avalanche: 'Dump Truck', convoy: 'Lorry', jumbo: 'Jumbo Jet' };

const build = (/** @type {string} */ kit) => sanitizeSpec({ kit, parts: rivalParts(kit, RUNG), rolls: Object.fromEntries(SLOT_KEYS.map((slot) => [slot, RIVAL_SEED])),
  livery: KITS[kit].livery ?? RACERS.find((r) => r.kit === kit)?.paint });
const group = (/** @type {Record<string, string>} */ names) => Object.fromEntries(Object.entries(names).map(([kit, name]) => [name, build(kit)]));
const names = (/** @type {Record<string, any>} */ list) => Object.fromEntries(Object.entries(list).map(([id, { name }]) => [id, name]));

/** Everything there is to pick, in groups for a list: { group: { name: spec } }. @type {Record<string, Record<string, any>>} */
export const FRAME_GROUPS = {
  'Built from parts on sale': PRESETS,
  'Kitbashes': group(ROUGH),
  'Prototypes': group(names(PROTOTYPES)),
  'Formula frames': group(names(FORMULA)),
};
/** The same without the groups, by name. @type {Record<string, any>} */
export const FRAMES = Object.assign({}, ...Object.values(FRAME_GROUPS));
