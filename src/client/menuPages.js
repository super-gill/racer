/**
 * Fills in and answers the main menu (menu.js moves between its pages): practice setup, settings,
 * and starting the career again.
 */
import { MULTIPLAYER } from '../shared/config.js';
import { trackInfo } from '../shared/track.js';
import { setCameraView, view, CHASE_VIEWS } from './camera.js';
import { toast, HUD_SIZES, hudSizeIndex, setHudSize } from './hud.js';
import { alarms, ALARM_VOLUMES } from './alarms.js';
import { music, VOLUME_STEPS } from './music.js';
import { takePressed } from './input.js';
import { padConnected, PAD_LAYOUTS, PAD_LAYOUT_NAMES, PAD_LAYOUT_NOTES, padLayout, setPadLayout, ventsChoice, setVents } from './gamepad.js';
import { STEER_RATES, steerRate, steerRateName, setSteerRate } from './steerRate.js';
import { choosePod, fillPodSelect, savedDifficulty, saveDifficulty } from './lobby.js';
import { loadCareer, resetCareer } from './careerStore.js';
import { spareItems, STARTING_CREDITS } from '../shared/garage.js';
import { standingOf, wonTitles } from '../shared/season.js';
import { initMenu, menuPage, showPage, setMenuTrack, setMenuDifficulty, setupMode, setupCup } from './menu.js';
import { resetRaceBoard } from './hangar.js';
import { $, focused, ordinal } from './dom.js';
import { desktop } from './storage.js';
import { CONTROL_MODE_NAMES, client } from './state.js';
import { startRace, startTournament, goHangar, rebuildSoloRace, setSoloPod, setSoloTrack, startLesson, startLessonRace, finishLesson } from './soloRace.js';
import { setOwnTuning } from './tuningPanel.js';
import { tuning } from '../shared/tuning.js';
import { hadLesson, markLesson, isNewPilot } from './lessons.js';
import { startLan } from './lanPlay.js';
import { CONTROL_MODE_NOTES, setControlMode } from './controls.js';

/** Wires up the main menu. Picking a track or pod there rebuilds the solo race and the world behind it. */
export function initMainMenu() {
  // The desktop app's own buttons.
  $('menu-quit').hidden = $('menu-transfer').hidden = !desktop;
  // The website has no host to run a LAN race (tools/build-site.mjs marks its pages).
  const lan = MULTIPLAYER || new URLSearchParams(location.search).has('lan');
  $('menu-multi').hidden = !lan || document.documentElement.dataset.site === 'solo';
  fillPodSelect($('title-pod'), false);
  $('title-pod').addEventListener('change', () => { setSoloPod($('title-pod').value); $('setup-start').focus(); });
  setMenuTrack(trackInfo.id);
  setMenuDifficulty(savedDifficulty());
  $('lesson-race').addEventListener('click', () => startLessonRace());
  $('lesson-leave').addEventListener('click', () => finishLesson());
  initMenu({
    trackPicked: (id) => setSoloTrack(id),
    difficultyPicked: (d) => { saveDifficulty(d); setMenuDifficulty(savedDifficulty()); rebuildSoloRace(); },
    setting: (name, value) => {
      if (name === 'control') setControlMode(value);
      else if (name === 'pad-layout') setPadLayout(value);
      else if (name === 'pad-vents') setVents(value);
      else if (name === 'steer-circuit') setSteerRate('circuit', Number(value));
      else if (name === 'steer-sprint') setSteerRate('sprint', Number(value));
      else if (name === 'camera') setCameraView(value);
      else if (name === 'head') setOwnTuning('headMovement', Number(value));
      else if (name === 'hud') setHudSize(value);
      else if (name === 'music') music.setVolume(Number(value));
      else if (name === 'alarms') alarms.setVolume(value);
      renderSettings();
    },
    pageShown: (name) => {
      if (name === 'home') { showCareerButton(); showLessonButton(); }
      else if (name === 'lesson') showLessonPad();
      else if (name === 'setup') setupPod();
      else if (name === 'settings') renderSettings();
      else if (name === 'reset') showResetNote();
    },
    action: (name) => {
      takePressed();   // Enter clicked the button: don't let it count again on the next screen (ready up in the lobby)
      if (name === 'lan') startLan();
      else if (name === 'quit') desktop.quit();
      else if (name === 'transfer') desktop.transfer().then((text) => toast(text));
      else if (name === 'hangar') goHangar();
      else if (name === 'reset-career') startCareerAgain();
      else if (name === 'lesson-skip') { markLesson('flight'); showPage('home'); }
      else if (name === 'tour') finishLesson();
      else if (name.startsWith('lesson-')) { setControlMode(name.slice('lesson-'.length)); startLesson(); }
      else if (name === 'start' && setupMode() === 'cup') startTournament(setupCup());
      else if (name === 'start') startRace();
    },
  });
}

/** Head movement in the cockpit view. The tuning panel's slider goes in between. @type {[number, string][]} */
const HEAD_MOVEMENT = [[0, 'Off'], [0.5, 'Half'], [1, 'Normal'], [1.5, 'Strong']];

/** A row of setting buttons: [value, label] pairs, the one in use lit. */
const settingRow = (setting, options, current) => options.map(([value, label]) =>
  `<button data-setting="${setting}" data-value="${value}"${String(value) === String(current) ? ' class="on"' : ''}>${label}</button>`).join('');

/** Settings page: control scheme, mouse steering amounts, camera, HUD size, alarm and music volume, each a row of buttons. */
export function renderSettings() {
  const on = focused()?.dataset?.setting;
  $('set-control').innerHTML = settingRow('control', Object.entries(CONTROL_MODE_NAMES), client.controlMode);
  $('set-control-note').textContent = CONTROL_MODE_NOTES[client.controlMode];
  const steerOptions = STEER_RATES.map((r) => [r, steerRateName(r)]);
  $('set-steer').style.display = ['point', 'mouse', 'steady', 'pad'].includes(client.controlMode) ? '' : 'none';
  $('set-pad').style.display = client.controlMode === 'pad' ? '' : 'none';
  $('set-pad-layout').innerHTML = settingRow('pad-layout', PAD_LAYOUTS.map((l) => [l, PAD_LAYOUT_NAMES[l]]), padLayout());
  $('set-pad-vents-row').style.display = padLayout() === 'hands' ? '' : 'none';
  $('set-pad-vents').innerHTML = settingRow('pad-vents', [['hand', 'By hand'], ['auto', 'Automatic']], ventsChoice());
  $('set-pad-note').textContent = PAD_LAYOUT_NOTES[padLayout()];
  $('set-steer-circuit').innerHTML = settingRow('steer-circuit', steerOptions, steerRate('circuit'));
  $('set-steer-sprint').innerHTML = settingRow('steer-sprint', steerOptions, steerRate('sprint'));
  $('set-camera').innerHTML = settingRow('camera',
    [...CHASE_VIEWS.map((v, i) => [i, v.cockpit ? v.name : `Chase ${v.name.toLowerCase()}`]), ['north', 'North-up']],
    view.cameraMode === 'north' ? 'north' : view.chaseView);
  const amount = HEAD_MOVEMENT.reduce((a, b) => (Math.abs(b[0] - tuning.headMovement) < Math.abs(a[0] - tuning.headMovement) ? b : a))[0];
  $('set-head').innerHTML = settingRow('head', HEAD_MOVEMENT, amount);
  $('set-hud').innerHTML = settingRow('hud', HUD_SIZES.map((h, i) => [i, h.name]), hudSizeIndex());
  const volume = VOLUME_STEPS.reduce((a, b) => (Math.abs(b - music.volume) < Math.abs(a - music.volume) ? b : a));
  $('set-alarms').innerHTML = settingRow('alarms', ALARM_VOLUMES.map((a, i) => [i, a.name]), alarms.volumeIndex());
  $('set-music').innerHTML = settingRow('music', VOLUME_STEPS.map((v) => [v, v ? `${Math.round(v * 100)}%` : 'Off']), volume);
  // Rebuilding the buttons drops the keyboard focus: put it back on the row it was on.
  if (on) $('title-screen').querySelector(`[data-setting="${on}"].on`)?.focus();
}

/** Shows the music volume in a toast (and on the Settings page). */
export function showMusicVolume() {
  if (menuPage() === 'settings') renderSettings();
  toast(music.label());
}

/** Home page: the Career button shows your credits. */
function showCareerButton() {
  $('menu-career').firstChild.textContent = `Career · ${loadCareer().credits} cr`;
}

/** Home page: the flying lesson comes first for someone new, and is one of the small buttons after that. */
function showLessonButton() {
  const fresh = !hadLesson('flight') && isNewPilot(loadCareer());
  $('menu-lesson').hidden = $('lesson-skip').hidden = !fresh;
  $('menu-lesson-again').hidden = fresh;
}

/** Lesson page: a browser only shows a page the controller once a button on it is pressed, so say that. Every frame while it is up. */
export function showLessonPad() {
  const on = padConnected(), button = $('lesson-pad');
  if (button.disabled !== on && $('lesson-pad-note').textContent) return;
  button.disabled = !on;
  $('lesson-pad-note').textContent = on ? 'One stick for each engine. Yours is connected' : 'One stick for each engine. Connect it and press any button on it';
}

/** Start career again page: what you would lose, and what stays. */
function showResetNote() {
  const c = loadCareer(), spares = spareItems(c).length, titles = wonTitles(c.season).length;
  const lose = [`your ${c.credits} cr`, `your pod${spares ? ` and ${spares} spare part${spares === 1 ? '' : 's'}` : ''}`,
    `your place in the ranking (${ordinal(standingOf(c.season).rank)})`, ...(titles ? [`${titles} title${titles === 1 ? '' : 's'}`] : []),
    'your open tracks, results and test times'];
  $('reset-note').textContent = `You lose ${lose.slice(0, -1).join(', ')}, and ${lose.at(-1)}. You start again with ${STARTING_CREDITS} cr and a worn pod, in 60th. `
    + 'Settings and free builds stay as they are.';
}

/** Wipes the career and opens the hangar on the new one. */
function startCareerAgain() {
  if (!resetCareer()) { toast("Couldn't save: nothing was changed"); return; }
  resetRaceBoard();
  goHangar();
  toast('A new career. Good luck');
}

/** Setup page: the practice pod picked there, if a career pod (or another) is still loaded. Career pods race from the hangar. */
function setupPod() {
  if (client.myPod.garage || client.myPod.loaner || client.myPod.name !== choosePod($('title-pod').value).name) setSoloPod($('title-pod').value);
}

/** Setup page Left / Right: step through the pods. */
export function cyclePod(step) {
  const select = $('title-pod');
  select.selectedIndex = (select.selectedIndex + step + select.options.length) % select.options.length;
  setSoloPod(select.value);
}
