/**
 * The messages page of the hangar's computer, as a list (listPage.js): showdowns, invitations, makers who would sign you
 * and small sponsors, each a letter you can answer on the spot. Which there are is in shared/inbox.js, and what an answer
 * does in shared/career.js and deals.js. shopPages.js shows it as the computer's first page. hangar.js passes on the clicks
 * (inboxActions) and puts mailStrip over everything in the hangar while there is something new.
 */
import { messages, offersEnd, readAll, unread, waiting } from '../shared/inbox.js';
import { inviteDef } from '../shared/callouts.js';
import { clash, isLate, nextEvent } from '../shared/calendar.js';
import { eventEntry, eventInfo, eventPay, standingOf } from '../shared/season.js';
import { declineDuel, dnsCost, goesBy, joinEvent, missingSlots, stakeTrouble } from '../shared/career.js';
import { MAKER_DEALS, SPONSOR_PAY, SPONSOR_RACES, WORKS_DRIVES, freeSpots, podiumBonus, signDeal, signSponsor, sponsorPay } from '../shared/deals.js';
import { BRANDS, sponsorDef } from '../shared/brands.js';
import { cupDef } from '../shared/cups.js';
import { PARTS } from '../shared/parts.js';
import { entryFaults } from '../shared/entry.js';
import { garageSpec } from '../shared/garage.js';
import { racerDef } from '../shared/racers.js';
import { trackDef } from '../shared/tracks.js';
import { awayText, shortName, whenText } from './eventWords.js';
import { cashWords } from './sponsorPage.js';
import { lightNext } from './listPage.js';
import { credits } from './partCards.js';
import { stickerPicture } from './adverts.js';
import { trackPicture } from './trackMap.js';
import { escapeHtml, ordinal } from './dom.js';

/** @typedef {import('./listPage.js').Item} Item
 *  @typedef {import('./listPage.js').Fact} Fact
 *  @typedef {import('../shared/inbox.js').Message} Message */

export const INBOX = 'messages';
const page = {
  /** @type {string[]} */
  fresh: [],                             // new when you opened it: marked until you open it again
  /** @type {{ what: 'swap' | 'sign', id: string } | null} */
  ask: null,                             // the question open, and the message it is about
};

/** Opened: they are read now. The first is lit. */
export function openInbox(career) {
  Object.assign(page, { fresh: readAll(career), ask: null });
  const [first] = messages(career);
  if (first) lightNext(`${INBOX}:all`, first.id);
}

/** For the tab, the list of places and the sign on the computer: how many to look at. */
export const newCount = (career) => waiting(career).length;

/** The page, for shopPages.js to put with the computer's others. */
export function inboxPage(career) {
  const list = messages(career), about = list.find((m) => m.id === page.ask?.id);
  return { look: `site-${INBOX}`, empty: 'No messages. Rivals, makers and sponsors will write to you here.', items: list.map((m) => ({ mark: page.fresh.includes(m.id) ? 'New' : '', ...ITEMS[m.kind](career, m) })),
    ...(about ? { ask: question(career, about) } : {}) };
}

/* ---------- The letters ---------- */

const GROUPS = { duel: 'Wants an answer', invite: 'Invitations', maker: 'Makers', sponsor: 'Small sponsors' };
const by = (s, event) => `${whenText(s, event)}, ${awayText(s, event)}`;

/** What else you signed up for that day, and what leaving it costs. @returns {Fact[]} */
function clashFacts(career, event) {
  const other = clash(career.season, event);
  if (!other) return [];
  const cost = dnsCost(career, other);
  return [['Clashes with', isLate(career.season, other) ? `${eventInfo(other).name}. Leaving that now is a DNS${cost ? `, and ${credits(cost)} lost` : ''}` : `${eventInfo(other).name}. You can still swap for free`, isLate(career.season, other) ? 'cost' : undefined]];
}
/** @returns {Fact} */
function frameFact(career, event) {
  const faults = missingSlots(career).length ? ['It has an empty slot.'] : entryFaults(garageSpec(career), eventEntry(career.season, event)).map((f) => f.text);
  return ['Your frame', faults.length ? `Can't enter yet. ${faults.join(' ')}` : 'Can enter', faults.length ? 'cost' : 'gain'];
}

/** @type {Record<string, (career: any, m: Message) => Item>} */
const ITEMS = {
  duel(career, { id, event }) {
    const s = career.season, { name } = racerDef(event.duel), short = stakeTrouble(career, event), next = nextEvent(s), last = goesBy(career, next).some((e) => e.event === event);
    return { id, name, note: `Wants a showdown for ${credits(event.stake)}`, group: GROUPS.duel, side: awayText(s, event),
      acts: [{ do: 'msgtake', id, label: `Take it on for ${credits(event.stake)}`, off: !!short }, { do: 'msgrefuse', id, label: 'Turn it down' }], why: short ? `${short}.` : '',
      details: () => ({ picture: trackPicture([event.open]), name: `${name} wants a showdown`, says: `"You and me at ${trackDef(event.open).name}. ${credits(event.stake)} each, and the winner takes the lot."`,
        facts: [['Answer by', by(s, event), 'cost'], ['You put up', credits(event.stake)], ['Winner takes', `${credits(2 * event.stake)}. If neither of you gets home, you both have your money back`], ['Up against', `${name}, ${ordinal(standingOf(s, event.duel).place)} in your league`], ...clashFacts(career, event), frameFact(career, event)],
        warn: last ? [`Race the ${eventInfo(next).name} first and your answer is no.`] : [] }) };
  },
  invite(career, { id, event }) {
    const s = career.season, { name, blurb, for: why } = inviteDef(event.invite);
    return { id, name, note: `You are invited, at ${trackDef(event.open).name}`, group: GROUPS.invite, side: awayText(s, event),
      acts: [{ do: 'msgjoin', id, label: clash(s, event) ? 'Swap to this one' : 'Sign up' }, { do: 'msgcal', id: String(s.calendar.indexOf(event)), label: 'See it on the calendar' }],
      details: () => ({ picture: trackPicture([event.open]), name, says: `${blurb} You are invited for ${why}.`, facts: [['Answer by', by(s, event)], ['Win it', credits(eventPay(s, event).win), 'gain'], ['Track', trackDef(event.open).name], ...clashFacts(career, event), frameFact(career, event)] }) };
  },
  maker(career, { id, maker, offer, kinds }) {
    const { name } = BRANDS[maker], { says, parts } = MAKER_DEALS[maker], end = offersEnd(career.season), legend = !!career.pod.body, one = kinds.length === 1, off = one && kinds[0] === 'parts' && legend;
    const what = { cash: ['Cash', cashWords(career, maker)], parts: ['Parts, on loan', `${Object.entries(parts).map(([slot, part]) => PARTS[slot][part].name).join(' and ')}. They want a podium in the ${cupDef(offer.cup).name}, and pay ${credits(podiumBonus(career))} for it`], works: ['Works drive', `The ${WORKS_DRIVES[maker]?.name}, their own frame, for the season. They want a top three finish`] };
    return { id, name, note: 'Would like to sign you', group: GROUPS.maker,
      acts: [{ do: 'msgsign', id, label: one ? { cash: 'Sign for cash', parts: 'Sign for the parts', works: 'Take the works drive' }[kinds[0]] : 'Sign with them', off }, { do: 'msgterms', id: maker, label: 'See all the terms' }],
      why: off ? 'Its parts don\'t go on a legendary frame. Put another one on the stands first.' : '',
      details: () => ({ name: `${name} would like to sign you`, says: `"${says}"`, facts: [...kinds.map((kind) => /** @type {Fact} */ ([what[kind][0], what[kind][1], 'gain'])), ['For', 'The rest of the season. One maker at a time'], ...(end ? [/** @type {Fact} */ (['Open until', `The ${shortName(end)} begins, ${whenText(career.season, end)}`])] : [])] }) };
  },
  sponsor(career, { id, sponsor }) {
    const { name, says, pays } = sponsorDef(sponsor), { when } = SPONSOR_PAY[pays], fee = pays === 'fee', worth = credits(sponsorPay(career, sponsor)), free = freeSpots(career), n = career.shop.racesLeft;
    return { id, name, note: fee ? `Pays ${when}` : `For ${when}`, group: GROUPS.sponsor, side: fee ? '' : worth,
      acts: [{ do: 'stick', id: sponsor, label: 'Stick it on', off: !free }, { do: 'open', id: 'sponsors', label: 'See your stickers' }], why: free ? '' : 'No room for more. Peel one off, or wait for one to run out.',
      details: () => ({ picture: `<div class="photo sticker-shot">${stickerPicture(sponsor)}</div>`, says: `"${says}"`,
        facts: [['Pays', fee ? when : `${worth} for ${when}`, 'gain'], ['For', fee ? 'One entry fee' : `${SPONSOR_RACES} career races in your own frame, not the loaner`], ['Answer within', `${n} race${n === 1 ? '' : 's'}`]] }) };
  },
};

/** The question open over a letter. The last answer changes nothing. */
function question(career, m) {
  const s = career.season;
  if (page.ask?.what === 'sign') {
    const label = { cash: 'Cash', parts: 'Parts, on loan', works: 'Works drive' };
    return { text: `What do you want from ${BRANDS[m.maker].name}?`, acts: [...m.kinds.map((kind) => ({ do: 'sign', id: `${m.maker}:${kind}`, label: label[kind], off: kind === 'parts' && !!career.pod.body })), { do: 'msgback', label: 'Not yet' }] };
  }
  const other = clash(s, m.event), cost = other ? dnsCost(career, other) : 0;
  return { text: `Leaving the ${eventInfo(other).name} now is a DNS: ${cost ? `you lose ${credits(cost)}, and` : ''} you can't go back in.`, acts: [{ do: 'msgyes', id: m.id, label: m.kind === 'duel' ? `Take it on for ${credits(m.event.stake)}` : 'Swap to this one' }, { do: 'msgback', label: 'Not yet' }] };
}

/* ---------- The strip over everything ---------- */

/** What one message comes to, in a line. */
function saysOf(career, m) {
  const s = career.season;
  return { duel: () => `${racerDef(m.event.duel).name} wants a showdown for ${credits(m.event.stake)}. Answer by ${whenText(s, m.event)}`, invite: () => `You are invited: ${inviteDef(m.event.invite).name}, ${whenText(s, m.event)}`,
    maker: () => `${BRANDS[m.maker].name} would like to sign you`, sponsor: () => `${sponsorDef(m.sponsor).name} would like to sponsor you` }[m.kind]();
}
/** The first few in a line each. All the small sponsors are one line. @returns {string[]} */
function lines(career, list) {
  const sponsors = list.filter((m) => m.kind === 'sponsor');
  return [...list.filter((m) => m.kind !== 'sponsor').map((m) => saysOf(career, m)), ...(sponsors.length > 1 ? [`${sponsors.length} sponsors would pay to be on your frame`] : sponsors.map((m) => saysOf(career, m)))];
}
const count = (n) => `${n} new message${n === 1 ? '' : 's'}`;
const ENVELOPE = '<svg viewBox="0 0 24 16"><path d="M1 1h22v14H1zM1 1l11 8L23 1"/></svg>';
const button = (kind, key, pad, action, label) => `<button data-do="${action}" class="${kind}" tabindex="-1"><i class="sign pad-only">${pad}</i><i class="sign key-only">${key}</i>${label}</button>`;

/** What is new, along the top, and the button that opens it. Empty when there is nothing to say. */
export function mailStrip(career) {
  const list = waiting(career);
  if (!list.length) return '';
  const fresh = unread(career).length;
  return `<button data-do="mail" tabindex="-1">${ENVELOPE}<b>${fresh ? count(fresh) : 'Waiting for your answer'}</b><span>${escapeHtml(lines(career, list)[0])}</span><em><i class="sign pad-only">Touchpad</i><i class="sign key-only">M</i>Read it on the computer</em></button>`;
}

/** The card that stops you as you come in, for these messages: who has written, and where letters are kept. */
export function mailCard(career, list) {
  const says = lines(career, list), more = says.length > 3 ? list.length - 3 : 0;   // the sponsors' line comes last
  return `<div class="mail-card">${ENVELOPE}<h2>${count(list.length)}</h2>${says.slice(0, 3).map((text) => `<p>${escapeHtml(text)}</p>`).join('')}${more ? `<p>and ${more} more</p>` : ''}
    <div class="buttons">${button('primary', 'Enter', '&#10005;', 'mailread', 'Read now')}${button('', 'Esc', '&#9675;', 'maillater', 'Later')}</div>
    <div class="sub">Letters are kept on the computer in your hangar. <span class="pad-only">Press the touchpad</span><span class="key-only">Press M</span> to open them at any time.</div></div>`;
}

/* ---------- Its buttons ---------- */

const find = (career, id) => messages(career).find((m) => m.id === id);
const accept = (career, m) => { page.ask = null; return m ? joinEvent(career, m.event) : { ok: false, text: 'That offer has gone' }; };
/** Takes an event on, or asks first if that is a DNS somewhere else. */
function take(career, id) {
  const m = find(career, id), other = m && clash(career.season, m.event);
  if (other && isLate(career.season, other) && !stakeTrouble(career, m.event)) { page.ask = { what: 'swap', id }; return null; }
  return accept(career, m);
}

/** One that changes the career returns { ok, text }. @type {Record<string, (career: any, id: string) => any>} */
export const inboxActions = {
  msgtake: take,
  msgjoin: take,
  msgyes: (career, id) => accept(career, find(career, id)),
  msgback: () => { page.ask = null; },
  msgrefuse: (career, id) => { const m = find(career, id); return m ? declineDuel(career, m.event) : { ok: false, text: 'That offer has gone' }; },
  msgsign: (career, id) => {
    const m = find(career, id);
    if (!m?.kinds) return { ok: false, text: 'That offer has gone' };
    if (m.kinds.length > 1) { page.ask = { what: 'sign', id }; return null; }
    return signDeal(career, m.maker, m.kinds[0]);
  },
  stick: (career, id) => signSponsor(career, id),
};
