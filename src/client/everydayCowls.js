/**
 * What an everyday machine's engines wear: a cowl from end to end, so there is nothing hot, sharp or loud to touch. In the
 * intakes' table (engineDress.js), over an engine made narrow for them (slim, in shared/everyday.js). One a machine, or
 * one for a pair that share them. Looks only.
 */
import * as THREE from 'three';
import { BLACK, BRASS, CHROME, STEEL, rounded, discX, ringX, lathe, tube } from './podKit.js';
import { Shell, BOTH, PLASTIC, AMBER, WHITE_LAMP, sides, lines, seam } from './coachwork.js';
import { lamp } from './everydayBodies.js';

const { lerp } = THREE.MathUtils;
const CREAM = 0xf0e6cc, CARBON = 0x1d1f22;

/** A cowl's shell: [how far along (0 the tail, 1 the nose), half height, half width, corner radius, height of its middle]. nose: how far past the engine it goes. */
function cowl(place, rows, { nose = 0.42, ...options } = {}) {
  const x0 = place.tail + 0.02, x1 = place.front + nose, c = new Shell(rows.map(([k, h, w, r, y = 0]) => [x0 + (x1 - x0) * k, y - h, y + h, w * 0.98, w, r, r, 0.02, 0.02]), options);
  return { c, x0, x1, at: (/** @type {number} */ k) => x0 + (x1 - x0) * k };
}
/** The hush kit on the tail: a pierced ring round a small round pipe. */
function silencer(kit, { tail, back }, r = 0.4, color = 0x5c5e60, finish = /** @type {any} */ (false)) {
  kit.add(lathe([[r, tail + 0.08], [r * 0.98, tail - 0.2], [r * 0.9, back - 0.1], [r * 0.74, back - 0.11], [r * 0.72, back + 0.2]], 32), color, finish);
  for (let i = 0; i < 20; i++) for (const x of [0.1, 0.2, 0.3]) kit.add(new THREE.SphereGeometry(0.02, 6, 5).translate(tail - x, r * 0.975, 0).rotateX((i + (x === 0.2 ? 0.5 : 0)) / 20 * Math.PI * 2), BLACK, true);
}
/** Slots for the warm air to leave by, on the outer side. */
const gills = (kit, c, x, [y0, y1], n = 5, color = BLACK) => { for (let i = 0; i < n; i++) kit.add(c.panel([[x + i * 0.09, y0], [x + i * 0.09 + 0.045, y0], [x + i * 0.09 + 0.085, y1], [x + i * 0.09 + 0.04, y1]], kit.side, 0.008, 4), color, true); };
/** A filler flap on the outer side. */
const flap = (kit, c, x, y, color, size = 0.2) => { kit.add(c.panel([[x, y], [x + size, y], [x + size, y + size], [x, y + size]], kit.side, 0.012), color, 'gloss'); kit.add(c.panel([[x + size * 0.36, y + size * 0.08], [x + size * 0.64, y + size * 0.08], [x + size * 0.64, y + size * 0.2], [x + size * 0.36, y + size * 0.2]], kit.side, 0.018, 3), PLASTIC, true); };
const blinker = (kit, c, x, [y0, y1]) => kit.add(c.panel([[x, y0], [x + 0.13, y0], [x + 0.13, y1], [x + 0.04, y1]], kit.side, 0.01), AMBER, 'glow');

const regular = (race) => (kit, place) => {
  const { colors } = place, { c, x0, x1, at } = cowl(place, [[0, 0.44, 0.44, 0.3], [0.06, 0.53, 0.54, 0.3], [0.3, 0.6, 0.62, 0.26], [0.7, 0.62, 0.66, 0.24], [0.92, 0.57, 0.63, 0.22, -0.03], [1, 0.46, 0.55, 0.18, -0.06]], { bow: [0.0, 0.12] });
  c.draw(kit, colors.base, 'gloss', { to: 0.28, ...(race ? { color: colors.accent, finish: 'gloss' } : {}) });
  silencer(kit, place, race ? 0.44 : 0.4);
  lines(kit, c, [[at(0.05), -0.06], [x1 - 0.03, -0.12]], race ? 0.026 : 0.024, race ? colors.accent : PLASTIC, race ? 'gloss' : true);
  // A mouth with bars across it and a square lamp each side.
  kit.add(c.end(1, -0.36, 0.14, -0.56, 0.56, 0.008), BLACK, true);
  if (race) for (let i = -3; i <= 3; i++) kit.add(c.end(1, -0.36, 0.14, i * 0.16 - 0.008, i * 0.16 + 0.008, 0.02, 2), STEEL);
  else for (const y of [-0.26, -0.15, -0.04, 0.08]) kit.add(c.end(1, y - 0.014, y + 0.014, -0.56, 0.56, 0.035), y > 0.05 ? CHROME : 0x3a3c3f, y <= 0.05);
  for (const s of BOTH) {
    kit.add(c.end(1, -0.14, 0.15, s * 0.61, s * 0.97, 0.006), race ? PLASTIC : CHROME, race);
    if (race) for (const o of BOTH) kit.add(c.end(1, o < 0 ? -0.15 : -0.01, o < 0 ? 0.01 : 0.16, s * 0.6, s * 0.98, 0.012), 0xf0d24a, true);   // taped over, so the glass stays off the track
    else kit.add(c.end(1, -0.1, 0.12, s * 0.64, s * 0.94, 0.016), WHITE_LAMP, 'glow');
  }
  if (!race) { blinker(kit, c, x1 - 0.15, [-0.1, 0.12]); kit.add(c.end(1, -0.5, -0.42, -0.9, 0.9, 0.02), 0x3a3c3f, true); }
  seam(kit, c, [[at(0.72), -0.2], [at(0.72), 0.42]]); seam(kit, c, [[at(0.3), -0.2], [at(0.3), 0.4]]);
  flap(kit, c, at(0.42), 0.12, colors.base);
  gills(kit, c, at(0.1), [0.04, 0.28], race ? 7 : 5);
};

/**
 * Redline's: nothing to be shy about. A cowl over the front half only, a great open mouth, and the hot end polished and
 * left out in the wind with its pipes on show.
 */
const redline = ({ size = 1, eyes = false, race = false }) => (kit, place) => {
  const { colors, tail, back } = place, k = size;
  const { c, x0, x1, at } = cowl(place, [[0.36, 0.5 * k, 0.5 * k, 0.46 * k], [0.42, 0.57 * k, 0.6 * k, 0.48 * k], [0.62, 0.63 * k, 0.71 * k, 0.5 * k, -0.01], [0.84, 0.58 * k, 0.7 * k, 0.46 * k, -0.03], [0.96, 0.46 * k, 0.6 * k, 0.38 * k, -0.06], [1, 0.38 * k, 0.51 * k, 0.32 * k, -0.07]], { bow: [0, 0.02], nose: 0.66 });
  c.draw(kit, colors.base);
  // The mouth: a bright lip, a dark throat with blades in it, a red spinner.
  const h = 0.29 * k, w = 0.41 * k, y = -0.07;
  const oval = (dx, a, b, color, finish) => kit.add(new THREE.TorusGeometry(1, 0.075, 10, 40).rotateY(Math.PI / 2).scale(0.9, a, b).translate(x1 + dx, y, 0), color, finish);
  oval(0.03, h, w, race ? CARBON : CHROME, race);
  kit.add(new THREE.CircleGeometry(1, 36).rotateY(Math.PI / 2).scale(1, h, w).translate(x1 + 0.035, y, 0), BLACK, true);
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; kit.rod([x1 + 0.04, y, 0], [x1 + 0.05, y + h * 0.92 * Math.cos(a), w * 0.92 * Math.sin(a)], 0.017, STEEL); }
  kit.add(lathe([[0.13 * k, x1 + 0.02], [0.1 * k, x1 + 0.12], [0, x1 + 0.24]], 20).translate(0, y, 0), colors.accent, 'gloss');
  lines(kit, c, [[at(0.42), -0.05], [at(0.8), -0.11], [x1 - 0.06, -0.13]], race ? 0.026 : 0.019, colors.accent, 'gloss');
  // Lamps: a slit each side of the mouth, or on the bigger one two, stacked.
  for (const s of BOTH) for (const [ly, lh] of eyes ? [[0.1, 0.035], [-0.0, 0.035]] : [[0.05, 0.05]]) kit.add(c.panel([[x1 - 0.2, ly - lh], [x1 - 0.02, ly - lh], [x1 - 0.02, ly + lh], [x1 - 0.26, ly + lh]], s, 0.012), race ? 0xf0d24a : WHITE_LAMP, race ? true : 'glow');
  // The hot end: bright metal, darker and bluer towards the back, ringed and bolted.
  const r = 0.47 * k, x2 = at(0.44);
  kit.add(lathe([[r * 0.88, tail + 0.05], [r, tail + 0.3], [r * 1.02, x2]], 40), 0xc9ced2);
  kit.add(lathe([[r * 0.7, back + 0.12], [r * 0.76, back - 0.04], [r * 0.8, back - 0.02], [r * 0.86, tail - 0.1], [r * 0.9, tail + 0.12]], 40), 0x7d7388);
  for (const x of [tail + 0.34, lerp(tail + 0.34, x2, 0.5)]) { kit.add(ringX(r * 1.02, 0.028, 40, 8).translate(x, 0, 0), CHROME); for (let i = 0; i < 18; i++) kit.add(new THREE.CylinderGeometry(0.018, 0.018, 0.03, 6).translate(x + 0.06, r * 1.03, 0).rotateX(i / 18 * Math.PI * 2), STEEL); }
  // Four pipes a side, swept back out of the cowl.
  for (const s of BOTH) for (let i = 0; i < 4; i++) {
    const a = (48 + i * 22) * Math.PI / 180, q = (x, rr) => [x, rr * Math.cos(a), s * rr * Math.sin(a)];
    tube(kit, [q(x2 + 0.1, r * 0.95), q(x2 - 0.1, r * 1.12), q(x2 - 0.4, r * 1.16), q(tail + 0.5, r * 1.13), q(tail + 0.2, r * 1.05), q(tail - 0.12, r * 0.98)], 0.05 * k, i % 2 ? 0xb98a5a : 0xc9b08a, false, 8);
  }
  kit.add(new THREE.TorusGeometry(r * 1.02, 0.05, 8, 40).rotateY(Math.PI / 2).translate(at(0.37), 0, 0), colors.accent, 'gloss');
  gills(kit, c, at(0.46), [0.06, 0.26], race ? 7 : 4);
  if (race) {
    kit.add(c.skin(at(0.4), x1 - 0.02, -0.08, 0.08, 0.008, 40, 6), colors.accent, 'gloss');
    kit.put([x1 - 0.12, -0.42 * k, 0], rounded(0.4, 0.025, 1.06 * k), CARBON, true);
    kit.add(rounded(0.42, 0.025, 0.3).rotateZ(0.2).translate(at(0.86), -0.12, kit.side * 0.78 * k), CARBON, true);
    kit.add(rounded(0.5, 0.22, 0.025).rotateZ(0.2).translate(at(0.86), -0.1, kit.side * 0.92 * k), colors.accent, 'gloss');
  } else flap(kit, c, at(0.64), 0.12, colors.base, 0.17);
};

export const EVERYDAY_COWLS = {
  regular: regular(false), regularTouring: regular(true), bonus: redline({}), bonusGt: redline({ race: true }), alibi: redline({ size: 1.14, eyes: true }),

  /** A tall bright grille and a long unbroken side, lined out like the coach behind it. */
  weekday(kit, place) {
    const { colors } = place, { c, x0, x1, at } = cowl(place, [[0, 0.42, 0.42, 0.34], [0.07, 0.54, 0.54, 0.36], [0.35, 0.65, 0.65, 0.34], [0.8, 0.66, 0.66, 0.32], [0.96, 0.62, 0.62, 0.3], [1, 0.56, 0.56, 0.26]], { bow: [0, 0.07] });
    c.draw(kit, colors.base);
    silencer(kit, place, 0.38, CHROME);
    sides(kit, c, [[at(0.05), -0.03], [x1 - 0.1, -0.11], [x1 - 0.1, -0.02], [at(0.05), 0.06]], CREAM, 'gloss', 0.007, 30);
    lines(kit, c, [[at(0.05), -0.035], [x1 - 0.1, -0.115]], 0.011, BRASS, false); lines(kit, c, [[at(0.05), 0.065], [x1 - 0.1, -0.015]], 0.011, BRASS, false);
    lines(kit, c, [[at(0.06), -0.4], [x1 - 0.06, -0.44]], 0.02, CHROME, false);
    // The grille: a chrome arch, black behind, bright bars standing up in it.
    kit.add(c.end(1, -0.46, 0.4, -0.5, 0.5, 0.02), CHROME); kit.add(c.end(1, -0.42, 0.35, -0.44, 0.44, 0.03), BLACK, true);
    for (let i = -6; i <= 6; i++) kit.add(c.end(1, -0.42, 0.35, i * 0.066 - 0.013, i * 0.066 + 0.013, 0.05, 2), CHROME);
    for (const s of BOTH) { lamp(kit, c, 1, 0.12, s * 0.75, 0.1); lamp(kit, c, 1, -0.16, s * 0.75, 0.06, AMBER); }
    tube(kit, Array.from({ length: 13 }, (_, i) => c.spot(1, -0.46, -1 + i / 6, 0.05)), 0.035, CHROME, false);
    const [mx, my] = c.point(x1 - 0.12, 0); kit.add(new THREE.CylinderGeometry(0.07, 0.07, 0.025, 22).rotateX(Math.PI / 2).rotateY(0.0).translate(mx, my + 0.09, 0), BRASS);
    kit.add(c.skin(at(0.12), x1 - 0.05, -0.012, 0.012, 0.012, 30, 2), CHROME, false);
    flap(kit, c, at(0.4), 0.2, colors.base, 0.18);
    gills(kit, c, at(0.1), [0.14, 0.34], 4, CHROME);
  },

  /** A round face with one huge eye, and a grin. */
  fidget(kit, place) {
    const { colors } = place, { c, x1, at } = cowl(place, [[0, 0.4, 0.4, 0.4], [0.08, 0.5, 0.5, 0.48], [0.4, 0.57, 0.57, 0.52], [0.78, 0.58, 0.58, 0.5], [0.95, 0.52, 0.52, 0.44], [1, 0.44, 0.44, 0.36]], { bow: [0, 0.12], nose: 0.34 });
    c.draw(kit, colors.base, 'gloss', { to: 0.2 });
    silencer(kit, place, 0.36);
    lamp(kit, c, 1, 0.08, 0, 0.23);
    kit.add(c.end(1, -0.33, -0.2, -0.62, 0.62, 0.01), BLACK, true); kit.add(c.end(1, -0.275, -0.255, -0.62, 0.62, 0.025), CHROME);
    for (const s of BOTH) kit.add(c.skin(at(0.08), x1, s * 0.05, s * 0.14, 0.008, 40, 6), colors.accent, 'gloss');
    lamp(kit, c, 1, -0.05, kit.side * 0.78, 0.045, AMBER, PLASTIC, true);
    lines(kit, c, [[at(0.06), -0.16], [x1 - 0.04, -0.22]], 0.026, PLASTIC, true);
    seam(kit, c, [[at(0.68), -0.24], [at(0.68), 0.3]]);
    flap(kit, c, at(0.36), 0.06, colors.accent, 0.18); gills(kit, c, at(0.1), [0.02, 0.2], 3);
  },
  /** The same face, better dressed. */
  elope(kit, place) {
    const { colors } = place, { c, x1, at } = cowl(place, [[0, 0.38, 0.38, 0.38], [0.08, 0.47, 0.48, 0.44], [0.4, 0.54, 0.56, 0.46], [0.75, 0.53, 0.56, 0.44, -0.01], [0.94, 0.42, 0.47, 0.36, -0.05], [1, 0.33, 0.38, 0.27, -0.08]], { bow: [0, 0.16], nose: 0.42 });
    c.draw(kit, colors.base, 'gloss', { to: 0.15 });
    silencer(kit, place, 0.35, CHROME);
    kit.add(c.end(1, -0.34, -0.12, -0.74, 0.74, 0.008), CHROME); kit.add(c.end(1, -0.31, -0.15, -0.68, 0.68, 0.018), BLACK, true);
    for (let i = -4; i <= 4; i++) kit.add(c.end(1, -0.31, -0.15, i * 0.14 - 0.012, i * 0.14 + 0.012, 0.03, 2), CHROME);
    // The eye stands up on the shoulder, in a bump of its own.
    const [ex, ey] = c.point(x1 - 0.26, 0);
    kit.add(new THREE.SphereGeometry(0.21, 20, 14).scale(1.7, 1, 1).translate(ex - 0.16, ey - 0.02, 0), colors.base, 'gloss');
    kit.add(new THREE.TorusGeometry(0.18, 0.026, 8, 26).rotateY(Math.PI / 2).translate(ex + 0.06, ey - 0.005, 0), CHROME); kit.add(new THREE.SphereGeometry(0.172, 18, 12).scale(0.5, 1, 1).translate(ex + 0.05, ey - 0.005, 0), WHITE_LAMP, 'glow');
    lines(kit, c, [[at(0.06), -0.08], [at(0.7), -0.14], [x1 - 0.06, -0.16]], 0.014, CHROME, false);
    seam(kit, c, [[at(0.64), -0.24], [at(0.64), 0.28]]);
    flap(kit, c, at(0.34), 0.06, colors.base, 0.17); gills(kit, c, at(0.1), [0.0, 0.18], 3, CHROME);
    blinker(kit, c, x1 - 0.2, [-0.12, -0.05]);
  },

  /** A bread bin with a lamp in it. */
  errand(kit, place) {
    const { colors } = place, { c, x1, at } = cowl(place, [[0, 0.34, 0.34, 0.34], [0.1, 0.45, 0.45, 0.42], [0.45, 0.5, 0.5, 0.44], [0.85, 0.5, 0.5, 0.44], [1, 0.42, 0.42, 0.36]], { bow: [0, 0.16], nose: 0.3 });
    c.draw(kit, colors.base, 'gloss', { to: 0.24, color: CREAM, finish: 'gloss' });
    silencer(kit, place, 0.32, CREAM, 'gloss');
    lines(kit, c, [[at(0.03), -0.18], [x1 - 0.02, -0.18]], 0.02, CHROME, false);
    tube(kit, Array.from({ length: 11 }, (_, i) => c.spot(1, -0.18, -0.98 + i * 0.196, 0.012)), 0.02, CHROME, false);
    lamp(kit, c, 1, 0.1, 0, 0.13);
    for (const y of [-0.05, -0.1]) kit.add(c.end(1, y - 0.012, y + 0.012, -0.55, 0.55, 0.014), BLACK, true);
    kit.add(c.end(1, -0.36, -0.25, -0.5, 0.5, 0.01), BLACK, true);
    // A dial, for how done it is.
    const p = c.point(at(0.62), c.round(at(0.62), 0.1, kit.side), 0.012); kit.add(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 22).rotateX(Math.PI / 2).translate(...p), CHROME); kit.add(new THREE.CylinderGeometry(0.075, 0.075, 0.04, 20).rotateX(Math.PI / 2).translate(...p), CREAM, true); kit.add(rounded(0.012, 0.07, 0.05).rotateZ(0.6).translate(...p), 0xc8301e, true);
    gills(kit, c, at(0.12), [-0.02, 0.16], 4, CREAM);
    lamp(kit, c, 1, -0.02, kit.side * 0.78, 0.04, AMBER);
    // Lifting handle, like the lid of something.
    const [hx, hy] = c.point(at(0.5), 0); kit.add(new THREE.TorusGeometry(0.13, 0.02, 8, 18, Math.PI).translate(hx, hy - 0.01, 0), CHROME);
  },
  ticket(kit, place) {
    const { colors } = place, { c, x1, at } = cowl(place, [[0, 0.33, 0.3, 0.3], [0.1, 0.44, 0.37, 0.34], [0.45, 0.5, 0.42, 0.36], [0.82, 0.48, 0.42, 0.36], [1, 0.36, 0.32, 0.28]], { bow: [0, 0.2], nose: 0.36 });
    c.draw(kit, colors.base, 'gloss', { to: 0.24, color: CREAM, finish: 'gloss' });
    silencer(kit, place, 0.3, CREAM, 'gloss');
    lines(kit, c, [[at(0.03), -0.17], [x1 - 0.02, -0.17]], 0.018, CHROME, false);
    // A slot, as in a ticket machine, and a lamp over it.
    kit.add(c.end(1, -0.12, 0.0, -0.7, 0.7, 0.01), CHROME); kit.add(c.end(1, -0.09, -0.03, -0.6, 0.6, 0.02), BLACK, true); kit.add(c.end(1, -0.28, -0.2, -0.6, 0.6, 0.01), BLACK, true);
    lamp(kit, c, 1, 0.15, 0, 0.09); 
    gills(kit, c, at(0.12), [-0.02, 0.16], 4, CREAM); flap(kit, c, at(0.48), 0.02, CREAM, 0.16);
    kit.add(c.panel([[x1 - 0.16, -0.06], [x1 - 0.02, -0.06], [x1 - 0.02, 0.02], [x1 - 0.12, 0.02]], kit.side, 0.01), AMBER, 'glow');
  },

  /** A trunk with a lamp on it: square, tidy, easy to load. */
  tuckwell(kit, place) {
    const { colors } = place, { c, x1, at } = cowl(place, [[0, 0.44, 0.44, 0.22], [0.05, 0.56, 0.56, 0.2], [0.3, 0.62, 0.62, 0.18], [0.9, 0.62, 0.62, 0.18], [1, 0.55, 0.55, 0.16]], { bow: [0, 0.06], nose: 0.34 });
    c.draw(kit, colors.base, 'gloss', { to: 0.2 });
    silencer(kit, place, 0.38);
    // The lid is the other colour, like the roof behind.
    kit.add(c.skin(at(0.02), x1, -0.37, 0.37, 0.01, 40, 30), colors.accent, 'gloss');
    lines(kit, c, [[at(0.04), 0.16], [x1 - 0.02, 0.16]], 0.016, CHROME, false);
    kit.add(c.end(1, -0.32, 0.1, -0.5, 0.5, 0.01), BLACK, true);
    for (let i = 0; i < 6; i++) { const y = -0.28 + i * 0.07; kit.add(c.end(1, y - 0.012, y + 0.012, -0.5, 0.5, 0.035), CREAM, true); }
    for (const s of BOTH) lamp(kit, c, 1, -0.06, s * 0.74, 0.11);
    kit.add(c.end(1, -0.5, -0.4, -0.95, 0.95, 0.05), 0x3a3c3f, true);
    blinker(kit, c, x1 - 0.18, [0.02, 0.1]);
    seam(kit, c, [[at(0.7), -0.3], [at(0.7), 0.4]]); seam(kit, c, [[at(0.28), -0.3], [at(0.28), 0.4]]);
    // Two clasps to hold the lid down.
    for (const k of [0.36, 0.62]) { const p = c.point(at(k), c.round(at(k), 0.16, kit.side), 0.014); kit.add(rounded(0.07, 0.15, 0.03).translate(...p), CHROME); }
    flap(kit, c, at(0.44), -0.12, colors.base, 0.2); gills(kit, c, at(0.08), [-0.14, 0.08], 5);
  },
};
