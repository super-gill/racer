/**
 * Checks the desktop app: that it opens the game, keeps the career and settings in its save file (whatever port it
 * gets, and if the file is damaged), and brings a career over from a browser.
 *
 *   npm run test:app                      the app from the project folder
 *   npm run test:app "path/to/app"        a built one
 *
 * Uses saves folders of its own, never your career.
 */
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { _electron, chromium } from 'playwright-core';

const built = process.argv[2];
const PORT = 8231;
const CAREER = 'pod-proto.career.v2';
const data = mkdtempSync(path.join(os.tmpdir(), 'podracer-test-'));
const saveFile = path.join(data, 'saves.json');
let failed = 0;
const check = (name, ok, detail = '') => {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}${detail === '' ? '' : ` (${detail})`}`);
  if (!ok) failed++;
};
const saved = () => JSON.parse(readFileSync(saveFile, 'utf8'));

async function start() {
  const flags = process.platform === 'linux' ? ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  const app = await _electron.launch({
    ...(built ? { executablePath: path.resolve(built), args: flags } : { args: [...flags, '.'] }),
    env: { ...process.env, PODRACER_DATA: data, PORT: String(PORT) }, timeout: 90000,
  });
  running = app;
  const page = await app.firstWindow();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.setDefaultTimeout(60000);
  await page.waitForFunction(() => /** @type {any} */ (window).__dev);
  // It has drawn the game by now. Without a graphics card, drawing on would take the whole computer: stop it here.
  await page.evaluate(() => { for (const draw of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) WebGL2RenderingContext.prototype[draw] = () => {}; });
  return { app, page, errors };
}

const hangar = async (page) => {
  await page.click('#menu-career'); await page.locator('#hangar.show').waitFor();
  // The card about new messages: for later. It is deaf for a moment as it comes up.
  await page.evaluate(async () => { for (let b; (b = /** @type {any} */ (document.querySelector('#hangar-news [data-do="maillater"]'))); await new Promise((r) => { setTimeout(r, 50); })) b.click(); });
};

/** @type {any} */
let running = null;
try {
  let { app, page, errors } = await start();
  check('the app opens the game', (await page.textContent('#title-version')).includes('Prototype v'));
  check('with no way from the page into the computer', await page.evaluate(() => typeof (/** @type {any} */ (window).require) === 'undefined' && typeof (/** @type {any} */ (window).process) === 'undefined'));
  const workshop = await fetch(`http://localhost:${PORT}/workshop.html`);
  check('and serves it to a browser on this computer', workshop.ok);
  await page.goto(`http://localhost:${PORT}/workshop.html`);
  await page.waitForFunction(() => /** @type {any} */ (window).__workshop && document.querySelectorAll('#panel select').length > 5);
  await page.click('#btn-back');
  await page.waitForFunction(() => /** @type {any} */ (window).__dev);
  check('the workshop opens in it and comes back', true);
  await hangar(page);
  await page.locator('#hangar-tour.show').waitFor();
  await page.keyboard.press('Escape');               // a new pilot is shown round first: this ends the tour, the next one leaves
  await page.locator('#hangar-tour').waitFor({ state: 'hidden' });
  check('a new pilot is shown round the hangar', await page.locator('#hangar.show').count() === 1);
  await page.keyboard.press('Escape');
  await page.click('[data-page="home"] [data-go="settings"]');
  await page.evaluate(() => /** @type {any} */ (document.querySelector('[data-setting="hud"][data-value="0"]')).click());   // only the picked size shows
  check('the career and settings are in the save file', !!saved()[CAREER] && !!saved()['pod-proto.hud-size'], Object.keys(saved()).join(', '));
  check('and not in the window\'s own storage', await page.evaluate(() => localStorage.length) === 0);

  // Closing the window in the middle of a season race: it still counts (the last save happens as the page goes).
  await page.keyboard.press('Escape');
  await hangar(page);
  await page.evaluate(() => /** @type {any} */ (document.querySelector('#hangar-tags [data-tag="board"]')).click());
  await page.click('#hangar-panel [data-do="calgo"]');
  await page.click('#ready-go');                     // past the setup page: before that there is no race to settle
  await page.evaluate(() => /** @type {any} */ (window).__dev.fastForward(8));
  const before = JSON.parse(saved()[CAREER]).season;
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].close(); });
  await app.close().catch(() => {});
  const after = JSON.parse(saved()[CAREER]).season;
  check('closing the window mid-race still settles the race', after.at > before.at || (after.run?.t.round ?? 0) > (before.run?.t.round ?? 0));
  check('no errors in the app', !errors.length, errors.join(' | '));

  // Another program on the port, and a save file cut short.
  const mark = JSON.parse(saved()[CAREER]);
  const credits = mark.credits = 4321;
  writeFileSync(saveFile, JSON.stringify({ ...saved(), [CAREER]: JSON.stringify(mark) }));
  // The first port is taken on IPv6 only, which Windows lets another program share, and the second as usual.
  const occupy = (host, port) => new Promise((resolve, reject) => {
    const server = http.createServer((_, res) => res.end('something else'));
    server.once('error', reject);
    server.listen(port, host, () => resolve(server));
  });
  const others = [await occupy('::1', PORT).catch(() => occupy('0.0.0.0', PORT)), await occupy('0.0.0.0', PORT + 1)];
  ({ app, page, errors } = await start());
  check('the career is there on another port too', page.url().includes(String(PORT + 2)) && (await page.textContent('#menu-career')).includes(`${credits} cr`), page.url());
  await app.close();
  for (const server of others) server.close();
  writeFileSync(saveFile, '{"pod-proto.career.v2": "{\\"v\\":2,\\"cre');
  ({ app, page, errors } = await start());
  check('a damaged save file falls back to the last good one', (await page.textContent('#menu-career')).includes(`${credits} cr`), await page.textContent('#menu-career'));
  check('and is kept aside', readdirSync(data).some((f) => f.startsWith('saves.broken-')));

  // Bringing a career over: the app opens a page in the browser; here a browser of ours stands in for it.
  await app.evaluate(({ shell }) => { shell.openExternal = async (url) => { /** @type {any} */ (globalThis).opened = url; }; });
  await page.click('[data-page="home"] [data-go="settings"]');
  await page.click('#menu-transfer');
  const url = await app.evaluate(async () => { for (let i = 0; i < 100 && !(/** @type {any} */ (globalThis).opened); i++) await new Promise((r) => { setTimeout(r, 50); }); return /** @type {any} */ (globalThis).opened; });
  const browser = await chromium.launch({ channel: 'chrome' });
  const tab = await browser.newPage();
  tab.setDefaultTimeout(60000);
  // If the page doesn't come up, say what it was waiting for.
  const waiting = new Set();
  tab.on('request', (req) => waiting.add(req.url()));
  tab.on('requestfinished', (req) => waiting.delete(req.url()));
  tab.on('requestfailed', (req) => { waiting.delete(req.url()); console.log(`  (failed: ${req.url()} ${req.failure()?.errorText})`); });
  const began = Date.now();
  await tab.goto(`http://localhost:${PORT}/transfer.html`).catch((err) => { throw new Error(`${err.message.split('\n')[0]} app at ${page.url()}, waiting for ${[...waiting].join(', ')}`); });
  console.log(`  (the browser's page took ${Date.now() - began} ms)`);
  await tab.waitForFunction(() => !document.getElementById('transfer-note').textContent.startsWith('Looking'));
  check('the page is no use without the app\'s secret', (await tab.textContent('#transfer-note')).includes('from the app'));
  const forged = await tab.evaluate(async () => (await fetch('/desktop-transfer', { method: 'POST', headers: { 'X-Transfer': 'x'.repeat(48) }, body: '{"pod-proto.track":"flats"}' })).status);
  check('nor can another page push a save in', forged === 403, String(forged));
  await tab.evaluate(([key, career]) => { localStorage.setItem(key, career); localStorage.setItem('pod-proto.track', 'flats'); }, [CAREER, JSON.stringify({ ...mark, credits: 777 })]);
  await tab.goto('about:blank');
  await tab.goto(url);
  await tab.locator('#transfer-go:not([hidden])').waitFor();
  check('the browser finds the career', (await tab.textContent('#transfer-note')).includes('777 cr'), await tab.textContent('#transfer-note'));
  await tab.click('#transfer-go');
  await tab.waitForFunction(() => document.getElementById('transfer-note').textContent.startsWith('Done'));
  await page.waitForFunction(() => document.getElementById('menu-career')?.textContent.includes('777 cr'));
  check('and it is in the app', JSON.parse(saved()[CAREER]).credits === 777);
  check('with a copy of the one it replaced', readdirSync(data).some((f) => f.startsWith('saves.before-transfer-')));
  await browser.close();
  const gone = app.waitForEvent('close');
  await page.click('#menu-quit');
  await gone;
  check('Quit closes the app', true);
} catch (err) {
  check('ran to the end', false, err.message);
} finally {
  await running?.close().catch(() => {});
  try { rmSync(data, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch (err) { console.log(`  (left ${data}: ${err.code})`); }
}
console.log(failed ? `\nFAIL: ${failed}` : '\nPASS');
process.exit(failed ? 1 : 0);
