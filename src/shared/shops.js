/**
 * Where parts are bought. Each maker sells its whole range new, by mail order, to anyone who can pay: always
 * in stock, delivered at once. The junk yard runs small ads for used parts and Backyard scrap (garage.js
 * stockShop), the only place to find either.
 *
 * An offer is anything for sale: { id, slot, part, cond, price, roll? }. A new part's id is 'new:<slot>:<part>',
 * an ad's is its own. The hangar's basket is a list of these ids.
 *
 * Data only, no browser, so the tests can run it.
 */
import { PARTS, SLOT_KEYS, isSold } from './parts.js';
import { addItem, buyListing, newPrice } from './garage.js';

/** The makers with a mail order page, in the order they are listed: cheapest first. */
export const SHOPS = {
  stock: { name: 'Stock Parts Depot', address: 'stock-parts-depot', slogan: 'The part it came with. The part it will always take.',
    about: 'Plain, dependable, in a brown box. If a race official has ever measured it, we sell it.', sells: 'Plain and dependable, and the cheapest new parts' },
  garrison: { name: 'Garrison Works', address: 'garrison-works', slogan: 'Built for the last war. Good for the next one.',
    about: 'Genuine Old Dominion surplus, unpacked and stamped. Every item has survived worse than you.', sells: 'Tough and forgiving, but heavy' },
  deepcut: { name: 'Deepcut Mining Co.', address: 'deepcut-mining', slogan: 'If it works two miles down, it works.',
    about: 'Trade counter. Hard hats must be worn while reading this page.', sells: 'Runs cool, shrugs off hits, slow on top' },
  shipyard: { name: 'The Shipyard', address: 'the-shipyard', slogan: 'The sea went. We did not.',
    about: 'Everything here kept the water out, or in. Sold by weight.', sells: 'Cheap, strong and steady, but heavy' },
  boneyard: { name: 'The Airfield', address: 'the-airfield', slogan: 'Everything here has landed at least once.',
    about: 'Cut from retired aircraft while you wait. Please do not sit in the ones with wings.', sells: 'Slippery and thrifty, for a fair price' },
  coach: { name: 'The Coachbuilder', address: 'the-coachbuilder', slogan: 'By appointment. Do wipe your feet.',
    about: 'One man, one hammer, four months. The small things take five.', sells: 'Smooth and quick to answer, made by hand' },
  lab: { name: 'The Lab', address: 'the-lab', slogan: 'Results may vary. That is what makes them results.',
    about: 'Sign the form before you touch anything. Sign the other one after.', sells: 'The most of everything, and fragile' },
  vellani: { name: 'Vellani Corsa', address: 'vellani-corsa', slogan: 'Second place also buys Vellani. Eventually.',
    about: 'Hand finished in small numbers. Should you need to ask the price, it is printed on each part.', sells: 'Fast, light and fragile, at a price' },
};

const NEW_ID = 'new';
const newOffer = (slot, part) => ({ id: `${NEW_ID}:${slot}:${part}`, slot, part, cond: 1, price: newPrice(slot, part) });

/** Everything a maker sells, in workshop order. */
export const catalogue = (maker) => SLOT_KEYS.flatMap((slot) => Object.keys(PARTS[slot])
  .filter((part) => PARTS[slot][part].maker === maker && isSold(slot, part)).map((part) => newOffer(slot, part)));

/** What is for sale under an id, or null if there is no such thing (an ad may have gone). */
export function findOffer(g, id) {
  const [kind, slot, part] = String(id).split(':');
  if (kind !== NEW_ID) return g.shop.stock.find((l) => l.id === id) ?? null;
  const known = SLOT_KEYS.includes(slot) && Object.hasOwn(PARTS[slot], part) && Object.hasOwn(SHOPS, PARTS[slot][part].maker);
  return known && isSold(slot, part) ? newOffer(slot, part) : null;
}

/** Everything for sale anywhere for a slot, cheapest first. */
export const offersFor = (g, slot) => [...Object.keys(SHOPS).flatMap(catalogue), ...g.shop.stock]
  .filter((o) => o.slot === slot).sort((a, b) => a.price - b.price);

export const totalPrice = (offers) => offers.reduce((sum, o) => sum + o.price, 0);

/**
 * Buys everything in a list of offer ids, or nothing if you can't pay for it all or something has gone. The parts
 * join yours, not fitted. Not hulls: those are traded in (career.js tradeHull). { ok, text, items }.
 */
export function orderParts(g, ids) {
  const offers = [...new Set(ids)].map((id) => findOffer(g, id));
  if (offers.some((o) => o?.slot === 'hull')) return { ok: false, text: 'A hull is traded in, not ordered', items: [] };
  if (!offers.length) return { ok: false, text: 'Nothing to order', items: [] };
  if (offers.includes(null)) return { ok: false, text: 'One of those parts has gone', items: [] };
  const total = totalPrice(offers);
  if (total > g.credits) return { ok: false, text: `Not enough credits: it comes to ${total} cr`, items: [] };
  const items = offers.map((o) => {
    if (!o.id.startsWith(`${NEW_ID}:`)) return buyListing(g, o.id).item;
    g.credits -= o.price;
    return addItem(g, o);
  });
  const what = offers.length === 1 ? PARTS[offers[0].slot][offers[0].part].name : `${offers.length} parts`;
  return { ok: true, items, text: `Bought ${what} for ${total} cr` };
}

/* ---------- The junk yard's small ads ---------- */

export const SELLERS = ['Big Odo', 'Widow Tansy', 'Scrapper Lune', 'Honest Marl', 'Two-Tone Pike', 'The Fennick twins', 'Old Garrow', 'Quill', 'Mags at the crane',
  'Sump', 'Dealer, plot 9', 'A gentleman', 'Rusty Bex', 'Nobody you know'];
/** What sellers write. The honest ones go by the part's condition, the others by what they hope to get for it. */
const HONEST = {
  good: ['Came off a frame that lost its other half. This half is fine.', 'Cleaned, checked, wrapped in a blanket.', 'Bought the wrong one. My loss.', 'Barely run in. Selling up to pay a fine.'],
  fair: ['Some wear. It has raced, that is what it is for.', 'Works. Has dents. So do I.', 'One season old, two seasons tired.', 'Rattles a bit when cold. Fine when hot.'],
  poor: ['It is not good. It is cheap.', 'Needs work. Bring a hammer and some hope.', 'Pulled from the canyon wall. Mostly.', 'Sold as seen. I would look twice.'],
};
const HOPEFUL = ['Like new!! No time wasters.', 'One careful owner. Never raced. That is not blood.', 'Fell off a transporter. Do not ask which.', 'As used by a champion. Which one is private.',
  'Will add 100 km/h. Ask anyone. Do not ask my brother.', 'Rare. Very rare. I have four.', 'My loss is your gain, cash only, bring a bag.', 'Smoke is normal.'];

/** An ad's words: { seller, text }. Always the same for the same ad. The yard prints the true condition beside it. */
export function adText({ id, cond }) {
  let h = 2166136261;
  for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  const from = (list, n) => list[Math.floor(h / n) % list.length];
  const lines = h % 5 < 2 ? HOPEFUL : HONEST[cond >= 0.72 ? 'good' : cond >= 0.52 ? 'fair' : 'poor'];
  return { seller: from(SELLERS, 5), text: from(lines, 97) };
}
