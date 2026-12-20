/**
 * AI drivers. Follow the centreline with a lane offset, slow for bends they can see coming,
 * steer round rocks (or jump the rubble when fast enough), take shortcuts on some laps, and use
 * the afterburner on straights when cool with fuel to spare.
 * They drive through the same levers, at the same lever speeds, as a human.
 */
import { LANE_WIDTH_REFERENCE } from './config.js';
import { routes, shortcuts, routePoint, pathAhead, nearestOnRoute, indexDelta, obstacles, ramps } from './track.js';
import { clamp, wrapAngle } from './utils.js';
import { fuelToFinish } from './physics.js';
import { speedRatio, fuelCapacity } from './podBuild.js';
import { aiFlapKeys } from './flaps.js';

/** Drives a pod's levers like a player would, at the same lever speeds. Returns engine commands. */
export function aiDrive(pod, time, dt, throttleCap = 1) {
  const target = aiTargets(pod, time, throttleCap);
  pod.levers.linkedTowards(dt, target.throttle, target.steer);
  const flaps = aiFlapKeys(pod);   // works its pod's flap system, each engine on its own (flaps.js)
  return { left: pod.levers.left, right: pod.levers.right, boost: target.boost, flapL: flaps.left, flapR: flaps.right };
}

/**
 * Does this AI take this shortcut on its current lap? Decided by a fixed hash of pod, shortcut and lap
 * against the driver's shortcut chance, so the same pod makes the same choice every step of a lap.
 */
export function takesShortcut(pod, shortcut) {
  const chance = pod.ai.shortcut ?? 0;
  const lap = Math.max(0, pod.highestLine + 1);
  const h = Math.sin(pod.id * 12.9898 + shortcut.id * 78.233 + lap * 37.719) * 43758.5453;
  return h - Math.floor(h) < chance;
}

/** Speed fast enough to clear ramp rubble, with some to spare. Slower than this the AI steers round it. */
const SAFE_JUMP_SPEED = 64;

/** Decides where the AI wants its throttle and steering. */
export function aiTargets(pod, time, throttleCap = 1) {
  const ai = pod.ai;
  const speed = pod.speed;
  const look = Math.round(5 + speed * 0.12);
  // The way ahead, along the main track or into a shortcut if it has decided to take it this lap.
  const takes = (s) => takesShortcut(pod, s);
  let from = { route: pod.route, index: pod.routeIndex };
  if (pod.route === 0) {
    // Still in the mouth of a shortcut it means to take (both corridors overlap there): head on into it.
    // Unless it has already run wide past the mouth: then it carries on round the main track.
    for (const s of shortcuts) {
      const past = indexDelta(s.entry, pod.trackIndex);
      if (!takes(s) || past < 0 || past >= 25) continue;
      const q = nearestOnRoute(s, pod.x, pod.y, 0, 30);
      if (Math.abs(q.lateral) < s.halfWidth + 4) { from = { route: s.id, index: q.index }; break; }
    }
  }
  const path = pathAhead(from.route, from.index, Math.max(look + 25, 46), takes);
  const target = path[look - 1];
  const width = routes[target.route].halfWidth;
  const narrow = width / LANE_WIDTH_REFERENCE; // lanes squeeze in proportion on a narrower road, spread on a wider one

  let lane = (ai.lane + Math.sin(time * 0.3 + ai.phase) * 3) * narrow;
  path.slice(0, look + 25).forEach((step, k) => {
    for (const o of obstacles) {
      if (o.route !== step.route || o.index !== step.index) continue;
      if (o.jumpable && speed > SAFE_JUMP_SPEED) continue;     // going to fly over it
      const needed = o.radius + Math.max(4, 6 * narrow);
      const gap = lane - o.lateral;
      if (Math.abs(gap) < needed) {
        let dodge = o.lateral + (gap >= 0 ? needed : -needed);
        if (Math.abs(dodge) > width - 4) dodge = o.lateral + (gap >= 0 ? -needed : needed);
        lane = dodge;
      }
    }
  });
  lane = clamp(lane, -(width - 4), width - 4);

  const tp = target.p;
  const tx = tp.x + tp.nx * lane, ty = tp.y + tp.ny * lane;
  const error = wrapAngle(Math.atan2(ty - pod.y, tx - pod.x) - pod.heading);
  // Damped against current rotation (the engines lag), with a small dead zone so tiny corrections
  // don't keep nudging a lever.
  let steer = clamp(error * ai.steerGain - pod.angVel * 0.45, -1, 1);
  // In the air, line the nose up with the way it is travelling, so it lands straight.
  if (pod.z > 0 && speed > 5) {
    const slip = wrapAngle(Math.atan2(pod.vy, pod.vx) - pod.heading);
    steer = clamp(slip * ai.steerGain - pod.angVel * 0.45, -1, 1);
  }
  if (Math.abs(steer) < 0.1) steer = 0;

  // How much the track turns in the next stretch decides the safe speed.
  const here = routePoint(pod).angle;
  let bend = 0;
  for (const k of [15, 30, 45]) bend = Math.max(bend, Math.abs(wrapAngle(path[k - 1].p.angle - here)));
  // Afterburner on straights, if the engines are cool enough and there is fuel to spare for the rest of the race.
  const hottest = Math.max(pod.components.engineL.heat, pod.components.engineR.heat);
  const fuelToSpare = pod.fuel > fuelToFinish(pod) + fuelCapacity(pod) * 0.08;
  const wantsAfterburner = bend < 0.6 && hottest < ai.boostHeatLimit && fuelToSpare;
  let targetSpeed = ai.topSpeed * speedRatio(pod) * clamp(1.08 - bend * 0.42, 0.5, 1.08) * (wantsAfterburner ? 1.25 : 1);
  // Coming up to a ramp with rubble past it, or a big one over a crossroads: carry enough speed to jump the lot.
  const rampAhead = path.slice(0, 35).some((step) => ramps.some((r) => (r.rubble || r.launch > 1) && r.route === step.route && r.index === step.index));
  if (rampAhead) targetSpeed = Math.max(targetSpeed, SAFE_JUMP_SPEED + 6);

  let throttle = speed < targetSpeed ? 1 : speed > targetSpeed + 10 ? -0.7 : 0.25;
  if (Math.abs(error) > 0.9) throttle = Math.min(throttle, 0.4);
  throttle = Math.min(throttle, throttleCap);
  const boost = throttle === 1 && wantsAfterburner && speed > 40;
  return { throttle, steer, boost };
}

/** Respawns AI pods that are stuck or facing the wrong way. */
export function checkAiStuck(pod, dt) {
  const p = routePoint(pod);
  const facing = Math.cos(pod.heading) * p.tx + Math.sin(pod.heading) * p.ty;
  if (pod.speed < 4 || facing < -0.3) pod.stuckTimer += dt; else pod.stuckTimer = 0;
  if (pod.stuckTimer > 2.5) pod.respawn(false);
}
