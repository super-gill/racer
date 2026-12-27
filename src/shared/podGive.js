/**
 * Pods that give. The two engines and the cockpit hang together on cables, so one that is shoved sideways goes
 * sideways on its own first and takes the rest of the pod with it as its cable pulls: a push bends the pod instead of
 * slamming it over as one block. Each part has a sideways offset from its place (pod.give, right is +) on a damped
 * spring. Only another pod pushes the parts (physics.js touch); podShape.js puts their shapes where they are, and
 * the drawing puts the models there.
 */
import { tuning } from './tuning.js';

/**
 * share: how much of the pod's weight the part is. most: how far it can go before the pod has to come along (units).
 * The engines are held to each other by the coupling, and pushed by their own thrust: they go less far, and come back sooner.
 */
const PARTS = {
  engineL: { share: 0.3, most: 0.9, spring: 90, damping: 9 },
  engineR: { share: 0.3, most: 0.9, spring: 90, damping: 9 },
  cockpit: { share: 0.4, most: 2.2, spring: 32, damping: 5 },
};
const NAMES = Object.keys(PARTS);

/** Every part in its place. */
export const newGive = () => ({ engineL: { y: 0, v: 0 }, engineR: { y: 0, v: 0 }, cockpit: { y: 0, v: 0 } });

/** How far this part of the pod is out of its place, to the right. The coupling goes with the engines. */
export function offsetOf(pod, part) {
  const give = pod.give;
  if (!give) return 0;
  return part === 'coupling' ? (give.engineL.y + give.engineR.y) / 2 : give[part].y;
}

/** How far a part can go before it has hold of the whole pod. */
const reach = (part) => PARTS[part].most * tuning.podGive;

/** The furthest any part goes. */
export const mostGive = () => PARTS.cockpit.most * tuning.podGive;

/** Can this part still go that way (1 right, -1 left)? If not, a push on it is a push on the whole pod. */
export const gives = (pod, part, way) => part in PARTS && way * pod.give[part].y < reach(part) - 1e-6;

/** The share of the pod's weight that part is. */
export const shareOf = (part) => PARTS[part].share;

/** Moves a part sideways as far as it goes. Returns what is left, for the whole pod to move. */
export function shift(pod, part, by) {
  const p = pod.give[part], most = reach(part), was = p.y;
  p.y = by > 0 ? Math.max(p.y, Math.min(most, p.y + by)) : Math.min(p.y, Math.max(-most, p.y + by));
  return by - (p.y - was);
}

/** One step: the cables pull the parts back into place, and the pod after them. */
export function stepGive(pod, dt) {
  let pull = 0;
  for (const name of NAMES) {
    const p = pod.give[name], { share, spring, damping } = PARTS[name], most = reach(name);
    if (p.y === 0 && p.v === 0) continue;
    const back = (-spring * p.y - damping * p.v) * dt;
    p.v += back;
    pull -= back * share;
    p.y += p.v * dt;
    if (Math.abs(p.y) > most) {
      // At the end of its cable: the rest of its speed goes into the pod.
      p.y = Math.sign(p.y) * most;
      if (p.v * p.y > 0) { pull += p.v * share; p.v = 0; }
    }
    if (Math.abs(p.y) < 1e-4 && Math.abs(p.v) < 1e-3) p.y = p.v = 0;
  }
  if (pull === 0) return;
  // What the parts gain against the pod, the pod loses, shared by all its weight.
  pod.vx -= Math.sin(pod.heading) * pull; pod.vy += Math.cos(pod.heading) * pull;
}
