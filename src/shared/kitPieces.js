/**
 * What a machine can be put together from without anyone looking (kitMash.js): the pieces of the kit by who made them,
 * and where on a cockpit there is somewhere flat to bolt something down. Data only: the drawing is in the client
 * (kitBodies.js, kitEngines.js, kitBits.js and their neighbours). The machines in kitbash.js were put together by hand and
 * don't go by this.
 *
 * A recipe is what such a machine looks like, and stands in for a kit's id in spec.kit. It holds names, never sizes or
 * places, so the drawing can fit it to whatever engines it is on:
 *
 *   on       the parts it was built with: { hull, engines, intakes, tank }. A piece is only there while its part is: fit
 *            other engines and they look like themselves (client/makerLooks.js)
 *   painted  the livery's base colour as it came. Paint the machine another, and it covers all the colours below
 *   body     the cockpit, one of its hull's maker's
 *   paint    the cockpit's colour
 *   engines  [left, right], each { intake, tank, detail, paint, accent, fat, bits }. bits: [[name, along, round, size, color]].
 *            along: 0 to 1, how far forward in the clear stretch on top of the engine. round: degrees from the top, outwards
 *   bits     what is on the cockpit's roof: [[name, spot, turn, size, color]]. spot: which of ROOFS
 */

/**
 * The pieces, by maker. bodies: cockpits. bits: things that stand on an engine. small: on a roof, where there is room for
 * less. Left out: whatever only suits the machine it was made for, or would stand in the pilot's view.
 */
export const PIECES_BY = {
  garrison: { bodies: ['garrison', 'scout', 'lorry', 'casemate'], intakes: ['garrison', 'shutters', 'gasmask'], tanks: ['garrison', 'cans'], detail: 'garrison',
    bits: ['barrels', 'sandbags', 'crate'], small: ['aerials'] },
  deepcut: { bodies: ['deepcut', 'skip', 'dumper', 'roller'], intakes: ['deepcut', 'cyclones', 'hopper'], tanks: ['deepcut', 'bottles'], detail: 'deepcut',
    bits: ['stacks', 'jib', 'saw', 'drum'], small: ['horn'] },
  backyard: { bodies: ['backyard', 'pickup', 'caravan', 'milkfloat', 'combine'], intakes: ['backyard', 'barnfan', 'churn'], tanks: ['backyard', 'haybarrel'], detail: 'backyard',
    bits: ['hen', 'roll', 'ladder', 'gnome', 'weathercock', 'stacks'], small: ['hen', 'gnome', 'weathercock', 'horn'] },
  shipyard: { bodies: ['bell', 'wheelhouse', 'lifeboat', 'submarine', 'hovercraft'], intakes: ['cowls', 'prop'], tanks: ['boiler'], detail: 'shipyard',
    bits: ['funnel', 'anchor', 'drum'], small: ['horn', 'aerials'] },
  boneyard: { bodies: ['chopper', 'airliner', 'trainer'], intakes: ['turbofan', 'choppernose', 'ramp'], tanks: ['droptank'], detail: 'boneyard',
    bits: ['tailfin', 'blade', 'scoop'], small: ['aerials', 'dish'] },
  coach: { bodies: ['coach', 'record', 'towncar', 'zephyr'], intakes: ['coach', 'grille'], tanks: ['coach'], detail: 'coach',
    bits: ['mascot', 'clock', 'horn'], small: ['mascot', 'clock'] },
  lab: { bodies: ['lab', 'capsule', 'probe', 'torus'], intakes: ['lab', 'rings', 'comb'], tanks: ['lab'], detail: 'lab',
    bits: ['coil', 'dish'], small: ['dish'] },
  vellani: { bodies: ['vellani', 'barchetta', 'needle', 'halo'], intakes: ['vellani', 'gills', 'bullet'], tanks: ['vellani'], detail: 'vellani',
    bits: ['blade', 'scoop'], small: [] },
};

/** Flat places on top of the cockpits that have any: [x, y] on the middle line, in the cockpit's own units. Measured from the models. */
export const ROOFS = {
  garrison: [[-0.2, 1.15]], lorry: [[-0.9, 1.36]], casemate: [[-1.1, 0.82]],
  deepcut: [[0, 1.8]], skip: [[-0.3, 1.74]], roller: [[-1, 1.64], [0, 1.64]],
  pickup: [[-0.1, 1.37]], caravan: [[-0.7, 1.37], [0.3, 1.23]], milkfloat: [[-0.8, 1.41], [0.4, 1.41]], combine: [[0.6, 1.28], [-0.5, 1.0]],
  wheelhouse: [[-0.3, 1.43]], submarine: [[-1.2, 0.53]], hovercraft: [[-0.3, 0.96]],
  chopper: [[-1.5, 0.86]], airliner: [[-1.3, 1.13]],
  towncar: [[-1.1, 1.19]], zephyr: [[-1, 1.12]], probe: [[-0.3, 0.92]], torus: [[-0.2, 0.92]],
};

const all = (/** @type {'bodies' | 'intakes' | 'tanks' | 'bits' | 'small'} */ kind) => new Set(Object.values(PIECES_BY).flatMap((by) => by[kind]));
const BODIES = all('bodies'), INTAKES = all('intakes'), TANKS = all('tanks'), BITS = all('bits'), SMALL = all('small');

/** How much fatter or thinner than its part says an engine may be drawn, and how big a bit. */
const FAT = [0.88, 1], SIZE = [0.6, 1.1];
/** The most things on one engine or roof. */
const BITS_MAX = 2;

const within = (/** @type {any} */ v, /** @type {number[]} */ [lo, hi], /** @type {number} */ other) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.min(hi, Math.max(lo, v)) * 100) / 100 : other);
const colour = (v, other = '#8a8a80') => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : other);
const known = (v, names) => (typeof v === 'string' && names.has(v) ? v : null);
const cleanBits = (list, names, at) => (Array.isArray(list) ? list : []).filter((b) => Array.isArray(b) && known(b[0], names)).slice(0, BITS_MAX)
  .map(([name, a, b, size, color]) => [name, ...at(a, b), within(size, SIZE, 1), colour(color)]);

/** A safe recipe from anything (a save, the network), or null if it isn't one. */
export function cleanRecipe(raw) {
  if (!raw || typeof raw !== 'object' || !known(raw.body, BODIES) || !Array.isArray(raw.engines) || raw.engines.length !== 2) return null;
  const engines = raw.engines.map((e) => (known(e?.intake, INTAKES) && known(e.tank, TANKS) && Object.hasOwn(PIECES_BY, e.detail) ? {
    intake: e.intake, tank: e.tank, detail: e.detail, paint: colour(e.paint), accent: colour(e.accent), fat: within(e.fat, FAT, 1),
    bits: cleanBits(e.bits, BITS, (along, round) => [within(along, [0, 1], 0.5), within(round, [-20, 60], 0)]),
  } : null));
  if (engines.includes(null)) return null;
  const on = Object.fromEntries(['hull', 'engines', 'intakes', 'tank'].map((slot) => [slot, String(raw.on?.[slot] ?? '').slice(0, 24)])), roofs = ROOFS[raw.body] ?? [];
  return { on, painted: colour(raw.painted), body: raw.body, paint: colour(raw.paint), engines,
    bits: cleanBits(raw.bits, SMALL, (spot, turn) => [roofs[spot] ? spot : 0, within(turn, [0, 360], 0)]).slice(0, roofs.length) };
}
