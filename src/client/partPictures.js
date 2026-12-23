/**
 * Catalogue photos: a picture of each part for the shops' pages, taken once from its 3D model by the game's
 * renderer. One is taken per frame, just before the hangar is drawn over it, so none of it shows.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { renderer } from './scene.js';
import { PodFactory } from './podFactory.js';

const WIDTH = 280, HEIGHT = 140;         // CSS pixels
const taken = new Map();                 // 'slot:part': the picture as a data address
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
  const [slot, part] = key.split(':');
  const model = PodFactory.buildPart(slot, part);
  model.root.rotation.y = slot === 'airBrakes' ? 0.9 : ['plating', 'flaps', 'fins'].includes(slot) ? 0.35 : -0.6;
  studio.add(model.root);
  // Far enough back that the whole part fits, whichever way it is long.
  const bounds = new THREE.Box3().setFromObject(model.root), size = bounds.getSize(new THREE.Vector3()), middle = bounds.getCenter(new THREE.Vector3());
  const far = Math.max(size.y, size.x / camera.aspect) * 0.6 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) + size.z / 2;
  camera.position.copy(middle).add(new THREE.Vector3(0, far * 0.22, far));
  camera.lookAt(middle);

  const canvas = renderer.domElement, ratio = renderer.getPixelRatio(), full = renderer.getSize(new THREE.Vector2());
  const w = Math.min(WIDTH, full.x), h = Math.min(HEIGHT, full.y);
  renderer.setViewport(0, 0, w, h);
  renderer.setScissor(0, 0, w, h);
  renderer.setScissorTest(true);
  renderer.render(studio, camera);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, full.x, full.y);
  const photo = document.createElement('canvas');
  photo.width = WIDTH * 2; photo.height = HEIGHT * 2;
  const edge = 2;                        // the outermost pixels pick up what was drawn there before
  photo.getContext('2d').drawImage(canvas, edge, canvas.height - h * ratio + edge, w * ratio - 2 * edge, h * ratio - 2 * edge, 0, 0, photo.width, photo.height);
  studio.remove(model.root);
  model.dispose();
  taken.set(key, photo.toDataURL('image/jpeg', 0.85));
}

/** A part's picture for a page: the photo, or an empty frame until it has been taken. */
export function partPicture(slot, part) {
  const key = `${slot}:${part}`, src = taken.get(key);
  return `<img class="photo" alt=""${src ? ` src="${src}"` : ` data-photo="${key}"`}>`;
}

/** Takes the next picture the page is waiting for, if there is one. Call before drawing the frame. */
export function takePictures(page) {
  const next = page.querySelector('img[data-photo]');
  if (!next) return;
  const key = next.dataset.photo;
  if (!taken.has(key)) take(key);
  for (const img of page.querySelectorAll(`img[data-photo="${key}"]`)) { img.src = taken.get(key); delete img.dataset.photo; }
}
