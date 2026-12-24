/**
 * Kitbashed pods: how a rival's pod is bolted together from the workshops' pieces. Looks only and data only: what a
 * pod does comes from its parts, as always. A spec with kit: 'id' is drawn as that pod (client/makerLooks.js).
 *
 *   body     the cockpit: a maker's own (client/makerBodies.js) or a kit one (client/kitBodies.js)
 *   paint    the cockpit's colour, if not the livery's base
 *   engines  one engine's pieces, or [left, right] if they don't match:
 *              intake, tank, detail   looks in client/engineDress.js and client/kitEngines.js. intake null: a plain one
 *              screen                 true for a debris screen over the intake
 *              paint, accent, pattern in place of the livery's: this engine came off something else
 *              fat                    how fat it is next to what its part says (0.8 to 1.2)
 *              bits                   what is bolted on, see client/kitBits.js
 *   bits     the same, on the cockpit
 */
/** @type {Record<string, any>} */
export const KITBASHES = {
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
      { intake: 'shutters', tank: 'garrison', detail: 'garrison', bits: [['teeth', [0.7, 90], { lean: 0 }], ['stacks', [0.1, 10]]] },
      { intake: 'cyclones', tank: 'bottles', detail: 'deepcut', paint: '#d9a21b', bits: [['jib', [0.2, 14], { size: 0.8 }]] },
    ],
    bits: [['barrels', [0.35, 1.02, 0], { size: 0.8 }], ['sandbags', [-1.35, 0.4, 0], { turn: 90 }]],
  },
};

/**
 * Prototypes: factory built, one a maker, drawn the same way (client/protoBodies.js). name, maker, livery: what it is
 * shown in. A maker that lends works pods (deals.js) lends its prototype, in its own works colours. The rest are
 * waiting for their makers.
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
/** Every pod drawn from its own list of pieces, by spec.kit. */
export const KITS = { ...KITBASHES, ...PROTOTYPES };
/** The prototype a maker lends, or undefined. */
export const prototypeOf = (/** @type {string | null | undefined} */ maker) => Object.keys(PROTOTYPES).find((id) => PROTOTYPES[id].maker === maker);
