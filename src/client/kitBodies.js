/**
 * Kit: more cockpits from the workshops, for pods bolted together from whatever was in the yard (kitbash.js).
 * Like the makers' own bodies (makerBodies.js) and drawn the same way. Looks only.
 *
 *   garrison   scout       an open scout car: sloped plate, a folded windscreen, a spare wheel
 *   deepcut    skip        an ore tub on rail wheels under a pit-prop roof
 *   backyard   pickup      a farm truck's cab with a stub of its flatbed
 *   shipyard   bell        a diving bell, all rivets and portholes
 *              wheelhouse  a tug's wheelhouse on a slice of its bow
 *              lifeboat    an open lifeboat with a tarpaulin over the front
 *   boneyard   chopper     a helicopter cabin with its tail sawn off
 *              airliner    the nose of an airliner, sawn off behind the cockpit
 *
 * The boneyard is retired aircraft from the jet age: bare metal, flat glass, faded airline stripes and primer.
 * Polished curves, rivets in rows and brass belong to the coachbuilder.
 */
import * as THREE from 'three';
import { STEEL, DARK, BLACK, RUBBER, CHROME, BRASS, LAMP, rounded, rivet, ringX, discX, drumX, lathe, loft } from './podKit.js';
import { pilot } from './makerBodies.js';

const GLASS = 0x9fc3c8, PANE = 0x14232c, RUST = 0x8a4b2a, TIMBER = 0x8a6a42, CREAM = 0xd8ceb0, BARE = 0xa9adad, PRIMER = 0x8f9a5a, BOOT = 0x7a2a1e;
const BOTH = [-1, 1];
const V = (points) => points.map(([x, y, z]) => new THREE.Vector3(x, y, z));
const tube = (kit, points, r, color, painted = true) => kit.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(V(points), false, 'centripetal'), points.length * 5, r, 7), color, painted);
/** A flat shape in the XY plane, width thick, centred on z. */
const slab = (points, width, z = 0) => new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), { depth: width, bevelEnabled: false }).translate(0, 0, z - width / 2);

/** A piece of skin lifted off a round body: from x0 to x1, and from angle a0 to a1 round it (degrees from the top, positive to the right). */
export function skin(radius, x0, x1, a0, a1, lift = 0.01, along = 6, round = 6) {
  const pos = [], index = [];
  for (let i = 0; i <= along; i++) for (let k = 0; k <= round; k++) {
    const x = x0 + (x1 - x0) * i / along, a = THREE.MathUtils.degToRad(a0 + (a1 - a0) * k / round), r = radius(x) + lift;
    pos.push(x, r * Math.cos(a), r * Math.sin(a));
  }
  for (let i = 0; i < along; i++) for (let k = 0; k < round; k++) {
    const a = i * (round + 1) + k, b = a + 1, c = a + round + 1, d = c + 1;
    index.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** A porthole on a ball: a ring, a ring of bolts and dark glass. yaw, pitch: where it looks. */
function porthole(kit, centre, reach, yaw, pitch, r, rim = BRASS) {
  const place = new THREE.Matrix4().makeTranslation(centre[0], centre[1], centre[2]).multiply(new THREE.Matrix4().makeRotationY(-yaw)).multiply(new THREE.Matrix4().makeRotationZ(pitch)).multiply(new THREE.Matrix4().makeTranslation(reach, 0, 0));
  kit.at(place, () => {
    kit.add(drumX(r * 1.25, 0.16, 18), rim);
    kit.add(discX(r * 0.95, 18).translate(0.085, 0, 0), PANE, true);
    kit.add(ringX(r, 0.045, 18, 5).translate(0.09, 0, 0), rim);
    for (let i = 0; i < 8; i++) kit.add(rivet(0.035).translate(0.09, r * 1.17, 0).rotateX((i / 8) * Math.PI * 2), STEEL);
  });
}

export const KIT_BODIES = {
  scout(kit, { base }) {
    const drab = new THREE.Color(base), dark = drab.clone().multiplyScalar(0.55);
    // Hull: a keel wedge, a bonnet under a long sloped plate, and two walls round an open middle.
    kit.add(slab([[1.55, -0.35], [1.75, -0.05], [-1.35, -0.05], [-1.5, -0.35], [-1.2, -0.62], [1.1, -0.62]], 1.5), dark, true);
    kit.add(slab([[1.78, -0.02], [1.7, 0.16], [0.42, 0.5], [0.42, -0.06], [1.75, -0.06]], 1.24), drab, true);
    for (const s of BOTH) {
      kit.add(slab([[0.5, -0.06], [0.42, 0.56], [-0.3, 0.42], [-1.35, 0.62], [-1.5, -0.06]], 0.08, s * 0.76), drab, true);
      // Mudguards, with a locker on each, and big plain wheels behind them that no longer reach the ground.
      kit.add(slab([[1.75, -0.12], [1.62, 0.12], [0.75, 0.14], [0.55, -0.2], [0.64, -0.2], [0.8, 0.07], [1.56, 0.05], [1.66, -0.12]], 0.36, s * 0.86), drab, true);
      kit.put([-0.75, 0.06, s * 0.95], rounded(0.9, 0.34, 0.3, 0.03), drab, true);
      for (const x of [-1.0, -0.5]) kit.put([x, 0.1, s * 1.11], rounded(0.05, 0.16, 0.04), STEEL);
      kit.put([1.12, -0.34, s * 0.88], new THREE.CylinderGeometry(0.34, 0.34, 0.26, 16).rotateX(Math.PI / 2), RUBBER, true);
      kit.put([1.12, -0.34, s * 1.015], new THREE.CircleGeometry(0.19, 12).rotateY(s > 0 ? 0 : Math.PI), drab, true);
      kit.put([1.72, 0.24, s * 0.5], drumX(0.13, 0.16, 14), dark, true);
      kit.put([1.805, 0.24, s * 0.5], discX(0.115, 14), LAMP, 'glow');
      kit.rod([1.8, -0.3, s * 0.3], [2.0, -0.3, s * 0.3], 0.05, STEEL);
      for (let i = 0; i < 5; i++) kit.put([0.65 + i * 0.13, 0.27 - i * 0.02, s * 0.63], rounded(0.05, 0.2, 0.03).rotateZ(0.3), BLACK, true);
      for (let i = 0; i < 7; i++) kit.put([-1.35 + i * 0.29, 0.0, s * 0.81], rivet(0.03), STEEL);
      // A shovel on one side, a pick on the other.
      kit.rod([-0.35, 0.36, s * 0.84], [0.5, 0.36, s * 0.84], 0.025, TIMBER, true);
      kit.put([0.6, 0.36, s * 0.84], s > 0 ? rounded(0.28, 0.2, 0.03) : rounded(0.05, 0.42, 0.04), STEEL);
    }
    kit.put([2.0, -0.3, 0], rounded(0.1, 0.16, 1.7, 0.02), dark, true);
    for (let i = 0; i < 7; i++) kit.put([1.76, 0.03, -0.42 + i * 0.14], rounded(0.05, 0.2, 0.05), BLACK, true);
    kit.put([-1.4, 0.26, 0], rounded(0.12, 0.62, 1.5, 0.03), drab, true);
    // The spare on the back, a windscreen folded down on the bonnet, the stump of a gun ring.
    kit.put([-1.6, 0.26, 0], new THREE.TorusGeometry(0.31, 0.12, 8, 18).rotateY(Math.PI / 2), RUBBER, true);
    kit.put([-1.62, 0.26, 0], drumX(0.2, 0.1, 14), drab, true);
    kit.at(new THREE.Matrix4().makeTranslation(0.45, 0.54, 0).multiply(new THREE.Matrix4().makeRotationZ(0.85)), () => {
      kit.put([0, 0.2, 0], new THREE.PlaneGeometry(1.2, 0.34).rotateY(Math.PI / 2), GLASS, 'glass');
      for (const y of [0, 0.4]) kit.put([0, y, 0], rounded(0.05, 0.05, 1.3), drab, true);
      for (const z of [-0.64, 0, 0.64]) kit.put([0, 0.2, z], rounded(0.05, 0.42, 0.05), drab, true);
    });
    tube(kit, [[-1.15, 0.5, -0.72], [-1.2, 1.1, -0.66], [-1.2, 1.24, -0.45], [-1.2, 1.24, 0.45], [-1.2, 1.1, 0.66], [-1.15, 0.5, 0.72]], 0.05, dark);
    kit.put([-1.2, 1.34, 0], new THREE.CylinderGeometry(0.09, 0.12, 0.18, 10), DARK);
    kit.put([-0.62, 0.05, 0], rounded(0.5, 0.18, 0.6), 0x4a4030, true);
    kit.put([-0.9, 0.4, 0], rounded(0.12, 0.62, 0.56, 0.05), 0x4a4030, true);
    kit.put([0.08, 0.5, 0], new THREE.TorusGeometry(0.22, 0.02, 6, 18).rotateY(Math.PI / 2).rotateZ(-0.6), BLACK, true);
    pilot(kit, [-0.6, 0.1, 0], { suit: 0x6a6a48, helmet: 0x4f5a34, goggles: true });
    kit.add(slab([[-0.34, 0.012], [-0.34, 0.03], [0.34, 0.03], [0.34, 0.012]], 0.14).rotateZ(-0.26).translate(1.08, 0.31, 0), 0xe4dfc8, true);
  },

  skip(kit, { base }) {
    const yellow = base, black = 0x1b1916;
    // Rail truck: two sills, buffers, flanged wheels.
    for (const s of BOTH) {
      kit.put([0, -0.42, s * 0.55], rounded(3.0, 0.2, 0.16, 0.03), black, true);
      for (const x of [-0.8, 0.8]) {
        kit.put([x, -0.5, s * 0.72], new THREE.CylinderGeometry(0.28, 0.28, 0.12, 18).rotateX(Math.PI / 2), 0x4a4038);
        kit.put([x, -0.5, s * 0.66], new THREE.CylinderGeometry(0.34, 0.34, 0.04, 18).rotateX(Math.PI / 2), STEEL);
        kit.put([x, -0.5, s * 0.8], new THREE.CylinderGeometry(0.1, 0.1, 0.1, 8).rotateX(Math.PI / 2), DARK);
      }
      for (const x of [-1.55, 1.55]) kit.put([x, -0.42, s * 0.5], drumX(0.13, 0.2, 12), STEEL);
    }
    for (const x of [-0.8, 0.8]) kit.rod([x, -0.5, -0.7], [x, -0.5, 0.7], 0.05, STEEL);
    // The tub: wide at the top, narrow at the bottom, a sloping front, ribs, a rolled lip.
    const low = [[-1.05, 0.5], [0.85, 0.5]], high = [[-1.5, 0.98], [1.6, 0.98]], y0 = -0.32, y1 = 0.68;
    const corner = (top, i, s) => { const [x, z] = (top ? high : low)[i]; return [x, top ? y1 : y0, s * z]; };
    const plate = (a, b, c, d) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3)); g.computeVertexNormals(); return kit.add(g, yellow, true); };
    for (const s of BOTH) plate(corner(0, 0, s), corner(0, 1, s), corner(1, 1, s), corner(1, 0, s));
    for (const i of [0, 1]) plate(corner(0, i, -1), corner(0, i, 1), corner(1, i, 1), corner(1, i, -1));
    kit.put([-0.1, y0 + 0.02, 0], rounded(1.9, 0.05, 1.0), black, true);
    kit.put([-0.1, 0.05, 0], new THREE.PlaneGeometry(2.1, 1.3).rotateX(-Math.PI / 2), 0x3a3026, true);
    for (const s of BOTH) {
      for (const k of [0.12, 0.38, 0.64, 0.9]) kit.rod([low[0][0] + k * 1.9, y0, s * 0.53], [high[0][0] + k * 3.1, y1, s * 1.01], 0.045, black, true, 5);
      kit.rod(corner(1, 0, s), corner(1, 1, s), 0.06, STEEL, false, 7);
    }
    for (const i of [0, 1]) kit.rod(corner(1, i, -1), corner(1, i, 1), 0.06, STEEL, false, 7);
    for (const z of [-0.36, 0, 0.36]) kit.rod([0.87, y0, z * 0.7], [1.63, y1, z], 0.045, black, true, 5);
    // Warning stripes on the nose, a pair of headlamps, a tow hook.
    for (let i = 0; i < 7; i++) kit.rod([1.33, 0.26, -0.8 + i * 0.24], [1.53, 0.52, -0.66 + i * 0.24], 0.04, black, true, 4);
    for (const s of BOTH) {
      kit.put([1.62, 0.84, s * 0.55], drumX(0.17, 0.2, 16), black, true);
      kit.put([1.73, 0.84, s * 0.55], discX(0.15, 16), LAMP, 'glow');
      kit.put([1.75, 0.84, s * 0.55], rounded(0.02, 0.32, 0.03), STEEL);
      kit.put([1.75, 0.84, s * 0.55], rounded(0.02, 0.03, 0.32), STEEL);
    }
    kit.put([-1.62, -0.4, 0], new THREE.TorusGeometry(0.11, 0.035, 6, 12).rotateX(Math.PI / 2), STEEL);
    // Pit props holding a sheet of bent steel over whoever is in it.
    for (const s of BOTH) {
      kit.rod([-1.0, 0.3, s * 0.72], [-1.05, 1.66, s * 0.68], 0.075, TIMBER, true, 7);
      kit.rod([0.5, 0.3, s * 0.72], [0.42, 1.6, s * 0.68], 0.075, TIMBER, true, 7);
      kit.rod([-1.02, 1.2, s * 0.7], [0.45, 1.45, s * 0.7], 0.03, RUST, true, 5);
    }
    kit.at(new THREE.Matrix4().makeTranslation(-0.3, 0.42, 0), () => kit.add(skin(() => 1.32, -1.0, 1.0, -44, 44, 0, 1, 14), RUST, true));
    for (const x of [-1.05, -0.3, 0.45]) kit.at(new THREE.Matrix4().makeTranslation(x, 0.42, 0), () => kit.add(skin(() => 1.34, -0.05, 0.05, -44, 44, 0.01, 1, 14), black, true));
    kit.put([0.55, 1.62, 0], drumX(0.11, 0.14, 12), black, true);
    kit.put([0.63, 1.62, 0], discX(0.095, 12), 0xffc060, 'glow');
    // A heap of ore behind the seat.
    for (const [i, [x, y, z]] of [[-1.05, 0.5, 0.3], [-0.98, 0.42, -0.25], [-1.2, 0.62, -0.05], [-0.8, 0.3, 0.55], [-1.22, 0.45, 0.58], [-0.85, 0.35, -0.6]].entries()) {
      const rock = new THREE.DodecahedronGeometry(0.24 + (i % 3) * 0.05, 0).rotateX(i * 2.1).rotateZ(i);
      kit.put([x, y, z], rock, i % 2 ? 0x5a4636 : 0x7a5a40, true);
    }
    kit.put([-0.2, 0.18, 0], rounded(0.5, 0.2, 0.6), black, true);
    kit.put([-0.5, 0.52, 0], rounded(0.12, 0.6, 0.56, 0.05), black, true);
    for (const s of BOTH) { kit.rod([0.35, 0.1, s * 0.25], [0.42, 0.72, s * 0.22], 0.02, STEEL); kit.put([0.42, 0.74, s * 0.22], new THREE.SphereGeometry(0.05, 8, 6), 0xc0281e, true); }
    pilot(kit, [-0.18, 0.24, 0], { suit: 0x3a4250, helmet: 0xe0b020, goggles: true });
  },

  pickup(kit, { base }) {
    const old = new THREE.Color(base), faded = old.clone().lerp(new THREE.Color(0xd8ceb0), 0.35);
    // Bonnet, cab and bed, as round as a loaf, on a ladder chassis.
    for (const s of BOTH) kit.put([-0.1, -0.52, s * 0.42], rounded(3.4, 0.16, 0.14, 0.02), DARK, true);
    kit.add(loft([[0.5, 0.42, 0.6, 3.2, 0], [0.6, 0.44, 0.62, 3.2, 0], [1.3, 0.4, 0.52, 3, -0.02], [1.62, 0.36, 0.42, 2.8, -0.04], [1.72, 0.26, 0.32, 2.6, -0.06], [1.72, 0.01, 0.01, 2, -0.06]], 28), old, true);
    kit.add(loft([[-0.78, 0.01, 0.01, 2, 0.4], [-0.78, 0.8, 0.8, 4, 0.38], [-0.7, 0.9, 0.86, 4, 0.4], [0.32, 0.9, 0.86, 4, 0.4], [0.56, 0.5, 0.82, 4, 0.0], [0.66, 0.4, 0.6, 4, -0.06]], 32), old, true);
    kit.put([-0.2, 1.26, 0], new THREE.SphereGeometry(0.8, 18, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.78, 0.14, 0.95), faded, true);
    // Windows: a split screen, a side window each side, one at the back with a crack taped over.
    for (const s of BOTH) {
      kit.at(new THREE.Matrix4().makeTranslation(0.42, 0.82, s * 0.36).multiply(new THREE.Matrix4().makeRotationY(-s * 0.16)).multiply(new THREE.Matrix4().makeRotationZ(0.42)), () => {
        kit.put([0, 0, 0], rounded(0.08, 0.5, 0.62), PANE);
        for (const y of [-0.27, 0.27]) kit.put([0.02, y, 0], rounded(0.09, 0.05, 0.68), CHROME);
      });
      kit.put([-0.18, 0.84, s * 0.835], rounded(0.66, 0.42, 0.08), PANE);
      kit.put([-0.18, 0.61, s * 0.86], rounded(0.72, 0.04, 0.05), CHROME);
      kit.put([-0.18, 0.2, s * 0.865], rounded(0.8, 0.62, 0.02), s > 0 ? faded : 0x5d7a58, true);       // one door is off another truck
      kit.put([-0.46, 0.42, s * 0.9], rounded(0.16, 0.04, 0.04), CHROME);
      // Mudguards like upturned baths, a lamp on each; one has lost its glass.
      kit.put([1.12, -0.3, s * 0.72], new THREE.SphereGeometry(0.5, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(1.25, 0.95, 0.56), s > 0 ? old : RUST, true);
      kit.put([1.42, 0.2, s * 0.62], new THREE.SphereGeometry(0.17, 14, 8).scale(1.3, 1, 1), s > 0 ? CHROME : old, s < 0);
      kit.put([1.61, 0.2, s * 0.62], discX(0.13, 14), s > 0 ? LAMP : BLACK, s > 0 ? 'glow' : true);
      kit.put([-0.05, -0.42, s * 0.9], rounded(1.1, 0.06, 0.28), DARK, true);
      // Board sides on what is left of the bed.
      for (const y of [-0.05, 0.16, 0.37]) kit.put([-1.36, y, s * 0.8], rounded(1.05, 0.17, 0.06).rotateZ((y - 0.16) * 0.1 * s), y > 0.3 && s > 0 ? 0xa8875a : TIMBER, true);
      for (const x of [-0.98, -1.74]) kit.put([x, 0.16, s * 0.85], rounded(0.08, 0.7, 0.05), RUST, true);
    }
    for (let i = 0; i < 7; i++) kit.put([1.72, -0.06, -0.24 + i * 0.08], rounded(0.05, 0.46, 0.03), CHROME);
    kit.put([1.86, -0.42, 0], rounded(0.1, 0.18, 1.8, 0.04), BARE);
    kit.rod([1.86, -0.42, 0.62], [1.7, -0.42, 0.5], 0.04, DARK);
    kit.put([-1.36, -0.2, 0], rounded(1.1, 0.08, 1.62), TIMBER, true);
    kit.put([-1.88, 0.1, 0], rounded(0.06, 0.5, 1.5), RUST, true);
    // A bale and a milk churn, roped down. A stovepipe through the roof.
    kit.put([-1.4, 0.16, -0.28], rounded(0.72, 0.62, 0.9, 0.08), 0xc9a848, true);
    for (const x of [-1.6, -1.2]) kit.put([x, 0.17, -0.28], rounded(0.03, 0.66, 0.94), 0x8a3a24, true);
    kit.put([-1.35, -0.16, 0.5], new THREE.CylinderGeometry(0.2, 0.22, 0.62, 14).translate(0, 0.31, 0), BARE);
    kit.put([-1.35, 0.52, 0.5], new THREE.CylinderGeometry(0.16, 0.12, 0.16, 14), BARE);
    kit.rod([0.95, 0.38, -0.02], [1.0, 0.46, -0.02], 0.06, CHROME);
    tube(kit, [[0.5, -0.4, -0.95], [-0.7, -0.4, -0.97], [-0.86, -0.3, -0.98], [-0.9, 0.2, -0.98], [-0.92, 1.6, -0.98], [-1.05, 1.75, -0.98]], 0.07, RUST);
  },

  bell(kit, { base, accent }) {
    const c = [0, 0.32, 0], r = 0.98, dark = new THREE.Color(base).multiplyScalar(0.6);
    kit.put(c, new THREE.SphereGeometry(r, 28, 18), base, true);
    // Two halves bolted together, a keel ring, and patches from a long career.
    kit.put(c, ringX(r + 0.02, 0.07, 36, 6), dark, true);
    kit.put(c, new THREE.TorusGeometry(r + 0.01, 0.05, 6, 36).rotateX(Math.PI / 2), dark, true);
    for (let i = 0; i < 22; i++) for (const x of [-0.09, 0.09]) kit.add(rivet(0.035).translate(x, r + 0.02, 0).rotateX((i / 22) * Math.PI * 2).translate(c[0], c[1], c[2]), STEEL);
    for (let i = 0; i < 14; i++) for (const s of BOTH) kit.add(rivet(0.03).translate(0, r + 0.01, 0).rotateZ(-s * (0.3 + i * 0.09)).rotateY(0.75).translate(c[0], c[1], c[2]), STEEL);
    porthole(kit, c, r - 0.02, 0, 0.12, 0.4);
    for (const s of BOTH) {
      porthole(kit, c, r - 0.03, s * 0.92, 0.12, 0.25);
      porthole(kit, c, r - 0.03, s * 1.72, 0.2, 0.2);
      // Gas bottles in a rack, a lamp on an arm, a curved leg down to the skid.
      for (const [i, k] of [[0, 0], [1, 0.36]]) {
        kit.put([-0.95 - k * 0.75, 0.2, s * (0.92 - k * 0.8)], new THREE.CapsuleGeometry(0.17, 0.85, 4, 12), i ? 0x3f6f62 : 0xb23a22, true);
        kit.put([-0.95 - k * 0.75, 0.85, s * (0.92 - k * 0.8)], new THREE.CylinderGeometry(0.05, 0.05, 0.14, 8), BRASS);
      }
      kit.rod([-0.95, 0.42, s * 1.1], [-1.35, 0.42, s * 0.62], 0.03, STEEL);
      kit.rod([0.3, 0.95, s * 0.75], [0.72, 1.32, s * 0.82], 0.035, STEEL);
      kit.put([0.82, 1.34, s * 0.82], drumX(0.17, 0.24, 14), dark, true);
      kit.put([0.945, 1.34, s * 0.82], discX(0.145, 14), LAMP, 'glow');
      tube(kit, [[0.5, -0.4, s * 0.55], [0.72, -0.62, s * 0.8], [0.78, -0.78, s * 0.86]], 0.06, STEEL, false);
      tube(kit, [[-0.6, -0.35, s * 0.55], [-0.8, -0.6, s * 0.8], [-0.85, -0.78, s * 0.86]], 0.06, STEEL, false);
      tube(kit, [[1.35, -0.6, s * 0.86], [1.15, -0.78, s * 0.86], [-1.3, -0.78, s * 0.86]], 0.075, dark);
      kit.put([-0.35, 0.3, s * 1.03], rounded(0.36, 0.42, 0.06), 0x9a8a6a, true);
      for (const [i, k] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) kit.put([-0.35 + i * 0.13, 0.3 + k * 0.16, s * 1.07], rivet(0.03), STEEL);
    }
    // Hatch with a wheel to wind it shut, a lifting eye, hoses going nowhere, ballast across the front.
    kit.put([-0.12, 1.3, 0], new THREE.CylinderGeometry(0.42, 0.46, 0.14, 20), dark, true);
    for (let i = 0; i < 10; i++) kit.add(rivet(0.035).translate(0, 0.07, 0.38).rotateY((i / 10) * Math.PI * 2).translate(-0.12, 1.31, 0), STEEL);
    kit.put([-0.12, 1.5, 0], new THREE.TorusGeometry(0.2, 0.025, 6, 18).rotateX(Math.PI / 2), accent, true);
    kit.rod([-0.12, 1.36, 0], [-0.12, 1.5, 0], 0.03, STEEL);
    for (const a of [0, Math.PI / 2]) kit.put([-0.12, 1.5, 0], rounded(0.38, 0.02, 0.03).rotateY(a), accent, true);
    kit.put([-0.62, 1.34, 0], new THREE.TorusGeometry(0.17, 0.05, 7, 16), STEEL);
    kit.hose([[-0.72, 1.0, 0.2], [-1.15, 1.25, 0.25], [-1.55, 0.7, 0.1], [-1.45, -0.1, 0]], 0.09, RUBBER, 12);
    kit.put([1.12, -0.72, 0], rounded(0.3, 0.26, 1.5, 0.04), RUST, true);
    kit.put([-1.05, -0.6, 0], rounded(0.7, 0.3, 1.3, 0.04), dark, true);
  },

  wheelhouse(kit, { base, accent }) {
    const hull = new THREE.Color(base);
    // The front of a tug: red below, black above, a rope fender, a deck.
    kit.add(loft([[-1.6, 0.01, 0.01, 2, -0.36], [-1.6, 0.26, 0.86, 5, -0.36], [0.5, 0.26, 0.9, 5, -0.36], [1.3, 0.28, 0.58, 3.4, -0.34], [1.95, 0.3, 0.05, 2, -0.28]], 28), hull, true);
    kit.add(loft([[-1.52, 0.01, 0.01, 2, -0.62], [-1.52, 0.14, 0.76, 4, -0.62], [0.5, 0.15, 0.78, 4, -0.62], [1.2, 0.15, 0.48, 3, -0.62], [1.72, 0.12, 0.03, 2, -0.6]], 24), BOOT, true);
    kit.put([-0.4, -0.09, 0], rounded(2.3, 0.05, 1.66), TIMBER, true);
    for (const s of BOTH) {
      tube(kit, [[-1.62, -0.12, s * 0.88], [0.45, -0.12, s * 0.94], [1.25, -0.08, s * 0.64], [1.92, 0.02, s * 0.1]], 0.07, 0x9a8258);
      for (const x of [-1.15, 0.6]) {
        kit.put([x, -0.4, s * 1.02], new THREE.TorusGeometry(0.22, 0.095, 7, 16), RUBBER, true);
        kit.rod([x, -0.2, s * 1.0], [x, 0.0, s * 0.9], 0.018, 0x9a8258, true, 5);
      }
      // Rail along the bow.
      tube(kit, [[0.5, 0.42, s * 0.82], [1.1, 0.46, s * 0.62], [1.75, 0.54, s * 0.14]], 0.025, accent);
      for (const [x, z] of [[0.55, 0.82], [1.1, 0.62], [1.65, 0.24]]) kit.rod([x, -0.06, s * z], [x, 0.46, s * z], 0.022, accent, true, 5);
    }
    kit.put([1.98, -0.12, 0], new THREE.TorusGeometry(0.2, 0.09, 7, 16).rotateY(Math.PI / 2), RUBBER, true);
    // The house: cream boards, square windows with round corners, a roof with an overhang.
    kit.put([-0.45, 0.62, 0], rounded(1.25, 1.4, 1.36, 0.06), CREAM, true);
    kit.put([-0.38, 1.38, 0], rounded(1.62, 0.1, 1.66, 0.04), hull, true);
    kit.put([-0.4, 0.08, 0], rounded(1.3, 0.3, 1.41, 0.03), hull, true);
    for (const z of [-0.43, 0, 0.43]) {
      kit.put([0.17, 0.95, z], rounded(0.06, 0.48, 0.36), BRASS);
      kit.put([0.19, 0.95, z], rounded(0.06, 0.4, 0.29), PANE);
    }
    for (const s of BOTH) {
      for (const x of [-0.12, -0.74]) {
        kit.put([x, 0.95, s * 0.675], new THREE.CylinderGeometry(0.2, 0.2, 0.05, 16).rotateX(Math.PI / 2), BRASS);
        kit.put([x, 0.95, s * 0.69], new THREE.CylinderGeometry(0.15, 0.15, 0.05, 16).rotateX(Math.PI / 2), PANE);
      }
      // A lifebelt, and a running light: red to port, green to starboard.
      kit.put([-0.43, 0.42, s * 0.74], new THREE.TorusGeometry(0.21, 0.065, 7, 18), 0xe8e4d8, true);
      for (let i = 0; i < 4; i++) kit.add(new THREE.TorusGeometry(0.21, 0.07, 6, 4, 0.5).rotateZ(i * Math.PI / 2 + 0.3).translate(-0.43, 0.42, s * 0.74), 0xc8321e, true);
      kit.put([0.22, 1.24, s * 0.72], rounded(0.18, 0.14, 0.14), BLACK, true);
      kit.put([0.32, 1.24, s * 0.73], new THREE.SphereGeometry(0.055, 8, 6), s > 0 ? 0x30ff70 : 0xff3020, 'glow');
      for (let i = 0; i < 5; i++) kit.put([-0.95 + i * 0.25, 1.31, s * 0.7], rivet(0.028), STEEL);
    }
    // Funnel raked back, a stub of mast with a lamp, a ventilator, a searchlight.
    kit.at(new THREE.Matrix4().makeTranslation(-1.3, -0.08, 0).multiply(new THREE.Matrix4().makeRotationZ(0.13)), () => {
      kit.put([0, 0.85, 0], new THREE.CylinderGeometry(0.27, 0.3, 1.7, 20), hull, true);
      kit.put([0, 1.28, 0], new THREE.CylinderGeometry(0.285, 0.288, 0.3, 20), accent, true);
      kit.put([0, 1.68, 0], new THREE.CylinderGeometry(0.31, 0.29, 0.16, 20), BLACK, true);
      kit.put([0, 1.77, 0], new THREE.CircleGeometry(0.25, 18).rotateX(-Math.PI / 2), 0x0b0a0a, true);
      kit.put([-0.33, 0.95, 0], new THREE.CylinderGeometry(0.035, 0.035, 1.6, 7), BRASS);
    });
    kit.rod([-0.55, 1.4, 0], [-0.75, 2.35, 0], 0.035, accent, true);
    kit.put([-0.74, 2.38, 0], new THREE.SphereGeometry(0.08, 10, 8), LAMP, 'glow');
    kit.put([0.18, 1.55, -0.3], drumX(0.17, 0.24, 16), BRASS);
    kit.put([0.305, 1.55, -0.3], discX(0.15, 16), LAMP, 'glow');
    kit.put([0.95, 0.02, 0], new THREE.CylinderGeometry(0.1, 0.12, 0.28, 10), DARK);
    for (const s of BOTH) kit.put([0.95, 0.14, s * 0.08], rounded(0.05, 0.05, 0.22), DARK);
  },

  lifeboat(kit, { base, accent }) {
    // Clinker planking: each strake laps the one below it. Pointed at both ends, open on top.
    const stations = [[-2.05, 0.02, 0.38, 0.5], [-1.85, 0.3, 0.7, 0.36], [-1.2, 0.72, 0.95, 0.24], [-0.3, 0.9, 1.0, 0.18], [0.6, 0.82, 0.98, 0.2], [1.35, 0.5, 0.86, 0.32], [1.85, 0.16, 0.6, 0.46], [2.0, 0.02, 0.4, 0.55]];
    const strakes = 7, pos = [], index = [];
    for (const [x, w, d, top] of stations) for (let s = -strakes; s < strakes; s++) for (const k of [0, 1]) {
      const a = ((s + k) / strakes) * Math.PI / 2, lap = 0.035 * ((s < 0 ? 1 - k : k) ? 1 : 0);
      pos.push(x, top - d * Math.cos(a) ** 0.8, (w + lap) * Math.sin(a));
    }
    const row = strakes * 4;
    for (let j = 0; j + 1 < stations.length; j++) for (let i = 0; i + 1 < row; i++) { const a = j * row + i; index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1); }
    const shell = new THREE.BufferGeometry();
    shell.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    shell.setIndex(index);
    const flat = shell.toNonIndexed();
    flat.computeVertexNormals();
    kit.add(flat, base, true);
    for (const s of BOTH) {
      tube(kit, stations.map(([x, w, , top]) => [x, top + 0.02, s * (w + 0.03)]), 0.05, accent);
      // The grab line, in loops, and an oar lashed on.
      const loops = [];
      for (let i = 0; i <= 12; i++) { const x = -1.6 + i * 0.27, k = 1 - ((x + 0.1) / 2.05) ** 2; loops.push([x, 0.08 - (i % 2) * 0.17 + (1 - k) * 0.24, s * (0.93 * Math.max(0.2, k) ** 0.62 + 0.06)]); }
      tube(kit, loops, 0.022, 0xd8ceb0);
      if (s > 0) { kit.rod([-1.7, 0.34, 0.62], [1.2, 0.42, 0.86], 0.03, TIMBER, true); kit.put([1.45, 0.43, 0.885], rounded(0.55, 0.16, 0.03), TIMBER, true); }
    }
    kit.rod([1.98, -0.05, 0], [2.06, 0.75, 0], 0.045, TIMBER, true);
    for (const [x, w] of [[-1.35, 1.1], [-0.2, 1.62]]) kit.put([x, 0.06, 0], rounded(0.26, 0.05, w), TIMBER, true);
    kit.put([-0.3, -0.42, 0], rounded(2.0, 0.04, 1.0), TIMBER, true);
    // Tarpaulin over the front half, humped over hoops and laced down.
    kit.add(loft([[0.35, 0.62, 0.9, 2, 0.12], [0.42, 0.66, 0.9, 2, 0.12], [1.0, 0.5, 0.72, 2, 0.18], [1.6, 0.3, 0.36, 2, 0.32], [1.98, 0.12, 0.06, 2, 0.48]], 26), 0x5f6a4a, true);
    for (const x of [0.44, 1.02]) kit.put([x, 0.15, 0], new THREE.TorusGeometry(x < 1 ? 0.67 : 0.51, 0.03, 6, 22, Math.PI).scale(x < 1 ? 1.35 : 1.42, 1, 1).rotateY(Math.PI / 2), 0x4a5238, true);
    kit.put([0.36, 0.1, 0], discX(0.6, 22).scale(1, 1, 1.4), 0x0b0a0a, true);
    // Seat, wheel, windscreen off something else, a flare box, a coil of rope, a radar bowl on a pole.
    kit.put([-0.62, 0.02, 0], rounded(0.5, 0.16, 0.56), 0x3a3026, true);
    kit.put([-0.88, 0.34, 0], rounded(0.1, 0.6, 0.54, 0.05), 0x3a3026, true);
    kit.put([0.06, 0.5, 0], new THREE.TorusGeometry(0.22, 0.022, 6, 18).rotateY(Math.PI / 2).rotateZ(-0.5), TIMBER, true);
    pilot(kit, [-0.6, 0.06, 0], { suit: 0xe0b020, helmet: 0xe8b52a, goggles: true });
    kit.put([-1.35, 0.2, 0.18], rounded(0.36, 0.26, 0.42), 0xc8321e, true);
    for (const y of [0, 0.06, 0.12]) kit.put([-1.35, 0.13 + y, -0.26], new THREE.TorusGeometry(0.17, 0.035, 6, 16).rotateX(Math.PI / 2), 0xc9b26a, true);
    kit.rod([-1.75, 0.2, 0], [-1.8, 1.75, 0], 0.035, STEEL);
    kit.put([-1.72, 1.6, 0], new THREE.SphereGeometry(0.26, 16, 6, 0, Math.PI * 2, 0, Math.PI * 0.4).rotateZ(-1.2), 0xe8e4d8, true);
    kit.put([-1.81, 1.8, 0], new THREE.SphereGeometry(0.06, 8, 6), 0xff5a30, 'glow');
  },

  chopper(kit, { base, accent }) {
    const paintwork = new THREE.Color(base), centre = [0.62, 0.32, 0];
    // Belly and back of the cabin, running away to a tail that has been sawn off.
    kit.add(loft([[-2.0, 0.24, 0.2, 2.4, 0.6], [-1.3, 0.34, 0.34, 2.6, 0.54], [-0.85, 0.78, 0.78, 3, 0.32], [-0.35, 0.92, 0.88, 3.2, 0.3], [-0.3, 0.92, 0.88, 3.2, 0.3], [-0.3, 0.8, 0.76, 3.2, 0.3], [-0.32, 0.01, 0.01, 2, 0.3]], 32), paintwork, true);
    kit.add(loft([[-0.34, 0.3, 0.88, 4, -0.34], [0.7, 0.3, 0.84, 4, -0.34], [1.3, 0.24, 0.56, 3, -0.3], [1.62, 0.1, 0.24, 2, -0.2], [1.66, 0.01, 0.01, 2, -0.2]], 28), paintwork, true);
    kit.add(loft([[-0.32, 0.302, 0.89, 4, -0.34], [0.7, 0.302, 0.85, 4, -0.34]].map(([x, , w, n, y]) => [x, 0.07, w + 0.01, n, y + 0.12]), 28), accent, true);
    kit.put([-2.0, 0.6, 0], ringX(0.22, 0.035, 18, 5).scale(1, 1.1, 0.95), RUST, true);
    kit.put([-1.99, 0.6, 0], discX(0.21, 14), BLACK, true);
    for (const [i, a] of [0.4, 1.9, 3.3, 4.6].entries()) kit.add(rounded(0.24 - i * 0.03, 0.04, 0.09).translate(-2.06, 0.2, 0).rotateX(a).translate(0, 0.6, 0), BARE);     // where the saw slipped
    // The bubble: flat-ish glass in a cage of frames.
    kit.put(centre, new THREE.SphereGeometry(1, 28, 18).scale(1.02, 0.86, 0.86), GLASS, 'glass');
    kit.put(centre, new THREE.TorusGeometry(1, 0.035, 5, 32).scale(1.025, 0.865, 0.87), paintwork, true);
    kit.put([0.62, 0.32, 0], ringX(0.87, 0.04, 30, 5), paintwork, true);
    for (const s of BOTH) {
      tube(kit, [[1.3, 0.92, s * 0.18], [1.46, 0.6, s * 0.4], [1.48, 0.2, s * 0.46], [1.3, -0.16, s * 0.5]], 0.028, paintwork);
      kit.rod([-0.3, 1.12, s * 0.52], [0.62, 1.12, s * 0.3], 0.035, paintwork, true);
      kit.rod([-0.3, 0.32, s * 0.86], [0.62, 0.32, s * 0.86], 0.03, paintwork, true);
      // Skids on bent tube, and the step.
      tube(kit, [[1.55, -0.72, s * 0.95], [1.3, -0.92, s * 0.95], [-1.25, -0.92, s * 0.95]], 0.06, DARK, false);
      for (const x of [-0.55, 0.75]) tube(kit, [[x, -0.55, s * 0.4], [x, -0.66, s * 0.8], [x, -0.92, s * 0.95]], 0.045, DARK, false);
      kit.put([0.2, -0.72, s * 0.98], rounded(0.5, 0.04, 0.2), STEEL);
      // A primer panel, a stencilled warning.
      kit.put([-0.62, 0.3, s * 0.875], rounded(0.36, 0.46, 0.03), PRIMER, true);
      for (const [i, k] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) kit.put([-0.62 + i * 0.14, 0.3 + k * 0.19, s * 0.895], rivet(0.02), STEEL);
    }
    // On the roof: the gearbox under its fairing, and the mast, with two blades cut to stubs.
    kit.add(loft([[-1.25, 0.05, 0.1, 2.6, 0.92], [-0.8, 0.26, 0.4, 3, 1.1], [0.0, 0.3, 0.44, 3, 1.18], [0.42, 0.18, 0.34, 3, 1.2], [0.5, 0.01, 0.01, 2, 1.2]], 24), paintwork, true);
    kit.put([0.46, 1.2, 0], rounded(0.1, 0.2, 0.5), BLACK, true);
    kit.put([-0.3, 1.66, 0], new THREE.CylinderGeometry(0.06, 0.08, 0.5, 10), CHROME);
    kit.put([-0.3, 1.9, 0], new THREE.CylinderGeometry(0.16, 0.16, 0.09, 12), DARK);
    for (const [a, l] of [[0.45, 1.35], [0.45 + Math.PI, 0.9]]) {
      kit.add(rounded(0.34, 0.07, 0.12).translate(0.24, 0, 0).rotateY(a).translate(-0.3, 1.92, 0), STEEL);
      kit.add(rounded(l, 0.03, 0.24).rotateZ(-0.05).translate(0.38 + l / 2, 0, 0).rotateY(a).translate(-0.3, 1.92, 0), 0x3a3d40, true);
      kit.add(rounded(0.1, 0.034, 0.245).rotateZ(-0.05).translate(0.38 + l * 0.93, -0.02, 0).rotateY(a).translate(-0.3, 1.92, 0), 0xe0b020, true);
    }
    kit.put([-0.72, 1.12, -0.5], drumX(0.13, 0.5, 14).rotateY(0.3), 0x4a4038);     // exhaust
    kit.put([-1.0, 1.12, -0.41], discX(0.11, 12).rotateY(0.3), BLACK, true);
    // Seat and stick.
    kit.put([0.18, 0.0, 0], rounded(0.5, 0.14, 0.56), 0x3a3d30, true);
    kit.put([-0.06, 0.36, 0], rounded(0.1, 0.72, 0.54, 0.05), 0x3a3d30, true);
    kit.put([1.12, 0.05, 0], rounded(0.2, 0.42, 0.6, 0.04), BLACK, true);
    pilot(kit, [0.2, 0.04, 0], { suit: 0x5a6040, helmet: 0xe8e4d8, visor: 0x3a2a10 });
    kit.rod([1.55, -0.1, 0.1], [2.15, -0.1, 0.1], 0.02, 0xd2301e, true);
  },

  airliner(kit, { base, accent }) {
    const profile = [[0.9, -1.45], [0.92, -0.2], [0.9, 0.25], [0.8, 0.75], [0.64, 1.15], [0.42, 1.5], [0.2, 1.72], [0.001, 1.8]];
    const radius = (x) => { const i = Math.max(1, profile.findIndex(([, at]) => at >= x)); const [r0, x0] = profile[i - 1], [r1, x1] = profile[i]; return r0 + (r1 - r0) * Math.min(1, Math.max(0, (x - x0) / (x1 - x0))); };
    const lift = 0.22;
    kit.at(new THREE.Matrix4().makeTranslation(0, lift, 0), () => {
      // Bare metal, white on top, and what is left of somebody's stripes.
      kit.add(lathe(profile.slice(0, 5), 30), BARE);
      kit.add(lathe([[0.645, 1.14], [0.42, 1.5], [0.2, 1.72], [0.001, 1.8]], 26), 0x33363a, true);
      kit.add(skin(radius, -1.45, 1.14, -78, 78, 0.008, 12, 16), 0xe6e2d6, true);
      for (const s of BOTH) {
        kit.add(skin(radius, -1.45, 1.14, s * 74, s * 94, 0.014, 12, 3), base, true);
        kit.add(skin(radius, -1.45, 0.9, s * 97, s * 101, 0.014, 10, 2), accent, true);
        for (const x of [-1.15, -0.78, -0.41]) {
          kit.add(skin(radius, x - 0.09, x + 0.09, s * 59, s * 72, 0.02, 2, 3), PANE);
        }
        // The door, one primer panel, stencils.
        kit.add(skin(radius, -0.16, 0.26, s * 50, s * 112, 0.02, 3, 8), s > 0 ? 0xe6e2d6 : PRIMER, true);
        kit.add(skin(radius, -0.02, 0.12, s * 60, s * 70, 0.03, 2, 3), PANE);
        kit.add(skin(radius, 0.4, 0.8, s * 112, s * 140, 0.016, 3, 4), s > 0 ? PRIMER : 0xb06a3a, true);
        kit.add(skin(radius, -1.2, -0.75, s * 120, s * 150, 0.016, 3, 4), 0xb8bcbc);
        // Cockpit windows: flat panes with heavy frames, in the eyebrow of the nose.
        for (const [a0, a1, x0, x1] of [[3, 27, 0.6, 1.02], [30, 54, 0.52, 0.98], [57, 74, 0.42, 0.84]]) {
          kit.add(skin(radius, x0 - 0.04, x1 + 0.04, s * (a0 - 3), s * (a1 + 3), 0.022, 3, 3), 0x6a6d6e);
          kit.add(skin(radius, x0, x1, s * a0, s * a1, 0.034, 3, 3), 0x0c1820);
        }
        kit.rod([1.12, 0.62, s * 0.05], [0.72, 0.84, s * 0.26], 0.014, BLACK, true, 5);
        kit.rod([1.0, -0.2, s * 0.66], [1.34, -0.22, s * 0.7], 0.022, STEEL);
      }
      for (const x of [-1.0, -0.35, 0.3]) kit.add(lathe([[radius(x) + 0.004, x - 0.012], [radius(x) + 0.018, x], [radius(x) + 0.004, x + 0.012]], 30), 0x8f9394);
      // Sawn off behind: a ragged edge, ribs, a sheet of corrugated iron with a door in it.
      for (let i = 0; i < 20; i++) kit.add(rounded(0.1 + ((i * 7) % 5) * 0.05, 0.03, 0.26).translate(-1.5 - ((i * 7) % 5) * 0.02, 0.89, 0).rotateX((i / 20) * Math.PI * 2), i % 4 ? BARE : 0xe6e2d6, i % 4 === 0);
      kit.put([-1.4, 0, 0], ringX(0.86, 0.05, 30, 5), PRIMER, true);
      for (let i = -8; i <= 8; i++) { const o = i * 0.1, h = 2 * Math.sqrt(0.86 ** 2 - o * o); kit.put([-1.36 - (i % 2 ? 0.03 : 0), 0, o], rounded(0.03, h, 0.1), i % 2 ? 0x8a8f90 : 0x767b7c); }
      kit.put([-1.42, -0.05, 0.1], rounded(0.05, 1.1, 0.56), 0xa8875a, true);
      kit.put([-1.47, 0.0, 0.3], new THREE.SphereGeometry(0.045, 8, 6), BRASS);
      // Blade aerials, a beacon.
      for (const [x, h] of [[-0.75, 0.32], [0.15, 0.2]]) kit.add(slab([[x + 0.16, 0], [x - 0.16, 0], [x - 0.22, h], [x - 0.08, h]], 0.03).translate(0, 0.9, 0), 0xe6e2d6, true);
      kit.put([-0.3, 0.95, 0], new THREE.SphereGeometry(0.09, 10, 6), 0xff3020, 'glow');
    });
    // The nose leg, still down, and a cradle of angle iron underneath.
    kit.rod([0.75, -0.5, 0], [0.95, -1.02, 0], 0.06, CHROME);
    kit.rod([0.35, -0.55, 0], [0.86, -0.8, 0], 0.035, STEEL);
    kit.rod([0.95, -1.02, -0.2], [0.95, -1.02, 0.2], 0.04, STEEL);
    for (const s of BOTH) {
      kit.put([0.95, -1.02, s * 0.16], new THREE.CylinderGeometry(0.23, 0.23, 0.15, 16).rotateX(Math.PI / 2), RUBBER, true);
      kit.put([0.95, -1.02, s * 0.24], new THREE.CylinderGeometry(0.11, 0.11, 0.03, 12).rotateX(Math.PI / 2), 0xe6e2d6, true);
      kit.put([-0.6, -0.66, s * 0.5], rounded(1.7, 0.1, 0.12), RUST, true);
      for (const x of [-1.3, 0.1]) kit.rod([x, -0.66, s * 0.5], [x, -0.42, s * 0.62], 0.04, RUST, true, 5);
      kit.add(slab([[0.55, -0.62], [0.1, -0.62], [0.14, -1.0], [0.5, -0.96]], 0.03, s * 0.36), 0xe6e2d6, true);
    }
    kit.put([-1.2, -0.66, 0], rounded(0.12, 0.1, 1.1), RUST, true);
  },
};

const STENCIL = '700 190px "Courier New", monospace', BLOCK = '900 170px "Arial Black", Arial, sans-serif';
/** As FITTINGS in makerBodies.js. */
export const KIT_FITTINGS = {
  scout: { long: 3.4, half: 1.0, plates: -0.05, number: [-0.75, 0.06, 1.11, 0.42, 0, 0, { ink: '#e4dfc8', paper: null, font: STENCIL }],
    ads: [[0.1, 0.16, 0.8, 0.44, 0], [-1.15, 0.38, 0.81, 0.4, 0], [1.15, 0.0, 1.05, 0.4, 0]], badge: [-0.2, 0.3, 0, 0, 0] },
  skip: { long: 3.2, half: 0.98, plates: -0.42, tow: -0.3, number: [0.0, 0.2, 0.79, 0.66, 0, 0, { ink: '#1a1814', paper: null, font: STENCIL }, 0.45],
    ads: [[-0.75, 0.2, 0.79, 0.5, 0, 0.45], [0.72, 0.2, 0.79, 0.5, 0, 0.45], [-0.2, 1.42, 0.86, 0.4, 0, -0.5]], badge: [-1.36, 0.2, 0, 0.8, 0] },
  pickup: { long: 3.5, half: 0.95, plates: -0.35, number: [-0.18, 0.22, 0.895, 0.55, 0, 0, { ink: '#f4ead0', paper: null, font: BLOCK }],
    ads: [[-1.36, 0.16, 0.85, 0.6, 0], [0.95, 0.12, 0.6, 0.4, 0.12], [-0.05, -0.2, 0.9, 0.4, 0]], badge: [-1.93, 0.1, 0, 0.6, 0] },
  bell: { long: 2.9, half: 0.98, plates: -0.55, number: [-0.35, 0.3, 1.1, 0.4, 0, 0, { ink: '#2a1c12', paper: null, font: STENCIL }],
    ads: [[0.52, -0.2, 0.74, 0.42, 0.75, 0.55], [-1.0, -0.6, 0.67, 0.36, 0], [0.1, 0.82, 0.86, 0.36, 0, -0.55]], badge: [-1.42, -0.6, 0, 0.4, 0] },
  wheelhouse: { long: 3.6, half: 0.95, plates: -0.35, tow: -0.3, number: [-0.28, -0.32, 0.92, 0.5, 0, 0, { ink: '#f2ecd8', paper: null, font: BLOCK }],
    ads: [[-0.95, 0.42, 0.7, 0.34, 0], [0.05, 0.42, 0.7, 0.34, 0]], badge: [-1.62, -0.34, 0, 0.44, 0] },
  lifeboat: { long: 4.0, half: 0.9, plates: -0.2, number: [0.15, -0.12, 0.97, 0.46, 0.02, 0, { ink: '#f4ead0', paper: null, font: BLOCK }, 0.25],
    ads: [[-0.55, -0.1, 0.96, 0.44, -0.03, 0.25], [-1.25, 0.0, 0.8, 0.36, -0.3, 0.2]], badge: null },
  chopper: { long: 3.4, half: 0.88, plates: -0.35, number: [-0.62, 0.3, 0.915, 0.4, 0, 0, { ink: '#1a1814', paper: null, font: STENCIL }],
    ads: [[0.1, -0.42, 0.9, 0.42, 0], [0.62, -0.42, 0.87, 0.42, 0.05], [-1.15, 0.56, 0.44, 0.34, -0.4]], badge: [-0.6, 0.72, 0, 0, 0] },
  airliner: { long: 3.3, half: 0.92, plates: -0.2, tow: -0.35, number: [0.05, 0.2, 0.95, 0.42, 0, 0, { ink: '#1a1814', paper: null, font: BLOCK }],
    ads: [[-0.75, 0.02, 0.935, 0.5, 0], [-1.2, -0.25, 0.83, 0.36, 0, 0.45], [0.55, -0.2, 0.78, 0.36, 0.2, 0.4]], badge: [-1.5, 0.2, -0.45, 0.4, 0] },
};
