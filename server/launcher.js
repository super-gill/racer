/**
 * Entry point of the Windows .exe (npm run build:exe). Starts the host with the game's files
 * built into the program, then opens the game in the default browser.
 *
 *   WorkingTitle.exe              port 8080, or the next free one up to 8089
 *   WorkingTitle.exe --no-browser     don't open a browser (PORT works as with npm start)
 *   WorkingTitle.exe --lan            with LAN races, which are mothballed for v1 (MULTIPLAYER in config.js)
 *
 * If the game is already running on this machine it just opens the browser on that one.
 */
import { spawn } from 'node:child_process';
import http from 'node:http';
import { getAsset } from 'node:sea';
import { startHost, lanAddresses, LAN } from './host.js';
import { GAME_TITLE, VERSION } from '../src/shared/config.js';

const FIRST_PORT = Number(process.env.PORT) || 8080;
const PORTS_TO_TRY = 10;
const HOST = process.env.HOST || undefined;

/** The game's files, built into the .exe by tools/build-exe.mjs. The manifest lists them. */
function embeddedFiles() {
  const names = new Set(JSON.parse(getAsset('manifest.json', 'utf8')));
  const cache = new Map();
  return {
    async open(relative) {
      if (!names.has(relative)) return null;
      if (!cache.has(relative)) cache.set(relative, Buffer.from(getAsset(relative)));
      const data = cache.get(relative);
      return { size: data.length, pipe: (res, start = 0, end = data.length - 1) => res.end(data.subarray(start, end + 1)) };
    },
  };
}

/** True if this game's host already answers on the port (for example, the .exe opened twice). */
function gameAlreadyOn(port) {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port, path: '/shared/config.js', timeout: 1500 }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => resolve(res.statusCode === 200 && body.includes('export const VERSION')));
    });
    req.on('timeout', () => req.destroy());
    req.on('error', () => resolve(false));
  });
}

function openBrowser(url) {
  if (process.argv.includes('--no-browser')) return;
  const [cmd, args] = process.platform === 'win32' ? ['cmd.exe', ['/c', 'start', '', url]]
    : process.platform === 'darwin' ? ['open', [url]]
    : ['xdg-open', [url]];
  try {
    const child = spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: true });
    child.on('error', () => console.log(`Couldn't open a browser. Open ${url} yourself.`));
    child.unref();
  } catch {
    console.log(`Couldn't open a browser. Open ${url} yourself.`);
  }
}

/** Keeps the window open after an error, so the message can be read before it closes. */
function failAndWait(message) {
  console.error(message);
  console.error('Press Enter to close.');
  process.stdin.resume();
  process.stdin.once('data', () => process.exit(1));
}

async function main() {
  process.title = `${GAME_TITLE} host ${VERSION}`;
  const files = embeddedFiles();
  for (let port = FIRST_PORT; port < FIRST_PORT + PORTS_TO_TRY; port++) {
    try {
      await startHost({ files, port, host: HOST });
    } catch (err) {
      if (err.code !== 'EADDRINUSE') return failAndWait(`Couldn't start the host: ${err.message}`);
      if (await gameAlreadyOn(port)) {
        console.log(`${GAME_TITLE} is already running at http://localhost:${port}/ (in another window). Opening it.`);
        openBrowser(`http://localhost:${port}/`);
        setTimeout(() => process.exit(0), 3000);
        return;
      }
      continue;                              // something else has this port: try the next one
    }
    const url = `http://localhost:${port}/`, page = LAN ? `${url}?lan` : url;
    console.log(`${GAME_TITLE} ${VERSION} host running.`);
    console.log('');
    console.log(`  You:             ${page}`);
    const ips = LAN ? lanAddresses() : [];
    for (const ip of ips) console.log(`  Other players:   http://${ip}:${port}/?lan`);
    if (LAN && !ips.length) console.log('  Other players:   no network found, so solo only');
    console.log(`  Frame Workshop:  ${url}workshop.html`);
    console.log('');
    if (LAN) console.log('Everyone who opens the address can join the LAN race lobby.');
    if (LAN) console.log('If Windows asks about the firewall, allow private networks so others can join.');
    console.log('Close this window (or press Ctrl+C) to stop the host.');
    console.log('');
    openBrowser(page);
    return;
  }
  failAndWait(`Ports ${FIRST_PORT} to ${FIRST_PORT + PORTS_TO_TRY - 1} are all in use. Close something using them, or set PORT.`);
}

main().catch((err) => failAndWait(`Couldn't start the host: ${err.stack || err}`));
