/**
 * Your head in the cockpit view (cockpitView.js): it is on a neck, so it lags behind what the pod does. It
 * is pressed back when you accelerate, tips forward when you brake, leans out of turns, jolts with bumps and
 * landings, and buzzes a little with the engines. The dashboard is bolted to the pod, so it seems to stir.
 *
 * Small on purpose, and never more than MOST however hard the hit. Tuning, Visual > Head movement scales all
 * of it (also on the Settings page); 0 holds the head still.
 */
import { tuning } from '../shared/tuning.js';
import { clamp } from '../shared/utils.js';

const NECK = { k: 110, c: 13 };  // spring and damping: settles in about a third of a second
const PRESS = 0.05;              // how much of the pod's pull forward or back the head feels
const LEAN = 0.022;              // and of its pull sideways, less, as the view leans into turns already
const HARDEST = 130;             // pull (units/s²) past which it gets no stronger
const JOLT = 0.55;               // speed the hardest thump gives the head
const BUZZ = 0.0008;             // how far the engines shake it, flat out
const NOD = 0.6, TILT = 0.45;    // radians the view turns per unit the head moves
const MOST = 0.055;              // furthest it goes any way: the dashboard and your hands are close
const MAX_STEP = 1 / 60;

/** Where the head is from its place on the seat: x right, y up, z back; and the view's turn with it, in radians. */
export const head = { x: 0, y: 0, z: 0, pitch: 0, roll: 0 };
const at = { x: 0, y: 0, z: 0 }, v = { x: 0, y: 0, z: 0 };
let time = 0;

export function resetHead() {
  for (const axis of ['x', 'y', 'z']) at[axis] = v[axis] = 0;
}

/** A thump, 0 to 1. side: where it came from, -1 the left to 1 the right, 0 from below. */
export function thump(strength, side = 0) {
  const kick = JOLT * clamp(strength, 0, 1);
  v.y -= kick * (1 - 0.5 * Math.abs(side));
  v.x -= kick * side;
  v.z -= kick * 0.3;
}

/** rig: the pod's podRig.js, which has already worked out how hard the pod is being pulled about. */
export function moveHead(pod, rig, dt) {
  const pull = (acc) => clamp(acc, -HARDEST, HARDEST);
  const force = { x: -LEAN * pull(rig.accR), y: 0, z: PRESS * pull(rig.accF) };
  const steps = Math.ceil(Math.min(dt, 0.1) / MAX_STEP);
  for (let i = 0; i < steps; i++) {
    const h = Math.min(dt, 0.1) / steps;
    for (const axis of ['x', 'y', 'z']) {
      v[axis] += (force[axis] - NECK.k * at[axis] - NECK.c * v[axis]) * h;
      at[axis] += v[axis] * h;
    }
  }
  time += dt;
  const { engineL, engineR } = pod.components, revs = (e) => (e.flameout > 0 ? 0 : e.power * e.power * (1 + e.afterburner));
  const buzz = pod.state === 'racing' ? BUZZ * (revs(engineL) + revs(engineR)) / 2 : 0;
  const amount = tuning.headMovement, held = (value) => MOST * Math.tanh((value * amount) / MOST);
  head.x = held(at.x + buzz * Math.sin(time * 71));
  head.y = held(at.y + buzz * Math.sin(time * 97 + 1));
  head.z = held(at.z);
  head.pitch = head.z * NOD + head.y * NOD;
  head.roll = -head.x * TILT;
}
