/**
 * The used lot: up to LOT_SIZE second-hand machines for sale, each the only one of its kind (kitMash.js), with its own wear,
 * price and past. Some are a rival's last one, in their colours. Every time the junk yard gets new ads, one that is
 * here for the first time comes in and the one that has been here longest goes, so each is around for a while.
 *
 * c.lot, in the save: [{ id, seed, league, from, stays }]. A machine follows from its seed, so it is the same after loading
 * and its price can't be edited. league: the one you were in when it came, which says how quick it is and who made it.
 * from: the racer selling it, or null. stays: how many more times the yard changes its ads before it goes.
 * Once bought, what it looks like (its recipe) and its past are kept with the frame, whatever becomes of the lot.
 * Rules only, no browser.
 */
import { SHOP_RESTOCK_RACES, priceAt, repairCost, rng } from './garage.js';
import { addPod, intoBay, partsOf } from './podBays.js';
import { KITBASHES } from './kitbash.js';
import { mash, mashName } from './kitMash.js';
import { RACERS, racerDef } from './racers.js';
import { LEAGUES, leagueOf } from './season.js';
import { SELLERS } from './shops.js';

export const LOT_SIZE = 3;
/** Where the top league, which has no limit, would have one. */
const NO_LIMIT = 610;
/** How far under its league's rating limit a machine is with its parts as new: [least, most]. All of them may race there. */
const UNDER = [4, 45];
/** One in this many is a rival's. */
const RIVALS = 2;
/** How worn the machine is, best first, and what it costs against its parts bought used one by one:
 * less, but never so little that it pays to buy one, fix it and sell it. */
const STATES = [
  { state: 'good', cond: [0.76, 0.88], price: [0.72, 0.82] },
  { state: 'fair', cond: [0.6, 0.74], price: [0.7, 0.8] },
  { state: 'poor', cond: [0.5, 0.58], price: [0.68, 0.78] },
];
/** How far a part may be from the rest of its machine, and the worst and best there are. */
const UNEVEN = 0.09, WORST = 0.45, BEST = 0.95;

const PASTS = {
  good: ['One careful owner.', 'Raced on Sundays, washed on Mondays.', 'Kept indoors, under a blanket, and talked to.', 'Hardly raced. The first owner found out what racing is.', 'It has been serviced. There is a receipt.'],
  fair: ['One careful owner, one less careful.', 'Three owners, and two of them still speak.', 'Two seasons in the lower leagues and one in a shed.', 'It has been round every Grounds there is, and into most of the walls.', 'It has won a race. Nobody remembers which.'],
  poor: ['Several owners, none of them careful.', 'Found at the bottom of a canyon, facing up.', 'It has been in one crash, all season long.', 'It was a deposit on a bar bill.', 'It starts. Stopping is up to you.'],
};
const REASONS = ['Going cheap to a good home.', 'First to see it will buy it, or run.', 'Selling because of a wedding.', 'Selling because of a neighbour.', 'No refunds, no questions.', 'The noise is included.', 'Bring your own fuel.'];
const RIVAL_REASONS = ['has a new one and needs the space.', 'says there is nothing wrong with it, twice.', 'would like it to go to someone slower.', 'has kept the good seat.', 'needs the money for an entry fee.', 'never liked the colour.'];
/** What the engines are dressed in, by maker, and the cockpits. */
const ENGINE_WORDS = { garrison: 'army surplus', deepcut: 'mine machinery', backyard: 'farm scrap', shipyard: 'a bit of a ship', boneyard: 'half an airliner', coach: 'coachbuilt brass', lab: 'something from a laboratory', vellani: 'a racing cowl' };
const COCKPIT_WORDS = { garrison: 'A gun turret', scout: 'A scout car', lorry: 'An army lorry', casemate: 'A pillbox', deepcut: 'A digger cab', skip: 'An ore tub', dumper: 'A dump truck', roller: 'A road roller',
  backyard: 'A tractor seat', pickup: 'A farm truck', caravan: 'A caravan', milkfloat: 'A milk float', combine: 'A combine harvester', bell: 'A diving bell', wheelhouse: 'A tug\'s wheelhouse', lifeboat: 'A lifeboat',
  submarine: 'A small submarine', hovercraft: 'A hovercraft', chopper: 'A helicopter cabin', airliner: 'An airliner\'s nose', trainer: 'A training jet', coach: 'A grand tourer', record: 'A record breaker', towncar: 'A town car',
  zephyr: 'A streamlined train', lab: 'A glass bubble', capsule: 'A space capsule', probe: 'A space probe', torus: 'A glass ring', vellani: 'A racing teardrop', barchetta: 'An open racer', needle: 'A needle', halo: 'A works racer' };

const round10 = (v) => Math.round(v / 10) * 10;
const between = (/** @type {() => number} */ r, /** @type {number[]} */ [lo, hi]) => lo + (hi - lo) * r();

/** The last few machines worked out: it takes a moment, and a page asks for the same ones again and again. */
const made = new Map();
const MADE_MAX = 12;

/**
 * The machine an entry stands for: { name, spec, conds, story, seller, price, fix }. spec: as it stands, worn, recipe and all.
 * conds: each part's condition. fix: what putting everything right would cost.
 * @returns {{ name: string, spec: any, conds: Record<string, number>, story: string, seller: string, price: number, fix: number }}
 */
export function lotMachine({ seed, league, from }) {
  const key = `${seed} ${league} ${from}`;
  if (!made.has(key)) {
    if (made.size >= MADE_MAX) made.delete(made.keys().next().value);
    made.set(key, make(seed, league, racerDef(from)));
  }
  return made.get(key);
}

/** What a machine was before, for mash(): its racer's. */
const wasOf = (rival) => rival && { kit: KITBASHES[rival.kit], paint: rival.paint };
const sellerOf = (seed, rival) => rival?.name ?? SELLERS[Math.floor(rng(seed ^ 0x3c6ef35f)() * SELLERS.length)];

function make(seed, league, rival) {
  const r = rng(seed ^ 0x2f6e2b1), pick = (list) => list[Math.floor(r() * list.length)];
  const target = Math.round((LEAGUES[league].limit ?? NO_LIMIT) - between(r, UNDER));
  const { name, spec, makers: [, left, right] } = mash(seed, { target, league, from: wasOf(rival) });
  const { state, cond, price } = pick(STATES), worn = between(r, cond);
  const conds = {}, on = partsOf(spec);
  for (const { slot } of on) conds[slot] = Math.round(Math.min(BEST, Math.max(WORST, worn + (r() * 2 - 1) * UNEVEN)) * 100) / 100;
  const worth = on.reduce((sum, { slot, part, roll }) => sum + priceAt(slot, part, conds[slot], true, roll), 0);
  const built = left === right ? `${ENGINE_WORDS[left]} on both sides` : `${ENGINE_WORDS[left]} on the left, ${ENGINE_WORDS[right]} on the right`;
  return {
    name, conds, seller: sellerOf(seed, rival), story: `${COCKPIT_WORDS[spec.kit.body]}, with ${built}. ${pick(PASTS[state])} ${rival ? `${rival.name} ${pick(RIVAL_REASONS)}` : pick(REASONS)}`,
    spec: { ...spec, cond: conds, livery: { ...spec.livery, wear: Math.round((1.45 - worn) * 20) / 20 } },
    price: round10(worth * between(r, price)), fix: on.reduce((sum, { slot, part, roll }) => sum + repairCost({ slot, part, roll, cond: conds[slot] }), 0),
  };
}

/** What makes a machine a different one from its neighbours at a glance: its name, its cockpit's maker and who is selling it. */
function marksOf({ seed, league, from }) {
  const rival = racerDef(from), { word, maker } = mashName(seed, { league, from: wasOf(rival) });
  return [word, maker, sellerOf(seed, rival)];
}
/** How often to look for one that has nothing in common with the rest of the lot. After that, any will do. */
const TRIES = 40;

/** One more machine, following from the yard's ads. Nothing about it that you notice first is on the lot already. */
function arrival(c, stays) {
  const taken = new Set(c.lot.flatMap(marksOf));
  let entry;
  for (let n = 0; n < TRIES; n++) {
    entry = candidate(c, stays, n);
    if (!marksOf(entry).some((mark) => taken.has(mark))) break;
  }
  return entry;
}

function candidate(c, stays, n) {
  const seed = (Math.imul(c.shop.seed ^ Math.imul(n + 1, 0x9e3779b1), 0x85ebca6b) >>> 1) + 1, r = rng(seed), league = leagueOf(c.season);
  // A rival from your league, but nobody who is selling one already.
  const rivals = RACERS.filter(({ id }) => leagueOf(c.season, id) === league && !c.lot.some((m) => m.from === id));
  const from = r() < 1 / RIVALS ? rivals[Math.floor(r() * rivals.length)].id : null;
  return { id: `u${seed}`, seed, league, from, stays };
}

/** Fills the lot for a career that has never had one. */
export function openLot(c) {
  c.lot = [];
  for (let n = 0; n < LOT_SIZE; n++) c.lot.push(arrival(c, n));
}

/** The yard has new ads: one machine goes if its time is up, and one comes in if there is room. */
export function turnLot(c) {
  c.lot = c.lot.filter((m) => m.stays > 0).map((m) => ({ ...m, stays: m.stays - 1 }));
  if (c.lot.length < LOT_SIZE) c.lot.push(arrival(c, LOT_SIZE - 1));
}

/** Loads a saved lot, less anything that isn't an entry. A career from before there was one gets it full. */
export function loadLot(c, raw) {
  if (!Array.isArray(raw)) { openLot(c); return; }
  const whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  c.lot = raw.filter((m) => m && whole(m.seed, 1, 0x80000000) && whole(m.league, 0, LEAGUES.length - 1) && whole(m.stays, 0, LOT_SIZE - 1) && (m.from === null || racerDef(m.from)))
    .filter((m, i, list) => list.findIndex((o) => o.seed === m.seed) === i).slice(0, LOT_SIZE)
    .map(({ seed, league, from, stays }) => ({ id: `u${seed}`, seed, league, from, stays }));
}

/** How many races a machine is still here for. */
export const racesLeft = (c, { stays }) => c.shop.racesLeft + stays * SHOP_RESTOCK_RACES;

/** Buys a machine off the lot. It is parked as it stood there, looks, wear, past and all. { ok, text }. */
export function buyUsed(c, id) {
  const entry = c.lot.find((m) => m.id === id);
  if (!entry) return { ok: false, text: 'Somebody else has had it' };
  const { name, spec, conds, story, price } = lotMachine(entry);
  return intoBay(c, price, () => {
    addPod(c, { name, spec, cond: (slot) => conds[slot], kit: spec.kit, story });
    c.lot = c.lot.filter((m) => m !== entry);
    return { ok: true, text: `The ${name} is yours, and parked` };
  });
}
