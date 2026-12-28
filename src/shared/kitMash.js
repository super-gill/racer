/**
 * Puts together a machine nobody designed: a cockpit from one workshop, engines dressed by a second and a third, and parts
 * to match, for any rating. The same seed always gives the same machine. The used lot sells them (usedLot.js), and
 * anything else that needs a one-off can ask for one. Data only.
 *
 * The rules:
 *   - the cockpit is one of its hull's maker's, so what you see is the hull you get
 *   - no two of the three makers are the same. The dearer ones turn up in the higher leagues
 *   - the left engine shows the parts that are on it: its maker's detail, the intake's maker's intake, the tank's maker's tank.
 *     The right one came off something else, so it has another maker's of everything, another intake whatever happens, and paint of its own
 *   - at most one thing on each engine and one on the roof, only what stands up there without floating (kitPieces.js)
 */
import { PARTS, SLOT_KEYS, BASE_PARTS, ROLL_MAX, isSold } from './parts.js';
import { sanitizeSpec } from './podPresets.js';
import { MAKER_HULLS, makerOfBody } from './kitbash.js';
import { PIECES_BY, ROOFS } from './kitPieces.js';
import { improve, misfit } from './partPicker.js';
import { rivalParts, RIVAL_SEED, TOP_RUNG } from './rivalPods.js';
import { ratingAsNew } from './podBuild.js';
import { newPrice, rng } from './garage.js';

/** The makers from the cheapest and roughest to the finest: which end a machine is from goes by the league. */
const ROUGH_TO_FINE = ['backyard', 'garrison', 'shipyard', 'deepcut', 'boneyard', 'coach', 'lab', 'vellani'];
/** How far from its rating a machine may be before it counts against it. */
const SLACK = 3;
/** What a part costs in the search: one of the machine's own three makers, or anybody else's, a whim, and its price: this many credits for 1 point, by league. */
const OURS = -1.5, OTHERS = 1, WHIM = 2.5, CREDITS = [350, 700, 1100, 1500, 2000];

/** How far under the best its hull can do a machine stops: the last few points cost more than anybody would put into it. */
const SHORT_OF_BEST = 10;
/** @type {Map<string, number>} */
const reach = new Map();
/** The most it makes sense for a machine on a maker's hull to rate, whatever the league: every hull goes out of date (podBuild.js thickAirDrag). */
export function sensibleRating(/** @type {string} */ maker) {
  if (!reach.has(maker)) {
    const rolls = Object.fromEntries(SLOT_KEYS.map((slot) => [slot, RIVAL_SEED]));
    reach.set(maker, ratingAsNew(sanitizeSpec({ parts: rivalParts(MAKER_HULLS[maker], TOP_RUNG), rolls })) - SHORT_OF_BEST);
  }
  return /** @type {number} */ (reach.get(maker));
}

/** Paint that looks well together, however it came about: [cockpit, left engine, right engine, accent, trim]. */
const PAINTS = [
  ['#8a4b2a', '#7d8a80', '#c9b08a', '#f0d0a0', '#2a1e16'], ['#4a6a4a', '#4a6a4a', '#c87a3a', '#e8dfc0', '#22281e'], ['#3f6f8f', '#d8d2c0', '#8a4b2a', '#f0b040', '#1a2228'],
  ['#c9a23a', '#3a3e42', '#c9a23a', '#f0e6cc', '#1c1a16'], ['#6a2f3a', '#8a8f94', '#6a2f3a', '#e8c890', '#1e1416'], ['#d8d0bc', '#5aa09a', '#b8503a', '#33302c', '#3a342c'],
  ['#5a5e40', '#8a7a52', '#5a5e40', '#d8642a', '#20221a'], ['#2f3f5a', '#c8c4b8', '#d0862a', '#e8e2d2', '#141a24'], ['#b8593a', '#e0d4b8', '#4d6a78', '#2a2420', '#2a1a14'],
  ['#7f8f96', '#b03a2a', '#7f8f96', '#f4ead0', '#22282c'], ['#e0b8a0', '#6a5a7a', '#d8d0bc', '#5a2a3a', '#2e2430'], ['#3a4a3a', '#a89868', '#8a2f24', '#e0d8a8', '#161c16'],
  ['#c8d0c8', '#c8d0c8', '#2f6a5a', '#d8482a', '#2a302c'], ['#8a6a9a', '#d8b868', '#8f969c', '#f4e6c8', '#221a28'],
];
const PATTERNS = ['plain', 'stripes', 'split', 'checker', 'hazard', 'camo', 'flames'];

const FIRST = ['Second-Hand', 'Honest', 'Wonky', 'Lucky', 'Reluctant', 'Borrowed', 'Unlikely', 'Lopsided', 'Patched-Up', 'Leftover', 'Suspicious', 'Half-Price', 'Stubborn',
  'Weekend', 'Optimistic', 'Forgotten', 'Loose', 'Unpaid'];
/** What it is, by whose cockpit it has. */
const SECOND = {
  garrison: ['Sentry', 'Corporal', 'Bombardier', 'Truce', 'Salute'], deepcut: ['Pit Boss', 'Shovel', 'Landslide', 'Night Shaft', 'Pebble'],
  backyard: ['Haystack', 'Scarecrow', 'Turnip', 'Barn Dance', 'Harvest'], shipyard: ['Barnacle', 'Bosun', 'Limpet', 'Stowaway', 'Low Tide'],
  boneyard: ['Crosswind', 'Standby', 'Short Haul', 'Layover', 'Go-Around'], coach: ['Chauffeur', 'Boulevard', 'Countess', 'Picnic', 'Butler'],
  lab: ['Hypothesis', 'Side Effect', 'Test Tube', 'Placebo', 'Variable'], vellani: ['Espresso', 'Prima Donna', 'Encore', 'Serenade', 'Contessa'],
};

/** Any of the makers but these: the nearer to where the league shops, the likelier. */
function drawMaker(/** @type {() => number} */ r, /** @type {number} */ league, /** @type {string[]} */ not = []) {
  const fits = (/** @type {string} */ maker) => Math.exp(-(((ROUGH_TO_FINE.indexOf(maker) - league * 1.5 - 0.5) / 2) ** 2)) + 0.03;
  const left = ROUGH_TO_FINE.filter((m) => !not.includes(m));
  let at = r() * left.reduce((sum, m) => sum + fits(m), 0);
  return left.find((m) => (at -= fits(m)) < 0) ?? left[0];
}

/**
 * What mash() will call a machine and whose cockpit it will have, without the work of finding its parts: { word, name, maker }.
 * word: the first of its name.
 * @param {number} seed
 * @param {{ league?: number, from?: { kit: any } | null }} how
 */
export function mashName(seed, { league = 0, from = null }) {
  const maker = from ? makerOfBody(from.kit.body) : drawMaker(rng(seed), league), r = rng(seed ^ 0x51ed270b);
  const pick = (/** @type {string[]} */ list) => list[Math.floor(r() * list.length)], word = pick(FIRST);
  return { word, name: `${word} ${pick(SECOND[maker])}`, maker };
}

/**
 * A machine. Returns { name, spec, makers }: spec is safe to race, with its parts as new, and has its recipe (kitPieces.js)
 * in spec.kit. makers: whose cockpit, left engine and right engine.
 *   target  what it should rate with new parts. It ends up within a few points, or as near as its hull sensibly goes
 *   league  0 to 4: how fine its makers are
 *   from    { kit, paint }: what it was before, if it was somebody's. It keeps their cockpit, colours and number, and one engine
 * @param {number} seed
 * @param {{ target: number, league?: number, from?: { kit: any, paint: { number: number, base: string, accent: string, pattern: string } } | null }} how
 */
export function mash(seed, { target, league = 0, from = null }) {
  const r = rng(seed), pick = (/** @type {any[]} */ list) => list[Math.floor(r() * list.length)];
  // Three makers, no two alike. The first is drawn first: mashName counts on it.
  const was = from && [from.kit.engines].flat()[0];
  const first = from ? makerOfBody(from.kit.body) : drawMaker(r, league), second = drawMaker(r, league, [first]);
  const third = was && ![first, second].includes(was.detail) ? was.detail : drawMaker(r, league, [first, second]), makers = [first, second, third];

  const rolls = Object.fromEntries(SLOT_KEYS.map((slot) => [slot, 1 + Math.floor(r() * ROLL_MAX)]));
  const specOf = (/** @type {any} */ parts, /** @type {any} */ more = {}) => sanitizeSpec({ parts, rolls, ...more });
  const whims = Object.fromEntries(SLOT_KEYS.map((slot) => [slot, Object.fromEntries(Object.keys(PARTS[slot]).map((id) => [id, r() * WHIM]))]));
  const theirs = Object.keys(PARTS.engines).filter((id) => PARTS.engines[id].maker === second && isSold('engines', id));
  const goal = Math.min(target, sensibleRating(first));
  const [cockpit, left, right, accent, trim] = pick(PAINTS), base = from?.paint.base ?? cockpit;
  // How it looks with these parts on. That is what it is to the air (shapes.js) too, so the search below asks every
  // time, and gets the same whims each time.
  const kitWith = (/** @type {any} */ parts) => {
    const r = rng(seed ^ 0x2c1b3c6d), pick = (/** @type {any[]} */ list) => list[Math.floor(r() * list.length)];
    // A standard part takes after its engine, as on any machine (makerLooks.js). A stock engine has no look, so there it is the second maker's.
    const by = (/** @type {string} */ slot) => { const { maker } = PARTS[slot][parts[slot]]; return maker === 'stock' || parts[slot] === BASE_PARTS[slot] ? second : maker; };
    const bit = (/** @type {string} */ maker, /** @type {number} */ odds) => (r() < odds ? [[pick(PIECES_BY[maker].bits), r(), r() * 14, 0.75 + r() * 0.25, pick([accent, left, right])]] : []);
    const odd = was?.intake ?? pick(PIECES_BY[third].intakes), unlike = PIECES_BY[by('intakes')].intakes.filter((id) => id !== odd);
    const engines = [
      { intake: pick(unlike), tank: pick(PIECES_BY[by('tank')].tanks), detail: second, paint: from ? base : left, accent, fat: 1, bits: bit(second, 0.55) },
      was ? { intake: was.intake, tank: was.tank, detail: was.detail, paint: was.paint ?? base, accent: from.paint.accent, fat: 0.95, bits: bit(was.detail, 0.8) }
        : { intake: odd, tank: pick(PIECES_BY[third].tanks), detail: third, paint: right, accent, fat: 0.9 + r() * 0.1, bits: bit(third, 0.8) },
    ];
    if (from) engines[0].paint = right;
    const body = from?.kit.body ?? pick(PIECES_BY[first].bodies), roofs = ROOFS[body] ?? [], small = makers.flatMap((m) => PIECES_BY[m].small);
    const bits = roofs.length && small.length && r() < 0.7 ? [[pick(small), Math.floor(r() * roofs.length), pick([0, 20, 340]), 0.75 + r() * 0.25, pick([accent, right])]] : [];
    return { on: Object.fromEntries(['hull', 'engines', 'intakes', 'tank'].map((slot) => [slot, parts[slot]])), painted: base, body, paint: from?.kit.paint ?? base, engines, bits };
  };
  const parts = improve({ ...BASE_PARTS, hull: MAKER_HULLS[first], engines: pick(theirs) }, (tried) => SLOT_KEYS.reduce((sum, slot) => {
    const id = tried[slot], { maker } = PARTS[slot][id];
    if (slot === 'hull' || id === 'none') return sum;
    // The engines are the second maker's if at all possible: they are most of what there is to see.
    const whose = slot === 'engines' ? (maker === second ? -4 : 2) : makers.includes(maker) ? OURS : OTHERS;
    return sum + whose + newPrice(slot, id) / CREDITS[league] + whims[slot][id];
  }, misfit(specOf(tried, { kit: kitWith(tried) }), goal, SLACK)));
  const livery = { base, accent: from?.paint.accent ?? accent, trim, pattern: from?.paint.pattern ?? pick(PATTERNS), number: from?.paint.number ?? 2 + Math.floor(r() * 97),
    font: pick(['stencil', 'race']), metal: Math.round((0.2 + r() * 0.35) * 20) / 20, wear: 0.5 };
  return { name: mashName(seed, { league, from }).name, spec: specOf(parts, { kit: kitWith(parts), livery }), makers };
}
