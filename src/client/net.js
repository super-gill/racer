/**
 * LAN connection to the host. Sends this player's input and lobby choices, receives the lobby,
 * the race roster and snapshots, and plays the snapshots back a moment behind real time so pods move
 * smoothly between them.
 *
 * Snapshots are copied into the client's Pod objects (shared/race.js), and the host's events are
 * re-emitted into the local event list, so the HUD, effects and pod drawing work exactly as they do
 * in a solo race.
 */
import { NET_PATH, SNAPSHOT_RATE, SIM_TUNING_KEYS, unpackPod, unpackRace, unpackEvent, versionMismatchText } from '../shared/netState.js';
import { VERSION } from '../shared/config.js';
import { pods, race } from '../shared/race.js';
import { emit } from '../shared/events.js';
import { wrapAngle } from '../shared/utils.js';

const TOKEN_KEY = 'pod-proto.lan-token';     // per tab (sessionStorage), so a refresh gets your seat back
const INTERVAL = 1 / SNAPSHOT_RATE;
// Play back this far behind the host. Enough to cover snapshots arriving unevenly: Node's timers on
// Windows only fire every 15.6 ms, so the host sends in uneven bursts.
const DELAY = 0.05;
const OFFSET_WINDOW = 1;                     // seconds of arrivals used to judge the host's clock
const TELEPORT = 25;                         // don't slide a pod across a jump this big (respawns)

export const net = {
  ws: null,
  connected: false,
  playerId: null,
  joinAt: [],
  lobby: null,
  handlers: {},              // type -> fn(msg), set by main.js
  lastInputText: '',
  lastInputSent: 0,
};

/** Opens the connection. handlers: { welcome, lobby, start, end, tuning, close } */
export function connect(handlers, hello) {
  net.handlers = handlers;
  const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${NET_PATH}`;
  const ws = new WebSocket(url);
  net.ws = ws;
  ws.onopen = () => {
    net.connected = true;
    let token = '';
    try { token = sessionStorage.getItem(TOKEN_KEY) || ''; } catch { /* storage unavailable */ }
    send({ type: 'hello', token, version: VERSION, ...hello });
    send({ type: 'away', away: document.hidden || !document.hasFocus() });
  };
  ws.onmessage = (e) => {
    let msg;
    try { msg = JSON.parse(e.data); } catch { return; }
    if (net.error) return;
    if (msg.type === 'error') { fail(msg.text); return; }
    if (msg.type === 'snap') return receiveSnapshot(msg);
    if (msg.type === 'welcome' && msg.version !== VERSION) {
      // A host still running older (or newer) code sends snapshots this page would misread:
      // engines shown flamed out, parts wrecked. Stop here and say how to fix it.
      fail(versionMismatchText(typeof msg.version === 'string' ? `v${msg.version}` : 'an older version', `v${VERSION}`));
      return;
    }
    if (msg.type === 'welcome') {
      net.playerId = msg.playerId;
      net.joinAt = msg.joinAt || [];
      try { sessionStorage.setItem(TOKEN_KEY, msg.token); } catch { /* storage unavailable */ }
    }
    if (msg.type === 'lobby') net.lobby = msg;
    if (msg.type === 'start') resetPlayback();
    net.handlers[msg.type]?.(msg);
  };
  ws.onclose = (e) => {
    const wasConnected = net.connected;
    net.connected = false;
    net.handlers.close?.({ wasConnected, reason: e.reason, error: net.error });
  };

  /** The host and this page can't race together: show why and disconnect. */
  function fail(text) {
    net.error = text;
    ws.close();
  }
}

export function send(msg) {
  if (net.ws?.readyState === WebSocket.OPEN) net.ws.send(JSON.stringify(msg));
}

/**
 * Sends this player's input, and whether they are away (the AI drives while they are), when either
 * changes and at least 10 times a second while racing. Sending away every time means the host can't
 * be left thinking a player is away, or back, if a focus change is missed.
 */
export function sendInput(input, away, now) {
  const text = JSON.stringify([input, away]);
  if (text === net.lastInputText && now - net.lastInputSent < 100 && !input.recover) return;
  net.lastInputText = input.recover ? '' : text;
  net.lastInputSent = now;
  send({ type: 'input', input, away });
}

/** Simulation tuning values from the host. Only those keys; visual tuning stays this player's own. */
export function hostTuning(values) {
  return Object.fromEntries(SIM_TUNING_KEYS.filter((k) => typeof values?.[k] === 'number').map((k) => [k, values[k]]));
}

// ---------------------------------------------------------------- playback

const buffer = [];           // snapshots, oldest first: { t, race, pods: Map(id -> packed), events, fired }
const arrivals = [];         // recent [local arrival time, local minus host time]
let renderTime = null;       // host time being shown
let lastFrame = null;

function resetPlayback() {
  buffer.length = 0;
  arrivals.length = 0;
  renderTime = null;
  lastFrame = null;
}

/**
 * Local time minus host time, from the quickest arrival in the last second. Snapshots that arrive late
 * (a busy host, a slow frame, Wi-Fi) don't move it; it follows the host's clock within a second.
 */
function clockOffset() {
  let best = Infinity;
  for (const [, offset] of arrivals) best = Math.min(best, offset);
  return best;
}

/**
 * Advances the playback clock with real time, so pods move evenly frame to frame, and nudges its
 * speed by up to 10% to stay DELAY behind the host. Jumps only after a long stall (a hidden tab).
 */
function advanceClock(now) {
  const target = now - clockOffset() - DELAY;
  const dt = lastFrame == null ? 0 : Math.min(0.1, now - lastFrame);
  lastFrame = now;
  if (renderTime == null || Math.abs(target - renderTime) > 0.25) { renderTime = target; return; }
  const error = target - renderTime;
  renderTime += dt * (1 + Math.max(-0.1, Math.min(0.1, error * 2)));
}

export function receiveSnapshot(msg) {
  const now = performance.now() / 1000;
  arrivals.push([now, now - msg.t]);
  while (arrivals.length > 1 && arrivals[0][0] < now - OFFSET_WINDOW) arrivals.shift();
  if (buffer.length && msg.t <= buffer[buffer.length - 1].t) return;
  buffer.push({ t: msg.t, race: msg.race, pods: new Map(msg.pods.map((a) => [a[0], a])), events: msg.events, fired: false });
  if (buffer.length > 120) buffer.splice(0, buffer.length - 120);
}

/** True once at least one snapshot of the current race has arrived. */
export const hasSnapshots = () => buffer.length > 0;

/**
 * Copies the host's race, as it was a moment ago, into the local pods, and emits the host's events
 * in order as playback reaches them. Call once per frame before drawing.
 */
export function applySnapshots() {
  if (!buffer.length) return;
  advanceClock(performance.now() / 1000);

  // b: first snapshot at or after the playback time; a: the one before it.
  let bi = buffer.findIndex((s) => s.t >= renderTime);
  if (bi === -1) bi = buffer.length - 1;
  const b = buffer[bi], a = buffer[bi - 1] ?? b;
  const k = b.t > a.t ? Math.min(1, Math.max(0, (renderTime - a.t) / (b.t - a.t))) : 1;

  // Events up to and including b, in order.
  const byId = new Map(pods.map((p) => [p.id, p]));
  for (let i = 0; i <= bi; i++) {
    const s = buffer[i];
    if (s.fired) continue;
    s.fired = true;
    for (const packed of s.events) {
      const e = unpackEvent(packed, byId);
      if (e) emit(e.type, e);
    }
  }

  unpackRace(race, b.race);
  for (const pod of pods) {
    const pb = b.pods.get(pod.id);
    if (!pb) continue;
    unpackPod(pod, pb);
    const pa = a.pods.get(pod.id);
    if (!pa || k >= 1 || Math.hypot(pb[1] - pa[1], pb[2] - pa[2]) > TELEPORT) continue;
    pod.x = pa[1] + (pb[1] - pa[1]) * k;
    pod.y = pa[2] + (pb[2] - pa[2]) * k;
    pod.heading = wrapAngle(pa[3] + wrapAngle(pb[3] - pa[3]) * k);
    // Velocity, spin and acceleration too: the bank, pitch and pod rig read them every frame.
    pod.vx = pa[4] + (pb[4] - pa[4]) * k;
    pod.vy = pa[5] + (pb[5] - pa[5]) * k;
    pod.angVel = pa[6] + (pb[6] - pa[6]) * k;
    pod.forwardAccel = pa[7] + (pb[7] - pa[7]) * k;
    pod.z = pa[8] + (pb[8] - pa[8]) * k;                   // height in a jump (see packPod for the order)
  }

  // Keep a little history behind the playback point, drop the rest.
  if (bi > 4) buffer.splice(0, bi - 4);
}
