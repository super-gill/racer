/**
 * What makes each legendary pod (shared/legends.js) look like nothing else. podFactory.js builds an ordinary pod in the
 * legend's proportions and paint, then dressLegend adds to its engines and cockpit, or takes the plain hull away and
 * builds another. Everything hangs on the engine and cockpit groups, so it sways, rolls and breaks up with them.
 *
 * Looks only. Pod-local space: +X forward, +Z right, +Y up. Pieces of one material are merged into one mesh.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const std = (color, metalness, roughness, extra = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, side: THREE.DoubleSide, ...extra });
const { PI } = Math;

/** Shapes, each lying along X unless it says otherwise. at: [x, y, z]. */
const move = (geo, [x, y, z]) => geo.translate(x, y, z);
const tube = (front, back, length, at, open = false, sides = 28) => move(new THREE.CylinderGeometry(front, back, length, sides, 1, open).rotateZ(-PI / 2), at);
const post = (top, bottom, height, at, sides = 14) => move(new THREE.CylinderGeometry(top, bottom, height, sides), at);
const box = (x, y, z, at) => move(new THREE.BoxGeometry(x, y, z), at);
const ball = (r, at, squash = [1, 1, 1]) => move(new THREE.SphereGeometry(r, 20, 14).scale(squash[0], squash[1], squash[2]), at);
const hoop = (r, thick, at) => move(new THREE.TorusGeometry(r, thick, 8, 36).rotateY(PI / 2), at);
const cone = (r, length, at, sides = 24) => move(new THREE.ConeGeometry(r, length, sides).rotateZ(-PI / 2), at);
/** A flat plate cut to an outline of [x, z] points, lying level. */
const sheet = (points, thick, at) => move(new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, z))), { depth: thick, bevelEnabled: false }).rotateX(PI / 2), at);
/** A pipe along a curve through points. */
const pipe = (points, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), 28, r, 8);

/** Adds shapes to a group as one mesh of a material. */
function add(group, material, geometries, slot = 'cockpit') {
  const plain = geometries.map((g) => {
    const out = g.index ? g.toNonIndexed() : g;
    for (const name of Object.keys(out.attributes)) if (!['position', 'normal', 'uv'].includes(name)) out.deleteAttribute(name);
    if (out !== g) g.dispose();
    return out;
  });
  const mesh = new THREE.Mesh(mergeGeometries(plain), material);
  plain.forEach((g) => g.dispose());
  mesh.userData.slot = slot;
  group.add(mesh);
  return mesh;
}

/** Takes the plain hull, canopy and tail fin off a cockpit. What belongs to a part (a tank, say) stays. */
function strip(cockpit) {
  for (const o of [...cockpit.children]) {
    if (!(/** @type {any} */ (o)).isMesh || o.userData.slot) continue;
    const mesh = /** @type {any} */ (o);
    cockpit.remove(mesh);
    mesh.geometry.dispose();
    // The glass is shared by every pod: only what was painted for this one goes.
    if (mesh.material.map) { mesh.material.map.dispose(); mesh.material.dispose(); }
  }
}

/** @type {Record<string, (parts: { spec: any, engines: any[], cockpit: any }) => void>} */
const DRESS = {
  /** A rocket as long as the pod, with a kitchen chair strapped to its back. The engines are its boosters. */
  candle({ spec, engines, cockpit }) {
    const { length: L, width: W } = spec.cockpit, red = std(0xc8281e, 0.25, 0.45), cream = std(0xefe6cf, 0.2, 0.5), dark = std(0x1c1814, 0.6, 0.5), wood = std(0x8a5a2e, 0, 0.8), wax = std(0xf7efd8, 0, 0.35);
    strip(cockpit);
    const nose = L / 2;
    add(cockpit, cream, [tube(W, W, L * 0.3, [L * 0.13, 0, 0]), tube(W, W * 0.94, L * 0.18, [-L * 0.31, 0, 0])]);
    add(cockpit, red, [cone(W, L * 0.22, [nose - L * 0.11, 0, 0]), tube(W, W, L * 0.2, [-L * 0.12, 0, 0]),
      ...[0, 1, 2, 3].map((i) => new THREE.ExtrudeGeometry(new THREE.Shape([[0, 0], [2.3, 0], [0.5, 1.5], [-0.7, 1.9]].map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.1, bevelEnabled: false })
        .translate(-L * 0.46, W * 0.85, -0.05).rotateX(PI / 4 + i * PI / 2))]);
    add(cockpit, dark, [hoop(W, 0.07, [L * 0.28, 0, 0]), hoop(W, 0.07, [-L * 0.02, 0, 0]), hoop(W, 0.07, [-L * 0.22, 0, 0]), tube(W * 0.62, W * 0.95, 0.7, [-L * 0.44, 0, 0], true),
      tube(W * 0.6, W * 0.6, 0.05, [-L * 0.4, 0, 0]), box(0.12, 0.5, 0.9, [-L * 0.24, W + 0.1, 0]), pipe([[nose, 0, 0], [nose + 0.3, 0.15, 0.1], [nose + 0.55, 0.05, -0.1], [nose + 0.85, 0.3, 0]], 0.045)]);
    // The chair, its back to the fins, and the wax that has run down the nose.
    const x = -L * 0.2, y = W + 0.55;
    add(cockpit, wood, [box(0.85, 0.1, 0.85, [x, y, 0]), box(0.1, 1.1, 0.12, [x - 0.4, y + 0.5, -0.36]), box(0.1, 1.1, 0.12, [x - 0.4, y + 0.5, 0.36]), ...[0.35, 0.65, 0.95].map((h) => box(0.07, 0.14, 0.8, [x - 0.4, y + h, 0])),
      ...[-0.34, 0.34].flatMap((dx) => [-0.34, 0.34].map((dz) => box(0.1, 0.62, 0.1, [x + dx, y - 0.32, dz])))]);
    add(cockpit, wax, [0.2, 1.3, 2.6, 3.9, 5.1].map((a, i) => ball(0.2, [0, 0, 0], [3.2 + (i % 3), 0.6, 0.9]).translate(L * 0.3 - (i % 2) * 0.35, W * 0.86, 0).rotateX(a)));
    const spark = new THREE.MeshBasicMaterial({ color: 0xffd060 });
    add(cockpit, spark, [ball(0.13, [nose + 0.88, 0.32, 0])]);
    for (const engine of engines) add(engine, red, [cone(spec.engine.intakeRadius * 1.02, 1.5, [spec.engine.length / 2 + 0.72, 0, 0])], 'intakes');
  },

  /** A steam boiler: riveted drum, brass bands and dome, a tall chimney, a fire door and a cow catcher. */
  kettle({ spec, engines, cockpit }) {
    const { length: L, width: W } = spec.cockpit, iron = std(0x272d2f, 0.6, 0.55), brass = std(0xc08a34, 0.9, 0.28), red = std(0x7e1d14, 0.3, 0.6), fire = new THREE.MeshBasicMaterial({ color: 0xff8a2a });
    strip(cockpit);
    const front = L * 0.44;
    add(cockpit, iron, [tube(W, W, L * 0.7, [L * 0.09, 0.2, 0]), post(0.34, 0.26, 1.5, [front - 0.7, W + 0.85, 0]), post(0.5, 0.34, 0.35, [front - 0.7, W + 1.7, 0]),
      box(L * 0.24, 0.14, W * 2.3, [-L * 0.36, W * 1.75, 0]), ...[-1, 1].flatMap((side) => [box(0.12, W * 1.6, 0.12, [-L * 0.46, W * 0.95, side * W]), box(0.12, W * 1.6, 0.12, [-L * 0.27, W * 0.95, side * W])]),
      box(L * 0.26, W * 1.1, W * 2.1, [-L * 0.37, -W * 0.15, 0])]);
    add(cockpit, brass, [...[-0.2, -0.02, 0.16, 0.34].map((k) => hoop(W + 0.02, 0.06, [L * k, 0.2, 0])), ball(0.42, [L * 0.06, W + 0.35, 0], [1, 1.1, 1]), post(0.1, 0.13, 0.55, [-L * 0.1, W + 0.45, 0]), ball(0.14, [-L * 0.1, W + 0.78, 0]),
      hoop(0.36, 0.05, [0, 0, 0]).rotateZ(PI / 2).translate(front - 0.7, W + 1.88, 0),
      ...[-1, 1].map((side) => pipe([[front - 0.5, 0.5, side * W], [L * 0.2, 0.75, side * (W + 0.18)], [-L * 0.1, 0.75, side * (W + 0.18)], [-L * 0.25, 0.4, side * W]], 0.07))]);
    // Rivets, in rows round the drum.
    add(cockpit, iron, [-0.24, -0.11, 0.07, 0.25, 0.41].flatMap((k) => Array.from({ length: 16 }, (_, i) => box(0.07, 0.07, 0.07, [L * k, W + 0.02, 0]).rotateX((i / 16) * PI * 2).translate(0, 0.2, 0))));
    add(cockpit, red, [tube(W * 0.86, W * 0.96, 0.12, [front + 0.05, 0.2, 0]), ...Array.from({ length: 7 }, (_, i) => { const z = (i - 3) * 0.3; return pipe([[front, -0.35, z * 0.8], [front + 0.6, -0.8, z], [front + 1.25 - Math.abs(z) * 0.7, -1, z * 1.1]], 0.06); })]);
    add(cockpit, fire, [tube(W * 0.42, W * 0.42, 0.06, [-L * 0.235, 0.35, 0])]);
    for (const engine of engines) {
      const e = spec.engine;
      add(engine, brass, [0.28, 0.02, -0.18].map((k) => hoop(e.bodyRadius * 1.04, 0.055, [e.length * k, 0, 0])), 'engines');
      add(engine, iron, [post(0.17, 0.14, 0.9, [e.length * 0.12, e.bodyRadius + 0.4, 0]), post(0.25, 0.17, 0.2, [e.length * 0.12, e.bodyRadius + 0.9, 0])], 'engines');
    }
  },

  /** A bath on lion's feet, with taps, a shower and something yellow in it. */
  bathtub({ spec, engines, cockpit }) {
    const white = std(0xfbfaf5, 0.05, 0.18), gold = std(0xd9a93a, 0.9, 0.25), water = std(0x7fd4e4, 0.1, 0.08, { transparent: true, opacity: 0.85 }), yellow = std(0xffd21e, 0, 0.4), orange = std(0xf07818, 0, 0.5);
    const L = spec.cockpit.length, W = spec.cockpit.width;
    strip(cockpit);
    // Half a stretched ball for the tub, a second one inside it, and a rolled rim.
    const half = (r) => new THREE.SphereGeometry(r, 32, 14, 0, PI * 2, PI / 2, PI / 2);
    add(cockpit, white, [half(1).scale(L * 0.55, W * 1.15, W * 1.05).translate(0, 0.55, 0), half(1).scale(L * 0.5, W * 1.02, W * 0.94).translate(0, 0.55, 0),
      new THREE.TorusGeometry(1, 0.085, 10, 48).rotateX(PI / 2).scale(L * 0.53, 1.3, W).translate(0, 0.57, 0)]);
    add(cockpit, water, [new THREE.CircleGeometry(1, 36).rotateX(-PI / 2).scale(L * 0.49, 1, W * 0.92).translate(0, 0.32, 0)]);
    const tap = L * 0.5;
    add(cockpit, gold, [...[-1, 1].flatMap((side) => [L * 0.3, -L * 0.3].flatMap((x) => [ball(0.17, [x, -0.42, side * W * 0.72], [1, 1.5, 1]), ball(0.2, [x + 0.08, -0.7, side * W * 0.82], [1.4, 0.6, 1])])),
      pipe([[tap, 0.5, 0], [tap, 1.05, 0], [tap - 0.2, 1.2, 0], [tap - 0.5, 1.02, 0]], 0.075), ...[-0.32, 0.32].flatMap((z) => [post(0.06, 0.06, 0.35, [tap, 0.75, z]), box(0.3, 0.06, 0.06, [tap, 0.95, z]), box(0.06, 0.06, 0.3, [tap, 0.95, z])]),
      pipe([[-tap, 0.5, 0], [-tap - 0.1, 1.9, 0], [-tap + 0.2, 2.45, 0], [-tap + 0.75, 2.4, 0]], 0.06), post(0.09, 0.32, 0.22, [-tap + 0.8, 2.28, 0], 20)]);
    // The duck.
    add(cockpit, yellow, [ball(0.3, [0.35, 0.5, 0.2], [1.25, 0.8, 1]), ball(0.2, [0.58, 0.86, 0.2]), cone(0.14, 0.3, [0, 0, 0]).rotateZ(PI * 0.8).translate(0.0, 0.62, 0.2)]);
    add(cockpit, orange, [cone(0.09, 0.2, [0.83, 0.84, 0.2])]);
    for (const engine of engines) add(engine, white, [hoop(spec.engine.intakeRadius * 1.02, 0.09, [spec.engine.length / 2 - 0.02, 0, 0])], 'intakes');
  },

  /** A long white neck, swan wings swept back from the engines, and gold along every edge. */
  heron({ spec, engines, cockpit }) {
    const white = std(0xf6f3ea, 0.35, 0.22), gold = std(0xc9a24a, 0.95, 0.22), blue = std(0x1f3550, 0.5, 0.3), e = spec.engine, L = spec.cockpit.length, W = spec.cockpit.width;
    const wing = [[1.5, 0], [0.4, 1.4], [-1.2, 2.7], [-3.0, 3.5], [-2.5, 2.4], [-1.9, 1.2], [-1.5, 0]];
    const edge = [[1.5, 0, 0], [0.4, 0.16, 1.4], [-1.2, 0.42, 2.7], [-3.0, 0.8, 3.5]];
    engines.forEach((engine, i) => {
      const side = i ? 1 : -1, turn = (geo) => geo.rotateX(-side * 0.2).translate(0.3, 0.05, side * e.bodyRadius * 0.8);
      add(engine, white, [turn(sheet(wing.map(([x, z]) => /** @type {[number, number]} */ ([x, side * z])), 0.09, [0, 0.045, 0]))], 'fins');
      add(engine, gold, [turn(pipe(edge.map(([x, , z]) => [x, 0, side * z]), 0.06)), hoop(e.intakeRadius * 1.02, 0.05, [e.length / 2 - 0.04, 0, 0]), cone(e.intakeRadius * 0.4, 1.5, [e.length / 2 + 0.45, 0, 0])], 'fins');
      // Two feathers behind the wing.
      add(engine, blue, [0, 1].map((k) => turn(sheet([[-1.6 - k * 0.5, 0.35 + k * 0.7], [-2.1 - k * 0.4, 1.2 + k * 0.8], [-3.3 - k * 0.35, 1.6 + k * 0.9], [-2.6 - k * 0.4, 0.5 + k * 0.8]].map(([x, z]) => [x, side * z]), 0.05, [0, -0.06, 0]))), 'fins');
    });
    // The neck and beak, reaching up between the engines, and the tail.
    add(cockpit, white, [pipe([[L * 0.36, 0.05, 0], [L * 0.6, 0.12, 0], [L * 0.85, 0.42, 0], [L * 1.05, 0.62, 0]], 0.17), ball(0.24, [L * 1.08, 0.64, 0], [1.5, 0.9, 0.9]),
      sheet([[0, 0.12], [-1.9, 1.15], [-1.5, 0], [-1.9, -1.15], [0, -0.12]], 0.07, [-L * 0.4, 0.2, 0])]);
    add(cockpit, gold, [cone(0.11, 1.3, [L * 1.08 + 0.9, 0.6, 0]), pipe([[L * 0.3, W * 0.5, 0], [0, W * 0.72, 0], [-L * 0.3, W * 0.5, 0], [-L * 0.48, 0.2, 0]], 0.035)]);
  },

  /** Black glass cut in flat faces, four engines in two stacked pairs, and one line of light. */
  nightglass({ spec, engines, cockpit }) {
    const e = spec.engine, L = spec.cockpit.length, W = spec.cockpit.width, R = e.bodyRadius;
    const black = std(0x0b0d12, 0.9, 0.12, { flatShading: true }), light = new THREE.MeshBasicMaterial({ color: 0x6fe0d2 }), dark = std(0x05060a, 0.4, 0.8);
    const drop = R * 2.25;
    engines.forEach((engine, i) => {
      const side = i ? 1 : -1;
      // The second engine of the pair, under and a little behind the first.
      add(engine, black, [tube(R * 1.02, R * 1.08, e.length * 0.62, [0.1, -drop, 0], false, 8), tube(R * 0.98, R * 1.02, e.length * 0.18, [e.length * 0.4 + 0.1, -drop, 0], true, 8), tube(R * 1.08, R * 0.72, e.length * 0.2, [-e.length * 0.41 + 0.1, -drop, 0], true, 8),
        box(e.length * 0.5, drop, 0.16, [-0.1, -drop / 2, 0]),
        // A faceted blade down the outside, joining the two.
        new THREE.ExtrudeGeometry(new THREE.Shape([[2.3, 0.1], [-1.4, 0.75], [-3.1, 0.35], [-2.2, -drop / 2], [-3.1, -drop - 0.35], [-1.4, -drop - 0.75], [2.3, -drop - 0.1], [1.5, -drop / 2]].map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.1, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 1 })
          .translate(0, 0, -0.05 + side * (R + 0.14))], 'engines');
      add(engine, dark, [tube(R * 0.7, R * 0.7, 0.05, [-e.length * 0.49 + 0.1, -drop, 0]), tube(R * 0.9, R * 0.9, 0.05, [e.length * 0.36, -drop, 0])], 'engines');
      add(engine, light, [box(3.4, 0.05, 0.04, [-0.4, -drop / 2, side * (R + 0.27)]), hoop(R * 0.62, 0.045, [-e.length * 0.5 + 0.08, -drop, 0])], 'engines');
    });
    // The cockpit: a cut stone, no canopy to be seen.
    strip(cockpit);
    const gem = new THREE.OctahedronGeometry(1, 1).scale(L * 0.62, W * 0.62, W * 1.15);
    add(cockpit, black, [gem, sheet([[L * 0.1, 0.2], [-L * 0.55, 1.9], [-L * 0.45, 0.2]], 0.07, [0, 0, 0]), sheet([[L * 0.1, -0.2], [-L * 0.55, -1.9], [-L * 0.45, -0.2]], 0.07, [0, 0, 0])]);
    add(cockpit, light, [box(0.05, 0.05, W * 1.5, [L * 0.27, W * 0.3, 0]), box(L * 0.3, 0.04, 0.04, [-L * 0.42, 0.06, 0])]);
  },

  /** The Old Empire's own: each engine floats in a great brass ring, and the pilot sits under a sunburst. */
  meridian({ spec, engines, cockpit }) {
    const e = spec.engine, L = spec.cockpit.length, W = spec.cockpit.width, brass = std(0xcfa14a, 0.95, 0.2), green = std(0x12372f, 0.6, 0.3), jewel = new THREE.MeshBasicMaterial({ color: 0xffe6a0 });
    const R = e.bodyRadius * 2.05, x = e.length * 0.2;
    for (const engine of engines) {
      add(engine, brass, [tube(R, R * 1.04, 0.55, [x, 0, 0], true, 44), tube(R * 0.93, R * 0.96, 0.55, [x, 0, 0], true, 44), hoop(R * 0.97, 0.08, [x + 0.28, 0, 0]), hoop(R, 0.08, [x - 0.28, 0, 0]),
        hoop(R * 0.78, 0.045, [x - 1.5, 0, 0]), cone(e.intakeRadius * 0.45, 1.1, [e.length / 2 + 0.3, 0, 0]),
        ...Array.from({ length: 8 }, (_, i) => box(0.42, R - e.bodyRadius * 0.9, 0.07, [x, (R + e.bodyRadius * 0.9) / 2, 0]).rotateX((i / 8) * PI * 2))], 'engines');
      add(engine, green, Array.from({ length: 4 }, (_, i) => new THREE.ExtrudeGeometry(new THREE.Shape([[0, 0], [-1.3, -0.35], [-1.9, -0.05], [-1.3, 0.12]].map(([a, b]) => new THREE.Vector2(a, b))), { depth: 0.08, bevelEnabled: false })
        .translate(x - 0.25, R, -0.04).rotateX(PI / 4 + i * PI / 2)), 'engines');
      add(engine, jewel, Array.from({ length: 8 }, (_, i) => ball(0.07, [x, R + 0.07, 0]).rotateX(PI / 8 + (i / 8) * PI * 2)), 'engines');
    }
    // A sunburst standing behind the seat, a crest down the nose and a prow.
    const rays = Array.from({ length: 11 }, (_, i) => { const long = i % 2 ? 0.85 : 1.35; return post(0.015, 0.075, long, [0, 0.55 + long / 2, 0], 6).rotateX((i - 5) * 0.27); });
    add(cockpit, brass, [...rays.map((g) => g.translate(-L * 0.22, W * 0.35, 0)), new THREE.TorusGeometry(0.62, 0.07, 8, 30, PI * 1.1).rotateZ(-PI * 0.05).rotateY(PI / 2).translate(-L * 0.22, W * 0.35, 0),
      pipe([[L * 0.14, W * 0.62, 0], [L * 0.34, W * 0.4, 0], [L * 0.5, 0.05, 0], [L * 0.66, 0.35, 0], [L * 0.62, 0.7, 0]], 0.065),
      ...[-1, 1].map((side) => pipe([[L * 0.44, 0, side * W * 0.45], [L * 0.1, 0.05, side * W * 1.04], [-L * 0.2, 0.05, side * W * 0.86], [-L * 0.48, 0.02, side * W * 0.2]], 0.05))]);
    add(cockpit, jewel, [ball(0.13, [L * 0.62, 0.78, 0])]);
  },
};

/** Turns the pod podFactory.js has just built into the legendary one its spec says it is. engines, cockpit: their groups. */
export function dressLegend(spec, engines, cockpit) {
  DRESS[spec.body]?.({ spec, engines, cockpit });
}
