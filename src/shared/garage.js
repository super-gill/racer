/**
 * Credits, owned parts and the junk yard: the garage. Free play (the workshop and every
 * preset) keeps every part unlocked. The garage pod is the one you pay for: it can only fit parts you
 * own, and racing it is what earns credits.
 *
 *   credits   earned from races in the garage pod (prize by place, scaled by the AI difficulty)
 *   items     the parts you own, each { id, slot, part, cond, used, roll }. cond is its condition, 0.1 to 1;
 *             used marks one that has raced or was bought used (repaired to 100% it still isn't new);
 *             a Backyard part keeps the roll it came with, for good.
 *   fitted    which owned part is in each slot ('none' for the free "None" fins or air brakes, null if
 *             the part was scrapped and nothing has replaced it)
 *   shop      the junk yard's small ads: used parts from every maker, and all the Backyard scrap there is.
 *             New ads come every SHOP_RESTOCK_RACES paid races. New parts are sold by mail order (shops.js).
 *   look      the garage pod's trims, auto-flap target and livery (free to change)
 *
 * A used part is cheaper because it is already worn (parts.js WEAR). Racing damages and wears the fitted
 * parts (career.js); repairs here put them right for credits. The career save (career.js) is this garage
 * plus results, the season and running costs.
 *
 * Data only, no browser storage (client/careerStore.js keeps it), so the tests can run it.
 */
import { PARTS, MAKERS, SLOT_KEYS, BASE_PARTS, ROLL_MAX, COND_MIN, partStats } from './parts.js';
import { podRating, STOCK_RATING } from './podBuild.js';
import { PRESETS, sanitizeSpec, clone } from './podPresets.js';
import { sanitizeDifficulty } from './ai.js';

export const STARTING_CREDITS = 600;
export const SHOP_SIZE = 12;
export const SHOP_RESTOCK_RACES = 3;

/** What a new part costs, before its maker: the engines are the big buy. */
const SLOT_PRICE = { engines: 900, compressor: 500, intakes: 350, nozzle: 450, flaps: 300, airBrakes: 250,
  fins: 250, rigging: 300, cockpit: 300, plating: 350, tank: 200 };
/** Makers: Vellani's racing parts are the ones to save up for, Backyard scrap is cheap. */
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

/** What a part costs new. roll: a Backyard part's (without it, the price of an ordinary one). */
export function newPrice(slot, id, roll) {
  if (isFreePart(slot, id)) return 0;
  const { maker } = PARTS[slot][id], standard = id === BASE_PARTS[slot] && maker !== 'stock';
  return round10(SLOT_PRICE[slot] * (standard ? STANDARD_PRICE : MAKER_PRICE[maker]) + LUCK_PRICE * luck(slot, id, roll));
}

/** What a part costs at a condition: used goes for 41% (worn) to 74% (barely used) of new, 80% if fully repaired. */
export function priceAt(slot, id, cond, used = cond < 1, roll) {
  const price = newPrice(slot, id, roll);
  return !used ? price : round10(price * (0.2 + 0.6 * cond));
}

/** What the junk yard pays for a part you own: half what it would sell it for. */
export const sellPrice = (item) => round10(priceAt(item.slot, item.part, item.cond, item.used, item.roll) * 0.5);

/** Words for a part's condition: 'New', 'Used, 72%' or 'Repaired, 100%'. */
export const condWords = ({ cond, used }) => (cond < 1 ? `Used, ${Math.round(cond * 100)}%` : used ? 'Repaired, 100%' : 'New');

/** An owned part's or a listing's stats: rolled (Backyard) and worn to its condition. */
export const itemStats = (item) => partStats(item.slot, PARTS[item.slot][item.part], item.roll, item.cond);

/** A repeatable random number source (mulberry32), so a shop's stock follows from its seed. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** How often each maker turns up in the junk yard: mostly scrap and surplus, a racing part now and then. */
const YARD_MIX = { backyard: 4, stock: 2.5, garrison: 2.5, deepcut: 2.5, vellani: 1 };

/**
 * A fresh page of ads for the junk yard: SHOP_SIZE used parts, at least one for every slot, from any maker, at
 * 35% to 90%. A Backyard part's roll is fixed in the ad, so what you see is what you get.
 */
export function stockShop(seed) {
  const r = rng(seed);
  const slots = [...SLOT_KEYS];
  for (let i = slots.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [slots[i], slots[j]] = [slots[j], slots[i]]; }
  while (slots.length < SHOP_SIZE) slots.push(SLOT_KEYS[Math.floor(r() * SLOT_KEYS.length)]);
  return slots.map((slot, i) => {
    const ids = Object.keys(PARTS[slot]).filter((id) => !isFreePart(slot, id));
    let at = r() * ids.reduce((sum, id) => sum + YARD_MIX[PARTS[slot][id].maker], 0);
    const part = ids.find((id) => (at -= YARD_MIX[PARTS[slot][id].maker]) < 0) ?? ids[0];
    const cond = round2(0.35 + r() * 0.55);
    const roll = PARTS[slot][part].roll ? 1 + Math.floor(r() * ROLL_MAX) : undefined;
    const listing = { id: `${AD_ID}${seed}-${i}`, slot, part, cond, price: priceAt(slot, part, cond, true, roll) };
    return roll ? { ...listing, roll } : listing;
  });
}
/** What an ad's id starts with. The junk shop before v0.42 used 's', and its stock isn't these ads. */
const AD_ID = 'y';

const newShopSeed = () => 1 + Math.floor(Math.random() * 0x7fffffff);

/**
 * What a new career's pod differs in from the stock one: heavy mining and army surplus. Slow, tough and steady,
 * and worn to STARTER_COND, so the junk yard's ordinary parts are a step up from the first race.
 */
const STARTER_PARTS = { engines: 'haulmaster', airBrakes: 'slab', fins: 'quad', rigging: 'struts', cockpit: 'tub' };
export const STARTER_COND = 0.85;

/** A new garage: some credits, a worn and heavy pod (STARTER_PARTS), and a stocked shop. */
export function newGarage(shopSeed = newShopSeed()) {
  const g = { credits: STARTING_CREDITS, nextId: 1, items: [], fitted: {},
    shop: { seed: shopSeed, racesLeft: SHOP_RESTOCK_RACES, stock: stockShop(shopSeed) },
    look: defaultLook(), races: 0, earned: 0 };
  for (const slot of SLOT_KEYS) g.fitted[slot] = addItem(g, { slot, part: STARTER_PARTS[slot] ?? BASE_PARTS[slot], cond: STARTER_COND }).id;
  return g;
}

function defaultLook() {
  const ref = PRESETS['Redline Special'];
  return { trim: clone(ref.trim), flaps: { target: ref.flaps.target }, livery: { ...clone(ref.livery), number: 1, wear: 0.5 } };
}

/** Puts a part on the rack.
 * @param {any} g the garage or career
 * @param {{ slot: string, part: string, cond: number, used?: boolean, roll?: number }} item */
export function addItem(g, { slot, part, cond, used = cond < 1, roll }) {
  const item = { id: `p${g.nextId++}`, slot, part, cond, used };
  if (PARTS[slot][part].roll) item.roll = roll ?? 1;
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
  const parts = {}, rolls = {}, cond = {};
  for (const slot of SLOT_KEYS) {
    const item = fittedItem(g, slot);
    parts[slot] = item ? item.part : g.fitted[slot] === 'none' ? 'none' : BASE_PARTS[slot];
    if (!item && g.fitted[slot] !== 'none') cond[slot] = COND_MIN;
    if (item?.roll) rolls[slot] = item.roll;
    if (item && item.cond < 1) cond[slot] = item.cond;
  }
  return sanitizeSpec({ ...clone(g.look), parts, rolls, cond });
}

/**
 * The garage pod's spec with another part in one slot: item is anything with a part, cond and maybe a roll
 * (an owned part, an ad, a new part), or 'none'. For comparing before you fit or buy; changes nothing.
 */
export const specWith = (g, slot, item) => specWithAll(g, [item === 'none' ? { slot, part: 'none', cond: 1 } : { ...item, slot }]);

/** The garage pod's spec with several other parts on it, each { slot, part, cond, roll? }. The last one for a slot counts. */
export function specWithAll(g, items) {
  const spec = garageSpec(g), parts = { ...spec.parts }, rolls = { ...spec.rolls }, cond = { ...spec.cond };
  for (const item of items) {
    parts[item.slot] = item.part;
    delete rolls[item.slot];
    delete cond[item.slot];
    if (item.roll) rolls[item.slot] = item.roll;
    if (item.cond < 1) cond[item.slot] = item.cond;
  }
  return sanitizeSpec({ ...spec, parts, rolls, cond });
}

/** The parts you own that aren't fitted: what is on the racks. */
export const spareItems = (g, slot = null) => g.items.filter((it) => g.fitted[it.slot] !== it.id && (!slot || it.slot === slot));

/** Fits an owned part (by item id) or a free "None" in a slot. Returns false if you can't. */
export function fitItem(g, slot, id) {
  if (id === 'none' ? !isFreePart(slot, 'none') : !g.items.some((it) => it.id === id && it.slot === slot)) return false;
  g.fitted[slot] = id;
  return true;
}

/** Buys a part from the junk yard's ads: it joins your parts (not fitted). { ok, text }. */
export function buyListing(g, listingId) {
  const listing = g.shop.stock.find((l) => l.id === listingId);
  if (!listing) return { ok: false, text: 'That part has gone' };
  if (listing.price > g.credits) return { ok: false, text: `Not enough credits: it costs ${listing.price} cr` };
  g.credits -= listing.price;
  g.shop.stock = g.shop.stock.filter((l) => l !== listing);
  const item = addItem(g, listing);
  return { ok: true, item, text: `Bought ${PARTS[listing.slot][listing.part].name} for ${listing.price} cr` };
}

/** Sells a part you own to the junk yard. A fitted part has to come off first. { ok, text }. */
export function sellItem(g, itemId) {
  const item = g.items.find((it) => it.id === itemId);
  if (!item) return { ok: false, text: 'You don\'t own that part' };
  if (g.fitted[item.slot] === item.id) return { ok: false, text: 'Fit something else in that slot first' };
  const price = sellPrice(item);
  g.credits += price;
  g.items = g.items.filter((it) => it !== item);
  return { ok: true, text: `Sold ${PARTS[item.slot][item.part].name} for ${price} cr` };
}

/** What it costs to repair a part to 100%, in steps of 5 cr. 0 if there is nothing to repair. */
export const repairCost = (item) => (item.cond >= 1 ? 0 : Math.max(5, Math.ceil(repairPrice(item, 1 - item.cond) / 5) * 5));
const repairPrice = (item, amount) => newPrice(item.slot, item.part, item.roll) * REPAIR_RATE * amount;

/** Repairs a part you own to 100%, or as far as your credits go. { ok, text }. */
export function repairItem(g, itemId) {
  const item = g.items.find((it) => it.id === itemId);
  if (!item || item.cond >= 1) return { ok: false, text: 'Nothing to repair' };
  const name = PARTS[item.slot][item.part].name, full = repairCost(item);
  if (g.credits >= full) {
    g.credits -= full;
    item.cond = 1;
    return { ok: true, text: `Repaired ${name} for ${full} cr` };
  }
  const cond = Math.min(0.99, Math.floor((item.cond + g.credits / repairPrice(item, 1)) * 100) / 100);
  if (cond <= item.cond) return { ok: false, text: `Not enough credits: repairing it costs ${full} cr` };
  const cost = g.credits;
  g.credits = 0;
  item.cond = cond;
  return { ok: true, text: `Repaired ${name} to ${Math.round(cond * 100)}% for your last ${cost} cr` };
}

const replacementItem = (slot) => ({ slot, part: BASE_PARTS[slot], cond: REPLACEMENT_COND });
export const replacementPrice = (slot) => priceAt(slot, BASE_PARTS[slot], REPLACEMENT_COND);

/** Buys and fits a reconditioned stock part in a slot that has nothing in it. { ok, text }. */
export function buyReplacement(g, slot) {
  if (g.fitted[slot] !== null) return { ok: false, text: 'That slot already has a part' };
  const price = replacementPrice(slot), name = PARTS[slot][BASE_PARTS[slot]].name;
  if (price > g.credits) return { ok: false, text: `Not enough credits: a ${name} costs ${price} cr` };
  g.credits -= price;
  g.fitted[slot] = addItem(g, replacementItem(slot)).id;
  return { ok: true, text: `Fitted a reconditioned ${name} for ${price} cr` };
}

const emptySlots = (g) => SLOT_KEYS.filter((slot) => g.fitted[slot] === null);
const fittedItems = (g) => SLOT_KEYS.map((slot) => fittedItem(g, slot)).filter(Boolean);

/** What it costs to fill every empty slot and repair every fitted part to 100%. 0 if the pod is perfect. */
export function fixCost(g) {
  return emptySlots(g).reduce((sum, slot) => sum + replacementPrice(slot) + repairCost(replacementItem(slot)), 0)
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
  return round10(base * (win ? win / PRIZES[0] : DIFFICULTY_PAY[sanitizeDifficulty(difficulty)]));
}

/**
 * Pays a career race and counts it towards the junk yard's new ads. share: how much of the prize is yours.
 * Returns { prize, restocked }.
 */
export function awardRace(g, { place, out, difficulty, win = null, share = 1 }, shopSeed = newShopSeed()) {
  const prize = round10(prizeFor(place, out, difficulty, win) * share);
  g.credits += prize;
  g.earned += prize;
  g.races += 1;
  g.shop.racesLeft -= 1;
  const restocked = g.shop.racesLeft <= 0;
  if (restocked) g.shop = { seed: shopSeed, racesLeft: SHOP_RESTOCK_RACES, stock: stockShop(shopSeed) };
  return { prize, restocked };
}

const isCount = (v) => Number.isInteger(v) && v >= 0;
const validPart = (slot, id) => SLOT_KEYS.includes(slot) && typeof id === 'string' && Object.hasOwn(PARTS[slot], id) && !isFreePart(slot, id);
const validCond = (c) => (typeof c === 'number' && Number.isFinite(c) ? round3(Math.min(1, Math.max(COND_MIN, c))) : 1);
const validRoll = (r) => (Number.isInteger(r) ? Math.min(ROLL_MAX, Math.max(1, r)) : 1);

/**
 * A safe garage from a saved one (or a new garage). Unknown parts are dropped; a slot left with
 * nothing valid fitted gets an owned part, or a new stock part if you own none for it. A slot saved as empty
 * (null: its part was scrapped) stays empty.
 */
export function sanitizeGarage(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.items)) return newGarage();
  const g = { credits: isCount(raw.credits) ? raw.credits : 0, nextId: 1, items: [], fitted: {},
    shop: null, look: null, races: isCount(raw.races) ? raw.races : 0, earned: isCount(raw.earned) ? raw.earned : 0 };
  const ids = new Set();
  for (const it of Array.isArray(raw.items) ? raw.items : []) {
    if (!it || !validPart(it.slot, it.part) || typeof it.id !== 'string' || ids.has(it.id)) continue;
    ids.add(it.id);
    const item = { id: it.id.slice(0, 16), slot: it.slot, part: it.part, cond: validCond(it.cond), used: it.used === true || validCond(it.cond) < 1 };
    if (PARTS[it.slot][it.part].roll) item.roll = validRoll(it.roll);
    g.items.push(item);
  }
  const maxId = Math.max(0, ...g.items.map((it) => parseInt(it.id.slice(1), 10) || 0));
  g.nextId = Math.max(isCount(raw.nextId) ? raw.nextId : 1, maxId + 1);
  for (const slot of SLOT_KEYS) {
    const want = raw.fitted?.[slot];
    if (want === null) { g.fitted[slot] = null; continue; }
    if (!fitItem(g, slot, want)) {
      const owned = g.items.find((it) => it.slot === slot);
      g.fitted[slot] = (owned ?? addItem(g, { slot, part: BASE_PARTS[slot], cond: 1 })).id;
    }
  }
  const shop = raw.shop;
  const seed = Number.isInteger(shop?.seed) && shop.seed > 0 ? shop.seed : newShopSeed();
  // The stock is rebuilt from its seed (so prices can't be edited), less what was already bought.
  // A junk shop from before the yard (v0.41) has other parts under other ids: it gets the yard's ads in full.
  const saved = Array.isArray(shop?.stock) ? shop.stock.map((l) => String(l?.id)) : null;
  const keep = saved && !saved.some((id) => !id.startsWith(AD_ID)) ? new Set(saved) : null;
  g.shop = { seed, racesLeft: Number.isInteger(shop?.racesLeft) ? Math.min(SHOP_RESTOCK_RACES, Math.max(1, shop.racesLeft)) : SHOP_RESTOCK_RACES,
    stock: stockShop(seed).filter((l) => !keep || keep.has(l.id)) };
  // The look goes through the spec sanitizer, which knows every livery field's range.
  const look = sanitizeSpec({ ...defaultLook(), ...(raw.look && typeof raw.look === 'object' ? raw.look : {}) });
  g.look = { trim: look.trim, flaps: { target: look.flaps.target }, livery: look.livery };
  return g;
}

/** For lists: the maker's short name and the part, e.g. 'Warden J4 · Garrison'. */
export const itemName = (item) => `${PARTS[item.slot][item.part].name} · ${MAKERS[PARTS[item.slot][item.part].maker].short}`;
