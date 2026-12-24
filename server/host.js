/**
 * The pod racer host: a small, dependency-free web server that serves the game and the Pod
 * Workshop to this computer's browser. With lan it answers the whole local network, and runs the LAN
 * race room (lanRace.js) at /ws.
 *
 * Used by server.js (npm start), desktop/main.js (the desktop app) and launcher.js (the browser
 * .exe, files built into the program). Each way it serves read-only from four folders and only answers
 * GET and HEAD.
 */
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { startLanRace } from './lanRace.js';
import { MULTIPLAYER } from '../src/shared/config.js';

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
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.glb': 'model/gltf-binary',
  '.wasm': 'application/wasm',
  '.ogg': 'audio/ogg',
};

/** Music doesn't change between code edits, so browsers may keep it for a day instead of fetching it again. */
const LONG_CACHE = new Set(['.ogg']);

/**
 * A single byte range from a Range header ("bytes=start-end", "bytes=start-" or "bytes=-suffix"),
 * as { start, end } inclusive. Null for no header or one this host doesn't do (several ranges),
 * false if it's out of bounds.
 */
export function parseRange(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header || '');
  if (!m || (m[1] === '' && m[2] === '')) return null;
  let start, end;
  if (m[1] === '') { start = Math.max(0, size - Number(m[2])); end = size - 1; }
  else { start = Number(m[1]); end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1); }
  if (start > end || start >= size) return false;
  return { start, end };
}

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

/** LAN races are mothballed (MULTIPLAYER in config.js), unless the host is started with --lan. */
export const LAN = MULTIPLAYER || process.argv.includes('--lan');

/** True if something already answers on this port of this computer. */
const answers = (port) => new Promise((resolve) => {
  const socket = net.connect({ host: '127.0.0.1', port });
  const done = (yes) => { socket.destroy(); resolve(yes); };
  socket.setTimeout(1000, () => done(false));
  socket.once('connect', () => done(true));
  socket.once('error', () => done(false));
});

/**
 * Starts the host. files.open(relativePath) resolves to { size, pipe(res, start, end) } for a
 * file (pipe sends bytes start to end inclusive, the whole file if they're left out), or null if
 * there is none. Answers single byte ranges, which audio needs to seek. Resolves to the listening http server, or rejects with the listen
 * error (err.code 'EADDRINUSE' when the port is taken).
 * @param {{ files: any, port: number, lan?: boolean, host?: string, log?: (text: string) => void,
 *   handle?: (req: http.IncomingMessage, res: http.ServerResponse) => boolean }} options
 *   lan: run the LAN race room. host: the address to listen on, normally the whole network with lan and only this computer without.
 *   handle: a first look at each request; true if it answered it (the desktop app's save transfer).
 */
export async function startHost({ files, port, lan = LAN, host = lan ? '0.0.0.0' : '127.0.0.1', log = console.log, handle }) {
  // Windows lets this computer's own address share a port with a program listening on all of them, so ask first.
  if (host === '127.0.0.1' && await answers(port)) throw Object.assign(new Error(`Port ${port} is already in use`), { code: 'EADDRINUSE' });
  const server = http.createServer(async (req, res) => {
    if (handle?.(req, res)) return;
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
    const { pathname } = new URL(req.url, 'http://localhost');
    const file = resolveFile(pathname);
    if (!file) return send(res, 403, 'Forbidden');
    let found;
    try { found = await files.open(file); } catch { found = null; }
    if (!found) return send(res, 404, 'Not found');
    const ext = path.extname(file).toLowerCase();
    const headers = {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Accept-Ranges': 'bytes',
      'Cache-Control': LONG_CACHE.has(ext) ? 'max-age=86400' : 'no-cache',   // always pick up code changes on refresh
    };
    const range = parseRange(req.headers.range, found.size);
    if (range === false) {
      res.writeHead(416, { 'Content-Range': `bytes */${found.size}` });
      return res.end();
    }
    if (range) {
      res.writeHead(206, { ...headers, 'Content-Length': range.end - range.start + 1, 'Content-Range': `bytes ${range.start}-${range.end}/${found.size}` });
      if (req.method === 'HEAD') return res.end();
      return found.pipe(res, range.start, range.end);
    }
    res.writeHead(200, { ...headers, 'Content-Length': found.size });
    if (req.method === 'HEAD') return res.end();
    found.pipe(res);
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      server.off('error', reject);
      server.on('error', (err) => log(String(err)));
      if (lan) startLanRace(server, { addresses: lanAddresses(), port, log });
      resolve(server);
    });
  });
}
