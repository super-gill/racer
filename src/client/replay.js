/**
 * Replays: every solo race is kept on tape as it is flown (shared/replayTape.js), and can be watched from the
 * results screen, from trackside cameras or any of the race's own views, at any speed.
 *
 * While one plays, stand-ins take the places of the real pods, and the race's clock and phase are the tape's. So the
 * race display, the effects and the pod models work as they always do, and the race itself waits untouched: the rest
 * of the field may still be flying, and a cup is scored from it afterwards.
 */
import { FIXED_DT, SPEED_DISPLAY } from '../shared/config.js';
import { Pod } from '../shared/pod.js';
import { race, pods, simStep, standings } from '../shared/race.js';
import { makeRoom } from './podRig.js';
import { simEvents } from '../shared/events.js';
import { ReplayTape, ROW_DT } from '../shared/replayTape.js';
import { isSprint } from '../shared/tracks.js';
import { trackInfo, raceLaps } from '../shared/track.js';
import { clamp, formatTime } from '../shared/utils.js';
import { camera, standBack } from './scene.js';
import { particles, clearGroundMarks, COLORS } from './effects.js';
import { grit } from './grit.js';
import { keepScars, scarsAt } from './scars.js';
import { updateHazardView } from './hazardView.js';
import { audio } from './audio.js';
import { newWindow } from './windowCracks.js';
import { CHASE_VIEWS, chaseViewName, view, snapCamera, updateCamera, useLens } from './camera.js';
import { turnLens, moveLens, resetLens, lensAngle, lensName } from './replayLens.js';
import { watchFromTrackside, watchFromGround, leaveTrackside } from './tracksideCamera.js';
import { setFollowed } from './raceView.js';
import { handleEvents } from './raceEvents.js';
import { pressKey } from './input.js';
import { $, ordinal } from './dom.js';
import { client } from './state.js';

const SPEEDS = [0.1, 0.25, 0.5, 1, 2, 4];
const SKIP = 5;                    // seconds
const RUN_UP = 2.5;                // seconds played unseen before the moment jumped to, so smoke and swinging parts are as they were
const HAZE_FROM = 260;              // units: a camera further off than this looks through clear air for the rest of the way
const STEP = 1 / 30;               // the models are moved at least this often, whatever the speed
const AFTER_YOU = 60;              // seconds the tape goes on for after your own race is over, while others are still flying

/** What C goes through: the trackside cameras, one on the ground, the race's own views, and straight down. @type {any[]} */
const CAMERAS = [
  { name: 'Trackside', still: watchFromTrackside },
  { name: 'Ground', still: watchFromGround },
  ...CHASE_VIEWS.map((v, i) => ({ name: chaseViewName(v), mode: 'chase', chaseView: i })),
  { name: 'From above', mode: 'north' },
];

/* ---------- Recording ---------- */

const tape = new ReplayTape();
let after = 0;                     // seconds since your race was over

/** A new race: a new tape. */
export function startTape() { tape.clear(); after = 0; }

/** One step of a solo race, onto the tape. */
export function stepAndRecord(inputs) {
  const before = simEvents.length;
  simStep(FIXED_DT, inputs);
  if (client.lesson === 'flight' || race.session === 'qualifying') return;        // no results, so nowhere to watch it from
  if (!client.localPod.active) after += FIXED_DT;
  if (after < AFTER_YOU) tape.record(race, pods, simEvents.slice(before));
}

/* ---------- Watching ---------- */

let on = null;                     // the replay being watched, see startReplay

/** From the results: the race just flown, from the start. */
export function startReplay() {
  if (on || client.mode !== 'solo' || !tape.length) return;
  const cast = pods.map((pod) => Object.assign(new Pod({ ...pod, ai: { ...pod.ai } }), { title: pod.title }));
  on = {
    time: 0, row: 0, speed: SPEEDS.indexOf(1), playing: true, camera: 0, cut: true, jump: 0,
    byId: new Map(cast.map((pod) => [pod.id, pod])),
    spare: new Pod({ ...pods[0], ai: { ...pods[0].ai } }),        // for looking ahead on the tape
    scars: keepScars(),                 // the race's own, to fill in what comes before a moment jumped to
    live: { pods: [...pods], race: { ...race }, view: { ...view } },
  };
  putOnTrack(cast);
  resetLens();
  useLens(lensAngle);
  client.replay = { leave: leaveReplay, get time() { return on.time; }, length: tape.length };
  $('results-screen').classList.remove('show');
  $('replay-seek').max = tape.length;
  document.body.classList.add('replaying');
  setFollowed(on.byId.get(client.localPod.id));
}

/** Back to the results, with the race as it was. */
function leaveReplay() {
  const { live, scars } = on;
  useCamera(null);
  useLens(null);
  standBack(0);
  particles.setView(null, 0);
  Object.assign(view, live.view);
  on = null;
  client.replay = null;
  Object.assign(race, live.race);
  putOnTrack(live.pods);
  clearAir();
  scarsAt(scars, Infinity);
  lieWrecks(tape.rows);
  setFollowed(client.localPod);
  document.body.classList.remove('replaying', 'replay-clean');
  $('results-screen').classList.add('show');
}

/** Puts these pods in the race, and the models on them. */
function putOnTrack(cast) {
  pods.splice(0, pods.length, ...cast);
  for (const pod of cast) client.views.get(pod.id).pod = pod;
}

function clearAir() {
  particles.clear();
  grit.clear();
  clearGroundMarks();
  newWindow();
  for (const v of client.views.values()) v.resetPieces();
}

/** Pods already wrecked by this row of the tape are in pieces on the ground. */
function lieWrecks(row) {
  for (const v of client.views.values()) if (v.pod.state === 'crashed') v.lieWrecked(tape.lastCrash(v.pod.id, row));
}

/** Moves the race and the models on, in steps small enough for the models. */
function advance(seconds) {
  const to = Math.min(tape.length, on.time + seconds);
  while (on.time < to - 1e-9) {
    const dt = Math.min(STEP, to - on.time);
    on.time += dt;
    tape.show(on.time, race, pods);
    const row = tape.rowAt(on.time);
    simEvents.push(...tape.eventsBetween(on.row, row, on.byId));
    on.row = row;
    handleEvents();
    makeRoom(client.views.values());
    for (const v of client.views.values()) v.update(dt, on.time);
    particles.update(dt);
    grit.update(dt);
  }
}

/** Any other moment: from a little before it, unheard. */
function jumpTo(time) {
  time = clamp(time, 0, tape.length);
  on.time = Math.max(0, time - RUN_UP);
  on.row = tape.rowAt(on.time);
  tape.show(on.time, race, pods);
  clearAir();
  scarsAt(on.scars, race.time);
  lieWrecks(on.row);
  const { muted } = audio;
  audio.muted = true;
  advance(time - on.time);
  audio.muted = muted;
  on.cut = true;
}

/** One of CAMERAS, or null as the replay ends. */
function useCamera(pick) {
  leaveTrackside();
  if (pick && !pick.still) {
    view.cameraMode = pick.mode;
    view.chaseView = pick.chaseView ?? view.chaseView;
  }
  on.cut = true;
}

/** The pod being watched as it will be this many seconds on. Always the same object. */
function later(seconds) {
  tape.showPod(tape.rowAt(on.time) + Math.round(seconds / ROW_DT), pods.indexOf(client.followed), on.spare);
  return on.spare;
}

/** The lens is the seat's own there. */
const inCockpit = () => document.body.classList.contains('in-cockpit');

/** Every frame while watching, in place of the race. */
export function playReplay(dt) {
  if (on.jump != null) { jumpTo(on.jump); on.jump = null; }
  const seconds = on.playing ? dt * SPEEDS[on.speed] : 0;
  advance(seconds);
  if (on.time >= tape.length) on.playing = false;
  updateHazardView(race.time, seconds, camera, { particles, COLORS });
  const pod = client.followed;
  const { still } = CAMERAS[on.camera];
  moveLens(dt);
  if (still) still(pod, seconds, on.cut, later);
  else {
    if (on.cut) snapCamera();
    updateCamera(dt, client.views.get(pod.id));
    if (!inCockpit()) particles.setView(camera.fov, 0);
  }
  standBack(Math.max(0, Math.hypot(camera.position.x - pod.x, camera.position.y, camera.position.z - pod.y) - HAZE_FROM));
  on.cut = false;
  showBar(pod);
}

/** Is the picture standing still? The engines are silent then. */
export const replayPaused = () => !!on && !on.playing;

/* ---------- The bar and the keys ---------- */

function write(id, text) { const el = $(id); if (el.textContent !== text) el.textContent = text; }

function showBar(pod) {
  const lap = isSprint(trackInfo) ? '' : `   Lap ${clamp(pod.highestLine + 1, 1, raceLaps)}/${raceLaps}`;
  const state = pod.dnf ?? (pod.state === 'crashed' ? 'Wrecked' : null) ?? (pod.finished ? `Finished in ${formatTime(pod.finishTime)}` : `${Math.round(pod.speed * SPEED_DISPLAY)} km/h`);
  write('replay-who', `${pod.name}   ${ordinal(standings().indexOf(pod) + 1)}${lap}   ${state}`);
  write('replay-play', on.playing ? 'Pause' : 'Play');
  write('replay-time', `${formatTime(on.time)} / ${formatTime(tape.length)}`);
  write('replay-speed', `${SPEEDS[on.speed]}x`);
  write('replay-camera', CAMERAS[on.camera].name);
  write('replay-lens', inCockpit() ? 'Cockpit lens' : lensName());
  $('replay-seek').value = on.time;
}

/** Keys pressed while watching (the controller's buttons and the bar's come as keys too). */
export function replayKeys(pressed) {
  if (pressed.has('Escape')) { leaveReplay(); return; }
  if (pressed.has('KeyH')) document.body.classList.toggle('replay-clean');
  if (pressed.has('Space') || pressed.has('KeyP')) {
    if (!on.playing && on.time >= tape.length) on.jump = 0;
    on.playing = !on.playing;
  }
  const skip = (pressed.has('ArrowRight') ? SKIP : 0) - (pressed.has('ArrowLeft') ? SKIP : 0);
  if (skip) on.jump = on.time + skip;
  if (pressed.has('Home')) on.jump = 0;
  on.speed = clamp(on.speed + (pressed.has('ArrowUp') ? 1 : 0) - (pressed.has('ArrowDown') ? 1 : 0), 0, SPEEDS.length - 1);
  if (pressed.has('KeyC') || pressed.has('KeyV')) {
    on.camera = (on.camera + 1) % CAMERAS.length;
    useCamera(CAMERAS[on.camera]);
  }
  const longer = pressed.has('BracketRight'), wider = pressed.has('BracketLeft');
  if ((longer || wider || pressed.has('KeyL')) && !inCockpit()) turnLens(Number(longer) - Number(wider), camera.fov);
  if (pressed.has('Tab')) {
    setFollowed(pods[(pods.indexOf(client.followed) + 1) % pods.length]);
    on.cut = true;
  }
}

$('results-replay').addEventListener('click', () => pressKey('KeyI'));
for (const button of /** @type {any} */ (document.querySelectorAll('#replay-bar button'))) {
  button.tabIndex = -1;
  // Not taking the keyboard, or Space would press the button again as well as play and pause.
  button.addEventListener('mousedown', (e) => e.preventDefault());
  button.addEventListener('click', () => pressKey(button.dataset.key));
}
$('replay-seek').addEventListener('input', (e) => { if (on) on.jump = Number(e.target.value); });
$('replay-seek').addEventListener('change', (e) => e.target.blur());
