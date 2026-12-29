/**
 * Pod simulation state. No graphics: the client draws a pod from this state (see client/podView.js).
 * A pod is two jet engines tethered to a cockpit. The engines and cockpit carry integrity, worn down
 * by the damage model (damage.js).
 */
import { IDLE_SPOOL } from './config.js';
import { FULL_SETUP, startingFuel, startingWater } from './raceSetup.js';
import { startCondition } from './parts.js';
import { track, routes, respawnIndex, indexDelta, startIndex, trackInfo, roadCentre } from './track.js';
import { tuning } from './tuning.js';
import { Levers } from './levers.js';
import { emit } from './events.js';
import { newGive } from './podGive.js';
import { newKick } from './tangle.js';
import { randRange } from './utils.js';

/** Fresh state for one jet engine. */
export function newEngineState() {
  return {
    integrity: 1,        // physical condition, 1 = perfect, 0 = gone (see damage.js)
    heat: 0,             // 0 to 1; at 1 the engine flames out
    flameout: 0,         // seconds until relight
    spool: IDLE_SPOOL,   // revs, 0 to 1
    power: 0,            // revs above idle, 0 to 1
    reverser: 0,         // reverser buckets, 0 stowed to 1 deployed
    afterburner: 0,      // 0 unlit to 1 fully lit
    flapPos: 0.5,        // the cooler's vents, 0 shut to 1 open (flaps.js)
    flapSensed: 0,       // the thermostat's lagging reading of this engine's heat
    wash: 0,             // hot jet wash going into the intake from a pod just ahead, 0 to 1 (aero.js)
    smoke: 0,            // smoke from a damaged pod ahead going into the intake, 0 to 1
    stallRisk: 0,        // how much of that is close enough to stall the engine (over tuning.stallThreshold it can)
    stallRest: 0,        // seconds before it can stall again
    stall: 0,            // seconds left of a compressor stall (the engine coughs and loses most of its push)
    dryThrust: 0,        // dry part of thrust, before the heat bonus (flaps.js)
    thrust: 0,           // output this step as a fraction of dry full thrust, negative when reversing
  };
}

export class Pod {
  /**
   * id: unique number in the race. spec: Pod Workshop spec: how the pod looks, and through its shape how it handles (podBuild.js).
   * color: base colour as a number, for the minimap. human: driven by a person's input (otherwise AI).
   * ai: AI driving settings (difficulty, lane, pace, ...); humans get some too, used when the AI drives their pod.
   * crew: who works on it in the pit lane (crew.js); left out, the basic droids.
   */
  constructor({ id, name, spec, color, human = false, ai, crew = null }) {
    this.id = id;
    this.name = name;
    this.spec = spec;
    this.color = color;
    this.human = human;
    this.ai = ai;
    this.crew = crew;
    this.autodrive = false;          // a human pod driven by the AI (testing, or after finishing)
    this.training = false;           // on the flying lesson, and in qualifying: a crash that would destroy it only wrecks it, and it comes back as new
    this.slot = null;                // where on the grid it starts, null: by its place in the list (race.js)
    this.runs = [];                  // qualifying: a time for each run it has made, null for one lost to a crash
    this.setup = FULL_SETUP;         // what it carries into the race (raceSetup.js). From the next reset on
    this.reset(0, 0);
  }

  /** Puts the pod back to a fresh state at a given track sample and lateral offset. */
  reset(index, lateral) {
    const p = track.pts[index];
    this.x = p.x + p.nx * lateral;
    this.y = p.y + p.ny * lateral;
    this.heading = p.angle;
    this.vx = this.vy = this.angVel = 0;
    this.z = this.vz = 0;            // height above the ground and climb rate: only off the ground after a jump
    this.give = newGive();           // how far each part is out of its place, shoved by another pod (podGive.js)
    this.kick = newKick();           // the way out of a tangle (tangle.js)
    this.forwardAccel = 0;
    this.lastForwardSpeed = 0;
    this.components = {
      engineL: newEngineState(),
      engineR: newEngineState(),
      tether: { integrity: 1 },
      cockpit: { integrity: 1 },
    };
    // Worn parts (a career pod's) start the race already damaged.
    const worn = startCondition(this.spec);
    this.components.engineL.integrity = this.components.engineR.integrity = worn.engine;
    this.components.cockpit.integrity = worn.cockpit;
    this.state = 'racing';          // 'racing' | 'crashed' | 'dead' (engines off for good, coasting to a stop)
    this.touchSpeed = Infinity;     // engines off: the speed it hits the ground at, Infinity once it is down
    // Tank size comes from the pod's build; a long race adds extra tanks (fuelLoad in tracks.js). What goes in them is its setup's.
    this.tankScale = Math.max(1, trackInfo.fuelLoad ?? 1);
    this.fuel = startingFuel(this);
    this.fuelLean = 0;              // how much more of it is in the left engine's tank than the right's (fuelTanks.js)
    this.water = startingWater(this);   // seconds of water injection left, 0 without a kit (water.js)
    this.waterFlow = 0;             // how hard it is spraying now, 0 to 1
    this.dnf = null;                // reason the pod is out of the race, e.g. 'Out of fuel'
    this.recoverCooldown = 0;
    this.crashTimer = 0;
    this.ghostTimer = 0;            // brief no-collision window after a respawn
    this.stuckTimer = 0;
    this.crashCount = 0;
    this.trackIndex = index;        // main track sample, for lap progress (see locate in track.js)
    this.route = 0;                 // 0 on the main track, otherwise the shortcut it is in
    this.routeIndex = index;        // sample on that route
    this.progress = indexDelta(startIndex, index);   // grid sits behind the line, so progress starts negative
    this.highestLine = -1;
    this.lapStart = 0;
    this.lapTimes = [];
    this.fresh = false;             // qualifying: before the line, its next run not yet started
    this.again = 0;                 // qualifying a sprint: seconds until it goes back for its next run
    this.bestLap = null;
    this.finished = false;
    this.finishTime = null;
    this.topSpeed = 0;              // fastest it has gone this race (units/s)
    this.trapSpeed = null;          // speed as it crossed the finish line
    this.levers = new Levers();
    this.draft = 0;                 // how deep in another pod's slipstream, 0 to 1 (aero.js)
    this.airBrake = 0;              // air brakes, 0 shut to 1 fully fanned out (both engines')
    // Live engine settings, the left hand's job in a race: fuel map (fuelMap.js) and the
    // coolers' target heat (flaps.js; null means the one the pod was built with).
    this.fuelMap = this.setup.map;
    this.heatTarget = null;
    // Open courses: how far onto the rough it is (0 to 1, physics.js), seconds its engines are still held
    // back for a missed gate, gates missed, the pit stop under way (pits.js) and stops made.
    this.rough = 0;
    this.clatterCarry = 0;
    this.penalty = 0;
    this.gatesMissed = 0;
    this.pit = null;
    this.pitStops = 0;
  }

  /** How far open the air brakes are, 0 to 1: the two engines' together. Each engine's own is engine.airBrake. */
  get airBrake() { return (this.components.engineL.airBrake + this.components.engineR.airBrake) / 2; }
  set airBrake(open) { this.components.engineL.airBrake = this.components.engineR.airBrake = open; }

  get speed() { return Math.hypot(this.vx, this.vy); }

  /** Is this pod still running in the race (not finished and not out)? */
  get active() { return !this.finished && !this.dnf; }

  /**
   * Wrecks the pod. It respawns after a short delay, unless it is out of the race.
   * Damage is kept through a respawn: there are no repairs during a race.
   */
  crash(cause = null) {
    if (this.state === 'crashed') return;
    if (this.state === 'dead' && this.active) this.endCoast();   // hit something hard while coasting on a dry tank
    // final: out of the race (destroyed), so it slams into the ground for good.
    // cause 'fault': it dropped into a fault (no fireball, it's down in the crack).
    emit('crash', { pod: this, vx: this.vx, vy: this.vy, final: !!this.dnf, cause });
    this.state = 'crashed';
    this.crashTimer = this.dnf ? Infinity : 2.4;
    this.crashCount++;
    this.vx = this.vy = this.angVel = 0;
    this.z = this.vz = 0;
    this.waterFlow = 0;
  }

  /** In the air after a jump. */
  get airborne() { return this.z > 0; }

  /**
   * Back on the centreline at the current track position (in a shortcut if it was in one), facing the right way.
   * After a wreck the engines restart from idle; a recovery keeps their heat and revs. Fuel is kept either way.
   */
  respawn(afterWreck = true) {
    this.routeIndex = respawnIndex(this.route, this.routeIndex);
    const p = routes[this.route].pts[this.routeIndex];
    const centre = roadCentre(this.route, this.routeIndex);   // the middle of the marked course on an open course
    this.x = p.x + p.nx * centre; this.y = p.y + p.ny * centre;
    this.heading = p.angle;
    this.vx = this.vy = this.angVel = 0;
    this.z = this.vz = 0;
    this.give = newGive();
    this.kick = newKick();
    this.state = 'racing';
    this.airBrake = 0;
    this.waterFlow = 0;
    this.ghostTimer = 1.2;
    this.stuckTimer = 0;
    for (const e of [this.components.engineL, this.components.engineR]) {
      e.reverser = 0; e.afterburner = 0; e.stall = 0;
      if (afterWreck) { e.heat = 0; e.flameout = 0; e.spool = IDLE_SPOOL; }
    }
    emit('respawn', { pod: this });
  }

  /** Pull back onto the track (Backspace), for when you are stuck. 3 second cooldown. */
  recover() {
    if (this.state !== 'racing' || this.dnf || this.recoverCooldown > 0) return;
    this.respawn(false);
    this.recoverCooldown = 3;
    emit('recovered', { pod: this });
  }

  /**
   * Tank empty: both engines flame out and the pod coasts to a stop (stepDeadPod in physics.js). It is
   * still in the race while it rolls, so coasting over the line counts as a finish. It is out once it
   * stops short (endCoast), or if it hits something hard on the way (hitPod in damage.js).
   */
  runOutOfFuel() {
    this.fuel = 0;
    for (const e of [this.components.engineL, this.components.engineR]) e.flameout = tuning.flameoutTime;
    emit('dry', { pod: this });
    this.shutDown();
  }

  /** A dry tank's coast ended short of the finish: the pod is out of the race. */
  endCoast() {
    this.dnf = 'Out of fuel';
    emit('out', { pod: this, reason: this.dnf });
  }

  /** Stopped in the run-off after a sprint: engines off, the pod settles to the ground. */
  park() { this.shutDown(); }

  /** Ran dry on the cool-down lap after finishing: the result stands, the pod just coasts to a stop. */
  settleAfterFinish() {
    this.fuel = 0;
    this.shutDown();
  }

  /** Engines off for good. A moving pod sinks as it slows, crash lands and skids to a stop (stepDeadPod). */
  shutDown() {
    this.waterFlow = 0;
    this.state = 'dead';
    this.touchSpeed = Math.max(tuning.settleSpeed, this.speed * randRange(tuning.touchdownLow, tuning.touchdownHigh));
    if (!this.coasting) this.touchDown();
  }

  /** Down for good: whichever corner digs in first slews it round, either way. It still slides the way it was going. */
  touchDown() {
    this.touchSpeed = Infinity;
    this.angVel += (Math.random() < 0.5 ? -1 : 1) * randRange(0.4, 1.4) * Math.min(1, this.speed / 35);
    emit('grounded', { pod: this });
  }

  /** Engines off but not down on the ground yet. */
  get coasting() { return this.state === 'dead' && this.speed > this.touchSpeed; }
}
