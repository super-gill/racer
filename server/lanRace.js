/**
 * The LAN race room. One lobby and one race at a time, run on the host.
 *
 * Players connect over a WebSocket, set their name and pod in the lobby and ready up. When every
 * seated player is ready, a short countdown runs and the race starts here on the host, using the same
 * simulation as a solo race. Up to MAX_HUMANS players are seated; AI drivers fill the rest of the grid.
 * Anyone else who connects watches and joins the next race.
 *
 * During a race the host steps the simulation at a fixed 120 steps per second, applies each player's
 * latest input to their pod, and sends everyone snapshots 60 times a second. A player who disconnects
 * mid-race is taken over by the AI, and gets their pod back if they reconnect from the same tab.
 *
 * The lobby can also run a tournament (shared/tournament.js): one race per track, with points. The
 * room keeps the table between races and the lobby shows it. Players can join between races (they
 * start on zero) and the next track is set by the series, not picked.
 */
import { performance } from 'node:perf_hooks';
import { randomUUID } from 'node:crypto';
import { WebSocketServer } from 'ws';
import { FIXED_DT, VERSION, AI_DRIVERS, GRID } from '../src/shared/config.js';
import { setupRace, simStep, finishField, standings, pods, race, IDLE_INPUT } from '../src/shared/race.js';
import { DEFAULT_DIFFICULTY, DIFFICULTIES, DIFFICULTY_NAMES } from '../src/shared/ai.js';
import { newTournament, nextTrack, scoreRace, standingsView, isOver, FINISH_FIELD_LIMIT } from '../src/shared/tournament.js';
import { CUPS, cupDef, isCupId } from '../src/shared/cups.js';
import { drainEvents } from '../src/shared/events.js';
import { tuning, TUNING_META } from '../src/shared/tuning.js';
import { versionMismatchText } from '../src/shared/netState.js';
import { sanitizeSavedPod } from '../src/shared/podPresets.js';
import { DEFAULT_TRACK, isTrackId, trackDef } from '../src/shared/tracks.js';
import {
  NET_PATH, MAX_HUMANS, SNAPSHOT_RATE, SIM_TUNING_KEYS,
  packPod, packRace, packEvent, sanitizeInput, sanitizeName,
} from '../src/shared/netState.js';

const LOBBY_COUNTDOWN = 3;            // seconds between everyone being ready and the race starting
const RESULTS_TIME = 10;              // seconds the finished race stays up before everyone returns to the lobby
const EMPTY_RACE_TIME = 3;            // seconds a race carries on with no players connected before it is ended
const MAX_CONNECTIONS = 16;
const STEPS_PER_SNAPSHOT = Math.round(1 / FIXED_DT / SNAPSHOT_RATE);
/** @type {Map<string, [number, number]>} */
const TUNING_LIMITS = new Map(TUNING_META.map(([, key, , min, max]) => [key, [min, max]]));

/**
 * Runs the race room on an http server. addresses: this machine's LAN addresses (shown in the
 * lobby so players can tell others where to join).
 * @param {import('node:http').Server} httpServer
 * @param {{ addresses?: string[], port?: number, log?: (text: string) => void }} [options]
 */
export function startLanRace(httpServer, { addresses = [], port, log = console.log } = {}) {
  const wss = new WebSocketServer({ server: httpServer, path: NET_PATH, maxPayload: 64 * 1024 });

  /** token -> player. Tokens are made per browser tab, so a refreshed tab gets its pod back. */
  const players = new Map();
  let nextPlayerId = 1;
  const room = {
    state: 'lobby',                   // 'lobby' | 'starting' | 'race'
    startTimer: 0,
    endTimer: 0,                      // counts down once the race is finished or empty
    roster: null,                     // what clients need to build the race's pods
    loop: null,
    track: DEFAULT_TRACK,             // track id for the next race (tracks.js), picked in the lobby
    mode: 'race',                     // 'race' (single race) | 'tournament'
    difficulty: DEFAULT_DIFFICULTY,   // how well the AI drives: 'easy' | 'normal' | 'hard' (shared/ai.js)
    cup: CUPS[0].id,                  // which cup (cups.js) a tournament runs
    tournament: null,                 // the series in progress when mode is 'tournament'
  };

  const send = (ws, msg) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg)); };
  const broadcast = (msg) => {
    const text = JSON.stringify(msg);
    for (const ws of wss.clients) if (ws.readyState === ws.OPEN) ws.send(text);
  };

  /** Connected players in join order; the first MAX_HUMANS race. */
  const connected = () => [...players.values()].filter((p) => p.ws).sort((a, b) => a.joinOrder - b.joinOrder);
  const seated = () => connected().slice(0, MAX_HUMANS);

  function lobbyMessage() {
    const seats = new Set(seated());
    const list = room.state === 'race'
      ? [...players.values()].sort((a, b) => a.joinOrder - b.joinOrder)
      : connected();
    const humans = room.state === 'race' ? room.roster.filter((r) => r.human).length : seats.size;
    return {
      type: 'lobby',
      state: room.state,
      track: room.track,
      mode: room.mode,
      difficulty: room.difficulty,
      tournament: room.tournament ? standingsView(room.tournament) : null,
      startIn: room.state === 'starting' ? room.startTimer : null,
      players: list.map((p) => ({
        id: p.id, name: p.name, pod: p.pod.name, ready: p.ready, connected: !!p.ws,
        seated: room.state === 'race' ? p.podId != null : seats.has(p),
      })),
      aiFill: AI_DRIVERS.slice(0, Math.max(0, GRID.length - Math.max(1, humans)))
        .map((d) => ({ name: d.name, pod: d.pod })),
    };
  }
  const sendLobby = () => broadcast(lobbyMessage());

  // ---------------------------------------------------------------- lobby

  /** Starts or cancels the lobby countdown when readiness changes. */
  function checkReady() {
    if (room.state === 'race') { sendLobby(); return; }
    const seats = seated();
    const allReady = seats.length > 0 && seats.every((p) => p.ready);
    if (allReady && room.state === 'lobby') {
      room.state = 'starting';
      room.startTimer = LOBBY_COUNTDOWN;
      ensureLoop();
    } else if (!allReady && room.state === 'starting') {
      room.state = 'lobby';
    }
    sendLobby();
  }

  // ---------------------------------------------------------------- race

  function startRace() {
    // Readying up after a finished series starts a new one.
    if (room.mode === 'tournament' && isOver(room.tournament)) startTournament();
    const seats = seated();
    const humanPods = setupRace(seats.map((p) => ({ name: p.name, spec: p.pod.spec })), room.track, room.difficulty);
    drainEvents();
    for (const p of players.values()) { p.podId = null; p.input = IDLE_INPUT; p.recoverPending = false; }
    seats.forEach((p, i) => { p.podId = humanPods[i].id; });
    room.roster = pods.map((pod) => ({
      id: pod.id, name: pod.name, spec: pod.spec, human: pod.human,
      playerId: seats.find((p) => p.podId === pod.id)?.id ?? null,
    }));
    room.state = 'race';
    room.endTimer = 0;
    room.events = [];
    room.stepCount = 0;
    broadcast({ type: 'start', roster: room.roster, track: room.track, tuning: simTuning() });
    sendLobby();
    log(`LAN race started on ${trackDef(room.track).name} (AI ${DIFFICULTY_NAMES[room.difficulty]}): ${seats.map((p) => p.name).join(', ')} + ${pods.length - seats.length} AI`);
  }

  function endRace() {
    if (room.mode === 'tournament') scoreTournamentRace();
    room.state = 'lobby';
    room.roster = null;
    for (const [token, p] of players) {
      if (!p.ws) players.delete(token);
      else { p.ready = false; p.podId = null; }
    }
    if (room.tournament && !connected().length) startTournament();
    broadcast({ type: 'end' });
    sendLobby();
    log('LAN race over, back to the lobby');
  }

  function startTournament() {
    room.tournament = newTournament(cupDef(room.cup));
    room.track = nextTrack(room.tournament);
  }

  /**
   * The race is over: race the AI (and anyone still out on track) to the line, score it, and set the
   * next track. Takes a fraction of a second; the race is over, so nobody sees the pause.
   */
  function scoreTournamentRace() {
    finishField(FINISH_FIELD_LIMIT);
    drainEvents();
    const t = room.tournament;
    scoreRace(t, standings().map((pod) => {
      // Players are scored by name, so a refreshed tab (a new player id) keeps its points.
      return { key: `${pod.human ? 'p' : 'ai'}:${pod.name}`, name: pod.name, human: pod.human, dnf: pod.dnf };
    }));
    room.track = nextTrack(t) ?? t.tracks[0];
    const leader = standingsView(t).table[0];
    log(`${t.name} after race ${t.round} of ${t.tracks.length}: ${leader?.name} leads on ${leader?.points}`);
  }

  function raceStep() {
    const inputs = new Map();
    for (const p of players.values()) {
      if (p.podId == null || !p.ws) continue;
      inputs.set(p.podId, p.recoverPending ? { ...p.input, recover: true } : p.input);
      p.recoverPending = false;
    }
    simStep(FIXED_DT, inputs);
    for (const e of drainEvents()) room.events.push(packEvent(e));
    if (++room.stepCount % STEPS_PER_SNAPSHOT === 0) {
      broadcast({ type: 'snap', t: room.stepCount * FIXED_DT, race: packRace(race), pods: pods.map(packPod), events: room.events });
      room.events = [];
    }
  }

  // ---------------------------------------------------------------- loop

  let last = 0, accumulator = 0;
  function ensureLoop() {
    if (room.loop) return;
    last = performance.now();
    accumulator = 0;
    room.loop = setInterval(tick, 4);
  }

  function tick() {
    const now = performance.now();
    const dt = Math.min(0.25, (now - last) / 1000);   // after a stall, skip ahead rather than race to catch up
    last = now;

    if (room.state === 'starting') {
      const shown = Math.ceil(room.startTimer);
      room.startTimer -= dt;
      if (room.startTimer <= 0) startRace();
      else if (Math.ceil(room.startTimer) !== shown) sendLobby();     // tick the lobby countdown
      return;
    }
    if (room.state !== 'race') { clearInterval(room.loop); room.loop = null; return; }

    accumulator += dt;
    while (accumulator >= FIXED_DT) { raceStep(); accumulator -= FIXED_DT; }

    const anyoneHere = [...players.values()].some((p) => p.podId != null && p.ws);
    const over = race.phase === 'finished' || !anyoneHere;
    if (!over) { room.endTimer = 0; return; }
    if (room.endTimer === 0) room.endTimer = anyoneHere ? RESULTS_TIME : EMPTY_RACE_TIME;
    room.endTimer -= dt;
    if (room.endTimer <= 0) endRace();
  }

  // ---------------------------------------------------------------- tuning

  const simTuning = () => Object.fromEntries(SIM_TUNING_KEYS.map((k) => [k, tuning[k]]));

  function setTuning(key, value) {
    if (!SIM_TUNING_KEYS.includes(key) || typeof value !== 'number' || !Number.isFinite(value)) return;
    const [min, max] = TUNING_LIMITS.get(key) ?? [-Infinity, Infinity];
    tuning[key] = Math.min(max, Math.max(min, value));
    broadcast({ type: 'tuning', values: { [key]: tuning[key] } });
  }

  // ---------------------------------------------------------------- connections

  /**
   * The player's window lost or regained focus: the AI drives their pod while they're away. Either way
   * their held keys are dropped, so nothing they held when they left (afterburner, throttle) carries over.
   */
  function setAway(p, away) {
    const pod = room.state === 'race' && podFor(p);
    if (!pod || pod.autodrive === away) return;
    pod.autodrive = away;
    p.input = IDLE_INPUT;
    p.recoverPending = false;
  }

  function podFor(p) { return p.podId == null ? null : pods.find((pod) => pod.id === p.podId); }

  function handle(ws, msg) {
    if (msg.type === 'hello') {
      if (ws.player) return;
      // A page from a different version would read the snapshots wrong (for example after updating
      // the code without restarting the host). Turn it away with a message saying what to do.
      if (msg.version !== VERSION) {
        const theirs = typeof msg.version === 'string' ? `v${msg.version.slice(0, 16)}` : 'an older version';
        send(ws, { type: 'error', text: versionMismatchText(`v${VERSION}`, theirs) });
        ws.close(4002, 'Version mismatch');
        return;
      }
      // A tab that reconnects with its token gets its seat back. A duplicated tab carries the same
      // token while the original is still connected, so it becomes a new player instead.
      const token = typeof msg.token === 'string' ? msg.token.slice(0, 64) : '';
      let p = token && players.get(token);
      if (!p || p.ws) {
        const id = nextPlayerId++;
        p = { token: randomUUID(), id, joinOrder: id, ready: false, podId: null, input: IDLE_INPUT };
        players.set(p.token, p);
      }
      p.ws = ws;
      p.name = uniqueName(sanitizeName(msg.name), p);
      p.pod = sanitizeSavedPod(msg.pod);
      ws.player = p;
      send(ws, { type: 'welcome', playerId: p.id, token: p.token, version: VERSION, maxHumans: MAX_HUMANS,
        joinAt: addresses.map((ip) => `http://${ip}:${port}/`) });
      send(ws, { type: 'tuning', values: simTuning() });
      if (room.state === 'race') {
        send(ws, { type: 'start', roster: room.roster, track: room.track, tuning: simTuning() });
        const pod = podFor(p);
        if (pod) pod.autodrive = false;               // back in their seat
      }
      log(`${p.name} joined`);
      checkReady();
      return;
    }
    const p = ws.player;
    if (!p) return;
    switch (msg.type) {
      case 'setup':
        if (room.state === 'race' && p.podId != null) return;   // can't change pods mid-race
        p.name = uniqueName(sanitizeName(msg.name), p);
        p.pod = sanitizeSavedPod(msg.pod);
        sendLobby();
        break;
      case 'mode': {
        // Single race or a cup (msg.cup), picked like the track. Switching away from a cup ends it.
        const cup = isCupId(msg.cup) ? msg.cup : CUPS[0].id;
        if (room.state === 'race' || !seated().includes(p) || !['race', 'tournament'].includes(msg.mode)
          || (msg.mode === room.mode && (msg.mode === 'race' || cup === room.cup))) return;
        room.mode = msg.mode;
        room.cup = cup;
        if (room.mode === 'tournament') startTournament();
        else room.tournament = null;
        for (const other of players.values()) other.ready = false;
        log(`${p.name} picked ${room.mode === 'tournament' ? `the ${room.tournament.name}` : 'a single race'}`);
        checkReady();
        break;
      }
      case 'track':
        // Any seated player can change the track before the race. Everyone has to ready up again,
        // so nobody is started on a track they didn't see. In a tournament the series sets the track.
        if (room.state === 'race' || room.mode === 'tournament' || !seated().includes(p) || !isTrackId(msg.track) || msg.track === room.track) return;
        room.track = msg.track;
        for (const other of players.values()) other.ready = false;
        log(`${p.name} picked ${trackDef(room.track).name}`);
        checkReady();
        break;
      case 'difficulty': {
        // AI difficulty, picked like the track: everyone readies up again. Fixed once a tournament is under way.
        const t = room.tournament;
        const midSeries = !!t && t.round > 0 && !isOver(t);
        if (room.state === 'race' || midSeries || !seated().includes(p) || !Object.hasOwn(DIFFICULTIES, msg.difficulty) || msg.difficulty === room.difficulty) return;
        room.difficulty = msg.difficulty;
        for (const other of players.values()) other.ready = false;
        log(`${p.name} picked ${DIFFICULTY_NAMES[room.difficulty]} AI`);
        checkReady();
        break;
      }
      case 'ready':
        if (room.state === 'race') return;
        p.ready = msg.ready === true;
        checkReady();
        break;
      case 'input':
        if (typeof msg.away === 'boolean') setAway(p, msg.away);
        p.input = sanitizeInput(msg.input);
        if (p.input.recover) p.recoverPending = true;
        break;
      case 'away':
        setAway(p, msg.away === true);
        break;
      case 'tuning':
        setTuning(msg.key, msg.value);
        break;
    }
  }

  /** Several tabs on one machine share a saved name, so number the copies: Jason, Jason 2, ... */
  function uniqueName(name, self) {
    const taken = new Set([...players.values()].filter((p) => p !== self && p.name).map((p) => p.name));
    if (!taken.has(name)) return name;
    for (let n = 2; ; n++) {
      const candidate = `${name.slice(0, 13)} ${n}`;
      if (!taken.has(candidate)) return candidate;
    }
  }

  function drop(ws) {
    const p = ws.player;
    if (!p || p.ws !== ws) return;
    p.ws = null;
    p.ready = false;
    log(`${p.name} left`);
    const pod = podFor(p);
    if (room.state === 'race' && pod) pod.autodrive = true;   // the AI takes over until they come back
    else players.delete(p.token);
    // Everyone has gone: a tournament in the lobby starts again from race 1 for whoever comes next.
    if (room.state !== 'race' && room.tournament && !connected().length) startTournament();
    checkReady();
  }

  wss.on('connection', (/** @type {any} */ ws) => {
    if (wss.clients.size > MAX_CONNECTIONS) { ws.close(4001, 'Host is full'); return; }
    ws.alive = true;
    ws.on('pong', () => { ws.alive = true; });
    ws.on('message', (data) => {
      let msg;
      try { msg = JSON.parse(String(data)); } catch { return; }
      if (msg && typeof msg.type === 'string') handle(ws, msg);
    });
    ws.on('close', () => drop(ws));
    ws.on('error', () => {});
  });

  // Drop connections that have silently gone away (a laptop lid closed, Wi-Fi lost).
  const heartbeat = setInterval(() => {
    for (const ws of /** @type {Set<any>} */ (wss.clients)) {
      if (!ws.alive) { ws.terminate(); continue; }
      ws.alive = false;
      ws.ping();
    }
  }, 5000);
  wss.on('close', () => clearInterval(heartbeat));

  return wss;
}
