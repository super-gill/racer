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
/** Shared by every engine: never freed. */
export const DRESS_MATERIALS = [metal, paint, glow, glass];
const FINISH = { false: 0, true: 1, glow: 2, glass: 3 };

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
      if (i > 1) mesh.userData.noShadow = true;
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

