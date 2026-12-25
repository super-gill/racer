/**
 * Prototypes: the one pod each maker builds to show what it can do. Factory work, so everything matches: a cockpit
 * and an intake structure drawn for each other. They go in the same tables as the other looks (makerBodies.js,
 * engineDress.js); which pod uses what is in shared/kitbash.js. Looks only.
 *
 *   citadel    garrison   a stealth bomber's idea of an armoured car: no curves anywhere
 *   manta      vellani    a flying wing you sit in
 *   mole       deepcut    a tunnelling machine, cutter heads and all
 *   champion   backyard   the tractor that wins the county show every year, polished for it
 *   launch     shipyard   the admiral's launch: varnished mahogany, chrome, cream leather
 *   dart       boneyard   the front of a Mach 2 fighter, as good as the day it was grounded
 *   gyro       lab        a seat in the middle of three rings, held up by something humming
 *   comet      coach      a 1930s streamliner with a roof
 */
import * as THREE from 'three';
import { STEEL, DARK, BLACK, RUBBER, CHROME, BRASS, COPPER, LAMP, rounded, bolt, rivet, ringX, discX, drumX, lathe, loft, pilot, skin, slab, sweep } from './podKit.js';

const { lerp } = THREE.MathUtils;
const GLASS = 0x9fc3c8, SMOKED = 0x101c26, GOLD = 0xb8862c, CREAM = 0xf0e6cc, LEATHER = 0x8a3a24, CYAN = 0x59f0ff;
const BOTH = [-1, 1];
const tube = (kit, points, r, color, painted = false, sides = 7) => kit.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, 'centripetal'), points.length * 5, r, sides), color, painted);

/** Flat facets: rows of points joined up with hard edges. Each row runs the same way round; rows run from back to front. */
export function facets(rows, closed = true) {
  const pos = [], n = rows[0].length, last = closed ? n : n - 1;
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < last; i++) {
    const a = rows[j][i], b = rows[j][(i + 1) % n], c = rows[j + 1][i], d = rows[j + 1][(i + 1) % n];
    pos.push(...a, ...b, ...c, ...b, ...d, ...c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

export const PROTO_BODIES = {
  citadel(kit, { base, accent }) {
    const dark = new THREE.Color(base).multiplyScalar(0.55);
    // One hull of flat plates: a spine, two shoulders, a knife edge right round the middle, a belly.
    const ring = (x, top, shoulder, edge, belly, y = 0) => [[x, y + top, 0], [x, y + top * 0.72, shoulder], [x - 0.05, y, edge], [x, y - belly, edge * 0.5], [x, y - belly, -edge * 0.5], [x - 0.05, y, -edge], [x, y + top * 0.72, -shoulder]];
    const rows = [ring(-2.05, 0.1, 0.35, 0.9, 0.08, 0.08), ring(-1.3, 0.62, 0.42, 1.3, 0.38), ring(-0.2, 0.92, 0.36, 1.16, 0.46), ring(0.7, 0.56, 0.3, 0.8, 0.4, -0.02), ring(2.25, 0.03, 0.02, 0.05, 0.03, -0.12)];
    kit.add(facets(rows), base, true);
    kit.add(facets([rows[0].map(([x, y]) => [x, y, 0]), rows[0]]), dark, true);
    // The canopy: gold glass in flat panes, and edges like saw teeth.
    for (const s of BOTH) {
      kit.add(facets([[[-0.14, 0.93, s * 0.015], [-0.16, 0.7, s * 0.4]], [[0.66, 0.575, s * 0.015], [0.62, 0.42, s * 0.34]]], false), GOLD);
      kit.add(facets([[[0.72, 0.55, s * 0.015], [0.68, 0.39, s * 0.33]], [[1.05, 0.42, s * 0.012], [0.98, 0.26, s * 0.27]]], false), GOLD);
      kit.add(facets([[[-0.3, 0.68, s * 0.425], [-0.32, 0.36, s * 0.83]], [[0.5, 0.45, s * 0.38], [0.36, 0.26, s * 0.68]]], false), GOLD);
      // Fins canted outwards, a slot for the air, a door edge, lights as slits.
      kit.at(new THREE.Matrix4().makeTranslation(-1.35, 0.35, s * 0.72).multiply(new THREE.Matrix4().makeRotationX(s * 0.6)), () => kit.add(slab([[0.55, -0.05], [-0.5, -0.05], [-0.95, 0.78], [-0.5, 0.78]], 0.05), base, true));
      kit.at(new THREE.Matrix4().makeTranslation(-1.35, 0.35, s * 0.72).multiply(new THREE.Matrix4().makeRotationX(s * 0.6)), () => kit.add(slab([[-0.5, 0.62], [-0.86, 0.62], [-0.95, 0.785], [-0.49, 0.785]], 0.06), accent, true));
      kit.add(facets([[[-1.05, 0.2, s * 1.12], [-1.05, 0.44, s * 0.86]], [[-0.4, 0.2, s * 1.06], [-0.4, 0.5, s * 0.78]]], false), BLACK, true);
      for (let i = 0; i < 5; i++) kit.rod([-1.0 + i * 0.14, 0.2, s * (1.13 - i * 0.012)], [-1.0 + i * 0.14, 0.46, s * (0.87 - i * 0.015)], 0.018, dark, true, 4);
      kit.rod([1.78, -0.02, s * 0.2], [1.25, 0.05, s * 0.47], 0.024, 0xff4a20, 'glow', 4);
      kit.rod([-2.08, 0.1, s * 0.3], [-2.08, 0.1, s * 0.75], 0.03, 0xff4a20, 'glow', 4);
    }
    kit.rod([-0.2, 0.93, 0], [-1.28, 0.63, 0], 0.03, dark, true, 4);
    kit.put([-0.75, 0.86, 0], slab([[0.2, -0.1], [-0.2, -0.1], [-0.24, 0.16], [-0.06, 0.16]], 0.04), dark, true);
  },

  manta(kit, { base, accent }) {
    // A wing with a pilot in it: the body swells out of the middle and thins to nothing at the tips.
    const span = 1.75, n = 18, rows = [];
    for (let i = 0; i <= n; i++) {
      const v = i / n * 2 - 1, a = Math.abs(v), z = v * span, nose = 2.25 - 2.9 * a ** 1.35, tail = -1.35 - 0.75 * a ** 1.6 + 0.35 * (1 - a) ** 2, thick = 0.035 + 0.42 * Math.exp(-((a / 0.42) ** 2.2)), up = 0.34 * a ** 2.4, row = [];
      for (let k = 0; k <= 24; k++) {
        const t = k / 24 * Math.PI * 2, u = (1 - Math.cos(t)) / 2, h = Math.sin(t) >= 0 ? 1 : -0.62;
        row.push([lerp(nose, tail, u), up + h * thick * Math.sqrt(u) * (1 - u) * 2.35 + 0.02, z]);
      }
      rows.push(row);
    }
    const wing = facets(rows, false).toNonIndexed();
    const flat = new THREE.BufferGeometry(), pos = [], index = [];
    rows.forEach((row) => row.forEach((p) => pos.push(...p)));
    for (let j = 0; j < n; j++) for (let i = 0; i < 24; i++) { const a = j * 25 + i; index.push(a, a + 1, a + 25, a + 1, a + 26, a + 25); }
    flat.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    flat.setIndex(index);
    flat.computeVertexNormals();
    wing.dispose();
    kit.add(flat, base, true);
    // The glass, one long drop, with a bright spine behind it.
    kit.add(loft(sweep([[-1.15, 0.01, 0.02, 2, 0.34], [-0.6, 0.18, 0.2, 2, 0.34], [0.15, 0.34, 0.33, 2, 0.32], [0.85, 0.25, 0.28, 2, 0.28], [1.45, 0.06, 0.1, 2, 0.24], [1.6, 0.01, 0.01, 2, 0.2]]), 28), SMOKED);
    tube(kit, [[1.55, 0.24, 0], [0.9, 0.53, 0], [0.15, 0.67, 0], [-0.6, 0.525, 0], [-1.3, 0.3, 0]], 0.02, CHROME);
    for (const s of BOTH) {
      // Swept lines, a mouth each side under the leading edge, fins at the tips, jewel lamps.
      tube(kit, [[1.35, 0.17, s * 0.42], [0.55, 0.2, s * 0.82], [-0.5, 0.235, s * 1.2], [-1.55, 0.3, s * 1.45]], 0.022, accent, true);
      kit.put([1.25, 0.0, s * 0.46], new THREE.SphereGeometry(0.2, 16, 8).scale(1.7, 0.38, 0.8).rotateY(s * 0.75), BLACK, true);
      kit.at(new THREE.Matrix4().makeTranslation(-1.35, 0.33, s * 1.72).multiply(new THREE.Matrix4().makeRotationX(s * 0.25)), () => kit.add(new THREE.ExtrudeGeometry(new THREE.Shape([[0.75, -0.05], [0.2, 0.12], [-0.45, 0.62], [-0.85, 0.7], [-0.72, -0.05]].map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.04, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1 }).translate(0, 0, -0.02), base, true));
      kit.put([1.62, 0.06, s * 0.24], new THREE.SphereGeometry(0.06, 10, 8).scale(1.6, 0.6, 1), LAMP, 'glow');
      kit.put([-1.18, 0.16, s * 0.32], drumX(0.12, 0.3, 18, true), CHROME);
      kit.put([-1.3, 0.16, s * 0.32], discX(0.115, 16), BLACK, true);
    }
  },

  mole(kit, { base }) {
    const yellow = base, white = 0xe8e6de, black = 0x1b1916, r = 0.72, y = 0.12;
    // A drum on its side with a row of thick windows, and the cutter head on the front of it.
    kit.at(new THREE.Matrix4().makeTranslation(0, y, 0), () => {
      kit.add(drumX(r, 2.2, 32, true).translate(-0.35, 0, 0), white, true);
      for (const x of [-1.4, -0.3, 0.68]) kit.add(drumX(r + 0.06, 0.2, 32, true).translate(x, 0, 0), yellow, true);
      for (const x of [-1.5, -1.3, -0.4, -0.2, 0.58, 0.78]) kit.add(ringX(r + 0.05, 0.02, 32, 4).translate(x, 0, 0), black, true);
      for (const x of [-1.4, -0.3, 0.68]) for (let i = 0; i < 16; i++) kit.add(bolt(0.035).translate(x, r + 0.06, 0).rotateX((i + 0.5) / 16 * Math.PI * 2), STEEL);
      const round = () => r;
      for (const [a, b] of [[-24, 24], [30, 72], [-72, -30]]) { kit.add(skin(round, -0.12, 0.52, a - 2, b + 2, 0.015, 1, 6), black, true); kit.add(skin(round, -0.08, 0.48, a, b, 0.03, 1, 6), SMOKED); }
      for (const s of BOTH) for (let i = 0; i < 6; i++) kit.add(skin(round, -1.22 + i * 0.13, -1.16 + i * 0.13, s * 62, s * 100, 0.02, 1, 5), black, true);
      // The head: a long drill, with a cutting edge wound round it and teeth along that.
      const drill = (/** @type {number} */ x) => (r + 0.04) * Math.sqrt(Math.max(0, 1 - ((x - 0.82) / 2.0) ** 1.35));
      kit.add(lathe(Array.from({ length: 21 }, (_, i) => [drill(0.82 + i * 0.1), 0.82 + i * 0.1]), 36), 0x3a3834, true);
      kit.add(ringX(r + 0.05, 0.035, 32, 6).translate(0.84, 0, 0), yellow, true);
      for (const start of [0, Math.PI]) {
        const at = (/** @type {number} */ t, /** @type {number} */ out) => { const x = 0.95 + t * 1.75, a = start + t * Math.PI * 3.2; return [x, (drill(x) + out) * Math.cos(a), (drill(x) + out) * Math.sin(a)]; };
        tube(kit, Array.from({ length: 25 }, (_, i) => at(i / 24, 0)), 0.045, yellow, true, 6);
        for (let i = 1; i < 12; i++) kit.put(at(i / 12, 0.03), new THREE.ConeGeometry(0.04, 0.16, 6).rotateZ(-Math.PI / 2), CHROME);
      }
      // Grippers that push it along the tunnel, rams beside them, stripes on the back.
      for (const s of BOTH) {
        kit.put([-0.85, -0.05, s * (r + 0.04)], new THREE.SphereGeometry(1, 24, 12).scale(0.75, 0.3, 0.13), black, true);
        for (let i = 0; i < 5; i++) kit.put([-1.1 + i * 0.125, -0.05, s * (r + 0.15)], rounded(0.05, 0.4 - 0.05 * Math.abs(i - 2), 0.04), yellow, true);
        kit.rod([-0.45, -0.18, s * (r + 0.08)], [0.55, -0.18, s * (r + 0.08)], 0.05, CHROME);
        kit.rod([-0.45, -0.18, s * (r + 0.08)], [0.05, -0.18, s * (r + 0.08)], 0.085, yellow, true, 10);
        kit.put([0.6, r - 0.09, s * 0.32], new THREE.SphereGeometry(0.11, 14, 10).scale(1.9, 0.8, 0.9), black, true);
        kit.put([0.7, r - 0.09, s * 0.32], new THREE.SphereGeometry(0.09, 14, 10).scale(1.6, 0.8, 0.9), LAMP, 'glow');
      }
      // The back runs down to a point too, striped.
      const tail = (/** @type {number} */ x) => (r + 0.02) * Math.sqrt(Math.max(0, 1 - ((-1.46 - x) / 1.5) ** 1.8));
      kit.add(lathe(Array.from({ length: 16 }, (_, i) => [tail(-2.96 + i * 0.1), -2.96 + i * 0.1]), 32), yellow, true);
      for (let i = 0; i < 4; i++) kit.add(skin(tail, -2.55, -1.6, i * 90 + 20, i * 90 + 55, 0.012, 8, 4), black, true);
      kit.put([-0.9, r + 0.12, 0], new THREE.CylinderGeometry(0.1, 0.12, 0.16, 14), black, true);
      kit.put([-0.9, r + 0.27, 0], new THREE.CylinderGeometry(0.085, 0.1, 0.16, 14), 0xff8a14, 'glow');
    });
    for (const s of BOTH) { kit.put([-0.35, -0.7, s * 0.42], lathe([[0, -1.1], [0.07, -0.85], [0.1, -0.3], [0.09, 0.6], [0, 1.1]], 14), black, true); for (const x of [-1.1, 0.4]) kit.put([x, -0.6, s * 0.42], rounded(0.3, 0.24, 0.05), DARK); }
  },

  champion(kit, { base, accent }) {
    const green = base, gold = accent;
    // The bonnet, long and square, polished till it hurts, with gold lines and a brass radiator.
    kit.put([-0.3, -0.34, 0], rounded(2.6, 0.4, 0.42, 0.06), 0x24251f, true);
    kit.add(loft([[0.0, 0.01, 0.01, 3.4, 0.24], [0.0, 0.4, 0.36, 3.6, 0.22], [1.35, 0.4, 0.34, 3.6, 0.2]], 30), green, true);
    // The radiator is behind a brass nose like the front of a record breaker, with the grille's bars run right over it.
    const nose = [[1.33, 0.41, 0.35, 3.6, 0.2], [1.7, 0.39, 0.325, 3, 0.19], [2.05, 0.31, 0.255, 2.5, 0.17], [2.35, 0.19, 0.155, 2.1, 0.15], [2.52, 0.07, 0.06, 2, 0.14], [2.56, 0.01, 0.01, 2, 0.14]];
    kit.add(loft(sweep(nose, 4), 32), BRASS);
    for (const k of [-0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75]) tube(kit, nose.slice(1, 5).map(([x, h, w, n, y]) => [x, y + h * (1 - Math.abs(k) ** n) ** (1 / n), k * w]), 0.014, BLACK, true, 4);
    kit.put([1.5, 0.62, 0], new THREE.SphereGeometry(0.07, 10, 8).scale(2.2, 1, 0.7), CHROME);
    for (const s of BOTH) {
      for (const y of [0.06, 0.4]) kit.put([0.68, y, s * 0.366], rounded(1.2, 0.022, 0.012), gold, true);
      for (let i = 0; i < 8; i++) kit.put([0.3 + i * 0.1, 0.22, s * 0.36], rounded(0.045, 0.2, 0.02).rotateZ(0.2), BLACK, true);
      // The great mudguards are closed in now, each a drop with a gold line, and the spoked wheels show through the sides.
      kit.at(new THREE.Matrix4().makeTranslation(-1.0, -0.1, s * 0.72), () => {
        kit.add(loft(sweep([[-1.7, 0.01, 0.01, 2, -0.1], [-1.0, 0.44, 0.1, 2, -0.02], [-0.2, 0.8, 0.17, 2.1, 0.02], [0.35, 0.78, 0.18, 2.1, 0], [0.8, 0.5, 0.13, 2, -0.08], [1.1, 0.2, 0.06, 2, -0.14], [1.2, 0.01, 0.01, 2, -0.16]]), 28), green, true);
        kit.put([0, 0, s * 0.17], new THREE.CircleGeometry(0.56, 28).rotateY(s > 0 ? 0 : Math.PI), BLACK, true);
        kit.put([0, 0, s * 0.175], new THREE.TorusGeometry(0.56, 0.025, 6, 32), gold, true);
        kit.put([0, 0, s * 0.18], new THREE.TorusGeometry(0.46, 0.03, 6, 26), 0xc8281e, true);
        for (let i = 0; i < 10; i++) kit.add(new THREE.CylinderGeometry(0.018, 0.018, 0.44, 5).translate(0, 0.24, 0).rotateZ(i / 10 * Math.PI * 2).translate(0, 0, s * 0.19), 0xc8281e, true);
        kit.put([0, 0, s * 0.18], new THREE.SphereGeometry(0.09, 14, 8).scale(1, 1, 0.5), BRASS);
      });
      kit.put([1.25, 0.56, s * 0.5], lathe([[0, -0.4], [0.07, -0.22], [0.12, 0.02], [0.125, 0.06]], 16), BRASS);
      kit.put([1.3, 0.56, s * 0.5], new THREE.SphereGeometry(0.12, 16, 10).scale(1.2, 1, 1), LAMP, 'glow');
      kit.rod([1.25, 0.42, s * 0.52], [1.25, 0.1, s * 0.34], 0.022, BRASS);
      // Two chrome stacks, laid well back.
      kit.rod([0.85, 0.5, s * 0.17], [0.2, 1.28, s * 0.17], 0.05, CHROME, false, 14);
      kit.rod([0.75, 0.62, s * 0.17], [0.45, 0.98, s * 0.17], 0.07, CHROME, false, 14);
      // The striped canopy has come down to a fairing behind the driver's head, bunting and all.
      for (let i = 0; i < 6; i++) kit.put([-1.35 - i * 0.16, 0.86 - i * 0.1, s * (0.31 - i * 0.03)], new THREE.ConeGeometry(0.05, 0.11, 4).rotateX(Math.PI), i % 2 ? CREAM : 0xc8281e, true);
    }
    const canopy = [[-1.12, 0.4, 0.3], [-1.45, 0.36, 0.28], [-1.78, 0.28, 0.23], [-2.11, 0.18, 0.16], [-2.44, 0.08, 0.08], [-2.7, 0.01, 0.01]];
    canopy.slice(1).forEach(([x, h, w], i) => { const [x0, h0, w0] = canopy[i]; kit.add(loft([[x, h, w, 2, 0.24 + h * 1.25], [x0, h0, w0, 2, 0.24 + h0 * 1.25]], 24), i % 2 ? CREAM : green, true); });
    kit.put([-0.62, -0.1, 0], rounded(1.3, 0.06, 1.1), 0x8a5a32, true);
    kit.put([-0.85, 0.14, 0], rounded(0.5, 0.14, 0.6, 0.05), LEATHER, true);
    kit.put([-1.1, 0.42, 0], rounded(0.14, 0.56, 0.6, 0.06), LEATHER, true);
    kit.rod([-0.05, 0.25, 0], [-0.38, 0.62, 0], 0.028, BRASS);
    kit.put([-0.4, 0.63, 0], new THREE.TorusGeometry(0.23, 0.026, 7, 22).rotateY(Math.PI / 2).rotateZ(-0.7), 0x8a5a32, true);
    pilot(kit, [-0.85, 0.12, 0], { suit: 0xd8c8a0, helmet: 0x4a3018, goggles: true });
    // First prize, again.
    for (const s of BOTH) {
      kit.put([1.2, 0.3, s * 0.36], new THREE.CircleGeometry(0.13, 16).rotateY(s > 0 ? 0 : Math.PI), 0xc8281e, true);
      kit.put([1.2, 0.3, s * 0.367], new THREE.CircleGeometry(0.08, 14).rotateY(s > 0 ? 0 : Math.PI), CREAM, true);
      for (const t of BOTH) kit.put([1.2 + t * 0.05, 0.12, s * 0.362], rounded(0.07, 0.24, 0.012).rotateZ(t * 0.18), 0xc8281e, true);
    }
  },

  launch(kit, { base, accent }) {
    const wood = new THREE.Color(base), pale = 0xe2c48a;
    // A mahogany hull: flared bow, a deck laid in strips with pale seams, tumblehome at the stern.
    kit.add(loft(sweep([[-2.2, 0.01, 0.01, 2.4, 0.0], [-2.18, 0.3, 0.56, 3, 0.0], [-1.4, 0.38, 0.78, 3, 0.0], [-0.3, 0.42, 0.9, 2.8, 0.0], [0.8, 0.4, 0.8, 2.5, 0.03], [1.7, 0.3, 0.42, 2.2, 0.1], [2.3, 0.12, 0.08, 2, 0.24], [2.42, 0.01, 0.01, 2, 0.28]], 4), 36), wood, true);
    const deck = (x) => { const w = [[-2.18, 0.5], [-1.4, 0.7], [-0.3, 0.82], [0.8, 0.72], [1.7, 0.36], [2.3, 0.04]]; const i = Math.max(1, w.findIndex(([at]) => at >= x)); const [x0, a] = w[i - 1], [x1, b] = w[i]; return lerp(a, b, Math.min(1, (x - x0) / (x1 - x0))); };
    const top = (x, z) => { const w = deck(x) / 0.91; const half = x < 0.8 ? 0.42 : lerp(0.41, 0.14, (x - 0.8) / 1.5); const mid = x < 0.8 ? 0.0 : lerp(0.02, 0.24, (x - 0.8) / 1.5); return mid + half * (1 - Math.min(0.99, Math.abs(z / w)) ** 2.7) ** (1 / 2.7) + 0.008; };
    for (const k of [-0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75]) {
      const line = [];
      for (let i = 0; i <= 16; i++) { const x = 0.62 + i * 0.1; line.push([x, top(x, k * deck(x)), k * deck(x)]); }
      tube(kit, line, 0.009, pale, true, 4);
      if (Math.abs(k) > 0.5) { const l = []; for (let i = 0; i <= 14; i++) { const x = -2.1 + i * 0.19; l.push([x, top(x, k * deck(x)), k * deck(x)]); } tube(kit, l, 0.009, pale, true, 4); }
    }
    for (const s of BOTH) {
      tube(kit, [[-2.18, 0.12, s * 0.58], [-1.4, 0.12, s * 0.8], [-0.3, 0.12, s * 0.915], [0.8, 0.15, s * 0.8], [1.7, 0.22, s * 0.42], [2.4, 0.3, s * 0.02]], 0.03, CHROME);
      tube(kit, [[-2.1, -0.24, s * 0.5], [-0.3, -0.28, s * 0.74], [0.8, -0.22, s * 0.66], [1.8, -0.02, s * 0.3]], 0.024, accent, true);
      // Cleats, ventilators, running lamps, a flagstaff.
      for (const x of [-1.8, 1.45]) kit.put([x, top(x, 0.25) + 0.03, s * 0.25], rounded(0.2, 0.03, 0.04), CHROME);
      kit.put([0.82, 0.5, s * 0.42], lathe([[0.05, -0.12], [0.07, 0], [0.11, 0.1]], 12), CHROME);
      kit.put([0.9, 0.5, s * 0.42], discX(0.08, 12), BLACK, true);
      // Windscreen: two raked panes in chrome.
      kit.at(new THREE.Matrix4().makeTranslation(0.5, 0.42, 0).multiply(new THREE.Matrix4().makeRotationY(-s * 0.35)).multiply(new THREE.Matrix4().makeRotationZ(0.75)), () => {
        kit.add(new THREE.PlaneGeometry(0.62, 0.46).rotateY(Math.PI / 2).translate(0, 0.23, s * 0.31), GLASS, 'glass');
        kit.add(rounded(0.03, 0.03, 0.66).translate(0, 0.46, s * 0.32), CHROME);
        for (const z of [0.0, 0.63]) kit.add(rounded(0.03, 0.46, 0.03).translate(0, 0.23, s * z), CHROME);
      });
    }
    // The well: cream leather, pleated, and a wheel like a lorry's.
    kit.put([-0.42, 0.415, 0], rounded(1.35, 0.03, 1.12), 0x1a0f0a, true);
    for (const s of BOTH) kit.rod([-1.12, 0.44, s * 0.6], [0.28, 0.44, s * 0.62], 0.05, CREAM, true, 8);
    kit.rod([-1.12, 0.44, -0.6], [-1.12, 0.44, 0.6], 0.05, CREAM, true, 8);
    for (let i = 0; i < 7; i++) kit.put([-0.92, 0.6, -0.45 + i * 0.15], new THREE.CapsuleGeometry(0.075, 0.26, 3, 8), CREAM, true);
    kit.put([0.12, 0.62, 0], new THREE.TorusGeometry(0.2, 0.02, 6, 22).rotateY(Math.PI / 2).rotateZ(-0.6), CREAM, true);
    pilot(kit, [-0.6, 0.22, 0], { suit: 0xf0ece0, helmet: 0x1f2f4a, goggles: true, scarf: 0x1f3f6a });
    // Engine hatch with gills, a brass bell, a stern flag, a cutwater.
    kit.put([-1.65, 0.4, 0], rounded(0.62, 0.08, 0.72, 0.03), wood, true);
    for (let i = 0; i < 5; i++) kit.put([-1.86 + i * 0.105, 0.46, 0], rounded(0.05, 0.04, 0.5), CHROME);
    kit.rod([-2.1, 0.3, 0], [-2.35, 1.05, 0], 0.018, CHROME);
    kit.at(new THREE.Matrix4().makeTranslation(-2.33, 0.98, 0), () => { kit.add(slab([[0, 0], [-0.55, -0.08], [-0.55, -0.4], [0.1, -0.32]], 0.015), 0x1f3f6a, true); kit.add(slab([[0.03, -0.12], [-0.55, -0.2], [-0.55, -0.28], [0.06, -0.2]], 0.022), CREAM, true); });
    tube(kit, [[2.42, 0.42, 0], [2.4, 0.24, 0], [2.1, -0.02, 0], [1.6, -0.2, 0]], 0.03, CHROME);
    kit.put([2.2, 0.42, 0], new THREE.SphereGeometry(0.06, 10, 8).scale(2, 1, 0.8), CHROME);
  },

  dart(kit, { accent }) {
    const metal = 0xb9bec2, r = (x) => (x > 0.2 ? lerp(0.62, 0.16, ((x - 0.2) / 2.0) ** 1.25) : 0.62);
    // Bare metal fuselage, a black nose with a long probe, area-ruled waist behind.
    kit.add(lathe([[0.5, -2.0], [0.54, -1.5], [0.5, -0.9], [0.6, -0.2], [0.62, 0.2], [r(0.7), 0.7], [r(1.2), 1.2], [r(1.6), 1.6]], 32), metal);
    kit.add(lathe([[r(1.6), 1.6], [r(1.9), 1.9], [r(2.2), 2.2], [0.04, 2.5], [0.02, 2.55]], 24), 0x1c1e22, true);
    for (let i = 0; i < 6; i++) kit.put([2.6 + i * 0.13, 0, 0], drumX(0.022, 0.13, 8), i % 2 ? 0xe8e6de : 0xd2301e, true);
    kit.add(skin(() => 0.6, -0.75, -0.35, -180, 180, 0.02, 1, 30), accent, true);
    kit.add(skin(r, 0.55, 1.6, -26, 26, 0.012, 6, 6), 0x24271f, true);       // dull paint ahead of the glass
    // Canopy: a framed drop, tinted.
    kit.add(loft(sweep([[-0.75, 0.01, 0.02, 2, 0.5], [-0.35, 0.22, 0.25, 2, 0.5], [0.15, 0.32, 0.3, 2, 0.46], [0.62, 0.24, 0.24, 2, 0.4], [1.02, 0.04, 0.08, 2, 0.34], [1.06, 0.01, 0.01, 2, 0.33]]), 26), 0x8fb0a8, 'glass');
    for (const [x, h] of [[-0.36, 0.23], [0.42, 0.29]]) kit.put([x, 0.47, 0], ringX(h, 0.025, 22, 5).scale(1, x > 0 ? 1.02 : 1, 1.04), metal);
    pilot(kit, [-0.05, -0.27, 0], { suit: 0x5a6040, helmet: 0xf0f0ea, visor: 0x2a1a08 });
    kit.put([-0.62, 0.52, 0], rounded(0.36, 0.26, 0.4, 0.05), metal);
    kit.add(loft([[-2.0, 0.02, 0.05, 2, 0.5], [-1.5, 0.1, 0.12, 2, 0.52], [-0.7, 0.24, 0.26, 2, 0.48]], 18), metal);
    for (const s of BOTH) {
      // Half-cone intakes at the shoulders, stub delta wings with bright tips, a cannon port, stencils.
      kit.add(loft([[-1.6, 0.05, 0.05, 2.4, 0], [-1.0, 0.36, 0.2, 2.6, 0], [-0.1, 0.36, 0.22, 2.6, 0], [-0.1, 0.32, 0.18, 2.6, 0], [-0.3, 0.32, 0.18, 2.6, 0]], 20).translate(0, 0, s * 0.72), metal);
      kit.put([-0.25, 0, s * 0.72], discX(0.3, 16).scale(1, 1, 0.6), BLACK, true);
      kit.put([-0.05, 0, s * 0.62], new THREE.ConeGeometry(0.2, 0.55, 14).rotateZ(-Math.PI / 2), 0x3a3d40, true);
      const wing = slab([[0.3, 0], [-1.05, 0], [-1.05, 0.92], [-0.8, 0.92]], 0.035).rotateX(s * Math.PI / 2);
      kit.put([-0.75, -0.12, s * 0.8], wing, metal);
      kit.put([-0.75, -0.12, s * 0.8], slab([[-0.62, 0.72], [-1.06, 0.72], [-1.06, 0.93], [-0.79, 0.93]], 0.045).rotateX(s * Math.PI / 2), accent, true);
      kit.put([0.75, -0.12, s * 0.485], rounded(0.36, 0.05, 0.06), BLACK, true);
      for (const [x, k] of [[-0.95, 0.02], [0.35, 0.24]]) kit.put([x, k, s * (x < 0 ? 0.93 : 0.585)], rounded(0.12, 0.05, 0.01), 0xd2301e, true);
      for (let i = 0; i < 9; i++) kit.put([-1.9 + i * 0.12, 0.1, s * 0.545], rivet(0.012), STEEL);
    }
    const fin = slab([[0.75, 0], [-0.65, 0], [-1.0, 1.05], [-0.55, 1.05]], 0.05);
    kit.add(fin.translate(-1.3, 0.52, 0), metal);
    kit.add(slab([[-0.36, 0.72], [-0.89, 0.72], [-1.0, 1.06], [-0.545, 1.06]], 0.06).translate(-1.3, 0.52, 0), accent, true);
    kit.put([-2.02, 0, 0], lathe([[0.44, -0.24], [0.5, 0.05]], 24), 0x4a443e);
    kit.put([-1.96, 0, 0], discX(0.46, 22), BLACK, true);
  },

  gyro(kit) {
    const white = 0xf0f1ee, carbon = 0x1d1f22, y = 0.42, R = 1.35;
    // Three rings, each on an axis of its own, round a seat in a shell like an egg going somewhere.
    kit.at(new THREE.Matrix4().makeTranslation(0, y, 0), () => {
      const ring = (radius, tilt, turn, color, painted, deep = 1) => kit.at(new THREE.Matrix4().makeRotationY(turn).multiply(new THREE.Matrix4().makeRotationZ(tilt)), () => {
        // Each ring is a wing bent round on itself: a rounded front edge and a sharp back one.
        kit.add(lathe([[0.02, -0.3], [0.055, -0.08], [0.06, 0.06], [0.045, 0.13], [0.02, 0.17], [-0.01, 0.13], [-0.025, 0.06], [-0.015, -0.08], [0.02, -0.3]].map(([out, x]) => [radius + out, x * deep]), 48), color, painted);
        kit.add(ringX(radius - 0.052, 0.018, 48, 5), CYAN, 'glow');
        for (let i = 0; i < 12; i++) kit.add(rounded(0.16 * deep, 0.03, 0.12).translate(0, radius + 0.06, 0).rotateX(i / 12 * Math.PI * 2), i % 3 ? carbon : 0xf0c020, true);
      });
      ring(R, 0, 0, white, true);
      // The other two are turned edge on to the wind, one upright and one flat: locked, for racing.
      ring(R - 0.16, 0, Math.PI / 2, 0xa7a49c, false, 0.35);
      ring(R - 0.32, Math.PI / 2, 0, carbon, true, 0.35);
      const shell = (/** @type {number} */ from, /** @type {number} */ to, /** @type {number} */ up) => {
        const egg = lathe(Array.from({ length: 25 }, (_, i) => { const x = -1.35 + i * 0.1125; return [0.6 * Math.sqrt(Math.max(0, x < 0.15 ? 1 - ((0.15 - x) / 1.5) ** 1.7 : 1 - ((x - 0.15) / 1.2) ** 2)), x]; }), 28), { position } = egg.attributes;
        // Half of it: what is on the other side of the seam is folded flat onto it.
        for (let i = 0; i < position.count; i++) position.setY(i, Math.min(to, Math.max(from, position.getY(i) * up)));
        egg.computeVertexNormals();
        return egg;
      };
      kit.add(shell(-1, 0, 1), white, true);
      kit.add(shell(0, 1, 1.12), 0xa8dfe6, 'glass');
      kit.add(new THREE.TorusGeometry(1, 0.02, 6, 44).rotateX(Math.PI / 2).scale(1.35, 1, 0.61).translate(0, 0, 0), carbon, true);
      kit.put([0.52, 0.06, 0], rounded(0.05, 0.16, 0.5).rotateZ(-0.4), 0x0e3a44, 'glow');
      kit.put([-0.34, 0.12, 0], rounded(0.1, 0.6, 0.42, 0.05).rotateZ(0.2), carbon, true);
      kit.at(new THREE.Matrix4().makeTranslation(-0.12, -0.36, 0).multiply(new THREE.Matrix4().makeScale(0.92, 0.92, 0.92)), () => pilot(kit, [0, 0, 0], { suit: 0xf0f1ee, helmet: 0xf6f5f0, visor: 0xd8a02c }));
      for (const s of BOTH) { kit.rod([0, 0, s * 0.58], [0, 0, s * (R + 0.02)], 0.045, 0xa7a49c, false, 10); kit.put([0, 0, s * (R + 0.12)], new THREE.CylinderGeometry(0.17, 0.2, 0.14, 18).rotateX(Math.PI / 2), 0xf0c020, true); }
    });
    // The sled that carries it, with the humming thing at the back.
    for (const s of BOTH) {
      tube(kit, [[1.7, -0.32, s * 0.42], [1.2, -0.72, s * 0.66], [-0.9, -0.76, s * 0.7], [-1.75, -0.4, s * 0.5]], 0.055, 0xa7a49c);
      for (const x of [0.75, -0.75]) kit.rod([x * 0.7, -0.72, s * 0.68], [0, y - 0.05, s * (R + 0.08)], 0.035, carbon, true, 7);
      for (const [i, c] of [0xd2301e, 0xf0c020, 0x2f8fd8].entries()) tube(kit, [[-1.5, -0.1 + i * 0.05, s * 0.32], [-1.1, -0.45 + i * 0.04, s * 0.6], [-0.4, -0.64 + i * 0.04, s * 0.72]], 0.016, c, true, 5);
    }
    kit.put([1.72, -0.32, 0], new THREE.SphereGeometry(1, 16, 10).scale(0.16, 0.05, 0.48), 0xa7a49c);
    kit.put([-1.62, -0.1, 0], lathe([[0, -0.75], [0.13, -0.4], [0.2, -0.05], [0.2, 0.15]], 22), CYAN, 'glow');
    kit.put([-1.62, -0.1, 0], lathe([[0.21, 0.05], [0.24, 0.15], [0.2, 0.32], [0.1, 0.46], [0, 0.52]], 24), white, true);
    kit.add(ringX(0.2, 0.025, 24, 6).translate(-1.85, -0.1, 0), white, true);
    for (let i = 0; i < 6; i++) kit.add(drumX(0.02, 0.4, 6).translate(-1.75, 0.2, 0).rotateX(i / 6 * Math.PI * 2).translate(0, -0.1, 0), carbon, true);
    kit.put([-1.35, 0.13, 0], new THREE.SphereGeometry(0.07, 12, 8), 0xf0c020, true);
  },

  comet(kit, { base, accent }) {
    const cream = accent, plum = base;
    // Two tone: cream flanks, plum along the top, running back to a point with a fin on it.
    const line = sweep([[-2.75, 0.01, 0.01, 2, -0.12], [-2.2, 0.2, 0.22, 2, -0.08], [-1.4, 0.42, 0.58, 2.2, -0.02], [-0.4, 0.52, 0.84, 2.5, 0], [0.5, 0.48, 0.84, 2.6, -0.02], [1.3, 0.4, 0.62, 2.5, -0.06], [1.85, 0.3, 0.36, 2.3, -0.08], [2.1, 0.12, 0.14, 2, -0.1], [2.14, 0.01, 0.01, 2, -0.1]]);
    kit.add(loft(line, 44), cream, true);
    kit.add(loft(sweep([[-2.5, 0.01, 0.01, 2, 0.02], [-1.6, 0.3, 0.3, 2, 0.24], [-0.9, 0.52, 0.46, 2.2, 0.32], [-0.2, 0.62, 0.52, 2.4, 0.36], [0.35, 0.52, 0.5, 2.4, 0.32], [0.85, 0.26, 0.42, 2.2, 0.24], [1.5, 0.14, 0.26, 2, 0.2], [2.0, 0.02, 0.05, 2, 0.1]]), 32), plum, true);
    for (const s of BOTH) {
      // Pontoons with skirts over the wheels, each a drop of its own.
      kit.at(new THREE.Matrix4().makeTranslation(0.95, -0.2, s * 0.8), () => kit.add(loft(sweep([[-0.95, 0.01, 0.01, 2, 0], [-0.4, 0.26, 0.14, 2, 0], [0.2, 0.4, 0.22, 2.2, 0], [0.6, 0.32, 0.2, 2.2, 0], [0.82, 0.12, 0.1, 2, 0], [0.86, 0.01, 0.01, 2, 0]]), 24), plum, true));
      kit.at(new THREE.Matrix4().makeTranslation(-1.0, -0.16, s * 0.74), () => kit.add(loft(sweep([[-1.35, 0.01, 0.01, 2, 0], [-0.6, 0.28, 0.14, 2, 0], [0.1, 0.46, 0.24, 2.2, 0], [0.55, 0.36, 0.2, 2.2, 0], [0.85, 0.01, 0.02, 2, 0]]), 24), plum, true));
      for (const [x, z, l] of [[0.95, 1.03, 1.35], [-0.95, 0.99, 1.7]]) for (const k of [0, 0.07, 0.14]) kit.rod([x - l * 0.36 + k, -0.16 - k, s * (z - 0.035)], [x + l * 0.26 - k, -0.16 - k, s * (z - 0.03)], 0.012, CHROME, false, 5);
      kit.put([1.66, 0.02, s * 0.62], lathe([[0, -0.36], [0.1, -0.15], [0.13, 0.05], [0.13, 0.1]], 18), CHROME);
      kit.put([1.75, 0.02, s * 0.62], discX(0.12, 16), LAMP, 'glow');
      // Side windows like teardrops, a split screen, a split window behind.
      kit.put([-0.22, 0.66, s * 0.475], new THREE.SphereGeometry(0.28, 18, 10).scale(1.25, 0.62, 0.2).rotateX(-s * 0.35), SMOKED);
      kit.put([-0.72, 0.6, s * 0.43], new THREE.SphereGeometry(0.2, 16, 10).scale(1.3, 0.6, 0.2).rotateX(-s * 0.4).rotateY(s * 0.16), SMOKED);
      kit.at(new THREE.Matrix4().makeTranslation(0.57, 0.65, s * 0.2).multiply(new THREE.Matrix4().makeRotationY(-s * 0.35)).multiply(new THREE.Matrix4().makeRotationZ(0.98)), () => { kit.add(rounded(0.05, 0.36, 0.36), SMOKED); kit.add(rounded(0.055, 0.02, 0.38).translate(0, -0.19, 0), CHROME); });
      kit.at(new THREE.Matrix4().makeTranslation(-1.18, 0.66, s * 0.14).multiply(new THREE.Matrix4().makeRotationZ(-1.12)), () => kit.add(rounded(0.05, 0.36, 0.2), SMOKED));
      tube(kit, [[2.05, -0.06, s * 0.12], [1.3, 0.06, s * 0.6], [0.4, 0.1, s * 0.845], [-0.5, 0.1, s * 0.845], [-1.5, 0.06, s * 0.53], [-2.6, -0.08, s * 0.05]], 0.02, CHROME);
    }
    for (let i = -5; i <= 5; i++) tube(kit, [[2.12 - Math.abs(i) * 0.012, -0.3 + Math.abs(i) * 0.02, i * 0.035], [2.13 - Math.abs(i) * 0.014, -0.05, i * 0.04], [1.96, 0.13, i * 0.04], [1.7, 0.21, i * 0.036]], 0.011, CHROME, false, 5);
    const fin = new THREE.ExtrudeGeometry(new THREE.Shape([[1.0, 0.18], [0.4, 0.4], [-0.4, 0.44], [-1.15, 0.16], [-1.3, -0.12], [1.0, -0.1]].map(([x, h]) => new THREE.Vector2(x, h))), { depth: 0.03, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1 });
    kit.add(fin.translate(-1.45, 0.34, -0.015), plum, true);
    kit.put([1.9, 0.2, 0], new THREE.SphereGeometry(0.06, 10, 8).scale(2.4, 1, 0.7).rotateZ(-0.4), CHROME);
  },
};

const RACE = 'italic 900 140px "Arial Black", Arial, sans-serif', STENCIL = '700 190px "Courier New", monospace', SERIF = '900 140px Georgia, serif';
/** As FITTINGS in makerBodies.js. */
export const PROTO_FITTINGS = {
  citadel: { long: 4.0, half: 1.1, number: [-0.72, 0.34, 1.0, 0.36, 0, 0, { ink: '#ff5a2a', paper: null, font: STENCIL }, -0.9],
    ads: [[0.4, -0.2, 0.8, 0.3, 0.3, 0.75], [-0.4, -0.22, 0.98, 0.3, 0, 0.8]], badge: null },
  manta: { long: 3.8, half: 1.3, tow: 0.02, number: [-0.62, 0.225, 0.98, 0.56, 0, 0, { ink: '#152238', paper: '#f4f1ea', font: RACE }, -1.5],
    ads: [[0.35, 0.235, 0.62, 0.36, 0, -1.3], [-1.25, 0.235, 1.0, 0.32, 0, -1.5]], badge: null },
  mole: { long: 3.6, half: 0.85, tow: -0.45, number: [0.18, 0.02, 0.77, 0.42, 0, 0, { ink: '#1a1814', paper: null, font: STENCIL }],
    ads: [[-0.02, -0.33, 0.66, 0.28, 0, 0.6], [-0.85, 0.6, 0.6, 0.3, 0, -0.75]], badge: null },
  champion: { long: 3.3, half: 0.95, number: [0.12, 0.2, 0.385, 0.3, 0, 0, { ink: '#24401f', paper: '#f0e6cc', font: SERIF }],
    ads: [[0.85, 0.22, 0.375, 0.26, 0], [-0.45, 0.42, 0.9, 0.26, 0]], badge: null },
  launch: { long: 4.6, half: 0.9, number: [1.05, 0.02, 0.77, 0.4, 0.36, 0, { ink: '#f0e6cc', paper: null, font: SERIF }, 0.1],
    ads: [[-1.55, -0.06, 0.77, 0.34, -0.12, 0], [-0.2, -0.08, 0.925, 0.34, 0, 0.1]], badge: [-2.22, 0.02, 0, 0.42, 0] },
  dart: { long: 4.0, half: 0.7, number: [-1.02, 0.02, 0.945, 0.36, 0, 0, { ink: '#1a1814', paper: null, font: STENCIL }],
    ads: [[0.55, -0.2, 0.57, 0.26, 0.2, 0.3], [-1.75, 1.0, 0.04, 0.34, 0]], badge: null },
  gyro: { long: 3.2, half: 0.9, tow: -0.3, number: [0, 0.42, 1.55, 0.32, 0, 0, { ink: '#15130f', paper: null, prefix: 'X-', font: '700 120px "Courier New", monospace' }],
    ads: [[0.35, 0.05, 0.6, 0.26, 0.2, 0.5]], badge: null },
  comet: { long: 4.6, half: 0.95, number: [-0.05, 0.05, 0.885, 0.42, 0, 0, { ink: '#3a1a34', paper: '#f4efe0', font: SERIF }],
    ads: [[0.42, 0.02, 0.855, 0.26, 0.04], [-1.35, 0.62, 0.05, 0.3, 0]], badge: null },
};

export const PROTO_INTAKES = {
  citadel(kit, { front, R, I, room, colors }) {
    const back = Math.min(room + 0.1, front - 1.2), x1 = front + 0.7, w = I * 1.3;
    // A lozenge with a mouth like a cut diamond, swept so nothing faces you square on.
    const ring = (x, k, rake = 0) => [[1, 0], [0.5, 0.75], [-0.5, 0.75], [-1, 0], [-0.5, -0.75], [0.5, -0.75]].map(([y, z]) => [x + rake * y, y * w * k * 0.98, z * w * k * 1.45]);
    const body = Array.from({ length: 6 }, (_, i) => { const a = i / 6 * Math.PI * 2; return [back - 0.5, R * 1.04 * Math.cos(a), R * 1.04 * Math.sin(a)]; });
    kit.add(facets([body, ring(lerp(back, x1, 0.4), 0.94), ring(x1 - 0.35, 1, -0.32), ring(x1 - 0.32, 0.9, -0.32), ring(x1 - 0.8, 0.72, -0.3)]), colors.base, true);
    kit.add(facets([ring(x1 - 0.78, 0.73, -0.3).map(([x]) => [x, 0, 0]), ring(x1 - 0.78, 0.73, -0.3)]), BLACK, true);
    for (const k of [-0.45, 0, 0.45]) kit.put([x1 - 0.5 - k * 0.3, k * w, 0], rounded(0.4, 0.035, w * 2.0 * (1 - Math.abs(k) * 0.75)), colors.dark, true);
    for (const s of [-1, 1]) { kit.rod([x1 - 0.34, 0.03, s * w * 1.09], [lerp(back, x1, 0.4), 0.02, s * w * 1.03], 0.022, 0xff4a20, 'glow', 4); }
    kit.put([lerp(back, x1, 0.45), w * 0.92, 0], slab([[0.5, -0.05], [-0.6, -0.05], [-0.85, 0.3], [-0.4, 0.3]], 0.05), colors.dark, true);
  },
  manta(kit, { front, R, I, room, colors }) {
    const back = Math.min(room, front - 1.3), fat = I * 1.22, x1 = front + 0.95;
    // One skin that flows out of the engine, over the lip and back in, cut on a slant, with a second ring floating in it.
    const cut = (geo, k) => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), t = Math.max(0, (x - front + 0.4) / (x1 - front + 0.4)); p.setX(i, x - t * p.getY(i) * k); } geo.computeVertexNormals(); return geo; };
    kit.add(cut(lathe([[R * 1.0, back - 0.7], [R * 1.05, back - 0.1], [fat * 0.9, lerp(back, x1, 0.38)], [fat, lerp(back, x1, 0.72)], [fat * 0.985, x1 - 0.14]], 44), 0.62), colors.base, true);
    kit.add(cut(lathe([[fat * 0.985, x1 - 0.14], [fat * 0.95, x1 - 0.02], [fat * 0.9, x1], [fat * 0.86, x1 - 0.06], [fat * 0.8, x1 - 0.5], [fat * 0.75, x1 - 0.95]], 44), 0.62), CHROME);
    kit.put([front - 0.05, 0, 0], discX(fat * 0.8, 32), BLACK, true);
    kit.add(cut(lathe([[fat * 0.5, x1 - 0.7], [fat * 0.54, x1 - 0.1], [fat * 0.5, x1 + 0.02], [fat * 0.47, x1 - 0.1], [fat * 0.46, x1 - 0.7]], 36), 0.62), colors.accent, true);
    kit.add(lathe([[I * 0.24, front], [I * 0.22, x1 - 0.2], [I * 0.1, x1 + 0.35], [0, x1 + 0.75]], 22), CHROME);
    for (let i = 0; i < 3; i++) kit.add(rounded(0.5, fat * 0.36, 0.025).translate(x1 - 0.65, fat * 0.66, 0).rotateX(i / 3 * Math.PI * 2 + Math.PI), CHROME);
    for (const a of [-100, 100]) kit.standing(a, lerp(back, x1, 0.45), () => kit.put([-0.2, fat * 0.9 - R + 0.02, 0], new THREE.SphereGeometry(0.16, 14, 8).scale(2.6, 0.35, 0.7), BLACK, true));
  },
  mole(kit, { front, R, I, colors }) {
    const r = I * 1.22, x0 = front - 0.95, x1 = front + 0.35, black = 0x1b1916;
    kit.add(lathe([[R * 1.04, x0 - 0.35], [r * 0.98, x0], [r * 0.98, x1]], 32), 0xe8e6de, true);
    for (const x of [x0 + 0.15, x1 - 0.12]) { kit.add(drumX(r * 1.05, 0.2, 32, true).translate(x, 0, 0), colors.base, true); for (let i = 0; i < 14; i++) kit.add(bolt(0.036).translate(x, r * 1.05, 0).rotateX(i / 14 * Math.PI * 2), STEEL); }
    // The cutter head: spokes and teeth in front, with the air going in between them.
    kit.put([x1 - 0.05, 0, 0], discX(r * 0.97, 30), BLACK, true);
    kit.put([x1 + 0.12, 0, 0], ringX(r * 1.02, 0.07, 34, 6), black, true);
    kit.put([x1 + 0.2, 0, 0], ringX(r * 0.56, 0.045, 26, 5), colors.base, true);
    for (let i = 0; i < 5; i++) {
      const add = (geo, color, painted) => kit.add(geo.rotateX(i / 5 * Math.PI * 2), color, painted);
      add(rounded(0.16, r * 0.98, 0.17).rotateZ(0.2).translate(x1 + 0.2, r * 0.52, 0), colors.base, true);
      for (const k of [0.3, 0.52, 0.74, 0.95]) add(new THREE.ConeGeometry(0.055, 0.2, 6).rotateZ(-Math.PI / 2).translate(x1 + 0.44 - k * 0.18, r * k, 0), CHROME, false);
      add(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 12).rotateX(Math.PI / 2 - 0.4).translate(x1 + 0.22, r * 0.78, r * 0.34), STEEL, false);
    }
    kit.put([x1 + 0.34, 0, 0], drumX(r * 0.2, 0.26, 14), black, true);
    kit.put([x1 + 0.5, 0, 0], new THREE.ConeGeometry(r * 0.15, 0.28, 8).rotateZ(-Math.PI / 2), CHROME);
    for (const a of [-60, 0, 60]) kit.standing(a, (x0 + x1) / 2, () => { kit.put([0, r - R + 0.12, 0], drumX(0.09, 0.62, 12), colors.base, true); kit.put([0.42, r - R + 0.12, 0], drumX(0.05, 0.4, 10), CHROME); });
  },
  champion(kit, { front, R, I, colors }) {
    const h = I * 1.15, w = I * 1.05, x0 = front - 0.7, x1 = front + 0.42;
    // The matching radiators: green shell, brass surround, a cap, and gold lines.
    kit.add(loft([[x0 - 0.45, R * 1.04, R * 1.04, 2], [x0, h * 0.96, w * 0.96, 3.6], [x1 - 0.16, h, w, 4], [x1 - 0.16, h, w, 4]]), colors.base, true);
    kit.add(loft([[x1 - 0.17, h * 1.05, w * 1.06, 4], [x1 + 0.04, h * 1.05, w * 1.06, 4], [x1 + 0.08, h * 1.0, w * 1.0, 4], [x1 + 0.08, h * 0.88, w * 0.86, 4], [x1 - 0.1, h * 0.86, w * 0.84, 4]]), BRASS);
    kit.add(loft([[x1 - 0.06, h * 0.87, w * 0.85, 4], [x1 - 0.06, 0.01, 0.01, 2]]), BLACK, true);
    for (let i = -6; i <= 6; i++) kit.put([x1, 0, i * w * 0.128], rounded(0.05, h * 1.7 * (1 - Math.abs(i / 6.6) ** 4) ** 0.25, 0.022), BRASS);
    kit.put([x1 + 0.03, 0, 0], rounded(0.03, 0.05, w * 1.68), BRASS);
    kit.put([x1 - 0.05, h * 1.1, 0], new THREE.CylinderGeometry(0.09, 0.12, 0.16, 14), BRASS);
    kit.put([x1 - 0.05, h * 1.1 + 0.16, 0], new THREE.SphereGeometry(0.08, 12, 8), 0xc8281e, true);
    for (const x of [x0 + 0.1, x1 - 0.24]) kit.add(loft([[x - 0.015, h * 1.006, w * 1.006, 3.8], [x + 0.015, h * 1.006, w * 1.006, 3.8]]), colors.accent, true);
    for (const s of [-1, 1]) {
      kit.put([x1 - 0.2, h * 0.5, s * (w + 0.17)], lathe([[0, -0.24], [0.13, -0.12], [0.18, 0.06], [0.19, 0.14]], 18), BRASS);
      kit.put([x1 - 0.07, h * 0.5, s * (w + 0.17)], discX(0.165, 18), LAMP, 'glow');
      for (let i = 0; i < 5; i++) kit.put([x0 + 0.24 + i * 0.12, 0, s * w * 1.0], rounded(0.05, h * 0.6, 0.03).rotateZ(0.2), BLACK, true);
    }
    // A rosette of its own.
    for (let i = 0; i < 10; i++) kit.add(new THREE.CircleGeometry(0.07, 8).rotateY(Math.PI / 2).translate(0, 0.12, 0).rotateX(i / 10 * Math.PI * 2).translate(x1 + 0.09, -h * 0.55, 0), 0x1f3f8a, true);
    kit.put([x1 + 0.1, -h * 0.55, 0], discX(0.09, 14), CREAM, true);
  },
  launch(kit, { front, R, I, room, colors }) {
    const back = Math.min(room, front - 1.3), fat = I * 1.2, x1 = front + 0.5;
    // A barrel of varnished staves with chrome hoops, and a mouth like a ship's bell.
    const r = (x) => { const t = (x - back) / (x1 - back); return t < 0 ? R * 1.04 : lerp(R * 1.04, fat, Math.sin(Math.min(1, t * 1.25) * Math.PI / 2)); };
    kit.add(lathe([[R * 1.0, back - 0.25], ...[0, 0.2, 0.4, 0.6, 0.8, 0.95].map((t) => [r(lerp(back, x1, t)), lerp(back, x1, t)])], 36), colors.base, true);
    for (let i = 0; i < 18; i++) kit.add(skin(r, back, x1 - 0.1, i * 20 - 0.8, i * 20 + 0.8, 0.008, 6, 1), 0xe2c48a, true);
    for (const t of [0.12, 0.5, 0.86]) { const x = lerp(back, x1, t); kit.add(ringX(r(x) + 0.01, 0.03, 36, 6), CHROME).translate(x, 0, 0); }
    kit.add(lathe([[fat * 0.98, x1 - 0.12], [fat * 1.06, x1 + 0.02], [fat * 1.22, x1 + 0.2], [fat * 1.24, x1 + 0.27], [fat * 1.14, x1 + 0.24], [fat * 0.9, x1 + 0.02], [fat * 0.82, x1 - 0.3], [fat * 0.8, x1 - 0.6]], 40), BRASS);
    kit.put([x1 - 0.55, 0, 0], discX(fat * 0.81, 30), BLACK, true);
    // A ship's screw behind the mouth, three blades of bronze.
    for (let i = 0; i < 3; i++) kit.add(new THREE.SphereGeometry(fat * 0.36, 12, 8).scale(0.12, 1.05, 0.72).rotateY(0.75).translate(x1 - 0.28, fat * 0.42, 0).rotateX(i / 3 * Math.PI * 2), COPPER);
    kit.add(lathe([[fat * 0.15, x1 - 0.5], [fat * 0.16, x1 - 0.2], [fat * 0.08, x1 + 0.02], [0, x1 + 0.08]], 18), BRASS);
    kit.put([lerp(back, x1, 0.62), fat * 1.0, 0], rounded(0.36, 0.05, 0.07), CHROME);
  },
  dart(kit, { front, R, I, room, colors }) {
    const back = Math.min(room, front - 1.1), r = I * 1.06, x1 = front + 0.55, metal = 0xb9bec2;
    // A plain sharp-edged pipe with a great cone in it that moves with the speed.
    kit.add(lathe([[R * 1.03, back - 0.3], [r * 1.0, back + 0.3], [r, x1 - 0.5], [r * 0.93, x1], [r * 0.91, x1], [r * 0.9, x1 - 0.7]], 36), metal);
    kit.put([x1 - 0.68, 0, 0], discX(r * 0.92, 32), BLACK, true);
    kit.add(lathe([[r * 0.6, x1 - 0.7], [r * 0.62, x1 - 0.35], [r * 0.4, x1 + 0.35], [r * 0.18, x1 + 0.95], [0, x1 + 1.35]], 30), 0x24271f, true);
    kit.add(lathe([[r * 0.13, x1 + 1.03], [0, x1 + 1.36]], 14), 0xe8e6de, true);
    for (const [x, l, color] of [[back + 0.42, 0.24, colors.accent], [x1 - 0.2, 0.08, 0xd2301e]]) kit.add(skin((q) => (q > x1 - 0.5 ? lerp(r, r * 0.93, (q - x1 + 0.5) / 0.5) : r), x, x + l, -180, 180, 0.01, 1, 32), color, true);
    for (let i = 0; i < 10; i++) kit.add(rounded(0.3, 0.02, 0.12).translate(back + 0.95, r * 1.0, 0).rotateX(i / 10 * Math.PI * 2), 0x6a6e72);
    for (const a of [90, -90]) kit.standing(a, x1 - 0.8, () => kit.put([0, r - R + 0.02, 0], rounded(0.34, 0.03, 0.05), 0xd2301e, true));
    kit.put([lerp(back, x1, 0.4), r * 0.98, 0], slab([[0.55, 0], [-0.45, 0], [-0.7, 0.34], [-0.4, 0.34]], 0.04), metal);
  },
  gyro(kit, { front, R, I }) {
    const white = 0xf0f1ee, carbon = 0x1d1f22, x0 = front - 0.8;
    // Rings standing clear of the engine and of each other, each a little bigger, held by nothing but thin blades.
    kit.add(lathe([[R * 1.03, x0 - 0.5], [I * 0.92, x0 + 0.1], [I * 0.95, front - 0.05], [I * 0.86, front], [I * 0.8, front - 0.4]], 36), white, true);
    kit.put([front - 0.35, 0, 0], discX(I * 0.84, 28), 0x062a33, true);
    kit.put([front - 0.3, 0, 0], new THREE.SphereGeometry(I * 0.4, 18, 12), CYAN, 'glow');
    for (const [i, x] of [x0 + 0.1, front - 0.12, front + 0.45, front + 1.0].entries()) {
      const r = I * [1.42, 1.5, 1.4, 1.18][i];
      kit.add(lathe([[r, x - 0.12], [r + 0.08, x - 0.08], [r + 0.08, x + 0.08], [r, x + 0.12], [r - 0.05, x + 0.04], [r - 0.05, x - 0.04], [r, x - 0.12]], 44), i % 2 ? carbon : white, true);
      kit.put([x, 0, 0], ringX(r - 0.052, 0.018, 44, 5), CYAN, 'glow');
      for (let k = 0; k < 8; k++) kit.add(rounded(0.13, 0.05, 0.12).translate(x, r + 0.09, 0).rotateX((k + i * 0.5) / 8 * Math.PI * 2), k % 4 ? 0xa7a49c : 0xf0c020, k % 4 === 0);
    }
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * Math.PI * 2 + Math.PI / 3, at = (x, r) => [x, r * Math.cos(a), r * Math.sin(a)];
      kit.rod(at(x0 + 0.1, I * 0.95), at(x0 + 0.1, I * 1.4), 0.03, 0xa7a49c, false, 7);
      kit.rod(at(x0 + 0.1, I * 1.5), at(front - 0.12, I * 1.58), 0.028, 0xa7a49c, false, 7);
      kit.rod(at(front - 0.12, I * 1.58), at(front + 0.45, I * 1.48), 0.028, 0xa7a49c, false, 7);
      kit.rod(at(front + 0.45, I * 1.48), at(front + 1.0, I * 1.26), 0.028, 0xa7a49c, false, 7);
    }
  },
  comet(kit, { front, R, I, room, colors }) {
    const back = Math.min(room, front - 1.4), fat = I * 1.26, x1 = front + 0.45;
    // A railcar's face: plum over cream, chrome speed lines, a waterfall of bars down the front.
    kit.add(lathe([[R * 1.0, back - 0.5], [R * 1.08, back - 0.05], [fat * 0.93, lerp(back, x1, 0.4)], [fat, lerp(back, x1, 0.68)], [fat * 0.97, x1 - 0.12], [fat * 0.86, x1 + 0.12], [fat * 0.74, x1 + 0.1], [fat * 0.7, x1 - 0.2]], 40), colors.accent, true);
    const r = (x) => { const t = (x - back) / (x1 - back); return t < 0.4 ? lerp(R * 1.08, fat * 0.93, t / 0.4) : t < 0.68 ? lerp(fat * 0.93, fat, (t - 0.4) / 0.28) : lerp(fat, fat * 0.965, Math.min(1, (t - 0.68) / 0.26)); };
    kit.add(skin(r, back, x1 - 0.1, -72, 72, 0.02, 12, 18), colors.base, true);
    for (const s of [-1, 1]) for (const a of [72, 80, 88]) kit.add(skin(r, back + (a - 72) * 0.02, x1 - 0.12, s * a - 0.9, s * a + 0.9, 0.028, 10, 1), CHROME);
    kit.put([x1 - 0.1, 0, 0], discX(fat * 0.74, 30), BLACK, true);
    for (let i = -7; i <= 7; i++) { const z = i * fat * 0.098, h = Math.sqrt(Math.max(0.01, (fat * 0.75) ** 2 - z * z)); kit.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[x1 - 0.02, -h, z], [x1 + 0.2, -h * 0.4, z], [x1 + 0.27, h * 0.2, z], [x1 + 0.12, h * 0.95, z]].map(([x, y, q]) => new THREE.Vector3(x, y, q))), 10, 0.016, 5), CHROME); }
    kit.add(lathe([[fat * 0.24, x1 + 0.1], [fat * 0.23, x1 + 0.32], [fat * 0.13, x1 + 0.5], [0, x1 + 0.56]], 22), CHROME);
    kit.put([x1 + 0.38, 0, 0], ringX(fat * 0.2, 0.014, 22, 5), 0xc8281e, true);
    kit.put([lerp(back, x1, 0.55), fat * 0.96, 0], slab([[0.55, 0], [0.2, 0.16], [-0.5, 0.2], [-0.8, 0.0]], 0.035), CHROME);
  },
};
export const PROTO_MOUTHS = Object.fromEntries(Object.keys(PROTO_INTAKES).map((name) => [name, [0.6, 1.1, 1.1, 2, 0]]));
