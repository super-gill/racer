/**
 * Camera. North-up: fixed orientation with a slight tilt so walls and mesas show depth.
 * Chase: rotates to sit behind the pod, at one of several heights (CHASE_VIEWS). The lower
 * views tilt up towards the horizon with a wider lens, so more of the track ahead shows, while
 * the pod stays above the HUD cluster at the bottom centre. Cockpit: from the seat (cockpitView.js). Follows whichever pod is set as the target.
 */
import * as THREE from 'three';
import { camera, sun } from './scene.js';
import { tuning } from '../shared/tuning.js';
import { wrapAngle } from '../shared/utils.js';
import { storage } from './storage.js';
import { sitInCockpit, leaveCockpit, COCKPIT_FOV } from './cockpitView.js';

/**
 * Chase camera presets. up, back and ahead are multiples of the camera height (tuning slider plus
 * zoom with speed), so every view keeps its framing as it pulls back at speed. up: height above the
 * ground. back: distance behind the pod. ahead: how far past the pod the camera aims; together with
 * up and back it sets the tilt and where the pod sits on screen. fov: vertical lens angle.
 * cockpit: the view from the seat instead; its framing is what you see from outside when the pod has crashed.
 */
export const CHASE_VIEWS = [
  { name: 'High', up: 0.75, back: 0.55, ahead: 0.2, fov: 50 },
  { name: 'Mid', up: 0.38, back: 0.62, ahead: 0.18, fov: 55 },
  { name: 'Low', up: 0.24, back: 0.46, ahead: 0.14, fov: 60 },
  { name: 'Cockpit', up: 0.24, back: 0.46, ahead: 0.14, fov: 60, cockpit: true },
];
const NORTH_FOV = 50;
const LOWEST = 1.2;                // a wide lens brings the camera down this near the ground, no nearer
const MODE_KEY = 'pod-proto.camera-mode';
const CHASE_VIEW_KEY = 'pod-proto.chase-view';

const load = (key) => { try { return storage.getItem(key); } catch { return null; } };
const save = (key, value) => { try { storage.setItem(key, value); } catch { /* not saved, still applied */ } };

/** Camera settings shared with the rest of the client. Chase is the default: players prefer it. */
export const view = {
  cameraMode: load(MODE_KEY) === 'north' ? 'north' : 'chase',   // 'north' | 'chase'
  chaseView: Math.max(0, CHASE_VIEWS.findIndex((v) => v.name === load(CHASE_VIEW_KEY))),
};

/** A view's name on its own, e.g. "Chase (Low)" or "Cockpit". */
export const chaseViewName = (v) => (v.cockpit ? v.name : `Chase (${v.name})`);

/** Name for the mode panel and toasts. */
export function cameraName() {
  return view.cameraMode === 'north' ? 'North-up' : chaseViewName(CHASE_VIEWS[view.chaseView]);
}

/** C: north-up or chase. Remembered in this browser. */
export function toggleCameraMode() {
  view.cameraMode = view.cameraMode === 'north' ? 'chase' : 'north';
  save(MODE_KEY, view.cameraMode);
  return cameraName();
}

/** V: next chase height, then the cockpit. Switches to chase if north-up was on. Remembered in this browser. */
export function cycleChaseView() {
  if (view.cameraMode !== 'chase') { view.cameraMode = 'chase'; save(MODE_KEY, 'chase'); }
  else view.chaseView = (view.chaseView + 1) % CHASE_VIEWS.length;
  save(CHASE_VIEW_KEY, CHASE_VIEWS[view.chaseView].name);
  return cameraName();
}

/** Settings page: 'north', or a chase height by index into CHASE_VIEWS. Remembered in this browser. */
export function setCameraView(choice) {
  if (choice === 'north') view.cameraMode = 'north';
  else {
    view.cameraMode = 'chase';
    view.chaseView = Math.min(CHASE_VIEWS.length - 1, Math.max(0, Number(choice) || 0));
    save(CHASE_VIEW_KEY, CHASE_VIEWS[view.chaseView].name);
  }
  save(MODE_KEY, view.cameraMode);
  return cameraName();
}

let target = null;
let lens = null;                 // a replay's own lens: gives the angle to use in place of a view's, or null

/** A replay's lens (replayLens.js), or null: the views' own. */
export function useLens(angle) { lens = angle; }

/** Sets which pod the camera follows. */
export function followPod(pod) { target = pod; }

const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
let camHeading = 0, camLift = 0, ownFov = 50;      // ownFov: the view's lens angle, on its way from the last view's

function targetFov() { return view.cameraMode === 'north' ? NORTH_FOV : CHASE_VIEWS[view.chaseView].fov; }

const _pod = new THREE.Vector3();
/** Another lens on the camera, which moves in or out until the pod is as big, and where it was, in the picture. */
function changeLens() {
  const own = camera.fov, fov = lens(own);
  setFov(fov);
  _pod.set(target.x, target.z ?? 0, target.y);
  camera.position.sub(_pod).multiplyScalar(Math.tan(THREE.MathUtils.degToRad(own / 2)) / Math.tan(THREE.MathUtils.degToRad(fov / 2))).add(_pod);
  camera.position.y = Math.max(LOWEST, camera.position.y);
}

function cameraTargets(out, lookOut) {
  if (!target) return;
  const T = tuning;
  const h = T.cameraHeight + target.speed * T.cameraZoomWithSpeed;
  if (view.cameraMode === 'north') {
    lookOut.set(target.x + target.vx * 0.35, 0, target.y + target.vy * 0.35);
    out.set(lookOut.x, h, lookOut.z + h * 0.3);
  } else {
    const v = CHASE_VIEWS[view.chaseView];
    const fx = Math.cos(camHeading), fy = Math.sin(camHeading);
    // Rise with the pod in a jump (camLift, smoothed), so a low camera doesn't lose it over traffic.
    lookOut.set(target.x + fx * h * v.ahead, camLift * 0.5, target.y + fy * h * v.ahead);
    out.set(target.x - fx * h * v.back, h * v.up + camLift, target.y - fy * h * v.back);
  }
}

function setFov(fov) {
  if (camera.fov === fov) return;
  camera.fov = fov;
  camera.updateProjectionMatrix();
}

/** Jumps straight to the target pod (race start, restart). */
export function snapCamera() {
  if (!target) return;
  camHeading = target.heading;
  camLift = target.z ?? 0;
  cameraTargets(camPos, camLook);
  ownFov = targetFov();
  setFov(ownFov);
}

const _desiredPos = new THREE.Vector3(), _desiredLook = new THREE.Vector3();
/**
 * Runs once per rendered frame, after the pod models have moved.
 * seat: the followed pod's model (podView.js) when the cockpit view may be used, so in a race; null keeps the camera outside.
 */
export function updateCamera(dt, seat = null) {
  if (!target) return;
  const inside = seat && seat.pod === target && target.state !== 'crashed' && view.cameraMode === 'chase' && CHASE_VIEWS[view.chaseView].cockpit;
  if (!inside) leaveCockpit();
  camHeading += wrapAngle(target.heading - camHeading) * (1 - Math.exp(-3.5 * dt));
  camLift += ((target.z ?? 0) - camLift) * (1 - Math.exp(-4 * dt));
  cameraTargets(_desiredPos, _desiredLook);
  camPos.lerp(_desiredPos, 1 - Math.exp(-5 * dt));
  camLook.lerp(_desiredLook, 1 - Math.exp(-8 * dt));
  const fov = targetFov();
  ownFov = Math.abs(ownFov - fov) < 0.05 ? fov : ownFov + (fov - ownFov) * (1 - Math.exp(-5 * dt));
  setFov(ownFov);
  camera.position.copy(camPos);
  if (lens && !inside) changeLens();
  camera.lookAt(camLook);
  if (inside) {
    setFov(COCKPIT_FOV);
    sitInCockpit(seat, dt);
    // Centre the shadows on the road ahead.
    camLook.set(target.x + Math.cos(target.heading) * 90, 0, target.y + Math.sin(target.heading) * 90);
  }
  // Keep the shadow area centred on what you are looking at.
  sun.position.set(camLook.x + 90, 160, camLook.z + 50);
  sun.target.position.copy(camLook);
}
