/**
 * The scenes round a race, filmed at the track itself: getting there, the pits, looking out of your own tent, along the grid,
 * and back at your tent afterwards. A screen of its own, 'day', which one press moves on.
 *
 * This is the projector: it shows one scene at a time and says what goes over it. Which scenes there are, and what comes after
 * each, is raceDay.js. The race itself stands still meanwhile.
 *
 * A scene is { words, side, keys, seconds, film, begin, then, back }.
 *   words    { title, line, note }, along the bottom
 *   side     what the panel at the top right says, as HTML, or nothing
 *   keys     what the buttons do, as for showKeys
 *   seconds  how long it lasts, or nothing: until a button is pressed
 *   film     (k, t, shot): where the camera is, k from 0 to 1 through the scene and t in seconds. It fills in
 *            shot { from, to, fov, near }, and may return words that take the place of the scene's own
 *   then     what comes after it: Enter, a click, or its time is up. back: Esc, the same if left out
 */
import * as THREE from 'three';
import { renderer, scene as world, camera, sun, drawFrom } from './scene.js';
import { particles } from './effects.js';
import { leaveCockpit } from './cockpitView.js';
import { showKeys } from './gamepad.js';
import { pressKey } from './input.js';
import { $, focused } from './dom.js';
import { client } from './state.js';

let on = null, time = 0;
const shot = { from: new THREE.Vector3(), to: new THREE.Vector3(), fov: 45, near: 1 };

/** Shows a scene. */
export function showScene(scene) {
  on = scene;
  time = 0;
  focused()?.blur();
  client.screen = 'day';
  scene.begin?.();
  say(scene.words ?? {});
  const side = $('day-side');
  side.innerHTML = scene.side ?? '';
  side.hidden = !scene.side;
  showKeys($('day-keys'), scene.keys);
  const page = $('day-screen');
  page.className = '';
  void page.offsetWidth;                 // out of the dark again for each one
  page.className = 'show';
}

/** The words over the picture, without the picture: for the finish, which the race goes on under. big: in the middle, a place. */
export function showCaption(words, keys) {
  $('day-side').hidden = true;
  say(words);
  showKeys($('day-keys'), keys);
  $('day-screen').className = 'show finish';
}

function say({ title = '', line = '', note = '' }) {
  for (const [id, text] of [['day-title', title], ['day-line', line], ['day-note', note]]) if ($(id).textContent !== text) $(id).textContent = text;
}

/** Puts the words and the picture away. */
export function closeScene() {
  on = null;
  $('day-screen').className = '';
  drawFrom(null);
  particles.setView(null, 0);
}

function leave(next) {
  if (!next) return;
  closeScene();
  next();
}

export function dayKeys(pressed) {
  if (pressed.has('Escape') || pressed.has('Backspace')) leave(on.back ?? on.then);
  else if (pressed.has('Enter') || pressed.has('Space')) leave(on.then);
}

/** Every frame while one is up, in place of the race. */
export function drawScene(dt) {
  time += dt;
  if (on.seconds && time >= on.seconds) { leave(on.then); if (!on) return; }
  shot.fov = 45;
  shot.near = 1;
  const words = on.film(on.seconds ? Math.min(1, time / on.seconds) : 0, time, shot, dt);
  if (words) say(words);
  leaveCockpit();
  drawFrom(shot.near === 1 ? null : shot.near);
  camera.position.copy(shot.from);
  camera.lookAt(shot.to);
  camera.fov = shot.fov;
  camera.updateProjectionMatrix();
  particles.setView(camera.fov, 0);
  sun.position.set(shot.to.x + 90, 160, shot.to.z + 50);
  sun.target.position.copy(shot.to);
  renderer.render(world, camera);
}

$('day-screen').addEventListener('click', () => pressKey('Enter'));
