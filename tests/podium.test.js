/**
 * Checks what there is to celebrate (src/shared/occasions.js): who stands on the podium, and when there is one.
 */
import { raceOccasion, seriesOccasion, seasonOccasion } from '../src/shared/occasions.js';
import { newTournament, scoreRace, standingsView } from '../src/shared/tournament.js';
import { CUPS } from '../src/shared/cups.js';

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

console.log(bad ? `${bad} failed` : 'ok   the podium: races, championships and going up');
process.exit(bad ? 1 : 0);
