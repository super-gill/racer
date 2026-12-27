/**
 * Whole machines for sale, written up as cards for the computer's pages (shopPages.js): new ones from the makers, the used
 * lot's and the junk yard's wreck. What they cost and who may buy them is in shared/podBays.js and usedLot.js; the buttons
 * are podPage.js's (podActions).
 */
import { bayPrice, factorySpec, formulaWait, freeBays } from '../shared/podBays.js';
import { lotMachine, racesLeft } from '../shared/usedLot.js';
import { CLASSES, MODELS } from '../shared/roadMachines.js';
import { hasModel } from '../shared/roadWork.js';
import { openedBy } from '../shared/specials.js';
import { roadSort, roomDef } from '../shared/showrooms.js';
import { SLOTS, PARTS } from '../shared/parts.js';
import { podRating, ratingAsNew, podStats, topSpeedKmh } from '../shared/podBuild.js';
import { sanitizeSpec } from '../shared/podPresets.js';
import { leagueEntry } from '../shared/season.js';
import { podPicture } from './partPictures.js';
import { credits, slotName } from './partCards.js';
import { escapeHtml } from './dom.js';

/** A machine on the used lot, and what is left of the wreck, as specs. */
export const usedSpec = (entry) => sanitizeSpec(lotMachine(entry).spec);
export const wreckSpec = ({ spec, conds }) => sanitizeSpec({ ...spec, livery: { ...spec.livery, wear: 1 }, cond: Object.fromEntries(Object.entries(conds).map(([slot, c]) => [slot, c ?? 0.1])) });

/** A pod's rating as new, its top speed, and whether your league lets it in. */
export function figures(career, spec) {
  const rating = ratingAsNew(spec), { limit } = leagueEntry(career.season);
  return `<div class="pays">Rates <b>${rating}</b> as new, <b>${topSpeedKmh(podStats(spec, 1))}</b> km/h flat out</div>${limit && rating > limit ? `<div class="cost">Over your league's limit of ${limit}: for test runs and legendary races until you move up.</div>` : ''}`;
}

/** Said over anything for sale while every bay is full, with the way out of it. */
export function bayNotice(career) {
  if (freeBays(career)) return '';
  const price = bayPrice(career);
  return `<div class="notice">You have no bay free, and a machine needs one. ${price === null ? 'There is no room for more: sell one of yours first.' : 'Clear one out here, or sell one of yours.'}
    <div class="buttons">${price === null ? '' : `<button data-do="buybay"${price > career.credits ? ' disabled' : ''}>Clear out another bay · ${credits(price)}</button>`}<button data-do="open" data-id="pods">Your frames</button></div></div>`;
}

const buy = (career, action, id, price) => `<div class="buttons"><button class="buy" data-do="${action}" data-id="${id}"${!freeBays(career) || price > career.credits ? ' disabled' : ''}>Buy it</button>${price > career.credits ? `<span class="sub"> ${credits(price - career.credits)} short</span>` : ''}</div>`;

/** A new machine, from the list in showrooms.js. maker: say whose it is, where that isn't plain from the page. */
export function newCard(career, { offer, kind, room, price }, maker = false) {
  const spec = factorySpec(offer), model = MODELS[offer.id], by = offer.team ?? (maker ? roomDef(room).name : '');
  return `<div class="card-part" data-preview="pod:factory:${offer.id}">${podPicture(spec)}<div class="price">${credits(price)}</div><div class="part-name">${escapeHtml(offer.pod)}</div>
    ${by ? `<div class="have">${escapeHtml(by)}</div>` : ''}${model ? `<div class="have">${escapeHtml(roadSort(offer.id))}</div>` : ''}
    <div class="blurb">"${escapeHtml(offer.says)}"</div>${figures(career, spec)}
    ${model ? `<div>Can be made into a racer for ${escapeHtml(CLASSES[model.races].name)}.</div><div class="gain">Opens: ${escapeHtml(openedBy(offer.id).map((e) => e.name).join(', '))}</div>${hasModel(career, [offer.id]) ? '<div class="have">You have one of these.</div>' : ''}` : ''}
    ${kind === 'formula' && formulaWait(career) ? '' : buy(career, 'buypod', offer.id, price)}</div>`;
}

/** The wreck in the junk yard. */
export function wreckCard(career, ad) {
  return `<div class="card-part" data-preview="pod:wreck">${podPicture(wreckSpec(ad))}<div class="price">${credits(ad.price)}</div><div class="part-name">What is left of a ${escapeHtml(ad.pod)}</div>
    <div class="cost">Missing: ${escapeHtml(ad.missing.map((slot) => slotName(slot).toLowerCase()).join(', '))}</div>
    <div>${SLOTS.filter(([slot]) => ad.conds[slot]).map(([slot]) => `${escapeHtml(PARTS[slot][ad.spec.parts[slot]].name)} ${Math.round(ad.conds[slot] * 100)}%`).join(', ')}</div>${buy(career, 'buywreck', 'wreck', ad.price)}</div>`;
}

/** One machine on the used lot: what is wrong with it is there to read. */
export function usedCard(career, entry) {
  const { name, conds, story, seller, price, fix } = lotMachine(entry), spec = usedSpec(entry), n = racesLeft(career, entry);
  return `<div class="card-part" data-preview="pod:used:${entry.id}">${podPicture(spec)}<div class="price">${credits(price)}</div><div class="part-name">${escapeHtml(name)}</div><div class="have">${entry.from ? `${escapeHtml(seller)}'s last machine` : `Sold by ${escapeHtml(seller)}`}</div>
    <div class="blurb">${escapeHtml(story)}</div>${figures(career, spec)}<div>Rates ${podRating(spec)} as it stands. Fixing everything: ${credits(fix)}.</div>
    <div>${SLOTS.filter(([slot]) => conds[slot]).map(([slot]) => `${escapeHtml(PARTS[slot][spec.parts[slot]].name)} ${Math.round(conds[slot] * 100)}%`).join(', ')}</div>
    <div class="sub">Here for ${n} more race${n === 1 ? '' : 's'}</div>${buy(career, 'buyused', entry.id, price)}</div>`;
}
