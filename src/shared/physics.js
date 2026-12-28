/**
 * Physics. Flat 2D: each engine pushes along the pod's heading, the thrust difference between
 * the engines turns the pod, and sideways sliding is bled off by grip. The hover is visual only;
 * the one real height is a jump: a ramp throws the pod into the air, where it has little grip,
 * clears low rocks and other pods, and lands again under gravity (updateHeight).
 * Includes the jet engine model (spool, reverser, afterburner, heat, fuel) and all collisions.
 */
import { podContact } from './podShape.js';
import { rideOver } from './rideOver.js';
import { podMass } from './podMass.js';
import { caughtTooLong, noteCaught } from './tangle.js';
import { gives, shareOf, shift } from './podGive.js';
import { COLLISION_CIRCLES, FIXED_DT, DRY_CRUISE_POWER, IDLE_SPOOL } from './config.js';
import { routes, locate, nearestOnRoute, insideRoute, routesNear, onCrossingRoad, obstacles, ramps, trackInfo, heatAt, raceLaps, raceFraction, wallAt, roughness, pitLane, faultUnder, rockfalls } from './track.js';
import { tuning } from './tuning.js';
import { clamp, damp, randRange, wrapAngle } from './utils.js';
import { emit } from './events.js';
import { hitPod, overstressEngine, fullWreckSpeed, damagePart } from './damage.js';
import { buildOf, ramPush, roughFelt, tanksOn, thickAirDrag } from './podBuild.js';
import { updateFlaps, flapCooling, flapDrag, heatPush, reheatWear } from './flaps.js';
import { updateWater, waterPush, waterCooling } from './water.js';
import { burnFuel, crossfeed } from './fuelTanks.js';
import { fuelMapEffect } from './fuelMap.js';
import { washHeat, stallThrust, draftDrag, airBrakeDrag, updateAirBrakes, slideCatchTurn } from './aero.js';
import { limiterOn } from './pits.js';
import { gardenDepth, rockfallAt } from './hazards.js';

export const engineRunning = (pod, engine) => pod.fuel > 0 && engine.flameout <= 0 && !pod.dnf;

/**
 * The afterburners. boost lights both together, so it adds the same thrust to each engine and never adds
 * turning force: steering comes from the dry thrust only. A controller can light one engine's alone
 * (boostL, boostR), and that does turn the pod (burnerPull).
 * They light when the leading lever is at full with its engine at top revs, both engines are running and
 * neither reverser is deployed.
 */
export function updateAfterburner(pod, controls, dt) {
  const T = tuning;
  const { engineL, engineR } = pod.components;
  const lead = controls.left >= controls.right ? engineL : engineR;
  const canLight = Math.max(controls.left, controls.right) >= 0.98 && lead.spool >= 0.95
    && engineRunning(pod, engineL) && engineRunning(pod, engineR)
    && engineL.reverser === 0 && engineR.reverser === 0
    && !limiterOn(pod);                       // a gate penalty or the pit lane speed limit holds it off
  const burn = (engine, wanted) => {
    engine.afterburner = canLight && wanted ? Math.min(1, engine.afterburner + dt * buildOf(pod).light / T.afterburnerLightTime)
      : Math.max(0, engine.afterburner - dt * 6);
  };
  burn(engineL, controls.boost || controls.boostL);
  burn(engineR, controls.boost || controls.boostR);
}

/**
 * How much of the thrust difference between the engines is one afterburner lit and not the other's (left ahead is
 * positive, in dry thrusts). All of it would swing the pod harder than full steering, which is why boost was
 * shared in the first place: only part (tuning.boostTurn) turns the pod, the rest just pushes.
 */
const burnerPull = (pod) => {
  const { engineL, engineR } = pod.components, build = buildOf(pod);
  return (engineL.afterburner - engineR.afterburner) * (tuning.afterburnerThrust - 1) * build.reheat * ramPush(build, pod.speed);
};

/** The part of the engines' thrust difference that turns the pod, in dry thrusts. */
export const turningPull = (pod) => pod.components.engineL.thrust - pod.components.engineR.thrust - (1 - tuning.boostTurn) * burnerPull(pod);

/** The spin (rad/s, right is positive) one afterburner on its own is turning the pod towards. 0 with both lit or neither. */
export function burnerSpin(pod) {
  const build = buildOf(pod);
  return tuning.boostTurn * burnerPull(pod) * build.thrust * tuning.turnGain * build.turn / (podMass(pod) * tuning.angularDamping * build.damping);
}

/** Jet thrust climbs steeply with revs: the push an engine settles at with its lever this far forward (0 to 1), as a share of full. */
export const pushAt = (/** @type {number} */ lever) => lever ** 1.5;
/** And the other way round: where the lever has to be for that much push. */
export const leverFor = (/** @type {number} */ push) => Math.max(0, push) ** (1 / 1.5);

/**
 * One jet engine for one physics step: reverser, revs, heat, fuel, thrust.
 * lever: -1 (full reverse) to 1 (full forward). Below zero the reverser deploys.
 * The afterburner level is set beforehand by updateAfterburner.
 * Returns thrust in force units, negative when reversing.
 */
export function updateEngine(pod, engine, lever, dt) {
  const T = tuning;
  const build = buildOf(pod);
  const map = fuelMapEffect(pod.fuelMap);   // lean / normal / rich: dry engine only (fuelMap.js)
  if (engine.flameout > 0) engine.flameout -= dt;
  const running = engineRunning(pod, engine);

  // Reverser buckets move towards deployed when the lever is below idle.
  engine.reverser = clamp(engine.reverser + (lever < 0 ? 1 : -1) * T.reverserRate * dt, 0, 1);

  // Revs chase the lever. Slow to spool up from idle, quicker near the top, quicker still to spool down.
  const target = running ? IDLE_SPOOL + (1 - IDLE_SPOOL) * Math.abs(lever) : 0;
  const diff = target - engine.spool;
  const rate = diff > 0 ? T.spoolUpRate * build.spool * (0.35 + 0.65 * engine.spool) : T.spoolDownRate;
  engine.spool += diff * (1 - Math.exp(-rate * dt));
  engine.power = clamp((engine.spool - IDLE_SPOOL) / (1 - IDLE_SPOOL), 0, 1);

  // Heat: a running engine always makes heat, a little at idle, more with revs, much more on the
  // afterburner. It sheds a share of the heat it holds, so it warms up from cold and settles where the
  // two match: at full dry revs about 50% with the vents half open, about 30% wide open. Shut vents shed
  // nothing, so the heat only climbs. Full heat flames the engine out.
  // In a hot zone (slag pools beside the track) the air is so hot the engines heat up faster.
  const ambient = heatAt[pod.trackIndex] ?? 1;
  // A plain nozzle heats up less on afterburner (build.reheatHeat, podBuild.js).
  // Hot jet wash from a pod just ahead heats it too (aero.js).
  // Some engines and compressors make more heat than others (build.heat, parts.js).
  // The fuel map makes the dry engine heat up faster or slower (fuelMap.js).
  const dryHeat = running ? T.heatIdle + (1 - T.heatIdle) * engine.power : 0;
  const heatGain = (T.heatRate * dryHeat * map.heat + T.heatRate * (T.afterburnerHeatMult - 1) * engine.afterburner * build.reheatHeat) * ambient * build.heat
    + (running ? washHeat(pod, engine) : 0)
    + (pod.vent ? T.ventHeat * build.heat : 0);             // over a furnace vent while it blasts (hazards.js)
  // A damaged engine sheds heat less well, so it runs hotter and gets closer to the red line.
  // A bigger intake cools better, a debris screen worse (build.cooling).
  // The cooler's vents hold the heat in shut and let it out open; each engine has its own (flaps.js).
  // Water injection takes heat out of the burn as well (water.js).
  // An engine that is out has cold air blowing through it, so it cools quickly even with its vents shut.
  // One that relights sooner (build.relight) cools as much in the time it has.
  const airflow = engine.flameout > 0 ? T.flameoutCooling / build.relight : flapCooling(engine, build) + waterCooling(pod, engine);
  const cooling = T.coolRate * build.cooling * (0.5 + 0.5 * engine.integrity) * airflow;
  engine.heat = clamp(engine.heat + (heatGain - cooling * engine.heat) * dt, 0, 1);
  const overheated = engine.heat >= 1 && engine.flameout <= 0;
  if (overheated) { engine.flameout = T.flameoutTime * build.relight; pod.components.engineL.afterburner = pod.components.engineR.afterburner = 0; }
  // Running past the red line wears the engine; an overheat flameout costs a chunk (damage.js).
  // So does a cooler whose reheat mode bleeds air off the engine (flaps.js).
  overstressEngine(pod, engine, dt, overheated, running ? reheatWear(engine, build) : 0);

  // Fuel: idle, dry revs and afterburner all burn from the engine's own tank (fuelTanks.js).
  if (running) {
    burnFuel(pod, engine, ((T.fuelBurnIdle + T.fuelBurnDry * engine.power) * map.burn + T.fuelBurnAfterburner * engine.afterburner * build.reheatFuel) * build.fuel * dt);
  }

  // Thrust. Jet thrust climbs steeply with revs. The reverser turns it backwards at reduced power.
  if (!running) { engine.thrust = 0; engine.dryThrust = 0; return 0; }
  const dry = (T.idleThrust + (1 - T.idleThrust) * pushAt(engine.power)) * map.power;
  const direction = 1 - 2 * engine.reverser;                      // 1 forward, -1 fully reversed
  const reverserLoss = direction < 0 ? Math.min(1, T.reverseThrust * build.reverse) : 1;
  // Damage cuts dry thrust on both engines alike, set by the worse engine, so a damaged pod is
  // slower but still tracks straight (damage.js). The afterburner adds a fixed push, the same on
  // both engines (so it never turns the pod), and damage doesn't reduce it.
  const { engineL, engineR } = pod.components;
  const health = 1 - T.damageThrustLoss * build.limp * (1 - Math.min(engineL.integrity, engineR.integrity));
  // A plain nozzle gets less from the afterburner, a longer nozzle more (build.reheat).
  // Water injection adds its own push on top.
  const afterburner = (T.afterburnerThrust - 1) * engine.afterburner * build.reheat + waterPush(pod, engine);
  // A compressor stall (hot wash or smoke swallowed right behind another pod, aero.js) knocks most of
  // the push out of this engine for a moment, afterburner and all.
  const stall = stallThrust(engine);
  // Some engines and intakes come alive with speed, others pull best from slow (build.ram). Not in reverse.
  const ram = direction > 0 ? ramPush(build, pod.speed) : 1;
  engine.dryThrust = dry * direction * reverserLoss * health * stall * ram;   // read by the heat bonus (flaps.js)
  engine.thrust = engine.dryThrust + afterburner * stall * ram;
  return engine.thrust * T.engineThrust * build.thrust;   // bigger engines push harder (podBuild.js)
}

/**
 * Roughly how much fuel the pod needs to finish the race without the afterburner.
 * Anything above this is fuel you can spend on afterburner. Read by the AI and shown on the HUD.
 * map: the fuel map to work it out for (fuelMap.js), the pod's current one by default.
 */
export function fuelToFinish(pod, map = pod.fuelMap) {
  const lapsLeft = raceLaps * (1 - raceFraction(pod));
  return lapsLeft * dryLapFuel(pod, map);
}

/** Fuel for one lap without the afterburner, at the track's rough dry lap time (see fuelToFinish). */
export function dryLapFuel(pod, map = pod.fuelMap) {
  // Big engines are thirstier (a sprint is flat out all the way, dryPower in tracks.js); the fuel map changes the dry burn too (on the map it runs now, unless asked about another).
  const dryBurn = 2 * (tuning.fuelBurnIdle + tuning.fuelBurnDry * (trackInfo.dryPower ?? DRY_CRUISE_POWER)) * buildOf(pod).fuel * fuelMapEffect(map).burn;
  return trackInfo.dryLapSeconds * dryBurn;
}

/**
 * The spin (rad/s, right is positive) the air brakes are turning the pod towards when one engine's are further open
 * than the other's: that side drags, so the pod swings round it. It needs air going past, bigger brakes do it
 * harder and a heavy pod less. The steering assist reads it too, so it lets the pod turn (steeringAssist.js).
 */
export const brakeSpin = (pod) => (pod.components.engineR.airBrake - pod.components.engineL.airBrake) * fullBrakeSpin(pod);

/** The same with one engine's air brakes wide open and the other's shut: all the turn there is in them at this speed. */
export function fullBrakeSpin(pod) {
  const build = buildOf(pod);
  return tuning.airBrakeTurn * build.airBrake * clamp(pod.speed / tuning.airBrakeTurnSpeed, 0, 1) * build.turn / (build.damping * podMass(pod));
}

/** held: on the grid during the countdown, engines run but the pod is clamped in place. */
export function stepPodPhysics(pod, controls, dt, held = false) {
  const T = tuning;
  const fx = Math.cos(pod.heading), fy = Math.sin(pod.heading);
  const rx = -fy, ry = fx;

  const hadTanks = tanksOn(pod);
  updateAfterburner(pod, controls, dt);
  updateWater(pod, controls, dt);
  updateFlaps(pod, controls, dt);
  updateAirBrakes(pod, controls, dt);
  let thrustL = updateEngine(pod, pod.components.engineL, controls.left, dt);
  let thrustR = updateEngine(pod, pod.components.engineR, controls.right, dt);
  crossfeed(pod, dt);
  // Hot engines make more power: the same extra push on both (flaps.js), so it never turns the pod.
  const hot = heatPush(pod);
  pod.components.engineL.thrust += hot; pod.components.engineR.thrust += hot;
  const extra = hot * T.engineThrust * buildOf(pod).thrust;
  thrustL += extra; thrustR += extra;
  if (held) { pod.vx = pod.vy = pod.angVel = 0; return; }
  // A missed gate on an open course: the engines are held back for a few seconds (race.js).
  if (pod.penalty > 0) { thrustL *= T.gatePenaltyThrust; thrustR *= T.gatePenaltyThrust; }
  const mass = podMass(pod);
  const build = buildOf(pod);
  if (hadTanks && !tanksOn(pod) && build.dropDrag > 1) emit('tanksAway', { pod });
  // Off the marked course on an open course: rough ground drags at the pod and gives less grip.
  // A rock garden is the same underfoot, and harder still on the pod (hazards.js).
  const garden = gardenDepth(pod);
  // Skid plates and the like ride over some of it (build.rough).
  const rough = Math.max(roughness(pod), garden) * Math.min(1, roughFelt(build));
  pod.rough = rough;

  // Linear motion: thrust along heading, minus drag, divided by mass. Air drag is cut in another
  // pod's slipstream and raised by open air brakes (aero.js); both act along the travel, so neither turns the pod.
  const speed = pod.speed;
  const air = build.drag * flapDrag(pod) * draftDrag(pod) * airBrakeDrag(pod) * (tanksOn(pod) ? build.dropDrag : 1);
  const drag = (T.linearDrag + T.quadDrag * speed + thickAirDrag(build, speed)) * air * (1 + T.roughDrag * rough) + T.turnDrag * build.turnDrag * Math.abs(pod.angVel);
  pod.vx += ((fx * (thrustL + thrustR) - pod.vx * drag) / mass) * dt;
  pod.vy += ((fy * (thrustL + thrustR) - pod.vy * drag) / mass) * dt;

  // Grip: split velocity into forward and sideways, and bleed off the sideways part.
  // In the air there is almost no grip: the pod carries on the way it left the ramp.
  const grip = T.lateralGrip * build.grip * groundHold(pod, Math.min(0.8, T.airGrip * build.air)) * (1 - (1 - T.roughGrip) * rough);
  const forward = pod.vx * fx + pod.vy * fy;
  const sideways = (pod.vx * rx + pod.vy * ry) * Math.exp(-grip * dt);
  pod.vx = fx * forward + rx * sideways;
  pod.vy = fy * forward + ry * sideways;
  pod.forwardAccel = damp(pod.forwardAccel, (forward - pod.lastForwardSpeed) / dt, 10, dt);
  pod.lastForwardSpeed = forward;

  // Turning comes from the engines: left engine stronger turns right (positive angular velocity).
  // The exceptions are both air brakes: one engine's open and not the other's (brakeSpin), and the slide catch,
  // which can only straighten the pod (aero.js).
  // Wider-set engines turn harder, a longer tether turns lazier but settles quicker (podBuild.js).
  // One afterburner alone pushes with all it has but turns the pod with only part of it (burnerPull).
  const slowed = pod.penalty > 0 ? T.gatePenaltyThrust : 1;
  const torque = ((thrustL - thrustR) / T.engineThrust - (1 - T.boostTurn) * burnerPull(pod) * build.thrust * slowed) * T.turnGain * build.turn / mass;
  pod.angVel += (torque + (brakeSpin(pod) - pod.angVel) * T.angularDamping * build.damping + slideCatchTurn(pod, controls)) * dt;
  pod.heading = wrapAngle(pod.heading + pod.angVel * dt);

  const ox = pod.x, oy = pod.y;
  pod.x += pod.vx * dt;
  pod.y += pod.vy * dt;
  updateHeight(pod, ox, oy, dt);
  if (rough > 0) clatter(pod, rough, garden, dt);
  // On the ground over a fault: into the crack. A wreck without damage; the crew lifts it out past the far edge.
  const fault = pod.state === 'racing' ? faultUnder(pod) : null;
  if (fault) {
    emit('fault', { pod, x: pod.x, y: pod.y });
    pod.crash('fault');
  }
}

/**
 * Clatter: stones and scrub thrown up off the rough hammer the engines (and a little the cockpit) once
 * a pod is going fast over it. A slow pod picks its way through unharmed. A debris screen on the
 * intakes and cockpit armour keep some of it off (podBuild.js). Now and then it makes a 'clatter' event,
 * for the rattle and the stones flying.
 */
function clatter(pod, rough, garden, dt) {
  const T = tuning;
  const over = (pod.speed - T.clatterSpeed) / 40;
  if (over <= 0) return;
  const wear = T.clatterWear * rough * over * (1 + (T.gardenWear - 1) * garden) * dt;
  const build = buildOf(pod);
  for (const part of ['engineL', 'engineR']) if (damagePart(pod, part, wear * build.engineDamage, 'Shaken apart on the rough')) return;
  if (damagePart(pod, 'cockpit', wear * 0.4 * build.cockpitDamage, 'Shaken apart on the rough')) return;
  pod.clatterCarry = (pod.clatterCarry ?? 0) + dt * (4 + 10 * over) * rough;
  if (pod.clatterCarry >= 1) {
    pod.clatterCarry -= 1;
    emit('clatter', { pod, x: pod.x, y: pod.y, strength: Math.min(1, over * rough) });
  }
}

/** Up to this high (units) a pod still has some of the ground's grip, less the higher it is. */
const GRIP_HEIGHT = 2;
/** The share of its grip a pod has at its height. inAir: what is left well clear of the ground. */
const groundHold = (pod, inAir) => (pod.z <= 0 ? 1 : pod.z >= GRIP_HEIGHT ? inAir : 1 + (inAir - 1) * pod.z / GRIP_HEIGHT);

/** Lowest forward speed that launches off a ramp. Slower than this and the pod just rolls over it. */
const MIN_JUMP_SPEED = 15;

/**
 * Jumps. A pod on the ground that crosses a ramp lip going forwards is launched, climbing at a rate
 * that grows with its speed, so a fast pod flies further. In the air it falls under gravity and lands.
 * ox, oy: where the pod was before this step.
 */
export function updateHeight(pod, ox, oy, dt) {
  if (pod.z > 0) {
    pod.vz -= tuning.gravity * dt;
    pod.z += pod.vz * dt;
    if (pod.z <= 0) land(pod);
    return;
  }
  for (const r of ramps) {
    const before = (ox - r.x) * r.tx + (oy - r.y) * r.ty;
    const after = (pod.x - r.x) * r.tx + (pod.y - r.y) * r.ty;
    if (before >= 0 || after < 0) continue;
    if (Math.abs((pod.x - r.x) * r.nx + (pod.y - r.y) * r.ny) > r.halfWidth) continue;
    const forward = pod.vx * r.tx + pod.vy * r.ty;
    if (forward < MIN_JUMP_SPEED) continue;
    pod.vz = forward * tuning.jumpLaunch * r.launch;
    pod.z = 1e-3;
    emit('jump', { pod, x: r.x, y: r.y, speed: forward });
    return;
  }
}

/** Coming down slower than SOFT_DROP (units/s, a hop over a downed pod) a crooked landing doesn't dig in; from HARD_DROP it does all it can. */
const SOFT_DROP = 10.5, HARD_DROP = 18;

/**
 * Touchdown. A pod that lands lined up with the way it is travelling carries on. One that lands
 * crooked (it was steered in the air, where there is no grip to bring the travel round with it)
 * digs in sideways: an impact on the cockpit at the sideways speed, capped at the full wreck speed
 * so a bad landing can wear a healthy pod but only destroys one that is already worn. Jump planes and
 * sprung rigging soften it (build.air).
 */
function land(pod) {
  const fx = Math.cos(pod.heading), fy = Math.sin(pod.heading);
  const slip = Math.abs(pod.vx * -fy + pod.vy * fx);
  const drop = -pod.vz;
  pod.z = pod.vz = 0;
  emit('land', { pod, x: pod.x, y: pod.y, strength: drop, slip });
  hitPod(pod, pod.x - fx * 4.4, pod.y - fy * 4.4, Math.min(slip * clamp((drop - SOFT_DROP) / (HARD_DROP - SOFT_DROP), 0, 1) / Math.max(1, buildOf(pod).air), fullWreckSpeed(pod)), 'Landed sideways', true);
}

/** A pod with its engines off for good: it glides, losing speed slowly, then crash lands and skids to a stop. */
export function stepDeadPod(pod, dt) {
  const gliding = pod.coasting, speed = pod.speed;
  // In the air the drag grows with speed; the ground takes off the same speed every second, so it comes to a dead stop.
  const kept = gliding ? Math.exp(-tuning.coastDrag * dt) : speed > 0 ? Math.max(0, 1 - tuning.skidDrag * dt / speed) : 0;
  pod.vx *= kept; pod.vy *= kept;
  if (Number.isFinite(pod.touchSpeed) && !pod.coasting) pod.touchDown();     // slowed enough, or stopped short by what it hit
  pod.angVel *= Math.exp(-(!pod.coasting && speed > 5 ? 1.5 : 4) * dt);
  pod.heading = wrapAngle(pod.heading + pod.angVel * dt);
  pod.x += pod.vx * dt;
  pod.y += pod.vy * dt;
  if (pod.z > 0) {                                         // ran dry in the air: drop to the ground
    pod.vz -= tuning.gravity * dt;
    pod.z = Math.max(0, pod.z + pod.vz * dt);
    if (pod.z === 0) pod.vz = 0;
  }
  for (const e of [pod.components.engineL, pod.components.engineR]) {
    e.spool *= Math.exp(-1.5 * dt);
    e.power = 0; e.afterburner = 0; e.thrust = 0; e.dryThrust = 0; e.stall = 0;
    e.heat *= Math.exp(-tuning.coolRate * dt);
    e.flameout = Math.max(0, e.flameout - dt);
  }
}

/** World positions of a pod's collision circles, for walls and rocks. Other pods meet its whole outline (podShape.js). */
export function collisionCircles(pod) {
  const fx = Math.cos(pod.heading), fy = Math.sin(pod.heading);
  return COLLISION_CIRCLES.map(([offset, r]) => ({ x: pod.x + fx * offset, y: pod.y + fy * offset, r }));
}

/**
 * Pushes a pod out along a contact normal and handles the impact.
 * nx, ny point from the obstacle into the pod. canWreck is false during the countdown.
 * Returns false if the pod wrecked.
 */
const IMPACT_CAUSES = { wall: 'Hit a wall', rock: 'Hit a rock', rockfall: 'Hit a fallen rock' };

function resolveImpact(pod, nx, ny, penetration, contactX, contactY, kind, canWreck) {
  pod.x += nx * penetration;
  pod.y += ny * penetration;
  const closing = -(pod.vx * nx + pod.vy * ny);
  if (closing <= 0) return true;
  // Damages the part that hit; hard enough and the pod wrecks or is destroyed (damage.js).
  // A fallen rock is loose and gives a little: it wears a healthy pod but only destroys one that is already worn.
  const force = kind === 'rockfall' ? Math.min(closing, fullWreckSpeed(pod)) : closing;
  if (!hitPod(pod, contactX, contactY, force, IMPACT_CAUSES[kind], canWreck)) return false;
  pod.vx += (1 + tuning.wallBounce) * closing * nx;
  pod.vy += (1 + tuning.wallBounce) * closing * ny;
  pod.vx *= 0.985; pod.vy *= 0.985;                        // scrape friction
  if (closing > 4) emit('impact', { pod, x: contactX, y: contactY, strength: closing, kind });
  return true;
}

/**
 * Walls. The driveable area is every route's corridor together, so a collision circle only hits a
 * wall when it is outside all of them (the main track, plus any shortcut whose mouth is nearby).
 * Then it is pushed back into the corridor of the route the pod is on. At a crossroads the open
 * square where the two branches overlap counts too, so a pod can run wide across it.
 * Returns the main track sample the pod is at, which the race uses for lap progress.
 */
export function collideWithTrack(pod, canWreck) {
  const mainIndex = locate(pod);
  const near = routesNear(pod);
  for (const c of collisionCircles(pod)) {
    const hint = (r) => (r.id === pod.route ? pod.routeIndex : r.closed ? mainIndex : null);
    const nearest = (r) => {
      const h = hint(r);
      return h == null ? nearestOnRoute(r, c.x, c.y, 0, r.count) : nearestOnRoute(r, c.x, c.y, h, r.closed && r.id !== pod.route ? 30 : 12);
    };
    if (near.some((r) => insideRoute(r, nearest(r), c.r))) continue;
    if (pod.route === 0 && onCrossingRoad(c.x, c.y, mainIndex, c.r)) continue;
    const own = routes[pod.route];
    const q = nearest(own);
    // A sprint's main track ends in a barrier at each end (behind the grid, and past the run-off).
    if (own.id === 0 && !own.closed && (q.index === 0 || q.index === own.count - 1)) {
      const p = own.pts[q.index];
      const back = q.index === 0 ? 1 : -1;                 // points back along the track
      if (q.along * back < 0) {
        const nx = p.tx * back, ny = p.ty * back;
        if (!resolveImpact(pod, nx, ny, Math.abs(q.along), c.x - nx * c.r, c.y - ny * c.r, 'wall', canWreck)) break;
        continue;
      }
    }
    const side = Math.sign(q.lateral);
    const limit = wallAt(own, q.index, side) - c.r;
    if (Math.abs(q.lateral) <= limit) continue;              // only past the open end of a shortcut
    const p = own.pts[q.index];
    const nx = -p.nx * side, ny = -p.ny * side;              // points back towards the centre
    const wallX = c.x - nx * c.r, wallY = c.y - ny * c.r;
    if (!resolveImpact(pod, nx, ny, Math.abs(q.lateral) - limit, wallX, wallY, 'wall', canWreck)) break;
  }
  return mainIndex;
}

/** time: the race clock, for the rocks that come and go (hazards.js). */
export function collideWithObstacles(pod, canWreck, time = 0) {
  const fallen = rockfalls.filter((r) => rockfallAt(r, time).state === 'down');
  for (const c of collisionCircles(pod)) {
    for (const o of fallen.length ? [...obstacles, ...fallen] : obstacles) {
      if (pod.z >= o.height) continue;                       // flying over it
      const dx = c.x - o.x, dy = c.y - o.y;
      const dist = Math.hypot(dx, dy);
      const minDist = c.r + o.radius;
      if (dist >= minDist || dist === 0) continue;
      const nx = dx / dist, ny = dy / dist;
      if (!resolveImpact(pod, nx, ny, minDist - dist, o.x + nx * o.radius, o.y + ny * o.radius, o.kind === 'rockfall' ? 'rockfall' : 'rock', canWreck)) return;
    }
  }
}

/** The furthest one touch moves two pods apart in a step (units): 60 a second, quicker than any two lean on each other. */
const PART_STEP = 0.5;
/** Touches looked at in a step: an engine squeezed between two others is pushed by both. */
const TOUCHES = 4;
/** How far from its middle a pod's weight sits (units), for an engine swung into another pod. Short, so the other pod stops the swing more than it is shoved aside by it. */
const SWING_ARM = 4;
/** Speed kept after a bounce, pod off pod. Only when they meet: pods already touching push, and don't bounce again and again. */
const POD_BOUNCE = 0.4;
/** A pod that comes down on another always goes some way sideways as well as up (share of the push), so it slides off instead of riding there. */
const SLIDE_OFF = 0.45;

/**
 * Pod-on-pod bumps, engine by engine and cockpit by cockpit (podShape.js). The heavier pod is shoved less (build
 * and fuel, see podMass). Hard hits damage the part of each pod that touched (damage.js), and can destroy a worn
 * pod, but pod contact alone doesn't wreck a healthy one. One that comes down on another off a jump bounces off it.
 * With their engines off, two pods sliding or lying there knock into each other, and a pod still flying hops over them.
 */
export function collidePods(a, b, canDamage = true, dt = FIXED_DT) {
  if (a.state === 'crashed' || b.state === 'crashed' || a.ghostTimer > 0 || b.ghostTimer > 0) return;
  if (pitLane && (a.route === pitLane.id || b.route === pitLane.id)) return;   // the crews keep the pit lane clear
  const held = heldBy(a, b), offA = a.state === 'dead', offB = b.state === 'dead';
  if (offA && offB) { knockTogether(a, b, held, dt); return; }
  if (offA || offB) { held.over = rideOver(offA ? b : a, offA ? a : b, held.over === true); return; }
  let clear = true;
  for (let i = 0; i < TOUCHES; i++) {
    const hit = podContact(a, b);
    if (!hit) break;
    clear = false;
    const met = held.pushes.length === 0;
    noteTouch(held, hit, askew(a, b));
    if (held.time > LET_GO) break;
    touch(a, b, hit, canDamage, met);
    noteCaught(a); noteCaught(b);
    if (a.state !== 'racing' || b.state !== 'racing') return;
  }
  workFree(a, b, held, clear, dt);
}

/** How far from its middle a sliding pod's weight sits (units), for a knock that slews it round. */
const SLEW_ARM = 5;

/** Two pods with their engines off touch: apart, and each is slewed round by where it was hit. No damage: they are finished already. */
function knockTogether(a, b, held, dt) {
  const hit = podContact(a, b);
  held.pushes = held.pushes.filter((p) => (p.age += dt) < 0.1);
  if (!hit) return;
  const met = held.pushes.length === 0, was = [a, b].map((pod) => ({ vx: pod.vx, vy: pod.vy }));
  held.pushes.push({ nx: hit.nx, ny: hit.ny, parts: hit.parts, age: 0 });
  touch(a, b, hit, false, met);
  [a, b].forEach((pod, i) => {
    const dvx = pod.vx - was[i].vx, dvy = pod.vy - was[i].vy;
    pod.angVel += ((hit.x - pod.x) * dvy - (hit.y - pod.y) * dvx) / (SLEW_ARM * SLEW_ARM);
  });
}

/** Two pods pushed both ways at once for this long (seconds) are caught in each other: the one behind is eased back out, one on top hops off. */
const CAUGHT = 0.25;
/** Still caught after this long, with something hooked behind something: they are let through each other, sideways. */
const LET_GO = 1;
/** Touching in two places while pointing this far apart (radians), they are caught as well: one has swung round with its engines in the other. They are eased apart, but not let through: they may only be leaning. */
const HOOKED = 0.17;
/** How nearly opposite (cosine) two pushes are for that. An engine tucked in between another's tail and cockpit is pushed at an angle, and may stay. */
const SQUEEZE = -0.8;
/** How fast it is eased out (units/s) whatever its engines are doing, how gently that builds up (units/s²), and how fast they are let through each other (units/s). */
const EASE_OUT = 9, EASE_BUILD = 150, SLIP_THROUGH = 7;
/** A pod left sitting on another hops off it: how fast up and to the side (units/s). */
const HOP_OFF = { up: 15, out: 16 };

/** For each pair of pods: how long they have been caught in each other, and the ways they were pushed lately. @type {WeakMap<object, WeakMap<object, any>>} */
const pairs = new WeakMap();
function heldBy(a, b) {
  if (!pairs.has(a)) pairs.set(a, new WeakMap());
  const mine = pairs.get(a);
  if (!mine.has(b)) mine.set(b, { time: 0, pushes: [] });
  return mine.get(b);
}

/** How far b points to the right of a (radians), as two lines rather than two arrows: -a quarter turn to a quarter turn, 0 when they are lined up. */
function askew(a, b) {
  const angle = wrapAngle(b.heading - a.heading);
  return Math.abs(angle) > Math.PI / 2 ? angle - Math.sign(angle) * Math.PI : angle;
}

/** Leaning on a pod pushes one way. Pushed two opposite ways within a tenth of a second, hooked at an angle, or resting on top, a pod is caught. */
function noteTouch(held, { nx, ny, nz, parts }, angle) {
  const hooked = Math.abs(angle) > HOOKED && held.pushes.some((p) => p.parts !== parts);
  if (nz !== 0 || held.pushes.some((p) => p.nx * nx + p.ny * ny < SQUEEZE)) held.squeezed = 0.1;
  if (hooked) held.hooked = 0.1;
  held.pushes.push({ nx, ny, parts, age: 0 });
}

function workFree(a, b, held, clear, dt) {
  held.pushes = held.pushes.filter((p) => (p.age += dt) < 0.1);
  held.squeezed = Math.max(0, (held.squeezed ?? 0) - dt);
  held.hooked = Math.max(0, (held.hooked ?? 0) - dt);
  if (clear && held.time > LET_GO) held.time = 0;                       // through
  else if (held.squeezed > 0 || held.time > LET_GO) held.time += dt;
  else if (held.hooked > 0) held.time = Math.max(held.time, Math.min(held.time + dt, CAUGHT));
  else held.time = Math.max(0, held.time - 2 * dt);
  if (caughtTooLong(a, b) && held.time < LET_GO) held.time = Math.max(held.time, CAUGHT);
  if (held.time < CAUGHT) return;
  const fx = Math.cos(a.heading) + Math.cos(b.heading), fy = Math.sin(a.heading) + Math.sin(b.heading), len = Math.hypot(fx, fy) || 1;
  const dx = a.x - b.x, dy = a.y - b.y, side = Math.sign(dy * fx - dx * fy) || 1;       // which side of b a is on
  const above = a.z > b.z ? a : b.z > a.z ? b : null;
  if (above) {
    // Come to rest on top, in the dip between two engines: it hops off, to the side it is already on.
    const out = side * HOP_OFF.out / 2 / len;
    a.vx -= fy * out; a.vy += fx * out; b.vx += fy * out; b.vy -= fx * out;
    above.vz = Math.max(above.vz, HOP_OFF.up);
    held.time = 0;
  } else if (held.time >= LET_GO) {
    const out = side * SLIP_THROUGH / 2 * dt / len;
    a.x -= fy * out; a.y += fx * out; b.x += fy * out; b.y -= fx * out;
  } else {
    const ahead = Math.sign(dx * fx + dy * fy) || 1, parting = ((a.vx - b.vx) * fx + (a.vy - b.vy) * fy) * ahead / len;
    const back = ahead * Math.min(Math.max(0, EASE_OUT - parting), EASE_BUILD * dt) / 2 / len;
    a.vx += fx * back; a.vy += fy * back; b.vx -= fx * back; b.vy -= fy * back;
  }
}

/** A touch never sets a pod spinning or spins it faster: the part of this change in spin that slows it, down to a stop. */
const slowed = (spin, change) => (spin * change >= 0 ? spin : Math.abs(change) >= Math.abs(spin) ? 0 : spin + change);

/** How much of a push (nx, ny) on this part goes to the pod's right, if the part can still give that way. null: it can't, and the pod is pushed. */
function givingSide(pod, part, nx, ny) {
  const side = ny * Math.cos(pod.heading) - nx * Math.sin(pod.heading);
  return Math.abs(side) > 0.01 && gives(pod, part, Math.sign(side)) ? side : null;
}
/** How fast a part is going along (nx, ny) on top of its pod's own speed. */
const partSpeed = (pod, part, nx, ny) => (pod.give[part]?.v ?? 0) * (ny * Math.cos(pod.heading) - nx * Math.sin(pod.heading));
/** How easily a push moves what it lands on: 1 for a whole pod, more for a part that gives. */
const lightness = (part, side) => (side == null ? 1 : 1 + side * side * (1 / shareOf(part) - 1));
/** Moves a pod by (dx, dy), the sideways part of it by the part's give first. */
function moveBy(pod, part, side, dx, dy) {
  if (side != null) {
    const rx = -Math.sin(pod.heading), ry = Math.cos(pod.heading), across = dx * rx + dy * ry, over = shift(pod, part, across) - across;
    dx += rx * over; dy += ry * over;
  }
  pod.x += dx; pod.y += dy;
}
/** Changes a pod's speed by (dvx, dvy): the sideways part of it goes to the part, which passes it on through its cable. */
function shove(pod, part, side, dvx, dvy) {
  if (side != null) {
    const rx = -Math.sin(pod.heading), ry = Math.cos(pod.heading), across = dvx * rx + dvy * ry;
    pod.give[part].v += across / shareOf(part);
    dvx -= rx * across; dvy -= ry * across;
  }
  pod.vx += dvx; pod.vy += dvy;
}

/** One touch: apart, bounce, damage. n points from b to a, up as well if one is in the air. met: they weren't touching just before. */
function touch(a, b, { depth, nx, ny, nz, x, y, partA, partB }, canDamage, met) {
  const above = nz > 0 ? a : b, onTop = Math.abs(nz) > 0.5;
  if (onTop) {
    const flat = Math.hypot(nx, ny);
    if (flat < SLIDE_OFF) {
      // Dead on top: off to the side it is already on.
      const fx = Math.cos(b.heading), fy = Math.sin(b.heading), side = Math.sign((a.x - b.x) * -fy + (a.y - b.y) * fx) || 1;
      nx = -fy * side * SLIDE_OFF; ny = fx * side * SLIDE_OFF;
      nz = Math.sign(nz) * Math.sqrt(1 - SLIDE_OFF * SLIDE_OFF);
    }
  }
  // Ram bars throw a pod's weight about (build.shove): the other one takes more of the bump, and the damage.
  const ma = podMass(a) * buildOf(a).shove, mb = podMass(b) * buildOf(b).shove;
  const shareA = 2 * mb / (ma + mb), shareB = 2 - shareA;

  // Out of each other at once if they have only just met. Deep inside (one came back from a wreck there) they slide
  // apart over a few steps, so neither is seen to jump. Moved, never turned: turned as well, a pod with its engines
  // in between another's was swung further round by every step it was held there.
  const push = Math.min(depth, PART_STEP) / 2;
  // Sideways, the part that was touched goes first, and the pod only once that is at the end of its cable (podGive.js).
  const sideA = onTop ? null : givingSide(a, partA, nx, ny), sideB = onTop ? null : givingSide(b, partB, -nx, -ny);
  moveBy(a, partA, sideA, nx * push, ny * push);
  moveBy(b, partB, sideB, -nx * push, -ny * push);
  if (above.z > 0) above.z += Math.abs(nz) * push * 2;     // the one below is held up by the ground

  const closing = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny + (b.vz - a.vz) * nz - partSpeed(a, partA, nx, ny) - partSpeed(b, partB, -nx, -ny);
  // A part that gives is lighter than the whole pod, so it takes less of a hit to turn it round.
  const lightA = lightness(partA, sideA), lightB = lightness(partB, sideB);
  // An engine swinging into the other pod is stopped by it. Without this a pod turned by a stalled engine keeps
  // turning with its engines between the other's, and is pushed out harder and harder.
  const armA = (x - a.x) * ny - (y - a.y) * nx, armB = (x - b.x) * ny - (y - b.y) * nx;
  const swing = armB * b.angVel - armA * a.angVel + Math.min(0, closing);
  if (swing > 0) {
    const inA = shareA / 2, inB = shareB / 2, turnA = armA / (SWING_ARM * SWING_ARM), turnB = armB / (SWING_ARM * SWING_ARM);
    const stop = swing / (inA * (lightA + armA * turnA) + inB * (lightB + armB * turnB));
    shove(a, partA, sideA, nx * stop * inA, ny * stop * inA); a.angVel = slowed(a.angVel, turnA * stop * inA);
    shove(b, partB, sideB, -nx * stop * inB, -ny * stop * inB); b.angVel = slowed(b.angVel, -turnB * stop * inB);
  }
  if (closing <= 0) return;
  const impulse = closing * (1 + (met ? POD_BOUNCE : 0)) / (shareA * lightA + shareB * lightB);            // per pod when the masses are equal
  const ia = impulse * shareA, ib = impulse * shareB;
  shove(a, partA, sideA, nx * ia, ny * ia);
  shove(b, partB, sideB, -nx * ib, -ny * ib);
  if (above.z > 0) above.vz += Math.abs(nz) * impulse * 2;
  if (met) {
    const spin = Math.hypot(nx, ny) * closing * 0.05;
    a.angVel += randRange(-0.5, 0.5) * spin;
    b.angVel += randRange(-0.5, 0.5) * spin;
  }
  if (closing > 6) emit('impact', { pod: a, other: b, x, y, strength: closing, kind: 'pod', onto: onTop ? (above === a ? b : a).id : null });
  if (!canDamage) return;
  // Each pod feels the speed change it takes (the impulse), not the whole closing speed. Coming down on one, the
  // ground is under it, so both feel all of it.
  // Capped at the full wreck speed: contact never destroys a healthy pod, but a worn one
  // (with a lower wreck speed, see damage.js) can be knocked out.
  const least = onTop ? closing : 0;
  hitPod(a, x, y, Math.min(Math.max(ia, least), fullWreckSpeed(a)), above === a && onTop ? `Landed on ${b.name}` : `Hit by ${b.name}`, true);
  hitPod(b, x, y, Math.min(Math.max(ib, least), fullWreckSpeed(b)), above === b && onTop ? `Landed on ${a.name}` : `Hit by ${a.name}`, true);
}
