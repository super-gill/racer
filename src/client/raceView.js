/**
 * The race as drawn: the scenery, a model for each pod, and which pod the camera and race display follow.
 */
import { pods } from '../shared/race.js';
import { trackInfo } from '../shared/track.js';
import { renderer, camera, ensureWorld } from './scene.js';
import { particles, clearGroundMarks, COLORS } from './effects.js';
import { grit } from './grit.js';
import { PodView } from './podView.js';
import { followPod, snapCamera } from './camera.js';
import { hudFollow } from './hud.js';
import { client } from './state.js';
import { onQuality, pixelRatio } from './quality.js';

/** Builds the scenery for the loaded track, if it changed, with that track's dust colour. */
export function showWorld() {
  if (!ensureWorld()) return;
  COLORS.dust.splice(0, 3, ...trackInfo.look.dust);
  clearGroundMarks();
}

/** Replaces the pod models with ones for the current field. */
export function buildViews() {
  for (const v of client.views.values()) v.dispose();
  client.views.clear();
  grit.clear();
  for (const pod of pods) client.views.set(pod.id, new PodView(pod));
}

export function setFollowed(pod, snap = true) {
  if (client.followed === pod) return;
  client.followed = pod;
  followPod(pod);
  hudFollow(pod);
  if (snap) snapCamera();
}

export function onResize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(pixelRatio());            // it changes when the window moves to another screen, or the page is zoomed
  renderer.setSize(innerWidth, innerHeight);
  particles.resize();
}
onQuality(() => particles.resize());
