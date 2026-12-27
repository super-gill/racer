/**
 * More formula frames (formulaBodies.js): the other two makers', and three from teams that build their own.
 * Same tables, same rules. Looks only.
 *
 *   corebit    deepcut    a drill string with somebody inside it
 *   dragonfly  backyard   spruce, linen and wire, built in a shed by someone who can do sums
 *   sidecar    a team     the pilot sits off to one side, and a fuel pod balances them
 *   boxkite    a team     two pairs of wings and the least that will hold them together
 *   lantern    a team     a long roof of coloured glass
 */
import * as THREE from 'three';
import { STEEL, BLACK, CHROME, COPPER, BRASS, LAMP, RUBBER, rounded, bolt, ringX, discX, drumX, lathe, loft, skin, slab, sweep, tube } from './podKit.js';
import { CARBON, GLASS, SPRUCE, BOTH, foil, fin, hole, rider, cowl, innerPlane } from './formulaKit.js';

const { lerp } = THREE.MathUtils;
const LINEN = 0xeadfbe, YELLOW = 0xf0b21a, PANES = [0xd8342a, 0xf0a020, 0x2f9a5a, 0x2a6fc0, 0x8a3aa0];

/** A ridge wound round a body like the flute of a drill. radius(x), turns, from x0 to x1. */
function flute(kit, radius, x0, x1, turns, r, color, painted = false, start = 0) {
  const n = Math.round(turns * 14), points = Array.from({ length: n + 1 }, (_, i) => { const x = lerp(x0, x1, i / n), a = start + i / n * turns * Math.PI * 2, q = radius(x); return new THREE.Vector3(x, q * Math.cos(a), q * Math.sin(a)); });
  kit.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), n * 2, r, 5), color, painted);
}

export const TEAM_BODIES = {
  corebit(kit, { base }) {
    // One length of steel tube, a drill's point on the front, an open slot to lie in.
    const r = 0.36, y = -0.02;
    kit.at(new THREE.Matrix4().makeTranslation(0, y, 0), () => {
      kit.add(lathe([[0.2, -2.5], [r, -2.25], [r, 1.2]], 32), base, true);
      const cone = (x) => (x < 1.2 ? r : r * Math.max(0.02, 1 - ((x - 1.2) / 1.55) ** 1.25));
      kit.add(lathe(Array.from({ length: 10 }, (_, i) => { const x = 1.2 + i / 9 * 1.55; return [cone(x), x]; }), 30), 0x2b2926, true);
      for (const a of [0, 2.09, 4.19]) flute(kit, (x) => cone(x) + 0.012, 1.15, 2.68, 1.15, 0.036, CHROME, false, a);
      for (const x of [-2.1, -1.0, 1.12]) { kit.add(drumX(r + 0.045, 0.15, 30, true).translate(x, 0, 0), 0x1b1916, true); for (let i = 0; i < 12; i++) kit.add(bolt(0.026).translate(x, r + 0.045, 0).rotateX(i / 12 * Math.PI * 2), STEEL); }
      kit.put([-2.51, 0, 0], discX(0.2, 20), 0xff8a14, 'glow');
      // Warning bands down the tail.
      for (let i = 0; i < 4; i++) kit.add(skin(() => r, -1.92 + i * 0.22, -1.81 + i * 0.22, -180, 180, 0.01, 1, 30), 0x1b1916, true);
    });
    hole(kit, 0.02, 0.335, 0.25, 2.1, RUBBER);
    rider(kit, [-0.28, -0.18, 0], { suit: 0xf07a1a, helmet: 0xf4f1ea, visor: 0x14100c });
    kit.put([-0.1, 0.72, 0], drumX(0.05, 0.1, 12), LAMP, 'glow');
    kit.put([0.42, 0.42, 0], rounded(0.02, 0.24, 0.42).rotateZ(0.75), GLASS, 'glass');
    // A cage of thin bar behind the head, and rams that move the planes.
    for (const s of BOTH) {
      tube(kit, [[-0.55, 0.3, s * 0.2], [-0.6, 0.78, s * 0.17], [-0.62, 0.86, 0]], 0.028, base);
      kit.rod([-0.6, 0.78, s * 0.17], [-1.45, 0.32, s * 0.1], 0.022, base, true);
      kit.add(foil([[-1.35, 0.8, 0.0, s * 0.34, 0.05], [-1.7, 0.6, -0.12, s * 1.18, 0.05]]), 0x2b2926, true);
      kit.put([-1.99, 0.0, s * 1.2], rounded(0.86, 0.5, 0.03), base, true);
      for (const k of [-0.22, 0.06]) kit.put([-1.99 + k, 0.0, s * 1.22], rounded(0.1, 0.62, 0.012).rotateZ(-0.6), 0x1b1916, true);
      kit.rod([-0.95, 0.12, s * 0.38], [-1.5, -0.03, s * 0.85], 0.024, CHROME); kit.rod([-0.95, 0.12, s * 0.38], [-1.2, 0.05, s * 0.6], 0.044, base, true);
      kit.add(foil([[1.05, 0.42, -0.02, s * 0.34], [0.85, 0.28, -0.05, s * 0.78]]), base, true);
    }
  },

  dragonfly(kit, { base, accent }) {
    // Four long wings, a pole for a tail, and a basket for the pilot.
    kit.add(loft(sweep([[-0.95, 0.12, 0.12, 2, 0.08], [-0.5, 0.3, 0.31, 2.3, 0.02], [0.2, 0.31, 0.33, 2.4, -0.04], [0.9, 0.2, 0.22, 2.2, -0.1], [1.45, 0.05, 0.06, 2, -0.13], [1.55, 0.01, 0.01, 2, -0.13]]), 30), base, true);
    kit.add(lathe([[0.125, -0.95], [0.085, -1.6], [0.06, -2.9]], 16).translate(0, 0.09, 0), SPRUCE, true);
    for (const x of [-1.15, -1.55, -1.95, -2.35, -2.75]) kit.add(drumX(0.12 - (-x - 1) * 0.022, 0.06, 16, true).translate(x, 0.09, 0), COPPER);
    kit.add(lathe([[0.06, 1.35], [0.03, 1.7], [0, 1.78]], 14).translate(0, -0.13, 0), BRASS);
    hole(kit, -0.02, 0.26, 0.25, 1.5, 0x7a3a22);
    rider(kit, [-0.18, -0.2, 0], { suit: 0x6a4a2c, helmet: 0x7a3a22, goggles: true, scarf: accent });
    kit.put([0.33, 0.33, 0], new THREE.CylinderGeometry(0.22, 0.27, 0.2, 16, 1, true, Math.PI * 0.2, Math.PI * 0.6), GLASS, 'glass');
    for (const s of BOTH) {
      for (const [x, chord, back, tip, up] of [[0.3, 0.62, 0.12, 1.42, 0.42], [-0.55, 0.64, -0.42, 1.36, 0.62]]) {
        // Linen you can see the ribs through.
        const st = [[x, chord * 0.7, 0.1, s * 0.27, 0.03], [x + 0.1 + back * 0.5, chord, lerp(0.1, up, 0.55), s * 0.8, 0.03], [x + back, chord * 0.62, up, s * tip, 0.03]];
        kit.add(foil(st), LINEN, 'glass'); kit.add(foil(st.map(([a, c, y, z]) => [a - 0.01, c * 0.985, y - 0.006, z, 0.012])), LINEN, true);
        const at = (t, u) => { const [a, b] = t < 0.5 ? [st[0], st[1]] : [st[1], st[2]], k = t < 0.5 ? t * 2 : t * 2 - 1; return [lerp(a[0], b[0], k) - u * lerp(a[1], b[1], k), lerp(a[2], b[2], k) + 0.018, lerp(a[3], b[3], k)]; };
        for (const t of [0, 0.17, 0.33, 0.5, 0.67, 0.83, 1]) kit.rod(at(t, 0.02), at(t, 0.97), 0.014, SPRUCE, true, 4);
        for (const [t0, t1] of [[0, 0.5], [0.5, 1]]) kit.rod(at(t0, 0.02), at(t1, 0.02), 0.022, SPRUCE, true, 5);
        const tipAt = at(0.93, 0.3); kit.put([tipAt[0], tipAt[1] + 0.012, tipAt[2]], new THREE.CylinderGeometry(0.1, 0.1, 0.012, 16), accent, true);
        for (const t of [0.5, 0.95]) kit.rod([-0.1, 0.62, s * 0.05], at(t, 0.3), 0.006, STEEL, false, 4);
      }
      kit.add(foil([[-2.5, 0.42, 0.12, s * 0.04], [-2.75, 0.3, 0.14, s * 0.62]]), base, true);
      kit.rod([-0.45, 0.22, s * 0.16], [-0.1, 0.63, 0], 0.02, SPRUCE, true); kit.rod([0.28, 0.2, s * 0.16], [-0.1, 0.63, 0], 0.02, SPRUCE, true);
    }
    kit.add(fin([[-2.45, 0.55, 0.1, 0, 0.05], [-2.78, 0.34, 0.66, 0, 0.05]]), base, true);
  },

  sidecar(kit, { base, accent }) {
    // The long half has everything in it but the who has the short half.
    const z0 = -0.42, z1 = 0.78;
    kit.add(loft(sweep([[-2.7, 0.03, 0.03, 2, 0.16], [-1.7, 0.24, 0.22, 2.2, 0.08], [-0.4, 0.31, 0.3, 2.4, 0], [1.0, 0.22, 0.23, 2.3, -0.09], [2.2, 0.09, 0.1, 2.1, -0.17], [2.85, 0.01, 0.01, 2, -0.19]]), 34).translate(0, 0, z0), base, true);
    kit.add(loft(sweep([[-1.66, 0.262, 0.245, 2.2, 0.078], [-1.3, 0.3, 0.281, 2.3, 0.055], [-1.0, 0.318, 0.3, 2.35, 0.035]]), 30).translate(0, 0, z0), accent, true);
    kit.add(loft(sweep([[1.55, 0.178, 0.19, 2.2, -0.13], [2.2, 0.104, 0.115, 2.1, -0.17], [2.87, 0.01, 0.01, 2, -0.19]]), 30).translate(0, 0, z0), accent, true);
    kit.add(loft(sweep([[-1.55, 0.03, 0.03, 2, 0.14], [-0.8, 0.27, 0.27, 2.2, 0.08], [0.0, 0.3, 0.32, 2.4, 0], [0.8, 0.19, 0.2, 2.2, -0.08], [1.5, 0.01, 0.02, 2, -0.12]]), 32).translate(0, 0, z1), accent, true);
    // The bridge: two wings, one ahead of the other, and a brace.
    kit.add(foil([[0.65, 0.6, -0.04, z0 + 0.2, 0.05], [0.55, 0.55, -0.04, z1 - 0.2, 0.05]]), CARBON, true);
    kit.add(foil([[-0.75, 0.62, 0.05, z0 + 0.18, 0.05], [-0.6, 0.55, 0.05, z1 - 0.18, 0.05]]), CARBON, true);
    kit.rod([0.3, 0.0, z0 + 0.2], [-0.8, 0.06, z1 - 0.2], 0.016, STEEL, false, 6);
    kit.at(new THREE.Matrix4().makeTranslation(0, 0, z1), () => {
      hole(kit, -0.08, 0.275, 0.24, 1.6, 0x7a3a22);
      rider(kit, [-0.24, -0.18, 0], { suit: 0x23262c, helmet: base, visor: 0x2a1408 });
      kit.put([0.3, 0.31, 0], new THREE.CylinderGeometry(0.22, 0.28, 0.2, 18, 1, true, Math.PI * 0.2, Math.PI * 0.6).scale(1.3, 1, 1), GLASS, 'glass');
    });
    // One fin, on the long side; one long wing out over the short one.
    kit.add(fin([[-1.55, 0.95, 0.2, z0, 0.05], [-2.15, 0.5, 1.02, z0, 0.05]]), base, true);
    kit.add(foil([[-2.12, 0.5, 1.0, z0 - 0.4], [-2.12, 0.5, 1.02, z0], [-2.0, 0.4, 0.94, 1.12]]), accent, true);
    kit.rod([-1.3, 0.12, z1], [-2.2, 0.93, 1.0], 0.02, CARBON, true);
    for (let i = 0; i < 5; i++) tube(kit, [[0.75 - i * 0.2, 0.2, z0 - 0.14], [0.68 - i * 0.2, 0.31, z0 - 0.25], [0.5 - i * 0.2, 0.33, z0 - 0.3]], 0.034, CHROME, false);
  },

  boxkite(kit, { base, accent }) {
    // Two boxes of wing on four poles. The pilot lies in the front one.
    const lo = -0.22, hi = 0.52, w = 1.02;
    const box = (x, chord, colors) => {
      for (const [y, c] of [[lo, colors[0]], [hi, colors[1]]]) kit.add(foil([[x, chord, y, -w, 0.045], [x + 0.1, chord, y, 0, 0.045], [x, chord, y, w, 0.045]]), c, true);
      for (const s of BOTH) {
        kit.add(slab([[x + 0.03, lo - 0.05], [x - chord, lo - 0.05], [x - chord - 0.08, hi + 0.06], [x - 0.05, hi + 0.06]], 0.025, s * w), colors[1], true);
        kit.rod([x - 0.06, lo, s * (w - 0.03)], [x - 0.02, hi, s * 0.06], 0.008, STEEL, false, 4); kit.rod([x - 0.06, hi, s * (w - 0.03)], [x - 0.02, lo, s * 0.06], 0.008, STEEL, false, 4);
      }
    };
    box(0.95, 0.62, [accent, base]);
    box(-1.75, 0.72, [accent, base]);
    for (const s of BOTH) for (const y of [lo, hi]) kit.rod([0.7, y, s * 0.62], [-2.1, y, s * 0.62], 0.024, CARBON, true, 6);
    kit.add(loft(sweep([[-1.9, 0.02, 0.02, 2, 0.06], [-1.1, 0.15, 0.17, 2.2, 0.03], [-0.2, 0.25, 0.31, 2.8, 0], [0.8, 0.19, 0.25, 2.4, -0.04], [1.9, 0.09, 0.12, 2.1, -0.12], [2.55, 0.01, 0.01, 2, -0.16]]), 32), base, true);
    kit.add(loft(sweep([[1.62, 0.127, 0.16, 2.2, -0.095], [2.0, 0.082, 0.106, 2.1, -0.125], [2.57, 0.01, 0.01, 2, -0.16]]), 26), accent, true);
    hole(kit, -0.22, 0.215, 0.24, 1.7);
    rider(kit, [-0.45, -0.24, 0], { suit: 0xf4f1ea, helmet: accent, visor: 0x14100c });
    // A tail of ribbons: it would not be a kite without one.
    for (let i = 0; i < 4; i++) { const x = -2.0 - i * 0.24, y = 0.06 + Math.sin(i * 1.3) * 0.06; kit.rod([x, y, 0], [x - 0.24, 0.06 + Math.sin((i + 1) * 1.3) * 0.06, 0], 0.01, CARBON, true, 4); for (const s of BOTH) kit.put([x - 0.2, y, s * 0.08], new THREE.ConeGeometry(0.07, 0.16, 4).rotateX(-s * Math.PI / 2), i % 2 ? base : accent, true); }
  },

  lantern(kit, { base, accent }) {
    // A slim black hull with a ridge of leaded glass from end to end.
    const shape = [[-2.7, 0.04, 0.05, 2, 0.1], [-1.9, 0.18, 0.28, 2.4, 0.04], [-0.8, 0.27, 0.43, 2.7, -0.03], [0.4, 0.25, 0.42, 2.7, -0.07], [1.6, 0.15, 0.27, 2.4, -0.14], [2.75, 0.02, 0.04, 2, -0.2]];
    kit.add(loft(sweep(shape), 38), base, true);
    const n = 15, x0 = -2.2, x1 = 1.75, at = (i) => { const t = i / n, x = lerp(x0, x1, t), k = Math.sin(Math.PI * Math.min(1, t * 1.02) ** 0.85); return [x, 0.06 + 0.13 * k - t * 0.1, 0.07 + 0.24 * k, 0.12 + 0.62 * k - t * 0.13]; };
    for (let i = 0; i < n; i++) for (const s of BOTH) {
      const [xa, ya, za, ta] = at(i), [xb, yb, zb, tb] = at(i + 1), mid = (y, t) => lerp(y, t, 0.58), out = 0.82;
      const pane = (rows, c) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(), 3)); g.setIndex([0, 1, 2, 1, 3, 2]); g.computeVertexNormals(); kit.add(g, c, 'glow'); };
      // Round the pilot the glass is clear.
      const clear = i > 5 && i < 10, tone = (k) => new THREE.Color(PANES[(i * 2 + k + (s > 0 ? 0 : 1)) % 5]).multiplyScalar(0.8);
      if (!clear) { pane([[xa, ya, s * za], [xb, yb, s * zb], [xa, mid(ya, ta), s * za * out], [xb, mid(yb, tb), s * zb * out]], tone(0)); pane([[xa, mid(ya, ta), s * za * out], [xb, mid(yb, tb), s * zb * out], [xa, ta, 0], [xb, tb, 0]], tone(3)); }
      for (const [p, q] of [[[xa, ya, s * za], [xa, mid(ya, ta), s * za * out]], [[xa, mid(ya, ta), s * za * out], [xa, ta, 0]], [[xa, mid(ya, ta), s * za * out], [xb, mid(yb, tb), s * zb * out]], [[xa, ta, 0], [xb, tb, 0]], [[xa, ya, s * za], [xb, yb, s * zb]]]) kit.rod(p, q, 0.015, BRASS, false, 5);
    }
    rider(kit, [-0.2, -0.3, 0], { suit: 0x2a2c34, helmet: accent, visor: 0x14100c });
    for (const s of BOTH) {
      kit.add(foil([[-1.35, 0.95, 0.0, s * 0.3, 0.05], [-2.05, 0.45, 0.06, s * 1.1, 0.05]]), base, true);
      kit.add(fin([[-2.0, 0.5, 0.03, s * 1.1, 0.06], [-2.35, 0.32, 0.55, s * 1.16, 0.06]]), accent, true);
      kit.put([-2.3, 0.6, s * 1.165], new THREE.SphereGeometry(0.07, 12, 8), 0xffc060, 'glow');
      kit.add(foil([[1.95, 0.4, -0.14, s * 0.18], [1.65, 0.24, -0.12, s * 0.62]]), accent, true);
      kit.rod([1.5, -0.08, s * 0.29], [-0.8, 0.0, s * 0.44], 0.014, BRASS, false, 5);
    }
  },
};

const RACE = 'italic 900 140px "Arial Black", Arial, sans-serif', STENCIL = '700 190px "Courier New", monospace', SERIF = '900 140px Georgia, serif';
export const TEAM_FITTINGS = {
  corebit: { long: 4.8, half: 1.1, tow: [0.85, -0.02, 0.36], number: [-1.99, 0.02, 1.228, 0.36, 0, 0, { ink: '#1a1814', paper: '#f0eee6', font: STENCIL }], ads: [[-0.45, 0.0, 0.375, 0.28, 0]], badge: null },
  dragonfly: { long: 4.4, half: 1.2, tow: [0.9, -0.1, 0.21], number: [-2.76, 0.4, 0.03, 0.26, 0, 0, { ink: '#f0e6cc', paper: null, font: SERIF }], ads: [[0.0, 0.0, 0.34, 0.24, 0]], badge: null },
  sidecar: { long: 5.0, half: 1.0, tow: [1.0, -0.1, 0.72], number: [-1.98, 0.55, 0.045, 0.3, 0, 0, { ink: '#f4f1ea', paper: null, font: RACE }], ads: [], badge: null },
  boxkite: { long: 4.4, half: 1.02, tow: [0.7, -0.2, 0.62], number: [-2.1, 0.15, 1.035, 0.42, 0, 0, { ink: '#f4f1ea', paper: null, font: RACE }], ads: [[0.62, 0.15, 1.035, 0.32, 0]], badge: null },
  lantern: { long: 5.2, half: 1.1, tow: [1.35, -0.12, 0.31], number: [-0.95, -0.05, 0.43, 0.28, 0, 0, { ink: '#f0c060', paper: null, font: SERIF }], ads: [[0.3, -0.07, 0.43, 0.26, 0]], badge: null },
};

export const TEAM_INTAKES = {
  // The bit: air goes in between the flutes.
  corebit(kit, { front, R, I, room, colors }) {
    const back = Math.min(room, front - 1.2), x1 = front + 1.35, r = I * 0.98;
    kit.add(lathe([[R, back - 0.4], [r, back], [r, front - 0.35], [r * 0.92, front - 0.3]], 34), colors.base, true);
    for (const x of [back + 0.1, front - 0.48]) { kit.add(drumX(r * 1.05, 0.16, 32, true).translate(x, 0, 0), 0x1b1916, true); for (let i = 0; i < 12; i++) kit.add(bolt(0.03).translate(x, r * 1.05, 0).rotateX(i / 12 * Math.PI * 2), STEEL); }
    kit.put([front - 0.34, 0, 0], discX(r * 0.93, 30), BLACK, true);
    const cone = (x) => r * 0.72 * Math.max(0.02, 1 - Math.max(0, (x - front + 0.35) / (x1 - front + 0.35)) ** 1.4);
    kit.add(lathe(Array.from({ length: 10 }, (_, i) => { const x = lerp(front - 0.4, x1, i / 9); return [cone(x), x]; }), 28), 0x2b2926, true);
    for (const a of [0, 2.09, 4.19]) flute(kit, (x) => cone(x) + 0.02, front - 0.35, x1 - 0.06, 1.2, 0.05, CHROME, false, a);
    for (let i = 0; i < 6; i++) kit.add(rounded(0.3, r * 0.3, 0.04).translate(front - 0.42, r * 0.82, 0).rotateX(i / 6 * Math.PI * 2), YELLOW, true);
    for (let i = 0; i < 3; i++) kit.add(skin(() => r, lerp(back, front, 0.35) + i * 0.2, lerp(back, front, 0.35) + 0.1 + i * 0.2, -180, 180, 0.01, 1, 32), 0x1b1916, true);
  },
  // Bent ply hoops with linen over them, and a turned brass mouth.
  dragonfly(kit, { front, R, I, room, colors }) {
    const back = Math.min(room, front - 1.2), x1 = front + 0.95, r = (x) => { const t = Math.max(0, (x - back) / (x1 - back)); return lerp(R * 1.04, I * 0.66, t ** 2.2); };
    kit.add(lathe([[R, back - 0.4], ...[0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => [r(lerp(back, x1, t)), lerp(back, x1, t)])], 36), LINEN, true);
    for (let i = 0; i < 12; i++) kit.add(skin(r, back, x1 - 0.02, i * 30 - 1.6, i * 30 + 1.6, 0.012, 8, 1), SPRUCE, true);
    for (const t of [0.02, 0.34, 0.66]) { const x = lerp(back, x1, t); kit.add(ringX(r(x) + 0.008, 0.024, 36, 6), SPRUCE, true).translate(x, 0, 0); }
    kit.add(skin(r, lerp(back, x1, 0.72), lerp(back, x1, 0.9), -180, 180, 0.018, 3, 36), colors.base, true);
    kit.add(lathe([[r(x1), x1 - 0.1], [r(x1) * 1.12, x1 + 0.06], [r(x1) * 1.06, x1 + 0.12], [r(x1) * 0.88, x1], [r(x1) * 0.8, x1 - 0.5]], 36), BRASS);
    kit.put([x1 - 0.35, 0, 0], discX(r(x1) * 0.86, 28), BLACK, true);
    for (let i = 0; i < 4; i++) kit.add(new THREE.SphereGeometry(I * 0.28, 12, 8).scale(0.12, 1.05, 0.5).rotateY(0.75).translate(x1 - 0.12, I * 0.3, 0).rotateX(i / 4 * Math.PI * 2), SPRUCE, true);
    kit.add(lathe([[0.12, x1 - 0.25], [0.1, x1], [0, x1 + 0.2]], 16), BRASS);
  },
  // Cut off on the slant, the low side leading.
  sidecar(kit, { front, R, I, room, colors }) {
    const back = Math.min(room, front - 1.2), x1 = front + 0.75, r = I * 1.0;
    const cut = (geo, k) => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), t = Math.max(0, (x - back) / (x1 - back)); p.setX(i, x - t * t * p.getY(i) * k); } geo.computeVertexNormals(); return geo; };
    kit.add(cut(lathe([[R, back - 0.5], [R * 1.05, back], [r * 1.04, lerp(back, x1, 0.4)], [r, lerp(back, x1, 0.75)], [r * 0.92, x1 - 0.06]], 40), 1.15), colors.base, true);
    kit.add(cut(lathe([[r * 1.0, lerp(back, x1, 0.78)], [r * 0.99, lerp(back, x1, 0.84)], [r * 0.935, x1 - 0.06], [r * 0.89, x1], [r * 0.83, x1 - 0.08], [r * 0.78, x1 - 0.6]], 40).scale(1, 1.012, 1.012), 1.15), colors.accent, true);
    kit.add(cut(discX(r * 0.8, 32).translate(x1 - 0.55, 0, 0), 1.15), BLACK, true);
    kit.add(lathe([[r * 0.3, x1 - 0.75], [r * 0.24, x1 - 0.2], [0, x1 + 0.35]], 22), CHROME);
  },
  // Square, like everything else about it.
  boxkite(kit, { front, R, I, room, colors }) {
    const back = Math.min(room, front - 1.2), x1 = front + 0.85, h = I * 0.8;
    kit.add(cowl(R, back, [[lerp(back, x1, 0.5), h * 1.06, h * 1.06, 5], [x1 - 0.2, h, h, 8]]), colors.base, true);
    kit.add(loft([[x1 - 0.35, h * 1.02, h * 1.02, 8], [x1, h, h, 8], [x1, h * 0.92, h * 0.92, 8], [x1 - 0.5, h * 0.84, h * 0.84, 8]], 48), colors.accent, true);
    kit.add(loft([[x1 - 0.42, h * 0.88, h * 0.88, 8], [x1 - 0.42, 0.01, 0.01, 2]], 40), BLACK, true);
    // A box of wing round the mouth, held off it by the corners.
    const w = h * 1.42;
    for (const s of BOTH) {
      kit.add(foil([[x1 + 0.15, 0.42, s * w, -w, 0.05], [x1 + 0.15, 0.42, s * w, w, 0.05]]), colors.accent, true);
      kit.put([x1 - 0.06, 0, s * w], rounded(0.42, w * 2, 0.024), colors.base, true);
      for (const t of BOTH) kit.rod([x1 - 0.15, s * h * 0.85, t * h * 0.85], [x1 - 0.1, s * w * 0.97, t * w * 0.97], 0.018, CARBON, true, 5);
    }
  },
  // A row of coloured lights round a dark throat.
  lantern(kit, { front, R, I, room, colors }) {
    const back = Math.min(room, front - 1.2), x1 = front + 1.0, r = (x) => { const t = Math.min(1, Math.max(0, (x - back) / (x1 - back))); return lerp(R * 1.05, I * 0.74, t ** 1.8); };
    kit.add(lathe([[R, back - 0.45], ...[0, 0.25, 0.5, 0.75, 1].map((t) => [r(lerp(back, x1, t)), lerp(back, x1, t)])], 36), colors.base, true);
    const a0 = lerp(back, x1, 0.34), a1 = lerp(back, x1, 0.86);
    for (let i = 0; i < 12; i++) for (const [k, [u, v]] of [[a0, (a0 + a1) / 2], [(a0 + a1) / 2, a1]].entries()) kit.add(skin(r, u + 0.02, v - 0.02, i * 30 + 2, i * 30 + 28, 0.014, 3, 3), new THREE.Color(PANES[(i * 2 + k * 3) % 5]).multiplyScalar(0.8), 'glow');
    for (const x of [a0, (a0 + a1) / 2, a1]) kit.add(ringX(r(x) + 0.012, 0.024, 36, 6), BRASS).translate(x, 0, 0);
    for (let i = 0; i < 12; i++) kit.add(skin(r, a0, a1, i * 30 - 2, i * 30 + 2, 0.022, 5, 1), BRASS);
    kit.add(lathe([[r(x1) * 1.01, x1 - 0.06], [r(x1) * 0.95, x1 + 0.03], [r(x1) * 0.86, x1 - 0.04], [r(x1) * 0.8, x1 - 0.5]], 36), BRASS);
    kit.put([x1 - 0.4, 0, 0], discX(r(x1) * 0.86, 28), BLACK, true);
    kit.add(lathe([[I * 0.24, x1 - 0.4], [I * 0.2, x1], [0, x1 + 0.4]], 20), colors.accent, true);
    innerPlane(kit, lerp(back, x1, 0.25), 0, R * 1.0, R + 0.6, colors, 0.3, 0.6);
  },
};
export const TEAM_MOUTHS = { corebit: [-0.2, 0.98, 0.98, 2, 0], dragonfly: [1.08, 0.72, 0.72, 2, 0], sidecar: [1.2, 0.95, 0.95, 2, 0], boxkite: [0.87, 0.78, 0.78, 8, 0], lantern: [1.03, 0.72, 0.72, 2, 0] };
