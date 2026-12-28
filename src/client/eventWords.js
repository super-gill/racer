/**
 * How the season's events are said on every page that names one: the calendar, the boards in the hangar and the messages.
 */
import { MONTHS, monthOf, dateOf, weekday, lastDay } from '../shared/calendar.js';
import { inviteDef } from '../shared/callouts.js';
import { YOU, eventInfo } from '../shared/season.js';
import { racerDef } from '../shared/racers.js';
import { trackDef } from '../shared/tracks.js';
import { credits } from './partCards.js';

export const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export const racerName = (id) => (id === YOU ? 'You' : racerDef(id).name);
/** A day on its own: '10 January'. */
export const plain = (day) => `${dateOf(day)} ${MONTHS[monthOf(day)].name}`;
/** An event's date: 'Saturday 10 January', or '14 to 16 August'. */
export function whenText(s, event) {
  const last = lastDay(event);
  if (last === event.day) return `${WEEK[weekday(last, s.n)]} ${plain(last)}`;
  return `${monthOf(last) === monthOf(event.day) ? dateOf(event.day) : plain(event.day)} to ${plain(last)}`;
}
export const todayText = (s) => plain(s.day);
/** How long until it starts. */
export const awayText = (s, event) => { const n = event.day - s.day; return n <= 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`; };
/** An event's name where its kind shows some other way. */
export const shortName = (event) => (event.duel ? 'Showdown' : event.invite ? inviteDef(event.invite).name : event.open ? trackDef(event.open).name : eventInfo(event).name);
/** An event in the middle of a sentence. */
export const the = (event) => (event.duel ? 'the showdown' : event.invite || event.open ? shortName(event) : `the ${shortName(event)}`);
/** What a rival's showdown or an invitation says when it comes. */
export const calloutText = (s, event) => (event.duel ? `${racerDef(event.duel).name} wants a showdown for ${credits(event.stake)}, ${whenText(s, event)}` : `You are invited: ${shortName(event)}, ${whenText(s, event)}`);
