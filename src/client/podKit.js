/**
 * The kit: what every piece built onto a pod is made with (engineDress.js, makerBodies.js, kitBodies.js, kitEngines.js,
 * kitBits.js). A Kit collects shapes, colours each by vertex and merges them into one mesh for each of a few shared
 * materials, so a dressed engine or a cockpit costs a handful of draw calls however much there is on it.
 *
 * Space: +X forward, +Y up, +Z right. On an engine, angles are in degrees from the top towards its outer side
 * (90 = straight out, -90 = towards the other engine) and z runs towards the outer side, so the two engines mirror.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const { degToRad, lerp } = THREE.MathUtils;
const metal = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.8, roughness: 0.36, side: THREE.DoubleSide });
const paint = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.12, roughness: 0.58, side: THREE.DoubleSide });
const glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
const glass = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.6, roughness: 0.06, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false });
/** Showroom paint: polished, for machines that have never raced. */
const gloss = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.18, roughness: 0.27, side: THREE.DoubleSide });
/** Shared by every engine: never freed. */
export const DRESS_MATERIALS = [metal, paint, glow, glass, gloss];
const FINISH = { false: 0, true: 1, glow: 2, glass: 3, gloss: 4 };

export const STEEL = 0x8d8f90, DARK = 0x35322f, BLACK = 0x0b0a0a, RUBBER = 0x1b1a1a, CHROME = 0xdfe3e8, BRASS = 0xc9963a, COPPER = 0xb0643a, LAMP = 0xfff2c8;
const DUST = new THREE.Color(0x9a7a54);

/** Collects shapes and merges them. radius(x): the body's radius along it. wear: 0 to 1, how faded and dusty its paint is. */
export class Kit {
  constructor(side, radius, wear = 0) {
    this.wear = wear;
    this.side = side;
    this.radius = radius;
    this.pieces = DRESS_MATERIALS.map(() => /** @type {any[]} */ ([]));
    this.tint = 7;
    /** Where shapes go, if not straight into place: see at(). @type {THREE.Matrix4 | null} */
    this.frame = null;
  }

  /** Draws something standing somewhere else: draw's own origin and axes are moved by matrix. */
  at(matrix, draw) {
    const before = this.frame;
    this.frame = before ? before.clone().multiply(matrix) : matrix;
    draw();
    this.frame = before;
  }

  /** The same, for something standing on the body: its y points out. */
  standing(angle, x, draw, lift = 0) {
    this.at(new THREE.Matrix4().makeRotationX(this.side * degToRad(angle)).multiply(new THREE.Matrix4().makeTranslation(x, this.radius(x) + lift, 0)), draw);
  }

  /** Adds a shape already in engine space. */
  add(geo, color, painted = false) {
    if (!geo.index) geo.setIndex(Array.from({ length: geo.attributes.position.count }, (_, i) => i));
    geo.deleteAttribute('uv');
    if (this.frame) geo.applyMatrix4(this.frame);
    // No two pieces quite the same shade: they were not made on the same day.
    this.tint = (this.tint * 16807) % 2147483647;
    const c = new THREE.Color(color).multiplyScalar(0.92 + 0.16 * (this.tint / 2147483647));
    if (painted === true) c.lerp(DUST, this.wear * (0.08 + 0.2 * (this.tint / 2147483647)));
    const n = geo.attributes.position.count, colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.pieces[FINISH[String(painted)]].push(geo);
    return geo;
  }

  /** Adds a shape standing on the body: its y points out, its x along, its z round. */
  on(angle, x, geo, color, painted, lift = 0) {
    return this.add(geo.translate(x, this.radius(x) + lift, 0).rotateX(this.side * degToRad(angle)), color, painted);
  }

  /** A box on the body, sunk in a little so the curve never shows a gap. */
  box(angle, x, [l, h, w], color, painted = true, lift = 0) {
    return this.on(angle, x, rounded(l, h + 0.08, w).translate(0, h / 2 - 0.04, 0), color, painted, lift);
  }

  /** A lidded box with bolts in its corners: junction boxes, control units, hatches. */
  unit(angle, x, [l, h, w], color, lid = color) {
    this.box(angle, x, [l, h, w], color);
    this.box(angle, x, [l * 0.8, 0.03, w * 0.8], lid, true, h);
    for (const i of [-1, 1]) for (const k of [-1, 1]) this.on(angle, x, bolt(0.022).translate(i * l * 0.33, 0, k * w * 0.33), STEEL, false, h + 0.03);
  }

  /** A band round the whole body, with a clamp bolt. */
  band(x, width, color, { lift = 0.03, painted = false, clamp = null } = {}) {
    const r = this.radius(x) + lift;
    this.add(lathe([[r - 0.05, -width / 2], [r, -width / 2], [r, width / 2], [r - 0.05, width / 2]], 32).translate(x, 0, 0), color, painted);
    if (clamp !== null) this.box(clamp, x, [width * 1.3, 0.07, 0.12], STEEL, false, lift);
  }

  bolts(x, count, size, lift = 0.03, from = 0) {
    for (let i = 0; i < count; i++) this.on(from + (i / count) * 360, x, bolt(size), STEEL, false, lift);
  }

  /** A pipe that follows the body. points: [x, angle, height off the body]; corners are rounded. */
  pipe(points, r, color, { painted = false, clips = 0 } = {}) {
    const path = [];
    for (let i = 0; i < points.length; i++) {
      const p = points[i], before = points[i - 1], after = points[i + 1];
      if (!before || !after) { path.push(p); continue; }
      const mix = (a, b, t) => a.map((v, k) => lerp(v, b[k], t));
      const cut = (q) => Math.min(0.45, 0.16 / (Math.hypot(q[0] - p[0], degToRad(q[1] - p[1]) * 0.7, q[2] - p[2]) || 1));
      const a = mix(p, before, cut(before)), b = mix(p, after, cut(after));
      path.push(a, mix(mix(a, p, 0.5), mix(p, b, 0.5), 0.5), b);
    }
    // Long runs round the body need points in between, or they cut across it.
    const curve = [];
    path.forEach((p, i) => {
      curve.push(this.point(p));
      const q = path[i + 1], steps = q ? Math.ceil(Math.abs(q[1] - p[1]) / 25) : 0;
      for (let k = 1; k < steps; k++) curve.push(this.point(p.map((v, j) => lerp(v, q[j], k / steps))));
    });
    this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(curve, false, 'centripetal'), curve.length * 3, r, 7), color, painted);
    for (let i = 0; i < clips; i++) {
      const longest = points.slice(1).reduce((best, p, k) => (Math.abs(p[0] - points[k][0]) > Math.abs(best[1][0] - best[0][0]) ? [points[k], p] : best), [points[0], points[1]]);
      const [x, angle, h] = longest[0].map((v, k) => lerp(v, longest[1][k], (i + 0.5) / clips));
      this.box(angle, x, [0.06, h + r * 1.25, r * 3], DARK, false);
    }
  }

  point([x, angle, height]) {
    const r = this.radius(x) + height, a = this.side * degToRad(angle);
    return new THREE.Vector3(x, r * Math.cos(a), r * Math.sin(a));
  }

  /** A ribbed hose through points in engine space (z towards the outer side). */
  hose(points, r, color = RUBBER, ribs = 9) {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, this.side * z)), false, 'centripetal');
    const rings = ribs * 4, geo = new THREE.TubeGeometry(curve, rings, r, 10), pos = geo.attributes.position, centre = new THREE.Vector3(), v = new THREE.Vector3();
    for (let i = 0; i <= rings; i++) {
      curve.getPointAt(i / rings, centre);
      const swell = [1, 1.12, 1, 0.86][i % 4];
      for (let k = 0; k <= 10; k++) { const n = i * 11 + k; v.fromBufferAttribute(pos, n).sub(centre).multiplyScalar(swell).add(centre); pos.setXYZ(n, v.x, v.y, v.z); }
    }
    geo.computeVertexNormals();
    this.add(geo, color, true);
    for (const t of [0.03, 0.97]) {
      const ring = new THREE.TorusGeometry(r * 1.08, r * 0.13, 5, 14);
      ring.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), curve.getTangentAt(t)));
      const at = curve.getPointAt(t);
      this.add(ring.translate(at.x, at.y, at.z), STEEL);
    }
  }

  /** A straight rod between two points in engine space (z towards the outer side). */
  rod([x0, y0, z0], [x1, y1, z1], r, color, painted = false, sides = 8) {
    const a = new THREE.Vector3(x0, y0, this.side * z0), b = new THREE.Vector3(x1, y1, this.side * z1), along = b.clone().sub(a);
    const geo = new THREE.CylinderGeometry(r, r, along.length(), sides);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.clone().normalize()));
    a.add(b).multiplyScalar(0.5);
    return this.add(geo.translate(a.x, a.y, a.z), color, painted);
  }

  /** A shape in engine space, moved to a place (z towards the outer side). */
  put([x, y, z], geo, color, painted = false) { return this.add(geo.translate(x, y, this.side * z), color, painted); }

  build() {
    const group = new THREE.Group();
    this.pieces.forEach((pieces, i) => {
      if (!pieces.length) return;
      const mesh = new THREE.Mesh(mergeGeometries(pieces), DRESS_MATERIALS[i]);
      if (i === 2 || i === 3) mesh.userData.noShadow = true;
      group.add(mesh);
      pieces.forEach((g) => g.dispose());
    });
    return group;
  }
}

/* ---------- Shapes ---------- */

/** A box with its edges knocked off. Small or thin ones are plain boxes: nobody can see the difference, and they cost a ninth as much. */
export const rounded = (l, h, w, r = 0.025) => (Math.min(l, h, w) < 0.09 || Math.max(l, h, w) < 0.3
  ? new THREE.BoxGeometry(l, h, w) : new RoundedBoxGeometry(l, h, w, 1, Math.min(r, l / 3, h / 3, w / 3)));
export const rivet = (r) => new THREE.OctahedronGeometry(r, 0);
export const bolt = (r) => new THREE.CylinderGeometry(r, r * 1.15, r * 1.2, 6).translate(0, r * 0.5, 0);
export const ringX = (r, tube, sides = 28, round = 7) => new THREE.TorusGeometry(r, tube, round, sides).rotateY(Math.PI / 2);
export const discX = (r, sides = 20) => new THREE.CircleGeometry(r, sides).rotateY(Math.PI / 2);
export const drumX = (r, l, sides = 22, open = false) => new THREE.CylinderGeometry(r, r, l, sides, 1, open).rotateZ(-Math.PI / 2);

/** A shape spun round X. profile: [radius, x] from back to front. */
export function lathe(profile, segments = 28) {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.001), y)), segments).rotateZ(-Math.PI / 2);
}

/**
 * A skin over a row of cross-sections along X: [x, half height, half width, squareness (2 round, 8 nearly square), y].
 * A section given twice makes a hard edge.
 */
export function loft(sections, segments = 36) {
  const pos = [], index = [];
  for (const [x, h, w, n = 2, y0 = 0] of sections) for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), p = 2 / n;
    pos.push(x, y0 + h * Math.sign(c) * Math.abs(c) ** p, w * Math.sign(s) * Math.abs(s) ** p);
  }
  const row = segments + 1;
  for (let j = 0; j + 1 < sections.length; j++) for (let i = 0; i < segments; i++) {
    const a = j * row + i, b = a + 1, c = a + row, d = c + 1;
    index.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** Slanted warning stripes on a face looking forward, width w (sideways) by height h. */
export function stripes(kit, x, y, w, h, count) {
  const pitch = w / count, lean = h * 0.6;
  for (let i = 0; i < count; i++) {
    const z = -w / 2 + pitch * i + lean / 2, half = pitch * 0.25;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([x, y - h / 2, z - half - lean / 2 + pitch / 4, x, y - h / 2, z + half - lean / 2 + pitch / 4,
      x, y + h / 2, z + half + lean / 2 + pitch / 4, x, y + h / 2, z - half + lean / 2 + pitch / 4], 3));
    geo.setIndex([0, 2, 1, 0, 3, 2]);
    geo.computeVertexNormals();
    kit.add(geo, 0x17150f, true);
  }
}

/** Someone in the seat, from the waist up. at: the seat. */
export function pilot(kit, [x, y, z], { suit, helmet, visor = 0x14232c, scarf = null, goggles = false }) {
  kit.put([x, y + 0.3, z], new THREE.CapsuleGeometry(0.2, 0.3, 4, 12).scale(0.85, 1, 1.15), suit, true);
  for (const s of [-1, 1]) {
    kit.rod([x + 0.02, y + 0.46, z + s * 0.24], [x + 0.2, y + 0.2, z + s * 0.32], 0.075, suit, true);
    kit.rod([x + 0.2, y + 0.2, z + s * 0.32], [x + 0.5, y + 0.26, z + s * 0.2], 0.06, suit, true);
    kit.put([x + 0.52, y + 0.27, z + s * 0.19], new THREE.SphereGeometry(0.075, 8, 6), 0x3a2417, true);
  }
  // A face, a helmet round the back and top of it, and a visor or a pair of goggles.
  const head = [x + 0.04, y + 0.78, z];
  kit.put([head[0] + 0.02, head[1] - 0.02, z], new THREE.SphereGeometry(0.155, 16, 12), 0xa8744e, true);
  kit.put(head, new THREE.SphereGeometry(0.2, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.62).rotateZ(0.5), helmet, true);
  if (goggles) for (const s of [-1, 1]) {
    kit.put([head[0] + 0.15, head[1] + 0.01, z + s * 0.068], ringX(0.052, 0.018, 14, 6), BRASS);
    kit.put([head[0] + 0.16, head[1] + 0.01, z + s * 0.068], discX(0.05, 14), 0x1a2a30);
  } else kit.put([head[0] + 0.005, head[1] + 0.0, z], new THREE.SphereGeometry(0.205, 22, 8, Math.PI * 0.62, Math.PI * 0.76, Math.PI * 0.36, Math.PI * 0.22), visor);
  if (scarf) for (const [i, k] of [[0, 0], [1, 0.09]]) kit.put([x - 0.32, y + 0.58 + k, z + 0.06 - i * 0.1], rounded(0.55, 0.03, 0.12).rotateZ(-0.18 - i * 0.15), scarf, true);
  if (scarf) kit.put([x, y + 0.58, z], new THREE.TorusGeometry(0.12, 0.05, 6, 14).rotateX(Math.PI / 2), scarf, true);
}

/** Fills in between a loft's sections, so that a hull is one sweep and not a row of cones. */
export function sweep(sections, steps = 5) {
  const curve = (k) => sections.map((s) => s[k] ?? (k === 3 ? 2 : 0));
  const cols = [0, 1, 2, 3, 4].map(curve), out = [];
  for (let i = 0; i + 1 < sections.length; i++) for (let j = 0; j < steps; j++) {
    const t = j / steps;
    out.push(cols.map((v, k) => {
      const [a, b, c, d] = [v[Math.max(0, i - 1)], v[i], v[i + 1], v[Math.min(v.length - 1, i + 2)]];
      const y = b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
      return k === 1 || k === 2 ? Math.max(0.005, y) : y;
    }));
  }
  out.push(cols.map((v) => v[v.length - 1]));
  return out;
}

/** A piece of skin lifted off a round body: from x0 to x1, and from angle a0 to a1 round it (degrees from the top, positive to the right). */
export function skin(radius, x0, x1, a0, a1, lift = 0.01, along = 6, round = 6) {
  const pos = [], index = [];
  for (let i = 0; i <= along; i++) for (let k = 0; k <= round; k++) {
    const x = x0 + (x1 - x0) * i / along, a = THREE.MathUtils.degToRad(a0 + (a1 - a0) * k / round), r = radius(x) + lift;
    pos.push(x, r * Math.cos(a), r * Math.sin(a));
  }
  for (let i = 0; i < along; i++) for (let k = 0; k < round; k++) {
    const a = i * (round + 1) + k, b = a + 1, c = a + round + 1, d = c + 1;
    index.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** A flat shape in the XY plane, width thick, centred on z. */
export const slab = (points, width, z = 0) => new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), { depth: width, bevelEnabled: false }).translate(0, 0, z - width / 2);

/** A bent tube through points. */
export const tube = (kit, points, r, color, painted = /** @type {boolean | string} */ (true), sides = 7) => kit.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, 'centripetal'), points.length * 5, r, sides), color, painted);
