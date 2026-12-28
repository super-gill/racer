/**
 * The sponsors board in the hangar, as lists (listPage.js): the makers who might sign you and all their terms, the deal you have, and the
 * small sponsors' stickers on your frame. Who has written to you is on the computer (inboxPage.js). The rules are in shared/deals.js. hangar.js shows the page in its panel and passes on
 * the clicks (sponsorActions), like the parts shops.
 */
import { BRANDS, sponsorDef } from '../shared/brands.js';
import { MAKER_DEALS, MISSES_ALLOWED, SPONSOR_PAY, SPONSOR_RACES, SPOTS, freeSpots, sponsorLetters, sponsorPay, dropSponsor,
  makerOffers, signDeal, leaveDeal, loanItems, podiumBonus, worksSpec, WORKS_DRIVES } from '../shared/deals.js';
import { PARTS, describeStats, partStats } from '../shared/parts.js';
import { withShape } from '../shared/shapes.js';
import { specWithAll } from '../shared/garage.js';
import { ratingAsNew } from '../shared/podBuild.js';
import { LEAGUES, leagueOf, leagueEntry, eventEntry } from '../shared/season.js';
import { cupDef } from '../shared/cups.js';
import { partPicture, podPicture } from './partPictures.js';
import { credits } from './partCards.js';
import { stickerPicture } from './adverts.js';
import { listPage } from './listPage.js';

/** @typedef {import('./listPage.js').Item} Item
 *  @typedef {import('./listPage.js').Fact} Fact */

const page = {
  tab: 'small',                          // 'small' (the stickers) | 'makers'
  leaving: false,                        // asked to walk out on a maker, not yet sure
};

/** Opened again: the small sponsors or the makers, and nothing half decided. */
export function openSponsors(tab = 'small') { Object.assign(page, { tab, leaving: false }); }

/** A maker's works pod, as a spec, set up for the next event. */
export const worksPodSpec = (career, maker) => worksSpec(maker, eventEntry(career.season).rule);
/** A maker's special parts on your pod, as a spec, for the before and after bars. */
export const dealSpec = (career, maker) => specWithAll(career, loanItems(maker));

/** The page that is open, for listPage.js to draw. */
export function sponsorPage(career) {
  const { deal } = career, leaving = page.leaving && page.tab === 'makers' && deal;
  return listPage({ key: `sponsors:${page.tab}`, title: 'Sponsors', look: 'site-hangar', purse: credits(career.credits), empty: '', items: page.tab === 'small' ? smallItems(career) : makerItems(career),
    tabs: ['sponsortab', [['small', `Small sponsors (${career.sponsors.length} of ${SPOTS[leagueOf(career.season)]})`], ['makers', 'Makers']], page.tab],
    ...(leaving ? { ask: { text: `Walk out on ${BRANDS[deal.maker].name}? ${deal.kind === 'works' ? 'The frame goes back, and ' : deal.kind === 'parts' ? 'The parts go back, and ' : ''}there will be no offer from them next season.`, acts: [{ do: 'leaveyes', label: 'Yes, walk out' }, { do: 'leaveno', label: 'Stay' }] } } : {}) });
}

/* ---------- The makers ---------- */

/** What a maker's cash covers, in words. */
export function cashWords(career, maker) {
  const { cash, win } = MAKER_DEALS[maker];
  return `${cash === 'fees' ? 'Pays every entry fee' : 'Pays for your home track and your crew, up to the crew your league uses'}${win ? `, and ${Math.round(win * 100)}% on top of the prize when you win` : ''}.`;
}

/** What a maker wants for each kind of deal, in words. */
const wants = (cup) => ({ cash: `Finish your season races. Miss more than ${MISSES_ALLOWED} and the deal is off.`, parts: `A podium in the ${cup ? cupDef(cup).name : 'championship'}.`, works: 'A top three finish in the season.' });
const otherPart = (maker) => { const [, [slot, part]] = Object.entries(MAKER_DEALS[maker].parts); return PARTS[slot][part].name; };
const firstPart = (maker) => { const [[slot, part]] = Object.entries(MAKER_DEALS[maker].parts); return partPicture(slot, part); };

/** A maker's special parts and what each is good and bad at. @returns {Fact[]} */
const specials = (maker) => Object.entries(MAKER_DEALS[maker].parts).map(([slot, part]) => {
  const { gains, costs } = describeStats(withShape(slot, part, partStats(slot, PARTS[slot][part]))), say = (rows) => rows.map((r) => r.text ?? r).join(', ');
  return [PARTS[slot][part].name, [say(gains), say(costs)].filter(Boolean).join('. But ')];
});
const SEALED = 'Kept as new for nothing. The engine is sealed: it stays on until the deal ends.';

/** The maker you fly for, or a letter from each who might sign you. @returns {Item[]} */
function makerItems(career) {
  if (leagueOf(career.season) === 0) return [{ id: 'amateur', name: 'None yet', note: `From the ${LEAGUES[1].name} up`, details: () => ({ name: 'Fly for a maker', says: `The Yard League is for amateurs, so no maker may sign you there. Get up to the ${LEAGUES[1].name} and they will write. Small sponsors are welcome in any league.` }) }];
  if (career.deal) return [dealItem(career)];
  return makerOffers(career).flatMap((o) => offerItems(career, o));
}

/** One maker's letter: a line for its cash deal, its parts deal and its works drive, and what is in the way of each. @returns {Item[]} */
function offerItems(career, { maker, closed, cash, parts, works, price, cup, cold }) {
  const { name } = BRANDS[maker], { says } = MAKER_DEALS[maker], want = wants(cup), { limit } = leagueEntry(career.season), look = `site-${maker}`, quote = `"${says}"`;
  if (closed) return [{ id: maker, name, note: 'Not signing you now', group: name, look, details: () => ({ name, slogan: 'Not now', says: closed }) }];
  const rating = ratingAsNew(dealSpec(career, maker)), legend = !!career.pod.body, short = price - career.credits, coldly = cold ? 'You let them down, so there is no offer this season.' : '';
  const over = limit && rating > limit ? [`Your frame would rate ${rating} as new. The limit here is ${limit}, so something else has to come off.`] : [];
  const item = (kind, label, more) => /** @type {Item} */ ({ id: `${maker}:${kind}`, name: label, group: name, look, ...more });
  return [
    item('cash', 'Cash', { note: cashWords(career, maker), mark: cash ? 'On offer' : '', acts: cash ? [{ do: 'sign', id: `${maker}:cash`, label: 'Sign for cash' }] : [], why: cash ? '' : coldly || 'For pilots who finished 9th or better in their league last season.',
      details: () => ({ name: `${name}: cash`, slogan: 'One maker at a time, until the season ends', says: quote, facts: [['You get', cashWords(career, maker), 'gain'], ['They want', want.cash]] }) }),
    item('parts', 'Special parts, on loan', { note: Object.entries(MAKER_DEALS[maker].parts).map(([slot, part]) => PARTS[slot][part].name).join(', '), mark: parts ? 'On offer' : '', side: parts ? '' : credits(price), poor: short > 0 || legend, preview: `deal:${maker}`, picture: firstPart(maker),
      acts: [parts ? { do: 'sign', id: `${maker}:parts`, label: 'Sign for the parts', off: legend } : { do: 'sign', id: `${maker}:buy`, label: `Buy in for ${credits(price)}`, off: short > 0 || legend }],
      why: legend ? 'Its parts don\'t go on a legendary frame. Put another one on the stands first.' : parts ? '' : `${coldly || 'No offer yet. A championship podium or a top three season brings one.'} You can pay your way in, and then missing the podium costs you nothing.${short > 0 ? ` You are ${credits(short)} short.` : ''}`,
      details: () => ({ name: `${name}: parts`, slogan: 'One maker at a time, until the season ends', picture: firstPart(maker), says: SEALED, facts: [...specials(maker), ['They want', `${want.parts} It pays ${credits(podiumBonus(career))}, and if you win, the ${otherPart(maker)} is yours to keep.`]], warn: over }) }),
    ...(works === null ? [] : [item('works', 'Works drive', { note: `The ${WORKS_DRIVES[maker].name}`, mark: works ? 'On offer' : '', preview: `works:${maker}`, picture: podPicture(worksPodSpec(career, maker)), acts: works ? [{ do: 'sign', id: `${maker}:works`, label: 'Take the works drive' }] : [], why: works ? '' : 'Not for money. A top three season in the Homeworld Championship or above brings an offer.',
      details: () => ({ name: `${name}: the ${WORKS_DRIVES[maker].name}`, slogan: 'One maker at a time, until the season ends', picture: podPicture(worksPodSpec(career, maker)), says: 'Its own frame until the season ends, with every repair paid. They set it up for each championship\'s rule, and nobody else touches it.',
        facts: [['Frame rating', String(ratingAsNew(worksPodSpec(career, maker)))], ['They want', want.works]] }) })]),
  ];
}

/** The deal you have: what you get, how it is going and the way out. @returns {Item} */
function dealItem(career) {
  const { maker, kind, cup, met, misses, bought } = career.deal, { name } = BRANDS[maker];
  const what = { works: `Works drive: the ${WORKS_DRIVES[maker]?.name}`, parts: 'Special parts, on loan', cash: 'Cash' }[kind];
  const how = /** @type {Fact} */ (kind === 'works' ? ['So far', 'Decided when the season ends'] : kind === 'cash' ? ['So far', misses ? `${misses} missed. ${misses < MISSES_ALLOWED ? 'One more is forgiven.' : 'The next one ends it.'}` : 'None missed', misses ? 'cost' : 'gain']
    : met === null ? ['So far', 'Still to come'] : met ? ['So far', 'Done. They are delighted.', 'gain'] : ['So far', `Missed.${bought ? '' : ' They won\'t make you an offer next season.'}`, 'cost']);
  return { id: maker, name, note: what, mark: 'Yours', look: `site-${maker}`, acts: [null, { do: 'leavedeal', label: 'Walk out' }], details: () => ({ name, slogan: `Until the end of season ${career.season.n}`, picture: kind === 'works' ? podPicture(worksPodSpec(career, maker)) : kind === 'parts' ? firstPart(maker) : '',
    says: { works: 'Every repair is paid. They set it up for each championship\'s rule.', parts: SEALED, cash: cashWords(career, maker) }[kind], facts: [...(kind === 'parts' ? specials(maker) : []), ['They want', wants(cup)[kind]], how] }) };
}

/* ---------- The small sponsors ---------- */

/** Whose stickers are on, and the way to the letters from others. @returns {Item[]} */
function smallItems(career) {
  const free = freeSpots(career), n = career.shop.racesLeft, races = (k) => `${k} race${k === 1 ? '' : 's'}`;
  const line = (id, group, more) => {
    const { name, says, pays } = sponsorDef(id), { when } = SPONSOR_PAY[pays], fee = pays === 'fee', worth = fee ? '' : credits(sponsorPay(career, id));
    return /** @type {Item} */ ({ id, name, note: fee ? `Pays ${when}` : `For ${when}`, group, side: worth, ...more, details: () => ({ picture: `<div class="photo sticker-shot">${stickerPicture(id)}</div>`, says: `"${says}"`,
      facts: [['Pays', fee ? when : `${worth} for ${when}`, 'gain'], ['For', fee ? 'One entry fee' : `${SPONSOR_RACES} career races in your own frame, not the loaner`], ...(more.left ? [/** @type {Fact} */ (['Left', more.left])] : [])] }) });
  };
  const on = career.sponsors.map(({ id, races: k }) => { const left = sponsorDef(id).pays === 'fee' ? 'Until it has paid' : `${races(k)} left`; return line(id, 'On your frame', { mark: left, left, acts: [{ do: 'peel', id, label: 'Peel it off' }] }); });
  const wrote = sponsorLetters(career).length;
  return [...on, /** @type {Item} */ ({ id: 'letters', name: wrote ? `${wrote} letter${wrote === 1 ? '' : 's'} from sponsors` : 'No letters', note: wrote ? 'On the computer, with your messages' : `New ones in ${races(n)}`, group: free ? `Room for ${free} more` : 'No room for more', goes: !!wrote,
    acts: wrote ? [{ do: 'mail', label: 'Read them' }] : [], details: () => ({ says: wrote ? 'Small sponsors write to you. Read their letters on the computer, and stick on the ones you like.' : `You have signed everybody who wrote. New letters come with the junk yard's new ads, in ${races(n)}.` }) })];
}

/**
 * What each button does. Returns a result to save and announce ({ ok, text }), or nothing if the page only needs drawing again.
 * @type {Record<string, (career: any, id: string) => any>}
 */
export const sponsorActions = {
  sponsortab: (career, id) => { Object.assign(page, { tab: id, leaving: false }); return 'page'; },
  sign: (career, id) => { const [maker, kind] = id.split(':'); return signDeal(career, maker, kind); },
  leavedeal: () => { page.leaving = true; },
  leaveno: () => { page.leaving = false; },
  leaveyes: (career) => { page.leaving = false; return leaveDeal(career); },
  peel: (career, id) => dropSponsor(career, id),
};
