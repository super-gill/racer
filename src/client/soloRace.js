/**
 * Solo races from setting up to leaving: practice, cups, career races, season events and test runs,
 * and the way between them, the hangar and the main menu.
 */
import { AI_DRIVERS } from '../shared/config.js';
import { PRESETS, DEFAULT_PLAYER_POD } from '../shared/podPresets.js';
import { setupRace, resetRace, pods, standings, finishField } from '../shared/race.js';
import { newTournament, nextTrack, scoreRace, standingsView, FINISH_FIELD_LIMIT } from '../shared/tournament.js';
import { standingsTableHtml, standingsSummary } from './standings.js';
import { drainEvents } from '../shared/events.js';
import { trackInfo, loadTrack } from '../shared/track.js';
import { trackDef, SCHOOL_TRACK } from '../shared/tracks.js';
import { clearGroundMarks } from './effects.js';
import { snapCamera } from './camera.js';
import { takePressed, resetSystems } from './input.js';
import { showKeys } from './gamepad.js';
import { centreWheel } from './mouse.js';
import { choosePod, savedTrack, saveTrack, savedDifficulty } from './lobby.js';
import { loadCareer, saveCareer, loadGaragePod, loanerPod } from './careerStore.js';
import { canRace, enterEvent, payVisit } from '../shared/career.js';
import { YOU, eventPay } from '../shared/season.js';
import { LEGENDS } from '../shared/legends.js';
import { legendDriver } from '../shared/racers.js';
import { showPage, setMenuTrack } from './menu.js';
import { enterHangar, leaveHangar } from './hangar.js';
import { wantTour } from './hangarTour.js';
import { beginFlight, putLessonAway } from './flightLesson.js';
import { startTape } from './replay.js';
import { $, focused, showLines } from './dom.js';
import { showSettings } from './settingsPanel.js';
import { client, SOLO_KEY, careerPod } from './state.js';
import { showWorld, buildViews, setFollowed } from './raceView.js';
import {
  nextCupPod, settleAbandoned, settleSeasonRace, scoreSeason, tableRows, eventLines, seasonTitles,
  eventDrivers,
} from './careerRace.js';

/**
 * R, or Enter on the results of a practice race: the race again, or another test run. The career's other races are on
 * the season's calendar, once each.
 */
export function raceAgain() {
  settleAbandoned();
  if (client.lesson === 'flight') { startLesson(); return; }
  if (client.challenge || (client.myPod.garage && !canRace(loadCareer()))) { goHangar(); return; }    // another try is another fee
  if (careerPod()) { refreshCareerPod(); rebuildSoloRace(); }
  restart();
}

function restart() {
  resetRace();
  startTape();
  for (const v of client.views.values()) v.resetPieces();
  clearGroundMarks();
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

/** Solo: the career pod picked, as it is now after repairs, new parts or the last race's damage (the loaner if it has parts missing). */
function refreshCareerPod() {
  client.myPod = client.careerPod === 'loaner' ? loanerPod() : loadGaragePod();
}

/**
 * Puts the race that was set up on the grid. First comes the setup page, to look over the controls and settings: every
 * race but the tutorial's, which has just asked. ask: false goes straight in.
 */
export function startRace({ ask = !client.lesson } = {}) {
  $('title-screen').classList.remove('show');
  $('standings-screen').classList.remove('show');
  showKeys($('results-prompt'), client.lesson ? 'Enter: on to your hangar   R: race again' : client.challenge ? 'Enter: back to the hangar' : openRace() ? 'Enter: back to the hangar' : client.tournament ? 'Enter: the standings' : careerPod() ? 'Enter: back to the hangar   R: race again' : 'Enter: race again   Esc: main menu');
  $('mode-keys').innerHTML = client.tournament || client.challenge ? 'Pause [P] &nbsp;Mute [N] &nbsp;Music [B]' : 'Pause [P] &nbsp;Mute [N] &nbsp;Music [B] &nbsp;Restart [R]';
  $('pause-leave').textContent = client.lesson === 'flight' ? 'Leave the lesson' : client.challenge ? 'Give up, back to the hangar' : client.season ? 'Retire from this race' : client.tournament ? `Quit the ${client.tournament.name}` : careerPod() ? 'Back to the hangar' : 'Main menu';
  $('pause-restart').hidden = !!client.tournament || !!client.challenge;      // there the result stands
  restart();
  if (!ask) { beginRace(); return; }
  client.screen = 'ready';
  $('ready-kind').textContent = client.challenge ? 'A race for a legendary frame' : client.tournament ? client.tournament.name : client.test ? 'Test run' : 'Practice';
  $('ready-track').textContent = trackInfo.name;
  showKeys($('ready-keys'), 'Enter: pick   Left / Right: change   Esc: back');
  // Nothing has been raced yet, so leaving costs only what was paid to get here.
  $('ready-leave').textContent = client.challenge ? 'Give up the challenge (the fee is spent)' : careerPod() ? 'Back to the hangar' : 'Main menu';
  $('ready-screen').classList.add('show');
  showSettings('ready-slot', { race: true });
  $('ready-screen').querySelector('.card').scrollTop = 0;
  $('ready-go').focus();
}

/** Off the setup page and onto the grid. */
export function beginRace() {
  $('ready-screen').classList.remove('show');
  focused()?.blur();
  client.screen = 'race';
  snapCamera();
}

/** Is this an open race of the season: no points, and so no table to show after it? */
const openRace = () => client.season && client.tournament.cup === 'open';

/** The flying lesson (flightLesson.js), alone at the flying school in a stock pod. */
export function startLesson() {
  putLessonAway();
  client.lesson = 'flight';
  client.drivers = null;
  client.myPod = { name: DEFAULT_PLAYER_POD, spec: PRESETS[DEFAULT_PLAYER_POD] };
  loadTrack(SCHOOL_TRACK.id);
  rebuildSoloRace();
  startRace();
  beginFlight();
}

/** The short race at the end of it. */
export function startLessonRace() {
  takePressed();
  putLessonAway();
  client.lesson = 'race';
  client.drivers = AI_DRIVERS.map((d) => ({ ...d, level: 'school' }));
  rebuildSoloRace();
  startRace();
}

/** From the lesson to the hangar, with the tour. */
export function finishLesson() {
  takePressed();
  wantTour();
  goHangar();
}

/** A cup (shared/cups.js) from Practice: a series of races against the AI. */
export function startTournament(cup) {
  client.tournament = newTournament(cup);
  startTournamentRace();
}

/** The career's next season event, or the one under way, from the season board. */
export function startSeasonEvent(pod) {
  takePressed();                                   // the Enter that pressed Go
  client.careerPod = pod;
  client.season = true;
  client.test = false;
  leaveHangar();
  startTournamentRace();
}

export function startTournamentRace() {
  if (client.season) {
    const c = loadCareer(), run = enterEvent(c);
    // As the last race and any repairs left it. Destroyed and not fixed, or with parts missing, the event goes on in the loaner.
    client.myPod = nextCupPod(c) === 'loaner' ? loanerPod() : loadGaragePod();
    saveCareer(c);
    client.tournament = run.t;
    client.drivers = eventDrivers(c);
    client.league = eventPay(c.season);
  }
  loadTrack(nextTrack(client.tournament));
  rebuildSoloRace();
  startRace();
}

/**
 * After the results: race the rest of the field to the line, score it and show the standings.
 * Nothing more happens in this race, so the field doesn't need drawing on the way.
 */
export function scoreTournamentRace() {
  if (client.scored) { leaveRace(); return; }      // it was settled when the page was put away
  finishField(FINISH_FIELD_LIMIT);
  drainEvents();
  let done = null;
  if (client.season) done = scoreSeason(standings());
  else scoreRace(client.tournament, tableRows(standings()));
  if (openRace()) { leaveRace(); return; }
  $('results-screen').classList.remove('show');
  client.resultsTimer = 0;
  showStandings(standingsView(client.tournament), done ? eventLines(done) : []);
}

/** lines: what a season event brought you, once it is over. */
function showStandings(view, lines = []) {
  client.screen = 'standings';
  $('standings-title').textContent = view.name;
  $('standings-summary').textContent = standingsSummary(view);
  $('standings-table').innerHTML = standingsTableHtml(view, SOLO_KEY, seasonTitles());
  showKeys($('standings-prompt'), view.over ? `Enter: back to the ${careerPod() ? 'hangar' : 'title screen'}` : client.season ? 'Enter: to the road garage' : `Enter: race ${view.round + 1} of ${view.tracks.length}, ${view.tracks[view.round].name}`);
  showLines($('standings-pay'), lines);
  $('standings-screen').classList.add('show');
}

/** Puts away a solo race or tournament, finished or quit. */
function closeRace() {
  settleAbandoned();
  settleSeasonRace();
  putLessonAway();
  client.lesson = null;
  client.tournament = null;
  client.season = false;
  client.challenge = null;
  client.test = false;
  client.paused = false;
  client.resultsTimer = 0;
  for (const id of ['standings-screen', 'ready-screen', 'pause-screen', 'results-screen']) $(id).classList.remove('show');
}

/** After a solo race, finished or quit: a career goes back to its hangar, practice to the main menu. */
export function leaveRace() { if (careerPod()) goHangar(); else backToMenu(); }

/** To the hangar, from the main menu or a career race. */
export function goHangar() {
  const from = client.season ? 'season' : client.challenge ? 'pods' : null;   // back to where the race was picked
  closeRace();
  client.screen = 'hangar';
  $('title-screen').classList.remove('show');
  enterHangar(from);
}

/** A test run, in your own pod or the loaner. Away from home it pays for the visit; running it again there is free. */
export function startTestRun(id, pod) {
  takePressed();                                   // the Enter that pressed the button
  const c = loadCareer();
  if (!payVisit(c, id)) return;
  saveCareer(c);
  client.careerPod = pod;
  client.test = true;
  leaveHangar();
  client.drivers = null;
  refreshCareerPod();
  loadTrack(id);
  rebuildSoloRace();
  startRace();
}

/** You against a legendary pod, on its own track. The fee is paid already (shared/career.js enterChallenge). */
export function startChallenge(legend) {
  takePressed();                                   // the Enter that pressed the button
  client.careerPod = 'garage';
  client.test = false;
  client.challenge = legend;
  leaveHangar();
  client.drivers = [legendDriver(legend)];
  refreshCareerPod();
  loadTrack(LEGENDS[legend].challenge.track);
  rebuildSoloRace();
  startRace();
}

/** To the main menu, on the practice track picked there. */
export function backToMenu() {
  closeRace();
  client.drivers = null;
  leaveHangar();
  client.screen = 'title';
  document.documentElement.classList.remove('solo-start');      // a page opened straight into a race hides the menu
  $('title-screen').classList.add('show');
  showPage('home');
  $('mode-keys').innerHTML = 'Pause [P] &nbsp;Mute [N] &nbsp;Music [B] &nbsp;Restart [R]';
  loadTrack(savedTrack());
  rebuildSoloRace();
}

/** Sets up the solo race again on the loaded track with the current pod, and puts the camera on it. */
export function rebuildSoloRace() {
  const autodrive = client.localPod.autodrive;
  [client.localPod] = setupRace([{ name: 'You', spec: client.myPod.spec, crew: careerPod() ? loadCareer().crew : undefined }], trackInfo.id, savedDifficulty(), { alone: client.test || client.lesson === 'flight', drivers: client.drivers ?? undefined });
  client.localPod.training = client.lesson === 'flight';
  const title = client.lesson ? null : seasonTitles();
  for (const pod of pods) pod.title = pod.ai.title ?? title?.(pod === client.localPod ? YOU : pod.ai.id) ?? null;
  client.localPod.autodrive = autodrive;
  showWorld();
  buildViews();
  client.followed = null;
  setFollowed(client.localPod);
}

export function setSoloPod(choice) {
  client.myPod = choosePod(choice);
  rebuildSoloRace();
}

export function setSoloTrack(id) {
  const def = trackDef(id);
  saveTrack(def.id);
  setMenuTrack(def.id);
  loadTrack(def.id);
  rebuildSoloRace();
}
