import { tuning } from './tuning.js';
import { clamp } from './utils.js';
import { assistedSplit } from './steeringAssist.js';
import { canCatch } from './aero.js';

/**
 * Two thrust levers, one per engine, from -1 (full reverse) to 1 (full forward).
 * Keys MOVE the levers and the levers stay where they are left, like real throttle levers.
 *
 * Linked mode: one shared throttle position, plus a temporary split while steering.
 * The split only ever pulls the INSIDE lever back, never pushes the outside one harder,
 * so turning always costs thrust.
 *
 * Assisted mode (the default): linked levers, but the split is set by a turn-rate controller
 * that smooths the keys and catches spins before they overshoot (steeringAssist.js).
 *
 * Mouse mode: assisted steering driven by a captured mouse instead of A / D. Left and right movement
 * turns a "wheel" (-1 to 1, client/mouse.js) that asks the assist for that fraction of the full turn
 * rate, so it catches the spin the engines' lag would otherwise cause. W / S throttle as linked.
 *
 * Manual mode: each lever moved on its own.
 *
 * Controller (client/gamepad.js): a stick or trigger IS its engine's lever, so the levers go where it is, at the
 * same rate as the keys move them. 'sticksRaw' does just that. 'sticks' takes the further forward of the two
 * as the shared throttle and gives the assist the turn asked for by how far apart they are.
 *
 * The AI uses this same class with the same rates, so it has no reaction-time advantage.
 */
export class Levers {
  constructor() { this.reset(); }

  reset() {
    this.base = 0;      // linked mode: shared throttle position
    this.split = 0;     // linked mode: -1 (pull left lever back) to 1 (pull right lever back)
    this.steerDemand = 0; // assisted mode: the ramped steering key, -1 to 1
    this.left = 0;
    this.right = 0;
  }

  /** Linked mode from keys. throttle and steer are -1, 0 or 1. */
  linked(dt, throttle, steer, full, cut) {
    if (cut) this.base = 0;
    else if (full) this.base = 1;
    else this.base = clamp(this.base + throttle * tuning.leverRate * dt, -1, 1);
    this.moveSplit(dt, steer);
    this.applySplit();
  }

  /** Assisted mode: linked throttle, split chosen by the steering assist for this pod. */
  assisted(dt, throttle, steer, full, cut, pod) {
    if (cut) this.base = 0;
    else if (full) this.base = 1;
    else this.base = clamp(this.base + throttle * tuning.leverRate * dt, -1, 1);
    this.moveSplit(dt, assistedSplit(this, pod, steer, dt));
    this.applySplit();
  }

  /** Mouse mode: linked throttle from keys, the wheel position (-1 to 1) asks the assist for a turn rate. */
  mouse(dt, throttle, balance, full, cut, pod) {
    if (cut) this.base = 0;
    else if (full) this.base = 1;
    else this.base = clamp(this.base + throttle * tuning.leverRate * dt, -1, 1);
    this.moveSplit(dt, assistedSplit(this, pod, balance, dt, true));
    this.applySplit();
  }

  /** Controller, steadied: throttle from the levers held, balance (-1 to 1) asks the assist for a turn rate. */
  sticks(dt, throttle, balance, pod) {
    const step = tuning.leverRate * dt;
    this.base += clamp(throttle - this.base, -step, step);
    this.moveSplit(dt, assistedSplit(this, pod, balance, dt, true));
    this.applySplit();
  }

  /** Controller, raw: each lever goes to where its stick is. */
  sticksRaw(dt, left, right) {
    const step = tuning.leverRate * dt;
    this.manual(dt, clamp((left - this.left) / step, -1, 1), clamp((right - this.right) / step, -1, 1), false, false);
  }

  /** Linked mode towards analogue targets. Used by the AI. */
  linkedTowards(dt, targetThrottle, steer) {
    const step = tuning.leverRate * dt;
    this.base += clamp(targetThrottle - this.base, -step, step);
    this.moveSplit(dt, steer);
    this.applySplit();
  }

  /** Manual mode: each input is -1, 0 or 1 and moves its own lever. */
  manual(dt, leftInput, rightInput, full, cut) {
    const step = tuning.leverRate * dt;
    if (cut) this.left = this.right = 0;
    else if (full) this.left = this.right = 1;
    else {
      this.left = clamp(this.left + leftInput * step, -1, 1);
      this.right = clamp(this.right + rightInput * step, -1, 1);
    }
    // Keep linked state in step, so switching modes mid-race doesn't jump the levers.
    this.base = (this.left + this.right) / 2;
    this.split = 0;
    this.steerDemand = 0;
  }

  /**
   * Slide catch held: both levers come level, whatever the scheme, so the engines stop feeding the swing
   * and give all their thrust while the air brakes straighten the pod (aero.js slideCatchTurn).
   */
  level(dt, throttle, full, cut, manual) {
    if (manual) {
      // The lower lever comes up to the higher one, and they stay there.
      const step = tuning.leverRate * dt, top = Math.max(this.left, this.right);
      this.manual(dt, clamp((top - this.left) / step, 0, 1), clamp((top - this.right) / step, 0, 1), full, cut);
      return;
    }
    this.steerDemand = 0;
    this.linked(dt, throttle, 0, full, cut);
  }

  moveSplit(dt, steer) {
    const step = (steer !== 0 ? tuning.splitRate : tuning.splitReturnRate) * dt;
    this.split += clamp(steer - this.split, -step, step);
  }

  applySplit() {
    const depth = tuning.splitDepth;
    // Steering right pulls the right lever back, so the left engine pushes harder and the pod turns right.
    this.left = clamp(this.base - Math.max(0, -this.split) * depth, -1, 1);
    this.right = clamp(this.base - Math.max(0, this.split) * depth, -1, 1);
  }
}

/**
 * Applies one human player's raw input to their levers.
 * input: { mode: 'assisted' | 'linked' | 'manual' | 'mouse' | 'sticks' | 'sticksRaw', throttle, steer, left, right (each -1, 0 or 1),
 *          balance (mouse mode: the wheel, -1 full left to 1 full right; sticks: the turn asked for, the same way),
 *          leverL, leverR (controller: where each engine's stick or trigger is, -1 to 1),
 *          full, cut, boost (true / false), slideCatch (true while the slide catch key is held),
 *          water (true while the water injection key is held),
 *          airBrake (true while the air brake button is held: opens the brakes, leaves the levers alone),
 *          brakeL, brakeR (controller: how far to open that engine's own air brakes, 0 to 1),
 *          boostL, boostR (controller: that engine's afterburner alone),
 *          flapL, flapR (controller: that engine's vents by hand, 0 shut to 1 open; null for automatic) }
 * Returns this step's engine commands.
 */
export function applyHumanInput(levers, input, dt, pod) {
  const slideCatch = input.slideCatch === true;
  const steer = slideCatch ? 0 : input.steer;
  const balance = !slideCatch && Number.isFinite(input.balance) ? input.balance : 0;
  if (input.mode === 'sticks' || input.mode === 'sticksRaw') {
    const left = clamp(input.leverL || 0, -1, 1), right = clamp(input.leverR || 0, -1, 1), top = Math.max(left, right);
    const catching = slideCatch && pod && canCatch(pod);
    if (catching && input.mode === 'sticks') levers.linkedTowards(dt, top, 0);
    else if (catching) levers.sticksRaw(dt, top, top);
    else if (input.mode === 'sticks' && pod) levers.sticks(dt, top, balance, pod);
    else levers.sticksRaw(dt, left, right);
  } else if (slideCatch && pod && canCatch(pod)) levers.level(dt, input.throttle, input.full, input.cut, input.mode === 'manual');
  else if (input.mode === 'manual') levers.manual(dt, input.left, input.right, input.full, input.cut);
  else if (input.mode === 'mouse' && pod) levers.mouse(dt, input.throttle, balance, input.full, input.cut, pod);
  else if (input.mode === 'assisted' && pod) levers.assisted(dt, input.throttle, steer, input.full, input.cut, pod);
  else levers.linked(dt, input.throttle, steer, input.full, input.cut);
  return { left: levers.left, right: levers.right, boost: input.boost, boostL: input.boostL === true, boostR: input.boostR === true, flapL: input.flapL ?? null, flapR: input.flapR ?? null, slideCatch, airBrake: input.airBrake === true, brakeL: clamp(input.brakeL || 0, 0, 1), brakeR: clamp(input.brakeR || 0, 0, 1), water: input.water === true };
}
