/**
 * The way out of a tangle. With a part of another pod in amongst yours, a tap on slide catch kicks the two apart,
 * whichever way gets them clear soonest: mostly the one behind drops back out and the one in front is thrown ahead.
 * It costs a burst of engine heat, and takes a few seconds to be ready again. The AI's drivers use the same kick,
 * after a moment to notice.
 */
import { tuning } from './tuning.js';
import { podMass } from './podMass.js';
import { podContact, tangled } from './podShape.js';
import { emit } from './events.js';
import { clamp } from './utils.js';

/**
 * rest: seconds before it can kick again. among: is part of another pod in amongst this one's now, or the other way round.
 * touch: seconds left of having just been pushed by one. caught: seconds it has been both, so stuck and not only tucked
 * in close. held: seconds the button has been down. used: this press of it has already kicked.
 */
export const newKick = () => ({ rest: 0, among: false, touch: 0, caught: 0, held: 0, used: false });

/** The kick looks this many ways round for the way out, and this far along each (units), a step at a time. */
const WAYS = 24, LOOK = 10, STEP = 0.5;
/** Going sideways ends at a wall, or in somebody else: a way out straight along the track has to be this much longer (units) before one square to it is taken. */
const ASIDE_COST = 5;
/** What a unit of pushing through the other pod counts for, in units of way. */
const THROUGH_COST = 6;
/** Two parts rattling against each other touch at least this often (seconds) while the pods are caught. */
const RATTLE = 0.3;
/** Caught for this long (seconds), it shows on the HUD, and a button that was already held down kicks. */
const NOTICED = 0.15;
/** Caught for this long, two pods are eased apart if nobody kicks (physics.js workFree). */
const TOO_LONG = 1.5;

/** Can this pod kick itself free now? */
const canKick = (pod) => tuning.kickSpeed > 0 && pod.kick.among && pod.kick.rest <= 0;

/** Is this pod caught in another, long enough to notice? */
export const isCaught = (pod) => pod.kick.caught > NOTICED;
/** Should the HUD tell the player to kick? */
export const kickHelps = (pod) => canKick(pod) && isCaught(pod);
export const caughtTooLong = (a, b) => Math.min(a.kick.caught, b.kick.caught) > TOO_LONG;

/** Another pod pushed this one. */
export const noteCaught = (pod) => { pod.kick.touch = RATTLE; };

/** An AI driver's tap: it takes a moment (reaction, seconds) to see it is caught, and won't kick an engine into a flameout. */
export function aiKicks(pod, reaction) {
  const { engineL, engineR } = pod.components;
  return canKick(pod) && pod.kick.caught > reaction && Math.max(engineL.heat, engineR.heat) + tuning.kickHeat < 0.98;
}

const free = (pod) => pod.state === 'racing' && pod.ghostTimer <= 0;

/** Every pod's tangles and kicks for one step. Runs after the controls are read (pod.controls) and before the pods touch. */
export function updateTangles(pods, dt) {
  for (const pod of pods) {
    const kick = pod.kick, others = free(pod) ? pods.filter((other) => other !== pod && free(other) && tangled(pod, other)) : [];
    kick.rest = Math.max(0, kick.rest - dt);
    kick.touch = Math.max(0, kick.touch - dt);
    kick.among = others.length > 0;
    kick.caught = kick.among && kick.touch > 0 ? kick.caught + dt : Math.max(0, kick.caught - 4 * dt);
    if (!pod.controls?.slideCatch) { kick.held = 0; kick.used = false; continue; }
    kick.held += dt;
    if (!kick.used && canKick(pod) && (kick.held < NOTICED || isCaught(pod))) kickFree(pod, others);
  }
}

/** Which way pod gets clear of other soonest, touching it least: a direction along the ground. */
function wayOut(pod, other) {
  const { x, y } = pod;
  let best = null, least = Infinity;
  for (let i = 0; i < WAYS; i++) {
    const angle = pod.heading + i / WAYS * 2 * Math.PI, nx = Math.cos(angle), ny = Math.sin(angle);
    let cost = ASIDE_COST * Math.abs(Math.sin(angle - other.heading));
    for (let far = STEP; far <= LOOK && cost < least; far += STEP) {
      pod.x = x + nx * far; pod.y = y + ny * far;
      cost += STEP * (1 + THROUGH_COST * (podContact(pod, other)?.depth ?? 0));
      if (!tangled(pod, other)) break;
    }
    pod.x = x; pod.y = y;
    if (cost < least) { least = cost; best = { nx, ny }; }
  }
  return best;
}

function kickFree(pod, others) {
  for (const other of others) {
    const { nx, ny } = wayOut(pod, other);
    // They part at kickSpeed whatever they were doing, the lighter pod taking more of it.
    const parting = (pod.vx - other.vx) * nx + (pod.vy - other.vy) * ny;
    const kick = Math.max(0, tuning.kickSpeed - parting), m = podMass(pod), o = podMass(other);
    const mine = kick * o / (m + o), theirs = kick - mine;
    pod.vx += nx * mine; pod.vy += ny * mine;
    other.vx -= nx * theirs; other.vy -= ny * theirs;
  }
  for (const p of [pod, ...others]) p.kick.caught = 0;        // a rival that was about to kick as well has no need to now
  for (const engine of [pod.components.engineL, pod.components.engineR]) engine.heat = clamp(engine.heat + tuning.kickHeat, 0, 1);
  pod.kick.rest = tuning.kickRest;
  pod.kick.used = true;
  emit('kick', { pod, other: others[0], x: (pod.x + others[0].x) / 2, y: (pod.y + others[0].y) / 2 });
}
