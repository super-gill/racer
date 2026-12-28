/**
 * Whose work each piece of a pod is, so what it looks like. The pieces mix freely: a Garrison turret behind Vellani
 * rings with a Deepcut tank is a pod somebody bolted together, and looks it. It races like it too: how much air
 * each piece meets and what it is made of come from here (shapes.js).
 *
 *   body    the hull's cockpit (makerBodies.js), or null for the plain painted one
 *   intake  the structure round the mouths of the engines (engineDress.js INTAKES), or null for a plain intake
 *   screen  a debris screen over whatever that is
 *   tank    the tank on the side of each engine (engineDress.js TANKS), of the size in spec.cockpit.tank
 *   detail  the pipes, boxes and bands on the engines (engineDress.js DETAIL)
 *
 * Most parts bring their maker's look. The standard ones (the baseline of their slot) take after the engine they are
 * on, so that a pod with only its engines changed already looks like that maker's. The stock engine leaves them plain.
 */
import { PARTS } from './parts.js';
import { KITS, FORMULA } from './kitbash.js';
import { ROOFS } from './kitPieces.js';
import { RANGE_BODIES, cowled } from './roadRange.js';

const OWN = 'engine';                       // whatever the engine's maker does
const INTAKES = { bellmouth: OWN, scoop: OWN, screen: OWN, cone: 'vellani', ram: 'vellani', aria: 'vellani', snorkel: 'deepcut', trumpets: 'backyard',
  polished: OWN, ventilator: 'cowls', nacelle: 'turbofan', grille: 'coach', comb: 'comb' };
/** By hull. The Redline and a legendary pod's own are plain, whatever their engines. */
const BODIES = { tractor: 'backyard', turret: 'garrison', tug: 'wheelhouse', digger: 'deepcut', chopper: 'chopper', tourer: 'coach', bubble: 'lab', teardrop: 'vellani',
  faithful: 'deepcut', citadel: 'citadel', mole: 'mole', manta: 'manta', champion: 'champion', launch: 'launch', dart: 'dart', gyro: 'gyro', comet: 'comet', weekender: 'weekender', concours: 'concours',
  ...Object.fromEntries(Object.keys(RANGE_BODIES).map((hull) => [hull, hull])) };
const TANKS = { jerry: 'backyard', bunker: 'boiler', wing: 'droptank', pressed: 'coach', foam: 'lab' };
/** What an engine from these makers brings, where it isn't a look of the maker's own name: from the kit (kitEngines.js). */
const INTAKE_BY = { shipyard: 'prop', boneyard: 'turbofan', coach: 'grille' };
const TANK_BY = { shipyard: 'boiler', boneyard: 'droptank' };

/**
 * The looks of a spec's pieces. maker: one maker's look for all of it, whatever the parts (for showing a look off).
 * A kitbashed pod (spec.kit) has its own pieces, and may have different ones on each engine: see engineLooks.
 * A one-off (a recipe in spec.kit, see kitPieces.js) has its own pieces too, each as long as the part it came with is on.
 * A formula frame is built as one, cowls and all, so its hull says what the engines look like as well.
 * A legendary pod is dressed by legendBodies.js instead: null.
 */
export function looksOf(spec, maker = null) {
  if (spec.body) return null;
  if (!maker && spec.kit) return typeof spec.kit === 'string' ? KITS[spec.kit] : oneOff(spec);
  if (!maker && Object.hasOwn(FORMULA, spec.parts.hull)) return FORMULA[spec.parts.hull];
  const parts = spec.parts, screen = parts.intakes === 'screen';
  if (maker) return { body: maker, intake: maker, tank: maker, detail: maker, screen };
  const engine = PARTS.engines[parts.engines].maker;
  const pick = (/** @type {Record<string, string>} */ map, /** @type {string} */ part, /** @type {Record<string, string>} */ by) => {
    const look = map[part] ?? OWN;
    return look === OWN ? by[engine] ?? engine : look;
  };
  const plain = (/** @type {string} */ look) => (look === 'stock' ? null : look);
  return { body: BODIES[parts.hull] ?? null, intake: plain(pick(INTAKES, parts.intakes, INTAKE_BY)), tank: pick(TANKS, parts.tank, cowled(engine) ? { [engine]: 'luxury' } : TANK_BY), detail: engine, screen };
}

/** The looks of a machine with a recipe: its pieces, or whatever is on it now, in the colours it came in unless it has been painted since. */
function oneOff({ kit, ...spec }) {
  const now = looksOf(spec), has = (/** @type {string} */ slot) => kit.on[slot] === spec.parts[slot], asSold = kit.painted === spec.livery.base;
  const placed = (/** @type {any[]} */ bits, /** @type {(a: number, b: number) => any} */ where, turned = false) => bits.map(([name, a, b, size, color]) => [name, where(a, b), { size, ...(asSold ? { color } : {}), ...(turned ? { turn: b } : {}) }]);
  return {
    ...(has('hull') ? { body: kit.body, ...(asSold ? { paint: kit.paint } : {}), bits: placed(kit.bits, (spot) => [...ROOFS[kit.body][spot], 0], true) } : { body: now.body }),
    engines: kit.engines.map((/** @type {any} */ e) => ({
      intake: has('intakes') ? e.intake : now.intake, tank: has('tank') ? e.tank : now.tank, detail: has('engines') ? e.detail : now.detail, screen: now.screen,
      ...(has('engines') ? { fat: e.fat, bits: placed(e.bits, (along, round) => ({ along, round })), ...(asSold ? { paint: e.paint, accent: e.accent } : {}) } : {}),
    })),
  };
}

/** What goes on one engine: side -1 for the left one, 1 for the right. */
export const engineLooks = (looks, side) => (!looks?.engines ? looks : Array.isArray(looks.engines) ? looks.engines[side < 0 ? 0 : 1] : looks.engines);
