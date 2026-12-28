/**
 * The makers' showrooms on the hangar's computer: who they are, and what stands in each, by category. A category is a kind
 * of whole machine (KINDS) or a slot, for the makers who sell parts (shops.js).
 *
 * What is for sale and what it costs is not decided here: machines come from podBays.js and parts from shops.js, so a new
 * road machine (roadRange.js) is in its maker's showroom without another word. A new road maker needs an entry in ROOMS.
 *
 * Data only, no browser, so the tests can run it.
 */
import { MAKERS, SLOTS } from './parts.js';
import { SHOPS, catalogue } from './shops.js';
import { FACTORY, FORMULA_FRAMES, ROAD_FRAMES, factoryPrice } from './podBays.js';
import { MODELS } from './roadMachines.js';
import { RANGE, STYLES } from './roadRange.js';

/** Kinds of whole machine, in the order the category bars show them. */
export const KINDS = {
  everyday: { name: 'Everyday machines', says: 'Hatchbacks, saloons, vans and other sensible things. Made into racers, they race in Touring' },
  sports: { name: 'Sports and grand tourers', says: 'Low, quick or far too comfortable. Made into racers, they race as GTs' },
  race: { name: 'Racing frames', says: 'Built to race, new, for a little less than their parts' },
  formula: { name: 'Formula frames', says: 'Built for the Grand Circuit and nothing else. The dearest there is' },
};
export const isKind = (id) => Object.hasOwn(KINDS, id);

/** The makers without a parts counter: what their page says. The rest are in SHOPS. */
const ROOMS = {
  mabbott: { address: 'mabbott', slogan: 'You have parked next to three of them today.',
    about: 'The biggest maker there is, and the one nobody remembers to mention. It has seen no reason to change much.', sells: 'Plain, sensible and everywhere' },
  sixpenny: { address: 'sixpenny', slogan: 'Priced to the penny. Third floor, past the kettles.',
    about: 'A department store that sold its first frame between the kettles and the umbrellas. Small, simple, and often the first machine anybody owns.', sells: 'The cheapest way to own a machine' },
  nettle: { address: 'nettle-sisters', slogan: 'Two sisters, one shed, no brochure.',
    about: 'Vellani turned them both down for jobs, on the same day, by the same letter. It hangs over the workbench.', sells: 'Small, light and more fun than they should be' },
  fairweather: { address: 'fairweather', slogan: 'It folds. It slides. It is also a table.',
    about: 'Three families from a farm town who shared one workshop and never got round to splitting it.', sells: 'Room for everything, and a clip to hang it on' },
  tuckwell: { address: 'tuckwell-and-daughter', slogan: 'There is one outside every shop you have ever been in.',
    about: 'The father delivered bread and could not buy a van that lasted, so he built one. The daughter runs the firm now, and put windows in it.', sells: 'Tall, tidy boxes that last' },
  redline: { address: 'redline', slogan: 'Nobody else\'s were quick enough.',
    about: 'An engine works that began building machines to show its engines off. For its parts, see the Stock Parts Depot.', sells: 'Sports machines, and the racer in the brochure' },
  eisling: { address: 'eisling', slogan: 'It does nothing wrong. We checked.',
    about: 'They made altimeters, scales and very good clocks. Then they measured everybody else\'s machines, and were disappointed.', sells: 'Smooth, pale and exact' },
  luxury: { address: 'wintermere', slogan: 'You will not hear it leave.',
    about: 'They built sleeping cars for the Dominion\'s railways, and kept the beds, the lamps and the walnut.', sells: 'Long, quiet and unhurried' },
  team: { name: 'The Independents', address: 'the-independents', slogan: 'No factory, no brochure, no refunds.',
    about: 'The garages that beat the factories now and then. Each builds one frame, and knows everybody who has bought it.', sells: 'One formula frame from each garage' },
};

/** Whose showroom a machine is in, where that isn't the maker's own: the depot is Redline's parts counter, and the Backyard has no showroom. */
const STANDS_WITH = { stock: 'redline', backyard: 'team' };

const machine = (offer, kind) => ({ offer, kind, room: offer.team ? 'team' : STANDS_WITH[offer.maker] ?? offer.maker, price: factoryPrice(offer) });
/** Every new machine there is, cheapest first: { offer, kind, room, price }. offer: as podBays.js has it. */
export const MACHINES = [
  ...ROAD_FRAMES.map((offer) => machine(offer, MODELS[offer.id].races === 'gt' ? 'sports' : 'everyday')),
  ...FACTORY.map((offer) => machine(offer, 'race')),
  ...FORMULA_FRAMES.map((offer) => machine(offer, 'formula')),
].sort((a, b) => a.price - b.price);

/** A showroom's page: { name, address, slogan, about, sells }. */
export const roomDef = (id) => SHOPS[id] ?? { name: MAKERS[id]?.name, ...ROOMS[id] };

const machinesIn = (id) => MACHINES.filter((m) => m.room === id);
const roomsWith = (test) => [...new Set(MACHINES.filter(test).map((m) => m.room))];
const road = roomsWith((m) => ['everyday', 'sports'].includes(m.kind));
/** The showrooms, in the groups the makers page lists them in: road makers by their cheapest machine, then the parts makers as SHOPS has them. */
export const ROOM_GROUPS = [
  { name: 'Road machines', says: 'Bought as the showroom sells them, carpets and all. Each opens events of its own, and can be made into a racer a step at a time.', rooms: road },
  { name: 'Racing frames and parts', says: 'Everything new, always in stock, and delivered while you wait.', rooms: Object.keys(SHOPS) },
  { name: 'Teams of their own', says: 'For the Grand Circuit, once you are known.', rooms: roomsWith(() => true).filter((id) => !road.includes(id) && !Object.hasOwn(SHOPS, id)) },
];
export const ROOM_IDS = ROOM_GROUPS.flatMap((g) => g.rooms);

/** The categories in a list of machines and parts: [{ id, name, machines, parts, from }], from being the lowest price. */
function categoriesOf(machines, parts) {
  const kinds = Object.entries(KINDS).map(([id, { name }]) => ({ id, name, machines: machines.filter((m) => m.kind === id), parts: [] }));
  const slots = SLOTS.map(([id, name]) => ({ id, name, machines: [], parts: parts.filter((o) => o.slot === id) }));
  return [...kinds, ...slots].filter((c) => c.machines.length || c.parts.length)
    .map((c) => ({ ...c, from: Math.min(...[...c.machines, ...c.parts].map((o) => o.price)) }));
}
/** What is in a maker's showroom, by category. */
export const roomCategories = (id) => categoriesOf(machinesIn(id), Object.hasOwn(SHOPS, id) ? catalogue(id) : []);
/** Every maker's machines, by category. */
export const machineCategories = () => categoriesOf(MACHINES, []);

/** What sort of road machine a model is: 'Hatchback, 5 seats'. The Weekender was drawn by hand, and is a grand tourer. */
export function roadSort(model) {
  const { name, seats } = STYLES[RANGE[model]?.style ?? 'tourer'];
  return `${name}, ${seats} seats`;
}
