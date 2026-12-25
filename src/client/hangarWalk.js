/**
 * Walking about the hangar: where you stand, which way you look, and what you bump into. Only the sums, no drawing and no
 * page: hangar.js says what the sticks and keys ask for, hangarScene.js has the room and the camera.
 *
 * The room's units: a workbench is 1.75 high, so your eyes are at 2.9. yaw 0 looks at the back wall (-z) and grows to the
 * left; pitch grows upwards.
 */
import { clamp } from '../shared/utils.js';

export const EYE = 2.9;
const SPEED = 7.5;             // flat out, units a second
const GRIP = 11;               // how fast you get going and stop, per second
const TURN = 2.7, TILT = 1.7;  // the look stick at its end, radians a second
const TILT_MAX = 1.1;
const BODY = 0.65;             // how close to things you get

/** @typedef {{ x: number, z: number, w: number, d: number, turn?: number }} Solid a box on the floor: its middle, width, depth and turn about y */

export const walker = { x: 0, z: 0, yaw: 0, pitch: 0, vx: 0, vz: 0 };

export function placeWalker(x, z, yaw = 0, pitch = 0) { Object.assign(walker, { x, z, yaw, pitch, vx: 0, vz: 0 }); }

/** The turn and tilt that look from one point at another. */
export function looking([x, y, z], [tx, ty, tz]) {
  const dx = tx - x, dz = tz - z;
  return { yaw: Math.atan2(-dx, -dz), pitch: clamp(Math.atan2(ty - y, Math.hypot(dx, dz)), -TILT_MAX, TILT_MAX) };
}

/** Pushes a point out of a box, by the shortest way. Returns it unchanged if it is clear. */
export function pushOut(x, z, { x: bx, z: bz, w, d, turn = 0 }, body = BODY) {
  const cos = Math.cos(turn), sin = Math.sin(turn), dx = x - bx, dz = z - bz;
  let lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
  const overX = w / 2 + body - Math.abs(lx), overZ = d / 2 + body - Math.abs(lz);
  if (overX <= 0 || overZ <= 0) return [x, z];
  if (overX < overZ) lx += overX * (lx < 0 ? -1 : 1); else lz += overZ * (lz < 0 ? -1 : 1);
  return [bx + lx * cos + lz * sin, bz - lx * sin + lz * cos];
}

/**
 * One frame on foot. move: { ahead, right } and look: { right, up }, each -1 to 1 (a stick, or keys);
 * drag: { x, y } is a turn to make at once, in radians (the mouse).
 * @param {Solid[]} solids
 */
export function stepWalk(dt, move, look, drag, solids) {
  const w = walker;
  w.yaw = (w.yaw - look.right * TURN * dt - drag.x) % (2 * Math.PI);
  w.pitch = clamp(w.pitch + look.up * TILT * dt - drag.y, -TILT_MAX, TILT_MAX);
  // Two keys at once are no faster than one.
  const scale = SPEED / Math.max(1, Math.hypot(move.ahead, move.right));
  const sin = Math.sin(w.yaw), cos = Math.cos(w.yaw), ease = 1 - Math.exp(-GRIP * dt);
  w.vx += ((-sin * move.ahead + cos * move.right) * scale - w.vx) * ease;
  w.vz += ((-cos * move.ahead - sin * move.right) * scale - w.vz) * ease;
  let x = w.x + w.vx * dt, z = w.z + w.vz * dt;
  // Twice, as being pushed off one thing can put you in the next.
  for (let i = 0; i < 2; i++) for (const solid of solids) [x, z] = pushOut(x, z, solid);
  // What stopped you takes your speed: you slide along it, and don't shoot off at its end.
  if (dt > 0) { w.vx = (x - w.x) / dt; w.vz = (z - w.z) / dt; }
  const fast = Math.hypot(w.vx, w.vz);
  if (fast > SPEED) { w.vx *= SPEED / fast; w.vz *= SPEED / fast; }
  w.x = x; w.z = z;
}
