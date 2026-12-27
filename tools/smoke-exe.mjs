/**
 * Smoke test for the packaged host: node tools/smoke-exe.mjs [path to program]
 * (default the .exe in dist/). Starts it with LAN races on (--lan, mothballed for v1), without a browser, on a spare port, checks it serves the
 * game, the Workshop and Three.js, refuses files outside the served folders, and that two
 * players can join the LAN lobby, ready up and get race snapshots. Stops it afterwards.
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
import { GAME_FILE, GAME_TITLE, VERSION } from '../src/shared/config.js';
import { NET_PATH } from '../src/shared/netState.js';
import { PRESETS } from '../src/shared/podPresets.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const program = path.resolve(process.argv[2] || path.join(ROOT, 'dist', `${GAME_FILE}.exe`));
const PORT = 18080;
const base = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let failed = false;
function check(ok, what) {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) failed = true;
}

const host = spawn(program, ['--no-browser', '--lan'], { env: { ...process.env, PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'inherit'] });
let output = '';
host.stdout.on('data', (d) => { output += d; });

try {
  let up = false;
  for (let i = 0; i < 100 && !up; i++) {
    await sleep(200);
    up = await fetch(`${base}/`).then((r) => r.ok, () => false);
  }
  check(up, 'host answers');
  check(output.includes(`${GAME_TITLE} ${VERSION} host running`), 'shows the version and addresses');

  for (const [url, status] of [
    ['/', 200], ['/workshop.html', 200], ['/css/game.css', 200], ['/client/main.js', 200], ['/shared/config.js', 200],
    ['/vendor/three/build/three.module.js', 200], ['/vendor/three/examples/jsm/controls/OrbitControls.js', 200],
    ['/vendor/three/examples/jsm/utils/BufferGeometryUtils.js', 200], ['/vendor/three/examples/jsm/environments/RoomEnvironment.js', 200],
    ['/notices.txt', 200], ['/music/playlist.json', 200], ['/music/menu/sun-drenched-hangar-1.ogg', 200],
    ['/vendor/three/package.json', 404], ['/client/..%5C..%5Cpackage.json', 403], ['/nothing-here.js', 404],
  ]) {
    const res = await fetch(base + url);
    check(res.status === status, `${url} -> ${res.status}`);
  }

  const ranged = await fetch(`${base}/music/menu/sun-drenched-hangar-1.ogg`, { headers: { Range: 'bytes=0-99' } });
  check(ranged.status === 206 && (await ranged.arrayBuffer()).byteLength === 100, 'music answers byte ranges (seeking)');

  const players = ['Jason', 'Sam'].map((name) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}${NET_PATH}`);
    const p = { ws, lobby: null, start: null, snaps: 0 };
    ws.on('message', (data) => {
      const msg = JSON.parse(String(data));
      if (msg.type === 'lobby') p.lobby = msg;
      if (msg.type === 'start') p.start = msg;
      if (msg.type === 'snap') p.snaps++;
    });
    p.send = (msg) => ws.send(JSON.stringify(msg));
    p.opened = new Promise((r) => ws.on('open', r)).then(() =>
      p.send({ type: 'hello', token: '', version: VERSION, name, pod: { name: 'Bluebird', spec: PRESETS.Bluebird } }));
    return p;
  });
  await Promise.all(players.map((p) => p.opened));
  await sleep(500);
  check(players.every((p) => p.lobby?.players.length === 2), 'two players in the LAN lobby');
  for (const p of players) p.send({ type: 'ready', ready: true });
  await sleep(6000);
  check(players.every((p) => p.start && p.snaps > 30), `race started, snapshots arriving (${players.map((p) => p.snaps).join(', ')})`);
  for (const p of players) p.ws.close();
} finally {
  host.kill();
}

console.log(failed ? '\nFAIL' : '\nPASS');
process.exit(failed ? 1 : 0);
