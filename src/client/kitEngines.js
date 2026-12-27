/**
 * Kit: more intakes, tanks and surface detail from the workshops, for pods bolted together from whatever was in the
 * yard (kitbash.js). They go in the same tables as the makers' own (engineDress.js), and take the same arguments. Looks only.
 *
 *   intakes   shutters   garrison   an armoured shell with louvres that wind shut
 *             cyclones   deepcut    a crown of dust cones, as over a sawmill
 *             barnfan    backyard   the extractor fan from a cow shed, guard and all
 *             cowls      shipyard   ship's ventilators standing on a riveted collar
 *             turbofan   boneyard   the front of an airliner's engine
 *             choppernose boneyard  a helicopter's intake: two screened barrels side by side
 *             and ten more, one or two a maker, in moreIntakes.js
 *   tanks     cans, bottles, haybarrel, boiler (shipyard), droptank (boneyard)
 *   detail    shipyard, boneyard
 */
import * as THREE from 'three';
import { MORE_INTAKES, MORE_MOUTHS } from './moreIntakes.js';
import { STEEL, DARK, BLACK, RUBBER, CHROME, BRASS, COPPER, rounded, bolt, rivet, ringX, discX, drumX, lathe, loft } from './podKit.js';

const { lerp } = THREE.MathUtils;
const RUST = 0x8a4b2a, BARE = 0xa9adad, PRIMER = 0x8f9a5a, WHITE = 0xe6e2d6;

export const KIT_INTAKES = {
  ...MORE_INTAKES,
  shutters(kit, { front, R, I, colors }) {
    const r = I * 1.28, x0 = front - 1.1, x1 = front + 0.42, eight = (a, b) => [a, b];
    // An eight-sided shell of plate, bolted at the corners.
    const shell = (profile) => { const g = new THREE.LatheGeometry(profile.map(([q, x]) => new THREE.Vector2(...eight(q, x))), 8).rotateY(Math.PI / 8).rotateZ(-Math.PI / 2).toNonIndexed(); g.computeVertexNormals(); return g; };
    kit.add(shell([[R * 1.05, x0 - 0.5], [r, x0], [r, x1], [r * 0.93, x1 + 0.06], [r * 0.84, x1], [r * 0.84, x1 - 0.3]]), colors.base, true);
    kit.put([x1 - 0.28, 0, 0], discX(r * 0.86, 8), BLACK, true);
    for (const x of [x0 + 0.1, x1 - 0.16]) {
      kit.add(shell([[r * 1.0, x - 0.08], [r * 1.05, x - 0.08], [r * 1.05, x + 0.08], [r * 1.0, x + 0.08]]), colors.dark, true);
      for (let i = 0; i < 16; i++) kit.add(bolt(0.03).translate(x, r * 0.99, 0).rotateX((i / 16) * Math.PI * 2), STEEL);
    }
    // The louvres, half open, and the crank that winds them.
    for (let i = -4; i <= 4; i++) {
      const y = i * r * 0.185, w = 2 * Math.sqrt((r * 0.86) ** 2 - y * y);
      kit.put([x1 - 0.05, y, 0], rounded(0.22, 0.03, w).rotateZ(0.7), colors.dark, true);
    }
    kit.put([x1 + 0.02, 0, 0], rounded(0.06, r * 1.68, 0.09), STEEL);
    kit.put([x1 - 0.4, -r * 0.1, r * 0.98], new THREE.CylinderGeometry(0.16, 0.16, 0.2, 12).rotateX(Math.PI / 2), colors.dark, true);
    kit.rod([x1 - 0.4, -r * 0.1, r * 1.12], [x1 - 0.4, r * 0.3, r * 1.12], 0.025, STEEL);
    kit.rod([x1 - 0.4, r * 0.3, r * 1.1], [x1 - 0.4, r * 0.3, r * 1.3], 0.035, RUST, true);
    // A brow of armour over the mouth, and a stowed tow cable.
    kit.put([x1 + 0.16, r * 0.98, 0], rounded(0.52, 0.06, r * 1.1).rotateZ(-0.2), colors.base, true);
    for (const z of [-0.36, 0.36]) kit.rod([x1 - 0.1, r * 0.92, z * r], [x1 + 0.34, r * 0.92, z * r], 0.03, STEEL);
    kit.on(20, x0 + 0.62, new THREE.TorusGeometry(0.24, 0.05, 6, 18).rotateX(Math.PI / 2).translate(0, r - R + 0.1, 0), STEEL);
  },

  cyclones(kit, { front, R, I, colors }) {
    const r = I * 1.12, x0 = front - 0.9, x1 = front + 0.35, yellow = colors.base;
    kit.add(lathe([[R * 1.04, x0 - 0.3], [r, x0], [r, x1 - 0.1], [r * 1.08, x1 - 0.1], [r * 1.08, x1], [r * 0.9, x1], [r * 0.86, x1 - 0.25]], 28), yellow, true);
    kit.put([x1 - 0.2, 0, 0], discX(r * 0.88, 24), BLACK, true);
    for (let i = 0; i < 6; i++) kit.add(rounded(0.05, r * 1.7, 0.05).rotateX((i / 6) * Math.PI).translate(x1 - 0.06, 0, 0), DARK);
    // Three cones over the top: each spins the dust down into a pot, clean air goes up into the box.
    for (const a of [-32, 0, 32]) kit.standing(a, front - 0.35, () => {
      const h = r - R;
      kit.put([0, h + 0.2, 0], new THREE.CylinderGeometry(0.3, 0.09, 0.62, 16), yellow, true);
      kit.put([0, h + 0.7, 0], new THREE.CylinderGeometry(0.3, 0.3, 0.4, 16), yellow, true);
      for (const y of [0.52, 0.88]) kit.put([0, h + y, 0], new THREE.CylinderGeometry(0.325, 0.325, 0.05, 16), 0x2b2926, true);
      kit.put([0.26, h + 0.72, 0.13], rounded(0.42, 0.26, 0.2), 0x2b2926, true);
      kit.put([0.475, h + 0.72, 0.13], rounded(0.02, 0.2, 0.14), BLACK, true);
      kit.put([0, h + 1.02, 0], new THREE.CylinderGeometry(0.13, 0.13, 0.26, 12), STEEL);
    }, 0);
    // The box they all empty into, with a pipe back to the engine.
    kit.standing(0, front - 0.35, () => {
      kit.put([-0.12, r - R + 1.28, 0], rounded(0.72, 0.3, 1.0, 0.05), 0x2b2926, true);
      kit.put([-0.12, r - R + 1.44, 0], rounded(0.5, 0.04, 0.7), yellow, true);
      for (const s of [-1, 1]) kit.hose([[0, r - R + 1.0, s * 0.42], [0, r - R + 0.98, s * 0.7], [0, r - R + 0.62, s * 0.86]], 0.1, RUBBER, 6);
    });
    kit.hose([[front - 0.85, r + 1.24, 0], [front - 1.25, r + 1.1, 0], [front - 1.45, r + 0.4, 0], [front - 1.5, R * 0.9, 0]], 0.15);
  },

  barnfan(kit, { front, R, I, colors }) {
    const s = I * 1.27, x0 = front - 0.55, x1 = front + 0.32;
    kit.add(loft([[x0 - 0.45, R * 1.05, R * 1.05, 2], [x0, s * 0.92, s * 0.92, 5], [x0 + 0.02, s, s, 14], [x1, s, s, 14], [x1, s, s, 14], [x1, s * 0.9, s * 0.9, 2], [x1 - 0.42, s * 0.86, s * 0.86, 2]]), colors.base, true);
    kit.put([x1 - 0.4, 0, 0], discX(s * 0.88, 28), BLACK, true);
    // Six wide blades, one a replacement, a hub, and a wire guard with a dent in it.
    for (let i = 0; i < 6; i++) kit.add(rounded(0.05, s * 0.7, s * 0.42).rotateY(0.55).translate(x1 - 0.22, s * 0.47, 0).rotateX((i / 6) * Math.PI * 2 + kit.side * 0.3), i === 2 ? 0xb23a22 : 0xc3c7c6, i === 2);
    kit.put([x1 - 0.2, 0, 0], drumX(s * 0.17, 0.28, 16), 0x4a4038, true);
    for (const k of [0.3, 0.55, 0.8]) kit.put([x1 + 0.09 - k * k * 0.1, 0, 0], ringX(s * k, 0.014, 28, 4), STEEL);
    for (let i = 0; i < 12; i++) kit.add(new THREE.CylinderGeometry(0.012, 0.012, s * 0.76, 4).rotateZ(0.12).translate(x1 + 0.05, s * 0.52, 0).rotateX((i / 12) * Math.PI * 2), STEEL);
    kit.put([x1 + 0.08, 0, 0], discX(s * 0.2, 16), RUST, true);
    // Corner irons, a flap of tin over the top, the motor and its belt on the side.
    for (const y of [-1, 1]) for (const z of [-1, 1]) {
      kit.put([(x0 + x1) / 2, y * s * 0.98, z * s * 0.98], rounded(x1 - x0 + 0.06, 0.12, 0.12, 0.02), RUST, true);
      kit.put([x1 + 0.02, y * s * 0.86, z * s * 0.86], bolt(0.045).rotateZ(-Math.PI / 2), STEEL);
    }
    kit.put([x1 + 0.12, s * 1.06, 0], rounded(0.62, 0.03, s * 2.0).rotateZ(0.22), 0x8d9290);
    kit.put([x0 + 0.24, s * 0.3, s * 1.13], new THREE.CylinderGeometry(0.2, 0.2, 0.3, 14).rotateX(Math.PI / 2), 0x3a6ea5, true);
    kit.put([x0 + 0.24, -s * 0.05, s * 1.06], rounded(0.08, s * 0.9, 0.05), RUBBER, true);
    kit.put([x0 + 0.24, -s * 0.48, s * 1.06], new THREE.CylinderGeometry(0.16, 0.16, 0.08, 14).rotateX(Math.PI / 2), STEEL);
  },

  cowls(kit, { front, R, I, room, colors }) {
    const r = I * 1.1, x0 = front - 1.0, x1 = front + 0.3;
    // A boiler's end: riveted plates, a heavy ring, bars across.
    kit.add(lathe([[R * 1.03, x0 - 0.3], [r, x0], [r, x1 - 0.12], [r * 1.12, x1 - 0.12], [r * 1.12, x1], [r * 0.86, x1], [r * 0.82, x1 - 0.3]], 30), colors.base, true);
    kit.put([x1 - 0.26, 0, 0], discX(r * 0.86, 24), BLACK, true);
    for (const [x, q] of [[x0 + 0.1, r], [x0 + 0.52, r], [x1 - 0.22, r]]) for (let i = 0; i < 24; i++) kit.add(rivet(0.036).translate(x, q + 0.005, 0).rotateX((i / 24) * Math.PI * 2), STEEL);
    for (let i = 0; i < 12; i++) kit.add(bolt(0.05).rotateZ(-Math.PI / 2).translate(x1, r * 0.99, 0).rotateX((i / 12) * Math.PI * 2), STEEL);
    for (const o of [-0.5, -0.17, 0.17, 0.5]) kit.put([x1 - 0.05, 0, o * r], new THREE.CylinderGeometry(0.035, 0.035, 2 * Math.sqrt(0.72 - o * o) * r, 6), DARK);
    // Two ventilators: a pipe that swells and turns to face the wind, red inside. The outer one is taller.
    const cowl = (x, z, tall, q) => {
      const centres = [[x, r * 0.7], [x, r + tall], [x + q * 0.12, r + tall + q * 0.75], [x + q * 0.55, r + tall + q * 1.25], [x + q * 1.25, r + tall + q * 1.42]], widths = [0.62, 0.62, 0.85, 1.08, 1.3];
      const curve = new THREE.CatmullRomCurve3(centres.map(([a, b]) => new THREE.Vector3(a, b, 0))), n = 14, round = 18;
      const skinOf = (scale) => {
        const geo = new THREE.TubeGeometry(curve, n, 1, round), pos = geo.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
        for (let i = 0; i <= n; i++) {
          curve.getPointAt(i / n, c);
          const t = (i / n) * (widths.length - 1), k = Math.min(widths.length - 2, Math.floor(t)), w = q * scale * lerp(widths[k], widths[k + 1], t - k);
          for (let j = 0; j <= round; j++) { const m = i * (round + 1) + j; v.fromBufferAttribute(pos, m).sub(c).multiplyScalar(w).add(c); pos.setXYZ(m, v.x, v.y, v.z); }
        }
        geo.computeVertexNormals();
        return geo;
      };
      kit.put([0, 0, z], skinOf(1), WHITE, true);
      kit.put([0.01, 0, z], skinOf(0.95), 0xb4281c, true);
      const [mx, my] = centres[4];
      kit.put([mx, my, z], ringX(q * 1.3, 0.04, 22, 5), WHITE, true);
      kit.put([mx - q * 0.75, my - q * 0.1, z], discX(q * 0.95, 16), BLACK, true);
      kit.put([x, r + tall * 0.55, z], new THREE.CylinderGeometry(q * 0.72, q * 0.72, 0.08, 16), BRASS);
    };
    cowl(front - 0.62, 0.32 * r / 0.6, 0.42, 0.3);
    cowl(front - 0.5, -0.38 * r / 0.6, 0.12, 0.24);
  },

  turbofan(kit, { front, R, I, room, colors }) {
    const back = Math.min(room + 0.1, front - 1.2), fat = I * 1.5, x1 = front + 0.35;
    // The nacelle: bare lip, faded airline paint, a primer panel, latches along the bottom.
    kit.add(lathe([[R * 1.02, back - 0.35], [fat * 0.8, back], [fat * 0.97, lerp(back, x1, 0.4)], [fat, x1 - 0.32]], 36), WHITE, true);
    kit.add(lathe([[fat * 1.004, x1 - 0.72], [fat * 1.012, x1 - 0.32]], 36), colors.base, true);
    kit.add(lathe([[fat, x1 - 0.33], [fat * 0.985, x1 - 0.1], [fat * 0.93, x1], [fat * 0.86, x1 - 0.03], [fat * 0.83, x1 - 0.2], [fat * 0.84, x1 - 0.62]], 36), 0xc4c9ca);
    kit.put([x1 - 0.6, 0, 0], discX(fat * 0.85, 32), 0x15171a, true);
    const blade = () => {
      const g = new THREE.BufferGeometry(), a = fat * 0.24, b = fat * 0.83;
      g.setAttribute('position', new THREE.Float32BufferAttribute([0.05, a, -0.05, -0.05, a, 0.06, 0.12, b, -0.02, -0.08, b, 0.17], 3));
      g.setIndex([0, 1, 2, 2, 1, 3]);
      g.computeVertexNormals();
      return g;
    };
    for (let i = 0; i < 24; i++) kit.add(blade().translate(x1 - 0.44, 0, 0).rotateX((i / 24) * Math.PI * 2), i === 5 ? 0x6e7376 : 0xb4babd);
    // The spinner, with the white swirl that tells the ground crew it is turning.
    kit.add(lathe([[fat * 0.26, x1 - 0.52], [fat * 0.24, x1 - 0.36], [fat * 0.13, x1 - 0.12], [0, x1 - 0.02]], 22), 0x2b2e31, true);
    kit.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => { const t = i / 8, q = fat * lerp(0.05, 0.225, t), a = t * 5; return new THREE.Vector3(x1 - 0.04 - t * 0.31, q * Math.cos(a), q * Math.sin(a)); })), 22, 0.018, 5), WHITE, true);
    const at = (t) => fat * lerp(0.86, 0.985, t);
    kit.add(rounded(0.62, 0.02, 0.5).translate(lerp(back, x1, 0.42), at(0.9), 0).rotateX(kit.side * 0.9), PRIMER, true);
    for (let i = 0; i < 4; i++) kit.add(rounded(0.05, 0.05, 0.1).translate(lerp(back, x1, 0.2 + i * 0.15), at(0.4 + i * 0.2), 0).rotateX(Math.PI), DARK);
    for (const a of [1.2, 1.32]) kit.add(rounded(0.36, 0.02, 0.05).translate(lerp(back, x1, 0.44), at(1), 0).rotateX(kit.side * a), 0xc8281e, true);
    // The stub of the pylon it hung from, sawn through.
    kit.put([lerp(back, x1, 0.35), fat * 0.98, 0], rounded(0.95, 0.34, 0.2, 0.04), BARE);
    kit.put([lerp(back, x1, 0.35), fat * 0.98 + 0.18, 0], rounded(0.85, 0.03, 0.1), RUST, true);
  },

  choppernose(kit, { front, R, I, colors }) {
    const x0 = front - 1.0, x1 = front + 0.45, q = I * 0.72, z = I * 0.68;
    kit.add(loft([[x0 - 0.45, R * 1.04, R * 1.04, 2], [x0, I * 1.0, I * 1.4, 2.6], [front - 0.3, I * 0.98, I * 1.42, 2.8], [front, I * 0.86, I * 1.32, 2.8], [front, 0.01, 0.01, 2]]), colors.base, true);
    for (const s of [-1, 1]) {
      // Barrel filters: a cylinder of mesh in front of each mouth, with a cap on the end.
      kit.put([front + 0.1, 0, s * z], drumX(q, 0.7, 20, true), 0x4a4d48);
      for (let i = 0; i < 5; i++) kit.put([front - 0.2 + i * 0.16, 0, s * z], ringX(q * 1.01, 0.018, 20, 4), BARE);
      for (let i = 0; i < 12; i++) kit.add(rounded(0.7, 0.02, 0.03).translate(front + 0.1, q, 0).rotateX((i / 12) * Math.PI * 2).translate(0, 0, kit.side * s * z), BARE);
      kit.put([x1, 0, s * z], lathe([[q * 1.04, -0.04], [q * 1.04, 0.03], [q * 0.7, 0.1], [0, 0.13]], 20), s > 0 ? PRIMER : colors.base, true);
      kit.put([x1 + 0.13, 0, s * z], new THREE.TorusGeometry(0.09, 0.02, 5, 12).rotateX(Math.PI / 2), 0xd2301e, true);
    }
    kit.put([front - 0.55, I * 1.0, 0], rounded(0.7, 0.16, I * 0.9, 0.05), colors.dark, true);
    for (const s of [-1, 1]) kit.put([front - 0.55, I * 1.1, s * I * 0.3], rounded(0.4, 0.03, 0.06), 0xe0b020, true);
  },
};
export const KIT_MOUTHS = { ...MORE_MOUTHS, shutters: [0.5, 1.2, 1.2, 2.4, 0], cyclones: [0.4, 1.0, 1.0, 2, 0], barnfan: [0.45, 1.2, 1.2, 6, 0], cowls: [0.36, 1.0, 1.0, 2, 0], turbofan: [0.38, 1.35, 1.35, 2, 0], choppernose: [0.62, 0.8, 1.4, 3, 0] };
/** Structures long enough to hide a third of the engine, not a quarter. */
export const LONG_INTAKES = ['vellani', 'coach', 'turbofan', 'gills', 'bullet', 'grille', 'ramp', 'citadel', 'manta', 'launch', 'dart', 'comet', 'luxury'];

export const KIT_TANKS = {
  /** Fuel cans in a rack. */
  cans(kit, { from, to, R, fat, colors }) {
    const x = (from + to) / 2, w = 0.36 * fat, h = 0.5, tall = R * 1.1 * fat;
    for (const i of [-1.5, -0.5, 0.5, 1.5]) kit.standing(-98, x + i * (w + 0.05), () => {
      const color = i === 0.5 ? 0xb23a22 : colors.base;
      kit.put([0, h / 2 + 0.06, 0], rounded(w, h, tall, 0.06), color, true);
      for (const s of [-1, 1]) kit.put([0, h + 0.07, 0], rounded(w * 0.8, 0.03, 0.05).rotateY(s * 0.9), colors.dark, true);
      kit.put([0, h * 0.8, kit.side * (tall / 2 + 0.06)], rounded(w * 0.6, 0.09, 0.05), DARK);
    });
    kit.standing(-98, x, () => { for (const z of [-0.36, 0.36]) kit.put([0, h + 0.1, z * tall], rounded(w * 4 + 0.35, 0.03, 0.07), STEEL); kit.put([0, 0.05, 0], rounded(w * 4 + 0.4, 0.08, tall * 1.08), DARK); });
  },
  /** Two tall gas bottles, chained on. */
  bottles(kit, { from, to, R, long, fat }) {
    const l = Math.min(2.0 * long, to - from), x = (from + to) / 2, r = R * 0.3 * fat;
    for (const [a, color, shift] of [[-78, 0x7a1f1a, 0.08], [-116, 0x2b3238, -0.06]]) kit.standing(a, x + shift, () => {
      kit.put([0, r + 0.05, 0], new THREE.CapsuleGeometry(r, l - 2 * r, 5, 16).rotateZ(Math.PI / 2), color, true);
      kit.put([l / 2 + 0.05, r + 0.05, 0], drumX(0.05, 0.16, 8), BRASS);
      kit.put([l / 2 + 0.12, r + 0.05, 0], new THREE.TorusGeometry(0.07, 0.018, 5, 12).rotateY(Math.PI / 2), 0x2f8fd8, true);
      for (const k of [-0.3, 0.24]) kit.put([k * l, r + 0.05, 0], drumX(r + 0.03, 0.08, 16, true), 0xd9a21b, true);
    });
  },
  /** An oil drum, sideways, roped. */
  haybarrel(kit, { from, to, R, fat }) {
    const r = R * 0.52 * fat, l = 1.25 * fat, x = (from + to) / 2;
    kit.standing(-98, x, () => {
      kit.put([0, r + 0.05, 0], drumX(r, l, 20), kit.side > 0 ? 0x3d6f8e : 0xc9862a, true);
      for (const k of [-0.5, -0.17, 0.17, 0.5]) kit.put([k * l, r + 0.05, 0], ringX(r, 0.026, 20, 5), RUST, true);
      for (const k of [-0.32, 0.34]) kit.put([k * l, r + 0.05, 0], ringX(r + 0.03, 0.03, 18, 5), 0xc9b26a, true);
      kit.put([l / 2 + 0.03, r * 1.5, 0], drumX(0.06, 0.06, 10), BRASS);
    });
  },
  /** A little boiler: riveted, domed, with a gauge glass. */
  boiler(kit, { from, to, R, long, fat, colors }) {
    const l = Math.min(1.9 * long, to - from), x = (from + to) / 2, r = R * 0.46 * fat;
    kit.standing(-98, x, () => {
      kit.put([0, r + 0.06, 0], lathe([[0, -l / 2 - 0.12], [r * 0.7, -l / 2 - 0.06], [r, -l / 2 + 0.04], [r, l / 2 - 0.04], [r * 0.7, l / 2 + 0.06], [0, l / 2 + 0.12]], 20), RUST, true);
      for (const k of [-0.46, 0, 0.46]) {
        kit.put([k * l, r + 0.06, 0], drumX(r + 0.02, 0.14, 20, true), colors.base, true);
        for (let i = 0; i < 14; i++) kit.add(rivet(0.03).translate(k * l, r + 0.03, 0).rotateX((i / 14) * Math.PI * 2).translate(0, r + 0.06, 0), STEEL);
      }
      kit.rod([-l * 0.25, 2 * r + 0.12, 0.05], [l * 0.25, 2 * r + 0.12, 0.05], 0.03, 0xffb347, true);
      for (const k of [-0.27, 0.27]) kit.put([k * l, 2 * r + 0.1, 0.05], rounded(0.08, 0.12, 0.1), BRASS);
      kit.put([l * 0.38, 2 * r + 0.1, 0], new THREE.TorusGeometry(0.11, 0.022, 5, 14).rotateX(Math.PI / 2), 0xc0281e, true);
    });
  },
  /** An aircraft's drop tank, in primer, with its little tail. */
  droptank(kit, { from, to, R, long, fat, colors }) {
    const l = Math.min(2.7 * long, to - from + 0.4), x = (from + to) / 2, r = R * 0.38 * fat;
    kit.standing(-98, x, () => {
      kit.put([0, r + 0.12, 0], lathe([[0, -l / 2], [r * 0.45, -l * 0.36], [r, -l * 0.08], [r, l * 0.16], [r * 0.62, l * 0.38], [0, l / 2]], 20), PRIMER, true);
      kit.put([l * 0.02, r + 0.12, 0], drumX(r + 0.008, 0.28, 20, true), WHITE, true);
      kit.put([l * 0.02, r * 0.4, 0], rounded(0.7, r, 0.09), BARE);
      for (const a of [0, 2.1, 4.2]) kit.add(rounded(0.36, r * 1.0, 0.025).translate(-l * 0.4, r * 0.75, 0).rotateX(a).translate(0, r + 0.12, 0), colors.base, true);
      kit.put([l * 0.22, 2 * r + 0.1, 0], new THREE.CylinderGeometry(0.07, 0.07, 0.04, 10), 0xc8281e, true);
    });
  },
};

export const KIT_DETAIL = {
  shipyard(kit, { tail, from, to, topFrom, colors }) {
    // Hull plates that overlap, rows of rivets, lagged steam pipe, valves with red wheels, a loop of chain.
    for (const x of [from - 0.05, lerp(from, to, 0.52), to + 0.1]) {
      kit.band(x, 0.2, x > to ? colors.base : RUST, { painted: true, lift: 0.025 });
      for (const dx of [-0.065, 0.065]) for (let i = 0; i < 20; i++) kit.on((i / 20) * 360, x + dx, rivet(0.03), STEEL, false, 0.03);
    }
    kit.pipe([[from - 0.25, -120, 0.04], [from - 0.15, -48, 0.1], [to + 0.15, -48, 0.1], [to + 0.4, -30, 0.04]], 0.075, WHITE, { painted: true, clips: 3 });
    kit.pipe([[from + 0.1, -80, 0.03], [from + 0.1, -30, 0.08], [lerp(from, to, 0.6), -30, 0.08], [lerp(from, to, 0.6), -8, 0.04]], 0.04, COPPER, { clips: 2 });
    for (const [a, k] of [[-30, 0.3], [-48, 0.62]]) kit.standing(a, lerp(from, to, k), () => {
      kit.put([0, 0.2, 0], new THREE.CylinderGeometry(0.05, 0.08, 0.26, 8), BRASS);
      kit.put([0, 0.36, 0], new THREE.TorusGeometry(0.12, 0.022, 5, 14).rotateX(Math.PI / 2), 0xc0281e, true);
      for (const q of [0, Math.PI / 2]) kit.put([0, 0.36, 0], rounded(0.22, 0.02, 0.025).rotateY(q), 0xc0281e, true);
    });
    for (let i = 0; i < 11; i++) {
      const t = i / 10;
      kit.standing(lerp(20, 78, t), lerp(topFrom, to, 0.25 + 0.6 * t), () => kit.put([0, 0.05 + 0.02 * (i % 2), 0], new THREE.TorusGeometry(0.075, 0.026, 5, 10).scale(1.4, 1, 1).rotateX(i % 2 ? 0 : Math.PI / 2), DARK));
    }
    kit.unit(178, lerp(from, to, 0.5), [0.9, 0.24, 0.5], RUST, colors.base);
    kit.pipe([[tail + 0.1, 205, 0.06], [to, 205, 0.06]], 0.06, STEEL, { clips: 3 });
  },
  boneyard(kit, { tail, from, to, topFrom, colors }) {
    // Panels from other aircraft, no two in the same paint, hydraulic lines, blade aerials, red streamers.
    for (const [a, k, l, w, color] of [[-26, 0.3, 0.62, 0.46, PRIMER], [-60, 0.7, 0.5, 0.4, WHITE], [24, 0.72, 0.44, 0.4, BARE], [150, 0.4, 0.7, 0.5, 0xb06a3a], [-140, 0.65, 0.5, 0.4, PRIMER]]) kit.standing(a, lerp(from, to, k), () => {
      kit.put([0, 0.012, 0], rounded(l, 0.03, w), color, color !== BARE);
      for (const i of [-1, 0, 1]) for (const s of [-1, 1]) kit.put([i * l * 0.42, 0.03, s * w * 0.4], rivet(0.018), STEEL);
    });
    for (const x of [from - 0.02, to + 0.08]) kit.band(x, 0.06, BARE, { lift: 0.02 });
    for (const [i, a] of [-42, -46, -50].entries()) kit.pipe([[from - 0.05 - i * 0.06, a - 62, 0.03], [from - 0.05 - i * 0.06, a, 0.04], [to + 0.2, a, 0.04]], 0.018, i === 1 ? 0x2f6fb0 : BARE, { painted: i === 1, clips: i === 1 ? 4 : 0 });
    kit.standing(-18, lerp(from, to, 0.62), () => {
      kit.put([0, 0.1, 0], drumX(0.11, 0.6, 14), 0x2f3a30, true);
      kit.put([0.36, 0.1, 0], drumX(0.06, 0.16, 10), CHROME);
      for (const dx of [-0.2, 0.2]) kit.put([dx, 0.1, 0], drumX(0.12, 0.05, 14), STEEL);
    });
    kit.standing(6, lerp(topFrom, to, 0.35), () => {
      const g = new THREE.ExtrudeGeometry(new THREE.Shape([[0.16, 0], [-0.16, 0], [-0.24, 0.34], [-0.1, 0.34]].map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.03, bevelEnabled: false });
      kit.put([0, 0, -0.015 * kit.side], g, WHITE, true);
    });
    for (const [a, k] of [[-72, 0.45], [40, 0.2]]) kit.standing(a, lerp(from, to, k), () => kit.put([-0.24, 0.05, 0], rounded(0.52, 0.015, 0.07).rotateZ(-0.12), 0xe02818, true));    // "remove before flight"
    for (const k of [0.2, 0.28]) kit.on(-88, lerp(from, to, k), rounded(0.04, 0.02, 0.5), 0xc8281e, true, 0.005);
    kit.unit(180, lerp(from, to, 0.45), [0.8, 0.14, 0.36], BARE, PRIMER);
    kit.pipe([[tail + 0.1, 200, 0.05], [to, 200, 0.05]], 0.04, BARE, { clips: 3 });
  },
};
