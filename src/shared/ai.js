/**
 * AI drivers.
 *
 * They follow a racing line worked out for each track (aiLine.js): out wide into a bend, across to the
 * inside, out wide again. A speed plan along that line tells them how fast each bend can be taken and
 * when to start braking for it. They steer by asking the steering assist for a spin rate, exactly the
 * way a mouse player does (levers.js, steeringAssist.js), and open the air brakes on the inside of a bend the way a
 * controller's triggers do, so they get no handling help a player can't have. They light the afterburner where there is room to use it (with the water injection, if fitted, until it is
 * gone), pace their fuel to the finish, run
 * the engines hot for the heat bonus without crossing the red line, jump the rubble, take a shortcut
 * when it is quicker, tuck into the slipstream of a pod ahead on a straight (a little to one side, out of
 * its hot jet core), and pull out to pass a slower pod. They keep clear of the pods around them, unless
 * a rough driver means to give someone a shove (lookAtTraffic below).
 *
 * How well they do all that is the race's difficulty (DIFFICULTIES below): Easy, Normal or Hard.
 * Each driver also has a little personality from config.js (AI_DRIVERS).
 */
import { aiKicks } from './tangle.js';
import { podShape } from './podShape.js';
import { LANE_WIDTH_REFERENCE, SAMPLE_SPACING } from './config.js';
import { raceLaps, lapSamples, routes, shortcuts, routePoint, pathAhead, nearestOnRoute, indexDelta, avoidRocks, ramps, vents, roadAt, pitLane, startIndex, faults, trackInfo } from './track.js';
import { podCondition } from './damage.js';
import { clamp, wrapAngle } from './utils.js';
import { dryLapFuel, fullBrakeSpin } from './physics.js';
import { podMass } from './podMass.js';
import { fuelCapacity, buildOf, redLineOf } from './podBuild.js';
import { topHeat } from './flaps.js';
import { fuelMapEffect } from './fuelMap.js';
import { tuning } from './tuning.js';
import { lineOf, wayOn, speedPlan, shortcutGain, PIT_ENTRY_SPEED, SAFE_JUMP_SPEED, JUMP_SPEED } from './aiLine.js';
import { assistedSplit } from './steeringAssist.js';
import { ventAt } from './hazards.js';

/**
 * How well the AI drives at each difficulty.
 *   cruise      furthest it pushes the throttle on a straight without the afterburner (1 = flat out)
 *   corner      spin rate (rad/s) it holds through a bend: higher takes bends faster. The assist's
 *               full turn rate, and what its air brakes add to it, is the most a machine can do (cornerRate).
 *   brakes      how much of the turn it takes from the air brakes on the inside engine, 0 to 1. They cost less
 *               speed than pulling a lever back, and turn it sharper than the levers can on their own
 *   ahead       how far on (s) it reckons with where it is going when it steers, so the turn is there when the bend is:
 *               0 steers from where it is now, and always turns in late
 *   brake       how hard it plans to brake into a bend (units/s²)
 *   line        how closely it follows the racing line: 1 on it, 0 on its own lane down the middle
 *   wander      how far its lane drifts about (units, on a standard-width road)
 *   boostHeat   hottest engine at which it will light the afterburner
 *   fuelSpare   fuel it keeps back at the finish, as a fraction of its tank
 *   fuelPace    spreads the afterburner over the race: extra fuel it holds back at the start, less and less to the
 *               finish, as a fraction of its tank. 0 burns what it can early on
 *   richMaps    runs the rich fuel map when it has the fuel and heat for it (every level goes lean when short)
 *   shortcuts   'smart' takes a shortcut when it is quicker; otherwise each driver's own chance
 *   fooled      how often a smart one tries a shortcut that doesn't pay, or drives past one that does
 *   pass        pulls out to pass slower pods (Easy only goes round one that is much slower)
 *   shove       how often a rough driver (config.js) means to lean on a rival: times a second it is alongside one
 *   draft       tucks into the slipstream of a pod ahead on a straight (aero.js)
 *   dodgeVents  steers round a furnace vent that will be blasting when it gets there (hazards.js)
 *   pitEager    stops for fuel to race hard rather than stretching it on the lean map (pits.js, planPit)
 *   reaction    how long it is caught in another pod before it kicks free (seconds, tangle.js)
 *   draftSide   how far to one side of the leader it sits: far enough keeps its intakes out of the hot
 *               jet core (cooler engines, no stalls), at the cost of some of the tow
 */
export const DIFFICULTIES = {
  easy:   { cruise: 0.85, corner: 0.7, brakes: 0, ahead: 0, brake: 16, line: 0.35, wander: 3,   boostHeat: 0.60, fuelSpare: 0.12, fuelPace: 0, richMaps: false, shortcuts: 'chance', fooled: 0.2, pass: false, shove: 0, draft: false, draftSide: 5, reaction: 0.9, pitEager: false, dodgeVents: false },
  normal: { cruise: 0.94, corner: 1.05, brakes: 0.15, ahead: 0.06, brake: 20, line: 0.6, wander: 1.5, boostHeat: 0.60, fuelSpare: 0.08, fuelPace: 0, richMaps: false, shortcuts: 'smart', fooled: 0.2, pass: true, shove: 0.6, draft: true, draftSide: 3.5, reaction: 0.6, pitEager: true, dodgeVents: true },
  hard:   { cruise: 1, corner: 1.6, brakes: 0.7, ahead: 0.18, brake: 22, line: 1, wander: 0.5, boostHeat: 0.62, fuelSpare: 0.06, fuelPace: 0.1, richMaps: false, shortcuts: 'smart', fooled: 0.05, pass: true, shove: 1, draft: true, draftSide: 3, reaction: 0.4, pitEager: true, dodgeVents: true },
};
/** As well as this game can be flown. Nobody can pick it: a career's best pilots are part of the way there, by their pace (racers.js). */
const ACE = { ...DIFFICULTIES.hard, corner: 1.9, brakes: 1, ahead: 0.27, brake: 24, wander: 0, boostHeat: 0.80, fuelSpare: 0.04, fuelPace: 0.25, richMaps: true, fooled: 0, reaction: 0.3 };
/** A level part way between two others (0 to 1); what isn't a number comes from the nearer one (the better, half way). */
const between = (a, b, f) => Object.fromEntries(Object.keys(a).map((k) => [k, typeof a[k] === 'number' ? a[k] + (b[k] - a[k]) * f : f < 0.5 ? a[k] : b[k]]));
/** Every step of skill a career's rivals can have, worst first: the three you can pick, and some only the leagues use (racers.js). */
const LADDER = ['easy', 'club', 'normal', 'pro', 'hard', 'expert', 'ace'];
/** @type {Record<string, any>} */
const LEVELS = {
  ...DIFFICULTIES,
  // Below Easy, off the afterburner, for the first race of the flying lesson.
  school: { ...DIFFICULTIES.easy, cruise: 0.72, corner: 0.7, boostHeat: -2 },
  club: between(DIFFICULTIES.easy, DIFFICULTIES.normal, 0.5),
  pro: between(DIFFICULTIES.normal, DIFFICULTIES.hard, 0.5),
  expert: between(DIFFICULTIES.hard, ACE, 0.5),
  ace: ACE,
};
export const DIFFICULTY_NAMES = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };
export const DIFFICULTY_BLURBS = {
  easy: 'Relaxed: they wander about the road, brake early and hardly use the afterburner.',
  normal: 'Quick: good racing lines and shortcuts, afterburner where it pays.',
  hard: 'Flat out: late on the brakes, wide into every bend, engines run hot, every drop of fuel used.',
};
export const DEFAULT_DIFFICULTY = 'normal';
export const sanitizeDifficulty = (d) => (Object.hasOwn(LEVELS, d) ? d : DEFAULT_DIFFICULTY);

/** How many steps up the ladder a driver twice as quick as its level would be: one with a pace of 1.05 is half a step better. */
const PACE_STEPS = 10;

/** A driver's settings: its level, moved up or down the ladder by its personal pace (ai.pace, about 1). */
function skillOf(pod) {
  const { difficulty, pace = 1 } = pod.ai, level = sanitizeDifficulty(difficulty);
  if (pod.ai.skill?.level !== level || pod.ai.skill.pace !== pace) pod.ai.skill = { level, pace, settings: settingsFor(level, pace) };
  return { ...pod.ai.skill.settings, corner: cornerRate(pod, pod.ai.skill.settings) };
}
function settingsFor(level, pace) {
  const step = LADDER.indexOf(level);
  if (step < 0) return LEVELS[level];
  const at = clamp(step + (pace - 1) * PACE_STEPS, 0, LADDER.length - 1), low = Math.floor(at);
  return at === low ? LEVELS[LADDER[low]] : between(LEVELS[LADDER[low]], LEVELS[LADDER[low + 1]], at - low);
}

/** The spin it holds through a bend, no more than its machine can do on the levers and as much of its air brakes as it uses. */
const cornerRate = (pod, skill) => {
  const build = buildOf(pod);
  return Math.min(skill.corner, tuning.assistTurnRate * 0.95 + skill.brakes * tuning.airBrakeTurn * build.airBrake * build.turn / (build.damping * podMass(pod)) * 0.8);
};

/**
 * How far to open one engine's air brakes to turn, and which: -1 (all of the left's) to 1 (all of the right's). They
 * take their share of the turn first and the levers make up the rest, as a lever pulled back costs more speed.
 */
function brakesToTurn(pod, want, skill) {
  const full = fullBrakeSpin(pod);
  return full < 0.05 || pod.z > 0 ? 0 : clamp(want / full, -skill.brakes, skill.brakes);
}

/**
 * Drives a pod's levers like a mouse player would, at the same lever speeds. Returns engine commands.
 * field: every pod in the race, so it can see who to pass.
 */
export function aiDrive(pod, time, dt, throttleCap = 1, field = []) {
  const skill = skillOf(pod);
  pod.fuelMap = aiFuelMap(pod, time, skill);
  const target = aiTargets(pod, time, throttleCap, skill, field, dt);
  const levers = pod.levers;
  const step = tuning.leverRate * dt;
  levers.base += clamp(target.throttle - levers.base, -step, step);
  // Its air brakes' part of the turn comes on top of what it asks the assist for (steeringAssist.js).
  const inside = brakesToTurn(pod, target.turn, skill);
  levers.moveSplit(dt, assistedSplit(levers, pod, clamp((target.turn - inside * fullBrakeSpin(pod)) / tuning.assistTurnRate, -1, 1), dt, true));
  levers.applySplit();
  return { left: levers.left, right: levers.right, boost: target.boost, water: target.boost, brakeL: Math.max(0, -inside), brakeR: Math.max(0, inside), slideCatch: aiKicks(pod, skill.reaction) };   // slideCatch only to kick free of a tangle (tangle.js).   water injection, if it has any: with the first reheats, where it gains most time
}

/** A fixed pseudo-random number (0 to 1) for this pod, shortcut and lap, so a choice holds for the whole lap. */
function lapHash(pod, shortcut) {
  const lap = Math.max(0, pod.highestLine + 1);
  const h = Math.sin(pod.id * 12.9898 + shortcut.id * 78.233 + lap * 37.719) * 43758.5453;
  return h - Math.floor(h);
}

/**
 * Does this AI take this shortcut on its current lap? Smart drivers (Normal, Hard) take it when it is
 * quicker for them on their racing line (Normal not quite every lap); Easy drivers go by their own
 * shortcut chance. (With a good line, the twisty, narrow Gully and Mine Tunnel are slower than the
 * main track; the Crust Cut is quicker.)
 */
export function takesShortcut(pod, shortcut) {
  if (shortcut.pit) return wantsPit(pod);
  if (pod.ai.passedUp === passOf(pod, shortcut)) return false;
  const skill = skillOf(pod);
  if (skill.shortcuts !== 'smart') return lapHash(pod, shortcut) < (pod.ai.shortcut ?? 0);
  pod.ai.shortcutGains ??= new Map();
  let gain = pod.ai.shortcutGains.get(shortcut);
  if (gain === undefined) {
    gain = shortcutGain(shortcut, skill.corner, skill.brake, STRAIGHT_SPEED);
    pod.ai.shortcutGains.set(shortcut, gain);
  }
  // A shortcut that doesn't pay is still tried now and then (it looks tempting); the best hardly ever fall for it.
  return lapHash(pod, shortcut) < (gain > 0.5 ? 1 - skill.fooled : skill.fooled);
}

/** This pod's next go at a shortcut, by shortcut and lap. */
const passOf = (pod, shortcut) => `${shortcut.id}:${pod.highestLine}`;
/** This close to a shortcut (samples), a pod this far off the line into it (units, and more for each sample still to go) has missed it. */
const LAST_CHANCE = 14, MISSED_BY = 8, MISSED_MORE = 0.7;
/** Gives up on a shortcut it can't get over to in time, for someone in the way or a bad line: better the long way round than the point where they part. */
function passUp(pod) {
  if (pod.route !== 0) return;
  for (const s of shortcuts) {
    const to = indexDelta(pod.trackIndex, s.entry);
    if (s.pit || to <= 0 || to > LAST_CHANCE || !takesShortcut(pod, s)) continue;
    const { line, i } = wayOn({ route: 0, index: pod.trackIndex }, (it) => it === s);
    if (Math.abs(lateralAt(pod, { route: 0, index: pod.trackIndex }) - line.offset[i]) > MISSED_BY + to * MISSED_MORE) pod.ai.passedUp = passOf(pod, s);
  }
}

/**
 * Pit stops (pits.js), on a track with a pit lane. Normal and Hard drivers that can't finish on the fuel
 * they have (dry, on the normal map) plan a stop: as late as they can make with fuel to burn on the way, so
 * they race hard until then and the crew has less to put in. Easy drivers, and anyone who has already
 * stopped, only come in if they can't make it even on the lean map. A badly damaged pod with a lap or more
 * to go comes in too, and that is the only reason to on a track whose race needs no stop (spare in tracks.js). The plan is the lap it comes in at the end of (pod.ai.pitLap), or null for no stop.
 */
function planPit(pod, time, skill) {
  if (!pitLane || pod.finished) return null;
  const done = Math.max(0, pod.progress);
  const left = raceLaps * lapSamples - done;
  const lapNow = Math.floor(done / lapSamples) + 1;
  // Progress at the pit entry on a given lap (the entry is near the end of the lap, before the line).
  const entryAt = (lap) => (lap - 1) * lapSamples + ((indexDelta(startIndex, pitLane.entry) % lapSamples) + lapSamples) % lapSamples;
  const lapsAhead = (lap) => entryAt(lap) - done;
  if (pod.ai.pitDoneLap === lapNow) return null;                      // just been in
  if (podCondition(pod) < 0.4 && left > lapSamples * 1.2 && lapsAhead(lapNow) > 0) return lapNow;
  if (trackInfo.pit.spare) return null;
  const stretch = skill.pitEager && !pod.pitStops ? 'normal' : 'lean';
  // Enough to finish (with a little in hand, as a worn or thirsty pod burns more than the estimate): no stop.
  if (pod.fuel >= aiFuelFor(pod, time, left, stretch) * 1.08) return null;
  // The last lap whose pit entry it can reach burning a third over the dry rate (some afterburner on the way).
  let lap = null;
  for (let l = lapNow; l <= raceLaps; l++) {
    const ahead = lapsAhead(l);
    if (ahead <= 0) continue;
    if (aiFuelFor(pod, time, ahead, 'normal') * 1.33 <= pod.fuel) lap = l; else break;
  }
  // Can't reach any pit entry with fuel to burn: come in at the next one regardless.
  return lap ?? (lapsAhead(lapNow) > 0 ? lapNow : Math.min(lapNow + 1, raceLaps));
}

/** Does this AI pit on this pass of the pit lane? */
function wantsPit(pod) {
  const lapNow = Math.floor(Math.max(0, pod.progress) / lapSamples) + 1;
  return pod.ai.pitLap != null && pod.ai.pitLap === lapNow;
}

/** Roughly a pod's top speed on a straight, where the shortcut comparison caps the plan. */
const STRAIGHT_SPEED = 90;

/** How far under its own speed (units/s) an AI aims to drop back from a pod it is level with at the pit entry: enough to brake. */
const PIT_YIELD = 9;

/** Off its usual lane into a bend: the first few units cost nothing, then each one takes this fraction off its speed. */
const OFF_LINE_FREE = 6, OFF_LINE_SLOWER = 0.02;

/** Samples past the start line over which an abreast grid funnels onto the racing line (a sprint without lanes). */
const GRID_SPREAD = 100;

/** Decides where the AI wants its throttle and afterburner, and the spin it wants (turn, rad/s). */
export function aiTargets(pod, time, throttleCap = 1, skill = skillOf(pod), field = [], dt = 0) {
  const ai = pod.ai;
  const speed = pod.speed;
  // Pit plan: rethought as the race goes (fuel and damage change); fixed once in the pit lane.
  if (pitLane) {
    if (pod.route === pitLane.id) ai.pitDoneLap = Math.floor(Math.max(0, pod.progress) / lapSamples) + 1;
    // Coming up to the pit lane, or in its mouth, the decision holds, so it doesn't swerve in or out at the last moment.
    else if (Math.abs(indexDelta(pod.trackIndex, pitLane.entry)) > 40) ai.pitLap = planPit(pod, time, skill);
  }
  passUp(pod);
  const takes = (s) => takesShortcut(pod, s);

  // Where it is: on the main track or a shortcut. Still in the mouth of a shortcut it means to take
  // (both corridors overlap there): head on into it, unless it has already run wide past the mouth.
  let from = { route: pod.route, index: pod.routeIndex };
  if (pod.route === 0) {
    for (const s of shortcuts) {
      const past = indexDelta(s.entry, pod.trackIndex);
      // The pit lane peels away gently, so its mouth runs further.
      if (!takes(s) || past < 0 || past >= (s.pit ? 60 : s.mouth)) continue;
      const q = nearestOnRoute(s, pod.x, pod.y, 0, s.pit ? 70 : s.mouth + 5);
      if (Math.abs(q.lateral) < s.halfWidth + (s.pit ? 16 : 4)) { from = { route: s.id, index: q.index }; break; }
    }
  }
  const path = pathAhead(from.route, from.index, 70, takes);
  /** Its line's sideways place at a step, and the speed planned for there. */
  const lineAt = (step) => { const { line, i } = wayOn(step, takes); return line.offset[i]; };
  const speedAt = (step) => { const { line, i } = wayOn(step, takes); return speedPlan(line, skill.corner, skill.brake)[i]; };

  // The lane: mostly the racing line, partly the driver's own lane, drifting about a little.
  const laneAt = (step) => {
    if (ai.sprintLane != null) return ai.sprintLane;   // a sprint: its own lane, pulling out only to pass
    const road = roadAt(step.route, step.index);
    const narrow = (road.hi - road.lo) / 2 / LANE_WIDTH_REFERENCE;
    const own = (road.lo + road.hi) / 2 + ai.lane * narrow;
    const line = lineAt(step);
    const wander = Math.sin(time * 0.3 + (ai.phase ?? 0)) * skill.wander * narrow;
    // Heading for the pit lane: lined up on the middle of the road, where the pit lane leaves it.
    if (pitting && step.route === 0) return clamp(0, road.lo + 4, road.hi - 4);
    const lane = line * lineWeight + own * (1 - lineWeight) + (rocksAhead ? 0 : wander);
    // Off an abreast grid (a sprint without lanes) it keeps its place at first, then eases over to its line.
    const settled = ai.gridLane == null ? 1 : clamp((step.index - startIndex) / GRID_SPREAD, 0, 1);
    return lane * settled + (ai.gridLane ?? 0) * (1 - settled);
  };
  // Rocks coming up, or a shortcut it is taking: the racing line already threads past them and in, so every driver keeps to it there
  // (and doesn't pull out to pass).
  const rocksAhead = path.slice(0, 30).some((step) => avoidRocks.some((o) => !o.jumpable && o.route === step.route && Math.abs(o.index - step.index) <= 2));
  const cutAhead = from.route !== 0 || path.slice(0, 30).some((step) => step.route !== 0);
  const lineWeight = rocksAhead || cutAhead ? 1 : skill.line;
  const toPit = pitLane && pod.route === 0 ? indexDelta(pod.trackIndex, pitLane.entry) : -1;
  const pitting = toPit >= 0 && toPit < 60 && wantsPit(pod);
  // A fault coming up: pick one of the organisers' ramps on the marked course (the nearest to where it is
  // heading anyway) and line up on it until it is over the edge.
  const faultRamp = rampForFault(pod, from, path);
  // Coming up to where a shortcut leaves or rejoins, or in its mouth: the way ahead shifts sideways there.
  const forkAhead = from.route !== pod.route || path.slice(0, 20).some((step) => step.route !== from.route);
  // Room to choose a lane: not threading rocks, lining up on a ramp, coming in to pit, at a fork or in a
  // shortcut (they are narrow: it waits behind there).
  const free = !rocksAhead && !pitting && !faultRamp && !forkAhead && from.route === 0;
  const traffic = lookAtTraffic(pod, from, field, skill, time, dt, free, rocksAhead || forkAhead);

  // Steering: pure pursuit. Aim at a point on the lane a little way ahead (further the faster it goes)
  // and ask for the spin rate that arcs onto it.
  const lookDist = clamp(10 + speed * (0.55 + 0.4 * skill.ahead), 14, 60);
  const k = clamp(Math.round(lookDist / 4), 2, path.length - 1);
  const aim = path[k - 1];
  // Room to use the afterburner (or to sit in a tow): no bend needing much less speed in the next second and a half.
  let roomAhead = Infinity;
  const far = clamp(Math.round(speed * 1.5 / 4), 8, path.length);
  for (let i = 0; i < far; i++) roomAhead = Math.min(roomAhead, speedAt(path[i]));
  const straight = roomAhead > speed + 12;
  let lane = laneAt(aim);
  // A pod ahead on a straight: tuck into its slipstream (unless already pulling out to pass it).
  const aimRoad = roadFor(aim, lineAt(aim));
  const tow = skill.draft && straight && free && !traffic.passing ? draftLane(pod, aim.p, field, skill, aimRoad) : null;
  if (tow != null) lane = tow;
  if (free) lane = traffic.keepClear(lane, aimRoad);
  lane = faultRamp ? rampLane(faultRamp, aim) : dodgeRocks(path.slice(0, k + 20), lane, speed, aimRoad);
  if (skill.dodgeVents && !faultRamp) lane = dodgeVents(path, k, lane, time, speed);
  const tp = aim.p;
  const tx = tp.x + tp.nx * lane, ty = tp.y + tp.ny * lane;
  // Lining up on a fault's ramp, it steers from where its slide is taking it, or a quick frame runs wide.
  const slide = faultRamp ? (pod.vy * Math.cos(pod.heading) - pod.vx * Math.sin(pod.heading)) * RAMP_SLIDE : 0;
  // The engines and the air brakes take a moment to answer, so it steers from where it will be by then.
  const heading = pod.heading + pod.angVel * skill.ahead;
  const dx = tx - pod.x - pod.vx * skill.ahead + slide * Math.sin(pod.heading), dy = ty - pod.y - pod.vy * skill.ahead - slide * Math.cos(pod.heading);
  const error = wrapAngle(Math.atan2(dy, dx) - heading);
  const dist = Math.max(8, Math.hypot(dx, dy));
  let turn = (2 * Math.max(speed, 15) * Math.sin(error)) / dist;   // spin rate (rad/s) that arcs onto the aim point
  // Pointed well away from the road (after a spin or a respawn): turn round at full rate.
  if (Math.abs(error) > 1.2) turn = Math.sign(error) * tuning.assistTurnRate;
  // In the air there is no grip to steer with: leave the assist to line the nose up with the travel.
  if (pod.z > 0) turn = 0;

  // Speed: the plan for its line, a moment ahead (it reacts a fraction late, like a person).
  const lead = Math.max(1, Math.round(speed * 0.1 / 4));
  let targetSpeed = Infinity;
  for (let i = 0; i < lead + 2; i++) {
    const s = path[Math.min(path.length - 1, i)];
    targetSpeed = Math.min(targetSpeed, speedAt(s));
  }
  // Held off its usual lane by traffic, the bend coming up is tighter than the plan's: a lower speed to be
  // down to. It only eases off for that (below), as the reversers would cost it the grip to turn.
  const offLine = !traffic.crowded ? 0 : clamp((Math.abs(traffic.lat - laneAt(from)) - OFF_LINE_FREE) * OFF_LINE_SLOWER, 0, 0.25);
  let easeSpeed = Infinity;
  if (offLine > 0) {
    for (let i = 0; i < far; i++) {
      const bend = speedAt(path[i]) * (1 - offLine);
      easeSpeed = Math.min(easeSpeed, Math.sqrt(bend ** 2 + 2 * skill.brake * i * SAMPLE_SPACING));
    }
  }
  // Coming up to a ramp with rubble past it, or a big one over a crossroads: carry enough speed to jump the lot.
  const rampAhead = faultRamp || path.slice(0, 35).some((step) => ramps.some((r) => (r.rubble || r.launch > 1) && r.route === step.route && r.index === step.index));
  if (rampAhead) targetSpeed = Math.max(targetSpeed, JUMP_SPEED);
  // Coming in to pit: brake on the way to the entry. The main track's plan knows nothing of the pit lane's.
  if (pitting) targetSpeed = Math.min(targetSpeed, Math.sqrt(PIT_ENTRY_SPEED ** 2 + 2 * skill.brake * toPit * SAMPLE_SPACING));
  // Two pods side by side at the pit entry, one of them coming in: the one behind brakes and drops back,
  // or the pair stay locked together and the one coming in can't get across to the lane.
  if (toPit < 60 && toPit > -60 && pod.route === 0 && mustYieldAtPit(pod, field)) targetSpeed = Math.min(targetSpeed, speed - PIT_YIELD);

  // Someone in the way: ease off rather than run into them.
  targetSpeed = Math.min(targetSpeed, traffic.speedLimit(lane));

  const over = speed - targetSpeed;
  let throttle = over < 0 ? 1 : over < 3 ? 0.7 : over < 8 ? 0.2 : -1;
  if (speed > easeSpeed) throttle = Math.min(throttle, 0.4);
  if (Math.abs(error) > 1.2) throttle = Math.min(throttle, 0.4);
  // (A pod cruising after its finish still takes the ramp at full power, or it would land in the rubble.)
  throttle = Math.min(throttle, rampAhead && throttleCap > 0 ? 1 : throttleCap);

  // Afterburner: room ahead, engines below its heat limit, and fuel to spare for the rest of the race.
  const hottest = Math.max(pod.components.engineL.heat, pod.components.engineR.heat);
  const fuelToSpare = pod.fuel > aiFuelToFinish(pod, time) + fuelCapacity(pod) * (skill.fuelSpare + skill.fuelPace * clamp(1 - pod.progress / (raceLaps * lapSamples), 0, 1));
  const boost = throttle === 1 && throttleCap === 1 && fuelToSpare && hottest < boostHeat(pod, skill)
    && speed > 30 && straight && pod.z <= 0;
  if (!boost) throttle = Math.min(throttle, skill.cruise);
  return { throttle, turn, boost };
}

/** The road's edges at a step of the way, as far out as the racing line goes: across the whole mouth of a shortcut. */
function roadFor(step, line) {
  const road = roadAt(step.route, step.index);
  return { lo: Math.min(road.lo, line - 4), hi: Math.max(road.hi, line + 4) };
}

/** How far ahead (samples) the AI starts lining up on a fault's ramp. */
const FAULT_LINE_UP = 32;
/** How far on (s) it reckons with its own sideways slide while it lines up on a ramp. */
const RAMP_SLIDE = 0.15;
/** How far on (s) it looks at its drift off the line when it picks a ramp. */
const RAMP_DRIFT = 0.5;

/**
 * The ramp an AI pod is lining up on to jump a fault, or null. Chosen once per fault, from the ramps on
 * the marked course: the one its place on the road leads to when it first sees the fault coming (the racing
 * line's own ramp, unless it has been pushed well off that line).
 */
function rampForFault(pod, from, path) {
  const ai = pod.ai;
  const fault = faults.find((f) => f.route === from.route && path.slice(0, FAULT_LINE_UP).some((s) => s.route === f.route && s.index === f.index));
  if (!fault) { ai.faultRamp = null; return null; }
  if (ai.faultRamp?.route === fault.route && ai.faultRamp.index === fault.index) return ai.faultRamp;
  const road = roadAt(fault.route, fault.index);
  const choices = ramps.filter((r) => r.fault && r.route === fault.route && r.index === fault.index
    && r.centre >= road.lo + 4 && r.centre <= road.hi - 4);
  const options = choices.length ? choices : ramps.filter((r) => r.fault && r.route === fault.route && r.index === fault.index);
  const line = lineOf(fault.route).offset;
  // How far it is off the line, and is about to be: cutting back across would take it over the edge sideways.
  const p = routes[from.route].pts[from.index], n = line.length;
  const next = (from.index + 1) % n, along = pod.vx * p.tx + pod.vy * p.ty;
  const drift = pod.vx * p.nx + pod.vy * p.ny - ((line[next] - line[from.index]) / SAMPLE_SPACING) * along;
  const lateral = line[fault.index] + lateralAt(pod, from) - line[from.index] + drift * RAMP_DRIFT;
  ai.faultRamp = options.reduce((best, r) => (Math.abs(r.centre - lateral) < Math.abs(best.centre - lateral) ? r : best));
  return ai.faultRamp;
}

/**
 * The lane that leads to a fault's ramp, at a step on the way there: the racing line if it goes over that
 * ramp, or a line beside it that does.
 */
function rampLane(ramp, step) {
  if (step.route !== ramp.route) return lineOf(step.route).offset[step.index];
  const line = lineOf(ramp.route).offset;
  const beside = Math.abs(line[ramp.index] - ramp.centre) < ramp.halfWidth ? 0 : ramp.centre - line[ramp.index];
  const road = roadAt(step.route, step.index);
  return clamp(line[step.index] + beside, road.lo + 4, road.hi - 4);
}

/** How far across the road a pod is at a step of the way (0: the middle, like a lane). */
function lateralAt(pod, step) {
  const p = routes[step.route].pts[step.index];
  return (pod.x - p.x) * p.nx + (pod.y - p.y) * p.ny;
}

/**
 * The heat up to which the AI lights the afterburner, moved with the pod's own red line (parts.js). A cooler
 * that runs the engines hot raises it too, or it would never light it, but always short of the red line.
 */
const boostHeat = (pod, skill) => Math.min(redLineOf(pod) - 0.04,
  Math.max(skill.boostHeat + redLineOf(pod) - tuning.overstressHeat, topHeat(pod) + (skill.boostHeat - 0.6) / 2));

/**
 * Fuel the AI needs to finish without the afterburner, at its own pace: the time it has left at a
 * little under the average speed it has managed so far, burning flat out (it runs at full throttle
 * most of the way). Early on, before that average means much, the HUD's estimate (physics.js) with a fifth added.
 * map: on that fuel map (fuelMap.js), its current one by default.
 */
function aiFuelToFinish(pod, time, map = pod.fuelMap) {
  // With a pit stop planned it only has to get to the pit lane: the crew fuels it for the rest (pits.js).
  if (pitLane && pod.ai.pitLap != null) {
    const entry = (pod.ai.pitLap - 1) * lapSamples + ((indexDelta(startIndex, pitLane.entry) % lapSamples) + lapSamples) % lapSamples;
    return aiFuelFor(pod, time, Math.max(0, entry - Math.max(0, pod.progress)) + 20, map);
  }
  return aiFuelFor(pod, time, Math.max(0, raceLaps * lapSamples - pod.progress), map);
}

/** Fuel to cover so many more samples of the main track without the afterburner, at its own pace (see aiFuelToFinish). */
function aiFuelFor(pod, time, samples, map = pod.fuelMap) {
  const covered = Math.max(0, pod.progress) * SAMPLE_SPACING;   // from the start line (the grid is just behind it)
  if (time < 10 || covered < 200) return dryLapFuel(pod, map) * (samples / lapSamples) * 1.2;
  // Without the afterburner it will go a little slower than its average so far.
  const secondsLeft = samples * SAMPLE_SPACING / Math.max(20, 0.9 * covered / time);
  return secondsLeft * 2 * (tuning.fuelBurnIdle + tuning.fuelBurnDry) * buildOf(pod).fuel * fuelMapEffect(map).burn;
}

/**
 * The fuel map the AI runs (fuelMap.js). Rich gives a steady bit of extra push for less fuel than the
 * afterburner would need for the same gain, so Normal and Hard run rich whenever even rich leaves their
 * fuel reserve at the finish and the engines aren't near the red line (it costs them some afterburner
 * time). Every level goes lean when it would otherwise run short. A little margin to switch back, so it
 * doesn't flick between maps.
 */
function aiFuelMap(pod, time, skill) {
  const tank = fuelCapacity(pod);
  const current = pod.fuelMap;
  const spareOn = (map) => (pod.fuel - aiFuelToFinish(pod, time, map)) / tank;
  const hottest = Math.max(pod.components.engineL.heat, pod.components.engineR.heat);
  if (spareOn('normal') < (current === 'lean' ? 0.02 : 0)) return 'lean';
  const richMargin = current === 'rich' ? 0 : 0.02;
  if (skill.richMaps && spareOn('rich') > skill.fuelSpare + richMargin && hottest < boostHeat(pod, skill) + 0.05 - richMargin) return 'rich';
  return 'normal';
}

/**
 * Near the pit entry: is there a pod level with this one, close beside it, that it should drop in behind?
 * Only if one of the two is coming in to pit, and only the one further back gives way. Pods that lean on
 * each other lock together, so if both eased off, or the one behind kept pushing, neither could steer.
 */
function mustYieldAtPit(pod, field) {
  const fx = Math.cos(pod.heading), fy = Math.sin(pod.heading);
  return field.some((other) => {
    if (other === pod || other.state !== 'racing' || other.route !== 0) return false;
    if (!wantsPit(pod) && !wantsPit(other)) return false;
    const dx = other.x - pod.x, dy = other.y - pod.y;
    if (Math.abs(dx * fx + dy * fy) >= 10 || Math.abs(dx * -fy + dy * fx) >= 10) return false;
    // Measured along both headings together, so the two pods always agree on which is ahead.
    return dx * (fx + Math.cos(other.heading)) + dy * (fy + Math.sin(other.heading)) > 0;
  });
}

/**
 * The gaps an AI goes by round another pod, centre to centre. Pods are as wide as they look (podShape.js), so they
 * depend on the pair:
 *   touch    sideways gap that counts as touching        clear   just clear of it
 *   comfort  sideways gap it tries to keep beside it     tail    nose to tail, its nose at the other's cockpit
 *   beside   along the road, how far off the other can be and still have any of itself alongside
 */
function gapsBetween(pod, other) {
  const a = podShape(pod.spec), b = podShape(other.spec);
  const wide = a.half + b.half;
  return { touch: wide + 0.3, clear: wide + 0.8, comfort: wide + 2.5, tail: a.front + b.back, beside: Math.max(a.front + b.back, a.back + b.front) };
}
/** How far ahead (units) an AI looks for a slower pod to go round. */
const PASS_RANGE = 60;
/** How far on (s) it reckons with a slower pod's drift across the road, and how nearly dead ahead one is when either side will do. */
const DRIFTS_FOR = 1.2, DEAD_AHEAD = 2.5;
/** How far under the other pod's speed an AI drops when the two are side by side and there isn't room for both. */
const YIELD = 6;
/** A shove (rough drivers): the longest it lasts, and the least time before the same driver tries another (seconds). */
const SHOVE_TIME = 2, SHOVE_REST = 25;

/**
 * Traffic: keeps an AI off the pods around it, other AI and players alike. Contact is something it means
 * to do (a shove, below) or can't avoid, not how it drives. Everything is measured across and along the
 * road where the pod is.
 *
 * - A pod beside it: it keeps to its own side, with a gap, whatever its racing line wants. The other
 *   driver, if it is an AI, does the same.
 * - A slower pod ahead: it picks the side with more room, sticks to that side, and goes round.
 * - No room, or still behind: the one further back eases off. Only that one, so a pair always comes apart.
 *
 * free: it can choose its lane here (see aiTargets). narrows: everyone is making for the same gap, past a rock or into a
 * shortcut, so of two side by side the one behind drops back in good time. Returns:
 *   lat, crowded        where it is across the road, and whether anyone is close
 *   passing             it is pulling out round someone
 *   keepClear(lane, road)  the nearest lane to the one wanted that leaves everyone room
 *   speedLimit(lane)    the fastest it should go, on that lane, so as not to run into anyone
 */
function lookAtTraffic(pod, from, field, skill, time, dt, free, narrows) {
  const ai = pod.ai;
  const p = routes[from.route].pts[from.index];
  const myLat = (pod.x - p.x) * p.nx + (pod.y - p.y) * p.ny;
  const mySpeed = pod.vx * p.tx + pod.vy * p.ty, myDrift = pod.vx * p.nx + pod.vy * p.ny;
  const road = roadAt(from.route, from.index);
  const near = [];
  for (const other of field) {
    if (other === pod || other.state !== 'racing' || other.ghostTimer > 0 || pod.ghostTimer > 0 || Math.abs(other.z - pod.z) > 2) continue;
    if (pitLane && (other.route === pitLane.id || pod.route === pitLane.id)) continue;   // no contact in the pit lane
    const dx = other.x - pod.x, dy = other.y - pod.y;
    const ahead = dx * p.tx + dy * p.ty, side = dx * p.nx + dy * p.ny;
    const gap = gapsBetween(pod, other);
    if (ahead < -gap.beside || ahead > PASS_RANGE || Math.abs(side) > 30) continue;
    const speed = other.vx * p.tx + other.vy * p.ty;
    const drift = other.vx * p.nx + other.vy * p.ny;
    near.push({ other, gap, ahead, side, lat: myLat + side, closing: mySpeed - speed, speed, drift });
  }
  if (!near.length) { ai.passSide = null; return { lat: myLat, crowded: false, passing: false, keepClear: (lane) => lane, speedLimit: () => Infinity }; }

  shove(pod, near, road, skill, time, dt, free);
  const target = ai.shove?.id;

  // Which side of each one to keep to: +1 to its right, -1 to its left.
  let passing = false, passSide = null;
  const walls = [];
  for (const n of near) {
    if (n.other.id === target) continue;
    if (Math.abs(n.ahead) < n.gap.beside + 1 && Math.abs(n.side) > n.gap.clear * 0.5) {
      // Beside it. Where the other will be in a moment, if it is coming this way.
      const dir = n.side > 0 ? -1 : 1;
      const coming = Math.max(0, n.drift * dir) * 0.35;
      walls.push({ dir, at: n.lat + dir * (n.gap.comfort + coming) });
      if (ai.passSide?.id === n.other.id) passSide = { id: n.other.id, dir };
      continue;
    }
    // Ahead and slower: go round it.
    if (!free || n.ahead <= 0 || Math.abs(n.side) > n.gap.comfort + 1) continue;
    const held = ai.passSide?.id === n.other.id ? ai.passSide.dir : 0;
    const slow = n.closing > (skill.pass ? 2 : 10) || n.speed < 25;
    if (!slow && !held) continue;
    if (n.ahead > 16 + Math.max(0, n.closing) * 1.6) continue;
    // Room beside it where it will be when this one gets there: a pod drifting across the road is passed behind it, not squeezed against the wall.
    const then = clamp(n.lat + n.drift * DRIFTS_FOR, road.lo, road.hi);
    const room = (d) => (d > 0 ? road.hi - then : then - road.lo);
    let dir = held || (Math.abs(n.side) > DEAD_AHEAD ? (n.side > 0 ? -1 : 1) : room(1) > room(-1) ? 1 : -1);
    if (room(dir) < (held ? n.gap.clear + 3 : n.gap.comfort + 4)) dir = room(-dir) > room(dir) ? -dir : dir;
    if (room(dir) < n.gap.clear + 3) continue;                  // no way past: wait behind
    passSide = { id: n.other.id, dir };
    passing = true;
    walls.push({ dir, at: n.lat + dir * n.gap.comfort });
  }
  ai.passSide = passSide;

  const keepClear = (lane, at) => {
    if (target != null) return clamp(near.find((n) => n.other.id === target).lat, at.lo + 5, at.hi - 5);
    let lo = at.lo + 4, hi = at.hi - 4;
    for (const w of walls) { if (w.dir > 0) lo = Math.max(lo, w.at); else hi = Math.min(hi, w.at); }
    return lo > hi ? clamp((lo + hi) / 2, at.lo + 4, at.hi - 4) : clamp(lane, lo, hi);
  };

  const speedLimit = (lane) => {
    let limit = Infinity;
    for (const n of near) {
      if (n.other.id === target) continue;
      // Measured along both headings, so two pods side by side always agree on which one is behind.
      const dx = n.other.x - pod.x, dy = n.other.y - pod.y;
      // Dead level with a player it is the AI that gives way: the player can't be counted on to.
      const courtesy = n.other.human && !n.other.autodrive ? 3 : 0;
      const lead = courtesy + dx * (Math.cos(pod.heading) + Math.cos(n.other.heading)) + dy * (Math.sin(pod.heading) + Math.sin(n.other.heading));
      if (lead <= 0) continue;
      const beside = Math.abs(n.side);
      if (n.ahead < n.gap.tail) {
        // Overlapping. Touching or as good as, or its lane goes through the other pod: drop back.
        const crossing = (lane - n.lat) * Math.sign(-n.side || 1) < n.gap.clear - 1;
        if (beside < n.gap.touch || (crossing && (narrows || beside < n.gap.comfort + 2))) limit = Math.min(limit, n.speed - YIELD);
        continue;
      }
      // Behind it: no faster than it can slow down from in the space left, if it would still be in the way.
      const until = (n.ahead - n.gap.tail) / Math.max(1, n.closing);
      const then = beside + (n.drift - myDrift) * Math.sign(n.side || 1) * Math.min(until, 0.8);
      if (then > n.gap.touch) continue;
      limit = Math.min(limit, Math.max(0, n.speed) + Math.sqrt(2 * skill.brake * 0.7 * Math.max(0, n.ahead - n.gap.tail - 1)));
    }
    return limit;
  };
  return { lat: myLat, crowded: near.some((n) => Math.abs(n.ahead) < 25), passing, keepClear, speedLimit };
}

/**
 * A shove: a rough driver (ai.rough, config.js) level with a rival now and then means to lean on it. It
 * moves over until they touch, once, then goes back to keeping clear and leaves everyone alone for a
 * while. Never with a wall or rocks close by on the far side, where a shove would be a wreck.
 * Sets ai.shove to { id, until } while it lasts.
 */
function shove(pod, near, road, skill, time, dt, free) {
  const ai = pod.ai;
  if (ai.shove) {
    const n = near.find((o) => o.other.id === ai.shove.id);
    const over = !n || !free || time > ai.shove.until || Math.abs(n.ahead) > 9 || Math.abs(n.side) < n.gap.touch;
    if (!over) return;
    ai.shove = null;
    ai.shoveRest = time + SHOVE_REST;
  }
  if (!free || !(ai.rough > 0) || !(skill.shove > 0) || pod.finished || time < (ai.shoveRest ?? 10)) return;
  const n = near.find((o) => o.other.active && o.other.state !== 'dead' && Math.abs(o.ahead) < 8 && Math.abs(o.side) > o.gap.clear && Math.abs(o.side) < o.gap.clear + 6);
  if (!n) return;
  const beyond = n.side > 0 ? road.hi - n.lat : n.lat - road.lo;
  if (beyond < 10 || podCondition(pod) < 0.5) return;
  if (Math.random() < ai.rough * skill.shove * dt) ai.shove = { id: n.other.id, until: time + SHOVE_TIME };
}

/**
 * Drafting: the lane (at the aim point p) that puts this pod in the slipstream of the nearest pod a
 * little way ahead, or null if there is none worth chasing. It sits a little to one side (the side it
 * is already on) so its intakes stay out of the leader's hot jet core: right in the core it would gain
 * a bit more tow but cook its engines, and up close stall them (aero.js). With cool engines it edges in
 * closer for more tow; hot ones, or a smoking leader, it sits wider. road: the road's edges there (roadAt).
 */
function draftLane(pod, p, field, skill, road) {
  const fx = Math.cos(pod.heading), fy = Math.sin(pod.heading);
  let lead = null, best = Infinity, leadSide = 0;
  for (const other of field) {
    if (other === pod || other.state !== 'racing' || (other.z > 0) !== (pod.z > 0)) continue;
    const dx = other.x - pod.x, dy = other.y - pod.y;
    const ahead = dx * fx + dy * fy, side = dx * -fy + dy * fx;
    if (ahead < 14 || ahead > tuning.slipLength * 0.9 || Math.abs(side) > 14) continue;
    if (other.speed < tuning.slipMinSpeed + 10) continue;          // too slow to give a tow: it gets passed instead
    if (ahead < best) { best = ahead; lead = other; leadSide = side; }
  }
  if (!lead) return null;
  const hottest = Math.max(pod.components.engineL.heat, pod.components.engineR.heat);
  const smoky = Math.min(lead.components.engineL.integrity, lead.components.engineR.integrity) < 0.75;
  const offset = skill.draftSide * (hottest > boostHeat(pod, skill) || smoky ? 1.6 : 1);
  const leadLat = (lead.x - p.x) * p.nx + (lead.y - p.y) * p.ny;
  const dir = leadSide > 0 ? -1 : 1;                                // stay on the side it is already on
  return clamp(leadLat + dir * offset, road.lo + 5, road.hi - 5);
}

/** Steers the aim point round any rock on the way (or rubble, when going too slowly to jump it). */
function dodgeRocks(steps, lane, speed, road) {
  const narrow = (road.hi - road.lo) / 2 / LANE_WIDTH_REFERENCE;
  const lo = road.lo + 4, hi = road.hi - 4;
  for (const step of steps) {
    for (const o of avoidRocks) {
      if (o.route !== step.route || o.index !== step.index) continue;
      if (o.jumpable && speed > SAFE_JUMP_SPEED) continue;     // going to fly over it
      const needed = o.radius + Math.max(4, 6 * narrow);
      const gap = lane - o.lateral;
      if (Math.abs(gap) < needed) {
        let dodge = o.lateral + (gap >= 0 ? needed : -needed);
        if (dodge > hi || dodge < lo) dodge = o.lateral + (gap >= 0 ? -needed : needed);
        lane = dodge;
      }
    }
  }
  return clamp(lane, lo, hi);
}

/**
 * Round a furnace vent coming up, on the side with more road, if it will be blasting by the time the pod
 * is over it (or is now, for a pod already beside it). A quiet one is driven straight over.
 */
function dodgeVents(path, k, lane, time, speed) {
  for (const v of vents) {
    const ahead = path.findIndex((s) => s.route === 0 && indexDelta(v.from, s.index) >= 0 && indexDelta(s.index, v.to) >= 0);
    if (ahead < 0 || ahead > k + 12) continue;
    const at = time + ahead * SAMPLE_SPACING / Math.max(20, speed);
    const across = (indexDelta(v.from, v.to) * SAMPLE_SPACING) / Math.max(20, speed);
    if (![at, at + across / 2, at + across].some((t) => ventAt(v, t).on)) continue;
    const road = roadAt(0, v.from);
    if (lane < v.lo - 4 || lane > v.hi + 4) continue;
    lane = road.hi - v.hi > v.lo - road.lo ? Math.min(v.hi + 5, road.hi - 5) : Math.max(v.lo - 5, road.lo + 5);
  }
  return lane;
}

/** Respawns AI pods that are stuck or facing the wrong way. */
export function checkAiStuck(pod, dt) {
  const p = routePoint(pod);
  const facing = Math.cos(pod.heading) * p.tx + Math.sin(pod.heading) * p.ty;
  if (pod.speed < 4 || facing < -0.3) pod.stuckTimer += dt; else pod.stuckTimer = 0;
  if (pod.stuckTimer > 2.5) pod.respawn(false);
}
