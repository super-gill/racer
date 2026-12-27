/**
 * Formula frames: purpose-built racers for the top league, one design a maker or team. Low, thin and brittle: everything that
 * isn't engine or wing has been left off. They go in the same tables as the other looks (makerBodies.js,
 * engineDress.js); which frame uses what is in shared/kitbash.js. Looks only.
 *
 *   stiletto   vellani    a needle with a ring for a tail
 *   halberd    garrison   a flat arrowhead, all plates
 *   trapeze    lab        a glass sliver slung between two carbon blades
 *   swallow    coach      a polished streamliner with a forked tail
 *   swordfish  boneyard   a record plane: wings swept forwards, a lance on the nose
 *   skimmer    shipyard   a racing hydroplane with a forked bow
 *   and five more in formulaTeams.js
 */
import * as THREE from 'three';
import { STEEL, BLACK, CHROME, COPPER, BRASS, LAMP, rounded, rivet, ringX, discX, lathe, loft, skin, slab, sweep, tube } from './podKit.js';
import { facets } from './protoBodies.js';
import { CARBON, SMOKED, GLASS, GOLD, FOIL, CYAN, SPRUCE, BOTH, foil, fin, hole, rider, cowl, innerPlane } from './formulaKit.js';
import { TEAM_BODIES, TEAM_FITTINGS, TEAM_INTAKES, TEAM_MOUTHS } from './formulaTeams.js';

const { lerp } = THREE.MathUtils;

export const FORMULA_BODIES = {
  ...TEAM_BODIES,
  stiletto(kit, { base, accent }) {
    // Hardly wider than the pilot's shoulders, and most of it is nose.
    kit.add(loft(sweep([[-2.5, 0.05, 0.05, 2, 0.12], [-1.7, 0.24, 0.2, 2.2, 0.1], [-0.8, 0.36, 0.4, 2.6, 0], [0.0, 0.3, 0.4, 2.8, -0.06], [1.0, 0.2, 0.27, 2.5, -0.13], [2.2, 0.1, 0.14, 2.2, -0.2], [3.1, 0.02, 0.03, 2, -0.24]]), 40), base, true);
    kit.add(loft([[2.35, 0.094, 0.13, 2.2, -0.205], [2.75, 0.06, 0.08, 2.1, -0.222], [3.14, 0.015, 0.02, 2, -0.24]], 24), accent, true);
    // A stripe up the nose, and a fairing behind the head that runs all the way back to the ring.
    kit.add(loft(sweep([[0.45, 0.262, 0.07, 2.4, -0.075], [1.0, 0.207, 0.06, 2.4, -0.125], [2.3, 0.1, 0.045, 2.2, -0.2]]), 16), accent, true);
    kit.add(loft(sweep([[-2.45, 0.05, 0.02, 2, 0.2], [-1.6, 0.26, 0.07, 2.1, 0.3], [-0.9, 0.36, 0.17, 2.2, 0.32], [-0.68, 0.32, 0.18, 2.2, 0.34], [-0.66, 0.01, 0.01, 2, 0.34]]), 26), base, true);
    hole(kit, -0.18, 0.225, 0.29, 1.6);
    kit.put([0.12, 0.2, 0], new THREE.CylinderGeometry(0.3, 0.37, 0.2, 22, 1, true, Math.PI * 0.2, Math.PI * 0.6).scale(1.5, 1, 1), GLASS, 'glass');
    rider(kit, [-0.36, -0.22, 0], { suit: 0xf4f1ea, helmet: accent, visor: 0x2a1408 });
    // The ring: one wing with no ends, on four blades.
    const ring = [], n = 44;
    for (let i = 0; i <= n; i++) {
      const a = i / n * Math.PI * 2, y = 0.42 + 0.62 * Math.cos(a), z = 0.98 * Math.sin(a), lead = -1.72 - 0.42 * Math.cos(a), row = [];
      for (let k = 0; k <= 12; k++) { const t = k / 12 * Math.PI * 2, u = (1 - Math.cos(t)) / 2, h = 1 + Math.sin(t) * 0.05 * (1 - u * 0.7); row.push([lead - u * 0.5, 0.42 + (y - 0.42) * h, z * h]); }
      ring.push(row);
    }
    kit.add(facets(ring, false), base, true);
    const hoop = (dx, k, r, color) => kit.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 40 }, (_, i) => { const a = i / 40 * Math.PI * 2; return new THREE.Vector3(-1.72 - 0.42 * Math.cos(a) + dx, 0.42 + 0.62 * k * Math.cos(a), 0.98 * k * Math.sin(a)); }), true), 80, r, 6, true), color, true);
    hoop(0.0, 1, 0.026, accent); hoop(-0.5, 1, 0.012, CARBON);
    for (const s of BOTH) {
      kit.add(foil([[-1.45, 0.5, 0.1, s * 0.16], [-1.85, 0.38, 0.3, s * 0.94]]), CARBON, true);
      // Little planes on the nose, a mirror on a stalk, a knife edge along the floor.
      kit.add(foil([[2.45, 0.42, -0.2, s * 0.06], [2.15, 0.26, -0.16, s * 0.56]]), base, true);
      kit.put([2.0, -0.13, s * 0.57], rounded(0.36, 0.16, 0.02), accent, true);
      tube(kit, [[0.36, 0.12, s * 0.33], [0.3, 0.24, s * 0.5], [0.3, 0.25, s * 0.54]], 0.012, CARBON);
      kit.put([0.28, 0.26, s * 0.6], rounded(0.05, 0.1, 0.17), CARBON, true);
      kit.add(slab([[0.9, 0], [-1.3, 0], [-1.1, 0.24], [0.2, 0.2]], 0.03).rotateX(s * Math.PI / 2).translate(-0.1, -0.3, s * 0.34), CARBON, true);
    }
    kit.add(fin([[-1.5, 0.75, 0.45, 0], [-2.05, 0.55, 1.02, 0]]), CARBON, true);
  },

  halberd(kit, { base, accent }) {
    const dark = new THREE.Color(base).multiplyScalar(0.5);
    // A flat arrowhead, a hand deep at the edges.
    const row = (x, top, ridge, edge, belly, y = 0) => [[x, y + top, 0], [x, y + top * 0.7, ridge], [x, y, edge], [x, y - belly, edge * 0.55], [x, y - belly, -edge * 0.55], [x, y, -edge], [x, y + top * 0.7, -ridge]];
    const rows = [row(-2.0, 0.08, 0.3, 0.72, 0.06, 0.06), row(-1.7, 0.24, 0.3, 1.12, 0.14, 0.03), row(-0.5, 0.42, 0.27, 0.78, 0.22), row(0.8, 0.26, 0.17, 0.42, 0.18, -0.06), row(2.9, 0.02, 0.01, 0.03, 0.02, -0.2)];
    kit.add(facets(rows), base, true);
    kit.add(facets([rows[0].map(([x, y]) => [x, y, 0]), rows[0]]), BLACK, true);
    for (const s of BOTH) {
      // Three gold panes a side: all the pilot sees out of, lying on their front.
      kit.add(facets([[[-0.5, 0.435, s * 0.012], [-0.52, 0.305, s * 0.275]], [[0.35, 0.33, s * 0.012], [0.3, 0.225, s * 0.215]]], false), GOLD);
      kit.add(facets([[[0.42, 0.32, s * 0.012], [0.37, 0.215, s * 0.21]], [[0.98, 0.21, s * 0.01], [0.9, 0.12, s * 0.16]]], false), GOLD);
      // The blades that give it its name: fins that lean in over the tail till they nearly touch.
      kit.at(new THREE.Matrix4().makeTranslation(-1.55, 0.1, s * 0.98).multiply(new THREE.Matrix4().makeRotationX(-s * 0.62)), () => {
        kit.add(slab([[0.75, -0.04], [-0.35, -0.04], [-0.95, 0.98], [-0.62, 1.0]], 0.035), base, true);
        kit.add(slab([[-0.42, 0.72], [-0.79, 0.72], [-0.96, 0.99], [-0.61, 1.01]], 0.045), accent, true);
      });
      // Edges picked out, slots along the back, thin lights.
      kit.rod([2.85, -0.195, s * 0.035], [0.8, -0.055, s * 0.425], 0.018, accent, true, 4);
      kit.rod([0.8, -0.055, s * 0.425], [-0.5, 0.005, s * 0.785], 0.018, accent, true, 4);
      kit.rod([-2.01, 0.05, s * 0.25], [-2.01, 0.05, s * 0.6], 0.025, 0xff4a20, 'glow', 4);
      for (let i = 0; i < 4; i++) kit.rod([-0.95 - i * 0.18, 0.315 - i * 0.026, s * 0.33], [-1.02 - i * 0.18, 0.19 - i * 0.018, s * 0.62], 0.02, BLACK, true, 4);
      kit.add(slab([[0.45, 0], [-0.2, 0], [-0.42, 0.42], [-0.22, 0.42]], 0.025).rotateX(s * Math.PI / 2).translate(1.95, -0.14, s * 0.12), dark, true);
    }
    kit.rod([-0.5, 0.43, 0], [-1.7, 0.275, 0], 0.022, dark, true, 4);
  },

  trapeze(kit, { base, accent }) {
    // The in as little glass as will go round one.
    kit.add(loft(sweep([[-1.35, 0.04, 0.04, 2, 0.2], [-0.8, 0.3, 0.27, 2.1, 0.2], [0.0, 0.4, 0.35, 2.2, 0.18], [0.8, 0.27, 0.28, 2.1, 0.1], [1.6, 0.09, 0.12, 2, 0.02], [1.9, 0.01, 0.02, 2, 0]]), 34), GLASS, 'glass');
    kit.add(loft(sweep([[-1.4, 0.03, 0.05, 2, 0.12], [-0.8, 0.17, 0.285, 2.4, 0.03], [0.0, 0.2, 0.365, 2.6, -0.04], [0.8, 0.14, 0.29, 2.4, -0.03], [1.65, 0.06, 0.12, 2, -0.03], [1.95, 0.02, 0.03, 2, -0.01]]), 34), base, true);
    kit.put([-0.42, 0.14, 0], rounded(0.09, 0.62, 0.32, 0.04).rotateZ(0.5), CARBON, true);
    kit.put([0.62, 0.17, 0], rounded(0.05, 0.14, 0.36).rotateZ(-0.5), 0x0e4a55, 'glow');
    rider(kit, [-0.18, -0.2, 0], { suit: 0xf0f1ee, helmet: 0xf6f5f0, visor: FOIL });
    kit.add(lathe([[0.1, -0.25], [0.16, -0.1], [0.16, 0.1], [0.06, 0.25]], 20).translate(-1.4, 0.16, 0), CARBON, true);
    kit.put([-1.66, 0.16, 0], new THREE.SphereGeometry(0.1, 14, 10), CYAN, 'glow');
    for (const s of BOTH) {
      const z = s * 0.96;
      // A blade each side, on edge, as long as the frame and as thick as a plank.
      kit.add(loft(sweep([[-2.3, 0.05, 0.015, 2.2, 0.16], [-1.7, 0.2, 0.05, 2.4, 0.08], [-0.4, 0.23, 0.07, 2.6, -0.06], [1.0, 0.16, 0.055, 2.4, -0.16], [2.5, 0.02, 0.012, 2, -0.24]]), 22).translate(0, 0, z), CARBON, true);
      kit.add(loft(sweep([[-1.6, 0.07, 0.056, 2.4, 0.16], [-0.4, 0.07, 0.076, 2.6, 0.03], [0.9, 0.05, 0.06, 2.4, -0.1]]), 18).translate(0, 0, z), base, true);
      kit.rod([-1.5, 0.12, s * 1.03], [0.7, -0.12, s * 1.035], 0.012, CYAN, 'glow', 5);
      kit.add(fin([[-1.6, 0.6, 0.18, z], [-2.05, 0.36, 0.82, s * 0.9]]), base, true);
      kit.add(fin([[-1.93, 0.42, 0.62, s * 0.93, 0.13], [-2.05, 0.36, 0.83, s * 0.9, 0.13]]), accent, true);
      // Hung between them on thin arms, front and back, with wire crossed in the gap.
      kit.add(foil([[0.75, 0.34, 0.0, s * 0.24], [0.95, 0.24, -0.1, z]]), accent, true);
      kit.add(foil([[-0.55, 0.4, 0.08, s * 0.26], [-0.85, 0.28, 0.02, z]]), CARBON, true);
      for (const [a, b] of [[[0.6, 0.05, 0.28], [-0.95, 0.12, 0.94]], [[-0.75, 0.05, 0.26], [0.8, -0.08, 0.94]]]) kit.rod([a[0], a[1], s * a[2]], [b[0], b[1], s * b[2]], 0.011, STEEL, false, 5);
    }
    kit.add(foil([[-1.95, 0.34, 0.8, -0.9], [-1.82, 0.4, 0.86, 0], [-1.95, 0.34, 0.8, 0.9]]), CARBON, true);
  },

  swallow(kit, { base, accent }) {
    const alloy = 0xd3d8db;
    // Beaten out of one sheet, or that is what they tell the customers.
    const shape = [[-2.0, 0.13, 0.52, 2.4, 0.04], [-1.5, 0.26, 0.54, 2.4, 0.04], [-0.6, 0.38, 0.6, 2.5, 0.02], [0.4, 0.36, 0.62, 2.5, -0.02], [1.4, 0.26, 0.5, 2.4, -0.09], [2.2, 0.13, 0.3, 2.2, -0.16], [2.62, 0.02, 0.06, 2, -0.18]];
    kit.add(loft([[-2.0, 0.01, 0.01, 2, 0.04], ...sweep(shape)], 44), alloy);
    // Racing colours: one broad stripe, over the nose and down the back.
    kit.add(loft(sweep(shape.map(([x, h, w, n, y]) => [x, h + 0.012, w * 0.3, n, y])).filter(([x]) => x > 0.55 && x < 2.45), 24), base, true);
    kit.add(loft(sweep(shape.map(([x, h, w, n, y]) => [x, h + 0.012, w * 0.3, n, y])).filter(([x]) => x < -1.0), 24), base, true);
    // The hood: small, smoked, and faired away to nothing.
    kit.add(loft(sweep([[-1.7, 0.02, 0.03, 2, 0.28], [-1.0, 0.2, 0.2, 2.1, 0.34], [-0.45, 0.3, 0.27, 2.1, 0.33], [0.1, 0.24, 0.27, 2.1, 0.3], [0.55, 0.02, 0.1, 2, 0.28]]), 30), SMOKED);
    tube(kit, [[0.5, 0.31, 0], [0.05, 0.555, 0], [-0.45, 0.645, 0], [-1.0, 0.555, 0], [-1.7, 0.32, 0]], 0.018, CHROME, false);
    kit.put([-0.42, 0.33, 0], new THREE.TorusGeometry(0.28, 0.022, 6, 32).rotateX(Math.PI / 2).scale(3.4, 1, 1.02), base, true);
    for (const s of BOTH) {
      // The forked tail.
      kit.add(loft(sweep([[-3.0, 0.02, 0.02, 2, 0.24], [-2.5, 0.08, 0.075, 2.1, 0.12], [-1.9, 0.15, 0.17, 2.2, 0.05], [-1.2, 0.18, 0.18, 2.2, 0.04]]), 24).translate(0, 0, s * 0.42), alloy);
      kit.add(fin([[-2.0, 0.85, 0.12, s * 0.42, 0.05], [-2.55, 0.5, 0.62, s * 0.5, 0.05]]), base, true);
      kit.add(fin([[-2.42, 0.56, 0.5, s * 0.485, 0.075], [-2.56, 0.49, 0.63, s * 0.502, 0.075]]), accent, true);
      // Short swept wings, rivets, a lamp behind glass, stub pipes laid flat.
      kit.add(foil([[0.75, 1.1, -0.06, s * 0.55, 0.06], [0.05, 0.6, -0.1, s * 1.12, 0.06]]), alloy);
      kit.put([-0.2, -0.1, s * 1.13], loft(sweep([[-0.45, 0.01, 0.01], [-0.1, 0.05, 0.04], [0.25, 0.05, 0.04], [0.45, 0.01, 0.01]]), 14), base, true);
      for (let i = 0; i < 17; i++) { const x = 1.5 - i * 0.16; kit.put([x, 0.06, s * (0.612 - Math.max(0, x - 0.6) * 0.13 - Math.max(0, -0.7 - x) * 0.065)], rivet(0.016), STEEL); }
      kit.put([2.02, -0.09, s * 0.24], new THREE.SphereGeometry(0.09, 14, 10).scale(1.7, 0.8, 0.8), LAMP, 'glow');
      for (let i = 0; i < 4; i++) tube(kit, [[0.95 - i * 0.17, 0.14, s * 0.54], [0.86 - i * 0.17, 0.2, s * 0.6], [0.68 - i * 0.17, 0.21, s * 0.64]], 0.034, 0x6a4a34, false);
    }
    kit.put([2.45, -0.17, 0], new THREE.SphereGeometry(0.12, 16, 10).scale(1.0, 0.5, 1.5), BLACK, true);
  },

  swordfish(kit, { base, accent }) {
    // A cigar with a pilot in the front of it and a lance on that.
    kit.add(loft(sweep([[-2.3, 0.2, 0.2, 2, 0.12], [-1.4, 0.36, 0.35, 2, 0.08], [-0.4, 0.42, 0.4, 2, 0.02], [0.6, 0.34, 0.35, 2, -0.03], [1.5, 0.19, 0.2, 2, -0.09], [2.2, 0.05, 0.05, 2, -0.13]]), 36), base, true);
    kit.add(lathe([[0.21, -0.16], [0.24, -0.05], [0.17, 0.05]], 24).translate(-2.34, 0.12, 0), STEEL);
    kit.put([-2.4, 0.12, 0], discX(0.17, 20), 0xff7a2a, 'glow');
    kit.rod([2.1, -0.125, 0], [3.35, -0.19, 0], 0.028, accent, true, 8);
    kit.rod([3.3, -0.187, 0], [3.6, -0.2, 0], 0.012, STEEL, false, 6);
    kit.add(loft(sweep([[1.28, 0.236, 0.245, 2, -0.075], [1.7, 0.158, 0.165, 2, -0.1], [2.2, 0.056, 0.056, 2, -0.13]]), 26), BLACK, true);
    // Bubble, spine.
    kit.add(loft(sweep([[-0.75, 0.02, 0.03, 2, 0.32], [-0.35, 0.28, 0.24, 2, 0.32], [0.15, 0.33, 0.27, 2, 0.26], [0.65, 0.2, 0.22, 2, 0.2], [1.0, 0.02, 0.05, 2, 0.17]]), 30), GLASS, 'glass');
    rider(kit, [-0.02, -0.2, 0], { suit: 0x4a5236, helmet: accent, visor: 0x14100c });
    kit.add(loft(sweep([[-2.2, 0.08, 0.05, 2, 0.24], [-1.3, 0.18, 0.12, 2, 0.34], [-0.55, 0.24, 0.2, 2, 0.34], [-0.45, 0.02, 0.02, 2, 0.34]]), 22), base, true);
    kit.add(fin([[-1.35, 1.0, 0.35, 0, 0.05], [-1.95, 0.55, 1.14, 0, 0.05]]), base, true);
    kit.add(fin([[-1.76, 0.69, 0.88, 0, 0.065], [-1.96, 0.54, 1.15, 0, 0.065]]), accent, true);
    for (const s of BOTH) {
      // Wings swept forwards, with square tips; a tailplane right on top of the fin.
      kit.add(foil([[-0.75, 0.95, 0.0, s * 0.33, 0.05], [0.1, 0.5, 0.1, s * 1.42, 0.05]]), base, true);
      kit.add(foil([[-0.14, 0.62, 0.071, s * 1.1, 0.075], [0.11, 0.5, 0.101, s * 1.43, 0.075]]), accent, true);
      kit.add(lathe([[0, -0.5], [0.05, -0.3], [0.055, 0.1], [0, 0.55]], 14).translate(-0.05, 0.1, s * 1.45), BLACK, true);
      kit.add(foil([[-1.92, 0.52, 1.14, 0], [-2.2, 0.3, 1.16, s * 0.62]]), base, true);
      // Mouths behind the bubble, and a roundel of bare metal where the panels come off.
      kit.put([-0.62, 0.13, s * 0.4], new THREE.SphereGeometry(0.2, 16, 10).scale(2.2, 0.85, 0.6), base, true);
      kit.put([-0.3, 0.13, s * 0.425], new THREE.SphereGeometry(0.115, 14, 10).scale(1.0, 1.0, 0.7), BLACK, true);
      for (const x of [-1.05, 0.62]) kit.put([x, 0.0, s * 0.385], rounded(0.05, 0.3, 0.02), STEEL);
    }
  },

  skimmer(kit, { base, accent }) {
    // Two hulls in front, one pilot in between, and nothing under the pilot but air.
    kit.add(loft(sweep([[-2.2, 0.13, 0.34, 4, 0.02], [-1.3, 0.2, 0.42, 3.6, 0], [-0.4, 0.22, 0.42, 3.4, -0.04], [0.5, 0.17, 0.34, 3, -0.08], [1.15, 0.04, 0.2, 2.6, -0.12]]), 36), base, true);
    kit.add(loft([[-2.22, 0.01, 0.01, 2, 0.02], [-2.2, 0.13, 0.34, 4, 0.02]], 30), CARBON, true);
    for (const s of BOTH) {
      const z = s * 0.82;
      kit.add(loft(sweep([[-1.0, 0.03, 0.03, 2.6, 0.02], [-0.4, 0.14, 0.13, 3, -0.04], [0.6, 0.19, 0.19, 3, -0.1], [1.7, 0.14, 0.14, 2.6, -0.14], [2.6, 0.03, 0.03, 2, -0.12]]), 26).translate(0, 0, z), base, true);
      kit.add(loft(sweep([[1.62, 0.154, 0.154, 2.6, -0.138], [2.1, 0.1, 0.1, 2.4, -0.135], [2.62, 0.03, 0.03, 2, -0.12]]), 22).translate(0, 0, z), accent, true);
      // A varnished deck from the middle out to each hull.
      kit.add(foil([[1.05, 1.95, 0.02, s * 0.24, 0.028], [1.3, 2.0, 0.0, s * 0.76, 0.028]]), SPRUCE, true);
      for (const k of [0.34, 0.45, 0.56]) kit.rod([1.05 + k * 0.2, 0.05, s * k], [-0.75, 0.055, s * k], 0.008, 0x5a3018, true, 4);
      kit.rod([0.95, 0.06, s * 0.3], [-1.9, 0.14, s * 0.4], 0.016, CHROME, false, 6);
      // The tail: two tall fins and a plane across the top, high out of everybody's spray.
      kit.add(fin([[-1.45, 0.8, 0.1, s * 0.38, 0.05], [-1.95, 0.46, 0.98, s * 0.46, 0.05]]), base, true);
      kit.add(fin([[-1.8, 0.54, 0.7, s * 0.435, 0.065], [-1.96, 0.45, 0.99, s * 0.462, 0.065]]), accent, true);
      kit.put([-2.1, 1.0, s * 0.98], rounded(0.62, 0.22, 0.025), accent, true);
      kit.add(slab([[0.2, 0], [-0.2, 0], [-0.3, -0.24], [-0.1, -0.24]], 0.025).translate(0.3, -0.24, z), STEEL);
    }
    kit.add(foil([[-1.86, 0.5, 1.0, -0.98], [-1.8, 0.56, 1.02, 0], [-1.86, 0.5, 1.0, 0.98]]), base, true);
    // A canopy like a drop of water, with the pilot sat well up in it.
    kit.add(loft(sweep([[-1.25, 0.02, 0.03, 2, 0.16], [-0.75, 0.32, 0.25, 2, 0.2], [-0.2, 0.42, 0.31, 2, 0.16], [0.35, 0.27, 0.26, 2, 0.1], [0.85, 0.02, 0.06, 2, 0.04]]), 30), GLASS, 'glass');
    kit.put([-0.2, 0.14, 0], new THREE.TorusGeometry(0.31, 0.022, 6, 32).rotateX(Math.PI / 2).scale(3.0, 1, 1.0), CHROME);
    rider(kit, [-0.4, -0.2, 0], { suit: accent, helmet: base, visor: 0x14100c });
    tube(kit, [[-1.0, 0.26, 0.2], [-1.45, 0.34, 0.2], [-1.9, 0.3, 0.2]], 0.05, COPPER, false); tube(kit, [[-1.0, 0.26, -0.2], [-1.45, 0.34, -0.2], [-1.9, 0.3, -0.2]], 0.05, COPPER, false);
  },
};

const RACE = 'italic 900 140px "Arial Black", Arial, sans-serif', STENCIL = '700 190px "Courier New", monospace', SERIF = '900 140px Georgia, serif';
/** As FITTINGS in makerBodies.js. tow: every one is held by both sides of its nose. */
export const FORMULA_FITTINGS = {
  ...TEAM_FITTINGS,
  stiletto: { long: 5.2, half: 0.95, tow: [1.0, -0.13, 0.27], number: [1.32, 0.065, 0, 0.3, 0, 0, { ink: '#152238', paper: '#f4f1ea', font: RACE }, -1.57],
    ads: [[-0.55, -0.02, 0.41, 0.3, 0], [-1.35, 0.1, 0.3, 0.24, -0.2]], badge: null },
  halberd: { long: 5.0, half: 1.1, tow: [0.8, -0.06, 0.42], number: [-1.15, 0.27, 0.5, 0.34, 0, 0, { ink: '#ff5a2a', paper: null, font: STENCIL }, -1.2],
    ads: [[-0.2, 0.17, 0.56, 0.26, 0.25, -1.0]], badge: null },
  trapeze: { long: 4.6, half: 1.05, tow: [1.3, -0.16, 0.96], number: [-1.98, 0.42, 0.965, 0.26, 0, 0, { ink: '#15130f', paper: null, font: STENCIL }],
    ads: [[-0.4, 0.03, 1.045, 0.2, 0]], badge: null },
  swallow: { long: 5.4, half: 1.0, tow: [1.5, -0.08, 0.47], number: [0.15, 0.06, 0.63, 0.4, 0, 0, { ink: '#1f4a36', paper: '#f4efe0', font: SERIF }, -0.12],
    ads: [[-0.7, 0.04, 0.61, 0.32, 0, -0.1]], badge: null },
  swordfish: { long: 5.0, half: 1.2, tow: [1.1, -0.06, 0.27], number: [-1.62, 0.6, 0.045, 0.32, 0, 0, { ink: '#1a1814', paper: null, font: STENCIL }],
    ads: [[-1.35, 0.1, 0.365, 0.28, -0.1]], badge: null },
  skimmer: { long: 4.8, half: 1.0, tow: [2.0, -0.13, 0.82], number: [0.55, 0.0, 1.015, 0.3, 0, 0, { ink: '#f0e6cc', paper: null, font: SERIF }, -0.25],
    ads: [[-1.3, 0.02, 0.43, 0.28, 0]], badge: null },
};

const COWLS = {
  ...TEAM_INTAKES,
  // A wide thin mouth, like something that feeds along the sea bed.
  stiletto(kit, { front, R, I, room, colors }) {
    const back = Math.min(room, front - 1.3), x1 = front + 1.25, h = I * 0.56, w = I * 1.22;
    kit.add(cowl(R, back, [[lerp(back, x1, 0.45), R * 0.95, R * 1.18, 2.2, -0.02], [lerp(back, x1, 0.8), h * 1.05, w, 2.5, -0.06], [x1 - 0.1, h * 0.84, w * 0.98, 2.7, -0.08]]), colors.base, true);
    kit.add(loft(sweep([[x1 - 0.12, h * 0.85, w * 0.985, 2.7, -0.08], [x1, h * 0.78, w * 0.94, 2.7, -0.08], [x1 - 0.06, h * 0.68, w * 0.88, 2.7, -0.08], [x1 - 0.6, h * 0.6, w * 0.8, 2.7, -0.08]]), 44), CHROME);
    kit.add(loft([[x1 - 0.45, h * 0.66, w * 0.86, 2.7, -0.08], [x1 - 0.45, 0.01, 0.01, 2, -0.08]], 40), BLACK, true);
    for (const z of [-0.4, 0, 0.4]) kit.put([x1 - 0.22, -0.08, z * w], rounded(0.34, h * 1.35, 0.022), CARBON, true);
    kit.add(loft(sweep([[lerp(back, x1, 0.3), R * 1.012, 0.09, 2.2, -0.01], [lerp(back, x1, 0.6), R * 0.86, 0.1, 2.3, -0.03], [x1 - 0.16, h * 0.87, 0.11, 2.6, -0.075]]), 18), colors.accent, true);
    innerPlane(kit, x1 - 0.35, -0.1, w * 0.85, w * 0.95 + 0.62, colors);
  },
  // An axe blade, stood on edge, with the air going in either side.
  halberd(kit, { front, R, I, room, colors }) {
    const back = Math.min(room, front - 1.2), x1 = front + 1.15, w = I * 0.94;
    const ring = (x, k, rake = 0) => [[1.12, 0], [0.45, 0.82], [-0.45, 0.82], [-1.12, 0], [-0.45, -0.82], [0.45, -0.82]].map(([y, z]) => [x - rake * Math.abs(z) , y * w * k, z * w * k]);
    const body = Array.from({ length: 6 }, (_, i) => { const a = i / 6 * Math.PI * 2; return [back - 0.5, R * 1.05 * Math.cos(a), R * 1.05 * Math.sin(a)]; });
    kit.add(facets([body, ring(lerp(back, x1, 0.45), 1), ring(x1 - 0.55, 0.92, 0.75), ring(x1 - 0.56, 0.82, 0.75), ring(x1 - 1.0, 0.7, 0.7)]), colors.base, true);
    kit.add(facets([ring(x1 - 0.98, 0.72, 0.7).map(([x]) => [x, 0, 0]), ring(x1 - 0.98, 0.72, 0.7)]), BLACK, true);
    // The blade.
    kit.add(facets([[[x1 - 1.0, w * 1.16, 0], [x1 - 1.0, 0, 0.1], [x1 - 1.0, -w * 1.16, 0], [x1 - 1.0, 0, -0.1]], [[x1 - 0.35, w * 1.12, 0], [x1 - 0.2, 0, 0.09], [x1 - 0.35, -w * 1.12, 0], [x1 - 0.2, 0, -0.09]], [[x1 + 0.12, w * 0.98, 0], [x1 + 0.55, 0, 0.012], [x1 + 0.12, -w * 0.98, 0], [x1 + 0.55, 0, -0.012]]]), colors.dark, true);
    for (const s of BOTH) kit.rod([x1 + 0.12, s * w * 0.98, 0], [x1 + 0.56, 0, 0], 0.02, colors.accent, true, 4);
    for (const s of BOTH) kit.rod([lerp(back, x1, 0.45), w * 0.46, s * w * 0.83], [x1 - 1.15, w * 0.43, s * w * 0.76], 0.02, colors.accent, true, 4);
  },
  // Nothing round it but glass and three hoops: you can see it burning.
  trapeze(kit, { front, R, I, room, colors }) {
    const back = Math.min(room, front - 1.4), r = I * 1.04, x1 = front + 0.9;
    kit.add(lathe([[R * 0.98, back - 0.4], [r * 0.99, back], [r * 0.99, back + 0.25]], 36), colors.base, true);
    kit.add(lathe([[r * 0.96, back + 0.2], [r * 0.98, lerp(back, x1, 0.5)], [r * 0.94, x1 - 0.1]], 40), GLASS, 'glass');
    // The compressor, in plain sight.
    for (let j = 0; j < 6; j++) {
      const x = lerp(back + 0.35, x1 - 0.55, j / 5), q = r * lerp(0.86, 0.78, j / 5);
      for (let i = 0; i < 16; i++) kit.add(rounded(0.1, q * 0.5, 0.02).rotateY(0.6).translate(x, q * 0.68, 0).rotateX((i + j * 0.5) / 16 * Math.PI * 2), j % 2 ? COPPER : STEEL);
    }
    kit.add(lathe([[r * 0.42, back + 0.15], [r * 0.36, x1 - 0.5], [r * 0.2, x1 - 0.05], [0, x1 + 0.35]], 26), colors.base, true);
    for (const x of [0.3, 0.62, 0.9]) kit.put([lerp(back + 0.2, x1 - 0.6, x), 0, 0], ringX(r * 0.42, 0.03, 28, 6), CYAN, 'glow');
    for (const k of [0.02, 0.5, 1]) { const x = lerp(back + 0.2, x1 - 0.08, k); kit.add(lathe([[r * 0.93, x - 0.07], [r * 1.05, x - 0.05], [r * 1.05, x + 0.05], [r * 0.93, x + 0.07]], 40), CARBON, true); }
    kit.add(lathe([[r * 1.03, x1 - 0.06], [r * 1.0, x1 + 0.04], [r * 0.92, x1 + 0.05], [r * 0.86, x1 - 0.1]], 40), colors.accent, true);
    for (let i = 0; i < 4; i++) kit.add(rounded(x1 - back - 0.3, 0.05, 0.035).translate((back + x1) / 2 + 0.05, r * 1.02, 0).rotateX((i + 0.5) / 4 * Math.PI * 2), CARBON, true);
  },
  // Round, small-mouthed and polished: the shape a drop takes when nobody is looking.
  swallow(kit, { front, R, I, room, colors }) {
    const back = Math.min(room, front - 1.3), fat = I * 1.12, x1 = front + 1.0, alloy = 0xd3d8db;
    const body = sweep([[back - 0.6, R * 1.0, R * 1.0], [back - 0.05, R * 1.05, R * 1.05], [lerp(back, x1, 0.4), fat, fat], [lerp(back, x1, 0.75), fat * 0.93, fat * 0.93], [x1 - 0.06, fat * 0.64, fat * 0.64]]);
    kit.add(loft(body, 44), alloy);
    const r = (x) => { const i = Math.max(1, body.findIndex(([at]) => at >= x)), [a, ra] = body[i - 1], [b, rb] = body[i]; return lerp(ra, rb, Math.min(1, Math.max(0, (x - a) / (b - a)))); };
    kit.add(skin(r, x1 - 0.62, x1 - 0.2, -180, 180, 0.012, 6, 40), colors.base, true);
    kit.add(skin(r, x1 - 0.72, x1 - 0.67, -180, 180, 0.012, 1, 40), colors.accent, true);
    kit.add(lathe([[fat * 0.645, x1 - 0.08], [fat * 0.6, x1], [fat * 0.53, x1 - 0.04], [fat * 0.5, x1 - 0.5]], 40), CHROME);
    kit.put([x1 - 0.4, 0, 0], discX(fat * 0.54, 30), BLACK, true);
    kit.add(lathe([[fat * 0.24, x1 - 0.42], [fat * 0.2, x1 - 0.1], [0, x1 + 0.16]], 22), CHROME);
    for (const k of [0.2, 0.5]) for (let i = 0; i < 30; i++) { const x = lerp(back, x1, k); kit.add(rivet(0.016).translate(x, r(x) + 0.004, 0).rotateX(i / 30 * Math.PI * 2), STEEL); }
    kit.add(fin([[lerp(back, x1, 0.62), 0.9, fat * 0.92, 0, 0.05], [lerp(back, x1, 0.3), 0.4, fat * 0.92 + 0.34, 0, 0.05]]), colors.base, true);
  },
  // A solid nose. The air goes in at the shoulders, past a pair of half cones.
  swordfish(kit, { front, R, I, room, colors }) {
    const back = Math.min(room, front - 1.1), x1 = front + 1.75;
    kit.add(cowl(R, back, [[lerp(back, x1, 0.35), R * 0.9, R * 0.9], [lerp(back, x1, 0.7), R * 0.56, R * 0.56], [x1, 0.02, 0.02]]), colors.base, true);
    kit.add(lathe([[R * 0.45, lerp(back, x1, 0.8)], [R * 0.25, lerp(back, x1, 0.91)], [0.01, x1 + 0.02]], 26), BLACK, true);
    for (const s of BOTH) {
      const z = s * R * 0.72, lip = lerp(back, x1, 0.52);
      const ear = [[back - 0.5, 0.14, 0.1, 2, 0], [back + 0.1, R * 0.62, R * 0.48, 2.3, 0], [lip, R * 0.66, R * 0.52, 2.5, 0]];
      kit.add(loft(sweep(ear), 30).translate(0, 0, z), colors.base, true);
      kit.add(loft([[lip - 0.02, R * 0.67, R * 0.53, 2.5], [lip + 0.05, R * 0.64, R * 0.5, 2.5], [lip - 0.02, R * 0.58, R * 0.45, 2.5], [lip - 0.4, R * 0.5, R * 0.4, 2.5]], 30).translate(0, 0, z), STEEL);
      kit.add(loft([[lip - 0.25, R * 0.56, R * 0.44, 2.5], [lip - 0.25, 0.01, 0.01, 2]], 26).translate(0, 0, z), BLACK, true);
      kit.put([lip + 0.12, 0, s * R * 0.72], new THREE.ConeGeometry(R * 0.32, 0.85, 20).rotateZ(-Math.PI / 2), STEEL);
      kit.add(loft([[lip - 0.42, R * 0.672, R * 0.532, 2.5], [lip - 0.24, R * 0.672, R * 0.532, 2.5]], 30).translate(0, 0, z), colors.accent, true);
    }
    // Swept forwards, like the wings.
    innerPlane(kit, lerp(back, x1, 0.3), 0.02, R * 1.15, R * 1.2 + 0.55, colors, -0.3, 0.5);
  },
  // A bow on top and the mouth slung underneath it, out of the spray.
  skimmer(kit, { front, R, I, room, colors }) {
    const back = Math.min(room, front - 1.2), x1 = front + 1.35, w = I * 1.0;
    kit.add(cowl(R, back, [[lerp(back, x1, 0.45), R * 0.82, R * 1.02, 2.4, R * 0.24], [lerp(back, x1, 0.78), R * 0.42, R * 0.72, 2.5, R * 0.42], [x1 + 0.25, 0.02, 0.05, 2, R * 0.42]]), colors.base, true);
    // Varnished deck along the top, with a chrome line round it.
    const deck = (k, up) => loft(sweep([[back + 0.2, R * 1.04 * k + up, R * 0.5, 2.3, 0], [lerp(back, x1, 0.45), R * 0.82 + up, R * 0.56, 2.4, R * 0.24], [lerp(back, x1, 0.78), R * 0.42 + up, R * 0.44, 2.5, R * 0.42], [x1 + 0.05, 0.075 + up, 0.09, 2, R * 0.42]]), 30);
    kit.add(deck(1, 0.014), SPRUCE, true);
    const lip = front + 0.45, y = -R * 0.42, h = I * 0.52;
    kit.add(loft(sweep([[back - 0.3, R * 0.4, R * 0.5, 2.4, -R * 0.4], [back + 0.4, h * 0.95, w * 0.92, 3, y], [lip - 0.1, h, w, 3.2, y]]), 36), colors.base, true);
    kit.add(loft([[lip - 0.12, h * 1.01, w * 1.01, 3.2, y], [lip, h * 0.96, w * 0.97, 3.2, y], [lip - 0.05, h * 0.84, w * 0.88, 3.2, y], [lip - 0.5, h * 0.76, w * 0.8, 3.2, y]], 36), BRASS);
    kit.add(loft([[lip - 0.35, h * 0.86, w * 0.88, 3.2, y], [lip - 0.35, 0.01, 0.01, 2, y]], 30), BLACK, true);
    for (const z of [-0.33, 0.33]) kit.put([lip - 0.15, y, z * w], rounded(0.3, h * 1.7, 0.022), CHROME);
    kit.add(loft([[back + 0.42, h * 0.965, w * 0.935, 3, y], [back + 0.56, h * 0.97, w * 0.945, 3, y]], 36), colors.accent, true);
  },
};
/** They all run back to the air brakes, over an engine made narrow for them (slim, in kitbash.js), so they go by the size of its body. */
export const FORMULA_INTAKES = Object.fromEntries(Object.entries(COWLS).map(([name, draw]) => [name, (kit, place) => draw(kit, { ...place, I: place.R * 1.08 })]));
/** Where their mouths are, for a debris screen: as MOUTHS in engineDress.js. */
export const FORMULA_MOUTHS = {
  ...TEAM_MOUTHS,
  stiletto: [1.27, 0.5, 1.16, 2.7, -0.12], halberd: [0.55, 0.8, 0.7, 4, 0], trapeze: [0.96, 1, 1, 2, 0], swallow: [1.02, 0.66, 0.66, 2, 0], swordfish: [0.75, 0.6, 1.2, 3, 0], skimmer: [0.48, 0.5, 0.96, 3.2, -0.38],
};

/** The rest of the engine: as little as it can be. A band of gold foil where it is hottest, two thin lines, a carbon belly. */
export const FORMULA_DETAIL = {
  formula(kit, { tail, from, room, colors }) {
    kit.band(tail + 0.14, 0.2, FOIL, { lift: 0.018 });
    kit.band(tail + 0.3, 0.04, CARBON, { painted: true, lift: 0.024 });
    kit.band(room + 0.02, 0.05, CARBON, { painted: true, lift: 0.024 });
    for (const a of [-84, -96]) kit.pipe([[tail + 0.3, a, 0.02], [room + 0.1, a, 0.025]], 0.017, a === -84 ? CHROME : colors.accent, { painted: a !== -84 });
    kit.box(180, lerp(from, room, 0.5), [Math.max(0.6, (room - from) * 0.8), 0.06, 0.34], CARBON);
  },
};
