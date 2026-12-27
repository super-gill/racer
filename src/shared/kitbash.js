/**
 * Kitbashed pods: how a rival's pod is bolted together from the workshops' pieces. Data only. What a
 * pod does comes from its parts, and from what its pieces are to the air (shapes.js). A spec with kit: 'id' is drawn as
 * that pod (makerLooks.js).
 * One thing to know: a rival's hull is the one sold by whoever makes their kit's cockpit (makerOfBody, racers.js), so
 * another body can mean another hull.
 *
 *   body     the cockpit: a maker's own (client/makerBodies.js) or a kit one (client/kitBodies.js)
 *   paint    the cockpit's colour, if not the livery's base
 *   engines  one engine's pieces, or [left, right] if they don't match:
 *              intake, tank, detail   looks in client/engineDress.js and client/kitEngines.js. intake null: a plain one
 *              screen                 true for a debris screen over the intake
 *              paint, accent, pattern in place of the livery's: this engine came off something else
 *              fat                    how fat it is next to what its part says (0.8 to 1.2)
 *              slim                   true for a straight, narrow body, for a formula frame's cowl to go over
 *              bits                   what is bolted on, see client/kitBits.js
 *   bits     the same, on the cockpit
 */
import { rangeFamily } from './roadRange.js';
/** @type {Record<string, any>} */
export const KITBASHES = {
  /* ---------- Yard League ---------- */

  // A gun turret between a cow shed's fan and half an airliner.
  mongrel: {
    body: 'garrison', paint: '#6a6a48',
    engines: [
      { intake: 'barnfan', tank: 'haybarrel', detail: 'backyard', paint: '#8a4b2a', bits: [['stacks', [0.3, 20]], ['hen', [-0.35, 0], { turn: 200 }]] },
      { intake: 'turbofan', tank: 'droptank', detail: 'boneyard', paint: '#c9b08a', accent: '#2f5f8a', bits: [['tailfin', [-0.4, 30], { size: 0.8 }]] },
    ],
    bits: [['luggage', [-1.3, 0.42, 0], { size: 0.8 }]],
  },
  // Somebody's war is not over.
  lastPatrol: {
    body: 'scout',
    engines: [
      { intake: 'shutters', tank: 'cans', detail: 'garrison', bits: [['barrels', [0.35, 6]]] },
      { intake: 'garrison', tank: 'cans', detail: 'garrison', bits: [['sandbags', [0.5, 4]], ['aerials', [-0.1, 20], { color: '#c8321e' }]] },
    ],
    bits: [['aerials', [-1.25, 0.6, -0.6], { color: '#d8cfa8' }]],
  },
  // A diving bell a very long way from the sea.
  fathom: {
    body: 'bell',
    engines: { intake: 'cowls', tank: 'boiler', detail: 'shipyard', bits: [['funnel', [-0.05, 14], { size: 0.85, color: '#2a2320' }]] },
    bits: [['anchor', [-0.35, -0.55, 1.05], { lean: 90, both: true, size: 0.7 }]],
  },
  // Three helicopters and an army lorry.
  whirligig: {
    body: 'chopper',
    engines: [
      { intake: 'choppernose', tank: 'droptank', detail: 'boneyard', bits: [['tailfin', [-0.35, 24], { size: 0.85, color: '#c06a28' }]] },
      { intake: 'garrison', tank: 'cans', detail: 'garrison', paint: '#5d6244', bits: [['leg', [0.4, 100], { size: 0.8 }]] },
    ],
    bits: [['floats', [0, -1.15, 1.15], { both: true, size: 0.72, color: '#d0c090' }]],
  },
  // An ore tub that got away from its train.
  runaway: {
    body: 'skip', paint: '#c99a2a',
    engines: [
      { intake: 'cyclones', tank: 'bottles', detail: 'deepcut', paint: '#c99a2a', bits: [['lamps', [0.55, 62], { size: 0.8 }]] },
      { intake: 'barnfan', tank: 'bottles', detail: 'deepcut', paint: '#a08050', fat: 0.95, bits: [['ladder', [0.1, 20]], ['stacks', [0.85, -14], { size: 0.8 }]] },
    ],
  },
  // Lifts things. Mostly itself.
  steeplejack: {
    body: 'deepcut', paint: '#8f9a3a',
    engines: [
      { intake: 'deepcut', tank: 'deepcut', detail: 'deepcut', paint: '#8f9a3a', bits: [['jib', [0.55, 8]]] },
      { intake: 'cowls', tank: 'boiler', detail: 'shipyard', paint: '#4a4a3a', bits: [['tyre', [0.2, 88]], ['tyre', [-0.55, 88], { color: '#8a4b2a' }]] },
    ],
    bits: [['bucket', [1.95, -0.35, 0]]],
  },
  // A tug.
  tugboat: {
    body: 'wheelhouse',
    engines: [
      { intake: 'deepcut', tank: 'boiler', detail: 'shipyard', bits: [['anchor', [0.25, 70], { size: 0.9 }]] },
      { intake: 'cowls', tank: 'boiler', detail: 'shipyard', paint: '#26201e', bits: [['funnel', [-0.1, 8], { color: '#9a4030' }], ['tyre', [0.3, 88]]] },
    ],
  },
  // First class, one seat, no toilet.
  redeye: {
    body: 'airliner',
    engines: [
      { intake: 'turbofan', tank: 'droptank', detail: 'boneyard', bits: [['tailfin', [-0.3, 0]]] },
      { intake: 'turbofan', tank: 'droptank', detail: 'boneyard', paint: '#b06a3a', bits: [['leg', [0.3, 96], { size: 0.85 }]] },
    ],
    bits: [['tailfin', [-0.8, 1.05, 0], { size: 0.75 }]],
  },
  // Harvest festival.
  thresher: {
    body: 'backyard',
    engines: [
      { intake: 'barnfan', tank: 'haybarrel', detail: 'backyard', bits: [['stacks', [0.5, 0], { size: 1.15 }]] },
      { intake: 'backyard', tank: 'backyard', detail: 'backyard', paint: '#4d6b38', bits: [['roll', [-0.3, 30], { color: '#7a7a52' }]] },
    ],
    bits: [['hen', [-1.18, 1.42, 0.25], { turn: 20 }], ['horn', [0.1, 1.36, -0.3]]],
  },
  // Women and children first, then Hob.
  castaway: {
    body: 'lifeboat', paint: '#d8642a',
    engines: [
      { intake: 'cowls', tank: 'boiler', detail: 'shipyard', paint: '#6a5040', bits: [['roll', [0.1, 24], { color: '#5f6a4a' }]] },
      { intake: 'choppernose', tank: 'cans', detail: 'boneyard', paint: '#8f9a8a', bits: [['horn', [0.35, 10], { size: 1.3, color: '#c8321e' }], ['tyre', [-0.3, 88]]] },
    ],
  },
  // Her uncle's truck, her paint.
  posy: {
    body: 'pickup',
    engines: [
      { intake: 'backyard', tank: 'haybarrel', detail: 'backyard', bits: [['luggage', [0.05, 4], { size: 0.85, color: '#503040' }]] },
      { intake: 'cyclones', tank: 'bottles', detail: 'backyard', bits: [['ladder', [-0.2, 30], { color: '#e8e0e0' }]] },
    ],
    bits: [['luggage', [-0.2, 1.34, 0], { size: 0.8, color: '#7aa0a8' }], ['horn', [1.0, 0.42, -0.2], { color: '#e0b020' }]],
  },
  // A tank with a fan of its own.
  bulldog: {
    body: 'garrison',
    engines: [
      { fat: 0.88, intake: 'shutters', tank: 'garrison', detail: 'garrison', bits: [['teeth', [0.7, 90], { lean: 0 }], ['stacks', [0.1, 10]]] },
      { fat: 0.9, intake: 'cyclones', tank: 'bottles', detail: 'deepcut', paint: '#d9a21b', bits: [['jib', [0.2, 14], { size: 0.8 }]] },
    ],
    bits: [['barrels', [0.35, 1.02, 0], { size: 0.8 }], ['sandbags', [-1.35, 0.4, 0], { turn: 90 }]],
  },

  /* ---------- Territory Series ---------- */

  // It was a farm truck. Then Dusk got hold of it.
  hotrod: {
    body: 'pickup',
    engines: { intake: 'grille', tank: 'bottles', detail: 'coach', accent: '#d9a441', bits: [['pipes', [0.1, 60]], ['scoop', [0.5, 0], { color: '#d9a441' }]] },
    bits: [['mascot', [1.3, 0.38, 0]], ['blade', [-1.3, 1.32, 0], { size: 0.7 }]],
  },
  // Two pints, please, and first place.
  pinta: {
    body: 'milkfloat',
    engines: [
      { intake: 'churn', tank: 'haybarrel', detail: 'backyard', bits: [['crate', [0.0, 4]]] },
      { intake: 'barnfan', tank: 'cans', detail: 'backyard', paint: '#f0ead8', bits: [['horn', [0.4, 8], { size: 1.3, color: '#5aa27a' }]] },
    ],
  },
  // Cuts a neat line and leaves straw on the racing one.
  reaper: {
    body: 'combine',
    engines: [
      { intake: 'barnfan', tank: 'haybarrel', detail: 'backyard', bits: [['saw', [0.2, 10]]] },
      { intake: 'backyard', tank: 'backyard', detail: 'backyard', paint: '#4d6b38', bits: [['stacks', [0.35, 6]], ['weathercock', [-0.6, 0]]] },
    ],
  },
  // Fairground engine. The organ was too heavy.
  showman: {
    body: 'roller',
    engines: [
      { intake: 'cowls', tank: 'boiler', detail: 'shipyard', bits: [['funnel', [-0.1, 10], { size: 0.8, color: '#241c1c' }]] },
      { intake: 'churn', tank: 'boiler', detail: 'coach', paint: '#1f5a5a', bits: [['clock', [0.25, 0]], ['parasol', [-0.5, 12]]] },
    ],
  },
  // Grins before it bites.
  piranha: {
    body: 'scout',
    engines: [
      { intake: 'gasmask', tank: 'cans', detail: 'garrison', bits: [['teeth', [0.55, 92], { lean: 0 }]] },
      { intake: 'shutters', tank: 'garrison', detail: 'garrison', paint: '#5a5a3a', bits: [['barrels', [0.25, 0]], ['roll', [-0.65, 30]]] },
    ],
    bits: [['teeth', [1.05, -0.5, 0.96], { both: true, size: 0.8 }]],
  },
  // Goes anywhere, stops nowhere.
  mudskipper: {
    body: 'hovercraft',
    engines: [
      { intake: 'gasmask', tank: 'cans', detail: 'garrison', bits: [['drum', [0.05, 0], { color: '#c8401e' }]] },
      { intake: 'prop', tank: 'boiler', detail: 'shipyard', paint: '#4a4a3a', bits: [['aerials', [-0.1, 16], { color: '#c8b070' }]] },
    ],
  },
  // The river ferry, with half a plane to help.
  packet: {
    body: 'wheelhouse', paint: '#305070',
    engines: [
      { intake: 'prop', tank: 'boiler', detail: 'shipyard', paint: '#305070', bits: [['funnel', [-0.1, 6], { size: 0.85, color: '#d8d0b8' }]] },
      { intake: 'turbofan', tank: 'droptank', detail: 'boneyard', bits: [['ladder', [0.0, 20], { color: '#c8321e' }]] },
    ],
  },
  // Breaks big rocks into small ones.
  gravel: {
    body: 'deepcut',
    engines: [
      { intake: 'hopper', tank: 'deepcut', detail: 'deepcut', bits: [['lamps', [0.25, 0], { size: 0.8 }]] },
      { intake: 'cyclones', tank: 'bottles', detail: 'deepcut', paint: '#5a5e62', bits: [['saw', [0.1, 12], { color: '#d08a20' }]] },
    ],
    bits: [['drum', [-1.35, 1.72, 0], { size: 0.7 }]],
  },
  // The mobile library. Overdue.
  bookmobile: {
    body: 'lorry',
    engines: [
      { fat: 0.92, intake: 'garrison', tank: 'garrison', detail: 'garrison', bits: [['crate', [0.15, 6]]] },
      { intake: 'churn', tank: 'cans', detail: 'backyard', paint: '#5a3020', bits: [['luggage', [0.0, 4], { size: 0.8, color: '#305a50' }]] },
    ],
    bits: [['clock', [0.55, 1.24, -0.4]]],
  },
  // Shoreside holidays, every one of them at 400 km/h.
  regatta: {
    body: 'lifeboat',
    engines: [
      { intake: 'cowls', tank: 'boiler', detail: 'shipyard', bits: [['parasol', [-0.1, 6], { size: 1.1, color: '#f0c8a0' }]] },
      { intake: 'churn', tank: 'haybarrel', detail: 'shipyard', paint: '#e8ddc8', bits: [['anchor', [0.1, 60], { size: 0.85 }]] },
    ],
    bits: [['parasol', [-1.2, 0.22, 0.42], { size: 0.8, color: '#c8321e' }]],
  },
  // Wendel has not been home for years. Wendel is home.
  homestead: {
    body: 'caravan',
    engines: [
      { intake: 'churn', tank: 'haybarrel', detail: 'backyard', bits: [['gnome', [0.35, 0], { color: '#c8321e' }], ['weathercock', [-0.4, 0]]] },
      { intake: 'backyard', tank: 'backyard', detail: 'backyard', paint: '#8a7a4a', bits: [['hen', [0.4, 0], { turn: 30 }], ['hen', [0.0, 8], { turn: 200, size: 0.85 }], ['ladder', [-0.6, 26], { color: '#b0a080' }]] },
    ],
    bits: [['gnome', [0.55, 1.22, 0.35], { color: '#f0a030' }]],
  },

  /* ---------- Homeworld Championship ---------- */

  // One works engine, one from an air force. Guess which was cheaper.
  oddcouple: {
    body: 'vellani',
    engines: [
      { intake: 'gills', tank: 'vellani', detail: 'vellani', bits: [['scoop', [0.0, 0]]] },
      { intake: 'ramp', tank: 'droptank', detail: 'boneyard', paint: '#7a7e80', bits: [['blade', [-0.3, 16], { color: '#a85a2c' }]] },
    ],
  },
  // Four hundred passengers had to get off first.
  jumbo: {
    body: 'airliner',
    engines: [
      { intake: 'turbofan', tank: 'droptank', detail: 'boneyard', bits: [['blade', [-0.4, 10]]] },
      { intake: 'ramp', tank: 'droptank', detail: 'boneyard', paint: '#8f9a5a', bits: [['tailfin', [-0.3, 10], { size: 0.8 }]] },
    ],
    bits: [['dish', [-0.5, 1.1, 0], { color: '#e8e0d0' }]],
  },
  // Flattens the opposition, given time.
  steamroller: {
    body: 'roller',
    engines: [
      { intake: 'hopper', tank: 'deepcut', detail: 'deepcut', bits: [['stacks', [0.2, 8]]] },
      { intake: 'deepcut', tank: 'boiler', detail: 'deepcut', paint: '#3a3632', bits: [['jib', [0.4, 10], { size: 0.85 }]] },
    ],
  },
  // Two seats. He tells people the other one is for the trophy.
  wingman: {
    body: 'trainer',
    engines: [
      { intake: 'ramp', tank: 'droptank', detail: 'boneyard', bits: [['blade', [-0.4, 12], { size: 1.1 }]] },
      { intake: 'bullet', tank: 'vellani', detail: 'boneyard', paint: '#9a9ea2', bits: [['scoop', [0.1, 0], { color: '#d94f30' }]] },
    ],
  },
  // Northern waters, no water.
  icebreaker: {
    body: 'hovercraft',
    engines: [
      { intake: 'prop', tank: 'boiler', detail: 'shipyard', bits: [['lamps', [0.2, 0], { size: 0.75 }], ['anchor', [-0.4, 72], { size: 0.8 }]] },
      { intake: 'choppernose', tank: 'droptank', detail: 'boneyard', bits: [['propeller', [-0.1, 6], { color: '#e0b020' }]] },
    ],
  },
  // The boat train, minus the boat and the train.
  sunliner: {
    body: 'zephyr',
    engines: [
      { intake: 'grille', tank: 'coach', detail: 'coach', bits: [['mascot', [0.6, 0], { size: 1.2 }]] },
      { intake: 'turbofan', tank: 'droptank', detail: 'boneyard', bits: [['horn', [0.3, 10], { color: '#c9963a', size: 1.2 }]] },
    ],
  },
  // Sees more down there than she lets on.
  nautilus: {
    body: 'bell',
    engines: [
      { fat: 0.95, intake: 'prop', tank: 'boiler', detail: 'shipyard', bits: [['coil', [0.1, 6]]] },
      { intake: 'cowls', tank: 'bottles', detail: 'shipyard', paint: '#4a3a52', bits: [['drum', [0.05, 0], { color: '#7a2f5f' }]] },
    ],
  },
  // Supplies must get through. So must the rest of it.
  convoy: {
    body: 'lorry',
    engines: [
      { fat: 0.92, intake: 'garrison', tank: 'garrison', detail: 'garrison', bits: [['sandbags', [0.35, 4]], ['aerials', [-0.35, 14], { color: '#c8321e' }]] },
      { fat: 0.92, intake: 'gasmask', tank: 'cans', detail: 'garrison', bits: [['barrels', [0.2, 0]]] },
    ],
    bits: [['roll', [1.05, 0.42, 0], { turn: 90, size: 0.7 }]],
  },
  // Forty tonnes when full. It is always full.
  avalanche: {
    body: 'dumper',
    engines: { intake: 'hopper', tank: 'deepcut', detail: 'deepcut', bits: [['stacks', [0.15, 8]], ['lamps', [-0.5, 0], { size: 0.7 }]] },
  },
  // Runs silent. Well, quieter.
  periscope: {
    body: 'submarine',
    engines: [
      { fat: 0.95, intake: 'prop', tank: 'boiler', detail: 'shipyard', bits: [['blade', [-0.35, 0], { size: 0.9 }]] },
      { intake: 'cowls', tank: 'boiler', detail: 'shipyard', bits: [['dish', [0.1, 6], { color: '#e8e0c0' }]] },
    ],
  },
  // Swims upriver, bites helicopters. Is a helicopter.
  bullshark: {
    body: 'chopper',
    engines: [
      { intake: 'choppernose', tank: 'droptank', detail: 'boneyard', bits: [['teeth', [0.4, 92], { lean: 0 }]] },
      { intake: 'ramp', tank: 'cans', detail: 'garrison', paint: '#8a8a7a', bits: [['barrels', [0.2, 0]], ['tailfin', [-0.75, 20], { size: 0.65 }]] },
    ],
  },
  // Bought at the laboratory's closing down sale.
  surplusX: {
    body: 'lab',
    engines: [
      { intake: 'rings', tank: 'lab', detail: 'lab', bits: [['coil', [0.0, 4]]] },
      { intake: 'cyclones', tank: 'bottles', detail: 'deepcut', bits: [['dish', [0.35, 0], { color: '#80c0d0' }]] },
    ],
  },

  /* ---------- Sector Tour ---------- */

  // Sunday best.
  azzurra: { body: 'barchetta', engines: { intake: 'vellani', tank: 'vellani', detail: 'vellani', bits: [['blade', [-0.3, 0], { size: 0.8 }]] } },
  // Nobody has seen it switched off.
  halcyon: { body: 'torus', engines: { intake: 'rings', tank: 'lab', detail: 'lab', bits: [['coil', [0.1, 4], { color: '#f2c14e' }]] } },
  // Do not stand behind it, in front of it or near it.
  reentry: {
    body: 'capsule',
    engines: [
      { intake: 'comb', tank: 'lab', detail: 'lab', bits: [['dish', [0.2, 0], { color: '#f0f1ee' }]] },
      { intake: 'hopper', tank: 'bottles', detail: 'deepcut', bits: [['lamps', [0.15, 0], { size: 0.75 }]] },
    ],
  },
  // Ex air force. The teeth came later.
  hammerhead: {
    body: 'trainer', paint: '#4d6a78',
    engines: { intake: 'ramp', tank: 'droptank', detail: 'boneyard', bits: [['teeth', [0.35, 92], { lean: 0 }], ['blade', [-0.4, 14]]] },
    bits: [['teeth', [1.2, -0.42, 0.33], { both: true, size: 0.7, turn: 12 }]],
  },
  // Lighter than its own paperwork.
  feather: { body: 'halo', engines: { intake: 'bullet', tank: 'vellani', detail: 'vellani', bits: [['blade', [-0.2, 0], { size: 0.7 }]] } },
  // Older than the league. Still quicker than half of it.
  thunderer: { body: 'record', engines: { intake: 'gills', tank: 'coach', detail: 'coach', bits: [['pipes', [0.15, 50]], ['pipes', [0.15, -40], { lean: -10 }]] } },
  // Built to be hard to see. Everybody has seen it.
  viper: { body: 'needle', engines: { intake: 'ramp', tank: 'droptank', detail: 'vellani', bits: [['blade', [-0.35, 20]], ['scoop', [0.2, -10]]] } },
  // Her grandmother won the first Tour in it.
  heirloom: { body: 'coach', engines: { intake: 'grille', tank: 'coach', detail: 'coach', bits: [['mascot', [0.5, 0], { size: 1.3 }]] } },
  // Volker does not go round things.
  bunker: {
    body: 'casemate',
    engines: { intake: 'gasmask', tank: 'garrison', detail: 'garrison', bits: [['barrels', [0.25, 0]], ['sandbags', [-0.45, 4]]] },
    bits: [['aerials', [-1.4, 0.8, -0.5], { color: '#c8b070' }]],
  },
  // Champagne in the boot, chauffeur in the rain.
  soiree: {
    body: 'towncar',
    engines: { intake: 'coach', tank: 'coach', detail: 'coach', bits: [['parasol', [0.0, 8]], ['mascot', [0.55, 0]]] },
  },
  // Launched twice, landed once.
  sputter: {
    body: 'probe',
    engines: [
      { intake: 'comb', tank: 'lab', detail: 'lab', bits: [['dish', [0.2, 0], { size: 1.2, color: '#f0e0c0' }]] },
      { intake: 'turbofan', tank: 'lab', detail: 'boneyard', bits: [['coil', [0.0, 4]]] },
    ],
  },
  // Deep, cold and patient.
  leviathan: {
    body: 'submarine',
    engines: { intake: 'prop', tank: 'bottles', detail: 'shipyard', bits: [['blade', [-0.3, 12]], ['scoop', [0.35, -8]]] },
  },

  /* ---------- Grand Circuit ---------- */

  // The one to beat.
  nocturne: { body: 'needle', engines: { intake: 'gills', tank: 'vellani', detail: 'vellani', bits: [['blade', [-0.3, 0]]] } },
  // Records are there to be read out.
  bluestreak: { body: 'record', engines: { intake: 'bullet', tank: 'coach', detail: 'coach', bits: [['pipes', [0.15, 52]]] } },
  // Arrives late, leaves first.
  duchess: { body: 'towncar', engines: { intake: 'grille', tank: 'coach', detail: 'coach', bits: [['mascot', [0.55, 0], { size: 1.3 }], ['blade', [-0.4, 14], { size: 0.8 }]] } },
  // Every bolt weighed, twice.
  apex: { body: 'halo', engines: { intake: 'gills', tank: 'vellani', detail: 'vellani', bits: [['blade', [-0.3, 24], { size: 0.8 }], ['blade', [-0.3, -24], { size: 0.8 }]] } },
  // Loud, low and orange.
  scorpion: { body: 'barchetta', engines: { intake: 'bullet', tank: 'vellani', detail: 'vellani', bits: [['pipes', [0.2, 55]], ['scoop', [0.3, 0]]] } },
  // White coats in the pit lane.
  protocol: { body: 'lab', engines: { intake: 'rings', tank: 'lab', detail: 'lab', bits: [['dish', [0.15, 0], { color: '#f0f1ee' }]] } },
  // Claret, and plenty of it.
  claret: { body: 'coach', engines: { intake: 'bullet', tank: 'coach', detail: 'coach', bits: [['pipes', [0.1, 52]], ['clock', [0.45, 0], { size: 0.8 }]] } },
  // Has been round the planet the other way.
  splashdown: { body: 'capsule', engines: { intake: 'rings', tank: 'lab', detail: 'lab', bits: [['blade', [-0.35, 0], { size: 0.8 }]] } },
  // It hums. Do not ask it to stop.
  eventide: { body: 'torus', engines: { intake: 'comb', tank: 'lab', detail: 'lab', bits: [['coil', [0.25, 4]], ['coil', [-0.35, 4], { size: 0.8 }]] } },
  // Phones home every lap.
  pathfinder: { body: 'probe', engines: { intake: 'lab', tank: 'lab', detail: 'lab', bits: [['dish', [0.1, 0], { size: 1.2, color: '#f0f1ee' }]] } },
  // Built for one driver, and measured twice.
  greenback: { body: 'vellani', engines: { intake: 'vellani', tank: 'vellani', detail: 'vellani', bits: [['blade', [-0.25, 18], { size: 0.9 }], ['scoop', [0.25, -6]]] } },
  // The night express. Mind the doors.
  express: { body: 'zephyr', engines: { intake: 'coach', tank: 'coach', detail: 'coach', bits: [['horn', [0.45, 0], { size: 1.3, color: '#c9963a' }], ['blade', [-0.4, 0], { size: 0.8 }]] } },
};

/**
 * Prototypes: factory built, one a maker, drawn the same way (client/protoBodies.js). name, maker, livery: what it is
 * shown in. A maker that lends works pods (deals.js) lends its prototype, in its own works colours, and rivals who have
 * outgrown what they bolted together at home fly them (machines.js). Each is a hull of the same id (parts.js).
 */
/** @type {Record<string, any>} */
export const PROTOTYPES = {
  citadel: { name: 'Citadel', maker: 'garrison', body: 'citadel', engines: { intake: 'citadel', tank: 'garrison', detail: 'garrison' },
    livery: { base: '#3c4236', accent: '#ff5a2a', trim: '#14160f', pattern: 'plain', number: 1, font: 'stencil', metal: 0.3, wear: 0 } },
  manta: { name: 'Manta', maker: 'vellani', body: 'manta', engines: { intake: 'manta', tank: 'vellani', detail: 'vellani' },
    livery: { base: '#a8101c', accent: '#f4f1ea', trim: '#152238', pattern: 'plain', number: 1, font: 'race', metal: 0.5, wear: 0 } },
  mole: { name: 'Mole', maker: 'deepcut', body: 'mole', engines: { intake: 'mole', tank: 'deepcut', detail: 'deepcut' },
    livery: { base: '#f0b21a', accent: '#f0eee6', trim: '#1a1814', pattern: 'plain', number: 1, font: 'stencil', metal: 0.2, wear: 0 } },
  champion: { name: 'Champion', maker: 'backyard', body: 'champion', engines: { intake: 'champion', tank: 'coach', detail: 'coach' },
    livery: { base: '#1f5a30', accent: '#e0b040', trim: '#c8281e', pattern: 'plain', number: 1, font: 'race', metal: 0.35, wear: 0 } },
  launch: { name: 'Admiral', maker: 'shipyard', body: 'launch', engines: { intake: 'launch', tank: 'coach', detail: 'coach' },
    livery: { base: '#7a2f16', accent: '#f0e6cc', trim: '#1f3f6a', pattern: 'plain', number: 1, font: 'race', metal: 0.35, wear: 0 } },
  dart: { name: 'Dart', maker: 'boneyard', body: 'dart', engines: { intake: 'dart', tank: 'droptank', detail: 'boneyard' },
    livery: { base: '#b9bec2', accent: '#ff6a1a', trim: '#1c1e22', pattern: 'plain', number: 1, font: 'stencil', metal: 0.8, wear: 0 } },
  gyro: { name: 'X-9', maker: 'lab', body: 'gyro', engines: { intake: 'gyro', tank: 'lab', detail: 'lab' },
    livery: { base: '#f0f1ee', accent: '#f0c020', trim: '#1d1f22', pattern: 'plain', number: 9, font: 'stencil', metal: 0.2, wear: 0 } },
  comet: { name: 'Comet', maker: 'coach', body: 'comet', engines: { intake: 'comet', tank: 'coach', detail: 'coach' },
    livery: { base: '#4a1a40', accent: '#f0e4c4', trim: '#c9963a', pattern: 'plain', number: 1, font: 'race', metal: 0.4, wear: 0 } },
};
/** Formula frames: racers built for the top league and nothing else, one a maker and four from teams of their own (client/formulaBodies.js). Each is a hull of the same id (parts.js), and a pod on that hull looks like this whatever else is on it. */
/** @type {Record<string, any>} */
export const FORMULA = {
  stiletto: { name: 'Stiletto', maker: 'vellani', body: 'stiletto', engines: { intake: 'stiletto', tank: 'vellani', detail: 'formula', fat: 0.88, slim: true },
    livery: { base: '#a8101c', accent: '#f4f1ea', trim: '#152238', pattern: 'plain', number: 1, font: 'race', metal: 0.5, wear: 0 } },
  halberd: { name: 'Halberd', maker: 'garrison', body: 'halberd', engines: { intake: 'halberd', tank: 'vellani', detail: 'formula', fat: 0.88, slim: true },
    livery: { base: '#4a5340', accent: '#ff5a2a', trim: '#14160f', pattern: 'plain', number: 6, font: 'stencil', metal: 0.3, wear: 0 } },
  trapeze: { name: 'Trapeze', maker: 'lab', body: 'trapeze', engines: { intake: 'trapeze', tank: 'vellani', detail: 'formula', fat: 0.88, slim: true },
    livery: { base: '#f0f1ee', accent: '#f0c020', trim: '#1d1f22', pattern: 'plain', number: 12, font: 'stencil', metal: 0.2, wear: 0 } },
  swallow: { name: 'Swallow', maker: 'coach', body: 'swallow', engines: { intake: 'swallow', tank: 'vellani', detail: 'formula', fat: 0.88, slim: true, paint: '#d3d8db' },
    livery: { base: '#1f5a3c', accent: '#f0e4c4', trim: '#c9963a', pattern: 'plain', number: 3, font: 'race', metal: 0.6, wear: 0 } },
  swordfish: { name: 'Swordfish', maker: 'boneyard', body: 'swordfish', engines: { intake: 'swordfish', tank: 'vellani', detail: 'formula', fat: 0.88, slim: true },
    livery: { base: '#8cc4c0', accent: '#14283c', trim: '#1c1e22', pattern: 'plain', number: 8, font: 'stencil', metal: 0.4, wear: 0 } },
  skimmer: { name: 'Skimmer', maker: 'shipyard', body: 'skimmer', engines: { intake: 'skimmer', tank: 'vellani', detail: 'formula', fat: 0.88, slim: true },
    livery: { base: '#1c3f78', accent: '#f0e6cc', trim: '#f0e6cc', pattern: 'plain', number: 5, font: 'race', metal: 0.35, wear: 0 } },
  corebit: { name: 'Corebit', maker: 'deepcut', body: 'corebit', engines: { intake: 'corebit', tank: 'vellani', detail: 'formula', fat: 0.88, slim: true },
    livery: { base: '#f0b21a', accent: '#1b1916', trim: '#1a1814', pattern: 'plain', number: 4, font: 'stencil', metal: 0.3, wear: 0 } },
  dragonfly: { name: 'Dragonfly', maker: 'backyard', body: 'dragonfly', engines: { intake: 'dragonfly', tank: 'coach', detail: 'formula', fat: 0.88, slim: true },
    livery: { base: '#2c6e4a', accent: '#d8482a', trim: '#f0e6cc', pattern: 'plain', number: 10, font: 'race', metal: 0.2, wear: 0 } },
  // Teams that build their own.
  sidecar: { name: 'Sidecar', team: 'Crooked Mile Racing', body: 'sidecar', engines: { intake: 'sidecar', tank: 'vellani', detail: 'formula', fat: 0.88, slim: true },
    livery: { base: '#5a2a7a', accent: '#f0a030', trim: '#1a1410', pattern: 'plain', number: 21, font: 'race', metal: 0.4, wear: 0 } },
  boxkite: { name: 'Box Kite', team: 'The Kite Club', body: 'boxkite', engines: { intake: 'boxkite', tank: 'vellani', detail: 'formula', fat: 0.88, slim: true },
    livery: { base: '#d8432c', accent: '#8fd0e0', trim: '#152238', pattern: 'plain', number: 30, font: 'race', metal: 0.2, wear: 0 } },
  lantern: { name: 'Lantern', team: 'Lamplighters', body: 'lantern', engines: { intake: 'lantern', tank: 'coach', detail: 'formula', fat: 0.88, slim: true },
    livery: { base: '#17181f', accent: '#e0a83a', trim: '#c9963a', pattern: 'plain', number: 15, font: 'race', metal: 0.5, wear: 0 } },
  // Last year's Stiletto, with an engine off last year's Swallow.
  hearsay: { name: 'Hearsay', team: 'Second Hand Racing', body: 'stiletto',
    engines: [{ intake: 'stiletto', tank: 'vellani', detail: 'formula', fat: 0.88, slim: true }, { intake: 'swallow', tank: 'coach', detail: 'formula', fat: 0.9, slim: true, paint: '#c8ccd0' }],
    bits: [['blade', [-1.0, 0.62, 0], { size: 0.6 }]],
    livery: { base: '#1a8a8a', accent: '#f04a8a', trim: '#101418', pattern: 'plain', number: 77, font: 'race', metal: 0.4, wear: 0.25 } },
};
/** Every pod drawn from its own list of pieces, by spec.kit. */
export const KITS = { ...KITBASHES, ...PROTOTYPES, ...FORMULA };
/** The prototype a maker lends, or undefined. */
export const prototypeOf = (/** @type {string | null | undefined} */ maker) => Object.keys(PROTOTYPES).find((id) => PROTOTYPES[id].maker === maker);

/** Whose a cockpit is, for the ones that aren't called after their maker. */
const FAMILY = Object.fromEntries(Object.entries({
  garrison: ['scout', 'lorry', 'casemate', 'citadel', 'halberd'], vellani: ['barchetta', 'needle', 'halo', 'manta', 'heron', 'stiletto'], deepcut: ['skip', 'dumper', 'roller', 'mole', 'corebit'],
  backyard: ['pickup', 'caravan', 'milkfloat', 'combine', 'champion', 'candle', 'dragonfly'], lab: ['capsule', 'probe', 'torus', 'gyro', 'nightglass', 'trapeze'], coach: ['record', 'towncar', 'zephyr', 'comet', 'meridian', 'swallow'], luxury: ['weekender', 'concours'],
  shipyard: ['bell', 'wheelhouse', 'lifeboat', 'submarine', 'hovercraft', 'launch', 'kettle', 'bathtub', 'skimmer'], boneyard: ['chopper', 'airliner', 'trainer', 'dart', 'swordfish'],
}).flatMap(([maker, bodies]) => bodies.map((body) => [body, maker])).concat(Object.entries(rangeFamily())));
/** The maker a cockpit (a kit's body) is one of. */
export const makerOfBody = (/** @type {string} */ body) => FAMILY[body] ?? body;
/** The hull each maker sells, so the one a cockpit of theirs stands for. */
export const MAKER_HULLS = { garrison: 'turret', vellani: 'teardrop', deepcut: 'digger', backyard: 'tractor', lab: 'bubble', coach: 'tourer', shipyard: 'tug', boneyard: 'chopper' };
/** The hull a pod drawn from the list (a kit's id) stands for: a prototype's or a formula frame's own, or the one its cockpit's maker sells. */
export const hullOf = (/** @type {string} */ kit) => (Object.hasOwn(PROTOTYPES, kit) || Object.hasOwn(FORMULA, kit) ? kit : MAKER_HULLS[makerOfBody(KITS[kit].body)]);
