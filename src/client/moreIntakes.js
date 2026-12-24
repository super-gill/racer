/**
 * Kit: ten more intakes (the rest are in kitEngines.js and engineDress.js, and take the same arguments). Looks only.
 *
 *   gills      vellani    a long smooth cowl with slots cut in its cheeks
 *   bullet     vellani    a ring of a mouth round a big polished nose cone
 *   rings      lab        three hoops hanging in the air in front, each smaller than the last
 *   comb       lab        a square block of tubes, lit from behind
 *   grille     coach      a tall radiator shell with a badge on it
 *   ramp       boneyard   a fighter's intake: square, with a sharp ramp ahead of it
 *   gasmask    garrison   a rubber snout with a filter can each side
 *   churn      backyard   an oil drum with the end cut out and a dustbin lid on a hinge
 *   prop       shipyard   a ship's screw in a ring
 *   hopper     deepcut    a quarry hopper, with the bars it shakes the stones off
 */
import * as THREE from 'three';
import { STEEL, DARK, BLACK, RUBBER, CHROME, BRASS, rounded, bolt, rivet, ringX, discX, drumX, lathe, loft, skin, slab } from './podKit.js';

const { lerp } = THREE.MathUtils;
const RUST = 0x8a4b2a, BARE = 0xa9adad, PRIMER = 0x8f9a5a, WHITE = 0xe6e2d6, CARBON = 0x1d1f22, TITANIUM = 0xa7a49c, CYAN = 0x59f0ff;
const BOTH = [-1, 1];

export const MORE_INTAKES = {
  gills(kit, { front, R, I, room, colors }) {
    const back = Math.min(room, front - 1.3), fat = I * 1.24, x1 = front + 0.55;
    const profile = [[R * 1.0, back - 0.55], [R * 1.07, back - 0.1], [fat * 0.94, lerp(back, x1, 0.45)], [fat, lerp(back, x1, 0.72)], [fat * 0.95, x1 - 0.14], [fat * 0.86, x1]];
    const skinAt = (x) => { const i = Math.max(1, profile.findIndex(([, at]) => at >= x)), [r0, a] = profile[i - 1], [r1, b] = profile[i]; return lerp(r0, r1, (x - a) / (b - a)); };
    kit.add(lathe(profile, 40), colors.base, true);
    kit.add(lathe([[fat * 0.87, x1 - 0.02], [fat * 0.85, x1 + 0.04], [fat * 0.79, x1 + 0.03], [fat * 0.76, x1 - 0.1], [fat * 0.74, x1 - 0.5]], 40), CHROME);
    kit.put([x1 - 0.45, 0, 0], discX(fat * 0.76, 30), BLACK, true);
    kit.add(lathe([[fat * 0.4, x1 - 0.45], [fat * 0.3, x1 - 0.05], [0, x1 + 0.3]], 24), colors.accent, true);
    // Slots, five a side, each with a lip that stands proud, getting shorter as they go back.
    for (const s of BOTH) for (let i = 0; i < 5; i++) {
      const x = lerp(back, x1, 0.8 - i * 0.12), arc = 34 - i * 4;
      kit.add(skin((q) => skinAt(q) + 0.014, x, x + 0.08, s * (90 - arc), s * (90 + arc), 0, 1, 10), BLACK, true);
      kit.add(skin((q) => skinAt(q) + 0.03, x - 0.035, x, s * (92 - arc), s * (88 + arc), 0, 1, 10), CHROME);
    }
    kit.put([lerp(back, x1, 0.45), fat * 0.96, 0], slab([[0.7, -0.08], [-0.7, -0.08], [-0.85, 0.2], [-0.3, 0.13]], 0.05), colors.accent, true);
  },

  bullet(kit, { front, R, I, room, colors }) {
    const back = Math.min(room, front - 1.2), fat = I * 1.3, x1 = front + 0.3;
    kit.add(lathe([[R, back - 0.45], [R * 1.06, back], [fat * 0.96, lerp(back, x1, 0.55)], [fat, x1 - 0.2]], 40), colors.base, true);
    kit.add(lathe([[fat, x1 - 0.21], [fat * 0.97, x1], [fat * 0.9, x1 + 0.03], [fat * 0.86, x1 - 0.08], [fat * 0.86, x1 - 0.5]], 40), CHROME);
    kit.put([x1 - 0.4, 0, 0], discX(fat * 0.88, 30), BLACK, true);
    kit.add(lathe([[fat * 0.6, x1 - 0.42], [fat * 0.64, x1 - 0.1], [fat * 0.6, x1 + 0.25], [fat * 0.42, x1 + 0.75], [fat * 0.18, x1 + 1.08], [0, x1 + 1.16]], 34), 0xc9ced2);
    kit.put([x1 + 0.28, 0, 0], drumX(fat * 0.604, 0.07, 34, true), colors.accent, true);
    for (let i = 0; i < 6; i++) kit.add(rounded(0.4, fat * 0.3, 0.035).translate(x1 - 0.22, fat * 0.74, 0).rotateX(i / 6 * Math.PI * 2 + 0.5), CHROME);
  },

  rings(kit, { front, R, I }) {
    const x0 = front - 0.7, hoops = /** @type {[number, number][]} */ ([[front + 0.05, 1.34], [front + 0.6, 1.16], [front + 1.1, 0.96]]);
    kit.add(lathe([[R * 1.04, x0 - 0.3], [I * 1.1, x0], [I * 1.12, front - 0.05], [I * 1.0, front + 0.05], [I * 0.9, front - 0.05], [I * 0.86, front - 0.4]], 36), WHITE, true);
    kit.put([front - 0.35, 0, 0], discX(I * 0.9, 30), 0x062a33, true);
    kit.put([front - 0.02, 0, 0], ringX(I * 0.95, 0.025, 36, 5), CYAN, 'glow');
    for (const [i, [x, k]] of hoops.entries()) {
      const r = I * k;
      kit.add(lathe([[r, -0.1], [r + 0.08, -0.07], [r + 0.08, 0.07], [r, 0.1], [r - 0.03, 0], [r, -0.1]], 40).translate(x, 0, 0), i === 1 ? CARBON : WHITE, true);
      kit.put([x, 0, 0], ringX(r - 0.035, 0.018, 40, 5), CYAN, 'glow');
      for (let j = 0; j < 10; j++) kit.add(rounded(0.1, 0.045, 0.1).translate(x, r + 0.1, 0).rotateX(j / 10 * Math.PI * 2), j % 5 ? TITANIUM : 0xf0c020, j % 5 === 0);
    }
    for (let j = 0; j < 3; j++) {
      const a = j / 3 * Math.PI * 2 + 0.5, at = (/** @type {[number, number]} */ [x, k]) => [x, I * (k + 0.06) * Math.cos(a), I * (k + 0.06) * Math.sin(a)];
      kit.rod([x0 - 0.05, I * 1.08 * Math.cos(a), I * 1.08 * Math.sin(a)], at(hoops[0]), 0.03, TITANIUM);
      kit.rod(at(hoops[0]), at(hoops[1]), 0.026, TITANIUM);
      kit.rod(at(hoops[1]), at(hoops[2]), 0.022, TITANIUM);
    }
  },

  comb(kit, { front, R, I }) {
    const x0 = front - 0.75, x1 = front + 0.4, w = I * 1.02;
    kit.add(loft([[x0 - 0.4, R * 1.04, R * 1.04, 2], [x0, w, w, 6], [x1 - 0.04, w * 1.04, w * 1.04, 9], [x1, w * 1.0, w * 1.0, 9], [x1 - 0.3, w * 0.9, w * 0.9, 9]], 36), CARBON, true);
    kit.put([x1 - 0.32, 0, 0], rounded(0.02, w * 1.8, w * 1.8), 0x2ab8c8, 'glow');
    // Rows of tubes, every other one shifted by half, as bees would have it.
    const p = w * 0.3;
    for (let row = -3; row <= 3; row++) for (let i = -3; i <= 3; i++) {
      const z = (i + (row & 1 ? 0.5 : 0)) * p, y = row * p * 0.86;
      if (Math.abs(z) > w * 0.86 || Math.abs(y) > w * 0.86) continue;
      kit.put([x1 - 0.08, y, z], new THREE.CylinderGeometry(p * 0.52, p * 0.52, 0.44, 6, 1, true).rotateZ(-Math.PI / 2), TITANIUM);
      kit.put([x1 + 0.14, y, z], ringX(p * 0.5, 0.014, 6, 4), WHITE, true);
    }
    for (const y of BOTH) for (const z of BOTH) {
      kit.rod([x0 + 0.05, y * w * 0.98, z * w * 0.98], [x1 + 0.12, y * w * 1.02, z * w * 1.02], 0.045, TITANIUM);
      kit.put([x1 + 0.13, y * w * 1.02, z * w * 1.02], new THREE.SphereGeometry(0.065, 10, 8), 0xf0c020, true);
    }
    for (const s of BOTH) for (let i = 0; i < 4; i++) kit.put([x0 + 0.24 + i * 0.2, s * w * 1.05, 0], rounded(0.06, 0.1, w * 1.3), TITANIUM);
    kit.put([x0 + 0.5, w * 1.02, w * 0.75], rounded(0.3, 0.14, 0.2), WHITE, true);
  },

  grille(kit, { front, R, I, room, colors }) {
    const back = Math.min(room, front - 1.3), h = I * 1.16, w = I * 1.0, x1 = front + 0.4;
    kit.add(loft([[back - 0.5, R * 1.02, R * 1.02, 2], [back, R * 1.12, R * 1.08, 2.3], [lerp(back, x1, 0.6), h * 0.97, w * 0.97, 3.4, 0.02], [x1 - 0.22, h, w, 4, 0.04], [x1 - 0.22, h * 0.9, w * 0.9, 4, 0.04]], 36), colors.base, true);
    kit.add(loft([[x1 - 0.24, h * 1.04, w * 1.04, 4.4, 0.05], [x1, h * 1.04, w * 1.04, 4.4, 0.05], [x1 + 0.04, h * 0.98, w * 0.98, 4.4, 0.05], [x1, h * 0.86, w * 0.84, 4.4, 0.01], [x1 - 0.12, h * 0.84, w * 0.82, 4.4, 0.01]], 40), CHROME);
    kit.add(loft([[x1 - 0.1, h * 0.86, w * 0.84, 4.4, 0.01], [x1 - 0.1, 0.01, 0.01, 2, 0.01]], 30), BLACK, true);
    for (let i = -6; i <= 6; i++) kit.put([x1 - 0.03, 0.01, i * w * 0.125], rounded(0.05, h * 1.64 * (Math.abs(i) > 5 ? 0.9 : 1), 0.022), CHROME);
    kit.put([x1 + 0.0, 0, 0], rounded(0.05, h * 1.6, 0.06), colors.accent, true);
    kit.put([x1 + 0.03, h * 0.6, 0], drumX(w * 0.17, 0.05, 20), colors.accent, true);
    kit.put([x1 + 0.03, h * 0.6, 0], ringX(w * 0.17, 0.018, 20, 5), BRASS);
    kit.put([x1 - 0.12, h * 1.04 + 0.12, 0], new THREE.CylinderGeometry(0.07, 0.09, 0.14, 12), CHROME);
    for (const s of BOTH) {
      kit.put([lerp(back, x1, 0.62), 0.05, s * w * 0.99], rounded(1.0, 0.035, 0.03), CHROME);
      for (let i = 0; i < 6; i++) kit.put([lerp(back, x1, 0.38 + i * 0.075), h * 0.36, s * w * 0.93], rounded(0.035, h * 0.4, 0.05), colors.dark, true);
    }
  },

  ramp(kit, { front, R, I, room, colors }) {
    const back = Math.min(room, front - 1.3), h = I * 1.12, w = I * 1.12, x1 = front + 0.4;
    // A box with a sharp lip, and the ramp that stands off the inner side.
    kit.add(loft([[back - 0.5, R * 1.02, R * 1.02, 2], [back, R * 1.12, R * 1.12, 2.6], [lerp(back, x1, 0.5), Math.max(h, R * 1.08), Math.max(w, R * 1.08), 6], [x1 - 0.3, h, w, 14], [x1, h, w, 14], [x1, h * 0.92, w * 0.92, 14], [x1 - 0.32, h * 0.88, w * 0.88, 14]], 40), colors.base, true);
    kit.put([x1 - 0.3, 0, 0], rounded(0.04, h * 1.8, w * 1.8), BLACK, true);
    kit.put([x1 - 0.18, 0, 0], loft([[-0.06, h * 1.005, w * 1.005, 14], [0.18, h * 1.008, w * 1.008, 14]], 40), colors.accent, true);
    kit.add(slab([[0.8, 0], [0.05, h * 1.0], [-0.7, h * 1.0], [-0.7, -h * 1.0], [0.05, -h * 1.0]], 0.06).translate(x1, 0, -kit.side * w * 1.06), BARE);
    kit.add(slab([[0.3, 0], [-0.1, h * 0.84], [-0.7, h * 0.84], [-0.7, -h * 0.84], [-0.1, -h * 0.84]], 0.05).rotateY(kit.side * -0.2).translate(x1, 0, -kit.side * w * 0.72), colors.dark, true);
    for (const y of [-0.5, 0, 0.5]) for (let i = 0; i < 5; i++) kit.put([x1 - 0.6 + i * 0.16, y * h, -w * 1.1], rivet(0.024), STEEL);
    // Warning triangle, panels in other colours, bleed louvres, a red cover rolled up and strapped on top.
    kit.put([lerp(back, x1, 0.7), h * 0.35, w * 1.0], rounded(0.5, h * 0.5, 0.03), PRIMER, true);
    kit.put([lerp(back, x1, 0.72), -h * 0.5, w * 1.0], rounded(0.6, h * 0.3, 0.03), WHITE, true);
    for (let i = 0; i < 6; i++) kit.put([lerp(back, x1, 0.52) + i * 0.1, h * 1.0, 0], rounded(0.05, 0.05, w * 1.1).rotateZ(0.5), DARK);
    kit.put([x1 - 0.12, h * 1.06 + 0.06, 0], new THREE.CylinderGeometry(0.09, 0.09, w * 1.6, 12).rotateX(Math.PI / 2), 0xd22818, true);
  },

  gasmask(kit, { front, R, I, colors }) {
    const x0 = front - 0.95, x1 = front + 0.5, r = I * 1.04;
    kit.add(lathe([[R * 1.05, x0 - 0.35], [r, x0], [r * 1.02, front - 0.2], [r * 0.9, front + 0.12], [r * 0.7, front + 0.3]], 30), colors.base, true);
    // Ribbed rubber snout down to a round steel mouth.
    for (let i = 0; i < 5; i++) kit.put([front + 0.14 + i * 0.1, 0, 0], ringX(r * (0.8 - i * 0.025), 0.07, 26, 7), RUBBER, true);
    kit.put([x1 + 0.12, 0, 0], drumX(r * 0.76, 0.2, 26), colors.dark, true);
    kit.put([x1 + 0.225, 0, 0], discX(r * 0.66, 24), BLACK, true);
    for (let i = 0; i < 8; i++) kit.add(rounded(0.03, r * 0.62, 0.05).translate(x1 + 0.23, r * 0.33, 0).rotateX(i / 8 * Math.PI * 2), STEEL);
    kit.put([x1 + 0.24, 0, 0], drumX(r * 0.16, 0.06, 14), STEEL);
    for (const s of BOTH) {
      // The cans, on elbows, and a round eye above each that looks at you.
      kit.at(new THREE.Matrix4().makeTranslation(front + 0.08, -r * 0.22, s * r * 0.92).multiply(new THREE.Matrix4().makeRotationY(-s * 0.7)), () => {
        kit.put([0.12, 0, 0], drumX(r * 0.42, 0.5, 20), 0x5b6048, true);
        for (const x of [-0.06, 0.1, 0.26]) kit.put([x, 0, 0], ringX(r * 0.42, 0.022, 20, 4), DARK, true);
        kit.put([0.38, 0, 0], discX(r * 0.34, 18), 0x24241c, true);
        kit.put([0.39, 0, 0], ringX(r * 0.2, 0.02, 14, 4), STEEL);
      });
      kit.at(new THREE.Matrix4().makeTranslation(front - 0.02, r * 0.62, s * r * 0.46).multiply(new THREE.Matrix4().makeRotationY(-s * 0.45)).multiply(new THREE.Matrix4().makeRotationZ(0.35)), () => {
        kit.put([0, 0, 0], drumX(r * 0.3, 0.3, 20), colors.dark, true);
        kit.put([0.16, 0, 0], ringX(r * 0.27, 0.035, 20, 5), BRASS);
        kit.put([0.155, 0, 0], discX(r * 0.26, 18), 0xc88a28);
      });
    }
    for (const a of [0.7, 2.4, -0.7, -2.4]) kit.add(rounded(1.1, 0.03, 0.12).translate(x0 + 0.2, r * 1.03, 0).rotateX(a), 0x3a3226, true);
  },

  churn(kit, { front, R, I, colors }) {
    const r = I * 1.14, x0 = front - 1.0, x1 = front + 0.45, drum = kit.side > 0 ? 0x3d6f8e : 0xc9862a;
    kit.add(lathe([[R * 1.04, x0 - 0.2], [r * 0.95, x0], [r, x0 + 0.03], [r, x1], [r * 0.95, x1 + 0.02], [r * 0.93, x1 - 0.6]], 32), drum, true);
    kit.put([x1 - 0.55, 0, 0], discX(r * 0.94, 26), BLACK, true);
    for (const k of [0.03, 0.34, 0.66, 0.97]) kit.put([lerp(x0, x1, k), 0, 0], ringX(r, 0.04, 32, 6), k > 0.9 ? BARE : drum, k < 0.9);
    // Chicken wire, tucked in; a dustbin lid held open with a bit of pipe; rust.
    for (let i = -5; i <= 5; i++) for (const s of BOTH) {
      const o = i * r * 0.17, l = Math.sqrt(Math.max(0.01, (r * 0.92) ** 2 - o * o)) * 2;
      kit.put([x1 - 0.08, 0, 0], new THREE.CylinderGeometry(0.01, 0.01, l, 4).translate(0, 0, o).rotateX(s * Math.PI / 4), BARE);
    }
    kit.at(new THREE.Matrix4().makeTranslation(x1, r * 1.0, 0).multiply(new THREE.Matrix4().makeRotationZ(0.95)), () => {
      kit.add(lathe([[0, 0.12], [r * 0.7, 0.07], [r * 0.95, 0], [r * 0.95, -0.08]], 28).translate(0, r * 0.95, 0), BARE);
      for (const k of [0.35, 0.62]) kit.put([0.105 - k * 0.04, r * 0.95, 0], ringX(r * k, 0.018, 24, 4), STEEL);
      kit.put([0.16, r * 0.95, 0], new THREE.TorusGeometry(0.1, 0.022, 5, 12, Math.PI).rotateZ(-Math.PI / 2), DARK);
    });
    for (const s of BOTH) kit.rod([x1 - 0.2, r * 0.92, s * r * 0.4], [x1 + 0.0 - r * 0.72, r * 1.62, s * r * 0.4], 0.03, RUST, true);
    for (const [a, k] of [[60, 0.5], [-110, 0.2], [140, 0.8]]) kit.add(rounded(0.36, 0.02, 0.3).translate(lerp(x0, x1, k), r + 0.005, 0).rotateX(kit.side * a * Math.PI / 180), RUST, true);
    kit.put([x0 + 0.1, 0, 0], ringX(r * 1.02, 0.03, 30, 4), 0xc9b26a, true);
    kit.put([x0 + 0.17, 0, 0], ringX(r * 1.02, 0.03, 30, 4), 0xc9b26a, true);
    kit.put([lerp(x0, x1, 0.5), 0, 0], drumX(r + 0.006, 0.24, 32, true), colors.base, true);
  },

  prop(kit, { front, R, I, colors }) {
    const r = I * 1.3, x0 = front - 0.55, x1 = front + 0.45;
    kit.add(lathe([[R * 1.04, x0 - 0.65], [I * 0.98, x0 - 0.2], [I * 0.9, x0 + 0.1], [0.3, x0 + 0.22], [0, x0 + 0.24]], 28), colors.base, true);
    kit.add(lathe([[r * 0.92, x0], [r * 1.0, x0 + 0.05], [r * 1.04, x1 - 0.15], [r * 1.0, x1], [r * 0.94, x1 - 0.06], [r * 0.9, x0 + 0.4], [r * 0.92, x0]], 40), 0x7a2a1e, true);
    kit.put([x1 - 0.02, 0, 0], ringX(r * 0.99, 0.035, 40, 5), BRASS);
    for (let i = 0; i < 4; i++) {
      kit.add(rounded(0.4, r * 0.35, 0.09).translate(x0 + 0.1, r * 0.76, 0).rotateX(i / 4 * Math.PI * 2 + 0.78), colors.base, true);
      kit.add(slab([[r * 1.16, -0.2], [r * 1.16, 0.2], [r * 0.95, 0.26], [r * 0.95, -0.26]], 0.06).rotateY(Math.PI / 2).rotateX(0).translate(0, 0, 0).applyMatrix4(new THREE.Matrix4().makeRotationZ(Math.PI / 2)).translate(x0 + 0.42, 0, 0).rotateX(i / 4 * Math.PI * 2), 0x4a4a4c, true);
      // The screw: four fat blades in bronze.
      const blade = new THREE.SphereGeometry(1, 16, 10).scale(0.05, r * 0.36, r * 0.27).rotateY(0.75).translate(x0 + 0.5, r * 0.5, 0);
      kit.add(blade.rotateX(i / 4 * Math.PI * 2 + kit.side * 0.4), BRASS);
    }
    kit.add(lathe([[r * 0.2, x0 + 0.2], [r * 0.21, x0 + 0.62], [r * 0.12, x0 + 0.86], [0, x0 + 0.95]], 20), BRASS);
    for (let i = 0; i < 20; i++) kit.add(rivet(0.034).translate(x0 + 0.14, r * 1.015, 0).rotateX(i / 20 * Math.PI * 2), STEEL);
  },

  hopper(kit, { front, R, I, colors }) {
    const x0 = front - 0.9, x1 = front + 0.4, w = I * 1.28, h = I * 1.18, yellow = colors.base;
    kit.add(loft([[x0 - 0.4, R * 1.05, R * 1.05, 2], [x0, I * 0.95, I * 0.98, 5], [x1 - 0.12, h, w, 14, 0.05], [x1, h, w, 14, 0.05], [x1, h * 0.92, w * 0.93, 14, 0.05], [x1 - 0.7, I * 0.8, I * 0.8, 6]], 40), yellow, true);
    kit.put([x1 - 0.5, 0, 0], rounded(0.03, I * 1.7, I * 1.7), BLACK, true);
    // The bars, on springs, and the motor that shakes them.
    for (let i = -4; i <= 4; i++) kit.rod([x1 - 0.02, -h * 0.86, i * w * 0.2], [x1 + 0.14, h * 0.98, i * w * 0.2], 0.04, i % 3 ? STEEL : RUST, i % 3 === 0, 6);
    for (const y of [-0.84, 0.95]) kit.put([x1 + (y > 0 ? 0.14 : -0.01), y * h, 0], rounded(0.1, 0.12, w * 1.86), DARK, true);
    for (const s of BOTH) {
      for (let i = 0; i < 4; i++) kit.put([x1 + 0.1, h * 1.02 + i * 0.055, s * w * 0.72], new THREE.TorusGeometry(0.08, 0.02, 5, 12).rotateX(Math.PI / 2), STEEL);
      for (const k of [0.25, 0.6]) kit.put([lerp(x0, x1, k), 0, s * lerp(I, w, k) * 1.0], rounded(0.09, h * 1.4, 0.07), colors.dark, true);
      for (let i = 0; i < 5; i++) kit.put([x1 - 0.06, -h * 0.7 + i * h * 0.36, s * w * 1.005], bolt(0.05).rotateX(s * kit.side * Math.PI / 2), STEEL);
    }
    kit.put([x1 + 0.02, h * 1.05 + 0.3, 0], rounded(0.3, 0.09, w * 1.7), yellow, true);
    kit.put([x1 - 0.02, h * 1.05 + 0.46, 0], new THREE.CylinderGeometry(0.17, 0.17, 0.5, 16).rotateX(Math.PI / 2), 0x3a6ea5, true);
    for (let i = 0; i < 6; i++) kit.put([x1 + 0.18, h * 1.05 + 0.3, (i - 2.5) * w * 0.28], rounded(0.02, 0.085, w * 0.12).rotateX(0.5), BLACK, true);
  },
};
export const MORE_MOUTHS = { gills: [0.62, 0.95, 0.95, 2, 0], bullet: [0.4, 1.2, 1.2, 2, 0], rings: [0.1, 1.0, 1.0, 2, 0], comb: [0.55, 0.95, 0.95, 9, 0], grille: [0.5, 1.0, 0.9, 4.4, 0], ramp: [0.42, 0.95, 0.95, 14, 0],
  gasmask: [0.75, 0.75, 0.75, 2, 0], churn: [0.5, 1.05, 1.05, 2, 0], prop: [0.5, 1.2, 1.2, 2, 0], hopper: [0.6, 1.1, 1.18, 14, 0.05] };
