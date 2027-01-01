/**
 * Race day: what goes on around a race of the season. Which races are worth coming early for, which have qualifying, and
 * what there is to say about them. Data only: it reads the season and changes nothing. The scenes are client/raceDay.js.
 */
import { eventInfo, outlook, standingOf, isSeries, LEAGUES, MOVERS, YOU } from './season.js';
import { isOver, table, trackName } from './tournament.js';
import { racerDef } from './racers.js';

/**
 * What a kind of race has, besides the lights at the start and a camera on you at the finish, which they all have:
 *   pits      a walk past everybody's tents before it
 *   qualify   two timed runs, which set the grid. Without them the grid is the last race's result, or drawn by lot (startingGrid in season.js)
 *   lineUp    along the grid before the start
 *   back      back to your own tent after it
 *   fight     there is a grid to fight for, so the others fly harder (flyHarder)
 */
const SHOWS = {
  occasion: { pits: true, qualify: true, lineUp: true, back: true, fight: true },            // a trial, an invitation, the first race of a championship
  next: { pits: false, qualify: false, lineUp: true, back: true, fight: true },              // the rest of a championship: you line up as you finished the last one
  duel: { pits: true, qualify: false, lineUp: true, back: true, fight: false },               // side by side
  open: { pits: false, qualify: false, lineUp: false, back: false, fight: false },            // for money
};

/** The next race of the event under way: its place in SHOWS, and what is said as you get there: { show, kind, name, race, stakes }. Null without one. */
export function raceDay(s) {
  if (!s.run || isOver(s.run.t)) return null;
  const event = s.calendar[s.at], { t } = s.run, info = eventInfo(event), many = t.tracks.length > 1;
  const kind = event.duel ? 'duel' : t.round ? 'next' : event.open && !event.invite ? 'open' : 'occasion';
  return { kind, show: SHOWS[kind], name: info.name, race: `${many ? `Race ${t.round + 1} of ${t.tracks.length}, ` : ''}${trackName(t.tracks[t.round])}`, stakes: stakes(s, event, kind) };
}

/** How much better they fly when there is a grid to fight for: a pace (ai.js), so this is nearly half a level. */
const GRID_PACE = 1.04;
/**
 * The field as it flies the next race of the event under way. Starting where you qualify is worth a place or more to you against starting at the
 * back, so in those races everybody else is a little better. Simulated on six or seven tracks a league, someone who flies at Hard in
 * a frame at the limit, starting where it qualifies, wins 90% in the Yard League, 67% in the Territory Series, 61% in the
 * Homeworld Championship, 43% in the Sector Tour and 16% in the Grand Circuit.
 */
export const flyHarder = (s, drivers) => (raceDay(s)?.show.fight ? drivers.map((d) => ({ ...d, pace: (d.pace ?? 1) * GRID_PACE })) : drivers);

const PLACES = ['1st', '2nd', '3rd'];
const placeName = (n) => PLACES[n - 1] ?? `${n}th`;
const points = (n) => `${n} point${n === 1 ? '' : 's'}`;

/** What there is to race for, in a line. */
function stakes(s, event, kind) {
  if (kind === 'duel') return `The winner takes ${2 * event.stake} cr.`;
  if (kind === 'open') return 'A race for money. No ranking points.';
  if (kind === 'next') return seriesSoFar(s.run.t);
  if (event.invite || event.special) return event.invite ? 'By invitation only.' : 'Only for machines like yours.';
  const { league, place, begun, move } = { ...standingOf(s), ...outlook(s) }, { name } = LEAGUES[league], top = league === LEAGUES.length - 1;
  if (!begun) return `Nobody has a point yet in the ${name}.`;
  const rule = move < 0 ? `The bottom three go down.` : top ? 'The first of them is champion.' : `Top ${MOVERS === 3 ? 'three' : MOVERS} go up.`;
  return `You are ${placeName(place)} in the ${name}. ${rule}`;
}

/** How a championship stands with you in it. */
function seriesSoFar(t) {
  const rows = table(t), at = rows.findIndex((e) => e.key === YOU), mine = rows[at], left = t.tracks.length - t.round;
  const last = left === 1 ? ' The last race decides it.' : '';
  if (at === 0) { const lead = mine.points - rows[1].points; return `${lead ? `You lead by ${points(lead)}.` : `You lead, level on points with ${rows[1].name}.`}${last}`; }
  const behind = rows[0].points - mine.points;
  return `You are ${placeName(at + 1)}, ${behind ? `${points(behind)} behind ${rows[0].name}` : `level on points with ${rows[0].name}`}.${last}`;
}

/** Who is in the pits: [{ key, name, number, place }], best in the league first. place: in the league, or null for somebody who isn't in it. keys: racers' ids and YOU. */
export function inThePits(s, field) {
  const placeOf = (key) => (key === YOU || racerDef(key) ? standingOf(s, key).place : null);
  return field.map((e) => ({ ...e, place: isSeries(s.calendar[s.at]) && s.calendar[s.at].special ? null : placeOf(e.key) })).sort((a, b) => (a.place ?? 99) - (b.place ?? 99));
}
