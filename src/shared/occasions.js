/**
 * What there is to celebrate after a race, a championship or a season, and who stands where. Data only: it reads
 * results that are settled already and changes nothing. The podium itself is client/celebration.js.
 *
 * An occasion is { kind, title, line, banner, level, steps }.
 *   kind    'race' | 'series' | 'prize' (a frame won in a race for it) | 'season' (you go up a league, or win one)
 *   banner  what the board over the stage says: where it is, or what it was for
 *   level   how much is made of it, 1 to 3
 *   steps   who is on the podium, best first: [{ place, key, name, mine }]
 */
import { LEAGUES, TITLES, YOU } from './season.js';
import { cupDef, isCupId } from './cups.js';

export const PODIUM = 3;
const PLACES = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th'];
const step = ({ key, name, mine }, i) => ({ place: i + 1, key, name, mine: !!mine });

/**
 * A single race, or null if you aren't on its podium.
 * order: everyone in it, best first: [{ key, name, mine, dnf, guest }]. A guest races for the show, and isn't in anyone's way.
 */
export function raceOccasion(order, track) {
  const steps = order.filter((e) => !e.dnf && !e.guest).slice(0, PODIUM).map(step), me = steps.find((e) => e.mine);
  return me ? { kind: 'race', title: me.place === 1 ? 'You win' : `${PLACES[me.place - 1]} place`, line: track, banner: track, level: 1, steps } : null;
}

/** The end of a series of races, wherever you came in it. view: tournament.js standingsView. */
export function seriesOccasion(view, myKey) {
  const table = view.table.map((e) => ({ ...e, mine: e.key === myKey })), place = table.findIndex((e) => e.mine) + 1;
  const steps = table.filter((e) => e.points > 0).slice(0, PODIUM).map(step);
  if (!steps.length) return null;
  const won = steps[0].mine;
  return { kind: 'series', title: won ? (isCupId(view.cup) ? cupDef(view.cup).title : `${view.name} winner`) : view.name,
    line: won ? `You win the ${view.name}` : `${steps[0].name} wins. You finished ${PLACES[place - 1]}`, banner: view.name, level: won ? 2 : 1, steps };
}

/** You alone, with the frame you just won. */
export const prizeOccasion = (name, key) => ({ kind: 'prize', title: `${name} is yours`, line: 'It waits with your other frames', banner: name, level: 2, steps: [{ place: 1, key, name: 'You', mine: true }] });

/** The end of a season, or null if it brought you neither a title nor a better league. season: season.js endSeason. */
export function seasonOccasion(season) {
  if (!season) return null;
  const { league, to, place } = season, up = to > league, won = place === 1;
  if (!up && !won) return null;
  const title = TITLES.find((t) => t.key === LEAGUES[league].id).name;
  return { kind: 'season', title: up ? `Welcome to the ${LEAGUES[to].name}` : title,
    line: up ? (won ? `${title}, and moving up` : `${PLACES[place - 1]} in the ${LEAGUES[league].name}, and moving up`) : `You win the ${LEAGUES[league].name}`,
    banner: LEAGUES[up ? to : league].name, level: 3, steps: [{ place: 1, key: YOU, name: 'You', mine: true }] };
}
