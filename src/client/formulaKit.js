/** What the formula frames (formulaBodies.js, formulaTeams.js) are made with, on top of podKit.js: wings, cowls and the colours they share. */
import * as THREE from 'three';
import { rounded, loft, sweep, pilot } from './podKit.js';

export const CARBON = 0x1d1f22, SMOKED = 0x101c26, GLASS = 0x9fc3c8, GOLD = 0xb8862c, FOIL = 0xd8a02c, CYAN = 0x59f0ff, SPRUCE = 0xc88a4a;
export const BOTH = [-1, 1];

/** A wing through stations, each [front edge x, chord, y, z] with an optional thickness: thin, round in front, sharp behind. */
export function foil(stations) {
  const pos = [], index = [], n = 16;
  for (const [x, chord, y, z, thick = 0.09] of stations) for (let k = 0; k <= n; k++) {
    const t = k / n * Math.PI * 2, u = (1 - Math.cos(t)) / 2;
    pos.push(x - u * chord, y + Math.sin(t) * chord * thick * (1 - u * 0.75), z);
  }
  for (let j = 0; j + 1 < stations.length; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; index.push(a, a + 1, b, a + 1, b + 1, b); }
  // The ends, closed.
  for (const j of [0, stations.length - 1]) for (let i = 1; i < n - 1; i++) index.push(j * (n + 1), j * (n + 1) + i, j * (n + 1) + i + 1);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}
/** The same standing up: stations are [front edge x, chord, y, z] going up. */
export const fin = (stations) => {
  const geo = foil(stations.map(([x, chord, y, z, thick]) => [x, chord, z, -y, thick]));
  return geo.rotateX(Math.PI / 2);
};
/** The hole a pilot lies in. */
export function hole(kit, x, y, r, long, rim = CARBON) {
  kit.put([x, y, 0], new THREE.CircleGeometry(r, 26).rotateX(-Math.PI / 2).scale(long, 1, 1), 0x0d0b0a, true);
  kit.put([x, y, 0], new THREE.TorusGeometry(r, 0.035, 7, 30).rotateX(Math.PI / 2).scale(long, 1, 1), rim, true);
}

/** A skin of flattened rings from the engine's body to a mouth. sections as loft's. */
export const cowl = (R, back, sections) => loft(sweep([[back - 0.6, R * 1.0, R * 1.0], [back - 0.1, R * 1.04, R * 1.04], ...sections]), 44);
/** A small plane on the inner side of an engine, reaching towards the other one, with a plate on its end. */
export function innerPlane(kit, x, y, from, to, colors, sweepBack = 0.25, chord = 0.55) {
  const s = -kit.side;
  kit.add(foil([[x, chord, y, s * from], [x - sweepBack, chord * 0.68, y, s * to]]), colors.accent, true);
  kit.add(rounded(chord * 0.95, 0.26, 0.022).translate(x - sweepBack - chord * 0.34, y + 0.03, s * to), colors.base, true);
}

/** A pilot with their elbows in: these hulls are no wider than they have to be. */
export const rider = (kit, [x, y, z], outfit) => kit.at(new THREE.Matrix4().makeTranslation(x, y, z).scale(new THREE.Vector3(0.86, 0.92, 0.76)), () => pilot(kit, [0, 0, 0], outfit));
