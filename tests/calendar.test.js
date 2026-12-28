/**
 * The year a season is raced over (calendar.js): where its events are, signing up, clashes, and not turning up.
 * Run by npm test, in a second or two.
 */
import { MONTHS, NOTICE, monthOf, dateOf, weekday, lastDay, meets, nextEvent, nextScoring, clash, sharing, canSign, isLate } from '../src/shared/calendar.js';
import { LEAGUES, YOU, newSeason, sanitizeSeason, isOpen, entryFee, leagueOf } from '../src/shared/season.js';
import { newCareer, sanitizeCareer, joinEvent, leaveEvent, joinSpecial, dnsCost, enterEvent, scoreLeagueRace, settleRace, skipLeagueEvent, goesBy, goToEvent, packPart, packedItems } from '../src/shared/career.js';
import { addItem } from '../src/shared/garage.js';
import { buyFactory } from '../src/shared/podBays.js';
import { seededRandom } from '../src/shared/utils.js';

let bad = 0;
const check = (ok, what) => { if (!ok) { bad++; console.log(`FAIL ${what}`); } };
const json = (v) => JSON.parse(JSON.stringify(v));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const rand = seededRandom(5);

/** A season in this league, drawn afresh. */
function seasonIn(league, n = 1) {
  const raw = json(newSeason(rand)), [from, to] = [raw.leagues[0], raw.leagues[league]];
  if (league) [from[from.indexOf(YOU)], to[0]] = [to[0], YOU];
  delete raw.calendar;
  return sanitizeSeason({ ...raw, n }, rand);
}
/** A career in this league, with money and a season laid out. */
function careerIn(league) {
  const c = newCareer(7);
  Object.assign(c, { credits: 5000, season: seasonIn(league) });
  return c;
}
const reload = (c) => sanitizeCareer(json(c));

/* ---------- The year ---------- */

check(MONTHS.reduce((n, m) => n + m.days, 0) === 365 && MONTHS.every((m, i) => monthOf(m.first) === i && dateOf(m.first) === 1 && monthOf(m.first + m.days - 1) === i), 'the months do not add up to a year');
const sizes = [];
for (const [league, { name }] of LEAGUES.entries()) for (let i = 0; i < 80; i++) {
  const n = 1 + (i % 9), s = seasonIn(league, n), cal = s.calendar, scoring = cal.filter((e) => !isOpen(e)), closing = cal.at(-1);
  sizes.push(cal.length);
  check(cal.every((e, k) => e.day >= 0 && lastDay(e) < 334 && (!k || e.day >= cal[k - 1].day)), `${name}: events out of order, or out of the year`);
  check(cal.every((e) => weekday(lastDay(e), n) === 6 || (e.open && weekday(e.day, n) === 5)), `${name}: an event is not at a weekend`);
  check(scoring.every((a) => scoring.every((b) => a === b || !meets(a, b))) && !cal.some((e) => e !== closing && meets(e, closing)), `${name}: two events that score clash, or something is on with the closing one`);
  check(cal.filter((e) => e.open && scoring.some((x) => meets(x, e))).length === 1, `${name}: not one open race clashes with an event that scores`);
  check(cal.every((e) => sharing(s, e).every((x) => !e.open || x.open !== e.open)), `${name}: the same open race twice in a day`);
  const months = MONTHS.slice(0, monthOf(closing.day) + 1).map((_, m) => cal.filter((e) => monthOf(e.day) === m || monthOf(lastDay(e)) === m).length);
  check(months.every((k, m) => k >= (m === months.length - 1 ? 1 : 2)), `${name}: a thin month (${months})`);
}

/* ---------- Going to one further on ---------- */

{
  const c = careerIn(1), s = c.season;
  s.calendar = [{ track: 'flats', day: 100, in: true, signed: 20 }, { open: 'mesa', duel: s.leagues[1].find((id) => id !== YOU), stake: 100, day: 100 }, { open: 'foundry', day: 107, in: true, signed: 20 }, { open: 'desert', day: 114 }, { open: 'flats', day: 121, in: true, signed: 20 }, { open: 'mesa', day: 121 }, { cup: 'canyon-cup', day: 321 }];
  Object.assign(s, { at: 0, results: [], day: 97 });
  const there = s.calendar[4], had = c.credits, by = goesBy(c, there);
  check(by.map((e) => e.how).join() === 'dns,offer,free,missed' && by[0].cost === 50, `what goes by: ${by.map((e) => `${e.how} ${e.cost}`)}`);
  check(c.credits === had && nextEvent(s) === s.calendar[0], 'looking at what goes by changes something');
  check(goToEvent(c, there).ok && nextEvent(s) === there && c.credits === had - 50 && s.calendar[0].dns && !s.calendar[2].in && !s.calendar[2].dns, 'going to a later event does not pull out of the ones before');
  check(goesBy(c, s.calendar[0]).map((e) => e.how).join() === 'offer', 'a showdown on the same day runs out without a word');
  check(!goToEvent(c, s.calendar[3]).ok, 'going to one you are not signed up for');
}

/* ---------- The next one that scores ---------- */

{
  const s = seasonIn(1);
  s.calendar = [{ open: 'mesa', day: 100 }, { track: 'flats', day: 100 }, { track: 'foundry', day: 107, dns: true }, { open: 'desert', day: 114 }, { cup: 'canyon-cup', day: 321 }];
  Object.assign(s, { at: 0, results: [], day: 97, run: null });
  check(nextScoring(s) === s.calendar[1], 'the next event that scores is not the first of them');
  check(nextScoring({ ...s, run: {} }) === s.calendar[4], 'in the middle of an event, one that goes by with it or is a DNS counts as the next to score');
  check(nextScoring({ ...s, at: 5 }) === null, 'something scores after the last event');
}

/* ---------- Signing up ---------- */

{
  const c = careerIn(1), s = c.season, cup = s.calendar.find((e) => e.cup && sharing(s, e).length === 0 && e !== s.calendar.at(-1)) ?? s.calendar.find((e) => e.cup);
  check(nextEvent(s) === s.calendar[0], 'without signing up, the next event is not the first there is');
  check(joinEvent(c, cup).ok && nextEvent(s) === cup && !joinEvent(c, cup).ok, 'signed up, but it is not the next event');
  check(same(reload(c), c) && nextEvent(reload(c).season).cup === cup.cup, 'what you signed up for is lost in a save');
  // An earlier one comes first, and the packing was for the other.
  const spare = addItem(c, { slot: 'engines', part: 'kestrel', cond: 1 });
  packPart(c, spare.id);
  check(packedItems(c).length === 1, 'nothing was packed');
  const first = s.calendar[1];
  joinEvent(c, first);
  check(nextEvent(s) === first && !packedItems(c).length, 'the earlier event is not next, or takes the other one\'s packing');
  // Racing it lets everything before and beside it go by.
  enterEvent(c, rand);
  check(s.at === 1 && s.results[0] === null && s.run, 'the event before was not let by');
  check(!canSign(s, s.calendar[0]) && leaveEvent(c, first).how === null, 'you can pull out of an event you are in');
  settleRace(c, { season: true, place: 1, out: false, win: 100, track: first.open, end: { engineL: 1, engineR: 1, cockpit: 1 } }, { rand, shopSeed: 5 });
  scoreLeagueRace(c, [YOU, ...s.field].map((id) => ({ key: id, name: id, human: id === YOU, dnf: null })), rand);
  check(s.results[1].place === 1 && s.day === first.day + 1 && s.calendar[s.at].day >= s.day && nextEvent(s) === cup, 'the day after a race is wrong');
  check(same(reload(c), c), 'a season part way through does not load the same');
}

/* ---------- Clashes, and not turning up ---------- */

for (let league = 0; league < LEAGUES.length; league++) {
  const c = careerIn(league), s = c.season, open = s.calendar.find((e) => e.open && sharing(s, e).some((x) => !isOpen(x))), big = sharing(s, open).find((x) => !isOpen(x));
  const fee = entryFee(s, big), name = LEAGUES[league].name;
  joinEvent(c, big);
  check(clash(s, open) === big, `${name}: the clash is not seen`);
  // A week or more before, and on the day you signed up, changing your mind is free.
  check(!isLate(s, big) && joinEvent(c, open).ok && open.in && !big.in && !big.dns && c.credits === 5000, `${name}: swapping early costs something`);
  joinEvent(c, big);
  s.day = big.day - NOTICE;
  check(!isLate(s, big), `${name}: it is late a week before`);
  s.day = big.day - NOTICE + 1;
  check(isLate(s, big) && dnsCost(c, big) === fee, `${name}: it is not late in the last week`);
  const poor = reload(c);
  poor.credits = Math.floor(fee / 2);
  const left = leaveEvent(poor, poor.season.calendar[s.calendar.indexOf(big)]);
  check(left.how === 'dns' && poor.credits === 0, `${name}: a DNS puts you in debt, or lets you off`);
  const result = joinEvent(c, open);
  check(result.ok && big.dns && !big.in && c.credits === 5000 - fee && result.text.includes('DNS') && !canSign(s, big), `${name}: a DNS did not cost its fee, or can be taken back`);
  check(same(reload(c), c) && nextEvent(s) === open, `${name}: a DNS is lost in a save`);
  // Signing up late and thinking better of it the same day is free.
  const next = s.calendar.find((e) => e.day > open.day);
  s.day = next.day - 2;
  joinEvent(c, next);
  check(leaveEvent(c, next).how === 'free', `${name}: a slip of the thumb is a DNS`);
}
{
  // Out of the closing event too late: the season still ends.
  const c = careerIn(0), s = c.season, closing = s.calendar.at(-1);
  joinEvent(c, closing);
  s.day = closing.day - 1;
  leaveEvent(c, closing);
  let steps = 0;
  while (c.season.n === 1 && steps++ < 60) skipLeagueEvent(c, rand);
  check(c.season.n === 2 && c.season.day === 0, 'a DNS at the last event leaves the season hanging');
}
{
  // Letting an event you signed up for go by, with others before it: you are out of it, and no time has passed.
  // A year may open with a race that is alone on its day, which is no use for the second half of this.
  let c = careerIn(2);
  while (c.season.calendar[0].day !== c.season.calendar[1].day) c = careerIn(2);
  const s = c.season, later = s.calendar.find((e) => e.cup);
  joinEvent(c, later);
  check(skipLeagueEvent(c) === null && s.at === 0 && !later.in && !later.dns, 'pulling out of a later event moved the calendar');
  // One of two on a day: the other can still be raced.
  skipLeagueEvent(c);
  check(s.at === 1 && s.calendar[1].day === s.day && canSign(s, s.calendar[1]), 'letting one race go by took the other with it');
}
{
  // A road cup finds itself a weekend, more than one can be waiting, and a late DNS counts as held.
  const c = newCareer(7);
  Object.assign(c, { credits: 90000, bays: 5 });
  buyFactory(c, 'weekender');
  const [a, b] = ['weekender-cup', 'gt-trophy'].map((id) => joinSpecial(c, id));
  check(a.ok && b.ok && !meets(a.event, b.event) && same(reload(c), c), 'two road cups do not fit in a year');
  c.season.day = a.event.day;
  leaveEvent(c, a.event);
  check(!joinSpecial(c, 'weekender-cup').ok && nextEvent(c.season) === b.event, 'a road cup you did not turn up for is held again');
}

/* ---------- Careers from before there were dates ---------- */

for (let i = 0; i < 60; i++) {
  const league = i % 5, s = seasonIn(league), kept = s.calendar.filter((e, k) => !e.open || k % 2 === 0), at = i % kept.length;
  const raw = json({ ...s, at, calendar: kept.map(({ day, ...e }) => e), results: kept.slice(0, at).map(() => ({ place: 2, points: 20 })), points: { [YOU]: 77 } });
  delete raw.day;
  const now = sanitizeSeason(raw, rand);
  check(same(now.calendar.map(({ day, ...e }) => e), raw.calendar) && now.at === at && now.points[YOU] === 77 && now.results.length === at && leagueOf(now) === league, 'an older season lost something');
  check(now.calendar.every((e, k) => (!k || e.day > lastDay(now.calendar[k - 1]))) && now.day <= now.calendar[at].day && lastDay(now.calendar.at(-1)) < 365, 'an older season is badly laid out');
  check(same(sanitizeSeason(json(now), rand), now), 'an older season is laid out again each time it loads');
}

if (bad) process.exit(1);
console.log(`ok   the calendar: ${Math.min(...sizes)} to ${Math.max(...sizes)} events a year, sign-ups, clashes and DNS`);
