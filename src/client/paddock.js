/**
 * The people at a track on race day: a crowd along the road by the start, and everybody's tent in a row on the nearest
 * clear ground, with their machines in front. Any track can have them: they find their own place.
 *
 * Looks only. The simulation knows nothing about them, and they stand clear of the road.
 */
import * as THREE from 'three';
import { WALL_PLATEAU } from '../shared/config.js';
import { track, trackInfo, wallAt, wrapIndex, startIndex, nearestGlobal } from '../shared/track.js';
import { seededRandom } from '../shared/utils.js';
import { scene, heightAt } from './scene.js';
import { PodFactory } from './podFactory.js';
import { std, mesh, box, board, words, pilot, strike, steel } from './stagecraft.js';

const GAP = 27, WIDE = 22, DEEP = 16, HIGH = 8, RISE = 3.4;     // from one tent to the next, and a tent: across, front to back, to the eaves, eaves to ridge
const YARD = 24;                         // clear ground in front of the tents
const CLEAR = 6;                         // units between all of it and the nearest rock or barrier
const SPOTS = 130, IN_SPOT = 4;          // the crowd stands in small groups
const PERSON = 1.35;                     // people are drawn a little large, to be seen beside the machines
const OVERALLS = { base: '#5a5040', accent: '#d8692a' };

const yard = new THREE.Group(), crowd = new THREE.Group(), onGrid = new THREE.Group();
scene.add(yard, crowd, onGrid);
let row = [];                            // the tents: [{ key, x, model, spec, wide }], x along the row
let crowdFor = null, place = null, placeFor = null;
const turn = new THREE.Object3D(), tint = new THREE.Color();

/** How far beyond the road's edge the scenery takes up: a canyon's rim, or a barrier. */
const edging = () => (inCanyon() ? 9 + WALL_PLATEAU : 8);
const inCanyon = () => (trackInfo.look.walls ?? 'canyon') === 'canyon';

/* ---------- Where ---------- */

/** The nearest level ground to the start that this many tents fit on: { x, z, angle, side }, facing the road. Kept until the track or the number changes. */
function findPlace(count) {
  if (placeFor === `${trackInfo.id} ${count}`) return place;
  placeFor = `${trackInfo.id} ${count}`;
  const long = (count - 1) * GAP + WIDE, deep = DEEP + YARD, start = track.pts[startIndex], tries = [];
  for (let k = -100; k <= 100; k += 10) for (const side of [-1, 1]) for (let further = 0; further <= 240; further += 24) {
    const i = wrapIndex(startIndex + k), p = track.pts[i], off = side * (wallAt(track, i, side) + edging() + CLEAR + deep / 2 + further);
    const x = p.x + p.nx * off, z = p.y + p.ny * off;
    tries.push({ x, z, angle: p.angle, side, far: Math.hypot(x - start.x, z - start.y) });
  }
  tries.sort((a, b) => a.far - b.far);
  const spots = [];
  for (let a = 0; a <= 8; a++) for (const b of [-0.5, 0, 0.5]) spots.push([(a / 8 - 0.5) * long, b * deep]);
  const world = (t, [along, out]) => [t.x + Math.cos(t.angle) * along - Math.sin(t.angle) * out, t.z + Math.sin(t.angle) * along + Math.cos(t.angle) * out];
  const offRoad = (x, z) => { const { route, index, distance } = nearestGlobal(x, z); return distance > Math.max(route.edgeN[index], route.edgeP[index]) + edging() + CLEAR; };
  const level = (x, z) => { const y = heightAt(x, z); return y != null && y < 1; };
  const fits = tries.filter((t) => spots.every((spot) => offRoad(...world(t, spot))));
  place = fits.find((t) => spots.every((spot) => level(...world(t, spot)))) ?? fits[0] ?? tries.at(-1);
  return place;
}

/** A point of the paddock in the world. x: along the row, y: up, z: out in front of it. */
export const inPaddock = (x, y, z, out = new THREE.Vector3()) => yard.localToWorld(out.set(x, y, z));

/* ---------- Tents ---------- */

/** Striped canvas in somebody's colour. */
function canvas(colour) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 8;
  const g = c.getContext('2d');
  g.fillStyle = '#e9dcbd'; g.fillRect(0, 0, 512, 8);
  g.fillStyle = colour;
  for (let x = 0; x < 512; x += 64) g.fillRect(x, 0, 32, 8);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.95, side: THREE.DoubleSide });
}

/** One tent, open to +z: a board with the name on, a bench at the back and fuel drums. */
function tent({ name, number, spec }) {
  const g = new THREE.Group(), { base, accent } = spec.livery, cloth = canvas(base), pole = std(0x6b4a2c, 0.9), slope = Math.hypot(WIDE / 2, RISE);
  for (const s of [-1, 1]) {
    const roof = mesh(new THREE.PlaneGeometry(slope + 0.6, DEEP + 1).rotateX(-Math.PI / 2), cloth, s * WIDE / 4, HIGH + RISE / 2, 0, g);
    roof.rotation.z = -s * Math.atan2(RISE, WIDE / 2);
    mesh(new THREE.PlaneGeometry(DEEP * 0.62, HIGH).rotateY(Math.PI / 2), cloth, s * WIDE / 2, HIGH / 2, -DEEP * 0.19, g);
    for (const z of [-DEEP / 2, DEEP / 2]) box(0.4, HIGH, 0.4, pole, s * WIDE / 2, HIGH / 2, z, g);
  }
  mesh(new THREE.PlaneGeometry(WIDE, HIGH), cloth, 0, HIGH / 2, -DEEP / 2, g);
  const gable = new THREE.Shape([[-WIDE / 2, 0], [WIDE / 2, 0], [0, RISE]].map(([x, y]) => new THREE.Vector2(x, y)));
  mesh(new THREE.ShapeGeometry(gable), new THREE.MeshStandardMaterial({ color: 0xe9dcbd, roughness: 0.95, side: THREE.DoubleSide }), 0, HIGH, -DEEP / 2, g);
  board(WIDE * 0.72, 2, (c, w, h) => {
    c.fillStyle = base; c.fillRect(0, 0, w, h);
    const ink = `#${tint.set(accent).getHexString()}`;
    c.strokeStyle = ink; c.lineWidth = 8; c.strokeRect(10, 10, w - 20, h - 20);
    words(c, `${number}  ${name.toUpperCase()}`, w, h, ink);
  }, 0, HIGH + 0.1, DEEP / 2 + 0.36, g);
  box(WIDE * 0.72, 2, 0.1, pole, 0, HIGH + 0.1, DEEP / 2 + 0.28, g);
  box(4.5, 0.3, 1.6, pole, -WIDE / 2 + 3, 2.4, -DEEP / 2 + 1.6, g);
  for (const x of [-1.9, 1.9]) box(0.25, 2.4, 1.4, pole, -WIDE / 2 + 3 + x, 1.2, -DEEP / 2 + 1.6, g);
  box(1.8, 1, 1, std(0xa8321f, 0.5, 0.3), -WIDE / 2 + 3, 3, -DEEP / 2 + 1.6, g);
  const drum = std(0xd8692a, 0.6, 0.3);
  for (const [x, z, paint] of [[1.6, 1.4, steel], [3.3, 1.4, drum], [1.6, 3.2, steel]]) mesh(new THREE.CylinderGeometry(0.75, 0.75, 2.1, 14), paint, WIDE / 2 - Number(x), 1.05, -DEEP / 2 + Number(z), g);
  return g;
}

/** Arms, as radians [forwards, sideways] of each: hanging, folded, at work on something in front, waving. */
const POSES = { stand: [[0, -2.85], [0, 2.85]], fold: [[2.2, -0.25], [2.2, 0.25]], work: [[1.5, 0], [1.5, 0]], wave: [[0, -2.85], [0, 0.35]] };
/** Somebody at the track, facing +z. */
export function person(livery, pose = 'stand') {
  const { g, arms } = pilot(livery, false);
  arms.forEach((arm, k) => arm.rotation.set(POSES[pose][k][0], 0, -POSES[pose][k][1] || 0));
  g.scale.setScalar(PERSON);
  return g;
}

/** A machine standing on the ground with its engines off, nose to +z, its middle over 0, 0. */
function parked(spec) {
  const model = PodFactory.buildPod(spec, { textureSize: 512, race: true });
  for (const e of model.engines) { e.group.position.y = spec.engine.bodyRadius + 0.15; e.exhaust.visible = false; }
  model.cockpit.position.y = spec.cockpit.width * 0.6 + 0.1;
  model.updateLinks();
  const { min, max } = new THREE.Box3().setFromObject(model.root);
  model.root.rotation.y = -Math.PI / 2;
  model.root.position.set(0, 0, -(min.x + max.x) / 2);
  return { model, wide: Math.max(-min.z, max.z) };
}

/**
 * Puts up the tents, and a machine, its pilot and a mechanic at each. field: [{ key, name, number, spec }], from one end of the row to the other.
 */
export function openPaddock(field) {
  closePaddock();
  const at = findPlace(field.length);
  yard.position.set(at.x, 0, at.z);
  // Facing the road: the row runs along it, whichever side it is on.
  yard.rotation.y = -at.angle + (at.side > 0 ? Math.PI : 0);
  row = field.map((e, i) => {
    const x = (i - (field.length - 1) / 2) * GAP, own = new THREE.Group(), { model, wide } = parked(e.spec);
    own.position.set(x, 0, -YARD / 2);
    own.add(tent(e));
    const spot = new THREE.Group();
    spot.position.z = 5;
    spot.add(model.root);
    own.add(spot);
    const put = (who, px, pz, turned) => { who.position.set(px, 0, pz); who.rotation.y = turned; own.add(who); };
    put(person(e.spec.livery, i % 2 ? 'fold' : 'stand'), wide + 1.6, 12.5, i % 2 ? -0.3 : 0.25);
    put(person(OVERALLS, 'work'), -wide - 1.1, 6, Math.PI / 2);
    yard.add(own);
    return { key: e.key, x, model, spec: e.spec, wide };
  });
  yard.updateMatrixWorld(true);
}

/** Where somebody's tent is along the row. */
export const tentOf = (key) => row.find((e) => e.key === key)?.x ?? 0;
/** The ends of the row. */
export const rowEnds = () => [row[0]?.x ?? 0, row.at(-1)?.x ?? 0];
/** The middle of each engine of the machine at somebody's tent, in the world. */
export function enginesAt(key) {
  const { model } = row.find((e) => e.key === key);
  return model.engines.map((e) => e.group.getWorldPosition(new THREE.Vector3()));
}

/** Is there nothing in the way between two points in the world? */
export function inSight(from, to) {
  for (let k = 0.05; k < 0.95; k += 0.09) {
    const x = from.x + (to.x - from.x) * k, z = from.z + (to.z - from.z) * k;
    if ((heightAt(x, z) ?? 0) > from.y + (to.y - from.y) * k) return false;
  }
  return true;
}

/** The pilots stand beside their machines on the grid. pods: whose machines are there. */
export function standBeside(pods) {
  leaveGrid();
  for (const pod of pods) {
    const who = person(pod.spec.livery, pod.id % 2 ? 'wave' : 'stand'), p = track.pts[startIndex], side = (pod.x - p.x) * p.nx + (pod.y - p.y) * p.ny > 0 ? 1 : -1;
    who.position.set(pod.x + p.nx * side * 5.4 + p.tx * 3, 0, pod.y + p.ny * side * 5.4 + p.ty * 3);
    who.rotation.y = -pod.heading + Math.PI / 2 - side * 0.35;
    onGrid.add(who);
  }
}
export function leaveGrid() { strike(onGrid); }

/** Takes the machines and the tents away: the models take room on the graphics card. */
export function closePaddock() {
  for (const { model } of row) { model.root.removeFromParent(); model.dispose(); }
  row = [];
  strike(yard);
}

/* ---------- The crowd ---------- */

/** People along both sides of the road by the start, up on the rocks or behind the barrier. They stay for the race. */
export function gatherCrowd() {
  if (crowdFor === trackInfo.id) return;
  sendCrowdHome();
  crowdFor = trackInfo.id;
  const random = seededRandom(7), between = (a, b) => a + (b - a) * random(), canyon = inCanyon(), people = [];
  scene.updateMatrixWorld(true);
  for (let i = 0; i < SPOTS; i++) {
    const index = wrapIndex(startIndex + Math.round(between(-60, 90))), p = track.pts[index], side = i % 2 ? 1 : -1;
    const off = side * (wallAt(track, index, side) + (canyon ? between(12, 22) : between(5, 14))), x = p.x + p.nx * off, z = p.y + p.ny * off;
    const { route, index: near, distance } = nearestGlobal(x, z), y = heightAt(x, z);
    if (distance < Math.max(route.edgeN[near], route.edgeP[near]) + 3 || y == null || y > 30) continue;
    for (let n = 0; n < IN_SPOT; n++) people.push([x + between(-1.6, 1.6), y, z + between(-1.6, 1.6)]);
  }
  const cloth = new THREE.MeshStandardMaterial({ roughness: 0.9 }), bodies = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.42, 0.95, 2, 6), cloth, people.length);
  const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.31, 7, 6), cloth.clone(), people.length);
  people.forEach(([x, y, z], i) => {
    for (const [part, up] of [[bodies, 0.7], [heads, 1.8]]) {
      turn.position.set(x, y + Number(up), z);
      turn.updateMatrix();
      /** @type {any} */ (part).setMatrixAt(i, turn.matrix);
    }
    bodies.setColorAt(i, tint.setHSL(random(), between(0.25, 0.75), between(0.12, 0.5)));
    heads.setColorAt(i, tint.setHSL(0.07, 0.45, between(0.12, 0.55)));
  });
  for (const m of [bodies, heads]) { m.castShadow = true; m.computeBoundingSphere(); crowd.add(m); }
}

export function sendCrowdHome() {
  if (!crowdFor) return;
  crowdFor = null;
  strike(crowd);
}
