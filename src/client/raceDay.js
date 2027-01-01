/**
 * Race day: what goes on around a race of the season, from getting to the track to being back at your tent. What each kind
 * of race has is in shared/raceDay.js. The scenes are shown by dayScenes.js, the tents and the crowd are paddock.js, and
 * who starts where is worked out in shared (qualifying.js, season.js).
 *
 *   arrive() ... out of your tent, qualifying ... down the grid ... the race ... overTheLine() ... backAtTheTent()
 */
import * as THREE from 'three';
import { race, pods, standings, bestRun, QUALIFYING_RUNS } from '../shared/race.js';
import { flyingField, byTime } from '../shared/qualifying.js';
import { raceDay, inThePits } from '../shared/raceDay.js';
import { setQualified, startingGrid } from '../shared/season.js';
import { trackInfo, track, startIndex } from '../shared/track.js';
import { isSprint } from '../shared/tracks.js';
import { formatTime, clamp } from '../shared/utils.js';
import { openPaddock, closePaddock, gatherCrowd, sendCrowdHome, inPaddock, inSight, standBeside, leaveGrid, tentOf, rowEnds, enginesAt } from './paddock.js';
import { showScene, showCaption, closeScene } from './dayScenes.js';
import { watchFromTrackside, leaveTrackside } from './tracksideCamera.js';
import { effects, particles } from './effects.js';
import { makeRoom } from './podRig.js';
import { audio } from './audio.js';
import { loadCareer, saveCareer } from './careerStore.js';
import { savedDifficulty } from './lobby.js';
import { $, escapeHtml, ordinal } from './dom.js';
import { client, SOLO_KEY } from './state.js';

const FINISH_SECONDS = 5;                // the camera on you after the line, before what comes next
const FINISH_HOLD = 0.8;                 // of those, the first can't be skipped: a button held in the race isn't meant for this
const FLY_FOR = 7;                       // milliseconds of each frame that the others' qualifying takes, while you look around

let steps = null;                        // how to get to the race: { qualify(), grid(), race() } (soloRace.js)
let field = [];                          // everybody in it: [{ key, name, number, spec, place }]
let others = null, times = null;         // the others' qualifying under way (qualifying.js), and what it came to
let crossed = 0, quiet = null, end = 1;

const ease = (k) => k * k * (3 - 2 * k), mix = (a, b, k) => a + (b - a) * k;

/** What the next race of the season has around it, or null if there is nothing under way. Call it once the field is set up. */
export function planDay() {
  const c = loadCareer(), day = raceDay(c.season);
  if (!day) return null;
  const all = pods.map((pod) => ({ key: pod === client.localPod ? SOLO_KEY : pod.ai.id, name: pod === client.localPod ? 'You' : pod.name, number: pod.spec.livery.number, spec: pod.spec }));
  field = inThePits(c.season, all);
  others = times = null;
  crossed = 0;
  if (day.show.qualify && c.season.run.qualified) day.show = { ...day.show, qualify: false };       // you were here before, and did that
  return day;
}

/** Who starts where in it, from the front, or null: you at the back. */
export function gridToday() { const { season } = loadCareer(); return season.run ? startingGrid(season) : null; }

/* ---------- Getting there ---------- */

/** The race is set up, and you arrive. how: soloRace.js's way to each of what comes next. */
export function arrive(how) {
  steps = how;
  const { show, name, race: which, stakes } = client.day, short = show.qualify ? 'straight to qualifying' : 'straight to the grid';
  if (show.pits) { openPaddock(field); end = clearEnd(); }
  gatherCrowd();
  hush();
  quiet = audio.cheer(0.35);
  // The machines on the grid aren't there yet: they are in their tents.
  for (const v of client.views.values()) v.root.visible = !show.pits;
  if (show.qualify) others = flyingField(client.drivers, trackInfo.id, savedDifficulty());
  showScene({
    words: { title: name, line: which, note: stakes }, keys: `Enter: carry on   Esc: ${short}`,
    seconds: 5.5, film: show.pits ? overTheTents : overTheTrack, then: show.pits ? walkThePits : toTheTrack, back: toTheTrack,
  });
}

/** Down over the tents, with the start behind them. */
function overTheTents(k, t, shot) {
  const s = ease(k), half = rowEnds()[1];
  flyTheOthers();
  overTheEnd(end, s, shot.from);
  inPaddock(mix(0, -end * half * 0.3, s), mix(4, 3, s), mix(20, 12, s), shot.to);
}
/** Where that camera is, coming over the right (1) or the left (-1) end of the row. */
const overTheEnd = (side, s, out) => inPaddock(side * (rowEnds()[1] + mix(60, 10, s)), mix(74, 40, s), mix(-120, -74, s), out);
/** The end that you can see the start from, or the right one. */
function clearEnd() {
  const p = track.pts[startIndex], start = new THREE.Vector3(p.x, 12, p.y), tents = inPaddock(0, 8, -YOUR_TENT);
  return [1, -1].find((side) => [0, 0.5, 1].every((s) => { const at = overTheEnd(side, s, new THREE.Vector3()); return inSight(at, start) && inSight(at, tents); })) ?? 1;
}

/** Without a paddock: in over the road, down to the start. */
function overTheTrack(k, t, shot) {
  const s = ease(k), p = track.pts[startIndex], along = mix(170, 92, s), aside = mix(60, 16, s);
  shot.from.set(p.x + p.tx * along + p.nx * aside, mix(60, 17, s), p.y + p.ty * along + p.ny * aside);
  shot.to.set(p.x - p.tx * 24 * s, 5, p.y - p.ty * 24 * s);
}

function walkThePits() {
  const rows = field.map((e) => `<tr${e.key === SOLO_KEY ? ' class="me"' : ''}><td>${e.number}</td><td>${escapeHtml(e.name)}</td><td>${e.place ? ordinal(e.place) : ''}</td></tr>`).join('');
  showScene({
    side: `<div class="label">In the pits</div><table>${rows}</table>`, keys: `Enter: carry on   Esc: ${client.day.show.qualify ? 'straight to qualifying' : 'straight to the grid'}`,
    seconds: 7, film: alongTheTents, then: toTheTrack, back: toTheTrack,
  });
}

function alongTheTents(k, t, shot) {
  const [left, right] = rowEnds(), x = mix(left - 16, right - 22, ease(k));
  flyTheOthers();
  inPaddock(x, 4.6, 15, shot.from);
  inPaddock(x + 40, 3.6, -14, shot.to);
  shot.fov = 42;
}

/** Out of your tent if there is qualifying, or to the grid. */
function toTheTrack() {
  if (!client.day.show.qualify) { toTheGrid(); return; }
  const runs = isSprint(trackInfo) ? 'Two runs' : 'Two laps';
  showScene({
    words: { title: 'Qualifying', line: `${runs}. Your best one sets where you start.`, note: 'Break anything and your crew mends it for nothing, but that one doesn\'t count.' },
    keys: 'Enter: go out   Esc: miss it, and start last', film: outOfTheTent, then: goOut, back: missQualifying,
  });
}

function outOfTheTent(k, t, shot) {
  const x = tentOf(SOLO_KEY), sway = Math.sin(t * 0.5);
  flyTheOthers();
  inPaddock(x + 2.2 + sway * 0.25, 5.9 + 0.08 * Math.sin(t * 0.9), -YOUR_TENT - 7.5, shot.from);
  inPaddock(x - 0.4 + sway * 0.1, 2.8, -YOUR_TENT + 16, shot.to);
  shot.fov = 60;
  shot.near = 0.3;
}
const YOUR_TENT = 12;                    // how far back in the paddock the middle of a tent is

/* ---------- Qualifying ---------- */

/** A little more of the others' qualifying. They fly it for real, one after another, while there is something else to look at. */
function flyTheOthers() {
  const until = performance.now() + FLY_FOR;
  while (others && performance.now() < until) flyOn();
}
function flyOn() {
  const { done, value } = others.next();
  if (done) { others = null; times = value; }
}
function othersTimes() {
  while (others) flyOn();
  return times ?? [];
}

function goOut() {
  othersTimes();
  leaveThePits();
  steps.qualify();
}

function missQualifying() {
  keepTimes(null);
  toTheGrid();
}

/** Puts the grid in the career: you, with this time or none, among the others. */
function keepTimes(mine) {
  const c = loadCareer(), all = byTime([...othersTimes(), { key: SOLO_KEY, time: mine }]);
  if (!c.season.run || c.season.run.t.round) return;
  setQualified(c.season, all);
  saveCareer(c);
}

export const inQualifying = () => client.screen === 'race' && race.session === 'qualifying';

/** Both runs are over, or you have had enough: on to the grid. */
export function endQualifying() {
  keepTimes(bestRun(client.localPod));
  toTheGrid();
}

/** Leaving in the middle of it. What you have done stands, and the race waits for you. Before your first run nothing has happened. */
export function settleQualifying() {
  if (!inQualifying() || !client.day || (client.localPod.fresh && !client.localPod.runs.length)) return;
  keepTimes(bestRun(client.localPod));
}

/** Everybody's best so far, the quickest first: [{ key, name, time }]. */
function bestSoFar() {
  const names = new Map(field.map((e) => [e.key, e.name]));
  return byTime([...(times ?? []), { key: SOLO_KEY, time: bestRun(client.localPod) }]).map((e) => ({ ...e, name: names.get(e.key) }));
}

/** The board of best laps, while you qualify. Returns what the race display says of it: { place, of, run, runs }, or null out of qualifying. */
export function showBestLaps() {
  const show = inQualifying() && !!client.day && !client.replay;
  $('best-laps').classList.toggle('show', show);
  if (!show) return null;
  const all = bestSoFar(), html = all.map((e, i) => `<tr${e.key === SOLO_KEY ? ' class="me"' : ''}><td>${i + 1}</td><td>${escapeHtml(e.name)}</td><td>${e.time == null ? '--' : lapTime(e.time)}</td></tr>`).join('');
  const table = $('best-laps-table');
  if (table.dataset.rows !== html) { table.dataset.rows = html; table.innerHTML = html; }
  return { place: all.findIndex((e) => e.key === SOLO_KEY) + 1, of: all.length, run: Math.min(QUALIFYING_RUNS, client.localPod.runs.length + 1), runs: QUALIFYING_RUNS };
}
const lapTime = (s) => (s < 60 ? s.toFixed(2) : formatTime(s));

/* ---------- The grid ---------- */

function toTheGrid() {
  leaveThePits();
  if (client.day.show.qualify) steps.grid();
  hush();
  if (!client.day.show.lineUp) { steps.race(); return; }
  // From the far end of the grid to you: the front, or the back if you are at the front.
  const order = [...pods].sort((a, b) => (a.slot ?? pods.indexOf(a)) - (b.slot ?? pods.indexOf(b))), me = order.indexOf(client.localPod);
  const row = me < 2 && order.length > 2 ? order.slice(me).reverse() : order.slice(0, me + 1);
  const qualified = new Map((loadCareer().season.run?.qualified ?? []).map((q) => [q.key, q.time]));
  const captions = row.map((pod) => {
    const time = qualified.get(pod === client.localPod ? SOLO_KEY : pod.ai.id);
    return { title: pod === client.localPod ? 'You' : pod.name, line: `Starts ${ordinal(order.indexOf(pod) + 1)}`, note: time != null ? `Best lap ${lapTime(time)}` : qualified.size ? 'No time' : '' };
  });
  if (!track.closed) for (const c of captions) c.note = c.note.replace('Best lap', 'Best run');
  quiet = audio.cheer(0.45);
  standBeside(order);
  showScene({
    words: captions[0], keys: 'Enter: to the start', seconds: Math.max(4, 1.5 * row.length),
    film: (k, t, shot, dt) => {
      idle(dt);
      const at = k * (row.length - 1), near = Math.min(row.length - 1, Math.round(k * row.length - 0.5)), a = row[Math.floor(at)], b = row[Math.ceil(at)], s = ease(at % 1);
      // Low, in front of each machine in turn and towards the middle of the road, looking back at it.
      const p = track.pts[startIndex], lateral = (pod) => (pod.x - p.x) * p.nx + (pod.y - p.y) * p.ny;
      const spot = (pod) => { const side = lateral(pod) > 0 ? -1 : 1, c = Math.cos(pod.heading), d = Math.sin(pod.heading); return [pod.x + c * 17 - d * 7.5 * side, pod.y + d * 17 + c * 7.5 * side]; };
      const [ax, ay] = spot(a), [bx, by] = spot(b);
      shot.from.set(mix(ax, bx, s), 3.2, mix(ay, by, s));
      shot.to.set(mix(a.x, b.x, s), 1.9, mix(a.y, b.y, s));
      shot.fov = 46;
      return captions[clamp(near, 0, row.length - 1)];
    },
    then: () => { hush(); leaveGrid(); steps.race(); },
  });
}

/** The machines on the grid tick over. */
function idle(dt) {
  makeRoom(client.views.values());
  for (const v of client.views.values()) v.update(dt, performance.now() / 1000);
  particles.update(dt);
}

/* ---------- Afterwards ---------- */

/** You are over the line. Returns how long until what comes next. */
export function overTheLine() {
  crossed = performance.now();
  leaveTrackside();
  quiet = audio.cheer(standings()[0] === client.localPod ? 0.8 : 0.5);
  tellFinish();
  return FINISH_SECONDS;
}

/** Are the words of the finish still up? */
const atTheLine = () => crossed > 0 && client.resultsTimer > 0;

function tellFinish() {
  const order = standings(), me = client.localPod, place = order.indexOf(me) + 1, next = order[place === 1 ? 1 : 0];
  const gap = next?.finished ? Math.abs(next.finishTime - me.finishTime).toFixed(2) : null;
  const line = place === 1 ? (gap ? `${gap} ahead of ${next.name}` : 'You win') : `${next.name} wins by ${gap}`;
  showCaption({ title: ordinal(place), line, note: '' }, 'Enter: carry on');
}

/** After the line the trackside cameras have you, for as long as the race is on the screen. Returns whether they do. */
export function filmFinish(dt) {
  if (!crossed || client.screen !== 'race' || client.replay || !client.localPod.finished) return false;
  watchFromTrackside(client.localPod, client.paused ? 0 : dt);
  if (atTheLine()) tellFinish();
  return true;
}

/** Enter or Esc over the line: no need to wait. Returns whether that is what they were for. In the first moment they do nothing, as they were meant for the race. */
export function skipFinish(pressed) {
  if (!atTheLine() || client.paused || !['Enter', 'Escape'].some((key) => pressed.has(key))) return false;
  if (performance.now() - crossed >= FINISH_HOLD * 1000) client.resultsTimer = 1e-6;
  return true;
}

/** The race is over for you, before the results: back at your tent if you brought it home. then: the results. */
export function backAtTheTent(then) {
  const me = client.localPod, home = client.day.show.back && me.finished && !client.day.told;
  client.day.told = true;
  closeScene();
  if (!home) { then(); return; }
  openPaddock(field);
  const parts = [['Left engine', me.components.engineL], ['Right engine', me.components.engineR], ['Cockpit', me.components.cockpit]];
  const bars = parts.map(([name, { integrity }]) => {
    const left = Math.round(integrity * 100);
    return `<div class="day-bar"><span>${name}</span><span>${left}%</span><i class="${left > 60 ? 'good' : left > 35 ? 'worn' : 'bad'}"><b style="width: ${left}%"></b></i></div>`;
  }).join('');
  const engines = enginesAt(SOLO_KEY), wear = parts.slice(0, 2).map(([, part]) => 1 - part.integrity);
  let puffs = 0;
  leaveTrackside();
  showScene({
    words: { title: 'Back in the pits' }, side: `<div class="label">What it cost you</div>${bars}`, keys: 'Enter: the results',
    film: (k, t, shot, dt) => {
      // Hot metal, and smoke from whatever is hurt.
      for (puffs += dt * 14; puffs > 1; puffs--) engines.forEach((e, i) => { if (Math.random() < 0.25 + wear[i]) effects.damageSmoke(e.x, e.y + 0.6, e.z, 0, 0, clamp(wear[i], 0.05, 0.5)); });
      particles.update(dt);
      const x = tentOf(SOLO_KEY), sway = Math.sin(t * 0.25);
      inPaddock(x - 11 + sway * 2, 4.6, 13, shot.from);
      inPaddock(x + 1.5, 3.4, -10, shot.to);
      shot.fov = 44;
    },
    then: () => { leaveThePits(); client.screen = 'race'; then(); },
  });
}

/* ---------- Leaving ---------- */

function hush() { quiet?.(); quiet = null; }

function leaveThePits() {
  closeScene();
  closePaddock();
  leaveGrid();
  particles.clear();
  for (const v of client.views.values()) v.root.visible = true;
}

/** Out of there, whatever was going on. */
export function leaveDay() {
  others = times = steps = null;
  crossed = 0;
  field = [];
  hush();
  leaveTrackside();
  if (!client.day) return;
  client.day = null;
  leaveThePits();
  sendCrowdHome();
}
