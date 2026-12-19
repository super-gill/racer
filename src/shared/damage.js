/**
 * Damage model. Each pod has three parts that wear down: the two engines and the cockpit.
 * Integrity runs from 1 (perfect) to 0 (gone). Damage comes from hard impacts with walls, rocks and
 * other pods, and from running engines past the heat red line. A damaged engine pushes less
 * (see updateEngine in physics.js) and cools more slowly. When any part reaches 0 the pod is
 * destroyed: it slams into the ground and is out of the race.
 *
 * Shared by the browser (solo) and the Node host (LAN), so damage is the same for everyone.
 */
import { tuning } from './tuning.js';
import { clamp } from './utils.js';
import { emit } from './events.js';

export const DAMAGE_PARTS = ['engineL', 'engineR', 'cockpit'];

/** Takes integrity off one part. Destroys the pod if the part is gone. Returns true if it was destroyed. */
export function damagePart(pod, part, amount, cause) {
  if (!(amount > 0) || pod.state !== 'racing' || pod.dnf) return false;
  const c = pod.components[part];
  c.integrity = Math.max(0, c.integrity - amount * tuning.damageScale);
  if (c.integrity > 0) return false;
  destroyPod(pod, cause);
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

/** Damage from an impact at a closing speed. Nothing below impactDamageSpeed, impactDamage at crashSpeed. */
export function impactDamage(closing) {
  const T = tuning;
  const span = Math.max(1, T.crashSpeed - T.impactDamageSpeed);
  return T.impactDamage * Math.max(0, closing - T.impactDamageSpeed) / span;
}

/**
 * A hit. Below crashSpeed it only damages the part it lands on. At or above it the pod wrecks:
 * the part takes a heavy blow and the rest of the pod a lighter one, and if anything gives out
 * the pod is destroyed instead of respawning. Returns false if the pod wrecked or was destroyed.
 */
export function hitPod(pod, x, y, closing, cause, canWreck) {
  if (pod.state !== 'racing') return true;
  const part = partAt(pod, x, y);
  if (!canWreck) return true;                             // no damage on the grid during the countdown
  if (closing <= tuning.crashSpeed) return !damagePart(pod, part, impactDamage(closing), cause);
  const heavy = tuning.wreckDamage + impactDamage(closing);
  const light = tuning.wreckDamage * 0.3;
  for (const p of DAMAGE_PARTS) if (damagePart(pod, p, p === part ? heavy : light, cause)) return false;
  pod.crash();
  return false;
}

/**
 * Engine overstress for one step: wear past the heat red line, and a chunk when it overheats and
 * flames out. overheated: this step pushed the engine to a flameout.
 */
export function overstressEngine(pod, engine, dt, overheated) {
  const T = tuning;
  const part = engine === pod.components.engineL ? 'engineL' : 'engineR';
  const over = clamp((engine.heat - T.overstressHeat) / Math.max(0.01, 1 - T.overstressHeat), 0, 1);
  let wear = T.overstressWear * over * dt;
  if (overheated) wear += T.flameoutDamage;
  if (wear > 0) damagePart(pod, part, wear, 'Engine blew up');
}

/** The pod is destroyed: it hits the ground hard and is out of the race. */
export function destroyPod(pod, cause = 'Destroyed') {
  if (pod.dnf) return;
  pod.dnf = 'Destroyed';
  emit('out', { pod, reason: cause === 'Destroyed' ? 'Destroyed' : `Destroyed: ${cause}` });
  pod.crash();
}
