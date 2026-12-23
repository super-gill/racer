/**
 * The engine on the bench, taken apart: its turbine, burner and compressor in 3D, drawn over the darkened
 * hangar. The page (engineBench.js) leaves an empty box for each, marked data-piece, and each piece is drawn in
 * the middle of its box, all to one scale, so a fat burner looks fat.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { renderer } from './scene.js';
import { PodFactory } from './podFactory.js';

const FIRE_TIME = 3.4;                   // seconds: as long as its sound (audio.testFire)
const TALL = 2.15, WIDE = 2.9;           // the room a big piece takes, in its own units
const COLD = new THREE.Color(0x8a3a10), HOT = new THREE.Color(0xffd08a);

let scene = null, camera = null, shade = null, fireLight = null;
let firing = 0;
/** What is on the bench, by kind: { id, model }. @type {Record<string, { id: string, model: ReturnType<typeof PodFactory.buildPiece> }>} */
const shown = {};

function setUp() {
  scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
  pmrem.dispose();
  const lamp = new THREE.DirectionalLight(0xffe2b8, 2.2);
  lamp.position.set(2, 5, 5);
  fireLight = new THREE.PointLight(0xff8a3a, 0, 0, 0);
  scene.add(lamp, fireLight);
  // One unit is one pixel, from the bottom left of the screen.
  camera = new THREE.OrthographicCamera(0, 1, 1, 0, -3000, 3000);
  shade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x0c0805, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false }));
  shade.position.z = -2900;
  shade.renderOrder = -1;
  scene.add(shade);
}

/** Runs the engine: the turbine and the compressor spin up, the burner lights. */
export function fire() { firing = FIRE_TIME; }

/** Swaps in the pieces that changed. pieces: { turbine, burner, compressor }, ids from parts.js, or null for none. */
function setPieces(pieces) {
  for (const kind of /** @type {const} */ (['turbine', 'burner', 'compressor'])) {
    const id = pieces?.[kind] ?? null, old = shown[kind];
    if ((old?.id ?? null) === id) continue;
    if (old) { scene.remove(old.model.root); old.model.dispose(); delete shown[kind]; }
    if (!id) continue;
    const model = PodFactory.buildPiece(kind, id);
    model.root.rotation.set(0.21, -0.42, 0);     // seen a little from above and from the front
    scene.add(model.root);
    shown[kind] = { id, model };
  }
}

/** Draws the pieces over the room that has just been drawn, each in its box on the page. */
export function draw(dt, pieces, page) {
  if (!scene) setUp();
  setPieces(pieces);
  const w = innerWidth, h = innerHeight;
  camera.right = w;
  camera.top = h;
  camera.updateProjectionMatrix();
  shade.scale.set(w, h, 1);
  shade.position.set(w / 2, h / 2, -2900);

  firing = Math.max(0, firing - dt);
  const power = Math.min(1, (FIRE_TIME - firing) / 1.1, firing / 1.1);
  const boxes = Object.entries(shown).map(([kind, { model }]) => ({ model, box: page.querySelector(`[data-piece="${kind}"]`)?.getBoundingClientRect() }));
  const scale = Math.min(...boxes.map(({ box }) => (box ? Math.min(box.height / TALL, box.width / WIDE) : Infinity)));
  for (const { model, box } of boxes) {
    model.root.visible = !!box;
    if (!box) continue;
    const shake = (Math.random() - 0.5) * 3 * power;
    model.root.position.set(box.x + box.width / 2, h - box.y - box.height / 2 + shake, 0);
    model.root.scale.setScalar(scale);
    if (model.wheel) model.wheel.rotation.x += dt * 22 * power;
    model.glow?.color.lerpColors(COLD, HOT, power);
    if (model.flame) {
      model.flame.visible = power > 0;
      model.flame.material.opacity = power * (0.6 + Math.random() * 0.3);
      fireLight.position.set(model.root.position.x - scale * 2, model.root.position.y, scale);
      fireLight.intensity = power * 3;
    }
  }
  const clear = renderer.autoClear;
  renderer.autoClear = false;
  renderer.clearDepth();
  renderer.render(scene, camera);
  renderer.autoClear = clear;
}
