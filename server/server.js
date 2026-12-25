/**
 * The game's host, run from the project folder with files read from disk (host.js does the work).
 *
 *   npm start                 listens on port 8080
 *   npm start -- --lan        with LAN races, which are mothballed for v1 (MULTIPLAYER in config.js)
 *   PORT=9000 npm start       another port (Windows PowerShell: $env:PORT=9000; npm start)
 *
 * The Windows .exe (npm run build:exe) starts the same host from launcher.js instead.
 */
import { startHost, lanAddresses, LAN } from './host.js';
import { diskFiles } from './diskFiles.js';
import { GAME_TITLE } from '../src/shared/config.js';

const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || undefined;        // 0.0.0.0 = reachable from other machines on the network, the default with --lan

try {
  await startHost({ files: diskFiles, port: PORT, host: HOST });
} catch (err) {
  if (err.code === 'EADDRINUSE') console.error(`Port ${PORT} is already in use. Try: PORT=8081 npm start`);
  else console.error(err);
  process.exit(1);
}

console.log(`${GAME_TITLE} host running.`);
console.log(`  This machine:   http://localhost:${PORT}/`);
if (LAN) for (const ip of lanAddresses()) console.log(`  Other machines: http://${ip}:${PORT}/?lan`);
console.log(`  Frame Workshop: /workshop.html`);
if (LAN) console.log('Everyone who opens the address can join the LAN race lobby.');
console.log('Press Ctrl+C to stop.');
