/**
 * Tournaments: a cup (cups.js) is a series of races, one track after another, with points for where you finish and a running
 * table between races. Pure data, no graphics or network, so the solo client and the LAN host keep
 * score the same way.
 *
 * Everyone who starts a race is in the table from then on, under a key the caller picks (the LAN host
 * uses the player's name, so a refreshed tab keeps its points). A player who joins halfway starts on zero.
 */
import { TRACKS } from './tracks.js';
import { CUPS } from './cups.js';

/** Points for 1st to 6th. A pod that is out of the race (wrecked, out of fuel) scores nothing. */
export const POINTS = [10, 8, 6, 5, 4, 3];
/** After the humans are done, the rest of the field is raced to the line for up to this long. */
export const FINISH_FIELD_LIMIT = 90;

/** Starts a cup from cups.js. */
/** @param {{ id: string, name: string, tracks: string[] }} cup */
export function newTournament(cup = CUPS[0]) {
  return { cup: cup.id, name: cup.name, round: 0, tracks: [...cup.tracks], entries: [], lastRound: null };
}

/** Track id of the next race, or null once the series is over. */
export const nextTrack = (t) => t.tracks[t.round] ?? null;
export const isOver = (t) => t.round >= t.tracks.length;
export const trackName = (id) => TRACKS.find((tr) => tr.id === id)?.name ?? id;

/**
 * Scores one race. order: the race's final standings, best first, as
 * [{ key, name, human, dnf }] where dnf is the reason a pod is out (or null).
 * Returns what each entry got, in race order.
 */
export function scoreRace(t, order) {
  const round = t.round;
  const results = order.map((r, i) => {
    let e = t.entries.find((x) => x.key === r.key);
    if (!e) { e = { key: r.key, name: r.name, human: !!r.human, points: 0, results: [] }; t.entries.push(e); }
    e.name = r.name;
    const points = r.dnf ? 0 : POINTS[i] ?? 0;
    e.points += points;
    e.results[round] = { pos: i + 1, points, dnf: r.dnf || null };
    return { key: e.key, name: e.name, pos: i + 1, points, dnf: r.dnf || null };
  });
  t.lastRound = { round, track: t.tracks[round], results };
  t.round++;
  return results;
}

/**
 * The table, leader first. Ties on points go to whoever has more wins, then more seconds, and so on;
 * then to whoever did better in the latest race.
 */
export function table(t) {
  const finishes = (e) => {
    const counts = POINTS.map(() => 0);
    for (const r of e.results) if (r && !r.dnf && r.pos <= counts.length) counts[r.pos - 1]++;
    return counts;
  };
  const latest = (e) => {
    for (let i = e.results.length - 1; i >= 0; i--) if (e.results[i]) return e.results[i].dnf ? 99 : e.results[i].pos;
    return 100;
  };
  return [...t.entries].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    const fa = finishes(a), fb = finishes(b);
    for (let i = 0; i < fa.length; i++) if (fa[i] !== fb[i]) return fb[i] - fa[i];
    return latest(a) - latest(b);
  });
}

/**
 * What the standings screen shows (also what the LAN host sends): the series so far and the table.
 * Plain JSON.
 */
export function standingsView(t) {
  return {
    cup: t.cup,
    name: t.name,
    round: t.round,
    tracks: t.tracks.map((id) => ({ id, name: trackName(id) })),
    over: isOver(t),
    last: t.lastRound,
    table: table(t).map((e) => ({
      key: e.key, name: e.name, human: e.human, points: e.points,
      results: t.tracks.map((_, i) => e.results[i] ?? null),
    })),
  };
}
