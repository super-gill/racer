/**
 * Checks what there is to celebrate (src/shared/occasions.js): who stands on the podium, and when there is one.
 */
import { raceOccasion, seriesOccasion, seasonOccasion, movesOccasion } from '../src/shared/occasions.js';
import { newTournament, scoreRace, standingsView } from '../src/shared/tournament.js';
import { CUPS } from '../src/shared/cups.js';
import { LEAGUES, YOU, leagueTable, newSeason, skipEvent, leagueOf, sanitizeSeason } from '../src/shared/season.js';
import { racerDef } from '../src/shared/racers.js';
import { seededRandom } from '../src/shared/utils.js';

let bad = 0;
const check = (ok, what) => { if (!ok) { bad++; console.log(`  FAIL ${what}`); } };
const field = (order) => [...order].map((key) => ({ key, name: key.toUpperCase(), mine: key === 'y', dnf: null, guest: key === 'g' }));
const keys = (o) => o?.steps.map((s) => s.key).join('') ?? null;

check(raceOccasion(field('yabc'), 'Here').title === 'You win' && keys(raceOccasion(field('yabc'), 'Here')) === 'yab', 'a win');
check(raceOccasion(field('abyc'), 'Here').title === '3rd place', 'third');
check(raceOccasion(field('abcy'), 'Here') === null, 'fourth has no podium');
check(raceOccasion(field('gyab'), 'Here').title === 'You win', 'a guest is in the way');
const out = field('ay');
out[1].dnf = 'Wrecked';
check(raceOccasion(out, 'Here') === null, 'out of the race, and still on the podium');

const series = (order) => {
  const t = newTournament(CUPS[0]);
  while (t.round < t.tracks.length) scoreRace(t, field(order));
  return seriesOccasion(standingsView(t), 'y');
};
check(series('yabc').title === 'Canyon Champion' && series('yabc').level === 2, 'a championship won');
check(series('abcy').line === 'A wins. You finished 4th' && keys(series('abcy')) === 'abc', 'a championship lost still has its podium');

const season = (league, place, to) => seasonOccasion({ n: 1, league, place, to, bonus: 0 });
check(season(0, 2, 1).title === 'Welcome to the Territory Series' && season(0, 2, 1).line === '2nd in the Yard League, and moving up', 'going up');
check(season(0, 1, 1).line.startsWith('Yard League Champion'), 'going up as champion');
check(season(4, 1, 4).title === 'Champion of the World', 'the top league won');
check([season(4, 2, 4), season(2, 11, 1), season(2, 6, 2), seasonOccasion(null)].every((o) => o === null), 'nothing to celebrate, celebrated');

// Who goes up and who goes down, in every league, against the table as it stood before the last event.
/** A season in this league that you end with this many points, everyone else on the points they have. */
const ended = (league, points) => {
  const rand = seededRandom(league * 7 + 3), s = newSeason(rand);
  check(movesOccasion(s) === null, 'moves before any season is over');
  const mine = leagueOf(s), at = s.leagues[mine].indexOf(YOU);
  [s.leagues[mine][at], s.leagues[league][0]] = [s.leagues[league][0], YOU];
  delete s.calendar;                               // drawn again, for that league
  const t = sanitizeSeason(JSON.parse(JSON.stringify(s)), rand), all = t.leagues[league];
  while (t.at < t.calendar.length - 1) skipEvent(t, rand);
  // So far apart that the last event changes nothing.
  all.forEach((id, i) => { t.points[id] = 100000 - i * 5000; });
  t.points[YOU] = points;
  const table = leagueTable(t, league).map((r) => r.id);
  skipEvent(t, rand);
  return { t, table, o: movesOccasion(t) };
};
for (const [league, { name }] of LEAGUES.entries()) {
  for (const [points, how] of [[200000, league < 4 ? 'go up' : 'stay'], [72500, 'stay'], [0, league ? 'go down' : 'stay']]) {
    const { t, table, o } = ended(league, points), names = (ids) => ids.map((id) => (id === YOU ? 'You' : racerDef(id).name)).join(), of = (way) => o.lists.find((l) => l.way === way);
    const what = `${name}, ${how}`;
    check(o.title === 'Season 1 is over' && o.banner === name && o.line.endsWith(`and ${how}`), `${what}: ${o.line}`);
    check(keys(o) === table.slice(0, 3).join(''), `${what}: the best three aren't on the podium`);
    check(league < 4 ? names(table.slice(0, 3)) === of('up').names.map((n) => n.name).join() && of('up').to === LEAGUES[league + 1].name : !of('up'), `${what}: who goes up`);
    check(league ? names(table.slice(-3)) === of('down').names.map((n) => n.name).join() && of('down').names[0].place === 10 && of('down').to === LEAGUES[league - 1].name : !of('down'), `${what}: who goes down`);
    check(o.lists.flatMap((l) => l.names).filter((n) => n.mine).length === (how === 'stay' ? 0 : 1), `${what}: you among them`);
    if (league < 4) check(table.slice(0, 3).every((id) => t.leagues[league + 1].includes(id)), `${what}: named, but still here`);
  }
}

console.log(bad ? `${bad} failed` : 'ok   the podium: races, championships and going up');
process.exit(bad ? 1 : 0);
