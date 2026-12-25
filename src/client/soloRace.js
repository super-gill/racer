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
import { centreWheel } from './mouse.js';
import { choosePod, savedTrack, saveTrack, savedDifficulty } from './lobby.js';
import { loadCareer, saveCareer, loadGaragePod, loanerPod } from './careerStore.js';
import { canRace, cupPod, enterEvent, payVisit } from '../shared/career.js';
import { YOU, rivals, leagueOf, leagueEntry, LEAGUES } from '../shared/season.js';
import { LEGENDS } from '../shared/legends.js';
import { legendDriver } from '../shared/racers.js';
import { showPage, setMenuTrack } from './menu.js';
import { enterHangar, leaveHangar } from './hangar.js';
import { wantTour } from './hangarTour.js';
import { beginFlight, putLessonAway } from './flightLesson.js';
import { startTape } from './replay.js';
import { $, showLines } from './dom.js';
import { client, SOLO_KEY, careerPod } from './state.js';
import { showWorld, buildViews, setFollowed } from './raceView.js';
import {
  nextCupPod, settleAbandoned, settleSeasonRace, scoreSeason, tableRows, eventLines, seasonTitles, showCupRepairs,
  leagueRivals,
} from './careerRace.js';

/**
 * R, or Enter on the results of a practice race: the race again. A career pod comes to the grid as the last
 * race left it. With parts missing, or a spare fitted that puts it over the league's limit, it can't, so that
 * goes to the hangar instead.
 */
export function raceAgain() {
  settleAbandoned();
  if (client.lesson === 'flight') { startLesson(); return; }
  if (client.challenge) { goHangar(); return; }    // another try is another fee
  const c = loadCareer();
  if (client.myPod.garage && !(client.test ? canRace(c) : cupPod(c, { entry: leagueEntry(c.season) }) === 'garage')) { goHangar(); return; }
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

export function startRace() {
  client.screen = 'race';
  $('title-screen').classList.remove('show');
  $('standings-screen').classList.remove('show');
  $('results-prompt').textContent = client.lesson ? 'Enter: on to your hangar   R: race again' : client.challenge ? 'Enter: back to the hangar' : client.tournament ? 'Press Enter for the standings' : careerPod() ? 'Enter: back to the hangar   R: again' : 'Press Enter or R to race again';
  $('mode-keys').innerHTML = client.tournament || client.challenge ? 'Pause [P] &nbsp;Mute [N] &nbsp;Music [B]' : 'Pause [P] &nbsp;Mute [N] &nbsp;Music [B] &nbsp;Restart [R]';
  $('pause-quit').textContent = client.lesson === 'flight' ? 'Q: leave the lesson   R: start it again' : client.challenge ? 'Q: give up, back to the hangar' : client.season ? 'Q: retire from this race, back to the hangar' : client.tournament ? `Q: quit the ${client.tournament.name}` : careerPod() ? 'Q: back to the hangar' : 'Q: main menu';
  restart();
}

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
export function scoreTournamentRace() {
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

/** lines: what a season event brought you, once it is over. */
function showStandings(view, lines = []) {
  client.screen = 'standings';
  $('standings-title').textContent = view.name;
  $('standings-summary').textContent = standingsSummary(view);
  $('standings-table').innerHTML = standingsTableHtml(view, SOLO_KEY, seasonTitles());
  $('standings-prompt').textContent = view.over ? `Enter: back to the ${careerPod() ? 'hangar' : 'title screen'}` : `Enter: race ${view.round + 1} of ${view.tracks.length}, ${view.tracks[view.round].name}${client.season ? '   Esc: hangar' : ''}`;
  showLines($('standings-pay'), lines);
  if (!view.over) showCupRepairs();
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
  for (const id of ['standings-screen', 'pause-screen', 'results-screen']) $(id).classList.remove('show');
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

/** Out of the hangar onto the grid, in your own pod or the loaner. A test run away from home pays for the visit; running it again there is free. */
export function raceFromHangar({ track: id, pod }, test = false) {
  takePressed();                                   // the Enter that pressed Go
  if (test) {
    const c = loadCareer();
    if (!payVisit(c, id)) return;
    saveCareer(c);
  }
  client.careerPod = pod;
  client.test = test;
  leaveHangar();
  client.drivers = test ? null : leagueRivals(id);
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
