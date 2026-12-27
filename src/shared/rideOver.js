/**
 * Flying over a pod whose engines are off: a hop up onto it, over it, and down the other side. It holds a pod up like
 * a low piece of ground, so one that crosses slowly rides over it instead of sinking in. For any two pods anywhere;
 * physics.js (collidePods) says when they meet.
 */
import { podsOverlap } from './podShape.js';
import { tuning } from './tuning.js';
import { emit } from './events.js';

/** How high a pod lying there holds another one up (units). */
const TOP = 0.8;

/** pod is flying, downed has its engines off. on: was it over it the step before. Returns whether it is now. */
export function rideOver(pod, downed, on) {
  if (tuning.hopSpeed <= 0 || pod.z > TOP || !podsOverlap(pod, downed)) return on && pod.z > 0 && podsOverlap(pod, downed);
  if (!on) {
    pod.vz = Math.max(pod.vz, tuning.hopSpeed);
    pod.z = Math.max(pod.z, 1e-3);
    emit('hop', { pod, over: downed, x: downed.x, y: downed.y, speed: pod.speed });
  } else if (pod.vz <= 0) { pod.z = TOP; pod.vz = 0; }
  return true;
}
