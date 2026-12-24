/**
 * The cockpit camera: the view from the seat, looking out between the engines, over a small dashboard.
 *
 * The seat is set a little above the real one. At true eye height the engines hide the road ahead. It moves
 * with the cockpit as it swings on its cables, but turns and leans with only a share of that swing: the
 * whole of it rolls the horizon by up to 40 degrees.
 *
 * Visual only, like podRig.js: it reads the pod and its model, and never changes the race.
 */
import * as THREE from 'three';
import { scene, camera } from './scene.js';
import { particles } from './effects.js';
import { redLineOf } from '../shared/podBuild.js';
import { tuning } from '../shared/tuning.js';
import { clamp } from '../shared/utils.js';

export const COCKPIT_FOV = 70;
const NEAR = 0.3;                // the lens sits this close to the dashboard; the other cameras use OUTSIDE_NEAR
const OUTSIDE_NEAR = camera.near;
const SWAY = 0.35;               // share of the cockpit's swing the view turns and leans with
const MAX_LEAN = 0.35;           // radians: the view's lean eases off towards this, so a hard turn doesn't tip the horizon right over
const DASH_SWAY = 0.25;          // share of the rest the dashboard leans with, so it stirs in front of you
const EYE_OVER_ENGINES = 0.65;   // seat height over the top of the engine bodies
const EYE_BACK = 0.15;           // how far behind the cockpit's middle, in cockpit lengths
const LOOK_DOWN = 0.06;          // radians
const CLEAR_AIR = 6;             // smoke and glow nearer than this fade out, so they don't blot out the view
const FLAME_LENGTH = 0.6;        // your own afterburner flames are drawn shorter, as they pass either side of you

/* ---------- Dashboard ---------- */

const DIAL_R = 0.05;
const DIAL_SWEEP = 2.3;          // radians either side of straight up
const dash = new THREE.Group();
dash.visible = false;
scene.add(dash);
const paint = new THREE.MeshStandardMaterial({ metalness: 0.3, roughness: 0.55, side: THREE.DoubleSide });
const dark = new THREE.MeshStandardMaterial({ color: 0x17130f, metalness: 0.2, roughness: 0.8 });
const metal = new THREE.MeshStandardMaterial({ color: 0x8d8577, metalness: 0.8, roughness: 0.4 });

/** The cowl in front of the seat: arches from the padded edge nearest you, narrowing towards the nose. */
function cowlPoint(across, along, out) {
  const half = 1.35 - 0.85 * along, peak = -0.235 - 0.055 * along;
  return out.set(across * half, peak - 0.62 * (1 - 0.35 * along) * Math.abs(across) ** 2.2, -0.9 - 0.8 * along);
}
{
  const cowl = new THREE.PlaneGeometry(1, 1, 32, 6), at = cowl.attributes.position, p = new THREE.Vector3();
  for (let i = 0; i < at.count; i++) { cowlPoint(at.getX(i) * 2, at.getY(i) + 0.5, p); at.setXYZ(i, p.x, p.y, p.z); }
  cowl.computeVertexNormals();
  const edge = Array.from({ length: 25 }, (_, i) => cowlPoint(i / 12 - 1, 0, new THREE.Vector3()));
  // The panel under the edge: plain and dark, behind the race display.
  const panel = new THREE.Shape([...edge.map((q) => new THREE.Vector2(q.x, q.y)), new THREE.Vector2(1.35, -2), new THREE.Vector2(-1.35, -2)]);
  dash.add(new THREE.Mesh(new THREE.ShapeGeometry(panel).translate(0, 0, edge[0].z), dark), new THREE.Mesh(cowl, paint), new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edge), 48, 0.022, 8), dark));
}

function dialFace(letter) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d');
  g.fillStyle = '#14100c';
  g.fillRect(0, 0, 128, 128);
  g.translate(64, 64);
  for (let i = 0; i <= 10; i++) {
    g.save();
    g.rotate((i / 5 - 1) * DIAL_SWEEP);
    g.fillStyle = i >= 9 ? '#ff5a30' : '#ffcf8a';
    g.fillRect(i % 5 ? -2 : -3.5, -58, i % 5 ? 4 : 7, i % 5 ? 12 : 18);
    g.restore();
  }
  g.fillStyle = '#ffcf8a';
  g.font = 'bold 30px monospace';
  g.textAlign = 'center';
  g.fillText(letter, 0, 50);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** A rev counter for each engine, standing on the edge of the cowl, with a lamp on top that lights when it is in trouble. */
const dials = ['L', 'R'].map((letter, i) => {
  const dial = new THREE.Group();
  const face = new THREE.Mesh(new THREE.CircleGeometry(DIAL_R, 32), new THREE.MeshBasicMaterial({ map: dialFace(letter), fog: false }));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(DIAL_R, 0.006, 8, 32), metal);
  const needle = new THREE.Group();
  const hand = new THREE.Mesh(new THREE.PlaneGeometry(0.005, DIAL_R * 0.85).translate(0, DIAL_R * 0.36, 0.003), new THREE.MeshBasicMaterial({ color: 0xfff4e0, fog: false }));
  needle.add(hand);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 8), new THREE.MeshBasicMaterial({ fog: false }));
  const side = i ? 1 : -1;
  lamp.position.set(0, DIAL_R + 0.012, 0);
  dial.add(face, rim, needle, lamp);
  dial.position.set(side * 0.062, -0.18, -0.88);
  dash.add(dial);
  return { needle, lamp };
});

function updateDials(pod) {
  const { engineL, engineR } = pod.components;
  [engineL, engineR].forEach((engine, i) => {
    dials[i].needle.rotation.z = (1 - 2 * clamp(engine.power, 0, 1)) * DIAL_SWEEP;
    const trouble = pod.state === 'racing' && (engine.flameout > 0 || engine.heat > redLineOf(pod));
    dials[i].lamp.material.color.set(trouble ? 0xff3010 : 0x3a1a12);
  });
}

/* ---------- The view ---------- */

let inside = null;               // the pod model (podView.js) you are sitting in, or null

/** Gets into a pod's cockpit, or out (null): your own cockpit isn't drawn, as you are in it. */
function sitIn(podView) {
  if (podView === inside) return;
  if (inside) inside.model.cockpit.visible = true;
  inside = podView;
  if (inside) {
    inside.model.cockpit.visible = false;
    paint.color.set(inside.pod.spec.livery.base);
  }
  dash.visible = !!inside;
  camera.near = inside ? NEAR : OUTSIDE_NEAR;
  camera.updateProjectionMatrix();
  particles.setView(inside ? COCKPIT_FOV : null, inside ? CLEAR_AIR : 0);
}

export const leaveCockpit = () => sitIn(null);

const _e = new THREE.Euler(), _v = new THREE.Vector3();
const _level = new THREE.Quaternion(), _strapped = new THREE.Quaternion(), _view = new THREE.Quaternion(), _nod = new THREE.Quaternion();
const _turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -Math.PI / 2, 0));   // models face +X, cameras -Z

/** Puts the camera in the pod's seat, after the pod's model has been moved for this frame. */
export function sitInCockpit(podView) {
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
  _level.setFromEuler(_e.set(0, -pod.heading - Math.PI / 2, 0));
  const swing = _level.angleTo(_strapped);
  _view.copy(_level).slerp(_strapped, swing > 1e-4 ? MAX_LEAN * Math.tanh(swing * SWAY / MAX_LEAN) / swing : 0);
  camera.quaternion.copy(_view).multiply(_nod.setFromEuler(_e.set(-LOOK_DOWN, 0, 0)));

  dash.position.copy(camera.position);
  dash.quaternion.copy(_view).slerp(_strapped, DASH_SWAY).multiply(_nod);
  updateDials(pod);
}
