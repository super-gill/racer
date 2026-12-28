/**
 * Showdowns and invitations (callouts.js): when they come, what they cost and pay, and that a save keeps them.
 * Run by npm test, in a few seconds.
 */
import { isDeepStrictEqual } from 'node:util';
import { INVITES, openDuel, openInvites, isCallout } from '../src/shared/callouts.js';
import { NOTICE, clash, isLate, lastDay, meets, nextEvent } from '../src/shared/calendar.js';
import { LEAGUES, YOU, eventPay, isOpen, newSeason, rivals, sanitizeSeason } from '../src/shared/season.js';
import { newCareer, sanitizeCareer, declineDuel, dnsCost, enterEvent, joinEvent, leaveEvent, scoreLeagueRace, settleRace, stakeTrouble } from '../src/shared/career.js';
import { seededRandom } from '../src/shared/utils.js';

let bad = 0;
const check = (ok, what) => { if (!ok) { bad++; console.log(`FAIL ${what}`); } };
const json = (v) => JSON.parse(JSON.stringify(v));
const same = (a, b) => isDeepStrictEqual(a, b);
const rand = seededRandom(11);

function careerIn(league) {
  const c = newCareer(7), raw = json(newSeason(rand)), [from, to] = [raw.leagues[0], raw.leagues[league]];
  if (league) [from[from.indexOf(YOU)], to[0]] = [to[0], YOU];
  delete raw.calendar;
  return Object.assign(c, { credits: 20000, season: sanitizeSeason(raw, rand) });
}
/** Races the next event to the end, coming in this place (of two in a showdown). out: who doesn't get home. */
function race(c, place, out = []) {
  const run = enterEvent(c, rand);
  let done = null;
  for (let i = run.t.round; i < run.t.tracks.length; i++) {
    const ids = rivals(c.season).map((r) => r.id);
    ids.splice(Math.min(place, ids.length + 1) - 1, 0, YOU);
    done = scoreLeagueRace(c, ids.map((id) => ({ key: id, name: id, human: id === YOU, dnf: out.includes(id) ? 'Crashed' : null })), rand);
    c.record.races++;
  }
  return done;
}

/* ---------- A few seasons of each league, taking what comes ---------- */

const met = { duels: 0, late: 0, seasons: 0, invites: Object.fromEntries(INVITES.map((i) => [i.id, 0])) };
for (const league of LEAGUES.keys()) for (let k = 0; k < 30; k++) {
  const c = careerIn(league), s = c.season, n = s.n, name = LEAGUES[league].name, seen = new Set();
  met.seasons++;
  const place = 1 + (k % 5);
  for (let i = 0; i < 90 && s.n === n; i++) {
    // Signed up a good while ahead: for everything that scores, and then for a race for money wherever there is room.
    for (const scores of [true, false]) for (const e of s.calendar.slice(s.at)) if (isOpen(e) !== scores && !e.duel && !e.in && !e.dns && !clash(s, e)) joinEvent(c, e);
    race(c, place);
    if (s.n !== n) break;
    const cal = s.calendar;
    check(cal.every((e, j) => !j || e.day >= cal[j - 1].day) && s.results.length === s.at && !isCallout(cal.at(-1)), `${name}: the calendar is out of order`);
    check(cal.filter((e, j) => j >= s.at && e.duel).length <= 1 && new Set(cal.flatMap((e) => e.invite ?? [])).size === cal.filter((e) => e.invite).length, `${name}: two showdowns at once, or an invitation twice`);
    check(same(json(sanitizeCareer(json(c))).season, json(c).season), `${name}: a save changes the season`);
    check(!nextEvent(s).duel, `${name}: an offer is the next race`);
    for (const e of openInvites(s)) if (!seen.has(e)) {
      seen.add(e); met.invites[e.invite]++;
      check(e.day - s.day >= NOTICE && !cal.some((x) => !isOpen(x) && meets(x, e)), `${name}: an invitation without notice, or on the day of something that scores`);
      check(eventPay(s, e).win > LEAGUES[league].win, `${name}: an invitation pays no more than any race`);
    }
    const duel = openDuel(s);
    if (duel) {
      if (!seen.has(duel)) { seen.add(duel); met.duels++; if (clash(s, duel) && isLate(s, clash(s, duel))) met.late++; }
      check(s.leagues[league].includes(duel.duel) && duel.stake * 2 <= c.credits && lastDay(duel) >= s.day, `${name}: a showdown that can't be`);
      if (i % 2) declineDuel(c, duel); else joinEvent(c, duel);
    }
  }
}
check(met.duels / met.seasons >= 1 && met.duels / met.seasons <= 5 && met.late > met.duels * 0.2, `showdowns: ${JSON.stringify(met)}`);
check(INVITES.every((i) => met.invites[i.id] > 0), `an invitation nobody gets: ${JSON.stringify(met.invites)}`);

/* ---------- One showdown, every way it can go ---------- */

/** A career three days before a trial it signed up for, with a showdown on the same day. */
function calledOut() {
  const c = careerIn(1), s = c.season;
  s.calendar = [{ open: 'desert', day: 9 }, { track: 'flats', day: 100, in: true, signed: 20 }, { duel: s.leagues[1].find((id) => id !== YOU), open: 'mesa', stake: 400, day: 100 }, { open: 'flats', day: 121 }, { cup: 'canyon-cup', day: 321 }];
  Object.assign(s, { at: 1, results: [null], day: 97 });
  c.credits = 1000;
  return { c, s, trial: s.calendar[1], duel: s.calendar[2] };
}
{
  const { c, s, trial, duel } = calledOut();
  check(openDuel(s) === duel && nextEvent(s) === trial, 'the offer is not there, or is raced without a yes');
  check(declineDuel(c, duel).ok && !s.calendar.includes(duel) && c.credits === 1000, 'turning it down costs something');
}
{
  const { c, s, trial, duel } = calledOut(), { ok } = joinEvent(c, duel);
  check(ok && trial.dns && c.credits === 1000 - 50 - 400 && nextEvent(s) === duel, `taking it on: ${c.credits} cr`);
  check(same(json(sanitizeCareer(json(c))).season, json(s)), 'a save changes a showdown');
  check(rivals(s).length === 1 && rivals(s)[0].id === duel.duel, 'there are others on the grid');
  const before = c.credits, { prize } = settleRace(c, { season: true, place: 1, out: false, win: eventPay(s).win, track: 'mesa', end: { engineL: 1, engineR: 1, cockpit: 1 } }, { rand, shopSeed: 5 });
  check(enterEvent(c, rand) && prize === 0 && c.credits <= before, 'a showdown pays a prize besides the stakes');
}
for (const [place, outs, back, how] of [[1, [], 800, 'won'], [2, [], 0, 'lost'], [1, 'both', 400, 'drawn'], [2, [YOU], 0, 'lost']]) {
  const { c, duel } = calledOut();
  joinEvent(c, duel);
  const had = c.credits, done = race(c, place, outs === 'both' ? [YOU, duel.duel] : outs);
  check(done.duel.how === how && c.credits === had + back, `${how}: ${c.credits - had} cr, not ${back}`);
}
{
  const { c, s, duel } = calledOut();
  joinEvent(c, duel);
  check(leaveEvent(c, duel).how === 'free' && c.credits === 950 && openDuel(s) === duel, 'changing your mind the same day is not free');
  joinEvent(c, duel);
  s.day++;
  check(dnsCost(c, duel) === 400 && leaveEvent(c, duel).how === 'dns' && c.credits === 550, 'a no-show does not cost the stake');
}
{
  const { c, duel, trial } = calledOut();
  c.credits = 420;                               // enough for the stake, but not with the fee that the DNS costs
  check(stakeTrouble(c, duel) && !joinEvent(c, duel).ok && trial.in && c.credits === 420, 'a showdown you can\'t pay for');
}

console.log(bad ? `\nFAIL: ${bad}` : `ok   showdowns and invitations: ${(met.duels / met.seasons).toFixed(1)} showdowns a season, ${met.late} of ${met.duels} clash too late to swap free, invitations in ${met.seasons} seasons: ${JSON.stringify(met.invites)}`);
process.exit(bad ? 1 : 0);
