/**
 * Kit: the big things bolted on that make an outline: funnels, jibs, tail fins, gun barrels, tyres. A bit is drawn
 * standing on its own origin (Y up, X forward) and put on an engine or a cockpit by kitbash.js. Looks only.
 *
 * placeBits(kit, bits, colors, clear): each bit is [name, where, options]. where is [x, angle] on an engine (angle in degrees from
 * its top towards its outer side), or { along, round } on one: somewhere in the clear stretch on top (clear: [from, to]), 0 its
 * back end and 1 its front; or [x, y, z] on a cockpit. options: size (times), turn (degrees about its own up),
 * tilt (degrees, nose up), lean (degrees, towards +Z), color, both (cockpit: one each side, mirrored).
 */
import * as THREE from 'three';
import { STEEL, DARK, BLACK, RUBBER, CHROME, BRASS, LAMP, rounded, bolt, ringX, discX, drumX, lathe } from './podKit.js';
import { LIGHT } from './moreBits.js';


const { degToRad } = THREE.MathUtils;
const RUST = 0x8a4b2a, BARE = 0xa9adad, WHITE = 0xe6e2d6, TIMBER = 0x8a6a42, ROPE = 0xc9b26a;
const BOTH = [-1, 1];
const outline = (points, depth) => new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);

const HEAVY = {
  /** A ship's funnel, raked, with a band. */
  funnel(kit, color, accent) {
    kit.at(new THREE.Matrix4().makeRotationZ(0.2), () => {
      kit.put([0, 0.55, 0], new THREE.CylinderGeometry(0.21, 0.24, 1.2, 16), color, true);
      kit.put([0, 0.86, 0], new THREE.CylinderGeometry(0.222, 0.224, 0.22, 16), accent, true);
      kit.put([0, 1.17, 0], new THREE.CylinderGeometry(0.245, 0.225, 0.12, 16), BLACK, true);
      kit.put([0, 1.235, 0], new THREE.CircleGeometry(0.19, 14).rotateX(-Math.PI / 2), 0x050505, true);
      kit.put([-0.27, 0.62, 0], new THREE.CylinderGeometry(0.03, 0.03, 1.15, 6), BRASS);
    });
  },
  /** A row of exhaust stacks with flaps, leaning back. */
  stacks(kit, color) {
    for (const [i, h] of [0.62, 0.74, 0.86].entries()) kit.at(new THREE.Matrix4().makeTranslation(0.24 - i * 0.24, 0, 0).multiply(new THREE.Matrix4().makeRotationZ(0.42)), () => {
      kit.put([0, h / 2, 0], new THREE.CylinderGeometry(0.075, 0.075, h, 10), i === 1 ? RUST : 0x6a6562, i === 1);
      kit.put([0, h * 0.45, 0], new THREE.CylinderGeometry(0.1, 0.1, h * 0.42, 10, 1, true), BARE);
      kit.put([-0.05, h + 0.06, 0], new THREE.CylinderGeometry(0.09, 0.09, 0.02, 10).rotateZ(0.8), DARK);
    });
    kit.put([0, 0.05, 0], rounded(0.72, 0.1, 0.22), color, true);
  },
  /** A lattice jib, folded back, with its hook swinging. */
  jib(kit, color) {
    const l = 2.6, w = 0.15, n = 7;
    kit.put([0, 0.14, 0], new THREE.CylinderGeometry(0.24, 0.28, 0.28, 14), DARK, true);
    kit.at(new THREE.Matrix4().makeTranslation(0, 0.34, 0).multiply(new THREE.Matrix4().makeRotationZ(-0.2)), () => {
      const at = (i, y, z) => { const t = i / n, k = 1 - 0.55 * t; return [-t * l, y * k, z * k]; };
      for (const y of BOTH) for (const z of BOTH) kit.rod(at(0, y * w, z * w), at(n, y * w, z * w), 0.026, color, true, 5);
      for (let i = 0; i < n; i++) for (const s of BOTH) {
        kit.rod(at(i, s * w, w), at(i + 1, -s * w, w), 0.014, color, true, 4);
        kit.rod(at(i, s * w, -w), at(i + 1, -s * w, -w), 0.014, color, true, 4);
        kit.rod(at(i, s * w, -w), at(i + 1, s * w, w), 0.014, color, true, 4);
      }
      kit.put([-l, 0, 0], new THREE.CylinderGeometry(0.12, 0.12, 0.07, 14).rotateX(Math.PI / 2), DARK);
      kit.rod([-l - 0.1, 0, 0], [-l - 0.02, -0.5, 0], 0.014, BLACK, true, 4);
      kit.put([-l - 0.02, -0.55, 0], rounded(0.12, 0.14, 0.1), 0xe0b020, true);
      kit.put([-l - 0.02, -0.7, 0], new THREE.TorusGeometry(0.08, 0.025, 6, 12, 4.4), STEEL);
      kit.rod([0.02, 0.5, 0], [-l * 0.85, 0.08, 0], 0.012, BLACK, true, 4);
      kit.rod([0, 0, 0], [0.02, 0.52, 0], 0.035, DARK);
    });
  },
  /** An airliner's tail fin, cut down, still in somebody's colours. */
  tailfin(kit, color, accent) {
    kit.add(outline([[0.75, 0], [-0.65, 0], [-1.05, 1.25], [-0.5, 1.25]], 0.09), WHITE, true);
    kit.add(outline([[0.42, 0.33], [-0.758, 0.33], [-0.92, 0.84], [-0.02, 0.84]], 0.1), color, true);
    kit.add(outline([[-0.04, 0.84], [-0.92, 0.84], [-0.955, 0.95], [-0.16, 0.95]], 0.1), accent, true);
    kit.add(outline([[-0.4, 0.06], [-0.7, 0.06], [-1.05, 1.18], [-0.86, 1.18]], 0.11), BARE);
    kit.put([-0.78, 1.28, 0], drumX(0.05, 0.6, 8), DARK);
    kit.put([0.05, 0.04, 0], rounded(1.4, 0.1, 0.2, 0.03), BARE);
  },
  /** Twin gun barrels that nobody admits still work. */
  barrels(kit, color) {
    kit.put([0, 0.12, 0], new THREE.CylinderGeometry(0.26, 0.3, 0.24, 8), color, true);
    kit.put([0.05, 0.32, 0], rounded(0.5, 0.26, 0.42, 0.04), color, true);
    for (const s of BOTH) {
      kit.put([0.72, 0.36, s * 0.11], drumX(0.05, 1.0, 10), 0x3a3b3c);
      kit.put([0.55, 0.36, s * 0.11], drumX(0.08, 0.45, 10), 0x4a4b4c);
      kit.put([1.26, 0.36, s * 0.11], drumX(0.075, 0.16, 10), 0x2a2b2c);
      kit.put([1.345, 0.36, s * 0.11], discX(0.04, 8), BLACK, true);
    }
    kit.put([-0.1, 0.38, 0.32], rounded(0.36, 0.26, 0.2), 0x6a6a40, true);
    kit.rod([-0.2, 0.46, 0], [-0.2, 0.62, 0], 0.02, STEEL);
    kit.put([-0.2, 0.66, 0], ringX(0.08, 0.014, 12, 4), STEEL);
  },
  ladder(kit, color) {
    for (const z of BOTH) kit.rod([-0.7, 0.07, z * 0.17], [0.7, 0.07, z * 0.17], 0.025, color, true, 5);
    for (let i = 0; i < 7; i++) kit.rod([-0.6 + i * 0.2, 0.07, -0.17], [-0.6 + i * 0.2, 0.07, 0.17], 0.018, color, true, 5);
    for (const x of [-0.5, 0.5]) kit.put([x, 0.02, 0], rounded(0.08, 0.1, 0.4), DARK);
  },
  /** An anchor, lying flat, flukes back. */
  anchor(kit) {
    kit.rod([0.6, 0.09, 0], [-0.5, 0.09, 0], 0.055, 0x4a4a4c, true);
    kit.rod([0.42, 0.09, -0.3], [0.42, 0.09, 0.3], 0.04, 0x4a4a4c, true);
    kit.put([0.7, 0.09, 0], new THREE.TorusGeometry(0.1, 0.03, 6, 14).rotateX(Math.PI / 2), 0x4a4a4c, true);
    kit.add(new THREE.TorusGeometry(0.44, 0.055, 6, 16, 2.4).rotateZ(Math.PI - 1.2).rotateX(Math.PI / 2).translate(-0.08, 0.09, 0), 0x4a4a4c, true);
    for (const s of BOTH) kit.put([-0.2, 0.09, s * 0.44], rounded(0.26, 0.06, 0.18).rotateY(s * 0.7), 0x4a4a4c, true);
    for (const x of [-0.25, 0.25]) kit.put([x, 0.06, 0], rounded(0.09, 0.16, 0.18), DARK);
  },
  /** A tyre, standing on its edge or (tilt 90) flat against something. */
  tyre(kit, color) {
    kit.put([0, 0.1, 0], new THREE.TorusGeometry(0.27, 0.11, 8, 18).rotateX(Math.PI / 2), RUBBER, true);
    kit.put([0, 0.1, 0], new THREE.CylinderGeometry(0.17, 0.17, 0.12, 14), color, true);
    kit.put([0, 0.18, 0], bolt(0.05), STEEL);
  },
  /** A bar of work lights. */
  lamps(kit) {
    kit.rod([0, 0.24, -0.62], [0, 0.24, 0.62], 0.03, STEEL);
    for (const s of BOTH) kit.rod([-0.05, 0, s * 0.45], [0, 0.24, s * 0.45], 0.025, STEEL);
    for (const z of [-0.48, -0.16, 0.16, 0.48]) {
      kit.put([0.03, 0.38, z], drumX(0.13, 0.16, 12), BLACK, true);
      kit.put([0.115, 0.38, z], discX(0.11, 12), LAMP, 'glow');
    }
  },
  /** Two whip aerials and a pennant. */
  aerials(kit, color) {
    for (const [z, h, back] of [[0, 1.7, 0.5], [0.14, 1.2, 0.3]]) {
      kit.put([0, 0.06, z], new THREE.CylinderGeometry(0.04, 0.05, 0.12, 8), DARK);
      kit.rod([0, 0.1, z], [-back * 0.35, h * 0.6, z], 0.012, BLACK, true, 4);
      kit.rod([-back * 0.35, h * 0.6, z], [-back, h, z], 0.009, BLACK, true, 4);
    }
    kit.add(outline([[-0.46, 1.62], [-1.0, 1.52], [-0.42, 1.42]], 0.015), color, true);
  },
  /** A roof rack with everything he owns on it. */
  luggage(kit, color) {
    for (const z of BOTH) { kit.rod([-0.55, 0.1, z * 0.42], [0.55, 0.1, z * 0.42], 0.02, STEEL); for (const x of [-0.5, 0.5]) kit.rod([x, 0, z * 0.42], [x, 0.18, z * 0.42], 0.02, STEEL); }
    for (const x of [-0.5, 0, 0.5]) kit.rod([x, 0.1, -0.42], [x, 0.1, 0.42], 0.018, STEEL);
    kit.put([0.22, 0.24, -0.12], rounded(0.52, 0.24, 0.5, 0.04), 0x6b4a2a, true);
    for (const x of [0.06, 0.38]) kit.put([x, 0.24, -0.12], rounded(0.05, 0.26, 0.52), 0x3a2414, true);
    kit.put([-0.28, 0.21, 0.0], rounded(0.36, 0.18, 0.62, 0.04), color, true);
    kit.put([0.2, 0.22, 0.3], drumX(0.11, 0.7, 12), 0x7a7a52, true);
    kit.put([-0.26, 0.36, 0.02], new THREE.CylinderGeometry(0.11, 0.09, 0.14, 12), BARE);
  },
  /** An undercarriage leg, still down. */
  leg(kit) {
    kit.rod([0, 0, 0], [0.05, 0.72, 0], 0.06, CHROME);
    kit.rod([-0.34, 0, 0], [0.04, 0.5, 0], 0.03, STEEL);
    kit.rod([0.05, 0.72, -0.16], [0.05, 0.72, 0.16], 0.035, STEEL);
    for (const s of BOTH) {
      kit.put([0.05, 0.72, s * 0.15], new THREE.CylinderGeometry(0.22, 0.22, 0.13, 14).rotateX(Math.PI / 2), RUBBER, true);
      kit.put([0.05, 0.72, s * 0.22], new THREE.CylinderGeometry(0.11, 0.11, 0.02, 10).rotateX(Math.PI / 2), WHITE, true);
    }
  },
  /** Oil drums end to end, as floats. */
  floats(kit, color) {
    for (const [i, c] of [color, 0x3d6f8e, RUST].entries()) {
      const x = 0.95 - i * 0.95;
      kit.put([x, 0.3, 0], drumX(0.29, 0.92, 18), c, true);
      for (const k of [-0.44, -0.15, 0.15, 0.44]) kit.put([x + k, 0.3, 0], ringX(0.29, 0.022, 18, 4), c, true);
    }
    for (const x of [-0.7, 0.7]) kit.put([x, 0.3, 0], ringX(0.32, 0.03, 16, 4), ROPE, true);
    kit.put([0, 0.62, 0], rounded(2.7, 0.07, 0.3), TIMBER, true);
  },
  /** Sandbags, two courses. */
  sandbags(kit) {
    for (const [y, n, off] of [[0.09, 4, 0], [0.25, 3, 0.02]]) for (let i = 0; i < n; i++) {
      kit.put([(i - (n - 1) / 2) * 0.36 + off, y, (i % 2) * 0.03], new THREE.SphereGeometry(0.2, 9, 6).scale(1.02, 0.5, 0.72), i % 2 ? 0xa08a5e : 0x8f7c54, true);
    }
  },
  /** A digger's bucket, teeth forward. */
  bucket(kit, color) {
    kit.add(outline([[-0.3, 0.5], [-0.42, 0.1], [-0.2, -0.22], [0.3, -0.34], [0.32, -0.28], [-0.14, -0.14], [-0.32, 0.12], [-0.22, 0.5]], 1.7), color, true);
    for (const s of BOTH) kit.put([0, 0, s * 0.84], outline([[-0.3, 0.5], [-0.42, 0.1], [-0.2, -0.22], [0.3, -0.34], [0.12, 0.2]], 0.05), color, true);
    for (let i = 0; i < 6; i++) kit.put([0.42, -0.31, -0.72 + i * 0.288], rounded(0.26, 0.07, 0.11), STEEL);
  },
  /** A plank with chains, a tarpaulin roll and a rope. */
  roll(kit, color) {
    kit.put([0, 0.15, 0], drumX(0.15, 1.3, 12), color, true);
    for (const x of [-0.42, 0, 0.42]) kit.put([x, 0.15, 0], ringX(0.155, 0.02, 14, 4), ROPE, true);
    kit.put([0.655, 0.15, 0], discX(0.1, 10), 0x3a3a2a, true);
  },
  /** Chicken on a perch. Every league has one. */
  hen(kit) {
    kit.put([0, 0.16, 0], new THREE.SphereGeometry(0.13, 10, 8).scale(1.25, 1, 0.9), 0xb0562a, true);
    kit.put([0.14, 0.3, 0], new THREE.SphereGeometry(0.07, 8, 6), 0xb0562a, true);
    kit.put([0.225, 0.29, 0], new THREE.ConeGeometry(0.025, 0.07, 5).rotateZ(-Math.PI / 2), 0xe8a020, true);
    kit.put([0.15, 0.38, 0], rounded(0.09, 0.05, 0.02), 0xd2281e, true);
    kit.add(outline([[-0.1, 0.16], [-0.3, 0.34], [-0.2, 0.38], [-0.04, 0.24]], 0.05), 0x5a2a16, true);
  },
  /** A horn speaker. */
  horn(kit, color) {
    kit.rod([0, 0, 0], [0, 0.2, 0], 0.025, STEEL);
    kit.put([0, 0.26, 0], lathe([[0.04, -0.2], [0.05, 0], [0.1, 0.16], [0.21, 0.26]], 14), color, true);
    kit.put([0.05, 0.26, 0], discX(0.055, 10), BLACK, true);
  },
  /** A fender of plate with teeth painted on it. */
  teeth(kit, color) {
    kit.add(outline([[0.45, 0], [-0.6, 0], [-0.6, 0.36], [0.2, 0.42], [0.55, 0.2]], 0.07), color, true);
    for (const s of BOTH) for (let i = 0; i < 5; i++) kit.add(new THREE.BufferGeometry().setFromPoints([[0.42 - i * 0.16, 0.24], [0.28 - i * 0.16, 0.25], [0.35 - i * 0.16, 0.08]].map(([x, y]) => new THREE.Vector3(x, y, s * 0.042))).setIndex([0, 1, 2]).setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, s, 0, 0, s, 0, 0, s], 3)), WHITE, true);
  },
};

const BITS = { ...HEAVY, ...LIGHT };

/** Room to leave at each end of the clear stretch for half of whatever stands there. */
const HALF = 0.4;

export function placeBits(kit, bits, { base, accent }, clear = [0, 0]) {
  for (const [name, where, { size = 1, turn = 0, tilt = 0, lean = 0, color = base, both = false } = {}] of bits) {
    const own = (flip) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(degToRad(lean * flip), degToRad(turn * flip), degToRad(tilt), 'YXZ')).scale(new THREE.Vector3(size, size, size));
    const draw = (flip) => () => kit.at(own(flip), () => BITS[name](kit, color, accent));
    if (!Array.isArray(where)) {
      const room = Math.max(0, clear[1] - clear[0] - 2 * HALF);
      kit.standing(where.round, (clear[0] + clear[1] - room) / 2 + where.along * room, draw(kit.side));
    } else if (where.length === 2) kit.standing(where[1], where[0], draw(kit.side));
    else for (const s of both ? BOTH : [1]) kit.at(new THREE.Matrix4().makeTranslation(where[0], where[1], where[2] * s), draw(s));
  }
}
