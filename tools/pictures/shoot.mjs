/** Photographs machines with the game's own drawing code. node tools/pictures/shoot.mjs <out folder> <jobs.json>; a job: { id, file, eye, to, fov, w, h, part }. Prints each machine's size with --size. */
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright-core';
const root = new URL('../..', import.meta.url).pathname, [out, jobsFile] = process.argv.slice(2), jobs = JSON.parse(readFileSync(jobsFile, 'utf8'));
const types = { '.js': 'text/javascript', '.html': 'text/html' };
const server = createServer((q, r) => { try { const f = normalize(decodeURIComponent(q.url.split('?')[0])); const b = readFileSync(join(root, f)); r.writeHead(200, { 'content-type': types[extname(f)] ?? 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(0, '127.0.0.1');
await new Promise((ok) => server.once('listening', ok));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('ERROR', e.stack ?? e.message)); page.on('console', (m) => m.type() === 'error' && console.log(m.text()));
  await page.goto(`http://127.0.0.1:${/** @type {any} */ (server.address()).port}/tools/pictures/everyday.html`);
  await page.waitForFunction('window.ready', null, { timeout: 30000 });
  mkdirSync(out, { recursive: true });
  for (const { id, file, ...view } of jobs) writeFileSync(join(out, file), Buffer.from((await page.evaluate(([i, v]) => /** @type {any} */ (window).shoot(i, v), [id, view])).split(',')[1], 'base64'));
  if (process.argv.includes('--size')) for (const id of new Set(jobs.map((j) => j.id))) console.log(id, JSON.stringify(await page.evaluate((i) => /** @type {any} */ (window).size(i), id)));
} finally { await browser.close(); server.close(); }
