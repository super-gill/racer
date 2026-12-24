/**
 * Marks that pick a dark track out of the gloom (a track with `marked` in tracks.js, so far Foundry Canyon): a
 * lamplit line along the foot of both walls, lit arrow boards round the outside of the tight bends, and a painted
 * collar and red lamps on each rock pillar. Orange stays the colour of slag, so it still means heat. Looks only.
 */
import * as THREE from 'three';
import { track, routes, obstacles, heatAt, wallAt, wrapIndex, indexDelta, onOtherRoute, N } from '../shared/track.js';

const PALE = 0xa8824e, LAMP = 0xffdc94, WARNING = 0xffc21a, RED = 0xff3020;
/** Width of the line at the wall foot, and how many samples apart its lamps stand. */
const LINE = 0.7, LAMP_EVERY = 3;
/** A bend tighter than this radius gets arrow boards, one every so many samples. */
const TIGHT = 105, BOARD_EVERY = 5;
const UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1);

/** add puts an object in the world (scene.js). */
export function buildTrackMarks({ add }) {
  buildEdges(add);
  buildArrowBoards(add);
  markRocks(add);
}

/** Many copies of one thing, each at { x, y, z, angle }. */
function copies(add, geometry, material, places) {
  if (!places.length) return;
  const mesh = new THREE.InstancedMesh(geometry, material, places.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion();
  places.forEach((o, k) => mesh.setMatrixAt(k, m.compose(new THREE.Vector3(o.x, o.y, o.z), q.setFromAxisAngle(UP, -o.angle), ONE)));
  mesh.computeBoundingSphere();
  add(mesh);
}

/** The line and its lamps. It stops where another route opens out, and leaves the hot zones to their slag gutters. */
function buildEdges(add) {
  const positions = [], indices = [], lamps = [];
  for (const route of routes) {
    const n = route.count;
    for (const side of [-1, 1]) {
      let open = false;
      for (let k = 0; k <= (route.closed ? n : n - 1); k++) {
        const i = k % n, p = route.pts[i], wall = wallAt(route, i, side);
        const at = (off) => [p.x + p.nx * side * off, p.y + p.ny * side * off];
        const [x, z] = at(wall);
        if ((route === track && heatAt[i] > 1) || onOtherRoute(x, z, route, 0.5)) { open = false; continue; }
        const [ix, iz] = at(wall - LINE);
        positions.push(ix, 0.08, iz, x, 0.08, z);
        const v = positions.length / 3;
        if (open) indices.push(v - 4, v - 3, v - 2, v - 3, v - 1, v - 2);
        open = true;
        if (k < n && k % LAMP_EVERY === 0) lamps.push({ x, y: 1.1, z, angle: p.angle });
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: PALE, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 })));
  copies(add, new THREE.BoxGeometry(0.6, 0.6, 0.6), new THREE.MeshBasicMaterial({ color: LAMP }), lamps);
}

/** A board of arrows pointing right as you look at it, or left. */
function boardTexture(left) {
  const canvas = document.createElement('canvas');
  canvas.width = 128; canvas.height = 64;
  const g = canvas.getContext('2d');
  g.fillStyle = '#17110d';
  g.fillRect(0, 0, 128, 64);
  if (left) { g.translate(128, 0); g.scale(-1, 1); }
  g.strokeStyle = '#ffc21a';
  g.lineWidth = 13;
  for (const x of [22, 70]) { g.beginPath(); g.moveTo(x, 8); g.lineTo(x + 26, 32); g.lineTo(x, 56); g.stroke(); }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Arrow boards round the outside of each tight bend, facing the pods coming at them. */
function buildArrowBoards(add) {
  const boards = { left: [], right: [] };
  for (let i = 0; i < N; i += BOARD_EVERY) {
    const a = track.pts[wrapIndex(i - 5)], b = track.pts[wrapIndex(i + 5)], p = track.pts[i];
    const turn = Math.atan2(Math.sin(b.angle - a.angle), Math.cos(b.angle - a.angle));
    if (Math.abs(turn) < indexDelta(wrapIndex(i - 5), wrapIndex(i + 5)) * (track.length / N) / TIGHT) continue;
    const side = -Math.sign(turn);
    const off = wallAt(track, i, side) - 1.5;
    const x = p.x + p.nx * side * off, z = p.y + p.ny * side * off;
    if (onOtherRoute(x, z, track, 2)) continue;
    // Turned to face back up the road, high enough for a pod to pass underneath.
    boards[turn > 0 ? 'right' : 'left'].push({ x, y: 6, z, angle: p.angle + side * 0.6 });
  }
  const geometry = new THREE.PlaneGeometry(8, 4).rotateY(-Math.PI / 2);
  for (const way of ['left', 'right']) copies(add, geometry, new THREE.MeshBasicMaterial({ map: boardTexture(way === 'left'), side: THREE.DoubleSide }), boards[way]);
}

/** Rock pillars: a bright collar at pod height, a ring on the ground round the foot, and red lamps round the top. */
function markRocks(add) {
  const paint = new THREE.MeshBasicMaterial({ color: WARNING, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -16 });
  const lamps = [];
  for (const o of obstacles) {
    if (o.kind !== 'rock') continue;
    const ring = add(new THREE.Mesh(new THREE.RingGeometry(o.radius + 0.2, o.radius + 1.1, 28).rotateX(-Math.PI / 2), paint));
    ring.position.set(o.x, 0.1, o.y);
    const collar = add(new THREE.Mesh(new THREE.CylinderGeometry(o.radius * 1.02, o.radius * 1.02, 0.8, 12, 1, true), paint));
    collar.position.set(o.x, o.radius * 1.3, o.y);
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2 + 0.6;
      lamps.push({ x: o.x + Math.cos(a) * o.radius * 0.75, y: o.radius * 2.5, z: o.y + Math.sin(a) * o.radius * 0.75, angle: 0 });
    }
  }
  copies(add, new THREE.BoxGeometry(0.8, 0.8, 0.8), new THREE.MeshBasicMaterial({ color: RED }), lamps);
}
