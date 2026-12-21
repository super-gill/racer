/**
 * Browser client entry point. Wires the race to the screen: reacts to simulation events with
 * effects, sound and messages, and draws each frame.
 *
 * Two modes:
 *   solo  this browser runs the simulation itself (fixed step) with the local keyboard input
 *   lan   the Node host runs the race; this browser sends its input and plays back the host's
 *         snapshots (net.js). The lobby (lobby.js) picks pods and readies up between races.
 * Both feed the same pods, events, HUD and pod drawing, so a LAN race looks and feels the same.
 */
import { FIXED_DT, GAME_TITLE, SPEED_DISPLAY, VERSION } from '../shared/config.js';
import { setupRace, setupRaceFromRoster, resetRace, simStep, pods, race, standings, finishField, IDLE_INPUT } from '../shared/race.js';
import { newTournament, nextTrack, scoreRace, standingsView, isOver, FINISH_FIELD_LIMIT, TOURNAMENT_NAME } from '../shared/tournament.js';
import { standingsTableHtml, standingsSummary } from './standings.js';
import { drainEvents } from '../shared/events.js';
import { track, trackInfo, loadTrack, raceLaps } from '../shared/track.js';
import { trackDef } from '../shared/tracks.js';
import { tuning, applyTuning } from '../shared/tuning.js';
import { clamp, formatTime } from '../shared/utils.js';
import { renderer, scene, camera, ensureWorld } from './scene.js';
import { particles, effects, clearScorchMarks, COLORS } from './effects.js';
import { PodView } from './podView.js';
import { followPod, snapCamera, updateCamera, toggleCameraMode, cycleChaseView, cameraName, setCameraView, view, CHASE_VIEWS } from './camera.js';
import { hudFollow, updateHud, showCentre, showWarning, toast, cycleHudSize, showStall, hudWarnings, HUD_SIZES, hudSizeIndex, setHudSize } from './hud.js';
import { buildTuningPanel, loadSavedTuning, setHostTuning, refreshTuningPanel } from './tuningPanel.js';
import { audio } from './audio.js';
import { alarms, ALARM_VOLUMES } from './alarms.js';
import { music, settingForTrack, VOLUME_STEPS } from './music.js';
import { onKeyPress, takePressed, readLocalInput, anyKeyDown, systems, resetSystems } from './input.js';
import { flapSystem, sanitizeHeatTarget } from '../shared/flaps.js';
import { FUEL_MAP_NAMES } from '../shared/fuelMap.js';
import { mouse, updateMouse, centreWheel, captureMouse, wheelBalance } from './mouse.js';
import { net, connect, send, sendInput, hostTuning, applySnapshots } from './net.js';
import {
  initLobby, showLobby, renderLobby, lobbyChoice, lobbyError, toggleReady, savedPod, choosePod, fillPodSelect,
  savedTrack, saveTrack, savedDifficulty, saveDifficulty,
} from './lobby.js';
import { loadGarage, saveGarage, loadGaragePod } from './garageStore.js';
import { awardRace, fittedItem, itemName, isFreePart, condWords } from '../shared/garage.js';
import { SLOTS } from '../shared/parts.js';
import { DIFFICULTY_NAMES } from '../shared/ai.js';
import { initMenu, showPage, openPage, menuKeys, menuPage, setMenuTrack, setMenuDifficulty, setupMode, setupCareer } from './menu.js';

const $ = (id) => document.getElementById(id);
const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// Mouse steering is the main scheme: the right hand drives, the left hand runs the engines (fuel map, flaps, heat target).
// Linked levers is the keyboard way to play. Keyboard assisted steering was dropped from the choices (December 2026);
// its code stays in levers.js because mouse steering and the AI drive through the same assist.
const CONTROL_MODE_NAMES = { mouse: 'Mouse steering', linked: 'Linked levers', manual: 'Manual levers' };
const CONTROL_MODE_NOTES = {
  mouse: 'Right hand steers with the mouse like a wheel, left hand runs the engines on the keys.',
  linked: 'Keyboard only: W S move both levers, A D pull the inside lever back. You catch the spin yourself.',
  manual: 'Keyboard only: W S left lever, Up Down right lever. Full control, hardest to drive.',
};
const CONTROL_MODES = Object.keys(CONTROL_MODE_NAMES);   // M cycles them in this order
const DEFAULT_CONTROL_MODE = 'mouse';
const CONTROL_MODE_KEY = 'pod-proto.control-mode';
const savedControlMode = () => {
  try {
    const m = localStorage.getItem(CONTROL_MODE_KEY);
    if (m === 'assisted') return 'linked';   // the old keyboard default: the nearest keyboard scheme
    return CONTROL_MODES.includes(m) ? m : DEFAULT_CONTROL_MODE;
  } catch { return DEFAULT_CONTROL_MODE; }
};

/** Client-only settings and screen state. */
const client = {
  mode: 'solo',              // 'solo' | 'lan'
  controlMode: savedControlMode(), // 'mouse' (default) | 'linked' | 'manual', saved in this browser
  screen: 'title',           // 'title' | 'race' | 'lobby' (LAN only)
  paused: false,
  resultsTimer: 0,           // counts down to showing results after the local pod finishes or is out
  recoverRequested: false,
  tournament: null,          // solo Canyon Cup in progress (shared/tournament.js), or null
  paid: false,               // this race's prize money is in the garage (or it wasn't the garage pod)
};
const SOLO_KEY = 'you';      // the solo player's row in the tournament table

loadSavedTuning();
buildTuningPanel();
onKeyPress(() => audio.unlock());

// The solo race is set up straight away: it is also the scene behind the title screen.
let myPod = savedPod();
let [localPod] = setupRace([{ name: 'You', spec: myPod.spec }], savedTrack(), savedDifficulty());   // the pod this player drives (null when watching a LAN race)
showWorld();
let followed = localPod;                                          // the pod the camera and HUD follow
localPod.autodrive = new URLSearchParams(location.search).has('autodrive');
const views = new Map();
buildViews();
followPod(localPod);
hudFollow(localPod);
snapCamera();

/** Builds the scenery for the loaded track, if it changed, with that track's dust colour. */
function showWorld() {
  if (!ensureWorld()) return;
  COLORS.dust.splice(0, 3, ...trackInfo.look.dust);
  clearScorchMarks();
}

/** Replaces the pod models with ones for the current field. */
function buildViews() {
  for (const v of views.values()) v.dispose();
  views.clear();
  for (const pod of pods) views.set(pod.id, new PodView(pod));
}

function setFollowed(pod, snap = true) {
  if (followed === pod) return;
  followed = pod;
  followPod(pod);
  hudFollow(pod);
  if (snap) snapCamera();
}

function restart() {
  resetRace();
  for (const v of views.values()) v.resetPieces();
  clearScorchMarks();
  drainEvents();
  client.resultsTimer = 0;
  client.paid = false;
  $('results-pay').textContent = '';
  $('results-screen').classList.remove('show');
  centreWheel();
  resetSystems();
  snapCamera();
}

/** Is the local player racing their garage pod (the one that earns credits)? */
const racingGaragePod = () => (client.mode === 'lan' ? !!lobbyChoice().pod.garage : !!myPod.garage);

/**
 * Prize money once the local pod has finished or is out: by place, scaled by the AI difficulty, paid
 * into the garage (shared/garage.js). Only the garage pod earns; free-build pods and presets don't.
 */
function payRace(out) {
  if (client.paid || !localPod) return;
  client.paid = true;
  const el = $('results-pay');
  if (!racingGaragePod()) { el.textContent = 'Free play: race your garage pod to earn credits.'; return; }
  const place = standings().indexOf(localPod) + 1;
  const difficulty = client.mode === 'lan' ? net.lobby?.difficulty : savedDifficulty();
  const g = loadGarage();
  const { prize, restocked } = awardRace(g, { place, out, difficulty });
  saveGarage(g);
  el.textContent = `+${prize} cr ${out ? 'for turning up' : `for ${ordinal(place)}`} (${DIFFICULTY_NAMES[difficulty] ?? 'Normal'} AI). `
    + `You have ${g.credits} cr. ${restocked ? 'The junk shop has new stock.' : `Junk shop restocks in ${g.shop.racesLeft} race${g.shop.racesLeft === 1 ? '' : 's'}.`}`;
  toast(`+${prize} cr`);
}
const ordinal = (n) => `${n}${[, 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'th'}`;

function startRace() {
  client.screen = 'race';
  $('title-screen').classList.remove('show');
  $('standings-screen').classList.remove('show');
  $('results-prompt').textContent = client.tournament ? 'Press Enter for the standings' : 'Press Enter or R to race again';
  $('mode-keys').innerHTML = client.tournament ? 'Pause [P] &nbsp;Mute [N] &nbsp;Music [B]' : 'Pause [P] &nbsp;Mute [N] &nbsp;Music [B] &nbsp;Restart [R]';
  $('pause-quit').textContent = client.tournament ? `Q: quit the ${TOURNAMENT_NAME}` : 'Q: main menu';
  restart();
}

// ---------------------------------------------------------------- solo tournament

/** Menu, Single player, Canyon Cup: three races, one on each track, against the AI. */
function startTournament() {
  client.tournament = newTournament();
  startTournamentRace();
}

function startTournamentRace() {
  loadTrack(nextTrack(client.tournament));
  rebuildSoloRace();
  startRace();
}

/**
 * After the results: race the rest of the field to the line, score it and show the standings.
 * Nothing more happens in this race, so the field doesn't need drawing on the way.
 */
function scoreTournamentRace() {
  finishField(FINISH_FIELD_LIMIT);
  drainEvents();
  scoreRace(client.tournament, standings().map((pod) => ({
    key: pod === localPod ? SOLO_KEY : `ai:${pod.name}`, name: pod.name, human: pod === localPod, dnf: pod.dnf,
  })));
  $('results-screen').classList.remove('show');
  client.resultsTimer = 0;
  showStandings(standingsView(client.tournament));
}

function showStandings(view) {
  client.screen = 'standings';
  $('standings-title').textContent = view.name;
  $('standings-summary').textContent = standingsSummary(view);
  $('standings-table').innerHTML = standingsTableHtml(view, SOLO_KEY);
  $('standings-prompt').textContent = view.over ? 'Enter: back to the title screen' : `Enter: race ${view.round + 1} of ${view.tracks.length}, ${view.tracks[view.round].name}`;
  $('standings-screen').classList.add('show');
}

/** Leaves a solo race or tournament (finished or quit) for the main menu, on the practice track picked there. */
function backToMenu() {
  client.tournament = null;
  client.screen = 'title';
  client.paused = false;
  client.resultsTimer = 0;
  for (const id of ['standings-screen', 'pause-screen', 'results-screen']) $(id).classList.remove('show');
  $('title-screen').classList.add('show');
  showPage('home');
  $('mode-keys').innerHTML = 'Pause [P] &nbsp;Mute [N] &nbsp;Music [B] &nbsp;Restart [R]';
  loadTrack(savedTrack());
  rebuildSoloRace();
}

// ---------------------------------------------------------------- LAN

function startLan() {
  client.mode = 'lan';
  client.screen = 'lobby';
  $('title-screen').classList.remove('show');
  $('results-prompt').textContent = 'Back to the lobby once everyone has finished';
  $('mode-keys').textContent = 'Mute [N]  Music [B]';
  showLobby(true);
  initLobby({
    changed: () => send({ type: 'setup', ...lobbyChoice() }),
    readyToggled: (ready) => send({ type: 'ready', ready }),
    trackPicked: (id) => send({ type: 'track', track: id }),
    difficultyPicked: (difficulty) => send({ type: 'difficulty', difficulty }),
    modePicked: (mode) => send({ type: 'mode', mode }),
  });
  setHostTuning((key, value) => send({ type: 'tuning', key, value }));
  buildTuningPanel();
  connect({
    lobby: (msg) => renderLobby(msg, net.playerId, net.joinAt),
    tuning: (msg) => { applyTuning(hostTuning(msg.values)); refreshTuningPanel(); },
    start: (msg) => {
      applyTuning(hostTuning(msg.tuning));
      refreshTuningPanel();
      setupRaceFromRoster(msg.roster, msg.track);
      $('results-prompt').textContent = net.lobby?.tournament
        ? 'Standings in the lobby once everyone has finished' : 'Back to the lobby once everyone has finished';
      showWorld();
      buildViews();
      clearScorchMarks();
      drainEvents();
      const mine = msg.roster.find((r) => r.playerId === net.playerId);
      localPod = mine ? pods.find((p) => p.id === mine.id) : null;
      followed = null;
      setFollowed(localPod ?? pods[0]);
      client.resultsTimer = 0;
      client.paid = false;
      $('results-pay').textContent = '';
      client.recoverRequested = false;
      centreWheel();
      resetSystems();
      $('results-screen').classList.remove('show');
      showLobby(false);
      client.screen = 'race';
      send({ type: 'away', away: isAway() });     // a new race starts with nobody away
    },
    end: () => {
      client.screen = 'lobby';
      client.resultsTimer = 0;
      $('results-screen').classList.remove('show');
      showLobby(true);
    },
    close: ({ wasConnected, error }) => {
      client.screen = 'lobby';
      $('results-screen').classList.remove('show');
      showLobby(true);
      lobbyError(error ? error : wasConnected ? 'Lost the connection to the host. Reload the page to rejoin.'
        : 'Could not reach the host. Is it still running? Reload the page to try again.');
    },
  }, lobbyChoice());
  // While this window isn't focused, the AI drives your pod (handy with several windows on one machine).
  // Leaving sends idle input straight away: a hidden tab stops drawing frames, so otherwise the host
  // would keep the last keys held (a held afterburner) for when you come back.
  const leave = () => { net.lastInputText = ''; send({ type: 'input', input: IDLE_INPUT, away: true }); };
  addEventListener('blur', leave);
  document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });
}

/** Away: the tab is hidden or the window isn't focused. A key being held proves you're here. */
const isAway = () => document.hidden || (!document.hasFocus() && !anyKeyDown());

/** LAN: sends input, plays back the host's race, and keeps the camera on the leader when watching. */
function stepLan(now) {
  if (client.screen === 'race' && localPod) {
    sendInput(readLocalInput(client.controlMode, client.recoverRequested), isAway(), now);
    client.recoverRequested = false;
  }
  applySnapshots();
  if (client.screen === 'race' && !localPod) setFollowed(standings()[0], false);   // glide to a new leader
  const banner = client.screen !== 'race' ? ''
    : !localPod ? `Watching ${followed?.name ?? ''}. You join the next race.`
    : localPod.autodrive && localPod.active ? 'AI driving: click this window to take over' : '';
  $('net-banner').textContent = banner;
  $('net-banner').classList.toggle('show', !!banner);
}

/** Turns what happened in the simulation into effects, sound and messages. */
function handleEvents() {
  for (const e of drainEvents()) {
    const mine = !!localPod && e.pod === localPod;
    switch (e.type) {
      case 'go':
        showCentre('Go', 0.8);
        break;
      case 'crash':
        if (e.cause === 'fault') {                 // down into a fault: a cloud of dust, no fireball
          effects.dustBurst(e.pod.x, e.pod.y, 40);
          if (mine) { audio.bang(0.6); showWarning('Into the fault! The crew will lift you out', 2.4); }
          break;
        }
        views.get(e.pod.id).onCrash(e.vx, e.vy, e.final);
        effects.explosion(e.pod.x, 2, e.pod.y);
        // Out of the race (destroyed, or a dry tank at speed): it slams into the ground.
        if (e.final) effects.groundSplash(e.pod.x, e.pod.y, e.vx, e.vy);
        if (mine) { audio.bang(1); if (!e.final) showWarning('Wrecked', 1.6); }
        else if (e.final && followed === e.pod) audio.bang(0.7);
        break;
      case 'respawn':
        views.get(e.pod.id).resetPieces();
        break;
      case 'recovered':
        if (mine) toast('Recovered to track');
        break;
      case 'impact':
        effects.sparks(e.x, e.y, e.strength);
        if ((mine || (localPod && e.other === localPod)) && e.strength > 8) {
          const scale = e.kind === 'pod' ? 60 : tuning.crashSpeed;
          audio.bang(clamp(e.strength / scale, 0.1, e.kind === 'pod' ? 0.5 : 0.6));
        }
        break;
      case 'lap':
        if (mine && e.lap < raceLaps) toast(`Lap ${e.lap}: ${formatTime(e.time)}`);
        break;
      case 'finish':
        if (mine) {
          // A sprint's finish is a speed trap: show what you crossed it at.
          showCentre(track.closed ? 'Finish' : `Trap ${Math.round(e.pod.trapSpeed * SPEED_DISPLAY)} km/h`, 2.5);
          client.resultsTimer = 1.5;
          payRace(false);
        }
        break;
      case 'out':
        if (mine) { showWarning(e.reason, 3); client.resultsTimer = 1.5; payRace(true); }
        break;
      case 'grounded':
        effects.dustBurst(e.pod.x, e.pod.y, 25);
        break;
      case 'jump':
        effects.dustBurst(e.x, e.y, 8);
        break;
      case 'stall':
        // A compressor stall: a bang and a belch of flame from that engine (aero.js).
        views.get(e.pod.id)?.onStall(e.engine, e.smoke);
        if (mine) { audio.bang(0.3); showStall(e.engine, e.smoke); alarms.stall(e.engine); }
        else if (followed === e.pod) audio.bang(0.15);
        break;
      case 'clatter':
        // Stones off the rough: a puff of grit (the gravel hiss in audio.js is the sound, not thumps,
        // which sounded like hitting a wall).
        effects.dustBurst(e.x, e.y, 3);
        break;
      case 'gate':
        if (mine) { showWarning('Missed a gate: engines held back', 2); alarms.gate(); }
        break;
      case 'pitIn':
        if (mine) {
          const work = [e.fuel > 0.01 && `fuel +${Math.round(e.fuel * 100)}%`, e.repair > 0.01 && 'repairs'].filter(Boolean).join(', ');
          toast(`Pit crew: ${work || 'check over'} (${e.total.toFixed(1)} s)`);
        }
        break;
      case 'pitOut':
        if (mine) toast('Go go go');
        break;
      case 'land':
        // A hard or crooked landing throws up more dust and thumps louder.
        effects.dustBurst(e.x, e.y, Math.round(clamp(8 + e.strength + e.slip, 8, 45)));
        if (mine) audio.bang(clamp((e.strength + e.slip * 2) / 80, 0.08, 0.5));
        if (mine && e.slip > tuning.impactDamageSpeed) toast('Landed sideways');
        break;
    }
  }
}

function handleCommands() {
  const pressed = takePressed();
  // Sound keys work everywhere, menus included.
  if (pressed.has('KeyN')) { audio.muted = music.muted = !audio.muted; toast(audio.muted ? 'Sound off' : 'Sound on'); }
  if (pressed.has('KeyB')) { music.cycleVolume(); showMusicVolume(); }
  if (pressed.has('KeyL')) { toast(alarms.cycleVolume()); if (menuPage() === 'settings') renderSettings(); }
  if (client.screen === 'title') {
    const rest = menuKeys(pressed);
    if (menuPage() === 'setup' && !setupCareer() && rest.has('ArrowLeft')) cyclePod(-1);
    else if (menuPage() === 'setup' && !setupCareer() && rest.has('ArrowRight')) cyclePod(1);
    return;
  }
  if (client.screen === 'lobby') {
    if (pressed.has('Enter')) toggleReady();
    return;
  }
  if (client.screen === 'standings') {
    if (pressed.has('Enter')) { if (isOver(client.tournament)) backToMenu(); else startTournamentRace(); }
    return;
  }
  if (client.mode === 'solo' && client.tournament) {
    // No restarts in a tournament: the result stands. Quit from the pause screen instead.
    if (pressed.has('Enter') && $('results-screen').classList.contains('show')) { scoreTournamentRace(); return; }
    if (pressed.has('KeyR')) toast('No restarts in a tournament');
    if (client.paused && pressed.has('KeyQ')) { backToMenu(); return; }
    if (pressed.has('KeyP') || (pressed.has('Escape') && !escFreedMouse())) setPaused(!client.paused);
  } else if (client.mode === 'solo') {
    if (pressed.has('Enter') && $('results-screen').classList.contains('show')) restart();
    if (client.paused && pressed.has('KeyQ')) { backToMenu(); return; }
    if (pressed.has('KeyR')) { restart(); setPaused(false); }
    if (pressed.has('KeyP') || (pressed.has('Escape') && !escFreedMouse())) setPaused(!client.paused);
  } else if (pressed.has('KeyR') || pressed.has('KeyP') || (pressed.has('Escape') && !escFreedMouse())) {
    toast('No pausing or restarting in a LAN race');
  }
  if (!client.paused) systemsKeys(pressed);
  if (pressed.has('KeyM')) {
    setControlMode(CONTROL_MODES[(CONTROL_MODES.indexOf(client.controlMode) + 1) % CONTROL_MODES.length]);
    toast(client.controlMode === 'mouse' ? 'Controls: Mouse steering (click to capture the mouse, Esc frees it)'
      : `Controls: ${CONTROL_MODE_NAMES[client.controlMode]}`);
  }
  if (pressed.has('KeyC')) toast(`Camera: ${toggleCameraMode()}`);
  if (pressed.has('KeyV')) toast(`Camera: ${cycleChaseView()}`);
  if (pressed.has('KeyU')) toast(`HUD size: ${cycleHudSize()}`);
  if (pressed.has('KeyT')) $('tuning').classList.toggle('show');
  if (pressed.has('KeyH')) $('help-screen').classList.toggle('show');
  if (pressed.has('Backspace')) client.recoverRequested = true;
}

/**
 * The left hand's live engine settings, in every control scheme: 1 / 2 / 3 pick the fuel map (Lean / Normal / Rich),
 * Q / E nudge the auto flaps' target heat down / up. Kept in input.js and sent with every input.
 */
const FUEL_MAP_KEYS = { Digit1: 'lean', Digit2: 'normal', Digit3: 'rich', Numpad1: 'lean', Numpad2: 'normal', Numpad3: 'rich' };
function systemsKeys(pressed) {
  if (!localPod || !localPod.active) return;
  for (const [code, map] of Object.entries(FUEL_MAP_KEYS)) {
    if (!pressed.has(code)) continue;
    systems.fuelMap = map;
    toast(`Fuel map: ${FUEL_MAP_NAMES[map]}`);
  }
  const nudge = (pressed.has('KeyE') ? 1 : 0) - (pressed.has('KeyQ') ? 1 : 0);
  if (!nudge) return;
  const flaps = flapSystem(localPod);
  if (flaps.system !== 'auto') { toast('Heat target [Q E] is for auto flaps: this pod has manual flaps'); return; }
  const from = systems.heatTarget ?? flaps.target;
  // Rounded to the step, so a few presses land back on tidy numbers.
  const step = tuning.heatTargetStep;
  systems.heatTarget = sanitizeHeatTarget(Math.round((from + nudge * step) / step) * step);
  toast(`Heat target: ${Math.round(systems.heatTarget * 100)}%`);
}

function setPaused(paused) {
  client.paused = paused;
  $('pause-screen').classList.toggle('show', paused);
  $('pause-resume').textContent = client.controlMode === 'mouse' ? 'Click, P or Esc to resume' : 'Press P or Esc to resume';
}

// ---------------------------------------------------------------- mouse steering (mouse.js)

/** Capturing the mouse is allowed while driving with nothing on top of the race. */
function mouseWanted() {
  return client.controlMode === 'mouse' && client.screen === 'race' && !client.paused && localPod != null && localPod.active
    && !['tuning', 'help-screen', 'results-screen'].some((id) => $(id).classList.contains('show'));
}

// Esc frees a captured mouse. Solo: that also pauses (like P), so the pod isn't left driving itself into a wall;
// clicking the game, P or Esc carries on. LAN can't pause, so the wheel goes back to centre instead.
let mouseFreedAt = -1e9;
document.addEventListener('pointerlockchange', () => {
  if (mouse.locked || !mouse.wanted) return;           // released on purpose (paused, a panel opened, race over)
  mouseFreedAt = performance.now();
  if (client.mode === 'solo') setPaused(true);
  else centreWheel();
});
/** Some browsers also pass on the Esc that freed the mouse: that one shouldn't unpause straight away. */
const escFreedMouse = () => performance.now() - mouseFreedAt < 300;
// Solo, paused by freeing the mouse: a click on the game carries on (and captures again).
addEventListener('mousedown', (e) => {
  if (e.button !== 0 || !client.paused || client.mode !== 'solo' || client.controlMode !== 'mouse' || client.screen !== 'race') return;
  if (e.target.closest?.('#tuning, button, input, select')) return;
  setPaused(false);
  mouse.wanted = true;
  captureMouse();
});

/** Picks a control scheme and remembers it in this browser. */
function setControlMode(mode) {
  client.controlMode = mode;
  try { localStorage.setItem(CONTROL_MODE_KEY, mode); } catch { /* not saved, still applied */ }
  if (mode === 'mouse') centreWheel();
}

/** Shows the music volume in a toast (and on the Settings page). */
function showMusicVolume() {
  if (menuPage() === 'settings') renderSettings();
  toast(music.label());
}

function onResize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  particles.resize();
}
addEventListener('resize', onResize);
onResize();

$('title-name').textContent = GAME_TITLE;
$('title-version').textContent = `Prototype v${VERSION}, driving feel test`;
// Main menu. Picking a track or pod there rebuilds the solo race and the world behind it.
fillPodSelect($('title-pod'), false);
$('title-pod').addEventListener('change', () => { setSoloPod($('title-pod').value); $('setup-start').focus(); });
setMenuTrack(trackInfo.id);
setMenuDifficulty(savedDifficulty());
initMenu({
  trackPicked: (id) => setSoloTrack(id),
  difficultyPicked: (d) => { saveDifficulty(d); setMenuDifficulty(savedDifficulty()); rebuildSoloRace(); },
  setting: (name, value) => {
    if (name === 'control') setControlMode(value);
    else if (name === 'camera') setCameraView(value);
    else if (name === 'hud') setHudSize(value);
    else if (name === 'music') music.setVolume(Number(value));
    else if (name === 'alarms') alarms.setVolume(value);
    renderSettings();
  },
  pageShown: (name) => {
    if (name === 'home') showCareerButton();
    else if (name === 'career' || name === 'garage') renderGarage();
    else if (name === 'setup') setupPod();
    else if (name === 'settings') renderSettings();
  },
  action: (name) => {
    takePressed();   // Enter clicked the button: don't let it count again on the next screen (ready up in the lobby)
    if (name === 'lan') startLan();
    else if (name === 'start' && setupMode() === 'cup') startTournament();
    else if (name === 'start') startRace();
  },
});

/** A row of setting buttons: [value, label] pairs, the one in use lit. */
const settingRow = (setting, options, current) => options.map(([value, label]) =>
  `<button data-setting="${setting}" data-value="${value}"${String(value) === String(current) ? ' class="on"' : ''}>${label}</button>`).join('');

/** Settings page: control scheme, camera, HUD size, alarm and music volume, each a row of buttons. */
function renderSettings() {
  const focused = document.activeElement?.dataset?.setting;
  $('set-control').innerHTML = settingRow('control', Object.entries(CONTROL_MODE_NAMES), client.controlMode);
  $('set-control-note').textContent = CONTROL_MODE_NOTES[client.controlMode];
  $('set-camera').innerHTML = settingRow('camera',
    [...CHASE_VIEWS.map((v, i) => [i, `Chase ${v.name.toLowerCase()}`]), ['north', 'North-up']],
    view.cameraMode === 'north' ? 'north' : view.chaseView);
  $('set-hud').innerHTML = settingRow('hud', HUD_SIZES.map((h, i) => [i, h.name]), hudSizeIndex());
  const volume = VOLUME_STEPS.reduce((a, b) => (Math.abs(b - music.volume) < Math.abs(a - music.volume) ? b : a));
  $('set-alarms').innerHTML = settingRow('alarms', ALARM_VOLUMES.map((a, i) => [i, a.name]), alarms.volumeIndex());
  $('set-music').innerHTML = settingRow('music', VOLUME_STEPS.map((v) => [v, v ? `${Math.round(v * 100)}%` : 'Off']), volume);
  // Rebuilding the buttons drops the keyboard focus: put it back on the row it was on.
  if (focused) $('title-screen').querySelector(`[data-setting="${focused}"].on`)?.focus();
}

/** Home page: the Career button shows your credits. */
function showCareerButton() {
  $('menu-career').firstChild.textContent = `Career · ${loadGarage().credits} cr`;
}

/** Setup page: career races are in the garage pod, practice races in the pod picked there. Rebuilds only on a change. */
function setupPod() {
  if (setupCareer()) {
    myPod = loadGaragePod();   // fresh: parts may have changed in the workshop
    rebuildSoloRace();
  } else if (myPod.garage || myPod.name !== choosePod($('title-pod').value).name) setSoloPod($('title-pod').value);
}

/** Career and Garage pages: credits, when the shop restocks, and what is fitted to your pod and in what condition. */
function renderGarage() {
  const g = loadGarage();
  const n = g.shop.racesLeft;
  for (const el of document.querySelectorAll('.career-credits')) el.textContent = `${g.credits} cr`;
  for (const el of document.querySelectorAll('.career-restock')) el.textContent = `Junk shop restocks in ${n} race${n === 1 ? '' : 's'}`;
  $('garage-parts').innerHTML = SLOTS.map(([slot, label]) => {
    const item = fittedItem(g, slot);
    const name = item ? escapeHtml(itemName(item)) : 'None';
    const cond = item && !isFreePart(slot, item.part) ? ` <span class="cond">${escapeHtml(condWords(item.cond))}</span>` : '';
    return `<tr><td>${label}</td><td>${name}${cond}</td></tr>`;
  }).join('');
}

/** Sets up the solo race again on the loaded track with the current pod, and puts the camera on it. */
function rebuildSoloRace() {
  const autodrive = localPod.autodrive;
  [localPod] = setupRace([{ name: 'You', spec: myPod.spec }], trackInfo.id, savedDifficulty());
  localPod.autodrive = autodrive;
  showWorld();
  buildViews();
  followed = null;
  setFollowed(localPod);
}

function setSoloPod(choice) {
  myPod = choosePod(choice);
  rebuildSoloRace();
}

function setSoloTrack(id) {
  const def = trackDef(id);
  saveTrack(def.id);
  setMenuTrack(def.id);
  loadTrack(def.id);
  rebuildSoloRace();
}

/** Setup page Left / Right: step through the pods. */
function cyclePod(step) {
  const select = $('title-pod');
  select.selectedIndex = (select.selectedIndex + step + select.options.length) % select.options.length;
  setSoloPod(select.value);
}
// /?menu=garage (the workshop's Back to menu) opens that menu page (under Career). Dropped from the address afterwards.
const startPage = new URLSearchParams(location.search).get('menu');
if (startPage === 'garage') { openPage('career'); openPage('garage'); }
if (['garage', 'settings'].includes(startPage)) {
  if (startPage !== 'garage') openPage(startPage);
  history.replaceState(null, '', location.pathname);
}
// /?solo goes straight into a solo race. Drop it from the address
// afterwards, so reloading the page comes back to the title screen instead of starting another race.
if (new URLSearchParams(location.search).has('solo')) {
  startRace();
  history.replaceState(null, '', location.pathname);
}
document.title = `${GAME_TITLE} - prototype v${VERSION}`;

let lastTime = performance.now();
let accumulator = 0;
let visualTime = 0;

function stepSimulation(dt) {
  accumulator += dt;
  while (accumulator >= FIXED_DT) {
    const input = readLocalInput(client.controlMode, client.recoverRequested);
    client.recoverRequested = false;
    simStep(FIXED_DT, new Map([[localPod.id, input]]));
    accumulator -= FIXED_DT;
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  handleCommands();
  updateMouse(dt, mouseWanted());

  const running = client.mode === 'lan' || (client.screen === 'race' && !client.paused);
  if (client.mode === 'lan') stepLan(now);
  else if (running) stepSimulation(dt);
  handleEvents();

  if (client.resultsTimer > 0) {
    client.resultsTimer -= dt;
    if (client.resultsTimer <= 0) $('results-screen').classList.add('show');
  }

  const visualDt = running ? dt : 0;
  visualTime += visualDt;
  for (const v of views.values()) v.update(visualDt, visualTime);
  particles.update(visualDt);
  updateCamera(client.screen === 'race' ? dt : 0.016);
  updateHud(dt, {
    control: CONTROL_MODE_NAMES[client.controlMode],
    flapKeys: client.controlMode === 'mouse' ? 'hold A D F' : 'hold Left Right F',
    mouse: client.controlMode === 'mouse' && client.screen === 'race' ? { wheel: mouse.wheel, balance: wheelBalance(), dead: tuning.mouseDeadZone, locked: mouse.locked, paused: client.paused } : null,
    camera: cameraName(),
    onGrid: client.screen === 'race' && race.phase === 'countdown',
  });
  audio.update(followed, client.paused || client.screen !== 'race');
  // Alarms only for your own pod, and only while it's on screen and the race isn't paused.
  alarms.update(localPod, !client.paused && client.screen === 'race' && followed === localPod ? hudWarnings : null);
  // Menus, lobby and standings: menu music. Racing (results included): the track's own.
  music.play(client.screen === 'race' ? settingForTrack(trackInfo.id) : 'menu');
  music.ducked = client.paused;
  showWorld();
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);

// Developer hook for testing in the browser console, e.g. __dev.fastForward(60).
window.__dev = {
  pods, race, track, tuning, views,
  fastForward(seconds) {
    if (client.mode !== 'solo') return;
    for (let t = 0; t < seconds; t += FIXED_DT) simStep(FIXED_DT, new Map([[localPod.id, readLocalInput(client.controlMode)]]));
    handleEvents();
  },
  start: startRace,
  /** Drawing cost of the last frame: draw calls, triangles, textures and geometries in memory. */
  renderInfo: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
    textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries }),
};
