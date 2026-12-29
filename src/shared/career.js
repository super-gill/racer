/**
 * The career: one save that holds the garage (garage.js: credits, parts, the junk yard) and everything
 * that lasts from race to race: damage and wear, your crew and home track, and what you have won.
 *
 * Damage is permanent. A race has three damage zones (damage.js): two engines and the cockpit. When it
 * is over, what the zones lost comes off the condition of the parts in them, and the next race starts
 * from there (startCondition in parts.js). Repairs cost credits (garage.js).
 *
 * A destroyed pod is towed home. Parts in the zone that took the crash can hit zero and are scrapped,
 * TOW_SCRAP_MAX at most; everything else comes back badly worn but repairable. With parts missing the
 * pod can't race until they are replaced, so the scrap dealer always lends a Backyard pod (LOANER_SPEC):
 * free, nothing on it is yours to repair, but the dealer keeps half the prize money. A pod destroyed in a
 * cup sits out the rest of it, and you carry on in your spare pod or the loaner, unless you repair it fully (cupPod).
 *
 * Road machines: what can be done to one is in roadWork.js, and the events it opens (specials.js) go on the calendar here (joinSpecial).
 *
 * On the road: between a championship's races (season.js onRoad) you have the road garage. You can repair, and change what
 * is on the pod for the few spare parts you packed, as long as it still meets the entry rules (canFit). From the
 * SPARE_FROM league up you can bring one of your other pods as well, and race it if the first is destroyed. The prize
 * money of its races is held until it is over. Until then the crew works on a tab when you are out of credits, up to
 * what coming third would pay (tabLimit). It comes out of your credits at the end, and what is left of it out of half
 * of each prize after that.
 *
 * Home track: where you are based (home), any track there is. Test runs are free there: you alone against the
 * clock, no prize, and the crew puts the pod back as it was. Anywhere else costs a fee for each visit. times keeps your best and latest
 * lap per track, so a change of parts can be judged on the stopwatch.
 *
 * Seasons: ranked events and championships, the ranking of 60 and the titles are in season.js. A career
 * holds the season under way; this file takes the entry fee and pays what an event earns.
 *
 * Running costs: after each career race you pay your crew (crew.js) and for your home track (payCosts). The basic
 * droids and the test track (FREE_TRACK) cost nothing, so nobody gets stuck: if the credits run out, you are back
 * to those, and an entry fee you can't pay comes out of what the event earns. The prices are in LEAGUES (season.js).
 *
 * Whole pods, yours, bought, won or lent, are in podBays.js, and the legendary ones in legends.js. Racing one of those
 * for itself, and meeting one in an ordinary race, are here (enterChallenge, legendGuest).
 *
 * Deals with makers and small sponsors are in deals.js. They pay after races in your own pod, and may cover bills
 * and entry fees here.
 *
 * Data only, no browser storage (client/careerStore.js keeps it), so the tests can run it.
 */
import { PARTS, SLOT_KEYS, COND_MIN, ROLL_MAX, ZONES, isSold, startCondition } from './parts.js';
import { sanitizeSpec, PRESETS } from './podPresets.js';
import { trackDef, isTrackId, KINDS } from './tracks.js';
import { cupDef, isCupId } from './cups.js';
import { specialDef, keyTo } from './specials.js';
import { hasModel } from './roadWork.js';
import { modelOf } from './roadMachines.js';
import { WORKS_PODS, legendDriver } from './racers.js';
import { LEGENDS, isBodySlot } from './legends.js';
import { givePod, giveLegend, hasLegend, makeActive, viewOf } from './podBays.js';
import { entryFaults, entryProblems } from './entry.js';
import { newGarage, sanitizeGarage, garageSpec, specWith, fittedItem, isFreePart, emptied, spareItems, awardRace, prizeFor, fixCost, fixEverything, repairItem, buyReplacement, addItem, fitItem, itemTitle, sellPrice, setCond } from './garage.js';
import { findOffer } from './shops.js';
import { YOU, newSeason, sanitizeSeason, scoreSeasonRace, startEvent, skipEvent, eventEntry, entryFee, trackLeague, leagueOf, isAway, onRoad, isOpen, eventInfo, eventPay, enterSpecial, specialState, signUp, pullOut, turnDown, callOut, LEAGUES } from './season.js';
import { canSign, clash, isLate, lastDay, nextAt, nextEvent } from './calendar.js';
import { CREWS, crewDef } from './crew.js';
import { newMail, savedMail, runsOut } from './inbox.js';
import { loadLot, openLot, turnLot } from './usedLot.js';
import { newDeals, loadDeals, billsPaid, sponsorFee, paySponsors, noteRace, settleDeal, podiumBonus, isSealed, feePayer } from './deals.js';

export const CAREER_VERSION = 3;       // 1 was the garage save (credits, parts and shop only), 2 was before hulls (oldSaves.js)
/** Every race takes this much off every fitted part, however cleanly you drive. */
export const RACE_WEAR = 0.02;
/** The most parts one crash can scrap. */
export const TOW_SCRAP_MAX = 2;
/** Your share of the prize money in the loaner. */
export const LOANER_SHARE = 0.5;

/** The test track: practice there is free, and so is being based there. Everybody starts there. */
export const FREE_TRACK = 'mirror';

/** How worn the loaner is: enough to be a little slower than the pod a career starts with. */
const LOANER_COND = 0.78;

/** The scrap dealer's loaner. Always the same pod, always patched up to the same state between races. */
export const LOANER_SPEC = sanitizeSpec({
  parts: { engines: 'frankenjet', compressor: 'low', intakes: 'bellmouth', nozzle: 'stovepipe', flaps: 'thermostat', airBrakes: 'doors',
    fins: 'scrap', hull: 'tractor', tank: 'standard' },
  rolls: { engines: 4127, nozzle: 3306, airBrakes: 777, fins: 1408, hull: 66 },
  livery: { base: '#7a6a55', accent: '#b8a47e', trim: '#3a2a1e', pattern: 'split', number: 13, font: 'stencil', metal: 0.2, wear: 1 },
  cond: Object.fromEntries(SLOT_KEYS.map((slot) => [slot, LOANER_COND])),
});

const round2 = (v) => Math.round(v * 100) / 100;
const isCount = (v) => Number.isInteger(v) && v >= 0;
const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

const newTally = () => ({ races: 0, podiums: 0, wins: 0 });
const newRecord = () => ({ ...newTally(), kinds: {}, cups: {} });

/** Championship prizes: given are the ones whose first win has paid out, owed are the parts still to choose (championship ids). */
const newPrizes = () => ({ given: [], owed: [] });

/** A career is a garage plus a record of results, your home track, your crew, your test times, the season, its prizes, what you owe your crew (tab), your deals and the used lot (usedLot.js). */
function withCareer(garage, record = newRecord(), home = FREE_TRACK, crew = CREWS[0].id, times = {}, season = newSeason(), prizes = newPrizes()) {
  const c = { ...garage, v: CAREER_VERSION, record, home, crew, times, season, prizes, tab: 0, ...newDeals(), lot: [], mail: newMail() };
  openLot(c);
  return c;
}

export const newCareer = (shopSeed) => withCareer(newGarage(shopSeed));

/** Can this build read the save? (null, a list or a save from a newer version: no.) */
export const isCareerSave = (raw) => isObject(raw) && [1, 2, CAREER_VERSION].includes(raw.v);

/**
 * A safe career from a saved one. A version 1 save (the garage on its own) keeps its credits, parts,
 * shop and look, and starts an empty record. One from before seasons joins the ranking in 60th. Anything
 * unreadable starts a new career.
 */
export function sanitizeCareer(raw) {
  if (!isCareerSave(raw)) return newCareer();
  const garage = sanitizeGarage(raw);
  if (raw.v === 1) return withCareer(garage);
  const strings = (list) => [...new Set((Array.isArray(list) ? list : []).filter((s) => typeof s === 'string' && s.length <= 40))];
  const season = sanitizeSeason(raw.season);
  const tally = (t) => Object.fromEntries(Object.keys(newTally()).map((k) => [k, isCount(t?.[k]) ? t[k] : 0]));
  /** @type {any} */
  const record = { ...tally(raw.record), kinds: {}, cups: {} };
  for (const [kind, t] of Object.entries(isObject(raw.record?.kinds) ? raw.record.kinds : {})) if (Object.hasOwn(KINDS, kind)) record.kinds[kind] = tally(t);
  for (const [id, t] of Object.entries(isObject(raw.record?.cups) ? raw.record.cups : {})) if (isCupId(id) || specialDef(id)) record.cups[id] = tally(t);
  const times = {};
  for (const [id, t] of Object.entries(isObject(raw.times) ? raw.times : {})) {
    if (isTrackId(id) && isTime(t?.best) && isTime(t?.last)) times[id] = { best: Math.min(t.best, t.last), last: t.last };
  }
  const cups = (list) => strings(list).filter((id) => isCupId(id));
  const given = cups(raw.prizes?.given);
  const prizes = { given, owed: cups(raw.prizes?.owed).filter((id) => given.includes(id) && cupDef(id).first?.pick) };
  const c = withCareer(garage, record, isTrackId(raw.home) ? raw.home : FREE_TRACK, crewDef(raw.crew).id, times, season, prizes);
  c.tab = isCount(raw.tab) ? raw.tab : 0;
  loadDeals(c, raw);
  c.mail = savedMail(raw.mail);
  loadLot(c, raw.lot);
  grantPrizes(c);                          // a championship won before there were prizes pays out now
  return c;
}

const isTime = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;

/** What a track costs after each career race if it is your home. */
export const homeCost = (id) => (id === FREE_TRACK ? 0 : trackLeague(id).base);
/** What a practice visit to a track costs you. */
export const visitCost = (c, id) => ([c.home, FREE_TRACK].includes(id) ? 0 : trackLeague(id).visit);

/** Makes a track your home track. Returns false if there is no such track. */
export function setHome(c, id) {
  if (!isTrackId(id)) return false;
  c.home = id;
  return true;
}

/** Hires a crew (crew.js) in place of the one you have. Returns false if there is no such crew. */
export function hireCrew(c, id) {
  if (!CREWS.some((crew) => crew.id === id)) return false;
  c.crew = id;
  return true;
}

/** Pays for a practice visit. Returns false, and takes nothing, if you can't afford it. */
export function payVisit(c, id) {
  const cost = visitCost(c, id);
  if (cost > c.credits) return false;
  c.credits -= cost;
  return true;
}

/**
 * After a career race: your crew's wage, then your home track. What you can't pay in full you lose, and nothing is
 * taken for it: back to the basic droids, or to the test track. In a championship it goes on the tab first.
 * The maker you fly for may pay some of it. Returns { crew, home, lost }: the credits each took, and what you lost, in words.
 */
function payCosts(c) {
  const lost = [];
  const pay = (cost, what, drop) => {
    if (cost <= budget(c)) { onTab(c, () => { c.credits -= cost; }); return cost; }
    lost.push(what);
    drop();
    return 0;
  };
  const { wage, name } = crewDef(c.crew), rent = homeCost(c.home), off = billsPaid(c, wage, rent);
  const crew = pay(wage - off.crew, `the ${name.toLowerCase()}`, () => { c.crew = CREWS[0].id; });
  const home = pay(rent - off.home, `your base at ${trackDef(c.home).name}`, () => { c.home = FREE_TRACK; });
  return { crew, home, lost };
}

/** What the crew will put on the tab in all: what coming third in every race and in the championship would pay. 0 at home. */
export function tabLimit(c) {
  if (!isAway(c.season)) return 0;
  const { tracks, prize } = eventInfo(nextEvent(c.season));
  return tracks.length * prizeFor(3, false, null, eventPay(c.season).win) + prize[2];
}
/** What you can spend on repairs and wages now: your credits, and at a championship what the crew will still put on the tab. */
export const budget = (c) => c.credits + Math.max(0, tabLimit(c) - c.tab);

/** Does something that costs credits with all of your budget to spend. Your own credits go first, the rest on the tab. Returns what it returned. */
function onTab(c, spend) {
  const trust = budget(c) - c.credits;
  c.credits += trust;
  const result = spend();
  const used = Math.max(0, trust - c.credits);
  c.credits = Math.max(0, c.credits - trust);
  c.tab += used;
  return used && result?.text ? { ...result, text: `${result.text} (${used} cr of it on the tab)` } : result;
}

/** Repairs one part, fills an empty slot with a reconditioned stock part, or fixes all of the pod: garage.js repairItem, buyReplacement and fixEverything, on the tab if need be. */
export const repairPart = (c, id) => onTab(c, () => repairItem(c, id));
export const replacePart = (c, slot) => onTab(c, () => buyReplacement(c, slot));
export const fixPod = (c) => onTab(c, () => fixEverything(c));

/** Pays off the tab from your credits, up to this much. Returns the credits taken. */
function payTab(c, most) {
  const taken = Math.min(c.tab, c.credits, most);
  c.tab -= taken;
  c.credits -= taken;
  return taken;
}

/**
 * Starts the next season event, or carries on with the one under way. A new one takes its entry fee; what you can't
 * pay now comes out of what the event earns. A maker or a small sponsor may pay it for you.
 */
export function enterEvent(c, rand = Math.random) {
  if (c.season.run) return c.season.run;
  const due = entryFee(c.season), fee = due && sponsorFee(c) ? 0 : due, paid = Math.min(fee, c.credits), run = startEvent(c.season, rand);
  c.credits -= paid;
  run.owes = fee - paid;
  return run;
}

/** Takes what is owed of an entry fee out of some winnings. Returns the credits taken. */
function takeFee(c, run, winnings) {
  const taken = Math.min(run?.owes ?? 0, winnings);
  if (taken) { run.owes -= taken; c.credits -= taken; }
  return taken;
}

/**
 * Notes a test run's best lap (a sprint's one run counts as its lap). Returns { best, last }: your best lap
 * and the latest run's as they were before this one, or null on your first run there.
 */
export function recordTest(c, id, lap) {
  const before = c.times[id] ?? null;
  c.times[id] = { best: Math.min(lap, before?.best ?? lap), last: lap };
  return before;
}

/** Adds one result to a tally. */
function count(tally, place, out) {
  tally.races++;
  if (!out && place <= 3) tally.podiums++;
  if (!out && place === 1) tally.wins++;
}

/**
 * Takes a race's damage and wear off the fitted parts.
 *   end     the zones' condition when the race ended for you: { engineL, engineR, cockpit }, 0 to 1
 *   wrecked the zone that took the crash if the pod was destroyed ('engineL' | 'engineR' | 'cockpit'), or null
 * Both engines are one part in the garage, so it takes the average of the two. Pit crew repairs can only
 * cancel this race's damage: a pod never comes home better than it left. A part on loan is put right by its maker.
 * A hull is never scrapped, however bad it is: it is what gets towed home.
 * Returns { worn: [{ slot, part, name, from, to }], scrapped: [{ slot, part, name }], refitted: [{ slot, part, name }] }.
 */
export function applyDamage(c, { end, wrecked = null }, rand = Math.random) {
  const start = startCondition(garageSpec(c));
  const lost = {
    engine: Math.max(0, start.engine - (end.engineL + end.engineR) / 2),
    cockpit: Math.max(0, start.cockpit - end.cockpit),
  };
  const wreckedZone = wrecked && (wrecked === 'cockpit' ? 'cockpit' : 'engine');
  const report = { worn: [], scrapped: [], refitted: [] };
  const gone = [];
  for (const [zone, slots] of Object.entries(ZONES)) {
    for (const slot of Object.keys(slots)) {
      const item = fittedItem(c, slot);
      if (!item || item.loan) continue;
      const from = item.cond;
      let to = from - RACE_WEAR - lost[zone];
      if (wreckedZone) to -= zone === wreckedZone ? 0.3 + 0.55 * rand() : 0.1 + 0.25 * rand();
      if (zone === wreckedZone && to <= 0 && !item.bound && slot !== 'hull') gone.push({ item, to });
      setCond(item, Math.max(COND_MIN, to));
      item.used = true;
      if (item.cond < from) report.worn.push({ slot, part: item.part, name: itemTitle(item), from, to: item.cond });
    }
  }
  // The worst hit are scrapped; past the limit the crew saves what it can.
  for (const { item } of gone.sort((a, b) => a.to - b.to).slice(0, TOW_SCRAP_MAX)) {
    c.items = c.items.filter((it) => it !== item);
    report.worn = report.worn.filter((w) => w.slot !== item.slot);
    report.scrapped.push({ slot: item.slot, part: item.part, name: itemTitle(item) });
    // A spare off the rack goes straight on, if you have one.
    const spare = sparesHere(c, item.slot).sort((a, b) => b.cond - a.cond)[0];
    c.fitted[item.slot] = spare?.id ?? emptied(item.slot);
    if (spare) report.refitted.push({ slot: spare.slot, part: spare.part, name: itemTitle(spare) });
  }
  return report;
}

/** The crew puts right its share of what a race took off each part still on the pod. Changes the report to match. */
function mend(c, report) {
  const { mends } = crewDef(c.crew);
  if (!mends) return;
  for (const w of report.worn) {
    const item = fittedItem(c, w.slot);
    setCond(item, w.to + (w.from - w.to) * mends);
    w.to = item.cond;
  }
}

/** The spares you can get at: the whole rack at home, what you packed at a championship. */
export const sparesHere = (c, slot = null) => (isAway(c.season) ? packedItems(c).filter((it) => !slot || it.slot === slot) : spareItems(c, slot));

/**
 * Settles a career race once it is over for you: damage (unless it was the loaner) and what the crew mends of it,
 * prize money, running costs, the shop's restock and the record.
 *   loaner      raced the scrap dealer's pod
 *   abandoned   quit or restarted part way: the damage stays, but no prize and it doesn't count
 *   win         what a win pays in your league (season.js), instead of the difficulty's rate
 *   season      a race of the season event under way: what is owed of its entry fee comes out of the prize. A
 *               championship holds the prize until it is over (payEvent)
 *   place, out, difficulty, track, end, wrecked   how it went (see prizeFor and applyDamage)
 * Returns { prize, held, restocked, damage, costs, fee, tab }: held whether the prize is still to come, tab what went on
 * an old tab, damage is applyDamage's report, or null in the loaner, costs what
 * payCosts took, or null if abandoned, fee what the entry fee took, and sponsors what paySponsors paid (null in the loaner: their names aren't on it).
 * @param {any} c the career
 * @param {{ loaner?: boolean, abandoned?: boolean, season?: boolean, place?: number, out?: boolean, difficulty?: string, win?: number | null,
 *   track?: string, end?: Record<string, number>, wrecked?: string | null }} how
 * @param {{ rand?: () => number, shopSeed?: number }} [fixed] set by the tests, random otherwise
 */
export function settleRace(c, { loaner = false, abandoned = false, season = false, place, out, difficulty, win, track, end, wrecked = null }, { rand, shopSeed } = {}) {
  const damage = loaner ? null : applyDamage(c, { end, wrecked }, rand);
  if (abandoned) return { prize: 0, held: false, restocked: false, damage, costs: null, fee: 0, tab: 0, sponsors: null };
  if (damage) mend(c, damage);
  const held = season && isAway(c.season);
  const { prize, restocked } = awardRace(c, { place, out, difficulty, win, share: loaner ? LOANER_SHARE : 1, hold: held }, shopSeed);
  if (restocked) turnLot(c);
  if (held) c.season.run.purse += prize;
  count(c.record, place, out);
  for (const kind of trackDef(track).kinds) count(c.record.kinds[kind] ??= newTally(), place, out);
  const fee = season && !held ? takeFee(c, c.season.run, prize) : 0, tab = held ? 0 : payTab(c, Math.floor(prize / 2));
  const sponsors = loaner ? null : paySponsors(c, { place, out, wrecked });
  return { prize, held, restocked, damage, fee, tab, sponsors, costs: payCosts(c) };
}

/** Records a finished cup, or an event your machine opened, and pays its prize for your final place. loaner: any round was in the loaner. */
export function settleCup(c, id, place, loaner = false) {
  const cup = specialDef(id) ?? cupDef(id);
  const prize = Math.round((cup.prize[place - 1] ?? 0) * (loaner ? LOANER_SHARE : 1));
  c.credits += prize;
  c.earned += prize;
  count(c.record.cups[cup.id] ??= newTally(), place, false);
  return prize;
}

/**
 * Scores a race of the season event under way (order: see season.js scoreSeasonRace). Returns null while it
 * has more races to come, or what it came to: season.js settleEvent's result plus prize, the credits it paid
 * (a championship's), purse, the prize money of its races, tab, what your crew's tab took, fee, what was taken from it for the entry fee, and gift, the prize that isn't money
 * (words, or null), and deal, what it meant to the maker you fly for (sentences). A season's bonus for winning the league is paid too. An entry fee still not paid is let go.
 */
export function scoreLeagueRace(c, order, rand) {
  const { run } = c.season, pay = podiumBonus(c);
  if (!isOpen(nextEvent(c.season))) noteRace(c, order.some((e) => e.key === YOU && e.dnf));
  const done = scoreSeasonRace(c.season, order, rand);
  return done && payEvent(c, done, pay, rand, run);
}

/**
 * Lets the next season event go by. Returns the same as scoreLeagueRace. One you signed up for you pull out of (leaveEvent), and
 * if there are others before it the calendar stays where it is: null. One your machine opened is only taken off it, for later: null too.
 */
export function skipLeagueEvent(c, rand) {
  const s = c.season, event = nextEvent(s), at = nextAt(s), first = at === s.at || !event.in, how = event.in ? leaveEvent(c, event) : null;
  if (!first || (event.special && how?.how === 'free')) return null;
  const pay = podiumBonus(c);
  return payEvent(c, skipEvent(s, rand, at), pay, rand);
}

/* ---------- Signing up ---------- */

/** What not turning up for an event would cost now: its entry fee, as far as you have it, unless somebody else pays those. For a showdown it is the stake you have handed over. */
export const dnsCost = (c, event) => (event.duel ? event.stake : feePayer(c, event) ? 0 : Math.min(c.credits, entryFee(c.season, event)));

/** Pulls out of an event you signed up for. Too late, it is a DNS, and the entry fee is gone. { ok, how: 'free' | 'dns', cost, text }. */
export function leaveEvent(c, event) {
  const cost = dnsCost(c, event), how = pullOut(c.season, event), { name } = eventInfo(event);
  if (!how) return { ok: false, how, cost: 0, text: 'You can\'t pull out of that now' };
  if (event.duel) {
    if (how === 'free') c.credits += event.stake;
    return { ok: true, how, cost: how === 'free' ? 0 : cost, text: how === 'free' ? `The showdown is off, and you have your ${cost} cr back` : `Showdown: DNS, and your ${cost} cr is gone` };
  }
  if (how === 'free') return { ok: true, how, cost: 0, text: `You are out of the ${name}` };
  c.credits -= cost;
  return { ok: true, how, cost, text: `${name}: DNS${cost ? `, and the ${cost} cr entry fee is gone` : ''}` };
}

/** Why you can't pay for a showdown, or null: the stake, and what leaving the event it clashes with would cost you. */
export function stakeTrouble(c, event) {
  if (!event.duel || event.in) return null;
  const other = clash(c.season, event), lost = other && isLate(c.season, other) ? dnsCost(c, other) : 0;
  return c.credits < event.stake + lost ? `You don't have the ${event.stake + lost} cr it takes` : null;
}

/** Turns a showdown down, which costs nothing. { ok, text }. */
export const declineDuel = (c, event) => (turnDown(c.season, event) ? { ok: true, text: 'You turned it down' } : { ok: false, text: 'There is nothing to turn down' });

/** Signs you up for an event, and out of the one it clashes with. A showdown takes your stake now. { ok, text }. */
export function joinEvent(c, event) {
  if (!canSign(c.season, event)) return { ok: false, text: 'You can\'t sign up for that now' };
  const short = stakeTrouble(c, event);
  if (short) return { ok: false, text: short };
  const other = clash(c.season, event), left = other && leaveEvent(c, other);
  signUp(c.season, event);
  if (event.duel) c.credits -= event.stake;
  return { ok: true, text: `${event.duel ? `It is on, for ${event.stake} cr` : `Signed up: ${eventInfo(event).name}`}${left ? `. ${left.text}` : ''}` };
}

/**
 * What going to an event you signed up for would let go by: every event before it that you could still race, as
 * [{ event, how, cost }]. how: 'dns' or 'free' for one you signed up for, which you would be pulled out of, 'offer' for a
 * showdown you haven't answered, one on the event's own day too, and 'missed' for the rest. cost: the credits a DNS takes.
 */
export function goesBy(c, event) {
  const s = c.season;
  if (s.run) return [];
  const offer = runsOut(s, event), end = s.calendar.indexOf(event);
  return s.calendar.filter((e, i) => e !== event && ((e === offer) || (i >= s.at && i < end && !e.dns && (e.duel || lastDay(e) < event.day)))).map((e) => {
    const how = e.in ? (isLate(s, e) ? 'dns' : 'free') : e.duel ? 'offer' : 'missed';
    return { event: e, how, cost: how === 'dns' ? dnsCost(c, e) : 0 };
  });
}

/** Makes an event you signed up for the next one, by pulling out of the ones before it. { ok, text }. */
export function goToEvent(c, event) {
  if (!event.in) return { ok: false, text: 'You aren\'t signed up for that' };
  const left = goesBy(c, event).filter(({ how }) => how === 'dns' || how === 'free').map((e) => leaveEvent(c, e.event).text);
  return { ok: true, text: left.join('. ') };
}

/** One ranked event win in this many also brings a used part. */
const PART_CHANCE = 3;

/** podium: what a maker pays for one, in the league the event was in (deals.js). */
function payEvent(c, done, podium, rand = Math.random, run = null) {
  if (run?.spared) makeActive(c, run.spared);               // the pod you came in goes back on the stands
  const series = done.cup ?? done.special, prize = series && done.place ? settleCup(c, series, done.place, done.loaner) : 0;
  const bonus = done.season?.bonus ?? 0, purse = run?.purse ?? 0;
  c.credits += bonus + purse;
  c.earned += bonus + purse;
  const fee = takeFee(c, run, prize + bonus + purse), tab = series && run ? payTab(c, Infinity) : 0;
  if (done.duel) {
    const back = { won: 2, drawn: 1, lost: 0 }[done.duel.how] * done.duel.stake;
    c.credits += back;
    if (done.duel.how === 'won') c.earned += done.duel.stake;
  }
  if (done.place && !done.season) callOut(c.season, { credits: c.credits, races: c.record.races }, rand);
  let gift = grantPrizes(c);
  if (!done.cup && done.place === 1 && done.points && rand() < 1 / PART_CHANCE) {
    // done.season: the event ended the season, so the league you won it in is the one before.
    const { makers } = LEAGUES[done.season?.league ?? leagueOf(c.season)];
    const parts = SLOT_KEYS.flatMap((slot) => partsBy(slot, makers));
    const { slot, part } = parts[Math.floor(rand() * parts.length)];
    addItem(c, { slot, part, cond: round2(0.6 + 0.3 * rand()), roll: 1 + Math.floor(rand() * ROLL_MAX) });
    gift = `a used ${PARTS[slot][part].name}`;
  }
  return { ...done, prize, purse, fee, tab, gift, deal: settleDeal(c, done, podium) };
}

/** The parts these makers sell for a slot: [{ slot, part }]. The free "None" options aren't parts, and a hull is a pod, not a part to give away. */
const partsBy = (slot, makers) => Object.keys(PARTS[slot]).filter((id) => slot !== 'hull' && isSold(slot, id) && makers.includes(PARTS[slot][id].maker)).map((part) => ({ slot, part }));

/** Pays out the first win of every championship you have won and not had the prize for. Returns the last one in words, or null. */
function grantPrizes(c) {
  let words = null;
  for (const { title: id } of c.season.won) {
    // The legendary pod is there for everyone who has won its championship, also from before it was the prize.
    if (isCupId(id) && cupDef(id).first.legend && giveLegend(c, cupDef(id).first.legend)) words = cupDef(id).first.text;
    const first = isCupId(id) && !c.prizes.given.includes(id) ? cupDef(id).first : null;
    if (!first) continue;
    c.prizes.given.push(id);
    words = first.text;
    if (first.pick) c.prizes.owed.push(id);
    else if (first.part) addItem(c, { ...first.part, cond: 1 });
    else if (first.pod) givePod(c, first.pod.name, PRESETS[first.pod.name] ?? WORKS_PODS[first.pod.name], first.pod.cond);
  }
  return words;
}

/** The parts to choose from for a prize you are owed: [{ slot, part }], by slot. Not Backyard ones, whose roll you couldn't see. */
export function prizeChoices(cupId) {
  const { pick } = cupDef(cupId).first;
  return SLOT_KEYS.flatMap((slot) => partsBy(slot, pick === 'any' ? ['garrison', 'deepcut', 'vellani'] : [pick]));
}

/** Takes a part as the prize you are owed for a championship. { ok, text, item }. */
export function choosePrize(c, cupId, slot, part) {
  if (!c.prizes.owed.includes(cupId) || !prizeChoices(cupId).some((p) => p.slot === slot && p.part === part)) return { ok: false, text: 'That is not one of your prizes' };
  c.prizes.owed = c.prizes.owed.filter((id) => id !== cupId);
  return { ok: true, text: `${PARTS[slot][part].name} is yours. It is on the rack`, item: addItem(c, { slot, part, cond: 1 }) };
}

/** Slots with nothing in them because the part was scrapped. The pod can't race until they are filled. */
export const missingSlots = (c) => SLOT_KEYS.filter((slot) => !fittedItem(c, slot) && !(c.fitted[slot] === 'none' && isFreePart(slot, 'none')));
export const canRace = (c) => missingSlots(c).length === 0;

/**
 * The pod for the next race of a cup: 'garage' or 'loaner'.
 *   picked  the pod you entered the cup with
 *   wrecked your own pod was destroyed earlier in this cup: it doesn't race until everything on it is fixed
 *   entry   what a pod must meet to enter (season.js eventEntry): your own stays out if it doesn't
 */
export function cupPod(c, { picked = 'garage', wrecked = false, entry = null } = {}) {
  return picked === 'loaner' || !canRace(c) || (wrecked && fixCost(c) > 0) || (entry && entryProblems(garageSpec(c), entry).length) ? 'loaner' : 'garage';
}

/* ---------- On the road ---------- */

/** The most spare parts you can pack for a championship. 0 would leave repairs and setup changes only. */
export const PACK_MAX = 3;
/** The lowest league where a spare pod may come along (LEAGUES in season.js). */
export const SPARE_FROM = 1;

/** The spare parts packed for the next championship, or with you at it. */
export const packedItems = (c) => spareItems(c).filter((it) => c.season.pack.parts.includes(it.id));

/** Packs a spare part, or puts it back on the rack. { ok, text }. */
export function packPart(c, id) {
  const { pack } = c.season, item = spareItems(c).find((it) => it.id === id), packed = packedItems(c).map((it) => it.id);
  if (!item || onRoad(c.season)) return { ok: false, text: 'You can only pack at home' };
  if (packed.includes(id)) { pack.parts = packed.filter((p) => p !== id); return { ok: true, text: `${itemTitle(item)}: back on the rack` }; }
  if (packed.length >= PACK_MAX) return { ok: false, text: `There is only room for ${PACK_MAX} parts` };
  pack.parts = [...packed, id];
  return { ok: true, text: `Packed: ${itemTitle(item)}` };
}

/** Why one of your other pods can't come along as the spare to the next championship, or null if it can. */
export function spareTrouble(c, id) {
  const pod = c.parked.find((p) => p.id === id);
  if (!pod) return 'You don\'t have that frame';
  if (leagueOf(c.season) < SPARE_FROM) return `Spare frames are allowed from the ${LEAGUES[SPARE_FROM].name} up.`;
  if (c.deal && c.deal.kind !== 'cash') return 'While you fly a maker\'s parts or its frame, you race no other.';
  const view = viewOf(c, id);
  if (missingSlots(view).length) return 'It has empty slots.';
  return entryProblems(garageSpec(view), eventEntry(c.season)).join(' ') || null;
}

/** Names one of your other pods as the spare for the next championship, or none (null). { ok, text }. */
export function packPod(c, id) {
  const why = onRoad(c.season) ? 'You can only pack at home' : id && spareTrouble(c, id);
  if (why) return { ok: false, text: why };
  c.season.pack.spare = id;
  return { ok: true, text: id ? `${c.parked.find((p) => p.id === id).name} comes along as your spare` : 'No spare frame' };
}

/** The spare pod you brought, if it could still race for you: { id, name, ... }, or null. Not once you have changed to it. */
export const sparePod = (c) => (c.season.run?.spared || !c.season.pack.spare || spareTrouble(c, c.season.pack.spare) ? null : c.parked.find((p) => p.id === c.season.pack.spare));

/** Can you change to the spare pod now? Only once your own has been destroyed, or has a slot it can't fill. */
export const spareReady = (c) => onRoad(c.season) && (c.season.run.wrecked || !canRace(c)) && !!sparePod(c);

/** Your spare pod races the rest of the championship. The other waits, as it is, until you are home. { ok, text }. */
export function switchToSpare(c) {
  if (!spareReady(c)) return { ok: false, text: 'The spare is for when your own frame is destroyed' };
  const { run } = c.season, { id, name } = sparePod(c);
  run.spared = c.pod.id;
  run.wrecked = false;
  makeActive(c, id);
  return { ok: true, text: `${name} races the rest of the championship` };
}

/**
 * Can this go in a slot now? item: a part with its cond and roll, or 'none'. What is part of a legendary pod never comes off. A maker's sealed engine stays on.
 * On the road it has to be a part you packed, and the pod has to meet the entry rules with it, or at least come closer to
 * them: after a crash the wrong part may be all there was. An empty slot takes anything.
 */
export function canFit(c, slot, item) {
  if (isBodySlot(c.pod?.body, slot)) return false;
  if (isSealed(c, slot)) return item?.loan === true;
  if (!onRoad(c.season)) return true;
  if (item !== 'none' && !packedItems(c).some((it) => it.id === item.id)) return false;
  if (c.fitted[slot] === null) return true;
  const entry = eventEntry(c.season), after = entryFaults(specWith(c, slot, item), entry);
  return !after.length || after.length < entryFaults(garageSpec(c), entry).length;
}

/** Fits a part you own (or 'none'), if you can now (canFit). On the road the one that comes off is packed in its place. Returns false if you can't. */
export function fitPart(c, slot, id) {
  const item = id === 'none' ? id : c.items.find((it) => it.id === id), off = c.fitted[slot], { pack } = c.season;
  if (!item || !canFit(c, slot, item) || !fitItem(c, slot, id)) return false;
  if (onRoad(c.season)) pack.parts = [...pack.parts.filter((p) => p !== id), ...(off && off !== 'none' && off !== id ? [off] : [])];
  return true;
}

/**
 * Trades the garage pod's hull in for one that is for sale (an offer's id, shops.js). Its parts, paint and name stay; what
 * the old hull is worth comes off the price. { ok, text }.
 */
export function tradeHull(c, id) {
  const offer = findOffer(c, id), old = fittedItem(c, 'hull');
  if (offer?.slot !== 'hull') return { ok: false, text: 'That hull has gone' };
  if (modelOf(old?.part)) return { ok: false, text: 'A road machine is its hull. Its race bodywork is on the frames page' };
  if (!old || old.loan || onRoad(c.season) || !canFit(c, 'hull', offer)) return { ok: false, text: 'This frame has to keep its hull for now' };
  const price = tradePrice(c, offer);
  if (price > c.credits) return { ok: false, text: `Not enough credits: it costs ${price} cr with yours traded in` };
  c.credits -= price;
  c.shop.stock = c.shop.stock.filter((l) => l.id !== id);
  const item = addItem(c, offer);
  c.fitted.hull = item.id;
  c.items = c.items.filter((it) => it !== old);
  return { ok: true, item, text: `${itemTitle(item)} for ${price} cr and your ${itemTitle(old)}` };
}
/** What a hull for sale costs with the garage pod's traded in. Below nothing, they pay you. */
export const tradePrice = (c, offer) => offer.price - sellPrice(fittedItem(c, 'hull'));

/* ---------- Events your machines open ---------- */

/** Why you can't enter one of these events (specials.js) now, or null if you can. Whether your frame may race in it is another matter: entry.js. */
export function specialTrouble(c, id) {
  const def = specialDef(id);
  if (!hasModel(c, def.opens)) return `You need ${keyTo(def)} to be let in.`;
  const state = specialState(c.season, id);
  if (state === 'done') return 'Raced this season. It is held again next season.';
  return state === 'in' ? 'You are signed up for it.' : c.season.run ? 'Finish the event you are in first.' : null;
}

/** Signs up for one: it goes on the calendar on the next weekend that is free. { ok, text, event }. */
export function joinSpecial(c, id) {
  const why = specialTrouble(c, id), event = why ? null : enterSpecial(c.season, id);
  if (!event) return { ok: false, text: why ?? 'There is no weekend left for it this season' };
  return { ok: true, text: `Signed up: ${specialDef(id).name}`, event };
}

/* ---------- Racing the legendary pods ---------- */

/** The legendary pods you could still win in a race of their own, easiest to pay for first: their ids. */
export const openChallenges = (c) => Object.keys(LEGENDS).filter((id) => LEGENDS[id].challenge && !hasLegend(c, id))
  .sort((a, b) => LEGENDS[a].challenge.fee - LEGENDS[b].challenge.fee);

/**
 * Pays for a race against a legendary pod: any league, any pod of yours, no limits, but not the loaner. { ok, text }.
 */
export function enterChallenge(c, id) {
  if (!openChallenges(c).includes(id)) return { ok: false, text: 'It has nobody to race' };
  if (!canRace(c)) return { ok: false, text: 'Your frame can\'t race until its empty slots are filled' };
  const { fee } = LEGENDS[id].challenge;
  if (fee > c.credits) return { ok: false, text: `Not enough credits: a try costs ${fee} cr` };
  c.credits -= fee;
  return { ok: true, text: `${LEGENDS[id].name} is waiting` };
}

/**
 * After that race: the damage is real, and the crew mends its share. No prize money, costs or sponsors. Won, the pod is yours.
 * Returns { damage, won }. end, wrecked: see applyDamage.
 * @param {any} c @param {string} id @param {{ won: boolean, end: Record<string, number>, wrecked?: string | null }} how
 */
export function settleChallenge(c, id, { won, end, wrecked = null }, rand = Math.random) {
  const damage = applyDamage(c, { end, wrecked }, rand);
  mend(c, damage);
  return { damage, won: won && giveLegend(c, id) };
}

/** One ordinary career race in this many has a guest, if one likes the track. */
const GUEST_CHANCE = 5;
/** A legendary pod you haven't won, come to race on this track for the show, or null. It takes no prize money from anybody. */
export function legendGuest(c, track, rand = Math.random) {
  const ids = Object.keys(LEGENDS).filter((id) => LEGENDS[id].guest.includes(track) && !hasLegend(c, id));
  return ids.length && rand() < 1 / GUEST_CHANCE ? legendDriver(ids[Math.floor(rand() * ids.length)]) : null;
}

/** A damage report in words, for the results screen: a list of short lines. */
export function damageLines(report) {
  const name = (p) => p.name;
  const lines = [];
  if (report.scrapped.length) lines.push(`Scrapped: ${report.scrapped.map(name).join(', ')}.`);
  if (report.refitted.length) lines.push(`Fitted from your spares: ${report.refitted.map(name).join(', ')}.`);
  const worst = [...report.worn].sort((a, b) => (b.from - b.to) - (a.from - a.to)).slice(0, 3);
  if (worst.length) {
    lines.push(`Worn: ${worst.map((w) => `${name(w)} ${pct(w.from)} to ${pct(w.to)}`).join(', ')}`
      + `${report.worn.length > worst.length ? ` and ${report.worn.length - worst.length} more` : ''}.`);
  }
  return lines;
}
const pct = (v) => `${Math.round(v * 100)}%`;
