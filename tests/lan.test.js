/**
 * LAN race test. Starts the host's race room on a spare port, connects three players the way
 * browsers do, and checks the lobby, ready-up, race start, input, snapshots, AI fill, the AI taking
 * over a player who leaves, and that player getting their pod back when they reconnect.
 *
 *   npm test        (runs this after the simulation test)
 */
import http from 'node:http';
import WebSocket from 'ws';
import { startLanRace } from '../server/lanRace.js';
import { GRID, VERSION } from '../src/shared/config.js';
import { NET_PATH, packPod, unpackPod } from '../src/shared/netState.js';
import { Pod } from '../src/shared/pod.js';
import { pods } from '../src/shared/race.js';
import { PRESETS } from '../src/shared/podPresets.js';
import { TRACKS } from '../src/shared/tracks.js';
import { parseRange } from '../server/host.js';
import { existsSync, readFileSync } from 'node:fs';

const failures = [];
const check = (ok, what) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failures.push(what); };

check(JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version === VERSION, `the version the game shows (${VERSION}) is package.json's`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Snapshot packing: a pod survives the round trip.
{
  console.log('\n=== Snapshot packing ===');
  const a = new Pod({ id: 3, name: 'a', spec: PRESETS.Bluebird, color: 0, ai: {} });
  Object.assign(a, { x: 12.3456, y: -7.5, heading: 1.2, vx: 30, progress: 140, finished: true, finishTime: 160.25, crashCount: 2, z: 3.25, vz: -4, route: 1, routeIndex: 42 });
  a.components.engineL.afterburner = 1; a.components.engineR.heat = 0.7; a.levers.left = -0.5;
  a.components.engineR.integrity = 0.42; a.components.cockpit.integrity = 0.8;
  a.fuelMap = 'rich'; a.heatTarget = 0.65;
  a.state = 'dead'; a.touchSpeed = 41.5; a.fuelLean = -3.5;
  a.draft = 0.42; a.components.engineL.airBrake = 0.8; a.components.engineR.airBrake = 0.4; a.components.engineR.wash = 0.33; a.components.engineL.smoke = 0.25; a.components.engineL.stall = 0.125;
  const b = new Pod({ id: 3, name: 'b', spec: PRESETS.Bluebird, color: 0, ai: {} });
  unpackPod(b, JSON.parse(JSON.stringify(packPod(a))));
  check(b.x === 12.346 && b.y === -7.5 && b.finished && b.finishTime === 160.25 && b.crashCount === 2
    && b.components.engineL.afterburner === 1 && b.components.engineR.heat === 0.7 && b.levers.left === -0.5
    && b.components.engineR.integrity === 0.42 && b.components.cockpit.integrity === 0.8
    && b.z === 3.25 && b.vz === -4 && b.route === 1 && b.routeIndex === 42
    && b.fuelMap === 'rich' && b.heatTarget === 0.65
    && b.state === 'dead' && b.touchSpeed === 41.5 && b.fuelLean === -3.5
    && b.draft === 0.42 && b.components.engineL.airBrake === 0.8 && b.components.engineR.airBrake === 0.4 && b.components.engineR.wash === 0.33 && b.components.engineL.smoke === 0.25 && b.components.engineL.stall === 0.125,
    'pod state round trip');
}

// Music: every track has a playlist with files that exist, and the host serves byte ranges (audio seeks with them).
{
  console.log('\n=== Music ===');
  const music = new URL('../public/music/', import.meta.url);
  const playlist = JSON.parse(readFileSync(new URL('playlist.json', music), 'utf8'));
  check(playlist.menu?.length > 0, 'menu playlist has tracks');
  for (const t of TRACKS) check(playlist[t.music]?.length > 0, `${t.name} plays the ${t.music} playlist`);
  const files = Object.values(playlist).flat();
  check(files.every((f) => existsSync(new URL(f, music))), `all ${files.length} playlist files exist`);
  check(JSON.stringify(parseRange('bytes=100-199', 1000)) === '{"start":100,"end":199}', 'range: start-end');
  check(JSON.stringify(parseRange('bytes=900-', 1000)) === '{"start":900,"end":999}', 'range: start onwards');
  check(JSON.stringify(parseRange('bytes=-10', 1000)) === '{"start":990,"end":999}', 'range: last bytes');
  check(parseRange('bytes=1000-', 1000) === false && parseRange(undefined, 1000) === null && parseRange('bytes=0-1,5-6', 1000) === null, 'range: out of bounds / none / several');
}

/** A player connection that records what the host sends. */
function player(port, name, token = '', version = VERSION) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}${NET_PATH}`);
  const p = { ws, name, lobby: null, start: null, snaps: 0, lastSnap: null, welcome: null, error: null, closeCode: null };
  ws.on('close', (code) => { p.closeCode = code; });
  ws.on('message', (data) => {
    const msg = JSON.parse(data);
    if (msg.type === 'welcome') p.welcome = msg;
    if (msg.type === 'lobby') p.lobby = msg;
    if (msg.type === 'start') p.start = msg;
    if (msg.type === 'snap') { p.snaps++; p.lastSnap = msg; }
    if (msg.type === 'error') p.error = msg.text;
  });
  p.send = (msg) => ws.send(JSON.stringify(msg));
  p.opened = new Promise((r) => ws.on('open', r)).then(() =>
    p.send({ type: 'hello', token, version, name, pod: { name: 'Bluebird', spec: PRESETS.Bluebird } }));
  return p;
}
const podState = (p, podId) => p.lastSnap?.pods.find((a) => a[0] === podId);
async function waitFor(cond, ms = 8000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(20)) if (cond()) return true;
  return false;
}

const server = http.createServer();
startLanRace(server, { log: () => {} });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const { port } = server.address();

try {
  console.log('\n=== LAN race ===');
  const players = [player(port, 'Jason'), player(port, 'Jason'), player(port, 'Sam')];
  await Promise.all(players.map((p) => p.opened));
  const [a, b, c] = players;
  await waitFor(() => players.every((p) => p.lobby?.players.length === 3));
  const names = c.lobby.players.map((p) => p.name);
  check(names.join() === 'Jason,Jason 2,Sam', `lobby lists everyone with unique names (${names.join(', ')})`);
  check(c.lobby.aiFill.length === GRID.length - 3, `AI fills the other ${GRID.length - 3} places`);

  check(a.lobby.track === 'desert', 'lobby starts on the desert track');
  a.send({ type: 'ready', ready: true });
  await waitFor(() => c.lobby.players.find((p) => p.name === 'Jason').ready);
  // Picking a track tells everyone and un-readies them; a made-up track is ignored.
  b.send({ type: 'track', track: 'flats' });
  await waitFor(() => c.lobby.track === 'flats');
  check(c.lobby.track === 'flats' && !c.lobby.players.some((p) => p.ready), 'track pick reaches everyone and un-readies them');
  a.send({ type: 'track', track: 'nowhere' });
  b.send({ type: 'track', track: 'foundry' });
  await waitFor(() => c.lobby.track === 'foundry');
  check(c.lobby.track === 'foundry', 'unknown track ignored, real one taken');
  // AI difficulty works the same way: starts on Normal, a pick reaches everyone, nonsense is ignored.
  check(a.lobby.difficulty === 'normal', 'lobby starts with Normal AI');
  a.send({ type: 'difficulty', difficulty: 'impossible' });
  b.send({ type: 'difficulty', difficulty: 'hard' });
  await waitFor(() => c.lobby.difficulty === 'hard');
  check(c.lobby.difficulty === 'hard', 'AI difficulty pick reaches everyone, unknown one ignored');
  a.send({ type: 'ready', ready: true });
  b.send({ type: 'ready', ready: true });
  await sleep(200);
  check(a.lobby.state === 'lobby', 'race waits until everyone is ready');
  c.send({ type: 'setup', name: 'Sam', pod: { name: 'Rustbucket', spec: PRESETS.Rustbucket } });
  c.send({ type: 'ready', ready: true });
  await waitFor(() => a.lobby.state === 'starting');
  check(a.lobby.state === 'starting', 'countdown starts when all are ready');
  check(a.lobby.players.find((p) => p.name === 'Sam').pod === 'Rustbucket', 'pod choice shows in the lobby');

  check(await waitFor(() => players.every((p) => p.start)), 'race starts for everyone');
  check(players.every((p) => p.start.track === 'foundry'), 'race starts on the picked track');
  const roster = a.start.roster;
  check(roster.length === GRID.length && roster.filter((r) => r.human).length === 3, 'grid: 3 players + 3 AI');
  const podOf = (p) => roster.find((r) => r.playerId === p.welcome.playerId).id;
  check(await waitFor(() => players.every((p) => p.snaps > 5)), 'snapshots arrive');

  // Player A holds full throttle; player B sends nothing. After the countdown A should be well ahead.
  const full = { mode: 'linked', throttle: 1, steer: 0, left: 0, right: 0, full: true, cut: false, boost: false, recover: false };
  const sendFull = setInterval(() => a.send({ type: 'input', input: full }), 50);
  await waitFor(() => a.lastSnap.race[0] === 1, 6000);          // phase racing
  await sleep(2500);
  const speed = (p, id) => { const s = podState(p, id); return Math.hypot(s[4], s[5]); };
  const speedA = speed(a, podOf(a)), speedB = speed(a, podOf(b));
  check(speedA > 30 && speedA > speedB * 2, `input drives the pod (A ${speedA.toFixed(1)}, idle B ${speedB.toFixed(1)})`);
  const aiId = roster.find((r) => !r.human).id;
  check(speed(a, aiId) > 20, 'AI pods race');
  check(pods.filter((p) => !p.human).every((p) => p.ai.difficulty === 'hard'), 'AI drives at the difficulty picked in the lobby');

  // Away: the AI takes over B, then hands back.
  b.send({ type: 'away', away: true });
  await sleep(150);
  check(podState(b, podOf(b))[25] === 1, 'unfocused window: AI drives the pod');
  b.send({ type: 'away', away: false });
  await sleep(150);
  check(podState(b, podOf(b))[25] === 0, 'focused again: player drives');

  // Leaving with the afterburner held must not leave it held on return. B holds full + boost, leaves
  // (its tab stops sending), then comes back before sending any new input.
  const boost = { ...full, boost: true };
  b.send({ type: 'input', input: boost, away: false });
  await sleep(300);
  b.send({ type: 'away', away: true });
  await sleep(300);
  b.send({ type: 'away', away: false });
  await sleep(600);
  const idle = { ...full, throttle: 0, full: false };
  const bs = podState(b, podOf(b));
  check(bs[25] === 0 && bs[31] === 0 && bs[39] === 0, `back from away: player drives, afterburner out (${bs[31]}, ${bs[39]})`);
  // The away flag in input messages corrects a missed focus change.
  b.send({ type: 'input', input: idle, away: true });
  await sleep(150);
  check(podState(b, podOf(b))[25] === 1, 'away flag in input hands the pod to the AI');
  b.send({ type: 'input', input: idle, away: false });
  await sleep(150);
  check(podState(b, podOf(b))[25] === 0, 'and back');

  // C leaves mid-race: AI takes over. C reconnects with its token and gets the pod back.
  const token = c.welcome.token;
  c.ws.close();
  await sleep(200);
  check(podState(a, podOf(c))[25] === 1, 'player leaves: AI drives their pod');
  check(a.lobby.players.find((p) => p.name === 'Sam').connected === false, 'lobby shows them away');
  const c2 = player(port, 'Sam', token);
  await c2.opened;
  check(await waitFor(() => c2.start), 'rejoining player gets the race');
  // The handback shows in the next snapshot, which can land just after the start message.
  check(c2.welcome.playerId === c.welcome.playerId && await waitFor(() => podState(a, podOf(c))[25] === 0, 1000), 'rejoining player gets their pod back');

  // A late joiner watches.
  const d = player(port, 'Late');
  await d.opened;
  await waitFor(() => d.snaps > 2);
  check(!!d.start && !d.start.roster.some((r) => r.playerId === d.welcome.playerId) && d.snaps > 2, 'late joiner watches the race');

  // A page from another version (code updated without restarting the host) is turned away with a message.
  const old = player(port, 'Old', '', '0.2.3');
  await old.opened;
  check(await waitFor(() => old.closeCode != null) && old.closeCode === 4002 && /Restart the host/.test(old.error ?? '') && !old.welcome,
    `page from another version turned away ("${old.error}")`);

  // Everyone leaves: the race ends and the room goes back to the lobby.
  clearInterval(sendFull);
  for (const p of [a, b, c2]) p.ws.close();
  check(await waitFor(() => d.lobby?.state === 'lobby', 8000), 'empty race ends, back to the lobby');
  d.ws.close();
  await sleep(100);

  console.log('\n=== LAN tournament ===');
  // Four seated players and a fifth who watches. The four pick the tournament, race, then all leave
  // mid-race: the AI finishes it for them, it's scored, and the watcher sees the standings.
  const tp = ['Ann', 'Ben', 'Cal', 'Dee', 'Eve'].map((n) => player(port, n));
  await Promise.all(tp.map((p) => p.opened));
  const [ta, tb, , , te] = tp;
  await waitFor(() => tp.every((p) => p.lobby?.players.length === 5));
  tb.send({ type: 'mode', mode: 'tournament' });
  check(await waitFor(() => te.lobby.mode === 'tournament' && te.lobby.tournament?.round === 0),
    'tournament picked: everyone sees it');
  check(te.lobby.track === 'desert' && te.lobby.tournament.tracks.map((t) => t.id).join() === 'desert,foundry,flats',
    'series runs desert, foundry, flats');
  te.send({ type: 'mode', mode: 'race' });              // the watcher isn't seated, so can't change it
  ta.send({ type: 'track', track: 'flats' });           // and the series sets the track
  await sleep(200);
  check(te.lobby.mode === 'tournament' && te.lobby.track === 'desert', 'watcher cannot change the mode; track is fixed in a tournament');
  for (const p of tp.slice(0, 4)) p.send({ type: 'ready', ready: true });
  check(await waitFor(() => te.start), 'tournament race 1 starts');
  check(te.start.track === 'desert', 'race 1 is on the desert');
  await waitFor(() => te.snaps > 5);
  for (const p of tp.slice(0, 4)) p.ws.close();
  const t0 = Date.now();
  check(await waitFor(() => te.lobby?.state === 'lobby' && te.lobby.tournament?.round === 1, 15000), 'race scored when it ends');
  const view = te.lobby.tournament;
  console.log(`  (scored ${Date.now() - t0} ms after everyone left)`);
  const total = view.table.reduce((n, e) => n + e.points, 0);
  const outs = view.table.filter((e) => e.results[0]?.dnf).length;
  check(view.table.length === GRID.length && view.table.filter((e) => e.human).length === 4, 'table has every driver of race 1');
  check(view.table.every((e, i) => i === 0 || e.points <= view.table[i - 1].points), 'table sorted by points');
  check(total > 0 && view.table.some((e) => e.key === 'p:Ann'), `points awarded (${view.table.map((e) => `${e.name} ${e.points}`).join(', ')})`);
  check(outs > 0 || total === 10 + 8 + 6 + 5 + 4 + 3, 'every finisher scores 10-8-6-5-4-3');
  check(te.lobby.track === 'foundry' && !view.over, 'next race is on Foundry Canyon');
  te.send({ type: 'mode', mode: 'race' });              // now seated: switching back ends the tournament
  check(await waitFor(() => te.lobby.mode === 'race' && te.lobby.tournament === null), 'single race again ends the tournament');
  te.ws.close();
} finally {
  server.close();
}

if (failures.length) { console.error(`\nFAIL: ${failures.join(', ')}`); process.exit(1); }
console.log('\nPASS');
process.exit(0);
