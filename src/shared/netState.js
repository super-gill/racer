/**
 * LAN protocol helpers, shared by the Node host and the browser client so both sides always agree.
 *
 * The host runs the race and sends snapshots: race state plus one packed array per pod. Clients copy
 * them into their own Pod objects, so the HUD, results and pod drawing code read the same fields as in
 * a solo race. Clients send only their raw input (see readLocalInput in client/input.js).
 *
 * Messages are JSON. Host to client:
 *   welcome   playerId, token (to reconnect with), version, maxHumans, joinAt (addresses for other machines)
 *   lobby     state ('lobby' | 'starting' | 'race'), track (id, tracks.js), startIn, players, aiFill
 *   start     roster: [{ id, name, spec, human, playerId }], track, tuning
 *   snap      t (host race clock, seconds), race: [phase, countdown, time], pods: [packed], events: [packed]
 *   tuning    values (host's simulation tuning)
 *   end       race is over, back to the lobby
 *   error     text (then the host closes the connection, e.g. when the page and host versions differ)
 * Client to host:
 *   hello     token, version, name, pod: { name, spec }
 *   setup     name, pod: { name, spec }
 *   ready     ready (true / false)
 *   track     track (id): pick the track for the next race (seated players, in the lobby)
 *   input     input (raw input, see IDLE_INPUT in race.js), away (optional, as below)
 *   away      away (true while the player's window isn't focused: the AI drives their pod)
 *   tuning    key, value (one simulation tuning value)
 */
import { TUNING_DEFAULTS } from './tuning.js';
import { FUEL_MAPS } from './fuelMap.js';
import { sanitizeHeatTarget } from './flaps.js';
import { wrapAngle } from './utils.js';

export const NET_PATH = '/ws';
export const MAX_HUMANS = 4;
export const SNAPSHOT_RATE = 60;               // snapshots per second sent by the host

/**
 * Tuning that only changes how things look on one screen. Each player keeps their own;
 * everything else is the host's and is the same for everyone in a LAN race.
 */
export const LOCAL_TUNING_KEYS = new Set(['hoverHeight', 'bobAmount', 'bankAmount', 'podSway', 'engineShake', 'engineRoll', 'turnRoll', 'headMovement', 'cameraHeight', 'cameraZoomWithSpeed',
  'mouseSensitivity', 'mouseDeadZone', 'mouseSelfCentre', 'padDeadZone', 'padTriggerDead', 'padThrottleRate', 'padMatchBand', 'padCurve', 'padIdleTurn', 'padRawTurn']);
export const SIM_TUNING_KEYS = Object.keys(TUNING_DEFAULTS).filter((k) => !LOCAL_TUNING_KEYS.has(k));

const STATES = ['racing', 'crashed', 'dead'];
const PHASES = ['countdown', 'racing', 'finished'];
const ENGINE_FIELDS = ['heat', 'flameout', 'spool', 'power', 'reverser', 'afterburner', 'thrust', 'integrity'];
const FLAP_FIELDS = ['flapPos', 'flapSensed'];   // per engine, packed last so the older fields keep their places
const AERO_FIELDS = ['wash', 'smoke', 'stall', 'airBrake'];   // per engine (aero.js), packed after everything older
const GIVE_PARTS = ['engineL', 'engineR', 'cockpit'];   // pod.give (podGive.js)
const PIT_PHASES = ['stopping', 'service', 'done'];   // pod.pit.phase (pits.js)

/** Rounds to 3 decimals, enough for drawing, and keeps the JSON short. Infinity (crash timers) becomes null. */
const r3 = (v) => (Number.isFinite(v) ? Math.round(v * 1000) / 1000 : null);

export const packRace = (race) => [PHASES.indexOf(race.phase), r3(race.countdown), r3(race.time)];
export function unpackRace(race, a) {
  race.phase = PHASES[a[0]] ?? 'countdown';
  race.countdown = a[1];
  race.time = a[2];
}

/** One pod's state as a flat array. Field order must match unpackPod. */
export function packPod(pod) {
  const { engineL, engineR } = pod.components;
  return [
    pod.id, r3(pod.x), r3(pod.y), r3(pod.heading), r3(pod.vx), r3(pod.vy), r3(pod.angVel), r3(pod.forwardAccel),
    r3(pod.z), r3(pod.vz), pod.route, pod.routeIndex,
    STATES.indexOf(pod.state), r3(pod.ghostTimer), r3(pod.fuel),
    r3(pod.progress), pod.trackIndex, pod.highestLine, r3(pod.lapStart), r3(pod.bestLap),
    pod.finished ? r3(pod.finishTime) : null, pod.dnf, pod.crashCount,
    r3(pod.levers.left), r3(pod.levers.right), pod.autodrive ? 1 : 0,
    ...ENGINE_FIELDS.map((f) => r3(engineL[f])),
    ...ENGINE_FIELDS.map((f) => r3(engineR[f])),
    r3(pod.components.cockpit.integrity),
    ...FLAP_FIELDS.map((f) => r3(engineL[f])),
    ...FLAP_FIELDS.map((f) => r3(engineR[f])),
    FUEL_MAPS.indexOf(pod.fuelMap), pod.heatTarget == null ? null : r3(pod.heatTarget),
    r3(pod.topSpeed), pod.trapSpeed == null ? null : r3(pod.trapSpeed),
    r3(pod.draft),
    ...AERO_FIELDS.map((f) => r3(engineL[f])),
    ...AERO_FIELDS.map((f) => r3(engineR[f])),
    // Open courses: rough ground, a missed gate's penalty, the pit stop (pits.js).
    r3(pod.rough ?? 0), r3(pod.penalty ?? 0), pod.gatesMissed ?? 0, pod.pitStops ?? 0,
    pod.pit ? PIT_PHASES.indexOf(pod.pit.phase) : -1, r3(pod.pit?.time ?? 0), r3(pod.pit?.total ?? 0),
    r3(pod.water), r3(pod.waterFlow), r3(pod.touchSpeed), r3(pod.fuelLean),
    ...GIVE_PARTS.map((p) => r3(pod.give[p].y)), r3(pod.kick.caught), r3(pod.kick.rest), pod.kick.among ? 1 : 0,
  ];
}

/** Copies a packed array into a client-side Pod. */
export function unpackPod(pod, a) {
  let i = 1;
  pod.x = a[i++]; pod.y = a[i++]; pod.heading = a[i++];
  pod.vx = a[i++]; pod.vy = a[i++]; pod.angVel = a[i++]; pod.forwardAccel = a[i++];
  pod.z = a[i++]; pod.vz = a[i++]; pod.route = a[i++]; pod.routeIndex = a[i++];
  pod.state = STATES[a[i++]] ?? 'racing';
  pod.ghostTimer = a[i++]; pod.fuel = a[i++];
  pod.progress = a[i++]; pod.trackIndex = a[i++]; pod.highestLine = a[i++];
  pod.lapStart = a[i++]; pod.bestLap = a[i++];
  const finishTime = a[i++];
  pod.finished = finishTime != null; pod.finishTime = finishTime;
  pod.dnf = a[i++]; pod.crashCount = a[i++];
  pod.levers.left = a[i++]; pod.levers.right = a[i++];
  pod.autodrive = a[i++] === 1;
  for (const engine of [pod.components.engineL, pod.components.engineR]) {
    for (const f of ENGINE_FIELDS) engine[f] = a[i++];
  }
  pod.components.cockpit.integrity = a[i++];
  for (const engine of [pod.components.engineL, pod.components.engineR]) {
    for (const f of FLAP_FIELDS) engine[f] = a[i++] ?? engine[f];
  }
  pod.fuelMap = FUEL_MAPS[a[i++]] ?? 'normal';
  pod.heatTarget = sanitizeHeatTarget(a[i++]);
  pod.topSpeed = a[i++] ?? 0;
  pod.trapSpeed = a[i++] ?? null;
  pod.draft = a[i++] ?? 0;
  for (const engine of [pod.components.engineL, pod.components.engineR]) {
    for (const f of AERO_FIELDS) engine[f] = a[i++] ?? 0;
  }
  pod.rough = a[i++] ?? 0; pod.penalty = a[i++] ?? 0; pod.gatesMissed = a[i++] ?? 0; pod.pitStops = a[i++] ?? 0;
  const phase = PIT_PHASES[a[i++]];
  const time = a[i++] ?? 0, total = a[i++] ?? 0;
  pod.pit = phase ? { phase, time, total } : null;
  pod.water = a[i++] ?? 0; pod.waterFlow = a[i++] ?? 0;
  pod.touchSpeed = a[i++] ?? Infinity;
  pod.fuelLean = a[i++] ?? 0;
  for (const p of GIVE_PARTS) pod.give[p].y = a[i++] ?? 0;
  pod.kick.caught = a[i++] ?? 0; pod.kick.rest = a[i++] ?? 0; pod.kick.among = a[i++] === 1;
}

/** Where pod.give starts in a packed pod, counted from its end. */
const GIVE_FROM_END = 6;

/** Between two packed states a pod slides, but not across a jump this big (units): that is a respawn. */
const TELEPORT = 25;

/** Moves a pod that has just been given state b (unpackPod) back to a share k of the way there from a, the state before it. */
export function blendPod(pod, a, b, k) {
  if (Math.hypot(b[1] - a[1], b[2] - a[2]) > TELEPORT) return;
  const mix = (i) => a[i] + (b[i] - a[i]) * k;       // see packPod for the order
  pod.x = mix(1); pod.y = mix(2);
  pod.heading = wrapAngle(a[3] + wrapAngle(b[3] - a[3]) * k);
  // Velocity, spin and acceleration too: the bank, pitch and pod rig read them every frame.
  pod.vx = mix(4); pod.vy = mix(5); pod.angVel = mix(6); pod.forwardAccel = mix(7);
  pod.z = mix(8);                                     // height in a jump
  GIVE_PARTS.forEach((p, i) => { pod.give[p].y = mix(a.length - GIVE_FROM_END + i); });
}

/** A simulation event with pod references replaced by pod ids. */
export function packEvent(e) {
  const out = {};
  for (const [k, v] of Object.entries(e)) out[k] = v && typeof v === 'object' && 'id' in v ? { podId: v.id } : (typeof v === 'number' ? r3(v) : v);
  return out;
}

/** The reverse of packEvent. podsById: Map of id to Pod. Returns null if a pod is unknown. */
export function unpackEvent(e, podsById) {
  const out = {};
  for (const [k, v] of Object.entries(e)) {
    if (v && typeof v === 'object' && 'podId' in v) {
      const pod = podsById.get(v.podId);
      if (!pod) return null;
      out[k] = pod;
    } else out[k] = v;
  }
  return out;
}

/**
 * What to tell a player whose page and host are different versions. The usual cause is pulling new
 * code while the host is still running the old code: the host only loads its code when it starts,
 * but pages always load the newest files. host, page: version labels such as 'v0.3.0'.
 */
export function versionMismatchText(host, page) {
  return `The host is running ${host} but this page is ${page}. Restart the host (Ctrl+C in its terminal, then npm start) and reload this page.`;
}

/** Raw input from the network, forced into the shape the simulation expects. */
export function sanitizeInput(input) {
  const axis = (v) => (v === 1 || v === -1 ? v : 0);
  const analogue = (v) => (Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);
  const hand = (v) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : null);
  return {
    mode: ['assisted', 'manual', 'mouse', 'sticks', 'sticksRaw'].includes(input?.mode) ? input.mode : 'linked',
    throttle: axis(input?.throttle), steer: axis(input?.steer),
    balance: analogue(input?.balance), leverL: analogue(input?.leverL), leverR: analogue(input?.leverR),
    left: axis(input?.left), right: axis(input?.right),
    full: input?.full === true, cut: input?.cut === true, boost: input?.boost === true,
    boostL: input?.boostL === true, boostR: input?.boostR === true, flapL: hand(input?.flapL), flapR: hand(input?.flapR),
    slideCatch: input?.slideCatch === true, airBrake: input?.airBrake === true, brakeL: Math.max(0, analogue(input?.brakeL)), brakeR: Math.max(0, analogue(input?.brakeR)), water: input?.water === true,
    recover: input?.recover === true,
    fuelMap: FUEL_MAPS.includes(input?.fuelMap) ? input.fuelMap : null,
    heatTarget: sanitizeHeatTarget(input?.heatTarget),
  };
}

/** A player name from the network: plain text, trimmed, at most 16 characters. */
export function sanitizeName(name) {
  const clean = typeof name === 'string' ? name.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 16) : '';
  return clean || 'Player';
}
