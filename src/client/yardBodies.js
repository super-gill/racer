/**
 * Kit: a second yardful of cockpits from the workshops (the first is in kitBodies.js). Looks only.
 *
 *   garrison   lorry       an army lorry's cab under a canvas tilt
 *              casemate    a low armoured hull with a slot to look out of
 *   deepcut    dumper      a quarry dump truck: a cab on one side, a tipping body behind
 *              roller      a road roller, drum first, under a tin canopy
 *   backyard   caravan     a holiday caravan with a windscreen cut in the front
 *              milkfloat   a milk float, still on its round
 *              combine     a combine harvester's cab over its reel
 *   shipyard   submarine   a midget submarine with somebody standing in the conning tower
 *              hovercraft  a rubber skirt, a deck and a caged fan
 *   boneyard   trainer     two seats of a jet trainer, one of them empty
 */
import * as THREE from 'three';
import { STEEL, DARK, BLACK, RUBBER, CHROME, BRASS, LAMP, rounded, rivet, ringX, discX, drumX, lathe, loft, pilot, slab, sweep, tube } from './podKit.js';

const GLASS = 0x9fc3c8, PANE = 0x14232c, RUST = 0x8a4b2a, TIMBER = 0x8a6a42, CREAM = 0xd8ceb0, BARE = 0xa9adad, PRIMER = 0x8f9a5a, CANVAS = 0x8c845c, ROPE = 0xc9b26a, WHITE = 0xe6e2d6;
const BOTH = [-1, 1];
const lampAt = (kit, x, y, z, r, shell = /** @type {any} */ (BLACK)) => { kit.put([x, y, z], drumX(r, r * 1.1, 16), shell, true); kit.put([x + r * 0.56, y, z], discX(r * 0.86, 16), LAMP, 'glow'); };
const seat = (kit, x, y, color = 0x3a3026, z = 0) => { kit.put([x, y, z], rounded(0.5, 0.16, 0.56), color, true); kit.put([x - 0.28, y + 0.32, z], rounded(0.1, 0.6, 0.54, 0.05), color, true); };
/** A flat pane in a frame, standing across the pod, tipped back by lean. */
const screen = (kit, [x, y, z], h, w, lean, frame, pane = GLASS, finish = /** @type {any} */ ('glass')) => kit.at(new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationZ(lean)), () => {
  kit.put([0, 0, 0], rounded(0.02, h, w), pane, finish);
  for (const s of BOTH) { kit.put([0, s * h / 2, 0], rounded(0.05, 0.05, w + 0.05), frame, true); kit.put([0, 0, s * w / 2], rounded(0.05, h, 0.05), frame, true); }
});

export const YARD_BODIES = {
  lorry(kit, { base, accent }) {
    const drab = new THREE.Color(base), dark = drab.clone().multiplyScalar(0.6);
    for (const s of BOTH) kit.put([-0.1, -0.5, s * 0.42], rounded(3.6, 0.18, 0.14, 0.02), DARK, true);
    // A flat bonnet with a brush guard, a square cab, a canvas tilt on hoops.
    kit.add(slab([[1.6, -0.3], [1.6, 0.3], [0.62, 0.44], [0.62, -0.3]], 0.94), drab, true);
    for (let i = 0; i < 7; i++) kit.put([1.62, 0.0, -0.3 + i * 0.1], rounded(0.04, 0.46, 0.05), BLACK, true);
    for (const z of [-0.44, -0.15, 0.15, 0.44]) kit.rod([1.74, -0.4, z], [1.74, 0.34, z], 0.024, dark, true, 5);
    for (const y of [-0.12, 0.34]) kit.rod([1.74, y, -0.44], [1.74, y, 0.44], 0.024, dark, true, 5);
    kit.put([1.82, -0.42, 0], rounded(0.12, 0.2, 1.84, 0.03), dark, true);
    kit.put([0.18, 0.22, 0], rounded(0.94, 1.1, 1.62, 0.06), drab, true);
    for (const z of [-0.38, 0.38]) screen(kit, [0.62, 0.96, z], 0.44, 0.7, 0.14, drab, PANE, false);
    kit.put([0.16, 1.2, 0], rounded(0.98, 0.08, 1.62, 0.03), CANVAS, true);
    kit.put([-0.28, 0.98, 0], rounded(0.06, 0.4, 1.56), CANVAS, true);
    // A hatch in the roof with a ring for something they took away.
    kit.put([0.12, 1.28, 0.3], new THREE.TorusGeometry(0.34, 0.045, 6, 24).rotateX(Math.PI / 2), DARK);
    for (const s of BOTH) {
      kit.put([0.2, 0.92, s * 0.8], rounded(0.72, 0.42, 0.05), PANE);
      kit.put([0.2, 0.2, s * 0.82], rounded(0.76, 0.86, 0.03), dark, true);
      kit.put([-0.06, 0.42, s * 0.845], rounded(0.14, 0.04, 0.04), STEEL);
      kit.add(slab([[1.7, -0.22], [1.62, 0.08], [0.82, 0.12], [0.58, -0.3], [0.68, -0.3], [0.86, 0.05], [1.56, 0.0], [1.62, -0.22]], 0.42, s * 0.7), drab, true);
      lampAt(kit, 1.5, 0.3, s * 0.72, 0.13, drab);
      kit.put([0.1, -0.44, s * 0.86], rounded(0.9, 0.06, 0.26), DARK, true);
      // Drop sides, stakes, cans in a rack underneath.
      kit.put([-1.18, 0.06, s * 0.84], rounded(1.62, 0.44, 0.06), drab, true);
      for (const x of [-0.5, -1.18, -1.86]) kit.put([x, 0.06, s * 0.88], rounded(0.09, 0.5, 0.05), dark, true);
      for (const x of [-0.95, -1.28]) kit.put([x, -0.34, s * 0.72], rounded(0.28, 0.34, 0.18, 0.04), 0x5a5a38, true);
      for (let i = 0; i < 7; i++) kit.rod([-0.48 - i * 0.22, 0.34, s * 0.845], [-0.48 - i * 0.22, 0.18, s * 0.885], 0.014, ROPE, true, 4);
    }
    kit.put([-1.18, -0.16, 0], rounded(1.66, 0.08, 1.66), TIMBER, true);
    const tilt = sweep([[-2.0, 0.66, 0.8, 3.2, 0.62], [-1.75, 0.7, 0.83, 3.2, 0.64], [-1.47, 0.66, 0.81, 3.2, 0.62], [-1.2, 0.7, 0.83, 3.2, 0.64], [-0.92, 0.66, 0.81, 3.2, 0.62], [-0.65, 0.7, 0.83, 3.2, 0.64], [-0.38, 0.66, 0.8, 3.2, 0.62]], 2);
    kit.add(loft([...tilt.slice(0, -1), [-0.38, 0.66, 0.8, 3.2, 0.62], [-0.38, 0.01, 0.01, 2, 0.62]], 28), CANVAS, true);
    kit.add(loft([[-1.98, 0.56, 0.68, 3.2, 0.62], [-1.98, 0.01, 0.01, 2, 0.62]], 24).translate(-0.03, 0, 0), BLACK, true);
    kit.put([-0.9, 1.35, 0], rounded(0.5, 0.02, 0.5), accent, true);
  },

  casemate(kit, { base, accent }) {
    const plate = new THREE.Color(base), dark = plate.clone().multiplyScalar(0.55);
    // Everything slopes. A slot, a gun mantlet with no gun, tracks' guards with nothing under them.
    kit.add(slab([[1.95, -0.32], [1.35, 0.22], [-1.7, 0.22], [-1.85, -0.1], [-1.55, -0.58], [1.5, -0.58]], 1.3), plate, true);
    kit.add(loft([[-1.45, 0.01, 0.01, 6, 0.44], [-1.45, 0.3, 0.7, 7, 0.44], [-1.35, 0.34, 0.74, 7, 0.46], [0.25, 0.36, 0.74, 7, 0.5], [0.92, 0.1, 0.62, 7, 0.3], [0.95, 0.01, 0.01, 6, 0.3]], 32), plate, true);
    kit.put([0.6, 0.53, -0.1], new THREE.SphereGeometry(0.27, 18, 12).scale(1, 0.8, 1.15), dark, true);
    kit.put([0.84, 0.53, -0.1], drumX(0.11, 0.22, 14), STEEL);
    kit.put([0.955, 0.53, -0.1], discX(0.08, 12), BLACK, true);
    kit.put([0.42, 0.73, 0.38], rounded(0.12, 0.09, 0.36), BLACK, true);
    kit.put([0.46, 0.8, 0.38], rounded(0.22, 0.05, 0.46).rotateZ(-0.35), dark, true);
    for (const s of BOTH) {
      kit.put([0.0, 0.1, s * 0.84], rounded(3.4, 0.07, 0.4), dark, true);
      for (let i = 0; i < 5; i++) kit.put([-1.3 + i * 0.66, -0.2, s * 0.99], rounded(0.62, 0.52, 0.05), i === 3 && s > 0 ? RUST : plate, true);
      for (let i = 0; i < 5; i++) for (const y of [-0.38, -0.02]) kit.put([-1.3 + i * 0.66, y, s * 1.02], rivet(0.035), STEEL);
      kit.add(new THREE.TorusGeometry(0.2, 0.05, 6, 16).translate(0, 0, 0).rotateX(Math.PI / 2).rotateY(0.3).translate(1.35, -0.1, s * 0.4), DARK);
      lampAt(kit, 1.55, 0.2, s * 0.84, 0.1, dark);
      // Spare links along the flank, a tool roll, smoke dischargers.
      for (let i = 0; i < 5; i++) kit.put([-0.95 + i * 0.24, 0.45, s * 0.77], rounded(0.2, 0.26, 0.05), 0x4a4038);
      for (let i = 0; i < 3; i++) kit.at(new THREE.Matrix4().makeTranslation(0.35 - i * 0.14, 0.74, s * 0.62).multiply(new THREE.Matrix4().makeRotationZ(0.7)), () => kit.put([0.1, 0, 0], drumX(0.05, 0.22, 10), DARK, true));
      kit.rod([-1.65, 0.42, s * 0.5], [-1.95, 0.42, s * 0.5], 0.09, RUST, true, 12);
    }
    // Hatch open, somebody's head out of it, tarpaulin on the back deck.
    kit.put([-0.35, 0.86, 0.2], new THREE.CylinderGeometry(0.34, 0.38, 0.1, 18), dark, true);
    kit.put([-0.35, 0.915, 0.2], new THREE.CircleGeometry(0.29, 18).rotateX(-Math.PI / 2), BLACK, true);
    kit.put([-0.68, 1.12, 0.2], new THREE.CylinderGeometry(0.32, 0.32, 0.06, 18).rotateZ(1.35), dark, true);
    pilot(kit, [-0.35, 0.42, 0.2], { suit: 0x4f5238, helmet: 0x3a2c20, goggles: true });
    kit.put([-1.62, 0.34, 0], drumX(0.17, 0.2, 12).rotateY(Math.PI / 2).scale(1, 1, 6), 0x7a7a52, true);
    for (let i = 0; i < 5; i++) kit.put([-1.05, 0.81, -0.5 + i * 0.12], rounded(0.5, 0.02, 0.05), BLACK, true);
    kit.put([-0.9, 0.84, -0.5], rounded(0.36, 0.03, 0.34), accent, true);
  },

  dumper(kit, { base }) {
    const yellow = base, dark = 0x2a2824;
    for (const s of BOTH) kit.put([0, -0.42, s * 0.4], rounded(3.4, 0.26, 0.2, 0.03), dark, true);
    // The nose: a radiator on one side, a little cab on the other, a stair up the front.
    kit.put([1.25, 0.02, 0], rounded(0.9, 0.66, 1.72, 0.05), yellow, true);
    for (let i = 0; i < 9; i++) kit.put([1.72, 0.06, -0.72 + i * 0.09], rounded(0.05, 0.5, 0.04), dark, true);
    kit.put([1.76, -0.38, 0], rounded(0.16, 0.24, 1.86, 0.03), dark, true);
    kit.put([1.15, 0.4, 0], rounded(1.15, 0.06, 1.9), dark, true);
    for (const s of BOTH) {
      lampAt(kit, 1.72, -0.12, s * 0.74, 0.12, dark);
      tube(kit, [[1.66, 0.42, s * 0.92], [1.66, 0.82, s * 0.92], [0.7, 0.82, s * 0.92], [0.62, 0.42, s * 0.92]], 0.022, WHITE);
      kit.put([0.95, -0.42, s * 0.8], new THREE.CylinderGeometry(0.4, 0.4, 0.32, 20).rotateX(Math.PI / 2), RUBBER, true);
      kit.put([0.95, -0.42, s * 0.97], new THREE.CylinderGeometry(0.2, 0.22, 0.04, 16).rotateX(Math.PI / 2), yellow, true);
      for (let i = 0; i < 14; i++) kit.add(rounded(0.1, 0.07, 0.34).translate(0, 0.4, 0).rotateZ(i / 14 * Math.PI * 2).translate(0.95, -0.42, s * 0.8), RUBBER, true);
    }
    for (let i = 0; i < 4; i++) kit.put([1.84, -0.3 + i * 0.2, 0.12], rounded(0.14, 0.03, 0.4), STEEL);
    kit.put([1.0, 0.86, -0.42], rounded(0.8, 0.86, 0.84, 0.05), yellow, true);
    kit.put([1.0, 1.32, -0.42], rounded(1.0, 0.07, 0.98), dark, true);
    kit.put([1.41, 0.98, -0.42], rounded(0.03, 0.46, 0.7), PANE);
    for (const s of BOTH) kit.put([1.0, 0.98, -0.42 + s * 0.425], rounded(0.62, 0.46, 0.03), PANE);
    kit.put([1.02, 1.42, -0.42], new THREE.CylinderGeometry(0.09, 0.09, 0.14, 12), 0xff9a20, 'glow');
    kit.put([1.05, 0.62, 0.5], new THREE.CylinderGeometry(0.16, 0.16, 0.4, 14), dark, true);
    kit.rod([0.75, 0.42, 0.72], [0.75, 1.15, 0.72], 0.06, RUST, true);
    // The body: a scoop of plate with ribs, a lip out over the nose, a load of rocks.
    const side = [[0.85, 1.34], [0.5, 0.98], [0.42, 0.34], [-1.55, 0.02], [-2.0, 0.42], [-2.0, 0.86], [0.46, 1.34]];
    for (const s of BOTH) {
      kit.add(slab([[0.44, 1.2], [0.42, 0.34], [-1.55, 0.02], [-2.0, 0.42], [-1.95, 0.86]], 0.07, s * 0.88), yellow, true);
      for (const x of [0.2, -0.35, -0.9, -1.45]) kit.rod([x, 0.32 + (x - 0.2) * 0.16, s * 0.94], [x, 1.14 + (x - 0.2) * 0.15, s * 0.94], 0.05, yellow, true, 4);
      kit.rod([0.46, 1.22, s * 0.92], [-1.95, 0.86, s * 0.92], 0.06, yellow, true, 6);
      kit.rod([-0.1, -0.3, s * 0.35], [-0.6, 0.2, s * 0.35], 0.09, CHROME, false, 12);
    }
    kit.add(slab([[0.42, 0.34], [-1.55, 0.02], [-2.0, 0.42], [-2.0, 0.36], [-1.56, -0.06], [0.5, 0.28], [0.52, 1.2], [0.44, 1.2]], 1.72), yellow, true);
    kit.add(slab([[0.44, 1.18], [side[0][0] + 0.2, 1.42], [side[0][0] + 0.2, 1.48], [0.44, 1.26]], 0.86, 0.45), yellow, true);
    for (const [i, [x, y, z]] of [[-0.1, 0.72, 0.4], [-0.35, 0.86, -0.3], [-0.75, 0.62, 0.15], [-1.1, 0.6, -0.4], [-1.2, 0.5, 0.45], [-1.55, 0.44, 0.05], [0.12, 0.7, -0.45], [-0.6, 0.5, 0.6], [-0.5, 0.55, -0.62], [-1.6, 0.42, -0.5]].entries()) {
      const rock = new THREE.DodecahedronGeometry(0.3 + (i % 3) * 0.05, 0).rotateX(i * 2.1).rotateZ(i);
      kit.put([x, y, z], rock, i % 2 ? 0x5a4636 : 0x7a5a40, true);
    }
  },

  roller(kit, { base, accent }) {
    const paint = base, steel = 0x8a8a86;
    // The drum, in a yoke, with a scraper; a boiler of a bonnet behind it; a canopy on four posts.
    kit.put([1.4, -0.28, 0], new THREE.CylinderGeometry(0.56, 0.56, 1.5, 32).rotateX(Math.PI / 2), steel);
    for (const s of BOTH) {
      kit.put([1.4, -0.28, s * 0.76], new THREE.TorusGeometry(0.5, 0.05, 6, 28), 0x5a5854);
      for (let i = 0; i < 4; i++) kit.add(rounded(1.0, 0.1, 0.05).rotateZ(i / 4 * Math.PI).translate(1.4, -0.28, s * 0.74), DARK);
      kit.put([1.4, -0.28, s * 0.8], new THREE.CylinderGeometry(0.12, 0.12, 0.12, 14).rotateX(Math.PI / 2), BRASS);
      kit.add(slab([[1.5, -0.36], [1.5, -0.2], [1.36, -0.1], [1.0, 0.42], [0.84, 0.42], [1.28, -0.24], [1.3, -0.36]], 0.08, s * 0.88), paint, true);
    }
    kit.put([0.92, 0.42, 0], rounded(0.24, 0.16, 1.84, 0.03), paint, true);
    kit.put([0.8, -0.28, 0], rounded(0.05, 0.34, 1.4).rotateZ(-0.3), DARK, true);
    kit.put([0.3, 0.2, 0], drumX(0.45, 1.3, 26), paint, true);
    for (const x of [-0.25, 0.3, 0.85]) kit.put([x, 0.2, 0], drumX(0.462, 0.07, 26, true), BRASS);
    kit.put([0.96, 0.2, 0], lathe([[0.44, 0], [0.4, 0.05], [0, 0.07]], 24), DARK, true);
    kit.put([0.97, 0.2, 0], ringX(0.36, 0.02, 24, 5), BRASS);
    kit.put([0.62, 0.98, 0], new THREE.CylinderGeometry(0.12, 0.14, 0.86, 16), DARK, true);
    kit.put([0.62, 1.44, 0], new THREE.CylinderGeometry(0.19, 0.13, 0.12, 16), BRASS);
    kit.put([0.05, 0.74, 0], new THREE.SphereGeometry(0.17, 16, 10).scale(1, 1.1, 1), BRASS);
    // The flywheel spins on one side; two back rolls and a coal box.
    kit.put([0.2, 0.42, 0.62], new THREE.TorusGeometry(0.42, 0.055, 7, 28), accent, true);
    for (let i = 0; i < 3; i++) kit.add(rounded(0.8, 0.06, 0.04).rotateZ(i / 3 * Math.PI).translate(0.2, 0.42, 0.62), accent, true);
    kit.rod([0.2, 0.42, 0.3], [0.2, 0.42, 0.66], 0.05, STEEL);
    for (const s of BOTH) {
      kit.put([-0.95, -0.26, s * 0.8], new THREE.CylinderGeometry(0.58, 0.58, 0.32, 30).rotateX(Math.PI / 2), steel);
      kit.put([-0.95, -0.26, s * 0.965], new THREE.TorusGeometry(0.5, 0.045, 6, 28), paint, true);
      for (let i = 0; i < 5; i++) kit.add(rounded(0.96, 0.07, 0.04).rotateZ(i / 5 * Math.PI).translate(-0.95, -0.26, s * 0.965), paint, true);
      kit.put([-0.95, -0.26, s * 0.99], new THREE.CylinderGeometry(0.1, 0.1, 0.08, 12).rotateX(Math.PI / 2), BRASS);
      for (const x of [0.4, -1.6]) kit.rod([x, 0.2, s * 0.6], [x, 1.52, s * 0.66], 0.035, BRASS, false, 7);
      for (let i = 0; i < 11; i++) kit.add(slab([[0, 0], [0.1, -0.12], [0.2, 0]], 0.02).translate(-1.68 + i * 0.2, 1.52, s * 0.72), accent, true);
    }
    kit.put([-0.6, 1.58, 0], rounded(2.4, 0.08, 1.52, 0.03), paint, true);
    kit.put([-0.6, 1.62, 0], rounded(2.0, 0.05, 1.1), CREAM, true);
    kit.put([-0.9, -0.06, 0], rounded(1.4, 0.36, 1.16, 0.04), paint, true);
    kit.put([-1.5, 0.28, 0], rounded(0.34, 0.5, 1.1, 0.04), paint, true);
    for (const [i, z] of [-0.3, 0, 0.32].entries()) kit.put([-1.5, 0.56, z], new THREE.DodecahedronGeometry(0.17, 0).rotateX(i), 0x17150f, true);
    seat(kit, -0.92, 0.22);
    kit.rod([-0.3, 0.2, 0], [-0.5, 0.66, 0], 0.025, STEEL);
    kit.put([-0.5, 0.66, 0], new THREE.TorusGeometry(0.22, 0.02, 6, 20).rotateX(Math.PI / 2).rotateZ(0.5), DARK);
    pilot(kit, [-0.92, 0.26, 0], { suit: 0x2f4a6a, helmet: 0x26282c, goggles: true, scarf: 0xb23a22 });
  },

  caravan(kit, { base, accent }) {
    // An egg of a box, two colours, a stripe where they meet, net curtains and a chimney.
    const shape = [[-1.75, 0.01, 0.01, 3, 0.36], [-1.75, 0.46, 0.7, 3.6, 0.34], [-1.45, 0.76, 0.84, 4, 0.4], [-0.3, 0.86, 0.88, 4.4, 0.42], [0.85, 0.78, 0.84, 4, 0.4], [1.25, 0.5, 0.72, 3.6, 0.3], [1.27, 0.01, 0.01, 3, 0.3]];
    kit.add(loft(shape, 40), CREAM, true);
    kit.add(loft([[-1.5, 0.3, 0.86, 7, -0.12], [-0.3, 0.32, 0.9, 7, -0.12], [0.9, 0.3, 0.86, 7, -0.12], [1.22, 0.24, 0.74, 6, -0.1], [1.23, 0.01, 0.01, 6, -0.1]], 36), base, true);
    kit.put([-0.25, -0.46, 0], rounded(2.6, 0.12, 1.3), DARK, true);
    for (const s of BOTH) {
      kit.put([-0.3, 0.2, s * 0.895], rounded(2.2, 0.05, 0.03), accent, true);
      for (const [x, w] of [[-1.0, 0.62], [0.52, 0.5]]) {
        kit.put([x, 0.6, s * 0.86], rounded(w + 0.08, 0.5, 0.05), BARE);
        kit.put([x, 0.6, s * 0.872], rounded(w, 0.42, 0.05), PANE);
        for (const q of BOTH) kit.put([x + q * w * 0.36, 0.6, s * 0.882], rounded(w * 0.24, 0.4, 0.04), WHITE, true);
      }
      kit.put([-0.55, -0.28, s * 0.93], new THREE.SphereGeometry(0.42, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(1.2, 0.8, 0.3), base, true);
      kit.put([-0.55, -0.4, s * 0.9], new THREE.CylinderGeometry(0.27, 0.27, 0.16, 18).rotateX(Math.PI / 2), RUBBER, true);
      kit.put([-0.55, -0.4, s * 0.99], new THREE.SphereGeometry(0.16, 12, 6).scale(1, 1, 0.3), CHROME);
      // A flowerbox under each front window.
      kit.put([0.52, 0.28, s * 0.94], rounded(0.52, 0.13, 0.12), TIMBER, true);
      for (let i = 0; i < 5; i++) kit.put([0.34 + i * 0.09, 0.4, s * 0.94], new THREE.IcosahedronGeometry(0.06, 0), [0xd2301e, 0xf0c020, 0xe070a0][i % 3], true);
      kit.put([1.22, 0.0, s * 0.5], drumX(0.13, 0.1, 16), CHROME);
      kit.put([1.28, 0.0, s * 0.5], discX(0.11, 16), LAMP, 'glow');
    }
    kit.put([-0.12, 0.38, 0.9], rounded(0.52, 1.12, 0.03), base, true);
    kit.put([-0.12, 0.62, 0.92], rounded(0.3, 0.36, 0.02), PANE);
    // Somebody sawed a hole in the front and fitted the windscreen of something smaller.
    screen(kit, [1.12, 0.66, 0], 0.5, 1.1, 0.42, RUST, PANE, false);
    kit.put([1.3, 0.66, 0.02], rounded(0.02, 0.03, 0.6).rotateX(0.5), BLACK, true);
    kit.put([-0.7, 1.32, 0], rounded(0.7, 0.1, 0.66, 0.03), BARE);
    kit.put([-1.25, 1.36, 0.4], new THREE.CylinderGeometry(0.07, 0.07, 0.5, 10), BARE);
    kit.put([-1.25, 1.66, 0.4], new THREE.ConeGeometry(0.15, 0.12, 12), BARE);
    // The hitch, still on; gas bottles sitting on it.
    for (const s of BOTH) kit.rod([1.2, -0.44, s * 0.4], [1.95, -0.44, 0], 0.045, DARK);
    kit.put([1.98, -0.42, 0], new THREE.SphereGeometry(0.09, 12, 8), CHROME);
    for (const [z, c] of [[-0.17, 0xc8401e], [0.17, 0x2f6fb0]]) kit.put([1.45, -0.2, z], new THREE.CapsuleGeometry(0.14, 0.22, 4, 12), c, true);
    tube(kit, [[0.9, 1.22, -0.5], [0.9, 1.95, -0.5], [0.75, 2.05, -0.5]], 0.012, STEEL, false, 4);
  },

  milkfloat(kit, { base, accent }) {
    kit.put([-0.2, -0.4, 0], rounded(3.3, 0.2, 1.2, 0.03), DARK, true);
    // A round little cab with no doors, a flat roof all the way back, and crates.
    kit.add(loft(sweep([[0.5, 0.5, 0.82, 4, 0.0], [1.1, 0.48, 0.82, 4, -0.02], [1.6, 0.4, 0.7, 3.4, -0.06], [1.8, 0.22, 0.46, 3, -0.1], [1.84, 0.02, 0.04, 2, -0.1]]), 36), base, true);
    kit.put([1.76, -0.12, 0], new THREE.SphereGeometry(0.2, 16, 8).scale(0.5, 0.7, 1.7), accent, true);
    screen(kit, [1.24, 0.82, 0], 0.78, 1.34, 0.18, WHITE);
    for (const s of BOTH) {
      kit.rod([0.5, 0.35, s * 0.76], [0.5, 1.28, s * 0.76], 0.035, WHITE, true);
      kit.rod([-1.85, 0.0, s * 0.8], [-1.85, 1.28, s * 0.8], 0.035, WHITE, true);
      kit.put([1.66, 0.14, s * 0.5], drumX(0.13, 0.14, 16), CHROME);
      kit.put([1.735, 0.14, s * 0.5], discX(0.11, 16), LAMP, 'glow');
      kit.put([-0.68, 1.28, s * 0.84], rounded(2.4, 0.2, 0.05), accent, true);
      for (const [x, z] of [[1.0, 0.72], [-1.2, 0.72]]) { kit.put([x, -0.46, s * z], new THREE.CylinderGeometry(0.24, 0.24, 0.2, 18).rotateX(Math.PI / 2), RUBBER, true); kit.put([x, -0.46, s * (z + 0.105)], new THREE.CircleGeometry(0.13, 14).rotateY(s > 0 ? 0 : Math.PI), CREAM, true); }
      kit.put([-0.68, -0.18, s * 0.84], rounded(2.4, 0.26, 0.06), base, true);
    }
    kit.put([-0.3, 1.36, 0], rounded(3.2, 0.1, 1.72, 0.05), base, true);
    kit.put([-0.7, -0.06, 0], rounded(2.4, 0.06, 1.66), TIMBER, true);
    // Bottles in their crates: a red top, a silver top, one crate already round the corner.
    const bottle = (x, y, z, top) => { kit.put([x, y + 0.13, z], new THREE.CylinderGeometry(0.052, 0.06, 0.26, 7), 0xf6f4ea, true); kit.put([x, y + 0.31, z], new THREE.CylinderGeometry(0.03, 0.045, 0.12, 6), 0xf6f4ea, true); kit.put([x, y + 0.38, z], new THREE.CylinderGeometry(0.036, 0.036, 0.03, 6), top, true); };
    for (const [i, x] of [-0.0, -0.62, -1.24].entries()) for (const [j, z] of [-0.42, 0.42].entries()) for (const row of [0, 1]) {
      if (i === 1 && j === 1 && row) continue;
      const y = -0.02 + row * 0.46;
      for (const h of [0.03, 0.2]) { for (const s of BOTH) { kit.put([x, y + h, z + s * 0.36], rounded(0.56, 0.06, 0.03), i % 2 ? 0x2f6fb0 : 0xc8401e, true); kit.put([x + s * 0.27, y + h, z], rounded(0.03, 0.06, 0.72), i % 2 ? 0x2f6fb0 : 0xc8401e, true); } }
      for (const dx of [-0.16, 0.0, 0.16]) for (const dz of [-0.24, 0, 0.24]) if (Math.abs(dz) + (dx > 0.1 ? 0 : 1) > 0.9 || dz * z > 0) bottle(x + dx, y, z + dz, (i + j) % 2 ? 0xc0281e : 0xc8ccd0);
    }
    seat(kit, 0.62, 0.12, 0x2a2a30);
    kit.put([1.02, 0.52, 0], new THREE.TorusGeometry(0.21, 0.02, 6, 20).rotateY(Math.PI / 2).rotateZ(-0.6), BLACK, true);
    pilot(kit, [0.62, 0.16, 0], { suit: 0xe8e8e4, helmet: 0xf4f4f0, goggles: true });
  },

  combine(kit, { base, accent }) {
    // Body, grain tank, and a cab of glass hung out over the front.
    kit.put([-0.85, 0.12, 0], rounded(1.9, 1.05, 1.5, 0.08), base, true);
    kit.add(slab([[-1.9, 0.2], [-1.75, 0.64], [-1.4, 0.64], [-1.4, -0.3], [-2.1, -0.5], [-2.1, -0.38]], 1.36), base, true);
    kit.add(loft([[-1.55, 0.18, 0.62, 8, 0.8], [0.0, 0.18, 0.62, 8, 0.8]], 24), accent, true);
    kit.put([-0.78, 0.98, 0], rounded(1.45, 0.05, 1.16), 0xc9a040, true);
    kit.put([0.48, 0.62, 0], rounded(0.95, 1.1, 1.1, 0.06), base, true);
    kit.put([0.94, 0.72, 0], rounded(0.06, 0.84, 1.0), PANE);
    kit.put([0.52, 1.22, 0], rounded(1.25, 0.12, 1.28, 0.05), accent, true);
    for (const s of BOTH) {
      kit.put([0.5, 0.76, s * 0.545], rounded(0.7, 0.74, 0.05), PANE);
      for (let i = 0; i < 5; i++) kit.put([-0.6 - i * 0.18, 0.2, s * 0.76], rounded(0.12, 0.5, 0.03).rotateZ(0.2), 0x24221e, true);
      kit.put([1.16, 1.22, s * 0.45], drumX(0.1, 0.1, 14), BLACK, true);
      kit.put([1.22, 1.22, s * 0.45], discX(0.085, 14), LAMP, 'glow');
      for (const [x, r] of [[0.2, 0.4], [-1.4, 0.26]]) { kit.put([x, -0.42, s * 0.78], new THREE.CylinderGeometry(r, r, 0.26, 20).rotateX(Math.PI / 2), RUBBER, true); kit.put([x, -0.42, s * 0.915], new THREE.CylinderGeometry(r * 0.5, r * 0.5, 0.03, 16).rotateX(Math.PI / 2), accent, true); }
      kit.rod([0.4, -0.2, s * 0.5], [1.4, -0.42, s * 0.5], 0.06, DARK);
      kit.rod([0.9, 0.12, s * 0.8], [1.7, 0.1, s * 0.92], 0.045, base, true);
    }
    // The reel, out in front, and a tray with a knife along it.
    kit.add(slab([[1.05, -0.1], [1.05, -0.6], [1.95, -0.66], [1.95, -0.6], [1.15, -0.5], [1.12, -0.1]], 1.84), base, true);
    kit.put([1.68, 0.02, 0], new THREE.CylinderGeometry(0.045, 0.045, 1.84, 8).rotateX(Math.PI / 2), STEEL);
    for (const z of [-0.88, 0, 0.88]) for (let i = 0; i < 3; i++) kit.add(rounded(1.04, 0.05, 0.03).rotateZ(i / 3 * Math.PI + 0.3).translate(1.68, 0.02, z), accent, true);
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + 0.3, x = 1.68 + Math.cos(a) * 0.52, y = 0.02 + Math.sin(a) * 0.52;
      kit.put([x, y, 0], rounded(0.05, 0.1, 1.82), TIMBER, true);
      for (let k = 0; k < 7; k++) kit.rod([x, y, -0.78 + k * 0.26], [x - 0.05, y - 0.2, -0.78 + k * 0.26], 0.012, STEEL, false, 4);
    }
    // The spout it empties through, folded back; a ladder; straw it never quite got rid of.
    tube(kit, [[-0.2, 0.7, -0.66], [-0.2, 1.36, -0.66], [-0.4, 1.46, -0.66], [-1.9, 1.3, -0.6]], 0.12, base, true, 10);
    kit.put([-1.0, 1.35, 0.2], rounded(0.36, 0.2, 0.3), DARK, true);
    kit.rod([-1.2, 1.0, 0.4], [-1.2, 1.7, 0.4], 0.06, RUST, true);
    for (let i = 0; i < 12; i++) kit.add(rounded(0.4, 0.015, 0.02).rotateZ(-0.6 - (i % 3) * 0.3).rotateY(i).translate(-2.05, -0.36, -0.55 + i * 0.1), 0xd8b850, true);
  },

  submarine(kit, { base, accent }) {
    kit.add(loft(sweep([[-2.3, 0.05, 0.05, 2, -0.05], [-1.8, 0.26, 0.26, 2, -0.05], [-1.0, 0.52, 0.54, 2, -0.08], [0.0, 0.6, 0.62, 2, -0.08], [1.0, 0.56, 0.58, 2, -0.08], [1.7, 0.34, 0.36, 2, -0.08], [1.95, 0.02, 0.02, 2, -0.08]]), 36), base, true);
    kit.add(loft([[-1.55, 0.05, 0.16, 5, 0.42], [-0.9, 0.06, 0.3, 5, 0.52], [1.0, 0.06, 0.3, 5, 0.53], [1.55, 0.05, 0.12, 5, 0.38]], 20), DARK, true);
    // Limber holes, welded seams, planes at the bow, a screw in a ring.
    for (const x of [-1.0, -0.33, 0.33, 1.0]) kit.put([x, -0.08, 0], ringX(x === -1 ? 0.535 : x === 1 ? 0.575 : 0.62, 0.015, 34, 4), STEEL);
    for (const s of BOTH) {
      for (let i = 0; i < 8; i++) kit.put([-0.85 + i * 0.24, 0.4, s * 0.38], rounded(0.14, 0.06, 0.05).rotateX(s * 0.75), BLACK, true);
      kit.add(slab([[0.3, 0], [-0.24, 0], [-0.24, 0.42], [0.14, 0.42]], 0.05).rotateX(s * Math.PI / 2).translate(1.3, 0.02, s * 0.44), accent, true);
      kit.add(slab([[0.24, 0], [-0.24, 0], [-0.24, 0.5], [0.05, 0.5]], 0.05).rotateX(s * Math.PI / 2).translate(-1.75, -0.05, s * 0.2), base, true);
      // Saddle tanks, and a torpedo slung under each that he swears is a spare fuel tank.
      kit.put([-0.1, -0.22, s * 0.6], new THREE.CapsuleGeometry(0.24, 1.3, 5, 16).rotateZ(Math.PI / 2), base, true);
      kit.add(lathe([[0, -1.15], [0.05, -1.05], [0.12, -0.7], [0.13, 0.75], [0.09, 0.9], [0, 0.95]], 18).translate(0.0, -0.58, s * 0.46), 0x5a6a5e, true);
      kit.put([0.82, -0.58, s * 0.46], drumX(0.134, 0.12, 18, true), 0xc8281e, true);
    }
    kit.put([-1.72, -0.05, 0], slab([[0.26, 0.2], [-0.2, 0.2], [-0.26, 0.72], [-0.04, 0.72]], 0.05), accent, true);
    kit.put([-2.24, -0.05, 0], drumX(0.42, 0.2, 26, true), accent, true);
    kit.put([-2.24, -0.05, 0], ringX(0.42, 0.03, 26, 5), BRASS);
    for (let i = 0; i < 4; i++) kit.add(rounded(0.04, 0.34, 0.16).rotateY(0.6).translate(-2.26, 0.2, 0).rotateX(i / 4 * Math.PI * 2).translate(0, -0.05, 0), BRASS);
    // The tower, open at the top, with a periscope and a rail.
    kit.add(loft([[-0.78, 0.36, 0.05, 2.4, 0.82], [-0.5, 0.36, 0.34, 2.6, 0.82], [0.1, 0.36, 0.4, 2.6, 0.82], [0.45, 0.36, 0.24, 2.4, 0.82], [0.58, 0.36, 0.03, 2, 0.82]], 28), base, true);
    kit.put([-0.08, 1.17, 0], new THREE.CircleGeometry(0.33, 22).rotateX(-Math.PI / 2).scale(1.2, 1, 1), BLACK, true);
    kit.put([-0.08, 1.17, 0], new THREE.TorusGeometry(0.33, 0.045, 7, 26).rotateX(Math.PI / 2).scale(1.25, 1, 1), accent, true);
    kit.rod([-0.6, 1.1, 0], [-0.6, 1.95, 0], 0.045, STEEL);
    kit.put([-0.56, 1.98, 0], rounded(0.18, 0.13, 0.12, 0.03), STEEL);
    kit.put([-0.468, 1.98, 0], discX(0.045, 10), PANE);
    kit.rod([-0.72, 1.1, 0.1], [-0.8, 1.75, 0.1], 0.02, BRASS);
    pilot(kit, [-0.1, 0.62, 0], { suit: 0x23303e, helmet: 0xe8e4d8, goggles: true, scarf: 0xb23a22 });
    kit.put([0.32, 1.26, 0], new THREE.CylinderGeometry(0.28, 0.3, 0.18, 14, 1, true, Math.PI * 0.2, Math.PI * 0.6), GLASS, 'glass');
    kit.put([1.95, -0.08, 0], new THREE.SphereGeometry(0.07, 10, 8), BRASS);
  },

  hovercraft(kit, { base, accent }) {
    // A fat black skirt in segments; a deck; a car's cabin bolted to it; a fan in a cage.
    kit.add(loft(sweep([[-1.75, 0.2, 0.75, 4, -0.42], [-1.0, 0.26, 0.95, 4, -0.42], [0.8, 0.26, 0.95, 4, -0.42], [1.55, 0.24, 0.74, 3, -0.4], [1.95, 0.12, 0.3, 2.4, -0.38], [2.02, 0.01, 0.02, 2, -0.38]]), 40), RUBBER, true);
    for (const s of BOTH) for (let i = 0; i < 9; i++) kit.put([-1.35 + i * 0.29, -0.44, s * 0.94], new THREE.SphereGeometry(0.17, 10, 8).scale(0.95, 1.4, 0.4), 0x2a2928, true);
    kit.add(loft(sweep([[-1.8, 0.07, 0.72, 4, -0.12], [-1.0, 0.09, 0.9, 4, -0.12], [0.8, 0.09, 0.9, 4, -0.12], [1.55, 0.08, 0.68, 3, -0.12], [1.95, 0.04, 0.26, 2.4, -0.13], [2.0, 0.01, 0.02, 2, -0.13]]), 40), base, true);
    tube(kit, [[-1.75, -0.02, 0.7], [-1.0, -0.02, 0.91], [0.8, -0.02, 0.91], [1.55, -0.02, 0.68], [1.96, -0.02, 0.0], [1.55, -0.02, -0.68], [0.8, -0.02, -0.91], [-1.0, -0.02, -0.91], [-1.75, -0.02, -0.7]], 0.05, accent);
    kit.add(loft(sweep([[-0.75, 0.3, 0.56, 4, 0.16], [0.4, 0.3, 0.6, 4, 0.14], [1.05, 0.2, 0.5, 3.4, 0.06], [1.45, 0.04, 0.3, 3, 0.0]]), 30), base, true);
    kit.add(loft([[-0.72, 0.01, 0.01, 4, 0.6], [-0.72, 0.3, 0.5, 4.4, 0.6], [0.2, 0.32, 0.5, 4.4, 0.6], [0.66, 0.02, 0.44, 4, 0.36]], 26), PANE);
    kit.put([-0.28, 0.93, 0], rounded(1.1, 0.07, 0.98, 0.03), WHITE, true);
    for (const s of BOTH) {
      for (const x of [-0.7, -0.22, 0.22]) kit.rod([x, 0.38, s * 0.53], [x, 0.92, s * 0.49], 0.03, WHITE, true, 5);
      kit.rod([0.22, 0.92, s * 0.47], [0.7, 0.38, s * 0.45], 0.03, WHITE, true, 5);
      lampAt(kit, 1.32, 0.16, s * 0.26, 0.09, accent);
      // Rudders behind the fan.
      kit.put([-1.92, 0.68, s * 0.26], slab([[0.06, -0.5], [-0.26, -0.5], [-0.26, 0.5], [0.06, 0.5]], 0.03), accent, true);
      kit.put([-0.2, 0.12, s * 0.75], rounded(0.7, 0.24, 0.22, 0.04), TIMBER, true);
      tube(kit, [[0.75, 0.0, s * 0.84], [0.75, 0.3, s * 0.84], [-0.7, 0.3, s * 0.84], [-0.75, 0.0, s * 0.84]], 0.02, STEEL, false, 5);
    }
    const y = 0.66, r = 0.72;
    kit.put([-1.45, y, 0], lathe([[r, -0.2], [r + 0.07, -0.16], [r + 0.09, 0.16], [r + 0.02, 0.24], [r - 0.03, 0.12], [r, -0.2]], 36), accent, true);
    for (let i = 0; i < 4; i++) kit.add(rounded(0.04, 0.62, 0.17).rotateY(0.6).translate(0, 0.36, 0).rotateX(i / 4 * Math.PI * 2 + 0.4).translate(-1.45, y, 0), i === 2 ? RUST : TIMBER, true);
    kit.put([-1.42, y, 0], drumX(0.11, 0.3, 14), STEEL);
    for (const k of [0.33, 0.62]) kit.put([-1.2 + (1 - k) * 0.06, y, 0], ringX(r * k, 0.012, 26, 4), STEEL);
    for (let i = 0; i < 8; i++) kit.add(new THREE.CylinderGeometry(0.012, 0.012, r, 4).translate(-1.2, r / 2, 0).rotateX(i / 8 * Math.PI * 2).translate(0, y, 0), STEEL);
    kit.put([-1.0, 0.16, 0], rounded(0.5, 0.42, 0.5, 0.04), DARK, true);
    for (const s of BOTH) kit.rod([-1.0, 0.35, s * 0.2], [-0.95, 1.0, s * 0.56], 0.045, RUST, true);
  },

  trainer(kit, { base, accent }) {
    const hull = [[-1.95, 0.36, 0.34, 2.4, 0.12], [-1.2, 0.5, 0.52, 2.8, 0.1], [-0.3, 0.5, 0.54, 2.8, 0.04], [0.7, 0.42, 0.46, 2.6, -0.02], [1.5, 0.26, 0.28, 2.2, -0.08], [2.1, 0.08, 0.09, 2, -0.12], [2.25, 0.01, 0.01, 2, -0.12]];
    kit.add(loft(sweep(hull), 36), WHITE, true);
    kit.add(loft(sweep([[1.35, 0.306, 0.33, 2.3, -0.068], [1.7, 0.21, 0.23, 2.2, -0.095], [2.12, 0.082, 0.09, 2, -0.12], [2.3, 0.01, 0.01, 2, -0.12]]), 28), base, true);
    kit.rod([2.25, -0.12, 0], [2.75, -0.12, 0], 0.018, 0xd2301e, true, 6);
    kit.add(loft([[-1.95, 0.35, 0.33, 2.4, 0.12], [-1.95, 0.01, 0.01, 2, 0.12]], 24).translate(-0.01, 0, 0), BLACK, true);
    for (const [i, a] of [0.3, 1.4, 2.6, 3.9, 5.2].entries()) kit.add(rounded(0.2 + (i % 3) * 0.07, 0.03, 0.1).translate(-2.05, 0.33, 0).rotateX(a).translate(0, 0.12, 0), BARE);
    for (const s of BOTH) {
      // Cheek intakes, a flash of the display team's colours, wing roots cut off square, a panel in primer.
      kit.add(loft([[-1.6, 0.2, 0.05, 3, 0.05], [-0.9, 0.3, 0.17, 3.4, 0.04], [-0.12, 0.28, 0.17, 3.6, 0.04]], 20).translate(0, 0, s * 0.6), base, true);
      kit.add(loft([[-0.115, 0.23, 0.125, 3.6, 0.04], [-0.2, 0.01, 0.01, 2, 0.04]], 18).translate(0, 0, s * 0.6), BLACK, true);
      kit.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[1.45, -0.06, 0.29], [0.7, 0.02, 0.462], [-0.05, 0.08, 0.53]].map(([x, y, z]) => new THREE.Vector3(x, y, s * z))), 16, 0.045, 5), accent, true);
      kit.put([-0.95, -0.24, s * 0.72], rounded(1.05, 0.12, 0.5), WHITE, true);
      kit.put([-0.95, -0.24, s * 0.975], rounded(1.0, 0.09, 0.02), BARE);
      kit.put([-0.72, 0.2, s * 0.775], rounded(0.36, 0.2, 0.02), s > 0 ? PRIMER : 0xb06a3a, true);
      kit.put([-1.3, 0.58, s * 0.0], rounded(0.9, 0.1, 0.3, 0.03), WHITE, true);
    }
    // Two holes in a row. The back one has an ejector seat and a passenger in a net.
    kit.put([-0.12, 0.47, 0], rounded(1.75, 0.06, 0.62, 0.03), BARE);
    for (const x of [0.32, -0.62]) kit.put([x, 0.505, 0], rounded(0.72, 0.02, 0.5), BLACK, true);
    for (const x of [0.02, -0.92]) { kit.put([x, 0.66, 0], rounded(0.12, 0.6, 0.38, 0.04).rotateZ(0.18), 0x3a3d30, true); for (const z of [-0.09, 0.09]) kit.put([x - 0.06, 1.0, z], new THREE.TorusGeometry(0.05, 0.016, 5, 10), 0xe0b020, true); }
    kit.put([-0.62, 0.66, 0], rounded(0.36, 0.34, 0.38, 0.05), 0x7a5a34, true);
    for (const z of [-0.12, 0, 0.12]) kit.put([-0.62, 0.67, z], rounded(0.38, 0.36, 0.02), ROPE, true);
    pilot(kit, [0.26, 0.2, 0], { suit: 0x55603c, helmet: accent, visor: 0x2a1a08 });
    screen(kit, [0.78, 0.6, 0], 0.4, 0.46, 0.85, BARE);
    // The canopy, hinged open sideways and held up with a stick.
    kit.at(new THREE.Matrix4().makeTranslation(-0.62, 0.52, -0.3).multiply(new THREE.Matrix4().makeRotationX(-0.75)), () => {
      kit.add(new THREE.SphereGeometry(0.33, 22, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.6, 1.15, 1).translate(0, 0, 0.3), GLASS, 'glass');
      kit.add(new THREE.TorusGeometry(0.33, 0.022, 5, 30).rotateX(Math.PI / 2).scale(1.6, 1, 1).translate(0, 0, 0.3), BARE);
    });
    kit.add(slab([[0.5, 0], [-0.4, 0], [-0.75, 0.75], [-0.42, 0.75]], 0.06).translate(-1.5, 0.55, 0), base, true);
    kit.add(slab([[-0.62, 0.46], [-0.75, 0.75], [-0.42, 0.75], [-0.17, 0.46]], 0.07).translate(-1.5, 0.55, 0), accent, true);
    for (const s of BOTH) kit.put([1.55, -0.38, s * 0.0], drumX(0.04, 0.3, 8), CHROME);
  },
};

const STENCIL = '700 190px "Courier New", monospace', BLOCK = '900 170px "Arial Black", Arial, sans-serif';
const inked = (ink, font, paper = null) => ({ ink, paper, font });
/** Where the number, the stickers and the maker's badge go: see FITTINGS in makerBodies.js. */
export const YARD_FITTINGS = {
  lorry: { long: 3.7, half: 0.88, plates: -0.3, number: [0.2, 0.18, 0.84, 0.46, 0, 0, inked('#e4dfc8', STENCIL)],
    ads: [[-0.84, 0.06, 0.875, 0.44, 0], [-1.52, 0.06, 0.875, 0.44, 0], [-1.18, 0.74, 0.85, 0.5, 0]], badge: null },
  casemate: { long: 3.5, half: 1.0, plates: -0.2, number: [-0.64, -0.2, 1.02, 0.42, 0, 0, inked('#e4dfc8', STENCIL)],
    ads: [[0.02, -0.2, 1.02, 0.42, 0], [-1.3, -0.2, 1.02, 0.4, 0]], badge: null },
  dumper: { long: 3.5, half: 0.92, plates: -0.3, tow: -0.35, number: [-0.62, 0.62, 0.925, 0.42, 0, 0, inked('#1a1814', STENCIL)],
    ads: [[-1.18, 0.5, 0.925, 0.4, 0], [1.25, 0.08, 0.87, 0.44, 0], [-0.08, 0.7, 0.925, 0.4, 0]], badge: null },
  roller: { long: 3.6, half: 0.9, plates: -0.2, tow: [0.92, 0.42, 0.92], number: [-0.6, 1.34, 0.7, 0.34, 0, 0, inked('#1a1814', BLOCK, '#f0e6cc')],
    ads: [[-1.5, 0.28, 0.56, 0.3, 0]], badge: [-1.68, 0.28, 0, 0.44, 0] },
  caravan: { long: 3.2, half: 0.9, plates: -0.2, tow: -0.4, number: [-0.95, 0.06, 0.915, 0.36, 0, 0, inked('#f4ead0', BLOCK)],
    ads: [[0.55, 0.06, 0.915, 0.34, 0], [-1.36, 0.04, 0.9, 0.3, 0]], badge: [-1.77, 0.3, 0, 0.5, 0] },
  milkfloat: { long: 3.6, half: 0.88, plates: -0.25, tow: -0.35, number: [0.95, 0.02, 0.83, 0.44, 0, 0, inked('#f4ead0', BLOCK)],
    ads: [[-0.3, 1.28, 0.87, 0.6, 0], [-1.2, 1.28, 0.87, 0.6, 0], [-0.7, -0.18, 0.875, 0.5, 0]], badge: null },
  combine: { long: 3.6, half: 0.9, plates: -0.2, number: [-0.2, 0.22, 0.765, 0.44, 0, 0, inked('#f4ead0', BLOCK)],
    ads: [[-1.6, 0.3, 0.69, 0.36, 0], [-0.8, 0.8, 0.63, 0.5, 0]], badge: null },
  submarine: { long: 3.9, half: 0.8, plates: -0.35, tow: [1.25, -0.12, 0.5], number: [-0.05, 0.78, 0.405, 0.34, 0, 0, inked('#f0e6cc', STENCIL)],
    ads: [[-0.1, -0.2, 0.845, 0.4, 0], [0.62, 0.02, 0.6, 0.3, 0, -0.15]], badge: null },
  hovercraft: { long: 3.6, half: 0.95, plates: -0.1, number: [-0.2, 0.14, 0.87, 0.3, 0, 0, inked('#f4ead0', BLOCK)],
    ads: [[0.45, 0.16, 0.6, 0.36, 0.05], [-1.45, 1.1, 0.68, 0.3, 0, -0.65]], badge: null },
  trainer: { long: 3.9, half: 0.78, plates: -0.05, tow: [1.05, -0.05, 0.38], number: [-1.3, 0.16, 0.7, 0.36, -0.12, 0, inked('#1a1814', STENCIL)],
    ads: [[0.45, -0.18, 0.49, 0.3, 0.12, 0.2], [-0.5, 0.0, 0.775, 0.3, 0]], badge: null },
};
