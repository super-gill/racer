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
import { FUEL_CAPACITY, SPEED_DISPLAY } from './config.js';
import { shapeStats } from './shapes.js';
import { specStats, startCondition, MULTIPLY_STATS, STAT_WORDS, wallKmh } from './parts.js';

/** Every build multiplier, each 1 on the reference pod. */
const KEYS = ['thrust', 'spool', 'fuel', 'mass', 'drag', 'wall', 'draft', 'washHeat', 'stall', 'airBrake', 'airBrakeRate',
  'grip', 'turn', 'damping', 'toughness', 'cooling', 'reheat', 'reheatFuel', 'reheatHeat', 'tank',
  'engineDamage', 'cockpitDamage', 'heat', 'redLine', 'wear', 'flapTop', 'flapOpen', 'flapDrag', 'flapSpeed',
  'reheatCooling', 'reheatWear',
  'ram', 'limp', 'relight', 'rough', 'wake', 'light', 'reverse', 'turnDrag', 'air', 'shove', 'dropDrag', 'water', 'waterPush'];

/**
 * Multipliers at full strength (buildEffect 1). What each one does:
 *   thrust      dry and afterburner push          spool       how fast revs climb
 *   fuel        fuel burn                         mass        weight without fuel (acceleration, turning, shoves)
 *   drag        air drag, sets top speed          draft       drag saved in another pod's slipstream (aero.js)
 *   wall        the speed where the pod meets its wall of air (wallDrag below): what sets the league it is good for
 *   washHeat    heat from another pod's jet wash  stall       how easily the engines stall in wash and smoke
 *   airBrake    drag from the air brakes          airBrakeRate how fast they open and close
 *   grip        how fast sideways sliding dies    turn        turning force from the thrust split
 *   damping     how quickly a spin settles        toughness   impact speed it survives
 *   cooling     how fast the engines shed heat    reheat / reheatFuel / reheatHeat  the afterburner's push, fuel, heat
 *   tank        fuel tank size                    engineDamage / cockpitDamage  damage taken by a part that is hit
 *   heat        how fast the engines make heat    redLine     1 + how far the red line moves (0.9 = 0.1 lower)
 *   wear        wear past the red line            flapOpen / flapDrag / flapSpeed  the cooler's vents: cooling and drag open, speed
 *   flapTop     1 + how far the cooler's working heat moves    reheatCooling / reheatWear  1 + extra cooling, engine wear on reheat (flaps.js)
 *   ram         push at top speed, given back from a standstill (ramPush)
 *   limp        push lost to engine damage        relight     how long a flameout lasts
 *   rough       what rough ground and stones do   wake        heat of the jet wash it leaves behind
 *   light       how fast the afterburner lights   reverse     the reversers' push
 *   turnDrag    speed scrubbed off by turning     air         grip in the air, and how softly a crooked landing hits
 *   shove       weight thrown about in a bump     dropDrag    drag from drop tanks until half the fuel is gone
 *   water       1 + seconds of water injection    waterPush   1 + the extra push while it flows (water.js)
 */
function rawBuild(spec) {
  const list = [...specStats(spec), shapeStats(spec)];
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

/** The reference pod's multipliers. @type {Map<number, any>} */
const references = new Map();
function referenceBuild(effect = 1) {
  if (!references.has(effect)) { if (references.size > 20) references.clear(); references.set(effect, podBuild(null, effect)); }
  return references.get(effect);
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

/**
 * How much fuel a pod's tank holds when full (fuel units). pod.tankScale: on a long race everyone gets
 * extra tanks strapped on, in proportion to their own (fuelLoad above 1 in tracks.js, set in pod.js).
 */
export const fuelCapacity = (pod) => FUEL_CAPACITY * buildOf(pod).tank * (pod.tankScale ?? 1);

/**
 * How much each stat (podStats) is worth in race pace. Fitted to 329 pods, mixed builds and worn ones, raced
 * alone by the Hard AI on fourteen tracks, and checked on 157 more: a pod's average race time comes out right
 * to about 0.5%, or 1% if it is badly and unevenly worn.
 */
const RATING_WEIGHTS = { speed: 0.65, accel: 0.05, turning: 0.03, grip: 0.03, response: 0.05, reheat: 0.06, range: 0.07, redLine: 0.06 };
/**
 * The same for the build multipliers that change race pace but aren't in the stats: 76 more pods, with the
 * parts added in 0.46.0. What only matters on some ground or beside other pods (rough, air, draft, shove
 * and so on) isn't rated.
 */
const RATING_EXTRAS = { ram: 0.03, turnDrag: -0.008 };
/**
 * What weight costs a road machine with all its trim in, on top of the accel stat: [mass, worth], for every stock frame's
 * weight past it. A little weight is hardly felt, but a lot of it runs wide in every corner. Fitted to a stock frame with up to
 * half its own weight added, raced on eight tracks. It starts above anything built to race, so their ratings don't move.
 */
const RATING_HEAVY = [1.19, 0.125];
/**
 * Water injection (water.js), by seconds times push to the power 1.5 (a short, hard shot gains more than the
 * same push spread out). Set by what the kits gain the Hard AI on the sprints, about 2%, although they gain
 * next to nothing on a circuit: sprints are where they get fitted, so there they must not be a way round an
 * entry limit.
 */
const RATING_WATER = 0.0185;
/**
 * What the wall of air costs (wallDrag below), as a share of the top speed it takes: [push, weight], once on dry thrust and
 * once with the afterburner's help, as a race has some of both. Fitted to 99 machines of every shape, raced on eight
 * tracks: a rating comes out within about 7 points, or 1% of pace.
 */
const RATING_WALL = [[1, 0.49], [1.3, 0.105]];
/** What worn engines cost on top of their stats: they start a race already damaged, which takes thrust (physics.js). */
const RATING_ENGINE_WEAR = 0.22;
/** Rating points for each 1% of pace, times 100. */
const RATING_SCALE = 800;
/** The rating of the Redline Special on new stock parts. */
export const STOCK_RATING = 500;

/** One number for how quick a pod is, parts and wear included: STOCK_RATING for new stock parts, higher is quicker. */
export function podRating(spec) {
  const b = podBuild(spec, 1), stock = referenceBuild();
  const st = { ...podStats(spec, 1), speed: warmTopSpeed({ ...b, wall: Infinity }) / topSpeed({ ...stock, wall: Infinity }) };
  const pace = Object.entries(RATING_WEIGHTS).reduce((sum, [k, w]) => sum + w * Math.log(st[k]), 0)
    + Object.entries(RATING_EXTRAS).reduce((sum, [k, w]) => sum + w * Math.log(b[k]), 0)
    + RATING_WALL.reduce((sum, [push, w]) => sum + w * Math.log(wallLeaves(b, push) / wallLeaves(stock, push)), 0)
    - RATING_HEAVY[1] * Math.max(0, b.mass - RATING_HEAVY[0])
    + RATING_WATER * Math.max(0, b.water - 1) * Math.max(0, b.waterPush - 1) ** 1.5;
  return Math.max(1, Math.round(STOCK_RATING + RATING_SCALE * (pace - RATING_ENGINE_WEAR * b.limp * (1 - startCondition(spec).engine))));
}

/** A pod's rating with every part as new: what entry limits go by (entry.js), so a repair never puts a pod over one. */
export const ratingAsNew = (spec) => podRating({ ...spec, cond: {} });

/** The speed (units/s) at which ram is at its full: the stock pod's top speed on dry thrust. */
export const RAM_SPEED = 95;
/** Where ram makes no difference, as a share of RAM_SPEED: about the speed of a quick bend, so neither kind is a free gain. */
const RAM_EVEN = 0.72;
/** Push multiplier from ram at a speed: build.ram flat out, as much the other way in a slow corner or slower. */
export const ramPush = (build, speed) => 1 + (build.ram - 1) * clamp((speed / RAM_SPEED - RAM_EVEN) / (1 - RAM_EVEN), -1, 1);

/** Rough ground is never quite nothing, whatever a pod has under it. */
const ROUGH_MIN = 0.3;
/** How much of the rough a pod feels: 1 all of it. */
export const roughFelt = (build) => Math.max(ROUGH_MIN, build.rough);

/** Are a pod's drop tanks (if it has them) still on? They fall away at half fuel; a pit crew fits new ones. */
export const tanksOn = (pod) => pod.fuel > fuelCapacity(pod) / 2;

/**
 * The wall of air: every pod has a speed where being big starts to tell (its hull's, build.wall), and past it drag climbs
 * steeply, on top of linearDrag and quadDrag. Under it, nothing. So a big rig and a sleek one with modest engines are close,
 * but the more push both get, the more of the big one's goes on air, fuel and all. That is how a hull goes out of date:
 * the walls are a league apart, comfortable in one, a stretch in the next and outclassed in the one after.
 */
export const wallDrag = (build, speed, T = tuning) => T.wallDrag * Math.max(0, speed - T.wallSpeed * build.wall) ** 2;

/** Top speed on dry thrust, sim units per second: both engines' thrust against linear and speed drag, and the wall of air. */
export function topSpeed(build, T = TUNING_DEFAULTS) {
  const push = 2 * T.engineThrust * build.thrust * build.ram / build.drag;
  const plain = T.quadDrag > 0 ? (-T.linearDrag + Math.sqrt(T.linearDrag ** 2 + 4 * T.quadDrag * push)) / (2 * T.quadDrag) : push / T.linearDrag;
  if (!(wallDrag(build, plain, T) > 0)) return plain;
  // Into the wall of air: the speed where push and drag meet is somewhere between the two.
  let slow = 0, fast = plain;
  for (let i = 0; i < 24; i++) {
    const v = (slow + fast) / 2;
    if (v * (T.linearDrag + T.quadDrag * v + wallDrag(build, v, T)) < push) slow = v; else fast = v;
  }
  return slow;
}

/** The share of its top speed the wall of air leaves a pod with this much of its dry push. */
function wallLeaves(build, push) {
  const pushed = { ...build, thrust: build.thrust * push };
  return warmTopSpeed(pushed) / warmTopSpeed({ ...pushed, wall: Infinity });
}

/** The heat a build's engines cruise at: its cooler's working heat, kept under the red line, less the thermostat's margin (flaps.js). */
const cruiseHeat = (b, T) => Math.min(T.flapTopHeat + b.flapTop - 1, T.overstressHeat + b.redLine - 1 - 0.05) - T.flapAutoMargin;

/** Top speed on dry thrust with the engines warm. Hotter engines push harder, so the cooler's working heat counts. The reference pod's is its topSpeed. */
function warmTopSpeed(build, T = TUNING_DEFAULTS) {
  const warm = (x) => 1 + T.heatPowerBonus * cruiseHeat(x, T);
  return topSpeed({ ...build, thrust: build.thrust * warm(build) / warm(referenceBuild()) }, T);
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
  const ref = referenceBuild(effect);
  const T = TUNING_DEFAULTS;
  const top = warmTopSpeed(b), refTop = topSpeed(ref);
  // Cooling with the vents wide open and the afterburner lit, reheat mode included.
  const vents = (x) => 1 + (T.flapCoolOpen - 1) * x.flapOpen + (x.reheatCooling - 1);
  const loaded = (x) => x.mass + T.fuelWeight * x.tank;            // weight with a full tank
  const mass = loaded(b) / loaded(ref);
  const reheatBurn = (x) => x.fuel * (T.fuelBurnIdle + T.fuelBurnDry + T.fuelBurnAfterburner * x.reheatFuel);
  return {
    topSpeed: top,
    speed: top / refTop,
    accel: b.thrust * ramPush(b, RAM_SPEED / 4) / mass,             // at the speed of a slow corner
    turning: (b.thrust * b.turn) / (mass * b.damping),     // steady turn rate for a given thrust split
    stability: b.damping,
    grip: b.grip,
    toughness: b.toughness,
    armour: 2 / (b.engineDamage + b.cockpitDamage),
    response: b.spool,
    // On afterburner: how fast it sheds heat against how fast it makes it.
    cooling: b.cooling * (vents(b) / vents(ref)) * T.afterburnerHeatMult / (b.heat * (1 + (T.afterburnerHeatMult - 1) * b.reheatHeat)),
    reheat: b.thrust * b.reheat,
    range: (b.tank / reheatBurn(b)) / (ref.tank / reheatBurn(ref)),
    redLine: (T.overstressHeat + b.redLine - 1) / T.overstressHeat,   // heat where wear starts
    redLineHeat: clamp(T.overstressHeat + b.redLine - 1, 0.5, 0.98),
    durability: 1 / b.wear,                                           // how slowly it wears past the red line
  };
}

/** The stat bars, in groups: [title, [[podStats key, label], ...]]. More is better in every one.
 * @type {[title: string, bars: string[][]][]} */
export const STAT_GROUPS = [
  ['Handling', [['speed', 'Top speed'], ['accel', 'Acceleration'], ['turning', 'Turning'],
    ['stability', 'Stability'], ['grip', 'Grip'], ['toughness', 'Toughness'], ['armour', 'Armour']]],
  ['Engines and fuel', [['response', 'Spool-up'], ['cooling', 'Cooling'], ['reheat', 'Reheat push'],
    ['range', 'Reheat fuel']]],
  ['Heat', [['redLine', 'Red line'], ['durability', 'Hard wearing']]],
];
/** A full half-bar is this much better or worse than the reference pod. */
export const STAT_RANGE = 0.3;

/** Build multipliers the bars don't show, listed in words when a change of part moves them. */
const EXTRA_STATS = ['wall', 'fuel', 'stall', 'washHeat', 'draft', 'airBrake', 'airBrakeRate', 'flapTop', 'flapDrag', 'flapSpeed', 'reheatCooling', 'reheatWear',
  'limp', 'relight', 'rough', 'wake', 'light', 'reverse', 'turnDrag', 'air', 'shove', 'dropDrag', 'water', 'waterPush'];

/** The cooler's working heat in percent, from its build stat. */
const workingHeat = (flapTop) => Math.round((TUNING_DEFAULTS.flapTopHeat + flapTop - 1) * 100);

/** What a lap time is made of, so these lead the list however small the change. */
const PACE_STATS = ['speed', 'accel', 'turning'];

/** Top speed as the HUD shows it, km/h. */
export const topSpeedKmh = (stats) => Math.round(stats.topSpeed * SPEED_DISPLAY);

/**
 * What changes on the whole pod between two builds, e.g. before and after fitting a part. Returns
 * { better: [...], worse: [...] }, pace first (top speed, acceleration, turning), then the biggest changes,
 * each { key, label, change, text }. change is a signed fraction of what the pod has now (for the extras, of
 * the reference pod). text is ready to show, with real units where there are any
 * ('+18 km/h top speed', '-4% cooling'). Changes too small to notice (under half a percent) are left out.
 */
export function compareBuilds(before, after) {
  const a = podStats(before, 1), b = podStats(after, 1);
  const rows = [];
  const signed = (v) => `${v > 0 ? '+' : ''}${v}`;
  for (const [, bars] of STAT_GROUPS) for (const [key, label] of bars) {
    const change = b[key] / a[key] - 1;
    if (Math.abs(change) < 0.005) continue;
    const text = key === 'speed' ? `${signed(topSpeedKmh(b) - topSpeedKmh(a))} km/h top speed`
      : key === 'redLine' ? `red line ${Math.round(a.redLineHeat * 100)}% to ${Math.round(b.redLineHeat * 100)}%`
        : `${signed(Math.round(change * 100))}% ${{ range: 'reheat time', durability: 'life past the red line' }[key] ?? label.toLowerCase()}`;
    rows.push({ key, label, change, text, good: change > 0 });
  }
  const x = podBuild(before, 1), y = podBuild(after, 1);
  for (const key of EXTRA_STATS) {
    const change = y[key] - x[key];                     // amounts of the stock pod's: air brakes can be 0
    if (Math.abs(change) < 0.005) continue;
    const [words, good] = STAT_WORDS[key];
    rows.push({ key, label: words, change, text: key === 'airBrake' && y[key] <= 0 ? 'no air brakes' : key === 'wall' ? `${words} from ${wallKmh(x[key])} to ${wallKmh(y[key])} km/h` : key === 'flapTop' ? `runs at ${workingHeat(x[key])}% to ${workingHeat(y[key])}% heat` : key === 'water' ? `${signed(Math.round(change * 10) / 10)} ${words}` : `${signed(Math.round(change * 100))}% ${words}`, good: change * good > 0 });
  }
  const rank = (r) => { const k = PACE_STATS.indexOf(r.key); return k < 0 ? PACE_STATS.length : k; };
  rows.sort((p, q) => rank(p) - rank(q) || Math.abs(q.change) - Math.abs(p.change));
  const pick = (good) => rows.filter((r) => r.good === good).map(({ good: _, ...r }) => r);
  return { better: pick(true), worse: pick(false), rating: [podRating(before), podRating(after)] };
}
