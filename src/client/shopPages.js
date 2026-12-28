/**
 * The hangar's computer, an old web browser with everything there is to buy: the makers and a showroom for each, every new
 * machine and every new part on pages of their own, used machines, the junk yard's small ads and your basket. A showroom
 * has a bar of categories, and opens on a front page with its machines and a way into each kind of part. What stands where
 * is in shared/showrooms.js, and what is for sale and what it costs in shared/shops.js, podBays.js and garage.js.
 *
 * hangar.js shows the page in its panel, passes on the clicks (shopActions) and compares the basket's parts
 * with your pod.
 */
import { SLOTS, PARTS } from '../shared/parts.js';
import { findOffer, offersFor, orderParts, totalPrice, adText } from '../shared/shops.js';
import { SHOP_RESTOCK_RACES, fittedItem, garageSpec, itemTitle, sellItem, sellPrice, spareItems, specWith, specWithAll } from '../shared/garage.js';
import { ENGINE_BENCH } from '../shared/engineBuild.js';
import { canFit, fitPart, tradeHull, tradePrice } from '../shared/career.js';
import { ratingAsNew, compareBuilds } from '../shared/podBuild.js';
import { leagueEntry, eventEntry, eventInfo } from '../shared/season.js';
import { entryFaults } from '../shared/entry.js';
import { KINDS, MACHINES, ROOM_GROUPS, ROOM_IDS, isKind, machineCategories, roomCategories, roomDef } from '../shared/showrooms.js';
import { factorySpec, formulaWait, wreckAd } from '../shared/podBays.js';
import { bayNotice, newCard, usedCard, wreckCard } from './machineCards.js';
import { partPicture, podPicture } from './partPictures.js';
import { condClass, partHead, changeLines, changeFrom, credits, row, slotName } from './partCards.js';
import { escapeHtml } from './dom.js';

const ROOMS = 'makers', MACHINE_LIST = 'machines', INDEX = 'index', USED = 'used', YARD = 'yard', BASKET = 'basket';
const shop = {
  site: ROOMS,            // the page open: one of these, or a maker's showroom
  slot: 'all',            // the category open on it: a slot, a kind of machine (KINDS), or 'all' for its front page
  /** @type {string[]} */
  basket: [],             // offer ids (shops.js). Not saved: closing the game empties it
};

/** Opens a page, on a category or on its front. */
export function openSite(site, slot = 'all') { Object.assign(shop, { site, slot }); }
/** A new career starts with an empty basket. */
export function resetShops() { Object.assign(shop, { site: ROOMS, slot: 'all', basket: [] }); }

/** What is in the basket and still for sale: an ad can go when the yard restocks. */
function basketOffers(career) {
  shop.basket = shop.basket.filter((id) => findOffer(career, id));
  return shop.basket.map((id) => findOffer(career, id));
}

/** The basket's parts on your pod, as a spec, for the before and after bars. */
export const basketSpec = (career) => specWithAll(career, basketOffers(career));

/* ---------- The pages ---------- */

const ADDRESS = { [ROOMS]: 'the-makers', [MACHINE_LIST]: 'the-makers/every-machine', [INDEX]: 'the-parts-index', [USED]: 'used-machines', [YARD]: 'junk-yard/small-ads', [BASKET]: 'the-parts-index/basket' };
const isRoom = (site) => ROOM_IDS.includes(site);
const inSlot = (offers) => offers.filter((o) => shop.slot === 'all' || o.slot === shop.slot);

/** What the panel is called: the junk yard is a place of its own, with a door. */
export const shopTitle = () => (shop.site === YARD ? 'Junk yard' : 'Computer');

export function shopPage(career) {
  const n = basketOffers(career).length;
  const sites = [[ROOMS, 'Makers'], [MACHINE_LIST, 'All machines'], [INDEX, 'All parts'], [USED, 'Used machines'], [YARD, 'Junk yard'], [BASKET, `Basket (${n})`]];
  const body = isRoom(shop.site) ? showroom(career, shop.site)
    : { [ROOMS]: makersPage, [MACHINE_LIST]: machinesPage, [INDEX]: indexPage, [USED]: usedPage, [YARD]: yardPage, [BASKET]: basketPage }[shop.site](career);
  return `${row('site', sites, isRoom(shop.site) ? ROOMS : shop.site)}
    <div class="address"><span>post://${ADDRESS[shop.site] ?? `${roomDef(shop.site).address}/showroom`}${shop.slot === 'all' || shop.site === BASKET ? '' : `?for=${shop.slot}`}</span><b>${credits(career.credits)}</b></div>
    <div class="shop-page site-${shop.site}">${body}</div>`;
}

const masthead = (name, slogan) => `<div class="masthead"><div class="name">${escapeHtml(name)}</div><div class="slogan">${escapeHtml(slogan)}</div></div>`;
const slotRow = () => row('shopslot', [['all', 'Everything'], ...SLOTS], shop.slot);

/* ---------- The makers and their showrooms ---------- */

/** Every maker, in its own colours, with the first thing you would see through the window. */
function makersPage() {
  return `${masthead('The Makers', 'Everybody who builds something you can buy, and the way to their door')}
    ${ROOM_GROUPS.map(({ name, says, rooms }) => `<h2>${escapeHtml(name)}</h2><p class="about">${escapeHtml(says)}</p><div class="rooms">${rooms.map(roomCard).join('')}</div>`).join('')}`;
}

function roomCard(id) {
  const { name, sells } = roomDef(id), categories = roomCategories(id);
  const machines = categories.flatMap((c) => c.machines), parts = categories.flatMap((c) => c.parts), count = (n, what) => (n ? `${n} ${what}${n === 1 ? '' : 's'}` : '');
  // A machine to look at, or a hull from those who build none but a formula frame.
  const shown = machines.filter((m) => m.kind !== 'formula' || !parts.length).at(-1), hull = parts.find((o) => o.slot === 'hull');
  return `<button class="room site-${id}" data-do="site" data-id="${id}"><span class="masthead"><span class="name">${escapeHtml(name)}</span></span>
    ${shown ? podPicture(factorySpec(shown.offer)) : partPicture('hull', hull.part)}<span class="says">${escapeHtml(sells)}</span>
    <b>${[count(machines.length, 'machine'), count(parts.length, 'part')].filter(Boolean).join(', ')}, from ${credits(Math.min(...categories.map((c) => c.from)))}</b></button>`;
}

/** The bar of categories. One is no choice, so then there is no bar. */
const categoryBar = (categories, open) => (categories.length > 1 ? `<div class="categories">${row('shopslot', [['all', 'Front page'], ...categories.map((c) => [c.id, c.name])], open)}</div>` : '');

/** A picture and a way in, for one category. */
function categoryTile({ id, name, machines, parts, from }) {
  const n = machines.length + parts.length, best = machines.length ? podPicture(factorySpec(machines.at(-1).offer)) : partPicture(parts.at(-1).slot, parts.at(-1).part);
  return `<button class="tile" data-do="shopslot" data-id="${id}">${best}<b>${escapeHtml(name)}</b><span>${n} from ${credits(from)}</span></button>`;
}

/** Some machines for sale, with whatever stops you buying one said once over the top. */
function machineCards(career, machines, maker) {
  const wait = machines.some((m) => m.kind === 'formula') ? formulaWait(career) : null, some = !wait || machines.some((m) => m.kind !== 'formula');
  return `${some ? bayNotice(career) : ''}${wait ? `<div class="notice">${machines.every((m) => m.kind === 'formula') ? '' : 'Formula frames: '}${escapeHtml(wait)}</div>` : ''}<div class="goods">${machines.map((m) => newCard(career, m, maker)).join('')}</div>`;
}

/** A maker's showroom: its front page with every machine and a tile for each kind of part, or one category. */
function showroom(career, id) {
  const { name, slogan, about } = roomDef(id), categories = roomCategories(id), open = categories.find((c) => c.id === shop.slot);
  const machines = categories.flatMap((c) => c.machines).sort((a, b) => a.price - b.price), parts = categories.filter((c) => c.parts.length);
  const body = open ? `<h2>${escapeHtml(open.name)}</h2>${isKind(open.id) ? `<p class="about">${escapeHtml(KINDS[open.id].says)}.</p>${machineCards(career, open.machines)}` : `<div class="goods">${open.parts.map((o) => goods(career, o)).join('')}</div>`}`
    : `<p class="about">${escapeHtml(about)}</p>${machines.length ? `<h2>${parts.length ? 'Machines' : 'In the showroom'}</h2>${machineCards(career, machines)}` : ''}
      ${parts.length ? `<h2>Parts</h2><div class="tiles">${parts.map(categoryTile).join('')}</div>` : ''}`;
  return `${masthead(name, slogan)}${categoryBar(categories, open?.id ?? 'all')}${body}`;
}

/** Every new machine from every maker: the kinds, then one kind, cheapest first. */
function machinesPage(career) {
  const categories = machineCategories(), open = categories.find((c) => c.id === shop.slot);
  return `${masthead('Every Machine', `${MACHINES.length} of them, new, from every maker`)}${categoryBar(categories, open?.id ?? 'all')}
    ${open ? `<h2>${escapeHtml(open.name)}, cheapest first</h2><p class="about">${escapeHtml(KINDS[open.id].says)}.</p>${machineCards(career, open.machines, true)}`
    : `<h2>What are you after?</h2><div class="tiles">${categories.map(categoryTile).join('')}</div>`}`;
}

/** Machines somebody else has finished with: the used lot, and the wreck in the junk yard. */
function usedPage(career) {
  const ad = wreckAd(career), n = career.shop.racesLeft;
  return `${masthead('Used Machines', 'One of each, and sold as they stand')}${bayNotice(career)}
    <h2>On the used lot</h2><p class="about">Bolted together out of whatever was going, so there is only one of each. They race as they stand. New ones come in through the season, and nobody holds one for you.</p>
    ${career.lot.length ? `<div class="goods">${career.lot.map((entry) => usedCard(career, entry)).join('')}</div>` : '<p class="about">You have cleared them out. Another comes with the yard\'s new ads.</p>'}
    <h2>In the junk yard</h2><p class="about">One wreck at a time, sold as it lies. A new one comes with the yard's new ads, in ${n} race${n === 1 ? '' : 's'}.</p>
    ${ad ? `<div class="goods">${wreckCard(career, ad)}</div>` : '<p class="about">You have had this one. There is another when the yard has new ads.</p>'}`;
}

/* ---------- Parts ---------- */

/** Every shop's parts for one slot, side by side. */
function indexPage(career) {
  const offers = shop.slot === 'all' ? [] : offersFor(career, shop.slot);
  const tiles = SLOTS.map(([id, name]) => { const all = offersFor(career, id); return categoryTile({ id, name, machines: [], parts: all, from: all[0].price }); });
  return `${masthead('The Parts Index', 'Every maker and the junk yard, on one page')}<div class="categories">${row('shopslot', [['all', 'Front page'], ...SLOTS], shop.slot)}</div>
    ${offers.length ? `<h2>${escapeHtml(slotName(shop.slot))}: ${offers.length} for sale, cheapest first</h2><div class="goods">${offers.map((o) => goods(career, o)).join('')}</div>` : `<h2>What do you need?</h2><div class="tiles">${tiles.join('')}</div>`}`;
}

function yardPage(career) {
  const n = career.shop.racesLeft, ads = inSlot(career.shop.stock), spares = inSlot(spareItems(career));
  // Left over from the engine bench. While that is shut, this is the only place to get anything for them.
  const pieces = ENGINE_BENCH.open || !['all', 'engines'].includes(shop.slot) ? [] : career.pieces;
  return `<div class="masthead"><div class="name">The Junk Yard</div><div class="slogan">Small ads. New ones every ${SHOP_RESTOCK_RACES} career races, next in ${n}</div></div>
    <p class="about">The yard weighs and checks every part itself. Believe the percentage, not the seller.${ENGINE_BENCH.open ? ' Wrecked engines have one good piece, for the engine bench.' : ''}</p>${slotRow()}
    <div class="goods">${ads.map((o) => goods(career, o)).join('') || '<p class="about">No ads for that. Race to bring in new ones, or try the parts index.</p>'}</div>
    <h2>Sell your spares</h2><div class="goods">${spares.map((it) => `<div class="card-part slim">${partHead(it)}<button data-do="sell" data-id="${it.id}">Sell · ${credits(sellPrice(it))}</button></div>`).join('')
      + pieces.map((p) => `<div class="card-part slim"><div class="part-name">${escapeHtml(itemTitle(p))}</div><div class="cond ${condClass(p.cond)}">${Math.round(p.cond * 100)}%</div><button data-do="piecesell" data-id="${p.id}">Sell · ${credits(sellPrice(p))}</button></div>`).join('')
      || '<p class="about">Nothing spare to sell.</p>'}</div>`;
}

/** Everything you mean to buy, what it comes to and what your pod would be with all of it on. */
function basketPage(career) {
  const offers = basketOffers(career), total = totalPrice(offers), short = total - career.credits;
  const head = masthead('Your basket', 'One order, every shop');
  if (!offers.length) return `${head}<p class="about">Empty. Add parts from any shop to see what they would do together.</p>`;
  const twice = new Set(offers.map((o) => o.slot)).size < offers.length;
  const after = basketSpec(career), off = short > 0 ? ' disabled' : '';
  return `${head}<table class="bill">${offers.map((o) => `<tr><td>${partHead(o)}</td><td>${escapeHtml(slotName(o.slot))}</td><td>${credits(o.price)}</td><td><button data-do="drop" data-id="${o.id}">Take out</button></td></tr>`).join('')}
      <tr class="total"><td colspan="2">Total</td><td>${credits(total)}</td><td></td></tr></table>
    <div class="card-part" data-preview="basket"><div class="against">All of it on your frame:</div>${changeLines(compareBuilds(garageSpec(career), after))}${entryWarnings(career, after, offers.map((o) => o.slot))}</div>
    ${twice ? '<p class="about">Two parts here are for the same slot. The lower one goes on the frame, the other on the rack.</p>' : ''}${short > 0 ? `<div class="notice">You are ${credits(short)} short.</div>` : ''}
    <button class="buy" data-do="orderfit"${off || (offers.some((o) => canFit(career, o.slot, o)) ? '' : ' disabled')}>Order and fit</button> <button data-do="order"${off}>Order for the rack</button>`;
}

/** Warnings if a build would be over your league's limit with its parts as new, or these slots' parts break your next event's rule. */
export function entryWarnings(career, spec, slots) {
  const s = career.season, { limit } = leagueEntry(s), rating = ratingAsNew(spec);
  const barred = entryFaults(spec, eventEntry(s)).some((f) => f.slots.some((slot) => slots.includes(slot)));
  return `${limit && rating > limit ? `<div class="cost">Rates ${rating} as new: over your league's limit of ${limit}.</div>` : ''}${barred
    ? `<div class="cost">Not allowed in your next event, the ${escapeHtml(eventInfo(s.calendar[s.at]).name)}.</div>` : ''}`;
}

/** One thing for sale: a catalogue entry, or an ad with what its seller says. */
function goods(career, o) {
  const part = PARTS[o.slot][o.part], fitted = fittedItem(career, o.slot), used = o.cond < 1;
  const hull = o.slot === 'hull', net = hull ? tradePrice(career, o) : o.price;                        // a hull is traded in, never put on the rack
  const short = net > career.credits, locked = !canFit(career, o.slot, o), inBasket = shop.basket.includes(o.id);
  const same = !used && fitted?.part === o.part ? `<div class="have">The same part as on your frame, which is at ${Math.round(fitted.cond * 100)}%</div>` : '';
  const ad = used ? adText(o) : null, wreck = o.wreck ? `<div class="have">Its ${o.wreck} is good, the rest is scrap. For the engine bench</div>` : '';
  return `<div class="card-part" data-preview="offer:${o.id}">${partPicture(o.slot, o.part)}<div class="price">${credits(o.price)}</div>${partHead(o)}
    <div class="blurb">${ad ? `"${escapeHtml(ad.text)}" <span class="seller">${escapeHtml(ad.seller)}</span>` : escapeHtml(part.blurb)}</div>
    <div class="against">${escapeHtml(slotName(o.slot))}, on your frame:</div>${changeLines(changeFrom(career, o))}${same}${wreck}${entryWarnings(career, specWith(career, o.slot, o), [o.slot])}
    <div class="buttons">${hull ? `<button class="buy" data-do="trade" data-id="${o.id}"${short || locked ? ' disabled' : ''}>Trade yours in: ${net >= 0 ? `pay ${credits(net)}` : `get ${credits(-net)}`}</button>`
      : `<button class="buy" data-do="buyfit" data-id="${o.id}"${short || locked ? ' disabled' : ''}>Buy and fit</button>
    <button data-do="${inBasket ? 'drop' : 'add'}" data-id="${o.id}">${inBasket ? 'In basket: take out' : 'Add to basket'}</button>`}${short ? `<span class="sub"> ${credits(net - career.credits)} short</span>` : ''}</div></div>`;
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

/**
 * What each button on a page does. Returns a result to save and announce ({ ok, text }), 'page' if another page
 * is open now, or nothing if the page only needs drawing again.
 * @type {Record<string, (career: any, id: string) => any>}
 */
export const shopActions = {
  site: (_, id) => { openSite(id); return 'page'; },
  shopslot: (_, id) => { shop.slot = id; return 'page'; },
  add: (_, id) => { if (!shop.basket.includes(id)) shop.basket.push(id); },
  drop: (_, id) => { shop.basket = shop.basket.filter((other) => other !== id); },
  buyfit: (career, id) => order(career, [id], true),
  trade: (career, id) => tradeHull(career, id),
  order: (career) => order(career, shop.basket, false),
  orderfit: (career) => order(career, shop.basket, true),
  sell: (career, id) => sellItem(career, id),
};
