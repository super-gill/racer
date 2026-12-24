/**
 * What a race means for the career: prize money, damage, season points, and what the results and
 * standings say about them. The rules themselves are in shared/career.js and shared/season.js.
 */
import { race, pods, standings } from '../shared/race.js';
import { track, trackInfo } from '../shared/track.js';
import { formatTime } from '../shared/utils.js';
import { toast } from './hud.js';
import { net } from './net.js';
import { savedDifficulty } from './lobby.js';
import { loadCareer, saveCareer } from './careerStore.js';
import { fixCost, garageSpec } from '../shared/garage.js';
import { entryProblems } from '../shared/entry.js';
import { settleRace, settleChallenge, legendGuest, scoreLeagueRace, damageLines, canRace, cupPod, recordTest } from '../shared/career.js';
import { drawField, lineUp, racedIn, leagueOf, eventEntry, titleOf, standingOf, wonTitles, LEAGUES } from '../shared/season.js';
import { LEGENDS } from '../shared/legends.js';
import { cupDef, isCupId } from '../shared/cups.js';
import { DIFFICULTY_NAMES } from '../shared/ai.js';
import { podSummary } from './hangar.js';
import { $, showLines, ordinal } from './dom.js';
import { client, SOLO_KEY, careerPod } from './state.js';

/** Season event: the pod for its next race, 'garage' or 'loaner' (shared/career.js cupPod). */
export const nextCupPod = (c) => cupPod(c, { picked: client.careerPod, wrecked: !!c.season.run?.wrecked, entry: eventEntry(c.season) });

/** How the local pod's race went, for the career (shared/career.js settleRace). */
const raceOutcome = () => ({
  loaner: careerPod() === 'loaner',
  season: client.season,
  track: trackInfo.id,
  difficulty: client.mode === 'lan' ? net.lobby?.difficulty : savedDifficulty(),
  win: client.mode === 'solo' && client.league ? client.league.win : null,
  end: Object.fromEntries(['engineL', 'engineR', 'cockpit'].map((k) => [k, client.localPod.components[k].integrity])),
  wrecked: client.wrecked,
});

/**
 * The race is over for the local pod: pays the prize (by place, at your league's rate, or by the AI difficulty on a LAN), puts the
 * damage on the pod and saves the career. Free-build pods and presets earn nothing and keep no damage.
 */
export function payRace(out) {
  if (client.paid || !client.localPod) return;
  client.paid = true;
  const el = $('results-pay');
  if (client.lesson) { showLines(el, [out ? 'That happens to everyone. Race again, or go on to your hangar.' : 'Your first race is done. Next, your hangar, where a career starts.']); return; }
  if (client.test) { showLines(el, testLines(out)); return; }
  if (!careerPod()) { el.textContent = 'Free play: career races earn credits.'; return; }
  if (client.challenge) { showLines(el, challengeLines(out)); return; }
  // A legendary guest takes no prize, so it doesn't count.
  const place = standings().filter((pod) => !pod.ai.guest).indexOf(client.localPod) + 1;
  const guest = pods.find((pod) => pod.ai.guest);
  const outcome = raceOutcome();
  const c = loadCareer();
  const { prize, restocked, damage, costs, fee, sponsors } = settleRace(c, { ...outcome, place, out });
  // Destroyed in a season event: the pod sits out the rest of it unless it is fully fixed.
  if (client.season && c.season.run && client.wrecked && !outcome.loaner) c.season.run.wrecked = true;
  saveCareer(c);
  const lines = [`+${prize} cr ${out ? 'for turning up' : `for ${ordinal(place)}`} (${outcome.win ? client.league.name : `${DIFFICULTY_NAMES[outcome.difficulty] ?? 'Normal'} AI`}${outcome.loaner ? ', half to the scrap dealer' : ''}). `
    + `You have ${c.credits} cr. ${restocked ? 'The junk yard has new ads.' : `New junk yard ads in ${c.shop.racesLeft} race${c.shop.racesLeft === 1 ? '' : 's'}.`}`];
  if (guest) lines.push(`${guest.name} raced for the show and takes no prize.${standings().indexOf(guest) > standings().indexOf(client.localPod) && !out ? ' You beat it!' : ''} Race for it on the pods page.`);
  if (sponsors) lines.push(...sponsorLines(sponsors));
  lines.push(...costLines(costs, fee));
  if (client.wrecked) lines.push(outcome.loaner ? 'The scrap dealer tows the loaner away. He has others.' : 'Your pod was towed home.');
  if (damage) {
    lines.push(...damageLines(damage));
    if (fixCost(c)) lines.push(`Fixing everything costs ${fixCost(c)} cr${canRace(c) ? '' : '. It can\'t race until the empty slots are filled'}.`);
  }
  showLines(el, lines);
  if (client.mode === 'solo' && !client.tournament && !outcome.loaner && !canRace(c)) $('results-prompt').textContent = 'Press Enter for the hangar';
  toast(`+${prize} cr`);
}

/** The race against a legendary pod is over: whether it is yours now, and what state your own is in. */
function challengeLines(out) {
  const { name } = LEGENDS[client.challenge], c = loadCareer(), { end, wrecked } = raceOutcome();
  const { damage, won } = settleChallenge(c, client.challenge, { won: !out && standings()[0] === client.localPod, end, wrecked });
  saveCareer(c);
  toast(won ? `${name} is yours!` : `${name} stays where it is`);
  return [won ? `You beat it. ${name} is yours, and waits for you with your other pods.` : `${name} wins, and leaves. It will race you again for another fee.`, wrecked ? 'Your pod was towed home.' : '', ...damageLines(damage),
    fixCost(c) ? `Fixing everything costs ${fixCost(c)} cr.` : ''].filter(Boolean);
}

/** What your sponsors paid for the race, and whose contract is over. */
function sponsorLines({ paid, done }) {
  return [paid.length ? `Sponsors: ${paid.map(({ name, cr }) => `+${cr} cr from ${name}`).join(', ')}.` : '',
    done.length ? `Contract over: ${done.join(', ')}.` : ''].filter(Boolean);
}

/** What the race cost you: the crew, your home track and any entry fee still owed. */
function costLines({ crew, home, lost }, fee) {
  const paid = [[fee, 'the entry fee you owed'], [crew, 'your crew'], [home, 'your home track']].filter(([cost]) => cost).map(([cost, what]) => `${cost} cr for ${what}`);
  return [paid.length ? `Costs: ${paid.join(', ')}.` : '', lost.length ? `You can't pay for ${lost.join(' or ')}, so you are back to what is free.` : ''].filter(Boolean);
}

/** A test run is over: the best lap against your times on this track, which it joins. */
function testLines(out) {
  const free = 'A test run: no prize, and the crew puts the pod back as it was.';
  const lap = client.localPod.bestLap;
  if (lap == null) return [out ? 'No lap finished.' : 'No time set.', free];
  const c = loadCareer(), before = recordTest(c, trackInfo.id, lap);
  saveCareer(c);
  const what = track.closed ? 'Best lap' : 'Run';
  if (!before) return [`${what} ${formatTime(lap)}. That is the time to beat.`, free];
  const gap = (was) => (Math.abs(lap - was) < 0.005 ? 'level with' : `${Math.abs(lap - was).toFixed(2)} s ${lap < was ? 'quicker' : 'slower'} than`);
  return [lap < before.best ? `New best: ${formatTime(lap)}, ${gap(before.best)} your old best.` : `${what} ${formatTime(lap)}, ${gap(before.best)} your best (${formatTime(before.best)}).`,
    before.last !== before.best ? `${(gap(before.last))[0].toUpperCase()}${gap(before.last).slice(1)} your last test (${formatTime(before.last)}).` : '', free].filter(Boolean);
}

/** Restarting or leaving a solo career race part way: no prize, and the damage so far stays on the pod. */
export function settleAbandoned() {
  if (client.mode !== 'solo' || client.screen !== 'race' || client.paid || client.test || race.phase === 'countdown' || careerPod() !== 'garage') return;
  client.paid = true;
  const c = loadCareer();
  settleRace(c, { ...raceOutcome(), abandoned: true });
  saveCareer(c);
  toast('Race abandoned: the damage stays on your pod');
}

// A replay stands in for the race while it is watched, so it is put away first: the race itself is what counts.
addEventListener('pagehide', () => { client.replay?.leave(); settleAbandoned(); settleSeasonRace(); });

/**
 * Leaving a season race that has started, by quitting or closing the page: it counts. Out part way, you
 * retire from it with no points; the others score as they stand. Before the start nothing is lost.
 */
export function settleSeasonRace() {
  if (!client.season || client.scored || client.screen !== 'race' || race.phase === 'countdown') return;
  const order = standings();
  if (client.localPod.active) {
    client.localPod.dnf = 'Retired';
    order.push(...order.splice(order.indexOf(client.localPod), 1));
  }
  scoreSeason(order);
}

/** Scores a season race in the career save. Returns what the event came to if that was its last race, or null. */
export function scoreSeason(order) {
  client.scored = true;
  const c = loadCareer();
  if (!c.season.run) return null;                 // already settled, in another tab
  client.tournament = c.season.run.t;
  racedIn(c.season, careerPod() === 'loaner');
  const done = scoreLeagueRace(c, tableRows(order));
  saveCareer(c);
  return done;
}

/** A race's final order as tournament.js scoreRace wants it: racers go by their id, the usual AI drivers by name. */
export const tableRows = (order) => order.map((pod) => ({
  key: pod === client.localPod ? SOLO_KEY : pod.ai.id ?? `ai:${pod.name}`, name: pod.name, human: pod === client.localPod, dnf: pod.dnf,
}));

/** What a finished season event brought you: points, prize money, a title, and where the season stands or ended. */
export function eventLines({ place, points, prize, loaner, fee, title, season, gift, deal }) {
  const c = loadCareer(), now = standingOf(c.season), lines = [];
  const named = (key) => wonTitles(c.season).find((w) => w.title === key).name;
  lines.push(`${points ? `+${points}` : 'No'} ranking points for ${ordinal(place)}.${prize ? ` +${prize} cr${loaner ? ' (half, for using the loaner)' : ''}.` : ''}${fee ? ` ${fee} cr of it went on the entry fee you owed.` : ''}`);
  if (title) lines.push(`You are the ${named(title)}!`);
  const first = title && isCupId(title) ? cupDef(title).first : null;
  const whole = first && c.parked.some((p) => (first.legend ? p.body === first.legend : p.name === first.pod?.name));
  if (gift) lines.push(`Your prize: ${gift}. ${title && c.prizes.owed.includes(title) ? 'Pick it on the season board.' : whole ? 'It waits with your other pods.' : 'It is on the rack.'}`);
  lines.push(...deal);
  if (!season) {
    lines.push(`${LEAGUES[now.league].name}: ${ordinal(now.place)} of 12. Ranked ${ordinal(now.rank)} of 60.`);
    return lines;
  }
  const was = LEAGUES[season.league], next = LEAGUES[season.to];
  lines.push(`Season ${season.n} is over: ${ordinal(season.place)} in the ${was.name}.${season.bonus ? ` You are the ${named(was.id)}! +${season.bonus} cr.` : ''}`);
  lines.push(season.to > season.league ? `Invited up to the ${next.name}.` : season.to < season.league ? `Down to the ${next.name} for next season.` : `Another season in the ${next.name}.`);
  return lines;
}

/** Titles for the results and standings: career races only. */
export function seasonTitles() {
  if (!client.drivers) return undefined;
  const { season } = loadCareer();
  return (key) => titleOf(season, key);
}

/** Between a championship's races: why the next one is in the loaner, and what would change that. */
function loanerNote(c) {
  const next = 'The next race is in the scrap dealer\'s loaner (half the prizes)';
  if (!canRace(c)) return `${next} until the empty slots are filled.`;
  if (c.season.run?.wrecked && fixCost(c)) return `${next}, unless you fix everything on your pod first.`;
  return `${next}, because your pod doesn't meet the entry rules. ${entryProblems(garageSpec(c), eventEntry(c.season)).join(' ')} Press Esc to put that right in the hangar.`;
}

/** Between the races of a championship: what state your pod is in, and R to fix it. */
export function showCupRepairs(note = '') {
  if (!client.season || client.careerPod === 'loaner') return;
  const c = loadCareer(), cost = fixCost(c);
  showLines($('standings-pay'), [note, podSummary(c),
    nextCupPod(c) === 'garage' ? '' : loanerNote(c),
    cost ? `R: ${c.credits >= cost ? 'fix everything' : 'fix what you can afford'}. All of it costs ${cost} cr, you have ${c.credits} cr.` : ''].filter(Boolean));
}

/** Five racers from your league, for an ordinary career race. Now and then a legendary pod takes the last one's place. */
export function leagueRivals(track) {
  const c = loadCareer(), { season } = c, guest = legendGuest(c, track);
  client.league = LEAGUES[leagueOf(season)];
  const field = drawField(season).map((id) => lineUp(season, id));
  return guest ? [...field.slice(0, -1), guest] : field;
}
