/**
 * The messages on the hangar's computer: everybody who wants something of you and waits for an answer. Nothing here is a
 * thing of its own. A message is there for as long as what it is about: a showdown and an invitation (callouts.js), what a
 * maker offers and which small sponsors have written (deals.js). Answer it, or let it run out, and it has gone.
 *
 * In the career save (career.js): mail { read: [ids], told: [ids], met }, the messages you have opened, the ones the hangar has
 * told you of with a card, and whether it ever has. Ids of ones that have gone are dropped.
 *
 * Rules only. The words are in client/inboxPage.js.
 *
 * @typedef {object} Message
 * @property {string} id
 * @property {'duel' | 'invite' | 'maker' | 'sponsor'} kind
 * @property {any} [event]       a showdown's or an invitation's, on the calendar
 * @property {any} [offer]       a maker's (makerOffers), and kinds: which deals it offers
 * @property {string[]} [kinds]
 * @property {string} [maker]
 * @property {string} [sponsor]
 */
import { openDuel, openInvites } from './callouts.js';
import { freeSpots, makerOffers, sponsorLetters } from './deals.js';
import { onRoad } from './season.js';
import { lastDay } from './calendar.js';

export const newMail = () => ({ read: [], told: [], met: false });

/** Every message there is, the ones that matter most first. On the road there are none: the computer is at home. @returns {Message[]} */
export function messages(c) {
  const s = c.season;
  if (onRoad(s)) return [];
  const duel = openDuel(s);
  const offers = c.deal ? [] : makerOffers(c).map((offer) => ({ offer, kinds: ['cash', 'parts', 'works'].filter((kind) => offer[kind]) })).filter(({ kinds }) => kinds.length);
  return [
    ...(duel ? [/** @type {Message} */ ({ id: `duel:${s.n}:${duel.duel}:${duel.day}`, kind: 'duel', event: duel })] : []),
    ...openInvites(s).map((event) => /** @type {Message} */ ({ id: `invite:${s.n}:${event.invite}`, kind: 'invite', event })),
    ...offers.map(({ offer, kinds }) => /** @type {Message} */ ({ id: `maker:${s.n}:${offer.maker}:${kinds.join('+')}`, kind: 'maker', maker: offer.maker, offer, kinds })),
    ...sponsorLetters(c).map((id) => /** @type {Message} */ ({ id: `sponsor:${c.shop.seed}:${id}`, kind: 'sponsor', sponsor: id })),
  ];
}

/** The ones you haven't opened. A small sponsor's is no news while there is no room for its sticker. */
export const unread = (c) => messages(c).filter((m) => !c.mail.read.includes(m.id) && (m.kind !== 'sponsor' || freeSpots(c) > 0));

/** What the hangar should tell you about: anything you haven't opened, and a showdown until you have answered it. */
export const waiting = (c) => { const fresh = unread(c).map((m) => m.id); return messages(c).filter((m) => m.kind === 'duel' || fresh.includes(m.id)); };

/**
 * What is worth stopping you for as you come in: anything you haven't been told of, if a rival, an invitation or a maker is
 * among it. Small sponsors write every few races, so on their own they only do it the first time.
 */
export function news(c) {
  const list = waiting(c).filter((m) => !c.mail.told.includes(m.id));
  return !c.mail.met || list.some((m) => m.kind !== 'sponsor') ? list : [];
}

/** You have been told of everything there is now. */
export function told(c) { Object.assign(c.mail, { told: waiting(c).map((m) => m.id), met: true }); }

/** You have opened the computer's messages, so they are read. Returns the ids of those that were new. */
export function readAll(c) {
  const fresh = unread(c).map((m) => m.id), read = new Set(c.mail.read);
  c.mail.read = messages(c).map((m) => m.id).filter((id) => read.has(id) || fresh.includes(id));
  return fresh;
}

/** The last championship a maker could name: its offer stands until that begins. Null if there is none. */
export const offersEnd = ({ calendar, at, run }) => calendar.findLast((e, i) => e.cup && !e.dns && (i > at || (i === at && !run))) ?? null;

/** The showdown you would let run out by racing this event: one before it, or on its day. Or null. */
export function runsOut(s, event) {
  const duel = s.run ? null : openDuel(s);
  return duel && duel.day <= lastDay(event) ? duel : null;
}

/** Safe mail from a save. */
export const savedMail = (raw) => ({ read: savedIds(raw?.read), told: savedIds(raw?.told), met: raw?.met === true });
const savedIds = (list) => (Array.isArray(list) ? list : []).filter((id) => typeof id === 'string' && id.length <= 80).slice(0, 60);
