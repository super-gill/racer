/**
 * The sponsors board in the hangar: letters from the makers who might sign you, the deal you have, and the small
 * sponsors with their stickers. The rules are in shared/deals.js. hangar.js shows the page in its panel and passes on
 * the clicks (sponsorActions), like the parts shops.
 */
import { BRANDS, sponsorDef } from '../shared/brands.js';
import { MAKER_DEALS, MISSES_ALLOWED, SPONSOR_PAY, SPONSOR_RACES, SPOTS, freeSpots, sponsorLetters, sponsorPay, signSponsor, dropSponsor,
  makerOffers, signDeal, leaveDeal, loanItems, podiumBonus, worksSpec, WORKS_DRIVES } from '../shared/deals.js';
import { PARTS, describeStats, partStats } from '../shared/parts.js';
import { specWithAll } from '../shared/garage.js';
import { buildLocked } from '../shared/career.js';
import { ratingAsNew } from '../shared/podBuild.js';
import { LEAGUES, leagueOf, leagueEntry, eventEntry } from '../shared/season.js';
import { cupDef } from '../shared/cups.js';
import { partPicture, podPicture } from './partPictures.js';
import { credits, changeLines } from './partCards.js';
import { stickerPicture } from './adverts.js';
import { escapeHtml } from './dom.js';

let leaving = false;                     // asked to walk out on a maker, not yet sure

/** Opened again: nothing half decided. */
export function openSponsors() { leaving = false; }

/** A maker's works pod, as a spec, set up for the next event. */
export const worksPodSpec = (career, maker) => worksSpec(maker, eventEntry(career.season).rule);
/** A maker's special parts on your pod, as a spec, for the before and after bars. */
export const dealSpec = (career, maker) => specWithAll(career, loanItems(maker));

export function sponsorPage(career) {
  const { deal } = career, amateur = leagueOf(career.season) === 0;
  const makers = amateur ? `<div class="notice">The Yard League is for amateurs, so no maker may sign you there. Get up to the ${escapeHtml(LEAGUES[1].name)} and they will write. Small sponsors are welcome in any league.</div>`
    : deal ? dealCard(career) : `<div class="letters">${makerOffers(career).map((o) => letter(career, o)).join('')}</div>`;
  return `<div class="shop-page site-board">
    <h2>${deal ? 'The maker you fly for' : 'Fly for a maker'}</h2>
    ${deal || amateur ? '' : '<p class="about">One maker at a time, until the season ends. Its name goes on your pod.</p>'}${makers}
    ${smallSponsors(career)}</div>`;
}

/** What a maker's cash covers, in words. */
function cashWords(career, maker) {
  const { cash, win } = MAKER_DEALS[maker];
  return `${cash === 'fees' ? 'Pays every entry fee' : 'Pays for your home track and your crew, up to the crew your league uses'}${win ? `, and ${Math.round(win * 100)}% on top of the prize when you win` : ''}.`;
}

/** What a maker wants for each kind of deal, in words. */
const wants = (cup) => ({ cash: `Finish your season races. Miss more than ${MISSES_ALLOWED} and the deal is off.`, parts: `A podium in the ${cup ? cupDef(cup).name : 'championship'}.`, works: 'A top three finish in the season.' });
const otherPart = (maker) => { const [, [slot, part]] = Object.entries(MAKER_DEALS[maker].parts); return PARTS[slot][part].name; };

function specials(maker) {
  return `<div class="specials">${Object.entries(MAKER_DEALS[maker].parts).map(([slot, part]) => {
    const { gains, costs } = describeStats(partStats(slot, PARTS[slot][part]));
    return `<div>${partPicture(slot, part)}<b>${escapeHtml(PARTS[slot][part].name)}</b>${changeLines({ better: gains, worse: costs })}</div>`;
  }).join('')}</div>`;
}

/** One maker's letter: its cash deal, its parts deal, and what is in the way of either. */
function letter(career, { maker, closed, cash, parts, works, price, cup, cold }) {
  const { name } = BRANDS[maker], { says } = MAKER_DEALS[maker], want = wants(cup), { limit } = leagueEntry(career.season);
  const head = `<div class="letter site-${maker}"><div class="masthead"><div class="name">${escapeHtml(name)}</div></div>`;
  if (closed) return `${head}<p class="about">${escapeHtml(closed)}</p></div>`;
  const rating = ratingAsNew(dealSpec(career, maker)), locked = buildLocked(career), legend = !!career.pod.body, short = price > career.credits;
  const over = limit && rating > limit ? `<div class="cost">Your pod would rate ${rating} as new. The limit here is ${limit}, so something else has to come off.</div>` : '';
  return `${head}<p class="about">"${escapeHtml(says)}"</p>${cold ? '<div class="cost">You let them down, so there is no offer this season.</div>' : ''}
    <div class="card-part"><div class="part-name">Cash</div><div>${escapeHtml(cashWords(career, maker))}</div><div class="against">They want: ${escapeHtml(want.cash)}</div>
      ${cash ? `<button class="buy" data-do="sign" data-id="${maker}:cash">Sign for cash</button>` : cold ? '' : '<div class="have">For pilots who finished 9th or better in their league last season.</div>'}</div>
    <div class="card-part" data-preview="deal:${maker}"><div class="part-name">Special parts, on loan</div>${specials(maker)}
      <div>Kept as new for nothing. The engine is sealed: it stays on until the deal ends.</div>${over}
      <div class="against">They want: ${escapeHtml(want.parts)} It pays ${credits(podiumBonus(career))}, and if you win, the ${escapeHtml(otherPart(maker))} is yours to keep.</div>
      ${parts ? `<button class="buy" data-do="sign" data-id="${maker}:parts"${locked || legend ? ' disabled' : ''}>Sign for the parts</button>`
    : `<div class="have">No offer yet. A championship podium or a top three season brings one. You can pay your way in, and then missing the podium costs you nothing.</div>
      <button data-do="sign" data-id="${maker}:buy"${locked || short || legend ? ' disabled' : ''}>Buy in for ${credits(price)}</button>${short ? ` <span class="sub">${credits(price - career.credits)} short</span>` : ''}`}
      ${locked ? '<div class="have">Your build is locked until this championship ends.</div>' : legend ? '<div class="have">Its parts don\'t go on a legendary pod. Put another one on the stands first.</div>' : ''}</div>
    ${works === null ? '' : worksCard(career, maker, works, locked)}</div>`;
}

/** A works drive: the pod, what it takes and what they want. */
function worksCard(career, maker, offered, locked) {
  const spec = worksPodSpec(career, maker);
  return `<div class="card-part" data-preview="works:${maker}">${podPicture(spec)}<div class="part-name">Works drive: the ${escapeHtml(WORKS_DRIVES[maker].name)}</div>
    <div>Its own pod until the season ends, rating ${ratingAsNew(spec)}, with every repair paid. They set it up for each championship's rule, and nobody else touches it.</div><div class="against">They want: ${escapeHtml(wants(null).works)}</div>
    ${offered ? `<button class="buy" data-do="sign" data-id="${maker}:works"${locked ? ' disabled' : ''}>Take the works drive</button>` : '<div class="have">Not for money. A top three season in the Homeworld Championship or above brings an offer.</div>'}</div>`;
}

/** The deal you have: what you get, how it is going and the way out. */
function dealCard(career) {
  const { maker, kind, cup, met, misses, bought } = career.deal, parts = kind === 'parts', { name } = BRANDS[maker];
  const works = kind === 'works', locked = kind !== 'cash' && buildLocked(career);
  const how = works ? '<div class="against">Decided when the season ends.</div>' : !parts ? `<div class="${misses ? 'cost' : 'gain'}">${misses ? `${misses} missed so far. ${misses < MISSES_ALLOWED ? 'One more is forgiven.' : 'The next one ends it.'}` : 'None missed so far.'}</div>`
    : met === null ? '<div class="against">Still to come.</div>' : met ? '<div class="gain">Done. They are delighted.</div>' : `<div class="cost">Missed.${bought ? '' : ' They won\'t make you an offer next season.'}</div>`;
  return `<div class="letter site-${maker}"><div class="masthead"><div class="name">${escapeHtml(name)}</div><div class="slogan">Until the end of season ${career.season.n}</div></div>
    <div class="card-part"><div class="part-name">${works ? `Works drive: the ${escapeHtml(WORKS_DRIVES[maker].name)}` : parts ? 'Special parts, on loan' : 'Cash'}</div>${works ? `${podPicture(worksPodSpec(career, maker))}<div>Every repair is paid. They set it up for each championship's rule.</div>` : parts ? `${specials(maker)}<div>Kept as new for nothing. The engine is sealed: it stays on until the deal ends.</div>` : `<div>${escapeHtml(cashWords(career, maker))}</div>`}
    <div class="against">They want: ${escapeHtml(wants(cup)[kind])}</div>${how}
    ${leaving ? `<div class="notice">Walk out on ${escapeHtml(name)}? ${works ? 'The pod goes back, and ' : parts ? 'The parts go back, and ' : ''}there will be no offer from them next season.</div><button data-do="leaveyes">Yes, walk out</button><button data-do="leaveno">Stay</button>`
    : `<button data-do="leavedeal"${locked ? ' disabled' : ''}>Walk out</button>`}</div></div>`;
}

/** The small sponsors: whose stickers are on, and who else has written. */
function smallSponsors(career) {
  const free = freeSpots(career), most = SPOTS[leagueOf(career.season)], n = career.shop.racesLeft;
  const card = (id, foot) => {
    const { name, says, pays } = sponsorDef(id), { when } = SPONSOR_PAY[pays];
    return `<div class="card-part">${stickerPicture(id)}<div class="part-name">${escapeHtml(name)}</div><div class="blurb">"${escapeHtml(says)}"</div>
      <div class="pays">${pays === 'fee' ? `Pays ${escapeHtml(when)}` : `<b>${credits(sponsorPay(career, id))}</b> for ${escapeHtml(when)}`}</div>${foot}</div>`;
  };
  const on = career.sponsors.map(({ id, races }) => card(id, `<div class="against">${sponsorDef(id).pays === 'fee' ? 'Until it has paid' : `${races} race${races === 1 ? '' : 's'} left`}</div><button data-do="peel" data-id="${id}">Peel it off</button>`));
  const letters = sponsorLetters(career).map((id) => card(id, `<button class="buy" data-do="stick" data-id="${id}"${free ? '' : ' disabled'}>Stick it on</button>`));
  return `<h2>Small sponsors on your pod: ${career.sponsors.length} of ${most}</h2>
    <p class="about">They pay after career races in your own pod, not the loaner. A contract is ${SPONSOR_RACES} races, or one entry fee. The higher your league, the more they pay and the more stickers fit.</p>
    <div class="goods">${on.join('') || '<p class="about">None yet. Your pod has a lot of empty paint.</p>'}</div>
    <h2>Letters</h2>${free ? '' : '<p class="about">No room for more. Peel one off, or wait for one to run out.</p>'}
    <div class="goods">${letters.join('') || '<p class="about">You have signed everybody who wrote.</p>'}</div>
    <p class="about">New letters come with the junk yard's new ads, in ${n} race${n === 1 ? '' : 's'}.</p>`;
}

/**
 * What each button does. Returns a result to save and announce ({ ok, text }), or nothing if the page only needs drawing again.
 * @type {Record<string, (career: any, id: string) => any>}
 */
export const sponsorActions = {
  sign: (career, id) => { const [maker, kind] = id.split(':'); return signDeal(career, maker, kind); },
  leavedeal: () => { leaving = true; },
  leaveno: () => { leaving = false; },
  leaveyes: (career) => { leaving = false; return leaveDeal(career); },
  stick: (career, id) => signSponsor(career, id),
  peel: (career, id) => dropSponsor(career, id),
};
