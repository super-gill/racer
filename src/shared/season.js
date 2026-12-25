/**
 * The career's racing seasons: one ranking of 60 pilots (you and racers.js), in five leagues of twelve.
 *
 * A season is a calendar of events (SHAPE): three ranked events and two championships at your own league's level, which
 * score ranking points, and open races between them, which only pay. The calendar waits for you: it moves on when
 * you race the next event or skip it. Each scoring event splits the league into two grids of six. You race yours;
 * the other grid and the other four leagues are settled by the racers' skill and some luck.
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
 *   calendar, at     the events ({ open: track }, { track } for a ranked one, or { cup }) and which is next
 *   field            the five racers on your grid for the next event
 *   run              the event you are part way through ({ t: tournament.js, loaner, wrecked, owes, purse, spared }), or null: whether the
 *                    loaner has raced in it for you, whether your pod was destroyed, what is left of the entry fee, the prize money
 *                    a championship holds until it is over, and the id of the pod you left for your spare one (or null)
 *   pack             what goes with you to the next championship: { parts: [ids], spare: a parked pod's id or null }
 *   results          how each event so far went for you: { place, points }, or null if you skipped it
 *   last             last season in brief ({ n, league, place, to, bonus }), or null
 *   holders          { title key: id }: a championship's id or a league's id, and who holds that title
 *   won, worn        the titles you have won ([{ title, season }]) and the one you go by (or null)
 */
import { TRACKS, isTrackId, trackDef, isSprint, trialName } from './tracks.js';
import { cupDef } from './cups.js';
import { meetRule } from './entry.js';
import { RACERS, racerDef, racerPod, FRONT, MIDDLE, BACK } from './racers.js';
import { CREWS } from './crew.js';
import { newTournament, scoreRace, table, isOver, POINTS } from './tournament.js';

/** Your id in the ranking, and your key in an event's table. */
export const YOU = 'you';
export const LEAGUE_SIZE = 12;
const GRID_SIZE = 6;
/** How many go up and down between leagues after a season. */
export const MOVERS = 3;
/** Ranking points for 1st to 6th on your grid: a championship by its final table, a ranked event by the race. */
export const CUP_POINTS = [100, 80, 60, 50, 40, 30];
export const EVENT_POINTS = [25, 20, 15, 12, 10, 8];

/**
 * The leagues, bottom first. tracks: where its ranked events are (you can race on any track in any league). bonus: credits for winning it. win: what winning
 * a race pays there. says: its racers in words; how well they drive and what they fly is in racers.js. makers: whose used parts a ranked event's winner may be given. limit: the highest rating a pod may
 * have there with its parts as new (entry.js), or null for none.
 * What racing costs there: fees are the entry fees for a ranked event and a championship. base is what having one
 * of its tracks as your home costs after each career race, and visit what one practice visit to one costs (career.js).
 */
export const LEAGUES = [
  { id: 'yard', name: 'Yard League', title: 'Yard League Champion', bonus: 500, win: 180, limit: 515, says: 'Mostly learners in worn frames, but the front runners are flat out in frames close to the limit.',
    makers: ['garrison', 'backyard'], cups: ['scrap-derby', 'surplus-series'],
    fees: [0, 0], base: 10, visit: 10,
    tracks: ['desert', 'salt-mile', 'crossroads'] },
  { id: 'territory', name: 'Territory Series', title: 'Territory Champion', bonus: 1000, win: 300, limit: 535, says: 'Tidy pilots in working frames. The front runners are flat out in quicker ones.',
    makers: ['garrison', 'deepcut'], cups: ['canyon-cup', 'dash-trophy'],
    fees: [50, 175], base: 20, visit: 20,
    tracks: ['flats', 'foundry', 'salt-dash', 'canyon-dash'] },
  { id: 'homeworld', name: 'Homeworld Championship', title: 'Homeworld Champion', bonus: 2000, win: 450, limit: 555, says: 'Sharp pilots in good frames, the best of them flat out.',
    makers: ['deepcut', 'vellani'], cups: ['salt-week', 'stadium-series'],
    fees: [70, 270], base: 30, visit: 30,
    tracks: ['leapfrog', 'slag-run', 'smelter', 'mirror'] },
  { id: 'sector', name: 'Sector Tour', title: 'Sector Champion', bonus: 3500, win: 650, limit: 580, says: 'Flat out, in the quicker frames.',
    makers: ['deepcut', 'vellani'], cups: ['iron-cup', 'basin-endurance'],
    fees: [100, 400], base: 45, visit: 40,
    tracks: ['basin', 'rockfall', 'mesa', 'badlands'] },
  { id: 'grand', name: 'Grand Circuit', title: 'Champion of the World', bonus: 6000, win: 900, limit: null, says: 'Flat out, in works frames built for nothing but speed.',
    makers: ['vellani'], cups: ['long-road', 'grand-championship'],
    fees: [140, 540], base: 0, visit: 0,
    tracks: [] },
];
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

/** One league's table, best first: [{ id, points }]. Level on points, the one who started the season higher leads. */
export const leagueTable = (s, league) => s.leagues[league].map((id) => ({ id, points: s.points[id] ?? 0 })).sort((a, b) => b.points - a.points);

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

/** Goes by a title you have won, or by none (null). Returns false if you never won it. */
export function wearTitle(s, key) {
  if (key !== null && !s.won.some((w) => w.title === key)) return false;
  s.worn = key;
  return true;
}

/* ---------- The calendar ---------- */

/** A season's events in order. The last one scores, so that a season never ends on an open race. */
const SHAPE = ['open', 'ranked', 'open', 'open', 'cup', 'open', 'ranked', 'open', 'open', 'cup', 'open', 'ranked'];
/** How many of the open races are sprints. */
const OPEN_SPRINTS = 2;
/** Open races are on your own league's tracks, those below it and the ones up to this many leagues above. */
const OPEN_REACH = 2;

/** Is it an open race: money, but no ranking points? */
export const isOpen = (event) => !!event.open;
/** The events that score ranking points, in order. */
const scoring = (calendar) => calendar.filter((e) => !isOpen(e));

function drawOpens(league, rand) {
  const near = TRACKS.filter((t) => LEAGUES.indexOf(trackLeague(t.id)) <= league + OPEN_REACH), n = SHAPE.filter((kind) => kind === 'open').length;
  const pick = (sprint, count) => { const from = shuffle(near.filter((t) => isSprint(t) === sprint), rand); return Array.from({ length: count }, (_, i) => ({ open: from[i % from.length].id })); };
  return shuffle([...pick(true, OPEN_SPRINTS), ...pick(false, n - OPEN_SPRINTS)], rand);
}

function drawCalendar(league, rand) {
  const own = LEAGUES[league].tracks.length ? LEAGUES[league].tracks : TRACKS.map((t) => t.id);
  const ranked = shuffle(own, rand).map((track) => ({ track })), cups = LEAGUES[league].cups.map((cup) => ({ cup })), opens = drawOpens(league, rand);
  return SHAPE.map((kind) => ({ open: opens, ranked, cup: cups })[kind].shift());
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
  const s = { n, leagues, points: {}, calendar: [], at: 0, field: [], run: null, pack: newPack(), results: [], last: keep?.last ?? null,
    holders: keep?.holders ?? {}, won: keep?.won ?? [], worn: keep?.worn ?? null };
  s.calendar = drawCalendar(leagueOf(s), rand);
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

/** An event for the screen: { name, blurb, cup (or null), tracks, points, title }. */
export function eventInfo(event) {
  if (event.cup) {
    const cup = cupDef(event.cup);
    return { name: cup.name, blurb: cup.blurb, cup, tracks: cup.tracks, points: CUP_POINTS, title: cup.title };
  }
  if (isOpen(event)) {
    return { name: `Open ${isSprint(trackDef(event.open)) ? 'sprint' : 'race'}: ${trackDef(event.open).name}`, blurb: 'It pays like any other race, but scores no ranking points. Skip it and all you lose is the chance.',
      cup: null, tracks: [event.open], points: [], title: null };
  }
  return { name: trialName(trackDef(event.track)), blurb: 'One race for ranking points.', cup: null, tracks: [event.track], points: EVENT_POINTS, title: null };
}

/** A racer as they line up now: their racers.js entry, how well they drive, their league's crew and the pod they fly there, changed to meet a championship's rule. sprints: for an event that is all sprints. */
export function lineUp(s, id, rule = null, sprints = false) {
  const league = leagueOf(s, id), { name: pod, spec, level } = racerPod(racerDef(id), league, fieldPart(s, id), sprints);
  return { ...racerDef(id), pod, level, spec: meetRule(spec, rule), crew: CREWS[league].id };
}

/**
 * The racers on your grid for the event that is next or under way. Their pods are set up for the whole event, like
 * yours: only a few packed parts can change once a championship is under way, so one sprint among other races gets no sprint pods.
 */
export function rivals(s) {
  const sprints = eventInfo(s.calendar[s.at]).tracks.every((id) => isSprint(trackDef(id)));
  return s.field.map((id) => lineUp(s, id, eventEntry(s).rule, sprints));
}

/** What a pod must meet to enter the event that is next or under way, for entry.js: { limit, rule }. */
export const eventEntry = (s) => ({ limit: leagueEntry(s).limit, rule: cupRule(s.calendar[s.at]) });
/** The same for any race in your league without a rule of its own: its limit and no more. */
export const leagueEntry = (s) => ({ limit: LEAGUES[leagueOf(s)].limit, rule: null });
const cupRule = (event) => (event.cup ? cupDef(event.cup).rule ?? null : null);

/** What it costs to enter the event that is next. */
export const entryFee = (s) => (isOpen(s.calendar[s.at]) ? 0 : LEAGUES[leagueOf(s)].fees[s.calendar[s.at].cup ? 1 : 0]);

/** Have you entered the championship that is next? Its races are away from home, the first one too. */
export const isAway = (s) => !!s.run && !!s.calendar[s.at].cup;
/** Are you between a championship's races? Then you are at the road garage, not the hangar. */
export const onRoad = (s) => isAway(s) && s.run.t.round > 0;

/* ---------- Racing an event ---------- */

/** Starts the next event, or carries on with the one under way. Returns s.run. */
export function startEvent(s) {
  if (!s.run) {
    s.run = { t: runTable(s.calendar[s.at]), loaner: false, wrecked: false, owes: 0, purse: 0, spared: null };
  }
  return s.run;
}

/** An event's empty table. */
function runTable(event) {
  const { name, tracks } = eventInfo(event);
  return newTournament({ id: event.cup ?? (isOpen(event) ? 'open' : 'ranked'), name, tracks });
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

/** Lets the next event go by: no points for you, and the league races it without you. */
export const skipEvent = (s, rand = Math.random) => settleEvent(s, null, rand);

/**
 * Shares out the points and the title for an event, in every league, and moves the calendar on.
 *   grid   your grid's final order [{ id, scored }] (scored false: out of every race, so no points), or null if you skipped it
 * An open race changes nothing but the calendar.
 * Returns { open, cup (its id or null), place (yours, or null), points (yours), title (a title key you won, or null),
 * season (the season that just ended, see endSeason, or null) }.
 */
function settleEvent(s, grid, rand) {
  const event = s.calendar[s.at], mine = leagueOf(s), open = isOpen(event);
  if (open) {
    // A guest (career.js legendGuest) races for the show, and isn't in the way of your place.
    const place = grid ? grid.filter((e) => isMember(e.id)).findIndex((e) => e.id === YOU) + 1 : null;
    s.results.push(grid ? { place, points: 0 } : null);
    s.run = null;
    s.at++;
    s.field = drawField(s, rand);
    return { open, cup: null, place, points: 0, title: null, season: null };
  }
  const place = grid ? grid.findIndex((e) => e.id === YOU) + 1 : null;
  const before = s.points[YOU] ?? 0;
  let title = null;
  s.leagues.forEach((members, league) => {
    const cup = event.cup ? LEAGUES[league].cups[LEAGUES[mine].cups.indexOf(event.cup)] : null;
    const scale = cup ? CUP_POINTS : EVENT_POINTS;
    const raced = league === mine && grid ? grid : [];
    raced.forEach((e, i) => { if (e.scored) s.points[e.id] = (s.points[e.id] ?? 0) + scale[i]; });
    // Everyone else, in grids of six. If you skipped it, one grid is a pod short.
    const rest = shuffle(members.filter((id) => id !== YOU && !raced.some((e) => e.id === id)), rand);
    const grids = [];
    for (let i = 0; i < rest.length; i += GRID_SIZE) grids.push(onTheDay(rest.slice(i, i + GRID_SIZE), rand));
    for (const g of grids) g.forEach((id, i) => { s.points[id] = (s.points[id] ?? 0) + scale[i]; });
    if (!cup) return;
    // The title goes to the winner of your grid if you raced, or of the first grid.
    const champion = raced.length ? raced[0].id : grids[0][0];
    s.holders[cup] = champion;
    if (champion === YOU) { title = cup; winTitle(s, cup); }
  });
  const points = (s.points[YOU] ?? 0) - before;
  s.results.push(grid ? { place, points } : null);
  s.run = null;
  if (event.cup) s.pack = newPack();
  s.at++;
  if (s.at < s.calendar.length) {
    s.field = drawField(s, rand);
    return { open, cup: event.cup ?? null, place, points, title, season: null };
  }
  return { open, cup: event.cup ?? null, place, points, title, season: endSeason(s, rand) };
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

/* ---------- Loading ---------- */

const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isCount = (v) => Number.isInteger(v) && v >= 0;
const isMember = (id) => id === YOU || !!racerDef(id);

/**
 * A safe season from a saved one, or a new one. Racers this version doesn't know (or knows twice) give up
 * their places to the ones missing. A calendar that no longer fits starts that season again from its first event.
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

  const mine = leagueOf(s), calendar = savedCalendar(raw.calendar, s.calendar);
  if (!calendar || !isCount(raw.at) || raw.at >= calendar.length || !Array.isArray(raw.results) || raw.results.length !== raw.at) return s;
  s.calendar = calendar.some(isOpen) ? calendar : withOpens(calendar, raw.at, !!raw.run, s.calendar);
  s.at = raw.at;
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

/** A saved calendar, or null if its scoring events are not those of a season in this league, like the fresh one. */
function savedCalendar(raw, fresh) {
  if (!Array.isArray(raw)) return null;
  const calendar = raw.map((e) => (e?.cup ? { cup: e.cup } : isTrackId(e?.open) ? { open: e.open } : { track: e?.track })), races = scoring(calendar);
  const fits = scoring(fresh).length === races.length && scoring(fresh).every((e, i) => (e.cup ? races[i].cup === e.cup : isTrackId(races[i].track)));
  return fits && !isOpen(calendar.at(-1)) ? calendar : null;
}

/** A season begun before there were open races (v0.91): what is left of it gets the ones a new season has there. started: the event at `at` is under way. */
function withOpens(calendar, at, started, fresh) {
  let k = -1;
  const before = scoring(fresh).map(() => []);
  for (const [i, e] of fresh.entries()) if (isOpen(e)) before[scoring(fresh.slice(0, i)).length].push(e);
  return calendar.flatMap((e) => (++k < at || (k === at && started) ? [e] : [...before[k], e]));
}

/** The event under way, if every part of it still makes sense; otherwise null, and it starts again. */
function sanitizeRun(s, raw) {
  const t = raw?.t, event = s.calendar[s.at], { tracks } = eventInfo(event), known = [YOU, ...s.field];
  if (!isObject(t) || !Array.isArray(t.entries) || !isCount(t.round) || t.round >= tracks.length || t.tracks?.join() !== tracks.join()) return null;
  const result = (r) => (isCount(r?.pos) && r.pos >= 1 ? { pos: r.pos, points: r.dnf ? 0 : POINTS[r.pos - 1] ?? 0, dnf: r.dnf ? String(r.dnf).slice(0, 40) : null } : null);
  const entries = [];
  for (const e of t.entries) {
    if (!known.includes(e?.key) || entries.some((x) => x.key === e.key) || !Array.isArray(e.results)) return null;
    const results = e.results.slice(0, t.round).map(result);
    if (results.length !== t.round || results.includes(null)) return null;
    entries.push({ key: e.key, name: racerDef(e.key)?.name ?? 'You', human: e.key === YOU, points: results.reduce((n, r) => n + r.points, 0), results });
  }
  if (entries.length !== (t.round ? known.length : 0)) return null;
  // The latest race's own table (lastRound) is only for the screen straight after it.
  return { t: { ...runTable(event), round: t.round, entries }, loaner: raw.loaner === true, wrecked: raw.wrecked === true, owes: isCount(raw.owes) ? raw.owes : 0,
    purse: isCount(raw.purse) ? raw.purse : 0, spared: typeof raw.spared === 'string' ? raw.spared : null };
}
