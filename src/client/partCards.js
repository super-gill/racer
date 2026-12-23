/**
 * How a part is written up in the hangar and the parts shops: its name, condition and roll, and what it would
 * change on your pod.
 */
import { SLOTS, PARTS, MAKERS, BASE_PARTS, rollQuality } from '../shared/parts.js';
import { garageSpec, specWith, condWords } from '../shared/garage.js';
import { compareBuilds } from '../shared/podBuild.js';
import { escapeHtml } from './dom.js';

export const slotName = (slot) => SLOTS.find(([k]) => k === slot)[1];
export const credits = (n) => `${n.toLocaleString('en-GB')} cr`;
export const condClass = (cond) => (cond < 0.35 ? 'bad' : cond < 0.75 ? 'worn' : 'fine');

/** A row of choices, the current one lit. The hangar's Left / Right keys pick along it. */
export const row = (name, options, current) => `<div class="menu-tabs setting-row">${options.map(([id, label, off]) =>
  `<button data-do="${name}" data-id="${id}"${id === current ? ' class="on"' : ''}${off ? ' disabled' : ''}>${escapeHtml(label)}</button>`).join('')}</div>`;

/** The pod rating a change would bring, then its gains and costs, in short lines.
 * @param {{ better: any[], worse: any[], rating?: number[] }} change */
export function changeLines({ better, worse, rating }, none = 'Drives the same.') {
  const line = (cls, mark, rows) => (rows.length ? `<div class="${cls}">${mark} ${rows.map((r) => escapeHtml(r.text ?? r)).join(', ')}</div>` : '');
  const [was, is] = rating ?? [0, 0];
  return (was === is ? '' : `<div class="rating ${is > was ? 'gain' : 'cost'}">Pod rating ${was} to ${is}</div>`)
    + (line('gain', '&#9650;', better) + line('cost', '&#9660;', worse) || `<div class="even">${none}</div>`);
}

/** A part's name, maker, condition and roll. */
export function partHead(item) {
  const part = PARTS[item.slot][item.part], roll = rollQuality(part, item.roll);
  return `<div class="part-name">${escapeHtml(part.name)} <span class="maker">${MAKERS[part.maker].short}</span></div>`
    + `<div class="cond ${condClass(item.cond)}">${escapeHtml(condWords(item))}${roll ? ` · rolled ${roll.word}` : ''}</div>`;
}

/** What a part (owned or for sale) would change if it went on the pod. An empty slot is compared with a new stock part. */
export function changeFrom(career, item, slot = item.slot) {
  const empty = career.fitted[slot] === null;
  return compareBuilds(empty ? specWith(career, slot, { part: BASE_PARTS[slot], cond: 1 }) : garageSpec(career), specWith(career, slot, item));
}
