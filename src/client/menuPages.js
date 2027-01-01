/**
 * Fills in and answers the main menu (menu.js moves between its pages): practice setup, settings,
 * and starting the career again.
 */
import { MULTIPLAYER } from '../shared/config.js';
import { trackInfo } from '../shared/track.js';
import { toast } from './hud.js';
import { music } from './music.js';
import { takePressed, setControlMode } from './input.js';
import { padConnected } from './gamepad.js';
import { setPaused } from './controls.js';
import { initLoad } from './raceLoad.js';
import { initSettings, showSettings, refreshSettings } from './settingsPanel.js';
import { choosePod, fillPodSelect, savedDifficulty, saveDifficulty } from './lobby.js';
import { loadCareer, resetCareer } from './careerStore.js';
import { spareItems, STARTING_CREDITS } from '../shared/garage.js';
import { standingOf, wonTitles } from '../shared/season.js';
import { initMenu, showPage, setMenuTrack, setMenuDifficulty, setupMode, setupCup } from './menu.js';
import { resetHangar } from './hangar.js';
import { $, ordinal, showLines } from './dom.js';
import { desktop, nothingKept } from './storage.js';
import { copyDetails, details, openForm } from './feedback.js';
import { client } from './state.js';
import { startRace, beginRace, raceAgain, leaveRace, startTournament, goHangar, rebuildSoloRace, setSoloPod, setSoloTrack, startLesson, startLessonRace, finishLesson } from './soloRace.js';
import { hadLesson, markLesson, isNewPilot } from './lessons.js';
import { startLan } from './lanPlay.js';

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
  initSettings();
  initLoad();
  $('ready-go').addEventListener('click', () => { takePressed(); beginRace(); });
  $('ready-leave').addEventListener('click', () => { takePressed(); leaveRace(); });
  $('pause-go').addEventListener('click', () => { takePressed(); setPaused(false); });
  $('pause-restart').addEventListener('click', () => { takePressed(); setPaused(false); raceAgain(); });
  $('pause-leave').addEventListener('click', () => { takePressed(); leaveRace(); });
  $('pause-feedback').addEventListener('click', () => openForm());
  showTitleNotes();
  initMenu({
    trackPicked: (id) => setSoloTrack(id),
    difficultyPicked: (d) => { saveDifficulty(d); setMenuDifficulty(savedDifficulty()); rebuildSoloRace(); },
    pageShown: (name) => {
      if (name === 'home') { showCareerButton(); showLessonButton(); }
      else if (name === 'lesson') showLessonPad();
      else if (name === 'setup') setupPod();
      else if (name === 'settings') showSettings('settings-slot');
      else if (name === 'reset') showResetNote();
      else if (name === 'feedback') $('feedback-details').textContent = details();
    },
    action: (name) => {
      takePressed();   // Enter clicked the button: don't let it count again on the next screen (ready up in the lobby)
      if (name === 'lan') startLan();
      else if (name === 'quit') desktop.quit();
      else if (name === 'transfer') desktop.transfer().then((text) => toast(text));
      else if (name === 'hangar') goHangar();
      else if (name === 'feedback-form') openForm();
      else if (name === 'feedback-copy') copyDetails().then((ok) => toast(ok ? 'Copied' : 'Your browser won\'t copy it: select the text and copy it yourself'));
      else if (name === 'reset-career') startCareerAgain();
      else if (name === 'lesson-skip') { markLesson('flight'); showPage('home'); }
      else if (name === 'tour') finishLesson();
      else if (name.startsWith('lesson-')) { setControlMode(name.slice('lesson-'.length)); startLesson(); }
      else if (name === 'start' && setupMode() === 'cup') startTournament(setupCup());
      else if (name === 'start') startRace();
    },
  });
}

/** Shows the music volume in a toast (and in the settings, if they are up). */
export function showMusicVolume() {
  refreshSettings();
  toast(music.label());
}

/** Under the title: what this browser or device will make a trouble of, before anyone finds out the hard way. */
function showTitleNotes() {
  const notes = [];
  if (matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches) notes.push('You need a keyboard or a controller to fly, so this won\'t work on touch alone. Best on a computer.');
  if (nothingKept()) notes.push('Your browser isn\'t letting the game save. You can play, but your career goes when you close the page. Allow cookies and site data for this page, or leave the private window.');
  showLines($('title-notes'), notes);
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
  const lose = [`your ${c.credits} cr`, `your frame${spares ? ` and ${spares} spare part${spares === 1 ? '' : 's'}` : ''}`,
    `your place in the ranking (${ordinal(standingOf(c.season).rank)})`, ...(titles ? [`${titles} title${titles === 1 ? '' : 's'}`] : []),
    'your open tracks, results and test times'];
  $('reset-note').textContent = `You lose ${lose.slice(0, -1).join(', ')}, and ${lose.at(-1)}. You start again with ${STARTING_CREDITS} cr and a worn frame, in 60th. `
    + 'Settings and free builds stay as they are.';
}

/** Wipes the career and opens the hangar on the new one. */
function startCareerAgain() {
  if (!resetCareer()) { toast("Couldn't save: nothing was changed"); return; }
  resetHangar();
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
