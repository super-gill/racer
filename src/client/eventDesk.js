/**
 * Everything you can do about an event of the season, as the lines under it on the calendar (calendarPage.js): sign up,
 * put right what keeps your frame out, pick what you fly, mend it, pack, see who you race, race, pull out. And how a
 * championship under way is going. The rules are in shared/career.js, season.js and entry.js, and hangar.js does what
 * the lines say, by their action, like any button in the hangar.
 *
 * @typedef {object} Line
 * @property {string} id
 * @property {string} name
 * @property {string} [note]    small, under the name
 * @property {string} [side]    at the end of the line
 * @property {boolean} [turns]  Left and Right do it too
 * @property {boolean} [off]    it can't be done now
 * @property {string} [tone]    'main' for what the event is there for, 'fix' for what is in the way
 * @property {[action: string, id?: string]} act
 */
import { PARTS, startCondition } from '../shared/parts.js';
import { garageSpec, spareItems, fixCost, itemTitle } from '../shared/garage.js';
import { LOANER_SPEC, missingSlots, dnsCost, cupPod, budget, tabLimit, sparesHere, packedItems, sparePod, spareReady, stakeTrouble } from '../shared/career.js';
import { table } from '../shared/tournament.js';
import { cupDef } from '../shared/cups.js';
import { YOU, LEAGUES, eventEntry, isOpen, isSeries, onRoad, rivals } from '../shared/season.js';
import { racerDef } from '../shared/racers.js';
import { entryFaults } from '../shared/entry.js';
import { podRating } from '../shared/podBuild.js';
import { isBodySlot } from '../shared/legends.js';
import { restorePrice } from '../shared/roadWork.js';
import { nextEvent, canSign, clash, isLate, NOTICE } from '../shared/calendar.js';
import { fixLabel, fixedRating } from './garagePages.js';
import { slotName, credits } from './partCards.js';
import { plain, shortName } from './eventWords.js';
import { ordinal } from './dom.js';

const percent = (v) => `${Math.round(v * 100)}%`;
const things = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`;

/* ---------- What is in the way ---------- */

/** What gets your own frame into an event it can't enter: [[action, id, label], ...], or null if it can. The same reasons as cupPod (career.js). */
function podTrouble(career, entry, wrecked) {
  const missing = missingSlots(career), spare = spareReady(career) ? [['usespare', '', `Race your spare from here on: ${sparePod(career).name}`]] : [];
  if (missing.length) return [...missing.map((slot) => ['slot', slot, `Fill the empty slot: ${slotName(slot)}`]), ...spare];
  const faults = entryFaults(garageSpec(career), entry);
  if (faults.length) return [...faults.flatMap((fault) => fixesFor(career, fault)), ...spare];
  if (wrecked && fixCost(career)) return [...(budget(career) ? [['fix', '', fixLabel(career, fixCost(career))]] : []), ...spare];
  return null;
}

/** The buttons for one rule your frame breaks (entryFaults): the part to take off or fit, or where to change it.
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

const isWrecked = (s, event) => !!s.run?.wrecked && event === nextEvent(s);
/** Why your frame can't enter an event, in a sentence each. None if it can. @returns {string[]} */
export function entryTrouble(career, event) {
  const missing = missingSlots(career);
  if (missing.length) return [`It has no ${missing.map((slot) => slotName(slot).toLowerCase()).join(', ')}.`];
  const faults = entryFaults(garageSpec(career), eventEntry(career.season, event)).map((f) => f.text);
  return faults.length || !isWrecked(career.season, event) || !fixCost(career) ? faults : ['It was destroyed, and has to be fully fixed first.'];
}

/** What you would fly in it: 'garage' or 'loaner'. picked: what you chose. */
export const flying = (career, event, picked) => cupPod(career, { picked, wrecked: isWrecked(career.season, event), entry: eventEntry(career.season, event) });

/** Would going straight to it leave you no chance to pack? What you take along can only be picked once it is next. */
export const needsPacking = (career, event) => isSeries(event) && event !== nextEvent(career.season) && spareItems(career).length > 0;

/* ---------- The lines ---------- */

/** @returns {Line} */
function raceLine(career, event, pod) {
  const s = career.season, { run } = s, series = isSeries(event), rounds = run ? run.t.tracks.length : 0;
  const race = run && rounds > 1 ? `Race ${run.t.round + 1} of ${rounds}` : event.in || run ? 'Race it' : 'Sign up and race it now', loaner = pod === 'loaner';
  const ahead = event.day > s.day && !run ? `${series ? 'The first race is on' : 'Takes you to'} ${plain(event.day)}` : '';
  return needsPacking(career, event) ? { id: 'go', name: 'Go to this one next', note: 'Then pack for it', act: ['calgo'], tone: 'main' }
    : { id: 'go', name: `${race}${loaner ? ', in the loaner' : ''}`, note: loaner ? event.duel ? 'Your own frame stays at home' : 'For half the prize' : ahead, act: ['calgo'], tone: event.in || run ? 'main' : '' };
}

/** What you fly: your own, or the scrap dealer's. @returns {Line} */
function flyLine(career, event, pod) {
  const { engine, cockpit } = startCondition(garageSpec(career)), loaner = pod === 'loaner';
  return { id: 'fly', name: loaner ? 'You fly: the loaner' : `You fly: ${career.pod.name}`, turns: true, act: ['pod', loaner ? 'garage' : 'loaner'],
    note: loaner ? `Rating ${podRating(LOANER_SPEC)}. Its damage is free${event.duel ? '' : ', but its owner keeps half the prize'}` : `Rating ${podRating(garageSpec(career))}, engines ${percent(engine)}, cockpit ${percent(cockpit)}` };
}

/** @returns {Line[]} */
function fixLine(career) {
  const cost = fixCost(career);
  return cost ? [{ id: 'fix', name: budget(career) >= cost ? 'Fix everything' : 'Fix what you can', note: budget(career) ? fixedRating(career) : 'You have no money for repairs', side: credits(cost), off: !budget(career), act: ['fix'] }] : [];
}

/** @returns {Line} */
function packLine(career) {
  const spare = career.parked.find((p) => p.id === career.season.pack.spare), going = [...packedItems(career).map(itemTitle), ...(spare ? [spare.name] : [])];
  return { id: 'pack', name: 'Pack for it', note: going.length ? going.join(', ') : 'There are no shops between its races', side: going.length ? things(going.length, 'thing') : 'Nothing yet', act: ['page', 'pack'] };
}

/** How the grid of the next event compares with your frame. */
function gridNote(career) {
  const rates = rivals(career.season).map((r) => podRating(r.spec));
  return `${things(rates.length, 'other')}, rated ${Math.min(...rates)} to ${Math.max(...rates)}. Yours is ${podRating(garageSpec(career))}`;
}

/** What pulling out comes to now. */
function outNote(career, event) {
  if (!isLate(career.season, event)) return event.signed < career.season.day ? `Free until ${plain(event.day - NOTICE)}` : 'Free today';
  const cost = dnsCost(career, event);
  return `Too late for free: a DNS${event.duel ? `, and ${credits(cost)} gone` : `${isOpen(event) ? '' : ', no points'}${cost ? `, and the ${credits(cost)} fee gone` : ''}`}`;
}

/**
 * What can be done about an event now, the first thing first. picked: what you chose to fly ('garage' or 'loaner').
 * @returns {Line[]}
 */
export function eventLines(career, event, picked) {
  const s = career.season, next = event === nextEvent(s), under = !!s.run && next, owed = career.prizes.owed[0];
  if (event.dns) return next ? [{ id: 'go', name: 'On to the next season', note: 'Nothing is left of this one', act: ['skipyes'], tone: 'main' }] : [];
  if (s.calendar.indexOf(event) < s.at) return [];
  const prize = /** @type {Line[]} */ (owed ? [{ id: 'prize', name: 'Pick your prize', note: `For winning the ${cupDef(owed).name}`, act: ['page', 'prize'] }] : []);
  const grid = /** @type {Line[]} */ (next && !event.duel ? [{ id: 'rivals', name: 'Who you race', note: gridNote(career), act: ['page', 'event'] }] : []);
  if (!event.in && !under) {
    if (!canSign(s, event)) return [...prize, ...grid];
    const free = !clash(s, event);
    if (event.duel) return [{ id: 'sign', name: `Take it on for ${credits(event.stake)}`, note: stakeTrouble(career, event) ?? '', act: ['calsign'], tone: 'main' }, { id: 'refuse', name: 'Turn it down', note: 'It costs nothing', act: ['calrefuse'] }, ...prize];
    return [{ id: 'sign', name: free ? 'Sign up' : 'Swap to this one', note: free ? 'It is free, and you can pull out again' : `Instead of ${shortName(/** @type {any} */ (clash(s, event)))}`, act: ['calsign'], tone: 'main' },
      ...(free && !entryTrouble(career, event).length ? [raceLine(career, event, flying(career, event, picked))] : []), ...prize, ...grid,
      ...(next ? [/** @type {Line} */ ({ id: 'skip', name: 'Let it go by', note: isOpen(event) ? 'You lose nothing' : 'No points from it', act: ['calskip'] })] : [])];
  }
  const own = flying(career, event, 'garage') === 'garage', pod = own ? picked : 'loaner', fixes = podTrouble(career, eventEntry(s, event), isWrecked(s, event)) ?? [];
  return [...fixes.map(([act, id, name], i) => /** @type {Line} */ ({ id: `fix:${i}`, name, note: 'To let your own frame in', act: [act, id], tone: 'fix' })),
    raceLine(career, event, pod), ...(own ? [flyLine(career, event, pod)] : []), ...(fixes.some(([act]) => act === 'fix') ? [] : fixLine(career)),
    ...(next && isSeries(event) && !s.run?.t.round ? [packLine(career)] : []), ...prize, ...grid,
    ...(under ? [] : [/** @type {Line} */ ({ id: 'leave', name: 'Pull out', note: outNote(career, event), act: ['calleave'] })])];
}

/* ---------- In words ---------- */

/** Between a championship's races: how it is going, and the money. @returns {[string, string][]} */
export function roadFacts(career) {
  const { t, purse, spared } = career.season.run, rows = table(t), at = rows.findIndex((e) => e.key === YOU), packed = packedItems(career), spare = sparePod(career);
  return [['Standing', `${ordinal(at + 1)} of ${rows.length}, ${things(rows[at].points, 'point')}`], ['Winnings', `${credits(purse)} so far, paid at the end`],
    ['Crew\'s tab', `${credits(career.tab)} of ${credits(tabLimit(career))}, for repairs once your money is gone`], ...(packed.length ? [/** @type {[string, string]} */ (['Packed', packed.map(itemTitle).join(', ')])] : []),
    ...(spare ? [/** @type {[string, string]} */ (['Spare frame', `${spare.name}, if this one is destroyed`])] : spared ? [/** @type {[string, string]} */ (['Spare frame', 'You are in it. The other one waits at home'])] : [])];
}

/** How your last season ended. */
export function lastSeason({ n, league, place, to, bonus }) {
  const moved = to > league ? `up to the ${LEAGUES[to].name}, with its tracks open to you for good` : to < league ? `down to the ${LEAGUES[to].name}. Your tracks stay open` : `another season in the ${LEAGUES[to].name}`;
  return `Season ${n}: ${ordinal(place)} in the ${LEAGUES[league].name}, and ${moved}.${bonus ? ` League champion: +${credits(bonus)}.` : ''}`;
}

/** Where a showdown's rival is in the league, against you. */
export function standing(rows, id, mine) {
  const at = rows.findIndex((r) => r.id === id), gap = rows[at].points - mine;
  return `${racerDef(id).name}, ${ordinal(at + 1)} in the league, ${gap ? `${Math.abs(gap)} points ${gap > 0 ? 'ahead of' : 'behind'} you` : 'level with you'}`;
}
