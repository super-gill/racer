/**
 * The racers: everyone in the ranking of 60 apart from you. Data only.
 *
 * They are listed best first, the order they stand in when a career starts: twelve to a league, the last
 * eleven in the Yard League with you (season.js). Each has a pod of their own (KITS), on
 * parts that depend on their league and how good they are in it, driving quirks (see AI_DRIVERS in config.js) and a skill, which decides the races you don't see.
 */
import { PRESETS, sanitizeSpec } from './podPresets.js';
import { SLOT_KEYS, PARTS } from './parts.js';
import { BRANDS, adsFor } from './brands.js';
import { LEGENDS } from './legends.js';
import { KITBASHES, KITS as DRAWN, FORMULA, makerOfBody } from './kitbash.js';
import { rivalParts, RIVAL_SEED } from './rivalPods.js';

// name, number, base colour, accent colour, pattern, lane, pace, rough
/** @type {[string, number, string, string, string, number, number, number][]} */
const ROWS = [
  // Grand Circuit
  ['Oriane Solace',     1, '#101418', '#e8c25a', 'stripes',     0, 1.03, 0],
  ['Castor Vayle',      5, '#f2efe6', '#b01e28', 'stripes',    -4, 1.02, 0.1],
  ['Ilsabet Thorn',    11, '#2b1d3a', '#d9d2ec', 'flames',      5, 1.02, 0.2],
  ['Remy Quillon',     17, '#0f3b3a', '#f0b429', 'split',      -7, 1.01, 0],
  ['Maro Dessane',     28, '#c2452d', '#1a1410', 'checker',     3, 1.03, 0.4],
  ['Yulia Harrow',     33, '#e9e4d8', '#1f4e8c', 'stripes',     6, 1.01, 0],
  ['Bastien Okoro',     8, '#5a1020', '#f4d9a0', 'flames',     -2, 1.00, 0.3],
  ['Sefa Lindqvist',   71, '#8fd0d8', '#123040', 'plain',       4, 1.02, 0],
  ['Corvin Ashe',      13, '#202226', '#9aa3ab', 'camo',       -6, 1.00, 0.6],
  ['Nadira Voss',      19, '#d8662a', '#fff0d8', 'stripes',     1, 1.01, 0.1],
  ['Tavish Morrow',    64, '#1d3b22', '#e6dfae', 'split',       7, 1.00, 0.2],
  ['Emeric Stroud',    90, '#b8a04a', '#2a2018', 'flames',     -5, 1.01, 0.3],
  // Sector Tour
  ['Varrick Sol',      12, '#3d7fc1', '#f4f1ea', 'stripes',    -5, 0.98, 0],
  ['Pell Anwar',       24, '#432a63', '#f2c14e', 'checker',     2, 1.01, 0.1],
  ['Greta Holloway',   37, '#e0b020', '#161412', 'hazard',      5, 0.99, 0.5],
  ['Lucan Brix',       45, '#4d6a78', '#f1ede2', 'sharkmouth', -3, 1.00, 0.7],
  ['Zenna Corliss',    52, '#e4e6e8', '#e0458a', 'stripes',     0, 1.01, 0],
  ['Odo Marchetti',    16, '#8c1414', '#f0c040', 'flames',      6, 1.00, 0.2],
  ['Ishaan Drummond',  81, '#5a6f52', '#d8d2b0', 'camo',       -8, 0.99, 0.1],
  ['Kerensa Pike',     29, '#1f6f6a', '#f4e3c0', 'split',       3, 1.01, 0.3],
  ['Volker Hask',      40, '#3e3f35', '#c8b070', 'plain',      -6, 0.98, 0.8],
  ['Amity Roux',       58, '#d64f6a', '#fff4e6', 'flames',      4, 1.00, 0],
  ['Jory Blackwell',   77, '#c65a1a', '#f0e0c0', 'split',      -1, 0.98, 0.4],
  ['Tamsin Eld',       92, '#26384f', '#a8d0e8', 'plain',       7, 1.00, 0.1],
  // Homeworld Championship
  ['Mira Kade',         3, '#a85a2c', '#151210', 'checker',     4, 1.02, 0.5],
  ['Anselm Weir',      22, '#6e7f8a', '#e8e0d0', 'sharkmouth', -4, 0.99, 0.3],
  ['Bronte Achebe',    31, '#e07b1f', '#1c1712', 'stripes',     2, 1.00, 0.1],
  ['Caspian Rook',     47, '#2f3338', '#d94f30', 'stripes',    -7, 0.99, 0.2],
  ['Dagny Thorsen',    55, '#4f6f8f', '#e2e6ea', 'camo',        6, 0.98, 0.4],
  ['Elio Santare',     63, '#f0d060', '#1a3a5a', 'split',       0, 1.01, 0],
  ['Fenna Cray',       70, '#7a2f5f', '#f4d8e8', 'plain',       5, 0.99, 0.1],
  ['Gideon Marsh',     84, '#6a6a40', '#e6d8a0', 'camo',       -5, 0.98, 0.6],
  ['Hollis Venn',      96, '#202020', '#f2b21a', 'hazard',      3, 0.97, 0.5],
  ['Ines Calloway',    38, '#0f4a34', '#e8e0c0', 'flames',     -2, 1.00, 0],
  ['Jarrah Quist',     60, '#b0402a', '#f4ead8', 'sharkmouth',  7, 0.99, 0.7],
  ['Kasimir Dole',     73, '#48505a', '#80c0d0', 'checker',    -6, 0.98, 0.2],
  // Territory Series
  ['Dusk Oro',          9, '#1b1a1e', '#d9a441', 'stripes',     0, 0.95, 0],
  ['Lowri Penhallow',  26, '#5aa27a', '#f6f0dc', 'stripes',     4, 0.99, 0.1],
  ['Magnus Tyne',      34, '#7a5a3a', '#d8c8a0', 'split',      -7, 0.97, 0.5],
  ['Nell Farraday',    48, '#c03a50', '#fbe9d0', 'checker',     1, 0.99, 0],
  ['Osric Bane',       50, '#3a4a3a', '#e8d890', 'sharkmouth',  6, 0.98, 0.8],
  ['Petra Lunden',     61, '#8a8250', '#2a2a20', 'stripes',    -3, 0.97, 0.2],
  ['Quill Sabatier',   67, '#a8b8c0', '#305070', 'plain',       3, 0.98, 0],
  ['Roscoe Finch',     75, '#6b4a5a', '#e0c8a0', 'camo',       -5, 0.97, 0.4],
  ['Saskia Brandt',    82, '#d08a20', '#30343a', 'split',       5, 0.98, 0.3],
  ['Tobiah Crane',     87, '#9a9488', '#5a3020', 'stripes',    -1, 0.97, 0.1],
  ['Uma Reddick',      94, '#404a8a', '#f0c8a0', 'flames',      7, 0.99, 0.2],
  ['Wendel Stagg',     99, '#5a3a2a', '#f0a030', 'plain',      -8, 0.96, 0.6],
  // Yard League
  ['Juno Vex',         66, '#8a4b2a', '#c9b08a', 'split',       7, 1.00, 1],
  ['Hale Brannock',    42, '#5d5a3a', '#d8cfa8', 'plain',      -8, 0.96, 0.3],
  ['Ada Tallow',       14, '#b06a3a', '#3a2a20', 'stripes',     2, 0.98, 0.1],
  ['Birch Oleander',   20, '#4a6a4a', '#d0c090', 'camo',       -4, 0.97, 0],
  ['Clem Dusty',       27, '#a08050', '#402818', 'plain',       5, 0.96, 0.4],
  ['Dorrit Snape',     36, '#7a8a3a', '#e8e0b0', 'hazard',      0, 0.97, 0.2],
  ['Eustace Gammon',   44, '#9a4030', '#f0d0a0', 'hazard',     -6, 0.95, 0.7],
  ['Fitch Mallory',    53, '#4a5a6a', '#c0b080', 'split',       3, 0.96, 0.2],
  ['Ginny Rusk',       69, '#c87a4a', '#3a3a40', 'flames',     -2, 0.97, 0.5],
  ['Hob Tackett',      78, '#6a5040', '#a0a090', 'plain',       6, 0.95, 0.3],
  ['Posy Grindle',     85, '#d09090', '#503040', 'checker',    -7, 0.95, 0],
];

/**
 * Every racer's own pod, by number: one of a kind, bolted together from the kit (kitbash.js). Factory machines at the
 * top of the ranking, whatever was in the yard at the bottom. It is what they fly at home; in a league it is
 * too old for they fly another (machines.js). Its cockpit says which hull they race on, and its shape what parts they need
 * to be quick enough (rivalPods.js).
 */
/** @type {Record<number, string>} */
const KITS = {
  1: 'nocturne', 5: 'bluestreak', 11: 'duchess', 17: 'apex', 28: 'scorpion', 33: 'protocol', 8: 'claret', 71: 'splashdown', 13: 'eventide', 19: 'pathfinder', 64: 'greenback', 90: 'express',
  12: 'azzurra', 24: 'halcyon', 37: 'reentry', 45: 'hammerhead', 52: 'feather', 16: 'thunderer', 81: 'viper', 29: 'heirloom', 40: 'bunker', 58: 'soiree', 77: 'sputter', 92: 'leviathan',
  3: 'oddcouple', 22: 'jumbo', 31: 'steamroller', 47: 'wingman', 55: 'icebreaker', 63: 'sunliner', 70: 'nautilus', 84: 'convoy', 96: 'avalanche', 38: 'periscope', 60: 'bullshark', 73: 'surplusX',
  9: 'hotrod', 26: 'pinta', 34: 'reaper', 48: 'showman', 50: 'piranha', 61: 'mudskipper', 67: 'packet', 75: 'bulldog', 82: 'gravel', 87: 'bookmobile', 94: 'regatta', 99: 'homestead',
  66: 'mongrel', 42: 'lastPatrol', 14: 'fathom', 20: 'whirligig', 27: 'runaway', 36: 'steeplejack', 44: 'tugboat', 53: 'redeye', 69: 'thresher', 78: 'castaway', 85: 'posy',
};

export const RACERS = ROWS.map(([name, number, base, accent, pattern, lane, pace, rough], i) => ({
  id: name.toLowerCase().replace(/ /g, '-'), name, number, paint: { number, base, accent, pattern }, lane, pace, rough, shortcut: 0.5, kit: KITS[number], maker: makerOfBody(KITBASHES[KITS[number]].body),
  // One league apart is worth about 1; the rest is each racer's own, so the order is not quite the talent.
  skill: (ROWS.length - i) / 12 + ((number * 37) % 100) / 125 - 0.4,
}));

/** Works pods, which some championships give you: quick builds that still get home. Each is a preset with parts swapped. */
const works = (name, parts) => ({ ...PRESETS[name], parts: { ...PRESETS[name].parts, compressor: 'high', intakes: 'cone', nozzle: 'cooled', flaps: 'shutters',
  airBrakes: 'none', fins: 'none', tank: 'long', hull: 'teardrop', ...parts } });
export const WORKS_PODS = {
  'Works Kestrel': works('Redline Special', { engines: 'kestrel' }),
  'Works Warden': works('Sharktooth', { engines: 'warden', fins: 'swept' }),
  'Works Strada': works('Grey Ghost', { engines: 'strada' }),
  'Works Circuito': works('Night Shift', { engines: 'circuito' }),
};

/**
 * Who races in each league, bottom first: its front runners, the middle of the field and the back markers. level: how
 * well they drive (ai.js). rung: what their pods rate with new parts, a rung of their machine's ladder (rivalPods.js).
 * cond: the condition its parts are in (worst, best). water: for an event that is nothing but sprints they fit a
 * water injection kit (water.js), to the pod at this rung so that it stays under the league's limit.
 * The front runners are there to give a good driver in a pod at the league's rating limit a race; the back markers
 * are there for someone new to beat. A league's front runners would hold their own in the middle of the next league up.
 * Hard flies about as well as a good player, so a league with somebody better than that at the front could hardly be won. What climbs is
 * the rest of the field, and each racer's own pace. How often a good player wins in each: flyHarder (raceDay.js).
 * The top league has no limit, and its front runners fly about the best pod its prize money can build.
 */
const LEAGUE_FIELDS = /** @type {{ level: string, rung: number, cond: number[], water?: number }[][]} */ ([
  [{ level: 'hard', rung: 507, cond: [0.9, 0.95] }, { level: 'normal', rung: 497, cond: [0.77, 0.86] }, { level: 'club', rung: 472, cond: [0.66, 0.78] }],
  [{ level: 'hard', rung: 530, cond: [0.95, 0.99] }, { level: 'normal', rung: 507, cond: [0.92, 0.97] }, { level: 'normal', rung: 507, cond: [0.88, 0.95] }],
  [{ level: 'hard', rung: 550, cond: [1, 1], water: 530 }, { level: 'pro', rung: 540, cond: [0.95, 1] }, { level: 'normal', rung: 507, cond: [1, 1] }],
  [{ level: 'hard', rung: 570, cond: [1, 1] }, { level: 'pro', rung: 550, cond: [1, 1] }, { level: 'pro', rung: 530, cond: [1, 1] }],
  [{ level: 'hard', rung: 608, cond: [1, 1], water: 608 }, { level: 'hard', rung: 597, cond: [1, 1] }, { level: 'pro', rung: 585, cond: [1, 1] }],
]);
/**
 * The names on a racer's pod: more adverts the higher the league, and from the Homeworld Championship on some fly
 * for whoever makes their pod. In the top league everyone that can does, in full colours. Looks only.
 */
function rivalBranding({ number }, maker, league) {
  const signed = Object.hasOwn(BRANDS, maker) && (league === 4 || (league >= 2 && number % 3 === 0));
  return { ads: adsFor(number, league + 1), ...(signed ? { brand: maker, banner: league === 4 } : {}) };
}

/** How each maker's pods are finished, under their racer's own colours. Looks only. */
const FINISH = {
  garrison: { trim: '#14160f', font: 'stencil', metal: 0.3, wear: 0.6 }, vellani: { trim: '#152238', font: 'race', metal: 0.6, wear: 0.05 },
  deepcut: { trim: '#efe4c4', font: 'stencil', metal: 0.25, wear: 0.6 }, backyard: { trim: '#3b2f26', font: 'stencil', metal: 0.35, wear: 0.9 },
  lab: { trim: '#1d1f22', font: 'stencil', metal: 0.4, wear: 0 }, coach: { trim: '#c9963a', font: 'race', metal: 0.6, wear: 0.05 },
  shipyard: { trim: '#e8dfc8', font: 'stencil', metal: 0.3, wear: 0.7 }, boneyard: { trim: '#c9c2b0', font: 'stencil', metal: 0.6, wear: 0.6 },
};

/** The same for one machine: a formula frame has a finish of its own (kitbash.js). */
function finishOf(kit, maker) {
  if (!Object.hasOwn(FORMULA, kit)) return FINISH[maker];
  const { trim, font, metal, wear } = DRAWN[kit].livery;
  return { trim, font, metal, wear };
}

/** The three parts of a league's field, as racerPod counts them. */
export const FRONT = 0, MIDDLE = 1, BACK = 2;

/**
 * A racer's pod in a league (0 to 4) and part of its field, in their own paint. kit: the machine they fly there
 * (machines.js), and with it the hull; their own if left out.
 * sprints: the event is all sprints, so a front runner's pod may be set up for them.
 * Returns { name, spec, level }: the hull's name, and how well they drive there.
 */
export function racerPod(racer, league, part, sprints = false, kit = racer.kit) {
  const { level, rung, water, cond: [worst, best] } = LEAGUE_FIELDS[league][part];
  const wet = sprints && water, parts = rivalParts(kit, wet || rung), { maker } = PARTS.hull[parts.hull];
  if (wet) parts.compressor = 'methanol';
  const livery = { ...finishOf(kit, maker), ...racer.paint, ...rivalBranding(racer, maker, league) };
  const cond = worst + (best - worst) * ((racer.number * 61) % 100) / 100, each = (value) => Object.fromEntries(SLOT_KEYS.map((slot) => [slot, value]));
  return { name: PARTS.hull[parts.hull].name, level, spec: sanitizeSpec({ parts, livery, kit, rolls: each(RIVAL_SEED), cond: each(cond) }) };
}

/** A legendary pod (legends.js) on a grid, flat out. Goes by the pod's name, with its pilot's under it. guest: not one of the league. */
export function legendDriver(id) {
  const { name, pilot, parts, drive } = LEGENDS[id];
  return { id: `legend-${id}`, name, title: pilot, guest: true, pod: name, level: 'hard', lane: 0, shortcut: 0.5, ...drive, spec: sanitizeSpec({ parts, body: id }) };
}

const byId = new Map(RACERS.map((r) => [r.id, r]));
/** The racer with this id, or null (you, for one). */
export const racerDef = (id) => byId.get(id) ?? null;
