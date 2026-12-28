/**
 * What comes looking for you in the middle of a season: a rival who wants a showdown, and an invitation nobody told you
 * could be had. Both go on the calendar (calendar.js) as open races with something more to them:
 *   duel     the rival's id. stake: what each of you puts up, all of it for the winner. how: 'won' | 'lost' | 'drawn', once it is raced
 *   invite   which invitation it is (INVITES)
 *
 * A showdown asks for an answer. It is an offer until you take it on (in, like any event you sign up for), and then your
 * stake is handed over. Half of them come a few days before your next event and on its day, too late to get out of that
 * for nothing: that is the point of them. An invitation comes weeks ahead, and can be signed up for or left alone.
 *
 * Rules only. season.js says who races in them, and career.js moves the money.
 */
import { isSprint, trackDef } from './tracks.js';
import { meets, weekday } from './calendar.js';

/** How often a rival calls you out after an event you raced, and how many races you need behind you before anybody does. */
const CALL_CHANCE = 0.22;
const KNOWN_AFTER = 3;
/** How often it is for the day of your next event, if there is a free weekend too, and how many days before you hear of it. */
const SAME_DAY = 0.5;
const SHORT_NOTICE = 3;
/** The stake, in wins of an ordinary race in your league, and the most of your money one may ask for. */
const STAKES = [1, 1.5, 2];
const MOST_OF_YOURS = 0.5;
/** They come from this close to you in the league table. */
const NEIGHBOURS = 3;

/** Invitations come this many days ahead: at least the first, and at most the second if there is a day for it. */
const AHEAD = [10, 56];

const raced = (s) => s.calendar.slice(0, s.at).flatMap((e, i) => (s.results[i] ? [{ e, place: s.results[i].place }] : []));
const races = (s) => raced(s).filter(({ e }) => !e.duel);

/**
 * The invitations. Nothing in the game says how to earn one. for: what it says it is for. earned: whether this season has
 * earned it. pays: what a win pays, in wins of an ordinary race. sprint: it is run on a sprint. rivals: 'best', the
 * league's best five, or 'called', the ones who called you out first. Each comes once a season.
 */
export const INVITES = [
  { id: 'winners', name: 'Winners\' Table', blurb: 'One race for the pilots who have been winning too much, against the best five in the league.', for: 'winning three times this season',
    pays: 2.5, rivals: 'best', earned: (s) => races(s).filter(({ place }) => place === 1).length >= 3 },
  { id: 'midnight', name: 'Quarter to Midnight', blurb: 'A sprint that is on no poster. The best five in the league will be there.', for: 'two podiums in sprints',
    pays: 2, sprint: true, rivals: 'best', earned: (s) => races(s).filter(({ e, place }) => place <= 3 && !e.cup && !e.special && isSprint(trackDef(e.open ?? e.track))).length >= 2 },
  { id: 'back-room', name: 'The Back Room', blurb: 'Everybody here has won a showdown. The ones you beat want their money back.', for: 'winning two showdowns',
    pays: 4, rivals: 'called', earned: (s) => raced(s).filter(({ e }) => e.how === 'won').length >= 2 },
  { id: 'regulars', name: 'The Regulars', blurb: 'For the pilots who turn up every weekend, whatever is left of their frames.', for: 'racing fifteen events this season',
    pays: 2, rivals: 'best', earned: (s) => raced(s).length >= 15 },
];
export const inviteDef = (id) => INVITES.find((i) => i.id === id) ?? null;

/** Is it one of these, and not an event that was on the calendar all along? */
export const isCallout = (e) => !!(e.duel || e.invite);
/** The showdown that waits for your answer, or null. */
export const openDuel = (s) => s.calendar.find((e, i) => i >= s.at && e.duel && !e.in && !e.dns) ?? null;
/** The invitations you have and haven't signed up for. */
export const openInvites = (s) => s.calendar.filter((e, i) => i >= s.at && e.invite && !e.in && !e.dns);

const pick = (list, rand) => list[Math.floor(rand() * list.length)];

/** Puts an event in its place on the calendar, after what is on that day already. Returns it. */
function put(s, event) {
  const at = s.calendar.findIndex((e, i) => i >= s.at && e.day > event.day);
  s.calendar.splice(at, 0, event);
  return event;
}

/** The Saturdays from one day up to another. */
const saturdays = (s, from, to) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i).filter((day) => weekday(day, s.n) === 5);

/**
 * After an event you raced: somebody may call you out. credits: what you have. win: what a win pays in your league.
 * table: your league's ids, best first, you among them. tracks: where it may be. Returns the offer, now on the calendar, or null.
 */
export function drawDuel(s, { credits, races: behind, win, table, you, tracks }, rand) {
  const next = s.calendar[s.at], closing = s.calendar.at(-1);
  if (behind < KNOWN_AFTER || s.run || !Number.isInteger(next?.day) || s.calendar.some((e, i) => i >= s.at && e.duel) || rand() >= CALL_CHANCE) return null;
  const stakes = STAKES.map((k) => Math.round((win * k) / 50) * 50).filter((cr) => cr <= credits * MOST_OF_YOURS);
  if (!stakes.length) return null;
  const free = saturdays(s, s.day + 2, next.day - 1), same = next !== closing && !next.special && !next.dns && next.day > s.day;
  if (!free.length && !same) return null;
  const at = table.indexOf(you), near = table.filter((id, i) => id !== you && Math.abs(i - at) <= NEIGHBOURS);
  const clashes = same && (!free.length || rand() < SAME_DAY), day = clashes ? next.day : pick(free, rand);
  if (clashes) s.day = Math.max(s.day, day - SHORT_NOTICE);
  const there = tracks.filter((id) => !s.calendar.some((e) => e.open === id && e.day === day));
  return put(s, { open: pick(there, rand), duel: pick(near, rand), stake: pick(stakes, rand), day });
}

/** After an event you raced: an invitation you have earned and not had this season, on a day when nothing that scores is on. Returns it, now on the calendar, or null. */
export function drawInvite(s, tracks, rand) {
  const closing = s.calendar.at(-1);
  if (s.run || !Number.isInteger(closing.day)) return null;
  const due = INVITES.find((i) => !s.calendar.some((e) => e.invite === i.id) && i.earned(s));
  if (!due) return null;
  const clear = (day) => !s.calendar.some((e) => (!e.open || isCallout(e)) && meets(e, { open: true, day }));
  const days = saturdays(s, s.day + AHEAD[0], Math.min(s.day + AHEAD[1], closing.day - 1)).filter(clear);
  if (!days.length) return null;
  const day = pick(days, rand), there = tracks.filter((id) => isSprint(trackDef(id)) === !!due.sprint && !s.calendar.some((e) => e.open === id && e.day === day));
  return there.length ? put(s, { open: pick(there, rand), invite: due.id, day }) : null;
}

/** Who is on the grid with you: the rival, or an invitation's five. best: your league's racers, best first. */
export function calloutField(s, event, best) {
  if (event.duel) return [event.duel];
  const called = inviteDef(event.invite).rivals === 'called' ? s.calendar.filter((e) => e.duel && e.how).map((e) => e.duel) : [];
  return [...new Set([...called, ...best])].filter((id) => best.includes(id)).slice(0, 5);
}

/** How a showdown ended, from its grid [{ id, scored }], best first. If neither of you got home it is drawn. */
export function duelResult(grid, you) {
  return !grid.some((e) => e.scored) ? 'drawn' : grid[0].id === you ? 'won' : 'lost';
}

/** What a saved event has to it of these: more properties for it, or null if they make no sense. */
export function savedCallout(raw, isRacer) {
  if (raw.invite) return inviteDef(raw.invite) ? { invite: raw.invite } : null;
  if (!raw.duel) return {};
  if (!isRacer(raw.duel) || !Number.isInteger(raw.stake) || raw.stake < 0 || raw.stake > 10000) return null;
  return { duel: raw.duel, stake: raw.stake, ...(['won', 'lost', 'drawn'].includes(raw.how) ? { how: raw.how } : {}) };
}
