/**
 * The hangar's computer, with everything there is to buy: the makers and a showroom for each, every new machine and every
 * new part on pages of their own, used machines, the junk yard's small ads and your basket, and before all of those your messages (inboxPage.js). Each page is a list
 * (listPage.js), one for each kind of thing on it. What stands where is in shared/showrooms.js, and what is for sale and
 * what it costs in shared/shops.js, podBays.js and garage.js.
 *
 * hangar.js shows the page in its panel, passes on the clicks (shopActions) and compares the basket's parts
 * with your pod.
 */
import { SLOTS, PARTS, MAKERS, rollQuality } from '../shared/parts.js';
import { findOffer, offersFor, orderParts, totalPrice, adText } from '../shared/shops.js';
import { condWords, fittedItem, garageSpec, itemTitle, repairCost, sellItem, sellPrice, spareItems, specWith, specWithAll } from '../shared/garage.js';
import { ENGINE_BENCH } from '../shared/engineBuild.js';
import { canFit, fitPart, tradeHull, tradePrice } from '../shared/career.js';
import { ratingAsNew, compareBuilds } from '../shared/podBuild.js';
import { leagueEntry, eventEntry, eventInfo } from '../shared/season.js';
import { nextEvent } from '../shared/calendar.js';
import { entryFaults } from '../shared/entry.js';
import { ROOM_GROUPS, ROOM_IDS, machineCategories, roomCategories, roomDef } from '../shared/showrooms.js';
import { bayPrice, buyBay, buyFactory, factoryOffer, factoryPrice, factorySpec, wreckAd } from '../shared/podBays.js';
import { bayQuestion, newMachine, usedMachine, wreckMachine } from './machineCards.js';
import { listPage, resetLists } from './listPage.js';
import { INBOX, inboxPage, newCount } from './inboxPage.js';
import { partPicture, podPicture } from './partPictures.js';
import { changeFacts, changeFrom, credits, slotName } from './partCards.js';

/** @typedef {import('./listPage.js').Item} Item
 *  @typedef {import('./listPage.js').Fact} Fact */

const ROOMS = 'makers', MACHINE_LIST = 'machines', INDEX = 'index', USED = 'used', YARD = 'yard', BASKET = 'basket';
const shop = {
  site: ROOMS,            // the page open: one of these, or a maker's showroom
  slot: '',               // the kind open on it: a slot, 'machines' in a showroom, a kind of machine (KINDS) or a side of the yard. The page's first, if it has no such thing
  /** @type {string[]} */
  basket: [],             // offer ids (shops.js). Not saved: closing the game empties it
  /** @type {{ text: string, label: string, no?: string, buy: (career: any) => any } | null} */
  again: null,            // something you have one of already, or a bay: asked for, not yet confirmed
};

/** Opens a page, on one kind of thing or on its first. */
export function openSite(site, slot = '') { Object.assign(shop, { site, slot, again: null }); }
/** Is this the page that is open? */
export const isSite = (site) => shop.site === site;
/** A new career starts with an empty basket. */
export function resetShops() { Object.assign(shop, { site: ROOMS, slot: '', basket: [], again: null }); resetLists(); }

/** What is in the basket and still for sale: an ad can go when the yard restocks. */
function basketOffers(career) {
  shop.basket = shop.basket.filter((id) => findOffer(career, id));
  return shop.basket.map((id) => findOffer(career, id));
}

/** The basket's parts on your pod, as a spec, for the before and after bars. */
export const basketSpec = (career) => specWithAll(career, basketOffers(career));

/* ---------- The pages ---------- */

const isRoom = (site) => ROOM_IDS.includes(site);
const races = (n) => `${n} race${n === 1 ? '' : 's'}`;

/** What the panel is called: the junk yard is a place of its own, with a door. */
const shopTitle = () => (shop.site === YARD ? 'Junk yard' : 'Computer');

/** The kinds of thing on the open page, [id, name], or none if it is one list. @returns {[string, string][]} */
function kindsOf(career) {
  if (isRoom(shop.site)) {
    const all = roomCategories(shop.site);                // a maker has few machines, so they share a list
    return [...(all.some((c) => c.machines.length) ? [/** @type {[string, string]} */ (['machines', 'Machines'])] : []), ...all.filter((c) => c.parts.length).map(({ id, name }) => /** @type {[string, string]} */ ([id, name]))];
  }
  if (shop.site === MACHINE_LIST) return machineCategories().map(({ id, name }) => [id, name]);
  if (shop.site === INDEX) return SLOTS.map(([id, name]) => [id, name]);
  if (shop.site === YARD) return [['ads', 'Small ads'], ['yours', `Sell yours (${toSell(career).length})`]];
  return [];
}

/** The page that is open, for listPage.js to draw. */
export function shopPage(career) {
  const n = basketOffers(career).length, kinds = kindsOf(career), kind = kinds.find(([id]) => id === shop.slot)?.[0] ?? kinds[0]?.[0] ?? 'all';
  const letters = newCount(career), inbox = shop.site === INBOX ? inboxPage(career) : null;
  const sites = [[INBOX, `Messages${letters ? ` (${letters})` : ''}`], [ROOMS, 'Makers'], [MACHINE_LIST, 'Machines'], [INDEX, 'Parts'], [USED, 'Used'], [YARD, 'Junk yard'], ...(n || shop.site === BASKET ? [[BASKET, `Basket (${n})`]] : [])];
  const room = isRoom(shop.site) ? roomDef(shop.site) : null;
  const items = inbox ? inbox.items : room ? roomItems(career, shop.site, kind) : {
    [ROOMS]: makerItems, [MACHINE_LIST]: machineItems, [INDEX]: () => offersFor(career, kind).map((o) => partItem(career, o)), [USED]: usedItems, [YARD]: yardItems, [BASKET]: basketItems }[shop.site](career, kind);
  return listPage({
    key: `${shop.site}:${kind}`, title: shopTitle(), look: `site-${shop.site}`, purse: credits(career.credits), items, empty: EMPTY[`${shop.site}:${kind}`] ?? EMPTY[shop.site] ?? '',
    tabs: ['site', sites, room ? ROOMS : shop.site], kinds: ['shopslot', kinds, kind],
    ...(inbox ?? {}),
    ...(shop.again ? { ask: { text: shop.again.text, acts: [{ do: 'againyes', label: shop.again.label }, { do: 'againno', label: shop.again.no ?? 'No, one is enough' }] } } : {}),
    ...(room ? { masthead: { name: room.name, slogan: room.slogan }, back: { do: 'site', id: ROOMS, label: 'All makers' } } : {}),
  });
}
const EMPTY = {
  [USED]: 'You have cleared them out. More come with the yard\'s new ads.', [`${YARD}:ads`]: 'You have bought every one. Race to bring in new ads.',
  [`${YARD}:yours`]: 'Nothing spare to sell.', [BASKET]: 'Your basket is empty.',
};

/** Every maker, in its own colours, with the first thing you would see through the window. @returns {Item[]} */
const makerItems = () => ROOM_GROUPS.flatMap(({ name: group, rooms }) => rooms.map((id) => {
  const { name, sells, slogan, about } = roomDef(id), categories = roomCategories(id);
  const machines = categories.flatMap((c) => c.machines), parts = categories.flatMap((c) => c.parts), count = (n, what) => (n ? `${n} ${what}${n === 1 ? '' : 's'}` : '');
  // A machine to look at, or a hull from those who build none but a formula frame.
  const shown = machines.filter((m) => m.kind !== 'formula' || !parts.length).at(-1), hull = parts.find((o) => o.slot === 'hull');
  const picture = shown ? podPicture(factorySpec(shown.offer)) : partPicture('hull', hull.part);
  return { id, name, note: sells, group, picture, side: `from ${credits(Math.min(...categories.map((c) => c.from)))}`, look: `site-${id}`, goes: true, acts: [{ do: 'site', id, label: 'Go in' }],
    details: () => ({ picture, slogan, says: about, facts: [['Sells', [count(machines.length, 'machine'), count(parts.length, 'part')].filter(Boolean).join(', ')]] }) };
}));

/** One kind of thing in a maker's showroom. */
const roomItems = (career, id, kind) => roomCategories(id).flatMap(({ id: which, name: group, machines, parts }) => (kind === 'machines' ? machines.map((m) => ({ ...newMachine(career, m), group }))
  : kind === which ? parts.map((o) => partItem(career, o)) : []));

/** Every maker's machines of one kind, cheapest first. */
const machineItems = (career, kind) => machineCategories().find((c) => c.id === kind).machines.map((m) => newMachine(career, m, true));

/** Machines somebody else has finished with: the used lot, and the wreck in the junk yard. */
function usedItems(career) {
  const ad = wreckAd(career);
  return [...career.lot.map((entry) => ({ ...usedMachine(career, entry), group: 'On the used lot, one of each' })), ...(ad ? [{ ...wreckMachine(career, ad), group: 'In the junk yard' }] : [])];
}

/** Spare parts, and loose pieces from the engine bench: while that is shut, this is the only place to get anything for them. */
const toSell = (career) => [...spareItems(career), ...(ENGINE_BENCH.open ? [] : career.pieces)];
const yardItems = (career, kind) => (kind === 'yours' ? toSell(career).map((it) => spareItem(career, it))
  : career.shop.stock.map((o) => ({ ...partItem(career, o), group: `The yard checks every part itself. New ads in ${races(career.shop.racesLeft)}` })));

/* ---------- Parts ---------- */

/** Warnings if a build would be over your league's limit with its parts as new, or these slots' parts break your next event's rule. */
export function entryWarnings(career, spec, slots) {
  const s = career.season, { limit } = leagueEntry(s), rating = ratingAsNew(spec);
  const barred = entryFaults(spec, eventEntry(s)).some((f) => f.slots.some((slot) => slots.includes(slot)));
  return [...(limit && rating > limit ? [`Rates ${rating} as new: over your league's limit of ${limit}.`] : []),
    ...(barred ? [`Not allowed in your next event, the ${eventInfo(nextEvent(s)).name}.`] : [])];
}

/**
 * The same part, if you have one to hand: on the frame on your stands, or spare on the rack. The button that buys a part
 * stays where it was once you have pressed it, so a second press must not buy a second one without asking.
 */
function ownOne(career, { slot, part }) {
  const on = fittedItem(career, slot);
  return on?.part === part && !on.loan ? on : spareItems(career, slot).find((it) => it.part === part && !it.loan) ?? null;
}

/** One part for sale: a catalogue entry, or an ad with what its seller says. @returns {Item} */
function partItem(career, o) {
  const part = PARTS[o.slot][o.part], fitted = fittedItem(career, o.slot), used = o.cond < 1, change = changeFrom(career, o), inBasket = shop.basket.includes(o.id);
  const hull = o.slot === 'hull', net = hull ? tradePrice(career, o) : o.price;                        // a hull is traded in, never put on the rack
  const again = o.cond === 1 && ownOne(career, o), short = net > career.credits, locked = !canFit(career, o.slot, o), ad = used ? adText(o) : null;
  return {
    id: o.id, name: `${o.wreck ? 'Wrecked ' : ''}${itemTitle(o)}`, note: `${shop.site === YARD ? `${slotName(o.slot)} · ${condWords(o).toLowerCase()}` : isRoom(shop.site) ? condWords(o) : `${MAKERS[part.maker].short} · ${condWords(o).toLowerCase()}`}${inBasket ? ' · in your basket' : ''}`,
    picture: partPicture(o.slot, o.part), gain: change.rating[1] - change.rating[0], side: credits(o.price), poor: short || locked, preview: `offer:${o.id}`,
    acts: hull ? [{ do: again ? 'askagain' : 'trade', id: o.id, label: `Trade yours in: ${net >= 0 ? `pay ${credits(net)}` : `get ${credits(-net)}`}`, off: short || locked }]
      : [{ do: again ? 'askagain' : 'buyfit', id: o.id, label: again ? 'Buy another' : 'Buy and fit', off: short || locked }, { do: inBasket ? 'drop' : 'add', id: o.id, label: inBasket ? 'Take out of the basket' : 'Add to basket' }],
    why: locked ? 'It doesn\'t go on the frame on your stands.' : short ? `You are ${credits(net - career.credits)} short.` : '',
    details: (all) => ({
      picture: partPicture(o.slot, o.part), says: ad ? `"${ad.text}" ${ad.seller}` : part.blurb, facts: [...changeFacts(change, all), ...(all ? itemFacts(o) : [])],
      warn: [...(!used && fitted?.part === o.part ? [`The same part as on your frame, which is at ${Math.round(fitted.cond * 100)}%.`] : []), ...(o.wreck ? [`Its ${o.wreck} is good, the rest is scrap. For the engine bench.`] : []),
        ...entryWarnings(career, specWith(career, o.slot, o), [o.slot])],
    }),
  };
}

/** Where it came from and how it came out. @returns {Fact[]} */
function itemFacts(it) {
  const part = PARTS[it.slot][it.part], roll = it.build ? null : rollQuality(part, it.roll);
  return [['Made by', MAKERS[part.maker].name], ['Condition', `${condWords(it)}${roll ? `, rolled ${roll.word}` : ''}`]];
}

/** Something of yours to sell: a part off the rack, or a loose piece of an engine. @returns {Item} */
function spareItem(career, it) {
  const price = sellPrice(it), change = it.kind ? null : changeFrom(career, it), slot = it.slot ?? 'engines', picture = partPicture(slot, it.part);
  return { id: it.id, name: itemTitle(it), note: `${it.kind ? 'A piece of an engine' : slotName(slot)} · ${it.kind ? `${Math.round(it.cond * 100)}%` : condWords(it).toLowerCase()}`, picture,
    side: credits(price), ...(change ? { gain: change.rating[1] - change.rating[0], preview: `item:${it.id}` } : {}), acts: [{ do: it.kind ? 'piecesell' : 'sell', id: it.id, label: `Sell for ${credits(price)}` }],
    details: (all) => ({ picture, says: change ? 'On your rack. This is what it would do on your frame.' : 'Left over from the engine bench.', facts: change ? [...changeFacts(change, all), ...(all ? itemFacts(it) : [])] : [] }) };
}

/** Everything you mean to buy, what it comes to and what your frame would be with all of it on. @returns {Item[]} */
function basketItems(career) {
  const offers = basketOffers(career), total = totalPrice(offers), short = total - career.credits;
  if (!offers.length) return [];
  const after = basketSpec(career), change = compareBuilds(garageSpec(career), after), twice = new Set(offers.map((o) => o.slot)).size < offers.length;
  const fits = offers.some((o) => canFit(career, o.slot, o)), why = short > 0 ? `You are ${credits(short)} short.` : '';
  const orderLine = (action, name, note, off) => ({ id: action, name, note, group: 'One order, every shop', gain: action === 'orderfit' ? change.rating[1] - change.rating[0] : 0, side: credits(total), poor: short > 0, preview: 'basket', why,
    acts: [{ do: action, label: name, off }],
    details: (all) => ({ says: twice ? 'Two parts here are for the same slot. The lower one goes on the frame, the other on the rack.' : 'All of it on your frame:', facts: changeFacts(change, all), warn: entryWarnings(career, after, offers.map((o) => o.slot)) }) });
  return [orderLine('orderfit', 'Order and fit', `${offers.length} part${offers.length === 1 ? '' : 's'}, all on your frame`, short > 0 || !fits), orderLine('order', 'Order for the rack', 'To fit later', short > 0),
    ...offers.map((o) => ({ ...partItem(career, o), group: 'In the basket', why: '', poor: false, acts: [{ do: 'drop', id: o.id, label: 'Take it out' }] }))];
}

/* ---------- Clicks ---------- */

/** Orders some offers and fits them if asked. { ok, text, items }. */
function order(career, ids, fit) {
  const result = orderParts(career, ids);
  if (!result.ok) return result;
  shop.basket = shop.basket.filter((id) => !ids.includes(id));
  if (fit) for (const it of result.items) fitPart(career, it.slot, it.id);
  const on = result.items.filter((it) => career.fitted[it.slot] === it.id).length;
  return { ...result, text: `${result.text}. ${on === result.items.length ? 'On the frame' : on ? `${on} on the frame, the rest on the rack` : 'On the rack'}` };
}

/** Asks before you pay for another of something you have. */
function askAgain(career, id) {
  const o = findOffer(career, id), mine = o && ownOne(career, o);
  if (!mine) return;
  const on = career.fitted[o.slot] === mine.id, name = itemTitle(o), have = `You have one already: ${condWords(mine).toLowerCase()}, ${on ? 'on your frame' : 'on the rack'}.`;
  const fix = repairCost(mine), price = tradePrice(career, o);
  shop.again = o.slot === 'hull'
    ? { text: `${have} Trade it in for another ${name}?${fix ? ` Repairing it costs ${credits(fix)}.` : ''}`, label: price >= 0 ? `Yes, pay ${credits(price)}` : `Yes, get ${credits(-price)}`, buy: (c) => tradeHull(c, id) }
    : { text: `${have} Buy another ${name}?${fix ? ` Repairing it costs ${credits(fix)}.` : ''}`, label: `Yes, buy another · ${credits(o.price)}`, buy: (c) => order(c, [id], true) };
}

/** The same for a whole machine: with a bay still free, a second press would buy its twin. */
function askTwin(career, id) {
  const offer = factoryOffer(id);
  shop.again = { text: `You have a ${offer.pod} already. Buy another?`, label: `Yes, buy another · ${credits(factoryPrice(offer))}`, buy: (c) => buyFactory(c, id) };
}

/**
 * What each button on a page does. Returns a result to save and announce ({ ok, text }), 'page' if another page
 * is open now, or nothing if the page only needs drawing again.
 * @type {Record<string, (career: any, id: string) => any>}
 */
export const shopActions = {
  site: (_, id) => { openSite(id, shop.slot); return 'page'; },         // from one maker's engines to the next's
  shopslot: (_, id) => { shop.slot = id; shop.again = null; return 'page'; },
  add: (_, id) => { if (!shop.basket.includes(id)) shop.basket.push(id); },
  drop: (_, id) => { shop.basket = shop.basket.filter((other) => other !== id); },
  buyfit: (career, id) => order(career, [id], true),
  trade: (career, id) => tradeHull(career, id),
  askagain: askAgain,
  asktwin: askTwin,
  askbay: (career) => { shop.again = { text: bayQuestion(career), label: `Yes, clear it out · ${credits(bayPrice(career) ?? 0)}`, no: 'Keep it as it is', buy: buyBay }; },
  againyes: (career) => { const buy = shop.again?.buy; shop.again = null; return buy?.(career); },
  againno: () => { shop.again = null; },
  order: (career) => order(career, shop.basket, false),
  orderfit: (career) => order(career, shop.basket, true),
  sell: (career, id) => sellItem(career, id),
};
