/**
 * Deals: flying under a maker's banner, and the small sponsors on the pod (who they all are is in brands.js).
 *
 * A maker's deal lasts until the season ends, one at a time, from the Territory Series up. Two kinds:
 *   cash    the maker pays some of your bills (MAKER_DEALS). It wants you to finish your season races: more than
 *           MISSES_ALLOWED races not finished, or events skipped, and it drops you.
 *   parts   two special parts of its own on loan, one of them the engine, kept as new for nothing. The engine is
 *           sealed: it stays on the pod and stays shut. The maker wants a podium in a named championship, the next
 *           one that hasn't begun. Win that and the other part is yours for good.
 * Offers come from results: see makerOffers. Without one, a parts deal can be bought (BUY_IN), and then missing the
 * podium costs nothing. At the end the parts go back and what they replaced goes on again. Keep a maker happy and
 * its parts are on offer next season; let it down and it wants money first.
 *   works   a whole works pod on loan (WORKS_DRIVES), all of it sealed and put right for nothing, and set up by the maker
 *           for each championship's rule. From the Sector Tour up, never for money. It wants a top three finish in the season.
 * While you fly a maker's parts or its pod you race no other of your pods (podBays.js canSwitch).
 *
 * A small sponsor's contract is for SPONSOR_RACES career races in your own pod, or for one championship's entry fee.
 * Allowed in every league: they bring money, not parts. What each pays is a share of what a win pays in your league.
 *
 * In the career save (career.js):
 *   deal      null, or { maker, kind, n, bought, cup, met, misses, had, home }: n the season, cup the championship named,
 *             met whether its podium came (null until it is over), had what the loaned parts replaced, by slot,
 *             home the pod you left for the works one
 *   dealt     { maker: { n, ok } }: how your last deal with each maker ended
 *   sponsors  [{ id, races }]: the small ones on the pod, and how many races each has left
 *
 * Rules only, no browser. career.js calls paySponsors, sponsorFee and settleDeal as races and events end.
 */
import { prototypeOf } from './kitbash.js';
import { SLOT_KEYS, PARTS, BASE_PARTS } from './parts.js';
import { BRANDS, SPONSORS, sponsorDef } from './brands.js';
import { addItem, defaultLook, fittedItem, isFreePart, spareItems, REPLACEMENT_COND } from './garage.js';
import { LEAGUES, eventEntry, leagueOf } from './season.js';
import { crewDef, CREWS } from './crew.js';
import { cupDef } from './cups.js';
import { meetRule } from './entry.js';
import { sanitizeSpec } from './podPresets.js';
import { addPod, removePod, makeActive } from './podBays.js';

/** What it takes to buy into a parts deal, by league. None in the Yard League. */
export const BUY_IN = [null, 4000, 6000, 8000, 10000];
export const MISSES_ALLOWED = 2;
/** The places in last season's league that still bring offers: everybody who didn't go down. */
const OFFER_PLACE = 9;
const PODIUM = 3;

/**
 * What each maker offers. from: the lowest league it signs pilots in. cash: what its money covers: 'bills' (home track
 * and crew, up to the crew your league's racers have) or 'fees' (entry fees). win: and this share of a win's pay on
 * top for each win. parts: its special parts by slot; the engine is sealed, the other can be won.
 */
export const MAKER_DEALS = {
  garrison: { from: 1, cash: 'bills', win: 0, parts: { engines: 'guards', compressor: 'depot' },
    says: 'We like a pilot who turns up, holds the line and brings the pod home. Wear the green with pride. Do not ask what the stains are.' },
  deepcut: { from: 1, cash: 'fees', win: 0, parts: { engines: 'foreman', nozzle: 'cryo' },
    says: 'You dig fast, we pay the gate. Standard company terms apply. Report all fires to your supervisor.' },
  vellani: { from: 2, cash: 'fees', win: 0.15, parts: { engines: 'corsa', intakes: 'aria' },
    says: 'We have watched you race. It was not unpleasant. You may carry the name, if you carry it at the front.' },
};

/** The lowest league with works drives, and what each maker lends: a pod's parts, inside that league's rating limit. */
export const WORKS_FROM = 3;
export const WORKS_DRIVES = {
  garrison: { name: 'Warden Guards', number: 1, pattern: 'stripes', parts: { engines: 'guards', compressor: 'depot', intakes: 'cone', nozzle: 'cooled', flaps: 'shutters', airBrakes: 'petals',
    fins: 'swept', rigging: 'short', cockpit: 'needle', plating: 'service', tank: 'long' } },
  deepcut: { name: 'Foreman Special', number: 2, pattern: 'hazard', parts: { engines: 'foreman', compressor: 'high', intakes: 'cone', nozzle: 'cryo', flaps: 'shutters', airBrakes: 'petals',
    fins: 'delta', rigging: 'short', cockpit: 'needle', plating: 'service', tank: 'long' } },
  vellani: { name: 'Corsa Ufficiale', number: 3, pattern: 'split', parts: { engines: 'corsa', compressor: 'stock', intakes: 'aria', nozzle: 'cooled', flaps: 'shutters', airBrakes: 'petals',
    fins: 'swept', rigging: 'short', cockpit: 'needle', plating: 'service', tank: 'long' } },
};
/** A maker's works pod as it lends it, set up for a championship's rule (cups.js) if there is one. */
export const worksSpec = (maker, rule = null) => {
  const { number, pattern, parts } = WORKS_DRIVES[maker], { paper, ink } = BRANDS[maker];
  return meetRule(sanitizeSpec({ parts, kit: prototypeOf(maker), livery: { ...defaultLook().livery, base: paper, accent: ink, trim: '#15120f', pattern, number, metal: 0.6, wear: 0 } }), rule);
};

/** Career races in a small sponsor's contract. */
export const SPONSOR_RACES = 6;
/** Room for this many stickers, by league. */
export const SPOTS = [2, 3, 4, 5, 6];
/** How many small sponsors write to you at a time. New ones write when the junk yard has new ads. */
const LETTERS = 4;
/** What a small sponsor pays for, by its pays: share of a win's pay, the words, and when. how: { place, out, wrecked }. */
export const SPONSOR_PAY = {
  finish: { share: 0.06, when: 'each race you finish', due: ({ out }) => !out },
  podium: { share: 0.1, when: 'each podium', due: ({ place, out }) => !out && place <= PODIUM },
  win: { share: 0.2, when: 'each win', due: ({ place, out }) => !out && place === 1 },
  back: { share: 0.08, when: 'each race you finish 4th or lower', due: ({ place, out }) => !out && place > PODIUM },
  wreck: { share: 0.35, when: 'each time your pod is destroyed', due: ({ wrecked }) => !!wrecked },
  fee: { share: 0, when: 'your next championship\'s entry fee', due: () => false },
};

export const newDeals = () => ({ deal: null, dealt: {}, sponsors: [] });

const money = (v) => Math.max(5, Math.round(v / 5) * 5);
const league = (c) => leagueOf(c.season);
const winPay = (c) => LEAGUES[league(c)].win;

/* ---------- Small sponsors ---------- */

/** What a small sponsor pays you each time, in your league. 0 for one that pays an entry fee. */
export const sponsorPay = (c, id) => { const { share } = SPONSOR_PAY[sponsorDef(id).pays]; return share ? money(winPay(c) * share) : 0; };
export const freeSpots = (c) => Math.max(0, SPOTS[league(c)] - c.sponsors.length);

/** The small sponsors who would like to be on your pod now. Those who pay entry fees only write where there are any. */
export function sponsorLetters(c) {
  const seed = c.shop.seed, rank = (i) => (Math.imul(seed ^ Math.imul(i + 1, 0x9e3779b1), 0x85ebca6b) >>> 7);
  return SPONSORS.map((s, i) => ({ s, at: rank(i) })).filter(({ s }) => s.pays !== 'fee' || LEAGUES[league(c)].fees[1]).sort((a, b) => a.at - b.at)
    .slice(0, LETTERS).map(({ s }) => s.id).filter((id) => !c.sponsors.some((on) => on.id === id));
}

/** Puts a small sponsor's sticker on. { ok, text }. */
export function signSponsor(c, id) {
  if (!sponsorLetters(c).includes(id)) return { ok: false, text: 'That offer has gone' };
  if (!freeSpots(c)) return { ok: false, text: 'There is no room left on the pod' };
  c.sponsors.push({ id, races: SPONSOR_RACES });
  return { ok: true, text: `${sponsorDef(id).name}: stuck on` };
}

/** Peels one off before its time: nothing more is paid. { ok, text }. */
export function dropSponsor(c, id) {
  if (!c.sponsors.some((s) => s.id === id)) return { ok: false, text: 'That one isn\'t on your pod' };
  c.sponsors = c.sponsors.filter((s) => s.id !== id);
  return { ok: true, text: `${sponsorDef(id).name}: peeled off` };
}

/**
 * After a career race in your own pod: the small sponsors pay up, and contracts run down. Vellani's bonus for a win is
 * paid here too. how: { place, out, wrecked }. Returns { paid: [{ name, cr }], done: [names whose contract is over] }.
 */
export function paySponsors(c, how) {
  const paid = [], done = [];
  const pay = (name, cr) => { paid.push({ name, cr }); c.credits += cr; c.earned += cr; };
  for (const s of c.sponsors) {
    const { name, pays } = sponsorDef(s.id);
    if (SPONSOR_PAY[pays].due(how)) pay(name, sponsorPay(c, s.id));
    if (pays !== 'fee' && --s.races <= 0) done.push(name);
  }
  c.sponsors = c.sponsors.filter((s) => s.races > 0);
  const bonus = c.deal?.kind === 'cash' ? MAKER_DEALS[c.deal.maker].win : 0;
  if (bonus && how.place === 1 && !how.out) pay(BRANDS[c.deal.maker].name, money(winPay(c) * bonus));
  return { paid, done };
}

/* ---------- Bills somebody else pays ---------- */

/** Who pays the entry fee of the season event that is next: a maker's or a small sponsor's name, or null for you. */
export function feePayer(c) {
  if (c.deal?.kind === 'cash' && MAKER_DEALS[c.deal.maker].cash === 'fees') return BRANDS[c.deal.maker].name;
  const small = c.season.calendar[c.season.at].cup && c.sponsors.find((s) => sponsorDef(s.id).pays === 'fee');
  return small ? sponsorDef(small.id).name : null;
}

/** An event with a fee is being entered: is it paid for? A small sponsor that pays it has done its bit and comes off. */
export function sponsorFee(c) {
  const payer = feePayer(c);
  c.sponsors = c.sponsors.filter((s) => sponsorDef(s.id).name !== payer);
  return !!payer;
}

/** What the maker you fly for takes off your bills after a race: { crew, home } in credits, for a wage and a home track's cost. */
export function billsPaid(c, crew, home) {
  if (c.deal?.kind !== 'cash' || MAKER_DEALS[c.deal.maker].cash !== 'bills') return { crew: 0, home: 0 };
  return { crew: Math.min(crew, crewDef(CREWS[league(c)].id).wage), home };
}

/* ---------- Makers ---------- */

/** The next championship this season that hasn't begun, or null. */
function cupAhead({ calendar, at, run }) {
  return calendar.find((e, i) => e.cup && (i > at || (i === at && !run)))?.cup ?? null;
}

/** Is a championship's build locked? The same as career.js buildLocked, which imports this file. */
const locked = (c) => !!(c.season.run?.own && c.season.calendar[c.season.at].cup);

/**
 * What each maker says to you now, in board order: [{ maker, closed, cash, parts, works, price, cup }].
 *   closed   why it won't talk at all, or null
 *   cash     is a cash deal on offer: you raced last season and didn't go down
 *   parts    is a parts deal on offer: a top three finish last season above the Yard League, a championship podium this
 *            season, or its last deal with you, last season, went well
 *   works    is a works drive on offer: a top three finish last season in the Homeworld Championship or above, or its last
 *            deal with you, last season, went well. Null in a league without them
 *   price    what the parts deal costs to buy into instead
 *   cup      the championship a parts deal would name
 * A maker you let down last season, or this one, offers neither until you have raced a season without it.
 */
export function makerOffers(c) {
  const s = c.season, at = league(c), cup = cupAhead(s), last = s.last;
  const podium = s.results.some((r, i) => s.calendar[i].cup && r && r.points > 0 && r.place <= PODIUM);
  return Object.entries(MAKER_DEALS).map(([maker, { from }]) => {
    const was = c.dealt[maker], recent = was && was.n >= s.n - 1, cold = recent && !was.ok;
    const closed = at < from ? `Signs pilots from the ${LEAGUES[from].name} up.` : !cup ? 'No championship is left this season. Come back for the next one.' : null;
    return { maker, closed, cash: !closed && !cold && !!last && last.place <= OFFER_PLACE,
      parts: !closed && !cold && (podium || (!!last && last.league > 0 && last.place <= PODIUM) || !!(recent && was.ok)),
      works: at < WORKS_FROM ? null : !closed && !cold && ((!!last && last.league >= WORKS_FROM - 1 && last.place <= PODIUM) || !!(recent && was.ok)), price: BUY_IN[at], cup, cold: !!cold };
  });
}

/** Signs with a maker. kind: 'cash', 'parts', 'works' or 'buy' (a parts deal paid for). { ok, text }. */
export function signDeal(c, maker, kind) {
  const offer = makerOffers(c).find((o) => o.maker === maker), name = BRANDS[maker]?.name;
  if (c.deal) return { ok: false, text: 'You already fly for a maker. One at a time' };
  if (!offer || offer.closed || (kind === 'buy' ? false : !offer[kind])) return { ok: false, text: 'That isn\'t on offer' };
  if (kind !== 'cash' && locked(c)) return { ok: false, text: 'Your build is locked until this championship ends' };
  if (['parts', 'buy'].includes(kind) && c.pod.body) return { ok: false, text: 'Its parts don\'t go on a legendary pod. Race another of your pods first' };
  if (kind === 'buy') {
    if (offer.price > c.credits) return { ok: false, text: `Not enough credits: it costs ${offer.price} cr` };
    c.credits -= offer.price;
  }
  c.deal = { maker, kind: kind === 'buy' ? 'parts' : kind, n: c.season.n, bought: kind === 'buy', cup: ['cash', 'works'].includes(kind) ? null : offer.cup, met: null, misses: 0, had: {}, home: null };
  if (kind === 'cash') return { ok: true, text: `You fly for ${name}` };
  if (kind === 'works') {
    c.deal.home = c.pod.id;
    makeActive(c, addPod(c, { name: WORKS_DRIVES[maker].name, works: maker, spec: worksSpec(maker, eventEntry(c.season).rule), loan: true }));
    return { ok: true, text: `You fly for ${name}, in its own pod` };
  }
  for (const [slot, part] of Object.entries(MAKER_DEALS[maker].parts)) {
    c.deal.had[slot] = c.fitted[slot];
    c.fitted[slot] = addItem(c, { slot, part, cond: 1, loan: true }).id;
  }
  return { ok: true, text: `You fly for ${name}. Its parts are on your pod` };
}

/** The parts a deal would lend, as items to compare with yours. */
export const loanItems = (maker) => Object.entries(MAKER_DEALS[maker].parts).map(([slot, part]) => ({ slot, part, cond: 1, loan: true }));

/** Is this slot's part the maker's sealed engine, or part of its works pod? It stays on while the deal lasts. */
export const isSealed = (c, slot) => !!c.pod?.works || (slot === 'engines' && !!fittedItem(c, slot)?.loan);

/** The maker sets its works pod up for the event that is next. */
function setUpWorks(c) {
  if (c.deal?.kind !== 'works') return;
  const spec = worksSpec(c.deal.maker, eventEntry(c.season).rule);
  if (SLOT_KEYS.every((slot) => (isFreePart(slot, spec.parts[slot]) ? c.fitted[slot] === 'none' : fittedItem(c, slot)?.loan && fittedItem(c, slot).part === spec.parts[slot]))) return;
  c.items = c.items.filter((it) => !it.loan);
  for (const slot of SLOT_KEYS) c.fitted[slot] = isFreePart(slot, spec.parts[slot]) ? 'none' : addItem(c, { slot, part: spec.parts[slot], cond: 1, loan: true }).id;
}

/** Every loaned part goes back, and what was there before goes on again: that part, else your best spare, else a reconditioned stock one, on the house. */
function returnParts(c, had = {}) {
  const loans = c.items.filter((it) => it.loan);
  c.items = c.items.filter((it) => !it.loan);
  for (const { id, slot } of loans) {
    if (c.fitted[slot] !== id) continue;
    if (had[slot] === 'none' && isFreePart(slot, 'none')) { c.fitted[slot] = 'none'; continue; }
    const mine = spareItems(c, slot), back = mine.find((it) => it.id === had[slot]) ?? mine.sort((a, b) => b.cond - a.cond)[0]
      ?? addItem(c, { slot, part: BASE_PARTS[slot], cond: REPLACEMENT_COND });
    c.fitted[slot] = back.id;
  }
}

/** The works pod goes back, and you are in your own again: home, or any other. */
function returnWorks(c, home) {
  const lent = [c.pod, ...c.parked].filter((p) => p.works).map((p) => p.id);
  if (c.pod.works) makeActive(c, (c.parked.find((p) => p.id === home) ?? c.parked.find((p) => !p.works)).id);
  for (const id of lent) removePod(c, id);
}

function endDeal(c, ok) {
  const { maker, n, had, home } = c.deal;
  c.dealt[maker] = { n, ok };
  c.deal = null;
  returnWorks(c, home);
  returnParts(c, had);
}

/** What goes back when a deal ends. */
const BACK = { cash: '', parts: ' Its parts have gone back.', works: ' Its pod has gone back.' };

/** Walks out on a maker before the season is over. { ok, text }. */
export function leaveDeal(c) {
  if (!c.deal) return { ok: false, text: 'You don\'t fly for anybody' };
  if (c.deal.kind !== 'cash' && locked(c)) return { ok: false, text: 'Your build is locked until this championship ends' };
  const { name } = BRANDS[c.deal.maker], { kind } = c.deal;
  endDeal(c, false);
  return { ok: true, text: `You no longer fly for ${name}.${BACK[kind]}` };
}

/** A season race is over: one you didn't finish counts against a cash deal. */
export function noteRace(c, out) { if (out && c.deal) c.deal.misses++; }

/** What a maker pays for the podium it asked for. */
export const podiumBonus = (c) => winPay(c);

/**
 * A season event is over (done: season.js settleEvent's result). Pays for the podium the maker wanted, drops you if
 * you let it down too often, and ends the deal with the season. pay: podiumBonus from before the event, as a season's
 * end moves you to another league. Returns what happened, in sentences.
 */
export function settleDeal(c, done, pay) {
  const { deal } = c;
  if (!deal) return [];
  const { name } = BRANDS[deal.maker], lines = [];
  if (done.place === null) deal.misses++;
  if (deal.kind === 'parts' && done.cup === deal.cup && deal.met === null) {
    deal.met = !!done.points && done.place <= PODIUM;
    if (deal.met) {
      c.credits += pay;
      c.earned += pay;
      lines.push(`${name} has its podium in the ${cupDef(deal.cup).name}: +${pay} cr.`);
    } else lines.push(`${name} wanted a podium in the ${cupDef(deal.cup).name}.${deal.bought ? '' : ' It won\'t make you an offer next season.'}`);
    const [, slot] = Object.keys(MAKER_DEALS[deal.maker].parts), won = done.place === 1 && deal.met && c.items.find((it) => it.loan && it.slot === slot);
    if (won) {
      delete won.loan;
      lines.push(`And for the win, the ${PARTS[slot][won.part].name} is yours to keep.`);
    }
  }
  if (deal.kind === 'cash' && deal.misses > MISSES_ALLOWED) {
    endDeal(c, false);
    lines.push(`${name} has dropped you: ${deal.misses} races or events missed.`);
  } else if (done.season) {
    const ok = deal.kind === 'works' ? done.season.place <= PODIUM : deal.kind === 'cash' || !!deal.met;
    endDeal(c, ok);
    // One that was paid for and came to nothing leaves no hard feelings.
    if (deal.bought && !ok) delete c.dealt[deal.maker];
    lines.push(`Your deal with ${name} is over.${BACK[deal.kind]}${ok ? ' It wants you again next season.' : deal.kind === 'works' ? ' It wanted a top three season, so it won\'t make you an offer next time.' : ''}`);
  } else setUpWorks(c);
  return lines;
}

/* ---------- Loading ---------- */

const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isCount = (v) => Number.isInteger(v) && v >= 0;

/** Puts safe deals from a save on a career whose garage and season are already safe. A deal that no longer fits is off, and its parts go back. */
export function loadDeals(c, raw) {
  Object.assign(c, newDeals());
  for (const maker of Object.keys(MAKER_DEALS)) {
    const was = raw?.dealt?.[maker];
    if (isCount(was?.n) && typeof was.ok === 'boolean') c.dealt[maker] = { n: was.n, ok: was.ok };
  }
  for (const s of Array.isArray(raw?.sponsors) ? raw.sponsors : []) {
    if (sponsorDef(s?.id) && isCount(s.races) && s.races > 0 && c.sponsors.length < SPOTS.at(-1) && !c.sponsors.some((on) => on.id === s.id)) c.sponsors.push({ id: s.id, races: Math.min(SPONSOR_RACES, s.races) });
  }
  const d = raw?.deal, known = isObject(d) && Object.hasOwn(MAKER_DEALS, d.maker) ? MAKER_DEALS[d.maker] : null;
  const had = Object.fromEntries(SLOT_KEYS.filter((slot) => known && slot in known.parts && isObject(d.had) && (d.had[slot] === null || typeof d.had[slot] === 'string')).map((slot) => [slot, d.had[slot]]));
  const cups = c.season.calendar.map((e) => e.cup), lent = c.items.filter((it) => it.loan);
  const fits = known && d.n === c.season.n && league(c) >= known.from && (d.kind === 'cash' ? !lent.length
    : d.kind === 'works' ? league(c) >= WORKS_FROM && c.pod.works === d.maker && c.parked.length && !c.parked.some((p) => p.works)
    : d.kind === 'parts' && cups.includes(d.cup) && lent.every((it) => known.parts[it.slot] === it.part) && fittedItem(c, 'engines')?.loan);
  if (fits) {
    c.deal = { maker: d.maker, kind: d.kind, n: d.n, bought: d.bought === true, cup: d.kind === 'parts' ? d.cup : null,
      met: typeof d.met === 'boolean' ? d.met : null, misses: isCount(d.misses) ? d.misses : 0, had, home: typeof d.home === 'string' ? d.home : null };
    setUpWorks(c);
  } else {
    if (!c.parked.some((p) => !p.works)) c.pod.works = null;      // only a works pod in the save: it stays, in its own worn-out parts
    returnWorks(c, null);
    returnParts(c, had);
  }
}
