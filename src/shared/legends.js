/**
 * The legendary pods: one of each in the world, never for sale. Beat one in its challenge race and it is yours
 * (the Meridian is the Grand Championship's prize instead). Until then they turn up now and then as guests in
 * ordinary career races (racers.js legendDriver). Data only.
 *
 *   sort        'extreme' (great at one thing, hopeless at the rest) or 'serious'
 *   says        its story, for the hangar
 *   parts       what it comes with, by slot. The slots in LEGEND_SLOTS are yours to change; the rest are part of the pod
 *   countsAs    parts it passes for where a championship asks for one of a few (entry.js), by slot
 *   stats       what the pod itself adds to the build multipliers (podBuild.js), like a part's
 *   look        model fields that go over the ones its parts give (parts.js applyParts); client/legendBodies.js builds the rest
 *   livery      its paint, which nobody may touch
 *   challenge   { track, fee }: where it will race you, just the two of you, and what a try costs
 *   guest       the tracks it turns up on as a guest
 *   drive       how its pilot drives (AI_DRIVERS in config.js)
 *
 * On a spec, body is the id of the legendary pod it is. Imports nothing, so parts.js can use it.
 */

/** The slots you can change on a legendary pod: the engine and its compressor, the cooler and the tank. */
export const LEGEND_SLOTS = ['engines', 'compressor', 'flaps', 'tank'];

/** @type {Record<string, any>} */
export const LEGENDS = {
  candle: {
    name: 'The Long Candle', sort: 'extreme', pilot: 'Wick Tolliver',
    says: 'A rocket with a chair on it. Nothing has ever been quicker in a straight line. It hates bends, and a full tank lasts it about a minute.',
    parts: { hull: 'legend', engines: 'strada', compressor: 'high', intakes: 'ram', nozzle: 'longburn', flaps: 'shutters', airBrakes: 'none', fins: 'none', tank: 'long' },
    stats: { thrust: 0.24, ram: 0.1, drag: -0.08, fuel: 3.5, turn: -0.5, grip: 0.05, reverse: -0.4, damping: 0.6, toughness: 0.07, mass: -0.04, cockpitDamage: 1.495, bulk: -0.3 },
    look: { engine: { length: 5.4, bodyRadius: 0.38, intakeRadius: 0.42, bulge: 0.05, spacing: 1.45 }, cockpit: { shape: 'needle', length: 9.4, width: 0.95, distance: 3.4 }, links: { tether: 'struts', coupling: 'none' } },
    livery: { base: '#e9e2d0', accent: '#c8281e', trim: '#1c1814', pattern: 'checker', number: 1, font: 'race', metal: 0.3, wear: 0.35 },
    challenge: { track: 'canyon-dash', fee: 800 }, guest: ['salt-dash', 'salt-mile'],
    drive: { pace: 1, rough: 0.1 },
  },
  kettle: {
    name: 'The Kettle', sort: 'extreme', pilot: 'Mother Brannigan',
    says: 'Runs on steam, coal and spite. It weighs as much as three frames and it does not go round things.',
    parts: { hull: 'legend', engines: 'haulmaster', compressor: 'low', intakes: 'snorkel', nozzle: 'plain', flaps: 'louvres', airBrakes: 'clamshell', fins: 'none', tank: 'long' }, countsAs: { hull: 'digger' },
    stats: { mass: 0.64, thrust: 0.24, toughness: 0.75, shove: 1.5, heat: -0.3, rough: -0.4, engineDamage: 0.45, cockpitDamage: 0.27625, spool: -0.15, grip: 0.17, turn: 0.43, drag: 0.03, damping: 0.04, bulk: 0.4 },
    look: { engine: { length: 4.2, bodyRadius: 0.72, bulge: 0.02, spacing: 2.3 }, cockpit: { shape: 'tub', length: 6, width: 1.15, distance: 7.2, slabs: true }, links: { tether: 'struts', coupling: 'bar' } },
    livery: { base: '#22282a', accent: '#b0762c', trim: '#7e1d14', pattern: 'plain', number: 8, font: 'stencil', metal: 0.55, wear: 0.6 },
    challenge: { track: 'leapfrog', fee: 300 }, guest: ['leapfrog', 'rockfall', 'badlands'],
    drive: { pace: 1, rough: 0.8 },
  },
  bathtub: {
    name: 'Bath Night', sort: 'extreme', pilot: 'Percival Suds',
    says: 'A cast iron bath behind two borrowed airliner engines. It weighs nothing, turns on a coin and has been dry since the first corner.',
    parts: { hull: 'legend', engines: 'circuito', compressor: 'stock', intakes: 'scoop', nozzle: 'snap', flaps: 'thermostat', airBrakes: 'petals', fins: 'swept', tank: 'small' },
    stats: { mass: -0.28, turn: 0.38, damping: -0.05, thrust: 0.14, ram: -0.12, drag: 0.08, toughness: -0.22, grip: 0.3, turnDrag: -0.3, spool: 0.15, cockpitDamage: 1.3, bulk: 0.2 },
    look: { engine: { length: 3.4, bodyRadius: 0.86, intakeRadius: 1.0, bulge: 0.03, spacing: 2.1 }, cockpit: { shape: 'tub', length: 3.3, width: 1.0, distance: 6.4 }, links: { tether: 'cables', coupling: 'none' } },
    livery: { base: '#7fc4cf', accent: '#ffffff', trim: '#e0a92e', pattern: 'stripes', number: 40, font: 'race', metal: 0.35, wear: 0.1 },
    challenge: { track: 'foundry', fee: 400 }, guest: ['foundry', 'desert', 'rockfall'],
    drive: { pace: 1, rough: 0.2 },
  },
  heron: {
    name: 'White Heron', sort: 'serious', pilot: 'Aurelie Fontaine',
    says: 'Drawn by the Vellani brothers the year before they stopped speaking. They built one, and each says the wings were his idea.',
    parts: { hull: 'legend', engines: 'strada', compressor: 'stock', intakes: 'aria', nozzle: 'longburn', flaps: 'gills', airBrakes: 'petals', fins: 'blades', tank: 'standard' },
    stats: { drag: -0.08, ram: 0.03, grip: 0.12, draft: 0.2, air: 1, mass: -0.07, cockpitDamage: 1.495, toughness: -0.08, bulk: -0.35 },
    look: { engine: { length: 6.8, bodyRadius: 0.5, bulge: 0.04, spacing: 2.2 }, cockpit: { shape: 'needle', length: 5.2, width: 0.72, distance: 7.6 } },
    livery: { base: '#f4f1e8', accent: '#c9a24a', trim: '#1f3550', pattern: 'plain', number: 11, font: 'race', metal: 0.5, wear: 0 },
    challenge: { track: 'mirror', fee: 1500 }, guest: ['mirror', 'flats', 'mesa'],
    drive: { pace: 1.01, rough: 0 },
  },
  nightglass: {
    name: 'Nightglass', sort: 'serious', pilot: 'Nobody knows',
    says: 'Four engines, no badge and no lights. It comes to the canyon after dark, wins, and is gone before anybody has found a torch.',
    parts: { hull: 'legend', engines: 'circuito', compressor: 'high', intakes: 'cone', nozzle: 'cooled', flaps: 'shutters', airBrakes: 'petals', fins: 'delta', tank: 'standard' },
    stats: { thrust: 0.09, heat: -0.15, grip: 0.08, turn: 0.14, wake: -0.6, stall: -0.3, mass: -0.03, drag: -0.03, cockpitDamage: 1.15, damping: -0.1, toughness: -0.04, bulk: -0.2 },
    look: { engine: { length: 5.2, bodyRadius: 0.42, intakeRadius: 0.44, bulge: 0.02, spacing: 1.9 }, cockpit: { shape: 'needle', length: 4.6, width: 0.95, distance: 6.6 }, links: { tether: 'cables', coupling: 'none' } },
    livery: { base: '#0d0f14', accent: '#2b3444', trim: '#6fe0d2', pattern: 'plain', number: 0, font: 'stencil', metal: 0.85, wear: 0 },
    challenge: { track: 'desert', fee: 2000 }, guest: ['foundry', 'desert', 'rockfall', 'canyon-dash'],
    drive: { pace: 1.01, rough: 0 },
  },
  meridian: {
    name: 'The Meridian', sort: 'serious', pilot: 'The Curator',
    says: 'The Old Dominion built it to open its last Grand Championship, and lost. It has been waiting for a champion ever since.',
    parts: { hull: 'legend', engines: 'strada', compressor: 'high', intakes: 'aria', nozzle: 'cooled', flaps: 'shutters', airBrakes: 'slab', fins: 'blades', tank: 'long' },
    stats: { thrust: 0.07, drag: -0.03, grip: 0.12, redLine: 0.05, heat: -0.1, wear: -0.3, toughness: 0.1, turn: 0.05, bulk: -0.25 },
    look: { engine: { length: 5.6, bodyRadius: 0.56, bulge: 0.05, spacing: 2.6 }, cockpit: { shape: 'teardrop', length: 4.8, width: 0.9, distance: 7.6 } },
    livery: { base: '#12372f', accent: '#cfa14a', trim: '#f0e2bd', pattern: 'stripes', number: 60, font: 'race', metal: 0.6, wear: 0.05 },
    challenge: null, guest: ['desert', 'mesa', 'smelter', 'basin'],
    drive: { pace: 1.02, rough: 0 },
  },
};

/** The legendary pod with this id, or null. */
export const legendDef = (id) => (typeof id === 'string' && Object.hasOwn(LEGENDS, id) ? LEGENDS[id] : null);
/** Is this slot part of the pod itself, there for good? body: a spec's, or null for an ordinary pod. */
export const isBodySlot = (body, slot) => !!legendDef(body) && !LEGEND_SLOTS.includes(slot);
