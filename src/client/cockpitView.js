/**
 * The cockpit camera: the view from the seat, looking out between the engines, over the dashboard
 * (dashboard.js), whose instruments stand in for the race display on the page.
 *
 * The seat is set a little above the real one. At true eye height the engines hide the road ahead. It moves
 * with the cockpit as it swings on its cables, but turns and leans with only a share of that swing: the
 * whole of it rolls the horizon by up to 40 degrees.
 *
 * Visual only, like podRig.js: it reads the pod and its model, and never changes the race.
 */
import * as THREE from 'three';
import { camera } from './scene.js';
import { particles } from './effects.js';
import { tuning } from '../shared/tuning.js';
import { audio } from './audio.js';
import { head, moveHead, resetHead } from './cockpitHead.js';
import { dash, dressDash, updateDash } from './dashboard.js';

export const COCKPIT_FOV = 70;
const NEAR = 0.3;                // the lens sits this close to the dashboard; the other cameras use OUTSIDE_NEAR
const OUTSIDE_NEAR = camera.near;
const SWAY = 0.35;               // share of the cockpit's swing the view turns and leans with
const MAX_LEAN = 0.35;           // radians: the view's lean eases off towards this, so a hard turn doesn't tip the horizon right over
const DASH_SWAY = 0.25;          // share of the rest the dashboard leans with, so it stirs in front of you
const DASH_LEAN_MAX = 0.06;      // radians: further than this and the instruments at the ends would swing out of the window
const EYE_OVER_ENGINES = 0.65;   // seat height over the top of the engine bodies
const EYE_BACK = 0.15;           // how far behind the cockpit's middle, in cockpit lengths
const LOOK_DOWN = 0.06;          // radians
const CLEAR_AIR = 6;             // smoke and glow nearer than this fade out, so they don't blot out the view
const FLAME_LENGTH = 0.6;        // your own afterburner flames are drawn shorter, as they pass either side of you

/* ---------- The view ---------- */

let inside = null;               // the pod model (podView.js) you are sitting in, or null

/** Gets into a pod's cockpit, or out (null): your own cockpit isn't drawn, as you are in it. */
function sitIn(podView) {
  if (podView === inside) return;
  if (inside) inside.model.cockpit.visible = true;
  inside = podView;
  if (inside) {
    inside.model.cockpit.visible = false;
    dressDash(inside.pod.spec);
    resetHead();
  }
  dash.visible = !!inside;
  audio.openAir = false;                   // the dashboard says so while you are in it, if the window is out
  document.body.classList.toggle('in-cockpit', !!inside);   // game.css: the race display on the page makes way
  camera.near = inside ? NEAR : OUTSIDE_NEAR;
  camera.updateProjectionMatrix();
  particles.setView(inside ? COCKPIT_FOV : null, inside ? CLEAR_AIR : 0);
}

export const leaveCockpit = () => sitIn(null);

const _e = new THREE.Euler(), _v = new THREE.Vector3();
const _level = new THREE.Quaternion(), _strapped = new THREE.Quaternion(), _view = new THREE.Quaternion(), _nod = new THREE.Quaternion();
const _turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -Math.PI / 2, 0));   // models face +X, cameras -Z

/** Puts the camera in the pod's seat, after the pod's model has been moved for this frame. */
export function sitInCockpit(podView, dt) {
  sitIn(podView);
  const { pod, model, root } = podView;
  // A pod just back on the track blinks. From inside, that would be the engines flashing in your face.
  root.visible = true;
  for (const e of model.engines) e.flame.scale.x *= FLAME_LENGTH;
  root.updateMatrixWorld(true);

  const { length } = pod.spec.cockpit;
  _v.set(-length * EYE_BACK, tuning.hoverHeight * 0.2 + pod.spec.engine.bodyRadius + EYE_OVER_ENGINES, 0);
  camera.position.copy(model.cockpit.localToWorld(_v));
  model.cockpit.getWorldQuaternion(_strapped).multiply(_turn);
  // On a ramp or a climb you tip back with the whole pod. With only a share of that, the engines would rise into the view.
  _level.setFromEuler(_e.set(Math.max(0, model.body.rotation.z), -pod.heading - Math.PI / 2, 0, 'YXZ'));
  _e.order = 'XYZ';
  const swing = _level.angleTo(_strapped);
  _view.copy(_level).slerp(_strapped, swing > 1e-4 ? MAX_LEAN * Math.tanh(swing * SWAY / MAX_LEAN) / swing : 0);
  camera.quaternion.copy(_view).multiply(_nod.setFromEuler(_e.set(-LOOK_DOWN, 0, 0)));

  dash.position.copy(camera.position);
  const lean = Math.min(DASH_SWAY, DASH_LEAN_MAX / Math.max(_view.angleTo(_strapped), 1e-6));
  dash.quaternion.copy(_view).slerp(_strapped, lean).multiply(_nod);
  // Your head, last: it moves in the cockpit, so the dashboard stays where it is.
  moveHead(pod, podView.rig, dt);
  camera.position.add(_v.set(head.x, head.y, head.z).applyQuaternion(_view));
  camera.quaternion.multiply(_nod.setFromEuler(_e.set(head.pitch, 0, head.roll)));
  updateDash(pod, dt);
}
