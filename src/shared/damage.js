/**
 * Damage model. Each pod has three parts that wear down on their own: the two engines and the cockpit.
 * Integrity runs from 1 (perfect) to 0 (gone). Damage comes from hard impacts with walls, rocks and
 * other pods, and from running engines past the heat red line (each pod's own, set by its parts).
 *
 * - A worn engine cools more slowly. Dry thrust drops on both engines together, set by the worse one,
 *   so damage never pulls the pod sideways (see updateEngine in physics.js). The afterburner isn't
 *   affected, so a damaged pod leans on it more.
 * - A crash ends the race: an impact above the wreck speed destroys the pod. Wear lowers the wreck
 *   speed, so scraping walls and trading paint makes the next big hit fatal.
 * - In a career the damage outlasts the race (career.js): a pod with worn parts starts below 1.
 * - A part worn to 0 destroys the pod too. A destroyed pod slams into the ground and is out.
 *
 * Shared by the browser (solo) and the Node host (LAN), so damage is the same for everyone.
 */
import { tuning } from './tuning.js';
import { clamp } from './utils.js';
import { emit } from './events.js';
import { buildOf, redLineOf } from './podBuild.js';

export const DAMAGE_PARTS = ['engineL', 'engineR', 'cockpit'];

/** Takes integrity off one part. Destroys the pod if the part is gone. Returns true if it was destroyed. */
export function damagePart(pod, part, amount, cause) {
  if (!(amount > 0) || pod.state !== 'racing' || pod.dnf) return false;
  const c = pod.components[part];
  c.integrity = Math.max(0, c.integrity - amount * tuning.damageScale);
  if (c.integrity > 0) return false;
  destroyPod(pod, cause, part);
  return true;
}

/** Which part a hit at world point (x, y) lands on: the engine on that side, or the cockpit behind. */
export function partAt(pod, x, y) {
  const fx = Math.cos(pod.heading), fy = Math.sin(pod.heading);
  const dx = x - pod.x, dy = y - pod.y;
  const forward = dx * fx + dy * fy;
  if (forward < -1.5) return 'cockpit';
  const right = dx * -fy + dy * fx;       // positive is the pod's right
  return right >= 0 ? 'engineR' : 'engineL';
}

/** The pod's overall condition: its most worn part, 0 to 1. */
export const podCondition = (pod) => Math.min(...DAMAGE_PARTS.map((p) => pod.components[p].integrity));

/**
 * Impact speed that destroys the pod: the full wreck speed when perfect, down to damagedWreckSpeed of it at 0.
 * Heavier, strut-built and armoured pods take a harder hit (toughness, podBuild.js).
 */
export const fullWreckSpeed = (pod) => tuning.crashSpeed * buildOf(pod).toughness;

export function wreckSpeed(pod) {
  const T = tuning;
  return fullWreckSpeed(pod) * (T.damagedWreckSpeed + (1 - T.damagedWreckSpeed) * podCondition(pod));
}

/** Damage from an impact at a closing speed. Nothing below impactDamageSpeed, impactDamage at crashSpeed. */
export function impactDamage(closing) {
  const T = tuning;
  const span = Math.max(1, T.crashSpeed - T.impactDamageSpeed);
  return T.impactDamage * Math.max(0, closing - T.impactDamageSpeed) / span;
}

/**
 * A hit. Up to the pod's wreck speed it damages the part it lands on. Above it the pod crashes,
 * and a crash ends the race. Returns false if the pod was destroyed.
 * A pod coasting on a dry tank just bounces off lighter hits, but a crash still destroys it.
 */
export function hitPod(pod, x, y, closing, cause, canWreck) {
  if (pod.state === 'dead' && !pod.finished && closing > wreckSpeed(pod)) { pod.crash(); return false; }
  if (pod.state !== 'racing') return true;
  if (!canWreck) return true;                             // no damage on the grid during the countdown
  const part = partAt(pod, x, y), build = buildOf(pod);
  if (closing > wreckSpeed(pod)) { destroyPod(pod, cause, part); return false; }
  // A debris screen shields the engines, cockpit armour the cockpit (podBuild.js).
  const guard = part === 'cockpit' ? build.cockpitDamage : build.engineDamage;
  return !damagePart(pod, part, impactDamage(closing) * guard, cause);
}

/**
 * Engine overstress for one step: wear past the heat red line, and a chunk when it overheats and
 * flames out. overheated: this step pushed the engine to a flameout. extra: other wear per second.
 */
export function overstressEngine(pod, engine, dt, overheated, extra = 0) {
  const T = tuning;
  const part = engine === pod.components.engineL ? 'engineL' : 'engineR';
  // Each pod's red line and wear rate come from its engine parts (podBuild.js, parts.js).
  const redLine = redLineOf(pod);
  const over = clamp((engine.heat - redLine) / Math.max(0.01, 1 - redLine), 0, 1);
  let wear = (T.overstressWear * over + extra) * buildOf(pod).wear * dt;
  if (overheated) wear += T.flameoutDamage;
  if (wear > 0) damagePart(pod, part, wear, 'Engine blew up');
}

/** The pod is destroyed: it hits the ground hard and is out of the race. part: what took the final blow (career.js scraps parts there). */
export function destroyPod(pod, cause = 'Destroyed', part = null) {
  if (pod.dnf) return;
  if (pod.training) {                       // the flying lesson, or qualifying: put back on the track, mended (Pod.respawn)
    for (const k of DAMAGE_PARTS) pod.components[k].integrity = 1;
    pod.crash();
    return;
  }
  pod.dnf = 'Destroyed';
  emit('out', { pod, reason: cause === 'Destroyed' ? 'Destroyed' : `Destroyed: ${cause}`, part });
  pod.crash();
}
