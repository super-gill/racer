/**
 * What an everyday machine's engines wear: a cowl from end to end, so there is nothing hot, sharp or loud to touch. In the
 * intakes' table (engineDress.js), over an engine made narrow for them (slim, in the list of machines).
 */
import * as THREE from 'three';
import { BLACK, CHROME, STEEL, DARK, rounded, discX, lathe, tube } from './podKit.js';
import { Shell, BOTH, PLASTIC, RED, AMBER, WHITE_LAMP, sides, lines, seam } from './coachwork.js';

/** A cowl's shell: [how far along (0 the tail, 1 the nose), half height, half width, squareness as a corner radius, height of its middle]. */
function cowl(place, rows, options = undefined) {
  const x0 = place.tail + 0.02, x1 = place.front + 0.42;
  return new Shell(rows.map(([k, h, w, r, y = 0]) => [x0 + (x1 - x0) * k, y - h, y + h, w * 0.98, w, r, r, 0.02, 0.02]), options);
}
/** The hush kit on the tail: a pierced ring round a small round pipe. */
function silencer(kit, { tail, back }, r = 0.42) {
  kit.add(lathe([[r, tail + 0.06], [r * 0.98, tail - 0.25], [r * 0.9, back - 0.12], [r * 0.74, back - 0.13], [r * 0.72, back + 0.2]], 32), 0x5c5e60);
  for (let i = 0; i < 20; i++) for (const x of [0.12, 0.22, 0.32]) kit.add(new THREE.SphereGeometry(0.024, 6, 5).translate(tail - x, r * 0.975, 0).rotateX((i + (x > 0.2 && x < 0.3 ? 0.5 : 0)) / 20 * Math.PI * 2), BLACK, true);
}

export const ROAD_COWLS = {
  hatch(kit, place) {
    const { colors } = place, c = cowl(place, [[0, 0.46, 0.46, 0.3], [0.06, 0.56, 0.57, 0.3], [0.3, 0.64, 0.66, 0.26], [0.7, 0.66, 0.7, 0.24], [0.92, 0.6, 0.67, 0.22, -0.03], [1, 0.48, 0.58, 0.18, -0.06]], { bow: [0.0, 0.12] });
    c.draw(kit, colors.base, 'gloss', { to: 0.28 });
    silencer(kit, place);
    const { x0, x1 } = c, at = (k) => x0 + (x1 - x0) * k;
    lines(kit, c, [[at(0.05), -0.02], [at(0.7), -0.12], [x1 - 0.03, -0.14]], 0.013, colors.accent);
    // A mouth with bars across it, a lamp each side.
    kit.add(c.end(1, -0.3, 0.16, -0.55, 0.55, 0.006), BLACK, true);
    for (const y of [-0.22, -0.11, 0.0, 0.1]) kit.add(c.end(1, y - 0.014, y + 0.014, -0.55, 0.55, 0.035), y > 0.05 ? colors.accent : PLASTIC, true);
    for (const s of BOTH) {
      kit.add(c.end(1, -0.16, 0.16, s * 0.6, s * 0.97, 0.006), CHROME);
      kit.add(c.end(1, -0.12, 0.13, s * 0.64, s * 0.94, 0.016), WHITE_LAMP, 'glow');
      kit.add(c.panel([[x1 - 0.14, -0.12], [x1 - 0.01, -0.12], [x1 - 0.01, 0.12], [x1 - 0.1, 0.12]], s, 0.01), AMBER, 'glow');
    }
    // Where the mechanic gets in, and where the fuel does.
    seam(kit, c, [[at(0.72), -0.2], [at(0.72), 0.44]]); seam(kit, c, [[at(0.3), -0.2], [at(0.3), 0.42]]);
    kit.add(c.panel([[at(0.42), 0.12], [at(0.48), 0.12], [at(0.48), 0.32], [at(0.42), 0.32]], kit.side, 0.012), colors.dark, 'gloss');
    for (let i = 0; i < 5; i++) kit.add(c.panel([[at(0.12) + i * 0.09, 0.05], [at(0.12) + i * 0.09 + 0.045, 0.05], [at(0.12) + i * 0.09 + 0.085, 0.3], [at(0.12) + i * 0.09 + 0.04, 0.3]], kit.side, 0.008, 4), BLACK, true);
  },
};
