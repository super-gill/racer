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
import { YOU, eventPay, lineUp, pointsText } from '../shared/season.js';
import { nextEvent } from '../shared/calendar.js';
import { LEGENDS } from '../shared/legends.js';
import { legendDriver } from '../shared/racers.js';
import { showPage, setMenuTrack } from './menu.js';
import { enterHangar, leaveHangar } from './hangar.js';
import { wantTour } from './hangarTour.js';
import { beginFlight, putLessonAway } from './flightLesson.js';
import { startTape } from './replay.js';
import { $, focused, showLines } from './dom.js';
import { showSettings } from './settingsPanel.js';
import { loadUp, renderLoad } from './raceLoad.js';
import { client, SOLO_KEY, careerPod } from './state.js';
import { celebrate } from './celebration.js';
import { planDay, gridToday, arrive, backAtTheTent, endQualifying, settleQualifying, inQualifying, leaveDay } from './raceDay.js';
import { raceOccasion, seriesOccasion, prizeOccasion, seasonOccasion, movesOccasion } from '../shared/occasions.js';
import { garageSpec } from '../shared/garage.js';
import { showWorld, buildViews, setFollowed } from './raceView.js';
import {
  nextCupPod, settleAbandoned, settleSeasonRace, scoreSeason, tableRows, eventLines, seasonTitles,
  eventDrivers, podiumOrder,
} from './careerRace.js';

/**
 * R, or Enter on the results of a practice race: the race again, or another test run. The career's other races are on
 * the season's calendar, once each.
 */
export function raceAgain() {
  if (inQualifying()) { finishQualifying(); return; }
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
  resetSystems(client.localPod.setup.map);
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
  $('mode-keys').innerHTML = client.tournament || client.challenge ? 'Pause [P] &nbsp;Mute [N] &nbsp;Music [B]' : 'Pause [P] &nbsp;Mute [N] &nbsp;Music [B] &nbsp;Restart [R]';
  namePauseButtons();
  restart();
  if (!ask) { beginRace(); return; }
  client.screen = 'ready';
  $('ready-kind').textContent = client.challenge ? 'A race for a legendary frame' : client.tournament ? `${client.tournament.name}${client.season ? `. ${pointsText(nextEvent(loadCareer().season))}` : ''}` : client.test ? 'Test run' : 'Practice';
  $('ready-track').textContent = trackInfo.name;
  showKeys($('ready-keys'), 'Enter: pick   Left / Right: change   Esc: back');
  // Nothing has been raced yet, so leaving costs only what was paid to get here.
  $('ready-leave').textContent = client.challenge ? 'Give up the challenge (the fee is spent)' : careerPod() ? 'Back to the hangar' : 'Main menu';
  $('ready-screen').classList.add('show');
  renderLoad();
  showSettings('ready-slot', { race: true });
  $('ready-screen').querySelector('.card').scrollTop = 0;
  $('ready-go').focus();
}

/** What the pause screen offers besides the settings. */
function namePauseButtons() {
  $('pause-leave').textContent = client.lesson === 'flight' ? 'Leave the lesson' : client.challenge ? 'Give up, back to the hangar' : inQualifying() ? 'Leave, and race later' : client.season ? 'Retire from this race' : client.tournament ? `Quit the ${client.tournament.name}` : careerPod() ? 'Back to the hangar' : 'Main menu';
  $('pause-restart').hidden = (!!client.tournament || !!client.challenge) && !inQualifying();      // there the result stands
  $('pause-restart').textContent = inQualifying() ? 'End qualifying now' : 'Start again';
}

/** Off the setup page: to the track on a race day, otherwise straight onto the grid. */
export function beginRace() {
  $('ready-screen').classList.remove('show');
  if (client.day) arrive({ qualify: startQualifying, grid: formGrid, race: takeTheStart }); else takeTheStart();
}

/** Alone on the track, for the times that set the grid. */
function startQualifying() {
  client.qualifying = true;
  rebuildSoloRace();
  restart();
  takeTheStart();
}

/** The whole field again, each where they start. */
function formGrid() {
  client.qualifying = false;
  rebuildSoloRace();
  restart();
}

/** Enough of qualifying, or it is over. */
function finishQualifying() {
  putResultsAway();
  endQualifying();
}

/** On the track, with the race display. */
function takeTheStart() {
  focused()?.blur();
  client.screen = 'race';
  namePauseButtons();
  snapCamera();
}

/** What the results say comes next. It goes by how you did, so it is written as they come up. */
function resultsPrompt() {
  const { lesson, challenge, tournament } = client, again = '   R: race again', free = !careerPod() && !challenge && !tournament;
  const next = lesson ? 'on to your hangar' : challenge || openRace() ? 'back to the hangar' : tournament ? 'the standings' : careerPod() ? 'back to the hangar' : 'race again';
  if (seriesEnds()) return 'Enter: the podium';
  if (raceToShow()) return `Enter: the podium   Esc: ${free ? 'main menu' : next}`;
  if (free && !lesson) return 'Enter: race again   Esc: main menu';
  return `Enter: ${next}${challenge || tournament ? '' : again}`;
}

/** The race is over for you: the results, on a race day by way of your tent. After qualifying, the grid. */
export function showResults() {
  if (inQualifying()) finishQualifying(); else if (client.day) backAtTheTent(putResultsUp); else putResultsUp();
}

function putResultsUp() {
  showKeys($('results-prompt'), resultsPrompt());
  $('results-screen').classList.add('show');
}

/* ---------- The podium ---------- */

/** The last race of a series: the podium after it is for the whole of it. */
const seriesEnds = () => client.tournament?.tracks.length > 1 && client.tournament.round === client.tournament.tracks.length - 1;
/** This race's podium, if you are on it. Nobody can pass you once you are over the line, so it holds before the rest are home, but for who else is there. */
const raceToShow = () => (client.test || seriesEnds() ? null : client.challenge ? wonChallenge() : lostDuel() ? null : raceOccasion(podiumOrder(standings()), trackInfo.name));
/** Second of two isn't a podium. */
const lostDuel = () => client.season && pods.length === 2 && standings()[0] !== client.localPod;
const wonChallenge = () => {
  const guest = pods.find((pod) => pod.ai.guest);
  return client.localPod.finished && standings()[0] === client.localPod ? prizeOccasion(LEGENDS[client.challenge].name, guest.ai.id) : null;
};
/** The machines of this race, by whose they are. */
const machineOf = () => {
  const specs = new Map(podiumOrder(standings()).map(({ key, spec }) => [key, spec]));
  return (key) => specs.get(key);
};

/** Enter on the results of a single race: past the podium, if you are on it, to wherever that goes. */
export function leaveResults(then) {
  if (!raceToShow()) { then(); return; }
  finishField(FINISH_FIELD_LIMIT);                 // to see who else is
  drainEvents();
  const show = raceToShow(), spec = machineOf();
  putResultsAway();
  celebrate([show], spec, () => { client.screen = 'race'; then(); });     // still in the race, if it is to be flown again
}

function putResultsAway() {
  $('results-screen').classList.remove('show');
  client.resultsTimer = 0;
}

/** What is shown when a season ends: the league's ups and downs, then what it brought you. season: season.js endSeason, or null if it isn't over. */
const seasonShows = (season) => (season ? [movesOccasion(loadCareer().season), seasonOccasion(season)] : []);
/** The machines for them: yours as it stands in the garage, a rival's as they line up in the league they go to. */
const seasonSpec = (key) => { const c = loadCareer(); return key === YOU ? garageSpec(c) : lineUp(c.season, key).spec; };

/** From the hangar: a season ended there, with its last event skipped or given up. */
export function celebrateSeason(season) {
  if (!season) return;
  leaveHangar();
  celebrate(seasonShows(season), seasonSpec, () => { client.screen = 'hangar'; enterHangar('board'); });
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

/** The career's next season event, or the one under way, from the calendar. */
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
  client.qualifying = false;
  loadTrack(nextTrack(client.tournament));
  rebuildSoloRace();
  if (client.season) client.day = planDay();
  startRace();
}

/**
 * After the results: race the rest of the field to the line, score it and show the standings.
 * Nothing more happens in this race, so the field doesn't need drawing on the way.
 * podium: false goes past the podium of a single race. The end of a championship or a season always has its own.
 */
export function scoreTournamentRace({ podium = true } = {}) {
  if (client.scored) { leaveRace(); return; }      // it was settled when the page was put away
  finishField(FINISH_FIELD_LIMIT);
  drainEvents();
  const race = podium ? raceToShow() : null, last = seriesEnds(), spec = machineOf();
  let done = null;
  if (client.season) done = scoreSeason(standings());
  else scoreRace(client.tournament, tableRows(standings()));
  const view = standingsView(client.tournament), then = openRace() ? leaveRace : () => showStandings(view, done ? eventLines(done) : []);
  putResultsAway();
  celebrate([race, last ? seriesOccasion(view, SOLO_KEY) : null, ...seasonShows(done?.season)], (key) => spec(key) ?? seasonSpec(key), then);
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

/** Puts away a solo race or tournament, finished or quit. Returns the season that quitting it ended, if it did. */
function closeRace() {
  settleQualifying();
  settleAbandoned();
  const ended = settleSeasonRace()?.season;
  leaveDay();
  client.qualifying = false;
  putLessonAway();
  client.lesson = null;
  client.tournament = null;
  client.season = false;
  client.challenge = null;
  client.test = false;
  client.paused = false;
  client.resultsTimer = 0;
  for (const id of ['standings-screen', 'ready-screen', 'pause-screen', 'results-screen']) $(id).classList.remove('show');
  return ended;
}

/** After a solo race, finished or quit: a career goes back to its hangar, practice to the main menu. */
export function leaveRace() { if (careerPod()) goHangar(); else backToMenu(); }

/** To the hangar, from the main menu or a career race. */
export function goHangar() {
  const from = client.season ? 'board' : client.challenge ? 'pods' : null;   // back to where the race was picked
  const ended = closeRace();
  client.screen = 'hangar';
  $('title-screen').classList.remove('show');
  enterHangar(from);
  celebrateSeason(ended);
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
  [client.localPod] = setupRace([{ name: 'You', key: SOLO_KEY, spec: client.myPod.spec, crew: careerPod() ? loadCareer().crew : undefined }], trackInfo.id, savedDifficulty(),
    { alone: client.test || client.qualifying || client.lesson === 'flight', drivers: client.drivers ?? undefined, grid: client.season ? gridToday() : null, qualifying: client.qualifying });
  client.localPod.training = client.lesson === 'flight';
  loadUp();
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
