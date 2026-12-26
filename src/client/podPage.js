/**
 * The pods page in the hangar: the pods you own and the bays they stand in, whole pods for sale, what can be done to a road
 * machine, and the legendary ones to race for. The rules are in shared/podBays.js, roadWork.js, legends.js and career.js. hangar.js shows the page in its panel and
 * passes on the clicks (podActions), like the parts shops.
 */
import { allPods, viewOf, canSwitch, switchPod, freeBays, bayPrice, buyBay, sellPod, stripPod, podSellPrice, FACTORY, ROAD_FRAMES, FORMULA_FRAMES, factoryPrice, factorySpec, factoryOffer, formulaWait, buyFactory, wreckAd, buyWreck, hasLegend } from '../shared/podBays.js';
import { lotMachine, buyUsed, racesLeft } from '../shared/usedLot.js';
import { MODELS, STEPS, CLASSES, classOf, modelOf } from '../shared/roadMachines.js';
import { roadMachines, stepsFor, doStep, restore, restorePrice } from '../shared/roadWork.js';
import { openedBy } from '../shared/specials.js';
import { LEGENDS, LEGEND_SLOTS, legendDef } from '../shared/legends.js';
import { SLOTS, PARTS, MAKERS } from '../shared/parts.js';
import { SHOPS } from '../shared/shops.js';
import { garageSpec, fixCost } from '../shared/garage.js';
import { missingSlots, openChallenges, canRace, enterChallenge } from '../shared/career.js';
import { podRating, ratingAsNew, podStats, topSpeedKmh } from '../shared/podBuild.js';
import { sanitizeSpec } from '../shared/podPresets.js';
import { leagueEntry } from '../shared/season.js';
import { trackDef, trackTags } from '../shared/tracks.js';
import { cupDef } from '../shared/cups.js';
import { BRANDS } from '../shared/brands.js';
import { podPicture } from './partPictures.js';
import { credits, row, slotName } from './partCards.js';
import { escapeHtml } from './dom.js';

const page = {
  tab: 'yours',                          // 'yours' | 'sale' | 'road' (from the road to a racer) | 'legends'
  /** @type {string | null} */
  sure: null,                            // 'sell:<id>', 'strip:<id>' or 'step:<id>:<step>': asked for, not yet confirmed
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
const usedSpec = (entry) => sanitizeSpec(lotMachine(entry).spec);
const wreckSpec = ({ spec, conds }) => sanitizeSpec({ ...spec, livery: { ...spec.livery, wear: 1 }, cond: Object.fromEntries(Object.entries(conds).map(([slot, c]) => [slot, c ?? 0.1])) });

export function podPage(career) {
  const body = { yours: yourPods, sale: podsForSale, road: roadPage, legends: legendary }[page.tab](career);
  return `${row('podtab', [['yours', `Your frames (${allPods(career).length})`], ['sale', 'Frames for sale'], ['road', 'Road to race'], ['legends', 'Legendary frames']], page.tab)}
    <div class="address"><span>${freeBays(career) ? `${freeBays(career)} bay${freeBays(career) > 1 ? 's' : ''} free` : 'Every bay is full'}</span><b>${credits(career.credits)}</b></div>
    <div class="shop-page site-board">${body}</div>`;
}

/** A pod's rating as new, its top speed, and whether your league lets it in. */
function figures(career, spec) {
  const rating = ratingAsNew(spec), { limit } = leagueEntry(career.season);
  return `<div class="pays">Rates <b>${rating}</b> as new, <b>${topSpeedKmh(podStats(spec, 1))}</b> km/h flat out</div>${limit && rating > limit ? `<div class="cost">Over your league's limit of ${limit}: for test runs and legendary races until you move up.</div>` : ''}`;
}

/* ---------- Your pods ---------- */

function yourPods(career) {
  const why = canSwitch(career), price = bayPrice(career);
  const cards = allPods(career).map((pod) => {
    const view = viewOf(career, pod.id), spec = garageSpec(view), missing = missingSlots(view), cost = fixCost(view), legend = legendDef(pod.body);
    const kind = legend ? 'Legendary, never for sale' : pod.works ? `On loan from ${BRANDS[pod.works].name}` : '';
    const buttons = pod.active ? '<div class="gain">On the stands: this is the one you race and work on</div>'
      : page.sure?.endsWith(`:${pod.id}`) ? confirm(career, pod)
        : `<div class="buttons"><button class="buy" data-do="usepod" data-id="${pod.id}"${why ? ' disabled' : ''}>Put it on the stands</button>
          ${legend || pod.works ? '' : `<button data-do="asksell" data-id="${pod.id}">Sell</button><button data-do="askstrip" data-id="${pod.id}">Strip for parts</button>`}</div>`;
    const road = modelOf(spec.parts.hull), sort = road && CLASSES[classOf(spec)]?.name;
    return `<div class="card-part${pod.active ? ' picked' : ''}"${pod.active ? '' : ` data-preview="pod:yours:${pod.id}"`}>${podPicture(spec)}<div class="part-name">${escapeHtml(pod.name)}</div>${kind ? `<div class="have">${escapeHtml(kind)}</div>` : ''}${road ? `<div class="have">${sort ? `${sort} class` : 'Part way from road to race'}</div>` : ''}${pod.story ? `<div class="blurb">${escapeHtml(pod.story)}</div>` : ''}
      ${figures(career, spec)}<div>${missing.length ? `<span class="cost">Can't race: no ${escapeHtml(missing.map((slot) => slotName(slot).toLowerCase()).join(', '))}</span>` : `Rates ${podRating(spec)} as it stands.${cost ? ` Fixing everything: ${credits(cost)}.` : ''}`}</div>
      ${road ? '<button class="small" data-do="podtab" data-id="road">Road to race</button>' : ''}${buttons}</div>`;
  });
  return `<p class="about">You race one frame at a time. The rest wait here with their own parts and paint, and any of them can use what is on the rack. From the Territory Series up, one of them can come along to a championship as your spare.</p>
    ${why && career.parked.length ? `<div class="notice">${escapeHtml(why)}</div>` : ''}<div class="goods">${cards.join('')}</div>
    <h2>Bays: ${career.bays}</h2><p class="about">Every frame you buy needs one. Frames you win bring their own, and so do frames on loan.</p>
    ${price === null ? '<p class="about">There is no room for more.</p>' : `<button data-do="buybay"${price > career.credits ? ' disabled' : ''}>Clear out another bay · ${credits(price)}</button>`}`;
}

function confirm(career, { id, name }) {
  const sell = page.sure.startsWith('sell');
  return `<div class="notice">${sell ? `Sell the ${escapeHtml(name)} and everything on it for ${credits(podSellPrice(career, id))}?` : `Take the ${escapeHtml(name)} apart? Its parts go on the rack, its hull is sold and its bay is free. The frame is gone.`}</div>
    <div class="buttons"><button data-do="${sell ? 'sellpod' : 'strippod'}" data-id="${id}">${sell ? 'Yes, sell it' : 'Yes, strip it'}</button><button data-do="podno">Keep it</button></div>`;
}

/* ---------- For sale ---------- */

function podsForSale(career) {
  const free = freeBays(career), ad = wreckAd(career), n = career.shop.racesLeft;
  const buy = (action, id, price) => `<div class="buttons"><button class="buy" data-do="${action}" data-id="${id}"${!free || price > career.credits ? ' disabled' : ''}>Buy it</button>${price > career.credits ? `<span class="sub"> ${credits(price - career.credits)} short</span>` : ''}</div>`;
  const wait = formulaWait(career), factory = (closed) => (offer) => { const price = factoryPrice(offer), spec = factorySpec(offer);
    return `<div class="card-part" data-preview="pod:factory:${offer.id}">${podPicture(spec)}<div class="price">${credits(price)}</div><div class="part-name">${escapeHtml(offer.pod)}</div><div class="have">${escapeHtml(offer.team ?? SHOPS[offer.maker]?.name ?? MAKERS[offer.maker].name)}</div>
      <div class="blurb">"${escapeHtml(offer.says)}"</div>${Object.hasOwn(MODELS, offer.id) ? `<div class="gain">Opens: ${escapeHtml(openedBy(offer.id).map((e) => e.name).join(', '))}</div>` : ''}${figures(career, spec)}${closed ? '' : buy('buypod', offer.id, price)}</div>`; };
  const wreck = !ad ? '<p class="about">You have had this one. There is another when the yard has new ads.</p>'
    : `<div class="goods"><div class="card-part" data-preview="pod:wreck">${podPicture(wreckSpec(ad))}<div class="price">${credits(ad.price)}</div><div class="part-name">What is left of a ${escapeHtml(ad.pod)}</div>
      <div class="cost">Missing: ${escapeHtml(ad.missing.map((slot) => slotName(slot).toLowerCase()).join(', '))}</div>
      <div>${SLOTS.filter(([slot]) => ad.conds[slot]).map(([slot]) => `${escapeHtml(PARTS[slot][ad.spec.parts[slot]].name)} ${Math.round(ad.conds[slot] * 100)}%`).join(', ')}</div>${buy('buywreck', 'wreck', ad.price)}</div></div>`;
  return `${free ? '' : '<div class="notice">You have no bay free. Clear one out, or sell a frame, on the page with your frames.</div>'}
    <h2>In the junk yard</h2><p class="about">One wreck at a time, sold as it lies. A new one comes with the yard's new ads, in ${n} race${n === 1 ? '' : 's'}.</p>${wreck}
    <h2>On the used lot</h2><p class="about">Bolted together out of whatever was going, so there is only one of each. They race as they stand. New ones come in through the season, and nobody holds one for you.</p>
    ${career.lot.length ? `<div class="goods">${career.lot.map((entry) => usedCard(career, entry, buy)).join('')}</div>` : '<p class="about">You have cleared them out. Another comes with the yard\'s new ads.</p>'}
    <h2 id="road-machines">Road machines</h2><p class="about">What people who don't race go about in, as the showroom sells it, carpets and all. Each one opens events of its own, and can be made into a racer step by step.</p>
    <div class="goods">${[...ROAD_FRAMES].sort((a, b) => factoryPrice(a) - factoryPrice(b)).map(factory(false)).join('')}</div>
    <h2>From the makers</h2><p class="about">Whole frames, new, for a little less than their parts. Once it is yours you can change anything on it.</p>
    <div class="goods">${FACTORY.map(factory(false)).join('')}</div>
    <h2>Formula frames</h2><p class="about">Built for the Grand Circuit and nothing else: sleek, quick, and not to be leaned on. Each comes ready for the Sector Tour's limit, with room to go further.</p>
    ${wait ? `<div class="notice">${escapeHtml(wait)}</div>` : ''}<div class="goods">${FORMULA_FRAMES.map(factory(!!wait)).join('')}</div>`;
}

/** One machine on the used lot: what is wrong with it is there to read. */
function usedCard(career, entry, buy) {
  const { name, conds, story, seller, price, fix } = lotMachine(entry), spec = usedSpec(entry), n = racesLeft(career, entry);
  return `<div class="card-part" data-preview="pod:used:${entry.id}">${podPicture(spec)}<div class="price">${credits(price)}</div><div class="part-name">${escapeHtml(name)}</div><div class="have">${entry.from ? `${escapeHtml(seller)}'s last machine` : `Sold by ${escapeHtml(seller)}`}</div>
    <div class="blurb">${escapeHtml(story)}</div>${figures(career, spec)}<div>Rates ${podRating(spec)} as it stands. Fixing everything: ${credits(fix)}.</div>
    <div>${SLOTS.filter(([slot]) => conds[slot]).map(([slot]) => `${escapeHtml(PARTS[slot][spec.parts[slot]].name)} ${Math.round(conds[slot] * 100)}%`).join(', ')}</div>
    <div class="sub">Here for ${n} more race${n === 1 ? '' : 's'}</div>${buy('buyused', entry.id, price)}</div>`;
}

/* ---------- From the road to a racer ---------- */

function roadPage(career) {
  const mine = roadMachines(career);
  return `<p class="about">A road machine becomes a racer one step at a time, and you can stop at any of them: it is still welcome in open races, and in your league as long as it rates under the limit. Race bodywork is the point of no return for a GT, and racing systems for a touring machine, which keeps its own shell. Up to there you can put it all back.</p>
    ${mine.length ? mine.map((id) => machineCard(career, id)).join('') : '<div class="notice">You have no road machine. They are with the frames for sale.</div><button class="small" data-do="podsale">See them</button>'}`;
}

/** One road machine and everything that can be done to it, in order. */
function machineCard(career, id) {
  const view = viewOf(career, id), spec = garageSpec(view), model = MODELS[modelOf(spec.parts.hull)], sort = classOf(spec), back = restorePrice(career, id);
  const steps = stepsFor(career, id).map(({ id: key, step, price, done, why, undo }, i) => {
    const ask = `step:${id}:${key}`, sure = page.sure === ask, gain = ratingAsNew(stepSpec(spec, key)) - ratingAsNew(spec);
    const button = done ? `<div class="gain">Done.${undo !== null ? '' : step.undo === undefined ? ' For good.' : ''}</div>`
      : why ? `<div class="sub">${escapeHtml(why)}.</div>`
        : sure ? `<div class="notice">There is no way back to the road after this: no more Sunday races for this machine. Go ahead?</div><div class="buttons"><button class="buy" data-do="step" data-id="${id}:${key}">Yes, do it · ${credits(price)}</button><button data-do="podno">Not yet</button></div>`
          : `<div class="buttons"><button class="buy" data-do="${step.undo === undefined && back !== null ? 'askstep' : 'step'}" data-id="${id}:${key}"${price > career.credits ? ' disabled' : ''}>Have it done · ${credits(price)}</button>${price > career.credits ? `<span class="sub"> ${credits(price - career.credits)} short</span>` : ''}</div>`;
    return `<div class="card-part${done ? ' fitted' : ''}"${done || why ? '' : ` data-preview="pod:${ask}"`}><div class="part-name">${i + 1}. ${escapeHtml(step.name)}</div><div class="blurb">${escapeHtml(step.says)}</div>
      ${done ? '' : `<div class="gain">${escapeHtml(step.gives)}${gain && !why ? `. Rating ${gain > 0 ? '+' : ''}${gain}` : ''}</div><div class="cost">Gives up: ${escapeHtml(step.takes[0].toLowerCase() + step.takes.slice(1))}</div>`}${button}</div>`;
  });
  return `<h2>${escapeHtml(view.pod.name)}</h2><div class="goods"><div class="card-part">${podPicture(spec)}<div class="have">${sort ? `${escapeHtml(CLASSES[sort].name)} class` : `Part way from road to ${escapeHtml(CLASSES[model.races].name)}`}</div>${figures(career, spec)}
      ${back === null ? '' : `<div>It can go back to how it was sold. Parts it came with that are on your rack go back on, and the rest are bought new.</div><button data-do="restore" data-id="${id}"${back > career.credits ? ' disabled' : ''}>Put it back · ${credits(back)}</button>`}</div>${steps.join('')}</div>`;
}

/* ---------- Legendary ---------- */

function legendary(career) {
  const open = openChallenges(career), ready = canRace(career);
  const card = (id) => {
    const { name, pilot, says, challenge, sort } = LEGENDS[id], mine = hasLegend(career, id), t = challenge && trackDef(challenge.track);
    const how = mine ? `<div class="gain">Yours.</div>`
      : !challenge ? `<div class="against">Goes to whoever wins the ${escapeHtml(cupDef(GRAND).name)}.</div>`
        : `<div class="against">Races you at <b>${escapeHtml(t.name)}</b> (${escapeHtml(trackTags(t))}), just the two of you.</div>
          <div class="buttons"><button class="buy" data-do="challenge" data-id="${id}"${!ready || challenge.fee > career.credits ? ' disabled' : ''}>Race for it · ${credits(challenge.fee)}</button>${challenge.fee > career.credits ? `<span class="sub"> ${credits(challenge.fee - career.credits)} short</span>` : ''}</div>`;
    return `<div class="card-part" data-preview="pod:legend:${id}">${podPicture(legendSpec(id))}<div class="part-name">${escapeHtml(name)}</div><div class="have">${sort === 'extreme' ? 'One trick' : 'Thoroughbred'}. Flown by ${escapeHtml(pilot)}</div>
      <div class="blurb">${escapeHtml(says)}</div>${figures(career, legendSpec(id))}${how}</div>`;
  };
  return `<p class="about">There is one of each, and no money buys them. Finish ahead of one in its own race and it is yours for good. Any league, any frame of yours on the stands, no limits and no prize money, and the damage is real. The fee is for one try.</p>
    ${ready ? '' : '<div class="notice">Your frame has empty slots. Fill them first.</div>'}
    <div class="goods">${[...open, ...Object.keys(LEGENDS).filter((id) => !open.includes(id))].map(card).join('')}</div>
    <p class="about">On a legendary frame you can change the ${escapeHtml(LEGEND_SLOTS.map((slot) => slotName(slot).toLowerCase()).join(', '))}. The rest is part of the frame, and so is the paint. Until you win them they turn up in ordinary races now and then, for the show: they take no prize money.</p>`;
}

/**
 * What each button does. Returns a result to save and announce ({ ok, text }), with challenge set when a race is on, 'page' if
 * another page is open now, or nothing if the page only needs drawing again.
 * @type {Record<string, (career: any, id: string) => any>}
 */
export const podActions = {
  podtab: (_, id) => { openPods(id); return 'page'; },
  usepod: (career, id) => switchPod(career, id),
  buybay: (career) => buyBay(career),
  asksell: (_, id) => { page.sure = `sell:${id}`; },
  askstrip: (_, id) => { page.sure = `strip:${id}`; },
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
