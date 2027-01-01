/**
 * Takes the pictures on the about page (public/about.html) again, for when the game looks different:
 *
 *   npm start                            in one window
 *   node tools/about-pictures.mjs        in another, all of them; add names to take only those
 *
 * Uses the Chrome or Edge on this computer. A race is never the same twice, so look at them before keeping them.
 */
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const HOME = process.env.GAME_URL || 'http://localhost:8080/';
const FOLDER = fileURLToPath(new URL('../public/about/', import.meta.url));

/** In a race: the track, the camera (camera.js) and how many seconds in. hud: with the race display. In the hangar: the key that opens the page. */
const PICTURES = {
  cockpit: { track: 'canyon-dash', camera: 'Cockpit', at: 7 },
  canyon: { track: 'desert', camera: 'Low', at: 9, hud: true },
  stadium: { track: 'crossroads', camera: 'Mid', at: 8 },
  port: { track: 'low-tide', camera: 'Low', at: 12 },
  smelter: { track: 'smelter', camera: 'Low', at: 14 },
  hangar: { hangar: null },
  junkyard: { hangar: '1' },
};

const only = process.argv.slice(2);
const launch = async () => { try { return await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] }); } catch { return chromium.launch({ channel: 'msedge', args: ['--mute-audio'] }); } };
const browser = await launch();
for (const [name, { track = '', camera = '', at = 0, hud = false, hangar }] of Object.entries(PICTURES)) {
  if (only.length && !only.includes(name)) continue;
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.addInitScript((view) => {
    const set = { lessons: '{"flight":true,"tour":true}', quality: 'high', 'camera-mode': 'chase', 'chase-view': view, 'control-mode': 'steady', 'hud-size': 'Small' };
    for (const [key, value] of Object.entries(set)) localStorage.setItem(`pod-proto.${key}`, value);
  }, camera);
  const page = await context.newPage();
  await page.goto(HOME + (track ? '?autodrive' : '?menu=hangar'));
  await page.waitForFunction(() => /** @type {any} */ (window).__dev);
  if (track) {
    // Straight to the grid of a practice race.
    const { TRACKS, isSprint } = await import('../src/shared/tracks.js');
    await page.click('[data-go="practice"]');
    await page.click(`[data-page="practice"] [data-mode="${isSprint(TRACKS.find((t) => t.id === track)) ? 'sprint' : 'practice'}"]`);
    await page.click(`[data-track="${track}"]`);
    await page.click('#setup-start');
    await page.click('#ready-go');
    await page.evaluate((seconds) => /** @type {any} */ (window).__dev.fastForward(seconds), at);
    await page.addStyleTag({ content: hud ? '#hud-modes, #center-msg { display: none !important; }' : '.hud, #minimap { display: none !important; }' });
  } else {
    await page.waitForSelector('#hangar.show');
    await page.waitForTimeout(1500);
    await page.keyboard.press('Escape');                 // the card about new messages
    await page.addStyleTag({ content: '#hangar-mail { display: none !important; }' });
    if (hangar) { await page.waitForTimeout(500); await page.keyboard.press(hangar); }
    await page.waitForTimeout(2000);
  }
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${FOLDER}${name}.jpg`, type: 'jpeg', quality: 82 });
  console.log(name);
  await context.close();
}
await browser.close();
