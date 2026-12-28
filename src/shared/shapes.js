/**
 * What a machine is to the air, and what its hull weighs, worked out from what it is built of: nobody types in how
 * slippery or how heavy a frame is. The pieces are the ones it is drawn with (makerLooks.js), their shapes are in
 * shapeCards.js and what they are made of is below. podBuild.js puts the answer in with what the parts do.
 *
 *   drag area   how big a flat plate would be as hard to push through the air: what the cockpit and both engines show
 *               the wind, some of what they drag behind them, and a little for their skin
 *   thick air   the bigger the drag area, the sooner a frame feels it (podBuild.js thickAirDrag)
 *   weight      the cockpit's skin, by what it is made of. The engines' weight is in their stats (parts.js)
 *
 * So a blocky machine is made quick with bigger engines and more fuel, or a sleeker cockpit, and not by calling it sleek.
 * Paint, pipes and whatever is bolted on for show don't count.
 */
import { BODIES, ENGINES, TANKS, LEGENDARY } from './shapeCards.js';
import { looksOf, engineLooks } from './makerLooks.js';
import { PARTS, BASE_PARTS, applyParts } from './parts.js';
import { rangeMetal } from './roadRange.js';

/** The engine the cards are for. A bigger one has a bigger everything. */
export const REFERENCE_ENGINE = { bodyRadius: 0.6, intakeRadius: 0.72, length: 5 };
/** How much air each square unit holds back: facing the wind, in the lee, and sliding past the skin. */
const FACE = 0.9, LEE = 0.35, SKIN = 0.006;
/** Engines swallow a good part of the air they meet and fill the hole behind them with exhaust, so only this much of their shape counts. */
const ENGINE_SHARE = 0.5;
/** Legendary machines whose cockpit is a chair on top of an engine: all of it counts as one. */
const ALL_ENGINE = ['candle'];
/** How fat a tank is, by spec.cockpit.tank. How they are drawn: client/engineDress.js. */
export const TANK_FAT = { small: 0.85, slim: 0.75, 'long range': 1.16 };

/** What a square unit of each material weighs, next to sheet steel. */
const WEIGHS = { iron: 1.7, plate: 1.4, steel: 1, aluminium: 0.65, glass: 0.6, wood: 0.5, carbon: 0.4, linen: 0.2 };
/** What each cockpit is made of. */
const MADE_OF = {
  iron: ['roller', 'bell'],
  plate: ['garrison', 'casemate', 'deepcut', 'dumper', 'submarine', 'kettle'],
  steel: ['scout', 'lorry', 'skip', 'backyard', 'pickup', 'combine', 'wheelhouse', 'towncar', 'zephyr', 'bathtub', 'weekender'],
  aluminium: ['plain', 'caravan', 'hovercraft', 'chopper', 'airliner', 'trainer', 'coach', 'record', 'capsule', 'probe', 'barchetta', 'mole', 'champion', 'dart', 'comet', 'candle', 'heron', 'meridian'],
  glass: ['lab', 'torus', 'gyro'],
  wood: ['milkfloat', 'lifeboat', 'launch'],
  carbon: ['vellani', 'needle', 'halo', 'citadel', 'manta', 'nightglass', 'stiletto', 'halberd', 'trapeze', 'swallow', 'swordfish', 'skimmer', 'corebit', 'sidecar', 'lantern', 'concours'],
  linen: ['dragonfly', 'boxkite'],
};
const MATERIAL = { ...Object.fromEntries(Object.entries(MADE_OF).flatMap(([material, bodies]) => bodies.map((body) => [body, material]))), ...rangeMetal() };

const plate = (/** @type {number[]} */ [face, lee]) => FACE * face + LEE * lee;

/** One engine's drag area. */
function engineArea({ bodyRadius, intakeRadius, length }, tank, looks) {
  const { intake = null, fat = 1, slim = false } = looks ?? {}, r = REFERENCE_ENGINE;
  const size = (bodyRadius * fat * (slim ? bodyRadius * fat * r.intakeRadius / r.bodyRadius : intakeRadius * fat)) / (r.bodyRadius * r.intakeRadius);
  const slung = looks ? plate(TANKS[looks.tank]) * (TANK_FAT[tank] ?? 1) ** 2 : 0;
  return ENGINE_SHARE * size * (plate(ENGINES[intake ?? 'plain']) + slung) + SKIN * 2 * Math.PI * bodyRadius * fat * length;
}

/** A machine's drag area, in square units: { cockpit, engines: [left, right], total }. */
export function dragArea(spec) {
  const { engine, cockpit: { tank }, body } = spec, looks = looksOf(spec);
  const own = body ? LEGENDARY[body] : null, [face, lee, skin] = own ?? BODIES[looks.body ?? 'plain'];
  const engines = [-1, 1].map((side) => (own ? ENGINE_SHARE * plate(own.slice(3)) + SKIN * 2 * Math.PI * engine.bodyRadius * engine.length : engineArea(engine, tank, engineLooks(looks, side))));
  const cockpit = plate([face, lee]) * (ALL_ENGINE.includes(body) ? ENGINE_SHARE : 1) + SKIN * skin;
  return { cockpit, engines, total: cockpit + engines[0] + engines[1] };
}

/** What a machine's cockpit weighs: its skin times what that is made of. */
export function hullWeight(spec) {
  const body = spec.body ?? looksOf(spec).body ?? 'plain';
  return (spec.body ? LEGENDARY[body] : BODIES[body])[2] * WEIGHS[MATERIAL[body]];
}

/**
 * How much shape is worth, as changes to the build multipliers (podBuild.js). A frame with twice the drag area of another
 * is in air as thick at 2 ** -SLIP of its speed, and has DRAG * ln 2 more drag at any speed. One whose cockpit weighs twice
 * as much is MASS * ln 2 heavier, engines and all.
 */
const SLIP = 0.115, DRAG = 0.025, MASS = 0.035;

/** The stock frame, which everything is measured against. */
let stock = null;
const measured = (spec) => ({ area: dragArea(spec).total, weight: hullWeight(spec) });

/** What a machine's shape does to its build: { drag, slip, mass }, added to the multipliers like a part's stats. */
export function shapeStats(spec) {
  if (!spec) return { drag: 0, slip: 0, mass: 0 };
  stock ??= measured(applyParts({ parts: { ...BASE_PARTS } }));
  const { area, weight } = measured(spec.engine ? spec : applyParts({ ...spec }));
  const bigger = Math.log(area / stock.area), heavier = Math.log(weight / stock.weight);
  return { drag: DRAG * bigger, slip: Math.exp(-SLIP * bigger) - 1, mass: MASS * heavier };
}

/**
 * A part's stats with what its shape does on an otherwise stock frame, for its card. A cockpit's are as above. An engine,
 * an intake or a tank has its size to the air, next to the stock frame's: { bulk }, a signed fraction. What that costs
 * goes by the rest of the machine.
 */
export function withShape(slot, id, stats) {
  if (!['hull', 'engines', 'intakes', 'tank'].includes(slot) || !Object.hasOwn(PARTS[slot], id) || id === 'legend') return stats;
  const spec = applyParts({ parts: { ...BASE_PARTS, [slot]: id } }), shape = shapeStats(spec), out = { ...stats };
  if (slot !== 'hull') return { ...out, bulk: dragArea(spec).total / stock.area - 1 };
  for (const [key, v] of Object.entries(shape)) out[key] = (out[key] ?? 0) + v;
  return out;
}
