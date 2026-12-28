/**
 * The season's pages, as lists (listPage.js): the next race and what goes with it (your rivals, what to pack, a prize to
 * pick), the standings and the road cups. The calendar has a page of its own (calendarPage.js), between them. The rules are in
 * shared/season.js, career.js and specials.js. hangar.js shows them in its panel and does what their buttons say.
 */
import { PARTS } from '../shared/parts.js';
import { garageSpec, spareItems, fixCost, itemTitle, condWords } from '../shared/garage.js';
import { missingSlots, dnsCost, specialTrouble, cupPod, budget, tabLimit, sparesHere, packedItems, spareTrouble, sparePod, spareReady, PACK_MAX, SPARE_FROM, prizeChoices } from '../shared/career.js';
import { feePayer } from '../shared/deals.js';
import { viewOf } from '../shared/podBays.js';
import { table } from '../shared/tournament.js';
import { openDuel, openInvites } from '../shared/callouts.js';
import { cupDef } from '../shared/cups.js';
import { YOU, LEAGUES, LEAGUE_SIZE, MOVERS, TITLES, cupPoints, EVENT_POINTS, leagueTable, leagueOf, ranking, standingOf, eventInfo, eventEntry, eventPay, specialEntry, specialState, isSeries, entryFee, isOpen, onRoad, outlook, rivals,
  titleOf, wonTitles, isContested } from '../shared/season.js';
import { racerDef } from '../shared/racers.js';
import { entryChecks, entryFaults } from '../shared/entry.js';
import { podRating } from '../shared/podBuild.js';
import { trackDef, trackTags } from '../shared/tracks.js';
import { isBodySlot } from '../shared/legends.js';
import { roadMachines, hasModel, restorePrice } from '../shared/roadWork.js';
import { SPECIALS, keyTo } from '../shared/specials.js';
import { lastDay, nextAt, nextEvent, isLate } from '../shared/calendar.js';
import { shortName, calloutText, whenText, awayText } from './calendarPage.js';
import { flyItem, fixItem, fixLabel } from './garagePages.js';
import { listPage } from './listPage.js';
import { partPicture, podPicture } from './partPictures.js';
import { trackPicture } from './trackMap.js';
import { slotName, credits, changeFrom, changeFacts } from './partCards.js';
import { ordinal } from './dom.js';

/** @typedef {import('./listPage.js').Item} Item
 *  @typedef {import('./listPage.js').Fact} Fact
 *  @typedef {{ page: string, skipping: boolean, pod: string }} View   the page open, whether you asked to skip, and what you fly */

export const racerName = (id) => (id === YOU ? 'You' : racerDef(id).name);
const races = (n, what = 'race') => `${n} ${what}${n === 1 ? '' : 's'}`;
/** Pages that belong to the next race, behind its tab. */
const NEXT = ['event', 'prize', 'pack'];
/** What the standings are of: kinds on one page. */
const STANDINGS = [['league', 'League'], ['ranking', 'Ranking'], ['titles', 'Titles']];
const isStanding = (page) => STANDINGS.some(([id]) => id === page);

/** The season's pages, for the row along the top. @returns {[string, any[], string]} */
export const seasonTabs = (page) => ['page', [['next', 'Next race'], ['calendar', 'Calendar'], ['league', 'Standings'], ['special', 'Road cups']], NEXT.includes(page) ? 'next' : isStanding(page) ? 'league' : page];

/** The page that is open, for listPage.js to draw. @param {View} view */
export function seasonPage(career, view) {
  const s = career.season, { page } = view;
  const made = { next: nextPage, event: rivalsPage, pack: packPage, prize: prizePage, league: leaguePage, ranking: rankingPage, titles: titlesPage, special: specialPage }[page](career, view);
  return listPage({ key: `season:${page}`, title: `Season ${s.n}${onRoad(s) ? ', on the road' : ''}`, look: 'site-hangar', purse: credits(career.credits), empty: '', tabs: seasonTabs(page),
    ...(isStanding(page) ? { kinds: /** @type {[string, any[], string]} */ (['table', STANDINGS, page]) } : {}), ...(NEXT.includes(page) ? { back: { do: 'page', id: 'next', label: 'Back to the race' } } : {}), ...made });
}

/* ---------- The next race ---------- */

/**
 * What gets your own pod into a race it can't enter: { fixes: [[action, id, label], ...] }, or null if it can. The same reasons as cupPod (career.js).
 */
function podTrouble(career, entry, wrecked = false) {
  const missing = missingSlots(career), spare = spareReady(career) ? [['usespare', '', `Race your spare from here on: ${sparePod(career).name}`]] : [];
  if (missing.length) return { fixes: [...missing.map((slot) => ['slot', slot, `Fill the empty slot: ${slotName(slot)}`]), ...spare] };
  const faults = entryFaults(garageSpec(career), entry);
  if (faults.length) return { fixes: [...faults.flatMap((fault) => fixesFor(career, fault)), ...spare] };
  if (wrecked && fixCost(career)) return { fixes: [...(budget(career) ? [['fix', '', fixLabel(career, fixCost(career))]] : []), ...spare] };
  return null;
}

/** The buttons for one rule your pod breaks (entryFaults): the part to take off or fit, or where to change it.
 * @param {any} career @param {{ slots: string[], part?: string, road?: string }} fault */
function fixesFor(career, fault) {
  const { slots, part, road: short } = fault;
  const road = onRoad(career.season);
  if (short) return road ? [] : short === 'restore' && restorePrice(career, career.pod.id) !== null ? [['putback', '', `Put it back as it was sold · ${credits(restorePrice(career, career.pod.id))}`]]
    : short === 'model' ? [['open', 'pods', 'Race another of your frames']] : [['roadwork', '', 'See what the stewards want']];
  // A legendary or a works pod can't be changed to suit: the way in is another pod.
  if (career.pod.works || slots.some((slot) => isBodySlot(career.pod.body, slot)) || (!slots.length && career.parked.length)) return road ? [] : [['open', 'pods', 'Race another of your frames']];
  if (!slots.length) return [['slot', '', 'Change parts on your frame']];
  if (!part) return slots.map((slot) => ['slot', slot, `Change: ${slotName(slot)}`]);
  const [slot] = slots;
  if (part === 'none') return [['fit', `${slot}:none`, `Take the ${slotName(slot).toLowerCase()} off`]];
  const spare = sparesHere(career, slot).filter((it) => it.part === part).sort((a, b) => b.cond - a.cond)[0];
  return spare ? [['fit', `${slot}:${spare.id}`, `Fit your ${PARTS[slot][part].name}`]] : road ? [] : [['shopfor', slot, `Shop for a ${PARTS[slot][part].name}`]];
}

/** Whether your pod can enter, and what it breaks if not: a line for each rule. @returns {Fact[]} */
function entryFacts(career, entry, trouble, wrecked) {
  const checks = entryChecks(garageSpec(career), entry), missing = missingSlots(career);
  const lines = checks.map(({ ok, rule, yours }) => /** @type {Fact} */ ([ok ? 'Your frame' : 'To enter', `${rule}: ${yours}`, ok ? 'gain' : 'cost']));
  if (missing.length) lines.push(['To enter', `A part in every slot: yours has no ${missing.map((slot) => slotName(slot).toLowerCase()).join(', ')}`, 'cost']);
  else if (wrecked && fixCost(career)) lines.push(['To enter', 'Fully fixed: yours was destroyed in this championship', 'cost']);
  return [/** @type {Fact} */ (['Entry', trouble ? 'Your frame can\'t enter yet' : 'Your frame can enter', trouble ? 'cost' : 'gain']), ...lines];
}

/** What letting the next event go by comes to, on the button that does it. */
function skipText(career, event) {
  const s = career.season;
  if (isLate(s, event)) { const cost = dnsCost(career, event); return `Yes, a DNS: ${isOpen(event) ? 'you are out of it' : 'no points'}${cost ? `, and ${credits(cost)} lost` : ''}`; }
  return event.special ? 'Yes, enter it another time' : event.in && nextAt(s) > s.at ? 'Yes, pull out: it costs nothing' : `Yes, skip it: ${isOpen(event) ? 'nothing lost' : 'no points'}`;
}

/** What goes by before the next event that you haven't signed up for. @returns {string[]} */
function missedNotes(s, event) {
  if (s.run) return [];
  const before = s.calendar.slice(s.at, nextAt(s)).filter((e) => !e.dns && !e.duel && lastDay(e) < event.day), missed = before.filter((e) => !isOpen(e)), n = before.length - missed.length;
  return [...(missed.length ? [`These go by without you first: ${missed.map((e) => `${shortName(e)} (${whenText(s, e)}, ${eventInfo(e).points[0]} points)`).join(', ')}. You aren't signed up for them.`] : []),
    ...(n ? [`${races(n)} for money before it that you aren't signed up for: see the calendar.`] : [])];
}

/** What the next event costs to enter, until you have paid it. @returns {Fact[]} */
function feeFacts(career) {
  const s = career.season, fee = entryFee(s), payer = fee && !s.run && feePayer(career);
  return !fee || s.run ? [] : [['Entry fee', payer ? `Paid by ${payer}` : `${credits(fee)}${fee > career.credits ? '. What you can\'t pay now comes out of your winnings' : ''}`]];
}

/** The next race and everything that goes with it, a line each: into it first, or what stops your frame. */
function nextPage(career, view) {
  const s = career.season, event = nextEvent(s), { name, tracks, special } = eventInfo(event), round = s.run?.t.round ?? 0, entry = eventEntry(s), wrecked = !!s.run?.wrecked, open = isOpen(event);
  if (event.dns) return { items: [{ id: 'go', name: 'On to the next season', note: 'Nothing left this season', acts: [{ do: 'skipyes', label: 'On to the next season' }], details: () => ({ name: 'Nothing left this season', says: `You didn't turn up for the ${name}, and nothing comes after it.` }) }] };
  const ready = cupPod(career, { wrecked, entry }) === 'garage', pod = ready ? view.pod : 'loaner', trouble = podTrouble(career, entry, wrecked), at = tracks[round] ?? tracks[0];
  const race = tracks.length > 1 ? `Race ${round + 1} of ${tracks.length}` : 'Race', win = eventPay(s).win;
  const facts = () => /** @type {Fact[]} */ ([['When', `${whenText(s, event)}${s.run ? '' : `, ${awayText(s, event)}`}`],
    ...(tracks.length > 1 ? [['Tracks', tracks.map((id, i) => `${i + 1}. ${trackDef(id).name}${i < round ? ' (done)' : ''}`).join('  ')]] : []),
    event.duel ? ['Stakes', `You have put up ${credits(event.stake)}. The winner takes ${credits(2 * event.stake)}`] : ['Win it', `${credits(win)}${open ? ', no points' : tracks.length > 1 ? ' a race' : ''}`],
    ...feeFacts(career), ...entryFacts(career, entry, trouble, wrecked)]);
  const go = /** @type {Item} */ ({ id: 'go', name: race, note: `${name}${pod === 'loaner' ? ', in the loaner for half the prize' : ''}`, acts: [{ do: 'seasongo', label: pod === 'loaner' ? `${race}: loaner, half prize` : race }],
    details: () => ({ picture: trackPicture([at]), name, says: event.in || s.run ? '' : 'You haven\'t signed up for anything, so this is the first thing on. The calendar has the rest.', facts: facts(), warn: missedNotes(s, event) }) });
  const fixes = (trouble?.fixes ?? []).map(([act, id, text], i) => /** @type {Item} */ ({ id: `fix:${i}`, name: text, note: 'To let your frame in', acts: [{ do: act, id, label: text }], details: () => ({ picture: podPicture(garageSpec(career)), name: 'Your frame can\'t enter yet', facts: entryFacts(career, entry, trouble, wrecked) }) }));
  const owed = career.prizes.owed[0], packing = isSeries(event) && !round;
  return {
    numbers: true, ...(view.skipping ? { ask: { text: `Let the ${name} go by?`, acts: [{ do: 'skipyes', label: skipText(career, event) }, { do: 'skipno', label: 'Keep it' }] } } : {}),
    items: [...fixes, go, ...(owed ? [prizeLine(owed)] : []), ...calloutLines(s), { ...flyItem(career, pod, ready, { half: !event.duel, points: !open }) }, ...(trouble?.fixes.some(([act]) => act === 'fix') ? [] : fixItem(career)), ...(packing ? [packLine(career)] : []), ...(round ? [roadLine(career)] : []),
      { id: 'rivals', name: special || open ? 'Your rivals' : 'Rivals, points and prizes', note: `${races(rivals(s).length, 'other')} on the grid`, goes: true, acts: [{ do: 'page', id: 'event', label: 'See them' }], details: () => ({ picture: trackPicture([at]), name: trackDef(at).name, says: trackDef(at).blurb, facts: [['Track', trackTags(trackDef(at))]] }) },
      ...(round ? [] : [/** @type {Item} */ ({ id: 'skip', name: 'Skip this event', note: isLate(s, event) ? 'It would be a DNS' : isOpen(event) ? 'Nothing lost' : 'No points', acts: [{ do: 'skip', label: 'Skip it' }], details: () => ({ says: `The ${name} goes by without you.` }) })]),
      ...(s.at === 0 && !s.run && s.last ? [lastLine(s.last)] : [])],
  };
}

/** @returns {Item} */
const prizeLine = (owed) => ({ id: 'prize', name: 'A prize to pick', note: `For winning the ${cupDef(owed).name}`, goes: true, acts: [{ do: 'page', id: 'prize', label: 'Pick it' }], details: () => ({ says: `For winning the ${cupDef(owed).name}: ${cupDef(owed).first.text}.` }) });

/** A showdown that waits for your answer, and the invitations you haven't signed up for. @returns {Item[]} */
function calloutLines(s) {
  if (s.run) return [];
  return [openDuel(s), ...openInvites(s)].filter((e) => e && e !== nextEvent(s)).map((e) => ({ id: `call:${s.calendar.indexOf(e)}`, name: e.duel ? 'A showdown' : 'An invitation', note: e.duel ? `${racerName(e.duel)}, for ${credits(e.stake)}` : shortName(e), goes: true,
    acts: [{ do: 'callout', id: String(s.calendar.indexOf(e)), label: e.duel ? 'Answer' : 'See it' }], details: () => ({ says: `${calloutText(s, e)}.` }) }));
}

/** Between a championship's races: how it is going, and the money. @returns {Item} */
function roadLine(career) {
  const { t, purse, spared } = career.season.run, rows = table(t), at = rows.findIndex((e) => e.key === YOU), packed = packedItems(career), spare = sparePod(career);
  return { id: 'road', name: 'How it is going', note: `${ordinal(at + 1)} after ${t.round} of ${t.tracks.length}`, side: `${rows[at].points} points`, details: () => ({ facts: [['Standing', `${ordinal(at + 1)} of ${rows.length}, ${rows[at].points} points`], ['Winnings', `${credits(purse)} so far, paid at the end`],
    ['Crew\'s tab', `${credits(career.tab)} of ${credits(tabLimit(career))}. It pays for repairs once your own money has run out, and comes off your winnings`], ...(packed.length ? [/** @type {Fact} */ (['Packed', packed.map(itemTitle).join(', ')])] : []),
    ...(spare ? [/** @type {Fact} */ (['Spare frame', `${spare.name}, for when this one is destroyed`])] : spared ? [/** @type {Fact} */ (['Spare frame', 'You are in it. The other one waits until you are home'])] : [])] }) };
}

/** Before a championship: what you are taking, and the way to change it. @returns {Item} */
function packLine(career) {
  const s = career.season, packed = packedItems(career), pod = career.parked.find((p) => p.id === s.pack.spare), going = [...packed.map(itemTitle), ...(pod ? [`${pod.name} as your spare frame`] : [])];
  return { id: 'pack', name: 'Pack for it', note: going.length ? `${races(going.length, 'thing')} packed` : 'Nothing packed yet', goes: true, acts: [{ do: 'page', id: 'pack', label: 'Pack' }],
    details: () => ({ says: 'Between its races you can repair, but there are no shops. The prize money comes at the end.', facts: going.length ? [['Packed', going.join(', ')]] : [] }) };
}

/** How your last season ended. @returns {Item} */
function lastLine({ n, league, place, to, bonus }) {
  const moved = to > league ? `Up to the ${LEAGUES[to].name}, with its tracks open to you for good.` : to < league ? `Down to the ${LEAGUES[to].name}. Your tracks stay open.` : `Another season in the ${LEAGUES[to].name}.`;
  return { id: 'last', name: `Season ${n}`, note: `${ordinal(place)} in the ${LEAGUES[league].name}`, details: () => ({ says: moved, facts: bonus ? [['League champion', `+${credits(bonus)}`, 'gain']] : [] }) };
}

/** More on the next event: what it is worth and who you race. */
function rivalsPage(career) {
  const s = career.season, { name, blurb, cup, special, points, prize, title, tracks } = eventInfo(nextEvent(s)), { win } = eventPay(s);
  const grid = special ? rivals(s) : rivals(s).map((r) => ({ ...r, rank: standingOf(s, r.id).rank })).sort((a, b) => a.rank - b.rank);
  const worth = /** @type {Item} */ ({ id: 'worth', name: 'What it is worth', note: name, details: () => ({ picture: trackPicture(tracks), name, says: blurb, facts: [['Points', points.length ? `${points.join(', ')}, for 1st to ${ordinal(points.length)}` : 'None'], [tracks.length > 1 ? 'Win a race' : 'Win it', credits(win)],
    ...(prize ? [/** @type {Fact} */ (['At the end', `${prize.join(', ')} cr more for the top three`])] : []), ...(cup ? [/** @type {Fact} */ (['Title', `${title}, now ${racerName(s.holders[cup.id])}`])] : []),
    ...(cup && !career.prizes.given.includes(cup.id) ? [/** @type {Fact} */ (['First win', cup.first.text, 'gain'])] : [])] }) });
  return { items: [worth, ...grid.map((r) => /** @type {Item} */ ({ id: `rival:${r.id ?? r.number}`, name: special ? r.name : racerName(r.id), note: special ? `${r.job}, ${r.pod}` : [`Ranked ${ordinal(r.rank)}`, titleOf(s, r.id)].filter(Boolean).join(' · '), group: 'On your grid', side: String(podRating(r.spec)),
    details: () => ({ picture: podPicture(r.spec), says: special ? r.job : titleOf(s, r.id) ?? '', facts: [['Frame rating', `${podRating(r.spec)} (yours: ${podRating(garageSpec(career))})`], ...(special ? [] : [/** @type {Fact} */ (['Ranked', `${ordinal(r.rank)} of ${ranking(s).length}`])])] }) }))] };
}

/** What to take to the championship that is next: a few spare parts, and from the Territory Series up a spare pod. */
function packPage(career) {
  const s = career.season, packed = packedItems(career), spares = spareItems(career), full = packed.length >= PACK_MAX, allowed = leagueOf(s) >= SPARE_FROM, group = `Spare parts: ${packed.length} of ${PACK_MAX}`;
  const parts = spares.map((it) => { const on = packed.includes(it); return /** @type {Item} */ ({ id: it.id, name: itemTitle(it), note: `${slotName(it.slot)} · ${condWords(it).toLowerCase()}`, group, picture: partPicture(it.slot, it.part), mark: on ? 'Packed' : '', preview: `item:${it.id}`,
    acts: [{ do: 'pack', id: it.id, label: on ? 'Leave it at home' : 'Pack it', off: !on && full }], why: !on && full ? `There is only room for ${PACK_MAX} parts.` : '', details: (all) => ({ picture: partPicture(it.slot, it.part), facts: changeFacts(changeFrom(career, it), all) }) }); });
  const pods = !allowed ? [] : career.parked.map((p) => { const why = spareTrouble(career, p.id), on = !why && s.pack.spare === p.id, spec = garageSpec(viewOf(career, p.id)); return /** @type {Item} */ ({ id: `pod:${p.id}`, name: p.name, note: `Rates ${podRating(spec)} as it stands`, group: 'Spare frame', picture: podPicture(spec), mark: on ? 'Packed' : '',
    ...(why ? {} : { preview: `pod:yours:${p.id}` }), acts: [{ do: 'packpod', id: on ? '' : p.id, label: on ? 'Leave it at home' : 'Bring it as the spare', off: !!why }], why: why ?? '', details: () => ({ picture: podPicture(spec), says: 'If yours is destroyed, this one can race the rest of the championship. It has to meet the same entry rules.' }) }); });
  const note = (id, name, text, where) => /** @type {Item} */ ({ id, name, group: where, details: () => ({ says: text }) });
  return { items: [...(parts.length ? parts : [note('noparts', 'No spare parts', 'There is nothing on your rack. The junk yard sells parts, and so do the makers on the computer.', group)]),
    ...(pods.length ? pods : [note('nopods', allowed ? 'No other frame' : 'Not in this league', allowed ? 'If yours is destroyed, a second one can race the rest of the championship. You have no other frame: the computer sells them.' : `From the ${LEAGUES[SPARE_FROM].name} up you can bring a second frame of your own.`, 'Spare frame')])] };
}

/** The parts you can have as the prize you are owed, and what each would do for your pod. */
function prizePage(career) {
  const cup = cupDef(career.prizes.owed[0]);
  return { items: prizeChoices(cup.id).map(({ slot, part }) => { const change = changeFrom(career, { slot, part, cond: 1 }), id = `${slot}:${part}`; return /** @type {Item} */ ({ id, name: PARTS[slot][part].name, note: slotName(slot), group: `Pick one, for winning the ${cup.name}. It is new, and goes on the rack`, picture: partPicture(slot, part), gain: change.rating[1] - change.rating[0], preview: `prize:${id}`,
    acts: [{ do: 'prize', id, label: 'Take this one' }], details: (all) => ({ picture: partPicture(slot, part), says: PARTS[slot][part].blurb, facts: changeFacts(change, all) }) }); }) };
}

/* ---------- The standings ---------- */

/** Where you would go if the season ended now, and by how many points. @returns {Fact} */
function outlookFact(s) {
  const { move, clear, behind, begun } = outlook(s), league = leagueOf(s), top = league === LEAGUES.length - 1, by = (n) => races(n, 'point');
  if (!begun) return ['If it ended now', `Nobody has points yet. ${top ? 'First is champion of the world' : `The top ${MOVERS} go up`}${league ? `, the bottom ${MOVERS} go down` : ''}`];
  return move > 0 ? ['If it ended now', `Going up, ${by(clear)} clear of ${ordinal(MOVERS + 1)}`, 'gain'] : move < 0 ? ['If it ended now', `Going down, ${by(behind)} short of safety`, 'cost']
    : behind === null ? ['If it ended now', `Champion, ${by(clear)} clear`, 'gain'] : ['If it ended now', `${by(behind)} behind ${top ? 'the lead' : `${ordinal(MOVERS)} and going up`}${clear === null ? '' : `, ${by(clear)} clear of going down`}`];
}

/** One pilot in a table. @returns {Item} */
function pilotLine(s, { id, points }, place, group) {
  const title = titleOf(s, id), { league, rank } = standingOf(s, id);
  return { id, name: `${place}. ${racerName(id)}`, note: title ?? '', group, mark: '', side: String(points), details: () => ({ name: racerName(id), says: title ?? '',
    facts: [['Ranked', `${ordinal(rank)} of ${ranking(s).length}`], ['League', `${LEAGUES[league].name}, ${ordinal(standingOf(s, id).place)} of ${LEAGUE_SIZE}`], ['Points', String(points)], ...(id === YOU ? [outlookFact(s), /** @type {Fact} */ (['Points come from', 'Championships and trials. Open races score none'])] : [])] }) };
}

/** Your league, with who goes up and who goes down. */
function leaguePage(career) {
  const s = career.season, league = leagueOf(s), rows = leagueTable(s, league), top = league === LEAGUES.length - 1;
  const group = (i) => (i < MOVERS && !top ? `Going up to the ${LEAGUES[league + 1].name}` : league && i >= rows.length - MOVERS ? `Going down to the ${LEAGUES[league - 1].name}` : `Staying in the ${LEAGUES[league].name}`);
  return { start: YOU, items: rows.map((r, i) => pilotLine(s, r, i + 1, group(i))) };
}

/** Every pilot there is, league on league. */
function rankingPage(career) {
  const s = career.season, worth = LEAGUES.flatMap((l) => l.cups.map((id) => cupPoints(id)[0]));
  const about = /** @type {Item} */ ({ id: 'about', name: 'How it works', note: 'What scores, and how much', details: () => ({ says: `Points start again each season: a championship is worth ${Math.min(...worth)} to ${Math.max(...worth)} for the win, a trial ${EVENT_POINTS[0]}, an open race nothing.` }) });
  return { start: YOU, items: [about, ...ranking(s).map((r, i) => pilotLine(s, r, i + 1, LEAGUES[r.league].name))] };
}

/** Your titles, to go by one of them, and who holds the rest. */
function titlesPage(career) {
  const s = career.season, won = wonTitles(s), names = [...new Map(won.map((w) => [w.title, w.name]))], worn = s.worn ?? '';
  const mine = !won.length ? [/** @type {Item} */ ({ id: 'none', name: 'None yet', group: 'Yours', details: () => ({ says: 'Win a championship or a league and its title is yours to wear.' }) })]
    : [...names, ['', 'No title']].map(([key, name]) => /** @type {Item} */ ({ id: `mine:${key}`, name, note: won.filter((w) => w.title === key).map((w) => `Season ${w.season}`).join(', '), group: 'Yours', mark: key === worn ? 'You go by it' : '', acts: key === worn ? [] : [{ do: 'wear', id: key, label: key ? 'Go by this title' : 'Go without' }], details: () => ({ says: key ? 'It stands under your name in the tables.' : 'Just your name.' }) }));
  return { items: [...mine, ...LEAGUES.map((l, i) => TITLES.filter((t) => t.league === i).map((t) => /** @type {Item} */ ({ id: t.key, name: t.name, note: isContested(s, t.key) ? '' : 'Not raced for this season', group: l.name, side: racerName(s.holders[t.key]),
    details: () => ({ facts: [['Held by', racerName(s.holders[t.key])], ['League', l.name], ['This season', isContested(s, t.key) ? 'Raced for' : 'Not raced for']] }) }))).reverse().flat()] };
}

/* ---------- The road cups ---------- */

/** The events that road machines open (specials.js): what each lets in, what it pays, and the way in. */
function specialPage(career) {
  const s = career.season, none = !roadMachines(career).length;
  const line = (e) => {
    const { id, name, blurb, rule, limit, tracks, fee, win, prize } = e, yours = hasModel(career, e.opens), state = specialState(s, id), why = specialTrouble(career, id);
    const wrong = state === 'open' && yours ? entryChecks(garageSpec(career), specialEntry(id)).filter(({ ok }) => !ok) : [];
    return /** @type {Item} */ ({ id, name, note: yours ? rule.text : `For ${keyTo(e)}`, group: yours ? 'Your machines open these' : 'For other machines', side: credits(prize[0]), poor: !yours, mark: state === 'in' ? 'Signed up' : state === 'done' ? 'Raced' : '',
      acts: yours ? [{ do: 'joinspecial', id, label: 'Sign up', off: !!why }] : [{ do: 'podsale', label: 'See the showrooms' }], why: yours ? why ?? '' : none ? 'You have no road machine yet. The makers sell them, on the computer.' : why ?? '',
      details: () => ({ picture: trackPicture(tracks), says: blurb, facts: [['Lets in', `${rule.text}${limit ? ` Rating ${limit} or less.` : ''}`], ['Tracks', tracks.map((t) => trackDef(t).name).join(', ')], ['Each win', credits(win)], ['At the end', `${prize.join(', ')} cr for the top three. No ranking points`], ['Entry fee', fee ? credits(fee) : 'None'],
        ...(state === 'open' && yours ? [/** @type {Fact} */ (['Your frame', wrong.length ? `Can't enter yet. ${wrong.map(({ text }) => text).join(' ')}` : 'The one on your stands can enter', wrong.length ? 'cost' : 'gain'])] : []), ['When', 'Once a season, on the next weekend that is free']] }) });
  };
  return { items: [...SPECIALS.filter((e) => hasModel(career, e.opens)), ...SPECIALS.filter((e) => !hasModel(career, e.opens))].map(line) };
}
