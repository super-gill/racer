/**
 * Browser client entry point. Wires the race to the screen: reacts to simulation events with
 * effects, sound and messages, and draws each frame.
 *
 * A solo career starts from and comes back to the hangar (hangar.js), drawn instead of the track.
 *
 * Two modes:
 *   solo  this browser runs the simulation itself (fixed step) with the local keyboard input
 *   lan   the Node host runs the race; this browser sends its input and plays back the host's
 *         snapshots (net.js). The lobby (lobby.js) picks pods and readies up between races.
 * Both feed the same pods, events, HUD and pod drawing, so a LAN race looks and feels the same.
 */
import { FIXED_DT, GAME_TITLE, SPEED_DISPLAY, VERSION } from '../shared/config.js';
import { setupRace, setupRaceFromRoster, resetRace, simStep, pods, race, standings, finishField, IDLE_INPUT } from '../shared/race.js';
import { newTournament, nextTrack, scoreRace, standingsView, isOver, FINISH_FIELD_LIMIT } from '../shared/tournament.js';
import { standingsTableHtml, standingsSummary } from './standings.js';
import { drainEvents } from '../shared/events.js';
import { track, trackInfo, loadTrack, raceLaps } from '../shared/track.js';
import { trackDef } from '../shared/tracks.js';
import { tuning, applyTuning } from '../shared/tuning.js';
import { clamp, formatTime } from '../shared/utils.js';
import { renderer, scene, camera, ensureWorld } from './scene.js';
import { updateHazardView } from './hazardView.js';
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
import { mouse, updateMouse, centreWheel, captureMouse, wheelBalance, takeScroll } from './mouse.js';
import { STEER_RATES, steerKind, steerRate, steerRateName, steerLimit, setSteerRate, stepSteerRate } from './steerRate.js';
import { net, connect, send, sendInput, hostTuning, applySnapshots } from './net.js';
import {
  initLobby, showLobby, refreshLobbyPods, renderLobby, lobbyChoice, lobbyError, toggleReady, savedPod, choosePod, fillPodSelect,
  savedTrack, saveTrack, savedDifficulty, saveDifficulty,
} from './lobby.js';
import { loadCareer, saveCareer, resetCareer, loadGaragePod, loanerPod, LOANER_CHOICE } from './careerStore.js';
import { fixCost, fixEverything, spareItems, STARTING_CREDITS } from '../shared/garage.js';
import { settleRace, scoreLeagueRace, damageLines, canRace, cupPod, recordTest } from '../shared/career.js';
import { YOU, startEvent, rivals, lineUp, leagueOf, titleOf, standingOf, wonTitles, LEAGUES } from '../shared/season.js';
import { DIFFICULTY_NAMES } from '../shared/ai.js';
import { initMenu, showPage, openPage, menuKeys, menuPage, setMenuTrack, setMenuDifficulty, setupMode, setupCup } from './menu.js';
import { initHangar, resetRaceBoard, enterHangar, leaveHangar, hangarKeys, drawHangarFrame, podSummary } from './hangar.js';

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
  screen: 'title',           // 'title' | 'hangar' | 'race' | 'standings' | 'lobby' (LAN only)
  paused: false,
  resultsTimer: 0,           // counts down to showing results after the local pod finishes or is out
  recoverRequested: false,
  tournament: null,          // solo cup or season event in progress (shared/tournament.js), or null
  season: false,             // that is a career season event: its progress is in the career save (shared/season.js run)
  scored: false,             // this race of it has been scored
  drivers: null,             // who the AI drives as: racers from your league (shared/racers.js), or null for the usual five
  league: null,              // with drivers: that league (shared/season.js LEAGUES), which sets how well they drive and what a win pays
  paid: false,               // this race is settled: prize money and damage are in the career save (or it wasn't a career pod)
  wrecked: null,             // the part that took the crash if the local pod was destroyed ('engineL' | 'engineR' | 'cockpit')
  careerPod: 'garage',       // career races and test runs: in the 'garage' pod or the 'loaner'
  test: false,               // this race is a test run on the home track: alone, no prize, no lasting damage
};
const SOLO_KEY = YOU;        // the solo player's row in the tournament table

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

/**
 * R, or Enter on the results of a practice race: the race again. A career pod comes to the grid as the last
 * race left it. With parts missing it can't, so that goes to the hangar instead.
 */
function raceAgain() {
  settleAbandoned();
  if (myPod.garage && !canRace(loadCareer())) { goHangar(); return; }
  if (careerPod()) { refreshCareerPod(); rebuildSoloRace(); }
  restart();
}

function restart() {
  resetRace();
  for (const v of views.values()) v.resetPieces();
  clearScorchMarks();
  drainEvents();
  client.resultsTimer = 0;
  client.paid = false;
  client.scored = false;
  client.wrecked = null;
  $('results-pay').textContent = '';
  $('results-screen').classList.remove('show');
  centreWheel();
  resetSystems();
  snapCamera();
}

/** The career pod the local player is racing, 'garage' or 'loaner' (the two that earn credits), or null. */
function careerPod() {
  const pod = client.mode === 'lan' ? lobbyChoice().pod : myPod;
  return pod.garage ? 'garage' : pod.loaner ? 'loaner' : null;
}

/** Solo: the career pod picked, as it is now after repairs, new parts or the last race's damage (the loaner if it has parts missing). */
function refreshCareerPod() {
  myPod = client.careerPod === 'loaner' ? loanerPod() : loadGaragePod();
}

/** Season event: the pod for its next race, 'garage' or 'loaner' (shared/career.js cupPod). */
const nextCupPod = (c) => cupPod(c, { picked: client.careerPod, wrecked: !!c.season.run?.wrecked });

/** How the local pod's race went, for the career (shared/career.js settleRace). */
const raceOutcome = () => ({
  loaner: careerPod() === 'loaner',
  track: trackInfo.id,
  difficulty: client.mode === 'lan' ? net.lobby?.difficulty : savedDifficulty(),
  win: client.mode === 'solo' && client.drivers ? client.league.win : null,
  end: Object.fromEntries(['engineL', 'engineR', 'cockpit'].map((k) => [k, localPod.components[k].integrity])),
  wrecked: client.wrecked,
});

/**
 * The race is over for the local pod: pays the prize (by place, at your league's rate, or by the AI difficulty on a LAN), puts the
 * damage on the pod and saves the career. Free-build pods and presets earn nothing and keep no damage.
 */
function payRace(out) {
  if (client.paid || !localPod) return;
  client.paid = true;
  const el = $('results-pay');
  if (client.test) { showLines(el, testLines(out)); return; }
  if (!careerPod()) { el.textContent = 'Free play: career races earn credits.'; return; }
  const place = standings().indexOf(localPod) + 1;
  const outcome = raceOutcome();
  const c = loadCareer();
  const { prize, restocked, damage } = settleRace(c, { ...outcome, place, out });
  // Destroyed in a season event: the pod sits out the rest of it unless it is fully fixed.
  if (client.season && c.season.run && client.wrecked && !outcome.loaner) c.season.run.wrecked = true;
  saveCareer(c);
  const lines = [`+${prize} cr ${out ? 'for turning up' : `for ${ordinal(place)}`} (${outcome.win ? client.league.name : `${DIFFICULTY_NAMES[outcome.difficulty] ?? 'Normal'} AI`}${outcome.loaner ? ', half to the scrap dealer' : ''}). `
    + `You have ${c.credits} cr. ${restocked ? 'The junk shop has new stock.' : `Junk shop restocks in ${c.shop.racesLeft} race${c.shop.racesLeft === 1 ? '' : 's'}.`}`];
  if (client.wrecked) lines.push(outcome.loaner ? 'The scrap dealer tows the loaner away. He has others.' : 'Your pod was towed home.');
  if (damage) {
    lines.push(...damageLines(damage));
    if (fixCost(c)) lines.push(`Fixing everything costs ${fixCost(c)} cr${canRace(c) ? '' : '. It can\'t race until the empty slots are filled'}.`);
  }
  showLines(el, lines);
  if (client.mode === 'solo' && !client.tournament && !outcome.loaner && !canRace(c)) $('results-prompt').textContent = 'Press Enter for the hangar';
  toast(`+${prize} cr`);
}

/** A test run is over: the best lap against your times on this track, which it joins. */
function testLines(out) {
  const free = 'A test run: no prize, and the crew puts the pod back as it was.';
  const lap = localPod.bestLap;
  if (lap == null) return [out ? 'No lap finished.' : 'No time set.', free];
  const c = loadCareer(), before = recordTest(c, trackInfo.id, lap);
  saveCareer(c);
  const what = track.closed ? 'Best lap' : 'Run';
  if (!before) return [`${what} ${formatTime(lap)}. That is the time to beat.`, free];
  const gap = (was) => (Math.abs(lap - was) < 0.005 ? 'level with' : `${Math.abs(lap - was).toFixed(2)} s ${lap < was ? 'quicker' : 'slower'} than`);
  return [lap < before.best ? `New best: ${formatTime(lap)}, ${gap(before.best)} your old best.` : `${what} ${formatTime(lap)}, ${gap(before.best)} your best (${formatTime(before.best)}).`,
    before.last !== before.best ? `${(gap(before.last))[0].toUpperCase()}${gap(before.last).slice(1)} your last test (${formatTime(before.last)}).` : '', free].filter(Boolean);
}

/** Restarting or leaving a solo career race part way: no prize, and the damage so far stays on the pod. */
function settleAbandoned() {
  if (client.mode !== 'solo' || client.screen !== 'race' || client.paid || client.test || race.phase === 'countdown' || careerPod() !== 'garage') return;
  client.paid = true;
  const c = loadCareer();
  settleRace(c, { ...raceOutcome(), abandoned: true });
  saveCareer(c);
  toast('Race abandoned: the damage stays on your pod');
}
addEventListener('pagehide', () => { settleAbandoned(); settleSeasonRace(); });

/**
 * Leaving a season race that has started, by quitting or closing the page: it counts. Out part way, you
 * retire from it with no points; the others score as they stand. Before the start nothing is lost.
 */
function settleSeasonRace() {
  if (!client.season || client.scored || client.screen !== 'race' || race.phase === 'countdown') return;
  const order = standings();
  if (localPod.active) {
    localPod.dnf = 'Retired';
    order.push(...order.splice(order.indexOf(localPod), 1));
  }
  scoreSeason(order);
}

/** Scores a season race in the career save. Returns what the event came to if that was its last race, or null. */
function scoreSeason(order) {
  client.scored = true;
  const c = loadCareer();
  if (!c.season.run) return null;                 // already settled, in another tab
  client.tournament = c.season.run.t;
  const done = scoreLeagueRace(c, tableRows(order));
  saveCareer(c);
  return done;
}

/** A race's final order as tournament.js scoreRace wants it: racers go by their id, the usual AI drivers by name. */
const tableRows = (order) => order.map((pod) => ({
  key: pod === localPod ? SOLO_KEY : pod.ai.id ?? `ai:${pod.name}`, name: pod.name, human: pod === localPod, dnf: pod.dnf,
}));

const showLines = (el, lines) => { el.innerHTML = lines.map((l) => `<div>${escapeHtml(l)}</div>`).join(''); };
const ordinal = (n) => `${n}${[, 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'th'}`;

function startRace() {
  client.screen = 'race';
  $('title-screen').classList.remove('show');
  $('standings-screen').classList.remove('show');
  $('results-prompt').textContent = client.tournament ? 'Press Enter for the standings' : careerPod() ? 'Enter: back to the hangar   R: again' : 'Press Enter or R to race again';
  $('mode-keys').innerHTML = client.tournament ? 'Pause [P] &nbsp;Mute [N] &nbsp;Music [B]' : 'Pause [P] &nbsp;Mute [N] &nbsp;Music [B] &nbsp;Restart [R]';
  $('pause-quit').textContent = client.season ? 'Q: retire from this race, back to the hangar' : client.tournament ? `Q: quit the ${client.tournament.name}` : careerPod() ? 'Q: back to the hangar' : 'Q: main menu';
  restart();
}

// ---------------------------------------------------------------- solo tournament

/** A cup (shared/cups.js) from Practice: a series of races against the AI. */
function startTournament(cup) {
  client.tournament = newTournament(cup);
  startTournamentRace();
}

/** The career's next season event, or the one under way, from the season board. */
function startSeasonEvent(pod) {
  takePressed();                                   // the Enter that pressed Go
  client.careerPod = pod;
  client.season = true;
  client.test = false;
  leaveHangar();
  startTournamentRace();
}

function startTournamentRace() {
  if (client.season) {
    const c = loadCareer(), run = startEvent(c.season);
    // As the last race and any repairs left it. Destroyed and not fixed, or with parts missing, the event goes on in the loaner.
    myPod = nextCupPod(c) === 'loaner' ? loanerPod() : loadGaragePod();
    if (myPod.loaner) run.loaner = true;
    saveCareer(c);
    client.tournament = run.t;
    client.drivers = rivals(c.season);
    client.league = LEAGUES[leagueOf(c.season)];
  }
  loadTrack(nextTrack(client.tournament));
  rebuildSoloRace();
  startRace();
}

/**
 * After the results: race the rest of the field to the line, score it and show the standings.
 * Nothing more happens in this race, so the field doesn't need drawing on the way.
 */
function scoreTournamentRace() {
  if (client.scored) { leaveRace(); return; }      // it was settled when the page was put away
  finishField(FINISH_FIELD_LIMIT);
  drainEvents();
  let done = null;
  if (client.season) done = scoreSeason(standings());
  else scoreRace(client.tournament, tableRows(standings()));
  $('results-screen').classList.remove('show');
  client.resultsTimer = 0;
  showStandings(standingsView(client.tournament), done ? eventLines(done) : []);
}

/** What a finished season event brought you: points, prize money, a title, and where the season stands or ended. */
function eventLines({ place, points, prize, loaner, title, season, opened, gift }) {
  const c = loadCareer(), now = standingOf(c.season), lines = [];
  const named = (key) => wonTitles(c.season).find((w) => w.title === key).name;
  lines.push(`${points ? `+${points}` : 'No'} ranking points for ${ordinal(place)}.${prize ? ` +${prize} cr${loaner ? ' (half, for using the loaner)' : ''}.` : ''}`);
  if (title) lines.push(`You are the ${named(title)}!`);
  if (gift) lines.push(`Your prize: ${gift}. ${title && c.prizes.owed.includes(title) ? 'Pick it on the season board.' : 'It is on the rack.'}`);
  if (!season) {
    lines.push(`${LEAGUES[now.league].name}: ${ordinal(now.place)} of 12. Ranked ${ordinal(now.rank)} of 60.`);
    return lines;
  }
  const was = LEAGUES[season.league], next = LEAGUES[season.to];
  lines.push(`Season ${season.n} is over: ${ordinal(season.place)} in the ${was.name}.${season.bonus ? ` You are the ${named(was.id)}! +${season.bonus} cr.` : ''}`);
  lines.push(season.to > season.league ? `Invited up to the ${next.name}.` : season.to < season.league ? `Down to the ${next.name} for next season.` : `Another season in the ${next.name}.`);
  if (opened.length) lines.push(`New tracks open: ${opened.map((id) => trackDef(id).name).join(', ')}.`);
  return lines;
}

/** lines: what a season event brought you, once it is over. */
function showStandings(view, lines = []) {
  client.screen = 'standings';
  $('standings-title').textContent = view.name;
  $('standings-summary').textContent = standingsSummary(view);
  $('standings-table').innerHTML = standingsTableHtml(view, SOLO_KEY, seasonTitles());
  $('standings-prompt').textContent = view.over ? `Enter: back to the ${careerPod() ? 'hangar' : 'title screen'}` : `Enter: race ${view.round + 1} of ${view.tracks.length}, ${view.tracks[view.round].name}`;
  showLines($('standings-pay'), lines);
  if (!view.over) showCupRepairs();
  $('standings-screen').classList.add('show');
}

/** Titles for the results and standings: career races only. */
function seasonTitles() {
  if (!client.drivers) return undefined;
  const { season } = loadCareer();
  return (key) => titleOf(season, key);
}

/** Between the races of a championship: what state your pod is in, and R to fix it. */
function showCupRepairs(note = '') {
  if (!client.season || client.careerPod === 'loaner') return;
  const c = loadCareer(), cost = fixCost(c);
  showLines($('standings-pay'), [note, podSummary(c),
    nextCupPod(c) === 'garage' ? '' : `The next race is in the scrap dealer's loaner (half the prizes)${c.season.run?.wrecked ? ', unless you fix everything on your pod first' : ' until the empty slots are filled'}.`,
    cost ? `R: ${c.credits >= cost ? 'fix everything' : 'fix what you can afford'}. All of it costs ${cost} cr, you have ${c.credits} cr.` : ''].filter(Boolean));
}

/** Puts away a solo race or tournament, finished or quit. */
function closeRace() {
  settleAbandoned();
  settleSeasonRace();
  client.tournament = null;
  client.season = false;
  client.test = false;
  client.paused = false;
  client.resultsTimer = 0;
  for (const id of ['standings-screen', 'pause-screen', 'results-screen']) $(id).classList.remove('show');
}

/** After a solo race, finished or quit: a career goes back to its hangar, practice to the main menu. */
function leaveRace() { if (careerPod()) goHangar(); else backToMenu(); }

/** To the hangar, from the main menu or a career race. */
function goHangar() {
  const from = client.season ? 'season' : null;   // back to the season board after one of its races
  closeRace();
  client.screen = 'hangar';
  $('title-screen').classList.remove('show');
  enterHangar(from);
}

/** Out of the hangar onto the grid, in your own pod or the loaner. */
function raceFromHangar({ track: id, pod }, test = false) {
  takePressed();                                   // the Enter that pressed Go
  client.careerPod = pod;
  client.test = test;
  leaveHangar();
  client.drivers = test ? null : leagueRivals();
  refreshCareerPod();
  loadTrack(id);
  rebuildSoloRace();
  startRace();
}

/** Five racers from your league, for an ordinary career race. */
function leagueRivals() {
  const { season } = loadCareer();
  client.league = LEAGUES[leagueOf(season)];
  const pool = season.leagues[leagueOf(season)].filter((id) => id !== YOU);
  return Array.from({ length: 5 }, () => lineUp(season, pool.splice(Math.floor(Math.random() * pool.length), 1)[0]));
}

/** To the main menu, on the practice track picked there. */
function backToMenu() {
  closeRace();
  client.drivers = null;
  leaveHangar();
  client.screen = 'title';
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
    modePicked: (mode, cup) => send({ type: 'mode', mode, cup }),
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
      client.wrecked = null;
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
      // Destroyed in a cup: the next race is in the loaner, unless you pick your own pod again.
      if (client.wrecked && net.lobby?.tournament && careerPod() === 'garage') {
        choosePod(LOANER_CHOICE);
        toast('Your pod was destroyed: you have the loaner for the next race');
      }
      refreshLobbyPods();                          // the race's damage goes to the host with the pod
      send({ type: 'setup', ...lobbyChoice() });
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

/** On a test run: how a lap compares with your best on this track. */
function lapGap(time) {
  const best = client.test ? loadCareer().times[trackInfo.id]?.best : null;
  return best ? ` (${time < best ? '-' : '+'}${Math.abs(time - best).toFixed(2)})` : '';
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
        // Out of the race (destroyed): it slams into the ground.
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
        if (mine && e.lap < raceLaps) toast(`Lap ${e.lap}: ${formatTime(e.time)}${lapGap(e.time)}`);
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
        if (mine) {
          const dry = e.reason === 'Out of fuel';
          client.wrecked = e.part ?? null;
          showWarning(e.reason, 3);
          if (dry) alarms.powerDown();
          client.resultsTimer = dry ? 3 : 1.5;     // time to see it coast down
          payRace(true);
        }
        break;
      case 'grounded':
        effects.dustBurst(e.pod.x, e.pod.y, 25);
        break;
      case 'jump':
        effects.dustBurst(e.x, e.y, 8);
        break;
      case 'rockfall': {
        // A rock comes down: dust all round it, and a thump if it lands near the pod you're watching.
        effects.dustBurst(e.x, e.y, 26);
        const near = followed ? Math.hypot(followed.x - e.x, followed.y - e.y) : Infinity;
        if (near < 160) audio.bang(0.4 * (1 - near / 160));
        break;
      }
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
    if (menuPage() === 'setup' && rest.has('ArrowLeft')) cyclePod(-1);
    else if (menuPage() === 'setup' && rest.has('ArrowRight')) cyclePod(1);
    return;
  }
  if (client.screen === 'hangar') { hangarKeys(pressed); return; }
  if (client.screen === 'lobby') {
    if (pressed.has('Enter')) toggleReady();
    return;
  }
  if (client.screen === 'standings') {
    if (pressed.has('KeyR') && !isOver(client.tournament) && client.season && client.careerPod !== 'loaner') {
      const c = loadCareer(), result = fixEverything(c);
      if (result.ok) saveCareer(c);
      showCupRepairs(result.text);
    }
    if (pressed.has('Enter')) { if (isOver(client.tournament)) leaveRace(); else startTournamentRace(); }
    return;
  }
  if (client.mode === 'solo' && client.tournament) {
    // No restarts in a tournament: the result stands. Quit from the pause screen instead.
    if (pressed.has('Enter') && $('results-screen').classList.contains('show')) { scoreTournamentRace(); return; }
    if (pressed.has('KeyR')) toast(client.season ? 'No restarts in a ranked race' : 'No restarts in a tournament');
    if (client.paused && pressed.has('KeyQ')) { leaveRace(); return; }
    if (pressed.has('KeyP') || (pressed.has('Escape') && !escFreedMouse())) setPaused(!client.paused);
  } else if (client.mode === 'solo') {
    if (pressed.has('Enter') && $('results-screen').classList.contains('show')) { if (careerPod()) goHangar(); else raceAgain(); return; }
    if (client.paused && pressed.has('KeyQ')) { leaveRace(); return; }
    if (pressed.has('KeyR')) { setPaused(false); raceAgain(); return; }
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

/** Every frame: the scroll wheel changes the steering amount of the kind of track you're on, and the mouse uses it. */
function updateSteerRate() {
  const kind = steerKind(trackInfo);
  const steps = takeScroll();
  if (steps) {
    stepSteerRate(kind, steps);
    toast(`Steering: ${steerRateName(steerRate(kind))} (${kind === 'sprint' ? 'sprints' : 'circuits'})`);
  }
  mouse.rate = steerRate(kind);
}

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
    else if (name === 'steer-circuit') setSteerRate('circuit', Number(value));
    else if (name === 'steer-sprint') setSteerRate('sprint', Number(value));
    else if (name === 'camera') setCameraView(value);
    else if (name === 'hud') setHudSize(value);
    else if (name === 'music') music.setVolume(Number(value));
    else if (name === 'alarms') alarms.setVolume(value);
    renderSettings();
  },
  pageShown: (name) => {
    if (name === 'home') showCareerButton();
    else if (name === 'setup') setupPod();
    else if (name === 'settings') renderSettings();
    else if (name === 'reset') showResetNote();
  },
  action: (name) => {
    takePressed();   // Enter clicked the button: don't let it count again on the next screen (ready up in the lobby)
    if (name === 'lan') startLan();
    else if (name === 'hangar') goHangar();
    else if (name === 'reset-career') startCareerAgain();
    else if (name === 'start' && setupMode() === 'cup') startTournament(setupCup());
    else if (name === 'start') startRace();
  },
});

/** A row of setting buttons: [value, label] pairs, the one in use lit. */
const settingRow = (setting, options, current) => options.map(([value, label]) =>
  `<button data-setting="${setting}" data-value="${value}"${String(value) === String(current) ? ' class="on"' : ''}>${label}</button>`).join('');

/** Settings page: control scheme, mouse steering amounts, camera, HUD size, alarm and music volume, each a row of buttons. */
function renderSettings() {
  const focused = document.activeElement?.dataset?.setting;
  $('set-control').innerHTML = settingRow('control', Object.entries(CONTROL_MODE_NAMES), client.controlMode);
  $('set-control-note').textContent = CONTROL_MODE_NOTES[client.controlMode];
  const steerOptions = STEER_RATES.map((r) => [r, steerRateName(r)]);
  $('set-steer').style.display = client.controlMode === 'mouse' ? '' : 'none';
  $('set-steer-circuit').innerHTML = settingRow('steer-circuit', steerOptions, steerRate('circuit'));
  $('set-steer-sprint').innerHTML = settingRow('steer-sprint', steerOptions, steerRate('sprint'));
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
  $('menu-career').firstChild.textContent = `Career · ${loadCareer().credits} cr`;
}

/** Start career again page: what you would lose, and what stays. */
function showResetNote() {
  const c = loadCareer(), spares = spareItems(c).length, titles = wonTitles(c.season).length;
  const lose = [`your ${c.credits} cr`, `your pod${spares ? ` and ${spares} spare part${spares === 1 ? '' : 's'}` : ''}`,
    `your place in the ranking (${ordinal(standingOf(c.season).rank)})`, ...(titles ? [`${titles} title${titles === 1 ? '' : 's'}`] : []),
    'your open tracks, results and test times'];
  $('reset-note').textContent = `You lose ${lose.slice(0, -1).join(', ')}, and ${lose.at(-1)}. You start again with ${STARTING_CREDITS} cr and a stock pod, in 60th. `
    + 'Settings and free builds stay as they are.';
}

/** Wipes the career and opens the hangar on the new one. */
function startCareerAgain() {
  if (!resetCareer()) { toast("This browser won't save: nothing was changed"); return; }
  resetRaceBoard();
  goHangar();
  toast('A new career. Good luck');
}

/** Setup page: the practice pod picked there, if a career pod (or another) is still loaded. Career pods race from the hangar. */
function setupPod() {
  if (myPod.garage || myPod.loaner || myPod.name !== choosePod($('title-pod').value).name) setSoloPod($('title-pod').value);
}

/** Sets up the solo race again on the loaded track with the current pod, and puts the camera on it. */
function rebuildSoloRace() {
  const autodrive = localPod.autodrive;
  [localPod] = setupRace([{ name: 'You', spec: myPod.spec }], trackInfo.id, client.drivers ? client.league.level : savedDifficulty(), { alone: client.test, drivers: client.drivers ?? undefined });
  const title = seasonTitles();
  for (const pod of pods) pod.title = title?.(pod === localPod ? YOU : pod.ai.id) ?? null;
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
initHangar({
  race: (pick) => raceFromHangar(pick),
  testRun: (id, pod) => raceFromHangar({ track: id, pod }, true),
  seasonRace: (pod) => startSeasonEvent(pod),
  leave: () => backToMenu(),
});
// /?menu=hangar or settings opens there. Dropped from the address afterwards.
const startPage = new URLSearchParams(location.search).get('menu');
if (['hangar', 'garage', 'settings'].includes(startPage)) {
  if (startPage === 'settings') openPage(startPage); else goHangar();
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
  updateSteerRate();

  const running = client.mode === 'lan' || (client.screen === 'race' && !client.paused);
  if (client.mode === 'lan') stepLan(now);
  else if (running) stepSimulation(dt);
  handleEvents();

  if (client.resultsTimer > 0) {
    client.resultsTimer -= dt;
    if (client.resultsTimer <= 0) $('results-screen').classList.add('show');
  }

  const inHangar = client.screen === 'hangar';
  if (!inHangar) {
    const visualDt = running ? dt : 0;
    visualTime += visualDt;
    for (const v of views.values()) v.update(visualDt, visualTime);
    updateHazardView(race.time, visualDt, camera, { particles, COLORS });
    particles.update(visualDt);
    updateCamera(client.screen === 'race' ? dt : 0.016);
  }
  updateHud(dt, {
    control: CONTROL_MODE_NAMES[client.controlMode],
    flapKeys: client.controlMode === 'mouse' ? 'hold A D F' : 'hold Left Right F',
    mouse: client.controlMode === 'mouse' && client.screen === 'race' ? { wheel: mouse.wheel, balance: wheelBalance(), rateName: steerRateName(mouse.rate), limit: steerLimit(mouse.rate), dead: tuning.mouseDeadZone, locked: mouse.locked, paused: client.paused } : null,
    camera: cameraName(),
    onGrid: client.screen === 'race' && race.phase === 'countdown',
  });
  audio.update(followed, client.paused || client.screen !== 'race');
  // Alarms only for your own pod, and only while it's on screen and the race isn't paused.
  alarms.update(localPod, !client.paused && client.screen === 'race' && followed === localPod ? hudWarnings : null);
  // Menus, hangar, lobby and standings: menu music. Racing (results included): the track's own.
  music.play(client.screen === 'race' ? settingForTrack(trackInfo.id) : 'menu');
  music.ducked = client.paused;
  if (inHangar) { drawHangarFrame(dt); return; }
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
