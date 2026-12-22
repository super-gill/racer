/**
 * Hazards that are part of the course (tracks.js): rock gardens, rockfalls and furnace vents.
 *
 * - A rock garden is a patch of loose rock on part of the road. Driving over it works like the rough ground
 *   of an open course, but harder on the pod (gardenWear). There is always clean road beside it.
 * - A rockfall is a spot under a loose cliff. On a fixed cycle a boulder comes down (its shadow grows on the
 *   ground first), lies there for a while, then crumbles.
 * - A furnace vent is a stretch of grating across part of the road that blasts hot air on a fixed cycle:
 *   it cooks the engines of a pod over it, and never touches the handling.
 *
 * Rockfalls and vents depend only on the race clock, so a LAN client works out the same picture as the
 * host without being sent anything, and a driver can learn the rhythm.
 */
import { gardens, vents, rockfalls, track, indexDelta } from './track.js';
import { tuning } from './tuning.js';
import { hitPod, fullWreckSpeed } from './damage.js';
import { emit } from './events.js';

/** Seconds a rock takes to come down (its shadow shows all the while), and to crumble away again. */
export const FALL_TIME = 1.8, CRUMBLE_TIME = 0.6;
/** How high up the cliff a rock starts. */
const FALL_HEIGHT = 70;
/** Seconds of shimmer over a vent before it blasts. */
export const VENT_WARNING = 0.8;

const phaseOf = (h, time) => (((time + h.phase) % h.period) + h.period) % h.period;

/**
 * A rockfall at a race time: { state: 'clear' | 'falling' | 'down' | 'crumbling', u (0 to 1 through a fall or
 * a crumble), z (height of the rock's foot above the ground) }.
 */
export function rockfallAt(r, time) {
  const t = phaseOf(r, time);
  if (time <= 0) return { state: 'clear', u: 0, z: FALL_HEIGHT };
  if (t < FALL_TIME) { const u = t / FALL_TIME; return { state: 'falling', u, z: FALL_HEIGHT * (1 - u * u) }; }
  if (t < FALL_TIME + r.rest) return { state: 'down', u: 1, z: 0 };
  if (t < FALL_TIME + r.rest + CRUMBLE_TIME) return { state: 'crumbling', u: (t - FALL_TIME - r.rest) / CRUMBLE_TIME, z: 0 };
  return { state: 'clear', u: 0, z: FALL_HEIGHT };
}

/** A vent at a race time: { on, warning (0 to 1, building up to a blast) }. */
export function ventAt(v, time) {
  const t = phaseOf(v, time);
  if (t < v.on) return { on: true, warning: 1 };
  return { on: false, warning: Math.max(0, 1 - (v.period - t) / VENT_WARNING) };
}

/** Is a point of the main track (sample, lateral) over a patch { from, to, lo, hi }, with a margin round it? */
export function overPatch(patch, index, lateral, margin = 0) {
  return indexDelta(patch.from, index) >= 0 && indexDelta(index, patch.to) >= 0
    && lateral >= patch.lo - margin && lateral <= patch.hi + margin;
}

const lateralOf = (pod) => {
  const p = track.pts[pod.trackIndex];
  return (pod.x - p.x) * p.nx + (pod.y - p.y) * p.ny;
};

/** Is a pod on the ground in the blast of a vent right now? (In the air it is above it.) */
export const inVent = (pod, time) => pod.route === 0 && !(pod.z > 0) && vents.length > 0
  && vents.some((v) => overPatch(v, pod.trackIndex, lateralOf(pod)) && ventAt(v, time).on);

/** How deep into a rock garden a pod on the ground is: 0 outside, 1 a few units in from its edge. */
export function gardenDepth(pod) {
  if (!gardens.length || pod.route !== 0 || pod.z > 0) return 0;
  const lateral = lateralOf(pod);
  let depth = 0;
  for (const g of gardens) {
    if (!overPatch(g, pod.trackIndex, lateral)) continue;
    depth = Math.max(depth, Math.min(1, Math.min(lateral - g.lo, g.hi - lateral) / 3));
  }
  return depth;
}

/**
 * The hazards for one step, before the pods move: which pods are being blasted (pod.vent, read by the
 * engine heat in physics.js), and any rock that lands this step, on whoever is under it. A direct hit
 * wears the pod but never destroys a healthy one.
 */
export function updateHazards(pods, time, dt) {
  for (const pod of pods) pod.vent = inVent(pod, time) ? 1 : 0;
  for (const r of rockfalls) {
    if (rockfallAt(r, time).state !== 'down' || rockfallAt(r, time - dt).state !== 'falling') continue;
    emit('rockfall', { x: r.x, y: r.y, size: r.radius });
    for (const pod of pods) {
      if (pod.state !== 'racing' || pod.ghostTimer > 0 || pod.z > r.height || Math.hypot(pod.x - r.x, pod.y - r.y) > r.radius + 3) continue;
      emit('impact', { pod, x: pod.x, y: pod.y, strength: tuning.rockfallHit, kind: 'rock' });
      hitPod(pod, r.x, r.y, Math.min(tuning.rockfallHit, fullWreckSpeed(pod)), 'Crushed by a falling rock', true);
    }
  }
}
