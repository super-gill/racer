/**
 * The race: pods on the grid, countdown, the fixed simulation step, lap counting and standings.
 * Runs without graphics, so the same code runs in the browser for a solo race and on the Node host
 * for a LAN race (server/lanRace.js).
 *
 * Human pods are driven by raw input passed to simStep (see applyHumanInput in levers.js);
 * everything else is driven by the AI.
 */
import { AI_DRIVERS, GRID, HUMAN_AI, FIXED_DT } from './config.js';
import { PRESETS, DEFAULT_PLAYER_POD, sanitizeSpec, specColor, clone } from './podPresets.js';
import { track, wrapIndex, indexDelta, loadTrack, trackInfo, startIndex, lapSamples, raceLaps, setLaps, roadCentre, gates, pitLane } from './track.js';
import { updatePit, inService, leaveGarage } from './pits.js';
import { tuning } from './tuning.js';
import { Pod } from './pod.js';
import { applyHumanInput } from './levers.js';
import { aiDrive, checkAiStuck, DEFAULT_DIFFICULTY, sanitizeDifficulty } from './ai.js';
import { stepPodPhysics, stepDeadPod, collideWithTrack, collideWithObstacles, collidePods } from './physics.js';
import { stepGive } from './podGive.js';
import { updateTangles } from './tangle.js';
import { emit } from './events.js';
import { FUEL_MAPS } from './fuelMap.js';
import { cleanSetup, crewSetup, startingFuel, startingWater } from './raceSetup.js';
import { sanitizeHeatTarget } from './flaps.js';
import { updateAero } from './aero.js';
import { updateHazards } from './hazards.js';

export const race = {
  phase: 'countdown',   // 'countdown' | 'racing' | 'finished' (every human finished or out; AI may still be going)
  countdown: 0,
  session: 'race',      // 'race' | 'qualifying' (alone on the track, each run timed: see endRun)
  time: 0,
  finishOrder: [],
};

/** Seconds on the grid from the pods being held there to the start. */
export const COUNTDOWN = 4.2;
/** The starting lights: how many there are, the seconds between one coming on and the next, and how long all of them stay on. They go out at the start. */
export const LIGHTS = 5;
const LIGHT_EVERY = 0.7, LIGHTS_HOLD = 1;
/** How many of them are on now. */
export const lightsOn = () => (race.phase === 'countdown' && race.session === 'race' ? Math.max(0, Math.min(LIGHTS, Math.floor((LIGHTS_HOLD - race.countdown) / LIGHT_EVERY + LIGHTS + 1e-9))) : 0);

/** Qualifying: timed runs each, the best of them counts. A run is a lap, or a sprint from end to end. */
export const QUALIFYING_RUNS = 2;
/** Samples before the line that a lap's run-up starts, seconds between the sprints of qualifying. */
const RUN_UP = 30, BACK_AFTER = 4;

/** All pods, in grid order unless setupRace was given another. Pod.slot is where each one starts. */
export const pods = [];
/** Set up for a test run: on a track with a pit lane it starts there, not on the grid. */
let testRun = false;

/**
 * Creates the field: AI drivers first, then the humans at the back of the grid.
 * humans: [{ name, spec, crew, key }] where spec is a Pod Workshop spec (sanitised here) and crew, if any, a pit crew (crew.js).
 * trackId: which track (tracks.js) to race on; left out, the track already loaded.
 * difficulty: how well the AI drives, 'easy' | 'normal' | 'hard' (ai.js).
 * drivers: who the AI drives as, [{ name, spec (or pod, a preset's name), lane, pace, ... }], instead of AI_DRIVERS.
 *   One with a level (ai.js) drives at that, whatever the difficulty.
 * alone: no AI field, just the humans against the clock (a test run). With a pit lane, they pull out of their garage.
 * grid: who starts where, from the front: AI drivers by id (or name), humans by key. An AI driver who isn't in it has the place of
 *   one who is and isn't racing (a guest's, legendGuest in career.js). Left out, or with a human missing, the humans start at the back.
 * qualifying: timed runs instead of a race, for one pod with the track to itself. A crash is mended for nothing, but that run is lost.
 * Rivals start on the setup their crew picks (raceSetup.js), humans on a full load until theirs is chosen (loadSetup).
 * Returns the human pods in the same order.
 */
export function setupRace(humans = [{ name: 'You', spec: PRESETS[DEFAULT_PLAYER_POD] }], trackId = trackInfo.id, difficulty = DEFAULT_DIFFICULTY, { alone = false, drivers = AI_DRIVERS, grid = null, qualifying = false } = {}) {
  difficulty = sanitizeDifficulty(difficulty);
  loadTrack(trackId);
  testRun = alone;
  race.session = qualifying ? 'qualifying' : 'race';
  pods.length = 0;
  const aiCount = alone ? 0 : Math.max(0, GRID.length - humans.length);
  drivers.slice(0, aiCount).forEach((d, i) => {
    const spec = clone(d.spec ?? PRESETS[d.pod]);
    pods.push(new Pod({ id: pods.length, name: d.name, spec, color: specColor(spec), ai: { ...d, difficulty: d.level ? sanitizeDifficulty(d.level) : difficulty, phase: i * 2.1 }, crew: d.crew }));
    pods.at(-1).setup = crewSetup(pods.at(-1));
  });
  const humanPods = humans.map((h) => {
    const spec = sanitizeSpec(h.spec);
    const pod = new Pod({ id: pods.length, name: h.name, spec, color: specColor(spec), human: true, ai: { ...HUMAN_AI }, crew: h.crew });
    pods.push(pod);
    return pod;
  });
  const keys = [...drivers.slice(0, aiCount).map((d) => d.id ?? d.name), ...humans.map((h) => h.key)];
  if (grid && grid.length === keys.length && humans.every((h) => grid.includes(h.key))) {
    const late = keys.filter((key) => !grid.includes(key)), places = grid.map((key) => (keys.includes(key) ? key : late.shift()));
    pods.forEach((pod, i) => { pod.slot = places.indexOf(keys[i]); });
  }
  resetRace();
  return humanPods;
}

/**
 * Builds the field from a LAN host's roster ([{ id, name, spec, human }], in grid order) on a client.
 * The client doesn't simulate these pods; it copies the host's snapshots into them (see netState.js).
 */
export function setupRaceFromRoster(roster, trackId) {
  loadTrack(trackId);
  testRun = false;
  race.session = 'race';
  pods.length = 0;
  for (const r of roster) {
    const spec = sanitizeSpec(r.spec);
    pods.push(new Pod({ id: r.id, name: String(r.name), spec, color: specColor(spec), human: !!r.human, ai: { ...HUMAN_AI } }));
  }
  resetRace();
  return pods;
}

/** Puts a setup (raceSetup.js) in a pod on the grid. Once the race is under way it is too late. Returns whether it went in. */
export function loadSetup(pod, setup) {
  if (race.phase !== 'countdown') return false;
  pod.setup = cleanSetup(setup);
  pod.fuel = startingFuel(pod);
  pod.water = startingWater(pod);
  pod.fuelMap = pod.setup.map;
  return true;
}

export function resetRace() {
  // A sprint lines the field up abreast, one pod to a lane (tracks.js grid); a circuit uses rows of two.
  const grid = trackInfo.grid ?? GRID, qualifying = race.session === 'qualifying';
  setLaps(qualifying && track.closed ? QUALIFYING_RUNS : null);
  pods.forEach((pod, k) => {
    const i = pod.slot ?? k;
    pod.training = qualifying || pod.training;     // nothing broken in qualifying is kept
    if (qualifying) { pod.runs = []; toStart(pod); }
    else if (testRun && pitLane) leaveGarage(pod);
    else pod.reset(wrapIndex(startIndex + grid[i][0]), grid[i][1]);
    // On a sprint with lanes the AI keeps to the one it started in; without, it moves over to the racing line (ai.js).
    pod.ai.sprintLane = !track.closed && trackInfo.lanes ? grid[i][1] : null;
    pod.ai.gridLane = !track.closed && !trackInfo.lanes ? grid[i][1] : null;
  });
  Object.assign(race, { phase: 'countdown', countdown: qualifying ? 0 : COUNTDOWN, time: 0, finishOrder: [] });
}

/* ---------- Qualifying ---------- */

/** Before the line, as new, ready for its next run: with a run-up on a circuit, on the grid of a sprint. */
function toStart(pod) {
  const back = track.closed ? -RUN_UP : (trackInfo.grid ?? GRID)[0][0], index = wrapIndex(startIndex + back), done = track.closed ? pod.runs.length : 0;
  pod.reset(index, roadCentre(0, index));
  pod.progress += done * lapSamples;
  pod.highestLine = done - 1;
  pod.fresh = true;
  pod.again = 0;
}

/** A run is over, time null if there is none. The last one ends qualifying for that pod. */
function endRun(pod, time) {
  pod.runs.push(time);
  emit('run', { pod, run: pod.runs.length, time });
  if (pod.runs.length < QUALIFYING_RUNS) return;
  pod.finished = true;
  pod.finishTime = race.time;
  race.finishOrder.push(pod);
  emit('finish', { pod });
}

/** That run is lost, and the crew puts the pod back for the next one if there is one. */
function loseRun(pod) {
  endRun(pod, null);
  if (!pod.finished) backToStart(pod);
}
function backToStart(pod) {
  toStart(pod);
  emit('backToStart', { pod });
}

/** Its best time in qualifying, or null. */
export const bestRun = (pod) => pod.runs.reduce((best, t) => (t != null && (best == null || t < best) ? t : best), null);

/** A pod with a dry tank slower than this (units/s) has stopped, and is out of the race. */
const STOPPED = 1;

const raceStarted = () => race.phase !== 'countdown';

/** Tracks how far round the lap a pod is and records lap times when it crosses the line. */
function updateProgress(pod, index) {
  if (gates.length && pod.route === 0) checkGates(pod, pod.trackIndex, index);
  pod.progress += indexDelta(pod.trackIndex, index);
  pod.trackIndex = index;
  const line = Math.floor(pod.progress / lapSamples);
  if (line <= pod.highestLine) return;            // only count each line crossing once, going forwards
  pod.highestLine = line;
  if (pod.dnf) return;
  if (line === 0 || pod.fresh) { pod.lapStart = race.time; pod.fresh = false; return; }   // first crossing starts lap 1
  const lapTime = race.time - pod.lapStart;
  pod.lapTimes.push(lapTime);
  pod.lapStart = race.time;
  if (pod.bestLap == null || lapTime < pod.bestLap) pod.bestLap = lapTime;
  if (race.session === 'qualifying') {
    if (pod.finished || pod.again) return;
    endRun(pod, lapTime);
    if (!track.closed && !pod.finished) pod.again = BACK_AFTER;       // it stops in the run-off, then goes back for another
    return;
  }
  emit('lap', { pod, lap: line, time: lapTime });
  if (line >= raceLaps && !pod.finished) {
    pod.finished = true;
    pod.finishTime = race.time;
    pod.trapSpeed = pod.speed;                     // the speed trap at the line (a sprint's headline number)
    race.finishOrder.push(pod);
    emit('finish', { pod });
  }
}

/**
 * Checkpoint gates (open courses): a pod on the main track that goes past a gate's sample outside its
 * posts has cut the course. Its engines are held back for a few seconds (physics.js), which costs more
 * than any corner it could cut. Going past a gate the right way after the start of the race only.
 */
function checkGates(pod, from, to) {
  const step = indexDelta(from, to);
  if (step <= 0 || pod.state !== 'racing' || race.phase === 'countdown' || pod.finished) return;
  for (const g of gates) {
    const past = indexDelta(from, g.index);
    if (past <= 0 || past > step) continue;
    const p = track.pts[g.index];
    const lateral = (pod.x - p.x) * p.nx + (pod.y - p.y) * p.ny;
    if (lateral >= g.lo && lateral <= g.hi) continue;
    pod.penalty = tuning.gatePenalty;
    pod.gatesMissed = (pod.gatesMissed ?? 0) + 1;
    emit('gate', { pod, missed: true });
  }
}

/** Finished pods by time, then pods still racing by distance, then pods that are out. */
export function standings() {
  const rank = (pod) => (pod.finished ? 0 : pod.dnf ? 2 : 1);
  return [...pods].sort((a, b) => {
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    if (a.finished) return a.finishTime - b.finishTime;
    return b.progress - a.progress;
  });
}

/** Is it past the finish, for good or until its next qualifying run? */
const over = (pod) => pod.finished || pod.again > 0;

/** Who is driving this pod right now: its human, or the AI. */
const aiDriven = (pod) => !pod.human || pod.autodrive || !pod.active || pod.again > 0;

/**
 * One fixed physics step for the whole race.
 * inputs: Map of pod id to that human's raw input for this step. A human with no input idles.
 */
export function simStep(dt, inputs = new Map()) {
  if (race.phase === 'countdown') {
    race.countdown -= dt;
    if (race.countdown <= 0) { race.phase = 'racing'; emit('go'); }
  } else {
    race.time += dt;
  }

  // Slipstream, jet wash and stalls from the pods ahead, for every pod at once (aero.js).
  updateAero(pods, dt, raceStarted());
  // Furnace vents and falling rocks (hazards.js).
  updateHazards(pods, race.time, dt);

  const qualifying = race.session === 'qualifying';
  for (const pod of pods) {
    if (qualifying && pod.again > 0 && (pod.again -= dt) <= 0) backToStart(pod);
    if (pod.state === 'crashed') {
      pod.crashTimer -= dt;
      if (pod.crashTimer <= 0) { if (qualifying && !pod.finished && !(pod.again > 0)) loseRun(pod); else pod.respawn(); }
      continue;
    }
    if (pod.state === 'dead') { stepDeadPod(pod, dt); continue; }
    pod.ghostTimer = Math.max(0, pod.ghostTimer - dt);
    pod.penalty = Math.max(0, pod.penalty - dt);
    pod.recoverCooldown = Math.max(0, pod.recoverCooldown - dt);

    // Engines run on the grid during the countdown (rev up, light the afterburner) but the pod is held.
    let controls;
    if (aiDriven(pod)) {
      // Past the line it eases off for a cool-down lap; after a sprint it shuts down and brakes in the run-off.
      controls = aiDrive(pod, race.time, dt, !over(pod) ? 1 : track.closed ? 0.5 : 0, pods);
      if (over(pod) && !track.closed) controls = { ...controls, left: -1, right: -1, boost: false };   // both reversers to stop
    } else {
      const input = inputs.get(pod.id) ?? IDLE_INPUT;
      if (input.recover && raceStarted()) pod.recover();
      applySystemsInput(pod, input);
      controls = applyHumanInput(pod.levers, input, dt, pod);
    }
    pod.controls = controls;
    // Held still on the grid during the countdown, and in the pit box while the crew works (pits.js).
    stepPodPhysics(pod, controls, dt, race.phase === 'countdown' || inService(pod));
    updatePit(pod, dt);
    if (pod.active && raceStarted()) pod.topSpeed = Math.max(pod.topSpeed, pod.speed);
    if (over(pod) && !track.closed && pod.state === 'racing' && pod.speed < 8) pod.park();
    else if (pod.fuel <= 0 && pod.active) pod.runOutOfFuel();
    else if (pod.fuel <= 0 && pod.finished && pod.state === 'racing') pod.settleAfterFinish();
  }

  if (raceStarted()) updateTangles(pods, dt);

  for (const pod of pods) {
    if (pod.state === 'crashed') continue;
    stepGive(pod, dt);
    updateProgress(pod, collideWithTrack(pod, raceStarted()));
    if (pod.state !== 'crashed') collideWithObstacles(pod, raceStarted(), race.time);
    // Out of fuel and rolled to a stop short of the finish.
    if (pod.state === 'dead' && pod.active && !(pod.again > 0) && pod.speed < STOPPED) { if (qualifying) loseRun(pod); else pod.endCoast(); }
  }
  for (let i = 0; i < pods.length; i++) for (let j = i + 1; j < pods.length; j++) collidePods(pods[i], pods[j], raceStarted());

  if (raceStarted()) {
    for (const pod of pods) if (pod.state === 'racing' && aiDriven(pod) && !pod.pit) checkAiStuck(pod, dt);   // not while the pit crew has it
    // The race is over once every human has finished or is out. The AI keeps going regardless.
    const humans = pods.filter((p) => p.human);
    if (race.phase === 'racing' && humans.length && humans.every((p) => !p.active)) race.phase = 'finished';
  }
}

/**
 * The left hand's live engine settings from a human's input: the fuel map (fuelMap.js) and the auto
 * coolers' target heat (flaps.js). Both are sent as the setting itself, not as key presses, so a lost or
 * repeated input can't knock them out of step. null (or anything unknown) leaves the setting as it is.
 */
export function applySystemsInput(pod, input) {
  if (FUEL_MAPS.includes(input.fuelMap)) pod.fuelMap = input.fuelMap;
  const target = sanitizeHeatTarget(input.heatTarget);
  if (target != null) pod.heatTarget = target;
}

/** Input for a human who is not pressing anything. */
export const IDLE_INPUT = Object.freeze({
  mode: 'linked', throttle: 0, steer: 0, balance: 0, leverL: 0, leverR: 0, left: 0, right: 0, full: false, cut: false, boost: false, boostL: false, boostR: false, flapL: null, flapR: null, slideCatch: false, airBrake: false, brakeL: 0, brakeR: 0, water: false, recover: false,
  fuelMap: null, heatTarget: null,
});

/**
 * Races the rest of the field to the line without drawing anything, for up to `limit` seconds of race
 * time, so a tournament can score pods that were still going when the humans were done. Pods still
 * going after that are placed by how far they got. Events pile up: the caller drains them.
 */
export function finishField(limit) {
  const end = race.time + limit;
  while (pods.some((p) => p.active) && race.time < end) simStep(FIXED_DT);
}
