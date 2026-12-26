/**
 * Everyday road machines: cabins for people going to work. Drawn with coachwork.js. Concepts: no part or rival uses them
 * yet. Looks only.
 */
import * as THREE from 'three';
import { BLACK, CHROME, rounded, tube } from './podKit.js';
import { Shell, BOTH, PLASTIC, RED, AMBER, TAIL, WHITE_LAMP, sides, lines, seam, handle, mirrors, glasshouse, person, seat, wheel, plate, cage } from './coachwork.js';

const CLOTH = 0x6d6a66;

/** A family hatchback: five doors, a short nose, an upright tail. */
function hatch(kit, { base, accent }, { race = false } = {}) {
  const body = new Shell([
    [-1.78, -0.34, 0.2, 0.62, 0.66, 0.12, 0.1], [-1.66, -0.46, 0.25, 0.76, 0.79, 0.12, 0.12], [-1.2, -0.5, 0.27, 0.82, 0.85, 0.1, 0.12], [0.3, -0.5, 0.24, 0.83, 0.86, 0.1, 0.12],
    [1.1, -0.48, 0.17, 0.81, 0.82, 0.13, 0.12], [1.6, -0.42, 0.06, 0.72, 0.72, 0.14, 0.12], [1.78, -0.34, -0.02, 0.6, 0.6, 0.12, 0.1]], { bow: [0.05, 0.1] });
  const house = new Shell([
    [-1.72, 0.2, 0.26, 0.64, 0.62, 0.05, 0.01], [-1.6, 0.22, 0.6, 0.72, 0.62, 0.12, 0.01], [-1.42, 0.24, 0.88, 0.78, 0.62, 0.14, 0.01], [-1.1, 0.24, 0.95, 0.81, 0.64, 0.15, 0.01], [-0.3, 0.23, 0.98, 0.82, 0.66, 0.15, 0.01],
    [0.3, 0.22, 0.9, 0.82, 0.65, 0.14, 0.01], [0.75, 0.2, 0.56, 0.81, 0.68, 0.12, 0.01], [1.15, 0.14, 0.2, 0.76, 0.7, 0.05, 0.01]]);
  body.draw(kit, base, 'gloss', { to: 0.27 });
  kit.add(body.skin(-1.6, 1.05, -0.3, 0.3, 0.012), 0x17181a, true);
  glasshouse(kit, house, { color: base, roof: [-1.44, 0.28], posts: [[-1.72, -1.28, -1.12, -1.5], [-0.42, -0.3, -0.34, -0.44], [0.62, 0.7, 0.42, 0.36]] });
  // Black below the bumper line all the way round, and one line of colour above it.
  lines(kit, body, [[-1.7, 0.0], [1.7, -0.13]], 0.013, accent, true);
  // Doors.
  seam(kit, body, [[0.86, 0.17], [0.84, -0.3], [0.7, -0.4], [-0.36, -0.4], [-0.37, 0.24]]);
  seam(kit, body, [[-0.36, -0.4], [-1.1, -0.4], [-1.24, -0.26], [-1.3, 0.24]]);
  handle(kit, body, -0.2, 0.13, PLASTIC, true); handle(kit, body, -1.02, 0.14, PLASTIC, true);
  mirrors(kit, house, 0.62, 0.32, base);
  // Lamps: small ones at the front, since the engines carry the big ones, and tall ones either side of the tailgate.
  for (const s of BOTH) {
    kit.add(body.end(1, -0.13, -0.05, s * 0.5, s * 0.92, 0.012), WHITE_LAMP, 'glow');
    kit.add(body.panel([[1.66, -0.14], [1.77, -0.13], [1.77, -0.05], [1.66, -0.05]], s, 0.012), AMBER, 'glow');
    kit.add(body.end(-1, -0.08, 0.14, s * 0.62, s * 0.98, 0.014), TAIL, 'glow');
    kit.add(body.panel([[-1.78, -0.08], [-1.62, -0.08], [-1.64, 0.14], [-1.78, 0.13]], s, 0.014), TAIL, 'glow');
  }
  plate(kit, body, -1, 0.02); plate(kit, body, 1, -0.27);
  if (race) {
    cage(kit, house, [-1.2, -0.35, 0.36]);
    seat(kit, [-0.1, -0.02, -0.36], 0.46, 0x15161a);
    kit.at(new THREE.Matrix4().makeTranslation(-0.12, 0.0, -0.36).scale(new THREE.Vector3(0.84, 0.84, 0.84)), () => {});
  } else {
    seat(kit, [-0.1, 0.0, -0.38], 0.5, CLOTH); seat(kit, [-0.1, 0.0, 0.38], 0.5, CLOTH); seat(kit, [-0.9, 0.0, 0], 1.26, CLOTH, { tall: 0.42 });
    person(kit, [-0.12, 0.0, 0.38], { shirt: 0x3f6f9a, hands: true }); person(kit, [-0.12, 0.0, -0.38], { shirt: 0xd9b44a, hair: 0x5a2a18, skin: 0xd8a47e });
    person(kit, [-1.0, 0.08, 0.34], { shirt: 0xc8503a, hair: 0x5a2a18, skin: 0xc48a62, size: 0.7 });
  }
  kit.put([0.72, 0.2, 0], rounded(0.36, 0.2, 1.3, 0.05), 0x232427, true);
  wheel(kit, [0.4, 0.36, 0.38]);
}

export const ROAD_BODIES = {
  hatch(kit, colors) { hatch(kit, colors); },
};
const PLAIN = { ink: 'rgba(0,0,0,0)', paper: null, font: '900 10px Arial' };
export const ROAD_FITTINGS = {
  hatch: { long: 3.6, half: 0.86, tow: [1.6, -0.2, 0.55], number: [0, 0, 0, 0.01, 0, 0, PLAIN], ads: [], badge: null },
};
