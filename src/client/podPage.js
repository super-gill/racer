/**
 * The pods page in the hangar, as lists (listPage.js): the pods you own and the bays they stand in, what can be done to a road machine, and the
 * legendary ones to race for. Pods for sale are on the computer (shopPages.js). The rules are in shared/podBays.js, roadWork.js, legends.js and career.js. hangar.js shows the page in its panel and
 * passes on the clicks (podActions), like the parts shops.
 */
import { allPods, viewOf, canSwitch, switchPod, freeBays, bayPrice, buyBay, sellPod, stripPod, podSellPrice, factorySpec, factoryOffer, buyFactory, wreckAd, buyWreck, hasLegend } from '../shared/podBays.js';
import { buyUsed } from '../shared/usedLot.js';
import { MODELS, STEPS, CLASSES, classOf, modelOf } from '../shared/roadMachines.js';
import { roadMachines, stepsFor, doStep, restore, restorePrice } from '../shared/roadWork.js';
import { LEGENDS, LEGEND_SLOTS, legendDef } from '../shared/legends.js';
import { garageSpec, fixCost } from '../shared/garage.js';
import { missingSlots, openChallenges, canRace, enterChallenge } from '../shared/career.js';
import { podRating, ratingAsNew } from '../shared/podBuild.js';
import { sanitizeSpec } from '../shared/podPresets.js';
import { trackDef, trackTags } from '../shared/tracks.js';
import { cupDef } from '../shared/cups.js';
import { BRANDS } from '../shared/brands.js';
import { bayQuestion, figures, overLimit, usedSpec, wreckSpec } from './machineCards.js';
import { listPage } from './listPage.js';
import { podPicture } from './partPictures.js';
import { credits, slotName } from './partCards.js';

/** @typedef {import('./listPage.js').Item} Item
 *  @typedef {import('./listPage.js').Fact} Fact */

const page = {
  tab: 'yours',                          // 'yours' | 'road' (from the road to a racer) | 'legends'
  /** @type {string | null} */
  machine: null,                         // the road machine open on that page
  /** @type {string | null} */
  sure: null,                            // 'rid:<id>', 'step:<id>:<step>' or 'bay': asked for, not yet confirmed
};

/** Opened again: your own pods, nothing half decided. */
export function openPods(tab = 'yours') { Object.assign(page, { tab, sure: null }); }

const GRAND = 'grand-championship';
const legendSpec = (id) => sanitizeSpec({ parts: LEGENDS[id].parts, body: id });

/** A pod to look at before you have it, as a spec, for the before and after bars: 'factory:<id>', 'used:<id>', 'wreck', 'legend:<id>', 'yours:<id>' or 'step:<id>:<step>' (yours with that step done). */
export function podSpec(career, what) {
  const [kind, id, step] = what.split(':');
  if (kind === 'step') return stepSpec(garageSpec(viewOf(career, id)), step);
  if (kind === 'yours') return garageSpec(viewOf(career, id));
  if (kind === 'legend') return legendSpec(id);
  if (kind === 'used') return usedSpec(career.lot.find((m) => m.id === id));
  if (kind === 'wreck') { const ad = wreckAd(career); return ad && wreckSpec(ad); }
  return factorySpec(factoryOffer(id));
}
/** A road machine with one more step done, or as it is. */
function stepSpec(spec, step) {
  const { hulls } = MODELS[modelOf(spec.parts.hull)];
  return sanitizeSpec({ ...spec, prep: [...(spec.prep ?? []), step], ...(STEPS[step].body ? { parts: { ...spec.parts, hull: hulls[1] }, cond: { ...spec.cond, hull: 1 } } : {}) });
}

/** The page that is open, for listPage.js to draw. */
export function podPage(career) {
  const mine = roadMachines(career), road = mine.includes(page.machine ?? '') ? page.machine : mine[0];
  const items = { yours: yourItems, road: () => (road ? roadItems(career, road) : []), legends: legendItems }[page.tab](career);
  return listPage({
    key: `pods:${page.tab}${page.tab === 'road' ? `:${road}` : ''}`, title: 'Frames', look: 'site-hangar', purse: credits(career.credits), items,
    tabs: ['podtab', [['yours', `Yours (${allPods(career).length})`], ['road', 'Road to race'], ['legends', 'Legendary']], page.tab],
    ...(page.tab === 'road' ? { kinds: ['roadpick', mine.map((id) => [id, viewOf(career, id).pod.name]), road] } : {}),
    empty: 'You have no road machine yet. The makers sell them, on the computer.', ...(question(career) ?? {}),
  });
}

/** Asked for, and not yet sure: what it would do, and the answer that changes nothing last. @returns {Pick<import('./listPage.js').ListPage, 'ask'> | null} */
function question(career) {
  if (!page.sure) return null;
  const [kind, id, step] = page.sure.split(':'), no = { do: 'podno', id: '', label: 'Keep it as it is' };
  if (kind === 'bay') return { ask: { text: bayQuestion(career), acts: [{ do: 'buybay', label: `Yes, clear it out · ${credits(bayPrice(career) ?? 0)}` }, no] } };
  if (kind === 'step') {
    const { price } = stepsFor(career, id).find((s) => s.id === step);
    return { ask: { text: 'There is no way back to the road after this: no more Sunday races for this machine. Go ahead?', acts: [{ do: 'step', id: `${id}:${step}`, label: `Yes, do it · ${credits(price)}` }, no] } };
  }
  return { ask: { text: `The ${viewOf(career, id).pod.name} would be gone, and its bay free. Sell it with everything on it, or strip it: its parts go on the rack, and only the hull is sold.`,
    acts: [{ do: 'sellpod', id, label: `Sell it · ${credits(podSellPrice(career, id))}` }, { do: 'strippod', id, label: 'Strip it for parts' }, no] } };
}

/* ---------- Your pods ---------- */

/** @returns {Item[]} */
function yourItems(career) {
  const why = canSwitch(career), price = bayPrice(career), free = freeBays(career);
  const mine = allPods(career).map((pod) => {
    const view = viewOf(career, pod.id), spec = garageSpec(view), missing = missingSlots(view), cost = fixCost(view), legend = legendDef(pod.body), picture = podPicture(spec);
    const kind = legend ? 'Legendary, never for sale' : pod.works ? `On loan from ${BRANDS[pod.works].name}` : '', road = modelOf(spec.parts.hull);
    const sort = road ? (CLASSES[classOf(spec)] ? `${CLASSES[classOf(spec)].name} class` : 'Part way from road to race') : '';
    return /** @type {Item} */ ({ id: pod.id, name: pod.name, note: [pod.active ? 'On the stands' : '', missing.length ? 'Can\'t race' : `Rates ${podRating(spec)}`, kind || sort].filter(Boolean).join(' · '), picture, mark: pod.active ? 'Flying' : '',
      ...(pod.active ? {} : { preview: `pod:yours:${pod.id}`, why: why ?? '' }),
      acts: [pod.active ? (road ? { do: 'podtab', id: 'road', label: 'Road to race' } : null) : { do: 'usepod', id: pod.id, label: 'Put it on the stands', off: !!why },
        pod.active || legend || pod.works ? null : { do: 'askrid', id: pod.id, label: 'Sell or strip it' }],
      details: () => ({ picture, says: pod.story || (pod.active ? 'The one you race and work on. The rest wait here with their own parts and paint.' : ''),
        facts: [...(kind || sort ? [/** @type {Fact} */ (['What it is', kind || sort])] : []), ...(pod.active ? [/** @type {Fact} */ (['Frame rating', `${podRating(spec)}, or ${ratingAsNew(spec)} as new`])] : figures(career, spec)),
          missing.length ? ['Can\'t race', `No ${missing.map((slot) => slotName(slot).toLowerCase()).join(', ')}`, 'cost'] : ['To mend', cost ? `Fixing everything: ${credits(cost)}` : 'Nothing: it is as good as new']], warn: overLimit(career, spec) }) });
  });
  return [...mine, { id: 'another', name: 'Buy another', note: 'New and used, on the computer', goes: true, acts: [{ do: 'podsale', label: 'To the computer' }], details: () => ({ says: 'You race one frame at a time, and any of yours can use what is on the rack. From the Territory Series up, one of them can come along to a championship as your spare.' }) },
    { id: 'bay', name: 'Clear out another bay', note: `You have ${career.bays}, ${free} free`, ...(price === null ? { mark: 'All cleared' } : { side: credits(price), poor: price > career.credits, acts: [{ do: 'askroom', label: `Clear it out · ${credits(price)}`, off: price > career.credits }], why: price > career.credits ? `You are ${credits(price - career.credits)} short.` : '' }),
      details: () => ({ says: `Every frame you buy needs a bay. Frames you win bring their own, and so do frames on loan.${price === null ? ' There is no room for more.' : ''}` }) }];
}

/* ---------- From the road to a racer ---------- */

/** One road machine and everything that can be done to it, in order. @returns {Item[]} */
function roadItems(career, id) {
  const view = viewOf(career, id), spec = garageSpec(view), model = MODELS[modelOf(spec.parts.hull)], sort = classOf(spec), back = restorePrice(career, id);
  const now = sort ? `${CLASSES[sort].name} class` : `Part way from road to ${CLASSES[model.races].name}`;
  const steps = stepsFor(career, id).map(({ id: key, step, price, done, why, undo }, i) => {
    const what = `${id}:${key}`, then = stepSpec(spec, key), gain = done ? 0 : ratingAsNew(then) - ratingAsNew(spec), short = price - career.credits, forGood = step.undo === undefined && back !== null;
    return /** @type {Item} */ ({ id: what, name: `${i + 1}. ${step.name}`, note: done ? (undo === null && step.undo === undefined ? 'Done, for good' : 'Done') : why ? 'Not yet' : forGood ? 'No way back after this one' : 'Ready when you are', group: `${view.pod.name}: ${now}`,
      ...(done ? { mark: 'Done' } : { gain, side: credits(price), poor: !!why || short > 0, why: why ? `${why}.` : short > 0 ? `You are ${credits(short)} short.` : '',
        ...(why ? {} : { preview: `pod:step:${what}` }), acts: [{ do: forGood ? 'askstep' : 'step', id: what, label: `Have it done · ${credits(price)}`, off: !!why || short > 0 }] }),
      details: () => ({ picture: podPicture(done ? spec : then), says: step.says, facts: done ? [] : [['Brings', step.gives, 'gain'], ['Gives up', step.takes, 'cost'], ...(gain ? [/** @type {Fact} */ (['Frame rating', `${ratingAsNew(spec)} to ${ratingAsNew(then)} as new`, gain > 0 ? 'gain' : 'cost'])] : [])] }) });
  });
  return [...steps, ...(back === null ? [] : [/** @type {Item} */ ({ id: `${id}:back`, name: 'Put it back as it was sold', note: 'Every step undone', side: credits(back), poor: back > career.credits, acts: [{ do: 'restore', id, label: `Put it back · ${credits(back)}`, off: back > career.credits }],
    details: () => ({ picture: podPicture(spec), says: 'Parts it came with that are on your rack go back on, and the rest are bought new.' }) })])];
}

/* ---------- Legendary ---------- */

/** @returns {Item[]} */
function legendItems(career) {
  const open = openChallenges(career), ready = canRace(career);
  return [...open, ...Object.keys(LEGENDS).filter((id) => !open.includes(id))].map((id) => {
    const { name, pilot, says, challenge, sort } = LEGENDS[id], mine = hasLegend(career, id), t = challenge && trackDef(challenge.track), spec = legendSpec(id), picture = podPicture(spec), short = challenge ? challenge.fee - career.credits : 0;
    return { id, name, note: `${sort === 'extreme' ? 'One trick' : 'Thoroughbred'} · flown by ${pilot}`, picture, preview: `pod:legend:${id}`, ...(mine ? { mark: 'Yours' } : challenge ? { side: credits(challenge.fee), poor: !ready || short > 0 } : {}),
      acts: mine || !challenge ? [] : [{ do: 'challenge', id, label: `Race for it · ${credits(challenge.fee)}`, off: !ready || short > 0 }],
      why: mine || !challenge ? '' : !ready ? 'The frame on your stands has empty slots. Fill them first.' : short > 0 ? `You are ${credits(short)} short.` : '',
      details: (all) => ({ picture, says, facts: [
        ...(mine ? [] : [/** @type {Fact} */ (challenge ? ['To win it', `Beat it at ${t.name} (${trackTags(t)}), just the two of you. The fee is for one try, and the damage is real`] : ['To win it', `Win the ${cupDef(GRAND).name}`])]),
        ...figures(career, spec), ...(all ? [/** @type {Fact} */ (['Yours to change', LEGEND_SLOTS.map((slot) => slotName(slot).toLowerCase()).join(', ')])] : [])], warn: mine ? overLimit(career, spec) : [] }) };
  });
}

/**
 * What each button does. Returns a result to save and announce ({ ok, text }), with challenge set when a race is on, 'page' if
 * another page is open now, or nothing if the page only needs drawing again.
 * @type {Record<string, (career: any, id: string) => any>}
 */
export const podActions = {
  podtab: (_, id) => { openPods(id); return 'page'; },
  usepod: (career, id) => switchPod(career, id),
  askroom: () => { page.sure = 'bay'; },
  buybay: (career) => { page.sure = null; return buyBay(career); },
  roadpick: (_, id) => { page.machine = id; page.sure = null; },
  askrid: (_, id) => { page.sure = `rid:${id}`; },
  podno: () => { page.sure = null; },
  sellpod: (career, id) => { page.sure = null; return sellPod(career, id); },
  strippod: (career, id) => { page.sure = null; return stripPod(career, id); },
  askstep: (_, id) => { page.sure = `step:${id}`; },
  step: (career, id) => { page.sure = null; const [pod, step] = id.split(':'); return doStep(career, pod, step); },
  restore: (career, id) => restore(career, id),
  buypod: (career, id) => buyFactory(career, id),
  buyused: (career, id) => buyUsed(career, id),
  buywreck: (career) => buyWreck(career),
  challenge: (career, id) => { const result = enterChallenge(career, id); return result.ok ? { ...result, challenge: id } : result; },
};
