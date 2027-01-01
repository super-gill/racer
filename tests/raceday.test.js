/**
 * Checks race day: what each kind of race has around it, qualifying, and who starts where.
 */
import { FIXED_DT, GRID, AI_DRIVERS } from '../src/shared/config.js';
import { race, pods, setupRace, simStep, bestRun, lightsOn, COUNTDOWN, LIGHTS, QUALIFYING_RUNS } from '../src/shared/race.js';
import { drainEvents } from '../src/shared/events.js';
import { flyField, byTime } from '../src/shared/qualifying.js';
import { raceDay, inThePits, flyHarder } from '../src/shared/raceDay.js';
import { YOU, newSeason, startEvent, rivals, setQualified, startingGrid, sanitizeSeason, scoreSeasonRace } from '../src/shared/season.js';
import { raceLaps, trackInfo, loadTrack } from '../src/shared/track.js';
import { seededRandom } from '../src/shared/utils.js';

let bad = 0;
const check = (ok, what) => { if (!ok) { bad++; console.log(`  FAIL ${what}`); } };
const step = (until, most = 400) => { for (let t = 0; t < most && !until(); t += FIXED_DT) simStep(FIXED_DT); };

/* The lights: none, then one after another, all of them for a moment, then out. */
setupRace([{ name: 'You' }], 'desert');
const lit = [lightsOn()];
while (race.phase === 'countdown') { simStep(FIXED_DT); if (lightsOn() !== lit.at(-1)) lit.push(lightsOn()); }
check(lit.join() === [...Array.from({ length: LIGHTS + 1 }, (_, i) => i), 0].join(), `the lights go ${lit}`);
check(COUNTDOWN < 6, 'a long wait on the grid');
drainEvents();

/* The grid. */
const drivers = AI_DRIVERS.map((d, i) => ({ ...d, id: 'abcde'[i] })), you = { name: 'You', key: YOU };
const front = () => [...pods].sort((a, b) => b.progress - a.progress).map((p) => (p.human ? YOU : p.ai.id));
setupRace([you], 'desert', 'normal', { drivers });
check(front().at(-1) === YOU || front().at(-2) === YOU, 'with no grid you start at the back');
const order = ['c', YOU, 'e', 'a', 'd', 'b'];
setupRace([you], 'desert', 'normal', { drivers, grid: order });
check(pods.every((p) => p.slot === order.indexOf(p.human ? YOU : p.ai.id)), 'the grid given isn\'t the grid flown');
check(new Set(pods.map((p) => `${p.x},${p.y}`)).size === GRID.length, 'two on one place');
setupRace([you], 'desert', 'normal', { drivers, grid: ['c', YOU] });
check(pods.every((p) => p.slot === null), 'a grid with people missing is used');

setupRace([you], 'desert', 'normal', { drivers: drivers.map((d) => (d.id === 'e' ? { ...d, id: 'guest' } : d)), grid: order });
check(pods.every((p) => p.slot === order.indexOf(p.human ? YOU : p.ai.id === 'guest' ? 'e' : p.ai.id)), 'a guest doesn\'t start in the place of whoever stayed at home');

/* Qualifying on a circuit: two laps, no more. */
const [me] = setupRace([you], 'desert', 'normal', { alone: true, qualifying: true });
me.autodrive = true;
check(pods.length === 1 && raceLaps === QUALIFYING_RUNS, 'not alone for two laps');
step(() => me.finished);
check(me.runs.length === 2 && me.runs.every((t) => t > 20 && t < 60) && bestRun(me) === Math.min(...me.runs) && race.phase === 'finished', `two laps: ${me.runs}`);

/* A crash loses the run it happens in. However hard, it is mended. */
const [hurt] = setupRace([you], 'desert', 'normal', { alone: true, qualifying: true });
hurt.autodrive = true;
drainEvents();
step(() => race.time > 10);
hurt.components.engineL.integrity = 0.3;
hurt.crash();
step(() => hurt.state === 'racing');
check(hurt.runs.length === 1 && hurt.runs[0] === null && hurt.progress < 0 + 2000 && hurt.fresh && hurt.components.engineL.integrity > 0.9, 'a crash: back before the line, mended, that lap gone');
step(() => hurt.finished);
check(hurt.runs.length === 2 && hurt.runs[1] > 20 && !hurt.dnf && !drainEvents().some((e) => e.type === 'out'), `and the next lap counts: ${hurt.runs}`);
hurt.runs = [null, null];
check(bestRun(hurt) === null, 'no lap, no time');

/* A sprint: two runs, from the start each time. */
const [dash] = setupRace([you], 'salt-dash', 'normal', { alone: true, qualifying: true });
dash.autodrive = true;
const from = dash.x;
step(() => dash.runs.length === 1);
check(!dash.finished && race.phase === 'racing', 'one run down a sprint ends it');
step(() => dash.fresh, 30);
check(Math.abs(dash.x - from) < 1, 'the second run starts somewhere else');
step(() => dash.finished);
check(dash.runs.length === 2 && Math.abs(dash.runs[0] - dash.runs[1]) < 2, `two runs: ${dash.runs}`);

/* And the race after it is a whole race again. */
setupRace([you], 'desert', 'normal', { drivers });
check(raceLaps === (trackInfo.laps ?? 3) && race.session === 'race' && !pods.some((p) => p.training), 'the race is as long as qualifying was');

/* The others fly theirs. */
drainEvents();
const times = flyField(drivers.slice(0, 2), 'desert', 'normal');
check(times.length === 2 && times.every((t) => t.time > 20 && t.time < 60) && !drainEvents().length, 'the others\' times');
check(byTime([{ key: 'x', time: null }, { key: 'y', time: 30 }, { key: 'z', time: 29 }, { key: 'w', time: null }]).map((t) => t.key).join('') === 'zyxw', 'no time, no place in front');

/* Through a season: what each race has, what is kept, and how a championship's second race lines up. */
const seen = new Set(), drawnAt = new Set();
for (let seed = 1; seed < 6; seed++) {
  const rand = seededRandom(seed), s = newSeason(rand);
  for (let i = 0; i < 12 && s.n === 1; i++) {
    startEvent(s, rand);
    const day = raceDay(s), event = s.calendar[s.at], many = s.run.t.tracks.length > 1, ids = [YOU, ...rivals(s).map((r) => r.id)];
    seen.add(day.kind);
    check(day.show.qualify === (many || !!event.track), `${day.kind}: ${day.show.qualify ? '' : 'no '}qualifying`);
    check(!/null|undefined|NaN/.test(JSON.stringify(day)) && day.stakes.length > 5, `the words: ${JSON.stringify(day)}`);
    if (day.kind === 'open') {
      const lots = startingGrid(s), saved = (run) => sanitizeSeason(JSON.parse(JSON.stringify({ ...s, run })), rand).run.drawn;
      check([...lots].sort().join() === [...ids].sort().join(), 'the grid of an open race has everybody in it once');
      check(saved(s.run)?.join() === lots.join(), 'the lots are drawn again when the game is closed');
      check(saved({ ...s.run, drawn: lots.map(() => YOU) }) === null, 'spoilt lots are used');
      drawnAt.add(lots.indexOf(YOU));
    } else check(startingGrid(s) === null, 'a grid before there is one');
    const field = rivals(s), flown = flyHarder(s, field);
    check(day.show.fight ? flown.every((d, k) => d.pace > field[k].pace && d.level) : flown === field, 'the others fly harder when there is a grid to fight for, and only then');
    const pits = inThePits(s, ids.map((key) => ({ key })));
    check(pits.length === ids.length && pits.every((e, k) => !k || e.place > pits[k - 1].place), 'the pits, best first');
    const qualified = ids.map((key, k) => ({ key, time: k ? 30 + k : null })).reverse();
    setQualified(s, byTime(qualified));
    const again = sanitizeSeason(JSON.parse(JSON.stringify(s)), rand);
    check(startingGrid(again)?.join() === startingGrid(s).join() && startingGrid(s).at(-1) === YOU, 'the grid is lost when the game is closed');
    const spoilt = JSON.parse(JSON.stringify(s));
    spoilt.run.qualified[0].key = 'nobody';
    check(sanitizeSeason(spoilt, rand).run.qualified === null, 'a spoilt grid is used');
    const result = [...ids].reverse().map((id) => ({ key: id, name: id, human: id === YOU, dnf: null }));
    if (many) {
      scoreSeasonRace(s, result, rand);
      const next = raceDay(s);
      check(next.kind === 'next' && !next.show.qualify && startingGrid(s).join() === result.map((r) => r.key).join(), 'the second race lines up as the first one ended');
      check(startingGrid(sanitizeSeason(JSON.parse(JSON.stringify(s)), rand)).join() === result.map((r) => r.key).join(), 'and after the game was closed');
    }
    while (s.run) scoreSeasonRace(s, result, rand);
  }
}
check(['open', 'occasion'].every((kind) => seen.has(kind)), `only ${[...seen]}`);
check(drawnAt.size > 3, `the lots always fall much the same for you (${[...drawnAt]})`);

/* A showdown is side by side, with no qualifying. */
const s = newSeason(seededRandom(9)), at = s.calendar[s.at];
s.calendar[s.at] = { open: 'desert', day: at.day, in: true, duel: s.field[0], stake: 100 };
startEvent(s);
check(raceDay(s).kind === 'duel' && !raceDay(s).show.qualify && raceDay(s).show.lineUp && raceDay(s).stakes.includes('200 cr'), 'a showdown');
loadTrack('desert');

console.log(bad ? `${bad} failed` : 'ok   race day: the lights, qualifying and the grid');
process.exit(bad ? 1 : 0);
