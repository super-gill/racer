/**
 * The events a road machine opens. They stand outside the season: they pay, but score no ranking points and give no title,
 * and each is held once a season, whenever you like (season.js enterSpecial). Data only, so another machine's events are
 * more entries here:
 *
 *   id, name, blurb  what the season board shows. id is also what the career save records
 *   opens      the models (roadMachines.js) that open it: having one is enough, on the stands or not
 *   rule       what may enter it (entry.js): text says it, and a class, a model, or both
 *                class  a class of road machines: 'road' for one as it was sold, or the one its papers are for
 *                model  one model and no other, whatever has been done to it
 *   limit      the highest rating a machine may have there with its parts as new, or null. The league's own doesn't count
 *   tracks     raced in this order
 *   fee        to enter. win: what winning a race pays. prize: for finishing 1st, 2nd and 3rd at the end
 *   grid       the five machines you race, quickest first: { level, model, prep, parts, cond }. level: how well its pilot
 *              drives (ai.js). prep: the steps it has had, and parts: what isn't as its model is sold (roadMachines.js)
 *
 * The pilots are people with other jobs (PILOTS), and take turns in the machines from season to season.
 */
import { MODELS, STEPS } from './roadMachines.js';
import { sanitizeSpec } from './podPresets.js';
import { CREWS } from './crew.js';

const RACED = Object.keys(STEPS);
/** A Weekender with this many of the steps done, on these parts. */
const weekender = (level, steps, parts = {}, cond = 1) => ({ level, model: 'weekender', prep: RACED.slice(0, steps), parts, cond });
const ALL = RACED.length;

export const SPECIALS = [
  { id: 'sunday-cup', name: 'Sunday Cup', blurb: 'Two races for road machines, home before lunch. Come as you are, with the rugs in.',
    opens: ['weekender'], rule: { class: 'road', text: 'A road machine exactly as it was sold.' }, limit: null,
    tracks: ['mirror', 'crossroads'], fee: 0, win: 120, prize: [200, 100, 50],
    grid: [weekender('hard', 0, {}, 0.95), weekender('pro', 0, {}, 0.92), weekender('normal', 0, {}, 0.92), weekender('normal', 0, {}, 0.86), weekender('club', 0, {}, 0.8)] },
  { id: 'weekender-cup', name: 'Weekender Cup', blurb: 'Weekenders and nothing else. Strip it, tune it, rebuild it: whatever gets you to the limit and no further.',
    opens: ['weekender'], rule: { model: 'weekender', text: 'Weekenders only, road or race.' }, limit: 505,
    tracks: ['crossroads', 'desert', 'mirror'], fee: 60, win: 240, prize: [450, 225, 110],
    grid: [weekender('hard', 2, { engines: 'kestrel' }), weekender('pro', 0, { engines: 'straight8', intakes: 'grille', fins: 'faired' }), weekender('pro', 1, { engines: 'kestrel', fins: 'faired' }),
      weekender('normal', ALL, { intakes: 'grille' }), weekender('normal', 1, { engines: 'kestrel' })] },
  { id: 'gt-trophy', name: 'GT Trophy', blurb: 'Grand touring, by the book. Three proper Grounds for machines with proper papers.',
    opens: ['weekender'], rule: { class: 'gt', text: 'Stewards\' papers for GT.' }, limit: 540,
    tracks: ['flats', 'foundry', 'smelter'], fee: 150, win: 400, prize: [900, 450, 225],
    grid: [weekender('hard', ALL, { engines: 'straight8', intakes: 'grille' }), weekender('hard', ALL, { engines: 'kestrel', compressor: 'roots', nozzle: 'twin' }), weekender('hard', ALL, { engines: 'straight8', fins: 'faired', compressor: 'matched' }),
      weekender('pro', ALL, { engines: 'straight8', nozzle: 'twin' }), weekender('pro', ALL, { engines: 'straight8' })] },
];

/** The event with this id, or null. */
export const specialDef = (id) => SPECIALS.find((e) => e.id === id) ?? null;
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

/** The five you race in an event, as race.js takes them: the season says which pilot has which machine. */
export function specialField({ grid }, season) {
  return grid.map((entry, i) => {
    const pilot = PILOTS[(i * 3 + season) % PILOTS.length], { name, racer } = MODELS[entry.model];
    return { ...pilot, pod: entry.prep.some((step) => STEPS[step].body) ? racer : name, level: entry.level, spec: gridSpec(entry, pilot.paint), crew: CREWS[0].id };
  });
}
