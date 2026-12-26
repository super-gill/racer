/**
 * What makes a road machine its maker's, whatever it is: the nose, the tail, a line down the side, how round its corners
 * are, and the cowls on its engines. Drawn onto any body (roadStyles.js) by fractions of its ends, so that a maker's van
 * and its coupé look related and two makers' hatchbacks don't. A new maker is one more entry in CUES.
 *
 *   shape    how the maker bends any body: round (corners), tall and wide (of the lower body), bow [back, front]
 *   low      the skirt: how far up it goes (0 to 0.55), its colour if not black ('accent' or 'paint') and its finish
 *   roof     'accent' or 'black' for a roof of another colour
 *   cloth    the seats. inside: the dashboard, for the view from the seat (cockpitTrim.js): [veneer, padding, bezels]
 *   nose, tail, side   (kit, m): m is the machine being drawn (rangeBodies.js)
 *   cowl     the engine's: rows [how far along, half height, half width, corner, up], in radii of the engine's mouth, and
 *            low as above. face(kit, c, m): its front
 */
import * as THREE from 'three';
import { BLACK, CHROME, rounded, tube } from './podKit.js';
import { BOTH, PLASTIC, RED, AMBER, WHITE_LAMP, TAIL, sides, lines, plate, grid } from './coachwork.js';

/* ---------- Pieces: each takes the shell, the end (1 front, -1 back), and heights as fractions of that end ---------- */

/** The height of an end at a fraction of the way up it. */
const up = (shell, way, f) => { const x = way > 0 ? shell.x1 : shell.x0, y0 = shell.curves[1](x), y1 = shell.curves[2](x); return y0 + (y1 - y0) * f; };
/** A flat patch on an end, from k0 to k1 across. */
const patch = (kit, shell, way, f0, f1, k0, k1, color, finish, lift = 0.012) => kit.add(shell.end(way, up(shell, way, f0), up(shell, way, f1), k0, k1, lift, 14), color, finish);
/** The same, once on each side. */
const pair = (kit, shell, way, f0, f1, k0, k1, color, finish, lift) => BOTH.forEach((s) => patch(kit, shell, way, f0, f1, s * k0, s * k1, color, finish, lift));
/** Round lamps: a ring and a lens. */
function round(kit, shell, way, f, k, r, { ring = /** @type {any} */ (CHROME), bright = false, color = WHITE_LAMP, deep = 0.05 } = {}) {
  for (const s of BOTH) {
    const [x, y, z] = shell.spot(way, up(shell, way, f), s * k);
    kit.put([x + way * (deep / 2 - 0.02), y, z], new THREE.CylinderGeometry(r * 1.16, r * 1.24, deep + 0.05, 26).rotateZ(Math.PI / 2), ring, !bright);
    kit.put([x + way * (deep + 0.006), y, z], new THREE.SphereGeometry(r, 22, 10).scale(0.22, 1, 1), color, 'glow');
  }
}
/** A strip bent round an end, standing out from it. */
function strip(kit, shell, way, f, k, r, color, finish, lift = 0.02) {
  const points = [];
  for (let i = 0; i <= 16; i++) points.push(shell.spot(way, up(shell, way, f), -k + 2 * k * i / 16, lift));
  tube(kit, points, r, color, finish, 7);
}
/** A bumper: a strip that goes on round the corners. */
function bumper(kit, shell, way, f, r, color, finish) {
  const y = up(shell, way, f), x = way > 0 ? shell.x1 : shell.x0, points = [], side = (s) => [0.42, 0.24, 0.1].map((d) => shell.point(x - way * d, shell.round(x - way * d, y, s), 0.03));
  points.push(...side(-1));
  for (let i = 1; i < 8; i++) points.push(shell.spot(way, y, -0.94 + 1.88 * i / 8, 0.035));
  points.push(...side(1).reverse());
  tube(kit, points, r, color, finish, 8);
}
/** Lamps that turn the corner: a bit on the side to go with a pair() on the end. */
function corner(kit, shell, way, f0, f1, long, color, finish = /** @type {any} */ ('glow')) {
  const x = way > 0 ? shell.x1 - 0.01 : shell.x0 + 0.01, y0 = up(shell, way, f0), y1 = up(shell, way, f1);
  sides(kit, shell, way > 0 ? [[x - long, y0], [x, y0], [x, y1], [x - long, y1]] : [[x, y0], [x + long, y0], [x + long, y1], [x, y1]], color, finish, 0.012, 6);
}
/** Exhausts of the little engine that runs the lights. */
const pipes = (kit, shell, k, r, color = CHROME) => BOTH.forEach((s) => { const [x, y, z] = shell.spot(-1, up(shell, -1, 0.12), s * k); kit.put([x, y, z], new THREE.CylinderGeometry(r, r, 0.22, 16, 1, true).rotateZ(Math.PI / 2), color); kit.put([x - 0.04, y, z], new THREE.CircleGeometry(r * 0.95, 16).rotateY(-Math.PI / 2), BLACK, true); });
/** A line along the side, by how far up the body it is at each end. */
const line = (kit, { body }, f0, f1, r, color, finish = /** @type {any} */ (true), inset = 0.1) => lines(kit, body, [[body.x0 + inset, high(body, body.x0 + inset, f0)], [body.x1 - inset, high(body, body.x1 - inset, f1)]], r, color, finish);
const high = (shell, x, f) => { const y0 = shell.curves[1](x), y1 = shell.curves[2](x); return y0 + (y1 - y0) * f; };

/* ---------- The makers ---------- */

export const CUES = {
  // Clean, plain and sensible. Nothing on it is there for show.
  mabbott: {
    shape: { round: 0.95, bow: [0.05, 0.1] }, low: { to: 0.27 }, cloth: 0x6d6a66, inside: ['#3a3d40', 0x2c2e30, 0x8d9296],
    nose(kit, { body, colors }) {
      patch(kit, body, 1, 0.44, 0.74, -0.52, 0.52, 0x202224, true); strip(kit, body, 1, 0.59, 0.5, 0.012, colors.accent, true);
      pair(kit, body, 1, 0.44, 0.76, 0.56, 0.95, WHITE_LAMP, 'glow', 0.014); corner(kit, body, 1, 0.44, 0.76, 0.12, AMBER);
      plate(kit, body, 1, up(body, 1, 0.2));
    },
    tail(kit, { body }) { pair(kit, body, -1, 0.46, 0.88, 0.62, 0.98, TAIL, 'glow', 0.014); corner(kit, body, -1, 0.46, 0.88, 0.14, TAIL); plate(kit, body, -1, up(body, -1, 0.64)); },
    side(kit, m) { line(kit, m, 0.56, 0.42, 0.012, m.colors.accent); },
    cowl: { rows: [[0, 0.64, 0.64, 0.42], [0.06, 0.78, 0.79, 0.42], [0.3, 0.89, 0.92, 0.36], [0.7, 0.92, 0.97, 0.33], [0.92, 0.84, 0.93, 0.31, -0.04], [1, 0.67, 0.81, 0.25, -0.08]], low: { to: 0.28 },
      face(kit, c, { accent }) { patch(kit, c, 1, 0.28, 0.72, -0.6, 0.6, BLACK, true, 0.006); for (const f of [0.38, 0.5, 0.62]) patch(kit, c, 1, f - 0.015, f + 0.015, -0.6, 0.6, f > 0.6 ? accent : PLASTIC, true, 0.03); } },
  },
  // Low, wide and taut, with the engines worn proudly and a red line down the side.
  redline: {
    shape: { round: 1.1, tall: 0.96, wide: 1.03, bow: [0.07, 0.17] }, low: { to: 0.17 }, cloth: 0x23211f, inside: ['#1c1d20', 0x17181a, 0xc81e18],
    nose(kit, { body }) {
      patch(kit, body, 1, 0.12, 0.48, -0.74, 0.74, BLACK, true); strip(kit, body, 1, 0.5, 0.74, 0.014, RED, true);
      for (const k of [-0.36, 0, 0.36]) patch(kit, body, 1, 0.12, 0.48, k - 0.012, k + 0.012, PLASTIC, true, 0.03);
      pair(kit, body, 1, 0.66, 0.86, 0.5, 0.97, WHITE_LAMP, 'glow', 0.014); corner(kit, body, 1, 0.66, 0.86, 0.26, WHITE_LAMP);
    },
    tail(kit, { body }) {
      patch(kit, body, -1, 0.6, 0.86, -0.98, 0.98, 0x18090a, true); pair(kit, body, -1, 0.66, 0.8, 0.12, 0.96, TAIL, 'glow', 0.02); corner(kit, body, -1, 0.66, 0.8, 0.16, TAIL);
      patch(kit, body, -1, 0.02, 0.34, -0.8, 0.8, PLASTIC, true); pipes(kit, body, 0.42, 0.075); plate(kit, body, -1, up(body, -1, 0.46));
    },
    side(kit, m) { line(kit, m, 0.5, 0.34, 0.022, RED); },
    cowl: { rows: [[0, 0.66, 0.66, 0.6], [0.08, 0.8, 0.8, 0.7], [0.3, 0.92, 0.93, 0.8], [0.68, 1.0, 1.02, 0.86], [0.92, 1.0, 1.02, 0.86], [1, 0.95, 0.97, 0.8]], low: null,
      face(kit, c, { I }) {
        // A mouth as big as the engine, a red lip, and the fan there to be looked at.
        const [x, y] = [c.x1 + 0.02, up(c, 1, 0.5)], r = I * 0.86;
        kit.put([x, y, 0], new THREE.TorusGeometry(r, I * 0.075, 10, 40).rotateY(Math.PI / 2), RED, 'gloss');
        kit.put([x - 0.005, y, 0], new THREE.CircleGeometry(r, 36).rotateY(Math.PI / 2), BLACK, true);
        for (let i = 0; i < 18; i++) kit.put([x + 0.012, y, 0], rounded(0.012, r * 0.72, I * 0.09).rotateY(0.5).translate(0, r * 0.6, 0).rotateX(i / 18 * Math.PI * 2), CHROME);
        kit.put([x, y, 0], new THREE.SphereGeometry(I * 0.26, 20, 12).scale(1.3, 1, 1), CHROME);
      } },
  },
  // Long, low and unhurried, in dark paint with bright trim.
  luxury: {
    shape: { round: 1.25, bow: [0.1, 0.16] }, low: { to: 0.12 }, cloth: 0x8a4a2a, inside: null,
    nose(kit, { body }) {
      const y = up(body, 1, 0.52), [x] = body.spot(1, y, 0), h = (up(body, 1, 1) - up(body, 1, 0)) * 0.48;
      kit.put([x + 0.01, y, 0], rounded(0.1, h * 2 + 0.05, 0.56, 0.05), CHROME); kit.put([x + 0.035, y, 0], rounded(0.07, h * 2 - 0.03, 0.48, 0.03), BLACK, true);
      for (let i = -5; i <= 5; i++) kit.put([x + 0.07, y, i * 0.042], rounded(0.02, h * 2 - 0.03, 0.013), CHROME);
      round(kit, body, 1, 0.62, 0.74, 0.115, { bright: true }); round(kit, body, 1, 0.6, 0.47, 0.07, { bright: true });
      bumper(kit, body, 1, 0.1, 0.042, CHROME, false);
    },
    tail(kit, { body }) { pair(kit, body, -1, 0.5, 0.82, 0.7, 0.9, CHROME, false, 0.012); pair(kit, body, -1, 0.53, 0.79, 0.72, 0.88, TAIL, 'glow', 0.02); bumper(kit, body, -1, 0.18, 0.042, CHROME, false); plate(kit, body, -1, up(body, -1, 0.5)); pipes(kit, body, 0.6, 0.04); },
    side(kit, m) { line(kit, m, 0.66, 0.66, 0.011, m.colors.accent, false); line(kit, m, 0.14, 0.14, 0.026, CHROME, false, 0.3); if (m.belt) lines(kit, m.house, m.belt, 0.016, CHROME, false); },
    cowl: null,
  },
  // Small and wide-eyed, in bright colours.
  nettle: {
    shape: { round: 1.35, bow: [0.1, 0.18] }, low: { to: 0.2 }, cloth: 0x2b2d30, inside: ['#2b2e31', 0x26282b, 0xe8d21f],
    nose(kit, { body, colors }) {
      round(kit, body, 1, 0.8, 0.66, 0.15, { ring: colors.base, deep: 0.1 }); round(kit, body, 1, 0.3, 0.72, 0.05, { ring: BLACK, color: AMBER });
      // It looks pleased to see you.
      const smile = (k) => 0.3 + 0.24 * k * k;
      kit.add(grid(4, 20, (u, v) => { const k = (v * 2 - 1) * 0.5; return body.spot(1, up(body, 1, smile(k) - 0.09 + 0.2 * u), k, 0.014); }), BLACK, true);
    },
    tail(kit, { body, colors }) { round(kit, body, -1, 0.66, 0.74, 0.09, { ring: colors.base, color: TAIL }); round(kit, body, -1, 0.66, 0.46, 0.06, { ring: colors.base, color: AMBER }); plate(kit, body, -1, up(body, -1, 0.36)); kit.put([body.x0 - body.bow[0] - 0.02, up(body, -1, 0.1), 0], new THREE.CylinderGeometry(0.075, 0.075, 0.24, 16).rotateZ(Math.PI / 2), CHROME); },
    side(kit, m) { line(kit, m, 0.3, 0.3, 0.02, m.colors.accent, true, 0.24); },
    cowl: { rows: [[0, 0.6, 0.6, 0.56], [0.1, 0.8, 0.8, 0.78], [0.45, 0.93, 0.93, 0.9], [0.8, 0.93, 0.93, 0.9], [1, 0.74, 0.74, 0.7]], low: null,
      face(kit, c, { I, accent }) {
        const y = up(c, 1, 0.5), x = c.x1 + c.bow[1];
        kit.put([x - 0.05, y, 0], new THREE.TorusGeometry(I * 0.62, I * 0.1, 9, 34).rotateY(Math.PI / 2), accent, 'gloss'); kit.put([x - 0.02, y, 0], new THREE.CircleGeometry(I * 0.62, 32).rotateY(Math.PI / 2), BLACK, true);
        for (let i = -2; i <= 2; i++) kit.put([x + 0.005, y + i * I * 0.21, 0], rounded(0.02, 0.018, 2 * Math.sqrt(Math.max(0.01, (I * 0.6) ** 2 - (i * I * 0.21) ** 2))), CHROME);
      } },
  },
  // Round, upright and cheerful, like something you would plug in.
  sixpenny: {
    shape: { round: 1.7, bow: [0.13, 0.17] }, low: { to: 0.15, color: 'accent', finish: 'gloss' }, roof: 'accent', cloth: 0xb9654a, inside: ['#a9d5c4', 0x8a4a3a, 0xdfe3e8],
    nose(kit, { body, colors }) {
      round(kit, body, 1, 0.62, 0.62, 0.125, { bright: true, deep: 0.07 }); strip(kit, body, 1, 0.62, 0.36, 0.02, CHROME, false); strip(kit, body, 1, 0.5, 0.3, 0.014, CHROME, false);
      kit.put(body.spot(1, up(body, 1, 0.8), 0, 0.02), new THREE.CylinderGeometry(0.055, 0.055, 0.03, 20).rotateZ(Math.PI / 2), colors.accent, 'gloss');
      bumper(kit, body, 1, 0.12, 0.036, CHROME, false);
    },
    tail(kit, { body }) { round(kit, body, -1, 0.6, 0.72, 0.085, { bright: true, color: TAIL }); bumper(kit, body, -1, 0.14, 0.036, CHROME, false); plate(kit, body, -1, up(body, -1, 0.46)); },
    side(kit, m) { line(kit, m, 0.7, 0.7, 0.012, CHROME, false); },
    cowl: { rows: [[0, 0.62, 0.62, 0.6], [0.12, 0.88, 0.88, 0.86], [0.4, 1.0, 1.0, 0.96], [0.75, 0.98, 0.98, 0.95], [1, 0.74, 0.74, 0.7]], low: { to: 0.24, color: 'accent', finish: 'gloss' },
      face(kit, c, { I }) {
        // A desk fan, near enough.
        const y = up(c, 1, 0.5), x = c.x1 + c.bow[1];
        kit.put([x - 0.02, y, 0], new THREE.CircleGeometry(I * 0.62, 32).rotateY(Math.PI / 2), 0x23292a, true);
        for (const r of [0.63, 0.45, 0.27]) kit.put([x + 0.02 - r * 0.06, y, 0], new THREE.TorusGeometry(I * r, 0.017, 7, 34).rotateY(Math.PI / 2), CHROME);
        for (let i = 0; i < 6; i++) kit.put([x + 0.01, y, 0], rounded(0.014, I * 1.24, 0.014).rotateX(i / 6 * Math.PI), CHROME);
        kit.put([x + 0.02, y, 0], new THREE.SphereGeometry(I * 0.13, 16, 10).scale(0.7, 1, 1), CHROME);
      } },
  },
  // A tall, tidy box with rounded corners, and somebody's name on the side.
  tuckwell: {
    shape: { round: 1.2, bow: [0.03, 0.08] }, low: { to: 0.22 }, cloth: 0x5a4632, inside: ['#5a4632', 0x3a2e22, 0xc9b98a],
    nose(kit, { body, colors }) {
      patch(kit, body, 1, 0.3, 0.84, -0.96, 0.96, colors.accent, 'gloss'); round(kit, body, 1, 0.58, 0.76, 0.1, { bright: true });
      for (const f of [0.42, 0.52, 0.62, 0.72]) patch(kit, body, 1, f - 0.022, f + 0.022, -0.46, 0.46, PLASTIC, true, 0.022);
      bumper(kit, body, 1, 0.12, 0.05, PLASTIC, true); plate(kit, body, 1, up(body, 1, 0.14));
    },
    tail(kit, { body, colors }) { patch(kit, body, -1, 0.34, 0.92, -0.012, 0.012, 0x141414, true); pair(kit, body, -1, 0.42, 0.9, 0.84, 0.97, TAIL, 'glow', 0.014); bumper(kit, body, -1, 0.14, 0.05, PLASTIC, true); plate(kit, body, -1, up(body, -1, 0.5), 0.36); BOTH.forEach((s) => kit.put(body.spot(-1, up(body, -1, 0.84), s * 0.08, 0.02), rounded(0.03, 0.12, 0.03), colors.accent, true)); },
    side(kit, m) { line(kit, m, 0.86, 0.8, 0.02, m.colors.accent); },
    cowl: { rows: [[0, 0.68, 0.7, 0.3], [0.06, 0.82, 0.86, 0.3], [0.3, 0.92, 0.96, 0.28], [0.9, 0.92, 0.96, 0.28], [1, 0.8, 0.86, 0.24]], low: { to: 0.22 },
      face(kit, c, { accent }) { patch(kit, c, 1, 0.12, 0.88, -0.86, 0.86, accent, 'gloss', 0.006); patch(kit, c, 1, 0.2, 0.8, -0.72, 0.72, BLACK, true, 0.014); for (let i = 0; i < 6; i++) patch(kit, c, 1, 0.24 + i * 0.1, 0.27 + i * 0.1, -0.72, 0.72, PLASTIC, true, 0.034); } },
  },
  // Smooth, seamless and pale, with thin lights and nothing sticking out.
  eisling: {
    shape: { round: 1.5, bow: [0.12, 0.22] }, low: { to: 0.13 }, roof: 'black', flush: true, cloth: 0xd9d6ce, inside: ['#c9cfd2', 0x8d959a, 0x4a5358],
    nose(kit, { body }) { patch(kit, body, 1, 0.66, 0.72, -0.98, 0.98, 0xeaf6ff, 'glow', 0.008); corner(kit, body, 1, 0.66, 0.72, 0.3, 0xeaf6ff); patch(kit, body, 1, 0.1, 0.2, -0.7, 0.7, BLACK, true, 0.006); },
    tail(kit, { body }) { patch(kit, body, -1, 0.7, 0.755, -0.98, 0.98, TAIL, 'glow', 0.008); corner(kit, body, -1, 0.7, 0.755, 0.24, TAIL); patch(kit, body, -1, 0.06, 0.24, -0.72, 0.72, PLASTIC, true, 0.006); plate(kit, body, -1, up(body, -1, 0.42)); },
    side() {},
    cowl: { rows: [[0, 0.52, 0.52, 0.5], [0.14, 0.74, 0.74, 0.72], [0.5, 0.92, 0.92, 0.9], [0.8, 0.9, 0.9, 0.88], [0.95, 0.76, 0.76, 0.74], [1, 0.66, 0.66, 0.64]], low: null,
      face(kit, c, { I }) { const y = up(c, 1, 0.5), x = c.x1 + c.bow[1]; kit.put([x - 0.015, y, 0], new THREE.CircleGeometry(I * 0.54, 36).rotateY(Math.PI / 2), 0x15181a, true); kit.put([x - 0.02, y, 0], new THREE.TorusGeometry(I * 0.56, 0.014, 7, 40).rotateY(Math.PI / 2), 0xeaf6ff, 'glow'); for (let i = -3; i <= 3; i++) kit.put([x, y + i * I * 0.15, 0], rounded(0.012, 0.012, 2 * Math.sqrt((I * 0.53) ** 2 - (i * I * 0.15) ** 2)), 0x3a4246, true); } },
  },
  // Chunky, friendly and two-tone, with rails, straps and one handle nobody can explain.
  fairweather: {
    shape: { round: 0.75, tall: 1.03, bow: [0.05, 0.09] }, low: { to: 0.4, color: 'accent', finish: 'gloss' }, roof: 'accent', cloth: 0x7d8a5a, inside: ['#7a5a3a', 0x4a5238, 0xd9822b],
    nose(kit, { body }) {
      patch(kit, body, 1, 0.4, 0.8, -0.98, 0.98, 0x25282a, true); pair(kit, body, 1, 0.46, 0.75, 0.62, 0.86, WHITE_LAMP, 'glow', 0.02); pair(kit, body, 1, 0.46, 0.75, 0.89, 0.96, AMBER, 'glow', 0.02);
      for (const k of [-0.3, -0.1, 0.1, 0.3]) patch(kit, body, 1, 0.48, 0.73, k - 0.05, k + 0.05, 0x8d9296, true, 0.022);
      bumper(kit, body, 1, 0.16, 0.075, PLASTIC, true);
    },
    tail(kit, { body }) {
      pair(kit, body, -1, 0.5, 0.88, 0.78, 0.96, TAIL, 'glow', 0.016); pair(kit, body, -1, 0.42, 0.5, 0.78, 0.96, AMBER, 'glow', 0.016); bumper(kit, body, -1, 0.16, 0.075, PLASTIC, true); plate(kit, body, -1, up(body, -1, 0.6));
      // The handle.
      const [x, y, z] = body.spot(-1, up(body, -1, 0.82), 0.3, 0.03); kit.put([x, y, z], rounded(0.05, 0.05, 0.2), 0xd8301e, true);
    },
    side(kit, m) { line(kit, m, 0.5, 0.46, 0.02, PLASTIC); },
    cowl: { rows: [[0, 0.68, 0.7, 0.24], [0.05, 0.86, 0.88, 0.24], [0.3, 0.94, 0.97, 0.22], [0.9, 0.94, 0.97, 0.22], [1, 0.8, 0.86, 0.2]], low: { to: 0.4, color: 'accent', finish: 'gloss' },
      face(kit, c) { patch(kit, c, 1, 0.16, 0.84, -0.84, 0.84, 0x25282a, true, 0.008); for (const k of [-0.6, -0.3, 0, 0.3, 0.6]) patch(kit, c, 1, 0.24, 0.76, k - 0.05, k + 0.05, 0x8d9296, true, 0.026); } },
  },
};

/* ---------- Extras, for any of them ---------- */

export const EXTRAS = {
  /** Two racing stripes over the bonnet and the roof. */
  stripe(kit, { body, house, profile, colors }) {
    for (const s of BOTH) {
      const v = (a) => s * a, ahead = house ? house.x1 - 0.02 : 0;
      kit.add(body.skin(ahead, body.x1 - 0.02, v(0.05), v(0.17), 0.012, 20, 4), colors.accent, 'gloss');
      if (house) kit.add(house.skin(profile.roof[0], profile.roof[1], v(0.05), v(0.17), 0.02, 20, 4), colors.accent, 'gloss');
    }
  },
  /** Roof rails, and two bars across them. */
  rails(kit, { house, profile }) {
    const [a, b] = profile.roof, x0 = a + 0.12, x1 = b - 0.1;
    for (const s of BOTH) {
      const at = (x, lift) => house.point(x, s * 0.36, lift);
      tube(kit, [at(x0, 0.01), at(x0 + 0.1, 0.09), at((x0 + x1) / 2, 0.09), at(x1 - 0.1, 0.09), at(x1, 0.01)], 0.022, 0x9a9ea0, false, 7);
    }
    for (const x of [x0 + 0.3, x1 - 0.3]) kit.rod(house.point(x, -0.36, 0.1), house.point(x, 0.36, 0.1), 0.02, PLASTIC, true);
  },
  /** A strap over the boot, holding down whatever is under it. */
  strap(kit, { body }) { kit.add(body.skin(body.x0 + 0.22, body.x0 + 0.3, -0.7, 0.7, 0.016, 2, 30), 0x5a3a22, true); },
  /** A wing with nothing to say for itself. */
  wing(kit, { body, house, profile, colors }) {
    const x = house ? profile.roof[0] + 0.02 : body.x0 + 0.3, y = (house ? house.top(x) : body.top(x)) + 0.2;
    kit.put([x - 0.2, y, 0], rounded(0.42, 0.035, 1.5, 0.015).rotateZ(-0.12), colors.accent, 'gloss');
    for (const s of BOTH) { kit.put([x - 0.2, y, s * 0.75], rounded(0.46, 0.2, 0.03), colors.base, 'gloss'); kit.put([x - 0.1, y - 0.12, s * 0.4], rounded(0.16, 0.26, 0.03).rotateZ(0.2), PLASTIC, true); }
  },
};
