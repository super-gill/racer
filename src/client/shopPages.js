/**
 * The parts shops, as pages in an old web browser on the hangar's terminal: a parts index, one mail order page
 * per maker, the junk yard's small ads and your basket. What is for sale and what it costs is in
 * shared/shops.js and garage.js.
 *
 * hangar.js shows the page in its panel, passes on the clicks (shopActions) and compares the basket's parts
 * with your pod.
 */
import { SLOTS, PARTS } from '../shared/parts.js';
import { SHOPS, catalogue, findOffer, offersFor, orderParts, totalPrice, adText } from '../shared/shops.js';
import { SHOP_RESTOCK_RACES, fittedItem, garageSpec, itemTitle, sellItem, sellPrice, spareItems, specWith, specWithAll } from '../shared/garage.js';
import { ENGINE_BENCH } from '../shared/engineBuild.js';
import { buildLocked, canFit, fitPart, tradeHull, tradePrice } from '../shared/career.js';
import { ratingAsNew, compareBuilds } from '../shared/podBuild.js';
import { leagueEntry, eventEntry, eventInfo } from '../shared/season.js';
import { entryFaults } from '../shared/entry.js';
import { partPicture } from './partPictures.js';
import { condClass, partHead, changeLines, changeFrom, credits, row, slotName } from './partCards.js';
import { escapeHtml } from './dom.js';

const INDEX = 'index', YARD = 'yard', BASKET = 'basket';
const shop = {
  site: INDEX,            // the page open: INDEX, a maker, YARD or BASKET
  slot: 'all',            // only parts for this slot, on every page
  /** @type {string[]} */
  basket: [],             // offer ids (shops.js). Not saved: closing the game empties it
};

/** Opens a page, for a slot or for all of them. */
export function openSite(site, slot = 'all') { Object.assign(shop, { site, slot }); }
/** A new career starts with an empty basket. */
export function resetShops() { Object.assign(shop, { site: INDEX, slot: 'all', basket: [] }); }

/** What is in the basket and still for sale: an ad can go when the yard restocks. */
function basketOffers(career) {
  shop.basket = shop.basket.filter((id) => findOffer(career, id));
  return shop.basket.map((id) => findOffer(career, id));
}

/** The basket's parts on your pod, as a spec, for the before and after bars. */
export const basketSpec = (career) => specWithAll(career, basketOffers(career));

/* ---------- The pages ---------- */

const ADDRESS = { [INDEX]: 'the-parts-index', [YARD]: 'junk-yard/small-ads', [BASKET]: 'the-parts-index/basket' };
const inSlot = (offers) => offers.filter((o) => shop.slot === 'all' || o.slot === shop.slot);

export function shopPage(career) {
  const n = basketOffers(career).length;
  const sites = [[INDEX, 'Parts index'], [YARD, 'Junk yard'], ...Object.entries(SHOPS).map(([id, s]) => [id, s.name]), [BASKET, `Basket (${n})`]];
  const body = shop.site === INDEX ? indexPage(career) : shop.site === YARD ? yardPage(career) : shop.site === BASKET ? basketPage(career) : makerPage(career, shop.site);
  return `${row('site', sites, shop.site)}
    <div class="address"><span>post://${ADDRESS[shop.site] ?? `${SHOPS[shop.site].address}/catalogue`}${shop.slot === 'all' || shop.site === BASKET ? '' : `?for=${shop.slot}`}</span><b>${credits(career.credits)}</b></div>
    <div class="shop-page site-${shop.site}">${body}</div>`;
}

const slotRow = () => row('shopslot', [['all', 'Everything'], ...SLOTS], shop.slot);
const lockedNote = (career) => (buildLocked(career) ? '<div class="notice">Your build is locked until this championship ends. You can buy parts for the rack, and fit one that gets your pod back within the entry rules.</div>' : '');

/** The front page: the shops, or everything there is for one slot. */
function indexPage(career) {
  const head = `<div class="masthead"><div class="name">The Parts Index</div><div class="slogan">Every shop on the plain, on one page</div></div>${lockedNote(career)}<h2>What do you need?</h2>${slotRow()}`;
  if (shop.slot !== 'all') {
    const offers = offersFor(career, shop.slot);
    return `${head}<h2>${escapeHtml(slotName(shop.slot))}: ${offers.length} for sale, cheapest first</h2><div class="goods">${offers.map((o) => goods(career, o)).join('')}</div>`;
  }
  const link = (id, name, says) => `<button class="shop-link" data-do="site" data-id="${id}"><b>${escapeHtml(name)}</b><span>${escapeHtml(says)}</span></button>`;
  return `${head}<h2>Or go to a shop</h2><div class="shop-links">
    ${link(YARD, 'The junk yard', `Used parts and Backyard scrap, cheap. ${career.shop.stock.length} ads today`)}
    ${Object.entries(SHOPS).map(([id, s]) => link(id, s.name, s.sells)).join('')}</div>`;
}

function makerPage(career, maker) {
  const { name, slogan, about } = SHOPS[maker], offers = inSlot(catalogue(maker));
  return `<div class="masthead"><div class="name">${escapeHtml(name)}</div><div class="slogan">${escapeHtml(slogan)}</div></div>
    <p class="about">${escapeHtml(about)} ${catalogue(maker).every((o) => o.slot === 'hull') ? '' : 'All parts new. '}Delivered while you wait.</p>${lockedNote(career)}${slotRow()}
    <div class="goods">${offers.map((o) => goods(career, o)).join('') || '<p class="about">Nothing in our range for that. Try the parts index.</p>'}</div>`;
}

function yardPage(career) {
  const n = career.shop.racesLeft, ads = inSlot(career.shop.stock), spares = inSlot(spareItems(career));
  // Left over from the engine bench. While that is shut, this is the only place to get anything for them.
  const pieces = ENGINE_BENCH.open || !['all', 'engines'].includes(shop.slot) ? [] : career.pieces;
  return `<div class="masthead"><div class="name">The Junk Yard</div><div class="slogan">Small ads. New ones every ${SHOP_RESTOCK_RACES} career races, next in ${n}</div></div>
    <p class="about">The yard weighs and checks every part itself. Believe the percentage, not the seller.${ENGINE_BENCH.open ? ' Wrecked engines have one good piece, for the engine bench.' : ''}</p>${lockedNote(career)}${slotRow()}
    <div class="goods">${ads.map((o) => goods(career, o)).join('') || '<p class="about">No ads for that. Race to bring in new ones, or try the parts index.</p>'}</div>
    <h2>Sell your spares</h2><div class="goods">${spares.map((it) => `<div class="card-part slim">${partHead(it)}<button data-do="sell" data-id="${it.id}">Sell · ${credits(sellPrice(it))}</button></div>`).join('')
      + pieces.map((p) => `<div class="card-part slim"><div class="part-name">${escapeHtml(itemTitle(p))}</div><div class="cond ${condClass(p.cond)}">${Math.round(p.cond * 100)}%</div><button data-do="piecesell" data-id="${p.id}">Sell · ${credits(sellPrice(p))}</button></div>`).join('')
      || '<p class="about">Nothing spare to sell.</p>'}</div>`;
}

/** Everything you mean to buy, what it comes to and what your pod would be with all of it on. */
function basketPage(career) {
  const offers = basketOffers(career), total = totalPrice(offers), short = total - career.credits;
  const head = '<div class="masthead"><div class="name">Your basket</div><div class="slogan">One order, every shop</div></div>';
  if (!offers.length) return `${head}<p class="about">Empty. Add parts from any shop to see what they would do together.</p>`;
  const twice = new Set(offers.map((o) => o.slot)).size < offers.length;
  const after = basketSpec(career), off = short > 0 ? ' disabled' : '';
  return `${head}${lockedNote(career)}<table class="bill">${offers.map((o) => `<tr><td>${partHead(o)}</td><td>${escapeHtml(slotName(o.slot))}</td><td>${credits(o.price)}</td><td><button data-do="drop" data-id="${o.id}">Take out</button></td></tr>`).join('')}
      <tr class="total"><td colspan="2">Total</td><td>${credits(total)}</td><td></td></tr></table>
    <div class="card-part" data-preview="basket"><div class="against">All of it on your pod:</div>${changeLines(compareBuilds(garageSpec(career), after))}${entryWarnings(career, after, offers.map((o) => o.slot))}</div>
    ${twice ? '<p class="about">Two parts here are for the same slot. The lower one goes on the pod, the other on the rack.</p>' : ''}${short > 0 ? `<div class="notice">You are ${credits(short)} short.</div>` : ''}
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
  const same = !used && fitted?.part === o.part ? `<div class="have">The same part as on your pod, which is at ${Math.round(fitted.cond * 100)}%</div>` : '';
  const ad = used ? adText(o) : null, wreck = o.wreck ? `<div class="have">Its ${o.wreck} is good, the rest is scrap. For the engine bench</div>` : '';
  return `<div class="card-part" data-preview="offer:${o.id}">${partPicture(o.slot, o.part)}<div class="price">${credits(o.price)}</div>${partHead(o)}
    <div class="blurb">${ad ? `"${escapeHtml(ad.text)}" <span class="seller">${escapeHtml(ad.seller)}</span>` : escapeHtml(part.blurb)}</div>
    <div class="against">${escapeHtml(slotName(o.slot))}, on your pod:</div>${changeLines(changeFrom(career, o))}${same}${wreck}${entryWarnings(career, specWith(career, o.slot, o), [o.slot])}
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
  return { ...result, text: `${result.text}. ${on === result.items.length ? 'On the pod' : on ? `${on} on the pod, the rest on the rack` : 'On the rack'}` };
}

/**
 * What each button on a page does. Returns a result to save and announce ({ ok, text }), 'page' if another page
 * is open now, or nothing if the page only needs drawing again.
 * @type {Record<string, (career: any, id: string) => any>}
 */
export const shopActions = {
  site: (_, id) => { shop.site = id; return 'page'; },
  shopslot: (_, id) => { shop.slot = id; return 'page'; },
  add: (_, id) => { if (!shop.basket.includes(id)) shop.basket.push(id); },
  drop: (_, id) => { shop.basket = shop.basket.filter((other) => other !== id); },
  buyfit: (career, id) => order(career, [id], true),
  trade: (career, id) => tradeHull(career, id),
  order: (career) => order(career, shop.basket, false),
  orderfit: (career) => order(career, shop.basket, true),
  sell: (career, id) => sellItem(career, id),
};
