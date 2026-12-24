/**
 * Whose work each piece of a pod is, so what it looks like. The pieces mix freely: a Garrison turret behind Vellani
 * rings with a Deepcut tank is a pod somebody bolted together, and looks it. Looks only: nothing here touches a stat.
 *
 *   body    the cockpit (makerBodies.js), or null for the plain painted hull
 *   intake  the structure round the mouths of the engines (engineDress.js INTAKES), or null for a plain intake
 *   screen  a debris screen over whatever that is
 *   tank    the tank on the side of each engine (engineDress.js TANKS), of the size in spec.cockpit.tank
 *   detail  the pipes, boxes and bands on the engines (engineDress.js DETAIL)
 *
 * Most parts bring their maker's look. The standard ones (the baseline of their slot) take after the engine they are
 * on, so that a pod with only its engines changed already looks like that maker's. The stock engine leaves them plain.
 *
 * 'lab' and 'coach' (a test lab and a 1930s coachbuilder) are looks waiting for a maker: no part has them yet.
 */
import { PARTS } from '../shared/parts.js';
import { KITBASHES } from '../shared/kitbash.js';

const OWN = 'engine';                       // whatever the engine's maker does
const INTAKES = { bellmouth: OWN, scoop: OWN, screen: OWN, cone: 'vellani', ram: 'vellani', aria: 'vellani', snorkel: 'deepcut', trumpets: 'backyard' };
const BODIES = { teardrop: OWN, needle: 'vellani', remora: 'vellani', tub: 'deepcut', turret: 'garrison', bucket: 'backyard' };
const TANKS = { jerry: 'backyard' };

/**
 * The looks of a spec's pieces. maker: one maker's look for all of it, whatever the parts (for showing a look off).
 * A kitbashed pod (spec.kit) has its own pieces, and may have different ones on each engine: see engineLooks.
 * A legendary pod is dressed by legendBodies.js instead: null.
 */
export function looksOf(spec, maker = null) {
  if (spec.body) return null;
  if (!maker && spec.kit) return KITBASHES[spec.kit];
  const parts = spec.parts, screen = parts.intakes === 'screen';
  if (maker) return { body: maker, intake: maker, tank: maker, detail: maker, screen };
  const engine = PARTS.engines[parts.engines].maker;
  const pick = (/** @type {Record<string, string>} */ map, /** @type {string} */ part) => {
    const look = map[part] ?? OWN;
    return look === OWN ? engine : look;
  };
  const plain = (/** @type {string} */ look) => (look === 'stock' ? null : look);
  return { body: plain(pick(BODIES, parts.cockpit)), intake: plain(pick(INTAKES, parts.intakes)), tank: pick(TANKS, parts.tank), detail: engine, screen };
}

/** What goes on one engine: side -1 for the left one, 1 for the right. */
export const engineLooks = (looks, side) => (!looks?.engines ? looks : Array.isArray(looks.engines) ? looks.engines[side < 0 ? 0 : 1] : looks.engines);
