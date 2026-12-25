/**
 * Nozzles and compressor casings: the ends and the middle of an engine. Like the rest of what is built onto an engine
 * (engineDress.js) they are made with the kit (podKit.js) and are looks only.
 */
import * as THREE from 'three';
import { STEEL, DARK, BLACK, CHROME, BRASS, COPPER, rounded, bolt, rivet, ringX, discX, drumX, lathe } from './podKit.js';

const CYAN = 0x59f0ff, CARBON = 0x1d1f22, SHIP = 0x27506e, PRIMER = 0x8f9a5a;

/**
 * Nozzles, by a part's look.nozzle (parts.js).
 *   exit   how wide the hole at the back is, as a share of the engine's radius
 *   apart  two pipes, this far to each side of the middle, in exits. The flame is split between them
 *   build  what goes on the end. back: where the engine ends
 * A plain or afterburner nozzle's few pieces are in podFactory.js.
 * @type {Record<string, { exit: number, apart?: number, build?: (kit: any, at: { back: number, exit: number, R: number, accent: any }) => void }>}
 */
export const NOZZLES = {
  plain: { exit: 0.6 },
  afterburner: { exit: 0.84 },

  /** Stock: the usual petals, more of them, cut square and held by a bright ring. */
  trimmed: { exit: 0.84, build(kit, { back, exit }) {
    for (let i = 0; i < 20; i++) kit.add(rounded(0.42, 0.03, (2 * Math.PI * exit / 20) * 0.82, 0.01).rotateZ(0.1).translate(back - 0.16, exit * 1.0, 0).rotateX((i / 20) * Math.PI * 2), STEEL);
    kit.put([back + 0.03, 0, 0], ringX(exit * 1.04, 0.035, 32), CHROME);
  } },

  /** Shipyard: a steamer's funnel on its side, with its band and its steam pipe. */
  funnel: { exit: 0.72, build(kit, { back, exit, accent }) {
    kit.add(lathe([[exit * 1.02, back + 0.16], [exit * 1.12, back + 0.02], [exit * 1.12, back - 0.5], [exit * 1.24, back - 0.62], [exit * 1.24, back - 0.68], [exit * 1.04, back - 0.66], [exit * 1.0, back - 0.1]], 28), SHIP, true);
    kit.put([back - 0.24, 0, 0], drumX(exit * 1.14, 0.2, 28, true), accent, true);
    for (const x of [back - 0.05, back - 0.46]) for (let i = 0; i < 18; i++) kit.add(rivet(0.026).translate(x, exit * 1.12, 0).rotateX((i / 18) * Math.PI * 2), STEEL);
    kit.rod([back + 0.3, exit * 1.2, 0], [back - 0.72, exit * 1.32, 0], 0.045, BRASS);
  } },

  /** Airfield: a pair of lids, over and under, that close down on the jet. */
  eyelid: { exit: 0.8, build(kit, { back, exit }) {
    for (const s of [-1, 1]) {
      const lid = new THREE.SphereGeometry(exit * 1.1, 20, 8, 0, Math.PI, 0.12, 1.0).rotateY(-Math.PI / 2).scale(1.05, 1, 1);
      if (s < 0) lid.rotateX(Math.PI);
      kit.put([back + 0.05, 0, 0], lid, s > 0 ? 0xb9c0c2 : PRIMER, s < 0);
      kit.put([back + 0.02, 0, s * exit * 1.1], new THREE.CylinderGeometry(0.11, 0.11, 0.09, 14).rotateX(Math.PI / 2), DARK);
      kit.rod([back + 0.42, s * exit * 0.72, exit * 0.92], [back - 0.18, s * exit * 0.8, exit * 0.72], 0.03, CHROME);
    }
    kit.put([back + 0.08, 0, 0], ringX(exit * 1.04, 0.04, 30), STEEL);
  } },

  /** Coachbuilder: two polished tailpipes out of a panel. */
  twin: { exit: 0.82, apart: 0.5, build(kit, { back, exit }) {
    const r = exit * 0.42;
    kit.put([back + 0.01, 0, 0], discX(exit * 0.98, 28).rotateY(Math.PI), 0xd4d7da);
    kit.put([back + 0.02, 0, 0], ringX(exit * 1.0, 0.035, 32), BRASS);
    for (const s of [-1, 1]) {
      kit.put([0, 0, s * exit * 0.5], lathe([[r, back + 0.1], [r, back - 0.52], [r * 1.14, back - 0.62], [r * 1.1, back - 0.66], [r * 0.86, back - 0.6], [r * 0.84, back - 0.05]], 22), CHROME);
      kit.put([back - 0.08, 0, s * exit * 0.5], discX(r * 0.84, 20).rotateY(Math.PI), BLACK, true);
    }
    for (const y of [-1, 1]) kit.put([back - 0.01, y * exit * 0.72, 0], bolt(0.04).rotateZ(Math.PI / 2), BRASS);
  } },

  /** Lab: vanes that wind the jet up, in a hoop that glows. */
  vortex: { exit: 0.8, build(kit, { back, exit }) {
    for (let i = 0; i < 11; i++) kit.add(rounded(0.62, 0.035, 0.2, 0.01).rotateY(0.62).rotateZ(-0.1).translate(back - 0.2, exit * 1.02, 0).rotateX((i / 11) * Math.PI * 2), i % 2 ? 0xa7a49c : CARBON, i % 2 === 0);
    kit.put([back - 0.46, 0, 0], ringX(exit * 1.1, 0.045, 32), 0xe9ebe6, true);
    kit.put([back - 0.02, 0, 0], ringX(exit * 1.1, 0.022, 36, 6), CYAN, 'glow');
    kit.add(lathe([[0, back - 0.55], [exit * 0.12, back - 0.3], [exit * 0.2, back + 0.05], [0.01, back + 0.1]], 16), 0xa7a49c);
  } },
};

/** Compressor casings, by look.casing: round the engine at x, where its body is r thick. No casing is a plain bulge. */
export const CASINGS = {
  /** A bolted iron volute, with a drain. */
  bilge(kit, { x, r }) {
    kit.put([x, 0, 0], drumX(r + 0.05, 0.34, 28, true), SHIP, true);
    for (const s of [-1, 1]) {
      kit.put([x + s * 0.17, 0, 0], ringX(r + 0.04, 0.04, 28), DARK);
      for (let i = 0; i < 16; i++) kit.add(rivet(0.03).translate(x + s * 0.09, r + 0.05, 0).rotateX(((i + (s > 0 ? 0.5 : 0)) / 16) * Math.PI * 2), STEEL);
    }
    kit.on(140, x, new THREE.CylinderGeometry(0.07, 0.07, 0.2, 10), BRASS, false, 0.1);
  },
  /** Two wheels side by side, and the gear lever's box. */
  twospeed(kit, { x, r }) {
    for (const s of [-1, 1]) kit.put([x + s * 0.13, 0, 0], drumX(r + (s > 0 ? 0.07 : 0.04), 0.16, 28, true), s > 0 ? 0xb9c0c2 : PRIMER, s < 0);
    for (let i = 0; i < 20; i++) kit.add(rounded(0.4, 0.03, 0.035, 0.01).translate(x, r + 0.06, 0).rotateX((i / 20) * Math.PI * 2), STEEL);
    kit.unit(-50, x, [0.34, 0.12, 0.22], 0x4b4e50, PRIMER);
  },
  /** Fins all round a polished drum, with a brass band. */
  roots(kit, { x, r }) {
    for (let i = 0; i < 7; i++) kit.put([x - 0.24 + i * 0.08, 0, 0], drumX(r + 0.07, 0.03, 32, true), 0xd4d7da);
    kit.put([x, 0, 0], drumX(r + 0.02, 0.5, 32, true), 0x5a1622, true);
    for (const s of [-1, 1]) kit.put([x + s * 0.28, 0, 0], ringX(r + 0.03, 0.03, 32), BRASS);
  },
  /** Coils, with light between them. */
  plasma(kit, { x, r }) {
    for (let i = 0; i < 4; i++) kit.put([x - 0.24 + i * 0.16, 0, 0], ringX(r + 0.03, 0.045, 32), i % 3 ? COPPER : 0xe9ebe6, i % 3 === 0);
    for (let i = 0; i < 3; i++) kit.put([x - 0.16 + i * 0.16, 0, 0], ringX(r + 0.02, 0.02, 36, 6), CYAN, 'glow');
  },
};
