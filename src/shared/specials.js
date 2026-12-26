/**
 * The events a road machine opens. They stand outside the season: they pay, but score no ranking points and give no title,
 * and each is held once a season, whenever you like (season.js enterSpecial). Data only, so another machine's events are
 * more entries here:
 *
 *   id, name, blurb  what the season board shows. id is also what the career save records
 *   who        what you need to be let in, in words, where it isn't one model
 *   opens      the models (roadMachines.js) that open it: having one is enough, on the stands or not
 *   rule       what may enter it (entry.js): text says it, and a class, a model, or both
 *                class  a class of road machines: 'road' for one as it was sold, or the one its papers are for
 *                model  one model and no other, whatever has been done to it
 *   limit      the highest rating a machine may have there with its parts as new, or null. The league's own doesn't count
 *   tracks     raced in this order
 *   fee        to enter. win: what winning a race pays. prize: for finishing 1st, 2nd and 3rd at the end
 *   grid       the five machines you race, quickest first: { level, model, prep, parts, cond }. level: how well its pilot
 *              drives (ai.js). prep: the steps it has had, and parts: what isn't as its model is sold (roadMachines.js).
 *              An event for more than one model has models instead, which take turns from season to season, and build: which
 *              of a model's racers (RACERS in roadCups.js) it is
 *
 * A machine from the range (roadRange.js) has its cup made for it: the limit and the rivals are worked out by
 * tools/new-machines.mjs and written down in roadCups.js, and what it pays goes by what the machine costs.
 *
 * The pilots are people with other jobs (PILOTS), and take turns in the machines from season to season.
 */
import { MODELS, STEPS, aModel } from './roadMachines.js';
import { RANGE } from './roadRange.js';
import { CUPS, RACERS } from './roadCups.js';
import { ratingAsNew } from './podBuild.js';
import { wholePrice } from './garage.js';
import { sanitizeSpec } from './podPresets.js';
import { CREWS } from './crew.js';

const ALL = Object.keys(STEPS);
/** The steps a model can have. */
const stepsOf = (model) => Object.keys(MODELS[model].steps);
/** A Weekender with this many of the steps done, on these parts. */
const weekender = (level, steps, parts = {}, cond = 1) => ({ level, model: 'weekender', prep: ALL.slice(0, steps), parts, cond });

/** The highest a machine as it was sold may rate in the Sunday Cup. The quicker ones have a Sunday of their own. */
const SUNDAY = 476;
/** What the class trophies let in. tools/new-machines.mjs builds each model's racers up to it. */
export const TROPHIES = { touring: 530, gt: 545 };

const everyone = Object.keys(MODELS).sort(), papersFor = (races) => everyone.filter((id) => MODELS[id].races === races);
const asSold = Object.fromEntries(everyone.map((id) => [id, ratingAsNew(gridSpec({ model: id, prep: [], parts: {} }))]));
const calm = everyone.filter((id) => asSold[id] <= SUNDAY), quick = everyone.filter((id) => asSold[id] > SUNDAY);
/** Five machines as they were sold, and nobody's best. */
const sundayGrid = (models) => [['hard', 0.95], ['pro', 0.92], ['normal', 0.92], ['normal', 0.86], ['club', 0.8]].map(([level, cond]) => ({ level, models, prep: [], parts: {}, cond }));
/** Five with papers, best first. */
const trophyGrid = (models) => [['hard', 0], ['hard', 0], ['hard', 1], ['pro', 1], ['pro', 2]].map(([level, build]) => ({ level, models, build }));

/** How well each of the five in a one-model cup flies, and how many of the steps their machine has had. */
export const CUP_GRID = /** @type {[string, number][]} */ ([['hard', 2], ['pro', 0], ['pro', 1], ['normal', ALL.length], ['normal', 1]]);
/** Where a class has its one-model cups: three of these, one after another. The tight and the short for touring. */
const CUP_TRACKS = { touring: ['crossroads', 'gully', 'desert', 'tailings', 'smelter', 'backdraft', 'foundry'], gt: ['flats', 'desert', 'crossroads', 'crustbreak', 'foundry', 'rattler', 'landslide'] };
const round10 = (v) => Math.round(v / 10) * 10;

/** The cup of a model from the range. */
function cupOf(id, i) {
  const { name, cup, races } = MODELS[id], tracks = CUP_TRACKS[races], { limit, grid } = CUPS[id], price = wholePrice(gridSpec({ model: id, prep: [], parts: {} }));
  return { id: `${id}-cup`, name: `${name} Cup`, blurb: cup ?? `${name}s and nothing else. Strip it, tune it, rebuild it: whatever gets you to the limit and no further.`,
    opens: [id], rule: { model: id, text: `The ${name} only, road or race.` }, limit, tracks: [0, 2, 4].map((k) => tracks[(i + k) % tracks.length]),
    fee: round10(price * 0.022), win: round10(price * 0.087), prize: [0.164, 0.082, 0.04].map((k) => round10(price * k)),
    grid: CUP_GRID.map(([level, steps], k) => ({ level, model: id, prep: stepsOf(id).slice(0, steps), parts: grid[k], cond: 1 })) };
}

export const SPECIALS = [
  { id: 'sunday-cup', name: 'Sunday Cup', blurb: 'Two races for road machines, home before lunch. Come as you are, with the carpets in.',
    who: 'an ordinary road machine', opens: calm, rule: { class: 'road', text: 'A road machine exactly as it was sold.' }, limit: SUNDAY,
    tracks: ['mirror', 'crossroads'], fee: 0, win: 120, prize: [200, 100, 50], grid: sundayGrid(calm) },
  { id: 'sunday-sport', name: 'Sunday Sport', blurb: 'The same Sunday, for the sort of road machine that came with a sales talk about bends.',
    who: 'a sporting road machine', opens: quick, rule: { class: 'road', text: 'A road machine exactly as it was sold.' }, limit: null,
    tracks: ['desert', 'crossroads'], fee: 30, win: 160, prize: [280, 140, 70], grid: sundayGrid(quick) },
  { id: 'weekender-cup', name: 'Weekender Cup', blurb: 'Weekenders and nothing else. Strip it, tune it, rebuild it: whatever gets you to the limit and no further.',
    opens: ['weekender'], rule: { model: 'weekender', text: 'Weekenders only, road or race.' }, limit: 510,
    tracks: ['crossroads', 'desert', 'mirror'], fee: 60, win: 240, prize: [450, 225, 110],
    grid: [weekender('hard', 2, { engines: 'kestrel' }), weekender('pro', 0, { engines: 'straight8', intakes: 'grille' }), weekender('pro', 1, { engines: 'kestrel', nozzle: 'trimmed' }),
      weekender('normal', ALL.length, { intakes: 'grille' }), weekender('normal', 1, { engines: 'kestrel' })] },
  ...Object.keys(RANGE).map(cupOf),
  { id: 'touring-trophy', name: 'Touring Trophy', blurb: 'Vans, hatchbacks and somebody\'s saloon, stripped to the metal and leaning on each other for three races.',
    who: 'a machine that can race in Touring', opens: papersFor('touring'), rule: { class: 'touring', text: 'Stewards\' papers for Touring.' }, limit: TROPHIES.touring,
    tracks: ['crossroads', 'smelter', 'foundry'], fee: 110, win: 300, prize: [680, 340, 170], grid: trophyGrid(papersFor('touring')) },
  { id: 'gt-trophy', name: 'GT Trophy', blurb: 'Grand touring, by the book. Three proper Grounds for machines with proper papers.',
    who: 'a machine that can race in GT', opens: papersFor('gt'), rule: { class: 'gt', text: 'Stewards\' papers for GT.' }, limit: TROPHIES.gt,
    tracks: ['flats', 'foundry', 'smelter'], fee: 150, win: 400, prize: [900, 450, 225], grid: trophyGrid(papersFor('gt')) },
];

/** The event with this id, or null. */
export const specialDef = (id) => SPECIALS.find((e) => e.id === id) ?? null;
/** What you need for an event, to follow 'You need'. */
export const keyTo = (/** @type {{ who?: string, opens: string[] }} */ { who, opens }) => who ?? aModel(opens[0]);
/** The events a model opens. */
export const openedBy = (model) => SPECIALS.filter((e) => e.opens.includes(model));

// name, what they do all week, number, base colour, accent colour, pattern, lane, pace, rough
/** @type {[string, string, number, string, string, string, number, number, number][]} */
const ROWS = [
  ['Hector Plumley', 'Undertaker', 60, '#17181c', '#c9ccd0', 'plain', 0, 1.0, 0],
  ['Dorothea Wicke', 'Runs the taxi rank', 61, '#d9a21b', '#17181c', 'checker', 3, 1.01, 0.2],
  ['Augustin Bell', 'Wedding hire', 62, '#f2ede2', '#d8b45a', 'plain', -3, 0.99, 0],
  ['Ottoline Crane', 'Magistrate', 63, '#5a1426', '#e9dcc0', 'stripes', 5, 1.0, 0],
  ['Barnaby Tull', 'Somebody\'s chauffeur', 65, '#2f4a6e', '#d9dde2', 'split', -5, 1.01, 0.1],
  ['Clement Ashby', 'Dentist', 66, '#8fa9a0', '#f4efe4', 'plain', 2, 1.0, 0],
  ['Mrs Vandermeer', 'Owns the hotel', 67, '#4a2d52', '#d8b45a', 'stripes', -2, 1.01, 0.3],
];
const PILOTS = ROWS.map(([name, job, number, base, accent, pattern, lane, pace, rough]) => (
  { id: name.toLowerCase().replaceAll(' ', '-'), name, job, number, paint: { base, accent, pattern, number }, lane, pace, rough, shortcut: 0.5 }));

/** A machine on a grid, as a spec. */
export function gridSpec({ model, prep, parts, cond = 1 }, paint = {}) {
  const { hulls, parts: sold, livery } = MODELS[model], on = { ...sold, ...parts, hull: hulls[prep.some((step) => STEPS[step].body) ? 1 : 0] };
  return sanitizeSpec({ parts: on, prep, livery: { ...livery, ...paint }, cond: Object.fromEntries(Object.keys(on).map((slot) => [slot, cond])) });
}

/** Which machine an entry is this season: { model, prep, parts, cond }. i: its place in the grid. */
function machineIn(entry, i, season) {
  if (!entry.models) return entry;
  const model = entry.models[(i + season) % entry.models.length];
  return entry.build === undefined ? { ...entry, model } : { ...entry, model, prep: stepsOf(model), parts: RACERS[model][entry.build] };
}

/** The five you race in an event, as race.js takes them: the season says which pilot has which machine. */
export function specialField({ grid }, season) {
  return grid.map((entry, i) => {
    const pilot = PILOTS[(i * 3 + season) % PILOTS.length], it = machineIn(entry, i, season), { name, racer } = MODELS[it.model];
    return { ...pilot, pod: it.prep.some((step) => STEPS[step].body || STEPS[step].papers) ? racer : name, level: entry.level, spec: gridSpec(it, pilot.paint), crew: CREWS[0].id };
  });
}
