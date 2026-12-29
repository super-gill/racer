/**
 * The messages on the hangar's computer (inbox.js): which there are, when they are news and when they have gone, and that
 * a save keeps what you have read. Run by npm test, in a second.
 */
import { messages, news, readAll, runsOut, told, unread, waiting } from '../src/shared/inbox.js';
import { LEAGUES, YOU, newSeason, sanitizeSeason } from '../src/shared/season.js';
import { declineDuel, goesBy, joinEvent, leaveEvent, newCareer, sanitizeCareer } from '../src/shared/career.js';
import { SPOTS, freeSpots, makerOffers, signDeal, signSponsor } from '../src/shared/deals.js';
import { nextEvent } from '../src/shared/calendar.js';
import { seededRandom } from '../src/shared/utils.js';

let bad = 0;
const check = (ok, what) => { if (!ok) { bad++; console.log(`FAIL ${what}`); } };
const json = (v) => JSON.parse(JSON.stringify(v));
const kinds = (list) => list.map((m) => m.kind).join();
const rand = seededRandom(5);

/** A career in a league, with a showdown on the day of a trial and an invitation. */
function career(league) {
  const c = newCareer(7), raw = json(newSeason(rand)), [from, to] = [raw.leagues[0], raw.leagues[league]];
  if (league) [from[from.indexOf(YOU)], to[0]] = [to[0], YOU];
  delete raw.calendar;
  Object.assign(c, { credits: 5000, season: sanitizeSeason(raw, rand) });
  const s = c.season, rival = s.leagues[league].find((id) => id !== YOU);
  s.calendar = [{ track: 'flats', day: 100, in: true, signed: 20 }, { open: 'mesa', duel: rival, stake: 100, day: 100 }, { open: 'foundry', invite: 'winners', day: 128 }, { cup: LEAGUES[league].cups[0], day: 300 }];
  return Object.assign(c, { season: Object.assign(s, { at: 0, results: [], day: 97 }) });
}

{
  const c = career(1), s = c.season, [, duel, invite] = s.calendar;
  check(messages(c)[0].event === duel && messages(c)[1].event === invite && messages(c).some((m) => m.kind === 'sponsor'), `who has written: ${kinds(messages(c))}`);
  check(unread(c).length === messages(c).length, 'not all of it is new at first');
  check(waiting(c).length === messages(c).length, 'what is new is not waiting');
  check(news(c).length === messages(c).length, 'new letters do not stop you');
  told(c);
  check(!news(c).length && unread(c).length === messages(c).length && !news(sanitizeCareer(json(c))).length, 'you are stopped twice for the same letters, or they count as read');
  c.shop.seed++;
  check(unread(c).some((m) => m.kind === 'sponsor') && !news(c).length, 'small sponsors stop you every time they write');
  c.shop.seed--;
  const fresh = readAll(c);
  check(fresh.length === messages(c).length && !unread(c).length && !readAll(c).length, 'it is still new once it is read');
  check(kinds(waiting(c)) === 'duel', `a showdown should be waiting until it is answered: ${kinds(waiting(c))}`);
  const back = sanitizeCareer(json(c));
  check(!unread(back).length && kinds(waiting(back)) === 'duel', 'a save forgets what you have read');
  check(unread(sanitizeCareer({ ...json(c), mail: undefined })).length === fresh.length, 'a save from before there were messages');
  check(sanitizeCareer({ ...json(c), mail: { read: [1, null, 'x'.repeat(999), 'ok'] } }).mail.read.join() === 'ok', 'bad mail in a save');

  // Racing the trial would let the showdown on its day run out, and says so.
  check(runsOut(s, nextEvent(s)) === duel && goesBy(c, nextEvent(s)).some((e) => e.event === duel && e.how === 'offer'), 'a showdown runs out without a word');
  check(!runsOut(s, { open: 'mesa', day: 99 }), 'a race before it is in its way');
  check(declineDuel(c, duel).ok && !waiting(c).length && !runsOut(s, nextEvent(s)), 'turned down, it still waits');

  // Signed up for, an invitation has gone. Pulled out of, it is there again, and no news.
  joinEvent(c, invite);
  check(!messages(c).some((m) => m.kind === 'invite'), 'an invitation is there after you sign up');
  leaveEvent(c, invite);
  check(messages(c).some((m) => m.kind === 'invite') && !messages(c).find((m) => m.kind === 'duel'), 'an invitation you pulled out of has gone');
}

// Small sponsors: no news without room for them, and new ones when the yard has new ads.
{
  const c = career(0);
  c.season.calendar.splice(1, 2);
  check(messages(c).every((m) => m.kind === 'sponsor'), 'a maker writes to the Yard League');
  while (freeSpots(c)) signSponsor(c, messages(c)[0].sponsor);
  check(c.sponsors.length === SPOTS[0] && messages(c).length > 0 && !unread(c).length, 'a sponsor there is no room for is news');
  c.sponsors = [];
  readAll(c);
  c.shop.seed++;
  check(unread(c).length > 0, 'new letters are no news');
}

// A maker writes when it has an offer to make, and stops when you fly for one.
{
  const c = career(1);
  c.season.last = { n: 0, league: 1, place: 2, to: 1, bonus: 0 };
  const maker = messages(c).filter((m) => m.kind === 'maker');
  check(maker.length === makerOffers(c).filter((o) => o.cash || o.parts).length && maker.length > 0 && maker[0].kinds?.join() === 'cash,parts', `makers who write: ${maker.map((m) => m.id)}`);
  signDeal(c, maker[0].maker, 'cash');
  check(!messages(c).some((m) => m.kind === 'maker'), 'makers write to a pilot who has signed');
}

if (bad) process.exit(1);
console.log('ok   messages: who writes, what is new, what waits for an answer, and saves');
