/**
 * Kit: cockpits from the three factories, for the pods near the top of the ranking (kitbash.js). Each is drawn from
 * one idea, in one hand: nothing here came off anything else. Looks only.
 *
 *   vellani    barchetta  an open racer: a low screen, a hump behind the driver's head, a mouth you could lose a hand in
 *              needle     a long dart with the driver right at the back
 *              halo       a short tub with a hoop over it and a wing across the tail
 *   lab        capsule    a cone that has been somewhere very hot, heat shield first
 *              probe      gold foil, a dish and nobody's idea of streamlining
 *              torus      a ring with a cabin hanging in the middle
 *   coach      record     a land speed record car: one blade of a fin, driver behind the engine
 *              towncar    a state limousine, the driver out in the rain. stripped: with a cage where the curtains were
 *              concours   the same car rebuilt to race: one roof over the lot, everything smoothed in
 *              zephyr     the nose of an express train, in polished metal
 */
import * as THREE from 'three';
import { DARK, BLACK, CHROME, BRASS, LAMP, rounded, rivet, ringX, discX, drumX, lathe, loft, pilot, skin, slab, sweep, tube } from './podKit.js';

const GLASS = 0x9fc3c8, SMOKED = 0x101c26, CARBON = 0x1d1f22, TITANIUM = 0xa7a49c, LEATHER = 0x7a3a22, FOIL = 0xd8a02c, CYAN = 0x59f0ff, WHITE = 0xf0f1ee, CAGE = 0xd8dcdf;
const BOTH = [-1, 1];
/** Something standing at a place, turned: about X, then Y, then Z (radians). */
const at = (kit, [x, y, z], [rx, ry, rz], draw) => kit.at(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z), draw);
/** The hole a driver sits in: black inside, a padded edge. */
function hole(kit, [x, y, z], r, long, rim) {
  kit.put([x, y, z], new THREE.CircleGeometry(r, 26).rotateX(-Math.PI / 2).scale(long, 1, 1), 0x0d0b0a, true);
  kit.put([x, y, z], new THREE.TorusGeometry(r, 0.04, 7, 30).rotateX(Math.PI / 2).scale(long, 1, 1), rim, true);
}

export const FACTORY_BODIES = {
  barchetta(kit, { base, accent }) {
    kit.add(loft(sweep([[-2.15, 0.03, 0.3, 2.4, 0.2], [-1.9, 0.2, 0.62, 2.6, 0.14], [-1.1, 0.4, 0.88, 2.8, 0.04], [-0.2, 0.36, 0.84, 2.8, -0.02], [0.7, 0.36, 0.86, 2.6, -0.04], [1.5, 0.27, 0.68, 2.4, -0.1], [2.0, 0.14, 0.42, 2.2, -0.16], [2.15, 0.02, 0.2, 2, -0.17]]), 44), base, true);
    // The mouth, with a badge bar across it, and a stripe over everything.
    kit.put([2.0, -0.17, 0], new THREE.SphereGeometry(0.2, 20, 10).scale(0.95, 0.5, 1.75), BLACK, true);
    kit.put([2.16, -0.17, 0], rounded(0.03, 0.03, 0.62), CHROME);
    kit.add(loft(sweep([[0.42, 0.366, 0.15, 2.4, -0.03], [0.7, 0.372, 0.15, 2.4, -0.035], [1.5, 0.282, 0.13, 2.3, -0.095], [1.98, 0.16, 0.1, 2.2, -0.155]]), 20), accent, true);
    for (const s of BOTH) {
      // Haunches over wheels it never had, lamps under glass, a slash of a vent, twin pipes along the sill.
      kit.put([-1.15, 0.16, s * 0.62], new THREE.SphereGeometry(0.42, 22, 12).scale(1.9, 0.82, 0.72), base, true);
      kit.put([1.15, 0.02, s * 0.6], new THREE.SphereGeometry(0.36, 20, 12).scale(2.0, 0.8, 0.7), base, true);
      kit.put([1.68, 0.03, s * 0.6], new THREE.SphereGeometry(0.17, 16, 10).scale(1.5, 0.8, 0.8), LAMP, 'glow');
      kit.put([1.7, 0.035, s * 0.61], new THREE.SphereGeometry(0.2, 16, 10).scale(1.5, 0.82, 0.8), GLASS, 'glass');
      for (let i = 0; i < 4; i++) kit.put([0.12 - i * 0.13, 0.05, s * 0.84], rounded(0.05, 0.26, 0.05).rotateZ(-0.35), BLACK, true);
      for (const y of [-0.26, -0.37]) { kit.put([-0.55, y, s * 0.8], drumX(0.055, 1.9, 12), CHROME); kit.put([-1.52, y, s * 0.8], discX(0.04, 10).rotateY(Math.PI), BLACK, true); }
      kit.put([-2.0, 0.2, s * 0.42], drumX(0.085, 0.08, 14), 0xd2201a, 'glow');
      tube(kit, [[0.62, 0.32, s * 0.62], [0.52, 0.42, s * 0.76], [0.52, 0.44, s * 0.78]], 0.018, CHROME, false);
      kit.put([0.5, 0.45, s * 0.82], new THREE.SphereGeometry(0.075, 12, 8).scale(1.3, 0.8, 1), base, true);
    }
    hole(kit, [-0.1, 0.355, 0], 0.4, 1.25, LEATHER);
    // A hump that runs back from the headrest, and a screen no higher than it needs to be.
    kit.add(loft(sweep([[-1.95, 0.02, 0.04, 2, 0.26], [-1.4, 0.16, 0.17, 2, 0.4], [-0.75, 0.28, 0.26, 2, 0.42], [-0.6, 0.26, 0.24, 2, 0.42], [-0.58, 0.01, 0.01, 2, 0.42]]), 24), base, true);
    kit.put([-0.56, 0.52, 0], new THREE.SphereGeometry(0.15, 14, 8).scale(0.4, 1, 1.1), LEATHER, true);
    kit.put([0.0, 0.33, 0], new THREE.CylinderGeometry(0.44, 0.52, 0.24, 22, 1, true, Math.PI * 0.2, Math.PI * 0.6).scale(1.2, 1, 1), 0x9fc3c8, 'glass');
    kit.put([0.22, 0.48, 0], new THREE.TorusGeometry(0.17, 0.018, 7, 20).rotateY(Math.PI / 2).rotateZ(-0.4), 0x14100c, true);
    pilot(kit, [-0.22, -0.06, 0], { suit: 0xe8e4d8, helmet: accent, goggles: true });
  },

  needle(kit, { base, accent }) {
    kit.add(loft(sweep([[-2.2, 0.1, 0.12, 2, 0.16], [-1.6, 0.4, 0.44, 2.1, 0.12], [-0.9, 0.5, 0.56, 2.3, 0.04], [-0.1, 0.42, 0.5, 2.4, -0.02], [1.0, 0.26, 0.32, 2.2, -0.08], [2.0, 0.12, 0.14, 2, -0.12], [2.75, 0.02, 0.02, 2, -0.14]]), 40), base, true);
    kit.add(loft([[2.1, 0.108, 0.125, 2, -0.123], [2.45, 0.062, 0.07, 2, -0.132], [2.8, 0.018, 0.018, 2, -0.142]], 24), CHROME);
    // Canopy set far back, with a spine behind it that ends in a sting.
    kit.add(loft(sweep([[-1.7, 0.02, 0.02, 2, 0.46], [-1.3, 0.24, 0.24, 2, 0.44], [-0.75, 0.32, 0.33, 2, 0.4], [-0.15, 0.2, 0.27, 2, 0.34], [0.3, 0.01, 0.03, 2, 0.32]]), 30), SMOKED);
    for (const x of [-1.32, -0.42]) kit.put([x, 0.4, 0], ringX(x < -1 ? 0.27 : 0.295, 0.022, 26, 5), base, true);
    kit.add(slab([[0.75, 0], [-0.9, 0.05], [-1.2, 0.72], [-0.75, 0.74], [-0.2, 0.3]], 0.05).translate(-1.45, 0.42, 0), accent, true);
    kit.put([-2.45, 0.17, 0], drumX(0.025, 0.6, 8), CHROME);
    for (const s of BOTH) {
      // Outriggers: a swept blade each side carrying a slim pod.
      kit.add(slab([[0.75, 0], [-0.35, 0], [-0.85, 0.46], [-0.35, 0.46]], 0.045).rotateX(s * Math.PI / 2).translate(-0.55, -0.02, s * 0.44), base, true);
      kit.add(lathe([[0, -0.95], [0.08, -0.6], [0.125, 0], [0.1, 0.5], [0, 0.95]], 20).translate(-1.05, -0.02, s * 0.9), accent, true);
      kit.put([-0.12, -0.02, s * 0.9], new THREE.SphereGeometry(0.05, 10, 8), CHROME);
      kit.put([-0.05, 0.02, s * 0.49], new THREE.SphereGeometry(0.16, 16, 10).scale(2, 0.6, 0.35), BLACK, true);
      kit.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[2.0, -0.1, 0.14], [1.0, -0.04, 0.32], [-0.1, 0.03, 0.5], [-0.9, 0.09, 0.56]].map(([x, y, z]) => new THREE.Vector3(x, y, s * z))), 24, 0.014, 5), CHROME);
      kit.add(slab([[0.2, 0], [-0.2, 0], [-0.32, 0.3], [-0.14, 0.3]], 0.025).rotateX(s * Math.PI / 2).translate(1.75, -0.1, s * 0.15), accent, true);
    }
  },

  halo(kit, { base, accent }) {
    kit.add(loft(sweep([[-2.0, 0.18, 0.18, 2.6, 0.08], [-1.2, 0.42, 0.4, 3, 0.1], [-0.5, 0.46, 0.44, 3, 0.02], [0.3, 0.34, 0.42, 3, -0.06], [1.3, 0.22, 0.28, 2.6, -0.12], [2.1, 0.1, 0.16, 2.4, -0.2], [2.2, 0.02, 0.05, 2, -0.2]]), 36), base, true);
    // Air box over the driver's head, with a camera on it.
    kit.add(loft(sweep([[-1.75, 0.1, 0.03, 2, 0.4], [-1.1, 0.28, 0.13, 2.4, 0.62], [-0.72, 0.24, 0.2, 2.6, 0.8], [-0.6, 0.2, 0.19, 2.6, 0.82]]), 24), base, true);
    kit.add(loft([[-0.6, 0.18, 0.17, 2.6, 0.82], [-0.61, 0.01, 0.01, 2, 0.82]], 20), BLACK, true);
    kit.put([-0.72, 1.09, 0], rounded(0.14, 0.09, 0.3), CARBON, true);
    for (const s of BOTH) {
      // Side pods, with a mouth at the front and louvres down the back.
      kit.add(loft(sweep([[-1.6, 0.14, 0.1, 3, -0.1], [-0.8, 0.28, 0.27, 3.4, -0.08], [0.0, 0.3, 0.3, 3.6, -0.06], [0.22, 0.28, 0.3, 3.6, -0.06]]), 24).translate(0, 0, s * 0.62), base, true);
      kit.add(loft([[0.225, 0.23, 0.25, 3.6, -0.06], [0.2, 0.01, 0.01, 2, -0.06]], 20).translate(0, 0, s * 0.62), BLACK, true);
      for (let i = 0; i < 5; i++) kit.put([-0.45 - i * 0.15, 0.2 - i * 0.012, s * 0.62], rounded(0.09, 0.03, 0.3).rotateZ(0.35), CARBON, true);
      kit.put([-0.55, -0.12, s * 0.915], rounded(0.95, 0.3, 0.02), accent, true);
      kit.add(slab([[0.3, 0], [-0.25, 0], [-0.4, 0.42], [0.1, 0.42]], 0.03).rotateX(s * Math.PI / 2).translate(1.95, -0.26, s * 0.12), accent, true);
      kit.put([1.75, -0.22, s * 0.55], rounded(0.5, 0.2, 0.025), base, true);
      tube(kit, [[0.5, 0.2, s * 0.38], [0.42, 0.36, s * 0.6], [0.42, 0.37, s * 0.66]], 0.014, CARBON);
      kit.put([0.4, 0.38, s * 0.7], rounded(0.05, 0.12, 0.22), CARBON, true);
      for (const x of [-1.62, -1.95]) kit.rod([x, 0.1, s * 0.12], [x - 0.12, 0.82, s * 0.3], 0.022, CARBON, true, 6);
      kit.put([-1.95, 0.86, s * 0.78], rounded(0.62, 0.44, 0.03), accent, true);
    }
    kit.at(new THREE.Matrix4().makeTranslation(-1.85, 0.8, 0).multiply(new THREE.Matrix4().makeRotationZ(-0.14)), () => {
      kit.add(loft([[-0.3, 0.012, 0.76, 6, 0], [0, 0.04, 0.76, 6, 0], [0.18, 0.02, 0.76, 6, 0]], 16), base, true);
      kit.add(loft([[-0.52, 0.01, 0.76, 6, 0.12], [-0.4, 0.03, 0.76, 6, 0.08], [-0.33, 0.012, 0.76, 6, 0.05]], 16), accent, true);
    });
    hole(kit, [0.0, 0.37, 0], 0.32, 1.35, CARBON);
    tube(kit, [[-0.62, 0.72, 0.3], [-0.1, 0.9, 0.36], [0.4, 0.84, 0.2], [0.55, 0.78, 0], [0.4, 0.84, -0.2], [-0.1, 0.9, -0.36], [-0.62, 0.72, -0.3]], 0.04, CARBON);
    kit.rod([0.54, 0.78, 0], [0.72, 0.24, 0], 0.035, CARBON, true);
    pilot(kit, [-0.14, -0.08, 0], { suit: base, helmet: accent, visor: 0x2a1408 });
  },

  capsule(kit, { base, accent }) {
    // Blunt end first: a shield the colour of burnt toast, then a cone back to the hatch.
    kit.add(lathe([[0.94, 1.08], [0.98, 1.16], [0.93, 1.26], [0.7, 1.42], [0.38, 1.51], [0, 1.54]], 40).translate(0, 0.25, 0), 0x3a2a20, true);
    for (const r of [0.34, 0.66]) kit.put([r < 0.5 ? 1.51 : 1.43, 0.25, 0], ringX(r, 0.012, 34, 4), 0x1c1512, true);
    const r = (x) => 0.33 + (x + 1.3) * 0.257;
    kit.add(lathe([[0, -1.52], [0.3, -1.5], [0.33, -1.3], [0.94, 1.07]], 40).translate(0, 0.25, 0), base, true);
    at(kit, [0, 0.25, 0], [0, 0, 0], () => {
      for (const x of [-1.05, -0.35, 0.4, 0.98]) kit.add(lathe([[r(x) + 0.002, x - 0.03], [r(x) + 0.02, x - 0.02], [r(x + 0.02) + 0.02, x + 0.02], [r(x) + 0.006, x + 0.03]], 40), TITANIUM);
      for (let i = 0; i < 24; i++) for (const x of [-0.35, 0.4]) kit.add(rivet(0.018).translate(x + 0.08, r(x + 0.08) + 0.006, 0).rotateX(i / 24 * Math.PI * 2), TITANIUM);
      kit.add(skin(r, 0.44, 0.94, -180, 180, 0.012, 3, 40), accent, true);
      for (const s of BOTH) {
        // Windows either side of the top, thruster quads round the shoulder, a hatch with a handle.
        kit.add(skin(r, -0.28, 0.3, s * 12, s * 42, 0.02, 4, 5), TITANIUM);
        kit.add(skin(r, -0.2, 0.22, s * 15, s * 39, 0.032, 4, 5), SMOKED);
        kit.add(skin(r, -0.3, 0.34, s * 68, s * 112, 0.014, 4, 6), WHITE, true);
        kit.add(rounded(0.3, 0.03, 0.05).translate(0.02, r(0) + 0.05, 0).rotateX(s * 2.02), 0xf0c020, true);
        for (const a of [0.95, 2.2]) kit.at(new THREE.Matrix4().makeRotationX(s * a), () => {
          kit.put([0.68, r(0.68) + 0.05, 0], rounded(0.26, 0.12, 0.26), CARBON, true);
          for (const d of BOTH) kit.add(lathe([[0.03, -0.02], [0.065, 0.1]], 12).rotateY(d > 0 ? 0 : Math.PI).translate(0.68 + d * 0.13, r(0.68) + 0.1, 0), TITANIUM);
        });
      }
      // Docking ring, a drogue still in its can, a wire from somewhere.
      kit.put([-1.55, 0, 0], ringX(0.29, 0.045, 28, 6), TITANIUM);
      for (let i = 0; i < 3; i++) kit.add(rounded(0.24, 0.04, 0.14).rotateZ(0.5).translate(-1.62, 0.24, 0).rotateX(i / 3 * Math.PI * 2), TITANIUM);
      kit.put([-1.62, 0, 0], drumX(0.16, 0.24, 18), 0xd2541e, true);
    });
    for (const s of BOTH) {
      tube(kit, [[1.25, -0.6, s * 0.75], [1.0, -0.82, s * 0.75], [-1.2, -0.82, s * 0.55], [-1.45, -0.6, s * 0.5]], 0.05, TITANIUM, false);
      for (const [x, y, z] of [[0.7, -0.42, 0.5], [-0.8, -0.1, 0.25]]) kit.rod([x, y, s * z], [x * 1.1, -0.82, s * 0.65], 0.035, TITANIUM);
      for (const [i, c] of [0xd2301e, 0xf0c020, 0x2f8fd8].entries()) tube(kit, [[-1.3, 0.05 - i * 0.04, s * 0.34], [-0.9, -0.2 - i * 0.05, s * 0.42], [-0.4, -0.2 - i * 0.05, s * 0.5]], 0.014, c, true, 5);
    }
  },

  probe(kit, { base, accent }) {
    // A crinkled eight-sided box of foil, a cabin ball let into the front of it.
    const foil = new THREE.CylinderGeometry(0.78, 0.78, 1.5, 8, 3).rotateY(Math.PI / 8).rotateZ(-Math.PI / 2).toNonIndexed(), pos = foil.attributes.position;
    for (let i = 0; i < pos.count; i++) { const k = Math.sin(pos.getX(i) * 31 + pos.getY(i) * 17 + pos.getZ(i) * 23) * 0.025; pos.setXYZ(i, pos.getX(i), pos.getY(i) * (1 + k), pos.getZ(i) * (1 + k)); }
    foil.computeVertexNormals();
    kit.put([-0.6, 0.2, 0], foil, FOIL);
    for (const x of [-1.33, 0.13]) kit.add(lathe([[0.8, -0.05], [0.84, -0.05], [0.84, 0.05], [0.8, 0.05]], 8).rotateX(Math.PI / 8).translate(x, 0.2, 0), WHITE, true);
    kit.put([0.55, 0.28, 0], new THREE.SphereGeometry(0.7, 30, 18), GLASS, 'glass');
    kit.put([0.55, 0.28, 0], new THREE.SphereGeometry(0.715, 28, 8, 0, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.38), base, true);
    kit.put([0.55, 0.28, 0], new THREE.TorusGeometry(0.71, 0.03, 6, 34), base, true);
    kit.put([0.55, 0.28, 0], ringX(0.71, 0.03, 34, 6), base, true);
    kit.put([0.3, 0.3, 0], rounded(0.1, 0.66, 0.44, 0.05).rotateZ(0.15), CARBON, true);
    kit.put([0.98, 0.0, 0], rounded(0.06, 0.2, 0.5).rotateZ(-0.5), 0x0e4a55, 'glow');
    pilot(kit, [0.46, -0.18, 0], { suit: WHITE, helmet: 0xf6f5f0, visor: FOIL });
    // The dish, on a boom behind, looking back the way it came.
    kit.rod([-0.75, 0.9, 0], [-0.95, 1.35, 0], 0.045, TITANIUM);
    at(kit, [-1.0, 1.45, 0], [0, 0, 2.6], () => {
      kit.add(lathe([[0, 0], [0.24, 0.03], [0.46, 0.13], [0.6, 0.26], [0.58, 0.27], [0.44, 0.15], [0, 0.03]], 32), WHITE, true);
      for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; kit.rod([0.2, 0.5 * Math.cos(a), 0.5 * Math.sin(a)], [0.58, 0, 0], 0.012, TITANIUM, false, 5); }
      kit.put([0.6, 0, 0], drumX(0.06, 0.12, 12), accent, true);
    });
    for (const s of BOTH) {
      // Panels of blue cells folded flat against the sides.
      at(kit, [-0.6, 0.18, s * 0.86], [s * -0.1, 0, 0], () => {
        kit.add(rounded(1.3, 0.78, 0.04), 0x16264a);
        for (let i = -2; i <= 2; i++) kit.put([i * 0.26, 0, s * 0.022], rounded(0.012, 0.76, 0.012), TITANIUM);
        for (const y of [-0.38, -0.12, 0.13, 0.38]) kit.put([0, y, s * 0.022], rounded(1.3, 0.014, 0.012), TITANIUM);
      });
      tube(kit, [[1.35, -0.5, s * 0.5], [0.95, -0.78, s * 0.62], [-1.1, -0.8, s * 0.62], [-1.5, -0.55, s * 0.5]], 0.045, TITANIUM, false);
      for (const x of [0.5, -1.0]) { kit.rod([x, -0.3, s * 0.35], [x + 0.2, -0.78, s * 0.62], 0.028, TITANIUM); kit.rod([x, -0.3, s * 0.35], [x - 0.25, -0.79, s * 0.62], 0.028, TITANIUM); }
      kit.put([-1.5, 0.2 + s * 0.3, s * 0.3], lathe([[0.17, -0.3], [0.07, 0], [0.09, 0.12]], 18), CARBON, true);
    }
    for (let i = 0; i < 7; i++) kit.put([1.3 + i * 0.13, 0.02, 0.28], drumX(0.018, 0.13, 6), i % 2 ? WHITE : 0xd2301e, true);
    kit.put([-0.6, -0.62, 0], rounded(1.0, 0.24, 0.7), WHITE, true);
  },

  torus(kit, { base, accent }) {
    const y = 0.25, R = 0.78;
    // The ring lies on its side, wound with coil after coil; the cabin hangs in it.
    kit.put([-0.25, y - 0.1, 0], new THREE.TorusGeometry(R, 0.2, 14, 44).rotateX(Math.PI / 2).scale(1.55, 1, 1), base, true);
    for (let i = 0; i < 16; i++) {
      const a = (i + 0.5) / 16 * Math.PI * 2, x = Math.cos(a) * R * 1.55, z = Math.sin(a) * R;
      kit.add(new THREE.TorusGeometry(0.215, 0.035, 6, 14).rotateY(-Math.atan2(Math.cos(a), -1.55 * Math.sin(a))).translate(x - 0.25, y - 0.1, z), i % 4 ? 0xb0643a : accent, i % 4 === 0);
    }
    kit.put([-0.25, y + 0.11, 0], new THREE.TorusGeometry(R, 0.02, 5, 48).rotateX(Math.PI / 2).scale(1.55, 1, 1), CYAN, 'glow');
    kit.add(loft(sweep([[-1.2, 0.1, 0.12, 2, 0.35], [-0.85, 0.34, 0.36, 2.2, 0.34], [-0.2, 0.46, 0.48, 2.3, 0.32], [0.45, 0.36, 0.42, 2.2, 0.28], [0.9, 0.08, 0.16, 2, 0.24], [0.95, 0.01, 0.01, 2, 0.24]]), 34), WHITE, true);
    kit.add(loft(sweep([[-0.75, 0.1, 0.12, 2, 0.66], [-0.4, 0.3, 0.33, 2, 0.62], [0.1, 0.32, 0.36, 2, 0.56], [0.6, 0.14, 0.24, 2, 0.4], [0.78, 0.02, 0.05, 2, 0.34]]), 28), SMOKED);
    for (const s of BOTH) {
      for (const x of [-0.85, 0.35]) kit.rod([x, y - 0.05, s * 0.64], [x * 0.8, y + 0.08, s * 0.3], 0.05, TITANIUM);
      kit.rod([-1.0, y + 0.25, s * 0.2], [-1.42, y - 0.02, s * 0.35], 0.03, 0xd2301e, true);
      tube(kit, [[1.1, -0.3, s * 0.42], [0.8, -0.62, s * 0.56], [-1.1, -0.64, s * 0.56], [-1.5, -0.3, s * 0.42]], 0.045, TITANIUM, false);
      for (const x of [0.5, -0.95]) kit.rod([x, y - 0.25, s * 0.72], [x, -0.62, s * 0.56], 0.03, CARBON, true);
    }
    // Something to steer with, out in front: four small vanes on a stalk.
    kit.rod([0.95, y - 0.1, 0], [2.0, y - 0.15, 0], 0.045, TITANIUM);
    kit.put([2.02, y - 0.15, 0], new THREE.SphereGeometry(0.09, 14, 10), accent, true);
    for (let i = 0; i < 4; i++) at(kit, [1.75, y - 0.14, 0], [i * Math.PI / 2 + Math.PI / 4, 0, 0], () => kit.add(slab([[0.12, 0.03], [-0.14, 0.03], [-0.26, 0.4], [-0.1, 0.4]], 0.02), base, true));
    for (const [i, r] of [0.3, 0.24, 0.18].entries()) kit.put([-1.55 - i * 0.16, y, 0], drumX(r, 0.09, 22), i === 1 ? CARBON : TITANIUM);
    kit.put([-1.98, y, 0], new THREE.SphereGeometry(0.12, 14, 10), CYAN, 'glow');
  },

  record(kit, { base, accent }) {
    kit.add(loft(sweep([[-2.5, 0.04, 0.03, 2, 0.02], [-1.8, 0.24, 0.24, 2.1, 0.02], [-0.8, 0.44, 0.48, 2.3, 0.02], [0.4, 0.48, 0.62, 2.6, 0], [1.4, 0.38, 0.6, 2.8, -0.06], [2.05, 0.18, 0.42, 2.8, -0.14], [2.25, 0.03, 0.2, 2.2, -0.18]]), 42), base, true);
    // A slot of a nose, a fin as tall as the driver, numbers painted big enough for the timekeepers.
    kit.put([2.12, -0.17, 0], rounded(0.2, 0.09, 0.56, 0.04), BLACK, true);
    kit.add(slab([[0.9, -0.1], [-1.35, -0.1], [-1.5, 0.62], [-1.15, 0.72], [-0.5, 0.6], [0.35, 0.2]], 0.06).translate(-1.05, 0.4, 0), base, true);
    kit.add(slab([[-1.36, 0.0], [-1.5, 0.62], [-1.15, 0.72], [-0.85, 0.68], [-0.98, 0.0]], 0.072).translate(-1.05, 0.4, 0), accent, true);
    for (const s of BOTH) {
      // Spats over the wheels, with a flash down each; six stub pipes a side; rivets by the yard.
      for (const [x, z] of [[1.15, 0.72], [-0.95, 0.66]]) {
        kit.put([x, -0.16, s * z], new THREE.SphereGeometry(0.32, 22, 12).scale(1.9, 1, 0.55), base, true);
        kit.put([x - 0.05, -0.16, s * (z + 0.155)], rounded(0.72, 0.05, 0.04), CHROME);
      }
      for (let i = 0; i < 6; i++) { tube(kit, [[0.95 - i * 0.19, 0.24, s * 0.5], [0.9 - i * 0.19, 0.34, s * 0.62], [0.76 - i * 0.19, 0.4, s * 0.68]], 0.042, 0x5a4a40, false); }
      for (let i = 0; i < 20; i++) { const x = 1.5 - i * 0.14; kit.put([x, 0.04, s * (0.605 - Math.max(0, -x) * 0.08 - Math.max(0, x - 1) * 0.06 - Math.max(0, -0.4 - x) * 0.13)], rivet(0.018), CHROME); }
      kit.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[2.0, -0.12, 0.45], [1.3, 0.12, 0.63], [0.2, 0.14, 0.62], [-1.0, 0.1, 0.45], [-2.1, 0.04, 0.17]].map(([x, h, z]) => new THREE.Vector3(x, h, s * z))), 26, 0.022, 6), accent, true);
    }
    hole(kit, [-0.55, 0.45, 0], 0.27, 1.35, LEATHER);
    kit.put([-0.42, 0.42, 0], new THREE.CylinderGeometry(0.28, 0.34, 0.22, 18, 1, true, Math.PI * 0.2, Math.PI * 0.6).scale(1.2, 1, 1), GLASS, 'glass');
    kit.put([-1.02, 0.55, 0], new THREE.SphereGeometry(0.2, 16, 10).scale(1.8, 0.9, 0.9), base, true);
    pilot(kit, [-0.66, 0.04, 0], { suit: 0xe8e2d2, helmet: 0xe8e2d2, goggles: true, scarf: accent });
  },

  towncar(kit, { base, accent, stripped }) {
    const dark = new THREE.Color(base).multiplyScalar(0.5);
    // A bonnet as long as the rest of it, a chrome shell of a grille with a lady on top.
    kit.add(loft([[0.35, 0.44, 0.5, 4, 0.04], [1.5, 0.4, 0.36, 4, 0.04], [1.72, 0.4, 0.33, 4, 0.04], [1.72, 0.01, 0.01, 2, 0.04]], 30), base, true);
    kit.add(loft([[1.7, 0.47, 0.36, 5, 0.05], [1.85, 0.47, 0.36, 5, 0.05], [1.85, 0.4, 0.29, 5, 0.03]], 30), CHROME);
    kit.put([1.83, 0.03, 0], rounded(0.02, 0.8, 0.58), BLACK, true);
    for (let i = -5; i <= 5; i++) kit.put([1.85, 0.03, i * 0.052], rounded(0.03, 0.78, 0.018), CHROME);
    kit.put([1.76, 0.6, 0], new THREE.ConeGeometry(0.05, 0.22, 8).rotateZ(0.5), CHROME);
    for (const s of BOTH) kit.add(slab([[0, 0], [-0.24, 0.1], [-0.2, -0.02]], 0.012).rotateX(s * 0.5).translate(1.72, 0.62, s * 0.03), CHROME);
    // The passengers' half: closed, curtained, better lit than the driver.
    kit.put([-1.15, 0.45, 0], rounded(1.45, 1.42, 1.46, 0.16), base, true);
    kit.put([-1.15, 1.13, 0], rounded(1.5, 0.12, 1.5, 0.06), dark, true);
    kit.put([-0.2, -0.12, 0], rounded(1.2, 0.44, 1.36, 0.06), base, true);
    kit.put([-0.4, 0.62, 0], rounded(0.05, 0.46, 1.16), SMOKED);
    for (const s of BOTH) {
      for (const x of [-0.86, -1.44]) {
        kit.put([x, 0.72, s * 0.715], rounded(0.48, 0.46, 0.05), CHROME);
        kit.put([x, 0.72, s * 0.725], rounded(0.43, 0.41, 0.05), SMOKED);
        if (!stripped) kit.put([x + 0.15, 0.72, s * 0.735], rounded(0.1, 0.4, 0.04), 0xc8a050, true);
        else for (const lean of [-1, 1]) kit.rod([x - 0.19, 0.72 - lean * 0.18, s * 0.745], [x + 0.19, 0.72 + lean * 0.18, s * 0.745], 0.022, CAGE, true, 6);
      }
      kit.put([-1.15, 0.4, s * 0.735], rounded(1.35, 0.05, 0.03), accent, true);
      kit.put([-0.72, 0.28, s * 0.75], rounded(0.16, 0.035, 0.04), CHROME);
      kit.put([-0.36, 0.86, s * 0.76], new THREE.CylinderGeometry(0.07, 0.05, 0.2, 8), 0xffd890, 'glow');
      for (const y of [-0.12, 0.12]) kit.put([-0.36, 0.86 + y, s * 0.76], new THREE.CylinderGeometry(0.08, 0.08, 0.04, 8), BRASS);
      // Wings sweeping down to a running board, lamps the size of buckets.
      tube(kit, [[1.6, -0.3, s * 0.72], [1.45, 0.06, s * 0.72], [1.05, 0.14, s * 0.72], [0.6, -0.12, s * 0.74], [0.2, -0.4, s * 0.8], [-0.6, -0.44, s * 0.8]], 0.13, dark);
      kit.put([-1.3, -0.24, s * 0.74], new THREE.SphereGeometry(0.4, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(1.4, 0.95, 0.5), dark, true);
      kit.add(lathe([[0, -0.26], [0.11, -0.18], [0.19, 0], [0.2, 0.08]], 20).translate(1.5, 0.3, s * 0.55), CHROME);
      kit.put([1.59, 0.3, s * 0.55], discX(0.175, 20), LAMP, 'glow');
      for (let i = 0; i < 9; i++) kit.put([0.55 + i * 0.1, 0.06, s * (0.5 - i * 0.012)], rounded(0.03, 0.34, 0.03), dark, true);
      kit.rod([0.4, 0.42, s * 0.44], [0.2, 0.92, s * 0.4], 0.02, CHROME);
    }
    kit.rod([0.2, 0.92, -0.4], [0.2, 0.92, 0.4], 0.02, CHROME);
    // Half of the cage is where the pilot sits.
    if (stripped) for (const s of BOTH) tube(kit, [[-0.4, 1.04, s * 0.5], [0.0, 1.06, s * 0.47], [0.24, 0.86, s * 0.45], [0.36, 0.4, s * 0.46]], 0.026, CAGE);
    kit.put([0.3, 0.67, 0], rounded(0.015, 0.48, 0.8).rotateZ(0.38), GLASS, 'glass');
    // The chauffeur, out in the weather, and a trunk strapped on behind.
    kit.put([-0.16, 0.14, 0], rounded(0.46, 0.16, 1.1), LEATHER, true);
    kit.put([-0.38, 0.38, 0], rounded(0.1, 0.46, 1.1, 0.05), LEATHER, true);
    kit.put([0.24, 0.5, 0.28], new THREE.TorusGeometry(0.19, 0.018, 7, 20).rotateY(Math.PI / 2).rotateZ(-0.6), 0x14100c, true);
    pilot(kit, [-0.14, 0.18, 0.28], { suit: 0x23262c, helmet: 0x16181c, goggles: true });
    kit.put([-2.08, 0.1, 0], rounded(0.36, 0.56, 1.0, 0.03), LEATHER, true);
    for (const z of [-0.3, 0.3]) kit.put([-2.08, 0.1, z], rounded(0.39, 0.59, 0.06), 0x2c1810, true);
  },

  concours(kit, { base, accent }) {
    // The same upright radiator and long bonnet, with the edges taken off: a rounded shell, mesh where the bars were, no lady.
    kit.add(loft(sweep([[-0.1, 0.44, 0.6, 4, 0.02], [0.6, 0.42, 0.5, 4, 0.02], [1.5, 0.38, 0.35, 3.6, 0.02], [1.8, 0.34, 0.3, 3.2, 0.02], [1.95, 0.22, 0.2, 2.8, 0.01], [2.0, 0.02, 0.02, 2, 0]]), 36), base, true);
    kit.put([1.9, 0.02, 0], new THREE.SphereGeometry(0.2, 20, 14).scale(0.62, 1.35, 1.0), BLACK, true);
    for (const z of [-0.09, 0, 0.09]) tube(kit, [[1.97, -0.2, z], [2.03, 0.02, z], [1.97, 0.24, z]], 0.012, CHROME, false, 6);
    kit.add(loft(sweep([[0.62, 0.424, 0.13, 4, 0.024], [1.5, 0.386, 0.12, 3.4, 0.024], [1.76, 0.352, 0.1, 3, 0.024]]), 20), accent, true);
    // The cabin is as tall as it was, with a roof over the pilot too, and a tail where the trunk was strapped on.
    kit.add(loft(sweep([[-2.45, 0.05, 0.34, 2.6, 0.1], [-2.2, 0.26, 0.5, 3, 0.14], [-1.75, 0.56, 0.66, 3.6, 0.32], [-1.2, 0.7, 0.71, 4.2, 0.4], [-0.4, 0.7, 0.7, 4.4, 0.4], [-0.1, 0.66, 0.68, 4, 0.36], [0.16, 0.5, 0.62, 3.4, 0.24], [0.5, 0.2, 0.5, 3, 0.06]]), 48), base, true);
    kit.add(loft(sweep([[-2.18, 0.29, 0.12, 2.6, 0.145], [-1.75, 0.585, 0.13, 3, 0.32], [-1.2, 0.72, 0.14, 3.4, 0.4], [-0.4, 0.72, 0.14, 3.6, 0.4], [-0.14, 0.69, 0.14, 3.4, 0.37]]), 20), accent, true);
    at(kit, [0.2, 0.69, 0], [0, 0, 0.72], () => kit.add(rounded(0.05, 0.52, 1.0, 0.02), SMOKED));
    for (const s of BOTH) {
      // Nobody is behind the windows now but the cage.
      for (const [x, long] of [[-0.3, 0.42], [-0.86, 0.5], [-1.4, 0.4]]) {
        at(kit, [x, 0.68, s * (x < -1.2 ? 0.655 : 0.675)], [-s * 0.13, x < -1.2 ? s * 0.1 : 0, 0], () => {
          kit.add(rounded(long, 0.32, 0.05, 0.02), SMOKED);
          for (const lean of [-1, 1]) kit.rod([-long * 0.4, -lean * 0.12, s * 0.028], [long * 0.4, lean * 0.12, s * 0.028], 0.018, CAGE, true, 6);
        });
      }
      // The wings, closed in from end to end, with the lamps let into them.
      kit.add(loft(sweep([[0.35, 0.1, 0.05, 2.4, -0.2], [0.8, 0.26, 0.15, 2.6, -0.12], [1.3, 0.32, 0.17, 2.6, -0.08], [1.62, 0.24, 0.14, 2.4, -0.1], [1.8, 0.03, 0.03, 2, -0.12]]), 22).translate(0, 0, s * 0.56), base, true);
      kit.add(loft(sweep([[-2.2, 0.03, 0.03, 2, -0.2], [-1.95, 0.24, 0.12, 2.4, -0.14], [-1.4, 0.34, 0.16, 2.6, -0.1], [-0.9, 0.24, 0.12, 2.4, -0.16], [-0.6, 0.05, 0.03, 2, -0.24]]), 22).translate(0, 0, s * 0.72), base, true);
      kit.put([1.66, 0.0, s * 0.56], new THREE.SphereGeometry(0.12, 16, 10).scale(1.0, 1.0, 0.85), LAMP, 'glow');
      for (const x of [0.85, 1.3]) {
        kit.put([x, 0.33, s * (x < 1 ? 0.4 : 0.33)], rounded(0.06, 0.26, 0.05).rotateX(s * -0.35), LEATHER, true);
        kit.put([x, 0.28, s * (x < 1 ? 0.435 : 0.365)], rounded(0.08, 0.05, 0.04).rotateX(s * -0.35), CHROME);
      }
      for (let i = 0; i < 5; i++) kit.put([0.42 + i * 0.09, 0.14, s * (0.54 - i * 0.014)], rounded(0.035, 0.24, 0.04).rotateZ(-0.25), BLACK, true);
      tube(kit, [[0.42, -0.3, s * 0.56], [0.1, -0.36, s * 0.7], [-0.7, -0.37, s * 0.72]], 0.055, CHROME, false);
    }
    // A lip on the tail, a blade under the chin, and a quick filler for the fuel.
    kit.put([-2.3, 0.42, 0], rounded(0.26, 0.03, 0.98).rotateZ(-0.24), CARBON, true);
    for (const z of [-0.3, 0.3]) kit.rod([-2.2, 0.28, z], [-2.28, 0.42, z], 0.018, CARBON, true, 6);
    kit.put([1.68, -0.36, 0], rounded(0.5, 0.025, 0.9), CARBON, true);
    kit.put([-1.62, 0.96, 0.32], new THREE.CylinderGeometry(0.07, 0.07, 0.06, 16), CHROME);
  },

  zephyr(kit, { base, accent }) {
    // Fluted metal, round as a bullet, with a band of windows run right round the brow.
    const top = [[-1.75, 0.76, 0.8, 4.4, 0.3], [0.3, 0.76, 0.8, 4.4, 0.3], [0.9, 0.7, 0.74, 3.6, 0.24], [1.35, 0.54, 0.6, 3, 0.1], [1.65, 0.34, 0.4, 2.6, -0.06], [1.82, 0.1, 0.14, 2.2, -0.2], [1.84, 0.01, 0.01, 2, -0.22]];
    kit.add(loft([[-1.75, 0.01, 0.01, 2, 0.3], ...sweep(top)], 44), 0xc3c8ca);
    const width = (x) => (x < 0.3 ? 0.8 : x < 0.9 ? 0.8 - (x - 0.3) * 0.1 : 0.74 - (x - 0.9) * 0.33);
    for (const s of BOTH) {
      for (let i = 0; i < 6; i++) kit.put([-0.62, -0.2 + i * 0.075, s * 0.806], rounded(2.2, 0.03, 0.03), CHROME);
      kit.put([-0.62, 0.32, s * 0.802], rounded(2.24, 0.12, 0.03), base, true);
      for (const x of [-1.4, -0.95, -0.5, -0.05]) kit.put([x, 0.63, s * 0.79], rounded(0.33, 0.3, 0.05), SMOKED);
      // A moustache of paint, swept back from the lamp to the door.
      for (const [y, c] of [[0.0, base], [-0.13, accent], [-0.24, base]]) kit.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[1.8, y - 0.06], [1.55, y], [1.1, y + 0.06], [0.55, y + 0.08]].map(([x, h]) => new THREE.Vector3(x, h, s * (x > 1.6 ? 0.16 : width(x) - 0.02)))), 18, 0.045, 6), c, true);
      kit.add(slab([[0.36, 0.8], [0.75, 0.74], [0.82, 0.46], [0.36, 0.46]], 0.04).translate(0, 0, s * 0.76), SMOKED);
      kit.put([-0.6, -0.45, s * 0.62], rounded(2.2, 0.16, 0.3, 0.04), DARK, true);
    }
    // Split screen, leaning well back; a lamp set in the nose; a fin of chrome down the middle.
    for (const s of BOTH) at(kit, [1.02, 0.7, s * 0.27], [s * 0.1, -s * 0.24, 0.92], () => { kit.add(rounded(0.05, 0.46, 0.5), CHROME); kit.put([0.02, 0, 0], rounded(0.05, 0.4, 0.44), SMOKED); });
    kit.put([1.7, 0.08, 0], drumX(0.18, 0.2, 22), CHROME);
    kit.put([1.81, 0.08, 0], discX(0.155, 22), LAMP, 'glow');
    tube(kit, [[0.6, 1.03, 0], [-0.6, 1.08, 0], [-1.7, 1.06, 0]], 0.035, CHROME, false);
    for (const x of [-1.5, -1.0, -0.5]) kit.put([x, 1.08, 0], rounded(0.3, 0.08, 0.5, 0.03), 0xa4aaad);
    kit.put([-1.78, 0.34, 0], rounded(0.06, 0.9, 0.6, 0.03), base, true);
    kit.put([-1.82, 0.56, 0], rounded(0.03, 0.34, 0.4), SMOKED);
    for (const s of BOTH) kit.put([-1.79, -0.2, s * 0.6], drumX(0.075, 0.06, 12), 0xd2201a, 'glow');
    kit.put([1.66, -0.42, 0], slab([[0.3, 0], [-0.3, 0.12], [-0.3, -0.12], [0.22, -0.12]], 1.0), CHROME);
  },
};

const RACE = 'italic 900 140px "Arial Black", Arial, sans-serif', STENCIL = '700 190px "Courier New", monospace', SERIF = '900 140px Georgia, serif';
const inked = (ink, font, paper = null) => ({ ink, paper, font });
/** Where the number, the stickers and the maker's badge go: see FITTINGS in makerBodies.js. */
export const FACTORY_FITTINGS = {
  barchetta: { long: 3.9, half: 0.95, number: [0.95, 0.31, 0.38, 0.46, 0, 0, inked('#15130f', RACE, '#f4f1ea'), -1.25],
    ads: [[-0.35, -0.02, 0.86, 0.36, 0], [-1.3, 0.12, 0.93, 0.32, 0]], badge: null },
  needle: { long: 4.6, half: 0.55, tow: [0.95, -0.08, 0.35], number: [-0.75, 0.12, 0.575, 0.36, 0, 0, inked('#15130f', RACE, '#f4f1ea')],
    ads: [[0.35, -0.06, 0.46, 0.28, 0.14], [-1.4, 0.12, 0.5, 0.26, -0.15]], badge: null },
  halo: { long: 3.8, half: 0.92, tow: [1.05, -0.1, 0.33], number: [-1.95, 0.86, 0.8, 0.34, 0, 0, inked('#15130f', RACE, '#f4f1ea')],
    ads: [[-0.55, -0.12, 0.93, 0.44, 0], [1.75, -0.22, 0.57, 0.24, 0]], badge: null },
  capsule: { long: 2.8, half: 0.9, tow: -0.35, number: [0.02, 0.25, 0.71, 0.3, -0.25, 0, inked('#1a1814', STENCIL)],
    ads: [[0.7, 0.25, 0.9, 0.34, -0.25], [-0.65, 0.2, 0.54, 0.26, -0.25]], badge: null },
  probe: { long: 3.0, half: 0.85, tow: [1.35, -0.5, 0.5], number: [0.62, -0.22, 0.52, 0.28, 0, 0, inked('#1a1814', STENCIL), 0.9],
    ads: [[-0.6, -0.62, 0.36, 0.3, 0]], badge: null },
  torus: { long: 3.2, half: 0.9, tow: [0.5, 0.15, 0.82], number: [-0.2, 0.53, 0.47, 0.26, 0, 0, inked('#1a1814', STENCIL), -0.55],
    ads: [[1.0, 0.1, 0.05, 0.24, 0]], badge: null },
  record: { long: 4.4, half: 0.8, tow: [1.6, -0.08, 0.54], number: [-1.72, 0.76, 0.045, 0.36, 0, 0, inked('#f4f1ea', RACE)],
    ads: [[-0.2, -0.08, 0.64, 0.36, 0], [0.6, -0.1, 0.64, 0.3, 0]], badge: null },
  towncar: { long: 3.8, half: 0.85, tow: -0.3, number: [-1.35, 0.27, 0.747, 0.26, 0, 0, inked('#f0e6cc', SERIF)],
    ads: [[-0.1, -0.12, 0.7, 0.3, 0]], badge: null },
  concours: { long: 4.2, half: 0.85, tow: -0.2, number: [-0.32, 0.2, 0.712, 0.5, 0, 0, inked('#15130f', SERIF, '#f4f1ea')],
    ads: [[-0.86, 0.2, 0.728, 0.36, 0], [-1.4, 0.34, 0.715, 0.24, 0]], badge: null },
  zephyr: { long: 3.6, half: 0.85, tow: -0.4, number: [0.6, 0.18, 0.79, 0.34, 0.1, 0, inked('#15130f', RACE, '#f4f1ea')],
    ads: [[-0.95, 0.32, 0.825, 0.36, 0], [0.1, 0.32, 0.825, 0.34, 0]], badge: null },
};
