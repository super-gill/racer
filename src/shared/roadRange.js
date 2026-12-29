/**
 * The road makers' range: every road machine that comes from a short description. To make a new one, add an entry to RANGE
 * and run node tools/new-machines.mjs, which draws it, measures it, finds its rivals and makes a picture sheet to approve
 * it by. Nothing else has to be written: this file turns a description into the hulls, engines, looks, materials, steps and
 * prices that parts.js, makerLooks.js, shapes.js and roadMachines.js hold, and a cup of its own (specials.js).
 *
 * A description says what a machine is, and never how quick, heavy or sleek it is. Those come from its drawing (shapes.js).
 *
 *   name, says  what the showroom card says
 *   maker       one of ROAD_MAKERS. It decides the nose, lamps, tail and engine cowls (client/roadCues.js)
 *   style       its body: one of STYLES (drawn in client/roadStyles.js)
 *   size        one of SIZES
 *   engine      one of ENGINES
 *   trim        one of TRIMS
 *   colours     [paint, accent]
 *   extras      fittings beyond its maker's usual: 'wing', 'rails', 'strap', 'board', 'stripe' (client/roadCues.js)
 *   cup         what the season board says about its own cup, if there is something to say
 *   racer       what its racing version is called, if not its name and its class
 *
 * No imports but the shape cards, as parts.js reads this.
 */
import { BODIES } from './shapeCards.js';

/** The road makers. dear: what the badge does to a price. paint: [colour, metal, roughness] of an unpainted part of theirs. */
export const ROAD_MAKERS = {
  redline: { name: 'Redline', short: 'Redline', dear: 1.6, paint: [0xb3202a, 0.4, 0.3] },
  mabbott: { name: 'Mabbott', short: 'Mabbott', dear: 1, paint: [0x7c93a3, 0.3, 0.4] },
  nettle: { name: 'Nettle', short: 'Nettle', dear: 0.9, paint: [0x6fae3a, 0.2, 0.35] },
  sixpenny: { name: 'Sixpenny', short: 'Sixpenny', dear: 0.65, paint: [0x8fc7b5, 0.1, 0.4] },
  tuckwell: { name: 'Tuckwell & Daughter', short: 'Tuckwell', dear: 1, paint: [0x2f4d7a, 0.2, 0.4] },
  eisling: { name: 'Eisling', short: 'Eisling', dear: 1.55, paint: [0xdfe4e6, 0.4, 0.25] },
  fairweather: { name: 'Fairweather', short: 'Fairweather', dear: 0.95, paint: [0xd9822b, 0.1, 0.5] },
};

/**
 * Bodies, whoever builds them. seats: how many. races: the class its papers are for. Only a GT gets race bodywork; a
 * touring machine races in its own shell. metal: what it is pressed from (shapes.js). apart: how far out its engines sit.
 */
export const STYLES = {
  hatch: { name: 'Hatchback', seats: 5, apart: 1.75, races: 'touring', metal: 'steel' },
  pocket: { name: 'Small hatchback', seats: 4, apart: 1.5, races: 'touring', metal: 'steel' },
  estate: { name: 'Estate', seats: 5, apart: 1.75, races: 'touring', metal: 'steel' },
  saloon: { name: 'Saloon', seats: 5, apart: 1.8, races: 'touring', metal: 'steel' },
  city: { name: 'City machine', seats: 2, apart: 1.35, races: 'touring', metal: 'steel' },
  tandem: { name: 'Tandem', seats: 2, apart: 1.25, races: 'touring', metal: 'aluminium' },
  van: { name: 'Van', seats: 2, apart: 1.75, races: 'touring', metal: 'steel' },
  carrier: { name: 'People carrier', seats: 7, apart: 1.75, races: 'touring', metal: 'steel' },
  coupe: { name: 'Coupé', seats: 4, apart: 1.8, races: 'gt', metal: 'steel' },
  berlinetta: { name: 'Two-seater', seats: 2, apart: 1.9, races: 'gt', metal: 'aluminium' },
  roadster: { name: 'Open two-seater', seats: 2, apart: 1.55, races: 'gt', metal: 'aluminium' },
  tourer: { name: 'Grand tourer', seats: 4, apart: 1.9, races: 'gt', metal: 'steel' },
};

/** How much a body is stretched: [long, tall, wide]. turn, damping: a short one answers quicker and settles later. */
export const SIZES = {
  tiny: { scale: [0.82, 0.96, 0.88], stats: { turn: 0.04, damping: -0.03 } },
  small: { scale: [0.91, 0.97, 0.94], stats: { turn: 0.02, damping: -0.01 } },
  medium: { scale: [1, 1, 1], stats: {} },
  large: { scale: [1.08, 1.02, 1.05], stats: { turn: -0.02, damping: 0.03 } },
};

/** Road engines, mildest first. Each maker's are its own, in its own cowls. */
export const ENGINES = {
  thrifty: { name: 'Thrift', price: 240, flow: 82, length: 3.7, radius: 0.46, says: 'Sips fuel, hums, and has never once been in a hurry.',
    stats: { thrust: -0.1, spool: 0.04, fuel: -0.2, heat: -0.1, wear: -0.5, mass: -0.03 } },
  town: { name: 'Four', price: 320, flow: 88, length: 4.2, radius: 0.5, says: 'Starts first time, every time, and asks for nothing.',
    stats: { thrust: -0.07, fuel: -0.14, heat: -0.08, wear: -0.45, mass: -0.02 } },
  touring: { name: 'Six', price: 450, flow: 92, length: 5, radius: 0.56, says: 'Smooth, long-legged, and happiest a long way from home.',
    stats: { thrust: -0.045, spool: -0.03, fuel: -0.1, heat: -0.05, wear: -0.4 } },
  sporting: { name: 'Sport', price: 780, flow: 100, length: 4.6, radius: 0.54, says: 'Eager, a little loud, and always asking for one more bend.',
    stats: { thrust: -0.01, spool: 0.06, fuel: 0, heat: 0.02, wear: -0.2, mass: -0.01 } },
  mighty: { name: 'Eight', price: 1500, flow: 108, length: 5.3, radius: 0.66, says: 'More than anybody needs. That was the brief.',
    stats: { thrust: 0.045, spool: -0.02, fuel: 0.12, heat: 0.08, wear: -0.1, mass: 0.03 } },
};
/** What the milder ones breathe out of, whoever made them. */
export const TAILPIPE = { name: 'Quiet tailpipe', maker: 'stock', price: 90, made: true, blurb: 'Made so the neighbours can sleep. There is an afterburner in there, if you ask it twice.',
  look: { nozzle: 'plain', nozzleLength: 0.8 }, stats: { reheat: -0.25, reheatFuel: -0.3, reheatHeat: -0.2, mass: -0.01 } };
const quiet = (/** @type {string} */ engine) => ENGINES[engine].flow < 90;
/** An engine a maker already had in the catalogue (parts.js), by the kind it stands for. */
const HOUSE_ENGINES = { luxury: { touring: 'landau' } };

/** What is behind the doors. comfort: its weight, as a share of a stock frame's. price: on top of the metal. */
export const TRIMS = {
  bare: { comfort: 0.08, price: 0 }, plain: { comfort: 0.15, price: 90 }, smart: { comfort: 0.21, price: 220 }, plush: { comfort: 0.27, price: 380 },
};
/** What every seat past the first two weighs. */
const SEAT = 0.012;

/** @type {Record<string, { name: string, says: string, maker: string, style: string, size: string, engine: string, trim: string, colours: [string, string], extras?: string[], cup?: string, racer?: string }>} */
export const RANGE = {
  errand: { name: 'Errand', maker: 'sixpenny', style: 'city', size: 'medium', engine: 'thrifty', trim: 'bare', colours: ['#8ccbb4', '#f4ecd8'],
    says: 'It fits in the gap. It fits in most gaps. Priced to the penny, and it is not many pennies.',
    cup: 'Small machines, small prizes, enormous arguments about parking.' },
  ticket: { name: 'Ticket', maker: 'sixpenny', style: 'tandem', size: 'medium', engine: 'thrifty', trim: 'bare', colours: ['#f0c75a', '#f7f0de'],
    says: 'One seat behind the other, so it slips past the queue on hardly any fuel.',
    cup: 'Slim enough to race three abreast, and they do.' },
  halfday: { name: 'Half Day', maker: 'mabbott', style: 'pocket', size: 'medium', engine: 'thrifty', trim: 'plain', colours: ['#b9c2c4', '#4b565c'],
    says: 'A Regular with less of it. Nobody was ever told off for buying one.',
    cup: 'A tidy little meeting for a tidy little machine. Somebody brings a flask.' },
  fidget: { name: 'Fidget', maker: 'nettle', style: 'pocket', size: 'medium', engine: 'sporting', trim: 'bare', colours: ['#e8d21f', '#1f2326'], extras: ['stripe'],
    says: 'Goes home the long way, and will not sit still at the lights.',
    cup: 'Nobody in this one has ever waited for a gap.' },
  regular: { name: 'Regular', maker: 'mabbott', style: 'hatch', size: 'medium', engine: 'town', trim: 'plain', colours: ['#5f8fae', '#d9dcd8'],
    says: 'You have parked next to three of them today. It starts every morning.',
    cup: 'The most common machine there is, driven by people who are sick of being told so.' },
  oddjob: { name: 'Odd Job', maker: 'fairweather', style: 'van', size: 'small', engine: 'town', trim: 'plain', colours: ['#d98a3a', '#efe6d2'], extras: ['rails'],
    says: 'Folds flat, slides open, clips together. Six jobs, one payment.',
    cup: 'Empty the back first. Last year somebody raced with a ladder in.' },
  doorstep: { name: 'Doorstep', maker: 'tuckwell', style: 'van', size: 'medium', engine: 'town', trim: 'bare', colours: ['#2f5583', '#f0e6cc'],
    says: 'Big doors, a flat floor and somebody\'s name on the side. It pays for itself.',
    cup: 'Vans. Flat out. Deliveries resume on Monday.' },
  outing: { name: 'Outing', maker: 'tuckwell', style: 'carrier', size: 'medium', engine: 'touring', trim: 'plain', colours: ['#7d2f36', '#f0e6cc'],
    says: 'The van, with windows. Everybody fits, and so does the dog.',
    cup: 'Seven seats, one pilot. It is the only time they get it to themselves.' },
  seaside: { name: 'Seaside', maker: 'fairweather', style: 'estate', size: 'medium', engine: 'town', trim: 'plain', colours: ['#4c9aa8', '#f2e9d6'], extras: ['rails'],
    says: 'All boot and folding seats. Room for the deckchairs, just in case.',
    cup: 'Named for the seaside, held nowhere near it.' },
  detour: { name: 'Detour', maker: 'fairweather', style: 'pocket', size: 'large', engine: 'sporting', trim: 'plain', colours: ['#c8452e', '#f2e9d6'], extras: ['wing'],
    says: 'It makes the shopping take longer. Nobody can say what the wing is for.',
    cup: 'Every one of them has the wing, and every one of them has a theory about it.' },
  weekday: { name: 'Weekday', maker: 'luxury', style: 'saloon', size: 'medium', engine: 'touring', trim: 'plush', colours: ['#2a2036', '#c9b27a'],
    says: 'For when you own a Weekender and it is Tuesday.',
    cup: 'Quiet, courteous, and settled in the last bend.' },
  quorum: { name: 'Quorum', maker: 'eisling', style: 'saloon', size: 'medium', engine: 'sporting', trim: 'plush', colours: ['#4f6472', '#c9d1d6'],
    says: 'A saloon for the passenger in the back. Somebody else is flying.',
    cup: 'For once the owners fly their own. It shows, but they are improving.' },
  elope: { name: 'Elope', maker: 'nettle', style: 'roadster', size: 'medium', engine: 'town', trim: 'bare', colours: ['#e2603a', '#f4efe4'],
    says: 'Two seats, no roof, and no room for anybody else.',
    cup: 'Hats off, goggles on. Nobody has a roof to hide under.' },
  bonus: { name: 'Bonus', maker: 'redline', style: 'coupe', size: 'medium', engine: 'sporting', trim: 'smart', colours: ['#e9e6de', '#c81e18'],
    says: 'The bonus came in. There are back seats, if anybody asks.',
    cup: 'Racing for people who told somebody at home they were at work.' },
  verdict: { name: 'Verdict', maker: 'eisling', style: 'berlinetta', size: 'small', engine: 'sporting', trim: 'smart', colours: ['#8fc4b4', '#20443f'],
    says: 'It is quicker, and they have the figures.',
    cup: 'Everybody arrives with figures. One of them is right.' },
  alibi: { name: 'Alibi', maker: 'redline', style: 'berlinetta', size: 'medium', engine: 'mighty', trim: 'smart', colours: ['#23262b', '#d2201a'],
    says: 'Two seats, a roof and far too much engine. You were never there.',
    cup: 'Far too much engine, five times over. Stand well back.' },
  sabbatical: { name: 'Sabbatical', maker: 'eisling', style: 'tourer', size: 'medium', engine: 'touring', trim: 'plush', colours: ['#b8c7cc', '#46565e'],
    says: 'A long way, very fast, with nothing to report.',
    cup: 'A long way in very little time, in complete silence, until somebody leans on you.' },
};

/* ---------- What follows from a description ---------- */

const round10 = (/** @type {number} */ v) => Math.round(v / 10) * 10;
const cap = (/** @type {string} */ s) => s[0].toUpperCase() + s.slice(1);
/** The race bodywork of a model that has any. */
export const raceId = (/** @type {string} */ id) => `${id}Race`;
export const isGT = (/** @type {string} */ id) => STYLES[RANGE[id].style].races === 'gt';
const engineOf = ({ maker, engine }) => HOUSE_ENGINES[maker]?.[engine] ?? maker + cap(engine);
const racerName = (/** @type {string} */ id) => RANGE[id].racer ?? `${RANGE[id].name} ${isGT(id) ? 'GT' : 'Touring'}`;

/** What Wintermere charges, who had a catalogue of their own already (parts.js, as `luxury`). */
const LUXURY = 1.35;
const dear = (/** @type {string} */ maker) => ROAD_MAKERS[maker]?.dear ?? LUXURY;
/** What a road body costs: its metal by the square unit, and its trim. A machine that hasn't been drawn yet goes by a middling one. */
const hullPrice = (id) => round10((140 + 13 * (BODIES[id] ?? [0, 0, 26])[2] + TRIMS[RANGE[id].trim].price) * dear(RANGE[id].maker));
const comfortOf = ({ style, trim }) => Math.round((TRIMS[trim].comfort + SEAT * Math.max(0, STYLES[style].seats - 2)) * 1000) / 1000;

/** Every body there is to draw: { hull: { id, race } }. */
export const RANGE_BODIES = Object.fromEntries(Object.keys(RANGE).flatMap((id) => [[id, { id, race: false }], ...(isGT(id) ? [[raceId(id), { id, race: true }]] : [])]));

/** The hulls, for parts.js: the one it is sold with and, for a GT, its race bodywork. */
export const rangeHulls = () => Object.fromEntries(Object.entries(RANGE_BODIES).map(([hull, { id, race }]) => {
  const { name, maker, style, size, says } = RANGE[id], [long, , wide] = SIZES[size].scale, stats = SIZES[size].stats, price = hullPrice(id);
  const look = { spacing: STYLES[style].apart, distance: 7 + 0.4 * (long - 1), tether: 'cables', coupling: 'cable', shape: 'needle', length: 4 * long, width: 0.85 * wide };
  return [hull, race
    ? { name: racerName(id), maker, price: round10(1500 + 1.5 * price), made: true, blurb: `Every panel of a ${name}, made again in carbon. Lighter, lower and much easier to break.`, look, stats: { ...stats, draft: 0.5, toughness: -0.06, cockpitDamage: 1.25 } }
    : { name, maker, price, made: true, blurb: says, look, stats: { ...stats, ...(STYLES[style].races === 'gt' ? { draft: 0.2 } : {}) } }];
}));

/** The engines the range uses, for parts.js: the same kind from two makers is two engines, in two makers' cowls. */
export const rangeEngines = () => Object.fromEntries(Object.values(RANGE).filter(({ maker, engine }) => !HOUSE_ENGINES[maker]?.[engine]).map((it) => {
  const { name, price, flow, length, radius, says, stats } = ENGINES[it.engine];
  return [engineOf(it), { name: `${ROAD_MAKERS[it.maker].short} ${name}`, maker: it.maker, price: round10(price * dear(it.maker)), made: true, blurb: says, flow, look: { length, bodyRadius: radius }, stats }];
}));

/** The makers of the range who sell nothing else, for makerLooks.js: their engines come in cowls of their own, with the tank under a blister. */
export const cowled = (/** @type {string} */ maker) => Object.hasOwn(ROAD_MAKERS, maker);

/** What each body is made of, for shapes.js: { hull: material }. */
export const rangeMetal = () => Object.fromEntries(Object.entries(RANGE_BODIES).map(([hull, { id, race }]) => [hull, race ? 'carbon' : STYLES[RANGE[id].style].metal]));

/** Whose each body is, for kitbash.js: { hull: maker }. */
export const rangeFamily = () => Object.fromEntries(Object.entries(RANGE_BODIES).map(([hull, { id }]) => [hull, RANGE[id].maker]));

/** The models, for roadMachines.js, cheapest first. What each step costs goes by how much there is to do. */
export const rangeModels = () => Object.fromEntries(Object.entries(RANGE).map(([id, it]) => {
  const gt = isGT(id), comfort = comfortOf(it), [base, accent] = it.colours;
  return [id, {
    name: it.name, maker: it.maker, racer: racerName(id), says: it.says, cup: it.cup, hulls: gt ? [id, raceId(id)] : [id], comfort, races: STYLES[it.style].races,
    parts: { engines: engineOf(it), compressor: 'stock', intakes: 'bellmouth', nozzle: quiet(it.engine) ? 'tailpipe' : 'standard', flaps: 'thermostat', airBrakes: 'petals', fins: 'swept', tank: 'standard', water: 'none' },
    steps: { strip: round10(290 + 700 * comfort), ...(gt ? { shell: null } : {}), systems: gt ? 1100 : 750, papers: gt ? 400 : 250 },
    livery: { base, accent, trim: '#8d9296', pattern: 'plain', number: 1, font: 'race', metal: 0.2, wear: 0 },
  }];
}));
