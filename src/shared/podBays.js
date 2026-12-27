/**
 * Whole pods: the ones you own, and where they come from. You race one at a time, the garage pod (garage.js pod,
 * fitted and look); the others are parked, each with its own parts and paint. The rack is shared.
 *
 *   ordinary    your first pod, factory pods and wrecks. Each needs a bay; more bays cost credits. Sell one whole, or
 *               strip it for the rack
 *   factory     a maker's complete new pod (FACTORY), for a little less than its parts. After that it is yours to change
 *   formula     the same, built for the top league and nothing else (FORMULA_FRAMES): the dearest there is
 *   wreck       one in the junk yard at a time (wreckAd), with parts missing and the rest in a sorry state
 *   road        an everyday machine as its maker sells it (ROAD_FRAMES). What can be done to it after that is in roadWork.js
 *   used        one of a kind, off the used lot (usedLot.js), as worn as it comes. It keeps its looks (kit) and its past (story)
 *   legendary   won, never bought or sold (legends.js). It brings its own bay, and only LEGEND_SLOTS can be changed
 *   works       a maker's pod on loan, for a season (deals.js)
 *
 * On the road at a championship there is no swapping (canSwitch), but for a spare pod you brought (career.js switchToSpare).
 * Rules only, no browser.
 */
import { SLOT_KEYS, ROLL_MAX, PARTS } from './parts.js';
import { PRESETS, clone, sanitizeSpec } from './podPresets.js';
import { BRANDS } from './brands.js';
import { MODELS, STEPS, cleanPrep, modelOf } from './roadMachines.js';
import { LEGENDS, legendDef, isBodySlot } from './legends.js';
import { FORMULA } from './kitbash.js';
import { rivalParts, RIVAL_SEED } from './rivalPods.js';
import { LEAGUES, leagueOf, onRoad } from './season.js';
import { BAYS_MAX, addItem, defaultLook, isFreePart, newPrice, priceAt, rng, sellPrice } from './garage.js';

/** What the second bay costs, the third and so on. */
export const BAY_PRICES = [500, 1500, 3500, 7000];
/** A whole pod costs this share of its parts bought one by one. */
const WHOLE_PRICE = 0.9;
/** What a wreck costs against its parts sold properly. Above the half that selling them pays. */
const WRECK_PRICE = 0.65;
const WRECK_MISSING = 3;

/** Factory pods, cheapest first: a preset (podPresets.js) and who builds it. */
export const FACTORY = [
  { id: 'redline', pod: 'Redline Special', maker: 'stock', says: 'The one in the brochure. It does everything, and nothing twice.' },
  { id: 'surplus', pod: 'Desert Surplus', maker: 'garrison', says: 'Parked in a dry valley for thirty years with the keys in. Will outlive you.' },
  { id: 'sharktooth', pod: 'Sharktooth', maker: 'garrison', says: 'The crews paint the teeth on. We no longer ask them to stop.' },
  { id: 'hazard', pod: 'Hazard Pay', maker: 'deepcut', says: 'Rated for tunnels, floods and arguments. Sips its reheat all day.' },
  { id: 'nightshift', pod: 'Night Shift', maker: 'vellani', says: 'For the pilot who brakes late and explains later.' },
  { id: 'copperhead', pod: 'Copperhead', maker: 'vellani', says: 'No fins and no brakes, to save you from second thoughts.' },
  { id: 'bluebird', pod: 'Bluebird', maker: 'vellani', says: 'All engine. Look after the red line and it will look after you.' },
  { id: 'ghost', pod: 'Grey Ghost', maker: 'vellani', says: 'You will hear it after it has gone.' },
  { id: 'cone', pod: 'Cone Ranger', maker: 'vellani', says: 'Our finest frame with a price on it.' },
];

/** The first league whose pilots may order a formula frame: where the first rivals have one. */
export const FORMULA_LEAGUE = 3;
/** What a formula frame rates as it is delivered: a rung of its hull's ladder (rivalPods.js) that the Sector Tour lets in, with room to grow. */
const FORMULA_RUNG = 570;
/** The formula frames, cheapest first. The hull is never sold without the rest. */
export const FORMULA_FRAMES = Object.entries(FORMULA).map(([id, { name, maker, team }]) => ({ id, pod: name, maker, team, says: PARTS.hull[id].blurb }))
  .sort((a, b) => PARTS.hull[a.id].price - PARTS.hull[b.id].price);
/** The road machines in the makers' showrooms. */
export const ROAD_FRAMES = Object.entries(MODELS).map(([id, { name, maker, says }]) => ({ id, pod: name, maker, says }));
const roadSpec = ({ hulls: [hull], parts, livery }) => sanitizeSpec({ parts: { ...parts, hull }, livery });
/** What you get for your money, as a spec: a preset, a road machine as it is sold, or a formula frame in its own colours. */
export const factorySpec = ({ id, pod }) => (Object.hasOwn(MODELS, id) ? roadSpec(MODELS[id]) : Object.hasOwn(FORMULA, id) ? sanitizeSpec({ parts: rivalParts(id, FORMULA_RUNG), rolls: Object.fromEntries(SLOT_KEYS.map((slot) => [slot, RIVAL_SEED])), livery: FORMULA[id].livery }) : PRESETS[pod]);
/** Why nobody will sell you a formula frame yet, or null if they will. */
export const formulaWait = (c) => (leagueOf(c.season) >= FORMULA_LEAGUE ? null : `Nobody builds one for a pilot they have never heard of. Reach the ${LEAGUES[FORMULA_LEAGUE].name} and they will take your order.`);

const round10 = (v) => Math.round(v / 10) * 10;
/** The parts of a spec that are parts: not the free "None"s. */
export const partsOf = ({ parts, rolls = {} }) => SLOT_KEYS.filter((slot) => !isFreePart(slot, parts[slot])).map((slot) => ({ slot, part: parts[slot], roll: rolls[slot] }));

/** Every pod you have, the garage pod first: [{ id, name, body, works, kit, story, active }]. */
export const allPods = (g) => [{ ...g.pod, active: true }, ...g.parked.map(({ fitted, look, ...pod }) => ({ ...pod, active: false }))];
/** The career as if another of your pods were the garage pod, to look at only: garageSpec, fixCost and so on work on it. */
export const viewOf = (g, id) => {
  const p = g.parked.find((q) => q.id === id);
  return p ? { ...g, pod: p, fitted: p.fitted, look: p.look } : g;
};

const ordinary = (g) => allPods(g).filter((p) => !p.body && !p.works).length;
export const freeBays = (g) => Math.max(0, g.bays - ordinary(g));
/** What the next bay costs, or null if there is no room for another. */
export const bayPrice = (g) => (g.bays < BAYS_MAX ? BAY_PRICES[g.bays - 1] : null);

/** Clears out another bay. { ok, text }. */
export function buyBay(g) {
  const price = bayPrice(g);
  if (price === null) return { ok: false, text: 'There is no room for another bay' };
  if (price > g.credits) return { ok: false, text: `Not enough credits: it costs ${price} cr` };
  g.credits -= price;
  g.bays++;
  return { ok: true, text: 'Another bay cleared' };
}

/* ---------- Coming and going ---------- */

/**
 * Parks a new pod. spec: its parts, rolls, trims and paint. cond(slot): each part's condition, or null for a slot with
 * nothing in it. Returns its id.
 * @param {any} g @param {{ name: string, spec: any, body?: string | null, works?: string | null, cond?: (slot: string) => number | null, loan?: boolean, kit?: any, story?: string }} pod
 */
export function addPod(g, { name, spec, body = null, works = null, cond = () => 1, loan = false, kit = null, story = '' }) {
  const id = `k${g.nextId++}`, fitted = {}, on = partsOf(spec);
  for (const slot of SLOT_KEYS) {
    const it = on.find((o) => o.slot === slot), c = it ? cond(slot) : 1;
    fitted[slot] = !it ? 'none' : c === null ? null : addItem(g, { ...it, cond: c, loan, bound: isBodySlot(body, slot) }).id;
  }
  const look = defaultLook();
  g.parked.push({ id, name, body, works, ...(kit ? { kit: clone(kit) } : {}), ...(story ? { story } : {}), fitted, look: { trim: clone(spec.trim ?? look.trim), flaps: { ease: 0 }, livery: clone(spec.livery ?? look.livery) } });
  return id;
}

/** Takes a parked pod away with everything on it. */
export function removePod(g, id) {
  const pod = g.parked.find((p) => p.id === id);
  if (!pod) return;
  g.parked = g.parked.filter((p) => p !== pod);
  g.items = g.items.filter((it) => pod.fitted[it.slot] !== it.id);
}

/** Makes a parked pod the garage pod. No questions asked: see switchPod. */
export function makeActive(g, id) {
  const next = g.parked.find((p) => p.id === id);
  if (!next) return;
  const { fitted, look, ...pod } = next;
  g.parked = [{ ...g.pod, fitted: g.fitted, look: g.look }, ...g.parked.filter((p) => p !== next)];
  Object.assign(g, { pod, fitted, look });
}

/** Why you can't change pods now, or null if you can. */
export function canSwitch(c) {
  if (onRoad(c.season)) return 'Your other frames are at home until the championship is over.';
  if (c.deal && c.deal.kind !== 'cash') return `You race for ${BRANDS[c.deal.maker].name} until the deal ends, in the frame it looks after.`;
  return null;
}

/** Another of your pods becomes the one you race. { ok, text }. */
export function switchPod(c, id) {
  const why = canSwitch(c), pod = c.parked.find((p) => p.id === id);
  if (!pod || why) return { ok: false, text: why ?? 'You don\'t have that frame' };
  makeActive(c, id);
  return { ok: true, text: `${pod.name} is on the stands` };
}

/** The parts on a parked pod. */
const partsOn = (g, pod) => g.items.filter((it) => pod.fitted[it.slot] === it.id);
/** A parked pod you may sell or strip, or null. */
const yours = (g, id) => g.parked.find((p) => p.id === id && !p.body && !p.works) ?? null;
/** What the junk yard pays for a parked pod: what it pays for its parts, and more or less for what has been done to a road machine. */
export function podSellPrice(g, id) {
  const pod = yours(g, id);
  if (!pod) return 0;
  return Math.max(0, partsOn(g, pod).reduce((sum, it) => sum + sellPrice(it), 0) + prepValue(g, pod));
}
/** What the steps a road machine has had (roadMachines.js) add to what it sells for. Taking its trim out takes off. */
function prepValue(g, pod) {
  const hull = partsOn(g, pod).find((it) => it.slot === 'hull')?.part, id = modelOf(hull);
  return (cleanPrep(hull, pod.prep) ?? []).reduce((sum, step) => sum + round10((MODELS[id].steps[step] ?? 0) * (STEPS[step].resale ?? 0)), 0);
}

/** Sells a parked pod with everything on it. { ok, text }. */
export function sellPod(g, id) {
  const pod = yours(g, id);
  if (!pod) return { ok: false, text: 'That frame is not for sale' };
  const price = podSellPrice(g, id);
  removePod(g, id);
  g.credits += price;
  return { ok: true, text: `Sold the ${pod.name} for ${price} cr` };
}

/** Takes a parked pod apart: its parts go on the rack, its hull is sold, and the bay is free. { ok, text }. */
export function stripPod(g, id) {
  const pod = yours(g, id);
  if (!pod) return { ok: false, text: 'That frame stays in one piece' };
  const hull = g.items.find((it) => it.id === pod.fitted.hull), price = hull ? sellPrice(hull) : 0, n = partsOn(g, pod).length - (hull ? 1 : 0);
  g.parked = g.parked.filter((p) => p !== pod);
  g.items = g.items.filter((it) => it !== hull);
  g.credits += price;
  return { ok: true, text: `${pod.name}: ${n} parts on the rack, and ${price} cr for the hull` };
}

/* ---------- Buying ---------- */

export const factoryPrice = (offer) => round10(partsOf(factorySpec(offer)).reduce((sum, { slot, part, roll }) => sum + newPrice(slot, part, roll), 0) * WHOLE_PRICE);

/** Buys something that needs a bay and credits. buy() parks it. */
export function intoBay(g, price, buy) {
  if (!freeBays(g)) return { ok: false, text: 'No bay free for it' };
  if (price > g.credits) return { ok: false, text: `Not enough credits: it costs ${price} cr` };
  g.credits -= price;
  return buy();
}

export const factoryOffer = (id) => FACTORY.find((f) => f.id === id) ?? ROAD_FRAMES.find((f) => f.id === id) ?? FORMULA_FRAMES.find((f) => f.id === id) ?? null;

/** Buys a factory pod, a road machine or a formula frame. It is parked, not raced. { ok, text }. */
export function buyFactory(g, id) {
  const offer = factoryOffer(id), wait = Object.hasOwn(FORMULA, id) ? formulaWait(g) : null;
  if (!offer || wait) return { ok: false, text: wait ?? 'Nobody builds that' };
  return intoBay(g, factoryPrice(offer), () => {
    addPod(g, { name: offer.pod, spec: factorySpec(offer) });
    return { ok: true, text: `The ${offer.pod} is yours, and parked` };
  });
}

/**
 * The wrecked pod in the junk yard now, or null once you have it: { pod, spec, conds, missing, price }. conds: the
 * condition of each part, null where it is gone. It follows from the ads' seed, so it changes with them.
 */
export function wreckAd(g) {
  if (g.shop.podGone) return null;
  const r = rng((g.shop.seed ^ 0x5bd1e995) >>> 0), names = Object.keys(PRESETS), pod = names[Math.floor(r() * names.length)], spec = clone(PRESETS[pod]);
  const on = partsOf(spec), conds = {};
  for (const { slot, part } of on) {
    conds[slot] = Math.round((0.15 + 0.4 * r()) * 100) / 100;
    if (PARTS[slot][part].roll) spec.rolls[slot] = 1 + Math.floor(r() * ROLL_MAX);
  }
  const slots = on.map(({ slot }) => slot).filter((slot) => slot !== 'hull');       // no hull, no pod
  const take = () => slots.splice(Math.floor(r() * slots.length), 1)[0];
  const missing = Array.from({ length: WRECK_MISSING }, take);
  for (const slot of missing) conds[slot] = null;
  conds[take()] = Math.round(70 + r() * 20) / 100;                                     // one good find in every wreck
  const worth = on.reduce((sum, { slot, part }) => sum + (conds[slot] === null ? 0 : priceAt(slot, part, conds[slot], true, spec.rolls[slot])), 0);
  return { pod, spec, conds, missing, price: round10(worth * WRECK_PRICE) };
}

/** Buys the wreck. It can't race until its empty slots are filled. { ok, text }. */
export function buyWreck(g) {
  const ad = wreckAd(g);
  if (!ad) return { ok: false, text: 'The wreck has gone' };
  return intoBay(g, ad.price, () => {
    addPod(g, { name: ad.pod, spec: { ...ad.spec, livery: { ...ad.spec.livery, wear: 1 } }, cond: (slot) => ad.conds[slot] });
    g.shop.podGone = true;
    return { ok: true, text: `What is left of a ${ad.pod} is yours` };
  });
}

/* ---------- Winning ---------- */

/** A whole pod as a prize. It brings its own bay; with no room for one it comes in parts, for the rack, and what its hull is worth. */
export function givePod(g, name, spec, cond) {
  if (!freeBays(g)) {
    if (g.bays >= BAYS_MAX) { for (const it of partsOf(spec)) { if (it.slot === 'hull') g.credits += priceAt('hull', it.part, cond, cond < 1, it.roll); else addItem(g, { ...it, cond }); } return; }
    g.bays++;
  }
  addPod(g, { name, spec, cond: () => cond });
}

/** Do you have this legendary pod? */
export const hasLegend = (g, id) => allPods(g).some((p) => p.body === id);

/** A legendary pod is yours, parked in a place of its own. Returns false if you have it already. */
export function giveLegend(g, id) {
  if (!legendDef(id) || hasLegend(g, id)) return false;
  addPod(g, { name: LEGENDS[id].name, body: id, spec: { parts: LEGENDS[id].parts, livery: LEGENDS[id].livery } });
  return true;
}
