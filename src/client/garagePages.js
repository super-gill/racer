/**
 * The hangar's own pages, as lists (listPage.js): every place there is to go, your frame part by part, the pit crew, the
 * test tracks and the workbench. The rules are in shared/career.js, garage.js and crew.js. hangar.js shows them in its panel
 * and does what their buttons say.
 */
import { SLOTS, PARTS, TRIMS, describeStats, partStats, startCondition } from '../shared/parts.js';
import { withShape } from '../shared/shapes.js';
import { garageSpec, specWith, fittedItem, isFreePart, itemStats, repairCost, replacementPrice, replacementPart, fixCost, itemTitle, sellPrice, setCond, condWords } from '../shared/garage.js';
import { canRace, missingSlots, canFit, budget, sparesHere, homeCost, visitCost, LOANER_SPEC } from '../shared/career.js';
import { CREWS, crewDef } from '../shared/crew.js';
import { billsPaid, isSealed } from '../shared/deals.js';
import { BRANDS } from '../shared/brands.js';
import { onRoad } from '../shared/season.js';
import { podRating, compareBuilds } from '../shared/podBuild.js';
import { TRACKS, trackDef, trackTags, isSprint } from '../shared/tracks.js';
import { SPEC_SCHEMA, clone } from '../shared/podPresets.js';
import { isBodySlot } from '../shared/legends.js';
import { modelOf } from '../shared/roadMachines.js';
import { ENGINE_BENCH } from '../shared/engineBuild.js';
import { formatTime } from '../shared/utils.js';
import { listPage } from './listPage.js';
import { partPicture, podPicture } from './partPictures.js';
import { trackPicture } from './trackMap.js';
import { credits, slotName, changeFrom, changeFacts } from './partCards.js';
import { escapeHtml } from './dom.js';

/** @typedef {import('./listPage.js').Item} Item
 *  @typedef {import('./listPage.js').Fact} Fact */

export const percent = (v) => `${Math.round(v * 100)}%`;
/** What every page here has in common. */
const common = (career) => ({ look: 'site-hangar', purse: credits(career.credits), empty: '' });
const texts = (rows) => rows.map((r) => r.text ?? r).join(', ');

/* ---------- Your frame, in a line ---------- */

export const fixLabel = (career, cost) => (budget(career) >= cost ? `Fix everything · ${credits(cost)}` : `Fix what you can · ${credits(cost)} for all`);

/** What the pod would rate with every fitted part repaired: "Rating 455 to 500". Empty slots aside. */
export function fixedRating(career) {
  const spec = garageSpec(career), was = podRating(spec), is = podRating({ ...spec, cond: {} });
  return missingSlots(career).length || was === is ? '' : `Rating ${was} to ${is}`;
}

/** One line on the garage pod: its condition on the grid, or what is missing. */
export function podSummary(career) {
  const missing = missingSlots(career);
  if (missing.length) return `Your frame can't race: no ${missing.map((slot) => slotName(slot).toLowerCase()).join(', ')}.`;
  const { engine, cockpit } = startCondition(garageSpec(career));
  return `Your frame: rating ${podRating(garageSpec(career))}, engines ${percent(engine)}, cockpit ${percent(cockpit)}.`;
}

/** The line that mends your whole frame, while it needs it. @returns {Item[]} */
export function fixItem(career) {
  const cost = fixCost(career), spec = garageSpec(career);
  if (!cost) return [];
  const worn = SLOTS.map(([slot, label]) => ({ label, item: fittedItem(career, slot) })).filter(({ item }) => item && repairCost(item)).sort((a, b) => a.item.cond - b.item.cond);
  return [{ id: 'fix', name: 'Fix everything', note: fixedRating(career), side: credits(cost), poor: !budget(career), acts: [{ do: 'fix', label: fixLabel(career, cost), off: !budget(career) }], why: budget(career) ? '' : 'You have no money for repairs.',
    details: () => ({ picture: podPicture(spec), says: podSummary(career), facts: [['Most worn', worn.slice(0, 3).map(({ label, item }) => `${label} ${percent(item.cond)}`).join(', ')]] }) }];
}

/** The line that picks what you fly: your own, or the loaner. kind: 'season' or 'test'. half: does its owner take half the prize? @returns {Item} */
export function flyItem(career, pod, ready, { half = false, points = false } = {}) {
  const loaner = pod === 'loaner';
  return { id: 'fly', name: 'Fly', value: loaner ? 'The loaner' : 'Your frame', ...(ready ? { acts: [{ do: 'pod', id: loaner ? 'garage' : 'loaner', label: loaner ? 'Fly your frame' : 'Fly the loaner' }] } : { note: 'Yours can\'t enter as it is' }),
    details: () => (loaner ? { picture: podPicture(LOANER_SPEC), name: 'The loaner', says: `The scrap dealer's frame. Its damage is free${half ? ', but he keeps half the prize' : ''}.${points ? ' Ranking points count in full.' : ''}`, facts: [['Frame rating', String(podRating(LOANER_SPEC))]] }
      : { picture: podPicture(garageSpec(career)), name: career.pod.name, says: podSummary(career) }) };
}

/* ---------- Every place ---------- */

/** Every place, for getting there without the walk. places: [kind, name, what it is for, where to look in the room], as they are now. */
export function goToPage(career, places) {
  const rating = podRating(garageSpec(career)), cost = fixCost(career);
  const frame = /** @type {Item} */ ({ id: 'slot', name: 'Your frame', note: `Rating ${rating}. Repair it, and change its parts`, side: cost ? `Fix ${credits(cost)}` : '', view: 'pod', goes: true, acts: [{ do: 'slot', id: '', label: 'Go there' }, cost ? { do: 'fix', label: fixLabel(career, cost), off: !budget(career) } : null],
    details: () => ({ name: career.pod.name, says: podSummary(career) }) });
  const items = places.map(([kind, name, note]) => /** @type {Item} */ ({ id: kind, name, note, view: kind, goes: true, acts: [{ do: 'open', id: kind, label: 'Go there' }], details: () => ({ says: note }) }));
  const at = items.findIndex(({ id }) => id === 'board') + 1;
  return listPage({ ...common(career), key: 'goto', title: 'Go to', room: true, items: [...items.slice(0, at), frame, ...items.slice(at)] });
}

/* ---------- Your frame, part by part ---------- */

/** A part as it would be with its repairs done. */
export function repaired(item) {
  const out = clone(item);
  setCond(out, 1);
  return out;
}

/** What repairing a fitted part gives back: how the pod drives, and the Condition it starts a race with. @returns {Fact[]} */
function repairFacts(career, item, all) {
  const now = garageSpec(career), after = specWith(career, item.slot, repaired(item));
  const change = compareBuilds(now, after), a = startCondition(now), b = startCondition(after);
  for (const zone of ['engine', 'cockpit']) if (b[zone] - a[zone] > 0.004) change.better.push({ text: `${zone === 'engine' ? 'engines start' : 'cockpit starts'} at ${percent(b[zone])}, not ${percent(a[zone])}` });
  return changeFacts(change, all);
}

/** What a part is like by itself, against stock. @returns {Fact[]} */
function partFacts({ gains, costs }) {
  return [...(gains.length ? [/** @type {Fact} */ (['Good at', texts(gains), 'gain'])] : []), ...(costs.length ? [/** @type {Fact} */ (['Bad at', texts(costs), 'cost'])] : [])];
}

/** What is in a slot and the condition it is in. */
export function slotNote(career, slot) {
  const item = fittedItem(career, slot);
  return item ? `${itemTitle(item)} ${percent(item.cond)}` : career.fitted[slot] === 'none' ? 'None' : 'Empty';
}

/** Why a slot's part stays on, if it does. */
const stays = (career, slot) => (isBodySlot(career.pod.body, slot) ? `This is part of ${career.pod.name}, and stays on it.`
  : isSealed(career, slot) ? `This is ${BRANDS[career.deal.maker].name}'s own ${career.pod.works ? 'frame' : 'engine'}. It is sealed, and stays as it is while you fly for them.` : '');

/** What is on the frame in one slot. more: on the page of every part, where its line leads to the slot's own page. @returns {Item} */
function fittedLine(career, slot, more = false) {
  const item = fittedItem(career, slot), open = more ? { do: 'slot', id: slot, label: 'Change it' } : null, id = more ? slot : 'on';
  if (!item) {
    if (career.fitted[slot] === 'none') return { id, name: more ? slotName(slot) : 'None', note: more ? 'None' : 'On the frame', acts: open ? [open] : [], details: () => ({ name: `No ${slotName(slot).toLowerCase()}`, facts: partFacts(describeStats(partStats(slot, PARTS[slot].none))) }) };
    const price = replacementPrice(career, slot), part = replacementPart(career, slot), off = price > budget(career);
    const act = { do: 'replace', id: slot, label: `Reconditioned ${PARTS[slot][part].name} · ${credits(price)}`, off };
    return { id, name: more ? slotName(slot) : 'Empty', note: 'Empty: the frame can\'t race without one', side: credits(price), poor: off, acts: open ? [open, act] : [act], why: off && !open ? `You are ${credits(price - budget(career))} short.` : '',
      details: () => ({ picture: partPicture(slot, part), name: `No ${slotName(slot).toLowerCase()}`, says: 'Scrapped in the crash. A reconditioned one gets you going again.' }) };
  }
  const cost = repairCost(item), title = itemTitle(item), repair = cost ? { do: 'repair', id: item.id, label: `Repair · ${credits(cost)}`, off: !budget(career) } : null, stuck = stays(career, slot);
  return { id, name: more ? slotName(slot) : title, note: more ? title : 'On the frame', picture: partPicture(slot, item.part), side: percent(item.cond), ...(cost ? { preview: `repair:${slot}` } : {}), acts: open ? [open, repair] : [repair],
    details: (all) => ({ picture: partPicture(slot, item.part), name: title, says: item.build ? '' : PARTS[slot][item.part].blurb,
      facts: [['Condition', condWords(item)], ...partFacts(describeStats(withShape(slot, item.part, itemStats(item)))), ...(cost ? repairFacts(career, item, all).map(([label, text, tone]) => /** @type {Fact} */ ([label === 'Frame rating' ? 'Repaired, rating' : 'Repaired', text, tone])) : [])], warn: stuck ? [stuck] : [] }) };
}

/** Everything that could go in a slot, or be done about it. @returns {Item[]} */
function slotItems(career, slot) {
  const road = onRoad(career.season), item = fittedItem(career, slot), group = `${road ? 'Packed' : 'On the rack'}`;
  const spares = sparesHere(career, slot).map((it) => { const change = changeFrom(career, it), off = !canFit(career, slot, it); return /** @type {Item} */ ({ id: it.id, name: itemTitle(it), note: condWords(it), group, picture: partPicture(slot, it.part), gain: change.rating[1] - change.rating[0], side: percent(it.cond),
    preview: `item:${it.id}`, acts: [{ do: 'fit', id: `${slot}:${it.id}`, label: 'Fit it', off }], why: off ? stays(career, slot) || 'It doesn\'t go on this frame.' : '', details: (all) => ({ picture: partPicture(slot, it.part), says: it.build ? '' : PARTS[slot][it.part].blurb, facts: changeFacts(change, all) }) }); });
  const off = !canFit(career, slot, 'none');
  const none = isFreePart(slot, 'none') && career.fitted[slot] !== 'none' ? [/** @type {Item} */ ({ id: 'none', name: 'None', note: 'Race without', group, preview: `none:${slot}`, acts: [{ do: 'fit', id: `${slot}:none`, label: 'Take it off', off }], why: off ? stays(career, slot) : '', details: (all) => ({ name: `No ${slotName(slot).toLowerCase()}`, facts: changeFacts(changeFrom(career, 'none', slot), all) }) })] : [];
  return [{ ...fittedLine(career, slot), group: 'On the frame' }, ...spares, ...none, ...waysOn(career, slot, item, road, spares.length)];
}

/** Where to go for another. @returns {Item[]} */
function waysOn(career, slot, item, road, spares) {
  const group = 'Another one', line = (id, action, arg, name, note, says) => /** @type {Item} */ ({ id, name, note, group, goes: true, acts: [{ do: action, id: arg, label: 'Go there' }], details: () => ({ says }) });
  if (road) return [{ id: 'road', name: 'You are on the road', note: spares ? 'You have what you packed' : 'Nothing packed for this slot', group, details: () => ({ says: 'On the road you have what you packed. The frame has to meet the entry rules with it. What you take off comes along.' }) }];
  if (slot === 'hull') {
    if (stays(career, slot)) return [];
    return [modelOf(item?.part) ? line('work', 'roadwork', '', 'From road to race', 'On the frames page', 'A road machine is its hull, so it can\'t be traded in. Its race bodywork, and everything else that makes a racer of it, is on the frames page.')
      : line('shop', 'shopfor', slot, 'Trade it in', 'Every hull for sale', `Its parts, paint and name move to the new hull. The old one takes ${credits(sellPrice(item))} off the price. To keep both, you need another frame and a bay for it.`)];
  }
  return [...(slot === 'engines' && item && !item.loan && ENGINE_BENCH.open ? [line('build', 'openup', item.id, 'Build your own', 'At the engine bench', 'Take it apart and build an engine of your own.')] : []),
    line('shop', 'shopfor', slot, 'Buy another', 'Every maker\'s, on the computer', 'New ones from every maker. The junk yard has used ones.')];
}

/** Your frame: all of it, or one slot with every spare that could go there. */
export function partsPage(career, slot) {
  return listPage({ ...common(career), key: `parts:${slot ?? ''}`, title: 'Your frame', numbers: true, tabs: ['slot', [['', 'All'], ...SLOTS.map(([id, label]) => [id, label.replace(' and reheat', '').replace('Fuel t', 'T')])], slot ?? ''],
    items: slot ? slotItems(career, slot) : [...fixItem(career), ...SLOTS.map(([id]) => fittedLine(career, id, true))] });
}

/* ---------- The crew ---------- */

/** Who works on your pod: the crew you have, and the others to hire. */
export function crewPage(career) {
  const mine = crewDef(career.crew), pays = billsPaid(career, 1, 0).crew ? [/** @type {Fact} */ (['Your maker', `${BRANDS[career.deal.maker].name} pays up to ${credits(billsPaid(career, 1e6, 0).crew)} of it`, 'gain'])] : [];
  return listPage({ ...common(career), key: 'crew', title: 'Pit crew', room: true, start: mine.id, items: CREWS.map((crew) => ({ id: crew.id, name: crew.name, note: crew.mends ? `Mends ${percent(crew.mends)} of the damage` : 'Mends nothing', view: 'crew', side: crew.wage ? `${credits(crew.wage)} a race` : 'Free',
    ...(crew === mine ? { mark: 'Yours' } : { acts: [{ do: 'hire', id: crew.id, label: crew.wage > mine.wage ? 'Hire them' : 'Go back to them' }] }),
    details: () => ({ says: crew.says, facts: [['Costs', crew.wage ? `${credits(crew.wage)} after each career race` : 'Nothing'], ...(crew.wage ? pays : []), crew.mends ? ['Mends', `${percent(crew.mends)} of each race's wear and damage, for nothing`, 'gain'] : ['Mends', 'Nothing'],
      ...(crew.pace > 1 ? [/** @type {Fact} */ (['Pit stops', `${percent(1 - 1 / crew.pace)} shorter`, 'gain'])] : [])] }) })) });
}

/* ---------- The test tracks ---------- */

/** Your home track first, and every other one to visit: test on it, or move there. pod: what you fly there. */
export function homePage(career, pod) {
  const ready = canRace(career);
  const track = (t) => {
    const isHome = t.id === career.home, visit = visitCost(career, t.id), rent = homeCost(t.id), times = career.times[t.id], short = visit - career.credits, off = short > 0;
    const base = isHome ? (rent ? `${credits(rent)} after each career race${billsPaid(career, 0, rent).home ? `, and ${BRANDS[career.deal.maker].name} pays it` : ''}` : 'Free') : rent ? `${credits(rent)} after each career race` : 'Free';
    return /** @type {Item} */ ({ id: t.id, name: t.name, note: trackTags(t), group: isHome ? 'Home' : 'Visit another', ...(isHome ? { mark: 'Home' } : {}), side: visit ? credits(visit) : 'Free', poor: off,
      acts: [{ do: 'test', id: t.id, label: visit ? `Test run · ${credits(visit)}` : 'Test run', off }, isHome ? null : { do: 'sethome', id: t.id, label: 'Make it home' }], why: off ? `You are ${credits(short)} short.` : '',
      details: () => ({ picture: trackPicture([t.id]), says: t.blurb, facts: [[`Best ${isSprint(t) ? 'run' : 'lap'}`, times ? formatTime(times.best) : 'Not set yet'],
        ...(times ? [/** @type {Fact} */ (['Latest', `${formatTime(times.last)}${times.last > times.best ? ` (+${(times.last - times.best).toFixed(2)} s)` : ', your best'}`])] : []),
        ['Test runs', visit ? `${credits(visit)} a visit, for as many as you like until you leave` : 'Free, with no damage to pay for'], ['Being based here', base]] }) });
  };
  const home = trackDef(career.home);
  return listPage({ ...common(career), key: 'home', title: 'Test tracks', numbers: true, items: [track(home), { ...flyItem(career, ready ? pod : 'loaner', ready), ...(ready ? {} : { note: 'Yours has an empty slot' }) }, ...fixItem(career), ...TRACKS.filter((t) => t !== home).map(track)] });
}

/* ---------- The workbench ---------- */

/** What a setting on the workbench is at, in words. */
export const benchValue = (path, v) => (typeof v !== 'number' || path === 'livery.number' ? String(v) : path.startsWith('trim.') ? `${v > 0 ? '+' : ''}${percent(v)}` : percent(v));
export const isColour = (path) => SPEC_SCHEMA.some(([, p, , type]) => p === path && type === 'color');

/** Trims, the thermostat and the paint: all free. The frame is in view beside them. */
export function workbenchPage(career) {
  const spec = garageSpec(career), own = !!career.pod.body;
  const items = SPEC_SCHEMA.filter(([group]) => !own || group === 'Cooler').map(([group, path, label, type, opts]) => {
    const [part, field] = path.split('.'), value = spec[part][field], trim = TRIMS.find(([k]) => `trim.${k}` === path);
    const control = type === 'select' ? `<select data-look="${path}" tabindex="-1">${opts.map((o) => `<option${o === value ? ' selected' : ''}>${o}</option>`).join('')}</select>`
      : `<input data-look="${path}" type="${type}" value="${escapeHtml(String(value))}" tabindex="-1"${type === 'color' ? '' : ` min="${opts[0]}" max="${opts[1]}" step="${opts[2] ?? 1}"`}>`;
    return /** @type {Item} */ ({ id: path, name: label, group, value: benchValue(path, value), ...(type === 'color' ? { swatch: value } : {}), view: 'pod',
      details: () => ({ control, says: trim ? `${trim[2][0].toUpperCase()}${trim[2].slice(1)}.` : own ? `${career.pod.name} keeps its own paint and trims. Only its cooler can be set.` : '' }) });
  });
  return listPage({ ...common(career), key: 'bench', title: 'Workbench', room: true, numbers: true, items });
}
