/**
 * Road machines: the everyday models, and the way from one of them to a racer. Data and rules, for any number of models:
 * a new one is an entry in MODELS, its hulls and engine in parts.js and its bodies in makerLooks.js.
 *
 * A model comes in two hulls: the one it is sold with, and its race bodywork. Everything else done to it is a list of
 * steps (STEPS), kept with the machine as spec.prep: the ids of the steps it has had, in order. The bodywork is a part in
 * the hull slot like any other, so what it weighs, how it meets the air and what it costs to mend are its own.
 *
 * What a class lets in is in CLASSES, for the entry rules (entry.js). What a step costs you and who does it is in
 * roadWork.js. No imports but the range, as parts.js reads this.
 */
import { rangeModels } from './roadRange.js';

/**
 * The steps, in the order they are done. A model lists the ones it can have, and what each costs.
 *   name, says  what it is, and what it is for
 *   gives, takes  what you get and what you give up, in words
 *   needs       the steps that come first
 *   stats       added to the build like a part's (parts.js)
 *   comfort     it takes the model's road trim out, and the weight of it
 *   body        it puts on the model's race bodywork, for good
 *   undo        what putting it back costs, as a share of its price. Without one there is no way back
 *   resale      what it adds to what the machine sells for, as a share of its price
 *   papers      the stewards look it over (inspection in roadWork.js), and it may race in the model's class
 */
export const STEPS = {
  strip: { name: 'Strip-down and cage', says: 'Seats, carpets, trim and soundproofing out. A racing cage in.',
    gives: 'Most of the weight off, and a stronger cabin', takes: 'Comfort, most of what it would sell for, and its place in the Sunday races until you put it back',
    needs: [], comfort: true, stats: { mass: 0.05, toughness: 0.06 }, undo: 1, resale: -0.6 },
  shell: { name: 'Race bodywork', says: 'Every panel replaced with the same shape in carbon, smoothed and sealed.',
    gives: 'Lighter still, sleeker, and a wing and a floor that hold it in the bends', takes: 'Toughness and cheap repairs. There is no way back to the road from here',
    needs: ['strip'], body: true, stats: { mass: -0.04, turn: 0.06, grip: 0.1, damping: 0.02 } },
  systems: { name: 'Racing systems', says: 'Racing cooling, brakes, tethers and controls.',
    gives: 'Runs cooler, answers quicker, stops harder and settles sooner', takes: 'Some fuel, and engines that wear faster past the red line',
    needs: ['strip', 'shell'], stats: { cooling: 0.1, spool: 0.1, airBrake: 0.2, damping: 0.03, turn: 0.04, grip: 0.05, fuel: 0.03, wear: 0.25 }, resale: 0.5 },
  papers: { name: 'Stewards\' papers', says: 'The stewards measure it, stamp it and give it a number.',
    gives: 'Its place in the class', takes: 'The fee', needs: ['strip', 'shell', 'systems'], papers: true, resale: 0.5 },
};

/**
 * The models, cheapest first.
 *   name, maker, says  what the showroom card says
 *   hulls     [as sold, race bodywork]: ids in parts.js, which nobody sells on their own. Only the first, if it races in its own shell
 *   parts     what else it is sold with. In any other part it isn't the machine the showroom sold
 *   comfort   what its road trim weighs, as a part's mass is: 0.3 is 30% of a stock frame
 *   steps     what each step costs it: { step: credits }. The race bodywork costs what its hull does
 *   races     the class its papers are for
 *   racer     what the racing version is called
 *   livery    the colours it is sold in
 */
export const MODELS = {
  weekender: {
    name: 'Weekender', maker: 'luxury', racer: 'Weekender Concours', says: 'Four seats, a boot for a fortnight and a boat\'s worth of walnut. You will arrive early, and nobody will have noticed the journey.',
    hulls: ['weekender', 'concours'], comfort: 0.3, races: 'gt',
    parts: { engines: 'landau', compressor: 'stock', intakes: 'bellmouth', nozzle: 'standard', flaps: 'thermostat', airBrakes: 'petals', fins: 'swept', tank: 'standard', water: 'none' },
    steps: { strip: 500, shell: null, systems: 1100, papers: 400 },
    livery: { base: '#1f3a34', accent: '#d8b45a', trim: '#c9963a', pattern: 'plain', number: 1, font: 'race', metal: 0.6, wear: 0.05 },
  },
  // The rest come from a short description each (roadRange.js).
  ...rangeModels(),
};

/** 'a Regular', 'an Errand'. */
export const aModel = (id) => `${/^[AEIOU]/.test(MODELS[id].name) ? 'an' : 'a'} ${MODELS[id].name}`;

/** The classes with a door of their own. entered: what gets a machine in, for the entry card. */
export const CLASSES = {
  road: { name: 'Road', entered: 'A road machine as it was sold, carpets and all' },
  touring: { name: 'Touring', entered: 'Stewards\' papers for Touring' },
  gt: { name: 'GT', entered: 'Stewards\' papers for GT' },
};

const byHull = new Map(Object.entries(MODELS).flatMap(([id, model]) => model.hulls.map((hull) => [hull, id])));
/** The model a hull is one of: its id, or null for a frame that was never a road machine. */
export const modelOf = (hull) => byHull.get(hull) ?? null;
/** Does a hull have its model's race bodywork? */
export const isRaceBody = (hull) => byHull.has(hull) && MODELS[byHull.get(hull)].hulls[1] === hull;

/** The steps that come before this one on a model: it can't need one it doesn't have. */
export const needsOf = (model, step) => STEPS[step].needs.filter((need) => Object.hasOwn(MODELS[model].steps, need));

/** A safe list of steps for a machine with this hull, in order: only its model's, none without what it needs, and the bodywork as the hull has it. Null if it isn't a road machine. */
export function cleanPrep(hull, raw) {
  const id = modelOf(hull);
  if (!id) return null;
  const has = new Set(Array.isArray(raw) ? raw : []), raced = isRaceBody(hull);
  for (const [step, { body, needs }] of Object.entries(STEPS)) if (body) { if (raced) [step, ...needs].forEach((s) => has.add(s)); else has.delete(step); }
  const done = [];
  for (const step of Object.keys(STEPS)) if (has.has(step) && Object.hasOwn(MODELS[id].steps, step) && needsOf(id, step).every((s) => done.includes(s))) done.push(step);
  return done;
}

/** The steps a spec has had. */
export const prepOf = (spec) => spec?.prep ?? [];

/** Has its road trim come out? */
export const isStripped = (spec) => prepOf(spec).some((step) => STEPS[step].comfort);

/** What its road trim and its steps do to a machine: a list of stats, like its parts'. */
export function prepStats(spec) {
  const id = modelOf(spec?.parts?.hull);
  if (!id) return [];
  return [...(isStripped(spec) ? [] : [{ mass: MODELS[id].comfort }]), ...prepOf(spec).flatMap((step) => STEPS[step].stats ?? [])];
}

/** The slots where a road machine isn't as it was sold. */
export const changedSlots = (spec) => Object.entries(MODELS[modelOf(spec.parts.hull)]?.parts ?? {}).filter(([slot, part]) => spec.parts[slot] !== part).map(([slot]) => slot);

/** The class a spec races in as it stands: 'road', the one its papers are for, or null for a machine that belongs to neither. */
export function classOf(spec) {
  const id = modelOf(spec.parts.hull), done = prepOf(spec);
  if (!id) return null;
  if (done.some((step) => STEPS[step].papers)) return MODELS[id].races;
  return done.length || changedSlots(spec).length ? null : 'road';
}
