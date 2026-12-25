/**
 * Assisted steering: the default keyboard scheme (playtest, December 2026).
 *
 * Why the classic linked levers fishtail on a keyboard: a key is all or nothing, so a tap
 * yanks the inside lever right back (past idle into the reverser at full throttle). The engines
 * then take a moment to spool, so the pod keeps turning after the key is let go. The player
 * counter-steers, that also arrives late, and each swing overshoots the last: a fishtail.
 *
 * Assisted steering drives the same two levers through the same engines, so nothing in the
 * physics changes. It only decides the split differently:
 * - The key builds up a steering demand over a short ramp instead of jumping to full.
 * - The demand asks for a turn RATE, and the split is set to get that rate. The controller looks
 *   at the thrust the engines are already making (where the spin is heading, not just where it is),
 *   so it eases off before the pod overshoots and pushes the other way to stop a spin when the key
 *   is let go. That is the counter-steer a new player can't time yet.
 * - With no key held it also turns the nose gently towards the way the pod is travelling, so a
 *   slide straightens out instead of swinging back, and a jump lands straight.
 *
 * Mouse steering uses the same controller: the wheel position is the demand, so it asks for a turn rate
 * (half the wheel = half the full turn rate) instead of setting the levers.
 *
 * Classic linked levers and manual levers are untouched and stay available (M cycles them).
 * All the numbers are in the tuning panel under "Assisted steering".
 */
import { tuning } from './tuning.js';
import { buildOf } from './podBuild.js';
import { brakeSpin, burnerSpin, turningPull } from './physics.js';
import { podMass } from './podMass.js';
import { clamp, wrapAngle } from './utils.js';

/**
 * The spin rate the engines' current thrust (and an air brake open on one side) is pushing towards (rad/s): where
 * angVel settles if they stay as they are. Same formula as stepPodPhysics.
 */
export function settlingSpin(pod) {
  const build = buildOf(pod);
  const torque = turningPull(pod) * build.thrust * tuning.turnGain * build.turn / podMass(pod);
  return torque / (tuning.angularDamping * build.damping) + brakeSpin(pod);
}

/**
 * Works out the linked-lever split (-1 to 1) for this step from a -1, 0 or 1 steering key.
 * levers.steerDemand holds the ramped demand between steps.
 * analogue: steer is already a smooth -1 to 1 demand (the mouse wheel), so it is used as it is, unramped.
 */
export function assistedSplit(levers, pod, steer, dt, analogue = false) {
  const T = tuning;
  if (analogue) levers.steerDemand = clamp(steer, -1, 1);
  else {
    // Ramp the key: builds up over assistSteerRamp seconds, drops back (or reverses) faster.
    const d = levers.steerDemand;
    const building = steer !== 0 && (d === 0 || Math.sign(steer) === Math.sign(d));
    const rate = building ? 1 / Math.max(0.01, T.assistSteerRamp) : T.assistSteerReturn;
    levers.steerDemand = d + clamp(steer - d, -rate * dt, rate * dt);
  }

  // Spin rate asked for. With no key held, line the nose up with the travel direction
  // (in the air too, so the pod lands straight instead of digging in sideways).
  const brakes = brakeSpin(pod), burner = burnerSpin(pod);
  let want = levers.steerDemand * T.assistTurnRate;
  const speed = Math.hypot(pod.vx, pod.vy);
  if (levers.steerDemand === 0 && speed > 8) {
    const slip = wrapAngle(Math.atan2(pod.vy, pod.vx) - pod.heading);
    // An air brake or an afterburner on one side is a turn asked for: a pod in a turn always slides a little, so don't straighten that out.
    const turning = clamp(Math.abs(brakes + burner) / 0.3, 0, 1);
    if (Math.abs(slip) < 1.4) want = clamp(slip * T.assistStraighten, -T.assistTurnRate, T.assistTurnRate) * (1 - turning);
  }

  // Where the spin is heading: part way from the current spin to what the engines are pushing for.
  const spinAhead = pod.angVel + T.assistLookahead * (settlingSpin(pod) - pod.angVel);
  // One afterburner's turn is allowed too, but it doesn't add to the stick's: the sharper of the two is the turn made
  // (they cancel if they pull opposite ways), and the levers only split for what the burner isn't doing already.
  if (burner !== 0) want = want * burner > 0 ? Math.sign(burner) * Math.max(Math.abs(want), Math.abs(burner)) - burner : want;
  const feedForward = want / Math.max(0.1, T.assistTurnRate);
  want += brakes + burner;   // the brakes' turn comes on top, and the levers don't have to make either
  // Never pull a lever back as far as classic full lock: an engine kept higher in its revs answers
  // faster (spool-up is slow near idle, physics.js), so the assist can stop a spin in time.
  // Stopping a spin may use the full lever range: that is when the help matters most.
  const max = T.assistMaxSplit;
  const split = max * feedForward + T.assistGain * (want - spinAhead);
  const braking = Math.sign(split) !== Math.sign(want) || Math.abs(spinAhead) > Math.abs(want);
  const limit = braking ? 1 : max;
  return clamp(split, -limit, limit);
}
