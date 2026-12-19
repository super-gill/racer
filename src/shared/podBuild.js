/**
 * Pod build: how a pod's shape changes the way it handles. Turns a Pod Workshop spec into a set of
 * multipliers the physics reads every step, plus the workshop's stat bars.
 *
 * Measured against the Redline Special, which handles exactly as the tuning panel says (every
 * multiplier 1). Every change is modest and every gain has a cost, so no pod is strictly best:
 *
 * - Engine size (length x body radius squared): more thrust and top speed, but heavier, slower to
 *   spool up and thirstier.
 * - Engine spacing: wider gives the thrust split more leverage, so sharper turns, but less settled
 *   in a straight line (spin damps out more slowly).
 * - Tether length (cockpit distance behind the engines): longer is steadier and slower to turn,
 *   like a long wheelbase; shorter is twitchy and nimble.
 * - Fins: more fin area grips harder and slides less, but adds drag, so a lower top speed.
 * - Weight (engines, cockpit size, fins, struts): slower to accelerate and turn, but tougher in a
 *   crash and wins shoves with lighter pods.
 *
 * tuning.buildEffect scales all of it: 0 makes every pod handle the same, 2 doubles the differences.
 * Shared by the browser (solo, workshop) and the Node host (LAN), so it is the same for everyone.
 */
import { tuning, TUNING_DEFAULTS } from './tuning.js';
import { clamp } from './utils.js';

/** The pod every multiplier is measured against. */
const REF = { engineSize: 5.0 * 0.6 * 0.6, spacing: 1.9, distance: 7.0, finArea: 2, cockpitArea: 3.4 };
const FIN_COUNT = { none: 0, vertical: 2, outboard: 2, both: 4 };
const FIN_SHAPE = { swept: 1, delta: 1.1, square: 1.2 };

/** How far a spec is from the reference on each lever, roughly -1 to 1. 0 everywhere for the Redline Special. */
export function buildFactors(spec) {
  const e = spec?.engine ?? {}, f = spec?.fins ?? {}, c = spec?.cockpit ?? {}, l = spec?.links ?? {};
  const size = (e.length ?? 5) * (e.bodyRadius ?? 0.6) ** 2;
  const finArea = (FIN_COUNT[f.layout] ?? 2) * (f.size ?? 1) * (FIN_SHAPE[f.shape] ?? 1);
  return {
    engine: clamp(Math.log2(size / REF.engineSize), -1.2, 1.2),
    spacing: clamp(((e.spacing ?? REF.spacing) - REF.spacing) / 0.7, -1, 1.3),
    tether: clamp(((c.distance ?? REF.distance) - REF.distance) / 1.5, -1, 1.3),
    fins: clamp((finArea - REF.finArea) / 2, -1, 1.5),
    cockpit: clamp(((c.length ?? 3.4) * (c.width ?? 1) - REF.cockpitArea) / 1.5, -1, 1.5),
    struts: l.tether === 'struts' ? 1 : 0,
  };
}

/** Multipliers at full strength (buildEffect 1). */
function rawBuild(spec) {
  const d = buildFactors(spec);
  const mass = 1 + 0.10 * d.engine + 0.05 * d.cockpit + 0.03 * d.fins + 0.04 * d.struts;
  return {
    thrust: 1 + 0.10 * d.engine,                      // dry and afterburner push
    spool: 1 - 0.10 * d.engine,                       // how fast revs climb
    fuel: 1 + 0.10 * d.engine,                        // fuel burn
    mass,                                             // acceleration, turning, pod-on-pod shoves
    drag: 1 + 0.06 * d.fins,                          // air drag, sets top speed
    grip: 1 + 0.22 * d.fins,                          // how fast sideways sliding dies
    turn: 1 + 0.14 * d.spacing - 0.10 * d.tether,     // turning force from the thrust split
    damping: 1 - 0.10 * d.spacing + 0.12 * d.tether,  // how quickly a spin settles (stability)
    toughness: 1 + 0.8 * (mass - 1) + 0.04 * d.struts, // impact speed it survives
  };
}

/** Multipliers scaled by tuning.buildEffect. */
export function podBuild(spec, effect = tuning.buildEffect) {
  const raw = rawBuild(spec);
  const out = {};
  for (const [k, v] of Object.entries(raw)) out[k] = 1 + effect * (v - 1);
  return out;
}

/** A pod's build multipliers, cached until its spec or the build effect changes. */
export function buildOf(pod) {
  const cache = pod._build;
  if (cache && cache.spec === pod.spec && cache.effect === tuning.buildEffect) return cache.build;
  const build = podBuild(pod.spec);
  pod._build = { spec: pod.spec, effect: tuning.buildEffect, build };
  return build;
}

/** Top speed on dry thrust, sim units per second: both engines' thrust against linear and speed drag. */
export function topSpeed(build, T = TUNING_DEFAULTS) {
  const thrust = 2 * T.engineThrust * build.thrust;
  const a = T.quadDrag * build.drag, b = T.linearDrag * build.drag;
  return a > 0 ? (-b + Math.sqrt(b * b + 4 * a * thrust)) / (2 * a) : thrust / b;
}

/** A pod's top speed as a fraction of the reference pod's. The AI scales its target speeds by it. */
export function speedRatio(pod) {
  const b = buildOf(pod);
  return b.thrust === 1 && b.drag === 1 ? 1 : Math.sqrt(b.thrust / b.drag);
}

/**
 * The workshop's stat bars, each relative to the Redline Special (1 = the same):
 * speed (top speed), acceleration, turning, stability (how fast a spin settles), grip and toughness. topSpeed is in sim units per second.
 */
export function podStats(spec, effect = tuning.buildEffect) {
  const b = podBuild(spec, effect);
  const ref = podBuild(null, effect);
  const top = topSpeed(b), refTop = topSpeed(ref);
  return {
    topSpeed: top,
    speed: top / refTop,
    accel: b.thrust / b.mass,
    turning: (b.thrust * b.turn) / (b.mass * b.damping),   // steady turn rate for a given thrust split
    stability: b.damping,
    grip: b.grip,
    toughness: b.toughness,
  };
}
