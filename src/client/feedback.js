/**
 * Telling the makers what broke or what was confusing. It goes to the project's page on GitHub, as a form with the player's
 * words to fill in and a few facts about the computer and the game filled in already. Nothing is sent by the game itself:
 * the player sees all of it, and posts it or not. Those without an account can copy the facts and post them where they found the game.
 */
import { VERSION } from '../shared/config.js';
import { trackInfo } from '../shared/track.js';
import { LEAGUES, leagueOf } from '../shared/season.js';
import { loadCareer } from './careerStore.js';
import { renderer } from './scene.js';
import { client, CONTROL_MODE_NAMES } from './state.js';
import { frameRate, LEVELS, qualityChoice, qualityLevel } from './quality.js';
import { desktop } from './storage.js';

const FORM = 'https://github.com/super-gill/racer/issues/new';

/** The last few errors on the page: a player can't be asked to look for them. */
const errors = [];
const note = (text) => { if (errors.length < 5 && !errors.includes(text)) errors.push(text); };
addEventListener('error', (e) => note(`${e.message} (${(e.filename ?? '').split('/').pop()}:${e.lineno})`));
addEventListener('unhandledrejection', (e) => note(String(e.reason?.message ?? e.reason)));

function graphicsCard() {
  const gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
  return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
}

/** What helps to find a fault, as lines of text. Nothing about who the player is. */
export function details() {
  const career = loadCareer(), level = LEVELS[qualityLevel()].name, rate = frameRate();
  return [
    `Version: ${VERSION}${desktop ? ' (app)' : ''}`,
    `Browser: ${navigator.userAgent}`,
    `Window: ${innerWidth} x ${innerHeight}, ${devicePixelRatio}x`,
    `Graphics: ${graphicsCard()}, ${level}${qualityChoice() === 'auto' ? ' (automatic)' : ''}${rate ? `, ${rate} frames a second` : ''}`,
    `Controls: ${CONTROL_MODE_NAMES[client.controlMode]}`,
    `Track: ${trackInfo.name}`,
    `Career: ${career.record.races} races, ${LEAGUES[leagueOf(career.season)].name}`,
    ...errors.map((e) => `Error: ${e}`),
  ].join('\n');
}

/** Opens the form in a new tab (the app opens it in the browser). */
export function openForm() {
  const body = `**What happened, or what was confusing?**\n\n\n\n**What did you expect?**\n\n\n\n---\n_These help find it. Delete anything you would rather not share._\n\`\`\`\n${details()}\n\`\`\`\n`;
  window.open(`${FORM}?body=${encodeURIComponent(body)}`, '_blank', 'noopener');
}

/** Returns whether it is on the clipboard now: a browser can refuse. */
export async function copyDetails() {
  try { await navigator.clipboard.writeText(details()); return true; } catch { return false; }
}
