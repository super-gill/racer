/**
 * Catalogue photos: a picture of each part, and of whole pods, for the hangar's pages, taken once from its 3D model by the game's
 * renderer. One is taken per frame, just before the hangar is drawn over it, so none of it shows.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { renderer } from './scene.js';
import { PodFactory } from './podFactory.js';
import { escapeHtml } from './dom.js';

const WIDTH = 880, HEIGHT = 440;         // pixels of the photo, whatever the screen's own are
const taken = new Map();                 // 'slot:part', or a pod's spec in full: the picture as a data address
const PODS_KEPT = 60;                    // pods change with every part and scratch, so old pictures of them are let go
let studio = null, camera = null;

function setUp() {
  studio = new THREE.Scene();
  studio.background = new THREE.Color(0xd8d2c6);
  const pmrem = new THREE.PMREMGenerator(renderer);
  studio.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
  pmrem.dispose();
  const lamp = new THREE.DirectionalLight(0xfff4e0, 2.2);
  lamp.position.set(2, 4, 5);
  studio.add(lamp);
  camera = new THREE.PerspectiveCamera(24, WIDTH / HEIGHT, 0.1, 100);
}

function take(key) {
  if (!studio) setUp();
  const pod = key.startsWith('{'), [slot, part] = pod ? [] : key.split(':');
  const model = pod ? PodFactory.buildPod(JSON.parse(key), { textureSize: 512 }) : PodFactory.buildPart(slot, part);
  if (pod) for (const e of model.engines) e.exhaust.visible = false;
  model.root.rotation.y = pod ? -0.75 : slot === 'airBrakes' ? 0.9 : ['flaps', 'fins'].includes(slot) ? 0.35 : -0.6;
  studio.add(model.root);
  // Far enough back that the whole part fits, whichever way it is long.
  const bounds = new THREE.Box3().setFromObject(model.root), size = bounds.getSize(new THREE.Vector3()), middle = bounds.getCenter(new THREE.Vector3());
  const far = Math.max(size.y, size.x / camera.aspect) * 0.6 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) + size.z / 2;
  camera.position.copy(middle).add(new THREE.Vector3(0, far * (pod ? 0.42 : 0.22), far * (pod ? 0.86 : 1)));
  camera.lookAt(middle);

  const canvas = renderer.domElement, ratio = renderer.getPixelRatio(), full = renderer.getSize(new THREE.Vector2());
  const w = Math.min(WIDTH / ratio, full.x), h = Math.min(HEIGHT / ratio, full.y);
  renderer.setViewport(0, 0, w, h);
  renderer.setScissor(0, 0, w, h);
  renderer.setScissorTest(true);
  renderer.render(studio, camera);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, full.x, full.y);
  const photo = document.createElement('canvas');
  photo.width = WIDTH; photo.height = HEIGHT;
  const edge = 2;                        // the outermost pixels pick up what was drawn there before
  photo.getContext('2d').drawImage(canvas, edge, canvas.height - h * ratio + edge, w * ratio - 2 * edge, h * ratio - 2 * edge, 0, 0, photo.width, photo.height);
  studio.remove(model.root);
  model.dispose();
  taken.set(key, photo.toDataURL('image/jpeg', 0.85));
}

/** A part's picture for a page: the photo, or an empty frame until it has been taken. */
export function partPicture(slot, part) {
  return picture(`${slot}:${part}`);
}

/** A whole pod's picture, from its spec. */
export function podPicture(spec) {
  const key = JSON.stringify(spec), pods = [...taken.keys()].filter((k) => k.startsWith('{'));
  if (!taken.has(key) && pods.length >= PODS_KEPT) taken.delete(pods[0]);
  return picture(key);
}

function picture(key) {
  const src = taken.get(key);
  return `<img class="photo" alt=""${src ? ` src="${src}"` : ` data-photo="${escapeHtml(key)}"`}>`;
}

/** Takes the next picture the page is waiting for, if there is one, the lit thing's first. Call before drawing the frame. */
export function takePictures(page) {
  const next = page.querySelector('.lit-card img[data-photo]') ?? page.querySelector('img[data-photo]');
  if (!next) return;
  const key = next.dataset.photo;
  if (!taken.has(key)) take(key);
  for (const img of page.querySelectorAll('img[data-photo]')) if (img.dataset.photo === key) { img.src = taken.get(key); delete img.dataset.photo; }
}
