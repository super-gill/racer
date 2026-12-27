/**
 * Machines to try in a practice race or the workshop that a career makes you wait for: the makers' prototypes, every
 * formula frame, and a few kitbashes to hold them against. And the road machines, as the showroom sells them, to fly
 * before you buy. The rest are each built to the same rating, or as near it as its shape
 * lets it get (shapes.js), so what is left between them is the design. They earn nothing. Data only.
 */
import { KITS, PROTOTYPES, FORMULA } from './kitbash.js';
import { SLOT_KEYS } from './parts.js';
import { PRESETS, sanitizeSpec } from './podPresets.js';
import { RACERS } from './racers.js';
import { rivalParts, RIVAL_SEED } from './rivalPods.js';
import { ROAD_FRAMES, factorySpec } from './podBays.js';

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

/** Everything there is to pick, in groups for a list: { group: { name: spec } }. @type {Record<string, Record<string, any>>} */
export const FRAME_GROUPS = {
  'Built from parts on sale': PRESETS,
  'Road machines': Object.fromEntries(ROAD_FRAMES.map((offer) => [offer.pod, factorySpec(offer)])),
  'Kitbashes': group(ROUGH),
  'Prototypes': group(names(PROTOTYPES)),
  'Formula frames': group(names(FORMULA)),
};
/** The same without the groups, by name. @type {Record<string, any>} */
export const FRAMES = Object.assign({}, ...Object.values(FRAME_GROUPS));
