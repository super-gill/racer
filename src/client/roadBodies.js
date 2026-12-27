/**
 * The cabins of the everyday road machines (shared/roadMachines.js): what people who don't race go about in. They look like
 * something you would want outside your house, and nothing like the fun builds. Looks only.
 *
 * A model is one shape drawn twice, as it is sold and in its race bodywork, so that the racer is plainly the same machine:
 *   weekender  a big grand tourer, long in the bonnet and low in the roof, for four and their luggage
 *   concours   the same one to race: the bright work gone, the sides drawn out, a wing on the tail
 *
 * The engines of the maker of the big tourers (`luxury` in parts.js) are here too, to match: a smooth painted cowl with a
 * bright lip and an upright grille, and nothing showing that a customer would have to wipe.
 *
 * colours.stripped: its trim is out and there is a cage in, which shows through the glass.
 */
import * as THREE from 'three';
import { BLACK, CHROME, LAMP, rounded, discX, drumX, lathe, loft, pilot, sweep, tube } from './podKit.js';

const GLASS = 0x9fc3c8, SMOKED = 0x101c26, CARBON = 0x1d1f22, LEATHER = 0x8a4a2a, CAGE = 0xd8dcdf, RED = 0xd2201a;
const BOTH = [-1, 1];
/** Something standing at a place, turned: about X, then Y, then Z (radians). */
const at = (kit, [x, y, z], [rx, ry, rz], draw) => kit.at(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z), draw);

/** What is behind the glass: four seats and a carpet, or one seat, bare floor and a cage. */
function cabin(kit, { accent, stripped }) {
  kit.put([-0.25, 0.27, 0], rounded(1.9, 0.06, 1.12), stripped ? 0x4a4d50 : 0x3a2418, true);
  const seat = (x, z, wide) => {
    kit.put([x, 0.33, z], rounded(0.42, 0.12, wide, 0.04), stripped ? CARBON : LEATHER, true);
    at(kit, [x - 0.24, 0.5, z], [0, 0, 0.2], () => kit.add(rounded(0.1, 0.42, wide, 0.04), stripped ? CARBON : LEATHER, true));
  };
  seat(-0.12, 0.29, 0.42);
  if (!stripped) { seat(-0.12, -0.29, 0.42); seat(-0.7, 0, 0.86); }
  kit.put([0.52, 0.36, 0], rounded(0.16, 0.13, 1.04, 0.04), stripped ? CARBON : 0x5a3018, true);
  kit.put([0.32, 0.45, 0.29], new THREE.TorusGeometry(0.13, 0.015, 7, 20).rotateY(Math.PI / 2).rotateZ(-0.4), 0x14100c, true);
  pilot(kit, [-0.14, -0.2, 0.29], { suit: stripped ? accent : 0x3a4048, helmet: stripped ? accent : 0x2a2420, goggles: !stripped });
  if (!stripped) return;
  for (const s of BOTH) {
    tube(kit, [[0.78, 0.33, s * 0.47], [0.28, 0.7, s * 0.42], [-0.3, 0.76, s * 0.42], [-0.86, 0.66, s * 0.4], [-1.0, 0.34, s * 0.42]], 0.024, CAGE);
    kit.rod([-0.42, 0.32, s * 0.52], [-0.4, 0.76, s * 0.42], 0.024, CAGE, true);
    kit.rod([-0.42, 0.34, s * 0.52], [-0.92, 0.62, s * 0.41], 0.02, CAGE, true);
  }
  kit.rod([-0.4, 0.76, -0.42], [-0.4, 0.76, 0.42], 0.024, CAGE, true);
  kit.rod([-0.4, 0.74, -0.42], [-0.42, 0.34, 0.5], 0.02, CAGE, true);
}

/** A big grand tourer. race: in its race bodywork. */
function grandTourer(kit, { base, accent, stripped = false }, race) {
  const dark = new THREE.Color(base).multiplyScalar(0.55);
  kit.add(loft(sweep([[-2.5, 0.03, 0.42, 2.6, 0.14], [-2.36, 0.2, 0.62, 3, 0.09], [-1.8, 0.34, 0.76, 3.2, 0.03], [-1.0, 0.37, 0.77, 3.4, 0], [-0.1, 0.36, 0.76, 3.4, -0.01], [0.9, 0.355, 0.75, 3.2, -0.02], [1.7, 0.3, 0.69, 3, -0.05], [2.2, 0.21, 0.58, 2.8, -0.08], [2.4, 0.04, 0.42, 2.4, -0.1]]), 48), base, true);
  // The tail comes down in one line from the roof. Ahead of it, glass.
  const roof = [[-2.12, 0.02, 0.38, 2.4, 0.33], [-1.6, 0.21, 0.52, 2.7, 0.35], [-1.05, 0.38, 0.6, 3, 0.36], [-0.95, 0.4, 0.61, 3, 0.36]];
  kit.add(loft([...sweep(roof), [-0.95, 0.01, 0.01, 2, 0.36]], 40), base, true);
  kit.add(loft(sweep([[-0.96, 0.395, 0.6, 3, 0.36], [-0.5, 0.45, 0.62, 3.1, 0.36], [-0.05, 0.45, 0.62, 3.1, 0.36], [0.4, 0.29, 0.59, 2.8, 0.34], [0.98, 0.01, 0.5, 2.4, 0.33]]), 40), GLASS, 'glass');
  kit.add(loft(sweep([[-1.02, 0.03, 0.4, 2.8, 0.74], [-0.5, 0.035, 0.46, 2.8, 0.795], [-0.05, 0.035, 0.46, 2.8, 0.795], [0.16, 0.012, 0.44, 2.8, 0.755]]), 28), base, true);
  at(kit, [-1.44, 0.63, 0], [0, 0, 0.42], () => kit.add(rounded(0.62, 0.03, 0.66, 0.012), SMOKED));
  cabin(kit, { accent, stripped });
  for (const s of BOTH) {
    tube(kit, [[0.94, 0.35, s * 0.49], [0.5, 0.58, s * 0.5], [0.14, 0.745, s * 0.42]], 0.026, base);
    kit.rod([-0.34, 0.36, s * 0.625], [-0.36, 0.78, s * 0.44], 0.026, race ? base : dark, true);
    // Haunches, over the wheels it doesn't have.
    kit.put([1.42, 0.0, s * 0.55], new THREE.SphereGeometry(0.34, 26, 14).scale(2.0, 0.86, race ? 0.78 : 0.62), base, true);
    kit.put([-1.42, 0.05, s * 0.62], new THREE.SphereGeometry(0.36, 26, 14).scale(2.0, 0.88, race ? 0.78 : 0.62), base, true);
    kit.put([2.18, 0.03, s * 0.44], drumX(0.14, 0.16, 24), race ? dark : CHROME, race);
    kit.put([2.265, 0.03, s * 0.44], discX(0.118, 24), LAMP, 'glow');
    kit.put([-2.465, 0.16, s * 0.36], rounded(0.1, 0.08, 0.24, 0.03), RED, 'glow');
  }
  (race ? raceTrim : roadTrim)(kit, base, accent, dark);
}

/** What the showroom adds: a grille to be proud of, bumpers, and a line of bright work round everything. */
function roadTrim(kit, base, accent, dark) {
  kit.put([2.365, -0.07, 0], new THREE.CylinderGeometry(0.17, 0.17, 0.08, 30).rotateZ(Math.PI / 2).scale(1, 1, 1.75), CHROME);
  kit.put([2.4, -0.07, 0], new THREE.CylinderGeometry(0.145, 0.145, 0.05, 30).rotateZ(Math.PI / 2).scale(1, 1, 1.78), BLACK, true);
  for (let i = -5; i <= 5; i++) { const z = i * 0.042, h = 0.27 * Math.sqrt(Math.max(0, 1 - (z / 0.26) ** 2)); kit.put([2.43, -0.07, z], rounded(0.012, h, 0.012), CHROME); }
  tube(kit, [[1.96, -0.19, -0.68], [2.3, -0.24, -0.52], [2.46, -0.27, 0], [2.3, -0.24, 0.52], [1.96, -0.19, 0.68]], 0.042, CHROME, false);
  tube(kit, [[-2.08, -0.05, -0.73], [-2.42, -0.03, -0.52], [-2.53, -0.02, 0], [-2.42, -0.03, 0.52], [-2.08, -0.05, 0.73]], 0.042, CHROME, false);
  kit.add(loft(sweep([[1.0, 0.342, 0.03, 2, 0], [1.7, 0.262, 0.026, 2, 0], [2.2, 0.144, 0.02, 2, 0]]), 10), CHROME);
  for (const s of BOTH) {
    tube(kit, [[0.98, 0.345, s * 0.52], [0.45, 0.35, s * 0.605], [-0.3, 0.36, s * 0.64], [-1.0, 0.37, s * 0.62], [-1.12, 0.5, s * 0.57]], 0.016, CHROME, false);
    tube(kit, [[1.2, -0.29, s * 0.62], [0.4, -0.3, s * 0.72], [-0.8, -0.3, s * 0.73]], 0.035, CHROME, false);
    tube(kit, [[2.0, 0.08, s * 0.63], [1.42, 0.14, s * 0.76], [0.4, 0.14, s * 0.76], [-0.6, 0.14, s * 0.77], [-1.42, 0.19, s * 0.84], [-2.2, 0.15, s * 0.65]], 0.011, accent);
    kit.put([-0.34, 0.2, s * 0.765], rounded(0.17, 0.028, 0.04), CHROME);
    for (const x of [0.62, -0.5]) kit.put([x, 0.02, s * 0.765], rounded(0.008, 0.5, 0.012), dark, true);
    kit.rod([0.62, 0.3, s * 0.66], [0.6, 0.42, s * 0.76], 0.012, CHROME);
    kit.put([0.59, 0.45, s * 0.79], new THREE.SphereGeometry(0.075, 14, 10).scale(0.6, 0.8, 1), CHROME);
    kit.put([-2.3, -0.17, s * 0.36], drumX(0.05, 0.3, 14), CHROME);
  }
}

/** What racing leaves: a mouth to breathe through, skirts, a blade under the chin and a wing. */
function raceTrim(kit, base, accent) {
  kit.put([2.22, -0.09, 0], new THREE.SphereGeometry(0.19, 24, 12).scale(1.0, 0.78, 1.8), BLACK, true);
  kit.add(loft(sweep([[1.7, 0.012, 0.66, 3, -0.31], [2.15, 0.012, 0.62, 2.6, -0.31], [2.42, 0.012, 0.44, 2.2, -0.31], [2.55, 0.01, 0.05, 2, -0.31]]), 24), CARBON, true);
  for (const z of [-0.13, 0.13]) {
    kit.add(loft(sweep([[1.02, 0.012, 0.075, 4, 0.338], [1.7, 0.012, 0.068, 4, 0.25], [2.12, 0.012, 0.05, 4, 0.13]]), 12).translate(0, 0, z), accent, true);
    kit.add(loft(sweep([[-1.02, 0.012, 0.072, 4, 0.768], [-0.5, 0.012, 0.075, 4, 0.83], [-0.05, 0.012, 0.075, 4, 0.83], [0.14, 0.012, 0.072, 4, 0.768]]), 12).translate(0, 0, z), accent, true);
  }
  for (const s of BOTH) {
    kit.put([-0.1, -0.33, s * 0.74], rounded(2.0, 0.07, 0.16, 0.02), CARBON, true);
    for (let i = 0; i < 4; i++) kit.put([0.72 + i * 0.1, 0.06, s * 0.755], rounded(0.045, 0.24, 0.03).rotateZ(-0.35), BLACK, true);
    for (let i = 0; i < 4; i++) at(kit, [1.36 + i * 0.1, 0.27 - i * 0.018, s * 0.36], [0, 0, -0.12], () => kit.add(rounded(0.05, 0.03, 0.26), BLACK, true));
    tube(kit, [[0.5, -0.27, s * 0.7], [0.2, -0.28, s * 0.82], [-0.5, -0.28, s * 0.84]], 0.05, CHROME, false);
    kit.put([-2.12, 0.46, s * 0.4], rounded(0.2, 0.26, 0.025).rotateZ(0.3), CARBON, true);
    kit.put([-2.24, 0.6, s * 0.74], rounded(0.36, 0.17, 0.022), accent, true);
  }
  at(kit, [-2.24, 0.6, 0], [0, 0, -0.1], () => kit.add(loft([[-0.17, 0.006, 0.73, 8, 0.01], [0, 0.022, 0.73, 8, 0], [0.13, 0.01, 0.73, 8, -0.01]], 16), base, true));
  kit.put([-1.3, 0.62, 0.4], new THREE.CylinderGeometry(0.06, 0.06, 0.05, 16).rotateX(0.6), CHROME);
}

export const ROAD_BODIES = {
  weekender: (kit, colours) => grandTourer(kit, colours, false),
  concours: (kit, colours) => grandTourer(kit, { ...colours, stripped: true }, true),
};

const NUMBER = '900 140px Georgia, serif';
/** Where the number, the stickers and the maker's badge go: see FITTINGS in makerBodies.js. */
export const ROAD_FITTINGS = {
  weekender: { long: 4.6, half: 0.85, tow: -0.1, number: [0.12, -0.02, 0.775, 0.3, 0, 0, { ink: '#f0e6cc', paper: null, font: NUMBER }],
    ads: [[-0.75, -0.04, 0.785, 0.28, 0]], badge: null },
  concours: { long: 4.6, half: 0.92, tow: -0.1, number: [0.1, 0.02, 0.772, 0.54, 0, 0, { ink: '#15130f', paper: '#f4f1ea', font: NUMBER }],
    ads: [[-0.52, 0.02, 0.785, 0.4, 0], [-1.42, 0.05, 0.91, 0.32, 0]], badge: null },
};

/* ---------- Their engines: the same tables as the makers' own (engineDress.js), and the same arguments ---------- */

export const ROAD_INTAKES = {
  luxury(kit, { front, R, I, room, colors }) {
    const back = Math.min(room, front - 1.3), fat = I * 1.1, x1 = front + 0.34;
    kit.add(lathe([[R * 1.0, back - 0.6], [R * 1.05, back - 0.15], [fat * 0.98, back + (x1 - back) * 0.4], [fat, back + (x1 - back) * 0.72], [fat * 0.95, x1 - 0.08]], 44), colors.base, true);
    kit.add(lathe([[fat * 0.955, x1 - 0.1], [fat * 0.94, x1], [fat * 0.88, x1 + 0.03], [fat * 0.82, x1 - 0.05], [fat * 0.81, x1 - 0.3]], 44), CHROME);
    kit.put([x1 - 0.2, 0, 0], discX(fat * 0.82, 32), BLACK, true);
    for (let i = -6; i <= 6; i++) { const z = i * fat * 0.12; kit.put([x1 - 0.1, 0, z], rounded(0.05, 2 * Math.sqrt((fat * 0.82) ** 2 - z * z), 0.024), CHROME); }
    for (const s of BOTH) tube(kit, [[back - 0.3, 0, s * R * 1.05], [back + 0.35, 0, s * (fat * 0.96 + 0.01)], [x1 - 0.16, 0, s * (fat * 0.98 + 0.01)]], 0.014, colors.accent);
  },
};
/** Where its mouth is, for a debris screen: as MOUTHS in engineDress.js. */
export const ROAD_MOUTHS = { luxury: [0.38, 0.92, 0.92, 2, 0] };

export const ROAD_TANKS = {
  /** Under a blister in the paint, with a proper filler cap. */
  luxury(kit, { from, to, R, long, fat, colors }) {
    const l = Math.min(2.4 * long, to - from + 0.2), x = (from + to) / 2, r = R * 0.4 * fat;
    kit.on(-98, x, lathe([[0, -l / 2], [r * 0.5, -l * 0.42], [r, -l * 0.12], [r * 0.98, l * 0.2], [r * 0.5, l * 0.44], [0, l / 2]], 26).scale(1, 0.85, 1.25).translate(0, r * 0.45, 0), colors.base, true);
    kit.on(-82, x + l * 0.08, new THREE.CylinderGeometry(0.08, 0.09, 0.05, 18).translate(0, r * 1.26, 0), CHROME);
  },
};

export const ROAD_DETAIL = {
  luxury(kit, { tail, from, to, colors }) {
    for (const x of [from, to]) kit.band(x, 0.05, CHROME, { lift: 0.012 });
    // Louvres in the paint, a long bright strip either side of the top, and the oil pipe out of sight underneath.
    for (let i = 0; i < 7; i++) kit.box(-40, from + 0.25 + i * 0.13, [0.05, 0.03, 0.42], colors.dark, true, 0.01);
    for (const a of [-68, -12]) kit.pipe([[tail + 0.2, a, 0.012], [to, a, 0.012]], 0.014, CHROME, { clips: 0 });
    kit.pipe([[tail + 0.15, 180, 0.05], [to, 180, 0.05]], 0.05, 0x4b4e50, { clips: 2 });
  },
};
