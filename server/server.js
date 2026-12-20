/**
 * Pod racer host, run from the project folder with files read from disk (host.js does the work).
 *
 *   npm start                 listens on port 8080
 *   PORT=9000 npm start       another port (Windows PowerShell: $env:PORT=9000; npm start)
 *
 * The Windows .exe (npm run build:exe) starts the same host from launcher.js instead.
 */
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHost, lanAddresses } from './host.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || '0.0.0.0';        // 0.0.0.0 = reachable from other machines on the network

/** Files from the project folder on disk. */
const diskFiles = {
  async open(relative) {
    const file = path.join(ROOT, ...relative.split('/'));
    const info = await stat(file);
    if (!info.isFile()) return null;
    return { size: info.size, pipe: (res, start, end) => createReadStream(file, { start, end }).pipe(res) };
  },
};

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
