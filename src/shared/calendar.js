/**
 * The year a season is raced over: which days its events are on, and which of them you have signed up for. The seasons
 * themselves (season.js) say what the events are.
 *
 * A day is a number, 0 for 1 January. A race takes a day and a championship one for each of its races, ending on a
 * Sunday. Open races are on Saturdays, mostly two at once so that you pick one, and every month up to the closing
 * event has something on. December is the break. Every season begins a weekday later than the last, as years do.
 *
 * On an event of the calendar:
 *   day      the day it begins
 *   in       you have signed up for it
 *   signed   the day you did
 *   dns      you signed up and didn't turn up: it is lost to you, and no points
 * and what makes an open race a showdown or an invitation (callouts.js). A showdown nobody has taken on is never the next event.
 * and on the season, day: today. Time only moves when you race an event or let one go by.
 *
 * You can be signed up for one event on any day. Pulling out is free until NOTICE days before, and on the day you signed
 * up. After that it is a DNS. What a DNS costs is in career.js.
 */
import { cupDef } from './cups.js';
import { specialDef } from './specials.js';

const LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
  .map((name, m) => ({ name, days: LENGTHS[m], first: LENGTHS.slice(0, m).reduce((n, d) => n + d, 0) }));
const YEAR = 365;
/** Pulling out this many days before an event, or more, is free. */
export const NOTICE = 7;

/** Which month a day is in (0 to 11), its date there, and its weekday in season n (0 for Monday). */
export const monthOf = (day) => MONTHS.findLastIndex((m) => m.first <= day);
export const dateOf = (day) => day - MONTHS[monthOf(day)].first + 1;
export const weekday = (day, n) => (day + n + 2) % 7;

/* ---------- Laying out a year ---------- */

/** The week the closing event ends in, counting from 0: the third or fourth Sunday of November. */
const CLOSING_WEEK = 46;
/** Months that have at least this many weekends with something on, up to the closing event. */
const WEEKENDS = 2;
/** How often an extra weekend has two races to pick from. */
const TWO_AT_ONCE = 0.5;

const sunday = (week, n) => 6 - weekday(0, n) + 7 * week;
const weekOf = (day, n) => Math.floor((day + weekday(0, n)) / 7);

/** How many days an event takes, and its last one. */
export const daysOf = (e) => (e.cup ? cupDef(e.cup).tracks.length : e.special ? specialDef(e.special).tracks.length : 1);
export const lastDay = (e) => e.day + daysOf(e) - 1;
const isDated = (e) => Number.isInteger(e.day);
/** Do two events share a day? */
export const meets = (a, b) => isDated(a) && isDated(b) && a.day <= lastDay(b) && b.day <= lastDay(a);

/** Spreads events over the year, in the order they come: each has a weekend to itself. Returns them with their days. */
export function spread(events, n, rand) {
  let before = 0;
  return events.map((e, i) => {
    const days = daysOf(e), over = Math.ceil((days - 1) / 7), left = events.length - 1 - i;
    const about = Math.round(1 + ((i + 0.5) * (CLOSING_WEEK - 1)) / events.length + (rand() - 0.5) * 1.6);
    before = Math.max(before + 1 + over, left ? Math.min(CLOSING_WEEK - left, about) : CLOSING_WEEK);
    return { ...e, day: e.open ? sunday(before, n) - 1 : sunday(before, n) - days + 1 };
  });
}

/**
 * A whole year from the events a season has to have: they are spread over it, every open race gets another on the same
 * day, thin months get more weekends, and one open race falls on the last day of something that scores.
 * tracks: where open races may be, in the order to use them. They come round again when they run out.
 */
export function fillYear(events, n, tracks, rand) {
  const out = spread(events, n, rand), closing = out.at(-1);
  let left = tracks.filter((id) => !events.some((e) => e.open === id));
  const another = (not) => {
    if (!left.some((id) => id !== not)) left = [...left, ...tracks];
    return left.splice(left.findIndex((id) => id !== not), 1)[0];
  };
  for (const e of out.filter((x) => x.open)) out.push({ open: another(e.open), day: e.day });
  const busy = new Set(out.flatMap((e) => [weekOf(e.day, n), weekOf(lastDay(e), n)]));
  MONTHS.forEach((month, m) => {
    const saturdays = Array.from({ length: CLOSING_WEEK }, (_, w) => sunday(w, n) - 1).filter((day) => day >= 4 && monthOf(day) === m && day < closing.day);
    const on = () => new Set(out.filter((e) => monthOf(e.day) === m || monthOf(lastDay(e)) === m).map((e) => weekOf(e.day, n))).size;
    while (on() < WEEKENDS) {
      // The free weekend furthest from anything else.
      const gap = (day) => Math.min(...[...busy].map((w) => Math.abs(w - weekOf(day, n))));
      const day = saturdays.filter((d) => gap(d) > 0).sort((a, b) => gap(b) - gap(a))[0];
      if (day === undefined) break;
      busy.add(weekOf(day, n));
      const open = another(null);
      out.push({ open, day });
      if (rand() < TWO_AT_ONCE) out.push({ open: another(open), day });
    }
  });
  const scoring = out.filter((e) => !e.open && e !== closing), rival = scoring[Math.floor(rand() * scoring.length)];
  if (rival) out.push({ open: another(rival.track ?? cupDef(rival.cup).tracks.at(-1)), day: lastDay(rival) });
  return out.sort(byDay);
}
/** In the order they begin. Events on the same day stay as they were. */
const byDay = (a, b) => a.day - b.day;

/** Puts one more event on the calendar, on the first weekend it can have to itself: before the closing event, and rather than none on one with only open races you aren't in. Returns it as it is there, or null if there was none. */
export function squeezeIn(s, event) {
  const closing = s.calendar.at(-1);
  if (!isDated(closing)) { s.calendar.splice(s.at, 0, event); return event; }
  for (const inTheWay of [() => true, (e) => !e.open || e.in]) {
    for (let week = 0; week < CLOSING_WEEK; week++) {
      const e = { ...event, day: sunday(week, s.n) - daysOf(event) + 1 };
      if (e.day < s.day || lastDay(e) >= closing.day || s.calendar.some((x, i) => i >= s.at && inTheWay(x) && meets(x, e))) continue;
      const at = s.calendar.findIndex((x, i) => i >= s.at && x.day > e.day);
      s.calendar.splice(at, 0, e);
      return e;
    }
  }
  return null;
}

/** The dates of a saved event, or null if it has none that make sense. */
export function savedDates(raw) {
  if (!Number.isInteger(raw?.day) || raw.day < 0 || raw.day >= YEAR) return null;
  return { day: raw.day, ...(raw.in === true ? { in: true, signed: Number.isInteger(raw.signed) ? raw.signed : raw.day } : {}), ...(raw.dns === true ? { dns: true } : {}) };
}

/* ---------- Signing up ---------- */

/** Where in the calendar the event is that you race next: the one under way, the first you signed up for, or without any the next there is. */
export function nextAt({ calendar, at, run }) {
  if (run) return at;
  const find = (test) => calendar.findIndex((e, i) => i >= at && test(e)), mine = find((e) => e.in);
  if (mine >= 0) return mine;
  const open = find((e) => !e.dns && !e.duel);
  return open >= 0 ? open : at;
}
export const nextEvent = (s) => s.calendar[nextAt(s)];

/** The next event that scores ranking points and can still be raced, or null. In the middle of an event it is the one after that: what is on at the same time goes by with it. */
export function nextScoring({ calendar, at, run }) {
  const from = run ? lastDay(calendar[at]) + 1 : 0;
  return calendar.find((e, i) => i >= at && !e.open && !e.special && !e.dns && e.day >= from) ?? null;
}

/** The other events still to come that share a day with this one, but not the ones already lost. */
export const sharing = (s, event) => s.calendar.filter((e, i) => i >= s.at && e !== event && !e.dns && meets(e, event));
/** The one of them you have signed up for, or null. */
export const clash = (s, event) => sharing(s, event).find((e) => e.in) ?? null;

const isUnderWay = (s, event) => !!s.run && event === s.calendar[s.at];
/** Can you still sign up for it? A clash with something else you signed up for is no reason why not: see clash. */
export function canSign(s, event) {
  const with_ = clash(s, event);
  return s.calendar.indexOf(event) >= s.at && !event.in && !event.dns && !(with_ && isUnderWay(s, with_));
}
/** Is it too late to pull out of it for nothing? */
export const isLate = (s, event) => !!event.in && isDated(event) && event.signed < s.day && event.day - s.day < NOTICE;

export function sign(s, event) {
  event.in = true;
  event.signed = s.day;
}

/** Pulls out of an event you signed up for. Returns 'dns' if it was too late for that to be free, 'free', or null if you can't. */
export function unsign(s, event) {
  if (!event?.in || isUnderWay(s, event)) return null;
  const late = isLate(s, event);
  delete event.in;
  delete event.signed;
  if (late) event.dns = true;
  return late ? 'dns' : 'free';
}
