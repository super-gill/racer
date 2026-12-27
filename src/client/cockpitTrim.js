/**
 * The inside of each maker's cockpit, for the view from the seat: what the dashboard (dashboard.js) is made of, the
 * colours of its dials, what stands on the cowl, the window's frame and the driver's gloves. The instruments are the
 * same ones in the same places for everybody. Looks only.
 *
 * The stock cockpit is the plain one: a bare panel and no frame. A kitbashed or legendary pod takes the trim of
 * whoever made its cockpit (FAMILY).
 *
 * Space: the driver's eye is the origin, x right, y up, -z ahead, as in dashboard.js. What stands on the cowl keeps
 * out of the middle, and the frame hugs the sides and top, so that nothing is between you and the road.
 */
import * as THREE from 'three';
import { makerOfBody } from '../shared/kitbash.js';
import { looksOf } from '../shared/makerLooks.js';
import { isStripped } from '../shared/roadMachines.js';
import { placeBits } from './kitBits.js';
import { CUES } from './roadCues.js';
import { Kit, DRESS_MATERIALS, STEEL, DARK, BLACK, RUBBER, CHROME, BRASS, COPPER, LAMP, rounded, rivet, tube } from './podKit.js';

const BOTH = [-1, 1];
export const PANEL_Z = -0.9;
const FRAME_Z = -0.92;           // just this side of the glass (windowCracks.js)
const TIMBER = 0x8a5a30, CREAM = 0xe8dcc0, YELLOW = 0xe0a81e, CARBON = 0x1d1f22, TITANIUM = 0xa7a49c, CYAN = 0x59f0ff;

/** The cowl: arches over the panel from its padded edge, narrowing towards the nose. */
export function cowlPoint(across, along, out) {
  const half = 1.45 - 0.95 * along, peak = -0.235 - 0.055 * along;
  return out.set(across * half, peak - 0.5 * Math.abs(across) ** 2.6, PANEL_Z - 0.8 * along);
}
const _p = new THREE.Vector3();
/** Draws something standing on the cowl, with its own origin where it stands. size: times. turn: radians. */
function onCowl(kit, across, along, draw, { size = 1, turn = 0, lift = 0 } = {}) {
  cowlPoint(across, along, _p);
  kit.at(new THREE.Matrix4().compose(new THREE.Vector3(_p.x, _p.y + lift, _p.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, turn, -across * 0.45)), new THREE.Vector3(size, size, size)), draw);
}
/** A row of something along the edge of the cowl. */
const alongEdge = (count, reach, along, each) => { for (let i = 0; i < count; i++) { cowlPoint((i / (count - 1) * 2 - 1) * reach, along, _p); each(_p.x, _p.y, _p.z, i); } };
/** A disc or a drum facing the driver. */
const facing = (r, deep = 0.01, sides = 18) => new THREE.CylinderGeometry(r, r, deep, sides).rotateX(Math.PI / 2);
const hoop = (r, thick, sides = 22) => new THREE.TorusGeometry(r, thick, 6, sides);
/** A bar of the frame between two points of the window, square or round. */
function bar(kit, [x0, y0], [x1, y1], wide, deep, color, painted = true, z = FRAME_Z) {
  const long = Math.hypot(x1 - x0, y1 - y0);
  kit.add(rounded(wide, long, deep, 0.008).rotateZ(-Math.atan2(x1 - x0, y1 - y0)).translate((x0 + x1) / 2, (y0 + y1) / 2, z), color, painted);
}
/** Little switches in a row, on a plate facing the driver: some up, some down. */
function switches(kit, x, y, z, count, plate, pitch = 0.026) {
  kit.put([x, y, z], rounded(count * pitch + 0.012, 0.045, 0.012), plate, true);
  for (let i = 0; i < count; i++) {
    const at = x + (i - (count - 1) / 2) * pitch;
    kit.put([at, y - 0.004, z + 0.008], facing(0.006, 0.006, 8), STEEL);
    kit.rod([at, y - 0.004, z + 0.01], [at, y + (i * 7 % 3 ? 0.012 : -0.018), z + 0.026], 0.0028, i * 5 % 4 ? CHROME : 0xd2301e, i * 5 % 4 === 0, 6);
  }
}

/* ---------- What the panel is made of ---------- */

/** Draws a square of panel, 512 pixels for half a unit, that repeats. */
const FACES = {
  /** Painted plate, knocked about: a rivet in every corner. */
  plate(g, random, paint, scratch) {
    g.fillStyle = paint; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 90; i++) { g.fillStyle = i % 3 ? 'rgba(0, 0, 0, 0.12)' : scratch; g.fillRect(random() * 512, random() * 512, 4 + random() * 34, 1 + random() * 2.5); }
    g.strokeStyle = 'rgba(0, 0, 0, 0.45)'; g.lineWidth = 4; g.strokeRect(2, 2, 508, 508);
    for (const x of [26, 256, 486]) for (const y of [26, 486]) { g.fillStyle = 'rgba(0, 0, 0, 0.5)'; g.beginPath(); g.arc(x + 1, y + 2, 9, 0, 7); g.fill(); g.fillStyle = scratch; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); }
  },
  /** Suede, with two lines of stitching. */
  suede(g, random, paint, thread) {
    g.fillStyle = paint; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 5000; i++) { g.fillStyle = i % 2 ? 'rgba(255, 255, 255, 0.035)' : 'rgba(0, 0, 0, 0.12)'; g.fillRect(random() * 512, random() * 512, 3, 3); }
    g.strokeStyle = thread; g.lineWidth = 5; g.setLineDash([18, 10]);
    for (const x of [122, 138]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); }
    g.setLineDash([]);
  },
  /** Planks with a grain, and a nail at each end. */
  planks(g, random, paint, dark) {
    for (let i = 0; i < 4; i++) {
      g.fillStyle = paint; g.fillRect(0, i * 128, 512, 128);
      g.fillStyle = `rgba(0, 0, 0, ${0.05 + 0.2 * random()})`; g.fillRect(0, i * 128, 512, 128);
      g.strokeStyle = 'rgba(40, 20, 8, 0.3)'; g.lineWidth = 2;
      for (let k = 0; k < 9; k++) { const y = i * 128 + 8 + k * 13, bend = (random() - 0.5) * 14; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(170, y + bend, 340, y - bend, 512, y); g.stroke(); }
      g.fillStyle = dark; g.fillRect(0, i * 128, 512, 5);
      for (const x of [22, 490]) { g.beginPath(); g.arc(x, i * 128 + 64, 6, 0, 7); g.fill(); }
    }
  },
  /** Varnish: one wide piece of figured wood. */
  veneer(g, random, paint) {
    g.fillStyle = paint; g.fillRect(0, 0, 512, 512);
    for (let k = 0; k < 60; k++) { const y = random() * 512, bend = 20 * Math.sin(k); g.strokeStyle = k % 3 ? 'rgba(50, 14, 4, 0.22)' : 'rgba(255, 190, 110, 0.12)'; g.lineWidth = 1 + random() * 5; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(170, y + bend, 340, y - bend, 512, y); g.stroke(); }
  },
  /** Metal turned in overlapping swirls. */
  turned(g) {
    g.fillStyle = '#8d9092'; g.fillRect(0, 0, 512, 512);
    for (let y = 0; y <= 8; y++) for (let x = 0; x <= 8; x++) for (let r = 38; r > 2; r -= 6) { g.strokeStyle = r % 12 < 6 ? 'rgba(255, 255, 255, 0.26)' : 'rgba(30, 32, 36, 0.24)'; g.lineWidth = 4; g.beginPath(); g.arc(x * 64, y * 64, r, 0, 7); g.stroke(); }
  },
  /** Woven black cloth set in resin. */
  carbon(g) {
    g.fillStyle = '#202327'; g.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { g.fillStyle = (x + y) % 4 < 2 ? '#30343a' : '#181a1d'; g.fillRect(x * 16, y * 16, 15, 15); }
  },
};

/* ---------- The makers ---------- */

const STOCK = {
  panel: null, metal: 0.3, bezel: 0x9a9184, padding: 0x1b1612, cowl: null, cowlMetal: 0.3, case: '#5d6a3a',
  tone: { face: '#14100c', ink: '#ffcf8a', dim: '#9c8060', ok: '#9fdc6a', blue: '#5aa8ff', warm: '#ff9a3c', needle: 0xfff4e0, unlit: '#241c15', unlitInk: '#6b5844' },
  gloves: { leather: 0x55504a, trim: 0xb4662a, cloth: 0xa8946c },
};
/** Dials with dark ink on a pale face. */
const PALE = { face: '#e6d9b8', ink: '#2b1a0e', dim: '#7a5c3a', ok: '#256b1e', blue: '#1b559c', warm: '#a84e0c', needle: 0x8a1410, unlit: '#4a3826', unlitInk: '#a08a68' };

/**
 * A maker's trim, over the stock one. panel: [what it is made of, its colours]. cowl: its colour, if not the pod's
 * paint. dress(kit, colours): what is on the cowl and the panel. frame(kit, colours): what is round the window.
 */
const TRIMS = {
  // A drawing room at speed: veneer from door to door, cream dials, and stitched leather over the top.
  luxury: {
    panel: ['veneer', '#5a2e16'], metal: 0.05, bezel: 0xdfe3e8, padding: 0x8a4a2a, case: '#4a2a18', tone: PALE,
    gloves: { leather: 0x3a2418, trim: 0xd8b45a, cloth: 0x3a4048 },
    dress(kit) {
      const stitched = [];
      alongEdge(45, 0.96, 0.0, (x, y, z, i) => { if (i % 2) stitched.push([x, y, z]); });
      for (const [x, y, z] of stitched) kit.put([x, y + 0.005, z + 0.02], rounded(0.02, 0.003, 0.003).rotateZ(-x * 0.6), CREAM, true);
      onCowl(kit, 0, 0.17, () => { kit.put([0, 0.03, 0], hoop(0.034, 0.006), CHROME); kit.put([0, 0.03, -0.004], facing(0.033, 0.012), CREAM, true); kit.rod([0, 0.03, 0.004], [0, 0.052, 0.004], 0.0025, BLACK, true, 4); kit.rod([0, 0.03, 0.004], [0.014, 0.024, 0.004], 0.0025, BLACK, true, 4); });
    },
    frame(kit) {
      for (const s of BOTH) tube(kit, [[s * 1.2, -0.5, FRAME_Z], [s * 1.02, 0.2, FRAME_Z], [s * 0.86, 0.56, FRAME_Z], [s * 0.6, 0.66, FRAME_Z], [0, 0.68, FRAME_Z]], 0.018, CHROME, false, 8);
    },
  },
  // Not a maker's: any road machine once its trim is out (shared/roadMachines.js). Bare panel, tape, and the cage.
  stripped: {
    panel: ['plate', '#3a3d40', 'rgba(190, 196, 200, 0.4)'], bezel: 0x2a2c2f, padding: 0x15171a, case: '#2c2f33',
    gloves: { leather: 0x2a2c2f, trim: 0xc23a2a, cloth: 0x3a3d40 },
    dress(kit) {
      switches(kit, 0.8, -0.44, PANEL_Z + 0.012, 5, 0x22252a);
      switches(kit, -0.8, -0.44, PANEL_Z + 0.012, 4, 0x22252a);
      for (const s of BOTH) onCowl(kit, s * 0.4, 0.3, () => { kit.put([0, 0.006, 0], rounded(0.14, 0.01, 0.02), 0xc23a2a, true); kit.put([0, 0.006, 0.05], rounded(0.1, 0.01, 0.02), 0xe8e4d8, true); });
    },
    frame(kit) {
      for (const s of BOTH) {
        tube(kit, [[s * 1.16, -0.6, FRAME_Z], [s * 1.08, 0.2, FRAME_Z], [s * 0.98, 0.48, FRAME_Z], [s * 0.8, 0.6, FRAME_Z], [0, 0.64, FRAME_Z]], 0.026, 0xd8dcdf, true, 8);
        bar(kit, [s * 1.09, 0.12], [s * 0.86, 0.57], 0.034, 0.034, 0xd8dcdf);
        kit.put([s * 1.1, 0.02, FRAME_Z], hoop(0.03, 0.008, 12), STEEL);
      }
    },
  },
  garrison: {
    panel: ['plate', '#4a4e38', 'rgba(170, 165, 140, 0.55)'], bezel: 0x2a2b26, padding: 0x5a5236, case: '#454b34',
    tone: { ...STOCK.tone, face: '#10120e', ink: '#d8e0a8', dim: '#8a9068', needle: 0xe8f0c0, unlit: '#1c1f16', unlitInk: '#5f654a' },
    gloves: { leather: 0x4a4634, trim: 0x6a6a48, cloth: 0x5d6244 },
    dress(kit, { base }) {
      alongEdge(27, 0.62, 0.07, (x, y, z) => kit.put([x, y + 0.003, z], rivet(0.007), STEEL));
      // A periscope on one side, a tin of something on the other, and a strap to hold on to.
      onCowl(kit, -0.36, 0.28, () => {
        kit.put([0, 0.05, 0], rounded(0.12, 0.12, 0.09, 0.012), base, true);
        kit.put([0, 0.065, 0.047], rounded(0.09, 0.045, 0.006), 0x18302c, true);
        for (const s of BOTH) { kit.put([s * 0.074, 0.05, 0], new THREE.CylinderGeometry(0.018, 0.018, 0.03, 10).rotateZ(Math.PI / 2), DARK, true); kit.put([s * 0.045, 0.115, 0], rivet(0.007), STEEL); }
        kit.put([0, 0.108, 0.06], rounded(0.13, 0.012, 0.05), DARK, true);
      });
      onCowl(kit, 0.37, 0.25, () => {
        kit.put([0, 0.045, 0], rounded(0.15, 0.09, 0.08, 0.01), 0x5a5a38, true);
        kit.put([0, 0.092, 0], rounded(0.156, 0.012, 0.086), 0x4a4a30, true);
        kit.put([0, 0.075, 0.043], rounded(0.03, 0.035, 0.008), STEEL);
        for (const s of BOTH) kit.put([s * 0.045, 0.04, 0.0415], rounded(0.04, 0.006, 0.002), YELLOW, true);
      }, { turn: -0.2 });
      switches(kit, -0.78, -0.42, PANEL_Z + 0.01, 5, 0x3a3d2c);
      switches(kit, 0.78, -0.42, PANEL_Z + 0.01, 5, 0x3a3d2c);
    },
    frame(kit, { base }) {
      // Plate all round, as thick as your arm, with the corners filled in.
      const dark = new THREE.Color(base).multiplyScalar(0.7);
      kit.put([0, 0.665, FRAME_Z], rounded(2.6, 0.13, 0.07, 0.01), dark, true);
      for (const s of BOTH) {
        bar(kit, [s * 1.2, -0.7], [s * 1.12, 0.75], 0.17, 0.07, dark);
        bar(kit, [s * 1.12, 0.36], [s * 0.8, 0.68], 0.12, 0.075, dark);
        for (let i = 0; i < 9; i++) kit.put([s * (1.085 - i * 0.002), -0.35 + i * 0.09, FRAME_Z + 0.037], rivet(0.012), STEEL);
        for (let i = 0; i < 3; i++) kit.put([s * (1.0 - i * 0.075), 0.46 + i * 0.075, FRAME_Z + 0.04], rivet(0.012), STEEL);
      }
      for (let i = 0; i < 13; i++) kit.put([(i - 6) * 0.12, 0.625, FRAME_Z + 0.037], rivet(0.012), STEEL);
    },
  },

  vellani: {
    panel: ['suede', '#26211f', '#c8323a'], bezel: 0xdfe3e8, padding: 0x5a1218, case: '#2c2e34', cowlMetal: 0.45,
    tone: { ...STOCK.tone, face: '#f1ece0', ink: '#1c1a1a', dim: '#77706a', ok: '#1f7030', blue: '#1b559c', warm: '#a84e0c', needle: 0xc8141e, unlit: '#3a3432', unlitInk: '#8c837c' },
    gloves: { leather: 0xe4ddd0, trim: 0xb01e28, cloth: 0xa8101c },
    dress(kit, { accent }) {
      // Two smooth fairings, a stripe between them that runs away down the nose, and a chrome line round the edge.
      for (const s of BOTH) onCowl(kit, s * 0.2, 0.3, () => kit.put([0, -0.004, 0], new THREE.SphereGeometry(1, 24, 12).scale(0.13, 0.034, 0.2), 0x1a1c20, true));
      const strip = [];
      for (let i = 0; i <= 6; i++) for (const s of BOTH) { cowlPoint(s * 0.045, 0.1 + i * 0.15, _p); strip.push(_p.x, _p.y + 0.003, _p.z); }
      const stripe = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(strip, 3));
      stripe.setIndex([0, 1, 2, 3, 4, 5].flatMap((i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]));
      stripe.computeVertexNormals();
      kit.add(stripe, accent, true);
      const edge = [];
      alongEdge(21, 0.98, 0.02, (x, y, z) => edge.push([x, y + 0.012, z]));
      tube(kit, edge, 0.004, CHROME, false, 6);
      for (const s of BOTH) for (let i = 0; i < 3; i++) kit.put([s * (0.74 + i * 0.045), -0.42, PANEL_Z + 0.012], facing(0.014, 0.02, 14), i === 1 ? 0xc8141e : CHROME, i === 1);
    },
    frame(kit) {
      // As little as will hold the glass.
      for (const s of BOTH) tube(kit, [[s * 1.22, -0.6, FRAME_Z], [s * 1.12, 0.1, FRAME_Z], [s * 0.9, 0.58, FRAME_Z], [s * 0.6, 0.72, FRAME_Z]], 0.011, CHROME, false, 8);
    },
  },

  deepcut: {
    panel: ['plate', '#3c3a34', 'rgba(224, 168, 30, 0.5)'], bezel: 0x23211d, padding: 0x111010, case: '#c08a1c',
    tone: { ...STOCK.tone, face: '#0e0e0d', ink: '#ffc63a', dim: '#a88a4a', needle: 0xff9a20, unlit: '#201d17', unlitInk: '#6e6048' },
    gloves: { leather: 0xb88a3a, trim: 0x2a2824, cloth: 0xd2641e },
    dress(kit) {
      // Warning stripes along the edge, big switches, somebody's hard hat and a flask.
      alongEdge(30, 0.7, 0.05, (x, y, z, i) => kit.put([x, y + 0.004, z], rounded(0.05, 0.004, 0.07).rotateZ(-x * 0.5), i % 2 ? BLACK : YELLOW, true));
      onCowl(kit, -0.38, 0.32, () => {
        kit.put([0, 0, 0], new THREE.SphereGeometry(0.085, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.85, 1.15), 0xe8e4d8, true);
        kit.put([0, 0.004, 0.02], new THREE.CylinderGeometry(0.1, 0.105, 0.008, 22).scale(1, 1, 1.2), 0xe8e4d8, true);
        kit.put([0, 0.07, 0], rounded(0.02, 0.02, 0.17), 0xe8e4d8, true);
      }, { turn: 0.5 });
      onCowl(kit, 0.36, 0.22, () => {
        kit.put([0, 0.06, 0], new THREE.CylinderGeometry(0.03, 0.03, 0.12, 16), 0x2f6a5a, true);
        kit.put([0, 0.135, 0], new THREE.CylinderGeometry(0.026, 0.031, 0.036, 16), STEEL);
        for (const y of [0.012, 0.11]) kit.put([0, y, 0], new THREE.CylinderGeometry(0.0315, 0.0315, 0.01, 16), STEEL);
      });
      for (const s of BOTH) for (let i = 0; i < 4; i++) kit.put([s * (0.72 + i * 0.05), -0.44, PANEL_Z + 0.012], rounded(0.036, 0.055, 0.018, 0.004).rotateX(i % 2 ? 0.2 : -0.2), [0xc8281e, YELLOW, 0x2f8a3a, 0xe8e4d8][i], true);
    },
    frame(kit, { base }) {
      // A cab: square posts, a header with its lamps, and the wiper parked down one side.
      kit.put([0, 0.68, FRAME_Z], rounded(2.7, 0.1, 0.09, 0.01), base, true);
      for (const s of BOTH) {
        bar(kit, [s * 1.17, -0.75], [s * 1.13, 0.75], 0.11, 0.09, base);
        bar(kit, [s * 1.115, -0.75], [s * 1.075, 0.75], 0.02, 0.05, RUBBER);
        for (let i = 0; i < 6; i++) kit.put([s * 1.13, -0.2 + i * 0.14, FRAME_Z + 0.046], rounded(0.1, 0.03, 0.004).rotateZ(0.6), BLACK, true);
        kit.put([s * 0.72, 0.62, FRAME_Z + 0.03], rounded(0.12, 0.035, 0.05), DARK, true);
        kit.put([s * 0.72, 0.6, FRAME_Z + 0.056], rounded(0.1, 0.018, 0.004), LAMP, 'glow');
      }
      kit.rod([0.86, 0.66, FRAME_Z], [1.02, 0.18, FRAME_Z], 0.007, BLACK, true);
      kit.rod([0.99, 0.46, FRAME_Z], [1.05, -0.1, FRAME_Z], 0.01, RUBBER, true);
    },
  },

  backyard: {
    panel: ['planks', '#7a5630', '#2a1808'], metal: 0, bezel: 0x8a7a68, padding: 0x3a5a8a, case: '#8a3a24',
    tone: { ...PALE, face: '#ddd2b0' },
    gloves: { leather: 0x9a7448, trim: 0xb23a22, cloth: 0x4a6a9a },
    dress(kit) {
      // A hen, a pair of gauges that came off something, tape, and baler twine holding it all down.
      onCowl(kit, 0.36, 0.25, () => placeBits(kit, [['hen', [0, 0, 0], { size: 0.42, turn: 150 }]], { base: 0, accent: 0 }));
      onCowl(kit, -0.36, 0.2, () => {
        kit.put([0, 0.035, 0], new THREE.CylinderGeometry(0.036, 0.03, 0.07, 14), 0xd8d4c4, true);
        kit.put([0, 0.068, 0], new THREE.CylinderGeometry(0.03, 0.03, 0.004, 14), 0x3a1c0c, true);
        kit.put([-0.045, 0.036, 0], hoop(0.02, 0.005, 12), 0xd8d4c4, true);
      });
      for (const x of [-0.6, 0.62]) { const across = x / 1.4; for (let i = 0; i < 7; i++) { cowlPoint(across, i * 0.06, _p); kit.put([_p.x, _p.y + 0.004, _p.z], rounded(0.05, 0.004, 0.056).rotateZ(-across * 0.6), 0xb8bab8, true); } }
      const twine = [];
      alongEdge(25, 0.72, 0.06, (x, y, z, i) => twine.push([x, y + 0.012, z + (i % 2 ? 0.02 : -0.02)]));
      tube(kit, twine, 0.005, 0xc9b26a, true, 5);
      kit.put([0.79, -0.44, PANEL_Z + 0.012], facing(0.035, 0.02), DARK, true);
      kit.put([0.79, -0.44, PANEL_Z + 0.024], facing(0.029, 0.004), CREAM, true);
      kit.rod([0.79, -0.44, PANEL_Z + 0.03], [0.807, -0.422, PANEL_Z + 0.03], 0.003, 0xb01e18, true, 5);
    },
    frame(kit) {
      // Scaffold tube and clamps, no glass to speak of, and dice.
      const rust = 0x9a5228;
      for (const s of BOTH) {
        bar(kit, [s * 1.2, -0.75], [s * 1.06, 0.78], 0.045, 0.045, rust);
        kit.rod([s * 1.12, 0.2, FRAME_Z], [s * 0.7, 0.72, FRAME_Z], 0.018, rust, true);
        kit.put([s * 1.115, 0.21, FRAME_Z + 0.01], rounded(0.075, 0.075, 0.06), STEEL);
      }
      kit.rod([-1.3, 0.62, FRAME_Z], [1.3, 0.64, FRAME_Z], 0.024, rust, true, 10);
      for (const [x, y] of [[-0.78, 0.47], [-0.84, 0.4]]) {
        kit.rod([-0.8, 0.63, FRAME_Z], [x, y + 0.03, FRAME_Z], 0.003, CREAM, true, 4);
        kit.put([x, y, FRAME_Z], rounded(0.055, 0.055, 0.055).rotateY(x * 5).rotateZ(0.2), 0xe05a78, true);
        for (const s of BOTH) kit.put([x + s * 0.012, y + s * 0.012, FRAME_Z + 0.036], facing(0.006, 0.004, 8), CREAM, true);
      }
    },
  },

  lab: {
    panel: ['carbon'], bezel: 0xe8e8e4, padding: 0xe0e0dc, cowl: 0xe6e7e4, case: '#d4d5d0',
    tone: { ...STOCK.tone, face: '#07161a', ink: '#8ff4ff', dim: '#4f98a4', ok: '#8dff9a', needle: 0xffffff, unlit: '#10262b', unlitInk: '#3f737c' },
    gloves: { leather: 0xdedfda, trim: 0xe08a1c, cloth: 0xf0f1ee },
    dress(kit) {
      // Looms of wire over the top, modules with their lights on, test targets, and a glowing edge.
      for (const s of BOTH) {
        for (const [i, c] of [0xd2301e, YELLOW, 0x2f8fd8, 0x46b04a].entries()) {
          const path = [];
          for (let k = 0; k <= 6; k++) { cowlPoint(s * (0.24 + i * 0.012 + k * 0.03 + 0.02 * Math.sin(k * 1.7 + i)), 0.02 + k * 0.13, _p); path.push([_p.x, _p.y + 0.008 + (k % 2) * 0.006, _p.z]); }
          tube(kit, path, 0.0045, c, true, 5);
        }
        onCowl(kit, s * 0.4, 0.26, () => {
          kit.put([0, 0.03, 0], rounded(0.15, 0.06, 0.1, 0.008), CARBON, true);
          for (let i = 0; i < 5; i++) kit.put([(i - 2) * 0.024, 0.036, 0.051], facing(0.005, 0.004, 8), [CYAN, 0x7dff8a, 0xffb040][(i + (s > 0 ? 1 : 0)) % 3], 'glow');
          kit.put([0, 0.062, 0], rounded(0.12, 0.004, 0.07), TITANIUM);
        });
        for (let q = 0; q < 4; q++) kit.add(new THREE.CircleGeometry(0.036, 8, q * Math.PI / 2, Math.PI / 2).translate(s * 0.78, -0.42, PANEL_Z + 0.006), q % 2 ? BLACK : YELLOW, true);
      }
      const edge = [];
      alongEdge(21, 0.98, 0.0, (x, y, z) => edge.push([x, y - 0.026, z + 0.012]));
      tube(kit, edge, 0.0035, CYAN, 'glow', 5);
    },
    frame(kit) {
      // The ribs of a bubble.
      for (const s of BOTH) {
        tube(kit, [[s * 1.3, -0.4, FRAME_Z], [s * 1.06, 0.12, FRAME_Z], [s * 0.86, 0.72, FRAME_Z]], 0.014, TITANIUM, false, 8);
        tube(kit, [[s * 1.04, 0.16, FRAME_Z], [s * 1.2, 0.3, FRAME_Z], [s * 1.35, 0.36, FRAME_Z]], 0.01, TITANIUM, false, 7);
        kit.put([s * 1.045, 0.15, FRAME_Z + 0.004], new THREE.SphereGeometry(0.026, 12, 8), YELLOW, true);
      }
      tube(kit, [[-0.98, 0.5, FRAME_Z], [-0.5, 0.63, FRAME_Z], [0, 0.67, FRAME_Z], [0.5, 0.63, FRAME_Z], [0.98, 0.5, FRAME_Z]], 0.012, TITANIUM, false, 7);
    },
  },

  coach: {
    panel: ['turned'], metal: 0.25, bezel: 0xc9963a, padding: 0x6b3a1e, cowl: 0xc4c8cb, cowlMetal: 0.7, case: '#5a3a22',
    tone: PALE, gloves: { leather: 0x6b3a1e, trim: 0xc9963a, cloth: 0x4a3222 },
    dress(kit, { base }) {
      // Straps over the bonnet, rivets along the seam, a clock, and a bird that points where you are going.
      for (const s of BOTH) {
        for (let i = 0; i < 12; i++) { cowlPoint(s * 0.3, 0.06 + i * 0.075, _p); kit.put([_p.x, _p.y + 0.004, _p.z], rounded(0.045, 0.006, 0.066).rotateZ(-s * 0.1), 0x5a2e18, true); }
        cowlPoint(s * 0.3, 0.16, _p);
        kit.put([_p.x, _p.y + 0.01, _p.z], rounded(0.062, 0.01, 0.045), BRASS);
        for (let i = 0; i < 14; i++) { cowlPoint(s * 0.05, 0.12 + i * 0.062, _p); kit.put([_p.x, _p.y + 0.002, _p.z], rivet(0.006), BRASS); }
        kit.put([s * 0.78, -0.43, PANEL_Z + 0.01], hoop(0.036, 0.007), BRASS);
        kit.put([s * 0.78, -0.43, PANEL_Z + 0.006], facing(0.034, 0.006), CREAM, true);
        kit.rod([s * 0.78, -0.43, PANEL_Z + 0.014], [s * 0.78 + 0.01, -0.405, PANEL_Z + 0.014], 0.002, BLACK, true, 4);
      }
      onCowl(kit, 0.17, 0.22, () => { kit.put([0, 0.03, 0], hoop(0.034, 0.007), BRASS); kit.put([0, 0.03, -0.004], facing(0.033, 0.012), CREAM, true); kit.rod([0, 0.03, 0.004], [0, 0.052, 0.004], 0.0025, BLACK, true, 4); kit.rod([0, 0.03, 0.004], [0.014, 0.024, 0.004], 0.0025, BLACK, true, 4); });
      onCowl(kit, 0, 0.95, () => placeBits(kit, [['mascot', [0, 0, 0], { size: 0.24, turn: 90 }]], { base, accent: base }));
      const stitched = [];
      alongEdge(45, 0.96, 0.0, (x, y, z, i) => { if (i % 2) stitched.push([x, y, z]); });
      for (const [x, y, z] of stitched) kit.put([x, y + 0.005, z + 0.02], rounded(0.02, 0.003, 0.003).rotateZ(-x * 0.6), CREAM, true);
    },
    frame(kit) {
      // Two panes in brass, with the join well above your eye line.
      for (const s of BOTH) {
        tube(kit, [[s * 1.2, -0.6, FRAME_Z], [s * 1.1, 0.3, FRAME_Z], [s * 1.02, 0.5, FRAME_Z], [s * 0.85, 0.58, FRAME_Z], [s * 0.03, 0.62, FRAME_Z]], 0.013, BRASS, false, 8);
        kit.put([s * 1.105, 0.28, FRAME_Z], new THREE.SphereGeometry(0.024, 12, 8), BRASS);
        kit.put([s * 1.135, -0.02, FRAME_Z], hoop(0.02, 0.006, 12), BRASS);
      }
      kit.put([0, 0.66, FRAME_Z], rounded(0.05, 0.12, 0.03), BRASS);
    },
  },

  shipyard: {
    panel: ['veneer', '#7a3a18'], metal: 0.05, bezel: 0xc9963a, padding: 0xe0d6bc, case: '#26425a', tone: PALE,
    gloves: { leather: 0x3a3a42, trim: 0xe0d6bc, cloth: 0x23344e },
    dress(kit) {
      // A brass rail, a voice pipe, a compass in its bowl, a valve on each side of the panel.
      const rail = [];
      alongEdge(21, 0.66, 0.12, (x, y, z) => rail.push([x, y + 0.035, z]));
      tube(kit, rail, 0.007, BRASS, false, 7);
      alongEdge(7, 0.66, 0.12, (x, y, z) => kit.put([x, y + 0.016, z], new THREE.CylinderGeometry(0.006, 0.01, 0.04, 8), BRASS));
      onCowl(kit, -0.36, 0.3, () => {
        kit.put([0, 0.05, 0], new THREE.CylinderGeometry(0.017, 0.02, 0.1, 12), BRASS);
        kit.put([0, 0.115, 0.015], new THREE.CylinderGeometry(0.045, 0.018, 0.05, 16, 1, true).rotateX(0.7), BRASS);
        kit.put([0, 0.11, 0.008], new THREE.CircleGeometry(0.03, 14).rotateX(-0.85), 0x2a1408, true);
      });
      onCowl(kit, 0.36, 0.28, () => {
        kit.put([0, 0.03, 0], new THREE.CylinderGeometry(0.062, 0.05, 0.06, 20), TIMBER, true);
        kit.put([0, 0.062, 0], new THREE.SphereGeometry(0.055, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.75, 1), 0x9fc3c8, 'glass');
        kit.put([0, 0.063, 0], new THREE.CylinderGeometry(0.052, 0.052, 0.004, 18), CREAM, true);
        kit.add(new THREE.ConeGeometry(0.008, 0.07, 4).rotateX(-Math.PI / 2 + 0.2).translate(0, 0.07, 0), 0xb01e18, true);
        kit.put([0, 0.062, 0], new THREE.TorusGeometry(0.058, 0.007, 6, 22).rotateX(Math.PI / 2), BRASS);
      });
      for (const s of BOTH) {
        kit.put([s * 0.79, -0.44, PANEL_Z + 0.03], hoop(0.04, 0.007), 0xb8281e, true);
        for (let i = 0; i < 3; i++) kit.put([s * 0.79, -0.44, PANEL_Z + 0.03], rounded(0.078, 0.008, 0.006).rotateZ(i * Math.PI / 3), 0xb8281e, true);
        kit.put([s * 0.79, -0.44, PANEL_Z + 0.016], facing(0.012, 0.03, 10), BRASS);
        tube(kit, [[s * 0.79, -0.7, PANEL_Z + 0.012], [s * 0.79, -0.5, PANEL_Z + 0.012], [s * 0.79, -0.44, PANEL_Z + 0.012]], 0.012, COPPER, false, 8);
      }
    },
    frame(kit) {
      // A wheelhouse: varnished posts and header, and the bell.
      kit.put([0, 0.68, FRAME_Z], rounded(2.7, 0.1, 0.06, 0.01), TIMBER, true);
      kit.put([0, 0.622, FRAME_Z + 0.006], rounded(2.7, 0.014, 0.06), BRASS);
      for (const s of BOTH) {
        bar(kit, [s * 1.15, -0.75], [s * 1.13, 0.75], 0.1, 0.06, TIMBER);
        bar(kit, [s * 1.094, -0.75], [s * 1.074, 0.64], 0.012, 0.062, BRASS, false);
        bar(kit, [s * 1.09, 0.48], [s * 0.94, 0.64], 0.05, 0.05, TIMBER);
      }
      kit.put([-0.74, 0.585, FRAME_Z], new THREE.CylinderGeometry(0.008, 0.008, 0.07, 8), BRASS);
      kit.put([-0.74, 0.52, FRAME_Z], new THREE.LatheGeometry([[0, 0.045], [0.022, 0.04], [0.03, 0.0], [0.036, -0.03], [0.05, -0.045]].map(([r, y]) => new THREE.Vector2(r, y)), 18), BRASS);
      kit.rod([-0.74, 0.48, FRAME_Z], [-0.745, 0.41, FRAME_Z], 0.004, CREAM, true, 5);
    },
  },

  boneyard: {
    panel: ['plate', '#4f6460', 'rgba(210, 215, 205, 0.5)'], bezel: 0x17191a, padding: 0x15171a, cowl: 0x1c1e20, cowlMetal: 0.05, case: '#4a5c58',
    tone: { ...STOCK.tone, face: '#0c0d0e', ink: '#f2f2ea', dim: '#9a9c94', needle: 0xffffff, unlit: '#1c1f20', unlitInk: '#626866' },
    gloves: { leather: 0x6a6f4a, trim: 0x2a2c24, cloth: 0x5a6040 },
    dress(kit) {
      // Switches wherever there was room for one, and a tag nobody removed before flight.
      for (const s of BOTH) {
        for (const [y, z] of [[-0.41, 0.01], [-0.47, 0.012]]) switches(kit, s * 0.77, y, PANEL_Z + z, 6, 0x23282a);
        onCowl(kit, s * 0.37, 0.18, () => { kit.put([0, 0.025, 0], rounded(0.17, 0.05, 0.08, 0.008), 0x2a2d2f, true); for (let i = 0; i < 4; i++) kit.put([(i - 1.5) * 0.038, 0.028, 0.042], rounded(0.028, 0.022, 0.006), i === (s > 0 ? 1 : 3) ? 0xffb040 : [0x3a1410, 0x3a2c10, 0x12301a][i % 3], i === (s > 0 ? 1 : 3) ? 'glow' : true); }, { turn: -s * 0.15 });
      }
      cowlPoint(-0.22, 0.02, _p);
      kit.put([_p.x, _p.y - 0.006, _p.z + 0.03], rounded(0.034, 0.004, 0.05), 0xd2281e, true);
      kit.at(new THREE.Matrix4().makeTranslation(0, 0, 0), () => { for (let i = 0; i < 4; i++) kit.put([(i - 1.5) * 0.02, -0.262, PANEL_Z + 0.022], rounded(0.012, 0.004, 0.004), YELLOW, true); });
    },
    frame(kit) {
      // A canopy bow, in the green they painted everything, with grab handles, a mirror and a standby compass.
      const green = 0x55695f;
      for (const s of BOTH) {
        tube(kit, [[s * 1.24, -0.75, FRAME_Z], [s * 1.12, 0.05, FRAME_Z], [s * 0.94, 0.45, FRAME_Z], [s * 0.55, 0.66, FRAME_Z], [0, 0.71, FRAME_Z]], 0.036, green, true, 8);
        tube(kit, [[s * 0.87, 0.5, FRAME_Z + 0.02], [s * 0.83, 0.44, FRAME_Z + 0.03], [s * 0.68, 0.53, FRAME_Z + 0.03], [s * 0.69, 0.6, FRAME_Z + 0.02]], 0.01, YELLOW, true, 7);
        for (const [x, y] of [[1.145, -0.08], [1.06, 0.2], [0.94, 0.45], [0.55, 0.66]]) kit.put([s * x, y, FRAME_Z + 0.036], rivet(0.01), STEEL);
      }
      kit.put([0.36, 0.6, FRAME_Z + 0.01], rounded(0.08, 0.07, 0.05, 0.01), 0x17191a, true);
      kit.put([0.36, 0.6, FRAME_Z + 0.036], rounded(0.056, 0.03, 0.004), CREAM, true);
      for (let i = -2; i <= 2; i++) kit.put([0.36 + i * 0.011, 0.6, FRAME_Z + 0.0385], rounded(0.002, i ? 0.012 : 0.026, 0.002), BLACK, true);
      kit.put([-0.36, 0.6, FRAME_Z + 0.01], rounded(0.2, 0.05, 0.02, 0.008), 0x17191a, true);
      kit.put([-0.36, 0.6, FRAME_Z + 0.022], rounded(0.18, 0.036, 0.004), 0xb8c8d0);
    },
  },
};

// The road makers' insides differ in what they are covered with, and that is with the rest of what makes a machine theirs (roadCues.js).
for (const [maker, { inside }] of Object.entries(CUES)) if (inside) TRIMS[maker] = { panel: ['veneer', inside[0]], metal: 0.05, bezel: inside[2], padding: inside[1], tone: PALE, gloves: { leather: 0x3a3028, trim: inside[2], cloth: 0x3a4048 } };

/** Teams that build their own frames (kitbash.js FORMULA) had the inside done by somebody else: whose it is, by cockpit. */
const TEAM_INSIDES = { sidecar: 'vellani', boxkite: 'backyard', lantern: 'coach' };
/** Whose trim a spec's cockpit has: a maker, 'stripped' for a road machine without any, or 'stock'. */
export function trimOf(spec) {
  if (isStripped(spec)) return 'stripped';
  const body = spec.body ?? looksOf(spec)?.body, maker = TEAM_INSIDES[body] ?? makerOfBody(body);
  return Object.hasOwn(TRIMS, maker ?? '') ? maker : 'stock';
}
export const TRIM_NAMES = ['stock', ...Object.keys(TRIMS)];
export const trimStyle = (name) => ({ ...STOCK, ...TRIMS[name] });

/** The kit's materials as they look in here, out of the sun: each lights itself a little, in its own colour. */
const indoors = DRESS_MATERIALS.map((material, i) => {
  if (!(material instanceof THREE.MeshStandardMaterial)) return material;
  const own = material.clone();
  if (i === 0) own.metalness = 0.5;
  own.onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += vColor.rgb * 0.24;'); };
  return own;
});

/** What stands on the dashboard and what is round the window, as two groups. */
export function buildTrim(name, colors) {
  const { dress = undefined, frame = undefined } = TRIMS[name] ?? {};
  return [dress, frame].map((draw) => {
    const kit = new Kit(1, () => 0);
    draw?.(kit, colors);
    const group = kit.build();
    for (const mesh of group.children) if (mesh instanceof THREE.Mesh) mesh.material = indoors[DRESS_MATERIALS.indexOf(mesh.material)];
    return group;
  });
}

const drawn = new Map();
/** The panel's surface as a texture that repeats, or null for bare metal. Kept, as there are only a few. */
export function panelFace(name) {
  const [face, ...colors] = trimStyle(name).panel ?? [];
  if (!face) return null;
  if (!drawn.has(name)) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    let n = 4711;
    FACES[face](canvas.getContext('2d'), () => { n = (n * 16807) % 2147483647; return n / 2147483647; }, ...colors);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(2, 2);                  // the panel's texture runs in its own units, so half a unit each
    map.anisotropy = 4;
    drawn.set(name, map);
  }
  return drawn.get(name);
}
