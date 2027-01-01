/**
 * Whole machines for sale, as lines for the computer's lists (listPage.js, shopPages.js): new ones from the makers, the used
 * lot's and the junk yard's wreck. What they cost and who may buy them is in shared/podBays.js and usedLot.js; the buttons
 * are podPage.js's (podActions).
 */
import { allPods, bayPrice, factorySpec, formulaWait, freeBays } from '../shared/podBays.js';
import { lotMachine, racesLeft } from '../shared/usedLot.js';
import { CLASSES, MODELS } from '../shared/roadMachines.js';
import { hasModel } from '../shared/roadWork.js';
import { openedBy } from '../shared/specials.js';
import { roadSort, roomDef } from '../shared/showrooms.js';
import { garageSpec } from '../shared/garage.js';
import { SLOTS, PARTS } from '../shared/parts.js';
import { podRating, ratingAsNew, podStats, topSpeedKmh } from '../shared/podBuild.js';
import { sanitizeSpec } from '../shared/podPresets.js';
import { leagueEntry } from '../shared/season.js';
import { podPicture } from './partPictures.js';
import { credits, slotName } from './partCards.js';

/** @typedef {import('./listPage.js').Item} Item
 *  @typedef {import('./listPage.js').Fact} Fact */

/** A machine on the used lot, and what is left of the wreck, as specs. */
export const usedSpec = (entry) => sanitizeSpec(lotMachine(entry).spec);
export const wreckSpec = ({ spec, conds }) => sanitizeSpec({ ...spec, livery: { ...spec.livery, wear: 1 }, cond: Object.fromEntries(Object.entries(conds).map(([slot, c]) => [slot, c ?? 0.1])) });

/** A frame's rating as new and its top speed, next to those of the one on the stands. @returns {Fact[]} */
export function figures(career, spec) {
  const mine = garageSpec(career), kmh = (it) => topSpeedKmh(podStats(it, 1));
  return [['Frame rating', `${ratingAsNew(spec)} as new (the one you fly: ${ratingAsNew(mine)})`], ['Flat out', `${kmh(spec)} km/h (the one you fly: ${kmh(mine)})`]];
}

/** Said if your league won't let it in. */
export function overLimit(career, spec) {
  const { limit } = leagueEntry(career.season);
  return limit && ratingAsNew(spec) > limit ? [`Over your league's limit of ${limit}: for test runs and legendary races until you move up.`] : [];
}

/** Each part and the condition it is in, in one line. */
const partsList = (parts, conds) => SLOTS.filter(([slot]) => conds[slot]).map(([slot]) => `${PARTS[slot][parts[slot]].name} ${Math.round(conds[slot] * 100)}%`).join(', ');

/** Asked before a bay is paid for: its button comes up where the one that bought your last machine was. */
export const bayQuestion = (career) => `You have ${career.bays} bay${career.bays === 1 ? '' : 's'}, ${freeBays(career)} free. Clear out another for ${credits(bayPrice(career) ?? 0)}?`;

/**
 * What it takes to buy a machine: with every bay full the button clears out another one first.
 * @returns {Pick<Item, 'acts' | 'why' | 'side' | 'poor'>}
 */
function buying(career, action, id, price) {
  const short = price - career.credits, side = credits(price);
  if (!freeBays(career)) {
    const bay = bayPrice(career), yours = { do: 'open', id: 'pods', label: 'Your frames' };
    if (bay === null) return { side, poor: true, acts: [{ do: action, id, label: 'Buy it', off: true }, yours], why: 'Every bay is full, and there is no room for more: sell one of your frames first.' };
    return { side, poor: true, acts: [{ do: 'askbay', label: `Clear out another bay · ${credits(bay)}`, off: bay > career.credits }, yours], why: `You have no bay free, and a machine needs one. Clear one out for ${credits(bay)}, or sell one of your frames.` };
  }
  return { side, poor: short > 0, acts: [{ do: action, id, label: 'Buy it', off: short > 0 }], why: short > 0 ? `You are ${credits(short)} short.` : '' };
}

/** A new machine, from the list in showrooms.js. maker: say whose it is, where that isn't plain from the page. @returns {Item} */
export function newMachine(career, { offer, kind, room, price }, maker = false) {
  const twin = allPods(career).some((p) => p.name === offer.pod);          // you have one: ask before you pay for another (shopPages.js)
  const spec = factorySpec(offer), model = MODELS[offer.id], wait = kind === 'formula' ? formulaWait(career) : null;
  return { id: offer.id, name: offer.pod, note: [offer.team ?? (maker ? roomDef(room).name : ''), `Rates ${ratingAsNew(spec)}`].filter(Boolean).join(' · '), picture: podPicture(spec), preview: `pod:factory:${offer.id}`,
    ...buying(career, twin ? 'asktwin' : 'buypod', offer.id, price), ...(wait ? { poor: true, why: wait, acts: [{ do: 'buypod', id: offer.id, label: 'Buy it', off: true }] } : {}),
    details: () => ({ picture: podPicture(spec), says: `"${offer.says}"`,
      facts: [...(model ? [/** @type {Fact} */ (['What it is', `${roadSort(offer.id)}${hasModel(career, [offer.id]) ? '. You have one of these' : ''}`])] : []), ...figures(career, spec),
        ...(model ? /** @type {Fact[]} */ ([['Opens', openedBy(offer.id).map((e) => e.name).join(', '), 'gain'], ['Can become', `A racer for ${CLASSES[model.races].name}`]]) : [])],
      warn: overLimit(career, spec) }) };
}

/** The wreck in the junk yard. @returns {Item} */
export function wreckMachine(career, ad) {
  const picture = podPicture(wreckSpec(ad)), missing = ad.missing.map((slot) => slotName(slot).toLowerCase()).join(', ');
  return { id: 'wreck', name: `What is left of a ${ad.pod}`, note: 'A wreck, sold as it lies', picture, preview: 'pod:wreck', ...buying(career, 'buywreck', 'wreck', ad.price),
    details: () => ({ picture, says: `A new one comes with the yard's new ads, in ${career.shop.racesLeft} race${career.shop.racesLeft === 1 ? '' : 's'}.`,
      facts: [['Missing', missing, 'cost'], ['Still on it', partsList(ad.spec.parts, ad.conds)]] }) };
}

/** One machine on the used lot: what is wrong with it is there to read. @returns {Item} */
export function usedMachine(career, entry) {
  const { name, conds, story, seller, price, fix } = lotMachine(entry), spec = usedSpec(entry), n = racesLeft(career, entry), picture = podPicture(spec);
  return { id: entry.id, name, note: `${entry.from ? `${seller}'s last machine` : `Sold by ${seller}`} · rates ${podRating(spec)}`, picture, preview: `pod:used:${entry.id}`, ...buying(career, 'buyused', entry.id, price),
    details: (all) => ({ picture, says: story, warn: overLimit(career, spec), facts: [...figures(career, spec), ['As it stands', `Rates ${podRating(spec)}. Fixing everything: ${credits(fix)}`],
      ['Here for', `${n} more race${n === 1 ? '' : 's'}`], ...(all ? [/** @type {Fact} */ (['Its parts', partsList(spec.parts, conds)])] : [])] }) };
}
