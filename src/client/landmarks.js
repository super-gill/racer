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

const PAINT = { white: 0xeeeae0, grey: 0x9a9c9b, dark: 0x3b3d3f, glass: 0x26343c, rust: 0x8a4a2c, red: 0xb8392a, blue: 0x2f5d86, yellow: 0xd9a52e, green: 0x4f7458, cloth: 0xe7dcc3, olive: 0x6b6f47, khaki: 0x9a8f66, leaf: 0x3f5a3c, plaster: 0xe6cfa6, tile: 0xa8533a, lit: 0xffd98a, straw: 0xd9bb62, concrete: 0xa9a59b, old: 0xb3ab93 };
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
      const mesh = new THREE.Mesh(mergeGeometries(list), new THREE.MeshStandardMaterial({ color: PAINT[colour], emissive: colour === 'lit' ? 0xd09a40 : 0x000000, flatShading: true, roughness: colour === 'glass' ? 0.25 : 0.8, side: THREE.DoubleSide }));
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

/** The outline of a hull seen from above, from the stern to a pointed bow. */
const hullShape = (long, wide) => [[-long / 2, -wide * 0.42], [long * 0.2, -wide / 2], [long * 0.38, -wide * 0.32], [long / 2, 0], [long * 0.38, wide * 0.32], [long * 0.2, wide / 2], [-long / 2, wide * 0.42]];

/** A car ferry, left where the water put it down. */
function ferry(p, { livery = 1 }) {
  const paint = LIVERIES[livery % LIVERIES.length];
  p.plate('rust', hullShape(92, 21), -3, 7);
  p.plate(paint, hullShape(95, 22), 4, 5);
  p.plate('white', hullShape(96, 22.6), 9, 3);
  p.box('white', [62, 5, 18], [-10, 14.5, 0]);
  p.box('glass', [58, 1.6, 18.4], [-10, 15, 0]);
  p.box('white', [44, 4.5, 15], [-10, 19.2, 0]);
  p.box('glass', [40, 1.5, 15.4], [-10, 19.6, 0]);
  p.box('white', [9, 5, 19], [9, 23.4, 0]);
  p.box('glass', [9.4, 1.8, 17], [9, 24.2, 0]);
  p.rod(paint, 3.4, 2.9, 11, [-20, 26, 0], false, 10);
  p.rod('dark', 2.95, 2.95, 1.6, [-20, 32, 0], false, 10);
  p.rod('dark', 0.3, 0.2, 14, [9, 32, 0], false, 5);
  for (const s of [-1, 1]) for (const x of [-32, -22, -12]) p.put('red', new THREE.SphereGeometry(1.4, 7, 5).scale(2.2, 0.8, 1), [x, 18, s * 8.8]);
}

/** A fishing boat. Give it some lean. */
function boat(p, { livery = 0 }) {
  p.plate('rust', hullShape(25, 7), -1.5, 3);
  p.plate(LIVERIES[livery % LIVERIES.length], hullShape(27, 8.4), 1.5, 2.8);
  p.plate('white', hullShape(27.6, 8.8), 4.3, 0.7);
  p.box('white', [6.5, 5, 5], [-5, 7.3, 0]);
  p.box('glass', [6.8, 1.5, 5.3], [-5, 8.3, 0]);
  p.rod('rust', 0.3, 0.2, 13, [2, 11, 0], false, 5);
  p.box('rust', [9, 0.35, 0.35], [6, 11, 0], [0, 0, 0.5]);
}

/** A harbour crane on its four legs, its jib out over whatever is in front of it. */
function crane(p, { livery = 2 }) {
  const paint = LIVERIES[livery % LIVERIES.length];
  for (const x of [-7, 7]) for (const z of [-7, 7]) p.box(paint, [1.5, 24, 1.5], [x, 12, z]);
  for (const z of [-7, 7]) p.box(paint, [15.5, 1.6, 1.6], [0, 13, z]);
  p.box(paint, [18, 2.4, 18], [0, 25, 0]);
  p.box('rust', [16, 8, 9], [-4, 30.4, 0]);
  p.box('glass', [3, 4, 4], [5.5, 29, 4]);
  p.box('concrete', [5, 6, 8], [-14, 30, 0]);
  p.box(paint, [48, 1.5, 1.5], [21, 45, 0], [0, 0, 0.6]);
  p.box(paint, [1.2, 18, 1.2], [-5, 42, 0]);
  p.rod('dark', 0.15, 0.15, 36, [40, 40, 0], false, 4);
  p.box('dark', [1.6, 2.4, 1.6], [40, 21, 0]);
}

/** A lighthouse in red and white rings. */
function lighthouse(p) {
  p.rod('concrete', 9, 8, 5, [0, 2.5, 0], false, 10);
  for (let k = 0; k < 6; k++) p.rod(k % 2 ? 'white' : 'red', 5.6 - k * 0.38, 5.22 - k * 0.38, 7, [0, 8.5 + k * 7, 0], false, 10);
  p.rod('dark', 4.8, 4.8, 0.8, [0, 47.3, 0], false, 10);
  p.rod('glass', 2.6, 2.6, 4.6, [0, 50, 0], false, 8);
  p.rod('red', 3.4, 0.3, 3.2, [0, 53.8, 0], false, 8);
}

/** Shipping containers in rows, stacked up to `high`. */
function containers(p, { rows = 3, high = 3, livery = 0 }) {
  for (let r = 0; r < rows; r++) for (let c = 0; c < 2; c++) for (let h = 0; h < 1 + (r * 2 + c + livery) % high; h++) {
    p.box([...LIVERIES, 'rust', 'grey'][(r * 5 + c * 3 + h * 2 + livery) % 6], [15, 6, 6], [(c - 0.5) * 16.5, 3 + h * 6.05, (r - (rows - 1) / 2) * 7.5]);
  }
}

/** A sea wall, stepped on the side where people sat and buttressed on the side where the sea was (its left). */
function seawall(p, { long = 200, high = 7 }) {
  p.box('concrete', [long, high, 2.4], [0, high / 2, 0]);
  p.box('white', [long, 0.7, 3.4], [0, high + 0.35, 0]);
  p.box('old', [long, high * 0.55, 2.4], [0, high * 0.275, 2.4]);
  p.box('old', [long, high * 0.25, 2.4], [0, high * 0.125, 4.8]);
  for (let x = -long / 2 + 10; x < long / 2; x += 40) p.box('concrete', [2, high * 0.8, 3], [x, high * 0.4, -2.4]);
}

/** An old tank, its gun pointing up the way it faces. aim turns the turret (degrees). */
function tank(p, { aim = 0 }) {
  for (const s of [-1, 1]) {
    p.box('dark', [17, 3.4, 2.8], [0, 1.9, s * 4.4]);
    p.box('olive', [18, 0.6, 3.2], [0, 3.9, s * 4.4]);
    for (let k = 0; k < 5; k++) p.put('rust', new THREE.CylinderGeometry(1.2, 1.2, 0.4, 8).rotateX(Math.PI / 2), [-6 + k * 3, 1.6, s * 5.9]);
  }
  p.plate('olive', [[-8.5, -3.2], [7, -3.2], [9.5, 0], [7, 3.2], [-8.5, 3.2]], 1.6, 3.4);
  const a = aim * Math.PI / 180;
  p.rod('olive', 4.2, 3.2, 2.8, [-0.5, 6.3, 0], false, 8);
  p.put('khaki', new THREE.CylinderGeometry(0.45, 0.55, 14, 7).rotateZ(-Math.PI / 2).translate(9, 0, 0), [-0.5, 6.6, 0], [0, -a, 0]);
  p.rod('khaki', 1.2, 1.1, 0.7, [-1.5, 8, 1], false, 8);
}

/** A watchtower on four legs, with a searchlight. */
function watchtower(p) {
  for (const x of [-3.5, 3.5]) for (const z of [-3.5, 3.5]) p.box('rust', [0.7, 22, 0.7], [x, 11, z]);
  for (const y of [7, 14]) for (const s of [-1, 1]) { p.box('rust', [7.6, 0.5, 0.5], [0, y, s * 3.5]); p.box('rust', [0.5, 0.5, 7.6], [s * 3.5, y, 0]); }
  p.box('khaki', [10, 3.6, 10], [0, 23.8, 0]);
  p.box('glass', [8.6, 2.6, 8.6], [0, 26.9, 0]);
  p.box('olive', [12, 0.9, 12], [0, 28.6, 0]);
  p.rod('white', 1.3, 1.3, 1.6, [5.4, 26.2, 0], true, 8);
}

/** A concrete bunker, half sunk, with a slit to watch from on the +x side. */
function bunker(p) {
  p.plate('concrete', [[-11, -13], [8, -13], [12, -7], [12, 7], [8, 13], [-11, 13]], 0, 6);
  p.box('dark', [0.6, 1.3, 11], [12, 4, 0]);
  p.plate('old', [[-12.5, -14.5], [9, -14.5], [14, -8], [14, 8], [9, 14.5], [-12.5, 14.5]], 6, 1.4);
  p.box('concrete', [6, 3, 6], [-4, 8.8, 0]);
}

/** A row of gunnery targets, facing +x, with the holes to show for it. */
function targets(p, { count = 4 }) {
  for (let k = 0; k < count; k++) {
    const z = (k - (count - 1) / 2) * 13;
    for (const s of [-1, 1]) p.box('rust', [0.5, 11, 0.5], [0, 5.5, z + s * 3.6]);
    p.box('white', [0.5, 8, 8], [0.3, 8, z]);
    p.put('red', new THREE.RingGeometry(2.3, 3.2, 16).rotateY(Math.PI / 2), [0.7, 8, z]);
    p.put('red', new THREE.CircleGeometry(1, 12).rotateY(Math.PI / 2), [0.7, 8, z]);
    for (let h = 0; h < 4; h++) p.put('dark', new THREE.CircleGeometry(0.45, 6).rotateY(Math.PI / 2), [0.8, 8 + Math.sin(k * 5 + h * 2.4) * 2.8, z + Math.cos(k * 3 + h * 1.9) * 2.8]);
  }
}

/** A ridged roof, long along x, its eaves at y. */
function roof(p, colour, [long, high, wide], [x, y, z]) {
  const gable = new THREE.Shape([[-wide / 2, 0], [0, high], [wide / 2, 0]].map(([a, b]) => new THREE.Vector2(a, b)));
  p.put(colour, new THREE.ExtrudeGeometry(gable, { depth: long, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-long / 2, 0, 0), [x, y, z]);
}

/** A little white chapel with a bell in its tower, its door on the +x side. */
function chapel(p) {
  p.box('white', [30, 13, 14], [-6, 6.5, 0]);
  roof(p, 'tile', [32, 8, 16], [-6, 13, 0]);
  p.box('white', [8, 27, 8], [12, 13.5, 0]);
  p.box('dark', [8.4, 5, 3], [12, 22, 0]);
  p.box('dark', [3, 5, 8.4], [12, 22, 0]);
  p.put('yellow', new THREE.ConeGeometry(1.4, 2.4, 8), [12, 21.6, 0]);
  p.put('tile', new THREE.ConeGeometry(6.6, 9, 4), [12, 31.5, 0], [0, Math.PI / 4, 0]);
  p.box('rust', [0.6, 7, 3.6], [16, 3.5, 0]);
  for (const s of [-1, 1]) for (const x of [-16, -8, 0]) p.box('lit', [2, 6, 0.4], [x, 7, s * 7.1]);
}

/** A grand hotel that has seen better days, its terrace on the +x side and its lights on. */
function hotel(p) {
  p.box('plaster', [22, 34, 62], [0, 17, 0]);
  for (const s of [-1, 1]) { p.box('plaster', [26, 40, 14], [1, 20, s * 28]); p.put('tile', new THREE.ConeGeometry(14, 10, 4), [1, 45, s * 28], [0, Math.PI / 4, 0]); }
  p.box('white', [24, 1.2, 64], [0, 34.4, 0]);
  p.box('concrete', [18, 2, 58], [18, 1, 0]);
  p.box('red', [9, 0.6, 26], [15.5, 8, 0], [0, 0, -0.12]);
  for (let f = 0; f < 4; f++) for (let k = 0; k < 11; k++) {
    p.box((f * 7 + k * 5) % 4 ? 'lit' : 'glass', [0.5, 4.4, 2.4], [k === 0 || k === 10 ? 14.1 : 11.1, 7 + f * 7.6, (k - 5) * 5.4]);
  }
  p.box('red', [1, 5, 30], [10, 38, 0]);
  p.box('lit', [0.6, 2, 26], [10.6, 38, 0]);
}

/** A house by the road with its shutters half open. */
function villa(p, { livery = 0 }) {
  p.box(livery % 2 ? 'white' : 'plaster', [18, 11, 14], [0, 5.5, 0]);
  p.box(livery % 2 ? 'white' : 'plaster', [10, 7, 10], [-12, 3.5, 3]);
  roof(p, 'tile', [20, 5, 16.5], [0, 11, 0]);
  roof(p, 'tile', [11, 3.5, 12], [-13, 7, 3]);
  for (const x of [-5, 0, 5]) for (const s of [-1, 1]) {
    p.box((x + s + livery) % 3 ? 'lit' : 'glass', [2, 3, 0.4], [x, 7, s * 7.1]);
    p.box(LIVERIES[livery % LIVERIES.length], [1, 3.2, 0.5], [x + 1.7, 7, s * 7.2]);
  }
}

/** A row of cypresses, `count` of them, `gap` apart along x. */
function cypresses(p, { count = 8, gap = 16 }) {
  for (let k = 0; k < count; k++) {
    const x = (k - (count - 1) / 2) * gap, h = 17 + (k * 7 % 5) * 1.6;
    p.rod('rust', 0.5, 0.5, 2.5, [x, 1.2, 0], false, 5);
    p.put('leaf', new THREE.ConeGeometry(2.6, h, 7), [x, 2 + h / 2, 0]);
  }
}

/** An office block, `high` floors of it, with some of them in early. */
function offices(p, { high = 9, livery = 0 }) {
  const tall = high * 5 + 3;
  p.box('concrete', [24, tall, 24], [0, tall / 2, 0]);
  for (let f = 0; f < high; f++) {
    const y = 6 + f * 5;
    p.box('glass', [24.6, 2.6, 20], [0, y, 0]);
    p.box('glass', [20, 2.6, 24.6], [0, y, 0]);
    for (const s of [-1, 1]) { const k = (f * 5 + livery * 3 + s) % 4; p.box('lit', [0.4, 2.6, 4.6], [s * 12.4, y, (k - 1.5) * 5]); p.box('lit', [4.6, 2.6, 0.4], [(1.5 - k) * 5, y, s * 12.4]); }
  }
  p.box(LIVERIES[livery % LIVERIES.length], [26, 2, 26], [0, tall + 1, 0]);
  p.box('grey', [8, 4, 8], [-4, tall + 4, 3]);
}

/** A hoarding facing +x, its poster nothing but colour and a machine going by. */
function billboard(p, { livery = 0 }) {
  const [paint, other] = [livery, livery + 2].map((k) => LIVERIES[k % LIVERIES.length]);
  for (const z of [-8, 8]) p.box('rust', [0.8, 9, 0.8], [-0.6, 4.5, z]);
  p.box('white', [0.8, 12, 26], [0, 14, 0]);
  p.box(paint, [0.4, 10.6, 24.6], [0.4, 14, 0]);
  p.box(other, [0.4, 2.2, 24.6], [0.6, 10.4, 0]);
  for (const z of [-5.6, -2.6]) p.put('white', new THREE.CylinderGeometry(0.9, 0.9, 7, 8).rotateX(Math.PI / 2), [0.9, 15 - z * 0.4, z + 4]);
  p.put('dark', new THREE.SphereGeometry(1.5, 8, 6), [0.9, 14.6, -6]);
}

/** Two engines and a cockpit on their cables, on the ground, nose to +x. size: 1 is about life size. */
function machine(p, paint, [x, y, z], size = 1) {
  const k = size;
  for (const s of [-1, 1]) {
    p.rod(paint, 1.2 * k, 1.35 * k, 7 * k, [x + 4 * k, y, z + s * 3.4 * k], true, 10);
    p.rod('dark', 0.9 * k, 1.1 * k, 1.4 * k, [x - 0.2 * k, y, z + s * 3.4 * k], true, 10);
    p.put('dark', new THREE.CylinderGeometry(0.12 * k, 0.12 * k, 7.4 * k, 5).rotateZ(Math.PI / 2).rotateY(s * 0.42), [x - 4 * k, y, z + s * 1.7 * k]);
  }
  p.rod('yellow', 0.15 * k, 0.15 * k, 5 * k, [x + 4 * k, y, z], false, 5);
  p.put(paint, new THREE.SphereGeometry(1.4 * k, 10, 7).scale(2.2, 0.85, 1), [x - 8 * k, y, z]);
  p.put('glass', new THREE.SphereGeometry(0.8 * k, 8, 6), [x - 8 * k, y + 1 * k, z]);
}

/** The first of a long line, larger than life on a stone plinth, nose to +x. */
function plinth(p) {
  p.box('concrete', [34, 2, 22], [0, 1, 0]);
  p.box('concrete', [30, 2, 18], [0, 3, 0]);
  p.box('white', [26, 9, 13], [0, 8.5, 0]);
  p.box('yellow', [8, 3, 13.4], [0, 8.5, 0]);
  p.box('white', [28, 1.4, 15], [0, 13.7, 0]);
  p.rod('dark', 0.8, 0.8, 5, [6, 16.5, 0], false, 8);
  p.rod('dark', 0.8, 0.8, 5, [-9, 16.5, 0], false, 8);
  machine(p, 'red', [3, 20, 0], 1.6);
}

/** A row of flags on their poles along x. */
function flags(p, { count = 8, gap = 11 }) {
  for (let k = 0; k < count; k++) {
    const x = (k - (count - 1) / 2) * gap;
    p.rod('white', 0.25, 0.18, 18, [x, 9, 0], false, 5);
    p.box(k % 5 === 4 ? 'white' : LIVERIES[k % 5], [6.5, 4, 0.2], [x + 3.4, 15.6, 0]);
  }
}

/** A maker's works with a saw-tooth roof, its long side along x. */
function works(p, { livery = 0 }) {
  p.box('plaster', [70, 12, 34], [0, 6, 0]);
  p.box(LIVERIES[livery % LIVERIES.length], [70.6, 2.4, 34.6], [0, 10.4, 0]);
  for (let k = 0; k < 5; k++) {
    const saw = new THREE.Shape([[0, 0], [0, 7], [14, 0]].map(([a, b]) => new THREE.Vector2(a, b)));
    p.put('tile', new THREE.ExtrudeGeometry(saw, { depth: 34, bevelEnabled: false }), [-35 + k * 14, 12, -17]);
    p.box('glass', [0.4, 5, 32], [-35.2 + k * 14, 15.2, 0]);
  }
  for (const s of [-1, 1]) for (let k = 0; k < 6; k++) p.box('glass', [6, 4, 0.4], [-27 + k * 11, 5, s * 17.1]);
  p.rod('tile', 2, 1.5, 32, [30, 16, -10], false, 10);
}

/** Two brothers in stone, back to back and not speaking. */
function brothers(p) {
  p.box('concrete', [16, 6, 12], [0, 3, 0]);
  p.box('white', [14, 2, 10], [0, 7, 0]);
  for (const s of [-1, 1]) {
    for (const z of [-1.1, 1.1]) p.box('white', [1.8, 8, 1.7], [s * 2.4, 12, z]);
    p.box('white', [2.8, 8, 5], [s * 2.4, 20, 0]);
    p.box('white', [1.6, 1.7, 7], [s * 4.1, 21, 0]);                // arms folded
    p.put('white', new THREE.SphereGeometry(1.7, 9, 7), [s * 2.8, 26, 0], [0, 0, 0]);
    p.rod('white', 2.4, 2.4, 0.4, [s * 2.8, 27.2, 0], false, 9);
  }
}

/** A red barn, its doors open at the +x end. */
function barn(p, { livery = 0 }) {
  p.box(livery % 2 ? 'rust' : 'red', [34, 13, 22], [0, 6.5, 0]);
  roof(p, 'grey', [37, 9, 25], [0, 13, 0]);
  p.box('dark', [0.6, 10, 10], [17.1, 5, 0]);
  for (const s of [-1, 1]) p.box('white', [0.8, 10.4, 5.4], [17.3, 5.2, s * 8]);
  p.box('white', [0.8, 1, 11], [17.4, 10.6, 0]);
}

/** Two grain silos side by side. */
function silo(p) {
  for (const [z, high] of [[-6.5, 26], [6.5, 21]]) {
    p.rod('grey', 5.6, 5.6, high, [0, high / 2, z], false, 12);
    p.put('white', new THREE.SphereGeometry(5.7, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2), [0, high, z]);
    p.box('dark', [0.4, high, 1.4], [5.6, high / 2, z]);
  }
}

/** Round bales left out in a field, in a loose row along x. */
function bales(p, { count = 7 }) {
  for (let k = 0; k < count; k++) p.put('straw', new THREE.CylinderGeometry(2.6, 2.6, 4.4, 10).rotateX(Math.PI / 2), [(k - (count - 1) / 2) * 13, 2.5, Math.sin(k * 2.7) * 5], [0, k * 1.9, 0]);
}

/** A tractor nobody has moved for a while. */
function tractor(p, { livery = 3 }) {
  const paint = LIVERIES[livery % LIVERIES.length];
  p.box(paint, [8, 3, 3], [2, 4, 0]);
  p.box(paint, [4.4, 1, 6], [-3, 5.4, 0]);
  p.box('glass', [3.6, 3.2, 3.6], [-3, 7.4, 0]);
  p.box(paint, [4.4, 0.6, 4.6], [-3, 9.3, 0]);
  p.rod('dark', 0.3, 0.3, 4, [4, 7, 0], false, 6);
  for (const s of [-1, 1]) {
    p.put('dark', new THREE.CylinderGeometry(3, 3, 1.6, 12).rotateX(Math.PI / 2), [-3.4, 3, s * 3.2]);
    p.put('dark', new THREE.CylinderGeometry(1.7, 1.7, 1.1, 10).rotateX(Math.PI / 2), [4.6, 1.7, s * 2.4]);
  }
}

/** A wind pump on a lattice tower, facing +x. */
function windpump(p) {
  for (const a of [-1, 1]) for (const b of [-1, 1]) p.put('grey', new THREE.CylinderGeometry(0.2, 0.3, 26.4, 5).rotateX(-b * 0.13).rotateZ(a * 0.13), [a * 1.9, 13, b * 1.9]);
  for (const y of [6, 12, 18]) p.box('grey', [6.4 - y * 0.24, 0.3, 6.4 - y * 0.24], [0, y, 0]);
  for (let k = 0; k < 10; k++) p.put(k % 2 ? 'white' : 'red', new THREE.BoxGeometry(0.2, 5, 1.7).translate(0, 4, 0), [1.4, 27, 0], [k * Math.PI / 5, 0, 0]);
  p.box('red', [6, 2.6, 0.2], [-4.6, 27, 0]);
  p.rod('concrete', 4.5, 4.5, 3, [0, 1.5, 9], false, 12);
}

/** Telegraph poles along x, `count` of them, with the wires between. */
function poles(p, { count = 8, gap = 44 }) {
  const end = (count - 1) / 2 * gap;
  for (let x = -end; x <= end; x += gap) { p.rod('rust', 0.5, 0.4, 19, [x, 9.5, 0], false, 6); p.box('rust', [0.5, 0.5, 7], [x, 17, 0]); }
  for (const z of [-3, 0, 3]) p.box('dark', [end * 2, 0.12, 0.12], [0, 17.4, z]);
}

/** A fuel stop, its pumps under a canopy, its long side along x. */
function station(p, { livery = 0 }) {
  const paint = LIVERIES[livery % LIVERIES.length];
  p.box('white', [26, 8, 12], [-4, 4, 12]);
  p.box('glass', [20, 4, 0.5], [-4, 4, 5.9]);
  p.box(paint, [40, 2, 20], [0, 12, -6]);
  p.box('white', [40.4, 0.7, 20.4], [0, 11.6, -6]);
  for (const x of [-14, 14]) { p.box('white', [1.2, 11, 1.2], [x, 5.5, -6]); for (const s of [-1, 1]) p.box(paint, [2, 4, 1.6], [x + s * 3.6, 2, -6]); }
  p.rod('grey', 0.6, 0.6, 26, [26, 13, -8], false, 6);
  p.rod(paint, 5, 5, 1.4, [26, 27, -8], false, 6);
}

/** The farm truck that won, on a slab by the road where it happened, nose to +x. */
function truck(p) {
  p.box('concrete', [40, 3, 18], [0, 1.5, 0]);
  p.box('white', [42, 0.6, 20], [0, 3.3, 0]);
  p.box('green', [8, 7, 8], [6, 9.5, 0]);
  p.box('glass', [8.4, 2.6, 7], [6.2, 10.8, 0]);
  p.box('green', [6, 4, 7], [13, 8, 0]);
  p.box('rust', [16, 1, 9], [-6, 7, 0]);
  for (const s of [-1, 1]) p.box('rust', [16, 3, 0.5], [-6, 9, s * 4.3]);
  for (const x of [-10, -5, 0]) p.put('straw', new THREE.BoxGeometry(4.4, 3.4, 7), [x, 9.2, 0]);
  for (const s of [-1, 1]) for (const x of [-9, 11]) p.put('dark', new THREE.CylinderGeometry(2.1, 2.1, 1.4, 12).rotateX(Math.PI / 2), [x, 5.6, s * 4.4]);
}

/** Every kind there is. What a kind takes besides its place is in its own function. */
export const KINDS = { airliner, tower, hangar, windsock, tents, slab, ferry, boat, crane, lighthouse, containers, seawall, tank, watchtower, bunker, targets, chapel, hotel, villa, cypresses,
  offices, billboard, plinth, flags, works, brothers, barn, silo, bales, tractor, windpump, poles, station, truck };

/** Where one stands: { x, z, angle }. at: lap fraction. out: how far its middle is outside the wall on that side. turn: degrees from the way the road runs. */
export function placeOf({ at, side, out, turn = 0 }) {
  // A point to point track has no lap to wrap round, so its far end is the last sample. Turned round, a mark keeps its place.
  const i = wrapIndex(Math.round(at * (track.closed ? N : N - 1))), p = track.pts[i], off = side * (wallAt(track, i, side) + out);
  return { x: p.x + p.nx * off, z: p.y + p.ny * off, angle: p.angle + turn * Math.PI / 180 };
}

/** One of them, facing +x at 0, 0. */
export function buildLandmark(mark) {
  const parts = new Parts();
  KINDS[mark.kind](parts, mark);
  const group = parts.group();
  if (!mark.lean) return group;
  group.rotation.x = mark.lean * Math.PI / 180;
  return new THREE.Group().add(group);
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
