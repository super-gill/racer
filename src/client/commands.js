/**
 * What each key does on each screen, once per press. Keys held to drive are in input.js.
 */
import { isOver } from '../shared/tournament.js';
import { toggleCameraMode, cycleChaseView } from './camera.js';
import { toast, cycleHudSize } from './hud.js';
import { audio } from './audio.js';
import { alarms } from './alarms.js';
import { music } from './music.js';
import { takePressed, setControlMode } from './input.js';
import { toggleReady } from './lobby.js';
import { menuKeys, menuPage } from './menu.js';
import { hangarKeys } from './hangar.js';
import { $ } from './dom.js';
import { CONTROL_MODES, client, careerPod, usesMouse } from './state.js';
import { padConnected } from './gamepad.js';
import { podiumKeys } from './celebration.js';
import { dayKeys } from './dayScenes.js';
import { skipFinish, inQualifying } from './raceDay.js';
import { raceAgain, leaveResults, beginRace, startTournamentRace, scoreTournamentRace, leaveRace, goHangar, startLessonRace, finishLesson } from './soloRace.js';
import { startReplay, replayKeys } from './replay.js';
import { lessonAsking } from './flightLesson.js';
import { systemsKeys, controlName, setPaused, escFreedMouse } from './controls.js';
import { showMusicVolume, cyclePod } from './menuPages.js';
import { refreshSettings, closeMore } from './settingsPanel.js';
import { rowKeys } from './panelNav.js';

/** When the results came up. Circle is a driving button on some layouts, so for a moment it can't put them away by accident. */
let resultsAt = 0;
const RESULTS_HOLD = 1000;

export function handleCommands() {
  const pressed = takePressed();
  if (!$('results-screen').classList.contains('show')) resultsAt = 0; else resultsAt ||= performance.now();
  // Sound keys work everywhere, menus included.
  if (pressed.has('KeyN')) { audio.muted = music.muted = !audio.muted; toast(audio.muted ? 'Sound off' : 'Sound on'); }
  if (pressed.has('KeyB')) { music.cycleVolume(); showMusicVolume(); }
  if (pressed.has('KeyL')) { toast(alarms.cycleVolume()); refreshSettings(); }
  if (client.replay) { replayKeys(pressed); return; }
  if (client.screen === 'title') {
    const rest = menuKeys(pressed);
    if (menuPage() === 'setup' && rest.has('ArrowLeft')) cyclePod(-1);
    else if (menuPage() === 'setup' && rest.has('ArrowRight')) cyclePod(1);
    return;
  }
  if (client.screen === 'hangar') { hangarKeys(pressed); return; }
  if (client.screen === 'podium') { podiumKeys(pressed); return; }
  if (client.screen === 'day') { dayKeys(pressed); return; }
  if (client.screen === 'ready') {
    // Enter is the browser's own: it presses the button the keyboard is on, which is Start until you move.
    if (pressed.has('Escape') || pressed.has('Backspace')) { if (!closeMore()) leaveRace(); }
    else if (pressed.has('KeyP')) beginRace();
    else rowKeys($('ready-screen'), pressed);
    return;
  }
  if (client.screen === 'lobby') {
    if (pressed.has('Enter')) toggleReady();
    return;
  }
  if (client.screen === 'standings') {
    if (pressed.has('Escape') && (client.season || isOver(client.tournament))) { leaveRace(); return; }
    // Between a championship's races you go by the road garage. A practice cup goes straight on.
    if (pressed.has('Enter')) { if (isOver(client.tournament) || client.season) leaveRace(); else startTournamentRace(); }
    return;
  }
  if (lessonAsking()) {
    if (pressed.has('Enter')) startLessonRace();
    else if (pressed.has('Escape') && !escFreedMouse()) finishLesson();
    return;
  }
  // Esc or Circle on the results goes back to where the race was picked. In a cup or a season they are counted first, as with Enter.
  if (client.mode === 'solo' && pressed.has('Escape') && resultsAt) {
    if (escFreedMouse() || performance.now() - resultsAt < RESULTS_HOLD) return;
    // It also goes past the podium of a single race, but not of a championship.
    if (client.tournament) scoreTournamentRace({ podium: false }); else if (client.lesson) finishLesson(); else leaveRace();
    return;
  }
  if (skipFinish(pressed)) return;
  if (client.paused && pressed.has('Escape') && closeMore()) return;
  if (pressed.has('KeyI') && $('results-screen').classList.contains('show')) { startReplay(); return; }
  if (client.mode === 'solo' && client.tournament) {
    // No restarts in a tournament: the result stands. Quit from the pause screen instead.
    if (pressed.has('Enter') && $('results-screen').classList.contains('show')) { scoreTournamentRace(); return; }
    if (pressed.has('KeyR') && client.paused && inQualifying()) { setPaused(false); raceAgain(); return; }
    if (pressed.has('KeyR')) toast(client.season ? 'No restarts in a career race' : 'No restarts in a tournament');
    if (client.paused && pressed.has('KeyQ')) { leaveRace(); return; }
    if (pressed.has('KeyP') || (pressed.has('Escape') && !escFreedMouse())) setPaused(!client.paused);
  } else if (client.mode === 'solo') {
    if (pressed.has('Enter') && $('results-screen').classList.contains('show')) { leaveResults(client.lesson ? finishLesson : careerPod() ? goHangar : raceAgain); return; }
    if (client.paused && pressed.has('KeyQ')) { leaveRace(); return; }
    if (pressed.has('KeyR') && !(client.challenge && !client.paid)) { setPaused(false); raceAgain(); return; }
    if (pressed.has('KeyP') || (pressed.has('Escape') && !escFreedMouse())) setPaused(!client.paused);
  } else if (pressed.has('KeyR') || pressed.has('KeyP') || (pressed.has('Escape') && !escFreedMouse())) {
    toast('No pausing or restarting in a LAN race');
  }
  if (client.paused) rowKeys($('pause-screen'), pressed);
  else systemsKeys(pressed);
  // Solo, M pauses with the control schemes to pick from. A LAN race can't, so there it goes through them.
  if (pressed.has('KeyM') && client.mode === 'solo') setPaused(!client.paused, 'control');
  else if (pressed.has('KeyM')) {
    const modes = CONTROL_MODES.filter((m) => m !== 'pad' || padConnected());   // no controller, nothing to pick
    setControlMode(modes[(modes.indexOf(client.controlMode) + 1) % modes.length]);
    toast(`Controls: ${controlName()}${usesMouse(client.controlMode) ? ' (click to capture the mouse, Esc frees it)' : ''}`);
  }
  if (pressed.has('KeyC')) toast(`Camera: ${toggleCameraMode()}`);
  if (pressed.has('KeyV')) toast(`Camera: ${cycleChaseView()}`);
  if (pressed.has('KeyU')) toast(`HUD size: ${cycleHudSize()}`);
  if (client.paused && pressed.size) refreshSettings();
  if (pressed.has('KeyT')) $('tuning').classList.toggle('show');
  if (pressed.has('KeyH')) $('help-screen').classList.toggle('show');
  if (pressed.has('Backspace')) client.recoverRequested = true;
}
