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
 * - Intake type: a shock cone packs in more air for a little more push, but its centre body makes
 *   the engine slower to spool up. A debris screen shields the engine from hits (less engine damage),
 *   but chokes the airflow: a little less push and a little less cooling.
 * - Intake size (against the engine body): a bigger mouth cools better, but drags more, and swallows
 *   more hot jet wash behind another pod (aero.js).
 * - Nozzle: an afterburner nozzle gets the full reheat. A plain nozzle gets a weaker afterburner,
 *   but it burns less fuel and heat while lit, and is lighter. A longer nozzle adds reheat push and weight.
 * - Engine coupling: a bar keeps the engines in step, so the pod settles quicker, but adds weight;
 *   none is lighter but looser.
 * - Cockpit armour: heavier plating survives harder crashes and the cockpit takes less damage,
 *   at the cost of weight. Light armour is the reverse.
 * - Fuel tank: a long-range tank holds more fuel (more afterburner), but it and the fuel in it are
 *   heavier at the start. A small tank is light but leaves little to spare.
 *
 * - Aero (aero.js): bigger engines punch a bigger hole in the air, so a little more drag. A shock
 *   cone is touchy about the air it gets and stalls more easily in another pod's wash; a debris
 *   screen evens the airflow out and stalls less. Every pod gets the same slipstream and air brakes
 *   for now (draft, airBrake = 1): they are here so parts can change them.
 *
 * tuning.buildEffect scales all of it: 0 makes every pod handle the same, 2 doubles the differences.
 * Shared by the browser (solo, workshop) and the Node host (LAN), so it is the same for everyone.
 */
import { tuning, TUNING_DEFAULTS } from './tuning.js';
import { clamp } from './utils.js';
import { FUEL_CAPACITY } from './config.js';

/** The pod every multiplier is measured against. */
const REF = { engineSize: 5.0 * 0.6 * 0.6, spacing: 1.9, distance: 7.0, finArea: 2, cockpitArea: 3.4 };
const FIN_COUNT = { none: 0, vertical: 2, outboard: 2, both: 4 };
const FIN_SHAPE = { swept: 1, delta: 1.1, square: 1.2 };

/** Per-part effects at full strength. Each entry adds to (or, for the *Damage ones, multiplies) the multipliers below. */
const INTAKES = {
  open: {},
  'shock cone': { thrust: 0.04, spool: -0.12, stall: 0.3 },
  screen: { thrust: -0.03, cooling: -0.08, engineDamage: 0.65, stall: -0.2 },
};
const NOZZLES = {
  afterburner: {},
  plain: { reheat: -0.25, reheatFuel: -0.3, reheatHeat: -0.2, mass: -0.02 },
};
const COUPLINGS = {
  cable: {},
  bar: { damping: 0.06, mass: 0.02 },
  none: { damping: -0.06, mass: -0.02 },
};
const ARMOUR = {
  light: { toughness: -0.08, cockpitDamage: 1.3, mass: -0.04 },
  standard: {},
  heavy: { toughness: 0.1, cockpitDamage: 0.7, mass: 0.06 },
};
/** Fuel tanks: how much they hold (fuel units, standard = FUEL_CAPACITY) and their own weight. */
const TANKS = {
  small: { tank: -0.15, mass: -0.02 },
  standard: {},
  'long range': { tank: 0.2, mass: 0.03 },
};
const PART_CHOICES = { intake: INTAKES, nozzle: NOZZLES, coupling: COUPLINGS, armour: ARMOUR, tank: TANKS };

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
    intakeSize: clamp(((e.intakeRadius ?? 0.72) / (e.bodyRadius ?? 0.6) - 1.2) / 0.3, -1, 1.2),
    nozzleLength: clamp(((e.nozzleLength ?? 1) - 1) / 0.4, -1, 1.5),
  };
}

/** The part choices a spec makes (intake, nozzle, coupling, armour, tank), each looked up in its table. */
function partEffects(spec) {
  const pick = { intake: spec?.engine?.intake, nozzle: spec?.engine?.nozzle, coupling: spec?.links?.coupling,
    armour: spec?.cockpit?.armour, tank: spec?.cockpit?.tank };
  return Object.entries(PART_CHOICES).map(([part, table]) => table[pick[part]] ?? {});
}

/** Multipliers at full strength (buildEffect 1). */
function rawBuild(spec) {
  const d = buildFactors(spec);
  const parts = partEffects(spec);
  const add = (key) => parts.reduce((sum, p) => sum + (p[key] ?? 0), 0);
  const times = (key) => parts.reduce((m, p) => m * (p[key] ?? 1), 1);
  const mass = 1 + 0.10 * d.engine + 0.05 * d.cockpit + 0.03 * d.fins + 0.04 * d.struts
    + 0.02 * d.nozzleLength + add('mass');
  return {
    thrust: 1 + 0.10 * d.engine + add('thrust'),      // dry and afterburner push
    spool: 1 - 0.10 * d.engine + add('spool'),        // how fast revs climb
    fuel: 1 + 0.10 * d.engine,                        // fuel burn
    mass,                                             // acceleration, turning, pod-on-pod shoves (without fuel)
    drag: 1 + 0.06 * d.fins + 0.03 * d.intakeSize + 0.04 * d.engine + add('drag'),  // air drag, sets top speed
    draft: 1 + add('draft'),                          // how much drag the slipstream behind another pod saves (aero.js)
    washHeat: 1 + 0.1 * d.intakeSize + add('washHeat'), // heat picked up from another pod's hot jet wash
    stall: 1 + add('stall'),                          // how easily the engines stall in wash and smoke
    airBrake: 1 + add('airBrake'),                    // drag from the air brakes
    grip: 1 + 0.22 * d.fins,                          // how fast sideways sliding dies
    turn: 1 + 0.14 * d.spacing - 0.10 * d.tether,     // turning force from the thrust split
    damping: 1 - 0.10 * d.spacing + 0.12 * d.tether + add('damping'),  // how quickly a spin settles (stability)
    toughness: 1 + 0.8 * (mass - 1 - add('mass')) + 0.04 * d.struts + add('toughness'), // impact speed it survives
    cooling: 1 + 0.12 * d.intakeSize + add('cooling'), // how fast the engines shed heat
    reheat: 1 + 0.10 * d.nozzleLength + add('reheat'), // extra push from the afterburner
    reheatFuel: 1 + add('reheatFuel'),                // fuel burnt by the afterburner
    reheatHeat: 1 + add('reheatHeat'),                // heat from the afterburner
    tank: 1 + add('tank'),                            // fuel tank size
    engineDamage: times('engineDamage'),              // damage taken by an engine that is hit
    cockpitDamage: times('cockpitDamage'),            // damage taken by the cockpit when it is hit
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

/** How much fuel a pod's tank holds when full (fuel units). */
export const fuelCapacity = (pod) => FUEL_CAPACITY * buildOf(pod).tank;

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
 * The workshop's stat bars, each relative to the Redline Special (1 = the same). Handling: speed (top
 * speed), acceleration and turning (both with a full tank on board), stability (how fast a spin
 * settles), grip, toughness (crash speed it survives) and armour (how little damage its parts take).
 * Engines: response (spool-up), cooling, reheat (afterburner push) and range (seconds of afterburner
 * in a full tank). topSpeed is in sim units per second.
 */
export function podStats(spec, effect = tuning.buildEffect) {
  const b = podBuild(spec, effect);
  const ref = podBuild(null, effect);
  const top = topSpeed(b), refTop = topSpeed(ref);
  const T = TUNING_DEFAULTS;
  const loaded = (x) => x.mass + T.fuelWeight * x.tank;            // weight with a full tank
  const mass = loaded(b) / loaded(ref);
  const reheatBurn = (x) => x.fuel * (T.fuelBurnIdle + T.fuelBurnDry + T.fuelBurnAfterburner * x.reheatFuel);
  return {
    topSpeed: top,
    speed: top / refTop,
    accel: b.thrust / mass,
    turning: (b.thrust * b.turn) / (mass * b.damping),     // steady turn rate for a given thrust split
    stability: b.damping,
    grip: b.grip,
    toughness: b.toughness,
    armour: 2 / (b.engineDamage + b.cockpitDamage),
    response: b.spool,
    cooling: b.cooling * T.afterburnerHeatMult / (1 + (T.afterburnerHeatMult - 1) * b.reheatHeat),   // on afterburner
    reheat: b.thrust * b.reheat,
    range: (b.tank / reheatBurn(b)) / (ref.tank / reheatBurn(ref)),
  };
}
