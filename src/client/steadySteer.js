/**
 * The two easier ways to steer without a controller. Both end up as the same thing the mouse wheel and the controller
 * send, a turn asked of the steering assist (balance, -1 to 1: Levers.mouse in shared/levers.js), so they can't turn a
 * pod any harder than those can. What they take away is having to undo every turn by hand.
 *
 * Point to steer (mouse): moving the mouse moves where the nose should point, like looking round in a shooter. The wheel
 * unwinds by as much as the pod turns, so it is back in the centre when the nose gets there, and the pod then flies straight.
 *
 * Steadied keys: a tap turns a little, a held key turns harder the longer it is held, and letting go keeps the nose
 * where it was about to end up, against whatever the engines are still doing.
 *
 * Checked with simulated pilots who react late and overdo it (README 4.1.1): numbers here came from that.
 */
import { clamp, wrapAngle } from '../shared/utils.js';

/** How far ahead of the nose the end of the wheel points (radians). */
export const POINT_REACH = 1;
/** Turn asked for, for each radian the nose is off: full steering from about 20 degrees. */
const POINT_GAIN = 3;
/** Eases off early by this many seconds of the spin it already has, so the nose doesn't swing past and back. */
const POINT_LEAD = 0.1;

const KEY_TAP = 0.2;            // what a key asks for the moment it goes down, as a share of full steering
const KEY_BUILD = 1.5;          // seconds held to get to full steering
const KEY_HOLD_GAIN = 2;        // how hard it holds the nose once the key is let go
const KEY_HOLD_MOST = 0.6;
const KEY_SETTLE = 0.4;         // seconds of the turn it lets run on after that, so it doesn't swing back

/** Further than any pod turns in one step: it was put back on the track, or the race started again. */
const JUMPED = 0.3;

/** Point to steer: unwind() is called once a step with the pod's heading. */
export class PointSteer {
  constructor() { this.reset(); }
  reset() { this.heading = null; }

  /** How far the wheel has unwound since the last step, given where it is. Returns where the wheel is now. */
  unwind(wheel, heading) {
    const turned = this.heading == null ? 0 : wrapAngle(heading - this.heading);
    this.heading = heading;
    return Math.abs(turned) > JUMPED ? 0 : clamp(wheel - turned / POINT_REACH, -1, 1);
  }
}

/** The turn a wheel position asks for when pointing. spin: how fast the pod is turning now (angVel). limit: the most the steering amount allows (steerRate.js). */
export const pointBalance = (wheel, spin, limit = 1) => clamp(POINT_GAIN * (POINT_REACH * wheel - POINT_LEAD * spin), -1, 1) * limit;

/** Steadied keys. */
export class KeySteer {
  constructor() { this.reset(); }
  reset() { this.key = 0; this.held = 0; this.nose = null; this.heading = null; }

  /**
   * One step. key: -1, 0 or 1. pod: its heading and spin (angVel). limit: the most the steering amount allows.
   * Returns the turn to ask for.
   */
  step(key, pod, dt, limit = 1) {
    if (this.heading != null && Math.abs(wrapAngle(pod.heading - this.heading)) > JUMPED) this.reset();
    this.heading = pod.heading;
    if (key !== this.key) {
      if (key === 0) this.nose = pod.heading + pod.angVel * KEY_SETTLE;
      this.key = key;
      this.held = 0;
    }
    if (key !== 0) {
      this.held += dt;
      return key * Math.min(1, KEY_TAP + (1 - KEY_TAP) * this.held / KEY_BUILD) * limit;
    }
    if (this.nose == null) return 0;                      // nothing steered yet
    return clamp(KEY_HOLD_GAIN * wrapAngle(this.nose - pod.heading), -KEY_HOLD_MOST, KEY_HOLD_MOST) * limit;
  }
}
