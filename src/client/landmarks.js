/**
 * Things that stand beside a track and tell you where you are: parked airliners, hangars, a control tower. A track lists
 * its own under `landmarks` (tracks.js), so any track can have any of them. Looks only: they stand clear of the road, and
 * the simulation knows nothing about them (tests/sim.test.js checks that they do).
 *
 * To add a kind, write a function here that builds one facing +x, at its own middle, and add it to KINDS.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { track, wallAt, wrapIndex, N } from '../shared/track.js';

const PAINT = { white: 0xeeeae0, grey: 0x9a9c9b, dark: 0x3b3d3f, glass: 0x26343c, rust: 0x8a4a2c, red: 0xb8392a, blue: 0x2f5d86, yellow: 0xd9a52e, green: 0x4f7458, cloth: 0xe7dcc3, concrete: 0xa9a59b, old: 0xb3ab93 };
/** Tail and stripe colours of the airlines that left their machines here, and the stripes on the tents. */
const LIVERIES = ['red', 'blue', 'yellow', 'green'];

/** Collects parts by colour, so that a whole landmark is one mesh for each colour it has. */
class Parts {
  constructor() { /** @type {Record<string, any[]>} */ this.by = {}; }
  /** geometry, moved to x, y, z and then turned (radians). */
  put(colour, geometry, [x, y, z] = [0, 0, 0], [rx, ry, rz] = [0, 0, 0]) {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    flat.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
    (this.by[colour] ??= []).push(flat);
  }
  box(colour, [l, h, w], at, turn) { this.put(colour, new THREE.BoxGeometry(l, h, w), at, turn); }
  /** A rod or a disc standing up, or lying along x. */
  rod(colour, r0, r1, length, at, lying = false, sides = 10) { this.put(colour, new THREE.CylinderGeometry(r1, r0, length, sides), at, lying ? [0, 0, -Math.PI / 2] : undefined); }
  /** A flat plate from a list of [x, z] corners, `thick` thick, its underside at y. */
  plate(colour, corners, y, thick) {
    const shape = new THREE.Shape(corners.map(([x, z]) => new THREE.Vector2(x, -z)));
    this.put(colour, new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false }).rotateX(-Math.PI / 2), [0, y, 0]);
  }
  group() {
    const group = new THREE.Group();
    for (const [colour, list] of Object.entries(this.by)) {
      const mesh = new THREE.Mesh(mergeGeometries(list), new THREE.MeshStandardMaterial({ color: PAINT[colour], flatShading: true, roughness: colour === 'glass' ? 0.25 : 0.8, side: THREE.DoubleSide }));
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }
}

/** An old four-engined airliner, dusty and going nowhere. */
function airliner(p, { livery = 0 }) {
  const stripe = LIVERIES[livery % LIVERIES.length], y = 6.4;
  p.rod('white', 3.3, 3.3, 44, [0, y, 0], true, 12);
  p.put('white', new THREE.SphereGeometry(3.3, 12, 8).scale(1.7, 1, 1), [22, y, 0]);
  p.rod('white', 1, 3.3, 15, [-29.5, y + 0.9, 0], true, 12);
  p.box(stripe, [46, 1.1, 6.75], [-1, y + 0.2, 0]);
  p.box('glass', [1.6, 1.2, 4.6], [24.6, y + 1.5, 0]);
  for (const s of [-1, 1]) {
    p.plate('grey', [[7, 2 * s], [-7, 31 * s], [-12, 31 * s], [-7, 2 * s]], y - 1.8, 0.7);
    p.plate('grey', [[-29, 1 * s], [-34, 12 * s], [-37, 12 * s], [-36, 1 * s]], y + 1.6, 0.5);
    for (const [x, z] of [[2, 11], [-3.5, 20]]) p.rod('dark', 1.3, 1.5, 6.5, [x, y - 2.9, z * s], true);
    p.rod('dark', 1.3, 1.3, 1.4, [-4, 1.3, 4.5 * s], false, 8);
    p.box('dark', [0.6, 4, 0.6], [-4, 3.2, 4.5 * s]);
  }
  p.box('dark', [0.6, 4.4, 0.6], [18, 2.4, 0]);
  p.rod('dark', 1, 1, 1.2, [18, 0.9, 0], false, 8);
  const fin = new THREE.Shape([[-26, 0], [-34, 12], [-39, 12], [-37, 0]].map(([x, h]) => new THREE.Vector2(x, h)));
  p.put(stripe, new THREE.ExtrudeGeometry(fin, { depth: 0.7, bevelEnabled: false }), [0, y + 2, -0.35]);
}

/** A control tower with its lamp room all glass. */
function tower(p) {
  p.box('concrete', [22, 7, 14], [-3, 3.5, 0]);
  p.rod('concrete', 4.6, 3.8, 30, [4, 15, 0], false, 8);
  p.rod('red', 3.95, 3.9, 2.4, [4, 25, 0], false, 8);
  p.rod('dark', 5, 7, 2, [4, 30.6, 0], false, 8);
  p.rod('glass', 6, 7.4, 5, [4, 34, 0], false, 8);
  p.rod('white', 8.2, 8.2, 1, [4, 37, 0], false, 8);
  p.rod('dark', 0.25, 0.25, 12, [4, 43, 0], false, 5);
  p.box('red', [0.9, 0.9, 0.9], [4, 49, 0]);
}

/** A round-roofed hangar, open at the +x end. */
function hangar(p, { livery = 0 }) {
  p.put('grey', new THREE.CylinderGeometry(17, 17, 44, 14, 1, true, 0, Math.PI), [0, 0, 0], [0, 0, Math.PI / 2]);
  p.put(LIVERIES[livery % LIVERIES.length], new THREE.CylinderGeometry(17.3, 17.3, 3, 14, 1, true, 0, Math.PI), [20.5, 0, 0], [0, 0, Math.PI / 2]);
  p.put('rust', new THREE.CircleGeometry(17, 14, 0, Math.PI).rotateY(Math.PI / 2), [-22, 0, 0]);
}

/** A windsock on its pole. */
function windsock(p) {
  p.rod('white', 0.4, 0.3, 20, [0, 10, 0], false, 6);
  for (const [k, colour] of ['red', 'white', 'red', 'white'].entries()) p.rod(colour, 1.7 - k * 0.28, 1.42 - k * 0.28, 2.6, [1.6 + k * 2.6, 19.2 - k * 0.35, 0], true, 8);
}

/** A row of tents for a day out: teas, spares and second-hand engines. */
function tents(p, { count = 4 }) {
  for (let k = 0; k < count; k++) {
    const x = (k - (count - 1) / 2) * 12, colour = LIVERIES[k % LIVERIES.length];
    for (const a of [-1, 1]) for (const b of [-1, 1]) p.box('dark', [0.3, 5, 0.3], [x + a * 4.4, 2.5, b * 4.4]);
    p.put(k % 2 ? 'cloth' : colour, new THREE.ConeGeometry(7.4, 4, 4), [x, 7, 0], [0, Math.PI / 4, 0]);
    p.box(k % 2 ? colour : 'cloth', [10.6, 1, 10.6], [x, 4.7, 0]);
    p.box('rust', [7, 2, 1.6], [x, 1, 3]);
  }
}

/** A slab of old concrete lying flat on the ground: an apron to park on, or a runway nobody needs. long runs the way it faces. */
function slab(p, { long = 60, wide = 60 }) { p.put('old', new THREE.PlaneGeometry(long, wide).rotateX(-Math.PI / 2), [0, 0, 0]); }

/** Every kind there is. What a kind takes besides its place is in its own function. */
export const KINDS = { airliner, tower, hangar, windsock, tents, slab };

/** Where one stands: { x, z, angle }. at: lap fraction. out: how far its middle is outside the wall on that side. turn: degrees from the way the road runs. */
export function placeOf({ at, side, out, turn = 0 }) {
  const i = wrapIndex(Math.round(at * N)), p = track.pts[i], off = side * (wallAt(track, i, side) + out);
  return { x: p.x + p.nx * off, z: p.y + p.ny * off, angle: p.angle + turn * Math.PI / 180 };
}

/** One of them, facing +x at 0, 0. */
export function buildLandmark(mark) {
  const parts = new Parts();
  KINDS[mark.kind](parts, mark);
  return parts.group();
}

/** Builds the loaded track's. add puts an object in the world (scene.js). */
export function buildLandmarks({ add, list }) {
  for (const mark of list) {
    const group = buildLandmark(mark), { x, z, angle } = placeOf(mark);
    group.position.set(x, 0, z);
    group.rotation.y = -angle;
    add(group);
  }
}

/**
 * Runway paint on a straight, { from, to, number }: a row of bars at each end, a broken centre line, and the runway's number.
 */
export function buildRunways({ add, list }) {
  const white = new THREE.MeshStandardMaterial({ color: 0xe9e4d6, roughness: 0.9, transparent: true, opacity: 0.8, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12 });
  const bars = [];
  for (const { from, to, number } of list) {
    const a = Math.round(from * N), b = Math.round(to * N) + (to < from ? N : 0);
    const put = (i, lateral, long, wide) => bars.push({ p: track.pts[wrapIndex(i)], lateral, long, wide });
    for (const i of [a, b]) for (let k = -5; k <= 5; k++) if (k) put(i, k * 4.6, 18, 2.2);
    for (let i = a + 14; i < b - 12; i += 7) put(i, 0, 14, 1.1);
    const mark = new THREE.Mesh(new THREE.PlaneGeometry(26, 17).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: digits(number), roughness: 0.9, transparent: true, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12 }));
    const p = track.pts[wrapIndex(a + 8)];
    mark.position.set(p.x, 0.05, p.y);
    mark.rotation.y = -p.angle;
    mark.receiveShadow = true;
    add(mark);
  }
  if (!bars.length) return;
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), white, bars.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  bars.forEach(({ p, lateral, long, wide }, k) => mesh.setMatrixAt(k,
    m.compose(new THREE.Vector3(p.x + p.nx * lateral, 0.05, p.y + p.ny * lateral), q.setFromAxisAngle(up, -p.angle), new THREE.Vector3(long, 1, wide))));
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  add(mesh);
}

/** A runway number, to be read by somebody coming at it. */
function digits(number) {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 168;
  const g = canvas.getContext('2d');
  g.fillStyle = '#e9e4d6';
  g.font = 'bold 170px sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(number), 128, 92);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
