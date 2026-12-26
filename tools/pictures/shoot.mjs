/** Photographs machines with the game's own drawing code (machines.html). For tools/new-machines.mjs, and whatever else wants a picture. */
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright-core';

const root = new URL('../..', import.meta.url).pathname;
const types = { '.js': 'text/javascript', '.html': 'text/html' };

/** Opens the studio, hands it to work({ shoot, page }) and closes it again. shoot(spec, view) comes back with a JPEG as a data URL. */
export async function studio(/** @type {(tools: { shoot: (spec: any, view: any) => Promise<string>, page: import('playwright-core').Page }) => Promise<void>} */ work) {
  const server = createServer((q, r) => {
    try { const f = normalize(decodeURIComponent((q.url ?? '/').split('?')[0])), b = readFileSync(join(root, f)); r.writeHead(200, { 'content-type': types[extname(f)] ?? 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); }
  }).listen(0, '127.0.0.1');
  await new Promise((ok) => server.once('listening', ok));
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage();
    page.on('pageerror', (e) => console.log('ERROR', e.stack ?? e.message));
    page.on('console', (m) => m.type() === 'error' && console.log(m.text()));
    await page.goto(`http://127.0.0.1:${/** @type {any} */ (server.address()).port}/tools/pictures/machines.html`);
    await page.waitForFunction('window.ready', null, { timeout: 30000 });
    await work({ page, shoot: (spec, view) => page.evaluate(([s, v]) => /** @type {any} */ (window).shoot(s, v), [spec, view]) });
  } finally { await browser.close(); server.close(); }
}
