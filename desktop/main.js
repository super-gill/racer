/**
 * The desktop app (Electron): the game in a window of its own, with the host inside, answering only
 * this computer (LAN races are mothballed: MULTIPLAYER in src/shared/config.js).
 *
 * The career and settings are in a save file (saves.js), not the window's browser storage, so they don't
 * depend on the port and are easy to back up.
 */
import { app, BrowserWindow, dialog, ipcMain, Menu, shell } from 'electron';
import { readFileSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHost } from '../server/host.js';
import { diskFiles } from '../server/diskFiles.js';
import { openSaves } from './saves.js';
import { createTransfer } from './transfer.js';
import { GAME_TITLE } from '../src/shared/config.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIRST_PORT = Number(process.env.PORT) || 8080;
const PORTS_TO_TRY = 10;

// A fixed folder, so saves survive a change of the game's name: never rename it. PODRACER_DATA: another one, for tests.
app.setPath('userData', process.env.PODRACER_DATA || path.join(app.getPath('appData'), 'PodRacer'));
const windowFile = path.join(app.getPath('userData'), 'window.json');

/** @type {BrowserWindow | null} */
let window = null;
let port = 0;
/** After a transfer the page still holds the old career: what it saves is ignored until it has reloaded. */
let stale = false;

/**
 * True if another program answers on this port over IPv6. The host listens on IPv4, and Windows lets the two share a
 * port, but the window's "localhost" tries IPv6 first and would open the other program.
 */
const takenOnIPv6 = (at) => new Promise((resolve) => {
  const socket = net.connect({ host: '::1', port: at });
  const done = (taken) => { socket.destroy(); resolve(taken); };
  socket.setTimeout(1000, () => done(false));
  socket.once('connect', () => done(true));
  socket.once('error', () => done(false));
});

async function startOnFreePort(handle) {
  for (port = FIRST_PORT; port < FIRST_PORT + PORTS_TO_TRY; port++) {
    if (await takenOnIPv6(port)) continue;
    try { return await startHost({ files: diskFiles, port, handle, log: () => {} }); } catch (err) { if (err.code !== 'EADDRINUSE') throw err; }
  }
  throw new Error(`Ports ${FIRST_PORT} to ${FIRST_PORT + PORTS_TO_TRY - 1} are all in use by other programs.`);
}

function windowState() {
  try {
    const s = JSON.parse(readFileSync(windowFile, 'utf8'));
    return { full: s.full === true, max: s.max === true };
  } catch { return { full: false, max: true }; }
}

function openWindow() {
  const origin = `http://localhost:${port}`, state = windowState();
  window = new BrowserWindow({
    width: 1280, height: 800, minWidth: 800, minHeight: 500, show: false, backgroundColor: '#14100c',
    title: GAME_TITLE, icon: path.join(HERE, 'icon.png'), fullscreen: state.full,
    webPreferences: { preload: path.join(HERE, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  if (state.max && !state.full) window.maximize();
  window.once('ready-to-show', () => window?.show());
  const contents = window.webContents;

  // Only the game's own pages open in here. Links elsewhere go to the browser.
  contents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  contents.on('will-navigate', (event, url) => { if (new URL(url).origin !== origin) event.preventDefault(); });
  contents.session.setPermissionRequestHandler((_, permission, answer) => answer(['pointerLock', 'fullscreen', 'clipboard-sanitized-write'].includes(permission)));

  contents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || input.isAutoRepeat) return;
    if (input.key === 'F11' || (input.alt && input.key === 'Enter')) { window?.setFullScreen(!window.isFullScreen()); event.preventDefault(); }
    if (input.key === 'F12' && !app.isPackaged) contents.toggleDevTools();
  });
  window.on('close', () => {
    try { writeFileSync(windowFile, JSON.stringify({ full: window?.isFullScreen(), max: window?.isMaximized() })); } catch { /* it opens maximised next time */ }
  });
  window.on('closed', () => { window = null; });
  window.loadURL(`${origin}/`);
}

async function main() {
  Menu.setApplicationMenu(null);               // its shortcuts (Ctrl+W, Ctrl+R) would clash with the driving keys
  const saves = openSaves(app.getPath('userData'));
  const transfer = createTransfer((entries) => {
    if (!saves.replace(entries)) return false;
    stale = true;
    window?.webContents.reload();
    window?.focus();
    return true;
  });
  // Only the game's window has the preload, but check who asks all the same.
  const ours = (event) => event.sender === window?.webContents;
  ipcMain.on('saves:load', (event) => { if (ours(event)) stale = false; event.returnValue = ours(event) ? saves.all() : {}; });
  ipcMain.on('saves:save', (event, key, value) => { event.returnValue = ours(event) && (stale || saves.save(key, value)); });
  ipcMain.handle('saves:transfer', async (event) => {
    if (!ours(event)) return '';
    if (port !== 8080 && !process.env.PORT) return 'Something else is using port 8080, where your browser career is. Close it, restart the app and try again';
    await shell.openExternal(`http://localhost:${port}${transfer.begin()}`);
    return 'Carry on in your browser';
  });
  ipcMain.on('quit', (event) => { if (ours(event)) window?.close(); });

  await startOnFreePort((req, res) => transfer.handle(req, res));
  openWindow();
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (window?.isMinimized()) window.restore(); window?.focus(); });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(main).catch((err) => { dialog.showErrorBox(`${GAME_TITLE} could not start`, err.message); app.quit(); });
}
