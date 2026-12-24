/**
 * The television view of a replay: fixed cameras along the track (shared/trackCameras.js) that turn and zoom to
 * hold a pod in the picture, each handing over to the next as the pod goes by.
 */
import * as THREE from 'three';
import { camera, sun } from './scene.js';
import { particles } from './effects.js';
import { leaveCockpit } from './cockpitView.js';
import { trackInfo } from '../shared/track.js';
import { placeCameras, cameraFor } from '../shared/trackCameras.js';
import { clamp } from '../shared/utils.js';

const FRAME = 11;                  // units: half the height of the picture at the pod, as far as the lens can manage
const FOV_MIN = 9, FOV_MAX = 52;
const TURN = 16;                   // how smartly the camera follows, share a second: a fast pod gets a little ahead of it

let cameras = null, placedFor = null, now = null;
const aim = new THREE.Vector3(), want = new THREE.Vector3();

/** After the pods have moved. dt: seconds of race since the last picture; cut: go straight onto the pod. */
export function watchFromTrackside(pod, dt, cut = false) {
  if (placedFor !== trackInfo) { cameras = placeCameras(); placedFor = trackInfo; now = null; }
  const next = cameraFor(cameras, pod.route, pod.route ? pod.routeIndex : pod.trackIndex);
  want.set(pod.x, 1.5 + (pod.z ?? 0), pod.y);
  if (cut || next !== now) aim.copy(want); else aim.lerp(want, 1 - Math.exp(-TURN * dt));
  now = next;
  leaveCockpit();
  camera.position.set(now.x, now.height, now.y);
  camera.lookAt(aim);
  const fov = clamp(THREE.MathUtils.radToDeg(2 * Math.atan(FRAME / camera.position.distanceTo(want))), FOV_MIN, FOV_MAX);
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  particles.setView(camera.fov, 0);          // smoke keeps its size through any lens
  sun.position.set(aim.x + 90, 160, aim.z + 50);
  sun.target.position.copy(aim);
}

/** Back to the cameras that go with a pod. */
export function leaveTrackside() {
  if (now) particles.setView(null, 0);
  now = null;
}
