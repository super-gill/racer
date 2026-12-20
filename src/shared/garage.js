/**
 * Credits, owned parts and the junk shop: the garage. Free play (the workshop's "Free build" and every
 * preset) keeps every part unlocked. The garage pod is the one you pay for: it can only fit parts you
 * own, and racing it is what earns credits.
 *
 *   credits   earned from races in the garage pod (prize by place, scaled by the AI difficulty)
 *   items     the parts you own, each { id, slot, part, cond, roll }. cond is its condition, 0.3 to 1
 *             (1 = new); a Backyard part keeps the roll it came with, for good.
 *   fitted    which owned part is in each slot ('none' for the free "None" fins or air brakes)
 *   shop      the junk shop: one hub stocking a rotating mix from every maker, mostly used, some new.
 *             It restocks every SHOP_RESTOCK_RACES paid races.
 *   look      the garage pod's trims, auto-flap target and livery (free to change)
 *
 * Condition is set when you buy a part and doesn't change yet: a used part is cheaper because it is
 * already worn (parts.js WEAR). Racing wear and repairs can come with career mode.
 *
 * Data only, no browser storage (client/garageStore.js keeps it), so the tests can run it.
 */
import { PARTS, MAKERS, SLOT_KEYS, BASE_PARTS, ROLL_MAX, COND_MIN, partStats } from './parts.js';
import { PRESETS, sanitizeSpec, clone } from './podPresets.js';
import { sanitizeDifficulty } from './ai.js';

export const GARAGE_VERSION = 1;
export const STARTING_CREDITS = 600;
export const SHOP_SIZE = 8;
export const SHOP_RESTOCK_RACES = 3;

/** What a new part costs, before its maker: the engines are the big buy. */
const SLOT_PRICE = { engines: 900, compressor: 500, intakes: 350, nozzle: 450, flaps: 300, airBrakes: 250,
  fins: 250, rigging: 300, cockpit: 300, plating: 350, tank: 200 };
/** Makers: Vellani is the dear one, Backyard scrap is cheap. */
const MAKER_PRICE = { stock: 0.6, garrison: 0.9, deepcut: 1.0, vellani: 1.4, backyard: 0.45 };

/** Prize money by finishing place (1st first); further back gets PRIZE_REST, out of the race PRIZE_OUT. */
export const PRIZES = [300, 220, 170, 130, 100, 80];
export const PRIZE_REST = 60;
export const PRIZE_OUT = 40;
/** Harder AI pays more, so the easy grid isn't the way to get rich. */
export const DIFFICULTY_PAY = { easy: 0.6, normal: 1, hard: 1.4 };

const round10 = (v) => Math.round(v / 10) * 10;
const round2 = (v) => Math.round(v * 100) / 100;

/** True for the free "None" options (no fins, no air brakes): never sold, always yours to fit. */
export const isFreePart = (slot, id) => id === 'none' && Object.hasOwn(PARTS[slot], 'none');

/** What a part costs new. */
export function newPrice(slot, id) {
  if (isFreePart(slot, id)) return 0;
  return round10(SLOT_PRICE[slot] * MAKER_PRICE[PARTS[slot][id].maker]);
}

/** What a part costs at a condition: used goes for 47% (worn) to 74% (barely used) of new. */
export function priceAt(slot, id, cond) {
  return cond >= 1 ? newPrice(slot, id) : round10(newPrice(slot, id) * (0.2 + 0.6 * cond));
}

/** What the junk shop pays for a part you own: half what it would sell it for. */
export const sellPrice = (item) => round10(priceAt(item.slot, item.part, item.cond) * 0.5);

/** Words for a condition: 'New' or 'Used, 72%'. */
export const condWords = (cond) => (cond >= 1 ? 'New' : `Used, ${Math.round(cond * 100)}%`);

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

/**
 * A fresh stock for the shop: SHOP_SIZE parts in different slots, any maker. About a quarter are new
 * (Backyard scrap rarely is); the rest are used, 45% to 90%. A Backyard part's roll is fixed on the
 * shelf, so what you see is what you get.
 */
export function stockShop(seed) {
  const r = rng(seed);
  const slots = [...SLOT_KEYS];
  for (let i = slots.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [slots[i], slots[j]] = [slots[j], slots[i]]; }
  return slots.slice(0, SHOP_SIZE).map((slot, i) => {
    const ids = Object.keys(PARTS[slot]).filter((id) => !isFreePart(slot, id));
    const part = ids[Math.floor(r() * ids.length)];
    const scrap = PARTS[slot][part].maker === 'backyard';
    const cond = r() < (scrap ? 0.1 : 0.25) ? 1 : round2(0.45 + r() * 0.45);
    const listing = { id: `s${seed}-${i}`, slot, part, cond, price: priceAt(slot, part, cond) };
    if (PARTS[slot][part].roll) listing.roll = 1 + Math.floor(r() * ROLL_MAX);
    return listing;
  });
}

const newShopSeed = () => 1 + Math.floor(Math.random() * 0x7fffffff);

/** A new garage: some credits, the Redline Special's stock parts (new), and a stocked shop. */
export function newGarage(shopSeed = newShopSeed()) {
  const g = { v: GARAGE_VERSION, credits: STARTING_CREDITS, nextId: 1, items: [], fitted: {},
    shop: { seed: shopSeed, racesLeft: SHOP_RESTOCK_RACES, stock: stockShop(shopSeed) },
    look: defaultLook(), races: 0, earned: 0 };
  for (const slot of SLOT_KEYS) g.fitted[slot] = addItem(g, { slot, part: BASE_PARTS[slot], cond: 1 }).id;
  return g;
}

function defaultLook() {
  const ref = PRESETS['Redline Special'];
  return { trim: clone(ref.trim), flaps: { target: ref.flaps.target }, livery: { ...clone(ref.livery), number: 1, wear: 0.5 } };
}

function addItem(g, { slot, part, cond, roll }) {
  const item = { id: `p${g.nextId++}`, slot, part, cond };
  if (PARTS[slot][part].roll) item.roll = roll ?? 1;
  g.items.push(item);
  return item;
}

/** The owned part fitted in a slot, or null for a free "None". */
export function fittedItem(g, slot) {
  return g.items.find((it) => it.id === g.fitted[slot]) ?? null;
}

/** The garage pod's spec: owned parts (with their rolls and condition) plus the look. Safe to race and send. */
export function garageSpec(g) {
  const parts = {}, rolls = {}, cond = {};
  for (const slot of SLOT_KEYS) {
    const item = fittedItem(g, slot);
    parts[slot] = item ? item.part : 'none';
    if (item?.roll) rolls[slot] = item.roll;
    if (item && item.cond < 1) cond[slot] = item.cond;
  }
  return sanitizeSpec({ ...clone(g.look), parts, rolls, cond });
}

/** Fits an owned part (by item id) or a free "None" in a slot. Returns false if you can't. */
export function fitItem(g, slot, id) {
  if (id === 'none' ? !isFreePart(slot, 'none') : !g.items.some((it) => it.id === id && it.slot === slot)) return false;
  g.fitted[slot] = id;
  return true;
}

/** Buys a shop listing: it joins your parts (not fitted). { ok, text }. */
export function buyListing(g, listingId) {
  const listing = g.shop.stock.find((l) => l.id === listingId);
  if (!listing) return { ok: false, text: 'That part has gone' };
  if (listing.price > g.credits) return { ok: false, text: `Not enough credits: it costs ${listing.price} cr` };
  g.credits -= listing.price;
  g.shop.stock = g.shop.stock.filter((l) => l !== listing);
  const item = addItem(g, listing);
  return { ok: true, item, text: `Bought ${PARTS[listing.slot][listing.part].name} for ${listing.price} cr` };
}

/** Sells a part you own back to the shop. A fitted part has to come off first. { ok, text }. */
export function sellItem(g, itemId) {
  const item = g.items.find((it) => it.id === itemId);
  if (!item) return { ok: false, text: 'You don\'t own that part' };
  if (g.fitted[item.slot] === item.id) return { ok: false, text: 'Fit something else in that slot first' };
  const price = sellPrice(item);
  g.credits += price;
  g.items = g.items.filter((it) => it !== item);
  return { ok: true, text: `Sold ${PARTS[item.slot][item.part].name} for ${price} cr` };
}

/** Prize money for a race: place is 1 for the winner; out = didn't finish. */
export function prizeFor(place, out, difficulty) {
  const base = out ? PRIZE_OUT : (PRIZES[place - 1] ?? PRIZE_REST);
  return round10(base * DIFFICULTY_PAY[sanitizeDifficulty(difficulty)]);
}

/**
 * Pays a race in the garage pod and counts it towards the shop's restock.
 * Returns { prize, restocked }.
 */
export function awardRace(g, { place, out, difficulty }, shopSeed = newShopSeed()) {
  const prize = prizeFor(place, out, difficulty);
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
const validCond = (c) => (typeof c === 'number' && Number.isFinite(c) ? round2(Math.min(1, Math.max(COND_MIN, c))) : 1);
const validRoll = (r) => (Number.isInteger(r) ? Math.min(ROLL_MAX, Math.max(1, r)) : 1);

/**
 * A safe garage from a saved one (or a new garage). Unknown parts are dropped; a slot left with
 * nothing fitted gets an owned part, or a new stock part if you own none for it, so the pod always races.
 */
export function sanitizeGarage(raw) {
  if (!raw || typeof raw !== 'object' || raw.v !== GARAGE_VERSION) return newGarage();
  const g = { v: GARAGE_VERSION, credits: isCount(raw.credits) ? raw.credits : 0, nextId: 1, items: [], fitted: {},
    shop: null, look: null, races: isCount(raw.races) ? raw.races : 0, earned: isCount(raw.earned) ? raw.earned : 0 };
  const ids = new Set();
  for (const it of Array.isArray(raw.items) ? raw.items : []) {
    if (!it || !validPart(it.slot, it.part) || typeof it.id !== 'string' || ids.has(it.id)) continue;
    ids.add(it.id);
    const item = { id: it.id.slice(0, 16), slot: it.slot, part: it.part, cond: validCond(it.cond) };
    if (PARTS[it.slot][it.part].roll) item.roll = validRoll(it.roll);
    g.items.push(item);
  }
  const maxId = Math.max(0, ...g.items.map((it) => parseInt(it.id.slice(1), 10) || 0));
  g.nextId = Math.max(isCount(raw.nextId) ? raw.nextId : 1, maxId + 1);
  for (const slot of SLOT_KEYS) {
    const want = raw.fitted?.[slot];
    if (!fitItem(g, slot, want)) {
      const owned = g.items.find((it) => it.slot === slot);
      g.fitted[slot] = (owned ?? addItem(g, { slot, part: BASE_PARTS[slot], cond: 1 })).id;
    }
  }
  const shop = raw.shop;
  const seed = Number.isInteger(shop?.seed) && shop.seed > 0 ? shop.seed : newShopSeed();
  // The stock is rebuilt from its seed (so prices can't be edited), less what was already bought.
  const left = new Set(Array.isArray(shop?.stock) ? shop.stock.map((l) => l?.id) : []);
  g.shop = { seed, racesLeft: Number.isInteger(shop?.racesLeft) ? Math.min(SHOP_RESTOCK_RACES, Math.max(1, shop.racesLeft)) : SHOP_RESTOCK_RACES,
    stock: stockShop(seed).filter((l) => !Array.isArray(shop?.stock) || left.has(l.id)) };
  // The look goes through the spec sanitizer, which knows every livery field's range.
  const look = sanitizeSpec({ ...defaultLook(), ...(raw.look && typeof raw.look === 'object' ? raw.look : {}) });
  g.look = { trim: look.trim, flaps: { target: look.flaps.target }, livery: look.livery };
  return g;
}

/** For the workshop: the maker's short name and the part, e.g. 'Warden J4 · Garrison'. */
export const itemName = (item) => `${PARTS[item.slot][item.part].name} · ${MAKERS[PARTS[item.slot][item.part].maker].short}`;
