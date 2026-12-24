/** Kit: more things to bolt on: the finer ones the factories fit, and the sillier ones people add at home. See kitBits.js. */
import * as THREE from 'three';
import { STEEL, DARK, BLACK, CHROME, BRASS, rounded, ringX, discX, drumX, lathe, loft, slab, tube } from './podKit.js';

const RUST = 0x8a4b2a, WHITE = 0xe6e2d6, TIMBER = 0x8a6a42, TITANIUM = 0xa7a49c, CYAN = 0x59f0ff;
const BOTH = [-1, 1];

export const LIGHT = {
  /** A smooth ram scoop. */
  scoop(kit, color) {
    kit.add(loft([[-0.75, 0.02, 0.06, 2, 0.02], [-0.3, 0.12, 0.17, 2.6, 0.09], [0.3, 0.17, 0.2, 3, 0.14], [0.42, 0.17, 0.2, 3, 0.15], [0.42, 0.13, 0.16, 3, 0.15], [0.2, 0.1, 0.12, 3, 0.14]], 24), color, true);
    kit.put([0.3, 0.15, 0], discX(0.14, 14), BLACK, true);
  },
  /** One swept blade of a fin, standing up. */
  blade(kit, color, accent) {
    kit.add(slab([[0.5, -0.05], [-0.45, -0.05], [-0.95, 0.85], [-0.6, 0.85]], 0.045), color, true);
    kit.add(slab([[-0.42, 0.62], [-0.823, 0.62], [-0.952, 0.855], [-0.598, 0.855]], 0.055), accent, true);
  },
  /** A radio dish that turns to look at things. */
  dish(kit, color) {
    kit.put([0, 0.12, 0], new THREE.CylinderGeometry(0.1, 0.15, 0.26, 14), DARK, true);
    kit.at(new THREE.Matrix4().makeTranslation(0, 0.42, 0).multiply(new THREE.Matrix4().makeRotationZ(0.45)), () => {
      kit.add(lathe([[0, -0.08], [0.18, -0.05], [0.32, 0.04], [0.38, 0.13], [0.36, 0.13], [0.3, 0.06], [0, -0.05]], 24), color, true);
      for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; kit.rod([0.1, 0.33 * Math.cos(a), 0.33 * Math.sin(a)], [0.36, 0, 0], 0.01, TITANIUM, false, 4); }
      kit.put([0.37, 0, 0], drumX(0.04, 0.08, 10), 0xd2301e, true);
    });
  },
  /** A stack of coils with something glowing in the middle. */
  coil(kit, color) {
    kit.put([0, 0.36, 0], new THREE.CylinderGeometry(0.1, 0.1, 0.6, 14), CYAN, 'glow');
    for (let i = 0; i < 5; i++) kit.put([0, 0.12 + i * 0.12, 0], new THREE.TorusGeometry(0.2 - i * 0.015, 0.035, 6, 20).rotateX(Math.PI / 2), i % 2 ? 0xb0643a : color, i % 2 === 0);
    kit.put([0, 0.72, 0], new THREE.SphereGeometry(0.12, 14, 10), TITANIUM);
    kit.put([0, 0.03, 0], new THREE.CylinderGeometry(0.26, 0.3, 0.1, 16), DARK, true);
  },
  /** A chrome bird, wings back. */
  mascot(kit) {
    kit.put([0, 0.05, 0], new THREE.CylinderGeometry(0.07, 0.11, 0.12, 12), CHROME);
    kit.add(lathe([[0, -0.3], [0.05, -0.15], [0.07, 0.02], [0.04, 0.16], [0, 0.24]], 12).rotateZ(0.5).translate(0, 0.2, 0), CHROME);
    for (const s of BOTH) kit.add(slab([[0.12, 0], [-0.1, 0], [-0.5, 0.28], [-0.24, 0.3]], 0.025).rotateX(s * 0.6).translate(0, 0.22, s * 0.05), CHROME);
  },
  /** A row of bent chrome side pipes, sweeping back. */
  pipes(kit) {
    for (let i = 0; i < 4; i++) tube(kit, [[0.5 - i * 0.24, 0, -0.05], [0.48 - i * 0.24, 0.14 + i * 0.02, 0.02], [0.3 - i * 0.24, 0.22 + i * 0.045, 0.06], [-0.75 - i * 0.05, 0.24 + i * 0.09, 0.06]], 0.045, i === 2 ? 0xb58a5a : CHROME, false);
  },
  /** A garden parasol, open. Shade is worth having. */
  parasol(kit, color, accent) {
    kit.rod([0, 0, 0], [-0.1, 1.25, 0], 0.025, WHITE, true);
    for (let i = 0; i < 8; i++) kit.add(new THREE.ConeGeometry(0.62, 0.32, 3, 1, true, i / 8 * Math.PI * 2, Math.PI / 4).translate(-0.1, 1.2, 0), i % 2 ? color : accent, true);
    kit.put([-0.1, 1.39, 0], new THREE.SphereGeometry(0.04, 8, 6), BRASS);
  },
  /** Crates, roped, nobody asks what of. */
  crate(kit, color) {
    for (const [x, y, z, w] of [[0.22, 0.2, 0, 0.42], [-0.24, 0.17, 0.02, 0.36], [0.0, 0.52, 0, 0.32]]) {
      kit.put([x, y, z], rounded(w, w * 0.9, w * 1.2), TIMBER, true);
      for (const s of BOTH) { kit.put([x, y + s * w * 0.38, z], rounded(w + 0.03, 0.05, w * 1.2 + 0.03), 0xa8875a, true); kit.put([x + s * w * 0.4, y, z], rounded(0.05, w * 0.9, w * 1.2 + 0.03), 0xa8875a, true); }
    }
    kit.put([0, 0.34, 0], rounded(0.06, 0.8, 0.56), color, true);
    kit.put([0, 0.02, 0], rounded(1.0, 0.05, 0.56), DARK, true);
  },
  /** An aeroplane's wooden propeller, screwed on for luck. */
  propeller(kit, color) {
    kit.rod([0, 0, 0], [0, 0.72, 0], 0.045, STEEL);
    for (const s of BOTH) {
      kit.add(new THREE.SphereGeometry(1, 14, 8).scale(0.03, 0.35, 0.09).rotateY(0.5).translate(0.1, s * 0.36, 0).rotateX(0.6).translate(0, 0.74, 0), TIMBER, true);
      kit.add(new THREE.SphereGeometry(1, 10, 6).scale(0.034, 0.08, 0.085).rotateY(0.5).translate(0.1, s * 0.62, 0).rotateX(0.6).translate(0, 0.74, 0), color, true);
    }
    kit.put([0.05, 0.74, 0], lathe([[0.09, -0.14], [0.09, 0.05], [0.05, 0.16], [0, 0.2]], 14), BRASS);
  },
  /** A circular saw blade off something big. */
  saw(kit, color) {
    const teeth = Array.from({ length: 48 }, (_, i) => { const a = i / 48 * Math.PI * 2, r = i % 2 ? 0.52 : 0.6; return [Math.cos(a + (i % 2 ? 0 : 0.05)) * r, Math.sin(a + (i % 2 ? 0 : 0.05)) * r]; });
    kit.add(slab(teeth, 0.03).translate(0, 0.42, 0), 0xb4b8b8);
    kit.put([0, 0.42, 0], new THREE.CylinderGeometry(0.16, 0.16, 0.12, 14).rotateX(Math.PI / 2), color, true);
    kit.put([0, 0.1, 0], rounded(0.8, 0.2, 0.2), color, true);
    kit.put([-0.12, 0.5, 0], new THREE.TorusGeometry(0.58, 0.05, 5, 18, Math.PI * 0.8).rotateZ(Math.PI * 0.55), RUST, true);
  },
  /** A weathercock. It always points at whoever is winning. */
  weathercock(kit, color) {
    kit.rod([0, 0, 0], [0, 0.95, 0], 0.022, DARK);
    kit.rod([-0.34, 0.6, 0], [0.34, 0.6, 0], 0.014, DARK, false, 5);
    kit.rod([0, 0.6, -0.34], [0, 0.6, 0.34], 0.014, DARK, false, 5);
    kit.add(slab([[0.34, 0.24], [0.26, 0.38], [0.18, 0.36], [0.06, 0.14], [-0.12, 0.16], [-0.36, 0.44], [-0.4, 0.2], [-0.2, 0.0], [0.08, 0.0], [0.24, 0.2]], 0.025).translate(0, 0.94, 0), color, true);
    kit.add(new THREE.ConeGeometry(0.05, 0.14, 4).rotateZ(-Math.PI / 2).translate(0.38, 0.6, 0), BRASS);
  },
  /** A garden gnome, along for the ride. */
  gnome(kit, color) {
    kit.put([0, 0.15, 0], new THREE.ConeGeometry(0.15, 0.34, 12), 0x2f5a8c, true);
    kit.put([0, 0.36, 0], new THREE.SphereGeometry(0.1, 12, 8), 0xc88a62, true);
    kit.add(new THREE.ConeGeometry(0.09, 0.2, 10).rotateX(Math.PI).rotateZ(0.2).translate(0.06, 0.26, 0), WHITE, true);
    kit.put([-0.01, 0.55, 0], new THREE.ConeGeometry(0.115, 0.32, 12).rotateZ(0.14), color, true);
    for (const s of BOTH) kit.put([0.05, 0.02, s * 0.07], rounded(0.14, 0.06, 0.07), BLACK, true);
    kit.rod([0.12, 0.0, 0.17], [0.12, 0.62, 0.17], 0.014, TIMBER, true, 5);
  },
  /** A cable drum, half unwound. */
  drum(kit, color) {
    for (const s of BOTH) { kit.put([0, 0.36, s * 0.24], new THREE.CylinderGeometry(0.36, 0.36, 0.05, 20).rotateX(Math.PI / 2), TIMBER, true); kit.put([0, 0.36, s * 0.27], new THREE.CylinderGeometry(0.08, 0.08, 0.04, 10).rotateX(Math.PI / 2), STEEL); }
    kit.put([0, 0.36, 0], new THREE.CylinderGeometry(0.26, 0.26, 0.44, 18).rotateX(Math.PI / 2), color, true);
    for (const z of [-0.16, -0.05, 0.06, 0.17]) kit.put([0, 0.36, z], new THREE.TorusGeometry(0.265, 0.03, 5, 18), BLACK, true);
    for (const x of BOTH) kit.put([x * 0.34, 0.05, 0], rounded(0.12, 0.14, 0.56), DARK, true);
  },
  /** A round clock face in a brass case, ten minutes slow. */
  clock(kit) {
    kit.put([0, 0.05, 0], new THREE.CylinderGeometry(0.08, 0.12, 0.12, 12), BRASS);
    kit.put([0, 0.3, 0], drumX(0.24, 0.14, 22), BRASS);
    kit.put([0.072, 0.3, 0], discX(0.2, 22), 0xf4efe0, true);
    kit.put([0.07, 0.3, 0], ringX(0.215, 0.022, 22, 5), BRASS);
    kit.rod([0.08, 0.3, 0], [0.08, 0.45, 0.03], 0.012, BLACK, true, 4);
    kit.rod([0.08, 0.3, 0], [0.08, 0.3, -0.1], 0.015, BLACK, true, 4);
  },
};
