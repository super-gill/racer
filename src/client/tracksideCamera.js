/**
 * A replay's cameras that stand still while the pods go by, turning to hold one in the picture.
 *
 * Trackside, the television view: fixed cameras along the track (shared/trackCameras.js) that zoom as well, each
 * handing over to the next as the pod goes by.
 *
 * Ground: a small camera lying by the road, put down each time just beside where the pod is about to pass (the tape
 * knows). From down there, close by and through a wide lens, a pod is a huge thing going by. A longer lens lies
 * further off.
 */
import * as THREE from 'three';
import { camera, sun } from './scene.js';
import { lensAngle } from './replayLens.js';
import { particles } from './effects.js';
import { leaveCockpit } from './cockpitView.js';
import { trackInfo } from '../shared/track.js';
import { placeCameras, cameraFor, placeBeside, stillSees } from '../shared/trackCameras.js';
import { clamp } from '../shared/utils.js';

const FRAME = 11;                  // units: half the height of the picture at the pod, as far as the lens can manage
const FOV_MIN = 9, FOV_MAX = 52;
const TIGHT = 3.5;                 // units: the same with a lens longer than the camera's own, which stops here so as not to lose the pod
const TURN = 16;                   // how smartly the camera follows, share a second: a fast pod gets a little ahead of it

const LOW = 1.3;                   // units off the ground
const LOW_FOV = 53;                // the lens it has by itself: 24 mm
const PASS = 5;                    // units: half the height of the picture as the pod goes by
const PASS_MIN = 8, PASS_MAX = 60;           // units off the pod's path
const AHEAD = 130, AWAY = 110;     // units: how far off it meets a pod through its own lens, and how far it follows it away

const HOLD = 0.8;                  // seconds a camera on the ground stays at least, though something hides the pod

let cameras = null, placedFor = null, now = null, held = 0;
const aim = new THREE.Vector3(), want = new THREE.Vector3();

/** Turns a camera standing at (x, height, y) onto the pod. framing: the lens it has by itself, from the distance to the pod. */
function film(pod, dt, cut, x, y, height, framing) {
  want.set(pod.x, 1.5 + (pod.z ?? 0), pod.y);
  if (cut) aim.copy(want); else aim.lerp(want, 1 - Math.exp(-TURN * dt));
  leaveCockpit();
  camera.position.set(x, height, y);
  camera.lookAt(aim);
  const far = camera.position.distanceTo(want), own = framing(far);
  const fov = Math.max(lensAngle(own), Math.min(own, fitting(TIGHT, far)));
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  particles.setView(camera.fov, 0);          // smoke keeps its size through any lens
  sun.position.set(aim.x + 90, 160, aim.z + 50);
  sun.target.position.copy(aim);
}

/** The lens angle that shows this many units either side of the middle, this far off. */
const fitting = (half, far) => THREE.MathUtils.radToDeg(2 * Math.atan(half / far));

/** After the pods have moved. dt: seconds of race since the last picture; cut: go straight onto the pod. */
export function watchFromTrackside(pod, dt, cut = false) {
  if (placedFor !== trackInfo) { cameras = placeCameras(); placedFor = trackInfo; now = null; }
  const next = cameraFor(cameras, pod.route, pod.route ? pod.routeIndex : pod.trackIndex);
  const moved = next !== now;
  now = next;
  film(pod, dt, cut || moved, now.x, now.y, now.height, (far) => clamp(fitting(FRAME, far), FOV_MIN, FOV_MAX));
}

/* ---------- Ground ---------- */

/** As watchFromTrackside, from the ground. later(seconds): the pod as it will be then. */
export function watchFromGround(pod, dt, cut, later) {
  const dx = pod.x - (now?.x ?? 0), dy = pod.y - (now?.y ?? 0), far = Math.hypot(dx, dy);
  const leaving = dx * pod.vx + dy * pod.vy > 0, moving = Math.hypot(pod.vx, pod.vy) > 5;
  const move = cut || !now || (moving && ((leaving && far > AWAY) || (held > HOLD && !stillSees(now, pod))));
  held = move ? 0 : held + dt;
  if (move) {
    const beside = clamp(PASS / Math.tan(THREE.MathUtils.degToRad(lensAngle(LOW_FOV) / 2)), PASS_MIN, PASS_MAX);
    now = placeBeside(pod, later, beside, AHEAD * Math.sqrt(beside / PASS / 2), -(now?.side ?? -1));
  }
  film(pod, dt, move, now.x, now.y, LOW, () => LOW_FOV);
}

/** Back to the cameras that go with a pod. */
export function leaveTrackside() {
  if (now) particles.setView(null, 0);
  now = null;
}
