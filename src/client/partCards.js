/**
 * How a part is written up in the hangar and the parts shops: its name, condition and roll, and what it would
 * change on your pod.
 */
import { SLOTS, PARTS, MAKERS, BASE_PARTS, rollQuality } from '../shared/parts.js';
import { garageSpec, specWith, condWords, itemTitle } from '../shared/garage.js';
import { PIECES, PIECE_KINDS } from '../shared/engineBuild.js';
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
  return (was === is ? '' : `<div class="rating ${is > was ? 'gain' : 'cost'}">Frame rating ${was} to ${is}</div>`)
    + (line('gain', '&#9650;', better) + line('cost', '&#9660;', worse) || `<div class="even">${none}</div>`);
}

/** A part's name, maker, condition and roll. For a built engine or a wreck, both its pieces. */
export function partHead(item) {
  const part = PARTS[item.slot][item.part], built = item.build, roll = built ? null : rollQuality(part, item.roll);
  const maker = built && built.burner.part !== built.turbine.part ? 'Built' : MAKERS[part.maker].short;
  return `<div class="part-name">${escapeHtml(`${item.wreck ? 'Wrecked ' : ''}${itemTitle(item)}`)} <span class="maker">${maker}</span></div>`
    + (built ? PIECE_KINDS.map((kind) => `<div class="cond ${condClass(built[kind].cond)}">${PIECES[kind].name}: ${escapeHtml(PARTS.engines[built[kind].part].name)}, ${Math.round(built[kind].cond * 100)}%</div>`).join('')
      : `<div class="cond ${condClass(item.cond)}">${escapeHtml(condWords(item))}${roll ? ` · rolled ${roll.word}` : ''}</div>`);
}

/** What a part (owned or for sale) would change if it went on the pod. An empty slot is compared with a new stock part. */
export function changeFrom(career, item, slot = item.slot) {
  const empty = career.fitted[slot] === null;
  return compareBuilds(empty ? specWith(career, slot, { part: BASE_PARTS[slot], cond: 1 }) : garageSpec(career), specWith(career, slot, item));
}

/**
 * What a part would do to your frame: its rating, and the best and worst of the rest, or all of it.
 * @param {ReturnType<typeof compareBuilds>} change @param {boolean} [all] @returns {import('./listPage.js').Fact[]}
 */
export function changeFacts({ better, worse, rating }, all = false) {
  const [was, is] = rating;
  const some = (rows) => rows.slice(0, all ? rows.length : 2).map((r) => r.text).join(', ');
  return [['Frame rating', was === is ? `${is}, the same` : `${was} to ${is}`, is > was ? 'gain' : is < was ? 'cost' : undefined],
    ...(better.length ? [/** @type {import('./listPage.js').Fact} */ (['Better', some(better), 'gain'])] : []), ...(worse.length ? [/** @type {import('./listPage.js').Fact} */ (['Worse', some(worse), 'cost'])] : [])];
}
