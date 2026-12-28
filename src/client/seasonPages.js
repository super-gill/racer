/**
 * The season's pages, as lists (listPage.js): what an event's lines on the calendar lead to (your rivals, what to pack, a
 * prize to pick), the standings and the road cups. The calendar draws itself (calendarPage.js). The rules are in
 * shared/season.js, career.js and specials.js. hangar.js shows them in its panel and does what their buttons say.
 */
import { PARTS } from '../shared/parts.js';
import { garageSpec, spareItems, itemTitle, condWords } from '../shared/garage.js';
import { specialTrouble, packedItems, spareTrouble, PACK_MAX, SPARE_FROM, prizeChoices } from '../shared/career.js';
import { viewOf } from '../shared/podBays.js';
import { cupDef } from '../shared/cups.js';
import { YOU, LEAGUES, LEAGUE_SIZE, MOVERS, TITLES, cupPoints, EVENT_POINTS, leagueTable, leagueOf, ranking, standingOf, eventInfo, specialEntry, specialState, onRoad, outlook, rivals,
  titleOf, wonTitles, isContested } from '../shared/season.js';
import { entryChecks } from '../shared/entry.js';
import { podRating } from '../shared/podBuild.js';
import { trackDef } from '../shared/tracks.js';
import { roadMachines, hasModel } from '../shared/roadWork.js';
import { SPECIALS, keyTo } from '../shared/specials.js';
import { nextEvent } from '../shared/calendar.js';
import { racerName, shortName } from './eventWords.js';
import { listPage } from './listPage.js';
import { partPicture, podPicture } from './partPictures.js';
import { trackPicture } from './trackMap.js';
import { slotName, credits, changeFrom, changeFacts } from './partCards.js';
import { ordinal } from './dom.js';

/** @typedef {import('./listPage.js').Item} Item
 *  @typedef {import('./listPage.js').Fact} Fact
 *  @typedef {{ page: string }} View   the page open */

const races = (n, what = 'race') => `${n} ${what}${n === 1 ? '' : 's'}`;
/** Pages that the calendar's lines lead to, behind its tab. */
const BEHIND = ['event', 'prize', 'pack'];
/** What the standings are of: kinds on one page. */
const STANDINGS = [['league', 'League'], ['ranking', 'Ranking'], ['titles', 'Titles']];
const isStanding = (page) => STANDINGS.some(([id]) => id === page);

/** The season's pages, for the row along the top. @returns {[string, any[], string]} */
export const seasonTabs = (page) => ['page', [['calendar', 'Calendar'], ['league', 'Standings'], ['special', 'Road cups']], BEHIND.includes(page) ? 'calendar' : isStanding(page) ? 'league' : page];

/** The page that is open, for listPage.js to draw. @param {View} view */
export function seasonPage(career, view) {
  const s = career.season, { page } = view;
  const made = { event: rivalsPage, pack: packPage, prize: prizePage, league: leaguePage, ranking: rankingPage, titles: titlesPage, special: specialPage }[page](career, view);
  return listPage({ key: `season:${page}`, title: `Season ${s.n}${onRoad(s) ? ', on the road' : ''}`, look: 'site-hangar', purse: credits(career.credits), empty: '', tabs: seasonTabs(page),
    ...(isStanding(page) ? { kinds: /** @type {[string, any[], string]} */ (['table', STANDINGS, page]) } : {}), ...(BEHIND.includes(page) ? { back: { do: 'desk', label: 'Back to the event' } } : {}), ...made });
}

/* ---------- Behind the calendar ---------- */

/** Who you race in the event that is next. */
function rivalsPage(career) {
  const s = career.season, { special } = eventInfo(nextEvent(s));
  const grid = special ? rivals(s) : rivals(s).map((r) => ({ ...r, rank: standingOf(s, r.id).rank })).sort((a, b) => a.rank - b.rank);
  return { items: grid.map((r) => /** @type {Item} */ ({ id: `rival:${r.id ?? r.number}`, name: special ? r.name : racerName(r.id), note: special ? `${r.job}, ${r.pod}` : [`Ranked ${ordinal(r.rank)}`, titleOf(s, r.id)].filter(Boolean).join(' · '), group: `On your grid: ${shortName(nextEvent(s))}`, side: String(podRating(r.spec)),
    details: () => ({ picture: podPicture(r.spec), says: special ? r.job : titleOf(s, r.id) ?? '', facts: [['Frame rating', `${podRating(r.spec)} (yours: ${podRating(garageSpec(career))})`], ...(special ? [] : [/** @type {Fact} */ (['Ranked', `${ordinal(r.rank)} of ${ranking(s).length}`])])] }) })) };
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
    facts: [['Ranked', `${ordinal(rank)} of ${ranking(s).length}`], ['League', `${LEAGUES[league].name}, ${ordinal(standingOf(s, id).place)} of ${LEAGUE_SIZE}`], ['Points', String(points)], ...(id === YOU ? [outlookFact(s), /** @type {Fact} */ (['Points come from', 'Championships and trials. Open races and road cups score none'])] : [])] }) };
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
