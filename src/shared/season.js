/**
 * The career's racing seasons: one ranking of 60 pilots (you and racers.js), in five leagues of twelve.
 *
 * A season is a calendar of events: ranked events and championships at your own league's level, which score ranking
 * points, and open races between them, which only pay. Every league has a season of its own shape (season in LEAGUES),
 * and part of it is drawn afresh each year. It is drawn once, and kept in the save. The events are on days of a year
 * (calendar.js), more of them than you can race, and you sign up for the ones you want. The calendar waits for you: it
 * moves on when you race an event, which lets the ones before it go by, or let the next one go. Each scoring event splits the league into two grids of six. You
 * race yours; the other grid is settled by the racers' skill and some luck. So are the other four leagues, which race
 * through their own seasons as you do through yours (raceElsewhere).
 *
 * A championship is raced away from home. From its first race to its last you are on the road (onRoad), with what you
 * packed (pack) and no shops: what you can do there, and the money, is in career.js.
 *
 * After the last event the top three of each league go up and the bottom three go down, the points start
 * again from zero, and the next season is drawn up. Championships and leagues each have a title, held by
 * whoever won it last.
 *
 * Everything here works on the season object kept in the career save (career.js), data only:
 *   n                season number, from 1
 *   leagues          five lists of twelve ids, Yard League first, each best first as the season began
 *   points           { id: ranking points this season }
 *   calendar, at     the events ({ open: track }, { track } for a ranked one, or { cup }, with a day and whether you signed up: calendar.js)
 *                    and the first that isn't over. The one you race next may be further on (nextEvent). One that a road
 *                    machine of yours opens ({ special }, specials.js) isn't drawn: it goes in when you enter it (enterSpecial).
 *                    Showdowns and invitations (callouts.js) turn up as the season goes (callOut)
 *   day              today
 *   elsewhere        the events that score in the other leagues this season, a list for each league (yours is empty). How far
 *                    through them they are goes by how far through yours you are
 *   field            the five racers on your grid for the next event
 *   run              the event you are part way through ({ t: tournament.js, loaner, wrecked, owes, purse, spared, qualified, drawn }), or null: whether the
 *                    loaner has raced in it for you, whether your pod was destroyed, what is left of the entry fee, the prize money
 *                    a championship holds until it is over, and the id of the pod you left for your spare one (or null)
 *   pack             what goes with you to the next championship: { parts: [ids], spare: a parked pod's id or null }
 *   results          how each event so far went for you: { place, points }, or null if you weren't in it
 *   last             last season in brief ({ n, league, place, to, bonus }), or null
 *   holders          { title key: id }: a championship's id or a league's id, and who holds that title
 *   won, worn        the titles you have won ([{ title, season }]) and the one you go by (or null)
 */
import { TRACKS, isTrackId, trackDef, isSprint, trialName } from './tracks.js';
import { cupDef, isCupId } from './cups.js';
import { specialDef, specialField } from './specials.js';
import { meetRule } from './entry.js';
import { RACERS, racerDef, racerPod, FRONT, MIDDLE, BACK } from './racers.js';
import { machinesIn } from './machines.js';
import { CREWS } from './crew.js';
import { fillYear, lastDay, nextAt, nextEvent, savedDates, sign, spread, squeezeIn, unsign } from './calendar.js';
import { calloutField, drawDuel, drawInvite, duelResult, inviteDef, openDuel, savedCallout } from './callouts.js';
import { newTournament, scoreRace, table, isOver, POINTS } from './tournament.js';

/** Your id in the ranking, and your key in an event's table. */
export const YOU = 'you';
export const LEAGUE_SIZE = 12;
const GRID_SIZE = 6;
/** How many go up and down between leagues after a season. */
export const MOVERS = 3;
/** Ranking points for 1st to 6th on your grid: a championship by its final table, a ranked event by the race. */
const CUP_POINTS = [100, 80, 60, 50, 40, 30];
export const EVENT_POINTS = [25, 20, 15, 12, 10, 8];
/** The same for one championship: a short one is worth less and a great one more (worth in cups.js). */
export const cupPoints = (id) => CUP_POINTS.map((p) => Math.round(p * (cupDef(id).worth ?? 1)));

/**
 * The leagues, bottom first. tracks: where its ranked events are (you can race on any track in any league). bonus: credits for winning it. win: what winning
 * a race pays there. says: its racers in words; how well they drive and what they fly is in racers.js. makers: whose used parts a ranked event's winner may be given. limit: the highest rating a pod may
 * have there with its parts as new (entry.js), or null for none.
 * What racing costs there: fees are the entry fees for a ranked event and a championship. base is what having one
 * of its tracks as your home costs after each career race, and visit what one practice visit to one costs (career.js).
 *
 * season: the shape of its season, which drawSeason makes a calendar of. Counts are a number, or [fewest, most]:
 *   says      what a season there is like, in words
 *   ranked    how many ranked events. borrows: tracks of other leagues it also holds them at
 *   opens     how many open races it has to have, at least one more than it has championships. The year has more of them, to choose from (fillYear). sprints: how many of those are sprints
 *   cups      its championships. Each entry is one place in the calendar: of, the championships that take turns in it,
 *             chance, how often it is there at all (always, if left out), and last if it closes the season
 */
export const LEAGUES = [
  { id: 'yard', name: 'Yard League', title: 'Yard League Champion', bonus: 500, win: 180, limit: 515, says: 'Mostly learners in worn frames, but the front runners are flat out in frames close to the limit.',
    makers: ['garrison', 'backyard'], fees: [0, 0], base: 10, visit: 10,
    tracks: ['desert', 'salt-mile', 'crossroads', 'gully', 'standby', 'long-way', 'commuter-dash'],
    season: { says: 'A pile of scrappy single races, and the Scrap Derby. Some seasons there are enough pilots for the Surplus Series too.',
      ranked: [5, 6], borrows: ['mirror', 'flats'], opens: [6, 7], sprints: 2,
      cups: [{ of: ['surplus-series'], chance: 0.5 }, { of: ['scrap-derby'] }] } },
  { id: 'territory', name: 'Territory Series', title: 'Territory Champion', bonus: 1000, win: 300, limit: 535, says: 'Tidy pilots in working frames. The front runners are sharp, in quicker ones.',
    makers: ['garrison', 'deepcut'], fees: [50, 130], base: 20, visit: 20,
    tracks: ['flats', 'foundry', 'salt-dash', 'canyon-dash', 'tailings', 'crustbreak', 'switchback', 'proving', 'tully'],
    season: { says: 'A travelling show: three championships, one of them a different one each season, and hardly a race that stands alone. The Canyon Cup closes it.',
      ranked: [1, 2], opens: [5, 6], sprints: [1, 3],
      cups: [{ of: ['prospectors-double', 'gorge-and-salt'] }, { of: ['dash-trophy'] }, { of: ['canyon-cup'], last: true }] } },
  { id: 'homeworld', name: 'Homeworld Championship', title: 'Homeworld Champion', bonus: 2000, win: 450, limit: 555, says: 'Sharper pilots in good frames, and the best of them know every bend.',
    makers: ['deepcut', 'vellani'], fees: [60, 255], base: 30, visit: 30,
    tracks: ['leapfrog', 'slag-run', 'smelter', 'mirror', 'backdraft', 'low-tide', 'brothers'],
    season: { says: 'Run by the book: four trials, Salt Week, and one big final. The Stadium Series and the Furnace Cup take turns at that.',
      ranked: 4, opens: 6, sprints: 1,
      cups: [{ of: ['salt-week'] }, { of: ['furnace-cup', 'stadium-series'], last: true }] } },
  { id: 'sector', name: 'Sector Tour', title: 'Sector Champion', bonus: 3500, win: 650, limit: 580, says: 'Sharp all the way down the field, in the quicker frames.',
    makers: ['deepcut', 'vellani'], fees: [100, 360], base: 45, visit: 40,
    tracks: ['basin', 'rockfall', 'mesa', 'badlands', 'rattler', 'landslide', 'smugglers', 'dry-river', 'plinth', 'meridian'],
    season: { says: 'Hard championships and time to mend between them. The Rockhopper Trophy is only run some seasons, and any of them may come last.',
      ranked: [1, 2], opens: [6, 7], sprints: [0, 1],
      cups: [{ of: ['rockhopper'], chance: 0.6 }, { of: ['basin-endurance'] }, { of: ['iron-cup'] }] } },
  { id: 'grand', name: 'Grand Circuit', title: 'Champion of the World', bonus: 6000, win: 900, limit: null, says: 'The best there are, in works frames built for nothing but speed.',
    makers: ['vellani'], fees: [140, 680], base: 0, visit: 0,
    tracks: [],
    season: { says: 'Few events, and all of them count: the Long Road, one trial, and the Grand Championship to settle it.',
      ranked: 1, opens: [4, 5], sprints: [0, 2],
      cups: [{ of: ['long-road'] }, { of: ['grand-championship'], last: true }] } },
].map((l) => ({ ...l, cups: l.season.cups.flatMap((place) => place.of) }));         // cups: all of its championships, whether they run this season or not
const TOP = LEAGUES.length - 1;

/** The league that a track belongs to, which sets what it costs to use. A reversed one goes with the track it was made from, unless a league lists it. */
export const trackLeague = (trackId) => LEAGUES.find((l) => l.tracks.includes(trackId)) ?? LEAGUES.find((l) => l.tracks.includes(trackDef(trackId).reverseOf));

/** Every title there is, grandest first: { key, name, league }. */
export const TITLES = LEAGUES.flatMap((l, league) => [
  ...l.cups.map((id) => ({ key: id, name: cupDef(id).title, league })), { key: l.id, name: l.title, league },
]).reverse();
const titleName = (key) => TITLES.find((t) => t.key === key)?.name ?? null;

function shuffle(list, rand) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** The racers' ids best first on a given day: skill, and about a league's worth of luck. */
function onTheDay(ids, rand) {
  const luck = () => rand() + rand() + rand() + rand() - 2;      // -2 to 2, mostly within 0.6 of 0
  return ids.map((id) => [id, racerDef(id).skill + luck() * 1.7]).sort((a, b) => b[1] - a[1]).map(([id]) => id);
}

/* ---------- Where everyone stands ---------- */

/** Which league a racer is in (0 to 4). */
export const leagueOf = (s, id = YOU) => s.leagues.findIndex((l) => l.includes(id));

/** One league's table, best first: [{ id, points }]. Level on points you lead, so that winning everything always wins the league; otherwise the one who started the season higher does. */
export const leagueTable = (s, league) => s.leagues[league].map((id) => ({ id, points: s.points[id] ?? 0 }))
  .sort((a, b) => b.points - a.points || (a.points ? Number(b.id === YOU) - Number(a.id === YOU) : 0));

/** All sixty, best first: the league tables, one on top of the other. [{ id, points, league }] */
export const ranking = (s) => s.leagues.flatMap((_, k) => leagueTable(s, TOP - k).map((row) => ({ ...row, league: TOP - k })));

/** A racer's place in the ranking of 60 and in their league. */
export function standingOf(s, id = YOU) {
  const league = leagueOf(s, id);
  return { league, place: leagueTable(s, league).findIndex((r) => r.id === id) + 1, rank: ranking(s).findIndex((r) => r.id === id) + 1 };
}

/**
 * Where you would go if the season ended now: { place, points, move, clear, behind, begun }.
 *   move    1 up a league, -1 down one, 0 neither
 *   clear   points between you and the first place where that would be worse: dropping out of the top three, going down, or
 *           losing the top league's title. Null if it couldn't be
 *   behind  points between you and the next place that is better: the top three, safety, or the top league's title. Null at the top
 *   begun   has anyone scored yet?
 */
export function outlook(s) {
  const { league, place } = standingOf(s), rows = leagueTable(s, league), at = (n) => rows[n - 1].points, mine = at(place);
  const goal = league === TOP ? 1 : MOVERS, safe = LEAGUE_SIZE - MOVERS, falls = league > 0 && place > safe;
  const next = place <= goal ? goal + 1 : league > 0 && !falls ? safe + 1 : null;
  return { place, points: mine, move: place <= goal && league < TOP ? 1 : falls ? -1 : 0, clear: next && mine - at(next), behind: place <= goal ? null : at(falls ? safe : goal) - mine,
    begun: rows[0].points > 0 };
}

/** The title a racer goes by: the one you chose to wear, or the grandest one a rival holds. Null without one. */
export const titleOf = (s, id) => (id === YOU ? titleName(s.worn) : TITLES.find((t) => s.holders[t.key] === id)?.name ?? null);

/** The titles you have ever won, latest first: [{ title: key, season, name }]. */
export const wonTitles = (s) => s.won.map((w) => ({ ...w, name: titleName(w.title) })).reverse();

/** Is a title raced for this season? A league's always is, but not every championship runs every year. */
export const isContested = (s, key) => !isCupId(key) || [s.calendar, ...s.elsewhere].some((events) => events.some((e) => e.cup === key));

/** Goes by a title you have won, or by none (null). Returns false if you never won it. */
export function wearTitle(s, key) {
  if (key !== null && !s.won.some((w) => w.title === key)) return false;
  s.worn = key;
  return true;
}

/* ---------- The calendar ---------- */

/** Open races are on your own league's tracks, those below it and the ones up to this many leagues above. */
const OPEN_REACH = 2;

/** Is it for money only, with no ranking points: an open race, or one your machine opened? */
export const isOpen = (event) => !!(event.open || event.special);
/** Is it several races away from home, with a prize at the end: a championship, or one your machine opened? */
export const isSeries = (event) => !!(event.cup || event.special);
/** The events that score ranking points, in order. */
const scoring = (calendar) => calendar.filter((e) => !isOpen(e));

/** Whether an event scores league points, in words. */
export const pointsText = (event) => (isOpen(event) ? 'For money: no league points' : `Scores league points: ${eventInfo(event).points[0]} for winning it`);

/** A count from LEAGUES: a number as it is, or one from [fewest, most]. */
const draw = (count, rand) => (Array.isArray(count) ? count[0] + Math.floor(rand() * (count[1] - count[0] + 1)) : count);

/** This many tracks in random order. None comes round again before all the others have been, and a track and its reverse only once every place has had a turn. */
function dealTracks(ids, count, rand) {
  const from = shuffle(ids, rand), places = new Set();
  const repeat = from.map((id) => { const place = trackDef(id).reverseOf ?? id, had = places.has(place); places.add(place); return had; });
  const order = [...from.filter((_, i) => !repeat[i]), ...from.filter((_, i) => repeat[i])];
  return Array.from({ length: count }, (_, i) => order[i % order.length]);
}

/** The tracks a league has open races on. */
const openTracks = (league) => TRACKS.filter((t) => LEAGUES.indexOf(trackLeague(t.id)) <= league + OPEN_REACH);

function drawOpens(league, rand) {
  const { opens, sprints } = LEAGUES[league].season, count = draw(opens, rand), fast = draw(sprints, rand);
  const near = openTracks(league);
  const pick = (sprint, n) => dealTracks(near.filter((t) => isSprint(t) === sprint).map((t) => t.id), n, rand).map((open) => ({ open }));
  return shuffle([...pick(true, fast), ...pick(false, count - fast)], rand);
}

/** The events that score in one season of a league, in order. before: the league's events last season, so that championships which share a place take turns. */
function drawScoring(league, rand, before = []) {
  const { tracks, season } = LEAGUES[league], ran = (id) => before.some((e) => e.cup === id);
  const cups = season.cups.filter(({ chance = 1 }) => rand() < chance).map(({ of, last }) => {
    const rested = of.filter((id) => !ran(id));
    return { cup: shuffle(rested.length ? rested : of, rand)[0], last: !!last };
  });
  const own = tracks.length ? [...tracks, ...(season.borrows ?? [])] : TRACKS.map((t) => t.id);
  const ranked = dealTracks(own, draw(season.ranked, rand), rand).map((track) => ({ track }));
  const event = ({ cup }) => ({ cup });
  return [...shuffle([...cups.filter((c) => !c.last).map(event), ...ranked], rand), ...cups.filter((c) => c.last).map(event)];
}

/**
 * Puts open races between the events that score: one before the first, one after each championship to pay for its repairs,
 * and the rest anywhere. None goes last, so that a season never ends on one.
 */
function mixIn(events, opens, rand) {
  const slots = events.map((_, i) => (i === 0 || events[i - 1].cup ? 1 : 0));
  for (let left = opens.length - slots.reduce((n, k) => n + k, 0); left > 0; left--) {
    const fewest = Math.min(...slots), free = slots.flatMap((k, i) => (k <= fewest + 1 ? [i] : []));    // never a long run of them while other gaps are empty
    slots[free[Math.floor(rand() * free.length)]]++;
  }
  let at = 0;
  return events.flatMap((e, i) => [...opens.slice(at, at += slots[i]), e]);
}

const FRONT_RUNNERS = 2, BACK_MARKERS = 3;            // of the eleven or twelve racers in a league
/** A league's racers apart from you, best first. */
const bySkill = (s, league) => s.leagues[league].filter((id) => id !== YOU).sort((a, b) => racerDef(b).skill - racerDef(a).skill);

/** Which part of their league's field a racer is in: FRONT, MIDDLE or BACK (racers.js). It holds all season. */
export function fieldPart(s, id) {
  const ids = bySkill(s, leagueOf(s, id)), at = ids.indexOf(id);
  return at < FRONT_RUNNERS ? FRONT : at >= ids.length - BACK_MARKERS ? BACK : MIDDLE;
}

/** Five racers from your league for a grid with you, in any order. There is always a front runner to beat. */
export function drawField(s, rand = Math.random) {
  const ids = bySkill(s, leagueOf(s)), [first] = shuffle(ids.slice(0, FRONT_RUNNERS), rand);
  return shuffle([first, ...shuffle(ids.filter((id) => id !== first), rand).slice(0, GRID_SIZE - 2)], rand);
}

export const newPack = () => ({ parts: [], spare: null });

/** Draws up a season for these leagues. keep: the last season's object, for its titles. */
function drawSeason(leagues, n, rand, keep) {
  const s = { n, leagues, points: {}, calendar: [], at: 0, day: 0, field: [], run: null, pack: newPack(), results: [], last: keep?.last ?? null,
    holders: keep?.holders ?? {}, won: keep?.won ?? [], worn: keep?.worn ?? null, elsewhere: [] };
  const mine = leagueOf(s), was = keep?.leagues ? leagueOf(keep) : null;
  const drawn = LEAGUES.map((_, k) => drawScoring(k, rand, k === was ? scoring(keep.calendar) : keep?.elsewhere?.[k]));
  const near = openTracks(mine).map((t) => t.id);
  s.calendar = fillYear(mixIn(drawn[mine], drawOpens(mine, rand), rand), n, dealTracks(near, near.length, rand), rand);
  s.elsewhere = drawn.map((events, k) => (k === mine ? [] : events));
  s.field = drawField(s, rand);
  return s;
}

/** A new career's first season: you are 60th of 60, and every title already has a holder. */
export function newSeason(rand = Math.random) {
  const order = [...RACERS.map((r) => r.id), YOU];
  const leagues = LEAGUES.map((_, k) => order.slice((TOP - k) * LEAGUE_SIZE, (TOP - k + 1) * LEAGUE_SIZE));
  const holders = Object.fromEntries(TITLES.map((t) => [t.key, onTheDay(leagues[t.league].filter((id) => id !== YOU), rand)[0]]));
  return drawSeason(leagues, 1, rand, { holders });
}

/** An event for the screen: { name, blurb, cup (or null), special (or null), tracks, points, prize (for the top three at the end, or null), title }. */
export function eventInfo(event) {
  if (event.cup) {
    const cup = cupDef(event.cup);
    return { name: cup.name, blurb: cup.blurb, cup, special: null, tracks: cup.tracks, points: cupPoints(event.cup), prize: cup.prize, title: cup.title };
  }
  if (event.special) {
    const special = specialDef(event.special), { name, blurb, tracks, prize } = special;
    return { name, blurb, cup: null, special, tracks, points: [], prize, title: null };
  }
  if (event.duel) {
    return { name: `Showdown: ${racerDef(event.duel).name}`, blurb: 'One race, just the two of you. Each of you puts up the same, and the winner takes it all. If neither of you gets home, you both have your money back.',
      cup: null, special: null, tracks: [event.open], points: [], prize: null, title: null };
  }
  if (event.invite) return { name: inviteDef(event.invite).name, blurb: inviteDef(event.invite).blurb, cup: null, special: null, tracks: [event.open], points: [], prize: null, title: null };
  if (isOpen(event)) {
    return { name: `Open ${isSprint(trackDef(event.open)) ? 'sprint' : 'race'}: ${trackDef(event.open).name}`, blurb: 'It pays like any other race, but scores no ranking points. Skip it and all you lose is the chance.',
      cup: null, special: null, tracks: [event.open], points: [], prize: null, title: null };
  }
  return { name: trialName(trackDef(event.track)), blurb: 'One race for ranking points.', cup: null, special: null, tracks: [event.track], points: EVENT_POINTS, prize: null, title: null };
}

/** A racer as they line up now: their racers.js entry, how well they drive, their league's crew and the pod they fly there, changed to meet a championship's rule. sprints: for an event that is all sprints. */
export function lineUp(s, id, rule = null, sprints = false) {
  const league = leagueOf(s, id), kit = machinesIn(league, s.leagues[league])[id];
  const { name: pod, spec, level } = racerPod(racerDef(id), league, fieldPart(s, id), sprints, kit);
  return { ...racerDef(id), pod, level, spec: meetRule(spec, rule), crew: CREWS[league].id };
}

/**
 * The racers on your grid for the event that is next or under way. One your machine opened has pilots of its own. Their pods are set up for the whole event, like
 * yours: only a few packed parts can change once a championship is under way, so one sprint among other races gets no sprint pods.
 */
export function rivals(s) {
  const event = nextEvent(s), { special, tracks } = eventInfo(event);
  if (special) return specialField(special, s.n);
  const sprints = tracks.every((id) => isSprint(trackDef(id)));
  const grid = event.duel || event.invite ? calloutField(s, event, bySkill(s, leagueOf(s))) : s.field;
  return grid.map((id) => lineUp(s, id, eventEntry(s).rule, sprints));
}

/** What a pod must meet to enter an event, the next one or the one under way if you don't say which, for entry.js: { limit, rule }. */
export function eventEntry(s, event = nextEvent(s)) {
  return event.special ? specialEntry(event.special) : { limit: leagueEntry(s).limit, rule: cupRule(event) };
}
/** The same for an event that a machine opens: it has a limit of its own, or none, whatever league you are in. */
export const specialEntry = (id) => { const { limit, rule } = specialDef(id); return { limit, rule }; };
/** The same for any race in your league without a rule of its own: its limit and no more. */
export const leagueEntry = (s) => ({ limit: LEAGUES[leagueOf(s)].limit, rule: null });
const cupRule = (event) => (event.cup ? cupDef(event.cup).rule ?? null : null);

/** What winning a race of an event pays, the next one if you don't say which, and whose rate that is: { name, win }. */
export function eventPay(s, event = nextEvent(s)) {
  const { special } = eventInfo(event), league = LEAGUES[leagueOf(s)];
  if (event.duel) return { name: 'Showdown', win: 0 };              // the stakes are all there is
  if (event.invite) return { name: inviteDef(event.invite).name, win: Math.round(league.win * inviteDef(event.invite).pays) };
  return special ?? league;
}

/** What it costs to enter an event, the next one if you don't say which. */
export const entryFee = (s, event = nextEvent(s)) => (event.special ? specialDef(event.special).fee : isOpen(event) ? 0 : LEAGUES[leagueOf(s)].fees[event.cup ? 1 : 0]);

/** Have you entered the championship that is next? Its races are away from home, the first one too. */
export const isAway = (s) => !!s.run && isSeries(s.calendar[s.at]);
/** Are you between a championship's races? Then you are at the road garage, not the hangar. */
export const onRoad = (s) => isAway(s) && s.run.t.round > 0;

/* ---------- Events your machines open ---------- */

/** Has this one been held this season ('done'), are you signed up for it ('in'), or is it still 'open'? Each is held once a season. */
export function specialState(s, id) {
  const i = s.calendar.findIndex((e) => e.special === id);
  return i < 0 ? 'open' : i < s.at || s.calendar[i].dns ? 'done' : 'in';
}

/** Signs you up for it, on the next weekend that is free. Returns the event on the calendar, or null if it can't be: it has been held, you are in the middle of another, or the year is full. */
export function enterSpecial(s, id) {
  if (!specialDef(id) || specialState(s, id) !== 'open' || s.run) return null;
  return changing(s, () => {
    const event = squeezeIn(s, { special: id });
    if (event) sign(s, event);
    return event;
  });
}

/* ---------- Signing up ---------- */

/** Does something to what you are signed up for. What was packed was for the event that was next, and stays at home if that is another now. Returns what it returned. */
function changing(s, change) {
  const was = nextEvent(s), result = change();
  if (!s.run && nextEvent(s) !== was) s.pack = newPack();
  return result;
}
export const signUp = (s, event) => changing(s, () => sign(s, event));

/** Pulls out of an event. One your machine opened comes off the calendar, and can be entered again. Returns 'free', 'dns' (calendar.js) or null if you can't. */
export function pullOut(s, event) {
  return changing(s, () => {
    const how = unsign(s, event);
    if (how === 'free' && event.special) s.calendar.splice(s.calendar.indexOf(event), 1);
    return how;
  });
}

/** Turns a showdown down: it comes off the calendar, and that is all. Is there one to turn down? */
export function turnDown(s, event) {
  if (!event || openDuel(s) !== event) return false;
  s.calendar.splice(s.calendar.indexOf(event), 1);
  return true;
}

/** After an event you raced: puts a showdown or an invitation on the calendar if one has come (callouts.js). credits, races: what you have, and how many you have behind you. Returns it, or null. */
export function callOut(s, { credits, races }, rand) {
  const league = leagueOf(s), tracks = openTracks(league).map((t) => t.id);
  return drawInvite(s, tracks, rand) ?? drawDuel(s, { credits, races, win: LEAGUES[league].win, table: leagueTable(s, league).map((r) => r.id), you: YOU, tracks }, rand);
}

/* ---------- Racing an event ---------- */

/** The grid of an open race is drawn by lot: everybody in it, from the front. Null for any other event, which has a grid to fight for, or none. */
function drawGrid(s, rand) {
  const { open, duel, invite } = s.calendar[s.at];
  return open && !duel && !invite ? shuffle([YOU, ...s.field], rand) : null;
}

/** Starts the next event, or carries on with the one under way. Whatever comes before it goes by without you. Returns s.run. */
export function startEvent(s, rand = Math.random) {
  if (!s.run) {
    const event = nextEvent(s);
    letBy(s, nextAt(s), rand);
    if (!event.in) sign(s, event);
    s.run = { t: runTable(s.calendar[s.at]), loaner: false, wrecked: false, owes: 0, purse: 0, spared: null, qualified: null, drawn: drawGrid(s, rand) };
  }
  return s.run;
}

/**
 * Keeps what qualifying for the event under way came to, the front of the grid first: [{ key, time }], keys as racers' ids and YOU, time null
 * for no time. Everyone is in it.
 */
export function setQualified(s, times) { s.run.qualified = times.map(({ key, time }) => ({ key, time })); }

/** Who starts where in the next race of the event under way, from the front: as the last race ended, as you all qualified, or as the lots fell for an open race. Null for you at the back, without any of them. */
export function startingGrid(s) {
  const { t, qualified, drawn } = s.run;
  if (t.round) return [...t.entries].sort((a, b) => a.results[t.round - 1].pos - b.results[t.round - 1].pos).map((e) => e.key);
  return qualified?.map((q) => q.key) ?? drawn;
}

/** An event's empty table. */
function runTable(event) {
  const { name, tracks } = eventInfo(event);
  return newTournament({ id: event.cup ?? event.special ?? (isOpen(event) ? 'open' : 'ranked'), name, tracks });
}

/** Notes that the loaner raced for you in the event under way. */
export function racedIn(s, loaner) { if (loaner) s.run.loaner = true; }

/**
 * Scores a race of the event under way. order: as tournament.js scoreRace, with racers' ids (and YOU) as keys.
 * Returns null while there are more races to come, or what the event came to once it is over: see settleEvent.
 */
export function scoreSeasonRace(s, order, rand = Math.random) {
  const { t, loaner } = s.run;
  scoreRace(t, order);
  if (!isOver(t)) return null;
  return { loaner, ...settleEvent(s, table(t).map((e) => ({ id: e.key, scored: e.points > 0 })), rand) };
}

/** Lets the event at this place in the calendar go by, the next one if you don't say which: no points for you, and the league races it without you. Others on the same day can still be raced. */
export function skipEvent(s, rand = Math.random, at = nextAt(s)) {
  letBy(s, at, rand);
  s.day = Math.max(s.day, s.calendar[at].day ?? 0);
  return settleEvent(s, null, rand);
}

/** Lets every event before this place in the calendar go by. The season never ends on one of them. */
function letBy(s, upTo, rand) {
  const { pack, field } = s;
  while (s.at < upTo) settleEvent(s, null, rand);
  Object.assign(s, { pack, field });
}

/** After an event you raced: it is the day after, and what began before that is over. */
function sleep(s, event, rand) {
  if (event.day === undefined) return;
  s.day = lastDay(event) + 1;
  const over = s.calendar.findIndex((e, i) => i >= s.at && e.day >= s.day);
  letBy(s, over < 0 ? s.calendar.length - 1 : over, rand);
}

/**
 * Shares out the points and the title for an event, in every league, and moves the calendar on.
 *   grid   your grid's final order [{ id, scored }] (scored false: out of every race, so no points), or null if you skipped it
 * An open race, or one your machine opened, changes nothing but the calendar.
 * A showdown also has duel ({ stake, how }: callouts.js).
 * Returns { open, special (its id, or left out), cup (its id or null), place (yours, or null), points (yours), title (a title key you won, or null),
 * season (the season that just ended, see endSeason, or null) }.
 */
function settleEvent(s, grid, rand) {
  const event = s.calendar[s.at], mine = leagueOf(s), open = isOpen(event);
  if (open) {
    // A guest (career.js legendGuest) races for the show, and isn't in the way of your place.
    const place = grid ? grid.filter((e) => event.special || isMember(e.id)).findIndex((e) => e.id === YOU) + 1 : null;
    s.results.push(grid ? { place, points: 0 } : null);
    if (event.duel && grid) event.how = duelResult(grid, YOU);
    if (event.special) s.pack = newPack();
    s.run = null;
    s.at++;
    s.field = drawField(s, rand);
    if (grid) sleep(s, event, rand);
    return { open, ...(event.special ? { special: event.special } : {}), ...(event.how ? { duel: { stake: event.stake, how: event.how } } : {}), cup: null, place, points: 0, title: null, season: null };
  }
  const place = grid ? grid.findIndex((e) => e.id === YOU) + 1 : null;
  const before = s.points[YOU] ?? 0;
  raceElsewhere(s, rand);
  const title = scoreEvent(s, mine, event, grid ?? [], rand) === YOU ? event.cup : null;
  if (title) winTitle(s, title);
  const points = (s.points[YOU] ?? 0) - before;
  s.results.push(grid ? { place, points } : null);
  s.run = null;
  if (event.cup) s.pack = newPack();
  s.at++;
  if (s.at < s.calendar.length) {
    s.field = drawField(s, rand);
    if (grid) sleep(s, event, rand);
    return { open, cup: event.cup ?? null, place, points, title, season: null };
  }
  return { open, cup: event.cup ?? null, place, points, title, season: endSeason(s, rand) };
}

/** One event of a league, for ranking points. raced: your grid's final order, if you were in it. Returns who it made a champion, or null if it isn't a championship. */
function scoreEvent(s, league, event, raced, rand) {
  const scale = event.cup ? cupPoints(event.cup) : EVENT_POINTS;
  raced.forEach((e, i) => { if (e.scored) s.points[e.id] = (s.points[e.id] ?? 0) + scale[i]; });
  // Everyone else, in grids of six. If you skipped it, one grid is a pod short.
  const rest = shuffle(s.leagues[league].filter((id) => id !== YOU && !raced.some((e) => e.id === id)), rand);
  const grids = [];
  for (let i = 0; i < rest.length; i += GRID_SIZE) grids.push(onTheDay(rest.slice(i, i + GRID_SIZE), rand));
  for (const g of grids) g.forEach((id, i) => { s.points[id] = (s.points[id] ?? 0) + scale[i]; });
  if (!event.cup) return null;
  // The title goes to the winner of your grid if you raced, or of the first grid.
  return (s.holders[event.cup] = raced.length ? raced[0].id : grids[0][0]);
}

/** The other leagues race on while you settle an event that scores: as far through their seasons as you will then be through yours. */
function raceElsewhere(s, rand) {
  const done = scoring(s.calendar.slice(0, s.at)).length, all = scoring(s.calendar).length;
  s.elsewhere.forEach((events, league) => {
    const upTo = (k) => Math.floor((events.length * k) / all);
    for (const event of events.slice(upTo(done), upTo(done + 1))) scoreEvent(s, league, event, [], rand);
  });
}

function winTitle(s, key) {
  s.won.push({ title: key, season: s.n });
  s.worn ??= key;                          // the first one goes straight on
}

/** Up, down and the next season. Returns s.last: { n, league, place, to, bonus }. */
function endSeason(s, rand) {
  const tables = LEAGUES.map((_, k) => leagueTable(s, k).map((r) => r.id));
  const league = leagueOf(s), place = tables[league].indexOf(YOU) + 1;
  tables.forEach((ids, k) => {
    s.holders[LEAGUES[k].id] = ids[0];
    if (ids[0] === YOU) winTitle(s, LEAGUES[k].id);
  });
  // Best first: those who came down from above, those who stayed, those who came up.
  const next = tables.map((ids, k) => [
    ...(k < TOP ? tables[k + 1].slice(-MOVERS) : []),
    ...ids.slice(k < TOP ? MOVERS : 0, k > 0 ? -MOVERS : undefined),
    ...(k > 0 ? tables[k - 1].slice(0, MOVERS) : []),
  ]);
  s.last = { n: s.n, league, place, to: next.findIndex((ids) => ids.includes(YOU)), bonus: place === 1 ? LEAGUES[league].bonus : 0 };
  Object.assign(s, drawSeason(next, s.n + 1, rand, s));
  return s.last;
}

/**
 * Who moved between leagues when the last season ended, from the league you were in: { last (s.last), top, up, down }, or null in your first season.
 * top: its best three, up: those who went up, down: those who went down. All racers' ids, best first. The leagues stand as endSeason left them, so it is read from there.
 */
export function leagueMoves(s) {
  if (!s.last) return null;
  const { league } = s.last, up = league < TOP ? s.leagues[league + 1].slice(-MOVERS) : [];
  return { last: s.last, top: up.length ? up : s.leagues[league].slice(0, MOVERS), up, down: league > 0 ? s.leagues[league - 1].slice(0, MOVERS) : [] };
}

/* ---------- Loading ---------- */

const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isCount = (v) => Number.isInteger(v) && v >= 0;
const isMember = (id) => id === YOU || !!racerDef(id);

/**
 * A safe season from a saved one, or a new one. Racers this version doesn't know (or knows twice) give up
 * their places to the ones missing. A calendar that can't be raced in your league starts that season again from its first event.
 */
export function sanitizeSeason(raw, rand = Math.random) {
  if (!isObject(raw) || !Array.isArray(raw.leagues)) return newSeason(rand);
  const seen = new Set();
  const places = LEAGUES.map((_, k) => Array.from({ length: LEAGUE_SIZE }, (_, i) => {
    const id = raw.leagues[k]?.[i];
    if (!isMember(id) || seen.has(id)) return null;
    seen.add(id);
    return id;
  }));
  const missing = [...RACERS.map((r) => r.id), YOU].filter((id) => !seen.has(id));
  const leagues = places.map((ids) => ids.map((id) => id ?? missing.pop()));

  const holders = {};
  for (const { key } of TITLES) holders[key] = isMember(raw.holders?.[key]) ? raw.holders[key] : leagues[TITLES.find((t) => t.key === key).league].find((id) => id !== YOU);
  const won = (Array.isArray(raw.won) ? raw.won : []).filter((w) => titleName(w?.title) && isCount(w.season)).map(({ title, season }) => ({ title, season }));
  const l = raw.last, inLeague = (v) => isCount(v) && v <= TOP;
  const last = isObject(l) && isCount(l.n) && inLeague(l.league) && inLeague(l.to) && isCount(l.place) && isCount(l.bonus)
    ? { n: l.n, league: l.league, place: l.place, to: l.to, bonus: l.bonus } : null;
  const s = drawSeason(leagues, isCount(raw.n) && raw.n ? raw.n : 1, rand, { last, holders, won, worn: won.some((w) => w.title === raw.worn) ? raw.worn : null });

  const mine = leagueOf(s), calendar = savedCalendar(raw.calendar, mine);
  if (!calendar || !isCount(raw.at) || raw.at >= calendar.length || !Array.isArray(raw.results) || raw.results.length !== raw.at) return s;
  s.calendar = calendar.some((e) => e.open) ? calendar : withOpens(calendar, raw.at, !!raw.run, s.calendar.filter(isOpen), rand);
  // A season from before the leagues had shapes of their own (v0.99) has none of these, and keeps the new ones.
  s.at = raw.at;
  loadDates(s, raw, rand);
  s.elsewhere = s.elsewhere.map((fresh, k) => (k === mine ? fresh : savedScoring(raw.elsewhere?.[k], k) ?? fresh));
  s.pack = { parts: (Array.isArray(raw.pack?.parts) ? raw.pack.parts : []).filter((id) => typeof id === 'string').slice(0, 20), spare: typeof raw.pack?.spare === 'string' ? raw.pack.spare : null };
  s.results = raw.results.map((r) => (isCount(r?.place) && isCount(r.points) ? { place: r.place, points: r.points } : null));
  if (isObject(raw.points)) for (const [id, p] of Object.entries(raw.points)) if (isMember(id) && isCount(p)) s.points[id] = p;
  const field = Array.isArray(raw.field) ? raw.field : [];
  if (new Set(field).size === GRID_SIZE - 1 && field.every((id) => id !== YOU && leagues[mine].includes(id))) {
    s.field = [...field];
    s.run = sanitizeRun(s, raw.run);
  }
  return s;
}

/** Puts the days and what you signed up for back on a saved calendar. One from before there were any (v0.114) keeps its events, and they are spread over the year. */
function loadDates(s, raw, rand) {
  const dates = s.calendar.map((_, i) => savedDates(raw.calendar[i]));
  if (s.calendar.length !== raw.calendar.length || dates.includes(null) || dates.some((d, i) => i && d.day < dates[i - 1].day)) {
    s.calendar = spread(s.calendar, s.n, rand);
    s.day = s.at ? lastDay(s.calendar[s.at - 1]) + 1 : 0;
    // The road cup you had entered, or the event you are in the middle of.
    if (raw.run || s.calendar[s.at].special) sign(s, s.calendar[s.at]);
    return;
  }
  s.calendar = s.calendar.map((e, i) => ({ ...e, ...dates[i] }));
  s.day = isCount(raw.day) ? Math.min(raw.day, lastDay(s.calendar.at(-1))) : s.calendar[s.at].day;
}

/** An event from a save with nothing else in it, or null if a season of this league can't have it. @returns {any} */
function savedEvent(e, league) {
  if (e?.cup) return LEAGUES[league].cups.includes(e.cup) ? { cup: e.cup } : null;
  if (e?.special) return specialDef(e.special) ? { special: e.special } : null;
  const callout = isTrackId(e?.open) ? savedCallout(e, (id) => !!racerDef(id)) : null;
  return isTrackId(e?.open) ? callout && { open: e.open, ...callout } : isTrackId(e?.track) ? { track: e.track } : null;
}

/** A saved calendar, or null if it can't be raced in this league. It doesn't have to have the shape a new one gets: what was drawn stands. */
function savedCalendar(raw, league) {
  if (!Array.isArray(raw) || !raw.length || raw.length > MOST_EVENTS) return null;
  const calendar = raw.map((e) => savedEvent(e, league)), cups = calendar.flatMap((e) => e?.cup ?? e?.special ?? []);
  return calendar.includes(null) || new Set(cups).size < cups.length || isOpen(calendar.at(-1)) ? null : calendar;
}
/** The same for another league's events (elsewhere). */
function savedScoring(raw, league) {
  const events = savedCalendar(raw, league);
  return events?.some(isOpen) ? null : events;
}
/** No season is anywhere near this long. */
const MOST_EVENTS = 90;

/** A season begun before there were open races (v0.96): they go into what is left of it. started: the event at `at` is under way. */
function withOpens(calendar, at, started, opens, rand) {
  const from = at + (started ? 1 : 0), left = calendar.slice(from);
  return left.length ? [...calendar.slice(0, from), ...mixIn(left, opens.slice(0, 2 * left.length), rand)] : calendar;
}

/** Is this a list with each of these in it once, and nothing else? */
const isOnceEach = (raw, known) => Array.isArray(raw) && raw.length === known.length && known.every((key) => raw.includes(key));

/** What qualifying came to, if everyone who races is in it once; otherwise null, and it is held again. */
function savedTimes(raw, known) {
  const times = Array.isArray(raw) ? raw : [];
  if (times.length !== known.length || !known.every((key) => times.some((q) => q?.key === key))) return null;
  return times.map(({ key, time }) => ({ key, time: Number.isFinite(time) && time > 0 ? time : null }));
}

/** The event under way, if every part of it still makes sense; otherwise null, and it starts again. */
function sanitizeRun(s, raw) {
  const t = raw?.t, event = s.calendar[s.at], { tracks } = eventInfo(event), names = new Map([[YOU, 'You'], ...rivals(s).map((r) => [r.id, r.name])]), known = [...names.keys()];
  if (!isObject(t) || !Array.isArray(t.entries) || !isCount(t.round) || t.round >= tracks.length || t.tracks?.join() !== tracks.join()) return null;
  const result = (r) => (isCount(r?.pos) && r.pos >= 1 ? { pos: r.pos, points: r.dnf ? 0 : POINTS[r.pos - 1] ?? 0, dnf: r.dnf ? String(r.dnf).slice(0, 40) : null } : null);
  const entries = [];
  for (const e of t.entries) {
    if (!known.includes(e?.key) || entries.some((x) => x.key === e.key) || !Array.isArray(e.results)) return null;
    const results = e.results.slice(0, t.round).map(result);
    if (results.length !== t.round || results.includes(null)) return null;
    entries.push({ key: e.key, name: names.get(e.key), human: e.key === YOU, points: results.reduce((n, r) => n + r.points, 0), results });
  }
  if (entries.length !== (t.round ? known.length : 0)) return null;
  // The latest race's own table (lastRound) is only for the screen straight after it.
  return { t: { ...runTable(event), round: t.round, entries }, loaner: raw.loaner === true, wrecked: raw.wrecked === true, owes: isCount(raw.owes) ? raw.owes : 0,
    purse: isCount(raw.purse) ? raw.purse : 0, spared: typeof raw.spared === 'string' ? raw.spared : null, qualified: t.round ? null : savedTimes(raw.qualified, known), drawn: isOnceEach(raw.drawn, known) ? [...raw.drawn] : null };
}
