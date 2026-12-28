/**
 * The season's calendar: a month at a time with its events on their days, the lit one written out beside it, and the
 * whole year on a page of its own. A row of months with a mark for each day out runs over the top.
 *
 * On a controller the d-pad goes from event to event, never through empty days. L2 / R2 (or [ and ]) turn the months,
 * Cross signs up, Square pulls out and Triangle shows the year. The mouse lights an event, and the buttons along the
 * bottom work it. What would cost something, a DNS, asks first with the free answer lit.
 *
 * A rival's showdown and an invitation (shared/callouts.js) are on it in a colour of their own. A showdown that waits for
 * an answer is what the calendar opens on: Cross takes it on and Square turns it down.
 *
 * The rules are in shared/calendar.js and career.js. This only shows them. hangar.js calls calendarPage to draw it and
 * calendarActions for its buttons, like the other pages'.
 */
import { MONTHS, monthOf, dateOf, weekday, lastDay, nextEvent, clash, sharing, canSign, isLate, meets } from '../shared/calendar.js';
import { isCallout, inviteDef, openDuel } from '../shared/callouts.js';
import { YOU, LEAGUES, leagueOf, leagueTable, eventInfo, eventEntry, eventPay, entryFee, isOpen, isSeries } from '../shared/season.js';
import { joinEvent, leaveEvent, declineDuel, stakeTrouble, dnsCost, goesBy, goToEvent, missingSlots } from '../shared/career.js';
import { feePayer } from '../shared/deals.js';
import { fixCost, garageSpec, spareItems } from '../shared/garage.js';
import { entryFaults } from '../shared/entry.js';
import { racerDef } from '../shared/racers.js';
import { trackDef, isSprint } from '../shared/tracks.js';
import { escapeHtml, ordinal } from './dom.js';
import { credits, row } from './partCards.js';
import { button, sign } from './listPage.js';

const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** What is open: the month, the lit event (or null in an empty month), the whole year or not, and the question asked: 'swap', 'leave' or 'go'. */
const view = { month: 0, event: null, year: false, ask: null };

/* ---------- In words ---------- */

const plain = (day) => `${dateOf(day)} ${MONTHS[monthOf(day)].name}`;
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
/** What a rival's showdown or an invitation says when it comes. */
export const calloutText = (s, event) => (event.duel ? `${racerDef(event.duel).name} wants a showdown for ${credits(event.stake)}, ${whenText(s, event)}` : `You are invited: ${shortName(event)}, ${whenText(s, event)}`);

const kindOf = (event) => (isCallout(event) ? 'call' : event.special ? 'road' : isOpen(event) ? 'open' : 'points');
function saysOf(event) {
  const { cup, special, tracks } = eventInfo(event), sprints = tracks.every((id) => isSprint(trackDef(id)));
  if (cup) return `A championship of ${tracks.length} ${sprints ? 'sprints' : 'races'}.${cup.rule ? ` ${cup.rule.text}` : ''}`;
  if (event.duel) return `One race, just the two of you, at ${trackDef(event.open).name}.`;
  if (event.invite) return `${inviteDef(event.invite).blurb} You are invited for ${inviteDef(event.invite).for}.`;
  if (special) return `A road cup of ${tracks.length} races, for money.`;
  return event.open ? `One open ${sprints ? 'sprint' : 'race'}, for money.` : `One ${sprints ? 'sprint' : 'race'} for ranking points.`;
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
      + `${starts ? `${event.in && !result ? '<i>&#10003;</i>' : ''}<span>${escapeHtml(shortName(event))}</span>${result ? `<em>${result}</em>` : ''}` : ''}</button>`;
  });
  return `<div class="cal-week">${WEEK.map((name) => `<span>${name.slice(0, 3)}</span>`).join('')}</div><div class="cal-grid" style="grid-template-rows:repeat(${weeks}, minmax(0, 1fr))">${cells.join('')}${bars.join('')}</div>`;
}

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
    <div class="cal-key">${[['points in', 'Ranking points'], ['open in', 'Money'], ['road in', 'Road cup'], ['call in', 'Challenge'], ['in', 'Signed up'], ['', 'Open to you']].map(([cls, says]) => `<span><i class="cal-dot ${cls}"></i>${says}</span>`).join('')}</div>`;
}
const NOTHING = 'Nothing on. The season ends in November.';

/* ---------- The lit event ---------- */

/** A track from above, as a line. */
function trackMap(id) {
  const { controlPoints: points, open } = trackDef(id), [xs, ys] = [0, 1].map((k) => points.map((p) => p[k]));
  const [x, y, w, h] = [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)], edge = Math.max(w, h * 1.4) * 0.09;
  const line = (cls) => `<poly${open ? 'line' : 'gon'} class="${cls}" points="${points.map((p) => p.map((v) => Math.round(v)).join()).join(' ')}" vector-effect="non-scaling-stroke"/>`;
  return `<svg viewBox="${[x - edge, y - edge, w + 2 * edge, h + 2 * edge].map(Math.round).join(' ')}">${line('road')}${line('middle')}</svg>`;
}

function eventHtml(c) {
  const s = c.season, event = view.event, duel = event?.duel;
  if (!event) return `<div class="cal-name">${MONTHS[view.month].name}</div><p>${NOTHING}</p>`;
  const { cup, points, prize, tracks } = eventInfo(event), over = s.calendar.indexOf(event) < s.at, result = resultText(s, event);
  const maps = [...new Set(tracks)], head = `<div class="cal-when">${whenText(s, event)}</div><div class="cal-name">${escapeHtml(duel ? (over || event.in ? eventInfo(event).name : `${racerDef(duel).name} wants a showdown`) : eventInfo(event).special || cup || event.track ? eventInfo(event).name : shortName(event))}</div>
    <p>${escapeHtml(saysOf(event))}</p>${view.ask ? '' : `<div class="cal-maps${maps.length > 4 ? ' many' : ''}">${maps.map((id) => `<div>${trackMap(id)}<span>${escapeHtml(trackDef(id).name.replace(/ (Grounds|Stadium|Oval)$/, ''))}</span></div>`).join('')}</div>`}`;
  if (over || event.dns) return `${head}<p class="${event.dns ? 'cost' : ''}">${event.dns ? `DNS. ${duel ? `You didn't turn up, and your ${credits(event.stake)} is gone.` : 'You signed up and didn\'t turn up.'}` : result ? event.how ? `${result}.` : `You came ${result}${result.includes('+') ? ' points' : ''}.` : 'It went by without you.'}</p>`;
  const fee = entryFee(s, event), payer = fee && feePayer(c, event), win = eventPay(s, event).win;
  const pays = [points.length && `${points[0]} points`, credits(prize ? prize[0] : win)].filter(Boolean).join(', ');
  const facts = duel ? [['You put up', credits(event.stake)], ['Winner takes', credits(2 * event.stake)], ['Up against', standing(s, duel)]] : [['Win it', pays], ...(prize ? [['Each race', credits(win)]] : []), ['Entry', payer ? `Paid by ${payer}` : fee ? credits(fee) : 'Free']];
  const faults = missingSlots(c).length ? ['It has an empty slot.'] : entryFaults(garageSpec(c), eventEntry(s, event)).map((f) => f.text), other = clash(s, event);
  const also = sharing(s, event).filter((e) => e !== other);
  const short = duel && !event.in ? stakeTrouble(c, event) : null;
  const enter = `${duel ? '<p class="even">If neither of you gets home, you both have your money back.</p>' : ''}${short ? `<p class="cost">${escapeHtml(short)}.</p>` : ''}<p class="${faults.length ? 'cost' : 'gain'}">${faults.length ? `Your frame can't enter yet. ${escapeHtml(faults.join(' '))}` : '&#10003; Your frame can enter'}</p>`;
  return `${head}<dl>${facts.map(([label, text]) => `<dt>${label}</dt><dd>${escapeHtml(text)}</dd>`).join('')}</dl>${view.ask ? askHtml(c, event, other) : `${enter}${other ? clashHtml(c, event, other)
    : also.length ? `<p class="even">${escapeHtml(`Also that ${lastDay(event) > event.day ? 'weekend' : 'day'}: ${also.map(shortName).join(', ')}. You can only do one.`)}</p>` : ''}${ownNote(c, event)}`}`;
}

/** Where a rival is in the league, against you. */
function standing(s, id) {
  const rows = leagueTable(s, leagueOf(s)), at = rows.findIndex((r) => r.id === id), gap = rows[at].points - (s.points[YOU] ?? 0);
  return `${ordinal(at + 1)} in the league, ${gap ? `${Math.abs(gap)} points ${gap > 0 ? 'ahead of' : 'behind'} you` : 'level with you'}`;
}

const feeGone = (c, event) => { const cost = dnsCost(c, event); return event.duel ? `your ${credits(cost)} stays with ${racerDef(event.duel).name}` : cost ? `no points, and you lose the ${credits(cost)} fee` : isOpen(event) ? 'you can\'t go back in' : 'no points, and you can\'t go back in'; };

/** An event in the middle of a sentence. */
const the = (event) => (event.duel ? 'the showdown' : event.invite || event.open ? shortName(event) : `the ${shortName(event)}`);

/** It clashes with one you signed up for: that comes before you choose. */
const clashHtml = (c, event, other) => `<div class="cal-clash"><b>Clashes with ${escapeHtml(the(other))}.</b> ${canSign(c.season, event)
  ? `You're signed up for that. ${isLate(c.season, other) ? `${event.duel ? 'Taking this on' : 'Swapping'} now is a DNS there: ${feeGone(c, other)}.` : 'You can still swap for free.'}` : 'You are in the middle of that.'}</div>`;

/** One you signed up for: until when you can change your mind. */
const ownNote = (c, event) => (!event.in ? '' : `<p class="even">${c.season.run && event === nextEvent(c.season) ? 'You are in the middle of it.' : isLate(c.season, event) ? `You're signed up. Pulling out now is a DNS: ${feeGone(c, event)}.` : 'You\'re signed up. You can still pull out for free.'}${!c.season.run && fixCost(c) ? ` Fixing everything on your frame costs ${credits(fixCost(c))}.` : ''}</p>`);

/** Can you go straight into it? Not with a frame that can't enter, with spares you could pack for a championship, or in the middle of one: the next race's page sees to those. */
function isReady(c, event) {
  return !c.season.run && !missingSlots(c).length && !entryFaults(garageSpec(c), eventEntry(c.season, event)).length && !(isSeries(event) && spareItems(c).length);
}
const goLabel = (c, event) => (isReady(c, event) ? 'Race it' : 'Get ready to race');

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
    <button data-do="calyes">${goLabel(c, event)}</button><button data-do="calno">Not yet</button></div>`;
}

function askHtml(c, event, other) {
  if (view.ask === 'go') return goHtml(c, event);
  const lost = view.ask === 'swap' ? other : event;
  return `<div class="cal-ask"><p>${view.ask === 'swap' ? (event.duel ? 'Take it on' : 'Swap') : 'Pull out'} now and ${escapeHtml(the(lost))} is a DNS: ${feeGone(c, lost)}.</p>
    <button data-do="calyes">${view.ask === 'swap' ? event.duel ? `Take the showdown, for ${credits(event.stake)}` : `Race at ${escapeHtml(shortName(event))} instead` : 'Pull out'}</button><button data-do="calno">Keep ${escapeHtml(the(lost))}</button></div>`;
}

/* ---------- The page ---------- */

/** Opens it on the showdown that waits for an answer, the event that is next, or on this one. */
export function openCalendar(c, event = openDuel(c.season) ?? nextEvent(c.season)) {
  Object.assign(view, { event, month: monthOf(event.day), year: false, ask: null });
}

/** What Cross and Square do with the lit event. */
function acts(c) {
  const s = c.season, { event } = view;
  if (view.year) return [{ do: 'calopen', id: String(view.month), label: `Open ${MONTHS[view.month].name}` }];
  if (!event || s.calendar.indexOf(event) < s.at) return [];
  if (event.duel && canSign(s, event)) return [{ do: 'calsign', label: `Take it on for ${credits(event.stake)}` }, { do: 'calrefuse', label: 'Turn it down' }];
  if (canSign(s, event)) return [{ do: 'calsign', label: clash(s, event) ? 'Swap to this one' : 'Sign up' }];
  if (!event.in) return [];
  // In the middle of one there is nothing else to go to.
  if (s.run) return event === nextEvent(s) ? [{ do: 'page', id: 'next', label: 'To the race' }] : [null, { do: 'calleave', label: 'Pull out' }];
  return [{ do: 'calgo', label: goLabel(c, event) }, { do: 'calleave', label: 'Pull out' }];
}

export function calendarPage(c, tabs) {
  const s = c.season;
  if (view.event && !s.calendar.includes(view.event)) openCalendar(c);       // another season, or the career was loaded again
  const [main, second] = acts(c);
  const foot = view.ask ? `<span class="hint">${sign('main')}Choose</span>${button({ do: 'calno', label: 'Back' }, 'back')}`
    : `${main ? button(main, 'main') : ''}${second ? button(second, 'second') : ''}${button({ do: 'calyear', label: view.year ? 'Back to the month' : 'Full year' }, 'numbers')}${button(view.year ? { do: 'calyear', label: 'Back' } : { do: 'close', label: 'Close' }, 'back')}`;
  return `<div class="cal-page"><div class="list-top"><h1>Season ${s.n}</h1><i class="sign pad-only">L1</i>${row(...tabs)}<i class="sign pad-only">R1</i><b class="purse">${credits(c.credits)}</b></div>
    <div class="cal-body"><div class="cal-main">${view.year ? yearHtml(s) : `${stripHtml(s)}${monthHtml(s)}`}</div><div class="cal-side">${view.year ? monthList(s) : eventHtml(c)}</div></div>
    <div class="list-foot">${foot}</div></div>`;
}

export const isCalendar = (panel) => !!panel.querySelector('.cal-page');

/** After it is drawn: the highlight is on the lit event, the lit month, or the answer that costs nothing. */
export function settleCalendar(panel) {
  /** @type {any} */ (panel.querySelector('.cal-ask [data-do="calno"]') ?? panel.querySelector('.cal-year .on') ?? panel.querySelector('.cal-event.on') ?? panel.querySelector('.cal-strip .on'))?.focus({ preventScroll: true });
  panel.querySelector('.cal-ask')?.scrollIntoView({ block: 'nearest' });
}

/* ---------- Getting about in it ---------- */

function light(s, event) {
  if (!event) return;
  // One that runs over the end of a month stays on the page that is open.
  if (!inMonth(event, view.month)) view.month = monthOf(event.day);
  Object.assign(view, { event, ask: null });
}
function toMonth(s, m) {
  view.month = Math.max(0, Math.min(11, m));
  const here = s.calendar.filter((e) => inMonth(e, view.month));
  Object.assign(view, { event: here.find((e) => s.calendar.indexOf(e) >= s.at) ?? here[0] ?? null, ask: null });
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
  if (turn) toMonth(s, view.month + turn);
  else if (view.year) toMonth(s, view.month + across + 4 * down);
  else if (across) along(s, across);
  else upOrDown(s, down);
  return 'draw';
}

/** Off to an event: { ok, text, go }, where go is whether it is ready to be raced or needs the next race's page. */
const go = (c, event) => ({ ...goToEvent(c, event), go: isReady(c, event) ? 'race' : 'page' });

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
  calyear: () => { view.year = !view.year; view.ask = null; },
  calsign: (c) => {
    const other = clash(c.season, view.event);
    if (other && !stakeTrouble(c, view.event) && isLate(c.season, other)) { view.ask = 'swap'; return null; }
    return joinEvent(c, view.event);
  },
  // Straight to the race, or to the page that gets you ready for it. Asks first if anything goes by.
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
  calno: () => { view.ask = null; },
  calyes: (c) => {
    const { ask, event } = view;
    view.ask = null;
    return ask === 'go' ? go(c, event) : ask === 'swap' ? joinEvent(c, event) : leaveEvent(c, event);
  },
};
