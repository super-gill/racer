/**
 * Pod build: how a pod's parts change the way it handles. Turns a Pod Workshop spec into a set of
 * multipliers the physics reads every step, plus the workshop's stat bars.
 *
 * The parts themselves (what each one gains and costs) are in parts.js: one part in each of 11
 * slots, plus two small trims. Each part's stats are amounts added to 1 here (the *Damage ones
 * multiply). Measured against the Redline Special, which is built from the stock parts and handles
 * exactly as the tuning panel says (every multiplier 1).
 *
 * Three stats are about heat, so a build can cook itself: heat (how fast the engines make it),
 * redLine (the heat where wear starts, tuning.overstressHeat moved by the parts; see redLineOf) and
 * wear (how fast an engine wears once past it). A heavier pod is also a little tougher in a crash.
 *
 * tuning.buildEffect scales all of it: 0 makes every pod handle the same, 2 doubles the differences.
 * Shared by the browser (solo, workshop) and the Node host (LAN), so it is the same for everyone.
 */
import { tuning, TUNING_DEFAULTS } from './tuning.js';
import { clamp } from './utils.js';
import { FUEL_CAPACITY } from './config.js';
import { specStats, MULTIPLY_STATS } from './parts.js';

/** Every build multiplier, each 1 on the reference pod. */
const KEYS = ['thrust', 'spool', 'fuel', 'mass', 'drag', 'draft', 'washHeat', 'stall', 'airBrake', 'airBrakeRate',
  'grip', 'turn', 'damping', 'toughness', 'cooling', 'reheat', 'reheatFuel', 'reheatHeat', 'tank',
  'engineDamage', 'cockpitDamage', 'heat', 'redLine', 'wear', 'flapOpen', 'flapDrag', 'flapSpeed'];

/**
 * Multipliers at full strength (buildEffect 1). What each one does:
 *   thrust      dry and afterburner push          spool       how fast revs climb
 *   fuel        fuel burn                         mass        weight without fuel (acceleration, turning, shoves)
 *   drag        air drag, sets top speed          draft       drag saved in another pod's slipstream (aero.js)
 *   washHeat    heat from another pod's jet wash  stall       how easily the engines stall in wash and smoke
 *   airBrake    drag from the air brakes          airBrakeRate how fast they open and close
 *   grip        how fast sideways sliding dies    turn        turning force from the thrust split
 *   damping     how quickly a spin settles        toughness   impact speed it survives
 *   cooling     how fast the engines shed heat    reheat / reheatFuel / reheatHeat  the afterburner's push, fuel, heat
 *   tank        fuel tank size                    engineDamage / cockpitDamage  damage taken by a part that is hit
 *   heat        how fast the engines make heat    redLine     1 + how far the red line moves (0.9 = 0.1 lower)
 *   wear        wear past the red line            flapOpen / flapDrag / flapSpeed  open-flap cooling, open-flap drag, flap speed
 */
function rawBuild(spec) {
  const list = specStats(spec);
  const out = {};
  for (const key of KEYS) {
    out[key] = MULTIPLY_STATS.has(key)
      ? list.reduce((m, s) => m * (s[key] ?? 1), 1)
      : 1 + list.reduce((sum, s) => sum + (s[key] ?? 0), 0);
  }
  out.toughness += 0.5 * (out.mass - 1);   // heavier pods take a harder hit
  return out;
}

/** Multipliers scaled by tuning.buildEffect. */
export function podBuild(spec, effect = tuning.buildEffect) {
  const raw = rawBuild(spec);
  const out = {};
  for (const [k, v] of Object.entries(raw)) out[k] = Math.max(k === 'airBrake' ? 0 : 0.05, 1 + effect * (v - 1));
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

/**
 * The heat where a pod's engines start to wear: the tuning panel's red line moved by its parts, so a
 * sprint engine wears from lower down and a Garrison one from higher up.
 */
export const redLineOf = (pod) => clamp(tuning.overstressHeat + buildOf(pod).redLine - 1, 0.5, 0.98);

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
 * in a full tank). Heat: red line (where wear starts; redLineHeat is the heat itself) and durability
 * (how slowly the engines wear past it). topSpeed is in sim units per second.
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
    // On afterburner: how fast it sheds heat against how fast it makes it.
    cooling: b.cooling * T.afterburnerHeatMult / (b.heat * (1 + (T.afterburnerHeatMult - 1) * b.reheatHeat)),
    reheat: b.thrust * b.reheat,
    range: (b.tank / reheatBurn(b)) / (ref.tank / reheatBurn(ref)),
    redLine: (T.overstressHeat + b.redLine - 1) / T.overstressHeat,   // heat where wear starts
    redLineHeat: clamp(T.overstressHeat + b.redLine - 1, 0.5, 0.98),
    durability: 1 / b.wear,                                           // how slowly it wears past the red line
  };
}
