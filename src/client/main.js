/**
 * Browser client entry point: loads what was saved, sets up the first race behind the menu, and draws
 * each frame. The rest is in modules of its own:
 *
 *   state.js       what this browser is doing: screen, race, whose pod (one shared object)
 *   commands.js    what each key does on each screen
 *   controls.js    control schemes, pausing, the mouse
 *   menuPages.js   the main menu's pages: practice setup, settings, starting again
 *   settingsPanel.js  the settings, wherever they are shown: main menu, before a race, paused
 *   soloRace.js    solo races from setting up to leaving, and the way to the hangar and back
 *   careerRace.js  what a race pays and costs the career
 *   lanPlay.js     LAN races, this browser's side
 *   replay.js      the race on tape, and watching it back
 *   raceDay.js     what goes on around a race of the season: getting there, the pits, qualifying, the grid, the finish
 *   celebration.js  the podium after a race, a championship or a promotion
 *   raceEvents.js  what happened in the race, as effects, sound and messages
 *   flightLesson.js, hangarTour.js  the tutorial: flying, then round the hangar
 *   raceView.js    the scenery and pod models
 *   quality.js     how much drawing this computer is asked to do
 *   feedback.js    telling the makers
 *
 * Two modes:
 *   solo  this browser runs the simulation itself (fixed step) with the local keyboard input
 *   lan   the Node host runs the race; this browser sends its input and plays back the host's
 *         snapshots (net.js). The lobby (lobby.js) picks pods and readies up between races.
 * Both feed the same pods, events, HUD and pod drawing, so a LAN race looks and feels the same.
 */
import { FIXED_DT, GAME_TITLE, VERSION } from '../shared/config.js';
import { setupRace, pods, race, lightsOn } from '../shared/race.js';
import { track, trackInfo } from '../shared/track.js';
import { tuning } from '../shared/tuning.js';
import { clamp } from '../shared/utils.js';
import { renderer, scene, camera, showLights } from './scene.js';
import { updateHazardView } from './hazardView.js';
import { particles, COLORS } from './effects.js';
import { grit } from './grit.js';
import { scarCount } from './scars.js';
import { updateCamera, cameraName } from './camera.js';
import { updateHud, hudWarnings } from './hud.js';
import { buildTuningPanel, loadSavedTuning } from './tuningPanel.js';
import { audio } from './audio.js';
import { alarms } from './alarms.js';
import { music, settingForTrack } from './music.js';
import { onKeyPress, readLocalInput } from './input.js';
import { mouse, updateMouse, wheelBalance, pointWheel } from './mouse.js';
import { padWheel, ventsByHand } from './gamepad.js';
import { steerRateName, steerLimit } from './steerRate.js';
import { savedPod, savedTrack, savedDifficulty } from './lobby.js';
import { openPage, menuPage } from './menu.js';
import { initHangar, drawHangarFrame } from './hangar.js';
import { $ } from './dom.js';
import { client, usesMouse } from './state.js';
import { makeRoom } from './podRig.js';
import { showWorld, buildViews, setFollowed, onResize } from './raceView.js';
import { showResults, celebrateSeason, startRace, startSeasonEvent, goHangar, startTestRun, startChallenge, backToMenu } from './soloRace.js';
import { stepLan } from './lanPlay.js';
import { handleEvents } from './raceEvents.js';
import { mouseWanted, updateSteerRate, padButtons, controlName } from './controls.js';
import { initMainMenu, showLessonPad } from './menuPages.js';
import { updateLesson, heldOnGrid } from './flightLesson.js';
import { handleCommands } from './commands.js';
import { drawCelebration } from './celebration.js';
import { drawScene } from './dayScenes.js';
import { filmFinish, showBestLaps } from './raceDay.js';
import { watchSpeed } from './quality.js';
import { toast } from './hud.js';
import { stepAndRecord, playReplay, replayPaused } from './replay.js';

loadSavedTuning();
buildTuningPanel();
onKeyPress(() => audio.unlock());
addEventListener('pointerdown', () => audio.unlock(), { capture: true });

const address = new URLSearchParams(location.search);

// The solo race is set up straight away: it is also the scene behind the title screen.
client.myPod = savedPod();
[client.localPod] = setupRace([{ name: 'You', spec: client.myPod.spec }], savedTrack(), savedDifficulty());
client.localPod.autodrive = address.has('autodrive');
showWorld();
buildViews();
setFollowed(client.localPod);

addEventListener('resize', onResize);
onResize();

$('title-name').textContent = GAME_TITLE.toUpperCase();
$('title-version').textContent = `Prototype v${VERSION}, open test`;
document.title = `${GAME_TITLE} - prototype v${VERSION}`;
document.documentElement.classList.remove('starting');     // index.html hides the menu until now, and a hidden button can't be lit
initMainMenu();
initHangar({
  testRun: (id, pod) => startTestRun(id, pod),
  seasonRace: (pod) => startSeasonEvent(pod),
  challenge: (id) => startChallenge(id),
  seasonOver: (season) => celebrateSeason(season),
  leave: () => backToMenu(),
});

// /?menu=hangar or settings opens there. Dropped from the address afterwards.
const startPage = address.get('menu');
if (['hangar', 'garage', 'settings'].includes(startPage)) {
  if (startPage === 'settings') openPage(startPage); else goHangar();
  history.replaceState(null, '', location.pathname);
}
// /?solo goes straight into a solo race. Drop it from the address
// afterwards, so reloading the page comes back to the title screen instead of starting another race.
if (address.has('solo')) {
  startRace({ ask: false });
  history.replaceState(null, '', location.pathname);
}

let lastTime = performance.now();
let accumulator = 0;
let visualTime = 0;

function stepSimulation(dt) {
  accumulator += dt;
  while (accumulator >= FIXED_DT) {
    const input = readLocalInput(client.controlMode, client.recoverRequested, client.localPod);
    client.recoverRequested = false;
    stepAndRecord(new Map([[client.localPod.id, input]]));
    accumulator -= FIXED_DT;
  }
}

/** The steering panel for a controller: the same one as the mouse's, showing how far apart the engines' levers are. */
function padPanel() {
  const wheel = padWheel(mouse.rate);
  return wheel && { ...wheel, rateName: steerRateName(mouse.rate), limit: steerLimit(mouse.rate), locked: true, paused: client.paused };
}

function frame(now) {
  requestAnimationFrame(frame);
  // Never below 0: the first frame's time can be from before the page finished loading.
  const dt = clamp((now - lastTime) / 1000, 0, 0.1);
  if (client.screen === 'race' && !client.paused && !client.replay && !document.hidden) {
    const down = watchSpeed((now - lastTime) / 1000);
    if (down) toast(`Graphics set to ${down} to run smoother. Change it in Settings`);
  }
  lastTime = now;
  padButtons(dt);
  handleCommands();
  updateMouse(dt, mouseWanted(), client.controlMode === 'mouse' ? tuning.mouseSelfCentre : 0);
  updateSteerRate();

  const running = !client.replay && (client.mode === 'lan' || (client.screen === 'race' && !client.paused));
  if (client.mode === 'lan') stepLan(now);
  else if (running) stepSimulation(dt);
  handleEvents();
  updateLesson(running ? dt : 0);
  if (client.screen === 'title' && menuPage() === 'lesson') showLessonPad();

  if (client.resultsTimer > 0 && !client.paused) {
    client.resultsTimer -= dt;
    if (client.resultsTimer <= 0) showResults();
  }

  const inHangar = client.screen === 'hangar', onPodium = client.screen === 'podium', aroundIt = client.screen === 'day';
  if (client.replay) playReplay(dt);
  else if (!inHangar && !onPodium && !aroundIt) {
    const visualDt = running ? dt : 0;
    visualTime += visualDt;
    makeRoom(client.views.values());
    for (const v of client.views.values()) v.update(visualDt, visualTime);
    updateHazardView(race.time, visualDt, camera, { particles, COLORS });
    particles.update(visualDt);
    if (!filmFinish(dt)) updateCamera(client.screen === 'race' ? dt : 0.016, client.screen === 'race' && client.followed ? client.views.get(client.followed.id) : null);
    grit.update(visualDt);
  }
  updateHud(dt, {
    control: controlName(),
    pad: client.controlMode === 'pad',
    handVents: client.controlMode === 'pad' && client.screen === 'race' && ventsByHand(),
    mouse: client.screen !== 'race' || client.replay ? null : client.controlMode === 'pad' ? padPanel() : usesMouse(client.controlMode) ? { wheel: mouse.wheel, balance: client.controlMode === 'point' && client.localPod ? pointWheel(client.localPod) : wheelBalance(), rateName: steerRateName(mouse.rate), limit: steerLimit(mouse.rate), dead: client.controlMode === 'point' ? 0 : tuning.mouseDeadZone, locked: mouse.locked, paused: client.paused } : null,
    camera: cameraName(),
    qualifying: showBestLaps(),
    lights: lightsOn(),
    onGrid: client.screen === 'race' && race.phase === 'countdown' && !heldOnGrid(),
  });
  audio.update(client.followed, client.paused || replayPaused() || client.screen !== 'race', client.followed ? client.views.get(client.followed.id)?.splutter.voice : 1);
  // Alarms only for your own pod, and only while it's on screen and the race isn't paused.
  alarms.update(client.localPod, !client.paused && client.screen === 'race' && client.followed === client.localPod ? hudWarnings : null);
  // Menus, hangar, lobby and standings: menu music. Racing (results and podium included): the track's own.
  music.play(client.screen === 'race' || onPodium || aroundIt ? settingForTrack(trackInfo.id) : 'menu');
  music.ducked = client.paused;
  if (inHangar) { drawHangarFrame(dt); return; }
  if (onPodium) { drawCelebration(dt); return; }
  showWorld();
  showLights(lightsOn());
  if (aroundIt) { drawScene(dt); return; }
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);

// Developer hook for testing in the browser console, e.g. __dev.fastForward(60).
/** @type {any} */ (window).__dev = {
  pods, race, tuning,
  get track() { return track; }, views: client.views,
  fastForward(seconds) {
    if (client.mode !== 'solo' || client.replay) return;
    for (let t = 0; t < seconds; t += FIXED_DT) stepAndRecord(new Map([[client.localPod.id, readLocalInput(client.controlMode, false, client.localPod)]]));
    handleEvents();
  },
  get replay() { return client.replay; },
  start: startRace,
  grit,
  get scars() { return scarCount(); },
  /** Drawing cost of the last frame: draw calls, triangles, textures and geometries in memory. */
  renderInfo: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
    textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries }),
};
