/**
 * Pit stops, on a track with a pit lane (tracks.js pit). Mostly done for you: drive into the pit lane and
 * the speed limiter takes over; reach the pit boxes and the crew catches the pod, refuels it, repairs it
 * and cools the engines, then lets it go. The only call the driver makes is whether to come in. The AI
 * decides the same way (ai.js).
 *
 * The crew fuels for the rest of the race with some to spare for the afterburner, not to the brim, because
 * fuel is weight. Every part is put back to perfect. A stop takes the jack time plus the fuelling and the
 * repairs (tuning: pitJackTime, pitFuelRate, pitRepairRate), on top of the slow run down the pit lane. A better
 * crew (pod.crew, crew.js) does all of it quicker.
 *
 * pod.pit is null away from the pit lane, otherwise:
 *   { phase: 'stopping' }   caught in the box, being brought to a stand
 *   { phase: 'service', time, total, fuel0, fuelAdd, parts0 }   the crew at work
 *   { phase: 'done', total }   released: the limiter holds until the end of the pit lane
 */
import { tuning } from './tuning.js';
import { pitLane, pitBox, pitLimiter, raceLaps, raceFraction, trackInfo, mainIndexFor, lapSamples } from './track.js';
import { fuelCapacity, buildOf } from './podBuild.js';
import { DAMAGE_PARTS } from './damage.js';
import { crewDef } from './crew.js';
import { emit } from './events.js';
import { clamp } from './utils.js';

/** How quickly the crew brings a pod to a stand in its box (units/s²). */
const STOP_DECEL = 40;

/** Is the pod in the pit lane, within its speed limit? */
export const inPitLimiter = (pod) => !!pitLane && pod.route === pitLane.id
  && pod.routeIndex >= pitLimiter[0] && pod.routeIndex <= pitLimiter[1];

/** Is something holding the engines back: a missed gate's penalty, or the pit lane limiter? No afterburner then. */
export const limiterOn = (pod) => pod.penalty > 0 || inPitLimiter(pod);

/** Is the crew working on the pod (it is held still)? */
export const inService = (pod) => pod.pit?.phase === 'service';

/**
 * Fuel the crew puts in: enough to finish flat out without the afterburner on the normal map, a quarter
 * more for the afterburner, and a reserve. Never less than is in the tank already.
 */
export function crewFuel(pod) {
  const tank = fuelCapacity(pod);
  const flatOut = 2 * (tuning.fuelBurnIdle + tuning.fuelBurnDry) * buildOf(pod).fuel;
  const need = raceLaps * (1 - raceFraction(pod)) * trackInfo.dryLapSeconds * flatOut;
  return Math.min(tank, Math.max(pod.fuel, need * 1.25 + tank * 0.08));
}

/** Seconds a pod's crew takes over this much fuel and repair (integrity, summed over the parts), and over the jacks alone. */
const jackTime = (pod) => tuning.pitJackTime / crewDef(pod.crew).pace;
const workTime = (pod, fuel, repair) => jackTime(pod) + (fuel / tuning.pitFuelRate + repair / tuning.pitRepairRate) / crewDef(pod.crew).pace;

/** Seconds a stop would take the crew for this pod as it is now (not counting the pit lane itself). */
export function serviceTime(pod) {
  const fuelAdd = Math.max(0, crewFuel(pod) - pod.fuel);
  const repair = DAMAGE_PARTS.reduce((sum, p) => sum + (1 - pod.components[p].integrity), 0);
  return workTime(pod, fuelAdd, repair);
}

/** One step of the pit lane for a pod, after its physics step: the limiter, the stop in the box and the service. */
export function updatePit(pod, dt) {
  if (!pitLane) return;
  if (pod.route !== pitLane.id) { pod.pit = null; return; }
  if (pod.state !== 'racing') return;
  const T = tuning;
  if (inService(pod)) { serve(pod, dt); return; }
  // The limiter: anything over the pit lane speed limit is taken off, quickly but not in one step.
  const speed = pod.speed;
  if (inPitLimiter(pod) && speed > T.pitSpeed) {
    const keep = Math.max(T.pitSpeed / speed, Math.exp(-3 * dt));
    pod.vx *= keep; pod.vy *= keep;
  }
  // Into the boxes: the crew catches the pod and brings it to a stand, then gets to work.
  if (!pod.pit && pod.active && pod.routeIndex >= pitBox[0] && pod.routeIndex <= pitBox[1]) pod.pit = { phase: 'stopping' };
  if (pod.pit?.phase === 'stopping') {
    // Brought down steadily whatever the engines are doing, as if the crew had hold of it.
    const pit = pod.pit;
    pit.speed = Math.max(0, Math.min(pit.speed ?? speed, speed) - STOP_DECEL * dt);
    const keep = speed > 0 ? pit.speed / speed : 0;
    pod.vx *= keep; pod.vy *= keep; pod.angVel *= Math.exp(-6 * dt);
    if (pit.speed < 1.5) startService(pod);
  }
}

function startService(pod) {
  const tank = fuelCapacity(pod);
  const fuelAdd = Math.max(0, crewFuel(pod) - pod.fuel);
  const parts0 = Object.fromEntries(DAMAGE_PARTS.map((p) => [p, pod.components[p].integrity]));
  const repair = DAMAGE_PARTS.reduce((sum, p) => sum + (1 - parts0[p]), 0);
  const total = workTime(pod, fuelAdd, repair);
  pod.vx = pod.vy = pod.angVel = 0;
  pod.pit = { phase: 'service', time: 0, total, fuel0: pod.fuel, fuelAdd, parts0 };
  pod.pitStops = (pod.pitStops ?? 0) + 1;
  emit('pitIn', { pod, fuel: fuelAdd / tank, repair, total });
}

/** The crew at work: fuel and repairs go in steadily between jacking the pod up and setting it down. */
function serve(pod, dt) {
  const pit = pod.pit, jack = jackTime(pod);
  pit.time += dt;
  pod.vx = pod.vy = pod.angVel = 0;
  const work = Math.max(1e-3, pit.total - jack);
  const u = clamp((pit.time - jack / 2) / work, 0, 1);
  pod.fuel = pit.fuel0 + pit.fuelAdd * u;
  for (const p of DAMAGE_PARTS) pod.components[p].integrity = pit.parts0[p] + (1 - pit.parts0[p]) * u;
  for (const e of [pod.components.engineL, pod.components.engineR]) {
    e.heat *= Math.exp(-1.5 * dt);           // cooling hoses on the engines
    e.flameout = 0; e.stall = 0;
  }
  if (pit.time >= pit.total) {
    pod.pit = { phase: 'done', total: pit.total };
    emit('pitOut', { pod, total: pit.total });
  }
}

/**
 * Puts a pod in the middle of the pit boxes, serviced and ready to pull out: the start of a test run. The first lap
 * starts when it next crosses the line, so with the boxes past the line it goes round once first.
 */
export function leaveGarage(pod) {
  const index = Math.round((pitBox[0] + pitBox[1]) / 2), p = pitLane.pts[index];
  pod.reset(mainIndexFor(pitLane, index), 0);
  if (pod.progress >= 0) pod.progress -= lapSamples;
  Object.assign(pod, { x: p.x, y: p.y, heading: p.angle, route: pitLane.id, routeIndex: index, pit: { phase: 'done', total: 0 } });
}
