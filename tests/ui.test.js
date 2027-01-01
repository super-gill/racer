/**
 * Checks the screens in a real browser: menus, the tutorial, settings, practice races, replays, engines scraping the ground, the race display, the cockpit view, the roll in turns, running out of fuel, water injection, a controller, the hangar,
 * several pods and a race for a legendary one, a season event, the calendar, a showdown, a championship on the road, the podium, coasting over the line on an empty tank, starting the career again, the LAN lobby and the workshop.
 *
 *   npm run test:ui          uses the Chrome (or Edge) installed on this computer, without showing it
 *   npm run test:ui -- --site   the website from npm run build:site, served as plain files in a subfolder, as GitHub Pages does
 *
 * It clicks and types like a player and reads what the page says. Races are run to the end with
 * __dev.fastForward, with the AI driving (?autodrive). Any error on a page fails the run.
 */
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const PORT = Number(process.env.UI_TEST_PORT) || 8197;
const SITE = process.argv.includes('--site');       // the built website, instead of the host
const HOME = `http://localhost:${PORT}/${SITE ? 'racer/' : ''}`;
const only = process.argv.slice(2).filter((a) => a !== '--site');   // names of the parts to run, or all of them
const LONGEST = ['pods', 'career', 'lesson'];        // the last of these starts first
const ALONE = ['lan'];                              // these wait until the rest are done: the host's race goes on in real time, whether or not its pages are being drawn
const AT_ONCE = 3;                                  // parts running side by side
const FPS = 15;                                     // of each page. Dropping under 10 slows the game's clock
// How long a page may take over one thing, in ms. All pages share one drawing process, and on GitHub's Windows machines it can hold every one of them up
// for the best part of a minute when several hangars open together. A page that is really stuck still fails.
const PATIENCE = 180000;
let failed = 0;
const check = (name, ok, detail = '') => {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}${detail === '' ? '' : ` (${detail})`}`);
  if (!ok) failed++;
};

async function launch() {
  // Software drawing: slow, but the same on every machine, with or without a graphics card.
  // Sound goes nowhere rather than to the machine's sound device: a build machine has none, and Chrome reports that as an error on the page.
  const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio', '--disable-audio-output', '--autoplay-policy=no-user-gesture-required'];
  for (const channel of ['chrome', 'msedge']) {
    try { return await chromium.launch({ channel, args }); } catch (err) { if (channel === 'msedge') throw err; }
  }
  return null;
}

/** From the calendar: lets the open races before the next event that scores go by, and signs up for that. How many there are is drawn with the season. */
async function skipOpens({ career, click }) {
  for (let i = 0; i < 40; i++) {
    const { season } = await career(), next = season.calendar.slice(season.at).find((e) => !e.duel);   // a rival's offer isn't raced until you take it
    if (!next.open) return;
    await click('#hangar-panel [data-do="calskip"]');
    await click('#hangar-panel .cal-ask [data-do="calyes"]');
  }
}

/**
 * Lets everything else go before the browser's drawing process. Without a graphics card it takes every core it
 * can get, and on Windows it runs above normal priority, which held up the game host and the pages for a minute at a time.
 */
async function drawLast(browser) {
  const session = await browser.newBrowserCDPSession();
  const { processInfo } = await session.send('SystemInfo.getProcessInfo');
  for (const { type, id } of processInfo) if (type === 'GPU') os.setPriority(id, os.constants.priority.PRIORITY_BELOW_NORMAL);
  await session.detach();
}

const SITE_TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.ogg': 'audio/ogg' };

/** Serves dist/site under /racer/ and nothing else, so a path that only works on the game's own host fails. */
async function startSite() {
  const root = fileURLToPath(new URL('../dist/site/', import.meta.url));
  await readFile(path.join(root, 'index.html')).catch(() => { throw new Error('No website in dist/site: run npm run build:site first'); });
  const server = http.createServer(async (req, res) => {
    const url = decodeURIComponent(new URL(req.url || '/', HOME).pathname);
    try {
      if (!url.startsWith('/racer/')) throw new Error('outside the site');
      const name = url.slice('/racer/'.length) || 'index.html';
      const body = await readFile(path.join(root, name));
      res.writeHead(200, { 'Content-Type': SITE_TYPES[path.extname(name)] || 'application/octet-stream' }).end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(PORT, () => resolve(null)); });
  return { kill: () => server.close() };
}

async function startServer() {
  if (SITE) return startSite();
  const server = spawn(process.execPath, ['server/server.js', '--lan'], { env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(HOME)).ok) return server; } catch { /* not up yet */ }
    await new Promise((r) => { setTimeout(r, 100); });
  }
  server.kill();
  throw new Error(`The host didn't start on port ${PORT}`);
}

/** A page of the game in a browser of its own (nothing saved), with the helpers the parts use. */
async function open(browser, path = '', errors = [], { fresh = false, mail = false } = {}) {
  const context = await browser.newContext({ viewport: { width: 960, height: 540 } });
  // Everything runs except the drawing itself, which is what takes the time without a graphics card.
  // The shaders are still built, so a broken one is still reported.
  await context.addInitScript((fps) => {
    // At full speed each page keeps more than one processor core busy, and new pages can't load in time.
    const nextFrame = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (draw) => window.setTimeout(() => nextFrame(draw), 1000 / fps);
    for (const gl of [WebGLRenderingContext, WebGL2RenderingContext]) {
      for (const draw of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) if (gl.prototype[draw]) gl.prototype[draw] = () => {};
    }
  }, FPS);
  // These pages are drawn slowly on purpose, which Automatic would take for a slow computer.
  await context.addInitScript(() => { try { localStorage.getItem('pod-proto.quality') ?? localStorage.setItem('pod-proto.quality', 'high'); } catch { /* not a page of the game */ } });
  // The tutorial is for someone new: every part but its own has had it.
  if (!fresh) await context.addInitScript(() => { try { localStorage.setItem('pod-proto.lessons', '{"flight":true,"tour":true}'); } catch { /* not a page of the game */ } });
  const page = await context.newPage();
  page.setDefaultTimeout(PATIENCE);
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(`${msg.text()} ${msg.location().url}`); });
  const go = async (to) => { await page.goto(HOME + to); await page.waitForFunction(() => window.__dev || document.title.includes('Workshop')); if (/menu=hangar/.test(to) && !fresh) await shown('#hangar'); };
  const text = async (sel) => (await page.locator(sel).textContent()).trim();
  /** Leaves the card about new messages for later. It is deaf for a moment as it comes up. */
  const noCard = () => page.evaluate(async () => { for (let b; (b = /** @type {any} */ (document.querySelector('#hangar-news [data-do="maillater"]'))); await new Promise((r) => { setTimeout(r, 50); })) b.click(); });
  const shown = async (sel) => { await page.locator(`${sel}.show`).waitFor(); if (sel === '#hangar' && !mail) await noCard(); };
  await go(path);
  const hidden = (sel) => page.waitForFunction((s) => !document.querySelector(s).classList.contains('show'), sel);
  const click = (sel) => page.locator(sel).first().click();
  const menuPage = (name) => shown(`.menu-page[data-page="${name}"]`);
  const toast = (part) => page.waitForFunction((p) => document.getElementById('toast').textContent.includes(p), part);
  const career = () => page.evaluate(() => JSON.parse(localStorage.getItem('pod-proto.career.v2')));
  /** Past the setup page that comes before a race, as it stands. */
  const ready = async () => { await shown('#ready-screen'); await click('#ready-go'); await hidden('#ready-screen'); await toGrid(); };
  /**
   * Presses a key if this is still up, and waits until the game has acted on it. Some screens go by themselves, so looking and pressing are one step:
   * an Escape meant for the grid would pause the race that has just begun, and an Enter meant for the finish would put the results away.
   */
  const tap = async (key, sel) => {
    await page.evaluate(([code, up]) => new Promise((done) => {
      if (document.querySelector(up)) for (const type of ['keydown', 'keyup']) document.body.dispatchEvent(new KeyboardEvent(type, { key: code, code, bubbles: true, cancelable: true }));
      requestAnimationFrame(() => requestAnimationFrame(() => done(null)));
    }), [key, `${sel}.show`]);
    await page.waitForTimeout(250);
  };
  /** On a race day: past everything before the race, qualifying too. */
  const toGrid = async () => {
    while (await page.locator('#day-screen.show').count()) await tap('Escape', '#day-screen');
  };
  /** Sets a setting, wherever its panel is: only the picked value shows on its line, so the rest can't be clicked on. */
  const setTo = (setting, value) => page.evaluate(([s, v]) => {
    const button = /** @type {any} */ (document.querySelector(`:is(#settings-panel, #ready-load) [data-setting="${s}"][data-value="${v}"]`));
    if (!button.classList.contains('on')) button.click();
  }, [setting, String(value)]);
  /** On a list in the hangar: clicks a line, which lights it, or goes there if it leads somewhere. id can be an ending: '$=:strip', or a beginning: '^=pod:'. */
  const line = (id) => click(`#hangar-panel .list-row[data-id${/^[$^]=/.test(id) ? `${id.slice(0, 2)}"${id.slice(2)}` : `="${id}`}"]`);
  /** And does something with it, by the button along the bottom. */
  const use = async (id, action) => { await line(id); await click(`#hangar-panel .list-foot [data-do="${action}"]`); };
  /** Runs the race on until the results are up. */
  const finish = async () => {
    if (await page.locator('#ready-screen.show').count()) await ready();
    for (let i = 0; i < 60; i++) {
      if (await page.evaluate(() => { __dev.fastForward(20); return __dev.race.phase === 'finished'; })) break;
    }
    // On a race day the finish and your tent come first.
    for (;;) {
      await page.waitForFunction(() => !!document.querySelector('#results-screen.show, #day-screen.show'));
      if (await page.locator('#results-screen.show').count()) return;
      await tap('Enter', '#day-screen');
    }
  };
  /** Enter, and again past the podium if there is one, until this is up. */
  const past = async (sel) => {
    await page.keyboard.press('Enter');
    for (;;) {
      await page.waitForFunction((s) => !!document.querySelector(`${s}.show, #podium-screen.show`), sel);
      if (await page.locator(`${sel}.show`).count()) { if (sel === '#hangar' && !mail) await noCard(); return; }
      await tap('Enter', '#podium-screen');
    }
  };
  return { page, context, go, text, shown, hidden, click, menuPage, toast, career, ready, finish, setTo, line, use, past };
}

/**
 * race.js with a watch on it: the race, its pods and the tuning must be at the start of every step just as the last one left
 * them. window.__guard has the steps taken and what changed in between (the first few). A race set up again starts afresh.
 */
function guardSteps(code) {
  const edit = (from, to) => { if (!code.includes(from)) throw new Error(`race.js has no "${from}" any more: update guardSteps in ui.test.js`); code = code.replace(from, to); };
  edit('export function simStep(', 'function unwatchedStep(');
  edit('export function resetRace() {', 'export function resetRace() {\n  guard.last = null;');
  return `${code}
const guard = window.__guard = { steps: 0, changed: [], last: null };
const picture = () => {
  const out = {};
  const walk = (path, v, depth) => {
    if (v === null || typeof v !== 'object') { if (typeof v !== 'function') out[path] = v; return; }
    if (v instanceof Pod && depth) { out[path] = 'pod ' + v.id; return; }
    for (const [k, inner] of Object.entries(v)) if (k !== '_build') walk(path + '.' + k, inner, depth + 1);
  };
  walk('race', race, 0); walk('tuning', tuning, 0);
  for (const pod of pods) walk('pod ' + pod.id, pod, 0);
  return out;
};
export function simStep(dt, inputs) {
  if (guard.last) {
    const now = picture();
    for (const k of new Set([...Object.keys(guard.last), ...Object.keys(now)])) {
      if (!Object.is(now[k], guard.last[k]) && guard.changed.length < 5) guard.changed.push(k + ' from ' + guard.last[k] + ' to ' + now[k] + ' before step ' + guard.steps);
    }
  }
  unwatchedStep(dt, inputs);
  guard.steps++;
  guard.last = picture();
}
`;
}

/** A made-up controller: the browser's own list of pads, replaced. `press` taps a button; `__pad` in the page moves the sticks. */
async function madeUpPad(page) {
  await page.evaluate(() => {
    const made = { index: 0, id: 'Test pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 18 }, () => ({ pressed: false, value: 0 })) };
    navigator.getGamepads = () => [window.__pad.on ? made : null];
    window.__pad = { on: true, axes: made.axes, set: (i, value) => { made.buttons[i] = { pressed: value > 0, value }; } };
  });
  const frames = () => page.evaluate(() => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done))); }));
  const press = async (i) => { for (const v of [1, 0]) { await page.evaluate(([b, value]) => __pad.set(b, value), [i, v]); await frames(); } };
  return { frames, press };
}

const parts = {
  async menus(browser, errors) {
    const { page, go, text, click, menuPage, setTo } = await open(browser, '', errors);
    await menuPage('home');
    check('the title page opens', (await text('#title-version')).includes('Prototype v'));
    check('there is no Multiplayer button', !await page.locator('#menu-multi').isVisible());
    for (const name of ['practice', 'settings', 'howto']) {
      await click(`[data-page="home"] [data-go="${name}"]`);
      await menuPage(name);
      await page.keyboard.press('Escape');
      await menuPage('home');
    }
    check('every menu page opens, and Esc goes back', true);

    await click('[data-page="home"] [data-go="settings"]');
    const picks = { control: 'linked', camera: 'north', hud: '0', alarms: '1', music: '0' };
    for (const [setting, value] of Object.entries(picks)) await setTo(setting, value);
    const lit = () => page.evaluate((names) => Object.fromEntries(names.map((n) => [n, document.querySelector(`[data-setting="${n}"].on`)?.dataset.value])), Object.keys(picks));
    check('a setting lights up when picked', JSON.stringify(await lit()) === JSON.stringify(picks), JSON.stringify(await lit()));
    await go('?menu=settings');
    await menuPage('settings');
    check('settings are still there after a reload', JSON.stringify(await lit()) === JSON.stringify(picks), JSON.stringify(await lit()));

    await go('');
    await click('[data-go="practice"]');
    await click('[data-mode="cup"]');
    await menuPage('setup');
    check('a cup lists its races', await page.locator('#setup-tracks .track-row').count() >= 3);
  },

  async release(browser, errors) {
    const { page, context, go, text, click, menuPage, setTo } = await open(browser, '', errors);
    const width = () => page.evaluate(() => document.getElementById('view').width);
    await click('[data-page="home"] [data-go="settings"]');
    const full = await width();
    await setTo('quality', 'low');
    check('Low draws fewer pixels', await width() < full * 0.75, `${await width()} of ${full} across`);
    await setTo('quality', 'auto');
    check('Automatic starts on High', await width() === full);
    await go('?solo&autodrive');
    await page.waitForFunction(() => localStorage.getItem('pod-proto.quality-auto') === 'low');
    check('and goes down by itself when races are slow', await width() < full * 0.75);

    await go('');
    await menuPage('home');
    await click('[data-page="home"] [data-go="feedback"]');
    check('the feedback page shows what it would pass on', /Version: \d[\s\S]*Graphics: [\s\S]*Career: 0 races/.test(await text('#feedback-details')));
    await context.route('https://github.com/**', (route) => route.fulfill({ body: 'the form' }));
    const [form] = await Promise.all([context.waitForEvent('page'), click('[data-action="feedback-form"]')]);
    check('and opens the form with it filled in', form.url().includes('/issues/new') && decodeURIComponent(form.url()).includes('Version: '));
    await form.close();

    await go('?solo');
    await page.waitForFunction(() => __dev.race.phase === 'racing');
    await page.evaluate(() => dispatchEvent(new Event('blur')));
    await page.locator('#pause-screen.show').waitFor();
    check('a race waits while you are in another window', true);

    await page.goto(`${HOME}about.html`);
    await page.waitForFunction(() => document.getElementById('name').textContent);
    const pictures = await page.evaluate(async () => Promise.all([...document.images].map(async (i) => [i.src, (await fetch(i.src)).ok])));
    check('the about page has its pictures', pictures.length >= 7 && pictures.every(([, ok]) => ok), pictures.filter(([, ok]) => !ok).join(', '));
    await click('.play');
    await page.waitForFunction(() => window.__dev);
    check('and a way to the game', page.url() === HOME, page.url());

    // A browser that keeps nothing.
    const shut = await browser.newContext();
    await shut.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } }));
    const bare = await shut.newPage();
    bare.on('pageerror', (err) => errors.push(err.message));
    await bare.goto(HOME);
    await bare.waitForFunction(() => /** @type {any} */ (window).__dev);
    check('it says so if the browser will not save', (await bare.locator('#title-notes').textContent()).includes('save'));
    await shut.close();
  },

  async replay(browser, errors) {
    const { page, text, shown, hidden, click, ready, finish } = await open(browser, '?solo&autodrive', errors);
    await finish();
    const real = () => page.evaluate(() => ({ pods: [...__dev.pods], order: document.getElementById('results-table').textContent.match(/\d\. [A-Z][a-z]+/g).join() }));
    const before = await page.evaluateHandle(() => __dev.pods.slice());
    const { order } = await real();
    const camera = await text('#mode-cam');
    await click('#results-replay');
    await hidden('#results-screen');
    await page.locator('#replay-bar').waitFor();
    check('the results offer the replay, which hides the race display', !await page.locator('#hud-top').isVisible() && !await page.locator('#minimap').isVisible());
    await page.waitForFunction(() => __dev.replay.time > 0.5 && __dev.replay.time < 60);
    check('it plays from the start, with stand-ins for the pods', await page.evaluate((b) => __dev.race.time < 60 && __dev.pods.length === b.length && !b.includes(__dev.pods[0]), before));
    const seek = (share) => page.evaluate((s) => { const el = document.getElementById('replay-seek'); el.value = String(Number(el.max) * s); el.dispatchEvent(new Event('input')); }, share);
    await page.keyboard.press('Space');
    await page.waitForFunction(() => document.getElementById('replay-play').textContent === 'Play');
    await seek(0.5);
    await page.waitForFunction(() => __dev.replay.time > __dev.replay.length * 0.49);
    const at = await page.evaluate(() => __dev.replay.time);
    await page.waitForTimeout(400);
    check('it pauses, and jumps to the middle', await page.evaluate(() => __dev.replay.time) === at, at);
    await page.keyboard.press('ArrowLeft');
    await page.waitForFunction((t) => Math.abs(__dev.replay.time - (t - 5)) < 0.1, at);
    await page.keyboard.press('ArrowDown');
    await page.waitForFunction(() => document.getElementById('replay-speed').textContent === '0.5x');
    check('it skips and slows down', true);
    const views = new Set([await text('#replay-camera')]);
    for (let i = 0; i < 7; i++) {
      const was = await text('#replay-camera');
      await page.keyboard.press('c');
      await page.waitForFunction((w) => document.getElementById('replay-camera').textContent !== w, was);
      views.add(await text('#replay-camera'));
    }
    check('C goes through the cameras', views.size === 7 && views.has('Trackside') && views.has('Ground') && views.has('Cockpit'), [...views].join(', '));
    const lens = (name) => page.waitForFunction((n) => document.getElementById('replay-lens').textContent === n, name);
    await lens('Auto lens');
    for (const [key, end] of [[']', '400 mm'], ['[', '12 mm']]) {
      for (let i = 0; i < 12 && await text('#replay-lens') !== end; i++) {
        const was = await text('#replay-lens');
        await page.keyboard.press(key);
        await page.waitForFunction((w) => document.getElementById('replay-lens').textContent !== w, was);
      }
      await lens(end);
    }
    await page.keyboard.press('l');
    await lens('Auto lens');
    check('the lens goes from long to wide, and back to the camera\'s own', true);
    const who = await text('#replay-who');
    await page.keyboard.press('Tab');
    await page.waitForFunction((w) => document.getElementById('replay-who').textContent.split(' ')[0] !== w.split(' ')[0], who);
    check('Tab goes to the next pod', true);
    await page.keyboard.press('h');
    await page.locator('#replay-bar').waitFor({ state: 'hidden' });
    check('H clears the screen', !await page.locator('.hud:visible').count());
    await page.keyboard.press('h');
    await page.locator('#replay-bar').waitFor();
    await seek(1);
    await page.waitForFunction(() => __dev.replay.time > __dev.replay.length - 0.1);
    await page.keyboard.press('Escape');
    await shown('#results-screen');
    check('leaving it brings back the race as it was', await page.evaluate((b) => b.every((pod, i) => __dev.pods[i] === pod) && !__dev.replay, before) && (await real()).order === order);
    check('and the camera you race with', await text('#mode-cam') === camera, camera);
    // Again, from the keyboard, and closing the page in the middle of it doesn't upset anything.
    await page.keyboard.press('i');
    await page.waitForFunction(() => __dev.replay);
    await page.evaluate(() => dispatchEvent(new Event('pagehide')));
    await shown('#results-screen');
    await page.keyboard.press('r');
    await hidden('#results-screen');
    check('a new race starts a new tape', await page.evaluate(() => __dev.race.phase === 'countdown'));
  },

  async race(browser, errors) {
    const { page, text, shown, hidden, click, menuPage, toast, ready, finish } = await open(browser, '?autodrive', errors);
    await click('[data-go="practice"]');
    await click('[data-mode="practice"]');
    await menuPage('setup');
    await click('[data-track="flats"]');
    await click('[data-difficulty="easy"]');
    await page.locator('#title-pod').selectOption({ index: 1 });
    await click('#setup-start');
    await hidden('#title-screen');
    await ready();
    check('a practice race starts on the track picked', await page.evaluate(() => __dev.track.count > 0 && __dev.pods.length === 6));
    const lap = await text('#hud-lap');
    check('the race display shows the lap', /^1\/\d/.test(lap), lap);
    await page.evaluate(() => __dev.fastForward(12));
    await page.waitForFunction(() => Number(document.getElementById('hud-spd').textContent) > 50);
    check('and the speed', true);
    for (const [key, says] of [['c', 'Camera'], ['v', 'Camera'], ['u', 'HUD size'], ['2', 'Fuel map'], ['l', 'larm'], ['n', 'Sound off']]) {
      await page.keyboard.press(key);
      await toast(says);
    }
    check('the race keys answer', true);
    await page.keyboard.press('t'); await shown('#tuning');
    await page.keyboard.press('t'); await hidden('#tuning');
    await page.keyboard.press('h'); await shown('#help-screen');
    await page.keyboard.press('h'); await hidden('#help-screen');
    await page.keyboard.press('p'); await shown('#pause-screen');
    const at = await page.evaluate(() => __dev.race.time);
    await page.waitForTimeout(400);
    check('P pauses the race', await page.evaluate(() => __dev.race.time) === at);
    await page.keyboard.press('p'); await hidden('#pause-screen');
    await page.keyboard.press('r');
    await page.waitForFunction(() => __dev.race.phase === 'countdown');
    check('R restarts it', true);
    await finish();
    check('the results come up, with no prize in practice', (await text('#results-pay')).startsWith('Free play'), await text('#results-pay'));
    await page.keyboard.press('Enter');
    await hidden('#results-screen');
    if (await page.locator('#podium-screen.show').count()) await page.keyboard.press('Enter');
    await page.waitForFunction(() => __dev.race.phase === 'countdown');
    await page.keyboard.press('p'); await shown('#pause-screen');
    await page.keyboard.press('q');
    await menuPage('home');
    check('Q leaves for the main menu', true);
  },

  /** The setup page before a race: what it offers, that it holds the race, and that it remembers. */
  async ready(browser, errors) {
    const { page, go, text, shown, hidden, click, menuPage, setTo } = await open(browser, '', errors);
    const toReady = async (mode, track) => {
      await click('[data-go="practice"]'); await click(`[data-mode="${mode}"]`); await menuPage('setup');
      await click(`[data-track="${track}"]`); await click('#setup-start'); await shown('#ready-screen');
    };
    const lit = (setting) => page.evaluate((s) => /** @type {any} */ (document.querySelector(`[data-setting="${s}"].on`))?.dataset.value, setting);
    await toReady('practice', 'flats');
    check('a race asks for its setup first, on Start', await page.evaluate(() => document.activeElement.id === 'ready-go'), await text('#ready-track'));
    await page.waitForTimeout(500);
    check('and waits for it', await page.evaluate(() => __dev.race.phase === 'countdown' && __dev.race.time === 0));
    check('the race display stays out of the way', !await page.locator('#hud-speed').isVisible());
    check('with a few lines to look over, and the rest out of the way', await page.locator('#ready-screen button.on:visible').count() === 4 && !await page.locator('#set-steer-circuit').isVisible(), String(await page.locator('#ready-screen button.on:visible').count()));
    // What the frame carries: it goes in as it is picked, with how far it goes said underneath.
    const load = () => page.evaluate(() => { const p = __dev.pods.find((q) => q.human); return { fuel: Math.round(p.fuel), map: p.fuelMap }; });
    const full = await text('#ready-outlook');
    check('a full load says what it leaves for the afterburner', full.startsWith('Enough for') && full.includes('seconds of afterburner'), full);
    if (process.env.LOAD_SHOT) { await page.focus('[data-setting="load-fuel"].on'); await page.screenshot({ path: process.env.LOAD_SHOT }); }
    await setTo('load-fuel', '0.8'); await setTo('load-map', 'rich');
    check('less fuel and a rich map go into the frame', JSON.stringify(await load()) === '{"fuel":80,"map":"rich"}', JSON.stringify(await load()));
    await setTo('load-fuel', '0.4');
    check('too little is said out loud', (await text('#ready-outlook')).includes('run dry'), await text('#ready-outlook'));
    await setTo('load-fuel', '0.8');
    await click('#set-more-open');
    check('only the steering amount for this track is there', await page.locator('#set-steer-circuit').isVisible() && !await page.locator('#set-steer-sprint').isVisible());
    await setTo('control', 'mouse'); await setTo('mouseDeadZone', '0.05'); await setTo('mouseSensitivity', '1.5');
    check('a dead zone and a sensitivity can be set', await page.evaluate(() => __dev.tuning.mouseDeadZone === 0.05 && __dev.tuning.mouseSensitivity === 1.5));
    await setTo('control', 'pad'); await setTo('pad-layout', 'sticks'); await setTo('padDeadZone', '0.2'); await setTo('padIdleTurn', '0.6');
    check('and the controller\'s, connected or not', await page.evaluate(() => __dev.tuning.padDeadZone === 0.2) && (await text('#set-control-note')).includes('No controller found'));
    if (process.env.READY_SHOT) await page.screenshot({ path: process.env.READY_SHOT });
    await page.keyboard.press('Escape'); await page.locator('#set-more-open').waitFor();
    check('Esc goes back from More settings, then to the menu', await page.locator('#ready-screen.show').count() === 1);
    await page.keyboard.press('Escape'); await menuPage('home');
    await go('');
    await toReady('practice', 'flats');
    check('the load is remembered for the track', JSON.stringify(await load()) === '{"fuel":80,"map":"rich"}', JSON.stringify(await load()));
    await page.keyboard.press('Escape'); await menuPage('home');
    await toReady('sprint', 'salt-dash');
    check('and another track has its own', (await load()).map === 'normal' && !await page.locator('[data-setting="load-water"]').count());
    check('all remembered next time', String(await Promise.all(['control', 'pad-layout', 'padDeadZone', 'padIdleTurn'].map(lit))) === 'pad,sticks,0.2,0.6');
    await click('#set-more-open');
    check('a sprint shows the sprint amount', !await page.locator('#set-steer-circuit').isVisible() && await page.locator('#set-steer-sprint').isVisible());
    await page.evaluate(() => { __dev.tuning.padDeadZone = 0.13; });
    await setTo('hud', '0');
    check('a value set with the tuning slider is shown as it is', (await lit('padDeadZone')) === '0.13');
    /** Down from here until it is back where it began: the lines it stops at. */
    const round = async () => {
      const at = () => page.evaluate(() => { const e = /** @type {any} */ (document.activeElement); return e.id || e.dataset.setting; }), first = await at(), stops = [];
      for (let i = 0; i < 25 && stops.at(-1) !== first; i++) {
        await page.keyboard.press('ArrowDown');
        await page.evaluate(() => new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)); }));
        if (await at() !== stops.at(-1)) stops.push(await at());
      }
      return stops;
    };
    const rest = await round();
    check('Down goes through every line of More settings', rest.includes('padCurve') && rest.includes('music') && rest.includes('set-more-back') && new Set(rest).size === rest.length, rest.join(' '));
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.activeElement.id === 'set-more-open');
    const few = await round();
    check('and through the few before it, round to Start', few.join(' ') === 'ready-leave ready-go load-fuel load-map control pad-layout camera set-more-open', few.join(' '));
    await page.evaluate(() => document.getElementById('ready-go').focus());
    await page.keyboard.press('Enter'); await hidden('#ready-screen');
    await page.waitForFunction(() => __dev.race.phase === 'racing');
    check('Enter starts the race', true);
    check('on the map that was picked', (await load()).map === 'normal');
    await page.keyboard.press('p'); await shown('#pause-screen');
    check('the pause screen has the same settings', await page.locator('#pause-screen [data-setting="padDeadZone"]').count() > 0 && await page.evaluate(() => document.activeElement.id === 'pause-go'));
    if (process.env.PAUSE_SHOT) await page.screenshot({ path: process.env.PAUSE_SHOT });
    await page.keyboard.press('r');
    await page.waitForFunction(() => __dev.race.phase === 'countdown');
    check('a restart goes straight back to the grid', !await page.locator('#ready-screen.show').count() && !await page.locator('#pause-screen.show').count());
  },

  /** The two easier ways to steer, in a race alone on the salt. */
  async steering(browser, errors) {
    const { page, shown, hidden, click, menuPage, toast, text, ready } = await open(browser, '', errors);
    await click('[data-go="practice"]'); await click('[data-mode="practice"]'); await menuPage('setup');
    await click('[data-track="flats"]');
    await click('#setup-start');
    await hidden('#title-screen');
    await ready();
    const focusedSetting = () => page.evaluate(() => { const { setting, value } = /** @type {any} */ (document.activeElement).dataset; return `${setting}:${value}`; });
    check('a new player points the mouse to steer', (await text('#mode-ctrl')) === 'Mouse: point to steer', await text('#mode-ctrl'));
    // Everything here waits for the game, not the clock: a slow machine draws few frames a second.
    // On the road at speed with the levers at full. What it has turned since is __turned().
    const setOff = async () => {
      await page.evaluate(() => {
        const p = __dev.pods.find((q) => q.human), at = __dev.track.pts[p.trackIndex];
        __dev.race.countdown = 0;
        Object.assign(p, { x: at.x, y: at.y, heading: at.angle, vx: at.tx * 30, vy: at.ty * 30, angVel: 0, ghostTimer: 60 });
        window.__turned = () => Math.atan2(Math.sin(p.heading - at.angle), Math.cos(p.heading - at.angle));
      });
      await page.keyboard.down('Space');
      await page.waitForFunction(() => __dev.race.phase === 'racing' && __dev.pods.find((p) => p.human).levers.base === 1);
      await page.keyboard.up('Space');
    };
    // The game takes the mouse from its next frame on, so the first click can be too early.
    for (let i = 0; i < 20 && !await page.evaluate(() => document.pointerLockElement != null); i++) {
      await page.mouse.click(640, 200);
      await page.waitForTimeout(300);
    }
    check('a click gives the game the mouse', await page.evaluate(() => document.pointerLockElement != null));
    await setOff();
    // A captured mouse only reports how far it moved, which a test can't do the same way on every system: say it directly.
    await page.evaluate(() => { document.body.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, movementX: 200 })); });
    await page.waitForFunction(() => __turned() > 0.2);
    check('moving it right turns the pod right', true);
    if (process.env.STEER_SHOT) await page.screenshot({ path: process.env.STEER_SHOT });
    await page.keyboard.press('m'); await shown('#pause-screen');
    check('M pauses with the controls to pick from', (await focusedSetting()) === 'control:point', await focusedSetting());
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(() => document.activeElement.dataset.value === 'mouse');
    check('the wheel has a dead zone to set', await page.locator('#pause-screen [data-setting="mouseDeadZone"]').count() > 0);
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(() => document.activeElement.dataset.value === 'steady');
    check('Right goes on to the wheel and the steadied keys, which have none', await page.locator('[data-setting="mouseDeadZone"]').count() === 0);
    await page.keyboard.press('m'); await hidden('#pause-screen');
    check('and the race carries on with them', (await text('#mode-ctrl')) === 'Keys: steadied', await text('#mode-ctrl'));
    await setOff();
    await page.keyboard.down('a');
    await page.waitForFunction(() => __turned() < -0.1);
    await page.keyboard.up('a');
    check('A turns it left', true);
    await page.keyboard.down('ArrowDown');
    await page.waitForFunction(() => __dev.pods.find((p) => p.human).airBrake > 0.5);
    await page.keyboard.up('ArrowDown');
    check('Down opens the air brakes', true);
  },

  async cockpit(browser, errors) {
    const { page, go, text, shown, hidden, click, menuPage, toast, ready, setTo } = await open(browser, '?menu=settings', errors);
    await menuPage('settings');
    await setTo('camera', await page.locator('[data-setting="camera"]', { hasText: 'Cockpit' }).getAttribute('data-value'));
    const headOf = () => page.evaluate(() => __dev.tuning.headMovement);
    await setTo('head', 0);
    check('head movement can be turned off on the Settings page', await headOf() === 0);
    await setTo('head', 1);
    await go('?autodrive');
    // Your own cockpit isn't drawn while you are sitting in it.
    const inside = (is) => page.waitForFunction((want) => {
      const me = __dev.pods.find((p) => p.human);
      return __dev.views.get(me.id).model.cockpit.visible !== want;
    }, is);
    await inside(false);
    check('the main menu is seen from outside', true);
    await click('[data-go="practice"]'); await click('[data-mode="practice"]'); await menuPage('setup');
    await click('#setup-start');
    await hidden('#title-screen');
    await ready();
    await inside(true);
    const hudUp = () => page.evaluate(() => ['hud-damage', 'hud-speed', 'hud-heat', 'hud-levers', 'hud-modes'].filter((id) => getComputedStyle(document.getElementById(id)).display !== 'none').length);
    const raceUp = () => page.evaluate(() => ['hud-top', 'hud-right', 'minimap'].every((id) => getComputedStyle(document.getElementById(id)).display !== 'none'));
    check('with the dashboard in place of the pod\'s readings', await hudUp() === 0, String(await hudUp()));
    check('the map, lap and times stay on the screen', await raceUp());
    check('but still asking for the mouse', await page.locator('#hud-balance').isVisible());
    check('a race starts in the cockpit', (await text('#mode-cam')) === 'Cockpit', await text('#mode-cam'));
    await page.keyboard.press('c'); await toast('North-up'); await inside(false);
    check('the race display is back in the other views', await hudUp() === 5 && await raceUp());
    await page.keyboard.press('c'); await toast('Cockpit'); await inside(true);
    await page.keyboard.press('v'); await toast('Chase (High)'); await inside(false);
    for (const name of ['Mid', 'Low', 'Cockpit']) { await page.keyboard.press('v'); await toast(name); }
    await inside(true);
    check('C and V go out of it and back', true);
    const numbers = await page.evaluate(async () => {
      const { engineNumbers } = await import(new URL('client/engineGauge.js', document.baseURI).href), at = (heat, fuel, dt) => Object.values(engineNumbers({ heat }, -1, fuel, dt)).join(' ');
      return [at(0.5, 1, 60), at(0.97, 0.501, 1), at(0.6, 0.5, 8), at(0.6, 0, 3)];
    });
    check('an engine display holds the peak heat for a while, and shows the fuel left', String(numbers) === '50 50 100,97 97 51,60 97 50,60 60 0', String(numbers));
    // Whoever built the pod built the inside too. Every racer's pod and every legendary one belongs to a maker, and wearing one then your own leaves nothing behind.
    const insides = await page.evaluate(async () => {
      const load = (path) => import(new URL(path, document.baseURI).href);
      const [{ trimOf, buildTrim, TRIM_NAMES }, { dash, dressDash }, { RACERS, racerPod }, { LEGENDS }, { KITS, PROTOTYPES }] = await Promise.all(['client/cockpitTrim.js', 'client/dashboard.js', 'shared/racers.js', 'shared/legends.js', 'shared/kitbash.js'].map(load));
      const wrong = [], own = __dev.pods.find((p) => p.human).spec;
      for (const name of TRIM_NAMES) for (const group of buildTrim(name, own.livery)) group.traverse((o) => { if (o.geometry?.attributes.position.array.some(Number.isNaN)) wrong.push(name); });
      const plain = (name, spec) => { if (trimOf(spec) === 'stock') wrong.push(`${name} has no maker's inside`); };
      for (const racer of RACERS) plain(racer.name, racerPod(racer, 0, 0).spec);
      for (const body in LEGENDS) plain(body, { ...own, body });
      for (const kit of Object.keys(KITS)) plain(kit, { ...own, kit });
      const count = () => { let n = 0; dash.traverse(() => n++); return n; }, before = count();
      for (const kit in PROTOTYPES) dressDash({ ...own, kit });
      dressDash(own);
      if (count() !== before) wrong.push(`${count() - before} pieces left behind`);
      return wrong;
    });
    check('every maker\'s pods have that maker\'s inside', !insides.length, insides.join(', '));
    // The window cracks when the cockpit is damaged, and only then. (import gives the page's own copy.)
    const cracked = (is, engine, cockpit) => page.evaluate(([e, c]) => { const p = __dev.pods.find((q) => q.human).components; p.engineL.integrity = e; p.cockpit.integrity = c; }, [engine, cockpit])
      .then(() => page.waitForFunction(async (want) => (await import(new URL('client/windowCracks.js', document.baseURI).href)).isCracked() === want, is));
    await cracked(false, 0.3, 1); await cracked(true, 1, 0.4);
    check('the window cracks with the cockpit, not the engines', true);
    const opened = (is, cockpit) => cracked(true, 1, cockpit).then(() => page.waitForFunction(async (want) => (await import(new URL('client/windowCracks.js', document.baseURI).href)).isOpen() === want, is));
    await opened(false, 0.2); await opened(true, 0.05);
    check('and breaks out when it is almost gone', true);
    await cracked(false, 1, 1);
    check('mended, it is whole again', true);
    await page.evaluate(() => __dev.fastForward(5));
    await page.waitForFunction(async () => (await import(new URL('client/cockpitHead.js', document.baseURI).href)).head.z !== 0);
    check('your head moves with the pod', true);
    await page.evaluate(() => __dev.pods.find((p) => p.human).crash());
    await inside(false);
    check('a crash is seen from outside', true);
    await page.keyboard.press('r');
    await inside(true);
    check('and a restart is back in the seat', true);
    await page.keyboard.press('p'); await shown('#pause-screen');
    await page.keyboard.press('q'); await menuPage('home');
    await inside(false);
    check('leaving the race gets out', true);
  },

  async roll(browser, errors) {
    const { page, hidden, click, menuPage, ready } = await open(browser, '?autodrive', errors);
    await click('[data-go="practice"]'); await click('[data-mode="practice"]'); await menuPage('setup');
    await click('#setup-start');
    await hidden('#title-screen');
    await ready();
    // The rig on its own, held in a steady turn (right is positive), with the shaking off.
    const held = (turnRoll, angVel) => page.evaluate(([amount, turn]) => {
      Object.assign(__dev.tuning, { turnRoll: amount, engineShake: 0 });
      const me = __dev.pods.find((p) => p.human), { rig, model } = __dev.views.get(me.id);
      const pod = { ...me, heading: 0, speed: 90, angVel: turn, vx: 90, vy: 0, x: 0, y: 0, components: me.components };
      model.body.rotation.x = 0;
      rig.reset();
      for (let i = 0; i < 180; i++) rig.update(pod, 1 / 60, [1.6, 1.6, 1.28]);
      const [l, r] = model.engines.map((e) => e.group.position), deg = 180 / Math.PI;
      return { tilt: Math.atan2(l.y - r.y, r.z - l.z) * deg, twist: rig.twist.angle * deg, clear: Math.min(l.y, r.y) - model.engineRadius };
    }, [turnRoll, angVel]);
    const some = await held(0.45, 1), left = await held(0.45, -1), full = await held(1, 1), off = await held(0, 1);
    check('a hard right turn rolls the engines, left one on top', some.tilt > 30 && some.tilt < 50, JSON.stringify(some));
    check('and a left turn the other way', left.tilt < -30, JSON.stringify(left));
    check('the cockpit follows, less', some.twist > 10 && some.twist < some.tilt * 0.6);
    check('at 1 they stack, clear of the ground', full.tilt > 80 && full.tilt < 100 && full.clear > 0, JSON.stringify(full));
    check('at 0 they stay level', Math.abs(off.tilt) < 3 && off.twist === 0, JSON.stringify(off));
    // Engines level at a steady speed, whatever the thrust, with a short lift of the nose as it comes on.
    const noses = await page.evaluate(() => {
      const me = __dev.pods.find((p) => p.human), { rig, model } = __dev.views.get(me.id), c = me.components;
      const pod = { ...me, state: 'racing', heading: 0, speed: 90, angVel: 0, vx: 90, vy: 0, x: 0, y: 0 };
      const nose = () => model.engines[0].group.rotation.z * 180 / Math.PI;
      const run = (thrust, seconds) => {
        pod.components = { ...c, engineL: { ...c.engineL, thrust, afterburner: thrust > 1 ? 1 : 0 }, engineR: { ...c.engineR, thrust, afterburner: thrust > 1 ? 1 : 0 } };
        let most = 0;
        for (let i = 0; i < seconds * 60; i++) { rig.update(pod, 1 / 60, [1.6, 1.6, 1.28]); most = Math.max(most, nose()); }
        return { most, end: nose() };
      };
      rig.reset(); run(0, 1);
      return { throttle: run(1, 4), afterburner: run(1.45, 4) };
    });
    check('the engines nose up as the throttle opens, then level off', noses.throttle.most > 1.5 && noses.throttle.most < 4 && Math.abs(noses.throttle.end) < 0.3, JSON.stringify(noses.throttle));
    check('and as the afterburner lights', noses.afterburner.most > 1 && noses.afterburner.most < 4 && Math.abs(noses.afterburner.end) < 0.3, JSON.stringify(noses.afterburner));
  },

  async grit(browser, errors) {
    const { page } = await open(browser, '?solo&autodrive', errors);
    // What one event throws up beside your own pod, and how much is ever in the air at once.
    const made = await page.evaluate(() => {
      const { grit, pods } = /** @type {any} */ (window).__dev;
      const pod = pods.find((p) => p.human), other = pods.find((p) => !p.human);
      const after = (f) => { grit.clear(); grit.update(0.001); f(); return grit.count(); };
      const hit = { pod, x: pod.x + 1, y: pod.y + 1, strength: 40 };
      return {
        rough: after(() => grit.kickUp(pod.x, pod.y, 60, 0, 50)),
        wall: after(() => grit.impact({ ...hit, kind: 'wall' })),
        pod: after(() => { grit.update(1); grit.impact({ ...hit, kind: 'pod', other }); }),
        pileUp: after(() => { for (let i = 0; i < 100; i++) { grit.kickUp(pod.x, pod.y, 60, 0, 50); grit.wreck(pod, 30, 0); } }),
        far: after(() => grit.impact({ ...hit, x: 9000, kind: 'wall' })),
        gone: after(() => { grit.impact({ ...hit, kind: 'wall' }); grit.update(3); grit.update(0.001); }),
      };
    });
    check('rough ground throws up grit', made.rough.bits > 40, JSON.stringify(made.rough));
    check('a wall gives sparks and debris', made.wall.bits > 60 && made.wall.scraps > 0, JSON.stringify(made.wall));
    check('so does another pod', made.pod.bits > 30 && made.pod.scraps > 0, JSON.stringify(made.pod));
    check('a pile-up stays within the limit', made.pileUp.bits <= 900 && made.pileUp.scraps <= 60 && made.pileUp.dust <= 36, JSON.stringify(made.pileUp));
    check('nothing is made out of sight', made.far.bits === 0);
    check('and it all clears away', made.gone.bits === 0 && made.gone.scraps === 0, JSON.stringify(made.gone));
  },

  async scrape(browser, errors) {
    const { page, shown, ready, finish } = await open(browser, '?solo&autodrive', errors);
    // A stretch of race with the models moved at 60 frames a second, whatever this computer manages.
    const flown = await page.evaluate(() => {
      const { views } = __dev, seen = { touches: 0, lowest: 0 };
      for (let t = 0; t < 45; t += 1 / 60) {
        __dev.fastForward(1 / 60);
        for (const v of views.values()) {
          v.update(1 / 60, t);
          if (v.pod.state !== 'racing' || !v.rig.overGround) continue;
          for (const { group, points } of v.rig.ground.parts) {
            const e = group.matrixWorld.elements;
            const low = Math.min(...points.map((p) => e[1] * p.x + e[5] * p.y + e[9] * p.z + e[13]));
            if (low < 0) seen.touches++;
            seen.lowest = Math.min(seen.lowest, low);
          }
        }
      }
      return { ...seen, scars: __dev.scars };
    });
    check('engines touch the ground in a race, and never sink in', flown.touches > 20 && flown.lowest > -0.25, JSON.stringify(flown));
    check('and leave scars', flown.scars > 20, flown.scars);
    await finish();
    const all = await page.evaluate(() => __dev.scars);
    await page.keyboard.press('i');
    await page.waitForFunction(() => __dev.replay);
    await page.keyboard.press('Space');
    const jump = async (time) => {
      await page.evaluate((t) => { const el = document.getElementById('replay-seek'); el.value = String(t); el.dispatchEvent(new Event('input')); }, time);
      await page.waitForFunction((t) => Math.abs(__dev.replay.time - t) < 0.2, time);
      return page.evaluate(() => __dev.scars);
    };
    const late = await jump(40), early = await jump(0), half = await jump(25);
    check('a replay has the scars made by the moment it jumps to', early === 0 && half > 0 && half < late, `${early}, ${half}, ${late} of ${all}`);
    await page.keyboard.press('Escape');
    await shown('#results-screen');
    check('leaving it puts them all back', await page.evaluate(() => __dev.scars) === all);
    await page.keyboard.press('r');
    await page.waitForFunction(() => __dev.race.phase === 'countdown');
    check('a new race starts on smooth ground', await page.evaluate(() => __dev.scars) === 0);
  },

  async split(browser, errors) {
    // Nothing outside a simulation step may change a pod or the race: not the drawing, the display, the sound, or a replay.
    const { page, context, go, text, shown } = await open(browser, '', errors);
    await context.route('**/shared/race.js', async (route) => {
      const response = await route.fetch(), code = await response.text();
      await route.fulfill({ response, body: guardSteps(code) });
    });
    await go('?solo&autodrive');
    const guard = () => page.evaluate(() => { const { steps, changed } = /** @type {any} */ (window).__guard; return { steps, changed }; });
    // Little fuel, so that pods splutter, run dry and crash land within the half minute. The test changes this one itself, and
    // a step can come before the restart below, so the watch takes a new picture first.
    await page.evaluate(() => { __dev.tuning.startFuel = 9; /** @type {any} */ (window).__guard.last = null; });
    await page.keyboard.press('r');
    /** Some seconds of the race, with a frame drawn every half second of them. */
    const fly = (seconds) => page.evaluate(async (s) => {
      for (let t = 0; t < s; t += 0.5) { __dev.fastForward(0.5); await new Promise((r) => { requestAnimationFrame(r); }); }
    }, seconds);
    for (const key of ['v', 'v', 'v', 'c', 'c', 'u']) { await fly(3); await page.keyboard.press(key); }
    for (let i = 0; i < 6 && !/cockpit/i.test(await text('#mode-cam')); i++) await page.keyboard.press('v');
    check('it is flown from the cockpit too', /cockpit/i.test(await text('#mode-cam')), await text('#mode-cam'));
    for (let i = 0; i < 20 && await page.evaluate(() => __dev.race.phase !== 'finished'); i++) await fly(3);
    await shown('#results-screen');
    check('pods ran dry on the way', await page.evaluate(() => __dev.pods.some((p) => p.dnf === 'Out of fuel')));
    await page.keyboard.press('i');
    await page.waitForFunction(() => __dev.replay?.time > 1);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.body.classList.contains('replaying'));
    const before = await guard();
    await fly(1);
    const { steps, changed } = await guard();
    check('the race was watched', before.steps > 2000 && steps > before.steps, `${steps} steps`);
    check('only the simulation changes the race', changed.length === 0, changed.join('; '));
  },

  async dry(browser, errors) {
    // The last of the fuel: the engines cut out and catch, then die, and the pod comes down and skids to a stop.
    const { page } = await open(browser, '?solo&autodrive', errors);
    const got = await page.evaluate(async () => {
      const { engineReading } = await import('./client/engineGauge.js'), { tankLevel } = await import('./shared/fuelTanks.js');
      const { pods, views, tuning, fastForward } = /** @type {any} */ (window).__dev;
      fastForward(12);
      const pod = pods.find((p) => p.human), view = views.get(pod.id);
      let time = 1000;
      const heights = () => view.pieces.map((p) => p.object.position.y);
      const run = (seconds, each) => { for (let t = 0; t < seconds; t += 1 / 60) { fastForward(1 / 60); view.update(1 / 60, time += 1 / 60); each?.(); } };
      let cuts = 0;
      const countCuts = () => { if (view.splutter.voice < 0.75) cuts++; };
      pod.fuel = 20; run(3, countCuts);
      const plenty = cuts;
      // The first cough can take 2 s to come: hold it on its last drops for longer than that.
      cuts = 0; pod.fuel = 1; run(4, () => { countCuts(); pod.fuel = 1; });
      const nearly = cuts;
      pod.fuel = 1e-6; run(0.1);
      let drop = 0, last = heights();
      run(12, () => { const now = heights(); drop = Math.max(drop, ...now.map((y, i) => last[i] - y)); last = now; });
      return { plenty, nearly, gauge: engineReading(pod.components.engineL, -1, 0.85, null, tankLevel(pod, 'engineL'), pod.spec).word, flameout: pod.components.engineL.flameout, state: pod.state, speed: pod.speed, drop, down: heights(), hover: tuning.hoverHeight };
    });
    check('no splutter with fuel to spare', got.plenty === 0, got.plenty);
    if (got.state === 'dead') check('a dry engine stays out on its display', got.flameout === 0 && got.gauge === 'OUT', got.gauge);
    check('the engines splutter on the last of it', got.nearly > 20, `${got.nearly} frames`);
    if (got.state === 'dead') {
      check('it ends lying on the ground, stopped', got.speed === 0 && got.down.every((y) => y > 0.2 && y < got.hover * 0.55), JSON.stringify(got.down));
      check('without dropping there in one jump', got.drop < 0.5, got.drop.toFixed(2));
    } else check('it hit something on the way down', got.state === 'crashed', got.state);
  },

  async water(browser, errors) {
    const { page, shown, hidden, click, menuPage, text, toast, ready } = await open(browser, '', errors);
    await click('[data-go="practice"]');
    await click('[data-mode="practice"]');
    await menuPage('setup');
    await click('[data-track="flats"]');
    await click('#setup-start');
    await hidden('#title-screen');
    await ready();
    check('no water bar without a kit', !await page.locator('#water-row').isVisible());
    // Paused, so only fastForward moves the race: left to run on a slow machine, the engines overheat and cut out.
    await page.keyboard.press('p'); await shown('#pause-screen');
    await page.evaluate(() => {
      const me = __dev.pods.find((p) => p.human);
      me.spec = { ...me.spec, parts: { ...me.spec.parts, water: 'methanol' } };
      me.water = 3;
    });
    await page.locator('#water-row').waitFor();
    check('the water bar shows the kit full', (await text('#water-left')) === '3.0 s', await text('#water-left'));
    // On the grid, engines up: Shift alone leaves the water be, F spends it.
    const water = () => page.evaluate(() => __dev.pods.find((p) => p.human).water);
    for (const key of ['Space', 'Shift']) await page.keyboard.down(key);
    await page.evaluate(() => __dev.fastForward(3));
    check('the afterburner alone spends no water', await water() === 3);
    await page.keyboard.down('f');
    await page.evaluate(() => __dev.fastForward(0.5));
    const left = await water();
    check('F spends it', left < 2.6 && left > 0, left.toFixed(2));
    await page.evaluate(() => { __dev.pods.find((p) => p.human).water = 0.05; __dev.fastForward(0.2); });
    await toast('Water tank empty');
    // The message comes with the event, the bar a frame later.
    await page.waitForFunction(() => document.getElementById('water-left').textContent === 'empty');
    check('and says when it is gone', true);
  },

  async padReplay(browser, errors) {
    const { page, text, shown, hidden, toast, ready, finish, setTo } = await open(browser, '?solo&autodrive', errors);
    const { frames, press } = await madeUpPad(page);
    const CROSS = 0, CIRCLE = 1, SQUARE = 2, TRIANGLE = 3, L1 = 4, R1 = 5, OPTIONS = 9, R3 = 11, DOWN = 13, RIGHT = 15, TOUCHPAD = 17;
    const pauseShown = () => page.evaluate(() => document.getElementById('pause-screen').classList.contains('show'));
    await toast('Controller found');
    await press(TOUCHPAD); await shown('#pause-screen');
    await setTo('control', 'pad');
    await press(TOUCHPAD); await hidden('#pause-screen');       // so that losing the controller matters
    await finish();
    const wrong = [];
    for (const [name, go] of [['Options', () => press(OPTIONS)], ['P', () => page.keyboard.press('p')]]) {
      await go(); await frames();
      if (await pauseShown()) { wrong.push(name); await go(); await frames(); }
    }
    check('nothing pauses the race once the results are up', !wrong.length, wrong.join(', '));
    await press(SQUARE);
    await page.waitForFunction(() => __dev.replay?.time > 0.3);
    await page.evaluate(() => { __pad.on = false; }); await frames();
    await page.evaluate(() => { __pad.on = true; }); await frames();
    check('nor does losing the controller in a replay', !await pauseShown());
    await press(CROSS);
    await page.waitForFunction(() => document.getElementById('replay-play').textContent === 'Play');
    const at = await page.evaluate(() => __dev.replay.time);
    await press(RIGHT);
    await page.waitForFunction((t) => Math.abs(__dev.replay.time - (t + 5)) < 0.1, at);
    await press(DOWN);
    await page.waitForFunction(() => document.getElementById('replay-speed').textContent === '0.5x');
    const camera = await text('#replay-camera'), who = await text('#replay-who');
    await press(TRIANGLE);
    await page.waitForFunction((w) => document.getElementById('replay-camera').textContent !== w, camera);
    const mm = () => page.evaluate(() => parseInt(document.getElementById('replay-lens').textContent));
    await press(R1); const long = await mm();
    await press(L1); await press(L1); const wide = await mm();
    check('L1 and R1 turn the lens', wide < long, `${wide} mm, ${long} mm`);
    await press(R3);
    await page.waitForFunction(() => document.getElementById('replay-lens').textContent === 'Auto lens');
    await press(SQUARE);
    await page.waitForFunction((w) => document.getElementById('replay-who').textContent.split(' ')[0] !== w.split(' ')[0], who);
    await press(OPTIONS);
    await page.locator('#replay-bar').waitFor({ state: 'hidden' });
    await press(OPTIONS);
    await page.locator('#replay-bar').waitFor();
    check('the controller works the whole replay', true);
    // The race's own keys: retire, restart and pause.
    for (const key of ['q', 'r', 'p']) { await page.keyboard.press(key); await frames(); }
    check('the race keys do nothing in a replay', !await pauseShown() && await page.evaluate(() => !!__dev.replay));
    await press(CIRCLE); await shown('#results-screen');
    check('Circle goes back to the results, not to a pause', !await pauseShown());
    // Pausing between the line and the results holds the results back.
    await page.keyboard.press('r'); await hidden('#results-screen');
    await page.evaluate(() => { while (__dev.race.phase !== 'finished') __dev.fastForward(1); });
    await press(OPTIONS); await shown('#pause-screen');
    await page.waitForTimeout(3000);
    check('a pause at the line holds the results back', !await page.evaluate(() => document.getElementById('results-screen').classList.contains('show')));
    await press(CROSS); await hidden('#pause-screen'); await shown('#results-screen');
    check('and they come once you carry on', !await pauseShown());
  },
  async pad(browser, errors) {
    const { page, text, shown, hidden, click, menuPage, toast, ready, setTo } = await open(browser, '', errors);
    const { frames, press } = await madeUpPad(page);
    const CROSS = 0, CIRCLE = 1, SQUARE = 2, R1 = 5, L2 = 6, R2 = 7, OPTIONS = 9, L3 = 10, R3 = 11, UP = 12, DOWN = 13, RIGHT = 15, TOUCHPAD = 17;
    await toast('Controller found');
    await press(DOWN); await press(CROSS); await menuPage('practice');
    await press(CIRCLE); await menuPage('home');
    check('its d-pad, Cross and Circle work the menus', true);
    await click('[data-go="practice"]'); await click('[data-mode="practice"]'); await menuPage('setup');
    await click('[data-track="flats"]');
    await press(CROSS);
    await hidden('#title-screen'); await shown('#ready-screen');
    await setTo('control', 'pad');
    await press(DOWN);
    check('the d-pad moves round the setup page', await page.evaluate(() => /** @type {any} */ (document.activeElement).dataset.value) === 'sticks');
    await press(OPTIONS); await hidden('#ready-screen');
    check('Options starts the race from anywhere on it', (await text('#mode-ctrl')) === 'Twin sticks', await text('#mode-ctrl'));
    /** Another layout, from the pause screen. */
    const layout = async (name) => {
      await press(TOUCHPAD); await shown('#pause-screen');
      await setTo('pad-layout', name);
      await press(TOUCHPAD); await hidden('#pause-screen');
    };
    const me = () => page.evaluate(() => { const p = __dev.pods.find((q) => q.human); return { l: p.levers.left, r: p.levers.right, base: p.levers.base, map: p.fuelMap, turn: p.angVel, speed: p.speed }; });
    // Race time runs on between steps, longer on a slow machine, and nobody is watching the road. So between checks the
    // pod is held still, cool and whole, and each driving check starts from the middle of the track, up to speed. It
    // returns how the pod was at the end of its own few seconds.
    const hold = () => page.evaluate(() => {
      const p = __dev.pods.find((q) => q.human), { engineL, engineR, cockpit } = p.components, full = p.fuel;
      const still = () => {
        p.vx = p.vy = p.angVel = 0;
        engineL.heat = engineR.heat = 0.2;
        engineL.integrity = engineR.integrity = cockpit.integrity = 1;
        p.fuel = full;                       // lit afterburners would empty the tank in half a minute, and end the race
        requestAnimationFrame(still);
      };
      still();
    });
    // The rivals are off the road for those seconds: their laps bring them past at any time, and the wash of one just
    // ahead makes an engine falter.
    const cruise = (seconds) => page.evaluate((s) => {
      const all = [...__dev.pods], p = all.find((q) => q.human), { engineL, engineR } = p.components;
      __dev.pods.splice(0, all.length, p);
      p.respawn();
      p.vx = Math.cos(p.heading) * 60; p.vy = Math.sin(p.heading) * 60;
      engineL.spool = engineR.spool = 1;
      __dev.fastForward(s);
      __dev.pods.splice(0, 1, ...all);
      return { l: p.levers.left, r: p.levers.right, base: p.levers.base, turn: p.angVel, speed: p.speed, burnL: engineL.afterburner, burnR: engineR.afterburner, ventL: engineL.flapPos, ventR: engineR.flapPos };
    }, seconds);
    await page.evaluate(() => { __pad.axes[1] = __pad.axes[3] = -1; }); await frames();
    await page.evaluate(() => __dev.fastForward(7));
    const flat = await me();
    check('both sticks forward is both engines flat out', flat.base === 1 && flat.speed > 20, JSON.stringify(flat));
    await hold();
    await page.evaluate(([l, r]) => { __pad.set(l, 0); __pad.set(r, 1); }, [L2, R2]); await frames();
    const swung = await cruise(0.4);
    await page.waitForFunction(() => document.getElementById('brake-tag').textContent === 'Right air brake');
    check('R2 opens the right air brake, which turns right with both levers at full', swung.l > 0.9 && swung.r > 0.9 && swung.turn > 0.1, JSON.stringify(swung));
    await page.evaluate((r) => __pad.set(r, 0), R2); await frames();
    await page.evaluate((burn) => __pad.set(burn, 1), R1); await frames();
    const burning = await cruise(1.2);
    check('R1 lights both afterburners, with the vents automatic', burning.burnL > 0.9 && burning.burnR > 0.9 && (await text('#mode-flaps')) !== 'By hand', JSON.stringify(burning));
    await page.evaluate((burn) => __pad.set(burn, 0), R1); await frames();
    await press(L3);
    const plain = await cruise(0.8);
    check('and pressing a stick in lights nothing', plain.burnL === 0 && plain.burnR === 0, JSON.stringify(plain));
    // All by hand: each stick press switches its own afterburner on, and it stays on.
    await layout('hands');
    await press(L3);
    const left = await cruise(0.8);
    check('pressing the left stick in lights the left afterburner', left.burnL > 0.9 && left.burnR === 0, JSON.stringify(left));
    await press(R3);
    const pair = await cruise(0.8);
    check('and the right one lights the right', pair.burnL > 0.9 && pair.burnR > 0.9, JSON.stringify(pair));
    await page.evaluate((r) => __pad.set(r, 1), R1); await frames();
    const vents = await cruise(1);
    check('R1 opens the right vents, and the left stay shut', vents.ventR > 0.9 && vents.ventL < 0.1, JSON.stringify(vents));
    check('the race display says the vents are by hand', (await text('#mode-flaps')) === 'By hand');
    await page.evaluate((r) => __pad.set(r, 0), R1);
    await press(CROSS); await toast('No water injection');
    await press(SQUARE); await toast('Vents automatic');
    await press(SQUARE); await toast('Vents by hand');
    await page.evaluate(() => { __pad.axes[1] = __pad.axes[3] = 0; }); await frames();
    await page.evaluate(() => { __pad.axes[1] = -1; }); await frames();
    const eased = await cruise(0.8);
    check('easing the sticks back puts both out', eased.burnL === 0 && eased.burnR === 0, JSON.stringify(eased));
    const turning = await cruise(0.3);
    check('the right one back turns right', turning.r < turning.l && turning.turn > 0.1, JSON.stringify(turning));
    await press(RIGHT); await toast('Fuel map: Rich');
    await press(UP); await toast('Heat target');
    await layout('triggers');
    await page.evaluate(([l, r]) => { __pad.axes[1] = __pad.axes[3] = 0; __pad.set(l, 0.5); __pad.set(r, 0.5); }, [L2, R2]); await frames();
    await page.evaluate(() => __dev.fastForward(0.5));
    const half = await me();
    check('half triggers are half throttle', Math.abs(half.base - 0.5) < 0.02, JSON.stringify(half));
    check('and the race display says so', (await text('#mode-ctrl')) === 'Twin triggers', await text('#mode-ctrl'));
    // Set throttle: Cross up, Circle down, and it stays there. Only fastForward moves it a known amount, so wide margins.
    await layout('set');
    await page.evaluate(([l, r]) => { __pad.set(l, 0); __pad.set(r, 0); }, [L2, R2]); await frames();
    const holdFor = async (button, seconds) => {
      await page.evaluate((b) => __pad.set(b, 1), button); await frames();
      await page.evaluate((s) => __dev.fastForward(s), seconds);
      await page.evaluate((b) => __pad.set(b, 0), button); await frames();
      await page.evaluate(() => __dev.fastForward(0.3));
      return (await me()).base;
    };
    const up = await holdFor(CROSS, 1);
    check('Cross takes the set throttle to full, and it stays', up === 1, String(up));
    const dip = await cruise(0.4);
    await page.evaluate((r) => __pad.set(r, 1), R2); await frames();
    const pull = await cruise(0.6);
    await page.evaluate((r) => __pad.set(r, 0), R2); await frames();
    const back = await cruise(0.6);
    check('R2 pulls the right engine back and turns right, and lets go to the throttle set', dip.r > 0.99 && pull.r < 0.9 && pull.l > 0.9 && pull.turn > 0.1 && back.r > 0.99, JSON.stringify({ dip, pull, back }));
    const idle = await holdFor(CIRCLE, 3);
    check('Circle stops at idle', idle === 0, String(idle));
    const behind = await holdFor(CIRCLE, 1.5);
    check('and pressed again goes into reverse', behind < -0.5, String(behind));
    await press(OPTIONS); await shown('#pause-screen');
    check('the pause screen says what L2 and R2 can do', await page.locator('#set-pad-triggers [data-value]').count() === 3 && await page.locator('#set-pad-triggers-row').getAttribute('style') !== 'display: none;');
    await setTo('pad-triggers', 'brake');
    await page.evaluate(() => document.getElementById('pause-go').focus());
    check('with the brakes alone there is no turning strength to set', await page.locator('[data-setting="padIdleTurn"]').count() === 0 && (await text('#set-pad-triggers-note')).includes('no air brakes'));
    if (process.env.SET_SHOT) await page.screenshot({ path: process.env.SET_SHOT });
    const before = (await me()).base;
    await page.evaluate((b) => __pad.set(b, 1), CROSS); await hidden('#pause-screen'); await frames();
    await page.evaluate(() => __dev.fastForward(0.5));
    const kept = (await me()).base;
    await page.evaluate((b) => __pad.set(b, 0), CROSS); await frames();
    check('the Cross that carries on does not move the throttle', kept === before, `${before} ${kept}`);
    await press(OPTIONS); await shown('#pause-screen');
    await press(CROSS); await hidden('#pause-screen');
    await page.evaluate(() => { __pad.on = false; });
    await shown('#pause-screen');
    check('Options pauses, and so does losing the controller', true);
    await page.evaluate(() => { __pad.on = true; });
    await frames();
    await press(SQUARE); await menuPage('home');
    await click('[data-page="home"] [data-go="settings"]'); await menuPage('settings');
    await setTo('pad-layout', 'raw');
    const ventsShown = () => page.locator('#set-pad-vents').isVisible();
    check('Settings has the layouts', (await text('#set-pad-note')).includes('Hardest') && !await ventsShown());
    await setTo('pad-layout', 'hands');
    check('and the choice of vents only where they are by hand', await ventsShown());
    if (process.env.PAD_SHOT) await page.screenshot({ path: process.env.PAD_SHOT });
  },

  /** A controller never needs the mouse: something is always lit, Cross only presses what you can see, and there is a way out of the results. */
  async stuck(browser, errors) {
    const { page, go, text, shown, hidden, finish, toast } = await open(browser, '?menu=hangar', errors);
    // Rich, with spares, a second frame and a road machine: something behind every kind of button.
    await page.evaluate(async () => {
      const from = (file) => import(new URL(file, document.baseURI).href);
      const [{ loadCareer, saveCareer }, { addItem }, { buyBay, buyFactory }, { MACHINES }] = await Promise.all(['client/careerStore.js', 'shared/garage.js', 'shared/podBays.js', 'shared/showrooms.js'].map(from));
      const c = loadCareer();
      c.credits = 300000;
      for (let i = 0; i < 8; i++) addItem(c, { slot: 'engines', part: 'strada', cond: 0.6 });
      buyBay(c); buyBay(c);
      for (const { offer } of MACHINES.filter((m) => m.kind !== 'formula').slice(0, 2)) buyFactory(c, offer.id);
      saveCareer(c);
    });
    await go('?menu=hangar&autodrive');
    const { press, frames } = await madeUpPad(page);
    const CROSS = 0, CIRCLE = 1, OPTIONS = 9, DOWN = 13;
    await toast('Controller found');
    /** What is lit: its action, and whether it is in the panel and on the screen. */
    const lit = () => page.evaluate(() => {
      const at = /** @type {any} */ (document.activeElement), { top, bottom } = at.getBoundingClientRect(), y = (top + bottom) / 2;
      return { does: at.dataset.do ?? null, ok: at.matches('#hangar-panel button') && y > 0 && y < innerHeight };
    });
    const openPlace = async (kind) => { await page.evaluate((k) => /** @type {any} */ (document.querySelector(`#hangar-tags [data-tag="${k}"]`)).click(), kind); await shown('#hangar-panel'); };
    const wrong = [], went = {};
    const cross = async (place, action) => {
      await openPlace(place);
      await page.evaluate((a) => /** @type {any} */ ([...document.querySelectorAll(`#hangar-panel [data-do="${a}"]:not(:disabled)`)].at(-1)).focus(), action);
      await press(CROSS);
      const now = await lit();
      went[action] = now.does;
      if (!now.ok) wrong.push(`${action}: ${now.does}`);
    };
    await cross('season', 'page');
    // The lists: the lit line keeps the highlight, or the answer to a question that changes nothing.
    const [SQUARE, TRIANGLE, R1, R2] = [2, 3, 5, 7];
    const listed = async (name, button) => { await press(button); const now = await lit(); went[name] = now.does; if (!now.ok) wrong.push(`${name}: ${now.does}`); };
    const downTo = (id) => page.evaluate((i) => /** @type {any} */ (document.querySelector(`#hangar-panel .list-row[data-id="${i}"]`)).focus(), id);
    await openPlace('sponsors'); await listed('letters', CROSS); await downTo(await page.evaluate(() => /** @type {any} */ (document.querySelector('#hangar-panel .list-row[data-id^="sponsor:"]')).dataset.id)); await listed('stick', CROSS);
    await openPlace('sponsors'); await listed('sponsortab', R1);
    await openPlace('board'); await press(12); await listed('skip', CROSS); await listed('keepit', CIRCLE); await listed('standings', R1);
    await openPlace('crew'); await press(DOWN); await listed('hire', CROSS);
    await openPlace('home'); await press(DOWN); await listed('loaner', CROSS); await press(DOWN); await listed('sethome', SQUARE);
    await openPlace('engines'); await listed('repair', CROSS); await listed('slot', R1); await listed('more', TRIANGLE);
    check('Triangle never throws you out to the list of places', !(await text('#hangar-panel h1')).startsWith('Go to'), await text('#hangar-panel h1'));
    await press(TRIANGLE);
    await openPlace('shop'); await listed('buyfit', CROSS); await listed('basket', SQUARE); await listed('numbers', TRIANGLE); await listed('kind', R2); await listed('sell', CROSS); await listed('site', R1);
    await openPlace('pods'); await press(DOWN); await listed('askrid', SQUARE); await listed('podno', CIRCLE); await listed('podtab', R1); await listed('step', CROSS);
    await openPlace('mail'); await listed('goin', CROSS); await listed('back', CIRCLE);
    await openPlace('board'); await listed('month', R2); await listed('year', TRIANGLE); await listed('open', CROSS); await listed('event', DOWN);
    check('whatever Cross presses, a button in view is lit after it', !wrong.length, wrong.join(', '));
    check('and a question lights the answer that changes nothing', went.askrid === 'podno' && went.podno === 'pick' && went.skip === 'calno', JSON.stringify(went));

    await openPlace('season');
    await press(R2);
    const table = () => page.evaluate(() => ({ on: /** @type {any} */ (document.activeElement).dataset.id, top: document.querySelector('#hangar-panel .list-rows').scrollTop }));
    const you = await table();
    for (let i = 0; i < 9; i++) await press(12);
    const above = await table();
    check('the standings open on you, and the d-pad goes through them', you.on === 'you' && above.on !== 'you' && above.top < you.top - 100, JSON.stringify([you, above]));

    await openPlace('shop');
    const before = await page.evaluate(() => {
      const panel = document.querySelector('#hangar-panel .list-rows');
      panel.scrollTop = panel.scrollHeight;
      return localStorage.getItem('pod-proto.career.v2');
    });
    await press(CROSS);
    const seen = await lit();
    check('scrolled away from the lit button, Cross lights one in view and buys nothing', seen.ok && await page.evaluate(() => localStorage.getItem('pod-proto.career.v2')) === before, JSON.stringify(seen));
    await press(CIRCLE); await hidden('#hangar-panel');

    await go('?solo&autodrive');
    const pad = await madeUpPad(page);
    await toast('Controller found');
    await pad.press(OPTIONS); await shown('#pause-screen');
    await pad.press(CIRCLE); await hidden('#pause-screen');
    check('Circle carries on from a pause', true);
    await finish();
    await page.waitForFunction(() => document.getElementById('results-prompt').textContent.includes('Circle: main menu'));
    await page.waitForTimeout(1300);               // a moment's grace: Circle may have been a driving button
    await pad.press(CIRCLE); await hidden('#results-screen'); await shown('#title-screen');
    check('and leaves the results, which say so', true);
    await frames();
  },

  /** The tutorial, as someone new on the keyboard: every step of the lesson, the race after it, and round the hangar. */
  async lesson(browser, errors) {
    const { page, go, text, shown, hidden, click, menuPage, career, ready, finish, past } = await open(browser, '', errors, { fresh: true });
    check('someone new is offered the lesson first', await page.evaluate(() => document.activeElement.id === 'menu-lesson'));
    await page.keyboard.press('Enter');
    await menuPage('lesson');
    check('a controller has to be there to be picked', await page.locator('#lesson-pad').isDisabled());
    await click('[data-action="lesson-steady"]');
    const step = (title) => page.waitForFunction((t) => document.querySelector('#lesson-card h2')?.textContent === t, title);
    const says = (part) => page.waitForFunction((t) => document.getElementById('lesson-card').textContent.includes(t), part);
    await step('Two engines, two levers');
    await page.waitForTimeout(4000);
    check('the pod waits on the grid for its pilot', await page.evaluate(() => __dev.race.phase === 'countdown' && __dev.pods.length === 1));
    await page.keyboard.down('w'); await step('Steering'); await page.keyboard.up('w');
    check('levers at full start the race', true);
    // From here nobody steers. The pod is put on the road, straight and at the speed each step needs, over and over.
    await page.evaluate(() => {
      window.__fly = { speed: 60 };
      const fly = () => {
        const p = __dev.pods.find((q) => q.human), at = __dev.track.pts[p.trackIndex];
        if (window.__fly && __dev.race.phase === 'racing' && p.state === 'racing') {
          Object.assign(p, { x: at.x, y: at.y, heading: at.angle, vx: at.tx * __fly.speed, vy: at.ty * __fly.speed, angVel: 0 });
        }
        requestAnimationFrame(fly);
      };
      fly();
    });
    await page.waitForFunction(() => __dev.race.phase === 'racing');
    // A crash that ends a race only puts the pod back here.
    await page.evaluate(async () => {
      const { destroyPod } = await import(new URL('shared/damage.js', document.baseURI).href);
      destroyPod(__dev.pods.find((p) => p.human), 'Hit a wall', 'cockpit');
    });
    await says('that would have been the end');
    await page.waitForFunction(() => { const p = __dev.pods.find((q) => q.human); return p.state === 'racing' && !p.dnf; });
    check('a crash only puts the pod back', true);
    await page.evaluate(() => { __fly.speed = 200; });
    await step('Slowing down');
    await says('Now slow down');
    await page.evaluate(() => { __fly.speed = 20; });
    await step('The afterburner');
    check('following the road and slowing down count', true);
    await page.evaluate(() => { __fly.speed = 60; });
    await page.keyboard.down('Shift');
    await step('Engine heat');
    await says('Afterburner off');
    await page.keyboard.up('Shift');
    await step('Fuel');
    check('so do lighting the afterburner, and letting the engines cool', true);
    await step('Crashing');
    await shown('#lesson-screen');
    await page.evaluate(() => { window.__fly = null; });
    check('then a race is offered', true);
    await page.keyboard.press('Enter');
    await hidden('#lesson-screen');
    check('against five others, in a pod that can be destroyed', await page.evaluate(() => __dev.pods.length === 6 && __dev.pods.every((p) => !p.training && !p.autodrive)));
    await step('Your first race');
    await page.evaluate(() => { __dev.pods.find((p) => p.human).autodrive = true; });
    await finish();
    check('it earns nothing', (await text('#results-pay')).includes('Your first race is done'), await text('#results-pay'));
    await past('#hangar-tour');
    check('then the hangar, with nothing touched in the career', (await career()).record.races === 0);
    for (let i = 0; i < 6; i++) await page.keyboard.press('Enter');
    check('the tour ends on the calendar', (await text('#hangar-tour h2')) === 'Your first event' && (await text('#hangar-panel h1')).startsWith('Season'), await text('#hangar-tour h2'));
    await page.keyboard.press('Enter');
    await hidden('#hangar-tour');
    check('with the first race ready to go', await page.evaluate(() => /** @type {any} */ (document.activeElement).dataset.line === 'sign' && !!document.querySelector('#hangar-panel .cal-act[data-do="calgo"]')));
    await go('');
    check('after that it is one of the small buttons', !await page.locator('#menu-lesson').isVisible() && await page.locator('#menu-lesson-again').isVisible());
    // Someone who skips it still gets shown round the first time.
    await page.evaluate(() => localStorage.removeItem('pod-proto.lessons'));
    await go('');
    await click('#menu-lesson');
    await click('#lesson-skip');
    await click('#menu-career');
    await shown('#hangar-tour');
    await page.keyboard.press('Escape');
    await hidden('#hangar-tour');
    check('Esc ends the tour and stays in the hangar', await page.locator('#hangar.show').count() === 1);
  },

  async cup(browser, errors) {
    const { page, text, shown, hidden, click, ready, finish, past } = await open(browser, '?autodrive', errors);
    await click('[data-go="practice"]');
    await click('[data-mode="cup"]');
    await click('#setup-start');
    await hidden('#title-screen');
    await ready();
    await finish();
    await past('#standings-screen');
    check('a cup race is scored', await page.locator('#standings-table tr').count() >= 6, await text('#standings-summary'));
    check('and the next one is offered', (await text('#standings-prompt')).includes('race 2 of'));
    await page.keyboard.press('Enter');
    await hidden('#standings-screen');
    await ready();
    check('which starts', await page.evaluate(() => __dev.race.phase !== 'finished'));   // the countdown may be over already
  },

  /** The engine bench, mothballed for now: opened here, so that it still works when it comes back. */
  async bench(browser, errors) {
    const { page, go, text, shown, click, career } = await open(browser, '', errors);
    await page.route('**/engineBuild.js', async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, body: (await response.text()).replace('ENGINE_BENCH = { open: false }', 'ENGINE_BENCH = { open: true }') });
    });
    await go('?autodrive&menu=hangar');
    await shown('#hangar');
    // A setting and a name, tried on the stand, then built into the engine on the pod.
    await page.evaluate(() => document.querySelector('#hangar-tags [data-tag="build"]').click());
    check('the bench leaves an engine as it was sold alone', (await text('#hangar-panel')).includes('As it was sold') && await page.locator('[data-do="buildit"]').isDisabled());
    await click('#hangar-panel [data-do="tune"][data-id="turbine:1"]');
    check('with one engine there is nothing to swap in', await page.locator('[data-do="swap"]').evaluateAll((all) => all.length === 4 && all.every((b) => b.disabled)));
    await click('#hangar-panel [data-do="fire"]');
    check('it shows the airflow, the limit and how it runs', await text('#hangar-panel').then((page) => ['Burner wants', 'under', 'It runs clean'].every((said) => page.includes(said))));
    check('and builds nothing until told to', !(await career()).items.some((it) => it.build));
    await page.fill('#engine-name', 'Old Smokey');
    await click('#hangar-panel [data-do="buildit"]');
    const built = await career(), engine = built.items.find((it) => it.id === built.fitted.engines);
    check('a built engine is saved, on the pod', engine.name === 'Old Smokey' && engine.build.set.turbine === 1, JSON.stringify(engine));
    // A second engine: its burner goes into a new one, built and fitted in one go.
    await page.evaluate(async () => {
      const key = 'pod-proto.career.v2', saved = JSON.parse(localStorage.getItem(key)), { addItem } = await import(new URL('shared/garage.js', document.baseURI).href);
      addItem(saved, { slot: 'engines', part: 'warden', cond: 0.7 });
      addItem(saved, { slot: 'engines', part: 'strada', cond: 0.6 });
      localStorage.setItem(key, JSON.stringify(saved));
    });
    await go('?autodrive&menu=hangar');
    await shown('#hangar');
    await page.evaluate(() => document.querySelector('#hangar-tags [data-tag="build"]').click());
    await page.selectOption('#engine-stand', 'new');
    await click('#hangar-panel [data-do="swap"][data-id="burner:1"]');
    await click('#hangar-panel [data-do="swap"][data-id="turbine:1"]');
    await click('#hangar-panel [data-do="buildfit"]');
    const mixed = await career().then((c) => ({ on: c.items.find((it) => it.id === c.fitted.engines), loose: c.pieces.map((p) => `${p.part} ${p.kind}`).sort() }));
    check('two spares make a new engine, fitted, with the rest loose', mixed.on.build?.burner.part === 'strada' && mixed.on.build.turbine.part === 'warden'
      && mixed.loose.join() === 'strada turbine,warden burner', JSON.stringify(mixed));
    await click('#hangar-panel [data-do="shelf"]');
    await click('#hangar-panel [data-do="piecesell"]');
    check('and a loose piece can be sold', (await career()).pieces.length === 1);
  },

  async career(browser, errors) {
    const { page, go, text, shown, hidden, click, career, ready, finish, line, use, past } = await open(browser, '?menu=hangar&autodrive', errors);
    await shown('#hangar');
    const start = await career();
    check('the hangar opens on a new career', (await text('#hangar-bar .purse')).includes(String(start.credits)), await text('#hangar-bar .purse'));
    for (const place of ['season', 'shop', 'mail', 'bench', 'home', 'crew', 'sponsors', 'pods', 'board']) {
      await page.evaluate((p) => document.querySelector(`#hangar-tags [data-tag="${p}"]`).click(), place);
      await shown('#hangar-panel');
      await click('#hangar-panel [data-do="close"]');
      await hidden('#hangar-panel');
    }
    check('every place in it opens', true);

    // The shops: every page opens with its pictures, and a part goes from a page to the basket to the pod.
    await page.evaluate(() => document.querySelector('#hangar-tags [data-tag="mail"]').click());
    const pictures = (within = '') => page.waitForFunction((w) => document.querySelectorAll(`${w} .photo`).length && !document.querySelector('img[data-photo]'), within);
    const site = (id) => click(`#hangar-panel [data-do="site"][data-id="${id}"]`);
    await pictures('.list-rows');
    const inside = () => page.locator('#hangar-panel .list-row').count(), category = (id) => click(`#hangar-panel .list-kinds [data-id="${id}"]`);
    check('the computer opens on every maker', await inside() === 17, String(await inside()));
    const seen = {};
    for (const maker of ['nettle', 'eisling', 'garrison', 'stock']) {
      await site('makers');
      await line(maker);
      await pictures();
      seen[maker] = `${await page.locator('#hangar-panel .list-kinds .setting-row button').count()}:${await inside()}`;
    }
    check('a showroom has its maker\'s machines and parts, one kind at a time', String(Object.values(seen)) === '0:2,0:3,11:3,8:1', JSON.stringify(seen));
    await site('machines'); await category('race'); await pictures('.list-rows');
    check('and so does the list of every machine', await inside() === 9);
    for (const id of ['index', 'used', 'yard']) { await site(id); await pictures(); }
    await site('makers'); await line('stock'); await category('compressor');
    await use('new:compressor:stock', 'add');
    await site('basket');
    await use('orderfit', 'orderfit');
    const shopped = await career();
    check('an order is paid for and fitted', shopped.credits === start.credits - 300 && shopped.items.find((it) => it.id === shopped.fitted.compressor).part === 'stock', `${shopped.credits} cr`);
    await click('#hangar-panel [data-do="close"]');

    // The engine bench is shut (ENGINE_BENCH): no way to it, but what it made still races and sells.
    check('there is no engine bench', await page.locator('[data-tag="build"]').count() === 0);
    await page.evaluate(() => document.querySelector('#hangar-tags [data-tag="engines"]').click());
    check('nor a button to it', await page.locator('[data-do="openup"]').count() === 0);
    await page.evaluate(async () => {
      const key = 'pod-proto.career.v2', saved = JSON.parse(localStorage.getItem(key)), piece = (part) => ({ part, cond: 0.8, used: true });
      const engine = saved.items.find((it) => it.id === saved.fitted.engines);
      Object.assign(engine, { name: 'Old Smokey', build: { burner: piece('warden'), turbine: piece('strada'), set: { burner: -1, turbine: 0, compressor: 0 } } });
      saved.pieces = [{ id: 'q900', kind: 'burner', ...piece('strada') }];
      localStorage.setItem(key, JSON.stringify(saved));
    });
    await go('?autodrive&menu=hangar');
    await shown('#hangar');
    await page.evaluate(() => document.querySelector('#hangar-tags [data-tag="engines"]').click());
    check('an engine built before is still on the pod', (await text('#hangar-panel')).includes('Old Smokey'));
    await page.evaluate(() => document.querySelector('#hangar-tags [data-tag="shop"]').click());
    const loose = await career();
    await category('yours');
    await use('q900', 'piecesell');
    const sold = await career();
    check('and a loose piece sells at the junk yard', loose.pieces.length === 1 && sold.pieces.length === 0 && sold.credits > loose.credits);
    // Hulls: a career from before them moves over, keeping the old save. Then one is traded in for another at the Shipyard.
    const old = await page.evaluate(() => {
      const key = 'pod-proto.career.v2', saved = JSON.parse(localStorage.getItem(key)), old = (id, slot, part) => ({ id, slot, part, cond: 0.85, used: true });
      saved.items = saved.items.filter((it) => it.slot !== 'hull').concat(old('p901', 'cockpit', 'tub'), old('p902', 'plating', 'service'), old('p903', 'rigging', 'struts'));
      delete saved.fitted.hull;
      Object.assign(saved, { v: 2, credits: 5000, fitted: { ...saved.fitted, cockpit: 'p901', plating: 'p902', rigging: 'p903' } });
      localStorage.setItem(key, JSON.stringify(saved));
      return localStorage.getItem(key);
    });
    await go('?autodrive&menu=hangar');
    await shown('#hangar');
    const moved = await career(), hullOf = (c) => c.items.find((it) => it.id === c.fitted.hull);
    check('a career from before hulls gets one, and its old save is kept', hullOf(moved)?.part === 'faithful' && moved.credits >= 5000 && await page.evaluate(() => localStorage.getItem('pod-proto.career.v2.before-hulls')) === old);
    await page.evaluate(() => document.querySelector('#hangar-tags [data-tag="hull"]').click());
    check('the hull has a page of its own', (await text('#hangar-panel')).includes('Old Faithful') && (await text('#hangar-panel')).includes('Trade it in'));
    if (process.env.HULL_SHOT) await page.screenshot({ path: `${process.env.HULL_SHOT}-panel.png` });
    await line('shop');
    if (process.env.HULL_SHOT) { await page.waitForTimeout(1500); await page.screenshot({ path: `${process.env.HULL_SHOT}-shop.png` }); }
    await use('new:hull:tug', 'trade');
    const traded = await career();
    check('a hull is traded in for another', hullOf(traded).part === 'tug' && traded.items.length === moved.items.length && traded.credits < moved.credits && traded.pod.name === moved.pod.name, `${moved.credits} to ${traded.credits} cr`);
    // Back to the same career as before for what follows.
    await page.evaluate((c) => localStorage.setItem('pod-proto.career.v2', JSON.stringify(c)), shopped);
    await go('?autodrive&menu=hangar');
    await shown('#hangar');
    await page.evaluate(() => document.querySelector('#hangar-tags [data-tag="home"]').click());
    await use('salt-mile', 'sethome');
    await use('salt-mile', 'test');
    await hidden('#hangar');
    await finish();
    check('a test run pays nothing', (await text('#results-pay')).includes('no prize') && (await career()).credits === shopped.credits);
    await past('#hangar');

    await page.evaluate(() => document.querySelector('#hangar-tags [data-tag="sponsors"]').click());
    await line('letters');
    await page.locator('#hangar-panel .list-row[data-id^="sponsor:"]').first().click();
    await click('#hangar-panel [data-do="stick"]');
    const [sticker] = (await career()).sponsors;
    check('a small sponsor is stuck on the pod', !!sticker && sticker.races === 6);
    await click('#hangar-panel [data-do="close"]');

    await page.evaluate(() => document.querySelector('#hangar-tags [data-tag="crew"]').click());
    await use('tuned', 'hire');
    await click('#hangar-panel [data-do="close"]');
    await page.evaluate(() => document.querySelector('#hangar-tags [data-tag="board"]').click());
    check('a season starts with an open race, which says it scores nothing', /No league points: money only/.test(await text('#hangar-panel')));
    await click('#hangar-panel [data-do="calgo"]');
    await hidden('#hangar');
    await shown('#ready-screen');
    check('the setup page says that it scores no points', (await text('#ready-kind')).includes('no league points'), await text('#ready-kind'));
    await finish();
    const paid = await career();
    check('an open race pays and is recorded', paid.credits > shopped.credits && paid.record.races === 1, await text('#results-pay'));
    check('and says that it scored no points, and what will', /no league points for anyone\. Next that scores: .+, .*\d/.test(await text('#results-pay')), await text('#results-pay'));
    check('and counts towards the sponsor\'s contract', paid.sponsors[0].races === 5);
    await past('#hangar');
    const opened = await career();
    check('and goes back to the hangar, scoring nothing and moving the calendar on', opened.season.at > 0 && opened.season.day > 0 && !opened.season.points.you, JSON.stringify(opened.season.results));

    await page.evaluate(() => document.querySelector('#hangar-tags [data-tag="board"]').click());
    await skipOpens({ career, click });
    await click('#hangar-panel [data-do="calgo"]');
    await hidden('#hangar');
    await shown('#ready-screen');
    check('and that one with points scores them', (await text('#ready-kind')).includes('Scores league points'), await text('#ready-kind'));
    await ready();
    await page.evaluate(() => __dev.fastForward(8));
    await page.keyboard.press('r');
    check('a season race cannot be restarted', await page.evaluate(() => __dev.race.phase !== 'countdown'));
    await finish();
    await past('#standings-screen');
    const s = (await career()).season;
    check('a season race is scored in the career', s.at > 0 || s.run?.t.round > 0, await text('#standings-summary'));

    // Leaving part way through a race: the damage and the result count.
    await go('?menu=hangar&autodrive');
    await page.evaluate(() => document.querySelector('#hangar-tags [data-tag="board"]').click());
    await click('#hangar-panel [data-do="calgo"]');
    await ready();
    await page.evaluate(() => __dev.fastForward(8));
    const before = (await career()).season;
    await page.keyboard.press('p'); await shown('#pause-screen');
    await page.keyboard.press('q'); await shown('#hangar');
    const after = (await career()).season;
    check('retiring from a season race counts', after.at > before.at || (after.run?.t.round ?? 0) > (before.run?.t.round ?? 0));

    // The Dash Trophy bars air brakes: the season board says so, and one press takes them off and lets the pod in.
    await page.evaluate(async () => {
      const [C, S, store] = await Promise.all(['./shared/career.js', './shared/season.js', './client/careerStore.js'].map((file) => import(file)));
      let c;
      for (let i = 0; i < 100; i++) {
        c = C.newCareer(3);
        const [yard, territory] = c.season.leagues;
        [yard[yard.indexOf('you')], territory[0]] = [territory[0], 'you'];
        delete c.season.calendar;
        c = C.sanitizeCareer(JSON.parse(JSON.stringify(c)));
        while (!c.season.calendar[c.season.at].cup) C.skipLeagueEvent(c);
        if (S.eventInfo(c.season.calendar[c.season.at]).name !== 'Dash Trophy') do C.skipLeagueEvent(c); while (!c.season.calendar[c.season.at].cup);
        if (S.eventInfo(c.season.calendar[c.season.at]).name === 'Dash Trophy') break;
      }
      store.saveCareer(c);
    });
    await go('?menu=hangar&autodrive');
    await page.evaluate(() => document.querySelector('#hangar-tags [data-tag="board"]').click());
    await click('#hangar-panel [data-do="calsign"]');
    check('the calendar says why a pod is kept out', (await text('.cal-side')).includes('No air brakes') && (await text('.cal-act[data-line="go"]')).includes('loaner'), await text('.cal-side'));
    await click('#hangar-panel .cal-act.fix');
    await page.locator('.cal-act.fix').waitFor({ state: 'detached' });
    check('and one press lets it in', (await text('.cal-side')).includes('Your frame can enter') && !(await text('[data-line="go"]')).includes('loaner'), await text('.cal-side'));
    await click('[data-do="calgo"]');
    await hidden('#hangar');
    await finish();
    await past('#standings-screen');
    await page.keyboard.press('Escape');
    await shown('#hangar');
    const { run } = (await career()).season;
    check('Esc between races goes to the road garage, with the championship under way', run.t.round === 1 && !run.loaner && (await text('[data-line="go"]')).includes('Race 2 of 3'));

    await go('?menu=settings');
    await click('[data-go="reset"]');
    check('starting again says what you lose', (await text('#reset-note')).includes('You lose your'));
    await click('[data-action="reset-career"]');
    await shown('#hangar');
    const fresh = await career();
    check('and gives a new career', fresh.record.races === 0 && fresh.credits === start.credits);
  },

  /** The calendar on a controller: getting about, signing up, a clash, a DNS, and the race it leads to. CALENDAR_SHOT=path saves pictures. */
  async calendar(browser, errors) {
    const { page, go, text, shown, hidden, career } = await open(browser, '?menu=hangar', errors);
    // The Territory Series in April: a race signed up for in a few days, a championship much later, and something else on both days.
    await page.evaluate(async () => {
      const [C, store] = await Promise.all(['shared/career.js', 'client/careerStore.js'].map((file) => import(new URL(file, document.baseURI).href)));
      const c = C.newCareer(3), [yard, territory] = c.season.leagues;
      [yard[yard.indexOf('you')], territory[0]] = [territory[0], 'you'];
      Object.assign(c.season, { at: 1, day: 96, results: [null] });
      c.season.calendar = [
        { open: 'desert', day: 9 }, { track: 'flats', day: 100, in: true, signed: 40 }, { open: 'foundry', day: 100 }, { open: 'rockfall', day: 121 },
        { cup: 'dash-trophy', day: 210 }, { open: 'flats', day: 210 }, { open: 'mesa', day: 224 }, { cup: 'canyon-cup', day: 322 },
      ];
      c.credits = 5000;
      store.saveCareer(c);
    });
    await go('?menu=hangar');
    await shown('#hangar');
    const { press, frames } = await madeUpPad(page);
    const CROSS = 0, CIRCLE = 1, SQUARE = 2, TRIANGLE = 3, L1 = 4, L2 = 6, R2 = 7, DOWN = 13, LEFT = 14, RIGHT = 15;
    const shot = async (name) => { if (process.env.CALENDAR_SHOT) await page.screenshot({ path: `${process.env.CALENDAR_SHOT}-${name}.png` }); };
    const lit = () => text('#hangar-panel .cal-side .cal-name'), side = () => text('#hangar-panel .cal-side'), foot = () => text('#hangar-panel .list-foot');
    const mine = async () => (await career()).season.calendar.filter((e) => e.in).map((e) => e.cup ?? e.track ?? e.open).join();
    await page.evaluate(() => /** @type {any} */ (document.querySelector('#hangar-tags [data-tag="board"]')).click());
    await shown('#hangar-panel');
    check('the calendar opens on the event you signed up for', (await lit()).includes('Salt Flats') && (await foot()).includes('Get ready') && (await side()).includes('League points: 25 for the win'), await lit());
    await shot('month');

    await press(RIGHT);
    check('the d-pad goes to the next event, on the same day', (await lit()).startsWith('Foundry') && (await side()).includes('Clashes with the Salt Flats Trial'), await side());
    await press(CROSS);
    check('swapping this late asks first, with the answer that changes nothing lit', (await side()).includes('DNS: no points') && await page.evaluate(() => /** @type {any} */ (document.activeElement).dataset.do === 'calno') && await mine() === 'flats', await side());
    await shot('ask');
    await press(CROSS);
    check('and that answer changes nothing', await mine() === 'flats' && await page.locator('.cal-ask').count() === 0);
    await press(RIGHT);
    check('and on to the next month', (await lit()).startsWith('Rockfall') && (await text('.cal-strip .on')).startsWith('May'), await lit());
    check('one for money says so, and which is the next to score', (await side()).includes('No league points: money only') && (await side()).includes('The next to score is the Salt Flats Trial'), await side());
    await press(CROSS);
    check('Cross signs up', await mine() === 'flats,rockfall', await mine());
    await press(SQUARE);
    check('and Square pulls out again', await mine() === 'flats', await mine());

    for (let i = 0; i < 2; i++) await press(R2);
    check('R2 turns the months', (await text('.cal-strip .on')).startsWith('Jul') && (await lit()) === 'Dash Trophy', await lit());
    await press(CROSS); await press(DOWN);
    check('down goes to what else is on that day', (await lit()).startsWith('Salt Flats') && (await side()).includes('You can still swap for free'), await side());
    await press(CROSS);
    check('a swap in good time asks nothing', await mine() === 'flats,flats', await mine());

    await press(TRIANGLE);
    check('Triangle shows the full year, with every event in it', await page.locator('.cal-year button').count() === 12 && await page.locator('.cal-year u').count() >= 10, await lit());
    await shot('year');
    await press(DOWN);
    check('where the d-pad goes from month to month', (await lit()) === 'November', await lit());
    await press(CROSS);
    check('and Cross opens one', (await lit()) === 'Canyon Cup' && await page.locator('.cal-year').count() === 0, await lit());
    await press(TRIANGLE); await press(CIRCLE);
    check('Circle leaves the year for the month', await page.locator('.cal-grid').count() === 1);
    await press(CIRCLE); await hidden('#hangar-panel');

    // A swap made late, for good.
    await page.evaluate(() => /** @type {any} */ (document.querySelector('#hangar-tags [data-tag="board"]')).click());
    await press(RIGHT); await press(CROSS); await press(LEFT); await press(CROSS);
    const swapped = await career(), missed = swapped.season.calendar.find((e) => e.track === 'flats');
    check('a late swap is a DNS, and the fee is gone', missed.dns && swapped.credits < 5000 && (await mine()).startsWith('foundry'), `${swapped.credits} cr, ${await mine()}`);
    // Straight to a race further on: it says what goes by, and then you are there.
    for (let i = 0; i < 20 && !(await foot()).includes('Get ready'); i++) await press(RIGHT);
    await press(RIGHT); while (!(await foot()).includes('Get ready')) await press(RIGHT);
    const far = await lit(), on = () => page.evaluate(() => /** @type {any} */ (document.activeElement).dataset.line);
    await press(CROSS);
    check('Cross goes in to what you can do about it, with the race lit', await on() === 'go' && (await foot()).includes('Race it'), await foot());
    await press(DOWN);
    check('down is what you fly, and right picks the loaner', await on() === 'fly', await on());
    await press(RIGHT);
    check('for half the prize, which the race says', (await side()).includes('Race it, in the loaner') && await on() === 'fly', await side());
    await press(RIGHT); await press(CIRCLE);
    check('Circle goes back to the month', await on() === undefined && await lit() === far, await lit());
    await press(CROSS); await press(CROSS);
    check('racing one further on says what goes by first, with not yet lit', (await side()).includes('goes by without you') && (await side()).includes('Foundry Grounds') && await page.evaluate(() => /** @type {any} */ (document.activeElement).dataset.do === 'calno'), await side());
    await shot('go');
    await press(CROSS);
    check('and not yet changes nothing', (await mine()).startsWith('foundry') && await lit() === far, await mine());
    for (let i = 0; i < 2; i++) await press(L2);
    await page.evaluate(() => /** @type {any} */ (document.querySelector('.cal-event.past, .cal-event.dns') ?? document.querySelector('.cal-strip [data-id="3"]')).click());
    for (let i = 0; i < 20 && !(await lit()).startsWith('Foundry'); i++) await press(RIGHT);
    await press(LEFT);
    check('which the calendar shows', (await side()).includes('DNS. You signed up'), await side());
    // An empty slot: the line for it leads to that slot, and closing that comes back to the event.
    const whole = await page.evaluate(async () => {
      const store = await import(new URL('client/careerStore.js', document.baseURI).href), c = store.loadCareer(), was = JSON.stringify(c);
      c.fitted.compressor = null;
      store.saveCareer(c);
      return was;
    });
    await go('?menu=hangar'); await shown('#hangar');
    const pad = await madeUpPad(page), openBoard = () => page.evaluate(() => /** @type {any} */ (document.querySelector('#hangar-tags [data-tag="board"]')).click());
    await openBoard();
    await pad.press(CROSS);
    const event = await lit(), why = await side();
    await pad.press(CROSS);
    const there = await text('#hangar-panel h1'), back = await foot();
    await pad.press(CIRCLE);
    check('what keeps your frame out is a press away, and closing it comes back to the event', why.includes('Fill the empty slot') && await page.locator('#hangar-panel.show .cal-page.inside').count() === 1 && back.includes('Back to the event') && await lit() === event, `${there}: ${back}`);
    await page.evaluate(async (was) => { const store = await import(new URL('client/careerStore.js', document.baseURI).href); store.saveCareer(JSON.parse(was)); }, whole);
    await go('?menu=hangar'); await shown('#hangar');
    const last = await madeUpPad(page);
    await openBoard();
    await last.press(L1); await last.press(5);
    check('and coming back to it lights the one you swapped to', (await lit()).startsWith('Foundry') && (await foot()).includes('Get ready'), await lit());
    await last.press(CROSS);
    await last.press(CROSS);
    await hidden('#hangar'); await shown('#ready-screen');
    check('Cross on the calendar goes straight to the race', (await career()).season.run?.t.tracks.join() === 'foundry');
    await last.frames();
  },

  /** A rival's showdown on the day of a trial, taken on and raced with a controller, and an invitation. CALLOUT_SHOT=path saves pictures. */
  async showdown(browser, errors) {
    const { page, go, text, shown, hidden, career, finish, toast } = await open(browser, '?menu=hangar', errors);
    await page.evaluate(async () => {
      const [C, store] = await Promise.all(['shared/career.js', 'client/careerStore.js'].map((file) => import(new URL(file, document.baseURI).href)));
      const c = C.newCareer(3), [yard, territory] = c.season.leagues;
      [yard[yard.indexOf('you')], territory[0]] = [territory[0], 'you'];
      Object.assign(c.season, { at: 1, day: 97, results: [null] });
      c.season.calendar = [
        { open: 'desert', day: 9 }, { track: 'flats', day: 100, in: true, signed: 40 }, { open: 'mesa', duel: territory[3], stake: 400, day: 100 }, { open: 'rockfall', day: 121 },
        { open: 'foundry', invite: 'winners', day: 149 }, { cup: 'dash-trophy', day: 210 }, { cup: 'canyon-cup', day: 322 },
      ];
      c.credits = 980;
      store.saveCareer(c);
    });
    await go('?menu=hangar&autodrive');
    await shown('#hangar');
    check('a rival who calls you out says so in the hangar', (await text('#hangar-mail')).includes('wants a showdown for 400 cr'), await text('#hangar-mail'));
    const { press, frames } = await madeUpPad(page);
    const CROSS = 0, SQUARE = 2, DOWN = 13;
    const shot = async (name) => { if (process.env.CALLOUT_SHOT) await page.screenshot({ path: `${process.env.CALLOUT_SHOT}-${name}.png` }); };
    const place = (name) => page.evaluate((p) => /** @type {any} */ (document.querySelector(`#hangar-tags [data-tag="${p}"]`)).click(), name);
    const side = () => text('#hangar-panel .cal-side'), foot = () => text('#hangar-panel .list-foot');
    await place('board');
    check('the calendar opens on the showdown', (await side()).includes('You put up400 cr') && (await side()).includes('Winner takes800 cr') && (await foot()).includes('Turn it down'), await side());
    await shot('offer');
    await press(CROSS);
    check('taking it on asks first when it costs the trial', (await side()).includes('is a DNS') && await page.evaluate(() => /** @type {any} */ (document.activeElement).dataset.do === 'calno' && document.activeElement.getBoundingClientRect().bottom <= document.querySelector('#hangar-panel .list-foot').getBoundingClientRect().top), await side());
    await shot('ask');
    await press(DOWN); await press(CROSS);
    const taken = await career();
    check('and then your stake is down, and the trial and its fee are gone', taken.credits === 980 - 400 - 50 && taken.season.calendar[1].dns && taken.season.calendar[2].in, `${taken.credits} cr`);
    await press(CROSS); await press(CROSS);         // in to it, and straight to the race
    await hidden('#hangar');
    await finish();
    check('it is a race for two', await page.evaluate(() => __dev.pods.length) === 2);
    await shot('results');
    const pay = await text('#results-pay');
    await press(CROSS);
    await page.waitForFunction(() => !!document.querySelector('#podium-screen.show, #hangar.show'));
    if (await page.locator('#podium-screen.show').count()) await press(CROSS);
    await shown('#hangar');
    const after = await career(), { how } = after.season.calendar[2];
    check('and the winner takes it all', (how === 'won' && pay.includes('800 cr is yours')) || (how === 'lost' && /takes your 400 cr|Your 400 cr is/.test(pay)) || how === 'drawn', `${how}: ${pay}`);

    await place('board');
    await page.locator('#hangar-panel .cal-strip [data-id="4"]').click();
    await page.locator('#hangar-panel .cal-event.call:not(.past)').first().click();
    check('an invitation says what it is for', (await side()).includes('Winners\' Table') && (await side()).includes('invited for winning three times') && (await foot()).includes('Sign up'), await side());
    await shot('invite');

    // Another one, turned down.
    await page.evaluate(async () => {
      const store = await import(new URL('client/careerStore.js', document.baseURI).href), c = store.loadCareer(), s = c.season;
      s.calendar = s.calendar.filter((e, i) => i < s.at || !e.duel);
      s.calendar.splice(s.at, 0, { open: 'mesa', duel: s.leagues[1][4], stake: 100, day: s.day });
      c.credits = 1000;
      store.saveCareer(c);
    });
    await go('?menu=hangar');
    await shown('#hangar');
    const pad = await madeUpPad(page);
    await place('board');
    await pad.press(SQUARE);
    const refused = await career();
    check('Square turns one down, for nothing', refused.credits === 1000 && !refused.season.calendar.some((e) => e.duel && !e.how) && !(await side()).includes('showdown'), await side());
    await pad.frames();
  },

  /** The messages on the computer, answered with a controller: the strip that says there are some, a race that waits for an answer, and each kind of letter. */
  async messages(browser, errors) {
    const { page, go, text, shown, career } = await open(browser, '?menu=hangar', errors, { mail: true });
    await page.evaluate(async () => {
      const [C, store] = await Promise.all(['shared/career.js', 'client/careerStore.js'].map((file) => import(new URL(file, document.baseURI).href)));
      const c = C.newCareer(3), [yard, territory] = c.season.leagues;
      [yard[yard.indexOf('you')], territory[0]] = [territory[0], 'you'];
      Object.assign(c.season, { at: 1, day: 97, results: [null], last: { n: 1, league: 1, place: 2, to: 1, bonus: 0 } });
      c.season.calendar = [
        { open: 'desert', day: 9 }, { track: 'flats', day: 100, in: true, signed: 40 }, { open: 'mesa', duel: territory[3], stake: 400, day: 100 },
        { open: 'foundry', invite: 'winners', day: 149 }, { cup: 'dash-trophy', day: 210 }, { cup: 'canyon-cup', day: 322 },
      ];
      c.credits = 980;
      store.saveCareer(c);
    });
    await go('?menu=hangar&autodrive');
    await shown('#hangar');
    let { press } = await madeUpPad(page);
    const CROSS = 0, CIRCLE = 1, SQUARE = 2, TOUCHPAD = 17;
    const strip = () => text('#hangar-mail'), foot = () => text('#hangar-panel .list-foot'), lit = () => text('#hangar-panel .list-lit');
    const at = (id) => page.evaluate((i) => /** @type {any} */ (document.querySelector(`#hangar-panel .list-row[data-id^="${i}"]`)).focus(), id);
    const place = (name) => page.evaluate((p) => /** @type {any} */ (document.querySelector(`#hangar-tags [data-tag="${p}"]`)).click(), name);
    const card = () => text('#hangar-news');
    check('a card stops you as you come in: who has written, and where letters are kept', /\d+ new messages/.test(await card()) && (await card()).includes('wants a showdown for 400 cr') && (await card()).includes('on the computer') && await page.evaluate(() => /** @type {any} */ (document.activeElement).dataset.do === 'mailread'), await card());
    await page.waitForTimeout(600);
    await press(CIRCLE);
    check('Circle leaves it for later, and you are in the hangar', !await card() && await page.locator('#hangar.show.on-foot').count() === 1);
    await go('?menu=hangar&autodrive');
    await shown('#hangar');
    check('it does not stop you twice for the same letters', !await card() && (await career()).mail.told.length > 3);
    ({ press } = await madeUpPad(page));
    check('the computer says how many wait', /Computer: \d+ messages/.test(await text('#hangar-tags [data-tag="mail"]')));
    await page.evaluate(async () => { const store = await import(new URL('client/careerStore.js', document.baseURI).href), c = store.loadCareer(); c.mail = { read: [], told: [], met: false }; store.saveCareer(c); });
    await go('?menu=hangar&autodrive');
    await shown('#hangar');
    ({ press } = await madeUpPad(page));
    await page.waitForTimeout(600);
    await press(CROSS);
    check('Cross on the card opens the letters', !await card() && (await foot()).includes('Take it on for 400 cr'), await foot());
    await page.evaluate(async () => { const store = await import(new URL('client/careerStore.js', document.baseURI).href), c = store.loadCareer(); c.mail.read = []; store.saveCareer(c); });
    await go('?menu=hangar&autodrive');
    await shown('#hangar');
    ({ press } = await madeUpPad(page));
    check('a strip says who has written, and that there is more', /^\d+ new messages.*wants a showdown for 400 cr\. Answer by/.test(await strip()), await strip());
    await place('season');
    check('over a page too, and covers none of it', await page.evaluate(() => document.querySelector('#hangar-mail').getBoundingClientRect().bottom <= document.querySelector('#hangar-panel').getBoundingClientRect().top && document.querySelector('#hangar-panel .list-foot').getBoundingClientRect().bottom <= innerHeight));
    await press(TOUCHPAD);
    check('the touchpad opens the messages on the showdown', (await lit()).includes('wants a showdown') && (await lit()).includes('Answer by') && (await foot()).includes('Turn it down') && await page.locator('.list-row .mid').count() > 3, await lit());
    check('and there is no strip over them', !await strip());
    await press(CIRCLE);
    check('read but not answered, the showdown still says so', (await strip()).includes('Waiting for your answer'), await strip());
    await place('board');
    await page.locator('#hangar-panel .cal-event.points:not(.past)').first().click();
    await page.evaluate(() => /** @type {any} */ (document.querySelector('#hangar-panel [data-do="calgo"]')).click());
    check('racing the trial on its day says first that the answer is no', (await text('#hangar-panel .cal-side')).includes('your answer is no') && await page.locator('#hangar.show').count() === 1, await text('#hangar-panel .cal-side'));
    await press(TOUCHPAD);
    await at('invite:');
    await press(SQUARE);
    check('an invitation opens on the calendar', (await text('#hangar-panel .cal-side')).includes('Winners\' Table'));
    await press(TOUCHPAD);
    await at('maker:');
    await press(CROSS);
    check('a maker with more than one offer asks which', (await lit()).includes('Cash') && (await lit()).includes('Not yet'), await lit());
    await page.locator('#hangar-panel [data-do="sign"][data-id$=":cash"]').focus();
    await press(CROSS);
    check('and you can sign on the spot', (await career()).deal?.kind === 'cash' && !await page.locator('.list-row[data-id^="maker:"]').count());
    await at('sponsor:');
    await press(CROSS);
    check('so can a small sponsor', (await career()).sponsors.length === 1);
    await at('duel:');
    await press(CROSS);
    check('taking on a showdown that costs a DNS asks first', (await lit()).includes('is a DNS') && !(await career()).season.calendar[2].in, await lit());
    await page.locator('#hangar-panel [data-do="msgyes"]').focus();
    await press(CROSS);
    const taken = await career();
    check('and then it is on', taken.season.calendar[2].in && taken.season.calendar[1].dns && !await page.locator('.list-row[data-id^="duel:"]').count(), `${taken.credits} cr`);
    await press(CIRCLE);
    check('with everything read and answered there is no strip', !await strip(), await strip());
    await go('?menu=hangar');
    await shown('#hangar');
    check('nor after the game was closed', !await strip(), await strip());
  },

  /** A championship away from home: packing for it, the road garage between its races, the crew's tab, the spare pod and the winnings at the end. */
  async road(browser, errors) {
    const { page, go, text, shown, hidden, click, career, ready, finish, line, use, past } = await open(browser, '?menu=hangar&autodrive', errors);
    const place = (name) => page.evaluate((p) => document.querySelector(`#hangar-tags [data-tag="${p}"]`).click(), name);
    const shot = async (name) => { if (process.env.ROAD_SHOT) { await page.waitForTimeout(1500); await page.screenshot({ path: `${process.env.ROAD_SHOT}-${name}.png` }); } };
    await shown('#hangar');
    // The Territory Series, where a spare pod may come along: its first championship is next, with a second pod in a bay.
    await page.evaluate(async () => {
      const [C, B, Shops, store] = await Promise.all(['shared/career.js', 'shared/podBays.js', 'shared/shops.js', 'client/careerStore.js'].map((file) => import(new URL(file, document.baseURI).href)));
      let c = C.newCareer(3);
      const [yard, territory] = c.season.leagues;
      [yard[yard.indexOf('you')], territory[0]] = [territory[0], 'you'];
      c.season.calendar = [{ open: 'desert' }, { track: 'flats' }, { open: 'foundry' }, { cup: 'canyon-cup' }, { open: 'flats' }, { cup: 'dash-trophy' }];
      c = C.sanitizeCareer(JSON.parse(JSON.stringify(c)));
      while (!c.season.calendar[c.season.at].cup) C.skipLeagueEvent(c);
      c.credits = 30000;
      const ok = [B.buyBay(c), B.buyFactory(c, 'sharktooth'), Shops.orderParts(c, ['new:compressor:stock'])];
      if (ok.some((x) => x?.ok === false)) throw new Error(JSON.stringify(ok));
      c.credits = 0;
      store.saveCareer(c);
    });
    await go('?menu=hangar&autodrive');
    await shown('#hangar');
    await place('board');
    check('the calendar opens on the championship', (await text('#hangar-panel .cal-side .cal-name')) === 'Canyon Cup' && await page.locator('#hangar-panel .cal-event.on').count() === 1, await text('#hangar-panel .cal-when'));
    await shot('calendar');
    await click('#hangar-panel [data-do="calsign"]');
    await click('#hangar-panel [data-line="pack"]');
    await shot('pack');
    await click('#hangar-panel .list-foot [data-do="pack"]');
    await line('^=pod:');
    await click('#hangar-panel .list-foot [data-do="packpod"]');
    const packed = (await career()).season.pack;
    check('a part and a spare pod are packed', packed.parts.length === 1 && !!packed.spare, JSON.stringify(packed));
    await click('#hangar-panel .list-foot .back');
    check('Back from packing goes to the event it is for', (await text('#hangar-panel [data-line="pack"]')).includes('2 things'), await text('#hangar-panel .cal-side'));
    await shot('next');
    await click('#hangar-panel [data-do="calgo"]');
    await hidden('#hangar');
    const had = (await career()).credits;
    await finish();
    check('the prize is held until the championship is over', (await career()).credits === had, await text('#results-pay'));
    await past('#standings-screen');
    await page.keyboard.press('Enter');
    await shown('#hangar');
    const tags = () => page.evaluate(() => [...document.querySelectorAll('#hangar-tags .place')].map((t) => /** @type {any} */ (t).dataset.tag).join());
    check('after a race you are in the road garage, with no shops', await tags() === 'season,board,bench,leave', await tags());
    await shot('road-panel');
    await click('#hangar-panel [data-do="close"]');
    await hidden('#hangar-panel');
    await shot('road');

    // Wrecked, with no money: the crew mend it on the tab, or the spare takes over.
    await page.evaluate(async () => {
      const store = await import(new URL('client/careerStore.js', document.baseURI).href), c = store.loadCareer();
      for (const it of c.items) it.cond = Math.min(it.cond, 0.5);      // the spare pod's parts too
      c.season.run.wrecked = true;
      store.saveCareer(c);
    });
    await go('?menu=hangar&autodrive');
    await shown('#hangar');
    await place('board');
    await shot('wrecked');
    const own = (await career()).pod.name;
    await click('#hangar-panel .cal-act[data-do="usespare"]');
    const swapped = await career();
    check('the spare takes over from a destroyed pod', swapped.pod.name !== own && !!swapped.season.run.spared, `${own}, then ${swapped.pod.name}`);
    await click('#hangar-panel [data-do="close"]');
    const { press } = await madeUpPad(page);
    await press(2);
    const mended = await career();
    check('repairs go on the crew\'s tab', mended.tab > 0 && mended.credits === 0, `${mended.tab} cr`);
    await shot('tab');

    // Every place in the tent can be walked to, and is offered to a controller there.
    const wrong = await page.evaluate(async () => {
      const room = await import(new URL('client/hangarScene.js', document.baseURI).href), walk = await import(new URL('client/hangarWalk.js', document.baseURI).href);
      const solids = room.solids(), clear = (x, z) => solids.every((s) => { const [a, b] = walk.pushOut(x, z, s); return a === x && b === z; });
      room.stand();
      const start = [Math.round(walk.walker.x * 2), Math.round(walk.walker.z * 2)], seen = new Set([start.join()]), queue = [start], out = [];
      while (queue.length && seen.size < 6000) {
        const [i, j] = queue.pop();
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const next = [i + di, j + dj], key = next.join();
          if (!seen.has(key) && clear(next[0] / 2, next[1] / 2)) { seen.add(key); queue.push(next); }
        }
      }
      if (seen.size > 5000) out.push('a way out through the walls');
      for (const kind of ['season', 'board', 'bench', 'leave']) {
        room.stand(kind);
        const { x, z } = walk.walker;
        if (!clear(x, z) || ![0, 1].some((a) => [0, 1].some((b) => seen.has(`${Math.floor(x * 2) + a},${Math.floor(z * 2) + b}`)))) out.push(kind);
      }
      room.stand('board');
      return out;
    });
    check('you can walk to every place in the tent', !wrong.length, wrong.join(', '));
    await page.waitForFunction(() => document.getElementById('hangar-use').textContent.includes('Calendar'));
    await press(0); await shown('#hangar-panel');
    check('and Cross on the calendar has the next race ready', await page.evaluate(() => /** @type {any} */ (document.activeElement).dataset.line === 'go' && !!document.querySelector('#hangar-panel .cal-act[data-do="calgo"]')), await text('#hangar-panel .list-foot'));

    // To the end of it: paid then, with the tab taken out, and home again with your own pod.
    const rounds = await page.evaluate(async () => (await import(new URL('shared/season.js', document.baseURI).href)).eventInfo(JSON.parse(localStorage.getItem('pod-proto.career.v2')).season.calendar.find((e) => e.cup)).tracks.length);
    for (let i = 1; i < rounds; i++) {
      await place('board');
      await click('#hangar-panel [data-do="calgo"]');
      await hidden('#hangar');
      await finish();
      await past('#standings-screen');
      if (i === rounds - 1) { await shot('paid'); check('the end of it lists the winnings and the tab', /winnings/i.test(await text('#standings-pay')) && /tab/i.test(await text('#standings-pay')), await text('#standings-pay')); }
      await page.keyboard.press('Enter');
      await shown('#hangar');
    }
    const home = await career();
    check('home again: paid, with your own pod on the stands and the shops back', (home.credits > 0 || home.tab < mended.tab) && home.pod.name === own && !home.season.run && (await tags()).includes('shop'), `${home.credits} cr, ${home.tab} on the tab`);
  },

  /** A road machine all the way: bought, raced as it was sold, made into a racer a step at a time, and raced as a GT. ROAD_SHOT=path saves pictures. */
  async showroom(browser, errors) {
    const { page, go, text, shown, hidden, click, career, ready, finish, line, use, past } = await open(browser, '?menu=hangar&autodrive', errors);
    const place = (name) => page.evaluate((p) => document.querySelector(`#hangar-tags [data-tag="${p}"]`).click(), name);
    const shot = async (name) => { if (process.env.ROAD_SHOT) { await page.waitForTimeout(1500); await page.screenshot({ path: `${process.env.ROAD_SHOT}-${name}.png` }); } };
    const cups = async () => { await place('season'); await click('#hangar-panel [data-do="page"][data-id="special"]'); };
    await shown('#hangar');
    await page.evaluate(async () => {
      const [C, store] = await Promise.all(['shared/career.js', 'client/careerStore.js'].map((file) => import(new URL(file, document.baseURI).href)));
      const c = C.newCareer(3);
      c.credits = 30000;
      store.saveCareer(c);
    });
    await go('?menu=hangar&autodrive');
    await shown('#hangar');
    await cups();
    check('the road cups are shut without a road machine', await page.locator('#hangar-panel [data-do="joinspecial"]').count() === 0 && (await text('#hangar-panel')).includes('You have no road machine yet'));
    await click('#hangar-panel .list-foot [data-do="podsale"]');
    await shot('showroom');
    await place('pods');
    await line('another');
    await line('luxury');
    await shot('wintermere');
    // The bay it needs can be cleared from the showroom.
    await use('weekender', 'buybay');
    await use('weekender', 'buypod');
    await place('pods');
    await page.locator('#hangar-panel .list-row').nth(1).click();
    await click('#hangar-panel [data-do="usepod"]');
    const bought = await career();
    check('one is bought and put on the stands', bought.pod.name === 'Weekender', bought.pod.name);

    // The Sunday Cup, as it was sold: between the league's events, and for money alone.
    const event = async (id) => {
      await cups();
      await shot(`cups-${id}`);
      await use(id, 'joinspecial');
      const rounds = await page.evaluate(async (which) => (await import(new URL('shared/specials.js', document.baseURI).href)).specialDef(which).tracks.length, id);
      await page.locator('#hangar-panel .cal-event.road.in.on').first().waitFor();
      for (let i = 0; i < rounds; i++) {
        if (i || !(await page.locator('#hangar-panel [data-do="calgo"]').count())) await place('board');
        if (!i) await shot(`entry-${id}`);
        await click('#hangar-panel [data-do="calgo"]');
        // Which races for money come before it is drawn with the season. If there are any, the calendar asks first.
        if (await page.locator('#hangar-panel .cal-ask').count()) await click('#hangar-panel .cal-ask [data-do="calyes"]');
        await hidden('#hangar');
        await finish();
        await past('#standings-screen');
        if (i === rounds - 1) await shot(`paid-${id}`);
        await page.keyboard.press('Enter');
        await shown('#hangar');
      }
    };
    const before = await career();
    await event('sunday-cup');
    const after = await career(), points = (c) => JSON.stringify(c.season.points);
    check('the Sunday Cup is run, and scores no points', after.season.at > before.season.at && after.season.results.at(-1)?.place > 0 && points(after) === points(before), `${before.credits} cr, then ${after.credits} cr`);

    // Every step in order. Only the bodywork asks first.
    await place('pods');
    await click('#hangar-panel [data-do="podtab"][data-id="road"]');
    await shot('steps');
    const step = (action, id) => use(`$=:${id}`, action), back = () => page.locator('#hangar-panel .list-row[data-id$=":back"]').count();
    await step('step', 'strip');
    check('a stripped one can be put back', await back() === 1);
    await step('askstep', 'shell');
    await shot('sure');
    await click('#hangar-panel .ask [data-do="step"]');
    check('race bodywork is for good', await back() === 0);
    await step('step', 'systems');
    await line('$=:papers');
    check('the stewards want racing engines', (await text('#hangar-panel')).includes('racing engines'));
    // The rest of the parts to race it with come by mail order, as for any other machine.
    await page.evaluate(async () => {
      const [Shops, G, store] = await Promise.all(['shared/shops.js', 'shared/garage.js', 'client/careerStore.js'].map((file) => import(new URL(file, document.baseURI).href)));
      const c = store.loadCareer(), { items } = Shops.orderParts(c, ['new:engines:straight8']);
      for (const it of items) G.fitItem(c, it.slot, it.id);
      store.saveCareer(c);
    });
    await go('?menu=hangar&autodrive');
    await shown('#hangar');
    await place('pods');
    await click('#hangar-panel [data-do="podtab"][data-id="road"]');
    await step('step', 'papers');
    await shot('done');
    check('and papers make it a GT', (await text('#hangar-panel')).includes('GT class'), (await career()).pod.prep.join(', '));
    await event('gt-trophy');
    check('it races in the GT Trophy', (await career()).season.results.at(-1)?.place > 0);

    // A touring machine keeps its own shell: its racing systems are what can't be undone, and other machines' cups stay shut.
    await page.evaluate(async () => {
      const [C, B, store] = await Promise.all(['shared/career.js', 'shared/podBays.js', 'client/careerStore.js'].map((file) => import(new URL(file, document.baseURI).href)));
      const c = Object.assign(C.newCareer(3), { credits: 30000, bays: 3 });
      B.buyFactory(c, 'doorstep');
      B.switchPod(c, c.parked[0].id);
      store.saveCareer(c);
    });
    await go('?menu=hangar&autodrive');
    await shown('#hangar');
    await cups();
    check('its own cups are open, and the rest are listed', await page.locator('#hangar-panel .list-row:not(.poor)').count() === 3 && await page.locator('#hangar-panel .list-row.poor').count() > 3);
    await shot('van-cups');
    await place('pods');
    await click('#hangar-panel [data-do="podtab"][data-id="road"]');
    await step('step', 'strip');
    check('no race bodywork for a touring machine', await page.locator('#hangar-panel [data-id$=":shell"]').count() === 0);
    await step('askstep', 'systems');
    await click('#hangar-panel .ask [data-do="step"]');
    check('its racing systems are for good', await back() === 0);
  },

  /** One press, one purchase: the button stays under your thumb, so a second press asks before it takes the money again. */
  async till(browser, errors) {
    const { page, go, shown, career, line, click } = await open(browser, '?menu=hangar', errors);
    await shown('#hangar');
    await page.evaluate(async () => {
      const [C, store] = await Promise.all(['shared/career.js', 'client/careerStore.js'].map((file) => import(new URL(file, document.baseURI).href)));
      store.saveCareer(Object.assign(C.newCareer(3), { credits: 60000, bays: 3 }));
    });
    await go('?menu=hangar');
    await page.evaluate(() => document.querySelector('#hangar-tags [data-tag="mail"]').click());
    const asks = () => page.locator('#hangar-panel .ask').count(), paid = async (before) => before.credits - (await career()).credits;
    const open_ = async (site, kind) => { await click(`#hangar-panel [data-do="site"][data-id="${site}"]`); await click(`#hangar-panel [data-do="shopslot"][data-id="${kind}"]`); };
    await open_('index', 'water');
    await line('new:water:methanol');
    const start = await career();
    await click('#hangar-panel .list-foot .main');
    const once = await paid(start);
    await click('#hangar-panel .list-foot .main');
    check('a second press on the same part asks, and takes nothing', once === 1500 && await paid(start) === once && await asks() === 1, `${once} cr, then ${await paid(start)} cr`);
    await page.keyboard.press('Enter');
    check('and the answer already lit buys nothing', await asks() === 0 && await paid(start) === once);
    await click('#hangar-panel .list-foot .main');
    await click('#hangar-panel [data-do="againyes"]');
    check('you can still buy another', await paid(start) === 2 * once && await asks() === 0 && (await career()).items.filter((it) => it.part === 'methanol').length === 2);
    await click('#hangar-panel .list-foot .main');
    await click('#hangar-panel [data-do="shopslot"][data-id="hull"]');
    check('turning the page drops the question', await asks() === 0);
    await line('new:hull:teardrop');
    await click('#hangar-panel .list-foot .main');
    const hull = await career();
    await click('#hangar-panel .list-foot .main');
    check('a hull asks before it is traded for its twin', hull.credits < start.credits - 3000 && await paid(hull) === 0 && await asks() === 1);
    await click('#hangar-panel [data-do="againno"]');
    await open_('machines', await page.evaluate(async () => (await import(new URL('shared/showrooms.js', document.baseURI).href)).machineCategories()[0].id));
    await page.locator('#hangar-panel .list-row').first().click();
    const garage = await career();
    await click('#hangar-panel .list-foot .main');
    const one = await paid(garage);
    await click('#hangar-panel .list-foot .main');
    check('and so does a whole machine', one > 0 && await paid(garage) === one && await asks() === 1, `${one} cr`);
  },

  /** The hangar on foot: a controller first, then the keys and the mouse. */
  async walk(browser, errors) {
    const { page, text, shown, hidden, toast } = await open(browser, '?menu=hangar', errors);
    const { frames, press } = await madeUpPad(page);
    const CROSS = 0, CIRCLE = 1, TRIANGLE = 3, R1 = 5, OPTIONS = 9, DOWN = 13, RIGHT = 15;
    await toast('Controller found');
    await page.evaluate(async () => { window.__walker = (await import(new URL('client/hangarWalk.js', document.baseURI).href)).walker; });
    const me = () => page.evaluate(() => ({ x: __walker.x, z: __walker.z, yaw: __walker.yaw }));
    const stand = (kind) => page.evaluate(async (k) => { (await import(new URL('client/hangarScene.js', document.baseURI).href)).stand(k); }, kind);
    const offers = (what) => page.waitForFunction((w) => document.getElementById('hangar-use').textContent.includes(w), what);
    const stick = (i, value) => page.evaluate(([axis, v]) => { __pad.axes[axis] = v; }, [i, value]);
    const at = await me();
    await stick(1, -1); await page.waitForFunction((z) => __walker.z < z - 2, at.z); await stick(1, 0);
    await stick(2, 1); await page.waitForFunction((yaw) => __walker.yaw < yaw - 0.3, at.yaw); await stick(2, 0); await frames();
    const turned = await me();
    check('the sticks walk and look round', turned.z < at.z - 2 && turned.yaw < at.yaw - 0.2, `${(at.z - turned.z).toFixed(1)} forward`);

    // You can walk up to every place, whatever pod is on the stands, and are offered it there.
    const shut = await page.evaluate(async () => {
      const from = (file) => import(new URL(file, document.baseURI).href);
      const [room, walk, { newCareer }, { garageSpec }, { LEGENDS }, { legendDriver }, { PARTS }, { sanitizeSpec }] = await Promise.all(['client/hangarScene.js', 'client/hangarWalk.js', 'shared/career.js', 'shared/garage.js', 'shared/legends.js', 'shared/racers.js', 'shared/parts.js', 'shared/podPresets.js'].map(from));
      const own = garageSpec(newCareer(1)), wrong = [];
      const pods = [['your own', own], ...Object.keys(PARTS.hull).map((hull) => [hull, sanitizeSpec({ ...own, parts: { ...own.parts, hull } })]), ...Object.keys(LEGENDS).map((id) => [id, legendDriver(id).spec])];
      for (const [name, spec] of pods) {
        room.showPod(spec);
        const solids = room.solids(), clear = (x, z) => solids.every((s) => { const [a, b] = walk.pushOut(x, z, s); return a === x && b === z; });
        room.stand();
        const start = [Math.round(walk.walker.x * 2), Math.round(walk.walker.z * 2)], seen = new Set([start.join()]), queue = [start];
        while (queue.length) {
          const [i, j] = queue.pop();
          for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const next = [i + di, j + dj], key = next.join();
            if (seen.has(key) || !clear(next[0] / 2, next[1] / 2)) continue;
            seen.add(key); queue.push(next);
          }
        }
        if (seen.size > 5000) wrong.push(`${name}: a way out through the walls`);
        for (const kind of ['season', 'board', 'home', 'shop', 'bench', 'mail', 'crew', 'sponsors', 'pods', 'leave']) {
          room.stand(kind);
          const { x, z } = walk.walker;
          if (!clear(x, z) || ![0, 1].some((a) => [0, 1].some((b) => seen.has(`${Math.floor(x * 2) + a},${Math.floor(z * 2) + b}`)))) wrong.push(`${name}: ${kind}`);
        }
      }
      room.showPod(own);
      return wrong;
    });
    check('you can walk to every place, round every pod', !shut.length, shut.slice(0, 6).join(', '));
    const wrong = [];
    for (const [kind, name] of [['season', 'Standings'], ['board', 'Calendar'], ['home', 'Home track'], ['shop', 'Junk yard'], ['bench', 'Workbench'], ['mail', 'Computer'], ['crew', 'Crew'], ['sponsors', 'Sponsors'], ['pods', 'Frames'], ['leave', 'Main menu']]) {
      await stand(kind);
      await offers(name).catch(() => wrong.push(kind));
    }
    check('and each is offered when you get there', !wrong.length, wrong.join(', '));

    await stand('bench'); await offers('CrossWorkbench');
    const here = await me();
    await press(CROSS); await shown('#hangar-panel');
    check('Cross uses it', (await text('#hangar-panel h1')) === 'Workbench');
    // A slider, a colour and a list, none of which a controller can work by itself.
    const look = () => page.evaluate(() => JSON.parse(localStorage.getItem('pod-proto.career.v2')).look);
    for (const [path, part, field] of [['livery.base', 'livery', 'base'], ['livery.pattern', 'livery', 'pattern'], ['livery.number', 'livery', 'number'], ['livery.wear', 'livery', 'wear']]) {
      await page.evaluate((p) => /** @type {any} */ (document.querySelector(`#hangar-panel .list-row[data-id="${p}"]`)).focus(), path);
      const was = (await look())[part][field];
      await press(RIGHT);
      if ((await look())[part][field] === was) wrong.push(path);
    }
    check('and the d-pad sets everything on the workbench', !wrong.length, wrong.join(', '));
    await press(CIRCLE); await hidden('#hangar-panel');
    await press(CIRCLE); await frames();
    const back = await me();
    check('Circle puts you back where you stood, and goes no further', back.x === here.x && back.z === here.z && await page.locator('#hangar.show.on-foot').count() === 1);

    // The repair button along the bottom, which the highlight never goes to.
    const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('pod-proto.career.v2')));
    const worn = await saved();
    check('the repair button says which button it is', (await text('#hangar-bar [data-do="fix"] .pad-only')) === '[Square]');
    await press(2);
    const mended = await saved();
    check('and Square repairs the frame, without leaving your feet', mended.credits < worn.credits && await page.locator('#hangar-bar [data-do="fix"]').count() === 0 && await page.locator('#hangar.show.on-foot').count() === 1, `${worn.credits}, then ${mended.credits} cr`);
    await press(2); await toast('needs no repairs');
    check('once it is mended, Square says so and costs nothing', (await saved()).credits === mended.credits);

    await press(TRIANGLE); await shown('#hangar-panel');
    check('Triangle lists every place', (await text('#hangar-panel h1')) === 'Go to' && await page.locator('#hangar-panel .list-row').count() === 11 && await page.evaluate(() => { const rows = document.querySelector('#hangar-panel .list-rows'); return rows.scrollHeight <= rows.clientHeight; }), 'all of them without scrolling');
    const on = () => page.evaluate(() => /** @type {any} */ (document.activeElement).dataset.id);
    const first = await on();
    await press(DOWN);
    const second = await on();
    // Held until it has repeated its way past the first few, however long this machine takes over its frames.
    await stick(1, 1); await page.waitForFunction(() => !['season', 'board', 'home'].includes(/** @type {any} */ (document.activeElement).dataset.id)); await stick(1, 0); await frames();
    check('the d-pad and the left stick move down it', second !== first && !['season', 'board', 'home'].includes(await on()), `${first}, ${second}, ${await on()}`);
    await page.evaluate(() => /** @type {any} */ (document.querySelector('#hangar-panel .list-row[data-id="season"]')).focus());
    await press(CROSS);
    await page.waitForFunction(() => document.querySelector('#hangar-panel h1')?.textContent.startsWith('Season'));
    await press(R1);
    check('R1 turns the page', (await text('#hangar-panel .setting-row .on')) === 'Road cups');
    await press(4);                                 // L1, back to the standings: they are longer than the screen
    await page.evaluate(() => { document.querySelector('#hangar-panel .list-rows').scrollTop = 0; });
    await stick(3, 1); await page.waitForFunction(() => document.querySelector('#hangar-panel .list-rows').scrollTop > 40); await stick(3, 0);
    check('and the right stick scrolls one that is too long', true);
    await press(CIRCLE); await hidden('#hangar-panel');
    await offers('CrossStandings');
    check('closing it leaves you in front of the season board', true);

    // The keys and the mouse.
    await stand(null);
    const before = await me();
    await page.keyboard.down('w'); await page.waitForFunction((z) => __walker.z < z - 1, before.z); await page.keyboard.up('w');
    await page.mouse.move(480, 60); await page.mouse.down(); await page.mouse.move(300, 60, { steps: 4 }); await page.mouse.up(); await frames();
    check('W walks, and dragging the mouse looks round without a click', (await me()).yaw > before.yaw + 0.3 && await page.locator('#hangar-panel.show').count() === 0);
    await stand('mail'); await page.keyboard.press('ArrowLeft'); await offers('EComputer');
    await page.keyboard.press('e'); await shown('#hangar-panel');
    check('E uses what is in front of you', (await text('#hangar-panel h1')) === 'Computer');
    await page.keyboard.press('Escape'); await hidden('#hangar-panel');
    // The camera takes half a second of the game's time to come off the panel, which on a slow machine is far longer by the clock.
    await stand('shop'); for (let i = 0; i < 4; i++) await frames();
    await page.mouse.click(480, 250); await shown('#hangar-panel');
    check('and so does a click', await text('#hangar-panel h1') === 'Junk yard');
    await page.keyboard.press('Escape'); await hidden('#hangar-panel');
    await press(OPTIONS); await shown('#title-screen');
    check('Options goes to the main menu', true);
  },

  async pods(browser, errors) {
    const { page, go, text, shown, hidden, click, career, ready, finish, line, use, past } = await open(browser, '?menu=hangar&autodrive', errors);
    const openPods = async (tab) => {
      await page.evaluate(() => document.querySelector('#hangar-tags [data-tag="pods"]').click());
      await click(`#hangar-panel [data-do="podtab"][data-id="${tab}"]`);
      await page.waitForFunction(() => document.querySelectorAll('.list-rows .photo').length && !document.querySelector('img[data-photo]'));
    };
    await shown('#hangar');
    await page.evaluate(async () => {
      const store = await import(new URL('client/careerStore.js', document.baseURI).href), c = store.loadCareer();
      c.credits = 30000;
      store.saveCareer(c);
    });
    await go('?menu=hangar&autodrive');
    await shown('#hangar');
    const openUsed = async () => {
      await page.evaluate(() => document.querySelector('#hangar-tags [data-tag="mail"]').click());
      await click('#hangar-panel [data-do="site"][data-id="used"]');
      await page.waitForFunction(() => document.querySelectorAll('.list-rows .photo').length && !document.querySelector('img[data-photo]'));
    };
    await openUsed();
    check('with no bay free nothing can be bought, only a bay', await page.locator('[data-do="buyused"], [data-do="buywreck"]').count() === 0 && await page.locator('.list-foot [data-do="buybay"]').count() === 1);
    await openPods('yours');
    await use('bay', 'buybay');
    await use('bay', 'buybay');
    await openUsed();
    await click('[data-do="site"][data-id="makers"]');
    await line('garrison');
    await use('sharktooth', 'buypod');
    await openUsed();
    await use('wreck', 'buywreck');
    const bought = await career();
    check('a factory pod and a wreck are bought and parked', bought.parked.length === 2 && bought.bays === 3 && bought.pod.name === 'Old Faithful', bought.parked.map((p) => p.name).join(', '));
    // Off the used lot: it arrives as pictured, keeps its past, and new paint covers every colour it came in.
    check('three machines are on the used lot', await page.locator('#hangar-panel .list-row').count() === 3);
    await line(bought.lot[0].id);
    const story = await text('.lit-card .says');
    const spare = await page.evaluate(async () => {
      const load = (path) => import(new URL(path, document.baseURI).href);
      const [{ loadCareer }, { buyUsed }, { viewOf }, { garageSpec }, { looksOf }] = await Promise.all(['client/careerStore.js', 'shared/usedLot.js', 'shared/podBays.js', 'shared/garage.js', 'shared/makerLooks.js'].map(load));
      const c = loadCareer();
      c.bays = 5;
      const ok = buyUsed(c, c.lot[0].id).ok, pod = c.parked.at(-1), spec = garageSpec(viewOf(c, pod.id)), sold = looksOf(spec);
      const painted = looksOf({ ...spec, livery: { ...spec.livery, base: '#123456' } }), other = looksOf({ ...spec, parts: { ...spec.parts, engines: spec.parts.engines === 'mistral' ? 'strada' : 'mistral', hull: 'redline' } });
      return { ok, story: pod.story, dressed: sold.body === spec.kit.body && sold.engines[1].paint === spec.kit.engines[1].paint,
        painted: painted.body === sold.body && !painted.paint && painted.engines.every((e) => !e.paint), other: other.body === null && other.engines.every((e) => e.detail === 'vellani' && !e.bits) };
    });
    check('a machine off it keeps its looks and its past', spare.ok && spare.story === story && spare.dressed, story);
    check('until it is painted, or its engines and hull are changed', spare.painted && spare.other);
    await openPods('yours');
    const parked = (c, name) => c.parked.find((p) => p.name === name).id;
    // By its id: the wreck can be another Sharktooth.
    await use(bought.parked[0].id, 'usepod');
    check('and one click puts it on the stands', (await career()).pod.name === 'Sharktooth' && (await page.locator('#hangar').textContent()).includes('Sharktooth'));
    const faithful = parked(await career(), 'Old Faithful');
    await use(faithful, 'askrid');
    await click('.ask [data-do="podno"]');
    check('selling asks first', (await career()).parked.length === 2);
    await use(faithful, 'askrid');
    await click('[data-do="strippod"]');
    const stripped = await career();
    check('a stripped pod goes on the rack', stripped.parked.length === 1 && stripped.items.length === bought.items.length - 1 && stripped.credits > bought.credits);

    // A legendary pod, raced for twice: given up the first time, won the second.
    const race = async (id) => {
      await openPods('legends');
      await use(id, 'challenge');
      await hidden('#hangar');
      await ready();
    };
    check('there are six legendary pods', await openPods('legends').then(() => page.locator('#hangar-panel .list-row').count()) === 6);
    await race('bathtub');
    check('it races you alone', await page.evaluate(() => __dev.pods.length === 2 && __dev.pods.some((p) => p.name === 'Bath Night')));
    await page.evaluate(() => __dev.fastForward(8));
    await page.keyboard.press('r');
    check('with no restart', await page.evaluate(() => __dev.race.phase !== 'countdown'));
    await page.keyboard.press('p'); await shown('#pause-screen');
    await page.keyboard.press('q'); await shown('#hangar');
    const gaveUp = await career();
    check('giving up costs the fee and brings nothing', gaveUp.credits === stripped.credits - 400 && !gaveUp.parked.some((p) => p.body), `${stripped.credits} cr to ${gaveUp.credits} cr`);
    await race('bathtub');
    // Out of the way of the race: the other pod stops, and the player drives round.
    await page.evaluate(() => { __dev.fastForward(5); const it = __dev.pods.find((p) => !p.human); it.fuel = 0; it.vx = it.vy = 0; });
    await finish();
    check('beating it wins it', (await text('#results-pay')).includes('Bath Night is yours'), await text('#results-pay'));
    await past('#hangar');
    const won = await career();
    check('and it is parked with the others, with no prize money', won.parked.some((p) => p.body === 'bathtub') && won.credits === gaveUp.credits - 400);
    await openPods('yours');
    await use(parked(await career(), 'Bath Night'), 'usepod');
    await click('#hangar-panel [data-do="close"]');
    await page.evaluate(() => document.querySelector('#hangar-tags [data-tag="bench"]').click());
    check('its paint cannot be changed', (await text('#hangar-panel')).includes('keeps its own paint') && await page.locator('#hangar-panel input[type="color"]').count() === 0);
  },

  /** The podium: after a race, after a championship, and going up a league, left with a controller. PODIUM_SHOT=path saves pictures. */
  async podium(browser, errors) {
    const { page, go, text, shown, hidden, career, ready, finish, toast } = await open(browser, '?solo&autodrive', errors);
    const CROSS = 0, CIRCLE = 1;
    const onPad = async () => { const { press } = await madeUpPad(page); await toast('Controller found'); return press; };
    /** Puts you just short of the line on the last lap, so that you win however the race was going. */
    const win = async () => {
      if (await page.locator('#ready-screen.show').count()) { await ready(); }
      await page.evaluate(async () => {
        const t = await import(new URL('shared/track.js', document.baseURI).href);
        __dev.fastForward(8);
        const me = __dev.pods.find((p) => p.human), short = 10;      // samples before the line
        const at = t.wrapIndex(t.startIndex + t.raceLaps * t.lapSamples - short), p = t.track.pts[at];
        Object.assign(me, {
          x: p.x, y: p.y, z: 0, heading: p.angle, vx: Math.cos(p.angle) * 80, vy: Math.sin(p.angle) * 80, angVel: 0,
          route: 0, trackIndex: at, routeIndex: at, progress: t.raceLaps * t.lapSamples - short, highestLine: t.raceLaps - 1,
        });
      });
      await finish();
      await page.waitForTimeout(1300);             // a moment's grace: Circle may have been a driving button
    };
    let press = await onPad();
    await press(13);                                // in your hands, so its buttons are the ones named
    await win();
    check('the results say the podium is next', (await text('#results-prompt')).startsWith('Cross: the podium'), await text('#results-prompt'));
    await press(CROSS); await shown('#podium-screen');
    check('a race you win has a podium', (await text('#podium-title')) === 'You win' && (await text('#podium-keys')) === 'Cross: carry on', await text('#podium-title'));
    await press(CROSS); await hidden('#podium-screen');
    check('and one press of Cross leaves it, for another race', await page.evaluate(() => __dev.race.phase === 'countdown' && __dev.race.time < 5));
    await win();
    await press(CIRCLE); await shown('#title-screen');
    check('Circle on the results goes past it', !await page.locator('#podium-screen.show').count());

    // The last race of the season, with the league all but won. It is a championship's in every league but some seasons of the first.
    /** down: with the league as good as lost, and that race not signed up for. */
    const lastRace = async (title, down = false) => {
      await page.evaluate(async ([name, down]) => {
        const [C, S, store] = await Promise.all(['shared/career.js', 'shared/season.js', 'client/careerStore.js'].map((file) => import(new URL(file, document.baseURI).href)));
        const c = C.newCareer(3), [yard, territory] = c.season.leagues;
        [yard[yard.indexOf('you')], territory[0]] = [territory[0], 'you'];
        delete c.season.calendar;
        const c2 = C.sanitizeCareer(JSON.parse(JSON.stringify(c)));
        while (c2.season.at < c2.season.calendar.length - 1) C.skipLeagueEvent(c2);
        c2.season.points.you = down ? 0 : 5000;
        if (S.eventInfo(c2.season.calendar[c2.season.at]).name !== name) throw new Error('the season ends on something else');
        const run = down ? null : C.enterEvent(c2);
        if (down) for (const id of c2.season.leagues[1]) if (id !== 'you') c2.season.points[id] = (c2.season.points[id] ?? 0) + 100;
        for (let i = 0; i < (run?.t.tracks.length ?? 0) - 1; i++) C.scoreLeagueRace(c2, [{ key: 'you', name: 'You', human: true, dnf: null }, ...S.rivals(c2.season).map((r) => ({ key: r.id, name: r.name, human: false, dnf: null }))]);
        store.saveCareer(c2);
      }, [title, down]);
      await go('?menu=hangar&autodrive');
      await shown('#hangar');
      press = await onPad();
      await page.evaluate(() => document.querySelector('#hangar-tags [data-tag="board"]').click());
    };
    const shot = async (name) => { if (process.env.PODIUM_SHOT) await page.screenshot({ path: `${process.env.PODIUM_SHOT}-${name}.png` }); };
    await lastRace('Canyon Cup');
    await page.evaluate(() => document.querySelector('#hangar-panel [data-do="calgo"]').click());
    await hidden('#hangar');
    await win();
    await press(CIRCLE); await shown('#podium-screen');
    check('the end of a championship has its own, whichever button you press', (await text('#podium-title')) === 'Canyon Champion', await text('#podium-title'));
    await shot('cup');
    await press(CROSS);
    await page.waitForFunction(() => document.getElementById('podium-title').textContent === 'Season 1 is over');
    const list = (way) => page.locator(`#podium-lists .${way} li`).allTextContents();
    check('then who goes up and who goes down, you among them', (await list('up')).length === 3 && (await list('down')).length === 3 && (await text('#podium-lists .up .mine')) === '1You' && (await text('#podium-line')).endsWith('You finished 1st and go up'), await text('#podium-lists'));
    await shot('moves');
    await press(CROSS);
    await page.waitForFunction(() => document.getElementById('podium-title').textContent.startsWith('Welcome'));
    check('then you are welcomed to the next league', (await text('#podium-title')) === 'Welcome to the Homeworld Championship' && (await text('#podium-line')).startsWith('Territory Champion'), await text('#podium-line'));
    await shot('up');
    await press(CIRCLE); await hidden('#podium-screen'); await shown('#standings-screen');
    check('then come the standings and what it paid', (await text('#standings-pay')).includes('Invited up'));
    await press(CROSS); await shown('#hangar');
    check('and the hangar, a league up', (await career()).season.leagues[2].includes('you'));

    // The same season, with its last race left out, and then given up part way.
    for (const quit of [false, true]) {
      await lastRace('Canyon Cup');
      if (quit) {
        await page.evaluate(() => document.querySelector('#hangar-panel [data-do="calgo"]').click());
        await hidden('#hangar');
        await ready();
        await page.evaluate(() => __dev.fastForward(8));
        await page.keyboard.press('p'); await shown('#pause-screen');
        await page.keyboard.press('q');
      } else {
        await page.evaluate(async () => {
          const store = await import(new URL('client/careerStore.js', document.baseURI).href), c = store.loadCareer();
          c.season.run = null;
          delete c.season.calendar.at(-1).in;                // and not signed up for any more
          store.saveCareer(c);
        });
        await go('?menu=hangar');
        await shown('#hangar');
        press = await onPad();
        await page.evaluate(() => { for (const at of ['#hangar-tags [data-tag="board"]', '#hangar-panel [data-do="calskip"]', '#hangar-panel .cal-ask [data-do="calyes"]']) document.querySelector(at).click(); });
      }
      await shown('#podium-screen');
      check(`the ups and downs are announced ${quit ? 'when you retire from the last race' : 'when you skip the last race'}`, (await list('up')).includes('1You') && (await list('down')).length === 3, await text('#podium-lists'));
      await press(CROSS);
      await page.waitForFunction(() => document.getElementById('podium-title').textContent !== 'Season 1 is over');
      check(`going up is celebrated ${quit ? 'when you retire from the last race' : 'when you skip the last race'}`, (await text('#podium-title')).startsWith('Welcome to the Homeworld'));
      await press(CROSS); await hidden('#podium-screen'); await shown('#hangar');
    }

    // Last in the league and skipping the last race: nothing to cheer about, but you are told, and one press leaves it.
    await lastRace('Canyon Cup', true);
    await page.evaluate(() => { for (const at of ['#hangar-tags [data-tag="board"]', '#hangar-panel [data-do="calskip"]', '#hangar-panel .cal-ask [data-do="calyes"]']) document.querySelector(at).click(); });
    await shown('#podium-screen');
    check('going down is announced too', (await text('#podium-lists .down .mine')) === '12You' && (await text('#podium-line')).endsWith('You finished 12th and go down'), await text('#podium-lists'));
    await shot('down');
    await press(CIRCLE); await hidden('#podium-screen'); await shown('#hangar');
    check('and one press of Circle leaves it, a league down', (await career()).season.leagues[0].includes('you'));
  },

  /** A championship's first race with all that goes on around it, and the way to its second. DAY_SHOT=path saves pictures. */
  async raceday(browser, errors) {
    const { page, go, text, shown, hidden, click, career } = await open(browser, '?menu=hangar&autodrive', errors);
    const shot = async (name) => { if (process.env.DAY_SHOT) { await page.waitForTimeout(1200); await page.screenshot({ path: `${process.env.DAY_SHOT}-${name}.png` }); } };
    const says = (what) => page.waitForFunction((t) => document.querySelector('#day-screen.show')?.textContent.includes(t), what);
    const enter = () => page.keyboard.press('Enter');
    await shown('#hangar');
    // The next thing on is a championship.
    await page.evaluate(async () => {
      const [C, S, store] = await Promise.all(['shared/career.js', 'shared/season.js', 'client/careerStore.js'].map((file) => import(new URL(file, document.baseURI).href)));
      const c = C.newCareer(3);
      while (!c.season.calendar[c.season.at].cup) S.skipEvent(c.season);
      store.saveCareer(c);
    });
    const race = async () => {
      await page.evaluate(() => /** @type {any} */ (document.querySelector('#hangar-tags [data-tag="board"]')).click());
      await click('#hangar-panel [data-do="calgo"]');
      await shown('#ready-screen'); await click('#ready-go');
    };
    await go('?menu=hangar&autodrive');
    await race();
    await says('Race 1 of 3');
    check('getting there says what it is and what is at stake', /in the Yard League/.test(await text('#day-note')), await text('#day-screen .day-words'));
    await shot('arrive');
    await enter(); await says('In the pits');
    check('everybody is in the pits, you among them', await page.locator('#day-side tr').count() === 6 && await page.locator('#day-side tr.me').count() === 1);
    await shot('pits');
    await enter(); await says('Qualifying');
    const had = (await career()).credits;
    await shot('tent');
    await enter(); await hidden('#day-screen');
    check('out alone, with the others\' times up', await page.evaluate(() => __dev.race.session === 'qualifying' && __dev.pods.length === 1) && await page.locator('#best-laps.show tr').count() === 6);

    // A wreck: mended, back before the line, and no time for it. Then a good one.
    const wreck = await page.evaluate(() => {
      __dev.fastForward(12);
      __dev.pods[0].crash();
      __dev.fastForward(3);
      const [me] = __dev.pods;
      return { runs: me.runs, state: me.state, dnf: me.dnf, short: me.fresh };
    });
    check('a wreck loses that lap and nothing else', wreck.runs.length === 1 && wreck.runs[0] === null && wreck.state === 'racing' && !wreck.dnf, JSON.stringify(wreck));
    await page.evaluate(() => { for (let i = 0; i < 40 && !__dev.pods[0].finished; i++) __dev.fastForward(5); });
    await says('Starts');
    const { season: { run }, credits, record } = await career(), mine = run.qualified.findIndex((q) => q.key === 'you');
    check('the best lap sets the grid', run.qualified.length === 6 && run.qualified[mine].time > 0 && run.qualified.every((q, i, all) => !i || (q.time ?? 1e9) >= (all[i - 1].time ?? 1e9)), JSON.stringify(run.qualified));
    check('qualifying pays nothing and costs nothing', record.races === 0 && credits === had && !run.t.round);
    await shot('grid');
    await enter(); await hidden('#day-screen');
    await page.waitForFunction(() => document.querySelectorAll('#start-lights.show i.on').length >= 2);
    check('you line up where you qualified, and the lights come on', await page.evaluate((place) => __dev.pods.at(-1).slot === place && __dev.race.phase === 'countdown', mine));
    await shot('lights');
    await page.evaluate(() => { const me = __dev.pods.at(-1); for (let i = 0; i < 80 && me.active; i++) __dev.fastForward(5); });
    const home = await page.evaluate(() => __dev.pods.at(-1).finished);
    if (home) {
      await page.waitForFunction(() => !!document.querySelector('#day-screen.finish'));
      check('over the line, your place comes up', /^\d(st|nd|rd|th)$/.test(await text('#day-title')) && /wins by|ahead of|You win/.test(await text('#day-line')), await text('#day-line'));
      await shot('finish');
      await says('Back in the pits');
      check('then your tent, and what it cost', await page.locator('#day-side .day-bar').count() === 3);
      await shot('back');
      await enter();
    }
    await shown('#results-screen');
    await enter();
    for (;;) {
      await page.waitForFunction(() => !!document.querySelector('#standings-screen.show, #podium-screen.show'));
      if (await page.locator('#standings-screen.show').count()) break;
      await enter(); await page.waitForTimeout(300);
    }
    const order = (await career()).season.run.t.entries.map((e) => [e.key, e.results[0].pos]).sort((a, b) => a[1] - b[1]).map(([key]) => key);
    await enter(); await shown('#hangar');

    // The next race of it: no qualifying, and the grid is how the last one ended.
    await race();
    await says('Race 2 of 3');
    check('between races it says how you stand', /point|level/.test(await text('#day-note')), await text('#day-note'));
    await page.keyboard.press('Escape'); await says('Starts');
    const second = await page.evaluate(() => [...__dev.pods].sort((a, b) => a.slot - b.slot).map((p) => (p.human ? 'you' : p.ai.id)));
    check('and you line up as you finished', second.join() === order.join(), second.join());
    // Leaving before the lights go out costs nothing.
    await enter(); await hidden('#day-screen');
    await page.keyboard.press('p'); await shown('#pause-screen'); await page.keyboard.press('q'); await shown('#hangar');
    check('leaving on the grid costs nothing', (await career()).season.run?.t.round === 1);
  },

  /** Coasting over the line on an empty tank. */
  async coast(browser, errors) {
    // A season race: the tank runs dry just short of the line and the pod coasts over it first.
    const { page, text, shown, hidden, click, career, ready, past, use, finish } = await open(browser, '?menu=hangar&autodrive', errors);
    await shown('#hangar');
    await page.evaluate(() => document.querySelector('#hangar-tags [data-tag="board"]').click());
    await skipOpens({ career, click });
    const before = await career();
    await click('#hangar-panel [data-do="calgo"]');
    await hidden('#hangar');
    await ready();
    await page.evaluate(async () => {
      const t = await import('./shared/track.js');
      __dev.fastForward(8);
      const me = __dev.pods.find((p) => p.human), short = 10;      // samples before the line
      const at = t.wrapIndex(t.startIndex + t.raceLaps * t.lapSamples - short), p = t.track.pts[at];
      Object.assign(me, {
        x: p.x, y: p.y, z: 0, heading: p.angle, vx: Math.cos(p.angle) * 80, vy: Math.sin(p.angle) * 80, angVel: 0, fuel: 1e-6,
        route: 0, trackIndex: at, routeIndex: at, progress: t.raceLaps * t.lapSamples - short, highestLine: t.raceLaps - 1,
      });
      __dev.fastForward(12);
    });
    await finish();
    const row = await text('#results-table tr:first-child');
    check('coasting over the line first on an empty tank is a win', row.startsWith('1. You') && !row.includes('Out'), row);
    check('with the prize for 1st', (await text('#results-pay')).includes('for 1st'), await text('#results-pay'));
    await past('#standings-screen');
    const after = await career();
    check('and the win in the career record', after.record.wins === before.record.wins + 1, `${after.record.wins} wins`);
    // The first event is a single ranked race, or the first round of a championship.
    const run = after.season.run?.t.entries.find((e) => e.human)?.results[0], result = run ?? after.season.results[before.season.at];
    check('and the points for 1st', run ? run.pos === 1 && run.points === 10 : result?.place === 1 && result.points === 25, JSON.stringify(result));
  },

  async lan(browser, errors) {
    // Mothballed for v1: only there with ?lan, on a host started with --lan.
    const a = await open(browser, '?lan', errors), b = await open(browser, '?lan', errors);
    for (const { click } of [a, b]) { await click('[data-go="multi"]'); await click('[data-action="lan"]'); }
    await a.page.waitForFunction(() => document.querySelectorAll('#lobby-table tr').length >= 2 && !document.getElementById('lobby-ready').disabled);
    check('two players meet in the lobby', true);
    for (const { page, click } of [a, b]) {
      await page.locator('#lobby-ready:not([disabled])').waitFor();
      await click('#lobby-ready');
    }
    for (const { hidden } of [a, b]) await hidden('#lobby-screen');
    await a.page.waitForFunction(() => __dev.race.phase !== 'countdown');
    check('and race once both are ready', await b.page.evaluate(() => __dev.pods.length === 6));
    // The race's next message takes its place, maybe before anybody looks, so the key goes down until it is seen.
    let seen = false;
    const watching = a.toast('No pausing').then(() => { seen = true; });
    while (!seen) { await a.page.keyboard.press('p'); await Promise.race([watching, a.page.waitForTimeout(1000)]); }
    check('there is no pausing on a LAN', true);
  },

  /** The workshop on a controller: every kind of setting, the view buttons, turning the pod, and out. */
  async workshopPad(browser, errors) {
    const { page, text, menuPage } = await open(browser, 'workshop.html?mode=free', errors);
    await page.waitForFunction(() => document.querySelectorAll('select, input').length > 5);
    const { frames, press } = await madeUpPad(page);
    const CROSS = 0, CIRCLE = 1, R1 = 5, DOWN = 13, RIGHT = 15;
    const spec = () => page.evaluate(() => structuredClone(/** @type {any} */ (window).__workshop.spec()));
    const on = () => page.evaluate(() => { const el = /** @type {any} */ (document.activeElement); return el.dataset.key ?? el.id; });
    await press(DOWN);
    const first = await on();
    await press(RIGHT);
    check('the d-pad starts on the preset and changes it', first === 'preset' && await page.locator('#preset').inputValue() !== 'Redline Special', first);
    // Down the whole panel, changing each setting on the way. A part's list is made anew when it changes, and must not lose its place.
    const been = new Set(), stuck = [];
    for (let i = 0; i < 60; i++) {
      await press(DOWN);
      const key = await on();
      if (been.has(key)) break;
      been.add(key);
      if (key === 'preset' || key.startsWith('btn-')) continue;
      const read = (s) => key.split('.').reduce((o, k) => o[k], key.includes('.') ? s : s.parts);
      const was = read(await spec());
      await press(RIGHT);
      const now = read(await spec());
      if (now === was && key !== 'livery.metal') stuck.push(key);
      if (await on() !== key) stuck.push(`${key} lost its place`);
    }
    const all = await page.evaluate(() => [...document.querySelectorAll('#controls [data-key]')].map((el) => /** @type {any} */ (el).dataset.key));
    check('every setting can be reached and changed', !stuck.length && all.every((key) => been.has(key)), stuck.concat(all.filter((key) => !been.has(key))).join(', '));
    await press(R1);
    check('R1 goes to the view buttons', await on() === 'btn-turntable');
    await press(RIGHT); await press(RIGHT); await press(CROSS);
    check('and Cross presses one', await page.locator('#btn-ab.on').count() === 1);
    await press(CIRCLE);
    const back = await on();
    check('Circle goes back to where you were', all.includes(back) || been.has(back), back);
    const eye = () => page.evaluate(() => /** @type {any} */ (window).__workshop.eye());
    await page.click('#btn-spin'); await page.waitForTimeout(600);
    const from = await eye();
    await page.evaluate(() => { __pad.axes[2] = 1; __pad.set(7, 1); }); await page.waitForFunction(([x, y, z]) => { const [a, b, c] = /** @type {any} */ (window).__workshop.eye(); return Math.hypot(a, b, c) < Math.hypot(x, y, z) - 2 && Math.abs(Math.atan2(a, c) - Math.atan2(x, z)) > 0.5; }, from); await page.evaluate(() => { __pad.axes[2] = 0; __pad.set(7, 0); }); await frames();
    const to = await eye(), far = ([x, y, z]) => Math.hypot(x, y, z), turn = Math.abs(Math.atan2(to[0], to[2]) - Math.atan2(from[0], from[2]));
    check('the right stick turns the pod and R2 zooms in', turn > 0.3 && far(to) < far(from) - 1, `${turn.toFixed(1)} rad, ${far(from).toFixed(0)} to ${far(to).toFixed(0)}`);
    await page.locator('#btn-mine').focus(); await press(CROSS); await frames();
    check('Cross picks the pod for the next race', (await text('#my-pod')).startsWith('Free build'), await text('#my-pod'));
    await press(CIRCLE); check('Circle asks for the way out first', await on() === 'btn-back');
    // The page goes as soon as it is pressed.
    await page.evaluate((b) => __pad.set(b, 1), CIRCLE); await menuPage('home');
    check('and then takes it', true);
  },

  async workshop(browser, errors) {
    const { page } = await open(browser, 'workshop.html?mode=free', errors);
    await page.waitForFunction(() => document.querySelectorAll('select, input').length > 5);
    check('the workshop opens', true);
    // Every cooler on every engine and set of fins: sound shapes, and panels that move.
    const bad = await page.evaluate(async () => {
      const from = (/** @type {string} */ path) => import(new URL(path, location.href).href);
      const [{ PodFactory }, { PRESETS }, { PARTS, applyParts }] = await Promise.all([from('client/podFactory.js'), from('shared/podPresets.js'), from('shared/parts.js')]);
      const wrong = [];
      const sound = (root) => { let ok = true; root.traverse((o) => { if (o.geometry?.attributes.position.array.some(Number.isNaN)) ok = false; }); return ok; };
      for (const flaps in PARTS.flaps) {
        const loose = PodFactory.buildPart('flaps', flaps);
        if (!sound(loose.root)) wrong.push(`${flaps} on the rack`);
        loose.dispose();
        for (const engines in PARTS.engines) for (const fins of ['scrap', 'planes', 'none']) {
          const base = structuredClone(PRESETS['Redline Special']);
          const pod = PodFactory.buildPod(applyParts({ ...base, parts: { ...base.parts, flaps, engines, fins } }), { textureSize: 64 });
          const { vents } = pod.engines[0], panels = vents.group.children.find((o) => o.isInstancedMesh);
          vents.set(0, 1);
          const shut = panels && [...panels.instanceMatrix.array].join();
          vents.set(1, 1);
          if (!sound(pod.root) || !panels || [...panels.instanceMatrix.array].join() === shut) wrong.push(`${flaps} on ${engines} with ${fins}`);
          pod.dispose();
        }
      }
      return wrong;
    });
    check('every cooler has working vents on every engine', !bad.length, bad.join(', '));
    // Every maker's pieces on every engine, with every size of tank: sound shapes, a structure where there should be one.
    const odd = await page.evaluate(async () => {
      const from = (/** @type {string} */ path) => import(new URL(path, location.href).href);
      const [{ PodFactory }, { PRESETS }, { PARTS, applyParts }, { looksOf }, { RACERS, racerPod, legendDriver }, { LEGENDS }, { PROTOTYPES, FORMULA }, { WORKS_DRIVES, worksSpec }, { sanitizeSpec }] = await Promise.all([from('client/podFactory.js'), from('shared/podPresets.js'), from('shared/parts.js'), from('shared/makerLooks.js'), from('shared/racers.js'), from('shared/legends.js'), from('shared/kitbash.js'), from('shared/deals.js'), from('shared/podPresets.js')]);
      const wrong = [], base = structuredClone(PRESETS['Redline Special']);
      const sound = (root) => { let ok = true; root.traverse((o) => { if (o.geometry?.attributes.position.array.some(Number.isNaN)) ok = false; }); return ok; };
      const tagged = (root, slot) => { let n = 0; root.traverse((o) => { if (o.userData.slot === slot && o.children.length) n++; }); return n; };
      const tryPod = (name, parts, options = {}) => {
        const spec = applyParts({ ...base, livery: { ...base.livery, brand: 'garrison', banner: true, ads: ['cola', 'pies', 'grit', 'soap', 'loans', 'sauce'] }, parts: { ...base.parts, ...parts } });
        const pod = PodFactory.buildPod(spec, { textureSize: 64, ...options }), looks = looksOf(spec, options.look);
        if (!sound(pod.root) || (looks.intake && !options.race && tagged(pod.root, 'intakes') !== 2)) wrong.push(name);
        pod.dispose();
      };
      for (const slot of ['engines', 'compressor', 'nozzle', 'flaps', 'fins']) for (const id in PARTS[slot]) {
        const loose = PodFactory.buildPart(slot, id);
        if (!sound(loose.root)) wrong.push(`${id} on the rack`);
        loose.dispose();
        tryPod(`${id} on the pod`, { [slot]: id });
      }
      for (const slot of ['intakes', 'hull', 'tank', 'airBrakes']) for (const id in PARTS[slot]) {
        const loose = PodFactory.buildPart(slot, id);
        if (!sound(loose.root)) wrong.push(`${id} on the rack`);
        loose.dispose();
        for (const engines of ['kestrel', 'warden', 'strada', 'pitpony', 'frankenjet']) tryPod(`${id} on ${engines}`, { [slot]: id, engines });
      }
      for (const look of ['lab', 'coach']) tryPod(look, {}, { look });
      for (const hull in PARTS.hull) tryPod(`${hull} in a race`, { hull, engines: 'haulmaster' }, { race: true });
      // Every racer's own pod, on everything they fly in any league: none like another, and none wider than a pod can be without them.
      const reach = (root) => {
        let far = 0;
        root.updateMatrixWorld(true);
        root.traverse((o) => { if (o.isMesh && !o.isInstancedMesh) { const { array } = o.geometry.attributes.position, m = o.matrixWorld.elements; for (let i = 0; i < array.length; i += 3) far = Math.max(far, Math.abs(m[2] * array[i] + m[6] * array[i + 1] + m[10] * array[i + 2] + m[14])); } });
        return far;
      };
      const plain = Object.values(PRESETS).map((spec) => { const pod = PodFactory.buildPod(spec, { textureSize: 16 }), far = reach(pod.root); pod.dispose(); return far; });
      const widest = Math.max(...plain) + 0.02, seen = new Set();
      // Nor is anything a maker sells: a pod with one maker's part in every slot.
      for (const maker of new Set(Object.values(PARTS.engines).map((p) => p.maker))) {
        const parts = { ...base.parts };
        for (const slot in PARTS) parts[slot] = Object.keys(PARTS[slot]).findLast((id) => PARTS[slot][id].maker === maker && id !== 'none' && !PARTS[slot][id].made) ?? parts[slot];
        const pod = PodFactory.buildPod(sanitizeSpec({ ...base, parts }), { textureSize: 16, race: true }), far = reach(pod.root);
        if (!sound(pod.root)) wrong.push(`all ${maker}`);
        if (far > widest) wrong.push(`all ${maker} is too wide: ${far.toFixed(2)}, not ${widest.toFixed(2)}`);
        pod.dispose();
      }
      // Nor the formula frames, whatever engines are in them.
      for (const hull in FORMULA) for (const engines of ['kestrel', 'warden', 'haulmaster']) {
        const pod = PodFactory.buildPod(sanitizeSpec({ ...base, parts: { ...base.parts, hull, engines } }), { textureSize: 16, race: true }), far = reach(pod.root);
        if (!sound(pod.root) || pod.linkList.length !== 3 || far > widest) wrong.push(`${hull} on ${engines}, ${far.toFixed(2)} wide of ${widest.toFixed(2)}`);
        pod.dispose();
      }
      if (new Set(RACERS.map((r) => r.kit)).size !== RACERS.length) wrong.push('two racers share a pod');
      for (const racer of RACERS) for (let league = 0; league < 5; league++) for (const part of [0, 1, 2]) {
        const { spec } = racerPod(racer, league, part), which = `${racer.name} on ${Object.values(spec.parts).join(' ')}`;
        if (seen.has(which)) continue;
        seen.add(which);
        const pod = PodFactory.buildPod(spec, { textureSize: 16, race: true }), far = reach(pod.root);
        if (!spec.kit || !sound(pod.root)) wrong.push(which);
        if (far > widest) wrong.push(`${which} is too wide: ${far.toFixed(2)}, not ${widest.toFixed(2)}`);
        pod.dispose();
      }
      // Machines nobody designed (kitMash.js): just as sound, and no wider. What stands on a roof stands on it.
      const [{ mash }, { ROOFS }, { makerBody }, THREE] = await Promise.all([from('shared/kitMash.js'), from('shared/kitPieces.js'), from('client/makerBodies.js'), import('three')]);
      for (let seed = 1; seed <= 100; seed++) {
        const { spec, name } = mash(seed * 7919, { target: 480 + (seed % 5) * 28, league: seed % 5 }), pod = PodFactory.buildPod(spec, { textureSize: 16, race: true }), far = reach(pod.root);
        if (!sound(pod.root) || pod.linkList.length !== 3) wrong.push(`${name}, machine ${seed}`);
        if (far > widest) wrong.push(`${name}, machine ${seed}, is too wide: ${far.toFixed(2)}, not ${widest.toFixed(2)}`);
        pod.dispose();
      }
      for (const [body, spots] of Object.entries(ROOFS)) for (const [x, y] of spots) {
        const cockpit = makerBody(body, null, { paintwork: '#888888' });
        const [hit] = new THREE.Raycaster(new THREE.Vector3(x, 6, 0), new THREE.Vector3(0, -1, 0)).intersectObject(cockpit, true);
        if (!hit || Math.abs(hit.point.y - y) > 0.06) wrong.push(`the roof of ${body} at ${x} is at ${hit?.point.y.toFixed(2)}, not ${y}`);
      }
      // Whatever the hull and whoever built its engines, both engines are tied to the cockpit and to each other.
      for (const parts of Object.keys(PARTS.hull).map((hull) => ({ ...base.parts, hull }))) for (const engines of ['kestrel', 'warden', 'strada', 'pitpony', 'frankenjet']) {
        const pod = PodFactory.buildPod(sanitizeSpec({ ...base, parts: { ...parts, engines } }), { textureSize: 64 });
        if (pod.linkList.map((l) => l.kind).join() !== 'tether,tether,coupling') wrong.push(`${parts.hull} on ${engines} is not tied together`);
        pod.dispose();
      }
      for (const body in LEGENDS) {
        const pod = PodFactory.buildPod(legendDriver(body).spec, { textureSize: 64 });
        if (pod.linkList.length !== 3) wrong.push(`${body} is not tied together`);
        pod.dispose();
      }
      // Every prototype, and the ones makers lend.
      for (const kit in PROTOTYPES) for (const engines of ['kestrel', 'warden', 'haulmaster']) {
        const pod = PodFactory.buildPod(sanitizeSpec({ ...base, kit, parts: { ...base.parts, engines } }), { textureSize: 64 });
        if (!sound(pod.root) || tagged(pod.root, 'intakes') !== 2) wrong.push(`${kit} on ${engines}`);
        pod.dispose();
      }
      for (const maker in WORKS_DRIVES) if (PROTOTYPES[worksSpec(maker).kit]?.maker !== maker) wrong.push(`${maker}'s works pod`);
      return wrong;
    });
    check("every maker's pieces fit every engine", !odd.length, odd.join(', '));
    await page.click('#btn-vents');
    check('and a button opens them', await page.locator('#btn-vents.on').count() === 1);
    await page.click('#btn-back');
    await page.waitForFunction(() => window.__dev);
    check('and its link goes back to the main menu', page.url() === HOME, page.url());
  },
};

const server = await startServer();
const browser = await launch();
await drawLast(browser);
try {
  // Parts don't share anything saved, so they run side by side: a few at a time, as many pages at once
  // can use up the network buffers on Windows (ERR_NO_BUFFER_SPACE; five still did, now and then). The longest go first.
  const queue = Object.entries(parts).filter(([name]) => (!only.length || only.includes(name)) && !(SITE && name === 'lan'))
    .sort(([a], [b]) => LONGEST.indexOf(b) - LONGEST.indexOf(a));
  const alone = queue.filter(([name]) => ALONE.includes(name)), together = queue.filter(([name]) => !ALONE.includes(name));
  const runAll = async (queue) => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [name, run] = next;
      const errors = [], opened = [], began = Date.now();
      const pages = {
        newContext: async (options) => {
          const context = await browser.newContext(options);
          opened.push(context);
          return context;
        },
      };
      try { await run(pages, errors); } catch (err) { check(`${name} ran to the end`, false, err.message.split('\n').slice(0, 4).join(' ')); }
      // A page left open keeps its game running, and slows the parts still to come until their pages time out.
      await Promise.all(opened.map((context) => context.close()));
      check(`${name}: no errors on the page`, !errors.length, errors.slice(0, 3).join(' | '));
      console.log(`  (${name} took ${((Date.now() - began) / 1000).toFixed(0)} s)`);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, () => runAll(together)));
  await runAll(alone);
} finally {
  await browser.close();
  server.kill();
}
console.log(failed ? `\nFAIL: ${failed}` : '\nPASS');
process.exit(failed ? 1 : 0);
