/**
 * Credits, owned parts and the junk yard: the garage. Free play (the workshop and every
 * preset) keeps every part unlocked. The garage pod is the one you pay for: it can only fit parts you
 * own, and racing it is what earns credits.
 *
 *   credits   earned from races in the garage pod (prize by place, scaled by the AI difficulty)
 *   items     the parts you own, each { id, slot, part, cond, used, roll }. cond is its condition, 0.1 to 1;
 *             used marks one that has raced or was bought used (repaired to 100% it still isn't new);
 *             a Backyard part keeps the roll it came with, for good.
 *             An engine that has been built (engineBuild.js) also has build, its two pieces and their settings:
 *             { burner, turbine, set }, each piece { part, cond, used, roll? }. Its own part and roll are its
 *             burner's, its cond the average of the two. An engine can have a name of yours too.
 *             loan marks a part lent by the maker you fly for (deals.js): always as new, never sold or opened up.
 *             bound marks one that is part of a legendary pod itself: it never comes off, and no crash scraps it.
 *   pieces    burners and turbines on the shelf, out of any engine: { id, kind, part, cond, used, roll? }
 *             A pod's hull is one of these too, but never a spare: it comes and goes with the pod, or is traded in
 *             for another (career.js tradeHull).
 *   fitted    which owned part is in each slot ('none' for the free "None" fins or air brakes, null if
 *             the part was scrapped and nothing has replaced it)
 *   shop      the junk yard's small ads: used parts from every maker, and all the Backyard scrap there is.
 *             New ads come every SHOP_RESTOCK_RACES paid races. New parts are sold by mail order (shops.js).
 *   look      the garage pod's trims, cooler setting and livery (free to change)
 *   pod       which pod that is: { id, name, body, works }. body is a legendary pod's id (legends.js), works the maker
 *             whose works pod it is (deals.js), both null for any other. One off the used lot (usedLot.js) also has kit, the
 *             recipe for its looks (kitPieces.js), and story, its past in a few words
 *   parked    your other pods, each { id, name, body, works, fitted, look }. Everything here is about the garage pod, the
 *             one you race: podBays.js buys, sells and swaps them. The rack is shared, but not what is on a parked pod
 *   bays      how many ordinary pods there is room for
 *
 * A used part is cheaper because it is already worn (parts.js WEAR). Racing damages and wears the fitted
 * parts (career.js); repairs here put them right for credits. The career save (career.js) is this garage
 * plus results, the season and running costs.
 *
 * Data only, no browser storage (client/careerStore.js keeps it), so the tests can run it.
 */
import { prototypeOf } from './kitbash.js';
import { cleanRecipe } from './kitPieces.js';
import { PARTS, MAKERS, SLOT_KEYS, BASE_PARTS, ROLL_MAX, isSold, COND_MIN, MULTIPLY_STATS, partStats, engineStats } from './parts.js';
import { ENGINE_BENCH, PIECES, PIECE_KINDS, WEAR_SHARE, cleanTuning, noTuning, asSold } from './engineBuild.js';
import { podRating, STOCK_RATING } from './podBuild.js';
import { PRESETS, sanitizeSpec, clone } from './podPresets.js';
import { sanitizeDifficulty } from './ai.js';
import { legendDef, isBodySlot } from './legends.js';
import { MODELS, STEPS, modelOf, isRaceBody } from './roadMachines.js';
import { withHulls, withWaterSlot } from './oldSaves.js';

export const STARTING_CREDITS = 600;
export const SHOP_SIZE = 12;
export const SHOP_RESTOCK_RACES = 3;
/** Wrecked engines in the junk yard's ads while the engine bench is open, on top of SHOP_SIZE: one good piece in each. */
export const SHOP_WRECKS = 2;

/** What a new part costs, before its maker: the engines are the big buy. Hulls have prices of their own (parts.js). */
const SLOT_PRICE = { engines: 900, compressor: 500, intakes: 350, nozzle: 450, flaps: 300, airBrakes: 250,
  fins: 250, tank: 200 };
/**
 * Makers: Vellani's racing parts are the ones to save up for, Backyard scrap is cheap. A part with a price of its own
 * (parts.js) goes by that, so that every slot has steps up from cheap to dear. The makers not listed price everything.
 */
const MAKER_PRICE = { stock: 0.6, garrison: 1.8, deepcut: 2, vellani: 7, backyard: 0.45 };
/** The other makers' parts that every stock pod comes with (BASE_PARTS): made by the thousand, so cheap. */
const STANDARD_PRICE = 0.9;
/** A lucky roll isn't scrap: what a Backyard part costs on top for every point it would add to a stock pod's rating. */
const LUCK_PRICE = 40;
const luck = (slot, id, roll) => (roll == null || !PARTS[slot][id].roll ? 0
  : Math.max(0, podRating(sanitizeSpec({ ...PRESETS['Redline Special'], parts: { ...BASE_PARTS, [slot]: id }, rolls: { [slot]: roll } })) - STOCK_RATING));

/** Prize money by finishing place (1st first); further back gets PRIZE_REST, out of the race PRIZE_OUT. */
export const PRIZES = [300, 220, 170, 130, 100, 80];
export const PRIZE_REST = 60;
export const PRIZE_OUT = 40;
/** Harder AI pays more, so the easy grid isn't the way to get rich. */
export const DIFFICULTY_PAY = { easy: 0.6, normal: 1, hard: 1.4 };

/** Repairing a part from nothing to 100% costs this share of its new price. */
export const REPAIR_RATE = 0.15;
/** A replacement for a scrapped part is always to be had: the stock part, reconditioned to this. */
export const REPLACEMENT_COND = 0.7;

const round10 = (v) => Math.round(v / 10) * 10;
const round2 = (v) => Math.round(v * 100) / 100;
const round3 = (v) => Math.round(v * 1000) / 1000;

/** True for the free "None" options (no fins, no air brakes): never sold, always yours to fit. */
export const isFreePart = (slot, id) => id === 'none' && Object.hasOwn(PARTS[slot], 'none');
/** What is left in a slot whose part is gone: nothing where a stock pod has nothing either (no water kit), or null, an empty slot to fill before the pod can race. */
export const emptied = (slot) => (isFreePart(slot, BASE_PARTS[slot]) ? 'none' : null);

/** What a part costs new. roll: a Backyard part's (without it, the price of an ordinary one). */
export function newPrice(slot, id, roll) {
  if (isFreePart(slot, id)) return 0;
  const { maker, price } = PARTS[slot][id], standard = id === BASE_PARTS[slot] && maker !== 'stock';
  return round10((price ?? SLOT_PRICE[slot] * (standard ? STANDARD_PRICE : MAKER_PRICE[maker])) + LUCK_PRICE * luck(slot, id, roll));
}

/** The parts of a spec that are parts: not the free "None"s. */
export const partsOf = ({ parts, rolls = {} }) => SLOT_KEYS.filter((slot) => !isFreePart(slot, parts[slot])).map((slot) => ({ slot, part: parts[slot], roll: rolls[slot] }));
/** A whole pod costs this share of its parts bought one by one. */
const WHOLE_PRICE = 0.9;
/** What a whole machine costs new. */
export const wholePrice = (spec) => round10(partsOf(spec).reduce((sum, { slot, part, roll }) => sum + newPrice(slot, part, roll), 0) * WHOLE_PRICE);

/** What a part costs at a condition: used goes for 41% (worn) to 74% (barely used) of new, 80% if fully repaired. */
export function priceAt(slot, id, cond, used = cond < 1, roll) {
  const price = newPrice(slot, id, roll);
  return !used ? price : round10(price * (0.2 + 0.6 * cond));
}

/** What a burner or turbine is worth: half an engine of its kind, in the same condition. Not rounded. */
const piecePrice = ({ part, cond, used, roll }) => priceAt('engines', part, cond, used, roll) / 2;

/** What a part you own or an ad's is worth: priceAt, or what its two pieces are worth in a built engine. */
export const itemPrice = (item) => (item.build ? round10(PIECE_KINDS.reduce((sum, kind) => sum + piecePrice(item.build[kind]), 0))
  : item.kind ? round10(piecePrice(item)) : priceAt(item.slot, item.part, item.cond, item.used, item.roll));

/** What the junk yard pays for a part you own: half what it would sell it for. */
export const sellPrice = (item) => round10(itemPrice(item) * 0.5);

/** Words for a part's condition: 'New', 'Used, 72%' or 'Repaired, 100%'. */
export const condWords = ({ cond, used, loan }) => (loan ? 'On loan, kept as new' : cond < 1 ? `Used, ${Math.round(cond * 100)}%` : used ? 'Repaired, 100%' : 'New');

/** An owned part's or a listing's stats: rolled (Backyard) and worn to its condition. */
export function itemStats(item) {
  if (!item.build) return partStats(item.slot, PARTS[item.slot][item.part], item.roll, item.cond);
  const out = {};
  for (const stats of engineStats(item.build, pieceConds(item.build))) {
    for (const [key, v] of Object.entries(stats)) out[key] = MULTIPLY_STATS.has(key) ? (out[key] ?? 1) * v : (out[key] ?? 0) + v;
  }
  return out;
}
const pieceConds = (build) => Object.fromEntries(PIECE_KINDS.map((kind) => [kind, build[kind].cond]));

/** What a part you own is called: your name for it, what its two pieces are from, or its own name. */
export function itemTitle(item) {
  const name = (id) => PARTS.engines[id].name;
  if (item.kind) return `${name(item.part)} ${PIECES[item.kind].name.toLowerCase()}`;
  if (item.name) return item.name;
  return item.build && item.build.burner.part !== item.build.turbine.part ? `${name(item.build.burner.part)} / ${name(item.build.turbine.part)}`
    : PARTS[item.slot][item.part].name;
}

/** Moves a part to a condition. A built engine's pieces go with it: repairs even out, wear is harder on the turbine. */
export function setCond(item, cond) {
  const { build } = item, change = cond - item.cond;
  if (!build || !change) { item.cond = round3(cond); return; }
  for (const kind of PIECE_KINDS) {
    const piece = build[kind];
    piece.cond = round3(change > 0 ? piece.cond + (1 - piece.cond) * change / (1 - item.cond) : Math.max(COND_MIN, piece.cond + change * WEAR_SHARE[kind]));
    piece.used = true;
  }
  item.cond = meanCond(build);
}
const meanCond = (build) => round3((build.burner.cond + build.turbine.cond) / 2);

/** A repeatable random number source (mulberry32), so a shop's stock follows from its seed. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** How often each maker turns up in the junk yard: mostly scrap and surplus, a racing part now and then. */
const YARD_MIX = { backyard: 5, stock: 2.5, garrison: 2.5, deepcut: 2.5, vellani: 1, shipyard: 1.5, boneyard: 1, coach: 0.6, lab: 0.6 };

/**
 * A fresh page of ads for the junk yard: SHOP_SIZE used parts, at least one for every slot, from any maker, at
 * 35% to 90%. A Backyard part's roll is fixed in the ad, so what you see is what you get. Then, if the
 * engine bench is open, SHOP_WRECKS wrecked engines with one good piece each.
 */
export function stockShop(seed) {
  const r = rng(seed);
  const slots = [...SLOT_KEYS];
  for (let i = slots.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [slots[i], slots[j]] = [slots[j], slots[i]]; }
  while (slots.length < SHOP_SIZE) slots.push(SLOT_KEYS[Math.floor(r() * SLOT_KEYS.length)]);
  const pick = (slot, ids) => {
    let at = r() * ids.reduce((sum, id) => sum + YARD_MIX[PARTS[slot][id].maker], 0);
    return ids.find((id) => (at -= YARD_MIX[PARTS[slot][id].maker]) < 0) ?? ids[0];
  };
  const ads = slots.map((slot, i) => {
    const part = pick(slot, Object.keys(PARTS[slot]).filter((id) => isSold(slot, id)));
    const cond = round2(0.35 + r() * 0.55);
    const roll = PARTS[slot][part].roll ? 1 + Math.floor(r() * ROLL_MAX) : undefined;
    const listing = { id: `${AD_ID}${seed}-${i}`, slot, part, cond, price: priceAt(slot, part, cond, true, roll) };
    return roll ? { ...listing, roll } : listing;
  });
  if (!ENGINE_BENCH.open) return ads;
  // Every engine but the stock one turns up wrecked as often as any other: the racing ones break the most.
  const kinds = Object.keys(PARTS.engines).filter((id) => isSold('engines', id) && PARTS.engines[id].maker !== 'stock');
  for (let i = 0; i < SHOP_WRECKS; i++) {
    const [part] = kinds.splice(Math.floor(r() * kinds.length), 1), good = PIECE_KINDS[Math.floor(r() * 2)];
    const roll = PARTS.engines[part].roll ? 1 + Math.floor(r() * ROLL_MAX) : undefined, conds = [0.7 + r() * 0.22, 0.12 + r() * 0.1].map(round2);
    const piece = (kind) => ({ part, cond: conds[kind === good ? 0 : 1], used: true, ...(roll ? { roll } : {}) });
    const build = { burner: piece('burner'), turbine: piece('turbine'), set: noTuning() };
    const wreck = { id: `${AD_ID}${seed}-${SHOP_SIZE + i}`, slot: 'engines', part, cond: meanCond(build), ...(roll ? { roll } : {}), build, wreck: good };
    ads.push({ ...wreck, price: round10(itemPrice(wreck) * WRECK_PRICE) });
  }
  return ads;
}
/** Nobody wants a wreck: what it costs against the same two pieces sold properly. Above the half that selling pays. */
const WRECK_PRICE = 0.7;
/** What an ad's id starts with. The junk shop before v0.42 used 's', and its stock isn't these ads. */
const AD_ID = 'y';

const newShopSeed = () => 1 + Math.floor(Math.random() * 0x7fffffff);

/**
 * What a new career's pod differs in from the stock one: heavy mining and army surplus. Slow, tough and steady,
 * and worn to STARTER_COND, so the junk yard's ordinary parts are a step up from the first race.
 */
const STARTER_PARTS = { hull: 'faithful', engines: 'haulmaster', airBrakes: 'slab', fins: 'quad' };
export const STARTER_COND = 0.85;

/** What the pod you start with is called. */
export const FIRST_POD = 'Old Faithful';
/** The most pods of your own there can ever be room for, legendary ones aside. */
export const BAYS_MAX = 5;

/** A new garage: some credits, a worn and heavy pod (STARTER_PARTS), and a stocked shop. */
export function newGarage(shopSeed = newShopSeed()) {
  const g = { credits: STARTING_CREDITS, nextId: 1, items: [], pieces: [], fitted: {},
    shop: { seed: shopSeed, racesLeft: SHOP_RESTOCK_RACES, stock: stockShop(shopSeed), wrecks: ENGINE_BENCH.open, podGone: false },
    look: defaultLook(), races: 0, earned: 0, pod: { id: 'k0', name: FIRST_POD, body: null, works: null }, parked: [], bays: 1 };
  for (const slot of SLOT_KEYS) g.fitted[slot] = emptied(slot) ?? addItem(g, { slot, part: STARTER_PARTS[slot] ?? BASE_PARTS[slot], cond: STARTER_COND }).id;
  return g;
}

export function defaultLook() {
  const ref = PRESETS['Redline Special'];
  return { trim: clone(ref.trim), flaps: { ease: 0 }, livery: { ...clone(ref.livery), number: 1, wear: 0.5 } };
}

/** Puts a part on the rack.
 * @param {any} g the garage or career
 * @param {{ slot: string, part: string, cond: number, used?: boolean, roll?: number, build?: any, name?: string, loan?: boolean, bound?: boolean }} item */
export function addItem(g, { slot, part, cond, used = cond < 1, roll, build, name, loan, bound }) {
  /** @type {any} */
  const item = { id: `p${g.nextId++}`, slot, part, cond, used };
  if (PARTS[slot][part].roll) item.roll = roll ?? 1;
  if (build) item.build = clone(build);
  if (name) item.name = name;
  if (loan) item.loan = true;
  if (bound) item.bound = true;
  g.items.push(item);
  return item;
}

/** The owned part fitted in a slot, or null for a free "None" or a slot with nothing in it. */
export function fittedItem(g, slot) {
  return g.items.find((it) => it.id === g.fitted[slot]) ?? null;
}

/**
 * The garage pod's spec: owned parts (with their rolls and condition) plus the look. Safe to race and send.
 * An empty slot shows as a worn-out stock part: the pod can be looked at but not raced (canRace, career.js).
 */
export function garageSpec(g) {
  const spec = { ...clone(g.look), parts: {}, rolls: {}, cond: {}, body: g.pod?.body, kit: g.pod?.kit ?? prototypeOf(g.pod?.works), prep: g.pod?.prep };
  for (const slot of SLOT_KEYS) {
    const item = fittedItem(g, slot);
    putOn(spec, item ?? { slot, part: g.fitted[slot] === 'none' ? 'none' : BASE_PARTS[slot], cond: g.fitted[slot] === 'none' ? 1 : COND_MIN });
  }
  // The career's part of the paint (deals.js): the maker you fly for and your small sponsors.
  const { brand, banner, ads, ...paint } = spec.livery;
  spec.livery = { ...paint, brand: g.deal?.maker, banner: !!g.deal && g.deal.kind !== 'cash', ads: g.sponsors?.map((s) => s.id) };
  return sanitizeSpec(spec);
}

/** Puts one part on a spec, in place of what was there: { slot, part, cond, roll?, build? }. */
function putOn(spec, { slot, part, cond, roll, build }) {
  spec.parts[slot] = part;
  delete spec.rolls[slot];
  delete spec.cond[slot];
  if (roll) spec.rolls[slot] = roll;
  if (cond < 1) spec.cond[slot] = cond;
  if (slot !== 'engines') return;
  delete spec.build;
  for (const kind of PIECE_KINDS) delete spec.cond[kind];
  if (!build) return;
  const piece = (kind) => ({ part: build[kind].part, ...(build[kind].roll ? { roll: build[kind].roll } : {}) });
  spec.build = { burner: piece('burner'), turbine: piece('turbine'), set: { ...build.set } };
  Object.assign(spec.cond, pieceConds(build));
}

/**
 * The garage pod's spec with another part in one slot: item is anything with a part, cond and maybe a roll
 * (an owned part, an ad, a new part), or 'none'. For comparing before you fit or buy; changes nothing.
 */
export const specWith = (g, slot, item) => specWithAll(g, [item === 'none' ? { slot, part: 'none', cond: 1 } : { ...item, slot }]);

/** The garage pod's spec with several other parts on it, each { slot, part, cond, roll? }. The last one for a slot counts. */
export function specWithAll(g, items) {
  const spec = garageSpec(g);
  for (const item of items) putOn(spec, item);
  return sanitizeSpec(spec);
}

/** Is a part on one of your other pods? */
export const onParked = (g, item) => (g.parked ?? []).some((p) => p.fitted[item.slot] === item.id);
/** The parts you own that aren't on any pod: what is on the racks. */
export const spareItems = (g, slot = null) => g.items.filter((it) => g.fitted[it.slot] !== it.id && (!slot || it.slot === slot) && !onParked(g, it));

/** Fits an owned part (by item id) or a free "None" in a slot. Returns false if you can't. */
export function fitItem(g, slot, id) {
  if (isBodySlot(g.pod?.body, slot)) return g.fitted[slot] === id;
  if (id === 'none' ? !isFreePart(slot, 'none') : !g.items.some((it) => it.id === id && it.slot === slot && !onParked(g, it) && !it.bound)) return false;
  g.fitted[slot] = id;
  return true;
}

/** Buys a part from the junk yard's ads: it joins your parts (not fitted). { ok, text }. */
export function buyListing(g, listingId) {
  const listing = g.shop.stock.find((l) => l.id === listingId);
  if (!listing) return { ok: false, text: 'That part has gone' };
  if (listing.slot === 'hull') return { ok: false, text: 'A hull is traded in, not put on a rack' };
  if (listing.price > g.credits) return { ok: false, text: `Not enough credits: it costs ${listing.price} cr` };
  g.credits -= listing.price;
  g.shop.stock = g.shop.stock.filter((l) => l !== listing);
  const item = addItem(g, listing);
  return { ok: true, item, text: `Bought ${itemTitle(item)} for ${listing.price} cr` };
}

/** Sells a part you own to the junk yard. A fitted part has to come off first. { ok, text }. */
export function sellItem(g, itemId) {
  const item = g.items.find((it) => it.id === itemId);
  if (!item) return { ok: false, text: 'You don\'t own that part' };
  if (item.loan) return { ok: false, text: 'That part is on loan. It isn\'t yours to sell' };
  if (g.fitted[item.slot] === item.id) return { ok: false, text: 'Fit something else in that slot first' };
  if (onParked(g, item)) return { ok: false, text: 'That part is on another of your frames' };
  const price = sellPrice(item);
  g.credits += price;
  g.items = g.items.filter((it) => it !== item);
  return { ok: true, text: `Sold ${itemTitle(item)} for ${price} cr` };
}

/** What it costs to repair a part (or a loose piece) to 100%, in steps of 5 cr. 0 if there is nothing to repair. */
export const repairCost = (item) => { const full = repairPrice(item); return full > 0 ? Math.max(5, Math.ceil(full / 5) * 5) : 0; };
/** The same, not rounded. A built engine's pieces are charged for each on its own. */
const repairPrice = (item) => (item.build ? PIECE_KINDS.reduce((sum, kind) => sum + repairPrice({ kind, ...item.build[kind] }), 0)
  : newPrice(item.slot ?? 'engines', item.part, item.roll) * (item.kind ? 0.5 : 1) * REPAIR_RATE * (1 - item.cond));

/** Repairs a part or a loose piece you own to 100%, or as far as your credits go. { ok, text }. */
export function repairItem(g, itemId) {
  const item = g.items.find((it) => it.id === itemId) ?? g.pieces.find((it) => it.id === itemId);
  if (!item || !repairCost(item)) return { ok: false, text: 'Nothing to repair' };
  const name = itemTitle(item), full = repairCost(item);
  if (g.credits >= full) {
    g.credits -= full;
    setCond(item, 1);
    return { ok: true, text: `Repaired ${name} for ${full} cr` };
  }
  const cond = Math.min(0.99, Math.floor((item.cond + (1 - item.cond) * g.credits / repairPrice(item)) * 100) / 100);
  if (cond <= item.cond) return { ok: false, text: `Not enough credits: repairing it costs ${full} cr` };
  const cost = g.credits;
  g.credits = 0;
  setCond(item, cond);
  return { ok: true, text: `Repaired ${name} to ${Math.round(cond * 100)}% for your last ${cost} cr` };
}

/* ---------- The engine bench ---------- */

/** The longest name for an engine. */
export const ENGINE_NAME_MAX = 24;
const cleanName = (name) => (typeof name === 'string' ? name.replace(/[^\p{L}\p{N} .,'!?&+-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, ENGINE_NAME_MAX).trim() : '');

const copyPiece = ({ part, cond, used, roll }) => ({ part, cond, used, ...(roll ? { roll } : {}) });
/** One piece of an engine you own: { part, cond, used, roll? }. An engine as its maker sold it has two alike. */
export const pieceOf = (item, kind) => copyPiece(item.build ? item.build[kind] : item);

/** Everything a kind of piece can come from for work on an engine (its id, or null for a new one): [{ id, item, piece }]. The engine's own first, then the shelf, then spare engines. */
export function pieceSources(g, kind, into = null) {
  const own = g.items.find((it) => it.id === into && !it.loan);
  return [...(own ? [own] : []), ...g.pieces.filter((p) => p.kind === kind), ...spareItems(g, 'engines').filter((it) => it !== own && !it.loan)]
    .map((item) => ({ id: item.id, item, piece: item.kind ? copyPiece(item) : pieceOf(item, kind) }));
}

/**
 * What the bench would make, without making it: an engine item, or null if a piece isn't there to use.
 * plan: { into, burner, turbine, set, name }. into is the engine worked on, null for a new one from spares; burner and
 * turbine say where each piece comes from, by id (pieceSources).
 */
export function draftEngine(g, { into = null, burner, turbine, set, name }) {
  const own = g.items.find((it) => it.id === into && it.slot === 'engines' && !it.loan);
  if (into && !own) return null;
  const from = (kind, id) => pieceSources(g, kind, into).find((s) => s.id === id)?.piece;
  const b = from('burner', burner), t = from('turbine', turbine), build = b && t && { burner: b, turbine: t, set: cleanTuning(set) };
  if (!build) return null;
  // Two pieces that belong together, equally worn, are simply an engine.
  const plain = asSold(build) && b.cond === t.cond && b.used === t.used, called = cleanName(name);
  return { ...(own ? { id: own.id } : {}), slot: 'engines', part: b.part, cond: meanCond(build), used: b.used || t.used, ...(b.roll ? { roll: b.roll } : {}),
    ...(plain ? {} : { build }), ...(called ? { name: called } : {}) };
}

/** Does a plan change the engine, not only its name? */
export const changesEngine = (g, plan) => {
  const own = g.items.find((it) => it.id === plan.into);
  return !own || PIECE_KINDS.some((kind) => plan[kind] !== own.id) || JSON.stringify(cleanTuning(plan.set)) !== JSON.stringify(cleanTuning(own.build?.set));
};

/**
 * Builds a plan (draftEngine). Pieces left over go on the shelf: the ones taken out of the engine, and the other
 * half of any spare engine that gave one up. An engine worked on keeps its place, on the pod or on the rack.
 * { ok, text, item }.
 */
export function buildEngine(g, plan) {
  const made = draftEngine(g, plan);
  if (!made) return { ok: false, text: 'One of those pieces has gone' };
  const own = g.items.find((it) => it.id === plan.into) ?? null;
  const opened = g.items.filter((it) => it === own || it.id === plan.burner || it.id === plan.turbine);
  const left = opened.flatMap((it) => PIECE_KINDS.filter((kind) => plan[kind] !== it.id).map((kind) => ({ kind, ...pieceOf(it, kind) })));
  g.pieces = g.pieces.filter((p) => p.id !== plan.burner && p.id !== plan.turbine);
  for (const piece of left) g.pieces.push({ id: `${PIECE_ID}${g.nextId++}`, ...piece });
  g.items = g.items.filter((it) => it === own || !opened.includes(it));
  let item = own;
  if (own) {
    for (const key of ['build', 'roll', 'name']) delete own[key];
    Object.assign(own, clone(made));
  } else item = addItem(g, made);
  return { ok: true, item, text: `${itemTitle(item)}: ${own && g.fitted.engines === own.id ? 'on the frame' : 'on the rack'}${left.length ? `. ${left.map(itemTitle).join(' and ')} on the shelf` : ''}` };
}
const PIECE_ID = 'q';

/** Sells a loose burner or turbine to the junk yard. { ok, text }. */
export function sellPiece(g, id) {
  const piece = g.pieces.find((p) => p.id === id);
  if (!piece) return { ok: false, text: 'You don\'t own that piece' };
  const price = sellPrice(piece);
  g.credits += price;
  g.pieces = g.pieces.filter((p) => p !== piece);
  return { ok: true, text: `Sold ${itemTitle(piece)} for ${price} cr` };
}

/** The part a slot's replacement is: the stock one, or a road machine's own until it has its race bodywork. */
export function replacementPart(g, slot) {
  const hull = fittedItem(g, 'hull')?.part;
  return (isRaceBody(hull) ? null : MODELS[modelOf(hull)]?.parts[slot]) ?? BASE_PARTS[slot];
}
const replacementItem = (g, slot) => ({ slot, part: replacementPart(g, slot), cond: REPLACEMENT_COND });
export const replacementPrice = (g, slot) => priceAt(slot, replacementPart(g, slot), REPLACEMENT_COND);

/** Buys and fits a reconditioned part (replacementPart) in a slot that has nothing in it. { ok, text }. */
export function buyReplacement(g, slot) {
  if (g.fitted[slot] !== null) return { ok: false, text: 'That slot already has a part' };
  const price = replacementPrice(g, slot), name = PARTS[slot][replacementPart(g, slot)].name;
  if (price > g.credits) return { ok: false, text: `Not enough credits: a ${name} costs ${price} cr` };
  g.credits -= price;
  g.fitted[slot] = addItem(g, replacementItem(g, slot)).id;
  return { ok: true, text: `Fitted a reconditioned ${name} for ${price} cr` };
}

const emptySlots = (g) => SLOT_KEYS.filter((slot) => g.fitted[slot] === null);
const fittedItems = (g) => SLOT_KEYS.map((slot) => fittedItem(g, slot)).filter(Boolean);

/** What it costs to fill every empty slot and repair every fitted part to 100%. 0 if the pod is perfect. */
export function fixCost(g) {
  return emptySlots(g).reduce((sum, slot) => sum + replacementPrice(g, slot) + repairCost(replacementItem(g, slot)), 0)
    + fittedItems(g).reduce((sum, it) => sum + repairCost(it), 0);
}

/** Fixes the whole pod as far as your credits go: empty slots first, then the most worn parts. { ok, text }. */
export function fixEverything(g) {
  const before = g.credits;
  for (const slot of emptySlots(g)) buyReplacement(g, slot);
  for (const item of fittedItems(g).filter((it) => it.cond < 1).sort((a, b) => a.cond - b.cond)) repairItem(g, item.id);
  const spent = before - g.credits, left = fixCost(g);
  if (!spent) return { ok: false, text: left ? `Not enough credits: fixing it all costs ${left} cr` : 'Nothing to fix' };
  return { ok: true, text: left ? `Spent ${spent} cr. Another ${left} cr would finish the job` : `Fixed everything for ${spent} cr` };
}

/** Prize money for a race: place is 1 for the winner; out = didn't finish. win: what a win pays, in a league's races (season.js), instead of the difficulty's rate. */
export function prizeFor(place, out, difficulty, win = null) {
  const base = out ? PRIZE_OUT : (PRIZES[place - 1] ?? PRIZE_REST);
  return round10(base * (win !== null ? win / PRIZES[0] : DIFFICULTY_PAY[sanitizeDifficulty(difficulty)]));
}

/**
 * Pays a career race and counts it towards the junk yard's new ads. share: how much of the prize is yours. hold: it is
 * worked out but not paid yet (a championship pays when it is over, career.js).
 * Returns { prize, restocked }.
 */
export function awardRace(g, { place, out, difficulty, win = null, share = 1, hold = false }, shopSeed = newShopSeed()) {
  const prize = round10(prizeFor(place, out, difficulty, win) * share);
  if (!hold) { g.credits += prize; g.earned += prize; }
  g.races += 1;
  g.shop.racesLeft -= 1;
  const restocked = g.shop.racesLeft <= 0;
  if (restocked) g.shop = { seed: shopSeed, racesLeft: SHOP_RESTOCK_RACES, stock: stockShop(shopSeed), wrecks: ENGINE_BENCH.open, podGone: false };
  return { prize, restocked };
}

const isCount = (v) => Number.isInteger(v) && v >= 0;
const validPart = (slot, id) => SLOT_KEYS.includes(slot) && typeof id === 'string' && Object.hasOwn(PARTS[slot], id) && !isFreePart(slot, id);
const validCond = (c) => (typeof c === 'number' && Number.isFinite(c) ? round3(Math.min(1, Math.max(COND_MIN, c))) : 1);
const validRoll = (r) => (Number.isInteger(r) ? Math.min(ROLL_MAX, Math.max(1, r)) : 1);

/** A saved piece of an engine, made safe, or null. */
function validPiece(p) {
  if (!p || !validPart('engines', p.part)) return null;
  const cond = validCond(p.cond);
  return copyPiece({ part: p.part, cond, used: p.used === true || cond < 1, roll: PARTS.engines[p.part].roll ? validRoll(p.roll) : undefined });
}
function validBuild(raw) {
  const burner = validPiece(raw?.burner), turbine = validPiece(raw?.turbine);
  return burner && turbine ? { burner, turbine, set: cleanTuning(raw.set) } : null;
}

/**
 * A safe garage from a saved one (or a new garage). Unknown parts are dropped; a slot left with
 * nothing valid fitted gets an owned part, or a new stock part if you own none for it. A slot saved as empty
 * (null: its part was scrapped) stays empty.
 */
export function sanitizeGarage(raw) {
  raw = withWaterSlot(withHulls(raw));
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.items)) return newGarage();
  const g = { credits: isCount(raw.credits) ? raw.credits : 0, nextId: 1, items: [], pieces: [], fitted: {},
    shop: null, look: null, races: isCount(raw.races) ? raw.races : 0, earned: isCount(raw.earned) ? raw.earned : 0 };
  const ids = new Set();
  for (const it of Array.isArray(raw.items) ? raw.items : []) {
    if (!it || !validPart(it.slot, it.part) || typeof it.id !== 'string' || ids.has(it.id)) continue;
    ids.add(it.id);
    const item = { id: it.id.slice(0, 16), slot: it.slot, part: it.part, cond: validCond(it.cond), used: it.used === true || validCond(it.cond) < 1 };
    if (PARTS[it.slot][it.part].roll) item.roll = validRoll(it.roll);
    const build = it.slot === 'engines' && validBuild(it.build), name = it.slot === 'engines' && cleanName(it.name);
    if (build) Object.assign(item, { part: build.burner.part, cond: meanCond(build), used: build.burner.used || build.turbine.used, build });
    if (build) { delete item.roll; if (build.burner.roll) item.roll = build.burner.roll; }
    if (name) item.name = name;
    if (it.loan === true) Object.assign(item, { cond: 1, used: false, loan: true });
    if (it.bound === true) item.bound = true;
    g.items.push(item);
  }
  for (const p of Array.isArray(raw.pieces) ? raw.pieces : []) {
    const piece = validPiece(p);
    if (!piece || !PIECE_KINDS.includes(p.kind) || typeof p.id !== 'string' || !p.id.startsWith(PIECE_ID) || ids.has(p.id)) continue;
    ids.add(p.id);
    g.pieces.push({ id: p.id.slice(0, 16), kind: p.kind, ...piece });
  }
  g.pod = validPod(raw.pod) ?? { id: 'k0', name: FIRST_POD, body: null, works: null };
  const parked = (Array.isArray(raw.parked) ? raw.parked : []).map((p) => ({ raw: p, pod: validPod(p) }))
    .filter(({ pod }, i, all) => pod && pod.id !== g.pod.id && all.findIndex((o) => o.pod?.id === pod.id) === i);
  const maxId = Math.max(0, ...[...g.items, ...g.pieces, g.pod, ...parked.map(({ pod }) => pod)].map((it) => parseInt(it.id.slice(1), 10) || 0));
  g.nextId = Math.max(isCount(raw.nextId) ? raw.nextId : 1, maxId + 1);
  // The other pods first, so that no part ends up on two. A slot of theirs with nothing valid in it is empty.
  g.parked = [];
  for (const { raw: p, pod } of parked) g.parked.push({ ...pod, fitted: savedFit(g, pod, p.fitted, () => null), look: validLook(p.look) });
  g.fitted = savedFit(g, g.pod, raw.fitted, (slot) => (spareItems(g, slot).find((it) => !it.bound) ?? addItem(g, { slot, part: BASE_PARTS[slot], cond: 1 })).id);
  // What is part of a legendary pod is nowhere else, and neither is a hull.
  g.items = g.items.filter((it) => !(it.bound || it.slot === 'hull') || g.fitted[it.slot] === it.id || onParked(g, it));
  g.bays = Math.min(BAYS_MAX, Math.max(1, isCount(raw.bays) ? raw.bays : 1));
  const shop = raw.shop;
  const seed = Number.isInteger(shop?.seed) && shop.seed > 0 ? shop.seed : newShopSeed();
  // The stock is rebuilt from its seed (so prices can't be edited), less what was already bought.
  // A yard from before the wrecked engines (v0.49), or from while the engine bench was shut, gets its two once it is open.
  // A junk shop from before the yard (v0.41) has other parts under other ids: it gets the yard's ads in full.
  const saved = Array.isArray(shop?.stock) ? shop.stock.map((l) => String(l?.id)) : null;
  const keep = saved && !saved.some((id) => !id.startsWith(AD_ID)) ? new Set(saved) : null;
  g.shop = { seed, racesLeft: Number.isInteger(shop?.racesLeft) ? Math.min(SHOP_RESTOCK_RACES, Math.max(1, shop.racesLeft)) : SHOP_RESTOCK_RACES,
    stock: stockShop(seed).filter((l) => !keep || keep.has(l.id) || (l.build && !shop.wrecks)), wrecks: ENGINE_BENCH.open, podGone: false };
  // The look goes through the spec sanitizer, which knows every livery field's range.
  g.look = validLook(raw.look);
  g.shop.podGone = shop?.podGone === true;
  return g;
}

function validLook(raw) {
  const look = sanitizeSpec({ ...defaultLook(), ...(raw && typeof raw === 'object' ? raw : {}) });
  return { trim: look.trim, flaps: { ease: look.flaps.ease }, livery: look.livery };
}

/** The longest past a pod can have. */
const STORY_MAX = 300;
/** Who a saved pod is, made safe, or null. */
function validPod(p) {
  if (!p || typeof p.id !== 'string' || !/^k\d{1,12}$/.test(p.id)) return null;
  const body = legendDef(p.body) ? p.body : null;
  const kit = body ? null : cleanRecipe(p.kit), story = typeof p.story === 'string' ? p.story.slice(0, STORY_MAX) : '';
  const prep = body ? [] : Object.keys(STEPS).filter((step) => Array.isArray(p.prep) && p.prep.includes(step));     // which of them its hull can have had: cleanPrep (garageSpec)
  return { id: p.id, name: body ? legendDef(body).name : cleanName(p.name) || 'Frame', body, works: typeof p.works === 'string' && Object.hasOwn(MAKERS, p.works) ? p.works : null, ...(kit ? { kit } : {}), ...(story ? { story } : {}), ...(prep.length ? { prep } : {}) };
}

/** What is in each slot of a saved pod. other(slot): what goes in one whose part isn't there. A legendary pod always gets its own parts back. */
function savedFit(g, { body }, raw, other) {
  const fitted = {};
  for (const slot of SLOT_KEYS) {
    const want = raw?.[slot], own = isBodySlot(body, slot) ? legendDef(body).parts[slot] : null;
    const item = g.items.find((it) => it.id === want && it.slot === slot && !onParked(g, it) && !!it.bound === !!own);
    if (own) fitted[slot] = isFreePart(slot, own) ? 'none' : (item?.part === own ? item : addItem(g, { slot, part: own, cond: 1, bound: true })).id;
    else fitted[slot] = item ? item.id : emptied(slot) ? 'none' : (want === null && slot !== 'hull') || (want === 'none' && isFreePart(slot, 'none')) ? want : other(slot) ?? (slot === 'hull' ? addItem(g, { slot, part: BASE_PARTS.hull, cond: REPLACEMENT_COND }).id : null);
  }
  return fitted;
}

/** For lists: the maker's short name and the part, e.g. 'Warden J4 · Garrison'. */
export const itemName = (item) => `${itemTitle(item)} · ${MAKERS[PARTS[item.slot][item.part].maker].short}`;
