/**
 * Pod racer host, run from the project folder with files read from disk (host.js does the work).
 *
 *   npm start                 listens on port 8080
 *   PORT=9000 npm start       another port (Windows PowerShell: $env:PORT=9000; npm start)
 *
 * The Windows .exe (npm run build:exe) starts the same host from launcher.js instead.
 */
import { startHost, lanAddresses } from './host.js';
import { diskFiles } from './diskFiles.js';

const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || '0.0.0.0';        // 0.0.0.0 = reachable from other machines on the network

try {
  await startHost({ files: diskFiles, port: PORT, host: HOST });
} catch (err) {
  if (err.code === 'EADDRINUSE') console.error(`Port ${PORT} is already in use. Try: PORT=8081 npm start`);
  else console.error(err);
  process.exit(1);
}

console.log('Pod racer host running.');
console.log(`  This machine:   http://localhost:${PORT}/`);
for (const ip of lanAddresses()) console.log(`  Other machines: http://${ip}:${PORT}/`);
console.log(`  Pod Workshop:   /workshop.html`);
console.log('Everyone who opens the address can join the LAN race lobby.');
console.log('Press Ctrl+C to stop.');
