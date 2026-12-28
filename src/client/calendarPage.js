/**
 * The season's calendar, and the one place for everything about an event: a month at a time with its events on their
 * days, and the lit one beside it, with whether it scores, what it pays and all you can do about it (eventDesk.js), down
 * to the race itself. The whole year is on a page of its own. A row of months with a mark for each day out runs over the top.
 *
 * On a controller the d-pad goes from event to event, never through empty days. L2 / R2 (or [ and ]) turn the months.
 * Cross signs up, and on one you signed up for it goes in to its lines, with the race lit first. Square pulls out, or
 * goes in to one you haven't signed up for. In there the d-pad goes from line to line, Cross does the lit one, and Circle
 * or Left goes back to the month. Triangle shows the year. The mouse lights an event and clicks its lines at any time. What would
 * cost something, a DNS, asks first with the free answer lit.
 *
 * A rival's showdown and an invitation (shared/callouts.js) are on it in a colour of their own. A showdown that waits for
 * an answer is what the calendar opens on: Cross takes it on and Square turns it down.
 *
 * The rules are in shared/calendar.js and career.js. This only shows them. hangar.js calls calendarPage to draw it and
 * calendarActions for its buttons, like the other pages'.
 */
import { MONTHS, monthOf, dateOf, weekday, lastDay, nextEvent, nextScoring, clash, sharing, canSign, isLate, meets } from '../shared/calendar.js';
import { isCallout, inviteDef, openDuel } from '../shared/callouts.js';
import { YOU, LEAGUES, leagueOf, leagueTable, eventInfo, eventPay, entryFee, isOpen, isSeries } from '../shared/season.js';
import { joinEvent, leaveEvent, declineDuel, stakeTrouble, dnsCost, goesBy, goToEvent } from '../shared/career.js';
import { feePayer } from '../shared/deals.js';
import { racerDef } from '../shared/racers.js';
import { trackDef, isSprint } from '../shared/tracks.js';
import { cupDef } from '../shared/cups.js';
import { escapeHtml, ordinal } from './dom.js';
import { credits, row } from './partCards.js';
import { button, sign } from './listPage.js';
import { trackMap } from './trackMap.js';
import { eventLines, entryTrouble, needsPacking, roadFacts, lastSeason, standing } from './eventDesk.js';
import { WEEK, plain, whenText, awayText, shortName, the, racerName } from './eventWords.js';

/** What is open: the month, the lit event (or null in an empty month), the whole year or not, and the question asked: 'swap', 'leave', 'go' or 'skip'. inside: the highlight is on the event's own lines, on this one (none is the first). straight: it opened there, so Circle closes it. */
const view = { month: 0, event: null, year: false, ask: null, inside: false, line: null, straight: false };

/* ---------- What it is ---------- */

const kindOf = (event) => (isCallout(event) ? 'call' : event.special ? 'road' : isOpen(event) ? 'open' : 'points');
function saysOf(event) {
  const { cup, special, tracks } = eventInfo(event), sprints = tracks.every((id) => isSprint(trackDef(id)));
  if (cup) return `A championship of ${tracks.length} ${sprints ? 'sprints' : 'races'}.${cup.rule ? ` ${cup.rule.text}` : ''}`;
  if (event.duel) return `One race, just the two of you, at ${trackDef(event.open).name}.`;
  if (event.invite) return `${inviteDef(event.invite).blurb} You are invited for ${inviteDef(event.invite).for}.`;
  if (special) return `A road cup of ${tracks.length} races, for money.`;
  return event.open ? `One open ${sprints ? 'sprint' : 'race'}, for money.` : `One ${sprints ? 'sprint' : 'race'} for league points.`;
}

/** How it went, for one that is over: '2nd, +20', 'DNS', or nothing if you weren't in it. */
export function resultText(s, event) {
  const at = s.calendar.indexOf(event), r = s.results[at];
  if (event.dns) return 'DNS';
  if (event.how) return { won: `Won, +${credits(event.stake)}`, lost: `Lost, -${credits(event.stake)}`, drawn: 'Drawn' }[event.how];
  if (at >= s.at) return s.run && at === s.at ? 'Now' : '';
  return r ? `${ordinal(r.place)}${r.points ? `, +${r.points}` : ''}` : '';
}

/* ---------- The month ---------- */

const inMonth = (event, m) => monthOf(event.day) <= m && monthOf(lastDay(event)) >= m;
const classes = (s, event) => [kindOf(event), event.in && s.calendar.indexOf(event) >= s.at && 'in', s.calendar.indexOf(event) < s.at && 'past', event.dns && 'dns', event === view.event && 'on'].filter(Boolean).join(' ');

/** Where each event of a month goes on its page: [{ event, week, from, days, lane, starts }], one for each week it touches. */
function placed(s, m) {
  const { first, days } = MONTHS[m], lead = weekday(first, s.n), weeks = Math.ceil((lead + days) / 7), lanes = [], out = [];
  for (const event of s.calendar.filter((e) => inMonth(e, m))) {
    let lane = 0;
    while (lanes.some((x) => x.lane === lane && meets(x.event, event))) lane++;
    lanes.push({ event, lane });
    for (let week = 0; week < weeks; week++) {
      const monday = first - lead + 7 * week, from = Math.max(event.day, monday), to = Math.min(lastDay(event), monday + 6);
      if (from <= to) out.push({ event, week, from: from - monday, days: to - from + 1, lane, starts: from === event.day });
    }
  }
  return { weeks, start: first - lead, out };
}

function monthHtml(s) {
  const { first, days } = MONTHS[view.month], { weeks, start, out } = placed(s, view.month);
  const cells = Array.from({ length: weeks * 7 }, (_, i) => {
    const day = start + i, here = day >= first && day < first + days, date = day < 0 ? 31 + day + 1 : day >= 365 ? day - 364 : dateOf(day);
    return `<div class="cal-day${here ? '' : ' out'}${here && day < s.day ? ' past' : ''}${day === s.day ? ' today' : ''}" style="grid-area:${Math.floor(i / 7) + 1}/${(i % 7) + 1}"><b>${date}</b></div>`;
  });
  const bars = out.map(({ event, week, from, days: long, lane, starts }) => {
    const result = resultText(s, event);
    return `<button class="cal-event ${classes(s, event)}" data-do="calpick" data-id="${s.calendar.indexOf(event)}" tabindex="-1" style="grid-area:${week + 1}/${from + 1}/auto/span ${long};--lane:${lane}">`
      + `${starts ? `${event.in && !result ? '<i>&#10003;</i>' : ''}<span>${escapeHtml(shortName(event))}</span>${result || kindOf(event) === 'points' ? `<em>${result || `${eventInfo(event).points[0]} pts`}</em>` : ''}` : ''}</button>`;
  });
  return `<div class="cal-week">${WEEK.map((name) => `<span>${name.slice(0, 3)}</span>`).join('')}</div><div class="cal-grid" style="grid-template-rows:repeat(${weeks}, minmax(0, 1fr))">${cells.join('')}${bars.join('')}</div>${keyHtml()}`;
}

/** What the colours mean. */
const keyHtml = () => `<div class="cal-key">${[['points in', 'League points'], ['open in', 'Money only'], ['road in', 'Road cup, money only'], ['call in', 'Challenge'], ['in', 'Signed up'], ['', 'Open to you']].map(([cls, says]) => `<span><i class="cal-dot ${cls}"></i>${says}</span>`).join('')}</div>`;

/** The months, each with a mark for every day something is on. */
function stripHtml(s) {
  const marks = (m) => s.calendar.filter((e) => monthOf(e.day) === m && (isCallout(e) || !sharing(s, e).some((x) => x.in || (!e.in && kindOf(x) === kindOf(e) && s.calendar.indexOf(x) < s.calendar.indexOf(e)))))
    .map((e) => `<i class="cal-dot ${classes(s, e).replace(' on', '')}${isSeries(e) ? ' long' : ''}"></i>`).join('');
  return `<div class="cal-strip"><i class="sign pad-only">L2</i>${MONTHS.map(({ name }, m) => `<button data-do="calmonth" data-id="${m}"${m === view.month ? ' class="on"' : ''} tabindex="-1">${name.slice(0, 3)}<span>${marks(m)}</span></button>`).join('')}<i class="sign pad-only">R2</i></div>`;
}

/* ---------- The year ---------- */

function yearHtml(s) {
  return `<div class="cal-year">${MONTHS.map(({ name, days, first }, m) => {
    const cells = Array.from({ length: days }, (_, i) => {
      const day = first + i, on = s.calendar.filter((e) => e.day <= day && lastDay(e) >= day);
      const event = on.find((e) => e.in) ?? on.find(isCallout) ?? on.find((e) => !isOpen(e)) ?? on[0], end = event && (event.day === lastDay(event) ? '' : day === event.day ? ' first' : day === lastDay(event) ? ' last' : ' middle');
      return `<i class="${day === s.day ? 'today' : ''}"${i ? '' : ` style="grid-column:${weekday(first, s.n) + 1}"`}>${event ? `<u class="${classes(s, event).replace(' on', '')}${end}">${i + 1}</u>` : i + 1}</i>`;
    }).join('');
    return `<button data-do="calopen" data-id="${m}" class="${m === view.month ? 'on' : ''}${first + days <= s.day ? ' past' : ''}" tabindex="-1"><b>${name}</b><span>${cells}</span></button>`;
  }).join('')}</div>`;
}

/** Beside the year: what is on in the lit month, and what the colours mean. */
function monthList(s) {
  const events = s.calendar.filter((e) => inMonth(e, view.month));
  return `<div class="cal-when">Season ${s.n}, ${escapeHtml(LEAGUES[leagueOf(s)].name)}</div><div class="cal-name">${MONTHS[view.month].name}</div>
    ${events.map((e) => `<div class="cal-line"><b>${dateOf(e.day)}${lastDay(e) > e.day ? `-${dateOf(lastDay(e))}` : ''}</b><i class="cal-dot ${classes(s, e).replace(' on', '')}"></i>${escapeHtml(shortName(e))}<em>${resultText(s, e) || (e.in ? 'signed up' : '')}</em></div>`).join('') || `<p>${NOTHING}</p>`}
    ${keyHtml()}`;
}
const NOTHING = 'Nothing on. The season ends in November.';

/* ---------- The lit event ---------- */

/** Does it score? Said first, and as plainly as it can be. */
function scoreHtml(s, event) {
  const { points } = eventInfo(event);
  if (points.length) return `<div class="cal-score points">League points: ${points[0]} for the win</div>`;
  const next = nextScoring(s);
  return `<div class="cal-score">No league points: ${event.duel ? 'for the stakes' : 'money only'}${next ? `<small>The next to score is ${escapeHtml(the(next))}, ${plain(next.day)}</small>` : ''}</div>`;
}

/** The lit event's name, what it is, and whether it scores. */
function headHtml(s, event) {
  const { cup, special, name } = eventInfo(event), over = isOver(s, event), under = s.run && event === nextEvent(s);
  const title = event.duel && !over && !event.in ? `${racerDef(event.duel).name} wants a showdown` : event.duel || special || cup || event.track ? name : shortName(event);
  return `<div class="cal-when">${whenText(s, event)}${over || event.dns ? '' : `, ${under ? 'under way' : awayText(s, event)}`}</div><div class="cal-name">${escapeHtml(title)}</div>${over || event.dns ? '' : scoreHtml(s, event)}<p>${escapeHtml(saysOf(event))}</p>`;
}
function mapsHtml(s, event) {
  const maps = [...new Set(eventInfo(event).tracks)], at = s.run && event === nextEvent(s) ? s.run.t.tracks[s.run.t.round] : null;
  return `<div class="cal-maps${maps.length > 4 ? ' many' : ''}">${maps.map((id) => `<div${id === at ? ' class="at"' : ''}>${trackMap(id)}<span>${escapeHtml(trackDef(id).name.replace(/ (Grounds|Stadium|Oval)$/, ''))}</span></div>`).join('')}</div>`;
}
const isOver = (s, event) => s.calendar.indexOf(event) < s.at;

/** What it pays, scores and costs. @returns {string[][]} */
function factsOf(c, event) {
  const s = c.season, { cup, points, prize, title } = eventInfo(event), win = credits(eventPay(s, event).win);
  if (event.duel) return [['You put up', credits(event.stake)], ['Winner takes', credits(2 * event.stake)], ['Up against', standing(leagueTable(s, leagueOf(s)), event.duel, s.points[YOU] ?? 0)]];
  const fee = entryFee(s, event), payer = fee && feePayer(c, event);
  return [...(points.length ? [['Points', `${points.join(', ')} for 1st to ${ordinal(points.length)}`]] : []), [prize ? 'Win a race' : 'Win it', win], ...(prize ? [['At the end', `${prize.join(', ')} cr for the top three`]] : []),
    ...(cup ? [['Title', `${title}, now ${racerName(s.holders[cup.id])}`]] : []), ...(cup && !c.prizes.given.includes(cup.id) ? [['First win', cupDef(cup.id).first.text]] : []),
    ['Entry', payer ? `Paid by ${payer}` : fee ? `${credits(fee)}${fee > c.credits && event.in ? ', the rest from your winnings' : ''}` : 'Free']];
}

/** Everything about the lit event: what it is above, and what you can do about it below, always in view. */
function eventHtml(c) {
  const s = c.season, { event } = view;
  if (!event) return `<div class="cal-about"><div class="cal-name">${MONTHS[view.month].name}</div><p>${NOTHING}</p></div>`;
  const head = headHtml(s, event), acts = view.ask ? askHtml(c, event) : shown.length ? `<div class="cal-acts">${shown.map(actHtml).join('')}</div>` : '';
  if (isOver(s, event) || event.dns) return `<div class="cal-about">${head}${mapsHtml(s, event)}<p class="${event.dns ? 'cost' : ''}">${howItWent(s, event)}</p></div>${acts}`;
  const under = !!s.run && event === nextEvent(s), faults = entryTrouble(c, event), other = clash(s, event), also = sharing(s, event).filter((e) => e !== other), short = stakeTrouble(c, event);
  const notes = [event.duel && '<p class="even">If neither of you gets home, you both have your money back.</p>', short && `<p class="cost">${escapeHtml(short)}.</p>`,
    `<p class="${faults.length ? 'cost' : 'gain'}">${faults.length ? `Your frame can't enter yet. ${escapeHtml(faults.join(' '))}` : '&#10003; Your frame can enter'}</p>`,
    other ? clashHtml(c, event, other) : also.length && !event.in && `<p class="even">${escapeHtml(`Also that ${lastDay(event) > event.day ? 'weekend' : 'day'}: ${also.map(shortName).join(', ')}. You can only do one.`)}</p>`,
    s.at === 0 && !s.run && s.last && event === nextEvent(s) && `<p class="even">${escapeHtml(lastSeason(s.last))}</p>`];
  const facts = under && isSeries(event) && s.run.t.round ? roadFacts(c) : factsOf(c, event);
  return `<div class="cal-about">${head}${mapsHtml(s, event)}<dl>${facts.map(([label, text]) => `<dt>${escapeHtml(label)}</dt><dd>${escapeHtml(text)}</dd>`).join('')}</dl>${view.ask ? '' : notes.filter(Boolean).join('')}</div>${acts}`;
}

/** One that is over, or that you didn't turn up for. */
function howItWent(s, event) {
  const result = resultText(s, event);
  if (event.dns) return `DNS. ${event.duel ? `You didn't turn up, and your ${credits(event.stake)} is gone.` : 'You signed up and didn\'t turn up.'}`;
  return result ? event.how ? `${result}.` : `You came ${result}${result.includes('+') ? ' points' : ''}.` : 'It went by without you.';
}

/** The lit event's lines, and the one the highlight is on. @type {import('./eventDesk.js').Line[]} */
let shown = [];
const litLine = () => shown.find((l) => l.id === view.line && !l.off) ?? shown.find((l) => !l.off) ?? null;
/** @param {import('./eventDesk.js').Line} line */
function actHtml(line) {
  const { id, name, note, side, turns, off, tone = '', act: [action, arg] } = line, on = view.inside && line === litLine();
  return `<button class="cal-act ${tone}${on ? ' on' : ''}" data-do="${action}"${arg === undefined ? '' : ` data-id="${escapeHtml(arg)}"`} data-line="${id}"${off ? ' disabled' : ''} tabindex="-1"><span>${escapeHtml(name)}${note ? `<small>${escapeHtml(note)}</small>` : ''}</span>${turns ? '<em>&#9666; &#9656;</em>' : side ? `<em>${escapeHtml(side)}</em>` : ''}</button>`;
}

const feeGone = (c, event) => { const cost = dnsCost(c, event); return event.duel ? `your ${credits(cost)} stays with ${racerDef(event.duel).name}` : cost ? `no points, and you lose the ${credits(cost)} fee` : isOpen(event) ? 'you can\'t go back in' : 'no points, and you can\'t go back in'; };

/** It clashes with one you signed up for: that comes before you choose. */
const clashHtml = (c, event, other) => `<div class="cal-clash"><b>Clashes with ${escapeHtml(the(other))}.</b> ${canSign(c.season, event)
  ? `You're signed up for that. ${isLate(c.season, other) ? `${event.duel ? 'Taking this on' : 'Swapping'} now is a DNS there: ${feeGone(c, other)}.` : 'You can still swap for free.'}` : 'You are in the middle of that.'}</div>`;

/** What goes by without you on the way to an event, before you go: what you signed up for, what scores, and how many others. */
function goHtml(c, event) {
  const by = goesBy(c, event), money = by.filter((e) => e.how === 'missed' && isOpen(e.event) && !e.event.invite).length;
  const says = by.flatMap(({ event: e, how }) => {
    const what = `${shortName(e)}, ${plain(e.day)}`;
    return how === 'dns' ? [['cost', `${what}: a DNS, ${feeGone(c, e)}`]] : how === 'free' ? [['', `${what}: you pull out for free`]] : how === 'offer' ? [['', `${what}: your answer is no`]]
      : e.invite ? [['', `${what}: your invitation`]] : isOpen(e) ? [] : [['cost', `${what}: ${eventInfo(e).points[0]} points for a win`]];
  });
  if (money) says.push(['', `${money} ${money === 1 ? 'race' : 'races'} for money`]);
  return `<div class="cal-ask"><p class="even">Go now and it is ${plain(event.day)}. This goes by without you:</p><ul>${says.map(([cls, text]) => `<li class="${cls}">${escapeHtml(text)}</li>`).join('')}</ul>
    <button data-do="calyes">${escapeHtml(shown.find((l) => l.id === 'go')?.name ?? 'Race it')}</button><button data-do="calno">Not yet</button></div>`;
}

function askHtml(c, event) {
  const other = clash(c.season, event);
  if (view.ask === 'go') return goHtml(c, event);
  if (view.ask === 'skip') return `<div class="cal-ask"><p class="even">Let ${escapeHtml(the(event))} go by without you? ${isOpen(event) ? 'You lose nothing.' : 'You get no points from it.'}</p><button data-do="calyes">Let it go by</button><button data-do="calno">Not yet</button></div>`;
  const lost = view.ask === 'swap' ? other : event;
  return `<div class="cal-ask"><p>${view.ask === 'swap' ? (event.duel ? 'Take it on' : 'Swap') : 'Pull out'} now and ${escapeHtml(the(lost))} is a DNS: ${feeGone(c, lost)}.</p>
    <button data-do="calyes">${view.ask === 'swap' ? event.duel ? `Take the showdown, for ${credits(event.stake)}` : `Race at ${escapeHtml(shortName(event))} instead` : 'Pull out'}</button><button data-do="calno">Keep ${escapeHtml(the(lost))}</button></div>`;
}

/* ---------- The page ---------- */

/** Opens it on the showdown that waits for an answer, the event that is next, or on this one. Under way, or before the first race of a career, the highlight is on the race. */
export function openCalendar(c, event = (!c.season.run && openDuel(c.season)) || nextEvent(c.season), inside = false) {
  const straight = !inside && event === nextEvent(c.season) && (!!c.season.run || (c.season.n === 1 && !c.season.day && !event.in));
  Object.assign(view, { event, month: monthOf(event.day), year: false, ask: null, inside: inside || straight, line: null, straight });
}
/** The event that is lit. */
export const litEvent = () => view.event;

/** What Cross and Square do with the lit event. */
function acts(c) {
  const s = c.season, { event } = view;
  if (view.year) return [{ do: 'calopen', id: String(view.month), label: `Open ${MONTHS[view.month].name}` }];
  if (view.inside) { const line = litLine(); return line ? [{ do: line.act[0], id: line.act[1], label: line.name }] : []; }
  if (!event || isOver(s, event)) return [];
  if (event.dns || !shown.length) return shown.length ? [{ do: 'calenter', label: 'What now' }] : [];
  if (event.duel && canSign(s, event)) return [{ do: 'calsign', label: `Take it on for ${credits(event.stake)}` }, { do: 'calrefuse', label: 'Turn it down' }];
  if (canSign(s, event)) return [{ do: 'calsign', label: clash(s, event) ? 'Swap to this one' : 'Sign up' }, { do: 'calenter', label: 'More' }];
  if (!event.in) return s.run && event === nextEvent(s) ? [{ do: 'calenter', label: 'Get ready' }] : [];
  return [{ do: 'calenter', label: 'Get ready' }, s.run && event === nextEvent(s) ? null : { do: 'calleave', label: 'Pull out' }];
}

/** picked: what you chose to fly, 'garage' or 'loaner'. */
export function calendarPage(c, tabs, picked = 'garage') {
  const s = c.season;
  if (view.event && !s.calendar.includes(view.event)) openCalendar(c);       // another season, or the career was loaded again
  const at = shown.findIndex((l) => l.id === view.line);
  shown = view.event ? eventLines(c, view.event, picked) : [];
  if (view.inside && !shown.length) view.inside = false;
  // The line it was on has gone, having done its work: on to the first one.
  if (at >= 0 && !shown.some((l) => l.id === view.line)) view.line = null;
  const [main, second] = acts(c);
  const back = view.year ? { do: 'calyear', label: 'Back' } : view.inside && !view.straight ? { do: 'calback', label: 'Back to the month' } : { do: 'close', label: 'Close' };
  const foot = view.ask ? `<span class="hint">${sign('main')}Choose</span>${button({ do: 'calno', label: 'Back' }, 'back')}`
    : `${main ? button(main, 'main') : ''}${second ? button(second, 'second') : ''}${view.inside ? '' : button({ do: 'calyear', label: view.year ? 'Back to the month' : 'Full year' }, 'numbers')}${button(back, 'back')}`;
  return `<div class="cal-page${view.inside ? ' inside' : ''}"><div class="list-top"><h1>Season ${s.n}</h1><i class="sign pad-only">L1</i>${row(...tabs)}<i class="sign pad-only">R1</i><b class="purse">${credits(c.credits)}</b></div>
    <div class="cal-body"><div class="cal-main">${view.year ? yearHtml(s) : `${stripHtml(s)}${monthHtml(s)}`}</div><div class="cal-side">${view.year ? `<div class="cal-about">${monthList(s)}</div>` : eventHtml(c)}</div></div>
    <div class="list-foot">${foot}</div></div>`;
}

export const isCalendar = (panel) => !!panel.querySelector('.cal-page');

/** After it is drawn: the highlight is on the lit event, the lit month, or the answer that costs nothing. */
export function settleCalendar(panel) {
  /** @type {any} */ (panel.querySelector('.cal-ask [data-do="calno"]') ?? panel.querySelector('.cal-year .on') ?? panel.querySelector('.cal-act.on') ?? panel.querySelector('.cal-event.on') ?? panel.querySelector('.cal-strip .on'))?.focus({ preventScroll: true });
  panel.querySelector('.cal-act.on')?.scrollIntoView({ block: 'nearest' });
}

/* ---------- Getting about in it ---------- */

function light(s, event) {
  if (!event) return;
  // One that runs over the end of a month stays on the page that is open.
  if (!inMonth(event, view.month)) view.month = monthOf(event.day);
  Object.assign(view, { event, ask: null, inside: false, line: null });
}
function toMonth(s, m) {
  view.month = Math.max(0, Math.min(11, m));
  const here = s.calendar.filter((e) => inMonth(e, view.month));
  Object.assign(view, { event: here.find((e) => s.calendar.indexOf(e) >= s.at) ?? here[0] ?? null, ask: null, inside: false, line: null });
}

/** The event in this direction: the nearest above or below, or the next month's when there is none. */
function upOrDown(s, step) {
  const spots = placed(s, view.month).out.filter((p) => p.starts || p.from === 0).map((p) => ({ event: p.event, x: p.from, y: p.week * 10 + p.lane }));
  const at = spots.find((p) => p.event === view.event), next = at && spots.filter((p) => p.event !== view.event && (p.y - at.y) * step > 0)
    .sort((a, b) => Math.abs(a.y - at.y) - Math.abs(b.y - at.y) || Math.abs(a.x - at.x) - Math.abs(b.x - at.x))[0];
  if (next) light(s, next.event); else along(s, step);
}
function along(s, step) {
  const k = s.calendar.indexOf(view.event), before = s.calendar.filter((e) => e.day < MONTHS[view.month].first).length;
  light(s, s.calendar[k < 0 ? before + Math.min(step, 0) : k + step]);
}

/** The keys it has for itself: true if it used one, or the button it stands for, to press. @returns {any} */
export function calendarKeys(panel, pressed, s) {
  for (const [code, which] of Object.entries({ KeyB: '.second', KeyG: '.numbers', Escape: '.back', Backspace: '.back' })) if (pressed.has(code)) return panel.querySelector(`.list-foot ${which}`) ?? true;
  const across = pressed.has('ArrowRight') ? 1 : pressed.has('ArrowLeft') ? -1 : 0, down = pressed.has('ArrowDown') ? 1 : pressed.has('ArrowUp') ? -1 : 0;
  const turn = pressed.has('BracketRight') ? 1 : pressed.has('BracketLeft') ? -1 : 0;
  if (!across && !down && !turn) return false;
  if (view.ask) {
    const answers = [...panel.querySelectorAll('.cal-ask button')];
    if (!turn) answers[(answers.indexOf(document.activeElement) + 1) % answers.length].focus();
    return true;
  }
  if (view.inside && !turn) {
    const lines = shown.filter((l) => !l.off), lit = litLine();
    if (across && lit?.turns) return panel.querySelector('.cal-act.on');
    if (across < 0) Object.assign(view, { inside: false, line: null });
    else if (down) view.line = lines[(lines.indexOf(/** @type {any} */ (lit)) + down + lines.length) % lines.length].id;
    return 'draw';
  }
  if (turn) toMonth(s, view.month + turn);
  else if (view.year) toMonth(s, view.month + across + 4 * down);
  else if (across) along(s, across);
  else upOrDown(s, down);
  return 'draw';
}

/** Off to an event: { ok, text, go }, where go is 'race', or 'pack' for a championship you can only now pack for. */
function go(c, event) {
  const packing = needsPacking(c, event), result = c.season.run ? { ok: true, text: '' } : event.in ? { ok: true, text: '' } : joinEvent(c, event);
  if (!result.ok) return result;
  view.line = null;
  return { ...(c.season.run ? result : goToEvent(c, event)), go: packing ? 'pack' : 'race' };
}

/** Its buttons. One that changes the career returns { ok, text }. @type {Record<string, (c: any, id?: string, mouse?: boolean) => any>} */
export const calendarActions = {
  // Pressed with Enter or Cross it does what the first button along the bottom does. With the mouse it only lights up.
  calpick: (c, id, mouse) => {
    const event = c.season.calendar[Number(id)], again = event === view.event;
    light(c.season, event);
    const [main] = acts(c);
    return !mouse && again && main ? main : null;
  },
  calmonth: (c, id) => { toMonth(c.season, Number(id)); },
  calopen: (c, id) => { toMonth(c.season, Number(id)); view.year = false; },
  /** In to the event's own lines, and out again. */
  calenter: () => { Object.assign(view, { inside: true, line: null, straight: false }); },
  calback: () => { Object.assign(view, { inside: false, line: null }); },
  calyear: () => { view.year = !view.year; view.ask = null; },
  calsign: (c) => {
    const other = clash(c.season, view.event);
    if (other && !stakeTrouble(c, view.event) && isLate(c.season, other)) { view.ask = 'swap'; return null; }
    view.line = null;
    return joinEvent(c, view.event);
  },
  // Straight to the race. Asks first if anything goes by.
  calgo: (c) => {
    if (goesBy(c, view.event).length) { view.ask = 'go'; return null; }
    return go(c, view.event);
  },
  calleave: (c) => {
    if (isLate(c.season, view.event)) { view.ask = 'leave'; return null; }
    return leaveEvent(c, view.event);
  },
  calrefuse: (c) => {
    const { event } = view, on = clash(c.season, event) ?? nextEvent(c.season), result = declineDuel(c, event);
    if (result.ok) openCalendar(c, on);
    return result;
  },
  calskip: () => { view.ask = 'skip'; },
  calno: () => { view.ask = null; },
  calyes: (c) => {
    const { ask, event } = view;
    Object.assign(view, { ask: null, line: null });
    if (ask === 'skip') return { do: 'skipyes' };
    return ask === 'go' ? go(c, event) : ask === 'swap' ? joinEvent(c, event) : leaveEvent(c, event);
  },
};
