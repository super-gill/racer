/**
 * Everyday machines: cabins for people going to work, the shops or the seaside. Drawn with coachwork.js. Concepts: no part
 * or rival uses them yet. Looks only.
 *
 *   mabbott     regular    a family hatchback
 *   redline     bonus      a coupé with small back seats   alibi   a closed two-seater, nearly all engine
 *   wintermere  weekday    a big quiet saloon, from a firm that built sleeping cars
 *   nettle      fidget     a small wide-eyed hatch     elope     an open two-seater
 *   sixpenny    errand     a tiny town car             ticket    one seat behind the other
 *   tuckwell    doorstep   a delivery van              outing    the same with windows and children
 *   ready to race: regularTouring (the same shell, stripped, caged and numbered), bonusGt (new panels)
 */
import * as THREE from 'three';
import { BLACK, BRASS, CHROME, STEEL, DARK, rounded, discX, loft, sweep, tube, pilot } from './podKit.js';
import { foil, fin } from './formulaKit.js';
import { Shell, BOTH, PLASTIC, AMBER, TAIL, WHITE_LAMP, TINT, sides, lines, seam, handle, mirrors, glasshouse, person, seat, wheel, plate, cage } from './coachwork.js';

const CLOTH = 0x6d6a66, LEATHER = 0x7a3a22, CREAM = 0xf0e6cc, FLOOR = 0x17181a, CARBON = 0x1d1f22, INTERIOR = 0x232427;

/** The black inside, under the glass. */
const inside = (kit, body, x0, x1, half = 0.3) => kit.add(body.skin(x0, x1, -half, half, 0.012), FLOOR, true);
/** A round lamp on an end. */
export function lamp(kit, shell, way, y, k, r, color = WHITE_LAMP, rim = /** @type {any} */ (CHROME), finish = /** @type {any} */ (false)) {
  const [x, py, z] = shell.spot(way, y, k);
  kit.put([x + way * 0.01, py, z], new THREE.CylinderGeometry(r * 1.14, r * 1.2, 0.09, 26).rotateZ(-way * Math.PI / 2), rim, finish);
  kit.put([x + way * 0.045, py, z], new THREE.SphereGeometry(r, 20, 12).scale(0.42, 1, 1), color, 'glow');
}
/** Lamps that wrap round the corners of a tail. y: [low, high], k: how far across they start. */
function tails(kit, body, [y0, y1], k = 0.62, along = 0.16) {
  const x = body.x0;
  for (const s of BOTH) {
    kit.add(body.end(-1, y0, y1, s * k, s * 0.985, 0.014), TAIL, 'glow');
    kit.add(body.panel([[x, y0], [x + along, y0], [x + along - 0.02, y1], [x, y1]], s, 0.014), TAIL, 'glow');
  }
}
/** Small lamps and indicators on a cabin's nose: the big ones are on the engines. */
function noses(kit, body, [y0, y1], k = 0.5) {
  const x = body.x1;
  for (const s of BOTH) {
    kit.add(body.end(1, y0, y1, s * k, s * 0.93, 0.012), WHITE_LAMP, 'glow');
    kit.add(body.panel([[x - 0.14, y0], [x - 0.01, y0], [x - 0.01, y1], [x - 0.12, y1]], s, 0.012), AMBER, 'glow');
  }
}
/** Bonnet pins, a tow strap, an aerial: what a touring machine has in place of its hubcaps. */
function pins(kit, body, spots) {
  for (const [x, v] of spots) for (const s of BOTH) { const p = body.point(x, s * v, 0.01); kit.put(p, new THREE.CylinderGeometry(0.035, 0.035, 0.03, 10), CHROME); }
}
const racer = (kit, [x, y, z], accent) => kit.at(new THREE.Matrix4().makeTranslation(x, y, z).scale(new THREE.Vector3(0.86, 0.86, 0.86)), () => pilot(kit, [0, 0, 0], { suit: 0xe8e4d8, helmet: accent, visor: 0x14100c }));

/* ---------- Mabbott: the one you've parked next to three of today ---------- */

function regular(kit, { base, accent }, race = false) {
  const body = new Shell([
    [-1.78, -0.34, 0.2, 0.62, 0.66, 0.12, 0.1], [-1.66, -0.46, 0.25, 0.76, 0.79, 0.12, 0.12], [-1.2, -0.5, 0.27, 0.82, 0.85, 0.1, 0.12], [0.3, -0.5, 0.24, 0.83, 0.86, 0.1, 0.12],
    [1.1, -0.48, 0.18, 0.82, 0.83, 0.13, 0.12], [1.62, -0.44, 0.1, 0.77, 0.77, 0.14, 0.12], [1.8, -0.36, 0.03, 0.68, 0.68, 0.12, 0.1]], { bow: [0.05, 0.12] });
  const house = new Shell([
    [-1.72, 0.2, 0.26, 0.64, 0.62, 0.05, 0.01], [-1.6, 0.22, 0.6, 0.72, 0.62, 0.12, 0.01], [-1.42, 0.24, 0.88, 0.78, 0.62, 0.14, 0.01], [-1.1, 0.24, 0.95, 0.81, 0.64, 0.15, 0.01], [-0.3, 0.23, 0.98, 0.82, 0.66, 0.15, 0.01],
    [0.3, 0.22, 0.9, 0.82, 0.65, 0.14, 0.01], [0.75, 0.2, 0.56, 0.81, 0.68, 0.12, 0.01], [1.15, 0.14, 0.2, 0.76, 0.7, 0.05, 0.01]]);
  body.draw(kit, base, 'gloss', { to: 0.27, ...(race ? { color: accent, finish: 'gloss' } : {}) });
  inside(kit, body, -1.6, 1.05);
  glasshouse(kit, house, { color: base, roof: [-1.44, 0.28], posts: [[-1.72, -1.28, -1.12, -1.5], [-0.42, -0.3, -0.34, -0.44], [0.62, 0.7, 0.42, 0.36]] });
  lines(kit, body, [[-1.7, -0.03], [1.7, -0.1]], race ? 0.026 : 0.024, race ? accent : PLASTIC, race ? 'gloss' : true);
  seam(kit, body, [[0.86, 0.17], [0.84, -0.3], [0.7, -0.4], [-0.36, -0.4], [-0.37, 0.24]]);
  seam(kit, body, [[-0.36, -0.4], [-1.1, -0.4], [-1.24, -0.26], [-1.3, 0.24]]);
  handle(kit, body, -0.2, 0.13, PLASTIC, true); handle(kit, body, -1.02, 0.14, PLASTIC, true);
  mirrors(kit, house, 0.62, 0.32, race ? accent : base);
  noses(kit, body, [-0.1, 0.0], 0.45); tails(kit, body, [-0.08, 0.14]);
  kit.put([0.72, 0.2, 0], rounded(0.36, 0.2, 1.3, 0.05), INTERIOR, true);
  wheel(kit, [0.4, 0.36, 0.38]);
  if (race) {
    cage(kit, house, [-1.2, -0.35, 0.36]);
    seat(kit, [-0.12, 0.0, 0.38], 0.5, 0x15161a, { tall: 0.62 });
    racer(kit, [-0.14, 0.0, 0.38], accent);
    pins(kit, body, [[1.42, 0.2], [-1.66, 0.2]]);
    // A lip off the back of the roof, a strap to be dragged out by.
    kit.add(foil([[-1.24, 0.42, 0.965, -0.62, 0.07], [-1.24, 0.42, 0.965, 0.62, 0.07]]), accent, 'gloss');
    kit.put([1.9, -0.22, -0.4], rounded(0.16, 0.05, 0.1), 0xf0c020, true);
  } else {
    plate(kit, body, -1, 0.02); plate(kit, body, 1, -0.27);
    seat(kit, [-0.1, 0.0, -0.38], 0.5, CLOTH); seat(kit, [-0.1, 0.0, 0.38], 0.5, CLOTH); seat(kit, [-0.9, 0.0, 0], 1.26, CLOTH, { tall: 0.42 });
    person(kit, [-0.12, 0.0, 0.38], { shirt: 0x3f6f9a, hands: true }); person(kit, [-0.12, 0.0, -0.38], { shirt: 0xd9b44a, hair: 0x5a2a18, skin: 0xd8a47e });
    person(kit, [-0.92, 0.06, 0.34], { shirt: 0xc8503a, hair: 0x5a2a18, skin: 0xc48a62, size: 0.7 });
  }
}

/* ---------- Redline: low, wide and taut, a red line down the side ---------- */

/** Muscle over the corners: long low swellings, faired into the sides. */
const haunch = (kit, x, y, z, [l, h, w], color) => BOTH.forEach((s) => kit.put([x, y, s * z], new THREE.SphereGeometry(1, 30, 18).scale(l, h, w), color, 'gloss'));
/** A flat floor that sticks out under the nose and along the sills, a wing on swan necks, and fins under the tail. */
function raceFloor(kit, { front, back, half, y, wing, accent }) {
  kit.add(loft(sweep([[front - 0.8, 0.02, half - 0.02, 6, y], [front - 0.1, 0.02, half - 0.12, 4, y + 0.03], [front + 0.18, 0.02, half * 0.62, 3, y + 0.05]]), 28), CARBON, true);
  for (const s of BOTH) {
    kit.add(loft(sweep([[back + 0.5, 0.04, 0.04, 6, y], [back + 1.2, 0.05, 0.14, 6, y], [front - 1.2, 0.05, 0.14, 6, y], [front - 0.5, 0.04, 0.05, 6, y]]), 16).translate(0, 0, s * (half - 0.06)), CARBON, true);
    for (const z of [0.2, 0.42]) kit.put([back + 0.06, y + 0.1, s * z], rounded(0.42, 0.24, 0.025), CARBON, true);
    kit.put([wing[0] - 0.26, wing[1] - 0.04, s * (half - 0.02)], rounded(0.56, 0.28, 0.025), accent, 'gloss');
    tube(kit, [[wing[0] + 0.3, wing[2], s * 0.4], [wing[0] + 0.24, wing[1] - 0.02, s * 0.4], [wing[0] + 0.06, wing[1] + 0.1, s * 0.4], [wing[0] - 0.12, wing[1] + 0.03, s * 0.4]], 0.028, STEEL, false);
  }
  kit.add(foil([[wing[0], 0.42, wing[1], 0.03 - half, 0.09], [wing[0], 0.42, wing[1], half - 0.03, 0.09]]), CARBON, true);
  kit.add(foil([[wing[0] - 0.36, 0.16, wing[1] + 0.07, 0.03 - half, 0.08], [wing[0] - 0.36, 0.16, wing[1] + 0.07, half - 0.03, 0.08]]), accent, 'gloss');
}

function bonus(kit, { base, accent }, race = false) {
  const body = new Shell([
    [-2.1, -0.28, 0.17, 0.68, 0.68, 0.1, 0.1], [-1.95, -0.42, 0.21, 0.8, 0.8, 0.12, 0.12], [-1.3, -0.5, 0.2, 0.84, 0.86, 0.14, 0.12], [-0.3, -0.52, 0.15, 0.81, 0.83, 0.12, 0.12],
    [0.8, -0.5, 0.11, 0.83, 0.84, 0.15, 0.12], [1.6, -0.46, 0.0, 0.8, 0.8, 0.18, 0.12], [2.0, -0.4, -0.1, 0.68, 0.68, 0.14, 0.08], [2.1, -0.36, -0.14, 0.6, 0.6, 0.1, 0.06]], { bow: [0.06, 0.2] });
  const house = new Shell([
    [-1.78, 0.17, 0.215, 0.58, 0.54, 0.05, 0.01], [-1.3, 0.18, 0.41, 0.66, 0.54, 0.12, 0.01], [-0.7, 0.17, 0.66, 0.73, 0.55, 0.15, 0.01], [-0.15, 0.15, 0.78, 0.76, 0.57, 0.15, 0.01],
    [0.25, 0.13, 0.74, 0.77, 0.58, 0.14, 0.01], [0.8, 0.1, 0.42, 0.77, 0.64, 0.12, 0.01], [1.28, 0.05, 0.1, 0.72, 0.66, 0.05, 0.01]]);
  body.draw(kit, base, 'gloss', { to: 0.2, color: race ? CARBON : PLASTIC });
  haunch(kit, -1.32, 0.0, 0.67, race ? [0.72, 0.31, 0.31] : [0.72, 0.29, 0.25], base); haunch(kit, 1.2, -0.12, 0.62, race ? [0.7, 0.27, 0.34] : [0.7, 0.26, 0.28], base);
  inside(kit, body, -1.5, 1.15);
  glasshouse(kit, house, { color: base, roof: [-0.72, 0.18], posts: [[-1.78, -1.12, -0.86, -1.1], [-0.66, -0.52, -0.5, -0.62]] });
  lines(kit, body, [[-0.72, -0.13], [0.62, -0.17]], race ? 0.024 : 0.017, accent, 'gloss');
  seam(kit, body, [[0.66, 0.1], [0.68, -0.24], [0.56, -0.4], [-0.6, -0.4], [-0.68, -0.2], [-0.62, 0.17]]);
  handle(kit, body, -0.42, 0.05, base, 'gloss');
  mirrors(kit, house, 0.68, 0.2, race ? accent : base);
  // One lamp right across the tail, with the red line run on under it.
  kit.add(body.end(-1, 0.02, 0.1, -0.97, 0.97, 0.014), TAIL, 'glow');
  // Lamps set back in the wings, and one wide mouth.
  for (const s of BOTH) { kit.put([1.72, -0.07, s * 0.63], new THREE.SphereGeometry(0.13, 18, 12).scale(1.5, 0.62, 1), WHITE_LAMP, 'glow'); }
  kit.add(body.end(1, -0.33, -0.2, -0.72, 0.72, 0.008), BLACK, true); kit.add(body.end(1, -0.27, -0.255, -0.72, 0.72, 0.02), accent, 'gloss');
  kit.put([0.82, 0.13, 0], rounded(0.4, 0.18, 1.25, 0.05), INTERIOR, true);
  wheel(kit, [0.44, 0.24, 0.37]);
  // Down here people sit with their legs straight out.
  if (race) {
    cage(kit, house, [-0.75, -0.2, 0.3]);
    seat(kit, [-0.16, -0.16, 0.36], 0.5, 0x15161a, { tall: 0.6 }); racer(kit, [-0.18, -0.2, 0.36], accent);
    pins(kit, body, [[1.5, 0.16], [-1.9, 0.16]]);
    raceFloor(kit, { front: 2.18, back: -2.1, half: 0.96, y: -0.47, wing: [-1.8, 0.66, 0.18], accent });
    for (const s of BOTH) for (let i = 0; i < 4; i++) kit.put([1.05 + i * 0.13, 0.13 - i * 0.012, s * 0.62], rounded(0.06, 0.05, 0.3).rotateZ(-0.5), BLACK, true);
  } else {
    plate(kit, body, -1, -0.12);
    kit.add(foil([[-1.86, 0.3, 0.235, -0.68, 0.07], [-1.86, 0.3, 0.235, 0.68, 0.07]]), base, 'gloss');
    for (const s of BOTH) { seat(kit, [-0.16, -0.14, s * 0.36], 0.5, 0x8a2a22); seat(kit, [-0.82, -0.02, s * 0.3], 0.42, 0x8a2a22, { tall: 0.3, head: false }); }
    person(kit, [-0.18, -0.16, 0.36], { shirt: 0x2f3338, hands: true, skin: 0x8a5a3a }); person(kit, [-0.18, -0.16, -0.36], { shirt: 0xe0d8c8, hair: 0x14100e, skin: 0x8a5a3a });
  }
}

/** Two seats, right at the front of a body that is mostly tail: the big engines need something heavy to pull. */
function alibi(kit, { base, accent }) {
  const body = new Shell([
    [-2.0, -0.26, 0.12, 0.76, 0.74, 0.08, 0.08], [-1.85, -0.42, 0.18, 0.88, 0.86, 0.1, 0.1], [-1.1, -0.5, 0.18, 0.88, 0.88, 0.14, 0.12], [-0.1, -0.52, 0.08, 0.82, 0.82, 0.14, 0.12],
    [0.7, -0.5, 0.02, 0.84, 0.84, 0.16, 0.12], [1.5, -0.46, -0.1, 0.8, 0.8, 0.16, 0.1], [2.0, -0.4, -0.22, 0.62, 0.62, 0.1, 0.06], [2.12, -0.37, -0.26, 0.52, 0.52, 0.06, 0.04]], { bow: [0.05, 0.22] });
  const house = new Shell([
    [-1.7, 0.16, 0.2, 0.5, 0.44, 0.04, 0.01], [-1.1, 0.16, 0.36, 0.58, 0.44, 0.1, 0.01], [-0.5, 0.11, 0.57, 0.68, 0.48, 0.14, 0.01], [0.0, 0.07, 0.66, 0.74, 0.5, 0.15, 0.01],
    [0.35, 0.04, 0.6, 0.75, 0.52, 0.14, 0.01], [0.9, -0.01, 0.27, 0.74, 0.58, 0.1, 0.01], [1.35, -0.08, -0.03, 0.68, 0.6, 0.04, 0.01]]);
  body.draw(kit, base, 'gloss', { to: 0.2, color: CARBON });
  haunch(kit, -1.2, -0.02, 0.72, [0.8, 0.33, 0.29], base); haunch(kit, 1.15, -0.2, 0.66, [0.76, 0.25, 0.29], base);
  inside(kit, body, -0.7, 1.2);
  glasshouse(kit, house, { color: base, roof: [-0.42, 0.22], posts: [[-1.7, -0.62, -0.36, -0.7]] });
  // Slats over the back window: there is nothing behind you worth seeing.
  for (let i = 0; i < 6; i++) { const x = -0.62 - i * 0.15, w = house.wide(x, house.top(x) - 0.04) * 0.86; kit.put([x, house.top(x) + 0.035, 0], rounded(0.15, 0.018, w * 2).rotateZ(0.12), base, 'gloss'); }
  lines(kit, body, [[-0.5, -0.17], [0.5, -0.21]], 0.02, accent, 'gloss');
  seam(kit, body, [[0.62, 0.02], [0.66, -0.26], [0.54, -0.4], [-0.42, -0.4], [-0.5, -0.2], [-0.44, 0.1]]);
  handle(kit, body, -0.28, -0.03, CARBON, true);
  mirrors(kit, house, 0.72, 0.12, base);
  // A deep mouth behind each door, feeding nothing. The engines are out in front.
  for (const s of BOTH) {
    kit.add(body.panel([[-0.78, -0.28], [-0.52, -0.3], [-0.5, -0.02], [-0.72, 0.04]], s, 0.012), BLACK, true);
    kit.put([1.74, -0.17, s * 0.62], new THREE.SphereGeometry(0.12, 18, 12).scale(1.9, 0.5, 1), WHITE_LAMP, 'glow');
    for (const z of [0.5, 0.74]) lamp(kit, body, -1, 0.0, s * z, 0.072, TAIL, BLACK, true);
    kit.put([-2.08, -0.28, s * 0.16], new THREE.CylinderGeometry(0.075, 0.075, 0.16, 16).rotateZ(Math.PI / 2), CHROME); kit.put([-2.165, -0.28, s * 0.16], discX(0.058, 14).rotateY(Math.PI), BLACK, true);
  }
  kit.add(body.end(-1, -0.085, 0.09, -0.36, 0.36, 0.01), CARBON, true); kit.add(body.end(-1, -0.004, 0.01, -0.36, 0.36, 0.02), accent, 'gloss');
  kit.add(body.end(1, -0.36, -0.29, -0.8, 0.8, 0.01), BLACK, true);
  kit.add(foil([[-1.66, 0.4, 0.3, -0.72, 0.06], [-1.6, 0.42, 0.34, 0, 0.06], [-1.66, 0.4, 0.3, 0.72, 0.06]]), base, 'gloss'); for (const s of BOTH) kit.put([-1.86, 0.22, s * 0.6], rounded(0.2, 0.14, 0.03), base, 'gloss');
  plate(kit, body, -1, -0.17);
  kit.put([0.9, 0.0, 0], rounded(0.4, 0.16, 1.2, 0.05), INTERIOR, true); wheel(kit, [0.5, 0.13, 0.34]);
  for (const s of BOTH) seat(kit, [-0.06, -0.26, s * 0.34], 0.48, 0x8a2a22);
  person(kit, [-0.1, -0.29, 0.34], { shirt: 0xe8e4d8, hands: true, hair: 0x14100e, skin: 0xc48a62 });
}

/* ---------- Wintermere: long, low and unhurried ---------- */

function weekday(kit, { base, accent }) {
  const body = new Shell([
    [-2.45, -0.3, 0.12, 0.6, 0.62, 0.14, 0.1], [-2.28, -0.44, 0.2, 0.76, 0.77, 0.16, 0.12], [-1.6, -0.5, 0.26, 0.86, 0.88, 0.14, 0.12], [-0.4, -0.52, 0.25, 0.87, 0.89, 0.1, 0.12],
    [1.0, -0.5, 0.21, 0.87, 0.88, 0.14, 0.12], [1.95, -0.46, 0.15, 0.8, 0.8, 0.2, 0.14], [2.25, -0.38, 0.08, 0.68, 0.68, 0.18, 0.12]], { bow: [0.08, 0.14] });
  const house = new Shell([
    [-1.86, 0.22, 0.27, 0.68, 0.62, 0.05, 0.01], [-1.5, 0.24, 0.64, 0.76, 0.6, 0.14, 0.01], [-1.15, 0.24, 0.9, 0.81, 0.62, 0.17, 0.01], [-0.5, 0.24, 0.97, 0.83, 0.65, 0.17, 0.01], [0.2, 0.23, 0.95, 0.83, 0.65, 0.16, 0.01],
    [0.55, 0.21, 0.78, 0.82, 0.66, 0.14, 0.01], [0.95, 0.18, 0.44, 0.8, 0.68, 0.1, 0.01], [1.25, 0.14, 0.19, 0.76, 0.7, 0.05, 0.01]]);
  body.draw(kit, base, 'gloss', { to: 0.2, color: base });
  inside(kit, body, -1.7, 1.15);
  glasshouse(kit, house, { color: base, roof: [-1.16, 0.24], roofColor: CREAM, posts: [[-1.86, -1.38, -1.14, -1.42], [-0.36, -0.25, -0.29, -0.38], [0.74, 0.82, 0.5, 0.44]] });
  // Lined out by hand, as the sleeping cars were: a cream waist, a brass line either side, and bright trim under the glass.
  sides(kit, body, [[-2.3, 0.04], [2.05, -0.1], [2.05, -0.01], [-2.3, 0.13]], CREAM, 'gloss', 0.007, 30);
  lines(kit, body, [[-2.32, 0.03], [2.06, -0.105]], 0.011, BRASS, false); lines(kit, body, [[-2.32, 0.14], [2.06, -0.005]], 0.011, BRASS, false);
  lines(kit, house, [[-1.6, 0.262], [-0.4, 0.262], [1.0, 0.205]], 0.016, CHROME, false, 0.012);
  lines(kit, body, [[-2.2, -0.36], [1.9, -0.36]], 0.02, CHROME, false);
  tube(kit, Array.from({ length: 13 }, (_, i) => { const k = -1 + i / 6, p = body.spot(-1, -0.14, k * 0.98, 0.05); return p; }), 0.04, CHROME, false);
  tube(kit, Array.from({ length: 13 }, (_, i) => { const k = -1 + i / 6, p = body.spot(1, -0.24, k * 0.98, 0.04); return p; }), 0.035, CHROME, false);
  seam(kit, body, [[0.92, 0.19], [0.9, -0.3], [0.78, -0.41], [-0.3, -0.42], [-0.3, 0.25]]); seam(kit, body, [[-0.3, -0.42], [-1.2, -0.41], [-1.36, -0.26], [-1.42, 0.25]]);
  handle(kit, body, -0.14, 0.17); handle(kit, body, -1.16, 0.19);
  mirrors(kit, house, 0.76, 0.3, CHROME, false);
  // Curtains in the back, a reading lamp, tall narrow tail lamps.
  for (const s of BOTH) {
    for (const [x, w] of [[-1.24, 0.1], [-0.46, 0.08]]) { const p = house.point(x, house.round(x, 0.5, s), -0.05); kit.put([p[0], 0.52, p[2]], rounded(w, 0.46, 0.05).rotateX(-s * 0.32), 0xb23a3a, true); }
    kit.put([-0.62, 0.78, s * 0.56], new THREE.SphereGeometry(0.05, 12, 8), 0xffd890, 'glow');
    lampTall(kit, body, s);
  }
  for (const s of BOTH) lamp(kit, body, 1, -0.08, s * 0.66, 0.085);
  plate(kit, body, -1, 0.0); plate(kit, body, 1, -0.3);
  kit.put([0.82, 0.2, 0], rounded(0.36, 0.2, 1.35, 0.05), LEATHER, true);
  kit.put([0.66, 0.29, 0], rounded(0.05, 0.05, 1.2), 0x8a5528, true);
  wheel(kit, [0.46, 0.36, 0.38]);
  for (const s of BOTH) seat(kit, [0.06, 0.0, s * 0.38], 0.56, CREAM); seat(kit, [-1.0, 0.0, 0], 1.34, CREAM, { tall: 0.5 });
  person(kit, [0.04, 0.0, 0.38], { shirt: 0x24303e, hands: true, hair: 0x9a9a98 });
  person(kit, [-1.02, 0.02, -0.36], { shirt: 0x7a3a5a, hair: 0xc8c4bc, skin: 0xd8a47e });
  // A small bright grille, to match the big ones in front.
  kit.add(body.end(1, -0.2, 0.0, -0.3, 0.3, 0.01), CHROME); kit.add(body.end(1, -0.18, -0.02, -0.27, 0.27, 0.02), BLACK, true); for (let i = -4; i <= 4; i++) kit.add(body.end(1, -0.18, -0.02, i * 0.06 - 0.012, i * 0.06 + 0.012, 0.032, 2), CHROME);
  tube(kit, [body.point(1.3, 0, 0.012), body.point(1.7, 0, 0.012), body.point(2.2, 0, 0.012)], 0.014, CHROME, false);
}
function lampTall(kit, body, s) {
  kit.add(body.end(-1, -0.04, 0.05, s * 0.68, s * 0.97, 0.03), CHROME);
  kit.add(body.end(-1, -0.03, 0.04, s * 0.7, s * 0.95, 0.04), TAIL, 'glow');
}

/* ---------- Nettle: small, wide-eyed, engines tucked in close ---------- */

function fidget(kit, { base, accent }) {
  const body = new Shell([
    [-1.42, -0.3, 0.12, 0.58, 0.58, 0.18, 0.14], [-1.28, -0.44, 0.2, 0.74, 0.74, 0.2, 0.16], [-0.8, -0.5, 0.24, 0.83, 0.82, 0.18, 0.18], [0.2, -0.5, 0.2, 0.83, 0.82, 0.16, 0.18],
    [0.8, -0.47, 0.13, 0.8, 0.77, 0.2, 0.18], [1.2, -0.4, 0.02, 0.68, 0.66, 0.2, 0.16], [1.38, -0.3, -0.06, 0.52, 0.5, 0.14, 0.12]], { bow: [0.08, 0.14] });
  const house = new Shell([
    [-1.34, 0.16, 0.24, 0.58, 0.52, 0.06, 0.01], [-1.22, 0.18, 0.56, 0.66, 0.52, 0.16, 0.01], [-1.02, 0.2, 0.83, 0.73, 0.55, 0.2, 0.01], [-0.6, 0.2, 0.94, 0.77, 0.57, 0.2, 0.01], [0.0, 0.18, 0.93, 0.78, 0.58, 0.2, 0.01],
    [0.35, 0.16, 0.74, 0.77, 0.58, 0.17, 0.01], [0.66, 0.14, 0.42, 0.74, 0.6, 0.1, 0.01], [0.88, 0.1, 0.14, 0.7, 0.62, 0.05, 0.01]]);
  body.draw(kit, base, 'gloss', { to: 0.2 });
  inside(kit, body, -1.2, 0.82);
  glasshouse(kit, house, { color: base, roof: [-1.05, 0.02], roofColor: accent, thin: 0.52, posts: [[-1.34, -0.92, -0.8, -1.12], [-0.44, -0.3, -0.32, -0.42]] });
  // Two fat stripes over the lot.
  for (const s of BOTH) { kit.add(body.skin(0.85, 1.38, s * 0.06, s * 0.16, 0.01, 14, 6), accent, 'gloss'); }
  lines(kit, body, [[-1.3, -0.14], [1.2, -0.2]], 0.03, PLASTIC, true);
  seam(kit, body, [[0.66, 0.14], [0.64, -0.26], [0.5, -0.4], [-0.36, -0.4], [-0.44, -0.2], [-0.4, 0.21]]);
  handle(kit, body, -0.24, 0.06, PLASTIC, true);
  mirrors(kit, house, 0.46, 0.3, accent, 'gloss', 1.05);
  for (const s of BOTH) { lamp(kit, body, -1, -0.06, s * 0.66, 0.095, TAIL, PLASTIC, true); lamp(kit, body, 1, -0.17, s * 0.62, 0.075, WHITE_LAMP); }
  plate(kit, body, -1, -0.08); plate(kit, body, 1, -0.28);
  // A pipe out of the middle of the back that does nothing whatever.
  kit.put([-1.5, -0.33, 0], new THREE.CylinderGeometry(0.07, 0.07, 0.16, 16).rotateZ(Math.PI / 2), CHROME); kit.put([-1.585, -0.33, 0], discX(0.05, 14).rotateY(Math.PI), BLACK, true);
  kit.add(foil([[-0.88, 0.34, 0.9, -0.48, 0.08], [-0.88, 0.34, 0.9, 0.48, 0.08]]), base, 'gloss');
  kit.put([0.52, 0.16, 0], rounded(0.28, 0.18, 1.2, 0.05), INTERIOR, true); wheel(kit, [0.26, 0.32, 0.34]);
  for (const s of BOTH) seat(kit, [-0.16, -0.02, s * 0.35], 0.46, new THREE.Color(accent).getHex()); seat(kit, [-0.8, -0.02, 0], 1.05, INTERIOR, { tall: 0.4 });
  person(kit, [-0.18, -0.03, 0.35], { shirt: 0x2a8a8a, hands: true, hair: 0xb04a20, skin: 0xe0b08a });
}

function elope(kit, { base, accent }) {
  const body = new Shell([
    [-1.72, -0.28, 0.04, 0.5, 0.52, 0.14, 0.12], [-1.55, -0.42, 0.13, 0.7, 0.7, 0.18, 0.16], [-0.95, -0.5, 0.23, 0.83, 0.83, 0.2, 0.18], [-0.2, -0.5, 0.15, 0.81, 0.81, 0.13, 0.18],
    [0.6, -0.48, 0.15, 0.82, 0.81, 0.2, 0.18], [1.2, -0.42, 0.04, 0.72, 0.7, 0.2, 0.16], [1.58, -0.3, -0.08, 0.5, 0.48, 0.14, 0.12]], { bow: [0.1, 0.16] });
  body.draw(kit, base, 'gloss', { to: 0.15 });
  // The hole two people sit in, padded all round.
  kit.add(body.skin(-0.72, 0.34, -0.37, 0.37, 0.01, 24, 24), FLOOR, true);
  const rim = [];
  for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2, x = -0.19 + 0.55 * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.55, v = 0.375 * Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.55; rim.push(body.point(x, v, 0.012)); }
  tube(kit, rim, 0.034, LEATHER, true, 8);
  seam(kit, body, [[0.4, 0.13], [0.38, -0.26], [0.26, -0.38], [-0.44, -0.38], [-0.5, -0.2], [-0.5, 0.15]]);
  handle(kit, body, -0.32, 0.02);
  lines(kit, body, [[-1.6, -0.12], [-0.2, -0.17], [1.4, -0.2]], 0.014, CHROME, false);
  // A screen in a bright frame, laid back a little; the hood folded away behind.
  const top = (z) => [0.24 - 0.1 * (z / 0.66) ** 2, 0.62 - 0.05 * (z / 0.66) ** 2, z * 0.94], foot = (z) => [0.6 - 0.2 * (z / 0.66) ** 2, 0.17 - 0.03 * (z / 0.66) ** 2, z * 1.04];
  const pane = []; for (let i = 0; i <= 14; i++) pane.push(-0.66 + 1.32 * i / 14);
  for (let i = 0; i < 14; i++) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...foot(pane[i]), ...foot(pane[i + 1]), ...top(pane[i + 1]), ...top(pane[i])], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); kit.add(g, 0x9fc3c8, 'glass'); }
  tube(kit, [foot(-0.66), ...pane.map(top), foot(0.66)], 0.024, CHROME, false, 8);
  kit.add(loft(sweep([[-1.02, 0.03, 0.5, 3, 0.25], [-0.9, 0.085, 0.64, 3, 0.27], [-0.76, 0.03, 0.66, 3, 0.25]]), 24), accent, true);
  mirrors(kit, body, 0.42, 0.12, base, 'gloss', 0.95);
  // Two cases on a rack, strapped, packed in a hurry.
  for (const z of [-0.36, 0, 0.36]) kit.rod([-1.05, 0.26, z], [-1.62, 0.17, z], 0.015, CHROME);
  kit.put([-1.3, 0.35, 0.06], rounded(0.42, 0.2, 0.84, 0.04).rotateZ(0.15), LEATHER, true); kit.put([-1.28, 0.52, -0.04], rounded(0.32, 0.14, 0.56, 0.03).rotateZ(0.15).rotateY(0.12), 0x3f6f6a, true);
  for (const z of [-0.16, 0.24]) kit.put([-1.3, 0.4, z], rounded(0.45, 0.32, 0.035).rotateZ(0.15), 0x2c1810, true);
  for (const s of BOTH) { lamp(kit, body, -1, -0.09, s * 0.64, 0.08, TAIL); lamp(kit, body, 1, -0.18, s * 0.6, 0.07); }
  plate(kit, body, -1, -0.17); plate(kit, body, 1, -0.27);
  kit.put([0.4, 0.13, 0], rounded(0.2, 0.16, 1.24, 0.05), base, 'gloss'); wheel(kit, [0.22, 0.28, 0.35]);
  for (const s of BOTH) seat(kit, [-0.28, -0.1, s * 0.35], 0.5, CREAM, { head: false, tall: 0.5 });
  person(kit, [-0.3, -0.12, 0.35], { shirt: 0xe8e2d2, hands: true, hair: 0x14100e, skin: 0x8a5a3a });
  person(kit, [-0.3, -0.12, -0.35], { shirt: 0x3a8a9a, hair: 0xc88a3a, skin: 0xe0b08a });
  // Somebody's scarf.
  kit.at(new THREE.Matrix4().makeTranslation(-0.42, 0.48, -0.33), () => { tube(kit, [[0.1, 0, 0], [-0.2, 0.05, 0.02], [-0.45, 0.02, -0.05], [-0.7, 0.09, 0.0]], 0.035, 0xd8342a, true); });
}

/* ---------- Sixpenny: round, upright, like something you would plug in ---------- */

function errand(kit, { base, accent }) {
  const body = new Shell([
    [-1.1, -0.34, 0.1, 0.5, 0.5, 0.2, 0.18], [-0.98, -0.46, 0.18, 0.64, 0.63, 0.22, 0.2], [-0.5, -0.52, 0.2, 0.75, 0.73, 0.18, 0.22], [0.3, -0.52, 0.18, 0.75, 0.73, 0.18, 0.22],
    [0.8, -0.46, 0.12, 0.66, 0.64, 0.2, 0.2], [1.02, -0.36, 0.04, 0.5, 0.49, 0.18, 0.16]], { bow: [0.12, 0.16] });
  const house = new Shell([
    [-1.0, 0.13, 0.26, 0.5, 0.44, 0.08, 0.01], [-0.9, 0.16, 0.66, 0.6, 0.45, 0.2, 0.01], [-0.66, 0.18, 0.98, 0.69, 0.5, 0.27, 0.01], [-0.2, 0.18, 1.08, 0.71, 0.53, 0.28, 0.01], [0.25, 0.16, 1.0, 0.7, 0.52, 0.27, 0.01],
    [0.56, 0.14, 0.72, 0.66, 0.5, 0.2, 0.01], [0.76, 0.11, 0.38, 0.62, 0.5, 0.12, 0.01], [0.88, 0.08, 0.12, 0.58, 0.52, 0.04, 0.01]]);
  body.draw(kit, base, 'gloss', { to: 0.24, color: CREAM, finish: 'gloss' });
  inside(kit, body, -0.95, 0.8, 0.34);
  glasshouse(kit, house, { color: CREAM, roof: [-0.68, 0.26], thin: 0.53, posts: [[-1.0, -0.66, -0.52, -0.8], [0.46, 0.53, 0.34, 0.28]] });
  // Bright trim round the waist, like the band on a kettle, and one wide door that slides.
  lines(kit, body, [[-1.04, -0.2], [0.96, -0.2]], 0.022, CHROME, false);
  for (const way of [1, -1]) tube(kit, Array.from({ length: 11 }, (_, i) => body.spot(way, way > 0 ? -0.2 : -0.19, -0.98 + i * 0.196, 0.012)), 0.022, CHROME, false);
  seam(kit, body, [[0.5, 0.15], [0.52, -0.3], [0.4, -0.42], [-0.44, -0.42], [-0.54, -0.3], [-0.52, 0.19]]);
  lines(kit, body, [[-0.56, 0.06], [-0.98, 0.06]], 0.012, STEEL, false);
  for (const s of BOTH) { const p = body.point(0.32, body.round(0.32, 0.02, s), 0.04); kit.put(p, new THREE.CylinderGeometry(0.07, 0.07, 0.05, 18).rotateX(Math.PI / 2), CHROME); kit.put([p[0], p[1], p[2] + s * 0.03], rounded(0.1, 0.02, 0.02), PLASTIC, true); }
  mirrors(kit, house, 0.5, 0.34, base, 'gloss', 0.95);
  for (const s of BOTH) { lamp(kit, body, 1, -0.06, s * 0.66, 0.08); lamp(kit, body, -1, 0.0, s * 0.68, 0.07, TAIL); }
  plate(kit, body, -1, -0.08); plate(kit, body, 1, -0.28);
  kit.put([0.52, 0.14, 0], rounded(0.22, 0.16, 1.0, 0.05), base, true); wheel(kit, [0.3, 0.3, 0.3]);
  // Two seats, one of them for the shopping.
  for (const s of BOTH) seat(kit, [-0.16, 0.02, s * 0.31], 0.44, 0xd8683a, { tall: 0.5 });
  person(kit, [-0.18, 0.03, 0.31], { shirt: 0xe0b040, hands: true, hair: 0xb8b4ac, skin: 0xd8a47e });
  kit.put([-0.12, 0.26, -0.31], rounded(0.3, 0.34, 0.24, 0.02), 0xb98a58, true);
  kit.rod([-0.16, 0.4, -0.3], [-0.05, 0.72, -0.26], 0.035, 0xd8b070, true); kit.put([-0.16, 0.45, -0.38], new THREE.SphereGeometry(0.075, 10, 8), 0x4a9a3a, true); kit.put([-0.06, 0.45, -0.36], new THREE.SphereGeometry(0.06, 10, 8), 0xc8301e, true);
}

function ticket(kit, { base, accent }) {
  const body = new Shell([
    [-1.6, -0.3, 0.08, 0.3, 0.3, 0.14, 0.12], [-1.4, -0.44, 0.17, 0.42, 0.42, 0.18, 0.16], [-0.7, -0.52, 0.2, 0.52, 0.52, 0.16, 0.18], [0.5, -0.52, 0.16, 0.52, 0.52, 0.16, 0.18],
    [1.2, -0.44, 0.06, 0.42, 0.41, 0.18, 0.16], [1.56, -0.32, -0.05, 0.28, 0.27, 0.12, 0.1]], { bow: [0.12, 0.16] });
  const house = new Shell([
    [-1.42, 0.12, 0.2, 0.32, 0.28, 0.05, 0.01], [-1.15, 0.16, 0.66, 0.41, 0.32, 0.18, 0.01], [-0.8, 0.18, 0.96, 0.47, 0.37, 0.22, 0.01], [-0.2, 0.18, 1.0, 0.49, 0.38, 0.22, 0.01], [0.35, 0.15, 0.95, 0.49, 0.37, 0.22, 0.01],
    [0.75, 0.12, 0.62, 0.46, 0.36, 0.17, 0.01], [1.05, 0.07, 0.3, 0.43, 0.36, 0.1, 0.01], [1.25, 0.03, 0.07, 0.38, 0.34, 0.03, 0.01]]);
  body.draw(kit, base, 'gloss', { to: 0.24, color: CREAM, finish: 'gloss' });
  inside(kit, body, -1.3, 1.1, 0.33);
  glasshouse(kit, house, { color: CREAM, roof: [-0.84, 0.36], thin: 0.54, posts: [[-1.42, -1.02, -0.84, -1.1], [-0.2, -0.1, -0.12, -0.2], [0.72, 0.78, 0.54, 0.48]] });
  lines(kit, body, [[-1.52, -0.18], [1.46, -0.2]], 0.02, CHROME, false);
  seam(kit, body, [[0.8, 0.11], [0.78, -0.3], [0.66, -0.42], [-0.05, -0.42], [-0.15, -0.3], [-0.15, 0.18]]); seam(kit, body, [[-0.15, -0.3], [-0.25, -0.42], [-0.9, -0.42], [-1.02, -0.26], [-1.04, 0.17]]);
  handle(kit, body, 0.04, 0.06); handle(kit, body, -0.8, 0.08);
  mirrors(kit, house, 0.7, 0.3, base, 'gloss', 0.95);
  // Stubby outriggers to park on: it is no wider than a doorway otherwise.
  for (const s of BOTH) { kit.add(foil([[-0.45, 0.42, -0.4, s * 0.46, 0.1], [-0.55, 0.32, -0.46, s * 0.76, 0.1]]), CREAM, 'gloss'); kit.put([-0.72, -0.47, s * 0.8], new THREE.CapsuleGeometry(0.075, 0.3, 5, 14).rotateZ(Math.PI / 2), base, 'gloss'); }
  lamp(kit, body, 1, -0.14, 0, 0.11); lamp(kit, body, -1, 0.02, 0, 0.08, TAIL);
  plate(kit, body, -1, -0.16); 
  for (const s of BOTH) kit.add(body.panel([[1.36, -0.12], [1.5, -0.12], [1.5, -0.05], [1.38, -0.05]], s, 0.012), AMBER, 'glow');
  kit.put([0.82, 0.12, 0], rounded(0.22, 0.16, 0.66, 0.05), base, true); wheel(kit, [0.6, 0.28, 0]);
  seat(kit, [0.14, 0.0, 0], 0.5, 0x3a7a8a); seat(kit, [-0.66, 0.02, 0], 0.5, 0x3a7a8a);
  person(kit, [0.12, 0.01, 0], { shirt: 0x54585e, hands: true, hair: 0x2a1a10 }); person(kit, [-0.68, 0.03, 0], { shirt: 0xb84a5a, hair: 0x14100e, skin: 0x8a5a3a });
  // The morning paper.
  kit.put([-0.36, 0.42, 0], rounded(0.02, 0.26, 0.36).rotateZ(0.35), 0xe8e4d8, true);
}

/* ---------- Tuckwell & Daughter: a tall, tidy box ---------- */

const tallBody = () => new Shell([
  [-1.86, -0.44, 0.3, 0.76, 0.78, 0.08, 0.1], [-1.78, -0.52, 0.32, 0.86, 0.88, 0.08, 0.12], [-1.2, -0.54, 0.32, 0.88, 0.9, 0.06, 0.12], [0.9, -0.54, 0.26, 0.88, 0.9, 0.08, 0.12],
  [1.4, -0.48, 0.12, 0.82, 0.83, 0.16, 0.12], [1.68, -0.38, -0.02, 0.66, 0.66, 0.16, 0.1]], { bow: [0.03, 0.12] });
const tallHouse = () => new Shell([
  [-1.8, 0.28, 1.22, 0.84, 0.66, 0.14, 0.01], [-1.74, 0.3, 1.3, 0.88, 0.76, 0.18, 0.01], [-1.4, 0.3, 1.34, 0.88, 0.77, 0.18, 0.01], [0.1, 0.27, 1.34, 0.88, 0.77, 0.18, 0.01], [0.5, 0.25, 1.24, 0.88, 0.76, 0.18, 0.01],
  [0.86, 0.22, 0.86, 0.87, 0.75, 0.16, 0.01], [1.14, 0.18, 0.44, 0.84, 0.74, 0.1, 0.01], [1.3, 0.12, 0.17, 0.8, 0.74, 0.04, 0.01]], { bow: [0.03, 0] });

function tuckwell(kit, { base, accent }, van) {
  const body = tallBody(), house = tallHouse();
  body.draw(kit, base, 'gloss', { to: 0.2 });
  inside(kit, body, van ? 0.0 : -1.7, 1.15, 0.32);
  const windows = van ? [[-1.8, 0.08, 0.06, -1.8], [0.84, 0.92, 0.66, 0.6]] : [[-1.8, -1.68, -1.68, -1.8], [-0.98, -0.88, -0.88, -0.98], [-0.02, 0.1, 0.08, -0.04], [0.84, 0.92, 0.66, 0.6]];
  glasshouse(kit, house, { color: accent, roof: [-1.8, 0.46], posts: windows, thin: 0.52 });
  // The tail: two tall doors on the van, a big window on the other.
  const back = (y0, y1, k0, k1, lift, color, finish) => kit.add(house.end(-1, y0, y1, k0, k1, lift), color, finish);
  if (van) { back(0.28, 1.2, -1, 1, 0.004, accent, 'gloss'); for (const s of BOTH) back(0.62, 1.0, s * 0.12, s * 0.8, 0.014, 0x1a2830, true); kit.rod([-1.86, -0.1, 0], [-1.86, 1.18, 0], 0.01, 0x141414, true); kit.put([-1.88, 0.42, 0.08], rounded(0.03, 0.16, 0.03), CHROME); }
  else {
    back(0.28, 0.42, -1, 1, 0.004, accent, 'gloss'); back(1.06, 1.22, -1, 1, 0.004, accent, 'gloss'); for (const s of BOTH) back(0.28, 1.22, s * 0.82, s, 0.004, accent, 'gloss');
    back(0.42, 1.06, -0.82, 0.82, 0, TINT, 'glass');
  }
  // The crown of the tail.
  kit.add(house.skin(-1.8, -1.74, -0.46, 0.46, 0.012, 4, 24), accent, 'gloss');
  lines(kit, body, [[-1.78, 0.2], [0.9, 0.17], [1.56, -0.02]], 0.016, van ? BRASS : CHROME, false);
  // A cab door in front, a wide one that slides behind it on a rail.
  const edge = van ? 0.12 : 0.06;
  seam(kit, body, [[1.0, 0.23], [0.98, -0.32], [0.86, -0.43], [edge + 0.04, -0.43], [edge, 0.26]]);
  seam(kit, body, [[edge, -0.43], [-0.9, -0.43], [-0.94, 0.3]]); seam(kit, house, [[edge, 0.3], [edge, 1.12]]); if (!van) seam(kit, house, [[-0.94, 0.3], [-0.94, 1.12], [edge, 1.12]]);
  lines(kit, body, [[-0.98, 0.08], [-1.68, 0.08]], 0.014, PLASTIC, true);
  handle(kit, body, 0.24, 0.06); handle(kit, body, -0.12, 0.06);
  mirrors(kit, house, 0.72, 0.48, PLASTIC, true, 1.25);
  noses(kit, body, [-0.16, -0.06], 0.5); tails(kit, body, [-0.1, 0.24], 0.84, 0.05);
  plate(kit, body, -1, -0.14); plate(kit, body, 1, -0.26);
  kit.put([0.92, 0.26, 0], rounded(0.34, 0.2, 1.4, 0.05), INTERIOR, true); wheel(kit, [0.62, 0.44, 0.4]);
  for (const s of BOTH) seat(kit, [0.3, 0.14, s * 0.4], 0.5, 0x7a5a3a);
  if (van) {
    kit.put([0.0, 0.76, 0], rounded(0.05, 0.98, 1.5), 0xb9a98a, true);
    person(kit, [0.28, 0.15, 0.4], { shirt: 0x7a5a3a, hands: true, hair: 0x5a5650 });
    // Parcels on the roof: the last three wouldn't go in.
    for (const z of [-0.62, 0.62]) { kit.rod([-1.6, 1.44, z], [0.1, 1.44, z], 0.02, CHROME); for (const x of [-1.5, -0.7, 0.0]) kit.rod([x, 1.32, z], [x, 1.44, z], 0.016, CHROME); }
    kit.put([-1.15, 1.52, -0.12], rounded(0.55, 0.3, 0.7, 0.02), 0xb98a58, true); kit.put([-0.55, 1.48, 0.12], rounded(0.4, 0.22, 0.5, 0.02), 0xc8a070, true); kit.put([-0.52, 1.66, 0.1], rounded(0.26, 0.14, 0.3, 0.02), 0x5a7a9a, true);
    for (const z of [-0.3, 0.06]) kit.put([-1.15, 1.53, z], rounded(0.57, 0.32, 0.03), 0x3a2a1a, true);
  } else {
    for (const [x, tall] of [[-0.42, 0.5], [-1.2, 0.46]]) seat(kit, [x, 0.14, 0], 1.4, 0x7a5a3a, { tall });
    person(kit, [0.28, 0.15, 0.4], { shirt: 0x4a7a5a, hands: true, hair: 0x5a2a18, skin: 0xd8a47e }); person(kit, [0.28, 0.15, -0.4], { shirt: 0xc89a3a, hair: 0x2a1a10 });
    person(kit, [-0.44, 0.2, 0.46], { shirt: 0xc8503a, hair: 0x5a2a18, size: 0.7 }); person(kit, [-0.44, 0.2, -0.02], { shirt: 0x5a8ac0, hair: 0x2a1a10, size: 0.64, skin: 0xd8a47e }); person(kit, [-0.44, 0.2, -0.46], { shirt: 0xe0d060, hair: 0xb06a30, size: 0.7, skin: 0xd8a47e });
    person(kit, [-1.22, 0.18, 0.4], { shirt: 0x8a7a9a, hair: 0xd0ccc4, skin: 0xd8a47e, size: 0.84 });
    // Buckets, spades and a windbreak on the roof.
    for (const z of [-0.6, 0.6]) { kit.rod([-1.6, 1.44, z], [0.1, 1.44, z], 0.02, CHROME); for (const x of [-1.5, -0.7, 0.0]) kit.rod([x, 1.32, z], [x, 1.44, z], 0.016, CHROME); }
    kit.put([-0.8, 1.5, -0.36], new THREE.CylinderGeometry(0.09, 0.09, 1.3, 14).rotateZ(Math.PI / 2), 0xd8683a, true); for (const x of [-1.2, -0.95, -0.7, -0.45]) kit.put([x, 1.5, -0.36], new THREE.CylinderGeometry(0.092, 0.092, 0.12, 14).rotateZ(Math.PI / 2), CREAM, true);
    kit.put([-0.85, 1.52, 0.18], rounded(0.7, 0.26, 0.5, 0.04), 0x7a3a22, true);
  }
}

export const EVERYDAY_BODIES = {
  regular: (kit, colors) => regular(kit, colors), regularTouring: (kit, colors) => regular(kit, colors, true),
  bonus: (kit, colors) => bonus(kit, colors), bonusGt: (kit, colors) => bonus(kit, colors, true),
  alibi, weekday, fidget, elope, errand, ticket,
  doorstep: (kit, colors) => tuckwell(kit, colors, true), outing: (kit, colors) => tuckwell(kit, colors, false),
};

const NONE = { number: [0, 0, 0, 0.01, 0, 0, { ink: 'rgba(0,0,0,0)', paper: null, font: '900 10px Arial' }], ads: [], badge: null };
const RACE = 'italic 900 140px "Arial Black", Arial, sans-serif', roundel = { ink: '#15130f', paper: '#f4f1ea', font: RACE };
/** As FITTINGS in makerBodies.js. sign: a name along the side: [text, x, y, z, width, height, colour, tipped back]. */
export const EVERYDAY_FITTINGS = {
  regular: { ...NONE, long: 3.6, half: 0.86, tow: [1.6, -0.2, 0.55] },
  regularTouring: { ...NONE, long: 3.6, half: 0.86, tow: [1.6, -0.2, 0.55], number: [0.25, -0.12, 0.9, 0.5, 0, 0, roundel, 0.02], ads: [[-0.75, -0.2, 0.9, 0.36, 0], [-1.42, -0.12, 0.875, 0.3, 0.04]] },
  bonus: { ...NONE, long: 4.2, half: 0.92, tow: [1.85, -0.28, 0.55] }, alibi: { ...NONE, long: 4.2, half: 1.0, tow: [1.8, -0.32, 0.56] },
  bonusGt: { ...NONE, long: 4.2, half: 0.96, tow: [1.85, -0.28, 0.55], number: [0.02, -0.14, 0.86, 0.46, 0, 0, roundel, 0], ads: [[1.25, -0.16, 0.975, 0.28, 0], [-1.35, -0.06, 0.985, 0.32, 0]] },
  weekday: { ...NONE, long: 4.7, half: 0.89, tow: [2.05, -0.2, 0.55] },
  fidget: { ...NONE, long: 2.8, half: 0.83, tow: [1.22, -0.22, 0.55] },
  elope: { ...NONE, long: 3.3, half: 0.83, tow: [1.35, -0.22, 0.52] },
  errand: { ...NONE, long: 2.2, half: 0.75, tow: [0.9, -0.24, 0.5] },
  ticket: { ...NONE, long: 3.2, half: 0.6, tow: [1.35, -0.24, 0.3] },
  doorstep: { ...NONE, long: 3.6, half: 0.9, tow: [1.52, -0.24, 0.6], sign: ['Tuckwell & Daughter', -0.88, 0.74, 0.872, 1.5, 0.34, '#2c4a3a', -0.125] },
  outing: { ...NONE, long: 3.6, half: 0.9, tow: [1.52, -0.24, 0.6] },
};

/** A signwriter's work, on both sides. */
export function signs([text, x, y, z, w, h, color, back]) {
  const canvas = document.createElement('canvas'), group = new THREE.Group();
  canvas.width = 1024; canvas.height = Math.round(1024 * h / w);
  const g = canvas.getContext('2d');
  g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `italic 700 ${Math.round(canvas.height * 0.52)}px Georgia, "Liberation Serif", serif`;
  g.fillText(text, 512, canvas.height * 0.45, 1000); g.fillRect(60, canvas.height * 0.82, 904, 5);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const material = new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.5 });
  for (const s of BOTH) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(back).rotateY(s > 0 ? 0 : Math.PI).translate(x, y, s * z), material); m.userData.noShadow = true; group.add(m); }
  return group;
}
