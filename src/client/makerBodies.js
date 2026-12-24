/**
 * Cockpit bodies, one per maker, so that a pod's outline says who built it. Looks only:
 * which cockpit gets which is in makerLooks.js, and the driver's view from the inside (cockpitView.js) doesn't use them.
 *
 *   vellani    a polished teardrop under one long sweep of glass
 *   deepcut    a digger's cab: flat glass, grab handles, a beacon, a counterweight
 *   garrison   an armoured gun turret with slits to look through
 *   backyard   a tractor seat under a home-made roll cage
 *   lab        a glass bubble in a bare frame
 *   coach      a 1930s racing car with a little windscreen
 *
 * Cockpit space: +X forward, +Y up, +Z right, about 3.5 long and 2 wide.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sponsorDef, BRANDS } from '../shared/brands.js';
import { drawSticker, drawBadge } from './adverts.js';
import { KIT_BODIES, KIT_FITTINGS } from './kitBodies.js';
import { placeBits } from './kitBits.js';
import { Kit, STEEL, DARK, BLACK, CHROME, BRASS, COPPER, LAMP, rounded, bolt, ringX, discX, drumX, lathe, loft } from './podKit.js';

const LEATHER = 0x6b3a1e;
const BOTH = [-1, 1];

/** Someone in the seat, from the waist up. at: the seat. */
export function pilot(kit, [x, y, z], { suit, helmet, visor = 0x14232c, scarf = null, goggles = false }) {
  kit.put([x, y + 0.3, z], new THREE.CapsuleGeometry(0.2, 0.3, 4, 12).scale(0.85, 1, 1.15), suit, true);
  for (const s of BOTH) {
    kit.rod([x + 0.02, y + 0.46, z + s * 0.24], [x + 0.2, y + 0.2, z + s * 0.32], 0.075, suit, true);
    kit.rod([x + 0.2, y + 0.2, z + s * 0.32], [x + 0.5, y + 0.26, z + s * 0.2], 0.06, suit, true);
    kit.put([x + 0.52, y + 0.27, z + s * 0.19], new THREE.SphereGeometry(0.075, 8, 6), 0x3a2417, true);
  }
  // A face, a helmet round the back and top of it, and a visor or a pair of goggles.
  const head = [x + 0.04, y + 0.78, z];
  kit.put([head[0] + 0.02, head[1] - 0.02, z], new THREE.SphereGeometry(0.155, 16, 12), 0xa8744e, true);
  kit.put(head, new THREE.SphereGeometry(0.2, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.62).rotateZ(0.5), helmet, true);
  if (goggles) for (const s of BOTH) {
    kit.put([head[0] + 0.15, head[1] + 0.01, z + s * 0.068], ringX(0.052, 0.018, 14, 6), BRASS);
    kit.put([head[0] + 0.16, head[1] + 0.01, z + s * 0.068], discX(0.05, 14), 0x1a2a30);
  } else kit.put([head[0] + 0.005, head[1] + 0.0, z], new THREE.SphereGeometry(0.205, 22, 8, Math.PI * 0.62, Math.PI * 0.76, Math.PI * 0.36, Math.PI * 0.22), visor);
  if (scarf) for (const [i, k] of [[0, 0], [1, 0.09]]) kit.put([x - 0.32, y + 0.58 + k, z + 0.06 - i * 0.1], rounded(0.55, 0.03, 0.12).rotateZ(-0.18 - i * 0.15), scarf, true);
  if (scarf) kit.put([x, y + 0.58, z], new THREE.TorusGeometry(0.12, 0.05, 6, 14).rotateX(Math.PI / 2), scarf, true);
}

/** Fills in between a loft's sections, so that a hull is one sweep and not a row of cones. */
function sweep(sections, steps = 5) {
  const curve = (k) => sections.map((s) => s[k] ?? (k === 3 ? 2 : 0));
  const cols = [0, 1, 2, 3, 4].map(curve), out = [];
  for (let i = 0; i + 1 < sections.length; i++) for (let j = 0; j < steps; j++) {
    const t = j / steps;
    out.push(cols.map((v, k) => {
      const [a, b, c, d] = [v[Math.max(0, i - 1)], v[i], v[i + 1], v[Math.min(v.length - 1, i + 2)]];
      const y = b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
      return k === 1 || k === 2 ? Math.max(0.005, y) : y;
    }));
  }
  out.push(cols.map((v) => v[v.length - 1]));
  return out;
}

const BODIES = {
  ...KIT_BODIES,
  vellani(kit, { base, accent }) {
    kit.add(loft(sweep([[-2.5, 0.02, 0.02, 2, 0.12], [-2.1, 0.17, 0.2, 2, 0.12], [-1.3, 0.38, 0.58, 2.2, 0.06], [-0.3, 0.52, 0.86, 2.4, 0], [0.5, 0.5, 0.84, 2.5, -0.02], [1.3, 0.36, 0.62, 2.4, -0.06], [1.9, 0.2, 0.34, 2.2, -0.1], [2.2, 0.08, 0.12, 2, -0.12], [2.28, 0.01, 0.01, 2, -0.12]]), 48), base, true);
    // The glass runs from the nose to the tail in one curve.
    kit.add(loft(sweep([[-1.75, 0.02, 0.02, 2, 0.32], [-1.2, 0.24, 0.24, 2, 0.32], [-0.5, 0.42, 0.42, 2, 0.32], [0.15, 0.45, 0.46, 2, 0.32], [0.8, 0.3, 0.38, 2, 0.3], [1.35, 0.06, 0.16, 2, 0.24], [1.5, 0.01, 0.01, 2, 0.2]]), 32), 0x101c26);
    kit.add(loft([[-1.8, 0.05, 0.05, 2, 0.33], [-1.2, 0.262, 0.262, 2, 0.32], [-1.12, 0.285, 0.282, 2, 0.32], [-1.04, 0.31, 0.3, 2, 0.32]], 32), CHROME);
    // One bright line down each side, a blade of a fin, a slot of a mouth each side, small wings.
    for (const s of BOTH) {
      kit.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[1.7, -0.06, 0.45], [0.9, 0.02, 0.77], [-0.2, 0.05, 0.875], [-1.2, 0.09, 0.63], [-2.1, 0.13, 0.2]].map(([x, y, z]) => new THREE.Vector3(x, y, s * z))), 30, 0.018, 6), CHROME);
      kit.put([0.55, -0.12, s * 0.83], new THREE.SphereGeometry(0.2, 18, 10).scale(1.9, 0.45, 0.35), BLACK, true);
      const wing = new THREE.ExtrudeGeometry(new THREE.Shape([[0.5, 0], [-0.55, 0], [-0.95, 0.75], [-0.6, 0.75]].map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.03, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1 });
      kit.add(wing.rotateX(s * (Math.PI / 2 + 0.12)).translate(-1.0, -0.02, s * 0.58), accent, true);
    }
    const fin = new THREE.ExtrudeGeometry(new THREE.Shape([[0.7, 0], [-0.75, 0], [-1.05, 0.8], [-0.72, 0.82], [-0.1, 0.25]].map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.04, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1 });
    kit.add(fin.translate(-1.45, 0.32, -0.02), base, true);
  },

  deepcut(kit, { base }) {
    const yellow = base, black = 0x1b1916;
    // Chassis: a slab with a stepped front, a toe board, and a counterweight behind.
    kit.put([0.1, -0.42, 0], rounded(3.0, 0.5, 1.9, 0.05), 0x2b2926, true);
    kit.put([0.35, -0.12, 0], rounded(2.2, 0.2, 2.1, 0.04), yellow, true);
    kit.put([-1.35, 0.1, 0], rounded(0.95, 1.05, 2.1, 0.14), yellow, true);
    for (let i = 0; i < 6; i++) kit.put([-1.83, 0.05, -0.8 + i * 0.32], rounded(0.03, 0.95, 0.13).rotateX(0.55), black, true);
    kit.put([-1.35, 0.66, 0.55], rounded(0.7, 0.12, 0.7), black, true);
    for (let i = 0; i < 6; i++) kit.put([-1.6 + i * 0.1, 0.74, 0.55], rounded(0.04, 0.06, 0.62), 0x35322f, true);
    kit.rod([-1.55, 0.6, -0.72], [-1.55, 1.75, -0.72], 0.085, STEEL, false, 12);
    kit.rod([-1.55, 1.75, -0.72], [-1.72, 1.9, -0.72], 0.085, STEEL, false, 12);
    // The cab: stout corner posts, flat glass, a roof with an overhang.
    const x0 = -0.8, x1 = 1.0, z = 0.82, y0 = -0.02, y1 = 1.62;
    for (const s of BOTH) {
      kit.rod([x0, y0, s * z], [x0, y1, s * z], 0.085, yellow, true, 4);
      kit.rod([x1 + 0.28, y0, s * z], [x1, y1, s * z], 0.085, yellow, true, 4);
      kit.rod([x0 + 0.72, y0, s * z], [x0 + 0.72, y1, s * z], 0.05, yellow, true, 4);
      kit.put([0.1, 0.32, s * z], rounded(2.0, 0.09, 0.1), yellow, true);
      kit.put([0.22, 0.14, s * z], rounded(2.1, 0.36, 0.05), yellow, true);
      kit.put([0.1, 0.98, s * z], new THREE.PlaneGeometry(1.95, 1.26), 0x9fc3c8, 'glass');
      // Grab handles, a step, a mirror, lamps on the roof.
      kit.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[x0 + 0.86, 0.5], [x0 + 0.86, 0.52], [x0 + 0.86, 1.1], [x0 + 0.86, 1.12]].map(([x, y], i) => new THREE.Vector3(x, y, s * (z + (i % 3 ? 0.14 : 0.03))))), 12, 0.022, 6), black, true);
      kit.put([0.2, -0.62, s * 1.08], rounded(0.8, 0.05, 0.24), STEEL);
      for (const x of [-0.16, 0.56]) kit.rod([x, -0.62, s * 1.1], [x, -0.2, s * 1.03], 0.025, STEEL);
      kit.rod([x1 + 0.1, 1.2, s * z], [x1 + 0.35, 1.2, s * (z + 0.3)], 0.018, black, true);
      kit.put([x1 + 0.35, 1.2, s * (z + 0.32)], rounded(0.05, 0.36, 0.2), black, true);
      for (const x of [x1 + 0.12]) for (const dz of [0.32, 0.68]) {
        kit.put([x, y1 + 0.2, s * dz], rounded(0.12, 0.2, 0.26), black, true);
        kit.put([x + 0.065, y1 + 0.2, s * dz], rounded(0.02, 0.14, 0.2), LAMP, 'glow');
      }
    }
    kit.put([(x0 + x1) / 2 + 0.03, y1 + 0.05, 0], rounded(2.15, 0.14, 1.92, 0.04), yellow, true);
    kit.put([(x0 + x1) / 2 - 0.1, y1 + 0.14, 0], rounded(1.1, 0.08, 1.2), 0x2b2926, true);
    kit.put([x1 + 0.14, 0.86, 0], new THREE.PlaneGeometry(1.5, 1.62).rotateY(Math.PI / 2).rotateZ(0.17), 0x9fc3c8, 'glass');
    kit.put([x0 - 0.02, 1.0, 0], new THREE.PlaneGeometry(1.5, 1.2).rotateY(Math.PI / 2), 0x9fc3c8, 'glass');
    kit.rod([x1 + 0.3, 0.12, 0.2], [x1 + 0.17, 0.95, 0.42], 0.016, black, true);          // the wiper
    kit.put([-0.35, y1 + 0.24, -0.5], new THREE.CylinderGeometry(0.12, 0.14, 0.08, 14), black, true);
    kit.put([-0.35, y1 + 0.37, -0.5], new THREE.CylinderGeometry(0.09, 0.11, 0.2, 14), 0xff8a14, 'glow');
    // Bumper with stripes, tow eyes, and the seat and levers inside.
    kit.put([1.62, -0.42, 0], rounded(0.12, 0.44, 2.15, 0.03), yellow, true);
    for (let i = 0; i < 6; i++) kit.put([1.685, -0.42, -0.86 + i * 0.35], rounded(0.012, 0.5, 0.13).rotateX(0.55), black, true);
    kit.put([-0.3, 0.12, 0], rounded(0.5, 0.2, 0.55), black, true);
    kit.put([-0.55, 0.5, 0], rounded(0.14, 0.75, 0.52, 0.06), black, true);
    for (const s of BOTH) { kit.rod([0.25, -0.02, s * 0.25], [0.34, 0.5, s * 0.22], 0.018, STEEL); kit.put([0.34, 0.52, s * 0.22], new THREE.SphereGeometry(0.05, 8, 6), 0xc0281e, true); }
    pilot(kit, [-0.28, 0.18, 0], { suit: 0xd8641c, helmet: 0xf2efe6 });
  },

  garrison(kit, { base }) {
    const drab = new THREE.Color(base), dark = drab.clone().multiplyScalar(0.55);
    const prism = (points, width, color, z = 0) => {
      const g = new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), { depth: width, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 });
      return kit.add(g.translate(0, 0, -width / 2 + z), color, true);
    };
    // Hull: a boat-shaped wedge of plate, with skirts.
    prism([[1.75, -0.1], [1.35, 0.32], [-1.5, 0.36], [-1.75, 0.1], [-1.45, -0.55], [1.05, -0.62]], 1.7, drab);
    for (const s of BOTH) {
      for (const x of [-1.0, -0.2, 0.6]) {
        kit.put([x, -0.12, s * 0.98], rounded(0.76, 0.6, 0.09, 0.02), dark, true);
        for (const [i, k] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) kit.put([x + i * 0.3, -0.12 + k * 0.22, s * 1.03], bolt(0.03).rotateX(s * Math.PI / 2), STEEL);
      }
      kit.put([1.55, -0.25, s * 0.55], new THREE.TorusGeometry(0.12, 0.035, 6, 14).rotateX(0.3), STEEL);
      // A fuel can and a spare plate strapped on behind.
      kit.put([-1.66, 0.12, s * 0.5], rounded(0.22, 0.56, 0.42, 0.05), s > 0 ? 0x4a4d34 : dark, true);
      kit.put([-1.79, 0.12, s * 0.5], rounded(0.03, 0.05, 0.5), STEEL);
    }
    // Turret: eight flat sides leaning in, with a slit in each of the front ones.
    const turret = new THREE.CylinderGeometry(0.72, 0.98, 0.68, 8, 1).rotateY(Math.PI / 8).toNonIndexed();
    turret.computeVertexNormals();
    kit.put([-0.15, 0.72, 0], turret.scale(1.12, 1, 1), drab, true);
    kit.put([-0.15, 1.08, 0], new THREE.CylinderGeometry(0.66, 0.74, 0.06, 8).rotateY(Math.PI / 8).scale(1.12, 1, 1), dark, true);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, wide = i === 0 ? 0.52 : 0.36;
      if (i === 4) continue;
      const lean = (g) => g.rotateZ(0.36).translate(0.835, 0, 0).rotateY(-a).scale(1.12, 1, 1);
      kit.put([-0.15, 0.86, 0], lean(rounded(0.09, 0.2, wide + 0.12, 0.02)), dark, true);
      kit.put([-0.15, 0.86, 0], lean(rounded(0.12, 0.07, wide, 0.01)), 0x0c1418);
    }
    // Hatch thrown back, periscope, aerial, smoke launchers, and the stump where the gun was.
    kit.put([-0.25, 1.13, 0.05], new THREE.CylinderGeometry(0.33, 0.33, 0.05, 18), BLACK, true);
    kit.put([-0.25, 1.13, 0.05], new THREE.TorusGeometry(0.34, 0.035, 6, 20).rotateX(Math.PI / 2), STEEL);
    kit.put([-0.66, 1.38, 0.05], new THREE.CylinderGeometry(0.33, 0.33, 0.06, 18).rotateZ(1.25), drab, true);
    kit.put([0.32, 1.2, -0.32], rounded(0.18, 0.22, 0.2, 0.03), dark, true);
    kit.put([0.42, 1.24, -0.32], rounded(0.02, 0.09, 0.14), 0x0c1418);
    kit.rod([-0.7, 1.05, -0.45], [-0.95, 2.5, -0.5], 0.012, BLACK, true);
    for (const s of BOTH) for (const i of [0, 1, 2]) kit.put([0.3 - i * 0.15, 0.62, s * (0.92 + i * 0.03)], new THREE.CylinderGeometry(0.06, 0.06, 0.26, 10).rotateZ(-0.7).rotateY(-s * 0.5), dark, true);
    kit.put([0.82, 0.58, 0.0], rounded(0.3, 0.26, 0.42, 0.05), dark, true);
    kit.put([1.05, 0.6, 0.0], drumX(0.085, 0.34, 14), STEEL);
    kit.put([1.23, 0.6, 0.0], discX(0.06, 12), BLACK, true);
  },

  backyard(kit) {
    const red = 0x9a3320, green = 0x4d6b38, rust = 0x8a4b2a, cream = 0xc9b994;
    // A tractor's spine: gearbox, narrow bonnet, footplate, one mudguard from each of two tractors.
    kit.put([-0.4, -0.25, 0], rounded(1.7, 0.5, 0.6, 0.1), 0x4a4038, true);
    kit.add(loft([[0.35, 0.36, 0.34, 3.4, 0.12], [0.45, 0.38, 0.36, 3.4, 0.12], [1.4, 0.34, 0.32, 3.4, 0.08], [1.5, 0.3, 0.28, 3.4, 0.08], [1.5, 0.01, 0.01, 2, 0.08]], 28), green, true);
    for (let i = 0; i < 6; i++) for (const s of BOTH) kit.put([0.65 + i * 0.1, 0.12, s * 0.35], rounded(0.03, 0.3, 0.03).rotateZ(0.2), BLACK, true);
    for (let i = 0; i < 5; i++) kit.put([1.52, 0.08, -0.18 + i * 0.09], rounded(0.03, 0.44, 0.03), cream, true);
    kit.put([-0.1, -0.46, 0], rounded(1.9, 0.05, 1.7), rust, true);
    for (let i = 0; i < 6; i++) kit.put([-0.8 + i * 0.28, -0.425, 0], rounded(0.04, 0.02, 1.6), 0x6b3a20, true);
    for (const s of BOTH) {
      const guard = new THREE.CylinderGeometry(0.72, 0.72, 0.42, 18, 1, true, Math.PI - 1.35, 2.5).rotateX(Math.PI / 2);
      kit.put([-1.0, -0.42, s * 0.78], guard, s > 0 ? red : cream, true);
    }
    // Pan seat on a spring, wheel, and the driver.
    kit.put([-0.72, 0.2, 0], new THREE.SphereGeometry(0.3, 16, 8, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45).scale(1, 0.55, 1.1), 0xb23a22, true);
    kit.rod([-0.72, -0.05, 0], [-0.95, -0.3, 0], 0.03, STEEL);
    kit.rod([0.3, 0.2, 0], [-0.18, 0.5, 0], 0.03, DARK);
    kit.put([-0.2, 0.51, 0], new THREE.TorusGeometry(0.24, 0.022, 7, 22).rotateY(Math.PI / 2).rotateZ(-0.6), BLACK, true);
    pilot(kit, [-0.7, 0.12, 0], { suit: 0x3f5a7a, helmet: 0x8a5a34, goggles: true, scarf: 0xc83a2a });
    // Cage: bent pipe, not quite straight, each length from somewhere else.
    const tube = (points, color, painted = true, r = 0.045) => kit.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, 'centripetal'), points.length * 5, r, 7), color, painted);
    tube([[-1.2, -0.45, -0.82], [-1.2, 1.1, -0.8], [-1.16, 1.34, -0.55], [-1.18, 1.36, 0.52], [-1.2, 1.12, 0.8], [-1.2, -0.45, 0.82]], rust);
    tube([[0.42, -0.45, -0.84], [0.16, 1.0, -0.78], [0.1, 1.28, -0.55], [0.12, 1.31, 0.55], [0.18, 1.02, 0.78], [0.42, -0.45, 0.84]], 0xd98a1f);
    for (const [z, color, painted] of /** @type {[number, number, boolean][]} */ ([[-0.55, 0x3a6ea5, true], [0.55, STEEL, false]])) tube([[-1.17, 1.36, z], [-0.5, 1.4, z], [0.11, 1.3, z]], color, painted, 0.04);
    tube([[-1.17, 1.36, -0.55], [0.11, 1.3, 0.55]], rust, true, 0.03);
    for (const s of BOTH) tube([[-1.2, 0.35, s * 0.82], [0.27, 0.42, s * 0.82]], s > 0 ? cream : 0x4a4038, true, 0.035);
    for (const [x, y, z] of [[-1.17, 1.36, -0.55], [-1.17, 1.36, 0.55], [0.11, 1.3, -0.55], [0.11, 1.3, 0.55]]) kit.put([x, y, z], new THREE.SphereGeometry(0.07, 8, 6), 0x5a4636, true);
    // Lamp on the cage, toolbox, a crate, a spare tyre, the number on a plank.
    kit.put([0.22, 1.42, 0.2], new THREE.SphereGeometry(0.15, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateZ(Math.PI / 2), 0xb9ad92);
    kit.put([0.225, 1.42, 0.2], discX(0.135, 14), LAMP, 'glow');
    kit.put([0.1, -0.28, 0.66], rounded(0.6, 0.3, 0.28), red, true);
    kit.put([0.1, -0.11, 0.66], rounded(0.2, 0.05, 0.04), STEEL);
    kit.put([-1.45, 0.1, 0], new THREE.TorusGeometry(0.34, 0.13, 10, 24).rotateY(Math.PI / 2), 0x1b1a1a, true);
    kit.put([-1.45, 0.1, 0], discX(0.22, 16), 0xb9ad92);
    for (const s of BOTH) {
      kit.put([-0.45, 0.58, s * 0.9], rounded(0.78, 0.44, 0.04).rotateZ(s * 0.05), 0xa8875a, true);
    }
  },

  lab(kit) {
    const ti = 0xa7a49c, carbon = 0x1d1f22, cyan = 0x59f0ff, y = 0.42, r = 0.86;
    // The bubble, its seam ring, and the driver sitting in it.
    kit.put([0.25, y, 0], new THREE.SphereGeometry(r, 36, 24), 0xa8dfe6, 'glass');
    kit.put([0.25, y, 0], ringX(r, 0.04, 44, 7), ti);
    kit.put([0.25, y, 0], new THREE.TorusGeometry(r, 0.025, 6, 44).rotateX(Math.PI / 2), ti);
    kit.put([0.05, -0.02, 0], rounded(0.55, 0.12, 0.5, 0.05), carbon, true);
    kit.put([-0.22, 0.36, 0], rounded(0.1, 0.7, 0.46, 0.05).rotateZ(0.15), carbon, true);
    pilot(kit, [0.05, 0.04, 0], { suit: 0xeceae2, helmet: 0xf6f5f0, visor: 0xd8a02c });
    kit.put([0.72, 0.3, 0], rounded(0.05, 0.22, 0.6, 0.02).rotateZ(-0.4), 0x0e3a44, 'glow');
    // The frame: four long tubes and the zigzags between them, out to a tail.
    const F = [1.55, 0.95, 0.25, -0.5, -1.25, -2.0], half = [0.3, 0.62, 0.86, 0.74, 0.55, 0.28], low = [-0.35, -0.45, -0.5, -0.45, -0.38, -0.25], high = [-0.12, -0.05, -0.12, 0.3, 0.34, 0.12];
    const corner = (i, s, up) => [F[i], up ? high[i] : low[i], s * half[i]];
    for (let i = 0; i < F.length; i++) {
      for (const s of BOTH) kit.rod(corner(i, s, 0), corner(i, s, 1), 0.026, ti, false, 6);
      for (const up of [0, 1]) if (!(up && i === 2)) kit.rod(corner(i, -1, up), corner(i, 1, up), 0.022, ti, false, 6);
      if (i + 1 < F.length) for (const s of BOTH) {
        for (const up of [0, 1]) kit.rod(corner(i, s, up), corner(i + 1, s, up), 0.034, ti, false, 7);
        kit.rod(corner(i, s, i % 2), corner(i + 1, s, (i + 1) % 2), 0.02, ti, false, 6);
        kit.rod(corner(i, s * (i % 2 ? 1 : -1), 0), corner(i + 1, s * (i % 2 ? -1 : 1), 0), 0.014, ti, false, 6);
      }
    }
    // In the frame: a foil tank, a stack of modules with lights, a glowing core nobody will explain, and wire.
    const foil = new THREE.IcosahedronGeometry(0.33, 1);
    foil.computeVertexNormals();
    kit.put([-0.78, 0.0, 0.18], foil, 0xd8a02c);
    for (const [i, x] of [-1.35, -1.6].entries()) {
      kit.put([x, 0.02, -0.05], rounded(0.2, 0.42, 0.6 - i * 0.12, 0.02), i ? ti : carbon, true);
      for (let k = 0; k < 4; k++) kit.put([x, 0.245, -0.2 + k * 0.1], rounded(0.05, 0.02, 0.04), [cyan, 0x59ff8a, 0xff7a1c, cyan][k], 'glow');
    }
    kit.put([-0.78, 0.02, -0.32], new THREE.CylinderGeometry(0.13, 0.13, 0.5, 18), cyan, 'glow');
    for (const dy of [-0.26, 0.28]) kit.put([-0.78, dy + 0.01, -0.32], new THREE.CylinderGeometry(0.18, 0.18, 0.07, 18), carbon, true);
    for (const [i, color] of [0xd2301e, 0xf0c020, 0x2f8fd8, 0x46b04a, 0xf2efe6].entries()) {
      const o = i * 0.045;
      kit.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[1.2, -0.38 + o * 0.5, 0.5 - o], [0.4, -0.52 + o * 0.4, 0.55 - o], [-0.5, -0.36 + o, 0.5 - o * 0.6], [-1.0, 0.25 + o, 0.2 - o], [-1.35, 0.1, 0.25 - o]].map(([x, h, z]) => new THREE.Vector3(x, h, z))), 26, 0.017, 5), color, true);
    }
    // A tail of two plain panels with test targets, a long striped probe.
    for (const s of BOTH) {
      kit.add(rounded(0.75, 0.9, 0.03, 0.01).translate(-1.95, 0.62, 0).rotateX(s * 0.5), 0xeceae2, true);
      for (let i = 0; i < 4; i++) kit.add(new THREE.CircleGeometry(0.2, 7, i * Math.PI / 2, Math.PI / 2).translate(-1.95, 0.78, 0.021).rotateX(s * 0.5), i % 2 ? 0x15130f : 0xf0c020, true);
      for (let i = 0; i < 4; i++) kit.add(new THREE.CircleGeometry(0.2, 7, i * Math.PI / 2, Math.PI / 2).translate(-1.95, 0.78, -0.021).rotateX(s * 0.5), i % 2 ? 0x15130f : 0xf0c020, true);
    }
    for (let i = 0; i < 8; i++) kit.put([1.65 + i * 0.17, -0.24, 0], drumX(0.028, 0.17, 8), i % 2 ? 0xf2efe6 : 0xd2301e, true);
  },

  coach(kit, { base }) {
    const alloy = 0xd4d7da, green = 0x1f4a36;
    // Long bonnet, open cockpit, a tail that runs away to a point.
    kit.add(loft([[-2.6, 0.02, 0.02, 2, 0.08], [-2.0, 0.22, 0.2, 2, 0.08], [-1.2, 0.42, 0.46, 2.2, 0.06], [-0.4, 0.5, 0.62, 2.6, 0.04], [0.3, 0.48, 0.6, 2.7, 0.04], [1.2, 0.43, 0.5, 2.7, 0.02], [1.75, 0.39, 0.4, 2.6, 0.02], [1.85, 0.34, 0.35, 2.6, 0.02], [1.85, 0.31, 0.32, 2.6, 0.02], [1.74, 0.3, 0.31, 2.6, 0.02]], 48), alloy);
    kit.add(loft([[1.76, 0.31, 0.32, 2.6, 0.02], [1.76, 0.01, 0.01, 2, 0.02]], 32), BLACK, true);
    for (let i = -4; i <= 4; i++) kit.put([1.82, 0.02, i * 0.066], rounded(0.05, 0.58 * Math.sqrt(1 - (i / 5.2) ** 2), 0.016, 0.005), BRASS);
    kit.add(loft([[1.83, 0.355, 0.365, 2.6, 0.02], [1.88, 0.35, 0.36, 2.6, 0.02], [1.87, 0.32, 0.33, 2.6, 0.02]], 40), BRASS);
    // Racing green down the middle, a riveted fin over the tail, rivets along the seams.
    kit.add(loft([[-0.95, 0.475, 0.2, 2.2, 0.06], [-0.4, 0.51, 0.2, 2.2, 0.045]], 24), green, true);
    kit.add(loft([[0.52, 0.485, 0.2, 2.3, 0.045], [1.2, 0.442, 0.19, 2.3, 0.022], [1.72, 0.404, 0.16, 2.3, 0.02]], 24), green, true);
    const fin = new THREE.ExtrudeGeometry(new THREE.Shape([[0.75, 0], [0.55, 0.28], [0.1, 0.42], [-0.7, 0.35], [-1.35, 0.02], [-1.35, -0.1], [0.75, -0.1]].map(([x, h]) => new THREE.Vector2(x, h))), { depth: 0.035, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 });
    kit.add(fin.translate(-1.35, 0.4, -0.017), alloy);
    for (const s of BOTH) {
      for (let i = 0; i < 16; i++) kit.put([-0.72 - i * 0.12, 0.47 - i * 0.004, s * 0.045], new THREE.SphereGeometry(0.018, 5, 4), BRASS);
      for (let i = 0; i < 26; i++) { const x = 1.6 - i * 0.12; kit.put([x, 0.06, s * (0.622 - Math.max(0, x - 0.3) * 0.13 - Math.max(0, -0.4 - x) * 0.23)], new THREE.SphereGeometry(0.014, 5, 4), alloy); }
      // Louvres on the bonnet, two straps, copper pipes sweeping out and back, a lamp like a bullet.
      for (let i = 0; i < 9; i++) kit.put([0.62 + i * 0.1, 0.24, s * (0.56 - i * 0.011)], rounded(0.035, 0.22, 0.05, 0.01).rotateY(s * 0.5), alloy);
      for (const k of [0, 1, 2, 3]) kit.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[1.35 - k * 0.24, -0.04, 0.46], [1.25 - k * 0.24, -0.1, 0.66], [0.9 - k * 0.24, -0.2, 0.72], [0.2, -0.24, 0.76]].map(([x, h, z]) => new THREE.Vector3(x, h, s * z))), 16, 0.04, 8), COPPER);
      kit.rod([0.35, -0.24, s * 0.76], [-1.7, -0.2, s * 0.62], 0.07, BRASS, false, 12);
      kit.rod([-1.6, -0.2, s * 0.625], [-1.95, -0.2, s * 0.6], 0.09, CHROME, false, 12);
      kit.add(lathe([[0, -0.34], [0.07, -0.22], [0.13, 0], [0.14, 0.08], [0.12, 0.1]], 18).translate(1.5, 0.36, s * 0.56), alloy);
      kit.put([1.59, 0.36, s * 0.56], discX(0.115, 16), LAMP, 'glow');
      kit.rod([1.45, 0.25, s * 0.56], [1.4, 0.05, s * 0.44], 0.02, BRASS);
    }
    for (const x of [0.58, 1.55]) kit.add(loft([[x - 0.04, x < 1 ? 0.49 : 0.425, x < 1 ? 0.6 : 0.46, 2.7, 0.035], [x + 0.04, x < 1 ? 0.488 : 0.42, x < 1 ? 0.595 : 0.45, 2.7, 0.035]], 40), LEATHER, true);
    // The hole you sit in: black inside, leather round the edge, a little split windscreen, a headrest.
    kit.put([-0.12, 0.535, 0], new THREE.CircleGeometry(0.33, 26).rotateX(-Math.PI / 2).scale(1.35, 1, 1), 0x120c08, true);
    kit.put([-0.12, 0.535, 0], new THREE.TorusGeometry(0.33, 0.045, 8, 30).rotateX(Math.PI / 2).scale(1.35, 1, 1), LEATHER, true);
    kit.put([-0.72, 0.6, 0], new THREE.SphereGeometry(0.2, 16, 10).scale(1.7, 0.9, 0.8), alloy);
    kit.put([-0.5, 0.66, 0], new THREE.SphereGeometry(0.13, 12, 8).scale(0.5, 0.9, 1), LEATHER, true);
    for (const s of BOTH) {
      const pane = rounded(0.012, 0.26, 0.28, 0.004).translate(0, 0.13, 0).rotateZ(0.5).translate(0, 0, s * 0.14).rotateY(s * 0.45).translate(0.44, 0.52, 0);
      kit.add(pane, 0xbfe0e0, 'glass');
      kit.rod([0.44, 0.52, 0], [0.32, 0.76, 0], 0.012, BRASS);
      kit.rod([0.32, 0.76, 0], [0.18, 0.76, s * 0.27], 0.012, BRASS);
      kit.rod([0.18, 0.76, s * 0.27], [0.3, 0.52, s * 0.27], 0.012, BRASS);
    }
    kit.put([0.2, 0.62, 0], new THREE.TorusGeometry(0.17, 0.018, 7, 22).rotateY(Math.PI / 2).rotateZ(-0.4), 0x6b3a1e, true);
    pilot(kit, [-0.22, 0.12, 0], { suit: 0x4a3222, helmet: 0x5a3820, goggles: true, scarf: 0xf4efe0 });
  },
};

/**
 * What a body needs to know to carry the rest of the pod. half: its half width, for what is bolted to its sides.
 * plates: the height of side armour. tow: the height the tethers pull from, if not the usual.
 * number: [x, y, z, size, turn, lean, style, tipped back] on the right side; the left mirrors it.
 * ads: places for small sponsors, right side, filled right and left in turn: [x, y, z, width, turn]. badge: the maker it flies for: [x, y, z, width], on
 * the back, or on both sides of a fin if it says so, or width 0 for flat on the deck.
 */
const FITTINGS = {
  ...KIT_FITTINGS,
  vellani: { long: 4.4, half: 0.88, plates: -0.05, number: [-0.45, 0.07, 0.9, 0.52, 0.12, 0, { ink: '#152238', paper: '#f4f1ea', font: 'italic 900 140px "Arial Black", Arial, sans-serif' }],
    ads: [[0.35, 0.12, 0.88, 0.62, 0.02], [-1.15, 0.12, 0.66, 0.5, -0.24], [1.05, 0.06, 0.74, 0.42, 0.3]], badge: [-2.08, 0.64, 0.045, 0.44, 0, 'sides'] },
  deepcut: { long: 3.3, half: 1.04, plates: -0.43, tow: -0.4, number: [-1.35, 0.12, 1.065, 0.75, 0, 0, { ink: '#1a1814', paper: null, font: '700 190px "Courier New", monospace' }],
    ads: [[0.2, 0.14, 0.86, 0.66, 0], [0.45, -0.42, 0.97, 0.56, 0], [-0.4, -0.42, 0.97, 0.56, 0]], badge: [-1.86, 0.3, 0, 1.2, 0] },
  garrison: { long: 3.4, half: 1.02, plates: -0.12, number: [-0.2, -0.13, 1.04, 0.62, 0, 0, { ink: '#d8d2b8', paper: null, font: '700 190px "Courier New", monospace' }],
    ads: [[0.6, -0.12, 1.04, 0.56, 0], [-1.0, -0.12, 1.04, 0.56, 0], [-0.75, 0.38, 0.8, 0.5, 0, -1.4]], badge: [-0.15, 0.42, 0, 0, 0] },
  backyard: { long: 3.0, half: 0.88, plates: -0.3, number: [-0.45, 0.58, 0.925, 0.62, 0, 0.05, { ink: '#2a1c12', paper: null, font: '900 170px "Comic Sans MS", "Arial Black", sans-serif' }],
    ads: [[0.95, 0.1, 0.38, 0.6, 0.04], [0.1, -0.28, 0.81, 0.5, 0], [-0.55, -0.3, 0.86, 0.5, 0]], badge: [-1.6, 0.1, 0, 0.7, 0] },
  lab: { long: 3.5, half: 0.9, plates: -0.3, number: [-0.12, -0.28, 0.86, 0.5, 0, 0, { ink: '#15130f', paper: '#eceae2', prefix: 'X-', font: '700 92px "Courier New", monospace' }],
    ads: [[0.6, -0.28, 0.79, 0.5, 0.3], [-0.85, -0.05, 0.69, 0.5, -0.2], [-1.6, -0.1, 0.46, 0.5, -0.35]], badge: [-2.03, -0.06, 0, 0.6, 0] },
  coach: { long: 4.4, half: 0.64, plates: -0.05, number: [-0.75, 0.1, 0.6, 0.56, -0.16, 0, { ink: '#1f4a36', paper: '#f4efe0', font: '900 140px Georgia, serif' }],
    ads: [[0.15, 0.1, 0.64, 0.56, 0], [1.1, -0.02, 0.54, 0.5, 0.13], [-1.35, 0.1, 0.45, 0.42, -0.25]], badge: [-1.0, 0.56, 0, 0, 0] },
};
export const fittingsOf = (look) => FITTINGS[look];

/** The number, the maker's badge and the small sponsors' stickers, all on one picture, so in one draw call. */
function plates(look, livery, armour) {
  const { number: [x, y, z, size, turn, lean, style, back = 0], ads: spots, badge, plates: slab, half, long } = FITTINGS[look], cell = 256, cards = [];
  const { brand, ads = [] } = livery;
  const place = (geo, [px, py, pz], side, yaw, tilt = 0, back = 0) => geo.rotateZ(tilt).rotateX(back).rotateY(side > 0 ? yaw : Math.PI - yaw).translate(px, py, side * pz);
  /** How far out something goes: onto the slab of armour, if there is one in the way. */
  const clear = (px, py, pz, w) => (armour === 'heavy' && Math.abs(py - slab) < half * 0.21 + w * 0.3 && Math.abs(px) < long * 0.234 + w * 0.3 ? Math.max(pz, half * 0.97 + 0.085) : pz);
  for (const side of BOTH) cards.push([place(new THREE.PlaneGeometry(size, size), [x, y, clear(x, y, z, size)], side, turn, lean, back), (g) => {
    if (style.paper) { g.fillStyle = style.paper; g.beginPath(); if (style.prefix) g.rect(-120, -98, 240, 196); else g.arc(0, 0, 120, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = style.ink; g.font = style.font; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(`${style.prefix ?? ''}${livery.number}`, 0, 10, 240);
  }]);
  ads.slice(0, spots.length * 2).forEach((id, i) => {
    const [ax, ay, az, w, yaw, back = 0] = spots[i >> 1];
    const out = clear(ax, ay, az, w);
    cards.push([place(new THREE.PlaneGeometry(w, w), [ax, ay, out + 0.012], i % 2 ? -1 : 1, yaw, ((i * 37) % 11 - 5) * 0.018, back), (g) => drawSticker(g, sponsorDef(id), cell * 0.96)]);
  });
  if (!badge) { /* nowhere to put one */ } else if (brand && badge[5]) {
    const [bx, by, bz, w] = badge;
    for (const side of BOTH) cards.push([place(new THREE.PlaneGeometry(w, w), [bx, by, bz], side, 0), (g) => drawBadge(g, BRANDS[brand], cell * 0.96)]);
  } else if (brand && badge[3]) {
    const [bx, by, bz, w] = badge;
    cards.push([new THREE.PlaneGeometry(w, w).rotateY(-Math.PI / 2).translate(bx - 0.015, by, bz), (g) => drawBadge(g, BRANDS[brand], cell * 0.96)]);
  } else if (brand) {
    const [bx, by] = badge;       // flat on the deck, reading from behind
    for (const side of BOTH) cards.push([new THREE.PlaneGeometry(0.62, 0.62).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2).translate(bx - 1.05, by - 0.03, side * 0.36), (g) => drawBadge(g, BRANDS[brand], cell * 0.96)]);
  }
  const cols = 4, rows = Math.ceil(cards.length / cols), canvas = document.createElement('canvas');
  canvas.width = cols * cell; canvas.height = rows * cell;
  const g = canvas.getContext('2d');
  cards.forEach(([geo, draw], i) => {
    const c = i % cols, r = Math.floor(i / cols), uv = geo.attributes.uv;
    g.save(); g.translate((c + 0.5) * cell, (r + 0.5) * cell); draw(g); g.restore();
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (c + uv.getX(k)) / cols, 1 - (r + 1 - uv.getY(k)) / rows);
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const mesh = new THREE.Mesh(mergeGeometries(cards.map(([geo]) => geo)), new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 }));
  mesh.userData.noShadow = true;
  for (const [geo] of cards) geo.dispose();
  return mesh;
}

/** A maker's cockpit, as a group, with whatever bits are bolted onto it (kitBits.js). livery: left out for one on a shelf, which is in its maker's colours (paintwork) and has no number. */
export function makerBody(look, livery, { paintwork = undefined, armour = 'standard', bits = undefined } = {}) {
  const kit = new Kit(1, () => 0, livery?.wear ?? 0);
  const colors = { base: paintwork ?? livery.base, accent: livery?.accent ?? 0xe8e2d2 };
  BODIES[look](kit, colors);
  if (bits) placeBits(kit, bits, colors);
  const group = kit.build();
  if (livery) group.add(plates(look, livery, armour));
  return group;
}
