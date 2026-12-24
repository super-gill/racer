/**
 * Engine dressing: what is built onto an engine. Intake structures, fuel tanks and surface detail (pipes, boxes,
 * bands, bolts: greebles), each in a maker's own voice:
 *
 *   garrison   rugged. Military surplus: an armoured dust separator, slab-sided tanks, lifting eyes, big bolts
 *   vellani    clean. Rings that take the air in stages, everything else hidden under one smooth cowl, tank and all
 *   deepcut    heavy plant. Drum filters on a dump truck's nose, hydraulic rams, rubber hoses, warning stripes
 *   backyard   agricultural. A tractor's radiator shell and air cleaner, a gas bottle for a tank, no two sides alike
 *   stock      plain. A strapped-on tank and the pipes it needs; the engine keeps its own intake
 *
 *   lab        a test rig, and coach, a 1930s coachbuilder: looks no part has yet (makerLooks.js)
 *
 * Looks only. Everything is built into the engine's own group, so it moves and rolls with the engine. Pieces are merged
 * into one mesh for each of a few shared materials and coloured by vertex, so a dressed engine costs a handful of draw calls.
 *
 * Engine space: +X forward, +Y up, +Z right. Angles are in degrees from the top of the engine towards its outer side
 * (90 = straight out, -90 = towards the other engine), so the two engines mirror.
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

export const STEEL = 0x8d8f90, DARK = 0x35322f, BLACK = 0x0b0a0a, RUBBER = 0x1b1a1a, CHROME = 0xdfe3e8, BRASS = 0xc9963a, COPPER = 0xb0643a;
const LAMP = 0xfff2c8, DUST = new THREE.Color(0x9a7a54);

/** Collects shapes and merges them. radius(x): the body's radius along it. wear: 0 to 1, how faded and dusty its paint is. */
export class Kit {
  constructor(side, radius, wear = 0) {
    this.wear = wear;
    this.side = side;
    this.radius = radius;
    this.pieces = DRESS_MATERIALS.map(() => /** @type {any[]} */ ([]));
    this.tint = 7;
  }

  /** Adds a shape already in engine space. */
  add(geo, color, painted = false) {
    if (!geo.index) geo.setIndex(Array.from({ length: geo.attributes.position.count }, (_, i) => i));
    geo.deleteAttribute('uv');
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

export const rounded = (l, h, w, r = 0.025) => new RoundedBoxGeometry(l, h, w, 1, Math.min(r, l / 3, h / 3, w / 3));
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

/* ---------- Intake structures ---------- */

const INTAKES = {
  /** An armoured box of dust-spinning tubes, as on desert helicopters, with a duct falling away behind it. */
  garrison(kit, { front, R, I, colors }) {
    const h = I * 1.16, w = I * 1.34, x0 = front - 0.95, x1 = front + 0.5;
    kit.add(loft([[x0 - 0.75, R * 1.04, R * 1.04, 2], [x0, h * 0.97, w * 0.97, 6], [x0, h, w, 7], [x1, h, w, 7], [x1, h, w, 7], [x1 + 0.05, h * 0.95, w * 0.96, 7], [x1 + 0.05, h * 0.95, w * 0.96, 7], [x1 - 0.1, h * 0.88, w * 0.9, 7]]), colors.base, true);
    kit.add(loft([[x1 - 0.09, h * 0.9, w * 0.92, 7], [x1 - 0.09, 0.01, 0.01, 2]]), 0x23231c, true);
    // The tubes: each spins the air and throws the grit out.
    const cols = 6, rows = 5, dz = (w * 1.72) / cols, dy = (h * 1.66) / rows, r = Math.min(dz, dy) * 0.42;
    for (let i = 0; i < cols; i++) for (let k = 0; k < rows; k++) {
      const y = (k - (rows - 1) / 2) * dy, z = (i - (cols - 1) / 2) * dz;
      kit.put([x1 - 0.02, y, z], new THREE.CylinderGeometry(r, r, 0.16, 10, 1, true).rotateZ(-Math.PI / 2), STEEL);
      kit.put([x1 - 0.05, y, z], discX(r, 10), BLACK, true);
      kit.put([x1 - 0.03, y, z], rounded(0.03, r * 1.8, 0.03).rotateX(0.7), STEEL);
      kit.put([x1 - 0.03, y, z], rounded(0.03, r * 1.8, 0.03).rotateX(0.7 + Math.PI / 2), STEEL);
    }
    // Straps of armour round it, bolted through, and plates on the corners.
    for (const x of [x0 + 0.16, x1 - 0.2]) {
      kit.add(loft([[x - 0.08, h * 1.035, w * 1.035, 7], [x + 0.08, h * 1.035, w * 1.035, 7]]), colors.dark, true);
      for (const y of [-0.62, 0, 0.62]) for (const s of [-1, 1]) kit.put([x, y * h, s * w * 1.035], bolt(0.035).rotateX(s * Math.PI / 2), STEEL);
      for (const z of [-0.65, -0.22, 0.22, 0.65]) kit.put([x, h * 1.035, z * w], bolt(0.035), STEEL);
    }
    // On the roof: a hatch for the filters, lifting eyes, and the fan that blows the grit overboard.
    kit.put([(x0 + x1) / 2, h * 1.02, 0], rounded(0.62, 0.07, w * 0.95), colors.base, true);
    for (const z of [-0.36, 0.36]) kit.put([(x0 + x1) / 2, h * 1.02 + 0.05, z * w], rounded(0.2, 0.05, 0.05), STEEL);
    for (const z of [-0.8, 0.8]) kit.put([x0 + 0.16, h * 1.1, z * w], new THREE.TorusGeometry(0.085, 0.028, 6, 12), STEEL);
    const fan = [(x0 + x1) / 2 - 0.05, -h * 0.1, w * 1.0];
    kit.put([fan[0], fan[1], fan[2] + 0.07], new THREE.CylinderGeometry(0.3, 0.34, 0.2, 16).rotateX(Math.PI / 2), colors.dark, true);
    kit.put([fan[0], fan[1], fan[2] + 0.175], new THREE.CircleGeometry(0.23, 14).rotateY(kit.side > 0 ? 0 : Math.PI), BLACK, true);
    for (const a of [0, 1.05, 2.1]) kit.put([fan[0], fan[1], fan[2] + 0.19], rounded(0.46, 0.04, 0.02).rotateZ(a), STEEL);
    // White recognition band.
    kit.add(loft([[x0 + 0.34, h * 1.012, w * 1.012, 7], [x0 + 0.46, h * 1.012, w * 1.012, 7]]), 0xd8d2b8, true);
  },

  /** Three rings, one inside another, each taking a slice of the air, over a cowl that hides the tank. */
  vellani(kit, { front, R, I, room, long, colors }) {
    const back = room + 0.05, fat = I * 1.27;
    // The cowl: swells out of the body, and is the outer ring. A thin one inside it, a small one ahead.
    kit.add(lathe([[R * 1.0, back - 0.12], [R * 1.08, back + 0.12], [fat * 0.9, lerp(back, front, 0.42)], [fat * 0.985, lerp(back, front, 0.66)], [fat, front - 0.42], [fat * 0.985, front - 0.25], [fat * 0.95, front - 0.12]], 44), colors.base, true);
    const lip = (r, x, thick) => kit.add(lathe([[r, x - thick * 2.2], [r * 1.0, x - thick], [r - thick * 0.35, x - thick * 0.2], [r - thick, x], [r - thick * 1.6, x - thick * 0.3], [r - thick * 1.9, x - thick * 1.4], [r - thick * 1.9, x - thick * 5]], 44), CHROME);
    lip(fat * 0.965, front, 0.075);
    kit.add(lathe([[I * 0.95, front - 0.3], [I * 1.02, front], [I * 1.0, front + 0.22]], 40), colors.accent, true);
    lip(I * 1.01, front + 0.38, 0.05);
    kit.add(lathe([[I * 0.56, front - 0.2], [I * 0.66, front + 0.3], [I * 0.65, front + 0.55]], 36), colors.base, true);
    lip(I * 0.655, front + 0.72, 0.045);
    kit.put([front - 0.32, 0, 0], discX(fat * 0.93, 36), BLACK, true);
    // One long spike down the middle, and blades holding the rings in line.
    kit.add(lathe([[I * 0.3, front - 0.3], [I * 0.3, front + 0.45], [I * 0.2, front + 0.95], [0.012, front + 1.65]], 24), CHROME);
    for (let i = 0; i < 6; i++) {
      const vane = rounded(0.4, fat * 0.66, 0.028, 0.01).translate(front - 0.16, fat * 0.55, 0).rotateX((i / 6) * Math.PI * 2 + Math.PI / 6);
      kit.add(vane, STEEL);
    }
    // A single bright line where the cowl meets the engine, one flush filler and a slim sight glass: the tank is inside.
    kit.add(ringX(R * 1.045, 0.022, 44), CHROME).translate(back - 0.02, 0, 0);
    kit.add(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 20).translate(front - 0.72, fat * 0.985, 0).rotateX(kit.side * -0.55), CHROME);
    kit.add(rounded(0.62 * long, 0.03, 0.05).translate(front - 0.72, fat * 0.995, 0).rotateX(kit.side * -0.95), 0xffb347, true);
  },

  /** Two drum filters on the nose of a dump truck. */
  deepcut(kit, { front, R, I, colors }) {
    const h = I * 1.02, w = I * 1.12, x0 = front - 0.62, x1 = front + 0.5, yellow = colors.base;
    kit.add(loft([[x0 - 0.3, R * 1.05, R * 1.05, 2], [x0, h, w, 5], [x0, h, w, 7], [x1, h, w, 7], [x1, h, w, 7], [x1, h * 0.86, w * 0.88, 7], [x1, h * 0.86, w * 0.88, 7], [x1 - 0.2, h * 0.84, w * 0.86, 7]]), yellow, true);
    kit.put([x1 - 0.18, 0, 0], new THREE.PlaneGeometry(w * 1.75, h * 1.72).rotateY(Math.PI / 2), BLACK, true);
    for (let i = 0; i < 7; i++) kit.put([x1 - 0.06, 0, (i - 3) * w * 0.25], rounded(0.12, h * 1.72, 0.07), 0x2b2926, true);
    // Bumper with stripes, on two stout arms, and work lights over it.
    kit.put([x1 + 0.2, -h * 0.86, 0], rounded(0.16, 0.34, w * 2.15, 0.03), yellow, true);
    stripes(kit, x1 + 0.285, -h * 0.86, w * 2.0, 0.3, 7);
    for (const z of [-0.6, 0.6]) kit.put([x1 + 0.05, -h * 0.86, z * w], rounded(0.3, 0.2, 0.16), DARK);
    for (const z of [-0.92, 0.92]) {
      kit.put([x1 + 0.08, h * 0.66, z * w], new THREE.CylinderGeometry(0.15, 0.12, 0.16, 14).rotateZ(-Math.PI / 2), 0x1f1d1a, true);
      kit.put([x1 + 0.165, h * 0.66, z * w], discX(0.125, 14), LAMP, 'glow');
    }
    // The drums, on saddles, ribbed, with mesh over their mouths and hoses down into the box.
    const r = I * 0.5, y = h + r * 0.98, long = 1.35, mid = (x0 + x1) / 2 + 0.02;
    for (const s of [-1, 1]) {
      const z = s * r * 1.12;
      kit.put([mid, y, z], drumX(r * 0.92, long, 24), yellow, true);
      for (let i = 0; i < 7; i++) kit.put([mid - long * 0.4 + (i / 6) * long * 0.62, y, z], ringX(r * 0.93, 0.035, 24, 5), 0x3a372f, true);
      kit.put([mid + long / 2, y, z], ringX(r * 0.93, 0.06, 24), DARK);
      kit.put([mid + long / 2 + 0.005, y, z], discX(r * 0.9, 24), BLACK, true);
      for (const k of [0.3, 0.55, 0.78]) kit.put([mid + long / 2 + 0.03, y, z], ringX(r * k, 0.016, 20, 4), STEEL);
      for (const a of [0, Math.PI / 4, Math.PI / 2, 3 * Math.PI / 4]) kit.put([mid + long / 2 + 0.035, y, z], rounded(0.03, r * 1.84, 0.03).rotateX(a), STEEL);
      kit.put([mid - long / 2 - 0.02, y, z], new THREE.SphereGeometry(r * 0.88, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.4, 1).rotateZ(Math.PI / 2), yellow, true);
      for (const x of [-0.4, 0.4]) kit.put([mid + x, h + 0.08, z], rounded(0.14, 0.3, r * 1.3), DARK);
      kit.hose([[mid - 0.25, y - 0.05, z + s * r * 0.85], [mid - 0.25, y - r * 0.5, z + s * r * 1.35], [mid - 0.25, h * 0.45, w + 0.17].map((v, i) => (i === 2 ? s * v : v)), [mid - 0.25, h * 0.05, s * w * 0.97]], 0.15);
    }
  },

  /** A radiator shell off a tractor. One engine has the tractor's air cleaner, the other made do with an oil drum. */
  backyard(kit, { front, R, I, colors }) {
    const h = I * 1.2, w = I * 1.12, x0 = front - 0.62, x1 = front + 0.48, up = I * 0.12, left = kit.side < 0;
    const shell = left ? 0x4d6b38 : 0x9a3320;
    kit.add(loft([[x0 - 0.35, R * 1.04, R * 1.04, 2], [x0, h * 0.95, w * 0.95, 3, up], [x0, h * 0.98, w * 0.98, 3.4, up], [x1 - 0.12, h, w, 3.6, up], [x1, h * 0.94, w * 0.93, 3.6, up], [x1, h * 0.94, w * 0.93, 3.6, up], [x1, h * 0.84, w * 0.8, 3.6, up], [x1 - 0.14, h * 0.82, w * 0.78, 3.6, up]]), shell, true);
    kit.add(loft([[x1 - 0.12, h * 0.85, w * 0.81, 3.6, up], [x1 - 0.12, 0.01, 0.01, 2, up]]), BLACK, true);
    // Slats, some of them bent, one missing.
    for (let i = 0; i < 9; i++) {
      if (i === (left ? 6 : 2)) continue;
      const z = (i - 4) * w * 0.185, tall = h * 1.66 * Math.sqrt(1 - (Math.abs(i - 4) / 5.6) ** 3);
      kit.put([x1 - 0.05, up, z], rounded(0.05, tall, 0.05).rotateX(((i * 7) % 5 - 2) * 0.018), i % 4 === 1 ? 0x8a4b2a : 0xb9ad92, i % 4 === 1);
    }
    kit.put([x1 + 0.01, up + h * 0.89, 0], rounded(0.05, 0.12, 0.4), 0xb9ad92);
    for (const z of [-1, 1]) {
      if (z > 0 && left) { kit.put([x1 - 0.15, up + h * 0.45, z * (w + 0.12)], new THREE.TorusGeometry(0.17, 0.03, 6, 16).rotateY(Math.PI / 2), 0x8a4b2a, true); continue; }   // the lamp fell out
      kit.put([x1 - 0.2, up + h * 0.45, z * (w + 0.12)], new THREE.SphereGeometry(0.19, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateZ(Math.PI / 2), 0xb9ad92);
      kit.put([x1 - 0.19, up + h * 0.45, z * (w + 0.12)], discX(0.17, 14), LAMP, 'glow');
    }
    const roof = up + h * 0.97, mid = (x0 + x1) / 2;
    if (left) {
      // Air cleaner: a canister, a jar to catch the dust, and a mushroom on top. Leaning, and stayed with a rod.
      const lean = (geo) => geo.rotateX(kit.side * 0.16), at = [mid + 0.02, roof - 0.04, 0.2];
      kit.put(at, lean(new THREE.CylinderGeometry(0.27, 0.3, 0.72, 18).translate(0, 0.36, 0)), 0x4d6b38, true);
      for (const y of [0.14, 0.58]) kit.put(at, lean(new THREE.TorusGeometry(0.29, 0.025, 5, 20).rotateX(Math.PI / 2).translate(0, y, 0)), STEEL);
      kit.put(at, lean(new THREE.CylinderGeometry(0.1, 0.1, 0.16, 12).translate(0, 0.8, 0)), DARK);
      kit.put(at, lean(new THREE.CylinderGeometry(0.2, 0.17, 0.2, 16).translate(0, 0.96, 0)), 0x9fc7c0);
      kit.put(at, lean(new THREE.SphereGeometry(0.29, 18, 7, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.6, 1).translate(0, 1.07, 0)), 0x9a3320, true);
      kit.rod([mid - 0.85, R * 0.95, 0.1], [mid - 0.1, roof + 0.55, 0.12], 0.025, 0x8a4b2a, true);
      kit.hose([[mid - 0.2, roof + 0.3, 0.05], [mid - 0.6, roof + 0.28, -0.12], [mid - 0.78, R * 1.35, -0.3], [mid - 0.75, R * 0.85, -0.4]], 0.11);
    } else {
      // Half an oil drum on its side with chicken wire over the end, and a smokestack with a flap.
      const r = 0.42, y = roof + r * 0.82, long = 1.15;
      kit.put([mid + 0.1, y, 0.02], drumX(r, long, 22, true), 0x3d6f8e, true);
      for (const x of [-0.5, -0.17, 0.17, 0.5]) kit.put([mid + 0.1 + x * long, y, 0.02], ringX(r, 0.028, 22, 5), x === 0.17 ? 0x8a4b2a : 0x3d6f8e, true);
      kit.put([mid + 0.1 + long * 0.3, y, 0.02], discX(r * 0.98, 20), BLACK, true);
      kit.put([mid + 0.1 - long * 0.48, y, 0.02], discX(r * 0.98, 20), 0x8a4b2a, true);
      for (let k = -3; k <= 3; k++) {
        const o = k * r * 0.27, span = 2 * Math.sqrt(r * r - o * o);
        kit.put([mid + 0.1 + long / 2, y, 0.02], new THREE.CylinderGeometry(0.01, 0.01, span, 4).rotateX(Math.PI / 4).translate(0, o * 0.7, o * 0.7), STEEL);
        kit.put([mid + 0.1 + long / 2, y, 0.02], new THREE.CylinderGeometry(0.01, 0.01, span, 4).rotateX(-Math.PI / 4).translate(0, o * 0.7, -o * 0.7), STEEL);
      }
      for (const x of [-0.3, 0.42]) kit.put([mid + x, y, 0.02], new THREE.TorusGeometry(r + 0.035, 0.03, 5, 22, Math.PI).rotateY(Math.PI / 2), 0xd98a1f, true);   // ratchet straps
      kit.hose([[mid - 0.45, y - 0.1, -0.1], [mid - 0.8, y - 0.15, -0.15], [mid - 0.95, R * 1.3, -0.25], [mid - 0.95, R * 0.8, -0.3]], 0.13);
    }
  },
  /** A test rig: small mouths in a bare cage, and a charged screen across the main one to pull the dust out. */
  lab(kit, { front, R, I }) {
    const r = I * 1.42, x0 = front - 0.85, x1 = front + 0.55, ti = 0xa7a49c, carbon = 0x1d1f22;
    kit.add(lathe([[R * 1.04, x0 - 0.35], [I * 1.02, front - 0.3], [I * 1.05, x1 - 0.1], [I * 0.98, x1], [I * 0.9, x1 - 0.12], [I * 0.88, front - 0.2]], 40), ti);
    kit.put([x1 - 0.2, 0, 0], discX(I * 0.92, 32), 0x062a33, true);
    // The screen: glowing wires.
    for (let k = -4; k <= 4; k++) { const o = k * I * 0.2, span = 2 * Math.sqrt((I * 0.9) ** 2 - o * o); kit.put([x1 - 0.12, 0, o], new THREE.CylinderGeometry(0.012, 0.012, span, 4), 0x59f0ff, 'glow'); }
    kit.put([x1 - 0.1, 0, 0], ringX(I * 0.92, 0.028, 40, 6), 0x59f0ff, 'glow');
    // The cage: three hoops and zigzag tubes between them.
    const hoops = [x0, (x0 + x1) / 2, x1];
    for (const x of hoops) kit.put([x, 0, 0], ringX(r, 0.035, 36, 7), ti);
    const at = (x, a) => [x, r * Math.cos(a), r * Math.sin(a)], n = 8;
    for (let i = 0; i < n; i++) for (const j of [0, 1]) {
      const a = (i / n) * Math.PI * 2, b = ((i + (j ? -0.5 : 0.5)) / n) * Math.PI * 2, c = ((i + (j ? 0.5 : 1.5)) / n - (j ? 0 : 0.5 / n * 2)) * Math.PI * 2;
      kit.rod(at(hoops[j], j ? a + Math.PI / n : a), at(hoops[j + 1], j ? b + Math.PI / n : b), 0.022, ti, false, 6);
      kit.rod(at(hoops[j], j ? a + Math.PI / n : a), at(hoops[j + 1], j ? c + Math.PI / n : a - Math.PI / n), 0.022, ti, false, 6);
    }
    // Second stage: carbon ducts between the cage and the mouth, each with its own little screen.
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8, y = (r + I) / 2, tube = (r - I) * 0.52;
      kit.add(new THREE.CylinderGeometry(tube, tube * 0.8, 1.0, 14, 1, true).rotateZ(-Math.PI / 2).translate(x1 - 0.55, y, 0).rotateX(a), carbon, true);
      kit.add(ringX(tube, 0.015, 14, 5).translate(x1 - 0.05, y, 0).rotateX(a), i % 4 ? ti : 0xff7a1c, i % 4 === 0);
    }
    // A probe out in clean air, striped.
    for (let i = 0; i < 6; i++) kit.put([x1 + 0.1 + i * 0.2, 0, 0], drumX(0.032, 0.2, 8), i % 2 ? 0xf2efe6 : 0xd2301e, true);
    kit.add(new THREE.ConeGeometry(I * 0.28, 0.5, 20).rotateZ(-Math.PI / 2).translate(x1 - 0.1, 0, 0), carbon, true);
  },

  /** A streamliner's nose: a polished cowl with a waterfall grille and a bright bullet in the middle. */
  coach(kit, { front, R, I, room, colors }) {
    const back = Math.min(room + 0.1, front - 1.3), fat = I * 1.24, x1 = front + 0.32, alloy = 0xd4d7da;
    kit.add(lathe([[R * 1.0, back - 0.25], [R * 1.06, back + 0.05], [fat * 0.92, lerp(back, x1, 0.38)], [fat, lerp(back, x1, 0.7)], [fat * 0.97, x1 - 0.12], [fat * 0.9, x1], [fat * 0.82, x1 - 0.04], [fat * 0.8, x1 - 0.3]], 44), alloy);
    kit.put([x1 - 0.28, 0, 0], discX(fat * 0.82, 32), BLACK, true);
    // Fins curving back from the bullet to the rim, like a wireless set or a railcar.
    for (let i = 0; i < 26; i++) kit.add(rounded(0.2, fat * 0.56, 0.03, 0.008).rotateZ(0.5).translate(x1 + 0.02, fat * 0.54, 0).rotateX((i / 26) * Math.PI * 2), i % 2 ? BRASS : alloy);
    kit.add(lathe([[I * 0.36, x1 - 0.1], [I * 0.36, x1 + 0.25], [I * 0.27, x1 + 0.55], [I * 0.1, x1 + 0.78], [0, x1 + 0.82]], 28), alloy);
    kit.put([x1 + 0.2, 0, 0], ringX(I * 0.365, 0.02, 28, 6), BRASS);
    // Rivets in rows, a raised seam on top running into a small fin, and a second, slatted mouth on each side.
    for (const k of [0.3, 0.72]) {
      const x = lerp(back, x1, k), r = k < 0.5 ? fat * 0.87 : fat;
      for (let i = 0; i < 30; i++) kit.add(new THREE.SphereGeometry(0.02, 5, 3).translate(x, r, 0).rotateX((i / 30) * Math.PI * 2), alloy);
    }
    kit.add(rounded((x1 - back) * 0.5, 0.14, 0.05, 0.02).translate(lerp(back, x1, 0.67), fat * 0.99, 0), BRASS);
    for (const a of [62, -62, 118, -118]) for (let i = 0; i < 6; i++) kit.add(rounded(0.05, 0.07, 0.36, 0.02).rotateZ(0.5).translate(x1 - 0.42 - i * 0.12, fat * 0.985, 0).rotateX(degToRad(a)), alloy);
  },
};

/** Where each structure's mouth is: [ahead of the engine's lip, half height, half width, squareness, up], the last four in intake radii. */
const MOUTHS = { garrison: [0.62, 1.04, 1.2, 7, 0], vellani: [0.03, 1.2, 1.2, 2, 0], deepcut: [0.56, 0.9, 0.98, 7, 0], backyard: [0.54, 1.02, 0.92, 3.6, 0.12], lab: [0.6, 1.4, 1.4, 2, 0], coach: [0.36, 1.0, 1.0, 2, 0] };

/** A debris screen: a frame and a grid of bars bolted over a structure's mouth. */
function screenOver(kit, look, { front, I }) {
  const [ahead, h, w, n, up] = MOUTHS[look], x = front + ahead, H = h * I, W = w * I;
  kit.add(loft([[x - 0.05, H * 1.03, W * 1.03, n, up * I], [x + 0.05, H * 1.03, W * 1.03, n, up * I], [x + 0.05, H * 0.95, W * 0.95, n, up * I], [x - 0.05, H * 0.95, W * 0.95, n, up * I]]), DARK);
  const half = (k) => (1 - Math.abs(k) ** n) ** (1 / n);
  for (const k of [-0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75]) {
    kit.put([x, up * I, k * W], new THREE.CylinderGeometry(0.02, 0.02, 2 * H * half(k), 5), STEEL);
    kit.put([x, up * I + k * H, 0], new THREE.CylinderGeometry(0.02, 0.02, 2 * W * half(k), 5).rotateX(Math.PI / 2), STEEL);
  }
}

/** Brass trumpets poking out of the grille. */
function trumpets(kit, { front, I }) {
  for (const [y, z] of [[0.62, -0.3], [0.62, 0.3], [0.12, -0.5], [0.12, 0], [0.12, 0.5], [-0.4, -0.3], [-0.4, 0.3]]) {
    kit.put([front + 0.55, y * I, z * I], lathe([[I * 0.09, -0.35], [I * 0.1, 0.05], [I * 0.15, 0.25], [I * 0.25, 0.36]], 14), BRASS);
    kit.put([front + 0.6, y * I, z * I], discX(I * 0.12, 12), BLACK, true);
  }
}

/* ---------- Tanks: one an engine, on its inner side, where they can be seen from the seat ---------- */

const TANKS = {
  garrison(kit, { from, to, R, long, fat, colors }) {
    const l = Math.min(2.1 * long, to - from), x = (from + to) / 2, d = 0.42 * fat, tall = R * 1.15 * fat;
    kit.on(-98, x, rounded(l, d, tall, 0.09).translate(0, d / 2 + 0.03, 0), colors.base, true);
    // Pressed cross ribs on the face, as on a fuel can, straps, and a big cap.
    for (const s of [-1, 1]) kit.on(-98, x, rounded(l * 0.34, 0.04, 0.07).rotateY(s * 0.75), colors.dark, true, d + 0.03);
    for (const s of [-0.36, 0.36]) {
      kit.on(-98, x + s * l, rounded(0.11, 0.05, tall * 1.04).translate(0, d + 0.03, 0), STEEL);
      for (const z of [-0.52, 0.52]) kit.on(-98, x + s * l, rounded(0.11, d + 0.08, 0.04).translate(0, d / 2, z * tall), STEEL);
    }
    kit.on(-98, x + l * 0.24, new THREE.CylinderGeometry(0.11, 0.11, 0.12, 12).rotateX(kit.side * Math.PI / 2).translate(0, d * 0.55, kit.side * (tall / 2 + 0.05)), DARK);
  },
  /** Inside the cowl behind the rings, or on another maker's intake a slim blister of its own. */
  vellani(kit, { from, to, R, long, fat, cowl, colors }) {
    if (cowl) return;
    const l = Math.min(2.2 * long, to - from), x = (from + to) / 2, r = R * 0.38 * fat;
    kit.on(-98, x, lathe([[0, -l / 2], [r * 0.5, -l * 0.42], [r, -l * 0.12], [r * 0.96, l * 0.2], [r * 0.5, l * 0.44], [0, l / 2]], 26).scale(1, 0.85, 1.3).translate(0, r * 0.45, 0), colors.base, true);
    kit.on(-84, x + l * 0.08, new THREE.CylinderGeometry(0.07, 0.07, 0.04, 16).translate(0, r * 1.27, 0), CHROME);
  },
  deepcut(kit, { from, to, R, long, fat, colors }) {
    const l = Math.min(2.3 * long, to - from), x = (from + to) / 2, r = R * 0.4 * fat;
    kit.on(-100, x, drumX(r, l * 0.94, 20).translate(0, r + 0.08, 0), 0x2b2926, true);
    for (const s of [-1, 1]) kit.on(-100, x + s * l * 0.47, new THREE.SphereGeometry(r, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.35, 1).rotateZ(-s * Math.PI / 2).translate(0, r + 0.08, 0), colors.base, true);
    for (const s of [-0.3, 0.3]) {
      kit.on(-100, x + s * l, drumX(r + 0.025, 0.12, 20, true).translate(0, r + 0.08, 0), colors.base, true);
      kit.on(-100, x + s * l, rounded(0.2, 0.2, r * 1.5), DARK);
    }
    // A step along it, with grip holes.
    kit.on(-70, x, rounded(l * 0.5, 0.05, 0.2).translate(0, r * 1.5, 0), STEEL);
    kit.on(-100, x, new THREE.CylinderGeometry(0.1, 0.1, 0.12, 12).translate(0, r * 2 + 0.12, 0), 0xc0281e, true);
  },
  backyard(kit, { from, to, R, long, fat }) {
    const l = Math.min(1.75 * long, to - from), left = kit.side < 0, x = (from + to) / 2, r = R * 0.42 * fat;
    // A gas bottle on one side, a milk churn on the other.
    if (left) {
      kit.on(-97, x, new THREE.CapsuleGeometry(r, l - 2 * r, 6, 18).rotateZ(Math.PI / 2).translate(0, r + 0.05, 0), 0xc9582a, true);
      kit.on(-97, x + l / 2 + 0.05, new THREE.CylinderGeometry(0.07, 0.07, 0.16, 10).rotateZ(Math.PI / 2).translate(0, r + 0.05, 0), BRASS);
      kit.on(-97, x + l / 2 + 0.02, new THREE.TorusGeometry(r * 0.62, 0.025, 5, 16).rotateY(Math.PI / 2).translate(0, r + 0.05, 0), 0xc9582a, true);
    } else {
      const churn = [[r * 0.95, -l / 2], [r * 1.05, -l * 0.46], [r * 1.05, l * 0.14], [r * 0.6, l * 0.3], [r * 0.6, l * 0.4], [r * 0.78, l * 0.42], [r * 0.78, l * 0.5], [0, l * 0.5]];
      kit.on(-97, x, lathe(churn, 20).translate(0, r + 0.05, 0), 0xa9aca8);
      kit.on(-97, x - l / 2, discX(r * 0.95).translate(0, r + 0.05, 0), 0xa9aca8);
      for (const k of [-0.3, 0]) kit.on(-97, x + k * l, ringX(r * 1.05, 0.02, 20, 5).translate(0, r + 0.05, 0), 0xa9aca8);
    }
    for (const [k, color] of [[-0.34, 0xd98a1f], [0.08, 0x3a6ea5]]) {
      kit.on(-97, x + k * l, drumX(r + 0.045, 0.09, 18, true).translate(0, r + 0.05, 0), color, true);
      kit.on(-97, x + k * l, rounded(0.13, 0.09, 0.14).translate(0, 2 * r + 0.1, 0), STEEL);
    }
  },
  lab(kit, { from, to, R, fat }) {
    // Three foil-wrapped spheres in a rack.
    const x = (from + to) / 2, r = R * 0.47 * fat;
    for (const i of [-1, 0, 1]) {
      const ball = new THREE.IcosahedronGeometry(r, 1).translate(0, r + 0.09, 0);
      ball.computeVertexNormals();
      kit.on(-98, x + i * r * 2.12, ball, 0xd8a02c);
      kit.on(-98, x + i * r * 2.12, ringX(r * 1.02, 0.02, 20, 5).translate(0, r + 0.09, 0), STEEL);
    }
    for (const z of [-0.8, 0.8]) kit.on(-98, x, drumX(0.025, r * 6.6, 6).translate(0, r + 0.09, z * r * 1.28), 0xa7a49c);
    kit.on(-98, x, drumX(0.03, r * 6, 6).translate(0, 2 * r + 0.12, 0), 0xd2301e, true);
  },
  coach(kit, { from, to, R, long, fat }) {
    const l = Math.min(2.4 * long, to - from + 0.2), x = (from + to) / 2, r = R * 0.42 * fat;
    kit.on(-98, x, lathe([[0, -l / 2], [r * 0.35, -l * 0.4], [r * 0.8, -l * 0.12], [r, l * 0.16], [r * 0.85, l * 0.36], [r * 0.45, l * 0.47], [0, l / 2]], 26).translate(0, r + 0.05, 0), 0xd4d7da);
    for (const s of [-0.08, 0.26]) {
      kit.on(-98, x + s * l, drumX(r * 1.0, 0.1, 22, true).translate(0, r + 0.05, 0), 0x6b3a1e, true);
      kit.on(-98, x + s * l, rounded(0.14, 0.03, 0.1).translate(0, 2 * r + 0.05, 0), BRASS);
    }
    kit.on(-80, x + l * 0.1, new THREE.CylinderGeometry(0.09, 0.1, 0.1, 16).translate(0, 2 * r, 0), BRASS);
  },
  stock(kit, { from, to, R, long, fat, colors }) {
    const l = Math.min(1.8 * long, to - from), x = (from + to) / 2, r = R * 0.36 * fat;
    kit.on(-98, x, new THREE.CapsuleGeometry(r, l - 2 * r, 6, 18).rotateZ(Math.PI / 2).translate(0, r + 0.05, 0), colors.base, true);
    for (const s of [-0.24, 0.24]) {
      kit.on(-98, x + s * l, drumX(r + 0.015, 0.08, 18, true).translate(0, r + 0.05, 0), STEEL);
      kit.on(-98, x + s * l, rounded(0.12, 0.16, r * 1.1), DARK);
    }
    kit.on(-98, x + l * 0.02, new THREE.CylinderGeometry(0.075, 0.075, 0.08, 12).translate(0, 2 * r + 0.07, 0), CHROME);
  },
};

/* ---------- Surface detail ---------- */

const DETAIL = {
  garrison(kit, { tail, from, to, room, front, topFrom, colors }) {
    // Doubled bands and big bolts, heavy boxes, and armoured conduit.
    for (const x of [from - 0.02, to + 0.1]) { kit.band(x, 0.13, colors.dark, { painted: true, clamp: -20 }); kit.bolts(x, 14, 0.032, 0.03, 12); }
    kit.unit(-28, lerp(from, to, 0.72), [0.62, 0.2, 0.34], colors.dark, colors.base);
    kit.unit(-30, lerp(from, to, 0.3), [0.4, 0.16, 0.3], 0x3c3f36);
    kit.on(4, lerp(topFrom, to, 0.62), drumX(0.15, 0.62, 14).translate(0, 0.16, 0), 0x3c3f36, true);
    for (const s of [-0.2, 0.2]) kit.box(4, lerp(topFrom, to, 0.62) + s, [0.08, 0.2, 0.34], STEEL, false);
    for (const [i, a] of [-52, -59, -66].entries()) kit.pipe([[from - 0.1 - i * 0.05, a - 60, 0.05], [from - 0.1 - i * 0.05, a, 0.06], [to + 0.25, a, 0.06]], 0.032, i === 1 ? COPPER : STEEL, { clips: 3 });
    kit.pipe([[tail + 0.1, 178, 0.06], [to, 178, 0.06], [to, 215, 0.05]], 0.055, STEEL, { clips: 4 });
    kit.unit(178, lerp(from, to, 0.5), [0.9, 0.22, 0.42], colors.dark);
  },
  vellani(kit, { tail, from, room, R }) {
    // Next to nothing: one bright line down the inner side, and a hoop at each end.
    kit.band(tail + 0.12, 0.05, CHROME, { lift: 0.02 });
    for (const a of [-86, -94]) kit.pipe([[tail + 0.12, a, 0.03], [room + 0.25, a, 0.035]], 0.02, a === -86 ? CHROME : BRASS);
    for (const x of [lerp(tail, room, 0.3), lerp(tail, room, 0.55)]) kit.box(-90, x, [0.05, 0.06, 0.2], CHROME, false);
    kit.box(180, lerp(from, room, 0.4), [0.8, 0.07, 0.2], CHROME, false);
  },
  deepcut(kit, { tail, from, to, front, colors }) {
    // A handrail along the top, for whoever changes the filters.
    kit.pipe([[front - 2.3, -4, 0.02], [front - 2.3, -4, 0.34], [front - 0.95, -4, 0.34], [front - 0.95, -4, 0.02]], 0.028, colors.base, { painted: true });
    // Rams, valve blocks and rubber hoses, with yellow over everything that is not a moving part.
    for (const x of [from - 0.04, to + 0.05]) { kit.band(x, 0.16, 0x2b2926, { painted: true, lift: 0.05 }); kit.bolts(x, 12, 0.04, 0.05, 15); }
    for (const a of [-20, -36]) {
      kit.on(a, lerp(from, to, 0.35), drumX(0.085, 0.85, 12).translate(0, 0.14, 0), colors.base, true);
      kit.on(a, lerp(from, to, 0.35) + 0.65, drumX(0.045, 0.6, 10).translate(0, 0.14, 0), CHROME);
      for (const dx of [-0.46, 0.95]) kit.box(a, lerp(from, to, 0.35) + dx, [0.12, 0.2, 0.14], DARK, false);
    }
    kit.unit(-55, lerp(from, to, 0.78), [0.5, 0.24, 0.3], 0x2b2926, colors.base);
    for (const i of [0, 1, 2]) kit.pipe([[lerp(from, to, 0.78) - 0.16 + i * 0.16, -62, 0.2], [lerp(from, to, 0.78) - 0.16 + i * 0.16, -62, 0.3], [lerp(from, to, 0.55) - i * 0.16, -44, 0.16], [from + 0.1 - i * 0.05, -46, 0.03]], 0.035, RUBBER, { painted: true });
    // Cooler fins underneath.
    for (let i = 0; i < 9; i++) kit.box(180, lerp(from, to, 0.15 + i * 0.075), [0.05, 0.26, 0.75], 0x2b2926);
    kit.pipe([[tail + 0.1, 205, 0.09], [to, 205, 0.09]], 0.07, STEEL, { clips: 3 });
  },
  backyard(kit, { tail, from, to, R }) {
    const left = kit.side < 0;
    // Patches, odd pipes, a coil of wire, a gauge, and jubilee clips holding it all.
    kit.band(from, 0.1, 0x8a4b2a, { painted: true, clamp: -35 });
    kit.band(to + 0.02, 0.07, STEEL, { clamp: left ? -10 : -60 });
    kit.on(-32, lerp(from, to, 0.62), rounded(0.62, 0.03, 0.42).rotateY(0.12), 0x8a4b2a, true, 0.005);
    for (const [i, k] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) kit.on(-32, lerp(from, to, 0.62), bolt(0.026).translate(i * 0.25, 0, k * 0.15), STEEL, false, 0.02);
    kit.pipe([[from + 0.1, -128, 0.05], [from + 0.1, -50, 0.09], [lerp(from, to, 0.45), -50, 0.09], [lerp(from, to, 0.45), -18, 0.1], [to + 0.2, -18, 0.08]], 0.045, COPPER, { clips: 2 });
    kit.pipe([[tail + 0.1, -112, 0.05], [from + 0.3, -60, 0.14], [to - 0.1, -66, 0.1], [to + 0.3, -52, 0.02]], 0.03, 0x9a3320, { painted: true });
    const x = lerp(from, to, 0.2);
    kit.on(-30, x, new THREE.CylinderGeometry(0.13, 0.13, 0.2, 16).translate(0, 0.1, 0), BRASS);
    kit.on(-30, x, new THREE.CylinderGeometry(0.11, 0.11, 0.02, 16).translate(0, 0.21, 0), 0xece6d2, true);
    kit.on(-30, x, rounded(0.09, 0.01, 0.015).rotateY(0.7).translate(0, 0.225, 0), 0xc0281e, true);
    if (left) kit.on(178, lerp(from, to, 0.5), drumX(0.17, 0.8, 14).translate(0, 0.17, 0), 0x9a3320, true);
    else kit.unit(178, lerp(from, to, 0.5), [0.8, 0.26, 0.4], 0x4d6b38, 0x8a4b2a);
  },
  lab(kit, { tail, from, to, topFrom }) {
    // Looms of wire, modules with lights on, and black and yellow test targets.
    for (const [i, color] of [0xd2301e, 0xf0c020, 0x2f8fd8, 0x46b04a, 0xf2efe6].entries()) {
      const a = -46 - i * 5;
      kit.pipe([[to + 0.3 - i * 0.05, a + 14, 0.02], [to - 0.1, a, 0.05 + (i % 2) * 0.03], [from + 0.2, a - 3, 0.04 + ((i + 1) % 2) * 0.03], [from + 0.05 - i * 0.08, -110, 0.03]], 0.018, color, { painted: true });
    }
    for (const k of [0.25, 0.55, 0.85]) kit.box(-55, lerp(from, to, k), [0.06, 0.11, 0.42], 0x1d1f22);
    for (const [k, a, color] of [[0.35, -20, 0x1d1f22], [0.7, -22, 0xa7a49c], [0.68, 22, 0x1d1f22]]) {
      const x = lerp(topFrom, to, k);
      kit.unit(a, x, [0.42, 0.14, 0.28], color, 0x2a2d31);
      for (const i of [0, 1, 2]) kit.on(a, x - 0.1 + i * 0.1, rounded(0.05, 0.02, 0.05).translate(0, 0.17, 0), [0x59f0ff, 0x59ff8a, 0xff7a1c][i], 'glow');
    }
    for (const [x, a] of [[from - 0.35, -18], [to + 0.2, 60], [lerp(from, to, 0.5), 150]]) for (const i of [0, 1, 2, 3]) {
      const q = new THREE.CircleGeometry(0.15, 6, i * Math.PI / 2, Math.PI / 2).rotateX(-Math.PI / 2);
      kit.on(a, x, q.translate(0, 0.025, 0), i % 2 ? 0x15130f : 0xf0c020, true);
    }
    kit.band(to + 0.1, 0.09, 0x1d1f22, { painted: true });
  },
  coach(kit, { tail, from, to, room, colors }) {
    // Copper and brass pipes in a neat row, rivets, and a leather strap.
    for (const [i, a] of [-50, -57, -64].entries()) kit.pipe([[from - 0.25, a - 40, 0.03], [from - 0.25 + i * 0.09, a, 0.055], [to + 0.1, a, 0.055], [to + 0.35, a + 6, -0.02]], 0.032, i === 1 ? COPPER : BRASS, { clips: i === 1 ? 3 : 0 });
    for (const x of [from - 0.05, lerp(from, to, 0.55)]) { kit.band(x, 0.05, BRASS, { lift: 0.015 }); kit.bolts(x + 0.08, 26, 0.014, 0.0); kit.bolts(x - 0.08, 26, 0.014, 0.0); }
    kit.band(lerp(from, to, 0.85), 0.11, 0x6b3a1e, { painted: true, lift: 0.02 });
    kit.box(-24, lerp(from, to, 0.85), [0.16, 0.03, 0.13], BRASS, false, 0.02);
    kit.on(-22, lerp(from, to, 0.35), new THREE.SphereGeometry(0.15, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.7, 0.8, 1), 0xd4d7da);
    kit.pipe([[tail + 0.1, 180, 0.05], [to, 180, 0.05]], 0.06, BRASS, { clips: 3 });
  },
  stock(kit, { tail, from, to, front, colors }) {
    for (const x of [from - 0.03, front - 0.62]) kit.band(x, 0.08, STEEL, { clamp: -28 });
    kit.unit(-28, front - 0.98, [0.46, 0.13, 0.28], 0x4b4e50, 0x8d8f90);
    for (const [i, a] of [-50, -57].entries()) kit.pipe([[from + 0.1 + i * 0.08, -96, 0.05], [from + 0.1 + i * 0.08, a, 0.045], [front - 0.75, a, 0.045]], 0.026, i ? COPPER : STEEL, { clips: 0 });
    kit.pipe([[tail + 0.15, 180, 0.05], [front - 0.7, 180, 0.05]], 0.05, STEEL, { clips: 4 });
    kit.unit(180, 0.4, [0.8, 0.16, 0.36], 0x4b4e50);
  },
};

/** How long and how fat the tanks on the engines are, by spec.cockpit.tank. */
const TANK_SIZE = { small: [0.75, 0.85], standard: [1, 1], 'long range': [1.3, 1.16], drop: [1, 1] };

/** How much of an engine's length is hidden under its intake structure, from the front: what is painted there needs moving back. */
export const hiddenBy = (look, spec) => (look ? Math.min(0.32, (look === 'vellani' || look === 'coach' ? 1.7 : 1.1) / spec.engine.length) : 0);

/**
 * Everything built onto one engine, as a group for the engine's own, holding a group for each piece, tagged with its
 * part slot (userData.slot) unless merged. The small stuff is always a group of its own, with no shadows: `fine`.
 *
 * side: -1 left engine, 1 right. looks: from makerLooks.js. radius(x): the body's radius. brakesRound: true if the air
 * brakes go all the way round. only: just these pieces ('intake', 'tank', 'detail'). merged: one mesh for each material
 * for the intake and tank together, for races.
 * paintwork: a colour for its painted pieces in place of the livery's.
 * @param {any} spec @param {number} side @param {any} looks @param {any} at
 * @returns {{ group: THREE.Group, fine: THREE.Group }}
 */
export function dressEngine(spec, side, looks, { radius, back, front, finFront, brakeFront, brakesRound, paintwork, only = ['intake', 'tank', 'detail'], merged = false }) {
  const e = spec.engine, livery = spec.livery, wear = livery?.wear ?? 0;
  const base = new THREE.Color(paintwork ?? livery.base), [long, fat] = TANK_SIZE[spec.cockpit.tank] ?? TANK_SIZE.standard;
  const place = {
    R: e.bodyRadius, I: e.intakeRadius, back, front, long, fat, cowl: looks.intake === 'vellani',
    tail: back + e.nozzleLength,
    from: brakesRound ? back + e.nozzleLength + 0.25 : finFront - 0.55, to: brakesRound ? finFront - 0.05 : front - 1.25,
    topFrom: finFront + 0.1,
    room: brakeFront,
    colors: { base, accent: new THREE.Color(livery?.accent ?? 0xe8e2d2), dark: base.clone().multiplyScalar(0.55) },
  };
  const big = new Kit(side, radius, wear), tank = merged ? big : new Kit(side, radius, wear), small = new Kit(side, radius, wear);
  if (only.includes('intake')) {
    INTAKES[looks.intake]?.(big, place);
    if (looks.screen && looks.intake) screenOver(big, looks.intake, place);
    if (spec.parts.intakes === 'trumpets') trumpets(big, place);
  }
  if (only.includes('tank')) TANKS[looks.tank]?.(tank, place);
  if (only.includes('detail')) DETAIL[looks.detail]?.(small, place);
  const group = new THREE.Group(), fine = small.build();
  const add = (kit, slot) => { const g = kit.build(); if (!merged) g.userData.slot = slot; group.add(g); };
  add(big, 'intakes');
  if (!merged) add(tank, 'tank');
  fine.traverse((o) => { o.userData.noShadow = true; });
  group.add(fine);
  return { group, fine };
}
