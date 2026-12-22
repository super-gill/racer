/**
 * AI drivers.
 *
 * They follow a racing line worked out for each track (aiLine.js): out wide into a bend, across to the
 * inside, out wide again. A speed plan along that line tells them how fast each bend can be taken and
 * when to start braking for it. They steer by asking the steering assist for a spin rate, exactly the
 * way a mouse player does (levers.js, steeringAssist.js), so they get no handling help a player can't
 * have. They light the afterburner where there is room to use it, pace their fuel to the finish, run
 * the engines hot for the heat bonus without crossing the red line, jump the rubble, take a shortcut
 * when it is quicker, tuck into the slipstream of a pod ahead on a straight (a little to one side, out of
 * its hot jet core), and pull out to pass a slower pod.
 *
 * How well they do all that is the race's difficulty (DIFFICULTIES below): Easy, Normal or Hard.
 * Each driver also has a little personality from config.js (AI_DRIVERS).
 */
import { LANE_WIDTH_REFERENCE, SAMPLE_SPACING } from './config.js';
import { raceLaps, lapSamples, routes, shortcuts, routePoint, pathAhead, nearestOnRoute, indexDelta, avoidRocks, ramps, vents, roadAt, pitLane, startIndex, faults } from './track.js';
import { podCondition } from './damage.js';
import { clamp, wrapAngle } from './utils.js';
import { dryLapFuel } from './physics.js';
import { fuelCapacity, buildOf, redLineOf } from './podBuild.js';
import { aiFlapKeys } from './flaps.js';
import { fuelMapEffect } from './fuelMap.js';
import { tuning } from './tuning.js';
import { lineOf, speedPlan, shortcutGain, PIT_ENTRY_SPEED } from './aiLine.js';
import { assistedSplit } from './steeringAssist.js';
import { ventAt } from './hazards.js';

/**
 * How well the AI drives at each difficulty.
 *   cruise      furthest it pushes the throttle on a straight without the afterburner (1 = flat out)
 *   corner      spin rate (rad/s) it holds through a bend: higher takes bends faster. The assist's
 *               full turn rate is the most anyone can ask for (tuning.assistTurnRate).
 *   brake       how hard it plans to brake into a bend (units/s²)
 *   line        how closely it follows the racing line: 1 on it, 0 on its own lane down the middle
 *   wander      how far its lane drifts about (units, on a standard-width road)
 *   boostHeat   hottest engine at which it will light the afterburner
 *   fuelSpare   fuel it keeps back at the finish, as a fraction of its tank
 *   flapHot / flapCool   manual flaps: opens them above flapHot, closes them again below flapCool
 *   richMaps    runs the rich fuel map when it has the fuel and heat for it (every level goes lean when short)
 *   shortcuts   'smart' takes a shortcut when it is quicker; otherwise each driver's own chance
 *   pass        pulls out to pass slower pods
 *   draft       tucks into the slipstream of a pod ahead on a straight (aero.js)
 *   dodgeVents  steers round a furnace vent that will be blasting when it gets there (hazards.js)
 *   pitEager    stops for fuel to race hard rather than stretching it on the lean map (pits.js, planPit)
 *   draftSide   how far to one side of the leader it sits: far enough keeps its intakes out of the hot
 *               jet core (cooler engines, no stalls), at the cost of some of the tow
 */
export const DIFFICULTIES = {
  easy:   { cruise: 0.85, corner: 0.85, brake: 16, line: 0.35, wander: 3,   boostHeat: 0.50, fuelSpare: 0.12, flapHot: 0.62, flapCool: 0.42, richMaps: false, shortcuts: 'chance', pass: false, draft: false, draftSide: 5, pitEager: false, dodgeVents: false },
  normal: { cruise: 0.96, corner: 1.10, brake: 20, line: 0.85, wander: 1.5, boostHeat: 0.66, fuelSpare: 0.07, flapHot: 0.72, flapCool: 0.55, richMaps: true, shortcuts: 'smart', pass: true, draft: true, draftSide: 3.5, pitEager: true, dodgeVents: true },
  hard:   { cruise: 1, corner: 1.25, brake: 22, line: 1,    wander: 0.5, boostHeat: 0.80, fuelSpare: 0.04, flapHot: 0.82, flapCool: 0.70, richMaps: true, shortcuts: 'smart', pass: true, draft: true, draftSide: 3, pitEager: true, dodgeVents: true },
};
export const DIFFICULTY_NAMES = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };
export const DIFFICULTY_BLURBS = {
  easy: 'Relaxed: they wander about the road, brake early and hardly use the afterburner.',
  normal: 'Quick: good racing lines and shortcuts, afterburner where it pays.',
  hard: 'Flat out: as fast as mouse steering allows, engines run hot, every drop of fuel used.',
};
export const DEFAULT_DIFFICULTY = 'normal';
export const sanitizeDifficulty = (d) => (Object.hasOwn(DIFFICULTIES, d) ? d : DEFAULT_DIFFICULTY);

/** A driver's difficulty settings, with its personal pace (ai.pace, about 1) applied to the cornering. */
function skillOf(pod) {
  const base = DIFFICULTIES[sanitizeDifficulty(pod.ai.difficulty)];
  const pace = pod.ai.pace ?? 1;
  // Never ask the assist for more than it can give, or the plan and the pod disagree.
  return { ...base, corner: Math.min(base.corner * pace, tuning.assistTurnRate * 0.95) };
}

/**
 * Drives a pod's levers like a mouse player would, at the same lever speeds. Returns engine commands.
 * field: every pod in the race, so it can see who to pass.
 */
export function aiDrive(pod, time, dt, throttleCap = 1, field = []) {
  const skill = skillOf(pod);
  pod.fuelMap = aiFuelMap(pod, time, skill);
  const target = aiTargets(pod, time, throttleCap, skill, field);
  const levers = pod.levers;
  const step = tuning.leverRate * dt;
  levers.base += clamp(target.throttle - levers.base, -step, step);
  levers.moveSplit(dt, assistedSplit(levers, pod, target.steer, dt, true));
  levers.applySplit();
  const flaps = aiFlapKeys(pod, skill.flapHot, skill.flapCool);   // each engine on its own (flaps.js)
  return { left: levers.left, right: levers.right, boost: target.boost, flapL: flaps.left, flapR: flaps.right };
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
  const skill = DIFFICULTIES[sanitizeDifficulty(pod.ai.difficulty)];
  if (skill.shortcuts !== 'smart') return lapHash(pod, shortcut) < (pod.ai.shortcut ?? 0);
  pod.ai.shortcutGains ??= new Map();
  let gain = pod.ai.shortcutGains.get(shortcut);
  if (gain === undefined) {
    const s = skillOf(pod);
    gain = shortcutGain(shortcut, s.corner, s.brake, STRAIGHT_SPEED);
    pod.ai.shortcutGains.set(shortcut, gain);
  }
  // A shortcut that doesn't pay is still tried now and then (it looks tempting); Hard hardly ever falls for it.
  const hard = skill === DIFFICULTIES.hard;
  const chance = gain > 0.5 ? (hard ? 1 : 0.8) : hard ? 0.05 : 0.2;
  return lapHash(pod, shortcut) < chance;
}

/**
 * Pit stops (pits.js), on a track with a pit lane. Normal and Hard drivers that can't finish on the fuel
 * they have (dry, on the normal map) plan a stop: as late as they can make with fuel to burn on the way, so
 * they race hard until then and the crew has less to put in. Easy drivers, and anyone who has already
 * stopped, only come in if they can't make it even on the lean map. A badly damaged pod with a lap or more
 * to go comes in too. The plan is the lap it comes in at the end of (pod.ai.pitLap), or null for no stop.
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

/** Speed fast enough to clear ramp rubble, with some to spare. Slower than this the AI steers round it. */
const SAFE_JUMP_SPEED = 64;

/** How far under its own speed (units/s) an AI aims to drop back from a pod it is level with at the pit entry: enough to brake. */
const PIT_YIELD = 9;

/** Samples past the start line over which an abreast grid funnels onto the racing line (a sprint without lanes). */
const GRID_SPREAD = 100;

/** Decides where the AI wants its throttle, steering (a spin-rate demand, -1 to 1) and afterburner. */
export function aiTargets(pod, time, throttleCap = 1, skill = skillOf(pod), field = []) {
  const ai = pod.ai;
  const speed = pod.speed;
  // Pit plan: rethought as the race goes (fuel and damage change); fixed once in the pit lane.
  if (pitLane) {
    if (pod.route === pitLane.id) ai.pitDoneLap = Math.floor(Math.max(0, pod.progress) / lapSamples) + 1;
    // Coming up to the pit lane, or in its mouth, the decision holds, so it doesn't swerve in or out at the last moment.
    else if (Math.abs(indexDelta(pod.trackIndex, pitLane.entry)) > 40) ai.pitLap = planPit(pod, time, skill);
  }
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

  // The lane: mostly the racing line, partly the driver's own lane, drifting about a little.
  const laneAt = (step, extra) => {
    if (ai.sprintLane != null) return ai.sprintLane + extra;   // a sprint: its own lane, pulling out only to pass
    const road = roadAt(step.route, step.index);
    const narrow = (road.hi - road.lo) / 2 / LANE_WIDTH_REFERENCE;
    const own = (road.lo + road.hi) / 2 + ai.lane * narrow;
    const line = lineOf(step.route).offset[step.index];
    const wander = Math.sin(time * 0.3 + (ai.phase ?? 0)) * skill.wander * narrow;
    // Heading for the pit lane: lined up on the middle of the road, where the pit lane leaves it.
    if (pitting && step.route === 0) return clamp(0, road.lo + 4, road.hi - 4);
    const lane = line * lineWeight + own * (1 - lineWeight) + (rocksAhead ? 0 : wander);
    // Off an abreast grid (a sprint without lanes) it keeps its place at first, then eases over to its line.
    const settled = ai.gridLane == null ? 1 : clamp((step.index - startIndex) / GRID_SPREAD, 0, 1);
    return lane * settled + (ai.gridLane ?? 0) * (1 - settled) + extra;
  };
  // Rocks coming up: the racing line already threads past them, so every driver keeps to it there
  // (and doesn't pull out to pass).
  const rocksAhead = path.slice(0, 30).some((step) => avoidRocks.some((o) => !o.jumpable && o.route === step.route && Math.abs(o.index - step.index) <= 2));
  const lineWeight = rocksAhead ? 1 : skill.line;
  const toPit = pitLane && pod.route === 0 ? indexDelta(pod.trackIndex, pitLane.entry) : -1;
  const pitting = toPit >= 0 && toPit < 60 && wantsPit(pod);
  // A fault coming up: pick one of the organisers' ramps on the marked course (the nearest to where it is
  // heading anyway) and line up on it until it is over the edge.
  const faultRamp = rampForFault(pod, from, path);
  const passing = skill.pass && !rocksAhead && !pitting && !faultRamp ? passOffset(pod, from, field) : 0;

  // Steering: pure pursuit. Aim at a point on the lane a little way ahead (further the faster it goes)
  // and ask for the spin rate that arcs onto it.
  const lookDist = clamp(10 + speed * 0.55, 14, 60);
  const k = clamp(Math.round(lookDist / 4), 2, path.length - 1);
  const aim = path[k - 1];
  // Room to use the afterburner (or to sit in a tow): no bend needing much less speed in the next second and a half.
  let roomAhead = Infinity;
  const far = clamp(Math.round(speed * 1.5 / 4), 8, path.length);
  for (let i = 0; i < far; i++) roomAhead = Math.min(roomAhead, speedPlan(path[i].route, skill.corner, skill.brake)[path[i].index]);
  const straight = roomAhead > speed + 12;
  let lane = laneAt(aim, passing);
  // A pod ahead on a straight: tuck into its slipstream (unless already pulling out to pass it).
  const aimRoad = roadAt(aim.route, aim.index);
  const tow = skill.draft && straight && !rocksAhead && !pitting && !faultRamp && passing === 0 ? draftLane(pod, aim.p, field, skill, aimRoad) : null;
  if (tow != null) lane = tow;
  lane = faultRamp ? lineOf(aim.route).offset[aim.index] : dodgeRocks(path.slice(0, k + 20), lane, speed, aimRoad);
  if (skill.dodgeVents && !faultRamp) lane = dodgeVents(path, k, lane, time, speed);
  const tp = aim.p;
  const tx = tp.x + tp.nx * lane, ty = tp.y + tp.ny * lane;
  const dx = tx - pod.x, dy = ty - pod.y;
  const error = wrapAngle(Math.atan2(dy, dx) - pod.heading);
  const dist = Math.max(8, Math.hypot(dx, dy));
  let want = (2 * Math.max(speed, 15) * Math.sin(error)) / dist;   // spin rate (rad/s) that arcs onto the aim point
  // Pointed well away from the road (after a spin or a respawn): turn round at full rate.
  if (Math.abs(error) > 1.2) want = Math.sign(error) * tuning.assistTurnRate;
  let steer = clamp(want / tuning.assistTurnRate, -1, 1);
  // In the air there is no grip to steer with: leave the assist to line the nose up with the travel.
  if (pod.z > 0) steer = 0;

  // Speed: the plan for its line, a moment ahead (it reacts a fraction late, like a person).
  const lead = Math.max(1, Math.round(speed * 0.1 / 4));
  let targetSpeed = Infinity;
  for (let i = 0; i < lead + 2; i++) {
    const s = path[Math.min(path.length - 1, i)];
    targetSpeed = Math.min(targetSpeed, speedPlan(s.route, skill.corner, skill.brake)[s.index]);
  }
  // Coming up to a ramp with rubble past it, or a big one over a crossroads: carry enough speed to jump the lot.
  const rampAhead = faultRamp || path.slice(0, 35).some((step) => ramps.some((r) => (r.rubble || r.launch > 1) && r.route === step.route && r.index === step.index));
  if (rampAhead) targetSpeed = Math.max(targetSpeed, SAFE_JUMP_SPEED + 6);
  // Coming in to pit: brake on the way to the entry. The main track's plan knows nothing of the pit lane's.
  if (pitting) targetSpeed = Math.min(targetSpeed, Math.sqrt(PIT_ENTRY_SPEED ** 2 + 2 * skill.brake * toPit * SAMPLE_SPACING));
  // Two pods side by side at the pit entry, one of them coming in: the one behind brakes and drops back,
  // or the pair stay locked together and the one coming in can't get across to the lane.
  if (toPit < 60 && toPit > -60 && pod.route === 0 && mustYieldAtPit(pod, field)) targetSpeed = Math.min(targetSpeed, speed - PIT_YIELD);

  const over = speed - targetSpeed;
  let throttle = over < 0 ? 1 : over < 3 ? 0.7 : over < 8 ? 0.2 : -1;
  if (Math.abs(error) > 1.2) throttle = Math.min(throttle, 0.4);
  throttle = Math.min(throttle, throttleCap);

  // Afterburner: room ahead, engines below its heat limit, and fuel to spare for the rest of the race.
  const hottest = Math.max(pod.components.engineL.heat, pod.components.engineR.heat);
  const fuelToSpare = pod.fuel > aiFuelToFinish(pod, time) + fuelCapacity(pod) * skill.fuelSpare;
  const boost = throttle === 1 && throttleCap === 1 && fuelToSpare && hottest < boostHeat(pod, skill)
    && speed > 30 && straight && pod.z <= 0;
  if (!boost) throttle = Math.min(throttle, skill.cruise);
  return { throttle, steer, boost };
}

/** How far ahead (samples) the AI starts lining up on a fault's ramp. */
const FAULT_LINE_UP = 32;

/**
 * The ramp an AI pod is lining up on to jump a fault, or null. Chosen once per fault, from the ramps on
 * the marked course: the one nearest its own lateral position when it first sees the fault coming.
 */
function rampForFault(pod, from, path) {
  const ai = pod.ai;
  const fault = faults.find((f) => f.route === from.route && path.slice(0, FAULT_LINE_UP).some((s) => s.route === f.route && s.index === f.index));
  if (!fault) { ai.faultRamp = null; return null; }
  if (ai.faultRamp?.route === fault.route && ai.faultRamp.index === fault.index) return ai.faultRamp;
  const road = roadAt(fault.route, fault.index);
  const choices = ramps.filter((r) => r.fault && r.route === fault.route && r.index === fault.index
    && r.centre - r.halfWidth >= road.lo - 1 && r.centre + r.halfWidth <= road.hi + 1);
  const options = choices.length ? choices : ramps.filter((r) => r.fault && r.route === fault.route && r.index === fault.index);
  const p = routes[fault.route].pts[from.index];
  const lateral = (pod.x - p.x) * p.nx + (pod.y - p.y) * p.ny;
  ai.faultRamp = options.reduce((best, r) => (Math.abs(r.centre - lateral) < Math.abs(best.centre - lateral) ? r : best));
  return ai.faultRamp;
}

/** The heat up to which the AI lights the afterburner, moved with the pod's own red line (parts.js). */
const boostHeat = (pod, skill) => skill.boostHeat + redLineOf(pod) - tuning.overstressHeat;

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
 * Pulling out to pass: a slower pod just ahead and roughly in the way moves this driver's lane to
 * whichever side has more room. Returns the lane shift (units, positive to the right).
 */
function passOffset(pod, from, field) {
  const fx = Math.cos(pod.heading), fy = Math.sin(pod.heading);
  let shift = 0;
  for (const other of field) {
    if (other === pod || other.state !== 'racing' || other.z > 0 !== pod.z > 0) continue;
    const dx = other.x - pod.x, dy = other.y - pod.y;
    const ahead = dx * fx + dy * fy, side = dx * -fy + dy * fx;
    if (ahead < 3 || ahead > 32 || Math.abs(side) > 9) continue;
    const closing = pod.speed - (other.vx * fx + other.vy * fy);
    if (closing < 2) continue;
    // Go round on the side away from it, unless that is into the wall.
    const p = routes[from.route].pts[from.index];
    const myLat = (pod.x - p.x) * p.nx + (pod.y - p.y) * p.ny;
    const road = roadAt(from.route, from.index);
    let dir = side > 0 ? -1 : 1;
    const to = myLat + dir * 8;
    if (to > road.hi - 5 || to < road.lo + 5) dir = -dir;
    shift = dir * (9 - Math.abs(side)) * clamp((32 - ahead) / 16, 0, 1);
  }
  return shift;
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
  const offset = skill.draftSide * (hottest > boostHeat(pod, skill) - 0.08 || smoky ? 1.6 : 1);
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
