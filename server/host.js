/**
 * The pod racer host: a small, dependency-free web server that serves the game and the Pod
 * Workshop to any browser on the local network, plus the LAN race room (lanRace.js) at /ws.
 *
 * Used by server.js (npm start, files read from disk) and launcher.js (the Windows .exe, files
 * built into the program). Either way it serves read-only from four folders and only answers
 * GET and HEAD.
 */
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { startLanRace } from './lanRace.js';

/** URL prefix to folder, relative to the project root. Anything outside these folders is never served. */
const ROUTES = [
  ['/vendor/three/', 'node_modules/three'],
  ['/shared/', 'src/shared'],
  ['/client/', 'src/client'],
  ['/', 'public'],
];

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.glb': 'model/gltf-binary',
  '.wasm': 'application/wasm',
};

/**
 * Maps a request path to a file path relative to the project root, with / separators, inside
 * one of the served folders. Null if it is not allowed.
 */
export function resolveFile(urlPath) {
  let decoded;
  try { decoded = decodeURIComponent(urlPath); } catch { return null; }
  // Backslashes are separators on Windows, so refuse them rather than let them slip past the check below.
  if (decoded.includes('\0') || decoded.includes('\\')) return null;
  for (const [prefix, folder] of ROUTES) {
    if (!decoded.startsWith(prefix)) continue;
    let relative = decoded.slice(prefix.length);
    if (relative === '' || relative.endsWith('/')) relative += 'index.html';
    const file = path.posix.normalize(`${folder}/${relative}`);
    // Refuse anything that escapes the folder, e.g. /../../secret.
    if (!file.startsWith(folder + '/')) return null;
    return file;
  }
  return null;
}

/** This machine's IPv4 addresses on the local network, for other players to type in. */
export function lanAddresses() {
  return Object.values(os.networkInterfaces()).flat()
    .filter((a) => a && a.family === 'IPv4' && !a.internal)
    .map((a) => a.address);
}

function send(res, status, text) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(text);
}

/**
 * Starts the host. files.open(relativePath) resolves to { size, pipe(res) } for a file, or
 * null if there is none. Resolves to the listening http server, or rejects with the listen
 * error (err.code 'EADDRINUSE' when the port is taken).
 */
export function startHost({ files, port, host = '0.0.0.0', log = console.log }) {
  const server = http.createServer(async (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
    const { pathname } = new URL(req.url, 'http://localhost');
    const file = resolveFile(pathname);
    if (!file) return send(res, 403, 'Forbidden');
    let found;
    try { found = await files.open(file); } catch { found = null; }
    if (!found) return send(res, 404, 'Not found');
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Content-Length': found.size,
      'Cache-Control': 'no-cache',             // always pick up code changes on refresh
    });
    if (req.method === 'HEAD') return res.end();
    found.pipe(res);
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      server.off('error', reject);
      server.on('error', (err) => log(String(err)));
      startLanRace(server, { addresses: lanAddresses(), port, log });
      resolve(server);
    });
  });
}
