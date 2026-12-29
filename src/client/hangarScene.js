/**
 * The hangar in 3D: your pod on stands under the work lights, a rack along the back wall with every spare
 * you own (one bay per slot, but none for hulls: those are pods, not spares), the season's table, the calendar, the workbench, your home track's map,
 * the computer, the junk yard door, the door to your other pods and the way out. You walk about in it
 * (hangarWalk.js), and the camera goes to look at whatever you open.
 * Between a championship's races the same pod stands in a tent at the track instead (setRoad), with the boards, the workbench,
 * what you packed on crates, and your spare pod if you brought one.
 * Its own scene and camera, drawn by the game's renderer while you are in the hangar.
 *
 * Only shows things and says what is under the mouse; hangar.js decides what a click does. What can be
 * clicked is a "spot": { kind: 'slot', slot, item?, rack? } (rack: a bay, not the pod) or { kind: 'season' | 'board' | 'shop' | 'mail' | 'bench' | 'home' | 'crew' | 'build' | 'sponsors' | 'pods' | 'leave' }.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { renderer } from './scene.js';
import { PodFactory } from './podFactory.js';
import { SLOTS } from '../shared/parts.js';
import { sponsorDef } from '../shared/brands.js';
import { ROOM_IDS } from '../shared/showrooms.js';
import { drawSticker } from './adverts.js';
import { EYE, walker, placeWalker, looking } from './hangarWalk.js';

const HOVER = 1.75;                      // how high the pod sits on its stands
const BACK = -12;                        // the back wall
const POD_AT = new THREE.Vector3(-0.4, 0, 2), POD_TURN = -0.42;

/**
 * The rack: lower row, then upper, each bay [slot, width, columns, shelves of its own]. Bays in a row run left
 * to right. Long parts (engines, tanks) lie lengthways, stacked; the rest stand side by side.
 */
/** @type {{ y: number, height: number, bays: [slot: string, width: number, columns: number, rows: number][] }[]} */
const RACK = [
  { y: 0.35, height: 3.05, bays: [['engines', 11.4, 3, 2], ['tank', 3.6, 1, 3], ['airBrakes', 3.6, 2, 1], ['fins', 3.6, 2, 1]] },
  { y: 4.05, height: 2.35, bays: [['intakes', 4.6, 2, 1], ['compressor', 4.6, 2, 1], ['nozzle', 4.6, 2, 1], ['flaps', 4.6, 2, 1], ['water', 3.8, 2, 1]] },
];
const RACK_WIDTH = 22.2, RACK_DEPTH = 2.2;

/**
 * The places round the room, all at eye height so you can walk up to them: where each stands, its turn about y (0 faces
 * the door you came in by), how high its middle is, how far in front of it you stand, its size on the floor [w, d], and how
 * high its name tag hangs. Walking, the camera and the tags all go by this.
 * @typedef {{ x: number, z: number, turn: number, y: number, out: number, size: [number, number], tag: number }} Place
 */
const LEFT = Math.PI / 2, RIGHT = -Math.PI / 2, FRONT = 23.8, SIDE = 17.75;      // the walls
/** @type {Record<string, Place>} */
const PLACES = {
  board: { x: 12.4, z: -5.4, turn: -0.85, y: 3.7, out: 6.2, size: [6.4, 0.8], tag: 6.7 },
  shop: { x: -12.4, z: -5.6, turn: 0.8, y: 3, out: 6.4, size: [5.6, 0.9], tag: 6.2 },
  mail: { x: -9.8, z: 1.2, turn: 0.6, y: 2.6, out: 3.6, size: [3.2, 1.9], tag: 4.4 },
  bench: { x: 10.4, z: 3.4, turn: -0.5, y: 2, out: 4.4, size: [5.2, 2.1], tag: 3.6 },
  crew: { x: -6.6, z: 6, turn: 0.35, y: 1.3, out: 4, size: [2.7, 1.3], tag: 2.6 },
  build: { x: 7.9, z: 8, turn: -0.3, y: 1.5, out: 4.4, size: [4.2, 1.8], tag: 2.9 },
  home: { x: SIDE, z: 11.4, turn: RIGHT, y: 3.6, out: 5.6, size: [5, 0.4], tag: 5.6 },
  season: { x: SIDE, z: 17.7, turn: RIGHT, y: 3.6, out: 5.6, size: [5, 0.4], tag: 5.6 },
  sponsors: { x: -SIDE, z: 11.4, turn: LEFT, y: 3.6, out: 5.2, size: [4, 0.4], tag: 5.5 },
  pods: { x: -SIDE, z: 18, turn: LEFT, y: 2.7, out: 6.4, size: [7.4, 0.5], tag: 6 },
  leave: { x: 0, z: FRONT, turn: Math.PI, y: 3, out: 5.5, size: [4, 0.5], tag: 6.2 },
};
const START = [1.5, 16];                   // where you come in

/** Camera places that aren't one of the above: [position, look at]. shops and races are for the tour.
 * @type {Record<string, [number, number, number][]>} */
const VIEWS = {
  pod: [[0, 7.4, 19.5], [0, 3.1, -2]],
  shops: [[1.5, 4.6, 9.5], [-12, 2.7, -2.6]],
  races: [[-1.5, 4.8, 9.5], [16, 3.2, 3.4]],
};

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
const camPos = new THREE.Vector3(...VIEWS.pod[0]), camLook = new THREE.Vector3(...VIEWS.pod[1]);
const wantPos = camPos.clone(), wantLook = camLook.clone();
const inset = { left: 0, right: 0, wantLeft: 0, wantRight: 0 };        // screen width covered by panels, in pixels

let built = false;
let pod = null, stands = null, brakesOpen = 0;
const spares = new THREE.Group();
let spareModels = [];
const bays = {};                         // slot: { centre, frame material, label sign }
let testStand = null, testEngine = null;                  // the engine bench's stand and the engine on it
let credits, board, map, league;                 // painted signs
let road = false;                        // is it the tent at the track?
/** What is only there at home, and only on the road. */
const homeOnly = [], roadOnly = [];
const groups = {};                       // the places: kind to its group
let screen = null, mailLight = null, mail = -1, blink = 0;      // the computer's, and how many messages it says there are
const crates = new THREE.Group();
let sparePod = null;
const outline = new THREE.BoxHelper(new THREE.Object3D(), 0xffcf8a);
let hovered = null;
let fov = 42;

const std = (color, roughness = 0.8, metalness = 0.1) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

/** @param {THREE.Object3D} [parent] */
function box(w, h, d, material, x, y, z, parent = scene) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** A flat sign painted on a canvas. draw(g, w, h) paints it; paint(draw) paints it again. */
function sign(w, h, pixels = 96, lit = true) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * pixels); canvas.height = Math.round(h * pixels);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const material = lit ? new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }) : new THREE.MeshStandardMaterial({ map: texture, roughness: 0.9 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  return { mesh, paint(draw) { const g = canvas.getContext('2d'); g.save(); draw(g, canvas.width, canvas.height); g.restore(); texture.needsUpdate = true; } };
}
const PI2 = Math.PI * 2;
const STENCIL = '"Courier New", "Consolas", monospace';

/** A tiling texture of stains and scuffs over a base colour, with optional ribs or slab joints.
 * @param {string} base @param {any[][]} stains @param {[number, number]} repeat @param {(g: CanvasRenderingContext2D) => void} [lines] */
function surface(base, stains, repeat, lines) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  g.filter = 'blur(9px)';                 // stains have soft edges
  for (const [color, count, r] of stains) {
    g.fillStyle = color;
    for (let i = 0; i < count; i++) {
      g.globalAlpha = 0.03 + Math.random() * 0.1;
      g.beginPath(); g.ellipse(Math.random() * 512, Math.random() * 512, r * Math.random() + 1, r * Math.random() + 1, Math.random() * 3, 0, Math.PI * 2); g.fill();
    }
  }
  g.globalAlpha = 1;
  g.filter = 'none';
  lines?.(g);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, metalness: 0.05 });
}

function build() {
  built = true;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
  pmrem.dispose();
  scene.background = new THREE.Color(0x14100c);

  const before = new Set(scene.children);
  // The shell: slab floor, ribbed walls, the roof lost in the dark.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(44, 44).rotateX(-Math.PI / 2), surface('#6f675c', [['#2a221a', 90, 60], ['#a89a84', 60, 40]], [4, 4], (g) => {
    g.strokeStyle = 'rgba(20,14,10,0.55)'; g.lineWidth = 3; g.strokeRect(0, 0, 512, 512);
  }));
  floor.position.z = 6;
  floor.receiveShadow = true;
  scene.add(floor);
  const ribs = (g) => { for (let x = 0; x < 512; x += 32) { g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(x, 0, 7, 512); g.fillStyle = 'rgba(255,240,210,0.09)'; g.fillRect(x + 9, 0, 6, 512); } };
  const wall = surface('#6b5640', [['#2a1c10', 80, 50], ['#a5703f', 50, 40]], [6, 2], ribs);
  box(40, 14, 0.4, wall, 0, 7, BACK - 0.2);
  for (const side of [-1, 1]) box(0.4, 14, 40, wall, side * 18, 7, 7);
  box(40, 14, 0.4, wall, 0, 7, FRONT + 0.4);
  const steel = std(0x3a332b, 0.6, 0.5), darkSteel = std(0x211c17, 0.6, 0.5);
  for (const z of [-8, 0, 8]) { box(37, 0.5, 0.5, darkSteel, 0, 11.6, z); for (const side of [-1, 1]) box(0.5, 12, 0.5, steel, side * 17.5, 6, z); }
  // A painted bay on the floor round the pod.
  const paint = new THREE.MeshStandardMaterial({ color: 0xd9a21b, roughness: 0.9, transparent: true, opacity: 0.55 });
  for (const [w, d, x, z] of [[17, 0.18, 0, 6.6], [17, 0.18, 0, -2.6], [0.18, 9.2, -8.5, 2], [0.18, 9.2, 8.5, 2]]) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), paint);
    line.position.set(x, 0.012, z);
    scene.add(line);
  }

  homeOnly.push(...scene.children.filter((o) => !before.has(o)));
  // Lights: a work lamp over the pod (the only one with shadows), strip lights on the rack, daylight from the door behind you.
  scene.add(new THREE.HemisphereLight(0xffe6c4, 0x3a2a1c, 0.55));
  const key = new THREE.SpotLight(0xffe2b4, 900, 40, 0.75, 0.6, 2);
  key.position.set(3, 11, 7);
  key.target.position.copy(POD_AT);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.0005; key.shadow.normalBias = 0.04;
  scene.add(key, key.target);
  for (const x of [-7, 0, 7]) {
    const strip = new THREE.PointLight(0xffd9a0, 55, 14, 2);
    strip.position.set(x, 7.4, BACK + 4.4);
    scene.add(strip);
  }
  // And over the boards on the side walls and the way out, behind you as you look at the pod.
  for (const [x, z] of [[-12, 14.5], [12, 14.5], [0, 19.5]]) {
    const strip = new THREE.PointLight(0xffd9a0, 60, 16, 2);
    strip.position.set(x, 7.6, z);
    scene.add(strip);
  }
  const lamp = new THREE.MeshBasicMaterial({ color: 0xffe9c4 });
  for (const [x, z] of [[-3.5, 2], [3.5, 2]]) {
    box(3.6, 0.12, 0.5, lamp, x, 9.8, z).castShadow = false;
    box(3.9, 0.2, 0.8, darkSteel, x, 9.96, z).castShadow = false;
  }

  const lit = new Set(scene.children);
  buildRack(steel);
  homeOnly.push(...scene.children.filter((o) => !lit.has(o)));
  buildPlaces(steel, darkSteel);
  buildTent();
  outline.material.toneMapped = false;
  outline.visible = false;
  scene.add(spares, crates, outline);
}

/** The road garage: a canvas tent on the sand, open at the back to the desert. */
function buildTent() {
  const lit = new Set(scene.children);
  const sand = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), surface('#b98f5c', [['#8a6338', 90, 60], ['#dcb884', 70, 40]], [5, 5]));
  sand.position.z = 2;
  sand.receiveShadow = true;
  scene.add(sand);
  const stripes = (g) => { for (let x = 0; x < 512; x += 128) { g.fillStyle = 'rgba(150,52,30,0.8)'; g.fillRect(x, 0, 64, 512); } };
  const canvas = surface('#d8c6a0', [['#7a6040', 60, 50]], [4, 1], stripes), pole = std(0x6b4a2c, 0.9);
  for (const side of [-1, 1]) box(0.12, 9, 40, canvas, side * 18, 4.5, 7);
  box(37, 9, 0.12, canvas, 0, 4.5, FRONT + 0.4);
  for (const side of [-1, 1]) { const roof = box(19, 0.1, 38, canvas, side * 9, 10.4, 6); roof.rotation.z = side * -0.17; roof.castShadow = false; }
  for (const z of [-11, 2, 15]) for (const side of [-1, 1]) box(0.3, 9.2, 0.3, pole, side * 17.4, 4.6, z);
  for (const z of [-11, 15]) box(0.34, 12, 0.34, pole, 0, 6, z);
  const view = sign(64, 22, 24);
  view.mesh.position.set(0, 8, BACK - 12);
  view.paint((g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#7f9fb4'); sky.addColorStop(0.75, '#f0cf98'); sky.addColorStop(1, '#c99a62');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    for (const [color, base, rise, seed] of [['#c08a66', 0.74, 0.2, 3], ['#9a6242', 0.8, 0.13, 8]]) {
      g.fillStyle = String(color);
      g.beginPath(); g.moveTo(0, h);
      for (let i = 0; i <= 24; i++) for (const x of [i, i + 0.8]) g.lineTo(x / 24 * w, h * (Number(base) - Number(rise) * Math.max(0, Math.sin(i * Number(seed) * 1.7))));
      g.lineTo(w, h); g.fill();
    }
  });
  scene.add(view.mesh);
  roadOnly.push(...scene.children.filter((o) => !lit.has(o)));
  for (const o of roadOnly) o.visible = false;
}

/** The tent at the track with only these places in it, or the hangar at home (null). Call it before showSpares.
 * @param {string[] | null} places */
export function setRoad(places) {
  if (!built) build();
  const on = !!places;
  if (on === road) return;
  road = on;
  for (const o of homeOnly) o.visible = !on;
  for (const o of roadOnly) o.visible = on;
  for (const [kind, g] of Object.entries(groups)) g.visible = !places || places.includes(kind);
}

/** The spare pod you brought to a championship (a spec), on the sand to the left of yours, or null. */
export function showSparePod(spec) {
  if (sparePod) { scene.remove(sparePod.root); sparePod.dispose(); sparePod = null; }
  if (!spec) return;
  sparePod = PodFactory.buildPod(spec);
  sparePod.root.position.set(SPARE_AT.x, 0, SPARE_AT.z);
  sparePod.root.rotation.y = SPARE_AT.turn;
  for (const e of sparePod.engines) { e.group.position.y = spec.engine.bodyRadius + 0.15; e.exhaust.visible = false; }
  sparePod.cockpit.position.y = spec.cockpit.width * 0.6 + 0.1;
  sparePod.updateLinks();
  scene.add(sparePod.root);
}
/** Where it stands, and the room it takes. */
const SPARE_AT = { x: -11, z: 5, w: 13, d: 6, turn: -1.2 };

function buildRack(steel) {
  const shelf = std(0x7a5a38, 0.85), z = BACK + 0.2 + RACK_DEPTH / 2;
  const post = (x) => { for (const dz of [-1, 1]) box(0.14, 6.9, 0.14, steel, x, 3.45, z + dz * RACK_DEPTH / 2); };
  post(-RACK_WIDTH / 2); post(RACK_WIDTH / 2);
  for (const row of RACK) {
    box(RACK_WIDTH, 0.12, RACK_DEPTH, shelf, 0, row.y - 0.06, z);
    let x = -RACK_WIDTH / 2;
    for (const [slot, width, cols, rows] of row.bays) {
      const centre = new THREE.Vector3(x + width / 2, row.y + row.height / 2, z);
      if (x > -RACK_WIDTH / 2) box(0.1, row.height + 0.5, RACK_DEPTH, steel, x, row.y + row.height / 2, z);
      for (let k = 1; k < rows; k++) box(width - 0.1, 0.06, RACK_DEPTH, shelf, centre.x, row.y + (k / rows) * row.height, z);
      // The whole bay takes clicks, empty or not.
      const area = new THREE.Mesh(new THREE.BoxGeometry(width - 0.15, row.height, RACK_DEPTH), new THREE.MeshBasicMaterial({ visible: false }));
      area.position.copy(centre);
      area.userData.spot = { kind: 'slot', slot, rack: true };
      scene.add(area);
      const backing = new THREE.MeshStandardMaterial({ color: 0x2b2119, roughness: 0.95 });
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.1, row.height), backing);
      panel.position.set(centre.x, centre.y, BACK + 0.25);
      scene.add(panel);
      const label = sign(width - 0.15, 0.42);
      label.mesh.position.set(centre.x, row.y + row.height + 0.2, z + RACK_DEPTH / 2 + 0.09);
      label.mesh.userData.spot = { kind: 'slot', slot, rack: true };
      scene.add(label.mesh);
      bays[slot] = { centre, width, cols, rows, height: row.height, floor: row.y, label, area, count: 0 };
      x += width;
    }
  }
}

function buildPlaces(steel, darkSteel) {
  const place = (kind) => {
    const { x, z, turn } = PLACES[kind], g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = turn;
    g.userData.spot = { kind };
    groups[kind] = g;
    scene.add(g);
    return g;
  };
  const wood = std(0x5b3d24, 0.9);

  // Credits, painted on a sign over the rack.
  credits = sign(7.4, 1.15);
  credits.mesh.position.set(0, 8.35, BACK + 0.3);
  scene.add(credits.mesh);
  homeOnly.push(credits.mesh, box(7.7, 1.4, 0.12, darkSteel, 0, 8.35, BACK + 0.15));

  // The calendar: a chalkboard on two posts in the right-hand corner.
  const b = place('board');
  box(6.3, 4.4, 0.18, wood, 0, 3.9, -0.12, b);
  for (const x of [-2.9, 2.9]) box(0.22, 6.2, 0.22, wood, x, 3.1, -0.3, b);
  board = sign(5.9, 4);
  board.mesh.position.set(0, 3.9, 0);
  b.add(board.mesh);

  // Junk yard: a way out into the glare on the left.
  const d = place('shop');
  box(5.4, 5.6, 0.3, steel, 0, 2.8, -0.3, d);
  const glare = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.5), new THREE.MeshBasicMaterial({ color: 0xffdca0 }));
  glare.position.set(0, 2.3, -0.13);
  d.add(glare);
  // Heaps of wrecks against the light.
  const heap = new THREE.MeshBasicMaterial({ color: 0x9a6a3a });
  const pile = new THREE.Shape([[-2.1, 0], [-1.7, 0.9], [-1.1, 0.7], [-0.7, 1.5], [-0.2, 1.1], [0.4, 1.9], [0.9, 1.2], [1.3, 1.4], [2.1, 0.3], [2.1, 0]].map(([x, y]) => new THREE.Vector2(x, y)));
  const piles = new THREE.Mesh(new THREE.ShapeGeometry(pile), heap);
  piles.position.set(0, 0.06, -0.11);
  d.add(piles);
  const shopSign = sign(4.4, 0.8);
  shopSign.mesh.position.set(0, 5.1, -0.1);
  shopSign.paint((g, w, h) => plate(g, w, h, 'JUNK YARD', '#3a2413', '#ffcf8a'));
  d.add(shopSign.mesh);
  const glow = new THREE.PointLight(0xffc880, 60, 13, 2);
  glow.position.set(0, 2.6, 2);
  d.add(glow);

  // The computer, front left: a fat old screen on a steel desk.
  const t = place('mail');
  box(3, 0.16, 1.6, steel, 0, 1.75, 0, t);
  for (const x of [-1.3, 1.3]) box(0.16, 1.7, 1.3, steel, x, 0.85, 0, t);
  box(2, 1.5, 1.1, std(0xb8ab8c, 0.7, 0), 0, 2.75, -0.15, t);
  box(1.5, 0.1, 0.5, std(0x9d9176, 0.8, 0), 0, 1.88, 0.55, t);
  screen = sign(1.6, 1.1, 160);
  screen.mesh.position.set(0, 2.78, 0.42);
  t.add(screen.mesh);
  mailLight = new THREE.PointLight(0xffb84d, 0, 9, 2);
  mailLight.position.set(0, 3, 1.6);
  t.add(mailLight);
  showMail(0);

  // Workbench, front right: trims and paint.
  const w = place('bench');
  box(5, 0.22, 1.9, wood, 0, 1.75, 0, w);
  for (const x of [-2.2, 2.2]) for (const z of [-0.7, 0.7]) box(0.2, 1.7, 0.2, wood, x, 0.85, z, w);
  box(1.5, 0.7, 0.7, std(0xa8231b, 0.4, 0.4), -1.4, 2.2, 0, w);
  box(1.55, 0.08, 0.75, std(0x7a1812, 0.4, 0.4), -1.4, 2.58, 0, w);
  ['#b8261c', '#f2e6d0', '#3d7fc1', '#d9a21b'].forEach((color, i) => {
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.46, 14), std(color, 0.4, 0.3));
    can.position.set(0.1 + i * 0.5, 2.09, -0.35 + (i % 2) * 0.4);
    can.castShadow = true;
    w.add(can);
  });
  box(0.5, 0.4, 0.5, darkSteel, 2.1, 2.05, 0.3, w);

  // Engine bench, front right: a test stand bolted to the floor. showEngine puts the engine on it.
  testStand = place('build');
  for (const x of [-0.9, 0.9]) {
    box(0.22, 1.1, 1.1, standMetal, x, 0.55, 0, testStand);
    box(0.5, 0.1, 1.5, darkSteel, x, 0.05, 0, testStand);
  }
  box(2.2, 0.14, 0.3, darkSteel, 0, 0.45, 0, testStand);
  for (const [i, color] of [0x8df0a8, 0xffcf8a, 0xff7a55].entries()) box(0.12, 0.12, 0.06, new THREE.MeshBasicMaterial({ color }), 1.55 + i * 0.2, 1.32, 0.95, testStand);
  box(0.8, 0.5, 0.2, darkSteel, 1.75, 1.3, 0.8, testStand);
  box(0.1, 1.1, 0.1, darkSteel, 1.75, 0.55, 0.8, testStand);

  // Sponsors: a cork board on the wall, with letters and stickers pinned to it.
  const n = place('sponsors');
  box(4, 2.8, 0.14, wood, 0, PLACES.sponsors.y, -0.1, n);
  const cork = sign(3.7, 2.5, 120, false);
  cork.mesh.position.set(0, PLACES.sponsors.y, 0);
  cork.paint((g, w, h) => {
    g.fillStyle = '#a87b4a'; g.fillRect(0, 0, w, h);
    [['#4a5230', 0.18, 0.3, -0.05], ['#ffc928', 0.5, 0.27, 0.03], ['#a01420', 0.82, 0.31, -0.02]].forEach(([color, x, y, turn]) => {
      g.save(); g.translate(Number(x) * w, Number(y) * h); g.rotate(Number(turn));
      g.fillStyle = '#f7f3ea'; g.fillRect(-58, -62, 116, 124);
      g.fillStyle = String(color); g.fillRect(-58, -62, 116, 30);
      g.fillStyle = '#8b8272'; for (let i = 0; i < 5; i++) g.fillRect(-46, -20 + i * 15, i === 4 ? 50 : 92, 4);
      g.restore();
    });
    ['sauce', 'splint', 'sump', 'soap'].forEach((id, i) => {
      g.save(); g.translate((0.15 + i * 0.235) * w, 0.77 * h); g.rotate((i % 2 ? 1 : -1) * 0.06);
      drawSticker(g, sponsorDef(id), 96);
      g.restore();
    });
  });
  n.add(cork.mesh);

  // Pods: a roller door to the other bays, big enough for one, with a pod seen from above painted on it.
  const p = place('pods');
  box(7.4, 5.3, 0.14, darkSteel, 0, 2.65, -0.1, p);
  const door = sign(7, 4.73, 64, false);
  door.mesh.position.set(0, 2.45, 0);
  door.paint((g, w, h) => {
    g.fillStyle = '#4d5a5e'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 20) { g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, y, w, 4); g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(0, y + 5, w, 3); }
    g.fillStyle = g.strokeStyle = '#ffcf8a';
    g.lineWidth = 6;
    for (const y of [-1, 1]) {
      g.beginPath(); g.ellipse(w * 0.64, h * 0.4 + y * 46, 84, 21, 0, 0, PI2); g.fill();
      g.beginPath(); g.moveTo(w * 0.47, h * 0.4 + y * 46); g.lineTo(w * 0.33, h * 0.4 + y * 8); g.stroke();
    }
    g.beginPath(); g.ellipse(w * 0.27, h * 0.4, 58, 24, 0, 0, PI2); g.fill();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `700 44px ${STENCIL}`;
    g.fillText('BAYS', w / 2, h * 0.86);
  });
  p.add(door.mesh);

  // Pit crew: two droids waiting for work, front left.
  const k = place('crew');
  const shell = std(0xc9b48a, 0.5, 0.3), band = std(0xd8572a, 0.6, 0.2), eye = new THREE.MeshBasicMaterial({ color: 0x9fe8ff });
  for (const [x, z, size, turn] of [[-0.75, 0, 1, 0.3], [0.75, -0.3, 0.78, -0.4]]) {
    const bot = new THREE.Group();
    const round = (top, bottom, h, y, material) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, h, 18), material);
      m.position.y = y;
      m.castShadow = m.receiveShadow = true;
      bot.add(m);
    };
    round(0.42, 0.34, 0.9, 0.95, shell);
    round(0.44, 0.44, 0.12, 1.2, band);
    round(0.1, 0.1, 0.2, 1.5, darkSteel);
    round(0.5, 0.4, 0.16, 1.66, shell);
    box(0.34, 0.12, 0.06, eye, 0, 1.67, 0.46, bot);
    for (const side of [-1, 1]) {
      box(0.12, 0.6, 0.14, darkSteel, side * 0.2, 0.3, 0, bot);
      box(0.24, 0.1, 0.42, darkSteel, side * 0.2, 0.05, 0.08, bot);
      box(0.1, 0.62, 0.1, steel, side * 0.52, 0.95, 0.06, bot);
    }
    bot.position.set(x, 0, z);
    bot.rotation.y = turn;
    bot.scale.setScalar(size);
    k.add(bot);
  }

  // Home track: its map, framed on the right-hand wall.
  const h = place('home');
  box(5, 3, 0.14, wood, 0, PLACES.home.y, 0, h);
  map = sign(4.7, 2.7, 110);
  map.mesh.position.set(0, PLACES.home.y, 0.09);
  h.add(map.mesh);

  // The season: the league's table, framed next to the map.
  const s = place('season');
  box(5, 3, 0.14, wood, 0, PLACES.season.y, 0, s);
  league = sign(4.7, 2.7, 110);
  league.mesh.position.set(0, PLACES.season.y, 0.09);
  s.add(league.mesh);

  // The way out: a door in the front wall, daylight through its window.
  const o = place('leave');
  box(3.9, 5.3, 0.3, darkSteel, 0, 2.65, 0, o);
  box(3.3, 4.8, 0.12, std(0x7a3a1c, 0.6, 0.3), 0, 2.4, 0.16, o);
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.1), new THREE.MeshBasicMaterial({ color: 0xffdca0 }));
  pane.position.set(0, 3.5, 0.24);
  o.add(pane);
  box(0.7, 0.1, 0.16, std(0xc9b48a, 0.4, 0.6), 1.05, 2.1, 0.28, o);
  const out = sign(3.3, 0.6);
  out.mesh.position.set(0, 5.6, 0.1);
  out.paint((g, w, h) => plate(g, w, h, 'MAIN MENU', '#3a2413', '#ffcf8a'));
  o.add(out.mesh);
}

function plate(g, w, h, text, back, front) {
  g.fillStyle = back; g.fillRect(0, 0, w, h);
  g.fillStyle = front;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  let size = h * 0.72;
  do { g.font = `700 ${size}px ${STENCIL}`; size -= 1; } while (g.measureText(text).width > w * 0.94 && size > 8);
  g.fillText(text, w / 2, h * 0.54);
}

/** The computer's screen: what it is for, or an envelope on a bright screen that blinks while there are messages. */
export function showMail(count) {
  if (!screen || count === mail) return;
  mail = count;
  screen.paint((g, w, h) => {
    g.fillStyle = count ? '#ffb84d' : '#0d1f16'; g.fillRect(0, 0, w, h);
    g.fillStyle = count ? '#1c130b' : '#8df0a8'; g.textAlign = 'center';
    g.font = `700 34px ${STENCIL}`; g.fillText(count ? `${count} WAITING` : 'THE MAKERS', w / 2, count ? 162 : 58);
    if (count) {
      g.strokeStyle = '#1c130b'; g.lineWidth = 7; g.lineJoin = 'round';
      g.strokeRect(w / 2 - 66, 26, 132, 88);
      g.beginPath(); g.moveTo(w / 2 - 66, 26); g.lineTo(w / 2, 78); g.lineTo(w / 2 + 66, 26); g.stroke();
      return;
    }
    g.fillRect(24, 76, w - 48, 3);
    g.font = `400 22px ${STENCIL}`; g.fillText('showrooms & parts', w / 2, 112);
    g.fillText(`${ROOM_IDS.length} makers online_`, w / 2, 144);
  });
}

/** The credits sign. */
export function showSign(text) { credits?.paint((g, w, h) => plate(g, w, h, text, '#1c130b', '#ffcf8a')); }

/** The calendar's board: a heading, and a line of chalk for each event to come: { text, how, state: 'done' | 'now' | '', scores }. */
export function showBoard({ title, rows }) {
  board?.paint((g, w, h) => {
    g.fillStyle = '#1d2a22'; g.fillRect(0, 0, w, h);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ffcf8a'; g.font = `700 34px ${STENCIL}`;
    g.fillText(title, w / 2, 28);
    g.fillRect(24, 50, w - 48, 2);
    const step = (h - 62) / rows.length, size = Math.min(21, step * 0.7);     // near the end of a season there are few left
    rows.forEach(({ text, how, state, scores }, i) => {
      const y = 58 + step * (i + 0.5);
      g.fillStyle = state === 'now' ? '#ffcf8a' : state === 'done' ? '#6f8374' : scores ? '#fff6e4' : '#a9b8ab';
      g.font = `${scores ? 700 : 400} ${size}px ${STENCIL}`;
      g.textAlign = 'left';
      g.fillText(text, 22, y, w - 170);
      g.textAlign = 'right';
      g.fillText(how, w - 22, y, 120);
    });
  });
}

/** The season's sign: a heading and rows of [place, name, points], yours marked with me. */
export function showSeason({ name, rows, foot }) {
  league?.paint((g, w, h) => {
    g.fillStyle = '#1c130b'; g.fillRect(0, 0, w, h);
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    g.fillStyle = '#ffcf8a';
    g.font = `700 30px ${STENCIL}`;
    g.fillText(name, w / 2, 28, w - 20);
    g.fillRect(20, 50, w - 40, 2);
    g.font = `400 24px ${STENCIL}`;
    rows.forEach(({ place, who, points, me }, i) => {
      const y = 74 + i * 32;
      g.fillStyle = me ? '#ffcf8a' : '#cfc4b0';
      g.textAlign = 'left';
      g.fillText(`${place}.`, 26, y);
      g.fillText(who, 76, y, w - 190);
      g.textAlign = 'right';
      g.fillText(String(points), w - 26, y);
    });
    g.textAlign = 'center';
    g.fillStyle = '#fff6e4';
    g.font = `700 22px ${STENCIL}`;
    g.fillText(foot, w / 2, h - 22, w - 20);
  });
}

/** The home track's map: points is its centreline [[x, y], ...], or null before one is picked. */
export function showMap({ name, points, open, lines }) {
  map?.paint((g, w, h) => {
    g.fillStyle = '#d9c7a0'; g.fillRect(0, 0, w, h);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#3a2413';
    g.font = `700 32px ${STENCIL}`;
    g.fillText(name, w / 2, 30, w - 20);
    if (points) {
      const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
      const minX = Math.min(...xs), minY = Math.min(...ys), spanX = Math.max(...xs) - minX || 1, spanY = Math.max(...ys) - minY || 1;
      const s = Math.min((w - 60) / spanX, (h - 125) / spanY);
      g.beginPath();
      for (const [x, y] of points) g.lineTo(w / 2 + (x - minX - spanX / 2) * s, h / 2 - 5 + (y - minY - spanY / 2) * s);
      if (!open) g.closePath();
      g.lineJoin = g.lineCap = 'round';
      g.strokeStyle = '#8a4b2a'; g.lineWidth = 13; g.stroke();
      g.strokeStyle = '#f2e6d0'; g.lineWidth = 6; g.stroke();
    }
    g.font = `700 24px ${STENCIL}`;
    lines.forEach((line, i) => g.fillText(line, w / 2, h - 24 - (lines.length - 1 - i) * 28, w - 20));
  });
}

/** Puts a pod (a spec) on the stands. */
export function showPod(spec) {
  if (!built) build();
  if (pod) { scene.remove(pod.root, stands); pod.dispose(); stands.traverse((o) => o.geometry?.dispose()); }
  pod = PodFactory.buildPod(spec);
  pod.root.position.copy(POD_AT);
  pod.root.rotation.y = POD_TURN;
  for (const e of pod.engines) { e.group.position.y = HOVER; e.exhaust.visible = false; }
  pod.cockpit.position.y = HOVER * 0.92;
  pod.updateLinks();
  pod.root.userData.spec = spec;
  measurePod(spec);
  scene.add(pod.root);
  // Trestles under both engines and the cockpit.
  stands = new THREE.Group();
  const trestle = (x, z, top, width) => {
    box(0.25, 0.16, width, standMetal, x, top - 0.08, z, stands);
    for (const dz of [-1, 1]) for (const dx of [-1, 1]) {
      const leg = box(0.1, top, 0.1, standMetal, x + dx * 0.22, top / 2, z + dz * width * 0.4, stands);
      leg.rotation.z = dx * 0.22;
    }
  };
  const e = spec.engine, c = spec.cockpit;
  for (const engine of pod.engines) for (const dx of [-0.25, 0.22]) trestle(engine.base.x + e.length * dx, engine.base.z, HOVER - e.bodyRadius, 1.1);
  for (const dx of [-0.2, 0.2]) trestle(pod.cockpitBase.x + c.length * dx, 0, HOVER * 0.92 - c.width * 0.6, 1.3);
  stands.position.copy(POD_AT);
  stands.rotation.y = POD_TURN;
  scene.add(stands);
  brakesOpen = 1;                         // the air brakes and vents fold shut after a rebuild: something to look at
}
const standMetal = std(0xc8641e, 0.6, 0.3);

/** Puts an engine on the test stand: { part, build? } (garage.js), or null for none. */
export function showEngine(item) {
  if (!built) build();
  const key = item ? `${item.part}/${item.build?.turbine.part}` : null;
  if (testEngine?.key === key) return;
  if (testEngine) { testStand.remove(testEngine.model.root); testEngine.model.dispose(); testEngine = null; }
  if (!item) return;
  const model = PodFactory.buildPart('engines', item.part, item.build);
  const size = new THREE.Box3().setFromObject(model.root).getSize(new THREE.Vector3()), scale = Math.min(0.72, 3.9 / size.x);
  model.root.scale.setScalar(scale);
  model.root.position.y = 1.1 + size.y * scale / 2;
  testStand.add(model.root);
  testEngine = { key, model };
}
/** Is the stand in the room? Not while its engine is in pieces on the bench (benchView.js), or the bench is shut. */
export function showStand(there) { if (testStand) testStand.visible = there; }

/** Fills the racks, or the crates on the road: items is every spare there, each { id, slot, part }. */
export function showSpares(items) {
  if (!built) build();
  hovered = null;
  outline.visible = false;
  for (const m of spareModels) { spares.remove(m.root); m.dispose(); }
  spareModels = [];
  for (const o of [...crates.children]) { crates.remove(o); /** @type {any} */ (o).geometry.dispose(); }
  if (road) { items.slice(0, CRATES).forEach(onCrate); return; }
  for (const [slot, name] of SLOTS) {
    const bay = bays[slot];
    if (!bay) continue;
    const mine = items.filter((it) => it.slot === slot);
    bay.count = mine.length;
    bay.name = name;
    paintLabel(bay);
    const long = bay.rows > 1, cols = Math.max(1, Math.min(bay.cols, long ? bay.cols : mine.length));
    const room = { x: (bay.width - 0.3) / bay.cols, y: bay.height / bay.rows };
    mine.slice(0, bay.cols * bay.rows).forEach((item, i) => {
      const model = PodFactory.buildPart(slot, item.part, item.build);
      model.root.rotation.y = long ? -0.12 : slot === 'airBrakes' ? 0.9 : ['flaps', 'fins'].includes(slot) ? 0.25 : -0.8;
      // Scaled to fit its place on the shelf, standing on it.
      const size = new THREE.Box3().setFromObject(model.root).getSize(new THREE.Vector3());
      model.root.scale.setScalar(Math.min(1.25, room.x * 0.92 / size.x, room.y * 0.84 / size.y, RACK_DEPTH / size.z));
      const bounds = new THREE.Box3().setFromObject(model.root);
      const middle = bounds.getCenter(new THREE.Vector3());
      const col = i % cols, shelf = Math.floor(i / cols);
      model.root.position.set(bay.centre.x + (col - (cols - 1) / 2) * room.x - middle.x, bay.floor + shelf * room.y + (shelf ? 0.03 : 0) - bounds.min.y, bay.centre.z - middle.z);
      model.root.userData.spot = { kind: 'slot', slot, item: item.id };
      spares.add(model.root);
      spareModels.push(model);
    });
  }
}

const CRATES = 6, CRATE = { gap: 3.1, w: 2.7, h: 1, d: 2, z: -7.5 };
const crateWood = std(0x7a5a38, 0.9);
/** A packed part on a crate of its own, in a row behind your pod. */
function onCrate(item, i, all) {
  const x = 3 + (i - (all.length - 1) / 2) * CRATE.gap, model = PodFactory.buildPart(item.slot, item.part, item.build);
  box(CRATE.w, CRATE.h, CRATE.d, crateWood, x, CRATE.h / 2, CRATE.z, crates);
  const size = new THREE.Box3().setFromObject(model.root).getSize(new THREE.Vector3());
  model.root.scale.setScalar(Math.min(1.25, CRATE.w * 0.95 / size.x, 2 / size.y, CRATE.d / size.z));
  const bounds = new THREE.Box3().setFromObject(model.root), middle = bounds.getCenter(new THREE.Vector3());
  model.root.position.set(x - middle.x, CRATE.h - bounds.min.y, CRATE.z - middle.z);
  model.root.userData.spot = { kind: 'slot', slot: item.slot, item: item.id };
  spares.add(model.root);
  spareModels.push(model);
}

function paintLabel(bay) {
  bay.label.paint((g, w, h) => plate(g, w, h, `${bay.name}${bay.count ? ` x${bay.count}` : ''}`.toUpperCase(), '#2a1d12', bay.count ? '#ffcf8a' : '#8f7250'));
}

/** Where you stand for a place, facing it: [x, y, z] and what you look at. @returns {[number, number, number][]} */
function before(kind) {
  const { x, z, y, turn, out } = PLACES[kind];
  return [[x + Math.sin(turn) * out, EYE, z + Math.cos(turn) * out], [x, y, z]];
}

/** Puts you where you come in, or in front of a place (unless you are there already: near is close enough). */
export function stand(kind = null, near = 0) {
  /** @type {[number, number, number][]} */
  const [at, to] = PLACES[kind] ? before(kind) : [[START[0], EYE, START[1]], [POD_AT.x, 2.2, POD_AT.z]];
  if (Math.hypot(walker.x - at[0], walker.z - at[2]) < near) return;
  const { yaw, pitch } = looking(at, to);
  placeWalker(at[0], at[2], yaw, pitch);
}

/** What you can't walk through: the walls, the rack, the places that are there and your pod. On the road the crates and the spare pod too. */
export function solids() {
  /** @type {import('./hangarWalk.js').Solid[]} */
  const things = Object.entries(PLACES).filter(([kind]) => groups[kind].visible).map(([, { x, z, turn, size: [w, d] }]) => ({ x, z, w, d, turn }));
  const depth = 0.3 + RACK_DEPTH;
  things.push({ x: 0, z: BACK - 5, w: 60, d: 10 }, { x: 0, z: FRONT + 5, w: 60, d: 10 });
  if (!road) things.push({ x: 0, z: BACK + depth / 2, w: RACK_WIDTH + 0.2, d: depth });
  for (const { position: { x, z } } of crates.children) things.push({ x, z, w: CRATE.w, d: CRATE.d });
  if (sparePod) things.push(SPARE_AT);
  for (const side of [-1, 1]) {
    things.push({ x: side * (SIDE + 5), z: 6, w: 10, d: 60 });
    for (const z of [-8, 0, 8]) things.push({ x: side * 17.5, z, w: 0.5, d: 0.5 });
  }
  return things.concat(podSolids);
}
let podSolids = [];

/** Your pod on its stands as three boxes: the engines, the cockpit, and the tethers between them. */
function measurePod(spec) {
  const { engine: e, cockpit: c } = spec, back = pod.engines[1].base.x - e.length / 2, cx = pod.cockpitBase.x, nose = cx + c.length / 2;
  const on = (x, w, d) => ({ x: POD_AT.x + x * Math.cos(POD_TURN), z: POD_AT.z - x * Math.sin(POD_TURN), w, d, turn: POD_TURN });
  podSolids = [on(pod.engines[1].base.x, e.length, 2 * (Math.abs(pod.engines[1].base.z) + e.bodyRadius)), on(cx, c.length, c.width * 1.3)];
  if (back > nose) podSolids.push(on((back + nose) / 2, back - nose, 1.6));
}

/** On foot, the camera is your eyes. Coming off a panel it gets there in a moment. */
let onFoot = false, settled = 0;
export function walk(on) {
  if (on && !onFoot) settled = 0;
  onFoot = on;
}

/** Where the camera goes: 'pod', another of VIEWS, or a place. */
export function lookAt(view) {
  const [at, to] = PLACES[view] ? before(view) : VIEWS[view];
  wantPos.set(...at);
  wantLook.set(...to);
}
export function snap() { if (onFoot) { settled = 1; followWalker(); } camPos.copy(wantPos); camLook.copy(wantLook); inset.left = inset.wantLeft; inset.right = inset.wantRight; }

/** How much of the screen the panels cover, so the view is centred in what is left. */
export function setInset(left, right) { inset.wantLeft = left; inset.wantRight = right; }

const ray = new THREE.Raycaster(), pointer = new THREE.Vector2(), local = new THREE.Vector3();

/** What is under a point on the screen, no further off than reach: a spot, or null. */
export function spotAt(x, y, reach = Infinity) {
  if (!built || !pod) return null;
  pointer.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2);
  ray.setFromCamera(pointer, camera);
  for (const hit of ray.intersectObjects(scene.children.filter((o) => o.visible), true)) {
    if (hit.object === outline) continue;
    if (hit.distance > reach) return null;
    let slot = null;
    for (let o = hit.object; o; o = o.parent) {
      if (o.userData.spot) {
        // The bay's own click area is in front of the parts standing in it: a part wins.
        if (o === bays[o.userData.spot.slot]?.area) {
          const on = ray.intersectObjects(spareModels.map((m) => m.root), true)[0];
          for (let p = on?.object; p; p = p.parent) if (p.userData.spot) return { spot: p.userData.spot, object: p };
        }
        return { spot: o.userData.spot, object: o };
      }
      slot ??= o.userData.slot ?? null;
      if (o === pod.root) return { spot: { kind: 'slot', slot: slot ?? podSlot(hit) }, object: slot ? hit.object : hit.object.parent };
    }
    return null;                                    // a wall or the floor
  }
  return null;
}

const REACH = 8.5, POD_REACH = 7;          // how close you have to be to use a place, and a part of the pod
/**
 * What is in front of you on foot: what the middle of the screen is on, or failing that the part of the pod or the place
 * nearest to it, so that nobody has to aim well with a stick.
 */
export function aim() {
  const on = spotAt(innerWidth / 2, innerHeight / 2, REACH);
  if (on || !pod) return on;
  camera.getWorldDirection(gaze);
  let best = null, least = 1;
  // off: how far from the middle, against how far it may be.
  const consider = (spot, object, reach, wide) => {
    local.sub(camera.position);
    const off = local.angleTo(gaze) / wide;
    if (local.length() < reach && off < least) { least = off; best = { spot, object }; }
  };
  for (const [slot, p] of Object.entries(anchors())) {
    pod.root.localToWorld(local.set(...p));
    consider({ kind: 'slot', slot }, null, POD_REACH, 0.2);
  }
  for (const o of scene.children) {
    const kind = o.userData.spot?.kind, at = PLACES[kind];
    if (!at || !o.visible) continue;
    local.set(at.x, at.y, at.z);
    consider({ kind }, o, REACH, 0.55);
  }
  return best;
}
const gaze = new THREE.Vector3();

/** Which slot a piece of the pod without its own tag belongs to: along an engine it goes nozzle, body, compressor, intake. */
function podSlot(hit) {
  const spec = pod.root.userData.spec;
  for (const engine of pod.engines) {
    for (let o = hit.object; o; o = o.parent) if (o === engine.group) {
      const e = spec.engine, x = engine.group.worldToLocal(local.copy(hit.point)).x;
      if (x < -e.length / 2 + e.nozzleLength) return 'nozzle';
      if (x > e.length / 2 - 0.55) return 'intakes';
      return x > e.length * 0.1 ? 'compressor' : 'engines';
    }
  }
  return 'hull';
}

/** Draws a frame round whatever the mouse is over (from spotAt), or takes it away. */
export function hover(found) {
  const object = found?.object ?? null;
  if (object === hovered) return;
  hovered = object;
  outline.visible = !!object;
  if (object) outline.setFromObject(object);
}

/** Points on the pod its slot tags hang from, in pod space. The near engine carries the engine tags. */
/** @returns {Record<string, [number, number, number]>} */
function anchors() {
  const { engine: e, cockpit: c, fins } = pod.root.userData.spec;
  const near = pod.engines[1].base, back = near.x - e.length / 2, front = near.x + e.length / 2, R = e.bodyRadius;
  const cx = pod.cockpitBase.x;
  return {
    intakes: [front, HOVER, near.z + R * 0.6],
    compressor: [back + e.length * 0.66, HOVER + R, near.z],
    engines: [back + e.length * 0.5, HOVER, near.z + R],
    flaps: [back + e.length * 0.58, HOVER - R * 0.6, near.z + R * 0.8],
    airBrakes: [back + e.nozzleLength + 1.8 * fins.size + 0.4, HOVER + R * 0.8, near.z + R * 0.6],
    fins: [back + e.nozzleLength + 0.6, HOVER, near.z + R + (fins.layout === 'none' ? 0 : 0.7)],
    nozzle: [back + 0.2, HOVER + R * 0.4, near.z],
    hull: [cx + c.length * 0.1, HOVER + c.width * 0.7, 0],
    water: [cx - c.length * 0.1, HOVER * 0.75, 0],
    tank: [cx - c.length * 0.35, HOVER * 0.85, c.width * 0.8],
  };
}

const project = (v) => {
  v.project(camera);
  return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, front: v.z < 1 };
};
/** Screen positions for the tags: { slot or place: { x, y, front } }. */
export function tagPoints() {
  const out = {};
  if (!pod) return out;
  const v = new THREE.Vector3();
  for (const [slot, p] of Object.entries(anchors())) out[slot] = project(pod.root.localToWorld(v.set(...p)));
  for (const [kind, { x, z, tag }] of Object.entries(PLACES)) out[kind] = project(v.set(x, tag, z));
  return out;
}

/** Points the camera's wishes at what your eyes see. */
function followWalker() {
  wantPos.set(walker.x, EYE, walker.z);
  const flat = Math.cos(walker.pitch);
  wantLook.set(-Math.sin(walker.yaw) * flat, Math.sin(walker.pitch), -Math.cos(walker.yaw) * flat).multiplyScalar(8).add(wantPos);
}

const WALK_FOV = 58, SETTLE = 0.45;        // seconds from a panel's view back to your own eyes
/** Moves the camera and draws the hangar. */
export function drawHangar(dt) {
  if (!pod) return;
  let ease = 1 - Math.exp(-5 * dt);
  // On foot nothing may lag behind the stick, once the camera is there.
  if (onFoot) { followWalker(); settled = Math.min(1, settled + dt / SETTLE); ease = Math.max(ease, settled ** 3); }
  camPos.lerp(wantPos, ease);
  camLook.lerp(wantLook, ease);
  inset.left += (inset.wantLeft - inset.left) * ease;
  inset.right += (inset.wantRight - inset.right) * ease;
  const w = innerWidth, h = innerHeight;
  camera.aspect = w / h;
  // A narrower gap between the panels: a wider lens, so the same things stay in view.
  const free = Math.max(0.35, (w - inset.left - inset.right) / w);
  const wide = Math.min(66, 2 * Math.atan(Math.tan(0.367) * Math.max(1, (inset.wantLeft ? 1.45 : 1.75) / (camera.aspect * free))) * 180 / Math.PI);
  fov += ((onFoot ? WALK_FOV : wide) - fov) * ease;
  camera.fov = fov;
  camera.setViewOffset(w, h, (inset.right - inset.left) / 2, 0, w, h);      // also updates the projection
  camera.position.copy(camPos);
  camera.lookAt(camLook);
  camera.updateMatrixWorld();
  if (brakesOpen > 0) {
    brakesOpen = Math.max(0, brakesOpen - dt * 1.6);
    for (const e of pod.engines) for (const hinge of e.airBrakes) hinge.rotation.z = -brakesOpen * PodFactory.AIR_BRAKE_SWING;
    for (const e of pod.engines) e.vents?.set(brakesOpen, 0);
  }
  if (screen) {
    blink = mail ? (blink + dt) % 1.2 : 0;
    const on = blink < 0.8;
    screen.mesh.material.color.setScalar(on ? 1 : 0.35);
    mailLight.intensity = mail && on ? 30 : 0;
  }
  renderer.render(scene, camera);
}
