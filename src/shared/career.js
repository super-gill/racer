/**
 * The career: one save that holds the garage (garage.js: credits, parts, the junk shop) and everything
 * that lasts from race to race: damage and wear, what has been unlocked and what you have won.
 *
 * Damage is permanent. A race has three damage zones (damage.js): two engines and the cockpit. When it
 * is over, what the zones lost comes off the condition of the parts in them, and the next race starts
 * from there (startCondition in parts.js). Repairs cost credits (garage.js).
 *
 * A destroyed pod is towed home. Parts in the zone that took the crash can hit zero and are scrapped,
 * TOW_SCRAP_MAX at most; everything else comes back badly worn but repairable. With parts missing the
 * pod can't race until they are replaced, so the scrap dealer always lends a Backyard pod (LOANER_SPEC):
 * free, nothing on it is yours to repair, but the dealer keeps half the prize money. A pod destroyed in a
 * cup sits out the rest of it, and you carry on in the loaner, unless you repair it fully (cupPod).
 *
 * Home track: one of your open tracks, picked by you (home). It is always open for test runs: you alone
 * against the clock, no prize, and the crew puts the pod back as it was. times keeps your best and latest
 * lap per track, so a change of parts can be judged on the stopwatch.
 *
 * Seasons: ranked events and championships, the ranking of 60 and the titles are in season.js. A career
 * holds the season under way; this file pays what an event earns and opens the tracks a new league brings.
 *
 * Data only, no browser storage (client/careerStore.js keeps it), so the tests can run it.
 */
import { PARTS, SLOT_KEYS, COND_MIN, ZONES, startCondition } from './parts.js';
import { sanitizeSpec } from './podPresets.js';
import { trackDef, isTrackId, KINDS } from './tracks.js';
import { cupDef, isCupId } from './cups.js';
import { newGarage, sanitizeGarage, garageSpec, fittedItem, isFreePart, awardRace, fixCost } from './garage.js';
import { newSeason, sanitizeSeason, scoreSeasonRace, skipEvent, leagueTracks, leagueOf } from './season.js';

export const CAREER_VERSION = 2;       // 1 was the garage save (credits, parts and shop only)
/** Every race takes this much off every fitted part, however cleanly you drive. */
export const RACE_WEAR = 0.02;
/** The most parts one crash can scrap. */
export const TOW_SCRAP_MAX = 2;
/** Your share of the prize money in the loaner. */
export const LOANER_SHARE = 0.5;

/** Tracks open at the start of a career. Each league you reach opens more, and they stay open. */
export const STARTING_TRACKS = leagueTracks(0);

/** The scrap dealer's loaner. Always the same pod, always patched up between races. */
export const LOANER_SPEC = sanitizeSpec({
  parts: { engines: 'frankenjet', compressor: 'low', intakes: 'bellmouth', nozzle: 'stovepipe', flaps: 'thermostat', airBrakes: 'doors',
    fins: 'scrap', rigging: 'bungee', cockpit: 'bucket', plating: 'scrap', tank: 'standard' },
  rolls: { engines: 4127, nozzle: 3306, airBrakes: 777, fins: 1408, rigging: 66, cockpit: 2025, plating: 3141 },
  flaps: { target: 0.55 },
  livery: { base: '#7a6a55', accent: '#b8a47e', trim: '#3a2a1e', pattern: 'split', number: 13, font: 'stencil', metal: 0.2, wear: 1 },
});

const round2 = (v) => Math.round(v * 100) / 100;
const isCount = (v) => Number.isInteger(v) && v >= 0;
const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

const newUnlocks = () => ({ tracks: [...STARTING_TRACKS], makers: [], specialists: [] });
const newTally = () => ({ races: 0, podiums: 0, wins: 0 });
const newRecord = () => ({ ...newTally(), kinds: {}, cups: {} });

/** A career is a garage plus unlocks, a record of results, your home track, your test times and the season. */
const withCareer = (garage, unlocks = newUnlocks(), record = newRecord(), home = null, times = {}, season = newSeason()) =>
  ({ ...garage, v: CAREER_VERSION, unlocks, record, home, times, season });

export const newCareer = (shopSeed) => withCareer(newGarage(shopSeed));

/** Can this build read the save? (null, a list or a save from a newer version: no.) */
export const isCareerSave = (raw) => isObject(raw) && (raw.v === 1 || raw.v === CAREER_VERSION);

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
  const unlocks = { tracks: strings([...leagueTracks(leagueOf(season)), ...strings(raw.unlocks?.tracks)]).filter(isTrackId),
    makers: strings(raw.unlocks?.makers), specialists: strings(raw.unlocks?.specialists) };
  const tally = (t) => Object.fromEntries(Object.keys(newTally()).map((k) => [k, isCount(t?.[k]) ? t[k] : 0]));
  const record = { ...tally(raw.record), kinds: {}, cups: {} };
  for (const [kind, t] of Object.entries(isObject(raw.record?.kinds) ? raw.record.kinds : {})) if (Object.hasOwn(KINDS, kind)) record.kinds[kind] = tally(t);
  for (const [id, t] of Object.entries(isObject(raw.record?.cups) ? raw.record.cups : {})) if (isCupId(id)) record.cups[id] = tally(t);
  const times = {};
  for (const [id, t] of Object.entries(isObject(raw.times) ? raw.times : {})) {
    if (isTrackId(id) && isTime(t?.best) && isTime(t?.last)) times[id] = { best: Math.min(t.best, t.last), last: t.last };
  }
  return withCareer(garage, unlocks, record, unlocks.tracks.includes(raw.home) ? raw.home : null, times, season);
}

const isTime = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;

/** Makes one of your open tracks your home track. Returns false if it isn't open to you. */
export function setHome(c, id) {
  if (!c.unlocks.tracks.includes(id)) return false;
  c.home = id;
  return true;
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
 * cancel this race's damage: a pod never comes home better than it left.
 * Returns { worn: [{ slot, part, from, to }], scrapped: [{ slot, part }], refitted: [{ slot, part }] }.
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
      if (!item) continue;
      const from = item.cond;
      let to = from - RACE_WEAR - lost[zone];
      if (wreckedZone) to -= zone === wreckedZone ? 0.3 + 0.55 * rand() : 0.1 + 0.25 * rand();
      if (zone === wreckedZone && to <= 0) gone.push({ item, to });
      item.cond = round2(Math.max(COND_MIN, to));
      item.used = true;
      if (item.cond < from) report.worn.push({ slot, part: item.part, from, to: item.cond });
    }
  }
  // The worst hit are scrapped; past the limit the crew saves what it can.
  for (const { item } of gone.sort((a, b) => a.to - b.to).slice(0, TOW_SCRAP_MAX)) {
    c.items = c.items.filter((it) => it !== item);
    report.worn = report.worn.filter((w) => w.slot !== item.slot);
    report.scrapped.push({ slot: item.slot, part: item.part });
    // A spare off the rack goes straight on, if you have one.
    const spare = c.items.filter((it) => it.slot === item.slot).sort((a, b) => b.cond - a.cond)[0];
    c.fitted[item.slot] = spare?.id ?? null;
    if (spare) report.refitted.push({ slot: spare.slot, part: spare.part });
  }
  return report;
}

/**
 * Settles a career race once it is over for you: damage (unless it was the loaner), prize money, the
 * shop's restock and the record.
 *   loaner      raced the scrap dealer's pod
 *   abandoned   quit or restarted part way: the damage stays, but no prize and it doesn't count
 *   place, out, difficulty, track, end, wrecked   how it went (see prizeFor and applyDamage)
 * Returns { prize, restocked, damage } where damage is applyDamage's report, or null in the loaner.
 */
export function settleRace(c, { loaner = false, abandoned = false, place, out, difficulty, track, end, wrecked = null }, { rand, shopSeed } = {}) {
  const damage = loaner ? null : applyDamage(c, { end, wrecked }, rand);
  if (abandoned) return { prize: 0, restocked: false, damage };
  const { prize, restocked } = awardRace(c, { place, out, difficulty, share: loaner ? LOANER_SHARE : 1 }, shopSeed);
  count(c.record, place, out);
  for (const kind of trackDef(track).kinds) count(c.record.kinds[kind] ??= newTally(), place, out);
  return { prize, restocked, damage };
}

/** Records a finished cup and pays its prize for your final place. loaner: any round was in the loaner. */
export function settleCup(c, cupId, place, loaner = false) {
  const cup = cupDef(cupId);
  const prize = Math.round((cup.prize[place - 1] ?? 0) * (loaner ? LOANER_SHARE : 1));
  c.credits += prize;
  c.earned += prize;
  count(c.record.cups[cup.id] ??= newTally(), place, false);
  return prize;
}

/**
 * Scores a race of the season event under way (order: see season.js scoreSeasonRace). Returns null while it
 * has more races to come, or what it came to: season.js settleEvent's result plus prize, the credits it paid
 * (a championship's prize and, at the end of a season, the bonus for winning the league), and opened, the
 * tracks a new league brings.
 */
export function scoreLeagueRace(c, order, rand) {
  const done = scoreSeasonRace(c.season, order, rand);
  return done && payEvent(c, done);
}

/** Lets the next season event go by. Returns the same as scoreLeagueRace. */
export const skipLeagueEvent = (c, rand) => payEvent(c, skipEvent(c.season, rand));

function payEvent(c, done) {
  const prize = done.cup && done.place ? settleCup(c, done.cup, done.place, done.loaner) : 0;
  const bonus = done.season?.bonus ?? 0;
  c.credits += bonus;
  c.earned += bonus;
  const opened = leagueTracks(leagueOf(c.season)).filter((id) => !c.unlocks.tracks.includes(id));
  c.unlocks.tracks.push(...opened);
  return { ...done, prize, opened };
}

/** Slots with nothing in them because the part was scrapped. The pod can't race until they are filled. */
export const missingSlots = (c) => SLOT_KEYS.filter((slot) => !fittedItem(c, slot) && !(c.fitted[slot] === 'none' && isFreePart(slot, 'none')));
export const canRace = (c) => missingSlots(c).length === 0;

/**
 * The pod for the next race of a cup: 'garage' or 'loaner'.
 *   picked  the pod you entered the cup with
 *   wrecked your own pod was destroyed earlier in this cup: it stays in the hangar until everything on it is fixed
 */
export function cupPod(c, { picked = 'garage', wrecked = false } = {}) {
  return picked === 'loaner' || !canRace(c) || (wrecked && fixCost(c) > 0) ? 'loaner' : 'garage';
}

/** A damage report in words, for the results screen: a list of short lines. */
export function damageLines(report) {
  const name = (p) => PARTS[p.slot][p.part].name;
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
