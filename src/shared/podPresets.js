/**
 * Pod specs and presets. A pod is described entirely by a spec object: its parts (parts.js), two
 * trims, how far its cooler is eased off and its livery. The model fields (engine, fins, cockpit, links)
 * are worked out from the parts by applyParts, so they always match what is fitted.
 * Data only, so the host can use it too (a player's chosen pod in the lobby). Units match the game:
 * 1 unit is roughly 1 metre.
 */
import { KITS } from './kitbash.js';
import { cleanRecipe } from './kitPieces.js';
import { SLOT_KEYS, PARTS, BASE_PARTS, TRIMS, TRIM_RANGE, ROLL_MAX, COND_MIN, applyParts, legacyParts, hullFor, splitWater } from './parts.js';
import { PIECE_KINDS, cleanTuning } from './engineBuild.js';
import { BRANDS, cleanAds } from './brands.js';
import { legendDef, isBodySlot } from './legends.js';
import { cleanPrep } from './roadMachines.js';

/** Presets as parts, rolls (for Backyard parts), trims, cooler setting and livery. Expanded into full specs below. */
const PRESET_BUILDS = {
  'Redline Special': {
    parts: { hull: 'redline', engines: 'kestrel', compressor: 'stock', intakes: 'bellmouth', nozzle: 'standard', flaps: 'thermostat', airBrakes: 'petals', fins: 'swept', tank: 'standard' },
    livery: { base: '#b8261c', accent: '#f2e6d0', trim: '#1a1410', pattern: 'flames', number: 7, font: 'race', metal: 0.45, wear: 0.2 },
  },
  'Desert Surplus': {
    parts: { hull: 'turret', engines: 'warden', compressor: 'stock', intakes: 'bellmouth', nozzle: 'plain', flaps: 'louvres', airBrakes: 'slab', fins: 'quad', tank: 'long' },
    livery: { base: '#5d5a3a', accent: '#d8cfa8', trim: '#2a2a20', pattern: 'plain', number: 42, font: 'stencil', metal: 0.2, wear: 0.7 },
  },
  'Bluebird': {
    parts: { hull: 'teardrop', engines: 'strada', compressor: 'stock', intakes: 'bellmouth', nozzle: 'longburn', flaps: 'thermostat', airBrakes: 'petals', fins: 'delta', tank: 'standard' },
    livery: { base: '#3d7fc1', accent: '#f4f1ea', trim: '#152238', pattern: 'stripes', number: 12, font: 'race', metal: 0.55, wear: 0.1 },
  },
  'Night Shift': {
    parts: { hull: 'tourer', engines: 'circuito', compressor: 'stock', intakes: 'bellmouth', nozzle: 'standard', flaps: 'thermostat', airBrakes: 'petals', fins: 'delta', tank: 'long' },
    trim: { fins: 0.05, rigging: 0.04 },
    livery: { base: '#1b1a1e', accent: '#d9a441', trim: '#5a4a2a', pattern: 'stripes', number: 9, font: 'race', metal: 0.6, wear: 0.15 },
  },
  'Rustbucket': {
    parts: { hull: 'tractor', engines: 'frankenjet', compressor: 'overboost', intakes: 'bellmouth', nozzle: 'stovepipe', flaps: 'rattle', airBrakes: 'doors', fins: 'scrap', tank: 'standard' },
    rolls: { engines: 4127, compressor: 911, nozzle: 3306, flaps: 55, airBrakes: 777, fins: 1408, hull: 66 },
    livery: { base: '#8a4b2a', accent: '#c9b08a', trim: '#3a2a1e', pattern: 'split', number: 66, font: 'stencil', metal: 0.25, wear: 0.85 },
  },
  'Copperhead': {
    parts: { hull: 'bubble', engines: 'circuito', compressor: 'stock', intakes: 'bellmouth', nozzle: 'standard', flaps: 'shutters', airBrakes: 'none', fins: 'none', tank: 'standard' },
    trim: { fins: 0, rigging: -0.06 },
    livery: { base: '#a85a2c', accent: '#151210', trim: '#e8c27a', pattern: 'checker', number: 3, font: 'race', metal: 0.75, wear: 0.35 },
  },

  // Salvage-yard builds: military jet engines pulled off scrapped aircraft and hot-rodded by their crews.
  'Sharktooth': {
    parts: { hull: 'chopper', engines: 'warden', compressor: 'stock', intakes: 'bellmouth', nozzle: 'standard', flaps: 'bleed', airBrakes: 'petals', fins: 'swept', tank: 'standard' },
    trim: { fins: 0.1, rigging: 0 },
    livery: { base: '#7d8a80', accent: '#f1ede2', trim: '#8e1b16', pattern: 'sharkmouth', number: 23, font: 'stencil', metal: 0.3, wear: 0.45 },
  },
  'Cone Ranger': {
    parts: { hull: 'teardrop', engines: 'strada', compressor: 'high', intakes: 'cone', nozzle: 'longburn', flaps: 'thermostat', airBrakes: 'petals', fins: 'delta', tank: 'long' },
    livery: { base: '#b9bcc0', accent: '#c4241c', trim: '#22252a', pattern: 'stripes', number: 21, font: 'race', metal: 0.9, wear: 0.25 },
  },
  'Scrapjack': {
    parts: { hull: 'tractor', engines: 'frankenjet', compressor: 'low', intakes: 'screen', nozzle: 'plain', flaps: 'gills', airBrakes: 'doors', fins: 'quad', tank: 'standard' },
    rolls: { engines: 5150, airBrakes: 8086, hull: 2718 },
    livery: { base: '#5b6340', accent: '#8a7a52', trim: '#2e2a20', pattern: 'camo', number: 51, font: 'stencil', metal: 0.15, wear: 0.75 },
  },
  'Hazard Pay': {
    parts: { hull: 'digger', engines: 'haulmaster', compressor: 'high', intakes: 'screen', nozzle: 'cooled', flaps: 'spray', airBrakes: 'clamshell', fins: 'delta', tank: 'standard' },
    livery: { base: '#d9a21b', accent: '#1a1814', trim: '#efe4c4', pattern: 'hazard', number: 88, font: 'stencil', metal: 0.25, wear: 0.5 },
  },
  'Grey Ghost': {
    parts: { hull: 'teardrop', engines: 'strada', compressor: 'stock', intakes: 'cone', nozzle: 'longburn', flaps: 'gills', airBrakes: 'none', fins: 'swept', tank: 'standard' },
    livery: { base: '#8f969c', accent: '#6c737a', trim: '#4d5359', pattern: 'camo', number: 4, font: 'stencil', metal: 0.35, wear: 0.2 },
  },
  'Boneyard': {
    parts: { hull: 'tug', engines: 'haulmaster', compressor: 'stock', intakes: 'scoop', nozzle: 'plain', flaps: 'louvres', airBrakes: 'clamshell', fins: 'scrap', tank: 'long' },
    rolls: { fins: 4242 },
    livery: { base: '#9a6a46', accent: '#c9c2b0', trim: '#3b2f26', pattern: 'split', number: 0, font: 'stencil', metal: 0.4, wear: 1.0 },
  },
};

export const clone = (o) => JSON.parse(JSON.stringify(o));

/** The pod a player gets until they choose one in the Pod Workshop. */
export const DEFAULT_PLAYER_POD = 'Redline Special';

/**
 * The spec fields you set directly, with their label for the workshop and the values they may take
 * (the parts have their own list, SLOTS in parts.js). [group, path, label, type, options]:
 * range [min, max, step], color, select [choices], number [min, max].
 * @type {[group: string, path: string, label: string, type: string, options?: any[]][]}
 */
export const SPEC_SCHEMA = [
  ...TRIMS.map(([key, label]) => /** @type {[string, string, string, string, any[]]} */ (['Trim', `trim.${key}`, label, 'range', [-TRIM_RANGE, TRIM_RANGE, 0.01]])),
  ['Cooler', 'flaps.ease', 'Run cooler by', 'range', [0, 0.3, 0.05]],
  ['Livery', 'livery.base', 'Base colour', 'color'],
  ['Livery', 'livery.accent', 'Accent colour', 'color'],
  ['Livery', 'livery.trim', 'Trim colour', 'color'],
  ['Livery', 'livery.pattern', 'Pattern', 'select', ['plain', 'flames', 'stripes', 'checker', 'split', 'sharkmouth', 'camo', 'hazard']],
  ['Livery', 'livery.number', 'Racing number', 'number', [0, 99]],
  ['Livery', 'livery.font', 'Number style', 'select', ['race', 'stencil']],
  ['Livery', 'livery.metal', 'Metal finish', 'range', [0, 1, 0.05]],
  ['Livery', 'livery.wear', 'Wear and grime', 'range', [0, 1, 0.05]],
];

const DEFAULT_LIVERY = { base: '#b8261c', accent: '#f2e6d0', trim: '#1a1410', pattern: 'flames', number: 7, font: 'race', metal: 0.45, wear: 0.2 };

/**
 * A safe spec.build, the engine built from two pieces (engineBuild.js): { burner, turbine, set }, each piece
 * { part, roll? }. parts.engines is its burner's engine: if it isn't, another engine has been fitted since, and the
 * build is dropped (undefined).
 */
function sanitizeBuild(raw, engine, roll) {
  const piece = (kind) => {
    const { part, roll: seed } = raw?.[kind] ?? {};
    if (typeof part !== 'string' || !Object.hasOwn(PARTS.engines, part)) return null;
    return PARTS.engines[part].roll ? { part, roll: Number.isInteger(seed) ? Math.min(ROLL_MAX, Math.max(1, seed)) : 1 } : { part };
  };
  const burner = piece('burner'), turbine = piece('turbine');
  return burner && turbine && burner.part === engine && burner.roll === roll ? { burner, turbine, set: cleanTuning(raw.set) } : undefined;
}

/**
 * Returns a safe, complete spec: known parts (anything else falls back to the stock part), a roll
 * seed for every Backyard part, the condition of any used part (0.1 to 1), a built engine's pieces, numbers clamped to their
 * range, colours in #rrggbb form, and the model fields worked out from the parts. A spec saved before the parts catalogue (shape fields,
 * no parts) gets the nearest parts. A legendary pod (body, legends.js) keeps its own parts and paint. Used for saved pods and pods sent over the network.
 */
export function sanitizeSpec(input) {
  const saved = input?.parts && typeof input.parts === 'object' ? input.parts : legacyParts(input);
  const picked = splitWater(saved.hull ? saved : { ...saved, hull: hullFor(saved) });             // one from before hulls, or water kits
  const parts = {}, rolls = {}, cond = {}, legend = legendDef(input?.body);
  for (const slot of SLOT_KEYS) {
    parts[slot] = isBodySlot(input?.body, slot) ? legend.parts[slot] : Object.hasOwn(PARTS[slot], picked[slot]) ? picked[slot] : BASE_PARTS[slot];
    if (PARTS[slot][parts[slot]].roll) {
      const seed = input?.rolls?.[slot];
      rolls[slot] = Number.isInteger(seed) ? Math.min(ROLL_MAX, Math.max(1, seed)) : 1;
    }
    // Condition of a used part (garage pods only): kept only when below new.
    const c = input?.cond?.[slot];
    if (typeof c === 'number' && Number.isFinite(c) && c < 1) cond[slot] = Math.round(Math.max(COND_MIN, c) * 1000) / 1000;
  }
  const build = sanitizeBuild(input?.build, parts.engines, rolls.engines);
  if (build) for (const kind of PIECE_KINDS) {
    const c = input.cond?.[kind];
    if (typeof c === 'number' && Number.isFinite(c) && c < 1) cond[kind] = Math.round(Math.max(COND_MIN, c) * 1000) / 1000;
  }
  /** @type {any} */
  const out = { parts, rolls, cond, ...(legend ? { body: input.body } : {}), ...(build ? { build } : {}), trim: {}, engine: {}, fins: {}, cockpit: {}, links: {},
    flaps: { ease: 0 }, livery: { ...DEFAULT_LIVERY } };
  for (const [key] of TRIMS) out.trim[key] = 0;
  for (const [, path, , type, opts] of SPEC_SCHEMA) {
    const [group, field] = path.split('.');
    const value = input?.[group]?.[field];
    if (type === 'range' && typeof value === 'number' && Number.isFinite(value)) {
      out[group][field] = Math.round(Math.min(opts[1], Math.max(opts[0], value)) * 1000) / 1000;
    } else if (type === 'number' && Number.isInteger(value)) {
      out[group][field] = Math.min(opts[1], Math.max(opts[0], value));
    } else if (type === 'select' && opts.includes(value)) {
      out[group][field] = value;
    } else if (type === 'color' && typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)) {
      out[group][field] = value.toLowerCase();
    }
  }
  if (legend) { for (const [key] of TRIMS) out.trim[key] = 0; Object.assign(out.livery, legend.livery); }
  // Whose names are on it (brands.js): there only if there are any.
  const { brand, banner, ads } = input?.livery ?? {}, stickers = cleanAds(ads);
  if (typeof brand === 'string' && Object.hasOwn(BRANDS, brand)) Object.assign(out.livery, { brand }, banner === true ? { banner } : {});
  if (stickers.length) out.livery.ads = stickers;
  // Drawn as a kitbash: one of the list, by id, or put together from a recipe of its own (kitPieces.js).
  const kit = legend ? null : typeof input?.kit === 'string' ? (Object.hasOwn(KITS, input.kit) ? input.kit : null) : cleanRecipe(input?.kit);
  if (kit) out.kit = kit;
  // A road machine: what has been done to it since it was sold (roadMachines.js). Not there on one as it was sold.
  const prep = legend ? null : cleanPrep(parts.hull, input?.prep);
  if (prep?.length) out.prep = prep;
  return applyParts(out);
}

export const PRESETS = Object.fromEntries(Object.entries(PRESET_BUILDS).map(([name, build]) => [name, sanitizeSpec(build)]));

/** Base colour of a spec as a number, e.g. for minimap dots. */
export const specColor = (spec) => parseInt(spec.livery.base.slice(1), 16);

/** Key under which the player's chosen pod is saved in the browser (shared by game and workshop). */
export const MY_POD_STORAGE_KEY = 'pod-proto.my-pod.v1';

/**
 * Key for which pod the player races: a preset's name, or WORKSHOP_CHOICE for the pod saved from
 * the workshop. Picked on the title screen or in the LAN lobby; "Race this pod" sets it back to the workshop pod.
 */
export const POD_CHOICE_KEY = 'pod-proto.lobby-pod';
export const WORKSHOP_CHOICE = '__workshop';

/**
 * Turns a saved pod record ({ name, spec }) into a safe one. Falls back to the default pod.
 * The name is the preset it came from, or 'Custom'.
 */
export function sanitizeSavedPod(record) {
  const name = typeof record?.name === 'string' && record.name.trim() ? record.name.trim().slice(0, 24) : DEFAULT_PLAYER_POD;
  return { name, spec: sanitizeSpec(record?.spec ?? PRESETS[DEFAULT_PLAYER_POD]) };
}

